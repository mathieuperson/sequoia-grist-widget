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

// ---- « ← Retour · <page précédente> » en texte visible, jamais « Bonsoir » ----
let pc = await parcours();
assert.deepEqual(pc.map((x) => [x.classe, x.texte]), [['parcours-retour', 'Retour · Mon espace']], 'retour visible, sans parent ni →');

await aller('ecosysteme/structures');
await aller('ecosysteme/structure/4');
pc = await parcours();
assert.deepEqual(pc.map((x) => [x.classe, x.texte]), [['parcours-retour', 'Retour · Structures']], 'titre d’historique sans compteur ; pas de lien parent quand l’historique existe');
assert.equal(await p.getAttribute('#hub-nav a[title="Structures"]', 'aria-current'), 'true');

// Parcours le plus fréquent : structure → interaction → Retour, à la même position de lecture.
await p.evaluate(() => { document.querySelector('#hub-contenu').scrollTop = 120; });
const position = await p.evaluate(() => document.querySelector('#hub-contenu').scrollTop);
assert.ok(position > 0, 'la fiche défile');
await p.click('#hub-contenu a[href="#/interactions/1"]'); await p.waitForTimeout(300);
pc = await parcours();
assert.deepEqual(pc.map((x) => x.texte), ['Retour · Société Gamma Systèmes']);
await p.click('.parcours-retour'); await p.waitForTimeout(350);
assert.equal(await p.evaluate(() => location.hash), '#/ecosysteme/structure/4', 'Retour ramène à la structure');
assert.equal(await p.evaluate(() => document.querySelector('#hub-contenu').scrollTop), position, 'position de lecture reprise');
pc = await parcours();
assert.deepEqual(pc.map((x) => x.classe), ['parcours-retour', 'parcours-histo'], '→ seulement quand une page suivante existe');
assert.equal(pc[1].label, 'Page suivante : Réunion de lancement de la thèse');
for (const x of pc) assert.ok(!/Bonsoir|\d+$/.test(x.label || x.texte), 'libellés fiables : ' + (x.label || x.texte));

// Sans historique (fiche ouverte directement), seul le parent est proposé, avec « ↑ », pas « ‹ ».
const directe = await b.newPage({ viewport: { width: 880, height: 560 } });
directe.on('pageerror', (e) => errs.push(e.message));
await directe.goto(PAGE + '#/ecosysteme/structure/4'); await directe.waitForSelector('.fiche-tete');
const seul = await directe.evaluate(() => [...document.querySelectorAll('#hub-parcours :is(a,button)')].map((x) => [x.className, x.textContent.trim(), x.getAttribute('aria-label'), x.getAttribute('href')]));
assert.deepEqual(seul, [['parcours-parent', 'Structures', 'Remonter à Structures', '#/ecosysteme/structures']]);
await directe.close();

// Le titre d'historique d'une brique est son nom, pas le pré-remplissage de son bouton « Tâche ».
await aller('innovation/mission/21/brique/1');
await aller('innovation/mission/21');
// Cycle 3 : titre long → libellé court visible ; le nom accessible commence par ce libellé
// (WCAG 2.5.3) et donne ensuite le titre complet.
assert.deepEqual((await parcours()).map((x) => [x.texte, x.label]), [['Retour · Brique', 'Retour · Brique : Bibliothèque de compression de modèles']]);
await aller('innovation/mission/21/brique/1');
await p.click('#hub-contenu .fiche-actions [data-action="tache"]'); await p.waitForSelector('.modale');
assert.equal(await p.inputValue('.modale input[name="Titre"]'), 'Brique · Bibliothèque de compression de modèles : ', 'titre de tâche pré-rempli');

await p.keyboard.press('Escape'); await p.waitForTimeout(100);
assert.equal(await p.locator('.modale').count(), 0, 'modale de tâche fermée');

