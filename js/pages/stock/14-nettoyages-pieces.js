// ─── NETTOYAGE PIÈCE PAR PIÈCE — plan cliquable de la crèche (préfixe np) ────
// Complète 10-nettoyages.js : chaque ligne du plan de nettoyage peut être rattachée à une
// pièce (nettoyage_plan.piece_id). Les pièces (nettoyage_pieces) sont dessinées sur le plan
// de la crèche (nettoyage_plans_images, bucket privé nettoyage-plans), voir
// sql/nettoyage_pieces.sql. Les lignes sans pièce restent visibles sous « Non classé ».
// Direction et référent(e)s dessinent les pièces ; le plan lui-même est importé par la direction.

const NP_BUCKET = 'nettoyage-plans';
let NP_OK = false;            // tables nettoyage_pieces / nettoyage_plans_images présentes
let NP_PIECES = [], NP_IMAGE = null;
let NP_URL = null, NP_URL_CHEMIN = null, NP_URL_EXPIRE = 0;
let NP_SEL = null;            // pièce affichée (id), 'none' = non classé
let NP_EDITION = false;       // mode « Paramétrer »
let NP_DESSIN = null;         // { id, pts:[[x,y]…], cercle?, c? } pendant le tracé d'une zone (cercle : centre c puis point du bord)
let NP_PLIES = {};            // groupes de fréquence repliés / dépliés à la main (clé pièce|fréquence)
let NP_VUE = 'pieces';        // 'pieces' | 'liste'

// Pièces proposées à l'ajout, avec leurs lignes de plan : [type, libellé, fréquence, méthode]
const NP_MODELES = [
  { nom: 'Espace de vie', icone: '🧸', l: [
    ['espace', 'Tables et chaises (après chaque repas)', 'apres_usage', 'Nettoyage, désinfection, rinçage'],
    ['espace', 'Sols', 'quotidien', 'Balayage humide puis lavage'],
    ['espace', 'Poignées, interrupteurs, barrières', 'quotidien', 'Lingette désinfectante'],
    ['espace', 'Chaises hautes (démontage et lavage)', 'hebdomadaire', 'Eau chaude et détergent'],
    ['espace', 'Vitres', 'mensuel', 'Nettoyant vitres']] },
  { nom: 'Dortoir', icone: '😴', l: [
    ['espace', 'Sols et surfaces', 'quotidien', 'Aspirateur ou balayage humide'],
    ['espace', 'Aération de la pièce', 'quotidien', '10 minutes, fenêtres ouvertes'],
    ['espace', 'Armatures des lits', 'hebdomadaire', 'Détergent-désinfectant'],
    ['espace', 'Draps et couvertures', 'hebdomadaire', 'Lavés à 60 °C'],
    ['espace', 'Matelas', 'mensuel', 'Désinfection des housses']] },
  { nom: 'Salle de change', icone: '🚼', l: [
    ['espace', 'Table à langer', 'apres_usage', 'Détergent-désinfectant après chaque change'],
    ['espace', 'WC et lavabo', 'quotidien', 'Détergent-désinfectant'],
    ['espace', 'Sols', 'quotidien', 'Balayage humide puis lavage'],
    ['espace', 'Poubelle à couches', 'quotidien', 'Vidage, lavage du bac au besoin'],
    ['espace', 'Murs et faïence', 'mensuel', 'Détergent-désinfectant']] },
  { nom: 'Cuisine et biberonnerie', icone: '🍽️', l: [
    ['espace', 'Plan de travail et évier', 'apres_usage', 'Détergent-désinfectant, rinçage'],
    ['espace', 'Plan de préparation des biberons', 'apres_usage', 'Détergent-désinfectant avant et après chaque préparation'],
    ['espace', 'Lavage des biberons et tétines', 'apres_usage', 'Goupillon, eau chaude et détergent, rinçage, séchage'],
    ['espace', 'Chauffe-biberon', 'quotidien', 'Débrancher, laisser refroidir, vider l’eau, nettoyer l’extérieur'],
    ['espace', 'Sols', 'quotidien', 'Balayage humide puis lavage'],
    ['espace', 'Poubelle', 'quotidien', 'Vidage, lavage du bac'],
    ['espace', 'Réfrigérateur (intérieur)', 'hebdomadaire', 'Détergent-désinfectant, séchage'],
    ['espace', 'Four et lave-vaisselle', 'hebdomadaire', 'Détergent dégraissant']] },
  { nom: 'Buanderie', icone: '🧺', l: [
    ['espace', 'Filtre du sèche-linge', 'quotidien', 'Vider le filtre à peluches'],
    ['espace', 'Plan de pliage', 'quotidien', 'Lingette désinfectante'],
    ['espace', 'Machine à laver (joint, bac à lessive)', 'hebdomadaire', 'Chiffon et désinfectant'],
    ['espace', 'Sols', 'hebdomadaire', 'Balayage humide puis lavage'],
    ['espace', 'Cycle d’entretien de la machine à vide', 'mensuel', '60 °C ou plus, sans linge']] },
  { nom: 'WC', icone: '🚻', l: [
    ['espace', 'WC et lavabo', 'quotidien', 'Détergent-désinfectant'],
    ['espace', 'Sols', 'quotidien', 'Balayage humide puis lavage'],
    ['espace', 'Poubelle', 'quotidien', 'Vidage']] },
  { nom: 'Accueil', icone: '🚪', l: [
    ['espace', 'Sols', 'quotidien', 'Balayage humide puis lavage'],
    ['espace', 'Poignées et portillons', 'quotidien', 'Lingette désinfectante'],
    ['espace', 'Casiers enfants', 'hebdomadaire', 'Chiffon et détergent']] },
  { nom: 'Vestiaire du personnel', icone: '🧥', l: [
    ['espace', 'Sols', 'quotidien', 'Balayage humide puis lavage'],
    ['espace', 'Table et chaises du personnel', 'quotidien', 'Détergent-désinfectant, séchage'],
    ['espace', 'Casiers', 'hebdomadaire', 'Chiffon et détergent']] },
  { nom: 'Bureau', icone: '💼', l: [
    ['espace', 'Surfaces et téléphone', 'hebdomadaire', 'Lingette'],
    ['espace', 'Sols', 'hebdomadaire', 'Balayage humide puis lavage']] },
  { nom: 'Espace motricité', icone: '🤸', l: [
    ['espace', 'Sols', 'quotidien', 'Balayage humide puis lavage'],
    ['jeux', 'Tapis et modules de motricité', 'quotidien', 'Surfaces lavables, séchage'],
    ['espace', 'Baies vitrées', 'mensuel', 'Nettoyant vitres']] },
  { nom: 'Jardin / extérieur', icone: '🌳', l: [
    ['espace', 'Contrôle de la propreté avant la sortie des enfants', 'quotidien', 'Déchets, objets dangereux, état du sol'],
    ['espace', 'Balayage et évacuation des déchets', 'hebdomadaire', 'Balai, bac à déchets'],
    ['espace', 'Mobilier extérieur (bancs, tables)', 'hebdomadaire', 'Eau et détergent doux, séchage']] }
];

