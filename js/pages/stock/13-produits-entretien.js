// ─── NOMENCLATURE DES PRODUITS D'ENTRETIEN ──────────────────────────────────
// Une liste unique pour toutes les crèches (table produits_entretien, voir
// sql/produits_entretien.sql) : mêmes noms, mêmes usages, mêmes dilutions.
// Pas de gestion de stock ici. La liste est :
//   - proposée dans le registre des nettoyages (Stock › Nettoyages) ;
//   - reprise dans le plan de maîtrise sanitaire (Documents › PMS).
// Lecture : toute l'organisation. Écriture : direction seule.
// Préfixe `pdt` (les scripts de Stock partagent le même espace global).

const PDT_CATEGORIES = {
  detergent: 'Détergent',
  detergent_desinfectant: 'Détergent-désinfectant',
  desinfectant_alimentaire: 'Désinfectant alimentaire',
  vaisselle: 'Vaisselle et biberonnerie',
  lessive: 'Linge et lessive',
  sols: 'Sols',
  vitres: 'Vitres et surfaces',
  sanitaires: 'Sanitaires et détartrage',
  mains: 'Hygiène des mains',
  autre: 'Autre'
};

// Liste de départ proposée à la direction quand la nomenclature est vide :
// [catégorie, nom, usage, dilution, rinçage, contact alimentaire, précautions].
// Noms génériques volontairement : la direction y met la marque et les dosages retenus
// (fiche technique et fiche de données de sécurité du produit).
const PDT_LISTE_TYPE = [
  ['vaisselle', 'Liquide vaisselle', 'Vaisselle, biberons, tétines, jouets lavables', 'Selon l’étiquette du fabricant', true, true, 'Rincer abondamment à l’eau claire'],
  ['detergent_desinfectant', 'Détergent-désinfectant surfaces', 'Tables, plans de change, poignées, tapis et modules lavables', 'Selon l’étiquette du fabricant', true, false, 'Laisser agir le temps de contact indiqué ; hors de portée des enfants'],
  ['desinfectant_alimentaire', 'Désinfectant alimentaire', 'Plan de travail, plats inox, réfrigérateur, sonde, espace repas', 'Selon l’étiquette du fabricant', true, true, 'Produit conforme au contact alimentaire ; rincer si l’étiquette le demande'],
  ['sols', 'Détergent sols', 'Sols des espaces de vie, du dortoir et de la cuisine', 'Selon l’étiquette du fabricant', false, false, 'Sol sec avant le retour des enfants'],
  ['vitres', 'Nettoyant vitres et surfaces', 'Vitres, miroirs, surfaces lisses', 'Prêt à l’emploi', false, false, ''],
  ['sanitaires', 'Détartrant / désinfectant sanitaires', 'WC, lavabos, pots', 'Selon l’étiquette du fabricant', true, false, 'Ne jamais mélanger avec un autre produit ; aérer'],
  ['lessive', 'Lessive', 'Draps, bavoirs, tissus, peluches', 'Selon l’étiquette du fabricant', false, false, 'Draps lavés à 60 °C'],
  ['mains', 'Savon pour les mains', 'Lavage des mains des adultes et des enfants', 'Prêt à l’emploi', true, false, '']
];

let PDT_LISTE = [], PDT_CHARGE = false, PDT_ERREUR = null, PDT_REQ = 0, PDT_EDIT_ID = null;

function pdtEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function pdtEstDirection() {
  return typeof SK_PROFILE !== 'undefined' && SK_PROFILE && SK_PROFILE.role === 'direction';
}
// Texte affiché pour un produit : nom seul (la dilution est dans la fiche).
function pdtNom(id) {
  const p = PDT_LISTE.find(x => x.id === id);
  return p ? p.nom : '';
}

