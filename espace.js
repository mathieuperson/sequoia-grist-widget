// Logique du widget « Espace SequoIA » (espace.html).
//
// Une application à onglets — tableau de bord, projets, partenaires,
// contacts, actions — qui reprend l'ergonomie d'un espace de gestion de
// laboratoire (barre d'onglets en pastilles, fiche latérale, vues cartes /
// tableau / calendrier, graphes de relations) sur le modèle de données du
// Cluster : Structures, Contacts, Interactions, Opportunités, Actions.
//
// Ici, seulement des fonctions pures : séries, alertes, frise, disposition
// des graphes. Ni `grist` ni DOM — couvertes par tests/espace.test.mjs.
// Écrit pour un <script> classique, chargé après common.js et pilotage.js
// (`normalizeKey`, `isStageIn`, `stageRank`… viennent de là).

const ESPACE_JOUR = 86400;

// ---------------------------------------------------------------------
// Temps
// ---------------------------------------------------------------------

// Clé de mois « 2026-03 » d'une date Grist (secondes UTC).
function moisDe(ts) {
  if (ts === null || ts === undefined || ts === '') return null;
  const d = new Date(Number(ts) * 1000);
  if (isNaN(d.getTime())) return null;
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}

const ESPACE_MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
  'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

// Les `n` derniers mois jusqu'à celui de `now`, chacun avec le nombre de
// dates qui y tombent. Un mois sans rien reste dans la série, à zéro : un
// creux est une information.
function serieMensuelle(dates, now, n) {
  const nb = n || 12;
  const fin = new Date(Number(now) * 1000);
  const mois = [];
  for (let i = nb - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(fin.getUTCFullYear(), fin.getUTCMonth() - i, 1));
    const key = d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
    mois.push({ key, label: ESPACE_MOIS_COURTS[d.getUTCMonth()], annee: d.getUTCFullYear(), count: 0 });
  }
  const index = {};
  mois.forEach(m => { index[m.key] = m; });
  (dates || []).forEach(ts => {
    const k = moisDe(ts);
    if (k && index[k]) index[k].count++;
  });
  return mois;
}

// Part du temps écoulée entre début et fin, bornée à [0, 1] ; null si l'une
// des deux dates manque ou si elles sont dans le désordre.
function avancementTemps(debut, fin, now) {
  const a = Number(debut), b = Number(fin);
  if (!a || !b || b <= a) return null;
  return Math.min(1, Math.max(0, (Number(now) - a) / (b - a)));
}

// Jours entiers de `now` jusqu'à `ts` : positif dans le futur.
function joursAvant(ts, now) {
  if (!ts) return null;
  return Math.round((Number(ts) - Number(now)) / ESPACE_JOUR);
}

// ---------------------------------------------------------------------
// Frise annuelle (vue calendrier des projets)
// ---------------------------------------------------------------------

// Place une période sur l'année `annee` en pourcentages de largeur. Une
// période sans fin court jusqu'au bout de l'année ; sans début, elle n'a pas
// de place. null quand elle ne touche pas l'année.
function segmentAnnee(debut, fin, annee) {
  if (!debut) return null;
  const a = Date.UTC(annee, 0, 1) / 1000;
  const b = Date.UTC(annee + 1, 0, 1) / 1000;
  const s = Number(debut);
  const e = fin ? Number(fin) : b;
  if (e < a || s >= b || e < s) return null;
  const gauche = (Math.max(s, a) - a) / (b - a);
  const droite = (Math.min(e, b) - a) / (b - a);
  return {
    left: Math.round(gauche * 1000) / 10,
    width: Math.max(0.8, Math.round((droite - gauche) * 1000) / 10),
    coupeAvant: s < a,
    coupeApres: e > b || !fin
  };
}

// ---------------------------------------------------------------------
// Classements
// ---------------------------------------------------------------------

// Les structures les plus engagées : projets actifs d'abord, échanges
// ensuite. `projets` : [{ partnerIds, stage }] ; `echanges` : [{ partnerIds }].
function topPartenaires(projets, echanges, n) {
  const score = {};
  const touche = (id) => (score[id] = score[id] || { id, projets: 0, echanges: 0 });
  (projets || []).forEach(p => {
    if (isStageIn(p.stage, 'clos')) return;
    new Set(p.partnerIds || []).forEach(id => { touche(id).projets++; });
  });
  (echanges || []).forEach(e => {
    new Set(e.partnerIds || []).forEach(id => { touche(id).echanges++; });
  });
  return Object.values(score)
    .sort((a, b) => (b.projets - a.projets) || (b.echanges - a.echanges) || (a.id - b.id))
    .slice(0, n || 5);
}

