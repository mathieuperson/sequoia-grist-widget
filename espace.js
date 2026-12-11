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

// ---------------------------------------------------------------------
// 5S appliqués à la to-do
// ---------------------------------------------------------------------
// Le type d'une action se lit au verbe qui l'ouvre : c'est la convention
// (Seiketsu) qui rend la liste lisible d'un coup d'œil, une icône par geste.
const TD_TYPES = [
  { cle: 'appeler', label: 'Appeler', icone: '☎', re: /^(appeler|telephoner|rappeler|joindre)\b/ },
  { cle: 'ecrire', label: 'Écrire', icone: '✉', re: /^(envoyer|repondre|relancer|ecrire|transmettre|informer|remercier|partager|demander|inviter|faire suivre|diffuser|mail)/ },
  { cle: 'reunir', label: 'Réunir', icone: '◎', re: /^(organiser|planifier|caler|programmer|fixer|proposer|reunion|point|rdv|rencontrer|participer|animer|presenter|soutenance|visiter|faire un point)\b/ },
  { cle: 'rediger', label: 'Rédiger', icone: '✎', re: /^(rediger|preparer|completer|creer|elaborer|construire|monter|formaliser|mettre a jour|finaliser|faire|ecrire|deposer|remplir|concevoir|structurer)\b/ },
  { cle: 'lire', label: 'Lire, analyser', icone: '◉', re: /^(lire|relire|analyser|verifier|etudier|regarder|explorer|identifier|chercher|rechercher|cartographier|comparer|suivre|evaluer)\b/ },
  { cle: 'decider', label: 'Décider', icone: '⚖', re: /^(valider|decider|choisir|signer|arbitrer|trancher|approuver|statuer)\b/ }
];
const TD_TYPE_AUTRE = { cle: 'autre', label: 'Sans verbe', icone: '·' };
const sansAccents = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
function typeAction(label) {
  // « Mathieu : envoyer… » : le préfixe d'attribution n'est pas le verbe.
  const t = sansAccents(label).replace(/^[^:]{1,40}:\s*/, '');
  return TD_TYPES.find(x => x.re.test(t)) || TD_TYPE_AUTRE;
}

// L'horizon d'une action : où elle se range sur la frise du temps.
const TD_HORIZONS = [
  { cle: 'retard', label: 'En retard' },
  { cle: 'jour', label: 'Aujourd’hui' },
  { cle: 'semaine', label: '7 jours' },
  { cle: 'mois', label: '30 jours' },
  { cle: 'plus', label: 'Plus tard' },
  { cle: 'sansdate', label: 'Sans date' },
  { cle: 'attente', label: 'En attente' }
];
function horizonAction(a, now) {
  if (enAttente(a)) return 'attente';
  const d = daysSince(a.due, now);
  if (d === null) return 'sansdate';
  if (d > 0) return 'retard';
  if (d === 0) return 'jour';
  if (d >= -7) return 'semaine';
  if (d >= -30) return 'mois';
  return 'plus';
}

// Le croisement missions × horizons : la carte de chaleur de la vue d'ensemble.
function matriceMissionHorizon(actions, missions, now) {
  const ouvertes = actions.filter(a => !a.done);
  const noms = missions.concat(ouvertes.some(a => !a.mission) ? [SANS_MISSION] : []);
  const lignes = noms.map(m => {
    const cellules = {};
    TD_HORIZONS.forEach(h => { cellules[h.cle] = 0; });
    ouvertes.filter(a => (a.mission || SANS_MISSION) === m).forEach(a => { cellules[horizonAction(a, now)]++; });
    return { mission: m, cellules, total: Object.values(cellules).reduce((x, y) => x + y, 0) };
  }).filter(l => l.total || missions.includes(l.mission));
  const max = Math.max(1, ...lignes.flatMap(l => Object.values(l.cellules)));
  return { lignes, max };
}

// La charge des 7 prochains jours (retard compris dans aujourd'hui).
function chargeJours(actions, now, n) {
  const jours = [];
  for (let i = 0; i < (n || 7); i++) jours.push({ decalage: i, minutes: 0, nombre: 0 });
  actions.filter(a => !a.done && a.due && !enAttente(a)).forEach(a => {
    const d = -daysSince(a.due, now);
    const i = d < 0 ? 0 : d;
    if (i < jours.length) { jours[i].minutes += estimatedEffortMinutes(a); jours[i].nombre++; }
  });
  return jours;
}

