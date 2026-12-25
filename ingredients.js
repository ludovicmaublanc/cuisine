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
    [/^(?:c\.|cuill[èe]res?|cuill?\.?|cs\b|c)\s*à\s*(?:soupe|s\.?)(?![a-zà-ÿ])(?:\s+rases?(?=\s))?\s*/i, 'soupe', 1, 'c. à soupe'],
    [/^(?:c\.|cuill[èe]res?|cuill?\.?|c)\s*à\s*(?:café|c\.?)(?![a-zà-ÿ])(?:\s+rases?(?=\s))?\s*/i, 'cafe', 1, 'c. à café']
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
    else if (/^(?:(?:gousses?|têtes?) d['’]ail|oignons?|échalotes?|cébettes?|carottes?|persil|coriandre)(?![a-zà-ÿ])/i.test(corps)) {
      fin = /,?\s+(?:finement |grossièrement )?(?:haché|râpé|émincé|pressé|écrasé|ciselé|pelé|épluché|rôti)e?s?$/i;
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
    var texte = ligne.replace(/[½¼¾⅓⅔]/g, function (f) { return FRACTIONS[f]; }).replace(/\s*\(\s*\d+\s*°C?\s*\)/, '').trim();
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
    // Une alternative ou un deuxième ingrédient dans la ligne : l'addition serait fausse.
    if (/\set (?:un|une|du|de la|des)\s/i.test(suite) || /^(?:de )?(?:chaque|bombée|pleine)/i.test(suite)) { return null; }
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

  // Avec « fractions », 0,5 s'écrit 1/2, sauf pour les poids et les volumes.
  var JOLIES = { '0,5': '1/2', '0,25': '1/4', '0,75': '3/4', '0,33': '1/3', '0,67': '2/3' };

  function ecrireQuantite(r, fractions) {
    if (r.famille === 'g' || r.famille === 'ml') { fractions = false; }
    var min = r.min, max = r.max, unite = r.unite;
    if (r.famille === 'g' || r.famille === 'ml') {
      if (max >= 1000) { unite = r.famille === 'g' ? 'kg' : 'l'; min /= 1000; max /= 1000; }
      else if (r.taille !== 1) { min /= r.taille; max /= r.taille; }
    }
    if (unite !== 'kg' && unite !== 'l') { min = Math.round(min * 100) / 100; max = Math.round(max * 100) / 100; }
    function dit(n) { return fractions && JOLIES[nombre(n)] || nombre(n); }
    return (min === max ? '' : dit(min) + ' à ') + dit(max) + (unite ? ' ' + unite : '');
  }

  function ecrire(r) { return ecrireQuantite(r) + ' ' + r.nom; }

  // Mots qui disent comment on compte, pas ce qu'on achète : « 2 gousses d'ail » -> ail, 2 gousses.
  var CONTENANTS = new RegExp('^((?:(?:petit|gros|bon|beau|bel|grand)(?:s|ne|nes|se|ses|le|les|e|es|x)?\\s+)?(?:' +
    'c\\.(?:\\s*à\\s*(?:soupe|café))?|cuill[èe]res?(?:\\s+à\\s+(?:soupe|café))?|' +
    '(?:gousse|sachet|pincée|tranche|boîte|tasse|verre|feuille(?!s? de brick)|branche|brin|tige|botte|bouquet|poignée|boule|tête|trait|bâton|quartier|rondelle|morceau|cube|paquet|pot|brique|portion|dose|goutte|barquette)[sx]?|' +
    'filets?(?=\\s+(?:généreux\\s+)?(?:d[\'’]huile|de miel|de vinaigre|de citron|de jus|de sirop))(?:\\s+généreux)?|noix(?=\\s+de\\s+(?:beurre|margarine))' +
    '))\\s+(?:de\\s+|d[\'’])(.+)$', 'i');

  // Poids moyens sans coquille, en grammes : un blanc, un jaune, un œuf entier. calories.js utilise les mêmes.
  var POIDS_OEUF = { blanc: 35, jaune: 18, entier: 50 };

  function enOeufs(n) { return nombre(n >= 3 ? Math.round(n) : Math.round(n * 2) / 2).replace(/^0,5$/, '1/2'); }

  // « 160 g de jaunes d'œufs » -> « environ 9 ». Rien si ce ne sont pas des œufs de poule pesés en grammes.
  function compterOeufs(r) {
    if (!r || r.famille !== 'g') { return ''; }
    var m = /^(?:de |d['’])?(?:(blanc|jaune)s? d['’])?(?:œ|oe)ufs?(?! (?:de|en|au|à la)(?![a-zà-ÿ]))(?![a-zà-ÿ])/i.exec(r.nom);
    if (!m) { return ''; }
    var poids = POIDS_OEUF[(m[1] || 'entier').toLowerCase()];
    var min = r.min * r.taille / poids, max = r.max * r.taille / poids;
    if (max < .4) { return ''; }
    min = enOeufs(Math.max(min, .5));
    max = enOeufs(Math.max(max, .5));
    return 'environ ' + (min === max ? '' : min + ' à ') + max;
  }

  // Pour la fiche recette : « 160 g de jaunes d'œufs (pâte) » -> « 160 g de jaunes d'œufs (environ 9, pâte) ».
  function avecOeufs(ligne) {
    var n = compterOeufs(analyser(ligne));
    if (!n) { return ligne; }
    var note = /^(.*)\(([^()]*)\)\s*$/.exec(ligne);
    return note ? note[1] + '(' + n + ', ' + note[2] + ')' : ligne + ' (' + n + ')';
  }

  // Pour la liste de courses : « 500 g de farine » -> « Farine (500 g) », suivi de « [2 recettes] » si plusieurs.
  function presenter(ligne, recettes) {
    var r = analyser(ligne);
    var precision = /\(([^()]*)\)\s*$/.exec(ligne);
    precision = precision ? precision[1] : '';
    if (r) { precision = /facultati|option/i.test(precision) ? 'facultatif' : ''; }
    else {
      // Quantité lisible mais précisée entre parenthèses, comme « 7 g de levure sèche (ou 20 g de fraîche) ».
      r = precision && analyser(ligne.replace(/\s*\([^()]*\)\s*$/, ''));
      if (!r) { return ligne; }
    }
    var oeufs = precision && !/facultatif/.test(precision) ? '' : compterOeufs(r);
    if (oeufs) { precision = oeufs + (precision ? ', ' + precision : ''); }
    var nom = r.nom.replace(/^(?:d['’]|de |du |des )/i, '');
    // ecrireQuantite attend des grammes ou des millilitres.
    r.min *= r.taille;
    r.max *= r.taille;
    var quantite = ecrireQuantite(r, true);
    var contenant = r.famille ? null : CONTENANTS.exec(nom);
    if (contenant) { quantite += ' ' + contenant[1]; nom = contenant[2]; }
    return nom.charAt(0).toUpperCase() + nom.slice(1) + ' (' + quantite + (precision ? ', ' + precision : '') + ')' +
      (recettes > 1 ? ' [' + recettes + '\u00a0recettes]' : '');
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

  return { analyser: analyser, additionner: additionner, presenter: presenter, avecOeufs: avecOeufs, enOeufs: enOeufs, pareilles: pareilles };
})();
