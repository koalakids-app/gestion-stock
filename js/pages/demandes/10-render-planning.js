
// ── RENDER PLANNING ──
async function renderPlanning(){
  if(typeof pcCharger==='function'&&!window._pcCharge)await pcCharger();
  const ws=weekStart();const semaine=ipDateToLocalISO(ws);
  const fmt=d=>d.toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit'});
  const days5=Array.from({length:5},(_,i)=>{const d=new Date(ws);d.setDate(ws.getDate()+i);return d;});
  document.getElementById('week-label').textContent=fmt(days5[0])+' – '+fmt(days5[4])+' (S'+hebdoNumSemaine(days5[0])+')';
  const iAmCoord=currentProfile?.role==='direction';
  const userId=currentProfile?.id||currentUser?.id||'dir';
  const coord=getCoordRef();
  const addBtn=document.getElementById('planning-add-btn');
  const refLabel=document.getElementById('planning-ref-label');
  const refSelect=document.getElementById('planning-ref-select');
  const topBadge=document.getElementById('planning-top-badge');
  const coordBadge=document.getElementById('planning-coord-badge');
  const coordAdd=document.getElementById('planning-coord-add-btn');
  const coordLabel=document.getElementById('planning-coord-label');
  const coordSelect=document.getElementById('planning-coord-select');
  const importBtn=document.getElementById('planning-import-btn');
  const gridMine=document.getElementById('planning-grid-mine');
  const gridOther=document.getElementById('planning-grid-other');
  if(iAmCoord){
    if(addBtn)addBtn.style.display='none';
    if(importBtn)importBtn.style.display='none';
    if(refLabel)refLabel.style.display='none';
    if(refSelect){refSelect.style.display='';
      if(refSelect.options.length<=1||refSelect.getAttribute('data-mode')==='referent'){
        refSelect.setAttribute('data-mode','direction');
        const refs=cacheReferents.filter(r=>r.role==='referent');
        refSelect.innerHTML='<option value="">-- Choisir un/une directeur/trice technique --</option>'+refs.map(r=>'<option value="'+r.id+'">'+r.name+'</option>').join('');
      }
    }
    if(topBadge){topBadge.textContent='👁 Lecture seule';topBadge.style.background='#f0f0f5';topBadge.style.color='#888';}
    const selectedId=refSelect?.value;
    if(gridMine){
      if(!selectedId)gridMine.innerHTML='<div style="text-align:center;padding:2rem;color:#bbb;font-size:13px">Sélectionnez un/une directeur/trice technique</div>';
      else{if(!_syncSilencieuse)gridMine.innerHTML='<div style="padding:1rem;text-align:center;color:#bbb;font-size:12px">Chargement…</div>';
        const evs=await planningLoad(selectedId,semaine);gridMine.innerHTML=getPlanningGrid(evs,selectedId,semaine,false);}
    }
    // Bloc du bas : tout compte direction peut choisir de voir/éditer SON propre planning,
    // ou de consulter (lecture seule) celui d'un autre membre de la direction (ex. le coordinateur
    // principal). Ceci corrige le cas où un autre compte "direction" (ex. Andy Janin, Cyril Gabriel)
    // ne voyait jamais que son propre planning et jamais celui du coordinateur.
    const dirAccounts=cacheReferents.filter(r=>r.role==='direction');
    if(coordSelect){
      coordSelect.style.display=dirAccounts.length>1?'':'none';
      if(coordLabel)coordLabel.textContent=dirAccounts.length>1?'Planning direction':'Planning du coordinateur';
      const opts=dirAccounts.map(r=>'<option value="'+r.id+'">'+r.name+(r.id===currentProfile.id?' (moi)':'')+'</option>').join('');
      if(coordSelect.options.length<=1||coordSelect.getAttribute('data-count')!=String(dirAccounts.length)){
        coordSelect.innerHTML=opts;
        coordSelect.value=currentProfile.id;
        coordSelect.setAttribute('data-count',String(dirAccounts.length));
      }
    }
    const viewedCoordId=(coordSelect&&coordSelect.value)||currentProfile.id;
    const viewedCoord=dirAccounts.find(r=>r.id===viewedCoordId)||currentProfile;
    const isOwnCoordPlanning=viewedCoordId===currentProfile.id;
    if(coordBadge){
      if(isOwnCoordPlanning){coordBadge.textContent='✏️ Modifiable';coordBadge.style.background='var(--koala-light)';coordBadge.style.color='var(--koala)';}
      else{coordBadge.textContent='👁 Lecture seule';coordBadge.style.background='#f0f0f5';coordBadge.style.color='#888';}
    }
    if(coordAdd)coordAdd.style.display=isOwnCoordPlanning?'':'none';
    if(gridOther){
      if(!viewedCoord)gridOther.innerHTML='<div style="text-align:center;padding:2rem;color:#bbb;font-size:13px">—</div>';
      else{if(!_syncSilencieuse)gridOther.innerHTML='<div style="padding:1rem;text-align:center;color:#bbb;font-size:12px">Chargement…</div>';
        const cEvs=await planningLoad(viewedCoord.id,semaine);gridOther.innerHTML=getPlanningGridSimple(cEvs,isOwnCoordPlanning?viewedCoord.id:null,semaine,viewedCoord.creche_id,viewedCoord.id);}
    }
  }else{
    if(!userId||userId==='dir'){setTimeout(()=>renderPlanning(),500);return;}
    // Un/une directeur/trice technique peut consulter (lecture seule) le planning des autres
    // directeurs/trices de l'organisation ; par défaut c'est le sien, modifiable.
    const autresDir=cacheReferents.filter(r=>r.role==='referent'&&r.id!==userId);
    if(refSelect){
      if(autresDir.length){
        refSelect.style.display='';
        if(refSelect.getAttribute('data-mode')!=='referent'||refSelect.getAttribute('data-count')!=String(autresDir.length)){
          refSelect.innerHTML='<option value="'+userId+'">'+(currentProfile?.name||'Mon planning')+' (moi)</option>'+autresDir.map(r=>'<option value="'+r.id+'">'+r.name+'</option>').join('');
          refSelect.value=userId;
          refSelect.setAttribute('data-mode','referent');
          refSelect.setAttribute('data-count',String(autresDir.length));
        }
      }else refSelect.style.display='none';
    }
    const vuId=(refSelect&&refSelect.style.display!=='none'&&refSelect.value)||userId;
    const monPlanning=vuId===userId;
    if(addBtn)addBtn.style.display=monPlanning?'':'none';
    if(importBtn)importBtn.style.display=monPlanning?'':'none';
    if(refLabel){refLabel.style.display=(refSelect&&refSelect.style.display!=='none')?'none':'';refLabel.textContent=currentProfile?.name||'Mon planning';}
    if(topBadge){
      if(monPlanning){topBadge.textContent='✏️ Modifiable';topBadge.style.background='var(--koala-light)';topBadge.style.color='var(--koala)';}
      else{topBadge.textContent='👁 Lecture seule';topBadge.style.background='#f0f0f5';topBadge.style.color='#888';}
    }
    if(gridMine){if(!_syncSilencieuse)gridMine.innerHTML='<div style="padding:1rem;text-align:center;color:#bbb;font-size:12px">Chargement…</div>';
      const evs=await planningLoad(vuId,semaine);gridMine.innerHTML=getPlanningGrid(evs,vuId,semaine,monPlanning);}
    if(coordBadge){coordBadge.textContent='👁 Lecture seule';coordBadge.style.background='#f0f0f5';coordBadge.style.color='#888';}
    if(coordAdd)coordAdd.style.display='none';
    if(gridOther){
      if(!coord)gridOther.innerHTML='<div style="text-align:center;padding:2rem;color:#bbb;font-size:13px">Coordinateur non disponible</div>';
      else{if(!_syncSilencieuse)gridOther.innerHTML='<div style="padding:1rem;text-align:center;color:#bbb;font-size:12px">Chargement…</div>';
        const cEvs=await planningLoad(coord.id,semaine);gridOther.innerHTML=getPlanningGridSimple(cEvs,null,semaine,coord.creche_id,coord.id);}
    }
  }
  await renderPlanningEquipe();
}

