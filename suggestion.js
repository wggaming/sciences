/* « Proposer une amélioration » (22/12, demande de Matthieu) : un bouton discret en bas de page et à la fin d'une partie.
   Le message part par mail (Web3Forms, même clé publique que les demandes de code) avec le jeu et la classe.
   Aucun nom ni mail demandé : des enfants utilisent les jeux. Fichier identique sur tous les sites de jeux. */
(function () {
  'use strict';
  var CLE = '77a148e4-eed9-4a7d-8f58-e513b927e632', fond = null, dernier = 0;

  var css = document.createElement('style');
  css.textContent = '.sg-btn{display:block;margin:14px auto 0;background:none;border:0;padding:8px 10px;min-height:40px;font:inherit;font-size:15px;text-decoration:underline;color:inherit;opacity:.75;cursor:pointer}' +
    '.sg-fond{position:fixed;top:0;right:0;bottom:0;left:0;z-index:1000;background:rgba(15,20,40,.55);display:flex;align-items:flex-start;justify-content:center;padding:max(24px,env(safe-area-inset-top,0px)) 14px;overflow:auto}' +
    '.sg-carte{background:#fff;color:#23264a;border-radius:22px;padding:20px;width:100%;max-width:440px;text-align:left;font:16px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif}' +
    '.sg-carte h2{margin:0 0 6px;font-size:21px;line-height:1.2;color:#23264a}.sg-carte p{margin:6px 0;color:#4a4d6a}' +
    '.sg-carte textarea{box-sizing:border-box;width:100%;min-height:120px;margin:8px 0;border:2px solid #d8d9e6;border-radius:14px;padding:10px;font:inherit;font-size:16px;color:#23264a;background:#fff}' +
    '.sg-actions{display:flex;gap:8px;justify-content:flex-end}.sg-actions button{min-height:46px;padding:0 20px;border-radius:999px;border:2px solid #23264a;background:#fff;color:#23264a;font:inherit;font-weight:600;cursor:pointer}' +
    '.sg-actions .sg-ok{background:#23264a;color:#fff}.sg-actions button[disabled]{opacity:.5}.sg-piege{position:absolute;left:-9999px}body.en-jeu .sg-bas{display:none}@media print{.sg-btn,.sg-fond{display:none}}';
  document.head.appendChild(css);

  /* où est l'enfant : site, classe, jeu en cours */
  function contexte() {
    var site = location.hostname.split('.')[0], c = document.cookie.match(/(?:^|; )wg_classe=([^;]*)/);
    var onglet = document.querySelector('#niveaux [aria-pressed="true"]'), jeu = '';
    try { var s = window.__moteur && window.__moteur.etat(); if (s && s.at) jeu = s.at.titre; } catch (e) {}
    if (!jeu) { var t = document.querySelector('.barre .titre, main h1, h1'); if (t) jeu = t.textContent.trim().replace(/\s+/g, ' '); }
    return { site: site, classe: onglet ? onglet.textContent.trim() : c ? decodeURIComponent(c[1]) : '', jeu: jeu, page: location.pathname + location.hash };
  }
  function fermer() { if (fond) { fond.remove(); fond = null; } }
  function ouvrir() {
    fermer();
    var ou = contexte();
    fond = document.createElement('div');
    fond.className = 'sg-fond';
    fond.innerHTML = '<form class="sg-carte" role="dialog" aria-modal="true" aria-label="Proposer une amélioration">' +
      '<h2>💡 Proposer une amélioration</h2><p>Une idée, une erreur, quelque chose de difficile à comprendre ? Écris-le ici.</p>' +
      '<textarea maxlength="1000" required aria-label="Ton message"></textarea>' +
      '<input class="sg-piege" type="checkbox" name="botcheck" tabindex="-1" aria-hidden="true">' +
      '<p style="font-size:14px">N\'écris pas ton nom ni ton adresse.</p><p class="sg-etat" aria-live="polite"></p>' +
      '<div class="sg-actions"><button type="button" class="sg-non">Fermer</button><button type="submit" class="sg-ok">Envoyer</button></div></form>';
    document.body.appendChild(fond);
    var f = fond.querySelector('form'), zone = f.querySelector('textarea'), etat = f.querySelector('.sg-etat'), ok = f.querySelector('.sg-ok');
    /* les touches tapées ici ne répondent pas à la question du jeu */
    fond.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') fermer(); });
    fond.addEventListener('click', function (e) { if (e.target === fond && !zone.value.trim()) fermer(); });
    f.querySelector('.sg-non').addEventListener('click', fermer);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = zone.value.trim();
      if (!msg) { etat.textContent = 'Écris d\'abord ton message.'; return; }
      if (f.botcheck.checked) return fermer();
      if (Date.now() - dernier < 30000) { etat.textContent = 'Attends un petit moment avant d\'envoyer un autre message.'; return; }
      ok.disabled = true; etat.textContent = 'Envoi en cours…';
      fetch('https://api.web3forms.com/submit', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ access_key: CLE, subject: 'Jeux : amélioration proposée (' + [ou.site, ou.classe, ou.jeu].filter(Boolean).join(', ') + ')',
          from_name: 'Jeux Wagram Conseil', message: msg, site: ou.site, classe: ou.classe, jeu: ou.jeu, page: ou.page })
      }).then(function (r) { return r.json(); }).then(function (d) {
        if (!d || !d.success) throw new Error();
        dernier = Date.now(); if (window.track) window.track('suggestion-envoyee');
        f.innerHTML = '<h2>Merci ! 🎉</h2><p>Ton idée est bien envoyée.</p><div class="sg-actions"><button type="button" class="sg-ok">Fermer</button></div>';
        f.querySelector('button').addEventListener('click', fermer);
      }).catch(function () { ok.disabled = false; etat.textContent = 'L\'envoi n\'a pas marché. Réessaie plus tard.'; });
    });
    zone.focus();
  }
  function bouton() {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'sg-btn'; b.textContent = '💡 Proposer une amélioration';
    b.addEventListener('click', ouvrir);
    return b;
  }
  function placer() {
    /* sous la liste des jeux, avant les textes d'information ; sinon en bas de page */
    var bas = bouton(), info = document.querySelector('section.info');
    bas.classList.add('sg-bas');
    if (info) info.parentNode.insertBefore(bas, info); else (document.querySelector('footer') || document.body).appendChild(bas);
    /* aussi sous l'écran de fin d'une partie, le seul moment où le pied de page est caché */
    var zone = document.getElementById('zone');
    if (zone) new MutationObserver(function () {
      var fin = zone.querySelector('.card.fin');
      if (fin && !fin.querySelector('.sg-btn')) fin.appendChild(bouton());
    }).observe(zone, { childList: true, subtree: true });
  }
  window.addEventListener('popstate', fermer);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', placer); else placer();
})();
