# SequoIA Hub — nouvelle interface (lot 2)

Nouveau widget Grist, dans `hub/`, développé à côté du widget historique (`espace.html`) sans le
modifier. Il lit et écrit les tables du modèle relationnel V1 (MVP 1) et s'organise en huit espaces :

| Espace | Contenu de la première version |
|---|---|
| Mon espace | À faire (retard, aujourd'hui, 7 jours, sans échéance), saisie rapide, ce qui coince, statuts à fixer, relances, dernières interactions, échéances annoncées |
| Écosystème | Listes des structures et des personnes (recherche, filtres) ; fiches relationnelles |
| Projets et opportunités | Entonnoir par statut V1 (dont « statut à fixer »), portefeuille de projets, fiches avec états calculés, changement de statut historisé, priorité et date de revue |
| Interactions | Journal par mois (période, type, recherche plein texte), fiche avec compte rendu Markdown assaini, création avec participants |
| Tâches | Liste par horizon, filtres, case à cocher, création et modification |
| Wiki du cluster | Lecture des pages wiki publiées (édition au lot 4) |
| Pilotage et indicateurs | Indicateurs calculés en direct (reporting figé au lot 5) |
| Assistant IA | Réservé : extension future, aucune connexion |

## Architecture

Scripts classiques, sans framework ni étape de build ; chaque fichier enrichit `window.Hub`.

| Fichier | Rôle |
|---|---|
| `hub/js/noyau.js` | Utilitaires : échappement, recherche sans accents, dates Grist (Date = minuit UTC, DateTime à Paris) |
| `hub/js/schema.js` | Tables logiques → tables physiques candidates, signature V1, vocabulaires de repli |
| `hub/js/donnees.js` | **Couche unique d'accès à Grist** : résolution des tables, chargement, normalisation, écritures en lot, rechargement, erreurs |
| `hub/js/relations.js` | Relations inverses dérivées (participants, acteurs, rattachements, hiérarchie) et fiches |
| `hub/js/metier.js` | Règles pures : horizons de tâches, états (repris de la PR « Lots 1-2 »), entonnoir, relances, indicateurs, validations |
| `hub/js/markdown.js` | Rendu Markdown assaini |
| `hub/js/composants.js` | Gabarit `html` (échappement par défaut), icônes, badges, modale, sélecteurs |
| `hub/js/actions.js` | Écritures déclenchées par `data-action` (tâche, interaction, statut, pilotage) |
| `hub/js/vues/*.js` | Un fichier par espace |
| `hub/js/app.js` | Navigation commune (`#/<espace>/…`), recherche globale, délégation, rafraîchissement |

### Accès aux données

- Les vues ne connaissent que des noms logiques (`structures`, `interactions`…). La résolution essaie
  d'abord le nom temporaire (`Hub_Structures`, `Hub_Opportunites`, `Hub_Interactions`), puis le nom
  final : le renommage à la bascule ne demandera aucune modification. **La table historique homonyme
  n'est jamais lue** ; une table sans la signature V1 (UID…) est déclarée non conforme.
- Écritures : uniquement par `donnees.executer()` (actions `AddRecord`/`UpdateRecord` en un lot), sur une
  liste blanche de tables (interactions, participants, tâches, opportunités, historiques, projets…).
  Colonnes protégées : `UID`, dates de création/mise à jour, `Source`, `ID_externe`. Aucune action de
  schéma (`AddTable`, `AddColumn`) : le schéma reste du ressort des migrations.
- Aucune date n'est reconstituée : une transition de statut est datée du changement, une tâche cochée
  de la date du clic ; un âge inconnu ne déclenche aucun état.
- Les entités du Cluster sont saisies comme « Établissement / Laboratoire / Équipe Cluster », jamais
  comme partenaires.

### Sécurité

- `marked` 15.0.12 et DOMPurify 3.4.16 vendorisés dans `vendor/` (versions épinglées, licences jointes).
- Markdown : le HTML brut éventuel est affiché comme du texte ; DOMPurify filtre ensuite avec une liste
  blanche (pas de style, script, iframe, formulaire ; liens et images en http(s) ; liens isolés).
- Politique de sécurité (CSP) dans `hub/index.html` : aucun script en ligne, scripts du dépôt et API
  Grist seulement.
- Toute valeur affichée passe par le gabarit `html`, qui échappe par défaut. Les URL saisies ne sont
  rendues en lien que si elles sont en http(s).

## Tests (données fictives)

- `node tests/hub/hub.test.mjs` : couche de données, relations, règles métier, gabarit.
- `node tests/browser/hub.mjs` : parcours dans Chromium sur un faux Grist (`tests/browser/mock-grist.mjs`),
  servi sous une origine https fictive pour que la CSP s'applique ; injection XSS dans un compte rendu.
- `npm run preview:hub` : mêmes tests avec captures dans `tests/browser/captures-hub/` (non versionnées).
- Jeu de données : `tests/hub/donnees-fictives.mjs` — entièrement fictif.
- CI : `.github/workflows/tests.yml` exécute `npm test` et `npm run test:browser` (aucun déploiement).

## Aperçu autonome

`npm run export:demo:hub` génère `sequoia-hub-demo.html`, à ouvrir directement dans Chromium ou à
servir depuis un hébergement statique. Un chemin de sortie facultatif peut être fourni après `--` ;
le fichier de destination doit être absent. La page intègre les données fictives des tests et fonctionne
sans accès à Grist. Les modifications restent en mémoire et disparaissent au rechargement de la page.
Pour installer le widget dans Grist, utiliser l'entrée `hub/index.html`.

## Hébergement de développement

Indépendant du widget historique publié par GitHub Pages depuis `main` :

1. **Local** : `npm run serve:hub` puis, dans un document Grist **DEV ou TEST**, widget personnalisé
   « URL personnalisée » `http://localhost:8787/hub/`, accès complet. Le serveur n'écoute que sur la
   machine locale et ne sert que `hub/` et `vendor/`.
2. **Branche publiée** (aperçu partagé) : un service de fichiers statiques qui sert une branche
   GitHub avec les bons types MIME, par exemple
   `https://raw.githack.com/mathieuperson/sequoia-grist-widget/dev/hub/index.html`. Seul le code du
   widget transite par ce service ; les données restent entre Grist et l'iframe.
3. **Production** : `/hub/` sera publié par GitHub Pages lors d'une fusion `dev` → `main`, après
   recette et validation explicite. Rien n'est publié avant.

Installation dans Grist : le widget peut être posé sur n'importe quelle table du Hub (par exemple
`Taches`) ; une modification de cette table déclenche un rechargement, et le bouton « Actualiser »
recharge toutes les tables.

## Écarts et suites

- Parité avec le widget historique non encore atteinte : carte, CIFRE, finance, kanban par glisser,
  récurrence et sous-tâches, pièces jointes restent dans `espace.html` (lot 3 et suivants).
- Choix de colonnes : lus dans Grist (`/columns`, jeton en lecture seule), repli sur les vocabulaires V1.
- Seuils (froid 45 j, stagne 90 j, relance 30 j) dans `metier.js` ; à rendre paramétrables dans Grist.
