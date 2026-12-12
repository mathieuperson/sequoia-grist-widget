// Exécution hors ligne : node --test tests/hub-atlas.test.mjs
import assert from 'node:assert/strict';
globalThis.window=globalThis;
await import('../carte.js');
await import('../hub/js/noyau.js');
await import('../hub/js/composants.js');
await import('../hub/js/vues/carte-ecosysteme.js');
const {modele,rendre,monter}=Hub.carteEcosysteme;
const tables={
  structures:[
    {id:1,Nom:'Laboratoire',Nature:'Recherche',Thematiques:[2],Secteurs:[8]},
    {id:2,Nom:'Entreprise',Nature:'Economique'},
    {id:3,Nom:'<Inconnu>'},{id:4,Nom:'Archivé',Archive:true},
  ],
  thematiques:[{id:1,Code:'P1'},{id:2,Parent:1,Code:'P1.1'}],
  secteurs:[{id:8,Nom:'Industrie'}],
};
const site=(Ville,Code_postal,Latitude,Longitude)=>({Ville,Code_postal,Latitude,Longitude});
const sitesParStructure=new Map([
  [1,[site('Cesson-Sévigné','35510',48.12,-1.62),site('CESSON-SEVIGNE','35510',48.13,-1.62)]],
  [2,[site('Brest','29200',48.39,-4.49),site('Paris','75005',48.85,2.34)]],
]);
const ctx={db:{lignes:k=>tables[k]||[]},rel:{index:()=>({sitesParStructure})},rafraichir(){}};
const v=modele(ctx,{});
assert.equal(v.region,3);
assert.equal(v.points.length,4);
assert.equal(v.sansPosition.length,1);
assert.deepEqual(v.groupes.map(([k,a])=>[k,a.length]),[['Rennes',2],['Brest',1]]);
assert.equal(v.villes.length,1);
assert.equal(modele(ctx,{periode:'detail',pole:'Brest'}).visibles.length,1);
assert.equal(modele(ctx,{q:'Paris'}).mode,'tous');
assert.equal(modele(ctx,{theme:'1',secteur:'8'}).points.length,2);
assert.equal(modele(ctx,{nature:'Economique'}).region,1);
assert.equal(modele(ctx,{periode:'tous'}).visibles.length,4);
assert.match(String(rendre(ctx,{})),/&lt;Inconnu&gt;/);
assert.match(String(rendre(ctx,{q:'inexistant'})),/Aucune implantation/);
assert.match(String(rendre(ctx,{periode:'detail',pole:'Brest'})),/ecosysteme\/structure\/2/);
let click;
const etat={};
const contenu={querySelector:s=>s==='.atlas'?{addEventListener:(ev,fn)=>{click=fn;}}:null};
const choisir=dataset=>{
  monter(contenu,ctx,etat);
  click({target:{closest:()=>({dataset,hasAttribute:k=>k==='data-atlas-reset' ? !!dataset.reset : Object.hasOwn(dataset,k.slice(5))})}});
};
choisir({pole:'Brest'});
assert.equal(modele(ctx,etat).nom,'Brest');
choisir({ville:'Brest'});
assert.equal(modele(ctx,etat).mode,'detail');
choisir({reset:true});
assert.equal(modele(ctx,etat).mode,'region');