// Regroupe des éléments par clé, dans l'ordre de `ordre` puis celui
// d'arrivée pour les clés inconnues. Une clé vide va dans `sansCle`.
function grouper(items, cleDe, ordre, sansCle) {
  const groupes = new Map();
  (ordre || []).forEach(k => groupes.set(k, []));
  (items || []).forEach(it => {
    const k = cleDe(it) || sansCle || '';
    if (!groupes.has(k)) groupes.set(k, []);
    groupes.get(k).push(it);
  });
  return Array.from(groupes.entries()).map(([cle, elements]) => ({ cle, elements }));
}

// ---------------------------------------------------------------------
// Alertes (la cloche)
// ---------------------------------------------------------------------

// Ce qui demande de l'attention, du plus pressant au moins pressant :
// actions en retard, échéances de projet dans `horizon` jours, actions à
// faire dans la semaine. `vues` : ids déjà consultés.
function alertesEspace(data, now, opts) {
  const o = opts || {};
  const horizon = o.horizon || 30;
  const vues = new Set(o.vues || []);
  const out = [];
  (data.projets || []).forEach(p => {
    if (!p.echeance || isStageIn(p.stage, 'clos') || isStageIn(p.stage, 'termine')) return;
    const j = joursAvant(p.echeance, now);
    if (j !== null && j >= 0 && j <= horizon) {
      out.push({ id: 'projet:' + p.id, type: 'Échéance projet', titre: p.title, jours: j, ref: { projet: p.id } });
    }
  });
  (data.actions || []).forEach(a => {
    if (a.done || !a.due) return;
    const j = joursAvant(a.due, now);
    if (j === null) return;
    if (j < 0) out.push({ id: 'action:' + a.id, type: 'Action en retard', titre: a.label, jours: j, ref: { action: a.id } });
    else if (j <= 7) out.push({ id: 'action:' + a.id, type: 'Action à venir', titre: a.label, jours: j, ref: { action: a.id } });
  });
  return out
    .map(a => Object.assign(a, { vue: vues.has(a.id) }))
    .sort((a, b) => a.jours - b.jours);
}

// ---------------------------------------------------------------------
// Graphe de relations
// ---------------------------------------------------------------------

// Disposition par forces, déterministe : les nœuds partent d'un cercle (et
// non du hasard), si bien que le même document donne toujours le même
// dessin. `nodes` : [{ id, poids? }] ; `edges` : [[idA, idB]].
// Rend { id: { x, y } } dans le cadre width × height, marges déduites
// (`marges` : { haut, droite, bas, gauche } — la droite plus large laisse
// la place aux libellés, écrits à droite des points).
function dispositionGraphe(nodes, edges, width, height, iterations, marges) {
  const W = width || 800, H = height || 500;
  const n = nodes.length;
  const pos = {};
  if (!n) return pos;
  const cx = W / 2, cy = H / 2;
  const r0 = Math.min(W, H) * 0.38;
  nodes.forEach((nd, i) => {
    const t = (2 * Math.PI * i) / n;
    pos[nd.id] = { x: cx + r0 * Math.cos(t), y: cy + r0 * Math.sin(t) };
  });
  if (n === 1) return { [nodes[0].id]: { x: cx, y: cy } };
  const k = Math.sqrt((W * H) / n) * 0.6;
  const liens = (edges || []).filter(([a, b]) => pos[a] && pos[b] && a !== b);
  let temp = W / 10;
  const iters = iterations || 220;
  for (let it = 0; it < iters; it++) {
    const disp = {};
    nodes.forEach(nd => { disp[nd.id] = { x: 0, y: 0 }; });
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = nodes[i].id, b = nodes[j].id;
        let dx = pos[a].x - pos[b].x, dy = pos[a].y - pos[b].y;
        let d = Math.sqrt(dx * dx + dy * dy);
        if (d < 0.01) { dx = 0.01 * (i - j); dy = 0.01; d = Math.sqrt(dx * dx + dy * dy); }
        const f = (k * k) / d;
        disp[a].x += (dx / d) * f; disp[a].y += (dy / d) * f;
        disp[b].x -= (dx / d) * f; disp[b].y -= (dy / d) * f;
      }
    }
    liens.forEach(([a, b]) => {
      const dx = pos[a].x - pos[b].x, dy = pos[a].y - pos[b].y;
      const d = Math.max(0.01, Math.sqrt(dx * dx + dy * dy));
      const f = (d * d) / k;
      disp[a].x -= (dx / d) * f; disp[a].y -= (dy / d) * f;
      disp[b].x += (dx / d) * f; disp[b].y += (dy / d) * f;
    });
    // Une légère gravité garde les composantes isolées dans le cadre.
    nodes.forEach(nd => {
      const p = pos[nd.id], dd = disp[nd.id];
      dd.x += (cx - p.x) * 0.05 * k / 10;
      dd.y += (cy - p.y) * 0.05 * k / 10;
      const len = Math.max(0.01, Math.sqrt(dd.x * dd.x + dd.y * dd.y));
      p.x += (dd.x / len) * Math.min(len, temp);
      p.y += (dd.y / len) * Math.min(len, temp);
    });
    temp = Math.max(0.5, temp * 0.97);
  }
  // Recadrage dans le cadre, marges comprises.
  const mg = Object.assign({ haut: 40, droite: 40, bas: 40, gauche: 40 }, marges || {});
  const xs = nodes.map(nd => pos[nd.id].x), ys = nodes.map(nd => pos[nd.id].y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const sx = (W - mg.gauche - mg.droite) / Math.max(1, maxX - minX);
  const sy = (H - mg.haut - mg.bas) / Math.max(1, maxY - minY);
  const out = {};
  nodes.forEach(nd => {
    out[nd.id] = {
      x: Math.round(mg.gauche + (pos[nd.id].x - minX) * sx),
      y: Math.round(mg.haut + (pos[nd.id].y - minY) * sy)
    };
  });
  return out;
}

