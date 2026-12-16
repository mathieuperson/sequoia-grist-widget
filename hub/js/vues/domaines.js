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

  // Les contacts de suivi ne sont ni des titulaires ni des partenaires institutionnels.
  // Le filtre des prospects limite la liste des structures, pas les rôles
  // déjà affichés dans la fiche d’un projet accessible à cet utilisateur.
  function repereProjet(ctx,p,genre='projet') {
    const [domaine,type]=classement(ctx,p);
    const partenaire=domaine==='Innovation';
    if (!partenaire && !chaire(type) && !chaire(p.Type) && !p.Type_chaire) return null;
    const table=partenaire?'structures':'personnes';
    const roles=partenaire?['partenaire']:['titulaire','co-titulaire','porteur','porteuse'];
    const acteurs=new Map();
    const participations=genre==='projet'?ctx.rel.ficheProjet(p.id)?.parties:ctx.rel.ficheOpportunite(p.id)?.acteurs;
    for (const a of participations || []) {
      const id=partenaire?a.Structure:a.Personne;
      if (a.Archive || !id || !roles.includes(H.normaliser(a.Role))) continue;
      const r=ctx.db.parId(table,id);
      if (!r || r.Archive) continue;
      const nom=partenaire ? r.Sigle||r.Nom : r.Nom_complet||[r.Prenom,r.Nom].filter(Boolean).join(' ');
      if (nom) acteurs.set(id,{nom,complet:partenaire?r.Nom||nom:nom});
    }
    if (!acteurs.size) return null;
    const liste=[...acteurs.values()];
    const noms=liste.map(a=>a.nom).join(' · ');
    const complets=liste.map(a=>a.complet).join(' · ');
    const role=partenaire?'Partenaire':'Titulaire';
    return {
      texte:noms+' '+complets,
      contenu:html`<span class="projet-acteur ${partenaire?'partenaire':'titulaire'}" title="${role}${liste.length>1?'s':''} · ${complets}">${icone(partenaire?'institution':'personne',14)}<span>${noms}</span></span>`,
    };
  }
  function titreProjet(p,repere) {
    const titre=p.Titre||p.Acronyme||'Sans titre';
    return repere ? html`<span class="projet-identite"><span>${titre}</span>${repere.contenu}</span>` : titre;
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
    // Accès transversaux. Conserver les identifiants et le classement Grist.
    if (cle==='innovation') {
      const formation=missionsDomaine(ctx,'formation');
      for(const nom of ['projets etudiants','hackathons','formation continue']) {
        const original=formation.sous.find(s=>H.normaliser(s.Nom)===nom);
        if(!original || racines.some(m=>m.id===original.id)) continue;
        const partage={...original,Parent:null,origine:'formation'};
        racines.push(partage);
        if(!sous.some(s=>s.id===original.id)) sous.push(partage);
      }
    }
    // Une mission de recherche sans enfants porte directement ses dossiers.
    if(cle==='recherche') for(const m of racines) {
      if(!sous.some(s=>s.Parent===m.id)&&['chaires','doctorats','post-doctorats'].includes(H.normaliser(m.Nom))){
        m.directe=true;
        sous.push(m);
      }
    }
    return {racines, sous};
  }
  function catalogueDirect(ctx) {
    const {racines,sous}=missionsDomaine(ctx,'recherche');
    const mission=H.chaires?.contexte(ctx).mission;
    return !!mission && racines.length===1 && sous.length===1 && sous[0].id===mission.id;
  }
  function barrePilotage(ctx,espace) {
    if(espace==='projets') return H.ui.ariane([['activites','Pilotage']],'Tout le cluster');
    return H.ui.ariane([],'Pilotage');
  }
  const cartes = items => html`<div class="wiki-tuiles">${items.map(([route, nom, symbole, detail]) =>
    lien(route, html`<span class="wiki-tuile-icone">${icone(symbole, 21)}</span><span class="wiki-tuile-texte"><strong>${nom}</strong>${detail ? html`<small>${detail}</small>` : ''}</span>`, 'wiki-tuile'))}</div>`;
  // Cartes des missions d'un domaine : le nom de chaque sous-mission est un lien
  // (1 clic au lieu de 2). La carte n'est plus un seul <a> : un lien ne peut pas
  // en contenir d'autres.
  const cartesMissions = (cle, racines, sous) => html`<div class="wiki-tuiles">${racines.map((m) => {
    const enfants = m.origine ? [] : sous.filter((s) => s.Parent === m.id && s.id !== m.id);
    const detail = m.origine ? 'En commun avec Formation' : m.Description || '';
    return html`<div class="wiki-tuile tuile-mission">${lien(cle + '/mission/' + m.id, html`<span class="wiki-tuile-icone">${icone(m.origine ? 'lien' : 'cible', 21)}</span><span class="wiki-tuile-texte"><strong>${m.Nom}</strong>${detail ? html`<small>${detail}</small>` : ''}</span>`, 'tuile-mission-lien')}
      ${enfants.length ? html`<ul class="tuile-sous" aria-label="Sous-missions de ${m.Nom}">${enfants.map((e) => html`<li>${lien(cle + '/mission/' + e.id, e.Nom)}</li>`)}</ul>` : ''}</div>`;
  })}</div>`;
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
        ? cartesMissions(cle, racines, sous) : vide('Aucune mission reliée à ce domaine dans Grist.'))}
        <p>${lien('wiki/' + cle, 'Consulter la documentation du domaine')}</p>`;
      const m = [...racines, ...sous].find(m => m.id === Number(params[1]));
      if (params[0] !== 'mission' || !m) return html`${vide('Mission introuvable dans ce domaine.')}`;
      const briques=cle==='innovation'&&m.Code==='SM-07'&&H.technologies;
      if(briques&&params[2]==='brique')return briques.fiche(ctx,params[3]);
      const prospectionActive=cle==='innovation' && H.normaliser(m.Nom)==='prospection';
      const enfants = sous.filter(s => s.Parent === m.id);
      const ids = new Set(m.directe || m.Niveau === 2 ? [m.id] : enfants.map(s => s.id));
      const lies = table => ctx.db.lignes(table).filter(r => !r.Archive && ids.has(r.Sous_mission));
      const documents = ctx.db.lignes('documents').filter(d => !d.Archive && d.Type === 'Page wiki' && (d.Missions || []).includes(m.id));
      const parent = racines.find(r => r.id === m.Parent);
      return html`
        ${H.ui.ariane([[cle, titre], parent && [cle + '/mission/' + parent.id, parent.Nom]], m.Nom)}
        <header class="fiche-tete"><div><h2>${m.Nom}</h2>${m.Description ? html`<p>${m.Description}</p>` : ''}</div>
        </header>
        ${enfants.length ? H.dossiers.branches(ctx,cle,enfants) : ''}
        ${H.relations.estPool(m.Nom) ? H.vues.wiki.equipePool(ctx) : ''}
        ${briques?briques.liste(ctx,etat):''}
        ${prospectionActive ? prospection(ctx,m,etat) : m.directe || m.Niveau===2 ? H.dossiers.portefeuille(ctx,m,cle,etat) : ''}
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
      if(cle==='recherche' && params[0]==='mission' && !params[2]){
        const ancien=ctx.db.parId('missions',Number(params[1]));
        if(ancien?.Archive && H.normaliser(ancien.Nom)==='recherche academique') return mission(ctx,[],etat);
      }
      if (params[2] !== 'projet') return mission(ctx, params, etat);
      const {racines, sous} = missionsDomaine(ctx, cle);
      const p = ctx.db.parId('projets', Number(params[3]));
      const s = sous.find(s => s.id === p?.Sous_mission);
      const m = [...racines, ...sous].find(m => m.id === Number(params[1]));
      if (!p || p.Archive || !m || !s || (s.dispositifIndustriel&&!industrielle(ctx,p)) || (s.id !== m.id && s.Parent !== m.id)) return vide('Projet introuvable dans cette mission.');
      // Le fil de la fiche part du domaine et passe par la mission d'origine.
      const parent = racines.find(r => r.id === s.Parent);
      const etapes = [[cle, definitions[cle][0]], parent && [cle + '/mission/' + parent.id, parent.Nom], [cle + '/mission/' + s.id, s.Nom]];
      return H.vues.projets.rendre(ctx, ['projet', p.id], { depuisMission: etapes });
    };
  }
  H.domaines = { repereProjet, titreProjet, catalogueDirect, prospectsActifs, industrielle, nomIndustriel, classement, libelle, domaineImpose, domaineParNom, missionsDomaine, barrePilotage, pilotage };

  // Exploration en lecture seule. Les axes CRM restent indépendants des piliers.
  const actifs = (ctx, table) => ctx.db.lignes(table).filter(x => !x.Archive && x.Actif !== false);
  const themes = ctx => actifs(ctx, 'thematiques');
  const nom = t => t.Nom_FR || t.Nom_EN || t.Code;
  const route = t => 'sciences/' + t.id;
  const pilier = t => /^P[123]$/.test(t.Code);
  const enfants = (liste, t) => liste.filter(x => x.Parent === t.id || (!x.Parent && pilier(t) && String(x.Code).startsWith(t.Code + '.')));
  const raccourcis = items => html`<div class="ex-liens">${items.map(([url,label]) => lien(url,label))}</div>`;
  const fil = (etapes, courant) => H.ui.ariane(etapes, courant);
  const carte = (url, titre, symbole, detail, note, ton) => lien(url, html`
    <span class="ex-icone">${icone(symbole,23)}</span><span class="ex-texte"><strong>${titre}</strong>
    <span>${detail}</span>${note ? html`<small>${note}</small>` : ''}</span><b aria-hidden="true">→</b>`, 'ex-carte ' + ton);
  H.presentationCluster = presentationCluster;
  H.vues.activites = {titre:'Activités',icone:'graphe',rendre(ctx,[page]) {
    if (page === 'international') {
      const selection = table => actifs(ctx,table).filter(x=>x.International === true || x.International === 1);
      const outils = H.vues.outilsEcosysteme;
      return html`${fil([['activites','Pilotage']],'International')}<h2>International</h2>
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
    ['structures','Structures','ecosysteme/structure/',x=>x.Nom,'institution'],
    ['personnes','Personnes','ecosysteme/personne/',H.relations.nomPersonne,'personne'],
    ['interactions','Interactions','interactions/',x=>x.Objet,'bulle']
  ];
  const dessins = {
    P1:'M9 3H5v4H3v10h2v4h4m6-18h4v4h2v10h-2v4h-4M9 9h6v6H9zM12 3v6m0 6v6M3 12h6m6 0h6',
    P2:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM8 12l3 3 5-6',
    P3:'M2 14q2.5-3 5 0t5 0 5 0 5 0M2 19q2.5-3 5 0t5 0 5 0 5 0M6 9a6 6 0 0 1 12 0',
    'P1.1':'M19 4H5l8 8-8 8h14M19 4v3m0 10v3',
    'P1.2':'M3 6h4c5 0 5 12 10 12h4l-3-3m3 3-3 3M3 18h4q2 0 3-3m4-6q1-3 3-3h4l-3-3m3 3-3 3',
    'P1.3':'M8 4H4v17h16V4h-4M8 2h8v5H8zM8 13l3 3 5-6',
    'P1.4':'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
    'P1.5':'M6 14a3 3 0 1 0 0-6 3 3 0 1 0 0 6ZM1 21a5 5 0 0 1 10 0M12 3h10v10h-5l-5 4zm3 4h4',
    'P1.6':'M12 3v17m-5 1h10M4 6h16M5 6l-4 9h8zm14 0-4 9h8z',
    'P2.1':'M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM6 12h3l2-4 2 8 2-4h3',
    'P2.2':'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
    'P2.3':'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
    'P2.4':'M4 7h16v13H4zM12 3v4M2 12v4m20-4v4M8 12v1m8-1v1m-6 4h4',
    'P3.1':'M2 12h20M12 2v20M3 18C7 18 7 5 12 5s5 13 9 13',
    'P3.2':'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
    'P3.3':'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M3 12l9 5 9-5'
  };
  const pictogramme=t=>{
    const d=dessins[t.Code];
    return d ? html`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>` : icone('etincelle',18);
  };
  const ton=t=>({P1:'core',P2:'securite',P3:'ocean'})[String(t.Code).split('.')[0]]||'autre';
  const axeLien=t=>lien(route(t),html`${pictogramme(t)}<span><small>${t.Code}</small>${nom(t)}</span>`,'th-axe '+ton(t));
  function sommaire(liste,piliers) {
    const autres=liste.filter(t=>!pilier(t)&&!piliers.some(p=>enfants(liste,p).includes(t)));
    return html`<div class="th">
      <div class="th-outils"><h2>Piliers scientifiques</h2>${lien('wiki/thematiques','Feuille de route')}</div>
      <div class="th-piliers">${piliers.map(p=>html`<section class="th-col ${ton(p)}">
        ${lien(route(p),html`<i>${pictogramme(p)}</i><span><small>Pilier ${p.Code.slice(1)}</small>${nom(p)}</span>${icone('suivant',16)}`,'th-principal')}
        ${enfants(liste,p).map(axeLien)}
      </section>`)}</div>
      ${autres.length?html`<details class="th-autres"><summary>Autres thématiques · ${autres.length}</summary><div class="th-axes">${autres.map(axeLien)}</div></details>`:''}
      ${liste.length?'':vide('Aucune thématique disponible.')}
    </div>`;
  }
  function regrouper(lignes,cle,ordre=[]) {
    const m=new Map();
    for(const x of lignes){const k=cle(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x);}
    const rang=k=>ordre.includes(k)?ordre.indexOf(k):ordre.length;
    return [...m].sort(([a],[b])=>rang(a)-rang(b)||H.comparerFr(a,b));
  }
  function classementDossier(ctx,p,genre) {
    const repere=repereProjet(ctx,p,genre);
    const [domaine]=classement(ctx,p);
    const s=ctx.db.parId('missions',p.Sous_mission);
    if(s?.Niveau===1&&!industrielle(ctx,p)) return {p,genre,repere,domaine,mission:libelle(s.Nom),sous:''};
    const m=ctx.db.parId('missions',s?.Parent||p.Mission);
    return {p,genre,repere,domaine,mission:libelle(m?.Nom)||'Mission à préciser',
      sous:industrielle(ctx,p)?'Chaires industrielles':libelle(s?.Nom)||'Sous-mission à préciser'};
  }
  function dossiersTheme(lignes) {
    const ordre=['Recherche','Innovation','Formation','Événementiel','Opérations'];
    const symboles=['etincelle','lien','livre','bulle','graphe'];
    const domaines=regrouper(lignes,x=>x.domaine,ordre);
    return domaines.map(([d,projets])=>html`<details open class="th-domaine">
      <summary>${icone(symboles[ordre.indexOf(d)]||'cible',18)}${d}<small>${projets.length}</small></summary>
      ${regrouper(projets,x=>x.mission).map(([m,ms])=>regrouper(ms,x=>x.sous).map(([s,ss])=>html`
        <div class="th-mission">${s?html`<span>${m}</span>${icone('suivant',14)}<strong>${s}</strong>`:html`<strong>${m}</strong>`}<small>${ss.length}</small></div>
        <div class="th-projets">${ss.map(({p,genre,repere})=>lien('projets/'+genre+'/'+p.id,html`
          <span>${H.ui.badge(genre==='projet'?'Projet':'Opportunité','th-type-'+genre)}${titreProjet(p,repere)}</span>
          ${p.Statut?H.ui.badgeStatut(p.Statut):''}${icone('suivant',14)}`,'th-projet'))}</div>`))}
    </details>`);
  }
  function structuresTheme(lignes,famille,q) {
    const familles=regrouper(lignes,s=>H.organigramme.profil(s).famille,
      ['Recherche','Entreprises','Établissements de formation','Acteurs de l’innovation','Institutions']);
    const choix=familles.some(([k])=>k===famille)?famille:'';
    const boutons=[['',lignes],...familles];
    const sections=familles.filter(([k])=>!choix||choix===k).map(([k,rows])=>{
      const visibles=rows.filter(s=>H.contient([s.Nom,s.Sigle,s.Nature,...(s.Categories||[]),...(s.Alias||[])].join(' '),q));
      if(!visibles.length)return null;
      return html`<section class="th-famille"><h3>${k} <small>${visibles.length}</small></h3>
        <div class="th-structures">${visibles.map(s=>lien('ecosysteme/structure/'+s.id,html`
          ${H.ui.logoStructure(s)}<span><strong>${s.Sigle||s.Nom||'Sans nom'}</strong>
          <small>${s.Sigle&&s.Nom!==s.Sigle?s.Nom:s.Nature}</small></span>`,'th-structure'))}</div></section>`;
    }).filter(Boolean);
    return html`<div class="th-filtres">${boutons.map(([k,g])=>html`<button type="button" aria-pressed="${String(choix===k)}" data-etat-periode="${k}">${k||'Toutes'} · ${g.length}</button>`)}</div>
      ${sections.length?sections:vide('Aucune structure pour ce filtre.')}`;
  }
  H.vues.sciences={titre:'Thématiques',icone:'etincelle',rendre(ctx,[id]=[],etat={}){
    const liste=themes(ctx),piliers=liste.filter(pilier);
    if(!id)return sommaire(liste,piliers);
    const t=liste.find(x=>x.id===Number(id));
    if(!t)return html`${lien('sciences','Thématiques')}${vide('Thématique indisponible.')}`;
    const parent=piliers.find(p=>enfants(liste,p).includes(t));
    const sous=enfants(liste,t);
    const ids=new Set([t.id,...sous.map(x=>x.id)]);
    const {visible}=H.perimetre(ctx);
    const rattaches=table=>actifs(ctx,table).filter(x=>visible(table,x.id)&&Array.isArray(x.Thematiques)&&x.Thematiques.some(k=>ids.has(k)));
    const projetsDuTheme=rattaches('projets');
    const idsProjets=new Set(projetsDuTheme.map(p=>p.id));
    const opportunites=rattaches('opportunites').filter(o=>!(o.Projets||[]).some(id=>idsProjets.has(id)));
    const dossiers=[
      ...projetsDuTheme.map(p=>classementDossier(ctx,p,'projet')),
      ...opportunites.map(o=>classementDossier(ctx,o,'opportunite'))
    ].sort((a,b)=>H.comparerFr(a.p.Titre||'',b.p.Titre||''));
    const resultats=[{table:'dossiers',label:'Projets et opportunités',symbole:'cible',lignes:dossiers},
      ...groupes.map(([table,label,url,titre,symbole])=>({
        table,label,url,titre,symbole,lignes:rattaches(table).sort((a,b)=>H.comparerFr(titre(a)||'',titre(b)||''))
      })).filter(g=>g.table==='structures'||g.lignes.length)];
    if(H.technologies){
      const lignes=H.technologies.catalogue(ctx).filter(x=>Array.isArray(x.Thematiques)&&x.Thematiques.some(id=>ids.has(id)));
      if(lignes.length)resultats.push({table:'technologies',label:'Briques technologiques',url:H.technologies.chemin(ctx),titre:x=>x.Nom,symbole:'etincelle',lignes});
    }
    const g=resultats.find(g=>g.table===etat.filtre)||resultats[0];
    const q=etat.q||'';
    const vueDossiers=g.table==='dossiers',structures=g.table==='structures';
    const lignes=vueDossiers?g.lignes.filter(x=>H.contient([x.genre==='projet'?'Projet':'Opportunité',x.p.Statut,x.p.Titre,x.p.Acronyme,x.domaine,x.mission,x.sous,x.p.Type_chaire,x.repere?.texte].join(' '),q)):
      g.lignes.filter(x=>H.contient(g.titre(x)||'',q));
    const axes=parent?enfants(liste,parent):sous;
    return html`<div class="th ${ton(parent||t)}">
      <div class="th-outils th-chemin"><div>${lien('sciences','Thématiques')}${parent?html` › ${lien(route(parent),nom(parent))}`:''} › ${t.Code}</div>
      ${lien('cluster/thematiques/'+t.id,html`${icone('reseau',15)} Relations`,'btn')}</div>
      <header class="th-titre"><i>${pictogramme(t)}</i><h2>${nom(t)}</h2>
      ${axes.length?html`<details class="th-choix"><summary>${parent?'Changer d’axe':'Axes du pilier · '+axes.length}</summary><div class="th-axes">${axes.map(axeLien)}</div></details>`:''}</header>
      ${t.Description?html`<details class="th-description"><summary>Présentation</summary><p>${t.Description}</p></details>`:''}
      <div class="th-onglets">${resultats.map(x=>html`<button type="button" aria-pressed="${String(x===g)}" data-etat-filtre="${x.table}">${icone(x.symbole,16)}${x.label}<small>${x.lignes.length}</small></button>`)}</div>
      <div class="th-outils"><input class="recherche-locale" type="search" data-etat-q value="${q}" aria-label="Filtrer les fiches" placeholder="${vueDossiers?'Titre, porteur, partenaire, mission…':structures?'Nom, sigle, catégorie…':'Filtrer par nom ou titre…'}">
        ${H.filtreProspects(ctx)}</div>
      ${sous.length?html`<p class="th-note">Axes du pilier inclus · chaque fiche est comptée une seule fois.</p>`:''}
      ${structures?structuresTheme(g.lignes,etat.periode,q):!lignes.length?vide(q?'Aucun résultat pour ce filtre.':'Aucun dossier lié à cette thématique.') :
        vueDossiers?dossiersTheme(lignes):html`<ul class="ex-resultats">${lignes.map(x=>html`<li>${lien(g.url+x.id,g.titre(x)||'Sans titre')}</li>`)}</ul>`}
      ${pilier(t)?html`<p>${lien('wiki/thematiques/'+t.Code,'Lire la présentation du pilier')}</p>`:''}
    </div>`;
  }};
  H.exploration = {themes, nom, route, pilier, enfants};
})(typeof window !== 'undefined' ? window : globalThis);
