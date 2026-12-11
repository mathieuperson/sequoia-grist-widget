# Audit de l'existant — Lot 0 (SequoIA Hub)

**Date :** 11/12/2026 · **Statut :** constat, aucune modification effectuée (code, schéma, données).
**Sources :** export du document Grist de production du 10/12/2026 (lu en local, non versionné),
code de `dev` = `main` @ `842a668`, PR « Lots 1-2 » (`claude/lot1-fondations`), documents de
référence (voir `docs/reference/README.md`).
**Version publique.** Dépôt public : ni donnée personnelle, ni identifiant de document, ni volumétrie,
ni configuration de sécurité du document de production. Ces éléments figurent dans la version complète,
conservée dans l'espace privé autorisé.

---

## 1. État réel du schéma Grist

7 tables métier, 2 tables techniques, 1 widget personnalisé.

| Table | Colonnes (formules en *italique*) |
|---|---|
| `Structures` | nom_acteur, type_acteur, acteur_categorie, entreprise_activite (multi), entreprise_taille, recherche_structure, recherche_equipe_activite (multi), parent (choix), description, ia_theorie / ia_securite / ia_environnement (choix TRUE/FALSE), pilier_sequoia (multi), axe_sequoia (multi), adresse, latitude, longitude, url_site_web, url_logo, Contacts (→Contacts, multi), Adhesion_Cluster |
| `Contacts` | Nom, Prenom, Fonction, Structures (→Structures, multi), Email, Telephone, Linkedin, Contact_principal, Commentaire, Interactions (→Interactions, multi), *Nom_Complet* |
| `Interactions` | Date, Type, Partenaire_s_, Contact_s_partenaire, Objet, CR, Suites, Prochaine_echeance, Contact_s_cluster, Opportunite_s_, Etablissement_Cluster, Laboratoire_Cluster, Equipe_Cluster, Piece_jointe, *Structures_liees*, Sous_mission (→Sous_missions), *Mission* |
| `Opportunites` | Type (multi), Partenaire_s_, Contact_s_partenaire, Contact_s_Cluster, Sujet, Axe_SequoIA (multi), Statut, Date_de_debut, Echeance, Montant_, Commentaire, Equipe_s_Cluster, Etablissement_s_Cluster, Laboratoire_s_Cluster, Mission (choix), International, Sous_mission |
| `Actions_MP` | Intitule, Echeance, Fait, Fait_le (init.), Opportunite, Partenaires, Interaction, Notes, Contacts, *Important* (vide), Mission (init.), International (init.), Statut, Priorite, Debut, Duree_min, Recurrence, Sous_taches (texte), Sous_mission |
| `Sous_missions` | Nom, Mission (texte) — 4 missions historiques |
| `Theses` | Nom, Prenom, Directeur_de_these (texte), dates (DateTime), Type_de_financement (texte), Financement_Doctorant, Equipes (texte), Lieu_de_these, Sujet_these, Diplome…, Etablissmt…, Reference (→Structures), *Nom_complet*, *Trimestre_demarrage*, *Investissement_** et *c2025…c2027_** (CIFRE) |
| `Tables`, `Vues_SequoIA` | A, B, C — techniques, vides |

Constats de configuration :
- Le widget est une section personnalisée pointant vers `espace.html` (GitHub Pages) et demande l'accès
  **complet** (`requiredAccess: 'full'`, visible dans le code).
- Les tables Finance attendues par le widget ne sont pas toutes présentes : le widget le gère (création
  proposée à la demande).
- Droits d'accès, automatisations et sauvegardes du document : détaillés dans la version privée.
- Schéma conforme à la documentation historique.

## 2. Dépendances du widget aux tables et colonnes

Le widget est posé sur `Structures` ; les autres tables sont lues via `docApi` et leurs colonnes
**résolues par alias** (`RELATED` dans `espace.html`, `resolveColumns` dans `common.js`). Un renommage
couvert par un alias est toléré ; un renommage hors alias désactive silencieusement la fonction.

