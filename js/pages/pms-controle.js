/* Plan de maîtrise sanitaire — dossier de contrôle (pms.html, préfixe `pmc`).
   Page en LECTURE SEULE pour la direction et les référent·e·s : regroupe les registres tenus dans
   l'Accès terrain (remise en température, réfrigérateur, nettoyages), la nomenclature des produits
   d'entretien et l'identité / le plan écrit saisis dans Documents (modèle pms_sanitaire), pour un
   contrôle (PMI, DDPP). Aucune écriture, aucun SQL : mêmes tables et mêmes droits (RLS) que le PMS de Documents.
   Impression : « Imprimer / PDF » du navigateur (A4 paysage, blocs dépliés). */
const SUPABASE_URL="https://juyrceadazrovlitxceb.supabase.co";
const SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp1eXJjZWFkYXpyb3ZsaXR4Y2ViIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4MjcyMDIsImV4cCI6MjA5NTQwMzIwMn0.yTEoRjhJFm3qj5oY2tLIcCXOWHHbU3rxWoIn47QKmug";
const sb=supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);

const PMC_PRESTA='Les mamans cuisinières du monde (MCM)';
const PMC_FREQ={apres_usage:'Après chaque usage',plusieurs_jour:'Plusieurs fois par jour',quotidien:'Chaque jour',hebdomadaire:'Chaque semaine',mensuel:'Chaque mois'};
/* jour prévu (colonne nettoyage_plan.jour : 'lundi' ou '1:lundi', 5 = dernier) ajouté à la fréquence */
const PMC_JOURS={lundi:'lundi',mardi:'mardi',mercredi:'mercredi',jeudi:'jeudi',vendredi:'vendredi'};
function pmcJourLib(l){
  const j=String(l.jour||'');if(!j)return '';
  const m=j.split(':'),nom=PMC_JOURS[m[m.length-1]];if(!nom)return '';
  if(l.frequence==='hebdomadaire'&&m.length===1)return 'le '+nom;
  if(l.frequence==='mensuel'&&m.length===2){const n=+m[0];return 'le '+(n===5?'dernier':n===1?'1er':n+'e')+' '+nom;}
  return '';
}
/* pro prévue : horaire du planning des pros (colonne nettoyage_plan.horaire, 'HH:MM-HH:MM' ou 'HH:MM') */
function pmcHeureLib(l){const m=/^(\d{1,2}):(\d{2})(?:-(\d{1,2}):(\d{2}))?/.exec(String(l.horaire||''));if(!m)return '';const f=(h,mi)=>(+h)+'h'+(mi==='00'?'':mi);return f(m[1],m[2])+(m[3]?'-'+f(m[3],m[4]):'');}
const pmcFreqJour=l=>{const f=l.frequence==='plusieurs_jour'&&l.fois_par_jour?l.fois_par_jour+' fois par jour':(PMC_FREQ[l.frequence]||l.frequence),j=[pmcJourLib(l),pmcHeureLib(l)?'pro du '+pmcHeureLib(l):''].filter(Boolean).join(', ');return j?f+' ('+j+')':f;};
const PMC_TYPE={jeux:'Jeux et jouets',espace:'Espaces et mobilier'};
const PMC_CAT={detergent:'Détergent',detergent_desinfectant:'Détergent-désinfectant',desinfectant_alimentaire:'Désinfectant alimentaire',vaisselle:'Vaisselle et biberonnerie',lessive:'Linge et lessive',sols:'Sols',vitres:'Vitres et surfaces',sanitaires:'Sanitaires et détartrage',mains:'Hygiène des mains',autre:'Autre'};
/* tableaux du plan écrit (clés de pms_json, à garder en phase avec PMS_TABLES de js/pages/documents/07-pms-sanitaire.js) */
const PMC_PLAN=[
  ['ct','Contacts utiles',['Contact','Nom et téléphone']],
  ['bp','Bonnes pratiques d’hygiène',['Thème','Règle','Preuve / fréquence']],
  ['hz','Analyse des dangers',['Étape','Danger','Mesure de maîtrise','Limite à respecter','Si non conforme']],
  ['so','Contrôle de la sonde de température',['Contrôle','Comment','Quand']],
  ['tr','Documents de traçabilité',['Document','Contenu','Durée de conservation']],
  ['nc','Non-conformités, TIAC et alertes',['Situation','Action immédiate','Suite à donner']],
  ['fo','Formation, vérification et mise à jour',['Action','Qui','Fréquence']]
];
const PMC_MOMENTS=['matin','avant_four','soir'];

let PMC={moi:null,creches:[],creche:null,jours:30,n:0};