function npPeutDessiner() { return typeof nettPeutGerer === 'function' && nettPeutGerer(); }

// ── Chargement (appelé par nettCharger) ───────────────────────────────────
async function npCharger(creche) {
  const c = encodeURIComponent(creche);
  const [pieces, img] = await Promise.all([
    sbGet('nettoyage_pieces', `select=*&creche=eq.${c}&actif=eq.true&order=ordre.asc,nom.asc`).catch(() => null),
    sbGet('nettoyage_plans_images', `select=*&creche=eq.${c}&order=created_at.desc&limit=1`).catch(() => null)
  ]);
  NP_OK = Array.isArray(pieces);
  NP_PIECES = NP_OK ? pieces : [];
  NP_IMAGE = Array.isArray(img) && img.length ? img[0] : null;
  if (NP_SEL && NP_SEL !== 'none' && !NP_PIECES.some(p => p.id === NP_SEL)) NP_SEL = null;
  if (!NP_SEL && NP_PIECES.length) NP_SEL = NP_PIECES[0].id;
  NP_VUE = NP_VUE === 'prop' ? 'prop' : (NP_OK && (NP_PIECES.length || npPeutDessiner()) ? NP_VUE : 'liste');
}

async function npUrlPlan() {
  if (!NP_IMAGE) return null;
  if (NP_URL && NP_URL_CHEMIN === NP_IMAGE.image_path && Date.now() < NP_URL_EXPIRE) return NP_URL;
  const r = await sbFetchAuth(`${SUPA_URL}/storage/v1/object/sign/${NP_BUCKET}/${NP_IMAGE.image_path}`, {
    method: 'POST', headers: { ...SUPA_HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 3600 })
  });
  const j = r.ok ? await r.json() : null;
  if (!j || !j.signedURL) throw new Error('plan indisponible');
  NP_URL = `${SUPA_URL}/storage/v1${j.signedURL}`; NP_URL_CHEMIN = NP_IMAGE.image_path; NP_URL_EXPIRE = Date.now() + 3000 * 1000;
  return NP_URL;
}

