/* Choisit les catégories d'une recette d'après son titre, ses ingrédients et ses étapes.
   Les noms doivent être ceux de CATEGORIES dans app.js. Dans le doute, rend une liste vide. */
var CLASSEMENT = (function () {
  'use strict';

  var ALCOOL = /\b(gin|vodka|rhum|tequila|mezcal|bourbon|whisky|whiskey|cognac|triple sec|cointreau|aperol|campari|vermouth|amaretto|limoncello|prosecco|champagne|kahlua|baileys|curacao|soho|cachaca|absinthe|liqueur|rye)\b/;
  var BAR = /\b(cocktail|mocktail|shaker|glacons?|verre a|angostura|bitters?)\b/;
  var CUISSON = /\b(farine|four|poele|casserole|cuire|enfourn\w*|beurre|mascarpone)\b/;
  var JUS = /\b(jus de fruits|jus vert|smoothie|jus detox|extracteur|centrifugeuse)\b|^jus\b/;
  var GLACE = /\b(glaces?|sorbets?|creami|gelato|esquimaux?)\b/;
  var AIRFRYER = /\b(air ?-?fryer|friteuse a air)\b/;

  var DESSERT = /\b(gateaux?|cakes?|cheesecake|flans?|tiramisu|cookies?|brownies?|blondies?|mousse|creme (patissiere|brulee|caramel|dessert)|ganache|nougats?|torrone|eclairs?|choux|financiers?|madeleines?|crepes?|gaufres?|pancakes?|pavlova|meringues?|biscuits?|sables?|macarons?|bavarois|charlotte|clafoutis|flognarde|crumble|fondant|moelleux au|marbre|millefeuille|tartelettes?|pastel|pasteis|baklava|galettes? des rois|frangipane|beignets?|churros|donuts?|muffins?|panna cotta|riz au lait|confiture|pate a tartiner|pate sucree|pralin\w*|chocolat|caramel|buche|entremets?|rochers?|truffes au|babka|brioches?|cinnamon|roules? (a la|au) cannelle|croissants?|pains? au chocolat|dessert|viennoiseries?)\b/;
  var PAIN = /\b(pains?|baguettes?|ciabatta|focaccia|naans?|pitas?|buns?|bagels?|bretzels?|shokupan|brioches?|babka|fougasse|pate a pain|pate magique|croissants?|pate feuilletee|muffins anglais|tortillas maison)\b/;
  var APERO = /\b(apero|aperitif|bouchees?|bretzels?|tapas|tartinades?|houmous|dips?|cakes? sales?|gougeres?|feuilletes|nuggets|pizzettes?|mini|pop-?corn|amuse|samoussas?|accras|cromesquis|toasts?|blinis?|guacamole|tapenade|rillettes)\b/;
  var ACCOMPAGNEMENT = /\b(salades?|frites?|puree|riz pilaf|pommes? de terre|potatoes|patates? douces?|legumes|carottes|courgettes?|haricots verts|pickles|gratin dauphinois|coleslaw|potimarron|butternut|brocolis?|accompagnement|condiment|pommes paille)\b|^sauces?\b/;
  var PLAT = /\b(poulet|boeuf|porc|veau|agneau|canard|dinde|saumon|thon|cabillaud|crevettes?|poisson|steak|burgers?|pizzas?|quiches?|tartes? salee|pates? (a|au|aux|epinards|carbonara|bolognaise|facon)|spaghettis?|tagliatelles?|lasagnes?|gnocchis?|risotto|ramen|udon|nouilles?|gyozas?|katsudon|katsu|curry|chili con|chakchouka|wraps?|sandwichs?|sando|croque|quesadillas?|tacos?|burritos?|fajitas?|calzones?|soupes?|veloute|oeufs?|omelette|carbonara|brochettes?|tofu|tenders|cordon bleu|kebab|boulettes?|bowl|gratins?|cassoulet|tajine|couscous|paella|blanquette|raclette|hot-?dogs?)\b/;

  var SUCRE = /\b(sucre|miel|sirop|vanille|chocolat|pralin\w*|cacao|cannelle|confiture|fruits rouges|fraises?|framboises?|speculoos|pate a tartiner|creme de marrons?|caramel)\b/;
  var SALE = /\b(ail|oignons?|echalotes?|poulet|boeuf|porc|veau|jambon|lardons?|bacon|chorizo|thon|saumon|crevettes?|parmesan|mozzarella|emmental|comte|cheddar|feta|gruyere|fromage rape|poivre|paprika|cumin|curry|moutarde|sauce soja|bouillon|persil|tomates?|courgettes?|poivrons?|champignons?|epinards)\b/;

  function simple(t) {
    return t.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ');
  }

  function combien(lignes, regle) {
    return lignes.filter(function (l) { return regle.test(l); }).length;
  }

  function choisir(r) {
    var titre = simple(r.titre);
    var ingredients = r.ingredients.map(simple);
    var etapes = simple(r.etapes.join(' '));
    var tout = titre + ' ' + ingredients.join(' ') + ' ' + etapes;
    if (/\bcocktail\b/.test(titre) || (combien(ingredients, ALCOOL) && (BAR.test(tout) || !CUISSON.test(tout)) && !/\bfarine\b/.test(tout))) { return ['Cocktails']; }
    if (JUS.test(titre) || /\b(extracteur|centrifugeuse)\b/.test(etapes)) { return ['Jus de fruits']; }
    if (GLACE.test(titre.replace(/sucre glace/g, ''))) { return ['Glaces']; }

    var sale = combien(ingredients, SALE);
    var sucre = combien(ingredients, SUCRE);
    var doux = sucre > 0 && sale === 0 || sucre > sale + 1;
    var trouvees = [];
    if (AIRFRYER.test(tout)) { trouvees.push('Airfryer'); }
    var pain = PAIN.test(titre);
    if (pain) { trouvees.push('Pains'); }
    if (DESSERT.test(titre) && (doux || !sale) && !(pain && !/\b(brioches?|babka|croissants?|chocolat|cacao|pate feuilletee|cannelle)\b/.test(titre))) { trouvees.push('Desserts'); }
    else if (!pain && doux && !PLAT.test(titre) && !ACCOMPAGNEMENT.test(titre)) { trouvees.push('Desserts'); }
    var dessert = trouvees.indexOf('Desserts') >= 0;
    if (!dessert) {
      // « Steak et houmous » : ce qui suit « et » n'est qu'un à-côté.
      if (APERO.test(titre.split(' et ')[0])) { trouvees.push('Apéro'); }
      if (ACCOMPAGNEMENT.test(titre) && !/\b(poulet|boeuf|porc|quiche|lasagnes?|burgers?)\b/.test(titre)) { trouvees.push('Accompagnements'); }
      else if (!pain && (PLAT.test(titre) || (sale && trouvees.indexOf('Apéro') < 0))) { trouvees.push('Plats'); }
    }
    return trouvees;
  }

  return { choisir: choisir };
})();
if (typeof module !== 'undefined') { module.exports = CLASSEMENT; }