function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function $(id){return document.getElementById(id);}
function pmcEtat(html){const e=$('etat');e.innerHTML=html;e.hidden=!html;}
const pmcCourt=nom=>String(nom||'').replace(/^Koalakids\s+/i,'').replace(/^Toulon\s+/i,'').trim()||nom;
const pmcJourAvant=n=>{const d=new Date(Date.now()-n*864e5);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const pmcDate=d=>d?new Date(String(d).slice(0,10)+'T12:00:00').toLocaleDateString('fr-FR'):'';
const pmcTemp=t=>t==null?'':String(t).replace('.',',')+' °C';
const pmcHeure=h=>String(h||'').slice(0,5);
const pmcOuiNon=(ok,vide)=>vide?'<td>—</td>':ok===false?'<td class="non">Non</td>':'<td class="oui">Oui</td>';

/* lecture paginée d'un registre (jamais tronquée à 1000 lignes) */
async function pmcLire(table,cols,cle,depuis){
  const rows=[];
  for(let off=0;;off+=1000){
    const r=await sb.from(table).select(cols).eq('creche',cle).gte('fait_le',depuis)
      .order('fait_le',{ascending:false}).order('created_at',{ascending:false}).range(off,off+999);
    if(r.error)throw r.error;
    rows.push(...(r.data||[]));
    if((r.data||[]).length<1000)break;
  }
  return rows;
}
/* une source qui échoue n'empêche pas les autres de s'afficher */
async function pmcEssai(fn){
  try{return {data:await fn(),erreur:''};}
  catch(e){console.error('[pms]',e);return {data:null,erreur:(e&&e.message)||'erreur'};}
}

/* ---------- chargement de la crèche choisie ---------- */
async function pmcCharger(){
  const jeton=++PMC.n,cr=PMC.creche;if(!cr)return;
  const cle=pmcCourt(cr.name),depuis=pmcJourAvant(PMC.jours),depuisNett=pmcJourAvant(Math.max(PMC.jours,62));
  pmcEtat('Lecture des registres…');$('contenu').hidden=true;
  const [remise,frigo,plan,journal,produits,etab,pms]=await Promise.all([
    pmcEssai(()=>pmcLire('remise_temperature_journal','fait_le,plat,temp_chauffe,heure_chauffe,temp_fin,heure_fin,temp_mixage,conforme,observation,fait_par,created_at',cle,depuis)),
    pmcEssai(()=>pmcLire('frigo_temperature_journal','fait_le,moment,temperature,heure,conforme,observation,fait_par,created_at',cle,depuis)),
    pmcEssai(async()=>{
      const q=c=>sb.from('nettoyage_plan').select(c).eq('creche',cle).eq('actif',true).order('type').order('ordre');
      let r=await q('id,type,libelle,frequence,methode,ordre,produit_id,piece_id,jour,horaire,fois_par_jour');
      if(r.error)r=await q('id,type,libelle,frequence,methode,ordre,produit_id,piece_id,jour,horaire');
      if(r.error)r=await q('id,type,libelle,frequence,methode,ordre,produit_id,piece_id,jour');
      if(r.error)r=await q('id,type,libelle,frequence,methode,ordre,produit_id,piece_id');
      if(r.error)r=await q('id,type,libelle,frequence,methode,ordre,produit_id');
      if(r.error)r=await q('id,type,libelle,frequence,methode,ordre');
      if(r.error)throw r.error;return r.data||[];}),
    pmcEssai(()=>pmcLire('nettoyage_journal','plan_id,type,libelle,fait_le,fait_par,produit,observation,created_at',cle,depuisNett)),
    pmcEssai(async()=>{
      const r=await sb.from('produits_entretien').select('id,code,nom,categorie,usage,dilution,rincage,contact_alimentaire,precautions').eq('actif',true).order('categorie').order('ordre').order('nom');
      if(r.error)throw r.error;return r.data||[];}),
    pmcEssai(async()=>{const r=await sb.from('etablissements').select('*').eq('creche_id',cr.id).maybeSingle();if(r.error)throw r.error;return r.data||{};}),
    pmcEssai(async()=>{
      const d=await sb.from('documents_koala').select('id').eq('template_key','pms_sanitaire');
      const ids=((d&&d.data)||[]).map(x=>x.id);if(!ids.length)return null;
      const r=await sb.from('documents_reponses').select('donnees,updated_at').in('document_id',ids).eq('creche_id',cr.id).is('enfant_id',null).order('updated_at',{ascending:false}).limit(1);
      if(r.error)throw r.error;return (r.data&&r.data[0])||null;})
  ]);
  if(jeton!==PMC.n)return;   /* la crèche ou la période a changé pendant la lecture */
  /* pièces et plan de la crèche (sql/nettoyage_pieces.sql) : facultatifs, sans eux le tableau reste à plat */
  /* version signée en vigueur du PMS et réponses au questionnaire d'activités (sql/pms_questionnaire.sql) : facultatives */
  const versions=await pmcEssai(async()=>{const r=await sb.from('pms_versions').select('numero,publiee_le,publiee_par_nom,signataires,reponses,pieces,changements,contenu').eq('creche',cle).order('numero',{ascending:false});if(r.error)throw r.error;return r.data||[];});
  const activites=await pmcEssai(async()=>{const r=await sb.from('pms_activites').select('reponses').eq('creche',cle).maybeSingle();if(r.error)throw r.error;return r.data?r.data.reponses||{}:null;});
  const pieces=await pmcEssai(async()=>{const r=await sb.from('nettoyage_pieces').select('id,nom,icone,ordre,zone').eq('creche',cle).eq('actif',true).order('ordre').order('nom');if(r.error)throw r.error;return r.data||[];});
  /* matériel des propositions ludiques et épidémies (sql/nettoyage_propositions_ludiques.sql) : facultatif */
  let nl=null;try{const D=await nlCharger(nlLecteurSb(sb),cle);nl=D.ok?D:null;}catch(e){nl=null;}
  const dd={plan:plan.data||[],journal:journal.data||[],produits:produits.data,pieces:pieces.data||[]};
  const planImg=(plan.data&&journal.data&&pieces.data&&pieces.data.length)?await pmcPlanColore(dd,cle):null;
  PMC.data={cr,remise,frigo,plan,journal,produits,etab,pms,pieces:pieces.data||[],planImg,versions,activites,nl};
  pmcDessiner();
}

/* Plan de la crèche coloré selon la période : vert = chaque ligne de la pièce notée au moins une fois, orange = au moins une ligne sans passage, gris = aucune ligne. */
async function pmcPlanColore(d,cle){
  try{
    const zones=d.pieces.filter(p=>p.zone&&p.zone.p&&p.zone.p.length>=3);
    const im=await sb.from('nettoyage_plans_images').select('image_path').eq('creche',cle).limit(1);
    const chemin=!im.error&&im.data&&im.data[0]?im.data[0].image_path:'';
    if(!chemin||!zones.length)return null;
    const sg=await sb.storage.from('nettoyage-plans').createSignedUrl(chemin,300);
    if(sg.error||!sg.data)return null;
    const url=URL.createObjectURL(await (await fetch(sg.data.signedUrl)).blob());
    const img=await new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ko(new Error('plan illisible'));i.src=url;});
    const e=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));
    const cv=document.createElement('canvas');cv.width=Math.round(img.naturalWidth*e);cv.height=Math.round(img.naturalHeight*e);
    const g=cv.getContext('2d');g.drawImage(img,0,0,cv.width,cv.height);URL.revokeObjectURL(url);
    const syn=pmcNettSynthese(d,PMC.jours);
    zones.forEach(p=>{
      const l=syn.filter(x=>x.pieceId===p.id),ok=l.length&&l.every(x=>x.n>0);
      g.beginPath();p.zone.p.forEach((q,i)=>i?g.lineTo(q[0]*cv.width,q[1]*cv.height):g.moveTo(q[0]*cv.width,q[1]*cv.height));g.closePath();
      g.fillStyle=!l.length?'rgba(138,143,152,.25)':ok?'rgba(31,157,92,.32)':'rgba(240,138,36,.34)';g.fill();
      g.lineWidth=Math.max(2,cv.width/500);g.strokeStyle=!l.length?'#8a8f98':ok?'#1f9d5c':'#f08a24';g.stroke();
      const xs=p.zone.p.map(q=>q[0]),ys=p.zone.p.map(q=>q[1]);
      const cx=(Math.min(...xs)+Math.max(...xs))/2*cv.width,cy=(Math.min(...ys)+Math.max(...ys))/2*cv.height;
      g.font='bold '+Math.round(cv.width/70)+'px Arial';g.textAlign='center';g.lineWidth=4;g.strokeStyle='#fff';g.fillStyle='#222';
      g.strokeText(p.nom,cx,cy);g.fillText(p.nom,cx,cy);
    });
    return cv.toDataURL('image/jpeg',0.85);
  }catch(e){return null;}
}

