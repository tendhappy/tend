const CACHE_NAME = 'tend-release-1-offline-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './styles.css',
  './src/app.js',
  './src/core/crypto.js',
  './src/core/safety.js',
  './src/core/share.js',
  './src/data/i18n.js',
  './src/data/story.js',
  './src/data/guides.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Hard-wired safety rule: never proxy or fetch third-party external origins
  if (url.origin !== self.location.origin) {
    event.respondWith(new Response('Blocked external network call', { status: 403 }));
    return;
  }
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req).then((resp) => {
      if (resp && resp.status === 200) {
        const clone = resp.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
      }
      return resp;
    }).catch(() => caches.match('./index.html')))
  );
});
