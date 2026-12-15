// Import de veille depuis deux exports CSV. Les contenus restent dans Grist.
(function(H){
  function verifier(ok,message){if(!ok) throw new H.ErreurDonnees(message);}
  function lire(texte){
    if (!texte.trim()) return [];
    const lignes=[];
    let ligne=[],champ='',guillemets=false;
    const s=texte.trim().replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n';
    const sep=s.split('\n')[0].includes('\t')?'\t':s.split('\n')[0].includes(';')?';':',';
    for(let i=0;i<s.length;i++){
      const c=s[i];
      if(c==='"'&&guillemets&&s[i+1]==='"'){champ+='"';i++;}
      else if(c==='"') guillemets=!guillemets;
      else if(!guillemets&&(c===sep||c==='\n')){
        ligne.push(champ.trim());champ='';
        if(c==='\n'){if(ligne.some(Boolean)) lignes.push(ligne);ligne=[];}
      } else champ+=c;
    }
    const entete=lignes.shift()||[];
    verifier(!guillemets&&entete.includes('ID_import')&&new Set(entete).size===entete.length,'En-tête CSV ou guillemets invalides.');
    return lignes.map((row,i)=>{
      verifier(row.length===entete.length,'Nombre de champs incorrect, ligne '+(i+2));
      return Object.fromEntries(entete.map((col,j)=>[col,row[j]]));
    });
  }

  // Libellés de travail des exports de veille, rapprochés de FDR-2025.
  const alias={
    'Fondements théoriques et conceptuels de l’IA':'P1.1',
    'Hybridation des approches symboliques et de l’apprentissage statistique':'P1.2',
    'Évaluation et validation des technologies d’apprentissage automatique':'P1.3',
    'Architectures matérielles performantes pour l’inférence et l’apprentissage':'P1.4',
    'IA pour la cybersécurité':'P2.1',
    'Observation environnementale, télédétection et intégration de données':'P3.2'
  };
  function preparer(db,tech,pistes,sources){
    verifier(tech.length>0&&tech.length+pistes.length<=500,'Prévoyez au moins une brique et au plus 500 fiches par lot.');
    const document=tech[0].Document_source;
    verifier(document&&[...tech,...pistes].every(t=>t.Document_source===document),'Un seul document source est attendu par lot.');
    const themes=db.lignes('thematiques').filter(t=>t.Actif&&!t.Archive&&t.Origine==='Feuille de route');
    const mission=db.lignes('missions').find(m=>m.Code==='SM-07'&&m.Actif&&!m.Archive&&m.Niveau===2);
    verifier(mission&&db.parId('missions',mission.Parent)?.Code==='M-TT','Sous-mission Briques technologiques introuvable.');
    const existing=sources.find(s=>s.Nom===document);
    const code='SRC-VEILLE-'+tech[0].ID_import;
    verifier(existing||!sources.some(s=>s.Code===code),'Code source déjà attribué.');
    const commun={Confidentialite:'Interne',Source:existing?.id||-1};
    const source=existing?null:{Code:code,Nom:document,Type:'Document',Frequence:'Ponctuelle',Actif:true,Confidentialite:'Interne'};
    const vus=new Set();
    function unique(x,k,pattern){
      const id=x.ID_import,nom=H.normaliser(x.Nom);
      verifier(pattern.test(id)&&nom,'Nom ou identifiant invalide.');
      const keys=[id,k+':'+nom,...(x.URL_source?[x.URL_source]:[])];
      verifier(!keys.some(v=>vus.has(v))&&!db.lignes(k).some(r=>r.ID_externe===id||
        H.normaliser(r.Nom||r.Titre)===nom||(x.URL_source&&r.URL_source===x.URL_source)),'Doublon possible pour '+id+'. Aucun ajout.');
      keys.forEach(v=>vus.add(v));
    }
    const parCode=new Map();
    const briques=tech.map(t=>{
      unique(t,'technologies',/^TECH-[\w-]+$/);
      const id=t.ID_import;
      const p=themes.find(v=>v.Code===t.Pilier_propose&&/^P[1-3]$/.test(v.Code));
      const axe=t.Axe_intitule_propose;
      const a=axe&&themes.find(v=>v.Code===axe||v.Nom_FR===axe||v.Code===alias[axe]);
      verifier(p&&(!axe||a&&a.Parent===p.id),'Axe ou pilier incompatible pour '+id);
      const date=H.ui.champVersDate(t.Date_recensement);
      verifier(Number.isFinite(date)&&H.jourDate(date)===t.Date_recensement&&['1','2','3'].includes(t.Alignement_indicatif_sur_3)
        && t.Type&&/^https:\/\//i.test(t.URL_source)&&t.Statut_qualification==='À qualifier'&&t.Validation_scientifique==='À confirmer','Vérifiez les données de '+id);
      const row={...commun,TRL:null,ID_externe:id,Alignement_indicatif_sur_3:Number(t.Alignement_indicatif_sur_3),
        Date_recensement:date,Thematiques:['L',p.id,...(a?[a.id]:[])],Opportunites:['L'],Statut_valorisation:t.Statut_qualification};
      for(const field of ['Nom','Type','Famille_brevet','Porteurs_source','Structures_source','Description','Licence',
        'Type_lien','URL_source','Document_source','Note_verification','Justification_rattachement','Validation_scientifique'])
        row[field]=t[field]||'';
      parCode.set(id,row);
      return row;
    });
    const opportunites=pistes.map((o,i)=>{
      unique(o,'opportunites',/^MAT-[\w-]+$/);
      const id=-(i+2);
      const liens=[...new Set((o.Technologies_ID_import||'').split(';').map(s=>parCode.get(s.trim())))];
      verifier(liens.every(Boolean)&&o.Domaine==='Innovation'&&o.Mission==='Valorisation et transfert'&&o.Statut==='À qualifier'&&
        /^(?:[0-9]|1[0-5])$/.test(o.Score_indicatif_sur_15),'Vérifiez la piste et ses références pour '+o.ID_import);
      liens.forEach(t=>t.Opportunites.push(id));
      const champs={...commun,ID_externe:o.ID_import,Titre:o.Nom,Description:o.Description||'',Statut:'Identification',
        Sous_mission:mission.id,Date_identification:Math.min(...liens.map(t=>t.Date_recensement)),
        Thematiques:['L',...new Set(liens.flatMap(t=>t.Thematiques.slice(1)))],
        Commentaire:['À qualifier · score indicatif '+o.Score_indicatif_sur_15+'/15',
          'Partenaires pressentis (non confirmés) — '+(o.Partenaires_pressentis_non_confirmes||'Aucun'),
          'Rattachement scientifique proposé, à confirmer.',document].join('\n\n')};
      return {id,champs,historique:{...commun,Opportunite:id,Nouveau_statut:champs.Statut,Date_transition:H.maintenant(),
        Motif:'Recensement initial · '+o.ID_import,Service:'SequoIA Hub'}};
    });
    return {source,opportunites,briques};
  }

  function importer(ctx){
    const {modale,html,toast}=H.ui;
    const zone=modale({titre:'Importer une veille technologique',libelleValider:'Vérifier le lot',
      corps:html`<p>Collez les CSV avec leurs en-têtes. Chaque lot doit provenir d’un même document. Les doublons bloquent le lot.</p>
        <label>Briques avec piliers et axes<textarea rows="5" name="tech"></textarea></label>
        <label>Pistes de valorisation (facultatif)<textarea rows="4" name="pistes"></textarea></label>`,
      valider(form){
        const tech=lire(form.elements.tech.value),pistes=lire(form.elements.pistes.value);
        const lot=preparer(ctx.db,tech,pistes,[]);
        modale({titre:'Vérifier avant import',libelleValider:'Importer dans Grist',
          corps:html`<p>${tech[0].Document_source}</p><p>${tech.length} briques à qualifier · ${pistes.length} opportunités au stade Identification · ${lot.briques.filter(t=>t.Thematiques.length===2).length} axes à préciser.</p>
            <p>Confidentialité interne. Les partenaires restent des pistes. ${ctx.db.disponible('technologies')?'':'La table Technologies sera créée.'}</p>
            <ul>${[...tech,...pistes].map(t=>html`<li>${t.ID_import} · ${t.Nom}</li>`)}</ul>`,
          async valider(){await ctx.db.importerVeille(tech,pistes);toast('Veille importée');}});
      }});
    return zone;
  }
  H.veille={preparer,lire,importer};
})(typeof window!=='undefined'?window.Hub:globalThis.Hub);
