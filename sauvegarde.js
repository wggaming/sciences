/* Sauvegarde du profil et de la progression (11/12/2026, Matthieu : « s'assurer qu'on ne perde pas la progression une fois qu'on a mis son prénom. Pouvoir enregistrer son profil »).
   MÊME FICHIER dans les 8 dépôts de jeux (tables-express = jeux.wagramconseil.fr, dictee, geographie, histoire, maths, francais, anglais, sciences) : le garder identique partout.

   Pourquoi : tout est gardé dans le navigateur (localStorage et cookies). Safari (iPhone, iPad, Mac) efface ces données après 7 jours sans visite,
   et rien ne passe d'une tablette à l'autre. Dès qu'un prénom est écrit (cookie wg_enfants), la progression part aussi sur le service des jeux
   (Cloudflare Worker dictee-ia, stockage KV CODES), sous un code de sauvegarde de 8 caractères (ex. K7PM-QX4R), affiché une fois et dans « 💾 Sauvegarde ».
   - Ce qui part : toutes les clés localStorage du site (étoiles, records, erreurs, profils, parties en cours, réglages) SAUF les codes d'achat, les paiements,
     l'identifiant d'appareil et les listes anti-répétition (EXCLU) ; plus les cookies partagés (PARTAGE : prénoms, enfant qui joue, classe, voix, série).
     Aucun nom de famille, aucun mail, aucune adresse IP gardée. Les codes d'achat ne voyagent pas avec la sauvegarde (plafond de 3 appareils intact).
   - Clés KV : s:<CODE> = partage, s:<CODE>:<site> = données du site ; effacées 400 jours après la dernière sauvegarde.
   - Synchronisation : à l'ouverture, la version la plus récente gagne (serveur ou appareil) ; si le serveur est plus récent, on l'applique et on recharge une fois.
     Envoi quand quelque chose a changé : au plus toutes les 2 minutes, et quand on quitte la page.
   - Le code est gardé dans le cookie de domaine wg_sauve (tous les jeux) et dans localStorage. S'il est perdu, on le retape dans « 💾 Sauvegarde ».
   API : window.WGSauve.ouvrir() ouvre la fenêtre (bouton ajouté seul dans la barre nav.wg-jeux ; Tables Express et les matières l'appellent depuis « Qui joue ? »). */
