// Exécuter avec node tests/hub-qui-travaille.test.mjs, sans connexion Grist.
// « Qui travaille dessus » (cycle 3, besoin #6 d'Élise) : sur la fiche d'un axe,
// les personnes et structures déduites de règles EXPLICITES, chacune avec sa
// raison affichée et cliquable. Données FICTIVES uniquement.
import assert from 'node:assert/strict';
globalThis.window = globalThis;
for (const m of ['noyau', 'schema', 'relations', 'metier', 'markdown', 'composants', 'actions', 'vues/organigramme', 'vues/ecosysteme',
  'vues/domaines', 'vues/technologies']) await import(`../hub/js/${m}.js`);
await import('./browser/hub-app-fixtures.js');
const H = globalThis.Hub;
const now = Date.parse('2026-12-16T09:00:00Z') / 1000;
const contexte = (T) => {
  const db = { etat: { charge: true }, lignes: (k) => T[k] || [], parId: (k, id) => (T[k] || []).find((r) => r.id === id) || null,
    disponible: (k) => !!T[k], abonner() {} };
  return { db, rel: H.relations.relier(db), now };
};
const page = (ctx, id, etat = {}) => String(H.vues.sciences.rendre(ctx, [String(id)], { filtre: 'qui', ...etat }));
const noms = (html) => [...html.matchAll(/class="qui-nom"[^>]*>([^<]+)</g)].map((m) => m[1]);

// ---- 1. Banc fictif : axe P2.1 (id 5), porté par l'équipe Beta et la société Gamma ----
const ctx = contexte(globalThis.TABLES_FICTIVES);
const qui = H.exploration.quiTravaille(ctx, new Set([5]));
assert.deepEqual(qui.personnes.map((x) => x.fiche.id).sort(), [1, 2, 5, 6], 'trois membres de Beta et le contact du projet');
// Le critère d'Élise : 3 membres sans étiquette, tous « via l'équipe ».
const viaEquipe = qui.personnes.filter((x) => x.raisons.some((r) => r.source === 'structure' && r.texte === 'via l’équipe' && r.nom === 'BETA'));
assert.equal(viaEquipe.length, 3);
assert.ok(viaEquipe.every((x) => !(x.fiche.Thematiques || []).length), 'aucun n’est étiqueté individuellement');
// Rattachement terminé : ne compte plus.
assert.ok(!qui.personnes.some((x) => x.fiche.id === 4), 'ancien stagiaire de Beta exclu');
// Participation à un échange seulement : exclue (Inès est dans un échange, sans dossier de l'axe).
assert.ok(!qui.personnes.some((x) => x.fiche.id === 3));
assert.deepEqual(qui.structures.map((x) => [x.fiche.Sigle, x.sources]),
  [['BETA', ['theme', 'dossier']], ['GAMMA', ['theme', 'dossier']]], 'structures étiquetées et parties prenantes du projet');
// Ordre : qui cumule le plus de règles d'abord.
assert.deepEqual(qui.personnes.map((x) => x.sources.length), [2, 2, 1, 1]);

