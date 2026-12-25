// Fonction Supabase « agenda » : reçoit les événements envoyés par le raccourci iPhone « Agenda Cuisine ».
// Même clé que le raccourci des réels (?cle=…). Seul le dernier envoi est gardé, jusqu'à ce que l'iPad le reçoive
// par la fonction « videos ». Déployée avec evenements.ts.
import { createClient } from 'npm:@supabase/supabase-js@2.50.0';
import { lireEvenements } from './evenements.ts';

const MAX_TEXTE = 200 * 1024;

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
  if (req.method !== 'POST') return dire('Cette adresse sert au raccourci Agenda Cuisine.', 405);
  try {
    const donnee = new URL(req.url).searchParams.get('cle') || '';
    const connue = verifier(await base.from('acces_telephone').select('empreinte').eq('empreinte', await empreinte(donnee)));
    if (!connue || !connue.length) return dire('Clé refusée. Recopie l\'adresse complète dans le raccourci.', 403);
    if (Number(req.headers.get('content-length') || 0) > MAX_TEXTE) return dire('Trop d\'événements.', 413);
    const contenu = new Uint8Array(await req.arrayBuffer());
    if (contenu.length > MAX_TEXTE) return dire('Trop d\'événements.', 413);
    const lu = lireEvenements(new TextDecoder().decode(contenu));
    if ('erreur' in lu) return dire('Agenda non envoyé. ' + lu.erreur, 422);
    verifier(await base.from('agenda').upsert({
      id: 1, envoi: crypto.randomUUID(), recu: new Date().toISOString(), evenements: lu.evenements,
    }));
    const n = lu.evenements.length;
    return dire(n ? n + (n > 1 ? ' événements envoyés' : ' événement envoyé') + ' à Cuisine.' : 'Aucun événement à venir : agenda vidé dans Cuisine.');
  } catch (e) {
    console.error(e);
    return dire('Le serveur de Cuisine a rencontré une erreur. Réessaie dans un instant.', 500);
  }
});
