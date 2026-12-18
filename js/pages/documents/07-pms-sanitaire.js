/* ---------- PLAN DE MAÎTRISE SANITAIRE (PMS) ----------
   Modèle « à remplir » pour une micro-crèche en liaison froide : repas livrés
   par un prestataire (MCM), réchauffés sur place, sans fabrication.
   Une réponse par crèche (cf. TPL_ETABLISSEMENT). Dès que la crèche est choisie,
   l'identité du site est pré-remplie depuis Paramètres › Les établissements
   (fiche `etablissements`) et la fiche `creches` : adresse, gestionnaire, SIRET,
   représentant, téléphone, e-mail, agrément PMI, capacité, horaires.
   Règle de pré-remplissage : un champ vide ou encore égal à la valeur posée
   automatiquement est mis à jour quand on change de crèche ; un champ corrigé à la
   main n'est jamais écrasé (sauf « Recharger les informations de la crèche »).
   Toute la partie rédigée (tableaux et textes) vit dans PMS_ST, enregistrée en un
   seul champ (pms_json) ; « Revenir au modèle » restaure le contenu type.
   Écran et PDF lisent le même état. */

const PMS_PRESTA='Les mamans cuisinières du monde (MCM)';

const PMS_TABLES={
 bp:{titre:'2. Bonnes pratiques d’hygiène',
  cols:[['Thème',20],['Règle',50],['Preuve / fréquence',30]],
  def:[
   ['Hygiène du personnel','Tenue propre, cheveux attachés, ongles courts, sans bijoux ni vernis pendant la manipulation des repas','Contrôle visuel quotidien'],
   ['Lavage des mains','Avant toute manipulation des plats, après les changes, les toilettes, un mouchoir, la manipulation des déchets','Affichage au point d’eau'],
   ['Santé du personnel','Signaler toute diarrhée, vomissement, plaie infectée ou lésion cutanée ; éviction de la manipulation selon l’avis médical','Fiche de signalement'],
   ['Nettoyage et désinfection','Plan par zone : produit, dilution, fréquence, responsable (plan de travail, plats inox, ustensiles, four, frigo, sols)','Fiche 4 – nettoyage et désinfection'],
   ['Nettoyage des jeux et des espaces de vie','Jouets, tapis, mobilier, sols, sanitaires et change : plan par crèche, fréquence et méthode définis ; chaque nettoyage est enregistré (qui, quand, quel produit)','Registre des nettoyages (application Stock › Nettoyages), repris ci-dessous'],
   ['Matériel de remise en température','Four, bain-marie ou maintien au chaud entretenus ; thermomètre-sonde nettoyé entre chaque usage et contrôlé selon la procédure du paragraphe 3','Fiche 5 – vérification de la sonde'],
   ['Lutte contre les nuisibles','Locaux fermés, contrôle visuel régulier, intervention d’un prestataire si besoin','Registre des interventions'],
   ['Déchets','Poubelles à pédale fermées, vidées chaque jour, jamais en contact avec les plats','Contrôle visuel'],
   ['Eau','Eau potable du réseau pour la préparation et le lavage','Carnet sanitaire si requis'],
   ['Entretien du chauffe-biberon','Chaque jour : débrancher, laisser refroidir, vider l’eau, nettoyer l’extérieur avec un chiffon humide et de l’eau savonneuse, repasser un chiffon rincé à l’eau claire, essuyer. Chaque semaine (plus si l’eau est très calcaire) : appareil vide et froid, solution à 50 % d’eau et 50 % de vinaigre blanc (6 à 8 %) jusqu’au niveau maximal, un cycle complet (5 à 10 min), laisser agir 15 à 20 min, vider, rincer avec un cycle à l’eau claire (deux fois si l’odeur persiste), essuyer l’intérieur et laisser sécher à l’air libre','Date et nom de la personne notés dans la fiche d’entretien du matériel ; fiche 4. Source : protocole « désinfection chauffe-biberon » (Documents)'],
   ['Entretien des biberons et tétines','Rincer à l’eau froide, nettoyer à l’eau chaude avec du liquide vaisselle et un goupillon, laver tétine, bague et capuchon, rincer le tout ; laisser égoutter démonté, tête en bas, à l’air libre. Si possible, lave-vaisselle à 65 °C minimum, cycle complet avec séchage, y compris bagues et capuchons, sauf les tétines en caoutchouc (celles en silicone y vont) : celles-ci sont nettoyées à l’écouvillon et sèchent sur un arbre à biberon. En attendant le lave-vaisselle, les biberons peuvent tremper dans l’évier avec du liquide vaisselle. Le goupillon est lavé, rincé et séché dans un endroit propre. La stérilisation n’est pas indispensable','Fiche 4 ; plan de nettoyage des locaux. Source : protocole HACCP Cuisine et biberonnerie (Documents) ; fiche Ministère de la Santé / AFSSA (2006)'],
   ['Préparation des biberons (lait infantile)','Préparés à la demande, jamais à l’avance, par le professionnel qui en a besoin, sur un plan de travail propre et différent de celui de la distribution des plats. Mains lavées, tablier ou blouse, charlotte, ni montre ni bijoux, ongles courts. Eau du robinet froide uniquement, après quelques secondes d’écoulement, sans filtre (robinet nettoyé et détartré chaque semaine au vinaigre blanc) ; les parents peuvent apporter une eau faiblement minéralisée. Pas besoin de chauffer l’eau. Dilution : une mesurette arasée pour 30 ml d’eau. Biberon identifié au nom de l’enfant avec la date et l’heure de préparation, conservé monté et fermé : au réfrigérateur sur une étagère dédiée, ou dans un placard fermé à l’abri de la poussière','Étiquette nominative datée et horodatée. Source : protocole HACCP Cuisine et biberonnerie (Documents)'],
   ['Conservation, réchauffage et service des biberons','Biberon non consommé : au frigo sur une étagère (pas dans la porte) à +4 °C maximum, jusqu’au départ de l’enfant le soir, puis jeté ; à température ambiante (à l’abri du soleil et de toute source de chaleur) : 1 h ; réchauffé : 30 min maximum. Jamais de biberon entamé conservé, même au frigo. Réchauffage au chauffe-biberon ou au bain-marie, jamais au micro-ondes ; le biberon peut aussi être donné à température ambiante. Agiter et toujours contrôler la température avant de le proposer (quelques gouttes sur le poignet ou l’avant-bras)','Fiche 2 (frigo). Source : protocole HACCP Cuisine et biberonnerie (Documents) ; ameli.fr'],
   ['Lait maternel apporté par la famille','Protocole de recueil et d’allaitement signé par la famille. Contenant au nom de l’enfant avec la date et l’heure du tirage, en petite quantité ; apporté chaque jour en poche isotherme, 4 h maximum entre le frigo de la famille et celui de la crèche ; vérifier transport et étiquetage à l’arrivée. Stocké au frigo à 4 °C, dans un endroit propre et dédié, pas dans la porte. Mains lavées, peu de manipulations. Réchauffer au bain-marie ou à l’eau chaude (décongélation préalable sous l’eau tiède), micro-ondes strictement interdit ; agiter, tester sur le poignet ; consommé dans la demi-heure après réchauffage, sinon jeté. Lait décongelé : consommé dans les 24 h, jamais recongelé ; congélation 4 mois maximum. Noter la quantité bue. Préférer le lait frais, garder le congelé pour les urgences','Étiquette nominative ; heure de sortie du congélateur donnée par la famille. Source : protocole lait maternel et protocole HACCP Cuisine et biberonnerie (Documents)'],
   ['Conservation du lait infantile et des bouteilles','Bouteilles d’eau et de lait ouvertes : 24 h au frigo, avec date, heure d’ouverture et nom de l’enfant. Boîte de lait ouverte : 1 mois maximum (ou moins selon la boîte) dans un placard fermé, à l’abri de l’humidité et de la poussière, date d’ouverture notée ; boîtes non utilisées rendues aux parents avant la date limite','Contrôle visuel. Source : protocole HACCP Cuisine et biberonnerie (Documents)'],
   ['Entretien du réfrigérateur et de la cuisine','Réfrigérateurs, four et chauffe-biberon : chaque semaine (débrancher, vider, démonter clayettes et bacs, nettoyer, rincer, désinfecter avec un produit alimentaire, laisser sécher, remettre en route et réinstaller les denrées à +4 °C) ; congélateur : dépoussiérage et dégivrage chaque trimestre. Plan de travail, placards extérieurs, évier, robinet, poignées, poubelle, sol : chaque jour. Placards et lave-vaisselle : chaque mois','Plan de nettoyage des locaux, fiche 4. Source : protocole HACCP Cuisine et biberonnerie (Documents)'],
   ['Allergènes','Information écrite des familles et de l’équipe pour chaque plat ; vigilance sur les enfants avec PAI','Fiche allergènes du prestataire, classée']]},
 hz:{titre:'Analyse des dangers',
  cols:[['Étape',13],['Danger',17],['Mesure de maîtrise',24],['Limite à respecter',22],['Si non conforme',24]],
  def:[
   ['Réception','Rupture de la chaîne du froid, DLC dépassée, emballage abîmé','Mesure de température à la livraison, contrôle DLC et intégrité','T° affichée sur le produit ou, à défaut, +3 °C maximum [à confirmer avec MCM]','Refuser ou isoler le plat, prévenir MCM, noter sur la fiche'],
   ['Stockage','Prolifération microbienne','Frigo dédié, lecture de la T° 2 fois par jour (matin et soir), barquettes mises au frigo dans les 30 min suivant la livraison','Inférieure à +4 °C (+6 °C maximum pour continuer à consommer l’aliment) [à confirmer]','Vérifier le frigo, isoler les plats, appeler la maintenance'],
   ['Transfert inox','Contamination croisée, perte de l’étiquette du plat','Plat et ustensiles propres, mains lavées, étiquette de la barquette conservée','Transfert juste avant la remise en température','Jeter le plat si contamination suspectée'],
   ['Remise en température','Survie des bactéries','Mesure de T° à cœur avec la sonde','63 °C à cœur minimum, mesurés au moment du service [à valider avec votre DDPP]','Poursuivre le chauffage et remesurer, sinon ne pas servir'],
   ['Maintien au chaud','Reprise de la croissance microbienne','Maintien en continu jusqu’au service','63 °C minimum','Si l’écart est constaté tout de suite, réchauffer à 63 °C et remesurer ; sinon ne pas servir [à valider]'],
   ['Biberons','Contamination par un biberon ou une tétine mal lavés ; multiplication rapide des germes dans le lait reconstitué','Lavage et rinçage après chaque usage, préparation à la demande, étiquette nominative datée et horodatée, plan de travail propre','Température ambiante : 1 h maximum ; biberon réchauffé : 30 min maximum ; frigo : +4 °C maximum, jusqu’au départ de l’enfant ; lait maternel réchauffé : 30 min','Jeter le lait et relaver le biberon, rappeler la procédure ; ne jamais garder un biberon entamé ni réchauffer au micro-ondes'],
   ['Service','Contamination par les mains ou le matériel','Mains lavées, ustensiles propres, plats couverts','Service dans la durée définie par le site [à fixer]','Jeter ce qui a été touché ou laissé à découvert'],
   ['Restes','Réutilisation à risque','Élimination en fin de service','Aucun reste resservi','Sans objet']]},
 so:{titre:'Contrôle de la sonde de température',
  cols:[['Contrôle',22],['Comment',46],['Quand',32]],
  def:[
   ['Contrôle visuel','Sonde propre, non abîmée, affichage lisible, pile en état','Avant chaque service'],
   ['Nettoyage','Nettoyer et désinfecter la sonde entre deux plats mesurés','Après chaque mesure'],
   ['Vérification de justesse','Plonger la sonde dans un bain d’eau et de glace pilée : lecture attendue proche de 0 °C ; ou comparaison avec un thermomètre de référence','À l’arrivée du matériel, chaque année, après une chute ou un doute'],
   ['Tolérance','Écart maximum de ±1 °C par rapport à la référence [à confirmer]','À chaque vérification'],
   ['Si l’écart est trop grand','Ne plus utiliser la sonde ; la remplacer ou la faire étalonner ; signaler au responsable PMS les repas mesurés depuis le dernier contrôle conforme','Immédiatement'],
   ['Responsable du contrôle','[nom, fonction]','Chaque année et à chaque remplacement']]},
 tr:{titre:'Documents de traçabilité',
  cols:[['Document',26],['Contenu',34],['Durée de conservation',40]],
  def:[
   ['Étiquette de la barquette (ou photo)','Nom du plat, lot, DLC, fournisseur','Au moins jusqu’à la fin de la consommation du plat, et collée ou photographiée sur le registre du jour'],
   ['Bon de livraison et facture','Date, quantités, mode de conservation','6 mois après la DLC pour les produits frais'],
   ['Registre du jour','Date, site, plat servi, lot, T° de remise en température','6 mois après la DLC du plat'],
   ['Fiches de températures et de nettoyage','Relevés signés : température du réfrigérateur (matin et soir), réception, remise en température, nettoyage','3 ans (règle HACCP), y compris les relevés du réfrigérateur'],
   ['Coordonnées des fournisseurs','Nom, adresse, téléphone, n° d’agrément','Tant que le fournisseur est actif'],
   ['Fiche allergènes du prestataire','Allergènes de chaque plat','Version en vigueur, plus l’historique de 6 mois']]},
 nc:{titre:'6. Non-conformités, TIAC et alertes',
  cols:[['Situation',32],['Action immédiate',36],['Suite à donner',32]],
  def:[
   ['Livraison non conforme (T°, DLC, emballage)','Refuser ou isoler le plat, ne pas le servir','Prévenir MCM, noter sur la fiche 1'],
   ['Réfrigérateur en panne ou T° hors limite','Isoler les plats, vérifier leur état','Faire intervenir la maintenance, noter sur la fiche 2'],
   ['T° à cœur non atteinte','Poursuivre le chauffage et remesurer, sinon ne pas servir','Noter sur la fiche 3, analyser la cause'],
   ['Nettoyage des jeux ou des espaces non réalisé à la fréquence prévue','Le faire dès que possible et l’enregistrer avec l’observation','Informer la référente, rappeler le plan à l’équipe'],
   ['Biberon mal lavé, tétine abîmée, lait laissé plus d’1 h à température ambiante (30 min après réchauffage), ou reste de biberon','Ne pas servir, jeter le lait, relaver ou remplacer le biberon ou la tétine','Rappeler la procédure à l’équipe, noter sur la fiche 4'],
   ['Plat tombé, touché ou laissé à découvert','Ne pas servir','Jeter, noter'],
   ['Sonde hors tolérance, abîmée ou perdue','Ne plus l’utiliser, passer à une sonde de remplacement','Noter sur la fiche 5, faire étalonner ou remplacer la sonde'],
   ['Suspicion de TIAC (plusieurs enfants ou adultes malades après un repas)','Garder les restes éventuels et les étiquettes, noter les repas et les symptômes','Prévenir la direction, MCM, la DDPP du Var et les familles']]},
 ct:{titre:'Contacts utiles',
  cols:[['Contact',40],['Nom et téléphone',60]],
  def:[
   ['DDPP du Var',''],
   ['MCM, prestataire repas',''],
   ['Responsable PMS',''],
   ['Médecin de la structure ou centre antipoison','']]},
 fo:{titre:'7. Formation, vérification et mise à jour',
  cols:[['Action',50],['Qui',25],['Fréquence',25]],
  def:[
   ['Formation à l’hygiène alimentaire pour tout le personnel qui manipule les repas','Responsable PMS','À l’arrivée, puis chaque année'],
   ['Rappel des règles de lavage des mains et de remise en température','Référent·e hygiène','Chaque trimestre'],
   ['Contrôle des fiches 1 à 4','Responsable PMS','Chaque mois'],
   ['Vérification de la sonde (fiche 5) et du réfrigérateur','Référent·e hygiène','Chaque année'],
   ['Révision complète du PMS','Responsable PMS','Chaque année, et à chaque changement de prestataire ou de matériel']]}
};

