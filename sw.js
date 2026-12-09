const CACHE_NAME = 'utt-bus-v10';

const STATIC_HOSTS = [
  'cdn.jsdelivr.net',
  'cdnjs.cloudflare.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'www.gstatic.com',
  'unpkg.com'
];

const CORE_ASSETS = [
  './',
  './index.html',
  './admin.html',
  './admin.css',
  './admin-core.js',
  './admin-modules.js',
  './manifest.json',
  './admin-manifest.json',
  './logo.png',
  './icon.jpg'
];

// Install: Pre-cache core assets & activate immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(CORE_ASSETS).catch(() => {});
    })
  );
  self.skipWaiting();
});

// Activate: Delete all outdated caches (v1 - v9) & take control immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Fetch Strategy
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Skip Firestore API & real-time database requests
  if (
    url.hostname.includes('firestore.googleapis.com') ||
    (url.hostname.includes('googleapis.com') && url.pathname.includes('/google.firestore'))
  ) {
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;

  // 1. Network-First (with cache fallback) for local HTML, CSS, JS, and Manifests
  // Ensures code updates on GitHub Pages load immediately without stale cache issues
  if (
    isSameOrigin &&
    (
      url.pathname.endsWith('/') ||
      url.pathname.endsWith('.html') ||
      url.pathname.endsWith('.css') ||
      url.pathname.endsWith('.js') ||
      url.pathname.endsWith('.json')
    )
  ) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // 2. Stale-While-Revalidate for external CDN libraries, fonts, and images (logo.png, icon.jpg)
  if (
    STATIC_HOSTS.includes(url.hostname) ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.jpg') ||
    url.pathname.endsWith('.jpeg') ||
    url.pathname.endsWith('.webp') ||
    url.pathname.endsWith('.ico')
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cachedResponse = await cache.match(event.request);
        const fetchPromise = fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => cachedResponse);

        return cachedResponse || fetchPromise;
      })
    );
  }
});
