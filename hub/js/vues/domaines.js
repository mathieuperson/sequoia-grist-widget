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
  H.vues.cluster = {titre:'Le Cluster', icone:'institution', rendre() {
    return html`<header class="wiki-entete"><div><h2>Cluster SequoIA</h2><p>Porté par l’Université de Rennes, le cluster réunit les acteurs bretons de la recherche, de la formation et de l’innovation en intelligence artificielle.</p></div></header>
      ${section('Explorer le cluster', cartes(Object.entries(definitions).map(([cle,[nom,icone]]) => [cle,nom,icone]).concat([['ecosysteme','Écosystème','reseau','Carte, structures et personnes']])))}
      ${section('Piliers scientifiques', cartes([['wiki/thematiques/P1','IA fondamentale','etincelle'],['wiki/thematiques/P2','IA, cybersécurité et défense','cadenas'],['wiki/thematiques/P3','IA, environnement et océan','graphe']]))}`;
  }};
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
    vue.rendre = (ctx, params) => {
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
})(typeof window !== 'undefined' ? window : globalThis);
