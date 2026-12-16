// Formulaires d'édition du Hub (formulaires.js + actions.editerFiche) dans un vrai navigateur,
// avec un faux ctx.db en mémoire (données fictives). node tests/browser/hub-formulaires.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const PAGE = new URL('./hub-formulaires.html', import.meta.url).href;
const opts={headless:true,args:['--allow-file-access-from-files']};
if(process.env.PLAYWRIGHT_CHROMIUM_PATH)opts.executablePath=process.env.PLAYWRIGHT_CHROMIUM_PATH;
const b = await chromium.launch(opts);
const p = await b.newPage({viewport:{width:900,height:1100}});
const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto(PAGE+'?v=personne'); await p.waitForSelector('.modale');
// ajouter un rattachement à OSE
await p.click('.f-liste:nth-of-type(1) [data-ajouter]');
await p.keyboard.type('OSE'); await p.waitForTimeout(100); await p.keyboard.press('Enter');
await p.fill('.f-liste:nth-of-type(1) .f-ligne:last-child input[placeholder^="Fonction"]','Chercheur associé');
// retirer IMT Atlantique
await p.click('.f-liste:nth-of-type(1) .f-ligne[data-cle="102"] [data-retirer]');
// ajouter un téléphone
await p.click('.f-liste:nth-of-type(2) [data-ajouter]');
await p.keyboard.type('02 99 00 00 00');
await p.selectOption('.f-liste:nth-of-type(2) .f-ligne:last-child select','Téléphone');
await p.fill('input[name=f_Commentaire], textarea[name=f_Commentaire]','Vu au séminaire');
await p.click('.modale button[type=submit]'); await p.waitForTimeout(300);
const ops=await p.evaluate(()=>window.OPS);
assert.deepEqual(ops,[
  {type:'modifier',table:'personnes',id:1,champs:{Commentaire:'Vu au séminaire'}},
  {type:'modifier',table:'rattachements',id:102,champs:{Archive:true}},
  {type:'creer',table:'rattachements',champs:{Type_lien:'Contact CRM',Confidentialite:'Restreint',Structure:13,Fonction:'Chercheur associé',Personne:1}},
  {type:'creer',table:'coordonnees',champs:{Type:'Téléphone',Confidentialite:'Restreint',Valeur:'02 99 00 00 00',Personne:1}},
]);
const q = await b.newPage({viewport:{width:900,height:1000}});
q.on('pageerror',e=>errs.push(e.message));
await q.goto(PAGE+'?v=projet'); await q.waitForSelector('.modale');
await q.click('.f-liste [data-ajouter]'); await q.keyboard.type('Alice'); await q.waitForTimeout(100); await q.keyboard.press('Enter');
await q.click('.modale button[type=submit]'); await q.waitForTimeout(300);
assert.match(await q.evaluate(()=>document.querySelector('.erreurs')?.textContent||''),/rôle/);
assert.equal(await q.evaluate(()=>window.OPS),null);
await q.selectOption('.f-liste .f-ligne:last-child select','Contact Cluster');
await q.click('.modale button[type=submit]'); await q.waitForTimeout(300);
assert.deepEqual(await q.evaluate(()=>window.OPS),[{type:'creer',table:'partiesPrenantes',champs:{Personne:2,Structure:0,Role:'Contact Cluster',Projet:5,Confidentialite:'Interne'}}]);
assert.deepEqual(errs,[]);
console.log('hub-formulaires : OK');
await b.close();
