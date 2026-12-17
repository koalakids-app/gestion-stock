// ══════════════ MODULE NOTES / PENSE-BÊTE ══════════════
let noteCache=[];

async function noteInit(){
  await noteLoad();
}

async function noteLoad(){
  const{data,error}=await sb.from('notes_libres').select('*').eq('user_id',currentUser.id).order('updated_at',{ascending:false});
  if(error){showBanner('Erreur chargement notes.','error');noteCache=[];}
  else noteCache=data||[];
  noteRender();
  await noteAutresLoad();
}

/* Lecture seule des notes des autres référent·e·s : réservée à un seul compte
   (la règle SQL notes_libres_select_cp1 est la vraie protection). */
const NOTE_LECTEUR_AUTRES='cp1.koalakids@outlook.fr';
let noteAutres=[],noteAutresNoms={},noteAutresCreche={},noteAutresFiltre='';
function noteLecteurAutres(){
  return !!(currentUser&&String(currentUser.email||'').toLowerCase()===NOTE_LECTEUR_AUTRES);
}
async function noteAutresLoad(){
  const zone=document.getElementById('note-autres');
  if(!zone)return;
  if(!noteLecteurAutres()){zone.innerHTML='';noteAutres=[];return;}
  const{data,error}=await sb.from('notes_libres').select('*').neq('user_id',currentUser.id).order('updated_at',{ascending:false});
  if(error){noteAutres=[];zone.innerHTML='';return;}
  noteAutres=data||[];
  const ids=[...new Set(noteAutres.map(n=>n.user_id))];
  const noms={};
  if(ids.length){
    const{data:refs}=await sb.from('referents').select('user_id,name,creche_id').in('user_id',ids);
    (refs||[]).forEach(r=>{noms[r.user_id]=r.name;noteAutresCreche[r.user_id]=r.creche_id||'';});
  }
  noteAutresNoms=noms;
  noteAutresRender();
}
function noteAutresChoisir(v){noteAutresFiltre=v;noteAutresRender();}
function noteAutresRender(){
  const zone=document.getElementById('note-autres');
  const noms=noteAutresNoms;
  if(!zone)return;
  if(!noteAutres.length){zone.innerHTML='';return;}
  const liste=noteAutres.filter(n=>!noteAutresFiltre||String(noteAutresCreche[n.user_id]||'')===noteAutresFiltre);
  const opts='<option value="">Toutes les crèches</option>'
    +(typeof cacheCreches!=='undefined'?cacheCreches:[]).map(c=>'<option value="'+escHtml(String(c.id))+'"'+(String(c.id)===noteAutresFiltre?' selected':'')+'>'+escHtml(c.name||'')+'</option>').join('');
  zone.innerHTML='<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:18px 0 8px"><span style="font-weight:700"><i class="ti ti-eye"></i> Notes des autres référent·e·s (lecture seule)</span>'
    +'<select class="finput" style="width:auto" onchange="noteAutresChoisir(this.value)">'+opts+'</select></div>'
    +(liste.length?'':'<div style="color:var(--muted);font-size:13px;padding:10px">Aucune note pour cette crèche.</div>')
    +'<div style="display:flex;flex-direction:column;gap:10px">'
    +liste.map(function(n){
      return '<div style="background:var(--card);border:1.5px dashed var(--border);border-radius:10px;padding:12px 14px">'
        +'<div style="font-size:11px;color:var(--muted);margin-bottom:4px">'+escHtml(noms[n.user_id]||'Autre référent·e')+' · '+new Date(n.updated_at).toLocaleDateString('fr-FR')+'</div>'
        +(n.titre?'<div style="font-weight:700">'+escHtml(n.titre)+'</div>':'')
        +'<div style="white-space:pre-wrap">'+escHtml(n.contenu)+'</div>'
      +'</div>';
    }).join('')
    +'</div>';
}

async function noteAdd(){
  const titre=(document.getElementById('note-new-titre').value||'').trim()||null;
  const contenu=(document.getElementById('note-new-contenu').value||'').trim();
  if(!contenu){document.getElementById('note-new-contenu').focus();return;}
  const row={user_id:currentUser.id,titre:titre,contenu:contenu};
  const{data,error}=await sb.from('notes_libres').insert(row).select().single();
  if(error){showBanner('Erreur ajout note.','error');return;}
  noteCache.unshift(data);
  document.getElementById('note-new-titre').value='';
  document.getElementById('note-new-contenu').value='';
  noteRender();
  showBanner('Note ajoutée !');
  notePrevenirLecteur(data);
}

/* Prévient (push) le compte lecteur quand quelqu'un d'autre ajoute une note.
   Jamais bloquant ; le contenu n'est pas envoyé, seulement le titre. */
