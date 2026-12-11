// Tests des fonctions pures de espace.js. Même harnais que pilotage.test.mjs.
import fs from 'node:fs';
import vm from 'node:vm';

const src = ['../common.js', '../pilotage.js', '../espace.js']
  .map(f => fs.readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
const sandbox = { console, window: {}, document: undefined };
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const e = sandbox.window.espace;

let pass = 0, fail = 0;
function eq(actual, expected, label) {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a === b) pass++;
  else { fail++; console.log(`FAIL  ${label}\n      got:      ${a}\n      expected: ${b}`); }
}
const D = (y, m, d) => Date.UTC(y, m - 1, d) / 1000;
const NOW = D(2026, 9, 8);

// ---- Temps ----
eq(e.moisDe(D(2026, 3, 14)), '2026-03', 'moisDe');
eq(e.moisDe(null), null, 'moisDe: vide');
const serie = e.serieMensuelle([D(2026, 9, 1), D(2026, 9, 7), D(2026, 8, 3), D(2025, 1, 1)], NOW, 3);
eq(serie.map(m => [m.key, m.count]), [['2026-07', 0], ['2026-08', 1], ['2026-09', 2]], 'serieMensuelle: mois vides gardés, hors fenêtre ignoré');
eq(e.avancementTemps(D(2026, 9, 1), D(2026, 9, 11), D(2026, 9, 6)), 0.5, 'avancementTemps: moitié');
eq(e.avancementTemps(D(2026, 9, 1), D(2026, 9, 11), D(2027, 1, 1)), 1, 'avancementTemps: borné à 1');
eq(e.avancementTemps(null, D(2026, 9, 11), NOW), null, 'avancementTemps: sans début');
eq(e.joursAvant(D(2026, 9, 10), NOW), 2, 'joursAvant: futur positif');
eq(e.joursAvant(D(2026, 9, 1), NOW), -7, 'joursAvant: passé négatif');

// ---- Frise ----
eq(e.segmentAnnee(D(2026, 1, 1), D(2027, 1, 1), 2026), { left: 0, width: 100, coupeAvant: false, coupeApres: false }, 'segmentAnnee: année pleine');
const s = e.segmentAnnee(D(2025, 6, 1), D(2026, 7, 2), 2026);
eq([s.left, s.coupeAvant, s.coupeApres], [0, true, false], 'segmentAnnee: commencé avant');
eq(Math.round(s.width), 50, 'segmentAnnee: jusqu’à mi-année');
eq(e.segmentAnnee(D(2026, 7, 2), null, 2026).coupeApres, true, 'segmentAnnee: sans fin court jusqu’au bout');
eq(e.segmentAnnee(D(2024, 1, 1), D(2024, 6, 1), 2026), null, 'segmentAnnee: hors année');
eq(e.segmentAnnee(null, D(2026, 6, 1), 2026), null, 'segmentAnnee: sans début');

// ---- Classements ----
const top = e.topPartenaires(
  [{ partnerIds: [1, 2], stage: 'Montage' }, { partnerIds: [1], stage: 'Projet lancé' }, { partnerIds: [3], stage: 'Abandonné' }],
  [{ partnerIds: [2] }, { partnerIds: [2] }, { partnerIds: [3] }], 5);
eq(top.map(t => [t.id, t.projets, t.echanges]), [[1, 2, 0], [2, 1, 2], [3, 0, 1]], 'topPartenaires: projets actifs puis échanges, abandon ignoré');
const g = e.grouper([{ k: 'b' }, { k: 'a' }, { k: '' }, { k: 'z' }], x => x.k, ['a', 'b', 'c'], 'Vide');
eq(g.map(x => [x.cle, x.elements.length]), [['a', 1], ['b', 1], ['c', 0], ['Vide', 1], ['z', 1]], 'grouper: ordre imposé, colonnes vides gardées');

