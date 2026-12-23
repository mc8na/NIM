const prefix = `nim-shell:${self.registration.scope}:`;
const cacheName = `${prefix}v2`;
const files = [
  './', './index.html', './style.css', './app.mjs', './game.mjs', './cpu.mjs',
  './storage.mjs', './scores.mjs', './settings.mjs', './manifest.json', './icons/icon-192.png',
  './icons/icon-512.png'
];
const urls = new Set(files.map(file => new URL(file, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(
    files.map(file => new Request(new URL(file, self.registration.scope), { cache: 'reload' }))
  )));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key))
  )));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !urls.has(event.request.url)) return;
  event.respondWith(caches.open(cacheName).then(async cache =>
    (await cache.match(event.request)) || fetch(event.request)
  ));
});