// Direction : choisir un/une directeur/trice technique affiche aussi le planning équipe de sa crèche.
async function planningRefChange(){
  const ref=cacheReferents.find(r=>r.id===document.getElementById('planning-ref-select')?.value);
  const peSel=document.getElementById('pe-creche-select');
  if(isDirection&&ref&&ref.creche_id&&peSel){
    if(peSel.options.length<=1)peSel.innerHTML='<option value="">-- Choisir une crèche --</option>'+cacheCreches.map(c=>'<option value="'+c.id+'">'+c.name+'</option>').join('');
    peSel.value=ref.creche_id;
  }
  await renderPlanning();
}

// ── PLANNING ÉQUIPE (toutes les salariées d'une crèche, importé depuis Excel) ──
let _peCache={};
async function peLoad(crecheId,semaineDate){
  const k=crecheId+'_'+semaineDate;
  if(_peCache[k])return _peCache[k];
  const{data,error}=await sb.from('planning_equipe').select('*').eq('creche_id',crecheId).eq('semaine',semaineDate);
  if(error){console.error('[PlanningEquipe]',error.message);return[];}
  _peCache[k]=data||[];return _peCache[k];
}
function peInvalidate(crecheId,semaineDate){delete _peCache[crecheId+'_'+semaineDate];}
function peInvalidateAll(crecheId){
  Object.keys(_peCache).forEach(k=>{if(k.startsWith(crecheId+'_'))delete _peCache[k];});
}

// ── SYNCHRONISATION AVEC LE PLANNING INDIVIDUEL DE LA DIRECTRICE TECHNIQUE ──
// Comme lors d'un import Excel/PDF : toute personne du planning équipe qui
// correspond à la directrice technique titulaire de la crèche voit aussi son
// planning individuel (table "planning", celui affiché en haut de l'onglet
// et sur collaborateur.html) mis à jour automatiquement.
function peFindReferentIdForPrenom(crecheId,prenom,silent){
  const target=ipNormStr(prenom);
  if(!target)return null;
  // Clé de rapprochement, par ordre de priorité : le prénom réglé explicitement sur
  // la fiche directeur technique (referents.planning_nom — l'équivalent, pour ce
  // module, du prénom qu'on choisissait déjà lors d'un import Excel/PDF), sinon
  // celui de la fiche employé liée (employes.planning_nom, cf.
  // sql/collaborateurs_planning_nom.sql), sinon le nom de la fiche referents.
  const ref=(cacheReferents||[]).find(r=>{
    if(r.creche_id!==crecheId)return false;
    if(r.planning_nom)return ipNormStr(r.planning_nom)===target;
    const emp=r.employe_id?(cacheEmployes||[]).find(e=>e.id===r.employe_id):null;
    if(emp&&emp.planning_nom)return ipNormStr(emp.planning_nom)===target;
    if(!r.name)return false;
    // Tolère "Prénom Nom" comme "Nom Prénom" : on compare à chaque mot du nom complet.
    return String(r.name).trim().split(/\s+/).some(w=>ipNormStr(w)===target);
  });
  if(!ref&&!silent)console.warn('[PlanningEquipe] Aucun directeur/trice technique de cette crèche ne correspond au prénom "'+prenom+'" — son planning individuel ne sera pas mis à jour. Vérifiez l\'Annuaire des directeurs/trices techniques (ou employes.planning_nom en cas d\'homonymie).');
  return ref?ref.id:null;
}
async function peSyncReferentPlanning(crecheId,semaine,jour,prenom,ev){
  const referentId=peFindReferentIdForPrenom(crecheId,prenom);
  if(!referentId)return;
  await sb.from('planning').delete().eq('referent_id',referentId).eq('semaine',semaine).eq('jour',jour).is('slot',null);
  await planningSave(referentId,semaine,{
    day:jour,slot:null,type:ev.type||'presence',label:ev.label||prenom,lieu:ev.lieu||null,
    hdebut:ev.hdebut||null,hfin:ev.hfin||null,pause:ev.pause||null,detachType:'',detachDesc:'',multi:true
  });
  planningInvalidate(referentId,semaine);
}
async function peUnsyncReferentPlanning(crecheId,semaine,jour,prenom){
  const referentId=peFindReferentIdForPrenom(crecheId,prenom);
  if(!referentId)return;
  await sb.from('planning').delete().eq('referent_id',referentId).eq('semaine',semaine).eq('jour',jour).is('slot',null);
  planningInvalidate(referentId,semaine);
}

// Comme lors d'un import Excel/PDF, où l'on choisissait explicitement le prénom de la
// directrice technique dans le fichier : ce réglage (referents.planning_nom) permet
// de fiabiliser le rapprochement automatique quand le prénom du planning équipe ne
// correspond pas exactement au nom de sa fiche.
let _peRefNomTargetId=null;
function peRenderRefNomRow(crecheId,editable){
  const row=document.getElementById('pe-ref-nom-row');
  if(!row)return;
  const ref=editable?(cacheReferents||[]).find(r=>r.creche_id===crecheId):null;
  if(!ref){row.style.display='none';_peRefNomTargetId=null;return;}
  _peRefNomTargetId=ref.id;
  document.getElementById('pe-ref-nom-label').textContent='Prénom de '+ref.name+' dans ce planning :';
  document.getElementById('pe-ref-nom-input').value=ref.planning_nom||'';
  document.getElementById('pe-ref-nom-input').placeholder=ref.name?String(ref.name).trim().split(/\s+/)[0]:'';
  row.style.display='flex';
}
async function peSaveRefPlanningNom(){
  if(!_peRefNomTargetId)return;
  const val=document.getElementById('pe-ref-nom-input').value.trim();
  const ok=await dbUpdate('referents',_peRefNomTargetId,{planning_nom:val||null});
  if(!ok){showBanner('Erreur lors de l\'enregistrement.','error');return;}
  const ref=(cacheReferents||[]).find(r=>r.id===_peRefNomTargetId);
  if(ref)ref.planning_nom=val||null;
  showBanner('Prénom enregistré ✅');
}

// Répercute sur le planning individuel du directeur technique les créneaux déjà présents
// dans Planning équipe cette semaine — utile quand ils ont été ajoutés avant que le
// rapprochement (nom de la fiche, ou pe-ref-nom-input) ne soit correctement réglé.
async function peResyncWeek(){
  if(!_peCurCrecheId||!_peCurSemaine)return;
  const btn=document.getElementById('pe-resync-btn');
  if(btn){btn.disabled=true;btn.innerHTML='<i class="ti ti-loader"></i> Resynchronisation…';}
  const rows=await peLoad(_peCurCrecheId,_peCurSemaine);
  let nb=0;
  for(const r of rows){
    if(peFindReferentIdForPrenom(_peCurCrecheId,r.prenom)){
      await peSyncReferentPlanning(_peCurCrecheId,_peCurSemaine,r.jour,r.prenom,{type:r.type,label:r.label||r.prenom,lieu:r.lieu,hdebut:r.hdebut,hfin:r.hfin,pause:r.pause});
      nb++;
    }
  }
  if(btn){btn.disabled=false;btn.innerHTML='<i class="ti ti-refresh"></i> Resynchroniser';}
  if(nb)await renderPlanning();
  showBanner(nb?nb+' créneau(x) répercuté(s) sur le planning individuel ✅':'Aucun créneau de cette semaine ne correspond à un/une directeur/trice technique connu.',nb?undefined:'error');
}

