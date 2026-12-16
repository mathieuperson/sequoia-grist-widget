// Espace « Interactions » : le journal des échanges (filtres, recherche
// plein texte dans les comptes rendus) et la fiche d'une interaction, avec
// son compte rendu en Markdown assaini, ses participants et ses suites.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, icone, lien, vide, section, badge, badgeStatut, badgeConfidentialite } = Hub.ui;
  Hub.vues = Hub.vues || {};

  const PERIODES = [
    { cle: '30', label: '30 jours', jours: 30 },
    { cle: '90', label: '3 mois', jours: 90 },
    { cle: '365', label: '12 mois', jours: 365 },
    { cle: 'tout', label: 'Tout', jours: null },
  ];

  // Un <br> seul ne suffit pas à reconnaître un document HTML. Les notes
  // à tirets séparées par <br> doivent toujours produire une liste Markdown.
  const structureHtml = /<(?:div|p|h[1-6]|ul|ol|li|table|tr|th|td|blockquote|hr)(?=[\s/>])/i;
  const miseEnFormeHtml = /<(?:font|span|strong|b|em|i|u|a)(?=[\s/>])/i;
  const blocMarkdown = /^ {0,3}(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|`{3}|~{3})/m;
  function notes(texte) {
    return String(texte ?? '')
      .replace(/<br[ \t]*\/?>|&lt;br[ \t]*\/?&gt;/gi, '\n')
      .replace(/^([ \t]*)•[ \t\u00a0]+/gm, '$1- ')
      .replace(/^([ \t]*[-+*])\u00a0/gm, '$1 ');
  }

  function renduNotes(texte) {
    const source = String(texte ?? '');
    const importe = structureHtml.test(source) || (miseEnFormeHtml.test(source) && !blocMarkdown.test(source));
    const rendu = importe
      ? Hub.markdown.rendreNoteHtml(source)
      : Hub.markdown.rendreMarkdown(notes(source));
    return html`<div class="texte cr">${Hub.ui.brut(rendu)}</div>`;
  }

  function participantsResume(ctx, iid) {
    const ps = ctx.rel.index().participantsParInteraction.get(iid) || [];
    return ps.filter((p) => p.Cote !== 'Cluster' && p.Structure).map((p) => ctx.rel.nomStructure(p.Structure));
  }

  function journal(ctx, etat) {
    const periode = PERIODES.find((p) => p.cle === (etat.periode || '365')) || PERIODES[2];
    const q = etat.q || '';
    const type = etat.type || '';
    const types = [...new Set(ctx.db.lignes('interactions').map((i) => i.Type).filter(Boolean))].sort(Hub.comparerFr);
    let its = ctx.db.lignes('interactions').filter((i) => !i.Archive);
    if (periode.jours) its = its.filter((i) => typeof i.Date === 'number' && ctx.now - i.Date <= periode.jours * Hub.J);
    if (type) its = its.filter((i) => i.Type === type);
    if (q) its = its.filter((i) => Hub.contient([i.Objet, notes(i.Compte_rendu), notes(i.Suites), ...participantsResume(ctx, i.id)].join(' '), q));
    its.sort((a, b) => (b.Date || 0) - (a.Date || 0) || b.id - a.id);
    // Regroupement par mois, du plus récent au plus ancien.
    const mois = new Map();
    its.forEach((i) => {
      const cle = typeof i.Date === 'number' ? new Intl.DateTimeFormat('fr-FR', { timeZone: Hub.FUSEAU, month: 'long', year: 'numeric' }).format(new Date(i.Date * 1000)) : 'Sans date';
      if (!mois.has(cle)) mois.set(cle, []);
      mois.get(cle).push(i);
    });
    return html`<div class="barre-outils">
        <input type="search" class="recherche-locale" data-etat-q placeholder="Rechercher dans les objets, comptes rendus et partenaires…" value="${q}">
        <div class="segments">${PERIODES.map((p) => html`<button type="button" class="segment ${p.cle === periode.cle ? 'actif' : ''}" data-etat-periode="${p.cle}">${p.label}</button>`)}</div>
        <select data-etat-type aria-label="Type"><option value="">Tous types</option>${types.map((t) => html`<option ${t === type ? 'selected' : ''}>${t}</option>`)}</select>
        <button type="button" class="btn primaire" data-action="interaction">${icone('plus', 16)} Nouvelle interaction</button>
      </div>
      <p class="meta">${its.length} interaction${its.length > 1 ? 's' : ''}</p>
      ${its.length ? [...mois.entries()].map(([m, liste]) => html`<h3 class="mois">${m}</h3><ul class="journal">${liste.map((i) => {
        const part = participantsResume(ctx, i.id);
        return html`<li data-route="interactions/${i.id}"><span class="evenement-date">${Hub.formatDate(i.Date, { utc: false })}</span>
          <div class="journal-corps">${lien(`interactions/${i.id}`, i.Objet || 'Sans objet')} ${badge(i.Type, 'discret')}
          ${part.length ? html`<p class="meta">${part.slice(0, 4).join(', ')}${part.length > 4 ? '…' : ''}</p>` : ''}</div>
          ${i.Compte_rendu ? html`<span class="indice" title="Compte rendu">CR</span>` : ''}</li>`;
      })}</ul>`) : vide('Aucune interaction sur cette période.')}`;
  }

  function participantsParCote(ctx, titre, participants, jour) {
    const personnes = new Map(), structures = new Set(), rattachees = new Set();
    for (const p of participants) {
      if (p.Archive) continue;
      if (p.Structure) structures.add(p.Structure);
      if (!p.Personne) continue;
      if (!personnes.has(p.Personne)) personnes.set(p.Personne, new Set());
      if (p.Structure_representee) personnes.get(p.Personne).add(p.Structure_representee);
    }

    const rang = id => {
      const s = ctx.db.parId('structures', id);
      if (!s) return 3;
      const profil = Hub.organigramme.profil(s);
      return profil.equipe ? 0 : profil.labo ? 1 : 2;
    };
    const liens = ids => [...ids].sort((a,b) => rang(a)-rang(b)).map((id,i) =>
      html`${i ? ', ' : ''}${lien('ecosysteme/structure/'+id, ctx.rel.nomStructure(id))}`);
    const lignes = [];
    for (const [id, affiliations] of personnes) {
      // En plus de la représentation explicite, ne retenir que les organismes
      // de ce côté de l'échange, rattachés au contact à la date de la rencontre.
      for (const r of ctx.rel.index().rattachementsParPersonne.get(id) || []) {
        if (r.Archive || !structures.has(r.Structure)) continue;
        if ((r.Date_debut && r.Date_debut > jour) || (r.Date_fin && r.Date_fin < jour)) continue;
        affiliations.add(r.Structure);
      }
      affiliations.forEach(s => rattachees.add(s));
      lignes.push(html`<li>${lien('ecosysteme/personne/'+id,ctx.rel.nomPersonne(id),'lien contact-cr')}${affiliations.size ? html`<span class="separateur-cr"> — </span>${liens(affiliations)}` : ''}</li>`);
    }
    const seules = [...structures].filter(id => !rattachees.has(id));
    if (seules.length) lignes.push(html`<li>${liens(seules)}</li>`);
    return lignes.length ? section(titre, html`<ul class="participants-cr">${lignes}</ul>`) : '';
  }

  // Ligne compacte sous le titre : qui était là (partenaires d'abord) et à quel
  // dossier l'échange se rattache. C'est ce qu'on cherche en ouvrant la fiche ;
  // le détail par côté reste dans la colonne de droite.
  function lignePresence(ctx, parCote, dossiers) {
    const vus = new Set(), personnes = [];
    for (const p of [...parCote.Partenaire, ...parCote.Cluster, ...parCote.Autre]) {
      if (p.Archive || !p.Personne || vus.has(p.Personne)) continue;
      vus.add(p.Personne);
      const s = p.Structure && ctx.db.parId('structures', p.Structure_representee || p.Structure);
      personnes.push(html`${lien('ecosysteme/personne/' + p.Personne, ctx.rel.nomPersonne(p.Personne))}${s ? html` <small>${s.Sigle || s.Nom}</small>` : ''}`);
    }
    // Sans personne nommée, les structures présentes.
    const structures = personnes.length ? [] : [...new Set([...parCote.Partenaire, ...parCote.Cluster, ...parCote.Autre]
      .filter((p) => !p.Archive && p.Structure).map((p) => p.Structure))].map((sid) => lien('ecosysteme/structure/' + sid, ctx.rel.nomStructure(sid)));
    const presents = personnes.length ? personnes : structures;
    const MAX = 4;
    const liste = (items, reste) => html`${items.map((x, n) => html`${n ? ', ' : ''}${x}`)}${reste > 0 ? html` et ${reste} autre${reste > 1 ? 's' : ''}` : ''}`;
    const morceaux = [
      presents.length ? html`<span class="fiche-lien">${icone('personne', 14)}<span>${liste(presents.slice(0, MAX), presents.length - MAX)}</span></span>` : '',
      dossiers.length ? html`<span class="fiche-lien">${icone('cible', 14)}<span>${liste(dossiers.slice(0, 3).map((d) => lien(d.route, d.titre)), dossiers.length - 3)}</span></span>` : '',
    ].filter((x) => String(x));
    return morceaux.length ? html`<p class="fiche-liens">${morceaux}</p>` : '';
  }

  function fiche(ctx, id) {
    const f = ctx.rel.ficheInteraction(id);
    if (!f) return vide('Interaction introuvable.');
    const i = f.interaction;
    const parCote = { Partenaire: [], Cluster: [], Autre: [] };
    f.participants.forEach((p) => (parCote[p.Cote] || parCote.Autre).push(p));
    const projets = (i.Projets || []).map((pid) => ctx.db.parId('projets', pid)).filter((p) => p && !p.Archive);
    const dossiers = [...f.opportunites.filter((o) => !o.Archive).map((o) => ({ route: `projets/opportunite/${o.id}`, titre: o.Titre || 'Sans titre' })),
      ...projets.map((p) => ({ route: `projets/projet/${p.id}`, titre: p.Titre || 'Sans titre' }))];
    const jour = Hub.aujourdhuiDate(i.Date ?? ctx.now);
    const taches = section('Tâches liées', Hub.vues.outilsTaches.listeTaches(ctx, f.taches.slice().sort(Hub.metier.trierTaches), { vide: 'Aucune tâche liée.' }), { nombre: f.taches.length });
    return html`
      ${Hub.ui.ariane([['activites', 'Pilotage'], ['interactions', 'Interactions']], i.Objet || 'Sans objet')}
      <header class="fiche-tete"><div class="fiche-titre"><h2>${i.Objet || 'Sans objet'}</h2>
        <p>${badge(i.Type)} <span class="meta">${Hub.formatDate(i.Date, { utc: false })}</span> ${badgeConfidentialite(i.Confidentialite)}</p>
        ${lignePresence(ctx, parCote, dossiers)}</div>
        <div class="fiche-actions">${Hub.actions.boutonEdition("interactions",i)}<button type="button" class="btn" data-action="tache" data-interaction="${i.id}" title="Créer une tâche de suivi de cet échange">${icone('plus', 16)} Tâche de suivi</button></div></header>
      <div class="grille-2 large-gauche">
        <div>
          ${/* Ce qu'on relit le plus (suites, échéance, tâches) passe avant le compte rendu, souvent long. */''}
          ${i.Suites || i.Prochaine_echeance ? section('Suites', html`${i.Prochaine_echeance ? html`<p class="meta">Prochaine échéance : ${Hub.formatDate(i.Prochaine_echeance)} (${Hub.formatJourRelatif(i.Prochaine_echeance, ctx.now)})</p>` : ''}${i.Suites ? renduNotes(i.Suites) : ''}`) : ''}
          ${f.taches.length ? taches : ''}
          ${section('Compte rendu', i.Compte_rendu ? renduNotes(i.Compte_rendu) : vide('Pas de compte rendu.'))}
          ${f.taches.length ? '' : taches}
        </div>
        <div>
          ${participantsParCote(ctx, 'Partenaires', parCote.Partenaire, jour)}
          ${participantsParCote(ctx, 'Cluster', parCote.Cluster, jour)}
          ${participantsParCote(ctx, 'Autres participants', parCote.Autre, jour)}
          ${projets.length ? section('Projets', html`<ul class="liste-simple">${projets.map((p) => html`<li>${lien(`projets/projet/${p.id}`, p.Titre || 'Sans titre')} ${badgeStatut(p.Statut)}</li>`)}</ul>`) : ''}
          ${f.opportunites.length ? section('Opportunités', html`<ul class="liste-simple">${f.opportunites.map((o) => html`<li>${lien(`projets/opportunite/${o.id}`, o.Titre)} ${badgeStatut(o.Statut)}</li>`)}</ul>`) : ''}
          ${i.Sous_mission ? section('Sous-mission', html`<p>${ctx.rel.libelle('missions', i.Sous_mission)}</p>`) : ''}
        </div>
      </div>`;
  }

  Hub.vues.interactions = {
    id: 'interactions', titre: 'Interactions', icone: 'bulle',
    rendre(ctx, params, etat) {
      if (params[0] && /^\d+$/.test(params[0])) return fiche(ctx, Number(params[0]));
      return journal(ctx, etat);
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
