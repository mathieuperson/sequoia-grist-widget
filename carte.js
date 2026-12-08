// Logique de l'onglet « Carte » d'espace.html : les structures sur une carte.
//
// Reprend de cartographie.html la lecture des coordonnées (colonnes
// retrouvées par leur nom, virgule décimale acceptée, 0/0 et valeurs hors
// bornes écartés) et y ajoute le filtrage sur les structures déjà
// normalisées par l'Espace. Leaflet, lui, reste dans espace.html.
//
// Fonctions pures uniquement — ni `grist`, ni DOM, ni Leaflet —, couvertes
// par tests/carte.test.mjs. Chargé après common.js (`normalizeKey`).

const CARTE_LAT = ['latitude', 'Latitude', 'lat', 'geo_latitude', 'lat_wgs84'];
const CARTE_LON = ['longitude', 'Longitude', 'lon', 'lng', 'long', 'geo_longitude', 'lon_wgs84'];

// La Bretagne, quand rien n'est encore placé.
const CARTE_CENTRE_DEFAUT = [48.1, -2.8];
const CARTE_ZOOM_DEFAUT = 7;

// Une coordonnée peut être un nombre ou un texte à virgule décimale (« 48,11 »).
function versNombre(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const t = v.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

// Les colonnes latitude / longitude parmi `colIds`, d'abord par nom exact,
// puis sans tenir compte de la casse ni des accents.
function colonnesGeo(colIds) {
  const ids = colIds || [];
  const trouver = (candidats) => candidats.find(c => ids.includes(c))
    || ids.find(id => candidats.some(c => normalizeKey(id) === normalizeKey(c))) || null;
  return { lat: trouver(CARTE_LAT), lon: trouver(CARTE_LON) };
}

// [lat, lon] si le point est plaçable, sinon null. 0/0 est presque toujours
// une cellule vide convertie en nombre, pas un point dans le golfe de Guinée.
function coordonnees(lat, lon) {
  const a = versNombre(lat), b = versNombre(lon);
  if (a === null || b === null) return null;
  if (a < -90 || a > 90 || b < -180 || b > 180) return null;
  if (a === 0 && b === 0) return null;
  return [a, b];
}

// Le filtre de l'onglet sur les structures de l'Espace (`name`, `type`,
// `categorie`, `taille`, `piliers`, `axes`, `activites`, `isTeam`, `isProspect`) :
//   - filtre : 'tous' | 'partenaires' (ni prospect ni équipe) | 'prospects' | 'equipes'
//   - type, categorie, taille : valeur exacte, '' pour toutes
//   - pilier, axe, activite : une valeur de la liste, '' pour toutes
//   - q : recherche dans le nom
function filtrerCarte(structures, f) {
  const o = f || {};
  const q = normalizeKey(o.q || '');
  return (structures || []).filter(s => {
    if (o.filtre === 'partenaires' && (s.isProspect || s.isTeam)) return false;
    if (o.filtre === 'prospects' && !s.isProspect) return false;
    if (o.filtre === 'equipes' && !s.isTeam) return false;
    if (o.type && s.type !== o.type) return false;
    if (o.categorie && s.categorie !== o.categorie) return false;
    if (o.taille && s.taille !== o.taille) return false;
    if (o.pilier && !(s.piliers || []).includes(o.pilier)) return false;
    if (o.axe && !(s.axes || []).includes(o.axe)) return false;
    if (o.activite && !(s.activites || []).includes(o.activite)) return false;
    if (q && !normalizeKey(s.name).includes(q)) return false;
    return true;
  });
}

// Répartition des structures selon une facette, pour la vue Statistiques.
// Une structure à plusieurs valeurs (plusieurs piliers) compte dans chacune :
// c'est un décompte par facette, pas une répartition qui somme au total.
// Au-delà de `max` valeurs, le reste est regroupé dans « Autres ».
function repartition(structures, valeursDe, max) {
  const n = max || 8;
  const compte = new Map();
  (structures || []).forEach(s => {
    const vals = (valeursDe(s) || []).filter(Boolean);
    if (!vals.length) { compte.set('Non renseigné', (compte.get('Non renseigné') || 0) + 1); return; }
    vals.forEach(v => compte.set(v, (compte.get(v) || 0) + 1));
  });
  let lignes = Array.from(compte.entries()).map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr'));
  if (lignes.length > n) {
    const reste = lignes.slice(n - 1).reduce((t, l) => t + l.count, 0);
    lignes = lignes.slice(0, n - 1).concat({ label: 'Autres', count: reste });
  }
  return lignes;
}

// Sépare ce qui se place de ce qui manque. `coordsDe(s)` rend [lat, lon] ou null.
function placer(structures, coordsDe) {
  const places = [], sansCoords = [];
  (structures || []).forEach(s => {
    const c = coordsDe(s);
    if (c) places.push({ s, coords: c }); else sansCoords.push(s);
  });
  return { places, sansCoords };
}

// L'emprise des points [[sud, ouest], [nord, est]], ou null s'il n'y en a pas.
function emprise(points) {
  if (!points || !points.length) return null;
  let s = 90, o = 180, n = -90, e = -180;
  points.forEach(([lat, lon]) => { s = Math.min(s, lat); n = Math.max(n, lat); o = Math.min(o, lon); e = Math.max(e, lon); });
  return [[s, o], [n, e]];
}

// Une signature des filtres : la carte se recadre quand elle change, et garde
// sinon le zoom choisi à la main (un nouveau rendu ne doit pas l'annuler).
function signatureFiltres(f) {
  const o = f || {};
  return [o.filtre || '', o.type || '', o.categorie || '', o.taille || '', o.pilier || '', o.axe || '', o.activite || '',
    normalizeKey(o.q || '')].join('|');
}

if (typeof window !== 'undefined') {
  window.carte = {
    CARTE_LAT, CARTE_LON, CARTE_CENTRE_DEFAUT, CARTE_ZOOM_DEFAUT,
    versNombre, colonnesGeo, coordonnees, filtrerCarte, repartition, placer, emprise, signatureFiltres
  };
}
