// Tests unitaires de SequoIA Hub (couche de données, relations, règles
// métier, utilitaires), sur données fictives. Même harnais que les autres
// suites : les scripts sont chargés dans un bac à sable vm.
//   node tests/hub/hub.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import { tablesFictives, sourceMemoire, NOW } from './donnees-fictives.mjs';

const fichiers = ['noyau', 'schema', 'donnees', 'relations', 'metier', 'markdown', 'composants'];
const src = fichiers.map((f) => fs.readFileSync(new URL(`../../hub/js/${f}.js`, import.meta.url), 'utf8')).join('\n');
const sandbox = { console, Intl, Date, Math, JSON, Map, Set, Promise, setTimeout, clearTimeout, URL };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const Hub = sandbox.Hub;
Hub.horloge = () => NOW;

let pass = 0, fail = 0;
function eq(actual, expected, label) {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a === b) pass++;
  else { fail++; console.log(`FAIL  ${label}\n      obtenu :  ${a}\n      attendu : ${b}`); }
}
const ok = (c, label) => eq(!!c, true, label);
async function rejette(promesse, label) {
  try { await promesse; fail++; console.log(`FAIL  ${label} (aucune erreur)`); }
  catch (e) { ok(e instanceof Hub.ErreurDonnees, label); }
}
const D = (y, m, d) => Date.UTC(y, m - 1, d) / 1000;

