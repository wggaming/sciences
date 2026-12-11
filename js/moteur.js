/* Moteur des jeux par matière : accueil par niveau (ateliers), parties de 10 questions, contrôle noté sur 20, révision des erreurs.
   Même fichier dans les dépôts wggaming/maths, francais, anglais et sciences : le garder identique partout.
   Le contenu vient de window.MATIERE = { id, niveaux: ['CP', 'CE1', 'CM1', 'CM2'], ateliers: [...] } (fichier js/<matière>.js).
   Atelier : { id, niv, titre, emoji, desc, n, audio, lang, options, gen: function (R) { return question; } } ; « Aller plus loin » : window.PLUS[id] (js/plus.js)
   Réglages (demande de Matthieu, 08/12 : « doubles et moitiés : s'arrêter à 10, 20 ou 50 », réviser juste sa leçon) :
     options: [{ id, titre, un (un seul choix, sinon cases à cocher), choix: [[valeur, libellé], …], def (valeur, ou liste pour les cases) }].
     Avant la partie, l'enfant choisit ; c'est retenu sur l'appareil. Le générateur lit R.opt(id, défaut) : la valeur, ou la liste cochée.
     Contrôle, défi du jour, « Mes erreurs » et tests : réglages par défaut (tout le programme du jeu).
   Question : { cle, vis (html), q (html), dit (texte lu, ou [[texte,'fr'],[texte,'en']]), choix: [{ t (html), v, dit }] ou ['a','b'],
               rep (valeur juste), saisie ('nombre' ou 'decimal' : clavier à la place des choix), expl (html si erreur), cols } */
