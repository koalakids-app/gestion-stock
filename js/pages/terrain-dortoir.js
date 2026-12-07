/* ================================================================
   ACCÈS TERRAIN — Surveillance du dortoir
   Tant qu'au moins un enfant est dans le dortoir, l'équipe contrôle le
   dortoir toutes les 15 minutes et le note. Un seul contrôle couvre tous les
   enfants présents. Un seul dortoir par crèche.
   Tables dortoir_presence (couché -> réveillé) et dortoir_controle
   (sql/dortoir_surveillance.sql, à appliquer à la main, une partie à la fois).
   Le minuteur se recalcule depuis la base : fermer la page ne perd rien.
   Chargé après terrain.js (utilise sb, ME, PROF, esc, toast) ; dtDemarrer()
   est appelée par terrainGrantAccess().
   ================================================================ */
const DT_PAS=15*60000;          /* un contrôle toutes les 15 minutes */
const DT_PREALERTE=2*60000;     /* orange à 2 minutes de l'échéance */
const DT_JOURS=['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
let DT_ENFANTS=[],DT_PRES=[],DT_CTRL=[],DT_ABSENT=false,DT_ERR='',DT_REQ=0,DT_ENVOI=false,
    DT_LOCK=null,DT_AUDIO=null,DT_DERBIP=0,DT_CONF={},DT_CLOTURE=null,DT_ACTIF=false,DT_PRET=false;

/* ---------- petits utilitaires ---------- */
function dtJourDe(t){
  const d=new Date(t);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function dtHeure(t){const d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}
function dtDateFr(iso){const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(iso||'');return m?m[3]+'/'+m[2]+'/'+m[1]:(iso||'');}
function dtJourNom(iso){return DT_JOURS[new Date(iso+'T12:00:00').getDay()]||'';}
function dtMmSs(ms){
  const s=Math.max(0,Math.ceil(ms/1000));
  return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
}
/* prénom + initiale du nom (minimisation : pas de nom complet à l'écran) */
function dtNom(id){
  const e=DT_ENFANTS.find(x=>x.id===id);
  if(!e)return 'Enfant';
  const n=String(e.nom||'').trim();
  return e.prenom+(n?' '+n.charAt(0).toUpperCase()+'.':'');
}
function dtEnfantsNomComplet(e){return e.prenom+(e.nom?' '+String(e.nom).trim().charAt(0).toUpperCase()+'.':'');}

/* ---------- état du dortoir (calculé depuis la base) ---------- */
function dtOuverts(){return DT_PRES.filter(p=>!p.sort_a);}
/* Début de l'occupation en cours : on fusionne les séjours qui se chevauchent
   (un séjour ouvert court jusqu'à maintenant) et on prend le début du dernier bloc. */
function dtDebutOccupation(now){
  const iv=DT_PRES.map(p=>[new Date(p.entre_a).getTime(),p.sort_a?new Date(p.sort_a).getTime():now])
    .sort((a,b)=>a[0]-b[0]);
  let cur=null;
  iv.forEach(function(x){
    if(cur&&x[0]<=cur[1])cur[1]=Math.max(cur[1],x[1]);
    else cur=[x[0],x[1]];
  });
  return cur?cur[0]:now;
}
function dtEtat(){
  const now=Date.now(),ouverts=dtOuverts();
  if(!ouverts.length)return{occupe:false,n:0,now:now};
  const debut=dtDebutOccupation(now);
  const dernier=DT_CTRL[0]?new Date(DT_CTRL[0].fait_a).getTime():0;
  const ref=Math.max(debut,dernier),due=ref+DT_PAS;
  return{occupe:true,n:ouverts.length,now:now,ref:ref,due:due,restant:due-now,premier:ref===debut&&ref>dernier};
}

/* ---------- chargement ---------- */
async function dtCharger(){
  if(!PROF||!PROF.creche_id)return;
  const req=++DT_REQ;
  try{
    const depuis=new Date(Date.now()-8*864e5).toISOString();
    const[p,c,e]=await Promise.all([
      sb.from('dortoir_presence').select('id,enfant_id,entre_a,entre_par,entre_par_user,sort_a,created_at')
        .eq('creche_id',PROF.creche_id).or('sort_a.is.null,entre_a.gte.'+depuis)
        .order('entre_a',{ascending:false}).limit(500),
      sb.from('dortoir_controle').select('id,fait_a,du_a,retard_min,nb_enfants,anomalie,observation,cloture,fait_par')
        .eq('creche_id',PROF.creche_id).gte('fait_a',depuis).order('fait_a',{ascending:false}).limit(600),
      DT_ENFANTS.length?Promise.resolve({data:DT_ENFANTS}):sb.rpc('kk_enfants_noms')
    ]);
    if(req!==DT_REQ)return;
    if(p.error)throw p.error;
    if(c.error)throw c.error;
    DT_ABSENT=false;DT_ERR='';
    DT_PRES=p.data||[];DT_CTRL=c.data||[];
    if(!e.error&&e.data&&e.data.length)DT_ENFANTS=e.data;
  }catch(err){
    if(req!==DT_REQ)return;
    console.error('[dtCharger]',err);
    DT_ABSENT=/PGRST205|42P01/.test(String(err&&(err.code||err.message)));
    DT_ERR=DT_ABSENT?'':String((err&&err.message)||'erreur inconnue');
  }
}

/* ---------- affichage ---------- */
function dtOuvrir(){
  if(!PROF.creche_id){
    document.getElementById('suiviResult').innerHTML='<div class="msg warn"><i class="ti ti-info-circle"></i> La direction gère plusieurs crèches : la surveillance du dortoir se fait depuis l’Accès terrain d’un compte de crèche.</div>';
    return;
  }
  dtAudio();
  document.getElementById('ovDortoir').classList.add('on');
  document.getElementById('dtFiltre').value='';
  dtRender();
  dtCharger().then(function(){dtRender();});
}
function dtFermer(){document.getElementById('ovDortoir').classList.remove('on');}

function dtRender(){
  const box=document.getElementById('dtContenu');if(!box)return;
  const msg=document.getElementById('dtMsg');
  if(DT_ABSENT){msg.innerHTML='<div class="msg warn"><i class="ti ti-alert-triangle"></i> Le registre de surveillance du dortoir n’est pas encore installé (contactez la direction).</div>';box.style.display='none';return;}
  msg.innerHTML=DT_ERR?'<div class="msg warn"><i class="ti ti-alert-triangle"></i> Chargement impossible : '+esc(DT_ERR)+'</div>':'';
  box.style.display='';
  dtMajBandeau(dtEtat());
  dtRenderDans();dtRenderAcoucher();dtRenderHisto();
}
function dtMajBandeau(et){
  const b=document.getElementById('dtBandeau'),t=document.getElementById('dtTexte'),
        c=document.getElementById('dtCompte'),btn=document.getElementById('dtBtnCtrl');
  if(!b)return;
  if(!et.occupe){
    b.className='dt-bandeau vide';
    t.textContent='Dortoir vide';
    c.textContent='Aucun contrôle à faire';
    btn.style.display='none';
    return;
  }
  const retard=et.restant<=0,bientot=!retard&&et.restant<=DT_PREALERTE;
  b.className='dt-bandeau '+(retard?'retard':bientot?'bientot':'ok');
  t.textContent=et.n+' enfant'+(et.n>1?'s':'')+' dans le dortoir';
  c.textContent=retard
    ?'⚠ Contrôle en retard de '+Math.floor(-et.restant/60000)+' min — à faire maintenant'
    :'Prochain contrôle dans '+dtMmSs(et.restant)+' (à '+dtHeure(et.due)+')';
  btn.style.display='';
}
function dtMajTuile(et){
  const q=document.getElementById('qDortoir'),s=document.getElementById('qDortoirEtat');
  if(!q||!s)return;
  if(!et.occupe){s.textContent='contrôle toutes les 15 min tant qu’un enfant y dort';q.classList.remove('retard');return;}
  const retard=et.restant<=0;
  q.classList.toggle('retard',retard);
  s.textContent=et.n+' enfant'+(et.n>1?'s':'')+' · '+(retard?'CONTRÔLE EN RETARD':'contrôle dans '+Math.ceil(et.restant/60000)+' min');
}
function dtRenderDans(){
  const box=document.getElementById('dtDans'),o=dtOuverts().sort((a,b)=>new Date(a.entre_a)-new Date(b.entre_a));
  const dernierId=o.length===1?o[0].id:null;
  if(!o.length){box.innerHTML='';return;}
  box.innerHTML='<div class="nt-titre">Dans le dortoir</div>'+o.map(function(p){
    const conf=DT_CONF[p.id]&&Date.now()-DT_CONF[p.id]<5000;
    const annulable=p.entre_par_user===ME.id&&Date.now()-new Date(p.created_at).getTime()<15*60000;
    return '<div class="tc-ligne"><div class="tc-nom">'+esc(dtNom(p.enfant_id))
      +'<small>couché à '+dtHeure(p.entre_a)+(p.entre_par?' · '+esc(p.entre_par):'')+'</small></div>'
      +(annulable?'<button type="button" class="dt-annul" onclick="dtAnnulerCouche(\''+p.id+'\')" title="Couché par erreur">Annuler</button>':'')
      +'<button type="button" class="btn '+(conf?'btn-p':'')+'" onclick="dtReveil(\''+p.id+'\')">'
      +(conf?'Confirmer ?':(dernierId===p.id?'Réveillé (dernier)':'Réveillé'))+'</button></div>';
  }).join('');
}
function dtRenderAcoucher(){
  const box=document.getElementById('dtAcoucher');if(!box)return;
  const q=(document.getElementById('dtFiltre').value||'').trim().toLowerCase();
  const dedans=new Set(dtOuverts().map(p=>p.enfant_id));
  const l=DT_ENFANTS.filter(e=>!dedans.has(e.id)&&(!q||(e.prenom+' '+e.nom).toLowerCase().includes(q)));
  if(!DT_ENFANTS.length){box.innerHTML='<div class="msg">Aucun enfant à afficher.</div>';return;}
  if(!l.length){box.innerHTML='<div class="msg">Aucun enfant trouvé.</div>';return;}
  box.innerHTML=l.map(e=>'<button type="button" class="dt-enfant" onclick="dtCoucher(\''+e.id+'\')"><i class="ti ti-moon"></i> '+esc(dtEnfantsNomComplet(e))+'</button>').join('');
}
function dtRenderHisto(){
  const box=document.getElementById('dtHisto');
  const auj=dtJourDe(Date.now());
  const duJour=DT_CTRL.filter(c=>dtJourDe(c.fait_a)===auj).sort((a,b)=>new Date(a.fait_a)-new Date(b.fait_a));
  let html='<div class="nt-titre">Contrôles d’aujourd’hui</div>';
  html+=duJour.length?duJour.map(dtLigneCtrl).join(''):'<div class="nt-hist"><small>Aucun contrôle pour l’instant.</small></div>';
  const avant=DT_CTRL.filter(c=>dtJourDe(c.fait_a)!==auj);
  if(avant.length){
    const jours=[...new Set(avant.map(c=>dtJourDe(c.fait_a)))];
    html+='<details style="margin-top:8px"><summary style="cursor:pointer;font-size:13px;font-weight:700;color:var(--violet)">Jours précédents</summary>'
      +jours.map(function(j){
        const l=avant.filter(c=>dtJourDe(c.fait_a)===j).sort((a,b)=>new Date(a.fait_a)-new Date(b.fait_a));
        const retards=l.filter(c=>c.retard_min>0),anom=l.filter(c=>c.anomalie);
        const maxR=retards.reduce((m,c)=>Math.max(m,c.retard_min),0);
        return '<details class="nt-hist"><summary><b>'+esc(dtJourNom(j)+' '+dtDateFr(j))+'</b> · '+l.length+' contrôle'+(l.length>1?'s':'')
          +(retards.length?' · <span style="color:#B4530F">'+retards.length+' en retard (max '+maxR+' min)</span>':'')
          +(anom.length?' · <span style="color:var(--red)">'+anom.length+' anomalie'+(anom.length>1?'s':'')+'</span>':'')
          +'</summary>'+l.map(dtLigneCtrl).join('')+'</details>';
      }).join('')+'</details>';
  }
  box.innerHTML=html;
}
function dtLigneCtrl(c){
  return '<div class="nt-hist"><b>'+dtHeure(c.fait_a)+'</b> · '
    +(c.cloture?'dortoir vide (clôture)':c.nb_enfants+' enfant'+(c.nb_enfants>1?'s':''))
    +(c.retard_min>0?' <span class="nt-b todo">retard '+c.retard_min+' min</span>':'')
    +(c.anomalie?' <span class="nt-b" style="background:var(--red-l);color:var(--red)">⚠ anomalie</span>':'')
    +'<small>visa : '+esc(c.fait_par||'non renseigné')+(c.observation?' · '+esc(c.observation):'')+'</small></div>';
}

/* ---------- entrées et sorties des enfants ---------- */
async function dtCoucher(id){
  if(DT_ENVOI)return;DT_ENVOI=true;
  try{
    const{data,error}=await sb.from('dortoir_presence').insert({creche_id:PROF.creche_id,enfant_id:id,entre_a:new Date().toISOString(),entre_par:PROF.name||null}).select();
    if(error){
      if(error.code==='23505')toast('Cet enfant est déjà dans le dortoir.',true);else throw error;
    }else if(!data||!data.length)throw new Error('refusé');
    else toast(dtNom(id)+' est couché·e : contrôle toutes les 15 min.');
  }catch(e){
    console.error('[dtCoucher]',e);
    toast('Enregistrement impossible : '+((e&&e.message)||'droits insuffisants'),true);
  }finally{DT_ENVOI=false;}
  await dtCharger();dtRender();dtTick();
}
async function dtAnnulerCouche(id){
  if(DT_ENVOI)return;DT_ENVOI=true;
  try{
    const{data,error}=await sb.from('dortoir_presence').delete().eq('id',id).select();
    if(error||!data||!data.length)throw error||new Error('refusé');
    toast('Entrée annulée.');
  }catch(e){
    console.error('[dtAnnulerCouche]',e);
    toast('Annulation impossible : '+((e&&e.message)||'droits insuffisants'),true);
  }finally{DT_ENVOI=false;}
  await dtCharger();dtRender();dtTick();
}
async function dtReveil(id){
  if(DT_ENVOI)return;
  /* deux appuis : évite de sortir un enfant par erreur */
  if(!(DT_CONF[id]&&Date.now()-DT_CONF[id]<5000)){
    DT_CONF[id]=Date.now();dtRenderDans();
    setTimeout(dtRenderDans,5200);
    return;
  }
  delete DT_CONF[id];
  const ouverts=dtOuverts();
  if(ouverts.length===1&&ouverts[0].id===id){   /* dernier enfant : contrôle de clôture */
    DT_CLOTURE=id;dtOuvrirCtrl(true);return;
  }
  await dtSortir(id);
  await dtCharger();dtRender();dtTick();
}
async function dtSortir(id){
  const{data,error}=await sb.from('dortoir_presence')
    .update({sort_a:new Date().toISOString(),sort_par:PROF.name||null,sort_par_user:ME.id}).eq('id',id).is('sort_a',null).select();
  if(error||!data||!data.length)throw error||new Error('refusé');
}

/* ---------- saisie d'un contrôle ---------- */
function dtOuvrirCtrl(cloture){
  const o=dtOuverts();
  if(!cloture&&!o.length){toast('Aucun enfant dans le dortoir.',true);return;}
  document.getElementById('dtCtrlTitre').textContent=cloture?'Dernier enfant réveillé : clôture':'Contrôle du dortoir';
  document.getElementById('dtCtrlInfo').textContent=cloture
    ?'Vérifiez que le dortoir est vide : ce contrôle ferme la surveillance.'
    :o.map(p=>dtNom(p.enfant_id)).join(', ')+' ('+o.length+' enfant'+(o.length>1?'s':'')+')';
  document.getElementById('dtAnom').checked=false;
  document.getElementById('dtObs').value='';
  document.getElementById('dtObsLib').textContent='Observation (obligatoire en cas d’anomalie)';
  document.getElementById('dtPar').value=PROF.name||'';
  dtCtrlAlerte('');
  document.getElementById('ovDortoirCtrl').classList.add('on');
}
function dtFermerCtrl(){DT_CLOTURE=null;document.getElementById('ovDortoirCtrl').classList.remove('on');}
function dtCtrlAlerte(m){
  const e=document.getElementById('dtErr');
  if(e){e.textContent=m||'';e.style.display=m?'':'none';}
  if(m)toast(m,true);
}
async function dtValiderCtrl(){
  if(DT_ENVOI)return;
  dtCtrlAlerte('');
  const anom=document.getElementById('dtAnom').checked,
        obs=document.getElementById('dtObs').value.trim(),
        par=document.getElementById('dtPar').value.trim(),
        cloture=!!DT_CLOTURE;
  if(!par){dtCtrlAlerte('Indiquez le visa (qui a fait le contrôle).');return;}
  if(anom&&!obs){document.getElementById('dtObs').focus();dtCtrlAlerte('Anomalie : indiquez l’observation.');return;}
  const et=dtEtat(),o=dtOuverts();
  if(!cloture&&!et.occupe){dtCtrlAlerte('Le dortoir est vide : rien à contrôler.');return;}
  DT_ENVOI=true;
  try{
    const now=Date.now();
    if(cloture)await dtSortir(DT_CLOTURE);   /* l'enfant sort, puis le contrôle de clôture est noté */
    const ligne={
      creche_id:PROF.creche_id,fait_a:new Date(now).toISOString(),
      du_a:et.occupe?new Date(et.due).toISOString():null,
      retard_min:et.occupe?Math.max(0,Math.floor((now-et.due)/60000)):0,
      nb_enfants:cloture?0:o.length,
      enfants_ids:cloture?[]:o.map(p=>p.enfant_id),
      anomalie:anom,observation:obs||null,cloture:cloture,fait_par:par
    };
    const{data,error}=await sb.from('dortoir_controle').insert(ligne).select();
    if(error||!data||!data.length)throw error||new Error('refusé');
    DT_DERBIP=0;
    toast(cloture?'Dortoir vide : surveillance terminée.':'Contrôle enregistré.');
    dtFermerCtrl();
  }catch(err){
    console.error('[dtValiderCtrl]',err);
    dtCtrlAlerte('Enregistrement impossible : '+((err&&err.message)||'droits insuffisants'));
  }finally{DT_ENVOI=false;}
  await dtCharger();dtRender();dtTick();
}

/* ---------- minuteur, rappel sonore, écran allumé ---------- */
function dtAudio(){
  try{
    if(!DT_AUDIO){const C=window.AudioContext||window.webkitAudioContext;if(C)DT_AUDIO=new C();}
    if(DT_AUDIO&&DT_AUDIO.state==='suspended')DT_AUDIO.resume();
  }catch(e){}
}
function dtBip(){
  try{
    if(navigator.vibrate)navigator.vibrate([300,150,300]);
    dtAudio();
    if(!DT_AUDIO||DT_AUDIO.state!=='running')return;
    for(let i=0;i<3;i++){
      const t=DT_AUDIO.currentTime+i*.35,o=DT_AUDIO.createOscillator(),g=DT_AUDIO.createGain();
      o.type='sine';o.frequency.value=880;
      g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.4,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.25);
      o.connect(g);g.connect(DT_AUDIO.destination);o.start(t);o.stop(t+.3);
    }
  }catch(e){}
}
async function dtVeille(occupe){
  try{
    if(occupe&&!DT_LOCK&&navigator.wakeLock&&document.visibilityState==='visible'){
      DT_LOCK=await navigator.wakeLock.request('screen');
      DT_LOCK.addEventListener('release',function(){DT_LOCK=null;});
    }else if(!occupe&&DT_LOCK){await DT_LOCK.release();DT_LOCK=null;}
  }catch(e){DT_LOCK=null;}
}
function dtTick(){
  if(!DT_ACTIF||DT_ABSENT)return;
  const et=dtEtat();
  dtMajTuile(et);
  if(document.getElementById('ovDortoir').classList.contains('on'))dtMajBandeau(et);
  dtVeille(et.occupe);
  if(et.occupe&&et.restant<=0&&Date.now()-DT_DERBIP>=60000){DT_DERBIP=Date.now();dtBip();}   /* à l'échéance, puis chaque minute */
  if(!et.occupe)DT_DERBIP=0;
}
/* Appelée une fois la session ouverte (terrainGrantAccess). */
function dtDemarrer(){
  if(DT_PRET||!PROF||!PROF.creche_id)return;
  DT_PRET=true;DT_ACTIF=true;
  document.addEventListener('pointerdown',dtAudio,{passive:true});
  document.addEventListener('visibilitychange',function(){
    if(document.visibilityState==='visible'){dtCharger().then(function(){dtTick();if(document.getElementById('ovDortoir').classList.contains('on'))dtRender();});}
  });
  dtCharger().then(function(){dtTick();});
  setInterval(dtTick,1000);
  /* synchronisation avec les autres tablettes de la crèche */
  setInterval(function(){
    if(document.visibilityState!=='visible'||DT_ENVOI)return;
    dtCharger().then(function(){if(document.getElementById('ovDortoir').classList.contains('on'))dtRender();});
  },60000);
}

document.getElementById('qDortoir').onclick=dtOuvrir;
