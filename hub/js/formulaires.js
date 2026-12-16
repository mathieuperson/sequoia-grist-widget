// SequoIA Hub — formulaires d'édition simplifiés.
// Chaque type de fiche a sa liste de champs utiles, dans l'ordre de lecture,
// puis ses listes de liens (rattachements, acteurs, participants…) éditables
// ligne à ligne : « + Ajouter », « × Retirer ». Les autres colonnes restent
// accessibles, repliées, dans « Plus de champs ». Rien n'est écrit ici :
// lire() renvoie le patch de la fiche et les opérations des listes, que
// actions.js valide puis exécute en un seul lot.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, options, selecteur, activerSelecteurs, lireSelecteur, dateVersChamp, champVersDate } = Hub.ui;

  // ---- Listes de liens ----
  const L = {
    rattachementsPersonne: { titre: 'Rattachements', aide: 'Équipe, laboratoire, établissement ou entreprise.', ajouter: 'Ajouter un rattachement',
      table: 'rattachements', parent: 'Personne', cible: { col: 'Structure', source: 'structures', placeholder: 'Rechercher une structure…' },
      extras: [{ col: 'Fonction', placeholder: 'Fonction (facultatif)' }], defaut: { Type_lien: 'Contact CRM', Confidentialite: 'Restreint' } },
    coordonnees: { titre: 'Coordonnées', ajouter: 'Ajouter une coordonnée', table: 'coordonnees', parent: 'Personne',
      texte: { col: 'Valeur', placeholder: 'adresse e-mail ou téléphone' },
      extras: [{ col: 'Type', choix: ['Email', 'Téléphone'] }], defaut: { Type: 'Email', Confidentialite: 'Restreint' } },
    composanteDe: { titre: 'Rattachée à', aide: 'Laboratoire, institut ou établissement dont cette structure fait partie.', ajouter: 'Ajouter une structure de rattachement',
      table: 'relationsStructures', parent: 'Structure_source', filtre: (r) => r.Type_relation === 'Composante de',
      cible: { col: 'Structure_cible', source: 'structures', placeholder: 'Rechercher une structure…' }, defaut: { Type_relation: 'Composante de' } },
    contactsStructure: { titre: 'Contacts', ajouter: 'Ajouter un contact', table: 'rattachements', parent: 'Structure',
      cible: { col: 'Personne', source: 'personnes', placeholder: 'Rechercher un contact…' },
      extras: [{ col: 'Fonction', placeholder: 'Fonction (facultatif)' }], defaut: { Type_lien: 'Contact CRM', Confidentialite: 'Restreint' } },
    acteurs: { titre: 'Acteurs', aide: 'Partenaires externes et entités du Cluster.', ajouter: 'Ajouter un acteur', table: 'acteursOpportunites', parent: 'Opportunite',
      acteur: true, extras: [{ col: 'Role', choix: 'participants.Role' }] },
    parties: { titre: 'Parties prenantes', aide: 'Titulaires, partenaires et entités du Cluster.', ajouter: 'Ajouter une partie prenante', table: 'partiesPrenantes', parent: 'Projet',
      acteur: true, extras: [{ col: 'Role', choix: 'partiesPrenantes.Role' }] },
    participants: { titre: 'Participants', ajouter: 'Ajouter un participant', table: 'participants', parent: 'Interaction',
      acteur: true, extras: [{ col: 'Role', choix: 'participants.Role' }],
      // Le côté se déduit du rôle : le Cluster n'est jamais saisi comme partenaire.
      completer: (c) => { if (c.Role) c.Cote = /cluster/i.test(c.Role) ? 'Cluster' : 'Partenaire'; } },
  };
  const ROLES_PROJET = ['Titulaire', 'Co-titulaire', 'Partenaire', 'Contact partenaire', 'Contact Cluster', 'Établissement Cluster', 'Laboratoire Cluster', 'Équipe Cluster'];

  // ---- Champs visibles par type de fiche, ligne par ligne ----
  const SPECS = {
    personnes: { lignes: [['Prenom', 'Nom'], ['Labellise_SequoIA'], ['IdHAL', 'ORCID', 'LinkedIn'], ['Thematiques'], ['Commentaire']],
      listes: [L.rattachementsPersonne, L.coordonnees] },
    structures: { lignes: [['Nom', 'Sigle'], ['Nature', 'Taille'], ['Categories'], ['Site_web'], ['Description'], ['Thematiques'], ['Secteurs']],
      listes: [L.composanteDe, L.contactsStructure] },
    opportunites: { lignes: [['Titre'], ['Statut', 'Priorite', 'Echeance'], ['Responsable', 'Sous_mission'], ['Description'], ['Besoin_qualifie'],
      ['Thematiques'], ['Dispositifs'], ['Montant_estime', 'Date_debut_collaboration', 'Date_revue']], listes: [L.acteurs] },
    projets: { lignes: [['Titre', 'Acronyme'], ['Type', 'Type_chaire', 'Statut'], ['Responsable_suivi', 'Priorite', 'Date_revue'],
      ['Date_debut_reelle', 'Date_fin_prevue'], ['URL'], ['Objectifs'], ['Description'], ['Thematiques'], ['Dispositifs']], listes: [L.parties] },
    interactions: { lignes: [['Date', 'Type', 'Prochaine_echeance'], ['Objet'], ['Compte_rendu'], ['Suites'], ['Opportunites'], ['Projets'], ['Thematiques']],
      listes: [L.participants] },
    technologies: { lignes: [['Nom'], ['Type', 'Statut_valorisation', 'Validation_scientifique'], ['Type_lien', 'URL_source'], ['Description'],
      ['Thematiques'], ['Porteurs'], ['Structures_detentrices'], ['TRL', 'Alignement_indicatif_sur_3', 'Famille_brevet'], ['Opportunites'], ['Projets']] },
    taches: { lignes: [['Titre'], ['Statut', 'Priorite', 'Echeance'], ['Responsables'], ['Opportunite', 'Projet'], ['Personnes_concernees'],
      ['Structures_concernees'], ['Commentaire']] },
  };
  const LIBELLES = {
    Prenom: 'Prénom', Nom: 'Nom', IdHAL: 'IdHAL', ORCID: 'ORCID', LinkedIn: 'LinkedIn', Labellise_SequoIA: 'Chercheur labellisé SequoIA',
    Thematiques: 'Piliers, axes et thématiques', Commentaire: 'Commentaire', Sigle: 'Sigle', Nature: 'Nature', Taille: 'Taille',
    Categories: 'Catégorie de recherche', Site_web: 'Site web', Description: 'Description', Secteurs: 'Secteurs', Titre: 'Titre',
    Statut: 'Statut', Priorite: 'Priorité', Echeance: 'Échéance', Responsable: 'Responsable', Responsable_suivi: 'Responsable du suivi',
    Sous_mission: 'Mission ou sous-mission', Besoin_qualifie: 'Besoin qualifié', Dispositifs: 'Dispositifs', Montant_estime: 'Montant estimé (€)',
    Date_debut_collaboration: 'Début de collaboration', Date_revue: 'Prochaine revue', Acronyme: 'Acronyme', Type: 'Type', Type_chaire: 'Type de chaire',
    Date_debut_reelle: 'Début', Date_fin_prevue: 'Fin prévue', URL: 'Page officielle', Objectifs: 'Objectifs', Date: 'Date',
    Prochaine_echeance: 'Prochaine échéance', Objet: 'Objet', Compte_rendu: 'Compte rendu (Markdown)', Suites: 'Suites', Opportunites: 'Opportunités liées',
    Projets: 'Projets liés', Statut_valorisation: 'Statut de valorisation', Validation_scientifique: 'Validation scientifique', Type_lien: 'Type de lien',
    URL_source: 'Lien de publication (HAL, dépôt…)', Porteurs: 'Porteurs', Structures_detentrices: 'Structures détentrices', TRL: 'TRL (1 à 9)',
    Alignement_indicatif_sur_3: 'Alignement (1 à 3)', Famille_brevet: 'Famille de brevets', Responsables: 'Responsables', Opportunite: 'Opportunité',
    Projet: 'Projet', Personnes_concernees: 'Personnes concernées', Structures_concernees: 'Structures concernées', Confidentialite: 'Confidentialité',
  };
  const LONGS = /^(Description|Commentaire|Compte_rendu|Suites|Objectifs|Besoin_qualifie|Contexte_contraintes|Synthese|Besoins_exprimes|Justification_rattachement|Note_verification|Propriete_intellectuelle)$/;
  const libelle = (c, f) => LIBELLES[c] || (f && f.label && f.label !== c ? f.label : c.replaceAll('_', ' '));

  // ---- Référentiels proposés dans les sélecteurs ----
  function items(ctx, table, k, col) {
    if (!ctx.db.disponible(table)) return null;
    let lignes = ctx.db.lignes(table).filter((x) => !x.Archive);
    if (table === 'thematiques') {
      lignes = lignes.filter((t) => t.Actif !== false);
      if (k === 'technologies') lignes = lignes.filter((t) => /^P[1-3](\.\d+)?$/.test(t.Code || ''));
    }
    return lignes.map((x) => ({
      id: x.id,
      label: table === 'personnes' ? Hub.relations.nomPersonne(x) : table === 'thematiques' && Hub.exploration ? Hub.exploration.nom(x) : x.Nom || x.Titre || x.Objet || x.Code || String(x.id),
      sous: table === 'thematiques' ? x.Code || '' : table === 'structures' ? x.Sigle && x.Sigle !== x.Nom ? x.Sigle : x.Nature || '' : table === 'personnes' ? sousPersonne(ctx, x.id) : x.Statut || '',
    })).sort((a, b) => (table === 'thematiques' ? Hub.comparerFr(a.sous, b.sous) : 0) || Hub.comparerFr(a.label, b.label));
  }
  function sousPersonne(ctx, id) {
    const st = (ctx.rel.index().rattachementsParPersonne.get(id) || []).map((r) => ctx.rel.nomStructure(r.Structure)).filter(Boolean);
    return st.slice(0, 2).join(', ');
  }
  const tableDe = (ctx, physique) => Object.keys(ctx.db.etat.physiques).find((t) => ctx.db.etat.physiques[t] === physique);

  // Sélecteur à valeur unique : recherche plein texte, la valeur est dans le champ caché.
  function choixUnique(nom, source, liste, valeur, placeholder) {
    const it = liste.find((i) => i.cle === String(valeur)) || null;
    return html`<div class="choix-unique" data-choix="${source}">
      <input type="hidden" name="${nom}" value="${it ? it.cle : ''}">
      <input type="search" class="choix-saisie" value="${it ? it.label : ''}" placeholder="${placeholder || 'Rechercher…'}" autocomplete="off" aria-label="${placeholder || 'Rechercher'}">
      <ul class="propositions" hidden></ul></div>`;
  }

  // ---- Un champ de la fiche ----
  function champ(ctx, k, row, col, sources) {
    const { id: c, fields: f } = col;
    const [type, cible] = f.type.split(':');
    const v = row[c];
    const nom = 'f_' + c;
    const lab = libelle(c, f);
    let w = {}; try { w = JSON.parse(f.widgetOptions || '{}'); } catch (e) { w = {}; }
    const choix = w.choices && w.choices.length ? w.choices : c === 'Type_chaire' ? ['International', 'Experienced', 'Junior'] : Hub.schema.VOCABULAIRES[k + '.' + c] || [];
    let vue, lire;
    if (type === 'Ref' || type === 'RefList') {
      const t = tableDe(ctx, cible);
      const liste = t && items(ctx, t, k, c);
      if (!liste) return { c, vue: html`<div class="f-champ"><span class="f-label">${lab}</span><small class="meta">Référentiel indisponible</small></div>` };
      if (type === 'RefList') {
        const ids = Array.isArray(v) ? v : [];
        vue = selecteur(nom, liste, ids, 'Ajouter…');
        lire = (form) => {
          const choisis = lireSelecteur(form, nom);
          // Les valeurs hors liste (archivées, inaccessibles) sont conservées.
          return [...ids.filter((i) => choisis.includes(i) || !liste.some((x) => x.id === i)), ...choisis.filter((i) => !ids.includes(i))];
        };
      } else {
        const src = 'ref:' + t + ':' + c;
        sources[src] = liste.map((x) => ({ ...x, cle: String(x.id) }));
        if (v && !liste.some((x) => x.id === v)) sources[src].unshift({ cle: String(v), id: v, label: 'Valeur actuelle hors liste' });
        vue = choixUnique(nom, src, sources[src], v || '', 'Rechercher…');
        lire = (form) => Number(form.elements.namedItem(nom).value) || 0;
      }
    } else if (type === 'Bool') {
      return { c, large: true, vue: html`<label class="f-bascule"><input type="checkbox" name="${nom}" ${v ? 'checked' : ''}> ${lab}</label>`,
        lire: (form) => form.elements.namedItem(nom).checked };
    } else if (type === 'ChoiceList') {
      const vals = Array.isArray(v) ? v : [];
      vue = html`<div class="f-puces">${[...new Set([...choix, ...vals])].map((x) => html`<label><input type="checkbox" name="${nom}" value="${x}" ${vals.includes(x) ? 'checked' : ''}><span>${x}</span></label>`)}</div>`;
      lire = (form) => new FormData(form).getAll(nom);
    } else if (choix.length) {
      vue = html`<select name="${nom}">${options([...new Set([...choix, ...(v ? [v] : [])])], v, '—')}</select>`;
      lire = (form) => form.elements.namedItem(nom).value || null;
    } else if (type === 'Date' || (type === 'DateTime')) {
      vue = html`<input type="date" name="${nom}" value="${dateVersChamp(v)}">`;
      lire = (form) => {
        const x = form.elements.namedItem(nom).value;
        if (x === dateVersChamp(v)) return v;
        if (!x) return null;
        return type === 'DateTime' ? Hub.minuitParis(champVersDate(x)) : champVersDate(x);
      };
    } else if (type === 'Int' || type === 'Numeric') {
      vue = html`<input type="number" name="${nom}" step="${type === 'Int' ? '1' : 'any'}" value="${v ?? ''}">`;
      lire = (form) => { const x = form.elements.namedItem(nom).value; return x === '' ? null : Number(x); };
    } else if (LONGS.test(c) || String(v || '').includes('\n') || String(v || '').length > 160) {
      vue = html`<textarea name="${nom}" rows="${c === 'Compte_rendu' ? 8 : 3}">${String(v ?? '').replace(/\r\n?/g, '\n')}</textarea>`;
      lire = (form) => form.elements.namedItem(nom).value;
    } else {
      const url = /^(URL|URL_source|Site_web|LinkedIn)$/.test(c);
      vue = html`<input name="${nom}" type="${url ? 'url' : 'text'}" value="${v ?? ''}" ${/^(Nom|Titre|Objet)$/.test(c) ? 'required' : ''}>`;
      lire = (form) => form.elements.namedItem(nom).value;
    }
    return { c, vue: html`<label class="f-champ"><span class="f-label">${lab}</span>${vue}</label>`, lire, large: type === 'RefList' || LONGS.test(c) };
  }

  // ---- Une liste de liens ----
  function itemsActeurs(ctx) {
    const p = (items(ctx, 'personnes') || []).map((x) => ({ ...x, cle: 'p' + x.id, label: x.label, sous: 'Contact' + (x.sous ? ' · ' + x.sous : '') }));
    const s = (items(ctx, 'structures') || []).map((x) => ({ ...x, cle: 's' + x.id, sous: 'Structure' + (x.sous ? ' · ' + x.sous : '') }));
    return [...s, ...p];
  }
  function ligneListe(spec, i, cle, row, sources, choixRoles) {
    const n = (col) => `l${i}_${cle}_${col}`;
    let principal;
    if (spec.acteur) {
      const v = row.Personne ? 'p' + row.Personne : row.Structure ? 's' + row.Structure : '';
      principal = choixUnique(n('acteur'), 'acteurs', sources.acteurs, v, 'Rechercher un contact ou une structure…');
    } else if (spec.cible) {
      principal = choixUnique(n(spec.cible.col), spec.cible.source, sources[spec.cible.source], row[spec.cible.col] || '', spec.cible.placeholder);
    } else {
      principal = html`<input name="${n(spec.texte.col)}" value="${row[spec.texte.col] || ''}" placeholder="${spec.texte.placeholder}" aria-label="${spec.texte.placeholder}">`;
    }
    const extras = (spec.extras || []).map((x) => (x.choix
      ? html`<select name="${n(x.col)}" aria-label="${libelle(x.col)}">${options([...new Set([...(choixRoles[x.col] || []), ...(row[x.col] ? [row[x.col]] : [])])], row[x.col] || '', libelle(x.col) === 'Role' ? 'Rôle…' : '—')}</select>`
      : html`<input name="${n(x.col)}" value="${row[x.col] || ''}" placeholder="${x.placeholder || libelle(x.col)}" aria-label="${x.placeholder || libelle(x.col)}">`));
    return html`<div class="f-ligne" data-cle="${cle}">${principal}${extras}
      <button type="button" class="btn-icone f-retirer" data-retirer aria-label="Retirer" title="Retirer">×</button></div>`;
  }

  async function preparer(ctx, k, row) {
    const spec = SPECS[k] || { lignes: [] };
    const colonnes = await ctx.db.colonnesEdition(k);
    const parId = new Map(colonnes.map((c) => [c.id, c]));
    const sources = {};
    const champs = [];
    const lignesVues = spec.lignes.map((ligne) => {
      const cs = ligne.filter((c) => parId.has(c) && Object.hasOwn(row, c)).map((c) => champ(ctx, k, row, parId.get(c), sources));
      champs.push(...cs);
      return cs.length ? html`<div class="f-rangee f-${Math.min(cs.length, 3)}${cs.some((x) => x.large) && cs.length === 1 ? ' f-large' : ''}">${cs.map((x) => x.vue)}</div>` : '';
    });
    const vus = new Set(spec.lignes.flat());
    const autres = colonnes.filter((c) => !vus.has(c.id) && Object.hasOwn(row, c.id) && !['Archive', 'Confidentialite'].includes(c.id)).map((c) => champ(ctx, k, row, c, sources));
    champs.push(...autres);
    const acces = ['Confidentialite', 'Archive'].filter((c) => parId.has(c) && Object.hasOwn(row, c)).map((c) => champ(ctx, k, row, parId.get(c), sources));
    champs.push(...acces);

    // Listes de liens.
    const listes = [];
    for (const [i, l] of (spec.listes || []).entries()) {
      if (!ctx.db.disponible(l.table)) continue;
      if (l.acteur && !sources.acteurs) sources.acteurs = itemsActeurs(ctx);
      if (l.cible && !sources[l.cible.source]) sources[l.cible.source] = (items(ctx, l.cible.source) || []).map((x) => ({ ...x, cle: String(x.id) }));
      const choixRoles = {};
      for (const x of l.extras || []) {
        if (!x.choix) continue;
        if (Array.isArray(x.choix)) choixRoles[x.col] = x.choix;
        else {
          const [t, col] = x.choix.split('.');
          const base = await ctx.db.choix(l.table, col);
          choixRoles[x.col] = [...new Set([...(t === 'partiesPrenantes' ? ROLES_PROJET : Hub.schema.VOCABULAIRES[x.choix] || []), ...base])];
        }
      }
      const existantes = ctx.db.lignes(l.table).filter((r) => r[l.parent] === row.id && !r.Archive && (!l.filtre || l.filtre(r)));
      listes.push({ i, spec: l, existantes, choixRoles });
    }
    const vueListes = listes.map(({ i, spec: l, existantes, choixRoles }) => html`
      <section class="f-liste" data-liste="${i}">
        <h3>${l.titre} <span class="compte" data-compte>${existantes.length}</span></h3>
        ${l.aide ? html`<p class="f-aide">${l.aide}</p>` : ''}
        <div class="f-lignes">${existantes.map((r) => ligneListe(l, i, String(r.id), r, sources, choixRoles))}</div>
        <template>${ligneListe(l, i, '__N__', l.cible || l.acteur ? {} : { ...(l.defaut || {}) }, sources, choixRoles)}</template>
        <button type="button" class="btn petit f-ajouter" data-ajouter>+ ${l.ajouter}</button>
      </section>`);

    const corps = html`<div class="f-fiche">${lignesVues}</div>
      ${vueListes}
      ${autres.length ? html`<details class="f-replie"><summary>Plus de champs <span class="compte">${autres.length}</span></summary><div class="f-fiche">${autres.map((x) => html`<div class="f-rangee f-1">${x.vue}</div>`)}</div></details>` : ''}
      ${acces.length ? html`<details class="f-replie"><summary>Accès et archivage</summary><div class="f-rangee f-2">${acces.map((x) => x.vue)}</div></details>` : ''}`;

    function lire(form) {
      const patch = {};
      const erreurs = [];
      for (const x of champs) {
        if (!x.lire) continue;
        const val = x.lire(form);
        const avant = row[x.c];
        const egal = JSON.stringify(val ?? null) === JSON.stringify(avant ?? null) || ((val === '' || val === false) && !avant);
        if (!egal) patch[x.c] = typeof val === 'string' && /^(Nom|Titre|Objet|Prenom|Sigle)$/.test(x.c) ? val.trim() : val;
      }
      const ops = [];
      for (const { i, spec: l, existantes } of listes) {
        const zone = form.querySelector(`[data-liste="${i}"]`);
        for (const el of zone.querySelectorAll('.f-ligne')) {
          const cle = el.dataset.cle;
          const val = (col) => form.elements.namedItem(`l${i}_${cle}_${col}`)?.value ?? '';
          const champsLigne = {};
          if (l.acteur) {
            const a = val('acteur');
            champsLigne.Personne = a.startsWith('p') ? Number(a.slice(1)) : 0;
            champsLigne.Structure = a.startsWith('s') ? Number(a.slice(1)) : 0;
          } else if (l.cible) champsLigne[l.cible.col] = Number(val(l.cible.col)) || 0;
          else champsLigne[l.texte.col] = val(l.texte.col).trim();
          for (const x of l.extras || []) champsLigne[x.col] = val(x.col).trim() || (x.choix ? null : '');
          if (l.completer) l.completer(champsLigne);
          const vide = l.acteur ? !champsLigne.Personne && !champsLigne.Structure : l.cible ? !champsLigne[l.cible.col] : !champsLigne[l.texte.col];
          const existante = existantes.find((r) => String(r.id) === cle);
          if (el.classList.contains('retiree')) {
            if (existante) ops.push({ type: 'modifier', table: l.table, id: existante.id, champs: { Archive: true } });
            continue;
          }
          if (l.table === 'coordonnees' && champsLigne.Type === 'Email' && champsLigne.Valeur && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(champsLigne.Valeur)) {
            erreurs.push(`Adresse e-mail invalide : ${champsLigne.Valeur}`);
          }
          if (existante) {
            if (vide) { ops.push({ type: 'modifier', table: l.table, id: existante.id, champs: { Archive: true } }); continue; }
            const diff = {};
            for (const [c, v] of Object.entries(champsLigne)) if ((v || null) !== (existante[c] || null)) diff[c] = v;
            if (Object.keys(diff).length) ops.push({ type: 'modifier', table: l.table, id: existante.id, champs: diff });
          } else if (!vide) {
            ops.push({ type: 'creer', table: l.table, champs: { ...(l.defaut || {}), ...champsLigne, [l.parent]: row.id, Confidentialite: (l.defaut && l.defaut.Confidentialite) || row.Confidentialite || 'Restreint' } });
          }
        }
      }
      return { patch, ops, erreurs };
    }

    function activer(zone) {
      activerSelecteurs(zone);
      let n = 0;
      const majCompte = (liste) => { liste.querySelector('[data-compte]').textContent = liste.querySelectorAll('.f-ligne:not(.retiree)').length; };
      zone.addEventListener('click', (e) => {
        const plus = e.target.closest('[data-ajouter]');
        if (plus) {
          const liste = plus.closest('.f-liste');
          const tpl = liste.querySelector('template');
          const div = document.createElement('div');
          div.innerHTML = tpl.innerHTML.replaceAll('__N__', 'n' + (++n));
          const ligne = div.firstElementChild;
          liste.querySelector('.f-lignes').appendChild(ligne);
          majCompte(liste);
          (ligne.querySelector('.choix-saisie') || ligne.querySelector('input'))?.focus();
          return;
        }
        const moins = e.target.closest('[data-retirer]');
        if (moins) {
          const ligne = moins.closest('.f-ligne');
          if (ligne.dataset.cle.startsWith('n')) ligne.remove();
          else {
            const retiree = ligne.classList.toggle('retiree');
            moins.textContent = retiree ? '↺' : '×';
            moins.title = retiree ? 'Annuler le retrait' : 'Retirer';
            moins.setAttribute('aria-label', moins.title);
            ligne.querySelectorAll('input, select').forEach((x) => { if (x !== moins) x.disabled = retiree; });
          }
          majCompte(moins.closest('.f-liste') || zone);
        }
      });
      // Sélecteurs à valeur unique (délégation : les lignes ajoutées en profitent aussi).
      const fermer = (bloc) => { const l = bloc.querySelector('.propositions'); l.hidden = true; l.innerHTML = ''; };
      zone.addEventListener('input', (e) => {
        const saisie = e.target.closest('.choix-saisie');
        if (!saisie) return;
        const bloc = saisie.closest('.choix-unique');
        const liste = sources[bloc.dataset.choix] || [];
        const q = saisie.value;
        if (!q.trim()) { bloc.querySelector('input[type=hidden]').value = ''; fermer(bloc); return; }
        const res = liste.filter((i) => Hub.contient(i.label + ' ' + (i.sous || ''), q)).slice(0, 8);
        const ul = bloc.querySelector('.propositions');
        ul.innerHTML = res.map((i) => String(html`<li data-cle="${i.cle}">${i.label}${i.sous ? html` <small>${i.sous}</small>` : ''}</li>`)).join('');
        ul.hidden = !res.length;
      });
      zone.addEventListener('mousedown', (e) => {
        const li = e.target.closest('.choix-unique .propositions li');
        if (!li) return;
        e.preventDefault();
        const bloc = li.closest('.choix-unique');
        const it = (sources[bloc.dataset.choix] || []).find((i) => i.cle === li.dataset.cle);
        bloc.querySelector('input[type=hidden]').value = it.cle;
        bloc.querySelector('.choix-saisie').value = it.label;
        fermer(bloc);
        const suivant = bloc.parentElement.querySelector('.choix-unique ~ input:not([type=hidden]), .choix-unique ~ select');
        if (suivant && bloc.closest('.f-ligne')) suivant.focus();
      });
      zone.addEventListener('keydown', (e) => {
        const saisie = e.target.closest('.choix-saisie');
        if (!saisie || e.key !== 'Enter') return;
        const li = saisie.closest('.choix-unique').querySelector('.propositions:not([hidden]) li');
        e.preventDefault();
        if (li) li.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      });
      zone.addEventListener('focusout', (e) => {
        const saisie = e.target.closest('.choix-saisie');
        if (!saisie) return;
        setTimeout(() => {
          const bloc = saisie.closest('.choix-unique');
          if (!bloc) return;
          // Un texte libre ne vaut pas sélection : on revient à la valeur retenue.
          const cle = bloc.querySelector('input[type=hidden]').value;
          const it = (sources[bloc.dataset.choix] || []).find((i) => i.cle === cle);
          saisie.value = it ? it.label : '';
          fermer(bloc);
        }, 150);
      });
    }
    return { corps, lire, activer, listes };
  }

  Hub.formulaires = { preparer, SPECS };
})(typeof window !== 'undefined' ? window : globalThis);