/* ---------- calculs ---------- */
function pmcRemiseLignes(rows){
  return rows.map(x=>({date:pmcDate(x.fait_le),plat:x.plat||'',
    chauffe:[pmcTemp(x.temp_chauffe),pmcHeure(x.heure_chauffe)].filter(Boolean).join(' · '),
    fin:[pmcTemp(x.temp_fin),pmcHeure(x.heure_fin)].filter(Boolean).join(' · '),
    mixage:pmcTemp(x.temp_mixage),ouvert:x.temp_fin==null,nc:x.temp_fin!=null&&x.conforme===false,
    obs:(x.temp_fin==null?'Température au service non saisie. ':'')+(x.observation||''),visa:x.fait_par||'non renseigné'}));
}
/* une ligne par jour : dernier relevé de chaque moment */
function pmcFrigoLignes(rows){
  const res=[];
  [...new Set(rows.map(x=>x.fait_le))].forEach(j=>{
    const ms=PMC_MOMENTS.map(m=>rows.find(x=>x.fait_le===j&&x.moment===m)),vus=ms.filter(Boolean);
    const cel=r=>r?pmcTemp(r.temperature)+(r.heure?' · '+pmcHeure(r.heure):''):'—';
    res.push({jour:j,date:pmcDate(j),cel:ms.map(cel),nc:vus.some(x=>x.conforme===false),
      obs:vus.map(x=>x.observation).filter(Boolean).join(' / '),visa:[...new Set(vus.map(x=>x.fait_par).filter(Boolean))].join(', ')||'non renseigné',
      dernier:vus.length?vus[vus.length-1]:null});
  });
  return res;
}
function pmcNettSynthese(d,jours){
  const lim=pmcJourAvant(jours),ordF=Object.keys(PMC_FREQ),rang=(a,t)=>{const i=t.indexOf(a);return i<0?t.length:i;};
  const prodNom=id=>{const p=id&&d.produits&&d.produits.find(x=>x.id===id);return p?p.nom:'';};
  const pcs=d.pieces||[],rp=l=>{const i=pcs.findIndex(x=>x.id===l.piece_id);return i<0?pcs.length:i;};
  const plan=d.plan.map((l,i)=>({l,i})).sort((a,b)=>(pcs.length?rp(a.l)-rp(b.l):rang(a.l.type,['jeux','espace'])-rang(b.l.type,['jeux','espace']))||rang(a.l.frequence,ordF)-rang(b.l.frequence,ordF)||a.i-b.i).map(x=>x.l);
  return plan.map(l=>{
    const pc=pcs.find(x=>x.id===l.piece_id);
    const fait=d.journal.filter(x=>x.plan_id===l.id),rec=fait.filter(x=>x.fait_le>=lim),der=fait[0];
    const prods=[...new Set(rec.map(x=>String(x.produit||'').trim()).filter(Boolean))];
    return {type:pcs.length?(pc?pc.nom:'Non classé'):(PMC_TYPE[l.type]||l.type),pieceId:l.piece_id||null,libelle:l.libelle,freq:pmcFreqJour(l),n:rec.length,
      der:der?pmcDate(der.fait_le):'aucun',par:der?(der.fait_par||'non renseigné'):'—',
      prod:prods.join(', ')||(prodNom(l.produit_id)?'Prévu : '+prodNom(l.produit_id):'—')};
  });
}

/* ---------- affichage ---------- */
function pmcTable(entetes,lignes,classes){
  return '<table><tr>'+entetes.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr>'+lignes.join('')+'</table>';
}
function pmcIndispo(erreur,nom){
  return '<p class="note">'+esc(nom)+' indisponible ('+esc(erreur)+'). Demandez à la direction de vérifier que le script SQL correspondant a été appliqué.</p>';
}
function pmcBloc(titre,pastille,corps,ouvert){
  return '<details class="bloc"'+(ouvert?' open':'')+'><summary>'+esc(titre)+(pastille?' <span class="pastille '+pastille.cl+'">'+esc(pastille.t)+'</span>':'')+'</summary><div class="corps">'+corps+'</div></details>';
}
function pmcPl(n,mot){return n+' '+mot+(n>1?'s':'');}

