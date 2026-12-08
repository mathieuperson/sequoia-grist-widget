// Logique de l'onglet « CIFRE » d'espace.html : financement des thèses CIFRE.
//
// Reprend les calculs de cifre-financement.html (montant par thèse réparti
// sur ses années, pivot Établissement > Entreprise, séries du graphique),
// mais sur des thèses dont les colonnes sont retrouvées par leur nom plutôt
// qu'associées à la main : l'Espace est posé sur la table Structures et lit
// la table des thèses par docApi.
//
// Fonctions pures uniquement — ni `grist` ni DOM —, couvertes par
// tests/cifre.test.mjs. Chargé après common.js (`formatValue`,
// `gristDateToInputValue`, `escapeHtml`, `normalizeKey`).

// Convention CIFRE : 200 k€ sur 3 ans = 120 k€ de salaire doctorant + 40 k€
// de contrat de recherche (monétaire) + 40 k€ d'encadrement entreprise
// (in-kind), répartis à parts égales sur les années de la thèse.
const CIFRE_DEFAUTS = {
  montantDoctorant: 120000,
  montantContrat: 40000,
  montantEncadrant: 40000,
  dureeAnnees: 3
};

// Les colonnes de la table des thèses, retrouvées par leur nom. Les premiers
// candidats sont ceux du document SequoIA (export de l'école doctorale),
// les suivants ceux du widget cifre-financement.html.
const CIFRE_TABLES = ['Theses', 'Thèses', 'These', 'Thèse', 'Doctorants'];
const CIFRE_ROLES = {
  Universite: ['Lieu_de_these', 'Universite', 'Université', 'Etablissement', 'Établissement'],
  Entreprise: ['Financement_Doctorant', 'Entreprise', 'Entreprise_partenaire', 'Financeur'],
  DateDebut: ['Date_de_debut_de_la_these', 'DateDebut', 'Date_debut', 'Date de début', 'Annee_debut'],
  EstCIFRE: ['Type_de_financement', 'EstCIFRE', 'Financement_CIFRE', 'CIFRE'],
  Laboratoire: ['Reference', 'Laboratoire', 'Equipe', 'Equipes', 'Équipe'],
  DureeAnnees: ['DureeAnnees', 'Duree_annees', 'Durée'],
  MontantTotal: ['MontantTotal', 'Montant_total']
};

const CIFRE_NON_RENSEIGNE = 'Non renseigné';

// Une « Date de début » peut être une vraie date Grist (secondes depuis 1970)
// ou une année saisie telle quelle (2022). Lue comme des secondes, 2022
// tomberait en 1970 : une valeur plausible d'année est donc prise telle quelle.
//
// Une colonne DateTime (fuseau Europe/Paris dans le document) stocke minuit
// heure de Paris, soit 22 h ou 23 h UTC la veille : une thèse commencée le
// 1er janvier tomberait l'année d'avant. Décaler de 12 h avant de lire
// l'année ramène au bon jour pour tout fuseau à ±12 h, sans rien changer
// pour une colonne Date (minuit UTC).
function anneeThese(valeur) {
  if (valeur === null || valeur === undefined || valeur === '') return null;
  if (typeof valeur === 'number' && valeur >= 1900 && valeur <= 2100) return Math.trunc(valeur);
  if (typeof valeur === 'number') {
    const d = new Date((valeur + 43200) * 1000);
    return isNaN(d.getTime()) ? null : d.getUTCFullYear();
  }
  const iso = gristDateToInputValue(valeur);
  return iso ? Number(iso.slice(0, 4)) : null;
}

