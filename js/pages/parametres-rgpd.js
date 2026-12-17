/* ═════════════════════════════════════════════════════════════════
   DOCUMENTS RGPD (Paramètres › Les établissements › « Documents RGPD »)

   - Politique de confidentialité : publique (confidentialite.html, version Word
     docs/politique-confidentialite.docx servie par GitHub Pages).
   - Registres des traitements : PRIVÉS, bucket `rgpd` réservé à la direction
     (sql/rgpd_documents.sql). UN REGISTRE PAR ENTREPRISE (responsable de traitement) :
     les entreprises sont les raisons sociales distinctes des établissements
     (`etablissements.raison_sociale`), fichier `registre-rgpd-<entreprise>.docx`.
     Sans raison sociale renseignée, on retombe sur l'unique `registre-rgpd.docx` d'origine
     (qui reste proposé tant qu'il existe). Ouverture par lien signé de 60 s, inscrite dans
     acces_documents ; la direction dépose ou remplace chaque fichier ici même.
   ═════════════════════════════════════════════════════════════════ */
const RGPD_BUCKET='rgpd';
const RGPD_ANCIEN='registre-rgpd.docx';
const RGPD_MIME='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
let RGPD_ENTREPRISES=[];   // [{cle,nom,fichier,creches:[...]}]

