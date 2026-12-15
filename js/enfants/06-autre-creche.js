/* ===================== ENFANT ACCUEILLI DANS DEUX CRÈCHES =====================
   Une fiche par crèche (présences, contrat, repas et pointage se comptent par
   crèche). Le bouton « Créer la fiche dans une autre crèche » de l'onglet
   Identité appelle la RPC kk_enfant_creer_dans_creche (sql/enfants_fiche_autre_creche.sql,
   à appliquer à la main) : identité, allergies, régime, taille de couche et parents
   sont copiés ; contrat, horaires, PAI, vaccins et documents restent à saisir dans
   l'autre crèche. Les deux fiches sont liées (enfants.fiche_liee_id) : bandeau
   « Aussi accueilli·e à … » des deux côtés. Cases facultatives : pièces du
   dossier, carnet de vaccinations (doses + photocopies), dossier de familiarisation
   (documents signés / reçus), photo — copiées par
   l'edge function copier-dossier-enfant (jamais le PAI ni le droit à l'image).
   Le bandeau propose aussi de recopier plus tard. Préfixe enfAc. */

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

/* Cases « que copier ? » (fenêtre de création et fenêtre de copie du bandeau). */
function enfAcCasesHtml(){
  const c = (id,lib,aide)=>'<label style="display:flex;gap:8px;align-items:flex-start;margin-bottom:8px;font-size:13px;cursor:pointer">'
    + '<input type="checkbox" id="'+id+'" checked style="margin-top:3px"><span><b>'+lib+'</b><br><span style="color:var(--muted);font-size:12px">'+aide+'</span></span></label>';
  return '<div style="font-weight:700;font-size:12.5px;margin-bottom:6px">Recopier aussi dans la nouvelle fiche</div>'
    + c('enf-ac-c-pieces','Pièces du dossier','livret de famille, justificatif de domicile, assurance… (pas le droit à l’image, à signer dans chaque crèche)')
    + c('enf-ac-c-vaccins','Carnet de vaccinations','doses enregistrées et photocopies du carnet')
    + c('enf-ac-c-dossier','Dossier de familiarisation','documents signés par les parents et documents notés « reçus » (copie de référence : la preuve de signature reste celle de l’original). Le lien d’envoi aux parents est à renvoyer depuis la nouvelle fiche.')
    + c('enf-ac-c-photo','Photo de l’enfant','')
    + '<div style="font-size:12px;color:var(--muted);margin:2px 0 14px"><i class="ti ti-info-circle"></i> Le PAI n’est jamais copié (à saisir dans le registre de soins de chaque crèche). '
    + 'Ce sont des copies : une mise à jour d’un côté n’est pas reportée de l’autre.</div>';
}
function enfAcLireCases(){
  const v = id => !!(document.getElementById(id)||{}).checked;
  return {pieces:v('enf-ac-c-pieces'), vaccins:v('enf-ac-c-vaccins'), dossier:v('enf-ac-c-dossier'), photo:v('enf-ac-c-photo')};
}

