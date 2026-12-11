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

  Hub.vues.monespace = {
    id: 'monespace', titre: 'Mon espace', icone: 'maison',
    rendre(ctx) {
      const { ligneTache } = Hub.vues.outilsTaches;
      const taches = ctx.db.lignes('taches').filter((t) => !t.Archive);
      const g = Hub.metier.grouperTaches(taches, ctx.now);
      const urgences = fileUrgences(ctx);
      const aFixer = ctx.db.lignes('opportunites').filter((o) => !o.Statut);
      const relances = Hub.metier.relances(ctx.db.lignes('opportunites'), ctx.rel.partenairesOpportunite, ctx.rel.dernierEchangeStructure, ctx.now);
      const recentes = ctx.db.lignes('interactions').filter((i) => typeof i.Date === 'number' && i.Date <= ctx.now).sort((a, b) => b.Date - a.Date).slice(0, 6);
      const prochainesEcheances = ctx.db.lignes('interactions').filter((i) => Hub.joursJusqua(i.Prochaine_echeance, ctx.now) !== null && Hub.joursJusqua(i.Prochaine_echeance, ctx.now) >= 0).sort((a, b) => a.Prochaine_echeance - b.Prochaine_echeance).slice(0, 5);

      const resume = [];
      if (g.retard.length) resume.push(`${g.retard.length} tâche${g.retard.length > 1 ? 's' : ''} en retard`);
      if (g.aujourdhui.length) resume.push(`${g.aujourdhui.length} pour aujourd'hui`);
      if (urgences.length) resume.push(`${urgences.length} dossier${urgences.length > 1 ? 's' : ''} à débloquer`);

      const aFaire = [...g.retard, ...g.aujourdhui, ...g.semaine];
      return html`
        <div class="accueil">
          <div><h2>${bonjour(ctx.now)}</h2><p class="sous-titre">${dateLongue(ctx.now)}${resume.length ? html` · ${resume.join(', ')}` : ' · rien d’urgent'}</p></div>
          <div class="accueil-actions">
            <button type="button" class="btn" data-action="interaction">${icone('bulle', 16)} Interaction</button>
            <button type="button" class="btn primaire" data-action="tache">${icone('plus', 16)} Tâche</button>
          </div>
        </div>
        <div class="kpis">
          ${kpi(g.retard.length, 'en retard', { ton: g.retard.length ? 'alerte' : '', route: 'taches' })}
          ${kpi(g.aujourdhui.length, "aujourd'hui", { route: 'taches' })}
          ${kpi(g.semaine.length, '7 prochains jours', { route: 'taches' })}
          ${kpi(urgences.length, 'dossiers qui coincent', { ton: urgences.length ? 'attention' : '', route: 'projets' })}
          ${kpi(aFixer.length, 'statuts à fixer', { ton: aFixer.length ? 'attention' : '', route: 'projets' })}
          ${kpi(relances.length, 'partenaires à relancer', { route: 'ecosysteme' })}
        </div>
        <div class="grille-2">
          <div>
            ${section('À faire', html`${Hub.vues.outilsTaches.saisieRapide()}${aFaire.length ? html`<ul class="taches">${aFaire.map((t) => ligneTache(ctx, t))}</ul>` : vide('Rien à faire dans les 7 prochains jours.')}
              ${g.sansEcheance.length ? html`<h4 class="sous-bloc">Sans échéance <span class="compte">${g.sansEcheance.length}</span></h4><ul class="taches">${g.sansEcheance.slice(0, 6).map((t) => ligneTache(ctx, t))}</ul>${g.sansEcheance.length > 6 ? html`<p class="meta">${lien('taches', `et ${g.sansEcheance.length - 6} autres`)}</p>` : ''}` : ''}`, { nombre: aFaire.length, actions: lien('taches', 'Toutes les tâches') })}
            ${section('Dernières interactions', recentes.length ? html`<ul class="liste-simple">${recentes.map((i) => html`<li>${lien(`interactions/${i.id}`, i.Objet || 'Sans objet')}<span class="meta">${Hub.formatDate(i.Date, { utc: false })} · ${i.Type || '—'}</span></li>`)}</ul>` : vide('Aucune interaction.'), { actions: lien('interactions', 'Journal') })}
          </div>
          <div>
            ${section('Ce qui coince', urgences.length ? html`<ul class="liste-simple">${urgences.slice(0, 8).map((u) => html`<li>${lien(u.route, u.r.Titre || 'Sans titre')} ${etiquettes(u.e)}<span class="meta">${u.type === 'projet' ? 'Projet' : 'Opportunité'} · ${u.e.prochaine ? `prochaine action : ${u.e.prochaine.Titre}` : 'aucune action ouverte'}</span></li>`)}</ul>` : vide('Aucun dossier bloqué ni en retard.'), { nombre: urgences.length })}
            ${aFixer.length ? section('Statuts à fixer', html`<p class="aide">Opportunités reprises sans statut du modèle V1 : à qualifier (aucun projet n'est créé automatiquement).</p><ul class="liste-simple">${aFixer.map((o) => html`<li>${lien(`projets/opportunite/${o.id}`, o.Titre || 'Sans titre')} <button type="button" class="btn petit" data-action="statut-opportunite" data-id="${o.id}">Fixer le statut</button></li>`)}</ul>`, { nombre: aFixer.length, classe: 'bloc-attention' }) : ''}
            ${section('Relances', relances.length ? html`<ul class="liste-simple">${relances.slice(0, 8).map((r) => html`<li>${lien(`ecosysteme/structure/${r.structure.id}`, r.structure.Nom)}<span class="meta">${r.jours === null ? 'aucun échange enregistré' : `dernier échange il y a ${r.jours} j`} · ${r.opportunites.length} opportunité${r.opportunites.length > 1 ? 's' : ''} active${r.opportunites.length > 1 ? 's' : ''}</span></li>`)}</ul>` : vide('Tous les partenaires actifs ont été contactés récemment.'), { nombre: relances.length })}
            ${prochainesEcheances.length ? section('Échéances annoncées en réunion', html`<ul class="liste-simple">${prochainesEcheances.map((i) => html`<li>${lien(`interactions/${i.id}`, i.Objet || 'Sans objet')}<span class="meta">${Hub.formatDate(i.Prochaine_echeance)} · ${Hub.formatJourRelatif(i.Prochaine_echeance, ctx.now)}</span></li>`)}</ul>`) : ''}
          </div>
        </div>`;
    },
    apres(el, ctx) { Hub.vues.outilsTaches.activerSaisieRapide(el, ctx); },
  };
  Hub.vues.fileUrgences = fileUrgences;
  Hub.vues.badgeStatut = badgeStatut;
})(typeof window !== 'undefined' ? window : globalThis);
