// Edge function "espace-famille"
// ============================================================================
// API publique (aucune session Supabase) pour espace-famille.html : l'espace d'une
// famille, ouvert avec un code personnel (8 caractères) ou le lien qui le contient.
// Tout passe ici en service_role ; la page ne lit aucune table directement.
//
// Le « jeton » reçu (via _shared/session-lien.ts) est soit le code court, soit le
// uuid du lien : il est vérifié en base à chaque appel. Les échecs de saisie sont
// comptés par adresse IP (famille_essais) : 10 échecs / 15 min => 429.
//
// Actions (POST, JSON) :
//   {action:'get'}    -> {enfant:{prenom, code_pictos}, creche_nom, parent:{prenom}, messages:[...],
//                         depots:[...], suivi_token}
//   {action:'document', doc_id} -> {url} (PDF devis / contrat, lien signé de 2 min)
//   {action:'upload', libelle, filename, content_type, content_base64}
//   {action:'accord_visage', decision:'autorise'|'refuse', nom, autorite:true, version}
//                     -> signature en ligne de l'accord « tri par visage » de l'album photos (voir
//                        sql/album_accord_en_ligne.sql). `get` renvoie aussi {accord_visage:{...}}.
//   {action:'soutiens'} -> inclus dans `get` : soutiens = propositions de l'équipe pour CET enfant
//                        (support pédagogique + mot personnel ; l'origine reste interne).
//   {action:'soutien_ouvrir', id} -> {url, type, titre} (fichier : lien signé de 2 min ; lien : adresse directe)
//   {action:'soutien_retour', id, retour:'utile'|'bof'|'en_parler'} -> prévient l'auteur·e (push)
//                        Voir sql/famille_soutiens.sql.
//   {action:'push_abonner', endpoint, p256dh, auth} / {action:'push_desabonner', endpoint}
//                     -> abonnement aux notifications de CET accès (table famille_push)
//
// Déploiement : supabase functions deploy espace-famille --no-verify-jwt
// ============================================================================
// deno-lint-ignore-file no-explicit-any

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { resoudreJeton } from "../_shared/session-lien.ts";
import { signalerDepot } from "../_shared/depot-externe.ts";
import { libellePiece, piecesManquantes } from "../_shared/pieces-dossier.ts";
import { ACCORD_VISAGE, hashTexteAccord, sha256 } from "../_shared/accord-visage.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const erreur = (m: string, s = 400) => json({ erreur: m }, s);

const BUCKET = "documents-admin";
const MAX_BYTES = 8 * 1024 * 1024;
const ESSAIS_MAX = 10;
const FENETRE_MIN = 15;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  heic: "image/heic", heif: "image/heif", pdf: "application/pdf",
};

// Services de push connus : l'adresse d'abonnement vient du navigateur de la famille, on refuse
// toute autre destination (le serveur y enverrait des requêtes).
const HOTES_PUSH = ["googleapis.com", "mozilla.com", "apple.com", "windows.com"];
const MAX_APPAREILS = 5;
function endpointValide(e: string) {
  try {
    const u = new URL(e);
    return u.protocol === "https:" && e.length <= 800 &&
      HOTES_PUSH.some((h) => u.hostname === h || u.hostname.endsWith("." + h));
  } catch { return false; }
}

const RESEAU_CFG_ID = "00000000-0000-0000-0000-000000000003";

/** Documents PDF mis à disposition de CET enfant : contrats signés de l'enfant et devis de ses contrats. */
async function documentsDeLEnfant(sb: any, enfantId: string) {
  const { data: contrats } = await sb.from("contrats").select("id, devis_id, statut").eq("enfant_id", enfantId);
  const sources = [
    ...(contrats || []).filter((c: any) => ["signe", "contresigne"].includes(c.statut)).map((c: any) => c.id),
    ...(contrats || []).map((c: any) => c.devis_id).filter(Boolean),
  ];
  if (!sources.length) return [];
  const { data } = await sb.from("famille_documents")
    .select("id, type, titre, path, publie_le").in("source_id", sources).order("publie_le", { ascending: false });
  return data || [];
}


