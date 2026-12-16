// Exécuter avec node tests/hub-navigation.test.mjs, sans connexion Grist.
// Navigation du Hub (cycle 1) : menu sur deux niveaux au plus, parent logique
// libellé par sa destination, fils d'Ariane terminés par la page courante.
// Données fictives : celles du banc navigateur (tests/browser/hub-app-fixtures.js).
import assert from 'node:assert/strict';
globalThis.window = globalThis;
await import('../hub/js/noyau.js');
await import('../hub/js/schema.js');
await import('../hub/js/relations.js');
await import('../hub/js/metier.js');
await import('../hub/js/markdown.js');
await import('../hub/js/composants.js');
await import('../hub/js/actions.js');
await import('../hub/js/vues/taches.js');
await import('../hub/js/vues/ecosysteme.js');
await import('../hub/js/vues/projets.js');
await import('../hub/js/vues/interactions.js');
await import('../hub/js/vues/domaines.js');
await import('../hub/js/vues/chaires.js');
await import('../hub/js/vues/dossiers.js');
await import('../hub/js/vues/wiki.js');
await import('../hub/js/vues/technologies.js');
await import('../hub/js/app.js');
await import('./browser/hub-app-fixtures.js');

const H = globalThis.Hub;
const T = globalThis.TABLES_FICTIVES;
const db = { etat: { charge: true }, lignes: (k) => T[k] || [], parId: (k, id) => (T[k] || []).find((r) => r.id === id) || null,
  disponible: (k) => !!T[k], abonner() {} };
const ctx = { db, rel: H.relations.relier(db), now: Date.parse('2026-12-16T09:00:00Z') / 1000 };
const route = (adresse) => { const [espace, ...params] = adresse.split('/'); return { espace, params }; };
const menu = (adresse) => String(H.navigation.menu(ctx, H.navigation.contexte(ctx, route(adresse))));
const courant = (page, nom) => new RegExp(`<a href="#/[^"]*" title="${nom}" aria-current="(page|true)">`).exec(page)?.[1];

// ---- Menu : jamais de troisième niveau, l'entrée parente porte l'état courant ----
for (const a of ['ecosysteme/structure/4', 'ecosysteme/personne/2', 'innovation/mission/11/projet/1', 'innovation/mission/11',
  'innovation/mission/21/brique/1', 'recherche/mission/2/projet/2', 'projets/projet/2', 'projets/opportunite/1', 'interactions/1', 'formation/mission/41']) {
  const m = menu(a);
  assert.ok(!/<ul class="nav-branche">(?:(?!<\/ul>).)*<ul class="nav-branche">/s.test(m), a + ' : pas de branche imbriquée');
  assert.ok((m.match(/class="nav-branche"/g) || []).length <= 1, a + ' : une seule branche dépliée');
}
let m = menu('ecosysteme/structure/4');
assert.equal(courant(m, 'Structures'), 'true');
assert.ok(!m.includes('Société Gamma'), 'le nom de la fiche ne s’ajoute pas au menu');
assert.equal(courant(menu('ecosysteme/structures'), 'Structures'), 'page');
assert.equal(courant(menu('ecosysteme/personne/2'), 'Contacts'), 'true');
m = menu('innovation/mission/11/projet/1');
assert.equal(courant(m, 'Recherche partenariale'), 'true');
assert.ok(!m.includes('Thèse CIFRE'), 'le projet ne s’ajoute pas au menu');
assert.ok(!m.includes('title="CIFRE"'), 'la sous-mission ne s’ajoute pas au menu');
assert.equal(courant(menu('innovation/mission/10'), 'Recherche partenariale'), 'page');
assert.equal(courant(menu('innovation/mission/21/brique/1'), 'Valorisation et transfert'), 'true');
m = menu('innovation');
assert.match(m, /title="Animation de l’écosystème"/);
assert.ok(!/nav-branche(?:(?!<\/ul>).)*aria-current/s.test(m), 'page d’espace : aucune sous-entrée courante');
assert.match(m, /class="nav-entree actif" aria-current="page"/);
// Les domaines listent toujours leurs missions racines : le menu garde sa forme.
assert.match(menu('formation'), /title="Formation initiale"/);
assert.equal(courant(menu('formation/mission/41'), 'Formation initiale'), 'true');
// Une chaire ouverte depuis le portefeuille est rangée sous Recherche.
assert.equal(courant(menu('projets/projet/2'), 'Recherche académique'), 'true');
assert.equal(courant(menu('projets/opportunite/1'), 'Projets et opportunités'), 'true');
assert.equal(courant(menu('projets/portefeuille'), 'Projets et opportunités'), 'page');
assert.equal(courant(menu('interactions/1'), 'Interactions'), 'true');
// Le dernier groupe (Pilotage, Mon espace, Wiki) est le pied collant du menu.
assert.match(menu('innovation'), /<section class="nav-groupe nav-pied"><div class="ex-rubrique">Travail/);

