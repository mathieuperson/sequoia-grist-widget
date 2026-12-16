import assert from 'node:assert/strict';
import '../hub/js/noyau.js';
import '../hub/js/relations.js';
import '../hub/js/composants.js';
import '../hub/js/vues/ecosysteme.js';
import '../hub/js/vues/domaines.js';
import '../hub/js/vues/technologies.js';
import '../hub/js/actions.js';

const H=globalThis.Hub;
const tables={
  thematiques:[{id:1,Code:'P1'},{id:2,Code:'P1.1',Parent:1},{id:3,Code:'P1.2',Parent:1}],
  missions:[{id:1,Code:'SM-07',Nom:'Valorisation et transfert',Niveau:1}],
  projets:[{id:1,Titre:'Même titre',Thematiques:[2]}, {id:2,Titre:'Archivé',Thematiques:[2],Archive:true}],
  opportunites:[
    {id:1,Titre:'Source du projet',Thematiques:[2,3],Projets:[1]},
    {id:2,Titre:'Même titre',Thematiques:[2],Projets:[2]},
    {id:3,Titre:'Non liée',Thematiques:[2]}
  ],
  technologies:[{id:1,Nom:'Logiciel',Porteurs:[1],Structures_detentrices:[1],Porteurs_source:'A. Martin; B. Robert et al.; C. Dupont',
    Structures_source:'Institut cité',Thematiques:[2],Projets:[1],Opportunites:[3]}],
  personnes:[{id:1,Prenom:'Anne',Nom:'Martin'},{id:2,Prenom:'Bruno',Nom:'Robert'},
    {id:3,Prenom:'Claire',Nom:'Dupont'},{id:4,Prenom:'Claude',Nom:'Dupont'}],
  structures:[{id:1,Nom:'Institut détenteur'},{id:2,Nom:'Institut cité'}]
};
const db={lignes:k=>tables[k]||[],parId:(k,id)=>tables[k]?.find(r=>r.id===id),abonner(){}};
const ctx={db,rel:H.relations.relier(db)};
const theme=(id,etat={})=>String(H.vues.sciences.rendre(ctx,[id],etat));
for(const id of [1,2]){
  const page=theme(id);
  assert.match(page,/Projets et opportunités<small>3/);
  assert.match(page,/th-type-projet/);
  assert.match(page,/th-type-opportunite/);
  assert.match(page,/href="#\/projets\/projet\/1"/);
  assert.doesNotMatch(page,/href="#\/projets\/opportunite\/1"/);
  assert.match(page,/href="#\/projets\/opportunite\/2"/);
  assert.match(page,/href="#\/projets\/opportunite\/3"/);
}
assert.match(theme(3,{filtre:'opportunites'}),/href="#\/projets\/opportunite\/1"/);
assert.doesNotMatch(theme(2,{q:'Non liée'}),/href="#\/projets\/projet\/1"/);
const fiche=String(H.technologies.fiche(ctx,1));
assert.match(fiche,/fiche-apercu/);
assert.match(fiche,/Porteurs/);
assert.match(fiche,/Structures détentrices/);
assert.match(fiche,/pilier-P1/);
assert.match(fiche,/P1\.1/);
assert.match(fiche,/Porteur référencé/);
assert.match(fiche,/Structure détentrice/);
for(const route of ['personne/1','personne/2','structure/1','structure/2','personnes']){
  assert.match(fiche,new RegExp('href="#/ecosysteme/'+route+'"'));
}
assert.match(fiche,/B\. Robert et al\. · Correspondance CRM à confirmer/);
assert.match(fiche,/C\. Dupont/);
assert.doesNotMatch(fiche,/personne\/[34]"/);
assert.match(String(H.technologies.liees(ctx,'Structures_detentrices',1)),/brique\/1/);
assert.equal(String(H.technologies.liees(ctx,'Structures_detentrices',2)),'');
