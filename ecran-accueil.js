/* Appli installable (écran d'accueil iPhone/Android) : mode hors connexion, bouton « Installer » permanent et invite discrète.
   Bouton : ajouté dans la barre commune des jeux (.wg-jeux) et sur tout élément [data-wg-installer] ; caché dans l'appli installée.
     Android/Chrome/Edge : ouvre la vraie fenêtre d'installation ; iPhone/iPad (pas d'API) ou navigateur sans fenêtre : mini-guide.
     Ordinateur : bouton seulement si le navigateur propose l'installation.
   Invite : seulement sur téléphone/tablette, à partir de la 2e visite, 3 fois au plus, jamais après « × » ni dans l'appli. */
(function () {
  var nav = window.navigator, ua = nav.userAgent || '';
  var appli = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || nav.standalone === true;
  function suivre(n) { setTimeout(function () { if (window.track) window.track(n); }, 1500); }
  if ('serviceWorker' in nav) window.addEventListener('load', function () { nav.serviceWorker.register('/sw.js').catch(function () {}); });

  function lire(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function ecrire(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function session(k) { try { if (sessionStorage.getItem(k)) return true; sessionStorage.setItem(k, '1'); } catch (e) { return true; } return false; }

  if (appli) { if (!session('wg-appli')) suivre('appli-ouverte'); return; }

  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1);
  var integre = /FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|TikTok|LinkedInApp|GSA\//.test(ua);
  var mobile = ios || /Android/.test(ua);

  var invite = null, installe = false, dejaAndroid = !ios && lire('wg-install-ferme') === 'installe';
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); invite = e; afficherBoutons(); });
  window.addEventListener('appinstalled', function () { installe = true; invite = null; ecrire('wg-install-ferme', 'installe'); fermer(); afficherBoutons(); suivre('appli-installee'); });

  var css = '#wg-installer{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(10px + env(safe-area-inset-bottom));z-index:9999;width:calc(100% - 20px);max-width:440px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:10px 12px;background:#fff;color:#223;border-radius:14px;box-shadow:0 6px 24px rgba(0,0,0,.18);font:15px/1.35 system-ui,-apple-system,sans-serif;text-align:left}'
    + '#wg-installer img{width:36px;height:36px;border-radius:9px;flex:none;align-self:flex-start}#wg-installer p{margin:0;flex:1}#wg-installer ol{margin:4px 0 0;padding-left:20px}#wg-installer svg{vertical-align:-3px}'
    + '#wg-installer button{font:inherit;border:0;cursor:pointer}#wg-installer .ok{background:#223;color:#fff;border-radius:10px;padding:8px 12px;font-weight:600}'
    + '#wg-installer .x{background:none;color:#667;font-size:22px;line-height:1;padding:4px 6px;align-self:flex-start}'
    + '.wg-jeux a.wg-installer{background:none;box-shadow:inset 0 0 0 1.5px rgba(127,127,127,.45)}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var partager = '<svg width="16" height="18" viewBox="0 0 16 18" aria-label="Partager"><path d="M8 1v11M4 5l4-4 4 4M3 8H1.5v9h13V8H13" fill="none" stroke="#1a73e8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var barre = null;
  function fermer() { if (barre) { barre.remove(); barre = null; } }
  function panneau(html, bouton) {
    fermer();
    barre = document.createElement('div'); barre.id = 'wg-installer'; barre.setAttribute('role', 'status');
    barre.innerHTML = '<img src="/apple-touch-icon.png" alt="">' + html
      + (bouton ? '<button class="ok" type="button">Installer</button>' : '')
      + '<button class="x" type="button" aria-label="Fermer">×</button>';
    document.body.appendChild(barre);
    return barre;
  }
  function fenetre() {
    var e = invite; invite = null; fermer(); afficherBoutons();
    if (!e) return;
    e.prompt();
    if (e.userChoice) e.userChoice.then(function (c) { if (c && c.outcome === 'accepted') { installe = true; ecrire('wg-install-ferme', 'installe'); afficherBoutons(); } });
  }
  function guide() {
    var t;
    if (integre) t = '<p>Ouvrez d\'abord cette page dans Safari ou Chrome : menu ⋯ de l\'application, puis « Ouvrir dans le navigateur ». Touchez ensuite « Installer ».</p>';
    else if (ios) t = '<p><b>Mettre le jeu sur l\'écran d\'accueil :</b></p>';
    else t = '<p>Ouvrez le menu ⋮ du navigateur, puis choisissez « Installer l\'application » ou « Ajouter à l\'écran d\'accueil ».</p>';
    var b = panneau(t, false);
    if (ios && !integre) b.querySelector('p').insertAdjacentHTML('beforeend', '<ol><li>Touchez ' + partager + ' Partager (sur les iPhone récents, il est dans le menu ⋯).</li><li>Choisissez « Sur l\'écran d\'accueil » (faites défiler la liste si besoin), puis « Ajouter ».</li></ol>');
    b.querySelector('.x').onclick = fermer;
    setTimeout(function () { if (barre === b) fermer(); }, 45000);
  }
  function clic(ev) {
    if (ev) ev.preventDefault();
    suivre('install-bouton');
    if (invite) fenetre(); else guide();
  }

  // Bouton permanent : visible sur téléphone/tablette, et sur ordinateur dès que le navigateur propose l'installation.
  var boutons = [];
  function visible() { return !installe && (!!invite || (mobile && !dejaAndroid)); }
  function afficherBoutons() { var v = visible(); boutons.forEach(function (b) { b.hidden = !v; b.style.display = v ? '' : 'none'; }); }
  function brancher() {
    var barreJeux = document.querySelector('nav.wg-jeux');
    if (barreJeux && !barreJeux.querySelector('.wg-installer')) {
      var a = document.createElement('a');
      a.href = '#installer'; a.className = 'wg-installer'; a.setAttribute('role', 'button');
      a.innerHTML = '📲<span class="wg-l"> Installer</span>'; a.setAttribute('aria-label', 'Installer les jeux sur l\'écran d\'accueil');
      a.title = 'Mettre les jeux sur l\'écran d\'accueil, comme une appli';
      var outils = barreJeux.querySelector('.wg-outils') || barreJeux;
      outils.insertBefore(a, outils.firstChild);
      boutons.push(a);
    }
    var autres = document.querySelectorAll('[data-wg-installer]');
    for (var i = 0; i < autres.length; i++) boutons.push(autres[i]);
    boutons.forEach(function (b) { b.addEventListener('click', clic); });
    afficherBoutons();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', brancher); else brancher();

  // Invite discrète (inchangée) : téléphone/tablette, hors navigateur intégré, 2e visite, 3 fois au plus.
  if (!mobile || integre) return;
  if (!session('wg-visite')) ecrire('wg-visites', String((+lire('wg-visites') || 0) + 1));
  function montrer() {
    if (barre || lire('wg-install-ferme') || (+lire('wg-visites') || 0) < 2 || (+lire('wg-install-vu') || 0) >= 3) return;
    if (!ios && !invite) return;
    if (session('wg-install-session')) return;
    ecrire('wg-install-vu', String((+lire('wg-install-vu') || 0) + 1));
    var b = panneau(ios ? '<p>Le jeu comme une appli, même sans réseau : touchez ' + partager + ' puis « Sur l\'écran d\'accueil ».</p>'
                        : '<p>Le jeu comme une appli, même sans réseau.</p>', !ios);
    suivre('install-invite');
    b.querySelector('.x').onclick = function () { ecrire('wg-install-ferme', String(Date.now())); fermer(); suivre('install-ferme'); };
    var ok = b.querySelector('.ok');
    if (ok) ok.onclick = fenetre;
    setTimeout(function () { if (barre === b) fermer(); }, 25000);
  }
  window.addEventListener('load', function () { setTimeout(montrer, 8000); });
})();