// ---- Alertes ----
const al = e.alertesEspace({
  projets: [{ id: 1, title: 'P1', stage: 'Montage', echeance: D(2026, 9, 20) },
    { id: 2, title: 'P2', stage: 'Abandonné', echeance: D(2026, 9, 10) },
    { id: 3, title: 'P3', stage: 'Montage', echeance: D(2026, 12, 20) }],
  actions: [{ id: 5, label: 'A5', due: D(2026, 9, 1), done: false }, { id: 6, label: 'A6', due: D(2026, 9, 1), done: true },
    { id: 7, label: 'A7', due: D(2026, 9, 12), done: false }, { id: 8, label: 'A8', due: D(2026, 10, 30), done: false }]
}, NOW, { vues: ['action:7'] });
eq(al.map(a => [a.id, a.jours, a.vue]), [['action:5', -7, false], ['action:7', 4, true], ['projet:1', 12, false]], 'alertesEspace: retard, semaine, échéance 30 j ; clos, fait et lointain exclus');

// ---- Graphe ----
const nodes = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
const pos1 = e.dispositionGraphe(nodes, [['a', 'b'], ['b', 'c']], 400, 300);
const pos2 = e.dispositionGraphe(nodes, [['a', 'b'], ['b', 'c']], 400, 300);
eq(pos1, pos2, 'dispositionGraphe: déterministe');
eq(Object.values(pos1).every(p => p.x >= 40 && p.x <= 360 && p.y >= 40 && p.y <= 260), true, 'dispositionGraphe: dans le cadre');
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
eq(dist(pos1.a, pos1.b) < dist(pos1.a, pos1.d), true, 'dispositionGraphe: voisins plus proches que non reliés');
eq(e.dispositionGraphe([], [], 100, 100), {}, 'dispositionGraphe: vide');

// ---- Liens ----
eq(e.lireLiens('Dossier ANR | https://drive.example/x\nhttps://site.example\npas une url\n'),
  [{ libelle: 'Dossier ANR', url: 'https://drive.example/x' }, { libelle: 'https://site.example', url: 'https://site.example' }], 'lireLiens');
eq(e.ecrireLiens([{ libelle: 'Dossier', url: 'https://a.b' }, { libelle: 'https://c.d', url: 'https://c.d' }]), 'Dossier | https://a.b\nhttps://c.d', 'ecrireLiens');

// ---- Formulaire : structures avant contacts, contacts filtrés ----
{
  const cols = [
    { id: 'Date' }, { id: 'Partenaire_s_', s: 1 }, { id: 'Contact_s_partenaire', c: 1 }, { id: 'Objet' },
    { id: 'Contact_s_cluster', c: 1 }, { id: 'Etablissement_Cluster', s: 1 }, { id: 'Laboratoire_Cluster', s: 1 }, { id: 'CR' }
  ];
  eq(e.structuresAvantContacts(cols, c => !!c.s, c => !!c.c).map(c => c.id),
    ['Date', 'Partenaire_s_', 'Etablissement_Cluster', 'Laboratoire_Cluster', 'Contact_s_partenaire', 'Contact_s_cluster', 'Objet', 'CR'],
    'structuresAvantContacts: un bloc structures puis contacts, à la place du premier');
  const opp = [{ id: 'Partenaire_s_', s: 1 }, { id: 'Equipe_s_Cluster', s: 1 }, { id: 'Laboratoire_s_Cluster', s: 1 },
    { id: 'Etablissement_s_Cluster', s: 1 }, { id: 'Contact_s_Cluster', c: 1 }];
  eq(e.structuresAvantContacts(opp, c => !!c.s, c => !!c.c).map(c => c.id),
    ['Partenaire_s_', 'Etablissement_s_Cluster', 'Laboratoire_s_Cluster', 'Equipe_s_Cluster', 'Contact_s_Cluster'],
    'structuresAvantContacts: partenaire, puis établissement > labo > équipe');
  eq(e.structuresAvantContacts([{ id: 'A' }, { id: 'B', c: 1 }], c => !!c.s, c => !!c.c).map(c => c.id), ['A', 'B'],
    'structuresAvantContacts: sans structure, ordre inchangé');
  const structs = [{ id: 'Partenaire_s_' }, { id: 'Etablissement_Cluster' }, { id: 'Laboratoire_Cluster' }, { id: 'Equipe_Cluster' }];
  eq(e.parentsDeContacts({ id: 'Contact_s_cluster' }, structs), ['Etablissement_Cluster', 'Laboratoire_Cluster', 'Equipe_Cluster'], 'parentsDeContacts: côté Cluster');
  eq(e.parentsDeContacts({ id: 'Contact_s_partenaire' }, structs), ['Partenaire_s_'], 'parentsDeContacts: côté partenaire');
  eq(e.parentsDeContacts({ id: 'Contact_s_Cluster' }, [{ id: 'Partenaire_s_' }]), ['Partenaire_s_'], 'parentsDeContacts: repli sur toutes');
  const contacts = [{ id: 1, structureIds: [45] }, { id: 2, structureIds: [164, 91, 66] }, { id: 3, structureIds: [223] }, { id: 4, structureIds: [] }];
  eq(e.contactsDesStructures(contacts, [], []), null, 'contactsDesStructures: pas de structure, pas de filtre');
  eq(e.contactsDesStructures(contacts, [66, 223], []), [2, 3], 'contactsDesStructures: rattachés à une structure');
  eq(e.contactsDesStructures(contacts, [45], [4]), [1, 4], 'contactsDesStructures: déjà retenus gardés');
}