/* Textes types : une ligne par paragraphe ; « → » = consigne en gras, « - » = puce. */
const PMS_TXT_DEF={
 intro:'Ce plan décrit comment le site maîtrise la sécurité sanitaire de repas livrés en liaison froide puis réchauffés sur place, sans fabrication. Les mentions entre [crochets] sont à compléter ou à valider.',
 flux:['Réception des repas livrés en barquettes plastique, contrôle de la température et des étiquettes',
  'Stockage au réfrigérateur, jusqu’au moment de la remise en température',
  'Transfert de la barquette vers un plat inox propre, avec des ustensiles propres',
  'Remise en température',
  'Maintien au chaud jusqu’au service',
  'Service aux enfants',
  'Élimination des restes : aucun reste n’est resservi ni conservé'].join('\n'),
 danger:'Le risque principal est la prolifération de bactéries si la chaîne du froid ou la remontée en température est mal tenue. Les températures ci-dessous sont des repères d’usage, à confirmer par le fournisseur et par la DDPP.',
 sonde:'La sonde de température valide toutes les mesures du plan (réception, remise en température, maintien au chaud). Sans contrôle de sa justesse, ces mesures n’ont pas de valeur. Les tolérances sont des repères à confirmer avec votre DDPP.',
 trace:'La traçabilité permet de retrouver l’origine d’un plat et les enfants concernés en cas d’alerte produit ou de toxi-infection alimentaire collective (TIAC). Aucun texte ne fixe une durée unique : les durées retenues suivent les guides professionnels et prennent la plus protectrice.\n→ Au moment du transfert vers le plat inox, l’étiquette de la barquette est collée dans le registre du jour ou photographiée avant d’être jetée : le plat inox n’est plus relié à son lot.',
 retrait:['Retrait ou rappel produit :',
  '- Retrouver le lot dans le registre et identifier les repas servis',
  '- Isoler et ne plus servir les restes éventuels du lot concerné',
  '- Prévenir MCM, puis la DDPP si le produit a été consommé',
  '- Informer les familles concernées, noter les actions menées',
  '* Repas témoins : leur obligation dépend du type d’établissement et n’est pas traitée ici. À valider auprès de la DDPP du Var et du contrat avec le prestataire.'].join('\n')
};
const PMS_TXT_LABELS={intro:'Introduction',flux:'Étapes du flux (une par ligne)',danger:'Principe de l’analyse',sonde:'Principe du contrôle de la sonde',trace:'Principe de la traçabilité',retrait:'Retrait ou rappel de produit'};

/* Fiches vierges à imprimer, en annexe du PDF */
const PMS_FICHES=[
 ['Fiche 1 – Réception et traçabilité',['Date','Plat','Lot','DLC','T° réception','Conforme','Visa'],[22,40,24,24,26,22,24]],
 ['Fiche 2 – Température du réfrigérateur',['Date','T° matin','T° soir','Conforme','Action corrective','Visa'],[22,24,24,24,64,24]],
 ['Fiche 3 – Contrôle de la remise en températures',['Jour','Nature des plats','T° mise en chauffe','Heure mise en chauffe','T° de service (fin de chauffe)','Heure de fin de chauffe','T° après mixage (facultatif)','Observations','Visa'],[20,32,20,17,20,17,19,22,15],['Lundi','Mardi','Mercredi','Jeudi','Vendredi']],
 ['Fiche 4 – Nettoyage et désinfection',['Date','Zone ou matériel','Produit utilisé','Fait par (nom)','Fait','Visa'],[22,46,40,34,20,20]],
 ['Fiche 5 – Vérification de la sonde de température',['Date','Sonde (repère)','Lecture eau glacée (°C)','Écart (°C)','Conforme','Action','Visa'],[22,30,30,22,22,34,22]]
];

const PMS_FIELDS=['creche','pms_date','pms_version','pms_adresse','pms_gest','pms_siret','pms_rep','pms_tel','pms_mail','pms_pmi',
                  'pms_cap','pms_horaires','pms_repas_jour','pms_ddpp_date','pms_resp','pms_hyg','pms_presta','pms_json'];
/* champs pré-remplis depuis la crèche (id → libellé) */
const PMS_AUTO=['pms_adresse','pms_gest','pms_siret','pms_rep','pms_tel','pms_mail','pms_pmi','pms_cap','pms_horaires'];

/* ---------- état modifiable ---------- */
let PMS_ST=null;
function pmsDefaut(){
  const t={};Object.keys(PMS_TABLES).forEach(k=>{t[k]=PMS_TABLES[k].def.map(r=>r.slice());});
  return {t:t,txt:Object.assign({},PMS_TXT_DEF)};
}
function pmsCharger(json){
  const d=pmsDefaut();let s=null;
  try{s=json?JSON.parse(json):null;}catch(e){s=null;}
  if(s&&typeof s==='object'){
    if(s.t&&typeof s.t==='object')Object.keys(PMS_TABLES).forEach(k=>{if(Array.isArray(s.t[k]))d.t[k]=s.t[k];});
    if(s.txt&&typeof s.txt==='object')Object.keys(PMS_TXT_DEF).forEach(c=>{if(typeof s.txt[c]==='string')d.txt[c]=s.txt[c];});
  }
  return d;
}
/* Vide tant que rien n'a été touché : un formulaire intact reste « sans contenu ». */
function pmsSync(){
  const e=document.getElementById('ff_pms_json');if(!e||!PMS_ST)return;
  const j=JSON.stringify(PMS_ST);
  e.value=(j===JSON.stringify(pmsDefaut()))?'':j;
}

