// ============================================================================
// supabase/functions/rappel-nettoyages-horaire/index.ts
// Koala Kids — décembre 2026  ·  Stock › Nettoyages ↔ planning des pros
//
// Prévient chaque matin la pro qui a, au planning, l'horaire désigné sur une
// ligne du plan de nettoyage (nettoyage_plan.horaire = 'HH:MM-HH:MM', choisi
// dans les horaires du planning ; un ancien 'HH:MM' seul désigne la pro qui
// commence à cette heure) : « Nettoyages à faire aujourd'hui ».
//
// Lignes du jour : fréquence « chaque jour », « chaque semaine » avec le jour
// prévu d'aujourd'hui, « chaque mois » dont le jour prévu tombe aujourd'hui
// (n-ième ou dernier jour de la semaine). « Après chaque usage » et les lignes
// sans jour prévu ne sont pas envoyées. Une ligne déjà notée au registre
// aujourd'hui n'est pas rappelée. Une pro absente ce jour-là n'est pas prévenue.
//
// Destinataires : la fiche employé (compte « Mon espace ») et/ou le profil
// référent·e rapprochés du prénom du planning (employes.planning_nom / prenom,
// referents.name), de la même crèche. notify-push retient le message pendant le
// silence (pas pour les employés) : l'envoi se fait à 8 h, heure de Paris.
//
// Déclenchée en semaine par GitHub Actions
// (.github/workflows/rappel-nettoyages-horaire.yml, deux passages UTC dont un
// seul tombe à 8 h à Paris) avec le secret partagé RELANCE_TRIGGER_SECRET.
// Essai à blanc : POST {"dry_run": true} liste sans notifier (et sans attendre 8 h).
//
// DÉPLOIEMENT — appelée par GitHub Actions, sans JWT :
//   supabase functions deploy rappel-nettoyages-horaire --no-verify-jwt
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const hm = (s: unknown) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s ?? '')); return m ? m[1].padStart(2, '0') + ':' + m[2] : ''; };
const nomCourt = (n: string) => String(n || '').replace(/^Koalakids\s+/i, '').replace(/^Toulon\s+/i, '').trim() || n;
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];

// Date, heure et jour de semaine à Paris
function paris() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false, weekday: 'short',
  }).formatToParts(new Date()).map(x => [x.type, x.value]));
  const iso = `${p.year}-${p.month}-${p.day}`;
  const idx = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday);
  const d = new Date(iso + 'T12:00:00Z');
  const lundi = new Date(d.getTime() - idx * 86400000).toISOString().slice(0, 10);
  return { iso, heure: parseInt(p.hour, 10) % 24, idx, lundi, jourDuMois: d.getUTCDate(), dernier: new Date(d.getTime() + 7 * 86400000).getUTCMonth() !== d.getUTCMonth() };
}

