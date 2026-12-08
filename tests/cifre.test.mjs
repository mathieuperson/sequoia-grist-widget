// Tests des fonctions pures de cifre.js (onglet CIFRE de l'Espace).
import fs from 'node:fs';
import vm from 'node:vm';

const src = ['../common.js', '../cifre.js']
  .map(f => fs.readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
const sandbox = { console, window: {}, document: undefined };
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const c = sandbox.window.cifre;

let pass = 0, fail = 0;
function eq(actual, expected, label) {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a === b) pass++;
  else { fail++; console.log(`FAIL  ${label}\n      got:      ${a}\n      expected: ${b}`); }
}
const D = (y, m, d) => Date.UTC(y, m - 1, d) / 1000;
// Minuit heure de Paris, tel qu'une colonne DateTime:Europe/Paris le stocke.
const PARIS = (y, m, d) => D(y, m, d) - (m >= 4 && m <= 10 ? 7200 : 3600);

// ---- Années ----
eq(c.anneeThese(D(2024, 9, 1)), 2024, 'anneeThese: date Grist');
eq(c.anneeThese(2022), 2022, 'anneeThese: année saisie telle quelle (pas 1970)');
eq(c.anneeThese(PARIS(2023, 1, 1)), 2023, 'anneeThese: 1er janvier à minuit Paris reste dans son année');
eq(c.anneeThese(null), null, 'anneeThese: vide');
eq(c.anneeThese(''), null, 'anneeThese: chaîne vide');

// ---- Est-ce une CIFRE ? ----
eq(c.estCifre('CIFRE', true), true, 'estCifre: valeur CIFRE');
eq(c.estCifre(' cifre ', true), true, 'estCifre: espaces insécables ignorés');
eq(c.estCifre('CIFRE + ANR', true), false, 'estCifre: valeur combinée = autre choix');
eq(c.estCifre('Contrat doctoral', true), false, 'estCifre: autre financement');
eq(c.estCifre('', true), false, 'estCifre: vide = pas CIFRE quand la colonne existe');
eq(c.estCifre('Oui', true), true, 'estCifre: oui');
eq(c.estCifre('non', true), false, 'estCifre: non');
eq(c.estCifre(true, true), true, 'estCifre: booléen vrai');
eq(c.estCifre('', false), true, 'estCifre: sans colonne, tout compte');

// ---- Montants ----
const t1 = c.calculerThese({ DateDebut: D(2024, 9, 1) }, c.CIFRE_DEFAUTS);
eq(t1.montantTotal, 200000, 'calculerThese: 200 k€ par défaut');
eq(Object.keys(t1.parAnnee), ['2024', '2025', '2026'], 'calculerThese: 3 années');
eq(Math.round(t1.parAnnee[2024].monetaire), 53333, 'calculerThese: 160 k€ monétaire / 3');
eq(Math.round(t1.parAnnee[2024].inKind), 13333, 'calculerThese: 40 k€ in-kind / 3');
const t2 = c.calculerThese({ DateDebut: 2025, DureeAnnees: 4, MontantTotal: 240000 }, c.CIFRE_DEFAUTS);
eq([t2.montantTotal, Object.keys(t2.parAnnee).length, t2.parAnnee[2025].monetaire + t2.parAnnee[2025].inKind], [240000, 4, 60000],
  'calculerThese: durée et montant propres à la thèse');
eq(c.calculerThese({}, {}).parAnnee, {}, 'calculerThese: sans date, pas de répartition');

// ---- Enrichissement ----
const theses = [
  { id: 1, Universite: 'Université de Rennes', Entreprise: 'Orange', DateDebut: D(2024, 9, 1), EstCIFRE: 'CIFRE', Laboratoire: 'IRISA' },
  { id: 2, Universite: 'Université de Rennes', Entreprise: 'Orange', DateDebut: D(2025, 9, 1), EstCIFRE: 'CIFRE', Laboratoire: 'IRISA' },
  { id: 3, Universite: 'UBO', Entreprise: 'Exail', DateDebut: D(2025, 1, 1), EstCIFRE: 'CIFRE', Laboratoire: 'Lab-STICC' },
  { id: 4, Universite: 'UBO', Entreprise: '', DateDebut: null, EstCIFRE: 'CIFRE', Laboratoire: '' },
  { id: 5, Universite: 'UBO', Entreprise: 'Thales', DateDebut: D(2023, 1, 1), EstCIFRE: 'Contrat doctoral' },
  { id: 6, Universite: 'UBO', Entreprise: 'Thales', DateDebut: D(2023, 1, 1), EstCIFRE: '' }
];
const en = c.enrichirTheses(theses, true, c.CIFRE_DEFAUTS);
eq(en.lignes.length, 4, 'enrichirTheses: 4 CIFRE sur 6');
eq(en.sansDate, 1, 'enrichirTheses: une thèse sans date');
eq(en.exclues, [['(vide)', 1], ['Contrat doctoral', 1]], 'enrichirTheses: valeurs écartées comptées');
eq(en.lignes[3].entreprise, 'Non renseigné', 'enrichirTheses: entreprise vide = Non renseigné');
eq(c.enrichirTheses(theses, false, {}).lignes.length, 6, 'enrichirTheses: sans colonne de financement, tout compte');

