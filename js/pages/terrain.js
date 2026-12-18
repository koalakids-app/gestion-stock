/* ================================================================
   ACCES TERRAIN — Koala Kids
   Point d'entree simplifie pour les auxiliaires de terrain :
   suivi quotidien (kiosque) + registre d'infirmerie.
   Page dediee, autonome. Auth Supabase, RLS cote serveur.
   ================================================================ */
const SUPABASE_URL="https://juyrceadazrovlitxceb.supabase.co";
const SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp1eXJjZWFkYXpyb3ZsaXR4Y2ViIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4MjcyMDIsImV4cCI6MjA5NTQwMzIwMn0.yTEoRjhJFm3qj5oY2tLIcCXOWHHbU3rxWoIn47QKmug";
const sb=supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);

let ME=null,PROF=null,IS_DIRECTION=false,IS_EMPLOYE=false;

function toast(m,err){const t=document.getElementById('toast');t.textContent=m;t.className='toast on'+(err?' err':'');setTimeout(()=>t.className='toast',3000);}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

/* Même token que le pointage (tablette.html) : la tablette de suivi utilise
   la même URL de base, juste une autre page. Voir parametres.html. */
function suiviLinkFor(token){
  try{return new URL('suivi.html?k='+token,location.href).href;}
  catch(e){return location.href.replace(/[^/]*$/,'')+'suivi.html?k='+token;}
}

/* Mémorisation de l'appareil : évite de redemander le code à chaque
   reconnexion sur le même navigateur, en le limitant à 24h glissantes.
   Stocké en localStorage (propre à ce navigateur/appareil), pas en base :
   ne dispense donc jamais du mot de passe, seulement du code à 6 chiffres.
   Même mécanique que collaborateur.html/contrats.html/suivi.html. */
const MFA_TRUST_MS=24*60*60*1000;
function mfaTrustKey(){return 'kk_mfa_trust_'+(ME&&ME.id||'');}
function mfaIsTrusted(){
  try{
    const t=Number(localStorage.getItem(mfaTrustKey())||0);
    return t>0&&(Date.now()-t)<MFA_TRUST_MS;
  }catch(e){return false;}
}
function mfaMarkTrusted(){
  try{localStorage.setItem(mfaTrustKey(),String(Date.now()));}catch(e){}
}

/* ================= AUTH ================= */
/* Lien d'invitation (ou de réinitialisation) : ?token_hash=…&type=invite|recovery,
   vérifié ici au clic (verifyOtp) pour qu'un aperçu de messagerie ne le consomme
   pas ; ancien format #access_token=…&type=invite géré aussi. Dans les deux cas,
   la personne choisit son mot de passe avant d'entrer. */
