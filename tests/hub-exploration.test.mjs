// Exécuter avec node tests/hub-exploration.test.mjs, sans connexion Grist.
import assert from 'node:assert/strict';
import '../hub/js/noyau.js';
import '../hub/js/relations.js';
import '../hub/js/composants.js';
import '../hub/js/vues/ecosysteme.js';
import '../hub/js/vues/domaines.js';

import '../hub/js/vues/reseau.js';
const H = globalThis.Hub;
const tables = {
  thematiques: [
    {id: 1, Code: 'P3', Nom_FR: 'Pilier'},
    {id: 2, Code: 'P3.2', Parent: 1, Nom_FR: 'Observation'},
    {id: 3, Code: 'AX-04', Nom_FR: 'Axe CRM'},
  ],
  structures: [
    {id: 1, Nom: 'Double lien', Thematiques: [1,2]},
    {id: 2, Nom: 'CRM seul', Thematiques: [3]},
    {id: 3, Nom: 'Archivée', Thematiques: [1], Archive: true},
  ],
  projets: [{id: 4, Titre: 'Essai <test>', Thematiques: [2]}],
};
const ctx = {db: {parId:(k,id)=>tables[k]?.find(r=>r.id===id), lignes: k => tables[k] || []}};
const page = (id, etat = {}) => String(H.vues.sciences.rendre(ctx, [id], etat));
assert.equal(page(1).match(/Double lien/g)?.length, 1);
assert.doesNotMatch(page(1), /CRM seul|Archivée/);
assert.match(page(3), /CRM seul/);
assert.match(page(2, {filtre:'projets'}), /Essai &lt;test&gt;/);
assert.match(page(2, {q:'absent'}), /Aucun résultat/);
assert.match(page(999), /indisponible/);
assert.match(String(H.vues.cluster.rendre(ctx, [])), /#\/sciences/);

const reseau = (params, filtre) => String(H.vues.cluster.rendre(ctx,params,{filtre}));
assert.match(reseau(['thematiques','1'],'structures'), /cluster\/structures\/1/);
assert.doesNotMatch(reseau(['thematiques','1'],'structures'), /CRM seul|Archivée/);
assert.match(reseau(['thematiques','2'],'projets'), /Essai &lt;test&gt;/);
assert.match(reseau(['thematiques','2']), /data-thematique="2"/);
assert.match(reseau(['structures','888']), /indisponible/);

// Les validations passent par les formulaires du Hub, sans accès à Grist.
await import('../hub/js/schema.js');
await import('../hub/js/metier.js');
let formulaire;
Object.assign(H.ui, {
  modale: options => { formulaire = options; },
  activerSelecteurs() {}, toast() {},
  lireSelecteur: (form, nom) => form[nom] || [],
});
await import('../hub/js/actions.js');
const ecritures = [];
const testCtx = { ...ctx, rel:{index:()=>({})}, db:{...ctx.db,
  choix:async()=>[], creer:async(k,v)=>{ecritures.push([k,v]);return 15;},
  executer:async ops=>ecritures.push(...ops),
}};
const original = globalThis.FormData;
try {
  globalThis.FormData = class { constructor(f){this.f=f;} get(key){return this.f[key];} };
  await H.actions.ACTIONS.interaction(testCtx,{thematique:'2',reseau:'oui'});
  assert.match(String(formulaire.corps),/data-id="2">Observation/);
  assert.deepEqual(await formulaire.valider({Date:'2026-01-01',Objet:'Exemple',themes:[2]}),[]);
  assert.deepEqual(ecritures[0][1].Thematiques,[2]);
  await H.actions.ACTIONS.tache(testCtx,{interaction:'15'});
  assert.deepEqual(await formulaire.valider({Titre:'Relance'}),[]);
  assert.equal(ecritures[1][1].Interaction,15);
} finally { globalThis.FormData=original; }
