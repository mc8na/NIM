const prefix = `nim-shell:${self.registration.scope}:`;
const cacheName = `${prefix}v9`;
const files = [
  './', './index.html', './style.css', './app.mjs', './game.mjs', './cpu.mjs',
  './storage.mjs', './scores.mjs', './daily.mjs', './puzzles.mjs', './puzzle-storage.mjs',
  './share.mjs', './settings.mjs', './i18n.mjs', './manifest.json', './winter-scene.svg',
  './santa-hat.svg', './icons/icon-192.png',
  './icons/icon-512.png'
];
const urls = new Set(files.map(file => new URL(file, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(
    files.map(file => new Request(new URL(file, self.registration.scope), { cache: 'reload' }))
  )).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key))
    )),
    self.clients.claim()
  ]));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !urls.has(event.request.url)) return;
  event.respondWith(caches.open(cacheName).then(async cache => {
    try {
      const response = await fetch(event.request);
      if (response.ok) await cache.put(event.request, response.clone());
      return response;
    } catch {
      return (await cache.match(event.request)) ?? Response.error();
    }
  }));
});