function parseHashParams(){
  const p=new URLSearchParams(location.hash.replace(/^#/,''));
  return{type:p.get('type'),access_token:p.get('access_token')};
}
const HASH_INFO=parseHashParams();
async function consumeTokenHashLink(){
  const qp=new URLSearchParams(location.search);
  const tokenHash=qp.get('token_hash'),otpType=qp.get('type');
  if(!tokenHash||(otpType!=='recovery'&&otpType!=='invite'))return null;
  history.replaceState(null,'',location.pathname);
  try{
    const{error}=await sb.auth.verifyOtp({token_hash:tokenHash,type:otpType});
    if(error)throw error;
    return otpType;
  }catch(e){
    console.warn('[verifyOtp]',e);
    await sb.auth.signOut();
    showLoginView('Lien invalide ou expiré — demandez une nouvelle invitation à la direction.');
    return'error';
  }
}
function showSetPassword(){
  document.getElementById('appView').style.display='none';
  document.getElementById('loginView').style.display='block';
  document.getElementById('liFormBox').style.display='none';
  document.getElementById('mfaGateBox').style.display='none';
  document.getElementById('setPwdBox').style.display='block';
}
async function submitSetPassword(){
  const p1=document.getElementById('spPwd').value,p2=document.getElementById('spPwd2').value;
  const err=document.getElementById('spErr');
  err.textContent='';
  if(p1.length<8){err.textContent='8 caractères minimum.';return;}
  if(p1!==p2){err.textContent='Les deux mots de passe ne correspondent pas.';return;}
  const btn=document.getElementById('spBtn');
  btn.disabled=true;
  const palier=await kkMfaAvantMotDePasse(sb,'spCodeWrap','spCode');
  if(!palier.ok){btn.disabled=false;err.textContent=palier.msg||'';return;}
  const{error}=await sb.auth.updateUser({password:p1});
  btn.disabled=false;
  if(error){err.textContent='Erreur : '+error.message;return;}
  HASH_INFO.type=null;
  kkTciMailMarquer();   /* mot de passe défini via le lien d'invitation : session légitime, reprise sur la tablette */
  document.getElementById('setPwdBox').style.display='none';
  try{history.replaceState(null,'',location.pathname);}catch(e){}
  toast('Mot de passe défini.');
  await boot();
}
async function boot(){
  const linkResult=await consumeTokenHashLink();
  if(linkResult==='error')return;
  if(linkResult==='invite'||linkResult==='recovery'){showSetPassword();return;}
  const {data:{session}}=await sb.auth.getSession();
  if(!session){showLoginView(/error/.test(location.hash)?'Lien invalide ou expiré — demandez une nouvelle invitation à la direction.':'');return;}
  if(HASH_INFO.type==='invite'||HASH_INFO.type==='recovery'){showSetPassword();return;}
  /* Tablette d'une crèche avec code image : une session déjà ouverte ailleurs (Demandes…) n'ouvre pas l'Accès terrain.
     Seules la session par code image ou une connexion e-mail faite sur cet écran (kkTciMailOk) sont reprises. */
  if(!(await kkTciSessionActive(sb))&&!kkTciMailOk()&&await kkTciTabletteActive(sb)){showLoginView();return;}
  ME=session.user;
  const {data:p}=await sb.from('referents').select('*').eq('user_id',ME.id).maybeSingle();
  if(!p){toast("Profil introuvable. Contactez la direction.",true);await sb.auth.signOut();location.reload();return;}
  PROF=p; IS_DIRECTION=(p.role==='direction'); IS_EMPLOYE=(p.role==='employe');
  if(window.KKBranding)KKBranding.applyBranding(sb);
  // MFA obligatoire à la connexion, même portail que infirmerie.html/demandes.html.
  await mfaGateCheckAndProceed();
}
function showLoginView(msg){
  document.getElementById('appView').style.display='none';
  document.getElementById('loginView').style.display='block';
  document.getElementById('liFormBox').style.display='block';
  document.getElementById('mfaGateBox').style.display='none';
  if(msg)document.getElementById('liErr').textContent=msg;
  // Tablette d'une crèche qui a activé l'accès par code image : écran des images à la place du formulaire.
  kkTciAfficher(sb,SUPABASE_URL,SUPABASE_ANON_KEY);
}
async function terrainGrantAccess(){
  if(typeof kkLoginAlertCheck==='function')kkLoginAlertCheck(sb);
  document.getElementById('loginView').style.display='none';
  document.getElementById('appView').style.display='block';
  document.getElementById('whoAmI').textContent=(PROF.name||'')+(IS_DIRECTION?' · Direction':'');
  /* dossier de contrôle du PMS (pms.html) : direction et référent·e·s seulement, pas les comptes employé */
  const qPms=document.getElementById('qPms');if(qPms)qPms.style.display=IS_EMPLOYE?'none':'';
  /* affichette QR d'une pièce : dortoir = passage de surveillance enregistré ; sinon fiche de nettoyage */
  try{const qp=new URLSearchParams(location.search).get('piece');if(qp)setTimeout(async()=>{let dortoir=false;try{if(typeof dtOuvrirPiece==='function')dortoir=await dtOuvrirPiece(qp);}catch(e){}if(!dortoir&&typeof ntOuvrirPiece==='function')ntOuvrirPiece(qp);},0);}catch(e){}
  if(IS_DIRECTION&&!PROF.creche_id)dirCrecheInit();
  document.getElementById('hello').innerHTML='Bonjour '+esc(PROF.name||'')+' <small>Suivi de l\'enfant, registre d\'infirmerie, incidents et autorisation de médicament, en un tap.</small>';
}
/* Direction (aucune crèche rattachée) : choix de la crèche sur laquelle travaillent les tuiles.
   Le choix reste en mémoire de la page (PROF.creche_id) et dans sessionStorage ; rien n'est écrit sur la fiche. */
async function dirCrecheInit(){
  const box=document.getElementById('dirCrecheBox');if(!box)return;
  try{
    const{data,error}=await sb.from('creches').select('id,name').order('name');
    if(error)throw error;
    const l=data||[];if(!l.length)return;
    PROF.creche_dir=true;
    let mem='';try{mem=sessionStorage.getItem('kk_terrain_creche')||'';}catch(e){}
    if(l.some(c=>c.id===mem))PROF.creche_id=mem;
    box.innerHTML='<label for="dirCrecheSel"><i class="ti ti-building"></i> Crèche (direction)</label><select id="dirCrecheSel" onchange="dirCrecheChoisir(this.value)"><option value="">— Choisir une crèche —</option>'
      +l.map(c=>'<option value="'+esc(c.id)+'"'+(c.id===PROF.creche_id?' selected':'')+'>'+esc(c.name)+'</option>').join('')+'</select>';
    box.style.display='';
  }catch(e){console.error('[dirCrecheInit]',e);}
}
function dirCrecheChoisir(id){
  PROF.creche_id=id||null;
  try{if(id)sessionStorage.setItem('kk_terrain_creche',id);else sessionStorage.removeItem('kk_terrain_creche');}catch(e){}
  document.getElementById('suiviResult').innerHTML='';
}
// --- Portail MFA obligatoire (identique à infirmerie.html) ---
function mfaGateSwitchView(id){
  document.getElementById('appView').style.display='none';
  document.getElementById('loginView').style.display='block';
  document.getElementById('liFormBox').style.display='none';
  document.getElementById('mfaGateBox').style.display='block';
  ['mfaGateChallengeView','mfaGateEnrollView'].forEach(v=>{
    document.getElementById(v).style.display=(v===id)?'block':'none';
  });
}
async function mfaGateCheckAndProceed(){
  try{
    // Session ouverte par code image sur la tablette de la crèche : pas de code à 6 chiffres.
    if(await kkTciSessionActive(sb)){kkTciVerrouillageAuto(sb);await terrainGrantAccess();return;}
    /* Tablette de crèche : une session par mot de passe se verrouille aussi après 5 min d'inactivité. */
    if(await kkTciTabletteActive(sb))kkTciVerrouillageAuto(sb);
    const{data,error}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if(error)throw error;
    if(data.currentLevel==='aal2'){await terrainGrantAccess();return;}
    if(data.nextLevel==='aal2'){
      if(mfaIsTrusted()){await terrainGrantAccess();return;}
      mfaGateShowChallenge();return;
    }
    await mfaGateShowEnroll();
  }catch(e){
    console.error('[MFA Gate]',e);
    try{await sb.auth.signOut();}catch(_e){}
    showLoginView('Erreur de vérification de la double authentification. Réessayez.');
  }
}
function mfaGateShowChallenge(){
  document.getElementById('mfaGateCode').value='';
  document.getElementById('mfaGateChallengeErr').style.display='none';
  mfaGateSwitchView('mfaGateChallengeView');
  setTimeout(()=>{const el=document.getElementById('mfaGateCode');if(el)el.focus();},100);
}
let mfaGateFactorId=null;
async function mfaGateShowEnroll(){
  mfaGateSwitchView('mfaGateEnrollView');
  const err=document.getElementById('mfaGateEnrollErr');
  err.style.display='none';
  try{
    const{data:existing,error:listError}=await sb.auth.mfa.listFactors();
    if(listError)throw listError;
    const stale=(existing.all||[]).filter(f=>f.factor_type==='totp'&&f.status!=='verified');
    for(const f of stale){
      try{await sb.auth.mfa.unenroll({factorId:f.id});}catch(e){console.warn('Nettoyage facteur MFA périmé échoué :',e.message);}
    }
    const{data,error}=await sb.auth.mfa.enroll({factorType:'totp'});
    if(error)throw error;
    mfaGateFactorId=data.id;
    const qrEl=document.getElementById('mfaGateQr');
    qrEl.innerHTML='';
    await kkMfaQr(qrEl,data.totp);
    document.getElementById('mfaGateSecret').textContent=data.totp.secret;
    document.getElementById('mfaGateEnrollCode').value='';
  }catch(e){
    console.error('[MFA Gate enroll]',e);
    err.textContent="Erreur lors de la préparation de l'enrôlement : "+e.message;err.style.display='block';
  }
}
async function mfaGateVerifyChallenge(){
  const code=document.getElementById('mfaGateCode').value.trim();
  const err=document.getElementById('mfaGateChallengeErr');
  err.style.display='none';
  if(!/^\d{6}$/.test(code)){err.textContent='Le code doit contenir 6 chiffres.';err.style.display='block';return;}
  try{
    const{data:factors,error:listError}=await sb.auth.mfa.listFactors();
    if(listError)throw listError;
    const verified=(factors.totp||[])[0];
    if(!verified)throw new Error('Aucun facteur MFA vérifié trouvé sur ce compte.');
    const{data:ch,error:chErr}=await sb.auth.mfa.challenge({factorId:verified.id});
    if(chErr)throw chErr;
    const{error:vErr}=await sb.auth.mfa.verify({factorId:verified.id,challengeId:ch.id,code});
    if(vErr)throw vErr;
    mfaMarkTrusted();
    await terrainGrantAccess();
  }catch(e){
    err.textContent='Code invalide ou expiré : '+e.message;err.style.display='block';
  }
}
async function mfaGateConfirmEnroll(){
  const code=document.getElementById('mfaGateEnrollCode').value.trim();
  const err=document.getElementById('mfaGateEnrollErr');
  err.style.display='none';
  if(!/^\d{6}$/.test(code)){err.textContent='Le code doit contenir 6 chiffres.';err.style.display='block';return;}
  if(!mfaGateFactorId){err.textContent="Session d'enrôlement expirée, réessayez.";err.style.display='block';return;}
  try{
    const{data:ch,error:chErr}=await sb.auth.mfa.challenge({factorId:mfaGateFactorId});
    if(chErr)throw chErr;
    const{error:vErr}=await sb.auth.mfa.verify({factorId:mfaGateFactorId,challengeId:ch.id,code});
    if(vErr)throw vErr;
    mfaGateFactorId=null;
    await terrainGrantAccess();
  }catch(e){
    err.textContent='Code invalide ou expiré : '+e.message;err.style.display='block';
  }
}
async function mfaGateCancel(){
  if(mfaGateFactorId){try{await sb.auth.mfa.unenroll({factorId:mfaGateFactorId});}catch(e){console.warn('Nettoyage annulation MFA gate échoué :',e.message);}}
  mfaGateFactorId=null;
  try{await sb.auth.signOut();}catch(e){}
  showLoginView();
}
function togglePwdVisibility(inputId,btn){
  const input=document.getElementById(inputId);
  if(!input)return;
  const voir=input.type==='password';
  input.type=voir?'text':'password';
  const icon=btn.querySelector('i');
  if(icon){icon.classList.toggle('ti-eye',!voir);icon.classList.toggle('ti-eye-off',voir);}
  btn.setAttribute('aria-label',voir?'Masquer le mot de passe':'Afficher le mot de passe');
}
async function doLogin(){
  const e=document.getElementById('liMail').value.trim(),p=document.getElementById('liPwd').value;
  const {error}=await sb.auth.signInWithPassword({email:e,password:p});
  if(error){document.getElementById('liErr').textContent='Identifiants incorrects';return;}
  try{localStorage.removeItem(KK_TCI_FLAG);}catch(_e){}
  kkTciMailMarquer();
  location.reload();
}

/* ================= SUIVI DE L'ENFANT (kiosque) ================= */
async function openSuivi(){
  const box=document.getElementById('suiviResult');
  box.innerHTML='';
  if(!PROF.creche_id){
    // Direction : rattachée à aucune crèche en particulier (accès à toutes),
    // donc pas de redirection automatique possible sans ambiguïté.
    box.innerHTML='<div class="msg warn"><i class="ti ti-info-circle"></i> Choisissez d\'abord une crèche en haut de la page.</div>';
    return;
  }
  try{
    const{data,error}=await sb.from('kiosk_devices').select('*').eq('creche_id',PROF.creche_id).eq('active',true);
    if(error)throw error;
    const devices=data||[];
    if(!devices.length){
      box.innerHTML='<div class="msg warn"><i class="ti ti-alert-triangle"></i> Aucune tablette configurée pour votre crèche. Contactez la direction.</div>';
      return;
    }
    if(devices.length===1){
      location.href=suiviLinkFor(devices[0].token);
      return;
    }
    // Plusieurs tablettes actives pour cette crèche : on laisse choisir.
    box.innerHTML='<div class="devlist">'+devices.map(d=>
      '<div class="devrow" onclick="location.href=\''+esc(suiviLinkFor(d.token))+'\'"><b>'+esc(d.label||'Tablette sans nom')+'</b><i class="ti ti-chevron-right"></i></div>'
    ).join('')+'</div>';
  }catch(e){
    console.error('[openSuivi]',e);
    const msg=e.code==='42P01'
      ? 'Fonction indisponible pour le moment (contactez la direction).' : (e.message||'erreur inconnue');
    box.innerHTML='<div class="msg warn"><i class="ti ti-alert-triangle"></i> Impossible de charger les tablettes : '+esc(msg)+'</div>';
  }
}

/* ================= SIGNALER UN INCIDENT =================
   Formulaire de déclaration + liste des derniers incidents de SA crèche,
   sur la table Supabase `incidents` déjà utilisée par demandes.html
   (mêmes colonnes, même edge function notify-infirmerie pour les incidents
   graves). Pas de duplication du module complet : on ne reprend que ce
   dont un auxiliaire de terrain a besoin. */
const INC_TYPE_LABELS_T={comportement:'Incident comportemental',materiel:'Incident matériel',securite:'Sécurité des locaux',famille:'Relation avec une famille',repas_corps_etranger:'Repas MCM – Corps étranger (arête, os...)',repas_grammage:'Repas MCM – Grammage insuffisant',repas_livraison:'Repas MCM – Livraison (retard, livreur inadapté...)',autre:'Autre'};
const INC_TYPE_OPTS_ENFANT_T=[['comportement','Incident comportemental'],['materiel','Incident matériel'],['securite','Sécurité des locaux'],['famille','Relation avec une famille'],['autre','Autre']];
const INC_TYPE_OPTS_REPAS_T=[['repas_corps_etranger',"Repas MCM – Corps étranger (arête, os...)"],['repas_grammage','Repas MCM – Grammage insuffisant'],['repas_livraison','Repas MCM – Livraison (retard, livreur inadapté...)'],['repas_libre','Repas MCM – Autre (à préciser)']];
function incTypeSelectHtmlT(cat){
  const opts=cat==='repas'?INC_TYPE_OPTS_REPAS_T:INC_TYPE_OPTS_ENFANT_T;
  return opts.map(o=>'<option value="'+o[0]+'">'+esc(o[1])+'</option>').join('');
}
function toggleIncTypeLibreT(){
  const libre=document.getElementById('incType').value==='repas_libre';
  document.getElementById('incTypeLibreWrap').style.display=libre?'':'none';
}
async function dbInsertT(table,row){
  const{data,error}=await sb.from(table).insert(row).select().single();
  if(error){console.error('[dbInsertT]',table,error);return null;}
  return data;
}
async function callFnT(fn,body){
  try{
    /* Jeton de la session : la fonction identifie la personne (la clé anon seule est refusée). */
    const{data:{session}}=await sb.auth.getSession();
    const r=await fetch(SUPABASE_URL+'/functions/v1/'+fn,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+((session&&session.access_token)||SUPABASE_ANON_KEY)},body:JSON.stringify(body)});
    return r.ok;
  }catch(e){console.error('[callFnT]',fn,e);return false;}
}
let activeIncCategoryT='enfant',LAST_INCIDENTS_T=[];
function setIncCategoryT(cat,btn){
  activeIncCategoryT=cat;
  document.querySelectorAll('.inc-cat-t').forEach(function(b){b.classList.remove('on');b.classList.remove('btn-s');b.classList.add('btn-g');});
  btn.classList.add('on');btn.classList.remove('btn-g');btn.classList.add('btn-s');
  const sel=document.getElementById('incType');
  sel.innerHTML=incTypeSelectHtmlT(cat);
  sel.value=cat==='repas'?'repas_corps_etranger':'comportement';
  toggleIncTypeLibreT();
  document.getElementById('incSeverityWrap').style.display=cat==='repas'?'none':'';
  renderIncidentsTerrain(LAST_INCIDENTS_T);
}
async function openIncidentPanel(){
  if(!PROF.creche_id){
    // Direction sans crèche unique rattachée : pas de cloisonnement évident,
    // même logique que openSuivi() ci-dessus -> on renvoie vers demandes.html.
    document.getElementById('suiviResult').innerHTML='<div class="msg warn"><i class="ti ti-info-circle"></i> Choisissez d\'abord une crèche en haut de la page.</div>';
    return;
  }
  document.getElementById('incDate').value=new Date().toISOString().slice(0,10);
  document.getElementById('incTime').value=new Date().toTimeString().slice(0,5);
  ['incChild','incDesc','incActions','incTypeLibre'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('incReporter').value=PROF.name||'';
  document.getElementById('incSeverity').value='info';
  document.getElementById('ovIncident').classList.add('on');
  setIncCategoryT('enfant',document.getElementById('incCatEnfantBtn'));
  setupEnfantPickerT();
  chargerEnfantsIncidentT();
  loadIncidentsTerrain();
}
/* Liste des enfants de la crèche pour la fiche incident : recherche à la
   frappe ; un nom sans correspondance reste valide (saisie libre). */
let ENFANTS_INC_T=[];
function normT(t){return String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').trim();}
async function chargerEnfantsIncidentT(){
  ENFANTS_INC_T=[];
  /* Un employé ne lit pas `enfants` (RLS) : on passe par kk_enfants_noms(). */
  const{data,error}=await sb.rpc('kk_enfants_noms');
  if(error){console.error('[chargerEnfantsIncidentT]',error);return;}
  ENFANTS_INC_T=data||[];
}
function setupEnfantPickerT(){
  const inp=document.getElementById('incChild'),box=document.getElementById('incChildList');
  box.classList.remove('on');
  const dessine=function(){
    const q=normT(inp.value);
    const list=ENFANTS_INC_T.filter(function(e){return !q||normT(((e.prenom||'')+' '+(e.nom||''))).includes(q);}).slice(0,8);
    let html=list.map(function(e){return '<div data-nom="'+esc(((e.prenom||'')+' '+(e.nom||'')).trim())+'">'+esc(((e.prenom||'')+' '+(e.nom||'')).trim())+'</div>';}).join('');
    if(!list.length){
      html=inp.value.trim()?'<div class="libre" data-nom="'+esc(inp.value.trim())+'">Utiliser « '+esc(inp.value.trim())+' » (enfant hors liste)</div>'
        :'<div class="vide">Aucun enfant enregistré pour cette crèche.</div>';
    }
    box.innerHTML=html;box.classList.add('on');
  };
  inp.oninput=dessine;inp.onfocus=dessine;
  box.onclick=function(ev){
    const d=ev.target.closest('[data-nom]');if(!d)return;
    inp.value=d.dataset.nom;box.classList.remove('on');
  };
}
document.addEventListener('pointerdown',function(ev){
  if(!ev.target.closest('.cbx'))document.querySelectorAll('.cbx-list.on').forEach(function(b){b.classList.remove('on');});
});
function closeIncidentPanel(){document.getElementById('ovIncident').classList.remove('on');}
function isIncRepasT(i){return /^repas/i.test(i.type||'')||/^Repas MCM/i.test(i.type||'');}
async function loadIncidentsTerrain(){
  const box=document.getElementById('incidentListT');
  box.innerHTML='<div style="color:var(--muted);font-size:13px">Chargement…</div>';
  try{
    const{data,error}=await sb.from('incidents').select('*').eq('creche_id',PROF.creche_id).order('incident_date',{ascending:false}).order('incident_time',{ascending:false}).limit(20);
    if(error)throw error;
    LAST_INCIDENTS_T=data||[];
    renderIncidentsTerrain(LAST_INCIDENTS_T);
  }catch(e){
    console.error('[loadIncidentsTerrain]',e);
    box.innerHTML='<div class="msg warn" style="font-size:12.5px"><i class="ti ti-alert-triangle"></i> Impossible de charger les incidents.</div>';
  }
}
function renderIncidentsTerrain(fullList){
  const box=document.getElementById('incidentListT');
  const list=(fullList||[]).filter(function(i){return activeIncCategoryT==='repas'?isIncRepasT(i):!isIncRepasT(i);});
  if(!list.length){box.innerHTML='<div style="color:var(--muted);font-size:13px">Aucun incident déclaré pour l\'instant.</div>';return;}
  const si={grave:'🔴',leger:'🟠',info:'ℹ️'};
  const showSev=activeIncCategoryT!=='repas';
  box.innerHTML=list.map(function(i){
    const sev=i.severity||'info';
    const label=INC_TYPE_LABELS_T[i.type]||i.type||'';
    const childHtml=i.child_name?('<div style="font-size:12px;color:var(--violet);font-weight:600;margin-top:2px"><i class="ti ti-user" style="font-size:11px"></i> '+esc(i.child_name)+'</div>'):'';
    const statusHtml=i.treated?'<span style="font-size:11px;background:var(--green-l);color:var(--green);padding:2px 8px;border-radius:8px;font-weight:700">✅ Traité</span>':'<span style="font-size:11px;background:#FFF3D6;color:#8A6100;padding:2px 8px;border-radius:8px;font-weight:700">⏳ En cours</span>';
    return '<div class="inc-card '+esc(sev)+'">'
      +'<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">'
        +'<b style="font-size:13.5px">'+(showSev?(si[sev]||'ℹ️')+' ':'')+esc(label)+'</b>'
        +'<span style="font-size:11px;color:var(--muted);white-space:nowrap">'+esc(i.incident_date||'')+(i.incident_time?(' à '+esc(i.incident_time)):'')+'</span>'
      +'</div>'
      +childHtml
      +'<div style="font-size:13px;color:#555;margin-top:4px;line-height:1.4">'+esc(i.description||'—')+'</div>'
      +'<div style="margin-top:6px">'+statusHtml+'</div>'
    +'</div>';
  }).join('');
}
async function saveIncidentTerrain(){
  const desc=document.getElementById('incDesc').value.trim();
  if(!desc){toast('Description requise.',true);return;}
  let type=document.getElementById('incType').value;
  if(type==='repas_libre'){
    const libre=document.getElementById('incTypeLibre').value.trim();
    if(!libre){toast("Précisez le type d'incident repas MCM.",true);return;}
    type='Repas MCM – '+libre;
  }
  const row={
    creche_id:PROF.creche_id,
    child_name:document.getElementById('incChild').value.trim(),
    incident_date:document.getElementById('incDate').value,
    incident_time:document.getElementById('incTime').value||null,
    type:type,
    severity:activeIncCategoryT==='repas'?'info':document.getElementById('incSeverity').value,
    description:desc,
    actions:document.getElementById('incActions').value.trim(),
    reporter:document.getElementById('incReporter').value.trim(),
    treated:false
  };
  const saved=await dbInsertT('incidents',row);
  if(!saved){toast('Erreur lors de l\'enregistrement.',true);return;}
  // Alerte immediate a la direction et a la referente si l'incident est grave
  // (meme edge function que demandes.html, aucun detail/nom transmis par courriel).
  if(saved.severity==='grave'){
    await callFnT('notify-infirmerie',{creche_id:saved.creche_id,motif:'grave',date:saved.incident_date,heure:saved.incident_time,source:'incident'});
    toast('Incident enregistré. Direction et directeur/trice technique alertées.');
  }else{
    toast('Incident enregistré.');
  }
  closeIncidentPanel();
}

/* ================= EVENEMENTS ================= */
async function motDePasseOublie(){
  const err=document.getElementById('liErr'),e=(document.getElementById('liMail').value||'').trim();
  if(!e){err.style.color='var(--red)';err.textContent='Saisissez d\'abord votre adresse e-mail.';return;}
  err.style.color='var(--muted)';err.textContent='Envoi en cours…';
  try{await sb.auth.resetPasswordForEmail(e,{redirectTo:window.location.origin+window.location.pathname});}catch(x){}
  err.textContent='Si cette adresse est connue, un lien pour choisir un nouveau mot de passe vient d\'être envoyé.';
}
window.motDePasseOublie=motDePasseOublie;
document.getElementById('btnLogin').onclick=doLogin;
document.getElementById('liPwd').addEventListener('keydown',e=>{if(e.key==='Enter')doLogin();});
document.getElementById('btnLogout').onclick=()=>kkTciDeconnecter(sb);
/* Actualiser l'application : vide les caches du service worker (scripts, styles) et recharge la page.
   La session et le lien de la tablette (localStorage) ne sont pas touchés. */
async function kkActualiser(){
  const b=document.getElementById('btnActualiser');
  if(b){b.disabled=true;b.style.opacity='.5';}
  try{
    if('serviceWorker' in navigator){
      const regs=await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r=>r.update().catch(()=>{})));
    }
    if(window.caches){const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)));}
  }catch(_e){}
  location.reload();
}
document.getElementById('btnActualiser').onclick=kkActualiser;
document.getElementById('qSuivi').onclick=openSuivi;
document.getElementById('qIncident').onclick=openIncidentPanel;

boot();