// ---------------------------------------------------------------------
// Liens (pièces jointes sous forme d'adresses)
// ---------------------------------------------------------------------
// Plutôt que d'envoyer des fichiers dans le document — ce que certaines
// instances refusent au widget —, un projet porte des liens vers les
// documents là où ils vivent déjà (drive, dépôt, site). Une ligne par lien,
// « Libellé | https://… », ou l'adresse seule.

function lireLiens(texte) {
  return String(texte || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    const i = l.lastIndexOf('|');
    const libelle = i >= 0 ? l.slice(0, i).trim() : '';
    const url = (i >= 0 ? l.slice(i + 1) : l).trim();
    return { libelle: libelle || url, url };
  }).filter(x => /^https?:\/\//i.test(x.url));
}

function ecrireLiens(liens) {
  return (liens || []).map(x => (x.libelle && x.libelle !== x.url ? x.libelle + ' | ' : '') + x.url).join('\n');
}

// ---------------------------------------------------------------------
// Formulaire d'un échange ou d'un projet : structures d'abord, contacts ensuite
// ---------------------------------------------------------------------
// On choisit les structures présentes (partenaire, établissement, labo,
// équipe), puis les contacts, que la liste restreint aux personnes de ces
// structures : plus besoin de fouiller tout l'annuaire.

// Structures puis contacts, regroupés en un bloc à la place du premier
// d'entre eux ; le reste garde son ordre. `cols` : [{ id, … }].
function structuresAvantContacts(cols, estStructure, estContact) {
  // Partenaires d'abord, puis côté Cluster du plus grand au plus petit :
  // établissement, laboratoire, équipe (tri stable pour le reste).
  const rang = (c) => {
    const k = normalizeKey((c.id || '') + ' ' + (c.label || ''));
    return /etablissement/.test(k) ? 1 : /labo/.test(k) ? 2 : /equipe/.test(k) ? 3 : estCoteCluster(c) ? 4 : 0;
  };
  const structures = cols.filter(estStructure).map((c, i) => [c, i])
    .sort((a, b) => rang(a[0]) - rang(b[0]) || a[1] - b[1]).map(x => x[0]);
  const contacts = cols.filter(c => !estStructure(c) && estContact(c));
  if (!structures.length || !contacts.length) return cols.slice();
  const debut = cols.findIndex(c => estStructure(c) || estContact(c));
  const reste = cols.filter(c => !estStructure(c) && !estContact(c));
  return reste.slice(0, debut).concat(structures, contacts, reste.slice(debut));
}

// Côté Cluster ou côté partenaire, d'après l'identifiant et le libellé.
function estCoteCluster(col) {
  const k = normalizeKey((col.id || '') + ' ' + (col.label || ''));
  return /cluster|etablissement|labo|equipe/.test(k);
}

