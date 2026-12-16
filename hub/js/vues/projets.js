// Espace « Projets et opportunités » : l'entonnoir des opportunités (par
// statut du modèle V1), le portefeuille de projets et leurs fiches, avec
// les états calculés (bloqué, retard, sans action, froid, à revoir).
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, icone, lien, vide, section, badge, badgeStatut, badgePriorite, etiquettes, kpi } = Hub.ui;
  Hub.vues = Hub.vues || {};

  function nomsDispositifs(ctx, ids) {
    return (ids || []).map((id) => { const d = ctx.db.parId('dispositifs', id); return d ? d.Nom || d.Code : null; }).filter(Boolean);
  }

  function carteOpportunite(ctx, o) {
    const fiche = ctx.rel.ficheOpportunite(o.id);
    const e = Hub.metier.etatsOpportunite(fiche, ctx.now);
    const partenaires = ctx.rel.partenairesOpportunite(o.id).map((s) => s.Sigle || s.Nom);
    return html`<article class="carte-opp" data-route="projets/opportunite/${o.id}">
      <header>${lien(`projets/opportunite/${o.id}`, o.Titre || 'Sans titre')}${badgePriorite(o.Priorite === 'Normale' ? '' : o.Priorite)}</header>
      ${partenaires.length ? html`<p class="meta">${partenaires.slice(0, 3).join(', ')}${partenaires.length > 3 ? '…' : ''}</p>` : ''}
      <p class="meta">${[nomsDispositifs(ctx, o.Dispositifs).join(', '), Hub.metier.montantEstime(o) === null ? Hub.ui.montant(o) : html`<strong>${Hub.ui.montant(o)}</strong>`]
        .filter((x) => String(x)).map((x, i) => html`${i ? ' · ' : ''}${x}`)}</p>
      ${etiquettes(e)}
      ${e.prochaine ? html`<p class="prochaine">→ ${e.prochaine.Titre}</p>` : ''}
    </article>`;
  }

  // Affichage de l'entonnoir : en colonnes (kanban) ou en liste. Sous ~760 px
  // de CONTENU, le kanban ne montre que 2 à 3 étapes sur 5 : la liste devient
  // l'affichage par défaut. On mesure la zone de contenu, pas la fenêtre : dans
  // Grist, le widget fait ~870 px mais, menu latéral déduit, ~630 px de
  // contenu. Le choix explicite est gardé pour la session (état de l'écran).
  const LARGEUR_LISTE = 760;
  function affichageEntonnoir(etat) {
    if (etat.vue === 'liste' || etat.vue === 'colonnes') return etat.vue;
    const largeur = racine.document?.getElementById('hub-contenu')?.clientWidth;
    return largeur && largeur < LARGEUR_LISTE ? 'liste' : 'colonnes';
  }
  // Liste compacte : une ligne par opportunité. Tri par étape (groupes avec
  // leur compte, échéance la plus proche d'abord) ou par échéance seule ;
  // les dossiers sans échéance ferment la marche.
  function listeEntonnoir(ctx, cols, tri) {
    const parEcheance = (a, b) => (a.Echeance || Infinity) - (b.Echeance || Infinity) || Hub.comparerFr(a.Titre || '', b.Titre || '');
    const ligne = (o) => {
      const n = Hub.joursJusqua(o.Echeance, ctx.now);
      const partenaires = ctx.rel.partenairesOpportunite(o.id).map((s) => s.Sigle || s.Nom);
      // Mêmes signaux que la carte du kanban : priorité (hors « Normale ») et
      // étiquettes d'état (Bloqué, Action en retard, Sans prochaine action…).
      const e = Hub.metier.etatsOpportunite(ctx.rel.ficheOpportunite(o.id), ctx.now);
      const signaux = [badgePriorite(o.Priorite === 'Normale' ? '' : o.Priorite), etiquettes(e)].filter((x) => String(x));
      return html`<tr data-route="projets/opportunite/${o.id}"><td class="opp-titre">${lien(`projets/opportunite/${o.id}`, o.Titre || 'Sans titre')}${signaux.length ? html`<div class="opp-signaux">${signaux}</div>` : ''}</td>
        <td>${badgeStatut(o.Statut)}</td><td>${partenaires.length ? partenaires.join(', ') : html`<span class="meta">—</span>`}</td>
        <td class="${n !== null && n < 0 && Hub.metier.opportuniteActive(o) ? 'opp-depassee' : ''}">${o.Echeance ? Hub.formatDate(o.Echeance) : html`<span class="meta">—</span>`}</td>
        <td class="opp-montant">${Hub.ui.montant(o)}</td></tr>`;
    };
    const tous = cols.flatMap((c) => c.items);
    if (!tous.length) return vide('Aucune opportunité pour ce filtre.');
    const corps = tri === 'echeance' ? html`<tbody>${tous.slice().sort(parEcheance).map(ligne)}</tbody>`
      : cols.filter((c) => c.items.length).map((c) => html`<tbody><tr class="opp-groupe"><th scope="rowgroup" colspan="5">${c.label} <span class="compte">${c.items.length}</span></th></tr>
          ${c.items.slice().sort(parEcheance).map(ligne)}</tbody>`);
    const enTete = (cle, libelle) => html`<button type="button" class="tri" data-etat-tri="${cle}" aria-pressed="${String(tri === cle)}">${libelle}</button>`;
    return html`<div class="opp-liste-cadre"><table class="tableau opp-liste">
      <caption class="sr-only">Opportunités, ${tri === 'echeance' ? 'triées par échéance' : 'groupées par étape'}</caption>
      <thead><tr><th scope="col" ${tri === 'echeance' ? '' : html`aria-sort="other"`}>${enTete('etape', 'Opportunité · étape')}</th><th scope="col">Statut</th><th scope="col">Partenaire</th>
        <th scope="col" ${tri === 'echeance' ? html`aria-sort="ascending"` : ''}>${enTete('echeance', 'Échéance')}</th><th scope="col">Montant</th></tr></thead>
      ${corps}</table></div>`;
  }

  function entonnoir(ctx, etat) {
    const q = etat.q || '';
    let ops = ctx.db.lignes('opportunites').filter((o) => !o.Archive);
    if (q) ops = ops.filter((o) => Hub.contient([o.Titre, o.Commentaire, ...ctx.rel.partenairesOpportunite(o.id).map((s) => s.Nom + ' ' + (s.Sigle || ''))].join(' '), q));
    const cols = Hub.metier.colonnesEntonnoir(ops, etat.clos === 'oui');
    const actives = ops.filter(Hub.metier.opportuniteActive);
    const vue = affichageEntonnoir(etat);
    const bascule = html`<div class="segments" role="group" aria-label="Affichage">${[['colonnes', 'Kanban'], ['liste', 'Liste']].map(([cle, libelle]) =>
      html`<button type="button" class="segment ${vue === cle ? 'actif' : ''}" data-etat-vue="${cle}" aria-pressed="${String(vue === cle)}">${libelle}</button>`)}</div>`;
    return html`<div class="barre-outils">
        <input type="search" class="recherche-locale" data-etat-q placeholder="Rechercher (titre, partenaire)" value="${q}" aria-label="Rechercher une opportunité ou un partenaire">
        ${bascule}
        <label class="bascule"><input type="checkbox" data-etat-clos ${etat.clos === 'oui' ? 'checked' : ''}> Afficher les opportunités closes</label>
      </div>
      <div class="kpis compacts">${kpi(actives.length, 'opportunités actives')}${Hub.ui.kpiMontants(actives, 'montant estimé en cours')}${kpi(ops.filter((o) => !o.Statut).length, 'statuts à fixer', { ton: ops.some((o) => !o.Statut) ? 'attention' : '' })}</div>
      ${vue === 'liste' ? listeEntonnoir(ctx, cols, etat.tri === 'echeance' ? 'echeance' : 'etape') : html`<div class="kanban">${cols.map((c) => html`<section class="colonne col-${c.groupe} ${c.items.length ? '' : 'col-vide'}">
        <header>${badgeStatut(c.statut)}<span class="compte">${c.items.length}</span></header>
        ${c.groupe === 'revue' ? html`<p class="aide">Statut historique non converti : à qualifier.</p>` : ''}
        <div class="cartes">${c.items.length ? c.items.map((o) => carteOpportunite(ctx, o)) : html`<p class="vide">—</p>`}</div></section>`)}</div>`}`;
  }

  function portefeuille(ctx, etat) {
    const projets = ctx.db.lignes('projets').filter((p) => !p.Archive);
    if (!projets.length) {
      return vide("Aucun projet pour l'instant. Ajoutez un projet depuis sa sous-mission.");
    }
    const lignes = projets.map((p) => ({ p, e: Hub.metier.etatsProjet(ctx.rel.ficheProjet(p.id), ctx.now) }))
      .sort((a, b) => Number(Hub.metier.projetActif(b.p)) - Number(Hub.metier.projetActif(a.p)) || b.e.urgence - a.e.urgence || Hub.comparerFr(a.p.Titre, b.p.Titre));
    const groupes=new Map();
    for(const ligne of lignes) {
      const [domaine,type]=Hub.domaines.classement(ctx,ligne.p);
      if(!groupes.has(domaine)) groupes.set(domaine,new Map());
      const types=groupes.get(domaine);
      if(!types.has(type)) types.set(type,[]);
      types.get(type).push(ligne);
    }
    const ordre=['Recherche','Innovation','Formation','Événementiel','Opérations'];
    const rang=nom=>ordre.includes(nom)?ordre.indexOf(nom):ordre.length;
    return html`<div class="pf-liste"><div class="pf-entete"><strong>${projets.length} projet${projets.length>1?'s':''}</strong>
      <button class="btn petit" data-pf="ouvrir">Tout déplier</button><button class="btn petit" data-pf="fermer">Tout replier</button></div>
      ${[...groupes].sort(([a],[b])=>rang(a)-rang(b)||Hub.comparerFr(a,b)).map(([nom,types])=>html`
        <details class="pf-domaine" open><summary>${icone(Object.values(Hub.vues).find(v=>v.titre===nom)?.icone||'cible',19)}
          ${nom}<span class="compte">${[...types.values()].reduce((n,t)=>n+t.length,0)}</span></summary>
          ${[...types].sort(([a],[b])=>Hub.comparerFr(a,b)).map(([type,items])=>html`
            <details class="pf-type" ${projets.length<=10?'open':''}><summary>${type}<span class="compte">${items.length}</span></summary>
              <div class="pf-table">${tableau(ctx,items)}</div></details>`)}
        </details>`)}</div>`;
  }

  function tableau(ctx,lignes) {
    return html`<table class="tableau"><thead><tr><th>Projet</th><th>Statut</th><th>Priorité</th><th>États</th><th>Fin prévue</th><th>Revue</th></tr></thead><tbody>
      ${lignes.map(({ p, e }) => html`<tr data-route="projets/projet/${p.id}"><td>${lien(`projets/projet/${p.id}`, Hub.domaines.titreProjet(p,Hub.domaines.repereProjet(ctx,p)))}${p.Acronyme && p.Acronyme!==p.Titre && p.Titre ? html` <small>${p.Acronyme}</small>` : ''}</td>
        <td>${badgeStatut(p.Statut)}</td><td>${badgePriorite(p.Priorite)}</td><td>${etiquettes(e)}</td><td>${Hub.formatDate(p.Date_fin_prevue)}</td><td>${Hub.formatDate(p.Date_revue)}</td></tr>`)}
    </tbody></table>`;
  }

  // En-tête des fiches dossier : « Éditer » (seul primaire), puis toujours
  // Interaction et Tâche, dans cet ordre ; les actions propres à la fiche suivent.
  const attributs = (a) => Hub.ui.brut(Object.entries(a).map(([k, v]) => ` ${k}="${Hub.echapper(v)}"`).join(''));
  function actionsSuivi(cible, interaction) {
    return html`<button type="button" class="btn" data-action="interaction"${attributs({ ...cible, ...interaction })}>${icone('bulle', 16)} Interaction</button>
      <button type="button" class="btn" data-action="tache"${attributs(cible)}>${icone('plus', 16)} Tâche</button>`;
  }

  function blocPilotage(ctx, table, r, e) {
    return section('Pilotage', html`<dl class="champs">
        <dt>Priorité</dt><dd>${badgePriorite(r.Priorite) || '—'}</dd>
        <dt>Prochaine revue</dt><dd>${r.Date_revue ? html`${Hub.formatDate(r.Date_revue)} <small>(${Hub.formatJourRelatif(r.Date_revue, ctx.now)})</small>` : '—'}</dd>
        <dt>Prochaine action</dt><dd>${e.prochaine ? e.prochaine.Titre : '—'}</dd>
        <dt>Dernier échange</dt><dd>${e.joursSansEchange === null ? '—' : `il y a ${e.joursSansEchange} j`}</dd></dl>`);
  }

  // Libellés de l'aperçu selon la nature du dossier : on lit d'abord le camp qui compte pour cet objet.
  function groupesApercu(p, acteurs, nature) {
    const { cluster, partenaires } = Hub.vues.outilsEcosysteme.camps(acteurs);
    if (nature === 'chaire') return [
      { titre: 'Titulaires', acteurs: cluster, vide: 'Titulaire à renseigner' },
      { titre: 'Partenaires', acteurs: partenaires, vide: 'Aucun partenaire renseigné' }];
    if (nature === 'cifre') return [
      { titre: 'Entreprise', acteurs: partenaires, vide: 'Entreprise à renseigner' },
      { titre: 'Encadrement académique', acteurs: cluster, vide: 'Encadrement à renseigner' }];
    return [
      { titre: 'Partenaires', acteurs: partenaires, vide: 'Partenaire à renseigner' },
      { titre: 'Côté Cluster', acteurs: cluster, vide: 'Porteur à renseigner' }];
  }
  const natureDossier = (ctx, p) => (Hub.chaires && Hub.chaires.estChaire(p, Hub.chaires.contexte(ctx).mission, ctx) ? 'chaire'
    : Hub.normaliser(p.Type || '') === 'cifre' ? 'cifre' : 'projet');
  const historique = (lignes) => (lignes.length ? html`<ul class="chronologie">${lignes.map((h) => html`<li class="evenement"><span class="evenement-date">${Hub.formatDate(h.Date_transition, { utc: false })}</span><div>${h.Ancien_statut || '—'} → <strong>${h.Nouveau_statut}</strong>${h.Motif ? html`<p class="meta">${h.Motif}</p>` : ''}</div></li>`)}</ul>` : vide('Aucune transition datée : le statut actuel provient de la reprise du CRM.'));
  const notes = (titre, ...textes) => (textes.some(Boolean) ? section(titre, html`<div class="texte">${Hub.ui.brut(Hub.markdown.rendreMarkdown(textes.filter(Boolean).join('\n\n')))}</div>`) : '');

  function ficheOpportunite(ctx, id) {
    const f = ctx.rel.ficheOpportunite(id);
    if (!f) return vide('Opportunité introuvable.');
    const o = f.opportunite;
    const conversion = Hub.conversion.sansProjet(o);
    const lies = f.projets.filter(p=>!p.Archive);
    const inaccessible = Hub.conversion.estConcretisee(o) && !o.Archive && !conversion && !lies.length;
    const e = Hub.metier.etatsOpportunite(f, ctx.now);
    const { listeInteractions, apercu } = Hub.vues.outilsEcosysteme;
    const ouvertes = f.taches.filter(Hub.metier.tacheOuverte).sort(Hub.metier.trierTaches);
    return html`
      ${Hub.ui.ariane([['activites', 'Pilotage'], ['projets', 'Opportunités']], o.Titre || 'Sans titre')}
      <header class="fiche-tete">
        <div class="fiche-titre"><h2>${o.Titre || 'Sans titre'}</h2>
          <p>${badgeStatut(o.Statut)} ${badgePriorite(o.Priorite)} ${nomsDispositifs(ctx, o.Dispositifs).map((d) => badge(d, 'discret'))} ${etiquettes(e)}</p></div>
        <div class="fiche-actions">
          ${Hub.actions.boutonEdition("opportunites",o)}
          ${conversion ? html`<button type="button" class="btn" data-action="lier-projet" data-id="${o.id}">${icone('plus',16)} Créer ou rattacher un projet</button>` : ''}
          ${actionsSuivi({ 'data-opportunite': o.id })}
          ${lies.map(p=>lien('projets/projet/'+p.id,lies.length===1?'Ouvrir le projet':'Ouvrir · '+p.Titre,'btn'))}
        </div>
      </header>
      ${apercu(ctx, { groupes: groupesApercu(o, f.acteurs, 'opportunite'), themes: o.Thematiques })}
      ${inaccessible ? html`<p class="bandeau attention">Un projet est déjà référencé mais sa fiche est archivée ou inaccessible. Vérifiez le lien dans Grist avant toute nouvelle création.</p>` : ''}
      ${!o.Statut ? html`<p class="bandeau attention">${icone('alerte', 16)} Statut historique non converti au modèle V1 : à qualifier. Un projet ne sera créé que si la concrétisation est établie.</p>` : ''}
      <div class="kpis compacts">
        ${kpi(Hub.ui.montant(o), 'montant estimé')}
        ${kpi(o.Echeance ? Hub.formatDate(o.Echeance) : '—', 'échéance')}
        ${kpi(o.Date_debut_collaboration ? Hub.formatDate(o.Date_debut_collaboration) : '—', 'début de collaboration')}
        ${kpi(o.Sous_mission ? (Hub.domaines.industrielle(ctx,o)?'Chaires industrielles':Hub.domaines.libelle(ctx.rel.libelle('missions', o.Sous_mission))) : '—', 'sous-mission')}
      </div>
      <div class="crm-colonnes">
        <div>
          ${notes('Présentation', o.Description, o.Commentaire)}
          ${Hub.technologies?.liees(ctx,'Opportunites',o.id)}
          ${section('Prochaines actions', Hub.vues.outilsTaches.listeTaches(ctx, ouvertes, { vide: 'Aucune action ouverte : définir la prochaine étape.' }), { nombre: ouvertes.length })}
          ${section('Interactions', listeInteractions(ctx, f.interactions), { nombre: f.interactions.length })}
        </div>
        <div>
          ${blocPilotage(ctx, 'opportunites', o, e)}
          ${f.projets.length ? section('Projets issus', Hub.vues.outilsEcosysteme.listeProjets(ctx,f.projets)) : ''}
          ${section('Historique des statuts', historique(f.historique))}
        </div>
      </div>`;
  }

  function ficheProjet(ctx, id, depuisMission) {
    const f = ctx.rel.ficheProjet(id);
    if (!f) return vide('Projet introuvable.');
    const p = f.projet;
    // L'historique reste sur les opportunités. La fiche projet le lit sans le recopier.
    const sources = new Set(f.opportunites.filter(o=>!o.Archive).map(o=>o.id));
    const directes = new Set(f.interactions.map(i=>i.id));
    const montage = sources.size ? ctx.db.lignes('interactions').filter(i=>!i.Archive && !directes.has(i.id) &&
      Array.isArray(i.Opportunites) && i.Opportunites.some(id=>sources.has(id)))
      .sort((a,b)=>(b.Date||0)-(a.Date||0)) : [];
    const nature = natureDossier(ctx, p);
    const chaire = nature === 'chaire';
    const e = Hub.metier.etatsProjet(f, ctx.now);
    const ouvertes = f.taches.filter(Hub.metier.tacheOuverte).sort(Hub.metier.trierTaches);
    const { apercu, listeInteractions } = Hub.vues.outilsEcosysteme;
    const dates = [['Début', p.Date_debut_reelle || p.Date_debut_prevue], ['Fin', p.Date_fin_reelle || p.Date_fin_prevue]].filter(([, d]) => d);
    return html`
      ${Hub.ui.ariane(Array.isArray(depuisMission) ? depuisMission : chaire ? [['recherche', 'Recherche'], ['recherche/chaires', 'Chaires']]
        : [['activites', 'Pilotage'], ['projets/portefeuille', 'Projets']], p.Titre || 'Sans titre')}
      <header class="fiche-tete"><div class="fiche-titre"><h2>${p.Titre || 'Sans titre'}${p.Acronyme ? html` <small>${p.Acronyme}</small>` : ''}</h2>
        <p>${badge(chaire ? p.Type_chaire || 'Chaire' : p.Type, 'discret')} ${badgeStatut(p.Statut)} ${badgePriorite(p.Priorite)} ${etiquettes(e)}</p></div>
        <div class="fiche-actions">${Hub.actions.boutonEdition("projets",p)}
          ${actionsSuivi({ 'data-projet': p.id }, { 'data-reunion': 'oui' })}
          ${chaire ? Hub.chaires.pageOfficielle(p, 'bouton') : ''}</div>
      </header>
      ${apercu(ctx, { groupes: groupesApercu(p, f.parties, nature), themes: p.Thematiques })}
      <div class="crm-colonnes">
        <div>
          ${notes(chaire ? 'Présentation de la chaire' : 'Objectif du projet', p.Objectifs, p.Description)}
          ${Hub.technologies?.liees(ctx,'Projets',p.id)}
          ${f.opportunites.length ? section('Opportunités d’origine', html`<ul class="liste-simple">${f.opportunites.map(o => html`<li>${lien('projets/opportunite/' + o.id, o.Titre)} ${badgeStatut(o.Statut)}</li>`)}</ul>`) : ''}
          ${section('Interactions', listeInteractions(ctx, f.interactions), { nombre: f.interactions.length,
            actions: html`<button type="button" class="btn petit" data-action="interaction" data-projet="${p.id}">+ Interaction</button>` })}
          ${montage.length ? html`<details class="bloc activite"><summary>Échanges des opportunités d’origine · ${montage.length}</summary>
            ${listeInteractions(ctx,montage,Infinity)}</details>` : ''}
        </div>
        <div>
          ${dates.length ? section('Calendrier', html`<dl class="champs">${dates.map(([l, d]) => html`<dt>${l}</dt><dd>${Hub.formatDate(d)}</dd>`)}</dl>`) : ''}
          ${section('Prochaines actions', Hub.vues.outilsTaches.listeTaches(ctx, ouvertes), { nombre: ouvertes.length,
            actions: html`<button type="button" class="btn petit" data-action="tache" data-projet="${p.id}">+ Tâche</button>` })}
          ${blocPilotage(ctx, 'projets', p, e)}
        </div>
      </div>`;
  }

  Hub.vues.outilsDossiers = { actionsSuivi, natureDossier };
  Hub.vues.projets = {
    id: 'projets', titre: 'Projets et opportunités', icone: 'cible',
    apres(contenu) {
      const liste=contenu.querySelector('.pf-liste');
      liste?.addEventListener('click',e=>{
        const action=e.target.closest('[data-pf]')?.dataset.pf;
        if(action) liste.querySelectorAll('details').forEach(d=>{d.open=action==='ouvrir';});
      });
    },
    rendre(ctx, params, etat) {
      if (params[0] === 'opportunite') return ficheOpportunite(ctx, Number(params[1]));
      if (params[0] === 'projet') return ficheProjet(ctx, Number(params[1]), etat.depuisMission);
      const onglet = params[0] === 'portefeuille' ? 'portefeuille' : 'entonnoir';
      return html`<nav class="onglets">${lien('projets', 'Opportunités', 'onglet ' + (onglet === 'entonnoir' ? 'actif' : ''))}${lien('projets/portefeuille', 'Projets', 'onglet ' + (onglet === 'portefeuille' ? 'actif' : ''))}</nav>
        ${Hub.conversion.attente(ctx.db.lignes('opportunites'))}
        ${onglet === 'portefeuille' ? portefeuille(ctx, etat) : entonnoir(ctx, etat)}`;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
