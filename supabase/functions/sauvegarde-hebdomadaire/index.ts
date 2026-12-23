// ============================================================================
// supabase/functions/sauvegarde-hebdomadaire/index.ts
// Koala Kids — septembre 2026
//
// Sauvegarde hebdomadaire automatisée de toutes les tables Supabase
// (demandes, contrats, factures, employés, devis, familles, suivi,
// inscriptions, infirmerie, documents, etc.) : dump JSON compressé (gzip),
// envoyé par e-mail en UN SEUL fichier joint (les morceaux transitent par le bucket privé
// `sauvegardes-tmp`, sql/sauvegarde_bucket_temporaire.sql, puis sont assemblés). C'est ce dernier point qui rend la
// sauvegarde réellement "externe" — la donnée sort de Supabase vers une
// boîte mail choisie, pas seulement vers un autre coin du même projet.
//
// N'inclut PAS stock.html : cette appli stocke ses données uniquement dans
// le localStorage du navigateur (ARTICLES/COMMANDES/FOURNISSEURS/HISTORIQUE/
// UNIVERS ne sont jamais écrits en base), donc rien côté serveur ne permet
// de la sauvegarder automatiquement. Elle garde son bouton "Exporter
// sauvegarde" manuel comme seul moyen d'export.
//
// Déclenchement : GitHub Actions, cron hebdomadaire (voir
// .github/workflows/sauvegarde-hebdomadaire.yml), qui POSTe ici avec un
// secret partagé — pas le rôle "verify JWT" de Supabase, pour rester
// déclenchable depuis un simple curl planifié.
//
// VARIABLES D'ENVIRONNEMENT (à définir dans Supabase > Edge Functions >
// Secrets) :
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   déjà utilisées par les autres
//                                              fonctions de l'appli.
//   GMAIL_USER, GMAIL_APP_PASSWORD            idem (SMTP Gmail).
//   BACKUP_TRIGGER_SECRET                     jeton partagé avec le workflow
//                                              GitHub Actions (à générer,
//                                              ex. `openssl rand -hex 32`).
//   BACKUP_ENCRYPTION_KEY                     (recommandé) phrase secrète longue : l'archive est alors
//                                              chiffrée (AES-256-GCM) avant l'envoi et ne se lit qu'avec
//                                              tools/dechiffrer-sauvegarde.mjs. Sans elle, l'archive part
//                                              en clair (comme avant) et la réponse l'indique.
//   BACKUP_EMAIL_TO                           destinataire(s) de la sauvegarde,
//                                              séparés par des virgules.
//                                              Défaut : GMAIL_USER lui-même.
//
// DÉPLOIEMENT : depuis le tableau de bord, *Verify JWT* DÉSACTIVÉ (l'appel
// vient de GitHub Actions, pas d'un utilisateur connecté ; l'authentification
// se fait via BACKUP_TRIGGER_SECRET, vérifié ci-dessous).
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

