// Fonction Supabase « partage » : reçoit de l'iPhone la page publique d'un réel partagé avec le raccourci « Cuisine ».
// Le raccourci envoie la page en corps de requête, avec sa clé dans l'adresse (?cle=…). Déployée avec legende.ts.
import { createClient } from 'npm:@supabase/supabase-js@2.50.0';
import { encodeBase64 } from 'jsr:@std/encoding@1/base64';
import { lirePublication } from './legende.ts';

const DUREE = 24 * 3600 * 1000;
const MAX_PAGE = 5 * 1048576;
const MAX_ATTENTE = 30;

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

Deno.serve(async (req) => {
  if (req.method !== 'POST') return dire('Cette adresse sert au raccourci Cuisine.', 405);
  try {
    const donnee = new URL(req.url).searchParams.get('cle') || '';
    const connue = verifier(await base.from('acces_telephone').select('empreinte').eq('empreinte', await empreinte(donnee)));
    if (!connue || !connue.length) return dire('Clé refusée. Recopie l\'adresse complète dans le raccourci.', 403);
    if (Number(req.headers.get('content-length') || 0) > MAX_PAGE) return dire('Page trop lourde.', 413);
    const contenu = new Uint8Array(await req.arrayBuffer());
    if (contenu.length > MAX_PAGE) return dire('Page trop lourde.', 413);

    verifier(await base.from('partages').delete().lt('cree', new Date(Date.now() - DUREE).toISOString()));
    const { count, error } = await base.from('partages').select('id', { count: 'exact', head: true });
    if (error) throw error;
    if ((count || 0) >= MAX_ATTENTE) return dire('Trop de partages en attente.', 429);

    const { legende, code } = lirePublication(new TextDecoder().decode(contenu));
    // Sans légende, la page est gardée un jour pour comprendre ce que l'iPhone a reçu.
    verifier(await base.from('partages').insert({
      code, legende, type: req.headers.get('content-type') || '', page: legende ? null : encodeBase64(contenu),
    }));
    return dire(legende ? 'Légende trouvée :\n\n' + legende : 'Page reçue, mais sans légende lisible.');
  } catch (e) {
    console.error(e);
    return dire('Le serveur de Cuisine a rencontré une erreur. Réessaie dans un instant.', 500);
  }
});