// ── Chargement ────────────────────────────────────────────────────────────
// Appelée par la page (renderProduitsEntretien) et par les Nettoyages (liste des produits proposés).
async function pdtCharger(force) {
  if (PDT_CHARGE && !force) return PDT_LISTE;
  const req = ++PDT_REQ;
  try {
    const rows = await sbGet('produits_entretien', 'select=*&actif=eq.true&order=categorie.asc,ordre.asc,nom.asc');
    if (req !== PDT_REQ) return PDT_LISTE;
    PDT_LISTE = rows; PDT_ERREUR = null; PDT_CHARGE = true;
  } catch (e) {
    if (req !== PDT_REQ) return PDT_LISTE;
    PDT_LISTE = [];
    PDT_ERREUR = /PGRST205|42P01|404/.test(String(e && e.message)) ? 'absent' : String((e && e.message) || 'erreur');
    PDT_CHARGE = true;
  }
  return PDT_LISTE;
}

// ── Affichage ─────────────────────────────────────────────────────────────
function pdtCarteHtml(p) {
  const gestion = pdtEstDirection()
    ? `<div class="nett-actions">
         <button class="btn btn-secondary btn-sm" title="Modifier" onclick="pdtOuvrir('${p.id}')">✏️</button>
         <button class="btn btn-secondary btn-sm" title="Retirer de la nomenclature" onclick="pdtRetirer('${p.id}')">🗑</button>
       </div>` : '';
  // Fiche technique (PDF du fournisseur, bucket privé produits-fiches) : tout le monde l'ouvre, la direction la gère
  const fiche = p.fiche_path
    ? `<button class="btn btn-secondary btn-sm" title="${pdtEsc(p.fiche_nom || 'Fiche technique')}" onclick="pdtOuvrirFiche('${p.id}')">📄 Fiche technique</button>` : '';
  const ficheGestion = pdtEstDirection()
    ? `<button class="btn btn-secondary btn-sm" onclick="pdtChoisirFiche('${p.id}')">${p.fiche_path ? '↻ Remplacer la fiche' : '📎 Joindre la fiche technique'}</button>`
      + (p.fiche_path ? ` <button class="btn btn-secondary btn-sm" title="Retirer la fiche" onclick="pdtRetirerFiche('${p.id}')">✕</button>` : '') : '';
  const infos = [
    p.usage ? `<div><b>Usage :</b> ${pdtEsc(p.usage)}</div>` : '',
    p.dilution ? `<div><b>Dilution / dosage :</b> ${pdtEsc(p.dilution)}</div>` : '',
    `<div><b>Rinçage :</b> ${p.rincage ? 'oui' : 'non'}${p.contact_alimentaire ? ' · <span class="badge badge-green">Contact alimentaire autorisé</span>' : ''}</div>`,
    p.precautions ? `<div><b>Précautions :</b> ${pdtEsc(p.precautions)}</div>` : '',
    p.fournisseur ? `<div><b>Fournisseur / marque :</b> ${pdtEsc(p.fournisseur)}</div>` : '',
    (fiche || ficheGestion) ? `<div style="margin-top:4px;display:flex;gap:6px;flex-wrap:wrap">${fiche}${ficheGestion}</div>` : ''
  ].join('');
  return `<div class="nett-ligne">
    <div class="nett-nom"><b>${pdtEsc(p.nom)}</b> <span class="badge badge-blue">${pdtEsc(p.code)}</span>
      <div class="nett-methode" style="line-height:1.7">${infos}</div></div>
    ${gestion}
  </div>`;
}