| Table (candidats) | Rôles de colonnes utilisés | Accès |
|---|---|---|
| `Structures` (table liée) | Nom, TypeActeur, Categorie, Activite, AxeSequoia, PilierSequoia, RechercheEquipeLabo, RechercheEquipeActivite, Logo, SiteWeb, Description, Taille ; latitude/longitude (carte) ; parent (hiérarchie) | L/E |
| `Contacts` | Nom, Prenom, NomComplet, Fonction, Structures, Email, Telephone, ContactPrincipal | L/E |
| `Interactions` | Objet, Date, Type, Partenaires, Opportunites, Suites, ProchaineEcheance, PJ, CR, SousMission | L/E |
| `Opportunites` | Sujet, Type, Statut, Montant, Partenaires, DateDebut, Echeance, AxeSequoia, Commentaire, Mission, SousMission, International ; optionnels : Liens, Documents, PiecesAttendues, PiecesRecues | L/E |
| `Actions_MP` (optionnelle) | Intitule, Echeance, Fait, FaitLe, Opportunite, Partenaires, Interaction, Contacts, Notes, Statut, Important, Priorite, Duree, Debut, Recurrence, Mission, SousMission, International, SousTaches | L/E/suppression |
| `Sous_missions` | Nom, Mission | L |
| `Theses` (CIFRE) | Lieu_de_these, Financement_Doctorant, Type_de_financement, dates, sujet… | L |
| Finance (`Budget_lignes`, `Depenses`, écritures) | colonnes définies dans `finance.js` | **création de tables**, L/E/suppression |
| Options du widget | profil, revues, priorités (PR « Lots 1-2 ») | L/E |
| Stockage navigateur | préférences d'interface (`localStorage`, préfixe `espace-sequoia:`) | local |

Opérations d'écriture : ~30 appels dispersés (`addRecord`, `updateRecord`, `applyUserActions`),
dont `AddTable` (Finance), `AddColumn` (Opportunites : Liens/Documents), `RemoveRecord` et
`BulkRemoveRecord`. Jeton d'accès Grist demandé côté client (lecture, et écriture pour les pièces jointes).

Code : ~10 700 lignes (`espace.html` ~5 800 : interface + accès données mêlés). 602 tests unitaires
(Node) et tests navigateur sur Grist simulé.

## 3. Écarts avec le modèle relationnel V1

| Sujet | Existant | Cible V1 (MVP 1) |
|---|---|---|
| Volume | 7 tables métier | 25 tables (34 au MVP 2) |
| Identifiants | row ID Grist seulement | `UID` stable par ligne, mapping source → UID |
| Métadonnées | aucune | Date_creation/maj, Archive, Confidentialite, Source, ID_externe |
| Personnes | `Contacts` (identité + poste + coordonnées) | `Personnes` + `Rattachements` datés + `Coordonnees` |
| Structures | une table, `parent` en choix (3 labos), adresse/GPS inline | `Structures` + `Relations_structures` typées + `Sites` |
| Classification | piliers/axes en listes de choix, booléens TRUE/FALSE en texte | `Thematiques`, `Domaines`, `Missions` (hiérarchique), `Secteurs`, `Competences` |
| Missions | 3 représentations (texte calculé, choix, texte saisi) | une table `Missions` référencée |
| Acteurs d'une interaction/opportunité | 4 à 6 colonnes RefList par côté | `Participants_interactions`, `Acteurs_opportunites` qualifiés |
| Statuts | valeur courante seule | `Historique_statuts_opportunites` / `_projets` |
| Projets | confondus avec `Opportunites` | `Projets` distincts, `Parties_prenantes`, `Relations_projets` |
| Tâches | `Actions_MP` (sous-tâches en texte) | `Taches` (jalons, parent non cyclique) |
| Documents | pièces jointes Grist / liens texte | `Documents` + `Versions_documents`, fichiers externes |
| Provenance / journal | aucun | `Sources`, `Imports`, `Provenances_donnees`, `Journal_modifications` |
| Thèses | texte libre (directeurs, équipes, financement) | `Theses` reliée à Personnes/Structures/Dispositifs (MVP 2) |
| Sécurité | widget `full`, droits du document à durcir | moindre privilège, séparation Finance/Pool, tests d'accès |
| Environnements | PROD seul | DEV / TEST / PROD |
| Code | `espace.html` monolithique, écritures dispersées | couche d'accès unique, modules `crm/pilotage/wiki/reporting` |

