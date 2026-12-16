// Cycle 3 dans le Hub complet, sur données FICTIVES (hub-app.html) :
// « Qui travaille dessus » sur un axe ; entonnoir Kanban / Liste ; fiche
// interaction et listes actionnables ; tuiles par famille ; bandeau RDV sous
// 700 px ; cartes de mission ; Retour depuis le menu, libellés non tronqués.
// PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/google-chrome node tests/browser/hub-cycle3.mjs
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
  await p.goto(PAGE + '#/' + route); await p.waitForSelector('#hub-contenu > :not(.chargement)');
  await p.waitForTimeout(200);
  return p;
};
const aller = async (p, r) => { await p.evaluate((x) => { location.hash = '#/' + x; }, r); await p.waitForTimeout(250); };
const hash = (p) => p.evaluate(() => location.hash);

// ---- 1. Qui travaille dessus (axe P2.1) ----
let p = await ouvrir(880, 'sciences/5');
await p.click('.th-onglets [data-etat-filtre="qui"]'); await p.waitForTimeout(200);
const lignesQui = () => p.evaluate(() => document.querySelectorAll('#hub-contenu [data-liste="qui"] > li').length);
assert.equal(await lignesQui(), 6, 'quatre personnes et deux structures');
await p.click('.qui [data-etat-genre="personnes"]'); await p.waitForTimeout(200);
assert.equal(await lignesQui(), 4);
assert.equal(await p.evaluate(() => document.activeElement.getAttribute('data-etat-genre')), 'personnes', 'le focus reste sur le filtre choisi');
await p.click('.qui [data-etat-source="structure"]'); await p.waitForTimeout(200);
assert.equal(await lignesQui(), 4, 'les quatre personnes le sont par rattachement');
// La raison est cliquable : « via l'équipe BETA » ouvre l'équipe.
await p.click('#hub-contenu .qui-raison a[href="#/ecosysteme/structure/3"] >> nth=0'); await p.waitForTimeout(250);
assert.equal(await hash(p), '#/ecosysteme/structure/3');
// Retour : l'onglet et les filtres sont retrouvés.
await p.click('#hub-parcours .parcours-retour'); await p.waitForTimeout(300);
assert.equal(await lignesQui(), 4, 'filtres conservés au retour');
// Le sommaire affiche les compteurs de chaque axe.
await aller(p, 'sciences');
assert.match(await p.textContent('#hub-contenu a[href="#/sciences/5"]'), /1 dossier · 4 personnes · 2 structures/);
await p.close();

// ---- 2. Entonnoir : liste par défaut sous 760 px de contenu, kanban au-delà, choix mémorisé ----
p = await ouvrir(660, 'projets');
assert.equal(await p.locator('#hub-contenu table.opp-liste').count(), 1, '660 px : la liste par défaut');
assert.equal(await p.getAttribute('[data-etat-vue="liste"]', 'aria-pressed'), 'true');
// Toutes les étapes non closes se lisent sans défilement horizontal de la page.
assert.ok(await p.evaluate(() => document.querySelector('#hub-contenu').scrollWidth <= document.querySelector('#hub-contenu').clientWidth + 1), 'pas de débordement horizontal');
await p.click('.opp-liste [data-etat-tri="echeance"]'); await p.waitForTimeout(200);
assert.equal(await p.getAttribute('.opp-liste tbody tr:first-child', 'data-route'), 'projets/opportunite/4', 'échéance la plus proche d’abord');
await p.click('.opp-liste tbody tr:first-child a'); await p.waitForTimeout(250);
await p.click('#hub-parcours .parcours-retour'); await p.waitForTimeout(300);
assert.equal(await p.getAttribute('.opp-liste [data-etat-tri="echeance"]', 'aria-pressed'), 'true', 'tri conservé');
await p.click('[data-etat-vue="colonnes"]'); await p.waitForTimeout(200);
assert.equal(await p.locator('#hub-contenu .kanban').count(), 1, 'le kanban reste disponible');
await aller(p, 'monespace'); await aller(p, 'projets');
assert.equal(await p.locator('#hub-contenu .kanban').count(), 1, 'choix mémorisé pendant la session');
await p.close();
// 880 px avec le menu latéral (configuration du Hub dans Grist) : ~650 px de contenu, donc la liste.
p = await ouvrir(880, 'projets');
assert.ok(await p.evaluate(() => document.getElementById('hub-contenu').clientWidth) < 760);
assert.equal(await p.locator('#hub-contenu table.opp-liste').count(), 1, '880 px avec menu : la liste par défaut');
await p.close();
p = await ouvrir(1280, 'projets');
assert.equal(await p.locator('#hub-contenu .kanban').count(), 1, '1 280 px : le kanban par défaut');
await p.close();