// La colonne de financement est soit un vrai oui/non, soit (cas du document)
// une catégorie « Type de financement » dont CIFRE n'est qu'une valeur parmi
// d'autres. Une valeur combinée (« CIFRE + ANR ») est un autre choix et ne
// compte pas — comme le filtre de colonne de Grist. Sans colonne de
// financement, la table est supposée ne contenir que des CIFRE.
const CIFRE_NEGATIFS = ['non', 'no', 'false', '0', 'ko', 'faux'];
const CIFRE_POSITIFS = ['oui', 'yes', 'true', '1', 'ok', 'vrai'];
const CIFRE_ALIAS = [];
function estCifre(valeur, colonneConnue) {
  if (!colonneConnue) return true;
  if (valeur === true) return true;
  if (valeur === false) return false;
  // Espaces insécables et de largeur nulle (copier-coller depuis Excel).
  const brut = String(formatValue(valeur) || '').replace(/[ ​]/g, ' ').trim();
  if (!brut) return false;
  const v = brut.toLowerCase();
  if (CIFRE_NEGATIFS.includes(v)) return false;
  if (CIFRE_POSITIFS.includes(v)) return true;
  return v === 'cifre' || CIFRE_ALIAS.includes(v);
}

// Montant d'une thèse et sa répartition monétaire / in-kind par année.
function calculerThese(t, cfg) {
  const c = Object.assign({}, CIFRE_DEFAUTS, cfg || {});
  const duree = Number(t.DureeAnnees) > 0 ? Number(t.DureeAnnees) : c.dureeAnnees;
  const totalDefaut = c.montantDoctorant + c.montantContrat + c.montantEncadrant;
  const ratioMonetaire = totalDefaut > 0 ? (c.montantDoctorant + c.montantContrat) / totalDefaut : 0;
  const montantTotal = Number(t.MontantTotal) > 0 ? Number(t.MontantTotal) : totalDefaut;
  const monetaire = montantTotal * ratioMonetaire;
  const inKind = montantTotal - monetaire;
  const anneeDebut = anneeThese(t.DateDebut);
  const parAnnee = {};
  if (anneeDebut !== null && duree > 0) {
    for (let i = 0; i < duree; i++) parAnnee[anneeDebut + i] = { monetaire: monetaire / duree, inKind: inKind / duree };
  }
  return { montantTotal, anneeDebut, parAnnee };
}

