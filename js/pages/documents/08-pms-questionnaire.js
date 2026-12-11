/* ================================================================
   PMS adapté à l'activité de la crèche (préfixe pq) : questionnaire d'activités + versions.
   Tables pms_activites et pms_versions (sql/pms_questionnaire.sql). Chargé APRÈS 07-pms-sanitaire.js.
   - Les réponses décident des parties du PMS : registres de remise en température et de réfrigérateur
     seulement si la crèche reçoit des repas livrés, et des parties rédigées en plus (goûters, cuisine sur
     place, biberonnerie, allergies et PAI, linge, extérieur, nuisibles) selon les activités.
   - Une version publiée fige les réponses, les pièces et le contenu saisi ; le statut « PMS à jour / à
     mettre à jour » compare l'état actuel à la dernière version.
   Sans réponse enregistrée (ou sans le SQL), le PMS reste exactement comme avant.
   ================================================================ */

/* ---------- questions ---------- */
const PQ_Q=[
 {g:'Repas',items:[
  {id:'traiteur',q:'Les repas sont livrés par un traiteur',h:'Par exemple MCM'},
  {id:'rmt',q:'Les plats sont remis en température sur place',dep:'traiteur'},
  {id:'sur_place',q:'Des repas sont préparés sur place (cuisine)'},
  {id:'gouters',q:'La crèche prépare ou fournit elle-même des goûters'}]},
 {g:'Bébés',items:[
  {id:'biberons',q:'Des biberons sont préparés ou réchauffés',h:'Lait infantile, lait maternel'},
  {id:'chauffe',q:'Un chauffe-biberon est utilisé',dep:'biberons'},
  {id:'lait',q:'Du lait maternel est conservé au froid',dep:'biberons'}]},
 {g:'Santé',items:[
  {id:'pai',q:'Des enfants ont un PAI ou une allergie connue'},
  {id:'medic',q:'Des médicaments sont conservés au froid'}]},
 {g:'Locaux et extérieur',items:[
  {id:'jardin',q:'Les enfants utilisent un jardin ou une terrasse'},
  {id:'sable',q:'Il y a un bac à sable',dep:'jardin'},
  {id:'linge',q:'Le linge (draps, bavoirs…) est lavé sur place'}]}
];
const PQ_LIB={};PQ_Q.forEach(g=>g.items.forEach(i=>PQ_LIB[i.id]=i.q));

/* Parties du PMS : k = texte rédigé ajouté (absent = partie déjà présente dans le PMS), si = condition, src = live | txt */
const PQ_MOD=[
 {id:'pres',t:'Présentation de l’établissement',si:()=>true,p:'Toujours',src:'live'},
 {id:'bp',t:'Bonnes pratiques d’hygiène',si:()=>true,p:'Toujours',src:'txt'},
 {id:'locaux',t:'Locaux et nettoyage, pièce par pièce',si:()=>true,p:'Toujours',src:'live'},
 {id:'recep',t:'Repas livrés : réception et traçabilité',si:a=>a.traiteur,p:'Repas livrés par un traiteur',src:'live'},
 {id:'rmt',t:'Remise en température',si:a=>a.traiteur&&a.rmt,p:'Plats remis en température',src:'live'},
 {id:'frigo',t:'Température du réfrigérateur',si:a=>a.traiteur||a.biberons||a.medic,p:'Repas livrés, biberons ou médicaments au froid',src:'live'},
 {id:'cuisine',k:'q_cuisine',t:'Cuisine sur place (HACCP complet)',si:a=>a.sur_place,p:'Repas préparés sur place',src:'txt',rows:6},
 {id:'gouters',k:'q_gouters',t:'Goûters de la crèche',si:a=>a.gouters,p:'Goûters préparés ou fournis par la crèche',src:'txt',rows:3},
 {id:'biberon',k:'q_biberon',t:'Biberonnerie et lait',si:a=>a.biberons,p:'Biberons préparés ou réchauffés',src:'txt',rows:6},
 {id:'allergies',k:'q_allergies',t:'Allergies et PAI',si:a=>a.pai,p:'Enfants avec PAI ou allergie',src:'txt',rows:3},
 {id:'linge',k:'q_linge',t:'Linge',si:a=>a.linge,p:'Linge lavé sur place',src:'txt',rows:3},
 {id:'ext',k:'q_ext',t:'Extérieur et bac à sable',si:a=>a.jardin,p:'Jardin ou terrasse',src:'txt',rows:4},
 {id:'nuis',k:'q_nuis',t:'Déchets et nuisibles',si:()=>true,p:'Toujours',src:'txt',rows:3},
 {id:'nc',t:'Non-conformités, retrait et rappel',si:()=>true,p:'Toujours',src:'txt'},
 {id:'val',t:'Validation et signatures',si:()=>true,p:'Toujours',src:'live'}
];