/* ---------- tableaux modifiables ---------- */
function pmsTblHtml(k){
  const T=PMS_TABLES[k],rows=PMS_ST.t[k];
  return `<div class="ftw"><table class="ft"><tr>${T.cols.map(c=>`<th style="width:${c[1]}%">${esc(c[0])}</th>`).join('')}<th style="width:40px"></th></tr>`
   +rows.map((r,i)=>`<tr>${T.cols.map((c,j)=>`<td><textarea rows="2" oninput="pmsSetCell('${k}',${i},${j},this.value)">${esc(r[j]||'')}</textarea></td>`).join('')}`
     +`<td class="x"><button type="button" class="pms-b" title="Supprimer la ligne" onclick="pmsDelRow('${k}',${i})"><i class="ti ti-x"></i></button></td></tr>`).join('')
   +`</table></div>
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px">
    <button type="button" class="btn btn-s" onclick="pmsAddRow('${k}')"><i class="ti ti-plus"></i> Ajouter une ligne</button>
    <button type="button" class="btn btn-g" onclick="pmsResetTbl('${k}')"><i class="ti ti-restore"></i> Revenir au modèle</button>
   </div>`;
}
function pmsRenderTbl(k){const e=document.getElementById('pms-t-'+k);if(e)e.innerHTML=pmsTblHtml(k);pmsSync();}
function pmsSetCell(k,i,j,v){PMS_ST.t[k][i][j]=v;pmsSync();}
function pmsAddRow(k){PMS_ST.t[k].push(PMS_TABLES[k].cols.map(()=>''));pmsRenderTbl(k);}
function pmsDelRow(k,i){PMS_ST.t[k].splice(i,1);pmsRenderTbl(k);}
function pmsResetTbl(k){
  if(!confirm('Revenir au tableau type ? Les lignes saisies dans ce tableau seront perdues.'))return;
  PMS_ST.t[k]=PMS_TABLES[k].def.map(r=>r.slice());pmsRenderTbl(k);
}
function pmsTblBloc(k){return `<h3>${esc(PMS_TABLES[k].titre)}</h3><div id="pms-t-${k}">${pmsTblHtml(k)}</div>`;}

/* ---------- textes ---------- */
function pmsSetTxt(c,v){PMS_ST.txt[c]=v;pmsSync();}
function pmsResetTxt(c){
  const e=document.getElementById('pms-x-'+c);
  PMS_ST.txt[c]=PMS_TXT_DEF[c];if(e)e.value=PMS_TXT_DEF[c];pmsSync();
}
function pmsTxtHtml(c,rows){
  return `<label style="font-size:12px;color:var(--muted)">${esc(PMS_TXT_LABELS[c])}</label>
   <textarea id="pms-x-${c}" rows="${rows}" oninput="pmsSetTxt('${c}',this.value)">${esc(PMS_ST.txt[c])}</textarea>
   <button type="button" class="btn btn-g" style="margin:6px 0 14px" onclick="pmsResetTxt('${c}')"><i class="ti ti-restore"></i> Revenir au texte type</button>`;
}