// Le diagnostic 5S : pour chaque S, un score sur 100 et les actions à traiter.
// Trier (Seiri) : ce qui n'est plus utile — suites d'échanges anciennes jamais
//   reprises, retards de plus d'un mois.
// Ranger (Seiton) : une place pour chaque action — une mission, une date (ou
//   « en attente »), et une vraie action plutôt qu'une suite d'échange brute.
// Nettoyer (Seiso) : inspecter — retards, doublons, sous-tâches toutes faites.
// Standardiser (Seiketsu) : une action = un verbe + un objet, en une ligne.
// Maintenir (Shitsuke) : la revue hebdomadaire est faite.
const TD_5S = [
  { cle: 'trier', s: 'Seiri', label: 'Trier', question: 'Est-ce encore utile ?' },
  { cle: 'ranger', s: 'Seiton', label: 'Ranger', question: 'Chaque action a-t-elle sa place ?' },
  { cle: 'nettoyer', s: 'Seiso', label: 'Nettoyer', question: 'Qu’est-ce qui traîne ?' },
  { cle: 'standardiser', s: 'Seiketsu', label: 'Standardiser', question: 'Les actions sont-elles écrites pareil ?' },
  { cle: 'maintenir', s: 'Shitsuke', label: 'Maintenir', question: 'La revue de la semaine est-elle faite ?' }
];
function diagnostic5S(actions, now, opts) {
  const o = Object.assign({ seuilSuite: 60, seuilRetard: 30, revue: null }, opts || {});
  const ouvertes = actions.filter(a => !a.done);
  const n = ouvertes.length;
  const pct = (k) => (n ? Math.round(100 * (1 - k / n)) : 100);
  const trier = ouvertes.filter(a =>
    (a.source === 'interaction' && !a.due && daysSince(a.dateEchange, now) > o.seuilSuite) ||
    daysSince(a.due, now) > o.seuilRetard);
  const ranger = ouvertes.filter(a => a.source === 'interaction' || !a.mission || (!a.due && !enAttente(a)));
  const vus = new Map();
  ouvertes.forEach(a => { const k = normalizeKey(a.label); if (k) vus.set(k, (vus.get(k) || 0) + 1); });
  const nettoyer = ouvertes.filter(a => {
    const sous = lireSousTaches(a.sousTaches);
    return daysSince(a.due, now) > 0 || vus.get(normalizeKey(a.label)) > 1 || (sous.length && sous.every(x => x.fait));
  });
  const standardiser = ouvertes.filter(a => a.source === 'table' && (typeAction(a.label).cle === 'autre' || String(a.label || '').length > 90));
  const ageRevue = o.revue ? daysSince(o.revue, now) : null;
  const scoreRevue = ageRevue === null ? 0 : ageRevue <= 7 ? 100 : ageRevue <= 14 ? 50 : 0;
  const ids = (l) => l.map(a => a.id);
  const axes = [
    { liste: trier, score: pct(trier.length) },
    { liste: ranger, score: pct(ranger.length) },
    { liste: nettoyer, score: pct(nettoyer.length) },
    { liste: standardiser, score: pct(standardiser.length) },
    { liste: [], score: scoreRevue, ageRevue }
  ].map((x, i) => Object.assign({}, TD_5S[i], { score: x.score, ids: ids(x.liste), ageRevue: x.ageRevue }));
  return { global: Math.round(axes.reduce((t, x) => t + x.score, 0) / axes.length), axes, ouvertes: n };
}