const p = page(ctx, 5);
assert.match(p, /<button type="button" aria-pressed="true" data-etat-filtre="qui">.*Qui travaille dessus<small>6<\/small>/s, 'onglet et compteur');
assert.ok(!/data-etat-filtre="personnes"/.test(p), 'l’ancien onglet « Personnes » est remplacé');
assert.match(p, /Déduit de règles explicites/);
assert.match(p, /data-etat-genre="personnes">Personnes <small>4<\/small>/);
assert.match(p, /data-etat-genre="structures">Structures <small>2<\/small>/);
assert.match(p, /data-etat-source="structure">Membre d’une équipe ou entreprise de l’axe <small>4<\/small>/);
assert.match(p, /data-etat-source="dossier">Projet ou opportunité en cours <small>4<\/small>/);
assert.ok(!/data-etat-source="dossierClos"/.test(p), 'aucun dossier clos sur le banc : source masquée');
// Tout est cliquable : la fiche et la raison.
assert.match(p, /href="#\/ecosysteme\/personne\/5">Léa Essai<\/a>[\s\S]*?via l’équipe <a class="lien" href="#\/ecosysteme\/structure\/3">BETA<\/a>/);
assert.match(p, /href="#\/ecosysteme\/personne\/2">Jules Fictif<\/a>[\s\S]*?via la structure <a class="lien" href="#\/ecosysteme\/structure\/4">GAMMA<\/a><\/span> · <span class="qui-raison qui-dossier">via le projet <a class="lien" href="#\/projets\/projet\/1">/);
assert.match(p, /href="#\/ecosysteme\/structure\/4">Société Gamma Systèmes<\/a> <small>GAMMA<\/small>[\s\S]*?thématique de la fiche/);
// Filtres : type et source.
assert.deepEqual(noms(page(ctx, 5, { genre: 'structures' })), ['Équipe Beta', 'Société Gamma Systèmes']);
assert.deepEqual(noms(page(ctx, 5, { genre: 'personnes', source: 'structure' })).sort(), ['Camille Exemple', 'Jules Fictif', 'Léa Essai', 'Noé Maquette']);
assert.deepEqual(noms(page(ctx, 5, { source: 'dossier' })), ['Camille Exemple', 'Jules Fictif', 'Équipe Beta', 'Société Gamma Systèmes']);
assert.deepEqual(noms(page(ctx, 5, { q: 'Essai' })), ['Léa Essai']);
assert.match(page(ctx, 5, { source: 'brique' }), /Aucune fiche pour ce filtre/);
assert.ok(!/data-etat-source="brique"/.test(p), 'une source sans fiche n’encombre pas les filtres');
// Revue cycle 3 : le projet CIFRE passe en « Terminé » (copie du banc). Il compte toujours,
// mais à part : mention dans la raison, source « clos », source « en cours » masquée (vide).
const banc = globalThis.TABLES_FICTIVES;
const cClos = contexte({ ...banc, projets: banc.projets.map((x) => (x.id === 1 ? { ...x, Statut: 'Terminé' } : x)) });
const pClos = page(cClos, 5);
assert.match(pClos, /via le projet <a class="lien" href="#\/projets\/projet\/1">Thèse CIFRE sur la détection d’anomalies<\/a> <em>\(clos · terminé\)<\/em>/);
assert.match(pClos, /data-etat-source="dossierClos">Projet ou opportunité clos <small>4<\/small>/);
assert.ok(!/data-etat-source="dossier"/.test(pClos), 'source « en cours » vide : masquée');
assert.equal(H.exploration.quiTravaille(cClos, new Set([5])).personnes.length, 4, 'les dossiers clos comptent toujours');
// Compteurs de la page Thématiques : le total, clos compris.
assert.match(String(H.vues.sciences.rendre(cClos, [])), /href="#\/sciences\/5"[^>]*>[\s\S]*?<small class="th-compteurs">1 dossier · 4 personnes · 2 structures<\/small>/);
// Le pilier englobe ses axes.
assert.equal(H.exploration.quiTravaille(ctx, new Set([2, 5])).personnes.length, 4);

