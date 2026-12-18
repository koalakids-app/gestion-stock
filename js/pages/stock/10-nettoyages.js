// ─── NETTOYAGES DES JEUX ET DES ESPACES — traçabilité (lien avec le PMS) ─────
// Plan de nettoyage par crèche (nettoyage_plan) + registre horodaté de chaque
// nettoyage réalisé (nettoyage_journal), voir sql/nettoyages_jeux_espaces.sql.
// Le registre est repris dans le plan de maîtrise sanitaire (documents.html,
// js/pages/documents/07-pms-sanitaire.js) pour la crèche choisie.
//
// Droits : toute l'équipe de la crèche coche le registre ; seuls la direction et
// les référent(e)s modifient le plan. Une ligne du registre ne se modifie pas :
// elle se supprime (direction à tout moment, auteur dans les 15 minutes).

const NETT_FREQ = {
  apres_usage: 'Après chaque usage',
  plusieurs_jour: 'Plusieurs fois par jour',
  quotidien: 'Chaque jour',
  hebdomadaire: 'Chaque semaine',
  mensuel: 'Chaque mois'
};
// « Plusieurs fois par jour » (sql/nettoyage_plusieurs_fois_jour.sql) : nombre de passages prévus (2 à 8), 1 pour les autres fréquences.
function nettFois(p) {
  return p && p.frequence === 'plusieurs_jour' ? Math.min(8, Math.max(2, +p.fois_par_jour || 2)) : 1;
}
function nettFreqLib(p) {
  return p && p.frequence === 'plusieurs_jour' ? nettFois(p) + ' fois par jour' : (NETT_FREQ[p.frequence] || nettEsc(p.frequence));
}
const NETT_JOURS = { lundi: 'lundi', mardi: 'mardi', mercredi: 'mercredi', jeudi: 'jeudi', vendredi: 'vendredi' };
// Jour prévu (nettoyage_plan.jour : 'lundi' ou '1:lundi', 5 = dernier) — texte seulement, sans effet sur le statut.
function nettJourLib(p) {
  const m = String(p.jour || '').split(':'), nom = NETT_JOURS[m[m.length - 1]];
  if (!nom) return '';
  if (p.frequence === 'hebdomadaire' && m.length === 1) return 'le ' + nom;
  if (p.frequence === 'mensuel' && m.length === 2) { const n = +m[0]; return 'le ' + (n === 5 ? 'dernier' : n === 1 ? '1er' : n + 'e') + ' ' + nom; }
  return '';
}
// Pro prévue : horaire du planning des pros (nettoyage_plan.horaire = 'HH:MM-HH:MM', ex. 07:30-15:30).
// La personne qui a cet horaire au planning ce jour-là est prévenue (edge function rappel-nettoyages-horaire).
// Un ancien 'HH:MM' seul désigne la pro qui commence à cette heure.
function nettHeureLib(p) {
  const m = /^(\d{1,2}):(\d{2})(?:-(\d{1,2}):(\d{2}))?/.exec(String((p && p.horaire) || ''));
  if (!m) return '';
  const f = (h, mi) => (+h) + 'h' + (mi === '00' ? '' : mi);
  return f(m[1], m[2]) + (m[3] ? '-' + f(m[3], m[4]) : '');
}
// Horaires proposés = journées des pros de la crèche au planning (planning_equipe, 10 dernières semaines).
async function nettHorairesPlanning(creche) {
  const vus = new Set();
  try {
    const id = Object.keys(typeof SK_CRECHE_NAMES !== 'undefined' ? SK_CRECHE_NAMES : {}).find(k => SK_CRECHE_NAMES[k] === creche);
    if (id) {
      const depuis = nettJour(new Date(Date.now() - 70 * 864e5));
      const rows = await sbGet('planning_equipe', `select=type,hdebut,hfin&creche_id=eq.${id}&semaine=gte.${depuis}&limit=3000`);
      (rows || []).forEach(r => {
        if (r.type && r.type !== 'presence') return;
        const d = /^(\d{1,2}:\d{2})/.exec(r.hdebut || ''), f = /^(\d{1,2}:\d{2})/.exec(r.hfin || '');
        if (d && f) vus.add(d[1].padStart(5, '0') + '-' + f[1].padStart(5, '0'));
      });
    }
  } catch (e) { /* planning illisible : liste vide */ }
  return [...vus].sort();
}
async function nettRemplirHoraires(courant) {
  const sel = document.getElementById('np-horaire');
  if (!sel) return;
  const cur = String(courant || '');
  const opt = h => `<option value="${h}">${nettHeureLib({ horaire: h })}</option>`;
  sel.innerHTML = '<option value="">— Personne désignée —</option>' + (cur ? opt(cur) : '');
  sel.value = cur;
  const liste = await nettHorairesPlanning(nettCreche());
  if (cur && !liste.includes(cur)) liste.push(cur);
  liste.sort();
  sel.innerHTML = '<option value="">— Personne désignée —</option>' + liste.map(opt).join('');
  sel.value = cur;
}
function nettJourChange() {
  const f = document.getElementById('np-freq').value;
  document.getElementById('np-jour-groupe').style.display = (f === 'hebdomadaire' || f === 'mensuel') ? '' : 'none';
  document.getElementById('np-semaine').style.display = f === 'mensuel' ? '' : 'none';
  document.getElementById('np-fois-groupe').style.display = f === 'plusieurs_jour' ? '' : 'none';
}
const NETT_TYPES = { jeux: 'Jeux et jouets', espace: 'Espaces et mobilier' };
const NETT_JOURS_CHARGES = 62;   // fenêtre lue en base (couvre le mois en cours et les relevés du PMS)
const NETT_ANNULATION_MIN = 15;  // minutes pendant lesquelles l'auteur peut retirer sa ligne