async function renderProduitsEntretien() {
  const box = document.getElementById('pdt-contenu');
  if (!box) return;
  if (typeof SK_TOKEN !== 'undefined' && !SK_TOKEN) {
    box.innerHTML = '<div class="nett-vide">Connectez-vous pour consulter la nomenclature.</div>';
    return;
  }
  if (!PDT_CHARGE) {
    box.innerHTML = '<div class="nett-vide">Chargement de la nomenclature…</div>';
    await pdtCharger();
  }
  if (PDT_ERREUR === 'absent') {
    box.innerHTML = '<div class="nett-vide">La nomenclature n’est pas encore activée : le script <b>sql/produits_entretien.sql</b> reste à exécuter dans Supabase (une partie à la fois).</div>';
    return;
  }
  if (PDT_ERREUR) {
    box.innerHTML = `<div class="nett-vide">Lecture impossible : ${pdtEsc(PDT_ERREUR)}<br><button class="btn btn-secondary btn-sm" style="margin-top:10px" onclick="pdtRecharger()">Réessayer</button></div>`;
    return;
  }
  const dir = pdtEstDirection();
  let html = '';
  if (!PDT_LISTE.length) {
    html = `<div class="nett-vide">La nomenclature des produits d’entretien est vide.
      ${dir ? `<br><button class="btn btn-primary" style="margin-top:12px" onclick="pdtChargerListeType()">Charger la liste type (${PDT_LISTE_TYPE.length} produits)</button>
      <button class="btn btn-secondary" style="margin-top:12px" onclick="pdtOuvrir()">+ Ajouter un produit</button>` : '<br>La direction doit d’abord la créer.'}</div>`;
  } else {
    html += `<div style="padding:0 20px 8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <span style="font-size:12.5px;color:var(--ink3)">${PDT_LISTE.length} produit${PDT_LISTE.length > 1 ? 's' : ''} commun${PDT_LISTE.length > 1 ? 's' : ''} à toutes les crèches</span>
      ${dir ? '<button class="btn btn-secondary btn-sm" onclick="pdtOuvrir()">+ Ajouter un produit</button>' : ''}
      <button class="btn btn-secondary btn-sm" onclick="pdtExportCSV()">⬇ Exporter (CSV)</button>
    </div>`;
    Object.keys(PDT_CATEGORIES).forEach(cat => {
      const l = PDT_LISTE.filter(p => p.categorie === cat);
      if (!l.length) return;
      html += `<div class="nett-groupe"><div class="nett-groupe-titre">🧴 ${PDT_CATEGORIES[cat]} (${l.length})</div>${l.map(pdtCarteHtml).join('')}</div>`;
    });
  }
  box.innerHTML = html;
}
function pdtRecharger() { PDT_CHARGE = false; renderProduitsEntretien(); }

