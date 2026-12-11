# Documents de référence — SequoIA Hub

Ce dossier **indexe** les documents de référence ; il ne les contient pas.

**Pourquoi :** le dépôt `sequoia-grist-widget` est **public** (vérifié le 11/12/2026). Les documents
ci-dessous sont des documents de travail internes, non validés institutionnellement, et certains
contiennent des informations internes ou personnelles. Ils ne seront versionnés ici qu'après
**autorisation explicite** du porteur du projet, document par document, et le cas échéant après
anonymisation (ou dans un dépôt privé).

## Index

| # | Document | Version | Rôle | Priorité | Classification proposée | Éléments sensibles relevés |
|---|---|---|---|---|---|---|
| 1 | SequoIA Hub — Modèle relationnel et architecture de référence | V1.0, 10/12/2026 | Référence de conception (67 tables, règles, architecture, lots, recette, arbitrages) | 1 | Interne | Nom de l'utilisateur pilote ; registre d'arbitrages institutionnels (DSI, DPO, finances, gouvernance) ; calendrier du pool d'ingénieurs ; matrice d'habilitations |
| 2 | SequoIA Hub — Ontologie métier | V1.0, 10/12/2026 | Concepts, vocabulaire, référentiel scientifique | 2 | Interne | Stratégie et arbitrages non validés ; pas de donnée personnelle relevée |
| 3 | Documentation du SI CRM Grist SequoIA (PDF, 14 p.) | 10/12/2026 | État historique du CRM (tables, colonnes, règles) | 3 | Interne | Nom du responsable ; lien et identifiant du document Grist de production ; volumes ; listes de valeurs |
| 4 | Cartographie du modèle de données CRM (HTML) | V0.27 | Visualisation du modèle (antérieure au V1) | 4 | Interne | Pas de donnée personnelle relevée ; charge des scripts depuis des CDN externes |
| — | Export du document Grist (`.grist`) | 10/12/2026 | Audit de l'existant | — | **Confidentiel** | Données personnelles (contacts, coordonnées, comptes rendus, thèses) — **ne jamais versionner** (`.gitignore`) |

Sources citées par ces documents et non fournies à ce jour : feuille de route scientifique du cluster
(2025), appel « Engineering support » (octobre 2026), dictionnaire relationnel V0.24.

## Où les trouver

Conservés hors dépôt par le porteur du projet ; transmis aux sessions de développement au besoin.
Toute session qui s'appuie sur ces documents doit citer la version utilisée.

## Pour les ajouter ici plus tard

1. Autorisation explicite du porteur, document par document.
2. Retrait ou anonymisation : noms de personnes, identifiant/lien du document Grist, informations
   d'habilitation ou d'arbitrage jugées internes.
3. Alternative recommandée : dépôt privé dédié à la documentation, ou passage de ce dépôt en privé
   (à arbitrer : impact sur l'hébergement GitHub Pages du widget).
