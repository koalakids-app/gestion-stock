// Service Worker — Stocks Pédagogiques
// Stratégie ultra-simple : cache minimal, réseau prioritaire
const CACHE_NAME = 'stocks-v61';   // v61 : nouveau logo de l'Accès terrain (koala et liste cochée) ; v60 : écrans Pointage (bandeau orange « J'arrive / Je pars ») et Accès terrain (fond violet, aperçu des outils) différenciés ; v59 : alerte du dortoir avec son, vibration et notification persistante ; v58 : passage du dortoir noté sans scanner ; v57 : raccourcis délai et affichette QR du dortoir (Accès terrain) ; v56 : délai de surveillance du dortoir réglable ; v55 : alerte « passage manquant » du dortoir sur la tablette ; v54 : surveillance du dortoir par QR code (Accès terrain) ; v53 : onglet Accompagnement de la fiche enfant (renouvelle le cache des scripts) ; v52 : bouton « À faire » / « Fait » des nettoyages (Accès terrain) ; v51 : verrouillage des sessions par code image ouvertes depuis un QR de pièce, « ✓ Fait » direct (Accès terrain) ; v50 : Mes tâches du jour seules, plan complet derrière « Tout voir » ; v49 : bouton Actualiser l'application (Accès terrain) ; v48 : bouton « Tout voir » de Mes tâches du jour ; v47 : tableau de bord du pointage = seulement les tâches à faire ; v46 : mes tâches du jour = seulement celles à faire ; v45 : mes tâches du jour (Accès terrain) ; v44 : tâches du jour au pointage (tablette) ; v43 : copie du dossier de familiarisation ; v42 : copie du dossier vers l'autre crèche ; v41 : fiche enfant dans une autre crèche ; v40 : nettoyage du matériel des propositions ludiques et épidémies ; v39 : jour prévu des nettoyages (PMS) ; v38 : scripts, styles et bibliothèques hébergées servis depuis le cache puis mis à jour en arrière-plan (ouverture de Demandes plus rapide) ; v37 : supabase-js hébergé (vendor/), politique de sécurité de contenu, icône des notifications corrigée ; v36 : module Équipe regroupé dans Demandes (renouvelle le cache) ; v35 : mode kiosque connecté retiré ; v34 : anti pull-to-refresh ; v33 : pushsubscriptionchange (réabonnement push automatique)
const ASSETS_CACHE = CACHE_NAME + '-assets';   // renommé à chaque version : monter CACHE_NAME vide aussi ce cache

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(['./index.html', './manifest.json', './js/vaccinations.js']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME && k !== ASSETS_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  // Laisser passer TOUT sans interférer — réseau uniquement
  // Sauf index.html : cache en fallback si hors ligne
  const url = new URL(event.request.url);
  if (url.pathname.endsWith('index.html') || url.pathname === '/') {
    event.respondWith(
      fetch(event.request)
        .then(resp => {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
          return resp;
        })
        .catch(() => caches.match('./index.html'))
    );
  }
  /* Scripts, styles et bibliothèques du dépôt : servis tout de suite depuis le cache, puis relus
     en arrière-plan (la version à jour est utilisée au chargement suivant). Sans cela, chaque
     ouverture de Demandes revérifiait ses ~75 fichiers (2,7 Mo) auprès du serveur.
     Seulement même origine, GET, /js/ /css/ /vendor/ : jamais Supabase, jamais les pages HTML
     ni sw.js. Un fichier modifié peut donc servir une fois en version précédente après une mise
     en ligne ; une version majeure se force en montant CACHE_NAME ci-dessus. */
  if (event.request.method === 'GET' && url.origin === self.location.origin &&
      /\/(js|css|vendor)\/[^?]+\.(js|css|woff2?|json)$/.test(url.pathname)) {
    event.respondWith(
      caches.open(ASSETS_CACHE).then(cache =>
        cache.match(event.request).then(cached => {
          const maj = fetch(event.request).then(resp => {
            if (resp && resp.ok) cache.put(event.request, resp.clone());
            return resp;
          });
          if (cached) { maj.catch(() => {}); return cached; }
          return maj;
        })
      )
    );
  }
  // Tout le reste (Supabase, CDN, fonts, pages) : réseau direct sans interférence
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

// --- Notifications Push ---
self.addEventListener('push', event => {
  if (!event.data) return;

  let payload;
  try {
    payload = event.data.json();
  } catch (e) {
    payload = { title: 'Koala Kids', body: event.data.text() };
  }

  const options = {
    body: payload.body || '',
    icon: './icon-192.png',
    data: { url: payload.url || './demandes.html' },
    tag: payload.tag || 'koala-notif',
    renotify: true
  };
  // Alerte urgente (ex. dortoir : passage manquant) : son et vibration demandés, la notification reste affichée
  // jusqu'à ce qu'on la touche. Le son final dépend du canal de notification Android de l'appareil.
  if (payload.urgent) {
    options.silent = false;
    options.vibrate = [400, 200, 400, 200, 800];
    options.requireInteraction = true;
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || 'Koala Kids', options)
  );
});

// Le navigateur a renouvelé l'abonnement push : on le réenregistre sans attendre
// que la personne rouvre l'application (sinon la fonction reçoit des 410 et le supprime).
self.addEventListener('pushsubscriptionchange', event => {
  event.waitUntil((async () => {
    try {
      const old = event.oldSubscription;
      const key = old && old.options && old.options.applicationServerKey;
      const sub = event.newSubscription || await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key
      });
      // L'identité n'est pas connue du service worker : on prévient les pages ouvertes,
      // sinon checkNotifSubscription resynchronise à la prochaine ouverture.
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      clients.forEach(c => c.postMessage({ type: 'PUSH_SUB_CHANGED', subscription: sub && sub.toJSON() }));
    } catch (e) { /* resynchronisé à la prochaine ouverture de Demandes */ }
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || './demandes.html';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
      for (const client of clientList) {
        if (client.url.includes(targetUrl.replace('./', '')) && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
