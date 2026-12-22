// Parcours complet à 390 px : 3 parties gratuites, verrou, écran de fin avec l'offre, puis version complète (tous les ateliers, contrôle, erreurs).
// Usage : python3 -m http.server 8080 (dans le dossier du site) puis node test/test.mjs <site>
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = process.env.PORT || 8080, site = process.argv[2], PREF = { maths: 'MA', francais: 'LF', anglais: 'AN', sciences: 'SC' }[site];
const b = await chromium.launch(), errs = [], out = process.env.OUT || '/tmp';
let achete = '';
const PFX = { pass: 'PA', classe_cp: 'CP', classe_ce1: 'C1', classe_ce2: 'C2', classe_cm1: 'M1', classe_cm2: 'M2', classe_6e: 'S6' };
async function page(code) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push(m.text()); });
  await p.route(/gc\.zgo\.at|goatcounter|fonts\.g/, r => r.abort());
  await p.route(/workers\.dev/, r => { const d = JSON.parse(r.request().postData() || '{}'); r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(d.action === 'verifier' ? { ok: true, produit: d.code.slice(0, 2) } : d.action === 'acheter_jeu' ? (achete = d.produit, { url: 'http://localhost:' + PORT + '/?achat=1', paiement: 'tr_test' }) : d.action === 'retour' ? { code: PFX[achete] + '-AAAAA-BBBBB', produit: PFX[achete] } : { erreur: 'serveur' }) }); });
  if (code) await p.addInitScript(c => { localStorage.setItem('wg-code', JSON.stringify(c)); localStorage.setItem('wg-c-wg_maitre', JSON.stringify('maitre')); }, code);
  await p.goto('http://localhost:' + PORT + '/'); return p;
}
const large = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 ? document.documentElement.scrollWidth : 0);
async function repondre(p, juste) {
  let a = await p.evaluate(() => window.__moteur.aide());
  /* problème pas à pas : les étapes d'abord (toujours justes ici), puis le calcul */
  while (a && a.etape) {
    for (const i of a.idx) await p.click(`.qcm [data-i="${i}"]`);
    await p.waitForTimeout(900); const w = await large(p); if (w) errs.push('débordement étape ' + a.etape + ' ' + w);
    a = await p.evaluate(() => window.__moteur.aide());
  }
  if (a.saisie) {
    const v = juste ? a.rep : (a.rep === '7' ? '8' : '7');
    for (const k of v) await p.click(`.saisie [data-k="${k === ',' ? ',' : k}"]`);
    /* bonne réponse : validée sans OK ; mauvaise : OK */
    if (!juste) await p.click('.saisie [data-k="ok"]');
  } else {
    const i = juste ? a.idx : (a.idx + 1) % a.n;
    await p.click(`.qcm [data-i="${i}"]`);
  }
  if (juste) await p.waitForTimeout(1000); else { await p.waitForSelector('#suite'); const w = await large(p); if (w) errs.push('débordement ' + w); await p.click('#suite'); await p.waitForTimeout(150); }
}
async function partie(p, id, fautes = []) {
  await p.click(`[data-a="${id}"]`);
  if (await p.$('.choix-maitre')) { await p.screenshot({ path: `${out}/${site}-maitre.png` }); await p.click('.choix-maitre [data-m="maitresse"]'); await p.waitForTimeout(150); }
  /* jeu à réglages (« Qu'est-ce que tu révises ? », depuis le 08/12) : on garde le choix proposé et on lance */
  if (await p.$('.card.reglage')) { await p.click('#parti'); await p.waitForTimeout(150); if (await p.$('.choix-maitre')) { await p.click('.choix-maitre [data-m="maitresse"]'); await p.waitForTimeout(150); } }
  if (await p.$('details.plus[open]')) errs.push(id + ' : « Aller plus loin » ouvert d\'office');
  const n = await p.evaluate(() => window.__moteur.etat().q.length);
  for (let i = 0; i < n; i++) await repondre(p, !fautes.includes(i));
  const note = await p.textContent('.card.fin .note');
  return { n, note };
}
let p = await page();
const M = await p.evaluate(() => window.__moteur.M.ateliers.map(a => ({ id: a.id, niv: a.niv }))), NIV = await p.evaluate(() => window.__moteur.M.niveaux);
// 1. les générateurs : bonne réponse présente une seule fois, pas de choix en double
for (const a of M) { const pb = await p.evaluate(id => window.__moteur.verifier(id, 300), a.id); if (pb.length) errs.push(a.id + ' : ' + pb.join(' ; ')); }
console.log(M.length, 'ateliers vérifiés');
const sansPlus = await p.evaluate(() => window.__moteur.M.ateliers.filter(a => !(window.PLUS || {})[a.id]).map(a => a.id));
if (sansPlus.length) errs.push('sans « Aller plus loin » : ' + sansPlus.join(', '));
// 2a. verrou avec des parties gratuites restantes (consigne : aucun prix) : message doux + un jeu gratuit proposé, qui se lance
await p.evaluate(() => { window.__ev = []; const t = window.track; window.track = n => { window.__ev.push(n); t && t(n); }; });
for (const v of ['controle', 'erreurs']) {
  await p.click(`[data-a="${v}"]`); if (await p.$('.choix-maitre')) { await p.click('.choix-maitre [data-m="maitresse"]'); }
  await p.waitForTimeout(150);
  if (await p.evaluate(() => /€/.test(document.querySelector('.modal')?.innerText || '€'))) errs.push(v + ' verrouillé : prix affiché alors qu\'il reste des parties gratuites');
  if (!(await p.$('.modal [data-jouer]'))) errs.push(v + ' verrouillé : pas de jeu gratuit proposé');
  if (v === 'controle') await p.screenshot({ path: `${out}/${site}-verrou-doux.png` });
  await p.click('.modal .x');
}
await p.click('#profil'); if (!(await p.$('.modal [data-jouer]'))) errs.push('profil : pas de message doux'); 
await p.click('#v-parent'); if (!(await p.isVisible('.modal .offre.pass'))) errs.push('« Parents : voir la version complète » sans offre'); await p.click('.modal .x');
if (!(await p.evaluate(() => window.__ev.includes('verrou-doux-controle') && window.__ev.includes('offre-vue-doux')))) errs.push('mesure verrou doux absente');
if ((await p.evaluate(() => window.__moteur.reste())) !== 3) errs.push('le message doux a consommé une partie');
// 2. gratuit : 3 parties au choix (dont un atelier CM1), écran de fin avec l'offre, puis tout se verrouille
const essais = [M.find(x => x.niv === 'CP'), M.filter(x => x.niv === 'CP')[3], M.find(x => x.niv === 'CM1')];
for (let k = 0; k < 3; k++) {
  const a = essais[k];
  await p.click(`#niveaux [data-n="${a.niv}"]`);
  if (k === 0) await p.screenshot({ path: `${out}/${site}-accueil-cp.png` });
  const avant = await p.textContent('.restant');
  if (!avant.includes(String(3 - k))) errs.push(`compteur avant partie ${k + 1} : ${avant}`);
  const r = await partie(p, a.id, [2]);
  if (r.note !== `${r.n - 1} / ${r.n}`) errs.push(`${a.id} note ${r.note}`);
  if (!(await p.isVisible('#voir-offre'))) errs.push(`${a.id} : pas d'offre en fin de partie gratuite`);
  const w = await large(p); if (w) errs.push(`${a.id} débordement ${w}`);
  if (k === 2) await p.screenshot({ path: `${out}/${site}-fin-gratuit.png` });
  await p.click('#menu');
}
if (!(await p.textContent('.restant')).includes('terminées')) errs.push('compteur pas à zéro après 3 parties');
for (const niv of NIV) {
  await p.click(`#niveaux [data-n="${niv}"]`);
  const ferme = M.find(x => x.niv === niv);
  await p.click(`[data-a="${ferme.id}"]`);
  if (!(await p.isVisible('.modal .offre.pass'))) errs.push('pas d\'offre après 3 parties sur ' + ferme.id);
  if (!(await p.isVisible('.modal .intro-offre'))) errs.push('offre après 3 parties : pas de mot pour le parent');
  if (niv === NIV[0]) await p.screenshot({ path: `${out}/${site}-verrou-offre.png` });
  await p.click('.modal .x');
}
// prix : absent de la page d'accueil, présent dans l'offre
const txt = await p.evaluate(() => document.body.innerText);
if (/€/.test(txt)) errs.push('prix visible sur l\'accueil');
// achat simulé : retour avec code
// grille du 22/12/2026 : Pass famille, Pass 2 classes, puis Pass de la classe affichée ; plus de matière seule
await p.click('#niveaux [data-n="CP"]'); await p.click('[data-offre]');
const ordre = await p.evaluate(() => [...document.querySelectorAll('.modal [data-p]')].map(x => x.getAttribute('data-p')));
if (Date.now() < Date.parse('2027-01-04T00:00:00+01:00') ? ordre.join() !== 'pass' : (ordre[0] !== 'pass' || ordre[1] !== 'duo' || !/^classe_/.test(ordre[2] || '') || ordre.length !== 3)) errs.push('offre : ordre inattendu ' + ordre);
const niv = await p.evaluate(() => document.querySelector('#niveaux [aria-pressed="true"]').getAttribute('data-n'));
if (ordre[2] !== 'classe_' + niv.toLowerCase()) errs.push('offre : Pass classe ' + ordre[2] + ' pour l\'onglet ' + niv);
/* les événements sont gardés dans sessionStorage : le clic part aussitôt vers le paiement (simulé), la page change */
await p.evaluate(() => { window.__ev = []; const t = window.track; window.track = n => { window.__ev.push(n); try { sessionStorage.setItem('__ev', JSON.stringify(window.__ev)); } catch (e) {} t && t(n); }; });
await p.click(`.modal [data-p="${ordre[2]}"]`);
/* retour du paiement simulé : attendre l'écran « Merci » plutôt qu'un délai fixe (échouait sur machine chargée) */
await p.waitForSelector('.code-achat', { timeout: 20000 });
const evA = await p.evaluate(() => JSON.parse(sessionStorage.getItem('__ev') || '[]')); if (!evA.includes('clic-achat-bouton') || !evA.includes('clic-achat-' + ordre[2])) errs.push('mesure clic achat : ' + evA);
const code = await p.evaluate(() => localStorage.getItem('wg-codes'));
if (!code || !code.includes(PFX[ordre[2]] + '-')) errs.push('achat simulé : pas de code ' + code);
if (!(await p.evaluate(() => WG.droit()))) errs.push('Pass classe : la classe achetée reste fermée');
const autre = NIV.find(n => n !== niv); await p.evaluate(n => document.querySelector(`#niveaux [data-n="${n}"]`).click(), autre);
if (await p.evaluate(() => WG.droit())) errs.push('Pass classe : ouvre aussi ' + autre);
// 3. version complète : chaque atelier, contrôle, erreurs
p = await page('PA-AAAAA-BBBBB');
for (const niv of NIV) {
  await p.click(`#niveaux [data-n="${niv}"]`);
  for (const a of M.filter(x => x.niv === niv)) {
    const r = await partie(p, a.id, a.id.length % 3 ? [] : [0]);
    if (!/\d+ \/ \d+/.test(r.note)) errs.push(a.id + ' note ' + r.note);
    if (await p.isVisible('#voir-offre')) errs.push('offre affichée avec le Pass');
    await p.screenshot({ path: `${out}/${site}-${a.id}-fin.png` });
    await p.click('#menu');
  }
  const r = await partie(p, 'controle', [3, 9]);
  if (r.note !== '18 / 20') errs.push(niv + ' contrôle ' + r.note);
  await p.click('#menu');
  const nErr = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('wg-' + window.__moteur.M.id + '-p1')).erreurs).length);
  if (!nErr) errs.push('aucune erreur enregistrée');
  await p.click('[data-a="erreurs"]');
  if (await p.$('details.plus[open]')) errs.push(id + ' : « Aller plus loin » ouvert d\'office');
  const n = await p.evaluate(() => window.__moteur.etat().q.length);
  for (let i = 0; i < n; i++) await repondre(p, true);
  await p.click('#menu');
}
// captures d'une question de chaque atelier
p = await page('PA-AAAAA-BBBBB');
for (const niv of NIV) {
  await p.click(`#niveaux [data-n="${niv}"]`);
  for (const a of M.filter(x => x.niv === niv)) { await p.click(`[data-a="${a.id}"]`); await p.waitForTimeout(150); await p.screenshot({ path: `${out}/${site}-${a.id}.png` }); const w = await large(p); if (w) errs.push(`${a.id} débordement ${w}`); await p.click('#retour'); }
}
console.log('ERREURS', errs.length, errs.slice(0, 30)); await b.close(); if (errs.length) process.exit(1);
