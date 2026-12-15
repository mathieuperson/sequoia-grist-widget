// SequoIA Hub — schéma logique (modèle relationnel V1, MVP 1).
// Le widget ne connaît que des noms logiques ; la couche de données les
// résout vers les tables physiques. Pendant la transition, trois tables du
// Hub portent un nom temporaire (Hub_*) à côté de la table historique du
// même nom : la table retenue est la première candidate qui porte la
// « signature » du modèle V1 (colonnes UID…), si bien que le renommage final
// ne demandera aucune modification du widget.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});

  const TABLES = {
    technologies: { candidats: ['Technologies'], signature: ['UID','Nom','Type','Thematiques','Opportunites','ID_externe'] },
    structures: { candidats: ['Hub_Structures', 'Structures'], signature: ['UID', 'Nom', 'Nature'] },
    personnes: { candidats: ['Personnes'], signature: ['UID', 'Nom'] },
    sites: { candidats: ['Sites'], signature: ['UID', 'Structure'] },
    rattachements: { candidats: ['Rattachements'], signature: ['UID', 'Personne', 'Structure'] },
    relationsStructures: { candidats: ['Relations_structures'], signature: ['UID', 'Structure_source', 'Structure_cible'] },
    coordonnees: { candidats: ['Coordonnees'], signature: ['UID', 'Personne', 'Valeur'] },
    opportunites: { candidats: ['Hub_Opportunites', 'Opportunites'], signature: ['UID', 'Titre', 'Statut'] },
    interactions: { candidats: ['Hub_Interactions', 'Interactions'], signature: ['UID', 'Compte_rendu'] },
    participants: { candidats: ['Participants_interactions'], signature: ['UID', 'Interaction', 'Role'] },
    acteursOpportunites: { candidats: ['Acteurs_opportunites'], signature: ['UID', 'Opportunite', 'Role'] },
    historiqueOpportunites: { candidats: ['Historique_statuts_opportunites'], signature: ['UID', 'Opportunite', 'Nouveau_statut'] },
    projets: { candidats: ['Projets'], signature: ['UID', 'Titre', 'Statut'] },
    partiesPrenantes: { candidats: ['Parties_prenantes'], signature: ['UID', 'Projet'] },
    historiqueProjets: { candidats: ['Historique_statuts_projets'], signature: ['UID', 'Projet', 'Nouveau_statut'] },
    taches: { candidats: ['Taches'], signature: ['UID', 'Titre', 'Statut'] },
    documents: { candidats: ['Documents'], signature: ['UID', 'Titre', 'Type'] },
    versions: { candidats: ['Versions_documents'], signature: ['UID', 'Document', 'Version'] },
    domaines: { candidats: ['Domaines'], signature: ['UID', 'Code', 'Nom'] },
    missions: { candidats: ['Missions'], signature: ['UID', 'Code', 'Niveau'] },
    thematiques: { candidats: ['Thematiques'], signature: ['UID', 'Code'] },
    dispositifs: { candidats: ['Dispositifs'], signature: ['UID', 'Code'] },
    secteurs: { candidats: ['Secteurs'], signature: ['UID', 'Code'] },
  };

  // Tables sans lesquelles le Hub n'a pas de sens : leur absence est signalée.
  const ESSENTIELLES = ['structures', 'personnes', 'interactions', 'opportunites', 'taches'];

  // Vocabulaires du modèle V1 (§5.5), repli si les choix réels d'une
  // colonne ne peuvent pas être lus.
  const VOCABULAIRES = {
    'opportunites.Statut': ['Identification', 'Qualification', 'Mise en relation', 'Montage', 'Contractualisation', 'Concrétisée', 'En attente', 'Abandonnée', 'Clôturée sans projet'],
    'projets.Statut': ['Préparation', 'Évaluation', 'Validé', 'Planifié', 'En cours', 'Terminé', 'Clôturé', 'En attente', 'Suspendu', 'Annulé'],
    'taches.Statut': ['À faire', 'En cours', 'En attente', 'Réalisée', 'Annulée'],
    'taches.Type': ['Action', 'Sous-tâche', 'Jalon'],
    'taches.Priorite': ['Haute', 'Normale', 'Basse'],
    'opportunites.Priorite': ['Haute', 'Normale', 'Basse'],
    'projets.Priorite': ['Haute', 'Normale', 'Basse'],
    'interactions.Type': ['Réunion', 'Visio', 'Téléphone', 'Email', 'Evènement', 'Webinaire', "Point d'étape", 'Autre'],
    'participants.Role': ['Partenaire', 'Contact partenaire', 'Contact Cluster', 'Établissement Cluster', 'Laboratoire Cluster', 'Équipe Cluster'],
  };

  // Étapes de l'entonnoir des opportunités, dans l'ordre d'affichage.
  const ETAPES_OPPORTUNITE = [
    { statut: 'Identification', groupe: 'amont' },
    { statut: 'Qualification', groupe: 'amont' },
    { statut: 'Mise en relation', groupe: 'amont' },
    { statut: 'Montage', groupe: 'montage' },
    { statut: 'Contractualisation', groupe: 'montage' },
    { statut: 'En attente', groupe: 'pause' },
    { statut: 'Concrétisée', groupe: 'clos' },
    { statut: 'Abandonnée', groupe: 'clos' },
    { statut: 'Clôturée sans projet', groupe: 'clos' },
  ];
  const STATUTS_OPPORTUNITE_CLOS = ['Concrétisée', 'Abandonnée', 'Clôturée sans projet'];
  const STATUTS_TACHE_CLOS = ['Réalisée', 'Annulée'];
  const STATUTS_PROJET_ACTIFS = ['Validé', 'Planifié', 'En cours', 'En attente'];

  Hub.schema = { TABLES, ESSENTIELLES, VOCABULAIRES, ETAPES_OPPORTUNITE, STATUTS_OPPORTUNITE_CLOS, STATUTS_TACHE_CLOS, STATUTS_PROJET_ACTIFS };
})(typeof window !== 'undefined' ? window : globalThis);
