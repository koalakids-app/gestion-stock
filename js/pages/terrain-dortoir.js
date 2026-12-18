/* ================================================================
   ACCÈS TERRAIN — Surveillance du dortoir (préfixe dt)
   Scan de l'affichette QR du dortoir (terrain.html?piece=<id>) → identification
   (4 images ou compte) → le passage est enregistré tout de suite, à l'heure du serveur
   (RPC kk_dortoir_pointer, sql/dortoir_surveillance.sql). Un dortoir = une pièce de
   nettoyage_pieces marquée « dortoir ». Chargé après terrain-nettoyages.js (sb, PROF, esc, toast).
   ================================================================ */
const DT_MAX_MIN = 15;        // intervalle réglementaire : un passage au moins toutes les 15 min
const DT_ALERTE_MIN = 12;     // le compte à rebours passe à l'orange
const DT_NOUVELLE_SIESTE_MIN = 90; // un écart plus long sépare deux siestes (pas d'alerte)
let DT_PIECE = null, DT_LIGNES = [], DT_TIMER = null, DT_DERNIER = null;
let DT_REG = { pieces: [], jour: '', creche: '' };

function dtHeure(iso) { return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); }
function dtJour(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function dtDateFr(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (iso || ''); }
function dtNomCourt(n) { return String(n || '').replace(/^Koalakids\s+/i, '').replace(/^Toulon\s+/i, '').trim() || n; }
function dtDebutFin(jour) {
  const [a, m, j] = jour.split('-').map(Number);
  return [new Date(a, m - 1, j).toISOString(), new Date(a, m - 1, j + 1).toISOString()];
}
function dtFermerTimer() { if (DT_TIMER) { clearInterval(DT_TIMER); DT_TIMER = null; } }

/* Écarts entre passages d'une même sieste. Une sieste se termine par « fin de sieste »
   ou par un silence de plus de DT_NOUVELLE_SIESTE_MIN minutes. */
function dtCalculer(lignes) {
  let prev = null;
  return lignes.map(l => {
    const o = Object.assign({}, l, { ecart: null, retard: false, debut: true });
    if (prev && prev.type !== 'fin') {
      const min = (new Date(l.controle_le) - new Date(prev.controle_le)) / 60000;
      if (min <= DT_NOUVELLE_SIESTE_MIN) { o.ecart = Math.round(min); o.retard = min > DT_MAX_MIN; o.debut = false; }
    }
    prev = l;
    return o;
  });
}

/* Appelée par terrainGrantAccess avec l'identifiant de la pièce du QR.
   Renvoie true si c'est un dortoir (le passage est géré ici), false sinon (fiche de nettoyage). */
async function dtOuvrirPiece(id) {
  let p = null;
  try {
    const { data, error } = await sb.from('nettoyage_pieces').select('id,creche,nom,dortoir').eq('id', id).eq('actif', true).maybeSingle();
    if (error || !data || !data.dortoir) return false;   // sans la colonne : comportement d'avant
    p = data;
  } catch (e) { return false; }
  DT_PIECE = p;
  await dtPointer('controle');
  return true;
}

async function dtPointer(type) {
  const ov = document.getElementById('ovDortoir');
  document.getElementById('dtContenu').innerHTML = '<div class="dt-attente">Enregistrement…</div>';
  ov.classList.add('on');
  try {
    const { data, error } = await sb.rpc('kk_dortoir_pointer', { p_piece: DT_PIECE.id, p_type: type });
    if (error) throw error;
    const r = Array.isArray(data) ? data[0] : data;
    if (!r || !r.ok) {
      const msg = { acces_refuse: 'Ce dortoir n’est pas celui de votre crèche.', dortoir_introuvable: 'Dortoir introuvable (affichette retirée ?).', non_connecte: 'Session expirée : reconnectez-vous.' }[r && r.error] || 'Passage non enregistré.';
      document.getElementById('dtContenu').innerHTML = '<div class="dt-err">⚠ ' + esc(msg) + '</div>';
      return;
    }
    DT_DERNIER = { le: r.controle_le, type, deja: !!r.deja };
    await dtRendre();
  } catch (e) {
    const manque = /kk_dortoir_pointer|does not exist|schema cache/i.test(e.message || '');
    document.getElementById('dtContenu').innerHTML = '<div class="dt-err">⚠ ' + (manque ? 'Le registre du dortoir n’est pas encore installé (SQL à appliquer).' : 'Passage NON enregistré : ' + esc(e.message || e) + '<br>Rescannez le QR code.') + '</div>';
  }
}

async function dtChargerJour(pieceId, jour) {
  const [d, f] = dtDebutFin(jour);
  const { data, error } = await sb.from('dortoir_surveillance').select('id,type,controle_le,nom').eq('piece_id', pieceId)
    .gte('controle_le', d).lt('controle_le', f).order('controle_le', { ascending: true });
  if (error) throw error;
  return dtCalculer(data || []);
}

function dtLigneHtml(l, avecSuppr) {
  const cls = l.retard ? 'dt-l retard' : 'dt-l';
  const ecart = l.type === 'fin' ? '<span class="dt-t">fin de sieste</span>'
    : l.debut ? '<span class="dt-t">début</span>'
    : '<span class="dt-t' + (l.retard ? ' rouge' : '') + '">+' + l.ecart + ' min' + (l.retard ? ' ⚠' : '') + '</span>';
  return '<div class="' + cls + '"><b>' + dtHeure(l.controle_le) + '</b> ' + ecart + '<span class="dt-n">' + esc(l.nom || '') + '</span>'
    + (avecSuppr ? '<button class="dt-x" title="Supprimer ce passage" onclick="dtSupprimer(\'' + l.id + '\')">🗑</button>' : '') + '</div>';
}

async function dtRendre() {
  dtFermerTimer();
  let lignes = [];
  try { lignes = await dtChargerJour(DT_PIECE.id, dtJour()); } catch (e) { lignes = []; }
  DT_LIGNES = lignes;
  const fin = DT_DERNIER && DT_DERNIER.type === 'fin';
  const heure = dtHeure(DT_DERNIER.le);
  const retards = lignes.filter(l => l.retard).length;
  document.getElementById('dtContenu').innerHTML =
    '<div class="dt-ok"><div class="dt-coche">' + (fin ? '🌤️' : '✓') + '</div>'
    + '<div class="dt-grand">' + (fin ? 'Fin de sieste enregistrée' : 'Passage enregistré') + ' à ' + heure + '</div>'
    + '<div class="dt-sous">' + esc(DT_PIECE.nom) + ' · ' + esc(DT_PIECE.creche) + (DT_DERNIER.deja ? '<br>(déjà enregistré à l’instant)' : '') + '</div>'
    + (fin ? '' : '<div class="dt-cpt" id="dtCpt"></div>')
    + '</div>'
    + (fin ? '' : '<button class="btn btn-g dt-fin" onclick="dtFinSieste()"><i class="ti ti-sun"></i> Fin de sieste (dortoir vide)</button>')
    + '<div class="dt-titre">Aujourd’hui · ' + lignes.length + ' passage' + (lignes.length > 1 ? 's' : '') + (retards ? ' · <span class="rouge">' + retards + ' écart' + (retards > 1 ? 's' : '') + ' &gt; ' + DT_MAX_MIN + ' min</span>' : '') + '</div>'
    + '<div class="dt-liste">' + (lignes.slice().reverse().map(l => dtLigneHtml(l, false)).join('') || '<div class="dt-vide">Aucun passage.</div>') + '</div>';
  if (!fin) { dtCompteARebours(); DT_TIMER = setInterval(dtCompteARebours, 1000); }
}

function dtCompteARebours() {
  const el = document.getElementById('dtCpt');
  if (!el || !DT_DERNIER) { dtFermerTimer(); return; }
  const sec = Math.floor((Date.now() - new Date(DT_DERNIER.le)) / 1000);
  const rest = DT_MAX_MIN * 60 - sec;
  if (rest >= 0) {
    const m = Math.floor(rest / 60), s = String(rest % 60).padStart(2, '0');
    el.className = 'dt-cpt' + (sec >= DT_ALERTE_MIN * 60 ? ' orange' : '');
    el.textContent = 'Prochain passage avant ' + dtHeure(new Date(new Date(DT_DERNIER.le).getTime() + DT_MAX_MIN * 60000)) + ' (dans ' + m + ':' + s + ')';
  } else {
    el.className = 'dt-cpt rouge';
    el.textContent = '⚠ Passage en retard de ' + Math.ceil(-rest / 60) + ' min : rescannez le QR code';
  }
}

async function dtFinSieste() {
  if (!confirm('Confirmer la fin de sieste : il n’y a plus d’enfant au dortoir ?')) return;
  await dtPointer('fin');
}

function dtFermer() {
  dtFermerTimer();
  document.getElementById('ovDortoir').classList.remove('on');
}

/* ---------- Registre (tuile « Surveillance du dortoir ») ---------- */
async function dtOuvrirRegistre() {
  document.getElementById('ovDortoirReg').classList.add('on');
  const box = document.getElementById('dtRegContenu');
  box.innerHTML = '<div class="dt-attente">Chargement…</div>';
  try {
    let creche = '';
    if (PROF.creche_id) {
      const { data } = await sb.from('creches').select('name').eq('id', PROF.creche_id).maybeSingle();
      creche = data ? dtNomCourt(data.name) : '';
    } else if (IS_DIRECTION) {
      box.innerHTML = '<div class="dt-vide">Choisissez d’abord une crèche (en haut de la page).</div>'; return;
    }
    DT_REG.creche = creche;
    let q = sb.from('nettoyage_pieces').select('id,nom,creche,icone').eq('dortoir', true).eq('actif', true).order('ordre');
    if (creche) q = q.eq('creche', creche);
    const { data, error } = await q;
    if (error) throw error;
    DT_REG.pieces = data || [];
    if (!DT_REG.jour) DT_REG.jour = dtJour();
    await dtRegRendre();
  } catch (e) {
    box.innerHTML = '<div class="dt-err">⚠ ' + (/dortoir|column|schema/i.test(e.message || '') ? 'Le registre du dortoir n’est pas encore installé (SQL à appliquer).' : esc(e.message || e)) + '</div>';
  }
}

async function dtRegRendre() {
  const box = document.getElementById('dtRegContenu');
  if (!DT_REG.pieces.length) {
    box.innerHTML = '<div class="dt-vide">Aucun dortoir paramétré.<br>Stock › Nettoyages › Paramétrer les pièces : cochez « 😴 Dortoir (surveillance) » puis imprimez l’affichette QR.</div>'; return;
  }
  let html = '<div class="f"><label>Jour</label><input type="date" id="dtRegJour" value="' + DT_REG.jour + '" max="' + dtJour() + '" onchange="dtRegJour(this.value)"></div>';
  for (const p of DT_REG.pieces) {
    let l = [];
    try { l = await dtChargerJour(p.id, DT_REG.jour); } catch (e) {}
    const retards = l.filter(x => x.retard).length;
    html += '<div class="dt-titre">' + esc(p.icone || '😴') + ' ' + esc(p.nom) + ' · ' + esc(p.creche) + '</div>'
      + '<div class="dt-nb">' + l.length + ' passage' + (l.length > 1 ? 's' : '') + (retards ? ' · <span class="rouge">' + retards + ' écart' + (retards > 1 ? 's' : '') + ' &gt; ' + DT_MAX_MIN + ' min</span>' : (l.length > 1 ? ' · tous dans les ' + DT_MAX_MIN + ' min' : '')) + '</div>'
      + '<div class="dt-liste">' + (l.map(x => dtLigneHtml(x, IS_DIRECTION)).join('') || '<div class="dt-vide">Aucun passage ce jour.</div>') + '</div>';
  }
  html += '<div style="display:flex;gap:8px;margin-top:10px"><button class="btn btn-g" style="flex:1;justify-content:center" onclick="dtImprimer()"><i class="ti ti-printer"></i> Imprimer / PDF</button></div>';
  box.innerHTML = html;
}
function dtRegJour(j) { if (j) { DT_REG.jour = j; dtRegRendre(); } }

async function dtSupprimer(id) {
  if (!confirm('Supprimer ce passage ? (erreur de scan)')) return;
  const { data, error } = await sb.from('dortoir_surveillance').delete().eq('id', id).select('id');
  if (error || !(data || []).length) { toast('Suppression refusée.', true); return; }
  toast('Passage supprimé.'); dtRegRendre();
}

async function dtImprimer() {
  const fen = window.open('', '_blank');
  if (!fen) { toast('Autorisez l’ouverture de fenêtres pour imprimer.', true); return; }
  let corps = '';
  for (const p of DT_REG.pieces) {
    let l = [];
    try { l = await dtChargerJour(p.id, DT_REG.jour); } catch (e) {}
    corps += '<h2>' + esc(p.nom) + ' — ' + esc(p.creche) + '</h2><table><tr><th>Heure</th><th>Écart</th><th>Passage par</th></tr>'
      + (l.map(x => '<tr' + (x.retard ? ' class="r"' : '') + '><td>' + dtHeure(x.controle_le) + '</td><td>'
        + (x.type === 'fin' ? 'fin de sieste' : x.debut ? 'début' : '+' + x.ecart + ' min' + (x.retard ? ' ⚠' : '')) + '</td><td>' + esc(x.nom || '') + '</td></tr>').join('')
        || '<tr><td colspan="3">Aucun passage ce jour.</td></tr>') + '</table>';
  }
  fen.document.open();
  fen.document.write('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Surveillance du dortoir — ' + dtDateFr(DT_REG.jour) + '</title>'
    + '<style>body{font-family:Arial,sans-serif;margin:18mm;color:#222}h1{font-size:20px}h2{font-size:15px;margin:18px 0 6px}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #bbb;padding:5px 8px;text-align:left}th{background:#f1f1f1}tr.r td{background:#fde4e4;font-weight:700}.p{margin-top:24px;font-size:9px;color:#999;text-align:center}</style></head><body>'
    + '<h1>Registre de surveillance du dortoir — ' + dtDateFr(DT_REG.jour) + '</h1><p>Passage attendu au moins toutes les ' + DT_MAX_MIN + ' minutes. Lignes en rouge : écart supérieur.</p>'
    + corps + '<div class="p">Application créée par David Bucari</div><script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>');
  fen.document.close();
}

function dtRegFermer() { document.getElementById('ovDortoirReg').classList.remove('on'); }

document.getElementById('qDortoir').onclick = dtOuvrirRegistre;
