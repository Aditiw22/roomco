// RoomCo service worker: app-shell caching, offline fallback, never touches /api/.
// Bump VERSION whenever you ship breaking asset changes.
const sw = globalThis;
const VERSION = 'roomco-v3';
const SHELL = ['/', '/offline.html', '/assets/css/offline.css', '/manifest.webmanifest'];

sw.addEventListener('install', (event) => {
  event.waitUntil(
    sw.caches
      .open(VERSION)
      .then((cache) => Promise.allSettled(SHELL.map((url) => cache.add(url))))
      .then(() => sw.skipWaiting())
  );
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    sw.caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== VERSION).map((k) => sw.caches.delete(k)))
      )
      .then(() => sw.clients.claim())
  );
});

sw.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') {
    return;
  }
  const url = new sw.URL(req.url);
  if (url.origin !== sw.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      sw
        .fetch(req)
        .catch(() => sw.caches.match('/').then((hit) => hit || sw.caches.match('/offline.html')))
    );
    return;
  }

  event.respondWith(
    sw.caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(req);
      const network = sw
        .fetch(req)
        .then((res) => {
          if (res.ok) {
            cache.put(req, res.clone());
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