// ---------------------------------------------------------------------
// Ontologie du métier et graphe de connaissances
// ---------------------------------------------------------------------
// Les classes et les relations du métier de chargé de partenariats. Elles
// servent à la fois au schéma affiché, au graphe et à l'export (triplets).
const KG_CLASSES = [
  { cle: 'moi', label: 'Mon métier', pluriel: 'Mon métier', forme: 'cercle' },
  { cle: 'mission', label: 'Mission', pluriel: 'Missions', forme: 'cercle' },
  { cle: 'sousmission', label: 'Sous-mission', pluriel: 'Sous-missions', forme: 'cercle' },
  { cle: 'projet', label: 'Projet', pluriel: 'Projets', forme: 'cercle' },
  { cle: 'dispositif', label: 'Dispositif', pluriel: 'Dispositifs', forme: 'hexagone' },
  { cle: 'structure', label: 'Structure', pluriel: 'Structures', forme: 'cercle' },
  { cle: 'contact', label: 'Contact', pluriel: 'Contacts', forme: 'triangle' },
  { cle: 'echange', label: 'Échange', pluriel: 'Échanges', forme: 'losange' },
  { cle: 'action', label: 'Action', pluriel: 'Actions', forme: 'carre' }
];
const KG_RELATIONS = [
  { cle: 'porte', de: 'moi', vers: 'mission', label: 'porte' },
  { cle: 'comprend', de: 'mission', vers: 'sousmission', label: 'comprend' },
  { cle: 'releveDe', de: 'projet', vers: 'mission', label: 'relève de' },
  { cle: 'releveDeSM', de: 'projet', vers: 'sousmission', label: 'relève de' },
  { cle: 'dispositif', de: 'projet', vers: 'dispositif', label: 'prend la forme de' },
  { cle: 'associe', de: 'projet', vers: 'structure', label: 'associe' },
  { cle: 'mobilise', de: 'projet', vers: 'structure', label: 'mobilise (labo, équipe)' },
  { cle: 'implique', de: 'projet', vers: 'contact', label: 'implique' },
  { cle: 'membreDe', de: 'contact', vers: 'structure', label: 'appartient à' },
  { cle: 'concerne', de: 'echange', vers: 'projet', label: 'concerne' },
  { cle: 'avec', de: 'echange', vers: 'structure', label: 'avec' },
  { cle: 'participant', de: 'echange', vers: 'contact', label: 'réunit' },
  { cle: 'pour', de: 'action', vers: 'projet', label: 'fait avancer' },
  { cle: 'actionAvec', de: 'action', vers: 'structure', label: 'auprès de' },
  { cle: 'issueDe', de: 'action', vers: 'echange', label: 'découle de' },
  { cle: 'actionMission', de: 'action', vers: 'mission', label: 'sert' },
  { cle: 'actionSousMission', de: 'action', vers: 'sousmission', label: 'sert' },
  { cle: 'echangeSousMission', de: 'echange', vers: 'sousmission', label: 'relève de' }
];
const kgClasse = (id) => ({ m: 'mission', sm: 'sousmission', p: 'projet', d: 'dispositif', s: 'structure', c: 'contact', e: 'echange', a: 'action' })[String(id).split(':')[0]] || 'moi';

