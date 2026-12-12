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
  executer:async ops=>{ecritures.push(...ops);return [15];},
}};
const original = globalThis.FormData;
try {
  globalThis.FormData = class { constructor(f){this.f=f;} get(key){return this.f[key];} };
  await H.actions.ACTIONS.interaction(testCtx,{thematique:'2',reseau:'oui'});
  assert.match(String(formulaire.corps),/data-id="2">Observation/);
  assert.deepEqual(await formulaire.valider({Date:'2026-01-01',Objet:'Exemple',themes:[2]}),[]);
  assert.deepEqual(ecritures[0].champs.Thematiques,[2]);
  await H.actions.ACTIONS.tache(testCtx,{interaction:'15'});
  assert.deepEqual(await formulaire.valider({Titre:'Relance'}),[]);
  assert.equal(ecritures[1][1].Interaction,15);
} finally { globalThis.FormData=original; }

await import('../hub/js/vues/chaires.js');
const donnees = {
  domaines:[{id:20,Nom:'Recherche'}],
  missions:[{id:5,Niveau:1,Nom:'Recherche partenariale',Domaines:[20]},{id:6,Niveau:2,Parent:5,Nom:'Chaires'}],
  personnes:[{id:22,Nom:'Exemple',Prenom:'Test'}],thematiques:tables.thematiques,
  projets:[],partiesPrenantes:[],
};
let lot, destination;
const base = {
  disponible:()=>true,abonner:()=>{},choix:async()=>['Préparation'],
  lignes:k=>donnees[k]||[],parId:(k,id)=>donnees[k]?.find(r=>r.id===id),
  executer:async ops=>{lot=ops;return [81];},
};
const recherche = {db:base,rel:H.relations.relier(base),naviguer:r=>{destination=r;}};
const saisie = {Titre:'Chaire de test',Description:'Exemple',Role:'Titulaire',Statut:'Préparation',themes:[2]};
try {
  globalThis.FormData = class {constructor(f){this.f=f;} get(key){return this.f[key];}};
  await H.actions.ACTIONS.chaire(recherche);
  assert.ok((await formulaire.valider(saisie)).length);
  assert.ok((await formulaire.valider({...saisie,Nom:'Exemple',Prenom:'Test'})).length);
  assert.equal(lot,undefined);
  assert.deepEqual(await formulaire.valider({...saisie,Nom:'Nouvelle',Prenom:'Personne'}),[]);
  assert.equal(lot[2].champs.Personne,lot[1].idTemporaire);
  assert.equal(lot[2].champs.Projet,lot[0].idTemporaire);
  assert.deepEqual(await formulaire.valider({...saisie,contacts:[22]}),[]);
  assert.deepEqual(lot.map(o=>o.table),['projets','partiesPrenantes','historiqueProjets']);
  assert.equal(lot[0].champs.Sous_mission,6);
  assert.deepEqual(lot[0].champs.Thematiques,[2]);
  assert.equal(destination,'projets/projet/81');
  donnees.projets.push({...lot[0].champs,id:81});
  donnees.partiesPrenantes.push({...lot[1].champs,id:82,Projet:81});
  recherche.rel=H.relations.relier(base);
  assert.equal(recherche.rel.fichePersonne(22).projets[0].id,81);
  assert.match(H.chaires.catalogue(recherche,{q:'Observation'}).toString(),/Titulaire/);
  assert.match(H.chaires.catalogue(recherche,{q:'Exemple'}).toString(),/projets\/projet\/81/);
  assert.ok((await formulaire.valider({...saisie,contacts:[22]})).length);
} finally { globalThis.FormData=original; }

