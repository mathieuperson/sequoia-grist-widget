(function(H){
  const {html,lien,section,options,vide,badgeStatut}=H.ui;
  const catalogue=ctx=>ctx.db.lignes('technologies').filter(t=>!t.Archive);
  const base=ctx=>'innovation/mission/'+ctx.db.lignes('missions').find(m=>m.Code==='SM-07'&&!m.Archive)?.id;
  const chemin=ctx=>base(ctx)+'/brique/';
  const refs=(ctx,k,ids)=>(Array.isArray(ids)?ids:[]).map(id=>ctx.db.parId(k,id)).filter(t=>t&&!t.Archive);
  const themes=(ctx,t)=>refs(ctx,'thematiques',t.Thematiques).filter(v=>/^P[1-3](\.\d+)?$/.test(v.Code));
  function liste(ctx,e){
    const ts=catalogue(ctx),types=[...new Set(ts.map(t=>t.Type).filter(Boolean))].sort();
    const codes=[...new Set(ts.flatMap(t=>themes(ctx,t).map(v=>v.Code)))].sort();
    const avecAxe=t=>themes(ctx,t).some(v=>v.Parent);
    const rows=ts.filter(t=>(!e.genre||t.Type===e.genre)&&(!e.axe||(e.axe==='À préciser'?!avecAxe(t):
      themes(ctx,t).some(v=>v.Code===e.axe||v.Code.startsWith(e.axe+'.'))))&&
      H.contient([t.Nom,t.Description,t.Porteurs_source,t.Structures_source,t.ID_externe].join(' '),e.brique));
    const actions=html`<button class="btn petit" data-action="import-veille">Importer une veille</button>`;
    return section('Catalogue',html`
      <div class="th-outils">
        <input type="search" class="recherche-locale" data-etat-brique aria-label="Rechercher une brique" placeholder="Nom, équipe, porteur…" value="${e.brique||''}">
        <select data-etat-genre aria-label="Type de brique">${options(types,e.genre,'Tous les types')}</select>
        <select data-etat-axe aria-label="Pilier ou axe">${options([...codes,'À préciser'],e.axe,'Tous les piliers et axes')}</select>
      </div>
      ${ts.length?html`<p class="meta">${rows.length} sur ${ts.length} · ${rows.filter(t=>!avecAxe(t)).length} sans axe précisé · ${rows.filter(t=>t.Validation_scientifique!=='Validé').length} rattachements à vérifier</p>`:''}
      ${rows.length?html`<ul class="liste-simple bt-liste">${rows.map(t=>html`<li>
        <div>${lien(chemin(ctx)+t.id,t.Nom)}<div class="meta">${[t.Description,t.Structures_source].filter(Boolean).join(' · ')}</div></div>
        <span class="meta">${t.Type}</span><strong>${themes(ctx,t).map(v=>v.Code).join(' · ')}${avecAxe(t)?'':' · Axe à préciser'}</strong>
      </li>`)}</ul>`:vide(ts.length?'Aucune brique pour cette sélection.':'Aucune brique recensée.')}`,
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
      ${section('Présentation',html`<p>${t.Description}</p><p>${[t.Porteurs_source,t.Structures_source].filter(Boolean).join(' · ')}</p>
        ${t.TRL?html`<p>TRL ${t.TRL}</p>`:''}${t.Licence?html`<p>Licence · ${t.Licence}</p>`:''}
        ${t.Propriete_intellectuelle?html`<p>${t.Propriete_intellectuelle}</p>`:''}`)}
      ${section('Feuille de route scientifique',html`<p>${t.Validation_scientifique} · Alignement indicatif ${t.Alignement_indicatif_sur_3||'–'}/3</p>
        ${themesLies.map(v=>html`<p>${lien('sciences/'+v.id,v.Code+' · '+v.Nom_FR)}</p>`)}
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
