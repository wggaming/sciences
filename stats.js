/* Statistiques de visite, sans cookie (GoatCounter).
   1. Crée un compte gratuit sur goatcounter.com : tu choisis un code (ex. "monvote").
   2. Colle-le ci-dessous entre les guillemets. Tant qu'il est vide, rien n'est mesuré. */
var GOATCOUNTER_CODE = 'wggaming';
/* Nos propres appareils ne sont pas comptés : ouvrir une page avec ?stats=non une fois (?stats=oui pour revenir). Le cookie vaut pour tous les sites
   *.wagramconseil.fr et suit le compte de sauvegarde sur les autres appareils ; il est réécrit à chaque visite (Safari l'efface après 7 jours). */
(function () {
  try {
    var ch = (location.search.match(/[?&]stats=(oui|non)\b/) || [])[1], c = /(?:^|; )wg_hors_stats=1/.test(document.cookie), l = localStorage.getItem('wg-hors-stats') === '1';
    var hors = ch ? ch === 'non' : c || l;
    if (ch === 'oui') localStorage.removeItem('wg-hors-stats'); else if (hors) localStorage.setItem('wg-hors-stats', '1');
    if (hors || ch === 'oui') document.cookie = 'wg_hors_stats=' + (hors ? '1' : '') + (/(^|\.)wagramconseil\.fr$/.test(location.hostname) ? '; domain=.wagramconseil.fr' : '') + '; path=/; max-age=' + (hors ? 31536000 : 0) + '; SameSite=Lax';
    if (hors) GOATCOUNTER_CODE = '';
  } catch (e) {}
})();

var __q = [];
function __send(name) { try { window.goatcounter.count({ path: name, title: name, event: true }); } catch (e) {} }
window.track = function (name) {
  if (!GOATCOUNTER_CODE) return;
  name = 'sciences-' + name; // préfixe : les événements de tous les sites partagent le même compte GoatCounter
  if (window.goatcounter && window.goatcounter.count) __send(name); else __q.push(name);
};
/* Chaque site a son propre domaine : on préfixe les chemins pour garder les statistiques séparées dans le même compte. */
window.goatcounter = window.goatcounter || {};
window.goatcounter.path = function (p) { return '/sciences' + p.replace(/\/index\.html$/, '/'); };
(function () {
  if (!GOATCOUNTER_CODE) return;
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.setAttribute('data-goatcounter', 'https://' + GOATCOUNTER_CODE + '.goatcounter.com/count');
  s.onload = function () { var n = 0, t = setInterval(function () { if (window.goatcounter && window.goatcounter.count) { clearInterval(t); __q.splice(0).forEach(__send); } else if (++n > 20) clearInterval(t); }, 250); };
  document.head.appendChild(s);
})();
