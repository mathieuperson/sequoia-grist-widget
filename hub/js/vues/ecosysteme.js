// Espace « Écosystème » : structures et personnes, avec leurs fiches
// relationnelles (hiérarchie, rattachements, sites, échanges, opportunités,
// projets, tâches). C'est le CRM du Cluster.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, icone, lien, vide, section, badge, badgeStatut, badgeConfidentialite, avatar, etiquettes } = Hub.ui;
  Hub.vues = Hub.vues || {};

  const pluriel = (n, s, p) => `${n} ${n > 1 ? p || s + 's' : s}`;
  const chips = (liste) => (liste.length ? html`<span class="chips">${liste.map((x) => html`<span class="chip">${x}</span>`)}</span>` : '');
  const thematiques = (ctx, ids) => chips((ids || []).map((id) => { const t = ctx.db.parId('thematiques', id); return t ? t.Nom_FR || t.Code : null; }).filter(Boolean));

  function ligneInteraction(ctx, i) {
    return html`<li class="evenement">
      <span class="evenement-date">${Hub.formatDate(i.Date, { utc: false })}</span>
      <div>${lien(`interactions/${i.id}`, i.Objet || 'Sans objet')} ${badge(i.Type, 'discret')}
      ${i.Suites ? html`<p class="meta">Suites : ${i.Suites.length > 160 ? i.Suites.slice(0, 160) + '…' : i.Suites}</p>` : ''}</div></li>`;
  }
  const listeInteractions = (ctx, its, max) => (its.length ? html`<ul class="chronologie">${its.slice(0, max || 12).map((i) => ligneInteraction(ctx, i))}</ul>${its.length > (max || 12) ? html`<p class="meta">et ${its.length - (max || 12)} plus ancienne(s)</p>` : ''}` : vide('Aucune interaction enregistrée.'));
  const listeOpportunites = (ctx, ops) => (ops.length ? html`<ul class="liste-simple">${ops.map(({ opportunite: o, roles }) => html`<li>${lien(`projets/opportunite/${o.id}`, o.Titre || 'Sans titre')} ${badgeStatut(o.Statut)}<span class="meta">${roles.join(', ')}${typeof o.Montant_estime === 'number' ? ' · ' + Hub.formatMontant(o.Montant_estime, o.Devise) : ''}</span></li>`)}</ul>` : vide('Aucune opportunité.'));
  const listeProjets = (ps) => (ps.length ? html`<ul class="liste-simple">${ps.map((p) => html`<li>${lien(`projets/projet/${p.id}`, p.Titre || 'Sans titre')} ${badgeStatut(p.Statut)}</li>`)}</ul>` : vide('Aucun projet.'));

  // ---------- Listes ----------
  function listeStructures(ctx, etat) {
    const I = ctx.rel.index();
    const natures = [...new Set(ctx.db.lignes('structures').map((s) => s.Nature).filter(Boolean))].sort(Hub.comparerFr);
    const q = etat.q || '';
    const nature = etat.nature || '';
    const actives = new Set();
    ctx.db.lignes('opportunites').filter(Hub.metier.opportuniteActive).forEach((o) => (I.acteursParOpportunite.get(o.id) || []).forEach((a) => a.Structure && actives.add(a.Structure)));
    let lignes = ctx.db.lignes('structures').filter((s) => !s.Archive);
    if (nature) lignes = lignes.filter((s) => s.Nature === nature);
    if (etat.actives === 'oui') lignes = lignes.filter((s) => actives.has(s.id));
    if (q) lignes = lignes.filter((s) => Hub.contient([s.Nom, s.Sigle, ...(s.Alias || []), s.Nature, ...(s.Categories || [])].join(' '), q));
    const enrichies = lignes.map((s) => {
      const its = ctx.rel.interactionsStructure(s.id);
      return { s, nbPersonnes: (I.rattachementsParStructure.get(s.id) || []).length, nbInteractions: its.length, dernier: its.length ? its[0].Date : null, active: actives.has(s.id) };
    });
    const tri = etat.tri || 'nom';
    enrichies.sort(tri === 'recent' ? (a, b) => (b.dernier || 0) - (a.dernier || 0) : (a, b) => Hub.comparerFr(a.s.Nom, b.s.Nom));
    return html`<div class="barre-outils">
        <input type="search" class="recherche-locale" data-etat-q placeholder="Rechercher une structure (nom, sigle, alias)…" value="${q}">
        <select data-etat-nature aria-label="Nature"><option value="">Toutes natures</option>${natures.map((n) => html`<option ${n === nature ? 'selected' : ''}>${n}</option>`)}</select>
        <select data-etat-tri aria-label="Tri"><option value="nom" ${tri === 'nom' ? 'selected' : ''}>Tri : nom</option><option value="recent" ${tri === 'recent' ? 'selected' : ''}>Tri : dernier échange</option></select>
        <label class="bascule"><input type="checkbox" data-etat-actives ${etat.actives === 'oui' ? 'checked' : ''}> Opportunités actives</label>
      </div>
      <p class="meta">${pluriel(enrichies.length, 'structure')}</p>
      ${enrichies.length ? html`<table class="tableau"><thead><tr><th>Structure</th><th>Nature</th><th class="num">Personnes</th><th class="num">Échanges</th><th>Dernier échange</th></tr></thead><tbody>
        ${enrichies.slice(0, 400).map((x) => html`<tr data-route="ecosysteme/structure/${x.s.id}">
          <td>${avatar(x.s.Sigle || x.s.Nom, 'petit')} ${lien(`ecosysteme/structure/${x.s.id}`, x.s.Nom || 'Sans nom')}${x.s.Sigle && x.s.Sigle !== x.s.Nom ? html` <small>${x.s.Sigle}</small>` : ''}${x.active ? html` <span class="pastille-active" title="Opportunité active"></span>` : ''}</td>
          <td>${x.s.Nature || ''} ${chips(x.s.Categories || [])}</td><td class="num">${x.nbPersonnes || ''}</td><td class="num">${x.nbInteractions || ''}</td>
          <td>${x.dernier ? Hub.formatDate(x.dernier, { utc: false }) : ''}</td></tr>`)}
      </tbody></table>` : vide('Aucune structure ne correspond.')}`;
  }

  function listePersonnes(ctx, etat) {
    const I = ctx.rel.index();
    const q = etat.q || '';
    let lignes = ctx.db.lignes('personnes').filter((p) => !p.Archive).map((p) => {
      const st = (I.rattachementsParPersonne.get(p.id) || []).map((r) => ({ id: r.Structure, nom: ctx.rel.nomStructure(r.Structure), fonction: r.Fonction }));
      const its = ctx.rel.interactionsPersonne(p.id);
      return { p, nom: Hub.relations.nomPersonne(p), st, nbInteractions: its.length, dernier: its.length ? its[0].Date : null };
    });
    if (q) lignes = lignes.filter((x) => Hub.contient([x.nom, ...x.st.map((s) => s.nom + ' ' + (s.fonction || ''))].join(' '), q));
    lignes.sort(etat.tri === 'recent' ? (a, b) => (b.dernier || 0) - (a.dernier || 0) : (a, b) => Hub.comparerFr(a.p.Nom, b.p.Nom) || Hub.comparerFr(a.p.Prenom, b.p.Prenom));
    return html`<div class="barre-outils">
        <input type="search" class="recherche-locale" data-etat-q placeholder="Rechercher une personne ou une structure…" value="${q}">
        <select data-etat-tri aria-label="Tri"><option value="nom">Tri : nom</option><option value="recent" ${etat.tri === 'recent' ? 'selected' : ''}>Tri : dernier échange</option></select>
      </div>
      <p class="meta">${pluriel(lignes.length, 'personne')}</p>
      ${lignes.length ? html`<table class="tableau"><thead><tr><th>Personne</th><th>Structures</th><th class="num">Échanges</th><th>Dernier échange</th></tr></thead><tbody>
        ${lignes.slice(0, 400).map((x) => html`<tr data-route="ecosysteme/personne/${x.p.id}">
          <td>${avatar(x.nom, 'petit')} ${lien(`ecosysteme/personne/${x.p.id}`, x.nom)}</td>
          <td>${x.st.slice(0, 3).map((s, i) => html`${i ? ', ' : ''}${lien(`ecosysteme/structure/${s.id}`, s.nom, 'lien discret')}`)}${x.st.length > 3 ? html` <small>+${x.st.length - 3}</small>` : ''}</td>
          <td class="num">${x.nbInteractions || ''}</td><td>${x.dernier ? Hub.formatDate(x.dernier, { utc: false }) : ''}</td></tr>`)}
      </tbody></table>` : vide('Aucune personne ne correspond.')}`;
  }

  // ---------- Fiches ----------
  function ficheStructure(ctx, id) {
    const f = ctx.rel.ficheStructure(id);
    if (!f) return vide('Structure introuvable.');
    const s = f.structure;
    const web = Hub.urlSure(s.Site_web);
    const actives = f.opportunites.filter((x) => Hub.metier.opportuniteActive(x.opportunite));
    const ouvertes = f.taches.filter(Hub.metier.tacheOuverte);
    const filAriane = f.parents.length ? html`<p class="ariane">${f.parents.map((p) => lien(`ecosysteme/structure/${p.id}`, p.Nom))} ›</p>` : '';
    return html`
      ${filAriane}
      <header class="fiche-tete">
        ${avatar(s.Sigle || s.Nom, 'grand')}
        <div class="fiche-titre"><h2>${s.Nom}${s.Sigle && s.Sigle !== s.Nom ? html` <small>${s.Sigle}</small>` : ''}</h2>
          <p>${badge(s.Nature)}${(s.Categories || []).map((c) => badge(c, 'discret'))}${badge(s.Taille, 'discret')}${web ? html`<a class="lien" href="${web}" target="_blank" rel="noopener noreferrer">${icone('lien', 14)} Site web</a>` : ''}</p>
          ${thematiques(ctx, s.Thematiques)}</div>
        <div class="fiche-actions">
          <button type="button" class="btn" data-action="interaction" data-structure="${s.id}">${icone('bulle', 16)} Interaction</button>
          <button type="button" class="btn" data-action="tache" data-structure="${s.id}">${icone('plus', 16)} Tâche</button>
        </div>
      </header>
      <div class="kpis compacts">
        ${Hub.ui.kpi(f.personnes.length, 'personnes')}${Hub.ui.kpi(f.interactions.length, 'interactions')}${Hub.ui.kpi(actives.length, 'opportunités actives')}${Hub.ui.kpi(ouvertes.length, 'tâches ouvertes')}
        ${Hub.ui.kpi(f.interactions.length ? Hub.formatDate(f.interactions[0].Date, { utc: false }) : '—', 'dernier échange')}
      </div>
      ${s.Description ? html`<div class="texte">${Hub.ui.brut(Hub.markdown.rendreMarkdown(s.Description))}</div>` : ''}
      <div class="grille-2">
        <div>
          ${section('Interactions', listeInteractions(ctx, f.interactions), { nombre: f.interactions.length })}
          ${section('Opportunités', listeOpportunites(ctx, f.opportunites), { nombre: f.opportunites.length })}
          ${f.projets.length ? section('Projets', listeProjets(f.projets), { nombre: f.projets.length }) : ''}
        </div>
        <div>
          ${section('Personnes', f.personnes.length ? html`<ul class="liste-simple">${f.personnes.map(({ personne: p, rattachement: r }) => html`<li>${avatar(Hub.relations.nomPersonne(p), 'petit')} ${lien(`ecosysteme/personne/${p.id}`, Hub.relations.nomPersonne(p))}${r.Fonction ? html`<span class="meta">${r.Fonction}</span>` : ''}</li>`)}</ul>` : vide('Aucune personne rattachée.'), { nombre: f.personnes.length })}
          ${f.enfants.length ? section('Composantes', html`<ul class="liste-simple">${f.enfants.map((e) => html`<li>${lien(`ecosysteme/structure/${e.id}`, e.Nom)} ${chips(e.Categories || [])}</li>`)}</ul>`, { nombre: f.enfants.length }) : ''}
          ${section('Tâches', Hub.vues.outilsTaches.listeTaches(ctx, f.taches.slice().sort(Hub.metier.trierTaches).filter(Hub.metier.tacheOuverte), { sansStructures: true, vide: 'Aucune tâche ouverte.' }), { nombre: ouvertes.length })}
          ${f.relations.length ? section('Relations', html`<ul class="liste-simple">${f.relations.map(({ relation: r, autre }) => html`<li>${r.Type_relation || 'Relation'}${autre ? html` · ${lien(`ecosysteme/structure/${autre.id}`, autre.Nom)}` : ''} ${badge(r.Statut, 'discret')}${r.Date_debut ? html`<span class="meta">depuis le ${Hub.formatDate(r.Date_debut)}</span>` : ''}</li>`)}</ul>`) : ''}
          ${f.sites.length ? section('Sites', html`<ul class="liste-simple">${f.sites.map((x) => html`<li>${x.Nom || x.Ville || 'Site'}<span class="meta">${[x.Adresse, x.Code_postal, x.Ville, x.Pays].filter(Boolean).join(', ')}</span></li>`)}</ul>`, { nombre: f.sites.length }) : ''}
        </div>
      </div>`;
  }

  function fichePersonne(ctx, id) {
    const f = ctx.rel.fichePersonne(id);
    if (!f) return vide('Personne introuvable.');
    const p = f.personne;
    const nom = Hub.relations.nomPersonne(p);
    const liens = [
      p.ORCID ? { label: 'ORCID', url: Hub.urlSure(/^https?:/i.test(p.ORCID) ? p.ORCID : 'https://orcid.org/' + p.ORCID) } : null,
      p.IdHAL ? { label: 'HAL', url: Hub.urlSure('https://cv.hal.science/' + p.IdHAL) } : null,
      p.LinkedIn ? { label: 'LinkedIn', url: Hub.urlSure(p.LinkedIn) } : null,
    ].filter((x) => x && x.url);
    const coordonnees = f.coordonnees.filter((c) => !c.Date_fin);
    return html`
      <header class="fiche-tete">
        ${avatar(nom, 'grand')}
        <div class="fiche-titre"><h2>${nom}</h2>
          <p>${f.rattachements.map(({ rattachement: r, structure: s }, i) => html`${i ? ' · ' : ''}${s ? lien(`ecosysteme/structure/${s.id}`, s.Nom) : ''}${r.Fonction ? html` <small>(${r.Fonction})</small>` : ''}`)}</p>
          <p>${badgeConfidentialite(p.Confidentialite)}${liens.map((l) => html`<a class="lien" href="${l.url}" target="_blank" rel="noopener noreferrer">${icone('lien', 14)} ${l.label}</a> `)}</p>
          ${thematiques(ctx, p.Thematiques)}</div>
        <div class="fiche-actions">
          <button type="button" class="btn" data-action="interaction" data-personne="${p.id}">${icone('bulle', 16)} Interaction</button>
          <button type="button" class="btn" data-action="tache" data-personne="${p.id}">${icone('plus', 16)} Tâche</button>
        </div>
      </header>
      <div class="grille-2">
        <div>
          ${section('Interactions', listeInteractions(ctx, f.interactions), { nombre: f.interactions.length })}
          ${section('Opportunités', listeOpportunites(ctx, f.opportunites), { nombre: f.opportunites.length })}
        </div>
        <div>
          ${section('Coordonnées', coordonnees.length ? html`<ul class="liste-simple">${coordonnees.map((c) => html`<li><span class="meta">${c.Type || 'Coordonnée'}</span> ${c.Type === 'Email' ? html`<a class="lien" href="mailto:${c.Valeur}">${c.Valeur}</a>` : c.Valeur} ${c.Principale ? badge('principale', 'discret') : ''}</li>`)}</ul>` : vide('Aucune coordonnée.'), { actions: badgeConfidentialite('Restreint') })}
          ${section('Rattachements', f.rattachements.length ? html`<ul class="liste-simple">${f.rattachements.map(({ rattachement: r, structure: s }) => html`<li>${s ? lien(`ecosysteme/structure/${s.id}`, s.Nom) : '—'}<span class="meta">${[r.Type_lien, r.Fonction, r.Date_debut ? 'depuis le ' + Hub.formatDate(r.Date_debut) : '', r.Date_fin ? "jusqu'au " + Hub.formatDate(r.Date_fin) : ''].filter(Boolean).join(' · ')}</span></li>`)}</ul>` : vide('Aucun rattachement.'))}
          ${section('Tâches', Hub.vues.outilsTaches.listeTaches(ctx, f.taches.filter(Hub.metier.tacheOuverte).sort(Hub.metier.trierTaches), { vide: 'Aucune tâche ouverte.' }))}
          ${f.projets.length ? section('Projets', listeProjets(f.projets)) : ''}
          ${p.Commentaire ? section('Commentaire', html`<div class="texte">${Hub.ui.brut(Hub.markdown.rendreMarkdown(p.Commentaire))}</div>`) : ''}
        </div>
      </div>`;
  }

  Hub.vues.ecosysteme = {
    id: 'ecosysteme', titre: 'Écosystème', icone: 'reseau',
    sousTitre(params) { return params[0] === 'structure' ? 'Fiche structure' : params[0] === 'personne' ? 'Fiche personne' : ''; },
    rendre(ctx, params, etat) {
      if (params[0] === 'structure') return ficheStructure(ctx, Number(params[1]));
      if (params[0] === 'personne') return fichePersonne(ctx, Number(params[1]));
      const onglet = params[0] === 'personnes' ? 'personnes' : 'structures';
      return html`<nav class="onglets">${lien('ecosysteme', 'Structures', 'onglet ' + (onglet === 'structures' ? 'actif' : ''))}${lien('ecosysteme/personnes', 'Personnes', 'onglet ' + (onglet === 'personnes' ? 'actif' : ''))}</nav>
        ${onglet === 'personnes' ? listePersonnes(ctx, etat) : listeStructures(ctx, etat)}`;
    },
  };
  Hub.vues.outilsEcosysteme = { listeInteractions, listeOpportunites, listeProjets, chips, thematiques, etiquettes };
})(typeof window !== 'undefined' ? window : globalThis);