/* Version du PMS en vigueur : numéro, date, signataires, parties, et écart avec l'état actuel de la crèche */
const PMC_QUEST={traiteur:'Repas livrés par un traiteur',rmt:'Remise en température sur place',sur_place:'Repas préparés sur place',gouters:'Goûters préparés ou fournis par la crèche',biberons:'Biberons préparés ou réchauffés',chauffe:'Chauffe-biberon',lait:'Lait maternel conservé au froid',pai:'PAI ou allergie connue',medic:'Médicaments conservés au froid',jardin:'Jardin ou terrasse',sable:'Bac à sable',linge:'Linge lavé sur place'};
function pmcVersionEcarts(d){
  const v=d.versions&&d.versions.data&&d.versions.data[0];if(!v)return [];
  const c=[],av=v.reponses||{},a=d.activites&&d.activites.data;
  if(a)Object.keys(PMC_QUEST).forEach(k=>{if(!!av[k]!==!!a[k])c.push('Réponse modifiée : « '+PMC_QUEST[k]+' » → '+(a[k]?'oui':'non'));});
  const anc=v.pieces||[],act=(d.pieces||[]).map(p=>p.nom);
  act.filter(x=>!anc.includes(x)).forEach(x=>c.push('Pièce ajoutée au plan : « '+x+' »'));
  anc.filter(x=>!act.includes(x)).forEach(x=>c.push('Pièce retirée du plan : « '+x+' »'));
  return c;
}
function pmcVersionHtml(d){
  if(d.versions.erreur)return '<p class="note">Versions du PMS indisponibles ('+esc(d.versions.erreur)+').</p>';
  const vs=d.versions.data||[],v=vs[0];
  if(!v)return '<p class="note">Aucune version signée du PMS n’est publiée pour cette crèche (Documents › Plan de maîtrise sanitaire › « Publier une version »).</p>';
  const ec=pmcVersionEcarts(d),c=v.contenu||{},mods=c.modules||[];
  return '<p><b>PMS en vigueur : version '+v.numero+'</b>, publiée le '+esc(pmcDate(v.publiee_le))+(v.signataires?' · signataires : '+esc(v.signataires):'')+'</p>'
    +(ec.length?'<p class="note"><b>⚠ L’activité ou les locaux ont changé depuis cette version :</b></p><ul>'+ec.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><p class="note">Une nouvelle version est à publier.</p>'
      :'<p class="note">✓ Rien n’a changé depuis cette version (réponses au questionnaire d’activités et pièces du plan).</p>')
    +(mods.length?'<p class="note">Parties de cette version : '+mods.map(esc).join(' · ')+'.</p>':'')
    +(vs.length>1?'<h4>Historique</h4><ul>'+vs.map(x=>'<li>Version '+x.numero+' — '+esc(pmcDate(x.publiee_le))+(x.signataires?' — '+esc(x.signataires):'')+'</li>').join('')+'</ul>':'');
}