/* Textes types des parties ajoutées (à relire avec le référent hygiène : les [crochets] sont à compléter) */
const PQ_TXT={
 q_cuisine:'Flux de la cuisine : réception, stockage, préparation, cuisson, refroidissement, service. [À décrire pour la structure.]\nAnalyse des dangers par étape : [à compléter avec le référent hygiène].\nTempératures critiques : cuisson à cœur [°C], refroidissement [durée], maintien au chaud ≥ 63 °C, froid ≤ 4 °C.\nLes relevés sont notés sur les fiches d’enregistrement et conservés 3 ans.',
 q_gouters:'Les goûters préparés par la crèche suivent les recettes de la bibliothèque, avec les allergènes de chaque ingrédient. Aucun goûter avant 6 mois. Les ingrédients et les produits sont conservés selon leur étiquette ; la liste des allergènes est consultée avant chaque service.',
 q_biberon:'Les biberons sont préparés et lavés dans la cuisine ou la biberonnerie : [préciser le lieu]. Le plan de travail est nettoyé et désinfecté avant et après chaque préparation.\nLavage des mains avant toute préparation. Biberon préparé à la demande, jamais à l’avance ; reste jeté après 1 heure.\nLes biberons et tétines sont rincés à l’eau froide, lavés à l’eau chaude avec un goupillon, rincés et séchés.\nLe chauffe-biberon (si utilisé) est débranché, vidé, nettoyé et essuyé chaque jour.\nLe lait maternel (si conservé) est étiqueté au nom de l’enfant, conservé au réfrigérateur à 4 °C maximum et ne suit jamais un autre enfant.',
 q_allergies:'Chaque enfant ayant un PAI ou une allergie connue est signalé aux équipes. Le repas ou le panier repas est adapté ; la liste est consultée avant chaque service. Le détail médical reste dans le registre de soins et n’est pas reproduit dans le PMS.',
 q_linge:'Draps, bavoirs, serviettes et gants sont lavés à 60 °C. Les draps sont changés chaque semaine, et plus tôt s’ils sont souillés. Le linge propre est rangé à l’écart du linge sale. Le filtre du sèche-linge est vidé chaque jour.',
 q_ext:'L’espace extérieur est contrôlé chaque jour avant la sortie des enfants (déchets, objets dangereux, état du sol), puis balayé chaque semaine. Le mobilier extérieur est lavé chaque semaine.\nSi la crèche a un bac à sable : couvert après usage, contrôlé chaque semaine, sable renouvelé [fréquence].',
 q_nuis:'Les locaux restent fermés et sont contrôlés visuellement. En cas de nuisibles, une intervention d’un prestataire est demandée : [nom du prestataire].\nLes poubelles à pédale sont vidées chaque jour et ne sont jamais en contact avec les repas.'
};
PQ_MOD.forEach(m=>{if(m.k){PMS_TXT_DEF[m.k]=PQ_TXT[m.k];PMS_TXT_LABELS[m.k]=m.t;}});

