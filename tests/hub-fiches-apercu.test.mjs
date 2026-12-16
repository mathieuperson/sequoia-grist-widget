// Exécuter avec node tests/hub-fiches-apercu.test.mjs, sans connexion Grist.
// Toutes les fiches de dossiers commencent par le même aperçu : les deux camps
// d'acteurs (ordre selon l'objet), puis les piliers et axes, tous cliquables vers le CRM.
import assert from 'node:assert/strict';
import '../hub/js/noyau.js';
import '../hub/js/schema.js';
import '../hub/js/relations.js';
import '../hub/js/metier.js';
import '../hub/js/markdown.js';
import '../hub/js/composants.js';
import '../hub/js/actions.js';
import '../hub/js/vues/taches.js';
import '../hub/js/vues/ecosysteme.js';
import '../hub/js/vues/domaines.js';
import '../hub/js/vues/projets.js';
import '../hub/js/vues/chaires.js';
import '../hub/js/vues/technologies.js';

const H = globalThis.Hub;
const tables = {
  thematiques: [{id:1,Code:'P1',Nom_FR:'IA fondamentale'},{id:2,Code:'P2',Nom_FR:'IA, cybersécurité et défense'},
    {id:3,Code:'P2.1',Parent:2,Nom_FR:'IA pour la cybersécurité'},{id:4,Code:'P1.5',Parent:1,Nom_FR:'Interaction humain–IA'}],
  domaines: [{id:1,Nom:'Recherche'},{id:2,Nom:'Innovation'}],
  missions: [{id:10,Nom:'Chaires',Parent:11,Niveau:2},{id:11,Nom:'Recherche académique',Niveau:1,Domaine:1},{id:20,Code:'SM-07',Nom:'Valorisation et transfert',Niveau:1}],
  personnes: [{id:1,Prenom:'Anne',Nom:'Titulaire'},{id:2,Prenom:'Paul',Nom:'Industriel'},{id:3,Prenom:'Léa',Nom:'Encadrante',Labellise_SequoIA:true}],
  structures: [{id:1,Nom:'Entreprise X'},{id:2,Nom:'Équipe Y'}],
  technologies: [{id:1,Nom:'Brique Z',Type:'Brevet',Porteurs:[3],Structures_detentrices:[2],Thematiques:[4],URL_source:'https://hal.science/hal-00000001',Type_lien:'Notice HAL'},
    {id:2,Nom:'Brique citée',Type:'Logiciel',Porteurs_source:'P. Industriel',URL_source:'https://hal.science/hal-00000002',Type_lien:'Article HAL'},{id:3,Nom:'Sans lien',URL_source:'javascript:alert(1)'}],
  projets: [
    {id:1,Titre:'Chaire IA',Type:'Chaire',Thematiques:[1,4],Statut:'En cours',URL:'https://exemple.fr/chaire'},
    {id:2,Titre:'Thèse CIFRE',Type:'CIFRE',Thematiques:[3],Statut:'En cours'},
    {id:3,Titre:'Pool X',Type:"Pool d'ingénieurs",Statut:'En cours'},
  ],
  partiesPrenantes: [
    {id:1,Projet:1,Personne:1,Role:'Titulaire'},{id:2,Projet:1,Structure:1,Role:'Partenaire'},
    {id:3,Projet:2,Structure:1,Role:'Partenaire'},{id:4,Projet:2,Personne:2,Role:'Contact partenaire'},
    {id:5,Projet:2,Personne:3,Role:'Contact Cluster'},{id:7,Projet:3,Structure:1,Role:'Partenaire'},{id:8,Projet:3,Personne:2,Role:'Contact partenaire'},{id:6,Projet:2,Structure:2,Role:'Équipe Cluster'},
  ],
  opportunites: [{id:1,Titre:'Opportunité',Statut:'Qualification',Thematiques:[]}],
  acteursOpportunites: [{id:1,Opportunite:1,Structure:1,Role:'Partenaire'}],
};
const db = {lignes:k=>tables[k]||[],parId:(k,id)=>tables[k]?.find(r=>r.id===id),abonner(){}};
const ctx = {db,rel:H.relations.relier(db),now:new Date('2026-12-16')};
const avant = (page,a,b) => assert.ok(page.indexOf(a) >= 0 && page.indexOf(a) < page.indexOf(b), a+' avant '+b);