// ---- 3. Fiche interaction et listes actionnables ----
p = await ouvrir(660, 'interactions/1');
const tete = await p.evaluate(() => { const l = document.querySelector('.fiche-liens'); return { bas: l.getBoundingClientRect().bottom, texte: l.textContent }; });
assert.ok(tete.bas < 720, 'participants et dossier visibles dans le premier écran');
assert.match(tete.texte, /Jules Fictif.*Camille Exemple.*Thèse CIFRE/s);
await aller(p, 'monespace/liste/surveiller');
await p.click('#hub-contenu [data-liste] li:has(a[href="#/projets/opportunite/3"]) .ligne-actions [data-action="tache"]'); await p.waitForSelector('.modale');
assert.equal(await p.inputValue('.modale select[name="Opportunite"]'), '3', 'tâche préremplie avec le dossier');
const ops = await p.evaluate(() => window.OPS.length);
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
assert.equal(await p.evaluate(() => window.OPS.length), ops, 'rien n’est écrit sans validation');
await aller(p, 'monespace/liste/relances');
await p.click('#hub-contenu [data-liste] li .ligne-actions [data-action="interaction"]'); await p.waitForSelector('.modale');
assert.match(await p.textContent('.modale'), /Epsilon Numérique/, 'interaction préremplie avec le partenaire');
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
await p.close();

// ---- 4. Mon espace : trois familles sur une rangée, aucune coupée (640 et 880) ----
for (const largeur of [880, 660]) {
  p = await ouvrir(largeur, 'monespace');
  const familles = await p.evaluate(() => [...document.querySelectorAll('.me-famille')].map((f) => ({
    titre: f.querySelector('h3').textContent, haut: Math.round(f.getBoundingClientRect().top),
    gauches: [...new Set([...f.querySelectorAll('.kpi')].map((k) => Math.round(k.getBoundingClientRect().left)))].length })));
  assert.deepEqual(familles.map((f) => f.titre), ['Tâches', 'Dossiers', 'Partenaires']);
  assert.equal(new Set(familles.map((f) => f.haut)).size, 1, largeur + ' : les trois familles sur la même rangée');
  assert.ok(familles.every((f) => f.gauches === 1), largeur + ' : les tuiles d’une famille restent ensemble');
  // Bandeau RDV : « À venir » aussi large que « Dernier échange » sous 700 px de contenu.
  await aller(p, 'ecosysteme/structure/4');
  const l = await p.evaluate(() => ['.rdv-dernier', '.rdv-avenir', '.rdv-grille'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().width)));
  assert.ok(l[0] === l[2] && l[1] === l[2], largeur + ' : Dernier échange et À venir en pleine largeur');
  await p.close();
}

// ---- 5. Retour : parent logique depuis le menu ; libellés courts jamais tronqués ----
p = await ouvrir(660, 'ecosysteme/personne/2');
await p.click('.nav-mobile'); await p.waitForTimeout(150);
await p.click('#hub-nav a.nav-entree[href="#/activites"]'); await p.waitForTimeout(300);
const parcours = () => p.evaluate(() => [...document.querySelectorAll('#hub-parcours :is(a,button)')].map((x) => [x.className, x.textContent.trim()]));
assert.deepEqual(await parcours(), [], 'Pilotage par le menu : entrée de premier niveau, ni Retour ni parent');
await p.click('#hub-contenu a[href="#/pilotage"]'); await p.waitForTimeout(300);
assert.deepEqual(await parcours(), [['parcours-retour', 'Retour · Vue d’ensemble']]);
await aller(p, 'ecosysteme/personne/2'); await aller(p, 'interactions');
await p.click('.nav-mobile'); await p.waitForTimeout(150);
await p.click('#hub-nav a[href="#/pilotage"]'); await p.waitForTimeout(300);
assert.deepEqual(await parcours(), [['parcours-parent', 'Pilotage']], 'Indicateurs par le menu : « ↑ Pilotage », pas « Retour · Interactions »');
// Titre long : « Retour · Opportunités : Projets et opportunités » ; titre court : le libellé seul.
await aller(p, 'projets'); await aller(p, 'monespace');
assert.equal(await p.getAttribute('.parcours-retour', 'aria-label'), 'Retour · Opportunités : Projets et opportunités');
await aller(p, 'ecosysteme/personne/2'); await aller(p, 'monespace');
assert.equal(await p.getAttribute('.parcours-retour', 'aria-label'), 'Retour · Jules Fictif');
for (const [depart, attendu] of [['projets', 'Retour · Opportunités'], ['sciences', 'Retour · Piliers scientifiques'], ['projets/opportunite/4', 'Retour · Opportunité']]) {
  await aller(p, depart); await aller(p, 'monespace');
  const r = await p.evaluate(() => { const s = document.querySelector('.parcours-retour span'); return { texte: s.textContent, tronque: s.scrollWidth > s.clientWidth, label: s.parentElement.getAttribute('aria-label') }; });
  assert.equal(r.texte, attendu);
  assert.ok(!r.tronque, attendu + ' : non tronqué à 660 px');
  assert.ok(r.label.startsWith(r.texte.trim()), attendu + ' : le nom accessible commence par le libellé visible (WCAG 2.5.3)');
}

// ---- Cartes de mission : la description ne répète plus les sous-missions ----
await aller(p, 'innovation');
assert.ok(!(await p.textContent('#hub-contenu')).includes('Stages · CIFRE · Projets collaboratifs'));

assert.deepEqual(errs, []);
console.log('hub-cycle3 (navigateur) : OK');
await b.close();
