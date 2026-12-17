/* ===== Accompagnement de l'enfant et de sa famille (préfixe accp) ==============
   Journal de notes INTERNES de la direction et des référent·e·s (table
   enfants_accompagnement, sql/enfants_accompagnement.sql) : échanges avec les parents,
   observations, rendez-vous, points d'attention, familiarisation, avec un « à suivre »
   facultatif et une date de relance. Jamais lu par la famille ni par les comptes `employe`.
   Deux écrans : l'onglet « Accompagnement » de la fiche enfant (accpOnglet) et la vue
   crèche « Suivi des familles » (main-famsuivi, accpVueInit). */
const ACCP_CATS={
  famille:{lib:'Échange famille',ic:'👪'},
  enfant:{lib:'Observation enfant',ic:'🧒'},
  rendez_vous:{lib:'Rendez-vous',ic:'📅'},
  attention:{lib:'Point d\'attention',ic:'⚠️'},
  familiarisation:{lib:'Familiarisation',ic:'🌱'}
};
const ACCP_COUL={famille:['#e6f3ec','#1f5a41'],enfant:['#e3f4f6','#1d6c78'],rendez_vous:['#e8effd','#2c4fa3'],attention:['#fde8e8','#c0392b'],familiarisation:['#f1e8fd','#6a3aa8']};
let accpNotes=[];          // notes de l'enfant ouvert
let accpEnfantId=null;
let accpPret=false;        // false tant que le chargement n'est pas fini (ou table absente)
let accpAbsente=false;     // table non créée : l'onglet l'explique au lieu de planter
let accpCat='famille', accpFiltre='tous', accpEdition=null;

function accpFmt(d){ return d?new Date(d).toLocaleDateString('fr-FR'):''; }
function accpJour(d){ return d?String(d).slice(0,10):''; }
function accpAuteur(){
  const p=(typeof currentProfile!=='undefined'&&currentProfile)||{};
  const nom=(p.name||p.prenom||'').trim();
  const poste=(p.poste||(typeof isDirection!=='undefined'&&isDirection?'direction':'référent·e'));
  return {id:p.id||null,nom:nom?nom+', '+poste:poste};
}

async function accpCharger(enfantId){
  accpEnfantId=enfantId; accpPret=false; accpAbsente=false; accpNotes=[]; accpEdition=null;
  try{
    const{data,error}=await sb.from('enfants_accompagnement').select('*').eq('enfant_id',enfantId).order('created_at',{ascending:false});
    if(error) throw error;
    accpNotes=data||[];
  }catch(err){
    console.warn('accpCharger',err);
    accpAbsente=true;
  }
  accpPret=true;
  if(String(enfFicheId)!==String(enfantId)) return;
  accpOnglet();
}

/* Dernier échange avec la famille : une note « famille » ou « rendez-vous » (hors observation d'équipe). */
function accpDernierEchange(notes){
  const l=notes.filter(n=>(n.categorie==='famille'||n.categorie==='rendez_vous')&&!/^Aucun échange/.test(n.avec||'')).map(n=>n.created_at).sort();
  return l.length?l[l.length-1]:null;
}

