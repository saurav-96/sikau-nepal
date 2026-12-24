/**
 * Sikau Nepal — Offline Encrypted Storage Cryptography (Web Crypto AES-GCM 256-bit)
 *
 * Security design:
 *  - Device-bound AES-GCM 256-bit CryptoKey stored as non-extractable inside IndexedDB `keys` store.
 *  - Key is strictly isolated per `userId` (`key:${userId}`) and deleted on sign-out or revocation.
 *  - If Web Crypto or IndexedDB is unavailable (e.g. non-secure HTTP context or restricted private browsing),
 *    `isSecureOfflineStorageAvailable()` returns false so the UI falls back to paper-only mode.
 */

const DB_NAME = 'sikau_nepal_offline_v1';
const DB_VERSION = 1;
const KEY_STORE = 'keys';

// In-memory key fallback used ONLY when running automated tests in Node without browser IndexedDB
const memoryKeys = new Map();

function isNodeTestEnv() {
  return typeof window === 'undefined' && typeof indexedDB === 'undefined';
}

/**
 * Returns true when browser supports encrypted device-bound offline storage (Secure Context + SubtleCrypto + IndexedDB).
 */
export function isSecureOfflineStorageAvailable() {
  const hasCrypto = Boolean(
    globalThis.crypto &&
      globalThis.crypto.subtle &&
      typeof globalThis.crypto.getRandomValues === 'function'
  );
  if (!hasCrypto) return false;
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return false;
  }
  return typeof globalThis.indexedDB !== 'undefined';
}

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

function base64ToBytes(b64) {
  if (typeof atob === 'function') {
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

function openKeyDb() {
  return new Promise((resolve, reject) => {
    const req = globalThis.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('packs')) db.createObjectStore('packs', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('conflicts')) db.createObjectStore('conflicts', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('keys')) db.createObjectStore('keys', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readStoredKey(keyId) {
  if (isNodeTestEnv()) {
    return memoryKeys.get(keyId) || null;
  }
  if (!isSecureOfflineStorageAvailable()) return null;
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(KEY_STORE, 'readonly');
    const req = tx.objectStore(KEY_STORE).get(keyId);
    req.onsuccess = () => resolve(req.result ? req.result.cryptoKey : null);
    req.onerror = () => reject(req.error);
  });
}

async function writeStoredKey(keyId, cryptoKey) {
  if (isNodeTestEnv()) {
    memoryKeys.set(keyId, cryptoKey);
    return;
  }
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(KEY_STORE, 'readwrite');
    tx.objectStore(KEY_STORE).put({ key: keyId, cryptoKey, createdAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Retrieve or generate a non-extractable AES-GCM 256-bit device key scoped to `userId`.
 */
export async function getOrCreateDeviceKey(userId) {
  if (!userId) {
    throw new Error('userId is required to access a device encryption key.');
  }
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto SubtleCrypto is unavailable in this environment.');
  }
  const keyId = `key:${userId}`;
  const existing = await readStoredKey(keyId);
  if (existing) return existing;

  const cryptoKey = await globalThis.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // non-extractable device-bound key
    ['encrypt', 'decrypt']
  );

  await writeStoredKey(keyId, cryptoKey);
  return cryptoKey;
}

/**
 * Encrypt any JSON-serializable payload with AES-GCM and a fresh 96-bit random IV.
 */
export async function encryptPayload(payload, cryptoKey) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto SubtleCrypto is unavailable.');
  }
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    encoded
  );
  return {
    alg: 'AES-GCM',
    v: 1,
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
  };
}

/**
 * Decrypt an AES-GCM envelope produced by `encryptPayload`.
 */
export async function decryptPayload(envelope, cryptoKey) {
  if (!envelope || envelope.alg !== 'AES-GCM' || !envelope.iv || !envelope.ciphertext) {
    throw new Error('Invalid encrypted offline payload envelope.');
  }
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const plainBuffer = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    ciphertext
  );
  return JSON.parse(new TextDecoder().decode(plainBuffer));
}

/**
 * Permanently delete a user's device encryption key (called on sign-out or teacher revocation).
 */
export async function deleteDeviceKey(userId) {
  if (!userId) return;
  const keyId = `key:${userId}`;
  memoryKeys.delete(keyId);
  if (isNodeTestEnv() || !isSecureOfflineStorageAvailable()) return;
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(KEY_STORE, 'readwrite');
    tx.objectStore(KEY_STORE).delete(keyId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
