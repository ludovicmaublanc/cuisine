// Fonction Supabase « partage » : reçoit de l'iPhone la page publique d'un réel partagé avec le raccourci « Cuisine ».
// Le raccourci envoie la page en corps de requête, avec sa clé dans l'adresse (?cle=…). La réponse est l'adresse
// où il dépose ensuite la vidéo (PUT). L'iPad vient chercher le tout par la fonction « videos ». Déployée avec legende.ts et langue.ts.
// Traduction, faite par l'iPhone à la fin du raccourci : GET rend la dernière légende à traduire,
// puis POST avec &traduction=1 reçoit le texte en français.
import { createClient } from 'npm:@supabase/supabase-js@2.50.0';
import { encodeBase64 } from 'jsr:@std/encoding@1/base64';
import { aTraduire, sansMotsCles } from './langue.ts';
import { lirePublication } from './legende.ts';

const JOUR = 24 * 3600 * 1000;
const DUREE_RECETTE = 30 * JOUR; // l'iPad peut rester éteint un moment
const DUREE_VIDEO = 7 * JOUR;
const ATTENTE_TRADUCTION = 10 * 60 * 1000; // même durée que dans videos.ts
const MAX_PAGE = 5 * 1048576;
const MAX_RECETTES = 100;
const MAX_VIDEOS = 15; // même limite que dans videos.ts

const cle = Deno.env.get('SUPABASE_SECRET_KEYS')
  ? JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!)['default']
  : Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const base = createClient(Deno.env.get('SUPABASE_URL')!, cle, { auth: { persistSession: false } });

function dire(texte: string, status = 200) {
  return new Response(texte, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}

function verifier<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data;
}

async function empreinte(texte: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte));
  return Array.from(new Uint8Array(h)).map((o) => o.toString(16).padStart(2, '0')).join('');
}

// Dernier réel partagé qui attend sa traduction.
async function enAttente() {
  const lignes = verifier(await base.from('partages').select('id, legende')
    .gt('attente', new Date(Date.now() - ATTENTE_TRADUCTION).toISOString()).order('cree', { ascending: false }).limit(1));
  return (lignes && lignes[0] || null) as { id: string; legende: string } | null;
}

async function recevoirTraduction(texte: string) {
  const partage = await enAttente();
  if (!partage) return dire('Rien à traduire.');
  const legende = texte.trim();
  // Une réponse vide ou très courte n'est pas une traduction : la recette part dans sa langue.
  const valable = legende.length >= sansMotsCles(partage.legende).length * 0.3;
  verifier(await base.from('partages').update(valable
    ? { legende, originale: partage.legende, attente: null }
    : { attente: null }).eq('id', partage.id));
  return dire(valable ? 'Recette traduite.' : 'Traduction vide : la recette reste dans sa langue.');
}

Deno.serve(async (req) => {
  if (req.method !== 'POST' && req.method !== 'GET') return dire('Cette adresse sert au raccourci Cuisine.', 405);
  try {
    const parametres = new URL(req.url).searchParams;
    const donnee = parametres.get('cle') || '';
    const connue = verifier(await base.from('acces_telephone').select('empreinte').eq('empreinte', await empreinte(donnee)));
    if (!connue || !connue.length) return dire('Clé refusée. Recopie l\'adresse complète dans le raccourci.', 403);
    if (req.method === 'GET') {
      const partage = await enAttente();
      // Toujours un texte à traduire, sinon l'action de l'iPhone s'arrête sur une erreur.
      return dire(partage ? sansMotsCles(partage.legende) : 'Nothing to translate.');
    }
    if (Number(req.headers.get('content-length') || 0) > MAX_PAGE) return dire('Page trop lourde.', 413);
    const contenu = new Uint8Array(await req.arrayBuffer());
    if (contenu.length > MAX_PAGE) return dire('Page trop lourde.', 413);
    if (parametres.has('traduction')) return await recevoirTraduction(new TextDecoder().decode(contenu));

    verifier(await base.from('partages').delete().lt('cree', new Date(Date.now() - DUREE_RECETTE).toISOString()));
    const { count, error } = await base.from('partages').select('id', { count: 'exact', head: true });
    if (error) throw error;
    if ((count || 0) >= MAX_RECETTES) return dire('Trop de partages en attente.', 429);

    const { legende, code, auteur } = lirePublication(new TextDecoder().decode(contenu));
    const partage = {
      code, legende, auteur, type: req.headers.get('content-type') || '', place: null as string | null,
      attente: aTraduire(legende) ? new Date().toISOString() : null,
      // Sans légende, la page est gardée pour comprendre ce que l'iPhone a reçu.
      page: legende ? null : encodeBase64(contenu),
    };
    if (!code) {
      verifier(await base.from('partages').insert(partage));
      return dire('Cuisine n\'a pas reconnu ce réel.', 422);
    }

    const attente = await base.from('envois').select('place', { count: 'exact', head: true }).gt('expire', new Date().toISOString());
    if (attente.error) throw attente.error;
    if ((attente.count || 0) < MAX_VIDEOS) {
      const alea = crypto.getRandomValues(new Uint8Array(16));
      partage.place = btoa(String.fromCharCode(...alea)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
      verifier(await base.from('envois').insert({ place: partage.place, expire: new Date(Date.now() + DUREE_VIDEO).toISOString() }));
    }
    verifier(await base.from('partages').insert(partage));
    if (!partage.place) return dire('Recette envoyée sans la vidéo : trop de vidéos attendent l\'iPad. Ouvre Cuisine pour les recevoir.', 429);
    const depot = await base.storage.from('videos').createSignedUploadUrl(partage.place);
    if (depot.error) throw depot.error;
    return dire(depot.data.signedUrl);
  } catch (e) {
    console.error(e);
    return dire('Le serveur de Cuisine a rencontré une erreur. Réessaie dans un instant.', 500);
  }
});
