/* Donner envie de revenir jouer (05/12/2026, demande de Matthieu « essaie tout », « léger, fluide, épuré »).
   Même fichier dans les dépôts wggaming/maths, francais, anglais, sciences, et depuis le 12/12/2026 geographie, histoire et dictee (carte, frise, dictée :
   M.sansDefi, M.sansEclair (dictée : pas de badge éclair, on n'écrit pas vite), M.mot, M.aide, M.deNom, M.teinte, M.site décrivent le jeu ; leur js/commun.js fournit les mêmes fonctions WG) : le garder identique partout. Chargé après commun.js.
   Garde-fous enfants : pas de minuteur, pas de récompense au hasard, pas de notification, jamais de comparaison avec d'autres enfants,
   aucun prix ici. Le prénom reste sur l'appareil (nom du profil, et cookie wg_enfants partagé par les jeux *.wagramconseil.fr) et n'est jamais envoyé.
   1. Série de jours 🔥 : cookie wg_serie (domaine .wagramconseil.fr, partagé par tous les jeux) = AAAAMMJJ.serie.record ; un jour de repos est pardonné.
   2. Autocollants : un animal fixe par jeu, gagné quand le jeu est maîtrisé (3 étoiles).
   3. Mon album (bouton 📒 de l'accueil, et « Voir mon album » quand un autocollant est gagné) : le chemin des jeux de la classe, les jeux réussis s'allument, l'étape suivante est proposée (rien n'est bloqué).
   4. Défi du jour : 5 questions mélangées de la classe, une fois par jour, gratuit, ne compte pas dans les 3 parties gratuites.
   5. Record personnel : meilleur score de chaque jeu (« Nouveau record ! »).
   6. Félicitations à voix haute avec le prénom de l'enfant.
   7. Badges éclair ⚡ (11/12/2026, demande de Matthieu « un enjeu de rapidité qui débloque d'autres badges ») : un jeu fini sans faute
      en moins du temps à battre (moteur.js, seuilEclair : quelques secondes par question selon la classe + temps de lecture). Pas de minuteur
      affiché pendant la partie : le temps et le temps à battre ne s'affichent qu'à la fin. Temps actif seulement (page visible).
   8. Cadeau (11/12/2026, demande de Matthieu) : album complet (tous les autocollants de la classe) = une image cadeau à son prénom,
      à garder (photos) ou imprimer ; tous les badges éclair en plus = la même image en version or.
   Le prénom est demandé à la fin de 3 parties au plus (« Non merci » arrête tout de suite).
   Mesure GoatCounter : retour-1j / retour-2-7j / retour-8j-plus (revisite un autre jour), serie-<n>, jour-lance, jour-fin-<score>, aventure-vue, autocollant, record, prenom-oui / prenom-non, eclair, cadeau-gagne, cadeau-or-gagne, cadeau-vu, cadeau-garde, cadeau-imprime. */
