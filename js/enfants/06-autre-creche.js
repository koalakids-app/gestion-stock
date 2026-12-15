/* ===================== ENFANT ACCUEILLI DANS DEUX CRÈCHES =====================
   Une fiche par crèche (présences, contrat, repas et pointage se comptent par
   crèche). Le bouton « Créer la fiche dans une autre crèche » de l'onglet
   Identité appelle la RPC kk_enfant_creer_dans_creche (sql/enfants_fiche_autre_creche.sql,
   à appliquer à la main) : identité, allergies, régime, taille de couche et parents
   sont copiés ; contrat, horaires, PAI, vaccins et documents restent à saisir dans
   l'autre crèche. Les deux fiches sont liées (enfants.fiche_liee_id) : bandeau
   « Aussi accueilli·e à … » des deux côtés. Préfixe enfAc. */

const ENFAC_ERREURS = {
  acces_refuse: 'Droits insuffisants : seule la direction ou le/la référent·e de la crèche de cette fiche peut le faire.',
  meme_creche: 'Choisissez une autre crèche que celle de la fiche.',
  creche_autre_organisation: 'Cette crèche n’appartient pas à votre organisation.',
  deja_liee: 'Cette fiche est déjà liée à une fiche d’une autre crèche.',
  archive: 'Ce dossier est archivé : réactivez-le avant de créer une fiche dans une autre crèche.',
  doublon: 'Une fiche au même nom et à la même date de naissance existe déjà dans cette crèche. Il suffit alors de la compléter (le lien entre les deux fiches n’est posé que par ce bouton).',
  enfant_introuvable: 'Fiche introuvable.'
};

function enfAcCrecheNom(id){
  const c = cacheCreches.find(x=>String(x.id)===String(id));
  return c ? (c.name||c.nom||'') : '';
}

/* Appelée par enfRenderIdentite après le dessin de l'onglet. */
async function enfAcCharger(e){
  const zone = document.getElementById('enf-ac-zone');
  if(!zone || !e) return;
  zone.innerHTML = '';
  if(e.fiche_liee_id){
    let info = null;
    try{
      const{data,error}=await sb.rpc('kk_fiche_liee_info',{p_enfant:e.id});
      if(!error && data && data.length) info = data[0];
    }catch(err){ console.warn('[enfAc] info', err); }
    if(String(enfFicheId)!==String(e.id)) return;   // une autre fiche s'est ouverte entre-temps
    const nom = info ? enfAcCrecheNom(info.creche_id) : '';
    const ouvrable = info && cacheEnfants.some(x=>String(x.id)===String(info.id));
    zone.innerHTML =
      '<div style="background:var(--koala-light);border-left:4px solid var(--koala);border-radius:0 8px 8px 0;padding:10px 14px;margin-top:10px;font-size:12.5px;color:var(--koala-dark,var(--koala))">'
      + '<i class="ti ti-link"></i> Aussi accueilli·e à <b>'+escHtml(nom||'une autre crèche')+'</b>'
      + (info&&info.archive?' (dossier archivé)':'')
      + ' — une fiche par crèche, chacune avec son contrat et ses horaires. Les pièces de santé et les documents ne sont pas partagés.'
      + (ouvrable?'<div style="margin-top:8px"><button class="btn-sm" onclick="enfOpenFiche(\''+info.id+'\')"><i class="ti ti-arrow-right"></i> Ouvrir la fiche de '+escHtml(nom)+'</button></div>':'')
      + '</div>';
    return;
  }
  if(enfIsArchived(e) || cacheCreches.length<2) return;
  zone.innerHTML =
    '<div style="margin-top:10px"><button class="btn-sm" onclick="enfAcOuvrir(\''+e.id+'\')">'
    + '<i class="ti ti-building-community"></i> Créer la fiche dans une autre crèche</button></div>';
}
window.enfAcCharger = enfAcCharger;