(function () {
  'use strict';
  if (window.WGSauve) return;
  var SERVICE = 'https://dictee-ia.wagramconseil15.workers.dev';
  var SITE = (location.hostname.split('.')[0] || 'local').toLowerCase().replace(/[^a-z]/g, '').slice(0, 20) || 'local';
  var ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // ni I, L, O, 0, 1 (confusions)
  var PARTAGE = ['wg_enfants', 'wg_enfant', 'wg_classe', 'wg_maitre', 'wg_serie', 'wg_sans_prenom'];
  var EXCLU = /^wg-sauve|^wg-vu|(^|[-._])(codes?|paiement|unlock|appareil)(@|$)|^wg_appareil$|install|visite|^wg-c-wg_(codes|appareil|sauve)/;
  var META = 'wg-sauve', DELAI = 2 * 60 * 1000;
  var track = function (n) { try { if (window.track) window.track(n); } catch (e) {} };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /* ---------- cookies et stockage ---------- */
  function lireCookie(n) { try { var m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : ''; } catch (e) { return ''; } }
  function poserCookie(n, v) {
    try { var dom = /(^|\.)wagramconseil\.fr$/.test(location.hostname) ? '; domain=.wagramconseil.fr' : '';
      document.cookie = n + '=' + encodeURIComponent(v) + dom + '; path=/; ' + (v === '' ? 'max-age=0' : 'max-age=31536000') + '; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); } catch (e) {}
  }
  function lire(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function ecrire(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function meta() { return lire(META, null) || {}; }
  function propre(c) { c = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 8 && c.split('').every(function (x) { return ALPHA.indexOf(x) >= 0; }) ? c : ''; }
  function joli(c) { return c ? c.slice(0, 4) + '-' + c.slice(4) : ''; }
  function cle() { return propre(lireCookie('wg_sauve')) || propre(lire('wg-sauve-cle', '')); }
  function poserCle(c) { poserCookie('wg_sauve', c); if (c) ecrire('wg-sauve-cle', c); else try { localStorage.removeItem('wg-sauve-cle'); } catch (e) {} }
  function nouvelleCle() { var b = new Uint8Array(8), s = ''; crypto.getRandomValues(b); for (var i = 0; i < 8; i++) s += ALPHA[b[i] % ALPHA.length]; return s; }

  /* ---------- ce qu'on sauvegarde ---------- */
  function donneesSite() {
    var o = {}, ks = [];
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && !EXCLU.test(k)) ks.push(k); } } catch (e) {}
    ks.sort().forEach(function (k) { o[k] = localStorage.getItem(k); });
    return o;
  }
  function donneesPartage() { var o = {}; PARTAGE.forEach(function (k) { var v = lireCookie(k); if (v) o[k] = v; }); return o; }
  function empreinte(o) { var s = JSON.stringify(o), h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + '.' + s.length; }
  function prenoms() {
    return lireCookie('wg_enfants').split('|').map(function (x) { return (x.split('~')[1] || '').trim(); }).filter(function (n) { return n && n !== 'Moi'; });
  }
  function appliquerSite(d) {
    try {
      var del = [];
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && !EXCLU.test(k)) del.push(k); }
      del.forEach(function (k) { localStorage.removeItem(k); });
      Object.keys(d || {}).forEach(function (k) { if (!EXCLU.test(k) && typeof d[k] === 'string') localStorage.setItem(k, d[k]); });
    } catch (e) {}
  }
  function appliquerPartage(d) { PARTAGE.forEach(function (k) { if (d && typeof d[k] === 'string') poserCookie(k, d[k]); }); }

  /* ---------- service ---------- */
  function appeler(corps, garder) {
    var b = JSON.stringify(corps);
    /* text/plain : pas de requête préalable CORS, et keepalive marche quand on quitte la page (64 Ko au plus) */
    return fetch(SERVICE, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: b, keepalive: !!garder && b.length < 60000 })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (!d || d.erreur) throw new Error(d && d.erreur || 'serveur'); return d; });
  }

  /* L'état local : changé depuis la dernière synchronisation (avec ce code) → daté de maintenant. */
  function etat() {
    var m = meta(), c = cle(), s = donneesSite(), p = donneesPartage(), es = empreinte(s), ep = empreinte(p), memeCle = m.cle === c, maintenant = Date.now();
    return { m: m, c: c, s: s, p: p, es: es, ep: ep,
      ts: memeCle ? (es === m.es ? m.ts || 0 : maintenant) : 0,
      tp: memeCle ? (ep === m.ep ? m.tp || 0 : maintenant) : 0,
      changeS: !memeCle || es !== m.es, changeP: !memeCle || ep !== m.ep };
  }

  var enCours = false;
  function pousser(garder, forcer) {
    var c = cle(); if (!c || enCours) return Promise.resolve(false);
    var e = etat(), m = e.m, vieux = Date.now() - (m.tpEnvoi || 0) > 7 * 864e5; // le partage est renvoyé au moins une fois par semaine : il garde la sauvegarde en vie
    if (!forcer && !e.changeS && !e.changeP && !vieux) return Promise.resolve(false);
    if (!forcer && !garder && Date.now() - (m.envoi || 0) < DELAI) return Promise.resolve(false);
    var corps = { action: 'sauver', cle: c, site: SITE };
    if (e.changeS || forcer) { corps.d = e.s; corps.t = e.ts || Date.now(); }
    if (e.changeP || forcer || vieux) { corps.p = e.p; corps.tp = e.tp || Date.now(); }
    enCours = true;
    return appeler(corps, garder).then(function () {
      enCours = false;
      var n = meta(); n.cle = c; n.envoi = Date.now();
      if (corps.d) { n.es = e.es; n.ts = corps.t; }
      if (corps.p) { n.ep = e.ep; n.tp = corps.tp; n.tpEnvoi = Date.now(); }
      ecrire(META, n); return true;
    }, function () { enCours = false; return false; });
  }

  /* À l'ouverture : la version la plus récente gagne. */
  function synchroniser() {
    var c = cle(); if (!c) return Promise.resolve();
    return appeler({ action: 'charger', cle: c, site: SITE }).then(function (r) {
      var e = etat(), n = e.m, recharger = false;
      if (r.site && r.site.d && (+r.site.t || 0) > e.ts && empreinte(r.site.d) !== e.es) { appliquerSite(r.site.d); recharger = true; }
      if (r.partage && r.partage.d && (+r.partage.t || 0) > e.tp && empreinte(r.partage.d) !== e.ep) { appliquerPartage(r.partage.d); recharger = true; }
      if (recharger) {
        n = meta(); n.cle = c; n.es = empreinte(donneesSite()); n.ts = r.site ? +r.site.t || 0 : 0; n.ep = empreinte(donneesPartage()); n.tp = r.partage ? +r.partage.t || 0 : 0; n.tpEnvoi = Date.now(); ecrire(META, n);
        var g = 'wg-sauve-recharge-' + c;
        try { if (!sessionStorage.getItem(g)) { sessionStorage.setItem(g, '1'); track('sauve-recuperee-auto'); location.reload(); return; } } catch (x) {}
      }
      return pousser(false, false);
    }, function () {});
  }

  /* Dès qu'un prénom existe : on crée le code et on le montre une fois. */
  function demarrer() {
    if (cle() || lireCookie('wg_sauve_non') === '1' || !prenoms().length) return;
    var c = nouvelleCle(); poserCle(c);
    pousser(false, true).then(function (ok) {
      if (!ok) return;
      track('sauve-creee');
      if (lireCookie('wg_sauve_vu') !== c) bandeau(c);
    });
  }

  /* ---------- affichage ---------- */
  var css = '.wgs-fond{position:fixed;inset:0;z-index:9999;background:#0007;display:flex;align-items:center;justify-content:center;padding:16px}' +
    '.wgs-carte{background:#fff;color:#1b2150;border-radius:22px;padding:20px;max-width:380px;width:100%;max-height:90vh;overflow:auto;box-shadow:0 20px 60px #0005;font:16px/1.4 system-ui,-apple-system,sans-serif;text-align:left}' +
    '.wgs-carte h2{margin:0 0 8px;font-size:22px;line-height:1.2}.wgs-carte p{margin:8px 0}.wgs-petit{font-size:14px;color:#556}' +
    '.wgs-code{display:block;font:800 30px/1.2 ui-monospace,Menlo,monospace;letter-spacing:3px;text-align:center;background:#fff4cc;border-radius:14px;padding:10px;margin:10px 0;user-select:all;-webkit-user-select:all}' +
    '.wgs-b{font:800 17px/1.1 system-ui,-apple-system,sans-serif;border:0;cursor:pointer;border-radius:14px;padding:12px 14px;background:#eef0ff;color:#1b2150;box-shadow:0 3px 0 #ccd}.wgs-b.wgs-main{background:#ffc83d}' +
    '.wgs-l{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.wgs-l .wgs-b{flex:1}' +
    '.wgs-f{display:flex;gap:8px;margin:8px 0}.wgs-f input{flex:1;min-width:0;font:800 20px ui-monospace,Menlo,monospace;letter-spacing:2px;text-transform:uppercase;padding:10px;border-radius:12px;border:2px solid #ccd;color:#1b2150;background:#fff}' +
    '.wgs-lien{background:none;border:0;color:#556;text-decoration:underline;font:600 14px system-ui,-apple-system,sans-serif;cursor:pointer;padding:6px 0}.wgs-err{color:#b3261e;font-weight:700}.wgs-ok{color:#1d7a46;font-weight:700}' +
    '.wgs-bandeau{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:9998;width:calc(100% - 24px);max-width:420px;background:#fff;color:#1b2150;border-radius:18px;padding:14px 16px;box-shadow:0 10px 40px #0004;font:15px/1.4 system-ui,-apple-system,sans-serif}' +
    '.wgs-bandeau b.wgs-c{font:800 20px ui-monospace,Menlo,monospace;letter-spacing:2px;background:#fff4cc;border-radius:8px;padding:2px 8px;white-space:nowrap}' +
    '@media (prefers-color-scheme:dark){.wgs-carte,.wgs-bandeau{background:#1e2240;color:#eef}.wgs-petit,.wgs-lien{color:#aab}.wgs-code,.wgs-bandeau b.wgs-c{background:#4a3d00;color:#fff}.wgs-b{background:#2c3160;color:#eef;box-shadow:0 3px 0 #111}.wgs-b.wgs-main{background:#ffc83d;color:#1b2150}.wgs-f input{background:#14172e;color:#fff;border-color:#445}}';
  function style() { if (document.getElementById('wgs-css')) return; var s = document.createElement('style'); s.id = 'wgs-css'; s.textContent = css; document.head.appendChild(s); }
  function copier(c, el) {
    var fait = function () { if (el) { el.textContent = 'Copié ✓'; setTimeout(function () { el.textContent = 'Copier le code'; }, 2000); } };
    try { navigator.clipboard.writeText(joli(c)).then(fait, fait); } catch (e) { fait(); }
    track('sauve-copie');
  }

  function bandeau(c) {
    style();
    var b = document.createElement('div'); b.className = 'wgs-bandeau'; b.setAttribute('role', 'status');
    b.innerHTML = '<p style="margin:0 0 6px"><b>💾 Ta progression est sauvegardée.</b></p>' +
      '<p style="margin:0 0 6px">Code de sauvegarde : <b class="wgs-c">' + joli(c) + '</b></p>' +
      '<p class="wgs-petit" style="margin:0 0 8px">À noter ou à prendre en photo : ce code permet de retrouver le profil et la progression sur une autre tablette, ou si le navigateur les efface.</p>' +
      '<div class="wgs-l" style="margin:0"><button class="wgs-b" type="button" data-a="copier">Copier le code</button><button class="wgs-b wgs-main" type="button" data-a="ok">C\'est noté</button></div>';
    b.querySelector('[data-a=copier]').addEventListener('click', function () { copier(c, this); });
    b.querySelector('[data-a=ok]').addEventListener('click', function () { poserCookie('wg_sauve_vu', c); track('sauve-note'); b.remove(); });
    document.body.appendChild(b);
  }

  function ouvrir() {
    style(); track('sauve-ouvre');
    var c = cle(), noms = prenoms(), refus = lireCookie('wg_sauve_non') === '1';
    var f = document.createElement('div'); f.className = 'wgs-fond'; f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true');
    var haut = c
      ? '<p>' + (noms.length ? 'Profil' + (noms.length > 1 ? 's' : '') + ' : <b>' + esc(noms.join(', ')) + '</b>. ' : '') + 'La progression est sauvegardée sous ce code :</p><span class="wgs-code">' + joli(c) + '</span>' +
        '<div class="wgs-l"><button class="wgs-b" type="button" data-a="copier">Copier le code</button></div>' +
        '<p class="wgs-petit">Sur une autre tablette ou un autre téléphone, ouvre un de nos jeux, touche «\u00a0💾 Sauvegarde\u00a0» et écris ce code.</p>'
      : noms.length && refus
        ? '<p>La sauvegarde est arrêtée sur cet appareil.</p><div class="wgs-l"><button class="wgs-b wgs-main" type="button" data-a="reprendre">Sauvegarder ma progression</button></div>'
        : '<p>La sauvegarde démarre dès que tu as écrit ton prénom dans un jeu.</p>';
    f.innerHTML = '<div class="wgs-carte"><h2>💾 Sauvegarde</h2>' + haut +
      '<h3 style="margin:14px 0 4px;font-size:17px">Retrouver une progression</h3><p class="wgs-petit" style="margin:0">Tu as un code de sauvegarde ? Écris-le ici.</p>' +
      '<form class="wgs-f"><input name="c" maxlength="9" placeholder="XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Code de sauvegarde"><button class="wgs-b wgs-main" type="submit">Récupérer</button></form>' +
      '<p class="wgs-msg" aria-live="polite"></p>' +
      (c ? '<button class="wgs-lien" type="button" data-a="effacer">Supprimer la sauvegarde</button><br>' : '') +
      '<button class="wgs-lien" type="button" data-a="fermer">Fermer</button></div>';
    var msg = f.querySelector('.wgs-msg');
    var dire = function (t, ok) { msg.className = 'wgs-msg ' + (ok ? 'wgs-ok' : 'wgs-err'); msg.textContent = t; };
    var fermer = function () { f.remove(); };
    f.addEventListener('click', function (e) { if (e.target === f) fermer(); });
    f.querySelector('[data-a=fermer]').addEventListener('click', fermer);
    var bc = f.querySelector('[data-a=copier]'); if (bc) bc.addEventListener('click', function () { copier(c, bc); });
    var br = f.querySelector('[data-a=reprendre]'); if (br) br.addEventListener('click', function () { poserCookie('wg_sauve_non', ''); fermer(); demarrer(); });
    var be = f.querySelector('[data-a=effacer]'); if (be) be.addEventListener('click', function () {
      if (be.getAttribute('data-ok') !== '1') { be.setAttribute('data-ok', '1'); be.textContent = 'Toucher encore pour confirmer : la sauvegarde en ligne sera supprimée (la progression reste sur cet appareil)'; return; }
      appeler({ action: 'effacer', cle: c }).then(function () {
        poserCle(''); poserCookie('wg_sauve_non', '1'); try { localStorage.removeItem(META); } catch (e) {} track('sauve-effacee'); fermer();
      }, function () { dire('Le service ne répond pas. Réessaie dans un instant.'); });
    });
    f.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      var n = propre(this.c.value);
      if (!n) return dire('Un code de sauvegarde a 8 lettres et chiffres, par exemple K7PM-QX4R.');
      if (n === c) return dire('C\'est déjà le code de cet appareil.', true);
      dire('Je cherche…', true);
      appeler({ action: 'charger', cle: n, site: SITE }).then(function (r) {
        if (!r.existe) return dire('Ce code de sauvegarde n\'existe pas. Vérifie les lettres et les chiffres.');
        if (r.site && r.site.d) appliquerSite(r.site.d);
        if (r.partage && r.partage.d) appliquerPartage(r.partage.d);
        poserCle(n); poserCookie('wg_sauve_non', ''); poserCookie('wg_sauve_vu', n);
        var m = { cle: n, es: empreinte(donneesSite()), ts: r.site ? +r.site.t || 0 : 0, ep: empreinte(donneesPartage()), tp: r.partage ? +r.partage.t || 0 : 0, tpEnvoi: Date.now() };
        ecrire(META, m); track('sauve-recuperee');
        dire('Progression retrouvée ✓', true);
        setTimeout(function () { location.reload(); }, 700);
      }, function () { dire('Le service ne répond pas. Réessaie dans un instant.'); });
    });
    document.body.appendChild(f);
    var champ = f.querySelector('input'); if (!c && champ) try { champ.focus({ preventScroll: true }); } catch (e) {}
  }

  /* Bouton dans la barre commune des jeux, s'il y en a une sur la page. */
  function boutonBarre() {
    var nav = document.querySelector('nav.wg-jeux'); if (!nav || nav.querySelector('[data-wg=sauve]')) return;
    var a = document.createElement('a'); a.href = '#sauvegarde'; a.setAttribute('data-wg', 'sauve');
    a.innerHTML = '💾<span class="wg-l"> Sauvegarde</span>'; a.setAttribute('aria-label', 'Sauvegarde de la progression');
    a.addEventListener('click', function (e) { e.preventDefault(); ouvrir(); });
    nav.appendChild(a);
  }

  window.WGSauve = { ouvrir: ouvrir, cle: cle, pousser: pousser };

  function lancer() {
    boutonBarre();
    if (location.hash === '#sauvegarde' || /[?&]sauvegarde\b/.test(location.search)) ouvrir(); // lien direct : …/?sauvegarde
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {} // Chrome, Android : demande à ne pas effacer
    if (cle()) poserCle(cle()); // réécrit le cookie à chaque visite (Safari limite à 7 jours les cookies posés en JavaScript)
    synchroniser().then(demarrer);
    setInterval(function () { if (cle()) pousser(false, false); else demarrer(); }, 20000);
    var partir = function () { if (cle()) pousser(true, false); };
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') partir(); });
    window.addEventListener('pagehide', partir);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', lancer); else lancer();
})();
