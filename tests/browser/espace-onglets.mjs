// Tests navigateur des onglets Carte et CIFRE de l'Espace SequoIA
// (espace.html), sur un faux `window.grist`.
//
//   npm run test:browser:espace
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMockScript } from './mock-grist.mjs';
import { espaceCarteCifreConfig, espaceConfig } from './fixtures.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(__dirname, '..', '..');

let pass = 0, fail = 0;
const failures = [];
function ok(cond, label) {
  if (cond) { pass++; console.log('  ✓ ' + label); }
  else { fail++; failures.push(label); console.log('  ✗ FAIL ' + label); }
}

const BLANK_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

async function ouvrir(browser, cfg, vue) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const erreurs = [];
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  page.on('pageerror', (err) => erreurs.push('pageerror: ' + err.message));
  await page.route('**/grist-plugin-api.js', (r) => r.fulfill({ contentType: 'application/javascript', body: buildMockScript(cfg) }));
  await page.route('**/tables/*/columns*', (r) => {
    const tableId = decodeURIComponent(new URL(r.request().url()).pathname.split('/tables/')[1].split('/')[0]);
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ columns: (cfg.columnsMeta || {})[tableId] || [] }) });
  });
  await page.route('**/cdn.jsdelivr.net/**', (r) => r.fulfill({ contentType: 'application/javascript', body: 'window.marked = { parse: (s) => s }; window.DOMPurify = { sanitize: (s) => s };' }));
  await page.route('**openstreetmap.org**', (r) => r.fulfill({ contentType: 'image/png', body: BLANK_PNG }));
  await page.goto('file://' + path.join(REPO, 'espace.html') + (vue ? '?vue=' + vue : ''));
  await page.waitForSelector('.es-inner');
  return { page, context, erreurs };
}

const texte = (page, sel) => page.locator(sel).first().innerText();