// Construit le graphe à partir du modèle du widget. Les identifiants sont
// préfixés par la classe (« p:12 », « s:3 », « a:act:7 », « sm:4 »).
// Une sous-mission (table Sous_missions : Nom, Mission) s'intercale entre
// la mission et ce qui s'y rattache ; sans sous-mission, on se rattache à
// la mission directement.
function construireGrapheMetier(src) {
  const o = Object.assign({ missions: [], sousMissions: [], projets: [], structures: [], contacts: [], echanges: [], actions: [], moi: 'Mon métier' }, src);
  const nodes = new Map();
  const adj = new Map();
  const triples = [];
  const noeud = (id, props) => { if (!nodes.has(id)) { nodes.set(id, Object.assign({ id, classe: kgClasse(id) }, props)); adj.set(id, new Set()); } return nodes.get(id); };
  const lier = (a, rel, b) => {
    if (!nodes.has(a) || !nodes.has(b) || a === b) return;
    adj.get(a).add(b); adj.get(b).add(a);
    triples.push([a, rel, b]);
  };
  noeud('moi', { label: o.moi });
  const missions = o.missions.slice();
  const sans = (o.projets.some(p => !p.mission) || o.actions.some(a => !a.done && !a.mission)) ? [SANS_MISSION] : [];
  missions.concat(sans).forEach(m => { noeud('m:' + m, { label: m }); lier('moi', 'porte', 'm:' + m); });
  o.sousMissions.forEach(s => {
    if (!s.mission) return;
    const m = 'm:' + s.mission;
    if (!nodes.has(m)) { noeud(m, { label: s.mission }); lier('moi', 'porte', m); }
    noeud('sm:' + s.id, { label: s.nom, mission: s.mission, ref: s });
    lier(m, 'comprend', 'sm:' + s.id);
  });
  const sm = (id) => (id && nodes.has('sm:' + id) ? 'sm:' + id : null);
  o.structures.forEach(s => noeud('s:' + s.id, { label: s.name, ref: s }));
  o.contacts.forEach(c => { noeud('c:' + c.id, { label: c.name, ref: c }); (c.structureIds || []).forEach(sid => lier('c:' + c.id, 'membreDe', 's:' + sid)); });
  o.projets.forEach(p => {
    const id = 'p:' + p.id;
    noeud(id, { label: p.title, ref: p });
    const m = 'm:' + (p.mission || SANS_MISSION);
    if (!nodes.has(m)) { noeud(m, { label: p.mission }); lier('moi', 'porte', m); }
    if (sm(p.sousMissionId)) lier(id, 'releveDeSM', sm(p.sousMissionId));
    else lier(id, 'releveDe', m);
    if (p.type) { noeud('d:' + p.type, { label: p.type }); lier(id, 'dispositif', 'd:' + p.type); }
    (p.partnerIds || []).forEach(sid => lier(id, 'associe', 's:' + sid));
    (p.teamIds || []).forEach(sid => lier(id, 'mobilise', 's:' + sid));
    (p.contactIds || []).forEach(cid => lier(id, 'implique', 'c:' + cid));
  });
  o.echanges.forEach(e => {
    const id = 'e:' + e.id;
    noeud(id, { label: (e.objet || e.type || 'Échange'), ref: e, date: e.date });
    (e.projectIds || []).forEach(pid => lier(id, 'concerne', 'p:' + pid));
    (e.partnerIds || []).forEach(sid => lier(id, 'avec', 's:' + sid));
    (e.contactIds || []).forEach(cid => lier(id, 'participant', 'c:' + cid));
    if (sm(e.sousMissionId)) lier(id, 'echangeSousMission', sm(e.sousMissionId));
  });
  o.actions.forEach(a => {
    const id = 'a:' + a.id;
    noeud(id, { label: a.label, ref: a, done: !!a.done });
    const projets = a.projectIds || (a.projectId ? [a.projectId] : []);
    projets.forEach(pid => lier(id, 'pour', 'p:' + pid));
    (a.partnerIds || []).forEach(sid => lier(id, 'actionAvec', 's:' + sid));
    (a.interactionIds || (a.interactionId ? [a.interactionId] : [])).forEach(eid => lier(id, 'issueDe', 'e:' + eid));
    if (!projets.length && !a.done) {
      if (sm(a.sousMissionId)) lier(id, 'actionSousMission', sm(a.sousMissionId));
      else lier(id, 'actionMission', 'm:' + (a.mission || SANS_MISSION));
    }
  });
  return { nodes, adj, triples };
}

// Un arbre à partir d'un nœud : chaque voisin rattaché à celui qui l'a
// découvert en premier. Depuis « Mon métier », le chemin suit l'ontologie
// (missions, puis projets, puis ce qui les fait vivre) ; depuis un autre
// nœud, on montre ses voisins puis les voisins de ses voisins.
// `classes` : les classes montrées au-delà du premier cercle ; `garder(n)`
// écarte des nœuds (projets clos, actions faites…).
function arbreMetier(g, racine, opts) {
  const o = Object.assign({ profondeur: racine === 'moi' ? 4 : 2, classes: null, garder: null, max: 140 }, opts || {});
  if (!g.nodes.has(racine)) racine = 'moi';
  const vus = new Set([racine]);
  const enfants = new Map([[racine, []]]);
  const profondeur = new Map([[racine, 0]]);
  const parent = new Map();
  const rattache = (c) => c === 'mission' || c === 'sousmission';
  const aUnProjet = (n) => Array.from(g.adj.get(n.id)).some(x => kgClasse(x) === 'projet');
  // Depuis « Mon métier » : missions, puis leurs sous-missions, puis ce qui
  // s'y rattache (projets, actions et échanges sans projet), puis un seul
  // cercle autour de ces derniers, selon les classes choisies.
  const permisDepuisMoi = (pn, n) => {
    if (pn.classe === 'moi') return n.classe === 'mission';
    if (rattache(pn.classe)) {
      if (n.classe === 'sousmission') return pn.classe === 'mission';
      if (n.classe === 'projet') return true;
      if (n.classe === 'action') return !aUnProjet(n);
      if (n.classe === 'echange') return !!o.classes && o.classes.includes('echange') && !aUnProjet(n);
      return false;
    }
    const gp = g.nodes.get(parent.get(pn.id));
    if (!gp || !rattache(gp.classe) || rattache(n.classe)) return false;
    return !o.classes || o.classes.includes(n.classe);
  };
  let front = [racine], total = 1, masques = 0;
  for (let d = 1; d <= o.profondeur && front.length; d++) {
    const suivant = [];
    front.forEach(id => {
      const pn = g.nodes.get(id);
      const voisins = Array.from(g.adj.get(id) || []).filter(v => !vus.has(v)).map(v => g.nodes.get(v)).filter(n => {
        if (o.garder && !o.garder(n)) return false;
        if (racine === 'moi') return permisDepuisMoi(pn, n);
        if (d >= 2 && o.classes && !o.classes.includes(n.classe)) return false;
        return true;
      }).sort((x, y) => KG_CLASSES.findIndex(c => c.cle === x.classe) - KG_CLASSES.findIndex(c => c.cle === y.classe) ||
        (x.classe === 'sousmission' ? 0 : String(x.label).localeCompare(String(y.label), 'fr')));
      voisins.forEach(n => {
        if (total >= o.max) { masques++; return; }
        vus.add(n.id); total++; parent.set(n.id, id);
        enfants.get(id).push(n.id); enfants.set(n.id, []); profondeur.set(n.id, d);
        suivant.push(n.id);
      });
    });
    front = suivant;
  }
  return { racine, enfants, profondeur, masques, taille: total };
}