## 4. Anomalies de données

Types d'anomalies constatés (effectifs dans la version privée ; aucune donnée personnelle reproduite) :

| # | Constat | Impact |
|---|---|---|
| D1 | Actions cochées « Fait » sans date `Fait_le` | Date de réalisation non fiable (formule d'initialisation) ; ne pas migrer comme preuve de date |
| D2 | `Actions_MP.Statut` non renseigné | Le « blocage » de la PR Lots 1-2 (statut « En attente ») ne se déclenche pas sur les données actuelles |
| D3 | Contacts en double (même adresse e-mail) | Dédoublonnage à valider humainement avant migration |
| D4 | Structures sans coordonnées GPS | Absentes de la carte |
| D5 | `ia_*` vides (choix TRUE/FALSE en texte) | Filtres incomplets ; conversion en booléen à décider |
| D6 | Thèses sans type de financement | CIFRE non calculées si concernées |
| D7 | Interactions sans compte rendu ou sans sous-mission | Suivi incomplet, mission non déduite |
| D8 | Contacts sans e-mail | Rapprochement par e-mail impossible |

Vérifiés sans anomalie : cohérence mission / sous-mission, contacts rattachés à une structure, unicité des
noms de structures, structure de référence des thèses.

## 5. Risques techniques et de sécurité

| # | Risque | Gravité | Piste |
|---|---|---|---|
| R1 | **Dépôt public + GitHub Pages public** : code, schéma et noms de colonnes visibles ; tout push sur `main` est en production immédiate | Élevée | Protéger `main` (revue obligatoire) ; arbitrer dépôt privé / hébergement (A17) |
| R2 | Widget en accès **complet** : il peut tout lire, modifier et supprimer, y compris le schéma | Élevée | Règles d'accès durcies avant toute ouverture (A03) ; accès widget minimal |
| R3 | Le widget **modifie le schéma** (`AddTable`, `AddColumn`) et supprime des lignes | Moyenne | Réserver les changements de schéma aux migrations versionnées |
| R4 | Scripts tiers **non épinglés** chargés depuis CDN (`marked` sans version, `dompurify@3`, API Grist), sans SRI ni CSP | Moyenne | Épingler et vendoriser ; CSP |
| R5 | Rendu Markdown/HTML des comptes rendus : DOMPurify présent, à couvrir par des tests (cf. WIKI-03) | Moyenne | Tests d'injection |
| R6 | Écritures dispersées (~30 points), pas de couche d'accès unique ni de journal | Moyenne | Couche d'accès unique (lot 2) |
| R7 | Environnements DEV/TEST et restauration à établir | Élevée | Lot 0 : sauvegarde + restauration testée, copie TEST |
| R8 | Dépendance aux libellés de colonnes (alias) : un renommage hors alias casse silencieusement | Faible | Schéma versionné + test de présence des colonnes |
| R9 | Données de préférence et de profil en `localStorage` / options du widget, non liées à une identité authentifiée | Faible | « Mon espace » fondé sur l'identité Grist (§6.3) |
| R10 | Branche ancienne non fusionnée (`claude/magical-bell-bhgwl5`, hiérarchie des structures) | Faible | Décider : archiver ou reprendre |

## 6. Fonctionnalités à préserver (parité MVP 1)

Onglets actuels de l'Espace : **Tableau de bord**, **Métier** (carte des missions, analyse 5S),
**Projets** (kanban par étape, filtres dispositif/partenaire/équipe, glisser-déposer), **Partenaires**
(fiche 360°, hiérarchie établissement → labo → équipe), **Carte** (Leaflet, regroupement),
**Contacts**, **Actions** (liste, vues, calendrier, récurrence, sous-tâches, priorité, durée),
**CIFRE** (investissements et annuités), **Finance** (budget, dépenses, import Excel).
Transverses : profil « Qui êtes-vous ? », alertes (cloche), lecture des comptes rendus (Markdown
assaini), pièces jointes, création/modification en ligne, filtres par mission/sous-mission.

Apports de la PR « Lots 1-2 » à reprendre dans « Mon espace » (lot 3) : états de projet calculés
(bloqué, échéance dépassée, sans prochaine action, froid, stagne, à revoir), fiche projet unique,
onglet « Aujourd'hui » (à faire, ce qui coince, relances), point d'étape. À adapter : `Taches`,
`Projets`, `Historique_statuts_*` au lieu des options du widget ; seuils paramétrables ; statut
« En attente » à alimenter (D2).

## 7. Plan technique et recommandations

### 7.1 Priorités techniques retenues (11/12/2026)

| # | Priorité | Constat (§2, §5) | Lot | Critère de sortie |
|---|---|---|---|---|
| T1 | Centraliser les accès à Grist | ~30 écritures dispersées (R6) | 2 (préparé en 1) | Un seul module d'accès ; aucun appel direct hors de ce module |
| T2 | Séparer migrations et widget | `AddTable`/`AddColumn` dans le widget (R3) | 1 | Schéma créé uniquement par migrations versionnées ; widget sans action de schéma |
| T3 | Markdown sûr, dépendances figées | CDN non épinglés (R4), rendu à tester (R5) | 2 (épinglage possible dès la fin du lot 0) | Bibliothèques vendorisées et versionnées ; tests d'injection (WIKI-03) verts |
| T4 | Non-régression | 602 tests unitaires + tests navigateur | tous | Suites vertes à chaque PR ; scénarios de parité (§6) couverts |
| T5 | États, priorités, revues dans Grist | Options du widget / navigateur (R9), statut non renseigné (D2) | 1 (schéma) → 3 (usage) | Champs et historiques en tables ; seuils paramétrables ; PR Lots 1-2 adaptée |

### 7.2 Clôture du lot 0 (préalables)

1. Protection de `main` (revue obligatoire) et validation explicite avant toute mise en production.
2. Documents **DEV** (données fictives) et **TEST** (copie autorisée) ; widget de test pointant vers une
   URL hors production (aperçu local ou publication distincte).
3. Sauvegarde complète du document de production et **restauration vérifiée** dans un document isolé.
4. Inventaire validé ; arbitrages A01 (instance), A03 (habilitations), A06 (nomenclature), A17 (hébergement).

### 7.3 Lot 1 — Socle (non démarré)

1. Schéma MVP 1 décrit sous forme versionnée (`schema/`), appliqué par scripts Python idempotents
   via l'API Grist, d'abord en DEV (T2).
2. `UID` sur toutes les tables, table de mapping source → UID en zone protégée.
3. Ordre : référentiels (`Domaines`, `Missions` depuis les 13 sous-missions, `Thematiques`, `Secteurs`,
   `Dispositifs`, `Sources`) → `Structures`/`Sites`/`Relations_structures` → `Personnes`/
   `Rattachements`/`Coordonnees` → `Opportunites`/`Projets`/`Interactions` et liaisons → `Taches`
   (avec états, priorité, date de revue : T5).
4. Mode dry-run et rapport d'anomalies (D1–D8) ; aucune fusion d'identité automatique.
5. Recette MIG-01 à MIG-04 et INT-01 à INT-03 en TEST.
6. Garder `Theses` et l'ancien widget opérationnels pendant la transition ; aucun double maître en écriture.