// ---- Missions ----
eq(e.missionAction('Formation', 'Recherche partenariale'), 'Formation', 'missionAction: la mission propre prime');
eq(e.missionAction('', 'Recherche partenariale'), 'Recherche partenariale', 'missionAction: héritée du projet');
eq(e.missionAction(null, null), '', 'missionAction: aucune');
{
  const M = ['Recherche partenariale', 'Formation'];
  const projets = [{ id: 1, mission: 'Recherche partenariale', actif: true, montant: 200000 }, { id: 2, mission: 'Recherche partenariale', actif: false, montant: 100000 },
    { id: 3, mission: 'Formation', actif: true, montant: 0 }];
  const actions = [{ mission: 'Recherche partenariale', done: false, due: D(2026, 9, 1) }, { mission: 'Recherche partenariale', done: false, due: D(2026, 9, 20) },
    { mission: 'Formation', done: true, doneOn: '2026-09-05' }, { mission: '', done: false, due: null }];
  const echanges = [{ date: D(2026, 9, 3), projectIds: [1] }, { date: D(2026, 8, 1), projectIds: [3] }];
  const r = e.resumeMissions(M, projets, actions, echanges, NOW);
  eq(r.map(b => b.mission), ['Recherche partenariale', 'Formation', 'Sans mission'], 'resumeMissions: ordre fixé, « Sans mission » si besoin');
  eq([r[0].projetsActifs, r[0].montant, r[0].ouvertes, r[0].retard, r[0].derniere], [1, 200000, 2, 1, D(2026, 9, 3)], 'resumeMissions: recherche partenariale');
  eq([r[1].projetsActifs, r[1].ouvertes, r[1].derniere], [1, 0, D(2026, 9, 5)], 'resumeMissions: dernière activité = action soldée la plus récente');
  eq(e.resumeMissions(M, [], [], [], NOW).map(b => b.mission), M, 'resumeMissions: pas de « Sans mission » vide');
}