const BUCKET_SUPPORTS = "supports-pedagogiques";
const RETOURS = ["utile", "bof", "en_parler"];

/** Soutiens proposés par l'équipe à CET enfant. Renvoie seulement ce que la famille doit voir :
 *  jamais l'origine (demande / observation), ni les chemins de fichiers. */
async function soutiensDeLEnfant(sb: any, enfantId: string) {
  const { data: lignes, error } = await sb.from("famille_soutiens")
    .select("id, support_id, mot, auteur_nom, created_at, ouvert_le, retour")
    .eq("enfant_id", enfantId).order("created_at", { ascending: false }).limit(50);
  if (error) { console.error("[espace-famille] soutiens", error); return []; }
  if (!lignes?.length) return [];
  const { data: supports } = await sb.from("supports_pedagogiques")
    .select("id, titre, type, theme_id, famille").in("id", lignes.map((l: any) => l.support_id));
  const { data: themes } = await sb.from("supports_themes")
    .select("id, nom, icone").in("id", [...new Set((supports || []).map((x: any) => x.theme_id))]);
  const sup = new Map((supports || []).map((x: any) => [x.id, x]));
  const th = new Map((themes || []).map((x: any) => [x.id, x]));
  return lignes.filter((l: any) => sup.get(l.support_id)?.famille).map((l: any) => {
    const x: any = sup.get(l.support_id);
    const t: any = th.get(x.theme_id);
    return {
      id: l.id, titre: x.titre, type: x.type, theme: t?.nom || "", theme_icone: t?.icone || "💡",
      mot: l.mot, auteur: l.auteur_nom || "", date: l.created_at,
      ouvert: !!l.ouvert_le, retour: l.retour || null,
    };
  });
}

/** Fermetures à venir : celles de la crèche + celles communes au réseau, sans doublon. */
async function fermeturesAVenir(sb: any, crecheId: string) {
  const { data: creche } = await sb.from("creches").select("org_id").eq("id", crecheId).maybeSingle();
  // reseau_config est propre à chaque organisation ; ligne historique Koala Kids en secours.
  const [{ data: etab }, { data: res }] = await Promise.all([
    sb.from("etablissements").select("jours_fermeture").eq("creche_id", crecheId).maybeSingle(),
    creche?.org_id
      ? sb.from("reseau_config").select("config").eq("org_id", creche.org_id).maybeSingle()
      : sb.from("reseau_config").select("config").eq("id", RESEAU_CFG_ID).maybeSingle(),
  ]);
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const liste = [
    ...(Array.isArray(etab?.jours_fermeture) ? etab.jours_fermeture : []),
    ...(Array.isArray(res?.config?.jours_fermeture_reseau) ? res.config.jours_fermeture_reseau : []),
  ].filter((f: any) => f && f.debut && (f.fin || f.debut) >= aujourdhui)
    .map((f: any) => ({ debut: f.debut, fin: f.fin || f.debut, type: f.type || "", label: f.label || "" }));
  const vus = new Set<string>();
  return liste.filter((f: any) => {
    const k = `${f.debut}|${f.fin}|${f.label}`;
    return vus.has(k) ? false : (vus.add(k), true);
  }).sort((a: any, b: any) => a.debut.localeCompare(b.debut));
}

const ORDRE_ROLES = ["directeur", "coordinateur", "gestionnaire", "autre"];
const texteCourt = (v: unknown, max = 120) => String(v ?? "").trim().slice(0, max);

/** Coordonnées de la crèche + personnes à contacter (directeur de la crèche, coordinateur et
 *  gestionnaire du réseau), saisies par la direction dans Paramètres. Rien n'est déduit des comptes. */