/* ---------- pré-remplissage depuis la crèche choisie ---------- */
const PMS_CAP={};  /* id crèche → {capacity, capacity_surnombre} (lus à la demande) */
async function pmsChargerCap(id){
  if(PMS_CAP[id])return PMS_CAP[id];
  let r=await sb.from('creches').select('capacity,capacity_surnombre').eq('id',id).maybeSingle();
  /* script creches_capacite_surnombre.sql pas encore passé : on se contente de la capacité agréée */
  if(r.error)r=await sb.from('creches').select('capacity').eq('id',id).maybeSingle();
  return PMS_CAP[id]=(r&&r.data)||{};
}
/* Registre des nettoyages (application Stock › Nettoyages), lu à la demande */
const PMS_NETT={};  /* nom court de la crèche → {plan, journal, erreur} */
const PMS_NETT_FREQ={apres_usage:'Après chaque usage',plusieurs_jour:'Plusieurs fois par jour',quotidien:'Chaque jour',hebdomadaire:'Chaque semaine',mensuel:'Chaque mois'};
/* jour prévu (colonne nettoyage_plan.jour : 'lundi' ou '1:lundi', 5 = dernier) ajouté à la fréquence */
const PMS_JOURS={lundi:'lundi',mardi:'mardi',mercredi:'mercredi',jeudi:'jeudi',vendredi:'vendredi'};
function pmsJourLib(l){
  const j=String(l.jour||'');if(!j)return '';
  const m=j.split(':'),nom=PMS_JOURS[m[m.length-1]];if(!nom)return '';
  if(l.frequence==='hebdomadaire'&&m.length===1)return 'le '+nom;
  if(l.frequence==='mensuel'&&m.length===2){const n=+m[0];return 'le '+(n===5?'dernier':n===1?'1er':n+'e')+' '+nom;}
  return '';
}
/* pro prévue : horaire du planning des pros (colonne nettoyage_plan.horaire, 'HH:MM-HH:MM' ou 'HH:MM') */
function pmsHeureLib(l){const m=/^(\d{1,2}):(\d{2})(?:-(\d{1,2}):(\d{2}))?/.exec(String(l.horaire||''));if(!m)return '';const f=(h,mi)=>(+h)+'h'+(mi==='00'?'':mi);return f(m[1],m[2])+(m[3]?'-'+f(m[3],m[4]):'');}
const pmsFreqJour=l=>{const f=l.frequence==='plusieurs_jour'&&l.fois_par_jour?l.fois_par_jour+' fois par jour':(PMS_NETT_FREQ[l.frequence]||l.frequence),j=[pmsJourLib(l),pmsHeureLib(l)?'pro du '+pmsHeureLib(l):''].filter(Boolean).join(', ');return j?f+' ('+j+')':f;};
const PMS_NETT_TYPE={jeux:'Jeux et jouets',espace:'Espaces et mobilier'};
function pmsNettCle(cr){return cr?shortCrecheName(cr.name):'';}
/* Nomenclature commune des produits d'entretien (Stock › Produits d'entretien) : null = indisponible */
let PMS_PRODUITS=null;
const PMS_PDT_CAT={detergent:'Détergent',detergent_desinfectant:'Détergent-désinfectant',desinfectant_alimentaire:'Désinfectant alimentaire',vaisselle:'Vaisselle et biberonnerie',lessive:'Linge et lessive',sols:'Sols',vitres:'Vitres et surfaces',sanitaires:'Sanitaires et détartrage',mains:'Hygiène des mains',autre:'Autre'};
async function pmsChargerProduits(){
  try{
    const r=await sb.from('produits_entretien').select('id,code,nom,categorie,usage,dilution,rincage,contact_alimentaire,precautions').eq('actif',true).order('categorie').order('ordre').order('nom');
    PMS_PRODUITS=r.error?null:(r.data||[]);
  }catch(e){PMS_PRODUITS=null;}
  return PMS_PRODUITS;
}
const pmsProduitNom=id=>{const p=id&&PMS_PRODUITS&&PMS_PRODUITS.find(x=>x.id===id);return p?p.nom:'';};
async function pmsChargerNett(cr){
  const cle=pmsNettCle(cr);if(!cle)return null;
  const depuis=new Date(Date.now()-62*864e5).toISOString().slice(0,10);
  await pmsChargerProduits();
  const planReq=cols=>sb.from('nettoyage_plan').select(cols).eq('creche',cle).eq('actif',true).order('type').order('ordre');
  try{
    const base='id,type,libelle,frequence,methode,ordre';
    const [p00,j,pc,im]=await Promise.all([
      planReq(base+(PMS_PRODUITS?',produit_id':'')+',piece_id,jour,horaire,fois_par_jour'),
      sb.from('nettoyage_journal').select('plan_id,type,libelle,fait_le,fait_par,produit,observation,created_at').eq('creche',cle).gte('fait_le',depuis).order('fait_le',{ascending:false}).order('created_at',{ascending:false}).limit(1000),
      sb.from('nettoyage_pieces').select('id,nom,icone,ordre,zone').eq('creche',cle).eq('actif',true).order('ordre').order('nom'),
      sb.from('nettoyage_plans_images').select('image_path').eq('creche',cle).limit(1)
    ]);
    /* colonne jour (sql/nettoyage_jour.sql) absente : on relit sans */
    let p0=p00;
    /* fois_par_jour (sql/nettoyage_plusieurs_fois_jour.sql) absent : on relit sans */
    if(p0.error)p0=await planReq(base+(PMS_PRODUITS?',produit_id':'')+',piece_id,jour,horaire');
    if(p0.error)p0=await planReq(base+(PMS_PRODUITS?',produit_id':'')+',piece_id,jour');
    if(p0.error)p0=await planReq(base+(PMS_PRODUITS?',produit_id':'')+',piece_id');
    let p=p0;
    /* colonnes produit_id / piece_id pas encore ajoutées (sql/produits_entretien.sql, sql/nettoyage_pieces.sql) : on relit sans */
    if(p.error)p=await planReq(base+(PMS_PRODUITS?',produit_id':''));
    if(p.error&&PMS_PRODUITS)p=await planReq(base);
    if(p.error||j.error)PMS_NETT[cle]={plan:[],journal:[],pieces:[],erreur:(p.error||j.error).message||'erreur'};
    else{
      PMS_NETT[cle]={plan:p.data||[],journal:j.data||[],pieces:(pc.error?[]:(pc.data||[])),erreur:''};
      try{const nl=await nlCharger(nlLecteurSb(sb),cle);PMS_NETT[cle].nl=nl.ok?nl:null;}catch(e){PMS_NETT[cle].nl=null;}
      PMS_NETT[cle].planImg=await pmsPlanColore(PMS_NETT[cle],(!im.error&&im.data&&im.data[0])?im.data[0].image_path:'');
    }
  }catch(e){PMS_NETT[cle]={plan:[],journal:[],pieces:[],erreur:String(e&&e.message||e)};}
  return PMS_NETT[cle];
}
/* Plan de la crèche coloré selon le registre des 30 derniers jours : vert = chaque ligne de la pièce notée au moins une fois, orange = au moins une ligne sans nettoyage noté. null si pas de plan ou de zone. */
async function pmsPlanColore(d,chemin){
  try{
    const zones=(d.pieces||[]).filter(p=>p.zone&&p.zone.p&&p.zone.p.length>=3);
    if(!chemin||!zones.length)return null;
    const sg=await sb.storage.from('nettoyage-plans').createSignedUrl(chemin,300);
    if(sg.error||!sg.data)return null;
    const blob=await (await fetch(sg.data.signedUrl)).blob();
    const url=URL.createObjectURL(blob);
    const img=await new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ko(new Error('plan illisible'));i.src=url;});
    const e=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));
    const cv=document.createElement('canvas');cv.width=Math.round(img.naturalWidth*e);cv.height=Math.round(img.naturalHeight*e);
    const g=cv.getContext('2d');g.drawImage(img,0,0,cv.width,cv.height);URL.revokeObjectURL(url);
    const syn=pmsNettSynthese(d,true);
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
    return {url:cv.toDataURL('image/jpeg',0.85),w:cv.width,h:cv.height};
  }catch(e){return null;}
}
function pmsNettJoursAvant(n){return new Date(Date.now()-n*864e5).toISOString().slice(0,10);}
/* une ligne de synthèse par ligne du plan : fréquence, nombre sur 30 jours, dernier passage */
function pmsNettSynthese(d,parPlan){
  const lim=pmsNettJoursAvant(30);
  /* classé par type (jeux, puis espaces) puis par fréquence, de la plus fréquente à la moins fréquente ; ordre du plan conservé à égalité */
  const ordF=Object.keys(PMS_NETT_FREQ),rang=(a,t)=>{const i=t.indexOf(a);return i<0?t.length:i;};
  const pcs=d.pieces||[],rp=l=>{const i=pcs.findIndex(x=>x.id===l.piece_id);return i<0?pcs.length:i;};
  const plan=d.plan.map((l,i)=>({l,i})).sort((a,b)=>(pcs.length?rp(a.l)-rp(b.l):rang(a.l.type,['jeux','espace'])-rang(b.l.type,['jeux','espace']))||rang(a.l.frequence,ordF)-rang(b.l.frequence,ordF)||a.i-b.i).map(x=>x.l);
  return plan.map(l=>{
    const pc=pcs.find(x=>x.id===l.piece_id);
    const fait=d.journal.filter(x=>x.plan_id===l.id);
    const rec=fait.filter(x=>x.fait_le>=lim);
    const der=fait[0];
    return {type:l.type,piece:pc?pc.nom:'Non classé',pieceId:l.piece_id||null,libelle:l.libelle,freq:pmsFreqJour(l),methode:l.methode||'',
      n:rec.length,der:der?new Date(der.fait_le+'T12:00:00').toLocaleDateString('fr-FR'):'aucun',par:der?(der.fait_par||'non renseigné'):'—',
      prod:pmsNettProduits(rec).map(p=>p.nom).join(', ')||(pmsProduitNom(l.produit_id)?'Prévu : '+pmsProduitNom(l.produit_id):'—')};
  });
}
/* produits réellement saisis dans le registre (30 jours), regroupés sans tenir compte de la casse */
function pmsNettProduits(lignes){
  const m={};
  (lignes||[]).forEach(x=>{
    const nom=String(x.produit||'').trim();if(!nom)return;
    const k=nom.toLowerCase();
    if(!m[k])m[k]={nom:nom,n:0,der:x.fait_le};
    m[k].n++;if(x.fait_le>m[k].der)m[k].der=x.fait_le;
  });
  return Object.keys(m).map(k=>m[k]).sort((a,b)=>b.n-a.n||a.nom.localeCompare(b.nom,'fr'));
}
function pmsNettListeProduits(d){
  const lim=pmsNettJoursAvant(30);
  return pmsNettProduits(d.journal.filter(x=>x.fait_le>=lim)).map(p=>({nom:p.nom,n:p.n,der:new Date(p.der+'T12:00:00').toLocaleDateString('fr-FR')}));
}
/* Nomenclature commune : une ligne par produit (identique dans toutes les crèches) */
function pmsNomenclatureHtml(){
  const esc=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const titre='<p style="margin:10px 0 4px"><b>Produits d’entretien du réseau (nomenclature commune)</b></p>';
  if(PMS_PRODUITS===null)return titre+'<p class="hint">Nomenclature indisponible (script <b>sql/produits_entretien.sql</b> à exécuter dans Supabase).</p>';
  if(!PMS_PRODUITS.length)return titre+'<p class="hint">Aucun produit dans la nomenclature. <a href="stock.html" target="_blank">Ouvrir Stock › Produits d’entretien</a></p>';
  return titre+'<table class="ft"><tr><th>Code</th><th>Produit</th><th>Catégorie</th><th>Usage</th><th>Dilution</th><th>Rinçage</th><th>Précautions</th></tr>'
    +PMS_PRODUITS.map(p=>'<tr><td>'+esc(p.code)+'</td><td>'+esc(p.nom)+(p.contact_alimentaire?' (contact alimentaire)':'')+'</td><td>'+esc(PMS_PDT_CAT[p.categorie]||p.categorie)+'</td><td>'+esc(p.usage||'')+'</td><td>'+esc(p.dilution||'')+'</td><td>'+(p.rincage?'oui':'non')+'</td><td>'+esc(p.precautions||'')+'</td></tr>').join('')+'</table>';
}
/* Matériel des propositions ludiques : règles d'usage, périodes d'épidémie et bilan (js/nettoyage-ludique.js, sql/nettoyage_propositions_ludiques.sql) ; null si la fonction n'est pas activée */
function pmsLudiqueDonnees(d){
  const D=d&&d.nl;if(!D||!D.ok)return null;
  const rc=c=>{const r=nlRegleCat(D,c)||{},df=NL_DEFAUT[c]||NL_DEFAUT_AUTRE;return[c,String(r.usages!=null?r.usages:df.u),(r.jours_max!=null?r.jours_max:df.j)+' j',(r.usages_epidemie!=null?r.usages_epidemie:df.ue)+' usage(s) · '+(r.jours_max_epidemie!=null?r.jours_max_epidemie:df.je)+' j'];};
  const regles=NL_CATS.map(rc);
  const derog=(D.regles||[]).filter(r=>r.proposition_id).map(r=>{const p=nlProp(D,r.proposition_id);return[p?p.nom:'Proposition supprimée',r.bouche?'Porté à la bouche : après chaque usage':[r.usages!=null?r.usages+' usage(s)':'',r.jours_max!=null?r.jours_max+' j':'',r.usages_epidemie!=null?'épidémie '+r.usages_epidemie+' usage(s)':'',r.jours_max_epidemie!=null?r.jours_max_epidemie+' j':''].filter(Boolean).join(' · ')||'Règle de la catégorie'];});
  const epid=nlEpidemiesPeriode(D,nlJour(new Date(Date.now()-365*864e5))).map(e=>[e.motif,nlDateFr(e.debut),e.fin?nlDateFr(e.fin):'en cours',e.nb==null?'—':String(e.nb),[e.mesure_usages?'matériel':'',e.mesure_plan?'plan renforcé':'',e.mesure_peluches?'tissus retirés':''].filter(Boolean).join(', ')||'—']);
  return{regles,derog,epid,bilan:nlBilan(D,30),enCours:nlEpidemie(D)};
}
function pmsLudiqueHtml(d){
  const x=pmsLudiqueDonnees(d);if(!x)return '';
  const esc=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const tab=(h,l)=>'<table class="ft"><tr>'+h.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr>'+l.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</table>';
  return '<p style="margin:14px 0 4px"><b>Matériel des propositions ludiques : nettoyage selon l’usage</b></p>'
    +'<p class="hint">Chaque proposition placée au planning des propositions ludiques compte pour un usage ; son matériel est nettoyé quand le nombre d’usages atteint le seuil de sa catégorie, ou au plus tard au délai maximum. En période d’épidémie, les seuils « épidémie » s’appliquent et les lignes à fréquence fixe du plan (jeux et espaces) sont renforcées d’un cran.</p>'
    +(x.enCours?'<p style="color:#b91c1c"><b>🦠 Épidémie en cours : '+esc(x.enCours.motif)+'</b> depuis le '+esc(nlDateFr(x.enCours.debut))+'</p>':'')
    +tab(['Catégorie','Usages avant nettoyage','Délai max','En épidémie'],x.regles)
    +(x.derog.length?'<p style="margin:8px 0 4px"><b>Règles propres à une proposition</b></p>'+tab(['Proposition','Règle'],x.derog):'')
    +'<p style="margin:8px 0 4px"><b>Périodes d’épidémie (12 derniers mois)</b></p>'
    +(x.epid.length?tab(['Motif','Début','Fin','Nettoyages notés','Mesures'],x.epid):'<p class="hint">Aucune période d’épidémie déclarée.</p>')
    +'<p class="hint">Bilan des 30 derniers jours : '+x.bilan.usages+' utilisation'+(x.bilan.usages>1?'s':'')+' de propositions · '+x.bilan.nettoyages+' nettoyage'+(x.bilan.nettoyages>1?'s':'')+' du matériel noté'+(x.bilan.nettoyages>1?'s':'')+' · '+x.bilan.enCours+' matériel'+(x.bilan.enCours>1?'s':'')+' à nettoyer à ce jour.</p>';
}
function pmsNettHtml(){
  const cr=pmsCrecheChoisie(),cle=pmsNettCle(cr);
  if(!cr)return '<p class="hint">Choisissez une crèche pour afficher son registre des nettoyages.</p>';
  const d=PMS_NETT[cle];
  if(!d)return '<p class="hint">Lecture du registre des nettoyages…</p>';
  const esc=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const lien=' <a href="stock.html" target="_blank">Ouvrir Stock › Nettoyages</a>';
  if(d.erreur)return '<p class="hint">Registre des nettoyages indisponible ('+esc(d.erreur)+').'+lien+'</p>';
  if(!d.plan.length)return '<p class="hint">Aucun plan de nettoyage défini pour cette crèche.'+lien+'</p>'+pmsNomenclatureHtml()+pmsLudiqueHtml(d);
  const aP=(d.pieces||[]).length>0;
  const lignes=pmsNettSynthese(d).map(l=>'<tr><td>'+esc(aP?l.piece:(PMS_NETT_TYPE[l.type]||l.type))+'</td><td>'+esc(l.libelle)+'</td><td>'+esc(l.freq)+'</td><td>'+l.n+'</td><td>'+esc(l.der)+'</td><td>'+esc(l.par)+'</td><td>'+esc(l.prod)+'</td></tr>').join('');
  const prods=pmsNettListeProduits(d);
  const listeProd='<p style="margin:10px 0 4px"><b>Produits utilisés (30 derniers jours)</b></p>'+(prods.length
    ?'<table class="ft"><tr><th>Produit</th><th>Utilisations</th><th>Dernier usage</th></tr>'+prods.map(p=>'<tr><td>'+esc(p.nom)+'</td><td>'+p.n+'</td><td>'+esc(p.der)+'</td></tr>').join('')+'</table>'
    :'<p class="hint">Aucun produit renseigné dans le registre sur la période.</p>');
  const planImg=d.planImg?'<p style="margin:6px 0 4px"><b>Plan de la crèche : avancement des nettoyages (30 derniers jours)</b></p><img src="'+d.planImg.url+'" alt="Plan de la crèche" style="max-width:560px;width:100%;border:1px solid #ddd;border-radius:6px"><p class="hint">Vert : chaque ligne de la pièce a été notée au moins une fois ; orange : au moins une ligne sans nettoyage noté ; gris : aucune ligne.</p>':'';
  return planImg+'<table class="ft"><tr><th>'+(aP?'Pièce':'Type')+'</th><th>Jeux / espace</th><th>Fréquence</th><th>Fait (30 j)</th><th>Dernier nettoyage</th><th>Fait par</th><th>Produits utilisés</th></tr>'+lignes+'</table>'+pmsNomenclatureHtml()+listeProd+pmsLudiqueHtml(d)+'<p class="hint">Lecture en direct du registre ; les produits viennent de ce qui est saisi à chaque nettoyage. Le PDF reprend cette synthèse et le détail des 14 derniers jours.'+lien+'</p>';
}
async function pmsMajNett(){
  const cr=pmsCrecheChoisie();
  const el=document.getElementById('pms-nett');
  if(!cr){if(el)el.innerHTML=pmsNettHtml();const rm0=document.getElementById('pms-remise');if(rm0)rm0.innerHTML=pmsRemiseHtml();return;}
  if(el)el.innerHTML='<p class="hint">Lecture du registre des nettoyages…</p>';
  const rm=document.getElementById('pms-remise');if(rm)rm.innerHTML='<p class="hint">Lecture du registre de remise en température…</p>';
  await Promise.all([pmsChargerNett(cr),pmsChargerRemise(cr)]);
  const c2=pmsCrecheChoisie();
  if(c2&&String(c2.id)===String(cr.id)){const e2=document.getElementById('pms-nett');if(e2)e2.innerHTML=pmsNettHtml();const r2=document.getElementById('pms-remise');if(r2)r2.innerHTML=pmsRemiseHtml();}
}
/* Registre de remise en température (Accès terrain › Remise en température), lu à la demande */
const PMS_REMISE={};  /* nom court de la crèche → {journal, erreur} */
async function pmsChargerRemise(cr){
  const cle=pmsNettCle(cr);if(!cle)return null;
  const depuis=pmsNettJoursAvant(62);
  try{
    const r=await sb.from('remise_temperature_journal').select('fait_le,plat,temp_chauffe,heure_chauffe,temp_fin,heure_fin,temp_mixage,conforme,observation,fait_par,created_at')
      .eq('creche',cle).gte('fait_le',depuis).order('fait_le',{ascending:false}).order('created_at',{ascending:false}).limit(1000);
    PMS_REMISE[cle]=r.error?{journal:[],erreur:r.error.message||'erreur'}:{journal:r.data||[],erreur:''};
  }catch(e){PMS_REMISE[cle]={journal:[],erreur:String(e&&e.message||e)};}
  /* températures du réfrigérateur (Accès terrain, même tuile) */
  try{
    const f=await sb.from('frigo_temperature_journal').select('fait_le,moment,temperature,heure,conforme,observation,fait_par,created_at')
      .eq('creche',cle).gte('fait_le',depuis).order('fait_le',{ascending:false}).order('created_at',{ascending:false}).limit(1000);
    PMS_REMISE[cle].frigo=f.error?[]:(f.data||[]);PMS_REMISE[cle].frigoErreur=f.error?(f.error.message||'erreur'):'';
  }catch(e){PMS_REMISE[cle].frigo=[];PMS_REMISE[cle].frigoErreur=String(e&&e.message||e);}
  return PMS_REMISE[cle];
}
const pmsTemp=t=>t==null?'':String(t).replace('.',',')+' °C';
const pmsHeureCourte=h=>String(h||'').slice(0,5);
/* une ligne par plat : chauffe, fin de réchauffe, mixage, conformité, observation, visa */
function pmsRemiseLignes(d,jours){
  const lim=pmsNettJoursAvant(jours);
  return d.journal.filter(x=>x.fait_le>=lim).map(x=>[
    new Date(x.fait_le+'T12:00:00').toLocaleDateString('fr-FR'),x.plat||'',
    [pmsTemp(x.temp_chauffe),pmsHeureCourte(x.heure_chauffe)].filter(Boolean).join(' · '),
    [pmsTemp(x.temp_fin),pmsHeureCourte(x.heure_fin)].filter(Boolean).join(' · '),
    pmsTemp(x.temp_mixage),x.temp_fin==null?'—':x.conforme===false?'Non':'Oui',x.temp_fin==null?'Fin non saisie. '+(x.observation||''):(x.observation||''),x.fait_par||'non renseigné']);
}
/* une ligne par jour : relevé du matin, avant le four, fin de journée (dernier relevé de chaque moment), conformité, observations, visa */
function pmsFrigoLignes(d,jours){
  const lim=jours==null?'':pmsNettJoursAvant(jours),liste=(d.frigo||[]).filter(x=>x.fait_le>=lim),res=[];
  [...new Set(liste.map(x=>x.fait_le))].forEach(j=>{
    const par=m=>liste.find(x=>x.fait_le===j&&x.moment===m);
    const ms=['matin','avant_four','soir'].map(par),vus=ms.filter(Boolean);
    const cel=r=>r?pmsTemp(r.temperature)+(r.heure?' · '+pmsHeureCourte(r.heure):''):'—';
    res.push([new Date(j+'T12:00:00').toLocaleDateString('fr-FR'),cel(ms[0]),cel(ms[1]),cel(ms[2]),
      vus.some(x=>x.conforme===false)?'Non':'Oui',vus.map(x=>x.observation).filter(Boolean).join(' / '),[...new Set(vus.map(x=>x.fait_par).filter(Boolean))].join(', ')||'non renseigné']);
  });
  return res;
}
function pmsFrigoHtml(d){
  const e=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  if(d.frigoErreur)return '<p class="hint">Registre des températures du réfrigérateur indisponible ('+e(d.frigoErreur)+').</p>';
  const l=pmsFrigoLignes(d,14),nc=l.filter(r=>r[4]==='Non').length;
  if(!l.length)return '<p class="hint">Aucun relevé de température du réfrigérateur sur les 14 derniers jours (saisie dans Accès terrain › Remise en température).</p>';
  return '<table class="ft"><tr><th>Date</th><th>Matin</th><th>Avant le four</th><th>Fin de journée</th><th>Conforme</th><th>Observation</th><th>Visa</th></tr>'
    +l.map(r=>'<tr>'+r.map(c=>'<td>'+e(c)+'</td>').join('')+'</tr>').join('')+'</table>'
    +'<p class="hint">'+l.length+' jour'+(l.length>1?'s':'')+' relevé'+(l.length>1?'s':'')+' sur 14 jours, dont '+nc+' non conforme'+(nc>1?'s':'')+' (critère : 4 °C maximum).</p>';
}
function pmsRemiseHtml(){
  const cr=pmsCrecheChoisie(),cle=pmsNettCle(cr);
  if(!cr)return '<p class="hint">Choisissez une crèche pour afficher son registre de remise en température.</p>';
  const d=PMS_REMISE[cle];
  if(!d)return '<p class="hint">Lecture du registre de remise en température…</p>';
  const e=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  if(d.erreur)return '<p class="hint">Registre de remise en température indisponible ('+e(d.erreur)+').</p>';
  const l=pmsRemiseLignes(d,14),nc=l.filter(r=>r[5]==='Non').length;
  if(!l.length)return '<p class="hint">Aucun relevé de remise en température sur les 14 derniers jours (saisie dans Accès terrain › Remise en température).</p>';
  return '<table class="ft"><tr><th>Date</th><th>Plat</th><th>Mise en chauffe</th><th>Service (fin de chauffe)</th><th>Après mixage (facultatif)</th><th>Conforme</th><th>Observation</th><th>Visa</th></tr>'
    +l.map(r=>'<tr>'+r.map(c=>'<td>'+e(c)+'</td>').join('')+'</tr>').join('')+'</table>'
    +'<p class="hint">'+l.length+' plat'+(l.length>1?'s':'')+' relevé'+(l.length>1?'s':'')+' sur 14 jours, dont '+nc+' non conforme'+(nc>1?'s':'')+'. Lecture en direct du registre tenu dans Accès terrain ; le PDF reprend ce tableau.</p>'
    +'<h4 style="margin:14px 0 4px">Température du réfrigérateur : 14 derniers jours</h4>'+pmsFrigoHtml(d);
}
/* ===== Archive mensuelle du registre de remise en température (direction) =====
   La règle HACCP demande de conserver ces relevés 3 ans : la table n'est jamais purgée, et la direction en sort
   un PDF (à classer) et un CSV (tableur) par mois, pour la crèche choisie ou pour toutes. */
