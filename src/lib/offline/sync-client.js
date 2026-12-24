'use client';

/**
 * Sikau Nepal — Offline Pack Preparation, Outbox Queueing & Idempotent Sync Client
 *
 * Handles:
 *  - Preparing minimal class offline pack (`GET /api/classes/:id/pack`) with expiry
 *  - Enqueueing classroom events with stable UUID `event_id` and `base_revision`
 *  - Batching outbox to `POST /api/sync` and processing per-event acks:
 *      * `applied` / `duplicate` -> cleared from outbox
 *      * `conflict` -> saved to `conflicts` store for teacher review (never silently overwritten)
 *      * `rejected` / HTTP 403 -> locks user offline packs immediately (revoked/unassigned teacher)
 *  - Pulling incremental changes via `GET /api/changes?cursor=...`
 *  - `useOfflineSync(userId, classId)` React hook with `beforeunload` unsynced-work guard.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { isSecureOfflineStorageAvailable } from './crypto.js';
import {
  clearUserOfflineData,
  enqueueOutboxItem,
  getSyncMeta,
  hasUnsyncedWork,
  listConflicts,
  listOutboxItems,
  loadOfflinePack,
  lockUserOfflinePacks,
  removeOutboxItems,
  resolveStoredConflict,
  saveConflicts,
  saveOfflinePack,
  setSyncMeta,
} from './idb.js';

export function createEventId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function getOrCreateDeviceId() {
  if (typeof window === 'undefined') return 'device-node-test';
  try {
    const key = 'sikau_device_id';
    let id = window.localStorage.getItem(key);
    if (!id) {
      id = `dev-${createEventId().slice(0, 12)}`;
      window.localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return `dev-ephemeral-${createEventId().slice(0, 8)}`;
  }
}

/**
 * Download and store an encrypted offline pack for an assigned class.
 */
export async function prepareOfflinePack(userId, classId, { fetchImpl = globalThis.fetch } = {}) {
  if (!userId || !classId) {
    throw new Error('userId and classId are required.');
  }
  const res = await fetchImpl(`/api/classes/${encodeURIComponent(classId)}/pack`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });

  if (res.status === 401 || res.status === 403) {
    await lockUserOfflinePacks(userId, 'revoked');
    const errBody = await safeJson(res);
    return {
      ok: false,
      status: res.status === 403 ? 'revoked' : 'unauthenticated',
      error: errBody?.error || 'ACCESS_DENIED',
    };
  }

  if (!res.ok) {
    const errBody = await safeJson(res);
    return {
      ok: false,
      status: 'error',
      error: errBody?.error || `HTTP_${res.status}`,
    };
  }

  const data = await res.json();
  const pack = data.pack || data;
  const expiresAt = data.expiresAt || pack.expiresAt || pack.expires_at;
  const saved = await saveOfflinePack(userId, classId, pack, { expiresAt });

  return {
    ok: true,
    status: 'ready',
    pack,
    expiresAt: saved.expiresAt,
    savedAt: saved.savedAt,
  };
}

/**
 * Queue an offline classroom event with a stable UUID `event_id` and `base_revision`.
 */
export async function enqueueOfflineEvent(userId, event) {
  if (!userId || !event) {
    throw new Error('userId and event are required.');
  }
  const normalized = {
    ...event,
    event_id: event.event_id || event.eventId || createEventId(),
    base_revision: typeof event.base_revision === 'number'
      ? event.base_revision
      : typeof event.baseRevision === 'number'
        ? event.baseRevision
        : 0,
    created_at: event.created_at || new Date().toISOString(),
  };
  await enqueueOutboxItem(userId, normalized);
  return normalized;
}

/**
 * Push pending outbox events to `POST /api/sync`, process per-event acks,
 * and pull latest changes via `GET /api/changes`.
 */
