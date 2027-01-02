/* Tableau de bord de cuisine.
   Cible : Safari sur iOS 12. Écrit en ES5, sans bibliothèque ni étape de construction. */
(function () {
  'use strict';

  var VERSION = 50; // à augmenter à chaque mise à jour, pour que l'iPad la remarque
  var CLE = 'cuisine-v1';
  var MINUTE = 60000;
  var SVG = 'http://www.w3.org/2000/svg';

  function $(id) { return document.getElementById(id); }

  /* ---------- Données, gardées sur l'iPad ---------- */

  var donnees = lire();

  function lire() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(CLE)); } catch (e) { /* données illisibles */ }
    d = d || {};
    if (!d.recettes) {
      d.recettes = RECETTES_DEPART.map(function (r) {
        var copie = JSON.parse(JSON.stringify(r));
        copie.id = nouvelId();
        return copie;
      });
    }
    // Les recettes de départ copiées avant la version 9 n'avaient pas de catégorie.
    d.recettes.forEach(function (r) {
      if (r.categories) { return; }
      RECETTES_DEPART.forEach(function (depart) {
        if (depart.titre === r.titre && depart.categories) { r.categories = depart.categories.slice(); }
      });
    });
    d.courses = d.courses || [];
    // Avant la version 28, les ingrédients gardaient l'écriture de la recette.
    d.courses.forEach(function (c) {
      if (c.recettes && !c.ligne) { c.ligne = c.texte; c.texte = INGREDIENTS.presenter(c.ligne, c.recettes.length); }
      // Avant la version 30, le nombre d'œufs n'était pas écrit à côté des grammes.
      else if (c.ligne && INGREDIENTS.avecOeufs(c.ligne) !== c.ligne) { c.texte = INGREDIENTS.presenter(c.ligne, c.recettes.length); }
    });
    d.habitudes = d.habitudes || {};
    d.taches = d.taches || [];
    d.agenda = d.agenda || [];
    d.agendaTel = d.agendaTel || null; // { recu, evenements } envoyés par l'iPhone
    d.minuteurs = d.minuteurs || [];
    d.ville = d.ville || null;
    d.meteo = d.meteo || null;
    // Avant la version 40, une seule ville : elle devient le premier favori.
    d.villes = d.villes || (d.ville ? [d.ville] : []);
    d.sonnerie = d.sonnerie || 'carillon';
    d.deplies = d.deplies || {}; // catégories ouvertes dans les réglages
    d.duree = d.duree || [0, 5, 0]; // heures, minutes, secondes
    d.couleur = d.couleur || 'bleu'; // ou 'perso', avec d.teinte
    d.teinte = d.teinte || null;
    d.effet = d.effet || 'aucun';
    d.videos = d.videos || {}; // id de recette : taille en octets, ou 1 si elle n'est pas encore mesurée ; les fichiers sont dans IndexedDB
    d.envois = d.envois || {}; // vidéos attendues du téléphone : { place: { recette, cle, le } }, sans cle pour un réel partagé ; essais, apres et echec si la réception échoue
    d.partage = d.partage || { code: '', lu: '', recues: {} };
    d.partage.reclassees = d.partage.reclassees || {}; // id de recette : dernier classement reçu
    if (d.nuitAuto === undefined) { d.nuitAuto = true; }
    return d;
  }

  function garder() {
    try {
      localStorage.setItem(CLE, JSON.stringify(donnees));
    } catch (e) {
      dire('Enregistrement impossible : la mémoire de Safari est pleine ou bloquée.');
    }
  }

  function nouvelId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /* ---------- Petits outils ---------- */

  // Construit un élément. Le texte passe toujours par des nœuds texte, jamais par du HTML.
  function h(balise, options, enfants) {
    var el = document.createElement(balise);
    var o = options || {};
    Object.keys(o).forEach(function (k) {
      if (k === 'clic') { el.addEventListener('click', o[k]); }
      else if (k === 'envoi') {
        el.addEventListener('submit', function (e) { e.preventDefault(); o.envoi(e); });
      }
      else if (k === 'classe') { el.className = o[k]; }
      else if (k === 'valeur') { el.value = o[k]; }
      else if (o[k] !== null && o[k] !== undefined && o[k] !== false) { el.setAttribute(k, o[k]); }
    });
    [].concat(enfants === undefined ? [] : enfants).forEach(function (x) {
      if (x === null || x === undefined || x === false) { return; }
      el.appendChild(typeof x === 'object' ? x : document.createTextNode(x));
    });
    return el;
  }

  function vider(el) { while (el.firstChild) { el.removeChild(el.firstChild); } }

  function remplir(el, enfants) {
    vider(el);
    enfants.forEach(function (x) { if (x) { el.appendChild(x); } });
  }

  function dessin(chemins, taille, classe) {
    var s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', '0 0 48 48');
    s.setAttribute('width', taille);
    s.setAttribute('height', taille);
    s.setAttribute('aria-hidden', 'true');
    if (classe) { s.setAttribute('class', classe); }
    chemins.forEach(function (c) {
      var p = document.createElementNS(SVG, 'path');
      p.setAttribute('d', c[0]);
      p.setAttribute('class', c[1]);
      s.appendChild(p);
    });
    return s;
  }

  function etoile(taille) { return dessin([['M24 5l5.9 12 13.2 1.9-9.6 9.3 2.3 13.2L24 35.2l-11.8 6.2 2.3-13.2-9.6-9.3L18.1 17z', 'etoile']], taille); }
  function camera(taille) {
    var s = dessin([['M4 12h28v24H4z', 'camera'], ['M32 21l12-7v20l-12-7z', 'camera']], taille);
    s.removeAttribute('aria-hidden');
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', 'avec vidéo');
    return s;
  }

  function croix() { return dessin([['M14 14L34 34M34 14L14 34', 'trait']], 24); }

  function deux(n) { return (n < 10 ? '0' : '') + n; }

  function majuscule(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  function jourIso(d) { return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()); }

  function depuisIso(iso) {
    var p = iso.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2], 12);
  }

  var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
    'septembre', 'octobre', 'novembre', 'décembre'];

  function dateLongue(d) {
    return JOURS[d.getDay()] + ' ' + (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + MOIS[d.getMonth()];
  }

  function nomDuJour(iso) {
    var demain = new Date();
    demain.setDate(demain.getDate() + 1);
    if (iso === jourIso(new Date())) { return 'Aujourd\'hui'; }
    if (iso === jourIso(demain)) { return 'Demain'; }
    return majuscule(dateLongue(depuisIso(iso)));
  }

  /* ---------- Message en bas d'écran, avec annulation ---------- */

  var finMessage = null;

  function dire(texte, annuler, libelle) {
    var zone = $('message');
    clearTimeout(finMessage);
    remplir(zone, [
      h('span', {}, texte),
      annuler && h('button', { type: 'button', clic: function () { zone.className = ''; annuler(); } }, libelle || 'Annuler')
    ]);
    zone.className = 'visible';
    finMessage = setTimeout(function () { zone.className = ''; }, annuler ? 7000 : 3500);
  }

  // Retire un élément d'une liste, avec possibilité de revenir en arrière.
  function retirer(liste, element, texte) {
    var place = liste.indexOf(element);
    if (place < 0) { return; }
    liste.splice(place, 1);
    garder();
    afficher();
    dire(texte, function () {
      liste.splice(Math.min(place, liste.length), 0, element);
      garder();
      afficher();
    });
  }

  /* ---------- Son : une sonnerie répétée jusqu'à l'arrêt ---------- */

  var audio = null;
  var prochainCarillon = 0;

  // iOS n'autorise le son qu'après un toucher : on le débloque à chaque contact.
  function debloquerSon() {
    var Contexte = window.AudioContext || window.webkitAudioContext;
    if (!Contexte) { return; }
    if (!audio) { audio = new Contexte(); }
    if (audio.state !== 'running' && audio.resume) { audio.resume(); }
  }

  // Chaque note : départ (s), fréquence (Hz), durée (s), force, forme de l'onde.
  // Une sonnerie dure moins de 2 s, car elle recommence toutes les 2 s.
  var SONNERIES = [
    ['carillon', 'Carillon', [[0, 880, 0.5, 0.9, 'triangle'], [0.22, 1109, 0.5, 0.9, 'triangle'], [0.44, 1319, 0.5, 0.9, 'triangle']]],
    ['cloche', 'Cloche', [[0, 660, 1.7, 0.45, 'sine'], [0, 1320, 1.1, 0.25, 'sine'], [0, 1822, 0.7, 0.15, 'sine'], [0, 2640, 0.4, 0.1, 'sine']]],
    ['reveil', 'Réveil', [[0, 2000, 0.09, 0.4, 'square'], [0.13, 2000, 0.09, 0.4, 'square'], [0.26, 2000, 0.09, 0.4, 'square'], [0.39, 2000, 0.09, 0.4, 'square'],
      [0.9, 2000, 0.09, 0.4, 'square'], [1.03, 2000, 0.09, 0.4, 'square'], [1.16, 2000, 0.09, 0.4, 'square'], [1.29, 2000, 0.09, 0.4, 'square']]],
    ['melodie', 'Mélodie', [[0, 784, 0.3, 0.7, 'triangle'], [0.18, 988, 0.3, 0.7, 'triangle'], [0.36, 1175, 0.3, 0.7, 'triangle'], [0.54, 1568, 0.45, 0.7, 'triangle'],
      [0.9, 1175, 0.3, 0.7, 'triangle'], [1.08, 1568, 0.6, 0.7, 'triangle']]],
    ['coucou', 'Coucou', [[0, 784, 0.3, 0.9, 'sine'], [0.35, 622, 0.5, 0.9, 'sine'], [1, 784, 0.3, 0.9, 'sine'], [1.35, 622, 0.5, 0.9, 'sine']]],
    ['douce', 'Douce', [[0, 523, 1.2, 0.45, 'sine'], [0.5, 659, 1.2, 0.45, 'sine']]]
  ];

  function sonnerieChoisie() {
    return SONNERIES.filter(function (x) { return x[0] === donnees.sonnerie; })[0] || SONNERIES[0];
  }

  function sonner() {
    if (!audio) { return; }
    sonnerieChoisie()[2].forEach(function (n) {
      var debut = audio.currentTime + n[0];
      var osc = audio.createOscillator();
      var volume = audio.createGain();
      osc.type = n[4];
      osc.frequency.value = n[1];
      volume.gain.setValueAtTime(0.0001, debut);
      volume.gain.exponentialRampToValueAtTime(n[3], debut + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, debut + n[2]);
      osc.connect(volume);
      volume.connect(audio.destination);
      osc.start(debut);
      osc.stop(debut + n[2] + 0.05);
    });
  }

  document.addEventListener('touchend', debloquerSon, true);
  document.addEventListener('click', debloquerSon, true);

  /* ---------- Minuteurs ---------- */

  function duree(minutes) {
    var total = Math.round(minutes * 60);
    var heures = Math.floor(total / 3600);
    var min = Math.floor((total % 3600) / 60);
    var sec = total % 60;
    if (heures) { return heures + ' h' + (min ? ' ' + deux(min) : ''); }
    if (min) { return min + ' min' + (sec ? ' ' + sec : ''); }
    return sec + ' s';
  }

  function decompte(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    var heures = Math.floor(s / 3600);
    var min = Math.floor((s % 3600) / 60);
    return (heures ? heures + ':' + deux(min) : min) + ':' + deux(s % 60);
  }

  function reste(m) { return m.pause !== null ? m.pause : m.fin - Date.now(); }

  function lancer(minutes, nom) {
    donnees.minuteurs.push({
      id: nouvelId(), nom: nom || 'Minuteur ' + duree(minutes),
      total: minutes * MINUTE, fin: Date.now() + minutes * MINUTE, pause: null
    });
    garder();
    dessinerMinuteurs();
    var zone = $('minuteurs');
    zone.scrollTop = zone.scrollHeight;
  }

  // La plaque garde sa largeur : c'est le titre qui rapetisse, puis passe sur deux lignes.
  function ajusterNoms() {
    [].forEach.call($('minuteurs').querySelectorAll('.minuteur-nom'), function (el) {
      el.className = 'minuteur-nom';
      el.style.fontSize = '';
      for (var taille = 16; el.scrollWidth > el.clientWidth && taille >= 15; taille--) { el.style.fontSize = taille + 'px'; }
      if (el.scrollWidth > el.clientWidth) {
        el.style.fontSize = '';
        el.className += ' deux-lignes';
      }
    });
  }
  window.addEventListener('resize', ajusterNoms);
  window.addEventListener('load', ajusterNoms);

  // Dans la liste des recettes, tous les blocs ont la même taille : un titre trop long pour sa place est écrit plus petit.
  function ajusterTitres() {
    var titres = [].slice.call(document.querySelectorAll('.recettes .recette-titre'));
    titres.forEach(function (el) { el.style.fontSize = ''; });
    for (var taille = 24; taille >= 18 && titres.length; taille -= 2) {
      titres = titres.filter(function (el) { return el.scrollHeight > el.clientHeight; });
      titres.forEach(function (el) { el.style.fontSize = taille + 'px'; });
    }
  }
  window.addEventListener('resize', ajusterTitres);
  window.addEventListener('load', ajusterTitres);

  function dessinerMinuteurs() {
    // Ceux qui sonnent passent devant, pour ne jamais être cachés par le défilement.
    var ordre = donnees.minuteurs.filter(function (m) { return reste(m) <= 0; })
      .concat(donnees.minuteurs.filter(function (m) { return reste(m) > 0; }));
    remplir($('minuteurs'), ordre.map(function (m) {
      var fini = reste(m) <= 0;
      function arreter() {
        donnees.minuteurs.splice(donnees.minuteurs.indexOf(m), 1);
        garder();
        dessinerMinuteurs();
      }
      function basculer() {
        if (m.pause !== null) { m.fin = Date.now() + m.pause; m.pause = null; }
        else { m.pause = Math.max(1, m.fin - Date.now()); }
        garder();
        dessinerMinuteurs();
      }
      function repeter() {
        m.fin = Date.now() + m.total;
        garder();
        dessinerMinuteurs();
      }
      // L'étape a sa place à côté du temps : elle reste lisible même si le titre est coupé.
      var etape = /^(.+), (étape \d+)$/.exec(m.nom);
      return h('div', { classe: 'minuteur' + (fini ? ' fini' : '') + (m.pause !== null ? ' pause' : ''), 'data-id': m.id }, [
        h('div', { classe: 'minuteur-nom' }, etape ? etape[1] : m.nom),
        h('div', { classe: 'minuteur-ligne' }, [
          h('div', { classe: 'minuteur-temps' }, fini ? 'C\'est prêt' : decompte(reste(m))),
          etape && h('div', { classe: 'minuteur-etape' }, etape[2])
        ]),
        h('div', { classe: 'minuteur-actions' }, [
          h('button', { type: 'button', clic: arreter }, fini ? 'Arrêter' : 'Annuler'),
          fini
            ? h('button', { type: 'button', clic: repeter }, 'Répéter')
            : h('button', { type: 'button', clic: basculer }, m.pause !== null ? 'Reprendre' : 'Pause')
        ]),
        h('div', { classe: 'jauge' }, h('div', { style: 'width:' + part(m) + '%' }))
      ]);
    }));
    ajusterNoms();
  }

  function part(m) { return Math.max(0, Math.min(100, reste(m) / m.total * 100)); }

  function avancerMinuteurs() {
    var sonne = false;
    var redessiner = false;
    donnees.minuteurs.forEach(function (m) {
      var el = document.querySelector('[data-id="' + m.id + '"]');
      var fini = reste(m) <= 0;
      if (fini) { sonne = true; }
      if (!el) { return; }
      if (fini) {
        if (!el.classList.contains('fini')) { redessiner = true; }
        return;
      }
      el.querySelector('.minuteur-temps').textContent = decompte(reste(m));
      el.querySelector('.jauge div').style.width = part(m) + '%';
    });
    if (redessiner) {
      dessinerMinuteurs();
      $('minuteurs').scrollTop = 0;
      $('minuteurs').scrollLeft = 0;
    }
    if (sonne && Date.now() >= prochainCarillon) {
      prochainCarillon = Date.now() + 2000;
      sonner();
    }
  }

  /* Choix de la durée avec trois roulettes, comme dans l'appli Horloge de l'iPhone. */

  var RANGEE = 44; // hauteur d'une ligne, la même que dans style.css
  var UNITES = [['h', 'Heures', 24], ['min', 'Minutes', 60], ['s', 'Secondes', 60]];

  function roulette(rang, change) {
    var nombre = UNITES[rang][2];
    var doigt = false;
    var repos = null;
    var lignes = [];
    var piste = h('div', {
      classe: 'piste', tabindex: 0, role: 'spinbutton', 'aria-label': UNITES[rang][1],
      'aria-valuemin': 0, 'aria-valuemax': nombre - 1
    });

    function marquer(v) {
      lignes.forEach(function (l, i) { l.className = i === v ? 'choisi' : ''; });
      piste.setAttribute('aria-valuenow', v);
    }
    function placer(v) { piste.scrollTop = Math.max(0, Math.min(nombre - 1, v)) * RANGEE; }
    function lire() {
      var v = Math.max(0, Math.min(nombre - 1, Math.round(piste.scrollTop / RANGEE)));
      if (v !== donnees.duree[rang]) {
        donnees.duree[rang] = v;
        marquer(v);
        change();
      }
    }
    // Une fois la roulette immobile, la caler pile sur une ligne.
    function caler() {
      clearTimeout(repos);
      repos = setTimeout(function () {
        var cible = donnees.duree[rang] * RANGEE;
        if (!doigt && document.body.contains(piste) && Math.abs(piste.scrollTop - cible) > 1) { piste.scrollTop = cible; }
      }, 180);
    }

    for (var i = 0; i < nombre; i++) { lignes.push(h('div', {}, i)); }
    lignes.forEach(function (l, v) { l.addEventListener('click', function () { placer(v); }); });
    piste.appendChild(h('div', { classe: 'marge' }));
    lignes.forEach(function (l) { piste.appendChild(l); });
    piste.appendChild(h('div', { classe: 'marge' }));

    piste.addEventListener('scroll', function () { lire(); caler(); });
    piste.addEventListener('touchstart', function () { doigt = true; });
    ['touchend', 'touchcancel'].forEach(function (nom) {
      piste.addEventListener(nom, function () { doigt = false; caler(); });
    });
    piste.addEventListener('keydown', function (e) {
      var pas = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (pas) { e.preventDefault(); placer(donnees.duree[rang] + pas); }
    });
    marquer(donnees.duree[rang]);

    return {
      el: h('div', { classe: 'roulette' }, [piste, h('span', { classe: 'unite', 'aria-hidden': 'true' }, UNITES[rang][0])]),
      placer: function () { placer(donnees.duree[rang]); }
    };
  }

  function choixDuree() {
    function minutes() { return donnees.duree[0] * 60 + donnees.duree[1] + donnees.duree[2] / 60; }
    function actualiser() { demarrer.disabled = minutes() === 0; }
    var demarrer = h('button', {
      type: 'button', classe: 'demarrer',
      clic: function () { if (minutes() > 0) { lancer(minutes()); } }
    }, 'Démarrer');
    var roulettes = [0, 1, 2].map(function (rang) { return roulette(rang, actualiser); });
    actualiser();
    // La position ne peut être réglée qu'une fois les roulettes dans la page.
    placerRoulettes = function () { roulettes.forEach(function (r) { r.placer(); }); };
    return h('div', { classe: 'choix-duree' }, [
      h('div', { classe: 'roulettes' }, roulettes.map(function (r) { return r.el; })),
      demarrer
    ]);
  }

  var placerRoulettes = null;

  // Repère les durées écrites dans une étape : « 20 min », « 1 h 15 », « 20 à 25 min », « 30 secondes ».
  function dureesDans(texte) {
    var motif = /(\d+)(?:\s*(?:à|-)\s*\d+)?\s*(heures?|h|minutes?|mins?|secondes?|sec|s)(?![a-zà-ÿ])(?:\s*(\d{1,2})(?!\s*°|\d))?/gi;
    var trouvees = [];
    var r;
    while ((r = motif.exec(texte))) {
      var unite = r[2].charAt(0).toLowerCase();
      var minutes = unite === 'h' ? +r[1] * 60 + (+r[3] || 0) : unite === 'm' ? +r[1] : +r[1] / 60;
      if (minutes > 0 && minutes <= 1440 && trouvees.indexOf(minutes) < 0) { trouvees.push(minutes); }
    }
    return trouvees;
  }

  /* ---------- Horloge ---------- */

  var minuteAffichee = '';
  var jourAffiche = '';

  function battre() {
    var d = new Date();
    var texte = d.getHours() + ':' + deux(d.getMinutes());
    if (texte !== minuteAffichee) {
      minuteAffichee = texte;
      $('heure').textContent = texte;
      $('date').textContent = majuscule(dateLongue(d));
      appliquerNuit(d);
      if (jourAffiche && jourAffiche !== jourIso(d)) {
        afficherSiLibre();
        dessinerMeteo();
      }
      jourAffiche = jourIso(d);
    }
    avancerMinuteurs();
  }

  function appliquerNuit(d) {
    var m = d.getHours() * 60 + d.getMinutes();
    var nuit = donnees.effet === 'neon' || (donnees.nuitAuto && (m >= 22 * 60 || m < 6 * 60 + 30));
    document.body.className = nuit ? 'nuit' : '';
  }

  /* ---------- Météo (Open-Meteo, sans compte ni clé) ---------- */

  var NUAGE = 'M14 38a9 9 0 0 1-1-17.9A12 12 0 0 1 36 19a9.5 9.5 0 0 1-1 19z';
  var NUAGE_HAUT = 'M14 31a8 8 0 0 1-1-15.9A12 12 0 0 1 36 14a8.5 8.5 0 0 1-1 17z';
  var SOLEIL = 'M24 14a10 10 0 1 0 0 20a10 10 0 1 0 0-20z';
  var RAYONS = 'M24 3v6M24 39v6M3 24h6M39 24h6M9.2 9.2l4.2 4.2M34.6 34.6l4.2 4.2M38.8 9.2l-4.2 4.2M13.4 34.6l-4.2 4.2';
  var DESSINS = {
    soleil: [[SOLEIL, 'jaune'], [RAYONS, 'trait-jaune']],
    eclaircies: [['M31 5a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'jaune'], [NUAGE, 'blanc']],
    nuage: [[NUAGE, 'blanc']],
    brouillard: [['M8 14h32M4 23h36M10 32h34M8 41h24', 'trait']],
    pluie: [[NUAGE_HAUT, 'blanc'], ['M15 36l-3 8M25 36l-3 8M35 36l-3 8', 'trait']],
    neige: [[NUAGE_HAUT, 'blanc'], ['M14 38v.1M24 38v.1M34 38v.1M19 44v.1M29 44v.1', 'points']],
    orage: [[NUAGE_HAUT, 'blanc'], ['M26 27l-8 11h6l-2 8l9-12h-6z', 'jaune']]
  };

  function ciel(code) {
    if (code === 0) { return ['soleil', 'Ciel dégagé']; }
    if (code === 1) { return ['soleil', 'Plutôt dégagé']; }
    if (code === 2) { return ['eclaircies', 'Éclaircies']; }
    if (code === 3) { return ['nuage', 'Couvert']; }
    if (code === 45 || code === 48) { return ['brouillard', 'Brouillard']; }
    if (code >= 51 && code <= 55) { return ['pluie', 'Bruine']; }
    if (code === 56 || code === 57 || code === 66 || code === 67) { return ['pluie', 'Pluie verglaçante']; }
    if (code >= 61 && code <= 65) { return ['pluie', 'Pluie']; }
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) { return ['neige', 'Neige']; }
    if (code >= 80 && code <= 82) { return ['pluie', 'Averses']; }
    if (code >= 95) { return ['orage', 'Orage']; }
    return ['nuage', 'Nuageux'];
  }

  function chercherJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) { throw new Error('réponse ' + r.status); }
      return r.json();
    });
  }

  function chercherMeteo() {
    var v = donnees.ville;
    if (!v) { return; }
    chercherJson('https://api.open-meteo.com/v1/forecast?latitude=' + v.lat + '&longitude=' + v.lon +
      '&current=temperature_2m,weather_code' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
      '&timezone=auto&forecast_days=6').then(function (r) {
      if (donnees.ville !== v) { return; }
      donnees.meteo = {
        recue: Date.now(),
        temp: r.current.temperature_2m,
        code: r.current.weather_code,
        jours: r.daily.time.map(function (j, i) {
          return {
            jour: j, code: r.daily.weather_code[i],
            max: r.daily.temperature_2m_max[i], min: r.daily.temperature_2m_min[i],
            pluie: r.daily.precipitation_probability_max[i]
          };
        })
      };
      garder();
      dessinerMeteo();
    }).catch(function () { dessinerMeteo(true); });
  }

  function dessinerMeteo(echec) {
    var zone = $('meteo');
    var m = donnees.meteo;
    if (!donnees.ville) {
      return remplir(zone, [h('button', { type: 'button', classe: 'choisir-ville', clic: function () { donnees.deplies.meteo = 1; aller('reglages'); } }, 'Choisir ma ville pour la météo')]);
    }
    if (!m) {
      return remplir(zone, [h('p', { classe: 'meteo-note' }, echec
        ? 'Météo indisponible. Nouvel essai dans quelques minutes.'
        : 'Chargement de la météo…')]);
    }
    var aujourdhui = jourIso(new Date());
    var jours = m.jours.filter(function (j) { return j.jour >= aujourdhui; });
    var auj = jours.length && jours[0].jour === aujourdhui ? jours[0] : null;
    var c = ciel(m.code);
    var ancienne = Date.now() - m.recue > 3 * 60 * MINUTE;
    remplir(zone, [
      h('div', { classe: 'meteo-maintenant' }, [
        dessin(DESSINS[c[0]], 72),
        h('div', { classe: 'meteo-temp' }, Math.round(m.temp) + '°'),
        h('div', { classe: 'meteo-texte' }, [
          h('div', {}, c[1]),
          h('div', { classe: 'doux' }, donnees.ville.nom),
          auj && auj.pluie >= 20 && h('div', { classe: 'doux' }, 'Risque de pluie ' + auj.pluie + ' %')
        ])
      ]),
      ancienne && h('p', { classe: 'meteo-note' }, 'Relevé de ' + nomDuJour(jourIso(new Date(m.recue))).toLowerCase() + ', ' + new Date(m.recue).getHours() + ' h'),
      h('div', { classe: 'meteo-jours' }, jours.slice(0, 5).map(function (j) {
        return h('div', {}, [
          h('div', {}, j.jour === aujourdhui ? 'auj.' : JOURS[depuisIso(j.jour).getDay()].slice(0, 3) + '.'),
          dessin(DESSINS[ciel(j.code)[0]], 32),
          h('div', { classe: 'max' }, Math.round(j.max) + '°'),
          h('div', { classe: 'doux' }, Math.round(j.min) + '°')
        ]);
      }))
    ]);
  }

  /* ---------- Navigation ---------- */

  var ecran = { nom: 'jour' };

  function aller(nom, id) {
    ecran = { nom: nom, id: id };
    afficher();
    $('vue').scrollTop = 0;
  }

  function afficherSiLibre() {
    var a = document.activeElement;
    var saisie = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT');
    if (!saisie && ecran.nom !== 'edition' && ecran.nom !== 'coller' && ecran.nom !== 'photo' && ecran.nom !== 'reglages') { afficher(); }
  }

  function afficher() {
    var aFaire = donnees.courses.filter(function (c) { return !c.fait; }).length;
    var rubriques = [['jour', 'Aujourd\'hui'], ['recettes', 'Recettes'], ['courses', 'Courses'], ['reglages', 'Réglages']];
    var active = ecran.nom === 'recette' || ecran.nom === 'edition' || ecran.nom === 'coller' || ecran.nom === 'photo' ? 'recettes' : ecran.nom;
    remplir($('onglets'), rubriques.map(function (r) {
      return h('button', {
        type: 'button', 'aria-current': r[0] === active ? 'page' : null,
        clic: function () { aller(r[0]); }
      }, [r[1], r[0] === 'courses' && aFaire > 0 && h('span', { classe: 'nombre' }, aFaire)]);
    }));
    placerRoulettes = null;
    $('vue').classList.toggle('vue-edition', ecran.nom === 'edition');
    remplir($('vue'), VUES[ecran.nom]());
    if (placerRoulettes) { placerRoulettes(); }
    ajusterTitres();
  }

  /* ---------- Listes à cocher ---------- */

  function champAjout(indication, ajouter) {
    var champ = h('input', { type: 'text', placeholder: indication, 'aria-label': indication, autocomplete: 'off', enterkeyhint: 'done' });
    return h('form', {
      classe: 'ajout',
      envoi: function () {
        var texte = champ.value.trim();
        if (!texte) { champ.focus(); return; }
        ajouter(majuscule(texte));
        var suivant = document.querySelector('.ajout input[placeholder="' + indication + '"]');
        if (suivant) { suivant.focus(); }
      }
    }, [champ, h('button', { type: 'submit' }, 'Ajouter')]);
  }

  function listeACocher(liste) {
    return h('ul', { classe: 'liste' }, liste.map(function (x) {
      return h('li', { classe: x.fait ? 'fait' : '' }, [
        h('button', {
          type: 'button', classe: 'cocher', role: 'checkbox', 'aria-checked': x.fait ? 'true' : 'false',
          clic: function () { x.fait = !x.fait; garder(); afficher(); }
        }, [
          h('span', { classe: 'case' }, x.fait ? dessin([['M10 25l9 9l19-21', 'coche']], 24) : null),
          h('span', { classe: 'texte' }, x.texte)
        ]),
        h('button', {
          type: 'button', classe: 'oter', 'aria-label': 'Supprimer ' + x.texte,
          clic: function () { retirer(liste, x, '« ' + x.texte + ' » supprimé'); }
        }, croix())
      ]);
    }));
  }

  function boutonRetirerCoches(cle) {
    if (!donnees[cle].some(function (x) { return x.fait; })) { return null; }
    return h('button', {
      type: 'button', classe: 'discret',
      clic: function () {
        var avant = donnees[cle];
        donnees[cle] = avant.filter(function (x) { return !x.fait; });
        garder();
        afficher();
        dire('Lignes cochées retirées', function () { donnees[cle] = avant; garder(); afficher(); });
      }
    }, 'Retirer ce qui est coché');
  }

  /* ---------- Écran : aujourd'hui ---------- */

  function vueJour() {
    return [
      h('section', { classe: 'bloc-minuteurs' }, [h('h2', {}, 'Minuteur'), choixDuree()]),
      h('div', { classe: 'deux' }, [
        h('section', {}, [h('h2', {}, 'À faire à la maison'),
          champAjout('Une chose à faire', function (t) {
            donnees.taches.push({ id: nouvelId(), texte: t, fait: false });
            garder();
            afficher();
          }),
          donnees.taches.length ? listeACocher(donnees.taches) : h('p', { classe: 'vide' }, 'Rien à faire pour le moment.'),
          boutonRetirerCoches('taches')
        ]),
        vueAgenda()
      ])
    ];
  }

  function vueAgenda() {
    var aujourdhui = jourIso(new Date());
    var notes = donnees.agenda.filter(function (e) { return e.jour >= aujourdhui; });
    // Le même événement peut être dans deux agendas de l'iPhone, dont un masqué dans Calendrier : une seule ligne.
    var vus = {};
    var duTelephone = (donnees.agendaTel ? donnees.agendaTel.evenements : []).filter(function (e) {
      var signe = [e.jour, e.heure || '', simplifier(e.texte).trim()].join('|');
      var repete = vus[signe];
      vus[signe] = true;
      return !repete && e.jour >= aujourdhui && !notes.some(function (n) { return n.jour === e.jour && simplifier(n.texte) === simplifier(e.texte); });
    });
    var aVenir = notes.concat(duTelephone).sort(function (a, b) {
      return (a.jour + (a.heure || '')) < (b.jour + (b.heure || '')) ? -1 : 1;
    });
    var texte = h('input', { type: 'text', placeholder: 'Un rendez-vous', 'aria-label': 'Un rendez-vous', autocomplete: 'off' });
    var jour = h('input', { type: 'date', 'aria-label': 'Jour', valeur: aujourdhui });
    var heure = h('input', { type: 'time', 'aria-label': 'Heure (facultative)' });
    var precedent = '';
    var lignes = [];
    aVenir.forEach(function (e) {
      if (e.jour !== precedent) {
        precedent = e.jour;
        lignes.push(h('li', { classe: 'jour' }, nomDuJour(e.jour)));
      }
      lignes.push(h('li', {}, [
        h('span', { classe: 'heure-rdv' }, e.heure ? e.heure.replace(/^0/, '') : ''),
        h('span', { classe: 'texte' }, e.texte),
        // Un événement de l'iPhone se supprime sur l'iPhone.
        e.id && h('button', {
          type: 'button', classe: 'oter', 'aria-label': 'Supprimer ' + e.texte,
          clic: function () { retirer(donnees.agenda, e, '« ' + e.texte + ' » supprimé'); }
        }, croix())
      ]));
    });
    return h('section', {}, [
      h('h2', {}, 'Agenda'),
      h('form', {
        classe: 'ajout agenda',
        envoi: function () {
          if (!texte.value.trim()) { texte.focus(); return; }
          var choisi = jour.value || aujourdhui;
          if (choisi < aujourdhui) { dire('Cette date est déjà passée.'); return; }
          donnees.agenda.push({ id: nouvelId(), texte: majuscule(texte.value.trim()), jour: choisi, heure: heure.value || null });
          garder();
          afficher();
        }
      }, [texte, h('button', { type: 'submit' }, 'Ajouter'), jour, heure]),
      lignes.length ? h('ul', { classe: 'liste rdv' }, lignes) : h('p', { classe: 'vide' }, 'Aucun rendez-vous à venir.'),
      donnees.agendaTel && h('p', { classe: 'aide' }, 'Agenda de l\'iPhone reçu ' + quandRecu(donnees.agendaTel.recu) + '.')
    ]);
  }

  function quandRecu(instant) {
    var d = new Date(instant);
    var jour = jourIso(d) === jourIso(new Date()) ? 'aujourd\'hui' : 'le ' + d.getDate() + ' ' + MOIS[d.getMonth()];
    return jour + ' à ' + d.getHours() + ' h ' + deux(d.getMinutes());
  }

  // L'iPhone n'envoie que ce qui commence après l'envoi : ce qui a déjà commencé dans la journée est gardé.
  function rangerAgenda(a) {
    var envoi = new Date(a.recu);
    var jour = jourIso(envoi);
    var heure = deux(envoi.getHours()) + ':' + deux(envoi.getMinutes());
    function meme(x, y) { return x.jour === y.jour && x.heure === y.heure && x.texte === y.texte; }
    var commences = (donnees.agendaTel ? donnees.agendaTel.evenements : []).filter(function (e) {
      return e.jour === jour && (!e.heure || e.heure <= heure) && !a.evenements.some(function (x) { return meme(x, e); });
    });
    donnees.agendaTel = { recu: a.recu, evenements: commences.concat(a.evenements) };
  }

  /* ---------- Écran : courses ---------- */

  function dansLesCourses(texte) {
    return donnees.courses.some(function (c) { return !c.fait && c.texte.toLowerCase() === texte.toLowerCase(); });
  }

  function ajouterCourse(texte) {
    if (dansLesCourses(texte)) { return false; }
    donnees.courses.unshift({ id: nouvelId(), texte: texte, fait: false });
    return true;
  }

  /* La liste voyage dans le code lui-même : rien n'est déposé en ligne. Format relu par liste.html. */

  // Ajoute les ingrédients d'une recette : ceux qui sont déjà à acheter voient leur quantité augmenter.
  // « ligne » garde l'écriture de la recette, qui sert aux calculs ; « texte » est ce qu'on affiche.
  // Les lignes changées sont remplacées, jamais modifiées sur place, pour pouvoir annuler.
  function ajouterIngredients(lignes, recette) {
    var bilan = { nouveaux: 0, additionnes: 0 };
    var nouveaux = [];
    function fondre(liste, ligne) {
      return liste.some(function (c, i) {
        if (c.fait) { return false; }
        var avant = c.ligne || c.texte;
        var somme = INGREDIENTS.additionner(avant, ligne);
        if (!somme && !INGREDIENTS.pareilles(avant, ligne)) { return false; }
        var recettes = c.recettes || [];
        if (recettes.indexOf(recette) < 0) { recettes = recettes.concat(recette); }
        liste[i] = {
          id: c.id, ligne: somme || avant, fait: false, recettes: recettes,
          texte: somme ? INGREDIENTS.presenter(somme, recettes.length) : c.texte
        };
        return true;
      });
    }
    donnees.courses = donnees.courses.slice();
    lignes.forEach(function (ligne) {
      if (fondre(donnees.courses, ligne)) { bilan.additionnes++; }
      else if (!fondre(nouveaux, ligne)) { nouveaux.push({ id: nouvelId(), ligne: ligne, texte: INGREDIENTS.presenter(ligne, 1), fait: false, recettes: [recette] }); }
    });
    bilan.nouveaux = nouveaux.length;
    donnees.courses = nouveaux.concat(donnees.courses);
    return bilan;
  }

  function envoyerAuxCourses(r, lignes, encore) {
    var dejaLa = donnees.courses.some(function (c) { return !c.fait && (c.recettes || []).indexOf(r.id) >= 0; });
    if (dejaLa && !encore) {
      dire('Cette recette est déjà dans ta liste de courses.', function () { envoyerAuxCourses(r, lignes, true); }, 'L\'ajouter encore');
      return;
    }
    var avant = donnees.courses;
    var bilan = ajouterIngredients(lignes, r.id);
    garder();
    afficher();
    var phrases = [];
    if (bilan.nouveaux) { phrases.push(bilan.nouveaux + (bilan.nouveaux > 1 ? ' ingrédients ajoutés' : ' ingrédient ajouté')); }
    if (bilan.additionnes) { phrases.push(bilan.additionnes + (bilan.additionnes > 1 ? ' regroupés' : ' regroupé') + ' avec la liste'); }
    dire(phrases.join(', ') || 'Rien à ajouter', function () { donnees.courses = avant; garder(); afficher(); });
  }

  var codeListe = null; // { page, id, contenu } quand le code est affiché
  var ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$*+-./:';
  var OCTETS_PAR_CODE = 850; // au-delà, les points deviennent trop fins pour être visés facilement

  function enOctets(texte) { return unescape(encodeURIComponent(texte)); }

  // Deux octets deviennent trois signes de l'alphabet (43 au cube dépasse 65 536).
  function coder(texte) {
    var o = enOctets(texte);
    var sortie = '';
    if (o.length % 2) { o += '\u0000'; }
    for (var i = 0; i < o.length; i += 2) {
      var n = o.charCodeAt(i) * 256 + o.charCodeAt(i + 1);
      sortie += ALPHABET.charAt(Math.floor(n / 1849)) + ALPHABET.charAt(Math.floor(n / 43) % 43) + ALPHABET.charAt(n % 43);
    }
    return sortie;
  }

  function panneauListe() {
    var articles = donnees.courses.filter(function (c) { return !c.fait; }).map(function (c) { return c.texte.replace(/\s+/g, ' ').slice(0, 200); });
    var contenu = articles.join('\n');
    if (codeListe.contenu !== contenu) { codeListe = { page: 0, id: nouvelId(), contenu: contenu }; }
    var pages = [[]];
    var taille = 0;
    articles.forEach(function (a) {
      var t = enOctets(a).length + 1;
      if (taille && taille + t > OCTETS_PAR_CODE) { pages.push([]); taille = 0; }
      pages[pages.length - 1].push(a);
      taille += t;
    });
    var n = codeListe.page;
    var adresse = location.href.replace(/[?#].*$/, '').replace(/[^\/]*$/, '') + 'liste.html#';
    return h('div', { classe: 'publication envoi-liste' }, [
      dessinerCode(adresse, coder(['1', codeListe.id, n + 1, pages.length].concat(pages[n]).join('\n'))),
      h('div', {}, [
        h('p', {}, 'Vise ce code avec l\'appareil photo de ton téléphone, puis touche le lien qui apparaît.'),
        pages.length > 1 && h('p', {}, 'Code ' + (n + 1) + ' sur ' + pages.length + ' : ta liste est longue, vise-les tous.'),
        pages.length > 1 && h('button', {
          type: 'button', classe: 'plein',
          clic: function () { codeListe.page = (n + 1) % pages.length; afficher(); }
        }, n + 1 < pages.length ? 'Code suivant' : 'Premier code'),
        h('p', { classe: 'doux' }, 'Ce que tu coches sur le téléphone ne se coche pas ici.')
      ])
    ]);
  }

  function vueCourses() {
    var habituels = Object.keys(donnees.habitudes).filter(function (t) {
      return donnees.habitudes[t] >= 2 && !dansLesCourses(t);
    }).sort(function (a, b) { return donnees.habitudes[b] - donnees.habitudes[a]; }).slice(0, 8);
    function noter(t) {
      if (ajouterCourse(t)) { donnees.habitudes[t] = (donnees.habitudes[t] || 0) + 1; }
      else { dire('« ' + t + ' » est déjà dans la liste'); }
      garder();
      afficher();
    }
    var aAcheter = donnees.courses.some(function (c) { return !c.fait; });
    if (!aAcheter) { codeListe = null; }
    return [h('section', {}, [
      h('div', { classe: 'entete' }, [
        h('h2', {}, 'Liste de courses'),
        aAcheter && h('button', {
          type: 'button', classe: 'plein', 'aria-expanded': codeListe ? 'true' : 'false',
          clic: function () { codeListe = codeListe ? null : { page: 0 }; afficher(); }
        }, codeListe ? 'Masquer le code' : 'Envoyer sur mon téléphone')
      ]),
      codeListe && panneauListe(),
      champAjout('Un article à acheter', noter),
      habituels.length > 0 && h('div', { classe: 'habituels' }, [
        h('span', {}, 'Souvent achetés'),
        h('div', { classe: 'puces' }, habituels.map(function (t) {
          return h('button', { type: 'button', clic: function () { noter(t); } }, t);
        }))
      ]),
      donnees.courses.length
        ? h('div', { classe: 'en-colonnes' }, listeACocher(donnees.courses))
        : h('p', { classe: 'vide' }, 'La liste est vide. Ajoute un article ici, ou envoie les ingrédients d\'une recette.'),
      boutonRetirerCoches('courses')
    ])];
  }

  /* ---------- Écran : recettes ---------- */

  function trouverRecette(id) {
    return donnees.recettes.filter(function (r) { return r.id === id; })[0];
  }

  var CATEGORIES = ['Plats', 'Accompagnements', 'Apéro', 'Desserts', 'Glaces', 'Pains', 'Airfryer', 'Jus de fruits', 'Cocktails'];
  var recherche = '';
  var FAVORIS = 'Favoris';
  var DERNIERS = 'Derniers ajouts';
  var categorie = ''; // FAVORIS, DERNIERS ou une des CATEGORIES ; vide : toutes les recettes

  // Toutes les recettes, la dernière arrivée en premier. Une recette reçue ou créée est toujours rangée à la fin
  // de donnees.recettes : l'ordre inverse suffit, et modifier une vieille recette ne la fait pas remonter.
  function derniers() { return donnees.recettes.slice().reverse(); }

  function estDans(r, nom) { return (r.categories || []).indexOf(nom) >= 0; }

  function compter(n, mot) { return n + ' ' + mot + (n > 1 ? 's' : ''); }

  // Minuscules et sans accents, pour retrouver « crêpes » en tapant « crepes ».
  function simplifier(t) {
    return t.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function vueRecettes() {
    var triees = donnees.recettes.slice().sort(function (a, b) { return a.titre.localeCompare(b.titre, 'fr'); });
    var listes = {};
    listes[''] = triees;
    listes[FAVORIS] = triees.filter(function (r) { return r.favori; });
    listes[DERNIERS] = derniers();
    CATEGORIES.forEach(function (c) { listes[c] = triees.filter(function (r) { return estDans(r, c); }); });
    var zone = h('div', {});
    var puces = h('div', { classe: 'puces categories tri', role: 'group', 'aria-label': 'Recettes affichées' });
    var champ = h('input', {
      type: 'search', classe: 'chercher', valeur: recherche, autocomplete: 'off', autocorrect: 'off',
      placeholder: 'Chercher un plat ou un ingrédient', 'aria-label': 'Chercher un plat ou un ingrédient'
    });
    champ.addEventListener('input', function () { recherche = champ.value; lister(); });
    function choisir(nom) { categorie = nom; lister(); }
    // Le menu natif de l'iPad, invisible, est posé sur un bouton dessiné comme les autres.
    function menuCategories() {
      var choisie = CATEGORIES.indexOf(categorie) >= 0;
      var menu = h('select', { 'aria-label': 'Catégorie' }, [h('option', { value: '' }, 'Toutes les catégories')].concat(CATEGORIES.map(function (c) {
        return h('option', { value: c }, c + ' (' + listes[c].length + ')');
      })));
      menu.value = choisie ? categorie : '';
      menu.addEventListener('change', function () { choisir(menu.value); });
      return h('div', { classe: 'menu-categories' + (choisie ? ' actif' : '') }, [
        h('span', {}, choisie ? categorie : 'Catégories'), dessin([['M12 18l12 12l12-12', 'trait']], 20), menu
      ]);
    }
    function lister() {
      remplir(puces, ['', FAVORIS, DERNIERS].map(function (c) {
        return h('button', {
          type: 'button', 'aria-pressed': c === categorie ? 'true' : 'false', clic: function () { choisir(c); }
        }, [c === FAVORIS && etoile(20), c || 'Toutes']);
      }).concat(menuCategories()));
      var mots = triees.length > 8 ? simplifier(recherche).split(/\s+/).filter(Boolean) : [];
      var visibles = listes[categorie].filter(function (r) {
        var texte = simplifier(r.titre + ' ' + r.ingredients.join(' '));
        return mots.every(function (m) { return texte.indexOf(m) >= 0; });
      });
      remplir(zone, [visibles.length ? h('ul', { classe: 'recettes' }, visibles.map(function (r) {
        return h('li', {}, h('button', { type: 'button', clic: function () { ouvrirRecette(r); } }, [
          h('span', { classe: 'recette-titre' }, [
            // En haut à droite, deux places fixes, étoile puis vidéo : une icône ne prend jamais la place de l'autre.
            (r.favori || donnees.videos[r.id]) && h('span', { classe: 'reperes' }, [
              r.favori && h('span', {}, etoile(24)), h('span', {}, donnees.videos[r.id] && camera(26))
            ]),
            r.titre
          ]),
          h('span', { classe: 'doux' }, compter(r.ingredients.length, 'ingrédient') + ', ' + compter(r.etapes.length, 'étape'))
        ]));
      })) : h('p', { classe: 'vide' }, !triees.length
        ? 'Aucune recette. Appuie sur « Nouvelle recette » pour écrire la première.'
        : categorie === FAVORIS && !listes[FAVORIS].length ? 'Aucun favori pour le moment. Ouvre une recette, puis appuie sur « Mettre en favori ».'
        : categorie && !listes[categorie].length ? 'Aucune recette dans « ' + categorie + ' » pour le moment.'
        : categorie ? 'Aucune recette ne correspond dans « ' + categorie + ' ».' : 'Aucune recette ne correspond à cette recherche.'),
      !visibles.length && categorie && listes[categorie].length > 0 && h('button', { type: 'button', classe: 'discret', clic: function () { choisir(''); } }, 'Chercher dans toutes les recettes')]);
      ajusterTitres();
    }
    lister();
    return [h('section', {}, [
      h('div', { classe: 'entete' }, [
        h('h2', {}, 'Recettes'),
        h('div', { classe: 'entete-actions' }, [
          h('button', { type: 'button', classe: 'discret', clic: function () { aller('photo'); } }, 'Lire une photo'),
          h('button', { type: 'button', classe: 'discret', clic: function () { aller('coller'); } }, 'Coller un texte'),
          h('button', { type: 'button', classe: 'plein', clic: function () { aller('edition'); } }, 'Nouvelle recette')
        ])
      ]),
      triees.length > 8 && champ,
      triees.length > 0 && puces,
      zone
    ])];
  }

  // Position dans la recette ouverte : portions choisies et étapes déjà faites.
  var enCours = { id: null, portions: 0, faites: {} };

  function ouvrirRecette(r) {
    if (enCours.id !== r.id) { enCours = { id: r.id, portions: r.portions, faites: {} }; }
    aller('recette', r.id);
  }

  // Adapte les quantités : la première, la fin d'un intervalle (« 200 à 250 g ») et les variantes (« ou 20 g »).
  function ajuster(ligne, facteur) {
    if (facteur === 1) { return ligne; }
    // « 350 g de blancs d'œufs (environ 9) », « 3 œufs (150 g) » : la précision suit aussi les portions.
    if (/(?:œ|oe)uf/i.test(ligne)) {
      ligne = ligne.replace(/\((environ )?(\d+)( g)?\)/, function (tout, environ, n, g) {
        return '(' + (environ || '') + (g ? quantite(n * facteur, g) + g : INGREDIENTS.enOeufs(n * facteur)) + ')';
      });
    }
    return ligne.replace(/(^| à (?=\d+(?:[.,]\d+)?(?!\s*%|[.,]?\d))|\b(?:ou|et) (?=\d+(?:[.,]\d+)? ?(?:kg|g|ml|cl|dl|l|c\.)(?![a-zà-ÿ])))(\d+(?:[.,]\d+)?)(?:\/(\d+)(?=\s))?/gi, function (tout, avant, nombre, diviseur, place) {
      return avant + quantite(parseFloat(nombre.replace(',', '.')) / (diviseur || 1) * facteur, ligne.slice(place + tout.length));
    });
  }

  function quantite(n, suite) {
    // Ce qui se compte (œufs, citrons) s'arrondit à la moitié, ce qui se mesure est plus précis.
    var mesure = /^(?:\s*à\s*\d+(?:[.,]\d+)?)?\s*(kg|g|mg|l|cl|ml|dl|c\.|cuill|tasse|verre)(?![a-rt-zà-ÿ])/i.test(suite);
    var pas = n >= 100 ? 5 : n >= 10 ? 1 : mesure ? 0.25 : 0.5;
    n = Math.round(n / pas) * pas || pas;
    return String(n).replace('.', ',');
  }

  // Pas de lien direct : sur iOS 12, au retour d'un site ouvert depuis l'icône, l'appli peut rester sur un écran vide.
  function liens(r) {
    var publiee = /^https:\/\//.test(r.source || '');
    var ouverte = publiee && !!enCours.publication;
    return h('div', { classe: 'source' }, [
      donnees.videos[r.id] && videoOuverte !== r.id &&
        h('button', { type: 'button', classe: 'plein', clic: function () { ouvrirVideo(r); } }, 'Voir la vidéo'),
      publiee && h('button', {
        type: 'button', classe: 'discret', 'aria-expanded': ouverte ? 'true' : 'false',
        clic: function () { enCours.publication = !ouverte; afficher(); }
      }, ouverte ? 'Masquer la publication' : 'Voir la publication' + (r.auteur ? ' de ' + r.auteur : ' d\'origine')),
      !donnees.videos[r.id] && h('button', {
        type: 'button', classe: 'discret', disabled: ajoutVideo ? 'disabled' : null, clic: function () {
          if (!donnees.partage.code) { choisirVideo(r); return; }
          enCours.ajout = !enCours.ajout;
          afficher();
          if (enCours.ajout) { preparerEnvoi(r); }
        }
      }, ajoutVideo === r.id ? 'Ajout de la vidéo…' : 'Ajouter une vidéo'),
      !donnees.videos[r.id] && enCours.ajout && panneauEnvoi(r),
      !donnees.videos[r.id] && panneauBloque(r),
      ouverte && h('div', { classe: 'publication' }, [
        dessinerCode(r.source),
        h('div', {}, [
          h('p', {}, 'Vise ce code avec l\'appareil photo de ton téléphone pour ouvrir la publication.'),
          h('p', { classe: 'doux' }, r.source.replace(/^https:\/\/(www\.)?/, '')),
          /instagram\.com\/(p|reel|tv)\//.test(r.source) && h('button', {
            type: 'button', classe: 'plein', clic: function () { location.href = 'instagram://media?id=' + numeroInstagram(r.source); }
          }, 'Ouvrir dans Instagram')
        ])
      ])
    ]);
  }

  // Le code d'une publication est son numéro écrit en base 64. Calcul chiffre par chiffre, car il dépasse la précision de JavaScript.
  function numeroInstagram(source) {
    var ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    var chiffres = [0]; // unités en premier
    /\/(?:p|reel|tv)\/([\w-]+)/.exec(source)[1].split('').forEach(function (c) {
      var retenue = ALPHABET.indexOf(c);
      for (var i = 0; i < chiffres.length || retenue; i++) {
        var n = (chiffres[i] || 0) * 64 + retenue;
        chiffres[i] = n % 10;
        retenue = Math.floor(n / 10);
      }
    });
    return chiffres.reverse().join('');
  }

  // « dense » : suite facultative écrite en majuscules et chiffres, que le code range plus serré.
  function dessinerCode(texte, dense) {
    if (typeof qrcode === 'undefined') { return null; }
    var code = qrcode(0, dense ? 'L' : 'M');
    code.addData(texte);
    if (dense) { code.addData(dense, 'Alphanumeric'); }
    code.make();
    var n = code.getModuleCount();
    var trace = '';
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) { if (code.isDark(y, x)) { trace += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'; } }
    }
    var s = dessin([[trace, 'module']], 210, 'code-qr');
    s.setAttribute('viewBox', '0 0 ' + (n + 8) + ' ' + (n + 8));
    s.setAttribute('shape-rendering', 'crispEdges');
    return s;
  }

  // La bulle va en haut de la fiche, les précisions sous les ingrédients.
  function calories(r) {
    var e = CALORIES.estimer(r.ingredients, r.portions);
    var noms = e.oublis.slice(0, 4).map(function (o) { return o.charAt(0).toLowerCase() + o.slice(1); }).join(', ') + (e.oublis.length > 4 ? '…' : '');
    if (e.parPortion === null) {
      return {
        bulle: h('span', { classe: 'bulle vide' }, 'Calories inconnues'),
        note: noms && h('p', { classe: 'calories doux' }, 'Pour les calories, il manque la quantité de : ' + noms)
      };
    }
    var note = (noms ? 'Calories non comptées : ' + noms + '. ' : '') + (e.parPortion >= 1200 ? 'Calories élevées, vérifie le nombre de portions.' : '');
    return {
      bulle: h('span', { classe: 'bulle' }, [
        h('strong', {}, (e.partiel ? 'Au moins ' : '') + String(e.parPortion).replace(/(\d)(\d{3})$/, '$1\u00a0$2') + '\u00a0kcal'), ' / portion'
      ]),
      note: note && h('p', { classe: 'calories doux' }, note.trim())
    };
  }

  function vueRecette() {
    var r = trouverRecette(ecran.id);
    if (!r) { return vueRecettes(); }
    var kcal = calories(r);
    var lignes = r.ingredients.map(function (i) { return ajuster(i, enCours.portions / r.portions); });
    function portions(delta) {
      return function () { enCours.portions = Math.max(1, Math.min(50, enCours.portions + delta)); afficher(); };
    }
    return [h('section', { classe: 'fiche' }, [
      h('div', { classe: 'entete' }, [
        kcal.bulle,
        h('div', { classe: 'entete-actions' }, [
          h('button', {
            type: 'button', classe: 'discret favori' + (r.favori ? ' actif' : ''),
            clic: function () {
              if (r.favori) { delete r.favori; } else { r.favori = 1; }
              garder();
              afficher();
              dire(r.favori ? 'Ajoutée à tes favoris' : 'Retirée de tes favoris');
            }
          }, [etoile(26), r.favori ? 'Retirer des favoris' : 'Mettre en favori']),
          h('button', { type: 'button', classe: 'discret', clic: function () { aller('edition', r.id); } }, 'Modifier')
        ])
      ]),
      h('h1', {}, r.titre),
      r.aVerifier && h('p', { classe: 'a-verifier' }, [
        'Fiche remplie ' + (r.traduite ? 'et traduite ' : '') + 'automatiquement depuis Instagram : relis le nom, les ingrédients et les étapes. ' +
          ((r.categories || []).length ? 'Classée dans : ' + r.categories.join(', ') + '.' : 'Aucune catégorie reconnue : choisis-la avec « Modifier ».'),
        h('button', { type: 'button', classe: 'discret', clic: function () { delete r.aVerifier; garder(); afficher(); } }, 'C\'est bon')
      ]),
      liens(r),
      h('div', { classe: 'deux recette' }, [
        h('div', { classe: 'ingredients' }, [
          h('div', { classe: 'portions' }, [
            h('button', { type: 'button', clic: portions(-1), 'aria-label': 'Une portion de moins' }, '−'),
            h('span', {}, enCours.portions + (enCours.portions > 1 ? ' portions' : ' portion')),
            h('button', { type: 'button', clic: portions(1), 'aria-label': 'Une portion de plus' }, '+')
          ]),
          h('ul', {}, lignes.map(function (l) { return h('li', {}, INGREDIENTS.avecOeufs(l)); })),
          h('button', {
            type: 'button', classe: 'plein large',
            clic: function () { envoyerAuxCourses(r, lignes); }
          }, 'Ajouter aux courses'),
          kcal.note
        ]),
        h('ol', { classe: 'etapes' }, r.etapes.map(function (e, i) {
          var minutes = dureesDans(e);
          return h('li', { classe: enCours.faites[i] ? 'fait' : '' }, [
            h('button', {
              type: 'button', classe: 'etape', 'aria-pressed': enCours.faites[i] ? 'true' : 'false',
              clic: function () { enCours.faites[i] = !enCours.faites[i]; afficher(); }
            }, [h('span', { classe: 'numero' }, i + 1), h('span', { classe: 'texte' }, e)]),
            minutes.length > 0 && h('div', { classe: 'etape-minuteurs' }, minutes.map(function (m) {
              return h('button', { type: 'button', clic: function () { lancer(m, r.titre + ', étape ' + (i + 1)); } }, 'Minuteur ' + duree(m));
            }))
          ]);
        }))
      ])
    ])];
  }

  function vueEdition() {
    var r = ecran.id && trouverRecette(ecran.id);
    var depart = r || ecran.brouillon || { titre: '', portions: 4, ingredients: [], etapes: [] };
    var titre = h('input', { type: 'text', id: 'e-titre', valeur: depart.titre, autocomplete: 'off' });
    var portions = h('input', { type: 'number', id: 'e-portions', min: 1, max: 50, valeur: depart.portions });
    var ingredients = h('textarea', { id: 'e-ingredients', rows: 9, placeholder: '200 g de farine\n3 œufs', valeur: depart.ingredients.join('\n') });
    var etapes = h('textarea', { id: 'e-etapes', rows: 9, placeholder: 'Mélanger la farine et les œufs.\nCuire 20 min à 180 °C.', valeur: depart.etapes.join('\n') });
    // Une nouvelle recette prend d'office la catégorie affichée dans la liste.
    var choisies = (depart.categories || (!r && CATEGORIES.indexOf(categorie) >= 0 ? [categorie] : [])).slice();
    var puces = h('div', { classe: 'puces categories', role: 'group', 'aria-labelledby': 'e-categories' }, CATEGORIES.map(function (c) {
      var bouton = h('button', {
        type: 'button', 'aria-pressed': choisies.indexOf(c) >= 0 ? 'true' : 'false',
        clic: function () {
          var place = choisies.indexOf(c);
          if (place >= 0) { choisies.splice(place, 1); } else { choisies.push(c); }
          bouton.setAttribute('aria-pressed', place >= 0 ? 'false' : 'true');
        }
      }, c);
      return bouton;
    }));
    function lignes(t) { return t.value.split('\n').map(function (l) { return l.trim(); }).filter(Boolean); }
    function retour() { if (r) { ouvrirRecette(r); } else { aller('recettes'); } }
    return [h('form', {
      classe: 'edition',
      novalidate: 'novalidate',
      envoi: function () {
        if (!titre.value.trim()) { dire('Donne un nom à la recette pour l\'enregistrer.'); titre.focus(); return; }
        var cible = r || { id: nouvelId() };
        cible.titre = majuscule(titre.value.trim());
        cible.portions = Math.max(1, Math.min(50, parseInt(portions.value, 10) || 4));
        cible.ingredients = lignes(ingredients);
        cible.etapes = lignes(etapes);
        cible.categories = choisies;
        delete cible.aVerifier;
        if (!r) { donnees.recettes.push(cible); }
        garder();
        enCours.id = null;
        ouvrirRecette(cible);
        dire('Recette enregistrée');
      }
    }, [
      h('div', { classe: 'edition-champs' }, [
        h('h2', {}, r ? 'Modifier la recette' : 'Nouvelle recette'),
        ecran.brouillon && h('p', {}, ecran.photos
          ? 'Compare avec la photo avant d\'enregistrer. Vérifie surtout les quantités : une fraction comme ½ est souvent mal lue.'
          : 'Vérifie la fiche avant de l\'enregistrer : le tri entre ingrédients et étapes est automatique.'),
        ecran.photos && h('div', { classe: 'photos-relecture' }, ecran.photos.map(function (p) { return h('img', { src: p, alt: 'Photo de la recette' }); })),
        h('div', { classe: 'champs' }, [
          h('div', { classe: 'champ grand' }, [h('label', { 'for': 'e-titre' }, 'Nom'), titre]),
          h('div', { classe: 'champ' }, [h('label', { 'for': 'e-portions' }, 'Portions'), portions])
        ]),
        h('div', { classe: 'champ-categories' }, [h('span', { id: 'e-categories' }, 'Catégories, une ou plusieurs'), puces]),
        h('div', { classe: 'champs textes' }, [
          h('div', { classe: 'champ' }, [h('label', { 'for': 'e-ingredients' }, 'Ingrédients, un par ligne'), ingredients]),
          h('div', { classe: 'champ' }, [h('label', { 'for': 'e-etapes' }, 'Étapes, une par ligne'), etapes])
        ])
      ]),
      h('div', { classe: 'boutons' }, [
        h('button', { type: 'submit', classe: 'plein' }, 'Enregistrer'),
        h('button', { type: 'button', classe: 'discret', clic: retour }, 'Abandonner'),
        r && h('button', {
          type: 'button', classe: 'discret danger',
          clic: function () { ecran = { nom: 'recettes' }; retirer(donnees.recettes, r, '« ' + r.titre + ' » supprimée'); }
        }, 'Supprimer la recette')
      ])
    ])];
  }

  /* ---------- Vidéos ajoutées aux recettes ----------
     Choisies dans les photos de l'iPad, elles ne le quittent jamais. */

  var VIDEO_MAX = 100; // Mo ; au-delà, l'iPad (1 Go de mémoire) risque de fermer l'appli
  var videoOuverte = null; // id de la recette dont la vidéo est affichée
  var ajoutVideo = null; // id de la recette dont la vidéo s'enregistre
  var adresseVideo = '';

  // Lance une opération sur les fichiers vidéo et donne son résultat une fois la mémoire écrite.
  function surVideos(mode, operation) {
    return new Promise(function (ok, echec) {
      var base = indexedDB.open('cuisine-videos', 1);
      base.onupgradeneeded = function () { base.result.createObjectStore('videos'); };
      base.onerror = function () { echec(base.error); };
      base.onsuccess = function () {
        var demande, t;
        function rater(e) { base.result.close(); echec(e || new Error('écriture')); }
        try {
          t = base.result.transaction('videos', mode);
          demande = operation(t.objectStore('videos'));
        } catch (e) { rater(e); return; }
        t.oncomplete = function () { base.result.close(); ok(demande.result); };
        t.onabort = t.onerror = function () { rater(demande.error || t.error); };
      };
    });
  }

  function oublierFichier(id) {
    return surVideos('readwrite', function (v) { return v['delete'](id); }).catch(function () { /* sera sans effet visible */ });
  }

  function choisirVideo(r) {
    var champ = $('choix-video');
    if (champ) { champ.parentNode.removeChild(champ); }
    champ = h('input', { type: 'file', id: 'choix-video', accept: 'video/*', classe: 'hors-ecran', 'aria-hidden': 'true', tabindex: '-1' });
    champ.addEventListener('change', function () { if (champ.files[0]) { ajouterVideo(r, champ.files[0]); } });
    document.body.appendChild(champ);
    champ.click();
  }

  function garderVideo(r, type, contenu) {
    return surVideos('readwrite', function (v) { return v.put({ type: type || 'video/mp4', contenu: contenu }, r.id); }).then(function () {
      donnees.videos[r.id] = contenu.byteLength;
      garder();
      dire('Vidéo ajoutée à « ' + r.titre + ' »');
    });
  }

  function ajouterVideo(r, fichier) {
    if (fichier.size > VIDEO_MAX * 1048576) { dire('Cette vidéo est trop lourde : ' + VIDEO_MAX + ' Mo au maximum.'); return; }
    ajoutVideo = r.id;
    afficher();
    new Promise(function (ok, echec) {
      // Safari 12 perd parfois les fichiers gardés tels quels : on enregistre leur contenu.
      var lecteur = new FileReader();
      lecteur.onload = function () { ok(lecteur.result); };
      lecteur.onerror = function () { echec(lecteur.error); };
      lecteur.readAsArrayBuffer(fichier);
    }).then(function (contenu) {
      return garderVideo(r, fichier.type, contenu);
    }).then(function () {
      ajoutVideo = null;
      afficher();
    }).catch(function () {
      ajoutVideo = null;
      afficher();
      dire('Vidéo non enregistrée. S\'il n\'y a plus de place, retire une vidéo dans Réglages.');
    });
  }

  function fermerVideo() {
    videoOuverte = null;
    $('plaque').className = '';
    vider($('video'));
    if (adresseVideo) { URL.revokeObjectURL(adresseVideo); adresseVideo = ''; }
    afficher();
  }

  // Résumé technique d'une vidéo MP4 ou QuickTime, à lire quand l'iPad ne l'affiche pas.
  function decrireVideo(f, lecteur) {
    var o = new Uint8Array(f.contenu);
    var vue = new DataView(f.contenu);
    function nom(i) { return String.fromCharCode(o[i], o[i + 1], o[i + 2], o[i + 3]); }
    var blocs = [], formats = [];
    for (var i = 0; i + 16 <= o.length && blocs.length < 12;) {
      var taille = vue.getUint32(i);
      if (taille === 1) { taille = vue.getUint32(i + 8) * 4294967296 + vue.getUint32(i + 12); }
      if (taille === 0) { taille = o.length - i; }
      if (taille < 8) { break; }
      blocs.push(nom(i + 4) + (i + taille > o.length ? ' coupé' : ''));
      if (nom(i + 4) === 'moov') {
        for (var j = i + 8; j < Math.min(i + taille, o.length) - 8; j++) {
          var n = nom(j);
          if (n === 'avcC') { formats.push('avcC ' + o[j + 5] + '/' + o[j + 7]); }
          else if (/^(avc1|avc3|hvc1|hev1|dvh1|dvhe|av01|vp09|mp4a)$/.test(n) && formats.indexOf(n) < 0) { formats.push(n); }
        }
      }
      i += taille;
    }
    return [
      Math.round(o.length / 1048576) + ' Mo', f.type, nom(8).trim(), blocs.join(' '), formats.join(' ') || 'format inconnu',
      lecteur.videoWidth + 'x' + lecteur.videoHeight, Math.round(lecteur.duration || 0) + ' s',
      'état ' + lecteur.readyState + '/' + lecteur.networkState, 'erreur ' + (lecteur.error ? lecteur.error.code : 0)
    ].join(', ');
  }

  function ouvrirVideo(r) {
    surVideos('readonly', function (v) { return v.get(r.id); }).then(function (f) {
      if (!f) {
        delete donnees.videos[r.id];
        garder();
        afficher();
        dire('Cette vidéo n\'est plus sur l\'iPad. Tu peux l\'ajouter à nouveau.');
        return;
      }
      if (videoOuverte) { fermerVideo(); }
      videoOuverte = r.id;
      adresseVideo = URL.createObjectURL(new Blob([f.contenu], { type: f.type }));
      var lecteur = h('video', { controls: '', playsinline: '', src: adresseVideo, 'aria-label': 'Vidéo de ' + r.titre });
      lecteur.addEventListener('error', function () { dire('L\'iPad ne sait pas lire ce format de vidéo.'); });
      var details = h('p', { classe: 'video-details' });
      $('plaque').className = 'avec-video';
      remplir($('video'), [
        lecteur,
        h('div', { classe: 'video-actions' }, [
          h('button', { type: 'button', clic: fermerVideo }, 'Fermer'),
          h('button', { type: 'button', clic: function () { retirerVideo(r); } }, 'Retirer'),
          h('button', { type: 'button', clic: function () { details.textContent = 'À envoyer à Claude : ' + decrireVideo(f, lecteur); } }, 'Détails')
        ]),
        details
      ]);
      afficher();
    }).catch(function () { dire('Vidéo illisible pour le moment. Réessaie.'); });
  }

  function retirerVideo(r) {
    var taille = donnees.videos[r.id];
    delete donnees.videos[r.id];
    garder();
    if (videoOuverte === r.id) { fermerVideo(); } else { afficher(); }
    dire('Vidéo retirée de « ' + r.titre + ' »', function () { donnees.videos[r.id] = taille; garder(); afficher(); });
    // Le fichier est effacé une fois passé le temps d'annuler. La place libérée sert aux vidéos en attente.
    setTimeout(function () {
      if (!donnees.videos[r.id]) { oublierFichier(r.id).then(function () { profiterDeLaPlace(taille); }); }
    }, 9000);
  }

  function enMo(octets) { return Math.max(1, Math.round(octets / 1048576)) + ' Mo'; }

  // Les vidéos enregistrées avant la version 48 n'ont pas de taille connue : elles sont lues une par une, sans se presser.
  var mesure = false;

  function mesurerVideos() {
    var id = Object.keys(donnees.videos).filter(function (i) { return donnees.videos[i] === 1; })[0];
    if (!id || mesure || reception) { return; }
    mesure = true;
    surVideos('readonly', function (v) { return v.get(id); }).then(function (f) {
      if (f) { donnees.videos[id] = f.contenu.byteLength; } else { delete donnees.videos[id]; }
      garder();
      mesure = false;
      if (ecran.nom === 'reglages' && donnees.deplies.videos) { afficher(); setTimeout(mesurerVideos, 1000); }
    }).catch(function () { mesure = false; });
  }

  // Efface les vidéos des recettes supprimées depuis le dernier démarrage.
  function rangerVideos() {
    Object.keys(donnees.videos).forEach(function (id) {
      if (trouverRecette(id)) { return; }
      oublierFichier(id);
      delete donnees.videos[id];
      garder();
    });
  }

  /* ---------- Vidéos envoyées par le téléphone ----------
     Le QR code ouvre envoi.html avec une place à usage unique et une clé de chiffrement.
     La vidéo passe chiffrée par le stockage (serveur/videos.ts), puis en est effacée. */

  var SERVEUR = 'https://hzslfebbwgzoeqiecvdw.supabase.co/functions/v1/videos';
  var HEURE = 60 * MINUTE;
  var reception = false; // une vidéo est en train d'arriver
  var etapeReception = '';
  var preparation = ''; // id de la recette dont le QR code se prépare
  var echecEnvoi = false;
  var dernierEtat = 0;
  var verification = false;

  function appeler(demande) {
    return fetch(SERVEUR, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(demande) }).then(function (r) {
      if (!r.ok) { throw new Error('réponse ' + r.status); }
      return r.json();
    });
  }

  function hexa(tampon) {
    return Array.prototype.map.call(new Uint8Array(tampon), function (o) { return ('0' + o.toString(16)).slice(-2); }).join('');
  }

  // Clé d'accès tirée du code de réception, qui lui-même ne quitte pas l'iPad.
  var acces = { code: '', cle: '' };

  function cleAcces() {
    if (acces.cle && acces.code === donnees.partage.code) { return Promise.resolve(acces.cle); }
    var code = donnees.partage.code;
    var c = window.crypto.subtle;
    var texte = new TextEncoder();
    return c.importKey('raw', texte.encode(code), { name: 'PBKDF2' }, false, ['deriveBits']).then(function (base) {
      return c.deriveBits({ name: 'PBKDF2', salt: texte.encode('cuisine-videos-acces'), iterations: 100000, hash: 'SHA-256' }, base, 256);
    }).then(function (cle) { acces = { code: code, cle: hexa(cle) }; return acces.cle; });
  }

  function envoiPour(r) {
    return Object.keys(donnees.envois).filter(function (p) {
      var e = donnees.envois[p];
      return e.cle && e.recette === r.id && Date.now() - e.le < 20 * HEURE;
    })[0];
  }

  function preparerEnvoi(r) {
    if (envoiPour(r) || preparation) { return; }
    preparation = r.id;
    echecEnvoi = false;
    afficher();
    cleAcces().then(function (acces) { return appeler({ action: 'ouvrir', acces: acces }); }).then(function (rep) {
      donnees.envois[rep.place] = { recette: r.id, cle: hexa(window.crypto.getRandomValues(new Uint8Array(16))), le: Date.now() };
      garder();
    }).catch(function () { echecEnvoi = true; }).then(function () {
      preparation = '';
      afficherSiLibre();
    });
  }

  function panneauEnvoi(r) {
    var place = envoiPour(r);
    var page = location.href.replace(/[?#].*$/, '').replace(/[^\/]*$/, '') + 'envoi.html#';
    return h('div', { classe: 'publication' }, [
      place && dessinerCode(page + place + '.' + donnees.envois[place].cle + '.' + encodeURIComponent(r.titre.slice(0, 40))),
      h('div', {}, [
        place
          ? h('p', {}, 'Télécharge la vidéo dans Instagram sur ton téléphone, puis vise ce code pour l\'envoyer ici.')
          : h('p', {}, echecEnvoi ? 'Envoi depuis le téléphone indisponible. Vérifie la connexion Wi-Fi, puis réessaie.' : 'Préparation du code…'),
        place && h('p', { classe: 'doux', role: 'status', id: 'etat-envoi' }, reception ? etapeReception : 'En attente de la vidéo. Laisse l\'appli ouverte.'),
        echecEnvoi && !place && h('button', { type: 'button', classe: 'discret', clic: function () { preparerEnvoi(r); } }, 'Réessayer'),
        h('button', { type: 'button', classe: 'discret', clic: function () { choisirVideo(r); } }, 'Choisir une vidéo de l\'iPad')
      ])
    ]);
  }

  // Fichier envoyé : 12 octets d'initialisation, puis le contenu chiffré [longueur du type, type, vidéo].
  function ouvrirEnvoi(tampon, cle) {
    var c = window.crypto.subtle;
    var secret = new Uint8Array(cle.match(/../g).map(function (o) { return parseInt(o, 16); }));
    return c.importKey('raw', secret, { name: 'AES-GCM' }, false, ['decrypt']).then(function (k) {
      return c.decrypt({ name: 'AES-GCM', iv: new Uint8Array(tampon, 0, 12) }, k, new Uint8Array(tampon, 12));
    }).then(function (clair) {
      var n = new Uint8Array(clair)[0];
      return { type: String.fromCharCode.apply(null, new Uint8Array(clair, 1, n)), contenu: clair.slice(1 + n) };
    });
  }

  // Vidéo d'un réel partagé : elle arrive telle quelle. Les octets 4 à 12 disent si c'est bien une vidéo MP4 ou QuickTime.
  function ouvrirPartage(tampon) {
    var debut = String.fromCharCode.apply(null, new Uint8Array(tampon, 0, Math.min(12, tampon.byteLength)));
    if (debut.slice(4, 8) !== 'ftyp') { return Promise.reject(new Error('pas une vidéo')); }
    return Promise.resolve({ type: debut.slice(8, 10) === 'qt' ? 'video/quicktime' : 'video/mp4', contenu: tampon });
  }

  function oublierEnvoi(place) {
    delete donnees.envois[place];
    garder();
    // Sans réponse, le serveur efface de toute façon l'envoi au bout d'un jour.
    appeler({ action: 'fini', place: place }).catch(function () {});
  }

  function direReception(texte) {
    etapeReception = texte;
    if ($('etat-envoi')) { $('etat-envoi').textContent = texte; }
  }

  // Une vidéo met parfois plusieurs minutes à arriver : l'avancement montre que rien n'est bloqué.
  function telecharger(adresse) {
    return new Promise(function (ok, echec) {
      var x = new XMLHttpRequest();
      x.open('GET', adresse);
      x.responseType = 'arraybuffer';
      x.timeout = 15 * MINUTE;
      x.onprogress = function (e) {
        if (e.lengthComputable) { direReception('Réception de la vidéo : ' + Math.floor(e.loaded / e.total * 100) + ' %. Laisse l\'appli ouverte.'); }
      };
      x.onload = function () { if (x.status === 200 && x.response) { ok(x.response); } else { echec(new Error('réponse ' + x.status)); } };
      x.onerror = x.ontimeout = x.onabort = function () { echec(new Error('réseau')); };
      x.send();
    });
  }

  /* Une vidéo qui ne peut pas être enregistrée reste sur le serveur. L'appli ne la retélécharge pas sans fin :
     faute de place, elle attend qu'une vidéo soit retirée ; sinon elle espace ses essais, puis s'arrête. */
  var ATTENTES = [1, 5, 30, 120, 360]; // minutes avant l'essai suivant

  // Le 28 décembre 2026, l'iPad refusait toute écriture depuis des heures ; recharger la page a suffi à tout débloquer.
  var rechargerBientot = false;

  function rechargerSiBesoin() {
    if (!rechargerBientot || occupe() || Date.now() - (+sessionStorage.getItem('cuisine-recharge') || 0) < HEURE / 2) { return; }
    sessionStorage.setItem('cuisine-recharge', Date.now());
    location.reload();
  }

  function estBloque(e) { return !!e.echec || Date.now() < (e.apres || 0); }

  function relancer(e) { delete e.echec; delete e.apres; e.essais = 0; }

  function noterEchec(envoi, r, erreur, taille) {
    var nom = String(erreur && (erreur.name + ' ' + erreur.message) || 'inconnue');
    var plein = /quota|space/i.test(nom);
    var coupure = !taille; // la vidéo n'est même pas arrivée : le Wi-Fi a pu sauter un instant
    envoi.essais = (envoi.essais || 0) + 1;
    if (taille) { envoi.taille = taille; }
    if (plein) { envoi.echec = 'place'; }
    else if (envoi.essais > ATTENTES.length) { envoi.echec = 'essais'; }
    else {
      if (!coupure) { rechargerBientot = true; }
      envoi.apres = Date.now() + (coupure && envoi.essais === 1 ? 0 : ATTENTES[envoi.essais - 1]) * MINUTE;
    }
    garder();
    dire(plein ? 'Plus de place pour la vidéo de « ' + r.titre + ' ». Retire une vidéo dans Réglages.'
      : (coupure ? 'Réception de la vidéo interrompue. ' : 'La vidéo de « ' + r.titre + ' » n\'a pas pu être enregistrée. ') + (envoi.echec ? 'Ouvre la recette pour réessayer.' : 'Nouvel essai plus tard.'));
    // La raison exacte aide à réparer : elle part dans les journaux du serveur, sans le nom de la recette.
    var ids = Object.keys(donnees.videos);
    cleAcces().then(function (cle) {
      return appeler({
        action: 'probleme', acces: cle, version: VERSION, erreur: nom, taille: taille || 0, videos: ids.length,
        occupe: ids.reduce(function (n, i) { return n + donnees.videos[i]; }, 0)
      });
    }).catch(function () {});
  }

  // Relance les vidéos en attente qui tiennent dans la place libérée ; la première seulement si cette place est inconnue.
  function profiterDeLaPlace(octets) {
    var reste = octets > 1 ? octets : 0;
    Object.keys(donnees.envois).forEach(function (p) {
      var e = donnees.envois[p];
      if (e.echec !== 'place') { return; }
      if (reste ? (e.taille || 0) > reste : octets !== 1) { return; }
      relancer(e);
      if (reste) { reste -= e.taille || reste; }
      else { octets = 0; }
    });
    garder();
    afficherSiLibre();
  }

  function envoiBloque(r) {
    return Object.keys(donnees.envois).map(function (p) { return donnees.envois[p]; }).filter(function (e) { return e.recette === r.id && estBloque(e); })[0];
  }

  function panneauBloque(r) {
    var e = envoiBloque(r);
    return e && h('p', { classe: 'doux video-attente' }, [
      e.echec === 'place' ? 'La vidéo est arrivée, mais il n\'y a plus de place pour l\'enregistrer. Retire une vidéo dans Réglages. ' : 'La vidéo est arrivée, mais l\'iPad n\'a pas pu l\'enregistrer. ',
      h('button', { type: 'button', classe: 'discret', clic: function () { relancer(e); garder(); dernierEtat = 0; verifierEnvois(); afficher(); } }, 'Réessayer')
    ]);
  }

  function recevoirVideo(place, adresse) {
    var envoi = donnees.envois[place];
    var r = envoi && trouverRecette(envoi.recette);
    if (!r) { if (envoi) { oublierEnvoi(place); } return Promise.resolve(); }
    reception = true;
    etapeReception = 'La vidéo arrive…';
    afficherSiLibre();
    var taille = 0;
    return telecharger(adresse).then(function (tampon) {
      taille = tampon.byteLength;
      direReception('Enregistrement de la vidéo…');
      return (envoi.cle ? ouvrirEnvoi(tampon, envoi.cle) : ouvrirPartage(tampon)).catch(function () { throw new Error('illisible'); });
    }).then(function (v) { return garderVideo(r, v.type, v.contenu); }).then(function () {
      oublierEnvoi(place);
      if (enCours.id === r.id) { enCours.ajout = false; }
    }).catch(function (e) {
      if (e && e.message === 'illisible') {
        oublierEnvoi(place);
        dire(envoi.cle ? 'La vidéo reçue est abîmée. Affiche un nouveau code et renvoie-la.' : 'La vidéo de « ' + r.titre + ' » n\'a pas pu être lue. Partage à nouveau le réel.');
      } else {
        noterEchec(envoi, r, e, taille);
      }
    }).then(function () { reception = false; afficherSiLibre(); });
  }

  // Toutes les 5 s tant qu'un code vient d'être affiché, sinon de loin en loin.
  // L'appel quotidien sans envoi évite la mise en pause du stockage gratuit après une semaine.
  function verifierEnvois() {
    // Le serveur garde une vidéo 7 jours au plus.
    Object.keys(donnees.envois).forEach(function (p) { if (Date.now() - donnees.envois[p].le > 8 * 24 * HEURE) { delete donnees.envois[p]; } });
    var places = Object.keys(donnees.envois).filter(function (p) { return !estBloque(donnees.envois[p]); });
    var recent = places.some(function (p) { return Date.now() - donnees.envois[p].le < HEURE / 2; });
    var delai = recent ? 4000 : places.length ? 5 * MINUTE : 24 * HEURE;
    if (!donnees.partage.code || document.hidden || verification || Date.now() - Math.max(dernierEtat, places.length ? 0 : donnees.eveil || 0) < delai) { return; }
    verification = true;
    dernierEtat = Date.now();
    appeler({ action: 'etat', version: VERSION, places: places }).then(function (rep) {
      if (!places.length) { donnees.eveil = Date.now(); garder(); }
      rep.expirees.forEach(function (p) { delete donnees.envois[p]; });
      if (rep.expirees.length) { garder(); }
      return Object.keys(rep.arrivees).reduce(function (suite, p) {
        return suite.then(function () { return recevoirVideo(p, rep.arrivees[p]); });
      }, Promise.resolve()).then(function () {
        // Réel partagé sans sa vidéo : le téléphone ne peut plus la déposer après 2 h.
        places.forEach(function (p) {
          var e = donnees.envois[p];
          if (e && !e.cle && !rep.arrivees[p] && Date.now() - e.le > 3 * HEURE) { oublierEnvoi(p); }
        });
      });
    }).catch(function () { /* nouvel essai au prochain passage */ }).then(function () { verification = false; });
  }

  /* ---------- Réels partagés depuis l'iPhone ----------
     Le raccourci « Cuisine » envoie la légende, puis la vidéo (serveur/partage.ts). */

  var partagesEnCours = false;

  function recevoirPartages() {
    if (!donnees.partage.code || document.hidden || partagesEnCours) { return; }
    partagesEnCours = true;
    cleAcces().then(function (cle) {
      return appeler({ action: 'partages', acces: cle }).then(function (rep) {
        return recevoirAgenda(rep.agenda, cle).then(function () { return rep; });
      }).then(function (rep) {
        if (!rep.partages.length) { return; }
        var titres = rep.partages.map(function (p) {
          var r = recettePartagee(p);
          if (p.place) { donnees.envois[p.place] = { recette: r.id, cle: '', le: Date.now() }; }
          return r.titre;
        });
        garder();
        dire(titres.length > 1 ? titres.length + ' réels reçus du téléphone' : 'Réel reçu du téléphone : ' + titres[0]);
        afficherSiLibre();
        return appeler({ action: 'partagesRecus', acces: cle, ids: rep.partages.map(function (p) { return p.id; }) });
      });
    }).catch(function () { /* nouvel essai au prochain passage */ }).then(function () { partagesEnCours = false; });
  }

  function recevoirAgenda(a, cle) {
    if (!a) { return Promise.resolve(); }
    rangerAgenda(a);
    garder();
    if (ecran.nom === 'jour') { afficherSiLibre(); }
    return appeler({ action: 'agendaRecu', acces: cle, envoi: a.envoi }).catch(function () { /* renvoyé au prochain passage */ });
  }

  // Les réels reçus avant la version 37 n'avaient pas de catégorie : ils sont classés une seule fois.
  function classerPartages() {
    if (donnees.partage.classes) { return; }
    donnees.partage.classes = 1;
    donnees.recettes.forEach(function (r) {
      if (/^ig-/.test(r.id) && !donnees.partage.recues[r.id] && !(r.categories || []).length) { r.categories = CLASSEMENT.choisir(r); }
    });
    garder();
  }

  function lireLegende(legende) {
    var r = trier(legende.replace(/’/g, '\''));
    r.titre = titrePartage(legende, r.titre) || 'Réel à compléter';
    r.etapes = r.etapes.filter(function (e) { return !/abonne|\blik(?:e|er|ez)\b|follow|n'h[ée]site(?:z)? pas à|en commentaire/i.test(e); });
    return r;
  }

  // La fiche est-elle encore exactement celle que donne cette légende ?
  function jamaisModifiee(fiche, legende) {
    var r = lireLegende(legende);
    return r.titre === fiche.titre && r.ingredients.join('\n') === fiche.ingredients.join('\n') && r.etapes.join('\n') === fiche.etapes.join('\n');
  }

  // Un réel déjà dans l'appli garde sa fiche : seule sa vidéo s'ajoute, sauf si le français remplace la langue d'origine.
  function recettePartagee(p) {
    var connue = donnees.recettes.filter(function (r) {
      return r.id === 'ig-' + p.code || (r.source || '').split('/').indexOf(p.code) >= 0;
    })[0];
    if (connue && !(p.originale && jamaisModifiee(connue, p.originale))) { return connue; }
    var r = lireLegende(p.legende);
    if (p.originale) { r.traduite = 1; }
    if (connue) {
      // La même recette, restée dans sa langue d'origine : le français prend sa place, avec sa vidéo et son étoile.
      ['titre', 'ingredients', 'etapes', 'portions', 'traduite'].forEach(function (k) { connue[k] = r[k]; });
      if (!(connue.categories || []).length) { connue.categories = CLASSEMENT.choisir(r); }
      connue.aVerifier = 1;
      return connue;
    }
    r.id = 'ig-' + p.code;
    r.categories = CLASSEMENT.choisir(r);
    r.source = 'https://www.instagram.com/reel/' + p.code + '/';
    if (p.auteur) { r.auteur = '@' + p.auteur; }
    r.aVerifier = 1;
    donnees.recettes.push(r);
    return r;
  }

  // Les légendes commencent souvent par une accroche : « Voici ma recette pour faire une brioche » donne un meilleur nom.
  function titrePartage(legende, premier) {
    if (premier && premier.length <= 50 && !/[?!]/.test(premier)) { return premier; }
    var m = /recettes? (?:pour (?:faire|pr[ée]parer|r[ée]aliser) |de |du |des |d['’])([^\n,.!?:;(]{4,80})/i.exec(legende);
    var nom = m && nettoyer(m[1]).replace(/^(?:mes|mon|ma|cette|ces|ce|les|le|la|une|un|des|de|l['’])\s*(?=\S)/i, '');
    return nom ? majuscule(nom) : premier.replace(/\s*[?!]+$/, '');
  }

  /* ---------- Coller une recette : tri du texte d'une publication ---------- */

  var QUANTITE = /^(\d|[½¼¾⅓⅔]|une? |deux |trois |quatre |quelques |sel\b|poivre\b|huile\b|pinc[ée]e)/i;
  var TITRE_INGREDIENTS = /^(les |la liste des )?ingr[ée]dients?(?![a-zà-ÿ])/i;
  var TITRE_ETAPES = /^(la |les )?(pr[ée]paration|[ée]tapes?|instructions?|r[ée]alisation|recette|m[ée]thode|method|directions?)(?![a-zà-ÿ])[^.]{0,20}$/i;
  var PORTIONS = /(?:pour|serves|for)\s+(\d{1,2})(?:\s*(?:à|-)\s*\d+)?(?!\s*(?:min|h\b|g\b|°|\d))|(\d{1,2})\s*(?:personnes?|pers\b|portions?|parts?\b|servings?)/i;

  // Enlève les émojis, puces et mots-clés qui décorent les légendes.
  function nettoyer(ligne) {
    return ligne
      .replace(/([0-9])\ufe0f?\u20e3/g, '$1. ')
      .replace(/[\ud800-\udbff][\udc00-\udfff]|[\u2190-\u21ff\u2300-\u27bf\u2b00-\u2bff\ufe0f\u200d]/g, '')
      .replace(/#[^\s#]+/g, '')
      .replace(/^\s*@[\w.]+\s*$/, '')
      .replace(/^[\s\-–—•·*▪◦>|.:]+/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function trier(texte) {
    var fiche = { titre: '', portions: 4, ingredients: [], etapes: [] };
    var portions = PORTIONS.exec(texte);
    if (portions) { fiche.portions = Math.max(1, Math.min(50, +(portions[1] || portions[2]))); }
    var lignes = texte.split(/\r?\n/).map(nettoyer).filter(function (l) { return /[a-zà-ÿ0-9]/i.test(l); });
    var partie = '';
    var titree = lignes.some(function (l) { return TITRE_INGREDIENTS.test(l); });
    lignes.forEach(function (l) {
      if (TITRE_INGREDIENTS.test(l)) {
        partie = 'ingredients';
        // « Ingrédients : 200 g de farine, 3 œufs » tient parfois sur une seule ligne.
        var suite = l.indexOf(':') < 0 ? '' : l.slice(l.indexOf(':') + 1).trim();
        if (suite) { fiche.ingredients = fiche.ingredients.concat(suite.split(/,\s+|\s*;\s*/)); }
        return;
      }
      if (fiche.titre && TITRE_ETAPES.test(l)) { partie = 'etapes'; return; }
      if (!fiche.titre && !QUANTITE.test(l)) { fiche.titre = l.replace(/\s*[:!.]+$/, '').slice(0, 80); return; }
      var numero = /^(?:[ée]tape\s*)?\d{1,2}\s*(?:[.)\/:]|-\s)\s*(?!\d)/i.exec(l);
      if (numero) { partie = 'etapes'; l = l.slice(numero[0].length); }
      if (!l) { return; }
      if (partie) { fiche[partie].push(partie === 'etapes' ? majuscule(l) : l); return; }
      // Avant le titre « Ingrédients », il n'y a que de la présentation.
      if (titree || (PORTIONS.test(l) && l.length < 40)) { return; }
      if (QUANTITE.test(l) && l.length < 70) { fiche.ingredients.push(l); return; }
      if (fiche.ingredients.length) { fiche.etapes.push(majuscule(l)); }
    });
    return fiche;
  }

  // La catégorie affichée dans la liste sert encore quand rien n'est reconnu.
  function classer(fiche) {
    var noms = CLASSEMENT.choisir(fiche);
    if (noms.length) { fiche.categories = noms; }
    return fiche;
  }

  function vueColler() {
    var texte = h('textarea', { id: 'c-texte', rows: 12, 'aria-label': 'Texte de la recette' });
    return [h('form', {
      classe: 'edition',
      envoi: function () {
        if (!texte.value.trim()) { dire('Colle d\'abord le texte de la recette.'); texte.focus(); return; }
        var fiche = classer(trier(texte.value));
        ecran = { nom: 'edition', brouillon: fiche };
        afficher();
        $('vue').scrollTop = 0;
        if (!fiche.ingredients.length && !fiche.etapes.length) { dire('Ni ingrédients ni étapes trouvés dans ce texte.'); }
      }
    }, [
      h('h2', {}, 'Coller une recette'),
      h('p', {}, 'Copie la légende d\'une publication Instagram, puis colle-la ici.'),
      texte,
      h('div', { classe: 'boutons' }, [
        h('button', { type: 'submit', classe: 'plein' }, 'Remplir la fiche'),
        h('button', { type: 'button', classe: 'discret', clic: function () { aller('recettes'); } }, 'Abandonner')
      ])
    ])];
  }

  /* ---------- Lire une photo ----------
     La lecture se fait sur l'iPad (dossier lecture/), sans service extérieur. */

  var PHOTO_MAX = 2000; // points sur le grand côté : au-delà, la lecture ralentit sans être meilleure
  var PAGES_MAX = 4;

  // Safari 12 ignore le sens de prise de vue, les versions récentes l'appliquent :
  // on le lit puis on retire le bloc Exif, pour que toutes dessinent la même image.
  function sensPhoto(tampon) {
    var v = new DataView(tampon);
    var entier = { sens: 1, blob: new Blob([tampon]) };
    if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) { return entier; }
    var p = 2;
    while (p + 4 < v.byteLength && v.getUint8(p) === 0xff && v.getUint8(p + 1) !== 0xda) {
      var taille = v.getUint16(p + 2) + 2;
      if (v.getUint8(p + 1) === 0xe1 && p + 20 < v.byteLength && v.getUint32(p + 4) === 0x45786966) {
        var base = p + 10;
        var petit = v.getUint16(base) === 0x4949;
        var ifd = base + v.getUint32(base + 4, petit);
        var sens = 1;
        for (var i = 0, n = ifd + 2 < v.byteLength ? v.getUint16(ifd, petit) : 0; i < n && ifd + 14 + i * 12 <= v.byteLength; i++) {
          if (v.getUint16(ifd + 2 + i * 12, petit) === 0x112) { sens = v.getUint16(ifd + 10 + i * 12, petit); }
        }
        return { sens: sens, blob: new Blob([tampon.slice(0, p), tampon.slice(p + taille)], { type: 'image/jpeg' }) };
      }
      p += taille;
    }
    return entier;
  }

  function dessinerPhoto(source, l, h0, quarts) {
    var debout = quarts % 2 === 1;
    var c = document.createElement('canvas');
    c.width = debout ? h0 : l;
    c.height = debout ? l : h0;
    var x = c.getContext('2d');
    x.translate(c.width / 2, c.height / 2);
    x.rotate(quarts * Math.PI / 2);
    x.drawImage(source, -l / 2, -h0 / 2, l, h0);
    return c;
  }

  function ouvrirPhoto(fichier) {
    return new Promise(function (ok, echec) {
      var lecteur = new FileReader();
      lecteur.onload = function () { ok(lecteur.result); };
      lecteur.onerror = function () { echec(lecteur.error); };
      lecteur.readAsArrayBuffer(fichier);
    }).then(function (tampon) {
      var photo = sensPhoto(tampon);
      return new Promise(function (ok, echec) {
        var adresse = URL.createObjectURL(photo.blob);
        var image = new Image();
        image.onload = function () {
          var facteur = Math.min(1, PHOTO_MAX / Math.max(image.naturalWidth, image.naturalHeight));
          var c = dessinerPhoto(image, Math.round(image.naturalWidth * facteur), Math.round(image.naturalHeight * facteur), { 6: 1, 3: 2, 8: 3 }[photo.sens] || 0);
          URL.revokeObjectURL(adresse);
          ok(c);
        };
        image.onerror = function () { URL.revokeObjectURL(adresse); echec(new Error('image')); };
        image.src = adresse;
      });
    });
  }

  function lirePhoto(lecteur, canevas, avancer) {
    return new Promise(function (ok, echec) {
      var points = canevas.getContext('2d').getImageData(0, 0, canevas.width, canevas.height).data;
      var gris = new Uint8Array(canevas.width * canevas.height);
      for (var i = 0; i < gris.length; i++) { gris[i] = (points[4 * i] * 77 + points[4 * i + 1] * 150 + points[4 * i + 2] * 29) >> 8; }
      lecteur.onmessage = function (e) {
        if (e.data.avance !== undefined) { avancer(e.data.avance); }
        else if (e.data.erreur) { echec(new Error(e.data.erreur)); }
        else { ok(e.data.texte); }
      };
      lecteur.onerror = function () { echec(new Error('lecteur')); };
      lecteur.postMessage({ gris: gris.buffer, largeur: canevas.width, hauteur: canevas.height }, [gris.buffer]);
    });
  }

  // Remet en ordre un texte lu sur une photo : puces mal lues retirées, phrases coupées en fin de ligne recollées.
  function recoller(texte) {
    var lignes = [];
    texte.split('\n').forEach(function (l) {
      l = l.replace(/^[^#\wà-ÿÀ-Ý½¼¾(«"]+/, '')
        .replace(/^(?:[Oo0]{1,2}|[eE])\)?\s+(?=[\dA-ZÀ-Ý½¼¾])/, '')
        .replace(/^[^\sa-zà-ÿ]{0,2}[\]{}\[|£]\s+/, '')
        .replace(/^\(\d\s+(?=[A-ZÀ-Ý])/, '')
        .replace(/^\S{1,3}\s+(?=(?:ingr[ée]dients|pr[ée]paration|[ée]tapes)\s*:?$)/i, '')
        .replace(/^(\d+)(?=[a-zà-ÿ]{5})/, '$1 ')
        .replace(/ c[,;] ?à /g, ' c. à ')
        .trim();
      if (/^\W*[\wà-ÿ]{0,2}\W*$/.test(l)) { return; }
      if (!lignes.length) { l = l.replace(/^\d{1,2}[.)]\s+/, ''); }
      var avant = lignes[lignes.length - 1];
      var entete = TITRE_INGREDIENTS.test(l) || TITRE_ETAPES.test(l);
      var numero = /^\d{1,2}\s?[.)]\s/;
      var suite = avant && !entete && !/[.!?:]$/.test(avant) &&
        (numero.test(avant) ? !numero.test(l) : /^[a-zà-ÿ(]/.test(l) && !QUANTITE.test(l));
      if (!suite) { lignes.push(l); }
      else { lignes[lignes.length - 1] = /[a-zà-ÿ]-$/.test(avant) ? avant.slice(0, -1) + l : avant + ' ' + l; }
    });
    return lignes.join('\n');
  }

  function vuePhoto() {
    var ici = ecran;
    var pages = [];
    var lecteur = null;
    var apercus = h('div', { classe: 'pages' });
    var etat = h('p', { role: 'status' });
    var actions = h('div', { classe: 'boutons' });
    var champ = h('input', { type: 'file', accept: 'image/*', classe: 'hors-ecran', 'aria-hidden': 'true', tabindex: '-1' });
    champ.addEventListener('change', function () {
      var fichier = champ.files[0];
      if (!fichier) { return; }
      etat.textContent = 'Ouverture de la photo…';
      ouvrirPhoto(fichier).then(function (c) { pages.push(c); etat.textContent = ''; }).catch(function () {
        etat.textContent = 'Cette image ne s\'ouvre pas. Essaie avec une autre photo.';
      }).then(function () { champ.value = ''; dessiner(); });
    });
    function finir() { if (lecteur) { lecteur.terminate(); lecteur = null; } }
    function lire() {
      lecteur = new Worker('lecture/lecteur.js');
      dessiner();
      etat.textContent = 'Préparation de la lecture…';
      var textes = [];
      pages.reduce(function (suite, page, i) {
        return suite.then(function () {
          return lirePhoto(lecteur, page, function (a) {
            if (ecran !== ici) { finir(); return; }
            etat.textContent = 'Lecture en cours : ' + Math.floor((i + a) / pages.length * 100) + ' %';
          });
        }).then(function (t) { textes.push(t); });
      }, Promise.resolve()).then(function () {
        finir();
        if (ecran !== ici) { return; }
        var fiche = classer(trier(recoller(textes.join('\n'))));
        if (!fiche.titre && !fiche.ingredients.length && !fiche.etapes.length) {
          etat.textContent = 'Aucun texte lisible. Reprends la photo de plus près, bien à plat et avec plus de lumière. L\'écriture à la main est rarement lisible.';
          dessiner();
          return;
        }
        ecran = { nom: 'edition', brouillon: fiche, photos: pages.map(function (p) { return p.toDataURL('image/jpeg', 0.8); }) };
        afficher();
        $('vue').scrollTop = 0;
      }).catch(function (e) {
        finir();
        if (ecran !== ici) { return; }
        etat.textContent = 'La lecture n\'a pas abouti. Vérifie la connexion Wi-Fi, puis réessaie. (Détail : ' + e.message + ')';
        dessiner();
      });
    }
    function dessiner() {
      remplir(apercus, pages.map(function (page, i) {
        return h('div', { classe: 'page' }, [
          page,
          !lecteur && h('div', {}, [
            h('button', { type: 'button', classe: 'discret', clic: function () { pages[i] = dessinerPhoto(page, page.width, page.height, 1); dessiner(); } }, 'Tourner'),
            h('button', { type: 'button', classe: 'discret', clic: function () { pages.splice(i, 1); dessiner(); } }, 'Retirer')
          ])
        ]);
      }));
      function choisir() { champ.click(); }
      remplir(actions, [
        !lecteur && pages.length > 0 && h('button', { type: 'button', classe: 'plein', clic: lire }, 'Lire la recette'),
        !lecteur && pages.length < PAGES_MAX && h('button', { type: 'button', classe: pages.length ? 'discret' : 'plein', clic: choisir }, pages.length ? 'Ajouter une page' : 'Prendre ou choisir une photo'),
        h('button', { type: 'button', classe: 'discret', clic: function () { finir(); aller('recettes'); } }, 'Abandonner')
      ]);
    }
    dessiner();
    return [h('section', { classe: 'edition' }, [
      h('h2', {}, 'Lire une photo'),
      h('p', {}, 'Photographie une seule page à la fois, bien à plat, de près et sans ombre. Les mots doivent être à l\'endroit.'),
      apercus, etat, actions, champ
    ])];
  }

  /* ---------- Recettes envoyées à l'iPad ----------
     recettes-partagees.json est public mais chiffré : seul le code saisi dans les réglages l'ouvre. */

  function octets(base64) {
    var brut = atob(base64);
    var t = new Uint8Array(brut.length);
    for (var i = 0; i < brut.length; i++) { t[i] = brut.charCodeAt(i); }
    return t;
  }

  function dechiffrer(paquet, code) {
    var c = window.crypto.subtle;
    return c.importKey('raw', new TextEncoder().encode(code), { name: 'PBKDF2' }, false, ['deriveKey']).then(function (base) {
      return c.deriveKey({ name: 'PBKDF2', salt: octets(paquet.sel), iterations: 100000, hash: 'SHA-256' },
        base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    }).then(function (cle) {
      return c.decrypt({ name: 'AES-GCM', iv: octets(paquet.iv) }, cle, octets(paquet.donnees));
    }).then(function (clair) { return JSON.parse(new TextDecoder().decode(clair)); });
  }

  // Ajoute les recettes jamais reçues. Celles modifiées ou supprimées sur l'iPad ne reviennent pas.
  // Les recettes reçues avant la version 9 n'avaient pas de catégorie : elles la prennent ici.
  // Une recette reclassée porte ses anciennes catégories (« avant ») : le nouveau classement s'applique une fois,
  // et seulement si l'ancien n'a pas été changé sur l'iPad.
  function recevoirRecettes(nouveauCode) {
    var code = nouveauCode || donnees.partage.code;
    if (!code) { return Promise.resolve(0); }
    return chercherJson('recettes-partagees.json').then(function (paquet) {
      // Changer ce début fait relire une fois un envoi déjà lu par une version plus ancienne.
      var marque = 'd:' + paquet.iv;
      if (!nouveauCode && marque === donnees.partage.lu) { return 0; }
      return dechiffrer(paquet, code).catch(function () { throw new Error('code'); }).then(function (liste) {
        var ajoutees = liste.filter(function (r) { return !donnees.partage.recues[r.id]; });
        ajoutees.forEach(function (r) {
          donnees.partage.recues[r.id] = 1;
          if (!trouverRecette(r.id)) {
            if (r.avant) { donnees.partage.reclassees[r.id] = r.categories.join(); delete r.avant; }
            donnees.recettes.push(r);
          }
        });
        var classees = liste.filter(function (r) {
          var locale = trouverRecette(r.id);
          if (!locale || !r.categories) { return false; }
          var classement = r.categories.join();
          var reclassee = r.avant && donnees.partage.reclassees[r.id] !== classement;
          if (reclassee) { donnees.partage.reclassees[r.id] = classement; }
          var intacte = reclassee && locale.categories && locale.categories.slice().sort().join() === r.avant.slice().sort().join();
          if (locale.categories && !intacte) { return false; }
          locale.categories = r.categories;
          return true;
        });
        donnees.partage.code = code;
        donnees.partage.lu = marque;
        garder();
        if (ecran.nom === 'recettes' && (ajoutees.length || classees.length)) { afficherSiLibre(); }
        if (ajoutees.length) {
          dire(ajoutees.length > 1 ? ajoutees.length + ' nouvelles recettes reçues' : 'Nouvelle recette reçue : ' + ajoutees[0].titre);
        }
        return ajoutees.length;
      });
    });
  }

  // Une fois le code saisi, il n'y a plus rien à régler : cette catégorie disparaît.
  function sectionPartage() {
    if (donnees.partage.code) { return null; }
    var champ = h('input', { type: 'text', placeholder: 'Code de réception', 'aria-label': 'Code de réception', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false' });
    return categorieReglages('partage', 'Recettes envoyées à l\'iPad', 'À activer', function () {
      return [
        h('p', {}, 'Saisis ton code une seule fois : les recettes préparées pour toi arriveront ensuite toutes seules.'),
        h('form', {
          classe: 'ajout',
          envoi: function () {
            var code = champ.value.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (!code) { champ.focus(); return; }
            champ.blur();
            recevoirRecettes(code).then(function (n) {
              if (ecran.nom === 'reglages') { afficher(); }
              if (!n) { dire('Réception activée'); }
            }).catch(function (e) {
              dire(e.message === 'code' ? 'Ce code ne fonctionne pas. Vérifie chaque caractère.' : 'Réception impossible. Vérifie la connexion Wi-Fi, puis réessaie.');
            });
          }
        }, [champ, h('button', { type: 'submit' }, 'Activer')])
      ];
    });
  }

  function recevoirEnSilence() { recevoirRecettes().catch(function () { /* nouvel essai plus tard */ }); }

  /* ---------- Écran : réglages ---------- */

  // Une catégorie repliable. Repliée, elle montre le choix actuel ; l'iPad retient celles laissées ouvertes.
  function categorieReglages(cle, titre, resume, contenu) {
    var ouverte = !!donnees.deplies[cle];
    return h('section', { classe: 'repli' + (ouverte ? ' ouvert' : '') }, [
      h('h2', {}, h('button', {
        type: 'button', 'aria-expanded': ouverte ? 'true' : 'false',
        clic: function () {
          if (ouverte) { delete donnees.deplies[cle]; } else { donnees.deplies[cle] = 1; }
          garder();
          afficher();
        }
      }, [h('span', { classe: 'repli-titre' }, titre), h('span', { classe: 'repli-resume' }, resume), dessin([['M12 18l12 12l12-12', 'trait']], 24)])),
      ouverte && h('div', { classe: 'repli-contenu' }, contenu())
    ]);
  }

  // Les teintes des couleurs prêtes sont dans style.css, celles du nuancier sont calculées par couleurs.js.
  var COULEURS = [['bleu', 'Bleu', '#17469e'], ['canard', 'Canard', '#0f5a6b'], ['vert', 'Vert', '#1d5c3f'], ['prune', 'Prune', '#6b2a5b'], ['brun', 'Brun', '#6b3f22'], ['ardoise', 'Ardoise', '#3b4654']];
  var EFFETS = [['aucun', 'Sans effet'], ['verre', 'Verre'], ['relief', 'Relief'], ['neon', 'Néon']];
  var feuilleCouleur = document.head.appendChild(document.createElement('style'));

  function teinteActuelle() {
    if (donnees.couleur === 'perso' && donnees.teinte) { return donnees.teinte; }
    var prete = COULEURS.filter(function (c) { return c[0] === donnees.couleur; })[0] || COULEURS[0];
    return COULEURS_CUISINE.depuisHexa(prete[2]);
  }

  function appliquerCouleur() {
    var racine = document.documentElement;
    var regles = COULEURS_CUISINE.regles(donnees.couleur, teinteActuelle(), donnees.couleur === 'perso');
    // La pastille du nuancier garde sa couleur même quand une autre est choisie.
    if (donnees.teinte && donnees.couleur !== 'perso') { regles += COULEURS_CUISINE.regles('perso', donnees.teinte, true); }
    feuilleCouleur.textContent = regles;
    racine.setAttribute('data-couleur', donnees.couleur);
    racine.setAttribute('data-effet', donnees.effet);
  }

  // Suit le doigt (ou la souris) dans une zone : x et y vont de 0 à 1.
  function suivre(zone, bouger, lacher) {
    var attente = null;
    var dernier = null;
    function appliquer() { attente = null; bouger(dernier[0], dernier[1]); }
    function noter(point) {
      var r = zone.getBoundingClientRect();
      dernier = [(point.clientX - r.left) / r.width, (point.clientY - r.top) / r.height]
        .map(function (v) { return Math.max(0, Math.min(1, v)); });
      // Recolorer toute la page coûte cher sur ce vieil iPad : une fois tous les 60 ms suffit.
      if (!attente) { attente = setTimeout(appliquer, 60); }
    }
    function finir() {
      if (attente) { clearTimeout(attente); appliquer(); }
      lacher();
    }
    zone.addEventListener('touchstart', function (e) { e.preventDefault(); noter(e.touches[0]); }, { passive: false });
    zone.addEventListener('touchmove', function (e) { e.preventDefault(); e.stopPropagation(); noter(e.touches[0]); }, { passive: false });
    zone.addEventListener('touchend', finir);
    zone.addEventListener('touchcancel', finir);
    zone.addEventListener('mousedown', function (e) {
      function glisser(ev) { noter(ev); }
      function relacher() {
        document.removeEventListener('mousemove', glisser);
        document.removeEventListener('mouseup', relacher);
        finir();
      }
      e.preventDefault();
      zone.focus();
      noter(e);
      document.addEventListener('mousemove', glisser);
      document.addEventListener('mouseup', relacher);
    });
  }

  var CLAIR_MIN = 0.08;
  var CLAIR_MAX = 0.94;

  function nuancier() {
    var c = donnees.teinte;
    var curseur = h('span', { classe: 'curseur' });
    var curseurVif = h('span', { classe: 'curseur' });
    var champ = h('div', { classe: 'nuances', tabindex: 0, role: 'slider', 'aria-label': 'Teinte et luminosité', 'aria-valuemin': 0, 'aria-valuemax': 360 }, curseur);
    var barre = h('div', { classe: 'vivacite', tabindex: 0, role: 'slider', 'aria-label': 'Intensité de la couleur', 'aria-valuemin': 0, 'aria-valuemax': 100 }, curseurVif);

    function montrer() {
      var teintes = [0, 60, 120, 180, 240, 300, 360].map(function (t) { return COULEURS_CUISINE.css({ t: t, s: c.s, l: 0.5 }); });
      champ.style.backgroundImage = 'linear-gradient(to bottom, rgba(255,255,255,.88), rgba(255,255,255,0) 51%, rgba(0,0,0,0) 51%, rgba(0,0,0,.84)), linear-gradient(to right, ' + teintes.join(', ') + ')';
      barre.style.backgroundImage = 'linear-gradient(to right, ' + COULEURS_CUISINE.css({ t: c.t, s: 0, l: 0.5 }) + ', ' + COULEURS_CUISINE.css({ t: c.t, s: 1, l: 0.5 }) + ')';
      curseur.style.left = c.t / 360 * 100 + '%';
      curseur.style.top = (CLAIR_MAX - c.l) / (CLAIR_MAX - CLAIR_MIN) * 100 + '%';
      curseur.style.backgroundColor = COULEURS_CUISINE.css(c);
      curseurVif.style.left = c.s * 100 + '%';
      curseurVif.style.backgroundColor = COULEURS_CUISINE.css({ t: c.t, s: c.s, l: 0.5 });
      champ.setAttribute('aria-valuenow', Math.round(c.t));
      barre.setAttribute('aria-valuenow', Math.round(c.s * 100));
    }
    function changer(t, s, l) {
      c.t = Math.max(0, Math.min(359.9, t));
      c.s = Math.max(0, Math.min(1, s));
      c.l = Math.max(CLAIR_MIN, Math.min(CLAIR_MAX, l));
      montrer();
      appliquerCouleur();
    }
    suivre(champ, function (x, y) { changer(x * 360, c.s, CLAIR_MAX - y * (CLAIR_MAX - CLAIR_MIN)); }, garder);
    suivre(barre, function (x) { changer(c.t, x, c.l); }, garder);
    champ.addEventListener('keydown', function (e) {
      var pas = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] }[e.key];
      if (pas) { e.preventDefault(); changer(c.t + pas[0], c.s, c.l + pas[1]); garder(); }
    });
    barre.addEventListener('keydown', function (e) {
      var pas = { ArrowLeft: -0.05, ArrowRight: 0.05 }[e.key];
      if (pas) { e.preventDefault(); changer(c.t, c.s + pas, c.l); garder(); }
    });
    montrer();
    return h('div', { classe: 'nuancier' }, [
      champ, h('p', { classe: 'aide' }, 'Intensité'), barre,
      h('p', { classe: 'aide' }, 'Fais glisser ton doigt. Les textes passent en clair ou en foncé tout seuls pour rester lisibles.')
    ]);
  }

  function choixRond(texte, choisi, pastille, clic) {
    return h('button', { type: 'button', role: 'radio', 'aria-checked': choisi ? 'true' : 'false', clic: clic }, [pastille, h('span', {}, texte)]);
  }

  function coche(choisi) { return choisi ? dessin([['M10 25l9 9l19-21', 'coche']], 34) : null; }

  function sectionCouleur() {
    function choisir(nom) {
      return function () {
        if (nom === 'perso' && !donnees.teinte) { donnees.teinte = teinteActuelle(); }
        donnees.couleur = nom;
        garder();
        appliquerCouleur();
        afficher();
      };
    }
    var perso = donnees.couleur === 'perso';
    var nom = perso ? 'Nuancier' : COULEURS.filter(function (c) { return c[0] === donnees.couleur; }).concat([COULEURS[0]])[0][1];
    return categorieReglages('couleur', 'Couleur de l\'appli', nom, function () { return [
      h('div', { classe: 'couleurs', role: 'radiogroup', 'aria-label': 'Couleur de l\'appli' }, COULEURS.map(function (c) {
        var choisie = c[0] === donnees.couleur;
        return choixRond(c[1], choisie, h('span', { classe: 'pastille', 'data-couleur': c[0] }, coche(choisie)), choisir(c[0]));
      }).concat([
        choixRond('Nuancier', perso, h('span', donnees.teinte
          ? { classe: 'pastille', 'data-couleur': 'perso' } : { classe: 'pastille arc-en-ciel' }, coche(perso)), choisir('perso'))
      ])),
      perso && nuancier()
    ]; });
  }

  function sectionEffet() {
    var nom = EFFETS.filter(function (e) { return e[0] === donnees.effet; }).concat([EFFETS[0]])[0][1];
    return categorieReglages('effet', 'Effet', nom, function () { return [
      h('div', { classe: 'effets', role: 'radiogroup', 'aria-label': 'Effet' }, EFFETS.map(function (e) {
        var choisi = e[0] === donnees.effet;
        return choixRond(e[1], choisi, h('span', { classe: 'apercu apercu-' + e[0] }, h('span', {}, '12:30')), function () {
          donnees.effet = e[0];
          garder();
          appliquerCouleur();
          appliquerNuit(new Date());
          afficher();
        });
      })),
      donnees.effet === 'neon' && h('p', { classe: 'aide' }, 'Le néon garde un fond sombre toute la journée.')
    ]; });
  }

  function memeVille(a, b) { return !!a && !!b && a.lat === b.lat && a.lon === b.lon; }

  function sectionMeteo() {
    var champ = h('input', { type: 'text', placeholder: 'Nom de la ville', 'aria-label': 'Nom de la ville', autocomplete: 'off' });
    var favorites = h('div', { classe: 'villes' });
    var resultats = h('div', { classe: 'villes' });
    var trouvees = [];

    function estFavorite(v) { return donnees.villes.some(function (f) { return memeVille(f, v); }); }
    function choisir(v) {
      if (!memeVille(v, donnees.ville)) {
        donnees.ville = v;
        donnees.meteo = null;
        garder();
        dessinerMeteo();
        chercherMeteo();
      }
      afficher();
    }
    function basculer(v) {
      donnees.villes = estFavorite(v)
        ? donnees.villes.filter(function (f) { return !memeVille(f, v); })
        : donnees.villes.concat([v]);
      garder();
      lister();
    }
    function ligne(v) {
      var actuelle = memeVille(v, donnees.ville);
      var favorite = estFavorite(v);
      return h('div', { classe: 'ville' + (actuelle ? ' actuelle' : '') }, [
        h('button', { type: 'button', 'aria-pressed': actuelle ? 'true' : 'false', clic: function () { choisir(v); } }, [
          h('span', { classe: 'texte' }, v.nom), v.lieu && h('span', { classe: 'doux' }, v.lieu),
          actuelle && dessin([['M10 25l9 9l19-21', 'coche']], 26)
        ]),
        h('button', {
          type: 'button', classe: 'favori' + (favorite ? ' actif' : ''), 'aria-pressed': favorite ? 'true' : 'false',
          'aria-label': (favorite ? 'Retirer des favoris : ' : 'Mettre en favori : ') + v.nom, clic: function () { basculer(v); }
        }, etoile(28))
      ]);
    }
    function lister() {
      // La ville affichée reste dans la liste même sans étoile.
      var liste = donnees.ville && !estFavorite(donnees.ville) ? [donnees.ville].concat(donnees.villes) : donnees.villes;
      remplir(favorites, liste.map(ligne));
      if (trouvees.length) { remplir(resultats, trouvees.map(ligne)); }
    }
    function noter(texte) { trouvees = []; remplir(resultats, [h('p', { classe: 'vide' }, texte)]); }
    function chercher() {
      var nom = champ.value.trim();
      if (!nom) { champ.focus(); return; }
      champ.blur();
      noter('Recherche…');
      chercherJson('https://geocoding-api.open-meteo.com/v1/search?count=6&language=fr&format=json&name=' + encodeURIComponent(nom)).then(function (r) {
        if (!r.results || !r.results.length) { noter('Aucune ville trouvée. Vérifie l\'orthographe.'); return; }
        trouvees = r.results.map(function (v) {
          return { nom: v.name, lieu: [v.admin2 || v.admin1, v.country].filter(Boolean).join(', '), lat: v.latitude, lon: v.longitude };
        });
        lister();
      }).catch(function () { noter('Recherche impossible. Vérifie la connexion Wi-Fi, puis réessaie.'); });
    }
    lister();
    return categorieReglages('meteo', 'Météo', donnees.ville ? donnees.ville.nom : 'Aucune ville', function () {
      return [
        h('p', {}, donnees.ville ? 'Touche une ville pour afficher sa météo, et l\'étoile pour la garder en favori.' : 'Cherche ta ville pour afficher la météo.'),
        favorites,
        h('form', { classe: 'ajout', envoi: chercher }, [champ, h('button', { type: 'submit' }, 'Chercher')]),
        resultats,
        h('p', { classe: 'aide' }, 'Données météo : Open-Meteo.com')
      ];
    });
  }

  function sectionNuit() {
    return categorieReglages('nuit', 'Affichage de nuit', donnees.nuitAuto ? 'De 22 h à 6 h 30' : 'Désactivé', function () {
      return h('button', {
        type: 'button', classe: 'cocher', role: 'checkbox', 'aria-checked': donnees.nuitAuto ? 'true' : 'false',
        clic: function () { donnees.nuitAuto = !donnees.nuitAuto; garder(); appliquerNuit(new Date()); afficher(); }
      }, [
        h('span', { classe: 'case' }, donnees.nuitAuto ? dessin([['M10 25l9 9l19-21', 'coche']], 24) : null),
        h('span', { classe: 'texte' }, 'Assombrir l\'écran de 22 h à 6 h 30')
      ]);
    });
  }

  function sectionSonnerie() {
    return categorieReglages('sonnerie', 'Sonnerie', sonnerieChoisie()[1], function () {
      return [
        h('p', {}, 'Touche une sonnerie pour l\'écouter et la choisir.'),
        h('div', { classe: 'puces sonneries', role: 'radiogroup', 'aria-label': 'Sonnerie' }, SONNERIES.map(function (x) {
          var choisie = x === sonnerieChoisie();
          return h('button', {
            type: 'button', role: 'radio', 'aria-checked': choisie ? 'true' : 'false', 'aria-pressed': choisie ? 'true' : 'false',
            clic: function () {
              donnees.sonnerie = x[0];
              garder();
              debloquerSon();
              sonner();
              afficher();
            }
          }, x[1]);
        })),
        h('p', { classe: 'aide' }, 'Si tu n\'entends rien, monte le volume et vérifie le bouton sur le côté de l\'iPad : il peut couper le son. Un minuteur ne sonne que si cette appli est à l\'écran.')
      ];
    });
  }

  // Les plus lourdes d'abord : ce sont celles qui libèrent le plus de place.
  function sectionVideos() {
    var recettes = donnees.recettes.filter(function (r) { return donnees.videos[r.id]; })
      .sort(function (a, b) { return donnees.videos[b.id] - donnees.videos[a.id]; });
    var enAttente = Object.keys(donnees.envois).filter(function (p) { return donnees.envois[p].echec; }).length;
    if (!recettes.length && !enAttente) { return null; }
    var total = recettes.reduce(function (n, r) { return n + donnees.videos[r.id]; }, 0);
    var inconnues = recettes.some(function (r) { return donnees.videos[r.id] === 1; });
    var resume = recettes.length + (recettes.length > 1 ? ' vidéos' : ' vidéo') + (inconnues ? '' : ', ' + enMo(total)) + (enAttente ? ', ' + enAttente + ' en attente' : '');
    return categorieReglages('videos', 'Vidéos', resume, function () {
      if (inconnues) { setTimeout(mesurerVideos, 500); }
      return [
        h('p', {}, enAttente ? 'Retire une vidéo pour faire de la place : celles qui attendent s\'enregistreront ensuite toutes seules. La recette reste.' : 'L\'iPad limite la place des vidéos. Tu peux en retirer ici, la recette reste.'),
        h('div', { classe: 'villes' }, recettes.map(function (r) {
          return h('div', { classe: 'ville' }, [
            h('p', { classe: 'video-ligne' }, [h('span', {}, r.titre), h('span', { classe: 'doux' }, donnees.videos[r.id] === 1 ? 'Calcul…' : enMo(donnees.videos[r.id]))]),
            h('button', { type: 'button', classe: 'discret', 'aria-label': 'Retirer la vidéo de ' + r.titre, clic: function () { retirerVideo(r); } }, 'Retirer')
          ]);
        }))
      ];
    });
  }

  function vueReglages() {
    return [
      sectionVersion(),
      sectionMeteo(),
      sectionNuit(),
      sectionSonnerie(),
      sectionCouleur(),
      sectionEffet(),
      sectionVideos(),
      sectionPartage(),
      h('p', { classe: 'aide sources' }, 'Calories : valeurs de la table Ciqual 2025 de l\'Anses.')
    ];
  }

  var VUES = {
    jour: vueJour, recettes: vueRecettes, recette: vueRecette,
    edition: vueEdition, coller: vueColler, photo: vuePhoto, courses: vueCourses, reglages: vueReglages
  };

  /* ---------- Mises à jour ---------- */

  var dernierToucher = 0;
  document.addEventListener('touchstart', function () { dernierToucher = Date.now(); }, true);

  // Ne jamais interrompre quelqu'un : ni minuteur, ni saisie, ni recette ouverte, ni geste récent.
  function occupe() {
    var a = document.activeElement;
    return donnees.minuteurs.length > 0 || codeListe || videoOuverte || ajoutVideo || reception || ecran.nom === 'edition' || ecran.nom === 'coller' || ecran.nom === 'photo' || ecran.nom === 'recette' ||
      (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) || Date.now() - dernierToucher < 20000;
  }

  function annoncerVersion() {
    if (donnees.version === VERSION) { return; }
    var dejaUtilisee = localStorage.getItem(CLE) !== null;
    donnees.version = VERSION;
    garder();
    if (dejaUtilisee) { dire('Appli mise à jour : version ' + VERSION); }
  }

  // Compare la version ouverte à celle en ligne, et recharge la page si elle a changé.
  function chercherMiseAJour(demandee) {
    fetch('app.js', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) { throw new Error('réponse ' + r.status); }
      return r.text();
    }).then(function (texte) {
      var r = /var VERSION = (\d+);/.exec(texte);
      if (!r || +r[1] === VERSION) {
        // Avec des recettes nouvelles, recevoirRecettes annonce lui-même leur nombre.
        return demandee && recevoirRecettes().then(function (n) {
          if (!n) { dire(donnees.partage.code ? 'Tout est à jour, pas de nouvelle recette.' : 'Tu as déjà la dernière version.'); }
        });
      }
      if (demandee && donnees.minuteurs.length) {
        dire('Nouvelle version trouvée. Elle s\'installera quand le minuteur sera terminé.');
        return;
      }
      if (!demandee && occupe()) { return; }
      // Si l'ancienne version revient malgré tout, ne pas recharger en boucle.
      var essai = 'cuisine-essai-' + r[1];
      if (!demandee && Date.now() - (+sessionStorage.getItem(essai) || 0) < 10 * MINUTE) { return; }
      sessionStorage.setItem(essai, Date.now());
      return Promise.all(['./', 'index.html', 'style.css', 'recettes.js', 'qrcode.js', 'couleurs.js', 'ingredients.js', 'calories.js', 'classement.js', 'app.js'].map(function (f) {
        return fetch(f, { cache: 'reload' });
      })).then(function () { location.reload(); });
    }).catch(function () {
      if (demandee) { dire('Recherche impossible. Vérifie la connexion Wi-Fi, puis réessaie.'); }
    });
  }

  // Toujours visible, en haut des réglages.
  function sectionVersion() {
    return h('section', { classe: 'version' }, [
      h('div', {}, [
        h('p', {}, 'Version ' + VERSION),
        h('p', { classe: 'aide' }, 'Les mises à jour arrivent toutes seules avec le Wi-Fi.')
      ]),
      h('button', { type: 'button', classe: 'plein', clic: function () { chercherMiseAJour(true); } }, 'Chercher une mise à jour')
    ]);
  }

  /* ---------- Démarrage ---------- */

  appliquerCouleur();
  afficher();
  dessinerMinuteurs();
  dessinerMeteo();
  battre();
  chercherMeteo();
  annoncerVersion();
  rangerVideos();
  recevoirEnSilence();
  chercherMiseAJour();
  setInterval(battre, 250);
  setInterval(chercherMeteo, 20 * MINUTE);
  setInterval(recevoirEnSilence, 2 * MINUTE);
  setInterval(function () { chercherMiseAJour(); }, 2 * MINUTE);
  setInterval(verifierEnvois, 5000);
  setInterval(rechargerSiBesoin, 5000);
  classerPartages();
  recevoirPartages();
  setInterval(recevoirPartages, MINUTE);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { battre(); chercherMeteo(); recevoirEnSilence(); recevoirPartages(); chercherMiseAJour(); }
  });
  window.addEventListener('online', chercherMeteo);

  // iOS 12 : quand une liste est au bout, le geste passe à la page derrière elle,
  // qui rebondit et garde la main ; la liste semble alors bloquée. On arrête donc
  // tout geste qu'aucune zone ne peut suivre.
  (function () {
    var x = 0, y = 0, decide = false, bloque = false;
    function peutSuivre(el, dx, dy) {
      var vertical = Math.abs(dy) >= Math.abs(dx);
      for (; el && el !== document.body && el.nodeType === 1; el = el.parentNode) {
        var style = getComputedStyle(el);
        if (!/auto|scroll/.test(vertical ? style.overflowY : style.overflowX)) { continue; }
        var place = vertical ? el.scrollTop : el.scrollLeft;
        var fin = vertical ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
        // Doigt vers le bas ou la droite : on revient vers le début.
        if (fin > 0 && ((vertical ? dy : dx) > 0 ? place > 0 : place < fin - 1)) { return true; }
      }
      return false;
    }
    document.addEventListener('touchstart', function (e) {
      x = e.touches[0].clientX; y = e.touches[0].clientY;
      decide = false; bloque = false;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (e.touches.length > 1 || /^(VIDEO|INPUT|SELECT)$/.test(e.target.tagName)) { return; }
      if (!decide) {
        var dx = e.touches[0].clientX - x, dy = e.touches[0].clientY - y;
        if (!dx && !dy) { return; }
        decide = true;
        bloque = !peutSuivre(e.target, dx, dy);
      }
      if (bloque && e.cancelable) { e.preventDefault(); }
    }, { passive: false });
  })();

  // iOS 12 laisse parfois la page décalée quand le clavier se ferme.
  document.addEventListener('focusout', function () {
    setTimeout(function () {
      var a = document.activeElement;
      if (!a || a === document.body) { window.scrollTo(0, 0); }
    }, 50);
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* l'appli marche aussi sans */ });
  }
})();