// ---- Focus clavier : restauré après re-rendu ----
const actif = () => p.evaluate(() => {
  const a = document.activeElement;
  return { tag: a.tagName, href: a.getAttribute('href'), action: a.dataset.action || null, zone: a.closest('#hub-nav') ? 'menu' : a.closest('#hub-parcours') ? 'parcours' : a.closest('.modale') ? 'modale' : a.closest('#hub-contenu') ? 'contenu' : a === document.body ? 'body' : 'autre', classe: a.className };
});
await aller('projets');
await p.focus('#hub-nav a[href="#/interactions"]');
await p.keyboard.press('Enter'); await p.waitForTimeout(250);
assert.deepEqual([(await actif()).zone, (await actif()).href], ['menu', '#/interactions'], 'menu : le focus reste sur le lien activé');
// Cycle 3 : arrivée par le menu, la page d'avant n'a pas de rapport : parent logique, pas « Retour ».
assert.deepEqual((await parcours()).map((x) => [x.classe, x.texte]), [['parcours-parent', 'Pilotage']], 'menu : parent logique au lieu de Retour');
await aller('interactions/1');
await p.focus('#hub-parcours [data-pas="-1"]');
await p.keyboard.press('Enter'); await p.waitForTimeout(300);
assert.equal(await p.evaluate(() => location.hash), '#/interactions');
assert.equal((await actif()).zone, 'parcours', 'parcours : le focus reste dans la barre');
// Un lien du contenu détruit par la navigation : le focus va au titre de la nouvelle vue.
await aller('ecosysteme/structure/4');
await p.focus('#hub-contenu .ariane a[href="#/ecosysteme/structures"]');
await p.keyboard.press('Enter'); await p.waitForTimeout(300);
assert.notEqual((await actif()).zone, 'body', 'contenu : jamais de retour sur <body>');
// Pas de cadre autour de la zone de contenu ni du titre focalisé par script.
for (const sel of ['#hub-contenu', '#hub-contenu h2']) {
  await p.evaluate((s) => { const e = document.querySelector(s); if (!e.hasAttribute('tabindex')) e.setAttribute('tabindex', '-1'); e.focus(); }, sel);
  assert.equal(await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'none', sel + ' : pas d’anneau');
}
await aller('innovation');
await p.keyboard.press('Tab');
assert.equal(await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid', 'les contrôles gardent l’anneau');
// Rechargement des données (Grist) sans navigation : le bouton focalisé est retrouvé.
await aller('projets/opportunite/3');
await p.focus('#hub-contenu [data-action="tache"]');
await p.evaluate(() => window.APP.recharger()); await p.waitForTimeout(300);
assert.equal((await actif()).action, 'tache', 'rechargement : focus conservé sur « Tâche »');

// ---- Modale : focus piégé, rendu au déclencheur, anneau visible ----
await p.focus('#hub-contenu [data-action="editer-fiche"]');
await p.keyboard.press('Enter'); await p.waitForSelector('.modale');
assert.equal((await actif()).zone, 'modale');
const titreModale = await p.evaluate(() => { const d = document.querySelector('.modale'); return document.getElementById(d.getAttribute('aria-labelledby'))?.textContent; });
assert.equal(titreModale, 'Éditer l’opportunité', 'dialogue étiqueté par son titre');
const anneau = await p.evaluate(() => { const s = getComputedStyle(document.activeElement); return [s.outlineStyle, s.outlineWidth, s.outlineColor]; });
assert.deepEqual(anneau, ['solid', '2px', 'rgb(36, 90, 199)'], 'anneau de focus net sur le champ');
// Maj+Tab depuis le premier contrôle → dernier ; Tab depuis le dernier → premier.
await p.evaluate(() => Hub.ui.focalisables(document.querySelector('.modale'))[0].focus());
await p.keyboard.press('Shift+Tab');
assert.equal(await p.evaluate(() => { const l = Hub.ui.focalisables(document.querySelector('.modale')); return document.activeElement === l[l.length - 1]; }), true, 'Maj+Tab boucle vers la fin');
await p.keyboard.press('Tab');
assert.equal(await p.evaluate(() => document.activeElement === Hub.ui.focalisables(document.querySelector('.modale'))[0]), true, 'Tab boucle vers le début');
for (let i = 0; i < 40; i++) await p.keyboard.press('Tab');
assert.equal((await actif()).zone, 'modale', 'Tab ne sort jamais de la modale');
await p.keyboard.press('Escape'); await p.waitForTimeout(100);
assert.equal(await p.locator('.modale').count(), 0);
assert.equal((await actif()).action, 'editer-fiche', 'Échap : focus rendu à « Éditer »');
// Après un enregistrement, la vue est re-rendue : le focus revient sur le nouveau bouton « Éditer ».
await p.keyboard.press('Enter'); await p.waitForSelector('.modale');
await p.fill('.modale input[name="f_Titre"], .modale input[name="Titre"]', 'Apprentissage frugal pour capteurs (révisé)');
await p.click('.modale button[type=submit]'); await p.waitForTimeout(400);
assert.equal(await p.locator('.modale').count(), 0);
assert.ok((await p.evaluate(() => window.OPS.length)) > 0, 'écriture envoyée à la source fictive');
const apres = await actif();
assert.deepEqual([apres.zone, apres.action], ['contenu', 'editer-fiche'], 'enregistrement : focus sur « Éditer »');

// ---- Cibles ≥ 24 px et libellés explicites ----
await aller('ecosysteme/structure/4');
await p.click('#hub-contenu .fiche-actions [data-action="tache"]'); await p.waitForSelector('.modale .pastille button');
const pastille = await p.evaluate(() => { const b = document.querySelector('.modale .pastille button'); const r = b.getBoundingClientRect(); return [r.width >= 24 && r.height >= 24, b.getAttribute('aria-label')]; });
assert.deepEqual(pastille, [true, 'Retirer Société Gamma Systèmes']);
await p.keyboard.press('Escape');
await aller('interactions/1');
const cases = await p.evaluate(() => [...document.querySelectorAll('.case')].map((c) => { const r = c.getBoundingClientRect(); return Math.min(r.width, r.height); }));
assert.ok(cases.length && cases.every((t) => t >= 24), 'cases à cocher ≥ 24 px');
const bordure = await p.evaluate(() => getComputedStyle(document.querySelector('.case')).borderTopColor);
assert.equal(bordure, 'rgb(127, 140, 160)', 'bordure des cases ≥ 3:1');

assert.deepEqual(errs, []);
console.log('hub-navigation (navigateur) : OK');
await b.close();
