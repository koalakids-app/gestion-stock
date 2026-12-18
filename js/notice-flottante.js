/* Bouton « ? » flottant de la notice, présent sur toutes les pages de l'application.
   - Si la page a déjà son propre « ? » flottant (Demandes, Documents, Stock), on n'ajoute rien.
   - Sinon il ouvre la notice de la page (openNotice() ou #btnNotice), à défaut un court mode d'emploi ci-dessous. */
(function () {
  'use strict';

  var PAGES = {
    index: {
      titre: 'Accueil',
      html: '<p>Chaque tuile ouvre un module : <strong>Gestion des stocks</strong>, <strong>Ludothèque</strong>, <strong>Gestion crèches</strong> (Demandes), <strong>Suivi de l’enfant</strong>, <strong>Familles &amp; contrats</strong> (Devis, Contrats d’accueil, Facturation), <strong>Base documentaire</strong> (Documents, Base réglementaire), <strong>Équipe</strong> (Mon espace, Accès terrain) et <strong>Paramètres</strong>.</p>' +
        '<p>Les liens annexes (Padlets, Genially, site internet…) ouvrent des outils extérieurs.</p>'
    },
    pms: {
      titre: 'Plan de maîtrise sanitaire',
      html: '<p>Le dossier à présenter lors d’un contrôle (PMI, DDPP) : tout est <strong>en lecture seule</strong>, rien ne se modifie ici. Réservé à la direction et aux référent·e·s.</p>' +
        '<p><strong>Choisir</strong> la crèche (direction) et la période en haut de page. Les quatre cartes résument la période : <em>remise en température</em>, <em>réfrigérateur</em>, <em>nettoyages</em> et <em>produits d’entretien</em> ; une carte rouge signale un écart (relevé non conforme, ligne du plan de nettoyage sans passage).</p>' +
        '<p><strong>Les blocs</strong> se déplient d’un clic : identité et responsables, remise en température (63 °C à cœur minimum au service), température du réfrigérateur (4 °C maximum), nettoyage des jeux et des espaces, produits d’entretien, plan écrit. Les lignes non conformes sont en rouge. Le bloc « Identité » commence par la <strong>version signée du PMS en vigueur</strong> (numéro, date, signataires, parties) et signale ce qui a changé depuis sa publication ; une carte de synthèse la rappelle. Le bloc des nettoyages reprend aussi le <strong>matériel des propositions ludiques</strong> (règles d’usage, matériel à nettoyer) et les <strong>périodes d’épidémie</strong>. Les nettoyages sont classés pièce par pièce, avec le plan de la crèche coloré selon la période choisie (vert : tout est noté, orange : il manque un passage), quand la crèche a paramétré ses pièces. Les relevés viennent de l’Accès terrain et de Stock › Nettoyages ; l’identité, les responsables et le plan écrit viennent du PMS enregistré dans Documents.</p>' +
        '<p><strong>Imprimer / PDF</strong> sort le dossier en A4 paysage, tous les blocs dépliés, avec le bloc « Vu par la direction » : la direction signe à l\'écran (doigt, stylet ou souris, ou « Signer sur mobile » : QR code à scanner avec un téléphone) et la signature s\'imprime avec la date et le nom ; elle n\'est pas enregistrée. <strong>PMS complet (Documents)</strong> ouvre le plan rédigé, exportable en PDF avec les fiches vierges.</p>'
    },
    'supports-pedagogiques': {
      titre: 'Supports pédagogiques',
      html: '<p>La bibliothèque de formation des équipes (elle remplace le Padlet « Supports pédagogiques Koalakids »). Les supports sont classés par <strong>thématique</strong> (menu de gauche) : vidéos YouTube, PDF, documents Word / PowerPoint, images et liens vers des articles ou podcasts.</p>' +
        '<p><strong>Chercher</strong> : champ de recherche en haut, filtres par type (Vidéo, PDF…). <strong>Ouvrir</strong> un support : la vidéo se lit sur place, le PDF s’affiche page par page (défilement, boutons − et ＋ pour zoomer), un document Word ou PowerPoint s’affiche comme un PDF quand un aperçu PDF lui est associé (mise en page fidèle ; l’original reste téléchargeable), sinon en aperçu simplifié (Word : texte, titres, images) ou en téléchargement. « Ouvrir » (PDF, dans un nouvel onglet) et « Télécharger » restent disponibles ; les liens s’ouvrent sur le site d’origine.</p>' +
        '<p><strong>Mon suivi</strong> : « Marquer comme vu » et vos notes ne sont visibles que par vous ; « Déjà vus » liste ce que vous avez terminé. Le bandeau <strong>Parcours de formation</strong> propose les supports à voir en priorité, dans l’ordre. Chaque ouverture d’un support est comptée <strong>sans identité</strong> (une fois par session) : la direction voit le nombre de consultations (👁) sur chaque carte, jamais qui l’a ouvert.</p>' +
        '<p><strong>Direction</strong> : « ＋ Ajouter un support » (lien ou fichier jusqu’à 50 Mo ; une vidéo plus lourde se dépose sur YouTube, on colle le lien), « ＋ Nouvelle thématique » et ⋮ pour renommer, réordonner ou supprimer une thématique, « Ajouter au parcours » dans la fiche d’un support. Le champ « Groupe » d’une thématique les regroupe sous un même intertitre du menu. Pour un Word ou PowerPoint, joignez son <strong>aperçu PDF</strong> (champ de « Modifier ») ou utilisez « Importer les aperçus PDF » (rattachement par nom de fichier). « Importer du Padlet » copie une seule fois le contenu des Padlets (sélectionner les fichiers téléchargés).</p>' +
        '<p><strong>Soutien aux familles</strong> : la direction coche « Proposable aux familles » (👪) sur les supports qu’on peut diffuser aux parents. La direction, la coordination pédagogique et les référent·e·s ouvrent alors un support et cliquent sur <strong>Proposer à des familles</strong> : choix d’un ou plusieurs enfants (ayant un accès Espace famille), origine de la proposition (interne, jamais montrée aux parents), <strong>mot obligatoire</strong> pour les parents, notification facultative. Les parents le retrouvent dans l’Espace famille et répondent « utile », « bof » ou « j’aimerais en parler » (l’auteur·e est prévenu·e) ; le suivi s’affiche dans la fiche enfant › Parents.'
    },
    collaborateur: {
      titre: 'Mon espace',
      html: '<p>Votre espace personnel, organisé en onglets comme l’espace famille : <strong>Accueil</strong> (dernier message, votre journée, code image, raccourcis), <strong>Infos</strong> (messages de la direction, à lecture seule ; la pastille orange compte les non lus), <strong>Planning</strong> (semaine et pointages, flèches pour changer de semaine), <strong>Heures</strong> (compteur et validation mensuelle signée) et <strong>Formation</strong> (trois vues : <em>À faire</em> avec une carte par quiz ou formation et ses étapes Lire · Quiz · Valider, <em>Planning</em> des quiz, <em>Réalisé</em>). Les tuiles <strong>Règlement intérieur</strong> et <strong>Convention collective</strong> de l’accueil ouvrent ces documents en lecture (feuilletage, recherche, téléchargement). La tuile <strong>Supports pédagogiques</strong> de l’accueil ouvre la bibliothèque de formation (lecture, suivi personnel). L’onglet Infos n’existe que pour les collaborateurs.</p>' +
        '<p><strong>Mon code image</strong> : les 4 images à toucher, dans l’ordre, sur la tablette. Absent ? Demandez à la direction de le générer.</p>' +
        '<p><strong>Planning des quiz</strong> : deux quiz par semaine (un sur le projet pédagogique, un sur les protocoles), du 26 octobre au 18 décembre 2026. La semaine en cours est surlignée ; « Passer le quiz » ouvre votre lien personnel. Ces quiz sont sans note. La dernière semaine (rattrapage) ajoute le quiz du règlement intérieur, lui noté (seuil 80 %).</p>'
    },
    employes: {
      titre: 'Collaborateurs',
      html: '<p>Les fiches des collaborateurs de la crèche et leurs documents. Ouvrez une fiche pour la consulter ou la mettre à jour.</p>' +
        '<p><strong>La fiche s’organise en 4 onglets</strong> (comme Mon espace) : <em>Infos</em> (identité, contrat, planning), <em>Documents</em> (embauche, contrat de travail, support externe), <em>Formation</em> (quiz et parcours) et <em>Suivi</em> (visite médicale, validation des heures). Pour une nouvelle fiche, seul l’onglet Infos est ouvert : enregistrez, puis rouvrez la fiche pour accéder aux autres. Le bouton Enregistrer reste visible en bas.</p>' +
        '<p><strong>Visite médicale obligatoire (Odalia)</strong> : dans la fiche, notez le rendez-vous (date et heure) dès qu’il est pris, puis « Renseigner la visite » une fois passée (date et avis, sans information médicale). Vous pouvez joindre le compte rendu envoyé par Odalia (PDF ou photo, bouton « Compte rendu » pour le rouvrir). La prochaine échéance est proposée à 5 ans, modifiable. Une visite d’embauche est attendue dans les 3 mois suivant la date de début. Un badge apparaît dans la liste, « Ma journée » alerte 60 jours avant l’échéance ou en cas de retard, et la direction et les référentes reçoivent un rappel sur leur téléphone chaque lundi tant que la visite n’est pas planifiée (noter le RDV l’arrête). Nécessite <code>sql/employes_visites_medicales.sql</code>.</p>' +
        '<p>Dans la fiche, « Planning des quiz » montre, semaine par semaine, les quiz faits, à faire ou en retard de la personne (lecture seule).</p>' +
        '<p><strong>Compte de connexion et accès terrain</strong> : le bouton d’invitation envoie un e-mail ; « Partager le lien » donne un lien à transmettre (WhatsApp, SMS). Le collaborateur ouvre le lien, choisit son mot de passe (8 caractères minimum), configure la double authentification, puis entre. Le lien ne sert qu’une fois : s’il est expiré ou perdu, le bouton « Renvoyer le lien » (à côté du badge « Invitation envoyée ») en génère un nouveau à partager.</p>' +
        '<p><strong>Directrice ou référente aussi collaboratrice</strong> : si son adresse a déjà un compte de direction ou de référente de votre organisation, « Créer le compte » relie simplement la fiche à ce compte (aucun e-mail, aucun nouveau mot de passe) ; elle se connecte avec son identifiant habituel et Mon espace s’ouvre alors en vue collaborateur (planning, heures supplémentaires).</p>' +
        '<p><strong>Départ d’un collaborateur</strong> : renseignez la « Date de fin » dans la fiche ; une fois cette date passée, « Archiver ce dossier » sort la fiche des listes actives (« Voir les archives » pour la retrouver) et <strong>bloque son compte de connexion</strong> (Mon espace et accès terrain). « Réactiver ce dossier » rétablit les deux.</p>'
    },
    factures: {
      titre: 'Facturation',
      html: '<p>Trois onglets :</p><ul><li><strong>Le mois</strong> : les factures du mois en cours.</li><li><strong>Toutes les factures</strong> : l’historique complet.</li><li><strong>Impayés et relances</strong> : les factures à relancer.</li></ul>'
    },
    parametres: {
      titre: 'Paramètres',
      html: '<p>Deux onglets : <strong>Les établissements</strong> (réglages de chaque crèche, archives sur disque dur, liens de la tablette de pointage et de l’Accès terrain, option « Accès terrain par code image » par crèche) et <strong>Le réseau</strong>.</p>' +
        '<p>Le journal d’accès aux documents sensibles se consulte ici, avec les archives (direction uniquement).</p>'
    },
    suivi: {
      titre: 'Suivi de l’enfant',
      html: '<p>Le suivi de l’enfant. L’accès est protégé par une <strong>double authentification</strong> : saisissez le code demandé à l’ouverture.</p>'
    },
    terrain: {
      titre: 'Accès terrain',
      html: '<p>L’accès réservé aux équipes de terrain. L’accès est protégé par une <strong>double authentification</strong> : saisissez le code demandé à l’ouverture.</p>' +
        '<p><strong>Tablette de la crèche avec code image</strong> : si la direction a activé l’option pour votre crèche, tapez vos 4 images, dans l’ordre, à la place de l’e-mail et du mot de passe (« Connexion par e-mail » reste disponible). Aucun code à 6 chiffres n’est demandé. Votre session se verrouille seule après 5 minutes sans utilisation ; « Déconnexion » la ferme tout de suite. Trois erreurs répétées bloquent la tablette quelques minutes. L’infirmerie s’ouvre de la même façon, avec votre propre identité.</p>' +
        '<p><strong>Surveillance du dortoir</strong> : à chaque passage (au moins toutes les 15 minutes, ou moins si la crèche a réduit le délai), scannez le QR code affiché dans le dortoir, tapez vos 4 images : l’heure du passage s’enregistre toute seule, avec un compte à rebours jusqu’au prochain. Quand le dortoir est vide, ou qu’une pro y reste avec les enfants, touchez « Fin de surveillance » (le scan ne sert que lorsque des enfants dorment sans personne dans la pièce). Sans scanner : dans le registre du jour, le bouton « Noter un passage maintenant » enregistre un passage (à utiliser seulement dans le dortoir). La tuile « Surveillance du dortoir » donne le registre du jour (écarts de plus de 15 minutes en rouge, impression / PDF). Dans cette tuile, la direction et les référent·e·s règlent le délai (« ⏱ Délai ») et impriment l’affichette QR de chaque dortoir. La direction ou le/la référent·e désigne le dortoir dans Stock › Nettoyages › Paramétrer les pièces (bouton « 😴 Dortoir ») puis imprime l’affichette QR ; le bouton « ⏱ 15 min » permet de réduire le délai (de 5 à 15 minutes) pour ce dortoir. <strong>Alerte sur la tablette de la crèche</strong> : si le délai du dortoir plus une minute (16 minutes par défaut) passe sans passage noté, la tablette (et elle seule) affiche une notification ; à activer une fois sur la tablette, dans la tuile « Surveillance du dortoir » › « Activer l’alerte sur cette tablette ».</p>' +
        '<p><strong>Installer sur la tablette</strong> : la direction ouvre le lien (ou scanne le « QR code Accès terrain ») depuis Paramètres › Les établissements, puis menu ⋮ → Installer l’application. L’Accès terrain et le pointage sont deux applications séparées. L’infirmerie et les documents ouverts depuis l’Accès terrain affichent une petite barre de navigateur : c’est normal.</p>' +
        '<p>Première connexion : ouvrez le lien reçu, choisissez votre mot de passe, puis configurez la double authentification. Lien expiré : demandez-en un nouveau à la direction.</p>' +
        '<p><strong>Nettoyages</strong> : la tuile affiche le plan de nettoyage des jeux et des espaces de votre crèche. Le bouton « À faire » enregistre <strong>tout de suite</strong> le nettoyage (aujourd’hui, à votre nom, avec le <strong>produit prévu</strong> de la ligne choisi dans Stock › Nettoyages), sans ouvrir de fiche, puis il passe au vert « Fait ». Le bouton « ⋯ » ouvre la fiche pour changer la date, le produit (« Autre produit ») ou ajouter une observation. Quand vous ouvrez une pièce en scannant son <strong>QR code</strong> avec votre code image, l’appareil se <strong>verrouille tout seul</strong> dès que tout est fait dans la pièce, ou après 1 minute sans toucher l’écran : la personne suivante tape son propre code. Le <strong>matériel des propositions ludiques</strong> à nettoyer (selon le nombre d’utilisations au planning) apparaît en tête, et un bandeau rouge signale une <strong>épidémie en cours</strong> : les nettoyages sont alors plus fréquents. Le plan de maîtrise sanitaire (Documents) reprend ce registre. Le plan se modifie dans Stock › Nettoyages (direction et référent·e·s).</p>' +
        '<p><strong>Remise en température</strong> : la « Fiche de contrôle de la remise en températures » remplie en ligne par la personne qui s’occupe de la cuisine. « Saisir le service du jour » reprend automatiquement les plats du <strong>menu du traiteur</strong> du jour (Demandes › MCM › Menus) ; les plats froids (fromage, compote, fruit, laitage, dessert, entrée…) <strong>ne sont pas listés</strong> : ils ne se réchauffent pas, une ligne en haut de la saisie les rappelle (un plat froid déjà saisi reste visible, et « Autre plat » permet d’en ajouter un à la main). Seuls les plats des enfants <strong>présents ce jour</strong> sont proposés : sans enfant présent en « − 6 mois », « 6-18 mois » ou « Grands », leurs plats n’apparaissent pas (si aucune présence n’est enregistrée, tout le menu reste proposé). De même, un plat <strong>sans viande</strong> proposé à côté d’une viande (dos de colin, omelette…) n’apparaît que si un enfant au régime « SV » de ce profil est présent. Pour chaque plat servi chaud, saisissez d’abord la <strong>mise en chauffe</strong> (température et heure, facultatives), puis la <strong>température de service (fin de chauffe)</strong> (boutons − / +, « − 0,1 » / « + 0,1 » pour le dixième, ou valeur rapide) : <strong>l’heure se remplit seule</strong>. « Plus de détails » : température après mixage (facultative) et observations ; « Autre plat » ajoute un plat absent du menu. Le <strong>visa</strong> est votre nom, prérempli. La conformité se calcule seule (63 °C minimum au service); si le plat n’est pas conforme, l’<strong>observation</strong> est obligatoire. Les plats s’affichent regroupés par jour. « Imprimer / PDF » (bloc Fiche de la semaine) génère la fiche de la semaine choisie, lundi → vendredi, présentée comme la fiche papier : à imprimer ou à enregistrer en PDF. Un relevé ne se modifie pas : seule la direction peut le supprimer (l’auteur dans les 15 minutes). <strong>Direction</strong> : un menu « Crèche » en haut de la tuile permet de saisir et de consulter les relevés de n’importe quelle crèche (tout le menu est alors proposé, sans filtre sur les enfants présents).</p>' +
        '<p><strong>Plats apportés par la famille (PAI)</strong> : les enfants dont le PAI est actif avec la case « Panier repas » (registre de soins) apparaissent dans « Saisir le service du jour » sous le nom « Panier repas PAI — Prénom N. » (prénom et initiale du nom, jamais le nom complet), avec les mêmes températures (mise en chauffe, fin de réchauffe) et le même visa. Un champ « Nom du plat apporté » (facultatif) permet d’indiquer ce que la famille a apporté ; il s’ajoute au nom (« Panier repas PAI — Prénom N. : lasagnes ») et figure dans le registre. Décochez le plat s’il ne se réchauffe pas.</p>' +
        '<p><strong>Température du réfrigérateur</strong> (même tuile) : trois relevés par jour, le <strong>matin</strong>, <strong>avant la mise des plats au four</strong> et en <strong>fin de journée</strong>. Touchez « Relever », réglez la température (− / +, valeurs rapides 2 à 6 °C), l’heure se met seule, ajoutez votre visa. Au-dessus de 4 °C le relevé est signalé et l’observation (action menée) est obligatoire.</p>' +
        '<p><strong>Fiches enfants</strong> : consultation <strong>en lecture seule</strong> de la fiche d’un enfant de votre crèche (identité, allergies, repas, PAI, parents) et ouverture de ses documents, affichés avec leur intitulé (livret de famille, RIB…) au-dessus du nom du fichier déposé (PAI, carnet de santé et vaccins, droit à l’image, ordonnances). Données confidentielles : chaque ouverture de document est journalisée.</p>' +
        '<p><strong>Plan de maîtrise sanitaire</strong> (direction et référent·e·s) : ouvre le dossier de contrôle de la crèche, en lecture seule (températures, nettoyages, produits, plan), imprimable en PDF. Cette page s’affiche hors de l’application installée, avec la barre du navigateur.</p>' +
        '<p><strong>Tablette avec code image</strong> : si la crèche a activé le code image, l’écran des 4 images s’affiche toujours, même si une session est restée ouverte dans le navigateur (Demandes, etc.) : tapez votre code. La direction et les référent·e·s utilisent le lien « e-mail » (mot de passe et code à 6 chiffres). Dans les deux cas, la tablette se verrouille après 5 minutes sans toucher l’écran.</p>' +
        '<p><strong>Couches</strong> : la tuile liste les enfants de votre crèche ; − et + règlent le nombre de couches utilisées dans la journée (jour modifiable, pas dans le futur). Le stock de couches de la crèche (Stock › Couches) se décompte automatiquement.</p>'
    }
  };

  function page() {
    var n = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '');
    return n || 'index';
  }

  function ouvrirGenerique() {
    var p = PAGES[page()] || { titre: 'Aide', html: '<p>Pas encore de notice pour cette page.</p>' };
    var ov = document.getElementById('kk-notice-ov');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'kk-notice-ov';
      ov.innerHTML = '<div class="kk-notice-box"><button type="button" class="kk-notice-x" aria-label="Fermer">✕</button>' +
        '<h3 id="kk-notice-t"></h3><div id="kk-notice-b"></div>' +
        '<p class="kk-notice-pied"><i class="ti ti-layout-navbar"></i> La barre verticale au-dessus du koala garde les derniers modules consultés (le plus récent en tête) pour y revenir en un clic ; la grille ouvre tous les modules, la flèche replie la barre.<br>💬 Un problème ? Cliquez sur la bulle koala pour nous écrire. Direction et référent·es y trouvent aussi l’onglet <strong>🟢 Équipe</strong> : qui est en ligne, inactif ou hors ligne (le petit rond vert sur le koala indique le nombre de personnes en ligne). Cliquez sur une personne en ligne pour <strong>échanger</strong> avec elle : la conversation n’est jamais enregistrée et disparaît à la fermeture de la bulle.<br>La notice détaillée de la gestion des crèches se trouve dans <strong>Demandes</strong>.</p>' +
        '<div style="text-align:right"><button type="button" class="kk-notice-ok">J’ai compris</button></div></div>';
      document.body.appendChild(ov);
      ov.addEventListener('click', function (e) {
        if (e.target === ov || e.target.closest('.kk-notice-x, .kk-notice-ok')) ov.style.display = 'none';
      });
    }
    document.getElementById('kk-notice-t').textContent = p.titre;
    document.getElementById('kk-notice-b').innerHTML = p.html;
    ov.style.display = 'flex';
  }

  function ouvrir() {
    if (typeof window.openNotice === 'function') return window.openNotice();
    var b = document.getElementById('btnNotice');
    if (b) return b.click();
    ouvrirGenerique();
  }

  function init() {
    if (document.getElementById('kk-notice-btn')) return;
    // la page a déjà son « ? » flottant
    var existants = document.querySelectorAll('button[onclick="openNotice()"]');
    for (var i = 0; i < existants.length; i++) {
      if (/position:\s*fixed/.test(existants[i].getAttribute('style') || '')) return;
    }
    var st = document.createElement('style');
    st.textContent =
      '#kk-notice-btn{position:fixed;bottom:24px;right:24px;width:48px;height:48px;border-radius:50%;background:var(--koala,#3D3580);color:#fff;border:none;cursor:pointer;font-size:20px;font-weight:700;font-family:inherit;box-shadow:0 4px 16px rgba(61,53,128,.35);z-index:9980;display:flex;align-items:center;justify-content:center;transition:transform .15s}' +
      '#kk-notice-btn:hover{transform:scale(1.1)}' +
      '#kk-notice-ov{position:fixed;inset:0;background:rgba(20,18,50,.5);z-index:10000;display:none;align-items:center;justify-content:center;padding:16px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Nunito,sans-serif}' +
      '.kk-notice-box{position:relative;background:#fff;color:#1a1a1a;border-radius:16px;border-top:4px solid var(--koala,#3D3580);max-width:520px;width:100%;max-height:85vh;overflow-y:auto;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.3);font-size:13.5px;line-height:1.6}' +
      '.kk-notice-box h3{margin:0 0 12px;font-size:17px}.kk-notice-box ul{padding-left:20px;margin:6px 0}' +
      '.kk-notice-x{position:absolute;top:12px;right:12px;width:28px;height:28px;border:none;border-radius:50%;background:#F0EDE8;cursor:pointer}' +
      '.kk-notice-pied{font-size:12.5px;color:#666;border-top:1px solid #eee;padding-top:10px;margin-top:14px}' +
      '.kk-notice-ok{padding:8px 18px;border:none;border-radius:8px;background:var(--koala,#3D3580);color:#fff;font-weight:600;cursor:pointer;font-family:inherit}' +
      '@media (max-width:768px){#kk-notice-btn{bottom:76px;right:16px}}';
    document.head.appendChild(st);
    var btn = document.createElement('button');
    btn.id = 'kk-notice-btn';
    btn.type = 'button';
    btn.title = 'Aide & notice d’utilisation';
    btn.textContent = '?';
    btn.addEventListener('click', ouvrir);
    document.body.appendChild(btn);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