// ── Gestion (direction) ───────────────────────────────────────────────────
// Une écriture qui ne touche aucune ligne : soit le produit n'existe plus (liste restée ouverte
// pendant qu'un autre l'a supprimé), soit les droits manquent. On relit la liste pour le savoir.
async function pdtEcritureVide(id) {
  await pdtCharger(true);
  renderProduitsEntretien();
  const existe = PDT_LISTE.some(p => p.id === id);
  return existe
    ? 'modification refusée : seule la direction peut modifier la nomenclature (compte connecté : ' + ((typeof SK_PROFILE !== 'undefined' && SK_PROFILE && SK_PROFILE.role) || 'inconnu') + ')'
    : 'ce produit n’existe plus, la liste vient d’être rechargée';
}
function pdtProchainCode() {
  const n = PDT_LISTE.map(p => /^PE-(\d+)$/.exec(p.code || '')).filter(Boolean).map(m => Number(m[1]));
  return 'PE-' + String((n.length ? Math.max(...n) : 0) + 1).padStart(2, '0');
}
function pdtOuvrir(id) {
  const p = id ? PDT_LISTE.find(x => x.id === id) : null;
  PDT_EDIT_ID = p ? p.id : null;
  document.getElementById('pd-titre').textContent = p ? 'Modifier le produit' : 'Ajouter un produit';
  document.getElementById('pd-nom').value = p ? p.nom : '';
  document.getElementById('pd-cat').value = p ? p.categorie : 'detergent_desinfectant';
  document.getElementById('pd-usage').value = p ? (p.usage || '') : '';
  document.getElementById('pd-dilution').value = p ? (p.dilution || '') : '';
  document.getElementById('pd-rincage').checked = p ? !!p.rincage : true;
  document.getElementById('pd-alim').checked = p ? !!p.contact_alimentaire : false;
  document.getElementById('pd-precautions').value = p ? (p.precautions || '') : '';
  document.getElementById('pd-fournisseur').value = p ? (p.fournisseur || '') : '';
  openModal('produit-entretien');
}
async function pdtEnregistrer() {
  const nom = document.getElementById('pd-nom').value.trim();
  if (!nom) return showNotif('⚠ Indiquez le nom du produit.');
  if (PDT_LISTE.some(p => p.id !== PDT_EDIT_ID && p.nom.toLowerCase() === nom.toLowerCase())) return showNotif('⚠ Ce produit existe déjà dans la nomenclature.');
  const ligne = {
    nom,
    categorie: document.getElementById('pd-cat').value,
    usage: document.getElementById('pd-usage').value.trim() || null,
    dilution: document.getElementById('pd-dilution').value.trim() || null,
    rincage: document.getElementById('pd-rincage').checked,
    contact_alimentaire: document.getElementById('pd-alim').checked,
    precautions: document.getElementById('pd-precautions').value.trim() || null,
    fournisseur: document.getElementById('pd-fournisseur').value.trim() || null
  };
  try {
    if (PDT_EDIT_ID) {
      const rows = await sbUpdate('produits_entretien', PDT_EDIT_ID, ligne);
      if (!rows || !rows.length) { closeModal('modal-produit-entretien'); throw new Error(await pdtEcritureVide(PDT_EDIT_ID)); }
    } else {
      const rows = await sbInsert('produits_entretien', { ...ligne, code: pdtProchainCode(), ordre: PDT_LISTE.length + 1 });
      if (!rows || !rows.length) throw new Error('ajout refusé (droits insuffisants)');
    }
    closeModal('modal-produit-entretien');
    showNotif('✓ Nomenclature mise à jour');
    pdtRecharger();
  } catch (e) { showNotif('⚠ Produit non enregistré : ' + (e.message || e)); }
}
// Le produit n'est pas supprimé : il sort de la nomenclature (actif = false) ;
// le registre des nettoyages garde son nom en texte.
async function pdtRetirer(id) {
  const p = PDT_LISTE.find(x => x.id === id);
  if (!p || !confirm('Retirer « ' + p.nom + ' » de la nomenclature ?\nLes nettoyages déjà notés gardent le nom du produit.')) return;
  try {
    const rows = await sbUpdate('produits_entretien', id, { actif: false });
    if (!rows || !rows.length) throw new Error('modification refusée (droits insuffisants)');
    pdtRecharger();
  } catch (e) { showNotif('⚠ Retrait impossible : ' + (e.message || e)); }
}
async function pdtChargerListeType() {
  if (!confirm('Créer ' + PDT_LISTE_TYPE.length + ' produits types dans la nomenclature commune ?\nVous pourrez les renommer, y mettre vos marques et dosages, ou les retirer.')) return;
  try {
    const rows = await sbInsert('produits_entretien', PDT_LISTE_TYPE.map((l, i) => ({
      code: 'PE-' + String(i + 1).padStart(2, '0'), categorie: l[0], nom: l[1], usage: l[2], dilution: l[3],
      rincage: l[4], contact_alimentaire: l[5], precautions: l[6] || null, ordre: i + 1
    })));
    if (!rows || !rows.length) throw new Error('ajout refusé (droits insuffisants)');
    pdtRecharger();
  } catch (e) { showNotif('⚠ Liste type non créée : ' + (e.message || e)); }
}

