/* Tableau de bord de cuisine.
   Cible : Safari sur iOS 12. Écrit en ES5, sans bibliothèque ni étape de construction. */
(function () {
  'use strict';

  var VERSION = 6; // à augmenter à chaque mise à jour, pour que l'iPad la remarque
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
    d.courses = d.courses || [];
    d.habitudes = d.habitudes || {};
    d.taches = d.taches || [];
    d.agenda = d.agenda || [];
    d.minuteurs = d.minuteurs || [];
    d.ville = d.ville || null;
    d.meteo = d.meteo || null;
    d.duree = d.duree || [0, 5, 0]; // heures, minutes, secondes
    d.couleur = d.couleur || 'bleu';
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

  function dire(texte, annuler) {
    var zone = $('message');
    clearTimeout(finMessage);
    remplir(zone, [
      h('span', {}, texte),
      annuler && h('button', { type: 'button', clic: function () { zone.className = ''; annuler(); } }, 'Annuler')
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

  /* ---------- Son : un carillon répété jusqu'à l'arrêt ---------- */

  var audio = null;
  var prochainCarillon = 0;

  // iOS n'autorise le son qu'après un toucher : on le débloque à chaque contact.
  function debloquerSon() {
    var Contexte = window.AudioContext || window.webkitAudioContext;
    if (!Contexte) { return; }
    if (!audio) { audio = new Contexte(); }
    if (audio.state !== 'running' && audio.resume) { audio.resume(); }
  }

  function carillon() {
    if (!audio) { return; }
    [0, 0.22, 0.44].forEach(function (decalage, i) {
      var debut = audio.currentTime + decalage;
      var osc = audio.createOscillator();
      var volume = audio.createGain();
      osc.type = 'triangle';
      osc.frequency.value = [880, 1109, 1319][i];
      volume.gain.setValueAtTime(0.0001, debut);
      volume.gain.exponentialRampToValueAtTime(0.9, debut + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, debut + 0.5);
      osc.connect(volume);
      volume.connect(audio.destination);
      osc.start(debut);
      osc.stop(debut + 0.55);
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
      return h('div', { classe: 'minuteur' + (fini ? ' fini' : '') + (m.pause !== null ? ' pause' : ''), 'data-id': m.id }, [
        h('div', { classe: 'minuteur-nom' }, m.nom),
        h('div', { classe: 'minuteur-temps' }, fini ? 'C\'est prêt' : decompte(reste(m))),
        h('div', { classe: 'minuteur-actions' }, [
          h('button', { type: 'button', clic: arreter }, fini ? 'Arrêter' : 'Annuler'),
          fini
            ? h('button', { type: 'button', clic: repeter }, 'Répéter')
            : h('button', { type: 'button', clic: basculer }, m.pause !== null ? 'Reprendre' : 'Pause')
        ]),
        h('div', { classe: 'jauge' }, h('div', { style: 'width:' + part(m) + '%' }))
      ]);
    }));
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
      carillon();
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
    var nuit = donnees.nuitAuto && (m >= 22 * 60 || m < 6 * 60 + 30);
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
      return remplir(zone, [h('button', { type: 'button', classe: 'choisir-ville', clic: function () { aller('reglages'); } }, 'Choisir ma ville pour la météo')]);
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
    var saisie = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA');
    if (!saisie && ecran.nom !== 'edition' && ecran.nom !== 'reglages') { afficher(); }
  }

  function afficher() {
    var aFaire = donnees.courses.filter(function (c) { return !c.fait; }).length;
    var rubriques = [['jour', 'Aujourd\'hui'], ['recettes', 'Recettes'], ['courses', 'Courses'], ['reglages', 'Réglages']];
    var active = ecran.nom === 'recette' || ecran.nom === 'edition' ? 'recettes' : ecran.nom;
    remplir($('onglets'), rubriques.map(function (r) {
      return h('button', {
        type: 'button', 'aria-current': r[0] === active ? 'page' : null,
        clic: function () { aller(r[0]); }
      }, [r[1], r[0] === 'courses' && aFaire > 0 && h('span', { classe: 'nombre' }, aFaire)]);
    }));
    placerRoulettes = null;
    remplir($('vue'), VUES[ecran.nom]());
    if (placerRoulettes) { placerRoulettes(); }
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
    var aVenir = donnees.agenda.filter(function (e) { return e.jour >= aujourdhui; }).sort(function (a, b) {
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
        h('button', {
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
      lignes.length ? h('ul', { classe: 'liste rdv' }, lignes) : h('p', { classe: 'vide' }, 'Aucun rendez-vous à venir.')
    ]);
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
    return [h('section', {}, [
      h('h2', {}, 'Liste de courses'),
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

  function vueRecettes() {
    var triees = donnees.recettes.slice().sort(function (a, b) { return a.titre.localeCompare(b.titre, 'fr'); });
    return [h('section', {}, [
      h('div', { classe: 'entete' }, [
        h('h2', {}, 'Recettes'),
        h('button', { type: 'button', classe: 'plein', clic: function () { aller('edition'); } }, 'Nouvelle recette')
      ]),
      triees.length ? h('ul', { classe: 'recettes' }, triees.map(function (r) {
        return h('li', {}, h('button', { type: 'button', clic: function () { ouvrirRecette(r); } }, [
          h('span', { classe: 'recette-titre' }, r.titre),
          h('span', { classe: 'doux' }, r.ingredients.length + ' ingrédients, ' + r.etapes.length + ' étapes')
        ]));
      })) : h('p', { classe: 'vide' }, 'Aucune recette. Appuie sur « Nouvelle recette » pour écrire la première.')
    ])];
  }

  // Position dans la recette ouverte : portions choisies et étapes déjà faites.
  var enCours = { id: null, portions: 0, faites: {} };

  function ouvrirRecette(r) {
    if (enCours.id !== r.id) { enCours = { id: r.id, portions: r.portions, faites: {} }; }
    aller('recette', r.id);
  }

  function ajuster(ligne, facteur) {
    var r = /^(\d+)\/(\d+)(?=\s)|^\d+(?:[.,]\d+)?/.exec(ligne);
    if (!r || facteur === 1) { return ligne; }
    var n = (r[2] ? r[1] / r[2] : parseFloat(r[0].replace(',', '.'))) * facteur;
    // Ce qui se compte (œufs, citrons) s'arrondit à la moitié, ce qui se mesure est plus précis.
    var mesure = /^\s*(kg|g|mg|l|cl|ml|dl|c\.|cuill)(?![a-zà-ÿ])/i.test(ligne.slice(r[0].length));
    var pas = n >= 100 ? 5 : n >= 10 ? 1 : mesure ? 0.25 : 0.5;
    n = Math.round(n / pas) * pas || pas;
    return String(n).replace('.', ',') + ligne.slice(r[0].length);
  }

  function vueRecette() {
    var r = trouverRecette(ecran.id);
    if (!r) { return vueRecettes(); }
    var lignes = r.ingredients.map(function (i) { return ajuster(i, enCours.portions / r.portions); });
    function portions(delta) {
      return function () { enCours.portions = Math.max(1, Math.min(50, enCours.portions + delta)); afficher(); };
    }
    return [h('section', { classe: 'fiche' }, [
      h('div', { classe: 'entete' }, [
        h('button', { type: 'button', classe: 'discret', clic: function () { aller('recettes'); } }, 'Toutes les recettes'),
        h('button', { type: 'button', classe: 'discret', clic: function () { aller('edition', r.id); } }, 'Modifier')
      ]),
      h('h1', {}, r.titre),
      h('div', { classe: 'deux recette' }, [
        h('div', { classe: 'ingredients' }, [
          h('div', { classe: 'portions' }, [
            h('button', { type: 'button', clic: portions(-1), 'aria-label': 'Une portion de moins' }, '−'),
            h('span', {}, enCours.portions + (enCours.portions > 1 ? ' portions' : ' portion')),
            h('button', { type: 'button', clic: portions(1), 'aria-label': 'Une portion de plus' }, '+')
          ]),
          h('ul', {}, lignes.map(function (l) { return h('li', {}, l); })),
          h('button', {
            type: 'button', classe: 'plein large',
            clic: function () {
              var avant = donnees.courses.slice();
              var n = lignes.slice().reverse().filter(ajouterCourse).length;
              garder();
              afficher();
              if (!n) { dire('Ces ingrédients sont déjà dans la liste de courses.'); return; }
              dire(n + (n > 1 ? ' ingrédients ajoutés' : ' ingrédient ajouté') + ' aux courses', function () {
                donnees.courses = avant; garder(); afficher();
              });
            }
          }, 'Ajouter aux courses')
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
    var titre = h('input', { type: 'text', id: 'e-titre', valeur: r ? r.titre : '', autocomplete: 'off' });
    var portions = h('input', { type: 'number', id: 'e-portions', min: 1, max: 50, valeur: r ? r.portions : 4 });
    var ingredients = h('textarea', { id: 'e-ingredients', rows: 9, placeholder: '200 g de farine\n3 œufs', valeur: r ? r.ingredients.join('\n') : '' });
    var etapes = h('textarea', { id: 'e-etapes', rows: 9, placeholder: 'Mélanger la farine et les œufs.\nCuire 20 min à 180 °C.', valeur: r ? r.etapes.join('\n') : '' });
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
        if (!r) { donnees.recettes.push(cible); }
        garder();
        enCours.id = null;
        ouvrirRecette(cible);
        dire('Recette enregistrée');
      }
    }, [
      h('h2', {}, r ? 'Modifier la recette' : 'Nouvelle recette'),
      h('div', { classe: 'champs' }, [
        h('div', { classe: 'champ grand' }, [h('label', { 'for': 'e-titre' }, 'Nom'), titre]),
        h('div', { classe: 'champ' }, [h('label', { 'for': 'e-portions' }, 'Portions'), portions])
      ]),
      h('div', { classe: 'champs' }, [
        h('div', { classe: 'champ' }, [h('label', { 'for': 'e-ingredients' }, 'Ingrédients, un par ligne'), ingredients]),
        h('div', { classe: 'champ' }, [h('label', { 'for': 'e-etapes' }, 'Étapes, une par ligne'), etapes])
      ]),
      h('p', { classe: 'aide' }, 'Les durées écrites dans les étapes, comme « 20 min », deviennent des minuteurs.'),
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

  /* ---------- Écran : réglages ---------- */

  // Les teintes de chaque couleur sont dans style.css.
  var COULEURS = [['bleu', 'Bleu'], ['canard', 'Canard'], ['vert', 'Vert'], ['prune', 'Prune'], ['brun', 'Brun'], ['ardoise', 'Ardoise']];

  function appliquerCouleur() { document.documentElement.setAttribute('data-couleur', donnees.couleur); }

  function sectionCouleur() {
    return h('section', {}, [
      h('h2', {}, 'Couleur de l\'appli'),
      h('div', { classe: 'couleurs', role: 'radiogroup', 'aria-label': 'Couleur de l\'appli' }, COULEURS.map(function (c) {
        var choisie = c[0] === donnees.couleur;
        return h('button', {
          type: 'button', role: 'radio', 'aria-checked': choisie ? 'true' : 'false',
          clic: function () { donnees.couleur = c[0]; garder(); appliquerCouleur(); afficher(); }
        }, [
          h('span', { classe: 'pastille', 'data-couleur': c[0] }, choisie ? dessin([['M10 25l9 9l19-21', 'coche']], 34) : null),
          h('span', {}, c[1])
        ]);
      }))
    ]);
  }

  function vueReglages() {
    var ville = h('input', { type: 'text', placeholder: 'Nom de la ville', 'aria-label': 'Nom de la ville', autocomplete: 'off' });
    var resultats = h('div', { classe: 'villes' });
    function chercher() {
      var nom = ville.value.trim();
      if (!nom) { ville.focus(); return; }
      ville.blur();
      remplir(resultats, [h('p', { classe: 'vide' }, 'Recherche…')]);
      chercherJson('https://geocoding-api.open-meteo.com/v1/search?count=6&language=fr&format=json&name=' + encodeURIComponent(nom)).then(function (r) {
        if (!r.results || !r.results.length) {
          remplir(resultats, [h('p', { classe: 'vide' }, 'Aucune ville trouvée. Vérifie l\'orthographe.')]);
          return;
        }
        remplir(resultats, r.results.map(function (v) {
          var lieu = [v.admin2 || v.admin1, v.country].filter(Boolean).join(', ');
          return h('button', {
            type: 'button',
            clic: function () {
              donnees.ville = { nom: v.name, lat: v.latitude, lon: v.longitude };
              donnees.meteo = null;
              garder();
              dessinerMeteo();
              chercherMeteo();
              afficher();
            }
          }, [h('span', { classe: 'texte' }, v.name), h('span', { classe: 'doux' }, lieu)]);
        }));
      }).catch(function () {
        remplir(resultats, [h('p', { classe: 'vide' }, 'Recherche impossible. Vérifie la connexion Wi-Fi, puis réessaie.')]);
      });
    }
    return [
      h('section', {}, [
        h('h2', {}, 'Météo'),
        h('p', {}, donnees.ville ? 'Ville actuelle : ' + donnees.ville.nom + '.' : 'Choisis ta ville pour afficher la météo.'),
        h('form', { classe: 'ajout', envoi: chercher }, [ville, h('button', { type: 'submit' }, 'Chercher')]),
        resultats,
        h('p', { classe: 'aide' }, 'Données météo : Open-Meteo.com')
      ]),
      h('section', {}, [
        h('h2', {}, 'Affichage de nuit'),
        h('button', {
          type: 'button', classe: 'cocher', role: 'checkbox', 'aria-checked': donnees.nuitAuto ? 'true' : 'false',
          clic: function () { donnees.nuitAuto = !donnees.nuitAuto; garder(); appliquerNuit(new Date()); afficher(); }
        }, [
          h('span', { classe: 'case' }, donnees.nuitAuto ? dessin([['M10 25l9 9l19-21', 'coche']], 24) : null),
          h('span', { classe: 'texte' }, 'Assombrir l\'écran de 22 h à 6 h 30')
        ])
      ]),
      h('section', {}, [
        h('h2', {}, 'Sonnerie'),
        h('button', { type: 'button', classe: 'plein', clic: function () { debloquerSon(); carillon(); } }, 'Tester la sonnerie'),
        h('p', { classe: 'aide' }, 'Si tu n\'entends rien, monte le volume et vérifie le bouton sur le côté de l\'iPad : il peut couper le son. Un minuteur ne sonne que si cette appli est à l\'écran.')
      ]),
      sectionCouleur(),
      sectionVersion()
    ];
  }

  var VUES = {
    jour: vueJour, recettes: vueRecettes, recette: vueRecette,
    edition: vueEdition, courses: vueCourses, reglages: vueReglages
  };

  /* ---------- Mises à jour ---------- */

  var dernierToucher = 0;
  document.addEventListener('touchstart', function () { dernierToucher = Date.now(); }, true);

  // Ne jamais interrompre quelqu'un : ni minuteur, ni saisie, ni recette ouverte, ni geste récent.
  function occupe() {
    var a = document.activeElement;
    return donnees.minuteurs.length > 0 || ecran.nom === 'edition' || ecran.nom === 'recette' ||
      (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) || Date.now() - dernierToucher < 20000;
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
        if (demandee) { dire('Tu as déjà la dernière version.'); }
        return;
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
      return Promise.all(['./', 'index.html', 'style.css', 'recettes.js', 'app.js'].map(function (f) {
        return fetch(f, { cache: 'reload' });
      })).then(function () { location.reload(); });
    }).catch(function () {
      if (demandee) { dire('Recherche impossible. Vérifie la connexion Wi-Fi, puis réessaie.'); }
    });
  }

  function sectionVersion() {
    return h('section', {}, [
      h('h2', {}, 'Mise à jour'),
      h('p', {}, 'Version ' + VERSION),
      h('p', { classe: 'aide' }, 'Les mises à jour arrivent toutes seules quand l\'iPad est connecté au Wi-Fi.'),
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
  chercherMiseAJour();
  setInterval(battre, 250);
  setInterval(chercherMeteo, 20 * MINUTE);
  setInterval(function () { chercherMiseAJour(); }, 2 * MINUTE);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { battre(); chercherMeteo(); chercherMiseAJour(); }
  });
  window.addEventListener('online', chercherMeteo);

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