// Plan type proposé à une crèche qui n'a encore rien saisi : [type, libellé, fréquence, méthode].
// Ce sont des repères d'usage, à ajuster par la direction ou la référente selon la structure.
const NETT_PLAN_TYPE = [
  ['jeux', 'Jouets mis à la bouche (bébés)', 'apres_usage', 'Eau chaude et détergent, rinçage à l’eau claire, séchage'],
  ['jeux', 'Jouets en plastique et en caoutchouc', 'hebdomadaire', 'Eau chaude et détergent, rinçage, séchage'],
  ['jeux', 'Jouets en bois', 'hebdomadaire', 'Chiffon légèrement humide avec détergent doux, sans tremper, séchage'],
  ['jeux', 'Peluches et jouets en tissu', 'mensuel', 'Lavage en machine selon l’étiquette, séchage complet'],
  ['jeux', 'Dînette et jouets d’imitation', 'hebdomadaire', 'Eau chaude et détergent, rinçage, séchage'],
  ['jeux', 'Livres cartonnés', 'mensuel', 'Chiffon légèrement humide, séchage'],
  ['jeux', 'Tapis, matelas et modules de motricité', 'quotidien', 'Détergent-désinfectant sur les surfaces lavables, séchage'],
  ['jeux', 'Balles et jouets de motricité', 'hebdomadaire', 'Eau chaude et détergent, rinçage, séchage'],
  ['jeux', 'Jouets d’extérieur et de sable', 'hebdomadaire', 'Eau et détergent, rinçage, séchage ; bac à sable couvert après usage'],
  ['espace', 'Sols de la salle de jeux et des espaces de vie', 'quotidien', 'Balayage humide puis lavage au détergent'],
  ['espace', 'Tables et chaises d’activité', 'quotidien', 'Détergent-désinfectant, séchage'],
  ['espace', 'Espace repas (tables, chaises hautes)', 'apres_usage', 'Nettoyage et désinfection après chaque repas, rinçage'],
  ['espace', 'Plan de change et matelas à langer', 'apres_usage', 'Détergent-désinfectant après chaque change, séchage'],
  ['espace', 'Sanitaires enfants (WC, pots, lavabos)', 'quotidien', 'Détergent-désinfectant ; pots vidés et lavés après chaque usage'],
  ['espace', 'Poignées de portes, interrupteurs, barrières', 'quotidien', 'Lingette ou chiffon avec désinfectant'],
  ['espace', 'Dortoir : sols et surfaces', 'quotidien', 'Aspirateur ou balayage humide, lavage au détergent'],
  ['espace', 'Lits et literie (draps, couvertures)', 'hebdomadaire', 'Draps lavés à 60 °C, changés plus tôt si souillés'],
  ['espace', 'Espace extérieur (terrasse, jardin)', 'hebdomadaire', 'Balayage, contrôle de la propreté et de l’état, évacuation des déchets'],
  ['espace', 'Poubelles', 'quotidien', 'Vidage, lavage du bac au besoin']
];

let NETT_PLAN = [], NETT_JOURNAL = [], NETT_CRECHE = null, NETT_ERREUR = null, NETT_REQ = 0;
let NETT_EDIT_ID = null, NETT_FAIT_ID = null, NETT_REND = 0;
const NETT_ENVOI = {};   // lignes en cours d'enregistrement (évite un double clic)