function accpOnglet(){
  const box=document.getElementById('enf-fiche-accomp'); if(!box) return;
  if(!accpPret){ box.innerHTML='<div class="empty-state"><i class="ti ti-loader"></i><p>Chargement…</p></div>'; return; }
  if(accpAbsente){
    box.innerHTML='<div class="empty-state"><i class="ti ti-database-off"></i><p>L\'accompagnement n\'est pas encore activé (script <code>sql/enfants_accompagnement.sql</code> à appliquer).</p></div>';
    return;
  }
  const suivre=accpNotes.filter(n=>n.a_suivre&&!n.fait_le).length;
  const der=accpDernierEchange(accpNotes);
  const parents=(typeof enfParentsCache!=='undefined'?enfParentsCache:[]);
  const optsAvec=['Les deux parents'].concat(parents.map(p=>enfNomParent(p))).concat(['Aucun échange (observation d\'équipe)']);
  const chips=Object.entries(ACCP_CATS).map(([k,c])=>'<span class="chip'+(k===accpCat?' on':'')+'" style="'+accpChipStyle(k===accpCat)+'" onclick="accpChoisirCat(\''+k+'\')">'+c.ic+' '+escHtml(c.lib)+'</span>').join('');
  const filtres=[['tous','Tout'],['suivre','À suivre']].concat(Object.entries(ACCP_CATS).map(([k,c])=>[k,c.lib])).map(([k,l])=>'<span style="'+accpChipStyle(k===accpFiltre)+'" onclick="accpFiltrer(\''+k+'\')">'+escHtml(l)+'</span>').join('');
  const edit=accpEdition?accpNotes.find(n=>n.id===accpEdition):null;
  box.innerHTML=
    '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0 12px">'
    +accpRepere('Dernier échange avec la famille',der?accpFmt(der):'—',false)
    +accpRepere('À suivre',suivre,true)
    +accpRepere('Notes au total',accpNotes.length,false)+'</div>'
    +'<div style="font-size:12px;color:var(--muted);background:#f1f3f4;border-radius:8px;padding:7px 10px;margin-bottom:12px">🔒 Notes <b>internes à l\'équipe</b> (direction et référent·e·s de la crèche). Jamais visibles des parents ni des employé·e·s. Pas de données de santé détaillées ici : utilisez le registre de soins.</div>'
    +'<div style="border:1px solid var(--border);border-radius:12px;padding:12px;margin-bottom:14px;background:#fcfdfc">'
    +(edit?'<div style="font-weight:700;font-size:12.5px;margin-bottom:6px">Modifier la note du '+accpFmt(edit.created_at)+'</div>':'')
    +'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">'+chips+'</div>'
    +'<textarea id="accp-txt" class="finput" style="width:100%;min-height:70px" maxlength="4000" placeholder="Ex. : Échange avec la famille à la remise : point sur les siestes, nous convenons d\'un point dans 15 jours."></textarea>'
    +'<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px;font-size:12.5px">'
    +'<label style="display:flex;gap:5px;align-items:center"><input type="checkbox" id="accp-sv" onchange="document.getElementById(\'accp-dt\').disabled=!this.checked"> À suivre</label>'
    +'<label>Relance le <input type="date" class="finput" id="accp-dt" style="width:auto;display:inline-block" disabled></label>'
    +'<label>Avec <select class="finput" id="accp-avec" style="width:auto;display:inline-block">'+optsAvec.map(o=>'<option>'+escHtml(o)+'</option>').join('')+'</select></label>'
    +'<span style="margin-left:auto;display:flex;gap:6px">'+(edit?'<button class="btn-sm" onclick="accpAnnulerEdition()">Annuler</button>':'')
    +'<button class="btn-primary" onclick="accpEnregistrer()"><i class="ti ti-check"></i> Enregistrer la note</button></span></div></div>'
    +'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">'+filtres+'</div>'
    +'<div id="accp-liste"></div>';
  accpRemplirFormulaire(edit);
  accpListe();
}
function accpChipStyle(on){
  return 'border:1px solid '+(on?'var(--koala)':'var(--border)')+';background:'+(on?'var(--koala)':'#fff')+';color:'+(on?'#fff':'inherit')+';border-radius:16px;padding:4px 11px;font-size:12.5px;cursor:pointer';
}
function accpRepere(lib,val,orange){
  return '<div style="background:'+(orange?'var(--orange-light,#fff1de)':'var(--koala-light)')+';border-radius:10px;padding:9px 11px"><small style="display:block;color:var(--muted);font-size:11px">'+escHtml(lib)+'</small><b style="font-size:15px;color:'+(orange?'var(--orange-dark,#b25f00)':'var(--koala-dark)')+'">'+escHtml(String(val))+'</b></div>';
}
function accpRemplirFormulaire(n){
  const t=document.getElementById('accp-txt'); if(!t) return;
  if(!n) return;
  t.value=n.note||'';
  const sv=document.getElementById('accp-sv'), dt=document.getElementById('accp-dt');
  sv.checked=!!n.a_suivre; dt.disabled=!n.a_suivre; dt.value=n.relance_le||'';
  const av=document.getElementById('accp-avec'); if(av&&n.avec&&[...av.options].some(o=>o.value===n.avec)) av.value=n.avec;
}
function accpChoisirCat(k){
  const t=document.getElementById('accp-txt'), sv=document.getElementById('accp-sv'), dt=document.getElementById('accp-dt'), av=document.getElementById('accp-avec');
  const gard={txt:t&&t.value,sv:sv&&sv.checked,dt:dt&&dt.value,av:av&&av.value};
  accpCat=k; accpOnglet();
  const t2=document.getElementById('accp-txt'); if(!t2) return;
  t2.value=gard.txt||''; document.getElementById('accp-sv').checked=!!gard.sv;
  document.getElementById('accp-dt').disabled=!gard.sv; document.getElementById('accp-dt').value=gard.dt||'';
  if(gard.av) document.getElementById('accp-avec').value=gard.av;
}
function accpFiltrer(k){ accpFiltre=k; accpOnglet(); }

