// Edge function "copier-dossier-enfant"
// ============================================================================
// Enfant accueilli dans deux crèches (une fiche par crèche, liées par
// enfants.fiche_liee_id — sql/enfants_fiche_autre_creche.sql) : copie, de la
// fiche SOURCE vers la fiche CIBLE, ce que la crèche d'accueil doit avoir sous
// la main. Les copies sont indépendantes : une mise à jour d'un côté n'est pas
// reportée de l'autre.
//
//   pieces   : pièces du dossier administratif (enfants_documents_admin +
//              fichiers du bucket privé documents-admin), SAUF la photo et le
//              droit à l'image (signé par crèche, il sert à l'album photos) ;
//   vaccins  : doses enregistrées (vaccinations) et photocopies du carnet
//              (vaccins_pj + bucket privé carnets) ;
//   photo    : photo de l'enfant (piece_key = photo_enfant), seulement si la
//              cible n'en a pas ;
//   dossier  : dossier de familiarisation = documents_reponses de l'enfant au
//              statut « signe » (documents remplis et signés par les parents,
//              avec l'empreinte de signature d'origine) ou « remis » (document
//              noté reçu). Copie de référence : la valeur de preuve reste celle
//              de l'original (documents_reponses_preuves n'est pas copiée).
//              Jamais : les brouillons « prepare », les codes OTP, le lien
//              d'envoi (dossiers_familles, à renvoyer depuis la nouvelle fiche).
// Jamais copiés : PAI (registre de soins de chaque crèche), contrats, présences.
//
// Pourquoi côté serveur : un·e référent·e ne peut pas écrire dans le dossier
// de fichiers de l'autre crèche (policies Storage filtrées par crèche).
// Droits : direction, ou référent·e de la crèche de la fiche SOURCE ; les deux
// fiches doivent être liées entre elles (pas de copie entre enfants quelconques).
// Les pièces déjà présentes dans la cible (même clé + même nom de fichier, ou
// même vaccin + même dose) ne sont pas recopiées : relancer sans risque.
//
// Déploiement : automatique (deploy-functions.yml, JWT vérifié).
// ============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { crecheDeEnfant, identifierAppelant, peutGererCreche } from "../_shared/appelant.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_FICHIERS = 150;
const PAQUET = 5;
const CLE_PHOTO = "photo_enfant";
const CLE_DROIT_IMAGE = "droit_image";
const MAX_REPONSES = 300;

type Bilan = { copiees: number; deja: number; ignorees: number; echecs: number };
const bilan = (): Bilan => ({ copiees: 0, deja: 0, ignorees: 0, echecs: 0 });

// deno-lint-ignore no-explicit-any
type Client = any;

