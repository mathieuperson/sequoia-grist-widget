(function (racine) {
  const H = racine.Hub;
  const {html, lien, vide, icone, section} = H.ui;
  const definitions = {
    formation: ['Formation', 'livre'], recherche: ['Recherche', 'etincelle'],
    innovation: ['Innovation', 'lien'], evenementiel: ['Événementiel', 'bulle'], operations: ['Opérations', 'graphe'],
  };
  const pilotage = [['projets','Projets et opportunités'], ['interactions','Interactions'], ['taches','Tâches'], ['pilotage','Indicateurs']];
  function missionsDomaine(ctx, cle) {
    const noms = [definitions[cle][0], ...(cle === 'innovation' ? ['Innovation et partenariats'] : [])].map(H.normaliser);
    const ids = new Set(ctx.db.lignes('domaines').filter((d) => !d.Archive && noms.includes(H.normaliser(d.Nom))).map(d => d.id));
    const missions = ctx.db.lignes('missions').filter(m => !m.Archive && m.Actif !== false);
    const rattache = m => (m.Domaines || []).some(id => ids.has(id));
    const racines = missions.filter(m => m.Niveau === 1 && (rattache(m) || missions.some(s => s.Parent === m.id && rattache(s))));
    const sous = missions.filter(s => s.Niveau === 2 && racines.some(m => m.id === s.Parent && (rattache(s) || (!(s.Domaines || []).length && rattache(m)))));
    return {racines, sous};
  }
  function barrePilotage() {
    return html`<p class="ariane">${lien('innovation','Innovation')} › Pilotage · Périmètre : tout le cluster</p>`;
  }
  const cartes = items => html`<div class="wiki-tuiles">${items.map(([route, nom, symbole, detail]) =>
    lien(route, html`<span class="wiki-tuile-icone">${icone(symbole, 21)}</span><span class="wiki-tuile-texte"><strong>${nom}</strong>${detail ? html`<small>${detail}</small>` : ''}</span>`, 'wiki-tuile'))}</div>`;
  function presentationCluster() {
    return html`<header class="wiki-entete"><div><h2>Cluster SequoIA</h2><p>Porté par l’Université de Rennes, le cluster réunit les acteurs bretons de la recherche, de la formation et de l’innovation en intelligence artificielle.</p></div></header>
      ${section('Explorer le cluster', cartes(Object.entries(definitions).map(([cle,[nom,icone]]) => [cle,nom,icone]).concat([['ecosysteme','Écosystème','reseau','Carte, structures et personnes']])))}
      ${lien('sciences','Explorer les piliers scientifiques')}`;
  }
  for (const [cle, [titre, symbole]] of Object.entries(definitions)) {
    H.vues[cle] = {titre, icone: symbole, rendre(ctx, params) {
      const {racines, sous} = missionsDomaine(ctx, cle);
      if (!params.length) return html`${section('Missions', racines.length
        ? cartes(racines.map(m => [cle + '/mission/' + m.id, m.Nom, 'cible', m.Description || sous.filter(s => s.Parent === m.id).map(s => s.Nom).join(' · ')])) : vide('Aucune mission reliée à ce domaine dans Grist.'))}
        <p>${lien('wiki/' + cle, 'Consulter la documentation du domaine')}</p>`;
      const m = [...racines, ...sous].find(m => m.id === Number(params[1]));
      if (params[0] !== 'mission' || !m) return html`${vide('Mission introuvable dans ce domaine.')}`;
      const enfants = sous.filter(s => s.Parent === m.id);
      const ids = new Set(m.Niveau === 2 ? [m.id] : enfants.map(s => s.id));
      const lies = table => ctx.db.lignes(table).filter(r => !r.Archive && ids.has(r.Sous_mission));
      const documents = ctx.db.lignes('documents').filter(d => !d.Archive && d.Type === 'Page wiki' && (d.Missions || []).includes(m.id));
      const parent = racines.find(r => r.id === m.Parent);
      return html`
        <p class="ariane">${lien(cle, titre)} ${parent ? html` › ${lien(cle + '/mission/' + parent.id, parent.Nom)}` : ''}</p>
        <header class="fiche-tete"><div><h2>${m.Nom}</h2>${m.Description ? html`<p>${m.Description}</p>` : ''}</div>
        </header>
        ${enfants.length ? section('Sous-missions', cartes(enfants.map(s => [cle + '/mission/' + s.id, s.Nom, 'cible']))) : ''}
        ${H.relations.estPool(m.Nom) ? H.vues.wiki.equipePool(ctx) : ''}
        ${section(H.relations.estPool(m.Nom) ? 'Projets accompagnés' : 'Projets', lies('projets').length ? cartes(lies('projets').map(p => [cle + '/mission/' + m.id + '/projet/' + p.id, p.Titre, 'coche'])) : vide('Aucun projet rattaché.'))}
        ${documents.length ? section('Documentation', cartes(documents.map(d => ['wiki/' + d.id, d.Titre, 'livre']))) : ''}
        <details class="bloc activite"><summary>Activité · ${lies('taches').length} tâche(s) · ${lies('interactions').length} interaction(s)</summary>
        ${ids.size ? html`<div class="fiche-actions">${['tache','interaction'].map((a,i) => html`<button class="btn" data-action="${a}" data-mission="${m.id}" data-domaine="${cle}">+ ${i ? 'Interaction' : 'Tâche'}</button>`)}</div>` : ''}
        ${section('Tâches', H.vues.outilsTaches.listeTaches(ctx, lies('taches')))}
        ${section('Interactions', H.vues.outilsEcosysteme.listeInteractions(ctx, lies('interactions')))}</details>`;
    }};
    const vue = H.vues[cle], mission = vue.rendre;
    vue.rendre = (ctx, params, etat = {}) => {
      if (H.chaires && ['recherche','innovation'].includes(cle)) {
        const {mission:chaire} = H.chaires.contexte(ctx);
        if ((cle==='recherche' && params[0]==='chaires') ||
            (params[0]==='mission' && chaire && Number(params[1])===chaire.id && !params[2]))
          return H.chaires.catalogue(ctx,etat);
        if (cle==='recherche' && !params.length) return html`${section('Chaires',lien('recherche/chaires','Consulter le catalogue et créer une chaire →'),{nombre:H.chaires.chaires(ctx).length})}${mission(ctx,params)}`;
      }
      if (params[2] !== 'projet') return mission(ctx, params);
      const {racines, sous} = missionsDomaine(ctx, cle);
      const p = ctx.db.parId('projets', Number(params[3]));
      const s = sous.find(s => s.id === p?.Sous_mission);
      const m = [...racines, ...sous].find(m => m.id === Number(params[1]));
      if (!p || p.Archive || !m || !s || (s.id !== m.id && s.Parent !== m.id)) return vide('Projet introuvable dans cette mission.');
      return html`<p class="ariane">${lien(cle + '/mission/' + s.id, s.Nom)}</p>${H.vues.projets.rendre(ctx, ['projet', p.id], { depuisMission: true })}`;
    };
  }
  H.domaines = { missionsDomaine, barrePilotage, pilotage };

  // Exploration en lecture seule. Les axes CRM restent indépendants des piliers.
  const actifs = (ctx, table) => ctx.db.lignes(table).filter(x => !x.Archive && x.Actif !== false);
  const themes = ctx => actifs(ctx, 'thematiques');
  const nom = t => t.Nom_FR || t.Nom_EN || t.Code;
  const route = t => 'sciences/' + t.id;
  const pilier = t => /^P[123]$/.test(t.Code);
  const enfants = (liste, t) => liste.filter(x => x.Parent === t.id || (!x.Parent && pilier(t) && String(x.Code).startsWith(t.Code + '.')));
  const raccourcis = items => html`<div class="ex-liens">${items.map(([url,label]) => lien(url,label))}</div>`;
  const fil = (...items) => html`<p class="ariane">${lien('cluster','Accueil')}${items.map(x=>html` › ${x}`)}</p>`;
  const carte = (url, titre, symbole, detail, note, ton) => lien(url, html`
    <span class="ex-icone">${icone(symbole,23)}</span><span class="ex-texte"><strong>${titre}</strong>
    <span>${detail}</span>${note ? html`<small>${note}</small>` : ''}</span><b aria-hidden="true">→</b>`, 'ex-carte ' + ton);
  H.presentationCluster = presentationCluster;
  H.vues.activites = {titre:'Activités',icone:'graphe',rendre(ctx,[page]) {
    if (page === 'international') {
      const selection = table => actifs(ctx,table).filter(x=>x.International === true || x.International === 1);
      const outils = H.vues.outilsEcosysteme;
      return html`${fil(lien('activites','Activités'),'International')}<h2>International</h2>
        <p>Seules les fiches marquées « International » dans Grist sont affichées.</p>
        ${H.ui.section('Opportunités', outils.listeOpportunites(ctx,selection('opportunites').map(opportunite=>({opportunite,roles:[]}))))}
        ${H.ui.section('Interactions', outils.listeInteractions(ctx,selection('interactions'),Infinity))}
        ${H.ui.section('Tâches', H.vues.outilsTaches.listeTaches(ctx,selection('taches')))}`;
    }
    const items = [['projets/portefeuille','Projets','cible','projets'],['projets/entonnoir','Opportunités','lien','opportunites'],
      ['interactions','Interactions','bulle','interactions'],['taches','Tâches','coche','taches']];
    return html`${fil('Activités')}<h2>Activités du Cluster</h2><div class="ex-grille">${items.map(([url,label,i,k])=>
      carte(url,label,i,actifs(ctx,k).length+' au total','','bleu'))}</div>
      ${raccourcis([['activites/international','International'],['pilotage','Indicateurs'],['evenementiel','Événementiel']])}`;
  }};
  const groupes = [
    ['structures','Structures','ecosysteme/structure/',x=>x.Nom],
    ['personnes','Personnes','ecosysteme/personne/',H.relations.nomPersonne],
    ['projets','Projets','projets/projet/',x=>x.Titre],
    ['opportunites','Opportunités','projets/opportunite/',x=>x.Titre],
    ['interactions','Interactions','interactions/',x=>x.Objet],
  ];
  const liensThemes = liste => raccourcis(liste.map(t=>[route(t),t.Code+' · '+nom(t)]));
  H.vues.sciences = {titre:'Sciences',icone:'etincelle',rendre(ctx,[id] = [],etat = {}){
    const liste = themes(ctx);
    const piliers = liste.filter(pilier);
    if (!id) {
      const autres = liste.filter(t=>!pilier(t) && !piliers.some(p=>enfants(liste,p).includes(t)));
      return html`${fil('Sciences')}<h2>Piliers scientifiques</h2>
        <p>Ouvrez un pilier pour voir les fiches associées à ses thématiques.</p>
        <div class="ex-piliers">${piliers.map(p=>carte(route(p),nom(p),'etincelle',p.Code+' · '+enfants(liste,p).length+' thématiques','',
          ({P1:'violet',P2:'bleu',P3:'vert'})[p.Code]))}</div>
        ${!liste.length ? vide('Aucune thématique disponible dans Grist.') : ''}
        ${autres.length ? html`<h3>Axes CRM et autres thématiques</h3><p>Ces fiches conservent leur classement d’origine.</p>${liensThemes(autres)}` : ''}
        <p>${lien('wiki/thematiques','Consulter la feuille de route')}</p>`;
    }
    const t = liste.find(x=>x.id===Number(id));
    if (!t) return html`${fil(lien('sciences','Sciences'))}${vide('Thématique indisponible.')}`;
    const parent = piliers.find(p=>enfants(liste,p).includes(t));
    const sous = enfants(liste,t);
    const ids = new Set([t.id,...sous.map(x=>x.id)]);
    const resultats = groupes.map(([table,label,url,titre])=>{
      const lignes = actifs(ctx,table).filter(x=>Array.isArray(x.Thematiques) && x.Thematiques.some(k=>ids.has(k)))
        .map(x=>[url+x.id,titre(x)||'Sans titre']).sort((a,b)=>a[1].localeCompare(b[1],'fr'));
      return {table,label,lignes};
    }).filter(g=>g.lignes.length);
    const groupe = resultats.find(g=>g.table===etat.filtre) || resultats[0];
    const trouves = groupe?.lignes.filter(([,label])=>H.contient(label,etat.q||''));
    return html`${lien("cluster/thematiques/"+t.id,"Explorer les relations","btn")} ${fil(lien('sciences','Sciences'),...(parent?[lien(route(parent),nom(parent))]:[]),t.Code)}
      <h2>${nom(t)}</h2><p>${t.Origine} ${t.Description}</p>
      ${sous.length ? liensThemes(sous) : ''}
      <h3>Fiches associées</h3>
      ${sous.length ? html`<p>Les résultats incluent les sous-thématiques, sans compter deux fois une même fiche.</p>` : ''}
      ${groupe ? html`<div class="ex-liens">${resultats.map(g=>html`<button type="button" class="btn" aria-pressed="${String(g===groupe)}" data-etat-filtre="${g.table}">${g.label} · ${g.lignes.length}</button>`)}</div>
        <input class="recherche-locale" type="search" data-etat-q value="${etat.q||''}" placeholder="Filtrer par nom ou titre…" aria-label="Filtrer les fiches">
        ${trouves.length ? html`<ul class="ex-resultats">${trouves.map(([url,label])=>html`<li>${lien(url,label)}</li>`)}</ul>` : vide('Aucun résultat pour ce filtre.')}`
        : vide('Aucune fiche reliée dans Grist. Les axes CRM sont consultables séparément dans Sciences.')}
      ${pilier(t) ? lien('wiki/thematiques/'+t.Code,'Lire la présentation du pilier') : ''}
    `;
  }};
  H.exploration = {themes, nom, route, pilier, enfants};
})(typeof window !== 'undefined' ? window : globalThis);
