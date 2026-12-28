// Fonction Supabase « videos » : fait passer une vidéo du téléphone à l'iPad.
// Une vidéo envoyée par QR code est chiffrée par le téléphone. Celle d'un réel partagé avec le raccourci iPhone
// (fonction « partage ») ne l'est pas : elle reste dans un stockage privé jusqu'à sa réception.
import { createClient } from 'npm:@supabase/supabase-js@2.50.0';

const ORIGINE = 'https://ludovicmaublanc.github.io';
const MAX_ATTENTE = 15; // envois en attente à la fois : 15 x 50 Mo tiennent dans le stockage gratuit
const ATTENTE_TRADUCTION = 10 * 60 * 1000; // l'iPhone traduit la légende après avoir envoyé la vidéo ; ensuite, elle part telle quelle
const VERSION_MIN = 48; // avant, l'iPad retéléchargeait sans fin une vidéo qu'il n'arrivait pas à enregistrer
const PLACE = /^[A-Za-z0-9_-]{22}$/;

const cle = Deno.env.get('SUPABASE_SECRET_KEYS')
  ? JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!)['default']
  : Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const base = createClient(Deno.env.get('SUPABASE_URL')!, cle, { auth: { persistSession: false } });
const fichiers = base.storage.from('videos');

const ENTETES = {
  'Access-Control-Allow-Origin': ORIGINE,
  'Access-Control-Allow-Methods': 'POST',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json',
};

function reponse(corps: unknown, status = 200) {
  return new Response(JSON.stringify(corps), { status, headers: ENTETES });
}

function verifier<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data;
}

async function empreinte(texte: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte));
  return Array.from(new Uint8Array(h)).map((o) => o.toString(16).padStart(2, '0')).join('');
}

const maintenant = () => new Date().toISOString();

async function autorise(acces: unknown) {
  const connue = verifier(await base.from('acces').select('empreinte').eq('empreinte', await empreinte(String(acces || ''))));
  return !!connue && connue.length > 0;
}

async function nettoyer() {
  const vieux = verifier(await base.from('envois').select('place').lt('expire', maintenant())) as { place: string }[];
  await effacer(vieux.map((v) => v.place));
}

async function effacer(places: string[]) {
  if (!places.length) return;
  verifier(await fichiers.remove(places));
  verifier(await base.from('envois').delete().in('place', places));
}

// Places encore valables parmi celles demandées.
async function valables(places: string[]) {
  const lignes = verifier(await base.from('envois').select('place').in('place', places).gt('expire', maintenant())) as { place: string }[];
  return lignes.map((l) => l.place);
}

// deno-lint-ignore no-explicit-any
const ACTIONS: Record<string, (d: any) => Promise<Response>> = {
  // iPad : préparer un envoi. Demande la clé d'accès.
  async ouvrir(d) {
    if (!(await autorise(d.acces))) return reponse({ erreur: 'acces' }, 403);
    await nettoyer();
    const { count, error } = await base.from('envois').select('place', { count: 'exact', head: true });
    if (error) throw error;
    if ((count || 0) >= MAX_ATTENTE) return reponse({ erreur: 'plein' }, 429);
    const alea = crypto.getRandomValues(new Uint8Array(16));
    const place = btoa(String.fromCharCode(...alea)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    verifier(await base.from('envois').insert({ place }));
    return reponse({ place });
  },

  // Téléphone : obtenir l'adresse où déposer la vidéo.
  async deposer(d) {
    if (!PLACE.test(d.place) || !(await valables([d.place])).length) return reponse({ erreur: 'expire' }, 404);
    const { data, error } = await fichiers.createSignedUploadUrl(d.place);
    if (error) return reponse({ erreur: 'deja' }, 409);
    return reponse({ adresse: data.signedUrl });
  },

  // iPad : savoir quelles vidéos sont arrivées. Sans place, l'appel garde seulement le projet éveillé.
  async etat(d) {
    const places = (Array.isArray(d.places) ? d.places : []).filter((p: unknown) => typeof p === 'string' && PLACE.test(p)).slice(0, MAX_ATTENTE);
    if (places.length && !(Number(d.version) >= VERSION_MIN)) return reponse({ erreur: 'version' }, 503);
    const valides = await valables(places);
    const arrivees: Record<string, string> = {};
    for (const p of valides) {
      const { data } = await fichiers.createSignedUrl(p, 3600);
      if (data) arrivees[p] = data.signedUrl;
    }
    return reponse({ arrivees, expirees: places.filter((p: string) => !valides.includes(p)) });
  },

  // iPad : réels partagés et agenda envoyés par l'iPhone, en attente.
  async partages(d) {
    if (!(await autorise(d.acces))) return reponse({ erreur: 'acces' }, 403);
    await nettoyer();
    const partages = verifier(await base.from('partages').select('id, code, legende, originale, auteur, place').neq('code', '')
      .or('attente.is.null,attente.lt.' + new Date(Date.now() - ATTENTE_TRADUCTION).toISOString()).order('cree').limit(20));
    const agendas = verifier(await base.from('agenda').select('envoi, recu, evenements'));
    return reponse({ partages, agenda: agendas && agendas[0] || null });
  },

  // iPad : ces réels sont enregistrés.
  async partagesRecus(d) {
    if (!(await autorise(d.acces))) return reponse({ erreur: 'acces' }, 403);
    const ids = (Array.isArray(d.ids) ? d.ids : []).filter((i: unknown) => typeof i === 'string' && /^[0-9a-f-]{36}$/.test(i)).slice(0, 20);
    if (ids.length) verifier(await base.from('partages').delete().in('id', ids));
    return reponse({ ok: true });
  },

  // iPad : cet agenda est enregistré. Un envoi plus récent arrivé entre-temps reste en attente.
  async agendaRecu(d) {
    if (!(await autorise(d.acces))) return reponse({ erreur: 'acces' }, 403);
    if (typeof d.envoi !== 'string' || !/^[0-9a-f-]{36}$/.test(d.envoi)) return reponse({ erreur: 'envoi' }, 400);
    verifier(await base.from('agenda').delete().eq('envoi', d.envoi));
    return reponse({ ok: true });
  },

  // iPad : une vidéo reçue n'a pas pu être enregistrée. La raison va dans les journaux, sans rien de la recette.
  async probleme(d) {
    if (!(await autorise(d.acces))) return reponse({ erreur: 'acces' }, 403);
    console.warn('video non enregistree', JSON.stringify({
      erreur: String(d.erreur || '').slice(0, 200), taille: Number(d.taille) || 0,
      videos: Number(d.videos) || 0, occupe: Number(d.occupe) || 0, version: Number(d.version) || 0,
    }));
    return reponse({ ok: true });
  },

  // iPad : la vidéo est enregistrée (ou l'envoi annulé), on efface tout.
  async fini(d) {
    if (!PLACE.test(d.place)) return reponse({ erreur: 'place' }, 400);
    await effacer([d.place]);
    return reponse({ ok: true });
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: ENTETES });
  if (req.method !== 'POST') return reponse({ erreur: 'methode' }, 405);
  try {
    const d = await req.json();
    const action = Object.hasOwn(ACTIONS, d.action) ? ACTIONS[d.action] : null;
    return action ? await action(d) : reponse({ erreur: 'action' }, 400);
  } catch (e) {
    console.error(e);
    return reponse({ erreur: 'serveur' }, 500);
  }
});
