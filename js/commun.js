/* Commun aux jeux par matière (maths, français, anglais, sciences) : code d'accès, achat, profils, voix et sons.
   Même fichier dans les dépôts wggaming/maths, francais, anglais et sciences : le garder identique partout.
   Chaque site déclare avant ce fichier : window.WG_SITE = { prod, prefixe, titre, liste: [...] }.
   Le paiement et la vérification des codes passent par le service de Ma dictée (Cloudflare Worker dictee-ia, dépôt wggaming/dictee).
   Codes : PA = Pass famille (tout, toutes les classes) ; CP, C1, C2, M1, M2 = Pass classe (les 4 matières d'une classe) ; DA à DL = Pass 2 classes ; S6 = Pass 6e (la 6e est vendue à part) ;
   MA, LF, AN, SC = matière seule (plus vendue, reste valable). Les codes sont aussi gardés dans le cookie de domaine wg_codes : un code saisi sur un site vaut sur les 4. */
(function () {
  'use strict';
  var SERVICE = 'https://dictee-ia.wagramconseil15.workers.dev';
  var SITE = window.WG_SITE || { prod: 'maths', prefixe: 'MA', titre: 'Version complète', liste: [] };
  /* Offre de Noël (22/12/2026, Matthieu) : Pass famille au prix d'un Pass classe jusqu'à la fin des vacances (reprise le lundi 4 janvier 2027). Le service de paiement applique la même date. */
  var NOEL = Date.now() < Date.parse('2027-01-04T00:00:00+01:00');
  var PRIX = { classe: '9,99 €', duo: '16,99 €', pass: NOEL ? '9,99 €' : '19,99 €' };
  var CLASSES = { CP: 'CP', C1: 'CE1', C2: 'CE2', M1: 'CM1', M2: 'CM2', S6: '6E' }; // préfixe du Pass classe -> classe (cookie wg_classe)
  var DUOS = { DA: ['CP', 'CE1'], DB: ['CP', 'CE2'], DC: ['CP', 'CM1'], DE: ['CP', 'CM2'], DF: ['CE1', 'CE2'], DG: ['CE1', 'CM1'], DH: ['CE1', 'CM2'], DJ: ['CE2', 'CM1'], DK: ['CE2', 'CM2'], DL: ['CM1', 'CM2'] }; // Pass 2 classes (mêmes préfixes que le Worker)
  var PRIMAIRE = ['CP', 'CE1', 'CE2', 'CM1', 'CM2'];
  /* les classes qu'ouvre un préfixe de code : une (Pass classe), deux (Pass 2 classes) ou aucune */
  function classesDe(p) { return CLASSES[p] ? [CLASSES[p]] : DUOS[p] || []; }
  var CONTACT = 'matthieu@wagramconseil.fr';
  /* La 6e est traitée à part (Matthieu, 08/12/2026) : le Pass famille ne l'ouvre qu'exceptionnellement, jusqu'au 31 décembre 2026 (heure de Paris).
     La 6e a son propre Pass (préfixe S6, 9,99 €, sans photos de dictée). Les codes matière (MA, LF, AN, SC) n'ouvrent pas la 6e.
     24/12/2026 : un Pass famille acheté avant cette date garde la 6e à vie. Le service le sait (réponse « six » de verifier et de retour), la page le retient dans wg_six. */
  var FIN_6E = Date.parse('2027-01-01T00:00:00+01:00');
  function sixOfferte() { return Date.now() < FIN_6E; }
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var track = function (n) { try { if (window.track) window.track(n); } catch (e) {} };

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('wg-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('wg-' + k, JSON.stringify(v)); } catch (e) {} }
  };

  /* ---------- droits ---------- */
  function codes() {
    var l = [].concat(store.get('codes', []), store.get('code', '') || [], (lireCookie('wg_codes') || '').split('.'));
    return l.filter(function (c, i) { return c && l.indexOf(c) === i; });
  }
  function ajouterCode(c) {
    var l = codes(); if (l.indexOf(c) < 0) l.push(c);
    store.set('codes', l); store.set('code', c); poserCookie('wg_codes', l.join('.'));
  }
  /* Réécrit le cookie à chaque visite : Safari efface après 7 jours les cookies posés en JavaScript. */
  (function () { var l = codes(); if (l.length) poserCookie('wg_codes', l.join('.')); })();
  function classe() { return reglage('wg_classe'); }
  /* Ouvre la version complète : Pass famille, code de la matière, ou Pass de la classe affichée (onglet = cookie wg_classe). */
  function droit() {
    var cl = classe();
    if (cl === '6E') return codes().some(function (c) { var p = String(c).slice(0, 2).toUpperCase(); return p === 'S6' || (p === 'PA' && (sixOfferte() || reglage('wg_six') === '1')); });
    return codes().some(function (c) { var p = String(c).slice(0, 2).toUpperCase(); return p === 'PA' || p === SITE.prefixe || classesDe(p).indexOf(cl) >= 0; });
  }
  /* Pass famille et 6e : avant la date, l'appareil retient que la 6e est acquise ; après, on demande une fois au service (appareil neuf, stockage effacé). */
  function verifierSix() {
    var pa = codes().filter(function (c) { return /^PA/i.test(c); }), v = reglage('wg_six');
    if (!pa.length || v === '1') { if (pa.length && v) poserCookie('wg_six', v); return; }
    if (sixOfferte()) return poserCookie('wg_six', '1');
    if (v === '0' || classe() !== '6E') return;
    appeler('verifier', { code: pa[pa.length - 1] }).then(function (r) { poserCookie('wg_six', r.six ? '1' : '0'); if (r.six) location.reload(); }).catch(function () {});
  }
  /* Identifiant aléatoire de l'appareil (cookie partagé par tous les sites *.wagramconseil.fr) : le service de paiement accepte chaque code sur 3 appareils au plus. */
  function appareil() {
    try {
      var m = document.cookie.match(/(?:^|; )wg_appareil=([a-z0-9]{8,40})/), v = m ? m[1] : localStorage.getItem('wg_appareil');
      if (!v || !/^[a-z0-9]{8,40}$/.test(v)) { var b = new Uint8Array(12); crypto.getRandomValues(b); v = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
      localStorage.setItem('wg_appareil', v);
      var dom = /(^|\.)wagramconseil\.fr$/.test(location.hostname) ? '; domain=.wagramconseil.fr' : '';
      document.cookie = 'wg_appareil=' + v + dom + '; path=/; max-age=34560000; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
      return v;
    } catch (e) { return ''; }
  }
  function appeler(action, donnees) {
    return fetch(SERVICE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ action: action, appareil: appareil() }, donnees)) })
      .then(function (r) { return r.json(); }, function () { throw new Error('reseau'); })
      .then(function (d) { if (d && d.erreur === 'appareils') track('code-plafond'); if (!d || d.erreur) throw new Error(d && d.erreur || 'serveur'); return d; });
  }
  var MSG = { appareils: 'Ce code est déjà utilisé sur 3 appareils, le maximum prévu. Si c\'est une erreur, écrivez à matthieu@wagramconseil.fr.', reseau: 'Pas de connexion. Réessayez dans un instant.', code: 'Ce code n\'est pas reconnu. Vérifiez les lettres (O et 0, I et 1 n\'existent pas).', donnees: 'Indiquez votre prénom, votre nom et une adresse mail valide.', serveur: 'Le service ne répond pas. Réessayez dans une minute.' };
  function msg(e) { return MSG[e && e.message] || MSG.serveur; }

  /* ---------- fenêtres ---------- */
  function modal(html, onClose) {
    var m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = '<div class="card"><button class="x" type="button" aria-label="Fermer">×</button>' + html + '</div>';
    var avant = document.activeElement, carte = m.firstChild, titre = m.querySelector('h2');
    var close = function () { m.remove(); if (avant && avant !== document.body && document.contains(avant)) avant.focus({ preventScroll: true }); if (onClose) onClose(); };
    m.addEventListener('click', function (e) { if (e.target === m || e.target.classList.contains('x')) close(); });
    /* clavier et lecteurs d'écran : Échap ferme, Tab reste dans la fenêtre, le titre est annoncé */
    if (titre) m.setAttribute('aria-label', titre.textContent);
    m.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); return close(); }
      if (e.key !== 'Tab') return;
      var l = [].filter.call(m.querySelectorAll('a[href],button,input,select,summary'), function (x) { return !x.disabled && x.getClientRects().length && (x.tagName === 'SUMMARY' || !x.closest('details:not([open])')); });
      if (!l.length) return;
      var i = l.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i === l.length - 1) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0].focus(); }
    });
    carte.tabIndex = -1; carte.style.outline = 'none';
    document.body.appendChild(m); m.close = close; carte.focus({ preventScroll: true }); return m;
  }

  /* ---------- offre et achat (le prix n'apparaît qu'ici) ---------- */
  /* o = { src: d'où vient le clic (verrou, doux, fin, bouton, lien), intro: phrase sous le titre } ; mesure : offre-vue-<src>, clic-achat-<src> */
  function offre(raison, passDabord, o) {
    o = o || {}; var src = o.src || 'autre';
    track('offre-vue'); track('offre-vue-' + src);
    document.querySelectorAll('.cf').forEach(function (c) { c.remove(); }); /* les confettis de fin de partie passaient devant le prix */
    var cl = classe(), pc = Object.keys(CLASSES).filter(function (k) { return CLASSES[k] === cl; })[0];
    var matieres = 'Maths, français, anglais, sciences';
    var bouton = function (p, nom, prix, style) { return '<button class="btn ' + style + '" type="button" data-p="' + p + '">Prendre ' + nom + ' · <span style="white-space:nowrap">' + prix + '</span></button>'; };
    var carte = function (cls, titre, prix, texte, btn) { return '<div class="offre ' + cls + '"><h3>' + titre + ' · <span class="prix">' + prix + '</span> à vie</h3>' + (texte.charAt(0) === '<' ? texte : '<p>' + texte + '</p>') + btn + '</div>'; };
    var avecDuo = PRIMAIRE.indexOf(cl) >= 0;
    /* 2e classe proposée d'office : celle au-dessus (au-dessous pour le CM2) */
    var autre = avecDuo ? PRIMAIRE[PRIMAIRE.indexOf(cl) + 1] || 'CM1' : '';
    var lePass = carte('pass', 'Pass famille', PRIX.pass,
      '<ul class="pass-liste"><li><b>8 jeux</b> : maths, français, anglais, sciences, dictée, géographie, histoire et tables.</li><li><b>Toutes les classes</b> du CP au CM2, pour tous vos enfants.</li><li><b>Un suivi pour vous</b> : <a href="https://jeux.wagramconseil.fr/parents.html?src=offre" target="_blank" rel="noopener">ce qui est acquis, ce qui reste à revoir</a>.</li></ul>' +
      (NOEL ? '<p><b>Offre de Noël</b> : 9,99 € jusqu\'au 3 janvier, 19,99 € ensuite.' + (sixOfferte() ? ' Acheté avant le 1er janvier, il ouvre aussi la 6e, à vie.' : '') + '</p>' : ''),
      '<button class="btn gold" type="button" data-p="pass">Débloquer tous les jeux · <span style="white-space:nowrap">' + PRIX.pass + '</span></button><p class="petit debloque" style="margin:8px 0 0"><b>⚡ Jeux débloqués tout de suite</b>, dès votre retour sur le site après le paiement. <a href="https://jeux.wagramconseil.fr/pass-famille.html">Tout savoir sur le Pass</a></p>');
    var leDuo = avecDuo ? carte('duo', 'Pass 2 classes', PRIX.duo,
      matieres + ' et photos de dictée en <b>' + nomCl(cl) + '</b> et en <select id="f-duo" aria-label="Deuxième classe">' +
      PRIMAIRE.filter(function (c) { return c !== cl; }).map(function (c) { return '<option value="' + c + '"' + (c === autre ? ' selected' : '') + '>' + nomCl(c) + '</option>'; }).join('') + '</select>', bouton('duo', '2 classes', PRIX.duo, 'main')) : '';
    var laClasse = pc ? carte('', 'Pass ' + nomCl(cl), PRIX.classe,
      matieres + (cl === '6E' ? '' : ' et photos de dictée') + ' ' + du(cl) + '.', bouton('classe_' + cl.toLowerCase(), 'le Pass ' + nomCl(cl), PRIX.classe, 'main')) : '';
    if (NOEL && !(cl === '6E' && !sixOfferte())) { leDuo = ''; laClasse = ''; } // pendant l'offre, les autres Pass coûteraient autant ou plus que le Pass famille
    if (cl === '6E' && !sixOfferte()) lePass = ''; // après le 31/12, le Pass famille n'ouvre plus la 6e : on ne propose que le Pass 6e
    var m = modal('<h2>' + esc(raison || 'Débloquez tous les jeux') + '</h2>' + (o.intro ? '<p class="intro-offre">' + esc(o.intro) + '</p>' : '') + '<div class="offres">' + lePass + leDuo + laClasse + '</div>' +
      '<label class="petit" style="display:block">Votre mail pour recevoir le reçu et le code <span style="opacity:.7">(facultatif)</span><input class="field" id="f-mail" type="email" autocomplete="email" inputmode="email"></label>' +
      '<p class="err" id="a-err" hidden></p>' +
      '<p class="petit">Tous les jeux des classes choisies, avec le contrôle noté sur 20 et la révision des erreurs. Paiement unique et sécurisé, sans abonnement ni publicité. Le code s\'affiche juste après le paiement. <a href="legal.html#cgv">Conditions de vente</a></p>' +
      '<details><summary>J\'ai déjà un code</summary><input class="field" id="a-code" placeholder="PA-XXXXX-XXXXX" autocapitalize="characters" autocomplete="off"><button class="btn" type="button" id="a-ok">Valider le code</button></details>');
    m.classList.add('offre-modal');
    var err = function (t) { var e = $('#a-err', m); e.textContent = t; e.hidden = !t; };
    m.querySelectorAll('[data-p]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = b.getAttribute('data-p'), extra = {}, mail = $('#f-mail', m).value.trim();
        if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) { err('Cette adresse mail ne semble pas valide. Corrigez-la ou laissez la case vide.'); return $('#a-err', m).scrollIntoView({ block: 'nearest' }); }
        if (mail) { extra.mail = mail; track('recu-mail'); }
        if (p === 'duo') extra.classes = [cl, $('#f-duo', m).value];
        track('clic-achat-' + p); track('clic-achat-' + src); err(''); b.disabled = true; var t = b.textContent; b.textContent = 'Ouverture du paiement…';
        appeler('acheter_jeu', Object.assign({ produit: p, page: '/' }, extra))
          .then(function (r) { store.set('paiement', r.paiement); location.href = r.url; })
          .catch(function (e) { b.disabled = false; b.textContent = t; err(msg(e)); });
      });
    });
    $('#a-ok', m).addEventListener('click', function () { saisirCode($('#a-code', m).value, m, err); });
    return m;
  }
  function saisirCode(v, m, err) {
    var c = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-Z][A-Z0-9][A-Z0-9]{10}$/.test(c)) return err('Ce code ne ressemble pas à un code de jeu (par exemple PA-XXXXX-XXXXX).');
    c = c.slice(0, 2) + '-' + c.slice(2, 7) + '-' + c.slice(7);
    appeler('verifier', { code: c }).then(function (r) {
      var ouvre = classesDe(r.produit);
      if (r.produit !== 'PA' && r.produit !== SITE.prefixe && !ouvre.length) return err('Ce code est valable, mais pour un autre jeu. Ici, il faut un Pass famille (PA-) ou un Pass classe.');
      ajouterCode(c); if (r.produit === 'PA' && r.six !== undefined) poserCookie('wg_six', r.six ? '1' : '0'); track('code-ok'); m.close();
      if (ouvre.length && ouvre.indexOf(classe()) < 0) { poserCookie('wg_classe', ouvre[0]); location.hash = ouvre[0].toLowerCase(); }
      location.reload();
    }).catch(function (e) { err(msg(e)); });
  }
  function retourAchat(essai) {
    var id = store.get('paiement', '');
    if (!id) return;
    var m = $('.modal') || modal('<h2>Merci !</h2><p id="r-txt">Je vérifie le paiement…</p>');
    appeler('retour', { paiement: id }).then(function (r) {
      if (r.attente) { if (essai < 8) return setTimeout(function () { retourAchat(essai + 1); }, 4000); track('achat-attente-longue'); $('#r-txt', m).textContent = 'Le paiement est encore en cours. Rechargez la page dans une minute.'; return; }
      ajouterCode(r.code); if (r.produit === 'PA' && reglage('wg_six') !== '1' && r.six !== undefined) poserCookie('wg_six', r.six ? '1' : '0'); store.set('paiement', ''); track('achat-ok-' + r.produit);
      /* Pass classe : on ouvre la classe achetée (sinon le retour affichait la classe de l'enfant, encore fermée) */
      var ouvre = classesDe(r.produit), cla = ouvre.indexOf(classe()) >= 0 ? classe() : ouvre[0]; if (cla) poserCookie('wg_classe', cla);
      history.replaceState(null, '', location.pathname + (cla ? '#' + cla.toLowerCase() : ''));
      m.querySelector('.card').innerHTML = '<h2>Merci ! Voici votre code ⭐</h2><p class="code-achat">' + esc(r.code) + '</p><p>Il est déjà enregistré sur cet appareil. <b>Notez-le</b> pour l\'utiliser sur une autre tablette ou un autre téléphone.</p>' +
        (r.produit === 'S6' ? '<p>Ce code ouvre <b>maths, français, anglais et sciences de 6e</b> sur nos 4 sites (il y est déjà reconnu sur cet appareil).</p>' : DUOS[r.produit] ? '<p>Ce code ouvre <b>maths, français, anglais et sciences en ' + DUOS[r.produit].map(nomCl).join(' et en ') + '</b> sur nos 4 sites (il y est déjà reconnu sur cet appareil), et les photos de <a href="https://dictee.wagramconseil.fr/">Ma dictée</a> (touchez « J\'ai un code » une fois).</p>' : CLASSES[r.produit] ? '<p>Ce code ouvre <b>maths, français, anglais et sciences du ' + CLASSES[r.produit] + '</b> sur nos 4 sites (il y est déjà reconnu sur cet appareil), et les photos de <a href="https://dictee.wagramconseil.fr/">Ma dictée</a> (touchez « J\'ai un code » une fois).</p>' : '') +
        (r.produit === 'PA' ? '<p>Tous nos jeux sont ouverts sur cet appareil, il n\'y a rien d\'autre à saisir : <a href="https://maths.wagramconseil.fr/">maths</a>, <a href="https://francais.wagramconseil.fr/">français</a>, <a href="https://anglais.wagramconseil.fr/">anglais</a>, <a href="https://sciences.wagramconseil.fr/">sciences</a>, <a href="https://dictee.wagramconseil.fr/">dictée</a>, <a href="https://geographie.wagramconseil.fr/france.html">géographie</a>, <a href="https://histoire.wagramconseil.fr/">histoire</a> et <a href="https://jeux.wagramconseil.fr/">tables</a>.</p>' : '') +
        '<p class="petit">Référence de la commande, à garder : ' + esc(id) + '</p><div class="go"><button class="btn main" type="button" onclick="location.reload()">C\'est parti !</button></div>';
    }).catch(function (e) {
      /* paiement annulé ou refusé : on le dit, on oublie ce paiement et on rouvre l'offre (avant : impasse « écris-nous ») */
      if (e && e.message === 'non_paye') { store.set('paiement', ''); history.replaceState(null, '', location.pathname + location.hash); track('achat-echec'); m.close(); offre('Le paiement n\'est pas allé au bout : rien n\'a été débité', false, { src: 'echec', intro: 'Vous pouvez réessayer maintenant. Les parties gratuites et les progrès sont gardés.' }); return; }
      $('#r-txt', m).innerHTML = 'Je n\'arrive pas à vérifier le paiement. Écrivez à <a href="mailto:' + CONTACT + '">' + CONTACT + '</a> : vous recevrez votre code.';
    });
  }

  /* ---------- profils (jusqu'à 4 enfants, progrès séparés) ---------- */
  /* profils supprimés (11/12/2026, Matthieu : « supprime le deuxième compte ») : cookie wg_enfants_x = identifiants séparés par des points.
     Sans lui, un autre jeu qui connaît encore le profil le remettrait dans wg_enfants. Le premier profil (p1) ne se supprime pas. */
  function supprimes() { return String(lireCookie('wg_enfants_x') || store.get('c-wg_enfants_x', '') || '').split('.').filter(function (x) { return /^p[a-z0-9]{1,15}$/.test(x) && x !== 'p1'; }); }
  function profils() { var x = supprimes(), l = store.get('profils', [{ id: 'p1', nom: 'Moi' }]).filter(function (p) { return x.indexOf(p.id) < 0; }); return l.length ? l : [{ id: 'p1', nom: 'Moi' }]; }
  function profil() { var l = profils(), a = store.get('profil', 'p1'); return l.filter(function (p) { return p.id === a; })[0] || l[0]; }
  function data(jeu) { return store.get(jeu + '-' + profil().id, { erreurs: {}, best: {}, notes: [] }); }
  function save(jeu, d) { store.set(jeu + '-' + profil().id, d); }
  function profilsUI(onChange) {
    var l = profils();
    /* sans la version complète, on peut choisir parmi les enfants déjà connus (créés dans Tables Express, gratuit), sans en ajouter */
    if (!droit() && l.length < 2) return offre('Un profil par enfant, avec la version complète');
    var m = modal('<h2>Qui joue ?</h2><div class="profils">' + l.map(function (p) { return '<button class="btn' + (p.id === profil().id ? ' main' : '') + '" type="button" data-id="' + p.id + '">' + esc(p.nom) + '</button>'; }).join('') + '</div>' +
      (l.length < 4 && droit() ? '<form id="np"><input class="field" name="n" maxlength="20" placeholder="Prénom d\'un autre enfant"><button class="btn" type="submit">Ajouter</button></form>' : '') +
      '<p class="petit">Chaque enfant garde ses étoiles, ses notes et ses erreurs à réviser.' + (window.WGSauve ? ' <button class="lien petit" type="button" id="wgs-ouvrir">👤 Mon compte (code)</button>' : '') + '</p>');
    var bs = $('#wgs-ouvrir', m); if (bs) bs.addEventListener('click', function () { m.close(); window.WGSauve.ouvrir(); });
    m.querySelectorAll('[data-id]').forEach(function (b) { b.addEventListener('click', function () { store.set('profil', b.getAttribute('data-id')); publierEnfants(); m.close(); onChange(); }); });
    var f = $('#np', m); if (f) f.addEventListener('submit', function (e) {
      e.preventDefault(); var n = nomPropre(f.n.value); if (!n) return;
      var id = 'p' + Date.now().toString(36); l.push({ id: id, nom: n }); store.set('profils', l); store.set('profil', id); publierEnfants(); m.close(); onChange();
    });
  }

  /* ---------- réglages partagés entre tous les sites *.wagramconseil.fr (cookie, car localStorage est propre à chaque sous-domaine) ----------
     wg_maitre = maitresse | maitre (voix de femme par défaut, voix d'homme si « maître ») ; wg_classe = CP | CE1 | CE2 | CM1 | CM2 | 6E (6e à part : ouverte par le Pass famille jusqu'au 31/12/2026 seulement).
     La page d'accueil des jeux pose les mêmes cookies. */
  function lireCookie(n) { try { var m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : ''; } catch (e) { return ''; } }
  function poserCookie(n, v) {
    try { var dom = /(^|\.)wagramconseil\.fr$/.test(location.hostname) ? '; domain=.wagramconseil.fr' : '';
      document.cookie = n + '=' + encodeURIComponent(v) + dom + '; path=/; max-age=31536000; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); } catch (e) {}
    store.set('c-' + n, v);
  }
  function reglage(n) { return lireCookie(n) || store.get('c-' + n, ''); }
  function maitre() { var v = reglage('wg_maitre'); return v === 'maitre' || v === 'maitresse' ? v : ''; }
  function setMaitre(v) { poserCookie('wg_maitre', v); chercherVoix(); }

  /* ---------- les enfants, partagés entre tous les jeux *.wagramconseil.fr (09/12/2026, Matthieu : « quand on change de matière, il faut remettre son nom ») ----------
     Cookie wg_enfants = id~prénom~niveaux|… (4 enfants au plus). niveaux = classe des 12 dernières parties finies, un chiffre par partie (0 = CP … 5 = 6e).
     Cookie wg_enfant = l'enfant qui joue. Mêmes identifiants que les profils de Tables Express (p1 = le premier enfant).
     Étoiles, erreurs et records restent propres à chaque jeu (localStorage) ; seuls le prénom, l'enfant qui joue et sa classe voyagent. */
  var NIVS = ['CP', 'CE1', 'CE2', 'CM1', 'CM2', '6E'];
  function nomPropre(n) { return String(n || '').replace(/[~|]/g, ' ').trim().replace(/\s+/g, ' ').slice(0, 20); }
  function sansNom(n) { return !n || n === 'Moi'; }
  function lireEnfants() {
    var x = supprimes();
    return (reglage('wg_enfants') || '').split('|').map(function (x) { var p = x.split('~'); return /^p[a-z0-9]{0,15}$/.test(p[0]) ? { id: p[0], nom: nomPropre(p[1]), h: (p[2] || '').replace(/[^0-5]/g, '').slice(-12) } : null; }).filter(function (e) { return e && x.indexOf(e.id) < 0; });
  }
  function ecrireEnfants(l) { poserCookie('wg_enfants', l.slice(0, 4).map(function (e) { return e.id + '~' + nomPropre(e.nom) + '~' + (e.h || ''); }).join('|')); }
  /* ce site vient de changer un prénom ou l'enfant qui joue : il l'emporte sur le cookie */
  function publierEnfants() {
    var c = lireEnfants();
    profils().forEach(function (p) {
      var e = c.filter(function (x) { return x.id === p.id; })[0];
      if (e) { if (!sansNom(p.nom)) e.nom = p.nom; } else c.push({ id: p.id, nom: sansNom(p.nom) ? '' : p.nom, h: '' });
    });
    ecrireEnfants(c); poserCookie('wg_enfant', profil().id);
  }
  /* à l'ouverture : les prénoms et l'enfant choisis dans un autre jeu s'appliquent ici */
  (function () {
    var c = lireEnfants(), l = profils(), modif = false;
    c.forEach(function (e) {
      var p = l.filter(function (x) { return x.id === e.id; })[0];
      if (!p && l.length < 4) { l.push({ id: e.id, nom: e.nom || 'Enfant ' + (l.length + 1) }); modif = true; }
      else if (p && e.nom && e.nom !== p.nom) { p.nom = e.nom; modif = true; }
    });
    if (modif) store.set('profils', l);
    var a = reglage('wg_enfant');
    if (a && l.some(function (p) { return p.id === a; })) store.set('profil', a);
    publierEnfants();
  })();
  function enfant() { var id = profil().id; return lireEnfants().filter(function (e) { return e.id === id; })[0]; }
  /* fin de partie : on retient la classe jouée */
  function noterNiveau(niv) {
    var i = NIVS.indexOf(niv); if (i < 0) return;
    publierEnfants();
    var c = lireEnfants(), id = profil().id;
    c.forEach(function (e) { if (e.id === id) e.h = (e.h + i).slice(-12); });
    ecrireEnfants(c);
  }
  /* la classe de l'enfant, déduite de ses parties (3 au moins) : celle qu'il joue le plus, la plus récente en cas d'égalité */
  function niveauEnfant() {
    var e = enfant(), h = e ? e.h : ''; if (h.length < 3) return '';
    var n = [0, 0, 0, 0, 0, 0], best = -1;
    h.split('').forEach(function (x) { n[+x]++; });
    for (var k = h.length - 1; k >= 0; k--) { var x = +h[k]; if (best < 0 || n[x] > n[best]) best = x; }
    return NIVS[best];
  }
  function poserPrenom(v) {
    v = nomPropre(v); if (!v) return;
    var l = profils(), id = profil().id;
    l.forEach(function (p) { if (p.id === id) p.nom = v; }); store.set('profils', l); publierEnfants();
  }
  /* « Tu as une maîtresse ou un maître ? » : posée une seule fois (avant la 1re partie), la réponse choisit la voix. */
  function demanderMaitre(suite) {
    if (maitre()) return suite && suite();
    var fait = false, fin = function () { if (fait) return; fait = true; if (suite) suite(); };
    var col = classe() === '6E'; // au collège : professeur
    var m = modal((col ? '<h2>Tu préfères la voix d\'une professeure ou d\'un professeur ?</h2><p>La voix du jeu sera celle d\'une femme ou d\'un homme.</p>' : '<h2>Tu as une maîtresse ou un maître ?</h2><p>La voix du jeu sera comme celle de ta classe.</p>') +
      '<div class="choix-maitre"><button class="btn main" type="button" data-m="maitresse">👩‍🏫 ' + (col ? 'Une professeure' : 'Une maîtresse') + '</button><button class="btn main" type="button" data-m="maitre">👨‍🏫 ' + (col ? 'Un professeur' : 'Un maître') + '</button></div>', fin);
    m.querySelectorAll('[data-m]').forEach(function (b) { b.addEventListener('click', function () { setMaitre(b.getAttribute('data-m')); m.close(); }); });
  }

  /* ---------- voix (français et anglais) et sons ---------- */
  var son = store.get('son', true), AC = null, voix = {};
  /* Le genre d'une voix n'est pas exposé par les navigateurs : on le reconnaît à son nom (Apple, Google, Microsoft, Android). */
  var FEMME = /female|femme|woman|serena|kate|stephanie|martha|libby|sonia|hazel|susan|mia|maisie|bella|fiona|moira|karen|tessa|samantha|victoria|allison|ava|zira|jenny|aria|emma|amy|amelie|amélie|audrey|aurelie|aurélie|marie|julie|hortense|denise|eloise|vivienne|virginie|celine|céline|léa|\blea\b|chantal|sylvie|coralie|brigitte|google français|google uk english female/i;
  var HOMME = /\bmale\b|homme|daniel|arthur|oliver|george|ryan|thomas|nicolas|henri|paul|rémy|remy|\bguy\b|\balex\b|\bfred\b|rishi|james|jacques|antoine|alain|reed|rocco|eddy|grandpa|ralph|bruce|aaron|gordon|\blee\b|jean|claude|mathieu|google uk english male/i;
  function genre(x) { var n = x.name || ''; return FEMME.test(n) && !/\bmale\b/i.test(n) ? 'f' : HOMME.test(n) ? 'h' : ''; }
  function chercherVoix() {
    try {
      var v = speechSynthesis.getVoices(), g = maitre() === 'maitre' ? 'h' : 'f';
      /* note : accent d'abord (fr-FR ; en-GB, puis en-US), puis voix de l'appareil (les voix « en ligne » coupent parfois), puis le genre voulu */
      var meilleure = function (l, accents) {
        var note = function (x) { var a = accents.findIndex(function (r) { return r.test(x.lang); }); var gx = genre(x);
          return (a < 0 ? accents.length : a) * 100 + (x.localService ? 0 : 10) + (gx === g ? 0 : gx ? 2 : 1); };
        return l.slice().sort(function (a, b) { return note(a) - note(b); })[0] || null;
      };
      voix.fr = meilleure(v.filter(function (x) { return /^fr/i.test(x.lang); }), [/fr[-_]FR/i, /fr[-_](BE|CH)/i]);
      voix.en = meilleure(v.filter(function (x) { return /^en/i.test(x.lang); }), [/en[-_]GB/i, /en[-_](IE|AU|NZ)/i, /en[-_]US/i]);
    } catch (e) {}
  }
  try { chercherVoix(); speechSynthesis.onvoiceschanged = chercherVoix; } catch (e) {}
  /* dire(texte) en français ; dire(texte, 'en') en anglais ; dire([[texte,'fr'],[texte,'en']]) enchaîne. */
  /* Les morceaux sont dits l'un après l'autre (onend) : mettre plusieurs phrases de langues différentes dans la file
     de speechSynthesis fait sauter la 2e sur Safari (iPhone, iPad, Mac) et Chrome. */
  /* Texte envoyé à la voix (français) : les voix de synthèse lisent mal les inversions à trait d'union.
     « fabrique-t-on » était dit « fabrique… té… on », « est-ce » « è-se » : on écrit ce qu'on doit ENTENDRE
     (« fabrique t'on » = « fabrique-ton », « esse » = « èss »). L'écran garde l'orthographe juste. */
  function pourVoix(t) {
    var L = 'A-Za-zÀ-ÖØ-öø-ÿŒœ';
    return String(t)
      .replace(new RegExp('(^|[^' + L + '])((?:[Qq]u\')?)([Ee])st-ce(?![' + L + '])', 'g'), function (m, a, q, e) { return a + q + e + 'sse'; })
      .replace(new RegExp('([' + L + ']+)-t-(on|il|elle|ils|elles)(?![' + L + '-])', 'g'), '$1 t\'$2')
      .replace(new RegExp('([' + L + ']*[tdTD])-(on|il|elle|ils|elles)(?![' + L + '-])', 'g'), '$1 t\'$2')
      .replace(new RegExp('(^|[^' + L + '])([Aa])s-tu(?![' + L + '])', 'g'), '$1$2 tu')
      /* « ranger » était lu « rangeur » (la voix le prend pour le nom anglais) : tout mot en -anger(s)
         se dit « -angé » (ranger, déranger, manger, changer, boulanger, danger…), on l'écrit ainsi pour la voix. */
      .replace(new RegExp('anger(?=s?(?![' + L + ']))', 'g'), 'angé');
  }
  var tour = 0;
  function dire(t, lang, vitesse) {
    if (!son || !t) return;
    try {
      var n = ++tour, morceaux = Array.isArray(t) ? t : [[t, lang]];
      var occupe = speechSynthesis.speaking || speechSynthesis.pending;
      if (occupe) speechSynthesis.cancel();
      var suivant = function (i) {
        if (n !== tour || i >= morceaux.length) return;
        var x = morceaux[i], en = x[1] === 'en', u = new SpeechSynthesisUtterance(en ? x[0] : pourVoix(x[0])), fait = false;
        u.lang = en ? 'en-GB' : 'fr-FR'; var vx = en ? voix.en : voix.fr; if (vx) { u.voice = vx; u.lang = vx.lang; }
        u.rate = vitesse || (en ? .85 : .95);
        var fin = function () { if (fait) return; fait = true; setTimeout(function () { suivant(i + 1); }, 120); };
        u.onend = fin; u.onerror = fin;
        setTimeout(fin, 900 + 120 * String(x[0]).length); /* filet si onend ne vient pas */
        speechSynthesis.speak(u);
      };
      /* sans attente si rien ne parle (iPhone : la 1re phrase doit partir dans le geste) ; sinon Safari perd la phrase dite juste après cancel() */
      if (occupe) setTimeout(function () { suivant(0); }, 80); else suivant(0);
    } catch (e) {}
  }
  function ton(seq) {
    if (!son) return;
    try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); var t = AC.currentTime;
      seq.forEach(function (s) { var o = AC.createOscillator(), g = AC.createGain(); o.type = s[3] || 'sine'; o.frequency.value = s[0]; g.gain.setValueAtTime(.0001, t + s[2]); g.gain.exponentialRampToValueAtTime(.18, t + s[2] + .02); g.gain.exponentialRampToValueAtTime(.0001, t + s[2] + s[1]); o.connect(g); g.connect(AC.destination); o.start(t + s[2]); o.stop(t + s[2] + s[1] + .05); });
    } catch (e) {}
  }
  function setSon(v) { son = v; store.set('son', v); if (!v) try { speechSynthesis.cancel(); } catch (e) {} }
  function confettis() {
    var cols = ['#ffd166', '#ef476f', '#06c2ac', '#4d96ff', '#8ac926', '#ff8c42'];
    for (var i = 0; i < 40; i++) { var c = document.createElement('i'); c.className = 'cf'; c.style.left = Math.random() * 100 + 'vw'; c.style.background = cols[i % cols.length]; c.style.animationDuration = (1.8 + Math.random() * 1.8) + 's'; c.style.animationDelay = Math.random() * .5 + 's'; document.body.appendChild(c); setTimeout(c.remove.bind(c), 4500); }
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  /* noms de classe dans les phrases : l'onglet 6E s'affiche « 6e », et l'on dit « de 6e », « en 6e » (pas « du 6E ») */
  function nomCl(n) { return n === '6E' ? '6e' : n; }
  function du(n) { return n === '6E' ? 'de 6e' : 'du ' + n; }
  function au(n) { return n === '6E' ? 'en 6e' : 'au ' + n; }
  function mention(n) { return n >= 18 ? 'Excellent !' : n >= 15 ? 'Très bien !' : n >= 12 ? 'Bien joué !' : n >= 8 ? 'Encore un effort !' : 'Révise et réessaie !'; }

  window.WG = {
    site: SITE, store: store, droit: droit, offre: offre, modal: modal, esc: esc, track: track,
    profil: profil, profilsUI: profilsUI, data: data, save: save, poserPrenom: poserPrenom, plusieurs: function () { return profils().length > 1; }, noterNiveau: noterNiveau, niveauEnfant: niveauEnfant,
    dire: dire, pourVoix: pourVoix, maitre: maitre, setMaitre: setMaitre, demanderMaitre: demanderMaitre, reglage: reglage, poserCookie: poserCookie, voixEn: function () { try { chercherVoix(); } catch (e) {} return !!voix.en; }, son: function () { return son; }, setSon: setSon,
    ok: function () { ton([[660, .18, 0], [880, .28, .12]]); }, non: function () { ton([[220, .25, 0, 'triangle']]); }, gagne: function () { ton([[523, .2, 0], [659, .2, .15], [784, .2, .3], [1047, .5, .45]]); },
    confettis: confettis, shuffle: shuffle, mention: mention, nomCl: nomCl, du: du, au: au, sixOfferte: sixOfferte,
    initAchat: function () {
      verifierSix();
      if (/[?&]achat=1/.test(location.search)) return retourAchat(0);
      /* Achat payé mais page fermée avant le retour (22/12/2026) : on vérifie le paiement en attente à la visite suivante et on affiche le code. */
      var enAttente = store.get('paiement', '');
      if (enAttente) appeler('retour', { paiement: enAttente }).then(function (r) { if (!r.attente) retourAchat(0); }).catch(function (e) { if (e && e.message === 'non_paye') store.set('paiement', ''); });
      /* ?offre=pass : arrivée depuis l'écran de fin des parties gratuites d'un autre jeu */
      var o = location.search.match(/[?&]offre=(pass|site)/);
      if (o) { history.replaceState(null, '', location.pathname + location.hash); if (!droit()) offre(o[1] === 'pass' ? 'Le Pass famille' : null, o[1] === 'pass', { src: 'lien' }); }
    }
  };
})();

