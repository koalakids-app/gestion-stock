// ─── NETTOYAGES › MATÉRIEL DES PROPOSITIONS LUDIQUES (préfixe nlp) ───────────
// Vue « 🧸 Matériel des propositions » de Stock › Nettoyages : le matériel des
// propositions placées au planning de la Ludothèque se nettoie selon le nombre
// d'usages (et un délai maximum) ; une épidémie déclarée resserre les seuils et
// renforce d'un cran les lignes à fréquence fixe du plan (jeux et espaces).
// Logique commune : js/nettoyage-ludique.js. Tables : sql/nettoyage_propositions_ludiques.sql
// (à appliquer à la main) ; sans lui la vue n'apparaît pas et le plan reste comme avant.
// Chargé après 10-nettoyages.js et 14-nettoyages-pieces.js, qui l'appellent.

let NLP = null;            // données de la crèche affichée (nlCharger)
let NLP_FAIT_ID = null;    // proposition en cours dans la fenêtre « Noter un nettoyage »
let NLP_TOUTES = null;     // propositions de l'organisation (choix d'une dérogation)
const NLP_ENVOI = {};

function nlpOk() { return !!(NLP && NLP.ok && NLP.creche === nettCreche()); }
async function nlpCharger(creche) {
  try { NLP = await nlCharger(nlLecteurRest(sbGet), creche); }
  catch (e) { NLP = null; }
}
// Fréquence appliquée à une ligne du plan (renforcée en épidémie), sinon la fréquence du plan.
function nettFreq(p) { return nlpOk() ? nlFreqEff(p.frequence, NLP) : p.frequence; }
function nlpRenforce(p) { return nettFreq(p) !== p.frequence; }
function nlpAFaire() { return nlpOk() ? nlListe(NLP).filter(e => e.du).length : 0; }

// ── Bandeau d'épidémie (affiché sur toutes les vues de Nettoyages) ────────
function nlpBandeauHtml() {
  if (!nlpOk()) return '';
  const e = nlEpidemie(NLP);
  if (!e) return '';
  const m = [];
  if (e.mesure_usages) m.push('matériel des propositions nettoyé plus souvent');
  if (e.mesure_plan) m.push('lignes du plan (jeux et espaces) renforcées d’un cran');
  if (e.mesure_peluches) m.push('peluches et jouets en tissu retirés');
  return `<div class="nett-resume" style="background:var(--red-lt);color:var(--red);display:flex;gap:12px;align-items:center;flex-wrap:wrap">
    <span style="font-size:20px">🦠</span>
    <div><b>Épidémie en cours : ${nlEsc(e.motif)}</b> · depuis le ${nlDateFr(e.debut)}<br><span style="font-weight:500">${nlEsc(m.join(' · ') || 'aucune mesure cochée')}</span></div>
    ${nettPeutGerer() ? `<button class="btn btn-secondary btn-sm" style="margin-left:auto" onclick="nlpCloturer('${e.id}')">Clôturer l’épidémie</button>` : ''}
  </div>`;
}

