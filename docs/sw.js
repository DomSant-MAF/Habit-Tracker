// Keeps a full copy of the app on the device so it opens without a connection.
// The next two lines are written by scripts/stamp.mjs.
const VERSION = '08f91230f51f';
const FILES = ["app.js","game.js","icons/180.png","icons/192.png","icons/512.png","index.html","logic.js","manifest.webmanifest","rewards.js","store.js","style.css"];
const CACHE = 'habits-' + VERSION;

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('habits-') && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const wanted = e.request.mode === 'navigate' ? 'index.html' : e.request;
  e.respondWith(caches.open(CACHE).then(c => c.match(wanted, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
