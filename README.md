# Cuisine

Tableau de bord de cuisine pour un iPad Air de 2013 (iOS 12.5.8, Safari 12) : heure, météo, minuteurs, agenda, choses à faire, courses et recettes.

- Pages statiques, sans construction ni dépendance. À servir en HTTPS pour le fonctionnement hors ligne.
- JavaScript en ES5. Avant d'utiliser une API ou une propriété CSS, vérifier qu'elle existe dans Safari iOS 12 (pas de `gap` en flexbox, ni `?.`, ni Wake Lock).
- Les données restent dans le `localStorage` de l'iPad, sous la clé `cuisine-v1`. Les vidéos ajoutées aux recettes sont dans IndexedDB (`cuisine-videos`).
- À chaque mise à jour, augmenter `VERSION` au début de `app.js` : l'appli ouverte le remarque et se recharge seule, sauf si un minuteur ou une saisie est en cours.
- `maj.html` : page de secours qui oublie une ancienne version restée bloquée dans le navigateur.
- Recettes envoyées à l'iPad : `CODE=… node outils/publier-recettes.js liste.json` chiffre la liste dans `recettes-partagees.json`. L'iPad ajoute celles dont l'`id` est nouveau. Champ facultatif `categories` : une ou plusieurs valeurs de `CATEGORIES` dans `app.js`. Ne jamais mettre le code ni la liste en clair dans ce dépôt public.
- Vidéo envoyée par le téléphone : l'iPad affiche un QR code qui ouvre `envoi.html` ; la vidéo passe chiffrée par un stockage Supabase privé (projet « Cuisine »), puis en est effacée. Fonction : `serveur/videos.ts`, à redéployer à la main après modification ; ne jamais y mettre de clé.
- Réel partagé depuis l'iPhone : un raccourci iOS envoie la page publique du réel à la fonction Supabase `partage` (`serveur/partage.ts` et `serveur/legende.ts`), qui répond par l'adresse où déposer la vidéo. L'iPad demande les réels en attente à la fonction `videos` chaque minute, trie la légende (`trier`) et reçoit la vidéo, non chiffrée dans ce cas. Fonctions à redéployer à la main ; la clé du raccourci ne doit jamais être dans ce dépôt.
- Lire une photo : la lecture du texte se fait sur l'iPad avec Tesseract (`lecture/`, licence Apache 2.0, modèle français compris). Garder `tesseract.js-core` 4.0.4 : les versions suivantes ne tournent pas sur Safari 12. Ces fichiers (5 Mo) ne sont téléchargés qu'à la première photo.
- Catégories : `classement.js` les choisit pour un réel partagé, un texte collé ou une photo, d'après des mots du titre et des ingrédients. Il reste modifiable dans la fiche.
- Réglages : chaque catégorie passe par `categorieReglages` (repliable, état gardé dans `deplies`). Sonneries : tableau `SONNERIES`, notes calculées, moins de 2 s chacune. Villes favorites : `villes`.
- Météo : Open-Meteo, sans clé. Police : Barlow (licence dans `fonts/`).
- Couleurs : les six couleurs prêtes sont dans `style.css` ; `couleurs.js` calcule celles du nuancier et vérifie le contraste. Effets (`data-effet` sur `<html>`) : tout élément posé sur `--email` doit prendre `--sur-email` comme couleur de texte. Pas de `backdrop-filter`, trop lent sur cet iPad.
- Liste de courses vers le téléphone : la liste est écrite dans le QR code, après le `#` de `liste.html`, donc jamais envoyée à un serveur. `coder` (app.js) et `decoder` (liste.html) vont ensemble. La page garde la liste sur le téléphone et marche sans réseau grâce à `sw.js`.
- Courses : `ingredients.js` additionne le même ingrédient venu de plusieurs recettes. Règle : au moindre doute, deux lignes séparées plutôt qu'un total faux. Affichage : « Farine (500 g) [2 recettes] » (`presenter`), sauf les lignes à deux ingrédients, laissées telles quelles. `ligne` garde l’écriture de la recette pour les calculs, `texte` est affiché. Les œufs donnés en grammes sont aussi comptés (`avecOeufs`), à l’affichage seulement.
- Calories : `calories.js` estime les kcal par portion en lisant les ingrédients. Valeurs : Anses, table Ciqual 2025 (Licence Ouverte, source à garder affichée, en bas des Réglages). Poids usuels et densités choisis pour l’appli. Un plat dont la base n’a pas de quantité n’a pas de chiffre ; « Au moins » signale un ingrédient non compté.
