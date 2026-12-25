/* Additionne deux lignes d'ingrédients quand elles désignent la même chose à acheter.
   Au moindre doute (unités différentes, noms différents, quantité ambiguë), on garde deux lignes :
   mieux vaut une ligne de trop qu'un total faux. */
var INGREDIENTS = (function () {
  'use strict';

  var FRACTIONS = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3' };
  var NOMBRE = '\\d+(?:[.,]\\d+)?(?:\\/\\d+)?';
  var QUANTITE = new RegExp('^(' + NOMBRE + ')(?:\\s*(à|ou|-|–)\\s*(' + NOMBRE + '))?\\s*(?![\\d.,/%°])', 'i');
  // Chaque unité : famille, valeur dans la famille, écriture.
  var UNITES = [
    [/^(?:kg|kilos?|kilogrammes?)(?![a-zà-ÿ])\.?\s*/i, 'g', 1000, 'kg'],
    [/^(?:g|gr|grammes?)(?![a-zà-ÿ])\.?\s*/i, 'g', 1, 'g'],
    [/^(?:ml|millilitres?)(?![a-zà-ÿ])\.?\s*/i, 'ml', 1, 'ml'],
    [/^(?:cl|centilitres?)(?![a-zà-ÿ])\.?\s*/i, 'ml', 10, 'cl'],
    [/^(?:dl|décilitres?)(?![a-zà-ÿ])\.?\s*/i, 'ml', 100, 'dl'],
    [/^(?:l|litres?)(?![a-zà-ÿ])\.?\s*/i, 'ml', 1000, 'l'],
    [/^(?:c\.|cuill[èe]res?|cuill?\.?|cs\b|c)\s*à\s*(?:soupe|s\.?)(?![a-zà-ÿ])\s*/i, 'soupe', 1, 'c. à soupe'],
    [/^(?:c\.|cuill[èe]res?|cuill?\.?|c)\s*à\s*(?:café|c\.?)(?![a-zà-ÿ])\s*/i, 'cafe', 1, 'c. à café']
  ];

  function simplifier(t) {
    return t.toLowerCase().replace(/œ/g, 'oe').replace(/’/g, '\'').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function singulier(mot) { return mot.length > 3 ? mot.replace(/[sx]$/, '') : mot; }

  // « Œufs », « œuf » et « oeufs » donnent la même clé.
  function cle(nom) {
    return simplifier(nom).split(/[^a-z0-9%]+/).filter(Boolean).map(singulier).join(' ');
  }

  // Retire ce qui décrit la préparation sans changer ce qu'on achète.
  function epurer(nom) {
    var propre = nom.replace(/\s*\([^()]*\)/g, '').replace(/\s+/g, ' ').trim();
    propre = propre.replace(/,\s*(?:en |coup|hach|émin|pel|râp|cisel|épluch|lav|press|dénoyaut|finement|grossi|tranch|écras|concass)[^,\d]*$/i, '');
    var article = /^(?:d['’]|de |du |des )/i.exec(propre);
    var debut = article ? article[0] : '';
    var corps = propre.slice(debut.length);
    var fin = null;
    if (/^(?:beurre|margarine)/i.test(corps)) { fin = /,?\s+(?:très |bien )?(?:mou ou fondu|mou|ramolli|pommade|fondu|froid|tiède|tempéré|en morceaux|en dés|en cubes|en parcelles|à température ambiante)$/i; }
    else if (/^chocolat/i.test(corps)) { fin = /,?\s+(?:fondu|haché|en morceaux)$/i; }
    else if (/^(?:eau|lait|crème|bouillon)/i.test(corps)) { fin = /,?\s+(?:très |bien |à peine )?(?:froide?|tiède|chaude?|bouillante?|à température ambiante)$/i; }
    else if (/^(?:gros |petits? )?(?:œ|oe)ufs?(?![a-zà-ÿ])/i.test(corps)) {
      corps = corps.replace(/^(?:gros|petits?) /i, '');
      fin = /,?\s+(?:entiers?|battus?|durs?|mollets?|moyens?|frais|à température ambiante)$/i;
    }
    else if (/^(?:gousses? d['’]ail|oignons?|échalotes?|cébettes?|carottes?|persil|coriandre)(?![a-zà-ÿ])/i.test(corps)) {
      fin = /,?\s+(?:finement |grossièrement )?(?:haché|râpé|émincé|pressé|écrasé|ciselé|pelé|épluché)e?s?$/i;
    }
    while (fin && fin.test(corps)) { corps = corps.replace(fin, ''); }
    return debut + corps;
  }

  function valeur(t) {
    var p = t.replace(',', '.').split('/');
    return p[1] ? p[0] / p[1] : +p[0];
  }

  // Ligne -> { min, max, famille, unite, taille, nom, cle }, ou null si elle ne peut pas être additionnée.
  function analyser(ligne) {
    var texte = ligne.replace(/[½¼¾⅓⅔]/g, function (f) { return FRACTIONS[f]; }).trim();
    var q = QUANTITE.exec(texte);
    if (!q) { return null; }
    var suite = texte.slice(q[0].length);
    var r = { min: valeur(q[1]), max: valeur(q[3] || q[1]), famille: '', unite: '', taille: 1 };
    if (!(r.min > 0) || !(r.max >= r.min) || !isFinite(r.max)) { return null; }
    UNITES.some(function (u) {
      var m = u[0].exec(suite);
      if (!m) { return false; }
      r.famille = u[1]; r.taille = u[2]; r.unite = u[3];
      suite = suite.slice(m[0].length);
      return true;
    });
    // Une alternative ou une deuxième quantité dans la ligne : l'addition serait fausse.
    if (/\(\s*ou\s/i.test(suite) || /\set demie?(?![a-zà-ÿ])/i.test(suite)) { return null; }
    if (/\d/.test(suite.replace(/\b[TW]\s?\d+/gi, '').replace(/\d+(?:[.,]\d+)?\s*%/g, ''))) { return null; }
    r.nom = epurer(suite);
    // « 1/2 d'oignon » : sans unité, le « d' » n'a plus de sens une fois additionné.
    if (!r.famille) { r.nom = r.nom.replace(/^(?:d['’]|de |du |des )/i, ''); }
    r.cle = cle(r.nom.replace(/^(?:d['’]|de |du |des )/i, ''));
    return r.cle ? r : null;
  }

  function nombre(n) { return String(Math.round(n * 1000) / 1000).replace('.', ','); }

  var PLURIELS = { chou: 'choux', 'chou-fleur': 'choux-fleurs', bijou: 'bijoux' };

  // « oignon rouge » -> « oignons rouges » ; s'arrête au premier « de », « à », « en »…
  function pluriel(nom) {
    var fini = false;
    return nom.split(' ').map(function (mot) {
      if (!fini && /.,$/.test(mot)) { fini = true; return pluriel(mot.slice(0, -1)) + ','; }
      if (/^(?:de|d['’].*|du|des|à|a|au|aux|en|et|ou|pour|avec|sans|façon|type|granny|smith)$/i.test(mot) || /[^a-zà-ÿœ'’-]/i.test(mot)) { fini = true; }
      if (fini || /[sxz]$/i.test(mot)) { return mot; }
      if (PLURIELS[mot.toLowerCase()]) { return PLURIELS[mot.toLowerCase()]; }
      return mot + (/(?:au|eu)$/i.test(mot) ? 'x' : 's');
    }).join(' ');
  }

  function ecrire(r) {
    var min = r.min, max = r.max, unite = r.unite;
    if (r.famille === 'g' || r.famille === 'ml') {
      if (max >= 1000) { unite = r.famille === 'g' ? 'kg' : 'l'; min /= 1000; max /= 1000; }
      else if (r.taille !== 1) { min /= r.taille; max /= r.taille; }
    }
    if (unite !== 'kg' && unite !== 'l') { min = Math.round(min * 100) / 100; max = Math.round(max * 100) / 100; }
    return (min === max ? '' : nombre(min) + ' à ') + nombre(max) + ' ' + (unite ? unite + ' ' : '') + r.nom;
  }

  // Rend la ligne additionnée, ou null si les deux doivent rester séparées.
  function additionner(a, b) {
    var x = analyser(a), y = analyser(b);
    if (!x || !y || x.famille !== y.famille || x.cle !== y.cle) { return null; }
    var memeUnite = x.unite === y.unite;
    var r = {
      min: x.min * x.taille + y.min * y.taille, max: x.max * x.taille + y.max * y.taille,
      famille: x.famille, taille: memeUnite ? x.taille : 1, unite: memeUnite ? x.unite : x.famille,
      nom: x.nom
    };
    // Ce qui se compte s'accorde : une écriture déjà au pluriel est la plus sûre.
    if (!r.famille && r.max >= 2) {
      r.nom = x.max >= 2 ? x.nom : y.max >= 2 ? y.nom : pluriel(x.nom);
    }
    return ecrire(r);
  }

  // Sans quantité, « Persil (sauce) » et « persil » sont la même ligne.
  function pareilles(a, b) {
    if (/^\s*[\d½¼¾⅓⅔]/.test(a) || /^\s*[\d½¼¾⅓⅔]/.test(b)) { return false; }
    var x = cle(epurer(a));
    return x !== '' && x === cle(epurer(b));
  }

  return { analyser: analyser, additionner: additionner, pareilles: pareilles };
})();
