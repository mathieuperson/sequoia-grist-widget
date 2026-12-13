// Portefeuille d'une sous-mission. Aucune classification par mots-clés.
(function(H) {
  const {html,lien,icone,badgeStatut,vide,options,selecteur,lireSelecteur} = H.ui;
  const actifs = (ctx,k)=>ctx.db.lignes(k).filter(r=>!r.Archive);
  const dispositif = (ctx,m)=>actifs(ctx,'dispositifs').filter(d=>m.dispositifIndustriel ? d.id===m.dispositifIndustriel : H.normaliser(H.domaines.libelle(d.Nom))===H.normaliser(m.Nom));
  function dossiers(ctx,m,k) {
    if(H.domaines.nomIndustriel(m.Nom)) return actifs(ctx,k).filter(r=>H.domaines.industrielle(ctx,r));
    const ids = new Set(dispositif(ctx,m).map(d=>d.id));
    return actifs(ctx,k).filter(r=>r.Sous_mission===m.id || (Array.isArray(r.Dispositifs) && r.Dispositifs.some(id=>ids.has(id))));
  }
  const enCours = (r,k)=>k==='projets' ? H.metier.projetActif(r) : H.metier.opportuniteActive(r);
  function branches(ctx,cle,liste) {
    return html`<div class="ds-arbre">${liste.map(m=>{
      if(cle==='innovation'&&H.normaliser(m.Nom)==='prospection') {
        const liste=H.domaines.prospectsActifs(ctx);
        return lien(cle+'/mission/'+m.id,html`<strong>${m.Nom}</strong><span>${liste.length} prospects</span>
          <span>${liste.filter(x=>!x.echanges.length).length} sans échange</span><b>→</b>`,'ds-branche');
      }
      const nombre = k=>dossiers(ctx,m,k).filter(r=>enCours(r,k)).length;
      const projets=nombre('projets'), opportunites=nombre('opportunites');
      return lien(cle+'/mission/'+m.id,html`<strong>${m.Nom}</strong>
        <span>${projets} ${projets===1?'projet actif':'projets actifs'}</span><span>${opportunites} ${opportunites===1?'opportunité active':'opportunités actives'}</span><b>→</b>`,'ds-branche');
    })}</div>`;
  }
  function fiche(ctx,m,k,r) {
    const projet = k==='projets';
    const f = projet ? ctx.rel.ficheProjet(r.id) : ctx.rel.ficheOpportunite(r.id);
    const acteurs = (f.parties||f.acteurs).filter(a=>!a.Archive && a._acteur.id);
    const attr = projet ? html`data-projet="${r.id}"` : html`data-opportunite="${r.id}"`;
    const journal = f.interactions.filter(i=>!i.Archive);
    return html`<div class="ds-fiche">
      <div class="ds-actions">
        ${H.vues.projets.boutonEdition?.(k,r)}
        <button class="btn primaire" data-action="interaction" data-reseau="oui" data-reunion="oui" data-mission="${r.Sous_mission||m.id}" ${attr}>+ Réunion et CR</button>
        <button class="btn" data-action="${projet?'statut-projet':'statut-opportunite'}" data-id="${r.id}">Changer le statut</button>
        ${lien('cluster/'+k+'/'+r.id,html`${icone('reseau',15)} Relations`,'btn')}
        ${lien('projets/'+(projet?'projet':'opportunite')+'/'+r.id,'Fiche complète →')}
      </div>
      ${r.Description ? html`<p>${r.Description}</p>` : ''}
      ${acteurs.length ? html`<div class="ds-acteurs">${acteurs.map(a=>lien('cluster/'+(a.Personne?'personnes':'structures')+'/'+a._acteur.id,a._acteur.nom))}</div>` : ''}
      ${journal.length ? html`<h4>Derniers échanges</h4>${H.vues.outilsEcosysteme.listeInteractions(ctx,journal,3)}` : ''}
    </div>`;
  }
  function portefeuille(ctx,m,cle,etat) {
    const tous = ['projets','opportunites'].map(k=>[k,dossiers(ctx,m,k)]);
    const montage = tous[1][1].filter(r=>r.Statut==='Montage').length;
    const inconnus = tous.flatMap(([,rows])=>rows).filter(r=>!r.Statut).length;
    const mode = etat.periode==='inconnus' && !inconnus ? 'actifs' : etat.periode || 'actifs';
    const filtres = [['actifs','En activité'],['montage','Montage · '+montage],...(inconnus?[['inconnus','Sans statut · '+inconnus]]:[]),['tous','Tous']];
    return html`<div class="ds-portefeuille">
      ${H.conversion.attente(tous[1][1])}
      <div class="ds-outils"><div class="ds-filtres">${filtres.map(([key,label])=>html`<button data-etat-periode="${key}" aria-pressed="${String(mode===key)}">${label}</button>`)}</div>
      <input type="search" class="recherche-locale" data-etat-q aria-label="Filtrer les dossiers" placeholder="Dossier ou partenaire…" value="${etat.q||''}"></div>
      <div class="ds-colonnes">${tous.map(([k,rows])=>{
        const projet = k==='projets';
        if (projet && mode==='montage') return '';
        const visibles = rows.filter(r=>mode==='tous'||(mode==='inconnus'?!r.Statut:mode==='montage'?r.Statut==='Montage':enCours(r,k)))
          .map(r=>{
            const f = projet ? ctx.rel.ficheProjet(r.id) : ctx.rel.ficheOpportunite(r.id);
            const noms = (f.parties||f.acteurs).filter(a=>!a.Archive && a.Structure).map(a=>a._acteur.nom);
            return {r,partenaire:[...new Set(noms)].join(' · ')};
          }).filter(({r,partenaire})=>H.contient([r.Titre,partenaire,r.Statut].join(' '),etat.q))
          .sort((a,b)=>H.comparerFr(a.r.Titre,b.r.Titre));
        return html`<section class="ds-groupe"><header><h3>${icone(projet?'graphe':'cible',17)} ${projet?'Projets':'Opportunités'} <small>${visibles.length}</small></h3>
          <button class="btn" data-action="nouveau-dossier" data-table="${k}" data-mission="${m.id}" data-domaine="${cle}" aria-label="${projet?'Ajouter un projet':'Ajouter une opportunité'}">+ Ajouter</button></header>
          ${visibles.length ? visibles.map(({r,partenaire})=>{
            const key = k+'-'+r.id;
            const ouvert = etat.filtre===key;
            return html`<div class="ds-dossier"><button class="ds-ligne" aria-expanded="${String(ouvert)}" data-etat-filtre="${ouvert?'':key}">
              <span><strong>${r.Titre||'Sans titre'}</strong>${partenaire ? html`<small>${partenaire}</small>` : ''}</span>${badgeStatut(r.Statut)}<b aria-hidden="true">⌄</b></button>
              ${ouvert ? fiche(ctx,m,k,r) : ''}</div>`;
          }) : vide(projet?'Aucun projet pour cette sélection.':'Aucune opportunité pour cette sélection.')}
        </section>`;
      })}</div></div>`;
  }
  async function creer(ctx,d) {
    const k=d.table;
    if (!['projets','opportunites'].includes(k)) return;
    const projet=k==='projets';
    const m=H.domaines.missionsDomaine(ctx,d.domaine).sous.find(s=>s.id===Number(d.mission));
    if (!m) throw new H.ErreurDonnees('Sous-mission introuvable.');
    const statuts=await ctx.db.choix(k,'Statut');
    const sujets=H.exploration.themes(ctx).map(t=>({id:t.id,label:H.exploration.nom(t),sous:t.Code}));
    const structures=actifs(ctx,'structures').map(s=>({id:s.id,label:H.relations.nomStructure(s),sous:s.Sigle}));
    const contacts=actifs(ctx,'personnes').map(p=>({id:p.id,label:H.relations.nomPersonne(p)}));
    const corps=html`<p class="meta">${H.vues[d.domaine].titre} / ${m.Nom}</p>
      <label>Titre<input required name="Titre" maxlength="300"></label>
      <label>Statut<select name="Statut">${options(statuts,projet?'En cours':'Identification')}</select></label>
      <label>Structures partenaires${selecteur('structures',structures,[],'Nom ou sigle…')}</label>
      <label>Contacts partenaires${selecteur('contacts',contacts,[],'Nom ou prénom…')}</label>
      <label>Thématiques scientifiques${selecteur('themes',sujets,[],'Thème ou code…')}</label>
      <label>Description<textarea name="Description" rows="3"></textarea></label>`;
    const zone=H.ui.modale({titre:projet?'Nouveau projet':'Nouvelle opportunité',corps,libelleValider:'Créer',async valider(form){
      const f=new FormData(form);
      const Titre=String(f.get('Titre')||'').trim(), Statut=f.get('Statut');
      if (!Titre || !statuts.includes(Statut)) return ['Renseignez le titre et le statut.'];
      if (dossiers(ctx,m,k).some(r=>H.normaliser(r.Titre)===H.normaliser(Titre))) return ['Un dossier du même type porte déjà ce titre dans cette sous-mission.'];
      const dispositifs=dispositif(ctx,m);
      const champs={Titre,Statut,Description:String(f.get('Description')||'').trim(),Sous_mission:m.id,
        Thematiques:lireSelecteur(form,'themes'),Confidentialite:'Restreint'};
      if (dispositifs.length===1) champs.Dispositifs=[dispositifs[0].id];
      if (projet) {
        champs.Type=m.Nom;
        champs.Domaines=actifs(ctx,'domaines').filter(a=>H.normaliser(a.Nom)===H.normaliser(H.vues[d.domaine].titre)).map(a=>a.id);
      } else champs.Date_identification=H.aujourdhuiDate();
      const ops=[{type:'creer',table:k,idTemporaire:-1,champs}];
      const ref=projet?{Projet:-1}:{Opportunite:-1};
      const ajouter=(table,data)=>ops.push({type:'creer',table,champs:{...ref,...data,Confidentialite:'Restreint'}});
      const table=projet?'partiesPrenantes':'acteursOpportunites';
      for(const Structure of lireSelecteur(form,'structures')) ajouter(table,{Structure,Role:'Partenaire'});
      for(const Personne of lireSelecteur(form,'contacts')) ajouter(table,{Personne,Role:'Contact partenaire'});
      ajouter(projet?'historiqueProjets':'historiqueOpportunites',{Nouveau_statut:Statut,Date_transition:H.maintenant()});
      const concretiser=!projet && Statut===H.conversion.concretisee;
      if(concretiser && H.conversion.homonyme(ctx,Titre)) return ['Un projet de même titre existe déjà. Créez l’opportunité en montage puis rattachez le projet à la concrétisation.'];
      if(concretiser) {
        const acteurs=ops.filter(op=>op.table==='acteursOpportunites').map(op=>op.champs);
        ops.unshift(...H.conversion.preparerProjet(ctx,champs,acteurs,Titre));
        champs.Projets=[-2];
      }
      const [id]=await ctx.db.executer(ops);
      H.ui.toast(projet?'Projet créé':'Opportunité créée');
      if(id>0) ctx.naviguer('projets/'+(projet||concretiser?'projet':'opportunite')+'/'+id);
      return [];
    }});
    H.ui.activerSelecteurs(zone);
  }
  H.actions.ACTIONS['nouveau-dossier']=creer;
  H.dossiers={dossiers,branches,portefeuille};
})(typeof window !== 'undefined' ? window.Hub : globalThis.Hub);