function pmcIdentiteHtml(d){
  const cr=d.cr,et=d.etab.data||{},saisi=(d.pms.data&&d.pms.data.donnees)||{};
  const pris=(cle,def)=>String(saisi[cle]||'').trim()||def||'';
  const horaires=(et.heure_ouverture||et.heure_fermeture)?pmcHeure(et.heure_ouverture)+' – '+pmcHeure(et.heure_fermeture):'';
  const cap=cr.capacity?cr.capacity+' enfants':'';
  const pmi=[et.pmi_numero,et.pmi_date?'du '+pmcDate(et.pmi_date):''].filter(Boolean).join(' ');
  const lignes=[
    ['Crèche',cr.name],
    ['Adresse',pris('pms_adresse',cr.addr||et.adresse_site)],
    ['Gestionnaire · SIRET',[pris('pms_gest',et.raison_sociale),pris('pms_siret',et.siret)].filter(Boolean).join(' · ')],
    ['Représentant',pris('pms_rep',[et.representant_nom,et.representant_qualite].filter(Boolean).join(', '))],
    ['Téléphone · e-mail',[pris('pms_tel',et.telephone),pris('pms_mail',et.email)].filter(Boolean).join(' · ')],
    ['Agrément PMI',pris('pms_pmi',pmi)],
    ['Capacité · horaires',[pris('pms_cap',cap),pris('pms_horaires',horaires)].filter(Boolean).join(' · ')],
    ['Responsable du PMS',pris('pms_resp')],
    ['Référent·e hygiène',pris('pms_hyg')],
    ['Prestataire repas',pris('pms_presta',PMC_PRESTA)],
    ['PMS',[saisi.pms_version?'Version '+saisi.pms_version:'',d.pms.data&&d.pms.data.updated_at?'enregistré le '+pmcDate(d.pms.data.updated_at):'',saisi.pms_ddpp_date?'déclaration DDPP du '+pmcDate(saisi.pms_ddpp_date):''].filter(Boolean).join(' · ')]
  ];
  const manque=!d.pms.data;
  return '<table class="id">'+lignes.map(l=>'<tr><th>'+esc(l[0])+'</th><td>'+(l[1]?esc(l[1]):'<span style="color:#6b6b72">non renseigné</span>')+'</td></tr>').join('')+'</table>'
    +(manque&&!d.pms.erreur?'<p class="note">Aucun PMS enregistré pour cette crèche dans Documents : responsables, version et plan écrit y sont à saisir.</p>':'')
    +(d.pms.erreur?pmcIndispo(d.pms.erreur,'Le PMS enregistré'):'');
}
function pmcRemiseHtml(d,l){
  if(d.remise.erreur)return pmcIndispo(d.remise.erreur,'Le registre de remise en température');
  if(!l.length)return '<p class="note">Aucun relevé sur la période (saisie dans Accès terrain › Remise en température).</p>';
  return '<p class="note">Critère du PMS : 63 °C à cœur minimum au moment du service. Relevés saisis par les équipes dans l’Accès terrain.</p>'
    +pmcTable(['Date','Plat','Mise en chauffe','Service (fin de chauffe)','Après mixage (facultatif)','Conforme','Observation','Visa'],
      l.map(x=>'<tr'+(x.nc?' class="nc"':'')+'><td>'+esc(x.date)+'</td><td>'+esc(x.plat)+'</td><td>'+esc(x.chauffe)+'</td><td>'+esc(x.fin)+'</td><td>'+esc(x.mixage)+'</td>'+pmcOuiNon(!x.nc,x.ouvert)+'<td>'+esc(x.obs)+'</td><td>'+esc(x.visa)+'</td></tr>'));
}
function pmcFrigoHtml(d,l){
  if(d.frigo.erreur)return pmcIndispo(d.frigo.erreur,'Le registre de température du réfrigérateur');
  if(!l.length)return '<p class="note">Aucun relevé sur la période (saisie dans Accès terrain › Remise en température).</p>';
  return '<p class="note">Critère : 4 °C maximum. Trois relevés par jour : matin, avant la mise au four, fin de journée.</p>'
    +pmcTable(['Date','Matin','Avant le four','Fin de journée','Conforme','Observation','Visa'],
      l.map(x=>'<tr'+(x.nc?' class="nc"':'')+'><td>'+esc(x.date)+'</td>'+x.cel.map(c=>'<td>'+esc(c)+'</td>').join('')+pmcOuiNon(!x.nc,false)+'<td>'+esc(x.obs)+'</td><td>'+esc(x.visa)+'</td></tr>'));
}
/* Matériel des propositions ludiques : règles d'usage, état du matériel, périodes d'épidémie (lecture seule) */
function pmcLudiqueHtml(d){
  const D=d.nl;if(!D)return '';
  const liste=nlListe(D),ep=nlEpidemie(D),dus=liste.filter(e=>e.du).length;
  const regles=NL_CATS.map(c=>{const r=nlRegleCat(D,c)||{},df=NL_DEFAUT[c]||NL_DEFAUT_AUTRE;return '<tr><td>'+esc(c)+'</td><td>'+(r.usages!=null?r.usages:df.u)+'</td><td>'+(r.jours_max!=null?r.jours_max:df.j)+' j</td><td>'+(r.usages_epidemie!=null?r.usages_epidemie:df.ue)+' usage(s) · '+(r.jours_max_epidemie!=null?r.jours_max_epidemie:df.je)+' j</td></tr>';});
  const epid=nlEpidemiesPeriode(D,pmcJourAvant(365));
  return '<h4>Matériel des propositions ludiques</h4>'
    +'<p class="note">Une proposition placée au planning compte pour un usage ; son matériel est nettoyé quand le seuil de sa catégorie est atteint ou au délai maximum. En épidémie, seuils renforcés et lignes à fréquence fixe du plan renforcées d’un cran (jeux et espaces).</p>'
    +(ep?'<p class="note" style="color:#b91c1c"><b>🦠 Épidémie en cours : '+esc(ep.motif)+'</b> depuis le '+esc(pmcDate(ep.debut))+'</p>':'')
    +pmcTable(['Catégorie','Usages avant nettoyage','Délai max','En épidémie'],regles)
    +(liste.length?'<p class="note">'+(dus?dus+' matériel(s) à nettoyer à ce jour (lignes en rouge).':'Tout le matériel utilisé est nettoyé à ce jour.')+'</p>'
      +pmcTable(['Proposition','Catégorie','Usages depuis le dernier nettoyage','Dernier nettoyage','État'],
        liste.map(e=>'<tr'+(e.du?' class="nc"':'')+'><td>'+esc(e.prop.nom)+'</td><td>'+esc(e.prop.cat||'')+'</td><td>'+e.n+' / '+e.seuil+'</td><td>'+(e.dernier?esc(pmcDate(e.dernier.fait_le))+(e.dernier.fait_par?' · '+esc(e.dernier.fait_par):''):'—')+'</td><td>'+esc(nlTexteEtat(e))+'</td></tr>')):'')
    +(epid.length?'<h4>Périodes d’épidémie (12 derniers mois)</h4>'+pmcTable(['Motif','Début','Fin','Nettoyages notés'],
      epid.map(e=>'<tr><td>'+esc(e.motif)+'</td><td>'+esc(pmcDate(e.debut))+'</td><td>'+(e.fin?esc(pmcDate(e.fin)):'en cours')+'</td><td>'+(e.nb==null?'—':e.nb)+'</td></tr>')):'');
}
function pmcNettHtml(d,syn){
  if(d.plan.erreur||d.journal.erreur)return pmcIndispo(d.plan.erreur||d.journal.erreur,'Le registre des nettoyages');
  if(!syn.length)return '<p class="note">Aucun plan de nettoyage défini pour cette crèche (Stock › Nettoyages).</p>'+pmcLudiqueHtml(d);
  const lim=pmcJourAvant(PMC.jours),det=d.journal.data.filter(x=>x.fait_le>=lim);
  return (d.planImg?'<p class="note">Avancement par pièce sur la période : vert = chaque ligne de la pièce notée au moins une fois, orange = au moins une ligne sans passage, gris = aucune ligne.</p><img src="'+d.planImg+'" alt="Plan de la crèche" style="max-width:100%;width:620px;border:1px solid #ddd;border-radius:6px;margin-bottom:10px">':'')
    +pmcTable([(d.pieces&&d.pieces.length)?'Pièce':'Type','Jeux / espace','Fréquence','Fait (période)','Dernier','Fait par','Produits utilisés'],
      syn.map(l=>'<tr'+(l.n===0?' class="nc"':'')+'><td>'+esc(l.type)+'</td><td>'+esc(l.libelle)+'</td><td>'+esc(l.freq)+'</td><td>'+l.n+'</td><td>'+esc(l.der)+'</td><td>'+esc(l.par)+'</td><td>'+esc(l.prod)+'</td></tr>'))
    +'<p class="note">Les lignes en rouge n’ont aucun nettoyage enregistré sur la période.</p>'
    +'<h4>Détail de la période ('+pmcPl(det.length,'nettoyage')+')</h4>'
    +(det.length?pmcTable(['Date','Pièce','Jeux / espace','Fait par','Produit','Observation'],
      det.map(x=>{const lp=(d.plan.data||[]).find(p=>p.id===x.plan_id),pc=lp&&(d.pieces||[]).find(p=>p.id===lp.piece_id);return '<tr><td>'+esc(pmcDate(x.fait_le))+'</td><td>'+esc(pc?pc.nom:'—')+'</td><td>'+esc(x.libelle)+'</td><td>'+esc(x.fait_par||'non renseigné')+'</td><td>'+esc(x.produit||'')+'</td><td>'+esc(x.observation||'')+'</td></tr>';})):'<p class="note">Aucun nettoyage enregistré sur la période.</p>')
    +pmcLudiqueHtml(d);
}
function pmcProduitsHtml(d){
  if(d.produits.erreur)return pmcIndispo(d.produits.erreur,'La nomenclature des produits');
  if(!d.produits.data.length)return '<p class="note">Aucun produit dans la nomenclature (Stock › Produits d’entretien).</p>';
  return pmcTable(['Code','Produit','Catégorie','Usage','Dilution','Rinçage','Précautions'],
    d.produits.data.map(p=>'<tr><td>'+esc(p.code)+'</td><td>'+esc(p.nom)+(p.contact_alimentaire?' (contact alimentaire)':'')+'</td><td>'+esc(PMC_CAT[p.categorie]||p.categorie)+'</td><td>'+esc(p.usage||'')+'</td><td>'+esc(p.dilution||'')+'</td><td>'+(p.rincage?'oui':'non')+'</td><td>'+esc(p.precautions||'')+'</td></tr>'));
}
function pmcPlanEcritHtml(d){
  let s=null;
  try{const j=d.pms.data&&d.pms.data.donnees&&d.pms.data.donnees.pms_json;s=j?JSON.parse(j):null;}catch(e){s=null;}
  const tables=s&&s.t&&typeof s.t==='object'?PMC_PLAN.filter(p=>Array.isArray(s.t[p[0]])):[];
  if(!tables.length)return '<p class="note">Le contenu du plan (bonnes pratiques, analyse des dangers, traçabilité…) est le modèle type de Documents, non personnalisé pour cette crèche. Ouvrez « PMS complet (Documents) » pour le consulter et l’exporter en PDF.</p>';
  return tables.map(p=>'<h4>'+esc(p[1])+'</h4>'+pmcTable(p[2],s.t[p[0]].filter(r=>Array.isArray(r)&&r.some(c=>String(c||'').trim())).map(r=>'<tr>'+p[2].map((c,j)=>'<td>'+esc(r[j]||'')+'</td>').join('')+'</tr>'))).join('')
    +'<p class="note">Seuls les tableaux personnalisés pour cette crèche sont repris ici. Le plan complet (texte, fiches vierges) s’exporte en PDF depuis Documents.</p>';
}

