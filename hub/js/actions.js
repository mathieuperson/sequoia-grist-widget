// SequoIA Hub — actions d'écriture déclenchées depuis n'importe quel espace.
// Un bouton porte data-action="…" et ses paramètres en data-* ; app.js
// délègue le clic ici. Chaque action valide la saisie, écrit par la couche
// de données (jamais directement dans Grist) et signale le résultat.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, toast, modale, options, selecteur, activerSelecteurs, lireSelecteur, dateVersChamp, champVersDate } = Hub.ui;

  const nombre = (v) => (v === undefined || v === '' || v === null ? null : Number(v));

  function itemsStructures(ctx) {
    return ctx.db.lignes('structures').filter((s) => !s.Archive).map((s) => ({ id: s.id, label: s.Nom || `#${s.id}`, sous: s.Sigle || s.Nature || '' }))
      .sort((a, b) => Hub.comparerFr(a.label, b.label));
  }
  function itemsPersonnes(ctx) {
    const I = ctx.rel.index();
    return ctx.db.lignes('personnes').filter((p) => !p.Archive).map((p) => {
      const st = (I.rattachementsParPersonne.get(p.id) || []).map((r) => ctx.rel.nomStructure(r.Structure)).filter(Boolean);
      return { id: p.id, label: Hub.relations.nomPersonne(p), sous: st.slice(0, 2).join(', ') };
    }).sort((a, b) => Hub.comparerFr(a.label, b.label));
  }
  function itemsOpportunites(ctx) {
    return ctx.db.lignes('opportunites').map((o) => ({ id: o.id, label: o.Titre || `#${o.id}`, sous: o.Statut || 'statut à fixer' }));
  }

  async function basculerTache(ctx, d) {
    const t = ctx.db.parId('taches', nombre(d.id));
    if (!t) return;
    const champs = Hub.metier.basculerTache(t, Hub.maintenant());
    await ctx.db.modifier('taches', t.id, champs);
    toast(champs.Statut === 'Réalisée' ? 'Tâche réalisée ✓' : 'Tâche rouverte');
  }

  function contexteTravail(ctx, d) {
    const projet = d.projet && ctx.db.parId('projets', nombre(d.projet));
    const mission = ctx.db.parId('missions', nombre(d.mission || projet?.Sous_mission));
    if (mission?.Niveau === 1) {
      const sous = Hub.domaines.missionsDomaine(ctx, d.domaine).sous.filter(s => s.Parent === mission.id);
      return html`<label>Sous-mission<select required name="Sous_mission"><option value="">Choisir une sous-mission</option>
        ${sous.map(s => html`<option value="${s.id}">${s.Nom}</option>`)}</select></label>`;
    }
    return html`${projet ? html`<p>Projet · ${projet.Titre}</p>` : ''}
      ${mission?.Niveau === 2 ? html`<p>Sous-mission · ${mission.Nom}</p><input type="hidden" name="Sous_mission" value="${mission.id}">` : ''}`;
  }

  async function formulaireTache(ctx, d) {
    const t = d.id ? ctx.db.parId('taches', nombre(d.id)) : null;
    const [statuts, priorites] = await Promise.all([ctx.db.choix('taches', 'Statut'), ctx.db.choix('taches', 'Priorite')]);
    const v = t || { Statut: 'À faire', Priorite: 'Normale', Opportunite: nombre(d.opportunite), Interaction: nombre(d.interaction), Projet: nombre(d.projet),
      Structures_concernees: d.structure ? [nombre(d.structure)] : [], Personnes_concernees: d.personne ? [nombre(d.personne)] : [] };
    const corps = html`
      ${!t ? contexteTravail(ctx, d) : ''}<label>Titre<input name="Titre" required value="${v.Titre || ''}" maxlength="300"></label>
      <div class="ligne3">
        <label>Statut<select name="Statut">${options(statuts, v.Statut)}</select></label>
        <label>Priorité<select name="Priorite">${options(priorites, v.Priorite, '—')}</select></label>
        <label>Échéance<input type="date" name="Echeance" value="${dateVersChamp(v.Echeance)}"></label>
      </div>
      <label>Opportunité<select name="Opportunite"><option value="">—</option>${itemsOpportunites(ctx).map((o) => html`<option value="${o.id}" ${o.id === v.Opportunite ? 'selected' : ''}>${o.label}</option>`)}</select></label>
      <label>Structures concernées${selecteur('structures', itemsStructures(ctx), v.Structures_concernees, 'Ajouter une structure…')}</label>
      <label>Personnes concernées${selecteur('personnes', itemsPersonnes(ctx), v.Personnes_concernees, 'Ajouter une personne…')}</label>
      <label>Commentaire<textarea name="Commentaire" rows="3">${v.Commentaire || ''}</textarea></label>`;
    const m = modale({
      titre: t ? 'Modifier la tâche' : 'Nouvelle tâche',
      corps,
      async valider(form) {
        const f = new FormData(form);
        const champs = {
          Titre: String(f.get('Titre') || '').trim(), Statut: f.get('Statut') || 'À faire', Priorite: f.get('Priorite') || null,
          Echeance: champVersDate(f.get('Echeance')), Commentaire: String(f.get('Commentaire') || ''),
          Opportunite: nombre(f.get('Opportunite')) || 0,
          Structures_concernees: lireSelecteur(form, 'structures'), Personnes_concernees: lireSelecteur(form, 'personnes'),
        };
        if (!t) Object.assign(champs, { Type: 'Action', Interaction: v.Interaction || 0, Projet: v.Projet || 0 });
        if (!t && f.get('Sous_mission')) champs.Sous_mission = nombre(f.get('Sous_mission'));
        if (champs.Statut === 'Réalisée' && !(t && t.Date_realisation)) champs.Date_realisation = Hub.aujourdhuiDate();
        const erreurs = Hub.metier.validerTache(champs);
        if (erreurs.length) return erreurs;
        if (t) await ctx.db.modifier('taches', t.id, champs); else await ctx.db.creer('taches', champs);
        toast(t ? 'Tâche enregistrée ✓' : 'Tâche créée ✓');
        return [];
      },
    });
    activerSelecteurs(m);
  }

  // Création d'une interaction et de ses participants, en un seul lot.
  // Les partenaires externes et les entités du Cluster sont saisis à part :
  // le Cluster n'est jamais renseigné comme partenaire.
  async function formulaireInteraction(ctx, d) {
    const types = await ctx.db.choix('interactions', 'Type');
    const sujets = ctx.db.lignes('thematiques').filter(t=>!t.Archive && t.Actif!==false)
      .map(t=>({id:t.id,label:t.Nom_FR||t.Code,sous:t.Code}));
    const auj = dateVersChamp(Hub.aujourdhuiDate());
    const corps = html`${contexteTravail(ctx, d)}
      <div class="ligne3">
        <label>Date<input type="date" name="Date" required value="${auj}"></label>
        <label>Type<select name="Type">${options(types, d.reunion && types.includes('Réunion') ? 'Réunion' : 'Visio', '—')}</select></label>
        <label>Prochaine échéance<input type="date" name="Prochaine_echeance"></label>
      </div>
      <label>Objet<input name="Objet" required maxlength="300"></label>
      <label>Structures partenaires${selecteur('partenaires', itemsStructures(ctx), d.structure ? [nombre(d.structure)] : [], 'Ajouter une structure partenaire…')}</label>
      <label>Contacts partenaires${selecteur('contacts', itemsPersonnes(ctx), d.personne ? [nombre(d.personne)] : [], 'Ajouter un contact…')}</label>
      <label>Établissement, laboratoire ou équipe du Cluster${selecteur('cluster', itemsStructures(ctx), [], 'Ajouter une entité du Cluster…')}</label>
      <label>Contacts du Cluster${selecteur('contactsCluster', itemsPersonnes(ctx), [], 'Ajouter un contact du Cluster…')}</label>
      <label>Opportunités liées${selecteur('opportunites', itemsOpportunites(ctx), d.opportunite ? [nombre(d.opportunite)] : [], 'Lier une opportunité…')}</label>
      ${sujets.length ? html`<label>Thématiques scientifiques${selecteur('themes', sujets, d.thematique ? [nombre(d.thematique)] : [], 'Associer une thématique…')}</label>` : ''}
      <label>Compte rendu <small>(Markdown)</small><textarea name="Compte_rendu" rows="7"></textarea></label>
      <label>Suites<textarea name="Suites" rows="2"></textarea></label>`;
    const m = modale({
      titre: 'Nouvelle interaction',
      libelleValider: 'Créer',
      corps,
      async valider(form) {
        const f = new FormData(form);
        const jour = champVersDate(f.get('Date'));
        // Une date sans heure : minuit à Paris, comme les interactions reprises.
        const date = Hub.minuitParis(jour);
        const champs = {
          Date: date, Type: f.get('Type') || null, Objet: String(f.get('Objet') || '').trim(),
          Compte_rendu: String(f.get('Compte_rendu') || ''), Suites: String(f.get('Suites') || ''),
          Prochaine_echeance: champVersDate(f.get('Prochaine_echeance')),
          Opportunites: lireSelecteur(form, 'opportunites'), Confidentialite: 'Restreint',
        };
        if (f.get('Sous_mission')) champs.Sous_mission = nombre(f.get('Sous_mission'));
        const themes = sujets.length ? lireSelecteur(form, 'themes') : [];
        if (themes.length) champs.Thematiques = themes;
        if (d.projet) champs.Projets = [nombre(d.projet)];
        const participants = [
          ...lireSelecteur(form, 'partenaires').map((id) => ({ Structure: id, Role: 'Partenaire', Cote: 'Partenaire' })),
          ...lireSelecteur(form, 'contacts').map((id) => ({ Personne: id, Role: 'Contact partenaire', Cote: 'Partenaire', Confidentialite: 'Restreint' })),
          ...lireSelecteur(form, 'cluster').map((id) => ({ Structure: id, Role: roleCluster(ctx, id), Cote: 'Cluster' })),
          ...lireSelecteur(form, 'contactsCluster').map((id) => ({ Personne: id, Role: 'Contact Cluster', Cote: 'Cluster', Confidentialite: 'Restreint' })),
        ];
        const erreurs = Hub.metier.validerInteraction(champs, participants);
        if (erreurs.length) return erreurs;
        const [id] = await ctx.db.executer([
          {type:'creer',table:'interactions',idTemporaire:-1,champs},
          ...participants.map(p=>({type:'creer',table:'participants',champs:{Interaction:-1,...p}})),
        ]);
        toast('Interaction créée ✓');
        if (!d.reseau) ctx.naviguer(`interactions/${id}`);
        return [];
      },
    });
    activerSelecteurs(m);
  }
  // Rôle d'une entité du Cluster d'après ses catégories (laboratoire, équipe).
  function roleCluster(ctx, id) {
    const s = ctx.db.parId('structures', id);
    const cats = (s && s.Categories) || [];
    if (cats.includes('Equipe')) return 'Équipe Cluster';
    if (cats.includes('Laboratoire')) return 'Laboratoire Cluster';
    return 'Établissement Cluster';
  }

  // Changement de statut : le dossier et son historique, dans le même lot.
  // La date de transition est celle du changement, observée maintenant.
  async function changerStatut(ctx, d) {
    const projet = d.action==='statut-projet';
    const table = projet ? 'projets' : 'opportunites';
    const historique = projet ? 'historiqueProjets' : 'historiqueOpportunites';
    const o = ctx.db.parId(table,nombre(d.id));
    if (!o || o.Archive) return;
    if (!ctx.db.disponible(historique)) throw new Hub.ErreurDonnees('Historique des statuts indisponible.');
    const statuts = await ctx.db.choix(table, 'Statut');
    const corps = html`<p class="aide">Statut actuel : <strong>${o.Statut || 'à fixer'}</strong></p>
      <label>Nouveau statut<select name="Statut" required>${options(statuts.filter((s) => s !== o.Statut), d.statut || '', '—')}</select></label>
      <label>Motif <small>(facultatif)</small><input name="Motif" maxlength="300"></label>`;
    modale({
      titre: 'Changer le statut',
      corps,
      async valider(form) {
        const f = new FormData(form);
        const statut = f.get('Statut');
        if (!statuts.includes(statut) || statut===o.Statut) return ['Choisissez un nouveau statut.'];
        if (ctx.db.parId(table,o.id)?.Statut!==o.Statut) return ['Le statut a changé. Rouvrez ce formulaire.'];
        await ctx.db.executer([
          {type:'modifier',table,id:o.id,champs:{Statut:statut}},
          {type:'creer',table:historique,champs:{
            [projet?'Projet':'Opportunite']:o.id, Ancien_statut:o.Statut||null,Nouveau_statut:statut,
            Date_transition:Hub.maintenant(),Motif:String(f.get('Motif')||''),Confidentialite:o.Confidentialite||'Restreint',
          }},
        ]);
        toast('Statut mis à jour ✓');
        return [];
      },
    });
  }

  async function pilotage(ctx, d) {
    const table = d.table; // opportunites | projets
    const r = ctx.db.parId(table, nombre(d.id));
    if (!r) return;
    const priorites = await ctx.db.choix(table, 'Priorite');
    modale({
      titre: 'Priorité et date de revue',
      corps: html`<div class="ligne3"><label>Priorité<select name="Priorite">${options(priorites, r.Priorite, '—')}</select></label>
        <label>Prochaine revue<input type="date" name="Date_revue" value="${dateVersChamp(r.Date_revue)}"></label></div>`,
      async valider(form) {
        const f = new FormData(form);
        await ctx.db.modifier(table, r.id, { Priorite: f.get('Priorite') || null, Date_revue: champVersDate(f.get('Date_revue')) });
        toast('Pilotage enregistré ✓');
        return [];
      },
    });
  }

  async function ajouterIngenieur(ctx) {
    const pool = Hub.relations.structurePool(ctx.db);
    if (!pool || !ctx.db.disponible('rattachements') || !ctx.db.disponible('personnes')) {
      throw new Hub.ErreurDonnees('Le référentiel du pool n’est pas disponible.');
    }

    const personnes = itemsPersonnes(ctx);
    const types = await ctx.db.choix('rattachements', 'Type_lien');
    // Le libellé de repli est proposé seulement si Grist ne fournit aucun type.
    const choixTypes = types.length ? types : ['Membre'];
    const typesMembres = choixTypes.find((type) => Hub.normaliser(type) === 'membre');
    const corps = html`
      <label>Personne existante<select name="Personne"><option value="">Créer une nouvelle fiche</option>
        ${personnes.map((p) => html`<option value="${p.id}">${p.label}${p.sous ? ' · ' + p.sous : ''}</option>`)}
      </select></label>
      <div class="ligne2" data-nouvelle-personne>
        <label>Prénom<input name="Prenom" maxlength="120"></label>
        <label>Nom<input name="Nom" maxlength="120"></label>
      </div>
      <label>Fonction dans le pool<input name="Fonction" value="Ingénieur R&D" maxlength="160"></label>
      <label>Type de rattachement<select name="Type_lien">${options(choixTypes, typesMembres || (choixTypes.length === 1 ? choixTypes[0] : ''), 'Choisir…')}</select></label>
      <label>Date d’arrivée<input type="date" name="Date_debut"></label>`;
    const formulaire = modale({
      titre: 'Ajouter une personne au pool',
      corps,
      async valider(form) {
        const f = new FormData(form);
        const id = nombre(f.get('Personne'));
        const nom = String(f.get('Nom') || '').trim();
        const prenom = String(f.get('Prenom') || '').trim();
        const fonction = String(f.get('Fonction') || '').trim();
        const type = String(f.get('Type_lien') || '');
        const debut = champVersDate(f.get('Date_debut'));
        if (!fonction || !choixTypes.includes(type)) return ['Renseignez la fonction et le type de rattachement.'];
        if (!id && !nom) return ['Renseignez le nom ou choisissez une personne existante.'];
        if (id && !ctx.db.parId('personnes', id)) return ['La personne sélectionnée est introuvable.'];
        if (!id && ctx.db.lignes('personnes').some((p) => !p.Archive && Hub.normaliser(p.Nom) === Hub.normaliser(nom)
          && Hub.normaliser(p.Prenom) === Hub.normaliser(prenom))) {
          return ['Une fiche porte déjà ce prénom et ce nom. Sélectionnez-la ou vérifiez l’identité dans Écosystème.'];
        }
        if (id && ctx.db.lignes('rattachements').some((r) => !r.Archive && r.Personne === id && r.Structure === pool.id
          && (!r.Date_fin || r.Date_fin >= (debut || Hub.aujourdhuiDate())))) {
          return ['Cette personne a déjà un rattachement au pool sur cette période.'];
        }

        const ops = id ? [] : [{ type: 'creer', table: 'personnes', idTemporaire: -1,
          champs: { Nom: nom, Prenom: prenom || null, Confidentialite: 'Restreint' } }];
        ops.push({ type: 'creer', table: 'rattachements',
          champs: { Personne: id || -1, Structure: pool.id, Type_lien: type, Fonction: fonction,
            Date_debut: debut, Confidentialite: 'Restreint' } });
        await ctx.db.executer(ops);
        toast('Rattachement au pool enregistré');
        return [];
      },
    });
    const selection = formulaire.querySelector('select[name=Personne]');
    selection.addEventListener('change', () => {
      formulaire.querySelector('[data-nouvelle-personne]').hidden = Boolean(selection.value);
    });
  }

  const ACTIONS = {
    'basculer-tache': basculerTache,
    'tache': formulaireTache,
    'interaction': formulaireInteraction,
    'statut-opportunite': changerStatut,
    'statut-projet': changerStatut,
    'pilotage': pilotage,
    'ajouter-ingenieur': ajouterIngenieur,
  };
  async function executer(nom, ctx, dataset) {
    const fn = ACTIONS[nom];
    if (!fn) return;
    try { await fn(ctx, dataset || {}); }
    catch (e) { console.error(e); toast(e instanceof Hub.ErreurDonnees ? e.message : 'Action impossible.', true); }
  }

  Hub.actions = { executer, ACTIONS, roleCluster };
})(typeof window !== 'undefined' ? window : globalThis);
