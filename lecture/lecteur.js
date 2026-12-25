/* Lit le texte d'une photo de recette, sur l'iPad et sans Internet.
   Moteur : Tesseract (tesseract.js-core 4.0.4, licence Apache 2.0). Ne pas passer à la version 5 ou plus :
   son fichier wasm utilise des instructions que Safari 12 ne connaît pas.
   Reçoit { gris: ArrayBuffer, largeur, hauteur } ; renvoie { avance: 0 à 1 }, puis { texte } ou { erreur }. */
'use strict';

var moteur = null;
var debut = 0;
var part = 0;

function charger(nom) {
  return fetch(nom).then(function (r) {
    if (!r.ok) { throw new Error(nom + ' : ' + r.status); }
    return r.arrayBuffer();
  });
}

function preparer() {
  if (moteur) { return Promise.resolve(moteur); }
  return Promise.all([charger('tesseract-core.wasm'), charger('fra.traineddata')]).then(function (f) {
    importScripts('tesseract-core.js');
    return TesseractCore({
      wasmBinary: f[0],
      TesseractProgress: function (p) { postMessage({ avance: debut + part * Math.max(0, (p - 30) / 70) }); }
    }).then(function (module) {
      module.FS.writeFile('./fra.traineddata', new Uint8Array(f[1]));
      var api = new module.TessBaseAPI();
      if (api.Init(null, 'fra', 1) === -1) { throw new Error('langue'); }
      api.SetVariable('user_defined_dpi', '300');
      moteur = { module: module, api: api };
      return moteur;
    });
  });
}

// Efface les ombres : chaque point est comparé à la clarté du papier autour de lui.
function eclaircir(gris, l, h) {
  var pas = 16;
  var cl = Math.ceil(l / pas);
  var ch = Math.ceil(h / pas);
  var fond = new Float32Array(cl * ch);
  var x, y, i;
  for (y = 0; y < h; y++) {
    for (x = 0; x < l; x++) {
      i = (y / pas | 0) * cl + (x / pas | 0);
      if (gris[y * l + x] > fond[i]) { fond[i] = gris[y * l + x]; }
    }
  }
  var lisse = new Float32Array(cl * ch);
  for (y = 0; y < ch; y++) {
    for (x = 0; x < cl; x++) {
      var somme = 0;
      var n = 0;
      for (var b = Math.max(0, y - 2); b <= Math.min(ch - 1, y + 2); b++) {
        for (var a = Math.max(0, x - 2); a <= Math.min(cl - 1, x + 2); a++) { somme += fond[b * cl + a]; n++; }
      }
      lisse[y * cl + x] = Math.max(40, somme / n);
    }
  }
  for (y = 0; y < h; y++) {
    for (x = 0; x < l; x++) {
      i = y * l + x;
      gris[i] = Math.min(255, gris[i] / lisse[(y / pas | 0) * cl + (x / pas | 0)] * 255);
    }
  }
}

function pgm(gris, l, h) {
  var tete = 'P5\n' + l + ' ' + h + '\n255\n';
  var t = new Uint8Array(tete.length + gris.length);
  for (var i = 0; i < tete.length; i++) { t[i] = tete.charCodeAt(i); }
  t.set(gris, tete.length);
  return t;
}

function mots(api) {
  return api.GetTSVText(0).split('\n').map(function (l) { return l.split('\t'); }).filter(function (c) {
    return c[0] === '5' && +c[10] > 30 && /[a-zà-ÿ0-9]/i.test(c[11] || '');
  }).map(function (c) { return { x: +c[6], y: +c[7], l: +c[8], h: +c[9] }; });
}

function cadre(m) {
  var g = Infinity, t = Infinity, d = 0, b = 0;
  m.forEach(function (c) { g = Math.min(g, c.x); t = Math.min(t, c.y); d = Math.max(d, c.x + c.l); b = Math.max(b, c.y + c.h); });
  return { x: g, y: t, l: d - g, h: b - t };
}

