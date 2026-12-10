// Tests navigateur de ce que l'Espace reprend du Pilotage (pilotage.html) et
// des derniers manques (filtres Partenaires, Carte, CIFRE), sur un faux
// `window.grist`.
//
//   npm run test:browser:espace
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMockScript } from './mock-grist.mjs';
import { espaceCarteCifreConfig, espaceConfig, espaceMissionsConfig, espaceSousMissionsConfig } from './fixtures.mjs';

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
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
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
const appels = (page) => page.evaluate(() => window.__mockCalls.filter(c => c.fn === 'applyUserActions').flatMap(c => c.actions));
const options = (page) => page.evaluate(() => window.__mockCalls.filter(c => c.fn === 'setOption'));
const dernier = async (page, verbe, table) => (await appels(page)).filter(a => a[0] === verbe && a[1] === table).pop();

async function testTableauDeBord(browser) {
  console.log('\n=== Tableau de bord : indicateurs et blocs du Pilotage ===');
  const { page, context, erreurs } = await ouvrir(browser, espaceConfig(), null);
  ok(await page.locator('.pil-kpi-es').count() === 7, 'les sept indicateurs du Pilotage');
  const libelles = await page.locator('.pil-kpi-es .lbl').allInnerTexts();
  ok(libelles.map(l => l.toLowerCase()).join('|').includes('cifre identifiées'), 'dont « CIFRE identifiées »');
  ok(await page.locator('.pil-kpi-es .mt').count() >= 6, 'chaque indicateur a sa jauge et son total');
  const titres = await page.locator('.es-card-head h3').allInnerTexts();
  ok(['Partenaires à relancer', 'À faire cette semaine', 'Dispositifs structurants'].every(t => titres.includes(t)), 'relances, semaine et dispositifs structurants');
  ok(await page.locator('.pil-row[data-open^="structure:"]').count() > 0, 'les partenaires à relancer ouvrent leur fiche');
  await page.locator('.pil-row[data-todo^="act:"]').first().click();
  await page.waitForTimeout(200);
  ok(await page.locator('#sheet.open [data-edit^="actions:"]').count() === 1, 'une action de la semaine ouvre sa fiche, avec « ✎ Modifier »');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function testListeActions(browser) {
  console.log('\n=== Actions : la liste du Pilotage ===');
  const cfg = espaceConfig();
  // Une action récurrente : la cocher crée la suivante.
  const ac = cfg.tables.Actions_MP;
  ac.colIds.push('Recurrence');
  ac.data.Recurrence = ac.data.id.map((_, i) => (i === 2 ? 'chaque lundi' : ''));
  const { page, context, erreurs } = await ouvrir(browser, cfg, 'actions');
  ok(await page.locator('[data-set="actions.mode"][data-val="liste"].on').count() === 1, 'la liste est la vue par défaut');
  ok((await page.locator('.td-nav-item.on').innerText()).includes('Aujourd’hui'), 'la to-do s’ouvre sur « Aujourd’hui »');
  ok(await page.locator('.td-nav-item[data-td-vue="reception"]').count() === 1 && await page.locator('.td-nav-item[data-td-vue="attente"]').count() === 1, 'le menu latéral propose les vues');
  const groupes = await page.locator('.pil-group-title').allInnerTexts();
  ok(groupes[0] === 'En retard', 'le retard d’abord (' + groupes.join(', ') + ')');
  ok((await page.locator('.td-head .es-count').innerText()).includes('à traiter aujourd’hui'), 'la charge du jour est annoncée');

  // Saisie rapide.
  await page.fill('#es-quick', 'Relancer @kerlink sur #visionmer demain');
  await page.waitForTimeout(100);
  const apercu = await page.locator('#es-quick-hint').innerText();
  ok(apercu.includes('partenaire Kerlink') && apercu.includes('opportunité VisionMer') && apercu.includes('échéance'), 'l’aperçu dit ce qui a été compris (' + apercu + ')');
  await page.press('#es-quick', 'Enter');
  await page.waitForTimeout(300);
  const ajout = await dernier(page, 'AddRecord', 'Actions_MP');
  ok(ajout && ajout[3].Intitule === 'Relancer' && JSON.stringify(ajout[3].Partenaires) === '["L",6]' && ajout[3].Opportunite && ajout[3].Echeance,
    'Entrée crée l’action avec partenaire, opportunité et échéance (' + JSON.stringify(ajout && ajout[3]) + ')');
  await page.fill('#es-quick', 'Préparer le bilan');
  await page.press('#es-quick', 'Enter');
  await page.waitForTimeout(300);
  const ajoutJour = await dernier(page, 'AddRecord', 'Actions_MP');
  ok(ajoutJour && ajoutJour[3].Intitule === 'Préparer le bilan' && ajoutJour[3].Echeance > 0, 'ajoutée depuis « Aujourd’hui », l’action est datée du jour');

  // La vue « Toutes » : tout ce qui reste ouvert, groupé par urgence.
  await page.click('[data-td-vue="toutes"]');
  await page.waitForTimeout(150);
  ok(await page.locator('.pil-action .pil-tag:has-text("issue d’un échange")').count() > 0, 'les actions déduites des échanges sont présentes');
  ok(await page.locator('.pil-action .pil-tag:has-text("chaque lundi")').count() === 1, 'la récurrence est affichée');

  // Report en un clic.
  const premiere = page.locator('.pil-action:not(.done)').first();
  const cle = await premiere.getAttribute('data-todo');
  await premiere.hover();
  await premiere.locator('[data-todo-reporter]').first().click();
  await page.waitForTimeout(300);
  const rep = cle.startsWith('act:') ? await dernier(page, 'UpdateRecord', 'Actions_MP') : await dernier(page, 'UpdateRecord', 'Interactions');
  ok(rep && Number(rep[2]) === Number(cle.split(':')[1]) && Object.values(rep[3])[0] > 0, '« Demain » reporte l’échéance de la ligne');

  // Cocher une action récurrente : Fait, Fait le, et l'occurrence suivante.
  const recurrente = page.locator('.pil-action:has(.pil-tag:has-text("chaque lundi"))');
  await recurrente.locator('[data-todo-fait]').check();
  await page.waitForTimeout(300);
  const fait = await dernier(page, 'UpdateRecord', 'Actions_MP');
  const suite = await dernier(page, 'AddRecord', 'Actions_MP');
  ok(fait && fait[3].Fait === true, 'cocher écrit « Fait » (le jeu de données n’a pas de colonne « Fait le »)');
  ok(suite && suite[3].Recurrence === 'chaque lundi' && suite[3].Intitule === 'Préparer le comité de pilotage', 'l’occurrence suivante est créée');

  // Cocher une action déduite d'un échange : son échéance est vidée, l'état gardé dans les options.
  const deduite = page.locator('.pil-action:not(.done):has(.pil-tag:has-text("issue d’un échange"))').first();
  const cleD = await deduite.getAttribute('data-todo');
  await deduite.locator('[data-todo-fait]').check();
  await page.waitForTimeout(300);
  const vide = await dernier(page, 'UpdateRecord', 'Interactions');
  ok(vide && Number(vide[2]) === Number(cleD.split(':')[1]) && vide[3].ProchaineEcheance === null, 'une action déduite cochée vide l’échéance de son échange');
  ok((await options(page)).some(o => o.key === 'pilotage' && JSON.parse(o.value).done[cleD]), 'son état est gardé dans les options du widget');
  ok(await page.locator('.pil-done-jour:has-text("Aujourd’hui")').count() === 1, 'elle passe dans « Terminées — aujourd’hui »');

  // Suggestion acceptée.
  const nbSugg = await page.locator('[data-suggest]').count();
  ok(nbSugg > 0, 'des actions suggérées sont proposées (' + nbSugg + ')');
  await page.locator('[data-suggest]').first().click();
  await page.waitForTimeout(300);
  ok((await options(page)).some(o => o.key === 'pilotage' && JSON.parse(o.value).dismissed.length === 1), 'une suggestion acceptée devient une action et n’est plus proposée');
  ok(await page.locator('[data-suggest]').count() === nbSugg - 1, 'la liste des suggestions se réduit');

  // Clavier : j sélectionne, x coche.
  await page.click('h1');
  await page.keyboard.press('j');
  const curseur = await page.locator('.pil-action.cursor').getAttribute('data-todo');
  ok(!!curseur, 'j place le curseur sur une ligne');
  await page.keyboard.press('x');
  await page.waitForTimeout(300);
  const viaClavier = curseur.startsWith('act:') ? await dernier(page, 'UpdateRecord', 'Actions_MP') : await dernier(page, 'UpdateRecord', 'Interactions');
  ok(viaClavier && Number(viaClavier[2]) === Number(curseur.split(':')[1]), 'x coche la ligne au curseur');

  // Filtre « moins de 15 min ».
  const avant = await page.locator('.pil-action:not(.done)').count();
  await page.click('[data-toggle="actions.courtes"]');
  await page.waitForTimeout(150);
  ok(await page.locator('.pil-action:not(.done)').count() < avant, 'le filtre « moins de 15 min » restreint la liste');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function testTodoPro(browser) {
  console.log('\n=== To-do : vues, détail, sélection multiple, suites d’échanges ===');
  const cfg = espaceMissionsConfig();
  const ac = cfg.tables.Actions_MP;
  ac.colIds.push('Priorite', 'Sous_taches');
  ac.data.Priorite = ac.data.id.map(() => null);
  ac.data.Sous_taches = ac.data.id.map(() => '');
  // Une suite à plusieurs gestes : elle se découpe en plusieurs actions.
  const it = cfg.tables.Interactions;
  it.data.Suites[1] = "Envoyer 3 profils d'équipes cyber ; Planifier un point avec la DSI";
  const { page, context, erreurs } = await ouvrir(browser, cfg, 'actions');

  // Boîte de réception : découper une suite d'échange.
  await page.click('[data-td-vue="reception"]');
  await page.waitForTimeout(150);
  await page.locator('.td-row:has-text("Envoyer 3 profils")').first().click();
  await page.waitForTimeout(150);
  ok(await page.locator('.td-detail [data-td-dec-txt]').count() === 2, 'la suite est découpée en deux lignes');
  await page.click('[data-td-dec-creer]');
  await page.waitForTimeout(400);
  const lot = (await appels(page)).filter(a => a[0] === 'AddRecord' && a[1] === 'Actions_MP');
  const deux = lot.slice(-2);
  ok(deux.length === 2 && deux[0][3].Intitule.startsWith('Envoyer 3 profils') && deux[1][3].Intitule.startsWith('Planifier') && deux.every(a => a[3].Interaction === 302),
    'deux actions sont créées, rattachées à l’échange (' + JSON.stringify(deux.map(a => a[3])) + ')');
  const vide = await dernier(page, 'UpdateRecord', 'Interactions');
  ok(vide && vide[2] === 302 && vide[3].Suites === '' && vide[3].ProchaineEcheance === null, 'la suite d’origine est vidée');

  // Panneau de détail : priorité et sous-tâches s'enregistrent sur place.
  await page.click('[data-td-vue="toutes"]');
  await page.waitForTimeout(150);
  const ligne = page.locator('.td-row[data-todo^="act:"]').first();
  const cle = await ligne.getAttribute('data-todo');
  await ligne.locator('.pil-action-title').click();
  await page.waitForTimeout(150);
  ok(await page.locator('.td-detail').count() === 1, 'un clic ouvre le détail à droite');
  await page.selectOption('.td-detail [data-td-champ="Priorite"]', 'Haute');
  await page.waitForTimeout(300);
  const prio = await dernier(page, 'UpdateRecord', 'Actions_MP');
  ok(prio && prio[2] === Number(cle.split(':')[1]) && prio[3].Priorite === 'Haute', 'la priorité s’enregistre');
  await page.fill('.td-detail [data-td-sous-ajout]', 'Lire le dossier');
  await page.press('.td-detail [data-td-sous-ajout]', 'Enter');
  await page.waitForTimeout(300);
  const sous = await dernier(page, 'UpdateRecord', 'Actions_MP');
  ok(sous && sous[3].Sous_taches === '[ ] Lire le dossier', 'une sous-tâche s’ajoute (' + JSON.stringify(sous && sous[3]) + ')');
  ok(await page.locator('.td-row[data-todo="' + cle + '"] .pil-tag:has-text("0/1")').count() === 1, 'la ligne affiche l’avancement des sous-tâches');
  await page.click('h1');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  ok(await page.locator('.td-detail').count() === 0, 'Échap ferme le détail');

  // Sélection multiple : une mission posée en une fois.
  const coches = page.locator('.td-row[data-todo^="act:"] .td-sel');
  await coches.nth(0).check();
  await coches.nth(1).check();
  await page.waitForTimeout(100);
  ok((await page.locator('.td-bulk').innerText()).includes('2 sélectionnées'), 'la barre d’actions groupées apparaît');
  await page.selectOption('[data-td-bulk-mission]', 'Formation');
  await page.waitForTimeout(300);
  const masse = await dernier(page, 'BulkUpdateRecord', 'Actions_MP');
  ok(masse && masse[2].length === 2 && masse[3].Mission.every(v => v === 'Formation'), 'la mission est posée sur les deux actions en une écriture');
  ok(await page.locator('.td-bulk').count() === 0, 'la sélection est vidée après le geste');

  // Saisie rapide : « +mission » et la vue mission comme contexte.
  await page.fill('#es-quick', 'Préparer la journée doctorants +formation');
  await page.waitForTimeout(100);
  ok((await page.locator('#es-quick-hint').innerText()).includes('mission Formation'), 'l’aperçu annonce la mission');
  await page.press('#es-quick', 'Enter');
  await page.waitForTimeout(300);
  const ajout = await dernier(page, 'AddRecord', 'Actions_MP');
  ok(ajout && ajout[3].Mission === 'Formation' && ajout[3].Intitule === 'Préparer la journée doctorants', '« +formation » pose la mission (' + JSON.stringify(ajout && ajout[3]) + ')');
  await page.click('[data-td-vue="mission:Recherche partenariale"]');
  await page.waitForTimeout(150);
  await page.fill('#es-quick', 'Relire la convention');
  await page.press('#es-quick', 'Enter');
  await page.waitForTimeout(300);
  const ajoutVue = await dernier(page, 'AddRecord', 'Actions_MP');
  ok(ajoutVue && ajoutVue[3].Mission === 'Recherche partenariale', 'ajoutée depuis la vue d’une mission, l’action en hérite');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function test5S(browser) {
  console.log('\n=== To-do : vue d’ensemble 5S, frise, revue ===');
  const { page, context, erreurs } = await ouvrir(browser, espaceMissionsConfig(), 'actions');
  ok(await page.locator('.td-frise .td-seg').count() >= 1, 'la frise des horizons est affichée');
  ok(await page.locator('.td-row .td-type').count() > 0, 'chaque ligne porte l’icône de son type de geste');
  await page.click('[data-td-vue="toutes"]');
  const avant = await page.locator('.td-row:not(.done)').count();
  await page.click('.td-seg[data-td-horizon="retard"]');
  await page.waitForTimeout(100);
  const apres = await page.locator('.td-row:not(.done)').count();
  ok(apres > 0 && apres < avant && await page.locator('.td-row:not(.done):not(.hz-retard)').count() === 0, 'un segment de la frise filtre la liste (' + apres + '/' + avant + ')');
  await page.click('[data-td-filtres-raz]');
  await page.click('[data-td-vue="apercu"]');
  await page.waitForTimeout(150);
  ok(await page.locator('.td-5s-carte').count() === 5, 'cinq cartes, une par S');
  ok(await page.locator('.td-heat tbody tr').count() >= 4, 'la carte missions × horizons a une ligne par mission');
  ok(await page.locator('.td-charge-j').count() === 7, 'la charge des 7 jours est dessinée');
  await page.locator('.td-heat [data-td-carte]').first().click();
  await page.waitForTimeout(150);
  ok((await page.locator('.td-nav-item.on').innerText()).length > 0 && await page.locator('.td-seg.on').count() === 1, 'une case de la carte ouvre la mission filtrée sur l’horizon');
  await page.click('[data-td-vue="apercu"]');
  await page.click('.td-5s-tete [data-td-vue="revue:trier"]');
  await page.waitForTimeout(150);
  ok(await page.locator('.td-etape.on:has-text("Trier")').count() === 1, 'la revue commence par Trier');
  await page.click('.td-etape[data-td-vue="revue:standardiser"]');
  await page.click('[data-td-revue-clore]');
  await page.waitForTimeout(300);
  const opt = (await options(page)).filter(o => o.key === 'pilotage').pop();
  const v = opt && JSON.parse(opt.value);
  ok(v && v.revue && v.hist5S && v.hist5S.length === 1, 'clore la revue enregistre la date et le score');
  ok(await page.locator('.td-5s-carte:has-text("Maintenir") .td-5s-n:has-text("à jour")').count() === 1, 'Maintenir passe « à jour »');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function testMetier(browser) {
  console.log('\n=== Métier : graphe, soleil, ontologie ===');
  const { page, context, erreurs } = await ouvrir(browser, espaceMissionsConfig(), 'metier');
  ok(await page.locator('svg.cm-svg.ensemble').count() === 1, 'la carte des missions est la vue par défaut');
  await page.click('[data-set="metier.mode"][data-val="graphe"]');
  await page.waitForTimeout(150);
  const missions = await page.locator('.kg-n[data-kg^="m:"]').count();
  ok(missions >= 4, 'les missions forment le premier cercle (' + missions + ')');
  ok(await page.locator('.kg-n[data-kg^="p:"]').count() > 0 && await page.locator('.kg-n[data-kg^="a:"]').count() > 0, 'projets et actions sont dans le graphe');
  await page.click('.kg-n[data-kg="m:Recherche partenariale"]');
  await page.waitForTimeout(150);
  ok(await page.locator('.kg-n.focus[data-kg="m:Recherche partenariale"]').count() === 1, 'un clic recentre le graphe sur la mission');
  ok((await page.locator('.kg-panneau h3').innerText()) === 'Recherche partenariale', 'le panneau décrit la mission');
  const projet = await page.locator('.kg-panneau .kg-v[data-kg^="p:"]').first().getAttribute('data-kg');
  await page.click('.kg-panneau .kg-v[data-kg="' + projet + '"]');
  await page.waitForTimeout(150);
  ok(await page.locator('.kg-chemin .kg-fil').count() >= 2, 'le fil d’Ariane garde le chemin');
  await page.fill('[data-kg-ajout]', 'Relancer le consortium demain');
  await page.press('[data-kg-ajout]', 'Enter');
  await page.waitForTimeout(300);
  const ajout = await dernier(page, 'AddRecord', 'Actions_MP');
  ok(ajout && ajout[3].Intitule === 'Relancer le consortium' && JSON.stringify(ajout[3].Opportunite) === JSON.stringify(['L', Number(projet.slice(2))]) && ajout[3].Echeance,
    'une tâche se rattache au projet depuis le graphe (' + JSON.stringify(ajout && ajout[3]) + ')');
  await page.click('[data-kg-classe="structure"]');
  await page.click('.kg-fil[data-kg="moi"]');
  await page.waitForTimeout(150);
  ok(await page.locator('.kg-n[data-kg^="s:"]').count() > 0, 'le filtre « Partenaires & équipes » les ajoute au graphe');
  await page.click('[data-set="metier.mode"][data-val="soleil"]');
  await page.waitForTimeout(150);
  ok(await page.locator('.kg-soleil .kg-arc[data-kg^="m:"]').count() >= 4, 'le soleil a un secteur par mission');
  await page.locator('.kg-soleil .kg-arc[data-kg^="m:"]').first().click();
  await page.waitForTimeout(150);
  ok(await page.locator('.kg-soleil .kg-arc[data-kg^="m:"]').count() === 1, 'un clic zoome sur la mission');
  await page.click('[data-set="metier.mode"][data-val="ontologie"]');
  await page.waitForTimeout(150);
  ok(await page.locator('.kg-o-n').count() === 9, 'l’ontologie montre ses neuf classes (sous-missions comprises)');
  ok(await page.locator('[data-kg-export="jsonld"]').count() === 1, 'l’export JSON-LD est proposé');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function testMatriceEtKanban(browser) {
  console.log('\n=== Actions : matrice et regroupements du kanban ===');
  const { page, context, erreurs } = await ouvrir(browser, espaceConfig(), 'actions');
  await page.click('[data-set="actions.mode"][data-val="matrice"]');
  ok(await page.locator('.pil-eis').count() === 4, 'quatre cases');
  const carte = page.locator('.pil-eis.limiter .pil-kc:has([data-todo-quadrant])').first();
  const cle = await carte.getAttribute('data-todo');
  await carte.locator('[data-todo-quadrant]').selectOption('faire');
  await page.waitForTimeout(300);
  const maj = await dernier(page, 'UpdateRecord', 'Actions_MP');
  ok(maj && Number(maj[2]) === Number(cle.split(':')[1]) && maj[3].Important === true && maj[3].Echeance, 'déplacer vers « Faire maintenant » la marque importante et datée d’aujourd’hui');
  await page.click('[data-set="actions.mode"][data-val="kanban"]');
  await page.click('[data-set="actions.groupe"][data-val="partenaire"]');
  const cols = await page.locator('.es-col-head').allInnerTexts();
  ok(cols.some(c => c.startsWith('Kerlink')), 'le kanban se groupe par partenaire');
  await page.click('[data-set="actions.groupe"][data-val="echeance"]');
  ok((await page.locator('.es-col-head').allInnerTexts()).some(c => c.startsWith('En retard')), 'et par urgence');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function testProjets(browser) {
  console.log('\n=== Projets : filtres du Pilotage, déplacer, créer à une étape ===');
  const { page, context, erreurs } = await ouvrir(browser, espaceConfig(), 'projets');
  const total = await page.locator('.es-pcard').count();
  await page.click('#pf-dispositifs .ms-filter-btn');
  await page.check('#pf-dispositifs .ms-option:has-text("CIFRE") input');
  await page.click('h1');
  await page.waitForTimeout(200);
  ok(await page.locator('.es-pcard').count() === 4 && total === 14, 'filtre Dispositif = CIFRE : 4 projets sur 14');
  ok(await page.locator('.pil-chip:has-text("CIFRE")').count() === 1, 'le filtre actif s’affiche en pastille');
  await page.click('#pf-partenairesF .ms-filter-btn');
  ok(await page.locator('#pf-partenairesF .ms-option:has-text("Projet interne")').count() === 1, 'un projet sans partenaire se filtre comme « projet interne »');
  await page.click('h1');
  await page.click('.pil-chip button');
  await page.waitForTimeout(200);
  ok(await page.locator('.es-pcard').count() === total, 'retirer la pastille retire le filtre');
  await page.locator('[data-move-projet]').first().selectOption({ index: 2 });
  await page.waitForTimeout(300);
  ok(!!(await dernier(page, 'UpdateRecord', 'Opportunites')), '« Déplacer vers… » change l’étape sans glisser');
  await page.click('.pil-col-add[data-etape="Montage"]');
  await page.waitForSelector('#ed-form');
  ok(await page.locator('#ed-form select option[selected]:has-text("Montage"), #ed-form [value="Montage"]').count() > 0, '« + Opportunité » d’une colonne préremplit son étape');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function testFiltresPartenairesEtCarte(browser) {
  console.log('\n=== Partenaires (pilier, axe) et Carte (filtres, statistiques) ===');
  const { page, context, erreurs } = await ouvrir(browser, espaceCarteCifreConfig(), 'partenaires');
  await page.click('[data-set="partenaires.filtre"][data-val="tous"]');
  await page.selectOption('select[data-set="partenaires.pilier"]', 'IA & sécurité');
  await page.waitForTimeout(150);
  ok((await page.locator('.es-toolbar .es-count').first().innerText()).startsWith('2 structure'), 'filtre pilier : 2 structures');
  await page.click('.es-tab[data-vue="carte"]');
  await page.waitForSelector('.leaflet-container');
  await page.click('[data-toggle="carte.plus"]');
  await page.selectOption('select[data-set="carte.taille"]', 'PME');
  await page.waitForTimeout(300);
  const pme = await page.locator('.es-toolbar .es-count').first().innerText();
  ok(pme.startsWith('1 sur la carte') && pme.includes('2 sans coordonnées'), 'filtre taille PME : 1 sur la carte, 2 sans coordonnées (' + pme + ')');
  await page.click('[data-set="carte.mode"][data-val="stats"]');
  await page.waitForTimeout(150);
  const blocs = await page.locator('.ca-stats .es-card-head h3').allInnerTexts();
  ok(blocs.length === 5 && blocs.includes('Taille d’entreprise'), 'la vue Statistiques a ses cinq répartitions');
  ok(await page.locator('.leaflet-container').count() === 0, 'pas de carte en vue Statistiques');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function testContactsFiltresParStructure(browser) {
  console.log('\n=== Formulaire d’échange : structures d’abord, contacts filtrés ===');
  const { page, context, erreurs } = await ouvrir(browser, espaceConfig(), 'partenaires');
  await page.click('.pa-item >> text=Thales');
  await page.click('.pa-head-actions [data-new="interactions"]');
  await page.waitForSelector('#ed-form');
  const ordre = await page.$$eval('#ed-form [id^="ed-"]', els => els.map(e => e.id));
  ok(ordre.indexOf('ed-Partenaires') < ordre.indexOf('ed-ContactPartenaire') && ordre.indexOf('ed-LaboratoireCluster') < ordre.indexOf('ed-ContactPartenaire'),
    'les structures précèdent les contacts (' + ordre.filter(x => /Partenaire|Labo/.test(x)).join(', ') + ')');
  const options = async () => { await page.click('#ed-ContactPartenaire .ms-filter-btn'); const t = await page.locator('#ed-ContactPartenaire .ms-option').allInnerTexts(); await page.click('#ed-ContactPartenaire .ms-filter-btn'); return t.map(x => x.trim()); };
  let opts = await options();
  ok(opts.length === 1 && opts[0].startsWith('Marie Lorrain'), 'partenaire Thales : seuls ses contacts sont proposés (' + opts.join(' | ') + ')');
  ok((await page.locator('#ed-aide-ContactPartenaire').innerText()).includes('1 contact de Thales'), 'l’aide dit d’où vient la liste');
  await page.click('[data-ed-tous="ContactPartenaire"]');
  opts = await options();
  ok(opts.length === 6, '« Voir tout l’annuaire » rend les 6 contacts');
  await page.click('[data-ed-tous="ContactPartenaire"]');
  await page.click('#ed-ContactPartenaire .ms-filter-btn');
  await page.locator('#ed-ContactPartenaire .ms-option input').first().check();
  await page.click('#ed-ContactPartenaire .ms-filter-btn');
  await page.click('#ed-chips-Partenaires [data-chip-retirer]');
  opts = await options();
  ok(opts.length === 6, 'sans partenaire, plus de filtre');
  ok((await page.locator('#ed-aide-ContactPartenaire').innerText()).startsWith('Renseignez d’abord'), 'l’aide invite à choisir la structure d’abord');
  ok((await page.locator('#ed-chips-ContactPartenaire .ed-chip').count()) === 1, 'le contact déjà choisi est gardé');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function testMissions(browser) {
  console.log('\n=== Missions : tuiles, filtres et pastilles ===');
  const { page, context, erreurs } = await ouvrir(browser, espaceMissionsConfig());
  const tuiles = await page.locator('.es-mission-tuile').allInnerTexts();
  ok(tuiles.length >= 4 && tuiles[0].toUpperCase().startsWith('RECHERCHE PARTENARIALE'), 'le tableau de bord a une tuile par mission, dans l’ordre de la colonne (' + tuiles.length + ')');
  ok(tuiles.some(x => x.toUpperCase().startsWith('SANS MISSION')), 'une tuile « Sans mission » pour ce qui n’est pas classé');
  await page.click('.es-mission-tuile[data-mission="Animation de l\'écosystème"]');
  await page.waitForTimeout(200);
  ok(await page.locator('.es-tab.on[data-vue="actions"], .es-tab[data-vue="actions"].on').count() + (await page.locator('.pil-chip:has-text("Animation")').count()) >= 1, 'un clic sur une tuile ouvre les actions filtrées sur la mission');
  const titres = await page.locator('.pil-action:not(.done) .pil-action-title').allInnerTexts();
  ok(titres.some(x => x.includes('Appeler la Région')) && titres.every(x => !x.includes('Envoyer la note de cadrage')), 'seules les actions de la mission restent (' + titres.join(' | ') + ')');
  ok(await page.locator('.pil-action .es-mission').count() >= 1, 'les lignes portent leur pastille de mission');
  ok((await page.locator('.td-nav-item.on').innerText()).includes('Animation'), 'la vue de la mission est sélectionnée dans le menu');
  await page.click('.es-tab[data-vue="projets"]');
  await page.waitForTimeout(200);
  ok(await page.locator('#pf-missions').count() === 1, 'les Projets ont un filtre Mission');
  ok(await page.locator('.es-pcard .es-mission').count() > 0, 'les cartes projet portent leur mission');
  await page.click('[data-set="projets.groupe"][data-val="mission"]');
  await page.waitForTimeout(150);
  const cols = await page.locator('.es-col-head').allInnerTexts();
  ok(cols[0].startsWith('Recherche partenariale'), 'les projets se groupent par mission (' + cols.map(c => c.split('\n')[0]).join(', ') + ')');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function testSousMissions(browser) {
  console.log('\n=== Métier : sous-missions ===');
  const { page, context, erreurs } = await ouvrir(browser, espaceSousMissionsConfig(), 'metier');
  await page.click('[data-set="metier.mode"][data-val="graphe"]');
  await page.waitForTimeout(150);
  ok(await page.locator('.kg-n[data-kg^="sm:"]').count() === 6, 'les six sous-missions sont dans le graphe');
  ok(await page.locator('.kg-n[data-kg="sm:606"] text').count() === 1, 'une sous-mission porte son libellé');
  await page.click('.kg-n[data-kg="sm:606"]');
  await page.waitForTimeout(150);
  ok((await page.locator('.kg-panneau h3').innerText()) === 'Prospection', 'le panneau décrit la sous-mission');
  ok(await page.locator('.kg-panneau .kg-v[data-kg="a:act:507"]').count() === 1, 'l’action sans projet est rangée sous sa sous-mission');
  await page.fill('[data-kg-ajout]', 'Contacter la CCI');
  await page.press('[data-kg-ajout]', 'Enter');
  await page.waitForTimeout(300);
  const ajout = await dernier(page, 'AddRecord', 'Actions_MP');
  ok(ajout && ajout[3].Sous_mission === 606 && ajout[3].Mission === "Animation de l'écosystème",
    'une tâche ajoutée depuis la sous-mission en reçoit la sous-mission et la mission (' + JSON.stringify(ajout && ajout[3]) + ')');
  await page.click('[data-set="metier.mode"][data-val="soleil"]');
  await page.waitForTimeout(150);
  ok(await page.locator('.kg-soleil .kg-arc[data-kg^="sm:"]').count() === 6, 'le soleil a un anneau des sous-missions');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

async function testCarteMissions(browser) {
  console.log('\n=== Métier : carte des missions ===');
  const { page, context, erreurs } = await ouvrir(browser, espaceSousMissionsConfig(), 'metier');
  ok(await page.locator('.cm-svg.ensemble g[data-kg^="m:"]').count() >= 4, 'les missions autour du tronc');
  ok(await page.locator('.cm-svg.ensemble g[data-kg^="sm:"]').count() === 6, 'une branche par sous-mission');
  await page.click('.cm-svg g[data-kg="m:Recherche partenariale"] circle.cm-bulle');
  await page.waitForTimeout(150);
  ok(await page.locator('.cm-svg[data-cm-vp="m:Recherche partenariale"]').count() === 1, 'un clic plonge dans la mission');
  ok(await page.locator('.cm-pastille[data-kg="sm:601"]').count() === 1, 'les sous-missions de la mission en pastilles');
  ok((await page.locator('.cm-fil').innerText()).includes('Recherche partenariale'), 'le fil d’Ariane suit la plongée');
  await page.locator('.cm-svg .cm-item[data-kg^="p:"] text').first().click();
  await page.waitForTimeout(150);
  ok(await page.locator('.cm-fiche h3').count() === 1, 'un projet ouvre sa fiche');
  ok(await page.locator('.cm-fiche .cm-barre button').count() > 2, 'la fiche montre la barre des étapes');
  const pid = Number((await page.locator('[data-cm-point]').getAttribute('data-cm-point')));
  await page.fill('[data-cm-point]', 'Convention reçue');
  await page.press('[data-cm-point]', 'Enter');
  await page.waitForTimeout(300);
  const pe = await dernier(page, 'AddRecord', 'Interactions');
  ok(pe && pe[3].Objet === 'Convention reçue' && JSON.stringify(pe[3].Opportunite_s_ || pe[3].Opportunites || '').includes(String(pid)) && pe[3].Sous_mission === 601,
    'un point d’étape devient un échange relié au projet et à sa sous-mission (' + JSON.stringify(pe && pe[3]) + ')');
  await page.locator('.cm-item[data-kg^="p:"] rect').first().click({ force: true });
  await page.waitForTimeout(150);
  await page.locator('.cm-fiche .cm-barre button').nth(1).click();
  await page.waitForTimeout(300);
  ok(!!(await dernier(page, 'UpdateRecord', 'Opportunites')), 'un clic sur une étape déplace le projet');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  ok(await page.locator('.cm-fiche').count() === 0, 'Échap ferme la fiche');
  await page.locator('.cm-pastille[data-kg="sm:601"] rect').click({ force: true });
  await page.waitForTimeout(150);
  ok((await page.locator('.cm-fiche h3').innerText()) === 'CIFRE', 'une sous-mission ouvre sa fiche');
  ok(await page.locator('.cm-fiche [data-new="opportunites"][data-ctx="sm:601"]').count() === 1, 'la fiche de sous-mission propose « + Projet »');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  ok(await page.locator('svg.cm-svg.ensemble').count() === 1, 'Échap remonte à la vue d’ensemble');
  const avant = await page.locator('.cm-vp').getAttribute('transform');
  const box = await page.locator('svg.cm-svg').boundingBox();
  await page.mouse.move(box.x + 30, box.y + 30); await page.mouse.down(); await page.mouse.move(box.x + 130, box.y + 90, { steps: 5 }); await page.mouse.up();
  ok((await page.locator('.cm-vp').getAttribute('transform')) !== avant, 'glisser déplace la carte');
  await page.locator('.cm-etapes [data-cm-etape]').first().click();
  await page.waitForTimeout(100);
  ok(await page.locator('.cm-etapes .td-tchip.on').count() === 1, 'une étape se filtre d’un clic');
  ok(erreurs.length === 0, 'aucune erreur console (' + erreurs.join(' | ') + ')');
  await context.close();
}

const launchOpts = { headless: true };
if (process.env.PLAYWRIGHT_CHROMIUM_PATH) launchOpts.executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;
const browser = await chromium.launch(launchOpts);
try {
  await testTableauDeBord(browser);
  await testListeActions(browser);
  await testMatriceEtKanban(browser);
  await testProjets(browser);
  await testFiltresPartenairesEtCarte(browser);
  await testContactsFiltresParStructure(browser);
  await testMissions(browser);
  await testTodoPro(browser);
  await test5S(browser);
  await testMetier(browser);
  await testSousMissions(browser);
  await testCarteMissions(browser);
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed (espace : pilotage)`);
if (fail) console.log('Failures:\n - ' + failures.join('\n - '));
process.exit(fail ? 1 : 0);
