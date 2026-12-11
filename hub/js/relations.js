// SequoIA Hub — requêtes relationnelles sur les données chargées.
// Les relations inverses sont dérivées ici (une seule source de vérité par
// relation, dans Grist) : qui participe à quelle interaction, quelles
// opportunités concernent une structure, etc. Index reconstruits à chaque
// rechargement des données.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});

  function nomPersonne(p) {
    if (!p) return '';
    return p.Nom_complet || [p.Prenom, p.Nom].filter(Boolean).join(' ') || `Personne #${p.id}`;
  }
  function nomStructure(s) {
    if (!s) return '';
    return s.Nom || s.Sigle || `Structure #${s.id}`;
  }
  const grouperPar = (lignes, cle) => {
    const m = new Map();
    lignes.forEach((r) => {
      const valeurs = Array.isArray(r[cle]) ? r[cle] : [r[cle]];
      valeurs.forEach((v) => { if (v) { if (!m.has(v)) m.set(v, []); m.get(v).push(r); } });
    });
    return m;
  };
  const parDateDesc = (champ) => (a, b) => (b[champ] || 0) - (a[champ] || 0) || b.id - a.id;

  function construireIndex(db) {
    const participants = db.lignes('participants');
    const acteurs = db.lignes('acteursOpportunites');
    const relations = db.lignes('relationsStructures');
    const pp = db.lignes('partiesPrenantes');
    return {
      participantsParInteraction: grouperPar(participants, 'Interaction'),
      participantsParStructure: grouperPar(participants.map((p) => ({ ...p, _s: [p.Structure, p.Structure_representee].filter(Boolean) })), '_s'),
      participantsParPersonne: grouperPar(participants, 'Personne'),
      acteursParOpportunite: grouperPar(acteurs, 'Opportunite'),
      acteursParStructure: grouperPar(acteurs.map((a) => ({ ...a, _s: [a.Structure, a.Structure_representee].filter(Boolean) })), '_s'),
      acteursParPersonne: grouperPar(acteurs, 'Personne'),
      rattachementsParStructure: grouperPar(db.lignes('rattachements'), 'Structure'),
      rattachementsParPersonne: grouperPar(db.lignes('rattachements'), 'Personne'),
      sitesParStructure: grouperPar(db.lignes('sites'), 'Structure'),
      coordonneesParPersonne: grouperPar(db.lignes('coordonnees'), 'Personne'),
      relationsParSource: grouperPar(relations, 'Structure_source'),
      relationsParCible: grouperPar(relations, 'Structure_cible'),
      interactionsParOpportunite: grouperPar(db.lignes('interactions'), 'Opportunites'),
      interactionsParProjet: grouperPar(db.lignes('interactions'), 'Projets'),
      tachesParOpportunite: grouperPar(db.lignes('taches'), 'Opportunite'),
      tachesParInteraction: grouperPar(db.lignes('taches'), 'Interaction'),
      tachesParProjet: grouperPar(db.lignes('taches'), 'Projet'),
      tachesParStructure: grouperPar(db.lignes('taches'), 'Structures_concernees'),
      tachesParPersonne: grouperPar(db.lignes('taches').map((t) => ({ ...t, _p: [...(t.Personnes_concernees || []), ...(t.Responsables || [])] })), '_p'),
      historiqueParOpportunite: grouperPar(db.lignes('historiqueOpportunites'), 'Opportunite'),
      partiesParProjet: grouperPar(pp, 'Projet'),
      partiesParStructure: grouperPar(pp, 'Structure'),
      partiesParPersonne: grouperPar(pp, 'Personne'),
      documentsParStructure: grouperPar(db.lignes('documents'), 'Structures'),
      versionsParDocument: grouperPar(db.lignes('versions'), 'Document'),
    };
  }

  // Un index par jeu de données, invalidé à chaque rechargement.
  function relier(db) {
    let idx = null;
    db.abonner(() => { idx = null; });
    const I = () => (idx || (idx = construireIndex(db)));
    const uniques = (lignes) => [...new Map(lignes.map((r) => [r.id, r])).values()];

    const R = {
      index: I,
      nomPersonne: (id) => nomPersonne(db.parId('personnes', id)),
      nomStructure: (id) => nomStructure(db.parId('structures', id)),
      libelle(logique, id) {
        const r = db.parId(logique, id);
        if (!r) return '';
        if (logique === 'personnes') return nomPersonne(r);
        if (logique === 'structures') return nomStructure(r);
        return r.Titre || r.Objet || r.Nom || r.Code || `#${id}`;
      },
      // Libellé d'un participant ou d'un acteur : personne ou structure (I03).
      acteur(a) {
        if (a.Personne) return { type: 'personne', id: a.Personne, nom: R.nomPersonne(a.Personne), representee: a.Structure_representee ? R.nomStructure(a.Structure_representee) : '' };
        if (a.Structure) return { type: 'structure', id: a.Structure, nom: R.nomStructure(a.Structure) };
        return { type: 'inconnu', id: null, nom: '—' };
      },
      parents(sid) {
        return (I().relationsParSource.get(sid) || []).filter((r) => r.Type_relation === 'Composante de').map((r) => db.parId('structures', r.Structure_cible)).filter(Boolean);
      },
      enfants(sid) {
        return (I().relationsParCible.get(sid) || []).filter((r) => r.Type_relation === 'Composante de').map((r) => db.parId('structures', r.Structure_source)).filter(Boolean).sort((a, b) => Hub.comparerFr(a.Nom, b.Nom));
      },
      interactionsStructure(sid) {
        return uniques((I().participantsParStructure.get(sid) || []).map((p) => db.parId('interactions', p.Interaction)).filter(Boolean)).sort(parDateDesc('Date'));
      },
      interactionsPersonne(pid) {
        return uniques((I().participantsParPersonne.get(pid) || []).map((p) => db.parId('interactions', p.Interaction)).filter(Boolean)).sort(parDateDesc('Date'));
      },
      opportunitesStructure(sid) {
        const m = new Map();
        (I().acteursParStructure.get(sid) || []).forEach((a) => {
          const o = db.parId('opportunites', a.Opportunite);
          if (!o) return;
          if (!m.has(o.id)) m.set(o.id, { opportunite: o, roles: [] });
          if (a.Role && !m.get(o.id).roles.includes(a.Role)) m.get(o.id).roles.push(a.Role);
        });
        return [...m.values()];
      },
      opportunitesPersonne(pid) {
        const m = new Map();
        (I().acteursParPersonne.get(pid) || []).forEach((a) => {
          const o = db.parId('opportunites', a.Opportunite);
          if (!o) return;
          if (!m.has(o.id)) m.set(o.id, { opportunite: o, roles: [] });
          if (a.Role && !m.get(o.id).roles.includes(a.Role)) m.get(o.id).roles.push(a.Role);
        });
        return [...m.values()];
      },
      ficheStructure(sid) {
        const s = db.parId('structures', sid);
        if (!s) return null;
        const personnes = (I().rattachementsParStructure.get(sid) || []).map((r) => ({ rattachement: r, personne: db.parId('personnes', r.Personne) })).filter((x) => x.personne)
          .sort((a, b) => Hub.comparerFr(a.personne.Nom, b.personne.Nom));
        const relations = [...(I().relationsParSource.get(sid) || []), ...(I().relationsParCible.get(sid) || [])]
          .filter((r) => r.Type_relation !== 'Composante de')
          .map((r) => ({ relation: r, autre: db.parId('structures', r.Structure_source === sid ? r.Structure_cible : r.Structure_source) }));
        return {
          structure: s,
          parents: R.parents(sid),
          enfants: R.enfants(sid),
          relations,
          sites: I().sitesParStructure.get(sid) || [],
          personnes,
          interactions: R.interactionsStructure(sid),
          opportunites: R.opportunitesStructure(sid),
          projets: uniques((I().partiesParStructure.get(sid) || []).map((x) => db.parId('projets', x.Projet)).filter(Boolean)),
          taches: I().tachesParStructure.get(sid) || [],
          documents: I().documentsParStructure.get(sid) || [],
        };
      },
      fichePersonne(pid) {
        const p = db.parId('personnes', pid);
        if (!p) return null;
        return {
          personne: p,
          rattachements: (I().rattachementsParPersonne.get(pid) || []).map((r) => ({ rattachement: r, structure: db.parId('structures', r.Structure) })),
          coordonnees: I().coordonneesParPersonne.get(pid) || [],
          interactions: R.interactionsPersonne(pid),
          opportunites: R.opportunitesPersonne(pid),
          projets: uniques((I().partiesParPersonne.get(pid) || []).map((x) => db.parId('projets', x.Projet)).filter(Boolean)),
          taches: uniques(I().tachesParPersonne.get(pid) || []),
        };
      },
      ficheOpportunite(oid) {
        const o = db.parId('opportunites', oid);
        if (!o) return null;
        return {
          opportunite: o,
          acteurs: (I().acteursParOpportunite.get(oid) || []).map((a) => ({ ...a, _acteur: R.acteur(a) })),
          interactions: (I().interactionsParOpportunite.get(oid) || []).slice().sort(parDateDesc('Date')),
          taches: I().tachesParOpportunite.get(oid) || [],
          historique: (I().historiqueParOpportunite.get(oid) || []).slice().sort(parDateDesc('Date_transition')),
          projets: (o.Projets || []).map((id) => db.parId('projets', id)).filter(Boolean),
        };
      },
      ficheInteraction(iid) {
        const i = db.parId('interactions', iid);
        if (!i) return null;
        return {
          interaction: i,
          participants: (I().participantsParInteraction.get(iid) || []).map((p) => ({ ...p, _acteur: R.acteur(p) })),
          opportunites: (i.Opportunites || []).map((id) => db.parId('opportunites', id)).filter(Boolean),
          taches: I().tachesParInteraction.get(iid) || [],
        };
      },
      ficheProjet(pid) {
        const p = db.parId('projets', pid);
        if (!p) return null;
        return {
          projet: p,
          parties: (I().partiesParProjet.get(pid) || []).map((x) => ({ ...x, _acteur: R.acteur(x) })),
          interactions: (I().interactionsParProjet.get(pid) || []).slice().sort(parDateDesc('Date')),
          taches: I().tachesParProjet.get(pid) || [],
          opportunites: db.lignes('opportunites').filter((o) => (o.Projets || []).includes(pid)),
        };
      },
      // Dernier échange avec une structure (via ses participations).
      dernierEchangeStructure(sid) {
        const its = R.interactionsStructure(sid);
        return its.length ? its[0].Date : null;
      },
      // Structures d'une opportunité côté partenaire (pour les relances).
      partenairesOpportunite(oid) {
        return uniques((I().acteursParOpportunite.get(oid) || []).filter((a) => a.Structure && a.Role === 'Partenaire').map((a) => db.parId('structures', a.Structure)).filter(Boolean));
      },
    };
    return R;
  }

  function estPool(nom) {
    return /^pool (?:d['’]ingenieurs|ingenieurs)(?: (?:r&d|sequoia))?$/.test(Hub.normaliser(nom));
  }

  function structurePool(db) {
    const structures = db.lignes('structures').filter((s) => !s.Archive && estPool(s.Nom));
    return structures.length === 1 ? structures[0] : null;
  }

  function rattachementsPool(db, structure, date) {
    return db.lignes('rattachements').filter((r) => r.Structure === structure.id && !r.Archive
      && (!r.Date_debut || r.Date_debut <= date) && (!r.Date_fin || r.Date_fin >= date));
  }

  Hub.relations = { relier, nomPersonne, nomStructure, construireIndex, estPool, structurePool, rattachementsPool };
})(typeof window !== 'undefined' ? window : globalThis);
