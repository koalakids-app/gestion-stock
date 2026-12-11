/* ===========================================================================
   ESPACE-FAMILLE.HTML — espace d'une famille (code d'accès personnel)
   ---------------------------------------------------------------------------
   Aucune session Supabase : la famille n'a pas de compte. Elle saisit le code à
   8 caractères reçu de la crèche (ou ouvre le lien qui le contient). Tout passe par
   l'edge function `espace-famille` (service_role) : informations de la crèche,
   dépôt de documents, accès au suivi de l'enfant. Voir sql/espace_famille.sql.
   =========================================================================== */

const SUPABASE_URL = "https://juyrceadazrovlitxceb.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp1eXJjZWFkYXpyb3ZsaXR4Y2ViIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4MjcyMDIsImV4cCI6MjA5NTQwMzIwMn0.yTEoRjhJFm3qj5oY2tLIcCXOWHHbU3rxWoIn47QKmug";
const FN_URL = SUPABASE_URL + '/functions/v1/espace-famille';
const FN_RENVOI = SUPABASE_URL + '/functions/v1/renvoyer-lien-famille';

/* Code mémorisé sur l'appareil (accord explicite de la famille : case à cocher ou bouton « Garder l'accès »).
   Le code n'est jamais stocké sans ce choix ; il est effacé si l'accès est révoqué ou si la famille l'oublie.
   Il sert à rouvrir une session courte (SessionLien) quand la page est ouverte sans ?t=. */
const CLE_CODE='kk_famille_code';
const lireCode=()=>{try{return localStorage.getItem(CLE_CODE)||'';}catch(e){return '';}};
const garderCode=c=>{try{localStorage.setItem(CLE_CODE,c);}catch(e){}};
const oublierCode=()=>{try{localStorage.removeItem(CLE_CODE);}catch(e){}};
const CODE_LIEN=(new URLSearchParams(location.search).get('t')||'').trim();
const CODE_MEMO=lireCode();
const CODE=CODE_LIEN||CODE_MEMO;
if(!CODE_LIEN&&CODE_MEMO){
  /* ouverture sans lien (icône de l'écran d'accueil, favori) : on rouvre avec le code mémorisé */
  try{history.replaceState(null,'',location.pathname+'?t='+encodeURIComponent(CODE_MEMO));}catch(e){}
}
if(CODE_LIEN&&CODE_MEMO&&CODE_LIEN!==CODE_MEMO)garderCode(CODE_LIEN);   // nouveau code reçu : on met à jour le code gardé
const TOKEN = SessionLien.init({url:FN_URL,anonKey:SUPABASE_ANON_KEY});
const wrap = document.getElementById('wrap');
const esc = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const appel = (a,p) => SessionLien.appel(a,p);
const fmtDate = d => new Date(d).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'});

const TYPES_EXT={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',heic:'image/heic',heif:'image/heif',pdf:'application/pdf'};
const MAX_BYTES=8*1024*1024;
let DONNEES=null;

/* Règlement « produits d'hygiène et médicaments » : même texte que le modèle de Documents
   (reglement_medicaments, js/pages/documents/03-part.js) et que le dossier de familiarisation
   (js/pages/famille.js). Garder les trois en phase si le règlement change. */
const RM_TABLE=[
 ['Savon liquide','Sirop antibiotique'],
 ['Crème pour le change','Collyre'],
 ['Liniment oléo-calcaire','Médicaments pour les reflux (gaviscon…)'],
 ['Huile d’amande douce','Médicaments pour le transit (smecta, débridat, tiorfan…)'],
 ['Les produits anti-moustiques : lotions, crèmes, sprays et bracelets… Si besoin, les parents en mettent à leur enfant AVANT de le déposer à la crèche, ou dans un contexte médical particulier, avec l’accord de l’équipe.','Les boîtes de lait'],
 ['Les crèmes solaires : les parents apportent la crème solaire pour leur(s) enfant(s) ET signent l’autorisation','Gouttes et pipettes pour les poussées dentaires…']
];
const TYPE_FERM={vacances:'Vacances',ferie:'Jour férié',pedagogique:'Journée pédagogique'};
function dateCourte(d){return new Date(d+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'short',day:'numeric',month:'long',year:'numeric'});}
function periodeFermeture(f){return f.fin&&f.fin!==f.debut?'du '+dateCourte(f.debut)+' au '+dateCourte(f.fin):dateCourte(f.debut);}

/* Pictogrammes du code de pointage (mêmes images que la tablette et l'e-mail « code image »). */
const PICTOS_URL='https://juyrceadazrovlitxceb.supabase.co/storage/v1/object/public/assets/pictos-kiosque/';
const PICTOS_NOM={ours:'Ours',arc_en_ciel:'Arc-en-ciel',zebre:'Zèbre',hochet:'Hochet',baleine:'Baleine',cubes_alphabet:'Cubes alphabet',camionnette_rouge:'Camionnette rouge',pingouin:'Pingouin'};

function etat(titre,msg,icone){
  wrap.innerHTML='<div class="state"><i class="ti ti-'+(icone||'alert-circle')+'"></i><h2>'+esc(titre)+'</h2><p>'+esc(msg)+'</p></div>';
}

/* Pas de code dans l'adresse : saisie du code reçu. Recharger la page avec ?t=… ouvre la session. */
function formulaireCode(message){
  wrap.innerHTML='<div class="card"><h2><i class="ti ti-key"></i> Votre code d\'accès</h2>'
    +'<p class="vide" style="margin-top:0">Saisissez le code à 8 caractères que la crèche vous a remis.</p>'
    +'<input type="text" id="code" class="code" maxlength="12" autocomplete="off" autocapitalize="characters" placeholder="ABCD2345"/>'
    +(message?'<div class="err">'+esc(message)+'</div>':'')
    +'<label class="souvenir"><input type="checkbox" id="souvenir" checked/> <span>Garder mon accès sur cet appareil (à ne pas cocher sur un appareil partagé)</span></label>'
    +'<div style="margin-top:14px"><button class="btn" id="btnCode"><i class="ti ti-login"></i> Entrer</button></div></div>'
    +'<div class="card" id="carteRenvoi"><h2><i class="ti ti-mail"></i> Code ou lien perdu ?</h2>'
    +'<p class="vide" style="margin-top:0">Saisissez l\'adresse e-mail que vous avez donnée à la crèche : nous vous renvoyons votre lien.</p>'
    +'<input type="email" id="mailRenvoi" autocomplete="email" inputmode="email" placeholder="prenom.nom@exemple.fr" style="font:inherit;width:100%;border:1px solid var(--line);border-radius:10px;padding:11px 13px"/>'
    +'<div id="retourRenvoi" class="vide" role="status" style="margin-top:8px"></div>'
    +'<div style="margin-top:10px"><button class="btn btn-g" id="btnRenvoi"><i class="ti ti-send"></i> Recevoir mon lien par e-mail</button></div></div>';
  const champ=document.getElementById('code');
  const aller=()=>{
    const c=champ.value.trim();
    if(c.length<6){champ.focus();return;}
    if(document.getElementById('souvenir').checked)garderCode(c);else oublierCode();
    location.href=location.pathname+'?t='+encodeURIComponent(c);
  };
  document.getElementById('btnCode').addEventListener('click',aller);
  champ.addEventListener('keydown',e=>{if(e.key==='Enter')aller();});
  champ.focus();
  document.getElementById('btnRenvoi').addEventListener('click',renvoyerLien);
}

