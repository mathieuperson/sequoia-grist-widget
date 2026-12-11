// Jeu de données ENTIÈREMENT FICTIF pour les tests de SequoIA Hub.
// Aucun nom, aucune coordonnée, aucun montant ne provient d'un document
// réel : structures « Alpha », « Bêta »…, personnes « Exemple », domaines
// example.org. Les tables suivent le modèle relationnel V1 (noms temporaires
// Hub_* compris) ; une table historique « Interactions » sans UID est
// présente pour vérifier qu'elle n'est jamais lue.

export const NOW = Date.UTC(2026, 11, 11, 11, 0, 0) / 1000; // 11/12/2026 12:00 à Paris
const J = 86400;
const jour = (y, m, d) => Date.UTC(y, m - 1, d) / 1000; // colonne Date (minuit UTC)
const minuitParis = (y, m, d) => Date.UTC(y, m - 1, d) / 1000 - 3600; // DateTime hiver

// Convertit une liste d'enregistrements en table « colonnes » (format Grist).
function table(colIds, lignes) {
  const data = { id: lignes.map((l, i) => l.id || i + 1) };
  colIds.forEach((c) => { data[c] = lignes.map((l) => (c in l ? l[c] : null)); });
  return { colIds, data };
}
const L = (...ids) => ['L', ...ids];
const commun = (uid) => ({ UID: uid, Archive: false, Confidentialite: 'Interne' });
const COMMUN = ['UID', 'Archive', 'Confidentialite', 'Date_creation', 'Date_maj', 'Source', 'ID_externe'];