// Toutes les tables de données métier de la suite Koala Kids, dans le
// projet Supabase principal. Hors périmètre volontairement :
//   - tables purement techniques ou éphémères (push_subscriptions, kiosk_*,
//     signatures_pending, login_events, mfa_codes_secours*, notifs_retenues,
//     *_brouillons, *_masquees, consignes_lues, replies, support_messages,
//     suivi_consultations, demandes_traitees, depots_externes) : rien à restaurer.
//   - `album_references` / `album_propositions` : empreintes de visages (biométrie) et propositions
//     du tri par visage, recalculables ; elles ne partent pas par e-mail.
//   - FICHIERS du Storage (photos, documents, pièces) : NON inclus (plusieurs Go) ; voir
//     docs/sauvegarde-fichiers.md pour la copie des buckets.
//   - "sante" : bucket de Storage (fichiers des PAI), pas une table.
//   - "assets" : c'est un bucket de Storage (fichiers), pas une table.
//   - "module" / "quiz" (Demandes › Collaborateurs, collaborateur.html) : vivent dans
//     un second projet Supabase séparé (QUIZ_SUPABASE_URL), pas celui-ci —
//     à sauvegarder par une fonction dédiée si besoin un jour.
//
// MULTI-TENANT : cette liste est codée en dur pour le schéma actuel, commun
// à toutes les organisations (une seule existe à ce jour : koala-kids). Elle
// sauvegarde donc les données de TOUTES les organisations mélangées, sans
// distinction ni séparation par org_id. Tant qu'une seule organisation
// existe, ce n'est pas un problème. Le jour où une 2e organisation est
// onboardée, revoir cette fonction : soit une sauvegarde par organisation
// (filtrée par org_id, envoyée à l'adresse de contact de cette organisation),
// soit accepter que le dump reste global mais le documenter clairement.
const TABLES = [
  'creches', 'etablissements', 'reseau_config',
  'demandes', 'referents',
  'incidents', 'messages', 'actions_direction', 'reunions_direction', 'taches_afaire',
  'enfants', 'enfants_parents', 'enfants_contrats', 'enfants_documents_admin',
  'enfants_pai', 'pai', 'vaccinations', 'vaccins_pj', 'registre_infirmerie',
  'preinscriptions', 'preinscriptions_parents', 'tarifs', 'tarifs_repas_config',
  'cmg_bareme', 'cmg_config',
  'contrats', 'contrats_lignes', 'devis', 'devis_lignes',
  'factures', 'factures_lignes', 'factures_reglements',
  'dossiers_familles', 'dossiers_pieces', 'documents_koala', 'documents_reponses',
  'doc_categories',
  'employes', 'planning', 'planning_alias', 'planning_equipe',
  'pointages', 'presences', 'remplacantes',
  'stagiaires', 'stagiaires_docs_types', 'stagiaires_documents', 'stagiaires_jours',
  'stagiaires_ressources', 'stagiaires_ressources_vues',
  'formations_envois',
  'suivi_jalons', 'suivi_saisies', 'suivi_observations', 'suivi_syntheses',
  'suivi_acces_famille',
  'frais_annexes', 'frais_ik_config', 'frais_ik_lignes', 'frais_pro',
  'commandes_repas', 'padlets',
  'reglementation_fiches', 'reglementation_veille',
  'rs_etablissement', 'rs_journal', 'rs_types_controle',
  'rs_controles', 'rs_exercices', 'rs_formations', 'rs_reserves', 'rs_travaux', 'rs_liens_saisie',
  // Stock
  'articles', 'categories', 'souscats', 'fournisseurs', 'commandes', 'historique', 'univers',
  'stock_config', 'stock_couches', 'stock_couches_mouvements', 'stock_couches_prix', 'couches_jour',
  // Repas, menus et goûters
  'menus_semaine', 'menus_gouters_creche', 'recettes', 'recettes_ingredients',
  'gouters_creche_effectifs', 'gouters_creche_recettes', 'gouters_creche_options', 'mcm_avis_repas',
  // Hygiène et sécurité (remise en température : conservation 3 ans)
  'nettoyage_plan', 'nettoyage_journal', 'nettoyage_regles_ludiques', 'nettoyage_epidemies', 'remise_temperature_journal', 'registre_medicaments',
  'controles_eaje',
  // Documents, RH et divers
  'documents', 'documents_externes', 'documents_reponses_preuves', 'contrats_preuves',
  'doc_signataires', 'employes_documents', 'dossiers_pieces_employe',
  'heures_validations_mensuelles', 'enfants_absences', 'stagiaires_envois', 'stagiaires_autres_documents', 'frais_pro_pdf',
  'factures_series', 'evenements', 'reunions_equipe', 'notes_libres', 'guides_parents',
  'guides_parents_blocs', 'messages_employes', 'messages_employes_destinataires', 'partenaires',
  'organisations', 'pmi_config', 'support_responsables', 'acces_documents', 'archivage_purges',
  // Ajoutées après l'audit de sécurité (novembre 2026) : tables métier créées depuis la liste d'origine.
  // `album_references` (empreintes de visages = données biométriques) n'est volontairement PAS sauvegardée par e-mail.
  'album_accords_signatures', 'album_journal', 'album_photos', 'album_photos_enfants', 'album_visages_accord',
  'devis_relances_log', 'employes_visites_medicales', 'famille_acces', 'famille_documents',
  'famille_messages', 'famille_messages_lus', 'frigo_temperature_journal', 'replies',
  // Recrutement (candidatures : conservation 2 ans)
  'recrutement_candidats', 'recrutement_documents', 'recrutement_envois',
];