/* Renvoi du lien par e-mail : la réponse est toujours neutre (adresse connue ou non). */
async function renvoyerLien(){
  const champ=document.getElementById('mailRenvoi'),ret=document.getElementById('retourRenvoi'),btn=document.getElementById('btnRenvoi');
  const mail=champ.value.trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)){ret.textContent='Saisissez une adresse e-mail valide.';champ.focus();return;}
  btn.disabled=true;ret.textContent='Envoi…';
  try{
    const r=await fetch(FN_RENVOI,{method:'POST',headers:{'Content-Type':'application/json','apikey':SUPABASE_ANON_KEY,'Authorization':'Bearer '+SUPABASE_ANON_KEY},body:JSON.stringify({email:mail})});
    if(r.status===429)ret.textContent='Trop de demandes. Réessayez dans une heure.';
    else if(!r.ok)ret.textContent='Envoi impossible. Vérifiez l\'adresse et réessayez.';
    else{ret.textContent='Si cette adresse est connue de la crèche, un e-mail avec votre lien vient de vous être envoyé. Pensez à regarder vos courriers indésirables.';return;}
  }catch(e){ret.textContent='Envoi impossible. Vérifiez votre connexion et réessayez.';}
  btn.disabled=false;
}

function messageErreur(e){
  const m=(e&&e.message||'').toLowerCase();
  if(m.includes('trop_d_essais')||m.includes('429'))return 'Trop d\'essais. Patientez un quart d\'heure puis réessayez.';
  if(m.includes('format'))return 'Format non accepté : envoyez une photo (JPG, PNG) ou un PDF.';
  if(m.includes('trop_volumineux'))return 'Fichier trop volumineux (8 Mo max). Reprenez la photo.';
  if(m.includes('libelle'))return 'Indiquez de quel document il s\'agit.';
  if(m.includes('session'))return 'Session terminée : saisissez de nouveau votre code.';
  return 'Envoi impossible. Vérifiez votre connexion et réessayez.';
}

async function boot(){
  if(!TOKEN)return formulaireCode('');
  try{
    DONNEES=await appel('get');
    document.getElementById('sousTitre').textContent=
      (DONNEES.enfant.prenom?DONNEES.enfant.prenom+' · ':'')+(DONNEES.creche_nom||'Koala Kids');
    PUSH_ETAT=await pushEtat();
    rendre();
  }catch(e){
    const m=(e.message||'').toLowerCase();
    if(m.includes('revoque')||m.includes('introuvable'))oublierCode();   // code mémorisé devenu inutile
    if(m.includes('revoque'))etat('Accès désactivé','Cet accès n\'est plus valable. Contactez la crèche pour en obtenir un nouveau.','link-off');
    else if(m.includes('introuvable'))formulaireCode('Ce code ne correspond à aucun accès. Vérifiez-le (8 caractères, sans O ni 0).');
    else if(m.includes('trop_d_essais')||m.includes('429'))etat('Trop d\'essais','Patientez un quart d\'heure puis réessayez.','clock');
    else if(m.includes('session'))formulaireCode('Session terminée : saisissez de nouveau votre code.');
    else etat('Erreur','L\'espace n\'a pas pu être chargé. Réessayez dans un instant.','alert-triangle');
  }
}

function carteDocuments(d){
  const docs=d.documents||[];
  if(!docs.length)return '';
  const ICO={devis:'file-euro',contrat:'file-certificate'};
  return '<div class="card"><h2><i class="ti ti-files"></i> Vos documents</h2>'
    +docs.map(x=>'<div class="dep"><span><i class="ti ti-'+(ICO[x.type]||'file')+'"></i> '+esc(x.titre)
      +'<br><small style="color:var(--muted)">au '+esc(fmtDate(x.date))+'</small></span>'
      +'<button class="btn btn-g" data-doc="'+esc(x.id)+'"><i class="ti ti-download"></i> Ouvrir</button></div>').join('')
    +'<div id="docStatut"></div></div>';
}


/* ------------------------------------------------------------------ soutiens proposés par l'équipe
   Support pédagogique choisi par l'équipe pour CET enfant, avec un mot personnel (edge function
   `espace-famille`, sql/famille_soutiens.sql). La famille l'ouvre et répond « utile / bof / j'aimerais
   en parler » : l'auteur·e est prévenu·e. L'origine de la proposition reste interne. */
const TYPE_SOUTIEN={video:['player-play','Vidéo','Voir la vidéo'],pdf:['file-text','Fiche PDF','Ouvrir la fiche'],document:['file-text','Document','Ouvrir le document'],image:['photo','Image','Voir l\'image'],lien:['link','Article en ligne','Lire l\'article']};
const RETOURS_SOUTIEN=[['utile','👍 Utile'],['bof','🤔 Bof'],['en_parler','💬 J\'aimerais en parler']];

function ligneSoutien(x,detail){
  const t=TYPE_SOUTIEN[x.type]||TYPE_SOUTIEN.lien;
  return '<div class="soutien'+(detail?'':' sout-liste')+'" style="padding:12px 0;border-top:1px solid var(--line)">'
    +'<div style="display:flex;gap:10px"><div style="flex:0 0 42px;height:42px;border-radius:11px;background:var(--violet-bg);color:var(--violet);display:flex;align-items:center;justify-content:center;font-size:21px"><i class="ti ti-'+t[0]+'"></i></div>'
    +'<div style="min-width:0"><b>'+esc(x.titre)+'</b>'+(x.ouvert?'':' <span class="nouveau">Nouveau</span>')
    +'<div style="font-size:12.5px;color:var(--muted)">'+esc(t[1])+(x.theme?' · '+esc(x.theme):'')+(x.auteur?' · de '+esc(x.auteur):'')+' · '+esc(fmtDate(x.date))+'</div></div></div>'
    +'<div style="background:var(--violet-bg);border-radius:12px;padding:10px 12px;font-size:14px;margin:10px 0;white-space:pre-wrap">«&nbsp;'+esc(x.mot)+'&nbsp;»</div>'
    +'<button class="btn" data-sout="'+esc(x.id)+'"><i class="ti ti-external-link"></i> '+esc(t[2])+'</button>'
    +'<div style="margin-top:12px;font-size:13px;font-weight:700">Cela vous a-t-il aidé ?</div>'
    +'<div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap">'
    +RETOURS_SOUTIEN.map(r=>'<button class="btn btn-g" style="flex:1;justify-content:center;font-size:13px;padding:8px 6px'+(x.retour===r[0]?';background:var(--green-bg);color:var(--green);outline:2px solid var(--green)':'')+'" data-ret="'+esc(x.id)+'|'+r[0]+'">'+r[1]+'</button>').join('')+'</div>'
    +'<div style="font-size:12px;color:var(--muted);margin-top:6px">'+(x.retour?'Merci, votre réponse a été transmise à l\'équipe.':'Votre réponse est transmise à l\'équipe.')+'</div></div>';
}

