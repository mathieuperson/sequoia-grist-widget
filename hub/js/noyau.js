// SequoIA Hub — noyau : espace de noms, utilitaires de texte et de dates.
// Scripts classiques (sans module ni build) : chaque fichier enrichit
// window.Hub, et les tests Node les chargent dans un bac à sable (vm).
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});

  const J = 86400; // un jour, en secondes (dates Grist)

  function echapper(v) {
    if (v === null || v === undefined) return '';
    return String(v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Comparaison et recherche insensibles à la casse et aux accents.
  function normaliser(v) {
    return String(v == null ? '' : v)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .trim();
  }
  function contient(texte, requete) {
    const q = normaliser(requete);
    if (!q) return true;
    const t = normaliser(texte);
    return q.split(/\s+/).every((mot) => t.includes(mot));
  }
  const comparerFr = (a, b) => String(a || '').localeCompare(String(b || ''), 'fr', { sensitivity: 'base' });

  // Dates : Grist stocke une Date en secondes depuis l'époque (minuit UTC),
  // une DateTime en secondes. On raisonne en jours calendaires de Paris.
  const FUSEAU = 'Europe/Paris';
  function jourCle(sec) {
    if (typeof sec !== 'number' || !isFinite(sec)) return null;
    return new Intl.DateTimeFormat('fr-CA', { timeZone: FUSEAU, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(sec * 1000));
  }
  function maintenant() { return Hub.horloge ? Hub.horloge() : Date.now() / 1000; }
  // Une Date Grist (minuit UTC) correspond au jour qu'elle porte en UTC.
  function jourDate(sec) {
    if (typeof sec !== 'number' || !isFinite(sec)) return null;
    return new Date(sec * 1000).toISOString().slice(0, 10);
  }
  // Écart en jours entre une Date Grist et aujourd'hui (négatif = passé).
  function joursJusqua(dateSec, now) {
    const j = jourDate(dateSec);
    if (!j) return null;
    const auj = jourCle(now === undefined ? maintenant() : now);
    return Math.round((Date.parse(j + 'T00:00:00Z') - Date.parse(auj + 'T00:00:00Z')) / 86400000);
  }
  function aujourdhuiDate(now) {
    // Minuit UTC du jour de Paris : la valeur qu'attend une colonne Date.
    return Date.parse(jourCle(now === undefined ? maintenant() : now) + 'T00:00:00Z') / 1000;
  }
  // Minuit à Paris pour une Date Grist (minuit UTC) : la convention des
  // interactions reprises (heure inconnue), changements d'heure compris.
  function minuitParis(dateSec) {
    if (typeof dateSec !== 'number' || !isFinite(dateSec)) return null;
    const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: FUSEAU, hour: '2-digit', hourCycle: 'h23' }).format(new Date(dateSec * 1000)));
    return dateSec - h * 3600;
  }
  function formatDate(sec, opts) {
    if (typeof sec !== 'number' || !isFinite(sec)) return '';
    const o = Object.assign({ heure: false }, opts || {});
    const d = new Date(sec * 1000);
    if (o.heure) return new Intl.DateTimeFormat('fr-FR', { timeZone: FUSEAU, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
    return new Intl.DateTimeFormat('fr-FR', { timeZone: o.utc === false ? FUSEAU : 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
  }
  function formatJourRelatif(dateSec, now) {
    const n = joursJusqua(dateSec, now);
    if (n === null) return '';
    if (n === 0) return "aujourd'hui";
    if (n === 1) return 'demain';
    if (n === -1) return 'hier';
    if (n < 0) return `il y a ${-n} j`;
    return `dans ${n} j`;
  }
  function formatMontant(v, devise) {
    if (typeof v !== 'number' || !isFinite(v)) return '';
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: devise || 'EUR', maximumFractionDigits: 0 }).format(v);
  }
  function initiales(nom) {
    const mots = String(nom || '').trim().split(/\s+/).filter(Boolean);
    return mots.length ? mots.slice(0, 2).map((m) => m[0].toUpperCase()).join('') : '?';
  }
  // URL affichable seulement si http(s) : jamais de javascript: ni data:.
  function urlSure(v) {
    const s = String(v || '').trim();
    if (!s) return null;
    const avecSchema = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s;
    return /^https?:\/\//i.test(avecSchema) ? avecSchema : null;
  }

  // Périmètre partagé des seules vues d'exploration. Les sélecteurs de
  // saisie, les dossiers métier et les historiques restent exhaustifs.
  function perimetre(ctx) {
    const jour = Hub.aujourdhuiDate();
    const actif = r => !r.Archive && (!r.Date_debut || r.Date_debut<=jour) && (!r.Date_fin || r.Date_fin>=jour);
    const prospects=new Set(), membres=new Set(), confirmes=new Set();
    for(const r of ctx.db.lignes('relationsStructures')) {
      if(!actif(r) || normaliser(r.Type_relation)!=='relation avec sequoia') continue;
      const statut=normaliser(r.Statut);
      if(statut==='prospect') prospects.add(r.Structure_source);
      if(statut==='consortium') membres.add(r.Structure_source);
      if(statut==='partenaire' || statut==='consortium') confirmes.add(r.Structure_source);
    }
    confirmes.forEach(id=>prospects.delete(id));
    const exclus=new Set(), autres=new Set();
    for(const r of ctx.db.lignes('rattachements')) {
      if(!actif(r) || !r.Structure) continue;
      (prospects.has(r.Structure)?exclus:autres).add(r.Personne);
    }
    autres.forEach(id=>exclus.delete(id));
    const visible=(table,id)=>ctx.inclureProspects || !(table==='structures'?prospects.has(id):table==='personnes' && exclus.has(id));
    return {visible,prospects,membres,confirmes};
  }
  function filtreProspects(ctx) {
    return Hub.ui.html`<label class="filtre-prospects"><input type="checkbox" data-prospects ${ctx.inclureProspects?'checked':''}> Inclure les prospects</label>`;
  }

  Object.assign(Hub, {
    perimetre, filtreProspects,
    J, FUSEAU, echapper, normaliser, contient, comparerFr,
    jourCle, jourDate, joursJusqua, aujourdhuiDate, maintenant, minuitParis,
    formatDate, formatJourRelatif, formatMontant, initiales, urlSure,
  });
})(typeof window !== 'undefined' ? window : globalThis);