/* Appelle l'edge function ; renvoie une phrase de bilan (ou lève une erreur). */
async function enfAcCopier(source, cible, opts){
  if(!opts.pieces && !opts.vaccins && !opts.photo && !opts.dossier) return '';
  const{data,error}=await sb.functions.invoke('copier-dossier-enfant',{body:{source:source,cible:cible,pieces:opts.pieces,vaccins:opts.vaccins,photo:opts.photo,dossier:opts.dossier}});
  if(error) throw error;
  if(!data || data.error) throw new Error((data&&(data.detail||data.error))||'copie impossible');
  const n = o => (o&&o.copiees)||0, ko = o => (o&&o.echecs)||0;
  const bits=[];
  if(opts.pieces) bits.push(n(data.pieces)+' pièce(s)');
  if(opts.vaccins) bits.push(n(data.carnet)+' photocopie(s) du carnet et '+n(data.doses)+' dose(s)');
  if(opts.dossier) bits.push(n(data.reponses)+' document(s) du dossier de familiarisation');
  if(opts.photo) bits.push(n(data.photo)?'la photo':'pas de photo à copier');
  const echecs = ko(data.pieces)+ko(data.carnet)+ko(data.doses)+ko(data.photo)+ko(data.reponses);
  return 'Copié : '+bits.join(', ')+'.'
    + (echecs?' ⚠ '+echecs+' élément(s) n’ont pas pu être copiés : relancez « Copier le dossier » depuis le bandeau.':'')
    + (data.plafond_atteint?' Limite de fichiers atteinte : relancez pour copier la suite.':'');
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
      + ' — une fiche par crèche, chacune avec son contrat et ses horaires. Rien n’est partagé automatiquement : documents et vaccins se recopient avec « Copier le dossier ».'
      + '<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">'
      + (ouvrable?'<button class="btn-sm" onclick="enfOpenFiche(\''+info.id+'\')"><i class="ti ti-arrow-right"></i> Ouvrir la fiche de '+escHtml(nom)+'</button>':'')
      + (info&&!info.archive?'<button class="btn-sm" onclick="enfAcOuvrirCopie(\''+e.id+'\',\''+info.id+'\')"><i class="ti ti-copy"></i> Copier le dossier vers '+escHtml(nom||'l’autre fiche')+'</button>':'')
      + '</div></div>';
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
    + 'Reste à saisir dans la nouvelle fiche : <b>le contrat et les horaires</b> (ses jours dans cette crèche) et le PAI. '
    + 'Le code image de pointage est propre à chaque crèche.</div>'
    + '<label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px">Crèche d’accueil</label>'
    + '<select id="enf-ac-creche" style="width:100%;padding:9px 10px;border:1.5px solid var(--border);border-radius:8px;font-size:14px;margin-bottom:14px">'
    + '<option value="">— Choisir —</option>'
    + autres.map(c=>'<option value="'+escHtml(String(c.id))+'">'+escHtml(c.name||c.nom||'')+'</option>').join('')
    + '</select>'
    + enfAcCasesHtml()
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
    const opts = enfAcLireCases();
    const{data,error}=await sb.rpc('kk_enfant_creer_dans_creche',{p_enfant:id,p_creche:cible});
    if(error) throw error;
    enfAcFermer();
    let copie = '', copieKo = '';
    try{ copie = await enfAcCopier(id, data, opts); }
    catch(errC){ console.error('[enfAc] copie', errC); copieKo = String((errC&&errC.message)||errC); }
    // Relit les deux fiches : la nouvelle n'est lisible que par la direction (RLS), sans effet pour un·e référent·e.
    await enfRelire(id);
    if(data) await enfRelire(data);
    if(String(enfFicheId)===String(id)){
      const e = cacheEnfants.find(x=>String(x.id)===String(id));
      if(e) enfRenderIdentite();
    }
    if(typeof enfRender==='function') enfRender();
    if(typeof renderPresence==='function') renderPresence();
    showBanner('Fiche créée à '+enfAcCrecheNom(cible)+' ✅ — saisissez maintenant son contrat et ses horaires. '+copie
      + (copieKo?' ⚠ La copie du dossier a échoué ('+escHtml(copieKo)+') : relancez-la avec « Copier le dossier » sur le bandeau.':''),
      copieKo?'error':'success');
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

/* Copie du dossier vers la fiche déjà liée (bandeau). */
function enfAcOuvrirCopie(source, cible){
  enfAcFermer();
  const nom = enfAcCrecheNom((cacheEnfants.find(x=>String(x.id)===String(cible))||{}).creche_id)||'l’autre crèche';
  const ov = document.createElement('div');
  ov.className = 'overlay open';
  ov.id = 'enf-ac-overlay';
  ov.innerHTML =
    '<div class="modal" style="max-width:480px;width:100%">'
    + '<h3 style="margin:0 0 8px">Copier le dossier vers l’autre fiche</h3>'
    + '<div style="font-size:13px;color:#555;line-height:1.6;margin-bottom:12px">Ce qui est déjà présent dans l’autre fiche n’est pas recopié : vous pouvez relancer sans risque.</div>'
    + enfAcCasesHtml()
    + '<div style="display:flex;gap:8px;justify-content:flex-end">'
    + '<button class="btn-sm" onclick="enfAcFermer()">Annuler</button>'
    + '<button class="btn-primary" id="enf-ac-go" onclick="enfAcLancerCopie(\''+source+'\',\''+cible+'\')"><i class="ti ti-copy"></i> Copier</button>'
    + '</div></div>';
  document.body.appendChild(ov);
}
window.enfAcOuvrirCopie = enfAcOuvrirCopie;

async function enfAcLancerCopie(source, cible){
  const opts = enfAcLireCases();
  if(!opts.pieces && !opts.vaccins && !opts.photo && !opts.dossier){ showBanner('Cochez au moins une case.','error'); return; }
  const btn = document.getElementById('enf-ac-go');
  if(btn){ btn.disabled = true; btn.textContent = 'Copie en cours…'; }
  try{
    const msg = await enfAcCopier(source, cible, opts);
    enfAcFermer();
    showBanner(msg||'Rien à copier.');
  }catch(err){
    console.error('[enfAcLancerCopie]', err);
    const m = String((err&&err.message)||err);
    showBanner('Copie impossible : '+(/fiches_non_liees/.test(m)?'ces deux fiches ne sont pas liées.':/creche_non_autorisee/.test(m)?'droits insuffisants sur cette fiche.':escHtml(m)),'error');
    if(btn){ btn.disabled = false; btn.innerHTML = '<i class="ti ti-copy"></i> Copier'; }
  }
}
window.enfAcLancerCopie = enfAcLancerCopie;