// ── Vue ───────────────────────────────────────────────────────────────────
function nlpLigneHtml(e) {
  const p = e.prop, r = e.regle;
  const gestion = nettPeutGerer()
    ? `<button class="btn btn-secondary btn-sm" title="Règle propre à cette proposition" onclick="nlpOuvrirDerogation('${p.id}')">⚙</button>` : '';
  const regle = r.bouche ? '👄 porté à la bouche : après chaque usage'
    : 'tous les ' + e.seuil + ' usage' + (e.seuil > 1 ? 's' : '') + ', au plus ' + e.jMax + ' j';
  const couleur = e.urgent ? 'var(--red)' : e.du ? 'var(--amber)' : 'var(--green)';
  const badge = e.du
    ? `<span class="badge ${e.urgent ? 'badge-red' : 'badge-amber'}">${e.urgent ? 'À nettoyer après usage' : 'À nettoyer'}</span>`
    : '<span class="badge badge-green">✓ Propre</span>';
  const dern = e.dernier ? 'dernier nettoyage le ' + nlDateFr(e.dernier.fait_le) + (e.dernier.fait_par ? ' · ' + nlEsc(e.dernier.fait_par) : '') : 'aucun nettoyage noté';
  return `<div class="nett-ligne">
    <div class="nett-nom"><b>${NL_ICONES[p.cat] || '🧸'} ${nlEsc(p.nom)}</b>
      <div class="nett-methode">${nlEsc(p.cat || 'Sans catégorie')} · ${nlEsc(regle)}${e.renforce ? ' · <b style="color:var(--red)">seuil épidémie</b>' : ''}${r.derogation ? ' · règle propre' : ''}</div>
      <div class="nett-methode">${nlEsc(nlMotif(e) || dern)}${e.du ? '' : ' · ' + nlEsc(dern)}</div></div>
    <div style="min-width:120px"><div style="height:8px;background:var(--border);border-radius:6px;overflow:hidden"><i style="display:block;height:100%;width:${e.pct}%;background:${couleur}"></i></div>
      <div class="nett-methode">${e.n} / ${e.seuil} usage${e.seuil > 1 ? 's' : ''}${e.prochainUsage ? ' · prévu le ' + nlDateFr(e.prochainUsage) : ''}</div></div>
    ${badge}
    <div class="nett-actions">
      <button class="btn btn-primary btn-sm" onclick="nlpFait('${p.id}')">✓ Fait</button>
      <button class="btn btn-secondary btn-sm" title="Ajouter une date, un produit ou une observation" onclick="nlpOuvrirFait('${p.id}')">…</button>
      ${gestion}
    </div>
  </div>`;
}
function nlpReglesHtml() {
  const gestion = nettPeutGerer();
  const val = (k, kd, cat) => { const r = nlRegleCat(NLP, cat); return r && r[k] != null ? r[k] : (NL_DEFAUT[cat] || NL_DEFAUT_AUTRE)[kd]; };
  const champ = (i, k, kd, max) => `<input type="number" min="1" max="${max}" value="${val(k, kd, NL_CATS[i])}" ${gestion ? '' : 'disabled'} style="width:64px;padding:5px 7px;border:1px solid var(--border);border-radius:6px" onchange="nlpMajRegle(${i},'${k}',this.value)">`;
  const lignes = NL_CATS.map((c, i) => `<tr><td>${NL_ICONES[c]} <b>${nlEsc(c)}</b>${nlRegleCat(NLP, c) ? '' : ' <span class="nett-methode">(valeurs par défaut)</span>'}</td>
    <td>${champ(i, 'usages', 'u', 50)}</td><td>${champ(i, 'jours_max', 'j', 90)}</td>
    <td style="background:var(--red-lt)">${champ(i, 'usages_epidemie', 'ue', 50)}</td><td style="background:var(--red-lt)">${champ(i, 'jours_max_epidemie', 'je', 90)}</td></tr>`).join('');
  const derog = (NLP.regles || []).filter(r => r.proposition_id).map(r => {
    const p = nlProp(NLP, r.proposition_id);
    const txt = r.bouche ? '👄 après chaque usage' : [r.usages != null ? r.usages + ' usage(s)' : '', r.jours_max != null ? r.jours_max + ' j' : '', r.usages_epidemie != null ? 'épidémie : ' + r.usages_epidemie + ' usage(s)' : '', r.jours_max_epidemie != null ? r.jours_max_epidemie + ' j' : ''].filter(Boolean).join(' · ') || 'valeurs de la catégorie';
    return `<div class="nett-ligne"><div class="nett-nom"><b>${nlEsc(p ? p.nom : 'Proposition supprimée')}</b><div class="nett-methode">${nlEsc(txt)}</div></div>
      ${gestion ? `<div class="nett-actions"><button class="btn btn-secondary btn-sm" onclick="nlpOuvrirDerogation('${r.proposition_id}')">✏️</button><button class="btn btn-secondary btn-sm" title="Retirer la dérogation" onclick="nlpRetirerRegle('${r.id}')">🗑</button></div>` : ''}</div>`;
  }).join('');
  return `<div class="nett-groupe" style="margin-top:22px"><div class="nett-groupe-titre">⚙ Règles d’usage par catégorie</div>
    <div class="table-wrap"><table><thead><tr><th>Catégorie de proposition</th><th>Usages avant nettoyage</th><th>Délai max (jours)</th><th style="background:var(--red-lt)">Usages (épidémie)</th><th style="background:var(--red-lt)">Délai max (épidémie)</th></tr></thead><tbody>${lignes}</tbody></table></div>
    <div class="nett-methode" style="margin-top:6px">« Usages » = nombre de fois où la proposition est passée au planning avant que son matériel soit nettoyé ; « délai max » = jours après lesquels il est nettoyé quoi qu’il arrive. Les colonnes rouges s’appliquent pendant une épidémie.</div></div>
    <div class="nett-groupe"><div class="nett-groupe-titre">Dérogations par proposition</div>${derog || '<div class="nett-methode">Aucune : toutes les propositions suivent la règle de leur catégorie.</div>'}
      ${gestion ? '<div style="margin-top:8px"><button class="btn btn-secondary btn-sm" onclick="nlpOuvrirDerogation()">+ Ajouter une dérogation</button></div>' : ''}</div>`;
}
function nlpEpidemiesHtml() {
  const gestion = nettPeutGerer(), actif = nlEpidemie(NLP);
  const l = (NLP.epidemies || []).map(e => {
    const fin = e.fin ? 'du ' + nlDateFr(e.debut) + ' au ' + nlDateFr(e.fin) : 'depuis le ' + nlDateFr(e.debut);
    const en = nlEpidemie(NLP) && nlEpidemie(NLP).id === e.id;
    return `<div class="nett-ligne"><span class="badge ${en ? 'badge-red' : 'badge-blue'}">${en ? 'En cours' : 'Terminée'}</span>
      <div class="nett-nom"><b>${nlEsc(e.motif)}</b><div class="nett-methode">${fin}${e.declare_nom ? ' · déclarée par ' + nlEsc(e.declare_nom) : ''}${e.note ? ' · ' + nlEsc(e.note) : ''}</div></div>
      ${gestion ? `<div class="nett-actions">${en ? `<button class="btn btn-secondary btn-sm" onclick="nlpCloturer('${e.id}')">Clôturer</button>` : ''}<button class="btn btn-secondary btn-sm" title="Supprimer cette ligne" onclick="nlpSupprimerEpidemie('${e.id}')">🗑</button></div>` : ''}</div>`;
  }).join('');
  return `<div class="nett-groupe" style="margin-top:22px"><div class="nett-groupe-titre" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">🦠 Périodes d’épidémie
      ${gestion && !actif ? '<button class="btn btn-secondary btn-sm" onclick="nlpOuvrirEpidemie()">+ Déclarer une épidémie</button>' : ''}</div>
    ${l || '<div class="nett-methode">Aucune épidémie déclarée pour cette crèche.</div>'}
    <div class="nett-methode" style="margin-top:6px">Pendant une épidémie : seuils « épidémie » pour le matériel des propositions, lignes à fréquence fixe renforcées d’un cran (mensuel → hebdomadaire → quotidien), selon les mesures cochées. Le PMS reprend ces périodes.</div></div>`;
}
function nlpVueHtml() {
  const liste = nlListe(NLP), dus = liste.filter(e => e.du).length;
  const resume = !liste.length ? ''
    : `<div class="nett-resume ${dus ? 'nett-resume-alerte' : 'nett-resume-ok'}">${dus
        ? `⚠ ${dus} matériel${dus > 1 ? 's' : ''} de proposition à nettoyer avant la prochaine utilisation`
        : '✓ Le matériel de toutes les propositions utilisées est propre'}</div>`;
  const corps = liste.length ? liste.map(nlpLigneHtml).join('')
    : `<div class="nett-vide">Aucune proposition placée au planning de ${nlEsc(NLP.creche)} sur les ${NL_FENETRE} derniers jours.<br>Placez des propositions dans <b>Ludothèque › Planning</b> : chaque jour passé compte pour un usage.</div>`;
  return resume + `<div class="nett-groupe"><div class="nett-groupe-titre">🧸 Matériel des propositions du planning</div>
    <div class="nett-methode" style="margin-bottom:8px">Une proposition placée au planning dont le jour est passé compte pour <b>un usage</b>. Le nettoyage est dû quand le seuil d’usages est atteint ou que le délai maximum est dépassé ; « ✓ Fait » remet le compteur à zéro. Un nettoyage noté le jour d’un usage est compté après lui.</div>
    ${corps}</div>` + nlpReglesHtml() + nlpEpidemiesHtml();
}