// ---- To-do ----
{
  const base = { source: 'table', done: false, due: null, start: null, statut: '', mission: 'Formation', projectId: 7 };
  const a = (o) => Object.assign({}, base, o);
  eq(e.vueTodoContient('aujourdhui', a({ due: D(2026, 9, 6) }), NOW), true, 'todo: en retard → Aujourd’hui');
  eq(e.vueTodoContient('aujourdhui', a({ due: D(2026, 9, 8) }), NOW), true, 'todo: aujourd’hui → Aujourd’hui');
  eq(e.vueTodoContient('aujourdhui', a({ due: D(2026, 9, 9) }), NOW), false, 'todo: demain hors Aujourd’hui');
  eq(e.vueTodoContient('avenir', a({ due: D(2026, 9, 9) }), NOW), true, 'todo: demain → À venir');
  eq(e.vueTodoContient('avenir', a({ due: D(2026, 10, 30) }), NOW), false, 'todo: au-delà de 14 j hors À venir');
  eq(e.vueTodoContient('aujourdhui', a({ due: D(2026, 9, 6), statut: 'En attente' }), NOW), false, 'todo: en attente hors Aujourd’hui');
  eq(e.vueTodoContient('attente', a({ statut: 'En attente' }), NOW), true, 'todo: vue En attente');
  eq(e.vueTodoContient('reception', a({ mission: '', projectId: null }), NOW), true, 'todo: ni date ni mission ni projet → réception');
  eq(e.vueTodoContient('reception', a({ source: 'interaction' }), NOW), true, 'todo: suite d’échange → réception');
  eq(e.vueTodoContient('unjour', a({}), NOW), true, 'todo: classée sans date → Quelque jour');
  eq(e.vueTodoContient('mission:Formation', a({}), NOW), true, 'todo: vue mission');
  eq(e.vueTodoContient('projet:7', a({}), NOW), true, 'todo: vue projet');
  eq(e.vueTodoContient('toutes', a({ done: true }), NOW), false, 'todo: une faite sort des vues ouvertes');
  eq(e.vueTodoContient('faites', a({ done: true }), NOW), true, 'todo: vue Terminées');
}
eq(e.lireSousTaches('[x] Relire le draft\n[ ] Envoyer\n- Appeler\n\n'), [{ fait: true, texte: 'Relire le draft' }, { fait: false, texte: 'Envoyer' }, { fait: false, texte: 'Appeler' }], 'lireSousTaches');
eq(e.ecrireSousTaches([{ fait: true, texte: 'A' }, { fait: false, texte: ' B ' }, { fait: false, texte: '' }]), '[x] A\n[ ] B', 'ecrireSousTaches');
{
  const r = e.decouperSuites('Corentin : condenser les slides avant Noël. Corentin / Mathieu : consolider le benchmark. Mathieu : intégrer les contributions ; échange PUI de Brest le 15/12', 'Mathieu');
  eq(r.map(x => x.texte), ['Corentin : condenser les slides avant Noël', 'Corentin / Mathieu : consolider le benchmark', 'Mathieu : intégrer les contributions', 'échange PUI de Brest le 15/12'], 'decouperSuites: découpe par responsable et « ; »');
  eq(r.map(x => x.retenue), [false, true, true, true], 'decouperSuites: coche ce qui revient à moi ou à personne');
  eq(r[1].qui, 'Corentin / Mathieu', 'decouperSuites: responsable repéré');
  eq(e.decouperSuites('Relancer Thales\nEnvoyer la note', 'Mathieu').map(x => [x.texte, x.retenue]), [['Relancer Thales', true], ['Envoyer la note', true]], 'decouperSuites: une ligne par tâche');
}
{
  const M = ['Recherche partenariale', 'Transfert de technologies', 'Formation', "Animation de l'écosystème"];
  eq(e.extraireMission('Préparer le webinaire +animation lundi', M), { mission: "Animation de l'écosystème", reste: 'Préparer le webinaire lundi' }, 'extraireMission: préfixe');
  eq(e.extraireMission('Relancer +transfert', M).mission, 'Transfert de technologies', 'extraireMission: transfert');
  eq(e.extraireMission('Budget +10%', M), { mission: '', reste: 'Budget +10%' }, 'extraireMission: pas de mission, texte intact');
}


