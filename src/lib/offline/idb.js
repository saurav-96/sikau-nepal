/**
 * Sikau Nepal — Per-User Isolated IndexedDB Offline Store
 *
 * Stores:
 *  - `packs`     key = `${userId}:${classId}` (encrypted lesson/class pack + expiresAt + locked flag)
 *  - `outbox`    key = `${userId}:${event_id}` (encrypted pending classroom events)
 *  - `conflicts` key = `${userId}:${conflictId}` (server vs local sync conflicts awaiting teacher review)
 *  - `keys`      key = `key:${userId}` (non-extractable AES-GCM CryptoKey managed by crypto.js)
 *  - `meta`      key = `${userId}:${name}` (sync cursor, lastSyncAt, etc.)
 *
 * Shared-device safety:
 *  - Every record is strictly scoped by `userId`.
 *  - Expired or revoked packs are locked and never served to the UI.
 *  - `clearUserOfflineData(userId)` removes ONLY that user's packs, outbox, conflicts, meta, and key.
 */

import {
  decryptPayload,
  deleteDeviceKey,
  encryptPayload,
  getOrCreateDeviceKey,
  isSecureOfflineStorageAvailable,
} from './crypto.js';

export const OFFLINE_DB_NAME = 'sikau_nepal_offline_v1';
export const OFFLINE_DB_VERSION = 1;

const STORES = ['packs', 'outbox', 'conflicts', 'keys', 'meta'];

// In-memory store fallback used ONLY in Node.js unit tests (never silently bypassing browser security)
const memoryStores = {
  packs: new Map(),
  outbox: new Map(),
  conflicts: new Map(),
  keys: new Map(),
  meta: new Map(),
};

function isNodeTestEnv() {
  return typeof window === 'undefined' && typeof globalThis.indexedDB === 'undefined';
}

export function resetMemoryOfflineStoreForTests() {
  for (const store of Object.values(memoryStores)) {
    store.clear();
  }
}

