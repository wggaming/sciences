/* 24/12 : sous les jeux, on ne lit que les informations de la classe choisie (data-cl, data-toutes, data-du).
   Lancer : node test/textes-classe.mjs */
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path'; import assert from 'assert'; import { fileURLToPath } from 'url'; import { execSync } from 'child_process';
const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright');
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { let f = new URL(q.url, 'http://x').pathname; if (f.endsWith('/')) f += 'index.html'; fs.readFile(path.join(R, f), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
await new Promise(k => s.listen(0, k)); const U = 'http://localhost:' + s.address().port + '/', b = await chromium.launch(), err = [];
const NIV = ['CP', 'CE1', 'CE2', 'CM1', 'CM2', '6e'], cite = (t, n) => new RegExp('(^|[^\\p{L}\\d])' + n + '(?![\\p{L}\\d])', 'u').test(t);
for (const w of [390, 320]) {
  const c = await b.newContext({ viewport: { width: w, height: 800 }, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => err.push(e.message));
  await p.route(u => u.hostname !== 'localhost', x => x.abort()); await p.goto(U + '#cp'); await p.waitForFunction(() => window.__moteur);
  for (const n of [...NIV, 'CP']) {
    await p.click(`#niveaux [data-n="${n.toUpperCase()}"]`); const t = await p.innerText('.info');
    assert(cite(t, n), n + ' absent'); for (const x of NIV) if (x !== n) assert(!cite(t, x), `${n} : le texte parle aussi de ${x}`);
    assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, n + ' déborde');
  }
  await c.close();
}
assert.deepStrictEqual(err, []); await b.close(); s.close(); console.log('textes par classe : OK');
