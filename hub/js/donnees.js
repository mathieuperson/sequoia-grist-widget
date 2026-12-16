// SequoIA Hub — couche centralisée d'accès aux données Grist.
// C'est le seul fichier qui parle à Grist : lecture des tables, résolution
// des noms physiques, normalisation des valeurs, écritures, rechargement et
// erreurs. Les vues ne manipulent que des enregistrements normalisés et
// passent par cette couche pour écrire (priorité T1 du lot 0).
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { TABLES, ESSENTIELLES } = Hub.schema;

  class ErreurDonnees extends Error {}

  // Tables dans lesquelles le widget a le droit d'écrire (refus par défaut).
  const ECRITURE = ['technologies','structures','sites','coordonnees','interactions', 'participants', 'taches', 'opportunites', 'historiqueOpportunites', 'projets', 'historiqueProjets', 'acteursOpportunites', 'partiesPrenantes', 'personnes', 'rattachements', 'relationsStructures'];
  // Colonnes que le widget n'écrit jamais : identité, traçabilité, calculs.
  const PROTEGEES = ['id', 'UID', 'Date_creation', 'Date_maj', 'Source', 'ID_externe', 'manualSort'];

  // ---- Source : l'API des widgets Grist (remplacée par un faux en test) ----
  function sourceGrist(g) {
    const docApi = g && g.docApi;
    if (!docApi) throw new ErreurDonnees('API Grist indisponible');
    return {
      listTables: () => (docApi.listTables ? docApi.listTables() : Promise.resolve(null)),
      fetchTable: (t) => docApi.fetchTable(t),
      applyUserActions: (actions) => docApi.applyUserActions(actions),
      // Choix réels d'une colonne (métadonnées seulement, jeton à courte durée).
      async colonnes(t) {
        if (!docApi.getAccessToken) return [];
        const { token, baseUrl } = await docApi.getAccessToken({ readOnly: true });
        const r = await fetch(`${baseUrl}/tables/${encodeURIComponent(t)}/columns?auth=${encodeURIComponent(token)}`);
        if (!r.ok) return [];
        return (await r.json()).columns || [];
      },
    };
  }

  // Grist renvoie les colonnes en tableaux parallèles ; une liste de
  // références vaut ['L', 1, 2] et une formule en erreur ['E', …].
  function normaliserValeur(v) {
    if (Array.isArray(v)) {
      if (v[0] === 'L') return v.slice(1);
      if (v[0] === 'E') return null;
    }
    return v === undefined ? null : v;
  }
  function enregistrements(colonnes) {
    const ids = (colonnes && colonnes.id) || [];
    const noms = Object.keys(colonnes || {}).filter((c) => c !== 'id' && !c.startsWith('gristHelper_'));
    return ids.map((id, i) => {
      const r = { id };
      noms.forEach((c) => { r[c] = normaliserValeur(colonnes[c][i]); });
      return r;
    });
  }
  function versGrist(champs) {
    const out = {};
    Object.keys(champs || {}).forEach((c) => {
      if (PROTEGEES.includes(c)) throw new ErreurDonnees(`Colonne protégée : ${c}`);
      const v = champs[c];
      out[c] = Array.isArray(v) ? ['L', ...v] : (v === undefined ? null : v);
    });
    return out;
  }

  function creerDonnees(source, options) {
    const opts = Object.assign({ tables: Object.keys(TABLES) }, options || {});
    const etat = { charge: false, physiques: {}, absentes: [], nonConformes: [], erreurs: [], chargeLe: null };
    const donnees = {};
    const index = {};
    const abonnes = new Set();
    const cacheChoix = {};

    function indexer(logique, lignes) {
      donnees[logique] = lignes;
      index[logique] = new Map(lignes.map((r) => [r.id, r]));
    }

    async function resoudre() {
      let existantes = null;
      try { existantes = await source.listTables(); } catch (e) { existantes = null; }
      return (logique) => {
        const def = TABLES[logique];
        if (!existantes) return def.candidats[0];
        return def.candidats.find((n) => existantes.includes(n)) || null;
      };
    }

    async function chargerTable(logique, physique) {
      const def = TABLES[logique];
      let colonnes;
      try { colonnes = await source.fetchTable(physique); }
      catch (e) { etat.absentes.push(logique); indexer(logique, []); return; }
      const presentes = Object.keys(colonnes || {});
      const manque = def.signature.filter((c) => !presentes.includes(c));
      if (manque.length) {
        // Une table qui ne porte pas la signature V1 n'est pas lue (jamais de
        // repli silencieux sur une table historique).
        etat.nonConformes.push(logique);
        indexer(logique, []);
        delete etat.physiques[logique];
        return;
      }
      indexer(logique, enregistrements(colonnes));
    }

    async function charger(logiques) {
      const cibles = logiques || opts.tables;
      if (!logiques) { etat.absentes = []; etat.nonConformes = []; etat.erreurs = []; }
      const nom = await resoudre();
      await Promise.all(cibles.map(async (logique) => {
        const physique = etat.physiques[logique] || nom(logique);
        if (!physique) { if (!etat.absentes.includes(logique)) etat.absentes.push(logique); indexer(logique, []); return; }
        etat.physiques[logique] = physique;
        await chargerTable(logique, physique);
      }));
      etat.charge = true;
      etat.chargeLe = Hub.maintenant();
      abonnes.forEach((fn) => { try { fn(cibles); } catch (e) { console.error(e); } });
      return etat;
    }

    function lignes(logique) { return donnees[logique] || []; }
    function parId(logique, id) { return (index[logique] && index[logique].get(id)) || null; }
    function disponible(logique) { return !!etat.physiques[logique] && !etat.absentes.includes(logique) && !etat.nonConformes.includes(logique); }
    function manquantes() { return ESSENTIELLES.filter((l) => !disponible(l)); }

    function physiquePourEcriture(logique) {
      if (!ECRITURE.includes(logique)) throw new ErreurDonnees(`Écriture non autorisée dans « ${logique} »`);
      if (!disponible(logique)) throw new ErreurDonnees(`Table « ${logique} » indisponible`);
      return etat.physiques[logique];
    }

    // Toutes les écritures passent par ici : un lot d'actions atomique, puis
    // rechargement des seules tables touchées.
    async function executer(operations) {
      const actions = operations.map((op) => {
        const t = physiquePourEcriture(op.table);
        if (op.type === 'creer') {
          // Structures et sites se créent dans Grist (dédoublonnage) ; les coordonnées et liens, depuis les fiches.
          if(['structures','sites'].includes(op.table)) throw new ErreurDonnees('Création non autorisée.');
          if (op.idTemporaire != null && (!Number.isInteger(op.idTemporaire) || op.idTemporaire >= 0)) {
            throw new ErreurDonnees('Identifiant temporaire invalide');
          }
          return ['AddRecord', t, op.idTemporaire ?? null, versGrist(op.champs)];
        }
        if (op.type === 'modifier') {
          if (!parId(op.table, op.id)) throw new ErreurDonnees('Enregistrement introuvable');
          return ['UpdateRecord', t, op.id, versGrist(op.champs)];
        }
        throw new ErreurDonnees('Opération inconnue');
      });
      let res;
      try { res = await source.applyUserActions(actions); }
      catch (e) {
        etat.erreurs.push({ quand: Hub.maintenant(), message: 'Écriture refusée par Grist' });
        throw new ErreurDonnees("L'enregistrement a échoué (Grist a refusé l'écriture).");
      }
      await charger([...new Set(operations.map((op) => op.table))]);
      return (res && res.retValues) || [];
    }
    async function creer(table, champs) { return (await executer([{ type: 'creer', table, champs }]))[0]; }
    async function modifier(table, id, champs) { await executer([{ type: 'modifier', table, id, champs }]); }

    async function choix(logique, colonne) {
      const cle = `${logique}.${colonne}`;
      if (cacheChoix[cle]) return cacheChoix[cle];
      let liste = null;
      try {
        if (source.colonnes && etat.physiques[logique]) {
          const col = (await source.colonnes(etat.physiques[logique])).find((c) => c.id === colonne);
          const w = col && col.fields && col.fields.widgetOptions ? JSON.parse(col.fields.widgetOptions) : null;
          if (w && Array.isArray(w.choices) && w.choices.length) liste = w.choices;
        }
      } catch (e) { liste = null; }
      if (!liste) liste = (Hub.schema.VOCABULAIRES[cle] || []).slice();
      // Les valeurs déjà saisies restent proposées, même hors liste.
      lignes(logique).forEach((r) => { const v = r[colonne]; if (v && typeof v === 'string' && !liste.includes(v)) liste.push(v); });
      cacheChoix[cle] = liste;
      return liste;
    }

    function abonner(fn) { abonnes.add(fn); return () => abonnes.delete(fn); }

    const definitions=new Map();
    async function colonnesEdition(k) {
      if(!definitions.has(k)) {
        const cols=await source.colonnes(etat.physiques[k]);
        if(!cols?.length) throw new ErreurDonnees('Champs indisponibles. Actualisez le Hub.');
        definitions.set(k,cols.filter(({id,fields:f})=>f?.type&&!f.isFormula&&!PROTEGEES.includes(id)&&!id.startsWith('grist')&&!['Attachments','PositionNumber'].includes(f.type)));
      }
      return definitions.get(k);
    }
    // Import métier explicite. Aucun nom de table, de colonne ou de formule ne vient du fichier.
    async function importerVeille(tech, pistes) {
      await charger();
      for (const k of ['opportunites','historiqueOpportunites','thematiques','missions']) {
        if (!disponible(k)) throw new ErreurDonnees('Table indisponible : '+k);
      }
      const tables=await source.listTables();
      if (!tables || !tables.includes('Sources') || etat.physiques.opportunites!=='Hub_Opportunites' ||
          (tables.includes('Technologies') && !disponible('technologies')))
        throw new ErreurDonnees('Schéma du Hub incompatible ou accès insuffisant.');
      const sources=enregistrements(await source.fetchTable('Sources'));
      const lot=Hub.veille.preparer({lignes,parId},tech,pistes,sources);
      const actions=[];
      if (!tables.includes('Technologies')) {
        const col=(id,type='Text',opts={})=>({id,type,isFormula:false,...opts});
        const choix=(id,choices)=>col(id,'Choice',{widgetOptions:JSON.stringify({choices})});
        const ref=(id,t)=>col(id,'RefList:'+t);
        const calcul=(id,formula)=>col(id,'Text',{isFormula:true,formula});
        actions.push(['AddTable','Technologies',[
          col('Nom'),choix('Type',['Logiciel','Jeu de données','Brevet','Modèle IA','Démonstrateur','Autre']),
          calcul('Piliers', '", ".join(sorted(set(t.Code.split(".")[0] for t in $Thematiques if (t.Code or "").startswith("P"))))'),
          calcul('Axes', '", ".join(sorted(t.Code for t in $Thematiques if "." in (t.Code or "")))'),
          ref('Thematiques','Thematiques'),choix('Validation_scientifique',['À confirmer','Validé','À revoir']),
          col('Justification_rattachement'),col('Description'),col('Porteurs_source'),col('Structures_source'),
          col('URL_source','Text',{widgetOptions:'{"widget":"HyperLink"}'}),col('Type_lien'),col('Note_verification'),
          col('Alignement_indicatif_sur_3','Int'),col('Licence'),col('Famille_brevet'),
          choix('Statut_valorisation',['À qualifier','En qualification','En maturation','Transféré','Sans suite']),
          ref('Opportunites','Hub_Opportunites'),ref('Projets','Projets'),ref('Porteurs','Personnes'),
          ref('Structures_detentrices','Hub_Structures'),ref('Secteurs_potentiels','Secteurs'),
          col('TRL','Int'),col('Propriete_intellectuelle'),ref('Documents','Documents'),
          col('Date_recensement','Date'),col('Document_source'),col('Source','Ref:Sources'),col('ID_externe'),
          col('UID','Text',{formula:'UUID()',recalcWhen:0}),
          col('Date_creation','DateTime:Europe/Paris',{formula:'NOW()',recalcWhen:0}),
          col('Date_maj','DateTime:Europe/Paris',{formula:'NOW()',recalcWhen:2}),
          {...choix('Confidentialite',['Public','Interne','Restreint','Confidentiel']),formula:'"Interne"'},col('Archive','Bool')
        ]]);
      }
      if (!tables.includes('Technologies')) actions.push(['ModifyColumn','Technologies','Date_maj',{recalcWhen:2}]);
      if (lot.source) actions.push(['AddRecord','Sources',-1,lot.source]);
      lot.opportunites.forEach(({id,champs,historique})=>{
        actions.push(['AddRecord','Hub_Opportunites',id,champs],
          ['AddRecord','Historique_statuts_opportunites',null,historique]);
      });
      for(const row of lot.briques) actions.push(['AddRecord','Technologies',null,row]);
      await source.applyUserActions(actions);
      await charger();
    }
    return { importerVeille, colonnesEdition, etat, charger, lignes, parId, disponible, manquantes, executer, creer, modifier, choix, abonner };
  }

  Hub.ErreurDonnees = ErreurDonnees;
  Hub.donnees = { sourceGrist, creerDonnees, enregistrements, normaliserValeur, versGrist, ECRITURE, PROTEGEES };
})(typeof window !== 'undefined' ? window : globalThis);