// ── ÉDITION D'UNE CASE DU TABLEAU ÉQUIPE (remplace/ajoute/supprime un nom sur un créneau) ──
let _peEditCtx=null; // {eventId|null, creneauLabel, jour, crecheId, semaine}

// Remplit la liste déroulante des prénoms en conservant la sélection courante.
function peRemplirPrenoms(noms,selection,selectId){
  const sel=document.getElementById(selectId||'pe-edit-prenom');
  if(!sel)return;
  const liste=[...new Set(noms)].filter(Boolean)
    .sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));
  sel.innerHTML='<option value="">-- Choisir --</option>'
    +liste.map(n=>'<option value="'+escHtml(n)+'">'+escHtml(n)+'</option>').join('')
    +'<option value="__autre__">Autre (saisir)…</option>';
  if(selection&&liste.includes(selection))sel.value=selection;
  return liste;
}

async function peOpenCellEdit(eventId,creneauLabel,jourStr,crecheId,semaine){
  const jour=parseInt(jourStr);
  _peEditCtx={eventId:eventId||null,creneauLabel,jour,crecheId,semaine};

  const cached=_peCache[crecheId+'_'+semaine]||[];
  const ev=eventId?cached.find(r=>r.id===eventId):null;
  const courant=ev?ev.prenom:'';

  // Liste immédiate : les prénoms présents dans la semaine affichée.
  peRemplirPrenoms(cached.map(r=>r.prenom).concat(courant?[courant]:[]),courant);

  document.getElementById('pe-edit-prenom-autre').value='';
  document.getElementById('pe-edit-prenom-autre').style.display='none';
  document.getElementById('pe-edit-creneau-label').textContent=creneauLabel+' — '+DAYS[jour];
  if(eventId){
    document.getElementById('pe-edit-title').textContent='Modifier le créneau';
    document.getElementById('pe-edit-delete-btn').style.display='';
  }else{
    document.getElementById('pe-edit-title').textContent='Ajouter sur ce créneau';
    document.getElementById('pe-edit-delete-btn').style.display='none';
  }
  peAbsInit(ev);
  document.getElementById('modal-pe-edit-wrap').classList.add('open');

  // Puis on élargit : la semaine affichée ne contient que les personnes déjà
  // planifiées CETTE semaine-là. Quelqu'un qui n'y travaille pas (congés,
  // arrivée en cours de mois, semaine encore vide) en était absent et devenait
  // impossible à ajouter autrement qu'en le retapant via « Autre ».
  // On y ajoute donc tous les prénoms connus de la crèche, toutes semaines
  // confondues, ainsi que les directrices techniques qui y sont rattachées.
  try{
    const connus=(typeof spPrenomsConnus==='function')?await spPrenomsConnus(crecheId):[];
    const refs=(cacheReferents||[])
      .filter(r=>r.creche_id===crecheId&&r.name&&r.role!=='employe')
      .map(r=>String(r.name).trim().split(/\s+/)[0]);
    // La modale a pu être refermée pendant la requête.
    if(!_peEditCtx||_peEditCtx.crecheId!==crecheId||_peEditCtx.semaine!==semaine)return;
    const sel=document.getElementById('pe-edit-prenom');
    const choixActuel=sel?sel.value:'';
    peRemplirPrenoms(
      cached.map(r=>r.prenom).concat(connus,refs,courant?[courant]:[]),
      (choixActuel&&choixActuel!=='__autre__')?choixActuel:courant
    );
    if(choixActuel==='__autre__'&&sel)sel.value='__autre__';
    peAbsRemplir(connus.concat(refs));
  }catch(e){console.error('[PlanningEquipe] liste prénoms',e);}
}

function peOnPrenomChange(){
  const v=document.getElementById('pe-edit-prenom').value;
  document.getElementById('pe-edit-prenom-autre').style.display=v==='__autre__'?'':'none';
}

async function peSaveCellEdit(){
  if(!_peEditCtx)return;
  const sel=document.getElementById('pe-edit-prenom').value;
  const prenom=sel==='__autre__'?document.getElementById('pe-edit-prenom-autre').value.trim():sel;
  if(!prenom){alert('Choisissez ou saisissez un prénom.');return;}

  const{eventId,creneauLabel,jour,crecheId,semaine}=_peEditCtx;
  if(eventId&&!peAbsValider(prenom))return;
  const creneau=ipParseCreneauLabel(creneauLabel);
  const prevRow=eventId?(_peCache[crecheId+'_'+semaine]||[]).find(r=>r.id===eventId):null;
  const prevPrenom=prevRow?prevRow.prenom:null;
  const btn=document.querySelector('#modal-pe-edit-wrap .btn-primary');
  if(btn){btn.disabled=true;btn.innerHTML='<i class="ti ti-loader"></i> Enregistrement…';}

  let error;
  if(eventId){
    ({error}=await sb.from('planning_equipe').update({prenom}).eq('id',eventId));
  }else{
    ({error}=await sb.from('planning_equipe').insert({
      creche_id:crecheId,prenom,semaine,jour,type:'presence',label:prenom,
      lieu:null,hdebut:creneau?.hdebut||null,hfin:creneau?.hfin||null,pause:creneau?.pause||null,
      creneau_label:creneauLabel
    }));
  }

  if(btn){btn.disabled=false;btn.innerHTML='<i class="ti ti-check"></i> Enregistrer';}
  if(error){console.error('[PlanningEquipe] edit:',error.message);showBanner('Erreur lors de l\'enregistrement.','error');return;}

  if(prevPrenom&&prevPrenom!==prenom)await peUnsyncReferentPlanning(crecheId,semaine,jour,prevPrenom);
  await peSyncReferentPlanning(crecheId,semaine,jour,prenom,{
    type:'presence',label:prenom,lieu:null,hdebut:creneau?.hdebut||null,hfin:creneau?.hfin||null,pause:creneau?.pause||null
  });

  let msg=prenom+' enregistré(e) ✅';
  if(eventId){
    try{msg=(await peAbsAppliquer(crecheId,semaine,jour,prevPrenom,prenom,eventId))||msg;}
    catch(e){console.error('[PlanningEquipe] absence:',e);showBanner('Absence / remplacement non enregistré : '+(e.message||e),'error');}
  }
  peInvalidate(crecheId,semaine);
  closeModal('modal-pe-edit-wrap');
  await renderPlanning();
  showBanner(msg);
}

