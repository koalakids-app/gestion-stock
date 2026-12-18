/* ================================================================
   ACCÈS TERRAIN — Nettoyage des jeux et des espaces
   Saisie du registre par l'équipe de la crèche (qui, quand, quel produit).
   Mêmes tables que Stock › Nettoyages : nettoyage_plan (lecture) et
   nettoyage_journal (ajout). Le plan se gère dans Stock (direction et
   référent·e·s) ; le PMS (documents.html) reprend plan et registre.
   Chargé après terrain.js (utilise sb, PROF, esc, toast).
   ================================================================ */
const NT_FREQ={apres_usage:'Après chaque usage',plusieurs_jour:'Plusieurs fois par jour',quotidien:'Chaque jour',hebdomadaire:'Chaque semaine',mensuel:'Chaque mois'};
const NT_TYPES={jeux:'Jeux et jouets',espace:'Espaces et mobilier'};
const NT_PERIODE={apres_usage:'aujourd’hui',plusieurs_jour:'aujourd’hui',quotidien:'aujourd’hui',hebdomadaire:'cette semaine',mensuel:'ce mois-ci'};
/* « Plusieurs fois par jour » (sql/nettoyage_plusieurs_fois_jour.sql) : passages prévus (2 à 8), 1 pour les autres fréquences */
function ntFois(p){return p&&p.frequence==='plusieurs_jour'?Math.min(8,Math.max(2,+p.fois_par_jour||2)):1;}
function ntFreqLib(p){return p.frequence==='plusieurs_jour'?ntFois(p)+' fois par jour':(NT_FREQ[p.frequence]||'');}
let NT_PIECES=[],NT_PIECE=null,NT_FORCE='';
let NT_PRODUITS=[];
let NT_CRECHE='',NT_PLAN=[],NT_JOURNAL=[],NT_FAIT_ID=null,NT_ENVOI=false,NT_REQ=0;
/* matériel des propositions ludiques (js/nettoyage-ludique.js, sql/nettoyage_propositions_ludiques.sql) : NT_NL.ok faux = fonction masquée */
let NT_NL=null,NT_FAIT_PROP=null;
function ntNlOk(){return !!(NT_NL&&NT_NL.ok);}
/* fréquence appliquée à une ligne du plan : renforcée d'un cran pendant une épidémie */
function ntFreq(p){return ntNlOk()?nlFreqEff(p.frequence,NT_NL):p.frequence;}

