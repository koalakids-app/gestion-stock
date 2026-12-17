/* ================================================================
   ACCÈS TERRAIN — Remise en température
   « Fiche de contrôle de la remise en températures » (version 2023) remplie en
   ligne par la personne qui s'occupe de la cuisine : nature du plat, T° et
   T° et heure au service (mesure faite au moment du repas, colonnes temp_fin / heure_fin),
   T° après mixage, observations, visa. Table remise_temperature_journal
   (sql/remise_temperature.sql, à appliquer à la main). Les anciennes colonnes de mise en chauffe
   restent lisibles (relevés d'avant) mais ne sont plus saisies.
   Repère du PMS : 63 °C à cœur minimum au service.
   Chargé après terrain.js (utilise sb, PROF, esc, toast).
   ================================================================ */
const RT_SEUIL=63;
/* Minimisation (RGPD) : le registre, conservé 3 ans, porte le prénom et l'initiale du nom (« Léa D. »),
   jamais le nom complet de l'enfant. */
function rtEnfantAbrege(nom){
  const t=String(nom||'').trim().split(/\s+/).filter(Boolean);
  if(t.length<2)return t[0]||'';
  return t[0]+' '+t.slice(1).map(x=>x.charAt(0).toUpperCase()+'.').join(' ');
}
const RT_JOURS=['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
let RT_CRECHE='',RT_JOURNAL=[],RT_ENVOI=false,RT_REQ=0;
/* Direction (aucune crèche rattachée) : elle choisit la crèche dans la tuile ; les droits (RLS, kk_acces_creche_nom)
   lui permettent déjà de lire et d'écrire pour toutes les crèches de l'organisation. */
let RT_CRECHES=[],RT_CRECHE_ID='';
function rtCid(){return PROF.creche_id||RT_CRECHE_ID;}

function rtJour(d){
  d=d||new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function rtDateFr(iso){const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(iso||'');return m?m[3]+'/'+m[2]+'/'+m[1]:(iso||'');}
function rtJourNom(iso){return RT_JOURS[new Date(iso+'T12:00:00').getDay()]||'';}
function rtHeure(h){return String(h||'').slice(0,5);}
function rtMin(h){const m=/^(\d{1,2}):(\d{2})/.exec(h||'');return m?(+m[1])*60+(+m[2]):null;}
function rtNum(v){const s=String(v==null?'':v).trim().replace(',','.');return s===''||isNaN(+s)?null:+s;}
/* même règle que shortCrecheName() */
function rtNomCourt(nom){
  return String(nom||'').replace(/^Koalakids\s+/i,'').replace(/^Toulon\s+/i,'').trim()||nom;
}

async function rtCharger(){
  const req=++RT_REQ,box=document.getElementById('rtContenu');
  box.innerHTML='<div class="msg">Chargement du registre…</div>';
  try{
    const{data:c,error:ce}=await sb.from('creches').select('name').eq('id',rtCid()).maybeSingle();
    if(ce||!c||!c.name)throw new Error('Crèche introuvable');
    RT_CRECHE=rtNomCourt(c.name);
    const{data,error}=await sb.from('remise_temperature_journal')
      .select('id,fait_le,plat,temp_chauffe,heure_chauffe,temp_fin,heure_fin,temp_mixage,conforme,observation,fait_par,created_at')
      .eq('creche',RT_CRECHE).order('fait_le',{ascending:false}).order('created_at',{ascending:false}).limit(60);
    if(req!==RT_REQ)return;
    if(error)throw error;
    RT_JOURNAL=data||[];
    rtRender();
  }catch(e){
    if(req!==RT_REQ)return;
    console.error('[rtCharger]',e);
    const absent=/PGRST205|42P01/.test(String(e&&(e.code||e.message)));
    box.innerHTML='<div class="msg warn"><i class="ti ti-alert-triangle"></i> '+(absent
      ?'Le registre de remise en température n’est pas encore installé (contactez la direction).'
      :'Impossible de charger le registre : '+esc(e.message||'erreur inconnue'))+'</div>';
  }
}
function rtRender(){
  const box=document.getElementById('rtContenu');
  const auj=RT_JOURNAL.filter(j=>j.fait_le===rtJour());
  let en=auj.filter(j=>j.temp_fin==null).length,
    html=rtSelecteurCreche()+'<div class="nt-resume '+(auj.length&&!en?'ok':'todo')+'">'+(en?'⏳ '+en+' plat'+(en>1?'s':'')+' à compléter : température au service à saisir':auj.length?'✅ '+auj.length+' plat'+(auj.length>1?'s':'')+' contrôlé'+(auj.length>1?'s':'')+' aujourd’hui':'⏳ Aucun plat contrôlé aujourd’hui')+' · '+esc(RT_CRECHE)+'</div>';
  html+='<button class="btn btn-p" style="width:100%;justify-content:center" onclick="rtOuvrirSaisie()"><i class="ti ti-list-check"></i> Saisir le service du jour</button>'
    +'<div id="frBloc"></div>';
  html+='<div class="nt-titre">Fiche de la semaine</div>'
    +'<div class="f" style="display:flex;gap:8px;align-items:flex-end"><div style="flex:1"><label>Semaine contenant le</label><input type="date" id="rtSemaine" max="'+rtJour()+'" value="'+rtJour()+'"></div>'
    +'<button class="btn btn-g" onclick="rtExporter()"><i class="ti ti-printer"></i> Imprimer / PDF</button></div>';
  let jour='';
  html+='<div class="nt-titre">Derniers relevés</div>'+(RT_JOURNAL.length?RT_JOURNAL.map(j=>{
    let tete='';
    if(j.fait_le!==jour){jour=j.fait_le;tete='<div class="nt-titre" style="margin:10px 0 2px;font-size:13.5px">'+esc(rtJourNom(j.fait_le)+' '+rtDateFr(j.fait_le))+'</div>';}
    const det=[];
    if(j.temp_chauffe!=null||j.heure_chauffe)det.push('mise en chauffe '+(j.temp_chauffe!=null?j.temp_chauffe+' °C':'')+(j.heure_chauffe?' à '+rtHeure(j.heure_chauffe):''));
    if(j.temp_fin!=null||j.heure_fin)det.push('service '+(j.temp_fin!=null?j.temp_fin+' °C':'')+(j.heure_fin?' à '+rtHeure(j.heure_fin):''));
    if(j.temp_mixage!=null)det.push('après mixage '+j.temp_mixage+' °C');
    return tete+'<div class="nt-hist"><b>'+esc(j.plat)+'</b> '
      +(j.temp_fin==null?'<span class="nt-b todo">⏳ À compléter</span>':'<span class="nt-b '+(j.conforme?'ok':'todo')+'">'+(j.conforme?'✓ Conforme':'⚠ Non conforme')+'</span>')
      +'<small>'+esc(det.join(' · '))+'</small>'
      +'<small>visa : '+esc(j.fait_par||'non renseigné')+(j.observation?' · '+esc(j.observation):'')+'</small></div>';
  }).join(''):'<div class="nt-hist"><small>Aucun relevé enregistré pour le moment.</small></div>');
  box.innerHTML=html;
  if(typeof frCharger==='function')frCharger();   /* températures du réfrigérateur (terrain-frigo.js) */
}

/* sélecteur de crèche, affiché à la direction seulement */
function rtSelecteurCreche(){
  if(PROF.creche_id||!RT_CRECHES.length)return '';
  return '<div class="f"><label>Crèche (direction)</label><select id="rtCrecheSel" onchange="rtChoisirCreche(this.value)">'
    +RT_CRECHES.map(c=>'<option value="'+esc(c.id)+'"'+(c.id===RT_CRECHE_ID?' selected':'')+'>'+esc(rtNomCourt(c.name))+'</option>').join('')+'</select></div>';
}
function rtChoisirCreche(id){
  RT_CRECHE_ID=id;
  try{sessionStorage.setItem('kk_rt_creche',id);}catch(e){}
  rtCharger();
}
async function rtOuvrir(){
  if(!PROF.creche_id){
    if(!IS_DIRECTION){
      document.getElementById('suiviResult').innerHTML='<div class="msg warn"><i class="ti ti-info-circle"></i> Ce compte n’est rattaché à aucune crèche : la remise en température se saisit depuis le compte d’une crèche.</div>';
      return;
    }
    try{
      const{data,error}=await sb.from('creches').select('id,name').order('name');
      if(error)throw error;
      RT_CRECHES=data||[];
    }catch(e){
      console.error('[rtOuvrir creches]',e);
      document.getElementById('suiviResult').innerHTML='<div class="msg warn"><i class="ti ti-alert-triangle"></i> Impossible de charger la liste des crèches : '+esc(e.message||'erreur inconnue')+'</div>';
      return;
    }
    if(!RT_CRECHES.length){
      document.getElementById('suiviResult').innerHTML='<div class="msg warn"><i class="ti ti-info-circle"></i> Aucune crèche trouvée.</div>';
      return;
    }
    let mem='';try{mem=sessionStorage.getItem('kk_rt_creche')||'';}catch(e){}
    if(!RT_CRECHES.some(c=>c.id===RT_CRECHE_ID))RT_CRECHE_ID=RT_CRECHES.some(c=>c.id===mem)?mem:RT_CRECHES[0].id;
  }
  document.getElementById('ovRemise').classList.add('on');
  await rtCharger();
}
function rtFermer(){document.getElementById('ovRemise').classList.remove('on');}

/* ===== Saisie du service : les plats viennent du menu du traiteur (menus_semaine, Demandes › MCM › Menus) =====
   Une seule mesure par plat : la T° au service (+ heure, qui se met seule). Les anciens relevés
   « en chauffe » (mise en chauffe saisie, fin vide) réapparaissent pour être complétés. */
let RT_LIGNES=[];
const RT_FROID=/fruit|compote|puree de pomme|purée de pomme|yaourt|yogourt|yoghourt|fromage|laitage|produit laitier|dessert|crudit|salade|petit.?suisse|banane|pomme|poire|orange|cl[ée]mentine|kiwi|raisin|biscuit|g[âa]teau|cake|madeleine|quatre.?quarts|brioche|sabl[ée]|cookie|cracker|pain\b|lait\b|entr[ée]e|edam|brie\b|camembert|emmental|comt[ée]|gouda|mimolette|cantal|babybel|kiri|vache qui rit|saint.?m[ôo]ret|carr[ée] frais|boursin|ch[èe]vre|mousse|li[ée]geois|flan|cr[èe]me dessert|glace/i;
/* plats chauds qui contiennent un mot « froid » (pomme de terre, pain de poisson, gratin au lait…) : toujours à contrôler */
const RT_CHAUD=/pommes? de terre|pommes? (vapeur|noisette|sauté|rissol|duchesse)|pain de |pain perdu|gratin|lait de coco|pur[ée]e de (pommes|l[ée]gumes|carotte|brocoli|courgette|patate)|soupe|potage|quiche|pizza|lasagne|omelette/i;
function rtEstFroid(nom){return /salade|crudit/i.test(nom)||(RT_FROID.test(nom)&&!RT_CHAUD.test(nom));}
const RT_PROFILS=[['bb6','− 6 mois'],['bb18','6-18 mois'],['grand','Grands']];

async function rtMenuDuJour(iso){
  const dow=new Date(iso+'T12:00:00').getDay();
  if(dow===0||dow===6)return null;
  const{data,error}=await sb.from('menus_semaine').select('jour,theme,bb6,bb18,grand').eq('date_debut',rtJour(rtLundi(iso))).eq('jour',dow).maybeSingle();
  if(error)throw error;
  return data||null;
}
/* un plat commun à plusieurs profils n'apparaît qu'une fois, avec ses profils en étiquette */
/* Plat « sans viande » proposé en alternative à une viande (dos de colin / omelette à côté d'un bœuf, d'un agneau…) :
   à contrôler seulement si un enfant du profil au régime SV est présent (profils.<profil>_sv, sql/remise_temperature_profils_sv.sql). */
const RT_SANS_VIANDE=/poisson|colin|saumon|cabillaud|merlu|lieu\b|thon|truite|dorade|sole\b|omelette|[œo]ufs?\b/i;
const RT_VIANDE=/b[œo]uf|agneau|porc|veau|poulet|dinde|jambon|volaille|saucisse|canard|lapin|steak|hach[ée]|rôti|roti|sauté de|egr[ée]n[ée]|[ée]minc[ée]|boulette|escalope|cuisse/i;
function rtAlternativeSV(nom,liste){return RT_SANS_VIANDE.test(nom)&&!RT_VIANDE.test(nom)&&liste.some(function(t){return RT_VIANDE.test(String(t||''));});}
function rtPlatsDuMenu(m,profils){
  const vus={},res=[];
  RT_PROFILS.forEach(function(pr){
    if(profils&&profils.connu&&!(profils[pr[0]]>0))return;   /* aucun enfant présent de ce profil : pas de plat à contrôler */
    const liste=m&&Array.isArray(m[pr[0]])?m[pr[0]]:[];
    const svConnu=profils&&profils.connu&&profils[pr[0]+'_sv']!=null;
    liste.forEach(function(t){
      const nom=String(t||'').trim();if(!nom)return;
      if(svConnu&&!(profils[pr[0]+'_sv']>0)&&rtAlternativeSV(nom,liste))return;   /* alternative sans viande, aucun enfant SV présent */
      const cle=nom.toLowerCase();
      if(!vus[cle]){vus[cle]={plat:nom,tags:[],mixage:false};res.push(vus[cle]);}
      vus[cle].tags.push(pr[1]);
      if(pr[0]==='bb6')vus[cle].mixage=true;
    });
  });
  return res;
}
async function rtOuvrirSaisie(){
  const d=document.getElementById('rtDate');
  d.max=rtJour();d.min=rtJour(new Date(Date.now()-7*864e5));d.value=rtJour();
  document.getElementById('rtPar').value=PROF.name||'';
  rtAlerte('');
  document.getElementById('ovRemiseSaisie').classList.add('on');
  await rtChargerLignes();
}
async function rtChargerLignes(){
  const iso=document.getElementById('rtDate').value,box=document.getElementById('rtLignes');
  if(!iso)return;
  box.innerHTML='<div class="msg">Chargement du menu…</div>';
  let menu=null,note='';
  try{menu=await rtMenuDuJour(iso);}catch(e){console.error('[rtMenuDuJour]',e);note='Menu indisponible : ajoutez les plats à la main.';}
  const duJour=RT_JOURNAL.filter(j=>j.fait_le===iso);
  const lignes=[],vus={},froids=[];
  /* paniers repas apportés par les familles (PAI actif avec « Panier repas ») : un plat par enfant */
  let pais=[];
  try{
    const{data,error}=await sb.from('pai').select('enfant_id,enfant_nom').eq('actif',true).eq('panier_repas',true).eq('creche_id',rtCid()).order('enfant_nom');
    if(!error)pais=data||[];
  }catch(e){console.error('[rtPai]',e);}
  /* Plats à contrôler = ceux des profils d'enfants présents ce jour (RPC kk_remise_temp_profils,
     sql/remise_temperature_profils_presents.sql) ; indisponible ou présences non saisies = tout le menu. */
  let profils=null;
  try{
    const r=await sb.rpc('kk_remise_temp_profils',{p_date:iso});
    if(!r.error&&r.data&&r.data.connu)profils=r.data;
    else if(r.error)console.warn('[kk_remise_temp_profils]',r.error);
  }catch(e){console.warn('[kk_remise_temp_profils]',e);}
  if(!PROF.creche_id)note=(note?note+' ':'')+'Direction : les plats ne sont pas filtrés selon les enfants présents (tout le menu est proposé).';
  const absents=profils?RT_PROFILS.filter(pr=>!(profils[pr[0]]>0)).map(pr=>pr[1]):[];
  if(absents.length&&menu)note=(note?note+' ':'')+'Aucun enfant présent en « '+absents.join(' », « ')+' » ce jour : leurs plats ne sont pas à contrôler.';
  const platsPai=pais.filter(p=>p.enfant_nom&&(!profils||(profils.pai||[]).indexOf(p.enfant_id)>=0)).map(p=>({plat:'Panier repas PAI — '+rtEnfantAbrege(p.enfant_nom),tags:['apporté par la famille'],mixage:false,pai:true}));
  rtPlatsDuMenu(menu,profils).concat(platsPai).forEach(function(x){
    const k=x.plat.toLowerCase(),rows=duJour.filter(j=>{const n=String(j.plat||'').trim().toLowerCase();return x.pai?(n===k||n.indexOf(k+' : ')===0):n===k;});
    vus[k]=1;rows.forEach(j=>{vus[String(j.plat||'').trim().toLowerCase()]=1;});
    const ouvert=rows.find(j=>j.temp_fin==null),complet=rows.some(j=>j.temp_fin!=null);
    /* plat froid (fromage, compote, fruit…) : pas de réchauffe, il n'est pas listé (sauf déjà saisi ; « Autre plat » reste possible) */
    if(!x.pai&&!rows.length&&rtEstFroid(x.plat)){froids.push(x.plat);return;}
    lignes.push({plat:x.plat,tags:x.tags,mixage:x.mixage,pai:!!x.pai,libre:false,chauffe:true,
      deja:!ouvert&&complet,ouvert:ouvert||null});
  });
  /* plats en chauffe hors menu (saisie libre faite plus tôt) */
  duJour.filter(j=>j.temp_fin==null&&!vus[String(j.plat||'').trim().toLowerCase()]).forEach(function(j){
    lignes.push({plat:j.plat,tags:[],mixage:false,libre:false,chauffe:true,deja:false,ouvert:j});
  });
  RT_LIGNES=lignes;
  if(froids.length)note=(note?note+' ':'')+'Plats froids non listés (pas de réchauffe) : '+froids.join(', ')+'.';
  if(!note&&!RT_LIGNES.length)note=new Date(iso+'T12:00:00').getDay()%6===0?'Pas de menu le week-end.':'Menu du traiteur pas encore importé pour ce jour : ajoutez les plats à la main.';
  rtRenderLignes(note+(menu&&menu.theme?' Thème : '+menu.theme+'.':''));
}
function rtBlocTemp(i,k,titre,puces,aff){
  const nom=k==='T'?'T':'F',hid=k==='T'?'HC':'HF';
  return '<div class="rt-bloc"><div class="rt-lib">'+titre+'</div>'
    +'<div class="rt-temp"><button type="button" class="rt-pas" onclick="rtPas('+i+',-1,\''+k+'\')">−</button>'
    +'<input type="text" inputmode="decimal" id="rt'+nom+i+'" placeholder="— °C" oninput="rtLigneMaj('+i+',\''+k+'\')">'
    +'<button type="button" class="rt-pas" onclick="rtPas('+i+',1,\''+k+'\')">+</button></div>'
    +rtPasFin(i,k)
    +'<div class="rt-puces">'+puces.map(function(t){return'<button type="button" onclick="rtTempSet('+i+','+t+',\''+k+'\')">'+t+'</button>';}).join('')+'</div>'
    +'<div class="rt-heure"><label>'+aff+'</label><input type="time" id="rt'+hid+i+'" oninput="rtLigneMaj('+i+',\''+k+'\',true)">'
    +'<button type="button" class="rt-now" onclick="rtMaintenant('+i+',\''+k+'\')">Maintenant</button></div></div>';
}
function rtRenderLignes(note){
  const box=document.getElementById('rtLignes');
  let html=note?'<div class="hint" style="font-size:12.5px;color:var(--muted);margin-bottom:8px">'+esc(note)+'</div>':'';
  if(RT_LIGNES.some(l=>!l.deja))html+='<div class="hint" style="font-size:12.5px;color:var(--muted);margin-bottom:8px">Cochez les plats servis chauds. L’heure se met seule. Saisissez d’abord la <b>mise en chauffe</b> (facultative), puis la température de service ; la T° après mixage (facultative) et les observations sont dans « Plus de détails ».</div>';
  html+=RT_LIGNES.map(function(l,i){
    if(l.deja)return '<div class="rt-lig rt-deja"><b>'+esc(l.plat)+'</b> <span class="nt-b ok">✓ terminé</span></div>';
    const fin=!!l.ouvert,o=l.ouvert||{};
    const tete=fin
      ?'<div><b>'+esc(o.plat||l.plat)+'</b> <span class="nt-b todo">⏳ à compléter</span><small class="rt-recap">mise en chauffe (ancien relevé) : '+esc((o.temp_chauffe!=null?String(o.temp_chauffe).replace('.',',')+' °C':'—')+(o.heure_chauffe?' à '+rtHeure(o.heure_chauffe):''))+'</small></div>'
      :(l.libre
        ?'<input type="text" id="rtP'+i+'" maxlength="120" placeholder="Nature du plat" value="'+esc(l.plat)+'" oninput="RT_LIGNES['+i+'].plat=this.value">'
        :'<label class="rt-chk"><input type="checkbox" id="rtK'+i+'"'+(l.chauffe?' checked':'')+' onchange="rtCocher('+i+')"> <b>'+esc(l.plat)+'</b> <small>'+esc(l.tags.join(' · '))+'</small></label>');
    const nomPai=(l.pai&&!fin)?'<input type="text" id="rtN'+i+'" maxlength="80" placeholder="Nom du plat apporté (facultatif) : ex. lasagnes sans arachide" style="flex-basis:100%">':'';
    const visible=fin||l.chauffe||l.libre;
    return '<div class="rt-lig" id="rtL'+i+'">'+tete
      +'<div class="rt-champs" id="rtC'+i+'"'+(visible?'':' style="display:none"')+'>'+nomPai
        +(fin
          ?'<input type="hidden" id="rtT'+i+'" value="'+esc(o.temp_chauffe!=null?String(o.temp_chauffe).replace('.',','):'')+'"><input type="hidden" id="rtHC'+i+'" value="'+esc(rtHeure(o.heure_chauffe))+'">'
          :rtBlocTemp(i,'T','1 · Mise en chauffe (facultatif)',[1,2,3,4,5],'Heure de mise en chauffe'))
        +'<div class="rt-bloc rt-finb" id="rtFB'+i+'">'+rtBlocTemp(i,'F','2 · Température de service (fin de chauffe)',[63,65,68,70,72,75],'Heure de fin de chauffe')
          +'<button type="button" class="btn btn-g" onclick="rtDetails('+i+')">Plus de détails</button>'
          +'<div class="rt-det" id="rtD'+i+'" style="display:none">'
            +'<label>T° après mixage (facultatif)</label><input type="text" inputmode="decimal" id="rtM'+i+'" placeholder="'+(l.mixage?'bébés':'si mixé')+'">'
            +'<label>Observations</label><textarea id="rtO'+i+'" rows="2" placeholder="Ex : remis au four, nouvelle mesure à 66 °C"></textarea>'
          +'</div><div class="rt-verdict" id="rtV'+i+'"></div></div>'
      +'</div></div>';
  }).join('');
  html+='<button type="button" class="btn btn-g" style="width:100%;justify-content:center;margin:6px 0 12px" onclick="rtAjouterLibre()"><i class="ti ti-plus"></i> Autre plat</button>';
  box.innerHTML=html;
}
function rtCocher(i){
  const on=document.getElementById('rtK'+i).checked;
  RT_LIGNES[i].chauffe=on;
  document.getElementById('rtC'+i).style.display=on?'':'none';
}
/* pas fin : ± 0,1 °C */
function rtPasFin(i,k){
  return '<div class="rt-fin"><button type="button" onclick="rtPas('+i+',-0.1,\''+k+'\')">− 0,1</button><button type="button" onclick="rtPas('+i+',0.1,\''+k+'\')">+ 0,1</button></div>';
}
function rtTempSet(i,v,k){
  k=k||'F';
  document.getElementById('rt'+k+i).value=String(v).replace('.',',');
  rtLigneMaj(i,k);
}
/* départ du − / + : 70 °C (usage habituel au service) */
function rtPas(i,d,k){
  k=k||'F';
  const v=rtNum(rtV(k,i));
  rtTempSet(i,v==null?(k==='F'?70:3):Math.round((v+d)*10)/10,k);
}
function rtHeureStr(m){m=((m%1440)+1440)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
function rtMaintenant(i,k){
  const n=new Date();
  document.getElementById('rt'+(k==='T'?'HC':'HF')+i).value=rtHeureStr(n.getHours()*60+n.getMinutes());
  rtLigneMaj(i,k,true);
}
function rtDetails(i){const d=document.getElementById('rtD'+i);d.style.display=d.style.display==='none'?'':'none';}
function rtAjouterLibre(){
  rtSauverSaisies();
  RT_LIGNES.push({plat:'',tags:[],mixage:false,libre:true,deja:false,chauffe:true,ouvert:null});
  rtRenderLignes('');rtRestaurerSaisies();
  const i=RT_LIGNES.length-1,el=document.getElementById('rtP'+i);if(el)el.focus();
}
/* conserver les valeurs tapées quand la liste est redessinée */
let RT_SAISIES={};
const RT_IDS=['F','T','HC','M','HF','O','N'];
function rtSauverSaisies(){
  RT_SAISIES={};
  RT_LIGNES.forEach(function(l,i){if(l.deja)return;RT_SAISIES[i]={};RT_IDS.forEach(function(k){const e=document.getElementById('rt'+k+i);if(e)RT_SAISIES[i][k]=e.value;});});
}
function rtRestaurerSaisies(){
  Object.keys(RT_SAISIES).forEach(function(i){RT_IDS.forEach(function(k){const e=document.getElementById('rt'+k+i);if(e&&RT_SAISIES[i][k]!=null)e.value=RT_SAISIES[i][k];});rtLigneMaj(+i,'F',true);});
}
const rtV=(k,i)=>(document.getElementById('rt'+k+i)||{}).value||'';
function rtEvaluer(fin){
  const pb=[];
  if(fin!=null&&fin<RT_SEUIL)pb.push('T° au service inférieure à '+RT_SEUIL+' °C');
  return{pb:pb,conforme:!pb.length};
}
/* k = température qui vient d'être saisie : l'heure correspondante se remplit seule (jour même) */
function rtLigneMaj(i,k,sansHeure){
  const T=document.getElementById('rt'+(k==='T'?'T':'F')+i);
  const h=document.getElementById('rt'+(k==='T'?'HC':'HF')+i);
  if(!sansHeure&&h&&T&&!h.value&&T.value.trim()&&document.getElementById('rtDate').value===rtJour()){
    const n=new Date();h.value=rtHeureStr(n.getHours()*60+n.getMinutes());
  }
  const fin=rtNum(rtV('F',i)),box=document.getElementById('rtV'+i);
  if(!box)return;
  if(fin==null){box.textContent='';box.className='rt-verdict';return;}
  const e=rtEvaluer(fin);
  box.className='rt-verdict '+(e.conforme?'ok':'nc');
  box.textContent=e.conforme?'✓ Conforme':'⚠ Non conforme : '+e.pb.join(', ')+' — indiquez l’observation (Plus de détails)';
}
function rtFermerSaisie(){document.getElementById('ovRemiseSaisie').classList.remove('on');}
function rtAlerte(m){
  const e=document.getElementById('rtErr');
  if(e){e.textContent=m||'';e.style.display=m?'':'none';}
  if(m)toast(m,true);
}

async function rtValiderSaisie(){
  if(RT_ENVOI)return;
  rtAlerte('');
  const date=document.getElementById('rtDate').value,par=document.getElementById('rtPar').value.trim();
  if(!date||date>rtJour()){rtAlerte('Choisissez une date qui n’est pas dans le futur.');return;}
  if(!par){rtAlerte('Indiquez le visa (qui a fait le relevé).');return;}
  const ajouts=[],majs=[];
  for(let i=0;i<RT_LIGNES.length;i++){
    const l=RT_LIGNES[i];
    if(l.deja)continue;
    if(!l.ouvert&&!l.chauffe&&!l.libre)continue;
    const plat=((l.libre?rtV('P',i):l.plat)+(l.pai&&!l.ouvert&&rtV('N',i).trim()?' : '+rtV('N',i).trim():'')).trim();
    const chauffe=rtNum(rtV('T',i)),fintxt=rtV('F',i).trim(),fin=rtNum(fintxt),mixage=rtNum(rtV('M',i)),obs=rtV('O',i).trim();
    if(chauffe==null&&fin==null){
      if(l.libre&&plat){rtAlerte('« '+plat+' » : saisissez au moins une température.');return;}
      continue;   /* rien de saisi pour ce plat */
    }
    if(!plat){rtAlerte('Indiquez la nature du plat.');return;}
    if([fin,chauffe,mixage].some(t=>t!=null&&(t<-30||t>150))){rtAlerte('« '+plat+' » : vérifiez les températures.');return;}
    if(l.ouvert&&fin==null)continue;   /* ancien relevé encore à compléter */
    let conforme=true;
    if(fin!=null){
      const e=rtEvaluer(fin);
      conforme=e.conforme;
      if(!e.conforme&&!obs){
        const fb=document.getElementById('rtFB'+i);if(fb)fb.style.display='';
        document.getElementById('rtD'+i).style.display='';
        document.getElementById('rtO'+i).focus();
        rtAlerte('« '+plat+' » est non conforme : indiquez l’observation.');return;
      }
    }
    const champs={temp_fin:fin,heure_fin:fin!=null?(rtV('HF',i)||null):null,temp_mixage:mixage,conforme:conforme,observation:obs||null,fait_par:par};
    if(l.ouvert)majs.push({id:l.ouvert.id,plat:plat,champs:champs});
    else ajouts.push(Object.assign({creche:RT_CRECHE,fait_le:date,plat:plat,temp_chauffe:chauffe,heure_chauffe:rtV('HC',i)||null},champs));
  }
  if(!ajouts.length&&!majs.length){rtAlerte('Aucune température saisie.');return;}
  RT_ENVOI=true;
  try{
    if(ajouts.length){
      const{data,error}=await sb.from('remise_temperature_journal').insert(ajouts).select();
      if(error||!data||data.length!==ajouts.length)throw error||new Error('refusé');
    }
    for(const m of majs){
      const{data,error}=await sb.from('remise_temperature_journal').update(m.champs).eq('id',m.id).is('temp_fin',null).select();
      if(error||!data||!data.length)throw error||new Error('« '+m.plat+' » : mise à jour refusée');
    }
    const n=ajouts.length+majs.length;
    toast(n+' plat'+(n>1?'s':'')+' enregistré'+(n>1?'s':'')+'.');
    rtFermerSaisie();
    await rtCharger();
  }catch(err){
    console.error('[rtValiderSaisie]',err);
    rtAlerte('Enregistrement impossible : '+((err&&err.message)||'droits insuffisants'));
  }finally{RT_ENVOI=false;}
}

/* ===== Export hebdomadaire : même présentation que la fiche papier (lundi → vendredi) ===== */
function rtLundi(iso){
  const d=new Date(iso+'T12:00:00');
  d.setDate(d.getDate()-((d.getDay()+6)%7));
  return d;
}
function rtNumSemaine(lundi){
  const j=new Date(Date.UTC(lundi.getFullYear(),lundi.getMonth(),lundi.getDate()+3));
  const d1=new Date(Date.UTC(j.getUTCFullYear(),0,4));
  return 1+Math.round(((j-d1)/864e5-3+((d1.getUTCDay()+6)%7))/7);
}
function rtT(v){return v==null?'':String(v).replace('.',',')+' °C';}
async function rtExporter(){
  const iso=(document.getElementById('rtSemaine')||{}).value||rtJour();
  const lundi=rtLundi(iso),dim=new Date(lundi);dim.setDate(dim.getDate()+6);
  const vendredi=new Date(lundi);vendredi.setDate(vendredi.getDate()+4);
  const w=window.open('','_blank');
  if(!w){toast('Autorisez l’ouverture de fenêtres pour imprimer la fiche.',true);return;}
  w.document.write('<p style="font-family:sans-serif">Préparation de la fiche…</p>');
  try{
    const{data,error}=await sb.from('remise_temperature_journal')
      .select('fait_le,plat,temp_chauffe,heure_chauffe,temp_fin,heure_fin,temp_mixage,conforme,observation,fait_par,created_at')
      .eq('creche',RT_CRECHE).gte('fait_le',rtJour(lundi)).lte('fait_le',rtJour(dim))
      .order('fait_le').order('created_at').limit(500);
    if(error)throw error;
    const jours=[];
    for(let i=0;i<7;i++){const d=new Date(lundi);d.setDate(d.getDate()+i);jours.push(rtJour(d));}
    /* samedi et dimanche ne s'impriment que s'il y a des relevés */
    const affiches=jours.filter((j,i)=>i<5||(data||[]).some(r=>r.fait_le===j));
    let corps='';
        affiches.forEach(j=>{
      const l=(data||[]).filter(r=>r.fait_le===j),n=Math.max(5,l.length);
      for(let i=0;i<n;i++){
        const r=l[i]||{};
        corps+='<tr>'+(i===0?'<td rowspan="'+n+'" class="jour">'+esc(rtJourNom(j))+'<br><small>'+esc(rtDateFr(j))+'</small></td>':'')
          +'<td class="plat">'+esc(r.plat||'')+'</td>'
          +'<td>'+esc(rtT(r.temp_chauffe))+'</td><td>'+esc(rtHeure(r.heure_chauffe))+'</td>'
          +'<td'+(r.conforme===false?' class="nc"':'')+'>'+esc(rtT(r.temp_fin))+'</td><td>'+esc(rtHeure(r.heure_fin))+'</td>'
          +'<td>'+esc(rtT(r.temp_mixage))+'</td>'
          +'<td class="obs">'+esc((r.temp_fin==null?'Température au service non saisie. ':'')+(r.conforme===false?'Non conforme. ':'')+(r.observation||''))+'</td>'
          +'<td>'+esc(r.fait_par||'')+'</td></tr>';
      }
    });
    w.document.open();
    w.document.write('<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Remise en température — semaine du '+esc(rtDateFr(rtJour(lundi)))+'</title>'
      +'<style>@page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;font-size:11px;color:#000}h1{text-align:center;font-size:16px;margin:0 0 8px}'
      +'.ent{display:flex;justify-content:space-between;margin:4px 0;font-weight:bold}table{width:100%;border-collapse:collapse;margin-top:8px}'
      +'th,td{border:1px solid #000;padding:4px;text-align:center;vertical-align:middle;height:22px}th{background:#eee;font-size:10.5px}'
      +'td.jour{font-weight:bold;background:#f6f6f6;width:70px}td.plat,td.obs{text-align:left}td.nc{font-weight:bold;color:#b00}small{font-weight:normal}'
      +'tr{page-break-inside:avoid}</style></head><body>'
      +'<h1>FICHE DE CONTRÔLE DE LA REMISE EN TEMPÉRATURES</h1>'
      +'<div class="ent"><span>SEMAINE DU '+esc(rtDateFr(rtJour(lundi)))+' AU '+esc(rtDateFr(rtJour(vendredi)))+'</span><span>SEM : '+rtNumSemaine(lundi)+'</span></div>'
      +'<div class="ent"><span>CRÈCHE : '+esc(RT_CRECHE)+'</span></div>'
      +'<table><tr><th>Jour</th><th>Nature des plats</th><th>Température de mise en chauffe</th><th>Heure de mise en chauffe</th><th>Température de service (fin de chauffe)</th><th>Heure de fin de chauffe</th><th>Température après mixage (facultatif)</th><th>Observations</th><th>Visa</th></tr>'+corps+'</table>'
      +'<script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script><div style="text-align:center;font-size:9px;color:#999;margin-top:14px">Application créée par David Bucari</div></body></html>');
    w.document.close();
  }catch(e){
    console.error('[rtExporter]',e);
    try{w.close();}catch(_e){}
    toast('Export impossible : '+((e&&e.message)||'erreur'),true);
  }
}

document.getElementById('qRemise').onclick=rtOuvrir;
