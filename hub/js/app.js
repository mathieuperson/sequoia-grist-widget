// SequoIA Hub — application : démarrage, navigation commune, recherche
// globale, délégation des actions et rafraîchissement.
// Routes : #/<espace>/<paramètres…> (ex. #/ecosysteme/structure/12).
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, icone } = Hub.ui;

  const ESPACES = ['monespace', 'ecosysteme', 'projets', 'interactions', 'taches', 'wiki', 'pilotage', 'assistant'];
  const etats = {}; // état d'affichage par écran (filtres, recherche), en mémoire seulement

  function lireRoute() {
    const brute = (racine.location && racine.location.hash || '').replace(/^#\/?/, '');
    const morceaux = brute.split('/').filter(Boolean).map(decodeURIComponent);
    const espace = ESPACES.includes(morceaux[0]) ? morceaux[0] : 'monespace';
    return { espace, params: ESPACES.includes(morceaux[0]) ? morceaux.slice(1) : [] };
  }
  const cleEtat = (r) => r.espace + '/' + (r.params[0] || '');

  function navigation(route) {
    return html`<nav class="nav" aria-label="Espaces">
      <div class="marque"><span class="logo" aria-hidden="true"></span><span><strong>SequoIA Hub</strong><small>Cluster SequoIA</small></span></div>
      ${ESPACES.map((id) => { const v = Hub.vues[id]; return html`<a href="#/${id}" class="nav-entree ${route.espace === id ? 'actif' : ''} ${v.future ? 'futur' : ''}" ${route.espace === id ? html`aria-current="page"` : ''}>${icone(v.icone)}<span>${v.titre}</span>${v.future ? html`<small>bientôt</small>` : ''}</a>`; })}
      <div class="nav-pied"><span class="badge-env" title="Version de développement">DEV</span></div>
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
          <div class="titre-ecran" id="hub-titre"></div>
          <div class="recherche-globale">${icone('recherche', 16)}<input type="search" id="hub-recherche" placeholder="Rechercher une structure, une personne, une opportunité…" autocomplete="off" aria-label="Recherche globale"><ul id="hub-resultats" class="propositions" hidden></ul></div>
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

    let derniereRoute = null;
    function rendre() {
      ctx.now = Hub.maintenant();
      const route = lireRoute();
      const vue = Hub.vues[route.espace];
      const cle = cleEtat(route);
      const etat = (etats[cle] = etats[cle] || {});
      el.nav.innerHTML = String(navigation(route));
      el.titre.innerHTML = String(html`<h1>${vue.titre}</h1>${vue.sousTitre && vue.sousTitre(route.params) ? html`<span>${vue.sousTitre(route.params)}</span>` : ''}`);
      if (!db.etat.charge) return;
      const manquantes = db.manquantes();
      const focus = document.activeElement && document.activeElement.closest && document.activeElement.closest('#hub-contenu') ? focusActuel() : null;
      let corps;
      try { corps = String(vue.rendre(ctx, route.params, etat)); }
      catch (e) { console.error(e); corps = String(html`<p class="bandeau erreur">Cet écran n'a pas pu s'afficher.</p>`); }
      el.contenu.innerHTML = (manquantes.length ? String(html`<p class="bandeau attention">${icone('alerte', 16)} Tables du Hub introuvables ou non conformes : ${manquantes.join(', ')}. Vérifiez que le widget est installé dans un document SequoIA Hub.</p>`) : '') + corps;
      if (vue.apres) vue.apres(el.contenu, ctx, route.params, etat);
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
      etatCourant()[attr.slice(10)] = e.target.value;
      relancer();
    });
    el.contenu.addEventListener('change', (e) => {
      const attr = [...e.target.attributes].map((x) => x.name).find((n) => n.startsWith('data-etat-'));
      if (!attr) return;
      if (e.target.type === 'checkbox') etatCourant()[attr.slice(10)] = e.target.checked ? 'oui' : '';
      else if (e.target.tagName === 'SELECT') etatCourant()[attr.slice(10)] = e.target.value;
      else return;
      rendre();
    });
    conteneur.addEventListener('click', (e) => {
      const bouton = e.target.closest('[data-etat-filtre],[data-etat-periode]');
      if (bouton && el.contenu.contains(bouton)) {
        const attr = bouton.hasAttribute('data-etat-filtre') ? 'filtre' : 'periode';
        etatCourant()[attr] = bouton.getAttribute('data-etat-' + attr);
        rendre();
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
      const ajouter = (lignes, type, route, label, sous) => lignes.forEach((x) => { const l = label(x); if (Hub.contient(l + ' ' + (sous(x) || ''), q)) r.push({ type, route: route(x), label: l, sous: sous(x) }); });
      ajouter(db.lignes('structures'), 'Structure', (s) => `ecosysteme/structure/${s.id}`, (s) => s.Nom || '', (s) => [s.Sigle, ...(s.Alias || [])].filter(Boolean).join(' '));
      ajouter(db.lignes('personnes'), 'Personne', (p) => `ecosysteme/personne/${p.id}`, Hub.relations.nomPersonne, () => '');
      ajouter(db.lignes('opportunites'), 'Opportunité', (o) => `projets/opportunite/${o.id}`, (o) => o.Titre || '', (o) => o.Statut || '');
      ajouter(db.lignes('projets'), 'Projet', (p) => `projets/projet/${p.id}`, (p) => p.Titre || '', (p) => p.Acronyme || '');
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
