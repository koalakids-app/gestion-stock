// ─── NETTOYAGE DU MATÉRIEL LIÉ AUX PROPOSITIONS LUDIQUES (préfixe nl) ────────
// Logique commune à Stock › Nettoyages, Accès terrain, Ludothèque › Planning et
// PMS (documents.html). Aucune dépendance à une page : chaque page lui passe
// une fonction de lecture (nlLecteurRest pour sbGet, nlLecteurSb pour supabase-js).
//
// Règle : une proposition placée au planning (planning_propositions) dont le jour
// est passé = UN USAGE. Le matériel est à nettoyer quand le nombre d'usages depuis
// le dernier nettoyage noté (nettoyage_journal.proposition_id) atteint le seuil,
// ou quand le délai maximum est dépassé. En épidémie (nettoyage_epidemies) les
// seuils « épidémie » s'appliquent et les lignes à fréquence fixe du plan de
// nettoyage (jeux et espaces) montent d'un cran.
// Tables : sql/nettoyage_propositions_ludiques.sql (à appliquer à la main).
// Un nettoyage noté le jour même d'un usage est compté APRÈS cet usage.

const NL_FENETRE = 90;   // jours lus en base (planning et registre)
const NL_CATS = ['Sensoriel', 'Manipulation', 'Construction', 'Motricité', 'Imitation', 'Expression artistique', 'Multi-catégories'];
const NL_ICONES = { 'Sensoriel': '👂', 'Manipulation': '🤲', 'Construction': '🧱', 'Motricité': '🏃', 'Imitation': '🎭', 'Expression artistique': '🎨', 'Multi-catégories': '🧸' };
// Valeurs de départ (repères à ajuster par crèche) : u = usages avant nettoyage, j = délai max en jours ; e = en épidémie
const NL_DEFAUT = {
  'Sensoriel': { u: 1, j: 3, ue: 1, je: 1 },
  'Manipulation': { u: 3, j: 7, ue: 1, je: 2 },
  'Construction': { u: 5, j: 14, ue: 2, je: 3 },
  'Motricité': { u: 4, j: 7, ue: 2, je: 2 },
  'Imitation': { u: 3, j: 7, ue: 1, je: 2 },
  'Expression artistique': { u: 1, j: 3, ue: 1, je: 1 },
  'Multi-catégories': { u: 3, j: 7, ue: 1, je: 2 }
};
const NL_DEFAUT_AUTRE = { u: 3, j: 7, ue: 1, je: 2 };
const NL_MOTIFS = ['Gastro-entérite', 'Bronchiolite', 'Grippe', 'Covid-19', 'Syndrome pieds-mains-bouche', 'Varicelle', 'Autre'];

