// ─── DÉTECTION CONTEXTE ──────────────────────────────────────────────────────
const IS_LOCAL = (typeof location !== 'undefined') &&
  (location.protocol === 'file:' ||
   (location.hostname && location.hostname.includes('claudeusercontent')));

// ─── DATA ─────────────────────────────────────────────────────────────────
// Valeurs de secours affichées avant la connexion (mode local / hors ligne) —
// la vraie liste des crèches de l'organisation est chargée après login,
// voir loadCreches() / SK_CRECHE_NAMES.
let CRECHES = ['Brunet', 'Cuers', 'Ollioules', 'St Jean', 'Picot 1', 'Picot 2'];
let CRECHE_COLORS = { 'Brunet': '#F59E0B', 'Cuers': '#10B981', 'Ollioules': '#EF4444', 'St Jean': '#8B5CF6', 'Picot 1': '#0EA5E9', 'Picot 2': '#F43F5E' };
const CRECHE_PALETTE = ['#F59E0B', '#10B981', '#EF4444', '#8B5CF6', '#0EA5E9', '#F43F5E', '#22C55E', '#F97316', '#6366F1', '#EC4899'];
const CAT_ICONS = { 'Sensoriel':'👂','Manipulation':'🤲','Construction':'🧱','Motricité':'🏃','Imitation':'🎭','Expression artistique':'🎨','Mobilier':'🪑','Puériculture':'🍼','Bureautique':'💻','Rangement':'🗂','Décoration':'🎀' };
const CAT_PROPOSITION_ICONS = {
  'Sensoriel':'👂','Manipulation':'🤲','Construction':'🧱','Motricité':'🏃',
  'Imitation':'🎭','Expression artistique':'🎨','Multi-catégories':'🧸'
};

let ARTICLES = [];       // lecture seule, chargé depuis Supabase pour les pickers
let PROPOSITIONS = [];   // table Supabase 'univers' (nom de table conservé)
let SOUSCATS = [];       // table Supabase 'souscats'

let currentCreche = 'all';
let currentPropositionCatFilter = 'all';
let editingPropositionId = null;
let editingSouscatId = null;
let notifTimer = null;

// ─── SUPABASE ─────────────────────────────────────────────────────────────
const SUPA_URL = 'https://juyrceadazrovlitxceb.supabase.co';
const SUPA_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp1eXJjZWFkYXpyb3ZsaXR4Y2ViIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4MjcyMDIsImV4cCI6MjA5NTQwMzIwMn0.yTEoRjhJFm3qj5oY2tLIcCXOWHHbU3rxWoIn47QKmug';
let SK_TOKEN = null;
function skAuthToken(){ return SK_TOKEN || SUPA_KEY; }

async function sbFetchAuth(url, opts) {
  const build = () => {
    const o = Object.assign({}, opts);
    o.headers = Object.assign({}, opts.headers, {
      'apikey': SUPA_KEY,
      'Authorization': 'Bearer ' + skAuthToken(),
    });
    return o;
  };
  let r = await fetch(url, build());
  if (r.status === 401 && SK_REFRESH) {
    console.warn('[Auth] 401 sur ecriture — renouvellement du jeton puis rejeu');
    await skRefreshToken();
    r = await fetch(url, build());
  }
  // Session morte (jeton de renouvellement révoqué : déconnexion depuis un autre module ou
  // appareil) : l'enregistrement échouait en silence. On redemande le mot de passe sans
  // fermer la fenêtre en cours, puis on rejoue la requête.
  if (r.status === 401 && SK_USER && await skReconnecter()) r = await fetch(url, build());
  return r;
}

