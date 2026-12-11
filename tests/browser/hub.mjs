// Tests navigateur de SequoIA Hub (hub/index.html) sur un faux Grist et des
// données fictives. Les fichiers sont servis sous une origine https fictive
// pour que la politique de sécurité (CSP) s'applique comme en production.
//   node tests/browser/hub.mjs            (HUB_CAPTURES=1 pour des captures)
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildMockScript } from './mock-grist.mjs';
import { tablesFictives, NOW } from '../hub/donnees-fictives.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(__dirname, '..', '..');
const ORIGINE = 'https://hub.test';
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png' };

let pass = 0, fail = 0;
const echecs = [];
function ok(cond, label) {
  if (cond) { pass++; console.log('  ✓ ' + label); }
  else { fail++; echecs.push(label); console.log('  ✗ ÉCHEC ' + label); }
}

async function ouvrir(browser, hash) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 920 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const page = await context.newPage();
  const erreurs = [];
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  page.on('pageerror', (err) => erreurs.push('pageerror: ' + err.message));
  const cfg = { widgetTableId: 'Taches', baseUrl: 'https://mock.grist.local/api/docs/mockdoc', tables: tablesFictives() };
  await page.route('https://docs.getgrist.com/grist-plugin-api.js', (r) => r.fulfill({ contentType: 'application/javascript', body: buildMockScript(cfg) }));
  await page.route('https://mock.grist.local/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ columns: [] }) }));
  await page.route(ORIGINE + '/**', (r) => {
    const chemin = decodeURIComponent(new URL(r.request().url()).pathname);
    const fichier = path.join(REPO, chemin);
    if (!fichier.startsWith(REPO) || !fs.existsSync(fichier)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ contentType: TYPES[path.extname(fichier)] || 'application/octet-stream', body: fs.readFileSync(fichier) });
  });
  await page.route('https://example.org/**', (r) => r.fulfill({ status: 204, body: '' }));
  // Horloge figée : les échéances fictives restent pertinentes.
  await page.addInitScript((now) => { window.Hub = { horloge: () => now }; }, NOW);
  await page.goto(`${ORIGINE}/hub/index.html${hash || ''}`);
  await page.waitForSelector('.kpis, .bandeau, .onglets, .fiche-tete, .wiki, .ecran-futur, .barre-outils', { timeout: 10000 });
  return { page, context, erreurs };
}
const appels = (page) => page.evaluate(() => window.__mockCalls.filter((c) => c.fn === 'applyUserActions').map((c) => c.actions));
const texte = (page, sel) => page.locator(sel).first().innerText();

const browser = await chromium.launch();
const captures = process.env.HUB_CAPTURES ? path.join(REPO, 'tests', 'browser', 'captures-hub') : null;
if (captures) fs.mkdirSync(captures, { recursive: true });
const capturer = async (page, nom) => { if (captures) await page.screenshot({ path: path.join(captures, nom + '.png'), fullPage: false }); };