// Les colonnes de structures qui restreignent une colonne de contacts :
// « Contact(s) cluster » suit établissements, laboratoires et équipes,
// « Contact(s) partenaire » suit les partenaires. Rien d'identifiable : toutes.
function parentsDeContacts(colContact, colsStructures) {
  const cluster = estCoteCluster(colContact);
  const parents = colsStructures.filter(c => estCoteCluster(c) === cluster);
  return (parents.length ? parents : colsStructures).map(c => c.id);
}

// Ids des contacts proposés : ceux rattachés à l'une des structures, plus
// ceux déjà retenus (jamais retirés en silence). Aucune structure : null,
// c'est-à-dire pas de filtre.
function contactsDesStructures(contacts, structureIds, gardes) {
  if (!structureIds || !structureIds.length) return null;
  const set = new Set(structureIds);
  const garde = new Set(gardes || []);
  return contacts.filter(c => garde.has(c.id) || (c.structureIds || []).some(id => set.has(id))).map(c => c.id);
}

// ---------------------------------------------------------------------
// Missions : les grands domaines d'activité du chargé de partenariats
// ---------------------------------------------------------------------
// Une action porte sa propre mission si elle en a une ; sinon celle du projet
// auquel elle est rattachée. Jamais celle d'un projet seulement deviné : ce
// serait affirmer un classement que personne n'a fait.
function missionAction(missionPropre, missionProjetRattache) {
  return missionPropre || missionProjetRattache || '';
}

// Par mission : projets actifs, montant, actions ouvertes, en retard, et
// date de dernière activité (échange sur un de ses projets ou action soldée).
// `missions` fixe l'ordre ; une valeur hors liste s'ajoute à la fin, et
// « Sans mission » ne paraît que s'il y a de quoi la remplir.
// projets : [{ id, mission, actif, montant }] ; actions : [{ mission, done, due, doneOn }] ;
// echanges : [{ date, projectIds }] ; dates en secondes Grist, doneOn en « AAAA-MM-JJ ».
const SANS_MISSION = 'Sans mission';
function resumeMissions(missions, projets, actions, echanges, now) {
  const ordre = (missions || []).slice();
  const ajoute = (m) => { if (m && !ordre.includes(m)) ordre.push(m); };
  projets.forEach(p => ajoute(p.mission));
  actions.forEach(a => ajoute(a.mission));
  const blocs = ordre.concat([SANS_MISSION]).map(mission => {
    const de = (x) => (x.mission || SANS_MISSION) === mission;
    const ps = projets.filter(de);
    const ids = new Set(ps.map(p => p.id));
    const ouvertes = actions.filter(a => de(a) && !a.done);
    const dates = echanges.filter(e => (e.projectIds || []).some(id => ids.has(id))).map(e => Number(e.date) || 0)
      .concat(actions.filter(a => de(a) && a.done && a.doneOn).map(a => Date.UTC(+a.doneOn.slice(0, 4), +a.doneOn.slice(5, 7) - 1, +a.doneOn.slice(8, 10)) / 1000));
    const derniere = dates.length ? Math.max(...dates) : null;
    return {
      mission,
      projetsActifs: ps.filter(p => p.actif).length,
      montant: ps.filter(p => p.actif).reduce((s, p) => s + (Number(p.montant) || 0), 0),
      ouvertes: ouvertes.length,
      retard: ouvertes.filter(a => a.due && joursAvant(a.due, now) < 0).length,
      derniere: derniere || null
    };
  });
  return blocs.filter(b => b.mission !== SANS_MISSION || b.projetsActifs || b.ouvertes);
}

// ---------------------------------------------------------------------
// To-do : vues, sous-tâches, découpage des suites, saisie rapide
// ---------------------------------------------------------------------
// Les vues fixes, comme dans les gestionnaires de tâches : une action peut
// figurer dans plusieurs (une suite datée d'aujourd'hui est à la fois dans la
// boîte de réception et dans « Aujourd'hui »). Les actions sont celles du
// modèle de pilotage : { source, done, due, start, statut, mission, projectId }.
const TD_VUES = [
  { cle: 'reception', label: 'Boîte de réception', icone: '📥' },
  { cle: 'aujourdhui', label: 'Aujourd’hui', icone: '☀️' },
  { cle: 'avenir', label: 'À venir', icone: '📅' },
  { cle: 'attente', label: 'En attente', icone: '⏳' },
  { cle: 'unjour', label: 'Quelque jour', icone: '🗂' },
  { cle: 'toutes', label: 'Toutes', icone: '☰' },
  { cle: 'faites', label: 'Terminées', icone: '✓' }
];
const TD_HORIZON_JOURS = 14;
const enAttente = (a) => normalizeKey(a.statut) === 'enattente';
const aTrier = (a) => a.source === 'interaction' || (!a.due && !a.mission && !a.projectId && !enAttente(a));