// La carte des missions : pour chaque mission, ses branches (sous-missions,
// dans l'ordre de la table, puis « Hors sous-mission » s'il en reste) et, au
// bout, leurs feuilles : projets puis actions sans projet. Un arbre de
// décision plutôt qu'un graphe : chaque feuille n'a qu'une place.
const HORS_SOUS_MISSION = 'Hors sous-mission';
function carteMetier(g, opts) {
  const o = Object.assign({ garder: null }, opts || {});
  const garde = (n) => !o.garder || o.garder(n);
  const parLabel = (x, y) => String(x.label).localeCompare(String(y.label), 'fr');
  const voisins = (id, classe) => Array.from(g.adj.get(id) || []).map(k => g.nodes.get(k)).filter(n => n && n.classe === classe && garde(n));
  const aUnProjet = (n) => Array.from(g.adj.get(n.id) || []).some(k => kgClasse(k) === 'projet');
  const feuilles = (id) => voisins(id, 'projet').sort(parLabel).concat(voisins(id, 'action').filter(n => !aUnProjet(n)).sort(parLabel)).map(n => n.id);
  return Array.from(g.adj.get('moi') || []).map(k => g.nodes.get(k)).filter(m => m && m.classe === 'mission').map(m => {
    const branches = voisins(m.id, 'sousmission').map(sm => ({ id: sm.id, label: sm.label, feuilles: feuilles(sm.id) }));
    const directes = feuilles(m.id);
    if (directes.length) branches.push({ id: null, label: HORS_SOUS_MISSION, feuilles: directes });
    return { id: m.id, label: m.label, branches };
  }).filter(m => m.branches.length || m.label !== SANS_MISSION);
}

// ---- États d'un projet ----
// Ce que chaque écran de suivi montre d'un projet, calculé une seule fois et
// de la même façon partout. Un blocage = une action ouverte du projet au
// statut « En attente » (on attend quelqu'un) : pas de colonne à ajouter.
// Dates en secondes (Grist).
const ETATS_SEUILS = { froid: 45, stagne: 90, revue: 7 };
const ETATS = [
  { cle: 'bloque', label: 'Bloqué', niveau: 'critique' },
  { cle: 'retard', label: 'Échéance dépassée', niveau: 'critique' },
  { cle: 'sansAction', label: 'Sans prochaine action', niveau: 'alerte' },
  { cle: 'froid', label: 'Froid', niveau: 'alerte' },
  { cle: 'stagne', label: 'Stagne', niveau: 'info' },
  { cle: 'aRevoir', label: 'À revoir', niveau: 'info' }
];
function etatsProjet(p, ctx) {
  const o = Object.assign({ actions: [], dernierEchange: null, etapeDepuis: null, revuLe: null, now: Date.now() / 1000, seuils: ETATS_SEUILS, actif: true }, ctx || {});
  const J = 86400, s = Object.assign({}, ETATS_SEUILS, o.seuils || {});
  const ouvertes = o.actions.filter(a => !a.done);
  const attente = ouvertes.filter(a => enAttente(a));
  const aFaire = ouvertes.filter(a => !enAttente(a))
    .sort((a, b) => (a.due || Infinity) - (b.due || Infinity) || String(a.label).localeCompare(String(b.label), 'fr'));
  const depuis = (t) => (t ? Math.max(0, Math.floor((o.now - t) / J)) : null);
  const joursSansEchange = depuis(o.dernierEchange || p.debut);
  const joursEtape = depuis(o.etapeDepuis || p.debut);
  const e = {
    actif: !!o.actif,
    bloque: attente.length ? attente[0].label : null,
    blocageAction: attente.length ? attente[0] : null,
    prochaine: aFaire[0] || null,
    ouvertes: ouvertes.length,
    joursSansEchange, joursEtape,
    joursRevue: depuis(o.revuLe)
  };
  e.flags = {
    bloque: e.actif && !!e.bloque,
    retard: e.actif && !!p.echeance && p.echeance < o.now - J / 2,
    sansAction: e.actif && !e.bloque && !e.prochaine,
    froid: e.actif && joursSansEchange !== null && joursSansEchange > s.froid,
    stagne: e.actif && joursEtape !== null && joursEtape > s.stagne,
    aRevoir: e.actif && (e.joursRevue === null || e.joursRevue >= s.revue)
  };
  // Au plus trois étiquettes, les plus graves d'abord : trop d'alertes et on ne les lit plus.
  e.etiquettes = ETATS.filter(x => e.flags[x.cle] && x.cle !== 'aRevoir').slice(0, 3);
  // Score d'urgence, pour trier une file (revue, ce qui coince).
  e.urgence = (e.flags.bloque ? 8 : 0) + (e.flags.retard ? 6 : 0) + (e.flags.sansAction ? 4 : 0) + (e.flags.froid ? 3 : 0) + (e.flags.stagne ? 1 : 0);
  return e;
}

