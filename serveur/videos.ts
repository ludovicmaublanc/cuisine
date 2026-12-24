// Fonction Supabase « videos » : fait passer une vidéo du téléphone à l'iPad.
// Le contenu est chiffré par le téléphone ; ni cette fonction ni le stockage ne peuvent le lire.
import { createClient } from 'npm:@supabase/supabase-js@2.50.0';

const ORIGINE = 'https://ludovicmaublanc.github.io';
const DUREE = 24 * 3600 * 1000; // un envoi non reçu est effacé au bout d'un jour
const MAX_ATTENTE = 15; // envois en attente à la fois : 15 x 50 Mo tiennent dans le stockage gratuit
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

const limite = () => new Date(Date.now() - DUREE).toISOString();

async function effacer(places: string[]) {
  if (!places.length) return;
  verifier(await fichiers.remove(places));
  verifier(await base.from('envois').delete().in('place', places));
}

// Places encore valables parmi celles demandées.
async function valables(places: string[]) {
  const lignes = verifier(await base.from('envois').select('place').in('place', places).gt('cree', limite())) as { place: string }[];
  return lignes.map((l) => l.place);
}

// deno-lint-ignore no-explicit-any
const ACTIONS: Record<string, (d: any) => Promise<Response>> = {
  // iPad : préparer un envoi. Demande la clé d'accès.
  async ouvrir(d) {
    const connue = verifier(await base.from('acces').select('empreinte').eq('empreinte', await empreinte(String(d.acces || ''))));
    if (!connue || !connue.length) return reponse({ erreur: 'acces' }, 403);
    const vieux = verifier(await base.from('envois').select('place').lt('cree', limite())) as { place: string }[];
    await effacer(vieux.map((v) => v.place));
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
    const valides = await valables(places);
    const arrivees: Record<string, string> = {};
    for (const p of valides) {
      const { data } = await fichiers.createSignedUrl(p, 3600);
      if (data) arrivees[p] = data.signedUrl;
    }
    return reponse({ arrivees, expirees: places.filter((p: string) => !valides.includes(p)) });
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