// ── ABSENCE, REMPLACEMENT ET HEURES SUPPLÉMENTAIRES (directement dans la case du planning) ──
// Une absence garde la ligne (type 'absent' / 'conge', créneau affiché grisé, hors effectifs).
// Le remplacement est soit une pro libre ce jour-là (nouvelle ligne sur le même créneau, colonne
// remplace_prenom), soit une pro déjà présente qui allonge sa journée (heures supplémentaires :
// son horaire change, l'horaire d'origine est gardé dans creneau_label_initial pour être rétabli).
// sql/planning_equipe_absence_remplacement.sql, à appliquer à la main.
const PE_ABS_MOTIFS={arret:'Arrêt maladie',enfant_malade:'Enfant malade',conge:'Congé',autre:'Absence'};
function peHM(t){const m=/^(\d{1,2}):(\d{2})/.exec(String(t||''));return m?parseInt(m[1],10)*60+parseInt(m[2],10):null;}
function peMinToHM(m){return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
function peRowSegs(r){
  const s=peCreneauSegments(r.creneau_label);if(s)return s;
  const d0=peHM(r.hdebut),d1=peHM(r.hfin);if(d0===null||d1===null||d1<=d0)return null;
  const pz=String(r.pause||'').split('-'),p0=peHM(pz[0]),p1=peHM(pz[1]);
  return(p0!==null&&p1!==null&&p0>d0&&p1<d1&&p1>p0)?[[d0,p0],[p1,d1]]:[[d0,d1]];
}
function peSegsTotal(s){return s.reduce((a,x)=>a+x[1]-x[0],0);}
// Même pause que la personne, début / fin élargis.
function peSegsEtendus(segs,debut,fin){
  if(segs.length>=2){const p0=segs[0][1],p1=segs[1][0];if(debut<p0&&fin>p1)return[[debut,p0],[p1,fin]];}
  return[[debut,fin]];
}
function peSegsLabel(s){return s.map(x=>peFmtHeure(x[0])+'-'+peFmtHeure(x[1])).join('/');}
function peSegsChamps(s){
  return{creneau_label:peSegsLabel(s),hdebut:peMinToHM(s[0][0]),hfin:peMinToHM(s[s.length-1][1]),
    pause:s.length>1?peMinToHM(s[0][1])+'-'+peMinToHM(s[1][0]):null};
}
function peAbsRowCourante(){
  if(!_peEditCtx||!_peEditCtx.eventId)return null;
  return(_peCache[_peEditCtx.crecheId+'_'+_peEditCtx.semaine]||[]).find(r=>r.id===_peEditCtx.eventId)||null;
}
// Lignes de remplacement rattachées à une personne absente ce jour-là.
function peAbsRemplacements(rows,jour,idAbsente,prenoms){
  return rows.filter(r=>r.jour===jour&&r.id!==idAbsente&&r.remplace_prenom&&prenoms.includes(r.remplace_prenom));
}
function peAbsInit(ev){
  const wrap=document.getElementById('pe-abs-wrap');if(!wrap)return;
  const ok=!!ev&&(!ev.type||['presence','absent','conge'].includes(ev.type));
  wrap.style.display=ok?'':'none';
  if(!ok)return;
  const absent=ev.type==='absent'||ev.type==='conge';
  document.getElementById('pe-abs-statut').value=absent?(ev.absence_motif||(ev.type==='conge'?'conge':'autre')):'';
  document.getElementById('pe-abs-rempl-autre').value='';
  peAbsRemplir([],true);
  peAbsChange();
}
function peAbsChange(){
  const st=document.getElementById('pe-abs-statut').value;
  document.getElementById('pe-abs-rempl-wrap').style.display=st?'':'none';
  if(st)peAbsRemplChange();
}
// Remplit la liste des remplaçantes : pros déjà présentes ce jour (heures supplémentaires) puis
// personnes sans horaire ce jour-là. Garde le choix en cours si on la remplit une 2e fois.
function peAbsRemplir(extraNoms,premier){
  const row=peAbsRowCourante();const sel=document.getElementById('pe-abs-rempl');
  if(!row||!sel)return;
  const{crecheId,semaine,jour}=_peEditCtx;
  const rows=_peCache[crecheId+'_'+semaine]||[];
  const duJour=rows.filter(r=>r.jour===jour&&r.id!==row.id);
  const dejaRempl=peAbsRemplacements(rows,jour,row.id,[row.prenom]);
  const memo=premier?'':sel.value;
  const presentes=duJour.filter(r=>(!r.type||r.type==='presence')&&r.creneau_label&&(!r.remplace_prenom||r.remplace_prenom===row.prenom)&&!(dejaRempl.includes(r)&&!r.creneau_label_initial));
  const pris=new Set(duJour.map(r=>ipNormStr(r.prenom)));pris.add(ipNormStr(row.prenom));
  const libres=[...new Set(rows.map(r=>r.prenom).concat(extraNoms||[]).filter(Boolean))]
    .filter(n=>!pris.has(ipNormStr(n))||dejaRempl.some(r=>r.prenom===n&&!r.creneau_label_initial))
    .sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));
  const lib=r=>{const sg=peRowSegs(r);return escHtml(r.prenom)+(sg?' — présent(e) '+peFmtHeure(sg[0][0])+' → '+peFmtHeure(sg[sg.length-1][1]):'');};
  sel.innerHTML='<option value="">Personne (créneau non couvert)</option>'
    +(presentes.length?'<optgroup label="Déjà présent(e) ce jour — heures supplémentaires">'+presentes.map(r=>'<option value="p:'+escHtml(r.prenom)+'">'+lib(r)+'</option>').join('')+'</optgroup>':'')
    +(libres.length?'<optgroup label="Sans horaire ce jour-là">'+libres.map(n=>'<option value="n:'+escHtml(n)+'">'+escHtml(n)+'</option>').join('')+'</optgroup>':'')
    +'<option value="__autre__">Autre (saisir)…</option>';
  let val=memo;
  if(!val&&dejaRempl.length){const r=dejaRempl[0];val=(r.creneau_label_initial?'p:':'n:')+r.prenom;}
  if(val&&[...sel.options].some(o=>o.value===val))sel.value=val;
  if(premier)peAbsRemplChange(true);
}
function peAbsBase(nom){
  const{crecheId,semaine,jour}=_peEditCtx;
  const r=(_peCache[crecheId+'_'+semaine]||[]).find(x=>x.jour===jour&&ipNormStr(x.prenom)===ipNormStr(nom));
  if(!r)return null;
  // Horaire d'origine : celui d'avant les heures supplémentaires déjà saisies.
  return peCreneauSegments(r.creneau_label_initial)||peRowSegs(r);
}
function peAbsRemplChange(garder){
  const v=document.getElementById('pe-abs-rempl').value;
  document.getElementById('pe-abs-rempl-autre-wrap').style.display=v==='__autre__'?'':'none';
  const box=document.getElementById('pe-abs-hsup-wrap');
  if(!v.startsWith('p:')){box.style.display='none';return;}
  const nom=v.slice(2),base=peAbsBase(nom),row=peAbsRowCourante();
  const absSegs=row?peRowSegs(row):null;
  if(!base){box.style.display='none';return;}
  document.getElementById('pe-abs-hsup-nom').textContent=nom;
  const{crecheId,semaine,jour}=_peEditCtx;
  const sa=(_peCache[crecheId+'_'+semaine]||[]).find(x=>x.jour===jour&&x.prenom===nom);
  const deja=sa&&sa.creneau_label_initial&&sa.remplace_prenom===(row&&row.prenom);
  let d,f;
  if(deja){const cur=peRowSegs(sa);d=cur[0][0];f=cur[cur.length-1][1];}
  else{
    d=base[0][0];f=base[base.length-1][1];
    if(absSegs){d=Math.min(d,absSegs[0][0]);f=Math.max(f,absSegs[absSegs.length-1][1]);}
  }
  document.getElementById('pe-abs-hdebut').value=peMinToHM(d);
  document.getElementById('pe-abs-hfin').value=peMinToHM(f);
  box.style.display='';
  peAbsHsupCalc();
}
function peAbsHsupCalc(){
  const v=document.getElementById('pe-abs-rempl').value;
  const info=document.getElementById('pe-abs-hsup-info');
  if(!v.startsWith('p:'))return;
  const base=peAbsBase(v.slice(2));if(!base)return;
  const d=peHM(document.getElementById('pe-abs-hdebut').value),f=peHM(document.getElementById('pe-abs-hfin').value);
  if(d===null||f===null||f<=d){info.textContent='Renseignez un début et une fin cohérents.';return;}
  const ext=peSegsEtendus(base,d,f),extra=peSegsTotal(ext)-peSegsTotal(base);
  info.innerHTML='Horaire d\'origine : '+peFmtHeure(base[0][0])+' → '+peFmtHeure(base[base.length-1][1])+' ('+peFmtDuree(peSegsTotal(base))+').<br><strong>'
    +(extra>0?'+'+peFmtDuree(extra)+' d\'heures supplémentaires':'Aucune heure supplémentaire')+'</strong>';
}
function peAbsValider(prenom){
  const wrap=document.getElementById('pe-abs-wrap');
  if(!wrap||wrap.style.display==='none')return true;
  const st=document.getElementById('pe-abs-statut').value;
  if(!st)return true;
  const v=document.getElementById('pe-abs-rempl').value;
  if(v==='__autre__'&&!document.getElementById('pe-abs-rempl-autre').value.trim()){alert('Saisissez le prénom de la remplaçante, ou choisissez « Personne ».');return false;}
  if(v&&ipNormStr(v==='__autre__'?document.getElementById('pe-abs-rempl-autre').value:v.slice(2))===ipNormStr(prenom)){alert('La personne absente ne peut pas se remplacer elle-même.');return false;}
  if(v.startsWith('p:')){
    const d=peHM(document.getElementById('pe-abs-hdebut').value),f=peHM(document.getElementById('pe-abs-hfin').value);
    if(d===null||f===null||f<=d){alert('Renseignez un début et une fin cohérents pour les heures supplémentaires.');return false;}
  }
  return true;
}
async function peAbsAppliquer(crecheId,semaine,jour,prevPrenom,prenom,eventId){
  const wrap=document.getElementById('pe-abs-wrap');
  if(!wrap||wrap.style.display==='none')return null;
  const statut=document.getElementById('pe-abs-statut').value;
  const choix=statut?document.getElementById('pe-abs-rempl').value:'';
  const cache=_peCache[crecheId+'_'+semaine]||[];
  const row=cache.find(r=>r.id===eventId);if(!row)return null;
  const anciens=peAbsRemplacements(cache,jour,eventId,[prevPrenom,prenom].filter(Boolean));
  const etaitAbsent=row.type==='absent'||row.type==='conge';
  if(!statut&&!etaitAbsent&&!anciens.length)return null;
  const check=async(q)=>{const{error}=await q;if(error)throw error;};
  const champsRow=r=>({type:'presence',label:r.prenom,lieu:r.lieu||null,hdebut:r.hdebut||null,hfin:r.hfin||null,pause:r.pause||null});

  // 1) Défaire l'éventuel remplacement précédent (horaire d'origine rétabli, ou ligne retirée).
  for(const a of anciens){
    if(a.creneau_label_initial){
      const sg=peCreneauSegments(a.creneau_label_initial);
      const ch=sg?peSegsChamps(sg):{creneau_label:a.creneau_label_initial};
      await check(sb.from('planning_equipe').update(Object.assign({},ch,{remplace_prenom:null,heures_sup_min:null,creneau_label_initial:null})).eq('id',a.id));
      await peSyncReferentPlanning(crecheId,semaine,jour,a.prenom,champsRow(Object.assign({},a,ch)));
    }else{
      await check(sb.from('planning_equipe').delete().eq('id',a.id));
      await peUnsyncReferentPlanning(crecheId,semaine,jour,a.prenom);
    }
  }

  // 2) Statut de la personne
  if(!statut){
    await check(sb.from('planning_equipe').update({type:'presence',absence_motif:null}).eq('id',eventId));
    await peSyncReferentPlanning(crecheId,semaine,jour,prenom,champsRow(row));
    return prenom+' est de nouveau présent(e) ✅';
  }
  await check(sb.from('planning_equipe').update({type:statut==='conge'?'conge':'absent',absence_motif:statut}).eq('id',eventId));
  await peSyncReferentPlanning(crecheId,semaine,jour,prenom,{type:statut==='conge'?'conge':'absent',label:PE_ABS_MOTIFS[statut],hdebut:null,hfin:null,pause:null});
  if(!choix)return prenom+' : '+PE_ABS_MOTIFS[statut].toLowerCase()+' enregistré(e) — créneau non couvert ⚠';

  // 3) Remplacement
  const nom=choix==='__autre__'?document.getElementById('pe-abs-rempl-autre').value.trim():choix.slice(2);
  const{data:fresh,error:eF}=await sb.from('planning_equipe').select('*').eq('creche_id',crecheId).eq('semaine',semaine).eq('jour',jour);
  if(eF)throw eF;
  const hers=(fresh||[]).find(r=>ipNormStr(r.prenom)===ipNormStr(nom)&&r.id!==eventId);
  if(hers){
    if(hers.type&&hers.type!=='presence')return prenom+' enregistré(e), mais '+nom+' n\'est pas disponible ce jour-là ⚠';
    const base=peRowSegs(hers);
    if(!base)return prenom+' enregistré(e), mais l\'horaire de '+nom+' est illisible ⚠';
    const absSegs=peRowSegs(row);
    let d=base[0][0],f=base[base.length-1][1];
    if(choix.startsWith('p:')){d=peHM(document.getElementById('pe-abs-hdebut').value);f=peHM(document.getElementById('pe-abs-hfin').value);}
    else if(absSegs){d=Math.min(d,absSegs[0][0]);f=Math.max(f,absSegs[absSegs.length-1][1]);}
    const ext=peSegsEtendus(base,d,f),extra=peSegsTotal(ext)-peSegsTotal(base);
    const ch=peSegsChamps(ext);
    await check(sb.from('planning_equipe').update(Object.assign({},ch,{remplace_prenom:prenom,creneau_label_initial:hers.creneau_label||peSegsLabel(base),heures_sup_min:extra>0?extra:null})).eq('id',hers.id));
    await peSyncReferentPlanning(crecheId,semaine,jour,hers.prenom,champsRow(Object.assign({},hers,ch)));
    return prenom+' absent(e) — '+nom+' la remplace'+(extra>0?' (+'+peFmtDuree(extra)+' d\'heures sup.)':'')+' ✅';
  }
  await check(sb.from('planning_equipe').upsert({
    creche_id:crecheId,prenom:nom,semaine,jour,type:'presence',label:nom,lieu:null,
    hdebut:row.hdebut||null,hfin:row.hfin||null,pause:row.pause||null,creneau_label:row.creneau_label,remplace_prenom:prenom
  },{onConflict:'creche_id,prenom,semaine,jour'}));
  await peSyncReferentPlanning(crecheId,semaine,jour,nom,{type:'presence',label:nom,lieu:null,hdebut:row.hdebut||null,hfin:row.hfin||null,pause:row.pause||null});
  return prenom+' absent(e) — '+nom+' la remplace ✅';
}