// Une ligne calculée par thèse CIFRE : l'entrée commune du tableau, du
// graphique et des filtres, pour qu'ils comptent toujours la même chose.
// Les thèses écartées sont comptées par valeur de financement, pour qu'une
// valeur qui aurait dû compter (libellé inattendu) se voie sans redéployer.
function enrichirTheses(theses, colonneFinancement, cfg) {
  const lignes = [];
  const exclues = new Map();
  const texte = (v) => String(formatValue(v) || '').trim() || CIFRE_NON_RENSEIGNE;
  (theses || []).forEach(t => {
    if (!estCifre(t.EstCIFRE, colonneFinancement)) {
      const cle = String(formatValue(t.EstCIFRE) || '').trim() || '(vide)';
      exclues.set(cle, (exclues.get(cle) || 0) + 1);
      return;
    }
    const r = calculerThese(t, cfg);
    lignes.push({
      id: t.id,
      universite: texte(t.Universite),
      entreprise: texte(t.Entreprise),
      laboratoire: texte(t.Laboratoire),
      montantTotal: r.montantTotal,
      anneeDebut: r.anneeDebut,
      parAnnee: r.parAnnee
    });
  });
  return {
    lignes,
    sansDate: lignes.filter(l => l.anneeDebut === null).length,
    exclues: Array.from(exclues.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
  };
}

// Filtres de l'onglet : par dimension, une liste de valeurs retenues (ou une
// seule valeur) ; vide pour « toutes ».
function filtrerTheses(lignes, f) {
  const filtres = f || {};
  const garde = (cle, valeur) => {
    const v = filtres[cle];
    if (Array.isArray(v)) return !v.length || v.includes(String(valeur));
    return !v || String(v) === String(valeur);
  };
  return (lignes || []).filter(l =>
    garde('universite', l.universite) && garde('entreprise', l.entreprise) &&
    garde('laboratoire', l.laboratoire) && garde('annee', l.anneeDebut));
}

// Les valeurs proposées par chaque filtre : celles des thèses CIFRE, triées.
function valeursFiltres(lignes) {
  const tri = (arr) => Array.from(new Set(arr)).sort((a, b) => String(a).localeCompare(String(b), 'fr'));
  return {
    universite: tri(lignes.map(l => l.universite)),
    entreprise: tri(lignes.map(l => l.entreprise)),
    laboratoire: tri(lignes.map(l => l.laboratoire)),
    annee: Array.from(new Set(lignes.map(l => l.anneeDebut).filter(a => a !== null))).sort((a, b) => a - b).map(String)
  };
}

// Pivot Établissement > Entreprise : nombre de thèses, montant, et répartition
// monétaire / in-kind par année.
function pivotCifre(lignes) {
  const groupes = new Map();
  const annees = new Set();
  let totalNb = 0, totalMontant = 0;
  lignes.forEach(l => {
    totalNb++;
    totalMontant += l.montantTotal;
    if (!groupes.has(l.universite)) groupes.set(l.universite, new Map());
    const parEnt = groupes.get(l.universite);
    if (!parEnt.has(l.entreprise)) parEnt.set(l.entreprise, { nb: 0, montantTotal: 0, parAnnee: {} });
    const agg = parEnt.get(l.entreprise);
    agg.nb++;
    agg.montantTotal += l.montantTotal;
    Object.keys(l.parAnnee).forEach(a => {
      annees.add(Number(a));
      if (!agg.parAnnee[a]) agg.parAnnee[a] = { monetaire: 0, inKind: 0 };
      agg.parAnnee[a].monetaire += l.parAnnee[a].monetaire;
      agg.parAnnee[a].inKind += l.parAnnee[a].inKind;
    });
  });
  const groupList = Array.from(groupes.entries())
    .map(([universite, parEnt]) => ({
      universite,
      rows: Array.from(parEnt.entries()).map(([entreprise, agg]) => Object.assign({ entreprise }, agg))
        .sort((a, b) => b.montantTotal - a.montantTotal)
    }))
    .sort((a, b) => a.universite.localeCompare(b.universite, 'fr'));
  const years = Array.from(annees).sort((a, b) => a - b);
  const totauxAnnee = {};
  years.forEach(y => { totauxAnnee[y] = { monetaire: 0, inKind: 0 }; });
  groupList.forEach(g => g.rows.forEach(r => years.forEach(y => {
    if (r.parAnnee[y]) { totauxAnnee[y].monetaire += r.parAnnee[y].monetaire; totauxAnnee[y].inKind += r.parAnnee[y].inKind; }
  })));
  return {
    groupList, years, totalNb, totalMontant, totauxAnnee,
    sansDate: lignes.filter(l => l.anneeDebut === null).length,
    nbEntreprises: new Set(lignes.map(l => l.entreprise).filter(e => e !== CIFRE_NON_RENSEIGNE)).size
  };
}

// ---------------------------------------------------------------------
// Graphique : barres par année
// ---------------------------------------------------------------------
// Palette catégorielle validée (voisines distinguables en vision altérée) ;
// « Autres » n'est pas une identité, il prend un gris.
const CIFRE_PALETTE = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300'];
const CIFRE_GRIS = '#898781';
const CIFRE_TOP = 6;

function sommePar(arr, fn) { return arr.reduce((s, x) => s + fn(x), 0); }

// `groupe` : 'aucun' | 'universite' | 'entreprise' | 'laboratoire' ;
// `mesure` : 'montant' | 'nombre'. Sans groupement, le montant s'empile en
// monétaire + in-kind ; avec, une barre par catégorie (6 premières + Autres).
function seriesCifre(lignes, annees, groupe, mesure) {
  const valeurAnnee = (l, y) => (l.parAnnee[y] ? l.parAnnee[y].monetaire + l.parAnnee[y].inKind : 0);
  if (!groupe || groupe === 'aucun') {
    if (mesure === 'montant') {
      return {
        empile: true,
        series: [
          { label: 'Monétaire', color: CIFRE_PALETTE[0], values: annees.map(y => sommePar(lignes, l => (l.parAnnee[y] ? l.parAnnee[y].monetaire : 0))) },
          { label: 'In-kind', color: CIFRE_PALETTE[1], values: annees.map(y => sommePar(lignes, l => (l.parAnnee[y] ? l.parAnnee[y].inKind : 0))) }
        ]
      };
    }
    return { empile: false, series: [{ label: 'CIFRE actives', color: CIFRE_PALETTE[0], values: annees.map(y => lignes.filter(l => l.parAnnee[y]).length) }] };
  }
  const totaux = new Map();
  lignes.forEach(l => totaux.set(l[groupe], (totaux.get(l[groupe]) || 0) + l.montantTotal));
  const top = Array.from(totaux.entries()).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'fr'))
    .slice(0, CIFRE_TOP).map(([k]) => k);
  const topSet = new Set(top);
  const categories = lignes.some(l => !topSet.has(l[groupe])) ? top.concat('Autres') : top;
  return {
    empile: false,
    series: categories.map((cat, i) => {
      const lesLignes = lignes.filter(l => (topSet.has(l[groupe]) ? l[groupe] : 'Autres') === cat);
      return {
        label: cat,
        color: cat === 'Autres' ? CIFRE_GRIS : CIFRE_PALETTE[i],
        values: annees.map(y => (mesure === 'montant' ? sommePar(lesLignes, l => valeurAnnee(l, y)) : lesLignes.filter(l => l.parAnnee[y]).length))
      };
    })
  };
}

