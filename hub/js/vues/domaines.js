(function (racine) {
  const H = racine.Hub;
  const {html, lien, vide, icone, section} = H.ui;
  const definitions = {
    formation: ['Formation', 'livre'], recherche: ['Recherche', 'etincelle'],
    innovation: ['Innovation', 'lien'], evenementiel: ['Événementiel', 'bulle'], operations: ['Opérations', 'graphe'],
  };
  const pilotage = [['projets','Projets et opportunités'], ['interactions','Interactions'], ['taches','Tâches'], ['pilotage','Indicateurs']];
  function libelle(nom) {
    return ['porteurs de technos','porteurs de technologies'].includes(H.normaliser(nom)) ? 'Briques technologiques' : nom;
  }
  const partenariat=m=>H.normaliser(m?.Nom)==='recherche partenariale';
  const chaire=nom=>['chaire','chaires'].includes(H.normaliser(nom));
  const nomIndustriel=nom=>/^chaires? industrielles?$/.test(H.normaliser(nom));
  function industrielle(ctx,p) {
    return nomIndustriel(p.Type)||nomIndustriel(ctx.db.parId('missions',p.Sous_mission)?.Nom)
      || (p.Dispositifs||[]).some(id=>nomIndustriel(ctx.db.parId('dispositifs',id)?.Nom));
  }
  function domaineImpose(m,parent,type) {
    if (chaire(m?.Nom)||(!m&&chaire(type))) return 'Recherche';
    if (partenariat(parent)||partenariat(m)||H.normaliser(m?.Nom||type)==='cifre') return 'Innovation';
    return '';
  }
  function domaineParNom(ctx,nom) {
    return ctx.db.lignes('domaines').find(d=>!d.Archive && (H.normaliser(d.Nom)===H.normaliser(nom)
      || (nom==='Innovation'&&H.normaliser(d.Nom)==='innovation et partenariats')));
  }
  function classement(ctx,p) {
    if(industrielle(ctx,p)) return ['Innovation','Chaires industrielles'];
    const m=ctx.db.parId('missions',p.Sous_mission);
    const parent=ctx.db.parId('missions',m?.Parent||p.Mission);
    const dispositif=(p.Dispositifs||[]).map(id=>ctx.db.parId('dispositifs',id)?.Nom).find(Boolean);
    const type=libelle(m?.Nom||(H.normaliser(p.Type)==='projet'?null:p.Type)||dispositif||'Sous-type à préciser');
    const ids=[p.Domaines,m?.Domaines,parent?.Domaines].find(a=>a?.length)||[];
    const d=ids.map(id=>ctx.db.parId('domaines',id)).find(d=>d&&!d.Archive);
    const nom=domaineImpose(m,parent,type)||d?.Nom||'Domaine à préciser';
    return [H.normaliser(nom)==='innovation et partenariats'?'Innovation':nom,chaire(type)?'Chaires':type];
  }

  function prospectsActifs(ctx) {
    const {prospects}=H.perimetre(ctx);
    const echanges=new Map();
    for(const p of ctx.db.lignes('participants')) {
      if(p.Archive) continue;
      const i=ctx.db.parId('interactions',p.Interaction);
      if(!i||i.Archive) continue;
      for(const id of [p.Structure,p.Structure_representee]) if(prospects.has(id)) {
        if(!echanges.has(id)) echanges.set(id,new Map());
        echanges.get(id).set(i.id,i);
      }
    }
    return ctx.db.lignes('structures').filter(s=>!s.Archive&&prospects.has(s.id))
      .map(s=>({s,echanges:[...(echanges.get(s.id)?.values()||[])].sort((a,b)=>(b.Date||0)-(a.Date||0))}));
  }
  function prospection(ctx,m,etat) {
    const q=etat.prospect||'';
    const liste=prospectsActifs(ctx)
      .filter(({s,echanges})=>!q||H.contient([s.Nom,s.Sigle,...echanges.map(i=>i.Objet)].join(' '),q))
      .sort((a,b)=>(b.echanges[0]?.Date||0)-(a.echanges[0]?.Date||0)||H.comparerFr(a.s.Nom,b.s.Nom));
    const sans=liste.filter(x=>!x.echanges.length).length;
    const visibles=liste.filter(x=>!etat.sans||!x.echanges.length);
    return html`<div class="barre-outils"><input type="search" class="recherche-locale" data-etat-prospect value="${q}"
        aria-label="Rechercher un prospect ou un échange" placeholder="Prospect, sigle ou objet d’un échange…">
      <label class="bascule"><input type="checkbox" data-etat-sans ${etat.sans?'checked':''}> Sans échange (${sans})</label></div>
      <div class="pf-liste"><strong>${visibles.length} prospect${visibles.length===1?'':'s'}</strong>
      ${visibles.length?visibles.map(({s,echanges})=>html`<details class="pf-prospect">
        <summary>${H.ui.logoStructure(s,'petit')}<strong>${s.Nom||s.Sigle}</strong>
          <span class="meta">${echanges.length?html`${H.formatDate(echanges[0].Date,{utc:false})} · ${echanges[0].Objet||'Sans objet'}`:'Aucun échange'}</span>
          <span class="compte">${echanges.length}</span></summary>
        <div class="pf-suite"><div class="fiche-actions">${lien('ecosysteme/structure/'+s.id,'Fiche de la structure')}
          <button class="btn petit" data-action="interaction" data-mission="${m.id}" data-domaine="innovation" data-structure="${s.id}">+ Interaction</button></div>
          ${H.vues.outilsEcosysteme.listeInteractions(ctx,echanges,Infinity)}</div></details>`):vide('Aucun prospect pour cette sélection.')}</div>`;
  }
  function missionsDomaine(ctx, cle) {
    const noms = [definitions[cle][0], ...(cle === 'innovation' ? ['Innovation et partenariats'] : [])].map(H.normaliser);
    const ids = new Set(ctx.db.lignes('domaines').filter((d) => !d.Archive && noms.includes(H.normaliser(d.Nom))).map(d => d.id));
    const missions = ctx.db.lignes('missions').filter(m => !m.Archive && m.Actif !== false)
      .map(m=>({...m,Nom:libelle(m.Nom)}));
    const rattache = m => (m.Domaines || []).some(id => ids.has(id));
    const racines = missions.filter(m => m.Niveau === 1 && (partenariat(m) ? cle==='innovation' :
      rattache(m) || missions.some(s => s.Parent === m.id && rattache(s))));
    const sous = missions.filter(s => s.Niveau === 2 && (chaire(s.Nom) ? cle==='recherche' :
      racines.some(m => m.id === s.Parent && (partenariat(m)||rattache(s)||(!(s.Domaines||[]).length&&rattache(m))))));
    // Grist partage l’identifiant Chaires. Le dispositif distingue le parcours industriel.
    if(cle==='innovation' && !sous.some(m=>nomIndustriel(m.Nom))) {
      const source=missions.find(m=>chaire(m.Nom)&&racines.some(r=>r.id===m.Parent&&partenariat(r)));
      const dispositifs=ctx.db.lignes('dispositifs').filter(d=>!d.Archive&&nomIndustriel(d.Nom));
      if(source && dispositifs.length===1) sous.push({...source,Nom:'Chaires industrielles',Description:'',dispositifIndustriel:dispositifs[0].id});
    }
    return {racines, sous};
  }
  function catalogueDirect(ctx) {
    const {racines,sous}=missionsDomaine(ctx,'recherche');
    const mission=H.chaires?.contexte(ctx).mission;
    return !!mission && racines.length===1 && sous.length===1 && sous[0].id===mission.id;
  }
  function barrePilotage(ctx,espace) {
    if(espace==='projets') return html`<p class="ariane">${lien('activites','Pilotage')} › Tout le cluster</p>`;
    return html`<p class="ariane">${lien('activites','Pilotage')}</p>`;
  }
  const cartes = items => html`<div class="wiki-tuiles">${items.map(([route, nom, symbole, detail]) =>
    lien(route, html`<span class="wiki-tuile-icone">${icone(symbole, 21)}</span><span class="wiki-tuile-texte"><strong>${nom}</strong>${detail ? html`<small>${detail}</small>` : ''}</span>`, 'wiki-tuile'))}</div>`;
  function presentationCluster() {
    return html`<header class="wiki-entete"><div><h2>Cluster SequoIA</h2><p>Porté par l’Université de Rennes, le cluster réunit les acteurs bretons de la recherche, de la formation et de l’innovation en intelligence artificielle.</p></div></header>
      ${section('Explorer le cluster', cartes(Object.entries(definitions).map(([cle,[nom,icone]]) => [cle,nom,icone]).concat([['ecosysteme','Écosystème','reseau','Carte, structures et personnes']])))}
      ${lien('sciences','Explorer les piliers scientifiques')}`;
  }
  for (const [cle, [titre, symbole]] of Object.entries(definitions)) {
    H.vues[cle] = {titre, icone: symbole, rendre(ctx, params, etat = {}) {
      const {racines, sous} = missionsDomaine(ctx, cle);
      if (!params.length && cle==='recherche' && !racines.length) return lien('wiki/recherche','Consulter la documentation du domaine');
      if (!params.length) return html`${section('Missions', racines.length
        ? cartes(racines.map(m => [cle + '/mission/' + m.id, m.Nom, 'cible', m.Description || sous.filter(s => s.Parent === m.id).map(s => s.Nom).join(' · ')])) : vide('Aucune mission reliée à ce domaine dans Grist.'))}
        <p>${lien('wiki/' + cle, 'Consulter la documentation du domaine')}</p>`;
      const m = [...racines, ...sous].find(m => m.id === Number(params[1]));
      if (params[0] !== 'mission' || !m) return html`${vide('Mission introuvable dans ce domaine.')}`;
      const prospectionActive=cle==='innovation' && H.normaliser(m.Nom)==='prospection';
      const enfants = sous.filter(s => s.Parent === m.id);
      const ids = new Set(m.Niveau === 2 ? [m.id] : enfants.map(s => s.id));
      const lies = table => ctx.db.lignes(table).filter(r => !r.Archive && ids.has(r.Sous_mission));
      const documents = ctx.db.lignes('documents').filter(d => !d.Archive && d.Type === 'Page wiki' && (d.Missions || []).includes(m.id));
      const parent = racines.find(r => r.id === m.Parent);
      return html`
        <p class="ariane">${lien(cle, titre)} ${parent ? html` › ${lien(cle + '/mission/' + parent.id, parent.Nom)}` : ''}</p>
        <header class="fiche-tete"><div><h2>${m.Nom}</h2>${m.Description ? html`<p>${m.Description}</p>` : ''}</div>
        </header>
        ${enfants.length ? H.dossiers.branches(ctx,cle,enfants) : ''}
        ${H.relations.estPool(m.Nom) ? H.vues.wiki.equipePool(ctx) : ''}
        ${prospectionActive ? prospection(ctx,m,etat) : m.Niveau===2 ? H.dossiers.portefeuille(ctx,m,cle,etat) : ''}
        ${prospectionActive && (lies('projets').length||lies('opportunites').length) ? html`<details class="bloc activite"><summary>Dossiers liés</summary>${H.dossiers.portefeuille(ctx,m,cle,etat)}</details>` : ''}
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
            (cle==='recherche' && params[0]==='mission' && chaire && Number(params[1])===chaire.id && !params[2]))
          return H.chaires.catalogue(ctx,etat);
        if (cle==='recherche' && !params.length && catalogueDirect(ctx)) return H.chaires.catalogue(ctx,etat);
      }
      if (params[2] !== 'projet') return mission(ctx, params, etat);
      const {racines, sous} = missionsDomaine(ctx, cle);
      const p = ctx.db.parId('projets', Number(params[3]));
      const s = sous.find(s => s.id === p?.Sous_mission);
      const m = [...racines, ...sous].find(m => m.id === Number(params[1]));
      if (!p || p.Archive || !m || !s || (s.dispositifIndustriel&&!industrielle(ctx,p)) || (s.id !== m.id && s.Parent !== m.id)) return vide('Projet introuvable dans cette mission.');
      return html`<p class="ariane">${lien(cle + '/mission/' + s.id, s.Nom)}</p>${H.vues.projets.rendre(ctx, ['projet', p.id], { depuisMission: true })}`;
    };
  }
  H.domaines = { catalogueDirect, prospectsActifs, industrielle, nomIndustriel, classement, libelle, domaineImpose, domaineParNom, missionsDomaine, barrePilotage, pilotage };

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
      return html`${fil(lien('activites','Pilotage'),'International')}<h2>International</h2>
        <p>Seules les fiches marquées « International » dans Grist sont affichées.</p>
        ${H.ui.section('Opportunités', outils.listeOpportunites(ctx,selection('opportunites').map(opportunite=>({opportunite,roles:[]}))))}
        ${H.ui.section('Interactions', outils.listeInteractions(ctx,selection('interactions'),Infinity))}
        ${H.ui.section('Tâches', H.vues.outilsTaches.listeTaches(ctx,selection('taches')))}`;
    }
    const items = [
      ['projets/portefeuille','Projets','cible','projets'],
      ['projets','Opportunités','lien','opportunites'],
      ['interactions','Interactions','bulle','interactions'],
      ['taches','Tâches','coche','taches']
    ];
    return html`<section class="hub-pilotage"><h2>Vue d’ensemble</h2>
      <div class="hub-mesures">${items.map(([url,label,i,k])=>
        lien(url,html`<span>${icone(i,20)} ${label}</span><strong>${actifs(ctx,k).length}</strong>${icone('suivant',16)}`,'hub-mesure '+k))}</div>
      ${cartes([['pilotage','Indicateurs','graphe','Suivi du cluster'],['activites/international','International','institution','Activités à l’international']])}
      </section>`;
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
    const {visible}=H.perimetre(ctx);
    const resultats = groupes.map(([table,label,url,titre])=>{
      const lignes = actifs(ctx,table).filter(x=>visible(table,x.id) && Array.isArray(x.Thematiques) && x.Thematiques.some(k=>ids.has(k)))
        .map(x=>[url+x.id,titre(x)||'Sans titre']).sort((a,b)=>a[1].localeCompare(b[1],'fr'));
      return {table,label,lignes};
    }).filter(g=>g.lignes.length);
    const groupe = resultats.find(g=>g.table===etat.filtre) || resultats[0];
    const trouves = groupe?.lignes.filter(([,label])=>H.contient(label,etat.q||''));
    return html`${lien("cluster/thematiques/"+t.id,"Explorer les relations","btn")} ${fil(lien('sciences','Sciences'),...(parent?[lien(route(parent),nom(parent))]:[]),t.Code)}
      <h2>${nom(t)}</h2><p>${t.Origine} ${t.Description}</p>
      ${sous.length ? liensThemes(sous) : ''}
      <div class="barre-outils"><h3>Fiches associées</h3>${H.filtreProspects(ctx)}</div>
      ${sous.length ? html`<p>Les résultats incluent les sous-thématiques, sans compter deux fois une même fiche.</p>` : ''}
      ${groupe ? html`<div class="ex-liens">${resultats.map(g=>html`<button type="button" class="btn" aria-pressed="${String(g===groupe)}" data-etat-filtre="${g.table}">${g.label} · ${g.lignes.length}</button>`)}</div>
        <input class="recherche-locale" type="search" data-etat-q value="${etat.q||''}" placeholder="Filtrer par nom ou titre…" aria-label="Filtrer les fiches">
        ${trouves.length ? html`<ul class="ex-resultats">${trouves.map(([url,label])=>html`<li>${lien(url,label)}</li>`)}</ul>` : vide('Aucun résultat pour ce filtre.')}`
        : vide('Aucune fiche reliée pour ce périmètre.')}
      ${pilier(t) ? lien('wiki/thematiques/'+t.Code,'Lire la présentation du pilier') : ''}
    `;
  }};
  H.exploration = {themes, nom, route, pilier, enfants};
})(typeof window !== 'undefined' ? window : globalThis);
