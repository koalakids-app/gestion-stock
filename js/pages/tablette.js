const SUPABASE_URL="https://juyrceadazrovlitxceb.supabase.co";
const SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp1eXJjZWFkYXpyb3ZsaXR4Y2ViIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4MjcyMDIsImV4cCI6MjA5NTQwMzIwMn0.yTEoRjhJFm3qj5oY2tLIcCXOWHHbU3rxWoIn47QKmug";
const sb=supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY,
  {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});

/* Le jeton vient du lien ; on le garde sur la tablette pour que l'application installée
   (qui s'ouvre sans ?k=) retrouve la crèche. */
const TOKEN=(function(){
  let k=new URLSearchParams(location.search).get('k')||'';
  try{
    if(k.length>=20)localStorage.setItem('kk_pointage_k',k);
    else k=localStorage.getItem('kk_pointage_k')||'';
  }catch(e){}
  return k;
})();
/* Identifiant propre à cette tablette (sql/kiosque_appareil_lie.sql) : le jeton n'est accepté
   que de l'appareil qui l'a ouvert en premier. Copié sur un téléphone, le lien est refusé. */
const APPAREIL=(function(){
  let a='';
  try{
    a=localStorage.getItem('kk_pointage_appareil')||'';
    if(a.length<16){
      a=(crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(36).slice(2))+'-'+Math.random().toString(36).slice(2);
      localStorage.setItem('kk_pointage_appareil',a);
    }
  }catch(e){a=a||'';}
  return a;
})();
const MSG_APPAREIL={
  autre_appareil:['Pointage impossible ici','Le pointage se fait uniquement sur la tablette de la crèche.',0],
  appareil_inconnu:['Tablette non liée','Ouvrez le lien de pointage sur la tablette pour la lier, ou contactez la direction.',0],
  reunion_referents_seulement:['Réservé aux référents','Cette tablette est réservée aux référents en réunion.',3000]
};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const main=document.getElementById('main');
const stateBox=document.getElementById('stateBox');
let busy=false;
let resetTimer=null;

// Pool de pictogrammes — DOIT rester identique, dans le même ordre, à
// kk_pictos_pool() dans sql/claude_37-kiosque-code-images.sql.
const PICTOS=[
  {id:'ours',url:'https://juyrceadazrovlitxceb.supabase.co/storage/v1/object/public/assets/pictos-kiosque/ours.png'},
  {id:'arc_en_ciel',url:'https://juyrceadazrovlitxceb.supabase.co/storage/v1/object/public/assets/pictos-kiosque/arc_en_ciel.png'},
  {id:'zebre',url:'https://juyrceadazrovlitxceb.supabase.co/storage/v1/object/public/assets/pictos-kiosque/zebre.png'},
  {id:'hochet',url:'https://juyrceadazrovlitxceb.supabase.co/storage/v1/object/public/assets/pictos-kiosque/hochet.png'},
  {id:'baleine',url:'https://juyrceadazrovlitxceb.supabase.co/storage/v1/object/public/assets/pictos-kiosque/baleine.png'},
  {id:'cubes_alphabet',url:'https://juyrceadazrovlitxceb.supabase.co/storage/v1/object/public/assets/pictos-kiosque/cubes_alphabet.png'},
  {id:'camionnette_rouge',url:'https://juyrceadazrovlitxceb.supabase.co/storage/v1/object/public/assets/pictos-kiosque/camionnette_rouge.png'},
  {id:'pingouin',url:'https://juyrceadazrovlitxceb.supabase.co/storage/v1/object/public/assets/pictos-kiosque/pingouin.png'}
];
const pictoById=Object.fromEntries(PICTOS.map(p=>[p.id,p]));
let pictoCode=[];

const pictoSlotsEl=document.getElementById('pictoSlots');
const pictoGridEl=document.getElementById('pictoGrid');