function carteSoutienAccueil(d){
  const l=d.soutiens||[];
  if(!l.length)return '';
  const x=l.find(y=>!y.ouvert)||l[0];
  const t=TYPE_SOUTIEN[x.type]||TYPE_SOUTIEN.lien;
  return '<div class="card'+(x.ouvert?'':' une')+'"><h2><i class="ti ti-bulb"></i> Proposé par l\'équipe pour '+esc(d.enfant.prenom||'votre enfant')+(x.ouvert?'':' <span class="nouveau">Nouveau</span>')+'</h2>'
    +'<b>'+esc(x.titre)+'</b><div style="font-size:12.5px;color:var(--muted)">'+esc(t[1])+(x.theme?' · '+esc(x.theme):'')+'</div>'
    +'<p class="une-p" style="margin:8px 0">«&nbsp;'+esc(extrait(x.mot,160))+'&nbsp;»</p>'
    +'<button class="btn" data-aller="soutiens">Découvrir</button>'
    +(l.length>1?' <button class="btn btn-g" data-aller="soutiens">Tout voir ('+l.length+')</button>':'')+'</div>';
}

function vueSoutiens(d){
  const l=d.soutiens||[];
  return '<div class="card"><button class="lien" style="background:none;border:0;padding:0;font:inherit;font-weight:700;color:var(--violet);cursor:pointer;margin-bottom:8px" data-aller="accueil"><i class="ti ti-arrow-left"></i> Retour</button>'
    +'<h2><i class="ti ti-bulb"></i> Pour '+esc(d.enfant.prenom||'votre enfant')+'</h2>'
    +'<p class="vide" style="margin-top:0">Des ressources choisies par l\'équipe de la crèche, rien que pour vous.</p>'
    +(l.length?l.map(x=>ligneSoutien(x,true)).join(''):'<p class="vide" style="margin:0">Aucune proposition pour le moment.</p>')
    +'<div id="soutStatut"></div></div>';
}

async function ouvrirSoutien(id,btn){
  const st=document.getElementById('soutStatut');
  const w=window.open('','_blank');
  btn.disabled=true;
  try{
    const r=await appel('soutien_ouvrir',{id});
    if(w)w.location.href=r.url;else location.href=r.url;
    const x=(DONNEES.soutiens||[]).find(y=>y.id===id);
    if(x&&!x.ouvert){x.ouvert=true;}
    if(st){st.className='';st.textContent='';}
  }catch(e){
    if(w)w.close();
    if(st){st.className='err';st.textContent='Ce contenu n\'a pas pu être ouvert. Réessayez dans un instant.';}
  }finally{btn.disabled=false;}
}

async function retourSoutien(id,retour,btn){
  const st=document.getElementById('soutStatut');
  btn.disabled=true;
  try{
    await appel('soutien_retour',{id,retour});
    const x=(DONNEES.soutiens||[]).find(y=>y.id===id);
    if(x)x.retour=retour;
    rendre();
  }catch(e){
    btn.disabled=false;
    if(st){st.className='err';st.textContent='Votre réponse n\'a pas pu être envoyée. Réessayez dans un instant.';}
  }
}

function carteFermetures(d){
  const f=d.fermetures||[];
  return '<div class="card"><h2><i class="ti ti-calendar-off"></i> Fermetures de la crèche</h2>'
    +(f.length?f.map(x=>'<div class="dep"><span><b>'+esc(x.label||TYPE_FERM[x.type]||'Fermeture')+'</b>'
      +(x.label&&TYPE_FERM[x.type]?' <small style="color:var(--muted)">· '+esc(TYPE_FERM[x.type])+'</small>':'')
      +'<br><small>'+esc(periodeFermeture(x))+'</small></span></div>').join('')
      :'<p class="vide" style="margin:0">Aucune fermeture annoncée pour le moment.</p>')+'</div>';
}

function carteReglement(){
  return '<div class="card"><h2><i class="ti ti-gavel"></i> Règlement intérieur</h2>'
    +'<p class="vide" style="margin-top:0">Produits d’hygiène, médicaments et appareillages.</p>'
    +'<details><summary class="btn btn-g" style="list-style:none">Lire le règlement</summary>'
    +'<div class="reglement"><b>Réglementation concernant les ordonnances</b>'
    +'<ul><li>Les parents sont responsables de la surveillance médicale de leur enfant et de l’administration des médicaments prescrits par le médecin.</li>'
    +'<li>L’administration des médicaments en crèche est faite par le personnel, sur délégation écrite du (des) parent(s) et sous condition de fournir l’ordonnance en lien avec le traitement.</li></ul>'
    +'L’ordonnance doit comporter de manière précise et lisible : nom ET prénom de l’enfant, date de prescription, nom complet du médicament (mention et nom lisible du générique le cas échéant), posologie précise (quantité, nombre de prises…), durée du traitement.<br><br>'
    +'<b>Réglementation concernant les appareillages</b><br>Dans l’intérêt de l’enfant, tout appareillage médical ou paramédical (attelle, casque, plâtre…) doit faire l’objet d’une prescription médicale précise et détaillée, réévaluée par le médecin si besoin.<br><br>'
    +'<b>Les bijoux sont INTERDITS (collier d’ambre inclus).</b>'
    +'<table><tr><th>Produits d’hygiène — produits neufs et fermés, avec date limite d’utilisation optimale</th><th>Médicaments avec ordonnance — même ceux obtenus sans prescription médicale, et autorisation parentale d’administrer</th></tr>'
    +RM_TABLE.map(r=>'<tr><td>'+esc(r[0])+'</td><td>'+esc(r[1])+'</td></tr>').join('')+'</table></div></details></div>';
}

/* Ouvre un PDF (devis, contrat) : la fenêtre est ouverte tout de suite, pour que le navigateur du
   téléphone ne la bloque pas, puis dirigée vers le lien signé (valable 2 minutes). */
async function ouvrirDocument(id,btn){
  const st=document.getElementById('docStatut');
  const w=window.open('','_blank');
  btn.disabled=true;
  try{
    const r=await appel('document',{doc_id:id});
    if(w)w.location.href=r.url;else location.href=r.url;
    if(st){st.className='';st.textContent='';}
  }catch(e){
    if(w)w.close();
    if(st){st.className='err';st.textContent='Ce document n’a pas pu être ouvert. Réessayez dans un instant.';}
  }finally{btn.disabled=false;}
}

/* ------------------------------------------------------------------ navigation par onglets
   Accueil (le dernier message, le code de pointage, la prochaine fermeture), Infos (tous les
   messages, repliés sauf le plus récent), Documents (PDF + dépôt), Crèche (contacts, fermetures,
   menu, règlement). Plus besoin de tout dérouler pour trouver la dernière information. */
const ONGLETS=[['accueil','home','Accueil'],['infos','bell','Infos'],['docs','files','Documents'],['creche','building-community','Crèche']];
let ONGLET='accueil',MSG_OUVERT=null;

function allerA(onglet,msgId){
  ONGLET=onglet;MSG_OUVERT=msgId||null;
  rendre();
  window.scrollTo({top:0,behavior:'smooth'});
}

