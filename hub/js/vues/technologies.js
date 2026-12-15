(function(H){
  const {html,lien,section,options,vide,badgeStatut}=H.ui;
  const catalogue=ctx=>ctx.db.lignes('technologies').filter(t=>!t.Archive);
  const base=ctx=>'innovation/mission/'+ctx.db.lignes('missions').find(m=>m.Code==='SM-07'&&!m.Archive)?.id;
  const chemin=ctx=>base(ctx)+'/brique/';
  const refs=(ctx,k,ids)=>(Array.isArray(ids)?ids:[]).map(id=>ctx.db.parId(k,id)).filter(t=>t&&!t.Archive);
  const themes=(ctx,t)=>refs(ctx,'thematiques',t.Thematiques).filter(v=>/^P[1-3](\.\d+)?$/.test(v.Code));
  const nom=p=>H.relations.nomPersonne(p);
  const cle=v=>H.normaliser(v).replace(/\s+/g,' ');
  const porteurs=(ctx,t)=>refs(ctx,'personnes',t.Porteurs);
  const contact=p=>lien('ecosysteme/personne/'+p.id,nom(p));
  function citations(texte, separateur) {
    return [...new Set(String(texte||'').split(separateur).map(v=>v.trim()).filter(Boolean))];
  }
  function personneCitee(p, citation) {
    const auteur=cle(citation).replace(/\s+et al\.?$/,'');
    const prenom=cle(p.Prenom), famille=cle(p.Nom);
    if(auteur===cle(nom(p))) return true;
    if(!prenom || !famille) return false;
    return [prenom+' '+famille, famille+' '+prenom, prenom[0]+'. '+famille].includes(auteur);
  }
  function partiesPrenantes(ctx,t) {
    const lignes=[];
    function groupe(table,ids,mentions,role,citation,correspond,libelle,route,visuel) {
      const inscrits=refs(ctx,table,ids);
      const annuaire=ctx.db.lignes(table).filter(p=>!p.Archive);
      function ligne(p,texte,precision) {
        lignes.push(html`<li><span class="crm-identite">${p?visuel(p):H.ui.icone(table==='personnes'?'personne':'institution',22)}
          <span>${p?lien('ecosysteme/'+route+'/'+p.id,libelle(p)):texte}<small>${precision}</small></span></span></li>`);
      }
      inscrits.forEach(p=>ligne(p,'',role));
      for(const texte of mentions){
        const candidats=annuaire.filter(p=>correspond(p,texte));
        const p=candidats.length===1?candidats[0]:null;
        if(p && inscrits.some(r=>r.id===p.id)) continue;
        ligne(p,texte,p?citation+' · '+texte+' · Correspondance CRM à confirmer':citation);
      }
    }
    groupe('personnes',t.Porteurs,citations(t.Porteurs_source,/[;,·\n]+|\s+et\s+(?!al\b)/i),
      'Porteur référencé','Auteur ou porteur cité',personneCitee,nom,'personne',p=>H.ui.avatar(nom(p),'petit'));
    groupe('structures',t.Structures_detentrices,citations(t.Structures_source,/[;·\n]+/),
      'Structure détentrice','Structure citée',(s,v)=>[s.Nom,s.Sigle,...(Array.isArray(s.Alias)?s.Alias:[])].some(n=>n&&cle(n)===cle(v)),
      H.relations.nomStructure,'structure',s=>H.ui.logoStructure(s,'petit'));
    return section('Parties prenantes',lignes.length?html`<ul class="liste-simple">${lignes}</ul>`:vide('Aucune partie prenante renseignée.'),
      {actions:lien('ecosysteme/personnes','Annuaire des contacts')});
  }
  function auteurs(ctx,t){
    const lies=porteurs(ctx,t);
    return html`${lies.length?html`<div class="porteurs">${H.ui.icone('personne',15)}<strong>Porteurs</strong> ${lies.map(contact)}</div>`:''}
      ${t.Porteurs_source?html`<div class="porteurs"><strong>Auteurs / porteurs cités</strong> ${t.Porteurs_source}</div>`:''}`;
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
    const avecAxe=themesLies.some(v=>v.Parent && v.Actif!==false);
    const score=t.Alignement_indicatif_sur_3;
    const source=/^https:\/\//i.test(t.URL_source)?t.URL_source:'';
    return html`<nav class="ariane" aria-label="Fil d’Ariane">${retour} ${t.ID_externe?html` › ${t.ID_externe}`:''}</nav>
      <header class="fiche-tete"><div class="fiche-titre"><h2>${t.Nom}</h2>
        <p>${H.ui.badge(t.Type,'discret')} ${badgeStatut(t.Statut_valorisation)}</p>
        ${balises(ctx,t)}</div><div class="fiche-actions">${H.actions.boutonEdition('technologies',t)}</div></header>
      <div class="crm-colonnes"><div>
        ${partiesPrenantes(ctx,t)}
        ${t.Description?section('Présentation de la technologie',html`<p class="texte">${t.Description}</p>`):''}
        ${dossiers('Opportunités','opportunites',t.Opportunites,'projets/opportunite/')}
        ${dossiers('Projets','projets',t.Projets,'projets/projet/')}
      </div><div>
        ${section('Feuille de route scientifique',html`
          ${H.ui.badge(t.Validation_scientifique,'discret')}
          ${score!=null && score!==''?html`<p>Alignement indicatif <strong>${score}/3</strong></p>`:''}
          ${avecAxe?'':html`<p class="meta">Axe à préciser</p>`}
          ${t.Justification_rattachement?html`<p>${t.Justification_rattachement}</p>`:''}`)}
        ${t.TRL || t.Licence || t.Propriete_intellectuelle || t.Famille_brevet?section('Maturité et propriété intellectuelle',html`
          ${t.TRL?html`<p>Niveau de maturité · TRL ${t.TRL}</p>`:''}
          ${t.Licence?html`<p>Licence · ${t.Licence}</p>`:''}
          ${t.Famille_brevet?html`<p>Famille de brevets · ${t.Famille_brevet}</p>`:''}
          ${t.Propriete_intellectuelle?html`<p>${t.Propriete_intellectuelle}</p>`:''}`):''}
        ${t.Document_source || source || t.Note_verification?section('Source et vérifications',html`
          ${t.Document_source?html`<p>${t.Document_source}</p>`:''}
          ${source?html`<a class="lien" href="${source}" target="_blank" rel="noopener noreferrer">${t.Type_lien||'Consulter la source'} ↗</a>`:''}
          ${t.Note_verification?html`<p>${t.Note_verification}</p>`:''}`):''}
      </div></div>`;
  }
  function liees(ctx,col,id){
    const rows=catalogue(ctx).filter(t=>Array.isArray(t[col])&&t[col].includes(id));
    return rows.length?section('Briques technologiques',html`<ul class="liste-simple">${rows.map(t=>html`<li>${lien(chemin(ctx)+t.id,t.Nom)}</li>`)}</ul>`):'';
  }
  H.technologies={liste,fiche,liees,chemin,catalogue};
})(typeof window!=='undefined'?window.Hub:globalThis.Hub);
