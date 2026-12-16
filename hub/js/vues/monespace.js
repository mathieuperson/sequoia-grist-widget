// Espace « Mon espace » : le pilotage opérationnel du jour. Ce qui est à
// faire, ce qui coince, qui relancer, ce qui s'est passé récemment.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, lien, vide, section, kpi, etiquettes, badgeStatut, icone } = Hub.ui;
  Hub.vues = Hub.vues || {};

  function bonjour(now) {
    const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: Hub.FUSEAU, hour: '2-digit', hourCycle: 'h23' }).format(new Date(now * 1000)));
    return h < 18 ? 'Bonjour' : 'Bonsoir';
  }
  function dateLongue(now) {
    return new Intl.DateTimeFormat('fr-FR', { timeZone: Hub.FUSEAU, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(now * 1000));
  }

  // File « ce qui coince » : opportunités et projets actifs, par urgence.
  function fileUrgences(ctx) {
    const out = [];
    ctx.db.lignes('opportunites').filter(Hub.metier.opportuniteActive).forEach((o) => {
      const e = Hub.metier.etatsOpportunite(ctx.rel.ficheOpportunite(o.id), ctx.now);
      if (e.urgence > 0) out.push({ type: 'opportunite', r: o, e, route: `projets/opportunite/${o.id}` });
    });
    ctx.db.lignes('projets').filter(Hub.metier.projetActif).forEach((p) => {
      const e = Hub.metier.etatsProjet(ctx.rel.ficheProjet(p.id), ctx.now);
      if (e.urgence > 0) out.push({ type: 'projet', r: p, e, route: `projets/projet/${p.id}` });
    });
    return out.sort((a, b) => b.e.urgence - a.e.urgence || Hub.metier.rangPriorite(a.r.Priorite) - Hub.metier.rangPriorite(b.r.Priorite));
  }

  // ---- Listes de « Mon espace » : une seule source pour la tuile et sa liste ----
  // Chaque tuile affiche items.length et ouvre monespace/liste/<clé>, qui rend
  // exactement ces items : le chiffre et la liste ne peuvent pas diverger.
  function listesMonEspace(ctx) {
    const g = Hub.metier.grouperTaches(ctx.db.lignes('taches').filter((t) => !t.Archive), ctx.now);
    const urgences = fileUrgences(ctx);
    const S = Hub.metier.SEUILS;
    return {
      retard: { titre: 'Tâches en retard', court: 'en retard', type: 'taches', items: g.retard,
        description: 'Tâches ouvertes dont l’échéance est dépassée, les plus anciennes d’abord.', vide: 'Aucune tâche en retard.' },
      aujourdhui: { titre: 'Tâches du jour', court: "aujourd'hui", type: 'taches', items: g.aujourdhui,
        description: 'Tâches ouvertes à échéance aujourd’hui.', vide: 'Rien à échéance aujourd’hui.' },
      semaine: { titre: 'Tâches des 7 prochains jours', court: '7 prochains jours', retour: 'Tâches à 7 jours', type: 'taches', items: g.semaine,
        description: 'Tâches ouvertes à échéance de demain à J+7.', vide: 'Rien d’ici 7 jours.' },
      critiques: { titre: 'Dossiers qui coincent', court: 'dossiers qui coincent', type: 'dossiers', items: urgences.filter((u) => u.e.gravite === 'critique'),
        description: 'Opportunités et projets actifs bloqués (tâche « En attente ») ou dont l’échéance est dépassée, les plus urgents d’abord.', vide: 'Aucun dossier bloqué ni en retard.' },
      surveiller: { titre: 'Dossiers à surveiller', court: 'à surveiller', type: 'dossiers', items: urgences.filter((u) => u.e.gravite === 'surveiller'),
        description: `Dossiers actifs sans urgence : sans prochaine action, sans échange depuis plus de ${S.froid} jours, à la même étape depuis plus de ${S.stagne} jours ou dont la date de revue est passée.`, vide: 'Rien à surveiller.' },
      statuts: { titre: 'Statuts à fixer', court: 'statuts à fixer', type: 'statuts', items: ctx.db.lignes('opportunites').filter((o) => !o.Archive && !o.Statut),
        description: 'Opportunités reprises sans statut du modèle V1 : à qualifier (aucun projet n’est créé automatiquement).', vide: 'Toutes les opportunités ont un statut.' },
      relances: { titre: 'Partenaires à relancer', court: 'partenaires à relancer', type: 'relances',
        items: Hub.metier.relances(ctx.db.lignes('opportunites'), ctx.rel.partenairesOpportunite, ctx.rel.dernierEchangeStructure, ctx.now),
        description: `Partenaires d’opportunités actives sans échange depuis plus de ${S.relance} jours.`, vide: 'Tous les partenaires actifs ont été contactés récemment.' },
    };
  }

  // ---- Rendu commun des listes (Mon espace, Indicateurs) : une ligne <li> par élément ----
  const pluriel = (n, s, p) => `${n} ${n > 1 ? p || s + 's' : s}`;
  // « + Tâche » et « Interaction » sur une ligne : on traite la liste sans ouvrir
  // chaque fiche. Les boutons ouvrent les formulaires existants, préremplis
  // (rien n'est écrit sans validation du formulaire).
  const attributs = (a) => Hub.ui.brut(Object.entries(a).filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => ` ${k}="${Hub.echapper(v)}"`).join(''));
  function actionsLigne(cible, nom) {
    return html`<span class="ligne-actions"><button type="button" class="btn petit discret" data-action="tache"${attributs(cible)} aria-label="Nouvelle tâche · ${nom}" title="Nouvelle tâche · ${nom}">${icone('plus', 14)} Tâche</button><button type="button" class="btn petit discret" data-action="interaction"${attributs(cible)} aria-label="Nouvelle interaction · ${nom}" title="Nouvelle interaction · ${nom}">${icone('bulle', 14)} Interaction</button></span>`;
  }
  // Un seul partenaire : il est prérempli aussi ; plusieurs, on laisse choisir.
  const partenaireUnique = (ctx, oid) => { const p = ctx.rel.partenairesOpportunite(oid); return p.length === 1 ? p[0].id : null; };
  const LIGNES = {
    taches: (ctx, t) => Hub.vues.outilsTaches.ligneTache(ctx, t),
    // Ce qui bloque d'abord (la tâche « En attente »), sinon la prochaine action :
    // la première chose à savoir, ouverte en édition d'un clic.
    dossiers: (ctx, u) => {
      const tache = (t) => html`<button type="button" class="lien-bouton" data-action="tache" data-id="${t.id}">${t.Titre || 'Sans titre'}</button>`;
      const suite = u.e.bloque ? html`bloqué par : ${tache(u.e.bloque)}` : u.e.prochaine ? html`prochaine action : ${tache(u.e.prochaine)}` : 'aucune action ouverte';
      const cible = u.type === 'projet' ? { 'data-projet': u.r.id } : { 'data-opportunite': u.r.id, 'data-structure': partenaireUnique(ctx, u.r.id) };
      return html`<li class="ligne-actionnable">${lien(u.route, u.r.Titre || 'Sans titre')} ${etiquettes(u.e)}<span class="meta">${u.type === 'projet' ? 'Projet' : 'Opportunité'} · ${suite}</span>${actionsLigne(cible, u.r.Titre || 'Sans titre')}</li>`;
    },
    statuts: (ctx, o) => html`<li>${lien(`projets/opportunite/${o.id}`, o.Titre || 'Sans titre')} <button type="button" class="btn petit" data-action="statut-opportunite" data-id="${o.id}">Fixer le statut</button></li>`,
    relances: (ctx, r) => html`<li class="ligne-actionnable">${lien(`ecosysteme/structure/${r.structure.id}`, r.structure.Nom)}<span class="meta">${r.jours === null ? 'aucun échange enregistré' : `dernier échange il y a ${r.jours} j`} · ${r.opportunites.map((o, i) => html`${i ? ', ' : ''}${lien(`projets/opportunite/${o.id}`, o.Titre || 'Sans titre', 'lien discret')}`)}</span>${actionsLigne({ 'data-structure': r.structure.id, 'data-opportunite': r.opportunites.length === 1 ? r.opportunites[0].id : null }, r.structure.Nom || 'Sans nom')}</li>`,
    opportunites: (ctx, o) => {
      // Valeurs échappées par le gabarit : les noms de partenaires viennent de Grist.
      const meta = [ctx.rel.partenairesOpportunite(o.id).map((s) => s.Sigle || s.Nom).join(', '), Hub.ui.montant(o)].filter((x) => String(x));
      return html`<li>${lien(`projets/opportunite/${o.id}`, o.Titre || 'Sans titre')} ${badgeStatut(o.Statut)}<span class="meta">${meta.map((x, i) => html`${i ? ' · ' : ''}${x}`)}</span></li>`;
    },
    projets: (ctx, p) => html`<li>${lien(`projets/projet/${p.id}`, p.Titre || 'Sans titre')} ${badgeStatut(p.Statut)}${p.Type ? html`<span class="meta">${p.Type}</span>` : ''}</li>`,
    interactions: (ctx, i) => html`<li>${lien(`interactions/${i.id}`, i.Objet || 'Sans objet')}<span class="meta">${Hub.formatDate(i.Date, { utc: false })} · ${i.Type || '—'}</span></li>`,
    structures: (ctx, x) => html`<li>${lien(`ecosysteme/structure/${x.structure.id}`, x.structure.Nom || 'Sans nom')}<span class="meta">${pluriel(x.echanges, 'échange')} sur la période · dernier le ${Hub.formatDate(x.dernier, { utc: false })}</span></li>`,
  };
  function rendreItems(ctx, liste, cle) {
    const ligne = LIGNES[liste.type];
    if (!liste.items.length) return vide(liste.vide || 'Aucun élément.');
    return html`<ul class="${liste.type === 'taches' ? 'taches' : 'liste-simple'}" data-liste="${cle}">${liste.items.map((x) => ligne(ctx, x))}</ul>`;
  }
  // Page d'une liste : fil d'Ariane vers l'écran d'origine, titre explicite
  // avec le nombre (le même que la tuile), critère en clair, puis la liste.
  function pageListe(ctx, { etapes, cle, liste, complement }) {
    return html`${Hub.ui.ariane(etapes, liste.titre)}
      <header class="liste-tete" data-titre-vue="${liste.titre}"${liste.retour ? html` data-titre-court="${liste.retour}"` : ''}><h2>${liste.titre} <span class="compte">${liste.items.length}</span></h2>
        ${liste.description ? html`<p class="sous-titre">${liste.description}</p>` : ''}${complement || ''}</header>
      <section class="bloc liste-page"><div class="bloc-corps">${rendreItems(ctx, liste, cle)}</div></section>`;
  }

  // Tuiles groupées par famille (comme aux Indicateurs) : une famille ne se
  // coupe jamais en deux rangées, quelle que soit la largeur.
  const FAMILLES = [
    ['taches', 'Tâches', ['retard', 'aujourdhui', 'semaine']],
    ['dossiers', 'Dossiers', ['critiques', 'surveiller', 'statuts']],
    ['partenaires', 'Partenaires', ['relances']],
  ];
  Hub.vues.monespace = {
    id: 'monespace', titre: 'Mon espace', icone: 'maison',
    rendre(ctx, params) {
      const L = listesMonEspace(ctx);
      if (params[0] === 'liste') {
        const liste = L[params[1]];
        if (!liste) return html`${Hub.ui.ariane([['monespace', 'Mon espace']], 'Liste introuvable')}${vide('Cette liste n’existe pas.')}`;
        return pageListe(ctx, { etapes: [['monespace', 'Mon espace']], cle: params[1], liste });
      }
      const { ligneTache } = Hub.vues.outilsTaches;
      const g = Hub.metier.grouperTaches(ctx.db.lignes('taches').filter((t) => !t.Archive), ctx.now);
      const recentes = ctx.db.lignes('interactions').filter((i) => typeof i.Date === 'number' && i.Date <= ctx.now).sort((a, b) => b.Date - a.Date).slice(0, 6);
      const prochainesEcheances = ctx.db.lignes('interactions').filter((i) => Hub.joursJusqua(i.Prochaine_echeance, ctx.now) !== null && Hub.joursJusqua(i.Prochaine_echeance, ctx.now) >= 0).sort((a, b) => a.Prochaine_echeance - b.Prochaine_echeance).slice(0, 5);
      const n = (cle) => L[cle].items.length;

      const resume = [];
      if (n('retard')) resume.push(`${n('retard')} tâche${n('retard') > 1 ? 's' : ''} en retard`);
      if (n('aujourdhui')) resume.push(`${n('aujourdhui')} pour aujourd'hui`);
      if (n('critiques')) resume.push(`${n('critiques')} dossier${n('critiques') > 1 ? 's' : ''} à débloquer`);
      // Tuiles : le critique en couleur, le reste neutre. Chaque tuile ouvre sa liste exacte.
      const tons = { retard: 'alerte', critiques: 'alerte', statuts: 'attention' };
      const tuile = (cle) => kpi(n(cle), L[cle].court, { ton: n(cle) && tons[cle] ? tons[cle] : '', route: 'monespace/liste/' + cle });

      const aFaire = [...g.retard, ...g.aujourdhui, ...g.semaine];
      const ligneDossier = (u) => LIGNES.dossiers(ctx, u);
      const critiques = L.critiques.items, surveiller = L.surveiller.items;
      return html`
        <div class="accueil">
          <div><h2>${bonjour(ctx.now)}</h2><p class="sous-titre">${dateLongue(ctx.now)}${resume.length ? html` · ${resume.join(', ')}` : ' · rien d’urgent'}</p></div>
          <div class="accueil-actions">
            <button type="button" class="btn" data-action="interaction">${icone('bulle', 16)} Interaction</button>
            <button type="button" class="btn primaire" data-action="tache">${icone('plus', 16)} Tâche</button>
          </div>
        </div>
        <div class="me-familles">${FAMILLES.map(([id, titre, cles]) => html`<section class="me-famille" aria-labelledby="me-${id}"><h3 class="ind-groupe" id="me-${id}">${titre}</h3><div class="kpis me-tuiles">${cles.map(tuile)}</div></section>`)}</div>
        <div class="grille-2">
          <div>
            ${section('À faire', html`${Hub.vues.outilsTaches.saisieRapide()}${aFaire.length ? html`<ul class="taches">${aFaire.map((t) => ligneTache(ctx, t))}</ul>` : vide('Rien à faire dans les 7 prochains jours.')}
              ${g.sansEcheance.length ? html`<h4 class="sous-bloc">Sans échéance <span class="compte">${g.sansEcheance.length}</span></h4><ul class="taches">${g.sansEcheance.slice(0, 6).map((t) => ligneTache(ctx, t))}</ul>${g.sansEcheance.length > 6 ? html`<p class="meta">${lien('taches', `et ${g.sansEcheance.length - 6} autres`)}</p>` : ''}` : ''}`, { nombre: aFaire.length, actions: lien('taches', 'Toutes les tâches') })}
            ${section('Dernières interactions', recentes.length ? html`<ul class="liste-simple">${recentes.map((i) => LIGNES.interactions(ctx, i))}</ul>` : vide('Aucune interaction.'), { actions: lien('interactions', 'Journal') })}
          </div>
          <div>
            ${section('Ce qui coince', html`${critiques.length ? html`<ul class="liste-simple">${critiques.slice(0, 8).map(ligneDossier)}</ul>${critiques.length > 8 ? html`<p class="meta">${lien('monespace/liste/critiques', `et ${critiques.length - 8} autres`)}</p>` : ''}` : vide('Aucun dossier bloqué ni en retard.')}
              ${surveiller.length ? html`<details class="a-surveiller"><summary>À surveiller <span class="compte">${surveiller.length}</span> <small>sans urgence</small></summary>
                <ul class="liste-simple">${surveiller.slice(0, 8).map(ligneDossier)}</ul>${lien('monespace/liste/surveiller', surveiller.length > 8 ? `Voir les ${surveiller.length} dossiers` : 'Ouvrir la liste')}</details>` : ''}`,
              { nombre: critiques.length, actions: critiques.length ? lien('monespace/liste/critiques', 'Ouvrir la liste') : '' })}
            ${n('statuts') ? section('Statuts à fixer', html`<p class="aide">${L.statuts.description}</p><ul class="liste-simple">${L.statuts.items.map((o) => LIGNES.statuts(ctx, o))}</ul>`, { nombre: n('statuts'), classe: 'bloc-attention' }) : ''}
            ${section('Relances', n('relances') ? html`<ul class="liste-simple">${L.relances.items.slice(0, 8).map((r) => LIGNES.relances(ctx, r))}</ul>` : vide(L.relances.vide), { nombre: n('relances'), actions: n('relances') > 8 ? lien('monespace/liste/relances', 'Toute la liste') : '' })}
            ${prochainesEcheances.length ? section('Échéances annoncées en réunion', html`<ul class="liste-simple">${prochainesEcheances.map((i) => html`<li>${lien(`interactions/${i.id}`, i.Objet || 'Sans objet')}<span class="meta">${Hub.formatDate(i.Prochaine_echeance)} · ${Hub.formatJourRelatif(i.Prochaine_echeance, ctx.now)}</span></li>`)}</ul>`) : ''}
          </div>
        </div>`;
    },
    apres(el, ctx, params) { if (!params || params[0] !== 'liste') Hub.vues.outilsTaches.activerSaisieRapide(el, ctx); },
  };
  Hub.vues.outilsListes = { listesMonEspace, rendreItems, pageListe, LIGNES };
  Hub.vues.fileUrgences = fileUrgences;
  Hub.vues.badgeStatut = badgeStatut;
})(typeof window !== 'undefined' ? window : globalThis);
