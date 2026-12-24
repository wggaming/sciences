/* 24/12/2026 : « Ma séance » (2 erreurs, un jeu à finir, un nouveau), révision offerte de « Mes erreurs », résultats datés, Pass famille et 6e.
   Lancer : node test/seance.mjs   (même fichier dans maths, francais, anglais, sciences) */
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path'; import assert from 'assert'; import { fileURLToPath } from 'url'; import { execSync } from 'child_process';
const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright');
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { let f = new URL(q.url, 'http://x').pathname; if (f.endsWith('/')) f += 'index.html'; fs.readFile(path.join(R, f), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
await new Promise(k => s.listen(0, k)); const U = 'http://localhost:' + s.address().port + '/', b = await chromium.launch(), err = [];
const page = async (h, ls = {}, date) => {
  const c = await b.newContext({ viewport: { width: 375, height: 760 }, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => err.push(e.message));
  if (date) await p.clock.install({ time: new Date(date) });
  await p.route(u => u.hostname !== 'localhost', x => /workers\.dev/.test(x.request().url()) ? x.fulfill({ json: { ok: true, produit: 'PA', six: globalThis.six } }) : x.abort());
  await p.addInitScript(o => { if (!localStorage.getItem('t')) { localStorage.setItem('t', '1'); localStorage.setItem('wg-c-wg_maitre', '"maitresse"'); for (const k in o) localStorage.setItem(k, JSON.stringify(o[k])); } }, ls);
  await p.goto(U + h); await p.waitForFunction(() => window.__moteur); return p;
};
/* termine la partie en passant par la vraie question en cours, sans attendre les animations */
const finir = async (p, rates = 0) => {
  const n = await p.evaluate(() => window.__moteur.etat().q.length);
  for (let i = 0; i < n; i++) {
    await p.waitForFunction(k => window.__moteur.etat().i === k && window.__moteur.aide(), i);
    let a = await p.evaluate(() => window.__moteur.aide());
    while (a && a.etape) { for (const x of a.idx) await p.click(`.qcm [data-i="${x}"]`); await p.waitForTimeout(900); a = await p.evaluate(() => window.__moteur.aide()); }
    const ko = i < rates;
    if (a.saisie) { for (const k of ko ? (a.rep === '7' ? '8' : '7') : a.rep) await p.click(`.saisie [data-k="${k}"]`); if (ko) await p.click('.saisie [data-k="ok"]'); }
    else await p.click(`.qcm [data-i="${ko ? (a.idx + 1) % a.n : a.idx}"]`);
    if (ko) await p.click('#suite');
  }
  await p.waitForSelector('.card.fin');
};
const D = p => p.evaluate(() => JSON.parse(localStorage.getItem('wg-' + window.__moteur.M.id + '-p1')));
await Promise.all([
  (async () => { // gratuit : une partie avec des fautes, puis la révision offerte, une seule fois
    const p = await page('#ce1'); await p.click('#vite'); await finir(p, 2);
    let d = await D(p); assert.strictEqual(d.hist.length, 1); assert(d.hist[0].t > 1e12 && d.hist[0].a && d.hist[0].n >= d.hist[0].s); assert.strictEqual(Object.keys(d.erreurs).length, 2);
    await p.click('#menu'); assert.match(await p.innerText('[data-a="erreurs"]'), /offert/); await p.click('[data-a="erreurs"]');
    assert.strictEqual(await p.evaluate(() => window.__moteur.etat().mode), 'erreurs'); await finir(p);
    assert.match(await p.innerText('.fin'), /révision offerte/); assert(!(await p.$('#encore'))); d = await D(p); assert.strictEqual(Object.keys(d.erreurs).length, 0);
    await p.click('#menu'); assert(await p.isVisible('[data-a="erreurs"].ferme')); await p.click('[data-a="erreurs"]'); assert(await p.isVisible('.modal'));
    assert.strictEqual(await p.evaluate(() => window.__moteur.reste()), 2, 'la révision offerte ne prend pas de partie gratuite');
  })(),
  (async () => { // séance : 2 erreurs + un jeu à finir + un nouveau, étoiles et résultats gardés, une partie gratuite comptée
    const p = await page('#ce1'); const pre = await p.evaluate(() => { const m = window.__moteur, l = m.M.ateliers.filter(a => a.niv === 'CE1'), id = m.M.id, q = [0, 1, 2].map(() => { const x = l[0].gen(m.R); x.at = l[0].id; x.cle = 'k' + Math.random(); return x; }), e = {}; q.forEach(x => { e[x.cle] = x; });
      localStorage.setItem('wg-' + id + '-p1', JSON.stringify({ best: { [l[0].id]: 1 }, erreurs: e, notes: [] })); m.accueil(); return l[0].id; });
    await p.click('[data-fid="seance"]'); const e = await p.evaluate(() => { const x = window.__moteur.etat(); return { m: x.mode, at: x.q.map(q => q.at) }; });
    assert.strictEqual(e.m, 'seance'); const j = [...new Set(e.at)]; assert.strictEqual(j.length, 2); assert(j.includes(pre)); assert(e.at.length >= 12 && e.at.length <= 18, String(e.at.length));
    if (process.env.SHOTS) { await finir(p); await p.screenshot({ path: process.env.SHOTS + '/seance.png' }); const d = await D(p); assert.strictEqual(d.hist.length, 2); assert(j.every(x => d.best[x] >= 3)); assert.match(await p.innerText('.fin'), /Encore 2 parties gratuites/); }
    else { await p.evaluate(() => { const x = window.__moteur.etat(); x.i = x.q.length - 1; x.score = x.q.length - 1; }); }
    assert.strictEqual(await p.evaluate(() => window.__moteur.reste()), 2);
  })(),
  (async () => { // Pass famille : la 6e reste ouverte si l'achat date d'avant le 1er janvier 2027
    const p = await page('#6e', { 'wg-codes': ['PA-AAAAA-BBBBB'] }, '2026-12-30T10:00:00+01:00'); assert(!(await p.$('.atelier.ferme'))); assert.strictEqual(await p.evaluate(() => localStorage.getItem('wg-c-wg_six')), '"1"');
    const q = await page('#6e', { 'wg-codes': ['PA-AAAAA-BBBBB'], 'wg-c-wg_six': '1', 'wg-c-wg_classe': '6E' }, '2027-01-05T10:00:00+01:00'); assert(!(await q.$('[data-a="controle"].ferme')), 'acheté avant : 6e ouverte');
    const r = await page('#6e', { 'wg-codes': ['PA-AAAAA-BBBBB'], 'wg-c-wg_six': '0', 'wg-c-wg_classe': '6E' }, '2027-01-05T10:00:00+01:00'); assert(await r.$('[data-a="controle"].ferme'), 'acheté après : 6e fermée');
    await r.evaluate(() => window.__moteur.niveau('CE1')); assert(!(await r.$('.atelier.ferme')), 'les autres classes restent ouvertes');
  })()
]);
assert.deepStrictEqual(err, []); await b.close(); s.close(); console.log('séance, révision offerte, 6e : OK');