// Tables trop lourdes pour partager un appel avec d'autres (HTTP 546 « CPU Time exceeded ») :
// elles sont sauvegardées à part, par tranches de lignes (?table=presences&de=0&a=10000), et
// exclues des parties ordinaires (?partie=N&sur=M).
const LOURDES = ['presences', 'documents_reponses'];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const sb = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
);

// Récupère toutes les lignes d'une table, par pages de 1000 (limite par
// défaut de PostgREST), pour ne rien tronquer même si une table grossit.
// Avec de/a : seulement les lignes [de, a[ , dans l'ordre de `id` (ordre stable d'un appel à l'autre).
async function dumpTable(table: string, de = 0, a = Infinity): Promise<unknown[]> {
  const rows: unknown[] = [];
  const page = 1000;
  const tranche = de > 0 || a !== Infinity;
  for (let from = de; from < a; from += page) {
    const fin = Math.min(from + page, a) - 1;
    let q = sb.from(table).select('*');
    if (tranche) q = q.order('id', { ascending: true });
    const { data, error } = await q.range(from, fin);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < fin - from + 1) break;
  }
  return rows;
}

// Chiffrement AES-256-GCM, clé dérivée de la phrase secrète (PBKDF2-SHA256, 250 000 tours).
// Format : "KKB1" (4 octets) + sel (16) + IV (12) + données chiffrées. Voir tools/dechiffrer-sauvegarde.mjs.
async function chiffrer(donnees: Uint8Array, phrase: string): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey('raw', enc.encode(phrase), 'PBKDF2', false, ['deriveKey']);
  const cle = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: sel, iterations: 250000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt'],
  );
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cle, donnees));
  const sortie = new Uint8Array(4 + 16 + 12 + chiffre.length);
  sortie.set(enc.encode('KKB1'), 0);
  sortie.set(sel, 4);
  sortie.set(iv, 20);
  sortie.set(chiffre, 32);
  return sortie;
}

// Compression native (flux Blob → gzip), sans copie intermédiaire en chaîne de caractères.
async function gzipOctets(text: string): Promise<Uint8Array> {
  const flux = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(flux).arrayBuffer());
}

// Base64 par blocs de 24 Ko (btoa natif) : encodeBase64 de la bibliothèque standard concatène la chaîne
// caractère par caractère, ce qui sature la mémoire de la fonction (256 Mo) au-delà de quelques Mo.
function base64Gros(octets: Uint8Array): string {
  const pas = 3 * 8192; // multiple de 3 : pas de remplissage « = » au milieu
  const morceaux: string[] = [];
  for (let i = 0; i < octets.length; i += pas) {
    morceaux.push(btoa(String.fromCharCode.apply(null, octets.subarray(i, i + pas) as unknown as number[])));
  }
  return morceaux.join('');
}

const BUCKET = 'sauvegardes-tmp';

