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
      <p class="meta">${nomsDispositifs(ctx, o.Dispositifs).join(', ')}${typeof o.Montant_estime === 'number' ? html` · <strong>${Hub.formatMontant(o.Montant_estime, o.Devise)}</strong>` : ''}</p>
      ${etiquettes(e)}
      ${e.prochaine ? html`<p class="prochaine">→ ${e.prochaine.Titre}</p>` : ''}
    </article>`;
  }

  function entonnoir(ctx, etat) {
    const q = etat.q || '';
    let ops = ctx.db.lignes('opportunites').filter((o) => !o.Archive);
    if (q) ops = ops.filter((o) => Hub.contient([o.Titre, o.Commentaire, ...ctx.rel.partenairesOpportunite(o.id).map((s) => s.Nom + ' ' + (s.Sigle || ''))].join(' '), q));
    const cols = Hub.metier.colonnesEntonnoir(ops, etat.clos === 'oui');
    const actives = ops.filter(Hub.metier.opportuniteActive);
    const montant = actives.reduce((n, o) => n + (typeof o.Montant_estime === 'number' ? o.Montant_estime : 0), 0);
    return html`<div class="barre-outils">
        <input type="search" class="recherche-locale" data-etat-q placeholder="Rechercher une opportunité ou un partenaire…" value="${q}">
        <label class="bascule"><input type="checkbox" data-etat-clos ${etat.clos === 'oui' ? 'checked' : ''}> Afficher les opportunités closes</label>
      </div>
      <div class="kpis compacts">${kpi(actives.length, 'opportunités actives')}${kpi(Hub.formatMontant(montant) || '0 €', 'montant estimé en cours')}${kpi(ops.filter((o) => !o.Statut).length, 'statuts à fixer', { ton: ops.some((o) => !o.Statut) ? 'attention' : '' })}</div>
      <div class="kanban">${cols.map((c) => html`<section class="colonne col-${c.groupe} ${c.items.length ? '' : 'col-vide'}">
        <header>${badgeStatut(c.statut)}<span class="compte">${c.items.length}</span></header>
        ${c.groupe === 'revue' ? html`<p class="aide">Statut historique non converti : à qualifier.</p>` : ''}
        <div class="cartes">${c.items.length ? c.items.map((o) => carteOpportunite(ctx, o)) : html`<p class="vide">—</p>`}</div></section>`)}</div>`;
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
              <div class="pf-table">${tableau(items)}</div></details>`)}
        </details>`)}</div>`;
  }

  function tableau(lignes) {
    return html`<table class="tableau"><thead><tr><th>Projet</th><th>Statut</th><th>Priorité</th><th>États</th><th>Fin prévue</th><th>Revue</th></tr></thead><tbody>
      ${lignes.map(({ p, e }) => html`<tr data-route="projets/projet/${p.id}"><td>${lien(`projets/projet/${p.id}`, p.Titre || 'Sans titre')}${p.Acronyme ? html` <small>${p.Acronyme}</small>` : ''}</td>
        <td>${badgeStatut(p.Statut)}</td><td>${badgePriorite(p.Priorite)}</td><td>${etiquettes(e)}</td><td>${Hub.formatDate(p.Date_fin_prevue)}</td><td>${Hub.formatDate(p.Date_revue)}</td></tr>`)}
    </tbody></table>`;
  }

  function blocPilotage(ctx, table, r, e) {
    return section('Pilotage', html`<dl class="champs">
        <dt>Priorité</dt><dd>${badgePriorite(r.Priorite) || '—'}</dd>
        <dt>Prochaine revue</dt><dd>${r.Date_revue ? html`${Hub.formatDate(r.Date_revue)} <small>(${Hub.formatJourRelatif(r.Date_revue, ctx.now)})</small>` : '—'}</dd>
        <dt>Prochaine action</dt><dd>${e.prochaine ? e.prochaine.Titre : '—'}</dd>
        <dt>Dernier échange</dt><dd>${e.joursSansEchange === null ? '—' : `il y a ${e.joursSansEchange} j`}</dd></dl>`,
      { actions: html`<button type="button" class="btn petit" data-action="pilotage" data-table="${table}" data-id="${r.id}">Modifier le pilotage</button>` });
  }

  function ficheOpportunite(ctx, id) {
    const f = ctx.rel.ficheOpportunite(id);
    if (!f) return vide('Opportunité introuvable.');
    const o = f.opportunite;
    const conversion = Hub.conversion.sansProjet(o);
    const lies = f.projets.filter(p=>!p.Archive);
    const inaccessible = Hub.conversion.estConcretisee(o) && !o.Archive && !conversion && !lies.length;
    const e = Hub.metier.etatsOpportunite(f, ctx.now);
    const { listeInteractions, thematiques } = Hub.vues.outilsEcosysteme;
    const parRole = {};
    f.acteurs.forEach((a) => { (parRole[a.Role || 'Autre'] = parRole[a.Role || 'Autre'] || []).push(a._acteur); });
    const ouvertes = f.taches.filter(Hub.metier.tacheOuverte).sort(Hub.metier.trierTaches);
    return html`
      <p class="ariane">${lien('projets', 'Opportunités')} ›</p>
      <header class="fiche-tete">
        <div class="fiche-titre"><h2>${o.Titre || 'Sans titre'}</h2>
          <p>${badgeStatut(o.Statut)} ${badgePriorite(o.Priorite)} ${nomsDispositifs(ctx, o.Dispositifs).map((d) => badge(d, 'discret'))} ${etiquettes(e)}</p>
          ${thematiques(ctx, o.Thematiques)}</div>
        <div class="fiche-actions">
          ${boutonEdition("opportunites",o)}
          ${conversion ? html`<button type="button" class="btn primaire" data-action="lier-projet" data-id="${o.id}">${icone('plus',16)} Créer ou rattacher un projet</button>` : ''}
          ${lies.map(p=>lien('projets/projet/'+p.id,lies.length===1?'Ouvrir le projet':'Ouvrir · '+p.Titre,'btn primaire'))}
          <button type="button" class="btn" data-action="statut-opportunite" data-id="${o.id}">Changer le statut</button>
          <button type="button" class="btn" data-action="interaction" data-opportunite="${o.id}">${icone('bulle', 16)} Interaction</button>
          <button type="button" class="btn" data-action="tache" data-opportunite="${o.id}">${icone('plus', 16)} Tâche</button>
        </div>
      </header>
      ${inaccessible ? html`<p class="bandeau attention">Un projet est déjà référencé mais sa fiche est archivée ou inaccessible. Vérifiez le lien dans Grist avant toute nouvelle création.</p>` : ''}
      ${!o.Statut ? html`<p class="bandeau attention">${icone('alerte', 16)} Statut historique non converti au modèle V1 : à qualifier. Un projet ne sera créé que si la concrétisation est établie.</p>` : ''}
      <div class="kpis compacts">
        ${kpi(typeof o.Montant_estime === 'number' ? Hub.formatMontant(o.Montant_estime, o.Devise) : '—', 'montant estimé')}
        ${kpi(o.Echeance ? Hub.formatDate(o.Echeance) : '—', 'échéance')}
        ${kpi(o.Date_debut_collaboration ? Hub.formatDate(o.Date_debut_collaboration) : '—', 'début de collaboration')}
        ${kpi(o.Sous_mission ? (Hub.domaines.industrielle(ctx,o)?'Chaires industrielles':Hub.domaines.libelle(ctx.rel.libelle('missions', o.Sous_mission))) : '—', 'sous-mission')}
      </div>
      <div class="grille-2">
        <div>
          ${section('Prochaines actions', Hub.vues.outilsTaches.listeTaches(ctx, ouvertes, { vide: 'Aucune action ouverte : définir la prochaine étape.' }), { nombre: ouvertes.length })}
          ${section('Interactions', listeInteractions(ctx, f.interactions), { nombre: f.interactions.length })}
          ${o.Commentaire || o.Description ? section('Notes', html`<div class="texte">${Hub.ui.brut(Hub.markdown.rendreMarkdown([o.Description, o.Commentaire].filter(Boolean).join('\n\n')))}</div>`) : ''}
        </div>
        <div>
          ${blocPilotage(ctx, 'opportunites', o, e)}
          ${section('Acteurs', Object.keys(parRole).length ? html`<dl class="champs">${Object.entries(parRole).map(([role, acteurs]) => html`<dt>${role}</dt><dd>${acteurs.map((a, i) => html`${i ? ', ' : ''}${a.type === 'inconnu' ? a.nom : lien(`ecosysteme/${a.type}/${a.id}`, a.nom)}`)}</dd>`)}</dl>` : vide('Aucun acteur.'), { nombre: f.acteurs.length })}
          ${section('Historique des statuts', f.historique.length ? html`<ul class="chronologie">${f.historique.map((h) => html`<li class="evenement"><span class="evenement-date">${Hub.formatDate(h.Date_transition, { utc: false })}</span><div>${h.Ancien_statut || '—'} → <strong>${h.Nouveau_statut}</strong>${h.Motif ? html`<p class="meta">${h.Motif}</p>` : ''}</div></li>`)}</ul>` : vide('Aucune transition datée : le statut actuel provient de la reprise du CRM.'))}
          ${f.projets.length ? section('Projets issus', Hub.vues.outilsEcosysteme.listeProjets(f.projets)) : ''}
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
    const chaire = Hub.chaires && Hub.chaires.estChaire(p, Hub.chaires.contexte(ctx).mission,ctx);
    const e = Hub.metier.etatsProjet(f, ctx.now);
    const ouvertes = f.taches.filter(Hub.metier.tacheOuverte).sort(Hub.metier.trierTaches);
    return html`
      ${chaire ? html`<p class="ariane">${lien('recherche','Recherche')} › ${lien('recherche/chaires','Chaires')}</p>` : depuisMission ? '' : html`<p class="ariane">${lien('projets/portefeuille', 'Projets')} ›</p>`}
      <header class="fiche-tete"><div class="fiche-titre"><h2>${p.Titre || 'Sans titre'}${p.Acronyme ? html` <small>${p.Acronyme}</small>` : ''}</h2>
        <p>${badgeStatut(p.Statut)} ${badgePriorite(p.Priorite)} ${etiquettes(e)}</p>
          ${Hub.vues.outilsEcosysteme.thematiques(ctx,p.Thematiques)}</div>
          <div class="fiche-actions">${boutonEdition("projets",p)}<button class="btn" data-action="statut-projet" data-id="${p.id}">Changer le statut</button>
          <button class="btn" data-action="interaction" data-reunion="oui" data-projet="${p.id}">+ Réunion et CR</button></div>
      </header>
      ${chaire ? Hub.chaires.infos(p) : ''}
      ${p.Objectifs || p.Description ? section(chaire ? 'Présentation de la chaire' : 'Objectif du projet', html`<div class="texte">${Hub.ui.brut(Hub.markdown.rendreMarkdown([p.Objectifs, p.Description].filter(Boolean).join('\n\n')))}</div>`) : ''}
          ${section('Parties prenantes', f.parties.length ? html`<ul class="liste-simple">${f.parties.map((x) => html`<li>${lien(`ecosysteme/${x._acteur.type}/${x._acteur.id}`, x._acteur.nom)}<span class="meta">${x.Role || ''}</span></li>`)}</ul>` : vide('Aucune partie prenante.'))}
      ${f.opportunites.length ? section('Opportunités d’origine', html`<ul>${f.opportunites.map(o => html`<li>${lien('projets/opportunite/' + o.id, o.Titre)}</li>`)}</ul>`) : ''}
      ${montage.length ? html`<details class="bloc activite"><summary>Échanges des opportunités d’origine · ${montage.length}</summary>
        ${Hub.vues.outilsEcosysteme.listeInteractions(ctx,montage,Infinity)}</details>` : ''}
      <details class="bloc activite"><summary>Activité et pilotage</summary>
        <div class="fiche-actions"><button type="button" class="btn" data-action="interaction" data-projet="${p.id}">+ Interaction</button><button type="button" class="btn" data-action="tache" data-projet="${p.id}">${icone('plus', 16)} Tâche</button></div>
        ${section('Prochaines actions', Hub.vues.outilsTaches.listeTaches(ctx, ouvertes), { nombre: ouvertes.length })}
        ${section('Interactions', Hub.vues.outilsEcosysteme.listeInteractions(ctx, f.interactions), { nombre: f.interactions.length })}
        ${blocPilotage(ctx, 'projets', p, e)}
      </details>`;
  }

  function boutonEdition(table, r) {
    if (!r || r.Archive) return '';
    return html`<button type="button" class="btn primaire" data-action="modifier-dossier" data-table="${table}" data-id="${r.id}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4"/></svg> Modifier</button>`;
  }

  function modifierDossier(ctx, {table, id}) {
    if (!['projets','opportunites'].includes(table)) return;
    const r = ctx.db.parId(table, Number(id));
    if (!r || r.Archive) throw new Hub.ErreurDonnees('Fiche indisponible.');
    const projet = table === 'projets';
    const champs = projet
      ? [['Titre','Titre'],['Acronyme','Acronyme'],['Objectifs','Objectifs','textarea'],['Description','Description','textarea'],['Date_debut','Début','date'],['Date_fin_prevue','Fin prévue','date']]
      : [['Titre','Titre'],['Description','Description','textarea'],['Commentaire','Commentaire','textarea'],['Montant_estime','Montant estimé','number'],['Echeance','Échéance','date'],['Date_debut_collaboration','Début de collaboration','date']];
    const visibles = champs.filter(([cle])=>Object.hasOwn(r,cle));
    const initial = (cle,type) => type==='date' ? Hub.ui.dateVersChamp(r[cle]) : String(r[cle]??'').replace(/\r\n?/g,'\n');
    const ids = Array.isArray(r.Thematiques) ? r.Thematiques : [];
    const themes = Hub.exploration.themes(ctx).map(t=>({id:t.id,label:Hub.exploration.nom(t),sous:t.Code}));
    const corps = html`${visibles.map(([cle,label,type='text'])=>html`<label>${label}
      ${type==='textarea' ? html`<textarea name="${cle}" rows="4">${initial(cle,type)}</textarea>`
        : html`<input name="${cle}" type="${type}" value="${initial(cle,type)}" step="any">`}</label>`)}
      ${'Thematiques' in r ? html`<div>Thématiques scientifiques${Hub.ui.selecteur('themes',themes,ids,'Thème ou code…')}</div>` : ''}`;
    const zone = Hub.ui.modale({titre:projet?'Modifier le projet':'Modifier l’opportunité',corps,libelleValider:'Enregistrer',
      async valider(form) {
        const f = new FormData(form), patch = {};
        if (!String(f.get('Titre')||'').trim()) return ['Renseignez le titre.'];
        if (!form.checkValidity()) return ['Vérifiez les dates et les valeurs numériques.'];
        for (const [cle,,type] of visibles) {
          const v = String(f.get(cle)??'').replace(/\r\n?/g,'\n');
          if (v===initial(cle,type)) continue;
          patch[cle] = type==='date' ? Hub.ui.champVersDate(v) : type==='number' ? (v===''?null:Number(v)) : cle==='Titre' ? v.trim() : v;
        }
        if (patch.Titre && Hub.normaliser(patch.Titre)!==Hub.normaliser(r.Titre) && ctx.db.lignes(table).some(x=>
          !x.Archive && x.id!==r.id && x.Sous_mission===r.Sous_mission && Hub.normaliser(x.Titre)===Hub.normaliser(patch.Titre)))
          return ['Ce titre existe déjà dans cette sous-mission.'];
        if ('Date_debut' in patch || 'Date_fin_prevue' in patch) {
          const p = {...r,...patch};
          if (p.Date_debut && p.Date_fin_prevue && p.Date_debut>p.Date_fin_prevue) return ['La fin prévue précède le début.'];
        }
        if ('Thematiques' in r) {
          const choix = Hub.ui.lireSelecteur(form,'themes');
          const suite = [...ids.filter(i=>choix.includes(i)||!themes.some(t=>t.id===i)),...choix.filter(i=>!ids.includes(i))];
          if (suite.length!==ids.length || suite.some((i,n)=>i!==ids[n])) patch.Thematiques=suite;
        }
        if (!Object.keys(patch).length) return [];
        const actuel=ctx.db.parId(table,r.id);
        if (!actuel || actuel.Archive || Object.keys(patch).some(k=>JSON.stringify(actuel[k])!==JSON.stringify(r[k])))
          return ['La fiche a changé. Rouvrez-la avant de modifier ces informations.'];
        await ctx.db.modifier(table,r.id,patch);
        Hub.ui.toast(projet?'Projet mis à jour':'Opportunité mise à jour');
        return [];
      }
    });
    Hub.ui.activerSelecteurs(zone);
  }
  Hub.actions.ACTIONS['modifier-dossier'] = modifierDossier;

  Hub.vues.projets = {
    boutonEdition,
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
