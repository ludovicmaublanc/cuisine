# Cuisine

Tableau de bord de cuisine pour un iPad Air de 2013 (iOS 12.5.8, Safari 12) : heure, météo, minuteurs, agenda, choses à faire, courses et recettes.

- Pages statiques, sans construction ni dépendance. À servir en HTTPS pour le fonctionnement hors ligne.
- JavaScript en ES5. Avant d'utiliser une API ou une propriété CSS, vérifier qu'elle existe dans Safari iOS 12 (pas de `gap` en flexbox, ni `?.`, ni Wake Lock).
- Les données restent dans le `localStorage` de l'iPad, sous la clé `cuisine-v1`.
- À chaque mise à jour, changer `VERSION` dans `sw.js`, sinon l'iPad garde l'ancienne version.
- Météo : Open-Meteo, sans clé. Police : Barlow (licence dans `fonts/`).