async function testCarte(browser) {
  console.log('\n=== espace.html : onglet Carte ===');
  const { page, context, erreurs } = await ouvrir(browser, espaceCarteCifreConfig(), 'carte');
  await page.waitForSelector('.leaflet-container');
  await page.waitForTimeout(300);
  ok(await page.locator('.es-tab.on').innerText() === 'Carte', 'l’onglet Carte est actif (?vue=carte)');
  const compte = await texte(page, '.es-toolbar .es-count');
  ok(compte.includes('14 sur la carte') && compte.includes('7 sans coordonnées'), '14 structures placées, 7 sans coordonnées (' + compte + ')');
  ok(await page.locator('script[src="vendor/leaflet.js"]').count() === 1, 'Leaflet est chargé à l’ouverture de l’onglet');
  const marqueurs = await page.locator('.ca-pin, .ca-cluster').count();
  ok(marqueurs > 0, 'des marqueurs ou des grappes sont dessinés (' + marqueurs + ')');
  ok((await page.locator('.ca-missing button').count()) === 7, 'la liste « sans coordonnées » nomme les 7 structures');
  const legende = await texte(page, '.ca-leg');
  ok(/Economique\s+\d+/.test(legende) && legende.includes('Équipe de recherche'), 'la légende compte les types placés');

  // Le texte « 48,3829 » (virgule décimale) est bien placé : Port de Brest.
  await page.fill('[data-q="carte"]', 'Port de Brest');
  await page.waitForTimeout(500);
  ok((await texte(page, '.es-toolbar .es-count')).startsWith('1 sur la carte'), 'une coordonnée saisie avec une virgule est placée');

  // Filtre Prospects : une seule structure.
  await page.fill('[data-q="carte"]', '');
  await page.waitForTimeout(400);
  await page.click('[data-set="carte.filtre"][data-val="prospects"]');
  await page.waitForTimeout(300);
  ok((await texte(page, '.es-toolbar .es-count')).startsWith('1 sur la carte'), 'le filtre Prospects ne garde que le prospect');
  await page.click('[data-set="carte.filtre"][data-val="tous"]');
  await page.waitForTimeout(300);

  // Recherche + clic sur le marqueur + « Ouvrir la fiche » mène à la fiche partenaire.
  await page.fill('[data-q="carte"]', 'Kerlink');
  await page.waitForTimeout(500);
  await page.locator('.ca-pin').first().click();
  await page.waitForSelector('.ca-pop');
  ok((await texte(page, '.ca-pop b')) === 'Kerlink', 'la bulle du marqueur nomme la structure');
  await page.click('.ca-pop [data-carte-fiche]');
  await page.waitForTimeout(300);
  ok(await page.locator('.es-tab.on').innerText() === 'Partenaires', '« Ouvrir la fiche » bascule sur l’onglet Partenaires');
  ok((await texte(page, '.pa-item.on')).includes('Kerlink'), 'la fiche ouverte est celle de Kerlink');

  // Un nom de la liste « sans coordonnées » ouvre aussi la fiche.
  await page.click('.es-tab[data-vue="carte"]');
  await page.waitForSelector('.leaflet-container');
  await page.fill('[data-q="carte"]', '');
  await page.waitForTimeout(400);
  const premier = (await page.locator('.ca-missing button').first().innerText()).split('\n')[0].trim();
  await page.locator('.ca-missing button').first().click();
  await page.waitForTimeout(300);
  ok((await texte(page, '.pa-item.on')).includes(premier.split(' ')[0]), 'un nom sans coordonnées ouvre sa fiche (' + premier + ')');

  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function testCarteSansColonnes(browser) {
  console.log('\n=== espace.html : onglet Carte sans colonnes de coordonnées ===');
  const { page, context, erreurs } = await ouvrir(browser, espaceConfig(), 'carte');
  await page.waitForTimeout(200);
  ok((await texte(page, '.es-card .es-empty')).includes('Colonnes de coordonnées introuvables'), 'un message dit quelles colonnes sont cherchées');
  ok(await page.locator('.leaflet-container').count() === 0, 'pas de carte vide');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function testCifre(browser) {
  console.log('\n=== espace.html : onglet CIFRE ===');
  const cfg = espaceCarteCifreConfig();
  const { page, context, erreurs } = await ouvrir(browser, cfg, 'cifre');
  await page.waitForSelector('.cf-pivot');
  const kpis = await page.locator('.es-kpi .val').allInnerTexts();
  ok(kpis[0] === '6', '6 thèses CIFRE (« CIFRE + ANR » et les autres financements écartés) — ' + kpis[0]);
  ok(kpis[1].replace(/\s/g, ' ') === '1 200 k€', 'montant total 6 × 200 k€ — ' + kpis[1]);
  ok(kpis[2] === '3' && kpis[3] === '3', '3 établissements, 3 entreprises (une thèse sans entreprise)');
  const diag = await texte(page, '.es-inner > .es-count');
  ok(diag.includes('9 thèses dans la table Theses') && diag.includes('Contrat doctoral (1)'), 'la ligne de diagnostic montre ce qui est écarté');
  ok((await page.locator('.cf-warn').allInnerTexts()).some(t => t.includes('1 thèse sans date de début')), 'avertissement : une thèse sans date');
  const entetes = await page.locator('.cf-pivot thead th.an[colspan]').allInnerTexts();
  ok(entetes.join(',') === '2022,2023,2024,2025,2026,2027', 'années 2022 → 2027 (thèse du 1er janvier 2025 à minuit Paris comptée en 2025) — ' + entetes.join(','));
  await page.click('#cf-laboratoire .ms-filter-btn');
  const labos = await page.locator('#cf-laboratoire .ms-option').allInnerTexts();
  ok(labos.map(l => l.trim()).includes('TARAN') && labos.map(l => l.trim()).includes('LinkMedia'), 'les laboratoires (références) sont affichés par leur nom');
  // Choix multiple : TARAN et LinkMedia ; la vue suit à la fermeture du panneau.
  await page.check('#cf-laboratoire .ms-option:has-text("TARAN") input');
  await page.check('#cf-laboratoire .ms-option:has-text("LinkMedia") input');
  await page.click('h1');
  await page.waitForTimeout(250);
  ok((await page.locator('.es-kpi .val').first().innerText()) === '3', 'filtre laboratoires TARAN + LinkMedia : 3 thèses');
  ok((await page.locator('#cf-laboratoire .ms-count').innerText()).includes('2'), 'le bouton du filtre annonce 2 valeurs retenues');
  ok((await page.locator('.es-kpi').nth(2).locator('.st-seg').count()) >= 2, 'la répartition des thèses par établissement est sous l’indicateur');
  await page.click('[data-cifre-reset]');
  await page.waitForTimeout(200);
  ok((await page.locator('.es-kpi .val').first().innerText()) === '6', '« Effacer les filtres » revient à 6');

  await page.click('[data-set="cifre.mode"][data-val="graphique"]');
  await page.waitForSelector('.cf-svg');
  ok((await page.locator('.cf-bar').count()) > 0, 'le graphique dessine des barres');
  await page.selectOption('select[data-set="cifre.groupe"]', 'entreprise');
  await page.waitForTimeout(200);
  const leg = await page.locator('.cf-legend span').allInnerTexts();
  ok(leg.includes('Orange Innovation') && leg.includes('Thales SIX GTS France'), 'regroupement par entreprise avec légende');

  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-cifre-export]')]);
  ok(dl.suggestedFilename() === 'financement-cifre.csv', 'l’export CSV se télécharge');

  await page.click('[data-toggle="cifre.reglages"]');
  await page.fill('.cf-reglages input[name="duree"]', '4');
  await page.click('.cf-reglages button[type="submit"]');
  await page.waitForTimeout(200);
  const calls = await page.evaluate(() => window.__mockCalls || null);
  await page.click('[data-set="cifre.mode"][data-val="tableau"]');
  await page.waitForTimeout(200);
  const entetes4 = await page.locator('.cf-pivot thead th.an[colspan]').allInnerTexts();
  ok(entetes4[entetes4.length - 1] === '2028', 'une durée de 4 ans étend la répartition jusqu’en 2028');
  ok(!calls || JSON.stringify(calls).includes('cifreConfig'), 'les paramètres sont enregistrés dans les options du widget');

  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function testCifreSansTable(browser) {
  console.log('\n=== espace.html : onglet CIFRE sans table des thèses ===');
  const { page, context, erreurs } = await ouvrir(browser, espaceConfig(), 'cifre');
  await page.waitForTimeout(200);
  ok((await texte(page, '.es-card .es-empty')).includes('Aucune table de thèses'), 'un message dit qu’aucune table n’a été trouvée');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function testAutresOngletsIntacts(browser) {
  console.log('\n=== espace.html : les autres onglets s’affichent toujours ===');
  const { page, context, erreurs } = await ouvrir(browser, espaceCarteCifreConfig(), null);
  for (const vue of ['dashboard', 'projets', 'partenaires', 'carte', 'contacts', 'actions', 'cifre', 'finance']) {
    await page.click('.es-tab[data-vue="' + vue + '"]');
    await page.waitForTimeout(150);
    ok(await page.locator('.es-tab.on').getAttribute('data-vue') === vue && await page.locator('.es-inner').count() === 1, 'onglet ' + vue);
  }
  ok(await page.locator('.leaflet-container').count() === 0, 'la carte est démontée en quittant l’onglet');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

const launchOpts = { headless: true };
if (process.env.PLAYWRIGHT_CHROMIUM_PATH) launchOpts.executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;
const browser = await chromium.launch(launchOpts);
try {
  await testCarte(browser);
  await testCarteSansColonnes(browser);
  await testCifre(browser);
  await testCifreSansTable(browser);
  await testAutresOngletsIntacts(browser);
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed (espace : carte et CIFRE)`);
if (fail) console.log('Failures:\n - ' + failures.join('\n - '));
process.exit(fail ? 1 : 0);