export async function syncPendingEvents(
  userId,
  deviceId,
  { fetchImpl = globalThis.fetch, classId = null } = {}
) {
  if (!userId) {
    return { status: 'error', error: 'USER_REQUIRED', applied: 0, duplicates: 0, conflicts: [], rejected: 0 };
  }

  const pending = await listOutboxItems(userId);
  let applied = 0;
  let duplicates = 0;
  let rejected = 0;
  const newConflicts = [];
  let lockedRevoked = false;

  if (pending.length > 0) {
    const syncRes = await fetchImpl('/api/sync', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        deviceId: deviceId || getOrCreateDeviceId(),
        events: pending,
      }),
    });

    if (syncRes.status === 401 || syncRes.status === 403) {
      await lockUserOfflinePacks(userId, 'revoked');
      const errBody = await safeJson(syncRes);
      return {
        status: 'revoked',
        error: errBody?.error || 'ACCESS_REVOKED',
        applied: 0,
        duplicates: 0,
        conflicts: [],
        rejected: pending.length,
        pendingCount: pending.length,
      };
    }

    if (!syncRes.ok) {
      const errBody = await safeJson(syncRes);
      return {
        status: 'retry',
        error: errBody?.error || `HTTP_${syncRes.status}`,
        applied: 0,
        duplicates: 0,
        conflicts: [],
        rejected: 0,
        pendingCount: pending.length,
      };
    }

    const body = await syncRes.json();
    const acks = Array.isArray(body?.acks) ? body.acks : [];
    const removeIds = [];
    const byEventId = new Map(pending.map((e) => [e.event_id, e]));

    for (const ack of acks) {
      const eid = ack.event_id || ack.eventId;
      const outcome = String(ack.status || '').toLowerCase();

      if (outcome === 'applied') {
        applied++;
        if (eid) removeIds.push(eid);
      } else if (outcome === 'duplicate') {
        duplicates++;
        if (eid) removeIds.push(eid);
      } else if (outcome === 'conflict') {
        if (eid) removeIds.push(eid);
        newConflicts.push({
          id: eid || createEventId(),
          event_id: eid,
          reason: ack.reason || 'BASE_REVISION_CONFLICT',
          localEvent: byEventId.get(eid) || null,
          serverState: ack.serverState || ack.server_state || null,
          serverRevision: ack.serverRevision ?? ack.server_revision ?? null,
        });
      } else if (outcome === 'rejected' || outcome === 'forbidden') {
        rejected++;
        const reason = String(ack.reason || ack.error || '').toLowerCase();
        if (
          reason.includes('revok') ||
          reason.includes('forbid') ||
          reason.includes('unassigned') ||
          ack.httpStatus === 403
        ) {
          lockedRevoked = true;
        }
      }
    }

    if (removeIds.length > 0) {
      await removeOutboxItems(userId, removeIds);
    }
    if (newConflicts.length > 0) {
      await saveConflicts(userId, newConflicts);
    }
    if (lockedRevoked) {
      await lockUserOfflinePacks(userId, 'revoked');
      return {
        status: 'revoked',
        error: 'TEACHER_ACCESS_REVOKED',
        applied,
        duplicates,
        conflicts: newConflicts,
        rejected,
        pendingCount: (await listOutboxItems(userId)).length,
      };
    }
  }

  // Pull incremental changes
  let changes = [];
  let nextCursor = await getSyncMeta(userId, 'cursor');
  try {
    const params = new URLSearchParams();
    if (nextCursor) params.set('cursor', String(nextCursor));
    if (classId) params.set('classId', String(classId));
    const query = params.toString();
    const pullRes = await fetchImpl(`/api/changes${query ? `?${query}` : ''}`, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });

    if (pullRes.status === 403) {
      await lockUserOfflinePacks(userId, 'revoked');
      return {
        status: 'revoked',
        error: 'ACCESS_REVOKED',
        applied,
        duplicates,
        conflicts: newConflicts,
        rejected,
        pendingCount: (await listOutboxItems(userId)).length,
      };
    }

    if (pullRes.ok) {
      const pullBody = await pullRes.json();
      changes = Array.isArray(pullBody?.changes) ? pullBody.changes : [];
      if (pullBody?.nextCursor != null) {
        nextCursor = pullBody.nextCursor;
        await setSyncMeta(userId, 'cursor', nextCursor);
      }
    }
  } catch {
    // Pull failure does not undo already-acked outbox items
  }

  const nowIso = new Date().toISOString();
  await setSyncMeta(userId, 'lastSyncAt', nowIso);
  const remaining = await listOutboxItems(userId);
  const allConflicts = await listConflicts(userId);

  return {
    status: newConflicts.length > 0 || allConflicts.length > 0 ? 'conflict' : 'synced',
    applied,
    duplicates,
    conflicts: allConflicts,
    rejected,
    changes,
    nextCursor,
    lastSyncAt: nowIso,
    pendingCount: remaining.length,
  };
}

async function safeJson(res) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * React hook managing offline status, encrypted pack metadata, outbox count,
 * sync execution, conflict review, and unsynced-work unload warnings.
 */