// ---- 5S ----
{
  const NOW = new Date(Date.UTC(2026, 11, 9));
  const D = (y, m, d) => Date.UTC(y, m, d) / 1000;
  const a = (o) => Object.assign({ id: 'act:' + Math.random(), source: 'table', done: false, label: 'Relancer Thales', mission: 'Formation', due: D(2026, 11, 12), statut: '' }, o);
  eq(e.typeAction('Relancer Thales').cle, 'ecrire', '5S: relancer → écrire');
  eq(e.typeAction('Appeler la Région').cle, 'appeler', '5S: appeler');
  eq(e.typeAction('Préparer la note comparative').cle, 'rediger', '5S: préparer → rédiger (accents)');
  eq(e.typeAction('Mathieu : organiser un point').cle, 'reunir', '5S: préfixe d’attribution ignoré');
  eq(e.typeAction('Soutenance le 17/12').cle, 'reunir', '5S: soutenance → réunir');
  eq(e.typeAction('Budget 2027').cle, 'autre', '5S: sans verbe');
  eq(e.horizonAction(a({ due: D(2026, 11, 1) }), NOW), 'retard', '5S: horizon retard');
  eq(e.horizonAction(a({ due: D(2026, 11, 9) }), NOW), 'jour', '5S: horizon jour');
  eq(e.horizonAction(a({ due: D(2026, 11, 16) }), NOW), 'semaine', '5S: horizon 7 jours');
  eq(e.horizonAction(a({ due: D(2027, 0, 5) }), NOW), 'mois', '5S: horizon 30 jours');
  eq(e.horizonAction(a({ due: null }), NOW), 'sansdate', '5S: horizon sans date');
  eq(e.horizonAction(a({ statut: 'En attente' }), NOW), 'attente', '5S: horizon en attente');
  const liste = [
    a({ id: 'act:1' }),
    a({ id: 'act:2', mission: '', label: 'Appeler la Région' }),
    a({ id: 'act:3', due: D(2026, 9, 1), label: 'Envoyer la note' }),
    a({ id: 'int:4', source: 'interaction', due: null, dateEchange: D(2026, 5, 1), label: 'Envoyer le dossier' }),
    a({ id: 'act:5', label: 'Budget 2027' }),
    a({ id: 'act:6', label: 'relancer thales' }),
    a({ id: 'act:7', done: true })
  ];
  const d = e.diagnostic5S(liste, NOW, { revue: '2026-12-05' });
  const ax = Object.fromEntries(d.axes.map(x => [x.cle, x]));
  eq(d.ouvertes, 6, '5S: six actions ouvertes');
  eq(ax.trier.ids.sort(), ['act:3', 'int:4'], '5S trier: retard > 30 j et vieille suite');
  eq(ax.ranger.ids.sort(), ['act:2', 'int:4'], '5S ranger: sans mission, suite brute');
  eq(ax.nettoyer.ids.sort(), ['act:1', 'act:3', 'act:6'], '5S nettoyer: retard et doublons (act:1 et act:6)');
  eq(ax.standardiser.ids, ['act:5'], '5S standardiser: sans verbe');
  eq(ax.maintenir.score, 100, '5S maintenir: revue de moins de 7 j');
  eq(e.diagnostic5S(liste, NOW, {}).axes[4].score, 0, '5S maintenir: jamais faite');
  const mat = e.matriceMissionHorizon(liste, ['Formation', 'Recherche partenariale'], NOW);
  eq(mat.lignes.map(l => l.mission), ['Formation', 'Recherche partenariale', 'Sans mission'], '5S matrice: missions puis sans mission');
  eq(mat.lignes[0].cellules.retard, 1, '5S matrice: un retard en Formation');
  const ch = e.chargeJours(liste, NOW, 7);
  eq(ch[0].nombre, 1, '5S charge: le retard compte aujourd’hui');
  eq(ch[3].nombre, 4, '5S charge: quatre actions dans 3 jours');
}


