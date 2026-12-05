/* ============================================================================
   LUDOTHÈQUE : anonymiser les visages des photos d'ambiance (préfixe `anon`)
   ----------------------------------------------------------------------------
   Circuit fermé : détection dans le navigateur avec vendor/face-api (aucune photo
   envoyée à l'extérieur). Un émoji est posé sur chaque visage ; l'équipe contrôle
   (déplacer, agrandir, changer, ajouter un oubli, retirer). Seule l'image
   anonymisée est enregistrée : l'original n'est jamais envoyé.
   Utilisé par ludotheque.js : anonOuvrir([File|url]) → Promise<File[]|null>.
   ============================================================================ */
(function () {
  var DOSSIER = 'vendor/face-api/';
  var EMO = ['🐨', '😊', '🐻', '🐼', '🦊', '🐰', '🐥', '🌟', '🌈', '🌻', '🦄', '🐸', '🐱'];
  var MAX = 1600;
  var lib = null;
  var A = null; // état de la session en cours

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function script(src) {
    return new Promise(function (ok, ko) {
      var s = document.createElement('script'); s.src = src; s.onload = ok;
      s.onerror = function () { ko(new Error('chargement impossible : ' + src)); };
      document.head.appendChild(s);
    });
  }
  function delai(p, ms, msg) {
    return new Promise(function (ok, ko) {
      var t = setTimeout(function () { ko(new Error(msg)); }, ms);
      p.then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); ko(e); });
    });
  }
  async function moteur() {
    if (lib) return lib;
    await delai((async function () {
      if (typeof faceapi === 'undefined') await script(DOSSIER + 'face-api.js');
      try { await faceapi.tf.ready(); } catch (e) { console.warn('[anon] WebGL indisponible, repli processeur', e); }
      if (!faceapi.tf.getBackend()) { await faceapi.tf.setBackend('cpu'); await faceapi.tf.ready(); }
      await faceapi.nets.tinyFaceDetector.loadFromUri(DOSSIER + 'models');
    })(), 120000, 'le moteur de détection ne s’est pas chargé');
    lib = faceapi;
    return lib;
  }
  function charger(src) {
    return new Promise(function (ok, ko) {
      var im = new Image();
      if (typeof src === 'string') im.crossOrigin = 'anonymous';
      var url = typeof src === 'string' ? src : URL.createObjectURL(src);
      var t = setTimeout(function () { ko(new Error('photo trop longue à charger')); }, 30000);
      im.onload = function () { clearTimeout(t); if (typeof src !== 'string') URL.revokeObjectURL(url); ok(im); };
      im.onerror = function () { clearTimeout(t); ko(new Error('photo illisible')); };
      im.src = url;
    });
  }
  function reduire(im) {
    var w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, MAX / Math.max(w, h));
    var cv = document.createElement('canvas');
    cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
    return cv;
  }

  /* ---------- Session ---------- */
  window.anonOuvrir = function (sources) {
    return new Promise(function (resolve) {
      A = { items: [], cur: 0, sel: null, ajout: false, resolve: resolve, pret: false, moteurOk: true };
      $('anon-ok').checked = false;
      $('anon-fond').classList.add('on');
      document.body.style.overflow = 'hidden';
      traiter(sources);
      rendre();
    });
  };

  async function traiter(sources) {
    var session = A;
    var det = null;
    try { det = await moteur(); } catch (e) { console.warn('[anon]', e); if (A === session) A.moteurOk = false; }
    for (var i = 0; i < sources.length; i++) {
      if (A !== session) return;
      var src = sources[i];
      statut('Analyse de la photo ' + (i + 1) + ' / ' + sources.length + '…');
      var it = { cv: null, emojis: [], verifiee: false, auto: 0, nom: (src && src.name) || 'photo.jpg' };
      try {
        var im = await charger(src);
        it.cv = reduire(im);
        if (det) {
          var r = await delai(det.detectAllFaces(it.cv, new det.TinyFaceDetectorOptions({ inputSize: 608, scoreThreshold: 0.4 })), 90000, 'analyse trop longue');
          var W = it.cv.width, H = it.cv.height;
          it.emojis = r.map(function (d, j) {
            var b = d.box;
            return { x: (b.x + b.width / 2) / W * 100, y: (b.y + b.height / 2) / H * 100, s: Math.max(8, Math.min(40, b.width / W * 100 * 1.4)), e: EMO[j % EMO.length] };
          });
          it.auto = it.emojis.length;
        }
      } catch (e) {
        console.warn('[anon] photo ' + (i + 1), e);
        if (!it.cv) { if (typeof showNotif === 'function') showNotif('⚠ Photo illisible, ignorée : ' + it.nom); continue; }
        it.erreur = true;
      }
      A.items.push(it);
      if (A.items.length === 1) { A.cur = 0; A.items[0].verifiee = true; }
      rendre();
    }
    A.pret = true;
    if (!A.items.length) { fermer(null); return; }
    rendre();
  }
  function statut(t) { var el = $('anon-chargement'); if (el) { el.textContent = t; } }

  function fermer(res) {
    var r = A && A.resolve; A = null;
    $('anon-fond').classList.remove('on');
    if (!document.querySelector('.modal-overlay.open')) document.body.style.overflow = '';
    else if (window.innerWidth > 768) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    if (r) r(res);
  }

  /* ---------- Affichage ---------- */
  function rendre() {
    if (!A) return;
    var it = A.items[A.cur];
    var charg = $('anon-chargement'), corps = $('anon-corps');
    charg.style.display = it ? 'none' : 'block';
    corps.style.display = it ? '' : 'none';
    if (!it) { if (!A.items.length) charg.textContent = 'Chargement du moteur de détection…'; majBoutons(); return; }

    var sc = $('anon-scene');
    sc.innerHTML = '';
    sc.appendChild(it.cv);
    sc.className = 'anon-scene' + (A.ajout ? ' ajout' : '');
    var larg = sc.clientWidth || 600;
    it.emojis.forEach(function (m, i) {
      var d = document.createElement('div');
      d.className = 'anon-emo' + (A.sel === i ? ' sel' : '');
      d.style.left = m.x + '%'; d.style.top = m.y + '%'; d.style.width = m.s + '%'; d.style.aspectRatio = '1';
      d.style.fontSize = (larg * m.s / 100 * 0.82) + 'px';
      d.textContent = m.e;
      d.addEventListener('pointerdown', function (ev) { debut(ev, i); });
      sc.appendChild(d);
    });
    $('anon-num').textContent = (A.cur + 1) + ' / ' + A.items.length;
    $('anon-nb').textContent = it.emojis.length;
    $('anon-liste').innerHTML = it.emojis.length
      ? it.emojis.map(function (m, i) {
        return '<div class="anon-ligne' + (A.sel === i ? ' sel' : '') + '" data-i="' + i + '"><span class="e">' + m.e + '</span><b>Visage ' + (i + 1) + '</b><button type="button" data-suppr="' + i + '" title="Retirer">🗑</button></div>';
      }).join('')
      : '<div class="anon-vide">Aucun visage masqué sur cette photo.</div>';
    var cur = A.sel != null ? it.emojis[A.sel] : null;
    $('anon-palette').innerHTML = EMO.map(function (e) {
      return '<button type="button" data-emo="' + e + '" class="' + (cur && cur.e === e ? 'on' : '') + '"' + (cur ? '' : ' disabled') + '>' + e + '</button>';
    }).join('');
    $('anon-taille').disabled = !cur; $('anon-suppr').disabled = !cur;
    if (cur) $('anon-taille').value = cur.s;

    var n = it.emojis.length, message, cls = 'ok';
    if (!A.moteurOk) { cls = 'warn'; message = '⚠️ La détection automatique n’a pas pu démarrer sur cet appareil. Ajoutez un émoji sur chaque visage avec « Ajouter un visage ».'; }
    else if (it.erreur) { cls = 'warn'; message = '⚠️ L’analyse de cette photo a échoué. Ajoutez les émojis à la main.'; }
    else if (n === 0) { cls = 'warn'; message = '⚠️ Aucun visage détecté. Si un enfant est visible (de profil, petit, caché…), ajoutez un émoji.'; }
    else message = (it.auto ? '✅ ' + it.auto + ' visage' + (it.auto > 1 ? 's' : '') + ' détecté' + (it.auto > 1 ? 's' : '') + ' automatiquement. ' : '') + 'Vérifiez qu’aucun visage n’est resté visible (de profil, petit, caché, bébé…).';
    $('anon-etat').className = 'anon-etat ' + cls;
    $('anon-etat').innerHTML = '<span>' + message + '</span>';
    $('anon-legende').textContent = A.ajout ? 'Touchez la photo à l’endroit du visage à masquer.' : 'Touchez un émoji pour le sélectionner, glissez-le pour le déplacer.';
    $('anon-b-ajout').className = 'anon-btn' + (A.ajout ? ' on' : '');
    $('anon-photos').innerHTML = A.items.map(function (q, i) {
      return '<div class="anon-vig' + (i === A.cur ? ' sel' : '') + '" data-v="' + i + '"><div class="im"></div><div class="st ' + (q.verifiee ? 'ok' : 'ko') + '">' + (q.verifiee ? '✓ vérifiée' : '⚠ à vérifier') + '</div></div>';
    }).join('');
    var ims = $('anon-photos').querySelectorAll('.im');
    A.items.forEach(function (q, i) { ims[i].style.backgroundImage = 'url(' + q.cv.toDataURL('image/jpeg', 0.4) + ')'; });
    $('anon-photos').style.display = A.items.length > 1 ? '' : 'none';
    majBoutons();
  }
  function majBoutons() {
    if (!A) return;
    $('anon-enreg').disabled = !(A.pret && $('anon-ok').checked && A.items.every(function (q) { return q.verifiee; }));
  }

  /* ---------- Gestes ---------- */
  function debut(ev, i) {
    ev.preventDefault(); ev.stopPropagation();
    A.sel = i; A.ajout = false;
    var sc = $('anon-scene'), m = A.items[A.cur].emojis[i];
    function move(e) {
      var r = sc.getBoundingClientRect();
      m.x = Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100));
      m.y = Math.max(0, Math.min(100, (e.clientY - r.top) / r.height * 100));
      var el = sc.querySelectorAll('.anon-emo')[i];
      if (el) { el.style.left = m.x + '%'; el.style.top = m.y + '%'; }
    }
    function fin() { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', fin); rendre(); }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', fin);
    rendre();
  }

  /* ---------- Image finale ---------- */
  function fabriquer(it) {
    return new Promise(function (ok, ko) {
      var cv = document.createElement('canvas'); cv.width = it.cv.width; cv.height = it.cv.height;
      var c = cv.getContext('2d'); c.drawImage(it.cv, 0, 0);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      it.emojis.forEach(function (m) {
        var px = cv.width * m.s / 100 * 0.82;
        c.font = px + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
        c.fillText(m.e, cv.width * m.x / 100, cv.height * m.y / 100 + px * 0.06);
      });
      cv.toBlob(function (b) {
        if (!b) return ko(new Error('image non créée'));
        var base = String(it.nom || 'photo').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '') || 'photo';
        ok(new File([b], base + '-anonyme.jpg', { type: 'image/jpeg' }));
      }, 'image/jpeg', 0.86);
    });
  }

  /* ---------- Branchements (une fois) ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    var fond = $('anon-fond'); if (!fond) return;
    $('anon-scene').addEventListener('pointerdown', function (e) {
      if (!A || !A.ajout || e.target.closest('.anon-emo')) return;
      var r = $('anon-scene').getBoundingClientRect(), em = A.items[A.cur].emojis;
      em.push({ x: (e.clientX - r.left) / r.width * 100, y: (e.clientY - r.top) / r.height * 100, s: 14, e: EMO[em.length % EMO.length] });
      A.sel = em.length - 1; A.ajout = false; rendre();
    });
    $('anon-liste').addEventListener('click', function (e) {
      if (!A) return;
      var s = e.target.closest('[data-suppr]');
      if (s) { A.items[A.cur].emojis.splice(+s.dataset.suppr, 1); A.sel = null; rendre(); return; }
      var l = e.target.closest('[data-i]'); if (l) { A.sel = +l.dataset.i; A.ajout = false; rendre(); }
    });
    $('anon-palette').addEventListener('click', function (e) {
      var b = e.target.closest('[data-emo]'); if (!A || !b || A.sel == null) return;
      A.items[A.cur].emojis[A.sel].e = b.dataset.emo; rendre();
    });
    $('anon-taille').addEventListener('input', function () {
      if (!A || A.sel == null) return;
      A.items[A.cur].emojis[A.sel].s = +this.value; rendre();
    });
    $('anon-suppr').addEventListener('click', function () {
      if (!A || A.sel == null) return;
      A.items[A.cur].emojis.splice(A.sel, 1); A.sel = null; rendre();
    });
    $('anon-b-ajout').addEventListener('click', function () { if (!A) return; A.ajout = !A.ajout; A.sel = null; rendre(); });
    var orig = $('anon-b-orig');
    function o(on) { $('anon-scene').classList.toggle('original', on); }
    orig.addEventListener('pointerdown', function (e) { e.preventDefault(); o(true); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { orig.addEventListener(n, function () { o(false); }); });
    $('anon-photos').addEventListener('click', function (e) {
      var v = e.target.closest('[data-v]'); if (!A || !v) return;
      A.cur = +v.dataset.v; A.sel = null; A.ajout = false; A.items[A.cur].verifiee = true; rendre();
    });
    $('anon-ok').addEventListener('change', majBoutons);
    $('anon-annuler').addEventListener('click', function () { fermer(null); });
    $('anon-enreg').addEventListener('click', async function () {
      if (!A || this.disabled) return;
      this.disabled = true; this.textContent = '⏳ Création…';
      try {
        var out = [];
        for (var i = 0; i < A.items.length; i++) out.push(await fabriquer(A.items[i]));
        fermer(out);
      } catch (e) {
        console.error('[anon]', e);
        if (typeof showNotif === 'function') showNotif('⚠ Impossible de créer l’image : ' + e.message);
      }
      this.textContent = '✨ Enregistrer les photos anonymisées';
      majBoutons();
    });
    window.addEventListener('resize', rendre);
    // Échap : ferme cette fenêtre seulement (pas la proposition dessous)
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && A) { e.stopImmediatePropagation(); e.preventDefault(); fermer(null); }
    }, true);
  });
})();