let _skReconnexion = null;
function skReconnecter() {
  if (_skReconnexion) return _skReconnexion;
  _skReconnexion = new Promise(resolve => {
    const fond = document.createElement('div');
    fond.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px';
    const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    fond.innerHTML = `<form style="background:#fff;border-radius:14px;padding:22px;max-width:360px;width:100%;font-family:inherit">
      <div style="font-weight:700;font-size:16px;margin-bottom:6px">Session expirée</div>
      <div style="font-size:13px;color:#555;margin-bottom:12px">Retapez votre mot de passe pour continuer : ce que vous avez saisi est conservé.<br><b>${esc(SK_USER && SK_USER.email)}</b></div>
      <input type="password" autocomplete="current-password" placeholder="Mot de passe" style="width:100%;padding:10px;border:1px solid #ccc;border-radius:8px;font-size:15px;box-sizing:border-box">
      <div class="err" style="color:#c00;font-size:12px;min-height:16px;margin:6px 0"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end">
        <button type="button" class="annuler" style="padding:9px 14px;border:1px solid #ccc;background:#fff;border-radius:8px">Annuler</button>
        <button type="submit" style="padding:9px 14px;border:0;background:#2563EB;color:#fff;border-radius:8px;font-weight:600">Se reconnecter</button>
      </div></form>`;
    document.body.appendChild(fond);
    const form = fond.querySelector('form'), pwd = fond.querySelector('input'), err = fond.querySelector('.err');
    const fin = ok => { fond.remove(); _skReconnexion = null; resolve(ok); };
    pwd.focus();
    fond.querySelector('.annuler').onclick = () => fin(false);
    form.onsubmit = async e => {
      e.preventDefault();
      err.textContent = '';
      try {
        const r = await fetch(`${SUPA_URL}/auth/v1/token?grant_type=password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'apikey': SUPA_KEY },
          body: JSON.stringify({ email: SK_USER.email, password: pwd.value }),
        });
        const s = await r.json();
        if (!r.ok || !s.access_token) { err.textContent = 'Mot de passe incorrect.'; return; }
        SK_TOKEN = s.access_token;
        SK_REFRESH = s.refresh_token || null;
        skScheduleRefresh(s.expires_in);
        fin(true);
      } catch (x) { err.textContent = 'Erreur réseau. Réessayez.'; }
    };
  });
  return _skReconnexion;
}

const SUPA_HEADERS = {
  'Content-Type': 'application/json',
  'Prefer': 'return=minimal',
  get apikey(){ return SUPA_KEY; },
  get Authorization(){ return 'Bearer ' + skAuthToken(); },
};

const PHOTO_BUCKET = 'assets';
async function uploadPhotoToStorage(file, idHint, folder = 'propositions-photos') {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g,'') || 'jpg';
  const path = `${folder}/${idHint}-${Date.now()}.${ext}`;
  const res = await sbFetchAuth(`${SUPA_URL}/storage/v1/object/${PHOTO_BUCKET}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type || 'image/jpeg', 'x-upsert': 'true' },
    body: file,
  });
  if (!res.ok) {
    const body = await res.text().catch(()=>'');
    throw new Error(`Upload photo : ${res.status} — ${body}`);
  }
  return `${SUPA_URL}/storage/v1/object/public/${PHOTO_BUCKET}/${path}`;
}

function setIndicator(msg, color='var(--ink3)') {
  const el = document.getElementById('save-indicator');
  if (el) { el.textContent = msg; el.style.color = color; el.style.display = 'inline'; }
}
function setSaved() {
  const now = new Date();
  setIndicator('☁️ Sync cloud — ' + now.toLocaleTimeString('fr-FR', {hour:'2-digit',minute:'2-digit'}), 'var(--green)');
}

async function sbGet(table, params='') {
  let query;
  if (!params) query = 'order=id.asc';
  else if (params.includes('order=')) query = params;
  else query = params + '&order=id.asc';
  const r = await sbFetchAuth(`${SUPA_URL}/rest/v1/${table}?${query}`, { headers: {} });
  if (!r.ok) {
    const body = await r.text().catch(() => '');
    throw new Error(`GET ${table} : ${r.status} — ${body}`);
  }
  return r.json();
}
async function sbInsert(table, data) {
  const r = await sbFetchAuth(`${SUPA_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: { ...SUPA_HEADERS, 'Prefer': 'return=representation' },
    body: JSON.stringify(data),
  });
  if (!r.ok) {
    const errBody = await r.text();
    console.error(`INSERT ${table} body envoyé:`, JSON.stringify(data));
    console.error(`INSERT ${table} réponse Supabase:`, errBody);
    throw new Error(`INSERT ${table} : ${r.status} — ${errBody}`);
  }
  return r.json();
}
async function sbUpdate(table, id, data) {
  const r = await sbFetchAuth(`${SUPA_URL}/rest/v1/${table}?id=eq.${id}`, {
    method: 'PATCH',
    headers: { ...SUPA_HEADERS, 'Prefer': 'return=representation' },
    body: JSON.stringify(data),
  });
  if (!r.ok) throw new Error(`UPDATE ${table} : ${r.status}`);
  return r.json();
}
async function sbDelete(table, id) {
  const r = await sbFetchAuth(`${SUPA_URL}/rest/v1/${table}?id=eq.${id}`, {
    method: 'DELETE',
    headers: SUPA_HEADERS,
  });
  if (!r.ok) throw new Error(`DELETE ${table} : ${r.status}`);
}

function rowToArticle(r) {
  return { id: r.id, nom: r.nom, ref: r.ref, cat: r.cat, creche: r.creche,
           stock: r.stock, min: r.min, prix: parseFloat(r.prix)||0,
           fourn: r.fourn||'', notes: r.notes||'',
           photo: r.photo||null, photoName: r.photo_name||null,
           depreciable: r.depreciable !== false };
}

// ── Mapping objet JS ↔ colonnes de la table 'univers' (nom conservé en base) ──
function propositionToRow(p) {
  return {
    id: p.id, nom: p.nom, creche: p.creche, cat: p.cat,
    description: p.desc||null, conseils: p.conseils||null,
    articles: typeof p.articles === 'string' ? p.articles : JSON.stringify(p.articles||[]),
    articles_enrichissement: typeof p.articles_enrichissement === 'string' ? p.articles_enrichissement : JSON.stringify(p.articles_enrichissement||[]),
    photo: p.photo||null,
    photos: p.photos||null,
    souscat: p.souscat||null,
    created_at: p.created_at || new Date().toISOString(),
  };
}
async function savePropositionDB(p, isNew) {
  if (IS_LOCAL) return true;
  try {
    const row = propositionToRow(p);
    if (isNew) await sbInsert('univers', row);
    else {
      const maj = await sbUpdate('univers', p.id, row);
      // PATCH sans ligne touchée (droits ou id inconnu) répond 200 avec [] : on le signale
      if (Array.isArray(maj) && maj.length === 0) throw new Error('aucune ligne modifiée (droits insuffisants ?)');
    }
    setSaved();
    return true;
  } catch(e) {
    console.error('[Supabase] Proposition save:', e);
    showNotif('⚠ Proposition NON enregistrée : ' + e.message);
    return false;
  }
}
async function deletePropositionDB(id) {
  if (IS_LOCAL) return;
  try { await sbDelete('univers', id); setSaved(); }
  catch(e) { console.error('[Supabase] Proposition delete:', e); }
}

// ── Sous-catégories (table 'souscats', schéma inchangé) ──────────────────
function rowToSouscat(r) {
  return { id: r.id, nom: r.nom, cat: r.cat || '', icon: r.icon || '', desc: r.description || '' };
}
function souscatToRow(sc) {
  return { id: sc.id, nom: sc.nom, cat: sc.cat || null, icon: sc.icon || null, description: sc.desc || null };
}
async function saveSouscatDB(sc, isNew) {
  if (IS_LOCAL) return;
  try {
    if (isNew) await sbInsert('souscats', souscatToRow(sc));
    else await sbUpdate('souscats', sc.id, souscatToRow(sc));
    setSaved();
  } catch(e) {
    console.error('[Supabase] Souscat save:', e);
    showNotif('⚠ Sous-catégorie enregistrée localement seulement : ' + e.message);
  }
}
async function deleteSouscatDB(id) {
  if (IS_LOCAL) return;
  try { await sbDelete('souscats', id); setSaved(); }
  catch(e) {
    console.error('[Supabase] Souscat delete:', e);
    showNotif('⚠ Suppression non synchronisée : ' + e.message);
  }
}

// ─── PERSISTANCE LOCALE (cache hors-ligne) ────────────────────────────────
const LS_KEY = 'ludotheque-solo-v1';

function saveData() {
  try {
    const data = { propositions: PROPOSITIONS, souscats: SOUSCATS, savedAt: new Date().toISOString() };
    localStorage.setItem(LS_KEY, JSON.stringify(data));
  } catch(e) { console.warn('[Ludo] Sauvegarde locale impossible:', e); }
}
function loadLocalData() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (Array.isArray(data.propositions)) PROPOSITIONS.splice(0, PROPOSITIONS.length, ...data.propositions);
    if (Array.isArray(data.souscats))     SOUSCATS.splice(0, SOUSCATS.length, ...data.souscats);
    return true;
  } catch(e) { console.warn('[Ludo] Chargement local impossible:', e); return false; }
}

async function loadData() {
  if (IS_LOCAL) {
    setIndicator('💻 Mode local — déployez pour activer Supabase', 'var(--ink3)');
    return false;
  }
  setIndicator('⏳ Connexion à Supabase…', 'var(--amber)');
  try {
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 30000));
    const [univs, souscats, arts] = await Promise.race([
      Promise.all([
        sbGet('univers', 'order=id.desc'),
        sbGet('souscats', 'order=id.asc').catch(() => []),
        sbGet('articles').catch(() => []),
      ]),
      timeout.then(() => { throw new Error('Timeout Supabase'); }),
    ]);
    if (Array.isArray(univs)) {
      const mapped = univs.map(u => ({ ...u, desc: u.desc || u.description || '' }));
      PROPOSITIONS.splice(0, PROPOSITIONS.length, ...mapped);
    }
    if (Array.isArray(souscats)) SOUSCATS.splice(0, SOUSCATS.length, ...souscats.map(rowToSouscat));
    if (Array.isArray(arts) && arts.length > 0) ARTICLES.splice(0, ARTICLES.length, ...arts.map(rowToArticle));
    saveData();
    setSaved();
    return true;
  } catch(e) {
    setIndicator('⚠️ Hors ligne — données locales', 'var(--amber)');
    console.error('[Supabase] Erreur chargement :', e);
    return false;
  }
}

// ─── NOTIFICATIONS ────────────────────────────────────────────────────────
function showNotif(msg) {
  const el = document.getElementById('notif');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(notifTimer);
  notifTimer = setTimeout(() => el.classList.remove('show'), 6000);
}

// ─── CRÈCHE FILTER ────────────────────────────────────────────────────────
function filterCreche(creche) {
  currentCreche = creche;
  renderPropositions();
}

// ─── ONGLET INTERNE ───────────────────────────────────────────────────────
function showLudoTab(tab, btn) {
  ['propositions','planning','souscats'].forEach(t => {
    const el = document.getElementById('ltab-content-' + t);
    if (el) el.style.display = t === tab ? 'block' : 'none';
  });
  document.querySelectorAll('.ludo-tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  if (tab === 'souscats') renderSouscats();
  if (tab === 'propositions') renderPropositions();
  if (tab === 'planning' && typeof plpAfficher === 'function') plpAfficher();
}

// ─── MODALS ───────────────────────────────────────────────────────────────
function openModal(type) {
  if (type === 'proposition') { openModal_proposition(); return; }
  if (type === 'souscat') { openModal_souscat(); return; }
}
function closeModal(id) {
  document.getElementById(id).classList.remove('open');
  document.body.style.overflow = '';
}
const MODALS_SANS_FERMETURE_EXTERIEURE = ['modal-proposition', 'modal-souscat'];
function closeModalClick(e, id) {
  if (MODALS_SANS_FERMETURE_EXTERIEURE.includes(id)) return;
  if (e.target.classList.contains('modal-overlay')) closeModal(id);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.modal-overlay.open').forEach(m => { m.classList.remove('open'); document.body.style.overflow = ''; }); });

// ─── PROPOSITIONS ─────────────────────────────────────────────────────────

let propositionRecherche = '';
// minuscules, sans accents, espaces simplifiés : recherche tolérante
function kkNorm(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
function rechercherPropositions(v) {
  propositionRecherche = v || '';
  const x = document.getElementById('proposition-search-clear');
  if (x) x.style.display = propositionRecherche ? 'block' : 'none';
  renderPropositions();
}
function effacerRecherchePropositions() {
  const i = document.getElementById('proposition-search');
  if (i) i.value = '';
  rechercherPropositions('');
  if (i) i.focus();
}

function renderPropositions() {
  const list = document.getElementById('proposition-list');
  if (!list) return;
  let data = PROPOSITIONS;
  if (currentCreche !== 'all') data = data.filter(p => p.creche === currentCreche);
  if (currentPropositionCatFilter !== 'all') {
    if (currentPropositionCatFilter.startsWith('subcat:')) {
      const scId = parseInt(currentPropositionCatFilter.split(':')[1]);
      data = data.filter(p => p.souscat === scId || p.souscat === String(scId));
    } else {
      data = data.filter(p => p.cat === currentPropositionCatFilter);
    }
  }

  const q = kkNorm(propositionRecherche);
  if (q) {
    const mots = q.split(' ').filter(Boolean);
    data = data.filter(p => {
      const ids = typeof p.articles === 'string' ? JSON.parse(p.articles||'[]') : (p.articles||[]);
      const idsE = typeof p.articles_enrichissement === 'string' ? JSON.parse(p.articles_enrichissement||'[]') : (p.articles_enrichissement||[]);
      const noms = ids.concat(idsE).map(id => (ARTICLES.find(a => a.id === id) || {}).nom || '').join(' ');
      const texte = kkNorm([p.nom, p.desc, p.cat, p.creche, p.conseils, noms].join(' '));
      return mots.every(m => texte.includes(m));
    });
  }

  if (data.length === 0) {
    list.innerHTML = q
      ? `<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--ink3)">
      <div style="font-size:48px;margin-bottom:12px">🔍</div>
      <div style="font-weight:600;font-size:16px;margin-bottom:8px">Aucune proposition trouvée</div>
      <div style="font-size:13px">Essayez un autre mot ou effacez la recherche</div>
    </div>`
      : `<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--ink3)">
      <div style="font-size:48px;margin-bottom:12px">🧸</div>
      <div style="font-weight:600;font-size:16px;margin-bottom:8px">Aucune proposition créée</div>
      <div style="font-size:13px">Cliquez sur "+ Créer une proposition" pour commencer</div>
    </div>`;
    return;
  }

  list.innerHTML = data.map(p => {
    const artIds = typeof p.articles === 'string' ? JSON.parse(p.articles||'[]') : (p.articles||[]);
    const crecheColor = CRECHE_COLORS[p.creche] || '#888';
    const articleNames = artIds
      .map(id => ARTICLES.find(a => a.id === id))
      .filter(Boolean)
      .map(a => a.nom.replace(/\s*\([\d.,]+[\s€]*\)\s*/g,'').replace(/\s*\{.*?\}\s*/g,'').trim());
    const icon = CAT_PROPOSITION_ICONS[p.cat] || '🧸';
    const enrichIdsC = typeof p.articles_enrichissement === 'string' ? JSON.parse(p.articles_enrichissement||'[]') : (p.articles_enrichissement||[]);
    const artsP = artIds.map(id => ARTICLES.find(a => a.id === id)).filter(Boolean);
    const artsE = enrichIdsC.map(id => ARTICLES.find(a => a.id === id)).filter(Boolean);
    const tousNoms = [...artsP.map(a => pwNomArticle(a)), ...artsE.map(a => '✨ ' + pwNomArticle(a))];
    const tags = tousNoms.slice(0, 4).map(n =>
      `<span class="proposition-article-tag">${pwEsc(n)}</span>`).join('') +
      (tousNoms.length > 4 ? `<span class="proposition-article-tag">+${tousNoms.length-4}</span>` : '');
    // pas de photo d'ambiance : mosaïque des photos du matériel (4 max) à la place
    const mosaique = [...artsP, ...artsE].slice(0, 4);

    let allPhotos = [];
    if (p.photos) { try { allPhotos = JSON.parse(p.photos); } catch { allPhotos = [p.photos]; } }
    else if (p.photo) { allPhotos = [p.photo]; }
    const galleryId = 'gal-' + p.id;
    const cardPhotoStr = allPhotos.length === 0 ? (mosaique.length ? `<div class="proposition-card-mosaic n${mosaique.length}">${mosaique.map(a => pwPhoto(a)).join('')}</div>` : '') :
      allPhotos.length === 1
        ? `<div class="proposition-card-gallery single" id="${galleryId}"><img src="${allPhotos[0]}" loading="lazy" onerror="this.parentElement.style.display='none'"></div>`
        : `<div class="proposition-card-gallery multi" id="${galleryId}" onscroll="updateGalleryDots('${galleryId}',${allPhotos.length})">
            ${allPhotos.map(url => `<img src="${url}" loading="lazy" onerror="this.style.display='none'">`).join('')}
           </div>
           <div class="proposition-gallery-dots" id="dots-${galleryId}">
             ${allPhotos.map((_, i) => `<span class="${i===0?'active':''}"></span>`).join('')}
           </div>`;
    return `<div class="proposition-card" onclick="showPropositionDetail('${p.id}')">${cardPhotoStr}
      <div class="proposition-card-header">
        <span class="proposition-icon">${icon}</span>
        <div style="flex:1">
          <div class="proposition-card-title">${p.nom}</div>
          <div class="proposition-card-meta">
            <span style="background:${crecheColor}22;color:${crecheColor};padding:1px 6px;border-radius:10px;font-size:10px">● ${p.creche||'—'}</span>
            <span style="background:var(--accent-lt);color:var(--accent);padding:1px 6px;border-radius:10px;font-size:10px">${p.cat}</span>
          </div>
        </div>
      </div>
      ${p.desc ? `<div class="proposition-card-desc">${p.desc}</div>` : ''}
      ${allPhotos.length && mosaique.length ? `<div class="proposition-card-vignettes">${[...artsP.map(a => [a, 'p']), ...artsE.map(a => [a, 'e'])].slice(0, 6).map(([a, r]) => `<div class="pcv ${r === 'e' ? 'enr' : ''}" title="${pwEsc(pwNomArticle(a))}">${pwPhoto(a)}</div>`).join('')}</div>` : ''}
      <div class="proposition-articles">${tags}</div>
      <div class="proposition-card-actions">
        <button class="btn btn-secondary btn-sm" onclick="event.stopPropagation();editProposition('${p.id}')">✏️ Modifier</button>
        <button class="btn btn-secondary btn-sm" onclick="event.stopPropagation();printProposition('${p.id}')">🖨 Fiche PDF</button>
        <button class="btn btn-danger btn-sm" onclick="event.stopPropagation();deleteProposition('${p.id}')">🗑</button>
      </div>
    </div>`;
  }).join('');
}

function updateGalleryDots(galleryId, total) {
  const el = document.getElementById(galleryId);
  const dots = document.getElementById('dots-' + galleryId);
  if (!el || !dots) return;
  const idx = Math.round(el.scrollLeft / el.offsetWidth * (total-1));
  dots.querySelectorAll('span').forEach((s, i) => s.classList.toggle('active', i === idx));
}
function scrollCarousel(pid, dir) {
  const track = document.getElementById('ctrack-' + pid);
  if (!track) return;
  track.scrollBy({ left: dir * track.offsetWidth, behavior: 'smooth' });
}
function goCarousel(pid, idx) {
  const track = document.getElementById('ctrack-' + pid);
  if (!track) return;
  track.scrollTo({ left: idx * track.offsetWidth, behavior: 'smooth' });
}
function updateCarouselDots(pid, total) {
  const track = document.getElementById('ctrack-' + pid);
  const dots  = document.getElementById('cdots-' + pid);
  if (!track || !dots) return;
  const idx = Math.round(track.scrollLeft / track.offsetWidth);
  dots.querySelectorAll('span').forEach((s, i) => s.classList.toggle('active', i === idx));
}

function filterPropositions(cat, el) {
  currentPropositionCatFilter = cat;
  document.querySelectorAll('#proposition-cat-filters .filter-chip').forEach(b => b.classList.remove('active'));
  if (el) el.classList.add('active');
  renderPropositions();
}
function filterPropositionSubcat(id, el) {
  currentPropositionCatFilter = 'subcat:' + id;
  document.querySelectorAll('#proposition-cat-filters .filter-chip, #proposition-subcat-filters .filter-chip')
    .forEach(b => b.classList.remove('active'));
  if (el) el.classList.add('active');
  renderPropositions();
}

// ─── PHOTOS MULTIPLES ─────────────────────────────────────────────────────
let _propositionPhotos = []; // [{url, file, local}]

function _renderPropositionPhotosPreview() {
  const container = document.getElementById('p-photos-preview');
  if (!container) return;
  if (_propositionPhotos.length === 0) { container.innerHTML = ''; return; }
  container.innerHTML = _propositionPhotos.map((p, i) => `
    <div style="position:relative;flex-shrink:0">
      <img src="${p.url}" alt="Photo ${i+1}"
        style="width:90px;height:70px;object-fit:contain;background:var(--bg);border-radius:8px;border:2px solid var(--border);display:block">
      ${p.local ? '<div style="position:absolute;top:2px;left:2px;background:rgba(0,0,0,0.55);color:#fff;font-size:9px;padding:1px 4px;border-radius:4px">⏳</div>' : ''}
      ${p.anon ? '<div class="pw-anon-ok">🙂 anonyme</div>' : `<button type="button" class="pw-anon-btn" onclick="anonymiserPhotoProposition(${i})">🙂 Anonymiser</button>`}
      <button onclick="removePropositionPhoto(${i})"
        style="position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;background:var(--red);color:#fff;border:none;cursor:pointer;font-size:13px;line-height:1;display:flex;align-items:center;justify-content:center">✕</button>
    </div>`).join('');
}
async function addPropositionPhotos(event) {
  const liste = Array.from(event.target.files || []);
  event.target.value = '';
  return ajouterFichiersProposition(liste);
}
async function ajouterFichiersProposition(liste) {
  const files = liste.filter(file => {
    if (!file.type.startsWith('image/')) { showNotif('⚠ Format non supporté : ' + file.name); return false; }
    if (file.size > 10 * 1024 * 1024) { showNotif('⚠ Photo trop grande (max 10 Mo) : ' + file.name); return false; }
    return true;
  });
  if (!files.length) return;
  const anon = document.getElementById('p-anon')?.checked && typeof anonOuvrir === 'function';
  let finals = files, marque = false;
  if (anon) {
    // Les originaux ne sont jamais ajoutés : seule l'image anonymisée l'est.
    finals = await anonOuvrir(files);
    if (!finals) return;
    marque = true;
  }
  finals.forEach(file => _propositionPhotos.push({ url: URL.createObjectURL(file), file, local: true, anon: marque }));
  _renderPropositionPhotosPreview();
}
// Glisser-déposer d'images sur la zone de dépôt (même traitement que le choix de fichier, anonymisation comprise).
(function () {
  function brancher() {
    const zone = document.getElementById('p-photos-label');
    if (!zone || zone._dnd) return;
    zone._dnd = true;
    const sur = e => { e.preventDefault(); zone.classList.add('pw-depot-sur'); };
    zone.addEventListener('dragenter', sur);
    zone.addEventListener('dragover', e => { sur(e); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; });
    zone.addEventListener('dragleave', e => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('pw-depot-sur'); });
    zone.addEventListener('drop', e => {
      e.preventDefault();
      zone.classList.remove('pw-depot-sur');
      const fichiers = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
      if (fichiers.length) ajouterFichiersProposition(fichiers);
    });
  }
  // Évite que le navigateur ouvre l'image si elle est lâchée à côté de la zone pendant la création.
  window.addEventListener('dragover', e => { if (document.getElementById('p-photos-label') && e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault(); });
  window.addEventListener('drop', e => { if (e.target && e.target.closest && !e.target.closest('#p-photos-label') && document.getElementById('p-photos-label') && e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', brancher); else brancher();
})();
// Anonymiser une photo déjà dans la liste (enregistrée ou non) : l'image est remplacée.
async function anonymiserPhotoProposition(i) {
  const p = _propositionPhotos[i];
  if (!p || typeof anonOuvrir !== 'function') return;
  const res = await anonOuvrir([p.local && p.file ? p.file : p.url]);
  if (!res || !res[0]) return;
  const file = res[0];
  if (p.local && p.url.startsWith('blob:')) URL.revokeObjectURL(p.url);
  _propositionPhotos[i] = { url: URL.createObjectURL(file), file, local: true, anon: true, remplace: p.local ? p.remplace : p.url };
  _renderPropositionPhotosPreview();
  showNotif('🙂 Photo anonymisée — elle remplacera l\'ancienne à l\'enregistrement');
}
// Anciennes images remplacées : supprimées du stockage une fois la proposition enregistrée.
let _anonAnciennes = [];
async function supprimerAnciennesPhotos() {
  const liste = _anonAnciennes; _anonAnciennes = [];
  const prefixe = `${SUPA_URL}/storage/v1/object/public/${PHOTO_BUCKET}/`;
  for (const url of liste) {
    if (!url || !url.startsWith(prefixe)) continue;
    try { await sbFetchAuth(`${SUPA_URL}/storage/v1/object/${PHOTO_BUCKET}/${url.slice(prefixe.length)}`, { method: 'DELETE' }); }
    catch (e) { console.warn('[Photo remplacée non supprimée]', e); }
  }
}
function removePropositionPhoto(i) {
  const p = _propositionPhotos[i];
  if (p && p.local && p.url.startsWith('blob:')) URL.revokeObjectURL(p.url);
  _propositionPhotos.splice(i, 1);
  _renderPropositionPhotosPreview();
}
async function uploadPendingPropositionPhotos(propositionId) {
  for (let i = 0; i < _propositionPhotos.length; i++) {
    const p = _propositionPhotos[i];
    if (!p.local || !p.file) continue;
    try {
      const url = await uploadPhotoToStorage(p.file, `${propositionId}-${i}`, 'propositions-photos');
      if (p.url.startsWith('blob:')) URL.revokeObjectURL(p.url);
      if (p.remplace) _anonAnciennes.push(p.remplace);
      _propositionPhotos[i] = { url, local: false };
    } catch(e) {
      console.error('[Photo proposition upload]', e);
      showNotif('⚠ Erreur upload photo ' + (i+1) + ' — conservée en local');
    }
  }
}
function getPropositionPhotosUrls() {
  return _propositionPhotos.filter(p => !p.local).map(p => p.url);
}
function resetPropositionPhotoUI(photosData) {
  _propositionPhotos.forEach(p => { if (p.local && p.url.startsWith('blob:')) URL.revokeObjectURL(p.url); });
  _propositionPhotos = [];
  _anonAnciennes = [];
  if (photosData) {
    let urls = [];
    try { urls = JSON.parse(photosData); if (!Array.isArray(urls)) urls = [photosData]; }
    catch { urls = photosData ? [photosData] : []; }
    urls.filter(Boolean).forEach(url => _propositionPhotos.push({ url, local: false }));
  }
  _renderPropositionPhotosPreview();
}

// ─── CHOIX VISUEL DU MATÉRIEL (fenêtre en 3 étapes : idée → matériel en photos → aperçu) ───
// État : PW.sel = { idArticle: 'p' (principal) | 'e' (enrichissement) }
const PW = { etape: 1, sel: {}, q: '', type: 'mat', cat: 'Tous', w: 200, zoomId: null };
const pwEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pwNomArticle = a => a.nom.replace(/\s*\([\d.,]+[\s€]*\)\s*/g, '').replace(/\s*\{.*?\}\s*/g, '').trim();
const pwArt = id => ARTICLES.find(a => a.id === id);
const pwIds = r => ARTICLES.filter(a => PW.sel[a.id] === r).map(a => a.id);
function pwCreche() { return document.getElementById('p-creche')?.value || SK_WRITE_CRECHE || CRECHES[0]; }
function pwSource() {
  const c = pwCreche();
  return (c && c !== 'all') ? ARTICLES.filter(a => a.creche === c) : ARTICLES;
}
// photo de l'article (ou icône de sa catégorie sur fond coloré si pas de photo)
function pwPhoto(a, extra = '') {
  const img = a.photo
    ? `<img src="${pwEsc(a.photo)}" alt="" loading="lazy" onerror="this.remove()">`
    : `<span class="pw-ico">${CAT_ICONS[a.cat] || '📦'}</span>`;
  return `<div class="pw-photo">${img}${extra}</div>`;
}

function pwInit(idsP, idsE) {
  PW.sel = {};
  (idsP || []).forEach(i => { PW.sel[i] = 'p'; });
  (idsE || []).forEach(i => { if (!PW.sel[i]) PW.sel[i] = 'e'; });
  PW.q = ''; PW.type = 'mat'; PW.cat = 'Tous'; PW.etape = 1;
  const r = document.getElementById('pw-rech'); if (r) r.value = '';
  pwRenderCats(); pwRenderCreches();
  const cr = document.getElementById('p-creche');
  if (cr) cr.onchange = () => { PW.sel = {}; pwRenderCreches(); };   // le matériel dépend de la crèche
  pwAller(1, true);
}

function pwRenderCats() {
  const sel = document.getElementById('p-cat'); if (!sel) return;
  document.getElementById('pw-cats').innerHTML = Array.from(sel.options).map(o => {
    const n = o.textContent.trim();
    return `<button type="button" class="pw-cat ${sel.value === n ? 'on' : ''}" onclick="pwChoisirCat(this.dataset.n)" data-n="${pwEsc(n)}"><span>${CAT_PROPOSITION_ICONS[n] || '🧸'}</span>${pwEsc(n)}</button>`;
  }).join('');
}
function pwChoisirCat(n) { document.getElementById('p-cat').value = n; pwRenderCats(); }
function pwRenderCreches() {
  const sel = document.getElementById('p-creche'); if (!sel) return;
  const opts = Array.from(sel.options).map(o => o.textContent.trim());
  const box = document.getElementById('pw-crs');
  if (opts.length <= 1) {   // référent·e / employé·e : crèche imposée
    box.innerHTML = `<span class="pw-cr on" style="--c:${CRECHE_COLORS[sel.value] || '#2563EB'}">📍 ${pwEsc(sel.value || opts[0] || '')}</span>
      <span style="font-size:12px;color:var(--ink3)">Les propositions se créent dans votre crèche.</span>`;
    return;
  }
  box.innerHTML = opts.map(n => `<button type="button" class="pw-cr ${sel.value === n ? 'on' : ''}" style="--c:${CRECHE_COLORS[n] || '#2563EB'}" data-n="${pwEsc(n)}" onclick="pwChoisirCreche(this.dataset.n)">${pwEsc(n)}</button>`).join('');
}
function pwChoisirCreche(n) {
  const sel = document.getElementById('p-creche');
  if (sel.value === n) return;
  if (Object.keys(PW.sel).length && !confirm('Changer de crèche vide la sélection du matériel (chaque crèche a son propre inventaire). Continuer ?')) return;
  sel.value = n;
  PW.sel = {};
  pwRenderCreches();
}

// ── étapes ──
function pwAller(n, force) {
  if (!force && PW.etape === 1 && n > 1 && !document.getElementById('p-nom').value.trim()) {
    showNotif('⚠ Donnez un nom à la proposition'); document.getElementById('p-nom').focus(); return;
  }
  n = Math.max(1, Math.min(3, n));
  PW.etape = n;
  document.querySelectorAll('#modal-proposition .pw-step').forEach(el => { el.style.display = (+el.dataset.step === n) ? '' : 'none'; });
  document.getElementById('pw-etapes').innerHTML = ['L’idée', 'Le matériel', 'Aperçu'].map((t, i) =>
    `<div class="pw-etape ${n === i + 1 ? 'on' : ''} ${n > i + 1 ? 'fait' : ''}" onclick="pwAller(${i + 1})"><i>${n > i + 1 ? '✓' : i + 1}</i>${t}</div>`).join('');
  document.getElementById('pw-prec').style.display = n > 1 ? '' : 'none';
  document.getElementById('pw-suiv').style.display = n < 3 ? '' : 'none';
  document.getElementById('btn-save-proposition').style.display = n === 3 ? '' : 'none';
  document.getElementById('pw-plateau').style.display = n === 2 ? '' : 'none';
  if (n === 2) { pwRenderFiltres(); pwRenderGalerie(); pwRenderPlateau(); }
  if (n === 3) pwRenderApercu();
  const body = document.querySelector('#modal-proposition .modal-body'); if (body) body.scrollTop = 0;
}

// ── étape 2 : galerie ──
function pwRecherche(v) { PW.q = v || ''; pwRenderGalerie(); }
function pwTaille(w) { PW.w = w; pwRenderFiltres(); pwRenderGalerie(); }
function pwFiltreType(t) { PW.type = t; PW.cat = 'Tous'; pwRenderFiltres(); pwRenderGalerie(); }
function pwFiltreCat(c) { PW.cat = c; pwRenderFiltres(); pwRenderGalerie(); }
function pwListe() {
  const src = pwSource().filter(a => PW.type === 'conso' ? a.depreciable === false : a.depreciable !== false);
  const mots = kkNorm(PW.q).split(' ').filter(Boolean);
  return src.filter(a => (PW.cat === 'Tous' || a.cat === PW.cat) && mots.every(m => kkNorm(pwNomArticle(a) + ' ' + a.cat).includes(m)));
}
function pwRenderFiltres() {
  const src = pwSource();
  const nMat = src.filter(a => a.depreciable !== false).length, nCon = src.length - nMat;
  document.getElementById('pw-type').innerHTML =
    `<button type="button" class="pw-chip ${PW.type === 'mat' ? 'on' : ''}" onclick="pwFiltreType('mat')">🧸 Matériel (${nMat})</button>` +
    `<button type="button" class="pw-chip ${PW.type === 'conso' ? 'on' : ''}" onclick="pwFiltreType('conso')">🧴 Consommables (${nCon})</button>`;
  const cats = [...new Set(src.filter(a => PW.type === 'conso' ? a.depreciable === false : a.depreciable !== false).map(a => a.cat))];
  document.getElementById('pw-cats-art').innerHTML = ['Tous', ...cats].map(c =>
    `<button type="button" class="pw-chip ${PW.cat === c ? 'on' : ''}" data-c="${pwEsc(c)}" onclick="pwFiltreCat(this.dataset.c)">${c === 'Tous' ? 'Toutes' : (CAT_ICONS[c] || '📦') + ' ' + pwEsc(c)}</button>`).join('');
  document.querySelectorAll('.pw-taille button').forEach(b => b.classList.toggle('on', +b.dataset.w === PW.w));
}
function pwRenderGalerie() {
  const g = document.getElementById('pw-galerie'); if (!g) return;
  g.style.setProperty('--w', PW.w + 'px');
  if (!ARTICLES.length) { g.innerHTML = '<div class="pw-vide">Aucun article dans l’inventaire.</div>'; return; }
  const l = pwListe();
  g.innerHTML = l.length ? l.map(a => {
    const r = PW.sel[a.id];
    const bas = a.stock <= (a.min || 0);
    return `<div class="pw-art ${r ? 'sel' : ''} ${r === 'e' ? 'enr' : ''}" onclick="pwBasculer(${JSON.stringify(a.id).replace(/"/g, '&quot;')})">
      ${pwPhoto(a, `<span class="pw-coche">${r === 'e' ? '✨' : r ? '✓' : ''}</span><button type="button" class="pw-loupe" title="Voir en grand" onclick="event.stopPropagation();pwZoom(${JSON.stringify(a.id).replace(/"/g, '&quot;')})">🔍</button><span class="pw-stk ${bas ? 'bas' : ''}">${a.stock} en stock</span>`)}
      <div class="pw-inf"><div class="pw-nom">${pwEsc(pwNomArticle(a))}</div><div class="pw-meta">${pwEsc(a.cat)}</div></div></div>`;
  }).join('') : `<div class="pw-vide">${PW.q || PW.cat !== 'Tous' ? 'Aucun article ne correspond à cette recherche.' : 'Aucun article pour la crèche « ' + pwEsc(pwCreche()) + ' ».'}</div>`;
}
function pwBasculer(id) {
  const r = PW.sel[id];
  if (!r) PW.sel[id] = 'p'; else if (r === 'p') PW.sel[id] = 'e'; else delete PW.sel[id];
  pwRenderGalerie(); pwRenderPlateau();
}
function pwRetirer(id) {
  delete PW.sel[id];
  if (PW.etape === 2) { pwRenderGalerie(); pwRenderPlateau(); } else pwRenderApercu();
}
function pwRenderPlateau() {
  const p = pwIds('p'), e = pwIds('e');
  document.getElementById('pw-plateau').innerHTML = `<div class="pw-plateau-in">
    <div class="pw-sel-liste">${(p.length + e.length) ? [...p, ...e].map(id => {
      const a = pwArt(id), r = PW.sel[id], idJs = JSON.stringify(id).replace(/"/g, '&quot;');
      return `<div class="pw-puce ${r === 'e' ? 'enr' : ''}" title="${pwEsc(pwNomArticle(a))}">${pwPhoto(a)}<button type="button" class="pw-x" onclick="pwRetirer(${idJs})">✕</button><em>${r === 'e' ? '✨ ' : ''}${pwEsc(pwNomArticle(a))}</em></div>`;
    }).join('') : '<span class="pw-rien">Aucun article choisi pour l’instant — touchez une photo ci-dessus.</span>'}</div>
    <div class="pw-compte"><b>${p.length}</b> principal${p.length > 1 ? 'ux' : ''}<br><span style="color:#2A2460"><b>${e.length}</b> enrichissement${e.length > 1 ? 's' : ''}</span></div></div>`;
}

// ── agrandissement ──
function pwZoom(id) {
  PW.zoomId = id;
  const a = pwArt(id); if (!a) return;
  const r = PW.sel[id], idJs = JSON.stringify(id).replace(/"/g, '&quot;');
  const bas = a.stock <= (a.min || 0);
  document.getElementById('pw-zoom').innerHTML = `<div class="pw-zoom-photo">${pwPhoto(a)}
      <button type="button" class="pw-fleche" style="left:10px" onclick="pwVoisin(-1)">‹</button><button type="button" class="pw-fleche" style="right:10px" onclick="pwVoisin(1)">›</button></div>
    <div class="pw-zoom-d"><button type="button" class="pw-fermer" onclick="pwFermerZoom()">✕</button>
      <h3>${pwEsc(pwNomArticle(a))}</h3>
      <div class="pw-kv"><span>${CAT_ICONS[a.cat] || '📦'} ${pwEsc(a.cat)}</span><span>${a.stock} en stock · ${pwEsc(a.creche || '')}</span>${bas ? '<span style="background:#FEF2F2;color:#DC2626">Stock bas</span>' : ''}</div>
      ${a.notes ? `<p style="color:var(--ink2);line-height:1.5;font-size:14px">${pwEsc(a.notes)}</p>` : ''}
      <div class="pw-nav">
        <button type="button" class="btn ${r === 'p' ? 'pw-on-p' : 'btn-secondary'}" onclick="pwChoisir(${idJs},'p')">${r === 'p' ? '✓ Principal' : '+ Matériel principal'}</button>
        <button type="button" class="btn ${r === 'e' ? 'pw-on-e' : 'btn-secondary'}" onclick="pwChoisir(${idJs},'e')">${r === 'e' ? '✨ Enrichissement' : '+ Enrichissement'}</button>
      </div>
      ${r ? `<button type="button" class="btn btn-secondary" onclick="pwRetirer(${idJs});pwZoom(${idJs})">Retirer de la proposition</button>` : ''}
    </div>`;
  document.getElementById('pw-voile').classList.add('on');
}
function pwChoisir(id, r) {
  if (PW.sel[id] === r) delete PW.sel[id]; else PW.sel[id] = r;
  pwRenderGalerie(); pwRenderPlateau(); pwZoom(id);
}
function pwVoisin(d) {
  const l = pwListe(); if (!l.length) return;
  let i = l.findIndex(x => x.id === PW.zoomId);
  i = (i + d + l.length) % l.length;
  pwZoom(l[i].id);
}
function pwFermerZoom() { document.getElementById('pw-voile').classList.remove('on'); }
document.addEventListener('keydown', e => {
  if (!document.getElementById('pw-voile')?.classList.contains('on')) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); pwFermerZoom(); }   // ne ferme que l'agrandissement, pas la fenêtre
  if (e.key === 'ArrowRight') pwVoisin(1);
  if (e.key === 'ArrowLeft') pwVoisin(-1);
}, true);

// ── étape 3 : aperçu ──
function pwRenderApercu() {
  const p = pwIds('p').map(pwArt), e = pwIds('e').map(pwArt);
  const cat = document.getElementById('p-cat').value;
  const photosAmb = _propositionPhotos.map(x => `<div class="pw-photo"><img src="${pwEsc(x.url)}" alt=""></div>`);
  const vignettes = [...photosAmb, ...[...p, ...e].map(a => pwPhoto(a))].slice(0, 5);
  document.getElementById('pw-collage').innerHTML = vignettes.length
    ? `<div class="pw-collage">${vignettes.join('')}</div>` : '<div class="pw-vide">Aucun article choisi</div>';
  const nom = document.getElementById('p-nom').value.trim();
  const desc = document.getElementById('p-desc').value.trim();
  document.getElementById('pw-resume').innerHTML = `
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px"><span class="pw-role">${CAT_PROPOSITION_ICONS[cat] || '🧸'} ${pwEsc(cat)}</span><span class="pw-role">📍 ${pwEsc(pwCreche())}</span></div>
    <h3 style="font-size:22px;margin:4px 0">${pwEsc(nom) || 'Proposition sans nom'}</h3>
    ${desc ? `<p style="color:var(--ink2);margin-top:4px;white-space:pre-line">${pwEsc(desc)}</p>` : ''}`;
  const ligne = (a, r) => {
    const idJs = JSON.stringify(a.id).replace(/"/g, '&quot;');
    return `<div class="pw-ligne">${pwPhoto(a)}<div class="pw-nom" style="flex:1">${pwEsc(pwNomArticle(a))}</div>
      <button type="button" class="pw-role ${r}" onclick="pwRole(${idJs})" title="Changer le rôle">${r === 'p' ? 'Principal' : '✨ Enrichissement'}</button>
      <button type="button" class="pw-role" onclick="pwRetirer(${idJs})" title="Retirer">✕</button></div>`;
  };
  document.getElementById('pw-liste-p').innerHTML = p.map(a => ligne(a, 'p')).join('') || '<span class="pw-rien">Aucun</span>';
  document.getElementById('pw-liste-e').innerHTML = e.map(a => ligne(a, 'e')).join('') || '<span class="pw-rien">Aucun</span>';
}
function pwRole(id) { PW.sel[id] = PW.sel[id] === 'p' ? 'e' : 'p'; pwRenderApercu(); }

function getSelectedArticleIds() { return pwIds('p'); }
function getSelectedEnrichissementIds() { return pwIds('e'); }

// ─── CRUD PROPOSITION ─────────────────────────────────────────────────────
function openModal_proposition() {
  editingPropositionId = null;
  document.getElementById('modalPropositionTitle').textContent = 'Créer une proposition';
  document.getElementById('btn-save-proposition').textContent = '✨ Enregistrer la proposition';
  ['p-nom','p-desc','p-conseils'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  const photosPreview = document.getElementById('p-photos-preview');
  if (photosPreview) photosPreview.innerHTML = '';
  const catSel = document.getElementById('p-cat');
  if (catSel) catSel.value = 'Sensoriel';
  const crecheEl = document.getElementById('p-creche');
  if (crecheEl) crecheEl.value = (currentCreche && currentCreche !== 'all') ? currentCreche : (SK_WRITE_CRECHE || CRECHES[0]);
  updateSouscatSelectors();
  pwInit([], []);
  document.getElementById('modal-proposition').classList.add('open');
  if (window.innerWidth > 768) document.body.style.overflow = 'hidden';
}

async function saveProposition() {
  const nom = document.getElementById('p-nom').value.trim();
  if (!nom) { showNotif('⚠ Nom obligatoire'); return; }

  // La colonne univers.id est un uuid : un nombre (Date.now()) était refusé par la base
  // et la proposition n'existait plus qu'en cache local (disparue au rechargement).
  const propositionId = editingPropositionId || (window.crypto && crypto.randomUUID
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
      }));

  // jeton vérifié avant l'envoi des photos (le stockage répond 400, pas 401, à un jeton périmé)
  if (!IS_LOCAL && SK_USER) {
    try {
      const v = await fetch(`${SUPA_URL}/auth/v1/user`, { headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + skAuthToken() } });
      if (v.status === 401 || v.status === 403) {
        await skRefreshToken();
        const v2 = await fetch(`${SUPA_URL}/auth/v1/user`, { headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + skAuthToken() } });
        if ((v2.status === 401 || v2.status === 403) && !(await skReconnecter())) { showNotif('⚠ Session expirée : proposition non enregistrée'); return; }
      }
    } catch (e) { /* réseau : l'enregistrement signalera l'erreur */ }
  }

  const hasLocal = _propositionPhotos.some(p => p.local);
  if (hasLocal) showNotif('📤 Envoi des photos…');
  if (!IS_LOCAL) await uploadPendingPropositionPhotos(propositionId);

  const photosUrls = getPropositionPhotosUrls();
  const photoUrl = photosUrls[0] || null;
  const photosJson = photosUrls.length > 0 ? JSON.stringify(photosUrls) : null;

  const creche = document.getElementById('p-creche')?.value || SK_WRITE_CRECHE || CRECHES[0];
  const data = {
    nom,
    creche,
    cat:                     document.getElementById('p-cat').value,
    desc:                    document.getElementById('p-desc').value.trim(),
    conseils:                document.getElementById('p-conseils').value.trim(),
    articles:                JSON.stringify(getSelectedArticleIds()),
    articles_enrichissement: JSON.stringify(getSelectedEnrichissementIds()),
    souscat:                 parseInt(document.getElementById('p-souscat')?.value) || null,
    photo:                   photoUrl,
    photos:                  photosJson,
    created_at:              new Date().toISOString(),
  };

  if (editingPropositionId) {
    const idx = PROPOSITIONS.findIndex(p => p.id === editingPropositionId);
    if (idx >= 0) {
      const avant = PROPOSITIONS[idx];
      PROPOSITIONS[idx] = { ...avant, ...data };
      if (!IS_LOCAL && !(await savePropositionDB(PROPOSITIONS[idx], false))) {
        PROPOSITIONS[idx] = avant;   // échec : on garde la fenêtre ouverte, rien n'est perdu
        return;
      }
    }
    showNotif('✅ Proposition mise à jour');
  } else {
    const newP = { id: propositionId, ...data };
    if (!IS_LOCAL && !(await savePropositionDB(newP, true))) return;   // message d'erreur déjà affiché
    PROPOSITIONS.unshift(newP);
    showNotif('✨ Proposition créée !');
  }
  saveData();
  supprimerAnciennesPhotos();
  closeModal('modal-proposition');
  renderPropositions();
}

function editProposition(id) {
  const p = PROPOSITIONS.find(x => x.id === id);
  if (!p) return;
  editingPropositionId = id;
  document.getElementById('modalPropositionTitle').textContent = 'Modifier la proposition';
  document.getElementById('btn-save-proposition').textContent = '💾 Mettre à jour';
  document.getElementById('p-nom').value      = p.nom;
  document.getElementById('p-cat').value      = p.cat;
  document.getElementById('p-desc').value     = p.desc || '';
  document.getElementById('p-conseils').value = p.conseils || '';
  updateSouscatSelectors();
  const scEl = document.getElementById('p-souscat'); if (scEl) scEl.value = p.souscat || '';
  const selIds = typeof p.articles === 'string' ? JSON.parse(p.articles||'[]') : (p.articles||[]);
  const enrichIds = typeof p.articles_enrichissement === 'string' ? JSON.parse(p.articles_enrichissement||'[]') : (p.articles_enrichissement||[]);
  const crecheEl2 = document.getElementById('p-creche');
  if (crecheEl2) crecheEl2.value = p.creche || CRECHES[0];
  resetPropositionPhotoUI(p.photos || p.photo || null);
  pwInit(selIds, enrichIds);
  document.getElementById('modal-proposition').classList.add('open');
  if (window.innerWidth > 768) document.body.style.overflow = 'hidden';
}

function deleteProposition(id) {
  const p = PROPOSITIONS.find(x => x.id === id);
  if (!p || !confirm(`Supprimer "${p.nom}" ?`)) return;
  PROPOSITIONS = PROPOSITIONS.filter(x => x.id !== id);
  saveData();
  renderPropositions();
  showNotif('🗑 Proposition supprimée');
  if (!IS_LOCAL) deletePropositionDB(id).catch(e => {
    console.error('[Supabase] deleteProposition:', e);
    showNotif('⚠ Supprimé localement mais erreur Supabase — rechargez pour vérifier');
  });
}

function showPropositionDetail(id) {
  const p = PROPOSITIONS.find(x => x.id === id);
  if (!p) return;
  const icon = CAT_PROPOSITION_ICONS[p.cat] || '🧸';
  const artIds = typeof p.articles === 'string' ? JSON.parse(p.articles||'[]') : (p.articles||[]);
  const arts = artIds.map(aid => ARTICLES.find(a => a.id === aid)).filter(Boolean);

  let photosUrls = [];
  if (p.photos) { try { photosUrls = JSON.parse(p.photos); } catch { photosUrls = [p.photos]; } }
  else if (p.photo) { photosUrls = [p.photo]; }

  const enrichIds = typeof p.articles_enrichissement === 'string' ? JSON.parse(p.articles_enrichissement||'[]') : (p.articles_enrichissement||[]);
  const enrichArts = enrichIds.map(aid => ARTICLES.find(a => a.id === aid)).filter(Boolean);

  function articleRow(a) {
    const stockOk = a.stock > 0;
    return `<div class="pdet-art" title="${pwEsc(pwNomArticle(a))}">
      ${pwPhoto(a)}
      <div class="pdet-nom">${pwEsc(pwNomArticle(a))}</div>
      <div class="pdet-meta">${pwEsc(a.cat)}${a.fourn ? ' · ' + pwEsc(a.fourn) : ''}</div>
      <div class="pdet-stock" style="color:${stockOk?'var(--green)':'var(--red)'}">${stockOk ? `✅ ${a.stock} dispo` : '❌ Rupture'}</div>
    </div>`;
  }
  const crecheCol = CRECHE_COLORS[p.creche] || '#888';

  document.getElementById('detail-proposition-title').textContent = p.nom;
  document.getElementById('detail-proposition-body').innerHTML = `
    ${photosUrls.length > 0 ? `
      <div class="proposition-carousel" id="carousel-${p.id}">
        <div class="proposition-carousel-track" id="ctrack-${p.id}" onscroll="updateCarouselDots('${p.id}',${photosUrls.length})">
          ${photosUrls.map((url, i) => `<img src="${url}" alt="Photo ${i+1}" loading="lazy" onerror="this.style.display='none'">`).join('')}
        </div>
        ${photosUrls.length > 1 ? `
          <button class="proposition-carousel-btn prev" onclick="event.stopPropagation();scrollCarousel('${p.id}',-1)">&#8249;</button>
          <button class="proposition-carousel-btn next" onclick="event.stopPropagation();scrollCarousel('${p.id}',1)">&#8250;</button>
          <div class="proposition-carousel-dots" id="cdots-${p.id}">
            ${photosUrls.map((_, i) => `<span class="${i===0?'active':''}" onclick="event.stopPropagation();goCarousel('${p.id}',${i})"></span>`).join('')}
          </div>` : ''}
      </div>` : ''}
    <div style="display:flex;gap:16px;align-items:center;margin-bottom:20px">
      <span style="font-size:48px">${icon}</span>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <span style="background:${crecheCol}22;color:${crecheCol};padding:3px 10px;border-radius:12px;font-size:12px;font-weight:600">● ${pwEsc(p.creche||'—')}</span>
        <span style="background:var(--accent-lt);color:var(--accent);padding:3px 10px;border-radius:12px;font-size:12px;font-weight:600">${pwEsc(p.cat)}</span>
      </div>
    </div>
    ${p.desc ? `<div style="background:var(--bg);border-radius:8px;padding:14px;margin-bottom:16px;font-size:13px;line-height:1.6;color:var(--ink)"><strong>🎯 Objectifs :</strong><br>${p.desc}</div>` : ''}
    <div style="margin-bottom:16px">
      <div style="font-weight:700;font-size:13px;margin-bottom:10px">🧸 Matériel principal (${arts.length} article${arts.length>1?'s':''})</div>
      ${arts.length === 0 ? '<div style="color:var(--ink3);font-size:13px">Aucun article sélectionné</div>' : `<div class="pdet-grille">${arts.map(articleRow).join('')}</div>`}
    </div>
    ${enrichArts.length > 0 ? `
    <div style="margin-bottom:16px">
      <div style="font-weight:700;font-size:13px;margin-bottom:10px;color:var(--accent)">✨ Enrichissement (${enrichArts.length} article${enrichArts.length>1?'s':''})</div>
      <div class="pdet-grille">${enrichArts.map(articleRow).join('')}</div>
    </div>` : ''}
    ${p.conseils ? `<div style="background:#FEF9C3;border:1px solid #FDE68A;border-radius:8px;padding:14px;font-size:13px;line-height:1.6"><strong>💡 Mise en scène :</strong><br>${p.conseils}</div>` : ''}
  `;
  document.getElementById('detail-proposition-footer').innerHTML = `
    <button class="btn btn-secondary" onclick="closeModal('modal-proposition-detail')">Fermer</button>
    <button class="btn btn-secondary" onclick="closeModal('modal-proposition-detail');editProposition('${p.id}')">✏️ Modifier</button>
    <button class="btn btn-primary" onclick="printProposition('${p.id}')">🖨 Fiche PDF</button>
  `;
  document.getElementById('modal-proposition-detail').classList.add('open');
  if (window.innerWidth > 768) document.body.style.overflow = 'hidden';
}

function printProposition(id) {
  const p = PROPOSITIONS.find(x => x.id === id);
  if (!p) return;
  const icon = CAT_PROPOSITION_ICONS[p.cat] || '🧸';
  const artIds = typeof p.articles === 'string' ? JSON.parse(p.articles||'[]') : (p.articles||[]);
  const arts = artIds.map(aid => ARTICLES.find(a => a.id === aid)).filter(Boolean);
  const enrichIds = typeof p.articles_enrichissement === 'string' ? JSON.parse(p.articles_enrichissement||'[]') : (p.articles_enrichissement||[]);
  const enrichArts = enrichIds.map(aid => ARTICLES.find(a => a.id === aid)).filter(Boolean);

  let pdfPhotos = [];
  if (p.photos) { try { pdfPhotos = JSON.parse(p.photos); } catch { pdfPhotos = [p.photos]; } }
  else if (p.photo) { pdfPhotos = [p.photo]; }
  pdfPhotos = pdfPhotos.filter(Boolean);

  function articleRows(list) {
    return list.map(a => {
      const n = a.nom.replace(/\s*\([\d.,]+[\s€]*\)\s*/g,'').replace(/\s*\{.*?\}\s*/g,'').trim();
      const vignette = a.photo
        ? `<img src="${a.photo}" alt="" style="width:56px;height:56px;object-fit:contain;background:#F5F5F4;border-radius:6px;display:block" crossorigin="anonymous">`
        : `<div style="width:56px;height:56px;background:#F5F5F4;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:26px">${CAT_ICONS[a.cat]||'📦'}</div>`;
      return `<tr>
        <td style="padding:6px 10px;border-bottom:1px solid #E7E5E0;width:70px">${vignette}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #E7E5E0">${n}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #E7E5E0;text-align:center">${a.cat}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #E7E5E0;text-align:center;font-weight:600;color:${a.stock>0?'#16A34A':'#DC2626'}">${a.stock > 0 ? a.stock + ' dispo' : 'Rupture'}</td>
      </tr>`;
    }).join('');
  }
  const rowsHTML = articleRows(arts);
  const enrichRowsHTML = articleRows(enrichArts);

  const html = `<!DOCTYPE html><html lang="fr"><head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width,initial-scale=1.0">
    <title>Fiche proposition — ${p.nom}</title>
    <style>
      * { margin:0; padding:0; box-sizing:border-box; }
      body { font-family:Arial,sans-serif; font-size:14px; color:#111; padding:28px; max-width:800px; margin:0 auto; }
      .header { border-bottom:3px solid #1C1917; padding-bottom:16px; margin-bottom:20px; }
      .title { font-size:26px; font-weight:bold; margin-bottom:6px; }
      .meta { display:flex; gap:20px; flex-wrap:wrap; font-size:13px; color:#555; }
      .meta span { background:#F5F5F4; padding:3px 10px; border-radius:20px; }
      .section { margin-bottom:20px; }
      .section h3 { font-size:14px; font-weight:700; margin-bottom:10px; color:#444; text-transform:uppercase; letter-spacing:0.5px; }
      .desc-box { background:#F5F5F4; border-radius:8px; padding:14px; font-size:13px; line-height:1.7; }
      table { width:100%; border-collapse:collapse; }
      thead tr { background:#1C1917; color:white; }
      th { padding:9px 10px; font-size:12px; text-align:left; }
      .conseils-box { background:#FEF9C3; border:1px solid #FDE68A; border-radius:8px; padding:14px; font-size:13px; line-height:1.7; }
      .footer { margin-top:30px; font-size:10px; color:#999; border-top:1px solid #E7E5E0; padding-top:12px; }
      @media print { @page { margin:1.5cm; } body { padding:0; } }
    </style>
    </head><body>
    <div class="header">
      <div style="display:flex;gap:20px;align-items:flex-start;flex-wrap:wrap">
        <div style="flex:1;min-width:200px">
          <div class="title">${icon} ${p.nom}</div>
          <div class="meta" style="margin-top:8px">
            <span>📂 ${p.cat}</span>
            <span>🏠 ${p.creche||'—'}</span>
          </div>
        </div>
      </div>
    </div>
    ${pdfPhotos.length > 0 ? `<div class="section">
      <h3>📷 Photos</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px">
        ${pdfPhotos.map((url,i) => `<div style="height:150px;border-radius:8px;overflow:hidden;border:1px solid #E7E5E0"><img src="${url}" alt="Photo ${i+1}" style="width:100%;height:100%;object-fit:contain;background:#F5F5F4" crossorigin="anonymous"></div>`).join('')}
      </div></div>` : ''}
    ${p.desc ? `<div class="section"><h3>🎯 Objectifs pédagogiques</h3><div class="desc-box">${p.desc}</div></div>` : ''}
    <div class="section">
      <h3>🧸 Matériel principal (${arts.length} article${arts.length>1?'s':''})</h3>
      <table><thead><tr>
        <th style="width:70px"></th><th>Article</th><th style="text-align:center;width:140px">Catégorie</th><th style="text-align:center;width:100px">Disponibilité</th>
      </tr></thead>
      <tbody>${rowsHTML}</tbody></table>
    </div>
    ${enrichArts.length > 0 ? `<div class="section">
      <h3>✨ Enrichissement (${enrichArts.length} article${enrichArts.length>1?'s':''})</h3>
      <table><thead><tr>
        <th style="width:70px"></th><th>Article</th><th style="text-align:center;width:140px">Catégorie</th><th style="text-align:center;width:100px">Disponibilité</th>
      </tr></thead>
      <tbody>${enrichRowsHTML}</tbody></table>
    </div>` : ''}
    ${p.conseils ? `<div class="section"><h3>💡 Mise en scène</h3><div class="conseils-box">${p.conseils}</div></div>` : ''}
    <div class="footer">Fiche générée le ${new Date().toLocaleDateString('fr-FR')} — Ludothèque Koalakids</div>
    <div style="text-align:center;font-size:9px;color:#999;margin-top:14px">Application créée par David Bucari</div></body></html>`;

  const blob = new Blob([html], { type:'text/html;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const win  = window.open(url, '_blank');
  if (!win) showNotif('⚠ Autorisez les popups pour générer la fiche');
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ─── SOUS-CATÉGORIES ─────────────────────────────────────────────────────
function renderSouscats() {
  const list = document.getElementById('souscats-list');
  if (!list) return;

  if (SOUSCATS.length === 0) {
    list.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:40px;color:var(--ink3)">
      <div style="font-size:36px;margin-bottom:8px">🏷</div>
      <div style="font-weight:600;margin-bottom:6px">Aucune sous-catégorie</div>
      <div style="font-size:13px">Cliquez sur "+ Créer" pour commencer</div>
    </div>`;
    return;
  }

  list.innerHTML = SOUSCATS.map(sc => {
    const nbPropositions = PROPOSITIONS.filter(p => p.souscat === sc.id || p.souscat === String(sc.id)).length;
    return `<div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:16px;display:flex;gap:14px;align-items:center">
      <div style="font-size:32px;flex-shrink:0">${sc.icon || '🏷'}</div>
      <div style="flex:1;min-width:0">
        <div style="font-weight:700;font-size:14px;margin-bottom:2px">${sc.nom}</div>
        ${sc.cat ? `<div style="font-size:11px;color:var(--accent);margin-bottom:4px">${sc.cat}</div>` : ''}
        ${sc.desc ? `<div style="font-size:12px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${sc.desc}</div>` : ''}
        <div style="font-size:11px;color:var(--ink3);margin-top:4px">${nbPropositions} proposition${nbPropositions>1?'s':''}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;flex-shrink:0">
        <button class="btn btn-secondary btn-sm" onclick="editSouscat(${sc.id})">✏️</button>
        <button class="btn btn-danger btn-sm" onclick="deleteSouscat(${sc.id})">🗑</button>
      </div>
    </div>`;
  }).join('');

  updateSouscatFilters();
  updateSouscatSelectors();
}
function updateSouscatFilters() {
  const container = document.getElementById('proposition-subcat-filters');
  if (!container) return;
  container.innerHTML = SOUSCATS.map(sc =>
    `<div class="filter-chip" onclick="filterPropositionSubcat(${sc.id}, this)">${sc.icon||'🏷'} ${sc.nom}</div>`
  ).join('');
}
function updateSouscatSelectors() {
  const sel = document.getElementById('p-souscat');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = '<option value="">— Aucune —</option>' +
    SOUSCATS.map(sc => `<option value="${sc.id}">${sc.icon||''} ${sc.nom}${sc.cat?' ('+sc.cat+')':''}</option>`).join('');
  if (current) sel.value = current;
}

function openModal_souscat() {
  editingSouscatId = null;
  document.getElementById('modalSouscatTitle').textContent = 'Créer une sous-catégorie';
  document.getElementById('btn-save-souscat').textContent = '💾 Enregistrer';
  ['sc-nom','sc-icon','sc-desc'].forEach(id => { const el=document.getElementById(id); if(el) el.value=''; });
  const catEl = document.getElementById('sc-cat'); if (catEl) catEl.value = '';
  document.getElementById('modal-souscat').classList.add('open');
  if (window.innerWidth > 768) document.body.style.overflow = 'hidden';
}
function saveSouscat() {
  const nom = document.getElementById('sc-nom').value.trim();
  if (!nom) { showNotif('⚠ Nom obligatoire'); return; }
  const data = {
    nom,
    cat:  document.getElementById('sc-cat').value,
    icon: document.getElementById('sc-icon').value.trim(),
    desc: document.getElementById('sc-desc').value.trim(),
  };
  if (editingSouscatId) {
    const idx = SOUSCATS.findIndex(s => s.id === editingSouscatId);
    if (idx >= 0) { SOUSCATS[idx] = { ...SOUSCATS[idx], ...data }; saveSouscatDB(SOUSCATS[idx], false); }
    showNotif('✅ Sous-catégorie mise à jour');
  } else {
    const sc = { id: Date.now(), ...data };
    SOUSCATS.push(sc);
    saveSouscatDB(sc, true);
    showNotif('✅ Sous-catégorie créée');
  }
  saveData();
  closeModal('modal-souscat');
  renderSouscats();
}
function editSouscat(id) {
  const sc = SOUSCATS.find(x => x.id === id); if (!sc) return;
  editingSouscatId = id;
  document.getElementById('modalSouscatTitle').textContent = 'Modifier la sous-catégorie';
  document.getElementById('btn-save-souscat').textContent = '💾 Mettre à jour';
  document.getElementById('sc-nom').value  = sc.nom;
  document.getElementById('sc-cat').value  = sc.cat || '';
  document.getElementById('sc-icon').value = sc.icon || '';
  document.getElementById('sc-desc').value = sc.desc || '';
  document.getElementById('modal-souscat').classList.add('open');
  if (window.innerWidth > 768) document.body.style.overflow = 'hidden';
}
function deleteSouscat(id) {
  const sc = SOUSCATS.find(x => x.id === id); if (!sc) return;
  const nb = PROPOSITIONS.filter(p => p.souscat === id || p.souscat === String(id)).length;
  const msg = nb > 0
    ? `Supprimer "${sc.nom}" ?\n\n⚠ ${nb} proposition(s) utilisent cette sous-catégorie.`
    : `Supprimer "${sc.nom}" ?`;
  if (!confirm(msg)) return;
  SOUSCATS = SOUSCATS.filter(x => x.id !== id);
  deleteSouscatDB(id);
  saveData();
  renderSouscats();
  showNotif('🗑 Sous-catégorie supprimée');
}

// ─── AUTHENTIFICATION (comptes stock pédagogique, réutilisés) ────────────
const SK_ROLES_OK = ['direction', 'referent', 'employe'];
// Rempli par loadCreches() une fois connecté — id (uuid) -> nom de la crèche.
let SK_CRECHE_NAMES = {};

// creches.name porte la raison sociale complète ("Koalakids Toulon Brunet") ;
// les articles/propositions déjà en base référencent le libellé court
// ("Brunet"). Tant que la table n'a pas de colonne dédiée à ce libellé, on le
// dérive en retirant les préfixes d'enseigne/ville — ce qui reproduit
// exactement les libellés historiques Koala Kids. Une organisation dont les
// noms ne suivent pas ce schéma affichera son nom complet, ce qui reste correct.
function shortCrecheName(nom) {
  return String(nom || '').replace(/^Koalakids\s+/i, '').replace(/^Toulon\s+/i, '').trim() || nom;
}

/** Charge les crèches de l'organisation connectée (RLS: creches_select filtre
 *  déjà par org_id = kk_mon_org()) et reconstruit CRECHES, CRECHE_COLORS,
 *  SK_CRECHE_NAMES ainsi que les <select> de crèche en dur dans le HTML. */
async function loadCreches() {
  try {
    const rows = await sbGet('creches', 'select=id,name');
    if (!Array.isArray(rows) || !rows.length) return;
    const noms = rows.map(r => shortCrecheName(r.name));
    CRECHES = noms;
    CRECHE_COLORS = {};
    SK_CRECHE_NAMES = {};
    rows.forEach((r, i) => {
      const nom = shortCrecheName(r.name);
      CRECHE_COLORS[nom] = CRECHE_PALETTE[i % CRECHE_PALETTE.length];
      SK_CRECHE_NAMES[r.id] = nom;
    });
    const optionsHtml = noms.map(n => `<option>${n}</option>`).join('');
    const filterSel = document.getElementById('creche-filter');
    if (filterSel) filterSel.innerHTML = '<option value="all">Toutes les crèches</option>' + optionsHtml;
    const pCrecheSel = document.getElementById('p-creche');
    if (pCrecheSel) pCrecheSel.innerHTML = optionsHtml;
  } catch (e) {
    console.warn('[Ludo] loadCreches — repli sur la liste par défaut :', e);
  }
}
let SK_LOCKED_CRECHE = null;
let SK_WRITE_CRECHE = null;
function skCanWrite(crecheNom) {
  if (!SK_WRITE_CRECHE) return true;
  if (crecheNom === SK_WRITE_CRECHE) return true;
  showNotif('⚠ Modification reservee a ' + SK_WRITE_CRECHE);
  return false;
}
let SK_USER = null, SK_PROFILE = null, SK_REFRESH = null, SK_REFRESH_TIMER = null;

function skTogglePwd() {
  const i = document.getElementById('sk-login-pwd');
  i.type = (i.type === 'password') ? 'text' : 'password';
}
function skLoginError(msg) {
  const e = document.getElementById('sk-login-err');
  e.textContent = msg; e.style.display = 'block';
  const b = document.getElementById('sk-login-btn');
  b.disabled = false; b.textContent = 'Se connecter';
}

async function skDoLogin() {
  const email = document.getElementById('sk-login-email').value.trim();
  const pwd = document.getElementById('sk-login-pwd').value;
  const btn = document.getElementById('sk-login-btn');
  document.getElementById('sk-login-err').style.display = 'none';
  if (!email || !pwd) { skLoginError('Email et mot de passe requis.'); return; }
  btn.disabled = true; btn.textContent = 'Connexion...';

  let session;
  try {
    const r = await fetch(`${SUPA_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': SUPA_KEY },
      body: JSON.stringify({ email, password: pwd }),
    });
    session = await r.json();
    if (!r.ok || !session.access_token) {
      const m = (session && (session.error_description || session.msg || session.message)) || '';
      skLoginError(m.toLowerCase().includes('confirm')
        ? 'Compte non confirme — contactez la direction.'
        : 'Identifiants incorrects.');
      return;
    }
  } catch (e) {
    skLoginError('Erreur reseau. Reessayez.');
    return;
  }

  try {
    const uid = session.user && session.user.id;
    const pr = await fetch(
      `${SUPA_URL}/rest/v1/referents?user_id=eq.${uid}&select=id,name,role,creche_id`,
      { headers: { 'apikey': SUPA_KEY, 'Authorization': 'Bearer ' + session.access_token } }
    );
    const rows = await pr.json();
    SK_PROFILE = Array.isArray(rows) && rows.length ? rows[0] : null;
    if (!SK_PROFILE || SK_ROLES_OK.indexOf(SK_PROFILE.role) === -1) {
      skLoginError('Acces non autorise pour ce compte.');
      return;
    }
  } catch (e) {
    skLoginError('Profil introuvable. Contactez la direction.');
    return;
  }

  SK_TOKEN = session.access_token;
  SK_REFRESH = session.refresh_token || null;
  SK_USER = session.user;
  skScheduleRefresh(session.expires_in);

  const ov = document.getElementById('sk-login-overlay');
  if (ov) ov.remove();
  document.body.classList.remove('sk-locked');

  const nameEl = document.getElementById('sk-user-name');
  if (nameEl) nameEl.textContent = (SK_PROFILE && SK_PROFILE.name) || (SK_USER && SK_USER.email) || '';

  await loadCreches();
  skApplyCrecheLock();
  skRestrictCrecheSelects();
  skBootApp();
}

function skApplyCrecheLock() {
  if (!SK_PROFILE) return;
  if (SK_PROFILE.role === 'referent') {
    const n = SK_CRECHE_NAMES[SK_PROFILE.creche_id];
    if (n) SK_WRITE_CRECHE = n;
    else console.warn('[Auth] creche_id inconnu pour la referente :', SK_PROFILE.creche_id);
    return;
  }
  if (SK_PROFILE.role !== 'employe') return;
  const nom = SK_CRECHE_NAMES[SK_PROFILE.creche_id];
  if (!nom) { console.warn('[Auth] creche_id inconnu, verrouillage ignore :', SK_PROFILE.creche_id); return; }
  SK_LOCKED_CRECHE = nom;
  SK_WRITE_CRECHE = nom;
  currentCreche = nom;
  const sel = document.getElementById('creche-filter');
  if (sel) {
    Array.from(sel.options).forEach(o => { if (o.value === 'all' || (o.textContent.trim() !== nom)) o.remove(); });
    sel.value = nom;
    sel.disabled = true;
  }
  const nameEl = document.getElementById('sk-user-name');
  if (nameEl) nameEl.textContent += ' — ' + nom;
}

function skRestrictCrecheSelects() {
  if (!SK_WRITE_CRECHE) return;
  const sel = document.getElementById('p-creche');
  if (!sel) return;
  Array.from(sel.options).forEach(o => { if (o.textContent.trim() !== SK_WRITE_CRECHE) o.remove(); });
  sel.value = SK_WRITE_CRECHE;
}

function skScheduleRefresh(expiresIn) {
  const delay = Math.max(30, (Number(expiresIn) || 3600) - 60) * 1000;
  if (SK_REFRESH_TIMER) clearTimeout(SK_REFRESH_TIMER);
  SK_REFRESH_TIMER = setTimeout(skRefreshToken, delay);
}
async function skRefreshToken() {
  if (!SK_REFRESH) return;
  try {
    const r = await fetch(`${SUPA_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': SUPA_KEY },
      body: JSON.stringify({ refresh_token: SK_REFRESH }),
    });
    const d = await r.json();
    if (!r.ok || !d.access_token) throw new Error('refresh refuse');
    SK_TOKEN = d.access_token;
    SK_REFRESH = d.refresh_token || SK_REFRESH;
    skScheduleRefresh(d.expires_in);
  } catch (e) {
    console.warn('[Auth] Rafraichissement impossible', e);
    setIndicator('Session expiree — rechargez la page', 'var(--red)');
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && SK_TOKEN) skRefreshToken();
});
async function skLogout() {
  if (!confirm('Se deconnecter ?')) return;
  try {
    await fetch(`${SUPA_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: { 'apikey': SUPA_KEY, 'Authorization': 'Bearer ' + SK_TOKEN },
    });
  } catch (e) {}
  SK_TOKEN = null; SK_REFRESH = null; SK_USER = null; SK_PROFILE = null;
  if (SK_REFRESH_TIMER) clearTimeout(SK_REFRESH_TIMER);
  window.location.reload();
}

// ─── INIT ─────────────────────────────────────────────────────────────────
function skBootApp() {
  try { init(); }
  catch(e) { console.error('[Init error]', e.message, e.stack); setIndicator('⚠️ Erreur : ' + e.message, 'var(--red)'); }
}
function init() {
  loadLocalData();
  renderPropositions();
  renderSouscats();
  const coldStartTimer = setTimeout(() => setIndicator('⏳ Démarrage du serveur… (peut prendre jusqu\'à 30s)', 'var(--amber)'), 5000);
  loadData().then(() => {
    clearTimeout(coldStartTimer);
    renderPropositions();
    renderSouscats();
  }).catch(e => {
    clearTimeout(coldStartTimer);
    console.error('[Ludo] loadData error:', e);
  });
}
