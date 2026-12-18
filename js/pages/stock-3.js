// ── NOTICE D'UTILISATION ─────────────────────────────────────────────────

const NOTICE_CONTENT = {

inventaire: `
<h3 style="font-family:'Syne',sans-serif;font-size:17px;font-weight:700;margin-bottom:16px">📦 Gestion de l'inventaire</h3>

<div style="background:var(--accent-lt);border-left:4px solid var(--accent);border-radius:0 8px 8px 0;padding:12px 16px;margin-bottom:20px;font-size:13px;color:#1E40AF">
  💡 L'inventaire est divisé en deux onglets : <strong>Matériel pédagogique</strong> (articles dépréciables) et <strong>Consommables</strong> (gel, couches, peintures...).
</div>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">🧸 Ajouter un article</div>
<ol style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>Cliquez sur <strong>+ Ajouter un article</strong> (bouton bleu en bas de la sidebar)</li>
  <li>Remplissez le <strong>Nom</strong>, la <strong>Catégorie</strong> et la <strong>Structure</strong> (obligatoires)</li>
  <li>Indiquez la <strong>Quantité en stock</strong> et le <strong>Prix unitaire</strong></li>
  <li>Pour un consommable : décochez <strong>Article dépréciable</strong> et renseignez le <strong>Stock minimum</strong></li>
  <li>Pour du matériel : renseignez la <strong>Date d'achat</strong> pour activer la dépréciation automatique</li>
  <li>Cliquez sur <strong>💾 Enregistrer</strong></li>
</ol>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">✏️ Modifier ou ajuster le stock</div>
<ol style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>Cliquez sur une ligne du tableau pour ouvrir la <strong>fiche détail</strong></li>
  <li>Utilisez les boutons <strong>− Retirer 1</strong> / <strong>+ Ajouter 1</strong> pour ajuster rapidement</li>
  <li>Ou saisissez une quantité et cliquez <strong>Valider</strong></li>
  <li>Pour modifier toutes les infos : cliquez sur ✏️ dans la fiche ou dans le tableau</li>
</ol>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">🔍 Filtres et recherche</div>
<ul style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>Utilisez la <strong>barre de recherche</strong> en haut pour trouver un article par nom</li>
  <li>Filtrez par <strong>catégorie</strong> avec les chips (Sensoriel, Motricité...)</li>
  <li>Filtrez par <strong>structure</strong> en cliquant sur une crèche dans la sidebar</li>
  <li>Cliquez sur les en-têtes de colonnes pour <strong>trier</strong> le tableau</li>
</ul>

<div style="background:var(--amber-lt);border-left:4px solid var(--amber);border-radius:0 8px 8px 0;padding:12px 16px;font-size:13px;color:#92400E">
  ⚠ <strong>Stock bas :</strong> quand le stock d'un consommable passe sous son minimum, une alerte 🔴 apparaît dans le badge de navigation.
</div>

<hr style="border:none;border-top:1px solid var(--border);margin:24px 0">

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">❓ Questions fréquentes</div>

<details style="margin-bottom:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden">
  <summary style="padding:12px 16px;cursor:pointer;font-size:13px;font-weight:600;background:var(--bg)">Pourquoi mon article n'apparaît pas dans l'inventaire ?</summary>
  <div style="padding:12px 16px;font-size:13px;color:var(--ink2);line-height:1.7">Vérifiez que vous n'avez pas un filtre actif (catégorie ou crèche). Cliquez sur "Tout" dans les chips de catégorie et sur "Toutes les crèches" dans la sidebar. Vérifiez aussi que vous êtes sur le bon onglet (Matériel ou Consommables).</div>
</details>

<details style="margin-bottom:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden">
  <summary style="padding:12px 16px;cursor:pointer;font-size:13px;font-weight:600;background:var(--bg)">Comment ajouter une photo à un article existant ?</summary>
  <div style="padding:12px 16px;font-size:13px;color:var(--ink2);line-height:1.7">Cliquez sur la ligne de l'article pour ouvrir la fiche détail. Si aucune photo n'est présente, cliquez sur le cadre photo avec l'icône 📷. Vous pouvez aussi modifier l'article avec ✏️ et uploader une photo dans le formulaire.</div>
</details>

<details style="margin-bottom:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden">
  <summary style="padding:12px 16px;cursor:pointer;font-size:13px;font-weight:600;background:var(--bg)">Quelle est la différence entre Matériel et Consommable ?</summary>
  <div style="padding:12px 16px;font-size:13px;color:var(--ink2);line-height:1.7"><strong>Matériel pédagogique</strong> : jouets, portiques, tapis... Ces articles se déprécie de 20% par an. Leur état (Neuf, Bon état, Usagé, À remplacer) est calculé automatiquement à partir de la date d'achat.<br><br><strong>Consommables</strong> : gel hydroalcoolique, couches, peintures... Ces articles ne se déprécient pas. On surveille leur stock minimum et leur date de péremption.</div>
</details>`,

commandes: `
<h3 style="font-family:'Syne',sans-serif;font-size:17px;font-weight:700;margin-bottom:16px">🛒 Gestion des commandes</h3>

<div style="background:var(--accent-lt);border-left:4px solid var(--accent);border-radius:0 8px 8px 0;padding:12px 16px;margin-bottom:20px;font-size:13px;color:#1E40AF">
  💡 Les commandes passent par 3 états : <strong>En cours</strong> → <strong>Livrée</strong> → <strong>Annulée</strong>. La confirmation de livraison met automatiquement à jour les stocks.
</div>

<div style="background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:12px 16px;margin-bottom:20px;font-size:13px;color:var(--ink2);line-height:1.7">
  🧼 <strong>Produits d'hygiène :</strong> le bouton <strong>Commander les produits d'hygiène</strong>, en haut de la page Commandes, ouvre directement le site du fournisseur (Cap Hygiène) dans un nouvel onglet. Pensez à créer ensuite la commande correspondante ici pour que les stocks soient mis à jour à la réception.
</div>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">📝 Créer une commande</div>
<ol style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>Cliquez sur <strong>+ Nouvelle commande</strong></li>
  <li>Le numéro de bon de commande est <strong>généré automatiquement</strong></li>
  <li>Ajoutez les articles ligne par ligne : quantité, nom, fournisseur, catégorie, prix</li>
  <li>Le montant total est <strong>calculé automatiquement</strong></li>
  <li>Ajoutez une note si nécessaire, puis cliquez <strong>🛒 Passer la commande</strong></li>
</ol>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">✅ Confirmer une livraison</div>
<ol style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>Dans l'onglet <strong>En cours</strong>, cliquez sur <strong>✅ Marquer livré</strong></li>
  <li>Vérifiez les quantités reçues (modifiables si livraison partielle)</li>
  <li>Cliquez <strong>✅ Confirmer la réception</strong></li>
  <li>Les stocks sont mis à jour automatiquement, et la <strong>date d'achat</strong> est enregistrée</li>
</ol>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">🖨 Exporter un bon de commande</div>
<ul style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li><strong>⬇ Excel</strong> : génère un fichier .xlsx au format bon de commande</li>
  <li><strong>🖨 PDF / Imprimer</strong> : ouvre une prévisualisation imprimable</li>
  <li><strong>✉️ Mail</strong> : prépare un e-mail avec le bordereau en pièce jointe</li>
</ul>

<hr style="border:none;border-top:1px solid var(--border);margin:24px 0">
<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">❓ Questions fréquentes</div>

<details style="margin-bottom:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden">
  <summary style="padding:12px 16px;cursor:pointer;font-size:13px;font-weight:600;background:var(--bg)">Puis-je modifier une commande après l'avoir créée ?</summary>
  <div style="padding:12px 16px;font-size:13px;color:var(--ink2);line-height:1.7">Oui, tant qu'elle est <strong>En cours</strong>. Cliquez sur ✏️ Modifier sur la carte de la commande. Une commande livrée ou annulée ne peut plus être modifiée.</div>
</details>

<details style="margin-bottom:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden">
  <summary style="padding:12px 16px;cursor:pointer;font-size:13px;font-weight:600;background:var(--bg)">Que se passe-t-il si un article de la commande n'existe pas encore dans l'inventaire ?</summary>
  <div style="padding:12px 16px;font-size:13px;color:var(--ink2);line-height:1.7">Il est <strong>créé automatiquement</strong> lors de la confirmation de livraison, avec les informations saisies dans la commande (nom, prix, fournisseur, catégorie).</div>
</details>

<details style="margin-bottom:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden">
  <summary style="padding:12px 16px;cursor:pointer;font-size:13px;font-weight:600;background:var(--bg)">Comment commander un article directement depuis sa fiche ?</summary>
  <div style="padding:12px 16px;font-size:13px;color:var(--ink2);line-height:1.7">Ouvrez la fiche détail de l'article, puis cliquez sur <strong>🛒 Commander</strong>. Le formulaire de commande s'ouvre pré-rempli avec cet article.</div>
</details>

<details style="margin-bottom:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden">
  <summary style="padding:12px 16px;cursor:pointer;font-size:13px;font-weight:600;background:var(--bg)">Puis-je enregistrer le lien du panier en ligne d'une commande ?</summary>
  <div style="padding:12px 16px;font-size:13px;color:var(--ink2);line-height:1.7">Oui. Renseignez le champ <strong>URL / lien</strong> de la commande (ou d'une ligne d'article). Un bouton <strong>🔗 Accéder à la commande en ligne</strong> apparaît alors sur la carte, et le lien est aussi cliquable dans le bon de commande Excel exporté.</div>
</details>`,

fournisseurs: `
<h3 style="font-family:'Syne',sans-serif;font-size:17px;font-weight:700;margin-bottom:16px">🏭 Gestion des fournisseurs</h3>

<div style="background:var(--accent-lt);border-left:4px solid var(--accent);border-radius:0 8px 8px 0;padding:12px 16px;margin-bottom:20px;font-size:13px;color:#1E40AF">
  💡 Les fournisseurs enregistrés apparaissent automatiquement dans les listes déroulantes lors de la création d'articles et de commandes.
</div>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">➕ Ajouter un fournisseur</div>
<ol style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>Allez dans <strong>🏭 Fournisseurs</strong> dans la sidebar</li>
  <li>Cliquez sur <strong>+ Ajouter fournisseur</strong></li>
  <li>Remplissez au minimum le <strong>Nom</strong> (obligatoire)</li>
  <li>Ajoutez contact, email, site web, délai de livraison et spécialité</li>
  <li>Enregistrez — le fournisseur est disponible immédiatement dans tous les formulaires</li>
</ol>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">🌐 Accéder au catalogue</div>
<ul style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>Si un site web est renseigné, le bouton <strong>🌐 Site</strong> apparaît sur la fiche</li>
  <li>Il s'ouvre dans un nouvel onglet pour consulter le catalogue</li>
</ul>

<hr style="border:none;border-top:1px solid var(--border);margin:24px 0">
<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">❓ Questions fréquentes</div>

<details style="margin-bottom:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden">
  <summary style="padding:12px 16px;cursor:pointer;font-size:13px;font-weight:600;background:var(--bg)">Que se passe-t-il si je supprime un fournisseur qui est lié à des articles ?</summary>
  <div style="padding:12px 16px;font-size:13px;color:var(--ink2);line-height:1.7">Un message vous prévient du nombre d'articles concernés. Si vous confirmez, le fournisseur est retiré de ces articles (champ vide) mais les articles ne sont pas supprimés.</div>
</details>

<details style="margin-bottom:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden">
  <summary style="padding:12px 16px;cursor:pointer;font-size:13px;font-weight:600;background:var(--bg)">Comment changer le nom d'un fournisseur sans perdre les liens avec les articles ?</summary>
  <div style="padding:12px 16px;font-size:13px;color:var(--ink2);line-height:1.7">Utilisez le bouton ✏️ Modifier sur la fiche fournisseur. Le nouveau nom est automatiquement répercuté sur tous les articles liés.</div>
</details>`,

depreciation: `
<h3 style="font-family:'Syne',sans-serif;font-size:17px;font-weight:700;margin-bottom:16px">🔄 État et dépréciation des articles</h3>

<div style="background:var(--accent-lt);border-left:4px solid var(--accent);border-radius:0 8px 8px 0;padding:12px 16px;margin-bottom:20px;font-size:13px;color:#1E40AF">
  💡 La dépréciation est <strong>automatique</strong> : il suffit de renseigner la date d'achat. L'état est recalculé chaque jour sans intervention.
</div>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">📊 Comment fonctionne la dépréciation ?</div>
<div style="font-size:13px;color:var(--ink2);line-height:1.8;margin-bottom:16px">
  Chaque article perd <strong>20% de sa valeur par an</strong>. L'état est calculé selon la valeur résiduelle :
</div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:20px">
  <div style="background:#D1FAE5;border-radius:8px;padding:10px 14px;font-size:13px"><strong style="color:#065F46">🟢 Neuf</strong><br><span style="color:#065F46;font-size:12px">0 à 1 an — résiduel ≥ 80%</span></div>
  <div style="background:#DBEAFE;border-radius:8px;padding:10px 14px;font-size:13px"><strong style="color:#1E40AF">🔵 Bon état</strong><br><span style="color:#1E40AF;font-size:12px">1 à 2 ans — résiduel 60–80%</span></div>
  <div style="background:#FEF3C7;border-radius:8px;padding:10px 14px;font-size:13px"><strong style="color:#92400E">🟠 Usagé</strong><br><span style="color:#92400E;font-size:12px">2 à 3 ans — résiduel 40–60%</span></div>
  <div style="background:#FEE2E2;border-radius:8px;padding:10px 14px;font-size:13px"><strong style="color:#991B1B">🔴 À remplacer</strong><br><span style="color:#991B1B;font-size:12px">3+ ans — résiduel &lt; 40%</span></div>
</div>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">⚙️ Activer la dépréciation sur un article</div>
<ol style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>Modifiez l'article (✏️)</li>
  <li>Renseignez la <strong>Date d'achat</strong></li>
  <li>Laissez <strong>État</strong> sur "Auto" — le calcul est automatique</li>
  <li>Enregistrez</li>
</ol>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">🔧 Forcer un état manuellement</div>
<div style="font-size:13px;color:var(--ink2);line-height:1.7;margin-bottom:20px">
  Si un article est abîmé prématurément, vous pouvez forcer son état dans le formulaire via le champ <strong>🏷 État</strong>. Choisissez "À remplacer" indépendamment de la date d'achat. L'état manuel a toujours la priorité sur le calcul automatique.
</div>

<div style="background:var(--amber-lt);border-left:4px solid var(--amber);border-radius:0 8px 8px 0;padding:12px 16px;font-size:13px;color:#92400E;margin-bottom:20px">
  ⚠ Quand une commande est <strong>confirmée livrée</strong>, la date d'achat des articles reçus est automatiquement mise à jour. L'état repart à 🟢 Neuf.
</div>

<hr style="border:none;border-top:1px solid var(--border);margin:24px 0">
<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">❓ Questions fréquentes</div>

<details style="margin-bottom:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden">
  <summary style="padding:12px 16px;cursor:pointer;font-size:13px;font-weight:600;background:var(--bg)">Un article n'a pas de badge d'état — pourquoi ?</summary>
  <div style="padding:12px 16px;font-size:13px;color:var(--ink2);line-height:1.7">Deux raisons possibles : soit la <strong>date d'achat n'est pas renseignée</strong> (aucun calcul possible), soit l'article est un <strong>consommable</strong> (dépréciation désactivée). Modifiez l'article et renseignez la date d'achat pour activer le suivi.</div>
</details>

<details style="margin-bottom:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden">
  <summary style="padding:12px 16px;cursor:pointer;font-size:13px;font-weight:600;background:var(--bg)">Où voir tous les articles à remplacer ?</summary>
  <div style="padding:12px 16px;font-size:13px;color:var(--ink2);line-height:1.7">La tuile <strong>🔴 À remplacer</strong> sur la page Inventaire affiche le nombre d'articles concernés. Les détails apparaissent aussi dans le badge rouge de la sidebar. Filtrez par crèche pour cibler une structure.</div>
</details>`,

historique: `
<h3 style="font-family:'Syne',sans-serif;font-size:17px;font-weight:700;margin-bottom:16px">📋 Historique</h3>

<div style="background:var(--accent-lt);border-left:4px solid var(--accent);border-radius:0 8px 8px 0;padding:12px 16px;margin-bottom:20px;font-size:13px;color:#1E40AF">
  💡 L’historique conserve la trace de toutes les commandes passées, quel que soit leur statut. C’est la mémoire du service.
</div>

<div style="font-weight:700;font-size:14px;margin-bottom:10px">🔍 Consulter</div>
<ul style="font-size:13px;line-height:1.9;margin:0 0 18px 18px;padding:0">
  <li>Les commandes sont classées de la plus récente à la plus ancienne.</li>
  <li>Les filtres en haut permettent d’isoler les commandes <strong>en cours</strong>, <strong>livrées</strong> ou <strong>annulées</strong>.</li>
  <li>Cliquer sur une commande pour en afficher le détail : articles, quantités, fournisseur, date.</li>
</ul>

<div style="font-weight:700;font-size:14px;margin-bottom:10px">♻️ Réutiliser une commande</div>
<ul style="font-size:13px;line-height:1.9;margin:0 0 18px 18px;padding:0">
  <li>Depuis une nouvelle commande, le bouton de sélection d’une commande précédente permet de reprendre une liste d’articles déjà constituée.</li>
  <li>Très utile pour les réassorts récurrents de consommables : on repart de l’existant et on ajuste les quantités.</li>
</ul>

<div style="border:1px solid var(--border);border-radius:8px;padding:12px 16px;font-size:13px;color:var(--ink3)">
  ℹ️ L’historique est alimenté automatiquement : aucune saisie manuelle n’est nécessaire.
</div>
`,

couches: `
<h3 style="font-family:'Syne',sans-serif;font-size:17px;font-weight:700;margin-bottom:16px">🍼 Stock de couches</h3>
<div style="background:var(--green-lt);border-left:4px solid var(--green);border-radius:0 8px 8px 0;padding:12px 16px;margin-bottom:20px;font-size:13px;color:#065F46">
  ✅ Le stock se <strong>décompte tout seul</strong> : chaque saisie « Couches du jour » (module Demandes › Enfants &amp; suivi › Couches, ou tablette du suivi) retire des couches de la taille portée par l'enfant (fiche enfant › taille et type de couche).
</div>
<div style="background:var(--amber-lt);border-left:4px solid var(--amber);border-radius:0 8px 8px 0;padding:12px 16px;margin-bottom:20px;font-size:13px;color:#92400E">🔒 <strong>Référente</strong> : tu ne vois et ne modifies que le stock de couches de <strong>ta propre crèche</strong>. Seule la direction voit toutes les crèches.</div>
<div style="font-weight:700;font-size:14px;margin-bottom:10px">📋 Ce que montre la page</div>
<ul style="font-size:13px;line-height:1.9;margin:0 0 18px 18px;padding:0">
  <li>Une carte par <strong>crèche</strong>, type (couches classiques T3 à T6, couches-culottes T4 et T5) et taille, avec le stock restant et une estimation des <strong>jours restants</strong>, calculée sur la consommation des 14 derniers jours (à défaut, sur 4 couches par enfant et par jour).</li>
  <li>Le cadre est <strong>rouge</strong> sous le seuil d'alerte, et rouge foncé en <strong>rupture imminente</strong> : le délai de livraison dépasse le stock restant, il faut commander aujourd'hui. Un récapitulatif des alertes s'affiche en haut de page.</li>
  <li>La <strong>valeur du stock</strong> est calculée avec les prix d'achat unitaires ; les tailles sans prix sont signalées et exclues du total. La direction renseigne les prix avec « Modifier les prix d'achat ».</li>
</ul>
<div style="font-weight:700;font-size:14px;margin-bottom:10px">📊 Consommation par mois</div>
<ul style="font-size:13px;line-height:1.9;margin:0 0 18px 18px;padding:0">
  <li>Sous la valeur du stock : pour chaque <strong>crèche</strong>, les couches utilisées sur 12 mois à partir de <strong>novembre 2026</strong>, le nombre d'enfants concernés et la valeur (prix d'achat).</li>
  <li><strong>Détail par enfant</strong> (à déplier) : une ligne par enfant, un total par mois et un total général. <strong>⬇️ CSV</strong> exporte ce tableau pour Excel.</li>
  <li>Les chiffres viennent des saisies « Couches du jour » ; le produit affiché est celui de la fiche enfant aujourd'hui.</li>
</ul>
<div style="font-weight:700;font-size:14px;margin-bottom:10px">🛒 Besoins pour la commande</div>
<ul style="font-size:13px;line-height:1.9;margin:0 0 18px 18px;padding:0">
  <li>En haut de la page, un tableau par <strong>crèche</strong> et par <strong>taille</strong> : <strong>besoin</strong> du mois (4 couches par jour × jours de présence prévus, hors fériés, fermetures et absences programmées), <strong>stock</strong> actuel et quantité <strong>à commander</strong> (besoin − stock) avec son coût.</li>
  <li>Boutons <strong>Mois en cours / Mois suivant</strong> (le mois suivant sert à commander à l'avance) et <strong>📋 Copier</strong> pour coller la liste dans un mail ou un bon de commande.</li>
</ul>
<div style="font-weight:700;font-size:14px;margin-bottom:10px">🛠 Les boutons de chaque carte</div>
<ul style="font-size:13px;line-height:1.9;margin:0 0 18px 18px;padding:0">
  <li><strong>+ Réception</strong> : enregistre une livraison reçue (ajoute au stock).</li>
  <li><strong>✏️</strong> : corrige le stock après un comptage.</li>
  <li><strong>⚙️</strong> : règle le seuil d'alerte, en jours de consommation.</li>
  <li><strong>🚚</strong> : règle le délai de livraison de cette référence (environ 3 jours par défaut).</li>
</ul>
<div style="font-weight:700;font-size:14px;margin-bottom:10px">🛒 Commander des couches</div>
<ul style="font-size:13px;line-height:1.9;margin:0 0 18px 18px;padding:0">
  <li>Dans une commande, le bouton <strong>🧷 Choisir des couches</strong> ajoute les références voulues.</li>
  <li>À la confirmation de livraison, les lignes de couches alimentent ce stock (et non l'inventaire général).</li>
</ul>
<div style="font-size:13px;color:var(--ink3)">Un enfant sans taille de couche sur sa fiche n'est pas décompté : renseignez-la dans le dossier de l'enfant.</div>
`,

produits: `
<h3 style="font-family:'Syne',sans-serif;font-size:17px;font-weight:700;margin-bottom:16px">🧴 Nomenclature des produits d'entretien</h3>

<div style="background:var(--accent-lt);border-left:4px solid var(--accent);border-radius:0 8px 8px 0;padding:12px 16px;margin-bottom:20px;font-size:13px;color:#1E40AF">
  💡 Une liste <strong>unique pour toutes les crèches</strong> : mêmes produits, mêmes usages, mêmes dilutions. Ce n'est <strong>pas une gestion de stock</strong> (aucune quantité, aucune commande). Elle sert de référence commune.
</div>

<ul style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>Tout le monde peut la <strong>consulter</strong> ; seule la <strong>direction</strong> la modifie (+ Ajouter, ✏️, 🗑)</li>
  <li>Sans liste, le bouton <strong>Charger la liste type</strong> crée des produits génériques (liquide vaisselle, détergent-désinfectant, désinfectant alimentaire…) à renommer avec vos marques et vos dosages. Vérifiez les dilutions sur la fiche technique de chaque produit</li>
  <li>Chaque produit porte un <strong>code</strong> (PE-01…), une catégorie, un usage, une dilution, l'indication <strong>rinçage</strong> et <strong>contact alimentaire</strong>, et des précautions</li>
  <li>Un produit retiré sort de la liste ; les nettoyages déjà notés gardent son nom</li>
  <li>Dans <strong>Nettoyages</strong>, chaque ligne du plan peut avoir un produit prévu, et le produit utilisé se choisit dans cette liste</li>
  <li>Le <strong>plan de maîtrise sanitaire</strong> (Documents) affiche la nomenclature dans le bloc de nettoyage, dans son PDF et sur la fiche 4 « Nettoyage et désinfection »</li>
  <li><strong>📄 Fiche technique</strong> : la direction joint le PDF du fournisseur à chaque produit (<strong>📎 Joindre</strong>, <strong>↻ Remplacer</strong>, ✕ pour retirer) ; toutes les crèches l'ouvrent depuis la liste. Le fichier est stocké en privé, jamais publié</li>
  <li><strong>⬇ Exporter (CSV)</strong> produit la liste complète</li>
</ul>
`,

nettoyages: `
<h3 style="font-family:'Syne',sans-serif;font-size:17px;font-weight:700;margin-bottom:16px">🧽 Nettoyage des jeux et des espaces</h3>

<div style="background:var(--accent-lt);border-left:4px solid var(--accent);border-radius:0 8px 8px 0;padding:12px 16px;margin-bottom:20px;font-size:13px;color:#1E40AF">
  💡 Les équipes de terrain notent aussi leurs nettoyages depuis la tuile <strong>Nettoyages</strong> de l'<strong>Accès terrain</strong> : même registre. Chaque nettoyage noté ici est gardé dans un <strong>registre horodaté</strong>. Le <strong>plan de maîtrise sanitaire (PMS)</strong> de la crèche (Documents) reprend automatiquement le plan et le registre : rien à recopier.
</div>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">✅ Noter un nettoyage (toute l'équipe)</div>
<ol style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>Ouvrez l'onglet <strong>Nettoyages</strong> : le plan de votre crèche est organisé en <strong>Jeux et jouets</strong> et <strong>Espaces et mobilier</strong></li>
  <li>Cliquez sur <strong>✓ Fait</strong> en face de la ligne nettoyée : la date, votre nom et l'heure sont enregistrés</li>
  <li>Le bouton <strong>…</strong> permet d'indiquer <strong>qui a fait le nettoyage</strong> (nom prérempli avec votre compte, à corriger si quelqu'un d'autre l'a fait ; le bouton ✓ Fait enregistre directement le nom de votre compte), le <strong>produit utilisé</strong> (proposé depuis la <strong>nomenclature des produits d'entretien</strong>, préremplie avec le produit prévu au plan), une observation, ou une date des 7 derniers jours</li>
  <li>Une pastille indique l'état de la période en cours : <strong>Fait</strong>, <strong>À faire aujourd'hui / cette semaine / ce mois-ci</strong> ou le nombre de nettoyages pour les lignes « après chaque usage »</li>
</ol>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">🗂️ Gérer le plan (direction et référent·e·s)</div>
<ul style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>Sans plan, le bouton <strong>Charger le plan type</strong> propose une base de lignes à ajuster (jouets, tapis, sols, change, sanitaires, dortoir…). Ce sont des repères d'usage à valider avec votre DDPP</li>
  <li><strong>+ Ajouter une ligne</strong>, ✏️ pour modifier (jeu ou espace, fréquence, méthode) et 🗑 pour retirer. Une ligne retirée sort du plan, mais les nettoyages déjà notés restent dans le registre</li>
  <li>Fréquences possibles : après chaque usage, <strong>plusieurs fois par jour</strong> (2 à 8 passages, pour une tâche qui revient dans la journée sans dépendre d’un usage, comme aérer une pièce : chaque passage se note avec « ✓ Fait », la pastille affiche « 1/3 faits aujourd’hui » et passe au vert quand tous sont faits), chaque jour, chaque semaine, chaque mois</li>
  <li>Chaque ligne peut avoir un <strong>produit prévu</strong>, choisi dans la nomenclature commune : il s'affiche sous la ligne et sert de produit par défaut quand on clique sur ✓ Fait</li>
</ul>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">🗺️ Nettoyage pièce par pièce (plan de la crèche)</div>
<ul style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>L'onglet <strong>Par pièce</strong> affiche le <strong>plan de votre crèche</strong> : chaque pièce se colore selon l'avancement (<strong>vert</strong> = à jour, <strong>orange</strong> = reste à faire, gris = rien à suivre). Cliquez sur une pièce (ou sur sa pastille) pour voir ses lignes de nettoyage, classées par fréquence, et cochez <strong>✓ Fait</strong> comme d'habitude. En mode « Paramétrer », faites <strong>glisser le nom d'une pièce</strong> sur le plan pour le placer où il est lisible (⌖ le remet au centre). Le bouton <strong>⭕ Cercle</strong> trace une zone ronde : cliquez le centre, puis un point du bord</li>
  <li>« <strong>Par fréquence</strong> » reste disponible : c'est la liste complète du plan. Les lignes sans pièce sont sous « <strong>Non classé</strong> »</li>
  <li><strong>Direction</strong> : <strong>📎 Importer le plan</strong> (image ou PDF, première page) ; le plan est stocké dans un espace privé, jamais publié</li>
  <li><strong>Direction et référent·e·s</strong> : <strong>⚙️ Paramétrer les pièces</strong> pour ajouter une pièce à partir d'un modèle (avec ses lignes de nettoyage proposées), la <strong>dessiner</strong> sur le plan (clic sur chaque angle, puis ✓ Valider), la renommer, la monter / descendre ou la retirer (ses lignes passent en « Non classé », le registre est conservé)</li>
  <li>Une ligne se rattache à une pièce dans sa fiche (✏️, champ « Pièce »)</li>
  <li><strong>🖨️ Affichette QR</strong> (pièce affichée, ou « Affichettes QR (toutes) » dans le paramétrage) : une page à imprimer par pièce, à afficher dans la pièce. En scannant le code, l'équipe arrive dans l'<strong>Accès terrain</strong> directement sur les nettoyages de cette pièce (connexion avec son compte habituel)</li>
</ul>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">🧸 Matériel des propositions ludiques et épidémies</div>
<ul style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>L'onglet <strong>🧸 Matériel des propositions</strong> relie le nettoyage au <strong>planning des propositions ludiques</strong> (Ludothèque › Planning) : une proposition placée au planning dont le jour est passé compte pour <strong>un usage</strong>. Le matériel est <strong>à nettoyer</strong> quand le nombre d'usages atteint le seuil de sa catégorie, ou quand le délai maximum est dépassé ; <strong>✓ Fait</strong> remet le compteur à zéro. Un nettoyage noté le jour d'un usage est compté après lui</li>
  <li><strong>Direction et référent·e·s</strong> : le tableau <strong>Règles d'usage par catégorie</strong> règle, pour votre crèche, le nombre d'usages avant nettoyage et le délai maximum (valeurs de départ à ajuster). Le bouton ⚙ d'une proposition crée une <strong>dérogation</strong> ; la case « porté à la bouche » impose un nettoyage après chaque usage</li>
  <li><strong>Épidémies</strong> : « + Déclarer une épidémie » (motif, date de début, mesures). Tant qu'elle est en cours, les seuils « épidémie » s'appliquent, les lignes à fréquence fixe du plan (<strong>jeux et espaces</strong>) sont renforcées d'un cran (mensuel → hebdomadaire → quotidien) et un bandeau rouge s'affiche ici, dans l'Accès terrain et dans le Planning. L'équipe peut être prévenue par notification. <strong>Clôturer</strong> rétablit les seuils habituels</li>
  <li>Le <strong>PMS</strong> (Documents et dossier de contrôle) reprend les règles, le matériel à nettoyer et les périodes d'épidémie. Cette vue demande l'exécution de <strong>sql/nettoyage_propositions_ludiques.sql</strong> ; sans lui, rien ne change</li>
</ul>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">📋 Registre et export</div>
<ul style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>Le registre liste les nettoyages des 7 à 62 derniers jours ; <strong>⬇ Exporter (12 mois)</strong> produit un fichier CSV</li>
  <li>Une ligne du registre <strong>ne se modifie pas</strong>. En cas d'erreur de clic, la personne qui l'a noté peut la retirer pendant <strong>15 minutes</strong> (bouton ✕) ; au-delà, seule la direction le peut</li>
  <li>Le bouton <strong>🍽️ Plan de maîtrise sanitaire</strong> ouvre le PMS, où la crèche choisie affiche son plan et son registre, et les exporte dans le PDF</li>
</ul>

<div style="background:var(--amber-lt);border-left:4px solid var(--amber);border-radius:0 8px 8px 0;padding:12px 16px;font-size:13px;color:#92400E">
  ⚠ Les lignes <strong>« chaque jour »</strong> ne passent pas à « à faire » le week-end. Le calendrier de fermeture de la crèche n'est pas pris en compte : un jour férié ou un pont peut donc afficher « à faire ».
</div>
`,

sauvegardes: `
<h3 style="font-family:'Syne',sans-serif;font-size:17px;font-weight:700;margin-bottom:16px">💾 Sauvegardes & restauration</h3>

<div style="background:var(--green-lt);border-left:4px solid var(--green);border-radius:0 8px 8px 0;padding:12px 16px;margin-bottom:20px;font-size:13px;color:#065F46">
  ✅ Vos données sont <strong>sauvegardées automatiquement</strong> dans Supabase à chaque action. Pas besoin d'appuyer sur Sauvegarder pour ne pas perdre vos données.
</div>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">🗂 Les 3 niveaux de sauvegarde</div>
<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:20px">
  <div style="border:1px solid var(--border);border-radius:8px;padding:12px 16px;font-size:13px">
    <strong>☁️ Supabase</strong> — automatique, en temps réel<br>
    <span style="color:var(--ink3)">Toutes vos données synchronisées dans le cloud à chaque modification. Accessible depuis n'importe quel appareil.</span>
  </div>
  <div style="border:1px solid var(--border);border-radius:8px;padding:12px 16px;font-size:13px">
    <strong>💻 Cache local</strong> — automatique, dans votre navigateur<br>
    <span style="color:var(--ink3)">Copie locale pour un chargement rapide, même en cas de connexion lente. Limité à 5 Mo.</span>
  </div>
  <div style="border:1px solid var(--border);border-radius:8px;padding:12px 16px;font-size:13px">
    <strong>📄 Export JSON</strong> — manuel, sur votre disque<br>
    <span style="color:var(--ink3)">Sauvegarde complète téléchargeable. Recommandé une fois par semaine.</span>
  </div>
</div>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">📥 Faire une sauvegarde manuelle</div>
<ol style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>Cliquez sur <strong>💾 Sauvegarder</strong> dans la barre du haut</li>
  <li>Un fichier <code style="background:var(--bg);padding:1px 6px;border-radius:4px">sauvegarde-[nom]-[date].json</code> est téléchargé</li>
  <li>Conservez-le dans un dossier dédié ou sur Google Drive / OneDrive</li>
</ol>

<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">📤 Restaurer une sauvegarde</div>
<ol style="font-size:13px;line-height:2;color:var(--ink2);padding-left:20px;margin-bottom:20px">
  <li>Cliquez sur <strong>📂 Restaurer</strong> dans la barre du haut</li>
  <li>Sélectionnez votre fichier JSON</li>
  <li>Confirmez — les données sont restaurées localement ET re-synchronisées vers Supabase</li>
</ol>

<div style="background:var(--red-lt);border-left:4px solid var(--red);border-radius:0 8px 8px 0;padding:12px 16px;font-size:13px;color:#991B1B;margin-bottom:20px">
  ⚠ Le bouton <strong>🗑 Reset</strong> supprime <em>toutes</em> les données locales sans possibilité d'annuler. Ne l'utilisez qu'en cas de problème grave, après avoir fait une sauvegarde.
</div>

<hr style="border:none;border-top:1px solid var(--border);margin:24px 0">
<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">❓ Questions fréquentes</div>

<details style="margin-bottom:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden">
  <summary style="padding:12px 16px;cursor:pointer;font-size:13px;font-weight:600;background:var(--bg)">Le statut affiche "⚠️ Hors ligne" — mes données sont-elles perdues ?</summary>
  <div style="padding:12px 16px;font-size:13px;color:var(--ink2);line-height:1.7">Non. Vos données sont conservées dans le cache local du navigateur. Dès que la connexion revient, l'app se re-synchronise automatiquement avec Supabase. Vous pouvez continuer à travailler en mode hors-ligne.</div>
</details>

<details style="margin-bottom:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden">
  <summary style="padding:12px 16px;cursor:pointer;font-size:13px;font-weight:600;background:var(--bg)">Puis-je utiliser l'app sur plusieurs appareils en même temps ?</summary>
  <div style="padding:12px 16px;font-size:13px;color:var(--ink2);line-height:1.7">Oui. Supabase synchronise les données entre tous les appareils. L'app se rafraîchit automatiquement toutes les 60 secondes pour récupérer les modifications faites depuis un autre appareil.</div>
</details>

<details style="margin-bottom:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden">
  <summary style="padding:12px 16px;cursor:pointer;font-size:13px;font-weight:600;background:var(--bg)">À quelle fréquence faire une sauvegarde JSON ?</summary>
  <div style="padding:12px 16px;font-size:13px;color:var(--ink2);line-height:1.7">Une fois par semaine est recommandé. Supabase conserve ses propres sauvegardes automatiques sur 7 jours, mais le fichier JSON vous garantit une copie indépendante sur votre propre disque.</div>
</details>

<hr style="border:none;border-top:1px solid var(--border);margin:24px 0">
<div style="font-weight:700;font-size:14px;margin-bottom:12px;color:var(--ink)">🏠 Navigation entre les applications</div>
<div style="font-size:13px;color:var(--ink2);line-height:1.7;margin-bottom:12px">
  Le réseau Koala Kids dispose de plusieurs applications complémentaires (stock, demandes, documents, suivi de l'enfant, familles et contrats…), toutes accessibles depuis le portail d'accueil. Les deux plus liées à celle-ci :
</div>
<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px">
  <div style="border:1px solid var(--border);border-radius:8px;padding:12px 16px;font-size:13px">
    <strong>📦 Stock pédagogique</strong> — cette application<br>
    <span style="color:var(--ink3)">Inventaire, commandes, fournisseurs, historique.</span>
  </div>
  <div style="border:1px solid var(--border);border-radius:8px;padding:12px 16px;font-size:13px">
    <strong>💬 Demandes RT</strong> — application complémentaire<br>
    <span style="color:var(--ink3)">Demandes terrain, incidents, présences, planning, directeurs/trices techniques, couches du jour qui alimentent le stock de couches.</span>
  </div>
</div>
<div style="font-size:13px;color:var(--ink2)">Utilisez le bouton <strong>Portail</strong> pour revenir au portail à tout moment.</div>`

};

function openNotice() {
  switchNoticeTab('inventaire', document.querySelector('.notice-tab'));
  document.getElementById('modal-notice').classList.add('open');
  if (window.innerWidth > 768) document.body.style.overflow = 'hidden';
}

function switchNoticeTab(tab, btn) {
  document.querySelectorAll('.notice-tab').forEach(b => {
    b.style.borderBottomColor = 'transparent';
    b.style.color = 'var(--ink3)';
  });
  if (btn) {
    btn.style.borderBottomColor = 'var(--accent)';
    btn.style.color = 'var(--accent)';
  }
  const content = document.getElementById('notice-content');
  if (content) content.innerHTML = NOTICE_CONTENT[tab] || '';
}