function enfAcOuvrir(id){
  const e = cacheEnfants.find(x=>String(x.id)===String(id));
  if(!e) return;
  const autres = cacheCreches.filter(c=>String(c.id)!==String(e.creche_id));
  if(!autres.length){ showBanner('Aucune autre crèche disponible.','error'); return; }
  enfAcFermer();
  const nom = ((e.prenom||'')+' '+(e.nom||'')).trim();
  const ov = document.createElement('div');
  ov.className = 'overlay open';
  ov.id = 'enf-ac-overlay';
  ov.innerHTML =
    '<div class="modal" style="max-width:480px;width:100%">'
    + '<h3 style="margin:0 0 8px">Fiche dans une autre crèche</h3>'
    + '<div style="font-size:13px;color:#555;line-height:1.6;margin-bottom:12px">'
    + 'Pour <b>'+escHtml(nom)+'</b>, accueilli·e aussi dans une autre crèche : une <b>deuxième fiche</b> est créée là-bas '
    + 'avec l’identité, les allergies, le régime, la taille de couche et les parents. Elle est liée à celle-ci.<br>'
    + 'Restent à saisir dans la nouvelle fiche : <b>le contrat et les horaires</b> (ses jours dans cette crèche), le PAI, '
    + 'les vaccins et les documents. Le code image de pointage est propre à chaque crèche.</div>'
    + '<label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px">Crèche d’accueil</label>'
    + '<select id="enf-ac-creche" style="width:100%;padding:9px 10px;border:1.5px solid var(--border);border-radius:8px;font-size:14px;margin-bottom:14px">'
    + '<option value="">— Choisir —</option>'
    + autres.map(c=>'<option value="'+escHtml(String(c.id))+'">'+escHtml(c.name||c.nom||'')+'</option>').join('')
    + '</select>'
    + '<div style="display:flex;gap:8px;justify-content:flex-end">'
    + '<button class="btn-sm" onclick="enfAcFermer()">Annuler</button>'
    + '<button class="btn-primary" id="enf-ac-go" onclick="enfAcCreer(\''+e.id+'\')"><i class="ti ti-check"></i> Créer la fiche</button>'
    + '</div></div>';
  document.body.appendChild(ov);
}
window.enfAcOuvrir = enfAcOuvrir;

function enfAcFermer(){
  const ov = document.getElementById('enf-ac-overlay');
  if(ov) ov.remove();
}
window.enfAcFermer = enfAcFermer;

async function enfAcCreer(id){
  const cible = (document.getElementById('enf-ac-creche')||{}).value || '';
  if(!cible){ showBanner('Choisissez la crèche d’accueil.','error'); return; }
  const btn = document.getElementById('enf-ac-go');
  if(btn){ btn.disabled = true; btn.textContent = 'Création…'; }
  try{
    const{data,error}=await sb.rpc('kk_enfant_creer_dans_creche',{p_enfant:id,p_creche:cible});
    if(error) throw error;
    enfAcFermer();
    // Relit les deux fiches : la nouvelle n'est lisible que par la direction (RLS), sans effet pour un·e référent·e.
    await enfRelire(id);
    if(data) await enfRelire(data);
    if(String(enfFicheId)===String(id)){
      const e = cacheEnfants.find(x=>String(x.id)===String(id));
      if(e) enfRenderIdentite();
    }
    if(typeof enfRender==='function') enfRender();
    if(typeof renderPresence==='function') renderPresence();
    showBanner('Fiche créée à '+enfAcCrecheNom(cible)+' ✅ — saisissez maintenant son contrat et ses horaires.');
  }catch(err){
    console.error('[enfAcCreer]', err);
    const msg = String(err&&err.message||'');
    const code = Object.keys(ENFAC_ERREURS).find(k=>msg.includes(k));
    let texte;
    if(code) texte = ENFAC_ERREURS[code];
    else if(err&&(err.code==='42883'||err.code==='PGRST202')) texte = 'Fonction absente — appliquez sql/enfants_fiche_autre_creche.sql (3 parties, une à la fois).';
    else texte = msg||'erreur inconnue';
    showBanner('Création impossible : '+texte,'error');
    if(btn){ btn.disabled = false; btn.innerHTML = '<i class="ti ti-check"></i> Créer la fiche'; }
  }
}
window.enfAcCreer = enfAcCreer;