// ---- Graphe du métier ----
{
  const g = e.construireGrapheMetier({
    missions: ['Formation', 'Recherche partenariale'],
    projets: [{ id: 1, title: 'Chaire', mission: 'Recherche partenariale', type: 'Chaire', partnerIds: [10], teamIds: [20], contactIds: [100] },
              { id: 2, title: 'Interne', mission: '', type: '', partnerIds: [], teamIds: [], contactIds: [] }],
    structures: [{ id: 10, name: 'Thales' }, { id: 20, name: 'IRISA' }],
    contacts: [{ id: 100, name: 'Anne', structureIds: [10] }],
    echanges: [{ id: 5, objet: 'Cadrage', projectIds: [1], partnerIds: [10], contactIds: [100] }],
    actions: [{ id: 'act:7', label: 'Relancer Thales', projectIds: [1], partnerIds: [10], interactionIds: [5] },
              { id: 'act:8', label: 'Préparer le cours', mission: 'Formation', projectIds: [] }]
  });
  eq(g.nodes.has('m:Sans mission'), true, 'kg: « Sans mission » quand un projet n’en a pas');
  eq(Array.from(g.adj.get('moi')).sort(), ['m:Formation', 'm:Recherche partenariale', 'm:Sans mission'], 'kg: Mon métier porte les missions');
  eq(g.triples.some(t => t[0] === 'p:1' && t[1] === 'associe' && t[2] === 's:10'), true, 'kg: projet associe partenaire');
  eq(g.triples.some(t => t[0] === 'p:1' && t[1] === 'mobilise' && t[2] === 's:20'), true, 'kg: projet mobilise équipe');
  eq(g.triples.some(t => t[0] === 'a:act:8' && t[1] === 'actionMission' && t[2] === 'm:Formation'), true, 'kg: action sans projet → sa mission');
  const t = e.arbreMetier(g, 'moi', { classes: ['action', 'structure'] });
  eq(t.enfants.get('moi').length, 3, 'kg arbre: les missions au premier cercle');
  eq(t.enfants.get('m:Recherche partenariale'), ['p:1'], 'kg arbre: les projets dans leur mission');
  eq(t.enfants.get('m:Formation'), ['a:act:8'], 'kg arbre: action sans projet sous sa mission');
  eq(t.enfants.get('p:1').sort(), ['a:act:7', 's:10', 's:20'], 'kg arbre: partenaires et actions du projet');
  const t2 = e.arbreMetier(g, 's:10', {});
  eq(t2.profondeur.get('p:1'), 1, 'kg ego: un projet voisin du partenaire');
  eq(t2.profondeur.get('m:Recherche partenariale'), 2, 'kg ego: sa mission au second cercle');
  const pos = e.dispositionRadiale(t, 400, 300, 250);
  eq(pos.moi.x === 400 && pos.moi.y === 300, true, 'kg disposition: racine au centre');
  eq(Math.round(Math.hypot(pos['p:1'].x - 400, pos['p:1'].y - 300)), Math.round(250 * 0.72), 'kg disposition: un projet au 2e cercle');
  eq(e.exporterTriplets(g).split('\n')[0].startsWith('sujet'), true, 'kg export: entête TSV');
  eq(JSON.parse(e.exporterJsonLd(g))['@graph'].length, g.nodes.size, 'kg export: un nœud JSON-LD par nœud');
}

// ---- Graphe du métier : sous-missions ----
{
  const g = e.construireGrapheMetier({
    missions: ['Transfert de technologies'],
    sousMissions: [{ id: 6, nom: 'Pool d’ingénieurs', mission: 'Transfert de technologies' }, { id: 7, nom: 'Porteurs de technos', mission: 'Transfert de technologies' }],
    projets: [{ id: 1, title: 'EoS-FM', mission: 'Transfert de technologies', sousMissionId: 6, partnerIds: [10], teamIds: [], contactIds: [] },
              { id: 2, title: 'Sans SM', mission: 'Transfert de technologies', partnerIds: [], teamIds: [], contactIds: [] }],
    structures: [{ id: 10, name: 'OBELIX' }],
    echanges: [{ id: 5, objet: 'BIANNCA', sousMissionId: 7, projectIds: [] }, { id: 9, objet: 'Kick-off', sousMissionId: 6, projectIds: [1] }],
    actions: [{ id: 'act:1', label: 'Relancer Manitou', mission: 'Transfert de technologies', sousMissionId: 7, projectIds: [] },
              { id: 'act:2', label: 'Note pool', projectIds: [1] }]
  });
  eq(g.triples.some(t => t[0] === 'm:Transfert de technologies' && t[1] === 'comprend' && t[2] === 'sm:6'), true, 'kg sm: la mission comprend ses sous-missions');
  eq(g.triples.some(t => t[0] === 'p:1' && t[1] === 'releveDeSM' && t[2] === 'sm:6'), true, 'kg sm: projet → sa sous-mission');
  eq(g.triples.some(t => t[0] === 'p:1' && t[1] === 'releveDe'), false, 'kg sm: pas de lien direct à la mission');
  eq(g.triples.some(t => t[0] === 'a:act:1' && t[1] === 'actionSousMission' && t[2] === 'sm:7'), true, 'kg sm: action sans projet → sa sous-mission');
  const t = e.arbreMetier(g, 'moi', { classes: ['action'] });
  eq(t.enfants.get('m:Transfert de technologies'), ['sm:6', 'sm:7', 'p:2'], 'kg sm arbre: sous-missions (ordre de la table) puis projets sans sous-mission');
  eq(t.enfants.get('sm:6'), ['p:1'], 'kg sm arbre: projet sous sa sous-mission');
  eq(t.enfants.get('sm:7'), ['a:act:1'], 'kg sm arbre: action sous sa sous-mission');
  eq(t.enfants.get('p:1'), ['a:act:2'], 'kg sm arbre: un cercle de plus autour du projet');
  eq(t.profondeur.get('a:act:2'), 4, 'kg sm arbre: profondeur 4');
  const te = e.arbreMetier(g, 'moi', { classes: ['echange'] });
  eq(te.enfants.get('sm:7'), ['e:5', 'a:act:1'], 'kg sm arbre: échange sans projet sous sa sous-mission si demandé');
  eq(te.enfants.get('p:1'), ['e:9'], 'kg sm arbre: échange d’un projet sous le projet');
  const pos = e.dispositionRadiale(t, 0, 0, 100);
  eq(Math.round(Math.hypot(pos['sm:6'].x, pos['sm:6'].y)), 52, 'kg sm disposition: sous-missions au 2e cercle');
}

