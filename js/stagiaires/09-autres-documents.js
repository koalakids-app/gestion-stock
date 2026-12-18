/* ===== AUTRES DOCUMENTS REMIS PAR LA PERSONNE (usage interne) ================
   Pièces que la stagiaire nous donne en dehors du catalogue des pièces demandées
   (attestation de stage, courrier de l'école…). Table stagiaires_autres_documents
   (sql/stagiaires_autres_documents.sql), fichiers dans le bucket `stagiaires`
   sous <id fiche>/autres/. Jamais visibles par la personne. */
let stgAdCache=[];
let stgAdOk=true;
const STG_AD_TITRES=['Attestation de stage','Convention de stage signée','Courrier de l\'école','Évaluation de l\'école','Certificat','Autre document'];

async function stgAdChemins(id){
  const r=await sb.from('stagiaires_autres_documents').select('path').eq('stagiaire_id',id);
  return (r.data||[]).map(x=>x.path).filter(Boolean);
}

async function stgRenderAutresDocs(){
  const zone=document.getElementById('stg-autres-zone');
  if(!zone||!stgFicheId)return;
  const id=stgFicheId;
  if(zone.dataset.fiche!==String(id)){
    zone.innerHTML='';zone.dataset.fiche=String(id);
    const r=await sb.from('stagiaires_autres_documents').select('*').eq('stagiaire_id',id).order('created_at',{ascending:false});
    if(String(stgFicheId)!==String(id))return;
    stgAdOk=!r.error;
    stgAdCache=stgAdCache.filter(e=>String(e.stagiaire_id)!==String(id)).concat(r.data||[]);
  }
  let h='<div style="font-weight:700;font-size:13px;margin-bottom:4px"><i class="ti ti-folder" style="color:var(--koala)"></i> Autres documents remis par la personne</div>'
    +'<p style="font-size:11.5px;color:var(--muted);margin:0 0 9px">Pièces qu\'elle nous donne en plus de celles demandées ci-dessus '
    +'(attestation de stage…). <b>Usage interne</b> : la personne ne les voit pas (photo ou PDF, 12 Mo maximum).</p>';
  if(!stgAdOk){
    zone.innerHTML=h+'<p style="font-size:12.5px;color:var(--red)">Indisponible : le script <code>sql/stagiaires_autres_documents.sql</code> '
      +'n\'a pas encore été appliqué sur Supabase.</p>';
    return;
  }
  h+=stgAdCache.filter(e=>String(e.stagiaire_id)===String(id)).map(e=>
    '<div style="display:flex;align-items:center;gap:7px;background:#FAFAFD;border:1px solid var(--border);border-radius:7px;padding:6px 9px;margin-bottom:5px;flex-wrap:wrap">'
    +'<button type="button" onclick="stgAdOuvrir(\''+e.id+'\')" title="Ouvrir" style="flex:1;min-width:110px;text-align:left;border:none;background:none;padding:0;cursor:pointer;'
    +'font-family:inherit;font-size:12px;color:var(--koala-dark);text-decoration:underline;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'
    +escHtml(e.libelle||e.filename||'Document')+'</button>'
    +'<span style="font-size:10.5px;color:var(--muted)">'+escHtml(new Date(e.created_at).toLocaleDateString('fr-FR'))+(e.ajoute_par?' · '+escHtml(e.ajoute_par):'')+'</span>'
    +'<button class="ibtn" style="width:26px;height:26px;font-size:13px;color:var(--red)" title="Supprimer" onclick="stgAdSupprimer(\''+e.id+'\')"><i class="ti ti-trash"></i></button>'
    +(e.note?'<div style="flex:0 0 100%;font-size:11px;color:var(--muted)">'+escHtml(e.note)+'</div>':'')
    +'</div>').join('');
  h+='<div style="display:grid;gap:6px;margin-top:6px">'
    +'<input id="stg-ad-titre" class="input" list="stg-ad-titres" placeholder="Nom du document (ex. Attestation de stage)" maxlength="120">'
    +'<datalist id="stg-ad-titres">'+STG_AD_TITRES.map(t=>'<option value="'+escHtml(t)+'">').join('')+'</datalist>'
    +'<input id="stg-ad-note" class="input" placeholder="Note (facultatif)" maxlength="300">'
    +'<div><button class="btn-sm" onclick="document.getElementById(\'stg-ad-fichier\').click()"><i class="ti ti-upload"></i> Téléverser un document</button>'
    +'<input type="file" id="stg-ad-fichier" accept="image/*,application/pdf" style="display:none" onchange="stgAdUpload(event)">'
    +' <span id="stg-ad-st" style="font-size:11.5px;color:var(--muted)"></span></div></div>';
  zone.innerHTML=h;
}

