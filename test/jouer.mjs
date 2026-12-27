// Gros bouton « Jouer » de l'accueil et « Jeu suivant » en fin de partie (24/12/2026).
// Usage : node test/jouer.mjs   (depuis la racine du dépôt ; sert le site lui-même, aucun serveur à lancer). Même fichier dans maths, francais, anglais, sciences.
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import assert from 'assert';
const { chromium } = createRequire(import.meta.url)('playwright');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let f = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (f.endsWith('/')) f += 'index.html';
  fs.readFile(path.join(process.cwd(), path.normalize(f)), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
});
await new Promise(k => srv.listen(0, k));
const U = 'http://localhost:' + srv.address().port + '/', b = await chromium.launch(), errs = [];
async function page(avant, w = 390) {
  const c = await b.newContext({ viewport: { width: w, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), p = await c.newPage();
  p.on('pageerror', e => errs.push(String(e))); await p.route(u => u.hostname !== 'localhost', r => r.abort());
  await p.addInitScript(() => localStorage.setItem('wg-c-wg_maitre', '"maitresse"')); if (avant) await p.addInitScript(avant);
  await p.goto(U + '#ce1'); await p.waitForFunction(() => window.__moteur); return p;
}
const etat = p => p.evaluate(() => { const s = window.__moteur.etat(); return { mode: s.mode, id: s.at && s.at.id, n: s.q.length }; });
async function finir(p, faute) { // répond à toutes les questions, une faute à la 1re si demandé
  const n = (await etat(p)).n;
  for (let i = 0; i < n; i++) {
    let a = await p.evaluate(() => window.__moteur.aide());
    while (a && a.etape) { for (const x of a.idx) await p.click(`.qcm [data-i="${x}"]`); await p.waitForTimeout(900); a = await p.evaluate(() => window.__moteur.aide()); }
    const ko = faute && !i;
    if (a.saisie) { for (const k of ko ? (a.rep === '7' ? '8' : '7') : a.rep) await p.click(`.saisie [data-k="${k}"]`); if (ko) await p.click('.saisie [data-k="ok"]'); }
    else await p.click(`.qcm [data-i="${ko ? (a.idx + 1) % a.n : a.idx}"]`);
    if (ko) { await p.click('#suite'); await p.waitForTimeout(150); } else await p.waitForTimeout(1000);
  }
}
const ids = p => p.evaluate(() => window.__moteur.M.ateliers.filter(a => a.niv === 'CE1').map(a => a.id));

await Promise.all([
  (async () => { // premier jeu en un toucher, une partie gratuite comptée, puis le jeu suivant
    const p = await page(), l = await ids(p);
    await p.click('#vite'); let e = await etat(p);
    assert.strictEqual(e.mode, 'atelier', 'la partie démarre au premier toucher'); assert.strictEqual(e.id, l[0]);
    assert.strictEqual(await p.evaluate(() => window.__moteur.reste()), 2);
    await finir(p, true); assert.ok(/Jeu suivant/.test(await p.textContent('.fin [data-prop]')), 'jeu suivant proposé');
    assert.ok(await p.isVisible('#changer') && await p.isVisible('#defi'));
    await p.click('#menu'); assert.ok(!(await p.textContent('#vite')).includes(await p.evaluate(i => window.__moteur.M.ateliers.find(a => a.id === i).titre, l[0])), 'le bouton passe au jeu suivant');
  })(),
  (async () => { // tout juste : les jeux proposés passent devant « Rejouer »
    const p = await page(); await p.click('#vite'); await finir(p, false);
    assert.ok(await p.isVisible('.fin-props [data-prop]')); assert.ok(!(await p.getAttribute('#encore', 'class')).includes('main'));
  })(),
  (async () => { // plus de partie gratuite : pas de gros bouton ; 320 px : rien ne déborde ; sans titre trop long
    const id = await (async () => { const p = await page(null, 320); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '320 px'); return p.evaluate(() => window.__moteur.M.id); })();
    const p = await page(`localStorage.setItem('wg-parties-${id}', '3')`); assert.ok(!(await p.$('#vite')), 'pas de bouton Jouer sans partie gratuite'); assert.ok(await p.isVisible('.restant'));
    assert.ok(await p.isVisible('#vite-jour'), 'le défi du jour, gratuit, prend la place'); assert.ok(!(await p.isVisible('[data-fid="jour"]')), 'un seul bouton défi');
    const q = await page(() => localStorage.setItem('wg-code', '"PA-AAAAA-BBBBB"')); assert.ok(await q.isVisible('#vite'), 'version complète : bouton présent');
  })(),
  (async () => { // dernière partie gratuite : bilan pour le parent (vrais résultats), rien ne ramène l'enfant à l'achat, fenêtre d'offre au clavier
    const id = await (async () => { const p = await page(); return p.evaluate(() => window.__moteur.M.id); })();
    const p = await page(`localStorage.getItem('wg-parties-${id}') || localStorage.setItem('wg-parties-${id}', '2')`);
    await p.click('#vite'); const n = (await etat(p)).n; await finir(p, true); await p.waitForSelector('.apres.parent');
    assert.ok(!(await p.$('#encore')), 'pas de « Rejouer » qui mène à l\'achat');
    const t = await p.textContent('.apres.parent'); assert.ok(t.includes((n - 1) + ' / ' + n), 'le vrai score : ' + t); assert.ok(/1 question à revoir/.test(t), t); assert.ok(/9,99 €/.test(t));
    assert.ok(await p.isVisible('#envoyer') && await p.isVisible('#fin-revoir') && await p.isVisible('#fin-jour'));
    await p.click('#voir-offre'); assert.strictEqual(await p.$$eval('.cf', x => x.length), 0, 'pas de confettis devant le prix');
    for (let i = 0; i < 12; i++) await p.keyboard.press('Tab'); assert.ok(await p.evaluate(() => !!document.activeElement.closest('.modal')), 'Tab reste dans la fenêtre');
    await p.keyboard.press('Escape'); assert.strictEqual(await p.$$eval('.modal', x => x.length), 0); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'voir-offre', 'le focus revient au bouton');
    await p.click('#fin-revoir'); assert.strictEqual((await etat(p)).mode, 'erreurs', 'révision offerte');
    await p.click('#retour'); await p.click('#vite-jour'); assert.strictEqual((await etat(p)).mode, 'jour');
  })(),
  (async () => { // première visite : on joue au premier toucher, sans question sur la voix ; question d'exemple juste pour chaque classe, hors des parties gratuites
    const p = await page(() => localStorage.removeItem('wg-c-wg_maitre')), ex = await p.evaluate(() => window.__moteur.M.exemples || null);
    if (ex) {
      for (const n of await p.evaluate(() => window.__moteur.M.niveaux)) {
        const x = ex[n]; assert.strictEqual(new Set(x.choix).size, 4); assert.strictEqual(x.choix.filter(c => c === x.rep).length, 1, n);
        await p.click(`#niveaux [data-n="${n}"]`); await p.click(`[data-ex="${x.choix.findIndex(c => c !== x.rep)}"]`);
        const t = await p.textContent('#ex-rep'); assert.ok(t.includes('La bonne réponse : ' + x.rep) && t.includes(x.expl), t); assert.strictEqual(await p.textContent('.exemple .ok'), x.rep);
      }
      assert.strictEqual(await p.evaluate(() => window.__moteur.reste()), 3, 'l\'exemple ne compte pas');
    } else assert.ok(!(await p.$('.exemple')));
    await p.click('#vite'); assert.ok(!(await p.$('.modal')), 'pas de question avant de jouer'); assert.strictEqual((await etat(p)).mode, 'atelier');
    await p.click('#retour'); assert.ok(!(await p.$('.exemple'))); assert.ok(await p.isVisible('#ch-voix'), 'la voix se change sous les jeux');
  })()
]);
await b.close(); srv.close();
assert.deepStrictEqual(errs, []); console.log('jouer OK');
