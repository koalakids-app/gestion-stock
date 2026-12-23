/* ---------- PDF SIGNÉ ----------
   Un bouton sur les documents signés à distance (.pdf ou .docx) : télécharge « … - signé.pdf »,
   le document suivi d'une page de signatures (image, signataire, date). Tout se fait dans le
   navigateur, le fichier stocké n'est pas modifié.
   - PDF d'origine : pages copiées telles quelles (texte intact), page de signatures ajoutée.
   - Word : le document est mis en page par docx-preview (vendor/) puis dessiné par le navigateur
     lui-même (SVG foreignObject : puces et numéros conservés, ce que html2canvas ne sait pas faire).
     Un léger débordement est réduit pour tenir sur la page ; au-delà, coupe sur une ligne blanche. */

let PDF_SIGNE_EN_COURS=false;
const PS_W=1240,PS_H=1754;                       // page de signatures : A4 à 150 points par pouce
const PS_MENTION='Application créée par David Bucari';

function psCharger(src){
  return new Promise((ok,ko)=>{
    const s=document.createElement('script');
    s.src=src;s.onload=()=>ok();s.onerror=()=>{s.remove();ko(new Error('module non chargé : '+src));};
    document.head.appendChild(s);
  });
}

/* Page(s) de signatures, dessinées sur canvas (3 signatures par page). */
async function psPagesSignatures(d,sigs){
  const pages=[];
  for(let p=0;p<sigs.length;p+=3){
    const cv=document.createElement('canvas');cv.width=PS_W;cv.height=PS_H;
    const g=cv.getContext('2d');
    g.fillStyle='#fff';g.fillRect(0,0,PS_W,PS_H);
    g.fillStyle='#4A3F9F';g.font='bold 40px Arial,Helvetica,sans-serif';
    g.fillText('Signature du document',90,130);
    g.fillStyle='#2B2740';g.font='26px Arial,Helvetica,sans-serif';
    let y=180,ligne='';
    String(d.titre||'').split(/\s+/).forEach(mot=>{
      const essai=ligne?ligne+' '+mot:mot;
      if(ligne&&g.measureText(essai).width>PS_W-180){g.fillText(ligne,90,y);y+=36;ligne=mot;}
      else ligne=essai;
    });
    g.fillText(ligne,90,y);y+=50;
    for(const s of sigs.slice(p,p+3)){
      const q=new Date(s.signed_at);
      g.strokeStyle='#8E8AA8';g.lineWidth=2;g.strokeRect(90,y,PS_W-180,400);
      g.fillStyle='#2B2740';
      g.font='bold 28px Arial,Helvetica,sans-serif';g.fillText('Lu et approuvé — signé à distance',120,y+55);
      g.font='26px Arial,Helvetica,sans-serif';
      g.fillText('Signataire : '+(s.signataire||''),120,y+105,PS_W-240);
      g.fillText('Date de signature : '+q.toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'})
        +' à '+q.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}),120,y+150);
      const im=new Image();im.src=s.signature_data;await im.decode();
      const sc=Math.min(600/im.width,200/im.height);
      g.drawImage(im,120,y+180,im.width*sc,im.height*sc);
      y+=440;
    }
    g.fillStyle='#8E8AA8';g.font='18px Arial,Helvetica,sans-serif';g.textAlign='center';
    g.fillText(PS_MENTION,PS_W/2,PS_H-40);
    pages.push(cv);
  }
  return pages;
}

/* Ajoute un canvas comme page de PDF (largeur et hauteur en points). */
async function psAjouterImage(pdf,cv,largeur,hauteur){
  const img=await pdf.embedJpg(cv.toDataURL('image/jpeg',0.92));
  pdf.addPage([largeur,hauteur]).drawImage(img,{x:0,y:0,width:largeur,height:hauteur});
}

/* Nombre de points non blancs de chaque ligne de pixels : sert à couper entre deux lignes de texte. */
function psEncre(cv){
  const data=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;
  const res=new Int32Array(cv.height);
  for(let y=0;y<cv.height;y++){
    let n=0;
    for(let x=0;x<cv.width;x+=2){
      const i=(y*cv.width+x)*4;
      if(data[i]+data[i+1]+data[i+2]<720)n++;
    }
    res[y]=n;
  }
  return res;
}

/* Les puces de Word sont des caractères des polices Symbol / Wingdings, absentes des tablettes et
   d'autres postes : on les remplace par leur équivalent courant. */
function psPuces(style){
  const equivalents={'\uf0b7':'•','\uf0a7':'▪','\uf0d8':'➢','\uf0fc':'✓','\uf076':'❖','\uf0a8':'□','\uf0e0':'➔'};
  style.textContent=style.textContent.replace(/[^{}]*\{[^{}]*\}/g,regle=>{
    if(!/[\uf000-\uf0ff]/.test(regle))return regle;
    return regle.replace(/[\uf000-\uf0ff]/g,c=>equivalents[c]||'•').replace(/font-family:[^;}]*/g,'font-family:Arial,sans-serif');
  });
}

/* Dessine une partie du document sur un canvas avec le moteur du navigateur. */
async function psPhoto(section,styles,ech){
  const w=section.offsetWidth,h=section.offsetHeight;
  const boite=document.createElement('div');
  boite.setAttribute('xmlns','http://www.w3.org/1999/xhtml');
  styles.forEach(s=>boite.appendChild(s.cloneNode(true)));
  boite.appendChild(section.cloneNode(true));
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w*ech+'" height="'+h*ech+'" viewBox="0 0 '+w+' '+h+'">'
    +'<foreignObject width="'+w+'" height="'+h+'">'+new XMLSerializer().serializeToString(boite)+'</foreignObject></svg>';
  const im=new Image();
  im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  await im.decode();
  const cv=document.createElement('canvas');cv.width=w*ech;cv.height=h*ech;
  const g=cv.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);
  g.drawImage(im,0,0);
  return cv;
}