export function openOfflineDb() {
  if (isNodeTestEnv()) {
    return Promise.resolve(null);
  }
  if (typeof globalThis.indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not available in this browser context.'));
  }
  return new Promise((resolve, reject) => {
    const req = globalThis.indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: 'key' });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putRecord(storeName, record) {
  if (isNodeTestEnv()) {
    memoryStores[storeName].set(record.key, structuredClone(record));
    return;
  }
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getRecord(storeName, key) {
  if (isNodeTestEnv()) {
    const rec = memoryStores[storeName].get(key);
    return rec ? structuredClone(rec) : null;
  }
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function getAllByUser(storeName, userId) {
  if (isNodeTestEnv()) {
    return Array.from(memoryStores[storeName].values())
      .filter((r) => r.userId === userId)
      .map((r) => structuredClone(r));
  }
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => {
      const rows = Array.isArray(req.result) ? req.result : [];
      resolve(rows.filter((r) => r.userId === userId));
    };
    req.onerror = () => reject(req.error);
  });
}

async function deleteRecord(storeName, key) {
  if (isNodeTestEnv()) {
    memoryStores[storeName].delete(key);
    return;
  }
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function assertStorageAvailable() {
  if (isNodeTestEnv()) return;
  if (!isSecureOfflineStorageAvailable()) {
    throw new Error('SECURE_OFFLINE_STORAGE_UNAVAILABLE');
  }
}

/**
 * Save an encrypted offline class pack scoped to `${userId}:${classId}` with an explicit expiry timestamp.
 */
export async function saveOfflinePack(userId, classId, packData, { expiresAt } = {}) {
  assertStorageAvailable();
  if (!userId || !classId) {
    throw new Error('userId and classId are required to save an offline pack.');
  }

  const resolvedExpiry =
    expiresAt ||
    packData?.expiresAt ||
    packData?.expires_at ||
    new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();

  const cryptoKey = await getOrCreateDeviceKey(userId);
  const encrypted = await encryptPayload(packData, cryptoKey);

  const record = {
    key: `${userId}:${classId}`,
    userId: String(userId),
    classId: String(classId),
    expiresAt: resolvedExpiry,
    locked: false,
    lockReason: null,
    savedAt: new Date().toISOString(),
    encrypted,
  };

  await putRecord('packs', record);
  return {
    key: record.key,
    classId: record.classId,
    expiresAt: record.expiresAt,
    savedAt: record.savedAt,
    locked: false,
  };
}

/**
 * Load an encrypted offline pack for `${userId}:${classId}`.
 * Enforces expiry lock and revocation lock before decrypting.
 */
export async function loadOfflinePack(userId, classId, { now = Date.now() } = {}) {
  if (!userId || !classId) {
    return { status: 'missing', locked: false, pack: null, expiresAt: null };
  }
  if (!isNodeTestEnv() && !isSecureOfflineStorageAvailable()) {
    return { status: 'unavailable', locked: true, lockReason: 'no_secure_storage', pack: null, expiresAt: null };
  }

  const record = await getRecord('packs', `${userId}:${classId}`);
  if (!record) {
    return { status: 'missing', locked: false, pack: null, expiresAt: null };
  }

  if (record.locked) {
    return {
      status: record.lockReason === 'revoked' ? 'revoked' : 'locked',
      locked: true,
      lockReason: record.lockReason || 'locked',
      pack: null,
      expiresAt: record.expiresAt,
    };
  }

  const expMs = new Date(record.expiresAt).getTime();
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(expMs) || expMs <= nowMs) {
    // Persist lock on expiry so expired pack cannot be reopened
    await putRecord('packs', { ...record, locked: true, lockReason: 'expired' });
    return {
      status: 'expired',
      locked: true,
      lockReason: 'expired',
      pack: null,
      expiresAt: record.expiresAt,
    };
  }

  try {
    const cryptoKey = await getOrCreateDeviceKey(userId);
    const pack = await decryptPayload(record.encrypted, cryptoKey);
    return {
      status: 'ok',
      locked: false,
      lockReason: null,
      pack,
      expiresAt: record.expiresAt,
      savedAt: record.savedAt,
    };
  } catch {
    return {
      status: 'corrupted',
      locked: true,
      lockReason: 'decrypt_failed',
      pack: null,
      expiresAt: record.expiresAt,
    };
  }
}

/**
 * Lock all offline packs belonging to `userId` (e.g. upon teacher revocation or 403 sync rejection).
 */
export async function lockUserOfflinePacks(userId, reason = 'revoked') {
  if (!userId) return 0;
  const packs = await getAllByUser('packs', String(userId));
  for (const rec of packs) {
    await putRecord('packs', {
      ...rec,
      locked: true,
      lockReason: reason,
    });
  }
  return packs.length;
}

/**
 * Store an encrypted pending classroom event in `userId`'s outbox.
 */
export async function enqueueOutboxItem(userId, event) {
  assertStorageAvailable();
  if (!userId || !event || !event.event_id) {
    throw new Error('userId and event with event_id are required.');
  }
  const cryptoKey = await getOrCreateDeviceKey(userId);
  const encrypted = await encryptPayload(event, cryptoKey);

  const record = {
    key: `${userId}:${event.event_id}`,
    userId: String(userId),
    eventId: String(event.event_id),
    createdAt: event.created_at || new Date().toISOString(),
    encrypted,
  };
  await putRecord('outbox', record);
  return event;
}

/**
 * Return decrypted pending outbox events for `userId` in chronological order.
 */
export async function listOutboxItems(userId) {
  if (!userId) return [];
  if (!isNodeTestEnv() && !isSecureOfflineStorageAvailable()) return [];
  const rows = await getAllByUser('outbox', String(userId));
  if (rows.length === 0) return [];

  const cryptoKey = await getOrCreateDeviceKey(userId);
  const items = [];
  for (const row of rows) {
    try {
      const event = await decryptPayload(row.encrypted, cryptoKey);
      items.push(event);
    } catch {
      // Skip unreadable entry if key was rotated/deleted
    }
  }
  return items.sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
}

export async function removeOutboxItems(userId, eventIds = []) {
  if (!userId || !Array.isArray(eventIds)) return;
  for (const id of eventIds) {
    await deleteRecord('outbox', `${userId}:${id}`);
  }
}

export async function hasUnsyncedWork(userId) {
  const items = await listOutboxItems(userId);
  return items.length > 0;
}

export async function saveConflicts(userId, conflicts = []) {
  if (!userId || !Array.isArray(conflicts)) return;
  for (const conflict of conflicts) {
    const id = conflict.id || conflict.event_id || `conflict-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    await putRecord('conflicts', {
      key: `${userId}:${id}`,
      id,
      userId: String(userId),
      createdAt: new Date().toISOString(),
      conflict,
    });
  }
}

export async function listConflicts(userId) {
  if (!userId) return [];
  if (!isNodeTestEnv() && !isSecureOfflineStorageAvailable()) return [];
  const rows = await getAllByUser('conflicts', String(userId));
  return rows.map((r) => ({ id: r.id, createdAt: r.createdAt, ...r.conflict }));
}

export async function resolveStoredConflict(userId, conflictId) {
  if (!userId || !conflictId) return;
  await deleteRecord('conflicts', `${userId}:${conflictId}`);
}

export async function setSyncMeta(userId, name, value) {
  if (!userId || !name) return;
  if (!isNodeTestEnv() && !isSecureOfflineStorageAvailable()) return;
  await putRecord('meta', {
    key: `${userId}:${name}`,
    userId: String(userId),
    name,
    value,
    updatedAt: new Date().toISOString(),
  });
}

export async function getSyncMeta(userId, name) {
  if (!userId || !name) return null;
  if (!isNodeTestEnv() && !isSecureOfflineStorageAvailable()) return null;
  const rec = await getRecord('meta', `${userId}:${name}`);
  return rec ? rec.value : null;
}

/**
 * Remove ALL offline data (packs, outbox, conflicts, meta, and AES-GCM key) for `userId` ONLY.
 * Leaves other users' data on a shared tablet untouched.
 */
export async function clearUserOfflineData(userId) {
  if (!userId) return;
  const uid = String(userId);
  for (const storeName of ['packs', 'outbox', 'conflicts', 'meta']) {
    const rows = await getAllByUser(storeName, uid);
    for (const row of rows) {
      await deleteRecord(storeName, row.key);
    }
  }
  await deleteDeviceKey(uid);
}
