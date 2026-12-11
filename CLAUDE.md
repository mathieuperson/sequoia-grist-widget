# CLAUDE.md — SequoIA Hub

Instructions permanentes pour les assistants de développement. Ce fichier reste court : il renvoie vers
la documentation détaillée (`docs/`). **Le dépôt est public** : n'y écrire aucune donnée personnelle,
aucun identifiant de document Grist, aucun secret ni contenu interne non autorisé.

## 1. Contexte et ambition

Ce dépôt héberge le widget Grist du CRM du Cluster SequoIA (« Espace SequoIA », `espace.html`, publié
par GitHub Pages depuis `main`). Il doit évoluer progressivement vers **SequoIA Hub**, le futur système
d'information du cluster : référentiels uniques, pas de ressaisie, pilotage et reporting fiables.

Priorités (dans l'ordre) :
1. Continuité de l'activité quotidienne de l'utilisateur pilote (CRM, pilotage personnel).
2. MVP 1 : socle relationnel (25 tables), CRM et « Mon espace » à parité avec l'existant.
3. MVP 2 : wiki du cluster et reporting (34 tables).
4. Extensions (pool, formation, événementiel…) seulement sur besoin validé. **IA reportée, hors MVP.**

Architecture cible : Grist = base et point d'entrée ; un widget unique (Mon espace + Wiki) ; services
Python/API pour imports et contrôles ; fichiers dans un stockage externe, jamais dans Grist.

## 2. Documents de référence (ordre de priorité)

En cas de divergence, le document le plus haut prime ; les arbitrages les plus récents priment sur les
propositions antérieures. Les documents institutionnels font foi pour leurs propres règles.

1. **Modèle relationnel et architecture de référence V1** (10/12/2026) — fait foi pour la conception.
2. **Ontologie métier V1** (10/12/2026) — concepts et vocabulaire ; ses concepts écartés depuis
   (Besoins, Modules, Décisions, wiki externe, IA initiale) ne s'appliquent plus.
3. **Documentation du SI CRM Grist** (10/12/2026) — état historique du CRM.
4. **Cartographie du modèle de données** (HTML, V0.27) — antérieure au modèle V1.
5. Code de ce dépôt et export réel du document Grist — vérité sur l'existant.

Ces documents sont **internes** et ne sont pas versionnés ici (dépôt public) : voir
`docs/reference/README.md`. Audit de l'existant : `docs/audit/`.

## 3. Statut des décisions

| Code | Sens | Conduite à tenir |
|---|---|---|
| **V** | Validé en cadrage | Appliquer |
| **P** | Proposition | Implémenter seulement après test/recette ; documenter les écarts |
| **A** | À arbitrer | **Ne pas deviner, ne pas déployer par défaut** : signaler et demander |
| **H** | Historique | État documenté de l'existant, à vérifier sur le réel |

Une validation en discussion ne vaut pas validation institutionnelle.

## 4. Branches et environnements

- `main` : production (GitHub Pages). **Ne jamais y pousser, fusionner ou y ouvrir de PR sans accord
  explicite.** Tout push sur `main` redéploie le widget de production.
- `dev` : branche permanente de développement de SequoIA Hub.
- `claude/<lot-ou-sujet>` : branches temporaires créées depuis `dev`, PR vers `dev`, fusion après
  validation de l'utilisateur. Ne fusionner que sur demande explicite.
- `dev` → `main` : uniquement après recette et validation explicite.
- Ne supprimer aucune branche historique.

### Environnements Grist

| Document | Rôle | Qui y intervient |
|---|---|---|
| CRM historique | Outil en service ; source de la migration | L'utilisateur seul. **Ne jamais modifier** |
| Hub **DEV** | Structure sans données réelles ; construction du schéma | Claude pour Chrome (interface Grist) |
| Hub **TEST** | Recette : migrations à blanc, non-régression | Utilisateur, Claude pour Chrome sur demande |
| Hub **PROD** | Futur document de production (copie du CRM, inactive jusqu'à la bascule) | Aucune écriture avant bascule validée |

- Identifiants et liens des documents : **jamais dans le dépôt**.
- Les widgets hérités dans DEV et TEST n'ont pas d'accès aux données ; un widget DEV ne pointe jamais vers
  l'URL de production, et inversement.
- Pas de connexion API Grist pour le moment : aucun jeton, aucun script ne se connecte aux documents.

### Répartition des rôles

- **Claude Code (web)** : code, tests, documentation et migrations versionnées sur GitHub (`dev`,
  `claude/*`). N'agit pas dans Grist.
- **Claude pour Chrome** : applique dans l'interface Grist de **DEV** les migrations publiées, étape par
  étape ; TEST seulement sur demande ; jamais le CRM historique ni PROD sans validation explicite.
- **Utilisateur** : valide chaque étape, promeut DEV → TEST → PROD.

### Migrations de schéma

- Toute modification de schéma est d'abord rédigée sous forme de dossier de migration numéroté
  (étapes d'interface, formules, contrôles attendus, retour arrière), versionné **hors de ce dépôt
  public** (espace privé autorisé) sauf autorisation explicite de publication.
- Appliquée en DEV, rejouée à l'identique en TEST, en PROD seulement après recette validée.
- Une migration appliquée n'est plus modifiée : on en écrit une nouvelle. Identifiants stables et
  rejeu idempotent vérifiés à chaque fois.

## 5. Sécurité et confidentialité

- Niveaux : Public / Interne / Restreint / Confidentiel. Une classification n'est pas une autorisation.
- Moindre privilège, refus par défaut ; filtres et vues masquées ne sont pas des mécanismes de sécurité.
- **Ce dépôt ne contient que les éléments explicitement autorisés à la publication.** Spécifications,
  arbitrages internes, plans détaillés, dossiers de migration et résultats de recette restent dans
  l'espace privé autorisé, sauf autorisation explicite.
- **Claude (Code ou pour Chrome) ne manipule que des données fictives** : aucun export réel transmis,
  aucune intervention sur des documents contenant des données réelles sans décision explicite.
- **Avant chaque commit et chaque push** (code, documentation, migrations) : vérifier la confidentialité de tous les fichiers ajoutés ou
  modifiés, des messages de commit et des descriptions de PR (données personnelles, identifiants ou
  liens de documents, volumétrie et configuration de sécurité de la production, contenus internes).
  En cas de doute, ne pas publier et demander.
- Jamais dans Git, le JS ou la console : secrets, jetons, exports Grist (`*.grist`), sauvegardes, CSV/XLSX
  de données, données personnelles, identifiant du document de production (voir `.gitignore`).
- Données de démonstration : fictives et identifiées comme telles ; jamais importées en PROD.
- Markdown et HTML utilisateur : toujours assainis (DOMPurify) ; pas d'exécution de contenu.
- Dépendances tierces : versions épinglées (et vendorisées si possible).
- Aucune connexion IA/RAG, messagerie ou agenda dans le MVP.

## 6. Conventions de développement et tests

- HTML/CSS/JS sans framework ni étape de build ; API native des widgets Grist.
- Logique pure dans des modules testables (`common.js`, `pilotage.js`, `espace.js`, `finance.js`,
  `cifre.js`, `carte.js`) ; interface dans `espace.html`. SequoIA Hub : `hub/` (voir `docs/hub/`),
  tout accès à Grist par `hub/js/donnees.js`, tout HTML par le gabarit `html` de `hub/js/composants.js`.
- Colonnes résolues par rôle/alias (`RELATED`, `resolveColumns`) : un renommage de colonne doit rester
  toléré ; documenter toute nouvelle dépendance de table/colonne dans `docs/audit/`.
- Après modification d'un asset : `npm run bump:assets` (cache-busting `?v=`).
- Tests : `npm test` (unitaires, Node) — doivent passer avant toute PR ;
  `npm run test:browser` (Playwright, Grist simulé) pour l'interface.
- Noms techniques sans espaces ni accents ; libellés d'interface en français.
- Commits et PR en français, petits et thématiques.

## 7. Consignes impératives (modèle relationnel V1, §9.2)

- Dictionnaire = modèle logique, pas un script exécutable. Vérifier les capacités réelles de l'instance
  Grist (version, règles d'accès, API, types, comptes de service) avant de choisir un mécanisme.
- Commencer par le lot 0 ; lire le code et un export réel autorisé ; ne jamais déduire le comportement du
  widget de sa seule documentation. Ne modifier aucun document PROD ni publier aucun widget sans validation.
- Schéma par migrations versionnées et reproductibles (deux passes si besoin). Pas de référence vers une
  table non déployée. Formules = exemples à tester. Documenter les écarts modèle/physique.
- Une source de vérité par relation et par valeur ; relations inverses dérivées ; Reference List pour les
  associations simples, lignes propres pour les relations qualifiées ; pas de table polymorphe universelle.
- Dry-run, contrôles avant écriture, rapports de migration, réconciliation, tests automatisés, revue
  humaine des fusions d'identités.
- Widget sécurisé : origines autorisées, CSP si possible, Markdown assaini, aucun secret côté client,
  dépendances vérifiées ; permissions contrôlées dans Grist, pas seulement dans l'interface.
- Préserver l'historique et les versions de reporting. **Ne jamais inventer** décision, statut antérieur,
  montant, date, identité ou affiliation. Les « A » sont des conditions de décision, pas des tâches à deviner.
- Livrer par lot : code, migrations, tests et résultats, documentation technique et utilisateur, écarts,
  procédure de déploiement et de retour arrière ; validation de recette avant le lot suivant.

## 8. Arbitrages pris

- Dépôt **public** conservé pour le moment ; configuration GitHub Pages inchangée.
- Documents de référence conservés dans un **espace privé autorisé**, hors dépôt.
- `main` protégée par une règle GitHub (PR obligatoire, ni force-push ni suppression) ;
  **validation explicite avant chaque mise en production**.
- Développement sans connexion API : Claude Code sur GitHub, Claude pour Chrome dans Grist DEV ;
  promotion DEV → TEST → PROD après validation.
- Lot 0 non clos tant que DEV et TEST n'existent pas et que la restauration n'est pas vérifiée.

## 9. Priorités techniques transverses

À respecter dans tous les lots (détail par lot : `docs/audit/lot0-audit.md`, §7) :

1. **Accès Grist centralisé** : une couche unique pour lire/écrire (tables, colonnes, UID, erreurs,
   rechargement) ; plus aucun appel `docApi`/`addRecord`/`updateRecord` dispersé dans l'interface.
2. **Migrations séparées du widget** : schéma modifié uniquement par migrations versionnées et
   contrôlées ; le widget n'exécute plus `AddTable`/`AddColumn`.
3. **Rendu Markdown sûr et dépendances figées** : versions épinglées et vendorisées (`marked`, DOMPurify),
   assainissement systématique, tests d'injection, CSP si possible.
4. **Non-régression préservée** : `npm test` et `npm run test:browser` verts à chaque PR ; tout
   comportement migré garde ou gagne un test.
5. **États, priorités et dates de revue dans Grist** : données de pilotage stockées dans des tables
   (`Taches`, `Projets`, `Historique_statuts_*`, champs de revue/priorité), pas dans les options du widget
   ni le navigateur ; seuils paramétrables.

## 10. Avancement

Trajectoire : lot 0 Sécurisation → 1 Socle (schéma MVP 1, UID, migration) → 2 Widget → 3 Mon espace
→ 4 Wiki → 5 Reporting (MVP 2) → 6 Ouverture → 7 Extensions.

**Lot en cours : 2 — Widget SequoIA Hub (`hub/`), première version sur `claude/lot2-interface` → `dev`.**
- Lot 0 : `dev`, audit (`docs/audit/lot0-audit.md`), CLAUDE.md, protection de `main`, documents Grist
  DEV / TEST / PROD, droits de partage vérifiés.
- Lot 1 : schéma MVP 1 et reprise appliqués par migrations versionnées **hors dépôt** (espace privé) ;
  tables temporaires `Hub_Structures`, `Hub_Opportunites`, `Hub_Interactions` jusqu'à la bascule.
- Lot 2 : architecture modulaire, couche d'accès unique (`hub/js/donnees.js`), navigation et identité,
  CRM (écosystème, fiches structure et personne), Markdown assaini et dépendances vendorisées, tests sur
  données fictives, hébergement de développement indépendant (`docs/hub/README.md`). Le widget
  historique `espace.html` reste inchangé.
- PR « Lots 1-2 » (`claude/lot1-fondations`) : états de projet repris dans `hub/js/metier.js` ; le reste
  (fiche projet, onglet Aujourd'hui) est réinterprété dans « Mon espace ».

Ne pas engager un lot sans accord explicite de l'utilisateur.
