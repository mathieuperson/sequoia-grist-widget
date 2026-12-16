// Espace « Tâches » : la liste de travail, par horizon (retard, aujourd'hui,
// 7 jours…), avec filtres, cases à cocher et saisie rapide.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, icone, lien, vide, badgePriorite, section } = Hub.ui;
  Hub.vues = Hub.vues || {};

  // Une ligne de tâche, réutilisée par « Mon espace » et les fiches.
  function ligneTache(ctx, t, opts) {
    const o = opts || {};
    const fait = t.Statut === 'Réalisée';
    const n = Hub.joursJusqua(t.Echeance, ctx.now);
    const contexte = [];
    if (t.Opportunite) contexte.push(lien(`projets/opportunite/${t.Opportunite}`, ctx.rel.libelle('opportunites', t.Opportunite), 'lien discret'));
    if (t.Projet) contexte.push(lien(`projets/projet/${t.Projet}`, ctx.rel.libelle('projets', t.Projet), 'lien discret'));
    if (!o.sansStructures) (t.Structures_concernees || []).slice(0, 2).forEach((s) => contexte.push(lien(`ecosysteme/structure/${s}`, ctx.rel.nomStructure(s), 'lien discret')));
    return html`<li class="tache ${fait ? 'faite' : ''} ${n !== null && n < 0 && !fait ? 'en-retard' : ''}">
      <button type="button" class="case" data-action="basculer-tache" data-id="${t.id}" aria-label="${fait ? 'Rouvrir' : 'Marquer comme réalisée'}" aria-pressed="${fait}">${fait ? icone('coche', 14) : ''}</button>
      <div class="tache-corps">
        <button type="button" class="tache-titre" data-action="tache" data-id="${t.id}">${t.Titre || 'Sans titre'}</button>
        <div class="tache-meta">${Hub.actions.boutonEdition("taches",t,true)}${t.Statut === 'En attente' ? html`<span class="etat etat-critique">En attente</span>` : ''}${badgePriorite(t.Priorite === 'Normale' ? '' : t.Priorite)}${contexte.length ? html`<span class="contexte">${contexte}</span>` : ''}</div>
      </div>
      <span class="echeance">${t.Echeance ? html`<span title="${Hub.formatDate(t.Echeance)}">${Hub.formatJourRelatif(t.Echeance, ctx.now)}</span>` : ''}</span>
    </li>`;
  }
  const listeTaches = (ctx, taches, opts) => (taches.length ? html`<ul class="taches">${taches.map((t) => ligneTache(ctx, t, opts))}</ul>` : vide((opts && opts.vide) || 'Aucune tâche.'));

  function saisieRapide() {
    return html`<form class="saisie-rapide" data-saisie-rapide>
      <input name="titre" placeholder="Ajouter une tâche… (Entrée pour créer)" aria-label="Nouvelle tâche" maxlength="300">
      <input type="date" name="echeance" aria-label="Échéance">
      <button class="btn primaire" type="submit">${icone('plus', 16)} Ajouter</button></form>`;
  }
  function activerSaisieRapide(el, ctx) {
    el.querySelectorAll('[data-saisie-rapide]').forEach((f) => f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const titre = f.titre.value.trim();
      if (!titre) return;
      try {
        await ctx.db.creer('taches', { Titre: titre, Type: 'Action', Statut: 'À faire', Priorite: 'Normale', Echeance: Hub.ui.champVersDate(f.echeance.value) });
        Hub.ui.toast('Tâche créée ✓');
      } catch (err) { Hub.ui.toast(err.message || 'Création impossible.', true); }
    }));
  }

  const FILTRES = [
    { cle: 'ouvertes', label: 'Ouvertes' },
    { cle: 'attente', label: 'En attente' },
    { cle: 'haute', label: 'Priorité haute' },
    { cle: 'toutes', label: 'Toutes' },
  ];

  Hub.vues.taches = {
    id: 'taches', titre: 'Tâches', icone: 'coche',
    rendre(ctx, params, etat) {
      const filtre = etat.filtre || 'ouvertes';
      const q = etat.q || '';
      let taches = ctx.db.lignes('taches').filter((t) => !t.Archive);
      if (filtre === 'attente') taches = taches.filter((t) => t.Statut === 'En attente');
      if (filtre === 'haute') taches = taches.filter((t) => t.Priorite === 'Haute' && Hub.metier.tacheOuverte(t));
      if (q) taches = taches.filter((t) => Hub.contient([t.Titre, t.Commentaire, ...(t.Structures_concernees || []).map(ctx.rel.nomStructure)].join(' '), q));
      const g = Hub.metier.grouperTaches(taches, ctx.now);
      const horizons = Hub.metier.HORIZONS.filter((h) => (filtre === 'toutes' || !['realisee', 'annulee'].includes(h.cle)) && g[h.cle].length);
      return html`<div class="barre-outils">
          <div class="segments" role="tablist">${FILTRES.map((f) => html`<button type="button" role="tab" class="segment ${f.cle === filtre ? 'actif' : ''}" data-etat-filtre="${f.cle}">${f.label}</button>`)}</div>
          <input type="search" class="recherche-locale" data-etat-q placeholder="Filtrer les tâches…" value="${q}">
          <button type="button" class="btn primaire" data-action="tache">${icone('plus', 16)} Nouvelle tâche</button>
        </div>
        ${saisieRapide()}
        ${horizons.length ? horizons.map((h) => section(h.label, listeTaches(ctx, g[h.cle]), { nombre: g[h.cle].length, classe: 'horizon-' + h.cle })) : vide('Aucune tâche ne correspond.')}`;
    },
    apres(el, ctx) { activerSaisieRapide(el, ctx); },
  };
  Hub.vues.outilsTaches = { ligneTache, listeTaches, saisieRapide, activerSaisieRapide };
})(typeof window !== 'undefined' ? window : globalThis);