// ---- 2. Règles : pas de propagation, brique, opportunité, archives ----
const T = {
  thematiques: [{ id: 1, Code: 'P1' }, { id: 2, Code: 'P1.1', Parent: 1 }],
  structures: [
    { id: 1, Nom: 'Labo mère', Sigle: 'MERE', Categories: ['Laboratoire'] },
    { id: 2, Nom: 'Équipe étiquetée', Sigle: 'EQ', Categories: ['Équipe'], Thematiques: [2] },
    { id: 3, Nom: 'Sous-équipe', Sigle: 'SOUS', Categories: ['Équipe'] },
    { id: 4, Nom: 'Archivée', Thematiques: [2], Archive: true },
    { id: 5, Nom: 'Entreprise de la brique' },
  ],
  relationsStructures: [{ id: 1, Structure_source: 2, Structure_cible: 1, Type_relation: 'Composante de' },
    { id: 2, Structure_source: 3, Structure_cible: 2, Type_relation: 'Composante de' }],
  personnes: [1, 2, 3, 4, 5, 6].map((id) => ({ id, Prenom: 'P' + id, Nom: 'Fictif' })),
  rattachements: [
    { id: 1, Personne: 1, Structure: 2 },
    { id: 2, Personne: 2, Structure: 1 }, // labo mère : pas de propagation vers le bas
    { id: 3, Personne: 3, Structure: 3 }, // sous-équipe : pas de propagation vers le haut
    { id: 4, Personne: 4, Structure: 2, Archive: true },
  ],
  opportunites: [{ id: 1, Titre: 'Opportunité de l’axe', Thematiques: [2] }, { id: 2, Titre: 'Archivée', Thematiques: [2], Archive: true }],
  acteursOpportunites: [{ id: 1, Opportunite: 1, Personne: 5, Role: 'Contact partenaire' }, { id: 2, Opportunite: 2, Personne: 2, Role: 'Contact partenaire' }],
  technologies: [{ id: 1, Nom: 'Brique de l’axe', Thematiques: [2], Porteurs: [6], Structures_detentrices: [5] }],
  interactions: [{ id: 1, Objet: 'Réunion', Thematiques: [2] }],
  participants: [{ id: 1, Interaction: 1, Personne: 2 }],
};
// Une personne qui ne tient qu'à une opportunité abandonnée passe après les autres.
T.opportunites.push({ id: 3, Titre: 'Opportunité abandonnée', Statut: 'Abandonnée', Thematiques: [2] });
T.acteursOpportunites.push({ id: 3, Opportunite: 3, Personne: 3, Role: 'Contact partenaire' });
const c2 = contexte(T);
const q2 = H.exploration.quiTravaille(c2, new Set([2]));
assert.deepEqual(q2.personnes.map((x) => [x.fiche.id, x.raisons.map((r) => r.texte + (r.nom ? ' ' + r.nom : '') + (r.mention ? ' ' + r.mention : ''))]).sort(),
  [[1, ['via l’équipe EQ']], [3, ['via l’opportunité Opportunité abandonnée (clos · abandonnée)']], [5, ['via l’opportunité Opportunité de l’axe']], [6, ['via la brique Brique de l’axe']]]);
assert.equal(q2.personnes.at(-1).fiche.id, 3, 'seulement par un dossier clos : en dernier');
assert.deepEqual(q2.personnes.at(-1).sources, ['dossierClos']);
assert.deepEqual(q2.structures.map((x) => x.fiche.Sigle || x.fiche.Nom).sort(), ['EQ', 'Entreprise de la brique'], 'structure archivée exclue');
assert.equal(q2.personnes.find((x) => x.fiche.id === 6).raisons[0].route.endsWith('/brique/1'), true, 'la brique est cliquable');
const vide = String(H.vues.sciences.rendre(contexte({ thematiques: T.thematiques }), ['2'], { filtre: 'qui' }));
assert.match(vide, /Personne n’est encore relié à cet axe par une règle explicite/);