// L'analyse du métier : une ligne par mission, puis une par sous-mission
// (et « Hors sous-mission » s'il en reste). Ce qu'on y lit : le portefeuille
// actif, sa répartition par étape, la charge (actions ouvertes, retards),
// l'activité (échanges sur 90 jours, série mensuelle sur 12 mois, récence)
// et la diversité des partenaires. Une action ou un échange sans sous-mission
// prend celle de son projet. Dates Grist en secondes.
function analyseMetier(src, nowMs) {
  const o = Object.assign({ missions: [], sousMissions: [], projets: [], actions: [], echanges: [] }, src || {});
  const now = (nowMs === undefined ? Date.now() : nowMs) / 1000;
  const J = 86400;
  const dNow = new Date(now * 1000);
  const moisNow = dNow.getUTCFullYear() * 12 + dNow.getUTCMonth();
  const smById = new Map(o.sousMissions.map(x => [x.id, x]));
  const pById = new Map(o.projets.map(p => [p.id, p]));
  const lignes = new Map();
  const vide = (id, niveau, label, mission) => ({ id, niveau, label, mission, projets: 0, clos: 0, concretises: 0, etapes: {}, montant: 0,
    actions: 0, retards: 0, echanges90: 0, serie: new Array(12).fill(0), dernier: null, partenaires: new Set() });
  const missions = o.missions.slice();
  o.sousMissions.forEach(x => { if (x.mission && !missions.includes(x.mission)) missions.push(x.mission); });
  const cleDe = (mission, smId) => (smId && smById.has(smId) ? 'sm:' + smId : 'm:' + (mission || SANS_MISSION) + '|hors');
  const ligne = (mission, smId) => {
    const k = cleDe(mission, smId);
    if (!lignes.has(k)) {
      const sm = smById.get(smId);
      lignes.set(k, sm ? vide(k, 'sm', sm.nom, sm.mission) : vide(k, 'sm', HORS_SOUS_MISSION, mission || SANS_MISSION));
    }
    return lignes.get(k);
  };
  o.sousMissions.forEach(x => ligne(x.mission, x.id));
  o.projets.forEach(p => {
    const l = ligne(p.mission, p.sousMissionId);
    if (p.actif) {
      l.projets++; l.montant += p.montant || 0;
      const e = p.stage || 'Sans étape'; l.etapes[e] = (l.etapes[e] || 0) + 1;
      (p.partnerIds || []).forEach(id => l.partenaires.add(id));
    } else { l.clos++; if (p.concretise) l.concretises++; }
  });
  const viaProjet = (x) => { const p = (x.projectIds || []).map(id => pById.get(id)).find(Boolean); return p ? [p.mission, p.sousMissionId] : null; };
  o.actions.forEach(a => {
    if (a.done) return;
    const [m, sm] = a.sousMissionId ? [a.mission || (smById.get(a.sousMissionId) || {}).mission, a.sousMissionId] : (viaProjet(a) || [a.mission, null]);
    const l = ligne(m, sm);
    l.actions++;
    if (a.due && a.due < now - J / 2) l.retards++;
  });
  o.echanges.forEach(e => {
    if (!e.date) return;
    const [m, sm] = e.sousMissionId ? [(smById.get(e.sousMissionId) || {}).mission || e.mission, e.sousMissionId] : (viaProjet(e) || [e.mission, null]);
    if (!m && !sm) return;
    const l = ligne(m, sm);
    if (e.date >= now - 90 * J && e.date <= now + J) l.echanges90++;
    const d = new Date(e.date * 1000), i = 11 - (moisNow - (d.getUTCFullYear() * 12 + d.getUTCMonth()));
    if (i >= 0 && i < 12) l.serie[i]++;
    if (e.date <= now + J && (!l.dernier || e.date > l.dernier)) l.dernier = e.date;
    (e.partnerIds || []).forEach(id => l.partenaires.add(id));
  });
  const cumuler = (dest, l) => {
    ['projets', 'clos', 'concretises', 'montant', 'actions', 'retards', 'echanges90'].forEach(k => { dest[k] += l[k]; });
    Object.keys(l.etapes).forEach(e => { dest.etapes[e] = (dest.etapes[e] || 0) + l.etapes[e]; });
    l.serie.forEach((v, i) => { dest.serie[i] += v; });
    if (l.dernier && (!dest.dernier || l.dernier > dest.dernier)) dest.dernier = l.dernier;
    l.partenaires.forEach(id => dest.partenaires.add(id));
  };
  const total = vide('total', 'total', 'Total', '');
  const sortie = [];
  const toutes = missions.concat(Array.from(lignes.values()).map(l => l.mission).filter((m, i, t) => m && !missions.includes(m) && t.indexOf(m) === i));
  toutes.forEach(m => {
    const enfants = Array.from(lignes.values()).filter(l => l.mission === m)
      .sort((a, b) => (a.label === HORS_SOUS_MISSION) - (b.label === HORS_SOUS_MISSION));
    const vides = enfants.every(l => !l.projets && !l.clos && !l.actions && !l.serie.some(Boolean) && !l.dernier);
    if (m === SANS_MISSION && vides) return;
    const lm = vide('m:' + m, 'mission', m, m);
    enfants.forEach(l => cumuler(lm, l));
    cumuler(total, lm);
    sortie.push(lm);
    enfants.filter(l => l.label !== HORS_SOUS_MISSION || l.projets || l.clos || l.actions || l.serie.some(Boolean)).forEach(l => sortie.push(l));
  });
  sortie.push(total);
  return sortie.map(l => Object.assign(l, {
    partenaires: l.partenaires.size,
    recence: l.dernier ? Math.max(0, Math.floor((now - l.dernier) / J)) : null,
    conversion: (l.clos ? l.concretises / l.clos : null)
  }));
}