// ---- Filtres ----
eq(c.filtrerTheses(en.lignes, { universite: 'UBO' }).map(l => l.id), [3, 4], 'filtrerTheses: université');
eq(c.filtrerTheses(en.lignes, { annee: '2025' }).map(l => l.id), [2, 3], 'filtrerTheses: année de début');
eq(c.filtrerTheses(en.lignes, { entreprise: 'Orange', laboratoire: 'IRISA' }).length, 2, 'filtrerTheses: cumul');
eq(c.filtrerTheses(en.lignes, {}).length, 4, 'filtrerTheses: aucun filtre');
eq(c.filtrerTheses(en.lignes, { universite: ['UBO', 'Université de Rennes'], annee: ['2025'] }).map(l => l.id), [2, 3], 'filtrerTheses: choix multiples');
eq(c.filtrerTheses(en.lignes, { entreprise: [] }).length, 4, 'filtrerTheses: liste vide = toutes');
const vf = c.valeursFiltres(en.lignes);
eq(vf.universite, ['UBO', 'Université de Rennes'], 'valeursFiltres: universités triées');
eq(vf.annee, ['2024', '2025'], 'valeursFiltres: années sans les thèses non datées');

// ---- Pivot ----
const pv = c.pivotCifre(en.lignes);
eq([pv.totalNb, pv.totalMontant, pv.sansDate, pv.nbEntreprises], [4, 800000, 1, 2], 'pivotCifre: totaux');
eq(pv.groupList.map(g => g.universite), ['UBO', 'Université de Rennes'], 'pivotCifre: établissements triés');
const orange = pv.groupList[1].rows[0];
eq([orange.entreprise, orange.nb, orange.montantTotal], ['Orange', 2, 400000], 'pivotCifre: Orange 2 thèses');
eq(pv.years, [2024, 2025, 2026, 2027], 'pivotCifre: années couvertes');
eq(Math.round(pv.totauxAnnee[2025].monetaire + pv.totauxAnnee[2025].inKind), Math.round(200000 / 3 * 3), 'pivotCifre: total 2025 (3 thèses actives)');

// ---- Séries ----
const s0 = c.seriesCifre(en.lignes, pv.years, 'aucun', 'montant');
eq([s0.empile, s0.series.map(s => s.label)], [true, ['Monétaire', 'In-kind']], 'seriesCifre: montant empilé');
const s1 = c.seriesCifre(en.lignes, pv.years, 'aucun', 'nombre');
eq(s1.series[0].values, [1, 3, 3, 2], 'seriesCifre: thèses actives par année');
const s2 = c.seriesCifre(en.lignes, pv.years, 'entreprise', 'nombre');
eq(s2.series.map(s => s.label), ['Orange', 'Exail', 'Non renseigné'], 'seriesCifre: groupé par entreprise');

// ---- Formats et SVG ----
eq(c.formatKEuros(200000).replace(/\s/g, ' '), '200 k€', 'formatKEuros');
eq(c.niceCeil(730000), 1000000, 'niceCeil');
const svg = c.svgBarres(pv.years.map(String), s0.series, { empile: true, formatValue: c.formatKEuros });
eq(svg.startsWith('<svg') && (svg.match(/<path class="cf-bar"/g) || []).length === 8, true, 'svgBarres: 4 années × 2 séries');
eq(svg.includes('<title>Monétaire · 2025'), true, 'svgBarres: infobulle native');
eq(c.svgBarres([], s0.series, {}), '', 'svgBarres: rien à tracer');

// ---- CSV ----
const csv = c.csvCifre(pv).split('\r\n');
eq(csv[0].split(';').slice(0, 5), ['Établissement', 'Entreprise', 'Nbre de CIFRE', 'Montant total', '2024 monétaire'], 'csvCifre: en-tête');
eq(csv.length, 4, 'csvCifre: une ligne par couple établissement / entreprise');

console.log(`\n${pass} passed, ${fail} failed (cifre)`);
process.exit(fail ? 1 : 0);
