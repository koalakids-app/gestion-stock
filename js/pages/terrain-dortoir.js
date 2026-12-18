/* ================================================================
   ACCÈS TERRAIN — Surveillance du dortoir (préfixe dt)
   Scan de l'affichette QR du dortoir (terrain.html?piece=<id>) → identification
   (4 images ou compte) → le passage est enregistré tout de suite, à l'heure du serveur
   (RPC kk_dortoir_pointer, sql/dortoir_surveillance.sql). Un dortoir = une pièce de
   nettoyage_pieces marquée « dortoir ». Chargé après terrain-nettoyages.js (sb, PROF, esc, toast).
   ================================================================ */
const DT_MAX_DEFAUT = 15;     // intervalle réglementaire : un passage au moins toutes les 15 min (réglable par dortoir : 5 à 15, nettoyage_pieces.dortoir_delai_min)
const dtMax = p => (p && p.dortoir_delai_min >= 5 && p.dortoir_delai_min <= 15) ? p.dortoir_delai_min : DT_MAX_DEFAUT;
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
function dtCalculer(lignes, max) {
  max = max || DT_MAX_DEFAUT;
  let prev = null;
  return lignes.map(l => {
    const o = Object.assign({}, l, { ecart: null, retard: false, debut: true });
    if (prev && prev.type !== 'fin') {
      const min = (new Date(l.controle_le) - new Date(prev.controle_le)) / 60000;
      if (min <= DT_NOUVELLE_SIESTE_MIN) { o.ecart = Math.round(min); o.retard = min > max; o.debut = false; }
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
    let r = await sb.from('nettoyage_pieces').select('id,creche,nom,dortoir,dortoir_delai_min').eq('id', id).eq('actif', true).maybeSingle();
    if (r.error) r = await sb.from('nettoyage_pieces').select('id,creche,nom,dortoir').eq('id', id).eq('actif', true).maybeSingle();   // sans sql/dortoir_delai.sql : 15 min
    if (r.error || !r.data || !r.data.dortoir) return false;   // sans la colonne : comportement d'avant
    p = r.data;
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

async function dtChargerJour(pieceId, jour, max) {
  const [d, f] = dtDebutFin(jour);
  const { data, error } = await sb.from('dortoir_surveillance').select('id,type,controle_le,nom').eq('piece_id', pieceId)
    .gte('controle_le', d).lt('controle_le', f).order('controle_le', { ascending: true });
  if (error) throw error;
  return dtCalculer(data || [], max);
}

function dtLigneHtml(l, avecSuppr) {
  const cls = l.retard ? 'dt-l retard' : 'dt-l';
  const ecart = l.type === 'fin' ? '<span class="dt-t">fin de surveillance</span>'
    : l.debut ? '<span class="dt-t">début</span>'
    : '<span class="dt-t' + (l.retard ? ' rouge' : '') + '">+' + l.ecart + ' min' + (l.retard ? ' ⚠' : '') + '</span>';
  return '<div class="' + cls + '"><b>' + dtHeure(l.controle_le) + '</b> ' + ecart + '<span class="dt-n">' + esc(l.nom || '') + '</span>'
    + (avecSuppr ? '<button class="dt-x" title="Supprimer ce passage" onclick="dtSupprimer(\'' + l.id + '\')">🗑</button>' : '') + '</div>';
}

async function dtRendre() {
  dtFermerTimer();
  let lignes = [];
  try { lignes = await dtChargerJour(DT_PIECE.id, dtJour(), dtMax(DT_PIECE)); } catch (e) { lignes = []; }
  DT_LIGNES = lignes;
  const fin = DT_DERNIER && DT_DERNIER.type === 'fin';
  const heure = dtHeure(DT_DERNIER.le);
  const retards = lignes.filter(l => l.retard).length;
  document.getElementById('dtContenu').innerHTML =
    '<div class="dt-ok"><div class="dt-coche">' + (fin ? '🌤️' : '✓') + '</div>'
    + '<div class="dt-grand">' + (fin ? 'Fin de surveillance enregistrée' : 'Passage enregistré') + ' à ' + heure + '</div>'
    + '<div class="dt-sous">' + esc(DT_PIECE.nom) + ' · ' + esc(DT_PIECE.creche) + (DT_DERNIER.deja ? '<br>(déjà enregistré à l’instant)' : '') + '</div>'
    + (fin ? '' : '<div class="dt-cpt" id="dtCpt"></div>')
    + '</div>'
    + (fin ? '' : '<button class="btn btn-g dt-fin" onclick="dtFinSieste()"><i class="ti ti-sun"></i> Fin de surveillance<br><small>dortoir vide, ou une pro reste dedans</small></button>')
    + '<div class="dt-titre">Aujourd’hui · ' + lignes.length + ' passage' + (lignes.length > 1 ? 's' : '') + (retards ? ' · <span class="rouge">' + retards + ' écart' + (retards > 1 ? 's' : '') + ' &gt; ' + dtMax(DT_PIECE) + ' min</span>' : '') + '</div>'
    + '<div class="dt-liste">' + (lignes.slice().reverse().map(l => dtLigneHtml(l, false)).join('') || '<div class="dt-vide">Aucun passage.</div>') + '</div>';
  if (!fin) { dtCompteARebours(); DT_TIMER = setInterval(dtCompteARebours, 1000); }
}

function dtCompteARebours() {
  const el = document.getElementById('dtCpt');
  if (!el || !DT_DERNIER) { dtFermerTimer(); return; }
  const sec = Math.floor((Date.now() - new Date(DT_DERNIER.le)) / 1000);
  const max = dtMax(DT_PIECE), rest = max * 60 - sec;
  if (rest >= 0) {
    const m = Math.floor(rest / 60), s = String(rest % 60).padStart(2, '0');
    el.className = 'dt-cpt' + (sec >= Math.max(max - 3, 1) * 60 ? ' orange' : '');
    el.textContent = 'Prochain passage avant ' + dtHeure(new Date(new Date(DT_DERNIER.le).getTime() + max * 60000)) + ' (dans ' + m + ':' + s + ')';
  } else {
    el.className = 'dt-cpt rouge';
    el.textContent = '⚠ Passage en retard de ' + Math.ceil(-rest / 60) + ' min : rescannez le QR code';
  }
}

async function dtFinSieste() {
  if (!confirm('Confirmer la fin de surveillance : le dortoir est vide, ou une pro reste dedans avec les enfants ?')) return;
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
    const lire = cols => { let q = sb.from('nettoyage_pieces').select(cols).eq('dortoir', true).eq('actif', true).order('ordre'); return creche ? q.eq('creche', creche) : q; };
    let { data, error } = await lire('id,nom,creche,icone,dortoir_delai_min');
    if (error) ({ data, error } = await lire('id,nom,creche,icone'));   // sans sql/dortoir_delai.sql : 15 min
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
    try { l = await dtChargerJour(p.id, DT_REG.jour, dtMax(p)); } catch (e) {}
    const retards = l.filter(x => x.retard).length;
    html += '<div class="dt-titre">' + esc(p.icone || '😴') + ' ' + esc(p.nom) + ' · ' + esc(p.creche) + '</div>'
      + (DT_REG.jour === dtJour() ? '<button class="btn btn-p" style="width:100%;justify-content:center;margin:4px 0 6px" onclick="dtPasserSansScan(\'' + p.id + '\')"><i class="ti ti-check"></i> Noter un passage maintenant (sans scanner)</button>' : '')
      + '<div class="dt-nb">' + l.length + ' passage' + (l.length > 1 ? 's' : '') + (retards ? ' · <span class="rouge">' + retards + ' écart' + (retards > 1 ? 's' : '') + ' &gt; ' + dtMax(p) + ' min</span>' : (l.length > 1 ? ' · tous dans les ' + dtMax(p) + ' min' : '')) + '</div>'
      + '<div class="dt-liste">' + (l.map(x => dtLigneHtml(x, IS_DIRECTION)).join('') || '<div class="dt-vide">Aucun passage ce jour.</div>') + '</div>'
      + (IS_EMPLOYE ? '' : '<div style="display:flex;gap:8px;margin-top:6px">'
        + '<button class="btn btn-g" style="flex:1;justify-content:center" onclick="dtDelai(\'' + p.id + '\')">⏱ Délai : ' + dtMax(p) + ' min</button>'
        + '<button class="btn btn-g" style="flex:1;justify-content:center" onclick="dtAffichette(\'' + p.id + '\')"><i class="ti ti-qrcode"></i> Affichette QR</button></div>');
  }
  html += '<div style="display:flex;gap:8px;margin-top:10px"><button class="btn btn-g" style="flex:1;justify-content:center" onclick="dtImprimer()"><i class="ti ti-printer"></i> Imprimer / PDF</button></div>';
  html += await dtAlerteHtml();
  box.innerHTML = html;
}
/* Raccourcis direction / référent·e (le paramétrage d'origine reste dans Stock › Nettoyages › Paramétrer les pièces) */
async function dtDelai(id) {
  const p = DT_REG.pieces.find(x => x.id === id); if (!p) return;
  const v = prompt('Délai maximum entre deux passages (de 5 à 15 minutes) pour « ' + p.nom + ' » :\nLe compte à rebours, les écarts en rouge et l’alerte de la tablette suivent ce délai.', String(dtMax(p)));
  if (v === null) return;
  const n = parseInt(v, 10);
  if (!(n >= 5 && n <= 15)) { toast('Saisissez un nombre de minutes entre 5 et 15.', true); return; }
  const { data, error } = await sb.from('nettoyage_pieces').update({ dortoir_delai_min: n === 15 ? null : n }).eq('id', id).select('id');
  if (error || !(data || []).length) { toast('Réglage refusé (SQL « dortoir_delai » appliqué ?).', true); return; }
  p.dortoir_delai_min = n === 15 ? null : n;
  toast('Délai réglé à ' + n + ' min.'); dtRegRendre();
}

function dtQrImage(texte) {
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

async function dtAffichette(id) {
  const p = DT_REG.pieces.find(x => x.id === id); if (!p) return;
  if (window.kkLibs) await window.kkLibs.pret();
  const fen = window.open('', '_blank');
  if (!fen) { toast('Autorisez l’ouverture de fenêtres pour imprimer.', true); return; }
  try {
    const lien = location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '') + 'terrain.html?piece=' + encodeURIComponent(p.id);
    const img = await dtQrImage(lien);
    fen.document.open();
    fen.document.write('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Affichette — ' + esc(p.nom) + '</title>'
      + '<style>@page{size:A4 portrait;margin:0}*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#222}'
      + 'section{width:210mm;height:148.5mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:8mm 16mm}'
      + '.ico{font-size:38px;line-height:1}h1{margin:4px 0 0;font-size:30px}.cr{color:#777;font-size:14px;margin-bottom:8px}img{width:62mm;height:62mm}'
      + '.a{margin:8px 0 2px;font-size:18px;font-weight:700}.b{margin:0;font-size:13px;color:#555;max-width:140mm}'
      + '.pied{position:fixed;bottom:2mm;left:0;right:0;text-align:center;font-size:9px;color:#999}@media screen{body{background:#eee}section{background:#fff;margin:10px auto}}</style></head><body>'
      + '<section><div class="ico">' + esc(p.icone || '😴') + '</div><h1>' + esc(p.nom) + '</h1><div class="cr">' + esc(p.creche) + '</div><img src="' + img + '" alt="QR code">'
      + '<p class="a">Surveillance du dortoir : à chaque passage</p><p class="b">Scannez ce code (au moins toutes les ' + dtMax(p) + ' minutes), tapez vos 4 images : l’heure du passage s’enregistre automatiquement.</p></section>'
      + '<div class="pied">Application créée par David Bucari</div><script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>');
    fen.document.close();
  } catch (e) { fen.close(); toast('Affichette non générée : ' + (e.message || e), true); }
}

/* Passage noté depuis le registre, sans scanner le QR : la personne est déjà identifiée (compte ou code image),
   même RPC que le scan (heure du serveur, double saisie ignorée sous 2 min). */
async function dtPasserSansScan(id) {
  const p = DT_REG.pieces.find(x => x.id === id); if (!p) return;
  if (!confirm('Noter un passage de surveillance à l’instant dans « ' + p.nom + ' » ?\n(À faire seulement si vous êtes dans le dortoir.)')) return;
  DT_PIECE = p;
  await dtPointer('controle');
  dtRegRendre();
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
    try { l = await dtChargerJour(p.id, DT_REG.jour, dtMax(p)); } catch (e) {}
    corps += '<h2>' + esc(p.nom) + ' — ' + esc(p.creche) + ' <small style="font-weight:400">(passage attendu toutes les ' + dtMax(p) + ' min)</small></h2><table><tr><th>Heure</th><th>Écart</th><th>Passage par</th></tr>'
      + (l.map(x => '<tr' + (x.retard ? ' class="r"' : '') + '><td>' + dtHeure(x.controle_le) + '</td><td>'
        + (x.type === 'fin' ? 'fin de surveillance' : x.debut ? 'début' : '+' + x.ecart + ' min' + (x.retard ? ' ⚠' : '')) + '</td><td>' + esc(x.nom || '') + '</td></tr>').join('')
        || '<tr><td colspan="3">Aucun passage ce jour.</td></tr>') + '</table>';
  }
  fen.document.open();
  fen.document.write('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Surveillance du dortoir — ' + dtDateFr(DT_REG.jour) + '</title>'
    + '<style>body{font-family:Arial,sans-serif;margin:18mm;color:#222}h1{font-size:20px}h2{font-size:15px;margin:18px 0 6px}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #bbb;padding:5px 8px;text-align:left}th{background:#f1f1f1}tr.r td{background:#fde4e4;font-weight:700}.p{margin-top:24px;font-size:9px;color:#999;text-align:center}</style></head><body>'
    + '<h1>Registre de surveillance du dortoir — ' + dtDateFr(DT_REG.jour) + '</h1><p>Lignes en rouge : écart supérieur au délai de surveillance du dortoir.</p>'
    + corps + '<div class="p">Application créée par David Bucari</div><script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>');
  fen.document.close();
}

/* ---------- Alerte « passage manquant » sur la tablette de la crèche (alerte-dortoir, sql/dortoir_alerte.sql) ----------
   Seule une tablette ouverte par le lien Accès terrain (jeton) peut s'abonner : jamais un téléphone personnel. */
const DT_VAPID = 'BAYWoYbzpxn-poxeKn-7CPccnX-aGN5y8kXLVCgcgC8a025oz8HMdNj7E36VLgtiD-oV71KhgCECdQGL85kidOk';
const DT_PUSH_OK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const dtSwPret = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, r) => setTimeout(() => r(new Error('sw')), 3000))]);
function dtCleVapid(b64) { const pad = '='.repeat((4 - b64.length % 4) % 4); const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...raw].map(c => c.charCodeAt(0))); }
function dtAppareil() { try { return localStorage.getItem('kk_pointage_appareil') || ''; } catch (e) { return ''; } }
async function dtEnvoyerAbonnement(sub) {
  const j = sub.toJSON();
  const { data, error } = await sb.rpc('kk_dortoir_alerte_abonner', { p_token: kkTciToken(), p_appareil: dtAppareil(), p_endpoint: j.endpoint, p_p256dh: j.keys && j.keys.p256dh, p_auth: j.keys && j.keys.auth, p_ua: navigator.userAgent });
  if (error) throw error;
  return data === true;
}
async function dtAlerteHtml() {
  const entete = '<div class="dt-titre">🔔 Alerte « passage manquant »</div>';
  if (typeof kkTciToken !== 'function' || !kkTciToken()) return entete + '<div class="dt-vide" style="text-align:left;padding:4px 0">L’alerte ne se règle que sur la tablette de la crèche : ouvrez dessus le lien « Accès terrain » (Paramètres › Les établissements), puis revenez ici.</div>';
  if (!DT_PUSH_OK()) return entete + '<div class="dt-vide" style="text-align:left;padding:4px 0">Cet appareil ne gère pas les notifications. Sur iPad, ajoutez d’abord l’Accès terrain à l’écran d’accueil.</div>';
  if (Notification.permission === 'denied') return entete + '<div class="dt-err">Notifications refusées sur cette tablette : autorisez-les dans les réglages du navigateur.</div>';
  let actif = false;
  try { const reg = await dtSwPret(); const sub = await reg.pushManager.getSubscription(); if (sub) { actif = true; dtEnvoyerAbonnement(sub).catch(() => {}); } } catch (e) {}
  return entete + (actif
    ? '<div class="dt-cpt">✓ Cette tablette reçoit l’alerte si aucun passage n’est noté pendant 16 minutes.</div><button class="btn btn-g" style="width:100%;justify-content:center;margin-top:6px" onclick="dtAlerteDesactiver()">Désactiver l’alerte sur cette tablette</button>'
    : '<div class="dt-vide" style="text-align:left;padding:4px 0">Si un dortoir est en surveillance et que 16 minutes passent sans passage noté, une notification s’affiche <b>sur cette tablette seulement</b>.</div><button class="btn btn-p" style="width:100%;justify-content:center" onclick="dtAlerteActiver()"><i class="ti ti-bell"></i> Activer l’alerte sur cette tablette</button>');
}
async function dtAlerteActiver() {
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('Notifications non autorisées.', true); return dtRegRendre(); }
    const reg = await dtSwPret();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: dtCleVapid(DT_VAPID) });
    if (!(await dtEnvoyerAbonnement(sub))) throw new Error('lien de tablette refusé ou SQL non appliqué');
    toast('Alerte activée sur cette tablette.');
  } catch (e) { toast('Activation impossible : ' + (e.message || e), true); }
  dtRegRendre();
}
async function dtAlerteDesactiver() {
  try {
    const reg = await dtSwPret(); const sub = await reg.pushManager.getSubscription();
    if (sub) { const ep = sub.endpoint; await sub.unsubscribe(); await sb.rpc('kk_dortoir_alerte_desabonner', { p_token: kkTciToken(), p_appareil: dtAppareil(), p_endpoint: ep }); }
    toast('Alerte désactivée sur cette tablette.');
  } catch (e) { toast('Désactivation impossible.', true); }
  dtRegRendre();
}

function dtRegFermer() { document.getElementById('ovDortoirReg').classList.remove('on'); }

document.getElementById('qDortoir').onclick = dtOuvrirRegistre;