(function () {
  'use strict';
  var W = window.WG, esc = W.esc, store = W.store;
  var ANIMAUX = ['🦊', '🐼', '🦁', '🐯', '🐨', '🐸', '🐵', '🦉', '🐧', '🐢', '🦋', '🐙', '🦄', '🐬', '🦒', '🦓', '🐘', '🦔', '🐿️', '🦩', '🦜', '🐳', '🦀', '🐞', '🐝', '🦌', '🐰', '🐻', '🐮', '🐷', '🐔', '🦆', '🦢', '🐴', '🦭', '🐊', '🦦', '🦥', '🦘', '🐹', '🐱', '🐶', '🦫', '🐠', '🐌', '🦎', '🐍', '🦕', '🦖', '🐲', '🐑', '🐐', '🐫', '🦙', '🦚', '🦇', '🐺', '🦡', '🐾', '🐉'];

  function jour(dt) { dt = dt || new Date(); return dt.getFullYear() * 10000 + (dt.getMonth() + 1) * 100 + dt.getDate(); }
  function ecart(a, b) { /* jours entre deux AAAAMMJJ */
    var d = function (x) { return Date.UTC(Math.floor(x / 10000), Math.floor(x / 100) % 100 - 1, x % 100); };
    return Math.round((d(b) - d(a)) / 864e5);
  }

  /* ---------- 1. série de jours (cookie partagé : jouer à la dictée ou aux maths compte pareil) ---------- */
  function lireSerie() {
    var p = (W.reglage('wg_serie') || '').split('.'), j = +p[0] || 0, n = +p[1] || 0, r = +p[2] || 0;
    if (j && ecart(j, jour()) > 2) n = 0; /* plus d'un jour de repos : la série repart de zéro (le record reste) */
    return { j: j, n: n, r: Math.max(r, n) };
  }
  /* parties finies par jour et par enfant, pour le tableau de bord parents (js/bilan.js) : les 60 derniers jours de jeu */
  function noterJour() {
    var k = 'jours-' + W.profil().id, l = store.get(k, null), o = {}, t = jour();
    if (!l || typeof l !== 'object' || Array.isArray(l)) l = {};
    l[t] = (+l[t] || 0) + 1;
    Object.keys(l).sort().slice(-60).forEach(function (x) { o[x] = l[x]; });
    store.set(k, o);
  }
  function jouerAujourdhui() { /* appelé à la fin de chaque partie ; renvoie la série si elle vient d'augmenter */
    noterJour();
    var s = lireSerie(), t = jour();
    if (s.j === t) return null;
    s.n = s.j && ecart(s.j, t) <= 2 ? s.n + 1 : 1; s.j = t; s.r = Math.max(s.r, s.n);
    W.poserCookie('wg_serie', s.j + '.' + s.n + '.' + s.r);
    if (s.n > 1) W.track('serie-' + Math.min(s.n, 30));
    return s;
  }

  /* ---------- prénom (sur l'appareil seulement, partagé entre les jeux Wagram par cookie) ---------- */
  function prenom() { var n = W.profil().nom; return n && n !== 'Moi' ? n : ''; }
  var poserPrenom = W.poserPrenom; /* commun.js : le prénom vaut aussi dans les autres jeux (cookie wg_enfants) */
  /* « Non merci » vaut pour tous les jeux (cookie wg_sans_prenom) */
  function sansPrenom() { return W.reglage('wg_sans_prenom') === '1' || store.get('prenom-non', false); }

  /* ---------- 2. et 3. autocollants et aventure ---------- */
  /* un animal par jeu, jamais deux fois le même dans l'album d'une classe (11/12 : avant, le papillon ou le dauphin revenaient deux fois) ;
     chaque jeu garde l'animal qu'il avait, seuls les doublons prennent le premier animal libre */
  var animaux = {};
  function animal(M, id) {
    if (!animaux[M.id]) {
      var t = animaux[M.id] = {}, pris = {};
      M.ateliers.forEach(function (a, i) {
        pris[a.niv] = pris[a.niv] || {};
        var x = ANIMAUX[i % ANIMAUX.length];
        if (pris[a.niv][x]) x = ANIMAUX.filter(function (y) { return !pris[a.niv][y]; })[0] || x;
        pris[a.niv][x] = 1; t[a.id] = x;
      });
    }
    return animaux[M.id][id] || ANIMAUX[0];
  }
  function compte(M, niv, d) {
    var l = M.ateliers.filter(function (a) { return a.niv === niv; }), b = d.best || {}, z = d.ecl || {};
    return { l: l, faits: l.filter(function (a) { return b[a.id]; }).length, colles: l.filter(function (a) { return b[a.id] >= 3; }).length, eclairs: l.filter(function (a) { return z[a.id]; }).length };
  }
  function pluriel(n, mot) { return n + ' ' + mot + (n > 1 ? 's' : ''); }
  function duree(ms) { var s = Math.max(1, Math.round(ms / 1000)), m = Math.floor(s / 60); s = s % 60; return m ? m + ' min' + (s ? ' ' + (s < 10 ? '0' : '') + s + ' s' : '') : s + ' s'; }
  function aventure(M, niv, d, lancer) {
    var c = compte(M, niv, d), b = d.best || {}, suite = c.l.filter(function (a) { return !b[a.id]; })[0] || c.l.filter(function (a) { return (b[a.id] || 0) < 3; })[0];
    W.track('aventure-vue');
    var z = d.ecl || {}, reste = c.l.length - c.colles, resteE = M.sansEclair ? 1 : c.l.length - c.eclairs, mot = M.mot || { s: 'jeu', p: 'jeux', r: 'réussi' };
    var m = W.modal('<h2>Mon album ' + esc(W.du(niv)) + '</h2><p class="petit">' + c.faits + ' ' + (c.faits > 1 ? mot.p : mot.s) + ' ' + mot.r + (c.faits > 1 ? 's' : '') + ' sur ' + c.l.length + ' · ' + pluriel(c.colles, 'autocollant') +
      (M.sansEclair ? '. ' + esc(M.aide || '') : ' · ⚡ ' + pluriel(c.eclairs, 'badge') + ' éclair. Un jeu à 3 étoiles = un animal pour ton album. Sans faute et très vite = un badge éclair ⚡.') + '</p>' +
      '<ol class="chemin">' + c.l.map(function (a) {
        var e = b[a.id] || 0;
        return '<li class="' + (e >= 3 ? 'colle' : e ? 'fait' : '') + (z[a.id] ? ' eclair' : '') + (suite && a.id === suite.id ? ' suite' : '') + '"><button type="button" data-a="' + a.id + '" title="' + esc(a.titre) + '" aria-label="' + esc(a.titre) + (e >= 3 ? ', autocollant gagné' : e ? ', réussi' : '') + (z[a.id] ? ', badge éclair' : '') + '">' + (e >= 3 ? animal(M, a.id) : a.emoji) + '</button></li>';
      }).join('') + '</ol>' +
      (suite ? '<p class="petit cadeau-tease">🎁 Album rempli = une image cadeau' + (prenom() ? ' à ton prénom' : '') + '. Encore ' + pluriel(reste, 'autocollant') + ' !</p><div class="go"><button class="btn main" type="button" data-a="' + suite.id + '">▶ Étape suivante : ' + esc(suite.titre) + '</button></div>'
        : '<p><b>Tout l\'album ' + esc(W.du(niv)) + ' est rempli. Bravo !</b></p><div class="go"><button class="btn main" type="button" data-cadeau="">🎁 Ouvrir mon cadeau</button>' + (resteE ? '' : '<button class="btn main or" type="button" data-cadeau="or">🏅 Mon cadeau en or</button>') + '</div>' +
          (resteE && !M.sansEclair ? '<p class="petit cadeau-tease">⚡ Encore ' + pluriel(resteE, 'badge') + ' éclair pour gagner la version en or de ton cadeau !</p>' : '')) +
      '<p class="petit"><a href="https://jeux.wagramconseil.fr/parents.html?src=' + (M.site || M.id) + '">📊 Pour les parents : tous les progrès</a></p>');
    m.querySelectorAll('[data-a]').forEach(function (x) { x.addEventListener('click', function () { m.close(); lancer(x.getAttribute('data-a')); }); });
    m.querySelectorAll('[data-cadeau]').forEach(function (x) { x.addEventListener('click', function () { m.close(); cadeau(M, niv, x.getAttribute('data-cadeau') === 'or'); }); });
  }

  /* ---------- 8. cadeau : l'image de l'album complet (version or avec tous les badges éclair) ---------- */
  var TEINTES = { maths: ['#5b6cff', '#8e5cf7'], francais: ['#ff5c7c', '#ff9f43'], anglais: ['#2446a8', '#d9344a'], sciences: ['#10b07f', '#1a9fd8'] };
  var DE_MATIERE = { maths: 'de maths', francais: 'de français', anglais: 'd\'anglais', sciences: 'de sciences' };
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif', POLICE = 'Fredoka,"Trebuchet MS",system-ui,sans-serif';
  function dateCadeau(M, niv, or) { /* la date du jour où l'album a été rempli : elle reste la même sur l'image */
    var k = 'cadeau' + (or ? '-or-' : '-') + M.id + '-' + niv + '-' + W.profil().id, j = store.get(k, 0);
    if (!j) { j = jour(); store.set(k, j); W.track(or ? 'cadeau-or-gagne' : 'cadeau-gagne'); }
    return (j % 100 === 1 ? '1er' : j % 100) + ' ' + MOIS[Math.floor(j / 100) % 100 - 1] + ' ' + Math.floor(j / 10000);
  }
  function graine(t) { var h = 2166136261; for (var i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return function () { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
  function arrondi(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function ecrire(g, t, x, y, taille, poids, max) { /* le texte rétrécit s'il est trop long (prénom long) */
    do { g.font = poids + ' ' + taille + 'px ' + POLICE; taille -= 2; } while (g.measureText(t).width > max && taille > 20);
    g.fillText(t, x, y);
  }
  function dessiner(M, niv, or, quand) {
    var L = 1200, H = 1600, cv = document.createElement('canvas'), g = cv.getContext('2d'), c = compte(M, niv, W.data(M.id)), p = prenom(), hasard = graine(M.id + niv);
    cv.width = L; cv.height = H;
    var t = or ? ['#f7b733', '#e2852b'] : TEINTES[M.id] || M.teinte || TEINTES.maths, fond = g.createLinearGradient(0, 0, L, H);
    fond.addColorStop(0, t[0]); fond.addColorStop(1, t[1]); g.fillStyle = fond; g.fillRect(0, 0, L, H);
    /* rayons de soleil derrière le trophée */
    g.save(); g.translate(L / 2, 420); g.fillStyle = 'rgba(255,255,255,.10)';
    for (var i = 0; i < 18; i++) { g.rotate(Math.PI / 9); g.beginPath(); g.moveTo(0, 0); g.lineTo(-90, -1300); g.lineTo(90, -1300); g.closePath(); g.fill(); }
    g.restore();
    /* confettis (toujours les mêmes pour un même album) */
    var cols = ['#ffd166', '#ef476f', '#06d6a0', '#4d96ff', '#ffffff', '#ff8c42'];
    for (i = 0; i < 90; i++) { g.save(); g.translate(hasard() * L, hasard() * H); g.rotate(hasard() * 6.3); g.globalAlpha = .55; g.fillStyle = cols[i % cols.length]; if (i % 3) g.fillRect(-9, -4, 18, 8); else { g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); } g.restore(); }
    /* ruban du titre */
    g.fillStyle = '#b8860b'; g.beginPath(); g.moveTo(150, 110); g.lineTo(80, 110); g.lineTo(115, 165); g.lineTo(80, 220); g.lineTo(190, 220); g.fill();
    g.beginPath(); g.moveTo(1050, 110); g.lineTo(1120, 110); g.lineTo(1085, 165); g.lineTo(1120, 220); g.lineTo(1010, 220); g.fill();
    g.fillStyle = '#ffd23f'; arrondi(g, 150, 80, 900, 120, 22); g.fill();
    g.fillStyle = '#3b2a00'; g.textAlign = 'center'; g.textBaseline = 'middle';
    ecrire(g, or ? 'ALBUM EN OR !' : 'ALBUM COMPLET !', L / 2, 142, 76, 700, 840);
    /* médaille centrale */
    g.save(); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 30; g.shadowOffsetY = 10;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(L / 2, 420, 165, 0, 7); g.fill(); g.restore();
    g.lineWidth = 14; g.strokeStyle = '#ffd23f'; g.beginPath(); g.arc(L / 2, 420, 150, 0, 7); g.stroke();
    g.font = '190px ' + EMOJI; g.fillText(or ? '⚡' : '🏆', L / 2, 432);
    g.font = '70px ' + EMOJI; g.fillText('⭐', 300, 360); g.fillText('⭐', 900, 360); g.font = '48px ' + EMOJI; g.fillText('✨', 360, 520); g.fillText('✨', 840, 520);
    /* félicitations */
    g.fillStyle = '#fff'; g.save(); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 12; g.shadowOffsetY = 4;
    ecrire(g, 'Bravo' + (p ? ', ' + p : '') + ' !', L / 2, 670, 104, 700, 1060); g.restore();
    ecrire(g, 'Tu as rempli tout ton album ' + (DE_MATIERE[M.id] || M.deNom || '') + ' ' + W.du(niv), L / 2, 758, 46, 500, 1080);
    if (or) ecrire(g, 'et gagné tous les badges éclair ⚡', L / 2, 814, 46, 500, 1080);
    /* planche d'autocollants */
    var cy = or ? 860 : 830, ch = 1440 - cy;
    g.save(); g.shadowColor = 'rgba(0,0,0,.18)'; g.shadowBlur = 24; g.shadowOffsetY = 8; g.fillStyle = 'rgba(255,255,255,.96)'; arrondi(g, 70, cy, L - 140, ch, 44); g.fill(); g.restore();
    g.fillStyle = '#23264a'; ecrire(g, 'Mes ' + c.l.length + ' autocollants' + (or ? ' et badges éclair' : ''), L / 2, cy + 56, 40, 600, 1000);
    var n = c.l.length, zx = 110, zy = cy + 100, zw = L - 220, zh = ch - 130, cl = 1, tl = 0;
    for (var k = 3; k <= 8; k++) { var r = Math.ceil(n / k), s = Math.min(zw / k, zh / r); if (s > tl) { tl = s; cl = k; } }
    var rg = Math.ceil(n / cl), ox = zx + (zw - cl * tl) / 2, oy = zy + (zh - rg * tl) / 2;
    c.l.forEach(function (a, j) {
      var x = ox + (j % cl + .5) * tl, y = oy + (Math.floor(j / cl) + .5) * tl, rr = tl * .42;
      if (Math.floor(j / cl) === rg - 1) x += (cl - (n - (rg - 1) * cl)) * tl / 2; /* dernière ligne centrée */
      g.save(); g.translate(x, y); g.rotate((hasard() - .5) * .35);
      g.shadowColor = 'rgba(0,0,0,.18)'; g.shadowBlur = 8; g.shadowOffsetY = 3; g.fillStyle = or ? '#fff4d6' : '#fffaf0'; g.beginPath(); g.arc(0, 0, rr, 0, 7); g.fill(); g.shadowColor = 'transparent';
      g.lineWidth = Math.max(3, rr * .1); g.strokeStyle = or ? '#e2a012' : '#ffd23f'; g.stroke();
      g.font = Math.round(rr * 1.15) + 'px ' + EMOJI; g.fillText(animal(M, a.id), 0, rr * .08);
      if (or) { g.font = Math.round(rr * .5) + 'px ' + EMOJI; g.fillText('⚡', rr * .72, -rr * .72); }
      g.restore();
    });
    /* date et signature */
    g.fillStyle = '#fff'; ecrire(g, quand, L / 2, 1500, 40, 600, 1000);
    g.globalAlpha = .85; ecrire(g, 'Wagram Jeux · ' + (M.site || M.id) + '.wagramconseil.fr', L / 2, 1556, 30, 500, 1000); g.globalAlpha = 1;
    return cv;
  }
  function cadeau(M, niv, or) {
    var c = compte(M, niv, W.data(M.id));
    if (!c.l.length || c.colles < c.l.length || (or && c.eclairs < c.l.length)) return;
    W.track('cadeau-vu');
    var quand = dateCadeau(M, niv, or), p = prenom(), nom = 'cadeau-' + M.id + '-' + niv.toLowerCase() + (or ? '-or' : '') + '.png';
    var m = W.modal('<h2>🎁 Ton cadeau' + (or ? ' en or' : '') + '</h2><p class="petit">' + (or ? 'Tous les autocollants et tous les badges éclair ' : 'Tous les autocollants ') + esc(W.du(niv)) + ' : voici ton image, rien que pour toi !</p>' +
      '<div class="cadeau-boite"><p class="petit">Un instant…</p></div><div class="go"><button class="btn main" type="button" id="cad-garder">💾 Garder mon image</button><button class="btn" type="button" id="cad-imprimer">🖨️ Imprimer</button></div>');
    m.classList.add('cadeau');
    W.confettis();
    setTimeout(function () { W.dire('Bravo' + (p ? ', ' + p : '') + ' ! Ton album est complet. Voici ton cadeau' + (or ? ' en or' : '') + ' !'); }, 300);
    var pret = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('700 60px Fredoka'), document.fonts.load('500 40px Fredoka')]).catch(function () {}) : Promise.resolve();
    pret.then(function () {
      var cv = dessiner(M, niv, or, quand), img = new Image();
      img.className = 'cadeau-img'; img.alt = 'Image cadeau : album ' + (DE_MATIERE[M.id] || M.deNom || '') + ' ' + W.du(niv) + ' complet' + (p ? ', bravo ' + p : '');
      img.src = cv.toDataURL('image/png');
      var bt = m.querySelector('.cadeau-boite'); bt.innerHTML = ''; bt.appendChild(img);
      m.querySelector('#cad-garder').onclick = function () {
        W.track('cadeau-garde');
        cv.toBlob(function (b) {
          var f = window.File ? new File([b], nom, { type: 'image/png' }) : null;
          if (f && navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], title: 'Mon cadeau' }).catch(function () {});
          var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nom; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        }, 'image/png');
      };
      m.querySelector('#cad-imprimer').onclick = function () {
        W.track('cadeau-imprime'); document.body.classList.add('imprime-cadeau');
        var fini = function () { document.body.classList.remove('imprime-cadeau'); window.removeEventListener('afterprint', fini); };
        window.addEventListener('afterprint', fini); window.print(); setTimeout(fini, 60000);
      };
    });
  }

  /* ---------- 4. défi du jour ---------- */
  function cleJour(M, niv) { return 'jour-' + M.id + '-' + niv + '-' + W.profil().id; }
  function jourFait(M, niv) { return store.get(cleJour(M, niv), 0) === jour(); }

  /* ---------- la ligne discrète de l'accueil ---------- */
  function ligne(M, niv, d, seance) { /* seance : montrer « Ma séance » (matières seulement, moteur.js) */
    var s = lireSerie(), c = compte(M, niv, d), fait = jourFait(M, niv);
    return '<div class="fid">' + (M.sansDefi ? '' : /* carte, frise et dictée : pas de défi du jour (12/12/2026) */
      '<button type="button" class="fid-b' + (fait ? ' fait' : '') + '" data-fid="jour">' + (fait ? '✅ Défi du jour fait' : '🎯 Défi du jour') + '</button>') +
      (seance ? '<button type="button" class="fid-b" data-fid="seance">🗓️ Ma séance<span class="fid-l"> · 10 min</span></button>' : '') +
      '<button type="button" class="fid-b" data-fid="aventure" aria-label="Mon album : ' + c.colles + ' autocollant' + (c.colles > 1 ? 's' : '') + ' sur ' + c.l.length + '">📒 <span class="fid-l">Mon album · </span>🐾 ' + c.colles + '/' + c.l.length + (c.eclairs ? ' · ⚡ ' + c.eclairs : '') + (c.l.length && c.colles === c.l.length ? ' 🎁' : '') + '</button>' +
      (s.n ? '<span class="fid-s" title="Jours de jeu d\'affilée">🔥 ' + s.n + ' jour' + (s.n > 1 ? 's' : '') + '</span>' : '') +
      '</div>';
  }
  function brancher(zone, M, niv, d, lancer) {
    zone.querySelectorAll('[data-fid]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.getAttribute('data-fid') === 'aventure') return aventure(M, niv, d, lancer);
        if (b.getAttribute('data-fid') === 'seance') return lancer('seance');
        if (jourFait(M, niv)) return W.modal('<h2>Défi du jour fait ✅</h2><p>Tu as déjà fait le défi du jour. Un nouveau défi t\'attend demain !</p>');
        lancer('jour');
      });
    });
  }

  /* ---------- fin de partie : série, record, autocollant, félicitations ---------- */
  /* o = { M, niv, mode, a (atelier), sc, n, e (étoiles), avant (étoiles avant), rec (record avant) } ; renvoie le HTML à ajouter sous le score */
  function fin(o) {
    dernier = o;
    var lignes = [], p = prenom(), s = jouerAujourdhui(), bravo = o.e >= 2 || (o.mode === 'jour' && o.sc >= 4);
    if (o.mode === 'jour') { store.set(cleJour(o.M, o.niv), jour()); W.track('jour-fin-' + o.sc); }
    var cad = null; /* cadeau gagné à l'instant : on l'ouvre tout seul */
    if (o.mode === 'atelier' && o.duree != null && o.seuil) {
      var d = W.data(o.M.id), avantC = compte(o.M, o.niv, d);
      if (o.sc === o.n && o.duree <= o.seuil) {
        if (!(d.ecl || {})[o.a.id]) {
          d.ecl = d.ecl || {}; d.ecl[o.a.id] = 1; W.save(o.M.id, d); W.track('eclair');
          lignes.push('⚡ <b>Badge éclair gagné !</b> Sans faute en ' + duree(o.duree) + '.');
          var apresC = compte(o.M, o.niv, d);
          if (apresC.colles === apresC.l.length && apresC.eclairs === apresC.l.length && avantC.eclairs < apresC.l.length) cad = 'or';
        } else lignes.push('⚡ Sans faute en ' + duree(o.duree) + '. Badge éclair déjà gagné !');
      } else if (!(d.ecl || {})[o.a.id]) lignes.push('⏱️ ' + duree(o.duree) + ' · Badge éclair ⚡ : sans faute en moins de ' + duree(o.seuil) + '.');
    }
    if (o.mode === 'atelier' && o.e >= 3 && (o.avant || 0) < 3) {
      W.track('autocollant'); lignes.push('<b>Nouvel autocollant ' + animal(o.M, o.a.id) + '</b> pour ton album ! <button type="button" class="lien" id="fid-album">📒 Voir mon album</button>');
      var c2 = compte(o.M, o.niv, W.data(o.M.id));
      if (c2.colles === c2.l.length) cad = c2.eclairs === c2.l.length ? 'or' : 'oui';
    }
    else if (o.mode === 'atelier' && o.rec && o.sc > o.rec) { W.track('record'); lignes.push('🏆 <b>Nouveau record !</b> (avant : ' + o.rec + ')'); }
    else if (o.mode === 'atelier' && o.rec) lignes.push('Ton record : ' + Math.max(o.rec, o.sc) + ' / ' + o.n);
    if (cad) lignes.push('🎁 <b>Ton album ' + esc(W.du(o.niv)) + ' est complet !</b> <button type="button" class="lien" id="fid-cadeau" data-or="' + (cad === 'or' ? 1 : '') + '">Ouvrir mon cadeau' + (cad === 'or' ? ' en or' : '') + '</button>');
    if (s && s.n > 1) lignes.push('🔥 <b>' + s.n + ' jours d\'affilée !</b>');
    if (o.mode === 'jour') lignes.push((o.sc >= 3 ? 'Défi du jour réussi !' : 'Défi du jour terminé.') + ' Un nouveau défi t\'attend demain 🌙');
    if (cad) setTimeout(function () { cadeau(o.M, o.niv, cad === 'or'); }, 1600);
    else if (bravo) setTimeout(function () { W.dire((o.e >= 3 || o.sc === o.n ? 'Bravo' : 'Très bien') + (p ? ', ' + p : '') + ' !' + (s && s.n > 1 ? ' ' + s.n + ' jours d\'affilée !' : '')); }, 700);
    var html = lignes.length ? '<p class="fid-fin">' + lignes.join('<br>') + '</p>' : '';
    var vu = store.get('prenom-vu', 0);
    if (!p && !sansPrenom() && vu < 3 && store.set('prenom-vu', vu + 1) === undefined) html += '<form class="fid-prenom" id="fid-prenom"><label for="fid-pn">Ton prénom, pour que je te félicite ?</label><span><input class="field" id="fid-pn" maxlength="20" autocomplete="given-name" enterkeyhint="done"><button class="btn" type="submit">OK</button></span><button type="button" class="lien petit" id="fid-non">Non merci</button></form>';
    return html;
  }
  var dernier = null; /* la dernière fin de partie, pour ouvrir l'album depuis l'écran de fin */
  function brancherFin(racine, ok, lancer) {
    var cb = racine.querySelector('#fid-cadeau');
    if (cb && dernier) cb.addEventListener('click', function () { cadeau(dernier.M, dernier.niv, !!cb.getAttribute('data-or')); });
    var ab = racine.querySelector('#fid-album');
    if (ab && dernier && lancer) ab.addEventListener('click', function () { aventure(dernier.M, dernier.niv, W.data(dernier.M.id), lancer); });
    var f = racine.querySelector('#fid-prenom'); if (!f) return;
    f.addEventListener('submit', function (e) { e.preventDefault(); var v = f.querySelector('input').value.trim(); if (!v) return; poserPrenom(v); W.track('prenom-oui'); var en = W.maitre() === 'maitre' ? 'Enchanté, ' : 'Enchantée, '; f.innerHTML = '<p class="fid-fin">' + en + esc(prenom()) + ' ! 👋</p>'; W.dire(en + prenom() + ' !'); if (ok) ok(); });
    f.querySelector('#fid-non').addEventListener('click', function () { store.set('prenom-non', true); W.poserCookie('wg_sans_prenom', '1'); W.track('prenom-non'); f.remove(); });
  }

  /* ---------- mesure des retours : 1 événement par jour de visite, selon l'écart avec la visite précédente ---------- */
  (function () {
    var t = jour(), v = store.get('vu', 0);
    if (v && v !== t) { var g = ecart(v, t); W.track(g <= 1 ? 'retour-1j' : g <= 7 ? 'retour-2-7j' : 'retour-8j-plus'); }
    if (v !== t) store.set('vu', t);
  })();

  window.WGF = { ligne: ligne, brancher: brancher, fin: fin, brancherFin: brancherFin, jourFait: jourFait, serie: lireSerie, prenom: prenom, animal: animal, cadeau: cadeau };
})();
