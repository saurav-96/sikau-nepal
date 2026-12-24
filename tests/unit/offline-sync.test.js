import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearUserOfflineData,
  listConflicts,
  listOutboxItems,
  loadOfflinePack,
  resetMemoryOfflineStoreForTests,
  resolveStoredConflict,
  saveOfflinePack,
} from '../../src/lib/offline/idb.js';
import {
  enqueueOfflineEvent,
  syncPendingEvents,
} from '../../src/lib/offline/sync-client.js';

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
  };
}

describe('Offline Pack Encryption, Expiry Lock & Idempotent Sync Client', () => {
  beforeEach(() => {
    resetMemoryOfflineStoreForTests();
  });

  it('encrypts offline pack per user, enforces expiry lock, and isolates users on shared devices', async () => {
    const pack = { classId: 'class-6a', pupils: [{ id: 'asha', alias: 'Asha T.' }] };
    const expiresAt = '2026-12-26T00:00:00Z';

    await saveOfflinePack('teacher-a', 'class-6a', pack, { expiresAt });

    // Valid before expiry for teacher-a
    const valid = await loadOfflinePack('teacher-a', 'class-6a', {
      now: new Date('2026-12-25T12:00:00Z'),
    });
    assert.equal(valid.status, 'ok');
    assert.equal(valid.locked, false);
    assert.deepEqual(valid.pack, pack);

    // Other user on same device cannot see teacher-a's pack
    const otherUser = await loadOfflinePack('teacher-b', 'class-6a', {
      now: new Date('2026-12-25T12:00:00Z'),
    });
    assert.equal(otherUser.status, 'missing');
    assert.equal(otherUser.pack, null);

    // Expired pack locks immediately and cannot be reopened
    const expired = await loadOfflinePack('teacher-a', 'class-6a', {
      now: new Date('2026-12-26T00:00:01Z'),
    });
    assert.equal(expired.status, 'expired');
    assert.equal(expired.locked, true);
    assert.equal(expired.pack, null);

    // Even if clock moves back, persisted lock holds
    const lockedCheck = await loadOfflinePack('teacher-a', 'class-6a', {
      now: new Date('2026-12-25T12:00:00Z'),
    });
    assert.equal(lockedCheck.locked, true);
    assert.equal(lockedCheck.pack, null);

    // Clear user-a leaves user-b untouched
    await saveOfflinePack('teacher-b', 'class-7b', { classId: 'class-7b' }, { expiresAt });
    await clearUserOfflineData('teacher-a');
    const bStillThere = await loadOfflinePack('teacher-b', 'class-7b', {
      now: new Date('2026-12-25T12:00:00Z'),
    });
    assert.equal(bStillThere.status, 'ok');
  });

  it('handles idempotent duplicate event retry (1 row written on server, 2 acks: applied then duplicate)', async () => {
    const serverWrittenRows = [];
    const seenEventIds = new Set();

    const mockFetch = async (url, init) => {
      if (url === '/api/sync') {
        const body = JSON.parse(init.body);
        const acks = body.events.map((ev) => {
          if (seenEventIds.has(ev.event_id)) {
            return { event_id: ev.event_id, status: 'duplicate' };
          }
          seenEventIds.add(ev.event_id);
          serverWrittenRows.push(ev);
          return { event_id: ev.event_id, status: 'applied' };
        });
        return jsonResponse({ acks }, 200);
      }
      if (url.startsWith('/api/changes')) {
        return jsonResponse({ changes: [], nextCursor: 'cur-1' }, 200);
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const fixedEventId = '11111111-1111-4111-8111-111111111111';
    await enqueueOfflineEvent('teacher-a', {
      event_id: fixedEventId,
      type: 'response.record',
      base_revision: 0,
      payload: { enrolmentId: 'enr-asha', choice: 'B' },
    });

    const first = await syncPendingEvents('teacher-a', 'dev-1', { fetchImpl: mockFetch });
    assert.equal(first.status, 'synced');
    assert.equal(first.applied, 1);
    assert.equal(first.duplicates, 0);
    assert.equal(serverWrittenRows.length, 1);
    assert.equal((await listOutboxItems('teacher-a')).length, 0);

    // Simulate network drop before ack was saved -> same event_id retried
    await enqueueOfflineEvent('teacher-a', {
      event_id: fixedEventId,
      type: 'response.record',
      base_revision: 0,
      payload: { enrolmentId: 'enr-asha', choice: 'B' },
    });

    const second = await syncPendingEvents('teacher-a', 'dev-1', { fetchImpl: mockFetch });
    assert.equal(second.status, 'synced');
    assert.equal(second.applied, 0);
    assert.equal(second.duplicates, 1);
    assert.equal(serverWrittenRows.length, 1, 'Duplicate retry must NOT write a second row');
    assert.equal((await listOutboxItems('teacher-a')).length, 0);
  });

  it('detects base_revision conflicts and stores them for teacher review without silent overwrite', async () => {
    const mockFetch = async (url, init) => {
      if (url === '/api/sync') {
        const body = JSON.parse(init.body);
        return jsonResponse({
          acks: body.events.map((ev) => ({
            event_id: ev.event_id,
            status: 'conflict',
            reason: 'BASE_REVISION_CONFLICT',
            serverRevision: 3,
            serverState: { choice: 'C' },
          })),
        });
      }
      return jsonResponse({ changes: [], nextCursor: 'cur-2' });
    };

    const queued = await enqueueOfflineEvent('teacher-a', {
      type: 'response.record',
      base_revision: 1,
      payload: { enrolmentId: 'enr-asha', choice: 'A' },
    });

    const res = await syncPendingEvents('teacher-a', 'dev-1', { fetchImpl: mockFetch });
    assert.equal(res.status, 'conflict');
    assert.equal(res.conflicts.length, 1);
    assert.equal(res.conflicts[0].serverRevision, 3);
    assert.deepEqual(res.conflicts[0].serverState, { choice: 'C' });

    const stored = await listConflicts('teacher-a');
    assert.equal(stored.length, 1);
    await resolveStoredConflict('teacher-a', queued.event_id);
    assert.equal((await listConflicts('teacher-a')).length, 0);
  });

  it('blocks revoked teachers on reconnect and immediately locks their local offline pack', async () => {
    await saveOfflinePack(
      'teacher-revoked',
      'class-6a',
      { classId: 'class-6a', pupils: [] },
      { expiresAt: '2099-01-01T00:00:00Z' }
    );
    await enqueueOfflineEvent('teacher-revoked', {
      type: 'response.record',
      base_revision: 0,
      payload: { enrolmentId: 'enr-asha', choice: 'B' },
    });

    const mockFetch = async () => jsonResponse({ error: 'MEMBERSHIP_REVOKED' }, 403);

    const res = await syncPendingEvents('teacher-revoked', 'dev-1', { fetchImpl: mockFetch });
    assert.equal(res.status, 'revoked');

    const packAfter = await loadOfflinePack('teacher-revoked', 'class-6a');
    assert.equal(packAfter.locked, true);
    assert.equal(packAfter.status, 'revoked');
    assert.equal(packAfter.pack, null);
  });
});
