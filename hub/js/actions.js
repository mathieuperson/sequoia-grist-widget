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

  async function formulaireTache(ctx, d) {
    const t = d.id ? ctx.db.parId('taches', nombre(d.id)) : null;
    const [statuts, priorites] = await Promise.all([ctx.db.choix('taches', 'Statut'), ctx.db.choix('taches', 'Priorite')]);
    const v = t || { Statut: 'À faire', Priorite: 'Normale', Opportunite: nombre(d.opportunite), Interaction: nombre(d.interaction), Projet: nombre(d.projet),
      Structures_concernees: d.structure ? [nombre(d.structure)] : [], Personnes_concernees: d.personne ? [nombre(d.personne)] : [] };
    const corps = html`
      <label>Titre<input name="Titre" required value="${v.Titre || ''}" maxlength="300"></label>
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
    const auj = dateVersChamp(Hub.aujourdhuiDate());
    const corps = html`
      <div class="ligne3">
        <label>Date<input type="date" name="Date" required value="${auj}"></label>
        <label>Type<select name="Type">${options(types, 'Visio', '—')}</select></label>
        <label>Prochaine échéance<input type="date" name="Prochaine_echeance"></label>
      </div>
      <label>Objet<input name="Objet" required maxlength="300"></label>
      <label>Structures partenaires${selecteur('partenaires', itemsStructures(ctx), d.structure ? [nombre(d.structure)] : [], 'Ajouter une structure partenaire…')}</label>
      <label>Contacts partenaires${selecteur('contacts', itemsPersonnes(ctx), d.personne ? [nombre(d.personne)] : [], 'Ajouter un contact…')}</label>
      <label>Établissement, laboratoire ou équipe du Cluster${selecteur('cluster', itemsStructures(ctx), [], 'Ajouter une entité du Cluster…')}</label>
      <label>Contacts du Cluster${selecteur('contactsCluster', itemsPersonnes(ctx), [], 'Ajouter un contact du Cluster…')}</label>
      <label>Opportunités liées${selecteur('opportunites', itemsOpportunites(ctx), d.opportunite ? [nombre(d.opportunite)] : [], 'Lier une opportunité…')}</label>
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
        const participants = [
          ...lireSelecteur(form, 'partenaires').map((id) => ({ Structure: id, Role: 'Partenaire', Cote: 'Partenaire' })),
          ...lireSelecteur(form, 'contacts').map((id) => ({ Personne: id, Role: 'Contact partenaire', Cote: 'Partenaire', Confidentialite: 'Restreint' })),
          ...lireSelecteur(form, 'cluster').map((id) => ({ Structure: id, Role: roleCluster(ctx, id), Cote: 'Cluster' })),
          ...lireSelecteur(form, 'contactsCluster').map((id) => ({ Personne: id, Role: 'Contact Cluster', Cote: 'Cluster', Confidentialite: 'Restreint' })),
        ];
        const erreurs = Hub.metier.validerInteraction(champs, participants);
        if (erreurs.length) return erreurs;
        const id = await ctx.db.creer('interactions', champs);
        if (participants.length) await ctx.db.executer(participants.map((p) => ({ type: 'creer', table: 'participants', champs: Object.assign({ Interaction: id }, p) })));
        toast('Interaction créée ✓');
        ctx.naviguer(`interactions/${id}`);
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

  // Changement de statut : l'opportunité et son historique, dans le même lot.
  // La date de transition est celle du changement, observée maintenant.
  async function statutOpportunite(ctx, d) {
    const o = ctx.db.parId('opportunites', nombre(d.id));
    if (!o) return;
    const statuts = await ctx.db.choix('opportunites', 'Statut');
    const corps = html`<p class="aide">Statut actuel : <strong>${o.Statut || 'à fixer'}</strong></p>
      <label>Nouveau statut<select name="Statut" required>${options(statuts.filter((s) => s !== o.Statut), d.statut || '', '—')}</select></label>
      <label>Motif <small>(facultatif)</small><input name="Motif" maxlength="300"></label>`;
    modale({
      titre: 'Changer le statut',
      corps,
      async valider(form) {
        const f = new FormData(form);
        const statut = f.get('Statut');
        if (!statut) return ['Choisissez un statut.'];
        const ops = [{ type: 'modifier', table: 'opportunites', id: o.id, champs: { Statut: statut } }];
        if (ctx.db.disponible('historiqueOpportunites')) {
          ops.push({ type: 'creer', table: 'historiqueOpportunites', champs: { Opportunite: o.id, Ancien_statut: o.Statut || null, Nouveau_statut: statut, Date_transition: Hub.maintenant(), Motif: String(f.get('Motif') || '') } });
        }
        await ctx.db.executer(ops);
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

  const ACTIONS = {
    'basculer-tache': basculerTache,
    'tache': formulaireTache,
    'interaction': formulaireInteraction,
    'statut-opportunite': statutOpportunite,
    'pilotage': pilotage,
  };
  async function executer(nom, ctx, dataset) {
    const fn = ACTIONS[nom];
    if (!fn) return;
    try { await fn(ctx, dataset || {}); }
    catch (e) { console.error(e); toast(e instanceof Hub.ErreurDonnees ? e.message : 'Action impossible.', true); }
  }

  Hub.actions = { executer, ACTIONS, roleCluster };
})(typeof window !== 'undefined' ? window : globalThis);
