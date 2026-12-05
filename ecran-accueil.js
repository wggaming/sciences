/* Appli installable (écran d'accueil iPhone/Android) : mode hors connexion + invite discrète.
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
  if (!mobile || integre) return;

  if (!session('wg-visite')) ecrire('wg-visites', String((+lire('wg-visites') || 0) + 1));
  var invite = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); invite = e; });
  window.addEventListener('appinstalled', function () { ecrire('wg-install-ferme', 'installe'); fermer(); suivre('appli-installee'); });

  var barre = null;
  function fermer() { if (barre) { barre.remove(); barre = null; } }
  function montrer() {
    if (barre || lire('wg-install-ferme') || (+lire('wg-visites') || 0) < 2 || (+lire('wg-install-vu') || 0) >= 3) return;
    if (!ios && !invite) return;
    if (session('wg-install-session')) return;
    ecrire('wg-install-vu', String((+lire('wg-install-vu') || 0) + 1));
    var st = document.createElement('style');
    st.textContent = '#wg-installer{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(10px + env(safe-area-inset-bottom));z-index:9999;width:calc(100% - 20px);max-width:440px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:10px 12px;background:#fff;color:#223;border-radius:14px;box-shadow:0 6px 24px rgba(0,0,0,.18);font:15px/1.35 system-ui,-apple-system,sans-serif}'
      + '#wg-installer img{width:36px;height:36px;border-radius:9px;flex:none}#wg-installer p{margin:0;flex:1}#wg-installer svg{vertical-align:-3px}'
      + '#wg-installer button{font:inherit;border:0;cursor:pointer}#wg-installer .ok{background:#223;color:#fff;border-radius:10px;padding:8px 12px;font-weight:600}'
      + '#wg-installer .x{background:none;color:#667;font-size:22px;line-height:1;padding:4px 6px}';
    document.head.appendChild(st);
    barre = document.createElement('div'); barre.id = 'wg-installer'; barre.setAttribute('role', 'status');
    var partager = '<svg width="16" height="18" viewBox="0 0 16 18" aria-label="Partager"><path d="M8 1v11M4 5l4-4 4 4M3 8H1.5v9h13V8H13" fill="none" stroke="#1a73e8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    barre.innerHTML = '<img src="/apple-touch-icon.png" alt="">'
      + (ios ? '<p>Le jeu comme une appli, même sans réseau : touchez ' + partager + ' puis « Sur l\'écran d\'accueil ».</p>'
             : '<p>Le jeu comme une appli, même sans réseau.</p><button class="ok" type="button">Installer</button>')
      + '<button class="x" type="button" aria-label="Fermer">×</button>';
    document.body.appendChild(barre);
    suivre('install-invite');
    barre.querySelector('.x').onclick = function () { ecrire('wg-install-ferme', String(Date.now())); fermer(); suivre('install-ferme'); };
    var ok = barre.querySelector('.ok');
    if (ok) ok.onclick = function () { var e = invite; invite = null; fermer(); if (e) { e.prompt(); if (e.userChoice) e.userChoice.then(function (c) { if (c && c.outcome === 'accepted') ecrire('wg-install-ferme', 'installe'); }); } };
    setTimeout(fermer, 25000);
  }
  window.addEventListener('load', function () { setTimeout(montrer, 8000); });
})();