function renderPictoSlots(){
  pictoSlotsEl.innerHTML=[0,1,2,3].map(i=>{
    const p=pictoCode[i]?pictoById[pictoCode[i]]:null;
    return '<div class="picto-slot'+(p?' filled':'')+'">'+(p?'<img src="'+p.url+'" alt="">':'')+'</div>';
  }).join('');
}
function renderPictoGrid(){
  pictoGridEl.innerHTML=PICTOS.map(p=>
    '<button class="picto-key'+(pictoCode.includes(p.id)?' used':'')+'" data-p="'+p.id+'">'
    +'<img src="'+p.url+'" alt=""></button>'
  ).join('');
}
function shakePictoSlots(){
  pictoSlotsEl.classList.remove('shake');
  void pictoSlotsEl.offsetWidth;
  pictoSlotsEl.classList.add('shake');
}
function resetPictos(){
  pictoCode=[];
  renderPictoSlots();
  renderPictoGrid();
  clearTimeout(resetTimer);
  showMain();
}
window.resetPictos=resetPictos;

pictoGridEl.addEventListener('click',e=>{
  const btn=e.target.closest('.picto-key');
  if(!btn||busy||pictoCode.length>=4)return;
  const id=btn.dataset.p;
  if(pictoCode.includes(id))return;
  pictoCode.push(id);
  renderPictoSlots();
  renderPictoGrid();
  if(pictoCode.length===4)submitPictoCode();
});

function showMain(){
  stateBox.classList.add('hidden');
  main.classList.remove('hidden');
}
function showState(html){
  main.classList.add('hidden');
  stateBox.innerHTML=html;
  stateBox.classList.remove('hidden');
}

/* Une seule interface pour les enfants et le personnel : la fonction SQL
   kk_kiosk_pointer_unifie (sql/pointage_unifie.sql) retrouve la personne d'après le code
   (un code désigne une seule personne dans la crèche, sql/pointage_codes_uniques_enfants_personnel.sql).
   Réponse : label = prénom (enfant : prénom + initiale), sub = fonction du personnel. */
async function submitPictoCode(){
  if(busy)return;
  busy=true;
  showState(`<div class="state busy"><i>⏳</i><h2>Vérification…</h2></div>`);
  if(!TOKEN||TOKEN.length<20){
    busy=false;
    showErrorPictosThenReset('Tablette non configurée','Contactez la direction pour reconfigurer cet appareil.',0);
    return;
  }
  const{data,error}=await sb.rpc('kk_kiosk_pointer_unifie',{p_token:TOKEN,p_code:pictoCode,p_appareil:APPAREIL});
  busy=false;
  const row=Array.isArray(data)?data[0]:data;
  if(error||!row){
    console.error('kk_kiosk_pointer_unifie',error);
    showErrorPictosThenReset('Connexion impossible','Vérifiez le Wi-Fi de la tablette et réessayez.',3000);
    return;
  }
  if(!row.ok){
    handlePictoError(row.error);
    return;
  }
  const verbe=row.action==='arrivee'?'Arrivée enregistrée':'Départ enregistré';
  const heure=row.horodatage?new Date(row.horodatage).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}):'';
  /* Arrivée du personnel : tableau de bord des nettoyages du jour désignés par son horaire du planning
     (sql/pointage_taches_jour.sql). Sans la fonction ou sans tâche, la confirmation habituelle s'affiche. */
  if(row.action==='arrivee'&&(row.type==='employe'||row.type==='salarie')){
    const taches=await chargerTaches(pictoCode.slice());
    if(taches.length){afficherTaches(row,heure,taches);return;}
  }
  showState(`
    <div class="state ok">
      <i>✓</i>
      <h2>${esc(verbe)}</h2>
      <p>${esc(row.label||'')}${row.sub?' · '+esc(row.sub):''} — ${esc(heure)}</p>
    </div>`);
  clearTimeout(resetTimer);
  resetTimer=setTimeout(resetPictos,6000);
}

