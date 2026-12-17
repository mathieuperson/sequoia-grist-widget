// SequoIA Hub — application : démarrage, navigation commune, recherche
// globale, délégation des actions et rafraîchissement.
// Routes : #/<espace>/<paramètres…> (ex. #/ecosysteme/structure/12).
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, icone } = Hub.ui;

  const ESPACES = ['cluster', 'sciences', 'ecosysteme', 'activites', 'formation', 'recherche', 'innovation', 'evenementiel', 'operations', 'monespace', 'wiki', 'assistant'];
  const outils = Hub.domaines.pilotage.map(([id]) => id);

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
    if (vue === 'mission') return [r.espace,...r.params].join('/');
    if (r.espace === 'cluster') return ['cluster',vue,id].join('/');
    if (r.espace === 'ecosysteme' && ['structure', 'personne'].includes(vue)) return [r.espace, vue, id].join('/');
    if (r.espace === 'ecosysteme' && vue === 'carte') return 'ecosysteme/';
    return r.espace + '/' + (vue || '');
  };

  // Menu sur deux niveaux au plus : l'espace, puis ses entrées (onglets, outils,
  // missions racines). Une fiche, une sous-mission ou un projet ouvert ne
  // s'ajoute jamais au menu : l'entrée parente est marquée aria-current="true"
  // (« vous êtes dans cette rubrique »), l'entrée affichée telle quelle reçoit
  // aria-current="page". Ainsi le menu ne change pas de forme d'une page à l'autre.
  function branche(ctx, domaine, route) {
    const [vue, id, type] = route.params;
    const enPilotage = outils.includes(route.espace);
    const item = (url, nom, courant) => html`<li><a href="#/${url}" title="${nom}" ${courant ? html`aria-current="${courant}"` : ''}>${nom}</a></li>`;
    const liste = items => items.length ? html`<ul class="nav-branche">${items}</ul>` : '';
    if (domaine === 'cluster') return vue==='missions' ? liste([item('cluster/missions','Organisation','page')]) : '';
    if (domaine === 'activites' && route.espace==='activites' && !vue) return '';
    if (domaine === 'activites') {
      const items = [...Hub.domaines.pilotage, ['activites/international','International']];
      // La liste des projets (portefeuille) est une page de l'outil ; une fiche est « dans » l'outil.
      const surFiche = route.params.length && vue !== 'portefeuille';
      return liste(items.map(([url,label]) => item(url, label,
        url === route.espace ? (surFiche ? 'true' : 'page') : vue === 'international' && url === 'activites/international' ? 'page' : '')));
    }
    if (domaine === 'ecosysteme') {
      const fiche = vue === 'structure' || vue === 'personne';
      const onglet = fiche ? (vue === 'structure' ? 'structures' : 'personnes') : vue || 'carte';
      return liste(Hub.vues.ecosysteme.onglets.map(([key, titre, , url]) => item(url, titre, key === onglet ? (fiche ? 'true' : 'page') : '')));
    }
    if (!['innovation','formation','recherche','evenementiel','operations'].includes(domaine)) return '';
    const {racines,sous} = Hub.domaines.missionsDomaine(ctx, domaine);
    const prefixe = domaine + '/mission/';
    const selection = !enPilotage && vue === 'mission' ? Number(id) : null;
    const missionChaires = domaine==='recherche' && Hub.chaires?.contexte(ctx).mission;
    const surChaires = domaine==='recherche' && vue==='chaires';
    // Racine qui contient la mission choisie (elle-même ou sa mère).
    const racineDe = mid => racines.some(m => m.id === mid) ? mid : sous.find(s => s.id === mid)?.Parent;
    const ouverte = selection ? racineDe(selection) : surChaires && missionChaires ? racineDe(missionChaires.id) : null;
    const entrees = [];
    if (domaine==='recherche' && missionChaires && !racines.some(m=>m.id===missionChaires.Parent)) entrees.push(item('recherche/chaires','Chaires',
      surChaires || selection===missionChaires.id ? (type ? 'true' : 'page') : ''));
    for (const m of racines) {
      const courant = m.id !== ouverte ? '' : selection === m.id && !type ? 'page' : 'true';
      entrees.push(item(prefixe + m.id, m.Nom, courant));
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
    const groupe = ([titre,ids],pied) => html`<section class="nav-groupe ${pied?'nav-pied':''}"><div class="ex-rubrique">${titre}</div>
        ${ids.map(id=>{
          const choisi = actif===id;
          const enfants = choisi && ctx.db.etat.charge ? branche(ctx,id,route) : '';
          const label=noms[id]||Hub.vues[id].titre;
          return html`<div class="nav-zone zone-${id}"><a href="#/${id}" class="nav-entree ${choisi?'actif':''}" ${choisi && (!enfants || (!route.params.length && route.espace===id)) ? html`aria-current="page"` : ''}><i>${symbole(id)}</i><span>${label}</span></a>${enfants}</div>`;
        })}
      </section>`;
    // Le groupe « Travail » reste toujours visible en bas, mais HORS de la zone
    // qui défile : les entrées au-dessus défilent dans leur propre zone et ne
    // passent jamais sous le pied (il recouvrait « Événementiel » et
    // « Opérations » quand une branche était dépliée à faible hauteur).
    return html`<nav class="nav" aria-label="Espaces">
      <div class="nav-defile">
        <a class="ds-marque" href="#/cluster" aria-label="SequoIA Hub — Accueil"><img src="./assets/cluster-sequoia.png" alt="Cluster SequoIA"><span>Hub</span></a>
        ${groupesMenu.slice(0, -1).map((g) => groupe(g, false))}
      </div>
      ${groupe(groupesMenu[groupesMenu.length - 1], true)}
    </nav>`;
  }

  // Parent logique d'un écran : [route, libellé de la destination], ou null
  // pour une entrée de premier niveau du menu. Fiche → sa liste (ou la mission
  // d'où on l'a ouverte), liste ou outil → son espace, sous-mission → sa
  // mission. Le libellé est celui du menu ou de la mission : jamais un titre
  // lu dans la page (« Bonsoir ») ni un compteur.
  const DOMAINES = ['formation','recherche','innovation','evenementiel','operations'];
  function parentLogique(ctx, route, origine) {
    const {espace, params} = route;
    const [vue, id, type] = params;
    const nomEspace = e => noms[e] || Hub.vues[e]?.titre || e;
    const versMission = (domaine, m) => [domaine + '/mission/' + m.id, Hub.domaines.libelle(m.Nom) || 'Mission'];
    // Une fiche de dossier ouverte depuis une page de mission y remonte.
    const depuis = origine && /^(\w+)\/mission\/(\d+)$/.exec(origine);
    if (depuis && DOMAINES.includes(depuis[1]) && espace === 'projets' && ['projet','opportunite'].includes(vue)) {
      const m = ctx.db.parId('missions', Number(depuis[2]));
      if (m && !m.Archive) return versMission(depuis[1], m);
    }
    if (outils.includes(espace)) {
      if (espace === 'projets' && vue === 'opportunite') return ['projets', 'Opportunités'];
      if (espace === 'projets' && vue === 'projet') return ['projets/portefeuille', 'Projets'];
      if (espace === 'interactions' && vue) return ['interactions', 'Interactions'];
      if (espace === 'pilotage' && vue) return ['pilotage', 'Indicateurs'];
      return ['activites', 'Pilotage'];
    }
    if (!vue) return null;
    if (espace === 'ecosysteme') {
      if (vue === 'structure') return ['ecosysteme/structures', 'Structures'];
      if (vue === 'personne') return ['ecosysteme/personnes', 'Contacts'];
      return ['ecosysteme', 'Écosystème'];
    }
    if (espace === 'sciences') {
      const t = ctx.db.parId('thematiques', Number(vue));
      const mere = t && ctx.db.parId('thematiques', t.Parent);
      return mere && !mere.Archive ? ['sciences/' + mere.id, Hub.exploration.nom(mere)] : ['sciences', 'Thématiques'];
    }
    if (DOMAINES.includes(espace)) {
      if (vue !== 'mission') return [espace, nomEspace(espace)];
      const {racines, sous} = Hub.domaines.missionsDomaine(ctx, espace);
      const m = [...racines, ...sous].find(x => x.id === Number(id));
      if (m && type) return versMission(espace, m);
      const mere = m && racines.find(r => r.id === m.Parent && r.id !== m.id);
      return mere ? versMission(espace, mere) : [espace, nomEspace(espace)];
    }
    return [espace, nomEspace(espace)];
  }

  const zonesDefilantes = '.rx-liste,.atlas-scroll,.mt-scroll,.mt-selection>div,.kanban,.crm-table-scroll,.pf-table';
  function positionLecture(main) {
    const lien = document.activeElement?.closest('a[href^="#/"]');
    return {
      haut: main.scrollTop,
      lien: lien && main.contains(lien) ? lien.hash : null,
      volets: [...main.querySelectorAll('details')].map(d => d.open),
      zones: [...main.querySelectorAll(zonesDefilantes)].map(z => [z.scrollLeft, z.scrollTop]),
    };
  }

  function reprendreLecture(main, position) {
    main.querySelectorAll('details').forEach((d, i) => {
      if (position.volets[i] !== undefined) d.open = position.volets[i];
    });
    main.querySelectorAll(zonesDefilantes).forEach((z, i) => {
      if (position.zones[i]) z.scrollTo(...position.zones[i]);
    });
    main.scrollTop = position.haut;
    if (position.lien) {
      const cible = [...main.querySelectorAll('a')].find(a => a.hash === position.lien);
      cible?.focus({preventScroll:true});
    }
  }

  function demarrer(options) {
    const o = Object.assign({ source: null, conteneur: null }, options || {});
    const conteneur = o.conteneur || document.getElementById('hub');
    const demo = conteneur.hasAttribute('data-demo');
    const etats = {};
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
          <button type="button" class="btn nav-mobile" aria-expanded="false" aria-controls="hub-nav">${icone('menu',16)} Menu</button>
          <div class="parcours" id="hub-parcours"></div>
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
    // Une page ouverte depuis le menu n'a pas de « page précédente » pertinente :
    // on retient l'adresse visée pour afficher, à l'arrivée, le parent logique.
    let viaMenu = null;
    el.nav.addEventListener('click', e => {
      const a = e.target.closest('a');
      if (!a) return;
      ouvrirMenu(false);
      viaMenu = a.getAttribute('href') !== racine.location.hash ? a.getAttribute('href') : null;
    });
    conteneur.addEventListener('keydown', e => {
      if (e.key === 'Escape' && el.nav.classList.contains('deplie')) { ouvrirMenu(false); menu.focus(); }
    });
    let derniereRoute = null;
    let nettoyerVue;
    // Seul un repère opaque est attaché à l'historique du navigateur.
    // Les libellés, filtres et positions restent dans la mémoire de ce widget.
    const parcours = conteneur.querySelector('#hub-parcours');
    const visites = [];
    let index = -1;
    let sequence = 0;
    const session = Date.now().toString(36);

    function changerVue(route, adresse, cle) {
      const precedente = visites[index];
      if (precedente) {
        precedente.lecture = positionLecture(el.contenu);
        precedente.etat = {...etats[precedente.cle]};
        precedente.prospects = ctx.inclureProspects;
        precedente.chemin = ctx.cheminReseau?.slice();
        precedente.nav = el.nav.querySelector('.nav-defile')?.scrollTop;
      }
      const repere = racine.history?.state?.visiteHub;
      const destination = visites.findIndex(v => v.repere === repere && v.adresse === adresse);
      if (destination >= 0) {
        index = destination;
        const visite = visites[index];
        etats[cle] = {...visite.etat};
        ctx.inclureProspects = visite.prospects;
        ctx.cheminReseau = visite.chemin?.slice();
        return visite;
      }
      if (route.espace === 'sciences') etats[cle] = {};
      const visiteHub = session + '-' + ++sequence;
      racine.history?.replaceState({...racine.history.state, visiteHub}, '');
      visites.splice(index + 1);
      const menu = viaMenu !== null && viaMenu === racine.location.hash;
      viaMenu = null;
      visites.push({repere:visiteHub, cle, adresse, key:racine.navigation?.currentEntry?.key, menu});
      if (visites.length > 100) visites.shift();
      index = visites.length - 1;
      return null;
    }

    // Titre d'un écran pour l'historique : data-titre-vue de la vue s'il existe,
    // sinon le texte propre du premier h2 (sans compteur ni sigle).
    function titreVue(route, defaut) {
      if (route.espace === 'monespace' && !route.params.length) return 'Mon espace';
      // Seul data-titre-vue déclare un titre de page : les autres data-titre-*
      // (ex. data-titre-tache) pré-remplissent des formulaires.
      const declare = el.contenu.querySelector('[data-titre-vue]')?.dataset.titreVue;
      if (declare) return declare;
      if (el.contenu.querySelector('[data-carte-ecosysteme]')) return 'Écosystème · Carte';
      const h2 = el.contenu.querySelector('h2')?.cloneNode(true);
      h2?.querySelectorAll('small,.compte').forEach(x => x.remove());
      const texte = h2?.textContent.replace(/\s+/g, ' ').trim();
      const titre = texte || defaut;
      return route.espace === 'cluster' && route.params.length ? 'Relations · ' + titre : titre;
    }
    // Libellé court d'un écran pour « ← Retour · … » : jamais tronqué. Le titre
    // complet reste dans title et aria-label. Un écran peut déclarer le sien
    // (data-titre-court) ; sinon un titre long cède la place au type de page.
    const MAX_COURT = 22;
    function titreCourt(route, titre) {
      const declare = el.contenu.querySelector('[data-titre-court]')?.dataset.titreCourt;
      if (declare) return declare;
      if (titre.length <= MAX_COURT) return titre;
      const [vue, id, type] = route.params;
      const court = (x) => (x && String(x).length <= MAX_COURT ? String(x) : '');
      if (route.espace === 'projets') return vue === 'opportunite' ? 'Opportunité' : vue === 'projet' ? 'Projet' : vue === 'portefeuille' ? 'Projets' : 'Opportunités';
      if (route.espace === 'interactions') return vue ? 'Interaction' : 'Interactions';
      if (route.espace === 'ecosysteme') {
        if (vue === 'structure') return court(db.parId('structures', Number(id))?.Sigle) || 'Structure';
        if (vue === 'personne') return 'Contact';
      }
      if (route.espace === 'sciences') return vue ? court(db.parId('thematiques', Number(vue))?.Code) || 'Thématique' : 'Thématiques';
      if (DOMAINES.includes(route.espace) && vue === 'mission') return type === 'brique' ? 'Brique' : type ? 'Dossier' : 'Mission';
      if (route.espace === 'cluster') return 'Relations';
      return court(noms[route.espace] || Hub.vues[route.espace]?.titre) || 'Page précédente';
    }
    // Barre de parcours. Le retour suit l'historique réel et l'annonce en
    // texte visible (« ← Retour · <page précédente> ») : c'est le geste le plus
    // fréquent (structure → interaction → structure), et la position de lecture
    // est reprise. « → » n'apparaît que s'il existe une page suivante. Le
    // parent hiérarchique est déjà dans le fil d'Ariane : il ne s'affiche ici
    // que sans historique (fiche ouverte directement), avec une flèche « ↑ »
    // pour ne pas ressembler à un retour.
    // Arrivée par le menu : la page d'avant n'a pas de rapport avec celle-ci,
    // on propose le parent logique (« ↑ Pilotage ») plutôt que « Retour ».
    function afficherParcours(route, contexte, titre) {
      const precedent = !visites[index].menu && visites[index - 1], suivant = visites[index + 1];
      const parent = !precedent && parentLogique(ctx, contexte, null);
      // Nom accessible = libellé visible d'abord (WCAG 2.5.3 : la commande vocale
      // « Retour · Opportunités » doit fonctionner), puis le titre complet.
      const court = precedent && (precedent.court || precedent.titre);
      const nomRetour = precedent && (court === precedent.titre ? `Retour · ${court}` : `Retour · ${court} : ${precedent.titre}`);
      const retour = precedent ? html`<button type="button" class="parcours-retour" data-pas="-1" title="Retour · ${precedent.titre}" aria-label="${nomRetour}">${icone('precedent', 17)}<span>Retour · ${court}</span></button>` : '';
      const avancer = suivant ? html`<button type="button" class="parcours-histo" data-pas="1" title="Page suivante : ${suivant.titre}" aria-label="Page suivante : ${suivant.titre}">${icone('avancer', 17)}</button>` : '';
      const monter = parent ? html`<a class="parcours-parent" href="#/${parent[0]}" title="Remonter à ${parent[1]}" aria-label="Remonter à ${parent[1]}">${icone('monter', 16)}<span>${parent[1]}</span></a>` : '';
      parcours.innerHTML = String(html`${retour}${avancer}${monter}`);
      parcours.hidden = !retour && !avancer && !monter;
      visites[index].titre = titreVue(route, titre);
      visites[index].court = titreCourt(route, visites[index].titre);
    }
    parcours.addEventListener('click', e => {
      const pas = Number(e.target.closest('[data-pas]')?.dataset.pas);
      const cible = visites[index + pas];
      if (!cible || racine.history.state?.visiteHub !== visites[index].repere) return;
      // Dans Grist, viser l’entrée de l’iframe, même si la page hôte a navigué.
      if (cible.key) racine.navigation.traverseTo(cible.key);
      else racine.history.go(pas);
    });
    conteneur.addEventListener('error', (e) => {
      if (e.target.matches?.('img[data-logo-acteur]')) e.target.remove();
    }, true);
    function rendre() {
      ctx.now = Hub.maintenant();
      const route = lireRoute();
      if (db.etat.charge && route.espace === 'wiki' && route.params[0] === 'pool') {
        const pools = Hub.domaines.missionsDomaine(ctx, 'innovation').sous.filter(s => Hub.relations.estPool(s.Nom));
        if (pools.length === 1) { racine.location.replace('#/innovation/mission/' + pools[0].id); return; }
      }
      const vue = Hub.vues[route.espace];
      const cle = cleEtat(route);
      const nouvelle = route.espace + '/' + route.params.join('/');
      const changement = nouvelle !== derniereRoute || (index >= 0 && racine.history?.state?.visiteHub !== visites[index].repere);
      const reprise = db.etat.charge && changement ? changerVue(route, nouvelle, cle) : null;
      const etat = (etats[cle] = etats[cle] || {});
      const scrollNav = changement ? reprise?.nav || 0 : el.nav.querySelector('.nav-defile')?.scrollTop || 0;
      // Le menu et le parcours sont réécrits à chaque rendu (navigation ou
      // rechargement Grist) : on note où était le focus pour le remettre ensuite.
      const actif = document.activeElement;
      const focusNav = el.nav.contains(actif) ? actif.getAttribute('href') : null;
      const focusParcours = parcours.contains(actif) ? (actif.dataset.pas ? `[data-pas="${actif.dataset.pas}"]` : '.parcours-parent') : null;
      const focusPerdu = derniereRoute !== null && (actif === document.body || (el.contenu.contains(actif) && actif !== el.contenu));
      const contexte = contexteNavigation(ctx, route);
      conteneur.dataset.espace = contexte.espace;
      el.nav.innerHTML = String(navigation(ctx, contexte));
      const menu = el.nav.firstElementChild;
      const defile = menu.querySelector('.nav-defile');
      defile.scrollTop = scrollNav;
      const courante = menu.querySelector('.nav-branche [aria-current]') || menu.querySelector('[aria-current]');
      // Ombre au-dessus du pied seulement quand des entrées défilent dessous.
      menu.classList.toggle('nav-deborde', defile.scrollHeight > defile.clientHeight + 1);
      if (changement && !reprise) courante?.scrollIntoView({block: 'nearest'});
      if (focusNav !== null) ([...menu.querySelectorAll('a')].find(a => a.getAttribute('href') === focusNav) || courante)?.focus({preventScroll: true});
      el.titre.innerHTML = String(html`<h1>${contexte.ficheChaire ? 'Chaires de recherche' : noms[route.espace] || vue.titre}</h1>${!contexte.ficheChaire && vue.sousTitre && vue.sousTitre(route.params) ? html`<span>${vue.sousTitre(route.params)}</span>` : ''}`);
      if (!db.etat.charge) return;
      const manquantes = db.manquantes();
      const focus = !changement && el.contenu.contains(document.activeElement) ? focusActuel() : null;
      const typeReseau = ({'ecosysteme/structure':'structures','ecosysteme/personne':'personnes',
        'projets/opportunite':'opportunites','projets/projet':'projets'})[route.espace+'/'+route.params[0]]
        || (route.espace==='interactions' && route.params[0] ? 'interactions' : null);
      const objet = typeReseau && db.parId(typeReseau,Number(route.params[route.espace==='interactions'?0:1]));
      const carte = objet && !objet.Archive ? String(Hub.ui.lien(Hub.reseau.ref(typeReseau,objet.id),html`${icone('reseau',15)} Relations`,'btn rx-ouvrir')) : '';
      let corps;
      try { corps = String(vue.rendre(ctx, route.params, etat)); }
      catch (e) { console.error(e); corps = String(html`<p class="bandeau erreur">Cet écran n'a pas pu s'afficher.</p>`); }
      nettoyerVue?.();
      el.contenu.innerHTML = (manquantes.length ? String(html`<p class="bandeau attention">${icone('alerte', 16)} Tables du Hub introuvables ou non conformes : ${manquantes.join(', ')}. Vérifiez que le widget est installé dans un document SequoIA Hub.</p>`) : '') + corps;
      // « Relations » rejoint les actions de l'en-tête de fiche (en dernier) ; à défaut, il précède la vue.
      const actionsFiche = carte && el.contenu.querySelector('.fiche-tete .fiche-actions');
      if (actionsFiche) actionsFiche.insertAdjacentHTML('beforeend', carte);
      else if (carte) el.contenu.insertAdjacentHTML('afterbegin', carte);
      nettoyerVue = vue.apres?.(el.contenu, ctx, route.params, etat);
      Hub.ui.activerSelecteurs(el.contenu);
      if (focus) restaurerFocus(focus);
      if (changement) {
        derniereRoute = nouvelle;
        afficherParcours(route, contexte, noms[route.espace] || vue.titre);
        if (reprise) reprendreLecture(el.contenu, reprise.lecture);
        else el.contenu.scrollTop = 0;
        if (focusParcours) (parcours.querySelector(focusParcours) || parcours.querySelector('a,button'))?.focus({preventScroll: true});
        // Le contrôle activé dans la vue a disparu avec l'ancienne page : on place
        // le focus sur le titre de la nouvelle (ou la zone de contenu), pas sur <body>.
        else if (focusPerdu && !el.contenu.contains(document.activeElement)) {
          const titre = el.contenu.querySelector('h2');
          if (titre && !titre.hasAttribute('tabindex')) titre.setAttribute('tabindex', '-1');
          (titre || el.contenu).focus({preventScroll: true});
        }
      }
      el.etat.textContent = db.etat.chargeLe ? `à jour ${new Intl.DateTimeFormat('fr-FR', { timeZone: Hub.FUSEAU, hour: '2-digit', minute: '2-digit' }).format(new Date(db.etat.chargeLe * 1000))}` : '';
    }
    // Filtres (data-etat-*) : on garde aussi la position du curseur. Autres
    // contrôles (boutons d'action, liens) : on retrouve le même par ses attributs.
    function focusActuel() {
      const a = document.activeElement;
      const attr = [...a.attributes].map((x) => x.name).find((n) => n.startsWith('data-etat-'));
      // Bouton bascule (aria-pressed) : on retrouve le même choix, pas le premier du groupe.
      if (attr && a.hasAttribute('aria-pressed')) return { selecteur: `[${attr}="${CSS.escape(a.getAttribute(attr))}"]` };
      if (attr) return { selecteur: `[${attr}]`, debut: a.selectionStart, fin: a.selectionEnd };
      const selecteur = Hub.ui.signature(a);
      return selecteur ? { selecteur } : null;
    }
    function restaurerFocus(f) {
      const cible = el.contenu.querySelector(f.selecteur);
      if (!cible) return;
      cible.focus({preventScroll: true});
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
      // button[data-etat-genre|source|vue|tri] : filtres, bascules d'affichage et tris
      // présentés en boutons (catalogue des briques, « Qui travaille dessus », entonnoir).
      const bouton = e.target.closest('[data-etat-filtre],[data-etat-periode],button[data-etat-genre],button[data-etat-source],button[data-etat-vue],button[data-etat-tri]');
      if (bouton && el.contenu.contains(bouton)) {
        const attr = ['filtre', 'periode', 'genre', 'source', 'vue', 'tri'].find((k) => bouton.hasAttribute('data-etat-' + k));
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
      if(Hub.technologies)ajouter(Hub.technologies.catalogue(ctx),'Brique',t=>Hub.technologies.chemin(ctx)+t.id,t=>t.Nom,t=>[t.Type,t.ID_externe].join(' · '));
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

  // Exposés pour les tests (rendu en chaîne, sans DOM).
  Hub.navigation = { menu: navigation, parent: parentLogique, contexte: contexteNavigation, lireRoute };
  Hub.demarrer = demarrer;
  Hub.demarrerDansGrist = demarrerDansGrist;
  Hub.ESPACES = ESPACES;
})(typeof window !== 'undefined' ? window : globalThis);
