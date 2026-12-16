// Exécuter avec node tests/hub-indicateurs.test.mjs, sans connexion Grist.
// Indicateurs COPIL (cycle 2) : période choisie (30 j, trimestre, année civile,
// depuis le début), répartition par pilier avec « sans pilier », chiffres
// cliquables vers la liste exacte, tableau copiable en texte tabulé.
// Données FICTIVES uniquement.
import assert from 'node:assert/strict';
globalThis.window = globalThis;
for (const m of ['noyau', 'schema', 'relations', 'metier', 'markdown', 'composants', 'actions', 'vues/taches', 'vues/monespace',
  'vues/ecosysteme', 'vues/projets', 'vues/pilotage', 'vues/domaines', 'vues/chaires', 'vues/dossiers', 'vues/technologies', 'vues/wiki', 'app']) await import(`../hub/js/${m}.js`);
await import('./browser/hub-app-fixtures.js');
const H = globalThis.Hub;
const M = H.metier;
const J = 86400;
const now = Date.parse('2026-12-16T09:00:00Z') / 1000;
const iso = (s) => Date.parse(s) / 1000;
const jour = (s) => iso(s + 'T00:00:00Z');

// ---- Périodes : bornes en jours de Paris ----
assert.deepEqual(M.periode('annee', now), { cle: 'annee', label: 'Année 2026', debut: iso('2025-12-31T23:00:00Z'), fin: now });
assert.deepEqual(M.periode('trimestre', now), { cle: 'trimestre', label: 'T4 2026', debut: iso('2026-09-30T22:00:00Z'), fin: now });
assert.equal(M.periode('trimestre', iso('2026-05-02T10:00:00Z')).label, 'T2 2026');
assert.equal(M.periode('tout', now).debut, null);
assert.equal(M.periode('30j', now).debut, now - 30 * J);
assert.equal(M.periode('inconnue', now).cle, 'annee', 'défaut : année civile en cours');
assert.equal(M.periode(undefined, now).label, 'Année 2026');
// Année précédente : 1er janvier → 31 décembre 2025, à Paris.
const prec = M.periode('precedente', now);
assert.deepEqual([prec.label, prec.debut, prec.fin], ['Année 2025', iso('2024-12-31T23:00:00Z'), iso('2025-12-31T23:00:00Z') - 1]);
assert.ok(M.dansPeriode(iso('2025-12-31T22:59:00Z'), prec) && !M.dansPeriode(iso('2025-12-31T23:00:00Z'), prec), 'le 1er janvier 2026 à Paris n’est plus dans 2025');
assert.equal(H.formatDate(prec.fin, { utc: false }), '31/12/2025');
// Le 1er janvier à 0 h 30 à Paris (23 h 30 UTC la veille) est bien dans l'année.
assert.ok(M.dansPeriode(iso('2025-12-31T23:30:00Z'), M.periode('annee', now)));
assert.ok(!M.dansPeriode(iso('2025-12-31T22:30:00Z'), M.periode('annee', now)));
assert.ok(!M.dansPeriode(now + J, M.periode('tout', now)), 'un rendez-vous futur ne compte pas');
// Série : la somme des barres égale le nombre d'éléments de la période.
const dates = [jour('2024-03-02'), jour('2025-05-10'), jour('2026-01-01'), jour('2026-06-15'), jour('2026-12-01'), now - 3600, now + J];
for (const cle of ['30j', 'trimestre', 'annee', 'precedente', 'tout']) {
  const P = M.periode(cle, now);
  const s = M.seriePeriode(dates, P);
  assert.equal(s.serie.reduce((n, x) => n + x.valeur, 0), dates.filter((d) => M.dansPeriode(d, P)).length, cle + ' : somme des barres');
}
assert.deepEqual(M.seriePeriode(dates, M.periode('annee', now)).serie.map((x) => x.cle), Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`));
const tout = M.seriePeriode(dates, M.periode('tout', now));
assert.equal(tout.pas, 'annee', 'plus de 24 mois : une barre par année');
assert.deepEqual(tout.serie.map((x) => [x.cle, x.valeur]), [['2024', 1], ['2025', 1], ['2026', 4]]);
assert.deepEqual(M.seriePeriode(dates, prec).serie.map((x) => x.cle), Array.from({ length: 12 }, (_, i) => `2025-${String(i + 1).padStart(2, '0')}`));

// ---- Piliers ----
const themes = { 1: { Code: 'P1' }, 2: { Code: 'P2' }, 5: { Code: 'P2.1', Parent: 2 }, 9: { Code: 'X', Parent: 5 }, 7: { Code: 'Autre' } };
const parId = (id) => themes[id];
assert.deepEqual(M.piliers([5], parId), ['P2']);
assert.deepEqual(M.piliers([9], parId), ['P2'], 'thématique fine : on remonte les parents');
assert.deepEqual(M.piliers([7, 1, 5], parId), ['P1', 'P2']);
assert.deepEqual(M.piliers([], parId), []);
const rep = M.repartitionPiliers([{ t: [1] }, { t: [1, 5] }, { t: [] }], (o) => M.piliers(o.t, parId));
assert.deepEqual([rep.P1.length, rep.P2.length, rep.P3.length, rep.sans.length, rep.total, rep.multi], [2, 1, 0, 1, 3, 1]);

// ---- Écran, sur le banc fictif ----
const T = globalThis.TABLES_FICTIVES;
const db = { etat: { charge: true }, lignes: (k) => T[k] || [], parId: (k, id) => (T[k] || []).find((r) => r.id === id) || null,
  disponible: (k) => !!T[k], abonner() {} };
const ctx = { db, rel: H.relations.relier(db), now };
const lignes = (page) => {
  const ul = /<ul class="[^"]*" data-liste="[^"]+">(.*?)<\/ul>\s*<\/div><\/section>/s.exec(String(page));
  return ul ? (ul[1].match(/<li[\s>]/g) || []).length : 0;
};
const ouvrir = (route) => String(H.vues.pilotage.rendre(ctx, route.split('/').slice(1), {}));
for (const cle of ['30j', 'trimestre', 'annee', 'precedente', 'tout']) {
  const page = String(H.vues.pilotage.rendre(ctx, [], { periode: cle }));
  assert.match(page, new RegExp(`data-etat-periode="${cle}" aria-pressed="true"`), cle + ' : période choisie signalée');
  // Toutes les tuiles chiffrées ouvrent une liste qui a autant de lignes.
  const tuiles = [...page.matchAll(/<div class="kpi[^"]*"><a href="#\/(pilotage\/liste\/[^"]+)"><strong>(\d+)<\/strong>/g)];
  assert.equal(tuiles.length, 9, cle + ' : 9 tuiles chiffrées cliquables');
  for (const [, route, n] of tuiles) {
    assert.ok(route.endsWith('/' + cle), route + ' : la liste garde la période');
    assert.equal(lignes(ouvrir(route)), Number(n), route + ' : liste = tuile');
  }
  // Tableau des piliers : chaque case non nulle ouvre sa liste exacte ; le total aussi.
  const tableau = /<table class="tableau ind-piliers">(.*?)<\/table>/s.exec(page)[1];
  const cases = [...tableau.matchAll(/<a class="lien" href="#\/(pilotage\/liste\/[^"]+)">(\d+)<\/a>/g)];
  assert.ok(cases.length >= 3, cle + ' : des chiffres cliquables');
  for (const [, route, n] of cases) assert.equal(lignes(ouvrir(route)), Number(n), route + ' : case = liste');
  assert.match(tableau, /<span class="ind-sans">Sans pilier<\/span>/);
}
// Année 2026 : la tuile interactions égale la somme des barres de l'histogramme.
const annee = String(H.vues.pilotage.rendre(ctx, [], { periode: 'annee' }));
const tuileInter = Number(/href="#\/pilotage\/liste\/interactions\/annee"><strong>(\d+)<\/strong>/.exec(annee)[1]);
const barres = [...annee.matchAll(/<div class="colonne-h" title="[^"]*: (\d+)">/g)].reduce((n, m) => n + Number(m[1]), 0);
assert.equal(tuileInter, 2); assert.equal(barres, tuileInter, 'tuile = somme des barres');
assert.match(annee, /<b class="annee-h">2026<\/b>/, 'l’année est lisible sur l’histogramme');
assert.match(annee, /Sur la période · Année 2026 <small>du 01\/01\/2026 au 16\/12\/2026<\/small>/);
// Répartition (banc) : P1 1/1/0, P2 0/1/1, P3 1/1/0, sans pilier 3/0/1, total 5/3/2.
const calc = H.vues.outilsIndicateurs.calculer(ctx, 'annee');
assert.deepEqual(calc.colonnes.map((c) => ['P1', 'P2', 'P3', 'sans'].map((k) => c.rep[k].length).concat(c.rep.total)), [[1, 0, 1, 3, 5], [1, 1, 1, 0, 3], [0, 1, 0, 1, 2]]);
// Interaction sans pilier propre : celui de son projet (CIFRE en P2.1).
assert.ok(calc.colonnes[2].rep.P2.some((i) => i.id === 1));
// Le rendez-vous planifié en janvier 2027 n'est compté nulle part.
assert.ok(!calc.interactions.some((i) => i.id === 10));
// CIFRE et chaires en cours.
assert.equal(calc.parCle.cifre.items.length, 1); assert.equal(calc.parCle.chaires.items.length, 1);
// Structures partenaires rencontrées : côté partenaire seulement (pas l'équipe du Cluster).
assert.deepEqual(calc.parCle.structures.items.map((x) => x.structure.id).sort(), [4, 5]);

// ---- Liste d'une case : titre, période, retour vers Indicateurs ----
const liste = ouvrir('pilotage/liste/interactions.P2/annee');
assert.match(liste, /<nav class="ariane"[^>]*><ol><li><a class="lien" href="#\/activites">Pilotage<\/a><\/li><li><a class="lien" href="#\/pilotage">Indicateurs<\/a><\/li>/);
assert.match(liste, /<h2>Interactions · P2 · IA, cybersécurité et défense <span class="compte">1<\/span><\/h2>/);
assert.match(liste, /Période : Année 2026/);
// Écran ouvert sans choix : année civile en cours ; libellé du total identique à la copie.
const defaut = String(H.vues.pilotage.rendre(ctx, [], {}));
assert.match(defaut, /data-etat-periode="annee" aria-pressed="true"/);
assert.match(defaut, /<tfoot><tr><th scope="row">Total \(éléments distincts\)<\/th>/);
assert.match(String(H.vues.pilotage.rendre(ctx, [], {})), /data-etat-periode="precedente" aria-pressed="false">Année précédente</);
// Année précédente sur le banc (daté de 2026) : 0 interaction, histogramme 2025 vide, copie « Année 2025 ».
const calcPrec = H.vues.outilsIndicateurs.calculer(ctx, 'precedente');
assert.equal(calcPrec.parCle.interactions.items.length, 0);
assert.match(H.vues.outilsIndicateurs.texteTableau(ctx, calcPrec), /^Indicateurs SequoIA Hub\nPériode\tAnnée 2025 \(du 01\/01\/2025 au 31\/12\/2025\)/);
assert.match(ouvrir('pilotage/liste/inconnue/annee'), /Cet indicateur n’existe pas/);
assert.deepEqual(H.navigation.parent(ctx, { espace: 'pilotage', params: ['liste', 'interactions', 'annee'] }, null), ['pilotage', 'Indicateurs']);

// ---- Copie : texte tabulé, une ligne par indicateur, période et date ----
const tsv = H.vues.outilsIndicateurs.texteTableau(ctx, calc).split('\n');
assert.equal(tsv[0], 'Indicateurs SequoIA Hub');
assert.equal(tsv[1], 'Période\tAnnée 2026 (du 01/01/2026 au 16/12/2026)');
assert.match(tsv[2], /^Calculé le\t16\/12\/2026 10:00$/);
assert.equal(tsv[4], 'Indicateur\tValeur\tPériode\tCalculé le');
assert.equal(tsv[5], 'Interactions\t2\tAnnée 2026\t16/12/2026 10:00');
assert.ok(tsv.includes('Opportunités actives\t5\tau 16/12/2026\t16/12/2026 10:00'));
assert.ok(tsv.includes('Montant estimé en cours (€) hors 3 non estimés\t570000\tau 16/12/2026\t16/12/2026 10:00'));
assert.ok(tsv.includes('Pilier\tOpportunités actives\tProjets actifs\tInteractions · Année 2026'));
assert.ok(tsv.includes('Sans pilier\t3\t0\t1'));
assert.ok(tsv.includes('Total (éléments distincts)\t5\t3\t2'));
for (const l of tsv.filter(Boolean)) assert.ok(!/[\r]/.test(l) && l.split('\t').length <= 4, 'ligne propre : ' + l);
console.log('hub-indicateurs : OK');
