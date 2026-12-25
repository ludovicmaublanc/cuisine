/* Estime les calories d'une recette en lisant ses ingrédients.
   Valeurs : Anses, table de composition nutritionnelle des aliments Ciqual 2025 (Licence Ouverte), en kcal pour 100 g.
   Les poids usuels (un œuf, une gousse, une tranche) et les densités sont des moyennes choisies pour l'appli. */
var CALORIES = (function () {
  'use strict';

  // [mots cherchés, kcal pour 100 g, code Ciqual, densité, poids d'une pièce, poids d'une tranche, 1 si c'est la base d'un plat]
  // Sans quantité, une base de plat (viande, riz, pâtes…) empêche toute estimation.
  // La première ligne qui convient gagne : les cas particuliers passent avant les cas généraux.
  // Code 0 : pas d'équivalent dans Ciqual, valeur prise sur un aliment proche ou négligeable.
  var TABLE = [
    // Sans apport, ou presque
    [/^(?:eau (?!de vie)|eau$|glacons?|sel\b|gros sel|fleurs? de sel|bicarbonate|stevia|edulcorant|the\b|gomme de guar|psyllium|feuilles? de papier azyme|papier azyme|feuilles? de laurier|laurier|bitter|angostura|feves?$|colorant|togarashi)/, 0, 18066, 1, 1],
    [/^(?:aromes?|extraits?|vanille liquide|vanille)\b/, 57.7, 11098, 1, 2],
    [/^sorbet/, 122, 39524, .7, 60],
    [/^glace\b/, 191, 39515, .6, 60],
    [/oignon.*(?:poudre|lyophilise|seche)/, 355, 20180, .45],
    [/^ail.*(?:poudre|semoule|seche)/, 346, 11023, .55],
    [/^expresso|^cafe (?:serre|froid)|^cafe$/, 6.54, 18071, 1, 40],
    [/^cafe soluble/, 291, 18005, .25],
    [/^dashi en poudre|^bouillon.*(?:cube|poudre)/, 193, 11174, .6, 10],
    [/^(?:bouillon|dashi|fond de )/, 7.19, 25947, 1],

    // Produits composés dont le nom contient celui d'un autre aliment
    [/lait en poudre/, 508, 19021, .5],
    [/lait concentre/, 327, 19027, 1.3],
    [/lait de coco|creme de coco/, 199, 18041, 1],
    [/lait vegetal|boisson (?:d|a)|lait d.avoine/, 35.8, 18111, 1],
    [/beurre de cacahuete/, 643, 15202, 1.05],
    [/(?:pate|puree|creme|beurre) de pistaches?/, 631, 15044, 1.05],
    [/(?:puree|pate|beurre) de sesame|tahin/, 631, 15203, 1],
    [/pate a tartiner/, 549, 31032, 1.2],
    [/praline/, 549, 31032, 1.2],
    [/pate a pizza/, 240, 37001, 1, 260],
    [/pate feuilletee/, 370, 23424, 1, 230],
    [/pate brisee/, 390, 23414, 1, 230],
    [/pate sablee/, 383, 23444, 1, 230],
    [/pate a croissants/, 370, 23424, 1, 240],
    [/pate de curry|pate de piment|gochujang/, 171, 0, 1.1],
    [/pates? kadaif|pates? filo|cheveux d.ange/, 289, 23445, 1, 20],
    [/pudding|preparation pour/, 365, 9510, .6],
    [/pate(?:s)? (?:fraiche|seche)|^pates\b|spaghetti|linguine|tagliatelle|macaroni|penne|nouilles/, 364, 9810, 1, 0, 0, 1],
    [/huile/, 899, 17001, .92],
    [/beurre.*(?:demi.sel|sale)/, 725, 16402, .95],
    [/beurre|margarine/, 753, 16400, .95, 10],
    [/sauce soja|tamari/, 39.9, 11104, 1.15],
    [/sauce huitre/, 50.7, 11223, 1.15],
    [/sauce (?:a la )?tomate|passata|coulis de tomate|puree de tomate|pulpe de tomate/, 45.5, 20260, 1],
    [/concentre de tomate/, 99.5, 20268, 1.1],
    [/sauce barbecue/, 136, 11100, 1.1],
    [/sauce aigre/, 153, 11163, 1.1],
    [/sauce au chocolat/, 308, 11300, 1.2],
    [/sauce a la truffe/, 98.8, 11160, 1],
    [/chili crisp/, 899, 17001, .6],
    [/pesto/, 370, 11179, 1],
    [/ketchup/, 108, 11008, 1.1],
    [/mayonnaise/, 692, 11054, .95],
    [/graines? de moutarde/, 151, 11013, .7],
    [/moutarde/, 151, 11013, 1.05],
    [/melasse/, 300, 31067, 1.35],
    [/vinaigre balsamique/, 91.7, 11091, 1.1],
    [/vinaigre/, 22.5, 11018, 1],
    [/vinaigrette/, 475, 11110, .95],
    [/mirin/, 171, 0, 1.1],
    [/houmous/, 258, 25621, 1],
    [/miso/, 188, 20916, 1.1],

    // Boissons
    [/cr(?:e|è)me de cacao|creme de cassis/, 245, 1021, 1.05],
    [/liqueur|triple sec|cointreau|curacao|midori|kahlua|baileys|amaretto|limoncello|passoa|marasquin|aperol|campari/, 225, 1003, 1.05],
    [/absinthe|pastis/, 274, 1000, .94],
    [/rhum/, 234, 1004, .94],
    [/\bgin\b/, 265, 1002, .94],
    [/vodka/, 250, 1008, .94],
    [/whisk|bourbon|\brye\b/, 252, 1005, .94],
    [/tequila|pisco|cognac|mezcal/, 233, 1001, .94],
    [/^sake/, 113, 1026, 1],
    [/champagne|prosecco/, 76.1, 5207, 1],
    [/vin blanc|vin rouge/, 55.3, 5215, 1],
    [/ginger beer|limonade/, 33, 18010, 1],
    [/\bcola\b/, 40.1, 18018, 1],
    [/cidre/, 36.5, 5003, 1],
    [/sirop d.erable/, 269, 31034, 1.32],
    [/^sirop|grenadine/, 252, 18017, 1.25],
    [/jus d.ananas/, 52.9, 2073, 1],
    [/jus d.orange/, 45.4, 2070, 1],
    [/jus (?:de |d.)?(?:citrons? verts?|lime)/, 25.7, 2031, 1],
    [/jus de citron/, 28.6, 2007, 1],
    [/jus de grenade/, 54, 2017, 1],
    [/jus de (?:canneberge|cranberry)/, 49.8, 2381, 1],
    [/jus de pamplemousse/, 43.7, 2025, 1],
    [/jus de pomme/, 48.9, 2074, 1],
    [/jus de pasteque/, 35.4, 13036, 1],
    [/^jus/, 46.8, 2004, 1],

    // Sucre, farines, pâtisserie
    [/sucre vanille/, 397, 31044, .85, 7.5],
    [/sucre glace/, 399, 31016, .55],
    [/sucre (?:roux|complet|de canne)|cassonade|vergeoise/, 393, 31017, .85],
    [/sucre|perles de sucre|glucose/, 399, 31016, .85, 5],
    [/miel/, 331, 31008, 1.4],
    [/amandes? (?:en )?poudre|poudre d.amandes?/, 631, 15041, .45],
    [/farine de riz/, 357, 9520, .55],
    [/farine/, 350, 9436, .55],
    [/mai?i?zena|amidon|fecule|tapioca/, 365, 9510, .6],
    [/levure chimique|poudre a lever/, 108, 11046, .8, 11],
    [/levure.*fraiche/, 115, 11010, 1, 42],
    [/levure/, 341, 11045, .65, 8],
    [/gelatine/, 348, 11007, .7, 2],
    [/pectine/, 278, 31047, .7],
    [/semoule/, 350, 9610, .75, 0, 0, 1],
    [/cacao/, 387, 18100, .45],
    [/chocolat blanc/, 563, 31010, .65, 5],
    [/lait au chocolat/, 64.6, 19023, 1.03],
    [/chocolat au lait/, 550, 31004, .65, 5],
    [/oeufs en chocolat/, 550, 31004, .65, 10],
    [/chocolat/, 546, 31085, .65, 5],
    [/biscuits? a la cuill|boudoir/, 366, 24430, .3, 8],
    [/cookie/, 493, 24684, .5, 25],
    [/speculoos/, 476, 24009, .5, 8],
    [/^biscuit|en biscuit/, 452, 24034, .5, 10],
    [/pavlova|meringue/, 396, 24520, .2, 15],
    [/corn ?flakes/, 372, 32014, .12],
    [/avoine/, 369, 32140, .4],
    [/whey|proteine/, 361, 19054, .45, 30],
    [/matcha/, 0, 0, .4],

    // Œufs, laitages, fromages
    [/jaunes?\b.*oeuf/, 307, 22002, 1, 18],
    [/blancs?\b.*oeuf|aquafaba/, 48.1, 22001, 1, 35],
    [/oeuf/, 134, 22010, 1, 50],
    [/fromage blanc.*0 ?%/, 48.4, 19644, 1.05],
    [/fromage blanc/, 75.7, 19646, 1.05],
    [/skyr/, 74.5, 19724, 1.05, 140],
    [/yaourt/, 103, 19860, 1.05, 125],
    [/mascarpone/, 369, 19584, 1],
    [/labneh/, 133, 0, 1],
    [/ricotta/, 145, 0, 1],
    [/chantilly/, 305, 19420, .4],
    [/creme(?!.*glacee).*(?:12|15|18) ?%|creme legere/, 173, 19436, 1],
    [/^creme(?! glacee)/, 293, 19417, 1],
    [/lait.*demi/, 46.4, 19042, 1.03],
    [/lait.*ecreme/, 32.7, 19051, 1.03],
    [/^laits?\b|liquide, eau ou lait/, 64.6, 19023, 1.03],
    [/vache qui rit|kiri/, 238, 12303, 1, 17],
    [/cream cheese|fromage frais|philadelphia/, 225, 12068, 1],
    [/parmesan|pecorino/, 411, 12120, .4],
    [/mozzarella/, 227, 19590, .45, 125, 20],
    [/emmental|gruyere/, 373, 12115, .4, 30, 25],
    [/comte|abondance/, 413, 12110, .4, 30, 25],
    [/cheddar/, 399, 12726, .4, 30, 20],
    [/gouda/, 369, 12736, .4, 30, 25],
    [/feta/, 284, 12066, .6, 200],
    [/raclette/, 342, 12749, .4, 30, 30],
    [/fromage.*(?:tranche|toast)|tranches? de fromage/, 246, 12300, .5, 20, 20],
    [/fromage/, 373, 12115, .4, 10, 20],

    // Viandes, poissons, œufs de substitution
    [/chapelure|panko/, 365, 7500, .35],
    [/chair a saucisse/, 323, 30050, 1, 0, 0, 1],
    [/saucisses? a hot/, 279, 30134, 1, 40, 0, 1],
    [/saucisse|merguez/, 286, 30780, 1, 100, 0, 1],
    [/chorizo|sucuk/, 425, 30315, 1, 0, 5],
    [/coppa/, 284, 28850, 1, 0, 12],
    [/guanciale|pancetta/, 349, 28858, 1, 0, 12],
    [/lardon/, 269, 28501, 1],
    [/bacon/, 303, 28502, 1, 0, 15],
    [/jambon de (?:dinde|poulet)/, 99.3, 28964, 1, 0, 40],
    [/jambon (?:cru|sec|serrano|de parme)/, 239, 28800, 1, 0, 20],
    [/jambon/, 113, 28900, 1, 0, 40],
    [/hauts? de cuisse/, 116, 36019, 1, 120, 0, 1],
    [/cuisses? de poulet/, 192, 36002, 1, 200, 0, 1],
    [/poulet/, 110, 36017, 1, 150, 40, 1],
    [/dinde/, 108, 36304, 1, 130, 40, 1],
    [/\bveau\b/, 114, 6521, 1, 130, 0, 1],
    [/echine/, 238, 28302, 1, 0, 150, 1],
    [/porc/, 164, 28100, 1, 180, 150, 1],
    [/(?:steak|viande|boeuf).*5 ?%/, 130, 6250, 1, 100, 0, 1],
    [/steak|viande hachee|boeuf/, 215, 6254, 1, 125, 0, 1],
    [/thon/, 127, 26181, 1, 0, 0, 1],
    [/crevette/, 99, 10021, 1, 12, 0, 1],
    [/saumon/, 193, 26036, 1, 130, 0, 1],
    [/tofu|aburaage/, 147, 20904, 1, 40, 0, 1],
    [/gyoza/, 172, 25110, 1, 20, 0, 1],

    // Pains, céréales, légumes secs
    [/pain de mie/, 279, 7200, 1, 35, 30],
    [/pitas?\b/, 249, 7180, 1, 80, 0, 1],
    [/tortilla|wrap/, 320, 7815, 1, 60, 0, 1],
    [/brick/, 283, 51550, 1, 17],
    [/croissant/, 417, 7603, 1, 55, 0, 1],
    [/ciabatta|panini/, 254, 7170, 1, 100, 0, 1],
    [/^pains?\b/, 279, 7200, 1, 60, 30, 1],
    [/riz.*cuit/, 148, 9125, .8, 0, 0, 1],
    [/\briz\b/, 350, 9100, .85, 0, 0, 1],
    [/udon/, 140, 0, 1, 0, 0, 1],
    [/gnocchi/, 176, 26264, 1, 0, 0, 1],
    [/quinoa/, 358, 9340, .8, 0, 0, 1],
    [/lentille/, 328, 20535, .85, 0, 0, 1],
    [/pois chiches?/, 122, 20532, .7, 0, 0, 1],
    [/haricots? rouges?/, 108, 20524, .7],
    [/haricots? blancs?/, 85.5, 20511, .7],
    [/petits pois/, 80.7, 20326, .7],

    // Fruits secs et graines
    [/noix de coco|coco rapee/, 692, 15007, .35],
    [/noix de cajou/, 618, 15054, .55],
    [/noix de pecan/, 727, 15026, .45],
    [/noix de muscade|muscade/, 506, 11048, .5, 1],
    [/pistache/, 631, 15044, .5],
    [/noisette/, 632, 15004, .5],
    [/amande/, 631, 15041, .55],
    [/cacahuete/, 623, 15001, .55],
    [/cerneaux|^noix\b/, 709, 15005, .45, 5],
    [/sesame/, 606, 15010, .55],
    [/\bpignon/, 712, 15025, .55],
    [/fruits secs/, 632, 15066, .55],
    [/dattes?/, 287, 13011, .6, 10],
    [/raisins? secs?/, 322, 13046, .6],
    [/framboises sechees|canneberges sechees/, 332, 13178, .4],
    [/oignons? (?:frits?)/, 484, 0, .3],

    // Épices et herbes
    [/gingembre frais|morceau de gingembre|curcuma frais/, 33.3, 11074, 1, 10],
    [/paprika|cumin|curry|curcuma|gingembre|cannelle|poivres?\b|origan|thym|garam|zaatar|sumac|epices?\b|herbes|piment (?:doux|d.espelette|en)|coriandre (?:moulue|en poudre)|graines? de coriandre|romarin/, 327, 11081, .45, 1],
    [/persil|coriandre|menthe|ciboulette|basilic|aneth|sauge|aromates/, 51.2, 11080, .15, 5],
    [/kombu|fleur d.oranger/, 0, 0, 1],

    // Légumes
    [/patates? douces?/, 81.2, 4101, .7, 250, 0, 1],
    [/pommes? de terre/, 80, 4008, .7, 150, 0, 1],
    [/avocat/, 203, 13004, .9, 150],
    [/echalote/, 61.7, 20097, .6, 25],
    [/cebette|oignons? (?:verts?|nouveaux?)|jeunes oignons/, 39, 20034, .4, 20],
    [/oignon/, 39, 20034, .6, 100],
    [/\bail\b/, 109, 11000, .9, 5],
    [/tomates? (?:sechees?)/, 250, 0, .5, 5],
    [/tomates? cerises?/, 31.8, 20172, .6, 12],
    [/tomate/, 20, 0, .8, 120],
    [/chou.fleur/, 24.9, 20016, .5, 700],
    [/chou rouge/, 26.4, 20014, .35, 900],
    [/chou/, 35.2, 20116, .35, 900],
    [/carotte/, 30.2, 20009, .5, 100],
    [/courgette/, 16.7, 20020, .6, 200],
    [/poivron/, 22.6, 20041, .6, 150, 20],
    [/concombre/, 16.8, 20019, .6, 350],
    [/potimarron/, 22.1, 20132, .6, 1000],
    [/champignon/, 21, 20056, .4, 20],
    [/epinard/, 33.3, 20059, .12],
    [/celeri/, 15.4, 20023, .5, 60],
    [/betterave/, 40.2, 20091, .6, 150],
    [/piment/, 37.4, 20151, .6, 15],
    [/rhubarbe/, 18.1, 13047, .5, 80],
    [/poireau/, 30.4, 20039, .5, 150],
    [/salade/, 13.5, 25604, .1],
    [/olive/, 182, 13186, .6, 4],

    // Fruits
    [/citrons? verts?/, 39.3, 13067, 1, 60, 6],
    [/(?:zestes?|ecorces?) /, 0, 0, .4],
    [/citron/, 24.3, 13009, 1, 90, 8],
    [/orange/, 42, 13034, 1, 160, 12],
    [/mandarine|clementine/, 45.5, 13024, 1, 70, 8],
    [/fraise/, 35.1, 13014, .6, 15],
    [/framboise/, 47.9, 13015, .55, 4],
    [/^mures?\b/, 46, 13029, .6, 5],
    [/myrtille/, 57.7, 13028, .6, 2],
    [/canneberge/, 49.8, 0, .45, 1],
    [/grenade/, 81, 13018, .65, 200],
    [/pomme/, 54, 13039, .5, 150, 15],
    [/poire/, 56.6, 13037, .6, 150, 15],
    [/peche/, 37.9, 13043, .6, 130, 15],
    [/ananas/, 51.6, 13002, .65, 900, 80],
    [/banane/, 87.6, 13005, .9, 110],
    [/pasteque/, 35.4, 13036, .65, 0, 0, 1],
    [/fruits? de la passion/, 61.7, 2024, 1, 20],
    [/fruits? (?:de saison|frais)/, 50, 0, .6],
    [/fleurs? comestibles?/, 0, 0]
  ];

  // Ce qui sert à compter : poids en grammes, ou « ml » quand la densité de l'aliment compte.
  var CONTENANTS = [
    [/^pincees?/, { g: .5 }], [/^gouttes?/, { g: .05 }], [/^traits?/, { ml: 3 }], [/^filets? (?:genereux )?(?=d.huile|de (?:miel|vinaigre|jus|sirop))/, { ml: 10 }],
    [/^noix (?=de beurre)/, { g: 10 }], [/^gousses? (?=de vanille)/, { g: 0 }], [/^gousses?/, { g: 5 }], [/^tetes? (?=d.ail)/, { g: 50 }],
    [/^(?:grosses? |petites? )?c\. a cafe/, { ml: 5 }], [/^(?:grosses? |petites? )?(?:c\.(?: a soupe)?|cuilleres?(?: a soupe)?) /, { ml: 15 }],
    [/^tasses?/, { ml: 240 }], [/^verres?/, { ml: 200 }], [/^poignees?/, { g: 30 }], [/^boules? (?=de (?:glace|sorbet))/, { g: 60 }], [/^boules?/, { piece: 1 }],
    [/^(?:feuilles? (?=de (?:laurier|papier|sauge|menthe|basilic)))/, { g: 0 }], [/^feuilles?/, { piece: 1 }], [/^sachets?/, { piece: 1 }], [/^cubes?/, { g: 10 }],
    [/^tranches?|^rondelles?/, { tranche: 1 }], [/^quartiers?/, { g: 15 }], [/^barquettes?/, { g: 250 }], [/^boites?/, { g: 265 }], [/^portions? (?=d.udon)/, { g: 200 }],
    [/^(?:portions?|doses?)/, { piece: 1 }], [/^morceaux? (?=de (?:gingembre|curcuma))/, { g: 10 }], [/^morceaux?/, { g: 20 }], [/^batons?/, { g: 0 }], [/^branches? (?=de celeri)/, { piece: 1 }], [/^(?:branches?|brins?|tiges?)/, { g: 1 }],
    [/^(?:bottes?|bouquets?)/, { g: 60 }], [/^pots? /, { piece: 1 }], [/^briques?/, { g: 200 }]
  ];

  // Ajouts dont l'oubli change peu le total : décor, cuisson, service.
  var ACCESSOIRE = /decor|nappage|finition|dorure|cuisson|faconnage|pour (?:le|la|les|servir)|servir|bord du verre|un peu|quelques|facultati|friture|spray|gouttes|au choix/;

  function simplifier(t) {
    return t.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, '\'').replace(/\s+/g, ' ').trim();
  }

  function sansArticle(t) { return t.replace(/^(?:de |d'|du |des |la |l')+/, '').trim(); }

  function chercher(nom) {
    // « miel ou glucose » : le premier aliment reconnu suffit pour une estimation.
    var morceaux = [nom.split(/ ou |, /)[0], nom];
    for (var m = 0; m < 2; m++) {
      for (var i = 0; i < TABLE.length; i++) { if (TABLE[i][0].test(morceaux[m])) { return TABLE[i]; } }
    }
    return null;
  }

  // Calories d'un morceau de ligne : { kcal } si compté, sinon { manque, base, accessoire }.
  function compter(morceau, entiere) {
    var texte = simplifier(morceau);
    var accessoire = ACCESSOIRE.test(simplifier(entiere));
    texte = texte.replace(/^(?:un peu d(?:e |')|quelques (?:gouttes d(?:e |')|feuilles de )?)/, '');
    var r = INGREDIENTS.analyser(morceau);
    var nom = sansArticle(r ? simplifier(r.nom) : texte);
    var contenant = null;
    if (r && !r.famille) {
      nom = nom.replace(/^(?:petit|gros|bon|belle|beau|grand|bonne|petite|grosse|grande)(?:s|es)? /, '');
      for (var i = 0; i < CONTENANTS.length && !contenant; i++) {
        if (CONTENANTS[i][0].test(nom)) { contenant = CONTENANTS[i][1]; nom = sansArticle(nom.replace(CONTENANTS[i][0], '').trim()); }
      }
    }
    var a = chercher(nom);
    if (a && a[1] === 0) { return { kcal: 0 }; }
    if (!r || !a) {
      // Sans quantité, une épice, une herbe ou un légume léger ne change presque rien.
      if (a && !a[6] && (a[1] < 65 || a[2] === 11000 || a[2] === 11081 || a[2] === 11023 || a[2] === 20180 || a[2] === 11048)) { return { kcal: 0 }; }
      return { manque: morceau.replace(/\s*\([^()]*\)\s*$/, '').trim(), base: !!(a && a[6]) && !accessoire, accessoire: accessoire };
    }
    var n = (r.min + r.max) / 2, grammes, densite = a[3] || 1;
    if (r.famille === 'g') { grammes = n * r.taille; }
    else if (r.famille === 'ml') { grammes = n * r.taille * densite; }
    else if (r.famille === 'soupe') { grammes = n * 15 * densite; }
    else if (r.famille === 'cafe') { grammes = n * 5 * densite; }
    else if (contenant && contenant.g !== undefined) { grammes = n * contenant.g; }
    else if (contenant && contenant.ml) { grammes = n * contenant.ml * densite; }
    else {
      var poids = contenant && contenant.tranche ? a[5] || a[4] : a[4];
      if (!poids) { return { manque: morceau, base: !!a[6], accessoire: accessoire }; }
      grammes = n * poids;
    }
    return { kcal: grammes * a[1] / 100, aliment: a, grammes: grammes };
  }

  function compterLigne(ligne) {
    var simple = simplifier(ligne);
    // Bain, saumure ou huile de friture : presque rien n'est mangé.
    if (/friture/.test(simple)) { return [{ manque: ligne.replace(/\s*\([^()]*\)\s*$/, ''), accessoire: true }]; }
    if (/ de chaque/.test(simple)) { return [{ kcal: 0 }]; }
    // Poids donné entre parenthèses pour ce qui se compte : « 2 filets de poulet (environ 250 g) ».
    var pese = /^\s*[\d½¼]\S*(?: à \d+)? (?!(?:g|kg|ml|cl|dl|l|c\.)(?:\s|$))(.+?)\s*\((?:environ )?(\d+) g\)\s*$/.exec(ligne);
    if (pese) { return [compter(pese[2] + ' g de ' + pese[1], ligne)]; }
    var corps = ligne.replace(/\s*\([^()]*\)/g, '');
    corps = corps.replace(/ (?:bombée|rase)s?(?= )/, '').replace(/ (?:non sucrés?|sans sucres?(?: ajoutés?)?)(?![a-zà-ÿ])/, '').replace(/ et (?:un peu|des) .*$/, '').replace(/^(\D*), (?:mix|hach|fondu|truff|1,5 fois).*$/, '$1');
    corps = corps.replace(/, (?:un morceau|pour|dilu)\S* .*$/, '');
    // « 30 g d'eau et 30 g de sucre » se compte en deux ; « Sel, poivre et persil » aussi.
    var parts = /^\s*[\d½¼¾⅓⅔]/.test(corps) ? corps.split(/ et (?=[\d½¼¾⅓⅔])/) : corps.split(/, | et /);
    return parts.map(function (p) { return compter(p, ligne); });
  }

  // { parPortion, partiel, oublis }
  // parPortion est null quand il manque trop d'éléments ; partiel dit qu'un ingrédient qui compte manque au total.
  function estimer(ingredients, portions) {
    var total = 0, comptes = 0, manques = 0, base = [], oublis = [];
    function noter(liste, nom) { if (liste.indexOf(nom) < 0) { liste.push(nom); } }
    ingredients.forEach(function (ligne) {
      var oublie = false;
      compterLigne(ligne).forEach(function (c) {
        if (c.manque === undefined) {
          total += c.kcal;
          if (c.kcal > 0) { comptes++; }
        } else if (c.base) { noter(base, c.manque); }
        else {
          noter(oublis, c.manque);
          oublie = oublie || !c.accessoire;
        }
      });
      if (oublie) { manques++; }
    });
    var fiable = comptes > 0 && !base.length && manques <= comptes / 3;
    return {
      parPortion: fiable ? Math.max(10, Math.round(total / (portions || 1) / 10) * 10) : null,
      partiel: manques > 0, oublis: base.concat(oublis)
    };
  }

  return { estimer: estimer, compterLigne: compterLigne, table: TABLE };
})();
