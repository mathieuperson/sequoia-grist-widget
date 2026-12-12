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
      ${mission?.Niveau === 2 ? html`<p>Sous-mission · ${Hub.domaines.libelle(mission.Nom)}</p><input type="hidden" name="Sous_mission" value="${mission.id}">` : ''}`;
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

  // Conversion explicite à l'écriture. La lecture du widget ne modifie jamais Grist.
  const concretisee = 'Concrétisée';
  const estConcretisee = o => Hub.normaliser(o.Statut)===Hub.normaliser(concretisee);
  const aUnLien = o => Array.isArray(o.Projets) ? o.Projets.some(id=>Number(id)>0) : !!o.Projets;
  const sansProjet = o => !o.Archive && estConcretisee(o) && !aUnLien(o);
  function attente(lignes) {
    const liste = lignes.filter(sansProjet);
    if (!liste.length) return '';
    return html`<section class="bloc"><header class="bloc-tete"><h3>Opportunités concrétisées sans projet · ${liste.length}</h3></header>
      <div class="bloc-corps"><ul class="liste-simple">${liste.map(o=>html`<li>
        ${Hub.ui.lien('projets/opportunite/'+o.id,o.Titre||'Sans titre')}
        <button class="btn" data-action="lier-projet" data-id="${o.id}">Créer ou rattacher un projet</button></li>`)}</ul></div></section>`;
  }
  const homonyme = (ctx,titre)=>ctx.db.lignes('projets').some(p=>Hub.normaliser(p.Titre)===Hub.normaliser(titre));
  function preparerProjet(ctx,o,acteurs,titre) {
    const mission=ctx.db.parId('missions',o.Sous_mission);
    const parent=mission && ctx.db.parId('missions',mission.Parent);
    const industrielle=Hub.domaines.industrielle(ctx,o);
    const nom=industrielle?'Innovation':Hub.domaines.domaineImpose(mission,parent);
    const domaine=nom && Hub.domaines.domaineParNom(ctx,nom);
    const domaines=domaine ? [domaine.id] : mission?.Domaines?.length ? mission.Domaines : parent?.Domaines || [];
    const Confidentialite=o.Confidentialite||'Restreint';
    const champs={Titre:titre,Type:industrielle?'Chaire industrielle':Hub.domaines.libelle(mission?.Nom) || 'Projet',Statut:'En cours',Confidentialite,
      Description:o.Description||'',Objectifs:o.Besoin_qualifie||'',Sous_mission:o.Sous_mission||0,Domaines:domaines,
      Dispositifs:o.Dispositifs||[],Thematiques:o.Thematiques||[],Secteurs:o.Secteurs||[],
      Responsable_suivi:o.Responsable||0,Priorite:o.Priorite||null,Date_debut_reelle:o.Date_debut_collaboration||null};
    const ops=[{type:'creer',table:'projets',idTemporaire:-2,champs},
      {type:'creer',table:'historiqueProjets',champs:{Projet:-2,Nouveau_statut:champs.Statut,Date_transition:Hub.maintenant(),
        Motif:'Concrétisation de l’opportunité',Confidentialite}}];
    const vus=new Set();
    for(const a of acteurs) {
      if(a.Archive || (!a.Personne && !a.Structure)) continue;
      const cle=[a.Personne,a.Structure,a.Role,a.Structure_representee,a.Date_debut].join('/');
      if(vus.has(cle)) continue;
      vus.add(cle);
      const niveau=['Public','Interne','Restreint','Confidentiel'];
      ops.push({type:'creer',table:'partiesPrenantes',champs:{Projet:-2,Personne:a.Personne||0,Structure:a.Structure||0,
        Role:a.Role||'Partenaire',Structure_representee:a.Structure_representee||0,Date_debut:a.Date_debut||null,Date_fin:a.Date_fin||null,
        Confidentialite:niveau.indexOf(a.Confidentialite)>niveau.indexOf(Confidentialite)?a.Confidentialite:Confidentialite}});
    }
    return ops;
  }
  async function relire(ctx,id) {
    const tables=['opportunites','acteursOpportunites','projets'];
    await ctx.db.charger(tables);
    if(!tables.every(k=>ctx.db.disponible(k))) throw new Hub.ErreurDonnees('Impossible de vérifier les dossiers. Actualisez le Hub.');
    return ctx.db.parId('opportunites',id);
  }
  function conversion(ctx,o,titre) {
    const acteurs=ctx.db.lignes('acteursOpportunites').filter(a=>a.Opportunite===o.id);
    return preparerProjet(ctx,o,acteurs,titre);
  }
  function lierProjet(ctx,d) {
    const o=ctx.db.parId('opportunites',nombre(d.id));
    if(!o || !sansProjet(o)) throw new Hub.ErreurDonnees('Vérifiez le statut et les projets liés à cette opportunité.');
    const projets=ctx.db.lignes('projets').filter(p=>!p.Archive).sort((a,b)=>Hub.comparerFr(a.Titre,b.Titre));
    const doublon=homonyme(ctx,o.Titre);
    modale({titre:'Associer un projet',libelleValider:'Confirmer',corps:html`
      <p>${o.Titre}</p>
      ${doublon ? html`<p class="aide">Un projet porte déjà ce titre. Vérifiez le dossier avant de le rattacher.</p>` : ''}
      <label>Projet<select name="Projet">${doublon ? html`<option value="">Choisir…</option>` : ''}
        <option value="nouveau">Créer un projet en cours</option>
        ${projets.map(p=>html`<option value="${p.id}">${p.Titre} · ${p.Statut} · #${p.id}</option>`)}</select></label>
      <label>Titre en cas de création<input name="Titre" value="${o.Titre}" maxlength="300"></label>
      <p class="meta">La création reprend les partenaires et les thématiques. Le rattachement conserve le projet existant en l’état.</p>`,
      async valider(form){
        const f=new FormData(form), choix=f.get('Projet'), titre=String(f.get('Titre')||'').trim();
        const actuel=await relire(ctx,o.id);
        if(!actuel || !sansProjet(actuel)) return ['Cette opportunité a changé ou possède déjà un projet.'];
        const nouveau=choix==='nouveau';
        if(nouveau && (!titre || homonyme(ctx,titre))) return ['Renseignez un titre distinct ou choisissez un projet existant.'];
        const existant=ctx.db.parId('projets',Number(choix));
        if(!nouveau && (!existant || existant.Archive)) return ['Choisissez un projet disponible.'];
        const ops=nouveau?conversion(ctx,actuel,titre):[];
        ops.push({type:'modifier',table:'opportunites',id:o.id,champs:{Projets:[nouveau?-2:existant.id]}});
        const [cree]=await ctx.db.executer(ops);
        const cible=nouveau ? cree : existant.id;
        const apres=ctx.db.parId('opportunites',o.id);
        if(cible>0 && apres?.Projets?.includes(cible)) ctx.naviguer('projets/projet/'+cible);
        toast(nouveau?'Projet créé et associé':'Projet associé');
        return [];
      }});
  }
  Hub.conversion={sansProjet,estConcretisee,attente,preparerProjet,homonyme,concretisee};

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
      ${!projet && !aUnLien(o) ? html`<p class="meta">Le statut « Concrétisée » crée un projet en cours. Si un projet porte déjà ce titre, vous pourrez le rattacher depuis Projets.</p>` : ''}
      <label>Motif <small>(facultatif)</small><input name="Motif" maxlength="300"></label>`;
    modale({
      titre: 'Changer le statut',
      corps,
      async valider(form) {
        const f = new FormData(form);
        const statut = f.get('Statut');
        if (!statuts.includes(statut) || statut===o.Statut) return ['Choisissez un nouveau statut.'];
        const concretiser=!projet && statut===concretisee;
        const actuel=concretiser ? await relire(ctx,o.id) : ctx.db.parId(table,o.id);
        if (!actuel || actuel.Archive || actuel.Statut!==o.Statut) return ['Le statut a changé. Rouvrez ce formulaire.'];
        const besoin=concretiser && !aUnLien(actuel);
        const creer=besoin && actuel.Titre?.trim() && !homonyme(ctx,actuel.Titre);
        await ctx.db.executer([
          ...(creer ? conversion(ctx,actuel,actuel.Titre) : []),
          {type:'modifier',table,id:o.id,champs:creer ? {Statut:statut,Projets:[-2]} : {Statut:statut}},
          {type:'creer',table:historique,champs:{
            [projet?'Projet':'Opportunite']:o.id, Ancien_statut:o.Statut||null,Nouveau_statut:statut,
            Date_transition:Hub.maintenant(),Motif:String(f.get('Motif')||''),Confidentialite:o.Confidentialite||'Restreint',
          }},
        ]);
        toast(creer ? 'Opportunité concrétisée · Projet créé' : besoin ? 'Statut enregistré · Projet à rattacher dans Projets' : 'Statut mis à jour ✓');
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
    'lier-projet': lierProjet,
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