async function peDeleteCellEdit(){
  if(!_peEditCtx||!_peEditCtx.eventId)return;
  if(!confirm('Retirer cette personne de ce créneau ?'))return;
  const{eventId,jour,crecheId,semaine}=_peEditCtx;
  const removedRow=(_peCache[crecheId+'_'+semaine]||[]).find(r=>r.id===eventId);
  const{error}=await sb.from('planning_equipe').delete().eq('id',eventId);
  if(error){console.error('[PlanningEquipe] delete:',error.message);showBanner('Erreur lors de la suppression.','error');return;}
  if(removedRow)await peUnsyncReferentPlanning(crecheId,semaine,jour,removedRow.prenom);
  peInvalidate(crecheId,semaine);
  closeModal('modal-pe-edit-wrap');
  await renderPlanning();
  showBanner('Créneau libéré ✅');
}

// ── CRÉATION MANUELLE D'UN CRÉNEAU (construire le planning à la main, sans import) ──
function peTimeToLabel(hhmm){return String(hhmm||'').replace(':','h');}

async function peOpenNewCreneau(){
  if(!_peCurCrecheId||!_peCurEditable)return;
  const joursWrap=document.getElementById('pe-nc-jours');
  joursWrap.innerHTML=DAYS.map((d,i)=>'<label style="display:flex;align-items:center;gap:4px;font-size:12px;background:#F5F4FA;border-radius:8px;padding:5px 9px;cursor:pointer"><input type="checkbox" class="pe-nc-jour-cb" value="'+i+'"> '+d+'</label>').join('');
  document.getElementById('pe-nc-hdebut').value='08:00';
  document.getElementById('pe-nc-hfin').value='18:00';
  document.getElementById('pe-nc-pause-toggle').checked=false;
  document.getElementById('pe-nc-pause-wrap').style.display='none';
  document.getElementById('pe-nc-pause-debut').value='12:30';
  document.getElementById('pe-nc-pause-fin').value='14:00';
  document.getElementById('pe-nc-prenom-autre').value='';
  document.getElementById('pe-nc-prenom-autre').style.display='none';

  const cached=_peCache[_peCurCrecheId+'_'+_peCurSemaine]||[];
  peRemplirPrenoms(cached.map(r=>r.prenom),'','pe-nc-prenom');
  document.getElementById('modal-pe-new-creneau-wrap').classList.add('open');

  try{
    const connus=(typeof spPrenomsConnus==='function')?await spPrenomsConnus(_peCurCrecheId):[];
    const refs=(cacheReferents||[]).filter(r=>r.creche_id===_peCurCrecheId&&r.name).map(r=>String(r.name).trim().split(/\s+/)[0]);
    if(!document.getElementById('modal-pe-new-creneau-wrap').classList.contains('open'))return;
    peRemplirPrenoms(cached.map(r=>r.prenom).concat(connus,refs),'','pe-nc-prenom');
  }catch(e){console.error('[PlanningEquipe] liste prénoms',e);}
}