async function notePrevenirLecteur(note){
  try{
    if(noteLecteurAutres())return;
    const{data:r}=await sb.from('referents').select('id').ilike('email',NOTE_LECTEUR_AUTRES).maybeSingle();
    if(!r)return;
    const auteur=(typeof currentProfile!=='undefined'&&currentProfile&&currentProfile.name)||'Un·e référent·e';
    await callFn('notify-push',{referent_ids:[r.id],title:'Nouvelle note',body:auteur+(note.titre?' : '+note.titre:' a ajouté une note'),url:'./demandes.html',tag:'note-'+note.id});
  }catch(e){}
}

async function noteSave(id){
  const n=noteCache.find(x=>x.id===id);if(!n)return;
  const titreEl=document.getElementById('note-titre-'+id);
  const contenuEl=document.getElementById('note-contenu-'+id);
  const titre=(titreEl.value||'').trim()||null;
  const contenu=(contenuEl.value||'').trim();
  if(!contenu){showBanner('Une note ne peut pas être vide.','error');return;}
  const{error}=await sb.from('notes_libres').update({titre:titre,contenu:contenu,updated_at:new Date().toISOString()}).eq('id',id);
  if(error){showBanner('Erreur enregistrement note.','error');return;}
  n.titre=titre;n.contenu=contenu;n.updated_at=new Date().toISOString();
  showBanner('Note enregistrée.');
}

async function noteDelete(id){
  if(!confirm('Supprimer cette note ?'))return;
  const{error}=await sb.from('notes_libres').delete().eq('id',id);
  if(error){showBanner('Erreur suppression.','error');return;}
  noteCache=noteCache.filter(x=>x.id!==id);noteRender();
}

function noteCard(n){
  return '<div style="background:var(--card);border:1.5px solid var(--border);border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:6px">'
    +'<input class="finput" id="note-titre-'+n.id+'" type="text" value="'+escHtml(n.titre||'')+'" placeholder="Titre (facultatif)" style="font-weight:700;border:none;padding:2px 0;background:transparent"/>'
    +'<textarea class="finput" id="note-contenu-'+n.id+'" rows="3" style="resize:vertical;border:none;padding:2px 0;background:transparent">'+escHtml(n.contenu)+'</textarea>'
    +'<div style="display:flex;justify-content:space-between;align-items:center;margin-top:2px">'
      +'<span style="font-size:11px;color:var(--muted)">Modifiée le '+new Date(n.updated_at).toLocaleDateString('fr-FR')+'</span>'
      +'<div style="display:flex;gap:2px">'
        +'<button class="btn-sm" onclick="noteSave(\''+n.id+'\')"><i class="ti ti-device-floppy"></i> Enregistrer</button>'
        +'<button class="ibtn del" onclick="noteDelete(\''+n.id+'\')" title="Supprimer"><i class="ti ti-trash"></i></button>'
      +'</div>'
    +'</div>'
  +'</div>';
}

function noteRender(){
  const list=document.getElementById('note-list');
  if(!list)return;
  if(!noteCache.length){
    list.innerHTML='<div style="text-align:center;color:var(--muted);padding:30px;font-size:13px"><i class="ti ti-notes" style="font-size:28px;display:block;margin-bottom:6px;opacity:0.5"></i>Aucune note pour le moment.</div>';
    return;
  }
  /* La synchro automatique (syncRedessine) redessine la liste depuis le cache :
     sans précaution, ce qui est tapé et pas encore enregistré serait effacé.
     On relève donc les champs modifiés avant de redessiner, puis on les remet. */
  const brouillons={};
  let focus=null;
  const actif=document.activeElement;
  noteCache.forEach(function(n){
    const t=document.getElementById('note-titre-'+n.id),c=document.getElementById('note-contenu-'+n.id);
    if(!t||!c)return;
    const modifie=(t.value!==(n.titre||''))||(c.value!==n.contenu);
    if(modifie)brouillons[n.id]={titre:t.value,contenu:c.value};
    if(actif===t||actif===c)focus={id:actif.id,debut:actif.selectionStart,fin:actif.selectionEnd};
  });
  list.innerHTML=noteCache.map(noteCard).join('');
  Object.keys(brouillons).forEach(function(id){
    const t=document.getElementById('note-titre-'+id),c=document.getElementById('note-contenu-'+id);
    if(t)t.value=brouillons[id].titre;
    if(c)c.value=brouillons[id].contenu;
  });
  if(focus){
    const el=document.getElementById(focus.id);
    if(el){try{el.focus({preventScroll:true});el.setSelectionRange(focus.debut,focus.fin);}catch(e){}}
  }
}
