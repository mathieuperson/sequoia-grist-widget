// Tests des fonctions pures de carte.js (onglet Carte de l'Espace).
import fs from 'node:fs';
import vm from 'node:vm';

const src = ['../common.js', '../carte.js']
  .map(f => fs.readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
const sandbox = { console, window: {}, document: undefined };
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const k = sandbox.window.carte;

let pass = 0, fail = 0;
function eq(actual, expected, label) {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a === b) pass++;
  else { fail++; console.log(`FAIL  ${label}\n      got:      ${a}\n      expected: ${b}`); }
}

// ---- Nombres et colonnes ----
eq(k.versNombre(48.1), 48.1, 'versNombre: nombre');
eq(k.versNombre(' 48,1086 '), 48.1086, 'versNombre: virgule décimale');
eq(k.versNombre(''), null, 'versNombre: vide');
eq(k.versNombre('abc'), null, 'versNombre: texte');
eq(k.versNombre(null), null, 'versNombre: null');
eq(k.colonnesGeo(['nom_acteur', 'latitude', 'longitude']), { lat: 'latitude', lon: 'longitude' }, 'colonnesGeo: noms du document');
eq(k.colonnesGeo(['Nom', 'LAT', 'Lng']), { lat: 'LAT', lon: 'Lng' }, 'colonnesGeo: casse indifférente');
eq(k.colonnesGeo(['Nom']), { lat: null, lon: null }, 'colonnesGeo: absentes');

// ---- Coordonnées ----
eq(k.coordonnees(48.11, -1.67), [48.11, -1.67], 'coordonnees: point valide');
eq(k.coordonnees('47,87', '-3,54'), [47.87, -3.54], 'coordonnees: texte');
eq(k.coordonnees(0, 0), null, 'coordonnees: 0/0 écarté');
eq(k.coordonnees(120, 3), null, 'coordonnees: hors bornes');
eq(k.coordonnees(null, -1.6), null, 'coordonnees: incomplètes');

// ---- Filtres ----
const S = [
  { id: 1, name: 'Exail', type: 'Economique', piliers: ['IA & environnement'], isTeam: false, isProspect: true },
  { id: 2, name: 'Orange', type: 'Economique', piliers: ['IA & sécurité'], isTeam: false, isProspect: false },
  { id: 3, name: 'COMBO', type: 'Recherche', piliers: [], isTeam: true, isProspect: false },
  { id: 4, name: 'Cédre', type: 'Association', piliers: ['IA & environnement'], isTeam: false, isProspect: false }
];
eq(k.filtrerCarte(S, { filtre: 'tous' }).map(s => s.id), [1, 2, 3, 4], 'filtrerCarte: tous');
eq(k.filtrerCarte(S, { filtre: 'partenaires' }).map(s => s.id), [2, 4], 'filtrerCarte: ni prospect ni équipe');
eq(k.filtrerCarte(S, { filtre: 'prospects' }).map(s => s.id), [1], 'filtrerCarte: prospects');
eq(k.filtrerCarte(S, { filtre: 'equipes' }).map(s => s.id), [3], 'filtrerCarte: équipes');
eq(k.filtrerCarte(S, { type: 'Economique' }).map(s => s.id), [1, 2], 'filtrerCarte: type');
eq(k.filtrerCarte(S, { pilier: 'IA & environnement' }).map(s => s.id), [1, 4], 'filtrerCarte: pilier');
eq(k.filtrerCarte(S, { q: 'cedre' }).map(s => s.id), [4], 'filtrerCarte: recherche sans accent');
const S2 = S.map((s, i) => Object.assign({ categorie: i === 0 ? 'Prospect' : 'Partenaire', taille: i < 2 ? 'Grand groupe' : '', axes: i === 3 ? ['Océan'] : [], activites: i < 2 ? ['Défense', 'Télécoms'] : [] }, s));
eq(k.filtrerCarte(S2, { categorie: 'Partenaire', taille: 'Grand groupe' }).map(s => s.id), [2], 'filtrerCarte: catégorie et taille');
eq(k.filtrerCarte(S2, { axe: 'Océan' }).map(s => s.id), [4], 'filtrerCarte: axe');
eq(k.filtrerCarte(S2, { activite: 'Défense' }).map(s => s.id), [1, 2], 'filtrerCarte: activité (liste)');
eq(k.repartition(S2, s => s.piliers), [{ label: 'IA & environnement', count: 2 }, { label: 'IA & sécurité', count: 1 }, { label: 'Non renseigné', count: 1 }], 'repartition: une structure par pilier, non renseigné compté');
eq(k.repartition(S2, s => [s.name], 3).map(l => l.label), ['Cédre', 'COMBO', 'Autres'], 'repartition: au-delà du maximum, « Autres »');

// ---- Placement et emprise ----
const coords = { 1: [48.36, -4.55], 2: [48.11, -1.67] };
const p = k.placer(S, s => coords[s.id] || null);
eq([p.places.map(x => x.s.id), p.sansCoords.map(s => s.id)], [[1, 2], [3, 4]], 'placer: placés / sans coordonnées');
eq(k.emprise([[48.36, -4.55], [48.11, -1.67]]), [[48.11, -4.55], [48.36, -1.67]], 'emprise');
eq(k.emprise([]), null, 'emprise: vide');
eq(k.signatureFiltres({ filtre: 'tous', q: 'Cèdre' }) === k.signatureFiltres({ filtre: 'tous', q: 'cedre' }), true, 'signatureFiltres: recherche normalisée');
eq(k.signatureFiltres({ filtre: 'tous' }) === k.signatureFiltres({ filtre: 'prospects' }), false, 'signatureFiltres: change avec le filtre');

console.log(`\n${pass} passed, ${fail} failed (carte)`);
process.exit(fail ? 1 : 0);