/** Copie un fichier du bucket vers le dossier de l'enfant cible ; renvoie le nouveau chemin ou null. */
async function copierFichier(sb: Client, bucket: string, chemin: string, cibleId: string): Promise<string | null> {
  const ext = (chemin.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "bin";
  const nouveau = `${cibleId}/${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const { error } = await sb.storage.from(bucket).copy(chemin, nouveau);
  if (error) {
    console.warn("[copier-dossier-enfant] copie impossible", bucket, error.message);
    return null;
  }
  return nouveau;
}

/** Exécute `tache` sur chaque élément, PAQUET à la fois. */
async function parPaquets<T>(items: T[], tache: (x: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += PAQUET) {
    await Promise.all(items.slice(i, i + PAQUET).map(tache));
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: "corps_invalide" }, 400);
  }
  const source = String(body?.source || "");
  const cible = String(body?.cible || "");
  const veutPieces = body?.pieces === true;
  const veutVaccins = body?.vaccins === true;
  const veutPhoto = body?.photo === true;
  const veutDossier = body?.dossier === true;
  if (!UUID.test(source) || !UUID.test(cible) || source === cible) return json({ error: "fiches_invalides" }, 400);
  if (!veutPieces && !veutVaccins && !veutPhoto && !veutDossier) return json({ error: "rien_a_copier" }, 400);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    const appelant = await identifierAppelant(sb, req);
    if (!appelant) return json({ error: "authentification_manquante" }, 401);

    const { data: fiches, error: eF } = await sb
      .from("enfants").select("id, creche_id, fiche_liee_id").in("id", [source, cible]);
    if (eF) throw eF;
    const s = (fiches || []).find((f: { id: string }) => f.id === source);
    const c = (fiches || []).find((f: { id: string }) => f.id === cible);
    if (!s || !c) return json({ error: "fiche_introuvable" }, 404);
    if (s.fiche_liee_id !== c.id || c.fiche_liee_id !== s.id) return json({ error: "fiches_non_liees" }, 400);

    if (!peutGererCreche(appelant, await crecheDeEnfant(sb, source))) {
      return json({ error: "creche_non_autorisee" }, 403);
    }

    const pieces = bilan(), carnet = bilan(), doses = bilan(), photo = bilan(), reponses = bilan();
    let restant = MAX_FICHIERS;

    // ---- Pièces du dossier administratif -----------------------------------
    if (veutPieces) {
      const { data: src, error } = await sb.from("enfants_documents_admin").select("*").eq("enfant_id", source);
      if (error) throw error;
      const { data: dst } = await sb.from("enfants_documents_admin").select("piece_key, filename").eq("enfant_id", cible);
      const existe = new Set((dst || []).map((d: { piece_key: string | null; filename: string | null }) => `${d.piece_key}|${d.filename}`));
      // deno-lint-ignore no-explicit-any
      const aCopier: any[] = [];
      // deno-lint-ignore no-explicit-any
      for (const d of (src || []) as any[]) {
        if (d.piece_key === CLE_PHOTO || d.piece_key === CLE_DROIT_IMAGE) { pieces.ignorees++; continue; }
        if (!d.bucket || !d.path) { pieces.ignorees++; continue; }
        if (existe.has(`${d.piece_key}|${d.filename}`)) { pieces.deja++; continue; }
        if (restant <= 0) { pieces.ignorees++; continue; }
        restant--;
        aCopier.push(d);
      }
      await parPaquets(aCopier, async (d) => {
        const nouveau = await copierFichier(sb, d.bucket, d.path, cible);
        if (!nouveau) { pieces.echecs++; return; }
        const { error: eI } = await sb.from("enfants_documents_admin").insert({
          enfant_id: cible, bucket: d.bucket, path: nouveau, filename: d.filename, piece_key: d.piece_key,
        });
        if (eI) {
          await sb.storage.from(d.bucket).remove([nouveau]);   // pas de fichier orphelin
          pieces.echecs++;
        } else pieces.copiees++;
      });
    }

    // ---- Photo de l'enfant --------------------------------------------------
    if (veutPhoto) {
      const { data: dst } = await sb.from("enfants_documents_admin").select("id").eq("enfant_id", cible).eq("piece_key", CLE_PHOTO).limit(1);
      const { data: src } = await sb.from("enfants_documents_admin").select("*").eq("enfant_id", source).eq("piece_key", CLE_PHOTO)
        .order("created_at", { ascending: false }).limit(1);
      const d = (src || [])[0];
      if (!d || !d.bucket || !d.path) photo.ignorees++;
      else if ((dst || []).length) photo.deja++;
      else {
        const nouveau = await copierFichier(sb, d.bucket, d.path, cible);
        if (!nouveau) photo.echecs++;
        else {
          const { error: eI } = await sb.from("enfants_documents_admin").insert({
            enfant_id: cible, bucket: d.bucket, path: nouveau, filename: d.filename, piece_key: CLE_PHOTO,
          });
          if (eI) { await sb.storage.from(d.bucket).remove([nouveau]); photo.echecs++; } else photo.copiees++;
        }
      }
    }

    // ---- Carnet de vaccinations : photocopies puis doses --------------------
    if (veutVaccins) {
      const { data: src, error } = await sb.from("vaccins_pj").select("*").eq("enfant_id", source);
      if (error) throw error;
      const { data: dst } = await sb.from("vaccins_pj").select("filename").eq("enfant_id", cible);
      const existe = new Set((dst || []).map((d: { filename: string | null }) => d.filename));
      // deno-lint-ignore no-explicit-any
      const aCopier: any[] = [];
      // deno-lint-ignore no-explicit-any
      for (const d of (src || []) as any[]) {
        if (!d.bucket || !d.path) { carnet.ignorees++; continue; }   // anciens liens sans fichier privé
        if (existe.has(d.filename)) { carnet.deja++; continue; }
        if (restant <= 0) { carnet.ignorees++; continue; }
        restant--;
        aCopier.push(d);
      }
      await parPaquets(aCopier, async (d) => {
        const nouveau = await copierFichier(sb, d.bucket, d.path, cible);
        if (!nouveau) { carnet.echecs++; return; }
        const { error: eI } = await sb.from("vaccins_pj").insert({
          enfant_id: cible, bucket: d.bucket, path: nouveau, filename: d.filename,
        });
        if (eI) { await sb.storage.from(d.bucket).remove([nouveau]); carnet.echecs++; } else carnet.copiees++;
      });

      const { data: ds, error: eD } = await sb.from("vaccinations").select("*").eq("enfant_id", source);
      if (eD) throw eD;
      const { data: dd } = await sb.from("vaccinations").select("vaccin_id, dose_index").eq("enfant_id", cible);
      const faites = new Set((dd || []).map((d: { vaccin_id: string; dose_index: number }) => `${d.vaccin_id}|${d.dose_index}`));
      // deno-lint-ignore no-explicit-any
      const lignes: any[] = [];
      // deno-lint-ignore no-explicit-any
      for (const v of (ds || []) as any[]) {
        if (faites.has(`${v.vaccin_id}|${v.dose_index}`)) { doses.deja++; continue; }
        lignes.push({
          enfant_id: cible, vaccin_id: v.vaccin_id, dose_index: v.dose_index,
          date_fait: v.date_fait, vaccin_nom: v.vaccin_nom, lot: v.lot, note: v.note,
        });
      }
      if (lignes.length) {
        const { error: eI } = await sb.from("vaccinations").insert(lignes);
        if (eI) { console.warn("[copier-dossier-enfant] doses", eI.message); doses.echecs = lignes.length; } else doses.copiees = lignes.length;
      }
    }

    // ---- Dossier de familiarisation : documents signés / reçus --------------
    if (veutDossier) {
      const { data: src, error } = await sb.from("documents_reponses")
        .select("document_id, donnees, rempli_par, rempli_par_nom, statut, created_at, updated_at, org_id, signature_empreinte, signature_ip, signature_user_agent")
        .eq("enfant_id", source).in("statut", ["signe", "remis"]);
      if (error) throw error;
      const { data: dst } = await sb.from("documents_reponses").select("document_id, statut, created_at")
        .eq("enfant_id", cible).in("statut", ["signe", "remis"]);
      const cle = (r: { document_id: string | null; statut: string; created_at: string }) =>
        `${r.document_id}|${r.statut}|${new Date(r.created_at).getTime()}`;
      const existe = new Set((dst || []).map(cle));
      // deno-lint-ignore no-explicit-any
      const lignes: any[] = [];
      // deno-lint-ignore no-explicit-any
      for (const r of (src || []) as any[]) {
        if (existe.has(cle(r))) { reponses.deja++; continue; }
        if (lignes.length >= MAX_REPONSES) { reponses.ignorees++; continue; }
        lignes.push({
          enfant_id: cible, creche_id: c.creche_id, dossier_id: null,
          document_id: r.document_id, donnees: r.donnees, rempli_par: r.rempli_par, rempli_par_nom: r.rempli_par_nom,
          statut: r.statut, created_at: r.created_at, updated_at: r.updated_at, org_id: r.org_id,
          signature_empreinte: r.signature_empreinte, signature_ip: r.signature_ip, signature_user_agent: r.signature_user_agent,
        });
      }
      // Par paquets de 25 : une ligne signée peut peser 60 Ko (tracé de signature).
      for (let i = 0; i < lignes.length; i += 25) {
        const lot = lignes.slice(i, i + 25);
        const { error: eI } = await sb.from("documents_reponses").insert(lot);
        if (eI) { console.warn("[copier-dossier-enfant] reponses", eI.message); reponses.echecs += lot.length; } else reponses.copiees += lot.length;
      }
    }

    if (restant <= 0) console.warn("[copier-dossier-enfant] plafond de", MAX_FICHIERS, "fichiers atteint");
    return json({ ok: true, plafond_atteint: restant <= 0 || reponses.ignorees > 0, pieces, photo, carnet, doses, reponses });
  } catch (e) {
    console.error("[copier-dossier-enfant]", e);
    return json({ error: "erreur_interne", detail: String((e as Error)?.message || e) }, 500);
  }
});
