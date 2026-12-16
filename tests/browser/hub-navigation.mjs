// Navigation, focus clavier et modale dans le Hub complet, sur données FICTIVES
// (hub-app.html). PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/google-chrome node tests/browser/hub-navigation.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const PAGE = new URL('./hub-app.html', import.meta.url).href;
const opts = { headless: true, args: ['--allow-file-access-from-files', '--disable-background-networking'] };
if (process.env.PLAYWRIGHT_CHROMIUM_PATH) opts.executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;
const b = await chromium.launch(opts);
// Largeur réelle du widget dans Grist (≈ 660 px de contenu), hauteur courte.
const p = await b.newPage({ viewport: { width: 880, height: 560 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
const aller = async (r) => { await p.evaluate((x) => { location.hash = '#/' + x; }, r); await p.waitForTimeout(250); };
const parcours = () => p.evaluate(() => [...document.querySelectorAll('#hub-parcours :is(a,button)')].map((x) => ({
  classe: x.className, texte: x.textContent.trim(), label: x.getAttribute('aria-label'), href: x.getAttribute('href') })));
await p.goto(PAGE + '#/monespace');
await p.waitForSelector('.hub-mesure, .kpi');

// ---- Barre latérale : un domaine déplié ne pousse pas Pilotage / Mon espace / Wiki hors écran ----
await aller('innovation');
for (const nom of ['Pilotage', 'Mon espace', 'Wiki']) {
  const bas = await p.evaluate((n) => [...document.querySelectorAll('#hub-nav .nav-entree')].find((a) => a.textContent.trim() === n).getBoundingClientRect().bottom, nom);
  assert.ok(bas <= 560, nom + ' visible sans défilement du menu');
}
assert.equal(await p.locator('#hub-nav .nav-branche .nav-branche').count(), 0, 'aucun troisième niveau');

// ---- « Retour » : l'historique devient secondaire, jamais « Bonsoir » ----
let pc = await parcours();
assert.deepEqual(pc.map((x) => x.classe), ['parcours-histo'], 'espace : pas de parent, seulement l’historique');
assert.equal(pc[0].label, 'Page précédente : Mon espace');
assert.equal(pc[0].texte, '', 'bouton-icône');

await aller('ecosysteme/structures');
await aller('ecosysteme/structure/4');
pc = await parcours();
const parent = pc.find((x) => x.classe === 'parcours-parent');
assert.equal(parent.texte, 'Structures', 'libellé = destination');
assert.equal(parent.href, '#/ecosysteme/structures');
assert.match(pc[0].label, /^Page précédente : Structures$/, 'titre d’historique sans compteur');
assert.equal(await p.getAttribute('#hub-nav a[title="Structures"]', 'aria-current'), 'true');

// Le parent d'une fiche ouverte depuis une mission est la mission.
await aller('innovation/mission/11');
await aller('projets/projet/1');
pc = await parcours();
assert.equal(pc.find((x) => x.classe === 'parcours-parent').texte, 'CIFRE');
await aller('interactions/1');
pc = await parcours();
assert.equal(pc.find((x) => x.classe === 'parcours-parent').texte, 'Interactions');
for (const x of pc) assert.ok(!/Bonsoir|\d+$/.test(x.label || x.texte), 'libellés fiables : ' + x.label);

// Le parent mène bien à la liste.
await p.click('.parcours-parent');
await p.waitForTimeout(250);
assert.equal(await p.evaluate(() => location.hash), '#/interactions');

assert.deepEqual(errs, []);
console.log('hub-navigation (navigateur) : OK');
await b.close();