// Envoi de l'e-mail (SMTP Gmail) avec une pièce jointe en base64. Renvoie une Response d'erreur ou null.
async function envoyerMail(html: string, nomFichier: string, b64: string): Promise<Response | null> {
  const user = Deno.env.get('GMAIL_USER');
  const pass = Deno.env.get('GMAIL_APP_PASSWORD');
  if (!user || !pass) {
    return json({ erreur: 'Configuration Gmail manquante (GMAIL_USER / GMAIL_APP_PASSWORD).' }, 500);
  }
  const destinataires = (Deno.env.get('BACKUP_EMAIL_TO') || user)
    .split(',').map((s) => s.trim()).filter(Boolean);
  const date = new Date().toISOString().split('T')[0];
  const client = new SMTPClient({
    connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: user, password: pass } },
  });
  try {
    await client.send({
      from: user,
      to: destinataires,
      subject: `Sauvegarde Koala Kids - ${date}`,
      content: 'Ce message necessite un client de messagerie compatible HTML.',
      html,
      attachments: [{ filename: nomFichier, content: b64, encoding: 'base64' }],
    });
  } catch (mailErr) {
    return json({ erreur: `Échec d'envoi e-mail : ${mailErr}` }, 502);
  } finally {
    // client.close() lève elle-même une erreur si send() a échoué avant l'ouverture
    // de la connexion : sans ce try/catch elle écraserait la réponse ci-dessus.
    try { await client.close(); } catch { /* connexion jamais ouverte */ }
  }
  return null;
}

// Envoi SMTP minimal (Gmail, TLS implicite port 465) pour une grosse pièce jointe : denomailer construit tout le
// message en chaînes (CPU > limite de la fonction au-delà de quelques Mo). Ici le message est écrit en flux, par
// blocs de 57 Ko (btoa natif, lignes de 76 caractères). Les lignes base64 ne commencent jamais par « . » :
// pas de « dot-stuffing » à faire.
async function envoyerMailGros(html: string, nomFichier: string, octets: Uint8Array): Promise<Response | null> {
  const user = Deno.env.get('GMAIL_USER');
  const pass = Deno.env.get('GMAIL_APP_PASSWORD');
  if (!user || !pass) {
    return json({ erreur: 'Configuration Gmail manquante (GMAIL_USER / GMAIL_APP_PASSWORD).' }, 500);
  }
  const destinataires = (Deno.env.get('BACKUP_EMAIL_TO') || user)
    .split(',').map((s) => s.trim()).filter(Boolean);
  const date = new Date().toISOString().split('T')[0];
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  let conn: Deno.TlsConn | null = null;

  const ecrire = async (donnees: Uint8Array | string) => {
    const b = typeof donnees === 'string' ? enc.encode(donnees) : donnees;
    let pos = 0;
    while (pos < b.length) pos += await conn!.write(b.subarray(pos));
  };
  const lire = async (): Promise<string> => {
    let tampon = '';
    const buf = new Uint8Array(4096);
    while (true) {
      const n = await conn!.read(buf);
      if (n === null) throw new Error('connexion SMTP fermée');
      tampon += dec.decode(buf.subarray(0, n));
      if (!tampon.endsWith('\r\n')) continue;
      const lignes = tampon.split('\r\n').filter(Boolean);
      if (/^\d{3} /.test(lignes[lignes.length - 1])) return tampon;
    }
  };
  const cmd = async (texte: string, attendus: number[], etiquette: string) => {
    await ecrire(texte + '\r\n');
    const r = await lire();
    if (!attendus.includes(parseInt(r.slice(0, 3), 10))) throw new Error(`SMTP ${etiquette} : ${r.trim()}`);
  };

  try {
    conn = await Deno.connectTls({ hostname: 'smtp.gmail.com', port: 465 });
    const accueil = await lire();
    if (!accueil.startsWith('220')) throw new Error(`SMTP accueil : ${accueil.trim()}`);
    await cmd('EHLO koalakids.app', [250], 'EHLO');
    await cmd('AUTH PLAIN ' + btoa(`\0${user}\0${pass}`), [235], 'AUTH');
    await cmd(`MAIL FROM:<${user}>`, [250], 'MAIL FROM');
    for (const d of destinataires) await cmd(`RCPT TO:<${d}>`, [250, 251], 'RCPT TO');
    await cmd('DATA', [354], 'DATA');

    const limite = 'kkbackup-' + crypto.randomUUID();
    await ecrire(
      `From: ${user}\r\nTo: ${destinataires.join(', ')}\r\n` +
      `Subject: Sauvegarde Koala Kids - ${date}\r\n` +
      `Date: ${new Date().toUTCString()}\r\nMIME-Version: 1.0\r\n` +
      `Content-Type: multipart/mixed; boundary="${limite}"\r\n\r\n` +
      `--${limite}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n`,
    );
    await ecrire(base64Gros(enc.encode(html)).replace(/.{1,76}/g, '$&\r\n'));
    await ecrire(
      `--${limite}\r\nContent-Type: application/octet-stream; name="${nomFichier}"\r\n` +
      `Content-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename="${nomFichier}"\r\n\r\n`,
    );
    const bloc = 57 * 512; // multiple de 57 : chaque bloc donne des lignes pleines de 76 caractères
    for (let i = 0; i < octets.length; i += bloc) {
      const b64 = btoa(String.fromCharCode.apply(null, octets.subarray(i, i + bloc) as unknown as number[]));
      await ecrire(b64.replace(/.{1,76}/g, '$&\r\n'));
    }
    await ecrire(`--${limite}--\r\n`);
    await cmd('\r\n.', [250], 'fin du message');
    try { await cmd('QUIT', [221], 'QUIT'); } catch { /* sans importance : le message est accepté */ }
  } catch (e) {
    return json({ erreur: `Échec d'envoi e-mail : ${e}` }, 502);
  } finally {
    try { conn?.close(); } catch { /* déjà fermée */ }
  }
  return null;
}