// Disposition de la carte : missions autour du tronc, branches en éventail
// vers l'extérieur, feuilles en arc au bout de chaque branche.
function dispositionCarte(carte, cx, cy, opts) {
  const o = Object.assign({ rMission: 180, rBranche: 128, rFeuille: 30, maxFeuilles: 14 }, opts || {});
  const pos = {};
  const n = carte.length || 1;
  const deg = Math.PI / 180;
  carte.forEach((m, i) => {
    const a = (n === 4 ? -135 + i * 90 : -90 + i * 360 / n) * deg;
    const mx = cx + o.rMission * Math.cos(a), my = cy + o.rMission * Math.sin(a);
    pos[m.id] = { x: mx, y: my, a };
    const k = m.branches.length;
    const ouverture = Math.min(140, 34 * Math.max(k - 1, 0)) * deg;
    m.branches.forEach((b, j) => {
      const ab = k > 1 ? a - ouverture / 2 + ouverture * j / (k - 1) : a;
      const bx = mx + o.rBranche * Math.cos(ab), by = my + o.rBranche * Math.sin(ab);
      const cle = b.id || (m.id + '|hors');
      pos[cle] = { x: bx, y: by, a: ab };
      const f = b.feuilles.slice(0, o.maxFeuilles);
      f.forEach((id, l) => {
        // Au-delà de huit feuilles, un second arc un peu plus loin.
        const rang = l < 8 ? 0 : 1;
        const dans = rang ? f.length - 8 : Math.min(f.length, 8);
        const idx = rang ? l - 8 : l;
        const e = Math.min(150, 18 * Math.max(dans - 1, 0)) * deg;
        const af = dans > 1 ? ab - e / 2 + e * idx / (dans - 1) : ab;
        const r = o.rFeuille + rang * 16;
        pos[cle + '>' + id] = { x: bx + r * Math.cos(af), y: by + r * Math.sin(af), a: af };
      });
    });
  });
  return pos;
}