// ---- Carte des missions ----
{
  const g = e.construireGrapheMetier({
    missions: ['Recherche partenariale', 'Transfert de technologies'],
    sousMissions: [{ id: 2, nom: 'CIFRE', mission: 'Recherche partenariale' }, { id: 4, nom: 'Laboratoires communs', mission: 'Recherche partenariale' }],
    projets: [{ id: 1, title: 'CIFRE ANTAI', mission: 'Recherche partenariale', sousMissionId: 2, partnerIds: [], teamIds: [], contactIds: [] },
              { id: 3, title: 'ANR GENESIS', mission: 'Recherche partenariale', partnerIds: [], teamIds: [], contactIds: [] }],
    actions: [{ id: 'act:1', label: 'Relancer Orange', mission: 'Recherche partenariale', sousMissionId: 2, projectIds: [] },
              { id: 'act:2', label: 'Signer', projectIds: [1] }]
  });
  const c = e.carteMetier(g);
  eq(c.map(m => m.label), ['Recherche partenariale', 'Transfert de technologies'], 'carte: une entrée par mission, même vide');
  eq(c[0].branches.map(b => b.label), ['CIFRE', 'Laboratoires communs', e.HORS_SOUS_MISSION], 'carte: sous-missions dans l’ordre, puis le hors sous-mission');
  eq(c[0].branches[0].feuilles, ['p:1', 'a:act:1'], 'carte: projets puis actions sans projet');
  eq(c[0].branches[1].feuilles, [], 'carte: sous-mission vide gardée');
  eq(c[0].branches[2].feuilles, ['p:3'], 'carte: projet sans sous-mission sous « Hors sous-mission »');
  eq(e.carteMetier(g, { garder: n => n.classe !== 'action' })[0].branches[0].feuilles, ['p:1'], 'carte: le filtre s’applique aux feuilles');
  const pos = e.dispositionCarte(c, 500, 380);
  eq(Math.round(Math.hypot(pos['m:Recherche partenariale'].x - 500, pos['m:Recherche partenariale'].y - 380)), 180, 'carte: missions à distance du tronc');
  eq(!!pos['sm:2>p:1'] && !!pos['m:Recherche partenariale|hors>p:3'], true, 'carte: une position par feuille, clé branche>feuille');
}