export function useOfflineSync(userId, classId) {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );
  const [secureStorageAvailable, setSecureStorageAvailable] = useState(true);
  const [lastSyncAt, setLastSyncAt] = useState(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [packExpiry, setPackExpiry] = useState(null);
  const [packPrepared, setPackPrepared] = useState(false);
  const [packLocked, setPackLocked] = useState(false);
  const [packLockReason, setPackLockReason] = useState(null);
  const [cachedPack, setCachedPack] = useState(null);
  const [conflicts, setConflicts] = useState([]);
  const [syncStatus, setSyncStatus] = useState('idle');
  const [lastError, setLastError] = useState(null);

  const syncingRef = useRef(false);

  const refreshState = useCallback(async () => {
    const secureOk = isSecureOfflineStorageAvailable();
    setSecureStorageAvailable(secureOk);
    if (!userId || !secureOk) {
      setPendingCount(0);
      setPackPrepared(false);
      setPackExpiry(null);
      setConflicts([]);
      return;
    }

    try {
      const [outbox, storedConflicts, savedSyncAt] = await Promise.all([
        listOutboxItems(userId),
        listConflicts(userId),
        getSyncMeta(userId, 'lastSyncAt'),
      ]);
      setPendingCount(outbox.length);
      setConflicts(storedConflicts);
      setLastSyncAt(savedSyncAt);

      if (classId) {
        const packResult = await loadOfflinePack(userId, classId);
        if (packResult.status === 'ok') {
          setPackPrepared(true);
          setPackExpiry(packResult.expiresAt);
          setPackLocked(false);
          setPackLockReason(null);
          setCachedPack(packResult.pack);
        } else if (packResult.locked) {
          setPackPrepared(false);
          setPackExpiry(packResult.expiresAt);
          setPackLocked(true);
          setPackLockReason(packResult.lockReason);
          setCachedPack(null);
        } else {
          setPackPrepared(false);
          setPackExpiry(null);
          setPackLocked(false);
          setPackLockReason(null);
          setCachedPack(null);
        }
      }
    } catch {
      // Storage unavailable or locked
    }
  }, [userId, classId]);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Warn teacher before closing/navigating away with unsynced classroom work
  useEffect(() => {
    if (typeof window === 'undefined' || pendingCount <= 0) return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
      return '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [pendingCount]);

  const preparePack = useCallback(async () => {
    if (!userId || !classId) return { ok: false, status: 'missing_params' };
    setSyncStatus('preparing');
    setLastError(null);
    try {
      const result = await prepareOfflinePack(userId, classId);
      await refreshState();
      setSyncStatus(result.ok ? 'idle' : result.status);
      if (!result.ok) setLastError(result.error);
      return result;
    } catch (err) {
      setSyncStatus('error');
      setLastError(err?.message || 'PREPARE_FAILED');
      return { ok: false, status: 'error', error: err?.message };
    }
  }, [userId, classId, refreshState]);

  const enqueueEvent = useCallback(
    async (event) => {
      if (!userId) throw new Error('userId required');
      const queued = await enqueueOfflineEvent(userId, event);
      await refreshState();
      return queued;
    },
    [userId, refreshState]
  );

  const syncNow = useCallback(async () => {
    if (!userId || syncingRef.current) return null;
    syncingRef.current = true;
    setSyncStatus('syncing');
    setLastError(null);
    try {
      const result = await syncPendingEvents(userId, getOrCreateDeviceId(), { classId });
      await refreshState();
      setSyncStatus(result.status);
      if (result.error) setLastError(result.error);
      return result;
    } catch (err) {
      setSyncStatus('retry');
      setLastError(err?.message || 'SYNC_FAILED');
      return { status: 'retry', error: err?.message };
    } finally {
      syncingRef.current = false;
    }
  }, [userId, classId, refreshState]);

  const resolveConflict = useCallback(
    async (conflictId) => {
      if (!userId) return;
      await resolveStoredConflict(userId, conflictId);
      await refreshState();
    },
    [userId, refreshState]
  );

  const clearOfflineData = useCallback(async () => {
    if (!userId) return;
    await clearUserOfflineData(userId);
    await refreshState();
  }, [userId, refreshState]);

  return {
    online,
    secureStorageAvailable,
    lastSyncAt,
    pendingCount,
    hasUnsynced: pendingCount > 0,
    packExpiry,
    packPrepared,
    packLocked,
    packLockReason,
    cachedPack,
    conflicts,
    syncStatus,
    lastError,
    syncNow,
    preparePack,
    enqueueEvent,
    resolveConflict,
    clearOfflineData,
    checkUnsyncedWork: () => hasUnsyncedWork(userId),
    refreshState,
  };
}