// ---------- Noyau ----------
eq(Hub.echapper('<a href="x">\'&'), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;', 'échappement HTML');
ok(Hub.contient('Équipe Bêta Rennes', 'equipe beta'), 'recherche sans accents ni casse');
ok(!Hub.contient('Équipe Bêta', 'gamma'), 'recherche négative');
eq(Hub.joursJusqua(D(2026, 12, 11), NOW), 0, "échéance aujourd'hui");
eq(Hub.joursJusqua(D(2026, 12, 8), NOW), -3, 'échéance passée');
eq(Hub.joursJusqua(null, NOW), null, 'sans échéance');
eq(Hub.aujourdhuiDate(NOW), D(2026, 12, 11), 'date du jour au format Grist');
eq(Hub.minuitParis(D(2026, 12, 2)), D(2026, 12, 2) - 3600, 'minuit à Paris en hiver');
eq(Hub.minuitParis(D(2026, 7, 2)), D(2026, 7, 2) - 7200, "minuit à Paris en été");
eq(Hub.urlSure('javascript:alert(1)'), null, 'URL javascript: refusée');
eq(Hub.urlSure('exemple.org'), 'https://exemple.org', 'URL sans schéma complétée en https');
eq(Hub.urlSure('data:text/html,x'), null, 'URL data: refusée');
eq(Hub.formatDate(D(2026, 12, 1)), '01/12/2026', 'format de date');
eq(Hub.initiales('Camille Exemple'), 'CE', 'initiales');

// ---------- Gabarit HTML ----------
eq(String(Hub.ui.html`<p>${'<script>'}</p>`), '<p>&lt;script&gt;</p>', 'gabarit : valeur échappée');
eq(String(Hub.ui.html`<p>${Hub.ui.brut('<b>x</b>')}</p>`), '<p><b>x</b></p>', 'gabarit : valeur sûre conservée');
eq(String(Hub.ui.html`<ul>${['<a>', 'b'].map((x) => Hub.ui.html`<li>${x}</li>`)}</ul>`), '<ul><li>&lt;a&gt;</li><li>b</li></ul>', 'gabarit : listes');
eq(String(Hub.ui.html`${null}${undefined}${false}`), '', 'gabarit : valeurs vides');

// ---------- Markdown (repli sans bibliothèques) ----------
eq(Hub.markdown.rendreMarkdown('<img src=x onerror=alert(1)>\nligne'), '<p>&lt;img src=x onerror=alert(1)&gt;<br>ligne</p>', 'Markdown sans DOMPurify : texte échappé');
eq(Hub.markdown.rendreMarkdown('  '), '', 'Markdown vide');
eq(Hub.markdown.rendreMarkdown('# t', { marked: { parse: () => '<h1>t</h1>' } }), '<p># t</p>', 'Markdown sans assainisseur : jamais de HTML brut');

// ---------- Couche de données ----------
const tables = tablesFictives();
const source = sourceMemoire(tables);
const db = Hub.donnees.creerDonnees(source);
await db.charger();
eq(db.etat.physiques.structures, 'Hub_Structures', 'nom temporaire Hub_Structures résolu');
eq(db.etat.physiques.interactions, 'Hub_Interactions', 'nom temporaire Hub_Interactions résolu');
ok(!source.appels.some((a) => a[0] === 'fetchTable' && a[1] === 'Interactions'), 'table historique homonyme jamais lue');
eq(db.manquantes(), [], 'tables essentielles présentes');
eq(db.lignes('structures').length, 6, 'structures chargées');
eq(db.parId('structures', 2).Categories, ['Laboratoire'], "liste ['L', …] normalisée");
eq(db.parId('interactions', 1).Opportunites, [1], 'liste de références normalisée');
eq(Hub.donnees.versGrist({ A: [1, 2], B: 'x', C: undefined }), { A: ['L', 1, 2], B: 'x', C: null }, 'écriture : listes au format Grist');
try { Hub.donnees.versGrist({ UID: 'x' }); fail++; console.log('FAIL colonne protégée acceptée'); } catch (e) { ok(e instanceof Hub.ErreurDonnees, 'écriture : UID protégé'); }
eq(Hub.donnees.normaliserValeur(['E', 'TypeError']), null, 'formule en erreur → vide');
await rejette(db.modifier('structures', 1, { Nom: 'x' }), 'écriture refusée dans Structures (liste blanche)');
await rejette(db.modifier('taches', 999, { Titre: 'x' }), 'écriture sur un enregistrement inexistant refusée');

// Table non conforme : signature V1 absente → non lue.
const t2 = tablesFictives();
delete t2.Hub_Interactions;
t2.Interactions = { colIds: ['Objet'], data: { id: [1], Objet: ['historique'] } };
const db2 = Hub.donnees.creerDonnees(sourceMemoire(t2));
await db2.charger();
eq(db2.lignes('interactions').length, 0, 'table historique sans signature V1 non lue');
ok(db2.etat.nonConformes.includes('interactions') && db2.manquantes().includes('interactions'), 'table non conforme signalée');

// Écritures : création et rechargement.
const nid = await db.creer('taches', { Titre: 'Tâche créée en test', Type: 'Action', Statut: 'À faire', Structures_concernees: [5] });
eq(db.parId('taches', nid).Titre, 'Tâche créée en test', 'création puis rechargement');
eq(db.parId('taches', nid).Structures_concernees, [5], 'liste écrite et relue');
const dernierAppel = source.appels.filter((a) => a[0] === 'applyUserActions').pop()[1];
eq(dernierAppel[0].slice(0, 2), ['AddRecord', 'Taches'], 'action Grist AddRecord sur la table physique');

// ---------- Relations ----------
const rel = Hub.relations.relier(db);
eq(rel.parents(2).map((s) => s.id), [1], 'laboratoire composante de l’université');
eq(rel.enfants(2).map((s) => s.id), [3], 'équipe composante du laboratoire');
const fs4 = rel.ficheStructure(4);
eq(fs4.interactions.map((i) => i.id), [1], 'fiche structure : interactions via participants');
eq(fs4.opportunites.map((x) => x.opportunite.id).sort(), [1, 2], 'fiche structure : opportunités via acteurs');
eq(fs4.personnes.map((x) => x.personne.id), [1], 'fiche structure : personnes rattachées');
eq(fs4.relations.map((x) => x.autre.id), [6], 'fiche structure : relations hors hiérarchie');
eq(fs4.taches.map((t) => t.id), [1], 'fiche structure : tâches concernées');
const fp1 = rel.fichePersonne(1);
eq(fp1.rattachements.map((x) => x.structure.id), [4], 'fiche personne : rattachements');
eq(fp1.interactions.map((i) => i.id), [1], 'fiche personne : interactions');
eq(fp1.coordonnees.length, 1, 'fiche personne : coordonnées');
const fo1 = rel.ficheOpportunite(1);
eq(fo1.acteurs.map((a) => a._acteur.type), ['structure', 'personne', 'structure'], 'fiche opportunité : acteurs personne ou structure');
eq(fo1.taches.map((t) => t.id).sort(), [1, 4], 'fiche opportunité : tâches');
eq(rel.partenairesOpportunite(1).map((s) => s.id), [4], 'partenaires d’une opportunité (hors Cluster)');
eq(rel.dernierEchangeStructure(5), D(2026, 9, 15) - 3600, 'dernier échange avec une structure');
eq(rel.libelle('opportunites', 4), 'Qualification Delta', 'libellé générique');

// ---------- Règles métier ----------
const M = Hub.metier;
const t = (champs) => Object.assign({ id: 99, Titre: 'x', Statut: 'À faire' }, champs);
eq(M.horizonTache(t({ Echeance: D(2026, 12, 8) }), NOW), 'retard', 'horizon : retard');
eq(M.horizonTache(t({ Echeance: D(2026, 12, 11) }), NOW), 'aujourdhui', "horizon : aujourd'hui");
eq(M.horizonTache(t({ Echeance: D(2026, 12, 18) }), NOW), 'semaine', 'horizon : 7 jours');
eq(M.horizonTache(t({ Echeance: D(2027, 1, 30) }), NOW), 'plusTard', 'horizon : plus tard');
eq(M.horizonTache(t({}), NOW), 'sansEcheance', 'horizon : sans échéance');
eq(M.horizonTache(t({ Statut: 'Réalisée', Echeance: D(2026, 1, 1) }), NOW), 'realisee', 'horizon : réalisée même en retard');
const g = M.grouperTaches(db.lignes('taches'), NOW);
eq(g.retard.map((x) => x.id), [1], 'groupes : retard');
eq(g.aujourdhui.map((x) => x.id), [2], "groupes : aujourd'hui");
eq(g.semaine.map((x) => x.id), [3], 'groupes : semaine');
eq(M.basculerTache(t({}), NOW), { Statut: 'Réalisée', Date_realisation: D(2026, 12, 11) }, 'cocher : réalisée datée du jour');
eq(M.basculerTache(t({ Statut: 'Réalisée', Date_realisation: 1 }), NOW), { Statut: 'À faire', Date_realisation: null }, 'décocher : rouverte');

const e1 = M.etatsOpportunite(fo1, NOW);
eq(Object.keys(e1.flags).filter((k) => e1.flags[k]), ['bloque', 'retard', 'aRevoir'], 'états : bloqué, échéance dépassée, à revoir');
eq(e1.bloque.id, 4, 'blocage = tâche en attente');
eq(e1.prochaine.id, 1, 'prochaine action = plus proche échéance');
eq(e1.etiquettes.map((x) => x.cle), ['bloque', 'retard', 'aRevoir'], 'étiquettes par gravité');
const e4 = M.etatsOpportunite(rel.ficheOpportunite(4), NOW);
ok(e4.flags.sansAction && e4.flags.froid, 'opportunité sans action et froide (87 jours)');
eq(e4.flags.stagne, false, "âge dans l'étape inconnu : jamais supposé");
const e3 = M.etatsOpportunite(rel.ficheOpportunite(3), NOW);
eq(e3.urgence, 0, 'opportunité close : aucun état');
eq(M.etats({ taches: [], dernierEchange: null, now: NOW }).flags.froid, false, 'aucun échange connu : pas « froid » par défaut');

const cols = M.colonnesEntonnoir(db.lignes('opportunites'), false);
eq(cols[0].label, 'Statut à fixer', "entonnoir : colonne des statuts à fixer en tête");
eq(cols[0].items.map((o) => o.id), [2], 'entonnoir : opportunité sans statut');
ok(!cols.some((c) => c.statut === 'Abandonnée'), 'entonnoir : closes masquées par défaut');
ok(M.colonnesEntonnoir(db.lignes('opportunites'), true).some((c) => c.statut === 'Abandonnée' && c.items.length === 1), 'entonnoir : closes affichables');
eq(M.colonnesEntonnoir([{ id: 9, Statut: 'Statut inconnu' }], false).pop().items.map((o) => o.id), [9], 'entonnoir : statut hors vocabulaire conservé');

const rl = M.relances(db.lignes('opportunites'), rel.partenairesOpportunite, rel.dernierEchangeStructure, NOW);
eq(rl.map((r) => [r.structure.id, r.jours]), [[5, 87]], 'relances : partenaire actif sans échange depuis plus de 30 jours');

const ind = M.indicateurs({ opportunites: db.lignes('opportunites'), interactions: db.lignes('interactions'), taches: db.lignes('taches'), projets: [] }, NOW);
eq([ind.opportunites.actives, ind.opportunites.aRevoir, ind.opportunites.montantPipeline], [2, 1, 45000], 'indicateurs : opportunités actives, à revoir, montant en cours');
eq(ind.interactions.trenteJours, 1, 'indicateurs : interactions sur 30 jours');
eq(ind.interactions.parMois.length, 12, 'indicateurs : série de 12 mois');
eq(ind.interactions.parMois[11], { cle: '2026-12', valeur: 1 }, 'indicateurs : mois courant');
eq(M.validerTache({ Titre: ' ' }), ['Le titre est obligatoire.'], 'validation : titre de tâche');
eq(M.validerInteraction({ Date: NOW, Objet: 'x' }, [{ Personne: 1, Structure: 2 }]), ['Chaque participant est une personne ou une structure.'], 'validation : participant XOR (I03)');
eq(M.validerInteraction({ Date: null, Objet: '' }, []).length, 2, 'validation : date et objet obligatoires');

console.log(`\n${pass} passed, ${fail} failed (hub)`);
if (fail) process.exit(1);
