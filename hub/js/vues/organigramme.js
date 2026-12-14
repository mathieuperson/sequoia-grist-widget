(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, lien, vide, logoStructure } = Hub.ui;

  // Familles de navigation, indépendantes des liens institutionnels entre fiches.
  const familles = [
    ['Établissements de formation', ['academique', 'formation', 'enseignement superieur', 'etablissement de formation', 'universite', 'ecole']],
    ['Recherche', ['recherche', 'laboratoire', 'equipe de recherche', 'organisme de recherche']],
    ['Acteurs de l’innovation', ['innovation', 'acteur de l’innovation', 'incubateur', 'pole de competitivite']],
    ['Entreprises', ['economique', 'entreprise', 'entreprises', 'societe']],
    ['Institutions', ['institution','institutions']],
  ];
  const piliers = { P1: 'IA fondamentale', P2: 'IA, cybersécurité et défense', P3: 'IA, environnement et océan' };

  function codePilier(t, index) {
    const vus = new Set();
    while (t && !vus.has(t.id)) {
      vus.add(t.id);
      const code = String(t.Code || '').split('.')[0];
      if (Object.hasOwn(piliers, code)) return code;
      t = index.get(t.Parent);
    }
    return '';
  }

  function profil(s) {
    const types = [s.Nature, ...(s.Categories || [])].map(Hub.normaliser);
    const labo = types.some((type) => ['laboratoire', 'umr', 'unite de recherche'].includes(type));
    const equipe = types.some((type) => ['equipe', 'equipe de recherche', 'equipe scientifique'].includes(type));
    const famille = labo || equipe ? 'Recherche' : familles.find(([, noms]) => noms.includes(types[0]))?.[0] || 'Autres structures';
    return { labo, equipe, famille };
  }

  // Plan de lecture inspiré du support A2 : une ligne par nature.
  // Les secteurs et les rattachements restent ceux enregistrés dans Grist.
  const lignes = [
    ['entreprises','Entreprises','#45A332',130],
    ['formation','Enseignement supérieur et formation','#1F5BC6',263],
    ['innovation','Innovation et valorisation','#009C98',396],
    ['recherche','Recherche','#7B2D9E',529],
    ['institutions','Institutions','#D7261E',662],
    ['autres','Autres acteurs','#66738B',795],
  ];
  function ligneDe(s) {
    const famille=profil(s).famille;
    if(famille===familles[0][0]) return 'formation';
    if(famille==='Recherche') return 'recherche';
    if(famille===familles[2][0]) return 'innovation';
    if(famille===familles[3][0]) return 'entreprises';
    return ['institution','institutions'].includes(Hub.normaliser(s.Nature))?'institutions':'autres';
  }
  const groupePar = (liste,cles) => {
    const groupes=new Map();
    for(const s of liste) for(const cle of new Set(cles(s))) {
      if(!groupes.has(cle)) groupes.set(cle,[]);
      groupes.get(cle).push(s);
    }
    return [...groupes].sort(([a],[b])=>Hub.comparerFr(a,b));
  };
  function stations(cle,acteurs,secteurs) {
    if(cle==='entreprises') return groupePar(acteurs,s=>{
      const noms=(s.Secteurs||[]).map(id=>secteurs.get(id)).filter(Boolean);
      return noms.length?noms:['Non classé'];
    });
    if(cle==='recherche') return groupePar(acteurs,s=>{
      const p=profil(s);
      return [p.equipe?'Équipes':p.labo?'Laboratoires':s.Categories?.[0]||'Organismes'];
    });
    return acteurs.map(s=>[s.Sigle||s.Nom||'Sans nom',[s]]);
  }
  function plan(ctx,etat,structures,secteurs) {
    const {membres,prospects}=Hub.perimetre(ctx);
    const centre=structures.find(s=>Hub.normaliser(s.Nom)==='cluster sequoia');
    const acteurs=structures.filter(s=>s!==centre);
    if(etat.periode!=='lignes') return carte(ctx,etat,acteurs,secteurs);
    const famillesPlan=lignes.map(([cle,label,couleur,y])=>{
      const liste=acteurs.filter(s=>ligneDe(s)===cle);
      return {cle,label,couleur,y,liste,arrets:stations(cle,liste,secteurs)};
    }).filter(l=>l.liste.length);
    const consortium=acteurs.filter(s=>membres.has(s.id));
    const hauteur=famillesPlan.some(l=>l.cle==='autres')?840:710;
    const choix=new Map([['consortium',['Consortium',consortium]]]);
    const bouton=(id,label,liste,classe,style,contenu)=>{
      choix.set(id,[label,liste]);
      return html`<button type="button" class="${classe}" style="${style}" data-etat-filtre="${etat.filtre===id?'':id}"
        aria-pressed="${String(etat.filtre===id)}" title="${label} · ${liste.length}">${contenu}</button>`;
    };
    function dessiner({cle,label,couleur,y,liste,arrets}) {
      const centreLigne=cle==='innovation';
      const style='--rail:'+couleur+';top:'+100*y/hauteur+'%';
      const milieu=Math.ceil(arrets.length/2);
      const position=i=>!centreLigne ? 266+715*(i+.5)/arrets.length :
        i<milieu ? 238+224*(i+.5)/milieu : 692+297*(i-milieu+.5)/(arrets.length-milieu);
      return html`<div class="mt-ligne" style="${style}">
        ${bouton(cle,label,liste,'mt-titre','',html`<span>${label}</span><b>${liste.length}</b>`)}
        <div class="mt-rail"></div>
        ${arrets.map(([nom,items],i)=>{
          const s=items[0], collectif=['entreprises','recherche'].includes(cle);
          const classe='mt-station'+(!collectif && membres.has(s.id)?' mt-membre':'');
          const contenu=html`<i></i><span>${nom}${collectif ? html` <b>${items.length}</b>` : ''}</span>`;
          const pos='left:'+position(i)/11.2+'%';
          return collectif ? bouton(cle+'/'+nom,nom,items,classe,pos,contenu) :
            html`<a href="#/ecosysteme/structure/${s.id}" class="${classe}" style="${pos}" title="${s.Nom}" aria-label="${s.Nom}">${contenu}</a>`;
        })}
      </div>`;
    }
    const rails=famillesPlan.map(dessiner);
    const courant=choix.get(etat.filtre);
    const selection=courant || (etat.q ? ['Résultats',acteurs] : null);
    const logo=html`<img src="./assets/cluster-sequoia.png" alt="Cluster SequoIA">`;
    return html`<div class="mt">
      <div class="mt-entete"><strong>${acteurs.length} acteurs</strong>
        ${bouton('consortium','Consortium',consortium,'mt-or','',html`Consortium · ${consortium.length}`)}
        <small>Une ligne par famille · Cliquez sur un acteur ou un groupe</small>
      </div>
      ${selection ? html`<section class="mt-selection"><header><strong>${selection[0]} · ${selection[1].length}</strong>
        ${courant?html`<button type="button" class="btn" data-etat-filtre="">Retour au plan</button>`:''}</header>
        <div>${selection[1].map(s=>lien('ecosysteme/structure/'+s.id,html`
          ${logoStructure(s,'petit')}<span>${s.Nom}<small>${s.Nature}${membres.has(s.id)?' · Consortium':''}${prospects.has(s.id)?' · Prospect':''}</small></span>`,'atlas-site'))}</div></section>` : ''}
      <div class="mt-scroll" tabindex="0" aria-label="Plan interactif des acteurs">
        <div class="mt-plan" style="aspect-ratio:1120/${hauteur};--milieu:${39600/hauteur}%">
          <svg viewBox="0 0 1120 ${hauteur}" aria-hidden="true">
            ${famillesPlan.map(l=>html`<path fill="none" stroke="${l.couleur}" stroke-width="6" stroke-linecap="round"
              d="${l.cle==='entreprises'?'M1010 130 H1040 Q1070 130 1070 160 V320 Q1070 349 1040 349 H700 Q679 349 668 368 L650 396':
              l.cle==='innovation'?'M440 396 H690':'M'+({formation:545,recherche:575,institutions:605,autres:630}[l.cle])+' '+l.y+' V396'}"/>`)}
            ${consortium.length?html`<rect x="375" y="270" width="430" height="252" rx="33" fill="none" stroke="#D6A400" stroke-width="5"/>`:''}
          </svg>
          ${rails}
          ${centre ? lien('ecosysteme/structure/'+centre.id,logo,'mt-centre') : html`<div class="mt-centre">${logo}</div>`}
          ${consortium.length?bouton('consortium','Consortium',consortium,'mt-boucle','top:'+100*522/hauteur+'%','Consortium'):''}
        </div>
      </div>
      <p class="meta">Les stations dorées signalent les membres du consortium. Une entreprise peut figurer dans plusieurs secteurs. Le total compte chaque acteur une seule fois.</p>
    </div>`;
  }

  // Chaque niveau est reconstruit à partir du périmètre Grist déjà filtré.
  function carte(ctx,etat,acteurs,secteurs) {
    const {membres,prospects}=Hub.perimetre(ctx);
    const {icone}=Hub.ui;
    const symboles=['institution','livre','etincelle','recherche','maison','reseau'];
    const groupes=lignes.map(([id,nom,c],i)=>({id,nom,c,icone:symboles[i],
      items:acteurs.filter(s=>ligneDe(s)===id)})).filter(g=>g.items.length);
    const consortium=acteurs.filter(s=>membres.has(s.id));
    const or={id:'consortium',nom:'Consortium',c:'#ac7900',items:consortium};
    const cle=etat.filtre||'';
    const famille=[...groupes,or].find(g=>g.items.length && (cle===g.id||cle.startsWith(g.id+'/')));
    const branches=famille && ['entreprises','recherche'].includes(famille.id)
      ? stations(famille.id,famille.items,secteurs).map(([nom,items])=>({...famille,id:famille.id+'/'+nom,nom,items})) : [];
    const groupe=branches.find(g=>g.id===cle);
    const actif=groupe||famille;
    const racine=!actif&&!etat.q;
    const noeuds=racine?groupes:!groupe&&branches.length?branches:
      (actif?.items||acteurs).map(s=>({s,nom:s.Sigle||s.Nom||'Sans nom',c:actif?.c||groupes.find(g=>g.id===ligneDe(s)).c}));
    const pages=Math.ceil(noeuds.length/10);
    const page=Math.min(pages-1,etat.pageCarte||0);
    const visibles=noeuds.slice(page*10,page*10+10);
    const chemins=[],cartes=[];
    const retour=groupe?famille.id:'';
    visibles.forEach(({id,nom,c,items,s,icone:symbole},i)=>{
      const droite=i%2===1, rang=Math.floor(i/2), n=Math.ceil((visibles.length-i%2)/2);
      const y=250+(rang-(n-1)/2)*Math.min(140,400/Math.max(1,n-1));
      const x=droite?825:175, bord=droite?680:320;
      chemins.push(html`<path d="M500 250 C${droite?670:330} 250 ${droite?580:420} ${y} ${bord} ${y}" stroke="${c}"/>
        <circle cx="${bord}" cy="${y}" r="6" fill="${c}"/>`);
      const style='left:'+x/10+'%;top:'+y/5+'%;--teinte:'+c;
      cartes.push(s?html`<a class="ca-point" style="${style}" href="#/ecosysteme/structure/${s.id}" title="${s.Nom}">
        ${logoStructure(s,'petit')}<span>${nom}<small>${membres.has(s.id)?'Consortium · ':prospects.has(s.id)?'Prospect · ':''}${s.Nature}</small></span></a>`:
        html`<button class="ca-point" style="${style}" data-etat-filtre="${id}">
          <i>${icone(symbole,21)}</i><span>${nom}</span><b>${items.length}</b>${icone('suivant',15)}</button>`);
    });
    return html`<div class="ca">
      <div class="ca-outils">
        <button data-etat-filtre="">SequoIA</button>
        ${groupe?html`› <button data-etat-filtre="${famille.id}">${famille.nom}</button>`:''}
        ${!racine?html`› <strong>${actif?.nom||'Résultats'}</strong>`:''}
        ${consortium.length?html`<button class="mt-or" data-etat-filtre="consortium">Consortium · ${consortium.length}</button>`:''}
        <div><button data-zoom="-" aria-label="Dézoomer">−</button>
          <button data-zoom="0" title="Recentrer la carte">Recentrer</button>
          <button data-zoom="+" aria-label="Zoomer">+</button></div>
      </div>
      <div class="ca-fenetre" tabindex="0" aria-label="Carte des acteurs, déplaçable par glissement">
        <div class="ca-plan">
          <svg viewBox="0 0 1000 500" aria-hidden="true" fill="none" stroke-width="4">${chemins}</svg>
          <div class="ca-coeur" style="--teinte:${actif?.c||'#243564'}">
            ${racine?html`<img src="./assets/cluster-sequoia.png" alt="Cluster SequoIA">`:html`<b>${actif?.nom||'Résultats'}</b>`}
            <strong>${actif?.items.length??acteurs.length} acteurs</strong>
            ${actif?html`<button data-etat-filtre="${retour}">← Retour</button>`:''}
          </div>${cartes}
        </div>
      </div>
      <div class="ca-outils"><small>Glisser pour déplacer · Double-clic pour zoomer · ${racine||(!groupe&&branches.length)?'Choisir une branche':'Sélectionner un acteur pour ouvrir sa fiche'}</small>
        ${pages>1?html`<div><button data-page-ca="-1" data-page="${page}" ${page===0?'disabled':''}>Précédent</button>
          ${page+1} / ${pages}<button data-page-ca="1" data-page="${page}" ${page===pages-1?'disabled':''}>Suivant</button></div>`:''}
      </div></div>`;
  }

  function monter(contenu,ctx,etat) {
    const root=contenu.querySelector('.ca');
    if(!root) return;
    const cadre=root.querySelector('.ca-fenetre'), surface=root.querySelector('.ca-plan');
    const selection = JSON.stringify([etat.filtre,etat.q,etat.pilier,etat.pageCarte]);
    const cadrage = etat.cadrage?.selection === selection ? etat.cadrage : {};
    let {zoom=1,x=0,y=0}=cadrage;
    let depart,glisse=false;
    function afficher() {
      const limite=(v,taille)=>Math.max(-taille,Math.min(taille,v));
      const w=surface.offsetWidth*zoom,h=surface.offsetHeight*zoom;
      x=limite(x,Math.max(0,(w-cadre.clientWidth)/2)+w*.12);
      y=limite(y,Math.max(0,(h-cadre.clientHeight)/2)+h*.12);
      etat.cadrage={selection,zoom,x,y};
      surface.style.transform='translate(-50%,-50%) translate('+x+'px,'+y+'px) scale('+zoom+')';
    }
    function agrandir(facteur,e) {
      const r=cadre.getBoundingClientRect();
      const suivant=Math.max(.65,Math.min(4,zoom*facteur));
      const px=e?e.clientX-r.left-r.width/2:0,py=e?e.clientY-r.top-r.height/2:0;
      x=px+(x-px)*suivant/zoom;
      y=py+(y-py)*suivant/zoom;
      zoom=suivant;
      afficher();
    }
    cadre.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0) return;
      glisse=false;
      depart={id:e.pointerId,x:e.clientX,y:e.clientY,a:x,b:y};
    });
    cadre.addEventListener('dragstart',e=>e.preventDefault());
    cadre.addEventListener('pointermove',e=>{
      if(!depart||depart.id!==e.pointerId||!e.buttons) return;
      const dx=e.clientX-depart.x,dy=e.clientY-depart.y;
      if(!glisse&&Math.hypot(dx,dy)<5) return;
      glisse=true;
      cadre.setPointerCapture(e.pointerId);
      x=depart.a+dx;y=depart.b+dy;afficher();
    });
    for(const ev of ['pointerup','pointercancel','lostpointercapture']) cadre.addEventListener(ev,()=>{depart=null;});
    cadre.addEventListener('click',e=>{
      if(glisse&&e.detail){e.preventDefault();e.stopPropagation();glisse=false;}
    },true);
    cadre.addEventListener('dblclick',e=>{if(!e.target.closest('button,a')) agrandir(1.4,e);});
    cadre.addEventListener('wheel',e=>{
      if(!e.ctrlKey&&!e.metaKey) return;
      e.preventDefault();agrandir(Math.exp(-e.deltaY*.004),e);
    },{passive:false});
    cadre.addEventListener('keydown',e=>{
      const delta={ArrowLeft:[40,0],ArrowRight:[-40,0],ArrowUp:[0,40],ArrowDown:[0,-40]}[e.key];
      if(delta){e.preventDefault();x+=delta[0];y+=delta[1];afficher();}
    });
    root.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b) return;
      if(b.hasAttribute('data-etat-filtre')) etat.pageCarte=0;
      if(b.dataset.pageCa){etat.pageCarte=Number(b.dataset.page)+Number(b.dataset.pageCa);ctx.rafraichir();}
      if(b.dataset.zoom==='0'){x=y=0;zoom=1;afficher();}
      else if(b.dataset.zoom) agrandir(b.dataset.zoom==='+'?1.25:.8);
    });
    const resize=new ResizeObserver(afficher);
    resize.observe(cadre);
    return ()=>resize.disconnect();
  }

  function rendre(ctx, etat) {
    const q = etat.q || '';
    const pilier = etat.pilier || '';
    const themes = new Map(ctx.db.lignes('thematiques').map((t) => [t.id, t]));
    const secteurs = new Map(ctx.db.lignes('secteurs').map((s) => [s.id, s.Nom || s.Code]));
    const branches = new Map();
    const entreprises = familles[3][0];
    const {visible}=Hub.perimetre(ctx);
    const structures = ctx.db.lignes('structures').filter((s) => !s.Archive && visible('structures',s.id))
      .sort((a, b) => Hub.comparerFr(a.Nom, b.Nom));
    const parId = new Map(structures.map((s) => [s.id, s]));
    const profils = new Map(structures.map((s) => [s.id, profil(s)]));
    const rattachements = new Map();
    const parents = new Map();
    const enfants = new Map();
    const jour = Hub.aujourdhuiDate();
    for (const r of ctx.db.lignes('relationsStructures')) {
      if (r.Archive || (r.Date_debut && r.Date_debut > jour) || (r.Date_fin && r.Date_fin < jour)) continue;
      let enfant = r.Structure_source, parent = r.Structure_cible;
      const type = Hub.normaliser(r.Type_relation);
      if (type === 'tutelle de') [enfant, parent] = [parent, enfant];
      else if (!['composante de', 'sous tutelle de'].includes(type)) continue;
      if (enfant === parent || !parId.has(enfant) || !parId.has(parent)) continue;
      const source = profils.get(enfant), cible = profils.get(parent);
      if (type !== 'composante de' || source.famille !== cible.famille || (source.labo && !cible.labo)) {
        if (!rattachements.has(enfant)) rattachements.set(enfant, new Map());
        const libelle = type === 'composante de' ? 'Composante de' : 'Sous tutelle de';
        rattachements.get(enfant).set(parent + ':' + libelle, { parent, libelle });
        continue;
      }
      if (!parents.has(enfant)) parents.set(enfant, new Set());
      if (!enfants.has(parent)) enfants.set(parent, new Map());
      parents.get(enfant).add(parent);
      enfants.get(parent).set(enfant, type === 'composante de' ? 'Composante' : 'Sous tutelle');
    }

    const resultats = new Set();
    const classement = new Map();
    for (const s of structures) {
      const { famille, labo, equipe } = profils.get(s.id);
      let groupes = famille === entreprises ? (s.Secteurs || []).map((id) => secteurs.get(id)).filter(Boolean)
        : (s.Categories || []).filter(Boolean);
      if (labo) groupes = ['Laboratoires'];
      else if (equipe) groupes = ['Équipes'];
      if (!groupes.length) groupes = [famille === entreprises ? 'Secteur à préciser' : s.Nature || 'Nature à préciser'];
      const identite = [s.Nom, s.Sigle, ...(s.Alias || []), famille, s.Nature].join(' ');
      const groupesTrouves = q && !Hub.contient(identite, q) ? groupes.filter((g) => Hub.contient(g, q)) : groupes;
      classement.set(s.id, { famille, groupes, groupesTrouves });
      if (groupesTrouves.length && (!pilier || (s.Thematiques || []).some((id) => codePilier(themes.get(id), themes) === pilier))) resultats.add(s.id);
    }
    const nombre = resultats.size;
    const visibles = new Set(resultats);
    visibles.forEach((id) => parents.get(id)?.forEach((parent) => visibles.add(parent)));
    const visites = new Set();
    function noeud(s, chemin, relation) {
      visites.add(s.id);
      const suite = new Set(chemin).add(s.id);
      const descendants = [...(enfants.get(s.id) || [])].filter(([id]) => visibles.has(id) && !suite.has(id))
        .sort(([a],[b]) => Hub.comparerFr(parId.get(a).Nom, parId.get(b).Nom));
      const contexte = !resultats.has(s.id);
      const titre = lien(`ecosysteme/structure/${s.id}`, html`${logoStructure(s, 'petit')} <span>${s.Nom || 'Sans nom'}
        <small>${[relation, ...(s.Categories || []), contexte && 'Contexte du rattachement'].filter(Boolean).join(' · ')}</small></span>`, 'org-feuille');
      const liens = [...(rattachements.get(s.id)?.values() || [])]
        .sort((a, b) => Hub.comparerFr(parId.get(a.parent).Nom, parId.get(b.parent).Nom));
      const details = liens.length ? html`<details class="org-affiliations"><summary>Rattachements (${liens.length})</summary>
        <ul>${liens.map(({ parent, libelle }) => html`<li>${libelle} ${lien(`ecosysteme/structure/${parent}`, parId.get(parent).Nom)}</li>`)}</ul></details>` : '';
      return html`<div class="org-entite">${titre}${details}${descendants.length ? html`<div class="org-descendants">
        ${descendants.map(([id, etiquette]) => noeud(parId.get(id), suite, etiquette))}</div>` : ''}</div>`;
    }
    function ajouterRacine(s) {
      const { famille, groupes, groupesTrouves } = classement.get(s.id);
      if (!branches.has(famille)) branches.set(famille, new Map());
      const branche = branches.get(famille);
      const arbre = noeud(s, new Set(), '');
      for (const groupe of new Set(resultats.has(s.id) ? groupesTrouves : groupes)) {
        if (!branche.has(groupe)) branche.set(groupe, []);
        branche.get(groupe).push(arbre);
      }
    }
    structures.filter((s) => visibles.has(s.id) && !parents.has(s.id)).forEach(ajouterRacine);
    // Garder accessibles les fiches même si un cycle isolé est présent dans la source.
    structures.forEach((s) => { if (visibles.has(s.id) && !visites.has(s.id)) ajouterRacine(s); });
    const ordre = [...familles.map(([nom]) => nom), 'Autres structures'];
    const arbre=etat.periode==='arbre';
    return html`<section class="crm-annuaire">
      <div class="barre-outils crm-filtres"><input type="search" data-etat-q class="recherche-locale" aria-label="Rechercher dans l’organigramme"
        value="${q}" placeholder="Structure, secteur, famille…">
        <select data-etat-pilier aria-label="Pilier scientifique"><option value="">Tous les piliers</option>
          ${Object.entries(piliers).map(([code, nom]) => html`<option value="${code}" ${pilier === code ? 'selected' : ''}>${nom}</option>`)}</select>
        ${Hub.filtreProspects(ctx)}
        <div class="ds-filtres"><button data-etat-periode="plan" aria-pressed="${String(!arbre&&etat.periode!=='lignes')}">Carte interactive</button>
          <button data-etat-periode="lignes" aria-pressed="${String(etat.periode==='lignes')}">Lignes</button>
          <button data-etat-periode="arbre" aria-pressed="${String(arbre)}">Arborescence</button></div>
      </div>
      ${!arbre ? (nombre ? plan(ctx,etat,structures.filter(s=>resultats.has(s.id)),secteurs) : vide('Aucune structure pour ces filtres.')) : html`
      <div class="org-plan"><div class="org-sommet"><strong>Cluster SequoIA</strong><small>${nombre} structure${nombre > 1 ? 's' : ''}</small></div>
        ${nombre ? html`<div class="org-familles">${ordre.filter((nom) => branches.has(nom)).map((nom) => html`
          <details open class="org-famille"><summary>${nom}</summary>
          ${[...branches.get(nom)].sort(([a],[b]) => Hub.comparerFr(a,b)).map(([groupe, lignes]) => html`
            <details open class="org-groupe"><summary>${groupe} <small>${lignes.length}</small></summary>
              <div class="org-feuilles">${lignes}</div>
            </details>`)}</details>`)}</div>` : vide('Aucune structure ne correspond aux filtres sélectionnés.')}
      </div>`}</section>`;
  }
  Hub.organigramme = { rendre, monter, profil };
})(typeof window !== 'undefined' ? window : globalThis);