const ROLES_CONTACT={directeur:'Directeur / directrice',coordinateur:'Coordinateur',gestionnaire:'Gestionnaire',autre:'Contact'};
const heureCourte=h=>String(h||'').slice(0,5).replace(':','h');
const tel=t=>String(t||'').replace(/[^\d+]/g,'');

function extrait(t,n){t=String(t||'').replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n).trimEnd()+'…':t;}

/* Un message qui réclame un document (vaccinations, certificat…) propose le dépôt directement :
   le parent n'a plus à chercher l'onglet Documents ni à retaper de quoi il s'agit. */
const DEMANDES_DOC=[
  [/vaccin/i,'Vaccinations à jour'],
  [/certificat/i,'Certificat médical'],
  [/attestation.{0,30}assurance|assurance/i,'Attestation d\'assurance'],
  [/ordonnance/i,'Ordonnance'],
  [/justificatif.{0,20}domicile/i,'Justificatif de domicile'],
  [/(envoy|fourn|transmett|apport|joind|d[ée]pos)\w*.{0,60}(document|pi[eè]ce|copie|photo|scan)|(document|pi[eè]ce|copie|scan)s?.{0,40}(manquant|[àa] fournir|[àa] nous envoyer)/i,'']
];
function demandeDocument(m){
  const t=String(m.titre||'')+' '+String(m.corps||'');
  for(const[re,lib]of DEMANDES_DOC)if(re.test(t))return{libelle:lib};
  return null;
}
let DEPOT_FAIT=null; /* {msg, libelle} : dernier dépôt réussi depuis un message */
function blocDepotMessage(m){
  const dem=demandeDocument(m);
  if(!dem)return '';
  const id=esc(m.id);
  if(DEPOT_FAIT&&String(DEPOT_FAIT.msg)===String(m.id))
    return '<div class="dep-msg ok" data-m="'+id+'"><i class="ti ti-circle-check"></i> <b>Merci, document envoyé.</b> La crèche est prévenue.'
      +'<div style="margin-top:8px"><button class="btn btn-g" data-dep-autre="'+id+'"><i class="ti ti-plus"></i> Envoyer un autre document</button></div></div>';
  return '<div class="dep-msg" data-m="'+id+'" data-lib="'+esc(dem.libelle)+'"><div class="dep-t"><i class="ti ti-cloud-upload"></i> Envoyer le document maintenant</div>'
    +(dem.libelle?'<p class="vide" style="margin:0 0 8px">'+esc(dem.libelle)+' — photo ou PDF, 8 Mo max.</p>'
      :'<label>De quel document s\'agit-il ?</label><input type="text" class="dep-lib" maxlength="120" placeholder="Ex. : Attestation d\'assurance"/>')
    +'<div class="dep-btns">'
    +'<label class="btn btn-g"><i class="ti ti-camera"></i> Prendre en photo<input type="file" class="dep-file" accept="image/*" capture="environment" hidden/></label>'
    +'<label class="btn btn-g"><i class="ti ti-folder"></i> Choisir un fichier<input type="file" class="dep-file" accept="image/*,application/pdf" hidden/></label></div>'
    +'<div class="dep-nom vide"></div>'
    +'<button class="btn dep-go" disabled><i class="ti ti-send"></i> Envoyer à la crèche</button>'
    +'<div class="dep-st"></div></div>';
}
function carteMessage(m,ouvert){
  return '<details class="msg-d"'+(ouvert?' open':'')+'><summary><span class="msg-t">'+esc(m.titre)
    +(m.nouveau?' <span class="nouveau">Nouveau</span>':'')+'</span>'
    +'<span class="date">'+esc(fmtDate(m.created_at))+'</span></summary>'
    +'<p>'+esc(m.corps)+'</p>'+(m.auteur_nom?'<div class="date">'+esc(m.auteur_nom)+'</div>':'')
    +blocDepotMessage(m)+'</details>';
}

function carteContacts(d){
  const c=d.contacts||{creche:{},personnes:[]},cr=c.creche||{};
  const horaires=cr.ouverture&&cr.fermeture?'Ouvert de '+heureCourte(cr.ouverture)+' à '+heureCourte(cr.fermeture):'';
  const lignes=(t,m)=>(t?'<a class="btn btn-g" href="tel:'+esc(tel(t))+'"><i class="ti ti-phone"></i> '+esc(t)+'</a> ':'')
    +(m?'<a class="btn btn-g" href="mailto:'+esc(m)+'"><i class="ti ti-mail"></i> Écrire</a>':'');
  let h='<div class="card"><h2><i class="ti ti-address-book"></i> Nous contacter</h2>'
    +'<div class="ctc"><b>'+esc(cr.nom||d.creche_nom||'La crèche')+'</b>'
    +(cr.adresse?'<div class="vide"><a href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(cr.adresse)+'" target="_blank" rel="noopener" style="color:inherit"><i class="ti ti-map-pin"></i> '+esc(cr.adresse)+'</a></div>':'')
    +(horaires?'<div class="vide"><i class="ti ti-clock"></i> '+esc(horaires)+'</div>':'')
    +'<div class="ctc-btn">'+(lignes(cr.telephone,cr.email)||'<span class="vide">Coordonnées non renseignées.</span>')+'</div></div>';
  (c.personnes||[]).forEach(p=>{
    h+='<div class="ctc"><b>'+esc(p.nom)+'</b> <span class="role">'+esc(ROLES_CONTACT[p.role]||'Contact')+'</span>'
      +(p.fonction?'<div class="vide">'+esc(p.fonction)+'</div>':'')
      +'<div class="ctc-btn">'+lignes(p.telephone,p.email)+'</div></div>';
  });
  return h+'</div>';
}

function cartePointage(d){
  const pr=esc(d.enfant.prenom||'votre enfant');
  return d.enfant.code_pictos
    ?'<div class="card"><h2><i class="ti ti-photo"></i> Code de pointage de '+pr+'</h2>'
      +'<p class="vide" style="margin-top:0">À l\'arrivée et au départ, touchez ces 4 images <strong>dans cet ordre</strong> sur la tablette de la crèche.</p>'
      +'<div class="pictos">'+d.enfant.code_pictos.map((id,i)=>'<div class="picto"><span class="rang">'+(i+1)+'</span><img src="'+esc(PICTOS_URL+encodeURIComponent(id)+'.png')+'" alt="'+esc(PICTOS_NOM[id]||id)+'" width="72" height="72"><small>'+esc(PICTOS_NOM[id]||id)+'</small></div>').join('')+'</div>'
      +'<p class="vide" style="margin-bottom:0">Ce code est personnel : ne le partagez qu\'avec les personnes qui déposent ou récupèrent votre enfant.</p></div>'
    :'<div class="card"><h2><i class="ti ti-photo"></i> Code de pointage</h2><p class="vide" style="margin:0">Le code image de '+pr+' n\'est pas encore attribué. Demandez-le à la crèche.</p></div>';
}

/* Notifications push : abonnement du navigateur rattaché à l'accès (edge function, table famille_push).
   Activer les notifications garde aussi l'accès sur l'appareil : un clic sur la notification ouvre
   l'espace sans lien (jamais de code dans la notification). */
const VAPID_PUBLIC_KEY='BAYWoYbzpxn-poxeKn-7CPccnX-aGN5y8kXLVCgcgC8a025oz8HMdNj7E36VLgtiD-oV71KhgCECdQGL85kidOk';
const PUSH_OK=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
let PUSH_ETAT='inconnu';   // inconnu | actif | inactif | refuse | indisponible
/* serviceWorker.ready ne se résout jamais si l'enregistrement a échoué : on n'attend pas plus de 3 s. */
const swPret=()=>Promise.race([navigator.serviceWorker.ready,new Promise((_,r)=>setTimeout(()=>r(new Error('sw')),3000))]);
function cleVapid(b64){const pad='='.repeat((4-b64.length%4)%4);const raw=atob((b64+pad).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from([...raw].map(c=>c.charCodeAt(0)));}
async function pushEnvoyerAbonnement(sub){
  const j=sub.toJSON();
  await appel('push_abonner',{endpoint:j.endpoint,p256dh:j.keys&&j.keys.p256dh,auth:j.keys&&j.keys.auth});
}
async function pushEtat(){
  if(!PUSH_OK())return 'indisponible';
  if(Notification.permission==='denied')return 'refuse';
  try{
    const reg=await swPret();
    const sub=await reg.pushManager.getSubscription();
    if(sub){pushEnvoyerAbonnement(sub).catch(()=>{});return 'actif';}   // resynchronise (accès recréé, ligne supprimée)
  }catch(e){}
  return 'inactif';
}
async function pushActiver(){
  const perm=await Notification.requestPermission();
  if(perm!=='granted'){PUSH_ETAT=perm==='denied'?'refuse':'inactif';return;}
  const reg=await swPret();
  const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:cleVapid(VAPID_PUBLIC_KEY)});
  await pushEnvoyerAbonnement(sub);
  if(CODE)garderCode(CODE);
  PUSH_ETAT='actif';
}
async function pushDesactiver(){
  try{
    const reg=await swPret();
    const sub=await reg.pushManager.getSubscription();
    if(sub){const ep=sub.endpoint;await sub.unsubscribe();await appel('push_desabonner',{endpoint:ep}).catch(()=>{});}
  }catch(e){}
  PUSH_ETAT='inactif';
}
/* Le navigateur a renouvelé l'abonnement (sw.js prévient les pages ouvertes). */
if(PUSH_OK())navigator.serviceWorker.addEventListener('message',e=>{
  if(e.data&&e.data.type==='PUSH_SUB_CHANGED'&&e.data.subscription&&e.data.subscription.endpoint){
    const k=e.data.subscription.keys||{};
    appel('push_abonner',{endpoint:e.data.subscription.endpoint,p256dh:k.p256dh,auth:k.auth}).catch(()=>{});
  }
});

