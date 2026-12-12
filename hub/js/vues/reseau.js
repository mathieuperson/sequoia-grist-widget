// Un voisinage à la fois. Les relations viennent des index du Hub, sans
// rapprochement automatique entre les axes CRM et la feuille de route.
(function (H) {
  const {html, lien, icone, vide} = H.ui;
  const {themes, nom, enfants, pilier} = H.exploration;
  const types = {
    domaines: ['Domaines','institution','Le Cluster'],
    thematiques: ['Thématiques','etincelle','Thématique',nom,'sciences/'],
    structures: ['Structures','institution','Structure',H.relations.nomStructure,'ecosysteme/structure/'],
    personnes: ['Personnes','reseau','Personne',H.relations.nomPersonne,'ecosysteme/personne/'],
    opportunites: ['Opportunités','cible','Opportunité',x=>x.Titre,'projets/opportunite/'],
    projets: ['Projets','graphe','Projet',x=>x.Titre,'projets/projet/'],
    interactions: ['Interactions','bulle','Interaction',x=>x.Objet,'interactions/'],
    taches: ['Tâches','coche','Tâche',x=>x.Titre],
  };
  const champs = {structures:'structure',personnes:'personne',opportunites:'opportunite',projets:'projet',interactions:'interaction',thematiques:'thematique'};
  const ref = (k,id) => 'cluster/'+k+'/'+id;
  const titre = (k,x) => types[k][3](x) || 'Sans titre';
  const visible = x => x && !x.Archive && x.Actif !== false;
  function voisinage(ctx,k,x) {
    const {db,rel} = ctx;
    const parIds = (table,ids) => (ids||[]).map(id=>db.parId(table,id));
    if (!k) return {
      domaines: ['formation','recherche','innovation','evenementiel','operations'].map(id=>({id})),
      thematiques: themes(ctx), structures:db.lignes('structures'), personnes:db.lignes('personnes'),
      interactions:db.lignes('interactions'), opportunites:db.lignes('opportunites'), projets:db.lignes('projets'),
    };
    if (k==='thematiques') {
      const liste = themes(ctx);
      const sous = enfants(liste,x);
      const ids = new Set([x.id,...sous.map(s=>s.id)]);
      const lies = table=>db.lignes(table).filter(v=>Array.isArray(v.Thematiques) && v.Thematiques.some(id=>ids.has(id)));
      const proches = liste.filter(t=>sous.includes(t) || t.id===x.Parent || (pilier(t) && enfants(liste,t).includes(x)));
      return {thematiques:proches,structures:lies('structures'),personnes:lies('personnes'),projets:lies('projets'),
        opportunites:lies('opportunites'),interactions:lies('interactions')};
    }
    const f = rel[({structures:'ficheStructure',personnes:'fichePersonne',opportunites:'ficheOpportunite',
      projets:'ficheProjet',interactions:'ficheInteraction'})[k]](x.id);
    const acteurs = f.participants || f.acteurs || f.parties || [];
    const structures = [...(f.parents||[]), ...(f.enfants||[]), ...(f.relations||[]).map(r=>r.autre),
      ...(f.rattachements||[]).map(r=>r.structure), ...parIds('structures',acteurs.flatMap(a=>[a.Structure,a.Structure_representee]).filter(Boolean))];
    const personnes = [...(f.personnes||[]).map(r=>r.personne),...parIds('personnes',acteurs.map(a=>a.Personne).filter(Boolean))];
    return {personnes,structures,thematiques:parIds('thematiques',x.Thematiques),interactions:f.interactions,
      opportunites:f.opportunites?.map(o=>o.opportunite||o), projets:f.projets||parIds('projets',x.Projets),taches:f.taches};
  }
  function groupes(ctx,k,x) {
    const perimetre=H.perimetre(ctx);
    return Object.entries(voisinage(ctx,k,x)).filter(([,rows])=>rows).map(([key,rows])=>{
      const uniques = new Map(rows.filter(r=>visible(r) && perimetre.visible(key,r.id) && !(k===key && r.id===x.id)).map(r=>[r.id,r]));
      const liste = [...uniques.values()];
      if (key==='interactions') liste.sort((a,b)=>(b.Date||0)-(a.Date||0));
      else if (!['domaines','thematiques'].includes(key)) liste.sort((a,b)=>H.comparerFr(titre(key,a),titre(key,b)));
      return {key,liste};
    }).filter(g=>!k || g.liste.length);
  }
  function actions(k,x) {
    const attr = !k ? '' : html`data-${champs[k]}="${x.id}"`;
    return html`<div class="rx-actions">
      ${['projets','opportunites'].includes(k) ? html`<button class="btn" data-action="${k==='projets'?'statut-projet':'statut-opportunite'}" data-id="${x.id}">${x.Statut||'Statut'} ▾</button>` : ''}
      ${k==='interactions' ? '' : html`<button class="btn primaire" data-action="interaction" data-reseau="oui" ${attr}>+ Interaction</button>`}
      ${k==='thematiques' ? '' : html`<button class="btn" data-action="tache" ${attr}>+ Tâche</button>`}
    </div>`;
  }
  function ligne(key,r) {
    if (key==='domaines') return lien(r.id,html`${icone(H.vues[r.id].icone,18)} ${H.vues[r.id].titre}<b>→</b>`,'rx-ligne');
    const info = key==='thematiques' ? r.Code : key==='interactions' ? H.formatDate(r.Date,{utc:false}) : r.Nature || r.Statut || r.Sigle;
    const label = html`<span>${titre(key,r)}${info ? html`<small>${info}</small>` : ''}</span>`;
    return key==='taches' ? html`<button class="rx-ligne" data-action="tache" data-id="${r.id}">${label}<b>Modifier</b></button>` :
      lien(ref(key,r.id),html`${label}<b aria-hidden="true">→</b>`,'rx-ligne');
  }
  function carte(ctx,[k,id],etat) {
    const x = k && Object.hasOwn(champs,k) && ctx.db.parId(k,Number(id));
    if (k && !visible(x)) return html`${lien('cluster','Retour au Cluster')}${vide('Fiche indisponible.')}`;
    const liste = groupes(ctx,k,x);
    const chemin = ctx.cheminReseau || (ctx.cheminReseau = []);
    if (!k) chemin.length = 0;
    else {
      const index = chemin.findIndex(r=>r.k===k && r.id===x.id);
      if (index!==-1) chemin.splice(index);
      chemin.push({k,id:x.id});
      if (chemin.length>6) chemin.shift();
    }
    const precedents = chemin.slice(-3,-1).map(r=>{
      const objet = ctx.db.parId(r.k,r.id);
      return visible(objet) ? html` / ${lien(ref(r.k,r.id),titre(r.k,objet))}` : '';
    });
    const selection = liste.find(g=>g.key===etat.filtre) || liste[0];
    const label = k ? titre(k,x) : 'SequoIA';
    const cat = k ? types[k][2] : 'Cluster';
    const points = liste.map((g,i)=>{
      const angle = -Math.PI/2 + i*2*Math.PI/liste.length;
      return {...g,left:50+35*Math.cos(angle),top:50+37*Math.sin(angle)};
    });
    const cle = selection?.key;
    const lignes = selection?.liste.filter(r=>H.contient(cle==='domaines' ? H.vues[r.id].titre :
      [titre(cle,r),r.Code,r.Sigle,r.Nom_EN,r.Synonymes].join(' '),etat.q||''));
    return html`<div class="rx">
      <header class="rx-top"><div><div class="rx-chemin">${k ? html`${lien('cluster','SequoIA')}${precedents} / ${cat}` : 'VUE D’ENSEMBLE'}</div>
        <h2>${k ? label : 'Explorer le Cluster'}</h2></div>${H.filtreProspects(ctx)}${actions(k,x)}</header>
      <div class="rx-corps">
        <section class="rx-plan" aria-label="Relations de ${label}">
          <div class="rx-toile">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              ${points.map(p=>html`<line x1="50" y1="50" x2="${p.left}" y2="${p.top}" class="${p.key===cle?'choisi':''}"/>`)}
            </svg>
            <div class="rx-centre"><small>${cat}</small><strong>${label}</strong>
              ${k ? lien(types[k][4]+x.id,'Fiche complète ↗') : lien('cluster/missions','Organisation ↗')}</div>
            ${points.map(p=>html`<button class="rx-noeud" style="left:${p.left}%;top:${p.top}%" data-etat-filtre="${p.key}"
              aria-pressed="${String(p.key===cle)}" aria-controls="rx-detail">${icone(types[p.key][1],17)}<strong>${p.liste.length}</strong><span>${types[p.key][0]}</span></button>`)}
          </div>
          <div class="rx-legende">${k==='thematiques' && enfants(themes(ctx),x).length ? 'Les résultats incluent les sous-thématiques.' : 'Sélectionnez une catégorie, puis une fiche pour recentrer la carte.'}</div>
        </section>
        <aside class="rx-detail" id="rx-detail" aria-label="Fiches associées">
          ${selection ? html`<h3>${types[cle][0]} <small>${selection.liste.length}</small></h3>
            ${selection.liste.length>6 || etat.q ? html`<input type="search" data-etat-q aria-label="Filtrer les fiches" placeholder="Filtrer…" value="${etat.q||''}">` : ''}
            <div class="rx-liste">${lignes.length ? lignes.map(r=>ligne(cle,r)) : vide(etat.q ? 'Aucun résultat pour ce filtre.' : 'Aucune fiche reliée dans Grist.')}</div>`
            : vide('Aucun lien renseigné dans Grist.')}
        </aside>
      </div>
      <nav class="rx-pied" aria-label="Vues complémentaires">${lien('sciences','Feuille de route')}${lien('ecosysteme/carte','Carte géographique')}${lien('activites/international','International')}${lien('taches','Tâches')}${lien('pilotage','Indicateurs')}</nav>
    </div>`;
  }
  H.reseau = {groupes,ref};
  H.vues.cluster = {titre:'Carte des relations',icone:'reseau',rendre(ctx,params=[],etat={}) {
    return params[0]==='missions' ? html`<p class="ariane">${lien('cluster','Carte des relations')} › Le Cluster</p>${H.presentationCluster()}` : carte(ctx,params,etat);
  }};
})(typeof window !== 'undefined' ? window.Hub : globalThis.Hub);