// La ligne est-elle à faire aujourd'hui ? (jour prévu : 'lundi' ou '2:lundi', 5 = dernier)
function duJour(l: any, t: ReturnType<typeof paris>) {
  const f = l.frequence, j = String(l.jour ?? '');
  const m = j.split(':'), nom = m[m.length - 1];
  if (f === 'quotidien' || f === 'plusieurs_jour') return true;
  if (f === 'hebdomadaire') return m.length === 1 && nom === JOURS[t.idx];
  if (f === 'mensuel' && m.length === 2 && nom === JOURS[t.idx]) {
    const n = +m[0];
    return n === 5 ? t.dernier : Math.ceil(t.jourDuMois / 7) === n;
  }
  return false;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ erreur: 'Méthode non autorisée' }, 405);
  const secret = Deno.env.get('RELANCE_TRIGGER_SECRET');
  if (!secret) { console.error('[rappel-nettoyages-horaire] RELANCE_TRIGGER_SECRET absente'); return json({ erreur: 'Fonction non configurée' }, 500); }
  if (req.headers.get('x-relance-secret') !== secret) return json({ erreur: 'Non autorisé' }, 401);

  let dryRun = false, force = false, seulement = '';
  try { const b = await req.json(); dryRun = b?.dry_run === true; force = b?.force === true; seulement = norm(b?.prenom); } catch { /* corps vide */ }

  const t = paris();
  if (t.idx > 4) return json({ ignore: 'week-end' });
  if (!dryRun && !force && t.heure !== 8) return json({ ignore: 'hors 8 h (Paris)', heure: t.heure });

  const bilan = { lignes: 0, personnes: 0, notifies: 0, sans_compte: 0, echecs: 0, liste: [] as string[] };

  // piece_id (sql/nettoyage_pieces.sql) est facultative : sans elle, on relit sans le nom de la pièce
  // fois_par_jour (sql/nettoyage_plusieurs_fois_jour.sql) l'est aussi
  let { data: plan, error: e1 } = await sb.from('nettoyage_plan')
    .select('id,creche,libelle,frequence,jour,horaire,piece_id,fois_par_jour').eq('actif', true).not('horaire', 'is', null);
  if (e1) {
    ({ data: plan, error: e1 } = await sb.from('nettoyage_plan')
      .select('id,creche,libelle,frequence,jour,horaire,piece_id').eq('actif', true).not('horaire', 'is', null));
  }
  if (e1) {
    ({ data: plan, error: e1 } = await sb.from('nettoyage_plan')
      .select('id,creche,libelle,frequence,jour,horaire').eq('actif', true).not('horaire', 'is', null));
  }
  if (e1) { console.error('[rappel-nettoyages-horaire] plan', e1); return json({ erreur: 'Lecture impossible' }, 500); }
  const { data: piecesData } = await sb.from('nettoyage_pieces').select('id,nom');
  const nomPiece = new Map((piecesData ?? []).map((p: any) => [p.id, p.nom as string]));
  const lignes = (plan ?? []).filter(l => l.horaire && duJour(l, t));
  if (!lignes.length) return json({ dry_run: dryRun, ...bilan });

  const { data: faits } = await sb.from('nettoyage_journal').select('plan_id').eq('fait_le', t.iso).in('plan_id', lignes.map(l => l.id));
  // Une ligne « plusieurs fois par jour » n'est faite que si tous ses passages sont notés
  const nbFaits = new Map<string, number>();
  for (const f of faits ?? []) nbFaits.set(f.plan_id, (nbFaits.get(f.plan_id) ?? 0) + 1);
  const cible = (l: any) => l.frequence === 'plusieurs_jour' ? Math.min(8, Math.max(2, Number(l.fois_par_jour) || 2)) : 1;
  const aFaire = lignes.filter(l => (nbFaits.get(l.id) ?? 0) < cible(l));

  const { data: creches } = await sb.from('creches').select('id,name');
  const idDe = new Map((creches ?? []).map(c => [nomCourt(c.name), c]));
  const { data: planning } = await sb.from('planning_equipe')
    .select('creche_id,prenom,type,hdebut,hfin').eq('semaine', t.lundi).eq('jour', t.idx);
  const { data: emps } = await sb.from('employes').select('id,prenom,planning_nom,creche_id,user_id,archive_le').is('archive_le', null).not('user_id', 'is', null);
  const { data: refs } = await sb.from('referents').select('id,name,creche_id,role');

  // personne (clé crèche + prénom) → tâches
  const parPersonne = new Map<string, { creche: string; crecheId: string; prenom: string; taches: { libelle: string; horaire: string; piece: string }[] }>();
  for (const l of aFaire) {
    const cr = idDe.get(l.creche);
    if (!cr) continue;
    const [d, f] = String(l.horaire).split('-').map(hm);
    const pros = (planning ?? []).filter(p =>
      String(p.creche_id) === String(cr.id) && (!p.type || p.type === 'presence')
      && hm(p.hdebut) === d && (!f || hm(p.hfin) === f));
    bilan.lignes++;
    for (const p of pros) {
      const cle = cr.id + '|' + norm(p.prenom);
      const e = parPersonne.get(cle) ?? { creche: l.creche, crecheId: String(cr.id), prenom: p.prenom, taches: [] };
      e.taches.push({ libelle: l.libelle, horaire: l.horaire, piece: (l as any).piece_id ? (nomPiece.get((l as any).piece_id) ?? '') : '' });
      parPersonne.set(cle, e);
    }
  }

  for (const e of parPersonne.values()) {
    if (seulement && norm(e.prenom) !== seulement) continue;  // envoi limité à une personne (prénom du planning)
    bilan.personnes++;
    const p = norm(e.prenom);
    const empIds = (emps ?? []).filter(x => String(x.creche_id) === e.crecheId
      && (norm(x.planning_nom) === p || norm(x.prenom) === p)).map(x => x.id);
    const refIds = (refs ?? []).filter(x => String(x.creche_id) === e.crecheId && norm(String(x.name ?? '').split(/\s+/)[0]) === p).map(x => x.id);
    // tâches regroupées par pièce (espace de vie, dortoir…) : « Dortoir : lits, sol · Espace de vie : tables »
    const parPiece = new Map<string, string[]>();
    for (const x of e.taches) parPiece.set(x.piece, [...(parPiece.get(x.piece) ?? []), x.libelle]);
    const detail = [...parPiece.entries()].map(([pc, l]) => pc ? `${pc} : ${l.join(', ')}` : l.join(', ')).join(' · ');
    // texte court : le détail si ça tient, sinon « 17 tâches : WC (3), Espace de jeu (4)… » (le détail est dans l'Accès terrain)
    const n = e.taches.length;
    const resume = [...parPiece.entries()].map(([pc, l]) => pc ? `${pc} (${l.length})` : `${l.length} autre${l.length > 1 ? 's' : ''}`).join(', ');
    const court = `${n} tâche${n > 1 ? 's' : ''} : ${resume}`;
    const corps = `${e.creche} · ${detail.length <= 100 ? detail : (court.length > 110 ? court.slice(0, 107) + '…' : court)}`;
    bilan.liste.push(`${e.creche} · ${e.prenom} : ${detail}${empIds.length || refIds.length ? '' : ' (aucun compte)'}`);
    if (!empIds.length && !refIds.length) { bilan.sans_compte++; continue; }
    if (dryRun) continue;
    const res = await fetch(`${SB_URL}/functions/v1/notify-push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SB_KEY}`, apikey: SB_KEY },
      body: JSON.stringify({
        ...(empIds.length ? { employe_ids: [...new Set(empIds)] } : {}),
        ...(refIds.length ? { referent_ids: [...new Set(refIds)] } : {}),
        title: 'Nettoyages à faire aujourd’hui',
        body: corps,
        url: './terrain.html',
        tag: `nettoyages-horaire-${t.iso}-${e.crecheId}-${p}`,
      }),
    });
    if (!res.ok) { bilan.echecs++; console.error('[rappel-nettoyages-horaire] notify-push', e.prenom, res.status); continue; }
    bilan.notifies++;
  }
  return json({ dry_run: dryRun, ...bilan });
});