function nlJour(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function nlDateFr(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? m[3] + '/' + m[2] + '/' + m[1] : (iso || '');
}
function nlEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function nlEcartJours(a, b) {   // b - a, en jours (dates ISO)
  return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
}

// ── Lecture ───────────────────────────────────────────────────────────────
// filtres : [['eq'|'gte'|'lte'|'in'|'notnull', colonne, valeur]], ordre : [[colonne, croissant]]
function nlLecteurRest(sbGet) {
  return async (table, cols, filtres, ordre) => {
    const q = ['select=' + encodeURIComponent(cols)];
    (filtres || []).forEach(([op, c, v]) => {
      if (op === 'in') q.push(c + '=in.(' + v.map(encodeURIComponent).join(',') + ')');
      else if (op === 'notnull') q.push(c + '=not.is.null');
      else q.push(c + '=' + op + '.' + encodeURIComponent(v));
    });
    if (ordre && ordre.length) q.push('order=' + ordre.map(([c, asc]) => c + (asc ? '.asc' : '.desc')).join(','));
    q.push('limit=1000');
    return sbGet(table, q.join('&'));
  };
}
function nlLecteurSb(sb) {
  return async (table, cols, filtres, ordre) => {
    let r = sb.from(table).select(cols);
    (filtres || []).forEach(([op, c, v]) => {
      r = op === 'in' ? r.in(c, v) : op === 'notnull' ? r.not(c, 'is', null) : r[op](c, v);
    });
    (ordre || []).forEach(([c, asc]) => { r = r.order(c, { ascending: !!asc }); });
    const { data, error } = await r.limit(1000);
    if (error) throw error;
    return data || [];
  };
}

// Charge règles, épidémies, planning, registre des propositions et les propositions concernées.
// ok = false si le SQL n'est pas appliqué (tables ou colonne absentes) : les pages masquent alors la fonction.
async function nlCharger(lire, creche) {
  const D = { ok: false, creche, regles: [], epidemies: [], planning: [], journal: [], props: [], erreur: '' };
  if (!creche) return D;
  const depuis = nlJour(new Date(Date.now() - NL_FENETRE * 864e5));
  try {
    const [regles, epidemies, planning, journal] = await Promise.all([
      lire('nettoyage_regles_ludiques', '*', [['eq', 'creche', creche]]),
      lire('nettoyage_epidemies', '*', [['eq', 'creche', creche]], [['debut', false]]),
      lire('planning_propositions', 'id,jour,position,proposition_id', [['eq', 'creche', creche], ['gte', 'jour', depuis]]),
      lire('nettoyage_journal', 'id,proposition_id,fait_le,fait_par,produit,observation,created_at,libelle',
        [['eq', 'creche', creche], ['gte', 'fait_le', depuis], ['notnull', 'proposition_id', null]],
        [['fait_le', false], ['created_at', false]])
    ]);
    D.regles = regles; D.epidemies = epidemies; D.planning = planning; D.journal = journal;
    const ids = [...new Set([].concat(planning.map(r => r.proposition_id), journal.map(r => r.proposition_id), regles.map(r => r.proposition_id)).filter(Boolean))];
    D.props = ids.length ? await lire('univers', 'id,nom,cat,souscat,creche', [['in', 'id', ids]]) : [];
    D.ok = true;
  } catch (e) {
    D.erreur = String((e && e.message) || e || 'erreur');
  }
  return D;
}

// ── Épidémie ──────────────────────────────────────────────────────────────
function nlEpidemie(D, auj) {
  auj = auj || nlJour();
  return (D && D.epidemies || []).find(e => e.debut <= auj && (!e.fin || e.fin >= auj)) || null;
}
// Fréquence fixe du plan, renforcée d'un cran pendant une épidémie (jeux et espaces) : mensuel → hebdomadaire → quotidien.
function nlFreqEff(freq, D, auj) {
  const e = nlEpidemie(D, auj);
  if (!e || !e.mesure_plan) return freq;
  return freq === 'mensuel' ? 'hebdomadaire' : freq === 'hebdomadaire' ? 'quotidien' : freq;
}

// ── Règles ────────────────────────────────────────────────────────────────
function nlRegleCat(D, cat) {
  return (D.regles || []).find(r => r.cat === cat) || null;
}
function nlRegleProp(D, propId) {
  return (D.regles || []).find(r => r.proposition_id && String(r.proposition_id) === String(propId)) || null;
}
// Règle applicable à une proposition : dérogation > catégorie de la crèche > valeur par défaut.
function nlRegle(D, prop) {
  const def = NL_DEFAUT[prop && prop.cat] || NL_DEFAUT_AUTRE;
  const rc = nlRegleCat(D, prop && prop.cat) || {};
  const rp = (prop && nlRegleProp(D, prop.id)) || {};
  const pick = (k, kd) => rp[k] != null ? rp[k] : rc[k] != null ? rc[k] : def[kd];
  return {
    u: pick('usages', 'u'), j: pick('jours_max', 'j'), ue: pick('usages_epidemie', 'ue'), je: pick('jours_max_epidemie', 'je'),
    bouche: !!rp.bouche, derogation: !!(rp.id), personnalisee: !!(rc.id || rp.id)
  };
}

// ── État d'une proposition ────────────────────────────────────────────────
function nlProp(D, id) { return (D.props || []).find(p => String(p.id) === String(id)) || null; }
function nlDernierNettoyage(D, propId) {
  return (D.journal || []).find(j => String(j.proposition_id) === String(propId)) || null;   // trié du plus récent au plus ancien
}
// Usages depuis le dernier nettoyage, seuil appliqué (épidémie comprise), état « à nettoyer ».
function nlEtat(D, propId, auj) {
  auj = auj || nlJour();
  const prop = nlProp(D, propId) || { id: propId, nom: 'Proposition supprimée', cat: '' };
  const r = nlRegle(D, prop);
  const ep = nlEpidemie(D, auj), renforce = !!(ep && ep.mesure_usages);
  const dernier = nlDernierNettoyage(D, propId);
  const depuisDate = dernier ? dernier.fait_le : '';
  const usages = (D.planning || []).filter(l => String(l.proposition_id) === String(propId) && l.jour <= auj && l.jour > depuisDate)
    .map(l => l.jour).sort();
  const n = usages.length;
  const seuil = r.bouche ? 1 : Math.max(1, renforce ? Math.min(r.ue, r.u) : r.u);
  const jMax = Math.max(1, renforce ? Math.min(r.je, r.j) : r.j);
  const ref = dernier ? dernier.fait_le : (usages[0] || auj);
  const jours = nlEcartJours(ref, auj);
  const parNombre = n >= seuil, parDelai = n > 0 && jours >= jMax;
  const du = parNombre || parDelai;
  const futurs = (D.planning || []).filter(l => String(l.proposition_id) === String(propId) && l.jour > auj).map(l => l.jour).sort();
  return {
    prop, regle: r, n, seuil, jMax, jours, dernier, du, parNombre, parDelai,
    urgent: du && seuil === 1, renforce,
    dernierUsage: usages.length ? usages[usages.length - 1] : '', prochainUsage: futurs[0] || '',
    pct: Math.min(100, Math.round(n / seuil * 100))
  };
}
// Toutes les propositions utilisées dans la fenêtre lue (planning ou registre), à nettoyer d'abord.
function nlListe(D, auj) {
  const ids = [...new Set([].concat((D.planning || []).map(l => l.proposition_id), (D.journal || []).map(j => j.proposition_id)).filter(Boolean))];
  return ids.map(id => nlEtat(D, id, auj))
    .filter(e => e.prop && (e.prop.nom !== 'Proposition supprimée'))
    .sort((a, b) => (b.du - a.du) || (b.urgent - a.urgent) || String(a.prop.nom).localeCompare(String(b.prop.nom), 'fr'));
}
function nlTexteEtat(e) {
  if (!e.du) return e.n ? e.n + ' / ' + e.seuil + ' usage' + (e.seuil > 1 ? 's' : '') : 'Propre';
  return e.urgent ? 'À nettoyer après usage' : 'À nettoyer';
}
function nlMotif(e) {
  if (!e.du) return '';
  const m = [];
  if (e.parNombre) m.push(e.n + ' usage' + (e.n > 1 ? 's' : '') + ' (seuil ' + e.seuil + ')');
  if (e.parDelai) m.push(e.jours + ' jour' + (e.jours > 1 ? 's' : '') + ' depuis ' + (e.dernier ? 'le dernier nettoyage' : 'le premier usage') + ' (max ' + e.jMax + ')');
  return m.join(' · ');
}

// Ligne à insérer dans nettoyage_journal pour un nettoyage noté sur une proposition.
function nlLigneJournal(creche, prop, extra) {
  extra = extra || {};
  const l = {
    creche, type: 'jeux', libelle: 'Matériel : ' + (prop.nom || 'proposition'), frequence: null,
    proposition_id: prop.id, fait_le: extra.date || nlJour(), fait_par: extra.par || null,
    produit: extra.produit || null, observation: extra.observation || null
  };
  return l;
}

// Périodes d'épidémie qui touchent la fenêtre [depuis, aujourd'hui], et nombre de nettoyages notés dedans.
function nlEpidemiesPeriode(D, depuis) {
  const lu = nlJour(new Date(Date.now() - NL_FENETRE * 864e5));   // le registre n'est lu que sur NL_FENETRE jours
  return (D.epidemies || []).filter(e => !e.fin || e.fin >= depuis).map(e => ({
    ...e,
    nb: e.debut < lu ? null : (D.journal || []).filter(j => j.fait_le >= e.debut && (!e.fin || j.fait_le <= e.fin)).length
  }));
}
function nlBilan(D, jours) {
  const depuis = nlJour(new Date(Date.now() - jours * 864e5)), auj = nlJour();
  return {
    usages: (D.planning || []).filter(l => l.jour >= depuis && l.jour <= auj).length,
    nettoyages: (D.journal || []).filter(j => j.fait_le >= depuis).length,
    enRetard: nlListe(D, auj).filter(e => e.du && ((e.parDelai && e.jours >= e.jMax) || e.parNombre)).length
  };
}
