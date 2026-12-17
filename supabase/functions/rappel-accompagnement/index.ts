// ============================================================================
// supabase/functions/rappel-accompagnement/index.ts
// Koala Kids — décembre 2026  ·  Fiche enfant › Accompagnement (notes « à suivre »)
//
// Prévient chaque semaine des notes d'accompagnement marquées « à suivre » (table
// enfants_accompagnement, sql/enfants_accompagnement.sql), non faites, dont la relance
// est dépassée ou tombe dans les 7 jours. Même règle que la section « Accompagnement des
// familles » de Ma journée (accompagnementARelancer, js/pages/demandes-3.js) : à garder
// alignées, sauf que les notes SANS date de relance ne déclenchent pas de push.
//
// Minimisation : le push ne contient jamais de nom d'enfant ni de texte de note (écran
// verrouillé d'un téléphone) — seulement un nombre ; le détail est dans Ma journée.
// Destinataires : la direction de l'organisation et les référent·e·s de la crèche.
// Une notification par crèche et par passage, sans colonne d'état : tant que la note
// n'est pas faite, le rappel revient. notify-push retient le message pendant le silence.
//
// Déclenchée chaque lundi par GitHub Actions (.github/workflows/rappel-accompagnement.yml)
// avec le secret partagé RELANCE_TRIGGER_SECRET (en-tête x-relance-secret).
// Essai à blanc : POST {"dry_run": true} liste sans notifier.
//
// DÉPLOIEMENT — appelée par GitHub Actions, sans JWT :
//   supabase functions deploy rappel-accompagnement --no-verify-jwt
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });

const FENETRE_JOURS = 7;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ erreur: 'Méthode non autorisée' }, 405);

  const secret = Deno.env.get('RELANCE_TRIGGER_SECRET');
  if (!secret) {
    console.error('[rappel-accompagnement] RELANCE_TRIGGER_SECRET absente');
    return json({ erreur: 'Fonction non configurée' }, 500);
  }
  if (req.headers.get('x-relance-secret') !== secret) return json({ erreur: 'Non autorisé' }, 401);

  let dryRun = false;
  try { dryRun = (await req.json())?.dry_run === true; } catch { /* corps vide */ }

  const auj = new Date().toISOString().slice(0, 10);
  const lim = new Date(auj + 'T12:00:00Z'); lim.setUTCDate(lim.getUTCDate() + FENETRE_JOURS);
  const limite = lim.toISOString().slice(0, 10);

  const { data: notes, error } = await sb.from('enfants_accompagnement')
    .select('creche_id,enfant_id,relance_le')
    .eq('a_suivre', true).is('fait_le', null).not('relance_le', 'is', null).lte('relance_le', limite);
  if (error) { console.error('[rappel-accompagnement] lecture', error); return json({ erreur: 'Lecture impossible' }, 500); }

  // Enfants encore accueillis (pas archivés) uniquement.
  const ids = [...new Set((notes ?? []).map(n => n.enfant_id))];
  const actifs = new Set<string>();
  if (ids.length) {
    const { data: enfs } = await sb.from('enfants').select('id,archive_le').in('id', ids);
    for (const e of enfs ?? []) if (!e.archive_le) actifs.add(String(e.id));
  }

  const parCreche = new Map<string, { total: number; retard: number }>();
  for (const n of notes ?? []) {
    if (!actifs.has(String(n.enfant_id))) continue;
    const c = parCreche.get(n.creche_id) ?? { total: 0, retard: 0 };
    c.total++; if (String(n.relance_le).slice(0, 10) < auj) c.retard++;
    parCreche.set(n.creche_id, c);
  }

  const bilan = { creches: 0, notes: 0, notifies: 0, sans_destinataire: 0, echecs: 0, liste: [] as string[] };
  if (!parCreche.size) return json({ dry_run: dryRun, ...bilan });

  const { data: creches } = await sb.from('creches').select('id,name,org_id');
  const crecheDe = new Map((creches ?? []).map(c => [String(c.id), c]));
  const { data: refs } = await sb.from('referents').select('id,role,creche_id,org_id');

  for (const [crecheId, c] of parCreche) {
    const cr = crecheDe.get(String(crecheId));
    bilan.creches++; bilan.notes += c.total;
    bilan.liste.push(`${cr?.name ?? 'Crèche inconnue'} : ${c.total} note(s), dont ${c.retard} en retard`);
    if (dryRun) continue;

    const dest = (refs ?? []).filter(x =>
      (x.role === 'direction' && (!cr || x.org_id === cr.org_id)) ||
      (x.role === 'referent' && String(x.creche_id) === String(crecheId))
    ).map(x => x.id);
    if (!dest.length) { bilan.sans_destinataire++; continue; }

    const res = await fetch(`${SB_URL}/functions/v1/notify-push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SB_KEY}`, apikey: SB_KEY },
      body: JSON.stringify({
        referent_ids: [...new Set(dest)],
        title: 'Accompagnement des familles à suivre',
        body: `${cr ? cr.name + ' : ' : ''}${c.total} note${c.total > 1 ? 's' : ''} à suivre`
          + (c.retard ? ` dont ${c.retard} en retard` : '') + ' — détail dans « Ma journée »',
        url: './demandes.html?section=famsuivi',
        tag: `accompagnement-${crecheId}`,
      }),
    });
    if (!res.ok) { bilan.echecs++; console.error('[rappel-accompagnement] notify-push', crecheId, res.status); continue; }
    bilan.notifies++;
  }
  return json({ dry_run: dryRun, ...bilan });
});
