// Exécuter avec node tests/hub-cycle3.test.mjs, sans connexion Grist.
// Cycle 3 : entonnoir en liste (bascule Kanban / Liste), fiche interaction
// (participants et dossiers liés en tête), listes de Mon espace actionnables,
// tuiles groupées par famille, cartes de mission sans doublon, bandeau RDV.
// Données FICTIVES uniquement (banc tests/browser/hub-app-fixtures.js).
import assert from 'node:assert/strict';
globalThis.window = globalThis;
for (const m of ['noyau', 'schema', 'relations', 'metier', 'markdown', 'composants', 'actions', 'vues/taches', 'vues/monespace',
  'vues/organigramme', 'vues/ecosysteme', 'vues/projets', 'vues/interactions', 'vues/domaines']) await import(`../hub/js/${m}.js`);
await import('./browser/hub-app-fixtures.js');
const H = globalThis.Hub;
const now = Date.parse('2026-12-16T09:00:00Z') / 1000;
const contexte = (T) => {
  const db = { etat: { charge: true }, lignes: (k) => T[k] || [], parId: (k, id) => (T[k] || []).find((r) => r.id === id) || null,
    disponible: (k) => !!T[k], abonner() {} };
  return { db, rel: H.relations.relier(db), now };
};
const ctx = contexte(globalThis.TABLES_FICTIVES);