export function tablesFictives() {
  return {
    Missions: table(['Code', 'Nom', 'Niveau', 'Parent', ...COMMUN], [
      { id: 1, Code: 'M-RP', Nom: 'Recherche partenariale', Niveau: 1, ...commun('m1') },
      { id: 2, Code: 'SM-01', Nom: 'Thèses industrielles', Niveau: 2, Parent: 1, ...commun('m2') },
    ]),
    Thematiques: table(['Code', 'Nom_FR', 'Synonymes', ...COMMUN], [
      { id: 1, Code: 'P1', Nom_FR: 'IA fondamentale', ...commun('t1') },
      { id: 2, Code: 'P3', Nom_FR: 'IA et environnement', ...commun('t3') },
    ]),
    Dispositifs: table(['Code', 'Nom', 'Type', ...COMMUN], [
      { id: 1, Code: 'DSP-CIFRE', Nom: 'CIFRE', Type: 'Partenarial', ...commun('d1') },
      { id: 2, Code: 'DSP-LABCOM', Nom: 'Laboratoire Commun', Type: 'Partenarial', ...commun('d2') },
    ]),
    Secteurs: table(['Code', 'Nom', ...COMMUN], []),
    Hub_Structures: table(['Nom', 'Sigle', 'Alias', 'Nature', 'Categories', 'Taille', 'Description', 'Site_web', 'Thematiques', ...COMMUN], [
      { id: 1, Nom: 'Université Exemple', Sigle: 'UEX', Nature: 'Académique', Categories: L(), Site_web: 'universite.example.org', ...commun('s1') },
      { id: 2, Nom: 'Laboratoire Alpha', Sigle: 'LALPHA', Nature: 'Recherche', Categories: L('Laboratoire'), Thematiques: L(1), Description: 'Laboratoire **fictif** de démonstration.', ...commun('s2') },
      { id: 3, Nom: 'Équipe Bêta', Sigle: 'BETA', Nature: 'Recherche', Categories: L('Equipe'), ...commun('s3') },
      { id: 4, Nom: 'Société Gamma', Sigle: 'GAMMA', Nature: 'Economique', Taille: 'PME', Site_web: 'javascript:alert(1)', ...commun('s4') },
      { id: 5, Nom: 'Entreprise Delta', Nature: 'Economique', Taille: 'Grand groupe', ...commun('s5') },
      { id: 6, Nom: 'Cluster Fictif', Nature: 'Innovation', ...commun('s6') },
    ]),
    Personnes: table(['Nom', 'Prenom', 'Nom_complet', 'ORCID', 'IdHAL', 'LinkedIn', 'Thematiques', 'Commentaire', ...COMMUN], [
      { id: 1, Nom: 'Exemple', Prenom: 'Camille', Nom_complet: 'Camille Exemple', ORCID: '0000-0000-0000-0001', ...commun('p1'), Confidentialite: 'Restreint' },
      { id: 2, Nom: 'Fictif', Prenom: 'Dominique', Nom_complet: 'Dominique Fictif', ...commun('p2'), Confidentialite: 'Restreint' },
      { id: 3, Nom: 'Modèle', Prenom: 'Alex', Nom_complet: 'Alex Modèle', ...commun('p3'), Confidentialite: 'Restreint' },
    ]),
    Sites: table(['Structure', 'Nom', 'Adresse', 'Code_postal', 'Ville', 'Pays', 'Site_principal', ...COMMUN], [
      { id: 1, Structure: 4, Nom: 'Siège', Ville: 'Villefictive', Pays: 'France', ...commun('si1') },
    ]),
    Rattachements: table(['Personne', 'Structure', 'Type_lien', 'Fonction', 'Date_debut', 'Date_fin', 'Statut', 'Contact_principal', ...COMMUN], [
      { id: 1, Personne: 1, Structure: 4, Type_lien: 'Contact CRM', Fonction: 'Directrice R&D', ...commun('r1') },
      { id: 2, Personne: 2, Structure: 2, Type_lien: 'Contact CRM', Fonction: 'Chercheur', ...commun('r2') },
      { id: 3, Personne: 3, Structure: 5, Type_lien: 'Contact CRM', ...commun('r3') },
    ]),
    Relations_structures: table(['Structure_source', 'Structure_cible', 'Type_relation', 'Date_debut', 'Statut', ...COMMUN], [
      { id: 1, Structure_source: 2, Structure_cible: 1, Type_relation: 'Composante de', ...commun('rs1') },
      { id: 2, Structure_source: 3, Structure_cible: 2, Type_relation: 'Composante de', ...commun('rs2') },
      { id: 3, Structure_source: 4, Structure_cible: 6, Type_relation: 'Relation avec SequoIA', Statut: 'Partenaire', ...commun('rs3') },
    ]),
    Coordonnees: table(['Personne', 'Type', 'Valeur', 'Principale', 'Date_fin', ...COMMUN], [
      { id: 1, Personne: 1, Type: 'Email', Valeur: 'camille@example.org', Principale: false, ...commun('c1'), Confidentialite: 'Restreint' },
    ]),
    Hub_Opportunites: table(['Titre', 'Description', 'Dispositifs', 'Thematiques', 'Sous_mission', 'Statut', 'Montant_estime', 'Devise', 'Projets', 'Commentaire', 'Echeance', 'Date_debut_collaboration', 'International', 'Priorite', 'Date_revue', ...COMMUN], [
      { id: 1, Titre: 'Thèse CIFRE vision embarquée', Dispositifs: L(1), Thematiques: L(1), Sous_mission: 2, Statut: 'Montage', Montant_estime: 45000, Devise: 'EUR', Priorite: 'Haute', Date_revue: jour(2026, 12, 9), Echeance: jour(2026, 12, 1), ...commun('o1') },
      { id: 2, Titre: 'Laboratoire commun capteurs', Dispositifs: L(2), Sous_mission: 2, Statut: '', Montant_estime: 120000, Devise: 'EUR', Commentaire: 'Statut historique à qualifier.', ...commun('o2') },
      { id: 3, Titre: 'Projet abandonné test', Statut: 'Abandonnée', ...commun('o3') },
      { id: 4, Titre: 'Qualification Delta', Statut: 'Qualification', Priorite: 'Normale', ...commun('o4') },
    ]),
    Hub_Interactions: table(['Date', 'Type', 'Objet', 'Compte_rendu', 'Opportunites', 'Projets', 'Sous_mission', 'Suites', 'Prochaine_echeance', 'International', ...COMMUN], [
      { id: 1, Date: minuitParis(2026, 12, 2), Type: 'Visio', Objet: 'Point CIFRE avec Gamma', Compte_rendu: '## Synthèse\n\n- Sujet **validé**\n- [Lien](https://example.org/doc)\n\n<script>window.__xss = 1</script><img src="x" onerror="window.__xss = 2">', Opportunites: L(1), Sous_mission: 2, Suites: 'Envoyer la convention', Prochaine_echeance: jour(2026, 12, 18), ...commun('i1'), Confidentialite: 'Restreint' },
      { id: 2, Date: minuitParis(2026, 9, 15), Type: 'Réunion', Objet: 'Rencontre Delta', Compte_rendu: '', Opportunites: L(4), ...commun('i2'), Confidentialite: 'Restreint' },
      { id: 3, Date: minuitParis(2026, 6, 3), Type: 'Email', Objet: 'Échange ancien Alpha', ...commun('i3'), Confidentialite: 'Restreint' },
    ]),
    Participants_interactions: table(['Interaction', 'Personne', 'Structure', 'Role', 'Structure_representee', 'Cote', ...COMMUN], [
      { id: 1, Interaction: 1, Structure: 4, Role: 'Partenaire', Cote: 'Partenaire', ...commun('pi1') },
      { id: 2, Interaction: 1, Personne: 1, Role: 'Contact partenaire', Cote: 'Partenaire', ...commun('pi2') },
      { id: 3, Interaction: 1, Structure: 2, Role: 'Laboratoire Cluster', Cote: 'Cluster', ...commun('pi3') },
      { id: 4, Interaction: 2, Structure: 5, Role: 'Partenaire', Cote: 'Partenaire', ...commun('pi4') },
      { id: 5, Interaction: 3, Structure: 2, Role: 'Laboratoire Cluster', Cote: 'Cluster', ...commun('pi5') },
    ]),
    Acteurs_opportunites: table(['Opportunite', 'Personne', 'Structure', 'Role', 'Structure_representee', 'Date_debut', 'Date_fin', ...COMMUN], [
      { id: 1, Opportunite: 1, Structure: 4, Role: 'Partenaire', ...commun('a1') },
      { id: 2, Opportunite: 1, Personne: 1, Role: 'Contact partenaire', ...commun('a2') },
      { id: 3, Opportunite: 1, Structure: 2, Role: 'Laboratoire Cluster', ...commun('a3') },
      { id: 4, Opportunite: 2, Structure: 4, Role: 'Partenaire', ...commun('a4') },
      { id: 5, Opportunite: 4, Structure: 5, Role: 'Partenaire', ...commun('a5') },
    ]),
    Historique_statuts_opportunites: table(['Opportunite', 'Ancien_statut', 'Nouveau_statut', 'Date_transition', 'Motif', ...COMMUN], []),
    Projets: table(['Titre', 'Acronyme', 'Statut', 'Description', 'Date_fin_prevue', 'Priorite', 'Date_revue', ...COMMUN], []),
    Parties_prenantes: table(['Projet', 'Personne', 'Structure', 'Role', ...COMMUN], []),
    Historique_statuts_projets: table(['Projet', 'Nouveau_statut', 'Date_transition', ...COMMUN], []),
    Taches: table(['Titre', 'Type', 'Parent', 'Projet', 'Interaction', 'Opportunite', 'Sous_mission', 'Responsables', 'Priorite', 'Statut', 'Date_debut', 'Echeance', 'Date_realisation', 'Commentaire', 'Documents', 'Personnes_concernees', 'Structures_concernees', 'International', ...COMMUN], [
      { id: 1, Titre: 'Relancer Gamma sur la convention', Type: 'Action', Statut: 'À faire', Priorite: 'Haute', Echeance: jour(2026, 12, 8), Opportunite: 1, Structures_concernees: L(4), Personnes_concernees: L(1), ...commun('ta1') },
      { id: 2, Titre: 'Préparer le comité', Type: 'Action', Statut: 'À faire', Priorite: 'Normale', Echeance: jour(2026, 12, 11), ...commun('ta2') },
      { id: 3, Titre: 'Lire le rapport Delta', Type: 'Action', Statut: 'À faire', Echeance: jour(2026, 12, 15), Structures_concernees: L(5), ...commun('ta3') },
      { id: 4, Titre: 'Attendre la signature', Type: 'Action', Statut: 'En attente', Opportunite: 1, ...commun('ta4') },
      { id: 5, Titre: 'Tâche réalisée ancienne', Type: 'Action', Statut: 'Réalisée', Date_realisation: jour(2026, 11, 20), ...commun('ta5') },
    ]),
    Documents: table(['Titre', 'Type', 'Statut', 'Missions', 'Version_courante', 'Structures', ...COMMUN], [
      { id: 1, Titre: 'Mission recherche partenariale', Type: 'Page wiki', Missions: L(1), Version_courante: 2, ...commun('doc1') },
    ]),
    Versions_documents: table(['Document', 'Version', 'URI', 'Date_version', 'Statut', 'Contenu_markdown', ...COMMUN], [
      { id: 1, Document: 1, Version: '1', Date_version: NOW - 20 * J, Statut: 'Publiée', Contenu_markdown: 'Ancienne version', ...commun('v1') },
      { id: 2, Document: 1, Version: '2', Date_version: NOW - 2 * J, Statut: 'Publiée', Contenu_markdown: '# Recherche partenariale\n\nTexte **fictif** de la fiche mission.', ...commun('v2') },
    ]),
    // Table historique homonyme : sans UID, elle ne doit jamais être lue.
    Interactions: table(['Objet', 'CR'], [{ id: 1, Objet: 'NE DOIT PAS APPARAITRE', CR: 'historique' }]),
  };
}

