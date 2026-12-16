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
  // Porteurs ou structures détentrices : références CRM d'abord, puis les mentions de la veille,
  // rapprochées de l'annuaire seulement quand un seul nom correspond.
  function mentions(ctx,table,ids,textes,correspond,libelle,roleRef,roleCite) {
    const type=table==='personnes'?'personne':'structure';
    const inscrits=refs(ctx,table,ids);
    const annuaire=ctx.db.lignes(table).filter(p=>!p.Archive);
    const res=inscrits.map(p=>({type,id:p.id,nom:libelle(p),role:roleRef}));
    for(const texte of textes){
      const candidats=annuaire.filter(p=>correspond(p,texte));
      const p=candidats.length===1?candidats[0]:null;
      if(p && res.some(r=>r.id===p.id)) continue;
      res.push(p?{type,id:p.id,nom:libelle(p),role:roleCite,note:(cle(texte)===cle(libelle(p))?'':texte+' · ')+'Correspondance CRM à confirmer'}
        :{type,id:null,nom:texte,role:roleCite+' · à rattacher au CRM'});
    }
    return res;
  }
  function acteurs(ctx,t) {
    return {
      porteurs:mentions(ctx,'personnes',t.Porteurs,citations(t.Porteurs_source,/[;,·\n]+|\s+et\s+(?!al\b)/i),
        personneCitee,nom,'Porteur référencé','Auteur ou porteur cité'),
      structures:mentions(ctx,'structures',t.Structures_detentrices,citations(t.Structures_source,/[;·\n]+/),
        (s,v)=>[s.Nom,s.Sigle,...(Array.isArray(s.Alias)?s.Alias:[])].some(n=>n&&cle(n)===cle(v)),
        H.relations.nomStructure,'Structure détentrice','Structure citée'),
    };
  }
  // Carte du catalogue : mêmes noms cliquables que sur la fiche, mentions non reliées en clair.
  function auteurs(ctx,t){
    const {porteurs,structures}=acteurs(ctx,t);
    // Noms en éléments directs de .porteurs : le séparateur « · » est posé par la feuille de style.
    const noms=l=>l.map(a=>a.id?lien('ecosysteme/'+a.type+'/'+a.id,a.nom):html`<span class="non-relie">${a.nom}</span>`);
    return html`${porteurs.length?html`<div class="porteurs">${H.ui.icone('personne',15)}${noms(porteurs)}</div>`:''}
      ${structures.length?html`<div class="porteurs">${H.ui.icone('institution',15)}${noms(structures)}</div>`:''}`;
  }
  // Lien vers la publication (notice HAL, article, dépôt de données). Les liens « Article HAL »
  // et « CV HAL » ne pointent pas sur la notice de la ressource elle-même : on le signale.
  const INDIRECTS=['article hal','cv hal'];
  function lienSource(t,compact){
    const url=/^https:\/\//i.test(t.URL_source||'')?t.URL_source:'';
    if(!url) return compact?'':html`<p class="lien-source vide-source">${H.ui.icone('lien',14)} Lien de publication à renseigner</p>`;
    const type=t.Type_lien||'Publication';
    const indirect=INDIRECTS.includes(H.normaliser(type));
    if(compact) return html`<a class="site-chaire" href="${url}" target="_blank" rel="noopener noreferrer">${/hal/i.test(type)?'HAL':type} ↗</a>`;
    return html`<p class="lien-source"><a href="${url}" target="_blank" rel="noopener noreferrer">${H.ui.icone('lien',14)}
      <strong>${type}</strong> <span>${url.replace(/^https:\/\/(www\.)?/,'')}</span> ↗</a>
      ${indirect?html`<small>Lien indirect : pas la notice de la ressource</small>`:''}</p>`;
  }
  // Type de brique : pastille colorée avec icône, repérable d'un coup d'œil (cartes, fiche, filtres).
  const TYPES={'logiciel':['code','Logiciel','Logiciels'],'jeu de donnees':['donnees','Jeu de données','Jeux de données'],
    'brevet':['brevet','Brevet','Brevets'],'modele ia':['etincelle','Modèle IA','Modèles IA'],
    'demonstrateur':['cible','Démonstrateur','Démonstrateurs']};
  const infoType=v=>TYPES[H.normaliser(v||'')]||['livre',v||'Type à préciser',v||'Type à préciser'];
  const classeType=v=>'type-'+(H.normaliser(v||'autre').replace(/[^a-z0-9]+/g,'-'));
  function pastilleType(v,grand){
    const [ico,libelle]=infoType(v);
    return html`<span class="type-brique ${classeType(v)}${grand?' grand':''}">${H.ui.icone(ico,grand?16:13)}${libelle}</span>`;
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
        <select data-etat-axe aria-label="Pilier ou axe">${options([...codes,'À préciser'],e.axe,'Tous les piliers et axes')}</select>
      </div>
      ${types.length>1?html`<div class="filtres-type" role="group" aria-label="Type de brique">
        <button type="button" data-etat-genre="" aria-pressed="${String(!e.genre)}">Tous <span class="compte">${ts.length}</span></button>
        ${types.map(v=>html`<button type="button" class="${classeType(v)}" data-etat-genre="${v}" aria-pressed="${String(e.genre===v)}">${H.ui.icone(infoType(v)[0],14)}${infoType(v)[2]} <span class="compte">${ts.filter(t=>t.Type===v).length}</span></button>`)}
      </div>`:''}
      ${ts.length?html`<p class="meta">${rows.length} sur ${ts.length} · ${rows.filter(t=>!avecAxe(t)).length} sans axe précisé · ${rows.filter(t=>t.Validation_scientifique!=='Validé').length} rattachements à vérifier</p>`:''}
      ${rows.length?html`<div class="liste-chaires">${rows.map(t=>html`<article class="carte-chaire">
        <header>${pastilleType(t.Type)}${badgeStatut(t.Statut_valorisation)}</header>
        ${lien(chemin(ctx)+t.id,t.Nom,'nom-chaire')}
        ${auteurs(ctx,t)}
        ${t.Description?html`<p class="sujet-chaire">${t.Description}</p>`:''}
        <footer>${balises(ctx,t)}${avecAxe(t)?'':html`<span class="meta">Axe à préciser</span>`}${lienSource(t,true)}</footer>
      </article>`)}</div>`:vide(ts.length?'Aucune brique pour cette sélection.':'Aucune brique recensée.')}`,
      {nombre:ts.length,actions});
  }
  function fiche(ctx,id){
    const t=ctx.db.parId('technologies',Number(id));
    const retour=lien(base(ctx),'Briques technologiques');
    if(!t||t.Archive)return html`${retour}${vide('Brique indisponible.')}`;
    const dossiers=(titre,k,ids,url)=>{
      const items=refs(ctx,k,ids);
      return items.length?section(titre,html`<ul class="liste-simple">${items.map(r=>html`<li>${lien(url+r.id,r.Titre)} ${badgeStatut(r.Statut)}</li>`)}</ul>`,{nombre:items.length}):'';
    };
    const score=t.Alignement_indicatif_sur_3;
    const {porteurs,structures}=acteurs(ctx,t);
    const aRattacher=[...porteurs,...structures].filter(a=>!a.id||a.note).length;
    // Le fil part du domaine : Innovation › mission parente › Briques technologiques › brique.
    const sm=ctx.db.lignes('missions').find(m=>m.Code==='SM-07'&&!m.Archive);
    const parent=sm&&ctx.db.parId('missions',sm.Parent);
    return html`${H.ui.ariane([['innovation','Innovation'],parent&&!parent.Archive&&['innovation/mission/'+parent.id,H.domaines.libelle(parent.Nom)],[base(ctx),'Briques technologiques']],t.Nom)}
      <header class="fiche-tete"><div class="fiche-titre">${pastilleType(t.Type,true)}<h2>${t.Nom}</h2>
        <p>${badgeStatut(t.Statut_valorisation)} ${H.ui.badge(t.Validation_scientifique,'discret')}${t.ID_externe?H.ui.badge(t.ID_externe,'discret'):''}${t.Famille_brevet&&t.Famille_brevet!==t.Nom?H.ui.badge('Famille · '+t.Famille_brevet,'discret'):''}</p>
        ${lienSource(t)}</div>
        <div class="fiche-actions">${H.actions.boutonEdition('technologies',t)}
          ${/* Une tâche n'a pas de lien vers une brique : on la range dans la sous-mission des briques,
               avec la structure détentrice, et son titre nomme la brique. Pas d'« Interaction » ici :
               la structure détentrice est côté Cluster, elle n'est pas un partenaire de l'échange. */''}
          <button type="button" class="btn" data-action="tache" data-mission="${sm?.id||''}" data-domaine="innovation"
            data-structure="${structures.find(a=>a.id)?.id||''}" data-titre-tache="${'Brique · '+t.Nom+' : '}">${H.ui.icone('plus',16)} Tâche</button></div></header>
      ${H.vues.outilsEcosysteme.apercu(ctx,{themes:t.Thematiques,groupes:[
        {titre:'Porteurs',acteurs:porteurs,vide:'Porteur à renseigner'},
        {titre:'Structures détentrices',acteurs:structures,vide:'Structure à renseigner'}]})}
      ${aRattacher?html`<p class="ap-rattacher">${aRattacher} mention${aRattacher>1?'s':''} de la veille à relier au CRM · ${lien('ecosysteme/personnes','Annuaire des contacts')} · ${lien('ecosysteme/structures','Annuaire des structures')}</p>`:''}
      <div class="crm-colonnes"><div>
        ${t.Description?section('Présentation de la technologie',html`<p class="texte">${t.Description}</p>`):''}
        ${dossiers('Opportunités','opportunites',t.Opportunites,'projets/opportunite/')}
        ${dossiers('Projets','projets',t.Projets,'projets/projet/')}
      </div><div>
        ${section('Rattachement scientifique',html`
          <dl class="champs"><dt>Validation</dt><dd>${t.Validation_scientifique||'—'}</dd>
          ${score!=null && score!==''?html`<dt>Alignement indicatif</dt><dd><strong>${score}/3</strong></dd>`:''}</dl>
          ${t.Justification_rattachement?html`<p>${t.Justification_rattachement}</p>`:''}`)}
        ${section('Maturité et propriété intellectuelle',html`<dl class="champs">
          <dt>TRL</dt><dd>${t.TRL||'À évaluer'}</dd>
          ${t.Licence?html`<dt>Licence</dt><dd>${t.Licence}</dd>`:''}
          ${t.Famille_brevet?html`<dt>Famille de brevets</dt><dd>${t.Famille_brevet}</dd>`:''}</dl>
          ${t.Propriete_intellectuelle?html`<p>${t.Propriete_intellectuelle}</p>`:''}`)}
        ${t.Document_source || t.Note_verification?section('Source et vérifications',html`
          ${t.Document_source?html`<p>${t.Document_source}</p>`:''}
          ${t.Note_verification?html`<p class="meta">${t.Note_verification}</p>`:''}`):''}
      </div></div>`;
  }
  function liees(ctx,col,id){
    const rows=catalogue(ctx).filter(t=>Array.isArray(t[col])&&t[col].includes(id));
    return rows.length?section('Briques technologiques',html`<ul class="liste-simple">${rows.map(t=>html`<li>${lien(chemin(ctx)+t.id,t.Nom)}</li>`)}</ul>`):'';
  }
  // Briques d'une personne ou d'une structure : liens CRM confirmés, puis mentions de la veille
  // rapprochées d'un seul nom de l'annuaire (signalées « à confirmer »).
  function pourActeur(ctx,type,id){
    const res=[];
    for(const t of catalogue(ctx)){
      const a=acteurs(ctx,t)[type==='personne'?'porteurs':'structures'].find(x=>x.id===id);
      if(a) res.push({brique:t,role:a.role,aConfirmer:Boolean(a.note)});
    }
    return res.sort((a,b)=>H.comparerFr(a.brique.Nom,b.brique.Nom));
  }
  H.technologies={liste,fiche,liees,chemin,catalogue,pourActeur};
})(typeof window!=='undefined'?window.Hub:globalThis.Hub);
