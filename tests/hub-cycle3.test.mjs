// Exécuter avec node tests/hub-cycle3.test.mjs, sans connexion Grist.
// Cycle 3 : entonnoir en liste (bascule Kanban / Liste), fiche interaction
// (participants et dossiers liés en tête), listes de Mon espace actionnables,
// tuiles groupées par famille, cartes de mission sans doublon, bandeau RDV.
// Données FICTIVES uniquement (banc tests/browser/hub-app-fixtures.js).
import assert from 'node:assert/strict';
globalThis.window = globalThis;
for (const m of ['noyau', 'schema', 'relations', 'metier', 'markdown', 'composants', 'actions', 'vues/taches', 'vues/monespace',
  'vues/organigramme', 'vues/ecosysteme', 'vues/projets', 'vues/interactions', 'vues/domaines']) await import(`../hub/js/${m}.js`);
await import('./browser/hub-app-fixtures.js');
const H = globalThis.Hub;
const now = Date.parse('2026-12-16T09:00:00Z') / 1000;
const contexte = (T) => {
  const db = { etat: { charge: true }, lignes: (k) => T[k] || [], parId: (k, id) => (T[k] || []).find((r) => r.id === id) || null,
    disponible: (k) => !!T[k], abonner() {} };
  return { db, rel: H.relations.relier(db), now };
};
const ctx = contexte(globalThis.TABLES_FICTIVES);

// ---- 1. Entonnoir : bascule Kanban / Liste ----
const entonnoir = (etat = {}) => String(H.vues.projets.rendre(ctx, [], etat));
const titres = (page) => [...page.matchAll(/<td class="opp-titre"><a class="lien" href="#\/projets\/opportunite\/(\d+)">/g)].map((m) => Number(m[1]));
// Sans largeur connue (Node) : le kanban reste l'affichage par défaut.
assert.match(entonnoir(), /<div class="kanban">/);
assert.match(entonnoir(), /data-etat-vue="colonnes" aria-pressed="true">Kanban/);
// Fenêtre étroite : la liste par défaut ; un choix explicite l'emporte.
globalThis.matchMedia = (q) => ({ matches: /max-width: 700px/.test(q) });
assert.match(entonnoir(), /<table class="tableau opp-liste">/, 'sous 700 px, la liste par défaut');
assert.match(entonnoir(), /data-etat-vue="liste" aria-pressed="true">Liste/);
assert.match(entonnoir({ vue: 'colonnes' }), /<div class="kanban">/, 'le choix explicite est respecté');
delete globalThis.matchMedia;
const liste = entonnoir({ vue: 'liste' });
assert.ok(!liste.includes('class="kanban"'));
// Toutes les opportunités actives, une ligne chacune, groupées par étape avec leur compte.
const actives = globalThis.TABLES_FICTIVES.opportunites.filter(H.metier.opportuniteActive);
assert.equal(titres(liste).length, actives.length);
assert.match(liste, /<tr class="opp-groupe"><th scope="rowgroup" colspan="5">Identification <span class="compte">2<\/span>/);
assert.match(liste, /<th scope="col">Statut<\/th><th scope="col">Partenaire<\/th>/);
// Colonnes : titre, statut, partenaire (sigle), échéance, montant ou « Non estimé ».
assert.match(liste, /href="#\/projets\/opportunite\/4">Plateforme d’annotation marine<\/a><\/td>\s*<td><span class="badge[^"]*"[^>]*>Montage<\/span><\/td><td>DELTA<\/td>\s*<td class="">15\/02\/2027<\/td>\s*<td class="opp-montant">450[\s\u202f\u00a0]000[\s\u202f\u00a0]€<\/td>/);
assert.match(liste, /href="#\/projets\/opportunite\/1">Jumeau numérique côtier<\/a>[\s\S]*?<td class="opp-montant"><span class="non-estime">Non estimé<\/span><\/td>/);
assert.ok(!/opp-montant">0[\s\u202f\u00a0]€/.test(liste), 'jamais « 0 € »');
// Tri par échéance : la plus proche d'abord, les dossiers sans échéance à la fin, sans groupes.
const parEcheance = entonnoir({ vue: 'liste', tri: 'echeance' });
assert.equal(titres(parEcheance)[0], 4);
assert.ok(!parEcheance.includes('opp-groupe'));
assert.match(parEcheance, /aria-sort="ascending"><button type="button" class="tri" data-etat-tri="echeance" aria-pressed="true">Échéance/);
// Les opportunités closes suivent la case à cocher, et la recherche filtre la liste.
assert.equal(titres(entonnoir({ vue: 'liste', clos: 'oui' })).length, actives.length + 1);
assert.deepEqual(titres(entonnoir({ vue: 'liste', q: 'marine' })), [4]);
assert.match(entonnoir({ vue: 'liste', q: 'introuvable' }), /Aucune opportunité pour ce filtre/);

// ---- 2. Fiche interaction : participants et dossiers liés en tête ----
const fiche = String(H.vues.interactions.rendre(ctx, ['1'], {}));
const tete = /<p class="fiche-liens">([\s\S]*?)<\/p>/.exec(fiche);
assert.ok(tete, 'une ligne compacte sous le titre');
assert.ok(fiche.indexOf('fiche-liens') < fiche.indexOf('<h3>'), 'avant les blocs (Suites, compte rendu)');
assert.match(tete[1], /href="#\/ecosysteme\/personne\/2">Jules Fictif<\/a>.*href="#\/ecosysteme\/personne\/1">Camille Exemple<\/a>/s, 'partenaires puis Cluster');
assert.match(tete[1], /href="#\/projets\/projet\/1">Thèse CIFRE sur la détection d’anomalies<\/a>/, 'le projet lié, jusqu’ici absent de la fiche');
assert.match(fiche, /data-action="tache" data-interaction="1"[^>]*>.*Tâche de suivi/s);
const fiche2 = String(H.vues.interactions.rendre(ctx, ['2'], {}));
assert.match(/<p class="fiche-liens">([\s\S]*?)<\/p>/.exec(fiche2)[1], /Inès Démo.*href="#\/projets\/opportunite\/4">Plateforme d’annotation marine/s);
// Interaction sans participant ni dossier : pas de ligne vide.
const T2 = { interactions: [{ id: 1, Objet: 'Note isolée', Date: now }], participants: [], taches: [] };
assert.ok(!String(H.vues.interactions.rendre(contexte(T2), ['1'], {})).includes('fiche-liens'));

console.log('hub-cycle3 : OK');
