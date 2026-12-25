/* Chiffre une liste de recettes pour l'iPad. Usage : CODE=… node outils/publier-recettes.js liste.json
   Chaque recette : { id, titre, portions, ingredients: [], etapes: [], categories: [], source, auteur, avant: anciennes catégories si reclassée (facultatif) }. */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const code = (process.env.CODE || '').toLowerCase().replace(/[^a-z0-9]/g, '');
if (code.length < 12) { throw new Error('CODE absent ou trop court'); }

const liste = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const ids = new Set();
liste.forEach((r) => {
  const complete = r.id && r.titre && r.portions >= 1 && Array.isArray(r.ingredients) && Array.isArray(r.etapes);
  if (!complete || ids.has(r.id)) { throw new Error('Recette incomplète ou en double : ' + (r.titre || r.id)); }
  ids.add(r.id);
});

const sel = crypto.randomBytes(16);
const iv = crypto.randomBytes(12);
const cle = crypto.pbkdf2Sync(code, sel, 100000, 32, 'sha256');
const c = crypto.createCipheriv('aes-256-gcm', cle, iv);
const donnees = Buffer.concat([c.update(JSON.stringify(liste), 'utf8'), c.final(), c.getAuthTag()]);
fs.writeFileSync(path.join(__dirname, '..', 'recettes-partagees.json'), JSON.stringify({
  sel: sel.toString('base64'), iv: iv.toString('base64'), donnees: donnees.toString('base64')
}) + '\n');
console.log(liste.length + ' recettes chiffrées');
