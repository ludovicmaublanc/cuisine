/* Calcule toutes les teintes de l'appli à partir d'une seule couleur choisie.
   Chaque texte garde un contraste d'au moins 4,5 avec ce qui est derrière lui.
   Une teinte s'écrit { t: 0 à 360, s: 0 à 1, l: 0 à 1 } : teinte, saturation, luminosité. */
var COULEURS_CUISINE = (function () {
  'use strict';

  var BLANC = [255, 255, 255];
  var NOIR = [11, 18, 32];
  var LISIBLE = 4.5;

  function rvb(c) {
    var t = ((c.t % 360) + 360) % 360 / 60;
    var ecart = (1 - Math.abs(2 * c.l - 1)) * c.s;
    var x = ecart * (1 - Math.abs(t % 2 - 1));
    var base = c.l - ecart / 2;
    var p = t < 1 ? [ecart, x, 0] : t < 2 ? [x, ecart, 0] : t < 3 ? [0, ecart, x] : t < 4 ? [0, x, ecart] : t < 5 ? [x, 0, ecart] : [ecart, 0, x];
    return p.map(function (v) { return Math.round((v + base) * 255); });
  }

  function depuisHexa(h) {
    var p = [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16) / 255; });
    var max = Math.max.apply(null, p), min = Math.min.apply(null, p), e = max - min, l = (max + min) / 2;
    var t = !e ? 0 : max === p[0] ? (p[1] - p[2]) / e : max === p[1] ? 2 + (p[2] - p[0]) / e : 4 + (p[0] - p[1]) / e;
    return { t: (t * 60 + 360) % 360, s: e ? e / (1 - Math.abs(2 * l - 1)) : 0, l: l };
  }

  function css(c) { return 'rgb(' + (c.length ? c : rvb(c)).join(',') + ')'; }

  function luminance(p) {
    var v = p.map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }

  function contraste(a, b) {
    var x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  function avec(c, s, l, decalage) { return { t: c.t + (decalage || 0), s: Math.min(1, s), l: Math.max(0, Math.min(1, l)) }; }

  // Éclaircit (pas > 0) ou assombrit (pas < 0) jusqu'à être lisible avec toutes les couleurs données.
  function jusquaLisible(c, avecCouleurs, pas) {
    var r = { t: c.t, s: c.s, l: c.l };
    function assez() { return avecCouleurs.every(function (a) { return contraste(rvb(r), a) >= LISIBLE; }); }
    while (!assez() && r.l > 0 && r.l < 1) { r.l = Math.max(0, Math.min(1, r.l + pas)); }
    return r;
  }

  // Encres secondaires de style.css, en effet verre : jour, puis nuit.
  var DOUCE_JOUR = [51, 65, 90];
  var DOUCE_NUIT = [169, 182, 204];

  function palette(c) {
    var fort = c;
    var texte = BLANC;
    if (contraste(rvb(c), BLANC) < LISIBLE) {
      if (contraste(rvb(c), NOIR) >= LISIBLE) { texte = NOIR; }
      else { fort = jusquaLisible(c, [BLANC], -0.005); }
    }
    var clair = avec(fort, fort.s * 0.9, fort.l + (texte === NOIR ? 0.1 : 0.09));
    if (contraste(rvb(clair), texte) < LISIBLE) { clair = avec(fort, fort.s, fort.l - 0.07); }

    var gris = c.s < 0.08;
    var vif = gris ? c.s : Math.max(0.45, Math.min(0.85, c.s));
    var fond = avec(c, Math.min(c.s, 0.24), 0.925);
    var ecarts = gris ? [0, 0, 0] : [0, 42, -38];
    var halos = ecarts.map(function (d) { return jusquaLisible(avec(c, vif, 0.78, d), [DOUCE_JOUR], 0.01); });
    var encre = avec(c, c.s, Math.min(c.l, 0.4));

    var nuit = {
      fort: avec(c, Math.min(c.s, 0.62), 0.13), clair: avec(c, Math.min(c.s, 0.55), 0.23),
      fond: avec(c, Math.min(c.s, 0.6), 0.03), surface: avec(c, Math.min(c.s, 0.5), 0.09),
      joint: avec(c, Math.min(c.s, 0.4), 0.21)
    };
    nuit.halos = ecarts.map(function (d) { return jusquaLisible(avec(c, vif * 0.8, 0.24, d), [DOUCE_NUIT], -0.01); });
    nuit.action = jusquaLisible(avec(c, gris ? c.s : Math.max(0.4, Math.min(0.75, c.s)), 0.76), [rvb(nuit.surface)].concat(nuit.halos.map(rvb)), 0.01);

    return {
      jour: {
        email: fort, 'email-clair': clair, 'sur-email': texte, fond: fond,
        'citron-plaque': texte === NOIR ? NOIR : [255, 207, 51],
        action: jusquaLisible(encre, [rvb(fond), BLANC], -0.01),
        'action-verre': jusquaLisible(encre, halos.map(rvb).concat([rvb(fond)]), -0.01),
        'halo-1': halos[0], 'halo-2': halos[1], 'halo-3': halos[2]
      },
      nuit: {
        email: nuit.fort, 'email-clair': nuit.clair, 'sur-email': BLANC, fond: nuit.fond,
        surface: nuit.surface, joint: nuit.joint, 'citron-plaque': [255, 207, 51],
        action: nuit.action, 'action-verre': nuit.action,
        'halo-1': nuit.halos[0], 'halo-2': nuit.halos[1], 'halo-3': nuit.halos[2]
      }
    };
  }

  // Règles CSS d'une couleur. Pour une couleur prête, seules les teintes propres à l'effet verre sont écrites.
  function regles(nom, c, tout) {
    var p = palette(c);
    function bloc(teintes) {
      return Object.keys(teintes).filter(function (k) { return tout || /^(halo|action-verre)/.test(k); })
        .map(function (k) { return '--' + k + ':' + css(teintes[k]); }).join(';');
    }
    return '[data-couleur="' + nom + '"]{' + bloc(p.jour) + '}[data-couleur="' + nom + '"] .nuit{' + bloc(p.nuit) + '}';
  }

  return { rvb: rvb, css: css, depuisHexa: depuisHexa, contraste: contraste, palette: palette, regles: regles };
})();
