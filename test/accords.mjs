// Zéro faute de français dans un jeu d'apprentissage (règle de Matthieu, 05/12/2026).
// Génère des centaines de questions par atelier et bloque les fautes que font les gabarits à nom variable :
//   « de le / à les » (contractions), « de étoiles » (élision), « 1 dizaines / 0 unités » (pluriel),
//   « la boîte… laisse-t-il » (pronom qui ne suit pas le genre du nom), « laisse-t-ils », espace avant . ou ,
// Usage : node test/accords.mjs   (depuis la racine du dépôt ; sert le site lui-même, aucun serveur à lancer)
// Code de sortie 1 s'il reste une faute : à lancer avant toute fusion (et lancé sur chaque PR par GitHub).
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
const req = createRequire(import.meta.url);
let pw; try { pw = req('playwright'); } catch (e) { pw = createRequire(process.cwd() + '/')('playwright'); }
const RACINE = process.cwd(), TOURS = +process.env.TOURS || 400;
let SITE = '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let f = path.join(RACINE, decodeURIComponent(q.url.split('?')[0]));
  if (f.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); } });
}).listen(0);
const port = srv.address().port;
const b = await pw.chromium.launch(), p = await (await b.newContext()).newPage();
await p.route(/gc\.zgo\.at|goatcounter|fonts\.g|workers\.dev/, r => r.abort());
await p.addInitScript(() => { try { localStorage.setItem('wg-c-wg_maitre', JSON.stringify('maitresse')); } catch (e) {} });
await p.goto('http://localhost:' + port + '/'); await p.waitForFunction(() => window.__moteur && window.__moteur.M, null, { timeout: 15000 });
const textes = await p.evaluate(TOURS => {
  const T = h => String(h).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
  const out = [], vus = new Set();
  for (const a of window.__moteur.M.ateliers) {
    const en = a.lang && /^en/.test(a.lang);
    const add = (champ, x, lang) => { if (x == null || x === '' || typeof x === 'number') return; const t = T(x); const k = a.id + champ + t; if (!vus.has(k)) { vus.add(k); out.push({ id: a.id, champ, t, en: lang || en }); } };
    add('titre', a.titre, false); add('desc', a.desc, false);
    for (let i = 0; i < TOURS; i++) {
      /* jeux à réglages (« Qu'est-ce que tu révises ? ») : un tour sur deux avec un réglage tiré au hasard */
      if (window.__moteur.optHasard) window.__moteur.R.o = a.options && i % 2 ? window.__moteur.optHasard(a) : window.__moteur.optDefaut(a);
      let g; try { g = a.gen(window.__moteur.R); } catch (e) { out.push({ id: a.id, champ: 'erreur', t: String(e) }); break; }
      add('q', g.q); add('expl', g.expl); add('dit', g.dit, g.lang ? /^en/.test(g.lang) : undefined);
      (g.choix || []).forEach(c => { const v = typeof c === 'object' ? c.v : c; add(String(v) === String(g.rep) ? 'choix' : 'leurre', typeof c === 'object' ? c.t : c); });
      /* ce que lit la voix (même logique que js/moteur.js) : la question, puis la bonne réponse si l'enfant se trompe */
      const parle = (x, lang) => { if (x == null || x === '') return; const t = T(x); const k = a.id + 'voix' + lang + t; if (!vus.has(k)) { vus.add(k); out.push({ id: a.id, champ: 'voix', t, en: lang === 'en', lang }); } };
      if (g.dit !== undefined) { if (Array.isArray(g.dit)) g.dit.forEach(x => parle(x[0], x[1])); else parle(g.dit, en ? 'en' : 'fr'); }
      else if (a.audio) parle(g.q, en ? 'en' : 'fr');
      const ch = (g.choix || []).map(c => typeof c === 'object' ? c : { t: c, v: c }), bonne = ch.find(c => String(c.v) === String(g.rep));
      if (bonne && (a.audio || en)) parle(bonne.dit || bonne.t, en ? 'en' : 'fr');
      if (en && g.ecouteChoix) ch.forEach(c => c.dit && parle(c.dit, 'en'));
      const kq = a.id + 'qcm' + T(g.q) + T(g.vis || '') + ch.map(c => T(c.t)).sort().join('|');
      if (ch.length && !vus.has(kq)) { vus.add(kq); out.push({ id: a.id, champ: 'qcm', q: T(g.q), vis: T(g.vis || ''), rep: bonne ? T(bonne.t) : '', leurres: ch.filter(c => c !== bonne).map(c => T(c.t)), t: '' }); }
    }
  }
  /* ce que la voix française prononce vraiment (commun.js, pourVoix) */
  out.forEach(x => { if (!x.en && typeof x.t === 'string') x.v = window.WG.pourVoix(x.t); });
  return { out, site: window.__moteur.M.id };
}, TOURS).then(r => { SITE = r.site; return r.out; });
await b.close(); srv.close();