// ── Noter un nettoyage ────────────────────────────────────────────────────
async function nlpEnregistrer(propId, extra) {
  if (NLP_ENVOI[propId]) return false;
  const e = nlEtat(NLP, propId), creche = nettCreche();
  NLP_ENVOI[propId] = true;
  try {
    const rows = await sbInsert('nettoyage_journal', nlLigneJournal(creche, e.prop, {
      date: extra && extra.date, par: (extra && extra.par) || nettQui() || null,
      produit: extra && extra.produit, observation: extra && extra.observation
    }));
    if (!rows || !rows.length) throw new Error('refusé');
    NLP.journal.push(rows[0]);
    NLP.journal.sort((a, b) => (b.fait_le + (b.created_at || '')).localeCompare(a.fait_le + (a.created_at || '')));
    showNotif('✓ Nettoyage noté : ' + e.prop.nom);
    return true;
  } catch (err) {
    showNotif('⚠ Nettoyage non enregistré : ' + (err.message || err));
    return false;
  } finally { delete NLP_ENVOI[propId]; }
}
async function nlpFait(propId) {
  if (await nlpEnregistrer(propId)) renderNettoyages();
}
function nlpOuvrirFait(propId) {
  const e = nlEtat(NLP, propId);
  NLP_FAIT_ID = propId;
  document.getElementById('nf-titre').textContent = 'Matériel : ' + e.prop.nom;
  const d = document.getElementById('nf-date');
  d.max = nettJour(); d.min = nettJour(new Date(Date.now() - 7 * 864e5)); d.value = nettJour();
  document.getElementById('nf-par').value = nettQui();
  document.getElementById('nf-produit').value = '';
  document.getElementById('nf-obs').value = '';
  const nomenclature = typeof PDT_LISTE !== 'undefined' ? PDT_LISTE.map(x => x.nom) : [];
  const noms = [...new Set(nomenclature.concat((typeof ARTICLES !== 'undefined' ? ARTICLES : [])
    .filter(a => a.cat === 'Entretien' && a.nom).map(a => a.nom).sort((a, b) => a.localeCompare(b, 'fr'))))];
  document.getElementById('nf-produits').innerHTML = noms.map(n => `<option value="${nettEsc(n)}">`).join('');
  openModal('nett-fait');
}
async function nlpValiderFait() {
  const date = document.getElementById('nf-date').value;
  if (!date || date > nettJour()) return showNotif('⚠ Choisissez une date qui n’est pas dans le futur.');
  const par = document.getElementById('nf-par').value.trim();
  if (!par) return showNotif('⚠ Indiquez qui a fait le nettoyage.');
  const ok = await nlpEnregistrer(NLP_FAIT_ID, {
    date, par, produit: document.getElementById('nf-produit').value.trim(),
    observation: document.getElementById('nf-obs').value.trim()
  });
  if (ok) { NLP_FAIT_ID = null; closeModal('modal-nett-fait'); renderNettoyages(); }
}

