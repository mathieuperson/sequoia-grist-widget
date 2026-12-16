// Cycle 2 dans le Hub complet, sur données FICTIVES (hub-app.html) :
// tuiles de Mon espace → liste exacte → Retour ; bandeau « Préparer le RDV »
// lisible sans défilement ; Indicateurs : période, chiffres cliquables, copie.
// PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/google-chrome node tests/browser/hub-cycle2.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const PAGE = new URL('./hub-app.html', import.meta.url).href;
const opts = { headless: true, args: ['--allow-file-access-from-files', '--disable-background-networking'] };
if (process.env.PLAYWRIGHT_CHROMIUM_PATH) opts.executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;
const b = await chromium.launch(opts);
const errs = [];
const ouvrir = async (largeur, route) => {
  const p = await b.newPage({ viewport: { width: largeur, height: 720 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(PAGE + '#/' + route); await p.waitForSelector('#hub-contenu .kpi, #hub-contenu .fiche-tete');
  return p;
};
const aller = async (p, r) => { await p.evaluate((x) => { location.hash = '#/' + x; }, r); await p.waitForTimeout(250); };
const lignes = (p) => p.evaluate(() => document.querySelectorAll('#hub-contenu [data-liste] > li').length);

// ---- Mon espace : chaque tuile → sa liste, même nombre, et Retour ----
const p = await ouvrir(880, 'monespace');
const tuiles = await p.evaluate(() => [...document.querySelectorAll('#hub-contenu .kpi a')].map((a) => [a.getAttribute('href'), Number(a.querySelector('strong').textContent), a.querySelector('span').textContent]));
assert.equal(tuiles.length, 7);
for (const [href, n, label] of tuiles) {
  await p.click(`#hub-contenu .kpi a[href="${href}"]`); await p.waitForTimeout(250);
  assert.equal(await p.evaluate(() => location.hash), href, label);
  assert.equal(await lignes(p), n, label + ' : autant de lignes que la tuile');
  assert.equal(await p.textContent('#hub-parcours .parcours-retour span'), 'Retour · Mon espace', label + ' : retour visible');
  await p.click('#hub-parcours .parcours-retour'); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => location.hash), '#/monespace');
}
// Titre d'historique d'une liste : son titre, pas « Mon espace ».
await p.click('#hub-contenu .kpi a[href="#/monespace/liste/relances"]'); await p.waitForTimeout(250);
await p.click('#hub-contenu [data-liste] a[href^="#/ecosysteme/structure/"]'); await p.waitForTimeout(250);
assert.equal(await p.textContent('#hub-parcours .parcours-retour span'), 'Retour · Partenaires à relancer');

// ---- Bandeau « Préparer le RDV » : suites visibles sans défilement (≈ 660 et 640 px de contenu) ----
for (const largeur of [880, 660]) {
  const f = await ouvrir(largeur, 'ecosysteme/structure/4');
  const r = await f.evaluate(() => {
    const s = document.querySelector('.rdv-suites'); const box = s.getBoundingClientRect();
    return { bas: box.bottom, haut: innerHeight, defile: document.querySelector('#hub-contenu').scrollTop, texte: s.textContent };
  });
  assert.equal(r.defile, 0);
  assert.ok(r.bas <= r.haut, `${largeur} px : suites lisibles sans défilement (${Math.round(r.bas)} ≤ ${r.haut})`);
  assert.match(r.texte, /Envoyer la convention signée/);
  // Un clic sur une tâche du bandeau ouvre son édition.
  await f.click('.rdv [data-action="tache"][data-id="12"]'); await f.waitForSelector('.modale');
  assert.equal(await f.inputValue('.modale input[name="Titre"], .modale input[name="f_Titre"]'), 'Préparer la démonstration pour Gamma');
  await f.keyboard.press('Escape');
  await f.close();
}

// ---- Indicateurs : période, focus conservé, chiffres cliquables, copie ----
await aller(p, 'pilotage');
await p.click('[data-etat-periode="annee"]'); await p.waitForTimeout(250);
assert.equal(await p.getAttribute('[data-etat-periode="annee"]', 'aria-pressed'), 'true');
assert.equal(await p.evaluate(() => document.activeElement.dataset.etatPeriode), 'annee', 'le focus reste sur la période choisie');
assert.match(await p.textContent('.ind-groupe'), /Année 2026|Année \d{4}/);
// La cellule « Total (éléments distincts) » a le même fond que ses chiffres.
const fonds = await p.evaluate(() => [...document.querySelectorAll('.ind-piliers tfoot tr > *')].map((c) => getComputedStyle(c).backgroundColor));
assert.equal(new Set(fonds).size, 1, 'ligne Total homogène : ' + fonds.join(' / '));
assert.equal(await p.textContent('.ind-piliers tfoot th'), 'Total (éléments distincts)');
// Une case du tableau des piliers ouvre la liste exacte ; Retour ramène aux Indicateurs, même période.
const cas = await p.evaluate(() => { const a = document.querySelector('.ind-piliers tbody a'); return [a.getAttribute('href'), Number(a.textContent)]; });
await p.click(`.ind-piliers a[href="${cas[0]}"]`); await p.waitForTimeout(250);
assert.equal(await lignes(p), cas[1]);
assert.equal(await p.textContent('#hub-parcours .parcours-retour span'), 'Retour · Indicateurs');
await p.click('#hub-parcours .parcours-retour'); await p.waitForTimeout(300);
assert.equal(await p.getAttribute('[data-etat-periode="annee"]', 'aria-pressed'), 'true', 'la période est conservée au retour');
// Copie acceptée : le texte tabulé part dans le presse-papiers.
await p.evaluate(() => { window.COPIE = null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.COPIE = t; } } }); });
await p.click('[data-copier-indicateurs]'); await p.waitForTimeout(150);
const copie = await p.evaluate(() => window.COPIE);
assert.match(copie, /^Indicateurs SequoIA Hub\nPériode\tAnnée \d{4} \(du 01\/01\/\d{4} au /);
assert.match(copie, /\nInteractions\t\d+\tAnnée \d{4}\t/);
assert.ok(await p.evaluate(() => document.querySelector('.copie-repli').hidden), 'pas de repli quand la copie réussit');
// Copie refusée (iframe Grist) : le texte s'affiche, sélectionné, avec la consigne.
await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('refusé'); } } }); document.execCommand = () => false; });
await p.click('[data-copier-indicateurs]'); await p.waitForTimeout(150);
const repli = await p.evaluate(() => { const z = document.querySelector('.copie-repli textarea'); return { visible: !document.querySelector('.copie-repli').hidden, debut: z.value.slice(0, 23), selection: z.selectionEnd - z.selectionStart === z.value.length && z.value.length > 0, focus: document.activeElement === z, consigne: document.querySelector('.copie-repli p').textContent }; });
assert.deepEqual([repli.visible, repli.debut, repli.selection, repli.focus], [true, 'Indicateurs SequoIA Hub', true, true]);
assert.match(repli.consigne, /Ctrl\+C/);

assert.deepEqual(errs, []);
console.log('hub-cycle2 (navigateur) : OK');
await b.close();