const cifre = String(H.vues.projets.rendre(ctx,['projet','2'],{}));
assert.match(cifre,/fiche-apercu/);
avant(cifre,'<h3>Entreprise','<h3>Encadrement académique');
avant(cifre,'fiche-apercu','crm-colonnes');
for (const route of ['structure/1','personne/2','personne/3','structure/2']) assert.match(cifre,new RegExp('href="#/ecosysteme/'+route+'"'));
// Un axe sans son pilier affiche quand même le pilier, cliquable.
assert.match(cifre,/href="#\/sciences\/2"/);
assert.match(cifre,/href="#\/sciences\/3"/);

const chaire = String(H.vues.projets.rendre(ctx,['projet','1'],{}));
avant(chaire,'<h3>Titulaires','<h3>Partenaires');
assert.match(chaire,/Titulaire<\/small>/);
assert.match(chaire,/Site officiel/);
assert.match(chaire,/P1\.5/);

const opp = String(H.vues.projets.rendre(ctx,['opportunite','1'],{}));
avant(opp,'<h3>Partenaires','<h3>Côté Cluster');
assert.match(opp,/href="#\/ecosysteme\/structure\/1"/);
assert.match(opp,/À positionner/);
assert.match(opp,/Porteur à renseigner/);

// Fiches CRM : projets et dossiers regroupés par nature, briques comprises.
const contact = String(H.vues.ecosysteme.rendre(ctx,['personne','2'],{}));
assert.match(contact,/Projets et dossiers/);
avant(contact,'<h4>CIFRE','<h4>Pool d');
avant(contact,'<h4>Pool d','<h4>Briques technologiques');
assert.match(contact,/brique\/2"/);
assert.match(contact,/correspondance à confirmer/);
const encadrante = String(H.vues.ecosysteme.rendre(ctx,['personne','3'],{}));
assert.match(encadrante,/Contact Cluster/);
assert.match(encadrante,/brique\/1"/);
assert.doesNotMatch(encadrante,/correspondance à confirmer/);
const entreprise = String(H.vues.ecosysteme.rendre(ctx,['structure','1'],{}));
avant(entreprise,'<h4>Chaires','<h4>CIFRE');
avant(entreprise,'<h4>CIFRE','<h4>Pool d');
assert.match(String(H.vues.ecosysteme.rendre(ctx,['structure','2'],{})),/brique\/1"/);

// Briques : lien de publication cliquable sous le titre et sur la carte, lien indirect signalé.
const brique = String(H.technologies.fiche(ctx,1));
avant(brique,'href="https://hal.science/hal-00000001"','fiche-apercu');
assert.match(brique,/hal\.science\/hal-00000001<\/span>/);
assert.doesNotMatch(brique,/Lien indirect/);
assert.match(String(H.technologies.fiche(ctx,2)),/Lien indirect/);
const sansLien = String(H.technologies.fiche(ctx,3));
assert.match(sansLien,/Lien de publication à renseigner/);
assert.doesNotMatch(sansLien,/javascript:/);
assert.match(String(H.technologies.liste(ctx,{})),/href="https:\/\/hal\.science\/hal-00000002"[^>]*>HAL ↗/);

// Type de brique visible : pastille sur la fiche et les cartes, filtres en boutons avec compte.
assert.match(String(H.technologies.fiche(ctx,1)),/type-brique type-brevet grand/);
const cat = String(H.technologies.liste(ctx,{}));
assert.match(cat,/data-etat-genre="Brevet" aria-pressed="false">.*Brevets <span class="compte">1/s);
assert.match(cat,/type-brique type-logiciel/);
assert.doesNotMatch(String(H.technologies.liste(ctx,{genre:'Brevet'})),/Brique citée/);

// Chercheurs labellisés : badge sur la fiche, repère dans l'aperçu, filtre de l'annuaire.
assert.match(String(H.vues.ecosysteme.rendre(ctx,['personne','3'],{})),/Chercheur labellisé SequoIA/);
assert.doesNotMatch(String(H.vues.ecosysteme.rendre(ctx,['personne','2'],{})),/badge labellise/);
assert.match(String(H.vues.projets.rendre(ctx,['projet','2'],{})),/personne\/3"[^>]*>[^<]*<\/a><i class="ap-label"/);
const annuaire = String(H.vues.ecosysteme.rendre(ctx,['personnes'],{labellises:'oui'}));
assert.match(annuaire,/data-etat-labellises checked/);
assert.match(annuaire,/personne\/3"/);
assert.doesNotMatch(annuaire,/personne\/2"/);

console.log('fiches-apercu : OK');