function pmcDessiner(){
  const d=PMC.data,cr=d.cr;
  const remise=d.remise.data?pmcRemiseLignes(d.remise.data):[],frigo=d.frigo.data?pmcFrigoLignes(d.frigo.data):[];
  const syn=(d.plan.data&&d.journal.data)?pmcNettSynthese({plan:d.plan.data,journal:d.journal.data,produits:d.produits.data,pieces:d.pieces},PMC.jours):[];
  const rNc=remise.filter(x=>x.nc).length,rOuv=remise.filter(x=>x.ouvert).length,fNc=frigo.filter(x=>x.nc).length;
  const nNett=d.journal.data?d.journal.data.filter(x=>x.fait_le>=pmcJourAvant(PMC.jours)).length:0,nSans=syn.filter(l=>l.n===0).length;
  const dernierFrigo=frigo.length&&frigo[0].dernier?frigo[0].dernier:null;
  const periode=PMC.jours===14?'14 derniers jours':PMC.jours===30?'30 derniers jours':PMC.jours===90?'3 derniers mois':'12 derniers mois';
  const carte=(cl,t,gros,sous)=>'<div class="carte'+(cl?' '+cl:'')+'"><h3>'+esc(t)+'</h3><div class="gros">'+esc(gros)+'</div><div class="sous">'+esc(sous)+'</div></div>';
  $('synthese').innerHTML=
    (d.remise.erreur?carte('','Remise en température','—','registre indisponible'):carte(rNc?'ko':'ok','Remise en température',pmcPl(remise.length,'plat'),rNc?pmcPl(rNc,'non conforme'):'aucun non conforme'+(remise.length?' · dernier relevé le '+remise[0].date:'')+(rOuv?' · '+rOuv+' sans fin de réchauffe':'')))
   +(d.frigo.erreur?carte('','Réfrigérateur','—','registre indisponible'):carte(fNc?'ko':'ok','Réfrigérateur',fNc?pmcPl(fNc,'jour')+' non conforme'+(fNc>1?'s':''):'Conforme',pmcPl(frigo.length,'jour')+' relevé'+(frigo.length>1?'s':'')+(dernierFrigo?' · dernier : '+pmcTemp(dernierFrigo.temperature)+' le '+pmcDate(dernierFrigo.fait_le):'')))
   +((d.plan.erreur||d.journal.erreur)?carte('','Nettoyages','—','registre indisponible'):carte(nSans?'ko':'ok','Nettoyages',pmcPl(nNett,'nettoyage'),syn.length?(nSans?pmcPl(nSans,'ligne')+' du plan sans passage sur la période':pmcPl(syn.length,'ligne')+' du plan, toutes passées'):'aucun plan défini'))
   +(d.versions.erreur?'':(()=>{const v=d.versions.data&&d.versions.data[0],ec=pmcVersionEcarts(d);return carte(!v?'':ec.length?'ko':'ok','PMS en vigueur',v?'Version '+v.numero:'—',!v?'aucune version publiée':ec.length?pmcPl(ec.length,'changement')+' depuis la publication':'à jour · publiée le '+pmcDate(v.publiee_le));})())
   +carte('','Produits d’entretien',d.produits.data?pmcPl(d.produits.data.length,'produit'):'—','nomenclature commune du réseau');
  $('blocs').innerHTML=
     pmcBloc('1. Identité de la crèche et responsables',null,pmcVersionHtml(d)+pmcIdentiteHtml(d),true)
    +pmcBloc('2. Remise en température des plats',d.remise.erreur?null:{cl:rNc?'ko':'ok',t:pmcPl(remise.length,'relevé')+(rNc?' · '+rNc+' non conforme'+(rNc>1?'s':''):' · 0 non conforme')},pmcRemiseHtml(d,remise),true)
    +pmcBloc('3. Température du réfrigérateur',d.frigo.erreur?null:{cl:fNc?'ko':'ok',t:fNc?pmcPl(fNc,'jour')+' non conforme'+(fNc>1?'s':''):'conforme'},pmcFrigoHtml(d,frigo),true)
    +pmcBloc('4. Nettoyage des jeux et des espaces',(d.plan.erreur||d.journal.erreur)?null:{cl:nSans?'ko':'ok',t:pmcPl(nNett,'nettoyage')},pmcNettHtml(d,syn),true)
    +pmcBloc('5. Produits d’entretien (nomenclature du réseau)',d.produits.data?{cl:'',t:pmcPl(d.produits.data.length,'produit')}:null,pmcProduitsHtml(d),false)
    +pmcBloc('6. Le plan écrit (contacts, bonnes pratiques, analyse des dangers…)',null,pmcPlanEcritHtml(d),false);
  /* à l'impression, tous les blocs sont dépliés */
  $('entete-print-sous').textContent=cr.name+' · '+periode+' (depuis le '+pmcDate(pmcJourAvant(PMC.jours))+') · édité le '+new Date().toLocaleDateString('fr-FR');
  pmcEtat('');$('contenu').hidden=false;
}