// ── Règles ────────────────────────────────────────────────────────────────
async function nlpMajRegle(i, champ, brut) {
  if (!nettPeutGerer()) return;
  const cat = NL_CATS[i], max = champ.startsWith('jours') ? 90 : 50;
  let v = brut === '' ? null : parseInt(brut, 10);
  if (v != null && (!(v >= 1) || v > max)) { showNotif('⚠ Saisissez un nombre entre 1 et ' + max); return renderNettoyages(); }
  const ex = nlRegleCat(NLP, cat);
  try {
    if (ex) { const r = await sbUpdate('nettoyage_regles_ludiques', ex.id, { [champ]: v }); if (!r || !r.length) throw new Error('modification refusée'); Object.assign(ex, r[0]); }
    else {
      const r = await sbInsert('nettoyage_regles_ludiques', { creche: nettCreche(), cat, [champ]: v });
      if (!r || !r.length) throw new Error('ajout refusé'); NLP.regles.push(r[0]);
    }
    showNotif('✓ Règle enregistrée');
  } catch (e) { showNotif('⚠ Règle non enregistrée : ' + (e.message || e)); }
  renderNettoyages();
}
async function nlpRetirerRegle(id) {
  if (!confirm('Retirer cette dérogation ? La proposition suivra la règle de sa catégorie.')) return;
  try { await sbDelete('nettoyage_regles_ludiques', id); NLP.regles = NLP.regles.filter(r => r.id !== id); }
  catch (e) { showNotif('⚠ Retrait impossible : ' + (e.message || e)); }
  renderNettoyages();
}

