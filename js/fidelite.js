/* Donner envie de revenir jouer (05/12/2026, demande de Matthieu « essaie tout », « léger, fluide, épuré »).
   Même fichier dans les dépôts wggaming/maths, francais, anglais et sciences : le garder identique partout. Chargé après commun.js.
   Garde-fous enfants : pas de minuteur, pas de récompense au hasard, pas de notification, jamais de comparaison avec d'autres enfants,
   aucun prix ici. Le prénom reste sur l'appareil (nom du profil, et cookie wg_enfants partagé par les jeux *.wagramconseil.fr) et n'est jamais envoyé.
   1. Série de jours 🔥 : cookie wg_serie (domaine .wagramconseil.fr, partagé par tous les jeux) = AAAAMMJJ.serie.record ; un jour de repos est pardonné.
   2. Autocollants : un animal fixe par jeu, gagné quand le jeu est maîtrisé (3 étoiles).
   3. Mon album (bouton 📒 de l'accueil, et « Voir mon album » quand un autocollant est gagné) : le chemin des jeux de la classe, les jeux réussis s'allument, l'étape suivante est proposée (rien n'est bloqué).
   4. Défi du jour : 5 questions mélangées de la classe, une fois par jour, gratuit, ne compte pas dans les 3 parties gratuites.
   5. Record personnel : meilleur score de chaque jeu (« Nouveau record ! »).
   6. Félicitations à voix haute avec le prénom de l'enfant.
   Le prénom est demandé à la fin de 3 parties au plus (« Non merci » arrête tout de suite).
   Mesure GoatCounter : retour-1j / retour-2-7j / retour-8j-plus (revisite un autre jour), serie-<n>, jour-lance, jour-fin-<score>, aventure-vue, autocollant, record, prenom-oui / prenom-non. */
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
  function jouerAujourdhui() { /* appelé à la fin de chaque partie ; renvoie la série si elle vient d'augmenter */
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
  function animal(M, id) { var i = M.ateliers.map(function (a) { return a.id; }).indexOf(id); return ANIMAUX[(i < 0 ? 0 : i) % ANIMAUX.length]; }
  function compte(M, niv, d) {
    var l = M.ateliers.filter(function (a) { return a.niv === niv; }), b = d.best || {};
    return { l: l, faits: l.filter(function (a) { return b[a.id]; }).length, colles: l.filter(function (a) { return b[a.id] >= 3; }).length };
  }
  function aventure(M, niv, d, lancer) {
    var c = compte(M, niv, d), b = d.best || {}, suite = c.l.filter(function (a) { return !b[a.id]; })[0] || c.l.filter(function (a) { return (b[a.id] || 0) < 3; })[0];
    W.track('aventure-vue');
    var m = W.modal('<h2>Mon album ' + esc(W.du(niv)) + '</h2><p class="petit">' + c.faits + ' jeu' + (c.faits > 1 ? 'x' : '') + ' réussi' + (c.faits > 1 ? 's' : '') + ' sur ' + c.l.length + ' · ' + c.colles + ' autocollant' + (c.colles > 1 ? 's' : '') + '. Un jeu à 3 étoiles = un animal pour ton album.</p>' +
      '<ol class="chemin">' + c.l.map(function (a) {
        var e = b[a.id] || 0;
        return '<li class="' + (e >= 3 ? 'colle' : e ? 'fait' : '') + (suite && a.id === suite.id ? ' suite' : '') + '"><button type="button" data-a="' + a.id + '" title="' + esc(a.titre) + '" aria-label="' + esc(a.titre) + (e >= 3 ? ', autocollant gagné' : e ? ', réussi' : '') + '">' + (e >= 3 ? animal(M, a.id) : a.emoji) + '</button></li>';
      }).join('') + '</ol>' +
      (suite ? '<div class="go"><button class="btn main" type="button" data-a="' + suite.id + '">▶ Étape suivante : ' + esc(suite.titre) + '</button></div>' : '<p><b>Tout l\'album ' + esc(W.du(niv)) + ' est rempli. Bravo !</b></p>'));
    m.querySelectorAll('[data-a]').forEach(function (x) { x.addEventListener('click', function () { m.close(); lancer(x.getAttribute('data-a')); }); });
  }

  /* ---------- 4. défi du jour ---------- */
  function cleJour(M, niv) { return 'jour-' + M.id + '-' + niv + '-' + W.profil().id; }
  function jourFait(M, niv) { return store.get(cleJour(M, niv), 0) === jour(); }

  /* ---------- la ligne discrète de l'accueil ---------- */
  function ligne(M, niv, d) {
    var s = lireSerie(), c = compte(M, niv, d), fait = jourFait(M, niv);
    return '<div class="fid">' +
      '<button type="button" class="fid-b' + (fait ? ' fait' : '') + '" data-fid="jour">' + (fait ? '✅ Défi du jour fait' : '🎯 Défi du jour') + '</button>' +
      '<button type="button" class="fid-b" data-fid="aventure" aria-label="Mon album : ' + c.colles + ' autocollant' + (c.colles > 1 ? 's' : '') + ' sur ' + c.l.length + '">📒 Mon album · 🐾 ' + c.colles + '/' + c.l.length + '</button>' +
      (s.n ? '<span class="fid-s" title="Jours de jeu d\'affilée">🔥 ' + s.n + ' jour' + (s.n > 1 ? 's' : '') + '</span>' : '') +
      '</div>';
  }
  function brancher(zone, M, niv, d, lancer) {
    zone.querySelectorAll('[data-fid]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.getAttribute('data-fid') === 'aventure') return aventure(M, niv, d, lancer);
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
    if (o.mode === 'atelier' && o.e >= 3 && (o.avant || 0) < 3) { W.track('autocollant'); lignes.push('<b>Nouvel autocollant ' + animal(o.M, o.a.id) + '</b> pour ton album ! <button type="button" class="lien" id="fid-album">📒 Voir mon album</button>'); }
    else if (o.mode === 'atelier' && o.rec && o.sc > o.rec) { W.track('record'); lignes.push('🏆 <b>Nouveau record !</b> (avant : ' + o.rec + ')'); }
    else if (o.mode === 'atelier' && o.rec) lignes.push('Ton record : ' + Math.max(o.rec, o.sc) + ' / ' + o.n);
    if (s && s.n > 1) lignes.push('🔥 <b>' + s.n + ' jours d\'affilée !</b>');
    if (o.mode === 'jour') lignes.push((o.sc >= 3 ? 'Défi du jour réussi !' : 'Défi du jour terminé.') + ' Un nouveau défi t\'attend demain 🌙');
    if (bravo) setTimeout(function () { W.dire((o.e >= 3 || o.sc === o.n ? 'Bravo' : 'Très bien') + (p ? ', ' + p : '') + ' !' + (s && s.n > 1 ? ' ' + s.n + ' jours d\'affilée !' : '')); }, 700);
    var html = lignes.length ? '<p class="fid-fin">' + lignes.join('<br>') + '</p>' : '';
    var vu = store.get('prenom-vu', 0);
    if (!p && !sansPrenom() && vu < 3 && store.set('prenom-vu', vu + 1) === undefined) html += '<form class="fid-prenom" id="fid-prenom"><label for="fid-pn">Ton prénom, pour que je te félicite ?</label><span><input class="field" id="fid-pn" maxlength="20" autocomplete="given-name" enterkeyhint="done"><button class="btn" type="submit">OK</button></span><button type="button" class="lien petit" id="fid-non">Non merci</button></form>';
    return html;
  }
  var dernier = null; /* la dernière fin de partie, pour ouvrir l'album depuis l'écran de fin */
  function brancherFin(racine, ok, lancer) {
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

  window.WGF = { ligne: ligne, brancher: brancher, fin: fin, brancherFin: brancherFin, jourFait: jourFait, serie: lireSerie, prenom: prenom, animal: animal };
})();
