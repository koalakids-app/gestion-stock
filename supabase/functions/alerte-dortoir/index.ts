// ============================================================================
// supabase/functions/alerte-dortoir/index.ts
// Koala Kids — décembre 2026 · Accès terrain › Surveillance du dortoir
//
// Prévient la ou les TABLETTES de la crèche (abonnées dans dortoir_alerte_appareils,
// jamais les téléphones personnels) quand un dortoir en surveillance n'a eu aucun passage
// depuis 16 minutes (sql/dortoir_alerte.sql). Appelée toutes les minutes par pg_cron /
// pg_net (seulement s'il y a un retard). Chaque retard n'est signalé qu'une fois
// (table dortoir_alertes) ; si aucun envoi n'aboutit, l'alerte est rendue et réessayée.
//
// Cette fonction n'agit pour le compte d'aucune personne : elle ne fait que signaler des
// retards déjà dus, une seule fois. JWT vérifié (clé anon du planificateur).
// Envoi direct par web-push (pas de silence réseau : c'est une alerte de sécurité).
//
// DÉPLOIEMENT — par .github/workflows/deploy-functions.yml (JWT activé).
// ============================================================================

import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });

const MINUTES = 16; // conservé pour compatibilité : le seuil réel est celui du dortoir (délai + 1 min, sql/dortoir_delai.sql)
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

let vapidError: string | null = null;
try {
  webpush.setVapidDetails(
    `mailto:${Deno.env.get("FROM_EMAIL") || "contact@koalakids.fr"}`,
    (Deno.env.get("VAPID_PUBLIC_KEY") || "").trim(),
    (Deno.env.get("VAPID_PRIVATE_KEY") || "").trim(),
  );
} catch (e) { vapidError = "Clés VAPID invalides : " + (e as Error).message; }

const heure = (iso: string) =>
  new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erreur: "Méthode non autorisée" }, 405);
  if (vapidError) return json({ erreur: vapidError }, 500);

  const { data, error } = await sb.rpc("kk_dortoir_retards_prendre", { p_minutes: MINUTES });
  if (error) { console.error("[alerte-dortoir]", error); return json({ erreur: "Lecture impossible" }, 500); }

  // un retard = un dortoir ; plusieurs tablettes possibles
  const retards = new Map<string, { nom: string; creche: string; dernier: string; cibles: any[] }>();
  for (const l of data ?? []) {
    const k = `${l.piece_id}|${l.dernier_le}`;
    if (!retards.has(k)) retards.set(k, { nom: l.nom, creche: l.creche, dernier: l.dernier_le, cibles: [] });
    retards.get(k)!.cibles.push(l);
  }

  const bilan = { retards: retards.size, envoyes: 0, rendus: 0 };
  for (const [k, r] of retards) {
    const [pieceId, dernierLe] = k.split("|");
    const payload = JSON.stringify({
      title: `⚠ ${r.nom} : passage manquant`,
      body: `${r.creche} — aucun passage depuis ${Math.round((Date.now() - new Date(r.dernier).getTime()) / 60000)} min (dernier à ${heure(r.dernier)}). `
        + "Allez voir le dortoir. Si une pro y reste ou s'il est vide, scannez et touchez « Fin de surveillance ».",
      url: "./terrain.html",
      tag: `dortoir-${pieceId}`,
      urgent: true,
    });
    let ok = 0;
    await Promise.all(r.cibles.map(async (c) => {
      try {
        await webpush.sendNotification({ endpoint: c.endpoint, keys: { p256dh: c.p256dh, auth: c.auth_key } }, payload, { urgency: "high", TTL: 600 });
        ok++;
      } catch (e) {
        const sc = (e as { statusCode?: number }).statusCode;
        console.error("[alerte-dortoir] envoi", c.appareil_id, sc);
        if (sc === 404 || sc === 410) await sb.from("dortoir_alerte_appareils").delete().eq("endpoint", c.endpoint);
      }
    }));
    bilan.envoyes += ok;
    if (!ok) { await sb.rpc("kk_dortoir_alerte_rendre", { p_piece: pieceId, p_dernier: dernierLe }); bilan.rendus++; }
  }
  return json(bilan);
});
