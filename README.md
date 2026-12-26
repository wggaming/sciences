# Sciences en jeu, du CP au CM2 (sciences.wagramconseil.fr)

**Site en ligne : [sciences.wagramconseil.fr](https://sciences.wagramconseil.fr/)** · tous les jeux et simulateurs : [jeux.wagramconseil.fr/nos-jeux.html](https://jeux.wagramconseil.fr/nos-jeux.html) · [vote.wagramconseil.fr](https://vote.wagramconseil.fr/) · [frais.wagramconseil.fr](https://frais.wagramconseil.fr/) · [freelance.wagramconseil.fr](https://freelance.wagramconseil.fr/)

Site statique (GitHub Pages, branche `main` = production). Jeux du CP au CM2 (CP, CE1, CE2, CM1, CM2) par ateliers : parties de 10 questions, étoiles, contrôle noté sur 20, révision des erreurs, profils (jusqu'à 4 enfants). Gratuit : 3 parties par appareil (compteur `wg-parties-<site>` dans localStorage, moteur.js). Pass classe 9,99 € (codes CP, C1, C2, M1, M2) ; Pass famille 19,99 € (code PA-) ; anciens codes de matière (4,99 €) toujours valables.

| Je veux changer… | Fichier |
| --- | --- |
| Les questions, les ateliers, ce qui est gratuit | `js/sciences.js` |
| « Aller plus loin » : la règle expliquée sous chaque jeu | `js/plus.js` |
| Le déroulé des parties (accueil, contrôle, erreurs, écran de fin) | `js/moteur.js` (identique dans maths, francais, anglais, sciences) |
| Le prix affiché, l'offre, le code d'accès, les profils, la voix | `js/commun.js` (identique dans les 4 dépôts) |
| Le texte de la page, la liste de l'offre | `index.html` (`window.WG_SITE`) |
| Les couleurs | `jeux.css` (identique dans les 4 dépôts) |
| Mentions légales, CGV | `legal.html` |

Les 4 sites sont fabriqués par le même script (`build.py`, dossier de travail de Romulus) : modifier le fichier commun puis le recopier dans les 4 dépôts.
Prix discrets (consigne de Matthieu) : aucun prix sur la page ; il n'apparaît qu'à la fin d'une partie gratuite et dans la fenêtre d'offre.
Clic sur un jeu verrouillé (`verrou()` dans moteur.js) : tant qu'il reste des parties gratuites, message doux et un jeu gratuit proposé, sans prix ; ensuite, l'offre avec un mot pour le parent. Mesure : `verrou-doux-<id>`, `verrou-doux-jeu`, `verrou-<id>`, `offre-vue-<source>`, `clic-achat-<source>` (source : verrou, doux, fin, bouton, lien).
Paiement et codes : Worker Cloudflare `dictee-ia` (dépôt wggaming/dictee, actions `acheter_jeu` avec `produit: 'sciences'`, `retour`, `verifier`). Le code est enregistré dans le navigateur, par site.
Statistiques : GoatCounter, chemins et événements préfixés `sciences`.
Tests : `python3 -m http.server 8080` puis `node test/test.mjs sciences` (390 px, paiement simulé).
Fautes de français : `node test/accords.mjs` (génère 400 questions par atelier ; échoue sur « de le », « de étoiles », « 1 dizaines », « la boîte… laisse-t-il », espace avant un point). Lancé sur chaque PR (`.github/workflows/fautes.yml`). Règle : zéro faute dans un jeu d'apprentissage ; un gabarit à nom variable porte le genre et le nombre du nom (`'f'`, `'mp'`…) pour accorder pronoms et adjectifs, ou se tourne sans pronom.

## Pages par classe (référencement)

`sciences-cp.html` … `sciences-cm2.html` : la liste des jeux, les exemples corrigés, les règles, les questions des parents et la description sont écrits par `outils/pages-classe.mjs` du dépôt tables-express (26/12/2026). Après l'ajout d'un jeu, le relancer (dépôts rangés côte à côte). Ne plus lancer l'ancien `pages-classes.py` ni `build.py` : ils remettraient les anciens textes.

## Pages « notion » (nouveaux programmes CP et CM1)

Une page par nouveau jeu (ex. `probabilites-cm1.html`, `conducteurs-isolants-cm1.html`) : règle, exemples tirés du vrai jeu, FAQ, bouton « Jouer » vers `./?jeu=<id>#<classe>` (moteur.js ouvre la bonne classe et met le jeu en avant, mesure `lien-jeu-<id>`). Générées par `romulus/seo/pages-notions.py` (fichiers du projet), qui ajoute aussi le bloc « une fiche par notion » dans les pages de classe et les URL du sitemap. À relancer APRÈS `pages-classes.py`.