// ---- Analyse du métier ----
{
  const now = Date.UTC(2026, 11, 10);
  const j = (y, m, d) => Date.UTC(y, m, d) / 1000;
  const a = e.analyseMetier({
    missions: ['Recherche partenariale', 'Formation'],
    sousMissions: [{ id: 2, nom: 'CIFRE', mission: 'Recherche partenariale' }, { id: 4, nom: 'Chaires', mission: 'Recherche partenariale' }],
    projets: [
      { id: 1, mission: 'Recherche partenariale', sousMissionId: 2, stage: 'Montage', montant: 200000, actif: true, partnerIds: [10] },
      { id: 3, mission: 'Recherche partenariale', sousMissionId: 2, stage: 'Concrétisé', montant: 0, actif: false, concretise: true, partnerIds: [11] },
      { id: 5, mission: 'Recherche partenariale', stage: 'Idée', montant: 0, actif: true, partnerIds: [12] }],
    actions: [
      { mission: '', projectIds: [1], due: j(2026, 11, 1) },
      { mission: 'Recherche partenariale', sousMissionId: 4, due: j(2026, 11, 20) },
      { mission: 'Recherche partenariale', sousMissionId: 4, done: true }],
    echanges: [
      { date: j(2026, 11, 5), sousMissionId: 2, partnerIds: [13] },
      { date: j(2026, 6, 5), projectIds: [5] },
      { date: j(2025, 0, 5), sousMissionId: 2 }]
  }, now);
  const L = (id) => a.find(l => l.id === id);
  eq(a.map(l => l.id), ['m:Recherche partenariale', 'sm:2', 'sm:4', 'm:Recherche partenariale|hors', 'm:Formation', 'total'], 'analyse: mission, ses sous-missions, hors sous-mission, puis total');
  eq([L('sm:2').projets, L('sm:2').montant, L('sm:2').clos, L('sm:2').conversion], [1, 200000, 1, 1], 'analyse: portefeuille actif, clos et conversion');
  eq([L('sm:2').actions, L('sm:2').retards], [1, 1], 'analyse: une action prend la sous-mission de son projet ; retard compté');
  eq([L('sm:4').actions, L('sm:4').retards], [1, 0], 'analyse: actions faites ignorées');
  eq([L('sm:2').echanges90, L('sm:2').recence, L('sm:2').serie[11]], [1, 5, 1], 'analyse: activité 90 j, récence en jours, mois courant');
  eq(L('m:Recherche partenariale|hors').serie[6], 1, 'analyse: un échange prend la sous-mission (ici aucune) de son projet ; série sur 12 mois');
  eq(L('sm:2').partenaires, 2, 'analyse: partenaires distincts des projets actifs et des échanges');
  eq([L('m:Recherche partenariale').projets, L('m:Recherche partenariale').actions, L('total').projets], [2, 2, 2], 'analyse: la mission et le total cumulent');
  eq(L('m:Recherche partenariale').etapes, { 'Montage': 1, 'Idée': 1 }, 'analyse: répartition par étape cumulée');
}

// ---- États d'un projet ----
{
  const now = Date.UTC(2026, 11, 10) / 1000, J = 86400;
  const p = { id: 1, debut: now - 200 * J, echeance: now - 2 * J };
  const x = e.etatsProjet(p, { now, actions: [{ label: 'Relancer la signature', due: now + 3 * J }, { label: 'Signature ANTAI', statut: 'En attente' }, { label: 'Vieux', done: true }],
    dernierEchange: now - 50 * J, etapeDepuis: now - 100 * J, revuLe: now - 2 * J });
  eq([x.bloque, x.prochaine && x.prochaine.label, x.ouvertes], ['Signature ANTAI', 'Relancer la signature', 2], 'états: blocage = action en attente ; prochaine action = la plus proche hors attente');
  eq(x.etiquettes.map(t => t.cle), ['bloque', 'retard', 'froid'], 'états: trois étiquettes au plus, les plus graves d’abord');
  eq([x.flags.stagne, x.flags.aRevoir, x.joursEtape, x.joursSansEchange], [true, false, 100, 50], 'états: stagne, revu récemment, âges en jours');
  const y = e.etatsProjet({ id: 2, debut: now - 10 * J }, { now, actions: [] });
  eq([y.flags.sansAction, y.flags.froid, y.flags.aRevoir, y.urgence], [true, false, true, 4], 'états: sans action, pas encore froid (début récent), à revoir faute de revue');
  const z = e.etatsProjet({ id: 3, debut: now - 400 * J }, { now, actions: [], actif: false });
  eq(Object.values(z.flags).some(Boolean), false, 'états: un projet clos ne lève aucune alerte');
}

console.log(`\n${pass} passed, ${fail} failed (espace)`);
if (fail) process.exit(1);