// La vue « mission:X » ou « projet:12 » se lit comme les autres.
function vueTodoContient(cle, a, now) {
  if (cle === 'faites') return !!a.done;
  if (a.done) return false;
  const d = daysSince(a.due, now); // positif dans le passé
  const differee = isDeferred(a, now);
  if (cle === 'reception') return aTrier(a);
  if (cle === 'aujourdhui') return d !== null && d >= 0 && !differee && !enAttente(a);
  if (cle === 'avenir') return d !== null && d < 0 && d >= -TD_HORIZON_JOURS && !enAttente(a);
  if (cle === 'attente') return enAttente(a);
  if (cle === 'unjour') return !a.due && !aTrier(a) && !enAttente(a);
  if (cle === 'toutes') return true;
  if (cle.startsWith('mission:')) return (a.mission || SANS_MISSION) === cle.slice(8);
  if (cle.startsWith('projet:')) return String(a.projectId) === cle.slice(7);
  return false;
}

// Sous-tâches : une ligne par étape, « [x] » devant celles qui sont faites.
// Le texte reste lisible tel quel dans Grist.
function lireSousTaches(texte) {
  return String(texte || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    const m = /^\[( |x|X)\]\s*(.*)$/.exec(l) || /^-\s*\[( |x|X)\]\s*(.*)$/.exec(l);
    return m ? { fait: m[1].toLowerCase() === 'x', texte: m[2] } : { fait: false, texte: l.replace(/^[-•*]\s*/, '') };
  }).filter(s => s.texte);
}
function ecrireSousTaches(liste) {
  return (liste || []).filter(s => s && String(s.texte || '').trim()).map(s => (s.fait ? '[x] ' : '[ ] ') + String(s.texte).trim()).join('\n');
}

// Les « Suites » d'un échange, découpées en tâches : une par ligne, puis par
// « ; » ou par phrase qui commence par « Nom : ». Le responsable éventuel
// (« Corentin : … ») est repéré ; `moi` (un prénom) coche par défaut ce qui
// revient à l'utilisateur ou à personne en particulier.
function decouperSuites(texte, moi) {
  const brut = String(texte || '').replace(/\r/g, '');
  const morceaux = brut.split(/\n+|;\s*|\.\s+(?=[A-ZÀ-Ý][\wÀ-ÿ'’ ,/()-]{0,40}\s?:)/)
    .map(s => s.trim().replace(/^[-•*]\s*/, '').replace(/\.$/, '').trim()).filter(s => s.length > 2);
  const k = normalizeKey(moi || '');
  return morceaux.map(texteTache => {
    const m = /^([A-ZÀ-Ý][\wÀ-ÿ'’-]*(?:\s*(?:\/|et|,)\s*[A-ZÀ-Ý][\wÀ-ÿ'’-]*)*(?:\s+\([^)]*\))?)\s*:\s*(.+)$/.exec(texteTache);
    const qui = m && m[1].split(/\s+/).length <= 6 ? m[1] : '';
    const pourMoi = !qui || (k && normalizeKey(qui).includes(k));
    return { texte: texteTache, qui, retenue: pourMoi };
  });
}

// « +formation » ou « +transfert » dans la saisie rapide : la mission dont le
// nom commence par ce mot (accents et casse ignorés). Le jeton quitte l'intitulé.
function extraireMission(texte, missions) {
  const s = String(texte || '');
  const m = /(?:^|\s)\+([^\s+@#!~]+)/.exec(s);
  if (!m) return { mission: '', reste: s };
  const k = normalizeKey(m[1]);
  const trouvee = (missions || []).find(x => normalizeKey(x).startsWith(k)) ||
    (missions || []).find(x => normalizeKey(x).includes(k));
  if (!trouvee) return { mission: '', reste: s };
  return { mission: trouvee, reste: (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/\s{2,}/g, ' ').trim() };
}

if (typeof window !== 'undefined') {
  window.espace = {
    TD_VUES, TD_HORIZON_JOURS, vueTodoContient, lireSousTaches, ecrireSousTaches, decouperSuites, extraireMission,
    missionAction, resumeMissions, SANS_MISSION,
    moisDe, serieMensuelle, avancementTemps, joursAvant, segmentAnnee,
    topPartenaires, grouper, alertesEspace, dispositionGraphe, lireLiens, ecrireLiens,
    structuresAvantContacts, estCoteCluster, parentsDeContacts, contactsDesStructures
  };
}