function pmsMoisDefaut(){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');}
function pmsMoisBornes(m){
  const a=new Date(+m.slice(0,4),+m.slice(5,7)-1,1),b=new Date(a.getFullYear(),a.getMonth()+1,1);
  const f=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-01';
  return{de:f(a),a:f(b),label:a.toLocaleDateString('fr-FR',{month:'long',year:'numeric'})};
}
async function pmsMoisDonnees(cle,m){
  const b=pmsMoisBornes(m),rows=[];
  for(let off=0;;off+=1000){   /* pagination : un mois dépasse rarement 1000 lignes, mais on ne tronque jamais */
    const r=await sb.from('remise_temperature_journal').select('fait_le,plat,temp_chauffe,heure_chauffe,temp_fin,heure_fin,temp_mixage,conforme,observation,fait_par,created_at')
      .eq('creche',cle).gte('fait_le',b.de).lt('fait_le',b.a).order('fait_le').order('created_at').range(off,off+999);
    if(r.error)throw r.error;
    rows.push(...(r.data||[]));
    if((r.data||[]).length<1000)break;
  }
  return rows;
}
/* relevés du réfrigérateur du mois (plus récent d'abord, comme le registre du PMS) */
async function pmsMoisFrigo(cle,m){
  const b=pmsMoisBornes(m),rows=[];
  for(let off=0;;off+=1000){
    const r=await sb.from('frigo_temperature_journal').select('fait_le,moment,temperature,heure,conforme,observation,fait_par,created_at')
      .eq('creche',cle).gte('fait_le',b.de).lt('fait_le',b.a).order('fait_le',{ascending:false}).order('created_at',{ascending:false}).range(off,off+999);
    if(r.error)throw r.error;
    rows.push(...(r.data||[]));
    if((r.data||[]).length<1000)break;
  }
  return rows;
}
function pmsMoisLigne(x){
  return [new Date(x.fait_le+'T12:00:00').toLocaleDateString('fr-FR'),x.plat||'',
    [pmsTemp(x.temp_chauffe),pmsHeureCourte(x.heure_chauffe)].filter(Boolean).join(' · '),
    [pmsTemp(x.temp_fin),pmsHeureCourte(x.heure_fin)].filter(Boolean).join(' · '),
    pmsTemp(x.temp_mixage),x.temp_fin==null?'—':x.conforme===false?'Non':'Oui',
    (x.temp_fin==null?'Température au service non saisie. ':'')+(x.observation||''),x.fait_par||'non renseigné'];
}
async function pmsExporterMois(format,toutes){
  if(!IS_DIRECTION){toast('Export réservé à la direction.',true);return;}
  const m=(document.getElementById('pmsMois')||{}).value||'';
  if(!/^\d{4}-\d{2}$/.test(m)){toast('Choisissez un mois.',true);return;}
  const cr=pmsCrecheChoisie();
  const liste=toutes?(CRECHES||[]).map(c=>({nom:c.name,cle:pmsNettCle(c)})):(cr?[{nom:cr.name,cle:pmsNettCle(cr)}]:[]);
  if(!liste.length){toast('Choisissez une crèche (ou « toutes les crèches »).',true);return;}
  const b=pmsMoisBornes(m);
  try{
    const jeux=[];
    for(const c of liste)jeux.push({nom:c.nom,rows:await pmsMoisDonnees(c.cle,m),frigo:await pmsMoisFrigo(c.cle,m)});
    const fichier='remise-en-temperature_'+m+(toutes?'_toutes-creches':'_'+slug(liste[0].nom));
    if(format==='csv'){
      const q=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';
      const lignes=[['Crèche','Date','Plat','T° mise en chauffe','Heure mise en chauffe','T° de service (fin de chauffe)','Heure de fin de chauffe','T° après mixage (facultatif)','Conforme','Observation','Visa'].map(q).join(';')];
      jeux.forEach(j=>j.rows.forEach(x=>lignes.push([j.nom,x.fait_le,x.plat,x.temp_chauffe,pmsHeureCourte(x.heure_chauffe),x.temp_fin,pmsHeureCourte(x.heure_fin),x.temp_mixage,x.temp_fin==null?'':x.conforme===false?'Non':'Oui',x.observation,x.fait_par].map(v=>q(v==null?'':String(v).replace(/^(\d+)\.(\d)$/,'$1,$2'))).join(';'))));
      /* second tableau, séparé par une ligne vide : températures du réfrigérateur */
      lignes.push('',['Crèche','Date','Moment (réfrigérateur)','Température','Heure','Conforme','Observation','Visa'].map(q).join(';'));
      const mom={matin:'Matin',avant_four:'Avant la mise au four',soir:'Fin de journée'};
      jeux.forEach(j=>j.frigo.slice().reverse().forEach(x=>lignes.push([j.nom,x.fait_le,mom[x.moment]||x.moment,String(x.temperature).replace('.',','),pmsHeureCourte(x.heure),x.conforme===false?'Non':'Oui',x.observation,x.fait_par].map(v=>q(v==null?'':v)).join(';'))));
      const blob=new Blob(['﻿'+lignes.join('\r\n')],{type:'text/csv;charset=utf-8'});
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fichier+'.csv';document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),2000);
      toast('Export CSV prêt.');return;
    }
    const{jsPDF}=window.jspdf;const doc=new jsPDF({orientation:'landscape'});
    jeux.forEach((j,idx)=>{
      if(idx)doc.addPage();
      let y=pdfLogo(doc,20);
      doc.setFontSize(15);doc.setFont(undefined,'bold');doc.setTextColor(30);
      doc.text(pdfSafe('Registre de remise en température — '+b.label),14,y+2);y+=8;
      doc.setFontSize(10);doc.setFont(undefined,'normal');
      const nc=j.rows.filter(x=>x.temp_fin!=null&&x.conforme===false).length,ouv=j.rows.filter(x=>x.temp_fin==null).length;
      doc.text(pdfSafe(j.nom+' · '+j.rows.length+' plat'+(j.rows.length>1?'s':'')+' relevé'+(j.rows.length>1?'s':'')+' · '+nc+' non conforme'+(nc>1?'s':'')+(ouv?' · '+ouv+' sans température au service saisie':'')),14,y);y+=5;
      doc.setFontSize(8.5);doc.setTextColor(90);
      doc.text(pdfSafe('Critère du PMS : 63 °C à cœur minimum au moment du service. Conservation du registre : 3 ans minimum (règle HACCP).'),14,y);doc.setTextColor(30);y+=5;
      const rows=[{head:true,cells:['Date','Plat','Mise en chauffe','Service (fin de chauffe)','Mixage (facultatif)','Conforme','Observation','Visa']}];
      if(j.rows.length)j.rows.forEach(x=>rows.push({cells:pmsMoisLigne(x)}));
      else rows.push({cells:['','Aucun relevé ce mois-ci','','','','','','']});
      y=pdfGrid(doc,14,y,[20,52,30,30,20,18,72,27],rows,{fs:8,minH:7});
      /* températures du réfrigérateur : une ligne par jour */
      if(y>235){doc.addPage();y=pdfLogo(doc,20);}
      const fl=pmsFrigoLignes({frigo:j.frigo},null).reverse(),fnc=fl.filter(r=>r[4]==='Non').length;
      y+=8;doc.setFontSize(12);doc.setFont(undefined,'bold');doc.setTextColor(30);
      doc.text(pdfSafe('Température du réfrigérateur — '+b.label),14,y);y+=6;
      doc.setFontSize(9);doc.setFont(undefined,'normal');
      doc.text(pdfSafe(fl.length+' jour'+(fl.length>1?'s':'')+' relevé'+(fl.length>1?'s':'')+' · '+fnc+' non conforme'+(fnc>1?'s':'')+' (critère : 4 °C maximum ; matin, avant la mise au four, fin de journée)'),14,y);y+=5;
      const frows=[{head:true,cells:['Date','Matin','Avant le four','Fin de journée','Conforme','Observation','Visa']}];
      if(fl.length)fl.forEach(r=>frows.push({cells:r}));
      else frows.push({cells:['','Aucun relevé ce mois-ci','','','','','']});
      y=pdfGrid(doc,14,y,[20,36,36,36,20,95,26],frows,{fs:8,minH:7});
      if(y>255){doc.addPage();y=pdfLogo(doc,20);}
      y+=8;doc.setFontSize(9);doc.setFont(undefined,'bold');
      doc.text(pdfSafe('Vu par la direction le '+'.'.repeat(14)+'      Nom et signature :'),14,y);
      doc.setDrawColor(200);doc.rect(110,y-4,90,18);
    });
    pdfSortie(doc,fichier+'.pdf');
  }catch(e){
    console.error('[pmsExporterMois]',e);
    toast('Export impossible : '+((e&&e.message)||'erreur'),true);
  }
}
function pmsArchiveHtml(){
  if(!IS_DIRECTION)return '';
  return `<div class="txtbox" style="margin-top:10px"><b>Archive mensuelle — direction</b><br>
    La règle HACCP demande de garder ces relevés (remise en température et réfrigérateur) <b>3 ans</b> : ils restent enregistrés (aucune suppression automatique). Chaque mois, exportez le registre et classez le PDF avec le PMS.
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-top:8px">
      <div><label>Mois</label><input type="month" id="pmsMois" value="${pmsMoisDefaut()}" max="${new Date().toISOString().slice(0,7)}"></div>
      <button type="button" class="btn" onclick="pmsExporterMois('pdf',false)">PDF de la crèche choisie</button>
      <button type="button" class="btn" onclick="pmsExporterMois('pdf',true)">PDF toutes les crèches</button>
      <button type="button" class="btn" onclick="pmsExporterMois('csv',true)">CSV toutes les crèches</button>
    </div></div>`;
}
function pmsCrecheChoisie(){
  const nom=(document.getElementById('ff_creche')||{}).value||'';
  return (CRECHES||[]).find(c=>(c.name||'').trim()===nom)||null;
}
const pmsHeure=h=>String(h||'').slice(0,5);
const pmsDateFr=d=>d?new Date(d).toLocaleDateString('fr-FR'):'';
function pmsValeurs(cr,cap){
  const et=etabDe(cr.id);
  const n=cap&&cap.capacity?Number(cap.capacity):0, s=cap&&cap.capacity_surnombre?Number(cap.capacity_surnombre):0;
  const horaires=(et.heure_ouverture||et.heure_fermeture)?pmsHeure(et.heure_ouverture)+' – '+pmsHeure(et.heure_fermeture):'';
  return {
    pms_adresse:cr.addr||et.adresse_site||'',
    pms_gest:et.raison_sociale||'',
    pms_siret:et.siret||'',
    pms_rep:[et.representant_nom,et.representant_qualite].filter(Boolean).join(', '),
    pms_tel:et.telephone||'',
    pms_mail:et.email||'',
    pms_pmi:[et.pmi_numero,et.pmi_date?'du '+pmsDateFr(et.pmi_date):''].filter(Boolean).join(' '),
    pms_cap:n?n+' enfants'+(s&&s>n?' (jusqu’à '+s+' en surnombre autorisé)':''):'',
    pms_horaires:horaires
  };
}
/* force=false : ne remplit que les champs vides ou encore égaux à la valeur auto ;
   force=true : remplace tout (bouton « Recharger »). */