/* ---------- démarrage ---------- */
window.addEventListener('beforeprint',()=>{document.querySelectorAll('details.bloc').forEach(e=>{e.dataset.avant=e.open?'1':'';e.open=true;});});
window.addEventListener('afterprint',()=>{document.querySelectorAll('details.bloc').forEach(e=>{e.open=e.dataset.avant==='1';});});

/* Signature numérique « Vu par la direction » : tracée à l'écran, imprimée avec le dossier.
   Rien n'est enregistré (page en lecture seule) : la signature disparaît au rechargement. */
function pmcSignature(){
  const c=$('sig-canvas');if(!c)return;
  const ctx=c.getContext('2d');
  const MIN=24;let on=false,ink=0,last=null;
  function dim(){const r=c.getBoundingClientRect();if(!r.width)return;
    const img=ink>=MIN?c.toDataURL():null;
    c.width=r.width*2;c.height=r.height*2;
    ctx.setTransform(2,0,0,2,0,0);ctx.lineWidth=2;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#2B2740';
    if(img){const i=new Image();i.onload=()=>ctx.drawImage(i,0,0,r.width,r.height);i.src=img;}}
  const pt=e=>{const b=c.getBoundingClientRect();return[e.clientX-b.left,e.clientY-b.top];};
  const date=()=>{$('sig-date').textContent=ink>=MIN?new Date().toLocaleDateString('fr-FR'):'…………………';};
  c.addEventListener('pointerdown',e=>{e.preventDefault();c.setPointerCapture(e.pointerId);on=true;last=pt(e);ctx.beginPath();ctx.moveTo(...last);});
  c.addEventListener('pointermove',e=>{if(!on)return;e.preventDefault();const p=pt(e);ink+=Math.hypot(p[0]-last[0],p[1]-last[1]);last=p;ctx.lineTo(...p);ctx.stroke();});
  const fin=()=>{if(!on)return;on=false;
    if(ink<MIN){ctx.clearRect(0,0,c.width,c.height);ink=0;}
    date();};
  c.addEventListener('pointerup',fin);c.addEventListener('pointercancel',fin);
  /* signature reçue du téléphone : posée dans le cadre */
  PMC.poserSignature=url=>{const i=new Image();i.onload=()=>{const r=c.getBoundingClientRect();
    ctx.clearRect(0,0,r.width,r.height);
    const k=Math.min(r.width/i.width,r.height/i.height,1);
    const w=i.width*k,h=i.height*k;ctx.drawImage(i,(r.width-w)/2,(r.height-h)/2,w,h);
    ink=MIN+1;date();};i.src=url;};
  $('sig-mobile').onclick=pmcSignerMobile;
  $('sig-effacer').onclick=()=>{ctx.clearRect(0,0,c.width,c.height);ink=0;last=null;date();};
  dim();
  window.addEventListener('resize',()=>{if(ink<MIN)dim();});
  /* le bloc est masqué tant que le contenu n'est pas affiché : mesurer dès qu'il apparaît */
  new ResizeObserver(()=>{if(ink<MIN)dim();}).observe(c);
}

