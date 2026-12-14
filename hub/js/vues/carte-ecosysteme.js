(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, lien, vide, logoStructure } = Hub.ui;
  const { CARTE_LAT, CARTE_LON, CARTE_CENTRE_DEFAUT, CARTE_ZOOM_DEFAUT, coordonnees, emprise } = racine.carte;

  const coordonneesDe = (r) => coordonnees(
    CARTE_LAT.map((c) => r[c]).find((v) => v != null && v !== ''),
    CARTE_LON.map((c) => r[c]).find((v) => v != null && v !== ''),
  );
  const adresse = (r) => [r.Adresse || r.adresse, [r.Code_postal || r.code_postal, r.Ville || r.ville].filter(Boolean).join(' '),
    r.Pays || r.pays].filter(Boolean).join(', ');
  const routeStructure = (s) => `ecosysteme/structure/${s.id}`;
  const fiche = (s) => lien(routeStructure(s), s.Nom || 'Sans nom');

  function donnees(ctx, etat) {
    const theme = Number(etat.theme);
    const sujets = new Set([theme,...(theme ? ctx.db.lignes('thematiques').filter(t=>!t.Archive && t.Parent===theme).map(t=>t.id) : [])]);
    const {visible}=Hub.perimetre(ctx);
    const structures = ctx.db.lignes('structures').filter((s) => !s.Archive && visible('structures',s.id))
      .filter(s=>!etat.secteur || s.Secteurs?.includes(Number(etat.secteur)))
      .filter(s=>!theme || s.Thematiques?.some(id=>sujets.has(id)))
      .filter((s) => !etat.nature || s.Nature === etat.nature);
    const sitesParStructure = ctx.rel.index().sitesParStructure;
    const points = [];
    const sansPosition = [];
    structures.forEach((s) => {
      const sites = (sitesParStructure.get(s.id) || []).filter((x) => !x.Archive);
      const nom = [s.Nom, s.Sigle, s.Nature, ...(s.Alias || []), ...(s.Categories || [])].filter(Boolean).join(' ');
      const correspond = (x) => Hub.contient(`${nom} ${x.Nom || ''} ${adresse(x)}`, etat.q);
      const sitesFiltres = sites.filter(correspond);
      const places = sitesFiltres.map((x) => ({ s, site: x, coord: coordonneesDe(x), adresse: adresse(x) })).filter((p) => p.coord);
      if (places.length) {
        points.push(...places);
      } else if (correspond(s) || sitesFiltres.length) {
        const coord = sites.some(coordonneesDe) ? null : coordonneesDe(s);
        if (coord && correspond(s)) points.push({ s, site: null, coord, adresse: adresse(s) });
        else sansPosition.push({ s, adresse: [...new Set([adresse(s), ...sitesFiltres.map(adresse)].filter(Boolean))].join(' · ') });
      }
    });
    return { points, sansPosition };
  }

  // Repères du schéma régional. Les pôles sont des regroupements de
  // proximité, indépendants du découpage administratif des métropoles.
  const poles = [
    ['Rennes',48.11,-1.67], ['Brest',48.39,-4.49], ['Lannion',48.75,-3.46],
    ['Quimper',47.98,-4.10], ['Saint-Malo',48.65,-2], ['Lorient',47.75,-3.36],
    ['Vannes',47.65,-2.77], ['Guer',47.94,-2.13], ['Lamballe',48.47,-2.51],
  ];
  const couleurs = ['#268bcd','#805cab','#35a87a'];
  const libelles = ['Économie','Enseignement et recherche','Autres acteurs'];
  const type = s => ({economique:0,academique:1,recherche:1})[Hub.normaliser(s.Nature)] ?? 2;
  const cleVille = v => Hub.normaliser(v).replace(/[-* ]/g,'');
  function commune(p) {
    const v = String(p.site?.Ville || p.s.Ville || '').trim().replace(/\*$/,'');
    return ({cessonsevigne:'Cesson-Sévigné',brest:'Brest'})[cleVille(v)] || v || 'Commune non renseignée';
  }
  function poleDe(p) {
    const cp = String(p.site?.Code_postal || p.s.Code_postal || '').trim();
    if (!/^(22|29|35|56)\d{3}$/.test(cp)) return null;
    const [lat,lon] = p.coord;
    const distance = ([,y,x]) => (lat-y)**2 + ((lon-x)*0.67)**2;
    return poles.reduce((a,b)=>distance(a)<=distance(b)?a:b)[0];
  }
  function regrouper(points,cle) {
    const groupes = new Map();
    for (const p of points) {
      const nom = cle(p);
      if (!nom) continue;
      if (!groupes.has(nom)) groupes.set(nom,[]);
      groupes.get(nom).push(p);
    }
    return [...groupes].sort(([a,x],[b,y])=>y.length-x.length || Hub.comparerFr(a,b));
  }
  function anneau(points) {
    const parts = [0,0,0];
    points.forEach(p=>parts[type(p.s)]++);
    let debut = 0;
    const fond = parts.map((n,i)=>{
      const fin = debut + 100*n/points.length;
      const segment = couleurs[i]+' '+debut+'% '+fin+'%';
      debut = fin;
      return segment;
    }).join(',');
    const taille = Math.min(92,24+7*Math.sqrt(points.length));
    const legende = parts.map((n,i)=>libelles[i]+' : '+n).join(' · ');
    return html`<span class="atlas-disque" title="${legende}" style="--diam:${taille};background:conic-gradient(${fond})"><b>${points.length}</b></span>`;
  }
  function schema(groupes,choisi) {
    return html`<div class="atlas-schema" role="group" aria-label="Pôles bretons">
      <svg viewBox="0 0 877 535" preserveAspectRatio="none" aria-hidden="true">
        <path d="M936.2 -99.9 L667.7 -99.9 L676.6 31.6 L687.4 94.7 L707.1 123.6 L676.6 128.9 L630.1 134.1 L624.7 107.8 L594.3 121.0 L587.1 147.3 L587.1 123.6 L567.4 134.1 L540.6 115.7 L528.1 131.5 L513.7 121.0 L492.2 144.6 L467.2 160.4 L447.5 134.1 L427.8 94.7 L411.7 78.9 L399.2 89.4 L390.2 65.8 L368.7 84.2 L331.2 76.3 L311.5 92.0 L322.2 107.8 L300.7 113.1 L270.3 102.6 L254.2 123.6 L241.7 99.9 L218.4 113.1 L195.1 121.0 L173.6 115.7 L136.0 139.4 L103.8 152.5 L98.4 181.5 L100.2 205.1 L136.0 199.9 L162.9 189.4 L182.6 210.4 L202.3 210.4 L189.7 226.2 L155.7 218.3 L139.6 205.1 L136.0 228.8 L125.3 226.2 L136.0 252.5 L153.9 234.1 L184.4 239.3 L189.7 263.0 L166.5 270.9 L137.8 273.5 L103.8 284.0 L137.8 294.6 L166.5 297.2 L173.6 334.0 L170.1 347.2 L196.9 349.8 L209.4 328.8 L230.9 320.9 L256.0 331.4 L263.1 347.2 L291.8 347.2 L318.6 357.7 L349.1 373.5 L359.8 362.9 L374.1 378.7 L395.6 407.6 L393.8 433.9 L402.8 428.7 L399.2 412.9 L418.9 405.0 L433.2 418.2 L438.6 402.4 L456.5 397.1 L467.2 412.9 L445.7 420.8 L472.6 426.1 L499.4 418.2 L517.3 426.1 L511.9 447.1 L495.8 455.0 L511.9 481.3 L537.0 489.2 L562.1 486.5 L587.1 476.0 L562.1 499.7 L565.6 526.0 L576.4 547.0 L936.2 610.2 Z" fill="#fbfcf9" stroke="#afceda" stroke-width="1.5"/>
        <g fill="#fbfcf9"><ellipse cx="42" cy="174" rx="8" ry="5"/><circle cx="66" cy="193" r="3"/>
        <ellipse cx="383" cy="470" rx="13" ry="7"/><ellipse cx="331" cy="389" rx="9" ry="4"/></g>
        <g fill="#678ba1" font-size="12" font-weight="600" letter-spacing="3">
          <text x="84" y="98">MANCHE</text><text x="320" y="252">BRETAGNE</text><text x="65" y="446">ATLANTIQUE</text>
        </g>
      </svg>
      ${groupes.map(([nom,points])=>{
        const [,lat,lon] = poles.find(p=>p[0]===nom);
        return html`<button type="button" class="atlas-pole" data-pole="${nom}" aria-pressed="${String(nom===choisi)}"
          style="left:${(lon+5.33)*17900/877}%;top:${(49.12-lat)*26300/535}%">
          ${anneau(points)}<span class="atlas-nom">${nom}</span></button>`;
      })}
    </div>`;
  }
  function modele(ctx,etat) {
    const {points,sansPosition} = donnees(ctx,etat);
    const groupes = regrouper(points,poleDe);
    const region = groupes.reduce((n,[,ps])=>n+ps.length,0);
    const [nom,sites] = groupes.find(([k])=>k===etat.pole) || groupes[0] || ['',[]];
    const villes = regrouper(sites,commune);
    const ville = villes.find(([k])=>k===etat.ville);
    const mode = etat.periode==='tous' || !region || (!etat.periode && etat.q?.trim() && region<points.length) ? 'tous' :
      etat.periode==='detail' && nom===etat.pole ? 'detail' : 'region';
    return {points,sansPosition,groupes,region,nom,villes,sites,mode,ville,
      visibles:mode==='tous'?points:mode==='detail' && ville?ville[1]:sites};
  }
  function panneau(v) {
    if (v.mode==='region') return html`<aside class="atlas-detail">
      <small>PÔLE SÉLECTIONNÉ</small><h3>${v.nom}<strong>${v.sites.length}</strong></h3>
      <p class="meta">Implantations par commune</p>
      <div class="atlas-scroll">${v.villes.map(([ville,ps])=>html`
        <button type="button" class="atlas-ville" data-ville="${ville}">
          <span>${ville}<b>${ps.length}</b></span><i style="--part:${100*ps.length/v.villes[0][1].length}%"></i>
        </button>`)}</div>
      <button type="button" class="btn primaire" data-ville="">Voir les sites du pôle →</button></aside>`;
    return html`<aside class="atlas-detail"><small>IMPLANTATIONS</small>
      <h3>${v.mode==='tous'?'Tous les sites':v.ville?.[0] || v.nom}<strong>${v.visibles.length}</strong></h3>
      ${v.mode==='detail'?html`<button class="btn" data-pole="${v.nom}">← Retour au pôle</button>`:''}
      <div class="atlas-scroll">${v.visibles.slice().sort((a,b)=>Hub.comparerFr(a.s.Nom,b.s.Nom)).map(p=>
        lien(routeStructure(p.s),html`${logoStructure(p.s,'petit')}<span>${p.s.Nom}<small>${commune(p)} · ${p.s.Nature||'Structure'}</small></span>`,'atlas-site'))}</div></aside>`;
  }
  function rendre(ctx, etat) {
    const natures = [...new Set(ctx.db.lignes('structures').filter(s=>!s.Archive).map(s=>s.Nature).filter(Boolean))].sort(Hub.comparerFr);
    const v = modele(ctx,etat);
    const options = (table,val) => ctx.db.lignes(table).filter(t=>!t.Archive && t.Actif!==false).map(t=>
      html`<option value="${t.id}" ${Number(val)===t.id?'selected':''}>${t.Code && table==='thematiques'?t.Code+' · ':''}${t.Nom_FR||t.Nom||t.Code}</option>`);
    return html`<div class="atlas">
      <div class="atlas-outils">
        <input type="search" data-etat-q aria-label="Rechercher sur la carte" placeholder="Structure, adresse, ville…" value="${etat.q||''}">
        <select data-etat-nature aria-label="Nature"><option value="">Tous les acteurs</option>
          ${natures.map(n=>html`<option value="${n}" ${n===etat.nature?'selected':''}>${n==='Economique'?'Économique':n}</option>`)}</select>
        <select data-etat-secteur aria-label="Secteur"><option value="">Tous les secteurs</option>${options('secteurs',etat.secteur)}</select>
        <select data-etat-theme aria-label="Thématique"><option value="">Tous les thèmes</option>${options('thematiques',etat.theme)}</select>
        ${Hub.filtreProspects(ctx)}
        <div class="ds-filtres"><button data-etat-periode="region" aria-pressed="${String(v.mode!=='tous')}" ${!v.region?'disabled':''}>Bretagne · ${v.region}</button>
        <button data-etat-periode="tous" aria-pressed="${String(v.mode==='tous')}">Tous les sites · ${v.points.length}</button></div>
        ${etat.q||etat.nature||etat.secteur||etat.theme?html`<button class="btn" data-atlas-reset>Effacer les filtres</button>`:''}
      </div>
      ${v.points.length?html`<div class="atlas-corps">
        ${v.mode==='region'?html`<div class="atlas-region">${schema(v.groupes,v.nom)}
          <div class="atlas-legende">${libelles.map((s,i)=>html`<span><i style="background:${couleurs[i]}"></i>${s}</span>`)}</div></div>`
          :html`<div class="ecosy-carte" data-carte-ecosysteme role="region" aria-label="Carte géographique des acteurs"></div>`}
        ${panneau(v)}
      </div>`:vide('Aucune implantation géolocalisée pour ces filtres.')}
      ${v.mode==='region'?html`<p class="meta">Carte schématique · Pôles de proximité · Bretagne selon les codes postaux 22, 29, 35 et 56.</p>`:''}
      ${v.sansPosition.length?html`<details class="ecosy-sans-carte"><summary>Structures sans localisation (${v.sansPosition.length})</summary><ul class="liste-simple">
        ${v.sansPosition.map(({s,adresse:libelle})=>html`<li>${logoStructure(s,'petit')} ${fiche(s)} <span class="meta">${libelle}</span></li>`)}
      </ul></details>`:''}</div>`;
  }

  function monter(contenu, ctx, etat) {
    const atlas = contenu.querySelector('.atlas');
    if (!atlas) return;
    const v = modele(ctx,etat);
    atlas.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b) return;
      if(b.hasAttribute('data-atlas-reset')) {
        for(const k of ['q','theme','secteur','nature','pole','ville','periode']) delete etat[k];
      } else if(b.hasAttribute('data-pole')) {
        Object.assign(etat,{pole:b.dataset.pole,ville:'',periode:'region'});
      } else if(b.hasAttribute('data-ville')) {
        Object.assign(etat,{pole:v.nom,ville:b.dataset.ville,periode:'detail'});
      } else return;
      ctx.rafraichir();
      const cible=contenu.querySelector('.atlas-pole[aria-pressed=true],.atlas-detail .btn');
      cible?.focus({preventScroll:true});
      const detail=contenu.querySelector('.atlas-detail');
      if(detail && detail.getBoundingClientRect().top>innerHeight-100) detail.scrollIntoView({block:'nearest'});
    });
    const zone = contenu.querySelector('[data-carte-ecosysteme]');
    if (!zone) return;
    const L = racine.L;
    if (!L) { zone.textContent = 'La carte ne peut pas être chargée.'; return; }
    const points = v.visibles;
    const map = L.map(zone, { scrollWheelZoom: false, maxZoom: 19, zoomAnimation: false, fadeAnimation: false }).setView(CARTE_CENTRE_DEFAUT, CARTE_ZOOM_DEFAUT);
    if (racine.HubFondCarte) {
      // Le tracé de secours doit rester derrière les tuiles, y compris au zoom urbain.
      map.createPane('fondSecours').style.zIndex = '150';
      L.geoJSON(racine.HubFondCarte, { pane:'fondSecours', interactive: false, attribution: 'Natural Earth',
        style: { color: '#b2c3cb', weight: 1, fillColor: '#f3f4ea', fillOpacity: 1 } }).addTo(map);
    }
    if (!zone.closest('[data-demo]')) {
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    }
    const marqueurs = L.markerClusterGroup({showCoverageOnHover:false,animate:false,maxClusterRadius:42,
      iconCreateFunction(groupe) {
        const membres=groupe.getAllChildMarkers().map(m=>m.options.atlasPoint);
        const taille=Math.min(92,24+7*Math.sqrt(membres.length));
        return L.divIcon({className:'atlas-cluster',html:String(anneau(membres)),iconSize:[taille,taille]});
      },
    });
    points.forEach(point => {
      const {s,site,coord,adresse:libelle}=point;
      const label = [s.Nom, site?.Nom].filter(Boolean).join(' · ');
      const popup = html`<div class="ecosy-popup">${logoStructure(s, 'grand')}
        <div><strong>${fiche(s)}</strong>${site?.Nom ? html`<span class="meta">${site.Nom}</span>` : ''}
          ${libelle ? html`<span class="meta">${libelle}</span>` : ''}<span class="meta">${coord.join(', ')}</span></div></div>`;
      const marqueur = L.marker(coord, {
        title: label, alt: label, atlasPoint:point,
        icon: L.divIcon({ className: 'ecosy-marqueur', html: String(logoStructure(s, 'petit')), iconSize: [42, 42], iconAnchor: [21, 21] }),
      }).bindPopup(String(popup), { maxWidth: 290 });
      marqueurs.addLayer(marqueur);
    });
    marqueurs.addTo(map);
    const selection = JSON.stringify([v.mode,v.nom,etat.ville,etat.q,etat.theme,etat.nature,etat.secteur,ctx.inclureProspects]);
    if (etat.cadrage?.selection === selection) {
      map.setView(etat.cadrage.centre, etat.cadrage.zoom);
    } else if (points.length) {
      map.fitBounds(emprise(points.map((p) => p.coord)), { padding: [46, 46], maxZoom: 15 });
    }
    const memoriser = () => {
      const {lat,lng} = map.getCenter();
      etat.cadrage = {selection, centre:[lat,lng], zoom:map.getZoom()};
    };
    map.on('moveend', memoriser);
    memoriser();
    const resize = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    resize.observe(zone);
    return () => { resize.disconnect(); map.off('moveend', memoriser); map.stop(); map.remove(); };
  }

  Hub.carteEcosysteme = { rendre, monter, coordonneesDe, adresse, modele, poleDe };
})(typeof window !== 'undefined' ? window : globalThis);
