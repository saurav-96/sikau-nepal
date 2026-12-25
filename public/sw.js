/*
 * Sikau Nepal Service Worker
 * Security invariant:
 * - Caches ONLY public, non-sensitive app-shell static assets (manifest, icons, /_next/static/*).
 * - NEVER caches /api/* responses, authenticated portal HTML, student PII, or passport tokens.
 */

const CACHE_NAME = 'sikau-app-shell-v4';
const BASE_PREFIX = self.location.pathname.startsWith('/sikau-nepal/') ? '/sikau-nepal' : '';
const PUBLIC_SHELL_ASSETS = [
  `${BASE_PREFIX}/manifest.json`,
  `${BASE_PREFIX}/icons/sikau-icon.svg`,
  `${BASE_PREFIX}/learner.webp`,
  `${BASE_PREFIX}/cards/card-01-bikash.png`,
];

const PRIVATE_PATH_PREFIXES = [
  '/api/',
  '/teacher',
  '/school',
  '/student',
  '/embed',
  '/passport',
  '/print',
];

function stripBasePrefix(pathname) {
  if (BASE_PREFIX && pathname.startsWith(BASE_PREFIX)) {
    return pathname.slice(BASE_PREFIX.length) || '/';
  }
  return pathname;
}

function isPublicStaticAsset(url) {
  if (url.origin !== self.location.origin) {
    return false;
  }
  const pathname = url.pathname;
  const normalizedPath = stripBasePrefix(pathname);
  for (const prefix of PRIVATE_PATH_PREFIXES) {
    if (normalizedPath === prefix || normalizedPath.startsWith(prefix)) {
      return false;
    }
  }
  if (normalizedPath.startsWith('/_next/static/')) {
    return true;
  }
  return PUBLIC_SHELL_ASSETS.includes(pathname);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PUBLIC_SHELL_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CLEAR_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
    );
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Strictly skip private routes, API routes, and HTML navigation responses
  if (!isPublicStaticAsset(url)) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(request).then((networkResponse) => {
        if (!networkResponse || !networkResponse.ok || networkResponse.type !== 'basic') {
          return networkResponse;
        }
        const cacheControl = (networkResponse.headers.get('cache-control') || '').toLowerCase();
        if (cacheControl.includes('no-store') || cacheControl.includes('private')) {
          return networkResponse;
        }
        const copy = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
        return networkResponse;
      });
    })
  );
});