/* Découpe le dessin d'une partie du Word en pages A4 (ou au format du document), marges conservées. */
function psDecouper(cv,hPage,haut,bas){
  if(cv.height<=hPage*1.12){                       // tient sur une page, au besoin un peu réduit
    const page=document.createElement('canvas');page.width=cv.width;page.height=hPage;
    const g=page.getContext('2d');
    g.fillStyle='#fff';g.fillRect(0,0,page.width,page.height);
    const r=Math.min(1,hPage/cv.height);
    g.drawImage(cv,(cv.width-cv.width*r)/2,0,cv.width*r,cv.height*r);
    return[page];
  }
  const encre=psEncre(cv),pages=[];
  let y=0;
  while(y<cv.height){
    const marge=y?haut:0;                          // la 1re page a déjà sa marge haute
    let dispo=hPage-marge-bas,fin=cv.height;
    if(fin-y>dispo){
      let mieux=y+dispo,min=Infinity;
      for(let l=y+dispo;l>y+dispo*0.8;l--){
        if(encre[l]<min){min=encre[l];mieux=l;if(!min)break;}
      }
      fin=mieux;
    }
    if(y&&!encre.subarray(y,fin).some(n=>n>0))break;  // il ne reste que du blanc
    const page=document.createElement('canvas');page.width=cv.width;page.height=hPage;
    const g=page.getContext('2d');
    g.fillStyle='#fff';g.fillRect(0,0,page.width,page.height);
    g.drawImage(cv,0,y,cv.width,fin-y,0,marge,cv.width,fin-y);
    pages.push(page);
    y=fin;
  }
  return pages;
}

async function psWord(pdf,octets){
  if(!window.docx||!window.docx.renderAsync)await psCharger('vendor/docx-preview/docx-preview.min.js');
  const boite=document.createElement('div');
  boite.style.cssText='position:absolute;left:-20000px;top:0;background:#fff;color:#000';
  document.body.appendChild(boite);
  try{
    await window.docx.renderAsync(octets,boite,null,{inWrapper:false,ignoreLastRenderedPageBreak:false,useBase64URL:true});
    if(document.fonts)await document.fonts.ready;
    await Promise.all([...boite.querySelectorAll('img')].map(i=>i.decode().catch(()=>{})));
    const parties=[...boite.querySelectorAll('section.docx')];
    if(!parties.length)throw new Error('fichier Word illisible');
    const styles=[...boite.querySelectorAll('style')];
    styles.forEach(psPuces);
    for(const s of parties){
      const st=getComputedStyle(s);
      const w=s.offsetWidth,h=parseFloat(st.minHeight)||w*PS_H/PS_W;
      const ech=2;
      const cv=await psPhoto(s,styles,ech);
      const pages=psDecouper(cv,Math.round(h*ech),Math.round(parseFloat(st.paddingTop)*ech),Math.round(parseFloat(st.paddingBottom)*ech));
      for(const page of pages){
        const g=page.getContext('2d');
        g.fillStyle='#8E8AA8';g.font=(9*ech)+'px Arial,Helvetica,sans-serif';g.textAlign='center';
        g.fillText(PS_MENTION,page.width/2,page.height-8*ech);
        await psAjouterImage(pdf,page,w*0.75,h*0.75);   // 1 px CSS = 0,75 point
      }
    }
  }finally{
    boite.remove();
  }
}

/* Signatures reçues d'un document (image, signataire, date). */
async function psSignatures(d){
  const sigs=[];
  for(const e of sdSignes(d)){
    const{data}=await sdLireSignature(e.id);
    if(data&&data.signature_data)sigs.push(data);
  }
  return sigs;
}

/* PDF d'origine suivi de la ou des pages de signatures (aperçu et téléchargement). */
async function psPdfSigne(d,sigs){
  if(window.kkLibs)await kkLibs.pret();
  if(typeof PDFLib==='undefined')throw new Error('pdf-lib non chargé — recharger la page');
  const r=await fetch(d.fichier_url);
  if(!r.ok)throw new Error('HTTP '+r.status);
  const octets=await r.arrayBuffer();
  let pdf;
  if(/\.pdf(\?|$)/i.test(d.fichier_url)){
    /* Un PDF protégé contre la modification est refusé par pdf-lib (message d'erreur). */
    pdf=await PDFLib.PDFDocument.load(octets);
  }else{
    pdf=await PDFLib.PDFDocument.create();
    await psWord(pdf,octets);
  }
  for(const page of await psPagesSignatures(d,sigs))await psAjouterImage(pdf,page,595.28,841.89);
  return new Blob([await pdf.save()],{type:'application/pdf'});
}

async function sdTelechargerPdf(id){
  const d=DOCS.find(x=>x.id===id);
  if(!d||!d.fichier_url||PDF_SIGNE_EN_COURS)return;
  PDF_SIGNE_EN_COURS=true;
  toast('Préparation du PDF signé…');
  try{
    const sigs=await psSignatures(d);
    if(!sigs.length)throw new Error('signature introuvable');
    const blob=await psPdfSigne(d,sigs);
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download=(d.titre||'document').replace(/[\\/:*?"<>|]+/g,' ').trim()+' - signé.pdf';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    toast('PDF signé téléchargé');
  }catch(e){
    console.error('sdTelechargerPdf',e);
    toast('PDF signé impossible : '+(e&&e.message?e.message:e));
  }finally{
    PDF_SIGNE_EN_COURS=false;
  }
}