function accpListe(){
  const zone=document.getElementById('accp-liste'); if(!zone) return;
  const auj=(typeof todayStr==='function')?todayStr():new Date().toISOString().slice(0,10);
  const l=accpNotes.filter(n=>accpFiltre==='tous'||(accpFiltre==='suivre'?(n.a_suivre&&!n.fait_le):n.categorie===accpFiltre));
  if(!l.length){ zone.innerHTML='<div style="color:var(--muted);font-size:13px;padding:6px 2px">Aucune note.</div>'; return; }
  zone.innerHTML='<div style="margin-left:8px;border-left:2px solid var(--border);padding-left:16px">'+l.map(n=>{
    const c=ACCP_CATS[n.categorie]||ACCP_CATS.famille, col=ACCP_COUL[n.categorie]||ACCP_COUL.famille;
    const ouvert=n.a_suivre&&!n.fait_le;
    const retard=ouvert&&n.relance_le&&n.relance_le<auj;
    return '<div style="position:relative;margin-bottom:12px;background:#fff;border:1px solid var(--border);border-radius:11px;padding:10px 12px;'+(n.fait_le?'opacity:.7':'')+'">'
      +'<span style="position:absolute;left:-23px;top:15px;width:10px;height:10px;border-radius:50%;background:'+(ouvert?'var(--orange,#e8a33d)':'var(--koala)')+';border:2px solid #fff"></span>'
      +'<div style="font-size:11.5px;color:var(--muted);display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:4px">'
      +'<span style="border-radius:6px;padding:1px 8px;font-weight:700;font-size:11px;background:'+col[0]+';color:'+col[1]+'">'+c.ic+' '+escHtml(c.lib)+'</span>'
      +'<span>'+accpFmt(n.created_at)+'</span>'+(n.auteur_nom?'<span>'+escHtml(n.auteur_nom)+'</span>':'')+(n.avec?'<span>· avec : '+escHtml(n.avec)+'</span>':'')+'</div>'
      +'<div style="white-space:pre-wrap;font-size:13.5px">'+escHtml(n.note)+'</div>'
      +(n.a_suivre?'<div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap"><span style="border-radius:6px;padding:1px 8px;font-weight:700;font-size:11px;background:'+(retard?'var(--red-light,#fde8e8)':'var(--orange-light,#fff1de)')+';color:'+(retard?'var(--red,#c0392b)':'var(--orange-dark,#b25f00)')+'">'
        +(n.fait_le?'✓ Suivi fait le '+accpFmt(n.fait_le):'À suivre'+(n.relance_le?' · relance le '+accpFmt(n.relance_le):''))+'</span>'
        +(n.fait_le?'':'<button class="btn-sm" onclick="accpFait(\''+n.id+'\')">Marquer comme fait</button>')+'</div>':'')
      +'<div style="display:flex;gap:6px;margin-top:8px"><button class="btn-sm" onclick="accpModifier(\''+n.id+'\')"><i class="ti ti-edit"></i> Modifier</button>'
      +'<button class="btn-sm" style="color:var(--red);border-color:var(--red)" onclick="accpSupprimer(\''+n.id+'\')"><i class="ti ti-trash"></i> Supprimer</button></div></div>';
  }).join('')+'</div>';
}