// Petite fenêtre construite à la demande (évite d'alourdir stock.html).
function nlpFenetre(id, titre, corps, onOk, libelleOk) {
  const ancien = document.getElementById(id); if (ancien) ancien.remove();
  const d = document.createElement('div');
  d.className = 'modal-overlay'; d.id = id;
  d.onclick = ev => { if (ev.target === d) nlpFermer(id); };
  d.innerHTML = `<div class="modal" style="max-width:500px"><div class="modal-header"><h2>${nlEsc(titre)}</h2><button class="modal-close" onclick="nlpFermer('${id}')">✕</button></div>
    <div class="modal-body">${corps}</div>
    <div class="modal-footer"><button class="btn btn-secondary" onclick="nlpFermer('${id}')">Annuler</button><button class="btn btn-primary" id="${id}-ok">${nlEsc(libelleOk || 'Enregistrer')}</button></div></div>`;
  document.body.appendChild(d);
  document.getElementById(id + '-ok').onclick = onOk;
  d.classList.add('open');
}
function nlpFermer(id) { const d = document.getElementById(id); if (d) d.remove(); document.body.style.overflow = ''; }
const NLP_CHAMP = 'width:100%;padding:8px 10px;border:1px solid var(--border);border-radius:8px;font-size:14px';

async function nlpOuvrirDerogation(propId) {
  if (!nettPeutGerer()) return;
  if (!NLP_TOUTES) {
    try { NLP_TOUTES = await sbGet('univers', 'select=id,nom,cat&order=nom.asc'); }
    catch (e) { return showNotif('⚠ Propositions illisibles : ' + (e.message || e)); }
  }
  const ex = propId ? nlRegleProp(NLP, propId) : null;
  const r = ex || {};
  const num = (id, v, max, ph) => `<input type="number" id="${id}" min="1" max="${max}" value="${v == null ? '' : v}" placeholder="${ph}" style="${NLP_CHAMP}">`;
  const liste = NLP_TOUTES.map(p => `<option value="${p.id}" ${String(p.id) === String(propId) ? 'selected' : ''}>${nlEsc(p.nom)} (${nlEsc(p.cat || '—')})</option>`).join('');
  nlpFenetre('nlp-derog', 'Règle propre à une proposition',
    `<div class="form-group"><label>Proposition</label><select id="nlpd-prop" ${propId ? 'disabled' : ''} style="${NLP_CHAMP}">${liste}</select></div>
     <div class="nett-methode" style="margin:8px 0">Laissez un champ vide pour reprendre la valeur de la catégorie.</div>
     <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
       <div><label>Usages avant nettoyage</label>${num('nlpd-u', r.usages, 50, 'catégorie')}</div>
       <div><label>Délai max (jours)</label>${num('nlpd-j', r.jours_max, 90, 'catégorie')}</div>
       <div><label>Usages (épidémie)</label>${num('nlpd-ue', r.usages_epidemie, 50, 'catégorie')}</div>
       <div><label>Délai max (épidémie)</label>${num('nlpd-je', r.jours_max_epidemie, 90, 'catégorie')}</div>
     </div>
     <label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" id="nlpd-bouche" ${r.bouche ? 'checked' : ''}> 👄 Matériel porté à la bouche : nettoyé après chaque usage</label>`,
    () => nlpEnregistrerDerogation(ex ? ex.id : null));
}
async function nlpEnregistrerDerogation(idExistant) {
  const lire = id => { const v = document.getElementById(id).value; return v === '' ? null : parseInt(v, 10); };
  const propId = document.getElementById('nlpd-prop').value;
  const ligne = { usages: lire('nlpd-u'), jours_max: lire('nlpd-j'), usages_epidemie: lire('nlpd-ue'), jours_max_epidemie: lire('nlpd-je'), bouche: document.getElementById('nlpd-bouche').checked };
  for (const [k, v] of Object.entries(ligne)) if (typeof v === 'number' && (!(v >= 1) || v > (k.startsWith('jours') ? 90 : 50))) return showNotif('⚠ Valeur incorrecte : ' + k.replace(/_/g, ' '));
  if (!propId) return showNotif('⚠ Choisissez une proposition.');
  try {
    if (idExistant) { const r = await sbUpdate('nettoyage_regles_ludiques', idExistant, ligne); if (!r || !r.length) throw new Error('modification refusée'); Object.assign(nlRegleProp(NLP, propId), r[0]); }
    else {
      if (nlRegleProp(NLP, propId)) return showNotif('⚠ Cette proposition a déjà une dérogation : modifiez-la.');
      const r = await sbInsert('nettoyage_regles_ludiques', { ...ligne, creche: nettCreche(), proposition_id: propId });
      if (!r || !r.length) throw new Error('ajout refusé'); NLP.regles.push(r[0]);
    }
    if (!nlProp(NLP, propId)) { const p = NLP_TOUTES.find(x => String(x.id) === String(propId)); if (p) NLP.props.push(p); }
    nlpFermer('nlp-derog');
    showNotif('✓ Dérogation enregistrée');
    renderNettoyages();
  } catch (e) { showNotif('⚠ Dérogation non enregistrée : ' + (e.message || e)); }
}

