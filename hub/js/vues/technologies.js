(function(H){
  const {html,lien,section,options,vide,badgeStatut}=H.ui;
  const catalogue=ctx=>ctx.db.lignes('technologies').filter(t=>!t.Archive);
  const base=ctx=>'innovation/mission/'+ctx.db.lignes('missions').find(m=>m.Code==='SM-07'&&!m.Archive)?.id;
  const chemin=ctx=>base(ctx)+'/brique/';
  const refs=(ctx,k,ids)=>(Array.isArray(ids)?ids:[]).map(id=>ctx.db.parId(k,id)).filter(t=>t&&!t.Archive);
  const themes=(ctx,t)=>refs(ctx,'thematiques',t.Thematiques).filter(v=>/^P[1-3](\.\d+)?$/.test(v.Code));
  const nom=p=>H.relations.nomPersonne(p);
  const cle=v=>String(v||'').trim().normalize('NFC').replace(/\s+/g,' ').toLocaleLowerCase('fr');
  const porteurs=(ctx,t)=>refs(ctx,'personnes',t.Porteurs);
  function correspondances(ctx,t){
    const inscrits=new Set(porteurs(ctx,t).map(p=>p.id));
    const auteurs=String(t.Porteurs_source||'').split(/[;,·\n]+|\s+et\s+/i).map(cle).filter(Boolean);
    const personnes=ctx.db.lignes('personnes').filter(p=>!p.Archive), resultat=new Map();
    for(const auteur of auteurs){
      const candidats=personnes.filter(p=>[cle(nom(p)),cle([p.Prenom,p.Nom].filter(Boolean).join(' ')),cle([p.Nom,p.Prenom].filter(Boolean).join(' '))].includes(auteur));
      if(candidats.length===1&&!inscrits.has(candidats[0].id))resultat.set(candidats[0].id,candidats[0]);
    }
    return [...resultat.values()];
  }
  const contact=p=>lien('ecosysteme/personne/'+p.id,nom(p));
  function auteurs(ctx,t,detail=false){
    const lies=porteurs(ctx,t), proposes=correspondances(ctx,t);
    return html`
      ${lies.length?html`<div class="porteurs">${H.ui.icone('personne',15)}<strong>Porteurs CRM</strong> ${lies.map(contact)}</div>`:''}
      ${t.Porteurs_source?html`<div class="porteurs">${H.ui.icone('personne',15)}<strong>Auteurs / porteurs cités</strong> <span>${t.Porteurs_source}</span></div>`:''}
      ${proposes.length?html`<div class="porteurs"><strong>Contacts possibles (à confirmer)</strong> ${proposes.map(contact)}</div>`:''}
      ${!lies.length&&!t.Porteurs_source?html`<p class="meta">Auteurs / porteurs non renseignés</p>`:''}
      ${detail?html`<p class="meta">Utilisez « Éditer » → Porteurs pour confirmer ou compléter le rattachement CRM. Les auteurs cités ne sont pas nécessairement les porteurs de la technologie.</p>`:''}`;
  }
  function balises(ctx,t){
    const ids=new Set(themes(ctx,t).map(v=>v.id));
    for(const v of themes(ctx,t)){
      if(v.Parent&&/^P[1-3]$/.test(ctx.db.parId('thematiques',v.Parent)?.Code))ids.add(v.Parent);
    }
    return H.vues.outilsEcosysteme.thematiques(ctx,[...ids]);
  }
  function liste(ctx,e){
    const ts=catalogue(ctx),types=[...new Set(ts.map(t=>t.Type).filter(Boolean))].sort();
    const codes=[...new Set(ts.flatMap(t=>themes(ctx,t).map(v=>v.Code)))].sort();
    const avecAxe=t=>themes(ctx,t).some(v=>v.Parent);
    const rows=ts.filter(t=>(!e.genre||t.Type===e.genre)&&(!e.axe||(e.axe==='À préciser'?!avecAxe(t):
      themes(ctx,t).some(v=>v.Code===e.axe||v.Code.startsWith(e.axe+'.'))))&&
      H.contient([t.Nom,t.Description,t.Porteurs_source,t.Structures_source,t.ID_externe,...porteurs(ctx,t).map(nom),...themes(ctx,t).flatMap(v=>[v.Code,v.Nom_FR,v.Nom_EN])].join(' '),e.brique));
    const actions=html`<button class="btn petit" data-action="import-veille">Importer une veille</button>`;
    return section('Catalogue',html`
      <div class="th-outils">
        <input type="search" class="recherche-locale" data-etat-brique aria-label="Rechercher une brique" placeholder="Nom, équipe, porteur…" value="${e.brique||''}">
        <select data-etat-genre aria-label="Type de brique">${options(types,e.genre,'Tous les types')}</select>
        <select data-etat-axe aria-label="Pilier ou axe">${options([...codes,'À préciser'],e.axe,'Tous les piliers et axes')}</select>
      </div>
      ${ts.length?html`<p class="meta">${rows.length} sur ${ts.length} · ${rows.filter(t=>!avecAxe(t)).length} sans axe précisé · ${rows.filter(t=>t.Validation_scientifique!=='Validé').length} rattachements à vérifier</p>`:''}
      ${rows.length?html`<div class="liste-chaires">${rows.map(t=>html`<article class="carte-chaire">
        <header>${lien(chemin(ctx)+t.id,t.Nom,'nom-chaire')}${badgeStatut(t.Statut_valorisation)}</header>
        <span class="meta">${t.Type}</span>
        ${auteurs(ctx,t)}
        ${t.Structures_source?html`<div class="meta">${t.Structures_source}</div>`:''}
        ${t.Description?html`<p class="sujet-chaire">${t.Description}</p>`:''}
        <footer>${balises(ctx,t)}${avecAxe(t)?'':html`<span class="meta">Axe à préciser</span>`}</footer>
      </article>`)}</div>`:vide(ts.length?'Aucune brique pour cette sélection.':'Aucune brique recensée.')}`,
      {nombre:ts.length,actions});
  }
  function fiche(ctx,id){
    const t=ctx.db.parId('technologies',Number(id));
    const retour=lien(base(ctx),'Briques technologiques');
    if(!t||t.Archive)return html`${retour}${vide('Brique indisponible.')}`;
    const themesLies=themes(ctx,t);
    const dossiers=(titre,k,ids,url)=>{
      const items=refs(ctx,k,ids);
      return items.length?section(titre,html`<ul class="liste-simple">${items.map(r=>html`<li>${lien(url+r.id,r.Titre)} ${badgeStatut(r.Statut)}</li>`)}</ul>`):'';
    };
    return html`<p class="ariane">${retour} › ${t.ID_externe}</p>
      <header class="fiche-tete"><div><h2>${t.Nom}</h2><p>${t.Type} · ${t.Statut_valorisation}</p></div>${H.actions.boutonEdition('technologies',t)}</header>
      ${section('Porteurs et auteurs',html`${auteurs(ctx,t,true)}${t.Structures_source?html`<p><strong>Structures citées :</strong> ${t.Structures_source}</p>`:''}`)}
      ${section('Présentation',html`<p>${t.Description}</p>
        ${t.TRL?html`<p>TRL ${t.TRL}</p>`:''}${t.Licence?html`<p>Licence · ${t.Licence}</p>`:''}
        ${t.Propriete_intellectuelle?html`<p>${t.Propriete_intellectuelle}</p>`:''}`)}
      ${section('Feuille de route scientifique',html`<p>${t.Validation_scientifique} · Alignement indicatif ${t.Alignement_indicatif_sur_3||'–'}/3</p>
        ${balises(ctx,t)}
        ${themesLies.some(v=>v.Parent)?'':html`<p>Axe à préciser</p>`}<p>${t.Justification_rattachement}</p>`)}
      ${dossiers('Opportunités','opportunites',t.Opportunites,'projets/opportunite/')}
      ${dossiers('Projets','projets',t.Projets,'projets/projet/')}
      ${section('Source et vérifications',html`<p>${t.Document_source}</p>
        ${/^https:\/\//i.test(t.URL_source)?html`<a href="${t.URL_source}" target="_blank" rel="noopener noreferrer">${t.Type_lien||'Consulter la source'} ↗</a>`:''}
        ${t.Note_verification?html`<p>${t.Note_verification}</p>`:''}`)}`;
  }
  function liees(ctx,col,id){
    const rows=catalogue(ctx).filter(t=>Array.isArray(t[col])&&t[col].includes(id));
    return rows.length?section('Briques technologiques',html`<ul class="liste-simple">${rows.map(t=>html`<li>${lien(chemin(ctx)+t.id,t.Nom)}</li>`)}</ul>`):'';
  }
  H.technologies={liste,fiche,liees,chemin,catalogue};
})(typeof window!=='undefined'?window.Hub:globalThis.Hub);