await import('../hub/js/vues/taches.js');
await import('../hub/js/vues/dossiers.js');
donnees.domaines.push({id:30,Nom:'Innovation'});
donnees.missions[0].Domaines.push(30);
donnees.missions.push({id:9,Niveau:2,Parent:5,Nom:'CIFRE'});
donnees.dispositifs=[{id:12,Nom:'CIFRE'}];
donnees.opportunites=[
  {id:1,Titre:'Dossier A',Sous_mission:9,Dispositifs:[12],Statut:'Montage'},
  {id:2,Titre:'Dossier B',Dispositifs:[12],Statut:'Qualification'},
  {id:3,Titre:'Dossier C',Sous_mission:9,Statut:''},
  {id:4,Titre:'Dossier D',Sous_mission:9,Statut:'Abandonnée'},
  {id:5,Titre:'Dossier E',Sous_mission:9,Statut:'Montage',Archive:true},
];
const portefeuille = etat=>String(H.vues.innovation.rendre(recherche,['mission','9'],etat));
assert.match(portefeuille({}),/Dossier B/);
assert.doesNotMatch(portefeuille({}),/Dossier [CDE]/);
assert.match(portefeuille({periode:'inconnus'}),/Dossier C/);
assert.match(portefeuille({periode:'tous'}),/Dossier D/);
assert.doesNotMatch(portefeuille({periode:'montage'}),/Dossier [BCDE]/);
assert.match(portefeuille({filtre:'opportunites-1'}),/Réunion et CR/);
base.choix=async k=>k==='projets'?['En cours','Terminé']:['Montage','Qualification'];
try {
  globalThis.FormData=class {constructor(f){this.f=f;}get(k){return this.f[k];}};
  for (const table of ['projets','opportunites']) {
    const projet=table==='projets';
    await H.actions.ACTIONS['nouveau-dossier'](recherche,{mission:'9',domaine:'innovation',table});
    assert.deepEqual(await formulaire.valider({Titre:'Nouveau',Statut:projet?'En cours':'Montage',contacts:[22],structures:[1],themes:[2]}),[]);
    assert.deepEqual(lot[0].champs.Dispositifs,[12]);
    assert.equal(lot[0].champs.Sous_mission,9);
    assert.equal(lot[1].champs[projet?'Projet':'Opportunite'],-1);
    assert.equal(lot[2].champs.Personne,22);
    const action=projet?'statut-projet':'statut-opportunite';
    const id=projet?81:1;
    await H.actions.ACTIONS[action](recherche,{id,action});
    assert.deepEqual(await formulaire.valider({Statut:projet?'Terminé':'Qualification'}),[]);
    assert.equal(lot[0].table,table);
    assert.equal(lot[1].champs[projet?'Projet':'Opportunite'],id);
    assert.equal(lot[1].champs.Ancien_statut,projet?'Préparation':'Montage');
  }
  await H.actions.ACTIONS.interaction(recherche,{projet:81,reunion:'oui',reseau:'oui'});
  assert.deepEqual(await formulaire.valider({Date:'2026-01-01',Objet:'Point projet',Type:'Réunion',Compte_rendu:'CR test',contacts:[22]}),[]);
  assert.deepEqual(lot[0].champs.Projets,[81]);
  assert.equal(lot[0].champs.Compte_rendu,'CR test');
  assert.equal(lot[1].champs.Interaction,-1);
} finally {globalThis.FormData=original;}

// Conversion d'une opportunité : une seule écriture groupée, historique conservé.
base.choix=async()=>['Montage','Concrétisée'];
base.charger=async()=>{};
const source=donnees.opportunites[0];
Object.assign(source,{Thematiques:[2],Secteurs:[3],Confidentialite:'Restreint'});
donnees.acteursOpportunites=[{Opportunite:1,Personne:22,Role:'Contact partenaire'},{Opportunite:1,Structure:1,Role:'Partenaire'}];
try {
  globalThis.FormData=class {constructor(f){this.f=f;}get(k){return this.f[k];}};
  const convertir=async()=>{
    await H.actions.ACTIONS['statut-opportunite'](recherche,{id:1,action:'statut-opportunite'});
    assert.deepEqual(await formulaire.valider({Statut:'Concrétisée'}),[]);
  };
  await convertir();
  assert.equal(lot.filter(op=>op.table==='projets').length,1);
  const p=lot[0];
  assert.equal(p.champs.Statut,'En cours');
  assert.equal(p.champs.Sous_mission,9);
  assert.deepEqual(p.champs.Thematiques,[2]);
  assert.deepEqual(p.champs.Dispositifs,[12]);
  assert.equal(lot.filter(op=>op.table==='partiesPrenantes').length,2);
  assert.deepEqual(lot.find(op=>op.table==='opportunites').champs,{Statut:'Concrétisée',Projets:[p.idTemporaire]});
  assert.equal(lot.at(-1).champs.Ancien_statut,'Montage');
  assert.equal(lot.at(-1).champs.Nouveau_statut,'Concrétisée');
  source.Projets=[81];
  await convertir();
  assert.equal(lot.length,2);
  assert.equal(lot[0].champs.Projets,undefined);
  source.Projets=[];
  donnees.projets.push({id:82,Titre:source.Titre});
  await convertir();
  assert.equal(lot.length,2);
  source.Statut='Concrétisée';
  assert.match(portefeuille({}),/Créer ou rattacher un projet/);
  await H.actions.ACTIONS['lier-projet'](recherche,{id:1});
  assert.ok((await formulaire.valider({Projet:'nouveau',Titre:source.Titre})).length);
  assert.deepEqual(await formulaire.valider({Projet:'82'}),[]);
  assert.equal(lot.length,1);
  assert.deepEqual(lot[0].champs,{Projets:[82]});
  source.Projets=[82];
  assert.doesNotMatch(portefeuille({}),/Créer ou rattacher un projet/);
  assert.ok((await formulaire.valider({Projet:'82'})).length);
  await H.actions.ACTIONS['nouveau-dossier'](recherche,{mission:'9',domaine:'innovation',table:'opportunites'});
  assert.deepEqual(await formulaire.valider({Titre:'Création directe',Statut:'Concrétisée',structures:[1]}),[]);
  assert.equal(lot[0].table,'projets');
  assert.deepEqual(lot.find(op=>op.table==='opportunites').champs.Projets,[lot[0].idTemporaire]);
} finally {globalThis.FormData=original;}