// ── Calculs ───────────────────────────────────────────────────────────────
function npLignes(pieceId) {
  return NETT_PLAN.filter(p => pieceId === 'none' ? !p.piece_id || !NP_PIECES.some(x => x.id === p.piece_id) : p.piece_id === pieceId);
}
// ok = tout est noté, afaire = reste à faire, vide = aucune ligne à fréquence fixe
function npEtat(pieceId) {
  const suivies = npLignes(pieceId).filter(p => p.frequence !== 'apres_usage');
  if (!suivies.length) return 'vide';
  const st = suivies.map(p => nettStatut(p).code).filter(c => c !== 'repos');
  return st.every(c => c === 'ok') ? 'ok' : 'afaire';
}
function npCompte(pieceId) {
  const s = npLignes(pieceId).filter(p => p.frequence !== 'apres_usage');
  const faits = s.filter(p => nettStatut(p).code !== 'afaire').length;
  return { faits, total: s.length };
}
const NP_COULEUR = { ok: ['#1f9d5c', 'rgba(31,157,92,.28)'], afaire: ['#f08a24', 'rgba(240,138,36,.26)'], vide: ['#8a8f98', 'rgba(138,143,152,.18)'] };
function npCentre(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

// ── Affichage ─────────────────────────────────────────────────────────────
function npOnglets() {
  const b = (v, t) => `<button class="btn ${NP_VUE === v ? 'btn-primary' : 'btn-secondary'} btn-sm" onclick="npVue('${v}')">${t}</button>`;
  const avecPieces = NP_OK && (NP_PIECES.length || npPeutDessiner());
  const avecProp = typeof nlpOk === 'function' && nlpOk();
  const aFaire = avecProp ? nlpAFaire() : 0;
  return `<div style="padding:0 20px 12px;display:flex;gap:8px;flex-wrap:wrap">${avecPieces ? b('pieces', '🗺️ Par pièce') : ''}${b('liste', '📋 Par fréquence')}${avecProp ? b('prop', '🧸 Matériel des propositions' + (aFaire ? ' (' + aFaire + ')' : '')) : ''}</div>`
    + (avecProp ? nlpBandeauHtml() : '');
}
function npVue(v) { NP_VUE = v; NP_DESSIN = null; renderNettoyages(); }

function npPlanSvg() {
  return NP_PIECES.filter(p => p.zone && p.zone.p && p.zone.p.length >= 3).map(p => {
    const [trait, fond] = NP_COULEUR[npEtat(p.id)];
    const pts = p.zone.p.map(q => q[0] + ',' + q[1]).join(' ');
    return `<polygon points="${pts}" fill="${fond}" stroke="${trait}" stroke-width="${p.id === NP_SEL ? 4 : 2}" vector-effect="non-scaling-stroke" style="cursor:pointer" onclick="npChoisir('${p.id}')"></polygon>`;
  }).join('');
}
// Position de l'étiquette : choisie (zone.l) ou centre de la zone
function npPosEtiquette(p) {
  const l = p.zone && p.zone.l;
  return Array.isArray(l) && l.length === 2 && l.every(v => typeof v === 'number') ? l : npCentre(p.zone.p);
}
let NP_GLISSE = null;
function npGlisserDebut(ev, id) {
  const plan = document.getElementById('np-plan'), el = ev.currentTarget;
  if (!plan) return;
  ev.preventDefault(); ev.stopPropagation();
  NP_GLISSE = { id, el, plan, pos: null };
  try { el.setPointerCapture(ev.pointerId); } catch (e) {}
  el.onpointermove = npGlisserBouge; el.onpointerup = el.onpointercancel = npGlisserFin;
}
function npGlisserBouge(ev) {
  const g = NP_GLISSE; if (!g) return;
  const r = g.plan.getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
  g.pos = [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
  g.el.style.left = g.pos[0] * 100 + '%'; g.el.style.top = g.pos[1] * 100 + '%';
}
async function npGlisserFin() {
  const g = NP_GLISSE; NP_GLISSE = null;
  if (!g || !g.pos) return;
  await npEnregistrerEtiquette(g.id, g.pos);
}
async function npEnregistrerEtiquette(id, pos) {
  const p = NP_PIECES.find(x => x.id === id); if (!p || !p.zone) return;
  const zone = Object.assign({}, p.zone);
  if (pos) zone.l = pos; else delete zone.l;
  try {
    const r = await sbUpdate('nettoyage_pieces', id, { zone });
    if (!r || !r.length) throw new Error('refusé (droits insuffisants)');
    p.zone = zone; renderNettoyages();
  } catch (e) { showNotif('⚠ Nom non déplacé : ' + (e.message || e)); renderNettoyages(); }
}
function npRecentrerEtiquette(id) { npEnregistrerEtiquette(id, null); }
function npEtiquettes() {
  return NP_PIECES.filter(p => p.zone && p.zone.p && p.zone.p.length >= 3).map(p => {
    const c = npPosEtiquette(p), k = npCompte(p.id), etat = npEtat(p.id);
    const glisse = NP_EDITION && npPeutDessiner();
    return `<div class="np-lab ${p.id === NP_SEL ? 'np-lab-sel' : ''} ${glisse ? 'np-lab-glisse' : ''}" data-id="${p.id}" style="left:${c[0] * 100}%;top:${c[1] * 100}%" ${glisse ? `onpointerdown="npGlisserDebut(event,'${p.id}')"` : ''}>
      <span class="np-lab-ico">${npEsc(p.icone)}</span><b>${npEsc(p.nom)}</b>
      ${k.total ? `<span class="np-lab-n" style="color:${NP_COULEUR[etat][0]}">${k.faits}/${k.total}</span>` : ''}</div>`;
  }).join('');
}
function npEsc(s) { return typeof nettEsc === 'function' ? nettEsc(s) : String(s == null ? '' : s); }

async function npRenduPieces(box) {
  let plan = '';
  if (!NP_IMAGE) {
    plan = `<div class="nett-vide" style="margin:0">Le plan de cette crèche n’est pas encore importé.
      ${nettEstDirection() ? '<br><button class="btn btn-primary" style="margin-top:12px" onclick="npChoisirPlan()">📎 Importer le plan (image ou PDF)</button>'
        : '<br>La direction doit d’abord l’importer.'}</div>`;
  } else {
    let url = null;
    try { url = await npUrlPlan(); } catch (e) { plan = `<div class="nett-vide" style="margin:0">Plan indisponible : ${npEsc(e.message)}</div>`; }
    if (url) {
      const trace = NP_DESSIN ? `<polyline points="${NP_DESSIN.pts.map(q => q.join(',')).join(' ')}" fill="rgba(14,116,224,.18)" stroke="#0e74e0" stroke-width="3" vector-effect="non-scaling-stroke"></polyline>`
        + (NP_DESSIN.cercle ? '' : NP_DESSIN.pts.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="0.006" fill="#0e74e0"></circle>`).join(''))
        + (NP_DESSIN.c ? `<circle cx="${NP_DESSIN.c[0]}" cy="${NP_DESSIN.c[1]}" r="0.006" fill="#0e74e0"></circle><polygon id="np-prev" points="${NP_DESSIN.pts.map(q => q.join(',')).join(' ')}" fill="none"></polygon>` : '') : '';
      plan = `<div class="np-plan ${NP_DESSIN ? 'np-trace' : ''}" id="np-plan">
        <img id="np-img" src="${url}" alt="Plan de la crèche" draggable="false">
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" ${NP_DESSIN ? 'onclick="npClicPlan(event)"' + (NP_DESSIN.cercle ? ' onmousemove="npSurvolCercle(event)"' : '') : ''}>${NP_DESSIN ? '' : npPlanSvg()}${trace}</svg>
        ${NP_DESSIN ? '' : npEtiquettes()}</div>
        <div class="np-legende"><span><i style="background:#f08a24"></i>Reste à faire</span><span><i style="background:#1f9d5c"></i>À jour</span><span><i style="background:#8a8f98"></i>Aucune ligne à suivre</span></div>`;
    }
  }
  const bandeau = NP_DESSIN
    ? `<div class="nett-resume nett-resume-alerte" style="margin:0 0 10px">✏️ Tracé de « ${npEsc((NP_PIECES.find(p => p.id === NP_DESSIN.id) || {}).nom)} » : ${NP_DESSIN.cercle ? (NP_DESSIN.pts.length ? 'cercle tracé : validez, ou cliquez un autre centre pour recommencer.' : NP_DESSIN.c ? 'cliquez maintenant un point du bord du cercle.' : 'cliquez le centre du cercle.') : `cliquez sur les angles de la pièce (${NP_DESSIN.pts.length} point${NP_DESSIN.pts.length > 1 ? 's' : ''}).`}
        <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-primary btn-sm" onclick="npValiderTrace()" ${NP_DESSIN.pts.length < 3 ? 'disabled' : ''}>✓ Valider</button>
          <button class="btn btn-secondary btn-sm" onclick="npAnnulerPoint()" ${NP_DESSIN.pts.length || NP_DESSIN.c ? '' : 'disabled'}>${NP_DESSIN.cercle ? '↶ Recommencer' : '↶ Retirer le dernier point'}</button>
          <button class="btn btn-secondary btn-sm" onclick="npAnnulerTrace()">Annuler</button></div></div>` : '';
  return `<div class="np-grille"><div>${bandeau}${plan}</div><div id="np-panneau"><div class="np-scroll">${npPanneau()}</div></div></div>`;
}

function npPanneau() {
  if (NP_EDITION && npPeutDessiner()) return npPanneauEdition();
  const choix = NP_PIECES.concat(npLignes('none').length ? [{ id: 'none', nom: 'Non classé', icone: '📌' }] : []);
  if (!choix.length) return '<div class="nett-vide" style="margin:0">Aucune pièce pour l’instant.' + (npPeutDessiner() ? '<br><button class="btn btn-primary" style="margin-top:12px" onclick="npEdition(true)">⚙️ Paramétrer les pièces</button>' : '') + '</div>';
  const cur = choix.find(p => p.id === NP_SEL) || choix[0];
  const lignes = npLignes(cur.id);
  const puces = choix.map(p => `<button class="np-puce ${p.id === cur.id ? 'on' : ''}" onclick="npChoisir('${p.id}')">${npEsc(p.icone)} ${npEsc(p.nom)}</button>`).join('');
  const k = npCompte(cur.id);
  // Groupes par fréquence repliables : un groupe entièrement à jour se range tout seul.
  const parFreq = Object.keys(NETT_FREQ).map(fq => {
    const l = lignes.filter(p => p.frequence === fq);
    if (!l.length) return '';
    const aFaire = l.filter(p => nettStatut(p).code === 'afaire').length;
    const cle = cur.id + '|' + fq;
    const ouvert = cle in NP_PLIES ? NP_PLIES[cle] : (aFaire > 0 || l.some(p => nettStatut(p).code !== 'ok'));
    return `<details class="np-freq" ${ouvert ? 'open' : ''}>
      <summary onclick="NP_PLIES['${cle}']=!this.parentNode.open"><span>${NETT_FREQ[fq]} <span class="np-freq-n">(${l.length})</span></span>${aFaire ? `<span class="badge badge-amber">${aFaire} à faire</span>` : '<span class="badge badge-green">✓ à jour</span>'}</summary>
      ${l.map(x => nettLigneHtml(x, true)).join('')}</details>`;
  }).join('');
  return `<div class="np-puces">${puces}</div>
    <div class="nett-groupe-titre" style="margin:12px 0 4px">${npEsc(cur.icone)} ${npEsc(cur.nom)}${k.total ? ` <span style="font-weight:600;color:var(--ink3);font-size:12.5px">· ${k.faits}/${k.total} à jour</span>` : ''}</div>
    ${parFreq || '<div class="nett-vide" style="margin:0">Aucune ligne de nettoyage pour cette pièce.</div>'}
    ${npPeutDessiner() ? `<div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">
      ${cur.id !== 'none' ? `<button class="btn btn-secondary btn-sm" onclick="nettOuvrirPlan(null,'${cur.id}')">+ Ajouter une ligne à cette pièce</button>` : ''}
      <button class="btn btn-secondary btn-sm" onclick="npEdition(true)">⚙️ Paramétrer les pièces et le plan</button>
      ${cur.id !== 'none' ? `<button class="btn btn-secondary btn-sm" onclick="npAffichettes('${cur.id}')">🖨️ Affichette QR</button>` : ''}</div>` : ''}`;
}

function npPanneauEdition() {
  const lignes = NP_PIECES.map((p, i) => `<div class="nett-ligne" style="padding:8px 10px">
      <div class="nett-nom" style="flex:1 1 140px;min-width:120px"><b>${npEsc(p.icone)} ${npEsc(p.nom)}</b>
        <div class="nett-methode">${p.zone && p.zone.p ? '✓ dessinée sur le plan' : '⚠ pas encore dessinée'} · ${npLignes(p.id).length} ligne${npLignes(p.id).length > 1 ? 's' : ''}</div></div>
      <div class="nett-actions">
        <button class="btn btn-secondary btn-sm" title="Monter" onclick="npDeplacer('${p.id}',-1)" ${i ? '' : 'disabled'}>↑</button>
        <button class="btn btn-secondary btn-sm" title="Descendre" onclick="npDeplacer('${p.id}',1)" ${i < NP_PIECES.length - 1 ? '' : 'disabled'}>↓</button>
        <button class="btn btn-secondary btn-sm" onclick="npDemarrerTrace('${p.id}')" ${NP_IMAGE ? '' : 'disabled'}>✏️ ${p.zone ? 'Redessiner' : 'Dessiner'}</button>
        <button class="btn btn-secondary btn-sm" title="Tracer la zone en cercle : centre, puis un point du bord" onclick="npDemarrerTrace('${p.id}',true)" ${NP_IMAGE ? '' : 'disabled'}>⭕ Cercle</button>
        ${p.zone && p.zone.l ? `<button class="btn btn-secondary btn-sm" title="Remettre le nom au centre de la pièce" onclick="npRecentrerEtiquette('${p.id}')">⌖</button>` : ''}
        <button class="btn btn-secondary btn-sm" title="Imprimer l’affichette QR de cette pièce" onclick="npAffichettes('${p.id}')">🖨️ QR</button>
        <button class="btn ${p.dortoir ? 'btn-primary' : 'btn-secondary'} btn-sm" title="Dortoir : le QR enregistre un passage de surveillance (toutes les 15 min)" onclick="npDortoir('${p.id}')">😴 ${p.dortoir ? 'Dortoir ✓' : 'Dortoir'}</button>${p.dortoir ? `
        <button class="btn btn-secondary btn-sm" title="Délai maximum entre deux passages de surveillance (5 à 15 min)" onclick="npDortoirDelai('${p.id}')">⏱ ${p.dortoir_delai_min || 15} min</button>` : ''}
        <button class="btn btn-secondary btn-sm" title="Renommer" onclick="npRenommer('${p.id}')">Aa</button>
        <button class="btn btn-secondary btn-sm" title="Retirer la pièce" onclick="npRetirer('${p.id}')">🗑</button></div></div>`).join('');
  const modeles = NP_MODELES.map((m, i) => `<option value="${i}">${m.icone} ${npEsc(m.nom)} (${m.l.length} lignes)</option>`).join('');
  return `<div class="nett-groupe-titre" style="margin-bottom:6px">⚙️ Pièces de la crèche</div>
    ${lignes || '<div class="nett-vide" style="margin:0 0 10px">Aucune pièce : ajoutez-en à partir d’un modèle ci-dessous.</div>'}
    <div class="np-ajout"><select id="np-modele">${modeles}<option value="-1">➕ Pièce vide (à nommer)</option></select>
      <button class="btn btn-primary btn-sm" onclick="npAjouter()">Ajouter la pièce</button></div>
    <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">
      ${nettEstDirection() ? `<button class="btn btn-secondary btn-sm" onclick="npChoisirPlan()">📎 ${NP_IMAGE ? 'Remplacer le plan' : 'Importer le plan'}</button>` : ''}
      <button class="btn btn-secondary btn-sm" onclick="npAffichettes()" ${NP_PIECES.length ? '' : 'disabled'}>🖨️ Affichettes QR (toutes)</button>
      <button class="btn btn-secondary btn-sm" onclick="npEdition(false)">✓ Terminé</button></div>
    <div class="nett-methode" style="margin-top:8px">💡 Pour déplacer le nom d’une pièce, faites-le glisser sur le plan (⌖ le remet au centre).</div>
    <div class="nett-methode" style="margin-top:8px">Chaque ligne du plan de nettoyage se rattache à une pièce depuis sa fiche (✏️, champ « Pièce »). Les lignes sans pièce restent sous « Non classé ».</div>`;
}

// ── Actions ───────────────────────────────────────────────────────────────
function npChoisir(id) { NP_SEL = id; if (!NP_DESSIN) renderNettoyages(); }
function npEdition(on) { NP_EDITION = on; NP_DESSIN = null; renderNettoyages(); }

async function npAjouter() {
  const creche = nettCreche(); if (!creche) return;
  const i = Number(document.getElementById('np-modele').value);
  const m = i >= 0 ? NP_MODELES[i] : null;
  const nom = m ? m.nom : (prompt('Nom de la pièce :') || '').trim();
  if (!nom) return;
  try {
    const base = { creche, nom, icone: m ? m.icone : '🏠', ordre: NP_PIECES.length + 1 };
    let rows;
    if (m && m.nom === 'Dortoir') {   // surveillance du dortoir (sql/dortoir_surveillance.sql) ; sans la colonne, pièce ordinaire
      try { rows = await sbInsert('nettoyage_pieces', Object.assign({ dortoir: true }, base)); } catch (e) { rows = await sbInsert('nettoyage_pieces', base); }
    } else rows = await sbInsert('nettoyage_pieces', base);
    if (!rows || !rows.length) throw new Error('ajout refusé (droits insuffisants)');
    if (m && confirm('Créer aussi les ' + m.l.length + ' lignes de nettoyage proposées pour « ' + nom + ' » ?\nVous pourrez les modifier ensuite.')) {
      await sbInsert('nettoyage_plan', m.l.map((l, k) => ({ creche, type: l[0], libelle: l[1], frequence: l[2], methode: l[3], ordre: NETT_PLAN.length + k + 1, piece_id: rows[0].id })));
    }
    NP_SEL = rows[0].id;
    showNotif('✓ Pièce ajoutée : ' + nom);
    nettRecharger();
  } catch (e) { showNotif('⚠ Pièce non ajoutée : ' + (e.message || e)); }
}
async function npRenommer(id) {
  const p = NP_PIECES.find(x => x.id === id); if (!p) return;
  const nom = (prompt('Nom de la pièce :', p.nom) || '').trim(); if (!nom) return;
  try { const r = await sbUpdate('nettoyage_pieces', id, { nom }); if (!r || !r.length) throw new Error('refusé'); nettRecharger(); }
  catch (e) { showNotif('⚠ Renommage impossible : ' + (e.message || e)); }
}
// Dortoir : le QR de la pièce enregistre un passage de surveillance au lieu d'ouvrir la fiche de nettoyage.
async function npDortoir(id) {
  const p = NP_PIECES.find(x => x.id === id); if (!p) return;
  const on = !p.dortoir;
  if (on && !confirm('« ' + p.nom + ' » devient un dortoir : scanner son QR code enregistrera un passage de surveillance (heure automatique).\nImprimez ensuite l’affichette QR (🖨️ QR) et affichez-la dans le dortoir.')) return;
  try {
    const r = await sbUpdate('nettoyage_pieces', id, { dortoir: on });
    if (!r || !r.length) throw new Error('refusé');
    nettRecharger();
  } catch (e) { showNotif('⚠ Impossible (SQL « dortoir_surveillance » appliqué ?) : ' + (e.message || e)); }
}
// Délai de surveillance du dortoir : 15 min au maximum (règle), réductible jusqu'à 5 min (sql/dortoir_delai.sql).
async function npDortoirDelai(id) {
  const p = NP_PIECES.find(x => x.id === id); if (!p) return;
  const v = prompt('Délai maximum entre deux passages (de 5 à 15 minutes) pour « ' + p.nom + ' » :\nLe compte à rebours, les écarts en rouge et l’alerte de la tablette suivent ce délai.', String(p.dortoir_delai_min || 15));
  if (v === null) return;
  const n = parseInt(v, 10);
  if (!(n >= 5 && n <= 15)) { showNotif('⚠ Saisissez un nombre de minutes entre 5 et 15 (15 = maximum réglementaire).'); return; }
  try {
    const r = await sbUpdate('nettoyage_pieces', id, { dortoir_delai_min: n === 15 ? null : n });
    if (!r || !r.length) throw new Error('refusé');
    nettRecharger();
  } catch (e) { showNotif('⚠ Impossible (SQL « dortoir_delai » appliqué ?) : ' + (e.message || e)); }
}
async function npDeplacer(id, sens) {
  const i = NP_PIECES.findIndex(x => x.id === id), j = i + sens;
  if (i < 0 || j < 0 || j >= NP_PIECES.length) return;
  const a = NP_PIECES[i], b = NP_PIECES[j];
  try {
    await Promise.all([sbUpdate('nettoyage_pieces', a.id, { ordre: j + 1 }), sbUpdate('nettoyage_pieces', b.id, { ordre: i + 1 })]);
    nettRecharger();
  } catch (e) { showNotif('⚠ Déplacement impossible : ' + (e.message || e)); }
}
// La pièce sort de la liste (actif = false) ; ses lignes de plan passent sous « Non classé ».
async function npRetirer(id) {
  const p = NP_PIECES.find(x => x.id === id);
  if (!p || !confirm('Retirer la pièce « ' + p.nom + ' » ?\nSes lignes de nettoyage passent sous « Non classé » ; le registre est conservé.')) return;
  try {
    const r = await sbUpdate('nettoyage_pieces', id, { actif: false });
    if (!r || !r.length) throw new Error('refusé');
    await sbFetchAuth(`${SUPA_URL}/rest/v1/nettoyage_plan?piece_id=eq.${id}`, { method: 'PATCH', headers: SUPA_HEADERS, body: JSON.stringify({ piece_id: null }) });
    NP_SEL = null; nettRecharger();
  } catch (e) { showNotif('⚠ Retrait impossible : ' + (e.message || e)); }
}

// Tracé d'une zone : angles cliqués sur le plan, coordonnées relatives (0-1) de l'image.
function npDemarrerTrace(id, cercle) { NP_DESSIN = { id, pts: [], cercle: !!cercle, c: null }; NP_EDITION = true; renderNettoyages(); }
function npClicPlan(ev) {
  if (!NP_DESSIN) return;
  const r = document.getElementById('np-img').getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
  if (NP_DESSIN.cercle) {
    // 1er clic = centre, 2e = point du bord ; un clic de plus repart d'un nouveau centre
    if (!NP_DESSIN.c || NP_DESSIN.pts.length) { NP_DESSIN.c = [x, y]; NP_DESSIN.pts = []; }
    else NP_DESSIN.pts = npPolyCercle(NP_DESSIN.c, [x, y], r.width, r.height);
    renderNettoyages(); return;
  }
  NP_DESSIN.pts.push([Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000]);
  renderNettoyages();
}
// Cercle réel (rond à l'écran même si l'image n'est pas carrée) approché par 48 côtés, en coordonnées 0-1
function npPolyCercle(c, b, w, h) {
  const R = Math.hypot((b[0] - c[0]) * w, (b[1] - c[1]) * h), pts = [];
  if (R < 4) return pts;
  for (let i = 0; i < 48; i++) {
    const a = i * Math.PI * 2 / 48;
    pts.push([Math.round(Math.min(1, Math.max(0, c[0] + R * Math.cos(a) / w)) * 10000) / 10000, Math.round(Math.min(1, Math.max(0, c[1] + R * Math.sin(a) / h)) * 10000) / 10000]);
  }
  return pts;
}
function npSurvolCercle(ev) {
  const d = NP_DESSIN, prev = document.getElementById('np-prev');
  if (!d || !d.cercle || !d.c || d.pts.length || !prev) return;
  const r = document.getElementById('np-img').getBoundingClientRect();
  const b = [(ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height];
  prev.setAttribute('points', npPolyCercle(d.c, b, r.width, r.height).map(q => q.join(',')).join(' '));
  prev.setAttribute('fill', 'rgba(14,116,224,.18)'); prev.setAttribute('stroke', '#0e74e0'); prev.setAttribute('stroke-width', '3'); prev.setAttribute('vector-effect', 'non-scaling-stroke');
}
function npAnnulerPoint() { if (!NP_DESSIN) return; if (NP_DESSIN.cercle) { NP_DESSIN.pts = []; NP_DESSIN.c = null; } else NP_DESSIN.pts.pop(); renderNettoyages(); }
function npAnnulerTrace() { NP_DESSIN = null; renderNettoyages(); }
async function npValiderTrace() {
  if (!NP_DESSIN || NP_DESSIN.pts.length < 3) return;
  try {
    const r = await sbUpdate('nettoyage_pieces', NP_DESSIN.id, { zone: { t: 'poly', p: NP_DESSIN.pts } });
    if (!r || !r.length) throw new Error('refusé (droits insuffisants)');
    NP_DESSIN = null; showNotif('✓ Zone enregistrée'); nettRecharger();
  } catch (e) { showNotif('⚠ Zone non enregistrée : ' + (e.message || e)); }
}

// ── Import du plan (direction) : image, ou première page d'un PDF ─────────
function npChoisirPlan() {
  let inp = document.getElementById('np-fichier');
  if (!inp) {
    inp = document.createElement('input'); inp.type = 'file'; inp.id = 'np-fichier'; inp.accept = 'image/png,image/jpeg,image/webp,application/pdf'; inp.style.display = 'none';
    inp.onchange = () => { const f = inp.files && inp.files[0]; inp.value = ''; if (f) npEnvoyerPlan(f); };
    document.body.appendChild(inp);
  }
  inp.click();
}
function npCanvasEnBlob(cv) { return new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.9)); }
async function npImageDepuisFichier(f) {
  if (f.type === 'application/pdf') {
    if (window.kkLibs) await window.kkLibs.pret();
    if (!window.pdfjsLib) throw new Error('lecteur PDF indisponible');
    const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
    const page = await pdf.getPage(1);
    const vp0 = page.getViewport({ scale: 1 }), echelle = Math.min(3, 2400 / Math.max(vp0.width, vp0.height));
    const vp = page.getViewport({ scale: echelle });
    const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
    await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    return { blob: await npCanvasEnBlob(cv), type: 'image/jpeg', ext: 'jpg', w: cv.width, h: cv.height };
  }
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('image illisible')); i.src = url; });
    const e = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * e); cv.height = Math.round(img.naturalHeight * e);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return { blob: await npCanvasEnBlob(cv), type: 'image/jpeg', ext: 'jpg', w: cv.width, h: cv.height };
  } finally { URL.revokeObjectURL(url); }
}
// L'organisation n'est pas dans SK_PROFILE (lu avec id, name, role, creche_id seulement) : on la demande à la base.
let NP_ORG = null;
async function npOrg() {
  if (NP_ORG) return NP_ORG;
  if (SK_PROFILE && SK_PROFILE.org_id) return (NP_ORG = SK_PROFILE.org_id);
  try {
    const r = await sbFetchAuth(`${SUPA_URL}/rest/v1/rpc/kk_mon_org`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (r.ok) { const v = await r.json(); if (typeof v === 'string' && v) NP_ORG = v; }
  } catch (e) { /* message ci-dessous */ }
  return NP_ORG;
}
async function npEnvoyerPlan(f) {
  const creche = nettCreche();
  if (!creche) return showNotif('⚠ Choisissez d’abord une crèche.');
  const orgId = await npOrg();
  if (!orgId) return showNotif('⚠ Organisation introuvable.');
  if (f.size > 25 * 1024 * 1024) return showNotif('⚠ Fichier trop lourd (25 Mo maximum).');
  if (NP_IMAGE && NP_PIECES.some(p => p.zone) && !confirm('Remplacer le plan ?\nLes zones déjà dessinées garderont leur position : vérifiez qu’elles tombent bien sur le nouveau plan.')) return;
  try {
    const im = await npImageDepuisFichier(f);
    const chemin = `${orgId}/${creche.replace(/[^a-zA-Z0-9]+/g, '_')}-${Date.now()}.${im.ext}`;
    const r = await sbFetchAuth(`${SUPA_URL}/storage/v1/object/${NP_BUCKET}/${chemin}`, { method: 'POST', headers: { 'Content-Type': im.type }, body: im.blob });
    if (!r.ok) throw new Error('envoi refusé (' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 160) + ')');
    const ligne = { creche, image_path: chemin, largeur: im.w, hauteur: im.h };
    let rows;
    if (NP_IMAGE) rows = await sbUpdate('nettoyage_plans_images', NP_IMAGE.id, ligne);
    else rows = await sbInsert('nettoyage_plans_images', ligne);
    if (!rows || !rows.length) { await sbFetchAuth(`${SUPA_URL}/storage/v1/object/${NP_BUCKET}/${chemin}`, { method: 'DELETE' }).catch(() => {}); throw new Error('refusé (droits insuffisants)'); }
    if (NP_IMAGE) await sbFetchAuth(`${SUPA_URL}/storage/v1/object/${NP_BUCKET}/${NP_IMAGE.image_path}`, { method: 'DELETE' }).catch(() => {});
    NP_URL = null;
    showNotif('✓ Plan importé');
    nettRecharger();
  } catch (e) { showNotif('⚠ Plan non importé : ' + (e.message || e)); }
}

// ── Affichettes QR (une par pièce, à imprimer et afficher dans la pièce) ──────
// Le QR ouvre l'Accès terrain sur la fiche de nettoyage de la pièce (terrain.html?piece=<id>) :
// depuis n'importe quel téléphone : si la crèche a activé le code image, la personne tape ses 4 images (js/terrain-code-image.js, kk_terrain_mode_piece), sinon son compte habituel ; rien de public n'est exposé.
function npLienPiece(id) {
  const base = location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
  return base + 'terrain.html?piece=' + encodeURIComponent(id);
}
function npQrImage(texte) {
  return new Promise((ok, ko) => {
    if (typeof QRCode === 'undefined') return ko(new Error('générateur de QR code indisponible'));
    const div = document.createElement('div'); div.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(div);
    try {
      new QRCode(div, { text: texte, width: 360, height: 360, correctLevel: QRCode.CorrectLevel.M });
      setTimeout(() => {
        const cv = div.querySelector('canvas'), im = div.querySelector('img');
        const src = cv ? cv.toDataURL('image/png') : (im ? im.src : '');
        div.remove(); src ? ok(src) : ko(new Error('QR code non généré'));
      }, 60);
    } catch (e) { div.remove(); ko(e); }
  });
}
async function npAffichettes(id) {
  const liste = id ? NP_PIECES.filter(p => p.id === id) : NP_PIECES;
  if (!liste.length) return showNotif('⚠ Aucune pièce à imprimer.');
  if (window.kkLibs) await window.kkLibs.pret();
  const fen = window.open('', '_blank');
  if (!fen) return showNotif('⚠ Autorisez l’ouverture de fenêtres pour imprimer.');
  try {
    const creche = nettCreche() || '';
    const cartes = [];
    for (const p of liste) {
      const img = await npQrImage(npLienPiece(p.id));
      cartes.push(`<section><div class="ico">${npEsc(p.icone)}</div><h1>${npEsc(p.nom)}</h1><div class="cr">${npEsc(creche)}</div>
        <img src="${img}" alt="QR code">${p.dortoir
          ? '<p class="a">Surveillance du dortoir : à chaque passage</p><p class="b">Scannez ce code (au moins toutes les ' + (p.dortoir_delai_min || 15) + ' minutes), tapez vos 4 images : l’heure du passage s’enregistre automatiquement.</p>'
          : '<p class="a">Nettoyage de cette pièce</p><p class="b">Scannez ce code avec la tablette ou le téléphone de l’équipe, connectez-vous à l’Accès terrain, puis notez ce que vous venez de nettoyer.</p>'}</section>`);
    }
    fen.document.open();
    fen.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Affichettes de nettoyage — ${npEsc(creche)}</title>
      <style>@page{size:A4 portrait;margin:0}*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#222}
      section{width:210mm;height:148.5mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;page-break-inside:avoid;border-bottom:1px dashed #bbb;padding:8mm 16mm}
      section:nth-child(2n){border-bottom:none}.ico{font-size:38px;line-height:1}h1{margin:4px 0 0;font-size:30px}.cr{color:#777;font-size:14px;margin-bottom:8px}
      img{width:62mm;height:62mm}.a{margin:8px 0 2px;font-size:18px;font-weight:700}.b{margin:0;font-size:13px;color:#555;max-width:140mm}
      .pied{position:fixed;bottom:2mm;left:0;right:0;text-align:center;font-size:9px;color:#999}
      @media screen{body{background:#eee}section{background:#fff;margin:10px auto}}</style></head><body>${cartes.join('')}
      <div class="pied">Application créée par David Bucari</div>
      <script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>`);
    fen.document.close();
  } catch (e) { fen.close(); showNotif('⚠ Affichettes non générées : ' + (e.message || e)); }
}