async function chargerTaches(code){
  try{
    const{data,error}=await sb.rpc('kk_kiosk_taches_jour',{p_token:TOKEN,p_code:code,p_appareil:APPAREIL});
    return error||!Array.isArray(data)?[]:data;
  }catch(e){return [];}
}
/* Tableau de bord des tâches du jour : lecture seule, reste affiché jusqu'à « Fermer » (ou 60 s). */
function afficherTaches(row,heure,taches){
  const reste=taches.filter(t=>!t.fait);
  const aFaire=reste.length;
  const groupes={};
  reste.forEach(t=>{const k=t.piece||'Autres';(groupes[k]=groupes[k]||[]).push(t);});
  const html=Object.keys(groupes).map(k=>`<div class="tk-groupe"><h3>${esc(k)}</h3>`+groupes[k].map(t=>`
      <div class="tk-ligne${t.fait?' fait':''}"><span class="tk-case">${t.fait?'✓':''}</span>
        <div><b>${esc(t.libelle)}</b>${t.methode?`<small>${esc(t.methode)}</small>`:''}${t.produit?`<small>🧴 ${esc(t.produit)}</small>`:''}</div></div>`).join('')+`</div>`).join('');
  showState(`
    <div class="state ok tk">
      <i>✓</i>
      <h2>Arrivée enregistrée — ${esc(row.label||'')}</h2>
      <p>${esc(heure)} · ${aFaire?`${aFaire} nettoyage${aFaire>1?'s':''} à faire aujourd’hui`:'Tous les nettoyages du jour sont notés'}</p>
      ${html?`<div class="tk-liste">${html}</div>`:''}
      <button class="picto-reset" onclick="resetPictos()">Fermer</button>
    </div>`);
  clearTimeout(resetTimer);
  resetTimer=setTimeout(resetPictos,60000);
}

function handlePictoError(err){
  const messages={
    token_invalide:['Tablette non configurée','Contactez la direction pour reconfigurer cet appareil.',0],
    trop_de_tentatives:['Trop de tentatives','Merci de patienter quelques minutes avant de réessayer.',4000],
    code_invalide:['Code invalide','Choisissez 4 images distinctes.',2000],
    code_inconnu:['Code inconnu','Vérifiez les images et réessayez.',2000],
    code_ambigu:['Code ambigu','Contactez la direction pour changer votre code.',3000],
    ...MSG_APPAREIL
  };
  const[title,msg,delay]=messages[err]||['Erreur','Une erreur inattendue est survenue.',3000];
  showErrorPictosThenReset(title,msg,delay);
}

function showErrorPictosThenReset(title,msg,delay){
  showState(`<div class="state err"><i>✕</i><h2>${esc(title)}</h2><p>${esc(msg)}</p></div>`);
  shakePictoSlots();
  pictoCode=[];
  renderPictoSlots();
  renderPictoGrid();
  clearTimeout(resetTimer);
  if(delay>0)resetTimer=setTimeout(resetPictos,delay);
}

function tickClock(){
  const n=new Date();
  document.getElementById('clock').textContent=n.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
  document.getElementById('date').textContent=n.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
}
tickClock();
setInterval(tickClock,1000);

renderPictoSlots();
renderPictoGrid();

if(!TOKEN||TOKEN.length<20){
  showState('<div class="state err"><i>✕</i><h2>Lien invalide</h2><p>Cette tablette n’a pas de jeton de configuration valide dans son URL.</p></div>');
}else{
  /* Lie cet appareil au jeton (premier appareil gagnant) ; un autre appareil est bloqué dès l'ouverture. */
  sb.rpc('kk_kiosk_lier',{p_token:TOKEN,p_appareil:APPAREIL}).then(({data,error})=>{
    if(error){console.warn('kk_kiosk_lier',error);return;}
    const m=data&&data!=='ok'?MSG_APPAREIL[data]||(data==='token_invalide'?['Tablette non configurée','Contactez la direction pour reconfigurer cet appareil.',0]:null):null;
    if(m)showState('<div class="state err"><i>✕</i><h2>'+esc(m[0])+'</h2><p>'+esc(m[1])+'</p></div>');
  });
}