const MENTION_CHIFFREE = (chiffree: boolean) => chiffree
  ? 'Archive <b>chiffrée</b> (à ouvrir avec tools/dechiffrer-sauvegarde.mjs).'
  : '<b style="color:#b00">Archive NON chiffrée</b> : définir BACKUP_ENCRYPTION_KEY dans les secrets de la fonction.';
const PIED = `<hr style="border:none;border-top:1px solid #E7E5E0;margin:20px 0">
    <div style="font-size:11px;color:#888">Envoyé automatiquement chaque semaine depuis l'application Koala Kids.</div>`;

// Assemblage : relit les morceaux déposés par les appels du lot, les met bout à bout (des membres gzip
// concaténés restent un gzip valide : aucune recompression), chiffre l'ensemble une fois, envoie UN e-mail.
async function assembler(lot: string, attendu: number): Promise<Response> {
  const { data: liste, error } = await sb.storage.from(BUCKET).list(lot, { limit: 1000, sortBy: { column: 'name', order: 'asc' } });
  if (error) return json({ erreur: `Lecture du bucket ${BUCKET} impossible : ${error.message} (sql/sauvegarde_bucket_temporaire.sql appliqué ?)` }, 500);
  const gzNoms = (liste ?? []).map((f) => f.name).filter((n) => n.endsWith('.json.gz')).sort();
  if (!gzNoms.length) return json({ erreur: 'Aucun morceau à assembler pour ce lot.' }, 404);

  const morceaux: Uint8Array[] = [];
  let nbTables = 0, nbLignes = 0;
  const erreurs: string[] = [];
  for (const nom of gzNoms) {
    const { data, error: e1 } = await sb.storage.from(BUCKET).download(`${lot}/${nom}`);
    if (e1 || !data) { erreurs.push(`${nom} : lecture impossible (${e1?.message ?? 'vide'})`); continue; }
    morceaux.push(new Uint8Array(await data.arrayBuffer()));
    const m = await sb.storage.from(BUCKET).download(`${lot}/${nom.replace(/\.json\.gz$/, '.meta.json')}`);
    if (m.data) {
      try {
        const meta = JSON.parse(await m.data.text());
        nbTables += meta.tables || 0; nbLignes += meta.lignes || 0;
        for (const er of meta.erreurs || []) erreurs.push(String(er));
      } catch { /* méta illisible : on garde le morceau */ }
    }
  }
  if (!morceaux.length) return json({ erreur: 'Aucun morceau lisible.' }, 500);

  const total = morceaux.reduce((n, m) => n + m.length, 0);
  const gz = new Uint8Array(total);
  let pos = 0;
  for (const m of morceaux) { gz.set(m, pos); pos += m.length; }

  const phrase = Deno.env.get('BACKUP_ENCRYPTION_KEY') || '';
  const chiffree = phrase.length >= 16;
  let final: Uint8Array;
  try {
    final = chiffree ? await chiffrer(gz, phrase) : gz;
  } catch (e) {
    return json({ erreur: `Échec de chiffrement : ${e}` }, 500);
  }
  // Fichier final déposé dans le bucket : l'envoi se fait dans un appel séparé (?envoyer=1), pour que
  // l'assemblage / le chiffrement d'un côté et le base64 / SMTP de l'autre aient chacun leur budget de CPU.
  const bilan = { tables: nbTables, lignes: nbLignes, erreurs, morceaux: morceaux.length, attendu, chiffree };
  const r1 = await sb.storage.from(BUCKET).upload(`${lot}/_final.bin`, final, { contentType: 'application/octet-stream', upsert: true });
  if (r1.error) return json({ erreur: `Dépôt du fichier final impossible : ${r1.error.message}` }, 500);
  const r2 = await sb.storage.from(BUCKET).upload(`${lot}/_final.json`, JSON.stringify(bilan), { contentType: 'application/json', upsert: true });
  if (r2.error) return json({ erreur: `Dépôt du bilan impossible : ${r2.error.message}` }, 500);
  return json({ ok: true, assemble: true, ...bilan, taille_ko: Math.round(final.length / 1024) }, 200);
}

