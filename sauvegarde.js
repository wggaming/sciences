/* Sauvegarde du profil et de la progression (11/12/2026, Matthieu : « s'assurer qu'on ne perde pas la progression une fois qu'on a mis son prénom. Pouvoir enregistrer son profil »).
   MÊME FICHIER dans les 8 dépôts de jeux (tables-express = jeux.wagramconseil.fr, dictee, geographie, histoire, maths, francais, anglais, sciences) : le garder identique partout.

   Pourquoi : tout est gardé dans le navigateur (localStorage et cookies). Safari (iPhone, iPad, Mac) efface ces données après 7 jours sans visite,
   et rien ne passe d'une tablette à l'autre. Dès qu'un prénom est écrit (cookie wg_enfants), la progression part aussi sur le service des jeux
   (Cloudflare Worker dictee-ia, stockage KV CODES), sous un code de sauvegarde de 8 caractères (ex. K7PM-QX4R), affiché une fois et dans « 💾 Sauvegarde ».
   - Ce qui part : toutes les clés localStorage du site (étoiles, records, erreurs, profils, parties en cours, réglages) SAUF les codes d'achat, les paiements,
     l'identifiant d'appareil et les listes anti-répétition (EXCLU) ; plus les cookies partagés (PARTAGE : prénoms, enfant qui joue, classe, voix, série).
     Aucun nom de famille, aucun mail, aucune adresse IP gardée. 28/12 (Matthieu, « un papa veut passer du téléphone à la tablette ») : les codes d'achat
     suivent aussi le compte (champ pass) ; chaque appareil les fait vérifier avant de les garder, le plafond de 3 appareils reste donc appliqué.
   - Clés KV : s:<CODE> = partage, s:<CODE>:<site> = données du site ; effacées 400 jours après la dernière sauvegarde.
   - Synchronisation : à l'ouverture et avant chaque envoi, on FUSIONNE le serveur et l'appareil (13/12, voir « fusion ») ; si la fusion change l'appareil, on recharge une fois.
     Envoi quand quelque chose a changé : au plus toutes les 2 minutes, et quand on quitte la page.
   - Le code est gardé dans le cookie de domaine wg_sauve (tous les jeux) et dans localStorage. S'il est perdu, on le retape dans « 💾 Sauvegarde ».
   11/12 (Matthieu, « code + mail du parent facultatif ») : présenté comme « 👤 Mon compte » ; un parent peut donner son mail (envoi du code par le script Google
   via le Worker, renvoi si « Code perdu ? »). Le mail n'est jamais renvoyé en clair à la page (seulement masqué, wg-sauve-mail).
   API : window.WGSauve.ouvrir() ouvre la fenêtre (bouton ajouté seul dans la barre nav.wg-jeux ; Tables Express et les matières l'appellent depuis « Qui joue ? »). */