function peNcTogglePause(){
  document.getElementById('pe-nc-pause-wrap').style.display=document.getElementById('pe-nc-pause-toggle').checked?'flex':'none';
}
function peNcOnPrenomChange(){
  const v=document.getElementById('pe-nc-prenom').value;
  document.getElementById('pe-nc-prenom-autre').style.display=v==='__autre__'?'':'none';
}

async function peSaveNewCreneau(){
  if(!_peCurCrecheId||!_peCurSemaine)return;
  const jours=[...document.querySelectorAll('.pe-nc-jour-cb:checked')].map(cb=>parseInt(cb.value,10));
  if(!jours.length){alert('Choisissez au moins un jour.');return;}
  const hdebut=document.getElementById('pe-nc-hdebut').value;
  const hfin=document.getElementById('pe-nc-hfin').value;
  if(!hdebut||!hfin){alert('Renseignez les heures de début et de fin.');return;}
  const avecPause=document.getElementById('pe-nc-pause-toggle').checked;
  const pauseDebut=document.getElementById('pe-nc-pause-debut').value;
  const pauseFin=document.getElementById('pe-nc-pause-fin').value;
  if(avecPause&&(!pauseDebut||!pauseFin)){alert('Renseignez la plage de pause, ou décochez-la.');return;}
  const sel=document.getElementById('pe-nc-prenom').value;
  const prenom=sel==='__autre__'?document.getElementById('pe-nc-prenom-autre').value.trim():sel;
  if(!prenom){alert('Choisissez ou saisissez un prénom.');return;}

  const creneauLabel=avecPause
    ?peTimeToLabel(hdebut)+'-'+peTimeToLabel(pauseDebut)+'/'+peTimeToLabel(pauseFin)+'-'+peTimeToLabel(hfin)
    :peTimeToLabel(hdebut)+'-'+peTimeToLabel(hfin);
  const pause=avecPause?(pauseDebut+'-'+pauseFin):null;

  const btn=document.querySelector('#modal-pe-new-creneau-wrap .btn-primary');
  if(btn){btn.disabled=true;btn.innerHTML='<i class="ti ti-loader"></i> Enregistrement…';}
  const rowsToInsert=jours.map(jour=>({
    creche_id:_peCurCrecheId,prenom,semaine:_peCurSemaine,jour,type:'presence',label:prenom,
    lieu:null,hdebut,hfin,pause,creneau_label:creneauLabel
  }));
  // upsert : une seule ligne par (salarié, semaine, jour) — un créneau existant est remplacé
  const{error}=await sb.from('planning_equipe').upsert(rowsToInsert,{onConflict:'creche_id,prenom,semaine,jour'});
  if(btn){btn.disabled=false;btn.innerHTML='<i class="ti ti-check"></i> Ajouter';}
  if(error){console.error('[PlanningEquipe] new:',error.message);showBanner('Erreur lors de l\'enregistrement : '+error.message,'error');return;}

  for(const jour of jours){
    await peSyncReferentPlanning(_peCurCrecheId,_peCurSemaine,jour,prenom,{type:'presence',label:prenom,lieu:null,hdebut,hfin,pause});
  }

  peInvalidate(_peCurCrecheId,_peCurSemaine);
  closeModal('modal-pe-new-creneau-wrap');
  await renderPlanning();
  showBanner('Créneau ajouté ✅');
}

