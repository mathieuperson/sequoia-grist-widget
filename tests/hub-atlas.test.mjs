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

await import('../hub/js/vues/organigramme.js');
tables.relationsStructures=[
  {Type_relation:'Relation avec SequoIA',Structure_source:1,Statut:'Consortium'},
  {Type_relation:'Relation avec SequoIA',Structure_source:2,Statut:'Prospect'},
  {Type_relation:'Relation avec SequoIA',Structure_source:3,Statut:'Prospect',Date_fin:1},
];
tables.rattachements=[{Personne:11,Structure:2},{Personne:12,Structure:2},{Personne:12,Structure:1}];
tables.structures[1].Secteurs=[8];
tables.structures[1].Nom='Prospect exemple';
const plan=(etat={})=>String(Hub.organigramme.rendre(ctx,etat));
assert.equal(modele(ctx,{}).points.length,2);
assert.equal(Hub.perimetre(ctx).visible('personnes',11),false);
assert.equal(Hub.perimetre(ctx).visible('personnes',12),true);
assert.equal(Hub.perimetre(ctx).visible('structures',3),true);
assert.doesNotMatch(plan(),/Prospect exemple/);
assert.match(plan(),/Consortium · 1/);
assert.match(plan({filtre:'consortium'}),/ecosysteme\/structure\/1/);
assert.doesNotMatch(plan({periode:'arbre'}),/Prospect exemple/);
ctx.inclureProspects=true;
assert.equal(modele(ctx,{}).points.length,4);
assert.match(plan({filtre:"entreprises"}),/data-etat-filtre="entreprises\/Industrie"/);
assert.match(plan({filtre:'entreprises/Industrie'}),/Prospect exemple/);
assert.match(plan({periode:'arbre'}),/Prospect exemple/);
assert.match(plan(),/ca-fenetre/);
assert.match(plan({periode:'lignes'}),/mt-station/);
assert.match(plan({q:'prospect'}),/ecosysteme\/structure\/2/);
tables.structures[0].Categories=['Laboratoire'];
assert.match(plan({filtre:'recherche'}),/recherche\/Laboratoires/);
for(let id=10;id<25;id++) tables.structures.push({id,Nom:'Firme '+id,Nature:'Economique',Secteurs:[8]});
const secteur={filtre:'entreprises/Industrie'};
assert.match(plan(secteur),/1 \/ 2/);
assert.doesNotMatch(plan(secteur),/Firme 24/);
assert.match(plan({...secteur,pageCarte:1}),/Firme 24/);
const events={},surface={style:{},offsetWidth:800,offsetHeight:400};
const cadre={clientWidth:800,clientHeight:400,addEventListener:(k,f)=>events[k]=f,
  setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:800,height:400})};
const root={querySelector:k=>k==='.ca-plan'?surface:cadre,addEventListener:(k,f)=>events['root'+k]=f};
let nettoye=false;
globalThis.ResizeObserver=class {observe(){} disconnect(){nettoye=true;}};
const nettoyer=Hub.organigramme.monter({querySelector:()=>root},ctx,{});
const zoom=z=>events.rootclick({target:{closest:()=>({dataset:{zoom:z},hasAttribute:()=>false})}});
zoom('+');
assert.match(surface.style.transform,/scale\(1.25\)/);
events.pointerdown({button:0,isPrimary:true,pointerId:1,clientX:10,clientY:20});
events.pointermove({buttons:1,pointerId:1,clientX:70,clientY:40});
assert.match(surface.style.transform,/60px,20px/);
zoom('0');
assert.match(surface.style.transform,/0px,0px\) scale\(1\)/);
nettoyer();
assert.ok(nettoye);
