/* Garde l'appli utilisable sans Internet. Changer VERSION à chaque mise à jour. */
var VERSION = 'cuisine-1';
var FICHIERS = [
  './', 'index.html', 'style.css', 'recettes.js', 'app.js', 'manifest.json',
  'fonts/barlow-latin-400-normal.woff2',
  'fonts/barlow-latin-600-normal.woff2',
  'fonts/barlow-condensed-latin-600-normal.woff2',
  'icones/icone-152.png', 'icones/icone-180.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(FICHIERS.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (noms) {
    return Promise.all(noms.map(function (n) {
      // D'autres applis peuvent partager la même adresse : ne toucher qu'à nos caches.
      if (n.indexOf('cuisine-') === 0 && n !== VERSION) { return caches.delete(n); }
    }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || e.request.url.indexOf(self.location.origin) !== 0) { return; }
  e.respondWith(caches.open(VERSION).then(function (c) {
    return c.match(e.request, { ignoreSearch: true });
  }).then(function (r) { return r || fetch(e.request); }));
});
