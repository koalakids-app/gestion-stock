/* Choix d'un mot de passe après un lien d'invitation ou de réinitialisation :
   la session ouverte par le lien est en AAL1, or Supabase refuse de changer le
   mot de passe d'un compte protégé par la double authentification sans session
   AAL2 (« AAL2 session is required… »). Avant updateUser, on demande donc le
   code à 6 chiffres de l'application d'authentification.
   kkMfaAvantMotDePasse(sb, idBlocCode, idChampCode) → { ok, msg } : le bloc
   (masqué par défaut) est affiché au premier appel, le code est vérifié au suivant. */
window.kkMfaAvantMotDePasse=async function(sb,wrapId,codeId){
  try{
    const{data,error}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if(error)return{ok:false,msg:error.message};
    if(data.currentLevel==='aal2'||data.nextLevel!=='aal2')return{ok:true};
    const wrap=document.getElementById(wrapId),inp=document.getElementById(codeId);
    if(!wrap||!inp)return{ok:true};
    if(wrap.style.display==='none'){
      wrap.style.display='';inp.focus();
      return{ok:false,msg:"Saisissez le code à 6 chiffres de votre application d'authentification, puis validez à nouveau."};
    }
    const code=(inp.value||'').trim();
    if(!/^\d{6}$/.test(code))return{ok:false,msg:'Le code doit contenir 6 chiffres.'};
    const{data:f,error:le}=await sb.auth.mfa.listFactors();
    if(le)return{ok:false,msg:le.message};
    const fac=(f.totp||[])[0];
    if(!fac)return{ok:false,msg:'Aucun facteur de double authentification trouvé sur ce compte.'};
    const{data:ch,error:ce}=await sb.auth.mfa.challenge({factorId:fac.id});
    if(ce)return{ok:false,msg:ce.message};
    const{error:ve}=await sb.auth.mfa.verify({factorId:fac.id,challengeId:ch.id,code});
    if(ve)return{ok:false,msg:'Code invalide ou expiré.'};
    return{ok:true};
  }catch(e){return{ok:false,msg:e.message};}
};