/* ---------- état ---------- */
const PQ={cle:'',rep:null,A:{},versions:[],pieces:[],erreur:'',ouvert:false,req:0};
const pqCle=()=>{const cr=pmsCrecheChoisie();return cr?pmsNettCle(cr):'';};
const pqEnr=()=>PQ.rep&&PQ.cle===pqCle()?PQ.rep:null;       /* réponses enregistrées de la crèche affichée */
const pqActifs=()=>{const a=pqEnr();return a?PQ_MOD.filter(m=>m.si(a)):[];};
/* Parties rédigées ajoutées (celles qui ont un texte) */
const pqTextes=()=>pqActifs().filter(m=>m.k);
/* Sans réponses enregistrées : comportement d'avant. Avec : registres de remise / frigo seulement si une partie les demande. */
function pqRemise(){const a=pqEnr();return !a||!!(a.traiteur||a.biberons||a.medic);}

/* ---------- chargement ---------- */
async function pqCharger(){
  const cle=pqCle(),req=++PQ.req;PQ.cle=cle;
  if(!cle){PQ.rep=null;PQ.versions=[];PQ.pieces=[];PQ.erreur='';pqRendre();return;}
  try{
    const [a,v,p]=await Promise.all([
      sb.from('pms_activites').select('reponses').eq('creche',cle).maybeSingle(),
      sb.from('pms_versions').select('*').eq('creche',cle).order('numero',{ascending:false}),
      sb.from('nettoyage_pieces').select('nom').eq('creche',cle).eq('actif',true).order('ordre')
    ]);
    if(req!==PQ.req)return;
    if(a.error||v.error)throw (a.error||v.error);
    PQ.rep=a.data?a.data.reponses||{}:null;PQ.versions=v.data||[];PQ.pieces=p.error?[]:(p.data||[]).map(x=>x.nom);PQ.erreur='';
    PQ.A=Object.assign({},PQ.rep||{});
  }catch(e){
    if(req!==PQ.req)return;
    PQ.rep=null;PQ.versions=[];PQ.pieces=[];
    PQ.erreur=/PGRST205|42P01/.test(String(e&&(e.code||e.message)))?'absent':String((e&&e.message)||'erreur');
  }
  pqRendre();
}
function pqInit(){PQ.ouvert=false;pqRendre();}

/* ---------- changements depuis la dernière version ---------- */
function pqChangements(){
  const v=PQ.versions[0],a=pqEnr();
  if(!v||!a)return [];
  const c=[],av=v.reponses||{};
  Object.keys(PQ_LIB).forEach(k=>{if(!!av[k]!==!!a[k])c.push('Réponse modifiée : « '+PQ_LIB[k]+' » → '+(a[k]?'oui':'non'));});
  const ancien=v.pieces||[];
  PQ.pieces.filter(x=>!ancien.includes(x)).forEach(x=>c.push('Pièce ajoutée au plan : « '+x+' »'));
  ancien.filter(x=>!PQ.pieces.includes(x)).forEach(x=>c.push('Pièce retirée du plan : « '+x+' »'));
  return c;
}