/* L'écran ne se met pas en veille pendant qu'on joue (09/12/2026, Matthieu : « que l'iPad ou l'iPhone ne se mette pas en veille quand on joue »).
   API Screen Wake Lock (Safari iPhone et iPad depuis iOS 16.4, Chrome, Edge). Le verrou est pris au toucher (Safari le veut dans un geste),
   repris au retour sur l'onglet, et lâché après 5 minutes sans toucher l'écran : une tablette oubliée peut encore se mettre en veille. */
(function () {
  if (!('wakeLock' in navigator)) return;
  var verrou = null, demande = false, dernier = 0, INACTIF = 5 * 60 * 1000;
  function prendre() {
    if (verrou || demande || document.visibilityState !== 'visible') return;
    demande = true;
    navigator.wakeLock.request('screen').then(function (v) {
      demande = false; verrou = v;
      v.addEventListener('release', function () { if (verrou === v) verrou = null; });
    }).catch(function () { demande = false; });
  }
  function lacher() { if (verrou) { var v = verrou; verrou = null; v.release().catch(function () {}); } }
  function actif() { dernier = Date.now(); prendre(); }
  ['pointerdown', 'keydown'].forEach(function (t) { document.addEventListener(t, actif, { passive: true, capture: true }); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && Date.now() - dernier < INACTIF) prendre(); });
  setInterval(function () { if (verrou && Date.now() - dernier > INACTIF) lacher(); }, 30000);
})();