async function contactsDeLaCreche(sb: any, crecheId: string) {
  const { data: creche } = await sb.from("creches").select("name, addr, org_id").eq("id", crecheId).maybeSingle();
  const [{ data: etab }, { data: res }] = await Promise.all([
    sb.from("etablissements").select("telephone, email, contacts_famille, heure_ouverture, heure_fermeture")
      .eq("creche_id", crecheId).maybeSingle(),
    creche?.org_id
      ? sb.from("reseau_config").select("config").eq("org_id", creche.org_id).maybeSingle()
      : sb.from("reseau_config").select("config").eq("id", RESEAU_CFG_ID).maybeSingle(),
  ]);
  const brut = [
    ...(Array.isArray(etab?.contacts_famille) ? etab.contacts_famille : []),
    ...(Array.isArray(res?.config?.contacts_famille_reseau) ? res.config.contacts_famille_reseau : []),
  ];
  const personnes = brut.filter((c: any) => c && c.nom && (c.telephone || c.email)).map((c: any) => ({
    role: ORDRE_ROLES.includes(c.role) ? c.role : "autre",
    nom: texteCourt(c.nom), fonction: texteCourt(c.fonction),
    telephone: texteCourt(c.telephone, 30), email: texteCourt(c.email),
  })).sort((a: any, b: any) => ORDRE_ROLES.indexOf(a.role) - ORDRE_ROLES.indexOf(b.role));
  return {
    creche: {
      nom: creche?.name || "", adresse: creche?.addr || "",
      telephone: etab?.telephone || "", email: etab?.email || "",
      ouverture: etab?.heure_ouverture || "", fermeture: etab?.heure_fermeture || "",
    },
    personnes,
  };
}

/** État de l'accord « tri par visage » pour CET enfant : texte à signer et réponse déjà donnée.
 *  Rien n'est renvoyé tant que la direction n'a pas activé l'option pour la crèche. */
