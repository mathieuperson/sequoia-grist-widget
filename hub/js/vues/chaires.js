// Les chaires sont des projets. Un seul identifiant pour les fiches,
// la carte, le portefeuille et les relations inverses.
(function (H) {
  const {html,lien,section,vide,selecteur,lireSelecteur,options,badgeStatut} = H.ui;
  const contexte = ctx => {
    const domaines = ctx.db.lignes('domaines').filter(d=>!d.Archive && H.normaliser(d.Nom)==='recherche');
    const missions = H.domaines.missionsDomaine(ctx,'recherche').sous.filter(s=>H.normaliser(s.Nom)==='chaires');
    return {domaine:domaines.length===1 ? domaines[0] : null, mission:missions.length===1 ? missions[0] : null};
  };
  const estChaire = (p,m,ctx) => !p.Archive && !(ctx && H.domaines.industrielle(ctx,p)) && (['chaire','chaires'].includes(H.normaliser(p.Type)) || (m && p.Sous_mission===m.id));
  const chaires = ctx => {
    const {mission} = contexte(ctx);
    return ctx.db.lignes('projets').filter(p=>estChaire(p,mission,ctx)).sort((a,b)=>H.comparerFr(a.Titre,b.Titre));
  };
  function indisponible(ctx) {
    const {mission,domaine} = contexte(ctx);
    if (!mission || !domaine) return 'Vérifiez le domaine Recherche et la sous-mission Chaires dans Grist.';
    if (!['projets','personnes','partiesPrenantes','historiqueProjets','thematiques'].every(k=>ctx.db.disponible(k)))
      return 'Les tables nécessaires à la création ne sont pas toutes accessibles.';
    return '';
  }
  const types = ['International','Experienced','Junior'];
  const titres = ['Chaires internationales','Chaires expérimentées','Chaires juniors','Type à préciser'];
  function urlValide(v) {
    try {const u=new URL(v); return ['https:','http:'].includes(u.protocol) && !u.username && !u.password;}
    catch {return false;}
  }
  function infos(p) {
    return html`<div class="barre-outils">
      ${p.Type_chaire ? html`<strong>${p.Type_chaire}</strong>` : ''}
      ${urlValide(p.URL) ? html`<a class="btn primaire" href="${p.URL}" target="_blank" rel="noopener noreferrer">Voir la chaire ↗</a>` : ''}
      <button class="btn" data-action="modifierChaire" data-id="${p.id}">Modifier le type et le lien</button>
    </div>`;
  }
  const champsWeb = p=>html`<label>Type de chaire<select name="Type_chaire">${options(types,p.Type_chaire,'À préciser')}</select></label>
    <label>URL de la chaire<input type="url" name="URL" value="${p.URL||''}" placeholder="https://…"></label>`;
  const lireWeb = v=>({URL:String(v.get('URL')||'').trim(),Type_chaire:String(v.get('Type_chaire')||'')});
  const invalide = w=> (w.URL && !urlValide(w.URL)) || (w.Type_chaire && !types.includes(w.Type_chaire));
  function catalogue(ctx,etat) {
    const toutes = chaires(ctx);
    const erreur = indisponible(ctx);
    const groupes = titres.map(()=>[]);
    toutes.forEach(p=>{
      const contacts = ctx.rel.ficheProjet(p.id).parties.filter(a=>!a.Archive && a.Personne && !ctx.db.parId('personnes',a.Personne)?.Archive);
      const sujets = (p.Thematiques||[]).map(id=>ctx.db.parId('thematiques',id)).filter(t=>t && !t.Archive);
      const texte = [p.Titre,p.Type_chaire,titres[types.indexOf(p.Type_chaire)],p.Description,p.Statut,...contacts.map(c=>c._acteur.nom),...sujets.flatMap(t=>[t.Code,t.Nom_FR,t.Nom_EN])];
      if (!H.contient(texte.join(' '),etat.q)) return null;
      const index=types.indexOf(p.Type_chaire);
      groupes[index<0?3:index].push(html`<article class="bloc"><div class="bloc-corps">
        <h3>${lien('projets/projet/'+p.id,p.Titre||'Chaire sans titre')} ${badgeStatut(p.Statut)}</h3>
        ${contacts.map(a=>html`<p>${a.Role} · ${lien('ecosysteme/personne/'+a.Personne,a._acteur.nom)}</p>`)}
        ${p.Description ? html`<p>${p.Description.slice(0,200)}${p.Description.length>200?'…':''}</p>` : ''}
        ${H.vues.outilsEcosysteme.thematiques(ctx,p.Thematiques)}
        <p>${lien('cluster/projets/'+p.id,'Explorer les relations →')}</p>
      </div></article>`);
    });
    const fiches=groupes.map((g,i)=>g.length ? html`<section><h3>${titres[i]} · ${g.length}</h3><div class="grille-2">${g}</div></section>` : null).filter(Boolean);
    return html`<p class="ariane">${lien('recherche','Recherche')} › Chaires</p>
      <div class="barre-outils"><h2>Chaires · ${toutes.length}</h2>
      <input type="search" class="recherche-locale" data-etat-q aria-label="Filtrer les chaires" placeholder="Titre, personne, thème…" value="${etat.q||''}">
      ${erreur ? '' : html`<button class="btn primaire" data-action="chaire">+ Créer une chaire</button><button class="btn" data-action="importChaires">Intégrer le catalogue</button>`}</div>
      ${erreur ? html`<p class="bandeau attention">${erreur}</p>` : ''}
      ${fiches.length ? fiches : vide(toutes.length ? 'Aucune chaire pour ce filtre.' : 'Aucune chaire renseignée dans Grist.')}`;
  }
  const roles = ['Titulaire','Contact','Co-titulaire'];
  async function creer(ctx) {
    const erreur = indisponible(ctx);
    if (erreur) throw new H.ErreurDonnees(erreur);
    const statuts = await ctx.db.choix('projets','Statut');
    const contacts = ctx.db.lignes('personnes').filter(p=>!p.Archive).map(p=>({
      id:p.id,label:H.relations.nomPersonne(p),
      sous:ctx.rel.fichePersonne(p.id).rattachements.map(r=>r.structure?.Nom).filter(Boolean).join(' · '),
    }));
    const sujets = H.exploration.themes(ctx).map(t=>({id:t.id,label:H.exploration.nom(t),sous:[t.Code,t.Origine,t.Nom_EN].filter(Boolean).join(' · ')}));
    const corps = html`
      <label>Titre de la chaire<input name="Titre" required maxlength="300"></label>
      ${champsWeb({})}
      <label>Description<textarea name="Description" rows="4"></textarea></label>
      <label>Thématiques scientifiques${selecteur('themes',sujets,[],'Rechercher un thème ou un code…')}</label>
      <div class="ligne2"><label>Statut<select name="Statut">${options(statuts,'Préparation')}</select></label>
      <label>Rôle des personnes associées<select name="Role">${options(roles,'Titulaire')}</select></label></div>
      <label>Personnes existantes${selecteur('contacts',contacts,[],'Nom, prénom ou structure…')}</label>
      <details><summary>La personne manque ? Créer sa fiche</summary>
        <div class="ligne2"><label>Prénom<input name="Prenom" maxlength="120"></label><label>Nom<input name="Nom" maxlength="120"></label></div>
        <small>La nouvelle personne sera ajoutée aux personnes sélectionnées.</small>
      </details><p class="meta">La chaire et ses liens seront enregistrés en accès restreint.</p>`;
    const zone = H.ui.modale({titre:'Créer une chaire',libelleValider:'Créer la chaire',corps,async valider(form) {
      const valeurs = new FormData(form);
      const champ = k=>String(valeurs.get(k)||'').trim();
      const Titre=champ('Titre'), Nom=champ('Nom'), Prenom=champ('Prenom'), Role=champ('Role'), Statut=champ('Statut');
      const web=lireWeb(valeurs);
      if(invalide(web)) return ['Vérifiez le type et l’adresse HTTP ou HTTPS.'];
      const personnes = lireSelecteur(form,'contacts');
      const Thematiques = lireSelecteur(form,'themes');
      const {domaine,mission} = contexte(ctx);
      if (indisponible(ctx)) return [indisponible(ctx)];
      if (!Titre || !roles.includes(Role) || !statuts.includes(Statut)) return ['Vérifiez le titre, le rôle et le statut.'];
      if (chaires(ctx).some(p=>H.normaliser(p.Titre)===H.normaliser(Titre))) return ['Une chaire porte déjà ce titre. Vérifiez le catalogue.'];
      if ((Nom || Prenom) && (!Nom || !Prenom)) return ['Précisez le prénom et le nom de la nouvelle personne.'];
      if (!personnes.length && !Nom) return ['Sélectionnez une personne ou créez sa fiche.'];
      if (Nom && ctx.db.lignes('personnes').some(p=>H.normaliser(p.Nom)===H.normaliser(Nom) && H.normaliser(p.Prenom)===H.normaliser(Prenom)))
        return ['Ce nom et ce prénom existent déjà. Vérifiez la fiche dans l’annuaire avant de poursuivre.'];
      if (personnes.some(id=>!ctx.db.parId('personnes',id) || ctx.db.parId('personnes',id).Archive) ||
          Thematiques.some(id=>!H.exploration.themes(ctx).some(t=>t.id===id))) return ['Une référence a changé. Rouvrez le formulaire.'];
      const ops = [];
      const ajouter = (table,champs,idTemporaire)=>ops.push({type:'creer',table,idTemporaire,champs:{...champs,Confidentialite:'Restreint'}});
      ajouter('projets',{Titre,...web,Description:champ('Description'),Type:'Chaire',Statut,Thematiques,Domaines:[domaine.id],Sous_mission:mission.id},-1);
      if (Nom) { ajouter('personnes',{Nom,Prenom},-2); personnes.push(-2); }
      for (const Personne of personnes) ajouter('partiesPrenantes',{Projet:-1,Personne,Role});
      ajouter('historiqueProjets',{Projet:-1,Nouveau_statut:Statut,Date_transition:H.maintenant()});
      const [id] = await ctx.db.executer(ops);
      H.ui.toast('Chaire créée');
      ctx.naviguer(id>0 ? 'projets/projet/'+id : 'recherche/chaires');
      return [];
    }});
    H.ui.activerSelecteurs(zone);
  }
  H.actions.ACTIONS.modifierChaire = (ctx,{id})=>{
    const p=chaires(ctx).find(x=>x.id===Number(id));
    if(!p) return;
    H.ui.modale({titre:'Type et lien de la chaire',libelleValider:'Enregistrer',corps:champsWeb(p),async valider(form){
      const w=lireWeb(new FormData(form));
      if(invalide(w)) return ['Vérifiez le type et l’adresse HTTP ou HTTPS.'];
      await ctx.db.modifier('projets',p.id,w);
      H.ui.toast('Chaire mise à jour');
      return [];
    }});
  };
  H.actions.ACTIONS.importChaires = ctx=>H.ui.modale({titre:'Intégration des chaires SequoIA',libelleValider:'Intégrer les 12 fiches',corps:html`<p>Ajouter URL et Type_chaire dans Projets. Compléter les liens et catégories, conserver les fiches existantes, créer les chaires manquantes et leurs titulaires en accès restreint.</p><label>Catalogue JSON<textarea name="catalogue"></textarea></label>`,async valider(form){
    const rows=JSON.parse(new FormData(form).get('catalogue'));
    if(rows.length!==12 || new Set(rows.map(r=>r.code)).size!==12 || rows.some(r=>!types.includes(r.type)||!r.url.startsWith('https://cluster-sequoia.univ-rennes.fr/fr/')))return ['Catalogue incorrect'];
    const db=ctx.db;
    await db.charger(['projets','personnes','partiesPrenantes','historiqueProjets','thematiques']);
    if(indisponible(ctx))return [indisponible(ctx)];
    const {mission,domaine}=contexte(ctx);
    const ops=[];
    let next=-1;
    function add(table,champs){
      const idTemporaire=next--;
      ops.push({type:'creer',table,idTemporaire,champs:{...champs,Confidentialite:'Restreint'}});
      return idTemporaire;
    }
    const norm=H.normaliser;
    for(const r of rows){
      const matches=db.lignes('projets').filter(p=>[p.Titre,p.Acronyme].some(v=>norm(v||'')===norm(r.code))||p.URL===r.url);
      const fields={URL:r.url,Type_chaire:r.type};
      if(matches.length){
        const p=matches[0];
        if(matches.length!==1||!estChaire(p,mission,ctx)||(p.URL&&p.URL!==r.url)||(p.Type_chaire&&p.Type_chaire!==r.type))return ['Conflit '+r.code];
        const fin='\n\nFiche SequoIA — '+r.url;
        if(r.code!=='FANG'&&p.Description?.endsWith(fin))fields.Description=p.Description.slice(0,-fin.length);
        ops.push({type:'modifier',table:'projets',id:p.id,champs:fields});continue;
      }
      const Thematiques=H.exploration.themes(ctx).filter(t=>r.themes.includes(t.Code)||r.themes.includes(t.Nom_FR)).map(t=>t.id);
      const Projet=add('projets',{...fields,Titre:r.code,Description:r.description,Type:'Chaire',Statut:'En cours',Thematiques,Domaines:[domaine.id],Sous_mission:mission.id});
      for(const nom of r.nom.split(' et ')){
        const [Prenom,...reste]=nom.split(' '),Nom=reste.join(' ');
        const ps=db.lignes('personnes').filter(p=>norm(p.Nom)===norm(Nom)&&norm(p.Prenom)===norm(Prenom));
        if(ps.length>1||ps[0]?.Archive)return ['Homonyme ou archive '+nom];
        const Personne=ps[0]?.id||add('personnes',{Nom,Prenom});
        add('partiesPrenantes',{Projet,Personne,Role:r.code==='PYTHAI'?'Co-titulaire':'Titulaire'});
      }
      add('historiqueProjets',{Projet,Nouveau_statut:'En cours',Date_transition:H.maintenant()});
    }
    await db.preparerChaires(types);
    await db.executer(ops);
    H.ui.toast('Catalogue intégré');
    return [];
  }});
  H.actions.ACTIONS.chaire = creer;
  H.chaires = {infos,catalogue,chaires,contexte,estChaire};
})(typeof window !== 'undefined' ? window.Hub : globalThis.Hub);