/* Carte « Garder l'accès » : installation sur l'écran d'accueil + code gardé sur l'appareil. */
const EN_APPLI=()=>(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
const EST_IOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
function carteAppareil(){
  const garde=!!lireCode();
  let h='<div class="card appareil" id="carteAppareil"><h2><i class="ti ti-device-mobile"></i> Retrouver cet espace facilement</h2>';
  if(!EN_APPLI()){
    if(window.kkInstall){
      h+='<p>Ajoutez l\'espace famille à l\'écran d\'accueil de votre téléphone : une icône, un seul geste pour l\'ouvrir.</p>'
        +'<button class="btn" id="btnInstall"><i class="ti ti-download"></i> Installer l\'application</button>';
    }else if(EST_IOS()){
      h+='<p>Pour avoir une icône sur votre iPhone / iPad :</p><ol><li>Ouvrez cette page dans <b>Safari</b></li>'
        +'<li>Touchez <b>Partager</b> <i class="ti ti-share-2"></i></li><li>Choisissez <b>Sur l\'écran d\'accueil</b></li></ol>'
        +'<p>À la première ouverture de l\'icône, saisissez votre code'+(CODE?' : <b style="letter-spacing:.15em">'+esc(CODE.toUpperCase())+'</b>':'')+' (une seule fois).</p>';
    }else{
      h+='<p>Pour avoir une icône sur votre téléphone : ouvrez le menu du navigateur (<b>⋮</b>) puis <b>Installer l\'application</b> ou <b>Ajouter à l\'écran d\'accueil</b>.</p>';
    }
  }
  h+=garde
    ?'<div class="ok" style="margin-top:10px"><i class="ti ti-circle-check"></i> Votre accès est gardé sur cet appareil.</div>'
      +'<p style="margin:4px 0 0"><button class="lien" id="btnOublier">Ne plus garder l\'accès sur cet appareil</button></p>'
    :'<p style="margin-top:12px">Pas besoin de ressaisir votre code à chaque visite sur cet appareil.</p>'
      +'<button class="btn btn-g" id="btnGarder"><i class="ti ti-lock-open"></i> Garder mon accès sur cet appareil</button>'
      +'<p class="vide" style="margin:6px 0 0">À éviter sur un appareil partagé.</p>';
  h+='<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)">';
  if(PUSH_ETAT==='actif'){
    h+='<div class="ok"><i class="ti ti-bell-ringing"></i> Notifications activées sur cet appareil.</div>'
      +'<p style="margin:4px 0 0"><button class="lien" id="btnPushOff">Désactiver les notifications</button></p>';
  }else if(PUSH_ETAT==='refuse'){
    h+='<p><i class="ti ti-bell-off"></i> Les notifications sont bloquées dans les réglages de ce navigateur. Autorisez-les pour ce site si vous souhaitez les activer.</p>';
  }else if(PUSH_ETAT==='indisponible'){
    h+=EST_IOS()&&!EN_APPLI()
      ?'<p><i class="ti ti-bell"></i> Pour être prévenu(e) par notification sur iPhone / iPad, ajoutez d\'abord l\'espace à l\'écran d\'accueil (étapes ci-dessus), puis ouvrez l\'icône.</p>'
      :'<p class="vide"><i class="ti ti-bell-off"></i> Les notifications ne sont pas disponibles sur ce navigateur.</p>';
  }else if(PUSH_ETAT==='inactif'){
    h+='<p>Soyez prévenu(e) quand la crèche publie une information (le contenu se lit ensuite dans l\'espace).</p>'
      +'<button class="btn btn-g" id="btnPushOn"><i class="ti ti-bell"></i> Activer les notifications</button>'
      +'<p class="vide" style="margin:6px 0 0">Active aussi « garder mon accès » sur cet appareil. Pas de notification le soir, le week-end et les jours fériés.</p>';
  }
  h+='</div>';
  return h+'</div>';
}
window.kkRendreInstall=()=>{const c=document.getElementById('carteAppareil');if(c){c.outerHTML=carteAppareil();liaisonsAppareil();}};
function liaisonsAppareil(){
  const i=document.getElementById('btnInstall');
  if(i)i.addEventListener('click',async()=>{const e=window.kkInstall;if(!e)return;e.prompt();try{await e.userChoice;}catch(x){}window.kkInstall=null;window.kkRendreInstall();});
  const g=document.getElementById('btnGarder');
  if(g)g.addEventListener('click',()=>{if(CODE)garderCode(CODE);window.kkRendreInstall();});
  const pOn=document.getElementById('btnPushOn');
  if(pOn)pOn.addEventListener('click',async()=>{pOn.disabled=true;try{await pushActiver();}catch(e){PUSH_ETAT='inactif';alert('Activation impossible. Réessayez dans un instant.');}window.kkRendreInstall();});
  const pOff=document.getElementById('btnPushOff');
  if(pOff)pOff.addEventListener('click',async()=>{pOff.disabled=true;await pushDesactiver();window.kkRendreInstall();});
  const o=document.getElementById('btnOublier');
  if(o)o.addEventListener('click',()=>{oublierCode();window.kkRendreInstall();});
}
window.addEventListener('appinstalled',()=>{window.kkInstall=null;window.kkRendreInstall();});

/* ---------- Accord « tri par visage » (album photos) : lecture du texte et signature en ligne ---------- */
let ACC={ouvert:false,choix:'',nom:'',autorite:false,envoi:false,err:'',fait:''};
const ERR_ACC={nom_invalide:'Indiquez votre prénom et votre nom.',autorite_requise:'Cochez la case pour confirmer.',
  texte_modifie:'Le texte a été mis à jour. La page va se recharger pour que vous le relisiez.',
  trop_de_signatures:'Trop de réponses en peu de temps. Réessayez dans une heure.',non_active:'Cette demande n\'est plus disponible.'};
function carteAccordVisage(d){
  const a=d.accord_visage;
  if(!a||!a.actif)return '';
  const prenom=esc(d.enfant.prenom||'votre enfant');
  const texte='<p style="margin:0 0 8px">'+esc(a.intro)+'</p><ul style="margin:0 0 8px;padding-left:20px">'
    +a.points.map(p=>'<li style="margin-bottom:4px">'+esc(p)+'</li>').join('')+'</ul>'
    +'<p class="vide" style="margin:0">'+esc(a.mentions)+'</p>';
  let tete,corps='';
  if(a.decision&&!ACC.ouvert){
    const oui=a.decision==='autorise';
    tete='<h2><i class="ti ti-'+(oui?'circle-check':'circle-x')+'"></i> Reconnaissance du visage</h2>'
      +'<p style="margin:0 0 6px"><b>'+(oui?'Vous avez autorisé':'Vous n\'avez pas autorisé')+'</b> le classement automatique des photos de '+prenom+' par reconnaissance du visage.</p>'
      +'<p class="vide" style="margin:0 0 10px">'+(a.source==='famille'?'Signé par '+esc(a.signataire)+' le '+esc(fmtDate(a.signe_le))+'.':'Accord enregistré par la crèche le '+esc(fmtDate(a.signe_le))+'.')+'</p>'
      +'<button class="btn btn-g" data-acc="ouvrir"><i class="ti ti-pencil"></i> Modifier ma réponse</button>';
    return '<div class="card" id="accVisage">'+tete+(ACC.fait?'<div class="ok-acc">'+esc(ACC.fait)+'</div>':'')+'</div>';
  }
  if(!ACC.ouvert){
    return '<div class="card acc-a-signer" id="accVisage"><h2><i class="ti ti-signature"></i> Un document à signer'+' <span class="nouveau">À faire</span></h2>'
      +'<p style="margin:0 0 10px"><b>Classement des photos de '+prenom+' par reconnaissance du visage.</b> Votre accord est facultatif : lisez le texte, puis choisissez.</p>'
      +'<button class="btn" data-acc="ouvrir"><i class="ti ti-file-text"></i> Lire et répondre</button></div>';
  }
  const ok=ACC.choix&&ACC.nom.trim().length>=3&&/\s/.test(ACC.nom.trim())&&ACC.autorite&&!ACC.envoi;
  return '<div class="card acc-a-signer" id="accVisage"><h2><i class="ti ti-signature"></i> '+esc(a.titre)+'</h2>'
    +'<div class="acc-texte">'+texte+'</div>'
    +'<fieldset class="acc-choix"><legend>Votre réponse pour '+prenom+'</legend>'
    +'<label class="acc-radio"><input type="radio" name="accChoix" value="autorise"'+(ACC.choix==='autorise'?' checked':'')+'> <span><b>J\'autorise</b> la crèche à utiliser la reconnaissance du visage de mon enfant pour classer ses photos.</span></label>'
    +'<label class="acc-radio"><input type="radio" name="accChoix" value="refuse"'+(ACC.choix==='refuse'?' checked':'')+'> <span><b>Je n\'autorise pas</b> cette reconnaissance (classement manuel).</span></label></fieldset>'
    +'<label for="accNom">Prénom et nom du parent qui signe</label>'
    +'<input type="text" id="accNom" maxlength="120" autocomplete="name" value="'+esc(ACC.nom)+'" placeholder="Ex. : Marie Dupont"/>'
    +'<label class="acc-radio" style="margin-top:10px"><input type="checkbox" id="accAut"'+(ACC.autorite?' checked':'')+'> <span>Je confirme être titulaire de l\'autorité parentale sur '+prenom+' et que mon nom saisi ci-dessus vaut signature.</span></label>'
    +(ACC.err?'<div class="err" style="margin-top:10px">'+esc(ACC.err)+'</div>':'')
    +'<div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="accSigner" data-acc="signer"'+(ok?'':' disabled')+'><i class="ti ti-signature"></i> '+(ACC.envoi?'Envoi…':'Signer ma réponse')+'</button>'
    +'<button class="btn btn-g" data-acc="annuler">Annuler</button></div></div>';
}
function accordLier(){
  const c=document.getElementById('accVisage');
  if(!c)return;
  const maj=()=>{const b=document.getElementById('accSigner');if(b)b.disabled=!(ACC.choix&&ACC.nom.trim().length>=3&&/\s/.test(ACC.nom.trim())&&ACC.autorite&&!ACC.envoi);};
  c.querySelectorAll('input[name=accChoix]').forEach(r=>r.addEventListener('change',()=>{ACC.choix=r.value;maj();}));
  const nom=document.getElementById('accNom');if(nom)nom.addEventListener('input',()=>{ACC.nom=nom.value;maj();});
  const aut=document.getElementById('accAut');if(aut)aut.addEventListener('change',()=>{ACC.autorite=aut.checked;maj();});
  c.querySelectorAll('[data-acc]').forEach(b=>b.addEventListener('click',()=>{
    const a=b.dataset.acc;
    if(a==='ouvrir'){ACC.ouvert=true;ACC.err='';ACC.fait='';ACC.choix=DONNEES.accord_visage.decision==='autorise'?'refuse':(DONNEES.accord_visage.decision==='refuse'?'autorise':'');rendre();}
    else if(a==='annuler'){ACC.ouvert=false;ACC.err='';rendre();}
    else if(a==='signer')accordSigner();
  }));
}
async function accordSigner(){
  if(ACC.envoi)return;
  ACC.envoi=true;ACC.err='';rendre();
  try{
    const r=await appel('accord_visage',{decision:ACC.choix,nom:ACC.nom.trim(),autorite:ACC.autorite,version:DONNEES.accord_visage.version});
    DONNEES.accord_visage=r.accord_visage;
    ACC={ouvert:false,choix:'',nom:'',autorite:false,envoi:false,err:'',fait:'Merci, votre réponse est enregistrée.'};
  }catch(e){
    const m=String(e.message||'');
    const cle=Object.keys(ERR_ACC).find(k=>m.includes(k));
    ACC.envoi=false;ACC.err=cle?ERR_ACC[cle]:'L\'enregistrement a échoué. Réessayez dans un instant.';
    if(cle==='texte_modifie'){setTimeout(()=>location.reload(),2500);}
  }
  rendre();
}

/* Dossier d'inscription incomplet : liste des pièces qui manquent, chacune avec son dépôt direct.
   La crèche est prévenue à chaque dépôt (avec ce qui manque encore). */
let PIECE_FAITE=null;
function carteDossierIncomplet(d){
  const p=d.dossier_pieces;
  if(!p)return '';
  const m=p.manquantes||[];
  if(!m.length){
    return PIECE_FAITE?'<div class="card"><h2><i class="ti ti-circle-check"></i> Dossier complet</h2><p style="margin:0">Merci, toutes les pièces demandées sont reçues par la crèche.</p></div>':'';
  }
  const recues=p.total-m.length;
  return '<div class="card acc-a-signer" id="dossierIncomplet"><h2><i class="ti ti-folder-exclamation"></i> Dossier d\'inscription incomplet <span class="nouveau">À compléter</span></h2>'
    +'<p style="margin:0 0 8px"><b>Il manque '+m.length+' pièce'+(m.length>1?'s':'')+'</b> pour '+esc(d.enfant.prenom||'votre enfant')
    +' ('+recues+' reçue'+(recues>1?'s':'')+' sur '+p.total+'). Envoyez-les ici en photo ou en PDF : la crèche est prévenue.</p>'
    +(PIECE_FAITE?'<p class="ok-acc" style="margin:0 0 8px">Merci, document envoyé.</p>':'')
    +m.map(x=>'<div class="dep-msg" data-lib="'+esc(x.label)+'" data-piece="'+esc(x.key)+'"><div class="dep-t"><i class="ti ti-file-alert"></i> '+esc(x.label)+'</div>'
      +'<div class="dep-btns">'
      +'<label class="btn btn-g"><i class="ti ti-camera"></i> Prendre en photo<input type="file" class="dep-file" accept="image/*" capture="environment" hidden/></label>'
      +'<label class="btn btn-g"><i class="ti ti-folder"></i> Choisir un fichier<input type="file" class="dep-file" accept="image/*,application/pdf" hidden/></label></div>'
      +'<div class="dep-nom vide"></div>'
      +'<button class="btn dep-go" disabled><i class="ti ti-send"></i> Envoyer</button>'
      +'<div class="dep-st"></div></div>').join('')
    +'</div>';
}

function vueAccueil(d){
  const dernier=d.messages[0];
  const une=dernier
    ?'<div class="card une"><h2><i class="ti ti-bell-ringing"></i> À la une'+(dernier.nouveau?' <span class="nouveau">Nouveau</span>':'')+'</h2>'
      +'<h3 class="une-t">'+esc(dernier.titre)+'</h3><div class="date">'+esc(fmtDate(dernier.created_at))+'</div>'
      +'<p class="une-p">'+esc(extrait(dernier.corps,180))+'</p>'
      +(demandeDocument(dernier)?'<button class="btn" data-aller="infos" data-msg="'+esc(dernier.id)+'" style="margin-right:8px"><i class="ti ti-cloud-upload"></i> Envoyer le document</button>':'')
      +'<button class="btn btn-g" data-aller="infos" data-msg="'+esc(dernier.id)+'"><i class="ti ti-book-2"></i> Lire la suite</button></div>'
    :'<div class="card"><h2><i class="ti ti-bell"></i> À la une</h2><p class="vide" style="margin:0">Aucune information pour le moment.</p></div>';
  const f=(d.fermetures||[])[0];
  const prochaine=f?'<div class="card"><h2><i class="ti ti-calendar-off"></i> Prochaine fermeture</h2><div class="dep"><span><b>'
    +esc(f.label||TYPE_FERM[f.type]||'Fermeture')+'</b><br><small>'+esc(periodeFermeture(f))+'</small></span>'
    +'<button class="btn btn-g" data-aller="creche">Tout voir</button></div></div>':'';
  const nbDocs=(d.documents||[]).length;
  const tuiles='<div class="tuiles">'
    +'<button class="tuile" data-aller="docs"><i class="ti ti-files"></i><b>Documents</b><small>'+(nbDocs?nbDocs+' à consulter':'Envoyer un document')+'</small></button>'
    +(d.creche_id?'<a class="tuile" href="menu.html?c='+encodeURIComponent(d.creche_id)+'" target="_blank" rel="noopener"><i class="ti ti-tools-kitchen-2"></i><b>Menu</b><small>de la semaine</small></a>':'')
    +((d.soutiens||[]).length?'<button class="tuile" data-aller="soutiens"><i class="ti ti-bulb"></i><b>Pour '+esc(d.enfant.prenom||'l\'enfant')+'</b><small>'+d.soutiens.length+' proposition'+(d.soutiens.length>1?'s':'')+'</small></button>':'')
    +'<button class="tuile" data-aller="creche"><i class="ti ti-address-book"></i><b>Contacts</b><small>et fermetures</small></button>'
    +(d.suivi_token?'<a class="tuile" href="famille-suivi.html?t='+encodeURIComponent(d.suivi_token)+'"><i class="ti ti-heart-handshake"></i><b>Suivi</b><small>de '+esc(d.enfant.prenom||'l\'enfant')+'</small></a>':'')
    +'</div>';
  return carteAccordVisage(d)+carteDossierIncomplet(d)+carteSoutienAccueil(d)+une+cartePointage(d)+prochaine+tuiles+carteAppareil();
}

function vueInfos(d){
  if(!d.messages.length)return '<div class="card"><p class="vide" style="margin:0">Aucune information pour le moment.</p></div>';
  const cible=MSG_OUVERT||d.messages[0].id;
  return '<div class="card"><h2><i class="ti ti-bell"></i> Informations de la crèche</h2>'
    +d.messages.map(m=>carteMessage(m,String(m.id)===String(cible))).join('')+'</div>';
}

function vueDocs(d){
  const deps=d.depots.length
    ?'<div style="margin-top:14px"><strong style="font-size:13px">Déjà envoyés</strong>'
      +d.depots.map(x=>'<div class="dep"><span>'+esc(x.nom)+'</span><span style="color:var(--muted)">'+esc(fmtDate(x.date))+'</span></div>').join('')+'</div>':'';
  return carteAccordVisage(d)+carteDossierIncomplet(d)+(carteDocuments(d)||'<div class="card"><h2><i class="ti ti-files"></i> Vos documents</h2><p class="vide" style="margin:0">Le devis et le contrat signé apparaîtront ici.</p></div>')
    +carteReglement()
    +'<div class="card"><h2><i class="ti ti-cloud-upload"></i> Envoyer un document</h2>'
    +'<p class="vide" style="margin-top:0">Certificat, attestation, ordonnance… (photo ou PDF, 8 Mo max). La crèche est prévenue.</p>'
    +'<label for="libelle">De quel document s\'agit-il ?</label>'
    +'<input type="text" id="libelle" maxlength="120" placeholder="Ex. : Attestation d\'assurance"/>'
    +'<label for="fichier">Fichier</label>'
    +'<input type="file" id="fichier" accept="image/*,application/pdf"/>'
    +'<div style="margin-top:14px"><button class="btn" id="btnEnvoi"><i class="ti ti-send"></i> Envoyer</button></div>'
    +'<div id="statut"></div>'+deps+'</div>';
}

function vueCreche(d){
  return carteContacts(d)+carteFermetures(d)
    +(d.suivi_token?'<div class="card"><h2><i class="ti ti-heart-handshake"></i> Suivi de '+esc(d.enfant.prenom||'votre enfant')+'</h2>'
      +'<p class="vide" style="margin-top:0">Les synthèses publiées par l\'équipe.</p>'
      +'<a class="btn btn-g" href="famille-suivi.html?t='+encodeURIComponent(d.suivi_token)+'"><i class="ti ti-external-link"></i> Ouvrir le suivi</a></div>':'');
}

function rendre(){
  const d=DONNEES;
  const nonLus=d.messages.filter(m=>m.nouveau).length;
  const barre='<nav class="onglets" role="tablist">'+ONGLETS.map(o=>
    '<button role="tab" class="onglet'+(o[0]===(ONGLET==='soutiens'?'accueil':ONGLET)?' actif':'')+'" aria-selected="'+(o[0]===(ONGLET==='soutiens'?'accueil':ONGLET))+'" data-aller="'+o[0]+'">'
    +'<i class="ti ti-'+o[1]+'"></i><span>'+o[2]+'</span>'
    +(o[0]==='infos'&&nonLus?'<em class="pastille">'+nonLus+'</em>':'')+'</button>').join('')+'</nav>';
  const vues={accueil:vueAccueil,infos:vueInfos,docs:vueDocs,creche:vueCreche,soutiens:vueSoutiens};
  wrap.innerHTML=barre+'<div class="vue">'+(vues[ONGLET]||vueAccueil)(d)+'</div>';
  wrap.querySelectorAll('[data-aller]').forEach(b=>b.addEventListener('click',()=>allerA(b.dataset.aller,b.dataset.msg)));
  liaisonsAppareil();
  accordLier();
  liaisonsDepotMessages();
  const envoi=document.getElementById('btnEnvoi');
  if(envoi)envoi.addEventListener('click',envoyer);
  wrap.querySelectorAll('[data-doc]').forEach(b=>b.addEventListener('click',()=>ouvrirDocument(b.dataset.doc,b)));
  wrap.querySelectorAll('[data-sout]').forEach(b=>b.addEventListener('click',()=>ouvrirSoutien(b.dataset.sout,b)));
  wrap.querySelectorAll('[data-ret]').forEach(b=>b.addEventListener('click',()=>{const[i,r]=b.dataset.ret.split('|');retourSoutien(i,r,b);}));
}

function lireBase64(blob){
  return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]||'');r.onerror=()=>rej(new Error('lecture'));r.readAsDataURL(blob);});
}
/* Réduit les grosses photos avant l'envoi (réseau mobile). */
async function reduire(file,type){
  if(!/^image\/(jpeg|png|webp)$/.test(type)||file.size<600*1024)return{blob:file,type};
  try{
    const bmp=await createImageBitmap(file);
    const k=Math.min(1,2200/Math.max(bmp.width,bmp.height));
    const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);
    c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',0.85));
    if(blob&&blob.size<file.size)return{blob,type:'image/jpeg'};
  }catch(e){}
  return{blob:file,type};
}

