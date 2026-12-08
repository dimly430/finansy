/* Финансы — service worker: приложение открывается и без интернета */
const VERSION = 'fin-3.3.0';
const FONTS = 'fin-fonts';
const SHELL = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION && k !== FONTS; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // запросы к таблице никогда не кэшируются
  if (url.hostname.indexOf('google.com') >= 0 && url.hostname !== 'fonts.googleapis.com') return;
  if (url.hostname.indexOf('googleusercontent.com') >= 0) return;

  // шрифты: из кэша, в фоне обновляем
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(function (c) {
      return c.match(req).then(function (hit) {
        const net = fetch(req).then(function (r) { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }).catch(function () { return hit; });
        return hit || net;
      });
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;

  // страница: сначала сеть (до 3 секунд), иначе сохраненная версия
  if (req.mode === 'navigate') {
    e.respondWith(new Promise(function (resolve) {
      let done = false;
      const fallback = function () { caches.match('./index.html').then(function (r) { if (!done && r) { done = true; resolve(r); } }); };
      const t = setTimeout(fallback, 3000);
      fetch(req).then(function (r) {
        clearTimeout(t);
        if (r && r.ok) caches.open(VERSION).then(function (c) { c.put('./index.html', r.clone()); });
        if (!done) { done = true; resolve(r); }
      }).catch(function () { clearTimeout(t); fallback(); });
    }));
    return;
  }
  // остальное: из кэша, иначе из сети
  e.respondWith(caches.match(req).then(function (hit) { return hit || fetch(req); }));
});