// ---- Parent logique : destination réelle, libellé du menu ou de la mission ----
const parent = (a, origine) => H.navigation.parent(ctx, H.navigation.contexte(ctx, route(a)), origine);
assert.deepEqual(parent('ecosysteme/structure/4'), ['ecosysteme/structures', 'Structures']);
assert.deepEqual(parent('ecosysteme/personne/2'), ['ecosysteme/personnes', 'Contacts']);
assert.deepEqual(parent('ecosysteme/structures'), ['ecosysteme', 'Écosystème']);
assert.deepEqual(parent('projets/opportunite/1'), ['projets', 'Opportunités']);
assert.deepEqual(parent('projets/projet/1'), ['projets/portefeuille', 'Projets']);
assert.deepEqual(parent('projets/projet/1', 'innovation/mission/11'), ['innovation/mission/11', 'CIFRE'], 'fiche → mission d’origine');
assert.deepEqual(parent('projets/opportunite/1', 'ecosysteme/structure/5'), ['projets', 'Opportunités'], 'origine hors mission ignorée');
assert.deepEqual(parent('projets/projet/2'), ['recherche/mission/2', 'Chaires'], 'chaire → catalogue des chaires');
assert.deepEqual(parent('interactions/1'), ['interactions', 'Interactions']);
assert.deepEqual(parent('projets'), ['activites', 'Pilotage']);
assert.deepEqual(parent('projets/portefeuille'), ['activites', 'Pilotage']);
assert.deepEqual(parent('taches'), ['activites', 'Pilotage']);
assert.deepEqual(parent('activites/international'), ['activites', 'Pilotage']);
assert.deepEqual(parent('innovation/mission/11'), ['innovation/mission/10', 'Recherche partenariale']);
assert.deepEqual(parent('innovation/mission/10'), ['innovation', 'Innovation']);
assert.deepEqual(parent('innovation/mission/11/projet/1'), ['innovation/mission/11', 'CIFRE']);
assert.deepEqual(parent('innovation/mission/21/brique/1'), ['innovation/mission/21', 'Briques technologiques']);
assert.deepEqual(parent('sciences/5'), ['sciences/2', 'IA, cybersécurité et défense']);
assert.deepEqual(parent('sciences/2'), ['sciences', 'Thématiques']);
for (const a of ['innovation', 'monespace', 'ecosysteme', 'cluster', 'activites', 'wiki']) assert.equal(parent(a), null, a + ' : entrée de menu sans parent');

// ---- Fils d'Ariane : homogènes, terminés par la page courante, sans « › » dans le HTML ----
const fil = (html) => /<nav class="ariane" aria-label="Fil d’Ariane"><ol>(.*?)<\/ol><\/nav>/s.exec(html)?.[1];
const pages = {
  'opportunité': [String(H.vues.projets.rendre(ctx, ['opportunite', '1'], {})), 'Jumeau numérique côtier', ['Pilotage', 'Opportunités']],
  'projet': [String(H.vues.projets.rendre(ctx, ['projet', '3'], {})), 'Projet collaboratif Capteurs sobres', ['Pilotage', 'Projets']],
  'projet depuis sa mission': [String(H.vues.innovation.rendre(ctx, ['mission', '12', 'projet', '3'], {})), 'Projet collaboratif Capteurs sobres', ['Innovation', 'Recherche partenariale', 'Projets collaboratifs']],
  'chaire': [String(H.vues.projets.rendre(ctx, ['projet', '2'], {})), 'Chaire Océan numérique', ['Recherche', 'Chaires']],
  'interaction': [String(H.vues.interactions.rendre(ctx, ['1'], {})), 'Réunion de lancement de la thèse', ['Pilotage', 'Interactions']],
  'structure': [String(H.vues.ecosysteme.rendre(ctx, ['structure', '4'], {})), 'Société Gamma Systèmes', ['Écosystème', 'Structures']],
  'contact': [String(H.vues.ecosysteme.rendre(ctx, ['personne', '2'], {})), 'Jules Fictif', ['Écosystème', 'Contacts']],
  'mission': [String(H.vues.innovation.rendre(ctx, ['mission', '11'], {})), 'CIFRE', ['Innovation', 'Recherche partenariale']],
  'brique': [String(H.vues.innovation.rendre(ctx, ['mission', '21', 'brique', '1'], {})), 'Bibliothèque de compression de modèles', ['Innovation', 'Valorisation et transfert', 'Briques technologiques']],
};
for (const [nom, [page, titre, etapes]] of Object.entries(pages)) {
  const f = fil(page);
  assert.ok(f, nom + ' : fil d’Ariane commun');
  assert.equal((page.match(/class="ariane"/g) || []).length, 1, nom + ' : un seul fil');
  assert.ok(f.endsWith(`<li aria-current="page" title="${titre}">${titre}</li>`), nom + ' : finit par la page courante');
  assert.deepEqual([...f.matchAll(/<li><a [^>]*>([^<]*)<\/a><\/li>/g)].map((x) => x[1]), etapes, nom + ' : étapes');
  assert.ok(!f.includes('›'), nom + ' : séparateur en CSS, jamais orphelin');
}
// Cycle 2 (revue Élise) : sur la page d'un domaine, chaque sous-mission est un lien
// (1 clic) ; la carte n'est plus un seul <a> (pas de lien imbriqué).
const domaine = String(H.vues.innovation.rendre(ctx, [], {}));
for (const [mid, nom] of [[11, 'CIFRE'], [12, 'Projets collaboratifs'], [21, 'Briques technologiques'], [22, 'Pool d’ingénieurs'], [31, 'Événements partenaires']]) {
  assert.ok(domaine.includes(`<li><a class="lien" href="#/innovation/mission/${mid}">${nom}</a></li>`), 'sous-mission cliquable : ' + nom);
}
assert.ok(domaine.includes('<a class="tuile-mission-lien" href="#/innovation/mission/20">'), 'la mission reste cliquable');
assert.ok(!/<a [^>]*>(?:(?!<\/a>).)*<a /s.test(domaine), 'aucun lien imbriqué');
console.log('hub-navigation : OK');
