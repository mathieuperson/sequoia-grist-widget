// SequoIA Hub — règles métier pures (sans DOM ni Grist), testées en Node.
// Reprend les états calculés de la PR « Lots 1-2 » (etatsProjet) en les
// adaptant au modèle V1 : statuts, priorités et dates de revue sont lus
// dans Grist (Taches, Projets, Opportunites, Historique_statuts_*), jamais
// dans les options du widget. Seuils paramétrables.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { STATUTS_TACHE_CLOS, STATUTS_OPPORTUNITE_CLOS, STATUTS_PROJET_ACTIFS, ETAPES_OPPORTUNITE } = Hub.schema;

  const SEUILS = { froid: 45, stagne: 90, relance: 30, semaine: 7 };

  // ---- Tâches ----
  const tacheOuverte = (t) => !STATUTS_TACHE_CLOS.includes(t.Statut);
  const tacheEnAttente = (t) => t.Statut === 'En attente';
  const RANG_PRIORITE = { Haute: 0, Normale: 1, Basse: 2 };
  const rangPriorite = (p) => (p in RANG_PRIORITE ? RANG_PRIORITE[p] : 1);

  // Où ranger une tâche dans « Mon espace ».
  function horizonTache(t, now) {
    if (t.Statut === 'Réalisée') return 'realisee';
    if (t.Statut === 'Annulée') return 'annulee';
    const n = Hub.joursJusqua(t.Echeance, now);
    if (n === null) return 'sansEcheance';
    if (n < 0) return 'retard';
    if (n === 0) return 'aujourdhui';
    if (n <= SEUILS.semaine) return 'semaine';
    return 'plusTard';
  }
  const HORIZONS = [
    { cle: 'retard', label: 'En retard' },
    { cle: 'aujourdhui', label: "Aujourd'hui" },
    { cle: 'semaine', label: '7 prochains jours' },
    { cle: 'plusTard', label: 'Plus tard' },
    { cle: 'sansEcheance', label: 'Sans échéance' },
    { cle: 'realisee', label: 'Réalisées' },
    { cle: 'annulee', label: 'Annulées' },
  ];
  function trierTaches(a, b) {
    return (a.Echeance || Infinity) - (b.Echeance || Infinity) || rangPriorite(a.Priorite) - rangPriorite(b.Priorite) || Hub.comparerFr(a.Titre, b.Titre);
  }
  function grouperTaches(taches, now) {
    const g = Object.fromEntries(HORIZONS.map((h) => [h.cle, []]));
    taches.forEach((t) => g[horizonTache(t, now)].push(t));
    Object.values(g).forEach((l) => l.sort(trierTaches));
    g.realisee.sort((a, b) => (b.Date_realisation || 0) - (a.Date_realisation || 0) || b.id - a.id);
    return g;
  }
  // Champs à écrire pour cocher / décocher une tâche. La date de réalisation
  // est celle du clic : c'est une observation, pas une reconstitution.
  function basculerTache(t, now) {
    if (t.Statut === 'Réalisée') return { Statut: 'À faire', Date_realisation: null };
    return { Statut: 'Réalisée', Date_realisation: Hub.aujourdhuiDate(now) };
  }

  // ---- États d'une opportunité ou d'un projet (repris de la PR #73) ----
  // gravite : « critique » (bloqué, échéance dépassée) = à traiter maintenant ;
  // « surveiller » = à regarder sans urgence. « Sans prochaine action » touche
  // presque tous les dossiers : ton discret, pour ne pas noyer les urgences.
  const ETATS = [
    { cle: 'bloque', label: 'Bloqué', niveau: 'critique', gravite: 'critique' },
    { cle: 'retard', label: 'Échéance dépassée', niveau: 'critique', gravite: 'critique' },
    // La prochaine action a passé son échéance : le dossier n'est pas bloqué,
    // mais il glisse ; à surveiller (la tâche elle-même est déjà « en retard »).
    { cle: 'actionRetard', label: 'Action en retard', niveau: 'alerte', gravite: 'surveiller' },
    { cle: 'sansAction', label: 'Sans prochaine action', niveau: 'discret', gravite: 'surveiller' },
    { cle: 'froid', label: 'Froid', niveau: 'alerte', gravite: 'surveiller' },
    { cle: 'stagne', label: 'Stagne', niveau: 'info', gravite: 'surveiller' },
    { cle: 'aRevoir', label: 'À revoir', niveau: 'info', gravite: 'surveiller' },
  ];
  // ctx : { taches, dernierEchange, etapeDepuis, echeance, dateRevue, actif, now, seuils }
  // Une donnée absente ne déclenche rien : on ne suppose pas un âge inconnu.
  function etats(ctx) {
    const o = Object.assign({ taches: [], dernierEchange: null, etapeDepuis: null, echeance: null, dateRevue: null, actif: true, now: Hub.maintenant() }, ctx || {});
    const s = Object.assign({}, SEUILS, o.seuils || {});
    const depuis = (t) => (typeof t === 'number' ? Math.max(0, Math.floor((o.now - t) / Hub.J)) : null);
    const ouvertes = o.taches.filter(tacheOuverte);
    const attente = ouvertes.filter(tacheEnAttente);
    const aFaire = ouvertes.filter((t) => !tacheEnAttente(t)).sort(trierTaches);
    const e = {
      actif: !!o.actif,
      bloque: attente.length ? attente[0] : null,
      prochaine: aFaire[0] || null,
      ouvertes: ouvertes.length,
      joursSansEchange: depuis(o.dernierEchange),
      joursEtape: depuis(o.etapeDepuis),
      joursAvantRevue: Hub.joursJusqua(o.dateRevue, o.now),
    };
    const echeanceJ = Hub.joursJusqua(o.echeance, o.now);
    e.flags = {
      bloque: e.actif && !!e.bloque,
      retard: e.actif && echeanceJ !== null && echeanceJ < 0,
      actionRetard: e.actif && !!e.prochaine && (Hub.joursJusqua(e.prochaine.Echeance, o.now) ?? 0) < 0,
      sansAction: e.actif && !e.bloque && !e.prochaine,
      froid: e.actif && e.joursSansEchange !== null && e.joursSansEchange > s.froid,
      stagne: e.actif && e.joursEtape !== null && e.joursEtape > s.stagne,
      aRevoir: e.actif && e.joursAvantRevue !== null && e.joursAvantRevue <= 0,
    };
    // Au plus trois étiquettes, les plus graves d'abord.
    e.etiquettes = ETATS.filter((x) => e.flags[x.cle]).slice(0, 3);
    e.urgence = (e.flags.bloque ? 8 : 0) + (e.flags.retard ? 6 : 0) + (e.flags.actionRetard ? 5 : 0) + (e.flags.sansAction ? 4 : 0) + (e.flags.froid ? 3 : 0) + (e.flags.aRevoir ? 2 : 0) + (e.flags.stagne ? 1 : 0);
    e.gravite = e.flags.bloque || e.flags.retard ? 'critique' : e.urgence > 0 ? 'surveiller' : null;
    return e;
  }
  const opportuniteActive = (o) => !!o.Statut && !STATUTS_OPPORTUNITE_CLOS.includes(o.Statut);
  const projetActif = (p) => STATUTS_PROJET_ACTIFS.includes(p.Statut);

  function etatsOpportunite(fiche, now, seuils) {
    const o = fiche.opportunite;
    const derniere = fiche.historique[0];
    return etats({
      taches: fiche.taches,
      dernierEchange: fiche.interactions.length ? fiche.interactions[0].Date : null,
      etapeDepuis: derniere && derniere.Nouveau_statut === o.Statut ? derniere.Date_transition : null,
      echeance: o.Echeance, dateRevue: o.Date_revue,
      actif: opportuniteActive(o), now, seuils,
    });
  }
  function etatsProjet(fiche, now, seuils) {
    const p = fiche.projet;
    return etats({
      taches: fiche.taches,
      dernierEchange: fiche.interactions.length ? fiche.interactions[0].Date : null,
      echeance: p.Date_fin_prevue, dateRevue: p.Date_revue,
      actif: projetActif(p), now, seuils,
    });
  }

  // ---- Entonnoir ----
  function colonnesEntonnoir(opportunites, inclureClos) {
    const etapes = ETAPES_OPPORTUNITE.filter((e) => inclureClos || e.groupe !== 'clos');
    const cols = [{ statut: '', label: 'Statut à fixer', groupe: 'revue', items: [] }]
      .concat(etapes.map((e) => ({ statut: e.statut, label: e.statut, groupe: e.groupe, items: [] })));
    const parStatut = new Map(cols.map((c) => [c.statut, c]));
    opportunites.forEach((o) => {
      const col = parStatut.get(o.Statut || '');
      if (col) col.items.push(o);
      else if (o.Statut && !STATUTS_OPPORTUNITE_CLOS.includes(o.Statut)) {
        // Statut hors vocabulaire : une colonne à part plutôt qu'une perte.
        const c = { statut: o.Statut, label: o.Statut, groupe: 'autre', items: [o] };
        cols.push(c); parStatut.set(o.Statut, c);
      }
    });
    return cols.filter((c) => c.items.length || c.groupe !== 'revue');
  }

  // ---- Relances : partenaires d'opportunités actives sans échange récent ----
  function relances(opportunites, partenairesDe, dernierEchangeDe, now, seuils) {
    const s = Object.assign({}, SEUILS, seuils || {});
    const vues = new Map();
    opportunites.filter(opportuniteActive).forEach((o) => {
      partenairesDe(o.id).forEach((st) => {
        if (vues.has(st.id)) { vues.get(st.id).opportunites.push(o); return; }
        const d = dernierEchangeDe(st.id);
        const jours = typeof d === 'number' ? Math.floor((now - d) / Hub.J) : null;
        if (jours === null || jours > s.relance) vues.set(st.id, { structure: st, jours, opportunites: [o] });
      });
    });
    return [...vues.values()].sort((a, b) => (b.jours === null ? Infinity : b.jours) - (a.jours === null ? Infinity : a.jours) || Hub.comparerFr(a.structure.Nom, b.structure.Nom));
  }

  // ---- Indicateurs ----
  function compter(lignes, cle) {
    const m = {};
    lignes.forEach((r) => { const k = r[cle] || '(non renseigné)'; m[k] = (m[k] || 0) + 1; });
    return m;
  }
  function serieMensuelle(dates, now, mois) {
    const n = mois || 12;
    const d = new Date(now * 1000);
    const base = d.getUTCFullYear() * 12 + d.getUTCMonth();
    const serie = Array.from({ length: n }, (_, i) => {
      const m = base - (n - 1) + i;
      return { cle: `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`, valeur: 0 };
    });
    dates.forEach((t) => {
      if (typeof t !== 'number') return;
      const x = new Date(t * 1000);
      const i = x.getUTCFullYear() * 12 + x.getUTCMonth() - (base - (n - 1));
      if (i >= 0 && i < n) serie[i].valeur++;
    });
    return serie;
  }
  // Montant estimé d'une opportunité. Grist met 0 par défaut dans une colonne
  // numérique et la reprise du CRM a écrit 0 pour « inconnu » : 0 ou vide
  // signifie « non estimé », jamais « 0 € ». Renvoie le montant (> 0) ou null.
  function montantEstime(o) {
    const v = o && o.Montant_estime;
    return typeof v === 'number' && isFinite(v) && v > 0 ? v : null;
  }
  // Total des montants estimés ; les dossiers non estimés sont comptés à part.
  function totalMontants(ops) {
    let total = 0, nonEstimes = 0;
    (ops || []).forEach((o) => { const v = montantEstime(o); if (v === null) nonEstimes++; else total += v; });
    return { total, nonEstimes };
  }
  function indicateurs(src, now) {
    const o = Object.assign({ opportunites: [], interactions: [], taches: [], projets: [] }, src);
    const actives = o.opportunites.filter(opportuniteActive);
    const { total: montantPipeline, nonEstimes: montantsNonEstimes } = totalMontants(actives);
    const g = grouperTaches(o.taches, now);
    return {
      opportunites: { total: o.opportunites.length, actives: actives.length, aRevoir: o.opportunites.filter((x) => !x.Statut).length, parStatut: compter(o.opportunites, 'Statut'), montantPipeline, montantsNonEstimes },
      interactions: { total: o.interactions.length, trenteJours: o.interactions.filter((i) => typeof i.Date === 'number' && now - i.Date <= 30 * Hub.J && i.Date <= now).length, parMois: serieMensuelle(o.interactions.map((i) => i.Date), now, 12), parType: compter(o.interactions, 'Type') },
      taches: { ouvertes: o.taches.filter(tacheOuverte).length, retard: g.retard.length, semaine: g.aujourdhui.length + g.semaine.length, realisees30: o.taches.filter((t) => t.Statut === 'Réalisée' && typeof t.Date_realisation === 'number' && now - t.Date_realisation <= 30 * Hub.J).length },
      projets: { total: o.projets.length, actifs: o.projets.filter(projetActif).length, parStatut: compter(o.projets, 'Statut') },
    };
  }

  // ---- Périodes des indicateurs COPIL ----
  // Bornes en jours calendaires de Paris : le COPIL raisonne en année civile
  // ou en trimestre, pas en fenêtres glissantes. fin = maintenant (on ne
  // compte jamais un échange planifié comme réalisé). debut null = sans limite.
  const PERIODES = [
    { cle: '30j', label: '30 jours' },
    { cle: 'trimestre', label: 'Trimestre' },
    { cle: 'annee', label: 'Année civile' },
    { cle: 'precedente', label: 'Année précédente' },
    { cle: 'tout', label: 'Depuis le début' },
  ];
  // Par défaut l'année civile en cours : c'est la grille du COPIL.
  const PERIODE_DEFAUT = 'annee';
  function periode(cle, now) {
    const t = typeof now === 'number' ? now : Hub.maintenant();
    const [a, m] = Hub.jourCle(t).split('-').map(Number);
    const minuit = (iso) => Hub.minuitParis(Date.parse(iso + 'T00:00:00Z') / 1000);
    if (cle === 'trimestre') {
      const q = Math.floor((m - 1) / 3);
      return { cle, label: `T${q + 1} ${a}`, debut: minuit(`${a}-${String(q * 3 + 1).padStart(2, '0')}-01`), fin: t };
    }
    // Année précédente : du 1er janvier au 31 décembre de N-1, à Paris (fin = veille de minuit).
    if (cle === 'precedente') return { cle, label: `Année ${a - 1}`, debut: minuit(`${a - 1}-01-01`), fin: minuit(`${a}-01-01`) - 1 };
    if (cle === 'tout') return { cle, label: 'Depuis le début', debut: null, fin: t };
    if (cle === '30j') return { cle, label: '30 derniers jours', debut: t - 30 * Hub.J, fin: t };
    return { cle: 'annee', label: `Année ${a}`, debut: minuit(`${a}-01-01`), fin: t };
  }
  const dansPeriode = (date, p) => typeof date === 'number' && date <= p.fin && (p.debut === null || date >= p.debut);
  // Série pour l'histogramme : un point par mois de la période (par année au-delà
  // de 24 mois), en ne comptant que les dates de la période : la somme des
  // barres est égale au total affiché dans la tuile.
  function seriePeriode(dates, p) {
    const valides = dates.filter((d) => dansPeriode(d, p));
    const mois = (d) => Hub.jourCle(d).slice(0, 7);
    const debut = p.debut !== null ? mois(p.debut) : valides.length ? valides.map(mois).sort()[0] : mois(p.fin);
    const [a0, m0] = debut.split('-').map(Number), [a1, m1] = mois(p.fin).split('-').map(Number);
    const n = (a1 - a0) * 12 + (m1 - m0) + 1;
    const parAn = n > 24;
    const cles = parAn ? Array.from({ length: a1 - a0 + 1 }, (_, i) => String(a0 + i))
      : Array.from({ length: n }, (_, i) => { const k = a0 * 12 + m0 - 1 + i; return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`; });
    const serie = cles.map((cle) => ({ cle, valeur: 0 }));
    const index = new Map(cles.map((c, i) => [c, i]));
    valides.forEach((d) => { const i = index.get(parAn ? mois(d).slice(0, 4) : mois(d)); if (i !== undefined) serie[i].valeur++; });
    return { pas: parAn ? 'annee' : 'mois', serie };
  }

  // ---- Piliers P1, P2, P3 ----
  // Pilier d'une liste de thématiques : le code « P2 » ou « P2.1 », sinon on
  // remonte les parents (thématique fine rangée sous un axe).
  const CODES_PILIERS = ['P1', 'P2', 'P3'];
  function piliers(ids, parId) {
    const res = new Set();
    (ids || []).forEach((id) => {
      let t = parId(id);
      for (let i = 0; t && i < 6; i++) {
        const m = /^(P[1-3])(\.|$)/.exec(t.Code || '');
        if (m) { res.add(m[1]); break; }
        t = t.Parent ? parId(t.Parent) : null;
      }
    });
    return CODES_PILIERS.filter((c) => res.has(c));
  }
  // Répartition d'objets par pilier. Un objet sur deux piliers compte dans
  // chacun (multi le dit) ; « sans » rassemble les objets sans pilier.
  function repartitionPiliers(objets, piliersDe) {
    const r = { P1: [], P2: [], P3: [], sans: [], total: objets.length, multi: 0 };
    objets.forEach((o) => {
      const ps = piliersDe(o);
      if (!ps.length) r.sans.push(o);
      if (ps.length > 1) r.multi++;
      ps.forEach((c) => r[c].push(o));
    });
    return r;
  }

  // ---- Validation des saisies (avant écriture) ----
  function validerTache(champs) {
    const err = [];
    if (!String(champs.Titre || '').trim()) err.push('Le titre est obligatoire.');
    if (champs.Date_debut && champs.Echeance && champs.Echeance < champs.Date_debut) err.push("L'échéance précède le début.");
    return err;
  }
  function validerInteraction(champs, participants) {
    const err = [];
    if (typeof champs.Date !== 'number') err.push('La date est obligatoire.');
    if (!String(champs.Objet || '').trim()) err.push("L'objet est obligatoire.");
    (participants || []).forEach((p) => { if (!!p.Personne === !!p.Structure) err.push('Chaque participant est une personne ou une structure.'); });
    return err;
  }

  Hub.metier = {
    SEUILS, HORIZONS, ETATS, horizonTache, grouperTaches, trierTaches, basculerTache, tacheOuverte, rangPriorite,
    etats, etatsOpportunite, etatsProjet, opportuniteActive, projetActif,
    colonnesEntonnoir, relances, indicateurs, montantEstime, totalMontants, serieMensuelle, compter, validerTache, validerInteraction,
    PERIODES, PERIODE_DEFAUT, periode, dansPeriode, seriePeriode, CODES_PILIERS, piliers, repartitionPiliers,
  };
})(typeof window !== 'undefined' ? window : globalThis);
