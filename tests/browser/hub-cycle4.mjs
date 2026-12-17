// Cycle 4 dans le Hub complet, sur données FICTIVES (hub-app.html) : le pied
// de menu (« Travail » : Pilotage, Mon espace, Wiki) reste visible mais ne
// recouvre JAMAIS une entrée du menu, même à faible hauteur et avec une
// branche dépliée (Pilotage sur « Projets et opportunités », ou un domaine).
// PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/google-chrome node tests/browser/hub-cycle4.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const PAGE = new URL('./hub-app.html', import.meta.url).href;
const opts = { headless: true, args: ['--allow-file-access-from-files', '--disable-background-networking'] };
if (process.env.PLAYWRIGHT_CHROMIUM_PATH) opts.executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;
const b = await chromium.launch(opts);
const errs = [];

// Une entrée est « recouverte » si son centre est dans la partie visible de la
// zone qui la fait défiler, mais qu'un autre élément (le pied) s'y trouve dessus.
const recouvertes = (p) => p.evaluate(() => {
  const defilant = (el) => { for (let x = el.parentElement; x; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowY)) return x; return null; };
  return [...document.querySelectorAll('#hub-nav a')].filter((a) => {
    const r = a.getBoundingClientRect();
    if (!r.height) return false;
    const z = defilant(a)?.getBoundingClientRect() || { top: 0, bottom: innerHeight };
    const y = r.top + r.height / 2, x = r.left + Math.min(r.width / 2, 40);
    if (y < Math.max(z.top, 0) + 2 || y > Math.min(z.bottom, innerHeight) - 2) return false; // hors de la zone visible (ou coupé au bord, à l’arrondi près) : défiler suffit
    const dessus = document.elementFromPoint(x, y);
    return !(dessus && (dessus === a || a.contains(dessus)));
  }).map((a) => a.textContent.trim());
});

for (const [largeur, hauteur] of [[1000, 640], [1000, 600], [880, 560], [880, 480]]) {
  const p = await b.newPage({ viewport: { width: largeur, height: hauteur } });
  p.on('pageerror', (e) => errs.push(e.message));
  for (const route of ['projets', 'projets/opportunite/4', 'innovation', 'innovation/mission/21', 'monespace']) {
    await p.goto(PAGE + '#/' + route); await p.waitForSelector('#hub-nav .nav-entree'); await p.waitForTimeout(250);
    const cas = `${largeur}×${hauteur} ${route}`;
    assert.deepEqual(await recouvertes(p), [], cas + ' : aucune entrée recouverte');
    // Le pied reste entièrement visible sans défiler.
    const pied = await p.evaluate(() => [...document.querySelectorAll('#hub-nav .nav-pied .nav-entree')].map((a) => a.getBoundingClientRect().bottom));
    assert.ok(pied.length === 3 && pied.every((y) => y <= hauteur + 0.5), cas + ' : Pilotage, Mon espace et Wiki visibles');
    // Chaque entrée au-dessus du pied s'atteint en faisant défiler sa zone, et n'est alors pas recouverte.
    const entrees = await p.evaluate(() => [...document.querySelectorAll('#hub-nav .nav-entree')].filter((a) => !a.closest('.nav-pied')).map((a) => a.getAttribute('href')));
    for (const href of entrees) {
      await p.evaluate((h) => document.querySelector(`#hub-nav .nav-entree[href="${h}"]`).scrollIntoView({ block: 'nearest' }), href);
      assert.deepEqual(await recouvertes(p), [], cas + ' : ' + href + ' atteint sans recouvrement');
      const visible = await p.evaluate((h) => { const a = document.querySelector(`#hub-nav .nav-entree[href="${h}"]`); const x = a.getBoundingClientRect(); const d = document.elementFromPoint(x.left + 20, x.top + x.height / 2); return a.contains(d); }, href);
      assert.ok(visible, cas + ' : ' + href + ' cliquable une fois atteint');
    }
  }
  await p.close();
}
// Le menu en tiroir (fenêtre étroite) suit la même règle.
const t = await b.newPage({ viewport: { width: 660, height: 520 } });
t.on('pageerror', (e) => errs.push(e.message));
await t.goto(PAGE + '#/projets'); await t.waitForSelector('.nav-mobile');
await t.click('.nav-mobile'); await t.waitForTimeout(200);
assert.deepEqual(await recouvertes(t), [], 'tiroir : aucune entrée recouverte');
await t.close();

assert.deepEqual(errs, []);
console.log('hub-cycle4 (navigateur) : OK');
await b.close();