async function accordVisage(sb: any, acces: any) {
  const { data: opt } = await sb.from("creches").select("tri_visage").eq("id", acces.creche_id).maybeSingle();
  if (!opt?.tri_visage) return { actif: false };
  const [{ data: sig }, { data: ac }] = await Promise.all([
    sb.from("album_accords_signatures").select("decision, signataire_nom, signe_le")
      .eq("enfant_id", acces.enfant_id).order("signe_le", { ascending: false }).limit(1).maybeSingle(),
    sb.from("album_visages_accord").select("accord_le, source").eq("enfant_id", acces.enfant_id).maybeSingle(),
  ]);
  // L'accord en vigueur fait foi : s'il existe, la réponse est « autorise » (signé en ligne ou saisi par la crèche) ;
  // sinon un refus signé reste affiché ; une autorisation retirée par la crèche redevient « à signer ».
  let decision: string | null = null, par = "", le = "", source = "";
  if (ac) {
    decision = "autorise"; source = sig?.decision === "autorise" ? "famille" : "creche";
    par = source === "famille" ? sig.signataire_nom : ""; le = source === "famille" ? sig.signe_le : ac.accord_le;
  } else if (sig?.decision === "refuse") {
    decision = "refuse"; source = "famille"; par = sig.signataire_nom; le = sig.signe_le;
  }
  return {
    actif: true, version: ACCORD_VISAGE.version, titre: ACCORD_VISAGE.titre, intro: ACCORD_VISAGE.intro,
    points: ACCORD_VISAGE.points, mentions: ACCORD_VISAGE.mentions,
    decision, signataire: par, signe_le: le, source,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return erreur("method_not_allowed", 405);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return erreur("corps_invalide"); }
  const action = body.action as string;

  const r = await resoudreJeton(body, "espace-famille");
  if ("reponse" in r) return r.reponse;
  const saisie = r.token.trim();

  const sb: any = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const ip = (req.headers.get("x-forwarded-for") || "inconnue").split(",")[0].trim();
  const depuis = new Date(Date.now() - FENETRE_MIN * 60000).toISOString();
  const { count: echecs } = await sb.from("famille_essais")
    .select("id", { count: "exact", head: true }).eq("ip", ip).gte("created_at", depuis);
  if ((echecs ?? 0) >= ESSAIS_MAX) return erreur("trop_d_essais", 429);

  const colonne = UUID.test(saisie) ? "token" : "code";
  const valeur = colonne === "code" ? saisie.toUpperCase().replace(/[\s-]/g, "") : saisie;
  const { data: acces, error: aErr } = await sb.from("famille_acces")
    .select("id, enfant_id, creche_id, parent_id, actif").eq(colonne, valeur).maybeSingle();
  if (aErr) { console.error("[espace-famille] lecture accès", aErr); return erreur("erreur_lecture", 500); }
  if (!acces) {
    await sb.from("famille_essais").insert({ ip });
    return erreur("introuvable", 404);
  }
  if (!acces.actif) return erreur("revoque", 410);

  const [{ data: enfant }, { data: parent }] = await Promise.all([
    sb.from("enfants").select("prenom, code_pictos").eq("id", acces.enfant_id).maybeSingle(),
    sb.from("enfants_parents").select("prenom").eq("id", acces.parent_id).maybeSingle(),
  ]);

  if (action === "get") {
    const { data: creche } = await sb.from("creches").select("name").eq("id", acces.creche_id).maybeSingle();
    const { data: msgs, error: mErr } = await sb.from("famille_messages")
      .select("id, titre, corps, auteur_nom, created_at")
      .eq("creche_id", acces.creche_id)
      .or(`enfant_id.is.null,enfant_id.eq.${acces.enfant_id}`)
      .order("created_at", { ascending: false }).limit(50);
    if (mErr) { console.error("[espace-famille] messages", mErr); return erreur("erreur_lecture", 500); }

    const { data: lus } = await sb.from("famille_messages_lus").select("message_id").eq("acces_id", acces.id);
    const dejaLus = new Set((lus || []).map((l: any) => l.message_id));
    const nouveaux = (msgs || []).filter((m: any) => !dejaLus.has(m.id));
    if (nouveaux.length) {
      await sb.from("famille_messages_lus").upsert(
        nouveaux.map((m: any) => ({ message_id: m.id, acces_id: acces.id })),
        { onConflict: "message_id,acces_id", ignoreDuplicates: true });
    }
    await sb.from("famille_acces").update({ derniere_connexion: new Date().toISOString() }).eq("id", acces.id);

    const { data: depots } = await sb.from("enfants_documents_admin")
      .select("filename, created_at").eq("enfant_id", acces.enfant_id)
      .like("piece_key", "espace_famille:%").order("created_at", { ascending: false }).limit(30);

    // Lien vers le suivi de l'enfant (synthèses publiées), s'il existe pour ce parent.
    const { data: suivi } = await sb.from("suivi_acces_famille").select("token")
      .eq("enfant_id", acces.enfant_id).eq("parent_id", acces.parent_id).eq("actif", true).maybeSingle();

    const documents = (await documentsDeLEnfant(sb, acces.enfant_id))
      .map((d: any) => ({ id: d.id, type: d.type, titre: d.titre, date: d.publie_le }));
    const fermetures = await fermeturesAVenir(sb, acces.creche_id);
    const contacts = await contactsDeLaCreche(sb, acces.creche_id);

    const accord_visage = await accordVisage(sb, acces);
    const dossier = await piecesManquantes(sb, acces.enfant_id);
    const soutiens = await soutiensDeLEnfant(sb, acces.enfant_id);

    return json({
      documents,
      // Pièces du dossier d'inscription encore à fournir (null = dossier non demandé en ligne).
      dossier_pieces: dossier,
      soutiens,
      fermetures,
      accord_visage,
      contacts,
      creche_id: acces.creche_id,
      // Code image du pointage sur la tablette (4 pictogrammes, dans l'ordre). Seules les images
      // sont renvoyées, jamais le code numérique interne (enfants.code_pointage).
      enfant: {
        prenom: enfant?.prenom || "",
        code_pictos: Array.isArray(enfant?.code_pictos) && enfant.code_pictos.length === 4
          ? enfant.code_pictos : null,
      },
      creche_nom: creche?.name || "",
      parent: { prenom: parent?.prenom || "" },
      messages: (msgs || []).map((m: any) => ({ ...m, nouveau: !dejaLus.has(m.id) })),
      depots: (depots || []).map((d: any) => ({ nom: d.filename, date: d.created_at })),
      suivi_token: suivi?.token || null,
    });
  }

  if (action === "document") {
    const docId = String(body.doc_id || "");
    const doc = (await documentsDeLEnfant(sb, acces.enfant_id)).find((d: any) => d.id === docId);
    if (!doc) return erreur("introuvable", 404);
    const { data: signe, error: sErr } = await sb.storage.from("famille-docs").createSignedUrl(doc.path, 120);
    if (sErr || !signe?.signedUrl) { console.error("[espace-famille] url signée", sErr); return erreur("erreur_lecture", 500); }
    return json({ url: signe.signedUrl, titre: doc.titre });
  }

  if (action === "upload") {
    // Pièce du dossier choisie dans la liste « Il manque » : classée sous sa clé (la fiche enfant la
    // voit alors comme reçue) ; sinon dépôt libre comme avant.
    const cle = String(body.piece_key || "").trim();
    const libelleCle = cle ? libellePiece(cle) : null;
    if (cle && !libelleCle) return erreur("piece_inconnue");
    const libelle = (libelleCle ?? String(body.libelle || "")).trim().slice(0, 120);
    const filename = String(body.filename || "fichier").trim().slice(0, 150);
    const ext = (filename.split(".").pop() || "").toLowerCase();
    const fourni = String(body.content_type || "").toLowerCase().replace("image/jpg", "image/jpeg");
    const contentType = Object.values(TYPES).includes(fourni) ? fourni : (TYPES[ext] || fourni);
    if (!Object.values(TYPES).includes(contentType)) return erreur("format_non_accepte");
    if (!libelle) return erreur("libelle_manquant");
    const b64 = body.content_base64 as string;
    if (!b64) return erreur("fichier_manquant");

    let bytes: Uint8Array;
    try {
      const bin = atob(b64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } catch { return erreur("fichier_invalide"); }
    if (bytes.byteLength > MAX_BYTES) return erreur("fichier_trop_volumineux");

    const path = `${acces.enfant_id}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext || "bin"}`;
    const { error: upErr } = await sb.storage.from(BUCKET).upload(path, bytes, { contentType });
    if (upErr) { console.error("[espace-famille] upload", upErr); return erreur("upload_impossible", 500); }

    const { error: insErr } = await sb.from("enfants_documents_admin").insert({
      enfant_id: acces.enfant_id, bucket: BUCKET, path,
      filename: `${libelle} — ${filename}`, piece_key: cle || `espace_famille:${libelle}`.slice(0, 160),
    });
    if (insErr) {
      console.error("[espace-famille] enregistrement", insErr);
      await sb.storage.from(BUCKET).remove([path]).catch(() => {});
      return erreur("enregistrement_impossible", 500);
    }
    const dossier = await piecesManquantes(sb, acces.enfant_id);
    await signalerDepot(sb, {
      source: "enfant", creche_id: acces.creche_id, enfant_id: acces.enfant_id,
      libelle: `${libelle} (espace famille)`, nom: enfant?.prenom || "Un enfant",
      manquantes: dossier ? dossier.manquantes.map((m) => m.label) : undefined,
    });
    return json({ ok: true, dossier_pieces: dossier });
  }

  if (action === "accord_visage") {
    const { data: opt } = await sb.from("creches").select("tri_visage").eq("id", acces.creche_id).maybeSingle();
    if (!opt?.tri_visage) return erreur("non_active", 403);
    const decision = String(body.decision || "");
    if (!["autorise", "refuse"].includes(decision)) return erreur("decision_invalide");
    const nom = texteCourt(body.nom, 120);
    if (nom.length < 3 || !/\s/.test(nom)) return erreur("nom_invalide");          // prénom et nom
    if (body.autorite !== true) return erreur("autorite_requise");
    if (String(body.version || "") !== ACCORD_VISAGE.version) return erreur("texte_modifie", 409);

    // Au plus 5 signatures par heure et par accès (évite les envois en rafale).
    const { count: recents } = await sb.from("album_accords_signatures")
      .select("id", { count: "exact", head: true }).eq("acces_id", acces.id)
      .gte("signe_le", new Date(Date.now() - 3600000).toISOString());
    if ((recents ?? 0) >= 5) return erreur("trop_de_signatures", 429);

    const { data: sig, error: sgErr } = await sb.from("album_accords_signatures").insert({
      enfant_id: acces.enfant_id, creche_id: acces.creche_id, acces_id: acces.id, parent_id: acces.parent_id,
      decision, signataire_nom: nom, texte_version: ACCORD_VISAGE.version, texte_hash: await hashTexteAccord(),
      ip_hash: await sha256(ip), user_agent: String(req.headers.get("user-agent") || "").slice(0, 200),
    }).select("id").single();
    if (sgErr || !sig) { console.error("[espace-famille] signature accord", sgErr); return erreur("enregistrement_impossible", 500); }

    if (decision === "autorise") {
      const { error: aErr2 } = await sb.from("album_visages_accord").upsert(
        { enfant_id: acces.enfant_id, creche_id: acces.creche_id, accord_par: null, accord_le: new Date().toISOString(),
          source: "famille", signature_id: sig.id },
        { onConflict: "enfant_id" });
      if (aErr2) { console.error("[espace-famille] accord", aErr2); return erreur("enregistrement_impossible", 500); }
    } else {
      // Refus ou retrait : l'accord disparaît ; le déclencheur efface références et propositions.
      const { error: dErr } = await sb.from("album_visages_accord").delete().eq("enfant_id", acces.enfant_id);
      if (dErr) { console.error("[espace-famille] retrait accord", dErr); return erreur("enregistrement_impossible", 500); }
    }
    await sb.from("album_journal").insert({
      creche_id: acces.creche_id, action: decision === "autorise" ? "accord" : "accord_retire",
      enfant_id: acces.enfant_id, libelle: `Signature en ligne : ${nom}`,
    }).then((r: any) => { if (r?.error) console.error("[espace-famille] journal", r.error); });
    await signalerDepot(sb, {
      source: "enfant", creche_id: acces.creche_id, enfant_id: acces.enfant_id,
      libelle: `Accord reconnaissance du visage ${decision === "autorise" ? "signé" : "refusé"} (espace famille)`,
      nom: enfant?.prenom || "Un enfant",
    });
    return json({ ok: true, accord_visage: await accordVisage(sb, acces) });
  }

  if (action === "soutien_ouvrir") {
    const id = String(body.id || "");
    if (!UUID.test(id)) return erreur("introuvable", 404);
    const { data: l } = await sb.from("famille_soutiens")
      .select("id, support_id, ouvert_le").eq("id", id).eq("enfant_id", acces.enfant_id).maybeSingle();
    if (!l) return erreur("introuvable", 404);
    const { data: x } = await sb.from("supports_pedagogiques")
      .select("titre, type, url, fichier_path, apercu_path, fichier_nom, famille").eq("id", l.support_id).maybeSingle();
    if (!x || !x.famille) return erreur("introuvable", 404);
    let url = x.url as string | null;
    if (!url) {
      // PDF ou aperçu PDF d'un Word / PowerPoint : lecture directe ; sinon fichier à télécharger.
      const chemin = x.apercu_path || x.fichier_path;
      if (!chemin) return erreur("indisponible", 404);
      const { data: signe, error: sErr } = await sb.storage.from(BUCKET_SUPPORTS).createSignedUrl(chemin, 120);
      if (sErr || !signe?.signedUrl) { console.error("[espace-famille] url soutien", sErr); return erreur("erreur_lecture", 500); }
      url = signe.signedUrl;
    } else if (!/^https:\/\//i.test(url)) {
      return erreur("indisponible", 404);
    }
    if (!l.ouvert_le) await sb.from("famille_soutiens").update({ ouvert_le: new Date().toISOString() }).eq("id", l.id);
    return json({ url, type: x.type, titre: x.titre });
  }

  if (action === "soutien_retour") {
    const id = String(body.id || "");
    const retour = String(body.retour || "");
    if (!UUID.test(id) || !RETOURS.includes(retour)) return erreur("retour_invalide");
    const { data: l } = await sb.from("famille_soutiens")
      .select("id, auteur_id, support_id").eq("id", id).eq("enfant_id", acces.enfant_id).maybeSingle();
    if (!l) return erreur("introuvable", 404);
    // Au plus 30 retours par heure et par accès (évite les envois en rafale).
    const { count: recents } = await sb.from("famille_soutiens")
      .select("id", { count: "exact", head: true }).eq("enfant_id", acces.enfant_id)
      .gte("retour_le", new Date(Date.now() - 3600000).toISOString());
    if ((recents ?? 0) >= 30) return erreur("trop_de_retours", 429);
    const { error: uErr } = await sb.from("famille_soutiens")
      .update({ retour, retour_le: new Date().toISOString() }).eq("id", l.id);
    if (uErr) { console.error("[espace-famille] retour soutien", uErr); return erreur("enregistrement_impossible", 500); }
    // Prévient la personne qui a fait la proposition (jamais bloquant ; silence réseau géré par notify-push).
    try {
      if (l.auteur_id) {
        const { data: x } = await sb.from("supports_pedagogiques").select("titre").eq("id", l.support_id).maybeSingle();
        const txt = retour === "utile" ? "l'a trouvé utile" : retour === "bof" ? "n'a pas été convaincue" : "aimerait en parler";
        await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/notify-push`, {
          method: "POST",
          headers: { "Content-Type": "application/json",
            Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
            apikey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")! },
          body: JSON.stringify({
            referent_ids: [l.auteur_id], title: "Retour d'une famille",
            body: `${enfant?.prenom || "Une famille"} : « ${x?.titre || "soutien"} » — la famille ${txt}.`,
            url: "./demandes.html", tag: `soutien-${l.id}`,
          }),
        });
      }
    } catch (e) { console.error("[espace-famille] push retour", e); }
    return json({ ok: true, retour });
  }

  if (action === "push_abonner") {
    const endpoint = String(body.endpoint || "");
    const p256dh = String(body.p256dh || "");
    const authKey = String(body.auth || "");
    if (!endpointValide(endpoint) || !p256dh || !authKey || p256dh.length > 200 || authKey.length > 100) {
      return erreur("abonnement_invalide");
    }
    const { error: pErr } = await sb.from("famille_push").upsert(
      { acces_id: acces.id, endpoint, p256dh, auth_key: authKey,
        user_agent: String(req.headers.get("user-agent") || "").slice(0, 200) },
      { onConflict: "endpoint" });
    if (pErr) { console.error("[espace-famille] push", pErr); return erreur("enregistrement_impossible", 500); }
    // Au plus MAX_APPAREILS appareils par accès : les plus anciens sont retirés.
    const { data: liste } = await sb.from("famille_push").select("id").eq("acces_id", acces.id)
      .order("created_at", { ascending: false });
    const trop = (liste || []).slice(MAX_APPAREILS).map((x: any) => x.id);
    if (trop.length) await sb.from("famille_push").delete().in("id", trop);
    return json({ ok: true });
  }

  if (action === "push_desabonner") {
    await sb.from("famille_push").delete().eq("acces_id", acces.id).eq("endpoint", String(body.endpoint || ""));
    return json({ ok: true });
  }

  return erreur("action_inconnue");
});
