// Données FICTIVES pour faire tourner le Hub complet dans un navigateur de test
// (navigation, focus, modale, captures). Aucun nom réel : organismes, personnes
// et dossiers sont inventés. Les tables sont fournies au format Grist (colonnes
// parallèles) par une fausse source, comme le ferait docApi.fetchTable().
(function () {
  const J = 86400;
  const jour = (iso) => Date.parse(iso + 'T00:00:00Z') / 1000;
  const T = {
    domaines: [
      { id: 1, Code: 'REC', Nom: 'Recherche' }, { id: 2, Code: 'INN', Nom: 'Innovation' },
      { id: 3, Code: 'FOR', Nom: 'Formation' }, { id: 4, Code: 'EVT', Nom: 'Événementiel' }, { id: 5, Code: 'OPS', Nom: 'Opérations' },
    ],
    missions: [
      { id: 1, Code: 'M-01', Nom: 'Recherche académique', Niveau: 1, Domaines: [1] },
      { id: 2, Code: 'SM-01', Nom: 'Chaires', Niveau: 2, Parent: 1, Domaines: [1] },
      { id: 3, Code: 'SM-02', Nom: 'Doctorats', Niveau: 2, Parent: 1, Domaines: [1] },
      { id: 10, Code: 'M-10', Nom: 'Recherche partenariale', Niveau: 1, Domaines: [2], Description: 'Stages · CIFRE · Projets collaboratifs' },
      { id: 11, Code: 'SM-11', Nom: 'CIFRE', Niveau: 2, Parent: 10, Domaines: [2] },
      { id: 12, Code: 'SM-12', Nom: 'Projets collaboratifs', Niveau: 2, Parent: 10, Domaines: [2] },
      { id: 20, Code: 'M-20', Nom: 'Valorisation et transfert', Niveau: 1, Domaines: [2] },
      { id: 21, Code: 'SM-07', Nom: 'Briques technologiques', Niveau: 2, Parent: 20, Domaines: [2] },
      { id: 22, Code: 'SM-22', Nom: 'Pool d’ingénieurs', Niveau: 2, Parent: 20, Domaines: [2] },
      { id: 30, Code: 'M-30', Nom: 'Animation de l’écosystème', Niveau: 1, Domaines: [2] },
      { id: 31, Code: 'SM-31', Nom: 'Événements partenaires', Niveau: 2, Parent: 30, Domaines: [2] },
      { id: 40, Code: 'M-40', Nom: 'Formation initiale', Niveau: 1, Domaines: [3] },
      { id: 41, Code: 'SM-41', Nom: 'Projets étudiants', Niveau: 2, Parent: 40, Domaines: [3] },
    ],
    thematiques: [
      { id: 1, Code: 'P1', Nom_FR: 'IA fondamentale' }, { id: 2, Code: 'P2', Nom_FR: 'IA, cybersécurité et défense' },
      { id: 3, Code: 'P3', Nom_FR: 'IA, environnement et océan' },
      { id: 4, Code: 'P1.1', Parent: 1, Nom_FR: 'Apprentissage frugal' }, { id: 5, Code: 'P2.1', Parent: 2, Nom_FR: 'Détection d’anomalies' },
      { id: 6, Code: 'P3.1', Parent: 3, Nom_FR: 'Observation de l’océan' },
    ],
    dispositifs: [{ id: 1, Code: 'CIFRE', Nom: 'CIFRE' }, { id: 2, Code: 'ANR', Nom: 'ANR' }],
    structures: [
      { id: 1, Nom: 'Université Exemple', Sigle: 'UEX', Nature: 'Académique', Categories: ['Établissement'] },
      { id: 2, Nom: 'Laboratoire Alpha', Sigle: 'LALPHA', Nature: 'Recherche', Categories: ['Laboratoire'] },
      // Cycle 3 : l'équipe porte l'axe P2.1 (« Qui travaille dessus » : ses membres, via l'équipe).
      { id: 3, Nom: 'Équipe Beta', Sigle: 'BETA', Nature: 'Recherche', Categories: ['Équipe'], Thematiques: [5] },
      { id: 4, Nom: 'Société Gamma Systèmes', Sigle: 'GAMMA', Nature: 'Economique', Taille: 'PME', Thematiques: [5] },
      { id: 5, Nom: 'Delta Océan Technologies', Sigle: 'DELTA', Nature: 'Economique', Taille: 'ETI' },
      { id: 6, Nom: 'Epsilon Numérique', Sigle: 'EPSI', Nature: 'Economique', Taille: 'TPE' },
    ],
    relationsStructures: [
      { id: 1, Structure_source: 4, Structure_cible: 1, Type_relation: 'Relation avec SequoIA', Statut: 'Partenaire' },
      { id: 2, Structure_source: 5, Structure_cible: 1, Type_relation: 'Relation avec SequoIA', Statut: 'Partenaire' },
      { id: 3, Structure_source: 6, Structure_cible: 1, Type_relation: 'Relation avec SequoIA', Statut: 'Prospect' },
      { id: 4, Structure_source: 3, Structure_cible: 2, Type_relation: 'Composante', Statut: 'Active' },
    ],
    personnes: [
      { id: 1, Prenom: 'Camille', Nom: 'Exemple', Labellise_SequoIA: true },
      { id: 2, Prenom: 'Jules', Nom: 'Fictif' },
      { id: 3, Prenom: 'Inès', Nom: 'Démo' },
      { id: 4, Prenom: 'Hugo', Nom: 'Modèle' },
      // Cycle 3 : deux membres de l'équipe Beta sans étiquette thématique.
      { id: 5, Prenom: 'Léa', Nom: 'Essai' }, { id: 6, Prenom: 'Noé', Nom: 'Maquette' },
    ],
    rattachements: [
      { id: 1, Personne: 1, Structure: 3, Fonction: 'Chercheuse' },
      { id: 2, Personne: 2, Structure: 4, Fonction: 'Directeur R&D' },
      { id: 3, Personne: 3, Structure: 5, Fonction: 'Responsable innovation' },
      { id: 4, Personne: 4, Structure: 1, Fonction: 'Chargé de mission' },
      { id: 5, Personne: 5, Structure: 3, Fonction: 'Doctorante' }, { id: 6, Personne: 6, Structure: 3, Fonction: 'Ingénieur de recherche' },
      // Rattachement terminé : ne compte plus (règle « rattachement actuel »).
      { id: 7, Personne: 4, Structure: 3, Fonction: 'Stagiaire', Date_fin: jour('2025-06-30') },
    ],
    coordonnees: [],
    sites: [],
    opportunites: [
      { id: 1, Titre: 'Jumeau numérique côtier', Statut: 'Identification', Montant_estime: 0, Dispositifs: [], Priorite: 'Normale', Thematiques: [6], Sous_mission: 12 },
      { id: 2, Titre: 'Détection d’intrusions embarquées', Statut: 'Identification', Montant_estime: null, Dispositifs: [1], Priorite: 'Haute' },
      { id: 3, Titre: 'Apprentissage frugal pour capteurs', Statut: 'Qualification', Montant_estime: 120000, Dispositifs: [1], Thematiques: [4] },
      { id: 4, Titre: 'Plateforme d’annotation marine', Statut: 'Montage', Montant_estime: 450000, Dispositifs: [2], Echeance: jour('2027-02-15') },
      { id: 5, Titre: 'Audit de robustesse des modèles', Statut: 'Mise en relation', Montant_estime: 0, Dispositifs: [] },
      // Cycle 2 : une opportunité concrétisée sans projet (bouton de conversion).
      { id: 10, Titre: 'Maintenance prédictive de bouées', Statut: 'Concrétisée', Montant_estime: 0, Dispositifs: [], Projets: [], Thematiques: [6] },
    ],
    acteursOpportunites: [
      { id: 1, Opportunite: 1, Structure: 5, Role: 'Partenaire' },
      { id: 2, Opportunite: 2, Structure: 4, Role: 'Partenaire' },
      { id: 3, Opportunite: 3, Structure: 6, Role: 'Partenaire' }, { id: 4, Opportunite: 3, Personne: 1, Role: 'Contact Cluster' },
      { id: 5, Opportunite: 4, Structure: 5, Role: 'Partenaire' },
      { id: 10, Opportunite: 10, Structure: 5, Role: 'Partenaire' },
    ],
    historiqueOpportunites: [],
    projets: [
      { id: 1, Titre: 'Thèse CIFRE sur la détection d’anomalies', Type: 'CIFRE', Statut: 'En cours', Sous_mission: 11, Thematiques: [5], Date_debut_reelle: jour('2026-01-05') },
      { id: 2, Titre: 'Chaire Océan numérique', Type: 'Chaire', Statut: 'En cours', Sous_mission: 2, Thematiques: [3, 6] },
      { id: 3, Titre: 'Projet collaboratif Capteurs sobres', Type: 'Projet', Statut: 'Planifié', Sous_mission: 12, Thematiques: [4] },
    ],
    partiesPrenantes: [
      { id: 1, Projet: 1, Structure: 4, Role: 'Partenaire' }, { id: 2, Projet: 1, Personne: 2, Role: 'Contact partenaire' },
      { id: 3, Projet: 1, Personne: 1, Role: 'Contact Cluster' }, { id: 4, Projet: 1, Structure: 3, Role: 'Équipe Cluster' },
      { id: 5, Projet: 2, Personne: 1, Role: 'Titulaire' }, { id: 6, Projet: 2, Structure: 5, Role: 'Partenaire' },
      { id: 7, Projet: 3, Structure: 6, Role: 'Partenaire' }, { id: 8, Projet: 3, Personne: 4, Role: 'Contact Cluster' },
    ],
    historiqueProjets: [],
    interactions: [
      { id: 1, Objet: 'Réunion de lancement de la thèse', Type: 'Réunion', Date: jour('2026-12-02'), Projets: [1], Opportunites: [],
        Compte_rendu: Array.from({ length: 18 }, (_, i) => '- Point ' + (i + 1) + ' : discussion fictive sur le plan de travail.').join('\n'),
        Suites: '- Envoyer la convention signée\n- Planifier le comité de suivi', Prochaine_echeance: jour('2026-12-20') },
      { id: 2, Objet: 'Premier échange sur la plateforme marine', Type: 'Visio', Date: jour('2026-11-18'), Opportunites: [4], Compte_rendu: 'Échange fictif.' },
      // Cycle 2 : un rendez-vous à venir avec la société Gamma (bandeau « Préparer le RDV »).
      { id: 10, Objet: 'Comité de suivi de la thèse', Type: 'Réunion', Date: jour('2027-01-12'), Projets: [1], Opportunites: [], Compte_rendu: '' },
    ],
    participants: [
      { id: 1, Interaction: 1, Personne: 2, Structure: 4, Role: 'Contact partenaire', Cote: 'Partenaire' },
      { id: 2, Interaction: 1, Personne: 1, Structure: 3, Role: 'Contact Cluster', Cote: 'Cluster' },
      { id: 3, Interaction: 2, Personne: 3, Structure: 5, Role: 'Contact partenaire', Cote: 'Partenaire' },
      { id: 10, Interaction: 10, Personne: 2, Structure: 4, Role: 'Contact partenaire', Cote: 'Partenaire' },
    ],
    taches: [
      { id: 1, Titre: 'Relancer la société Gamma', Statut: 'À faire', Echeance: jour('2026-12-18'), Projet: 1, Interaction: 1 },
      { id: 2, Titre: 'Préparer la note de cadrage', Statut: 'En cours', Echeance: jour('2027-01-10'), Opportunite: 4 },
      // Cycle 2 : de quoi distinguer le critique (bloqué, en retard) de ce qui est seulement à surveiller.
      { id: 10, Titre: 'Attendre l’avis du service juridique', Statut: 'En attente', Opportunite: 2 },
      { id: 11, Titre: 'Envoyer la proposition de partenariat', Statut: 'À faire', Echeance: jour('2026-12-01'), Opportunite: 3, Priorite: 'Haute' },
      { id: 12, Titre: 'Préparer la démonstration pour Gamma', Statut: 'À faire', Echeance: jour('2026-12-22'), Structures_concernees: [4], Personnes_concernees: [2] },
    ],
    documents: [], versions: [], secteurs: [],
    technologies: [
      { id: 1, Nom: 'Bibliothèque de compression de modèles', Type: 'Logiciel', Thematiques: [4], Opportunites: [3], Projets: [], ID_externe: 'BT-001', Porteurs: [1], Structures_detentrices: [3], Statut_valorisation: 'À évaluer' },
    ],
  };
  // Signature V1 : chaque table a une colonne UID.
  const colonnes = (lignes) => {
    const noms = new Set(['id', 'UID']);
    lignes.forEach((r) => Object.keys(r).forEach((k) => noms.add(k)));
    const out = {};
    for (const n of noms) out[n] = lignes.map((r) => n === 'UID' ? 'uid-' + r.id : Array.isArray(r[n]) ? ['L', ...r[n]] : r[n] ?? null);
    // Colonnes de signature absentes d'une table vide.
    return out;
  };
  const physiques = {
    structures: 'Hub_Structures', opportunites: 'Hub_Opportunites', interactions: 'Hub_Interactions', participants: 'Participants_interactions',
    acteursOpportunites: 'Acteurs_opportunites', historiqueOpportunites: 'Historique_statuts_opportunites', partiesPrenantes: 'Parties_prenantes',
    historiqueProjets: 'Historique_statuts_projets', relationsStructures: 'Relations_structures', versions: 'Versions_documents',
  };
  const nomPhysique = (k) => physiques[k] || k[0].toUpperCase() + k.slice(1);
  const parPhysique = Object.fromEntries(Object.keys(T).map((k) => [nomPhysique(k), k]));
  window.OPS = [];
  window.SOURCE_FICTIVE = {
    listTables: async () => Object.keys(parPhysique),
    async fetchTable(t) {
      const k = parPhysique[t];
      if (!k) throw new Error('Table inconnue');
      const sig = (window.Hub.schema.TABLES[k] || { signature: [] }).signature;
      const c = colonnes(T[k]);
      sig.forEach((s) => { if (!c[s]) c[s] = T[k].map(() => null); });
      return c;
    },
    async applyUserActions(a) { window.OPS.push(a); return { retValues: a.map(() => null) }; },
    // Métadonnées de colonnes (types Grist) déduites des lignes fictives, pour les formulaires.
    async colonnes(t) {
      const k = parPhysique[t];
      const choix = { Statut: window.Hub.schema.VOCABULAIRES[k + '.Statut'], Priorite: ['Haute', 'Normale', 'Basse'], Type: window.Hub.schema.VOCABULAIRES[k + '.Type'] };
      const refs = { Thematiques: 'Thematiques', Dispositifs: 'Dispositifs', Projets: 'Projets', Opportunites: 'Hub_Opportunites' };
      const noms = new Set(); (T[k] || []).forEach((r) => Object.keys(r).forEach((n) => noms.add(n)));
      return [...noms].filter((n) => n !== 'id').map((n) => {
        const type = /^(Date|Echeance|Prochaine_echeance)/.test(n) ? 'Date' : n === 'Montant_estime' ? 'Numeric'
          : refs[n] ? 'RefList:' + refs[n] : n === 'Sous_mission' ? 'Ref:Missions' : choix[n] ? 'Choice' : 'Text';
        return { id: n, fields: { type, isFormula: false, ...(choix[n] ? { widgetOptions: JSON.stringify({ choices: choix[n] }) } : {}) } };
      });
    },
  };
  window.TABLES_FICTIVES = T;
  window.JOUR_FICTIF = J;
})();
