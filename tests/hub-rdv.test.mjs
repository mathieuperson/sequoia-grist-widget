// Exécuter avec node tests/hub-rdv.test.mjs, sans connexion Grist.
// Bandeau « Préparer le RDV » (cycle 2) en tête des fiches structure et contact :
// dernier échange passé (jamais un rendez-vous futur) avec ses suites, ce qui
// est à venir, dossiers actifs, contacts clés, piliers ; chaque élément est
// cliquable ; sans échange, un message et aucune erreur. Données FICTIVES.
import assert from 'node:assert/strict';
globalThis.window = globalThis;
for (const m of ['noyau', 'schema', 'relations', 'metier', 'markdown', 'composants', 'actions', 'vues/taches', 'vues/ecosysteme',
  'vues/projets', 'vues/domaines', 'vues/chaires', 'vues/technologies']) await import(`../hub/js/${m}.js`);
await import('./browser/hub-app-fixtures.js');
const H = globalThis.Hub;
const T = structuredClone(globalThis.TABLES_FICTIVES);
const db = { etat: { charge: true }, lignes: (k) => T[k] || [], parId: (k, id) => (T[k] || []).find((r) => r.id === id) || null,
  disponible: (k) => !!T[k], abonner() {} };
const ctx = { db, rel: H.relations.relier(db), now: Date.parse('2026-12-16T09:00:00Z') / 1000 };
const texte = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const bandeau = (page) => /<section class="rdv"[^>]*>(.*?)<\/section>/s.exec(page)?.[1] || '';
const cases = (b) => Object.fromEntries([...b.matchAll(/<div class="rdv-case[^"]*"><h4>([^<]+)(?:<span[^>]*>\d+<\/span>)?\s*<\/h4>(.*?)<\/div>(?=<div class="rdv-case|<\/div>\s*(?:<p class="rdv-vides">|$))/gs)].map(([, t, c]) => [t.trim(), c]));

// ---- Fiche structure (société Gamma) ----
const gamma = String(H.vues.ecosysteme.rendre(ctx, ['structure', '4'], {}));
const b = bandeau(gamma);
assert.ok(b, 'bandeau présent');
assert.ok(gamma.indexOf('<section class="rdv"') > gamma.indexOf('</header>') && gamma.indexOf('<section class="rdv"') < gamma.indexOf('class="crm-vues"'),
  'juste sous l’en-tête, avant les onglets et les colonnes');
assert.ok(!gamma.includes('crm-reperes'), 'les repères non cliquables sont remplacés');
const c = cases(b);
assert.deepEqual(Object.keys(c), ['Dernier échange', 'À venir', 'Dossiers actifs', 'Contacts clés', 'Piliers et axes']);
// Dernier échange : le passé, pas le comité planifié en janvier ; ses suites lisibles sans clic.
assert.match(c['Dernier échange'], /href="#\/interactions\/1">Réunion de lancement de la thèse<\/a>/);
assert.ok(!c['Dernier échange'].includes('Comité de suivi'), 'un rendez-vous futur n’est pas le dernier échange');
assert.match(texte(c['Dernier échange']), /02\/12\/2026 · il y a 14 j · Réunion Suites Envoyer la convention signée Planifier le comité de suivi/);
// À venir : rendez-vous planifié, échéance annoncée et tâche ouverte, cliquables.
assert.match(c['À venir'], /href="#\/interactions\/10">Comité de suivi de la thèse<\/a>/);
assert.match(c['À venir'], /<a class="lien" href="#\/interactions\/1">Échéance annoncée · Réunion de lancement de la thèse<\/a>/, 'l’échéance dit de quel échange elle vient');
assert.match(texte(c['À venir']), /Échéance annoncée · Réunion de lancement de la thèse 20\/12\/2026 · dans 4 j/);
assert.match(c['À venir'], /<button type="button" class="lien-bouton" data-action="tache" data-id="12">Préparer la démonstration pour Gamma<\/button>/);
// Dossiers actifs : opportunité et projet, avec statut.
assert.match(c['Dossiers actifs'], /href="#\/projets\/opportunite\/2">/);
assert.match(c['Dossiers actifs'], /href="#\/projets\/projet\/1">/);
// Contacts clés : la personne vue en échange (le comité futur ne compte pas).
assert.match(texte(c['Contacts clés']), /^Jules Fictif 1 échange$/);
assert.match(c['Contacts clés'], /href="#\/ecosysteme\/personne\/2"/);
// Piliers et axes : déplacés de l'en-tête vers le bandeau (une seule fois).
assert.match(c['Piliers et axes'], /href="#\/sciences\/5"/);
assert.equal((gamma.match(/href="#\/sciences\/5"/g) || []).length, 1, 'thématiques affichées une seule fois');
// Chaque ligne d'information est cliquable (les suites se lisent sur place :
// elles appartiennent à l'échange, dont l'objet est le lien).
for (const [nom, contenu] of Object.entries(c)) {
  const hors = contenu.replace(/<ul class="rdv-suites">.*?<\/ul>/s, '');
  for (const li of hors.match(/<li[^>]*>.*?<\/li>/gs) || []) assert.match(li, /<a |<button /, nom + ' : élément cliquable ' + texte(li));
}
// Bandeau visible aussi sur l'onglet « Journal des échanges ».
assert.ok(bandeau(String(H.vues.ecosysteme.rendre(ctx, ['structure', '4'], { filtre: 'activite' }))));