/* Signature à distance : même circuit que Documents (table signatures_pending, page signature.html).
   La ligne ne rattache aucun document : seule l'image revient ici, rien n'est conservé ensuite. */
let PMC_QR=null;
function pmcJeton(){const a=new Uint8Array(24);crypto.getRandomValues(a);return [...a].map(b=>b.toString(36).padStart(2,'0')).join('').slice(0,32);}
function pmcChargerQr(){
  if(typeof QRCode==='function')return Promise.resolve(true);
  return new Promise(res=>{const sc=document.createElement('script');const t=setTimeout(()=>res(false),8000);
    sc.src='https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
    sc.onload=()=>{clearTimeout(t);res(typeof QRCode==='function');};sc.onerror=()=>{clearTimeout(t);res(false);};
    document.head.appendChild(sc);});
}
function pmcFermerQr(supprimer){
  if(PMC_QR){clearInterval(PMC_QR.timer);if(supprimer)sb.from('signatures_pending').delete().eq('token',PMC_QR.token).then(()=>{},()=>{});PMC_QR=null;}
  $('sig-ov').hidden=true;
}
async function pmcSignerMobile(){
  if(PMC_QR)pmcFermerQr(true);
  const {data:{session}}=await sb.auth.getSession();
  if(!session)return alert('Session expirée : reconnectez-vous.');
  const token=pmcJeton();
  const nom=($('sig-nom').value||'').trim()||(PMC.moi&&PMC.moi.name)||'Direction';
  const {error}=await sb.from('signatures_pending').insert({token,role_sign:'direction',signataire:nom,
    contexte:'Plan de maîtrise sanitaire — vu par la direction'+(PMC.creche?' — '+pmcCourt(PMC.creche.name):''),created_by:session.user.id});
  if(error){console.error('[pms] sig',error);return alert('Impossible de créer le lien de signature : '+error.message);}
  const url=location.origin+location.pathname.replace(/[^/]*$/,'')+'signature.html?t='+token;
  const box=$('sig-qr');box.innerHTML='';
  $('sig-lien').textContent=url;
  $('sig-attente').textContent='En attente de la signature… (lien valable 30 min)';
  $('sig-ov').hidden=false;
  if(await pmcChargerQr()){try{new QRCode(box,{text:url,width:200,height:200,correctLevel:QRCode.CorrectLevel.M});}catch(e){box.textContent='QR indisponible : copiez le lien.';}}
  else box.textContent='QR indisponible : copiez le lien.';
  $('sig-copier').onclick=()=>navigator.clipboard.writeText(url).then(()=>{$('sig-copier').textContent='Lien copié';},()=>alert('Copie impossible'));
  $('sig-annuler').onclick=()=>pmcFermerQr(true);
  PMC_QR={token,timer:setInterval(async()=>{
    const {data}=await sb.from('signatures_pending').select('signature_data').eq('token',token).maybeSingle();
    if(data&&data.signature_data){const img=data.signature_data;pmcFermerQr(true);PMC.poserSignature(img);}
  },3000)};
}

window.addEventListener('DOMContentLoaded',async function(){
  try{
    const {data:{session}}=await sb.auth.getSession();
    if(!session){pmcEtat('<strong>Connexion requise</strong><br>Connectez-vous à l\'application pour consulter le plan de maîtrise sanitaire.<br><br><a href="demandes.html">Se connecter</a>');return;}
    const {data:ref}=await sb.from('referents').select('id,name,role,creche_id').eq('user_id',session.user.id).maybeSingle();
    if(!ref||(ref.role!=='direction'&&ref.role!=='referent')){pmcEtat('<strong>Accès réservé</strong><br>Cette page est réservée à la direction et aux référent·e·s.<br><br><a href="index.html">Retour au portail</a>');return;}
    PMC.moi=ref;
    pmcSignature();
    if(ref.name&&!$('sig-nom').value)$('sig-nom').value=ref.name;
    const r=await sb.from('creches').select('id,name,addr,capacity').order('name');
    if(r.error)throw r.error;
    PMC.creches=(r.data||[]).filter(c=>ref.role==='direction'||String(c.id)===String(ref.creche_id));
    if(!PMC.creches.length){pmcEtat('Aucune crèche n\'est rattachée à votre compte.');return;}
    let memo='';try{memo=localStorage.getItem('kk_pmc_creche')||'';}catch(e){}
    PMC.creche=PMC.creches.find(c=>String(c.id)===memo)||PMC.creches.find(c=>String(c.id)===String(ref.creche_id))||PMC.creches[0];
    const sel=$('creche');
    sel.innerHTML=PMC.creches.map(c=>'<option value="'+esc(c.id)+'"'+(c.id===PMC.creche.id?' selected':'')+'>'+esc(c.name)+'</option>').join('');
    $('choix-creche').hidden=PMC.creches.length<2;
    sel.onchange=()=>{PMC.creche=PMC.creches.find(c=>String(c.id)===sel.value)||PMC.creche;try{localStorage.setItem('kk_pmc_creche',String(PMC.creche.id));}catch(e){}pmcCharger();};
    $('periode').onchange=e=>{PMC.jours=+e.target.value||30;pmcCharger();};
    $('btn-imprimer').hidden=false;$('btn-imprimer').onclick=()=>window.print();
    $('btn-pms').hidden=false;
    await pmcCharger();
  }catch(e){
    console.error('[pms]',e);
    pmcEtat('<strong>Impossible de charger la page.</strong><br>'+esc((e&&e.message)||''));
  }
});