// Source de données en mémoire, même interface que sourceGrist().
export function sourceMemoire(tables, journal) {
  const t = tables;
  const appels = journal || [];
  return {
    appels,
    async listTables() { return Object.keys(t); },
    async fetchTable(nom) {
      appels.push(['fetchTable', nom]);
      if (!t[nom]) throw new Error('table absente');
      const out = { id: t[nom].data.id.slice() };
      t[nom].colIds.forEach((c) => { out[c] = t[nom].data[c].slice(); });
      return out;
    },
    async applyUserActions(actions) {
      appels.push(['applyUserActions', JSON.parse(JSON.stringify(actions))]);
      const ret = [];
      actions.forEach(([verbe, nom, id, champs]) => {
        const tb = t[nom];
        if (verbe === 'AddRecord') {
          const nid = Math.max(0, ...tb.data.id) + 1;
          tb.data.id.push(nid);
          Object.keys(champs).forEach((c) => { if (!tb.colIds.includes(c)) { tb.colIds.push(c); tb.data[c] = tb.data.id.slice(0, -1).map(() => null); } });
          tb.colIds.forEach((c) => tb.data[c].push(c in champs ? champs[c] : null));
          ret.push(nid);
        } else if (verbe === 'UpdateRecord') {
          const i = tb.data.id.indexOf(id);
          Object.keys(champs).forEach((c) => { if (!tb.colIds.includes(c)) { tb.colIds.push(c); tb.data[c] = tb.data.id.map(() => null); } tb.data[c][i] = champs[c]; });
          ret.push(null);
        } else throw new Error('action non prise en charge');
      });
      return { retValues: ret };
    },
    async colonnes() { return []; },
  };
}