// ── Utilitaires ───────────────────────────────────────────────────────────
function nettEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function nettJour(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function nettDateFr(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? m[3] + '/' + m[2] + '/' + m[1] : (iso || '');
}
function nettQui() {
  return (typeof SK_PROFILE !== 'undefined' && SK_PROFILE && SK_PROFILE.name)
    || (typeof SK_USER !== 'undefined' && SK_USER && SK_USER.email) || '';
}
function nettPeutGerer() {
  return typeof SK_PROFILE !== 'undefined' && SK_PROFILE && (SK_PROFILE.role === 'direction' || SK_PROFILE.role === 'referent');
}
function nettEstDirection() {
  return typeof SK_PROFILE !== 'undefined' && SK_PROFILE && SK_PROFILE.role === 'direction';
}
// Crèche dont on affiche le registre : la sienne pour une référente ou un(e) employé(e),
// la structure choisie dans la barre latérale pour la direction.
function nettCreche() {
  if (typeof SK_LOCKED_CRECHE !== 'undefined' && SK_LOCKED_CRECHE) return SK_LOCKED_CRECHE;
  if (typeof SK_WRITE_CRECHE !== 'undefined' && SK_WRITE_CRECHE) return SK_WRITE_CRECHE;
  return currentCreche === 'all' ? null : currentCreche;
}
// Début de la période en cours pour une fréquence (lundi pour la semaine, le 1er pour le mois).
function nettDebutPeriode(freq) {
  const n = new Date();
  const d = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  if (freq === 'hebdomadaire') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  else if (freq === 'mensuel') d.setDate(1);
  return nettJour(d);
}
const NETT_PERIODE_LIBELLE = { apres_usage: 'aujourd’hui', plusieurs_jour: 'aujourd’hui', quotidien: 'aujourd’hui', hebdomadaire: 'cette semaine', mensuel: 'ce mois-ci' };

// État d'une ligne du plan sur la période en cours.
function nettStatut(p) {
  const f = typeof nettFreq === 'function' ? nettFreq(p) : p.frequence;   // renforcée d'un cran en épidémie (15-nettoyages-propositions.js)
  const debut = nettDebutPeriode(f);
  const faits = NETT_JOURNAL.filter(j => j.plan_id === p.id && j.fait_le >= debut);
  const dernier = faits[0] || null;   // le journal est trié du plus récent au plus ancien
  if (f === 'apres_usage') return { code: 'libre', n: faits.length, dernier };
  const jourSemaine = new Date().getDay();
  if (f === 'plusieurs_jour') {   // « fait » seulement quand tous les passages du jour sont notés
    const cible = nettFois(p);
    if (faits.length >= cible) return { code: 'ok', n: faits.length, cible, dernier };
    if (!faits.length && (jourSemaine === 0 || jourSemaine === 6)) return { code: 'repos', n: 0, dernier: null };
    return { code: 'afaire', n: faits.length, cible, dernier };
  }
  if (faits.length) return { code: 'ok', n: faits.length, dernier };
  if (f === 'quotidien' && (jourSemaine === 0 || jourSemaine === 6)) return { code: 'repos', n: 0, dernier: null };
  return { code: 'afaire', n: 0, dernier: null };
}

// ── Chargement ────────────────────────────────────────────────────────────
async function nettCharger(creche) {
  const req = ++NETT_REQ;
  NETT_ERREUR = null;
  const box = document.getElementById('nett-contenu');
  if (box) box.innerHTML = '<div class="nett-vide">Chargement du registre…</div>';
  try {
    const depuis = nettJour(new Date(Date.now() - NETT_JOURS_CHARGES * 864e5));
    const c = encodeURIComponent(creche);
    const [, plan, jour] = await Promise.all([
      (typeof pdtCharger === 'function' ? pdtCharger() : null),
      sbGet('nettoyage_plan', `select=*&creche=eq.${c}&actif=eq.true&order=type.asc,ordre.asc,libelle.asc`),
      sbGet('nettoyage_journal', `select=*&creche=eq.${c}&fait_le=gte.${depuis}&order=fait_le.desc,created_at.desc`)
    ]);
    if (typeof npCharger === 'function') await npCharger(creche);
    if (typeof nlpCharger === 'function') await nlpCharger(creche);
    if (req !== NETT_REQ) return;   // une autre crèche a été choisie entre-temps
    NETT_PLAN = plan; NETT_JOURNAL = jour;
  } catch (e) {
    if (req !== NETT_REQ) return;
    NETT_PLAN = []; NETT_JOURNAL = [];
    NETT_ERREUR = /PGRST205|42P01|404/.test(String(e && e.message)) ? 'absent' : String((e && e.message) || 'erreur');
  }
  NETT_CRECHE = creche;
  renderNettoyages();
}
function nettRecharger() { NETT_CRECHE = null; renderNettoyages(); }

// ── Affichage ─────────────────────────────────────────────────────────────
function nettBadgeStatut(p, s) {
  const per = NETT_PERIODE_LIBELLE[typeof nettFreq === 'function' ? nettFreq(p) : p.frequence];
  if (s.code === 'ok') {
    const qui = s.dernier && s.dernier.fait_par ? ' · ' + nettEsc(s.dernier.fait_par) : '';
    if (s.cible) return `<span class="badge badge-green">✓ ${s.n}/${s.cible} faits aujourd’hui${qui}</span>`;
    return `<span class="badge badge-green">✓ Fait le ${nettDateFr(s.dernier.fait_le)}${qui}</span>`;
  }
  if (s.code === 'afaire' && s.cible) return `<span class="badge badge-amber">${s.n}/${s.cible} faits aujourd’hui · à faire</span>`;
  if (s.code === 'afaire') return `<span class="badge badge-amber">À faire ${per}</span>`;
  if (s.code === 'repos') return '<span class="badge" style="background:var(--bg);color:var(--ink3)">Week-end</span>';
  return `<span class="badge" style="background:var(--bg);color:var(--ink2)">${s.n} fois ${per}</span>`;
}

// Produit prévu pour une ligne du plan (nomenclature commune), '' si aucun.
function nettProduitPrevu(p) {
  return p && p.produit_id && typeof pdtNom === 'function' ? pdtNom(p.produit_id) : '';
}
// compact = vue « Par pièce » : une ligne dense (la fréquence est déjà dans le titre du groupe).
function nettLigneHtml(p, compact) {
  const s = nettStatut(p);
  if (compact === true) {
    const infos = [p.methode ? nettEsc(p.methode) : '', nettProduitPrevu(p) ? '🧴 ' + nettEsc(nettProduitPrevu(p)) : '',
      nettJourLib(p), nettHeureLib(p) ? 'pro du ' + nettHeureLib(p) : ''].filter(Boolean).join(' · ');
    const renf = typeof nlpRenforce === 'function' && nlpRenforce(p) ? `<span class="badge badge-red" title="Épidémie en cours : fréquence renforcée d’un cran">🦠 ${NETT_FREQ[nettFreq(p)]}</span>` : '';
    const statut = s.code === 'afaire' ? '<span class="badge badge-amber">À faire</span>' : nettBadgeStatut(p, s);
    const gest = nettPeutGerer()
      ? `<button class="btn btn-secondary btn-sm" title="Modifier la ligne" onclick="nettOuvrirPlan('${p.id}')">✏️</button>
         <button class="btn btn-secondary btn-sm" title="Retirer du plan" onclick="nettRetirerPlan('${p.id}')">🗑</button>` : '';
    return `<div class="nett-ligne nett-compact">
      <div class="nett-nom"><b>${nettEsc(p.libelle)}</b>${infos ? `<div class="nett-methode nett-une-ligne">${infos}</div>` : ''}</div>
      ${renf}${statut}
      <div class="nett-actions">
        <button class="btn btn-primary btn-sm" onclick="nettFait('${p.id}')">✓ Fait</button>
        <button class="btn btn-secondary btn-sm" title="Ajouter une date, un produit ou une observation" onclick="nettOuvrirFait('${p.id}')">…</button>
        ${gest}
      </div></div>`;
  }
  const gestion = nettPeutGerer()
    ? `<button class="btn btn-secondary btn-sm" title="Modifier la ligne" onclick="nettOuvrirPlan('${p.id}')">✏️</button>
       <button class="btn btn-secondary btn-sm" title="Retirer du plan" onclick="nettRetirerPlan('${p.id}')">🗑</button>`
    : '';
  return `<div class="nett-ligne">
    <div class="nett-nom"><b>${nettEsc(p.libelle)}</b>${p.methode ? `<div class="nett-methode">${nettEsc(p.methode)}</div>` : ''}${nettProduitPrevu(p) ? `<div class="nett-methode">🧴 Produit : <b>${nettEsc(nettProduitPrevu(p))}</b></div>` : ''}</div>
    <span class="badge badge-blue">${nettFreqLib(p)}${nettJourLib(p) ? ' · ' + nettJourLib(p) : ''}${nettHeureLib(p) ? ' · pro du ' + nettHeureLib(p) : ''}</span>
    ${typeof nlpRenforce === 'function' && nlpRenforce(p) ? `<span class="badge badge-red" title="Épidémie en cours : fréquence renforcée d’un cran">🦠 renforcé : ${NETT_FREQ[nettFreq(p)]}</span>` : ''}
    ${nettBadgeStatut(p, s)}
    <div class="nett-actions">
      <button class="btn btn-primary btn-sm" onclick="nettFait('${p.id}')">✓ Fait</button>
      <button class="btn btn-secondary btn-sm" title="Ajouter une date, un produit ou une observation" onclick="nettOuvrirFait('${p.id}')">…</button>
      ${gestion}
    </div>
  </div>`;
}

function nettHistoriqueHtml() {
  const jours = Number((document.getElementById('nett-hist-jours') || {}).value) || 14;
  const depuis = nettJour(new Date(Date.now() - jours * 864e5));
  const lignes = NETT_JOURNAL.filter(j => j.fait_le >= depuis);
  const monId = typeof SK_USER !== 'undefined' && SK_USER ? SK_USER.id : null;
  const maintenant = Date.now();
  const corps = lignes.map(j => {
    const recent = j.created_at && (maintenant - new Date(j.created_at).getTime()) < NETT_ANNULATION_MIN * 60000;
    const peutRetirer = nettEstDirection() || (monId && j.fait_par_user === monId && recent);
    return `<tr>
      <td>${nettDateFr(j.fait_le)}</td>
      <td><b>${nettEsc(j.libelle)}</b><div class="nett-methode">${NETT_TYPES[j.type] || ''}</div></td>
      <td>${nettEsc(j.fait_par || '—')}</td>
      <td>${nettEsc(j.produit || '')}</td>
      <td>${nettEsc(j.observation || '')}</td>
      <td style="text-align:right">${peutRetirer ? `<button class="btn btn-secondary btn-sm" title="Retirer cette ligne du registre" onclick="nettRetirerJournal('${j.id}')">✕</button>` : ''}</td>
    </tr>`;
  }).join('');
  return lignes.length
    ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Jeu ou espace</th><th>Fait par</th><th>Produit</th><th>Observation</th><th></th></tr></thead><tbody>${corps}</tbody></table></div>`
    : '<div class="nett-vide">Aucun nettoyage noté sur cette période.</div>';
}
function nettMajHistorique() {
  const box = document.getElementById('nett-historique');
  if (box) box.innerHTML = nettHistoriqueHtml();
}

function renderNettoyages() {
  const box = document.getElementById('nett-contenu');
  if (!box) return;
  const creche = nettCreche();
  const titre = document.getElementById('nett-creche');
  if (titre) titre.textContent = creche || '';
  if (typeof SK_TOKEN !== 'undefined' && !SK_TOKEN) {
    box.innerHTML = '<div class="nett-vide">Connectez-vous pour consulter le registre des nettoyages.</div>';
    return;
  }
  if (!creche) {
    box.innerHTML = '<div class="nett-vide">Choisissez une structure dans la barre latérale pour consulter son plan et son registre de nettoyage.</div>';
    return;
  }
  if (NETT_CRECHE !== creche) { nettCharger(creche); return; }
  if (NETT_ERREUR === 'absent') {
    box.innerHTML = '<div class="nett-vide">Le registre des nettoyages n’est pas encore activé : le script <b>sql/nettoyages_jeux_espaces.sql</b> reste à exécuter dans Supabase.</div>';
    return;
  }
  if (NETT_ERREUR) {
    box.innerHTML = `<div class="nett-vide">Lecture impossible : ${nettEsc(NETT_ERREUR)}<br><button class="btn btn-secondary btn-sm" style="margin-top:10px" onclick="nettRecharger()">Réessayer</button></div>`;
    return;
  }

  const avecPieces = typeof NP_OK !== 'undefined' && NP_OK && (NP_PIECES.length || nettPeutGerer());
  const avecProp = typeof nlpOk === 'function' && nlpOk();
  const avecOnglets = avecPieces || avecProp;
  if (avecProp && NP_VUE === 'prop') {
    box.innerHTML = npOnglets() + nlpVueHtml();
    return;
  }
  if (NP_VUE === 'prop') NP_VUE = avecPieces ? 'pieces' : 'liste';
  if (avecPieces && NP_VUE === 'pieces') {
    const n = ++NETT_REND;
    box.innerHTML = npOnglets() + '<div id="np-zone" style="padding:0 20px"><div class="nett-vide" style="margin:0">Chargement du plan…</div></div>';
    npRenduPieces().then(h => { const z = document.getElementById('np-zone'); if (z && n === NETT_REND) z.innerHTML = h; });
    return;
  }

  const suivis = NETT_PLAN.filter(p => p.frequence !== 'apres_usage');
  const afaire = suivis.filter(p => nettStatut(p).code === 'afaire').length;
  const resume = !NETT_PLAN.length ? ''
    : `<div class="nett-resume ${afaire ? 'nett-resume-alerte' : 'nett-resume-ok'}">${afaire
        ? `⚠ ${afaire} nettoyage${afaire > 1 ? 's' : ''} à faire sur la période en cours`
        : '✓ Tous les nettoyages à fréquence fixe sont notés sur la période en cours'}</div>`;

  let html = (avecOnglets ? npOnglets() : '') + resume;
  if (!NETT_PLAN.length) {
    html += `<div class="nett-vide">Aucun plan de nettoyage pour ${nettEsc(creche)}.
      ${nettPeutGerer() ? `<br><button class="btn btn-primary" style="margin-top:12px" onclick="nettChargerPlanType()">Charger le plan type (${NETT_PLAN_TYPE.length} lignes)</button>
      <button class="btn btn-secondary" style="margin-top:12px" onclick="nettOuvrirPlan()">+ Ajouter une ligne</button>` : '<br>La direction ou la référente doit d’abord le créer.'}</div>`;
  } else {
    ['jeux', 'espace'].forEach(t => {
      const lignes = NETT_PLAN.filter(p => p.type === t);
      if (!lignes.length) return;
      // Classement par fréquence (du plus fréquent au moins fréquent), ordre du plan conservé dans chaque groupe
      const parFreq = Object.keys(NETT_FREQ).map(fq => {
        const l = lignes.filter(p => p.frequence === fq);
        return l.length ? `<div class="nett-freq-titre" style="padding:8px 20px 2px;font-size:12px;font-weight:700;color:var(--text-2,#666);text-transform:uppercase;letter-spacing:.03em">${NETT_FREQ[fq]} (${l.length})</div>${l.map(nettLigneHtml).join('')}` : '';
      }).join('');
      html += `<div class="nett-groupe"><div class="nett-groupe-titre">${t === 'jeux' ? '🧸' : '🏠'} ${NETT_TYPES[t]}</div>${parFreq}</div>`;
    });
    if (nettPeutGerer()) html += '<div style="padding:4px 20px 0"><button class="btn btn-secondary btn-sm" onclick="nettOuvrirPlan()">+ Ajouter une ligne au plan</button></div>';
  }

  html += `<div class="nett-groupe" style="margin-top:22px">
    <div class="nett-groupe-titre" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">📋 Registre
      <select id="nett-hist-jours" onchange="nettMajHistorique()" style="font-size:12px;padding:4px 8px;border:1px solid var(--border);border-radius:6px">
        <option value="7">7 derniers jours</option><option value="14" selected>14 derniers jours</option><option value="30">30 derniers jours</option><option value="62">2 derniers mois</option>
      </select>
      <button class="btn btn-secondary btn-sm" onclick="nettExportCSV()">⬇ Exporter (12 mois)</button>
    </div>
    <div id="nett-historique">${nettHistoriqueHtml()}</div></div>`;
  box.innerHTML = html;
}

// ── Enregistrer un nettoyage ──────────────────────────────────────────────
async function nettEnregistrer(p, extra) {
  if (NETT_ENVOI[p.id]) return false;
  NETT_ENVOI[p.id] = true;
  try {
    // Produit : celui choisi, sinon celui prévu au plan. Le nom reste en texte ; le lien
    // (produit_id) n'est posé que si le produit vient de la nomenclature commune.
    const nomProduit = (extra && extra.produit) || (extra ? '' : nettProduitPrevu(p)) || '';
    const refProduit = nomProduit && typeof PDT_LISTE !== 'undefined'
      ? PDT_LISTE.find(x => x.nom.toLowerCase() === nomProduit.toLowerCase()) : null;
    const ligne = {
      plan_id: p.id, creche: p.creche, type: p.type, libelle: p.libelle, frequence: p.frequence,
      fait_le: (extra && extra.date) || nettJour(),
      fait_par: (extra && extra.par) || nettQui() || null,
      produit: nomProduit || null,
      observation: (extra && extra.observation) || null
    };
    if (refProduit) ligne.produit_id = refProduit.id;
    if (p.piece_id) ligne.piece_id = p.piece_id;
    const rows = await sbInsert('nettoyage_journal', ligne);
    if (!rows || !rows.length) throw new Error('refusé');
    NETT_JOURNAL.push(rows[0]);
    NETT_JOURNAL.sort((a, b) => (b.fait_le + (b.created_at || '')).localeCompare(a.fait_le + (a.created_at || '')));
    showNotif('✓ Nettoyage noté : ' + p.libelle);
    return true;
  } catch (e) {
    showNotif('⚠ Nettoyage non enregistré : ' + (e.message || e));
    return false;
  } finally {
    delete NETT_ENVOI[p.id];
  }
}
async function nettFait(planId) {
  const p = NETT_PLAN.find(x => x.id === planId);
  if (!p) return;
  const s = nettStatut(p);
  if (s.code === 'ok' && !confirm((s.cible ? 'Les ' + s.cible + ' passages du jour sont déjà notés' : 'Déjà noté ' + NETT_PERIODE_LIBELLE[nettFreq(p)]) + '. Ajouter un nouveau nettoyage ?')) return;
  if (await nettEnregistrer(p)) renderNettoyages();
}
function nettOuvrirFait(planId) {
  const p = NETT_PLAN.find(x => x.id === planId);
  if (!p) return;
  NETT_FAIT_ID = planId;
  if (typeof NLP_FAIT_ID !== 'undefined') NLP_FAIT_ID = null;
  document.getElementById('nf-titre').textContent = p.libelle;
  const d = document.getElementById('nf-date');
  d.max = nettJour();
  d.min = nettJour(new Date(Date.now() - 7 * 864e5));
  d.value = nettJour();
  document.getElementById('nf-par').value = nettQui();
  document.getElementById('nf-produit').value = nettProduitPrevu(p);
  document.getElementById('nf-obs').value = '';
  // Produits proposés : la nomenclature commune d'abord, puis les articles « Entretien » du stock
  const nomenclature = typeof PDT_LISTE !== 'undefined' ? PDT_LISTE.map(x => x.nom) : [];
  const noms = [...new Set(nomenclature.concat((typeof ARTICLES !== 'undefined' ? ARTICLES : [])
    .filter(a => a.cat === 'Entretien' && a.nom).map(a => a.nom).sort((a, b) => a.localeCompare(b, 'fr'))))];
  document.getElementById('nf-produits').innerHTML = noms.map(n => `<option value="${nettEsc(n)}">`).join('');
  openModal('nett-fait');
}
async function nettValiderFait() {
  if (typeof NLP_FAIT_ID !== 'undefined' && NLP_FAIT_ID) return nlpValiderFait();   // nettoyage du matériel d'une proposition
  const p = NETT_PLAN.find(x => x.id === NETT_FAIT_ID);
  if (!p) return;
  const date = document.getElementById('nf-date').value;
  if (!date || date > nettJour()) return showNotif('⚠ Choisissez une date qui n’est pas dans le futur.');
  const par = document.getElementById('nf-par').value.trim();
  if (!par) return showNotif('⚠ Indiquez qui a fait le nettoyage.');
  const ok = await nettEnregistrer(p, {
    date,
    par,
    produit: document.getElementById('nf-produit').value.trim(),
    observation: document.getElementById('nf-obs').value.trim()
  });
  if (ok) { closeModal('modal-nett-fait'); renderNettoyages(); }
}

// Retrait d'une ligne du registre. La base refuse en silence (aucune ligne renvoyée)
// si le délai de 15 minutes est dépassé pour un(e) non-direction : on le vérifie.
async function nettRetirerJournal(id) {
  const j = NETT_JOURNAL.find(x => x.id === id);
  if (!j || !confirm('Retirer cette ligne du registre ?\n' + j.libelle + ' — ' + nettDateFr(j.fait_le))) return;
  try {
    const r = await sbFetchAuth(`${SUPA_URL}/rest/v1/nettoyage_journal?id=eq.${id}`, {
      method: 'DELETE', headers: { ...SUPA_HEADERS, 'Prefer': 'return=representation' }
    });
    const rows = r.ok ? await r.json() : [];
    if (!r.ok || !rows.length) { showNotif('⚠ Retrait refusé : au-delà de ' + NETT_ANNULATION_MIN + ' minutes, seule la direction peut retirer une ligne.'); return; }
    NETT_JOURNAL = NETT_JOURNAL.filter(x => x.id !== id);
    renderNettoyages();
  } catch (e) { showNotif('⚠ Retrait impossible : ' + (e.message || e)); }
}

// ── Gérer le plan (direction et référent(e)s) ─────────────────────────────
function nettOuvrirPlan(id, pieceId) {
  const p = id ? NETT_PLAN.find(x => x.id === id) : null;
  NETT_EDIT_ID = p ? p.id : null;
  document.getElementById('np-titre').textContent = p ? 'Modifier la ligne du plan' : 'Ajouter une ligne au plan';
  document.getElementById('np-type').value = p ? p.type : 'jeux';
  document.getElementById('np-libelle').value = p ? p.libelle : '';
  document.getElementById('np-freq').value = p ? p.frequence : 'hebdomadaire';
  document.getElementById('np-methode').value = p ? (p.methode || '') : '';
  const jm = String((p && p.jour) || '').split(':');
  document.getElementById('np-jour').value = jm[jm.length - 1] in NETT_JOURS ? jm[jm.length - 1] : '';
  document.getElementById('np-semaine').value = jm.length === 2 ? jm[0] : '1';
  document.getElementById('np-fois').value = p && p.frequence === 'plusieurs_jour' ? nettFois(p) : '2';
  nettJourChange();
  nettRemplirHoraires(p && p.horaire);
  const sel = document.getElementById('np-produit');
  const liste = typeof PDT_LISTE !== 'undefined' ? PDT_LISTE : [];
  sel.innerHTML = '<option value="">— Aucun —</option>' + liste.map(x => `<option value="${x.id}">${nettEsc(x.nom)}</option>`).join('');
  sel.value = p && p.produit_id ? p.produit_id : '';
  sel.disabled = !liste.length;
  // Pièce de la ligne (seulement si les pièces sont activées : sql/nettoyage_pieces.sql)
  const pc = document.getElementById('np-piece'), grp = document.getElementById('np-piece-groupe');
  const avecPieces = typeof NP_OK !== 'undefined' && NP_OK;
  if (grp) grp.style.display = avecPieces ? '' : 'none';
  if (pc && avecPieces) {
    pc.innerHTML = '<option value="">— Non classé —</option>' + NP_PIECES.map(x => `<option value="${x.id}">${nettEsc(x.icone)} ${nettEsc(x.nom)}</option>`).join('');
    pc.value = p && p.piece_id ? p.piece_id : (pieceId && pieceId !== 'none' ? pieceId : '');
  }
  openModal('nett-plan');
}
async function nettEnregistrerPlan() {
  const creche = nettCreche();
  const libelle = document.getElementById('np-libelle').value.trim();
  if (!creche) return;
  if (!libelle) return showNotif('⚠ Indiquez le jeu ou l’espace à nettoyer.');
  const ligne = {
    type: document.getElementById('np-type').value,
    libelle,
    frequence: document.getElementById('np-freq').value,
    methode: document.getElementById('np-methode').value.trim() || null
  };
  // Colonne jour seulement si elle existe (sql/nettoyage_jour.sql) : détectée sur les lignes déjà lues
  const f = ligne.frequence, jr = document.getElementById('np-jour').value;
  if (NETT_PLAN.length && 'jour' in NETT_PLAN[0]) {
    ligne.jour = jr && f === 'hebdomadaire' ? jr : (jr && f === 'mensuel' ? document.getElementById('np-semaine').value + ':' + jr : null);
  }
  // Colonne fois_par_jour (sql/nettoyage_plusieurs_fois_jour.sql) : posée pour « plusieurs fois par jour », remise à vide sinon
  if (f === 'plusieurs_jour' || (NETT_PLAN.length && 'fois_par_jour' in NETT_PLAN[0])) {
    ligne.fois_par_jour = f === 'plusieurs_jour' ? Math.min(8, Math.max(2, +document.getElementById('np-fois').value || 2)) : null;
  }
  // Colonne horaire seulement si elle existe (sql/nettoyage_horaire.sql)
  if (NETT_PLAN.length && 'horaire' in NETT_PLAN[0]) ligne.horaire = document.getElementById('np-horaire').value || null;
  // Colonne produit_id seulement si la nomenclature existe (script sql/produits_entretien.sql appliqué)
  if (typeof PDT_LISTE !== 'undefined' && PDT_LISTE.length) ligne.produit_id = document.getElementById('np-produit').value || null;
  if (typeof NP_OK !== 'undefined' && NP_OK) ligne.piece_id = document.getElementById('np-piece').value || null;
  try {
    if (NETT_EDIT_ID) {
      const rows = await sbUpdate('nettoyage_plan', NETT_EDIT_ID, ligne);
      if (!rows || !rows.length) throw new Error('modification refusée (droits insuffisants)');
    } else {
      const rows = await sbInsert('nettoyage_plan', { ...ligne, creche, ordre: NETT_PLAN.length + 1 });
      if (!rows || !rows.length) throw new Error('ajout refusé (droits insuffisants)');
    }
    closeModal('modal-nett-plan');
    showNotif('✓ Plan de nettoyage mis à jour');
    nettRecharger();
  } catch (e) { showNotif('⚠ Plan non enregistré : ' + (e.message || e)); }
}
// La ligne n'est pas supprimée : elle sort du plan (actif = false), et les nettoyages déjà notés restent lisibles.
async function nettRetirerPlan(id) {
  const p = NETT_PLAN.find(x => x.id === id);
  if (!p || !confirm('Retirer « ' + p.libelle + ' » du plan ?\nLes nettoyages déjà notés restent dans le registre.')) return;
  try {
    const rows = await sbUpdate('nettoyage_plan', id, { actif: false });
    if (!rows || !rows.length) throw new Error('modification refusée (droits insuffisants)');
    nettRecharger();
  } catch (e) { showNotif('⚠ Retrait impossible : ' + (e.message || e)); }
}
async function nettChargerPlanType() {
  const creche = nettCreche();
  if (!creche || !confirm('Créer ' + NETT_PLAN_TYPE.length + ' lignes de plan type pour ' + creche + ' ?\nVous pourrez les modifier ou les retirer ensuite.')) return;
  try {
    const rows = await sbInsert('nettoyage_plan', NETT_PLAN_TYPE.map((l, i) => ({
      creche, type: l[0], libelle: l[1], frequence: l[2], methode: l[3], ordre: i + 1
    })));
    if (!rows || !rows.length) throw new Error('ajout refusé (droits insuffisants)');
    nettRecharger();
  } catch (e) { showNotif('⚠ Plan type non créé : ' + (e.message || e)); }
}

// ── Export du registre (12 mois) ──────────────────────────────────────────
async function nettExportCSV() {
  const creche = nettCreche();
  if (!creche) return;
  try {
    const depuis = nettJour(new Date(Date.now() - 366 * 864e5));
    const c = encodeURIComponent(creche);
    let tout = [];
    for (let off = 0; ; off += 1000) {   // le serveur plafonne une réponse : on lit par pages
      const page = await sbGet('nettoyage_journal', `select=*&creche=eq.${c}&fait_le=gte.${depuis}&order=fait_le.desc,created_at.desc&limit=1000&offset=${off}`);
      tout = tout.concat(page);
      if (page.length < 1000) break;
    }
    // Classé par type (jeux, puis espaces), puis par fréquence ; à égalité, le plus récent d'abord (tri stable)
    const ordF = Object.keys(NETT_FREQ), ordT = ['jeux', 'espace'];
    const rang = (v, t) => { const i = t.indexOf(v); return i < 0 ? t.length : i; };
    tout.sort((a, b) => rang(a.type, ordT) - rang(b.type, ordT) || rang(a.frequence, ordF) - rang(b.frequence, ordF));
    const lignes = [['Date', 'Crèche', 'Type', 'Jeu ou espace', 'Fréquence', 'Fait par', 'Produit', 'Observation']]
      .concat(tout.map(j => [nettDateFr(j.fait_le), j.creche, NETT_TYPES[j.type] || j.type, j.libelle, NETT_FREQ[j.frequence] || j.frequence || '', j.fait_par || '', j.produit || '', j.observation || '']));
    const csv = '﻿' + lignes.map(l => l.map(v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"').join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'nettoyages_' + creche.replace(/[^a-zA-Z0-9]+/g, '_') + '_' + nettJour() + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    showNotif('✓ ' + tout.length + ' nettoyage' + (tout.length > 1 ? 's' : '') + ' exporté' + (tout.length > 1 ? 's' : ''));
  } catch (e) { showNotif('⚠ Export impossible : ' + (e.message || e)); }
}
