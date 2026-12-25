/* Garde l'appli utilisable sans Internet.
   Le réseau passe toujours en premier : une mise à jour arrive donc dès l'ouverture,
   sans dépendre de la mise à jour de ce fichier, peu fiable sur iOS 12. */
var CACHE = 'cuisine-hors-ligne';
var ATTENTE = 4000; // au-delà, afficher la copie gardée sur l'iPad
var FICHIERS = [
  './', 'index.html', 'style.css', 'recettes.js', 'qrcode.js', 'couleurs.js', 'ingredients.js', 'calories.js', 'classement.js', 'app.js', 'manifest.json', 'liste.html',
  'fonts/barlow-latin-400-normal.woff2',
  'fonts/barlow-latin-600-normal.woff2',
  'fonts/barlow-condensed-latin-600-normal.woff2',
  'icones/icone-152.png', 'icones/icone-180.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FICHIERS.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (noms) {
    return Promise.all(noms.map(function (n) {
      // D'autres applis peuvent partager la même adresse : ne toucher qu'à nos caches.
      if (n.indexOf('cuisine-') === 0 && n !== CACHE) { return caches.delete(n); }
    }));
  }).then(function () { return self.clients.claim(); }));
});

function copie(adresse) {
  return caches.open(CACHE).then(function (c) { return c.match(adresse); });
}

function reseau(adresse) {
  return fetch(adresse, { cache: 'no-cache', credentials: 'same-origin' }).then(function (r) {
    if (r.ok) {
      var double = r.clone();
      caches.open(CACHE).then(function (c) { return c.put(adresse, double); }).catch(function () {});
    }
    return r;
  });
}

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || e.request.url.indexOf(self.location.origin) !== 0) { return; }
  var adresse = e.request.url.split(/[?#]/)[0];
  e.respondWith(new Promise(function (repondre, echouer) {
    var minuterie = setTimeout(function () {
      copie(adresse).then(function (r) { if (r) { repondre(r); } });
    }, ATTENTE);
    reseau(adresse).then(function (r) {
      clearTimeout(minuterie);
      if (r.ok) { repondre(r); return; }
      return copie(adresse).then(function (c) { repondre(c || r); });
    }).catch(function (erreur) {
      clearTimeout(minuterie);
      copie(adresse).then(function (c) { if (c) { repondre(c); } else { echouer(erreur); } }, echouer);
    });
  }));
});