// ── DUPLICATION D'UN JOUR VERS D'AUTRES JOURS (même semaine) ──
let _peDupDaySource=null;
function peOpenDuplicateDay(dayIndex){
  if(!_peCurCrecheId||!_peCurEditable)return;
  _peDupDaySource=dayIndex;
  document.getElementById('pe-dup-day-sub').textContent='Copier le contenu du '+DAYS[dayIndex]+' vers :';
  const wrap=document.getElementById('pe-dup-day-targets');
  wrap.innerHTML=DAYS.map((d,i)=>i===dayIndex?'':'<label style="display:flex;align-items:center;gap:4px;font-size:12px;background:#F5F4FA;border-radius:8px;padding:5px 9px;cursor:pointer"><input type="checkbox" class="pe-dup-day-cb" value="'+i+'"> '+d+'</label>').join('');
  document.getElementById('pe-dup-day-replace').checked=true;
  document.getElementById('modal-pe-dup-day-wrap').classList.add('open');
}
async function peSaveDuplicateDay(){
  if(_peDupDaySource==null||!_peCurCrecheId||!_peCurSemaine)return;
  const targets=[...document.querySelectorAll('.pe-dup-day-cb:checked')].map(cb=>parseInt(cb.value,10));
  if(!targets.length){alert('Choisissez au moins un jour de destination.');return;}
  const replace=document.getElementById('pe-dup-day-replace').checked;

  const btn=document.querySelector('#modal-pe-dup-day-wrap .btn-primary');
  if(btn){btn.disabled=true;btn.innerHTML='<i class="ti ti-loader"></i> Duplication…';}

  const cached=await peLoad(_peCurCrecheId,_peCurSemaine);
  const sourceRows=cached.filter(r=>r.jour===_peDupDaySource);
  if(!sourceRows.length){
    if(btn){btn.disabled=false;btn.innerHTML='<i class="ti ti-check"></i> Dupliquer';}
    showBanner('Aucun créneau à dupliquer sur ce jour.','error');
    return;
  }

  if(replace){
    const oldTargetRows=cached.filter(r=>targets.includes(r.jour));
    const{error:errDel}=await sb.from('planning_equipe').delete().eq('creche_id',_peCurCrecheId).eq('semaine',_peCurSemaine).in('jour',targets);
    if(errDel){console.error('[PlanningEquipe] dup day del:',errDel.message);showBanner('Erreur lors du remplacement.','error');if(btn){btn.disabled=false;btn.innerHTML='<i class="ti ti-check"></i> Dupliquer';}return;}
    for(const r of oldTargetRows)await peUnsyncReferentPlanning(_peCurCrecheId,_peCurSemaine,r.jour,r.prenom);
  }

  const rowsToInsert=[];
  targets.forEach(jour=>sourceRows.forEach(r=>rowsToInsert.push({
    creche_id:_peCurCrecheId,prenom:r.prenom,semaine:_peCurSemaine,jour,type:r.type||'presence',label:r.label||r.prenom,
    lieu:r.lieu||null,hdebut:r.hdebut||null,hfin:r.hfin||null,pause:r.pause||null,creneau_label:r.creneau_label||null
  })));
  const{error}=await sb.from('planning_equipe').insert(rowsToInsert);
  if(btn){btn.disabled=false;btn.innerHTML='<i class="ti ti-check"></i> Dupliquer';}
  if(error){console.error('[PlanningEquipe] dup day:',error.message);showBanner('Erreur lors de la duplication.','error');return;}

  for(const jour of targets){
    for(const r of sourceRows){
      await peSyncReferentPlanning(_peCurCrecheId,_peCurSemaine,jour,r.prenom,{type:r.type,label:r.label||r.prenom,lieu:r.lieu,hdebut:r.hdebut,hfin:r.hfin,pause:r.pause});
    }
  }

  peInvalidate(_peCurCrecheId,_peCurSemaine);
  closeModal('modal-pe-dup-day-wrap');
  await renderPlanning();
  showBanner('Journée dupliquée ✅');
}

// ── DUPLICATION DE LA SEMAINE AFFICHÉE VERS LES SEMAINES SUIVANTES ──
function peOpenDuplicateWeek(){
  if(!_peCurCrecheId||!_peCurEditable)return;
  const ws=new Date(_peCurSemaine+'T00:00:00');
  document.getElementById('pe-dup-week-sub').textContent='Copier la semaine du '+ws.toLocaleDateString('fr-FR')+' sur les semaines suivantes.';
  document.getElementById('pe-dup-week-count').value='1';
  document.getElementById('pe-dup-week-replace').checked=true;
  document.getElementById('modal-pe-dup-week-wrap').classList.add('open');
}
async function peSaveDuplicateWeek(){
  if(!_peCurCrecheId||!_peCurSemaine)return;
  const count=Math.max(1,Math.min(12,parseInt(document.getElementById('pe-dup-week-count').value,10)||1));
  const replace=document.getElementById('pe-dup-week-replace').checked;

  const btn=document.querySelector('#modal-pe-dup-week-wrap .btn-primary');
  if(btn){btn.disabled=true;btn.innerHTML='<i class="ti ti-loader"></i> Duplication…';}

  const sourceRows=await peLoad(_peCurCrecheId,_peCurSemaine);
  if(!sourceRows.length){
    if(btn){btn.disabled=false;btn.innerHTML='<i class="ti ti-check"></i> Dupliquer';}
    showBanner('Aucun créneau à dupliquer sur cette semaine.','error');
    return;
  }

  const baseDate=new Date(_peCurSemaine+'T00:00:00');
  for(let i=1;i<=count;i++){
    const targetDate=new Date(baseDate);targetDate.setDate(baseDate.getDate()+7*i);
    const targetSemaine=ipDateToLocalISO(targetDate);
    if(replace){
      const oldTargetRows=await peLoad(_peCurCrecheId,targetSemaine);
      const{error:errDel}=await sb.from('planning_equipe').delete().eq('creche_id',_peCurCrecheId).eq('semaine',targetSemaine);
      if(errDel){console.error('[PlanningEquipe] dup week del:',errDel.message);continue;}
      for(const r of oldTargetRows)await peUnsyncReferentPlanning(_peCurCrecheId,targetSemaine,r.jour,r.prenom);
    }
    const rowsToInsert=sourceRows.map(r=>({
      creche_id:_peCurCrecheId,prenom:r.prenom,semaine:targetSemaine,jour:r.jour,type:r.type||'presence',label:r.label||r.prenom,
      lieu:r.lieu||null,hdebut:r.hdebut||null,hfin:r.hfin||null,pause:r.pause||null,creneau_label:r.creneau_label||null
    }));
    const{error}=await sb.from('planning_equipe').insert(rowsToInsert);
    if(error)console.error('[PlanningEquipe] dup week:',error.message);
    for(const r of sourceRows){
      await peSyncReferentPlanning(_peCurCrecheId,targetSemaine,r.jour,r.prenom,{type:r.type,label:r.label||r.prenom,lieu:r.lieu,hdebut:r.hdebut,hfin:r.hfin,pause:r.pause});
    }
    peInvalidate(_peCurCrecheId,targetSemaine);
  }

  if(btn){btn.disabled=false;btn.innerHTML='<i class="ti ti-check"></i> Dupliquer';}
  closeModal('modal-pe-dup-week-wrap');
  await renderPlanning();
  showBanner(count>1?count+' semaines dupliquées ✅':'Semaine dupliquée ✅');
}

// ── GLISSER-DÉPOSER (plannings individuel, coordinateur et équipe) ──
// Les cartes portent data-dnd-item="pg|pgc|pe" + data-id, les cases data-dnd-zone du même type.
// Écouteurs délégués : ils survivent aux re-rendus des grilles.
let _dndCur=null;
document.addEventListener('dragstart',e=>{
  const it=e.target.closest&&e.target.closest('[data-dnd-item]');
  if(!it)return;
  _dndCur={kind:it.dataset.dndItem,id:it.dataset.id,el:it};
  e.dataTransfer.effectAllowed='move';
  try{e.dataTransfer.setData('text/plain',it.dataset.id);}catch(_){}
  setTimeout(()=>it.classList.add('dnd-dragging'),0);
});
document.addEventListener('dragend',()=>{
  if(_dndCur)_dndCur.el.classList.remove('dnd-dragging');
  document.querySelectorAll('.dnd-over').forEach(z=>z.classList.remove('dnd-over'));
  _dndCur=null;
});
function _dndZone(e){
  if(!_dndCur)return null;
  const z=e.target.closest&&e.target.closest('[data-dnd-zone]');
  return z&&z.dataset.dndZone===_dndCur.kind?z:null;
}
document.addEventListener('dragover',e=>{
  const z=_dndZone(e);
  if(!z)return;
  e.preventDefault();e.dataTransfer.dropEffect='move';
  document.querySelectorAll('.dnd-over').forEach(o=>{if(o!==z)o.classList.remove('dnd-over');});
  z.classList.add('dnd-over');
});
document.addEventListener('dragleave',e=>{
  const z=e.target.closest&&e.target.closest('[data-dnd-zone]');
  if(z&&!z.contains(e.relatedTarget))z.classList.remove('dnd-over');
});
async function _dndPerform(cur,z){
  try{
    if(cur.kind==='pg'||cur.kind==='pgc')await _dndDropPlanning(cur,z);
    else if(cur.kind==='pe')await _dndDropEquipe(cur,z);
  }catch(err){console.error('[Planning] drag&drop',err);showBanner('Erreur lors du déplacement.','error');}
}
document.addEventListener('drop',e=>{
  const z=_dndZone(e);
  if(!z)return;
  e.preventDefault();
  const cur=_dndCur;_dndCur=null;
  document.querySelectorAll('.dnd-over').forEach(o=>o.classList.remove('dnd-over'));
  _dndPerform(cur,z);
});

