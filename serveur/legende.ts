// Retrouve la légende d'une publication Instagram dans la page publique lue par l'iPhone.

const NOMS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decoder(t: string) {
  return t.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (tout, hex, dec, nom) => {
    if (nom) return NOMS[nom.toLowerCase()] ?? tout;
    const code = parseInt(hex || dec, hex ? 16 : 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : tout;
  });
}

// Valeur d'une balise <meta>, quel que soit l'ordre de ses attributs.
function meta(page: string, nom: string) {
  for (const [balise] of page.matchAll(/<meta\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)) {
    const attributs: Record<string, string> = {};
    for (const a of balise.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attributs[a[1].toLowerCase()] = a[2] ?? a[3];
    if ((attributs.property || attributs.name) === nom && attributs.content) return decoder(attributs.content);
  }
  return '';
}

// Instagram écrit « Untel on Instagram: "légende" » : on garde ce qui est entre les guillemets extérieurs.
function entreGuillemets(t: string) {
  const m = /:\s*["“]([\s\S]*)["”]\.?\s*$/.exec(t);
  return m ? m[1].trim() : '';
}

export function lirePublication(page: string) {
  const textes = [meta(page, 'og:title'), meta(page, 'og:description'), meta(page, 'description')].map(entreGuillemets);
  const legende = textes.reduce((a, b) => (b.length > a.length ? b : a), '');
  const lien = /instagram\.com\/(?:[\w.]+\/)?(?:p|reels?|tv)\/([\w-]{5,40})/.exec(meta(page, 'og:url') || page);
  const auteur = /\(@([\w.]+)\)/.exec(meta(page, 'twitter:title')) || / - ([\w.]+) (?:on|le) [^"“]*:\s*["“]/.exec(meta(page, 'og:description')) ||
    /instagram\.com\/([\w.]+)\/(?:p|reel)\//.exec(meta(page, 'og:url'));
  return { legende, code: lien ? lien[1] : '', auteur: auteur ? auteur[1] : '' };
}