(function () {
  'use strict';
  var M = window.MATIERE, W = window.WG, F = window.WGF, $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = W.esc;

  /* ---------- aides au tirage, passées aux générateurs ---------- */
  var R = {
    ent: function (a, b) { return a + Math.floor(Math.random() * (b - a + 1)); },
    un: function (l) { return l[Math.floor(Math.random() * l.length)]; },
    mel: W.shuffle,
    /* n valeurs distinctes de l (sans exclure) */
    tirer: function (l, n, sauf) { return W.shuffle(l.filter(function (x) { return sauf === undefined || x !== sauf; })).slice(0, n); },
    /* QCM : la bonne réponse + des leurres distincts, mélangés */
    qcm: function (bonne, leurres, n) {
      var vus = {}, l = [bonne];
      vus[String(bonne)] = 1;
      leurres.forEach(function (x) { if (l.length < (n || 4) && !vus[String(x)]) { vus[String(x)] = 1; l.push(x); } });
      return W.shuffle(l);
    },
    /* réglage choisi pour la partie (voir « Réglages » plus haut) ; d : valeur si le jeu est lancé sans réglage */
    opt: function (id, d) { var o = R.o || {}; return o[id] !== undefined ? o[id] : d; },
    /* éléments d'une banque dont le groupe est coché : cle(x) donne le groupe de x */
    coches: function (id, l, cle) { var c = R.opt(id, null); if (!Array.isArray(c)) return l; var f = l.filter(function (x) { return c.indexOf(cle(x)) >= 0; }); return f.length ? f : l; },
    nb: function (x) { return String(x).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' '); },
    /* nombres en lettres (français, orthographe traditionnelle avec tirets) jusqu'à 999 999 999 */
    lettres: lettres
  };
  function lettres(n) {
    var U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
    var D = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
    function c99(n) {
      if (n < 20) return U[n];
      var d = Math.floor(n / 10), u = n % 10;
      if (d === 7 || d === 9) return D[d] + (d === 7 && u === 1 ? ' et ' : '-') + U[10 + u];
      if (d === 8) return u ? D[8] + '-' + U[u] : 'quatre-vingts';
      return D[d] + (u === 1 ? ' et un' : u ? '-' + U[u] : '');
    }
    function c999(n, fin) {
      var c = Math.floor(n / 100), r = n % 100, s = '';
      if (c) s = (c > 1 ? U[c] + ' ' : '') + 'cent' + (c > 1 && !r && fin ? 's' : '');
      if (r) s += (s ? ' ' : '') + (r === 80 && !fin ? 'quatre-vingt' : c99(r));
      return s;
    }
    if (n === 0) return 'zéro';
    var mi = Math.floor(n / 1e6), k = Math.floor(n / 1000) % 1000, r = n % 1000, out = [];
    if (mi) out.push(c999(mi, true) + ' million' + (mi > 1 ? 's' : ''));
    if (k) out.push(k === 1 ? 'mille' : c999(k, false) + ' mille');
    if (r) out.push(c999(r, true));
    return out.join(' ');
  }

  /* ---------- état ---------- */
  var S = { niv: null, at: null, q: [], i: 0, score: 0, rate: [], fini: false, mode: 'atelier' };
  var zone = $('#zone');
  function ateliers(niv) { return M.ateliers.filter(function (a) { return a.niv === niv; }); }
  function parId(id) { return M.ateliers.filter(function (a) { return a.id === id; })[0]; }
  /* 3 parties gratuites par matière (sur l'appareil), puis version complète (consigne de Matthieu, 02/12) */
  var GRATUITES = 3;
  function reste() { return Math.max(0, GRATUITES - (+W.store.get('parties-' + M.id, 0) || 0)); }
  function libre(a) { return W.droit() || reste() > 0; }
  function D() { return W.data(M.id); }
  function etoiles(sc, n) { var r = sc / n; return r >= .95 ? 3 : r >= .75 ? 2 : r >= .5 ? 1 : 0; }
  function majEtoiles() {
    var d = D(), t = 0; Object.keys(d.best || {}).forEach(function (k) { t += d.best[k] || 0; });
    $('#etoiles').textContent = t;
    $('#profil').textContent = '👤 ' + W.profil().nom;
  }
  function choixNorm(q) {
    return (q.choix || []).map(function (c) { return typeof c === 'object' ? c : { t: esc(c), v: c }; });
  }
  function texte(h) { var d = document.createElement('div'); d.innerHTML = h; return d.textContent; }
  /* Anti-répétition d'une partie à l'autre : on retient (par appareil) les 60 dernières questions de chaque jeu
     et on les évite tant que le jeu en a d'autres en réserve (demande de Matthieu, 06/12 : « varier les questions »). */
  function empreinte(c) { var h = 5381; c = String(c); for (var i = 0; i < c.length; i++) h = ((h * 33) ^ c.charCodeAt(i)) >>> 0; return h.toString(36); }
  /* ---------- réglages d'un jeu ---------- */
  function optDefaut(a) {
    var o = {}; (a.options || []).forEach(function (g) { o[g.id] = g.def !== undefined ? g.def : g.un ? g.choix[0][0] : g.choix.map(function (c) { return c[0]; }); }); return o;
  }
  function optLues(a) {
    var o = optDefaut(a), s = W.store.get('opt-' + M.id + '-' + a.id, null) || {};
    (a.options || []).forEach(function (g) {
      var ok = g.choix.map(function (c) { return c[0]; }), v = s[g.id];
      if (g.un) { if (ok.indexOf(v) >= 0) o[g.id] = v; }
      else if (Array.isArray(v)) { v = ok.filter(function (x) { return v.indexOf(x) >= 0; }); if (v.length) o[g.id] = v; }
    });
    return o;
  }
  function optHasard(a) { /* pour les tests : un réglage tiré au hasard */
    var o = {}; (a.options || []).forEach(function (g) { var l = g.choix.map(function (c) { return c[0]; }); o[g.id] = g.un ? R.un(l) : W.shuffle(l).slice(0, R.ent(1, l.length)); }); return o;
  }
  function optResume(a, o) { /* « jusqu'à 20 · les doubles » : rappel du réglage dans la barre du jeu */
    var t = [];
    (a.options || []).forEach(function (g) {
      var v = o[g.id], tous = !g.un && v.length === g.choix.length, def = g.un && v === optDefaut(a)[g.id];
      if (tous || def) return;
      var lib = g.choix.filter(function (c) { return g.un ? c[0] === v : v.indexOf(c[0]) >= 0; }).map(function (c) { return c[1]; });
      t.push((g.court ? g.court + ' ' : '') + lib.join(', '));
    });
    return t.join(' · ');
  }
  function fabriquer(a, n, o) {
    R.o = o || optDefaut(a);
    var l = [], vus = {}, essais = 0, cleVu = 'vu-' + M.id + '-' + a.id, recents = W.store.get(cleVu, []) || [], deja = {};
    recents.forEach(function (k) { deja[k] = 1; });
    while (l.length < n && essais++ < n * 40) {
      var q = a.gen(R); q.at = a.id;
      if (!q.cle) q.cle = texte(q.q || '') + '|' + String(q.rep);
      var e = empreinte(q.cle);
      if (vus[q.cle] && essais < n * 35) continue;
      if (deja[e] && essais < n * 15) continue;
      vus[q.cle] = 1; l.push(q); recents.push(e);
    }
    W.store.set(cleVu, recents.slice(-60));
    return l;
  }

  /* ---------- accueil ---------- */
  function niveau(n) {
    S.niv = n; W.store.set('niv-' + M.id, n); W.poserCookie('wg_classe', n);
    document.querySelectorAll('#niveaux button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-n') === n); });
    if (location.hash.slice(1) !== n.toLowerCase()) history.replaceState(null, '', '#' + n.toLowerCase());
    accueil();
  }
  function accueil() {
    S.at = null; S.mode = 'accueil'; W.store.set('dernier', null);
    try { speechSynthesis.cancel(); } catch (e) {}
    document.body.classList.remove('en-jeu');
    var d = D(), plein = W.droit(), nErr = Object.keys(d.erreurs || {}).filter(function (k) { var q = d.erreurs[k]; var a = parId(q.at); return a && a.niv === S.niv; }).length;
    var html = (plein ? '' : '<p class="restant">' + (reste() ? '🎁 ' + reste() + (reste() > 1 ? ' parties gratuites restantes' : ' partie gratuite restante') : 'Les 3 parties gratuites sont terminées') + '</p>') + (F ? F.ligne(M, S.niv, d) : '') + '<div class="ateliers">' + ateliers(S.niv).map(function (a) {
      var e = d.best[a.id] || 0;
      return '<button class="atelier' + (libre(a) ? '' : ' ferme') + '" type="button" data-a="' + a.id + '"><span class="em" aria-hidden="true">' + a.emoji + '</span><b>' + esc(a.titre) + '</b><span class="desc">' + esc(a.desc) + '</span>' +
        '<span class="st" aria-label="' + e + ' étoiles sur 3">' + (libre(a) ? '★★★'.slice(0, e) + '<i>' + '★★★'.slice(e) + '</i>' : '🔒') + '</span></button>';
    }).join('') +
      '<button class="atelier special' + (plein ? '' : ' ferme') + '" type="button" data-a="controle"><span class="em" aria-hidden="true">📝</span><b>Contrôle</b><span class="desc">20 questions de tout le programme ' + W.du(S.niv) + ', noté sur 20</span><span class="st">' + (plein ? '' : '🔒') + '</span></button>' +
      '<button class="atelier special' + (plein ? '' : ' ferme') + '" type="button" data-a="erreurs"><span class="em" aria-hidden="true">🔁</span><b>Mes erreurs</b><span class="desc">' + (plein ? (nErr ? nErr + ' à revoir' : 'Rien à revoir pour l\'instant') : 'On révise ce qui coince') + '</span><span class="st">' + (plein ? '' : '🔒') + '</span></button>' +
      '</div>' +
      (W.maitre() ? '<p class="voix-lien"><button type="button" class="lien" id="ch-voix">🗣️ Voix ' + (W.maitre() === 'maitre' ? 'd\'homme (maître)' : 'de femme (maîtresse)') + ' · changer</button></p>' : '');
    var c = enCours();
    if (c) html = '<div class="reprise"><p>⏸️ Partie en cours : <b>' + c.emoji + ' ' + esc(c.titre) + '</b>' + (c.niv !== S.niv ? ' (' + esc(W.nomCl(c.niv)) + ')' : '') + ', question ' + (c.i + 1) + ' sur ' + c.q.length + '</p><div class="go"><button class="btn main" type="button" id="rep-ok">▶ Reprendre</button><button class="btn" type="button" id="rep-non">↺ Recommencer</button></div></div>' + html;
    zone.innerHTML = html;
    if (c) { $('#rep-ok').addEventListener('click', function () { reprendre(c); }); $('#rep-non').addEventListener('click', function () { recommencer(c); }); }
    var cv = $('#ch-voix'); if (cv) cv.addEventListener('click', function () { W.setMaitre(W.maitre() === 'maitre' ? 'maitresse' : 'maitre'); W.dire('Bonjour ! C\'est moi qui vais te lire les questions.'); accueil(); });
    zone.querySelectorAll('[data-a]').forEach(function (b) { b.addEventListener('click', function () { lancer(b.getAttribute('data-a')); }); });
    if (F) F.brancher(zone, M, S.niv, d, lancer);
    majEtoiles();
    var si = document.querySelectorAll('.si-gratuit'); si.forEach(function (x) { x.hidden = plein; });
  }

  /* ---------- parties ---------- */
  function lancer(id, direct) {
    /* 1re partie : « maîtresse ou maître ? » choisit la voix (la partie démarre dans le même geste, pour l'iPhone) */
    if (!W.maitre()) return W.demanderMaitre(function () { lancer(id, direct); });
    var plein = W.droit();
    /* Défi du jour (js/fidelite.js) : 5 questions de 5 jeux différents de la classe, gratuit, hors des 3 parties gratuites */
    if (id === 'jour') {
      W.track('jour-lance');
      var lj = []; W.shuffle(ateliers(S.niv)).slice(0, 5).forEach(function (x) { lj = lj.concat(fabriquer(x, 1)); });
      return partie({ id: 'jour', titre: 'Défi du jour', emoji: '🎯' }, lj, 'jour');
    }
    if (id === 'controle' || id === 'erreurs') {
      if (!plein) return verrou(id === 'controle' ? 'Le contrôle noté sur 20 fait partie de la version complète' : 'La révision des erreurs fait partie de la version complète', id);
      var l;
      if (id === 'controle') {
        var at = ateliers(S.niv); l = [];
        var tours = 0; while (l.length < 20 && tours++ < 10) W.shuffle(at).forEach(function (a) { if (l.length < 20) l = l.concat(fabriquer(a, 1)); });
        l = W.shuffle(l).slice(0, 20);
      } else {
        var d = D(); l = Object.keys(d.erreurs || {}).map(function (k) { return d.erreurs[k]; }).filter(function (q) { var a = parId(q.at); return a && a.niv === S.niv; });
        if (!l.length) { W.modal('<h2>Bravo 🎉</h2><p>Aucune erreur à revoir ' + W.au(S.niv) + '. Joue un atelier : les questions ratées viendront ici.</p>'); return; }
        l = W.shuffle(l).slice(0, 10);
      }
      return partie({ id: id, titre: id === 'controle' ? 'Contrôle ' + W.du(S.niv) : 'Mes erreurs', emoji: id === 'controle' ? '📝' : '🔁' }, l, id);
    }
    var a = parId(id);
    if (!libre(a)) { W.track('verrou-' + a.id); return verrou('« ' + a.titre + ' » fait partie de la version complète', a.id); }
    if (a.options && !direct) return reglage(a);
    if (!plein) W.store.set('parties-' + M.id, GRATUITES - reste() + 1);
    W.track('atelier-' + a.id + (plein ? '-payant' : '-gratuit'));
    var o = optLues(a), r = a.options ? optResume(a, o) : '';
    partie(r ? Object.create(a, { titre: { value: a.titre + ' · ' + r } }) : a, fabriquer(a, a.n || 10, o), 'atelier');
  }
  /* Écran « Qu'est-ce que tu révises ? » avant un jeu qui a des réglages : gros boutons à toucher (tablette, téléphone),
     cases à cocher (au moins une) ou choix unique, dernier choix déjà sélectionné, puis « C'est parti ». */
  function reglage(a) {
    S.at = a; S.mode = 'reglage';
    document.body.classList.add('en-jeu');
    var o = optLues(a);
    zone.innerHTML = '<div class="jeu"><div class="barre"><button class="btn retour" type="button" id="retour" aria-label="Retour aux ateliers">←</button><b class="titre">' + a.emoji + ' ' + esc(a.titre) + '</b></div>' +
      '<div class="card reglage"><h2>Qu\'est-ce que tu révises ?</h2>' + a.options.map(function (g, gi) {
        return '<p class="regl-t">' + esc(g.titre) + (g.un ? '' : ' <span class="petit">(plusieurs choix possibles)</span>') + '</p><div class="regl' + (g.un ? '' : ' cases') + '" role="group" aria-label="' + esc(g.titre) + '">' +
          g.choix.map(function (c, ci) { return '<button class="btn" type="button" data-g="' + gi + '" data-c="' + ci + '">' + esc(c[1]) + '</button>'; }).join('') + '</div>' +
          (!g.un && g.choix.length > 3 ? '<p class="regl-tout"><button type="button" class="lien" data-tout="' + gi + '">Tout cocher</button> · <button type="button" class="lien" data-rien="' + gi + '">Tout décocher</button></p>' : '');
      }).join('') + '<p class="regl-msg" id="regl-msg" aria-live="polite"></p><div class="go"><button class="btn main" type="button" id="parti">▶ C\'est parti !</button></div></div>' + plusLoin(a, 'atelier') + '</div>';
    function maj() {
      zone.querySelectorAll('[data-g]').forEach(function (b) {
        var g = a.options[+b.getAttribute('data-g')], v = g.choix[+b.getAttribute('data-c')][0];
        b.setAttribute('aria-pressed', g.un ? o[g.id] === v : o[g.id].indexOf(v) >= 0);
      });
    }
    zone.querySelectorAll('[data-g]').forEach(function (b) {
      b.addEventListener('click', function () {
        var g = a.options[+b.getAttribute('data-g')], v = g.choix[+b.getAttribute('data-c')][0];
        $('#regl-msg').textContent = '';
        if (g.un) o[g.id] = v;
        else {
          var i = o[g.id].indexOf(v);
          if (i < 0) o[g.id] = g.choix.map(function (c) { return c[0]; }).filter(function (x) { return x === v || o[g.id].indexOf(x) >= 0; });
          else o[g.id] = o[g.id].filter(function (x) { return x !== v; });
        }
        maj();
      });
    });
    zone.querySelectorAll('[data-tout],[data-rien]').forEach(function (b) {
      b.addEventListener('click', function () { var t = b.hasAttribute('data-tout'), g = a.options[+b.getAttribute(t ? 'data-tout' : 'data-rien')]; o[g.id] = t ? g.choix.map(function (c) { return c[0]; }) : []; $('#regl-msg').textContent = ''; maj(); });
    });
    maj();
    $('#retour').addEventListener('click', accueil);
    $('#parti').addEventListener('click', function () {
      if (a.options.some(function (g) { return !g.un && !o[g.id].length; })) { $('#regl-msg').textContent = 'Coche au moins un choix.'; return; }
      W.store.set('opt-' + M.id + '-' + a.id, o);
      var r = optResume(a, o); if (r) W.track('reglage-' + a.id);
      lancer(a.id, true);
    });
    window.scrollTo(0, Math.max(0, zone.getBoundingClientRect().top + window.scrollY - 60));
  }
  /* Clic sur un jeu verrouillé (consigne de Matthieu : aucun prix avant la fin des parties gratuites).
     S'il reste des parties gratuites : message doux et un jeu gratuit proposé tout de suite, pas de prix.
     Sinon : l'offre, avec ce que débloque le jeu cliqué et un mot pour que l'enfant montre l'écran à un parent.
     Mesure GoatCounter : verrou-doux-<id> → verrou-doux-jeu (l'enfant rejoue) ; verrou-<id> → offre-vue-verrou → clic-achat-verrou. */
  function verrou(raison, id) {
    if (W.droit()) return;
    var r = reste();
    if (!r) return W.offre(raison, false, { src: 'verrou', intro: 'Les 3 parties gratuites sont terminées. 👋 Montre cet écran à un parent : la version complète ouvre tous les jeux, sans abonnement.' });
    W.track('verrou-doux-' + id);
    var l = ateliers(S.niv), d = D(), pas = l.filter(function (x) { return !(d.best || {})[x.id]; });
    var sug = R.un(pas.length ? pas : l);
    var m = W.modal('<h2>' + esc(raison) + '</h2><p>Tu as encore <b>' + r + (r > 1 ? ' parties gratuites' : ' partie gratuite') + '</b> : essaie ce jeu !</p>' +
      '<button class="atelier suggere" type="button" data-jouer="' + sug.id + '"><span class="em" aria-hidden="true">' + sug.emoji + '</span><b>' + esc(sug.titre) + '</b><span class="desc">' + esc(sug.desc) + '</span></button>' +
      '<div class="go"><button class="btn main" type="button" data-jouer="' + sug.id + '">▶ Jouer</button><button class="btn" type="button" id="v-autre">Choisir un autre jeu</button></div>' +
      '<p class="petit" style="margin-top:12px"><button type="button" class="lien" id="v-parent">Parents : voir la version complète</button></p>');
    m.querySelectorAll('[data-jouer]').forEach(function (b) { b.addEventListener('click', function () { W.track('verrou-doux-jeu'); m.close(); lancer(sug.id); }); });
    $('#v-autre', m).addEventListener('click', function () { m.close(); });
    $('#v-parent', m).addEventListener('click', function () { m.close(); W.offre(raison, false, { src: 'doux' }); });
  }
  /* « Aller plus loin » : la règle du jeu expliquée, repliée sous la question (window.PLUS, fichier js/plus.js) */
  function plusLoin(a, mode) {
    var t = mode === 'atelier' && window.PLUS && window.PLUS[a.id];
    return t ? '<details class="plus"><summary>💡 Aller plus loin</summary><div class="plus-txt">' + t + '</div></details>' : '';
  }
  /* ---------- partie en cours, pour la reprendre après être passé à un autre jeu (09/12, Matthieu : « un bouton reprendre, ou recommencer ») ----------
     Gardée sur l'appareil, par enfant, dès la 1re réponse ; effacée à la fin de la partie ou quand on recommence. */
  function cleCours() { return 'encours-' + W.profil().id; }
  function garder() {
    if (!S.i) return;
    W.store.set(cleCours(), { id: S.at.id, titre: S.at.titre, emoji: S.at.emoji, mode: S.mode, niv: S.niv, q: S.q, i: S.i, score: S.score, rate: S.rate, t: Date.now() });
  }
  function enCours() {
    var c = W.store.get(cleCours(), null);
    return c && c.q && c.i > 0 && c.i < c.q.length && Date.now() - c.t < 14 * 864e5 && (c.mode !== 'atelier' || parId(c.id)) && M.niveaux.indexOf(c.niv) >= 0 ? c : null;
  }
  function reprendre(c) {
    if (c.niv !== S.niv) niveau(c.niv);
    var a = c.mode === 'atelier' ? Object.create(parId(c.id), { titre: { value: c.titre } }) : { id: c.id, titre: c.titre, emoji: c.emoji };
    W.track('reprise-' + c.mode);
    partie(a, c.q, c.mode, c);
  }
  function recommencer(c) {
    W.store.set(cleCours(), null); W.track('recommence-' + c.mode);
    if (c.niv !== S.niv) niveau(c.niv);
    lancer(c.mode === 'atelier' ? c.id : c.mode, c.mode === 'atelier');
  }
  function partie(a, l, mode, rep) {
    S.at = a; S.q = l; S.i = rep ? rep.i : 0; S.score = rep ? rep.score : 0; S.rate = rep ? rep.rate || [] : []; S.mode = mode;
    /* badge éclair (js/fidelite.js) : temps de jeu actif, page visible seulement ; une partie reprise ne compte pas */
    S.dur = rep ? null : 0; S.t0 = Date.now();
    document.body.classList.add('en-jeu');
    zone.innerHTML = '<div class="jeu"><div class="barre"><button class="btn retour" type="button" id="retour" aria-label="Retour aux ateliers">←</button><b class="titre">' + a.emoji + ' ' + esc(a.titre) + '</b><span class="pill" id="compte"></span></div>' +
      '<div class="prog"><i id="prog"></i></div><div id="carte"></div>' + plusLoin(a, mode) + '</div>';
    $('#retour').addEventListener('click', accueil);
    window.scrollTo(0, Math.max(0, zone.getBoundingClientRect().top + window.scrollY - 60));
    question();
  }
  function atelierDe(q) { return parId(q.at) || {}; }
  function lire(q) {
    var a = atelierDe(q);
    var t = q.dit !== undefined ? q.dit : (a.audio ? texte(q.q || '') : null);
    if (t) W.dire(t, a.lang === 'en' && !Array.isArray(t) ? 'en' : 'fr');
  }
  function question() {
    var q = S.q[S.i], a = atelierDe(q), ch = choixNorm(q);
    garder();
    $('#compte').textContent = (S.i + 1) + ' / ' + S.q.length;
    $('#prog').style.width = (S.i / S.q.length * 100) + '%';
    var peutLire = q.dit !== undefined || a.audio;
    /* appareil sans voix anglaise : on écrit le mot anglais pour que le jeu reste jouable */
    var ecrit = a.lang === 'en' && typeof q.dit === 'string' && !W.voixEn() ? '<p class="sans-voix">' + esc(q.dit) + '</p>' : '';
    var html = (q.vis || ecrit ? '<div class="vis">' + (q.vis || '') + ecrit + '</div>' : '') +
      '<div class="ask"><p id="q">' + (q.q || '') + '</p>' + (peutLire ? '<button class="ico reecouter" type="button" id="redire" aria-label="Réécouter la question" title="Réécouter"><span aria-hidden="true">🔊</span> Réécouter</button>' : '') + '</div>';
    if (q.saisie) {
      html += '<div class="saisie"><output id="val" aria-live="polite">&nbsp;</output><div class="pave">' +
        [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button class="btn" type="button" data-k="' + n + '">' + n + '</button>'; }).join('') +
        (q.saisie === 'decimal' ? '<button class="btn" type="button" data-k=",">,</button>' : '<button class="btn" type="button" data-k="c" aria-label="Effacer">⌫</button>') +
        '<button class="btn" type="button" data-k="0">0</button>' +
        (q.saisie === 'decimal' ? '<button class="btn" type="button" data-k="c" aria-label="Effacer">⌫</button>' : '<button class="btn main" type="button" data-k="ok">OK</button>') +
        '</div>' + (q.saisie === 'decimal' ? '<button class="btn main valider" type="button" data-k="ok">Valider</button>' : '') + '</div>';
    } else {
      var grand = ch.every(function (c) { return texte(c.t).length <= 3; });
      html += '<div class="qcm c' + (q.cols || (ch.length === 3 && grand ? 3 : 2)) + (grand ? ' grand' : '') + '">' + ch.map(function (c, i) { return '<button class="btn" type="button" data-i="' + i + '">' + c.t + '</button>'; }).join('') + '</div>';
    }
    html += '<div id="aide" hidden></div>';
    $('#carte').innerHTML = html;
    if (peutLire) { $('#redire').addEventListener('click', function () { lire(q); }); setTimeout(function () { if (S.q[S.i] === q) lire(q); }, 250); }
    if (q.saisie) {
      var v = '';
      var aff = function () { $('#val').textContent = v || ' '; };
      var touche = function (k) {
        if (S.fini) return;
        if (k === 'c') v = v.slice(0, -1);
        else if (k === 'ok') { if (v) repondre(v.replace(',', '.'), null); return; }
        else if (k === ',' ) { if (v.indexOf(',') < 0) v = (v || '0') + ','; }
        else if (v.length < 9) v += k;
        aff();
        /* bonne réponse tapée : validée tout de suite, sans OK (consigne de Matthieu : tablette et téléphone) */
        if (v && !/,$/.test(v) && egal(v.replace(',', '.'), q.rep)) repondre(v.replace(',', '.'), null);
      };
      $('#carte').querySelectorAll('[data-k]').forEach(function (b) { b.addEventListener('click', function () { touche(b.getAttribute('data-k')); }); });
      S.clavier = function (e) {
        if (/^[0-9]$/.test(e.key)) touche(e.key); else if (e.key === ',' || e.key === '.') touche(q.saisie === 'decimal' ? ',' : ''); else if (e.key === 'Backspace') touche('c'); else if (e.key === 'Enter') touche('ok');
      };
    } else {
      S.clavier = null;
      $('#carte').querySelectorAll('[data-i]').forEach(function (b) { b.addEventListener('click', function () { var c = ch[+b.getAttribute('data-i')]; if (a.lang === 'en' && c.dit && q.ecouteChoix) W.dire(c.dit, 'en'); repondre(c.v, b); }); });
    }
    S.fini = false;
  }
  function egal(x, y) {
    if (typeof y === 'number' || /^-?\d+([.,]\d+)?$/.test(String(y))) return Math.abs(parseFloat(String(x).replace(',', '.')) - parseFloat(String(y).replace(',', '.'))) < 1e-9;
    return String(x) === String(y);
  }
  function repondre(v, b) {
    if (S.fini) return; S.fini = true;
    var q = S.q[S.i], a = atelierDe(q), juste = egal(v, q.rep), d = D();
    if (q.saisie) $('#val').classList.add(juste ? 'ok' : 'ko');
    else {
      $('#carte').querySelectorAll('[data-i]').forEach(function (x) { var c = choixNorm(q)[+x.getAttribute('data-i')]; if (egal(c.v, q.rep)) x.classList.add('ok'); x.disabled = true; });
      if (!juste && b) b.classList.add('ko');
    }
    if (juste) {
      S.score++; W.ok();
      if (d.erreurs && d.erreurs[q.cle]) { delete d.erreurs[q.cle]; W.save(M.id, d); }
      setTimeout(suivante, 900);
    } else {
      W.non(); S.rate.push(q);
      d.erreurs = d.erreurs || {}; d.erreurs[q.cle] = q; W.save(M.id, d);
      var bonne = choixNorm(q).filter(function (c) { return egal(c.v, q.rep); })[0];
      var bonneTxt = bonne ? bonne.t : esc(R.nb(q.rep));
      $('#aide').innerHTML = '<p class="corr">La bonne réponse : <b>' + bonneTxt + '</b></p>' + (q.expl ? '<p class="expl">' + q.expl + '</p>' : '') + '<button class="btn main" type="button" id="suite">Continuer →</button>';
      $('#aide').hidden = false;
      var dit = bonne && bonne.dit ? bonne.dit : texte(bonneTxt);
      /* dit d'un choix en tableau [[texte, langue]…] : la langue est donnée (réponse en français dans un jeu d'anglais) */
      if (a.audio || a.lang === 'en') W.dire(Array.isArray(dit) ? [['La bonne réponse :', 'fr']].concat(dit) : a.lang === 'en' ? [['La bonne réponse :', 'fr'], [dit, 'en']] : 'La bonne réponse : ' + dit);
      $('#suite').addEventListener('click', suivante);
      $('#suite').focus({ preventScroll: true });
    }
  }
  function suivante() {
    S.i++;
    if (S.i < S.q.length) return question();
    fin();
  }
  /* le même jeu au niveau du dessus : même identifiant sans le suffixe de classe (present-ce1 → present), ou même titre ; le plus proche au-dessus */
  function racine(x) { return x.id.replace(/-(cp|ce1|ce2|cm1|cm2|6e)$/, ''); }
  function dessus(a) {
    var i = M.niveaux.indexOf(a.niv);
    for (var k = i + 1; k < M.niveaux.length; k++) {
      var t = ateliers(M.niveaux[k]).filter(function (x) { return racine(x) === racine(a) || x.titre === a.titre; })[0];
      if (t) return t;
    }
    return null;
  }
  /* deux autres jeux de la classe : d'abord ceux jamais joués, puis ceux sans 3 étoiles, dans l'ordre de l'aventure après ce jeu */
  function autres(a, d, nb) {
    var l = ateliers(a.niv || S.niv), i = l.indexOf(parId(a.id)), b = d.best || {}, tour = l.slice(i + 1).concat(l.slice(0, Math.max(i, 0)));
    return tour.filter(function (x) { return !b[x.id]; }).concat(tour.filter(function (x) { return b[x.id] && b[x.id] < 3; }), tour.filter(function (x) { return b[x.id] >= 3; })).slice(0, nb);
  }
  /* temps actif : on arrête le compteur quand la page est cachée (autre appli, écran éteint) */
  document.addEventListener('visibilitychange', function () {
    if (S.dur == null || !S.t0) return;
    if (document.hidden) { S.dur += Date.now() - S.t0; S.t0 = 0; } else S.t0 = Date.now();
  });
  function tempsJeu() { if (S.dur == null) return null; var t = S.dur + (S.t0 ? Date.now() - S.t0 : 0); S.dur = null; return t; }
  /* temps à battre pour le badge éclair : quelques secondes par question selon la classe, plus le temps de lire l'énoncé */
  var BASE_ECLAIR = { CP: 7, CE1: 6, CE2: 5.5, CM1: 5, CM2: 4.5, '6E': 4.5 };
  function seuilEclair(l, niv) {
    var b = BASE_ECLAIR[niv] || 5;
    return Math.round(l.reduce(function (t, q) { var x = texte(q.q || ''), y = typeof q.dit === 'string' ? q.dit : ''; return t + b + .09 * Math.max(x.length, y.length); }, 0)) * 1000;
  }
  function fin() {
    var duree = tempsJeu(), seuil = seuilEclair(S.q, S.niv);
    S.clavier = null; W.store.set(cleCours(), null); W.noterNiveau(S.niv);
    var a = S.at, n = S.q.length, sc = S.score, d = D(), plein = W.droit(), e = etoiles(sc, n);
    $('#prog').style.width = '100%';
    var note = S.mode === 'controle' ? Math.round(sc / n * 20) : null;
    var avant = (d.best || {})[a.id] || 0, rec = (d.rec || {})[a.id] || 0;
    if (S.mode === 'atelier') { d.best = d.best || {}; if (e > avant) d.best[a.id] = e; d.rec = d.rec || {}; if (sc > rec) d.rec[a.id] = sc; }
    if (note !== null) { d.notes = (d.notes || []).concat([{ niv: S.niv, note: note, date: Date.now() }]).slice(-20); }
    W.save(M.id, d); majEtoiles();
    if (e >= 2 || (note !== null && note >= 15)) { W.gagne(); W.confettis(); }
    W.track('fin-' + (S.mode === 'atelier' ? a.id : S.mode) + '-' + sc);
    var extra = F ? F.fin({ M: M, niv: S.niv, mode: S.mode, a: a, sc: sc, n: n, e: e, avant: avant, rec: rec, duree: duree, seuil: seuil }) : '';
    var titre = note !== null ? W.mention(note) : e === 3 ? 'Parfait !' : e === 2 ? 'Très bien !' : e === 1 ? 'Bien joué !' : 'On recommence ?';
    var gratuitFini = !plein && S.mode === 'atelier', r = reste();
    /* 09/12 (Matthieu) : des erreurs → rejouer tout de suite ; tout juste → le même jeu au niveau du dessus s'il existe, et deux autres jeux */
    var apres = '', props = [];
    if (S.mode === 'atelier' && sc < n) apres = '<p class="fin-conseil">Tu as fait <b>' + (n - sc) + (n - sc > 1 ? ' erreurs' : ' erreur') + '</b>. Rejoue tout de suite pour faire encore mieux !</p>';
    if (S.mode === 'atelier' && sc === n && libre(a)) {
      var haut = dessus(a); if (haut) props.push({ a: haut, d: '⬆️ Plus difficile : niveau ' + W.nomCl(haut.niv) });
      autres(a, d, 2).forEach(function (x) { props.push({ a: x, d: x.desc }); });
      if (props.length) apres = '<p class="fin-conseil"><b>Tout est juste !</b> Essaie maintenant :</p><div class="fin-props">' + props.map(function (p) { return '<button class="atelier suggere" type="button" data-prop="' + p.a.id + '"><span class="em" aria-hidden="true">' + p.a.emoji + '</span><b>' + esc(p.a.titre) + '</b><span class="desc">' + esc(p.d) + '</span></button>'; }).join('') + '</div>';
    }
    var nb = M.ateliers.length;
    $('#carte').innerHTML = '<div class="card fin"><h2>' + titre + '</h2><p class="note">' + (note !== null ? note + ' / 20' : sc + ' / ' + n) + '</p>' +
      (S.mode === 'atelier' ? '<p class="st gros">' + '★★★'.slice(0, e) + '<i>' + '★★★'.slice(e) + '</i></p>' : '') + extra +
      apres + (S.rate.length ? '<details class="revoir"><summary>Revoir mes erreurs (' + S.rate.length + ')</summary><ul>' + S.rate.map(function (q) { var b = choixNorm(q).filter(function (c) { return egal(c.v, q.rep); })[0]; return '<li>' + (q.q ? texte(q.q) + ' ' : '') + '→ <b>' + (b ? b.t : esc(R.nb(q.rep))) + '</b></li>'; }).join('') + '</ul></details>' : '') +
      '<div class="go">' + (S.mode === 'jour' ? '' : '<button class="btn main" type="button" id="encore">Rejouer</button>') + (S.mode === 'atelier' && a.options ? '<button class="btn" type="button" id="regler">⚙️ Changer ce que je révise</button>' : '') + '<button class="btn" type="button" id="menu">Autres jeux</button></div><p style="margin:10px 0 0"><button class="btn" type="button" id="defi">📲 Défier un copain</button></p>' +
      (gratuitFini ? '<div class="apres"><p>' + (r ? 'Encore <b>' + r + (r > 1 ? ' parties gratuites' : ' partie gratuite') + '</b>. ' : 'C\'était ta dernière partie gratuite. ') + 'La version complète ouvre les <b>' + nb + ' jeux</b> ' + M.niveaux.slice(0, -1).map(W.du).join(', ') + ' et ' + W.du(M.niveaux[M.niveaux.length - 1]) + ', le contrôle noté sur 20, la révision des erreurs et un profil par enfant.</p><p class="petit">' + (S.niv === '6E' ? 'Pass 6e : 9,99 € à vie (les 4 matières de 6e)' + (W.sixOfferte() ? ', ou Pass famille : 19,99 €, qui ouvre aussi la 6e jusqu\'au 31 décembre.' : '.') : 'Pass ' + S.niv + ' : 9,99 € à vie (les 4 matières), ou Pass famille : 19,99 € pour toutes les classes.') + '</p><button class="btn gold" type="button" id="voir-offre">Voir la version complète</button></div>' : '') +
      '</div>';
    if (F) F.brancherFin($('#carte'), majEtoiles, lancer);
    if ($('#encore')) $('#encore').addEventListener('click', function () { if (S.mode === 'atelier') lancer(a.id, true); else lancer(S.mode); });
    $('#defi').onclick = function () { var u = 'https://' + M.id + '.wagramconseil.fr/?utm_source=partage&utm_medium=defi&utm_campaign=' + M.id, t = 'Je révise ' + ({ maths: 'les maths', francais: 'le français', anglais: 'l\'anglais', sciences: 'les sciences' }[M.id] || 'en jouant') + ' en jouant. Viens jouer aussi !'; if (window.track) track('defi-' + M.id); if (navigator.share) navigator.share({ title: 'Jeux pour réviser', text: t, url: u }).catch(function () {}); else window.open('https://wa.me/?text=' + encodeURIComponent(t + ' ' + u), '_blank', 'noopener'); };
    $('#menu').addEventListener('click', accueil);
    $('#carte').querySelectorAll('[data-prop]').forEach(function (b) { b.addEventListener('click', function () { var x = parId(b.getAttribute('data-prop')); W.track('fin-prop-' + x.id); if (x.niv !== S.niv) niveau(x.niv); lancer(x.id); }); });
    if ($('#regler')) $('#regler').addEventListener('click', function () { lancer(a.id); });
    var vo = $('#voir-offre'); if (vo) vo.addEventListener('click', function () { W.track('fin-offre'); W.offre(null, false, { src: 'fin' }); });
  }

  /* ---------- démarrage ---------- */
  document.addEventListener('keydown', function (e) { if (S.clavier && !$('.modal')) S.clavier(e); });
  $('#niveaux').innerHTML = M.niveaux.map(function (n) { return '<button type="button" data-n="' + n + '">' + W.nomCl(n) + '</button>'; }).join('');
  $('#niveaux').querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { niveau(b.getAttribute('data-n')); }); });
  var son = $('#son'); son.setAttribute('aria-pressed', W.son()); son.textContent = W.son() ? '🔊' : '🔇';
  son.addEventListener('click', function () { W.setSon(!W.son()); son.setAttribute('aria-pressed', W.son()); son.textContent = W.son() ? '🔊' : '🔇'; });
  $('#profil').addEventListener('click', function () {
    if (!W.droit() && !W.plusieurs()) return verrou('Un profil par enfant fait partie de la version complète', 'profil');
    /* un autre enfant : sa classe à lui, et son nom sur le bouton */
    W.profilsUI(function () { var ne = W.niveauEnfant(); if (ne && M.niveaux.indexOf(ne) >= 0 && ne !== S.niv) niveau(ne); else accueil(); });
  });
  document.querySelectorAll('[data-offre]').forEach(function (b) { b.addEventListener('click', function () { W.offre(null, false, { src: 'bouton' }); }); });
  /* niveau : lien (#cm1) > classe de l'enfant, déduite des parties qu'il a finies dans tous les jeux (09/12, Matthieu : « un élève joue toujours au même niveau
     ou celui au-dessus du sien », « tu peux déduire en fonction du jeu ») > classe choisie sur la page d'accueil des jeux (cookie wg_classe) > dernier niveau joué ici */
  var h = location.hash.slice(1).toUpperCase(), ne = W.niveauEnfant(), cl = W.reglage('wg_classe'),
    n0 = M.niveaux.indexOf(h) >= 0 ? h : M.niveaux.indexOf(ne) >= 0 ? ne : M.niveaux.indexOf(cl) >= 0 ? cl : W.store.get('niv-' + M.id, M.niveaux[0]);
  niveau(M.niveaux.indexOf(n0) >= 0 ? n0 : M.niveaux[0]);
  /* lien direct vers un jeu (?jeu=<id>, pages « notion » du référencement) : bonne classe + jeu mis en avant, sans le lancer (l'iPhone exige un geste pour la voix) */
  var pj = (location.search.match(/[?&]jeu=([\w-]+)/) || [])[1], aj = pj && parId(pj);
  if (aj) { if (aj.niv !== S.niv) niveau(aj.niv); var bj = document.querySelector('[data-a="' + aj.id + '"]'); if (bj) { bj.classList.add('vise'); setTimeout(function () { bj.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 250); } W.track('lien-jeu-' + aj.id); }
  document.querySelectorAll('a[data-niv]').forEach(function (x) { x.addEventListener('click', function (e) { e.preventDefault(); niveau(x.getAttribute('data-niv')); $('#niveaux').scrollIntoView({ behavior: 'smooth' }); }); });
  W.initAchat();
  window.__moteur = { etat: function () { return S; }, R: R, M: M, lancer: lancer, accueil: accueil, niveau: niveau, reste: reste,
    /* pour les tests : la question en cours et l'indice de la bonne réponse */
    aide: function () { var q = S.q[S.i]; if (!q || S.mode === 'accueil' || S.mode === 'reglage') return null; var ch = choixNorm(q), idx = -1; ch.forEach(function (c, i) { if (egal(c.v, q.rep)) idx = i; }); return { saisie: q.saisie || null, rep: String(q.rep).replace('.', ','), idx: idx, n: ch.length }; },
    /* pour les tests : vérifie qu'un atelier fabrique des questions justes (bonne réponse présente, choix distincts) */
    optHasard: optHasard, optDefaut: optDefaut,
    verifier: function (id, n) { var a = parId(id), pb = []; for (var k = 0; k < (n || 200); k++) { R.o = a.options && k % 2 ? optHasard(a) : optDefaut(a); var q = a.gen(R), ch = choixNorm(q), vus = {}, txt = {};
      if (q.saisie) { if (!/^-?\d+(\.\d+)?$/.test(String(q.rep))) pb.push('saisie non numérique ' + q.rep); continue; }
      if (ch.length < 2) pb.push('moins de 2 choix'); var bon = ch.filter(function (c) { return egal(c.v, q.rep); }).length; if (bon !== 1) pb.push(bon + ' bonnes réponses : ' + texte(q.q || '') + ' / ' + q.rep + ' / ' + ch.map(function (c) { return c.v; }).join('|'));
      ch.forEach(function (c) { if (vus[String(c.v)] || txt[texte(c.t)]) pb.push('choix en double : ' + texte(c.t) + ' dans ' + texte(q.q || '')); vus[String(c.v)] = 1; txt[texte(c.t)] = 1; }); }
      return pb.slice(0, 5); } };
})();
