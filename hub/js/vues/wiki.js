// Navigation du wiki à partir des référentiels Grist et des versions des pages.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, lien, vide, badgeStatut, icone } = Hub.ui;
  Hub.vues = Hub.vues || {};

  function versionCourante(ctx, doc) {
    if (doc.Version_courante) return ctx.db.parId('versions', doc.Version_courante);
    const vs = (ctx.rel.index().versionsParDocument.get(doc.id) || []).filter((v) => v.Statut === 'Publiée' && v.Date_version);
    return vs.sort((a, b) => b.Date_version - a.Date_version || b.id - a.id)[0] || null;
  }

  function tuile({ route, titre, symbole, detail, ton = 'bleu', structure }) {
    return html`<a class="wiki-tuile wiki-${ton}" href="#/${route}">
      <span class="wiki-tuile-icone">${structure ? Hub.ui.logoStructure(structure, 'petit') : icone(symbole, 22)}</span>
      <span class="wiki-tuile-texte"><strong>${titre}</strong>${detail ? html`<span>${detail}</span>` : ''}</span>
      <span class="wiki-fleche">${icone('suivant', 16)}</span>
    </a>`;
  }

  function groupe(titre, contenu, texteVide) {
    return html`<section class="wiki-groupe"><h3>${titre}</h3>
      ${contenu.length ? html`<div class="wiki-tuiles">${contenu}</div>` : vide(texteVide)}
    </section>`;
  }

  const libelleMission = (m) => Hub.domaines.libelle(m.Nom) || m.Code || 'Mission sans nom';
  const routeMission = (m) => `wiki/mission/${m.id}`;
  const routePage = (p) => `wiki/${p.id}`;
  const nombreSousMissions = (n) => `${n} sous-mission${n === 1 ? '' : 's'}`;
  const nav = (contenu) => html`<nav class="ariane wiki-ariane" aria-label="Fil d’Ariane">${lien('wiki', 'Documentation du Cluster')}${contenu}</nav>`;
  const tuilePage = (p) => tuile({ route: routePage(p), titre: p.Titre || 'Sans titre', symbole: 'livre', ton: 'violet' });

  function equipePool(ctx) {
    const structure = Hub.relations.structurePool(ctx.db);
    const disponible = structure && ctx.db.disponible('personnes') && ctx.db.disponible('rattachements');
    const membres = new Map();
    if (disponible) {
      Hub.relations.rattachementsPool(ctx.db, structure, Hub.aujourdhuiDate()).forEach((r) => {
        const p = ctx.db.parId('personnes', r.Personne);
        if (!p || p.Archive) return;
        const fiche = membres.get(p.id) || { id: p.id, nom: Hub.relations.nomPersonne(p), fonctions: new Set() };
        if (r.Fonction) fiche.fonctions.add(r.Fonction);
        membres.set(p.id, fiche);
      });
    }
    const tuiles = [...membres.values()].sort((a, b) => Hub.comparerFr(a.nom, b.nom)).map((p) =>
      tuile({ route: `ecosysteme/personne/${p.id}`, titre: p.nom, detail: [...p.fonctions].join(' · '), symbole: 'personne', ton: 'vert' }));
    return html`<section class="wiki-groupe">
      <header class="wiki-groupe-tete"><h3>Équipe du pool</h3>
        ${disponible ? html`<button class="btn primaire" type="button" data-action="ajouter-ingenieur">${icone('plus', 16)} Ajouter au pool</button>` : ''}
      </header>
      ${disponible ? (tuiles.length ? html`<div class="wiki-tuiles">${tuiles}</div>` : vide('Aucun membre rattaché à ce jour.'))
        : vide('Pour afficher l’équipe, rattachez les personnes à une structure unique « Pool d’ingénieurs » dans Grist.')}
    </section>`;
  }

  const titreEditorial = (titre) => Hub.normaliser(titre).replace(/^\d+\s*·\s*/, '');
  const domaines = {
    recherche: { titre: 'Recherche', symbole: 'etincelle', description: 'Chaires, thèses, équipes et productions scientifiques', concepts: ['Chaire', 'Thèse', 'Postdoctorat', 'Équipe scientifique', 'Production scientifique'], pages: ['Recherche', 'Feuille de route scientifique'] },
    formation: { titre: 'Formation', symbole: 'livre', description: 'Parcours, projets étudiants et formation continue', concepts: ['Graduate School', 'Master', 'École d’été', 'Formation continue', 'Projet étudiant'], pages: ['Formation'] },
    innovation: { titre: 'Innovation et partenariats', symbole: 'lien', description: 'Collaborations, transfert et appui du pool d’ingénieurs', concepts: ['Partenariat', 'Dispositif', 'Opportunité', 'Projet collaboratif'], pages: ['Innovation', 'Innovation et partenariats'] },
    evenementiel: { titre: 'Événementiel', symbole: 'bulle', description: 'Événements organisés, participations et retombées', concepts: ['Événement', 'Participation', 'Intervenant', 'Retombée'], pages: ['Événementiel', 'Événements et diffusion'] },
    operations: { titre: 'Opérations', symbole: 'graphe', description: 'Administration, ressources, finances et reporting', concepts: ['Financement', 'Contribution', 'Indicateur', 'Rapport'], pages: ['Opérations'] },
  };
  const transversaux = {
    gouvernance: { titre: 'Gouvernance', symbole: 'institution', description: 'Consortium, établissements et instances', concepts: ['Établissement', 'Consortium', 'Instance de gouvernance', 'Mandat'], pages: ['Gouvernance'] },
    referentiels: { titre: 'Référentiels', symbole: 'reseau', description: 'Personnes, structures, thématiques, projets et documents', pages: ['Référentiels'] },
    ouverture: { titre: 'Europe, international et diffusion', symbole: 'lien', description: 'Coopérations, mobilité et diffusion des connaissances', concepts: ['Coopération', 'Mobilité', 'Ressource de diffusion'], pages: ['Europe, international et diffusion', 'Événements et diffusion'] },
  };
  const rubriques = { ...domaines, ...transversaux };

  const site = 'https://cluster-sequoia.univ-rennes.fr/fr';
  const feuilleRoute = 'https://cluster-sequoia.univ-rennes.fr/sites/cluster-sequoia.univ-rennes.fr/files/medias/files/Cluster%20SequoIA_Scientific%20Roadmap_EN.pdf';
  const pageAxes = site + '/domaines-de-recherche-ia-fondamentale-ia-pour-la-cybersecurite-et-la-defense-ia-pour-lenvironnement';

  // Repères documentaires stables. Les personnes, activités et relations restent dans Grist.
  const axes = [
    { code: 'P1', titre: 'IA fondamentale', ton: 'violet', symbole: 'etincelle',
      resume: 'Construire les bases scientifiques et techniques d’une IA fiable, efficace et explicable.',
      sujets: ['Fondements théoriques de l’apprentissage', 'Hybridation des approches symboliques et statistiques',
        'Évaluation formelle des modèles', 'Architectures efficaces pour l’apprentissage et l’inférence',
        'Interactions entre personnes et systèmes d’IA', 'Acceptabilité, responsabilité, réglementation et éthique'] },
    { code: 'P2', titre: 'IA, cybersécurité et défense', ton: 'bleu', symbole: 'cadenas',
      resume: 'Étudier la sécurité des systèmes d’IA et leur contribution à la protection des infrastructures et de l’information.',
      sujets: ['IA appliquée à la cybersécurité', 'Sécurité des systèmes d’IA', 'Renseignement et sécurité de l’information',
        'Robotique autonome et interaction'] },
    { code: 'P3', titre: 'IA, environnement et océan', ton: 'vert', symbole: 'graphe',
      resume: 'Mieux observer et modéliser les systèmes terrestres et océaniques pour éclairer les défis environnementaux.',
      sujets: ['Modèles d’IA intégrant les lois physiques', 'Observation, télédétection et fusion de données',
        'Jumeaux numériques de l’océan'] },
  ];
  const ressourcesOfficielles = {
    gouvernance: [['Gouvernance publique', `${site}/gouvernance`], ['Consortium et partenaires associés', `${site}/les-partenaires-du-cluster-sequoia`],
      ['Équipe du Cluster', `${site}/lequipe-du-cluster-sequoia`]],
    recherche: [['Chaires en intelligence artificielle', `${site}/chaires-intelligence-artificielle`], ['Laboratoires de recherche', `${site}/laboratoires-de-recherche`],
      ['Publications HAL', `${site}/publications-hal`], ['Feuille de route scientifique (PDF)', feuilleRoute]],
    formation: [['Graduate School et offre de formation', `${site}/graduate-school-ia-notre-offre-de-formation`]],
    innovation: [['Offre de partenariat', `${site}/lia-de-confiance-accelerateur-dinnovation-pour-votre-entreprise`],
      ['Entreprises partenaires', `${site}/les-entreprises-partenaires`], ['Devenir partenaire', `${site}/form/devenir-partenaire`]],
    evenementiel: [['Actualités du Cluster', `${site}/actualites`], ['Agenda public', 'https://openagenda.com/fr/cluster-sequoia']],
    ouverture: [['Stratégie européenne et internationale', `${site}/propos-du-cluster`]],
    opportunites: [['Appels à projets et manifestations d’intérêt', `${site}/aap-et-ami`], ['Recrutements', `${site}/recrutements`]],
  };

  const introductions = {
    recherche: 'Le Cluster soutient des programmes de chaires, de doctorat et de postdoctorat. Il encourage les collaborations entre disciplines et l’accueil de scientifiques internationaux.',
    formation: 'La Graduate School fédère des parcours spécialisés en IA, du master au doctorat. La stratégie associe l’IA à des domaines comme la cybersécurité ou les sciences de l’environnement et mise sur les projets pratiques et la formation continue.',
    innovation: 'Le Cluster aide les acteurs académiques, économiques et publics à qualifier des besoins et à monter des collaborations. Le pool d’ingénieurs contribue au prototypage, au développement et à la diffusion de méthodes, logiciels et données.',
    evenementiel: 'L’agenda rassemble des événements scientifiques, des rencontres partenariales et des formats ouverts au public. Les dates, modalités et inscriptions sont tenues à jour dans l’agenda officiel.',
    ouverture: 'La stratégie internationale soutient la mobilité, les projets transfrontaliers et la participation aux réseaux européens. Elle invite aussi à développer des cursus communs en IA et dans ses domaines d’application.',
  };

  function instancesGouvernance() {
    return html`<article class="page-wiki"><h3>Instances du Cluster</h3><dl>
      <dt>Conseil d’administration</dt><dd>Définit la politique générale et supervise les orientations stratégiques.</dd>
      <dt>Comité exécutif</dt><dd>Réunit la direction et les responsables scientifiques et pédagogiques présentés sur le site du Cluster.</dd>
      <dt>Conseil scientifique international</dt><dd>Des experts externes examinent les réalisations et conseillent le Cluster sur ses orientations à long terme.</dd>
      <dt>Comité pédagogique</dt><dd>Coordonne l’offre de formation, met en œuvre la Graduate School et accompagne le développement du Datalab.</dd>
    </dl></article>`;
  }

  function sources(titre, items) {
    return items?.length ? groupe(titre, items.map(([nom, url]) => html`<a class="wiki-tuile" href="${url}" target="_blank" rel="noopener noreferrer">
      <span class="wiki-tuile-icone">${icone('lien', 20)}</span><span class="wiki-tuile-texte"><strong>${nom}</strong></span>
      <span class="wiki-fleche">${icone('suivant', 16)}</span>
    </a>`)) : '';
  }

  function tuilesAxes() {
    return axes.map((axe) => tuile({ route: `wiki/thematiques/${axe.code}`, titre: axe.titre, symbole: axe.symbole, detail: axe.resume, ton: axe.ton }));
  }

  function presentationCluster() {
    return html`<div class="wiki">${nav(html`<span aria-current="page">À propos du Cluster</span>`)}
      <header class="wiki-entete"><span class="wiki-tuile-icone">${icone('institution', 24)}</span><div>
        <h2>À propos du Cluster</h2><p>SequoIA signifie Sécurité, Confiance, IA. Porté par l’Université de Rennes, le Cluster fédère des acteurs académiques, industriels et institutionnels autour d’une IA qui inspire confiance et contribue à la sécurité des systèmes numériques.</p>
      </div></header>
      <div class="wiki-tuiles wiki-reperes">
        <article class="wiki-entete"><div><h3>France 2030</h3><p>Labellisation IA-Cluster en mai 2024.</p></div></article>
        <article class="wiki-entete"><div><h3>20 M€ sur cinq ans</h3><p>Enveloppe annoncée lors de la labellisation.</p></div></article>
        <article class="wiki-entete"><div><h3>19 membres</h3><p>Consortium réuni pour le lancement officiel, le 28 avril 2025 à Rennes.</p></div></article>
      </div>
      <article class="page-wiki">
        <h2>Une ambition pour la Bretagne et l’Europe</h2>
        <p>Le Cluster s’appuie sur les compétences de ses partenaires en mathématiques, informatique, électronique, sciences humaines et sociales, environnement et océan. Il rapproche ces disciplines pour développer des méthodes d’IA maîtrisées et les confronter à des besoins concrets.</p>
        <p>La stratégie couvre la recherche, la formation et l’innovation. Elle soutient aussi la mobilité, les collaborations européennes et internationales et la diffusion des connaissances.</p>
      </article>
      ${groupe('Recherche, formation et innovation', Object.entries(domaines).slice(0, 3).map(tuileRubrique))}
      ${groupe('Consortium et pilotage', [tuileRubrique(['gouvernance', transversaux.gouvernance])])}
      ${sources('Sources institutionnelles', [
        ['À propos du Cluster', `${site}/propos-du-cluster`],
        ['Lancement officiel du Cluster', `${site}/actualites/lancement-officiel-du-cluster-sequoia-une-dynamique-collective-autour-de-lintelligence`],
        ['Communiqué de labellisation (PDF)', 'https://www.univ-rennes.fr/sites/www.univ-rennes.fr/files/medias/files/CP_SequoIA_220524-VF.pdf'],
      ])}
    </div>`;
  }

  function feuilleDeRoute(ctx, code) {
    const axe = axes.find((a) => a.code === code);
    const titre = axe?.titre || 'Axes scientifiques';
    const sujets = ctx.db.lignes('thematiques').filter((t) => !t.Archive);
    const rang = axe && sujets.find((t) => t.Code === axe.code);
    const ids = new Set(axe ? sujets.filter((t) => (rang && (t.id === rang.id || t.Parent === rang.id))
      || String(t.Code || '').startsWith(axe.code + '.')).map((t) => t.id) : []);
    const projets = ctx.db.lignes('projets').filter((p) => !p.Archive && Array.isArray(p.Thematiques)
      && p.Thematiques.some((id) => ids.has(id)));
    return html`<div class="wiki">${nav(html`${axe ? lien('wiki/thematiques', 'Axes scientifiques') : ''}<span aria-current="page">${titre}</span>`)}
      <header class="wiki-entete"><span class="wiki-tuile-icone">${icone(axe?.symbole || 'etincelle', 24)}</span><div><h2>${titre}</h2>
        <p>${axe?.resume || 'La feuille de route associe un pilier fondamental à deux domaines d’application. Leurs travaux se rejoignent autour de la confiance et de la sécurité dans et par les systèmes numériques.'}</p>
      </div></header>
      ${axe ? html`<section class="page-wiki"><h3>Thèmes de la feuille de route</h3><ul class="liste-simple">
        ${axe.sujets.map((sujet) => html`<li>${sujet}</li>`)}
      </ul></section>` : groupe('Les trois piliers', tuilesAxes())}
      ${axe && projets.length ? groupe('Projets associés dans Grist', projets.map((p) => tuile({
        route: `projets/projet/${p.id}`, titre: p.Titre, symbole: 'coche', ton: 'vert',
      }))) : ''}
      ${sources('Sources scientifiques', [['Domaines de recherche du Cluster', pageAxes], ['Feuille de route scientifique (PDF)', feuilleRoute]])}
    </div>`;
  }

  function tuileRubrique([cle, r]) {
    return tuile({ route: `wiki/${cle}`, titre: r.titre, symbole: r.symbole, detail: r.description, ton: 'violet' });
  }

  function reperes(concepts) {
    return concepts?.length ? html`<section class="wiki-groupe"><h3>Concepts du domaine</h3>
      <ul class="wiki-concepts">${concepts.map((nom) => html`<li>${nom}</li>`)}</ul>
    </section>` : '';
  }

  function consortium(ctx) {
    const date = Hub.aujourdhuiDate();
    const cluster = ctx.db.lignes('structures').filter((s) => !s.Archive
      && ['sequoia', 'cluster sequoia'].includes(Hub.normaliser(s.Nom)));
    const ids = new Set(ctx.db.lignes('relationsStructures').filter((r) =>
      cluster.length === 1 && r.Structure_cible === cluster[0].id && !r.Archive
      && Hub.normaliser(r.Type_relation) === 'membre du consortium'
      && (!r.Date_debut || r.Date_debut <= date) && (!r.Date_fin || r.Date_fin >= date)
    ).map((r) => r.Structure_source));
    const membres = ctx.db.lignes('structures').filter((s) => ids.has(s.id) && !s.Archive)
      .sort((a, b) => Hub.comparerFr(a.Nom, b.Nom));
    return groupe('Membres du consortium', membres.map((s) => tuile({
      route: `ecosysteme/structure/${s.id}`, titre: s.Nom, symbole: 'institution', detail: s.Nature, ton: 'bleu', structure: s,
    })), 'Aucun membre du consortium n’est encore relié au Cluster dans Grist.');
  }

  function chaires(ctx, missions) {
    const estChaire = (v) => /^chaires?(?:$|[ -])/.test(Hub.normaliser(v));
    const missionsChaires = new Set(missions.filter((m) => estChaire(m.Nom)).map((m) => m.id));
    const dispositifsChaires = new Set(ctx.db.lignes('dispositifs').filter((d) => !d.Archive && estChaire(d.Nom)).map((d) => d.id));
    const projets = ctx.db.lignes('projets').filter((p) => !p.Archive && !Hub.domaines.industrielle(ctx,p) && (estChaire(p.Type)
      || missionsChaires.has(p.Sous_mission) || (p.Dispositifs || []).some((id) => dispositifsChaires.has(id))))
      .sort((a, b) => Hub.comparerFr(a.Titre, b.Titre));
    const parties = ctx.rel.index().partiesParProjet;
    const date = Hub.aujourdhuiDate();

    return html`<section class="wiki-groupe"><h3>Chaires</h3>
      ${projets.length ? html`<div class="wiki-tuiles">${projets.map((p) => {
        const chercheurs = (parties.get(p.id) || []).filter((r) => r.Personne && !r.Archive
          && (!r.Date_debut || r.Date_debut <= date) && (!r.Date_fin || r.Date_fin >= date))
          .map((r) => ({ personne: ctx.db.parId('personnes', r.Personne), role: r.Role }))
          .filter(({ personne }) => personne && !personne.Archive);
        return html`<article class="wiki-dossier">${tuile({
          route: `projets/projet/${p.id}`, titre: p.Titre || 'Sans titre', symbole: 'etincelle', ton: 'violet', detail: p.Statut ? badgeStatut(p.Statut) : '',
        })}
          ${chercheurs.length ? html`<ul class="liste-simple wiki-dossier-personnes">${chercheurs.map(({ personne, role }) =>
            html`<li>${icone('personne', 16)} <span>${lien(`ecosysteme/personne/${personne.id}`, Hub.relations.nomPersonne(personne))}
              ${role ? html`<small>${role}</small>` : ''}</span></li>`)}</ul>` : ''}
        </article>`;
      })}</div>` : vide('Aucun projet de chaire n’est encore qualifié dans Grist.')}
    </section>`;
  }

  function donneesRubrique(nom, ctx, missions) {
    if (nom === 'gouvernance') return html`${instancesGouvernance()}${consortium(ctx)}`;
    if (nom === 'recherche') return html`
      ${groupe('Feuille de route', [tuile({ route: 'wiki/thematiques', titre: 'Piliers scientifiques', symbole: 'etincelle', ton: 'violet' })])}
      ${chaires(ctx, missions)}`;
    if (nom === 'innovation') return groupe('Dispositifs et équipes', [
      tuile({ route: 'wiki/pool', titre: 'Pool d’ingénieurs', symbole: 'personne', detail: 'Équipe, projets accompagnés et documentation', ton: 'vert' }),
    ]);
    if (nom === 'referentiels') return groupe('Fiches et référentiels', [
      tuile({ route: 'ecosysteme/personnes', titre: 'Personnes', symbole: 'personne', ton: 'vert' }),
      tuile({ route: 'ecosysteme/structures', titre: 'Structures', symbole: 'institution' }),
      tuile({ route: 'projets', titre: 'Projets et opportunités', symbole: 'cible', ton: 'violet' }),
      tuile({ route: 'wiki/thematiques', titre: 'Thématiques scientifiques', symbole: 'etincelle', ton: 'violet' }),
      tuile({ route: 'wiki/documents', titre: 'Pages et documents du Wiki', symbole: 'livre' }),
    ]);
    return '';
  }

  function projetsDuDomaine(ctx, cle) {
    const noms = rubriques[cle].pages.map(titreEditorial);
    const ids = new Set(ctx.db.lignes('domaines').filter((d) => !d.Archive && d.Actif !== false
      && noms.includes(titreEditorial(d.Nom))).map((d) => d.id));
    if (!ids.size) return '';
    const projets = ctx.db.lignes('projets').filter((p) => !p.Archive && Array.isArray(p.Domaines)
      && p.Domaines.some((id) => ids.has(id)));
    return groupe('Projets du domaine', projets.map((p) => tuile({ route: `projets/projet/${p.id}`,
      titre: p.Titre, symbole: 'coche', ton: 'vert' })), 'Aucun projet rattaché à ce domaine.');
  }

  function fichesLiees(ctx, page) {
    const references = (champ, table, titre, symbole, prefixe, ton = 'bleu') =>
      (Array.isArray(page[champ]) ? page[champ] : []).map((id) => ctx.db.parId(table, id))
        .filter((r) => r && !r.Archive)
        .map((r) => tuile({ route: `${prefixe}/${r.id}`, titre: titre(r), symbole, ton, structure: table === 'structures' ? r : undefined }));
    const tuiles = [
      ...references('Structures', 'structures', (s) => s.Nom, 'institution', 'ecosysteme/structure'),
      ...references('Personnes', 'personnes', Hub.relations.nomPersonne, 'personne', 'ecosysteme/personne', 'vert'),
      ...references('Projets', 'projets', (p) => p.Titre, 'coche', 'projets/projet', 'violet'),
      ...references('Opportunites', 'opportunites', (o) => o.Titre, 'cible', 'projets/opportunite'),
    ];
    return tuiles.length ? groupe('Fiches liées', tuiles) : '';
  }

  Hub.vues.wiki = {
    equipePool, id: 'wiki', titre: 'Wiki du cluster', icone: 'livre',
    rendre(ctx, params) {
      const missions = ctx.db.lignes('missions').filter((m) => !m.Archive && m.Actif !== false)
        .slice().sort((a, b) => Hub.comparerFr(libelleMission(a), libelleMission(b)));
      const parId = new Map(missions.map((m) => [m.id, m]));
      const enfants = (m) => missions.filter((s) => s.Niveau !== 1 && s.Parent === m.id && s.id !== m.id);
      const pages = ctx.db.lignes('documents').filter((d) => d.Type === 'Page wiki' && !d.Archive)
        .slice().sort((a, b) => Hub.comparerFr(a.Titre, b.Titre));
      const liensPages = (ids) => pages.filter((p) => Array.isArray(p.Missions) && p.Missions.some((id) => ids.has(id)));
      if (params[0] === 'pool') {
        const pool = missions.find((m) => Hub.relations.estPool(m.Nom));
        const poolPages = pages.filter((p) => Hub.relations.estPool(titreEditorial(p.Titre)));
        const poolProjets = pool ? ctx.db.lignes('projets').filter((p) => !p.Archive && p.Sous_mission === pool.id) : [];
        return html`<div class="wiki">${nav(html`${lien('wiki/innovation', 'Innovation et partenariats')}<span aria-current="page">Pool d’ingénieurs</span>`)}
          <header class="wiki-entete"><span class="wiki-tuile-icone">${icone('personne', 24)}</span><div><h2>Pool d’ingénieurs</h2></div></header>
          ${equipePool(ctx)}
          ${groupe('Projets accompagnés', poolProjets.map((p) => tuile({ route: `projets/projet/${p.id}`, titre: p.Titre, symbole: 'coche', ton: 'vert' })), 'Aucun projet rattaché au pool.')}
          ${groupe('Documentation', poolPages.map(tuilePage), 'Aucune page de référence rattachée.')}
        </div>`;
      }
      if (params[0] === 'presentation') return presentationCluster();
      if (params[0] === 'thematiques') return feuilleDeRoute(ctx, params[1]);
      if (params[0] === 'opportunites') return html`<div class="wiki">${nav(html`<span aria-current="page">Opportunités publiques</span>`)}
        <header class="wiki-entete"><span class="wiki-tuile-icone">${icone('cible', 24)}</span><div><h2>Opportunités publiques</h2>
          <p>Les calendriers et conditions de candidature sont accessibles sur le site du Cluster.</p></div></header>
        ${sources('Appels et recrutements', ressourcesOfficielles.opportunites)}
      </div>`;
      if (params[0] === 'documents') return html`<div class="wiki">${nav(html`${lien('wiki/referentiels', 'Référentiels')}<span aria-current="page">Pages du Wiki</span>`)}
        ${groupe('Pages du Wiki', pages.map(tuilePage), 'Aucune page wiki pour le moment.')}
      </div>`;
      const rubrique = Object.hasOwn(rubriques, params[0]) ? params[0] : null;
      if (rubrique) {
        const r = rubriques[rubrique];
        return html`<div class="wiki">${nav(html`<span aria-current="page">${r.titre}</span>`)}
          <header class="wiki-entete"><span class="wiki-tuile-icone">${icone(r.symbole, 24)}</span>
            <div><h2>${r.titre}</h2><p>${introductions[rubrique] || r.description}</p></div>
          </header>
          ${reperes(r.concepts)}
          ${donneesRubrique(rubrique, ctx, missions)}
          ${projetsDuDomaine(ctx, rubrique)}
          ${sources('Sur le site du Cluster', ressourcesOfficielles[rubrique])}
          ${groupe('Documentation', pages.filter((p) => r.pages.some((nom) => titreEditorial(p.Titre) === titreEditorial(nom))).map(tuilePage), 'Aucune page de référence rattachée.')}
        </div>`;
      }
      const mission = params[0] === 'mission' ? parId.get(Number(params[1])) : null;
      const page = params[0] !== 'mission' ? pages.find((p) => p.id === Number(params[0])) : null;

      if (page) {
        const rubriquePage = Object.keys(rubriques).find((cle) => titreEditorial(page.Titre) === titreEditorial(rubriques[cle].titre));
        const version = versionCourante(ctx, page);
        const rattachements = Array.isArray(page.Missions) ? page.Missions.map((id) => parId.get(id)).filter(Boolean) : [];
        return html`<div class="wiki">${nav(html`<span aria-current="page">${page.Titre}</span>`)}
          <article class="page-wiki"><h2>${page.Titre}</h2>
            <p class="meta">${version ? `Version ${version.Version} publiée le ${Hub.formatDate(version.Date_version, { utc: false })}` : 'Aucune version publiée'}</p>
            ${version && version.Contenu_markdown ? html`<div class="texte">${Hub.ui.brut(Hub.markdown.rendreMarkdown(version.Contenu_markdown))}</div>` : vide('Cette page n’a pas encore de contenu publié.')}
          </article>
          ${rubriquePage ? donneesRubrique(rubriquePage, ctx, missions) : ''}
          ${fichesLiees(ctx, page)}
          ${(Hub.relations.estPool(page.Titre.replace(/^\d+\s*·\s*/, '')) || rattachements.some((m) => Hub.relations.estPool(m.Nom))) ? equipePool(ctx) : ''}

        </div>`;
      }

      if (mission) {
        const sousMissions = enfants(mission);
        const ids = new Set([mission.id, ...sousMissions.map((m) => m.id)]);
        const parent = mission.Niveau !== 1 && parId.get(mission.Parent);
        const rattaches = (table) => ctx.db.lignes(table).filter((r) => !r.Archive && ids.has(r.Sous_mission || r.Mission))
          .slice().sort((a, b) => Hub.comparerFr(a.Titre, b.Titre));
        const tuileDossier = (r, type, symbole, ton) => tuile({
          route: `projets/${type}/${r.id}`, titre: r.Titre || 'Sans titre', symbole, ton, detail: badgeStatut(r.Statut),
        });
        return html`<div class="wiki">${nav(html`${parent ? lien(routeMission(parent), libelleMission(parent)) : ''}<span aria-current="page">${libelleMission(mission)}</span>`)}
          <header class="wiki-entete"><span class="wiki-tuile-icone">${icone(parent ? 'cible' : 'reseau', 24)}</span>
            <div><h2>${libelleMission(mission)}</h2>${mission.Description ? html`<p>${mission.Description}</p>` : ''}</div>
          </header>
          ${Hub.relations.estPool(mission.Nom) ? equipePool(ctx) : ''}
          ${sousMissions.length ? groupe('Sous-missions', sousMissions.map((m) => tuile({ route: routeMission(m), titre: libelleMission(m), symbole: 'cible', detail: m.Description }))) : ''}
          ${groupe('Projets', rattaches('projets').map((p) => tuileDossier(p, 'projet', 'coche', 'vert')), 'Aucun projet rattaché.')}
          ${groupe('Opportunités', rattaches('opportunites').map((o) => tuileDossier(o, 'opportunite', 'cible', 'bleu')), 'Aucune opportunité rattachée.')}
          ${groupe('Pages du Wiki', liensPages(ids).map(tuilePage), 'Aucune page rattachée.')}
        </div>`;
      }

      return html`<div class="wiki">
        <header class="wiki-entete wiki-presentation"><span class="wiki-tuile-icone">${icone('institution', 24)}</span>
          <div><h2>Documentation du Cluster</h2>
            <p>Le Cluster SequoIA réunit en Bretagne des établissements de recherche et d’enseignement et des partenaires socio-économiques. Porté par l’Université de Rennes dans le cadre de France 2030, il développe la recherche, la formation et l’innovation en IA autour de la confiance et de la sécurité.</p>
            ${lien('wiki/presentation', html`À propos du Cluster ${icone('suivant', 15)}`)}
          </div>
        </header>
        ${groupe('Axes scientifiques', tuilesAxes())}
        ${params.length ? vide('Cette page n’est plus disponible.') : ''}
        ${groupe('Domaines du Cluster', Object.entries(domaines).map(tuileRubrique))}
        ${groupe('Dimensions transversales', Object.entries(transversaux).map(tuileRubrique))}
        ${groupe('Actualités et opportunités', [
          tuile({ route: 'wiki/evenementiel', titre: 'Actualités et événements', symbole: 'bulle' }),
          tuile({ route: 'wiki/opportunites', titre: 'Appels et recrutements', symbole: 'cible' }),
        ])}
      </div>`;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