function ntJour(d){
  d=d||new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function ntDateFr(iso){const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(iso||'');return m?m[3]+'/'+m[2]+'/'+m[1]:(iso||'');}
/* même règle que shortCrecheName() et kk_stock_couches_nom_court() */
function ntNomCourt(nom){
  return String(nom||'').replace(/^Koalakids\s+/i,'').replace(/^Toulon\s+/i,'').trim()||nom;
}
function ntDebut(freq){
  const n=new Date(),d=new Date(n.getFullYear(),n.getMonth(),n.getDate());
  if(freq==='hebdomadaire')d.setDate(d.getDate()-((d.getDay()+6)%7));
  else if(freq==='mensuel')d.setDate(1);
  return ntJour(d);
}
/* jour prévu (nettoyage_plan.jour : 'lundi' ou '1:lundi', 5 = dernier) : texte seulement */
function ntJourLib(p){
  const m=String(p.jour||'').split(':'),nom=['lundi','mardi','mercredi','jeudi','vendredi'].includes(m[m.length-1])?m[m.length-1]:'';
  if(!nom)return '';
  if(p.frequence==='hebdomadaire'&&m.length===1)return ' (le '+nom+')';
  if(p.frequence==='mensuel'&&m.length===2){const n=+m[0];return ' (le '+(n===5?'dernier':n===1?'1er':n+'e')+' '+nom+')';}
  return '';
}
/* pro prévue : horaire du planning des pros (nettoyage_plan.horaire, 'HH:MM-HH:MM' ou 'HH:MM') : texte seulement */
function ntHeureLib(p){const m=/^(\d{1,2}):(\d{2})(?:-(\d{1,2}):(\d{2}))?/.exec(String(p.horaire||''));if(!m)return '';const f=(h,mi)=>(+h)+'h'+(mi==='00'?'':mi);return f(m[1],m[2])+(m[3]?'-'+f(m[3],m[4]):'');}
/* « Mes tâches du jour » : lignes du plan dont l'horaire désigné (nettoyage_plan.horaire) est celui que la personne
   connectée a au planning aujourd'hui (planning_equipe), et à faire aujourd'hui (même règle que
   sql/pointage_taches_jour.sql). Un compte employe ne lit que ses propres lignes de planning (RLS) ; un·e référent·e
   est rapproché·e par son prénom. Direction : pas de tâche personnelle. Sans planning ou sans horaire désigné : rien. */
let NT_MES=null,NT_MES_TOUT=false,NT_FAITS=false;
const ntNormPrenom=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const ntHM=s=>{const m=/^(\d{1,2}):(\d{2})/.exec(String(s||''));return m?m[1].padStart(2,'0')+':'+m[2]:'';};
async function ntChargerMes(){
  NT_MES=null;
  try{
    if(!PROF||PROF.role==='direction'||!PROF.creche_id)return;
    const n=new Date(),idx=(n.getDay()+6)%7;
    if(idx>4)return;
    const lundi=new Date(n.getFullYear(),n.getMonth(),n.getDate()-idx);
    const{data,error}=await sb.from('planning_equipe').select('prenom,type,hdebut,hfin').eq('creche_id',PROF.creche_id).eq('semaine',ntJour(lundi)).eq('jour',idx);
    if(error||!data)return;
    const moi=ntNormPrenom(String(PROF.name||'').split(/\s+/)[0]);
    const mes=data.filter(r=>(!r.type||r.type==='presence')&&ntHM(r.hdebut)&&ntHM(r.hfin)&&(IS_EMPLOYE||ntNormPrenom(r.prenom)===moi));
    if(!mes.length)return;
    NT_MES={shifts:mes.map(r=>ntHM(r.hdebut)+'-'+ntHM(r.hfin)),starts:mes.map(r=>ntHM(r.hdebut))};
  }catch(e){NT_MES=null;}
}
function ntDuJour(p){
  const n=new Date(),idx=(n.getDay()+6)%7,noms=['lundi','mardi','mercredi','jeudi','vendredi'];
  const m=String(p.jour||'').split(':'),nom=m[m.length-1];
  if(p.frequence==='quotidien'||p.frequence==='plusieurs_jour')return idx<=4;
  if(p.frequence==='hebdomadaire')return m.length===1&&nom===noms[idx];
  if(p.frequence==='mensuel'&&m.length===2&&nom===noms[idx]){
    const k=+m[0],dernier=new Date(n.getFullYear(),n.getMonth(),n.getDate()+7).getMonth()!==n.getMonth();
    return k===5?dernier:Math.ceil(n.getDate()/7)===k;
  }
  return false;
}
function ntMesBascule(){NT_MES_TOUT=!NT_MES_TOUT;ntRender();}
function ntFaitsBascule(){NT_FAITS=!NT_FAITS;ntRender();}
function ntMesTaches(){
  if(!NT_MES)return [];
  return NT_PLAN.filter(p=>p.horaire&&(NT_MES.shifts.includes(p.horaire)||(!String(p.horaire).includes('-')&&NT_MES.starts.includes(p.horaire)))&&ntDuJour(p));
}
function ntStatut(p){
  const f=ntFreq(p);
  const faits=NT_JOURNAL.filter(j=>j.plan_id===p.id&&j.fait_le>=ntDebut(f));
  const dernier=faits[0]||null;
  if(f==='apres_usage')return{code:'libre',n:faits.length,dernier};
  const j=new Date().getDay();
  if(f==='plusieurs_jour'){   /* « fait » seulement quand tous les passages du jour sont notés */
    const cible=ntFois(p);
    if(faits.length>=cible)return{code:'ok',n:faits.length,cible,dernier};
    if(!faits.length&&(j===0||j===6))return{code:'repos',n:0,dernier:null};
    return{code:'afaire',n:faits.length,cible,dernier};
  }
  if(faits.length)return{code:'ok',n:faits.length,dernier};
  if(f==='quotidien'&&(j===0||j===6))return{code:'repos',n:0,dernier:null};
  return{code:'afaire',n:0,dernier:null};
}
function ntBadge(p,s){
  const per=NT_PERIODE[ntFreq(p)];
  if(s.code==='ok')return '<span class="nt-b ok">✓ '+(s.cible?s.n+'/'+s.cible+' faits':'Fait')+(s.dernier&&s.dernier.fait_par?' · '+esc(s.dernier.fait_par):'')+'</span>';
  if(s.code==='afaire'&&s.cible)return '<span class="nt-b todo">'+s.n+'/'+s.cible+' faits aujourd’hui</span>';
  if(s.code==='libre')return '<span class="nt-b">'+(s.n?s.n+' fois '+per:'Aucun '+per)+'</span>';
  if(s.code==='repos')return '<span class="nt-b">Week-end</span>';
  return '<span class="nt-b todo">À faire '+(ntFreq(p)==='quotidien'?'aujourd’hui':per)+'</span>';
}

async function ntCrecheCourt(){
  const{data,error}=await sb.from('creches').select('name').eq('id',PROF.creche_id).maybeSingle();
  if(error||!data||!data.name)throw new Error('Crèche introuvable');
  return ntNomCourt(data.name);
}
/* silencieux = rechargement après une saisie : on garde la liste affichée (pas de « Chargement… » qui la vide)
   et on remet la fenêtre à la même hauteur, sinon l'écran remonte en haut après chaque « Fait ». */
async function ntCharger(silencieux){
  const req=++NT_REQ,box=document.getElementById('ntContenu');
  const ov=document.getElementById('ovNett'),haut=ov?ov.scrollTop:0;
  if(!silencieux||!box.innerHTML)box.innerHTML='<div class="msg">Chargement du registre…</div>';
  try{
    NT_CRECHE=NT_FORCE||await ntCrecheCourt();
    const depuis=ntJour(new Date(Date.now()-35*864e5));
    const reqPlan=cols=>sb.from('nettoyage_plan').select(cols).eq('creche',NT_CRECHE).eq('actif',true).order('type').order('ordre').order('libelle');
    const[p00,j,pc,pr]=await Promise.all([
      reqPlan('id,creche,type,libelle,frequence,methode,ordre,piece_id,produit_id,jour,horaire,fois_par_jour'),
      sb.from('nettoyage_journal').select('id,plan_id,fait_le,fait_par,produit,observation,created_at,libelle').eq('creche',NT_CRECHE).gte('fait_le',depuis).order('fait_le',{ascending:false}).order('created_at',{ascending:false}).limit(500),
      sb.from('nettoyage_pieces').select('id,nom,icone,ordre').eq('creche',NT_CRECHE).eq('actif',true).order('ordre').order('nom'),
      sb.from('produits_entretien').select('id,nom').eq('actif',true)
    ]);
    /* produit prévu au plan (sql/produits_entretien.sql) : sans la colonne, on relit comme avant */
    /* horaire (sql/nettoyage_horaire.sql) absent : on relit avec le jour seulement, puis sans */
    /* fois_par_jour (sql/nettoyage_plusieurs_fois_jour.sql) absent : on relit sans */
    const p00a=p00.error?await reqPlan('id,creche,type,libelle,frequence,methode,ordre,piece_id,produit_id,jour,horaire'):p00;
    const p00b=p00a.error?await reqPlan('id,creche,type,libelle,frequence,methode,ordre,piece_id,produit_id,jour'):p00a;
    const p01=p00b.error?await reqPlan('id,creche,type,libelle,frequence,methode,ordre,piece_id,produit_id'):p00b;
    const p0=p01.error?await reqPlan('id,creche,type,libelle,frequence,methode,ordre,piece_id'):p01;
    NT_PRODUITS=pr.error?[]:(pr.data||[]);
    /* sans sql/nettoyage_pieces.sql la colonne piece_id n'existe pas : on relit sans, la liste reste à plat */
    const p=p0.error?await reqPlan('id,creche,type,libelle,frequence,methode,ordre'):p0;
    NT_PIECES=pc.error?[]:(pc.data||[]);
    if(req!==NT_REQ)return;
    if(p.error)throw p.error;
    if(j.error)throw j.error;
    NT_PLAN=p.data||[];NT_JOURNAL=j.data||[];
    try{NT_NL=await nlCharger(nlLecteurSb(sb),NT_CRECHE);}catch(e){NT_NL=null;}
    await ntChargerMes();
    if(req!==NT_REQ)return;
    ntRender();
    if(silencieux&&ov)ov.scrollTop=haut;
  }catch(e){
    if(req!==NT_REQ)return;
    console.error('[ntCharger]',e);
    const absent=/PGRST205|42P01/.test(String(e&&(e.code||e.message)));
    box.innerHTML='<div class="msg warn"><i class="ti ti-alert-triangle"></i> '+(absent
      ?'Le registre des nettoyages n’est pas encore installé (contactez la direction).'
      :'Impossible de charger le registre : '+esc(e.message||'erreur inconnue'))+'</div>';
  }
}
/* bandeau d'épidémie + matériel des propositions à nettoyer (au-dessus du plan) */
function ntNlHtml(){
  if(!ntNlOk())return '';
  let h='';
  const ep=nlEpidemie(NT_NL);
  if(ep){
    const m=[];
    if(ep.mesure_usages)m.push('matériel des propositions nettoyé plus souvent');
    if(ep.mesure_plan)m.push('plan renforcé d’un cran (jeux et espaces)');
    if(ep.mesure_peluches)m.push('peluches et jouets en tissu retirés');
    h+='<div class="nt-resume todo" style="background:#fef2f2;color:#b91c1c">🦠 <b>Épidémie en cours : '+esc(ep.motif)+'</b> depuis le '+esc(nlDateFr(ep.debut))+(m.length?'<br><small>'+esc(m.join(' · '))+'</small>':'')+'</div>';
  }
  if(NT_PIECE)return h;
  const liste=nlListe(NT_NL),dus=liste.filter(e=>e.du);
  if(!liste.length)return h;
  h+='<div class="nt-titre">🧸 Matériel des propositions ('+(dus.length?dus.length+' à nettoyer':'tout est propre')+')</div>';
  h+=liste.map(e=>{
    const rg=e.regle.bouche?'👄 après chaque usage':e.seuil+' usage'+(e.seuil>1?'s':'')+' max';
    const bd=e.du?'<span class="nt-b todo">'+(e.urgent?'À nettoyer après usage':'À nettoyer')+'</span>':'<span class="nt-b ok">✓ Propre</span>';
    return '<div class="nt-ligne"><div class="nt-nom"><b>'+esc((NL_ICONES[e.prop.cat]||'🧸')+' '+e.prop.nom)+'</b>'
      +'<small>'+esc(e.prop.cat||'')+' · '+esc(rg)+' · '+e.n+' / '+e.seuil+' usage'+(e.seuil>1?'s':'')+(e.dernier?' · nettoyé le '+nlDateFr(e.dernier.fait_le):'')+'</small>'+bd+'</div>'
      +'<button class="btn btn-g" title="Détails (produit, date, observation)" onclick="ntOuvrirFait(null,\''+e.prop.id+'\')"><i class="ti ti-dots"></i></button>'
      +'<button class="btn btn-p" onclick="ntNoterDirect(null,\''+e.prop.id+'\')"><i class="ti ti-check"></i> Fait</button></div>';
  }).join('');
  return h;
}
function ntRender(){
  const box=document.getElementById('ntContenu');
  const nlh=ntNlHtml();
  if(!NT_PLAN.length&&!nlh.includes('nt-ligne')){
    box.innerHTML=(nlh)+'<div class="msg">Aucun plan de nettoyage défini pour <b>'+esc(NT_CRECHE)+'</b>. La direction ou la référente le crée dans <b>Stock › Nettoyages</b>.</div>';
    return;
  }
  if(!NT_PLAN.length){box.innerHTML=nlh+'<div class="msg">Aucun plan à fréquence fixe pour <b>'+esc(NT_CRECHE)+'</b> (Stock › Nettoyages).</div>'+ntHist();return;}
  const aFaire=NT_PLAN.filter(p=>ntStatut(p).code==='afaire').length;
  let html=nlh+'<div class="nt-resume '+(aFaire?'todo':'ok')+'">'+(aFaire?'⏳ '+aFaire+' nettoyage'+(aFaire>1?'s':'')+' à faire':'✅ Tout est à jour')+' · '+esc(NT_CRECHE)+'</div>';
  const ligne=p=>{
    const st=ntStatut(p);
    const prevu=ntProduitPrevu(p);
    return '<div class="nt-ligne"><div class="nt-nom"><b>'+esc(p.libelle)+'</b>'
      +'<small>'+esc(ntFreqLib(p))+ntJourLib(p)+(ntHeureLib(p)?' · pro du '+ntHeureLib(p):'')+(p.methode?' · '+esc(p.methode):'')+(prevu?' · 🧴 '+esc(prevu):'')+'</small>'
      +ntBadge(p,st)+'</div>'
      +'<button class="btn btn-g" title="Détails (produit, date, observation)" onclick="ntOuvrirFait(\''+p.id+'\')"><i class="ti ti-dots"></i></button>'
      +(st.code==='ok'
        ?'<button class="btn" style="background:#E6F6EC;color:#1E7B3E;border:1px solid #1E7B3E" title="Déjà fait : toucher pour en noter un autre" onclick="ntNoterDirect(\''+p.id+'\')"><i class="ti ti-circle-check"></i> Fait</button></div>'
        :'<button class="btn btn-p" onclick="ntNoterDirect(\''+p.id+'\')"><i class="ti ti-circle"></i> '+(st.code==='afaire'?'À faire':'Fait')+'</button></div>');
  };
  const mes=NT_PIECE?[]:ntMesTaches();
  if(mes.length){
    const reste=mes.filter(p=>ntStatut(p).code!=='ok');
    const vues=NT_MES_TOUT?mes:reste;
    const lib=NT_MES_TOUT?'Revenir à mes tâches seulement':'Tout voir (toutes les tâches de la crèche)';
    html+='<div class="nt-titre">⭐ Mes tâches du jour ('+(reste.length?reste.length+' à faire':'tout est noté, bravo !')+')</div>'+vues.map(ligne).join('')
      +'<button class="btn btn-g" style="width:100%;justify-content:center;margin:4px 0 8px" onclick="ntMesBascule()"><i class="ti ti-'+(NT_MES_TOUT?'eye-off':'eye')+'"></i> '+lib+'</button>';
  }
  if(mes.length&&!NT_MES_TOUT){box.innerHTML=html;return;}
  /* une ligne faite disparaît de la liste (sauf « après chaque usage », toujours à refaire) ; « Tout voir » ou le bouton les réaffiche */
  const montrerFaits=NT_FAITS||(mes.length&&NT_MES_TOUT);
  const plan=montrerFaits?NT_PLAN:NT_PLAN.filter(p=>ntStatut(p).code!=='ok');
  const masquees=NT_PLAN.length-plan.length;
  if(masquees||(NT_FAITS&&!mes.length&&NT_PLAN.some(p=>ntStatut(p).code==='ok')))
    html+='<button class="btn btn-g" style="width:100%;justify-content:center;margin:4px 0 8px" onclick="ntFaitsBascule()"><i class="ti ti-'+(NT_FAITS?'eye-off':'eye')+'"></i> '+(NT_FAITS?'Masquer les nettoyages faits':'Voir les nettoyages déjà faits ('+masquees+')')+'</button>';
  const ordF=Object.keys(NT_FREQ);
  const tri=l=>l.slice().sort((x,y)=>ordF.indexOf(x.frequence)-ordF.indexOf(y.frequence));
  if(NT_PIECES.length){
    const ids=NT_PIECES.map(x=>x.id);
    const groupes=NT_PIECES.map(x=>({t:x.icone+' '+x.nom,id:x.id,l:plan.filter(p=>p.piece_id===x.id)}))
      .concat([{t:'📌 Non classé',id:'none',l:plan.filter(p=>!p.piece_id||!ids.includes(p.piece_id))}]).filter(g=>g.l.length);
    const vus=NT_PIECE?groupes.filter(g=>g.id===NT_PIECE):groupes;
    if(NT_PIECE)html+='<button class="btn btn-g" style="width:100%;justify-content:center;margin:0 0 8px" onclick="ntToutesPieces()"><i class="ti ti-layout-grid"></i> Toutes les pièces</button>';
    html+=vus.map(g=>'<div class="nt-titre">'+esc(g.t)+'</div>'+tri(g.l).map(ligne).join('')).join('')
      ||'<div class="msg">'+(masquees?'✅ Tout est fait ici.':'Aucune ligne de nettoyage pour cette pièce.')+'</div>';
  }else{
    Object.keys(NT_TYPES).forEach(t=>{
      const l=plan.filter(p=>p.type===t);
      if(!l.length)return;
      html+='<div class="nt-titre">'+NT_TYPES[t]+'</div>'+l.map(ligne).join('');
    });
  }
  box.innerHTML=html+ntHist();
}
function ntHist(){
  const rec=NT_JOURNAL.slice(0,12);
  return '<div class="nt-titre">Derniers nettoyages</div>'+(rec.length?rec.map(j=>
    '<div class="nt-hist"><b>'+esc(ntDateFr(j.fait_le))+'</b> · '+esc(j.libelle||'')
    +'<small>par '+esc(j.fait_par||'non renseigné')+(j.produit?' · '+esc(j.produit):'')+(j.observation?' · '+esc(j.observation):'')+'</small></div>').join('')
    :'<div class="nt-hist"><small>Aucun nettoyage enregistré pour le moment.</small></div>');
}

async function ntOuvrir(){
  NT_PIECE=null;NT_FORCE='';
  if(!PROF.creche_id){
    document.getElementById('suiviResult').innerHTML='<div class="msg warn"><i class="ti ti-info-circle"></i> Choisissez d’abord une crèche en haut de la page.</div>';
    return;
  }
  document.getElementById('ovNett').classList.add('on');
  await ntCharger();
}
function ntToutesPieces(){NT_PIECE=null;ntRender();}
/* Ouverture par l'affichette QR d'une pièce (terrain.html?piece=<id>) : la fiche de la pièce, même sans crèche rattachée (direction) */
async function ntOuvrirPiece(id){
  try{
    const{data,error}=await sb.from('nettoyage_pieces').select('id,creche,nom').eq('id',id).eq('actif',true).maybeSingle();
    if(error||!data){toast('Pièce introuvable (affichette d’une autre crèche ou pièce retirée).',true);return;}
    NT_PIECE=data.id;NT_FORCE=(PROF.creche_id&&!PROF.creche_dir)?'':data.creche;
    document.getElementById('ovNett').classList.add('on');
    await ntCharger();
  }catch(e){toast('Pièce introuvable.',true);}
}
function ntFermer(){document.getElementById('ovNett').classList.remove('on');}

/* Produit prévu au plan pour cette ligne (nomenclature commune), '' si aucun */
function ntProduitPrevu(p){
  const x=p&&p.produit_id?NT_PRODUITS.find(q=>q.id===p.produit_id):null;
  return x?x.nom:'';
}
async function ntOuvrirFait(id,propId){
  const p=propId?null:NT_PLAN.find(x=>x.id===id);
  const ep=propId?nlEtat(NT_NL,propId):null;
  if(!p&&!ep)return;
  NT_FAIT_ID=propId?null:id;NT_FAIT_PROP=propId||null;
  document.getElementById('ntFaitTitre').textContent=p?p.libelle:'Matériel : '+ep.prop.nom;
  const d=document.getElementById('ntDate');
  d.max=ntJour();d.min=ntJour(new Date(Date.now()-7*864e5));d.value=ntJour();
  document.getElementById('ntPar').value=PROF.name||'';
  document.getElementById('ntProduit').value='';
  document.getElementById('ntObs').value='';
  document.getElementById('ovNettFait').classList.add('on');
  /* produits d'entretien du stock de la crèche (facultatif : si la lecture est refusée, saisie libre) */
  /* nomenclature commune du réseau (produits_entretien) + articles « Entretien » du stock de la crèche */
  const noms=[];
  const ajouter=l=>(l||[]).forEach(n=>{if(n&&!noms.includes(n))noms.push(n);});
  try{
    const{data}=await sb.from('produits_entretien').select('nom').eq('actif',true).order('categorie').order('ordre').order('nom');
    ajouter((data||[]).map(a=>a.nom));
  }catch(e){}
  try{
    const{data}=await sb.from('articles').select('nom').eq('creche',NT_CRECHE).eq('cat','Entretien').order('nom');
    ajouter((data||[]).map(a=>a.nom));
  }catch(e){}
  const prevu=p?ntProduitPrevu(p):'';
  if(prevu)ajouter([prevu]);
  document.getElementById('ntProduitSel').innerHTML='<option value="">— Aucun / non précisé —</option>'
    +noms.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join('')
    +'<option value="__autre__">✏️ Autre produit (saisir)…</option>';
  /* produit prévu : proposé d'office (rien à chercher), « Autre produit » rouvre la liste */
  const sel=document.getElementById('ntProduitSel'),bloc=document.getElementById('ntProduitPrevu');
  sel.value=prevu||'';
  document.getElementById('ntProduit').value=prevu||'';
  document.getElementById('ntProduit').style.display='none';
  sel.style.display=prevu?'none':'';
  bloc.style.display=prevu?'flex':'none';
  document.getElementById('ntProduitPrevuNom').textContent=prevu;
}
function ntProduitAutre(){
  document.getElementById('ntProduitPrevu').style.display='none';
  document.getElementById('ntProduitSel').style.display='';
}
function ntProduitChoisi(){
  const s=document.getElementById('ntProduitSel').value,i=document.getElementById('ntProduit');
  if(s==='__autre__'){i.value='';i.style.display='';i.focus();}
  else{i.value=s;i.style.display='none';}
}
function ntFermerFait(){document.getElementById('ovNettFait').classList.remove('on');}

/* Ouvert par un QR de pièce avec un code image : quand plus rien ne reste à faire dans la pièce, on verrouille,
   pour que la personne suivante (qui scanne une autre pièce) tape SON code et non celui de la précédente. */
async function ntVerrouillerSiFini(){
  try{
    if(!NT_PIECE||typeof kkTciSessionActive!=='function'||!(await kkTciSessionActive(sb)))return;
    if(NT_PLAN.some(p=>p.piece_id===NT_PIECE&&ntStatut(p).code==='afaire'))return;
    toast('✓ Pièce terminée. Verrouillage…');
    setTimeout(()=>kkTciVerrouiller(sb),1200);
  }catch(e){}
}

/* « ✓ Fait » : enregistre tout de suite (aujourd'hui, nom du compte, produit prévu), sans ouvrir la fiche.
   Les détails (autre produit, date, observation) restent accessibles par le bouton « ⋯ » (ntOuvrirFait). */
async function ntNoterDirect(id,propId){
  if(NT_ENVOI)return;
  const par=(PROF.name||'').trim();
  if(!par){ntOuvrirFait(id,propId);return;}   /* pas de nom sur le compte : la fiche demande « qui » */
  const date=ntJour();
  const p=propId?null:NT_PLAN.find(x=>x.id===id);
  if(!p&&!propId)return;
  if(p){
    const deja=ntStatut(p).code==='ok'&&date>=ntDebut(ntFreq(p));
    if(deja&&!confirm((ntFois(p)>1?'Les '+ntFois(p)+' passages du jour sont déjà notés':'Déjà noté '+NT_PERIODE[ntFreq(p)])+'. Ajouter un nouveau nettoyage ?'))return;
  }
  NT_ENVOI=true;
  try{
    let res;
    if(propId){
      const e=nlEtat(NT_NL,propId);if(!e)return;
      res=await sb.from('nettoyage_journal').insert(nlLigneJournal(NT_CRECHE,e.prop,{date,par,produit:'',observation:''})).select();
    }else{
      res=await sb.from('nettoyage_journal').insert({
        plan_id:p.id,creche:p.creche,type:p.type,libelle:p.libelle,frequence:p.frequence,
        fait_le:date,fait_par:par,produit:ntProduitPrevu(p)||null,observation:null,
        ...(p.piece_id?{piece_id:p.piece_id}:{})
      }).select();
    }
    if(res.error||!res.data||!res.data.length)throw res.error||new Error('refusé');
    toast('✓ Fait, enregistré.');
    await ntCharger(true);
    await ntVerrouillerSiFini();
  }catch(err){
    console.error('[ntNoterDirect]',err);
    toast('Enregistrement impossible : '+((err&&err.message)||'droits insuffisants'),true);
  }finally{NT_ENVOI=false;}
}

async function ntValiderFait(){
  const p=NT_FAIT_PROP?null:NT_PLAN.find(x=>x.id===NT_FAIT_ID);if((!p&&!NT_FAIT_PROP)||NT_ENVOI)return;
  const date=document.getElementById('ntDate').value;
  const par=document.getElementById('ntPar').value.trim();
  if(!date||date>ntJour()){toast('Choisissez une date qui n’est pas dans le futur.',true);return;}
  if(!par){toast('Indiquez qui a fait le nettoyage.',true);return;}
  if(NT_FAIT_PROP){   /* matériel d'une proposition : le nettoyage remet son compteur d'usages à zéro */
    NT_ENVOI=true;
    try{
      const e=nlEtat(NT_NL,NT_FAIT_PROP);
      const{data,error}=await sb.from('nettoyage_journal').insert(nlLigneJournal(NT_CRECHE,e.prop,{
        date,par,produit:document.getElementById('ntProduit').value.trim(),observation:document.getElementById('ntObs').value.trim()
      })).select();
      if(error||!data||!data.length)throw error||new Error('refusé');
      toast('Nettoyage enregistré.');NT_FAIT_PROP=null;ntFermerFait();await ntCharger(true);
    }catch(err){console.error('[ntValiderFait]',err);toast('Enregistrement impossible : '+((err&&err.message)||'droits insuffisants'),true);}
    finally{NT_ENVOI=false;}
    return;
  }
  const deja=ntStatut(p).code==='ok'&&date>=ntDebut(ntFreq(p));
  if(deja&&!confirm((ntFois(p)>1?'Les '+ntFois(p)+' passages du jour sont déjà notés':'Déjà noté '+NT_PERIODE[ntFreq(p)])+'. Ajouter un nouveau nettoyage ?'))return;
  NT_ENVOI=true;
  try{
    const{data,error}=await sb.from('nettoyage_journal').insert({
      plan_id:p.id,creche:p.creche,type:p.type,libelle:p.libelle,frequence:p.frequence,
      fait_le:date,fait_par:par,
      produit:document.getElementById('ntProduit').value.trim()||null,
      observation:document.getElementById('ntObs').value.trim()||null,
      ...(p.piece_id?{piece_id:p.piece_id}:{})
    }).select();
    if(error||!data||!data.length)throw error||new Error('refusé');
    toast('Nettoyage enregistré.');
    ntFermerFait();
    await ntCharger(true);
    await ntVerrouillerSiFini();
  }catch(e){
    console.error('[ntValiderFait]',e);
    toast('Enregistrement impossible : '+((e&&e.message)||'droits insuffisants'),true);
  }finally{NT_ENVOI=false;}
}

document.getElementById('qNett').onclick=ntOuvrir;