// Mots en s au singulier (« 1 fois », « 1 mois ») : pas des pluriels fautifs.
const S_SING = new Set('fois mois pas bras souris corps poids temps dos cours repas jus ours tapis pays prix avis choix noix voix croix gaz riz nez os fils héros puis plus sous sens bus maïs anis ananas lilas radis cactus virus fois'.split(' '));
const sansCitations = t => t.replace(/«[^»]*»/g, ' ').replace(/"[^"]*"/g, ' ').replace(/“[^”]*”/g, ' ');
const REGLES = [
  ['contraction (du, des, au, aux)', t => t.match(/\b(de|à) (le|les) (?!plus\b|moins\b)[a-zàâçéèêëîïôûù]/i)],
  ['élision manquante', (t, en) => !en && sansCitations(t).match(/(^|[\s(«])(de|que|le|ne|je|me|te|se|jusque|lorsque|puisque) (?!onze\b|un\b|une\b|oui\b|ouate|yaourt|yoga|h(?:aie|ache|aine|all|amac|ambur|amster|anche|and|angar|anneton|aricot|areng|arpe|asard|aut|ausse|éron|être|ér(?:is|os)|ibou|ockey|omard|onte|ors|otte|oux|ublot|uit|urler|utte|yène))[aeiouyéèêàâîôûh]\p{L}/iu)],
  ['pluriel après 0 ou 1', t => { const m = t.match(/(^|[^\d,])[01] ([a-zàâçéèêëîïôûù]+s)\b/i); return m && !S_SING.has(m[2].toLowerCase()) && m; }],
  ['t euphonique au pluriel (laissent-ils, pas laisse-t-ils)', t => t.match(/-t-(ils|elles)\b/)],
  ['pronom masculin pour un nom féminin', t => t.match(/^(La|Une|Cette|Ma|Ta|Sa) [^:?!.]*?\s?[:,]?\s?[^?]*?-t-il\b/)],
  ['pronom féminin pour un nom masculin', t => t.match(/^(Le|Un|Mon|Ton|Son) [^:?!.]*?\s?[:,]?\s?[^?]*?-t-elle\b/)],
  ['pronom singulier pour un nom pluriel', t => t.match(/^(Les|Des|Ces|Mes|Tes|Ses) [^?]*?-t-(il|elle)\b/)],
  ['espace avant un point ou une virgule', t => t.match(/\p{L} [.,](?!\.)(\s|$)/u)],
  ['« des » devant un adjectif (de petites bêtes)', (t, en) => !en && sansCitations(t).match(/\bdes (petites|grandes|belles|beaux|grosses|longues|vieilles|nouveaux|nouvelles|petits (?!pois|déjà|vivants|ensemble|qui |que |de |du |d'|à )) ?\p{L}/iu)],
  ['question « Pourquoi + nom » sans inversion (peut-elle, est-il…)', (t, en) => !en && /^Pourquoi (le|la|les|l'|un|une|des|ce|cette|ces|mon|ma|mes|ton|ta|tes|son|sa|ses)\b[^?]*\?$/i.test(t) && !/-(t-)?(il|elle|ils|elles|on)\b/.test(t) && t.match(/^Pourquoi .{0,60}/)],
  ['double espace ou mot répété', t => t.match(/\b(\p{L}{2,}) \1\b/iu)],
];
const PERMIS = [/\bnous nous\b|\bvous vous\b/i, /\b(bye|very|no|so|hip) \1\b/i, /\b(tic|tac|toc|cot|ding|dong|ha|hi|ho)\b/i];
// Ateliers où les mauvaises réponses sont des phrases fautives exprès (« trouve la phrase bien écrite »).
const LEURRES_FAUTIFS = new Set(['interrogative', 'interrogative-cp', 'formes-phrases', 'types-phrases', 'homophones', 'homophones-ce2', 'homophones-cm2', 'participe', 'accord-verbe', 'singulier', 'genre', 'accords', 'pluriel', 'feminin', 'ponctuation', 'majuscule']);
const fautes = [];
for (const x of textes) {
  if (x.champ === 'leurre' && LEURRES_FAUTIFS.has(x.id)) continue;
  if (x.champ === 'erreur') { fautes.push(`${x.id} : le générateur plante (${x.t})`); continue; }
  // Liaisons (13/12/2026, Matthieu : « fabrique t on » au lieu de « fabrique-ton », « est-ce » dit « è-se ») : aucune inversion à trait d'union ne doit arriver telle quelle à la voix.
  if (x.v) { const m = x.v.match(/[\p{L}]-t-\p{L}+|\p{L}[tdTD]-(?:il|elle|on|ils|elles)(?![\p{L}-])|(?:^|[^\p{L}])(?:[Ee]st-ce|[Aa]s-tu)(?![\p{L}])/u); if (m) fautes.push(`${x.id} [${x.champ}] liaison mal lue par la voix : « ${m[0].trim()} » dans « ${x.v.slice(0, 160)} »`); }
  /* 16/12/2026 : « ranger » était lu « rangeur » ; tout mot en -anger(s) doit arriver à la voix en « -angé » */
  if (x.v) { const m = x.v.match(/\p{L}*anger(?=s?(?!\p{L}))/u); if (m) fautes.push(`${x.id} [${x.champ}] mot en -anger lu « -angeur » par la voix : « ${m[0]} » dans « ${x.v.slice(0, 160)} »`); }
  for (const [nom, f] of REGLES) {
    const m = f(x.t, x.en);
    if (m && !PERMIS.some(r => r.test(m[0]))) fautes.push(`${x.id} [${x.champ}] ${nom} : « ${m[0].trim()} » dans « ${x.t.slice(0, 160)} »`);
  }
}
// Voix (relecture du 07/12) : ce que lit la synthèse vocale, question et bonne réponse.
const VOIX = [
  ['émoji ou symbole lu par la voix (°C, −, →, cL, km/h…)', t => t.match(/\p{Extended_Pictographic}|[←-⇿−°]|\d ?(cL|mL|km\/h|kg)\b/u)],
  ['« son, mon, ton » devant une voyelle (liaison mal lue par la voix)', (t, en) => !en && t.match(/\b(son|mon|ton) [aeiouyéèêàâîôû]\p{L}*/iu)],
  ['texte français envoyé à la voix anglaise', (t, en) => en && t.match(/[éèêàçùœ«»]|\b(le|la|les|des|une|est|et|quel|quelle|bonne|réponse|c'est|qui|avec)\b/i)],
];
for (const x of textes) {
  if (x.champ !== 'voix') continue;
  for (const [nom, f] of VOIX) { const m = f(x.t, x.en); if (m) fautes.push(`${x.id} [voix ${x.lang}] ${nom} : « ${m[0].trim()} » dans « ${x.t.slice(0, 160)} »`); }
}
// Sens (relecture du 07/12) : une seule bonne réponse, aucun leurre défendable. Règles propres à chaque site.
const niveau = (l, n) => l.findIndex(x => x.includes(n));
const SENS = {
  sciences: [
    ['chaines-ce2', r => { const L = [['le blé', 'l\'herbe', 'la feuille', 'la salade', 'la plante d\'eau', 'les graines', 'les feuilles mortes', 'le nectar des fleurs', 'les algues', 'les feuilles d\'acacia', 'les jeunes pousses'], ['la souris', 'le lapin', 'la chenille', 'l\'escargot', 'le petit poisson', 'le moineau', 'le ver de terre', 'le papillon', 'le têtard', 'la girafe', 'le chevreuil', 'la sauterelle']];
      const n = niveau(L, r.rep); return r.leurres.some(l => niveau(L, l) === n || (n === 1 && niveau(L, l) !== 0) || (n === 0 && l === 'l\'araignée')) && 'un leurre pourrait aussi être mangé par cet animal'; }],
    ['regimes', r => { if (!/^Qui manque/.test(r.q)) return false; const L = [['🌿', '🌾', '🍃', '🌱'], ['🐰', '🐭', '🐛', '🐌', '🦗', '🐇', '🐟', '🦌']];
      const n = niveau(L, r.rep); return r.leurres.some(l => n === 0 ? niveau(L, l) !== -1 : niveau(L, l) !== 0) && 'un leurre forme aussi une chaîne alimentaire possible'; }],
    ['matieres-premieres', r => ((/cacao|chocolat/.test(r.rep) && r.leurres.some(l => /lait|fromage/.test(l))) || (/lait|fromage/.test(r.rep) && r.leurres.some(l => /cacao|chocolat/.test(l)))) && 'le chocolat au lait contient du lait : leurre défendable'],
    ['classification', r => /^Il a des écailles\. /.test(r.q) && 'des écailles : poisson ou reptile, deux réponses possibles'],
  ],
};
for (const x of textes) {
  if (x.champ !== 'qcm') continue;
  for (const [id, f] of (SENS[SITE] || [])) { if (id !== x.id) continue; const m = f(x); if (m) fautes.push(`${x.id} [sens] ${m} : « ${x.q} » ${x.vis} → ${x.rep} | leurres : ${x.leurres.join(' / ')}`); }
}
console.log(`${textes.length} textes vérifiés (${TOURS} tirages par atelier).`);
if (fautes.length) { console.log(`\n${fautes.length} faute(s) :\n` + fautes.join('\n')); process.exit(1); }
console.log('Aucune faute repérée par les règles d\'accord.');