async function pmsPrefill(force){
  const cr=pmsCrecheChoisie();
  const note=document.getElementById('pms-auto-note');
  if(!cr){const nb=document.getElementById('pms-nett');if(nb)nb.innerHTML=pmsNettHtml();const nr=document.getElementById('pms-remise');if(nr)nr.innerHTML=pmsRemiseHtml();if(note)note.textContent='Choisissez une crèche : ses informations (adresse, SIRET, agrément PMI, capacité…) se remplissent seules.';return;}
  pmsMajNett();
  if(typeof pqCharger==='function')pqCharger();
  const cap=await pmsChargerCap(cr.id);
  /* la crèche a changé pendant la lecture : on laisse la dernière demande finir */
  const choisie=pmsCrecheChoisie();
  if(!choisie||String(choisie.id)!==String(cr.id))return;
  const val=pmsValeurs(cr,cap);
  let n=0;
  PMS_AUTO.forEach(id=>{
    const el=document.getElementById('ff_'+id),v=val[id];
    if(!el||!v)return;
    if(force||!el.value||el.dataset.auto==='1'){el.value=v;el.dataset.auto='1';n++;}
  });
  const sansFiche=!etabDe(cr.id).creche_id;
  if(note)note.textContent=sansFiche
    ?'La fiche établissement de cette crèche n’est pas encore renseignée : complétez Paramètres › Les établissements pour que le reste se remplisse seul.'
    :'Informations lues dans Paramètres › Les établissements pour « '+cr.name+' ». Chaque champ reste modifiable ; un champ corrigé à la main n’est plus écrasé.';
  return n;
}
/* Une réponse par crèche. Si la saisie ouverte appartient déjà à une autre crèche,
   changer de crèche ne la réécrit jamais : on ouvre le plan existant de la nouvelle
   crèche, ou on démarre un plan vierge pour elle. Le plan de l'ancienne crèche,
   déjà enregistré, n'est pas touché. */
let PMS_CRECHE_FORCEE='';
async function pmsCrecheChanged(){
  const cr=pmsCrecheChoisie();
  if(cr&&fillRep&&fillRep.creche_id&&String(fillRep.creche_id)!==String(cr.id)){
    const ancienne=(CRECHES||[]).find(c=>String(c.id)===String(fillRep.creche_id));
    const ancNom=ancienne?ancienne.name:'l’autre crèche';
    const{data}=await sb.from('documents_reponses').select('id')
      .eq('document_id',fillDoc.id).eq('creche_id',cr.id).is('enfant_id',null)
      .order('updated_at',{ascending:false}).limit(1);
    const existante=data&&data[0];
    const msg=existante
      ?'Un plan existe déjà pour « '+cr.name+' ». L’ouvrir ? Les modifications non enregistrées du plan de « '+ancNom+' » seront perdues ; son plan enregistré n’est pas touché.'
      :'Démarrer un nouveau plan pour « '+cr.name+' » ? Les modifications non enregistrées du plan de « '+ancNom+' » seront perdues ; son plan enregistré n’est pas touché.';
    if(!confirm(msg)){
      const sel=document.getElementById('ff_creche');if(sel)sel.value=ancienne?ancienne.name:'';
      return;
    }
    if(existante){await openFill(fillDoc.id,existante.id);return;}
    PMS_CRECHE_FORCEE=cr.name;fillRep=null;
    try{resetFillForm();}finally{PMS_CRECHE_FORCEE='';}
    return;
  }
  pmsPrefill(false);
}
async function pmsRecharger(){
  if(!pmsCrecheChoisie())return toast('Choisissez d’abord une crèche');
  if(!confirm('Recharger les informations de la crèche ? Les champs d’identité saisis à la main seront remplacés.'))return;
  await pmsPrefill(true);toast('Informations rechargées');
}

const PMS_CSS=`<style>
.tpl.pms table.ft td.x{width:40px;text-align:center}
.tpl.pms table.ft textarea{width:100%;font-size:12.5px;line-height:1.45;border:1px solid var(--border);border-radius:6px;padding:5px 7px;resize:vertical;min-height:52px}
.tpl.pms .pms-b{border:0;background:transparent;color:#B03A2E;cursor:pointer;font-size:16px;padding:4px}
.tpl.pms textarea.pms-txt,.tpl.pms>textarea{width:100%;font-size:13px;line-height:1.55}
.tpl.pms .auto-note{font-size:12.5px;color:var(--muted);margin:0 0 12px}
</style>`;