await import('../hub/js/vues/projets.js');
const afficher = (type,id)=>String(H.vues.projets.rendre(recherche,[type,String(id)],{}));
source.Statut=' Concrétisée ';
source.Projets=[];
assert.match(afficher('opportunite',1),/data-action="lier-projet"/);
source.Projets=[999];
assert.match(afficher('opportunite',1),/archivée ou inaccessible/);
assert.doesNotMatch(afficher('opportunite',1),/data-action="lier-projet"/);
source.Projets=[82];
assert.match(afficher('opportunite',1),/Ouvrir le projet/);
donnees.interactions=[
  {id:71,Opportunites:[1],Objet:'Avant le lancement'},
  {id:72,Opportunites:[1],Projets:[82],Objet:'Double rattachement'},
];
recherche.rel=H.relations.relier(base);
const rendu=afficher('projet',82);
assert.match(rendu,/Avant le lancement/);
assert.equal(rendu.match(/Double rattachement/g)?.length,1);

tables.relationsStructures=[{Type_relation:'Relation avec SequoIA',Statut:'Prospect',Structure_source:1}];
assert.doesNotMatch(page(1),/Double lien/);
assert.doesNotMatch(reseau(['thematiques','1'],'structures'),/cluster\/structures\/1/);
ctx.inclureProspects=true;
assert.match(page(1),/Double lien/);
assert.match(reseau(['thematiques','1'],'structures'),/cluster\/structures\/1/);

// Une même sous-mission Grist peut desservir les deux catalogues.
donnees.dispositifs.push({id:42,Nom:'Chaire industrielle'});
donnees.missions.push({id:10,Niveau:1,Nom:'Transfert de technologies',Domaines:[30]},
  {id:11,Niveau:2,Parent:10,Nom:'Porteurs de technos'},
  {id:15,Niveau:2,Parent:10,Nom:'Prospection'});
donnees.projets=[
  {id:100,Titre:'Académique',Sous_mission:6,Domaines:[30,20]},
  {id:101,Titre:'Industrielle',Sous_mission:6,Type:'Chaire',Dispositifs:[42],Domaines:[20]},
  {id:102,Titre:'Thèse',Sous_mission:9,Domaines:[20,30]},
  {id:103,Titre:'Technologie',Sous_mission:11},
  {id:104,Titre:'Sans rattachement'},
  {id:105,Titre:'Invisible',Archive:true}
];
const classement=p=>H.domaines.classement(recherche,p);
assert.deepEqual(donnees.projets.slice(0,4).map(classement),[
  ['Recherche','Chaires'],['Innovation','Chaires industrielles'],['Innovation','CIFRE'],['Innovation','Briques technologiques']
]);
assert.deepEqual(H.chaires.chaires(recherche).map(p=>p.id),[100]);
assert.doesNotMatch(String(H.vues.recherche.rendre(recherche,[])),/Recherche partenariale/);
assert.match(String(H.vues.innovation.rendre(recherche,['mission','5'])),/Chaires industrielles/);
const catalogue=afficher('portefeuille',0);
assert.equal(catalogue.match(/data-route="projets\/projet\//g)?.length,5);
assert.doesNotMatch(catalogue,/Invisible|Porteurs de technos/);
assert.match(catalogue,/Domaine à préciser/);
assert.match(catalogue,/Tout déplier/);
donnees.structures=[{id:1,Nom:'Prospect Alpha'},{id:2,Nom:'Prospect Beta'},{id:3,Nom:'Partenaire Gamma'}];
donnees.relationsStructures=donnees.structures.map(s=>({Type_relation:'Relation avec SequoIA',Structure_source:s.id,Statut:s.id===3?'Partenaire':'Prospect'}));
donnees.participants=[{Structure:1,Interaction:71},{Structure_representee:1,Interaction:71}];
recherche.rel=H.relations.relier(base);
const prospection=etat=>String(H.vues.innovation.rendre(recherche,['mission','15'],etat));
assert.match(prospection({}),/2 prospects/);
assert.match(prospection({}),/data-structure="1"/);
assert.equal(prospection({}).match(/#\/interactions\/71"/g)?.length,1);
assert.doesNotMatch(prospection({}),/Partenaire Gamma/);
assert.doesNotMatch(prospection({sans:'oui'}),/Prospect Alpha/);
assert.match(prospection({sans:'oui'}),/Prospect Beta/);
assert.doesNotMatch(prospection({prospect:'Alpha'}),/Prospect Beta/);
