(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, lien, vide, logoStructure } = Hub.ui;

  // Familles de navigation, indépendantes des liens institutionnels entre fiches.
  const familles = [
    ['Établissements de formation', ['academique', 'formation', 'enseignement superieur', 'etablissement de formation', 'universite', 'ecole']],
    ['Recherche', ['recherche', 'laboratoire', 'equipe de recherche', 'organisme de recherche']],
    ['Acteurs de l’innovation', ['innovation', 'acteur de l’innovation', 'incubateur', 'pole de competitivite']],
    ['Entreprises', ['economique', 'entreprise', 'entreprises', 'societe']],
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

  function rendre(ctx, etat) {
    const q = etat.q || '';
    const pilier = etat.pilier || '';
    const themes = new Map(ctx.db.lignes('thematiques').map((t) => [t.id, t]));
    const secteurs = new Map(ctx.db.lignes('secteurs').map((s) => [s.id, s.Nom || s.Code]));
    const branches = new Map();
    const entreprises = familles[3][0];
    const structures = ctx.db.lignes('structures').filter((s) => !s.Archive)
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
    return html`<section class="crm-annuaire"><header class="crm-intro"><div><h2>Organigramme de l’écosystème</h2>
      <p>Dans Recherche, ouvrez un laboratoire pour consulter sa fiche ou dépliez ses rattachements institutionnels.</p></div></header>
      <div class="barre-outils crm-filtres"><input type="search" data-etat-q class="recherche-locale" aria-label="Rechercher dans l’organigramme"
        value="${q}" placeholder="Structure, secteur, famille…">
        <select data-etat-pilier aria-label="Pilier scientifique"><option value="">Tous les piliers</option>
          ${Object.entries(piliers).map(([code, nom]) => html`<option value="${code}" ${pilier === code ? 'selected' : ''}>${nom}</option>`)}</select>
      </div>
      <div class="org-plan"><div class="org-sommet"><strong>Cluster SequoIA</strong><small>${nombre} structure${nombre > 1 ? 's' : ''}</small></div>
        ${nombre ? html`<div class="org-familles">${ordre.filter((nom) => branches.has(nom)).map((nom) => html`
          <details open class="org-famille"><summary>${nom}</summary>
          ${[...branches.get(nom)].sort(([a],[b]) => Hub.comparerFr(a,b)).map(([groupe, lignes]) => html`
            <details open class="org-groupe"><summary>${groupe} <small>${lignes.length}</small></summary>
              <div class="org-feuilles">${lignes}</div>
            </details>`)}</details>`)}</div>` : vide('Aucune structure ne correspond aux filtres sélectionnés.')}
      </div></section>`;
  }
  Hub.organigramme = { rendre };
})(typeof window !== 'undefined' ? window : globalThis);