// ---- 1. Entonnoir : bascule Kanban / Liste ----
const entonnoir = (etat = {}) => String(H.vues.projets.rendre(ctx, [], etat));
const titres = (page) => [...page.matchAll(/<td class="opp-titre"><a class="lien" href="#\/projets\/opportunite\/(\d+)">/g)].map((m) => Number(m[1]));
// Sans largeur connue (Node) : le kanban reste l'affichage par défaut.
assert.match(entonnoir(), /<div class="kanban">/);
assert.match(entonnoir(), /data-etat-vue="colonnes" aria-pressed="true">Kanban/);
// La décision porte sur la largeur du CONTENU (#hub-contenu), pas de la fenêtre.
const largeurContenu = (l) => { globalThis.document = { getElementById: (id) => (id === 'hub-contenu' ? { clientWidth: l } : null) }; };
largeurContenu(630); // Hub réel dans Grist : ~870 px de fenêtre, ~630 px de contenu
assert.match(entonnoir(), /<table class="tableau opp-liste">/, 'sous 760 px de contenu, la liste par défaut');
assert.match(entonnoir(), /data-etat-vue="liste" aria-pressed="true">Liste/);
assert.match(entonnoir({ vue: 'colonnes' }), /<div class="kanban">/, 'le choix explicite est respecté');
largeurContenu(1000);
assert.match(entonnoir(), /<div class="kanban">/, 'contenu large : le kanban');
assert.match(entonnoir({ vue: 'liste' }), /<table class="tableau opp-liste">/);
delete globalThis.document;
const liste = entonnoir({ vue: 'liste' });
assert.ok(!liste.includes('class="kanban"'));
// Toutes les opportunités actives, une ligne chacune, groupées par étape avec leur compte.
const actives = globalThis.TABLES_FICTIVES.opportunites.filter(H.metier.opportuniteActive);
assert.equal(titres(liste).length, actives.length);
assert.match(liste, /<tr class="opp-groupe"><th scope="rowgroup" colspan="5">Identification <span class="compte">2<\/span>/);
assert.match(liste, /<th scope="col">Statut<\/th><th scope="col">Partenaire<\/th>/);
// Colonnes : titre, statut, partenaire (sigle), échéance, montant ou « Non estimé ».
assert.match(liste, /href="#\/projets\/opportunite\/4">Plateforme d’annotation marine<\/a><\/td>\s*<td><span class="badge[^"]*"[^>]*>Montage<\/span><\/td><td>DELTA<\/td>\s*<td class="">15\/02\/2027<\/td>\s*<td class="opp-montant">450[\s\u202f\u00a0]000[\s\u202f\u00a0]€<\/td>/);
assert.match(liste, /href="#\/projets\/opportunite\/1">Jumeau numérique côtier<\/a>[\s\S]*?<td class="opp-montant"><span class="non-estime">Non estimé<\/span><\/td>/);
assert.ok(!/opp-montant">0[\s\u202f\u00a0]€/.test(liste), 'jamais « 0 € »');
// Revue cycle 3 : la liste garde les signaux du kanban (étiquettes d'état et priorité Haute).
const signaux = (page, id) => (new RegExp(`href="#\\/projets\\/opportunite\\/${id}">[^<]*<\\/a><div class="opp-signaux">(.*?)<\\/div><\\/td>`, 's').exec(page) || [])[1] || '';
assert.match(signaux(liste, 3), /<span class="etat etat-alerte">Action en retard<\/span>/, 'Apprentissage frugal : Action en retard');
assert.match(signaux(liste, 2), /<span class="badge prio prio-haute">Haute<\/span>.*<span class="etat [^"]*">Bloqué<\/span>/s, 'Détection d’intrusions : priorité Haute et Bloqué');
assert.match(signaux(liste, 5), /Sans prochaine action/);
// Tri par échéance : la plus proche d'abord, les dossiers sans échéance à la fin, sans groupes.
const parEcheance = entonnoir({ vue: 'liste', tri: 'echeance' });
assert.equal(titres(parEcheance)[0], 4);
assert.ok(!parEcheance.includes('opp-groupe'));
assert.match(parEcheance, /aria-sort="ascending"><button type="button" class="tri" data-etat-tri="echeance" aria-pressed="true">Échéance/);
// Les opportunités closes suivent la case à cocher, et la recherche filtre la liste.
assert.equal(titres(entonnoir({ vue: 'liste', clos: 'oui' })).length, actives.length + 1);
assert.deepEqual(titres(entonnoir({ vue: 'liste', q: 'marine' })), [4]);
assert.match(entonnoir({ vue: 'liste', q: 'introuvable' }), /Aucune opportunité pour ce filtre/);

// ---- 2. Fiche interaction : participants et dossiers liés en tête ----
const fiche = String(H.vues.interactions.rendre(ctx, ['1'], {}));
const tete = /<p class="fiche-liens">([\s\S]*?)<\/p>/.exec(fiche);
assert.ok(tete, 'une ligne compacte sous le titre');
assert.ok(fiche.indexOf('fiche-liens') < fiche.indexOf('<h3>'), 'avant les blocs (Suites, compte rendu)');
assert.match(tete[1], /href="#\/ecosysteme\/personne\/2">Jules Fictif<\/a>.*href="#\/ecosysteme\/personne\/1">Camille Exemple<\/a>/s, 'partenaires puis Cluster');
assert.match(tete[1], /href="#\/projets\/projet\/1">Thèse CIFRE sur la détection d’anomalies<\/a>/, 'le projet lié, jusqu’ici absent de la fiche');
assert.match(fiche, /data-action="tache" data-interaction="1"[^>]*>.*Tâche de suivi/s);
const fiche2 = String(H.vues.interactions.rendre(ctx, ['2'], {}));
assert.match(/<p class="fiche-liens">([\s\S]*?)<\/p>/.exec(fiche2)[1], /Inès Démo.*href="#\/projets\/opportunite\/4">Plateforme d’annotation marine/s);
// Interaction sans participant ni dossier : pas de ligne vide.
const T2 = { interactions: [{ id: 1, Objet: 'Note isolée', Date: now }], participants: [], taches: [] };
assert.ok(!String(H.vues.interactions.rendre(contexte(T2), ['1'], {})).includes('fiche-liens'));

// ---- 3. Mon espace : actions sur les lignes, tuiles par famille ----
const L = (cle) => String(H.vues.monespace.rendre(ctx, ['liste', cle]));
const surveiller = L('surveiller');
// Chaque dossier propose « + Tâche » et « Interaction », préremplis avec le dossier.
assert.match(surveiller, /<button type="button" class="btn petit discret" data-action="tache" data-opportunite="3"[^>]*>.*Tâche<\/button>/s);
assert.match(surveiller, /<button type="button" class="btn petit discret" data-action="interaction" data-opportunite="3"[^>]*>.*Interaction<\/button>/s);
const nDossiers = (surveiller.match(/<li class="ligne-actionnable">/g) || []).length;
assert.equal(nDossiers, 5);
assert.equal((surveiller.match(/data-action="interaction"/g) || []).length, nDossiers, 'un bouton par ligne');
const critiques = L('critiques');
assert.match(critiques, /data-action="tache" data-opportunite="2"/);
// Un projet préremplit le projet (même formulaire que sur sa fiche).
const T3 = { ...globalThis.TABLES_FICTIVES, projets: [{ id: 9, Titre: 'Projet sans action', Statut: 'En cours' }], partiesPrenantes: [] };
assert.match(String(H.vues.monespace.rendre(contexte(T3), ['liste', 'surveiller'])), /data-action="interaction" data-projet="9"/);
// Relances : la structure (et l'opportunité si elle est unique) préremplies.
assert.match(L('relances'), /data-action="interaction" data-structure="6" data-opportunite="3"/);
assert.match(L('relances'), /data-action="tache" data-structure="6" data-opportunite="3"/);
// Les boutons portent un nom accessible explicite.
assert.match(surveiller, /aria-label="Nouvelle tâche · Apprentissage frugal pour capteurs"/);

const accueil = String(H.vues.monespace.rendre(ctx, []));
const familles = [...accueil.matchAll(/<section class="me-famille" aria-labelledby="(me-[a-z]+)"><h3 class="ind-groupe" id="\1">([^<]+)<\/h3><div class="kpis me-tuiles">([\s\S]*?)<\/div><\/section>/g)]
  .map((m) => [m[2], [...m[3].matchAll(/href="#\/monespace\/liste\/([a-z]+)"/g)].map((x) => x[1])]);
assert.deepEqual(familles, [
  ['Tâches', ['retard', 'aujourdhui', 'semaine']],
  ['Dossiers', ['critiques', 'surveiller', 'statuts']],
  ['Partenaires', ['relances']],
], 'trois familles, dans l’ordre, chacune avec ses tuiles');

// ---- 4. Cartes de mission : la description ne répète pas les sous-missions ----
const innovation = String(H.vues.innovation.rendre(ctx, [], {}));
assert.ok(!innovation.includes('<small>Stages · CIFRE · Projets collaboratifs'), 'description masquée quand les sous-missions sont listées');
assert.match(innovation, /title="Stages · CIFRE · Projets collaboratifs"/, 'mais toujours lisible au survol');
assert.match(innovation, /aria-label="Sous-missions de Recherche partenariale"><li><a class="lien" href="#\/innovation\/mission\/11">CIFRE<\/a>/);

// ---- 5. Bandeau RDV : cases vides regroupées sur une ligne ----
const T4 = { ...globalThis.TABLES_FICTIVES };
const rdvContact = String(H.vues.ecosysteme.rendre(contexte(T4), ['personne', '3'], {}));
const bandeau = /<section class="rdv"[\s\S]*?<\/section>/.exec(rdvContact)[0];
assert.match(bandeau, /<p class="rdv-vides">.*Piliers et axes<\/strong> : à positionner/s, 'les cases vides en une ligne discrète');
assert.ok(!/<div class="rdv-case[^"]*"><h4>Piliers et axes/.test(bandeau), 'plus de case vide « Piliers et axes »');
assert.match(bandeau, /<div class="rdv-case rdv-dernier">/, 'le dernier échange reste une case');
const rdvGamma = /<section class="rdv"[\s\S]*?<\/section>/.exec(String(H.vues.ecosysteme.rendre(ctx, ['structure', '4'], {})))[0];
assert.ok(!rdvGamma.includes('rdv-vides'), 'aucune ligne de cases vides quand tout est renseigné');
assert.match(rdvGamma, /<div class="rdv-case rdv-avenir">/);
console.log('hub-cycle3 : OK');