try {
  console.log('Aperçu autonome');
  {
    const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-demo-'));
    const fichier = path.join(dossier, 'demo.html');
    const page = await browser.newPage();
    try {
      execFileSync(process.execPath, [path.join(REPO, 'tools/export-demo-hub.mjs'), fichier]);
      const reseau = [];
      const erreurs = [];
      page.on('request', (req) => { if (/^https?:/.test(req.url())) reseau.push(req.url()); });
      page.on('pageerror', (err) => erreurs.push(err.message));
      page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
      await page.goto(pathToFileURL(fichier).href);
      await page.waitForSelector('.accueil');
      ok(await page.getByText('Démonstration · Données fictives', { exact: false }).isVisible(), 'le mode de démonstration est explicite');
      await page.fill('[data-saisie-rapide] input[name=titre]', 'Tâche de démonstration');
      await page.press('[data-saisie-rapide] input[name=titre]', 'Enter');
      await page.waitForSelector('.tache:has-text("Tâche de démonstration")');
      await page.reload();
      await page.waitForSelector('.accueil');
      ok(await page.locator('.tache', { hasText: 'Tâche de démonstration' }).count() === 0, 'les écritures sont réinitialisées au rechargement');
      ok(reseau.length === 0 && erreurs.length === 0, 'aucune requête distante ni erreur navigateur');
    } finally {
      await page.close();
      fs.rmSync(dossier, { recursive: true, force: true });
    }
  }

  console.log('Mon espace');
  {
    const { page, context, erreurs } = await ouvrir(browser, '');
    await page.waitForSelector('.accueil');
    const kpis = await page.locator('.kpi').allInnerTexts();
    ok(kpis[0].startsWith('1') && /en retard/.test(kpis[0]), 'une tâche en retard');
    ok(/Relancer Gamma/.test(await texte(page, '.grille-2')), 'la tâche en retard apparaît dans « À faire »');
    const coince = await page.locator('section.bloc', { hasText: 'Ce qui coince' }).innerText();
    ok(/Thèse CIFRE vision embarquée/.test(coince) && /Bloqué/.test(coince), 'opportunité bloquée dans « Ce qui coince »');
    ok(/Laboratoire commun capteurs/.test(await page.locator('section.bloc', { hasText: 'Statuts à fixer' }).innerText()), 'statut à fixer signalé');
    ok(/Entreprise Delta/.test(await page.locator('section.bloc', { hasText: 'Relances' }).innerText()), 'relance du partenaire sans échange récent');
    ok(!(await page.content()).includes('NE DOIT PAS APPARAITRE'), 'la table historique homonyme n’est jamais lue');
    await capturer(page, '1-mon-espace');
    // Coche d'une tâche : statut et date de réalisation écrits dans Taches.
    await page.locator('.tache', { hasText: 'Préparer le comité' }).locator('.case').click();
    await page.waitForTimeout(200);
    const a = (await appels(page)).flat();
    ok(a.some((x) => x[0] === 'UpdateRecord' && x[1] === 'Taches' && x[2] === 2 && x[3].Statut === 'Réalisée' && typeof x[3].Date_realisation === 'number'), 'cocher écrit Statut et Date_realisation');
    // Saisie rapide.
    await page.fill('[data-saisie-rapide] input[name=titre]', 'Appeler Alpha');
    await page.press('[data-saisie-rapide] input[name=titre]', 'Enter');
    await page.waitForTimeout(200);
    ok((await appels(page)).flat().some((x) => x[0] === 'AddRecord' && x[1] === 'Taches' && x[3].Titre === 'Appeler Alpha' && x[3].Type === 'Action'), 'saisie rapide crée une tâche');
    await page.waitForSelector('.tache:has-text("Appeler Alpha")');
    ok(await page.locator('.tache', { hasText: 'Appeler Alpha' }).count() === 1, 'liste rechargée après création');
    ok(/Bonjour/.test(await texte(page, '.accueil h2')), 'salutation selon l’heure de Paris');
    ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
    await context.close();
  }

  console.log('Navigation');
  {
    const { page, context, erreurs } = await ouvrir(browser, '');
    for (const [id, attendu] of [['ecosysteme', 'Écosystème'], ['projets', 'Projets et opportunités'], ['interactions', 'Interactions'], ['taches', 'Tâches'], ['wiki', 'Wiki du cluster'], ['pilotage', 'Pilotage et indicateurs'], ['assistant', 'Assistant IA'], ['monespace', 'Mon espace']]) {
      await page.click(`.nav a[href="#/${id}"]`);
      await page.waitForTimeout(80);
      ok((await texte(page, '#hub-titre h1')) === attendu && (await page.locator('.nav-entree.actif').getAttribute('href')) === `#/${id}`, `espace « ${attendu} »`);
    }
    ok(/hors du MVP/.test(await page.evaluate(() => { location.hash = '#/assistant'; return new Promise((r) => setTimeout(() => r(document.querySelector('main').innerText), 50)); })), 'assistant IA : extension future, aucune connexion');
    // Recherche globale.
    await page.fill('#hub-recherche', 'gamma');
    await page.waitForSelector('#hub-resultats li');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.fiche-tete');
    ok((await texte(page, '.fiche-tete h2')).startsWith('Société Gamma'), 'recherche globale → fiche structure');
    ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
    await context.close();
  }

  console.log('Écosystème et fiches');
  {
    const { page, context, erreurs } = await ouvrir(browser, '#/ecosysteme');
    ok(await page.locator('table.tableau tbody tr').count() === 6, 'six structures listées');
    await page.fill('[data-etat-q]', 'alpha');
    await page.waitForTimeout(350);
    ok(await page.locator('table.tableau tbody tr').count() === 1, 'filtre par nom');
    ok((await page.locator('[data-etat-q]').evaluate((e) => document.activeElement === e)), 'le champ garde le focus pendant la frappe');
    await page.locator('table.tableau tbody tr').first().click();
    await page.waitForSelector('.fiche-tete');
    const fiche = await page.locator('main').innerText();
    ok(/Université Exemple/.test(await texte(page, '.ariane')), 'fil d’Ariane : structure parente');
    ok(/Composantes/.test(fiche) && /Équipe Bêta/.test(fiche), 'composantes (hiérarchie)');
    ok(/Dominique Fictif/.test(fiche), 'personnes rattachées');
    ok(/Laboratoire \*\*fictif\*\*/.test(fiche) === false && (await page.locator('.texte strong').first().innerText()) === 'fictif', 'description Markdown rendue');
    await capturer(page, '2-fiche-structure');
    await page.goto(`${ORIGINE}/hub/index.html#/ecosysteme/structure/4`);
    await page.waitForSelector('.fiche-tete');
    ok(await page.locator('.fiche-tete a[href^="javascript"]').count() === 0, 'site web javascript: jamais rendu en lien');
    const f4 = await page.locator('main').innerText();
    ok(/Point CIFRE avec Gamma/.test(f4) && /Thèse CIFRE vision embarquée/.test(f4) && /Camille Exemple/.test(f4), 'fiche structure : interactions, opportunités, personnes');
    await page.click('text=Camille Exemple');
    await page.waitForSelector('.fiche-tete h2:has-text("Camille Exemple")');
    const fp = await page.locator('main').innerText();
    ok(/Directrice R&D/.test(fp) && /camille@example\.org/.test(fp) && /Restreint/.test(fp), 'fiche personne : rattachement, coordonnée, confidentialité');
    ok(await page.locator('a[href^="https://orcid.org/"]').count() === 1, 'lien ORCID');
    await page.click('.nav a[href="#/ecosysteme"]');
    await page.click('.onglets a:has-text("Personnes")');
    await page.waitForTimeout(100);
    ok(await page.locator('table.tableau tbody tr').count() === 3, 'trois personnes listées');
    ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
    await context.close();
  }

  console.log('Interactions et Markdown assaini');
  {
    const { page, context, erreurs } = await ouvrir(browser, '#/interactions/1');
    await page.waitForSelector('.texte.cr');
    ok(await page.locator('.texte.cr h2').innerText() === 'Synthèse', 'compte rendu Markdown rendu');
    ok(await page.locator('.texte.cr script').count() === 0, 'balise script supprimée');
    ok((await page.locator('.texte.cr').innerText()).includes('<script>'), 'HTML brut affiché comme du texte, jamais interprété');
    ok(await page.locator('.texte.cr [onerror]').count() === 0, 'attribut onerror supprimé');
    ok(await page.evaluate(() => window.__xss === undefined), 'aucun code injecté exécuté');
    const lien = page.locator('.texte.cr a');
    ok((await lien.getAttribute('target')) === '_blank' && /noopener/.test(await lien.getAttribute('rel')), 'lien externe isolé (noopener)');
    const fiche = await page.locator('main').innerText();
    ok(/Société Gamma/.test(fiche) && /Laboratoire Alpha/.test(fiche) && /Camille Exemple/.test(fiche), 'participants côté partenaire et côté Cluster');
    await capturer(page, '3-interaction');
    await page.goto(`${ORIGINE}/hub/index.html#/interactions`);
    await page.waitForSelector('.journal');
    await page.click('[data-etat-periode="tout"]');
    ok(await page.locator('.journal li').count() === 3, 'journal : trois interactions sur toute la période');
    await page.fill('[data-etat-q]', 'convention');
    await page.waitForTimeout(350);
    ok(await page.locator('.journal li').count() === 1, 'recherche dans les comptes rendus et suites');
    // Création d'une interaction avec participants.
    await page.click('button[data-action="interaction"]');
    await page.waitForSelector('.modale');
    await page.fill('.modale input[name=Objet]', 'Visio de cadrage fictive');
    const choisir = async (nom, q) => {
      await page.fill(`.modale [data-selecteur="${nom}"] input`, q);
      await page.locator(`.modale [data-selecteur="${nom}"] .propositions li`).first().dispatchEvent('mousedown');
    };
    await choisir('partenaires', 'delta');
    await choisir('contacts', 'alex');
    await choisir('cluster', 'beta');
    await page.click('.modale button[type=submit]');
    await page.waitForSelector('.modale', { state: 'detached' });
    await page.waitForTimeout(200);
    const a = (await appels(page)).flat();
    const creation = a.find((x) => x[0] === 'AddRecord' && x[1] === 'Hub_Interactions');
    ok(creation && creation[3].Objet === 'Visio de cadrage fictive' && creation[3].Confidentialite === 'Restreint', 'interaction créée (confidentialité Restreint)');
    const parts = a.filter((x) => x[0] === 'AddRecord' && x[1] === 'Participants_interactions').map((x) => x[3]);
    ok(parts.some((p) => p.Structure === 5 && p.Role === 'Partenaire' && p.Cote === 'Partenaire'), 'participant partenaire');
    ok(parts.some((p) => p.Personne === 3 && p.Role === 'Contact partenaire'), 'contact partenaire');
    ok(parts.some((p) => p.Structure === 3 && p.Role === 'Équipe Cluster' && p.Cote === 'Cluster'), 'entité du Cluster jamais saisie comme partenaire');
    ok(parts.every((p) => !!p.Personne !== !!p.Structure), 'chaque participant : personne ou structure (I03)');
    ok(/#\/interactions\/\d+/.test(page.url()), 'ouverture de la fiche créée');
    ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
    await context.close();
  }

  console.log('Projets et opportunités');
  {
    const { page, context, erreurs } = await ouvrir(browser, '#/projets');
    await page.waitForSelector('.kanban');
    ok(/Statut à fixer/.test(await texte(page, '.kanban .colonne')), 'entonnoir : colonne des statuts à fixer');
    ok(/Bloqué/.test(await page.locator('.carte-opp', { hasText: 'Thèse CIFRE' }).innerText()), 'carte : états calculés');
    ok(await page.locator('.carte-opp', { hasText: 'Projet abandonné' }).count() === 0, 'opportunités closes masquées');
    await capturer(page, '4-entonnoir');
    await page.locator('.carte-opp', { hasText: 'Laboratoire commun' }).click();
    await page.waitForSelector('.fiche-tete');
    ok(/non converti/.test(await page.locator('main').innerText()), 'fiche : bandeau « statut à qualifier »');
    await page.click('.fiche-actions button[data-action="statut-opportunite"]');
    await page.selectOption('.modale select[name=Statut]', 'Qualification');
    await page.click('.modale button[type=submit]');
    await page.waitForSelector('.modale', { state: 'detached' });
    await page.waitForTimeout(200);
    const lot = (await appels(page)).pop();
    ok(lot.length === 2 && lot[0][0] === 'UpdateRecord' && lot[0][1] === 'Hub_Opportunites' && lot[0][3].Statut === 'Qualification', 'statut écrit');
    ok(lot[1][1] === 'Historique_statuts_opportunites' && lot[1][3].Ancien_statut === null && lot[1][3].Nouveau_statut === 'Qualification' && typeof lot[1][3].Date_transition === 'number', 'transition historisée, datée du changement, dans le même lot');
    await page.click('.onglets a:has-text("Projets")').catch(() => {});
    await page.goto(`${ORIGINE}/hub/index.html#/projets/portefeuille`);
    await page.waitForTimeout(100);
    ok(/jamais automatiquement/.test(await page.locator('main').innerText()), 'portefeuille vide : aucun projet créé automatiquement');
    ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
    await context.close();
  }

  console.log('Tâches, wiki, pilotage');
  {
    const { page, context, erreurs } = await ouvrir(browser, '#/taches');
    ok(/En retard/.test(await page.locator('main').innerText()) && await page.locator('.horizon-retard .tache').count() === 1, 'tâches : groupe « En retard »');
    await page.click('[data-etat-filtre="attente"]');
    ok(await page.locator('.tache').count() === 1, 'filtre « En attente »');
    await page.click('[data-etat-filtre="ouvertes"]');
    await page.locator('.tache-titre', { hasText: 'Lire le rapport Delta' }).click();
    await page.waitForSelector('.modale');
    await page.fill('.modale input[name=Titre]', 'Lire le rapport Delta (relu)');
    await page.click('.modale button[type=submit]');
    await page.waitForSelector('.modale', { state: 'detached' });
    ok((await appels(page)).flat().some((x) => x[0] === 'UpdateRecord' && x[1] === 'Taches' && x[2] === 3 && x[3].Titre === 'Lire le rapport Delta (relu)'), 'modification d’une tâche');
    await capturer(page, '5-taches');
    await page.goto(`${ORIGINE}/hub/index.html#/wiki/1`);
    await page.waitForSelector('.page-wiki');
    ok((await page.locator('.page-wiki .texte h1').innerText()) === 'Recherche partenariale' && /Version 2/.test(await page.locator('.page-wiki').innerText()), 'wiki : version courante publiée');
    await page.goto(`${ORIGINE}/hub/index.html#/pilotage`);
    await page.waitForSelector('.histogramme');
    ok(await page.locator('.colonne-h').count() === 12, 'pilotage : 12 mois');
    await capturer(page, '6-pilotage');
    ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed (hub : navigateur)`);
if (fail) { console.log('Échecs : ' + echecs.join(' ; ')); process.exit(1); }
