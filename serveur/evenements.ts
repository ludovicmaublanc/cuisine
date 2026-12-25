// Lit le texte envoyé par le raccourci iPhone « Agenda Cuisine » : toutes les dates de début, une par ligne,
// puis tous les titres, dans le même ordre. Aucune heure n'est convertie : l'iPhone et l'iPad sont au même endroit.
export type Evenement = { jour: string; heure: string | null; texte: string };

const MOIS = ['janv', 'fevr', 'mars', 'avr', 'mai', 'juin', 'juil', 'aout', 'sept', 'oct', 'nov', 'dec'];
const MAX = 200;

function deux(n: number) { return String(n).padStart(2, '0'); }

// « 25 déc. 2026 à 14:00 », « vendredi 25 décembre 2026 14:00 », « 25/12/2026 14:00 » ou « 2026-12-25T14:00:00+01:00 ».
export function lireDate(ligne: string): { jour: string; heure: string | null } | null {
  const t = ligne.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  let a = 0, m = 0, j = 0, reste = '';
  let r = /^(\d{4})-(\d\d)-(\d\d)(?:t| |$)(.*)$/.exec(t);
  if (r) { a = +r[1]; m = +r[2]; j = +r[3]; reste = r[4]; }
  else if ((r = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\b(.*)$/.exec(t))) { j = +r[1]; m = +r[2]; a = +r[3]; reste = r[4]; }
  else if ((r = /^(?:[a-z]+\.? )?(\d{1,2})(?:er)? ([a-z]+)\.? (\d{4})\b(.*)$/.exec(t))) {
    const mot = r[2];
    j = +r[1]; m = MOIS.findIndex((x) => mot.startsWith(x)) + 1; a = +r[3]; reste = r[4];
  }
  const d = new Date(Date.UTC(a, m - 1, j));
  if (!m || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j) return null;
  const jour = a + '-' + deux(m) + '-' + deux(j);
  if (!reste.trim()) return { jour, heure: null };
  const h = /^(?:, ?)?(?:a )?(\d{1,2})[:h](\d\d)(?::\d\d)?(?:\.\d+)?(?:z|[+-]\d\d:?\d\d)?$/.exec(reste.trim());
  if (!h || +h[1] > 23 || +h[2] > 59) return null;
  const heure = deux(+h[1]) + ':' + h[2];
  // Un événement « toute la journée » commence à minuit.
  return { jour, heure: heure === '00:00' ? null : heure };
}

export function lireEvenements(texte: string): { evenements: Evenement[] } | { erreur: string } {
  const lignes = texte.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split('\n');
  while (lignes.length && !lignes[lignes.length - 1].trim()) lignes.pop();
  while (lignes.length && !lignes[0].trim()) lignes.shift();
  if (!lignes.length) return { evenements: [] };
  const dates = [];
  for (const l of lignes) {
    const d = lireDate(l);
    if (!d) break;
    dates.push(d);
  }
  if (!dates.length) return { erreur: 'Date non comprise : « ' + lignes[0].slice(0, 60) + ' ».' };
  let titres = lignes.slice(dates.length);
  // Une ligne vide peut séparer les dates des titres.
  if (titres.length === dates.length + 1 && !titres[0].trim()) titres = titres.slice(1);
  if (titres.length !== dates.length) {
    return { erreur: dates.length + ' dates mais ' + titres.length + ' titres : ligne non comprise « ' + (titres[0] || '').slice(0, 60) + ' ».' };
  }
  return {
    evenements: dates.slice(0, MAX).map((d, i) => ({ ...d, texte: titres[i].trim().slice(0, 200) || 'Sans titre' })),
  };
}
