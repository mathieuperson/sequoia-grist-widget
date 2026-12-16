// Espace « Pilotage et indicateurs » : premiers indicateurs calculés en
// direct sur les tables (entonnoir, activité, charge). Le reporting figé et
// justifiable (versions de reporting) relève du lot 5.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, section, kpi, badgeStatut, vide } = Hub.ui;
  Hub.vues = Hub.vues || {};

  function barres(entrees, opts) {
    const o = opts || {};
    const max = Math.max(1, ...entrees.map((e) => e.valeur));
    return html`<ul class="barres">${entrees.map((e) => html`<li><span class="barre-label">${o.badge ? badgeStatut(e.label) : e.label}</span>
      <span class="barre"><span style="width:${Math.round((e.valeur / max) * 100)}%"></span></span><span class="barre-valeur">${o.format ? o.format(e.valeur) : e.valeur}</span></li>`)}</ul>`;
  }
  function histogramme(serie) {
    const max = Math.max(1, ...serie.map((s) => s.valeur));
    const nomMois = (cle) => new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' }).format(new Date(cle + '-01T00:00:00Z'));
    return html`<div class="histogramme" role="img" aria-label="Interactions par mois">${serie.map((s) => html`<div class="colonne-h" title="${s.cle} : ${s.valeur}"><span class="valeur">${s.valeur || ''}</span><span class="tige" style="height:${Math.round((s.valeur / max) * 100)}%"></span><span class="mois-h">${nomMois(s.cle)}</span></div>`)}</div>`;
  }

  Hub.vues.pilotage = {
    id: 'pilotage', titre: 'Indicateurs', icone: 'graphe',
    rendre(ctx) {
      const ind = Hub.metier.indicateurs({ opportunites: ctx.db.lignes('opportunites'), interactions: ctx.db.lignes('interactions'), taches: ctx.db.lignes('taches'), projets: ctx.db.lignes('projets') }, ctx.now);
      const ordre = Hub.schema.ETAPES_OPPORTUNITE.map((e) => e.statut);
      const statuts = Object.entries(ind.opportunites.parStatut).map(([label, valeur]) => ({ label: label === '(non renseigné)' ? '' : label, valeur }))
        .sort((a, b) => (ordre.indexOf(a.label) + 1 || 0) - (ordre.indexOf(b.label) + 1 || 0));
      const montants = {};
      ctx.db.lignes('opportunites').forEach((o) => { const v = Hub.metier.montantEstime(o); if (v !== null) montants[o.Statut || ''] = (montants[o.Statut || ''] || 0) + v; });
      const parType = Object.entries(ind.interactions.parType).map(([label, valeur]) => ({ label, valeur })).sort((a, b) => b.valeur - a.valeur);
      // Activité par sous-mission (interactions des 12 derniers mois).
      const parSM = {};
      ctx.db.lignes('interactions').filter((i) => typeof i.Date === 'number' && ctx.now - i.Date <= 365 * Hub.J).forEach((i) => { const l = i.Sous_mission ? ctx.rel.libelle('missions', i.Sous_mission) : 'Sans sous-mission'; parSM[l] = (parSM[l] || 0) + 1; });
      return html`
        <div class="kpis">
          ${kpi(ind.opportunites.actives, 'opportunités actives', { route: 'projets' })}
          ${Hub.ui.kpiMontants(ctx.db.lignes('opportunites').filter(Hub.metier.opportuniteActive), 'montant estimé en cours')}
          ${kpi(ind.interactions.trenteJours, 'interactions sur 30 jours', { route: 'interactions' })}
          ${kpi(ind.taches.ouvertes, 'tâches ouvertes', { route: 'taches' })}
          ${kpi(ind.taches.retard, 'tâches en retard', { ton: ind.taches.retard ? 'alerte' : '', route: 'taches' })}
          ${kpi(ind.taches.realisees30, 'tâches réalisées sur 30 jours')}
        </div>
        <div class="grille-2">
          ${section('Interactions par mois', histogramme(ind.interactions.parMois))}
          ${section('Opportunités par statut', statuts.length ? barres(statuts, { badge: true }) : vide('Aucune opportunité.'))}
          ${section('Montant estimé par statut', Object.keys(montants).length ? barres(Object.entries(montants).map(([label, valeur]) => ({ label, valeur })).sort((a, b) => b.valeur - a.valeur), { badge: true, format: (v) => Hub.formatMontant(v) }) : vide('Aucun montant.'))}
          ${section('Interactions par type', parType.length ? barres(parType) : vide('Aucune interaction.'))}
          ${section('Activité par sous-mission (12 mois)', Object.keys(parSM).length ? barres(Object.entries(parSM).map(([label, valeur]) => ({ label, valeur })).sort((a, b) => b.valeur - a.valeur)) : vide('Aucune activité.'))}
        </div>
        <p class="meta">Indicateurs calculés en direct sur les tables du Hub. Le reporting figé et justifiable arrive au lot 5.</p>`;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