(function () {
  'use strict';
  if (window.WGSauve) return;
  var SERVICE = 'https://dictee-ia.wagramconseil15.workers.dev';
  var SITE = (location.hostname.split('.')[0] || 'local').toLowerCase().replace(/[^a-z]/g, '').slice(0, 20) || 'local';
  var ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // ni I, L, O, 0, 1 (confusions)
  var PARTAGE = ['wg_enfants', 'wg_enfant', 'wg_classe', 'wg_maitre', 'wg_serie', 'wg_sans_prenom', 'wg_enfants_x', 'wg_hors_stats']; // wg_enfants_x = profils supprimés
  var EXCLU = /^wg-sauve|^wg-vu|(^|[-._])(codes?|paiement|unlock|appareil)(@|$)|^wg_appareil$|install|visite|^wg-c-wg_(codes|appareil|sauve)/;
  var META = 'wg-sauve', DELAI = 10 * 60 * 1000, DELAI_DEPART = 2 * 60 * 1000; /* 24/12 : 1 000 écritures par jour au plus sur le service, on espace (l'appareil garde tout, et l'ouverture suivante renvoie ce qui manque) */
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
  /* Code tiré au hasard : 8 caractères de ALPHA. Code choisi (11/12, créé par l'éditeur) : 6 à 12 lettres et chiffres. */
  function propre(c) { c = String(c || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]/g, ''); return /^[A-Z0-9]{6,12}$/.test(c) ? c : ''; }
  function hasard(c) { return c.length === 8 && c.split('').every(function (x) { return ALPHA.indexOf(x) >= 0; }); }
  function joli(c) { return !c ? '' : hasard(c) ? c.slice(0, 4) + '-' + c.slice(4) : c; }
  function cle() { return propre(lireCookie('wg_sauve')) || propre(lire('wg-sauve-cle', '')); }
  function poserCle(c) { poserCookie('wg_sauve', c); if (c) ecrire('wg-sauve-cle', c); else try { localStorage.removeItem('wg-sauve-cle'); } catch (e) {} }
  function nouvelleCle() { var b = new Uint8Array(8), s = ''; crypto.getRandomValues(b); for (var i = 0; i < 8; i++) s += ALPHA[b[i] % ALPHA.length]; return s; }

  /* ---------- code d'achat tapé dans « Mon compte » (28/12/2026) ----------
     Un parent y avait tapé son Pass classe : la case coupait à 9 caractères et répondait « Ce code n'existe pas ». Un code d'achat
     (préfixe + 10 caractères) est maintenant vérifié par le service, puis gardé comme partout ailleurs dans le cookie wg_codes. */
  var ACHAT = /^(DI|GE|FR|PA|MA|LF|AN|SC|CP|C1|C2|M1|M2|S6|D[A-L])[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{10}$/;
  function brut(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  /* Même identifiant aléatoire que codes.js et commun.js : le service accepte chaque code sur 3 appareils au plus. */
  function appareil() {
    var v = lireCookie('wg_appareil');
    try { v = v || localStorage.getItem('wg_appareil') || ''; } catch (e) {}
    if (!/^[a-z0-9]{8,40}$/.test(v)) { var b = new Uint8Array(12); crypto.getRandomValues(b); v = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
    try { localStorage.setItem('wg_appareil', v); } catch (e) {}
    poserCookie('wg_appareil', v);
    return v;
  }
  function garderAchat(c) {
    var joliAchat = c.length === 12 ? c.slice(0, 2) + '-' + c.slice(2, 7) + '-' + c.slice(7) : c;
    var l = lireCookie('wg_codes').split('.').filter(function (x) { return x && brut(x) !== c; });
    poserCookie('wg_codes', l.concat(joliAchat).join('.'));
  }

  /* Le Pass suit le compte : codes d'achat de cet appareil (envoyés avec la sauvegarde) et ceux du compte (vérifiés avant d'être gardés). */
  function mesCodes() { return lireCookie('wg_codes').split('.').filter(Boolean).join('.'); }
  function importerPass(liste) {
    var ici = mesCodes().split('.').map(brut), refus = lire('wg-refus-codes', []);
    var neufs = String(liste || '').split('.').map(brut).filter(function (c, i, l) { return c && l.indexOf(c) === i && ici.indexOf(c) < 0 && refus.indexOf(c) < 0; }).slice(0, 6);
    var ajoutes = 0, pleins = 0;
    return neufs.reduce(function (avant, c) {
      return avant.then(function () {
        /* Tables Express (TE…) : le site vérifie lui-même le code, le service ne tient que le plafond */
        return appeler({ action: /^TE/.test(c) ? 'appareil' : 'verifier', code: c, appareil: appareil() }).then(function () { garderAchat(c); ajoutes++; }, function (x) {
          if (x && x.message === 'appareils') { pleins++; ecrire('wg-refus-codes', refus.concat(c)); refus = lire('wg-refus-codes', []); }
        });
      });
    }, Promise.resolve()).then(function () { return { ajoutes: ajoutes, pleins: pleins }; });
  }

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
  function appliquerPartage(d) { PARTAGE.forEach(function (k) { if (k !== 'wg_enfants_x' && d && typeof d[k] === 'string') poserCookie(k, d[k]); }); unionSupprimes(d); }
  /* Profils supprimés : on additionne ceux du serveur et ceux de l'appareil (jamais « le plus récent gagne »), et on les retire de wg_enfants.
     Renvoie vrai si un profil vient d'être supprimé ici (il faut recharger : le jeu a déjà lu les prénoms). */
  function unionSupprimes(d) {
    var ok = function (x) { return /^p[a-z0-9]{1,15}$/.test(x) && x !== 'p1'; };
    var l = lireCookie('wg_enfants_x').split('.').filter(ok), n = 0;
    String(d && d.wg_enfants_x || '').split('.').filter(ok).forEach(function (x) { if (l.indexOf(x) < 0) { l.push(x); n++; } });
    if (n) poserCookie('wg_enfants_x', l.join('.'));
    var avant = lireCookie('wg_enfants'), apres = avant.split('|').filter(function (e) { return l.indexOf(e.split('~')[0]) < 0; }).join('|');
    if (apres !== avant) poserCookie('wg_enfants', apres);
    if (l.indexOf(lireCookie('wg_enfant')) >= 0) poserCookie('wg_enfant', 'p1');
    return n > 0 || apres !== avant;
  }

  /* ---------- fusion (13/12/2026, Matthieu : « elle dit avoir perdu sa progression sur certaines parties ») ----------
     Avant : « la version la plus récente gagne » remplaçait TOUT le site. Un appareil (ou, sur iPad, Safari et l'appli de l'écran d'accueil, qui ont
     des stockages séparés) qui avait seulement noté la date du jour devenait « plus récent » et écrasait la progression faite ailleurs.
     Maintenant, on additionne : étoiles, records, badges, compteurs = le plus haut ; dictées faites = le moins de fautes ; listes (profils, notes) réunies ;
     réglages, partie en cours, erreurs à réviser = la version la plus récente (sinon une erreur corrigée reviendrait sans cesse). */
  var RECENT = /(^|[-._])(opt|cfg|tables|mode|sound|son|tempo|voix|vitesse|etoiles|niv|profil|dernier|encours|code|unlock|couches|themes|periodes|err|erreurs|mes|vu)([-._]|$)/;
  function json(s) { try { return { v: JSON.parse(s) }; } catch (e) { return null; } }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function objet(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  /* a = valeur de cet appareil, b = celle du serveur ; aRecent : a est la plus récente ; k = nom de la clé (RECENT n'est regardé qu'au premier niveau, et pour « erreurs ») ;
     moins : dans les dictées faites, le nombre de fautes le plus bas gagne */
  function fusionValeur(a, b, aRecent, k, haut, moins) {
    var n = aRecent ? a : b;
    if ((haut && RECENT.test(k)) || k === 'erreurs') return n;
    if (typeof a === 'number' && typeof b === 'number') return moins ? Math.min(a, b) : Math.max(a, b);
    if (objet(a) && objet(b)) {
      var o = {}, m = moins || (haut && k === 'faites');
      Object.keys(b).concat(Object.keys(a)).forEach(function (x) { if (!has(o, x)) o[x] = has(a, x) && has(b, x) ? fusionValeur(a[x], b[x], aRecent, x, false, m) : has(a, x) ? a[x] : b[x]; });
      return o;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      var id = function (x) { return objet(x) ? (x.id != null ? 'i' + x.id : x.date != null ? 'd' + x.date : x.t != null ? 't' + x.t : null) : null; };
      if (!a.concat(b).every(function (x) { return id(x) !== null; })) return n;
      var vieux = aRecent ? b : a, vus = {}, l = [];
      n.forEach(function (x) { vus[id(x)] = 1; });
      vieux.forEach(function (x) { if (!vus[id(x)]) { vus[id(x)] = 1; l.push(x); } });
      l = l.concat(n);
      if (l.some(function (x) { return x.date != null || x.t != null; })) l.sort(function (x, y) { return (+(x.date || x.t) || 0) - (+(y.date || y.t) || 0); });
      return l.length > Math.max(a.length, b.length, 20) ? l.slice(-Math.max(a.length, b.length, 20)) : l; // les jeux gardent les 10 à 30 dernières notes
    }
    return n;
  }
  /* Données d'un site (clé localStorage → texte JSON) */
  function fusionSite(loc, srv, tLoc, tSrv) {
    var o = {}, aRecent = tLoc >= tSrv;
    Object.keys(srv || {}).concat(Object.keys(loc || {})).forEach(function (k) {
      if (has(o, k) || EXCLU.test(k)) return;
      var a = loc && loc[k], b = srv && srv[k];
      if (typeof a !== 'string') { if (typeof b === 'string') o[k] = b; return; }
      if (typeof b !== 'string' || a === b) { o[k] = a; return; }
      var ja = json(a), jb = json(b), cle = k.replace(/^(wg-|dictee\.|te-)/, '');
      o[k] = ja && jb ? JSON.stringify(fusionValeur(ja.v, jb.v, aRecent, cle, true, false)) : aRecent ? a : b;
    });
    return o;
  }
  /* Cookies partagés : prénoms réunis (id~nom|…), série de jours = la plus avancée et le meilleur record, le reste = le plus récent. */
  function fusionPartage(loc, srv, tLoc, tSrv) {
    var o = {}, aRecent = tLoc >= tSrv;
    loc = loc || {}; srv = srv || {};
    PARTAGE.forEach(function (k) {
      var a = loc[k], b = srv[k];
      if (!a || !b || a === b) { if (a || b) o[k] = a || b; return; }
      if (k === 'wg_enfants') {
        var vus = {}, l = [];
        (aRecent ? a + '|' + b : b + '|' + a).split('|').forEach(function (e) { var i = e.split('~')[0]; if (i && !vus[i]) { vus[i] = 1; l.push(e); } });
        o[k] = l.join('|');
      } else if (k === 'wg_enfants_x') {
        o[k] = a.split('.').concat(b.split('.')).filter(function (x, i, l) { return x && l.indexOf(x) === i; }).join('.');
      } else if (k === 'wg_serie') {
        var p = a.split('.'), q = b.split('.'), m = (+p[0] || 0) > (+q[0] || 0) || ((+p[0] || 0) === (+q[0] || 0) && (+p[1] || 0) >= (+q[1] || 0)) ? p : q;
        o[k] = m[0] + '.' + (m[1] || 0) + '.' + Math.max(+p[2] || 0, +q[2] || 0, +m[1] || 0);
      } else o[k] = aRecent ? a : b;
    });
    return o;
  }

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
      changeS: !memeCle || es !== m.es, changeP: !memeCle || ep !== m.ep, changeC: !!mesCodes() && (!memeCle || mesCodes() !== m.pass) };
  }

  var enCours = false;
  /* Envoi. Avant d'envoyer, on relit le serveur et on fusionne (13/12) : un autre appareil a pu sauvegarder entre-temps.
     garder = on quitte la page : pas le temps de relire, on envoie l'état de l'appareil (il garde sa progression : la fusion suivante la remettra). */
  function pousser(garder, forcer) {
    var c = cle(); if (!c || enCours) return Promise.resolve(false);
    var e = etat(), m = e.m, vieux = Date.now() - (m.tpEnvoi || 0) > 7 * 864e5; // le partage est renvoyé au moins une fois par semaine : il garde la sauvegarde en vie
    if (!forcer && !e.changeS && !e.changeP && !e.changeC && !vieux) return Promise.resolve(false);
    if (!forcer && m.cle === c && Date.now() - (m.envoi || 0) < (garder ? DELAI_DEPART : DELAI)) return Promise.resolve(false);
    enCours = true;
    var lu = garder ? Promise.resolve(null) : appeler({ action: 'charger', cle: c, site: SITE }).then(null, function () { return null; });
    return lu.then(function (r) {
      var sd = e.s, pd = e.p;
      if (r && r.site && r.site.d) { sd = fusionSite(e.s, r.site.d, e.ts || Date.now(), +r.site.t || 0); if (empreinte(sd) !== e.es) appliquerSite(sd); }
      if (r && r.partage && r.partage.d) { pd = fusionPartage(e.p, r.partage.d, e.tp || Date.now(), +r.partage.t || 0); if (empreinte(pd) !== e.ep) appliquerPartage(pd); }
      var corps = { action: 'sauver', cle: c, site: SITE }, maintenant = Date.now();
      if (e.changeS || forcer) { corps.d = sd; corps.t = maintenant; }
      if (e.changeP || forcer || vieux) { corps.p = pd; corps.tp = maintenant; }
      if (mesCodes() && (e.changeC || corps.p)) corps.pass = mesCodes();
      return appeler(corps, garder).then(function () {
        enCours = false;
        var n = meta(); n.cle = c; n.envoi = Date.now();
        if (corps.d) { n.es = empreinte(donneesSite()); n.ts = corps.t; }
        if (corps.p) { n.ep = empreinte(donneesPartage()); n.tp = corps.tp; n.tpEnvoi = Date.now(); }
        if (corps.pass) n.pass = corps.pass;
        ecrire(META, n); return true;
      });
    }).then(null, function () { enCours = false; return false; });
  }

  /* À l'ouverture : on FUSIONNE la sauvegarde en ligne et l'appareil (13/12 ; avant, la plus récente remplaçait l'autre). */
  function synchroniser() {
    var c = cle(); if (!c) return Promise.resolve();
    return appeler({ action: 'charger', cle: c, site: SITE }).then(function (r) {
      if (r.mail) ecrire('wg-sauve-mail', r.mail);
      var suppr = unionSupprimes(r.partage && r.partage.d), e = etat(), recharger = false, aEnvoyer = false;
      var srvS = r.site && r.site.d, srvP = r.partage && r.partage.d, n = meta();
      n.cle = c;
      if (srvS) {
        var sd = fusionSite(e.s, srvS, e.ts, +r.site.t || 0), es = empreinte(sd);
        if (es !== e.es) { appliquerSite(sd); recharger = true; }
        /* déjà identique au serveur : rien à renvoyer ; sinon on garde l'empreinte du serveur, l'envoi verra le changement */
        if (es === empreinte(srvS)) { n.es = es; n.ts = +r.site.t || 0; } else { n.es = empreinte(srvS); n.ts = +r.site.t || 0; aEnvoyer = true; }
      }
      if (srvP) {
        var pd = fusionPartage(e.p, srvP, e.tp, +r.partage.t || 0), ep;
        if (empreinte(pd) !== e.ep) { appliquerPartage(pd); recharger = true; }
        ep = empreinte(donneesPartage()); // appliquerPartage retire les profils supprimés
        if (ep === empreinte(srvP)) { n.ep = ep; n.tp = +r.partage.t || 0; n.tpEnvoi = Date.now(); } else { n.ep = empreinte(srvP); n.tp = +r.partage.t || 0; aEnvoyer = true; }
      }
      if (srvS || srvP) ecrire(META, n);
      var fin = function () {
        if (recharger) {
          var g = 'wg-sauve-recharge-' + c;
          try { if (!sessionStorage.getItem(g)) { sessionStorage.setItem(g, '1'); track('sauve-recuperee-auto'); location.reload(); return; } } catch (x) {}
        }
        if (suppr) location.reload(); // un profil supprimé ailleurs : le jeu doit relire les prénoms
      };
      /* envoyer la fusion AVANT de recharger, sinon le rechargement relirait l'ancienne version du serveur */
      return importerPass(r.partage && r.partage.pass).then(function (i) {
        if (i.ajoutes) recharger = true;
        return pousser(false, aEnvoyer).then(fin, fin);
      });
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
  var css = '.wgs-fond{position:fixed;top:0;right:0;bottom:0;left:0;z-index:9999;background:#0007;display:flex;align-items:center;justify-content:center;padding:16px}' +
    '.wgs-carte{background:#fff;color:#1b2150;border-radius:22px;padding:20px;max-width:380px;width:100%;max-height:90vh;overflow:auto;box-shadow:0 20px 60px #0005;font:16px/1.4 system-ui,-apple-system,sans-serif;text-align:left}' +
    '.wgs-carte h2{margin:0 0 8px;font-size:22px;line-height:1.2}.wgs-carte p{margin:8px 0}.wgs-petit{font-size:14px;color:#556}' +
    '.wgs-code{display:block;font:800 30px/1.2 ui-monospace,Menlo,monospace;letter-spacing:3px;text-align:center;background:#fff4cc;border-radius:14px;padding:10px;margin:10px 0;user-select:all;-webkit-user-select:all}' +
    '.wgs-b{font:800 17px/1.1 system-ui,-apple-system,sans-serif;border:0;cursor:pointer;border-radius:14px;padding:12px 14px;background:#eef0ff;color:#1b2150;box-shadow:0 3px 0 #ccd}.wgs-b.wgs-main{background:#ffc83d}' +
    '.wgs-qr{max-width:230px;margin:8px auto;background:#fff;border-radius:12px;overflow:hidden}.wgs-qr svg{display:block;width:100%;height:auto}' +
    '.wgs-l{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.wgs-l .wgs-b{flex:1}' +
    '.wgs-f{display:flex;gap:8px;margin:8px 0}.wgs-f input{flex:1;min-width:0;font:600 17px system-ui,-apple-system,sans-serif;padding:10px;border-radius:12px;border:2px solid #ccd;color:#1b2150;background:#fff}' +
    '.wgs-f input.wgs-mono{font:800 20px ui-monospace,Menlo,monospace;letter-spacing:2px;text-transform:uppercase}.wgs-lien{background:none;border:0;color:#556;text-decoration:underline;font:600 14px system-ui,-apple-system,sans-serif;cursor:pointer;padding:6px 0}.wgs-err{color:#b3261e;font-weight:700}.wgs-ok{color:#1d7a46;font-weight:700}' +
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
    b.innerHTML = '<p style="margin:0 0 6px"><b>👤 Ton compte est créé : ta progression est sauvegardée.</b></p>' +
      '<p style="margin:0 0 6px">Code du compte : <b class="wgs-c">' + joli(c) + '</b></p>' +
      '<p class="wgs-petit" style="margin:0 0 8px">Pour jouer aussi sur une tablette ou un autre téléphone : « 👤 Mon compte ». Un parent peut recevoir ce code par mail.</p>' +
      '<div class="wgs-l" style="margin:0"><button class="wgs-b" type="button" data-a="mail">📧 Par mail</button><button class="wgs-b wgs-main" type="button" data-a="ok">C\'est noté</button></div>';
    b.querySelector('[data-a=mail]').addEventListener('click', function () { poserCookie('wg_sauve_vu', c); b.remove(); ouvrir('mail'); });
    b.querySelector('[data-a=ok]').addEventListener('click', function () { poserCookie('wg_sauve_vu', c); track('sauve-note'); b.remove(); });
    document.body.appendChild(b);
  }

  /* Relie cet appareil au compte n : progression fusionnée, Pass vérifié puis gardé. */
  function connecter(n) {
    return appeler({ action: 'charger', cle: n, site: SITE }).then(function (r) {
      if (!r.existe) throw new Error('inconnu');
      /* 13/12 : on FUSIONNE le compte et cet appareil (avant, un compte qui avait déjà des données remplaçait la progression de l'appareil).
         Compte encore vide (code choisi, créé d'avance) : la progression de cet appareil y part telle quelle. Réglages en conflit : ceux du compte. */
      var srvS = r.site && r.site.d, srvP = r.partage && r.partage.d;
      if (srvS) appliquerSite(fusionSite(donneesSite(), srvS, 0, +r.site.t || 0));
      if (srvP) appliquerPartage(fusionPartage(donneesPartage(), srvP, 0, +r.partage.t || 0));
      poserCle(n); poserCookie('wg_sauve_non', ''); poserCookie('wg_sauve_vu', n);
      if (r.mail) ecrire('wg-sauve-mail', r.mail); else try { localStorage.removeItem('wg-sauve-mail'); } catch (x) {}
      /* empreintes du serveur : si la fusion apporte quelque chose de cet appareil, l'envoi le verra */
      var m = { cle: n, es: srvS ? empreinte(srvS) : '', ts: srvS ? +r.site.t || 0 : 0, ep: srvP ? empreinte(srvP) : '', tp: srvP ? +r.partage.t || 0 : 0, tpEnvoi: Date.now() };
      ecrire(META, m); track('sauve-recuperee');
      return importerPass(r.partage && r.partage.pass).then(function (i) {
        return pousser(true, false).then(function () { return i; }, function () { return i; });
      });
    });
  }

  /* « Continuer sur un autre appareil » : le lien (et son carré à scanner) ouvre nos jeux avec le code après le # (il n'est envoyé à aucun serveur). */
  function lienReprise(c) { return location.origin + '/#reprendre=' + c; }
  function dessinerQR(el, texte) {
    var dessiner = function () {
      try { var q = window.qrcode(0, 'M'); q.addData(texte); q.make(); el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 16, scalable: true }); }
      catch (e) { el.hidden = true; }
    };
    if (window.qrcode) return dessiner();
    var sc = document.createElement('script'); sc.src = '/qr.js'; sc.onload = dessiner; sc.onerror = function () { el.hidden = true; }; document.head.appendChild(sc);
  }
  /* Arrivée par le carré ou le lien : on demande avant de rapporter la progression. */
  function reprendre() {
    var m = location.hash.match(/^#reprendre=([A-Za-z0-9]{6,12})$/); if (!m) return false;
    var n = propre(m[1]);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    style();
    var f = document.createElement('div'); f.className = 'wgs-fond'; f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true');
    f.innerHTML = '<div class="wgs-carte" style="text-align:center"><h2>📱 Continuer sur cet appareil ?</h2><p>La progression et le Pass de l\'autre appareil arrivent ici.</p>' +
      '<div class="wgs-l" style="flex-direction:column"><button class="wgs-b wgs-main" type="button" data-a="oui">Oui, continuer ici</button><button class="wgs-b" type="button" data-a="non">Non</button></div><p class="wgs-msg" aria-live="polite"></p></div>';
    var msg = f.querySelector('.wgs-msg'), oui = f.querySelector('[data-a=oui]');
    f.querySelector('[data-a=non]').addEventListener('click', function () { f.remove(); synchroniser().then(demarrer).then(quiJoue, quiJoue); });
    oui.addEventListener('click', function () {
      oui.disabled = true; msg.className = 'wgs-msg wgs-ok'; msg.textContent = 'Je cherche…';
      connecter(n).then(function (i) {
        track('sauve-scan');
        msg.textContent = i.pleins ? 'La progression est là ✓ Le Pass, lui, est déjà utilisé sur 3 appareils : écris à matthieu@wagramconseil.fr.' : i.ajoutes ? 'C\'est fait ✓ La progression et le Pass sont là.' : 'C\'est fait ✓ La progression est là.';
        setTimeout(function () { location.reload(); }, i.pleins ? 6000 : 1200);
      }, function (x) {
        oui.disabled = false; msg.className = 'wgs-msg wgs-err';
        msg.textContent = x && x.message === 'inconnu' ? 'Ce compte n\'existe plus. Sur l\'autre appareil, ouvre « Mon compte » et recommence.' : 'Le service ne répond pas. Réessaie dans un instant.';
      });
    });
    document.body.appendChild(f);
    return true;
  }

  /* La fenêtre « Mon compte ». focus = 'mail' : le champ du mail du parent est mis en avant. */
  function ouvrir(focus) {
    style(); track('sauve-ouvre');
    var c = cle(), noms = prenoms(), refus = lireCookie('wg_sauve_non') === '1', mailVu = lire('wg-sauve-mail', '');
    var f = document.createElement('div'); f.className = 'wgs-fond'; f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true');
    var formMail = '<form class="wgs-f" data-f="mail"><input name="m" type="email" inputmode="email" autocomplete="email" placeholder="Mail d\'un parent" aria-label="Adresse mail d\'un parent"><button class="wgs-b wgs-main" type="submit">Envoyer</button></form>';
    var avecPass = !!mesCodes();
    var saisie = '<form class="wgs-f" data-f="code"><input name="c" maxlength="20" placeholder="XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Code du compte ou du Pass" class="wgs-mono"><button class="wgs-b wgs-main" type="submit">Valider</button></form>' +
      '<button class="wgs-lien" type="button" data-a="perdu">Code perdu ?</button><div data-z="perdu" hidden><p class="wgs-petit" style="margin:0">Écris le mail du parent donné pour le compte : le code y sera renvoyé.</p>' +
      '<form class="wgs-f" data-f="perdu"><input name="m" type="email" inputmode="email" autocomplete="email" placeholder="Mail d\'un parent" aria-label="Adresse mail d\'un parent"><button class="wgs-b wgs-main" type="submit">Renvoyer</button></form></div>' +
      '<p class="wgs-msg" data-m="code" aria-live="polite"></p>';
    var passer = '<div class="wgs-l"><button class="wgs-b wgs-main" type="button" data-a="passer" aria-expanded="false">📱 Continuer sur une tablette ou un autre téléphone</button></div><div data-z="passer" hidden></div>';
    var haut = c
      ? '<p>' + (noms.length ? '<b>' + esc(noms.join(', ')) + '</b> : progression' : 'Progression') + (avecPass ? ' et Pass' : '') + ' sauvegardés ✓</p>' + passer +
        '<button class="wgs-lien" type="button" data-a="mailer">📧 Recevoir le code du compte par mail</button><div data-z="mailer" hidden>' +
        (mailVu ? '<p class="wgs-ok" style="margin:0">Code envoyé à ' + esc(mailVu) + ' ✓</p><button class="wgs-lien" type="button" data-a="autre">Changer d\'adresse</button><div data-z="mail" hidden>' + formMail + '</div>'
          : '<p class="wgs-petit" style="margin:0">Facultatif, pour un parent : l\'adresse sert uniquement à envoyer ce code, et à le renvoyer s\'il est perdu.</p>' + formMail) +
        '<p class="wgs-msg" data-m="mail" aria-live="polite"></p></div><br>' +
        '<button class="wgs-lien" type="button" data-a="ailleurs">J\'ai un code d\'un autre appareil</button><div data-z="ailleurs" hidden>' + saisie + '</div><br>' +
        '<button class="wgs-lien" type="button" data-a="effacer">Supprimer le compte</button><p class="wgs-msg" data-m="effacer" aria-live="polite"></p>'
      : (noms.length && refus
        ? '<p>La sauvegarde est arrêtée sur cet appareil.</p><div class="wgs-l"><button class="wgs-b wgs-main" type="button" data-a="reprendre">Créer mon compte</button></div>'
        : avecPass ? '<p>Ton Pass est sur cet appareil ✓</p>' + passer : '') +
        '<h3 style="margin:14px 0 4px;font-size:17px">Tu as déjà joué sur un autre appareil ?</h3>' +
        '<p class="wgs-petit" style="margin:0">Là-bas, touche « 👤 Mon compte » puis « Continuer sur une tablette… », et vise le carré avec l\'appareil photo d\'ici. Ou écris le code du compte (ou du Pass) :</p>' + saisie +
        (refus || avecPass ? '' : '<p class="wgs-petit">Première fois ? Le compte se crée tout seul dès que tu écris ton prénom dans un jeu.</p>');
    f.innerHTML = '<div class="wgs-carte"><h2>👤 Mon compte</h2>' + haut + (c ? '<br>' : '') + '<button class="wgs-lien" type="button" data-a="fermer">Fermer</button></div>';
    /* Le carré à scanner, le lien et le code : créés à la demande (le compte aussi, pour un Pass sans prénom). */
    function montrerPassage(bouton) {
      var z = f.querySelector('[data-z=passer]');
      if (!c) { c = nouvelleCle(); poserCle(c); poserCookie('wg_sauve_non', ''); poserCookie('wg_sauve_vu', c); }
      bouton.setAttribute('aria-expanded', 'true'); bouton.parentNode.hidden = true; z.hidden = false;
      z.innerHTML = '<p class="wgs-petit">Un instant…</p>';
      var montrer = function (ok) {
        track('sauve-passer');
        z.innerHTML = (ok ? '' : '<p class="wgs-err">La dernière partie n\'est pas encore envoyée (vérifie la connexion internet).</p>') +
          '<p style="margin:0"><b>Sur l\'autre appareil, ouvre l\'appareil photo et vise ce carré :</b></p><div class="wgs-qr"></div>' +
          '<p class="wgs-petit">Pas d\'appareil photo ? Sur l\'autre appareil, ouvre ' + esc(location.hostname) + ', touche « 👤 Mon compte » et écris :</p><span class="wgs-code">' + joli(c) + '</span>' +
          '<div class="wgs-l">' + (navigator.share ? '<button class="wgs-b" type="button" data-a="partager">Envoyer le lien</button>' : '') + '<button class="wgs-b" type="button" data-a="copier">Copier le code</button></div>';
        dessinerQR(z.querySelector('.wgs-qr'), lienReprise(c));
        var bc = z.querySelector('[data-a=copier]'); bc.addEventListener('click', function () { copier(c, bc); });
        var bp = z.querySelector('[data-a=partager]'); if (bp) bp.addEventListener('click', function () { track('sauve-partage'); navigator.share({ title: 'Nos jeux : continuer sur cet appareil', url: lienReprise(c) }).then(null, function () {}); });
      };
      /* une sauvegarde est peut-être déjà en cours : on la laisse finir avant d'envoyer la dernière */
      var essais = 0, envoyer = function () { if (enCours && essais++ < 20) return setTimeout(envoyer, 250); pousser(false, true).then(montrer, function () { montrer(false); }); };
      envoyer();
    }
    var dire = function (z, t, ok) { var m = f.querySelector('[data-m=' + z + ']'); m.className = 'wgs-msg ' + (ok ? 'wgs-ok' : 'wgs-err'); m.textContent = t; };
    var MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    var fermer = function () { f.remove(); };
    var sur = function (sel, fn) { var x = f.querySelector(sel); if (x) x.addEventListener('click', fn); return x; };
    f.addEventListener('click', function (e) { if (e.target === f) fermer(); });
    sur('[data-a=fermer]', fermer);
    sur('[data-a=passer]', function () { montrerPassage(this); });
    var deplier = function (nom) { sur('[data-a=' + nom + ']', function () { f.querySelector('[data-z=' + nom + ']').hidden = false; this.hidden = true; }); };
    deplier('mailer'); deplier('ailleurs');
    sur('[data-a=reprendre]', function () { poserCookie('wg_sauve_non', ''); fermer(); demarrer(); });
    sur('[data-a=autre]', function () { f.querySelector('[data-z=mail]').hidden = false; this.hidden = true; f.querySelector('[data-f=mail] input').focus(); });
    sur('[data-a=perdu]', function () { f.querySelector('[data-z=perdu]').hidden = false; this.hidden = true; f.querySelector('[data-f=perdu] input').focus(); });
    var be = sur('[data-a=effacer]', function () {
      if (be.getAttribute('data-ok') !== '1') { be.setAttribute('data-ok', '1'); be.textContent = 'Toucher encore pour confirmer : le compte en ligne sera supprimé (la progression reste sur cet appareil)'; return; }
      appeler({ action: 'effacer', cle: c }).then(function () {
        poserCle(''); poserCookie('wg_sauve_non', '1'); try { localStorage.removeItem(META); localStorage.removeItem('wg-sauve-mail'); } catch (e) {} track('sauve-effacee'); fermer();
      }, function () { dire('effacer', 'Le service ne répond pas. Réessaie dans un instant.'); });
    });
    var fm = f.querySelector('[data-f=mail]'); if (fm) fm.addEventListener('submit', function (e) {
      e.preventDefault(); var m = this.m.value.trim();
      if (!MAIL.test(m)) return dire('mail', 'Cette adresse mail ne semble pas valide.');
      dire('mail', 'Envoi…', true);
      appeler({ action: 'compte_mail', cle: c, mail: m }).then(function (r) {
        ecrire('wg-sauve-mail', r.mail || m); track('compte-mail');
        dire('mail', 'C\'est envoyé ✓ Le mail arrive dans quelques minutes (regarde aussi dans les indésirables).', true); fm.hidden = true;
      }, function (x) { dire('mail', x && x.message === 'limite' ? 'Déjà 3 envois aujourd\'hui pour cette adresse. Réessaie demain.' : 'Le service ne répond pas. Réessaie dans un instant.'); });
    });
    var fp = f.querySelector('[data-f=perdu]'); if (fp) fp.addEventListener('submit', function (e) {
      e.preventDefault(); var m = this.m.value.trim();
      if (!MAIL.test(m)) return dire('code', 'Cette adresse mail ne semble pas valide.');
      appeler({ action: 'compte_oubli', mail: m }).then(function () {
        track('compte-oubli'); dire('code', 'Si un compte est lié à cette adresse, son code y est envoyé dans quelques minutes.', true);
      }, function () { dire('code', 'Le service ne répond pas. Réessaie dans un instant.'); });
    });
    var fc = f.querySelector('[data-f=code]'); if (fc) fc.addEventListener('submit', function (e) {
      e.preventDefault();
      var saisi = this.c.value, a = brut(saisi);
      if (/^TE[A-Z0-9]{9,10}$/.test(a)) return dire('code', 'C\'est un code Tables Express, pas un code de compte. Sur jeux.wagramconseil.fr, ouvre le jeu et touche « J\'ai déjà un code ».');
      if (!ACHAT.test(a)) return compte(saisi);
      dire('code', 'Je cherche…', true);
      appeler({ action: 'verifier', code: a, appareil: appareil() }).then(function () {
        garderAchat(a); track('compte-pass');
        dire('code', 'C\'est un code d\'achat : il est activé sur cet appareil ✓', true);
        setTimeout(function () { location.reload(); }, 1500);
      }, function (x) {
        if (x && x.message === 'code') return compte(saisi); // pas un code d'achat : peut-être un code de compte choisi
        dire('code', x && x.message === 'appareils' ? 'Ce code d\'achat est déjà utilisé sur 3 appareils, le maximum prévu. Si c\'est une erreur, écris à matthieu@wagramconseil.fr.' : 'Le service ne répond pas. Réessaie dans un instant.');
      });
    });
    function compte(saisi) {
      var n = propre(saisi);
      if (!n) return dire('code', 'Un code de compte a de 6 à 12 lettres et chiffres, par exemple K7PM-QX4R.');
      if (n === c) return dire('code', 'Tu es déjà connecté avec ce code.', true);
      dire('code', 'Je cherche…', true);
      connecter(n).then(function (i) {
        dire('code', i.pleins ? 'Ta progression est là ✓ Le Pass, lui, est déjà utilisé sur 3 appareils : écris à matthieu@wagramconseil.fr.' : i.ajoutes ? 'Connecté ✓ Ta progression et ton Pass sont là.' : 'Connecté ✓ Ta progression est là.', true);
        setTimeout(function () { location.reload(); }, i.pleins ? 6000 : 900);
      }, function (x) {
        dire('code', x && x.message === 'inconnu' ? 'Ce code n\'existe pas. Vérifie les lettres et les chiffres.' : x && x.message === 'limite' ? 'Trop d\'essais aujourd\'hui. Réessaie demain.' : 'Le service ne répond pas. Réessaie dans un instant.');
      });
    }
    document.body.appendChild(f);
    if (focus === 'mail') { var bm = f.querySelector('[data-a=mailer]'); if (bm) bm.click(); }
    var champ = focus === 'mail' ? f.querySelector('[data-f=mail] input') : null; /* pas de clavier qui s'ouvre tout seul sur la saisie du code */
    if (champ) try { champ.focus({ preventScroll: true }); } catch (e) {}
  }

  /* Bouton dans la barre commune des jeux, s'il y en a une sur la page. */
  function boutonBarre() {
    var nav = document.querySelector('nav.wg-jeux'); if (!nav || nav.querySelector('[data-wg=sauve]')) return;
    var a = document.createElement('a'); a.href = '#sauvegarde'; a.setAttribute('data-wg', 'sauve');
    a.innerHTML = '👤<span class="wg-l"> Mon compte</span>'; a.setAttribute('aria-label', 'Mon compte : sauvegarde de la progression');
    a.addEventListener('click', function (e) { e.preventDefault(); ouvrir(); });
    (nav.querySelector('.wg-outils') || nav).appendChild(a);
  }

  /* ---------- « Qui joue ? » à l'ouverture (13/12/2026, Matthieu : « oui ») ----------
     Sur un appareil partagé, l'enfant qui joue voyage d'un jeu à l'autre (cookie wg_enfant) : un enfant arrivait sur le profil de sa sœur et croyait
     avoir perdu ses étoiles. Dès qu'au moins 2 prénoms existent, on demande qui joue en arrivant, puis plus pendant 30 minutes de jeu
     (cookie wg_qui, prolongé à chaque page, partagé par tous les jeux). Seulement sur les jeux dont les profils suivent wg_enfant. */
  var QUI_SITES = ['jeux', 'maths', 'francais', 'anglais', 'sciences', 'geographie', 'histoire', 'dictee', 'localhost']; /* géo, histoire et dictée suivent wg_enfant depuis l'harmonie du 13/12 */
  function enfantsNommes() {
    var x = lireCookie('wg_enfants_x').split('.');
    return lireCookie('wg_enfants').split('|').map(function (e) { var p = e.split('~'); return { id: p[0], nom: (p[1] || '').trim() }; })
      .filter(function (e) { return /^p[a-z0-9]{0,15}$/.test(e.id) && e.nom && e.nom !== 'Moi' && x.indexOf(e.id) < 0; });
  }
  function poserQui() {
    try { var dom = /(^|\.)wagramconseil\.fr$/.test(location.hostname) ? '; domain=.wagramconseil.fr' : '';
      document.cookie = 'wg_qui=1' + dom + '; path=/; max-age=1800; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); } catch (e) {}
  }
  function quiJoue() {
    if (QUI_SITES.indexOf(SITE) < 0 || /legal|acheter|merci|cgv|404|parents|pass-famille/.test(location.pathname) || document.querySelector('.wgs-fond')) return;
    var l = enfantsNommes();
    if (lireCookie('wg_qui') || l.length < 2) { if (lireCookie('wg_qui')) poserQui(); return; }
    style();
    var actuel = lireCookie('wg_enfant');
    var f = document.createElement('div'); f.className = 'wgs-fond'; f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true');
    f.innerHTML = '<div class="wgs-carte" style="text-align:center"><h2>Qui joue ?</h2><p class="wgs-petit">Touche ton prénom pour retrouver tes étoiles.</p><div class="wgs-l" style="flex-direction:column">' +
      l.map(function (e) { return '<button class="wgs-b' + (e.id === actuel ? ' wgs-main' : '') + '" type="button" data-id="' + esc(e.id) + '" style="font-size:22px;padding:16px">' + esc(e.nom) + '</button>'; }).join('') + '</div></div>';
    var choisir = function (id) {
      poserQui(); f.remove(); track('qui-joue');
      if (id && id !== actuel) { poserCookie('wg_enfant', id); location.reload(); }
    };
    f.querySelectorAll('[data-id]').forEach(function (b) { b.addEventListener('click', function () { choisir(b.getAttribute('data-id')); }); });
    f.addEventListener('click', function (e) { if (e.target === f) choisir(''); });
    document.body.appendChild(f);
  }

  window.WGSauve = { ouvrir: ouvrir, cle: cle, pousser: pousser, quiJoue: quiJoue, fusionSite: fusionSite, fusionPartage: fusionPartage };

  /* ---------- Menu commun Wagram Jeux (24/12 et 26/12/2026 ; HTML : outils/cadre.mjs, style : wagram.css) ----------
     1. « Autres jeux » se referme quand on touche ailleurs ou avec Échap.
     2. La classe suit l'enfant jusqu'à la dictée : le lien ouvre directement les dictées de sa classe (les matières lisent déjà le cookie wg_classe).
     3. Pass famille déjà sur l'appareil : le menu dit « Mon Pass » et le pied de page n'essaie plus de le vendre. */
  function menuCommun() {
    var nav = document.querySelector('nav.wg-jeux'); if (!nav) return;
    var autres = nav.querySelector('.wg-autres'), dictee = nav.querySelector('[data-wg=dictee]'), pass = nav.querySelector('.wg-pass');
    if (autres) {
      document.addEventListener('click', function (e) { if (autres.open && !autres.contains(e.target)) autres.open = false; });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && autres.open) { autres.open = false; autres.querySelector('summary').focus(); } });
    }
    if (dictee && !dictee.hasAttribute('aria-current')) dictee.addEventListener('click', function () {
      var c = lireCookie('wg_classe');
      dictee.href = 'https://dictee.wagramconseil.fr/' + (/^(CP|CE1|CE2|CM1|CM2)$/.test(c) ? '?classe=' + c.toLowerCase() : '');
    });
    if (lireCookie('wg_codes').split('.').some(function (c) { return /^PA-/i.test(c); })) {
      document.documentElement.classList.add('wg-pass-actif');
      if (pass) pass.textContent = 'Mon Pass';
    }
  }

  function lancer() {
    boutonBarre();
    menuCommun();
    if (location.hash === '#sauvegarde' || location.hash === '#compte' || /[?&]compte\b/.test(location.search) || /[?&]sauvegarde\b/.test(location.search)) ouvrir(); // lien direct : …/?sauvegarde
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {} // Chrome, Android : demande à ne pas effacer
    if (cle()) poserCle(cle()); // réécrit le cookie à chaque visite (Safari limite à 7 jours les cookies posés en JavaScript)
    if (lireCookie('wg_codes')) poserCookie('wg_codes', lireCookie('wg_codes')); // idem pour les codes d'achat
    if (!reprendre()) synchroniser().then(demarrer).then(quiJoue, quiJoue);
    window.addEventListener('hashchange', reprendre);
    setInterval(function () { if (cle()) pousser(false, false); else demarrer(); }, 20000);
    var partir = function () { if (cle()) pousser(true, false); };
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') partir(); });
    window.addEventListener('pagehide', partir);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', lancer); else lancer();
})();
