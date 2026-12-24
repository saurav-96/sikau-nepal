/**
 * Sikau Nepal — Shiksha Passport Opaque Tokens, Safe URLs, Transfer Grant Validation & Snapshot Filtering
 *
 * Security invariants:
 *  - Opaque QR tokens contain ZERO student PII.
 *  - Passport URLs place tokens ONLY in the URL fragment (`#token=...`), NEVER in query params.
 *  - Pure-JS synchronous SHA-256 works identically in Browser, Edge, and Node.js.
 *  - Peer histories, raw classroom confidence polls, and classmate info are NEVER exported in transfer snapshots.
 */

const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Crockford-style unambiguous base32

export const ALLOWED_TRANSFER_FIELDS = [
  'learnerRef',
  'fullName',
  'birthYear',
  'enrolmentSummary',
  'verifiedTermResults',
  'teacherApprovedReviews',
  'nextSteps',
];

export const FORBIDDEN_TRANSFER_FIELDS = [
  'peerActivities',
  'peerHistory',
  'tutorHistory',
  'confidencePolls',
  'rawResponses',
  'classmates',
  'internalNotes',
  'responses',
];

/**
 * Generate a cryptographically secure random opaque token with zero PII.
 */
export function generateOpaqueToken(prefix = 'SKN') {
  const bytes = new Uint8Array(18);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Secure Web Crypto API (crypto.getRandomValues) is required to generate opaque tokens.');
  }

  let raw = '';
  for (let i = 0; i < bytes.length; i++) {
    raw += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  }

  const cleanPrefix = String(prefix || 'SKN').replace(/[^A-Z0-9]/gi, '').toUpperCase() || 'SKN';
  return `${cleanPrefix}-${raw.slice(0, 6)}-${raw.slice(6, 12)}-${raw.slice(12, 18)}`;
}

// ---------- Pure-JS SHA-256 (FIPS 180-4) ----------

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x, n) {
  return (x >>> n) | (x << (32 - n));
}

function sha256Bytes(bytes) {
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0, b = h1, c = h2, d = h3;
    let e = h4, f = h5, g = h6, h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Return the lowercase SHA-256 hex digest of a raw token string.
 */
export function hashToken(rawToken) {
  const text = String(rawToken ?? '').trim();
  const encoder = new TextEncoder();
  return sha256Bytes(encoder.encode(text));
}

/**
 * Build a safe Shiksha Passport QR URL using ONLY the URL fragment (`#token=...`).
 * Fragments are never transmitted in HTTP GET requests or server access logs.
 */
export function buildSafePassportUrl(baseUrl, rawToken) {
  const cleanBase = String(baseUrl || 'http://localhost:3000').replace(/\/+$/, '');
  const cleanToken = String(rawToken || '').trim();
  if (!cleanToken) {
    throw new Error('rawToken is required to build a passport URL.');
  }
  return `${cleanBase}/passport#token=${encodeURIComponent(cleanToken)}`;
}

/**
 * Extract raw token from a URL fragment string (e.g. "#token=SKN-...").
 */
export function extractTokenFromHash(hashString) {
  if (!hashString || typeof hashString !== 'string') return null;
  const stripped = hashString.startsWith('#') ? hashString.slice(1) : hashString;
  const params = new URLSearchParams(stripped);
  const token = params.get('token');
  return token ? token.trim() : null;
}

/**
 * Validate a cross-school transfer grant for recipient binding, expiry, status, revocation, and one-time redemption.
 */
export function validateTransferGrant(grant, receivingSchoolId, now = new Date()) {
  if (!grant || typeof grant !== 'object') {
    return { valid: false, reason: 'MISSING_GRANT' };
  }

  const status = String(grant.status || '').toLowerCase();
  if (grant.revokedAt || grant.revoked_at || status === 'revoked') {
    return { valid: false, reason: 'REVOKED' };
  }
  if (status === 'denied' || status === 'rejected') {
    return { valid: false, reason: 'DENIED' };
  }
  if (grant.redeemedAt || grant.redeemed_at || status === 'redeemed') {
    return { valid: false, reason: 'ALREADY_REDEEMED' };
  }
  if (status !== 'approved') {
    return { valid: false, reason: 'NOT_APPROVED' };
  }

  const expectedRecipient = grant.receivingSchoolId || grant.receiving_school_id;
  if (!receivingSchoolId || !expectedRecipient || String(expectedRecipient) !== String(receivingSchoolId)) {
    return { valid: false, reason: 'RECIPIENT_MISMATCH' };
  }

  const expiresAt = grant.expiresAt || grant.expires_at;
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  const expMs = expiresAt ? new Date(expiresAt).getTime() : NaN;
  if (!Number.isFinite(expMs) || expMs <= nowMs) {
    return { valid: false, reason: 'EXPIRED' };
  }

  return { valid: true, reason: null };
}

/**
 * Filter a full learner record into a scoped transfer snapshot.
 * STRICTLY excludes peer histories, confidence polls, raw responses, and classmate data
 * even if a caller attempts to request them.
 */
export function filterPassportSnapshot(
  fullRecord = {},
  selectedFields = ['learnerRef', 'fullName', 'teacherApprovedReviews', 'nextSteps']
) {
  const requested = new Set(Array.isArray(selectedFields) ? selectedFields : []);
  const forbidden = new Set(FORBIDDEN_TRANSFER_FIELDS);
  const allowed = new Set(ALLOWED_TRANSFER_FIELDS);

  const snapshot = {
    learnerRef: fullRecord.learnerRef || fullRecord.learner_ref || null,
    includedFields: [],
    excludedCategories: ['peer_history', 'confidence_polls', 'raw_responses', 'classmates'],
    provenance: {
      sourceSchoolId: fullRecord.schoolId || fullRecord.school_id || null,
      sourceSchoolName: fullRecord.schoolName || fullRecord.school_name || null,
      snapshotCreatedAt: new Date().toISOString(),
    },
  };

  for (const field of requested) {
    if (forbidden.has(field) || !allowed.has(field)) {
      continue;
    }
    if (fullRecord[field] !== undefined) {
      snapshot[field] = structuredCloneSafe(fullRecord[field]);
      snapshot.includedFields.push(field);
    }
  }

  return snapshot;
}

function structuredCloneSafe(val) {
  if (val == null || typeof val !== 'object') return val;
  return JSON.parse(JSON.stringify(val));
}