async function accpEnregistrer(){
  const e=cacheEnfants.find(x=>String(x.id)===String(enfFicheId));
  if(!e) return;
  const note=(document.getElementById('accp-txt').value||'').trim();
  if(!note) return showBanner('Écrivez une note avant d\'enregistrer.','error');
  const sv=document.getElementById('accp-sv').checked;
  const dt=document.getElementById('accp-dt').value||null;
  const avec=document.getElementById('accp-avec').value;
  const maj={categorie:accpCat,note:note,a_suivre:sv,relance_le:sv?dt:null,avec:avec||null,updated_at:new Date().toISOString()};
  if(accpEdition){
    const ok=await dbUpdate('enfants_accompagnement',accpEdition,maj);
    if(!ok) return showBanner('Enregistrement impossible'+(window._lastDbError?' : '+window._lastDbError:'')+'.','error');
    const n=accpNotes.find(x=>x.id===accpEdition); if(n) Object.assign(n,maj);
    accpEdition=null;
  }else{
    const a=accpAuteur();
    const saved=await dbInsert('enfants_accompagnement',Object.assign({creche_id:e.creche_id,enfant_id:e.id,auteur_id:a.id,auteur_nom:a.nom},maj));
    if(!saved) return showBanner('Enregistrement impossible'+(window._lastDbError?' : '+window._lastDbError:'')+'.','error');
    accpNotes.unshift(saved);
  }
  accpOnglet();
  showBanner('Note enregistrée.');
}
function accpModifier(id){ const n=accpNotes.find(x=>x.id===id); if(!n) return; accpEdition=id; accpCat=n.categorie; accpOnglet(); document.getElementById('accp-txt').scrollIntoView({block:'center'}); }
function accpAnnulerEdition(){ accpEdition=null; accpOnglet(); }
async function accpFait(id){
  const n=accpNotes.find(x=>x.id===id); if(!n) return;
  const maj={fait_le:new Date().toISOString(),updated_at:new Date().toISOString()};
  if(!await dbUpdate('enfants_accompagnement',id,maj)) return showBanner('Mise à jour impossible.','error');
  Object.assign(n,maj); accpOnglet();
}
async function accpSupprimer(id){
  if(!confirm('Supprimer cette note ? Cette action est définitive.')) return;
  if(!await dbDelete('enfants_accompagnement',id)) return showBanner('Suppression impossible.','error');
  accpNotes=accpNotes.filter(x=>x.id!==id); accpOnglet();
}