/* Dépôt commun à l'onglet Documents et aux messages. Renvoie true si le document est parti. */
async function deposer(libelle,file,st,btn,pieceKey){
  const echec=t=>{st.className='err';st.textContent=t;return false;};
  if(!libelle)return echec('Indiquez de quel document il s\'agit.');
  if(!file)return echec('Choisissez un fichier.');
  const ext=(file.name.split('.').pop()||'').toLowerCase();
  let type=TYPES_EXT[ext]||(file.type||'').toLowerCase().replace('image/jpg','image/jpeg');
  if(!Object.values(TYPES_EXT).includes(type))return echec('Format non accepté : envoyez une photo (JPG, PNG) ou un PDF.');
  btn.disabled=true;st.className='vide';st.textContent='Envoi en cours…';
  try{
    const r=await reduire(file,type);
    if(r.blob.size>MAX_BYTES)throw new Error('trop_volumineux');
    const rep=await appel('upload',{libelle,piece_key:pieceKey||undefined,filename:file.name,content_type:r.type,content_base64:await lireBase64(r.blob)});
    DONNEES.depots.unshift({nom:libelle+' — '+file.name,date:new Date().toISOString()});
    if(rep&&rep.dossier_pieces!==undefined)DONNEES.dossier_pieces=rep.dossier_pieces;   /* liste « Il manque » à jour */
    return true;
  }catch(e){btn.disabled=false;return echec(messageErreur(e));}
}
async function envoyer(){
  const st=document.getElementById('statut'),btn=document.getElementById('btnEnvoi');
  const ok=await deposer(document.getElementById('libelle').value.trim(),document.getElementById('fichier').files[0],st,btn);
  if(!ok)return;
  rendre();
  const s2=document.getElementById('statut');s2.className='ok';s2.textContent='Document envoyé ✅ La crèche est prévenue.';
}
function liaisonsDepotMessages(){
  wrap.querySelectorAll('.dep-msg[data-lib]').forEach(bloc=>{
    const go=bloc.querySelector('.dep-go'),nom=bloc.querySelector('.dep-nom'),st=bloc.querySelector('.dep-st');
    let fichier=null;
    const maj=()=>{go.disabled=!fichier;};
    bloc.querySelectorAll('.dep-file').forEach(i=>i.addEventListener('change',()=>{
      if(!i.files[0])return;
      fichier=i.files[0];
      bloc.querySelectorAll('.dep-file').forEach(o=>{if(o!==i)o.value='';});
      nom.textContent='📎 '+fichier.name;st.textContent='';st.className='dep-st';maj();
    }));
    go.addEventListener('click',async()=>{
      const lib=(bloc.dataset.lib||(bloc.querySelector('.dep-lib')||{}).value||'').trim();
      const ok=await deposer(lib,fichier,st,go,bloc.dataset.piece);
      if(ok&&bloc.dataset.piece){PIECE_FAITE=bloc.dataset.piece;rendre();}
      else if(ok){DEPOT_FAIT={msg:bloc.dataset.m};MSG_OUVERT=bloc.dataset.m;rendre();}
    });
  });
  wrap.querySelectorAll('[data-dep-autre]').forEach(b=>b.addEventListener('click',()=>{DEPOT_FAIT=null;MSG_OUVERT=b.dataset.depAutre;rendre();}));
}

boot();