// ---- Fiche contact ----
const jules = String(H.vues.ecosysteme.rendre(ctx, ['personne', '2'], {}));
const cj = cases(bandeau(jules));
assert.deepEqual(Object.keys(cj), ['Dernier échange', 'À venir', 'Dossiers actifs'], 'pas de « contacts clés » pour une personne');
// Cycle 3 : une case vide rejoint la ligne discrète du bas (contact sans thématique).
assert.match(bandeau(jules), /<p class="rdv-vides"><span><strong>Piliers et axes<\/strong> : à positionner<\/span><\/p>/);
assert.ok(!bandeau(jules).includes('Contacts clés'), 'ni case ni mention « contacts clés » pour une personne');
assert.match(cj['Dernier échange'], /Envoyer la convention signée/);
assert.match(cj['À venir'], /data-id="12"/, 'tâche où la personne est concernée');

// ---- Sans échange : message, pas d'erreur ----
const bEpsi = bandeau(String(H.vues.ecosysteme.rendre(ctx, ['structure', '6'], {})));
const epsi = cases(bEpsi);
assert.match(epsi['Dernier échange'], /Aucun échange enregistré/, '« Dernier échange » reste une case, même vide');
// Cycle 3 : les autres cases vides sont regroupées en une seule ligne, dans l'ordre du bandeau.
assert.deepEqual(Object.keys(epsi), ['Dernier échange', 'Dossiers actifs']);
assert.match(texte(/<p class="rdv-vides">.*?<\/p>/s.exec(bEpsi)[0]), /^À venir : ni tâche ouverte ni rendez-vous prévu · Contacts clés : aucun contact vu en échange · Piliers et axes : à positionner$/);

// ---- Suites longues : 3 lignes, puis un lien vers l'échange ----
T.interactions.push({ id: 50, Objet: 'Point long', Date: ctx.now - 86400, Suites: '- un\n- deux\n- trois\n- quatre\n- cinq', Opportunites: [] });
T.participants.push({ id: 50, Interaction: 50, Personne: 3, Structure: 5, Cote: 'Partenaire' });
const ctx2 = { ...ctx, rel: H.relations.relier(db) };
const delta = cases(bandeau(String(H.vues.ecosysteme.rendre(ctx2, ['structure', '5'], {}))));
assert.match(texte(delta['Dernier échange']), /Suites un deux trois et 2 autres…/);
// ---- Échappement des données Grist ----
T.interactions.push({ id: 51, Objet: '<script>x</script>', Date: ctx.now - 60, Suites: '<img src=x onerror=alert(1)>', Opportunites: [] });
T.participants.push({ id: 51, Interaction: 51, Personne: 3, Structure: 5, Cote: 'Partenaire' });
const piege = bandeau(String(H.vues.ecosysteme.rendre({ ...ctx, rel: H.relations.relier(db) }, ['structure', '5'], {})));
assert.ok(!piege.includes('<script>') && !piege.includes('<img src=x'), 'contenu échappé');
console.log('hub-rdv : OK');