// Tactile : appui long (~350 ms) sur une carte pour la saisir, puis glisser le doigt.
// Un simple toucher ou un défilement garde son comportement habituel.
let _tdnd=null; // {kind,id,el,ghost,timer,active,x,y}
function _tdndClear(){
  if(!_tdnd)return;
  clearTimeout(_tdnd.timer);
  _tdnd.el.classList.remove('dnd-dragging');
  if(_tdnd.ghost)_tdnd.ghost.remove();
  document.querySelectorAll('.dnd-over').forEach(o=>o.classList.remove('dnd-over'));
  _tdnd=null;
}
function _tdndZoneAt(x,y){
  const el=document.elementFromPoint(x,y);
  const z=el&&el.closest('[data-dnd-zone]');
  return z&&_tdnd&&z.dataset.dndZone===_tdnd.kind?z:null;
}
document.addEventListener('touchstart',e=>{
  _tdndClear();
  if(e.touches.length!==1)return;
  const it=e.target.closest&&e.target.closest('[data-dnd-item]');
  if(!it)return;
  const t=e.touches[0];
  _tdnd={kind:it.dataset.dndItem,id:it.dataset.id,el:it,ghost:null,active:false,x:t.clientX,y:t.clientY};
  _tdnd.timer=setTimeout(()=>{
    if(!_tdnd)return;
    _tdnd.active=true;
    it.classList.add('dnd-dragging');
    const g=it.cloneNode(true);
    g.removeAttribute('draggable');g.classList.add('dnd-ghost');
    g.style.width=it.offsetWidth+'px';
    document.body.appendChild(g);
    _tdnd.ghost=g;
    g.style.left=(_tdnd.x-it.offsetWidth/2)+'px';g.style.top=(_tdnd.y-20)+'px';
    if(navigator.vibrate)try{navigator.vibrate(30);}catch(_){}
  },350);
},{passive:true});
document.addEventListener('touchmove',e=>{
  if(!_tdnd)return;
  const t=e.touches[0];
  if(!_tdnd.active){
    // Le doigt a bougé avant l'appui long : c'est un défilement, on abandonne.
    if(Math.abs(t.clientX-_tdnd.x)>8||Math.abs(t.clientY-_tdnd.y)>8)_tdndClear();
    return;
  }
  e.preventDefault();
  _tdnd.x=t.clientX;_tdnd.y=t.clientY;
  _tdnd.ghost.style.left=(t.clientX-_tdnd.el.offsetWidth/2)+'px';
  _tdnd.ghost.style.top=(t.clientY-20)+'px';
  const z=_tdndZoneAt(t.clientX,t.clientY);
  document.querySelectorAll('.dnd-over').forEach(o=>{if(o!==z)o.classList.remove('dnd-over');});
  if(z)z.classList.add('dnd-over');
},{passive:false});
document.addEventListener('touchend',e=>{
  if(!_tdnd)return;
  if(!_tdnd.active){_tdndClear();return;}
  e.preventDefault(); // évite le clic fantôme qui ouvrirait la modale d'édition
  const t=e.changedTouches[0];
  const z=_tdndZoneAt(t.clientX,t.clientY);
  const cur={kind:_tdnd.kind,id:_tdnd.id,el:_tdnd.el};
  _tdndClear();
  if(z)_dndPerform(cur,z);
});
document.addEventListener('touchcancel',_tdndClear);
// Le glisser natif ne doit pas se déclencher en parallèle du glisser tactile.
document.addEventListener('dragstart',e=>{if(_tdnd&&_tdnd.active)e.preventDefault();},true);
document.addEventListener('contextmenu',e=>{if(_tdnd&&_tdnd.active)e.preventDefault();});

// Redessine sans « Chargement… » (qui raccourcit la page) et restaure le défilement,
// pour que la vue ne remonte pas après un déplacement.
async function _dndRefresh(z){
  const pos=[];
  for(let n=z;n&&n!==document.documentElement;n=n.parentElement){
    if(n.scrollTop||n.scrollLeft)pos.push([n,n.scrollLeft,n.scrollTop]);
  }
  const x=window.scrollX,y=window.scrollY,prev=_syncSilencieuse;
  _syncSilencieuse=true;
  try{await renderPlanning();}
  finally{
    _syncSilencieuse=prev;
    pos.forEach(([n,l,t])=>{if(n.isConnected){n.scrollLeft=l;n.scrollTop=t;}});
    window.scrollTo(x,y);
  }
}

async function _dndDropPlanning(cur,z){
  const ref=z.dataset.ref,sem=z.dataset.sem,day=parseInt(z.dataset.day,10);
  const evs=_planningCache[ref+'_'+sem]||[];
  const ev=evs.find(x=>x.id===cur.id);
  if(!ev)return;
  const slot=cur.kind==='pgc'?parseInt(z.dataset.slot,10):(ev.slot===undefined?null:ev.slot);
  if(ev.jour===day&&(cur.kind==='pg'||ev.slot===slot))return;
  if(cur.kind==='pgc'&&evs.some(x=>x.id!==ev.id&&x.jour===day&&x.slot===slot)){
    showBanner('Cette case est déjà occupée.','error');return;
  }
  const upd=cur.kind==='pgc'?{jour:day,slot}:{jour:day};
  const{error}=await sb.from('planning').update(upd).eq('id',cur.id);
  planningInvalidate(ref,sem);
  if(error){console.error('[Planning] move:',error.message);showBanner('Erreur lors du déplacement.','error');return;}
  await _dndRefresh(z);
  showBanner('Événement déplacé ✅');
}

async function _dndDropEquipe(cur,z){
  const crecheId=z.dataset.creche,sem=z.dataset.sem,jour=parseInt(z.dataset.day,10),label=z.dataset.creneau;
  const rows=_peCache[crecheId+'_'+sem]||[];
  const row=rows.find(r=>r.id===cur.id);
  if(!row)return;
  if(row.jour===jour&&row.creneau_label===label)return;
  const cible=ipParseCreneauLabel(label);
  if(rows.some(r=>r.id!==row.id&&r.jour===jour&&r.creneau_label===label&&r.prenom===row.prenom)){
    showBanner(row.prenom+' est déjà sur ce créneau.','error');return;
  }
  const upd={jour,creneau_label:label,hdebut:cible?.hdebut||row.hdebut||null,hfin:cible?.hfin||row.hfin||null,pause:cible?cible.pause:(row.pause||null)};
  const{error}=await sb.from('planning_equipe').update(upd).eq('id',row.id);
  if(error){console.error('[PlanningEquipe] move:',error.message);showBanner('Erreur lors du déplacement.','error');return;}
  await peUnsyncReferentPlanning(crecheId,sem,row.jour,row.prenom);
  await peSyncReferentPlanning(crecheId,sem,jour,row.prenom,{type:row.type,label:row.label||row.prenom,lieu:row.lieu,hdebut:upd.hdebut,hfin:upd.hfin,pause:upd.pause});
  peInvalidate(crecheId,sem);
  await _dndRefresh(z);
  showBanner(row.prenom+' déplacé(e) ✅');
}