function rgpdStatut(m,err){const e=document.getElementById('rgpdStatut');if(e){e.textContent=m||'';e.style.color=err?'var(--red,#C62828)':'';}}
function rgpdCle(nom){
  return String(nom||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
}
/* Entreprises = raisons sociales distinctes des établissements, avec leurs crèches. */
function rgpdEntreprises(){
  const par=new Map();
  (typeof ETABS!=='undefined'?ETABS:[]).forEach(function(e){
    const nom=String(e.raison_sociale||'').trim(); if(!nom) return;
    const cle=rgpdCle(nom); if(!cle) return;
    const cr=(typeof CRECHES!=='undefined'?CRECHES:[]).find(function(c){return String(c.id)===String(e.creche_id);});
    const f=par.get(cle)||{cle:cle,nom:nom,fichier:'registre-rgpd-'+cle+'.docx',creches:[]};
    if(cr&&cr.name&&f.creches.indexOf(cr.name)<0) f.creches.push(cr.name);
    par.set(cle,f);
  });
  return Array.from(par.values()).sort(function(a,b){return a.nom.localeCompare(b.nom,'fr');});
}

async function rgpdActualiser(){
  const zone=document.getElementById('rgpdListe'); if(!zone) return;
  if(typeof ETABS==='undefined'||!ETABS.length){ if((rgpdActualiser._n=(rgpdActualiser._n||0)+1)<=10) setTimeout(rgpdActualiser,1000); return; }
  let fichiers=[];
  try{
    const{data,error}=await sb.storage.from(RGPD_BUCKET).list('',{limit:100});
    if(error)throw error;
    fichiers=data||[];
  }catch(e){
    rgpdStatut('Stockage indisponible : '+(e.message||e)+' (le script sql/rgpd_documents.sql est-il appliqué ?)',true);
    return;
  }
  rgpdStatut('');
  const date=function(f){return f?new Date(f.updated_at||f.created_at).toLocaleDateString('fr-FR'):'';};
  RGPD_ENTREPRISES=rgpdEntreprises();
  const lignes=RGPD_ENTREPRISES.map(function(en){
    const f=fichiers.find(function(x){return x.name===en.fichier;});
    return rgpdLigneHtml(en.nom,en.creches.join(', '),en.cle,!!f,f?'Déposé le '+date(f):'Aucun registre déposé');
  });
  const ancien=fichiers.find(function(x){return x.name===RGPD_ANCIEN;});
  if(!RGPD_ENTREPRISES.length) lignes.push(rgpdLigneHtml('Registre des traitements','Aucune raison sociale renseignée dans les établissements : un seul registre.','',!!ancien,ancien?'Déposé le '+date(ancien):'Aucun registre déposé'));
  else if(ancien) lignes.push(rgpdLigneHtml('Ancien registre unique (avant le passage à un registre par entreprise)','À remplacer par les registres ci-dessus puis à supprimer du stockage.','',true,'Déposé le '+date(ancien),true));
  zone.innerHTML=lignes.join('');
}
function rgpdLigneHtml(titre,sous,cle,existe,statut,ancien){
  const k=esc(cle);
  return '<div style="border:1px solid var(--border,#e3e6e8);border-radius:10px;padding:10px 12px;margin-top:8px;display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap">'
    +'<div style="min-width:0"><div style="font-weight:700">'+esc(titre)+'</div>'
    +(sous?'<div class="hint" style="margin:2px 0 0">'+esc(sous)+'</div>':'')
    +'<div class="hint" style="margin:2px 0 0">'+esc(statut)+'</div></div>'
    +'<div style="display:flex;gap:8px;flex-wrap:wrap">'
    +'<button class="btn btn-s btn-sm" type="button"'+(existe?'':' disabled')+' onclick="rgpdOuvrirRegistre(\''+k+'\')"><i class="ti ti-file-text"></i> Ouvrir</button>'
    +(ancien?'':'<button class="btn btn-g btn-sm" type="button" onclick="rgpdChoisir(\''+k+'\')"><i class="ti ti-upload"></i> Déposer / remplacer</button>')
    +'</div></div>';
}
function rgpdFichierDe(cle){
  if(!cle) return RGPD_ANCIEN;
  const en=RGPD_ENTREPRISES.find(function(x){return x.cle===cle;});
  return en?en.fichier:null;
}
function rgpdNomDe(cle){
  const en=RGPD_ENTREPRISES.find(function(x){return x.cle===cle;});
  return en?en.nom:'';
}

async function rgpdOuvrirRegistre(cle){
  const fichier=rgpdFichierDe(cle||''); if(!fichier) return;
  try{
    const{data,error}=await sb.storage.from(RGPD_BUCKET).createSignedUrl(fichier,60);
    if(error)throw error;
    Promise.resolve(sb.from('acces_documents').insert({bucket:RGPD_BUCKET,chemin:fichier,libelle:'Registre RGPD'+(rgpdNomDe(cle)?' — '+rgpdNomDe(cle):'')})).catch(function(){});
    window.open(data.signedUrl,'_blank','noopener');
  }catch(e){toast('Ouverture impossible : '+(e.message||e),true);}
}

let rgpdCibleDepot='';
function rgpdChoisir(cle){
  rgpdCibleDepot=cle||'';
  const i=document.getElementById('rgpdFichier'); if(i) i.click();
}
async function rgpdDeposer(input){
  const f=input.files&&input.files[0];input.value='';
  if(!f)return;
  const fichier=rgpdFichierDe(rgpdCibleDepot); if(!fichier)return;
  const nom=rgpdNomDe(rgpdCibleDepot);
  if(!/\.docx$/i.test(f.name)){toast('Choisissez un fichier Word (.docx).',true);return;}
  if(f.size>8*1024*1024){toast('Fichier trop volumineux (8 Mo maximum).',true);return;}
  if(!confirm('Déposer « '+f.name+' » comme registre RGPD'+(nom?' de '+nom:'')+' ? Il remplace la version actuelle.'))return;
  rgpdStatut('Envoi…');
  const{error}=await sb.storage.from(RGPD_BUCKET).upload(fichier,f,{upsert:true,contentType:RGPD_MIME});
  if(error){rgpdStatut('Échec de l\'envoi : '+error.message,true);toast('Échec de l\'envoi',true);return;}
  toast('Registre déposé');
  rgpdActualiser();
}

window.rgpdActualiser=rgpdActualiser;
window.rgpdOuvrirRegistre=rgpdOuvrirRegistre;
window.rgpdChoisir=rgpdChoisir;
window.rgpdDeposer=rgpdDeposer;
document.addEventListener('DOMContentLoaded',()=>setTimeout(rgpdActualiser,1500));
