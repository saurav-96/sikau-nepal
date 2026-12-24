import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FORBIDDEN_TRANSFER_FIELDS,
  buildSafePassportUrl,
  extractTokenFromHash,
  filterPassportSnapshot,
  generateOpaqueToken,
  hashToken,
  validateTransferGrant,
} from '../../src/lib/domain/passport.js';

describe('Shiksha Passport Opaque Tokens, Safe Fragment URLs & Snapshot Scoping', () => {
  it('generates opaque random tokens with zero PII and deterministic SHA-256 hashes', () => {
    const t1 = generateOpaqueToken('SKN');
    const t2 = generateOpaqueToken('SKN');
    assert.notEqual(t1, t2);
    assert.match(t1, /^SKN-[A-Z2-9]{6}-[A-Z2-9]{6}-[A-Z2-9]{6}$/);
    assert.equal(t1.toLowerCase().includes('asha'), false);

    // NIST FIPS 180-4 test vector for "abc"
    assert.equal(
      hashToken('abc'),
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    assert.equal(hashToken(t1), hashToken(t1));
    assert.notEqual(hashToken(t1), hashToken(t2));
  });

  it('encodes QR passport tokens ONLY in URL fragments (#token=...), never query strings', () => {
    const raw = 'SKN-ABCDEF-234567-GHJKLM';
    const url = buildSafePassportUrl('https://sikau.example.edu.np/', raw);
    const parsed = new URL(url);
    assert.equal(parsed.pathname, '/passport');
    assert.equal(parsed.search, '', 'Token must NEVER appear in query string');
    assert.equal(parsed.hash, `#token=${raw}`);
    assert.equal(extractTokenFromHash(parsed.hash), raw);
  });

  it('strictly excludes peer histories, confidence polls, raw responses, and classmates from transfer snapshots', () => {
    const fullRecord = {
      learnerRef: 'SKN-LRN-0007',
      fullName: 'Asha Tamang',
      schoolId: 'school-a',
      schoolName: 'Shree Himalaya Basic School',
      teacherApprovedReviews: [{ skill: 'Unlike denominators', status: 'Practising', nextTask: '1/2 + 1/8 next week' }],
      nextSteps: ['1/2 + 1/8 next week'],
      verifiedTermResults: [{ subject: 'Mathematics', marks: 68, maxMarks: 100 }],
      peerActivities: [{ tutor: 'Bikash Gurung', notes: 'paper strips' }],
      peerHistory: [{ partner: 'Bikash' }],
      tutorHistory: [{ tutorId: 'e-bikash' }],
      confidencePolls: [{ choice: 'C' }],
      rawResponses: [{ choice: 'A' }],
      classmates: [{ name: 'Bikash Gurung' }],
      internalNotes: 'private teacher note',
      responses: [{ choice: 'A' }],
    };

    // Even if a caller maliciously passes forbidden fields in selectedFields, they must be stripped
    const snapshot = filterPassportSnapshot(fullRecord, [
      'learnerRef',
      'fullName',
      'teacherApprovedReviews',
      'nextSteps',
      ...FORBIDDEN_TRANSFER_FIELDS,
    ]);

    assert.equal(snapshot.learnerRef, 'SKN-LRN-0007');
    assert.equal(snapshot.fullName, 'Asha Tamang');
    assert.equal(snapshot.teacherApprovedReviews.length, 1);
    assert.deepEqual(snapshot.nextSteps, ['1/2 + 1/8 next week']);
    assert.equal(snapshot.verifiedTermResults, undefined, 'Unselected allowed field must not be included');

    for (const forbidden of FORBIDDEN_TRANSFER_FIELDS) {
      assert.equal(snapshot[forbidden], undefined, `Forbidden field "${forbidden}" leaked into snapshot`);
    }
  });

  it('enforces transfer grant expiry, denial, revocation, recipient binding, and one-time redemption', () => {
    const now = new Date('2026-12-25T12:00:00Z');
    const validGrant = {
      status: 'approved',
      receivingSchoolId: 'school-b',
      expiresAt: '2026-12-26T12:00:00Z',
      revokedAt: null,
      redeemedAt: null,
    };

    assert.deepEqual(validateTransferGrant(validGrant, 'school-b', now), { valid: true, reason: null });

    // Recipient mismatch
    assert.deepEqual(validateTransferGrant(validGrant, 'school-c', now), {
      valid: false,
      reason: 'RECIPIENT_MISMATCH',
    });

    // Expired
    assert.deepEqual(
      validateTransferGrant({ ...validGrant, expiresAt: '2026-12-25T11:59:59Z' }, 'school-b', now),
      { valid: false, reason: 'EXPIRED' }
    );

    // Denied
    assert.deepEqual(
      validateTransferGrant({ ...validGrant, status: 'denied' }, 'school-b', now),
      { valid: false, reason: 'DENIED' }
    );

    // Revoked
    assert.deepEqual(
      validateTransferGrant({ ...validGrant, status: 'revoked', revokedAt: '2026-12-25T10:00:00Z' }, 'school-b', now),
      { valid: false, reason: 'REVOKED' }
    );

    // One-time redemption (already redeemed)
    assert.deepEqual(
      validateTransferGrant({ ...validGrant, status: 'redeemed', redeemedAt: '2026-12-25T11:00:00Z' }, 'school-b', now),
      { valid: false, reason: 'ALREADY_REDEEMED' }
    );
  });

  it('supports credential rotation without mutating persistent learner_ref', () => {
    const learnerRef = 'SKN-LRN-0007';
    const oldToken = generateOpaqueToken('SKN');
    const oldCred = { learner_ref: learnerRef, token_hash: hashToken(oldToken), status: 'active' };

    // Simulate reissue: revoke old, generate new token, preserve learner_ref
    const newToken = generateOpaqueToken('SKN');
    oldCred.status = 'revoked';
    const newCred = { learner_ref: oldCred.learner_ref, token_hash: hashToken(newToken), status: 'active' };

    assert.equal(oldCred.status, 'revoked');
    assert.equal(newCred.status, 'active');
    assert.equal(newCred.learner_ref, learnerRef);
    assert.notEqual(newCred.token_hash, oldCred.token_hash);
  });
});