// ---- 2 bis. Cycle 4 : un gros laboratoire (et un institut) portant l'axe ne fait pas de ses membres des experts ----
// Cas réel : 248 personnes sur un axe, parce qu'un grand laboratoire porte les trois piliers.
const T5 = {
  thematiques: T.thematiques,
  structures: [
    { id: 1, Nom: 'Grand laboratoire fictif', Sigle: 'GLAB', Nature: 'Recherche', Categories: ['Laboratoire'], Thematiques: [1, 2] },
    { id: 2, Nom: 'Institut fictif', Sigle: 'INST', Nature: 'Académique', Categories: ['Institut'], Thematiques: [2] },
    { id: 3, Nom: 'Équipe du grand labo', Sigle: 'EQG', Nature: 'Recherche', Categories: ['Équipe'], Thematiques: [2] },
    { id: 4, Nom: 'Entreprise fictive', Sigle: 'ENTR', Nature: 'Economique', Thematiques: [2] },
    { id: 5, Nom: 'Université fictive', Sigle: 'UFIC', Nature: 'Economique', Categories: ['Établissement'], Thematiques: [2] },
  ],
  relationsStructures: [{ id: 1, Structure_source: 3, Structure_cible: 1, Type_relation: 'Composante de' }],
  personnes: Array.from({ length: 60 }, (_, i) => ({ id: i + 1, Prenom: 'Membre' + (i + 1), Nom: 'Fictif' })),
  rattachements: [
    ...Array.from({ length: 50 }, (_, i) => ({ id: i + 1, Personne: i + 1, Structure: 1 })), // 50 membres du grand labo
    { id: 51, Personne: 51, Structure: 2 }, { id: 52, Personne: 52, Structure: 5 },
    { id: 53, Personne: 1, Structure: 3 }, // membre du labo ET de l'équipe de l'axe
    { id: 54, Personne: 53, Structure: 4 }, // salarié de l'entreprise de l'axe
  ],
  opportunites: [{ id: 1, Titre: 'Dossier fictif de l’axe', Statut: 'Qualification', Thematiques: [2] }],
  acteursOpportunites: [{ id: 1, Opportunite: 1, Personne: 2, Role: 'Contact Cluster' }],
};
const c5 = contexte(T5);
const q5 = H.exploration.quiTravaille(c5, new Set([2]));
assert.deepEqual(q5.personnes.map((x) => [x.fiche.id, x.raisons.map((r) => r.texte + ' ' + r.nom)]).sort((a, b) => a[0] - b[0]),
  [[1, ['via l’équipe EQG']], [2, ['via l’opportunité Dossier fictif de l’axe']], [53, ['via la structure ENTR']]],
  'seuls restent : le membre de l’équipe, le porteur du dossier et le salarié de l’entreprise');
assert.ok(!q5.personnes.some((x) => x.raisons.some((r) => /GLAB|INST|UFIC/.test(r.nom || ''))), 'jamais « via » un laboratoire, un institut ou un établissement');
// Les structures portant l'axe restent listées pour elles-mêmes.
assert.deepEqual(q5.structures.map((x) => x.fiche.Sigle).sort(), ['ENTR', 'EQG', 'GLAB', 'INST', 'UFIC']);
assert.deepEqual([1, 2, 3, 4, 5].map((id) => H.exploration.rattachementSignifiant(T5.structures[id - 1])), [false, false, true, true, false]);
// Compteurs de la page Thématiques : 3 personnes, pas 53.
assert.match(String(H.vues.sciences.rendre(c5, [])), /href="#\/sciences\/2"[^>]*>[\s\S]*?<small class="th-compteurs">1 dossier · 3 personnes · 5 structures<\/small>/);
assert.match(page(c5, 2), /pas aux laboratoires, instituts ni établissements/, 'la règle est écrite à l’écran');

// ---- 3. Sommaire : compteurs sur chaque pilier et chaque axe ----
const sommaire = String(H.vues.sciences.rendre(ctx, []));
assert.match(sommaire, /href="#\/sciences\/5"[^>]*>[\s\S]*?<small class="th-compteurs">1 dossier · 4 personnes · 2 structures<\/small>/);
assert.match(sommaire, /href="#\/sciences\/2"[^>]*>[\s\S]*?<small class="th-compteurs">1 dossier · 4 personnes · 2 structures<\/small>/);
assert.match(sommaire, /href="#\/sciences\/6"[^>]*>[\s\S]*?<small class="th-compteurs">3 dossiers · /);
// Échappement : un nom fictif hostile reste du texte.
const T3 = { thematiques: T.thematiques, personnes: [{ id: 1, Prenom: '<img src=x onerror=alert(1)>', Nom: 'X', Thematiques: [2] }] };
assert.ok(!page(contexte(T3), 2).includes('<img src=x'), 'noms échappés');
console.log('hub-qui-travaille : OK');