/* ---------- affichage ---------- */
const pqDateFr=d=>new Date(d).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'});
function pqPeut(){return typeof IS_DIRECTION!=='undefined'&&(IS_DIRECTION||(typeof PROF!=='undefined'&&PROF&&PROF.role==='referent'));}
function pqHtml(){
  if(!pqCle())return '<div class="hint">Choisissez une crèche pour répondre au questionnaire d’activités.</div>';
  if(PQ.erreur==='absent')return '<div class="hint">Le questionnaire d’activités n’est pas encore activé : le script <b>sql/pms_questionnaire.sql</b> reste à exécuter dans Supabase.</div>';
  if(PQ.erreur)return '<div class="hint">Questionnaire indisponible : '+esc(PQ.erreur)+'</div>';
  const a=pqEnr(),v=PQ.versions[0],ch=pqChangements();
  let etat;
  if(!a)etat='<span class="pq-etat pq-n">Questionnaire à remplir</span>';
  else if(!v)etat='<span class="pq-etat pq-m">Aucune version publiée</span>';
  else etat=ch.length?'<span class="pq-etat pq-m">⚠ PMS à mettre à jour ('+ch.length+')</span>':'<span class="pq-etat pq-o">✓ PMS à jour — version '+v.numero+'</span>';
  const dis=pqPeut()?'':' disabled';
  let h='<div class="pq"><div class="pq-t"><b>Activités de la crèche et versions du PMS</b> '+etat+'</div>'
    +'<p class="pq-i">Le questionnaire décide des parties de ce PMS : seules celles qui concernent la crèche apparaissent.</p>';
  if(a){
    const ac=pqActifs();
    h+='<div class="pq-r"><b>Ce PMS comporte '+ac.length+' parties :</b> '+ac.map(m=>esc(m.t)).join(' · ')+'</div>';
    const non=PQ_MOD.filter(m=>!ac.includes(m));
    if(non.length)h+='<div class="pq-r pq-g">Ne s’applique pas : '+non.map(m=>esc(m.t)).join(' · ')+'</div>';
  }
  if(ch.length)h+='<div class="pq-r pq-a"><b>Depuis la version '+v.numero+' :</b><ul>'+ch.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>';
  h+='<div class="pq-b"><button type="button" class="btn btn-g" onclick="pqBascule()">'+(PQ.ouvert?'Fermer le questionnaire':(a?'Modifier les réponses':'Répondre au questionnaire'))+'</button>'
    +(a?'<button type="button" class="btn btn-p" onclick="pqPublier()"'+dis+'><i class="ti ti-certificate"></i> Publier une version</button>':'')+'</div>';
  if(PQ.ouvert){
    h+='<div class="pq-q">'+PQ_Q.map(g=>'<div class="pq-g1"><b>'+esc(g.g)+'</b>'+g.items.map(i=>{
      const ok=!i.dep||PQ.A[i.dep];
      return '<div class="pq-l'+(i.dep?' pq-s':'')+(ok?'':' pq-off')+'"><span>'+esc(i.q)+(i.h?' <small>'+esc(i.h)+'</small>':'')+'</span>'
        +'<span class="pq-seg"><button type="button" class="'+(PQ.A[i.id]?'on':'')+'" onclick="pqRep(\''+i.id+'\',1)">Oui</button><button type="button" class="'+(!PQ.A[i.id]?'off':'')+'" onclick="pqRep(\''+i.id+'\',0)">Non</button></span></div>';}).join('')+'</div>').join('')
      +'<div class="pq-b"><button type="button" class="btn btn-p" onclick="pqEnregistrer()"'+dis+'><i class="ti ti-device-floppy"></i> Enregistrer les réponses</button></div>'
      +(pqPeut()?'':'<p class="pq-i">Seules la direction et les référent·e·s peuvent modifier les réponses.</p>')+'</div>';
  }
  if(PQ.versions.length)h+='<div class="pq-v"><b>Versions publiées</b>'+PQ.versions.map(x=>'<div class="pq-vl"><b>Version '+x.numero+'</b> · '+esc(pqDateFr(x.publiee_le))
    +(x.signataires?' · '+esc(x.signataires):'')+((x.changements||[]).length?'<ul>'+x.changements.map(c=>'<li>'+esc(c)+'</li>').join('')+'</ul>':'')+'</div>').join('')+'</div>';
  return h+'</div>';
}
function pqRendre(){
  const e=document.getElementById('pms-quest');if(e)e.innerHTML=pqHtml();
  /* parties rédigées ajoutées */
  const m=document.getElementById('pms-modules');
  if(m)m.innerHTML=pqTextes().map(x=>'<h4 style="margin:14px 0 4px">'+esc(x.t)+'</h4>'+pmsTxtHtml(x.k,x.rows||4)).join('');
  const r=document.getElementById('pms-bloc-remise');if(r)r.style.display=pqRemise()?'':'none';
}
function pqBascule(){PQ.ouvert=!PQ.ouvert;if(PQ.ouvert)PQ.A=Object.assign({},pqEnr()||{});pqRendre();}
function pqRep(id,v){
  PQ.A[id]=!!v;
  /* une réponse « non » vide ses questions dépendantes */
  PQ_Q.forEach(g=>g.items.forEach(i=>{if(i.dep===id&&!v)PQ.A[i.id]=false;}));
  pqRendre();
}
async function pqEnregistrer(){
  const cle=pqCle();if(!cle)return;
  const rep={};Object.keys(PQ_LIB).forEach(k=>rep[k]=!!PQ.A[k]);
  try{
    const r=await sb.from('pms_activites').upsert({creche:cle,reponses:rep,updated_at:new Date().toISOString()},{onConflict:'creche'}).select();
    if(r.error||!r.data||!r.data.length)throw (r.error||new Error('refusé (droits insuffisants)'));
    PQ.rep=rep;PQ.ouvert=false;toast('Réponses enregistrées.');pqRendre();
    if(typeof pmsSync==='function')pmsSync();
  }catch(e){toast('Réponses non enregistrées : '+((e&&e.message)||'erreur'),true);}
}
async function pqPublier(){
  const cle=pqCle(),a=pqEnr();if(!cle||!a)return;
  const g=id=>{const e=document.getElementById('ff_'+id);return e?String(e.value||'').trim():'';};
  const ch=pqChangements(),n=(PQ.versions[0]?PQ.versions[0].numero:0)+1;
  const sig=prompt('Publier la version '+n+' du PMS de « '+cle+' ».\nElle sera figée (réponses, pièces, contenu saisi).\n\nSignataires (direction, référent·e hygiène) :',[g('pms_resp'),g('pms_hyg')].filter(Boolean).join(' et '));
  if(sig===null)return;
  const champs={};(typeof PMS_FIELDS!=='undefined'?PMS_FIELDS:[]).forEach(f=>{champs[f]=g(f);});
  const d=typeof PMS_NETT!=='undefined'?PMS_NETT[cle]:null;
  const contenu={champs,modules:pqActifs().map(m=>m.t),nettoyage:d&&!d.erreur?pmsNettSynthese(d).map(l=>({piece:l.piece,ligne:l.libelle,freq:l.freq})):[]};
  try{
    const r=await sb.from('pms_versions').insert({creche:cle,numero:n,publiee_par_nom:(typeof PROF!=='undefined'&&PROF&&PROF.name)||null,signataires:sig.trim()||null,
      reponses:a,pieces:PQ.pieces,changements:n===1?['Première version']:ch,contenu}).select();
    if(r.error||!r.data||!r.data.length)throw (r.error||new Error('refusé (droits insuffisants)'));
    toast('Version '+n+' publiée.');await pqCharger();
  }catch(e){toast('Version non publiée : '+((e&&e.message)||'erreur'),true);}
}

