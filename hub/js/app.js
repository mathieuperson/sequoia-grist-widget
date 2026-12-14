// SequoIA Hub — application : démarrage, navigation commune, recherche
// globale, délégation des actions et rafraîchissement.
// Routes : #/<espace>/<paramètres…> (ex. #/ecosysteme/structure/12).
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, icone } = Hub.ui;

  const ESPACES = ['cluster', 'sciences', 'ecosysteme', 'activites', 'formation', 'recherche', 'innovation', 'evenementiel', 'operations', 'monespace', 'wiki', 'assistant'];
  const outils = Hub.domaines.pilotage.map(([id]) => id);
  const etats = {}; // état d'affichage par écran (filtres, recherche), en mémoire seulement

  function lireRoute() {
    const brute = (racine.location && racine.location.hash || '').replace(/^#\/?/, '');
    const morceaux = brute.split('/').filter(Boolean).map(decodeURIComponent);
    if (morceaux[0] === 'innovation' && morceaux[1] === 'pilotage') {
      const outil = morceaux[2] === 'indicateurs' ? 'pilotage' : morceaux[2];
      return { espace: outils.includes(outil) ? outil : 'projets', params: morceaux.slice(3) };
    }
    const espace = morceaux[0];
    return ESPACES.includes(espace) || outils.includes(espace) ? {espace, params: morceaux.slice(1)} : {espace: 'cluster', params: []};
  }
  const cleEtat = (r) => {
    const [vue, id] = r.params;
    if (vue === 'mission') return [r.espace,vue,id].join('/');
    if (r.espace === 'cluster') return ['cluster',vue,id].join('/');
    if (r.espace === 'ecosysteme' && ['structure', 'personne'].includes(vue)) return [r.espace, vue, id].join('/');
    if (r.espace === 'ecosysteme' && vue === 'carte') return 'ecosysteme/';
    return r.espace + '/' + (vue || '');
  };

  function branche(ctx, domaine, route) {
    const [vue, id, type, pid] = route.params;
    const enPilotage = outils.includes(route.espace);
    const item = (url, nom, courant, enfants = '') => html`<li><a href="#/${url}" ${courant ? html`aria-current="page"` : ''}>${nom}</a>${enfants}</li>`;
    const liste = items => items.length ? html`<ul class="nav-branche">${items}</ul>` : '';
    if (domaine === 'cluster') return vue==='missions' ? liste([item('cluster/missions','Organisation',true)]) : '';
    if (domaine === 'activites' && route.espace==='activites' && !vue) return '';
    if (domaine === 'activites') {
      const items = [...Hub.domaines.pilotage, ['activites/international','International']];
      return liste(items.map(([url,label])=>item(url,label,url===route.espace || (vue==='international' && url==='activites/international'))));
    }
    if (domaine === 'ecosysteme') {
      const fiche = vue === 'structure' || vue === 'personne';
      const onglet = fiche ? (vue === 'structure' ? 'structures' : 'personnes') : vue || 'carte';
      return liste([['carte','Carte'],['structures','Structures'],['personnes','Contacts'],['organigramme','Plan des acteurs']].map(([key, titre]) => {
        const r = fiche && key === onglet && ctx.db.parId(key, Number(id));
        return item('ecosysteme/' + key, titre, !fiche && key === onglet, r ? liste([item('ecosysteme/' + vue + '/' + id,
          vue === 'structure' ? r.Nom : Hub.relations.nomPersonne(r), true)]) : '');
      }));
    }
    if (!['innovation','formation','recherche','evenementiel','operations'].includes(domaine)) return '';
    const {racines,sous} = Hub.domaines.missionsDomaine(ctx, domaine);
    const prefixe = domaine + '/mission/';
    const projet = type === 'projet' && ctx.db.parId('projets', Number(pid));
    const selection = !enPilotage && vue === 'mission' ? Number(id) : null;
    if(domaine==='recherche' && racines.some(m=>m.directe)) return liste(racines.map(m=>item(prefixe+m.id,m.Nom,selection===m.id,selection===m.id&&projet?liste([item('projets/projet/'+projet.id,projet.Titre,true)]):'')));
    if (!selection) return domaine==='innovation' ? liste(racines.map(m=>item(prefixe+m.id,m.Nom,false))) : '';
    const entrees = [];
    const missionChaires = domaine==='recherche' && Hub.chaires?.contexte(ctx).mission;
    if (domaine==='recherche' && !racines.some(m=>m.id===missionChaires?.Parent)) entrees.push(item('recherche/chaires','Chaires',vue==='chaires'));
    for (const m of racines) {
      const enfants = sous.filter(s => s.Parent === m.id);
      const ouverte = selection === m.id || enfants.some(s => s.id === selection);
      if (!ouverte) continue;
      entrees.push(item(prefixe + m.id, m.Nom, selection === m.id && !projet, ouverte ? liste(enfants.filter(s=>s.id===selection || projet?.Sous_mission===s.id).map(s => {
        const active = s.id === selection || (selection === m.id && projet?.Sous_mission === s.id);
        const projets = active && projet ? [projet] : [];
        return item(s.id===missionChaires?.id ? "recherche/chaires" : prefixe + s.id, s.Nom, active && !projet, liste(projets.map(p =>
          item(route.ficheChaire ? 'projets/projet/' + p.id : prefixe + s.id + '/projet/' + p.id, p.Titre, projet?.id === p.id))));
      })) : ''));
    }
    return liste(entrees);
  }

  // Conserver les liens directs et les actions métier de la fiche projet.
  function contexteNavigation(ctx, route) {
    if (!ctx.db.etat.charge || !Hub.chaires) return route;
    const [vue, id, type, pid] = route.params;
    const direct = route.espace === 'projets' && vue === 'projet';
    const recherche = route.espace === 'recherche';
    const catalogue = recherche && (vue === 'chaires' || (!vue && Hub.domaines.catalogueDirect(ctx)));
    const detail = recherche && vue === 'mission' && type === 'projet';
    if (!direct && !detail && !catalogue) return route;
    const {mission} = Hub.chaires.contexte(ctx);
    const p = !catalogue && ctx.db.parId('projets', Number(direct ? id : pid));
    if (!catalogue && (!p || !Hub.chaires.estChaire(p,mission,ctx))) return route;
    const params = mission ? ['mission',String(mission.id)] : ['chaires'];
    if (mission && p) params.push('projet',String(p.id));
    return {espace:'recherche', params, ficheChaire:!!p};
  }

  const noms = {cluster:'Carte des relations',sciences:'Thématiques',activites:'Pilotage',wiki:'Wiki',monespace:'Mon espace'};
  const groupesMenu = [
    ['Explorer',['cluster','ecosysteme','sciences']],
    ['Domaines',['formation','recherche','innovation','evenementiel','operations']],
    ['Travail',['activites','monespace','wiki']]
  ];
  const pictos = {
    cluster:'M12 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6ZM5 22a3 3 0 1 0 0-6 3 3 0 1 0 0 6Zm14 0a3 3 0 1 0 0-6 3 3 0 1 0 0 6ZM12 8v4m-7 4v-4h14v4',
    ecosysteme:'M15 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM16 4a3.5 3.5 0 0 1 0 7m2 3q4 1 4 6',
    sciences:'M4 20v-7h4v7zm6 0V4h4v16zm6 0V9h4v11z',
    formation:'m2 9 10-5 10 5-10 5zM6 11v6q6 5 12 0v-6m4-2v7',
    recherche:'M9 3h6m-5 0v7L4 20q0 1 1 1h14q1 0 1-1l-6-10V3M8 14h8',
    innovation:'M9 17c0-3-4-4-4-9a7 7 0 0 1 14 0c0 5-4 6-4 9zm1 4h4M9 8q0-2 2-2',
    evenementiel:'M4 5h16v16H4zm0 5h16M8 3v4m8-4v4M8 14h2m4 0h2m-8 3h2',
    operations:'M3 7h18v13H3zm5 0V4h8v3M3 12q9 4 18 0m-9 1v3',
    activites:'M3 3h7v10H3zm11 0h7v6h-7zM3 17h7v4H3zm11-4h7v8h-7z'
  };
  function symbole(id) {
    return pictos[id] ? html`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${pictos[id]}"/></svg>` : icone(id==='wiki'?'livre':'personne',18);
  }
  function navigation(ctx,route) {
    const actif = outils.includes(route.espace) ? 'activites' : route.espace;
    return html`<nav class="nav" aria-label="Espaces">
      <a class="ds-marque" href="#/cluster" aria-label="SequoIA Hub — Accueil"><img src="./assets/cluster-sequoia.png" alt="Cluster SequoIA"><span>Hub</span></a>
      ${groupesMenu.map(([titre,ids])=>html`<section class="nav-groupe"><div class="ex-rubrique">${titre}</div>
        ${ids.map(id=>{
          const choisi = actif===id;
          const enfants = choisi && ctx.db.etat.charge ? branche(ctx,id,route) : '';
          const label=noms[id]||Hub.vues[id].titre;
          return html`<div class="nav-zone zone-${id}"><a href="#/${id}" class="nav-entree ${choisi?'actif':''}" ${choisi && (!enfants || (!route.params.length && route.espace===id)) ? html`aria-current="page"` : ''}><i>${symbole(id)}</i><span>${label}</span></a>${enfants}</div>`;
        })}
      </section>`)}
    </nav>`;
  }

  function demarrer(options) {
    const o = Object.assign({ source: null, conteneur: null }, options || {});
    const conteneur = o.conteneur || document.getElementById('hub');
    const demo = conteneur.hasAttribute('data-demo');
    const db = Hub.donnees.creerDonnees(o.source);
    const rel = Hub.relations.relier(db);
    const ctx = {
      db, rel, now: Hub.maintenant(),
      naviguer(route) { racine.location.hash = '#/' + route; },
      rafraichir: () => rendre(),
    };
    Hub.app = ctx;

    conteneur.innerHTML = String(html`<div class="hub">
      <aside id="hub-nav"></aside>
      <div class="principal">
        <header class="barre-haut">
          <button type="button" class="btn nav-mobile" aria-expanded="false" aria-controls="hub-nav">Menu</button>
          <div class="titre-ecran" id="hub-titre"></div>
          <div class="recherche-globale">${icone('recherche', 16)}<input type="search" id="hub-recherche" placeholder="Rechercher dans le Hub…" autocomplete="off" aria-label="Recherche globale"><ul id="hub-resultats" class="propositions" hidden></ul></div>
          <button type="button" class="btn-icone" id="hub-actualiser" title="Actualiser les données" aria-label="Actualiser">${icone('actualiser')}</button>
          <span class="etat-donnees" id="hub-etat"></span>
        </header>
        ${demo ? html`<p class="bandeau attention">Démonstration · Données fictives · Les modifications sont réinitialisées au rechargement de la page.</p>` : ''}
        <main id="hub-contenu" tabindex="-1"><p class="chargement">Chargement des données…</p></main>
      </div></div>`);
    const el = {
      nav: conteneur.querySelector('#hub-nav'), titre: conteneur.querySelector('#hub-titre'), contenu: conteneur.querySelector('#hub-contenu'),
      etat: conteneur.querySelector('#hub-etat'), recherche: conteneur.querySelector('#hub-recherche'), resultats: conteneur.querySelector('#hub-resultats'),
    };

    const menu = conteneur.querySelector('.nav-mobile');
    const ouvrirMenu = ouvert => {
      el.nav.classList.toggle('deplie', ouvert);
      menu.setAttribute('aria-expanded', String(ouvert));
    };
    menu.addEventListener('click', () => ouvrirMenu(!el.nav.classList.contains('deplie')));
    el.nav.addEventListener('click', e => { if (e.target.closest('a')) ouvrirMenu(false); });
    conteneur.addEventListener('keydown', e => {
      if (e.key === 'Escape' && el.nav.classList.contains('deplie')) { ouvrirMenu(false); menu.focus(); }
    });
    let derniereRoute = null;
    let nettoyerVue;
    conteneur.addEventListener('error', (e) => {
      if (e.target.matches?.('img[data-logo-acteur]')) e.target.remove();
    }, true);
    function rendre() {
      ctx.now = Hub.maintenant();
      const route = lireRoute();
      if (route.espace==='sciences' && derniereRoute!==route.espace+'/'+route.params.join('/')) {
        etats[cleEtat(route)]={};
      }
      if (db.etat.charge && route.espace === 'wiki' && route.params[0] === 'pool') {
        const pools = Hub.domaines.missionsDomaine(ctx, 'innovation').sous.filter(s => Hub.relations.estPool(s.Nom));
        if (pools.length === 1) { racine.location.replace('#/innovation/mission/' + pools[0].id); return; }
      }
      const vue = Hub.vues[route.espace];
      const cle = cleEtat(route);
      const etat = (etats[cle] = etats[cle] || {});
      const scrollNav = derniereRoute === route.espace + '/' + route.params.join('/') ? el.nav.firstElementChild?.scrollTop || 0 : 0;
      const contexte = contexteNavigation(ctx, route);
      conteneur.dataset.espace = contexte.espace;
      el.nav.innerHTML = String(navigation(ctx, contexte));
      el.nav.firstElementChild.scrollTop = scrollNav;
      if (derniereRoute !== route.espace + '/' + route.params.join('/')) {
        el.nav.querySelector('[aria-current="page"]')?.scrollIntoView({block: 'nearest'});
      }
      el.titre.innerHTML = String(html`<h1>${contexte.ficheChaire ? 'Chaires de recherche' : noms[route.espace] || vue.titre}</h1>${!contexte.ficheChaire && vue.sousTitre && vue.sousTitre(route.params) ? html`<span>${vue.sousTitre(route.params)}</span>` : ''}`);
      if (!db.etat.charge) return;
      const manquantes = db.manquantes();
      const focus = document.activeElement && document.activeElement.closest && document.activeElement.closest('#hub-contenu') ? focusActuel() : null;
      const typeReseau = ({'ecosysteme/structure':'structures','ecosysteme/personne':'personnes',
        'projets/opportunite':'opportunites','projets/projet':'projets'})[route.espace+'/'+route.params[0]]
        || (route.espace==='interactions' && route.params[0] ? 'interactions' : null);
      const objet = typeReseau && db.parId(typeReseau,Number(route.params[route.espace==='interactions'?0:1]));
      const carte = objet && !objet.Archive ? String(Hub.ui.lien(Hub.reseau.ref(typeReseau,objet.id),html`${icone('reseau',15)} Relations`,'btn rx-ouvrir')) : '';
      let corps;
      try { corps = String(vue.rendre(ctx, route.params, etat)); }
      catch (e) { console.error(e); corps = String(html`<p class="bandeau erreur">Cet écran n'a pas pu s'afficher.</p>`); }
      nettoyerVue?.();
      el.contenu.innerHTML = (manquantes.length ? String(html`<p class="bandeau attention">${icone('alerte', 16)} Tables du Hub introuvables ou non conformes : ${manquantes.join(', ')}. Vérifiez que le widget est installé dans un document SequoIA Hub.</p>`) : '') + carte + corps;
      nettoyerVue = vue.apres?.(el.contenu, ctx, route.params, etat);
      Hub.ui.activerSelecteurs(el.contenu);
      if (focus) restaurerFocus(focus);
      const nouvelle = route.espace + '/' + route.params.join('/');
      if (nouvelle !== derniereRoute) { el.contenu.scrollTop = 0; derniereRoute = nouvelle; }
      el.etat.textContent = db.etat.chargeLe ? `à jour ${new Intl.DateTimeFormat('fr-FR', { timeZone: Hub.FUSEAU, hour: '2-digit', minute: '2-digit' }).format(new Date(db.etat.chargeLe * 1000))}` : '';
    }
    function focusActuel() {
      const a = document.activeElement;
      const attr = [...a.attributes].map((x) => x.name).find((n) => n.startsWith('data-etat-'));
      return attr ? { attr, debut: a.selectionStart, fin: a.selectionEnd } : null;
    }
    function restaurerFocus(f) {
      const cible = el.contenu.querySelector(`[${f.attr}]`);
      if (!cible) return;
      cible.focus();
      try { if (f.debut !== null && f.debut !== undefined) cible.setSelectionRange(f.debut, f.fin); } catch (e) { /* select */ }
    }

    // Filtres d'écran : data-etat-<clé> sur boutons, champs et listes.
    const etatCourant = () => (etats[cleEtat(lireRoute())] = etats[cleEtat(lireRoute())] || {});
    const relancer = debounce(rendre, 180);
    el.contenu.addEventListener('input', (e) => {
      const attr = [...e.target.attributes].map((x) => x.name).find((n) => n.startsWith('data-etat-'));
      if (!attr || e.target.type === 'checkbox' || e.target.tagName === 'SELECT') return;
      const etat = etatCourant();
      etat[attr.slice(10)] = e.target.value;
      if (e.target.closest('.crm-annuaire')?.querySelector('[data-etat-periode="plan"]')) {
        delete etat.filtre;
        delete etat.pageCarte;
      } else if (e.target.closest('.crm-annuaire')) delete etat.periode;
      relancer();
    });
    el.contenu.addEventListener('change', (e) => {
      if (e.target.matches('[data-prospects]')) {
        ctx.inclureProspects = e.target.checked;
        for (const key of ['ecosysteme/structures','ecosysteme/personnes']) if(etats[key]) delete etats[key].periode;
        el.resultats.hidden = true;
        el.resultats.innerHTML = '';
        rendre();
        el.contenu.querySelector('[data-prospects]')?.focus({preventScroll:true});
        return;
      }
      const attr = [...e.target.attributes].map((x) => x.name).find((n) => n.startsWith('data-etat-'));
      if (!attr) return;
      const etat = etatCourant();
      if (e.target.type === 'checkbox') etat[attr.slice(10)] = e.target.checked ? 'oui' : '';
      else if (e.target.tagName === 'SELECT') etat[attr.slice(10)] = e.target.value;
      else return;
      if (e.target.closest('.crm-annuaire')?.querySelector('[data-etat-periode="plan"]')) {
        delete etat.filtre;
        delete etat.pageCarte;
      } else if (e.target.closest('.crm-annuaire')) delete etat.periode;
      rendre();
    });
    conteneur.addEventListener('click', (e) => {
      const bouton = e.target.closest('[data-etat-filtre],[data-etat-periode]');
      if (bouton && el.contenu.contains(bouton)) {
        const attr = bouton.hasAttribute('data-etat-filtre') ? 'filtre' : 'periode';
        if (bouton.matches('.rx-noeud,.th-onglets button')) delete etatCourant().q;
        etatCourant()[attr] = bouton.getAttribute('data-etat-' + attr);
        rendre();
        if (bouton.closest('.th')) el.contenu.querySelector('.th [data-etat-'+attr+'][aria-pressed=true]')?.focus({preventScroll:true});
        if (bouton.closest('.mt')) {
          const cible = el.contenu.querySelector('.mt-selection button') || el.contenu.querySelector('.mt-scroll');
          cible?.focus({preventScroll:true});
          cible?.scrollIntoView({block:'nearest'});
        }
        if (bouton.matches('.ds-ligne,.ds-filtres button')) {
          const cible = [...el.contenu.querySelectorAll('.ds-ligne,.ds-filtres button')].find(b=>b.textContent===bouton.textContent);
          cible?.focus({preventScroll:true});
          cible?.scrollIntoView({block:'nearest'});
        }
        if (bouton.matches('.rx-noeud')) {
          const actif = el.contenu.querySelector('.rx-noeud[aria-pressed=true]');
          actif?.focus({preventScroll:true});
          const panneau = el.contenu.querySelector('#rx-detail');
          if (panneau && panneau.getBoundingClientRect().top > innerHeight - 130) panneau.scrollIntoView({block:'nearest'});
        }
        return;
      }
      const action = e.target.closest('[data-action]');
      if (action) { e.preventDefault(); Hub.actions.executer(action.dataset.action, ctx, { ...action.dataset }); return; }
      // Une ligne de tableau ou une carte entière mène à sa fiche.
      const ligne = e.target.closest('[data-route]');
      if (ligne && !e.target.closest('a,button,input,select,textarea')) ctx.naviguer(ligne.dataset.route);
    });

    // Recherche globale : structures, personnes, opportunités, projets.
    function resultats(q) {
      if (!q.trim()) return [];
      const r = [];
      const ajouter = (lignes, type, route, label, sous) => lignes.forEach((x) => { if (x.Archive) return; const l = label(x); if (Hub.contient(l + ' ' + (sous(x) || ''), q)) r.push({ type, route: route(x), label: l, sous: sous(x) }); });
      ajouter(Hub.exploration.themes(ctx), 'Thématique', t => 'sciences/'+t.id, Hub.exploration.nom,
        t => [t.Code,t.Nom_EN,t.Synonymes].filter(Boolean).join(' '));
      const {visible}=Hub.perimetre(ctx);
      ajouter(db.lignes('structures').filter(s=>visible('structures',s.id)), 'Structure', (s) => `ecosysteme/structure/${s.id}`, (s) => s.Nom || '', (s) => [s.Sigle, ...(s.Alias || [])].filter(Boolean).join(' '));
      ajouter(db.lignes('personnes').filter(p=>visible('personnes',p.id)), 'Personne', (p) => `ecosysteme/personne/${p.id}`, Hub.relations.nomPersonne, () => '');
      ajouter(db.lignes('opportunites'), 'Opportunité', (o) => `projets/opportunite/${o.id}`, (o) => o.Titre || '', (o) => o.Statut || '');
      ajouter(db.lignes('projets'), 'Projet', (p) => `projets/projet/${p.id}`, (p) => p.Titre || '', (p) => p.Acronyme || '');
      ajouter(db.lignes('interactions'), 'Interaction', i => 'interactions/'+i.id, i=>i.Objet||'', i=>i.Type);
      return r.slice(0, 12);
    }
    el.recherche.addEventListener('input', () => {
      const res = resultats(el.recherche.value);
      el.resultats.innerHTML = res.map((x) => String(html`<li data-aller="${x.route}"><span class="type">${x.type}</span> ${x.label}${x.sous ? html` <small>${x.sous}</small>` : ''}</li>`)).join('');
      el.resultats.hidden = !res.length;
    });
    el.resultats.addEventListener('mousedown', (e) => {
      const li = e.target.closest('li');
      if (!li) return;
      e.preventDefault();
      ctx.naviguer(li.dataset.aller);
      el.recherche.value = ''; el.resultats.hidden = true;
    });
    el.recherche.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { const li = el.resultats.querySelector('li'); if (li) li.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); }
      if (e.key === 'Escape') { el.recherche.value = ''; el.resultats.hidden = true; }
    });
    el.recherche.addEventListener('blur', () => setTimeout(() => { el.resultats.hidden = true; }, 150));

    conteneur.querySelector('#hub-actualiser').addEventListener('click', () => charger(true));
    racine.addEventListener('hashchange', rendre);
    db.abonner(() => rendre());

    async function charger(manuel) {
      el.etat.textContent = 'chargement…';
      try { await db.charger(); if (manuel) Hub.ui.toast('Données actualisées'); }
      catch (e) { console.error(e); el.contenu.innerHTML = String(html`<p class="bandeau erreur">Les données n'ont pas pu être chargées.</p>`); }
    }
    rendre();
    const pret = charger(false);
    return Object.assign(ctx, { pret, recharger: () => charger(true) });
  }

  function debounce(fn, d) { let t = null; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), d); }; }

  // Démarrage dans Grist : accès complet (lecture des tables du Hub,
  // écriture limitée par la couche de données). Le widget peut être posé sur
  // n'importe quelle table : ses changements déclenchent un rechargement.
  function demarrerDansGrist() {
    if (!racine.grist) {
      document.getElementById('hub').innerHTML = String(html`<p class="bandeau erreur">Ce widget doit être ouvert dans Grist (widget personnalisé, accès complet).</p>`);
      return;
    }
    racine.grist.ready({ requiredAccess: 'full', allowSelectBy: false });
    const app = demarrer({ source: Hub.donnees.sourceGrist(racine.grist) });
    let premier = true;
    const recharger = debounce(() => app.db.charger().catch((e) => console.error(e)), 800);
    racine.grist.onRecords(() => { if (premier) { premier = false; return; } recharger(); });
  }

  Hub.demarrer = demarrer;
  Hub.demarrerDansGrist = demarrerDansGrist;
  Hub.ESPACES = ESPACES;
})(typeof window !== 'undefined' ? window : globalThis);