// Disposition radiale : chaque sous-arbre reçoit un secteur proportionnel
// à son nombre de feuilles ; la profondeur donne le cercle.
function dispositionRadiale(arbre, cx, cy, rayon) {
  const feuilles = new Map();
  const compter = (id) => { const e = arbre.enfants.get(id) || []; const n = e.length ? e.reduce((t, k) => t + compter(k), 0) : 1; feuilles.set(id, n); return n; };
  compter(arbre.racine);
  const prof = Math.max(1, ...arbre.profondeur.values());
  const pos = {};
  const placer = (id, a0, a1) => {
    const d = arbre.profondeur.get(id);
    const a = (a0 + a1) / 2;
    // Le premier cercle reste près du centre : ses libellés ont la place de s'écrire.
    const r = d === 0 ? 0 : prof >= 4 ? rayon * [0, 0.3, 0.52, 0.76, 1][Math.min(d, 4)]
      : prof >= 3 ? rayon * [0, 0.4, 0.72, 1][Math.min(d, 3)] : rayon * (d / prof);
    pos[id] = { x: +(cx + r * Math.cos(a)).toFixed(1), y: +(cy + r * Math.sin(a)).toFixed(1), angle: a, depth: d, a0, a1 };
    let debut = a0;
    (arbre.enfants.get(id) || []).forEach(k => { const part = (a1 - a0) * feuilles.get(k) / feuilles.get(id); placer(k, debut, debut + part); debut += part; });
  };
  placer(arbre.racine, -Math.PI / 2, 1.5 * Math.PI);
  return pos;
}

// Export : triplets lisibles (TSV) et JSON-LD minimal.
function exporterTriplets(g) {
  const lib = (id) => String((g.nodes.get(id) || {}).label || id).replace(/\s+/g, ' ');
  const rel = (k) => (KG_RELATIONS.find(r => r.cle === k) || { label: k }).label;
  return ['sujet\tclasse sujet\trelation\tobjet\tclasse objet'].concat(g.triples.map(([s, p, o]) =>
    [lib(s), kgClasse(s), rel(p), lib(o), kgClasse(o)].join('\t'))).join('\n');
}
function exporterJsonLd(g) {
  const graph = Array.from(g.nodes.values()).map(n => {
    const o = { '@id': 'sequoia:' + n.id.replace(/[^\w:.-]/g, '_'), '@type': 'sequoia:' + n.classe, 'rdfs:label': n.label };
    g.triples.filter(t => t[0] === n.id).forEach(([, p, b]) => {
      const k = 'sequoia:' + p;
      const v = { '@id': 'sequoia:' + b.replace(/[^\w:.-]/g, '_') };
      o[k] = o[k] ? [].concat(o[k], v) : v;
    });
    return o;
  });
  return JSON.stringify({ '@context': { sequoia: 'https://sequoia.univ-rennes.fr/ontologie#', rdfs: 'http://www.w3.org/2000/01/rdf-schema#' }, '@graph': graph }, null, 2);
}

if (typeof window !== 'undefined') {

  window.espace = {
    KG_CLASSES, KG_RELATIONS, kgClasse, construireGrapheMetier, arbreMetier, dispositionRadiale, carteMetier, dispositionCarte, HORS_SOUS_MISSION, analyseMetier, ETATS, ETATS_SEUILS, etatsProjet, exporterTriplets, exporterJsonLd,
    TD_VUES, TD_HORIZON_JOURS, vueTodoContient, TD_TYPES, typeAction, TD_HORIZONS, horizonAction, matriceMissionHorizon, chargeJours, TD_5S, diagnostic5S, lireSousTaches, ecrireSousTaches, decouperSuites, extraireMission,
    missionAction, resumeMissions, SANS_MISSION,
    moisDe, serieMensuelle, avancementTemps, joursAvant, segmentAnnee,
    topPartenaires, grouper, alertesEspace, dispositionGraphe, lireLiens, ecrireLiens,
    structuresAvantContacts, estCoteCluster, parentsDeContacts, contactsDesStructures
  };
}
