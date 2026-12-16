// Espace « Écosystème » : structures et personnes, avec leurs fiches
// relationnelles (hiérarchie, rattachements, sites, échanges, opportunités,
// projets, tâches). C'est le CRM du Cluster.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, icone, lien, vide, section, badge, badgeStatut, badgeConfidentialite, avatar, logoStructure, etiquettes } = Hub.ui;
  Hub.vues = Hub.vues || {};

  const pluriel = (n, s, p) => `${n} ${n > 1 ? p || s + 's' : s}`;
  const chips = (liste) => (liste.length ? html`<span class="chips">${liste.map((x) => html`<span class="chip">${x}</span>`)}</span>` : '');
  const piliers = new Map([['P1','Core AI'],['P2','IA & sécurité'],['P3','IA & environnement']]);
  function thematiques(ctx, ids) {
    const actifs = (ids || []).map(id=>ctx.db.parId('thematiques',id))
      .filter(t=>t && !t.Archive && t.Actif !== false);
    const principaux = actifs.filter(t=>piliers.has(t.Code)).sort((a,b)=>a.Code.localeCompare(b.Code));
    const axes = actifs.filter(t=>!piliers.has(t.Code)).sort((a,b)=>Hub.comparerFr(a.Code,b.Code));
    if (!actifs.length) return '';
    const liens = axes.map(t=>html`<a class="axe-theme" href="#/sciences/${t.id}">
      <b class="chip pilier-${String(t.Code).split('.')[0]}">${t.Code}</b>${t.Nom_FR || t.Nom_EN || ''}</a>`);
    return html`<div class="chips themes-hub">
      ${principaux.map(t=>html`<a class="chip pilier-${t.Code}" title="${t.Nom_FR || t.Code}" href="#/sciences/${t.id}">${piliers.get(t.Code)}</a>`)}
      ${axes.length > 2 ? html`<details class="axes-fiche"><summary>${axes.length} axes thématiques</summary>${liens}</details>` : liens}
    </div>`;
  }

  // ---- Aperçu commun des fiches de dossiers (projets, chaires, CIFRE, opportunités, briques) ----
  // En haut de chaque fiche : qui porte, avec qui, sur quels piliers et axes.
  // Chaque personne, structure et thématique ouvre sa fiche CRM ; une mention
  // non rattachée reste visible, en italique, pour être reliée plus tard.
  const ROLES_CLUSTER = new Set(['titulaire', 'co-titulaire', 'contact cluster', 'etablissement cluster', 'laboratoire cluster', 'equipe cluster']);
  const estCluster = (role) => ROLES_CLUSTER.has(Hub.normaliser(role || ''));
  // Parties prenantes d'un projet ou acteurs d'une opportunité, séparés en deux camps.
  function camps(liste) {
    const vus = new Set();
    const res = { cluster: [], partenaires: [] };
    (liste || []).filter((a) => !a.Archive && a._acteur && a._acteur.id).forEach((a) => {
      const cle = a._acteur.type + a._acteur.id + (a.Role || '');
      if (vus.has(cle)) return;
      vus.add(cle);
      res[estCluster(a.Role) ? 'cluster' : 'partenaires'].push({ type: a._acteur.type, id: a._acteur.id, nom: a._acteur.nom, role: a.Role || '', note: a._acteur.representee || '' });
    });
    // Les personnes d'abord, puis les structures : on cherche d'abord à qui parler.
    const ordre = (x) => (x.type === 'personne' ? 0 : 1);
    res.cluster.sort((a, b) => ordre(a) - ordre(b));
    res.partenaires.sort((a, b) => ordre(b) - ordre(a));
    return res;
  }
  function puceActeur(ctx, a) {
    const s = a.type === 'structure' && a.id ? ctx.db.parId('structures', a.id) : null;
    const visuel = s ? logoStructure(s, 'petit') : a.type === 'personne' && a.id ? avatar(a.nom, 'petit')
      : html`<span class="avatar petit ap-cite">${icone(a.type === 'structure' ? 'institution' : 'personne', 13)}</span>`;
    const lab = a.type === 'personne' && a.id && ctx.db.parId('personnes', a.id)?.Labellise_SequoIA;
    const nom = a.id ? html`${lien(`ecosysteme/${a.type}/${a.id}`, a.nom, 'ap-nom')}${lab ? html`<i class="ap-label" title="Chercheur labellisé SequoIA">${icone('etincelle', 11)}</i>` : ''}` : html`<span class="ap-nom">${a.nom}</span>`;
    const detail = [a.role, a.note].filter(Boolean).join(' · ');
    return html`<li class="ap-acteur${a.id ? '' : ' non-relie'}">${visuel}<span>${nom}${detail ? html`<small>${detail}</small>` : ''}</span></li>`;
  }
  // Piliers et axes FDR, toujours dépliés : c'est l'information à lire d'un coup d'œil.
  // Un axe dont le pilier n'est pas coché affiche quand même son pilier.
  function positionnement(ctx, ids) {
    const fdr = (t) => t && !t.Archive && t.Actif !== false && /^P[1-3](\.\d+)?$/.test(t.Code || '');
    const choisis = (ids || []).map((id) => ctx.db.parId('thematiques', id)).filter(fdr);
    const parCode = new Map(choisis.map((t) => [t.Code, t]));
    for (const t of choisis) {
      const code = t.Code.split('.')[0];
      if (!parCode.has(code)) {
        const p = ctx.db.lignes('thematiques').find((x) => x.Code === code && fdr(x));
        if (p) parCode.set(code, p);
      }
    }
    const codesPiliers = [...piliers.keys()].filter((c) => parCode.has(c));
    if (!codesPiliers.length) return html`<p class="ap-vide">À positionner</p>`;
    return html`${codesPiliers.map((c) => {
      const p = parCode.get(c);
      const axes = choisis.filter((t) => t.Code.startsWith(c + '.')).sort((a, b) => Hub.comparerFr(a.Code, b.Code));
      return html`<div class="ap-pilier">
        <a class="chip pilier-${c}" href="#/sciences/${p.id}" title="${p.Nom_FR || c}">${piliers.get(c)}</a>
        ${axes.length ? axes.map((t) => html`<a class="axe-theme" href="#/sciences/${t.id}"><b class="chip pilier-${c}">${t.Code}</b>${t.Nom_FR || t.Nom_EN || ''}</a>`)
          : html`<span class="ap-vide">Axe à préciser</span>`}
      </div>`;
    })}`;
  }
  // groupes : [{ titre, acteurs, vide }] dans l'ordre voulu pour l'objet.
  function apercu(ctx, { groupes, themes }) {
    return html`<section class="fiche-apercu" aria-label="En un coup d’œil">
      ${groupes.map((g) => html`<div class="ap-tuile"><h3>${g.titre}${g.acteurs.length ? html` <span class="compte">${g.acteurs.length}</span>` : ''}</h3>
        ${g.acteurs.length ? html`<ul>${g.acteurs.map((a) => puceActeur(ctx, a))}</ul>` : html`<p class="ap-vide">${g.vide || 'À renseigner'}</p>`}</div>`)}
      <div class="ap-tuile ap-themes themes-hub"><h3>Piliers et axes</h3>${positionnement(ctx, themes)}</div>
    </section>`;
  }

  // ---- Dossiers d'une personne ou d'une structure, regroupés par nature ----
  // Chaires, CIFRE, pool d'ingénieurs, projets étudiants, autres projets, puis briques
  // technologiques : chaque ligne ouvre la fiche du dossier et rappelle le rôle tenu.
  const ORDRE_NATURES = ['Chaires', 'CIFRE', "Pool d'ingénieurs", 'Projets étudiants'];
  function natureProjet(ctx, p) {
    if (Hub.chaires && Hub.chaires.estChaire(p, Hub.chaires.contexte(ctx).mission, ctx)) return 'Chaires';
    const type = Hub.normaliser(p.Type || '');
    if (type === 'cifre') return 'CIFRE';
    if (/^pool/.test(type)) return "Pool d'ingénieurs";
    if (/^projets? etudiants?$/.test(type)) return 'Projets étudiants';
    return p.Type ? 'Projets · ' + p.Type : 'Autres projets';
  }
  function dossiersActeur(ctx, champ, id) {
    const roles = new Map();
    ctx.db.lignes('partiesPrenantes').filter((x) => !x.Archive && x[champ] === id).forEach((x) => {
      const l = roles.get(x.Projet) || [];
      if (x.Role && !l.includes(x.Role)) l.push(x.Role);
      roles.set(x.Projet, l);
    });
    const groupes = new Map();
    for (const [pid, r] of roles) {
      const p = ctx.db.parId('projets', pid);
      if (!p || p.Archive) continue;
      const n = natureProjet(ctx, p);
      (groupes.get(n) || groupes.set(n, []).get(n)).push({ p, roles: r });
    }
    const rang = (n) => (ORDRE_NATURES.includes(n) ? ORDRE_NATURES.indexOf(n) : ORDRE_NATURES.length);
    const blocs = [...groupes].sort(([a], [b]) => rang(a) - rang(b) || Hub.comparerFr(a, b)).map(([nature, items]) => html`
      <div class="dossiers-nature"><h4>${nature} <span class="compte">${items.length}</span></h4><ul class="liste-simple">
        ${items.sort((a, b) => Hub.comparerFr(a.p.Titre, b.p.Titre)).map(({ p, roles: r }) => html`<li>${lien('projets/projet/' + p.id, p.Titre || 'Sans titre')} ${badgeStatut(p.Statut)}${r.length ? html`<span class="meta">${r.join(', ')}</span>` : ''}</li>`)}
      </ul></div>`);
    const briques = Hub.technologies ? Hub.technologies.pourActeur(ctx, champ === 'Personne' ? 'personne' : 'structure', id) : [];
    if (briques.length) blocs.push(html`<div class="dossiers-nature"><h4>Briques technologiques <span class="compte">${briques.length}</span></h4><ul class="liste-simple">
      ${briques.map(({ brique: t, role, aConfirmer }) => html`<li>${lien(Hub.technologies.chemin(ctx) + t.id, t.Nom)} ${badgeStatut(t.Statut_valorisation)}<span class="meta">${role}${aConfirmer ? ' · correspondance à confirmer' : ''}</span></li>`)}
    </ul></div>`);
    const total = [...groupes.values()].reduce((n, l) => n + l.length, 0) + briques.length;
    return total ? section('Projets et dossiers', blocs, { nombre: total }) : '';
  }

  function ligneInteraction(ctx, i) {
    return html`<li class="evenement">
      <span class="evenement-date">${Hub.formatDate(i.Date, { utc: false })}</span>
      <div>${lien(`interactions/${i.id}`, i.Objet || 'Sans objet')} ${badge(i.Type, 'discret')}
      ${i.Suites ? html`<p class="meta">Suites : ${i.Suites.length > 160 ? i.Suites.slice(0, 160) + '…' : i.Suites}</p>` : ''}</div></li>`;
  }
  const listeInteractions = (ctx, its, max) => (its.length ? html`<ul class="chronologie">${its.slice(0, max || 12).map((i) => ligneInteraction(ctx, i))}</ul>${its.length > (max || 12) ? html`<p class="meta">et ${its.length - (max || 12)} plus ancienne(s)</p>` : ''}` : vide('Aucune interaction enregistrée.'));
  const listeOpportunites = (ctx, ops) => (ops.length ? html`<ul class="liste-simple">${ops.map(({ opportunite: o, roles }) => html`<li>${lien(`projets/opportunite/${o.id}`, o.Titre || 'Sans titre')} ${badgeStatut(o.Statut)}<span class="meta">${roles.join(', ')}${typeof o.Montant_estime === 'number' ? ' · ' + Hub.formatMontant(o.Montant_estime, o.Devise) : ''}</span></li>`)}</ul>` : vide('Aucune opportunité.'));
  const listeProjets = (ctx,ps) => (ps.length ? html`<ul class="liste-simple">${ps.map((p) => html`<li>${lien(`projets/projet/${p.id}`, Hub.domaines.titreProjet(p,Hub.domaines.repereProjet(ctx,p)))} ${badgeStatut(p.Statut)}</li>`)}</ul>` : vide('Aucun projet.'));

  function annuaire(titre, nombre, recherche, filtres, contenu, etat) {
    return html`<section class="crm-annuaire">
      <header class="crm-intro"><div><h2>${titre}</h2><p>${nombre}</p></div></header>
      <div class="barre-outils crm-filtres">
        <label class="crm-recherche">${icone('recherche', 17)}<input type="search" class="recherche-locale"
          data-etat-q aria-label="${recherche}" placeholder="${recherche}" value="${etat.q || ''}"></label>
        ${filtres}
      </div>
      <div class="crm-table-scroll">${contenu}</div>
    </section>`;
  }

  function pagination(total, page) {
    const taille = 30;
    const nombre = Math.max(1, Math.ceil(total / taille));
    const courante = Math.max(1, Math.min(nombre, Number(page) || 1));
    return {
      start: (courante - 1) * taille,
      end: courante * taille,
      controles: nombre > 1 ? html`<footer class="crm-pagination">
        <button type="button" class="btn petit" data-etat-periode="${courante - 1}" ${courante === 1 ? 'disabled' : ''}>Précédent</button>
        <span>Page ${courante} sur ${nombre}</span>
        <button type="button" class="btn petit" data-etat-periode="${courante + 1}" ${courante === nombre ? 'disabled' : ''}>Suivant</button>
      </footer>` : '',
    };
  }

  // Chercheur labellisé par le Cluster (colonne Personnes.Labellise_SequoIA).
  const badgeLabellise = (p, court) => (p && p.Labellise_SequoIA ? html`<span class="badge labellise" title="Chercheur labellisé SequoIA">${icone('etincelle', 12)} ${court ? 'Labellisé' : 'Chercheur labellisé SequoIA'}</span>` : '');
  function personneLigne(p) {
    const fonction = p.st.find((s) => s.fonction)?.fonction;
    return html`<span class="crm-identite">${avatar(p.nom, 'petit')}
      <span>${lien(`ecosysteme/personne/${p.p.id}`, p.nom)} ${badgeLabellise(p.p, true)}${fonction ? html`<small>${fonction}</small>` : ''}</span></span>`;
  }
  const structureLigne = (s) => html`<span class="crm-identite">${logoStructure(s, 'petit')}
    <span>${lien(`ecosysteme/structure/${s.id}`, s.Nom || 'Sans nom')}${s.Sigle && s.Sigle !== s.Nom ? html`<small>${s.Sigle}</small>` : ''}</span></span>`;

  // ---------- Listes ----------
  function listeStructures(ctx, etat) {
    const I = ctx.rel.index();
    const natures = [...new Set(ctx.db.lignes('structures').map((s) => s.Nature).filter(Boolean))].sort(Hub.comparerFr);
    const q = etat.q || '';
    const nature = etat.nature || '';
    const actives = new Set();
    ctx.db.lignes('opportunites').filter(Hub.metier.opportuniteActive).forEach((o) => (I.acteursParOpportunite.get(o.id) || []).forEach((a) => a.Structure && actives.add(a.Structure)));
    const {visible}=Hub.perimetre(ctx);
    let lignes = ctx.db.lignes('structures').filter((s) => !s.Archive && visible('structures',s.id));
    if (nature) lignes = lignes.filter((s) => s.Nature === nature);
    if (etat.actives === 'oui') lignes = lignes.filter((s) => actives.has(s.id));
    if (q) lignes = lignes.filter((s) => Hub.contient([s.Nom, s.Sigle, ...(s.Alias || []), s.Nature, ...(s.Categories || [])].join(' '), q));
    const enrichies = lignes.map((s) => {
      const its = ctx.rel.interactionsStructure(s.id);
      return { s, nbPersonnes: (I.rattachementsParStructure.get(s.id) || []).length, nbInteractions: its.length, dernier: its.length ? its[0].Date : null, active: actives.has(s.id) };
    });
    const tri = etat.tri || 'nom';
    enrichies.sort(tri === 'recent' ? (a, b) => (b.dernier || 0) - (a.dernier || 0) : (a, b) => Hub.comparerFr(a.s.Nom, b.s.Nom));
    const page = pagination(enrichies.length, etat.periode);
    return html`${annuaire('Structures', pluriel(enrichies.length, 'structure'), 'Nom, sigle, alias…', html`
        <select data-etat-nature aria-label="Nature"><option value="">Toutes natures</option>${natures.map((n) => html`<option ${n === nature ? 'selected' : ''}>${n}</option>`)}</select>
        ${Hub.filtreProspects(ctx)}
      <select data-etat-tri aria-label="Tri"><option value="nom" ${tri === 'nom' ? 'selected' : ''}>Tri : nom</option><option value="recent" ${tri === 'recent' ? 'selected' : ''}>Tri : dernier échange</option></select>
        <label class="bascule"><input type="checkbox" data-etat-actives ${etat.actives === 'oui' ? 'checked' : ''}> Opportunités actives</label>
      `, enrichies.length ? html`<table class="tableau crm-table"><thead><tr><th>Structure</th><th>Nature et catégories</th><th class="num">Contacts</th><th class="num">Échanges</th><th>Dernier échange</th></tr></thead><tbody>
        ${enrichies.slice(page.start, page.end).map((x) => html`<tr data-route="ecosysteme/structure/${x.s.id}">
          <td>${structureLigne(x.s)}</td>
          <td>${x.s.Nature || '—'} ${chips(x.s.Categories || [])}${x.active ? html` <span class="pastille-active" title="Opportunité active"></span>` : ''}</td>
          <td class="num">${x.nbPersonnes}</td><td class="num">${x.nbInteractions}</td>
          <td>${x.dernier ? Hub.formatDate(x.dernier, { utc: false }) : '—'}</td></tr>`)}
      </tbody></table>` : vide('Aucune structure ne correspond.'), etat)}${page.controles}`;
  }

  function listePersonnes(ctx, etat) {
    const I = ctx.rel.index();
    const q = etat.q || '';
    const {visible}=Hub.perimetre(ctx);
    let lignes = ctx.db.lignes('personnes').filter((p) => !p.Archive && visible('personnes',p.id)).map((p) => {
      const st = (I.rattachementsParPersonne.get(p.id) || []).filter(r=>visible('structures',r.Structure)).map((r) => ({ id: r.Structure, nom: ctx.rel.nomStructure(r.Structure), fonction: r.Fonction }));
      const its = ctx.rel.interactionsPersonne(p.id);
      return { p, nom: Hub.relations.nomPersonne(p), st, nbInteractions: its.length, dernier: its.length ? its[0].Date : null };
    });
    const labellises = lignes.filter((x) => x.p.Labellise_SequoIA).length;
    if (etat.labellises === 'oui') lignes = lignes.filter((x) => x.p.Labellise_SequoIA);
    if (q) lignes = lignes.filter((x) => Hub.contient([x.nom, ...x.st.map((s) => s.nom + ' ' + (s.fonction || ''))].join(' '), q));
    lignes.sort(etat.tri === 'recent' ? (a, b) => (b.dernier || 0) - (a.dernier || 0) : (a, b) => Hub.comparerFr(a.p.Nom, b.p.Nom) || Hub.comparerFr(a.p.Prenom, b.p.Prenom));
    const page = pagination(lignes.length, etat.periode);
    return html`${annuaire('Contacts', pluriel(lignes.length, 'contact'), 'Nom, structure, fonction…', html`
      ${Hub.filtreProspects(ctx)}
      <select data-etat-tri aria-label="Tri"><option value="nom">Tri : nom</option><option value="recent" ${etat.tri === 'recent' ? 'selected' : ''}>Tri : dernier échange</option></select>
      ${labellises ? html`<label class="bascule"><input type="checkbox" data-etat-labellises ${etat.labellises === 'oui' ? 'checked' : ''}> Chercheurs labellisés <small>${labellises}</small></label>` : ''}
    `, lignes.length ? html`<table class="tableau crm-table"><thead><tr><th>Contact et fonction</th><th>Structures</th><th class="num">Échanges</th><th>Dernier échange</th></tr></thead><tbody>
      ${lignes.slice(page.start, page.end).map((x) => html`<tr data-route="ecosysteme/personne/${x.p.id}">
        <td>${personneLigne(x)}</td>
        <td>${x.st.slice(0, 3).map((s, i) => html`${i ? ', ' : ''}${lien(`ecosysteme/structure/${s.id}`, s.nom, 'lien discret')}`)}${x.st.length > 3 ? html` <small>+${x.st.length - 3}</small>` : ''}</td>
        <td class="num">${x.nbInteractions}</td><td>${x.dernier ? Hub.formatDate(x.dernier, { utc: false }) : '—'}</td></tr>`)}
    </tbody></table>` : vide('Aucun contact ne correspond.'), etat)}${page.controles}`;
  }

  // ---------- Fiches ----------
  function ongletsFiche(etat) {
    const active = etat.filtre || 'ensemble';
    return html`<div class="crm-vues" role="group" aria-label="Vue de la fiche">
      ${[['ensemble','Vue d’ensemble'], ['activite','Journal des échanges']].map(([cle, titre]) =>
        html`<button type="button" class="btn" aria-pressed="${active === cle}" data-etat-filtre="${cle}">${icone(cle==='ensemble'?'panneau':'bulle',16)}${titre}</button>`)}
    </div>`;
  }

  function journal(ctx, interactions, etat) {
    const types = [...new Set(interactions.map((i) => i.Type).filter(Boolean))].sort(Hub.comparerFr);
    const type = etat.type || '';
    const selection = interactions.filter((i) => !type || i.Type === type);
    return section('Journal des échanges', listeInteractions(ctx, selection, Infinity), { nombre: selection.length,
      actions: html`<select data-etat-type aria-label="Type d’échange"><option value="">Tous types</option>
        ${types.map((t) => html`<option value="${t}" ${t === type ? 'selected' : ''}>${t}</option>`)}</select>` });
  }

  function ficheStructure(ctx, id, etat) {
    const f = ctx.rel.ficheStructure(id);
    if (!f) return vide('Structure introuvable.');
    const s = f.structure;
    const web = Hub.urlSure(s.Site_web);
    const actives = f.opportunites.filter((x) => Hub.metier.opportuniteActive(x.opportunite));
    const ouvertes = f.taches.filter(Hub.metier.tacheOuverte).sort(Hub.metier.trierTaches);
    const filAriane = html`<nav class="ariane crm-ariane" aria-label="Fil d’Ariane">${lien('ecosysteme/structures', 'Structures')}
      ${f.parents.map((p) => html`<span>›</span> ${lien(`ecosysteme/structure/${p.id}`, p.Nom)}`)}</nav>`;
    return html`
      ${filAriane}
      <header class="fiche-tete crm-fiche">
        ${logoStructure(s, 'grand')}
        <div class="fiche-titre"><h2>${s.Nom}${s.Sigle && s.Sigle !== s.Nom ? html` <small>${s.Sigle}</small>` : ''}</h2>
          <p>${badge(s.Nature)}${(s.Categories || []).map((c) => badge(c, 'discret'))}${badge(s.Taille, 'discret')}${web ? html`<a class="lien" href="${web}" target="_blank" rel="noopener noreferrer">${icone('lien', 14)} Site web</a>` : ''}</p>
          ${thematiques(ctx, s.Thematiques)}</div>
        <div class="fiche-actions">${Hub.actions.boutonEdition('structures',s)}
          <button type="button" class="btn" data-action="interaction" data-structure="${s.id}">${icone('bulle', 16)} Interaction</button>
          <button type="button" class="btn" data-action="tache" data-structure="${s.id}">${icone('plus', 16)} Tâche</button>
        </div>
      </header>
      ${actives.length || ouvertes.length || f.interactions.length ? html`<div class="crm-reperes">
        ${actives.length ? html`<span>${icone('cible',15)} ${pluriel(actives.length,'opportunité active','opportunités actives')}</span>` : ''}
        ${ouvertes.length ? html`<span>${icone('coche',15)} ${pluriel(ouvertes.length,'tâche ouverte','tâches ouvertes')}</span>` : ''}
        ${f.interactions.length ? html`<span>${icone('calendrier',15)} Dernier échange le ${Hub.formatDate(f.interactions[0].Date,{utc:false})}</span>` : ''}
      </div>` : ''}
      ${ongletsFiche(etat)}
      <div class="crm-colonnes">
        <div>
          ${etat.filtre === 'activite' ? journal(ctx, f.interactions, etat) : html`
          ${s.Description ? section('À propos', html`<div class="texte">${Hub.ui.brut(Hub.markdown.rendreMarkdown(s.Description))}</div>`) : ''}
          ${f.interactions.length ? section('Interactions récentes', listeInteractions(ctx, f.interactions, 6), { nombre: f.interactions.length }) : ''}
          ${dossiersActeur(ctx, 'Structure', s.id)}
          ${f.opportunites.length ? section('Opportunités', listeOpportunites(ctx, f.opportunites), { nombre: f.opportunites.length }) : ''}`}
        </div>
        <div>
          ${f.personnes.length ? section('Personnes', html`<ul class="liste-simple">${f.personnes.map(({ personne: p, rattachement: r }) => html`<li>${avatar(Hub.relations.nomPersonne(p), 'petit')} ${lien(`ecosysteme/personne/${p.id}`, Hub.relations.nomPersonne(p))}${r.Fonction ? html`<span class="meta">${r.Fonction}</span>` : ''}</li>`)}</ul>`, { nombre: f.personnes.length }) : ''}
          ${f.enfants.length ? section('Composantes', html`<ul class="liste-simple">${f.enfants.map((e) => html`<li>${logoStructure(e, 'petit')} ${lien(`ecosysteme/structure/${e.id}`, e.Nom)} ${chips(e.Categories || [])}</li>`)}</ul>`, { nombre: f.enfants.length }) : ''}
          ${ouvertes.length ? section('Tâches', Hub.vues.outilsTaches.listeTaches(ctx, ouvertes, { sansStructures: true, vide: 'Aucune tâche ouverte.' }), { nombre: ouvertes.length }) : ''}
          ${f.relations.length ? section('Relations', html`<ul class="liste-simple">${f.relations.map(({ relation: r, autre }) => html`<li>${r.Type_relation || 'Relation'}${autre ? html` · ${lien(`ecosysteme/structure/${autre.id}`, autre.Nom)}` : ''} ${badge(r.Statut, 'discret')}${r.Date_debut ? html`<span class="meta">depuis le ${Hub.formatDate(r.Date_debut)}</span>` : ''}</li>`)}</ul>`) : ''}
          ${f.sites.length ? section('Sites', html`<ul class="liste-simple">${f.sites.map((x) => html`<li>${x.Nom || x.Ville || 'Site'}<span class="meta">${Hub.carteEcosysteme.adresse(x)}</span></li>`)}</ul>`, { nombre: f.sites.length }) : ''}
        </div>
      </div>`;
  }

  function fichePersonne(ctx, id, etat) {
    const f = ctx.rel.fichePersonne(id);
    if (!f) return vide('Personne introuvable.');
    const p = f.personne;
    const nom = Hub.relations.nomPersonne(p);
    const liens = [
      p.ORCID ? { label: 'ORCID', url: Hub.urlSure(/^https?:/i.test(p.ORCID) ? p.ORCID : 'https://orcid.org/' + p.ORCID) } : null,
      p.IdHAL ? { label: 'HAL', url: Hub.urlSure('https://cv.hal.science/' + p.IdHAL) } : null,
      p.LinkedIn ? { label: 'LinkedIn', url: Hub.urlSure(p.LinkedIn) } : null,
    ].filter((x) => x && x.url);
    const ouvertes = f.taches.filter(Hub.metier.tacheOuverte).sort(Hub.metier.trierTaches);
    const coordonnees = f.coordonnees.filter((c) => !c.Date_fin);
    return html`
      <nav class="ariane crm-ariane" aria-label="Fil d’Ariane">${lien('ecosysteme/personnes', 'Contacts')}</nav>
      <header class="fiche-tete crm-fiche">
        ${avatar(nom, 'grand')}
        <div class="fiche-titre"><h2>${nom}</h2>
          <p>${f.rattachements.map(({ rattachement: r, structure: s }, i) => html`${i ? ' · ' : ''}${s ? lien(`ecosysteme/structure/${s.id}`, s.Nom) : ''}${r.Fonction ? html` <small>(${r.Fonction})</small>` : ''}`)}</p>
          <p>${badgeLabellise(p)}${badgeConfidentialite(p.Confidentialite)}${liens.map((l) => html`<a class="lien" href="${l.url}" target="_blank" rel="noopener noreferrer">${icone('lien', 14)} ${l.label}</a> `)}</p>
          ${thematiques(ctx, p.Thematiques)}</div>
        <div class="fiche-actions">${Hub.actions.boutonEdition('personnes',p)}
          <button type="button" class="btn" data-action="interaction" data-personne="${p.id}">${icone('bulle', 16)} Interaction</button>
          <button type="button" class="btn" data-action="tache" data-personne="${p.id}">${icone('plus', 16)} Tâche</button>
        </div>
      </header>
      ${ongletsFiche(etat)}
      <div class="crm-colonnes">
        <div>
          ${etat.filtre === 'activite' ? journal(ctx, f.interactions, etat) : html`
            ${dossiersActeur(ctx, 'Personne', p.id)}
            ${f.opportunites.length ? section('Opportunités', listeOpportunites(ctx, f.opportunites), { nombre: f.opportunites.length }) : ''}
            ${f.interactions.length ? section('Interactions récentes', listeInteractions(ctx, f.interactions, 6), { nombre: f.interactions.length }) : ''}
          `}
        </div>
        <div>
          ${coordonnees.length ? section('Coordonnées', html`<ul class="liste-simple">${coordonnees.map((c) => html`<li><span class="meta">${c.Type || 'Coordonnée'}</span> ${c.Type === 'Email' ? html`<a class="lien" href="mailto:${c.Valeur}">${c.Valeur}</a>` : c.Valeur} ${c.Principale ? badge('principale', 'discret') : ''}</li>`)}</ul>`, { actions: badgeConfidentialite('Restreint') }) : ''}
          ${f.rattachements.length ? section('Rattachements', html`<ul class="liste-simple">${f.rattachements.map(({ rattachement: r, structure: s }) => html`<li>${s ? lien(`ecosysteme/structure/${s.id}`, s.Nom) : '—'}<span class="meta">${[r.Type_lien, r.Fonction, r.Date_debut ? 'depuis le ' + Hub.formatDate(r.Date_debut) : '', r.Date_fin ? "jusqu'au " + Hub.formatDate(r.Date_fin) : ''].filter(Boolean).join(' · ')}</span></li>`)}</ul>`) : ''}
          ${ouvertes.length ? section('Tâches', Hub.vues.outilsTaches.listeTaches(ctx, ouvertes, { vide: 'Aucune tâche ouverte.' })) : ''}
          ${p.Commentaire ? section('Commentaire', html`<div class="texte">${Hub.ui.brut(Hub.markdown.rendreMarkdown(p.Commentaire))}</div>`) : ''}
        </div>
      </div>`;
  }

  const onglets = [
    ['carte', 'Carte', 'cible', 'ecosysteme'],
    ['organigramme', 'Organigramme', 'reseau', 'ecosysteme/organigramme'],
    ['structures', 'Structures', 'institution', 'ecosysteme/structures'],
    ['personnes', 'Contacts', 'personne', 'ecosysteme/personnes'],
  ];
  Hub.vues.ecosysteme = {
    onglets,
    id: 'ecosysteme', titre: 'Écosystème', icone: 'reseau',
    sousTitre(params) { return params[0] === 'structure' ? 'Fiche structure' : params[0] === 'personne' ? 'Fiche personne' : ''; },
    rendre(ctx, params, etat) {
      if (params[0] === 'structure') return ficheStructure(ctx, Number(params[1]), etat);
      if (params[0] === 'personne') return fichePersonne(ctx, Number(params[1]), etat);
      const onglet = params[0] || 'carte';
      return html`<nav class="onglets crm-navigation" aria-label="Vues de l’écosystème">
        ${onglets.map(([id, titre, symbole, route]) => html`<a href="#/${route}" class="onglet ${id === onglet ? 'actif' : ''}"
          ${id === onglet ? html`aria-current="page"` : ''}>${icone(symbole, 17)} ${titre}</a>`)}</nav>
        ${onglet === 'carte' ? Hub.carteEcosysteme.rendre(ctx, etat)
          : onglet === 'organigramme' ? Hub.organigramme.rendre(ctx, etat)
          : onglet === 'personnes' ? listePersonnes(ctx, etat) : listeStructures(ctx, etat)}`;
    },
    apres(contenu, ctx, params, etat) {
      if (params[0] === 'organigramme') return Hub.organigramme.monter(contenu,ctx,etat);
      if (!params[0] || params[0] === 'carte') return Hub.carteEcosysteme.monter(contenu, ctx, etat);
    },
  };
  Hub.vues.outilsEcosysteme = { listeInteractions, listeOpportunites, listeProjets, chips, thematiques, etiquettes, apercu, camps };
})(typeof window !== 'undefined' ? window : globalThis);