TPL.pms_sanitaire={
 fields:PMS_FIELDS,
 large:true,
 html:v=>{
  PMS_ST=pmsCharger(v.pms_json);
  const noms=(CRECHES||[]).map(c=>c.name);
  let nom=v.creche||PMS_CRECHE_FORCEE||'';
  /* un(e) référent(e) ouvre le modèle sur sa propre crèche */
  if(!nom&&typeof PROF!=='undefined'&&PROF&&PROF.creche_id){
    const mine=(CRECHES||[]).find(c=>String(c.id)===String(PROF.creche_id));if(mine)nom=mine.name;
  }
  return `<div class="tpl pms">${FT_CSS}${PMS_CSS}
  <h3>Plan de maîtrise sanitaire</h3>
  <input type="hidden" id="ff_pms_json" value="${esc(v.pms_json)}">
  <div class="grid2">
    <div class="f"><label>Crèche</label><select id="ff_creche" onchange="pmsCrecheChanged()"><option value=""></option>${noms.map(n=>`<option${nom===n?' selected':''}>${esc(n)}</option>`).join('')}</select></div>
    <div class="f"><label>Date</label>${inHtml('pms_date',v.pms_date||new Date().toISOString().slice(0,10),'date')}</div>
  </div>
  <div class="f"><label>PMS — N° / version</label>${inHtml('pms_version',v.pms_version)}</div>
  <p class="auto-note" id="pms-auto-note"></p>
  <div style="margin:0 0 12px"><button type="button" class="btn btn-g" onclick="pmsRecharger()"><i class="ti ti-refresh"></i> Recharger les informations de la crèche</button></div>
  <div id="pms-quest"></div>

  <h3>1. Présentation de l’établissement</h3>
  <div class="f"><label>Adresse du site</label>${inHtml('pms_adresse',v.pms_adresse)}</div>
  <div class="grid2">
    <div class="f"><label>Gestionnaire</label>${inHtml('pms_gest',v.pms_gest)}</div>
    <div class="f"><label>SIRET</label>${inHtml('pms_siret',v.pms_siret)}</div>
  </div>
  <div class="f"><label>Représentant du gestionnaire</label>${inHtml('pms_rep',v.pms_rep)}</div>
  <div class="grid2">
    <div class="f"><label>Téléphone</label>${inHtml('pms_tel',v.pms_tel,'tel')}</div>
    <div class="f"><label>E-mail</label>${inHtml('pms_mail',v.pms_mail,'email')}</div>
  </div>
  <div class="grid2">
    <div class="f"><label>Agrément PMI</label>${inHtml('pms_pmi',v.pms_pmi)}</div>
    <div class="f"><label>Capacité d’accueil</label>${inHtml('pms_cap',v.pms_cap)}</div>
  </div>
  <div class="grid2">
    <div class="f"><label>Horaires d’ouverture</label>${inHtml('pms_horaires',v.pms_horaires)}</div>
    <div class="f"><label>Repas servis par jour</label>${inHtml('pms_repas_jour',v.pms_repas_jour)}</div>
  </div>
  <div class="grid2">
    <div class="f"><label>Responsable du PMS</label>${inHtml('pms_resp',v.pms_resp)}</div>
    <div class="f"><label>Référent·e hygiène du site</label>${inHtml('pms_hyg',v.pms_hyg)}</div>
  </div>
  <div class="grid2">
    <div class="f"><label>Prestataire repas</label>${inHtml('pms_presta',v.pms_presta||PMS_PRESTA)}</div>
    <div class="f"><label>Déclaration d’activité auprès de la DDPP (date)</label>${inHtml('pms_ddpp_date',v.pms_ddpp_date,'date')}</div>
  </div>
  <p class="hint" style="font-size:13px;font-style:normal">Tout le contenu ci-dessous est modifiable pour l’adapter à votre structure. Remplacez les passages entre [crochets]. Chaque bouton « Revenir au modèle » restaure le contenu type.</p>
  ${pmsTxtHtml('intro',3)}

  ${pmsTblBloc('bp')}

  <h3>Nettoyage des jeux et des espaces de vie</h3>
  <p class="hint" style="font-size:13px;font-style:normal">Traçabilité tenue dans l’application Stock (onglet Nettoyages) : plan de la crèche et registre horodaté.</p>
  <div id="pms-nett"></div>
  <div id="pms-modules"></div>

  <h3>3. Flux de l’activité et analyse des dangers (HACCP)</h3>
  ${pmsTxtHtml('flux',8)}
  ${pmsTxtHtml('danger',3)}
  <div id="pms-t-hz">${pmsTblHtml('hz')}</div>
  <div id="pms-bloc-remise">
  <h3>Remise en température : relevés des 14 derniers jours</h3>
  <p class="hint" style="font-size:13px;font-style:normal">Registre tenu en ligne dans l’Accès terrain (tuile « Remise en température »), en complément de la fiche 3 papier vierge (annexe du PDF) : plat, températures et heures, conformité, visa.</p>
  <div id="pms-remise"></div>
  ${pmsArchiveHtml()}
  ${pmsTxtHtml('sonde',3)}
  ${pmsTblBloc('so')}
  </div>

  <h3>4. Traçabilité</h3>
  ${pmsTxtHtml('trace',6)}
  <div id="pms-t-tr">${pmsTblHtml('tr')}</div>
  ${pmsTxtHtml('retrait',8)}

  <h3>5. Fiches d’enregistrement</h3>
  <p class="hint" style="font-size:13px;font-style:normal">Cinq fiches vierges (réception et traçabilité, température du réfrigérateur, contrôle de la remise en températures, nettoyage, vérification de la sonde) sont ajoutées à l’export PDF, à imprimer et à classer dans le PMS.</p>

  ${pmsTblBloc('nc')}
  ${pmsTblBloc('ct')}
  ${pmsTblBloc('fo')}

  <h3>Validation du PMS</h3>
  <div class="grid2">
    ${sigBoxHtml('direction','Direction')}
    ${sigBoxHtml('referent','Référent(e) hygiène')}
  </div>
 </div>`;
 },
 mount:()=>{
  ['direction','referent'].forEach(mountSig);
  /* un champ retouché à la main n'est plus remplacé par le pré-remplissage */
  PMS_AUTO.forEach(id=>{
    const el=document.getElementById('ff_'+id);
    if(el)el.addEventListener('input',()=>{el.dataset.auto='';});
  });
  /* crèche déjà connue (référent, réponse reprise) : on complète les champs vides */
  pmsPrefill(false);
  if(typeof pqInit==='function')pqInit();
 },
 pdf:doc=>{
  const g=id=>{const e=document.getElementById('ff_'+id);return e?String(e.value||'').trim():'';};
  const dfr=d=>d?new Date(d).toLocaleDateString('fr-FR'):'';
  const dots=n=>'.'.repeat(n);
  const W=182,M=14;let y=pdfLogo(doc,20);
  const nom=g('creche');
  const need=h=>{if(y+h>278){doc.addPage();y=pdfLogo(doc,20);}};
  const P=(t,size,bold,x,col)=>{
    doc.setFontSize(size||10);doc.setFont(undefined,bold?'bold':'normal');
    if(col)doc.setTextColor(col[0],col[1],col[2]);
    const L=doc.splitTextToSize(pdfSafe(t),W-((x||M)-M));need(L.length*4.8+3);
    doc.text(L,x||M,y);y+=L.length*4.8+2.5;doc.setTextColor(30);
  };
  const bloc=txt=>String(txt||'').split(/\r?\n/).forEach(l=>{
    const t=l.trim();if(!t)return;
    if(t[0]==='→')P(t,10,true);
    else if(t[0]==='-')P(t,10,false,M+4);
    else if(t[0]==='*')P(t,8.5,false,M,[110,110,110]);
    else P(t,10);
  });
  const H=t=>{need(14);y+=2;P(t,11.5,true,M,[74,63,159]);};
  const tbl=k=>{
    const T=PMS_TABLES[k],w=T.cols.map(c=>W*c[1]/100);
    const rows=PMS_ST.t[k].filter(r=>r.some(c=>String(c||'').trim()));
    y=pdfGrid(doc,M,y,w,[{head:true,cells:T.cols.map(c=>c[0])}].concat(rows.map(r=>T.cols.map((c,j)=>r[j]||''))),{fs:8.5,minH:8});
    y+=4;
  };
  const val=(v,n)=>v||dots(n||30);

  /* ---------- Titre et identité ---------- */
  doc.setFontSize(16);doc.setFont(undefined,'bold');
  doc.text('Plan de maîtrise sanitaire',M,y+2);y+=9;
  doc.setFontSize(9);doc.setFont(undefined,'normal');doc.setTextColor(90);
  doc.text(pdfSafe('Date : '+(dfr(g('pms_date'))||dots(10))+'     PMS N° / version : '+(g('pms_version')||dots(10))+(nom?'     '+nom:'')),M,y);
  doc.setTextColor(30);y+=8;
  H('1. PRÉSENTATION DE L’ÉTABLISSEMENT');
  bloc(PMS_ST.txt.intro);
  y=pdfGrid(doc,M,y,[58,124],[
    ['Site',nom],['Adresse',g('pms_adresse')],['Gestionnaire',g('pms_gest')],['SIRET',g('pms_siret')],
    ['Représentant',g('pms_rep')],['Téléphone',g('pms_tel')],['E-mail',g('pms_mail')],
    ['Agrément PMI',g('pms_pmi')],['Capacité d’accueil',g('pms_cap')],['Horaires d’ouverture',g('pms_horaires')],
    ['Repas servis par jour',g('pms_repas_jour')],['Responsable du PMS',g('pms_resp')],['Référent·e hygiène',g('pms_hyg')],
    ['Prestataire repas',g('pms_presta')],['Déclaration DDPP',dfr(g('pms_ddpp_date'))]
  ].map(r=>({cells:[r[0],r[1]||'']})),{minH:7});
  y+=4;

  /* ---------- 2. Bonnes pratiques ---------- */
  H('2. BONNES PRATIQUES D’HYGIÈNE');
  tbl('bp');
  {
    const cr=pmsCrecheChoisie(),d=cr&&PMS_NETT[pmsNettCle(cr)];
    need(24);P('Nettoyage des jeux et des espaces de vie',10,true);
    if(!d||d.erreur||!d.plan.length){
      P(!d?'Registre non chargé : ouvrez le document après avoir choisi la crèche.':d.erreur?'Registre des nettoyages indisponible à la génération de ce document.':'Aucun plan de nettoyage défini pour cette crèche dans l’application Stock.',9);
      y+=2;
    }else{
      const syn=pmsNettSynthese(d),aP=(d.pieces||[]).length>0;
      if(d.planImg){
        const w=130,h=Math.min(120,w*d.planImg.h/d.planImg.w),w2=h*d.planImg.w/d.planImg.h;
        need(h+14);P('Plan de la crèche : avancement des nettoyages (30 derniers jours)',9,true);
        try{doc.addImage(d.planImg.url,'JPEG',M,y,w2,h);y+=h+2;}catch(e){}
        P('Vert : chaque ligne de la pièce notée au moins une fois ; orange : au moins une ligne sans nettoyage noté ; gris : aucune ligne.',8);y+=2;
      }
      y=pdfGrid(doc,M,y,[20,36,22,14,20,28,42],[{head:true,cells:[aP?'Pièce':'Type','Jeux / espace','Fréquence','Fait (30 j)','Dernier','Fait par','Produits utilisés']}]
        .concat(syn.map(l=>({cells:[aP?l.piece:(PMS_NETT_TYPE[l.type]||l.type),l.libelle,l.freq,String(l.n),l.der,l.par,l.prod]}))),{fs:8,minH:7});
      y+=3;
      P('Produits d’entretien du réseau (nomenclature commune)',9,true);
      if(PMS_PRODUITS&&PMS_PRODUITS.length){
        y=pdfGrid(doc,M,y,[14,42,26,40,30,12,18],[{head:true,cells:['Code','Produit','Catégorie','Usage','Dilution','Rinç.','Alim.']}]
          .concat(PMS_PRODUITS.map(p=>({cells:[p.code,p.nom,PMS_PDT_CAT[p.categorie]||p.categorie,p.usage||'',p.dilution||'',p.rincage?'oui':'non',p.contact_alimentaire?'oui':'non']}))),{fs:7.5,minH:7});
        y+=3;
      }else{P('Nomenclature non renseignée (Stock › Produits d’entretien).',9);y+=2;}
      const prods=pmsNettListeProduits(d);
      P('Produits utilisés (30 derniers jours)',9,true);
      if(prods.length)y=pdfGrid(doc,M,y,[100,30,52],[{head:true,cells:['Produit','Utilisations','Dernier usage']}]
        .concat(prods.map(p=>({cells:[p.nom,String(p.n),p.der]}))),{fs:8,minH:7});
      else P('Aucun produit renseigné dans le registre sur la période.',9);
      y+=3;
      const lim=pmsNettJoursAvant(14),det=d.journal.filter(x=>x.fait_le>=lim);
      P('Détail des 14 derniers jours ('+det.length+' nettoyage'+(det.length>1?'s':'')+')',9,true);
      /* pièce (espace de vie, dortoir…) retrouvée par la ligne du plan */
      const pieceDe=x=>{const lp=d.plan.find(p=>p.id===x.plan_id),pc=lp&&(d.pieces||[]).find(p=>p.id===lp.piece_id);return pc?pc.nom:'—';};
      if(det.length)y=pdfGrid(doc,M,y,[18,30,44,30,28,32],[{head:true,cells:['Date','Pièce','Jeux / espace','Fait par','Produit','Observation']}]
        .concat(det.map(x=>({cells:[new Date(x.fait_le+'T12:00:00').toLocaleDateString('fr-FR'),pieceDe(x),x.libelle,x.fait_par||'non renseigné',x.produit||'',x.observation||'']}))),{fs:8,minH:7});
      else P('Aucun nettoyage enregistré sur la période.',9);
      y+=4;
      {  /* matériel des propositions ludiques : règles d'usage, épidémies, bilan */
        const lx=pmsLudiqueDonnees(d);
        if(lx){
          need(30);P('Matériel des propositions ludiques : nettoyage selon l’usage',9,true);
          P('Une proposition placée au planning des propositions ludiques compte pour un usage ; son matériel est nettoyé quand le seuil d’usages de sa catégorie est atteint, ou au plus tard au délai maximum. En épidémie, les seuils « épidémie » s’appliquent et les lignes à fréquence fixe du plan (jeux et espaces) sont renforcées d’un cran.',8);y+=2;
          if(lx.enCours){P('Épidémie en cours : '+lx.enCours.motif+' (depuis le '+nlDateFr(lx.enCours.debut)+')',9,true);y+=1;}
          y=pdfGrid(doc,M,y,[52,40,30,60],[{head:true,cells:['Catégorie','Usages avant nettoyage','Délai max','En épidémie']}].concat(lx.regles.map(r=>({cells:r}))),{fs:8,minH:7});
          y+=3;
          if(lx.derog.length){
            need(20);P('Règles propres à une proposition',9,true);
            y=pdfGrid(doc,M,y,[70,112],[{head:true,cells:['Proposition','Règle']}].concat(lx.derog.map(r=>({cells:r}))),{fs:8,minH:7});
            y+=3;
          }
          need(20);P('Périodes d’épidémie (12 derniers mois)',9,true);
          if(lx.epid.length)y=pdfGrid(doc,M,y,[40,24,24,30,64],[{head:true,cells:['Motif','Début','Fin','Nettoyages notés','Mesures']}].concat(lx.epid.map(r=>({cells:r}))),{fs:8,minH:7});
          else P('Aucune période d’épidémie déclarée.',9);
          y+=2;
          P('Bilan des 30 derniers jours : '+lx.bilan.usages+' utilisation(s) de propositions · '+lx.bilan.nettoyages+' nettoyage(s) du matériel noté(s) · '+lx.bilan.enCours+' matériel(s) à nettoyer à ce jour.',8.5);
          y+=4;
        }
      }
    }
  }

  /* ---------- 3. Flux et dangers ---------- */
  /* parties ajoutées selon le questionnaire d'activités (js/pages/documents/08-pms-questionnaire.js) */
  if(typeof pqTextes==='function'&&pqTextes().length){
    need(20);P('Activités propres à la crèche',10.5,true);
    pqTextes().forEach(m=>{P(m.t,10,true);bloc(PMS_ST.txt[m.k]);});
  }
  H('3. FLUX DE L’ACTIVITÉ ET ANALYSE DES DANGERS (HACCP)');
  String(PMS_ST.txt.flux||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean).forEach((l,i)=>P((i+1)+'. '+l,10,false,M+3));
  bloc(PMS_ST.txt.danger);
  tbl('hz');
  if(typeof pqRemise!=='function'||pqRemise()){
    const cr=pmsCrecheChoisie(),d=cr&&PMS_REMISE[pmsNettCle(cr)];
    need(24);P('Remise en température : relevés des 14 derniers jours',10,true);
    if(!d||d.erreur){
      P(!d?'Registre non chargé : ouvrez le document après avoir choisi la crèche.':'Registre de remise en température indisponible à la génération de ce document.',9);
      y+=2;
    }else{
      const l=pmsRemiseLignes(d,14),nc=l.filter(r=>r[5]==='Non').length;
      P(l.length+' plat'+(l.length>1?'s':'')+' relevé'+(l.length>1?'s':'')+', dont '+nc+' non conforme'+(nc>1?'s':'')+' (critère : 63 °C à cœur minimum au service).',9);
      if(l.length)y=pdfGrid(doc,M,y,[18,36,24,24,16,14,32,18],[{head:true,cells:['Date','Plat','Mise en chauffe','Service (fin de chauffe)','Mixage (facultatif)','Conf.','Observation','Visa']}]
        .concat(l.map(r=>({cells:r}))),{fs:7.5,minH:7});
      else P('Aucun relevé sur la période : saisie dans Accès terrain › Remise en température.',9);
      y+=4;
      need(24);P('Température du réfrigérateur : relevés des 14 derniers jours',10,true);
      if(d.frigoErreur)P('Registre des températures du réfrigérateur indisponible à la génération de ce document.',9);
      else{
        const f=pmsFrigoLignes(d,14),fnc=f.filter(r=>r[4]==='Non').length;
        P(f.length+' jour'+(f.length>1?'s':'')+' relevé'+(f.length>1?'s':'')+', dont '+fnc+' non conforme'+(fnc>1?'s':'')+' (critère : 4 °C maximum ; matin, avant la mise au four, fin de journée).',9);
        if(f.length)y=pdfGrid(doc,M,y,[18,26,26,26,14,48,24],[{head:true,cells:['Date','Matin','Avant le four','Fin de journée','Conf.','Observation','Visa']}]
          .concat(f.map(r=>({cells:r}))),{fs:7.5,minH:7});
        else P('Aucun relevé sur la période : saisie dans Accès terrain › Remise en température.',9);
        y+=4;
      }
    }
  }
  if(typeof pqRemise!=='function'||pqRemise()){
    P('Contrôle de la sonde de température',10.5,true);
    bloc(PMS_ST.txt.sonde);
    tbl('so');
  }

  /* ---------- 4. Traçabilité ---------- */
  H('4. TRAÇABILITÉ');
  bloc(PMS_ST.txt.trace);
  tbl('tr');
  bloc(PMS_ST.txt.retrait);

  /* ---------- 6. Non-conformités ---------- */
  H('6. NON-CONFORMITÉS, TIAC ET ALERTES');
  tbl('nc');
  P('Contacts utiles',10.5,true);
  tbl('ct');

  /* ---------- 7. Formation ---------- */
  H('7. FORMATION, VÉRIFICATION ET MISE À JOUR');
  tbl('fo');

  /* ---------- Validation ---------- */
  need(52);
  doc.setFontSize(10);doc.setFont(undefined,'bold');doc.text('Validation du PMS',M,y);y+=5;
  [['direction','Direction',M],['referent','Référent(e) hygiène',M+96]].forEach(([role,lab,px])=>{
    doc.setFontSize(9);doc.setFont(undefined,'bold');doc.text(lab+' :',px,y+2);
    doc.setDrawColor(200);doc.rect(px,y+4,86,32);
    if(SIGS[role]){try{doc.addImage(SIGS[role],'PNG',px+2,y+6,82,28);}catch(e){}}
  });
  y+=40;

  /* ---------- 5. Fiches d'enregistrement vierges ---------- */
  PMS_FICHES.forEach(f=>{
    doc.addPage();y=pdfLogo(doc,20);
    doc.setFontSize(13);doc.setFont(undefined,'bold');doc.text(pdfSafe(f[0]),M,y+2);y+=8;
    doc.setFontSize(9);doc.setFont(undefined,'normal');doc.setTextColor(90);
    doc.text(pdfSafe((nom?nom+' · ':'')+'PMS '+(g('pms_version')||'')),M,y);doc.setTextColor(30);y+=5;
    if(f[0].indexOf('Fiche 4')===0&&PMS_PRODUITS&&PMS_PRODUITS.length){
      doc.setFontSize(8);doc.setFont(undefined,'normal');
      const lg=doc.splitTextToSize(pdfSafe('Produits référencés (nomenclature du réseau) : '+PMS_PRODUITS.map(p=>p.code+' '+p.nom).join(' ; ')),W);
      doc.text(lg,M,y+1);y+=lg.length*3.6+3;
    }
    const rows=[{head:true,cells:f[1]}];
    if(f[3]){
      /* fiche hebdomadaire : cinq lignes par jour (jour inscrit sur la première) */
      doc.setFontSize(9);doc.setFont(undefined,'bold');doc.text(pdfSafe('SEMAINE DU '+dots(14)+' AU '+dots(14)+'      SEM : '+dots(4)),M,y+1);y+=6;doc.setFont(undefined,'normal');
      f[3].forEach(j=>{for(let i=0;i<5;i++)rows.push(f[1].map((c,k)=>k===0&&i===0?j:''));});
    }else for(let i=0;i<22;i++)rows.push(f[1].map(()=>''));
    y=pdfGrid(doc,M,y,f[2],rows,{fs:f[3]?7.5:8.5,minH:f[3]?8.4:9});
  });

  pdfSortie(doc,slug(fillDoc.titre)+(nom?'_'+slug(nom):'')+'.pdf');
  return true;
 }
};
TPL_LABELS.pms_sanitaire='Plan de maîtrise sanitaire — PMS (établissement)';