// ── Épidémies ─────────────────────────────────────────────────────────────
function nlpOuvrirEpidemie() {
  if (!nettPeutGerer()) return;
  if (nlEpidemie(NLP)) return showNotif('⚠ Une épidémie est déjà en cours : clôturez-la d’abord.');
  nlpFenetre('nlp-epid', 'Déclarer une période d’épidémie',
    `<div class="form-group"><label>Motif</label><select id="nlpe-motif" style="${NLP_CHAMP}" onchange="document.getElementById('nlpe-autre').style.display=this.value==='Autre'?'':'none'">${NL_MOTIFS.map(m => `<option>${nlEsc(m)}</option>`).join('')}</select>
       <input type="text" id="nlpe-autre" maxlength="80" placeholder="Précisez le motif" style="${NLP_CHAMP};display:none;margin-top:6px"></div>
     <div class="form-group" style="margin-top:10px"><label>Date de début</label><input type="date" id="nlpe-debut" value="${nettJour()}" style="${NLP_CHAMP}"></div>
     <div style="margin:12px 0 4px;font-weight:700;font-size:13px">Mesures renforcées</div>
     <label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="nlpe-usages" checked> Matériel des propositions nettoyé plus souvent (seuils « épidémie »)</label>
     <label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="nlpe-plan" checked> Lignes à fréquence fixe du plan (jeux et espaces) renforcées d’un cran</label>
     <label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="nlpe-peluches"> Peluches et jouets en tissu retirés pendant la période</label>
     <div class="form-group" style="margin-top:10px"><label>Note (facultatif)</label><input type="text" id="nlpe-note" maxlength="200" style="${NLP_CHAMP}"></div>
     <label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="nlpe-push" checked> Prévenir l’équipe par notification</label>`,
    nlpEnregistrerEpidemie, 'Déclarer');
}
async function nlpEnregistrerEpidemie() {
  let motif = document.getElementById('nlpe-motif').value;
  if (motif === 'Autre') motif = document.getElementById('nlpe-autre').value.trim();
  if (!motif) return showNotif('⚠ Indiquez le motif.');
  const debut = document.getElementById('nlpe-debut').value;
  if (!debut) return showNotif('⚠ Indiquez la date de début.');
  const ligne = {
    creche: nettCreche(), motif, debut,
    mesure_usages: document.getElementById('nlpe-usages').checked,
    mesure_plan: document.getElementById('nlpe-plan').checked,
    mesure_peluches: document.getElementById('nlpe-peluches').checked,
    note: document.getElementById('nlpe-note').value.trim() || null,
    declare_nom: nettQui() || null
  };
  const prevenir = document.getElementById('nlpe-push').checked;
  try {
    const r = await sbInsert('nettoyage_epidemies', ligne);
    if (!r || !r.length) throw new Error('ajout refusé (droits insuffisants)');
    NLP.epidemies.unshift(r[0]);
    nlpFermer('nlp-epid');
    showNotif('✓ Épidémie déclarée : nettoyage renforcé');
    if (prevenir) nlpPrevenir(r[0]);
    renderNettoyages();
  } catch (e) { showNotif('⚠ Épidémie non déclarée : ' + (e.message || e)); }
}
async function nlpCloturer(id) {
  const e = NLP.epidemies.find(x => x.id === id);
  if (!e || !confirm('Clôturer l’épidémie « ' + e.motif + ' » à ce jour ?\nLes seuils habituels reprennent.')) return;
  try {
    const fin = nettJour() < e.debut ? e.debut : nettJour();
    const r = await sbUpdate('nettoyage_epidemies', id, { fin });
    if (!r || !r.length) throw new Error('modification refusée (droits insuffisants)');
    Object.assign(e, r[0]);
    showNotif('✓ Épidémie clôturée');
  } catch (err) { showNotif('⚠ Clôture impossible : ' + (err.message || err)); }
  renderNettoyages();
}
async function nlpSupprimerEpidemie(id) {
  const e = NLP.epidemies.find(x => x.id === id);
  if (!e || !confirm('Supprimer cette ligne ?\n« ' + e.motif + ' » (' + nlDateFr(e.debut) + ')\nÀ réserver aux erreurs de saisie : une épidémie terminée se clôture.')) return;
  try { await sbDelete('nettoyage_epidemies', id); NLP.epidemies = NLP.epidemies.filter(x => x.id !== id); }
  catch (err) { showNotif('⚠ Suppression impossible : ' + (err.message || err)); }
  renderNettoyages();
}
// Notification push à l'équipe de la crèche (comme le planning ludique) : jamais bloquante,
// notify-push applique le silence réseau et le contrôle d'organisation.
async function nlpPrevenir(e) {
  try {
    const crecheId = Object.keys(typeof SK_CRECHE_NAMES !== 'undefined' ? SK_CRECHE_NAMES : {}).find(k => SK_CRECHE_NAMES[k] === nettCreche());
    if (!crecheId) return;
    const [refs, emps] = await Promise.all([
      sbGet('referents', `creche_id=eq.${crecheId}&select=id&order=id.asc`).catch(() => []),
      sbGet('employes', `creche_id=eq.${crecheId}&user_id=not.is.null&select=id&order=id.asc`).catch(() => [])
    ]);
    const referent_ids = refs.map(x => x.id).filter(id => !SK_PROFILE || id !== SK_PROFILE.id);
    const employe_ids = emps.map(x => x.id);
    if (!referent_ids.length && !employe_ids.length) return;
    await sbFetchAuth(`${SUPA_URL}/functions/v1/notify-push`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referent_ids, employe_ids,
        title: '🦠 Épidémie déclarée : nettoyage renforcé',
        body: nettCreche() + ' — ' + e.motif + '. Le matériel et les surfaces se nettoient plus souvent : voir Accès terrain › Nettoyages.',
        url: './terrain.html', tag: 'epidemie-' + nettCreche()
      })
    });
  } catch (err) { console.warn('[Nettoyages] notification épidémie', err); }
}
