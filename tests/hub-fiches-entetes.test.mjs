// Exécuter avec node tests/hub-fiches-entetes.test.mjs, sans connexion Grist.
// En-têtes des fiches dossier (cycle 1) : « Éditer » seul bouton primaire, puis
// Interaction et Tâche dans le même ordre partout ; fiche interaction : les suites
// passent avant le compte rendu. Données fictives du banc navigateur.
import assert from 'node:assert/strict';
globalThis.window = globalThis;
for (const m of ['noyau', 'schema', 'relations', 'metier', 'markdown', 'composants', 'actions', 'vues/taches', 'vues/ecosysteme',
  'vues/projets', 'vues/interactions', 'vues/domaines', 'vues/chaires', 'vues/dossiers', 'vues/wiki', 'vues/technologies']) await import(`../hub/js/${m}.js`);
await import('./browser/hub-app-fixtures.js');

const H = globalThis.Hub;
const T = structuredClone(globalThis.TABLES_FICTIVES);
// Une opportunité concrétisée sans projet (conversion proposée) et une autre liée à un projet.
T.opportunites.push({ id: 6, Titre: 'Opportunité concrétisée', Statut: 'Concrétisée', Projets: [] },
  { id: 7, Titre: 'Opportunité liée', Statut: 'Concrétisée', Projets: [3] });
T.projets[2].Opportunites = [7];
const db = { etat: { charge: true }, lignes: (k) => T[k] || [], parId: (k, id) => (T[k] || []).find((r) => r.id === id) || null,
  disponible: (k) => !!T[k], abonner() {} };
const ctx = { db, rel: H.relations.relier(db), now: Date.parse('2026-12-16T09:00:00Z') / 1000 };
const entete = (page) => /<header class="fiche-tete[^"]*">(.*?)<\/header>/s.exec(page)?.[1] || '';
const actions = (page) => /<div class="fiche-actions">(.*?)<\/div><\/header>|<div class="fiche-actions">(.*?)<\/div>\s*<\/header>/s.exec(page)?.slice(1).find(Boolean) || '';
const fiches = {
  'opportunité': String(H.vues.projets.rendre(ctx, ['opportunite', '1'], {})),
  'opportunité à convertir': String(H.vues.projets.rendre(ctx, ['opportunite', '6'], {})),
  'opportunité liée à un projet': String(H.vues.projets.rendre(ctx, ['opportunite', '7'], {})),
  'projet CIFRE': String(H.vues.projets.rendre(ctx, ['projet', '1'], {})),
  'chaire': String(H.vues.projets.rendre(ctx, ['projet', '2'], {})),
  'projet depuis sa mission': String(H.vues.innovation.rendre(ctx, ['mission', '12', 'projet', '3'], {})),
  'brique': String(H.vues.innovation.rendre(ctx, ['mission', '21', 'brique', '1'], {})),
};
for (const [nom, page] of Object.entries(fiches)) {
  const a = actions(page);
  assert.ok(a, nom + ' : actions dans l’en-tête');
  assert.equal((entete(page).match(/class="btn primaire"/g) || []).length, 1, nom + ' : un seul bouton primaire');
  assert.match(a, /^\s*<button type="button" class="btn primaire" data-action="editer-fiche"/, nom + ' : « Éditer » en premier');
  const tache = a.indexOf('data-action="tache"');
  assert.ok(tache > 0, nom + ' : « Tâche » dans l’en-tête');
  if (nom !== 'brique') {
    const interaction = a.indexOf('data-action="interaction"');
    assert.ok(interaction > 0 && interaction < tache, nom + ' : Interaction puis Tâche');
  }
}
// Le bouton Tâche de l'en-tête porte le lien vers le dossier.
assert.match(actions(fiches['opportunité']), /data-action="tache" data-opportunite="1"/);
assert.match(actions(fiches['projet CIFRE']), /data-action="tache" data-projet="1"/);
assert.match(actions(fiches['projet CIFRE']), /data-action="interaction" data-projet="1" data-reunion="oui"/);
// La conversion et « Ouvrir le projet » restent disponibles, en secondaire.
assert.match(actions(fiches['opportunité à convertir']), /class="btn" data-action="lier-projet"/);
// Cycle 2 (revue Élise) : la conversion suit immédiatement « Éditer », pour ne pas passer en 2e ligne à 640 px.
const boutons = [...actions(fiches['opportunité à convertir']).matchAll(/data-action="([^"]+)"/g)].map((m) => m[1]);
assert.deepEqual(boutons, ['editer-fiche', 'lier-projet', 'interaction', 'tache']);
assert.match(actions(fiches['opportunité liée à un projet']), /<a class="btn" href="#\/projets\/projet\/3">Ouvrir le projet<\/a>/);
// Brique : la tâche est rangée dans la sous-mission des briques, avec la structure détentrice et un titre qui la nomme.
assert.match(actions(fiches['brique']), /data-action="tache" data-mission="21" data-domaine="innovation"\s+data-structure="3" data-titre-tache="Brique · Bibliothèque de compression de modèles : "/);
// Aucun attribut data-titre nu : titreVue (app.js) ne lit que data-titre-vue.
for (const [nom, page] of Object.entries(fiches)) assert.ok(!/ data-titre=/.test(page), nom + ' : pas de data-titre ambigu');

// Fiche interaction : suites et échéance avant le compte rendu, tâches liées avant le compte rendu quand il y en a.
const inter = String(H.vues.interactions.rendre(ctx, ['1'], {}));
const pos = (t) => inter.indexOf('</i>' + t);
assert.ok(pos('Suites') > 0 && pos('Suites') < pos('Tâches liées') && pos('Tâches liées') < pos('Compte rendu'), 'Suites → Tâches liées → Compte rendu');
assert.ok(inter.indexOf('Prochaine échéance') < inter.indexOf('Envoyer la convention'), 'échéance en tête des suites');
assert.equal((entete(inter).match(/class="btn primaire"/g) || []).length, 1);
const sansTache = String(H.vues.interactions.rendre(ctx, ['2'], {}));
assert.ok(sansTache.indexOf('</i>Compte rendu') < sansTache.indexOf('</i>Tâches liées'), 'sans tâche, le bloc vide reste après le compte rendu');
// Fiche interaction : « Tâche de suivi » ; les lignes de tâches ont un « Éditer » discret et nommé.
assert.match(actions(inter), /data-action="tache" data-interaction="1"[^>]*>.*Tâche de suivi<\/button>/s);
const ligne = /<li class="tache[^"]*">(.*?)<\/li>/s.exec(inter)[1];
assert.match(ligne, /class="btn petit discret" data-action="editer-fiche" data-table="taches" data-id="1" aria-label="Éditer la tâche « Relancer la société Gamma »"/);
assert.ok(!/btn primaire/.test(ligne), 'pas de primaire dans une ligne de tâche');
console.log('hub-fiches-entetes : OK');
