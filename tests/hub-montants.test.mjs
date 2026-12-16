// Exécuter avec node tests/hub-montants.test.mjs, sans connexion Grist.
// Montants estimés (cycle 1) : 0 ou vide = « Non estimé », jamais « 0 € » ;
// pas de « · » orphelin sur les cartes ; les totaux ignorent ces dossiers et le disent.
import assert from 'node:assert/strict';
globalThis.window = globalThis;
for (const m of ['noyau', 'schema', 'relations', 'metier', 'markdown', 'composants', 'actions', 'vues/taches', 'vues/ecosysteme',
  'vues/projets', 'vues/pilotage', 'vues/domaines', 'vues/chaires']) await import(`../hub/js/${m}.js`);
await import('./browser/hub-app-fixtures.js');
const H = globalThis.Hub;
const T = globalThis.TABLES_FICTIVES;
const db = { etat: { charge: true }, lignes: (k) => T[k] || [], parId: (k, id) => (T[k] || []).find((r) => r.id === id) || null,
  disponible: (k) => !!T[k], abonner() {} };
const ctx = { db, rel: H.relations.relier(db), now: Date.parse('2026-12-16T09:00:00Z') / 1000 };
const texte = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

// ---- Fonctions pures ----
const { montantEstime, totalMontants } = H.metier;
for (const v of [0, null, undefined, '', -5, NaN, '1000']) assert.equal(montantEstime({ Montant_estime: v }), null, 'non estimé : ' + v);
assert.equal(montantEstime({ Montant_estime: 1500 }), 1500);
assert.equal(montantEstime(null), null);
assert.deepEqual(totalMontants([{ Montant_estime: 0 }, { Montant_estime: 100 }, {}, { Montant_estime: 50 }]), { total: 150, nonEstimes: 2 });
assert.deepEqual(totalMontants([]), { total: 0, nonEstimes: 0 });
const ind = H.metier.indicateurs({ opportunites: T.opportunites }, ctx.now);
assert.equal(ind.opportunites.montantPipeline, 570000);
assert.equal(ind.opportunites.montantsNonEstimes, 3);

// ---- Rendu ----
const entonnoir = String(H.vues.projets.rendre(ctx, [], {}));
const cartes = [...entonnoir.matchAll(/<article class="carte-opp" data-route="projets\/opportunite\/(\d+)">(.*?)<\/article>/gs)]
  .map(([, id, c]) => [Number(id), [...c.matchAll(/<p class="meta">(.*?)<\/p>/gs)].map((m) => texte(m[1]))]);
const meta = Object.fromEntries(cartes.map(([id, m]) => [id, m[m.length - 1]]));
assert.equal(meta[1], 'Non estimé', 'montant 0 sans dispositif : pas de « · » orphelin');
assert.equal(meta[5], 'Non estimé');
assert.equal(meta[2], 'CIFRE · Non estimé', 'montant vide');
assert.match(meta[3], /^CIFRE · 120\s000\s€$/);
for (const [, m] of cartes) for (const l of m) assert.ok(!/^·|·$|0 €$/.test(l) || /\d\s0{3}\s€$/.test(l), 'méta propre : ' + l);
assert.ok(!/(^|[^\d\s])\s*0\s€/.test(texte(entonnoir)), 'jamais « 0 € »');
assert.match(texte(entonnoir), /570\s000\s€ montant estimé en cours hors 3 non estimés/);

assert.match(texte(H.vues.projets.rendre(ctx, ['opportunite', '1'], {})), /Non estimé montant estimé/);
assert.match(texte(H.vues.projets.rendre(ctx, ['opportunite', '4'], {})), /450\s000\s€ montant estimé/);
assert.match(texte(H.vues.pilotage.rendre(ctx)), /570\s000\s€ montant estimé en cours hors 3 non estimés/);
// Liste des opportunités d'une structure : pas de « 0 € », pas de séparateur orphelin.
const delta = String(H.vues.ecosysteme.rendre(ctx, ['structure', '5'], {}));
assert.ok(!/(^|[^\d\s])\s*0\s€/.test(texte(delta)) && !/· <\/span>|<span class="meta"> ·/.test(delta), 'fiche structure : aucun 0 € ni « · » orphelin');
assert.match(texte(delta), /Partenaire · 450\s000\s€/);
// Tout non estimé : le total le dit au lieu d'afficher 0 €.
const vides = H.ui.kpiMontants([{ Montant_estime: 0 }, {}], 'montant estimé en cours');
assert.equal(texte(vides), 'Non estimé montant estimé en cours hors 2 non estimés');
console.log('hub-montants : OK');