async function stgAdUpload(ev){
  const input=ev.target,file=(input.files||[])[0];
  input.value='';
  if(!file||!stgFicheId)return;
  const st=document.getElementById('stg-ad-st');
  if(file.size>12*1024*1024){if(st)st.textContent='⚠ Fichier trop lourd (12 Mo maximum).';return;}
  const titre=((document.getElementById('stg-ad-titre')||{}).value||'').trim()||file.name;
  const note=((document.getElementById('stg-ad-note')||{}).value||'').trim()||null;
  if(st)st.textContent='⏳ Envoi de '+file.name+'…';
  const ext=(file.name.split('.').pop()||'bin').replace(/[^a-z0-9]/gi,'').slice(0,5)||'bin';
  const path=stgFicheId+'/autres/'+Date.now()+'_'+Math.random().toString(36).slice(2)+'.'+ext;
  try{
    const {error}=await sb.storage.from(STG_BUCKET).upload(path,file);
    if(error)throw error;
    const {data,error:ie}=await sb.from('stagiaires_autres_documents').insert({
      stagiaire_id:stgFicheId,libelle:titre,note:note,bucket:STG_BUCKET,path:path,
      filename:file.name,mime:file.type||null,taille:file.size,
      ajoute_par:(currentProfile&&currentProfile.name)||(currentUser&&currentUser.email)||'la crèche'
    }).select().single();
    if(ie){await sb.storage.from(STG_BUCKET).remove([path]);throw ie;}
    stgAdCache.push(data);
    stgRenderAutresDocs();
    showBanner('Document ajouté ✅');
  }catch(e){
    console.error('[Stagiaires] autres documents',e.message);
    if(st)st.textContent='⚠ Erreur : '+e.message;
  }
}

async function stgAdOuvrir(id){
  const e=stgAdCache.find(x=>String(x.id)===String(id));
  if(!e)return;
  if(typeof kkJournaliserAcces==='function')kkJournaliserAcces(e.bucket||STG_BUCKET,e.path,{entite_type:'stagiaire',entite_id:e.stagiaire_id,libelle:e.filename});
  const {data,error}=await sb.storage.from(e.bucket||STG_BUCKET).createSignedUrl(e.path,STG_URL_TTL);
  if(error||!data)return alert('Ouverture impossible : '+((error&&error.message)||'erreur inconnue'));
  window.open(data.signedUrl,'_blank','noopener');
}

async function stgAdSupprimer(id){
  const e=stgAdCache.find(x=>String(x.id)===String(id));
  if(!e)return;
  if(!confirm('Supprimer « '+(e.libelle||e.filename||'ce document')+' » ?'))return;
  const ok=await dbDelete('stagiaires_autres_documents',id);
  if(!ok)return showBanner('Suppression impossible.','error');
  await sb.storage.from(e.bucket||STG_BUCKET).remove([e.path]);
  stgAdCache=stgAdCache.filter(x=>String(x.id)!==String(id));
  stgRenderAutresDocs();
  showBanner('Document supprimé.');
}
