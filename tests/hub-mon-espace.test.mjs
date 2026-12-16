// Exécuter avec node tests/hub-mon-espace.test.mjs, sans connexion Grist.
// « Mon espace » actionnable (cycle 2) : chaque tuile ouvre la liste exacte
// qu'elle compte (même nombre de lignes), jamais une page générique ; les
// alertes séparent le critique (bloqué, échéance dépassée) de ce qui est
// seulement à surveiller. Données FICTIVES uniquement.
import assert from 'node:assert/strict';
globalThis.window = globalThis;
for (const m of ['noyau', 'schema', 'relations', 'metier', 'markdown', 'composants', 'actions', 'vues/taches', 'vues/monespace',
  'vues/ecosysteme', 'vues/projets']) await import(`../hub/js/${m}.js`);
await import('./browser/hub-app-fixtures.js');
const H = globalThis.Hub;
const J = 86400;
const now = Date.parse('2026-12-16T09:00:00Z') / 1000;
const contexte = (T) => {
  const db = { etat: { charge: true }, lignes: (k) => T[k] || [], parId: (k, id) => (T[k] || []).find((r) => r.id === id) || null,
    disponible: (k) => !!T[k], abonner() {} };
  return { db, rel: H.relations.relier(db), now };
};
const tuiles = (page) => [...String(page).matchAll(/<div class="kpi[^"]*"><a href="#\/([^"]+)"><strong>(\d+)<\/strong><span>([^<]*)<\/span>/g)]
  .map(([, route, n, label]) => ({ route, n: Number(n), label }));
const lignes = (page) => {
  const ul = /<ul class="[^"]*" data-liste="[^"]+">(.*?)<\/ul>\s*<\/div><\/section>/s.exec(String(page));
  return ul ? (ul[1].match(/<li[\s>]/g) || []).length : 0;
};

// ---- 1. Banc fictif : 7 tuiles, chacune vers sa liste, mêmes nombres ----
const ctx = contexte(globalThis.TABLES_FICTIVES);
const accueil = String(H.vues.monespace.rendre(ctx, []));
const ts = tuiles(accueil);
assert.deepEqual(ts.map((t) => t.label), ['en retard', "aujourd&#39;hui", '7 prochains jours', 'dossiers qui coincent', 'à surveiller', 'statuts à fixer', 'partenaires à relancer']);
for (const t of ts) {
  assert.match(t.route, /^monespace\/liste\/[a-z]+$/, t.label + ' : ouvre une liste de Mon espace');
  assert.ok(!/^(ecosysteme|projets)/.test(t.route), t.label + ' : jamais la carte ni l’entonnoir non filtré');
  const page = String(H.vues.monespace.rendre(ctx, t.route.split('/').slice(1)));
  assert.equal(lignes(page), t.n, t.label + ' : la liste a autant de lignes que la tuile');
  assert.match(page, /<nav class="ariane"[^>]*><ol><li><a class="lien" href="#\/monespace">Mon espace<\/a><\/li>/, t.label + ' : retour à Mon espace');
  assert.match(page, /<header class="liste-tete" data-titre-vue="[^"]+"(?: data-titre-court="[^"]+")?><h2>[^<]+ <span class="compte">\d+<\/span><\/h2>/, t.label + ' : titre explicite et nombre');
}
const n = Object.fromEntries(ts.map((t) => [t.route.split('/').pop(), t.n]));
assert.deepEqual(n, { retard: 1, aujourdhui: 0, semaine: 2, critiques: 1, surveiller: 5, statuts: 0, relances: 1 });
// Prochaine action en retard (banc : 15 jours) : le dossier est « à surveiller », étiquette « Action en retard ».
const surv = String(H.vues.monespace.rendre(ctx, ['liste', 'surveiller']));
assert.match(surv, /href="#\/projets\/opportunite\/3">Apprentissage frugal pour capteurs<\/a> <span class="etats"><span class="etat etat-alerte">Action en retard<\/span><\/span>/);
assert.match(surv, /prochaine action : <button type="button" class="lien-bouton" data-action="tache" data-id="11">/);
// Liste vide : un message, pas une erreur ; liste inconnue : message et retour.
assert.match(String(H.vues.monespace.rendre(ctx, ['liste', 'aujourdhui'])), /Rien à échéance aujourd’hui/);
assert.match(String(H.vues.monespace.rendre(ctx, ['liste', 'inconnue'])), /Cette liste n’existe pas/);
// La liste des relances nomme la structure et ses opportunités, cliquables.
assert.match(String(H.vues.monespace.rendre(ctx, ['liste', 'relances'])), /href="#\/ecosysteme\/structure\/6">Epsilon Numérique<\/a>.*aucun échange enregistré.*href="#\/projets\/opportunite\/3"/s);
// Dossier bloqué : la tâche en attente est nommée et s'ouvre d'un clic (revue cycle 2).
const critique = String(H.vues.monespace.rendre(ctx, ['liste', 'critiques']));
assert.match(critique, /Opportunité · bloqué par : <button type="button" class="lien-bouton" data-action="tache" data-id="10">Attendre l’avis du service juridique<\/button>/);
assert.ok(!critique.includes('aucune action ouverte'), 'plus de contradiction « Bloqué » / « aucune action ouverte »');
// Le résumé ne compte que le critique.
assert.match(accueil, /1 dossier à débloquer/);