// Lots laissés par un passage interrompu (morceaux en clair, fichier final chiffré) : supprimés une fois un envoi réussi
// quand tous leurs fichiers ont plus de 2 jours. Ne bloque jamais l'envoi ; le lot en cours n'est jamais touché.
async function purgerAnciensLots(lotCourant: string): Promise<number> {
  let nb = 0;
  try {
    const limite = Date.now() - 2 * 24 * 3600 * 1000;
    const { data: dossiers } = await sb.storage.from(BUCKET).list('', { limit: 1000 });
    for (const d of dossiers ?? []) {
      if (!d.name || d.name === lotCourant) continue;
      const { data: fichiers } = await sb.storage.from(BUCKET).list(d.name, { limit: 1000 });
      if (!fichiers || !fichiers.length) continue;
      const recent = fichiers.some((f) => !f.created_at || new Date(f.created_at).getTime() > limite);
      if (recent) continue;
      const { error } = await sb.storage.from(BUCKET).remove(fichiers.map((f) => `${d.name}/${f.name}`));
      if (!error) nb++;
    }
  } catch (_e) { /* au mieux */ }
  return nb;
}

// Envoi : relit le fichier final assemblé par assembler(), l'envoie en UN SEUL e-mail, puis vide le dossier du lot.
async function envoyerLot(lot: string): Promise<Response> {
  const { data: liste, error } = await sb.storage.from(BUCKET).list(lot, { limit: 1000 });
  if (error) return json({ erreur: `Lecture du bucket ${BUCKET} impossible : ${error.message}` }, 500);
  const bin = await sb.storage.from(BUCKET).download(`${lot}/_final.bin`);
  const inf = await sb.storage.from(BUCKET).download(`${lot}/_final.json`);
  if (!bin.data || !inf.data) return json({ erreur: 'Fichier final absent : lancer d\'abord ?assembler=1.' }, 404);
  const bilan = JSON.parse(await inf.data.text());
  const octets = new Uint8Array(await bin.data.arrayBuffer());
  const incomplet = bilan.attendu > 0 && bilan.morceaux < bilan.attendu;
  const erreurs: string[] = bilan.erreurs || [];
  const date = new Date().toISOString().split('T')[0];
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#222;line-height:1.6">
    Sauvegarde hebdomadaire automatique de la base Koala Kids (fichier unique).<br>
    ${bilan.tables} tables, ${bilan.lignes} lignes au total, ${bilan.morceaux} morceau(x) assemblé(s).<br>
    ${MENTION_CHIFFREE(!!bilan.chiffree)}
    ${incomplet ? `<br><b style="color:#b00">SAUVEGARDE INCOMPLÈTE : ${bilan.morceaux} morceau(x) sur ${bilan.attendu} attendus (voir le journal GitHub Actions).</b>` : ''}
    ${erreurs.length ? `<br><b style="color:#b00">${erreurs.length} erreur(s) :</b> ${erreurs.slice(0, 10).map((e) => String(e).replace(/</g, '&lt;')).join('<br>')}` : ''}
    ${PIED}
  </div>`;
  const echec = await envoyerMailGros(html, `sauvegarde-koalakids-${date}.json.gz${bilan.chiffree ? '.enc' : ''}`, octets);
  if (echec) return echec; // le fichier reste dans le bucket : l'envoi peut être relancé
  await sb.storage.from(BUCKET).remove((liste ?? []).map((f) => `${lot}/${f.name}`));
  const purges = await purgerAnciensLots(lot);
  return json({ ok: true, envoye: true, lots_anciens_purges: purges, morceaux: bilan.morceaux, attendu: bilan.attendu, tables: bilan.tables, lignes: bilan.lignes, chiffree: bilan.chiffree, taille_ko: Math.round(octets.length / 1024), erreurs }, 200);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok');
  if (req.method !== 'POST') return json({ erreur: 'Méthode non autorisée' }, 405);

  const secret = Deno.env.get('BACKUP_TRIGGER_SECRET');
  if (!secret || req.headers.get('x-backup-secret') !== secret) {
    return json({ erreur: 'Non autorisé' }, 401);
  }

  // La sauvegarde est découpée en plusieurs appels (?partie=1&sur=4) : chaque appel
  // ne traite qu'une partie des tables, pour rester sous la limite de CPU des
  // fonctions Supabase (HTTP 546 « CPU Time exceeded » avec un seul appel).
  //   - avec ?lot=<id> : le morceau est déposé dans le bucket `sauvegardes-tmp` (pas d'e-mail) ;
  //     ?assembler=1&lot=<id>&attendu=<n> les assemble et chiffre (fichier final dans le bucket), puis ?envoyer=1&lot=<id> envoie UN SEUL e-mail.
  //   - sans `lot` : ancien comportement, un e-mail par appel.
  const url = new URL(req.url);
  const lot = (url.searchParams.get('lot') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
  if (url.searchParams.get('envoyer')) {
    if (!lot) return json({ erreur: 'Paramètre lot manquant' }, 400);
    return await envoyerLot(lot);
  }
  if (url.searchParams.get('assembler')) {
    if (!lot) return json({ erreur: 'Paramètre lot manquant' }, 400);
    return await assembler(lot, parseInt(url.searchParams.get('attendu') || '0', 10) || 0);
  }
  const sur = Math.min(Math.max(parseInt(url.searchParams.get('sur') || '1', 10) || 1, 1), 20);
  const partie = Math.min(Math.max(parseInt(url.searchParams.get('partie') || '1', 10) || 1, 1), sur);
  // ?table=<lourde>&de=0&a=10000 : une tranche d'une table lourde (voir LOURDES).
  const tableLourde = url.searchParams.get('table') || '';
  if (tableLourde && !LOURDES.includes(tableLourde)) return json({ erreur: 'Table non prévue' }, 400);
  const de = Math.max(parseInt(url.searchParams.get('de') || '0', 10) || 0, 0);
  const a = Math.max(parseInt(url.searchParams.get('a') || '', 10) || Infinity, de + 1);
  const legeres = TABLES.filter((t) => !LOURDES.includes(t));
  const tablesDeLAppel = tableLourde ? [tableLourde] : legeres.filter((_, i) => i % sur === partie - 1);
  const suffixe = tableLourde
    ? ` (${tableLourde} ${de}-${a === Infinity ? 'fin' : a})`
    : sur > 1 ? ` (partie ${partie}/${sur})` : '';
  const nomPartie = tableLourde ? `-${tableLourde}-${de}` : sur > 1 ? `-p${partie}sur${sur}` : '';

  const dump: Record<string, unknown[]> = {};
  const erreurs: string[] = [];

  for (const table of tablesDeLAppel) {
    try {
      dump[table] = tableLourde ? await dumpTable(table, de, a) : await dumpTable(table);
    } catch (e) {
      // Une table absente ou en erreur ne doit pas empêcher la sauvegarde
      // du reste — on la signale et on continue.
      erreurs.push(String(e));
    }
  }

  const payload = { version: '1.0', partie, sur, exportedAt: new Date().toISOString(), erreurs, tables: dump };
  const nbTables = Object.keys(dump).length;
  const nbLignes = Object.values(dump).reduce((n, rows) => n + rows.length, 0);

  // --- Mode lot : on dépose le morceau (gzip, une ligne JSON) et on s'arrête là. ---
  if (lot) {
    const nom = tableLourde ? `${tableLourde}-${String(de).padStart(9, '0')}` : `p${String(partie).padStart(2, '0')}sur${sur}`;
    try {
      const gz = await gzipOctets(JSON.stringify(payload) + '\n');
      const meta = JSON.stringify({ tables: nbTables, lignes: nbLignes, erreurs });
      const r1 = await sb.storage.from(BUCKET).upload(`${lot}/${nom}.json.gz`, gz, { contentType: 'application/gzip', upsert: true });
      if (r1.error) return json({ erreur: `Dépôt du morceau impossible : ${r1.error.message} (sql/sauvegarde_bucket_temporaire.sql appliqué ?)` }, 500);
      const r2 = await sb.storage.from(BUCKET).upload(`${lot}/${nom}.meta.json`, meta, { contentType: 'application/json', upsert: true });
      if (r2.error) return json({ erreur: `Dépôt des métadonnées impossible : ${r2.error.message}` }, 500);
      return json({ ok: true, lot, morceau: nom, partie, sur, table: tableLourde || undefined, tables: nbTables, lignes: nbLignes, taille_ko: Math.round(gz.length / 1024), erreurs }, 200);
    } catch (e) {
      return json({ erreur: `Échec de compression ou de dépôt : ${e}` }, 500);
    }
  }

  // --- Ancien mode : un e-mail par appel. ---
  const date = new Date().toISOString().split('T')[0];
  let attachmentB64: string;
  const phrase = Deno.env.get('BACKUP_ENCRYPTION_KEY') || '';
  const chiffree = phrase.length >= 16;
  try {
    const gz = await gzipOctets(JSON.stringify(payload));
    attachmentB64 = base64Gros(chiffree ? await chiffrer(gz, phrase) : gz);
  } catch (e) {
    return json({ erreur: `Échec de compression ou de chiffrement : ${e}` }, 500);
  }
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#222;line-height:1.6">
    Sauvegarde hebdomadaire automatique de la base Koala Kids${suffixe}.<br>
    ${nbTables} tables, ${nbLignes} lignes au total.<br>
    ${MENTION_CHIFFREE(chiffree)}
    ${erreurs.length ? `<br><b style="color:#b00">${erreurs.length} table(s) en erreur (voir pièce jointe, champ "erreurs").</b>` : ''}
    ${PIED}
  </div>`;
  const echec = await envoyerMail(html, `sauvegarde-koalakids-${date}${nomPartie}.json.gz${chiffree ? '.enc' : ''}`, attachmentB64);
  if (echec) return echec;
  return json({ ok: true, partie, sur, table: tableLourde || undefined, tables: nbTables, lignes: nbLignes, chiffree, taille_ko: Math.round(attachmentB64.length * 0.75 / 1024), erreurs }, 200);
});