/* ===== Vue crèche « Suivi des familles » (Demandes › Enfants & suivi) ========== */
let accpVue=[], accpVueFiltre='suivre', accpVueAbsente=false;
function accpVueCreche(){
  if(!isDirection) return (currentProfile&&currentProfile.creche_id)||'';
  return document.getElementById('famsuivi-creche')?.value||'';
}
async function accpVueInit(){
  const sel=document.getElementById('famsuivi-creche');
  if(sel&&!sel.options.length){
    sel.innerHTML=cacheCreches.map(c=>'<option value="'+c.id+'">'+escHtml(c.name)+'</option>').join('');
    if(currentProfile&&currentProfile.creche_id) sel.value=currentProfile.creche_id;
  }
  await accpVueCharger();
}
async function accpVueCharger(){
  const cid=accpVueCreche(); accpVue=[]; accpVueAbsente=false;
  try{
    let q=sb.from('enfants_accompagnement').select('*').order('created_at',{ascending:false}).limit(2000);
    if(cid) q=q.eq('creche_id',cid);
    const{data,error}=await q; if(error) throw error;
    accpVue=data||[];
  }catch(err){ console.warn('accpVueCharger',err); accpVueAbsente=true; }
  accpVueRender();
}
function accpVueFiltrer(k){ accpVueFiltre=k; accpVueRender(); }
function accpVueOuvrir(id){ showMain('enfants'); setTimeout(async function(){ await enfOpenFiche(id); enfFicheTab('accomp'); },50); }
function accpVueRender(){
  const zone=document.getElementById('famsuivi-contenu'); if(!zone) return;
  if(accpVueAbsente){ zone.innerHTML='<div class="empty-state"><i class="ti ti-database-off"></i><p>Le suivi des familles n\'est pas encore activé (script <code>sql/enfants_accompagnement.sql</code> à appliquer).</p></div>'; return; }
  const cid=accpVueCreche(), auj=todayStr();
  const sem=new Date(); sem.setDate(sem.getDate()+7); const semStr=sem.toISOString().slice(0,10);
  const enfants=cacheEnfants.filter(e=>!enfIsArchived(e)&&(!cid||String(e.creche_id)===String(cid))&&!(e.date_sortie&&e.date_sortie<auj));
  const parEnfant={}; accpVue.forEach(n=>{(parEnfant[n.enfant_id]=parEnfant[n.enfant_id]||[]).push(n);});
  const nom=id=>{const e=cacheEnfants.find(x=>String(x.id)===String(id)); return e?((e.prenom||'')+' '+((e.nom||'').charAt(0)?(e.nom||'').charAt(0)+'.':'')).trim():'Enfant';};
  const ouverts=accpVue.filter(n=>n.a_suivre&&!n.fait_le);
  const retard=ouverts.filter(n=>n.relance_le&&n.relance_le<auj);
  const semaine=ouverts.filter(n=>n.relance_le&&n.relance_le>=auj&&n.relance_le<=semStr);
  const il60=new Date(); il60.setDate(il60.getDate()-60);
  const sansEchange=enfants.filter(e=>{
    const d=accpDernierEchange(parEnfant[e.id]||[]);
    return !d||new Date(d)<il60;
  });
  let lignes=[];
  if(accpVueFiltre==='suivre') lignes=ouverts.map(n=>({id:n.enfant_id,cat:n.categorie,txt:n.note,badge:n.relance_le?(n.relance_le<auj?'en retard · ':'le ')+accpFmt(n.relance_le):'à suivre',late:n.relance_le&&n.relance_le<auj})).sort((a,b)=>(b.late?1:0)-(a.late?1:0));
  else if(accpVueFiltre==='sans') lignes=sansEchange.map(e=>{const d=accpDernierEchange(parEnfant[e.id]||[]);return {id:e.id,cat:null,txt:d?'Dernier échange noté le '+accpFmt(d):'Aucun échange noté',badge:'Ouvrir',late:false};});
  else lignes=accpVue.filter(n=>n.categorie===accpVueFiltre&&(accpVueFiltre!=='familiarisation'||!n.fait_le)).filter((n,i,a)=>a.findIndex(m=>m.enfant_id===n.enfant_id&&m.categorie===n.categorie)===i).map(n=>({id:n.enfant_id,cat:n.categorie,txt:n.note,badge:accpFmt(n.created_at),late:false}));
  const filtres=[['suivre','À suivre'],['attention','Points d\'attention'],['familiarisation','Familiarisation'],['sans','Sans échange récent']].map(([k,l])=>'<span style="'+accpChipStyle(k===accpVueFiltre)+'" onclick="accpVueFiltrer(\''+k+'\')">'+escHtml(l)+'</span>').join('');
  zone.innerHTML='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin-bottom:12px">'
    +accpRepere('Notes « à suivre » en retard',retard.length,true)
    +accpRepere('À suivre cette semaine',semaine.length,true)
    +accpRepere('Sans échange noté depuis 60 j',sansEchange.length,false)+'</div>'
    +'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">'+filtres+'</div>'
    +'<div style="border:1px solid var(--border);border-radius:12px;overflow:hidden;background:#fff">'
    +(lignes.length?lignes.map((l,i)=>{
      const col=l.cat?ACCP_COUL[l.cat]:null, c=l.cat?ACCP_CATS[l.cat]:null;
      return '<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 12px;'+(i?'border-top:1px solid var(--border);':'')+'cursor:pointer" onclick="accpVueOuvrir(\''+l.id+'\')">'
        +'<div style="min-width:0"><div style="font-weight:700">'+escHtml(nom(l.id))+(c?' <span style="border-radius:6px;padding:1px 8px;font-size:11px;background:'+col[0]+';color:'+col[1]+'">'+c.ic+' '+escHtml(c.lib)+'</span>':'')+'</div>'
        +'<div style="font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+escHtml(l.txt)+'</div></div>'
        +'<span style="flex-shrink:0;border-radius:10px;padding:2px 9px;font-size:11.5px;font-weight:700;background:'+(l.late?'var(--red-light,#fde8e8)':'var(--orange-light,#fff1de)')+';color:'+(l.late?'var(--red,#c0392b)':'var(--orange-dark,#b25f00)')+'">'+escHtml(l.badge)+'</span></div>';
    }).join(''):'<div style="padding:16px;color:var(--muted);font-size:13px">Rien à signaler.</div>')
    +'</div><p style="font-size:12px;color:var(--muted)">Un clic ouvre l\'onglet Accompagnement de la fiche de l\'enfant. Notes internes à l\'équipe, jamais visibles des familles.</p>';
}

/* Charger les notes à l'ouverture de la fiche enfant (enfOpenFiche). */
(function(){
  const ouvrir=window.enfOpenFiche;
  window.enfOpenFiche=async function(id){
    accpPret=false; accpAbsente=false; accpNotes=[]; accpEdition=null; accpFiltre='tous';
    const r=await ouvrir.apply(this,arguments);
    accpCharger(id);
    return r;
  };
})();