function pdtExportCSV() {
  const lignes = [['Code', 'Produit', 'Catégorie', 'Usage', 'Dilution / dosage', 'Rinçage', 'Contact alimentaire', 'Précautions', 'Fournisseur / marque']]
    .concat(PDT_LISTE.map(p => [p.code, p.nom, PDT_CATEGORIES[p.categorie] || p.categorie, p.usage || '', p.dilution || '',
      p.rincage ? 'oui' : 'non', p.contact_alimentaire ? 'oui' : 'non', p.precautions || '', p.fournisseur || '']));
  const csv = '﻿' + lignes.map(l => l.map(v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"').join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'produits_entretien.csv';
  document.body.appendChild(a); a.click(); a.remove();
}

// ── Fiches techniques (PDF) ───────────────────────────────────────────────
// Chemin : <org_id>/<id du produit>-<horodatage>.<ext> dans le bucket privé produits-fiches
// (sql/produits_entretien_fiches.sql). Ouverture par lien signé de 2 minutes.
const PDT_BUCKET = 'produits-fiches';
let PDT_FICHE_ID = null;
function pdtChoisirFiche(id) {
  PDT_FICHE_ID = id;
  let inp = document.getElementById('pdt-fichier');
  if (!inp) {
    inp = document.createElement('input');
    inp.type = 'file'; inp.id = 'pdt-fichier'; inp.style.display = 'none';
    inp.accept = 'application/pdf,image/*';
    inp.onchange = () => { const f = inp.files && inp.files[0]; inp.value = ''; if (f) pdtEnvoyerFiche(PDT_FICHE_ID, f); };
    document.body.appendChild(inp);
  }
  inp.click();
}
async function pdtEnvoyerFiche(id, fichier) {
  const p = PDT_LISTE.find(x => x.id === id);
  if (!p) return;
  if (fichier.size > 15 * 1024 * 1024) return showNotif('⚠ Fichier trop lourd (15 Mo maximum).');
  const ext = (fichier.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf';
  const chemin = `${p.org_id}/${id}-${Date.now()}.${ext}`;
  try {
    const r = await sbFetchAuth(`${SUPA_URL}/storage/v1/object/${PDT_BUCKET}/${chemin}`, {
      method: 'POST', headers: { 'Content-Type': fichier.type || 'application/pdf' }, body: fichier
    });
    if (!r.ok) throw new Error('envoi refusé (' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 160) + ')');
    const rows = await sbUpdate('produits_entretien', id, { fiche_path: chemin, fiche_nom: fichier.name });
    if (!rows || !rows.length) {
      await sbFetchAuth(`${SUPA_URL}/storage/v1/object/${PDT_BUCKET}/${chemin}`, { method: 'DELETE' }).catch(() => {});
      throw new Error(await pdtEcritureVide(id));
    }
    // Ancienne fiche supprimée seulement après le succès du remplacement
    if (p.fiche_path) await sbFetchAuth(`${SUPA_URL}/storage/v1/object/${PDT_BUCKET}/${p.fiche_path}`, { method: 'DELETE' }).catch(() => {});
    showNotif('✓ Fiche technique jointe : ' + p.nom);
    pdtRecharger();
  } catch (e) { showNotif('⚠ Fiche non enregistrée : ' + (e.message || e)); }
}
async function pdtOuvrirFiche(id) {
  const p = PDT_LISTE.find(x => x.id === id);
  if (!p || !p.fiche_path) return;
  const fen = window.open('', '_blank');   // ouverte tout de suite : sinon le navigateur bloque la fenêtre
  try {
    const r = await sbFetchAuth(`${SUPA_URL}/storage/v1/object/sign/${PDT_BUCKET}/${p.fiche_path}`, {
      method: 'POST', headers: { ...SUPA_HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 120 })
    });
    const j = r.ok ? await r.json() : null;
    if (!j || !j.signedURL) throw new Error('lien indisponible');
    const url = `${SUPA_URL}/storage/v1${j.signedURL}`;
    if (fen) fen.location.href = url; else window.location.href = url;
  } catch (e) { if (fen) fen.close(); showNotif('⚠ Ouverture impossible : ' + (e.message || e)); }
}
async function pdtRetirerFiche(id) {
  const p = PDT_LISTE.find(x => x.id === id);
  if (!p || !p.fiche_path || !confirm('Retirer la fiche technique de « ' + p.nom + ' » ?')) return;
  try {
    const rows = await sbUpdate('produits_entretien', id, { fiche_path: null, fiche_nom: null });
    if (!rows || !rows.length) throw new Error('modification refusée (droits insuffisants)');
    await sbFetchAuth(`${SUPA_URL}/storage/v1/object/${PDT_BUCKET}/${p.fiche_path}`, { method: 'DELETE' }).catch(() => {});
    pdtRecharger();
  } catch (e) { showNotif('⚠ Retrait impossible : ' + (e.message || e)); }
}