// Montants affichés en k€ arrondis : plus lisibles sur un tableau chargé.
// L'export CSV, lui, garde les euros.
function formatKEuros(v) {
  if (v === null || v === undefined || v === '') return '';
  return Math.round(Number(v) / 1000).toLocaleString('fr-FR') + ' k€';
}

function niceCeil(v) {
  if (v <= 0) return 1;
  const base = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / base;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * base;
}

// Barre à sommet arrondi et base droite.
function cheminBarre(x, yTop, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h));
  const yBas = yTop + h;
  if (rr === 0) return 'M' + x + ',' + yBas + ' L' + x + ',' + yTop + ' L' + (x + w) + ',' + yTop + ' L' + (x + w) + ',' + yBas + ' Z';
  return 'M' + x + ',' + yBas + ' L' + x + ',' + (yTop + rr) + ' Q' + x + ',' + yTop + ' ' + (x + rr) + ',' + yTop +
    ' L' + (x + w - rr) + ',' + yTop + ' Q' + (x + w) + ',' + yTop + ' ' + (x + w) + ',' + (yTop + rr) + ' L' + (x + w) + ',' + yBas + ' Z';
}

// Le graphique en SVG (chaîne). Chaque barre porte un <title> : l'infobulle
// native suffit, sans écouteur à rebrancher à chaque rendu.
function svgBarres(categories, series, opts) {
  const o = opts || {};
  const empile = !!o.empile;
  const fmt = o.formatValue || (v => String(Math.round(v)));
  const largeur = Math.max(o.largeur || 760, 480);
  const hauteur = o.hauteur || 300;
  const m = { top: empile ? 26 : 12, right: 16, bottom: 30, left: 68 };
  const pw = largeur - m.left - m.right;
  const ph = hauteur - m.top - m.bottom;
  if (!categories.length || !series.length) return '';
  const max = empile
    ? Math.max(1, ...categories.map((_, ci) => series.reduce((s, se) => s + se.values[ci], 0)))
    : Math.max(1, ...series.flatMap(se => se.values));
  const haut = niceCeil(max);
  const yDe = (v) => ph - (v / haut) * ph;
  const r2 = (n) => Math.round(n * 100) / 100;
  let svg = '<svg class="cf-svg" viewBox="0 0 ' + largeur + ' ' + hauteur + '" width="100%" role="img" aria-label="' + escapeHtml(o.titre || 'Graphique') + '">' +
    '<g transform="translate(' + m.left + ',' + m.top + ')">';
  for (let i = 0; i <= 4; i++) {
    const v = (haut / 4) * i;
    const y = r2(yDe(v));
    svg += '<line x1="0" y1="' + y + '" x2="' + pw + '" y2="' + y + '" stroke="#e1e0d9" stroke-width="1"/>' +
      '<text x="-8" y="' + (y + 3) + '" text-anchor="end" font-size="11" fill="#898781">' + escapeHtml(fmt(v)) + '</text>';
  }
  const bande = pw / categories.length;
  const marge = bande * 0.14;
  const interieur = bande - marge * 2;
  const ecart = 2;
  const bw = empile ? Math.min(24, interieur) : Math.min(24, (interieur - ecart * (series.length - 1)) / Math.max(1, series.length));
  categories.forEach((cat, ci) => {
    const largeurGroupe = empile ? bw : bw * series.length + ecart * (series.length - 1);
    const gx = ci * bande + marge + (interieur - largeurGroupe) / 2;
    const barre = (x, yTop, h, se, v) => '<path class="cf-bar" d="' + cheminBarre(r2(x), r2(yTop), r2(bw), r2(h), 4) + '" fill="' + se.color + '">' +
      '<title>' + escapeHtml((series.length > 1 ? se.label + ' · ' : '') + cat + ' : ' + fmt(v)) + '</title></path>';
    if (empile) {
      let y = ph, total = 0;
      series.forEach(se => {
        const v = se.values[ci];
        total += v;
        if (v <= 0) return;
        const h = ph - yDe(v);
        svg += barre(gx, y - h, h, se, v);
        y = y - h - ecart;
      });
      if (total > 0) svg += '<text x="' + r2(gx + bw / 2) + '" y="' + r2(yDe(total) - 8) + '" text-anchor="middle" font-size="11" font-weight="600" fill="#3d3d3a">' + escapeHtml(fmt(total)) + '</text>';
    } else {
      series.forEach((se, si) => {
        const v = se.values[ci];
        if (v <= 0) return;
        const h = ph - yDe(v);
        svg += barre(gx + si * (bw + ecart), yDe(v), h, se, v);
      });
    }
    svg += '<text x="' + r2(ci * bande + bande / 2) + '" y="' + (ph + 20) + '" text-anchor="middle" font-size="11" fill="#898781">' + escapeHtml(String(cat)) + '</text>';
  });
  svg += '<line x1="0" y1="' + ph + '" x2="' + pw + '" y2="' + ph + '" stroke="#c3c2b7" stroke-width="1"/></g></svg>';
  return svg;
}

// Export CSV du pivot (séparateur « ; », montants en euros).
function csvCifre(pivot) {
  const cellule = (v) => { const s = String(v === null || v === undefined ? '' : v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const ans = pivot.years;
  const lignes = [['Établissement', 'Entreprise', 'Nbre de CIFRE', 'Montant total'].concat(ans.flatMap(y => [y + ' monétaire', y + ' in-kind']))];
  pivot.groupList.forEach(g => g.rows.forEach(r => {
    lignes.push([g.universite, r.entreprise, r.nb, Math.round(r.montantTotal)]
      .concat(ans.flatMap(y => (r.parAnnee[y] ? [Math.round(r.parAnnee[y].monetaire), Math.round(r.parAnnee[y].inKind)] : ['', '']))));
  }));
  return lignes.map(l => l.map(cellule).join(';')).join('\r\n');
}

if (typeof window !== 'undefined') {
  window.cifre = {
    CIFRE_DEFAUTS, CIFRE_TABLES, CIFRE_ROLES, CIFRE_NON_RENSEIGNE,
    anneeThese, estCifre, calculerThese, enrichirTheses, filtrerTheses, valeursFiltres, pivotCifre,
    seriesCifre, formatKEuros, niceCeil, svgBarres, csvCifre
  };
}