/* ---------- style ---------- */
(function(){
  const s=document.createElement('style');
  s.textContent='.pq{border:1px solid var(--line,#ddd);border-radius:10px;padding:12px 14px;margin:0 0 16px;background:#faf9f7}.pq-t{display:flex;gap:10px;align-items:center;flex-wrap:wrap}'
  +'.pq-etat{font-size:12px;font-weight:700;padding:3px 9px;border-radius:99px}.pq-o{background:#e3f4ea;color:#17703f}.pq-m{background:#fdecd6;color:#a85b0a}.pq-n{background:#eee;color:#555}'
  +'.pq-i{font-size:12.5px;color:#777;margin:4px 0 8px}.pq-r{font-size:13px;margin:6px 0}.pq-g{color:#888}.pq-a ul,.pq-vl ul{margin:4px 0 0 18px;padding:0}.pq-b{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}'
  +'.pq-g1{margin:10px 0}.pq-l{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid #eee;font-size:13px}.pq-l small{color:#888}.pq-s{padding-left:18px}.pq-off{opacity:.4;pointer-events:none}'
  +'.pq-seg{display:inline-flex;border:1px solid #ccc;border-radius:8px;overflow:hidden}.pq-seg button{border:0;background:#fff;padding:5px 14px;cursor:pointer;font-family:inherit}.pq-seg .on{background:#1f9d5c;color:#fff}.pq-seg .off{background:#8a8f98;color:#fff}'
  +'.pq-v{margin-top:10px;font-size:13px}.pq-vl{padding:6px 0;border-bottom:1px solid #eee}';
  document.head.appendChild(s);
})();