// ---- 2. Critique contre « à surveiller » : 1 bloqué, 10 seulement sans action ----
const T = { opportunites: [], acteursOpportunites: [], interactions: [], participants: [], historiqueOpportunites: [], projets: [], partiesPrenantes: [], structures: [],
  taches: [{ id: 1, Titre: 'Attendre la signature', Statut: 'En attente', Opportunite: 1 }] };
for (let i = 1; i <= 11; i++) T.opportunites.push({ id: i, Titre: 'Dossier fictif ' + i, Statut: 'Qualification' });
const c2 = contexte(T);
const L = H.vues.outilsListes.listesMonEspace(c2);
assert.equal(L.critiques.items.length, 1, 'le bloqué seul est critique');
assert.equal(L.surveiller.items.length, 10, 'les 10 sans action sont à surveiller');
const p2 = String(H.vues.monespace.rendre(c2, []));
const t2 = Object.fromEntries(tuiles(p2).map((t) => [t.label, t]));
assert.equal(t2['dossiers qui coincent'].n, 1);
assert.match(p2, /<div class="kpi kpi-alerte"><a href="#\/monespace\/liste\/critiques"><strong>1<\/strong>/, 'le critique est en couleur d’alerte');
assert.equal(t2['à surveiller'].n, 10);
assert.match(p2, /<div class="kpi "><a href="#\/monespace\/liste\/surveiller"><strong>10<\/strong>/, '« à surveiller » reste neutre');
// Section « Ce qui coince » : le critique en tête, le reste replié.
const coince = p2.slice(p2.indexOf('Ce qui coince'));
assert.ok(coince.indexOf('Dossier fictif 1<') < coince.indexOf('<details class="a-surveiller">'), 'urgence avant « à surveiller »');
assert.match(coince, /<details class="a-surveiller"><summary>À surveiller <span class="compte">10<\/span>/);
assert.match(coince, /href="#\/monespace\/liste\/surveiller">Voir les 10 dossiers<\/a>/);

// ---- 3. États : gravité et ton discret pour « Sans prochaine action » ----
const e = H.metier.etats({ taches: [], now, actif: true });
assert.equal(e.gravite, 'surveiller');
assert.deepEqual(e.etiquettes.map((x) => [x.cle, x.niveau]), [['sansAction', 'discret']]);
assert.equal(H.metier.etats({ taches: [{ Statut: 'En attente' }], now }).gravite, 'critique');
assert.equal(H.metier.etats({ taches: [{ Statut: 'À faire' }], echeance: now - 3 * J, now }).gravite, 'critique');
assert.equal(H.metier.etats({ taches: [{ Statut: 'À faire' }], now }).gravite, null);
const enRetard = H.metier.etats({ taches: [{ Statut: 'À faire', Echeance: Date.parse('2026-12-10T00:00:00Z') / 1000 }], now });
assert.deepEqual([enRetard.gravite, enRetard.etiquettes.map((x) => x.cle)], ['surveiller', ['actionRetard']]);
assert.equal(H.metier.etats({ taches: [{ Statut: 'À faire', Echeance: Date.parse('2026-12-16T00:00:00Z') / 1000 }], now }).gravite, null, 'échéance du jour : pas en retard');
assert.equal(H.metier.etats({ taches: [{ Statut: 'À faire' }], actif: false, now }).gravite, null, 'dossier clos : rien');
// Kanban : « Sans prochaine action » n'est plus orange.
const kanban = String(H.vues.projets.rendre(ctx, [], {}));
assert.ok(kanban.includes('<span class="etat etat-discret">Sans prochaine action</span>'));
assert.ok(!kanban.includes('etat-alerte">Sans prochaine action'));
// Archivées : ni dans les statuts à fixer ni ailleurs.
const c3 = contexte({ ...T, opportunites: [{ id: 1, Titre: 'Sans statut', Statut: '' }, { id: 2, Titre: 'Archivée', Statut: '', Archive: true }] });
assert.equal(H.vues.outilsListes.listesMonEspace(c3).statuts.items.length, 1);
// Échappement : un titre piégé reste du texte.
const c4 = contexte({ ...T, opportunites: [{ id: 1, Titre: '<img src=x onerror=alert(1)>', Statut: 'Qualification' }] });
assert.ok(!String(H.vues.monespace.rendre(c4, ['liste', 'surveiller'])).includes('<img src=x'));
console.log('hub-mon-espace : OK');
