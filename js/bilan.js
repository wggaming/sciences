/* Résumé des progrès pour le tableau de bord parents (24/12/2026, Matthieu : « tableau de bord peut-être sur tous les jeux »).
   Chaque jeu garde ses progrès dans son propre site : https://jeux.wagramconseil.fr/parents.html ouvre donc bilan.html, invisible, sur chacun,
   et cette page lui répond par postMessage. La réponse ne part que vers jeux.wagramconseil.fr : aucun autre site ne peut la lire.
   Lecture seule : rien n'est modifié ici. Si aucun enfant n'a joué, la liste des jeux n'est même pas chargée.
   Même fichier dans maths, francais, anglais, sciences, geographie, histoire et dictee : le garder identique partout.
   bilan.html déclare window.BILAN = { site, cle, src: [fichiers qui donnent la liste des jeux] }.
   Réponse : { bilan: 1, site, enfants: { p1: { j: { 20261224: parties }, niv: [{ n: classe, t: jeux, f: faits, c: à 3 étoiles }], r: [{ t: titre, e: emoji, u: adresse }], p: [{ t: titre, e: emoji, a: premier résultat en %, b: dernier en % }] } } } */
(function () {
  'use strict';
  var B = window.BILAN, CIBLE = 'https://jeux.wagramconseil.fr';
  if (!B || window.parent === window) return;
  function lire(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function objet(x) { return x !== null && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function repondre(enfants) { window.parent.postMessage({ bilan: 1, site: B.site, enfants: enfants }, CIBLE); }
  var ids = {}, joue = false;
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i), m = k.match(/^wg-(.+)-(p[a-z0-9]{1,15})$/);
      if (m && (m[1] === B.cle || m[1] === 'jours')) { ids[m[2]] = 1; if (m[1] === B.cle && (Object.keys(objet(objet(lire(k)).best)).length || Object.keys(objet(objet(lire(k)).erreurs)).length)) joue = true; }
    }
  } catch (e) {}
  function resumer(ateliers) {
    var o = {};
    Object.keys(ids).forEach(function (id) {
      var d = objet(lire('wg-' + B.cle + '-' + id)), best = objet(d.best), err = objet(d.erreurs), rates = {}, niv = [], par = {};
      Object.keys(err).forEach(function (q) { var a = err[q] && err[q].at; if (a) rates[a] = (rates[a] || 0) + 1; });
      ateliers.forEach(function (a) {
        var n = par[a.niv]; if (!n) { n = par[a.niv] = { n: a.niv, t: 0, f: 0, c: 0 }; niv.push(n); }
        n.t++; if (best[a.id]) n.f++; if (best[a.id] >= 3) n.c++;
      });
      /* en progrès : premier et dernier résultats datés du même jeu, à des jours différents (depuis le 24/12/2026) */
      var par2 = {}, prog = [];
      (Array.isArray(d.hist) ? d.hist : []).forEach(function (x) { if (!x || !(x.n > 0) || !x.a) return; (par2[x.a] = par2[x.a] || []).push(x); });
      ateliers.forEach(function (a) {
        var h = par2[a.id]; if (!h || h.length < 2) return; var x = h[0], y = h[h.length - 1], u = Math.round(100 * x.s / x.n), v = Math.round(100 * y.s / y.n);
        if (v - u >= 10 && new Date(x.t).toDateString() !== new Date(y.t).toDateString()) prog.push({ t: a.titre, e: a.emoji, a: u, b: v });
      });
      prog = prog.sort(function (a, b) { return (b.b - b.a) - (a.b - a.a); }).slice(0, 2);
      o[id] = {
        p: prog,
        j: objet(lire('wg-jours-' + id)),
        niv: niv.filter(function (n) { return n.f; }),
        /* à reprendre : les jeux essayés sans arriver aux 3 étoiles, les moins réussis d'abord */
        r: ateliers.filter(function (a) { return (best[a.id] || rates[a.id]) && !(best[a.id] >= 3); })
          .sort(function (a, b) { return (best[a.id] || 0) - (best[b.id] || 0) || (rates[b.id] || 0) - (rates[a.id] || 0); })
          .slice(0, 3).map(function (a) { return { t: a.titre, e: a.emoji, u: new URL(a.url || (B.lien ? '/?jeu=' + a.id : '/'), location.href).href }; })
      };
    });
    repondre(o);
  }
  if (!joue) return resumer([]);
  /* les fichiers de l'album (carte, frise) attendent ces deux objets : ici ils ne servent qu'à lire la liste des jeux */
  window.WG = {}; window.WGF = {};
  (function charger(n) {
    if (n === B.src.length) {
      var l = [];
      if (window.MATIERE) l = window.MATIERE.ateliers;
      else if (window.WGA) l = window.WGA.M.ateliers;
      else if (window.DICTEES && window.NIVEAUX) window.NIVEAUX.forEach(function (c) { (window.DICTEES[c.id] || []).forEach(function (d, i) { l.push({ id: c.id + '-' + (i + 1), niv: c.nom, titre: d.t, emoji: '📝' }); }); });
      return resumer(l);
    }
    var s = document.createElement('script'); s.src = B.src[n]; s.onload = function () { charger(n + 1); }; s.onerror = function () { resumer([]); };
    document.head.appendChild(s);
  })(0);
})();