// Plus grand vide entre des mots, dans le sens des x (debut 'x', taille 'l') ou des y ('y', 'h').
function vide(m, origine, taille) {
  var tries = m.slice().sort(function (a, b) { return a[origine] - b[origine]; });
  var fin = -Infinity;
  var meilleur = { taille: 0, place: 0 };
  tries.forEach(function (c) {
    if (fin > -Infinity && c[origine] - fin > meilleur.taille) { meilleur = { taille: c[origine] - fin, place: (c[origine] + fin) / 2 }; }
    fin = Math.max(fin, c[origine] + c[taille]);
  });
  return meilleur;
}

// Découpe la page en blocs lus l'un après l'autre : colonnes, puis titres au-dessus des colonnes.
function blocs(m, corps) {
  if (m.length < 6) { return [m]; }
  function couper(place, origine, taille) {
    var avant = m.filter(function (c) { return c[origine] + c[taille] / 2 < place; });
    var apres = m.filter(function (c) { return c[origine] + c[taille] / 2 >= place; });
    return avant.length && apres.length ? [avant, apres] : null;
  }
  var parts;
  var v = vide(m, 'x', 'l');
  if (v.taille > corps * 1.2) {
    parts = couper(v.place, 'x', 'l');
    // Une vraie colonne a plusieurs lignes ; sinon ce sont des numéros ou des puces à garder avec leur ligne.
    if (parts && cadre(parts[0]).h > corps * 4 && cadre(parts[1]).h > corps * 4 && cadre(parts[0]).l > corps * 4 && cadre(parts[1]).l > corps * 4) {
      return blocs(parts[0], corps).concat(blocs(parts[1], corps));
    }
  }
  // Un titre au-dessus cache les colonnes : essayer sous chaque ligne, de haut en bas.
  var hauts = m.map(function (c) { return c.y; }).sort(function (a, b) { return a - b; });
  for (var i = 1; i < hauts.length; i++) {
    if (hauts[i] - hauts[i - 1] < corps * 0.6) { continue; }
    var bas = m.filter(function (c) { return c.y >= hauts[i]; });
    if (bas.length < 6) { break; }
    var w = vide(bas, 'x', 'l');
    if (w.taille <= corps * 1.2) { continue; }
    var g = cadre(bas.filter(function (c) { return c.x + c.l / 2 < w.place; }));
    var d = cadre(bas.filter(function (c) { return c.x + c.l / 2 >= w.place; }));
    if (g.h > corps * 4 && d.h > corps * 4 && g.l > corps * 4 && d.l > corps * 4) {
      return [m.filter(function (c) { return c.y < hauts[i]; })].concat(blocs(bas, corps));
    }
  }
  return [m];
}

function lire(gris, l, h) {
  return preparer().then(function (t) {
    var api = t.api;
    eclaircir(gris, l, h);
    t.module.FS.writeFile('/input', pgm(gris, l, h));
    debut = 0.05;
    part = 0.4;
    api.SetPageSegMode(3);
    if (api.SetImageFile(1, 0) === 1) { throw new Error('image'); }
    api.FindLines();
    var angle = api.GetGradient();
    if (Math.abs(angle) >= 0.005) { api.SetImageFile(1, angle); }
    api.Recognize(null);
    var m = mots(api);
    if (!m.length) { return ''; }
    var hauteurs = m.map(function (c) { return c.h; }).sort(function (a, b) { return a - b; });
    var corps = hauteurs[hauteurs.length >> 1];
    var zones = blocs(m, corps);
    if (zones.length === 1) { return api.GetUTF8Text(); }
    // Chaque colonne est relue seule, pour que ses lignes ne se mélangent pas à celles d'à côté.
    api.SetPageSegMode(6);
    return zones.map(function (z, i) {
      var c = cadre(z);
      var marge = Math.round(corps * 0.5);
      debut = 0.45 + 0.55 * i / zones.length;
      part = 0.55 / zones.length;
      api.SetRectangle(Math.max(0, c.x - marge), Math.max(0, c.y - marge), c.l + 2 * marge, c.h + 2 * marge);
      api.Recognize(null);
      return api.GetUTF8Text();
    }).join('\n');
  });
}

onmessage = function (e) {
  lire(new Uint8Array(e.data.gris), e.data.largeur, e.data.hauteur).then(function (texte) {
    postMessage({ texte: texte });
  }).catch(function (erreur) { postMessage({ erreur: String(erreur && erreur.message || erreur) }); });
};
