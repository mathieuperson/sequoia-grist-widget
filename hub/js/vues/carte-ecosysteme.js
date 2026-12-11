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
    const structures = ctx.db.lignes('structures').filter((s) => !s.Archive)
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

  function rendre(ctx, etat) {
    const natures = [...new Set(ctx.db.lignes('structures').filter((s) => !s.Archive).map((s) => s.Nature).filter(Boolean))].sort(Hub.comparerFr);
    const { points, sansPosition } = donnees(ctx, etat);
    return html`<div class="barre-outils">
      <input type="search" class="recherche-locale" data-etat-q aria-label="Rechercher sur la carte" placeholder="Nom, adresse, ville…" value="${etat.q || ''}">
      <select data-etat-nature aria-label="Nature"><option value="">Toutes natures</option>
        ${natures.map((n) => html`<option value="${n}" ${n === etat.nature ? 'selected' : ''}>${n}</option>`)}
      </select>
    </div>
    <p class="meta">${points.length} implantation${points.length === 1 ? '' : 's'} sur la carte · ${sansPosition.length} structure${sansPosition.length === 1 ? '' : 's'} sans point pour ces filtres</p>
    <div class="ecosy-carte" data-carte-ecosysteme role="region" aria-label="Carte géographique des acteurs"></div>
    ${!points.length ? vide('Aucune coordonnée GPS exploitable pour ces filtres.') : ''}
    ${sansPosition.length ? html`<details class="ecosy-sans-carte"><summary>Structures sans point (${sansPosition.length})</summary><ul class="liste-simple">
      ${sansPosition.map(({ s, adresse: libelle }) => html`<li>${logoStructure(s, 'petit')} ${fiche(s)}${libelle ? html`<span class="meta">${libelle}</span>` : ''}</li>`)}
    </ul></details>` : ''}`;
  }

  function monter(contenu, ctx, etat) {
    const zone = contenu.querySelector('[data-carte-ecosysteme]');
    if (!zone) return;
    const L = racine.L;
    if (!L) { zone.textContent = 'La carte ne peut pas être chargée.'; return; }
    const { points } = donnees(ctx, etat);
    const map = L.map(zone, { scrollWheelZoom: false, maxZoom: 19, zoomAnimation: false, fadeAnimation: false }).setView(CARTE_CENTRE_DEFAUT, CARTE_ZOOM_DEFAUT);
    if (racine.HubFondCarte) {
      L.geoJSON(racine.HubFondCarte, { interactive: false, attribution: 'Natural Earth',
        style: { color: '#b2c3cb', weight: 1, fillColor: '#f3f4ea', fillOpacity: 1 } }).addTo(map);
    }
    if (!zone.closest('[data-demo]')) {
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    }
    const marqueurs = L.markerClusterGroup({ showCoverageOnHover: false, animate: false });
    points.forEach(({ s, site, coord, adresse: libelle }) => {
      const label = [s.Nom, site?.Nom].filter(Boolean).join(' · ');
      const popup = html`<div class="ecosy-popup">${logoStructure(s, 'grand')}
        <div><strong>${fiche(s)}</strong>${site?.Nom ? html`<span class="meta">${site.Nom}</span>` : ''}
          ${libelle ? html`<span class="meta">${libelle}</span>` : ''}<span class="meta">${coord.join(', ')}</span></div></div>`;
      const marqueur = L.marker(coord, {
        title: label, alt: label,
        icon: L.divIcon({ className: 'ecosy-marqueur', html: String(logoStructure(s, 'petit')), iconSize: [42, 42], iconAnchor: [21, 21] }),
      }).bindPopup(String(popup), { maxWidth: 290 });
      marqueurs.addLayer(marqueur);
    });
    marqueurs.addTo(map);
    if (points.length) map.fitBounds(emprise(points.map((p) => p.coord)), { padding: [32, 32], maxZoom: 12 });
    const resize = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    resize.observe(zone);
    return () => { resize.disconnect(); map.stop(); map.remove(); };
  }

  Hub.carteEcosysteme = { rendre, monter, coordonneesDe, adresse };
})(typeof window !== 'undefined' ? window : globalThis);
