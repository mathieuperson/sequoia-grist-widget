# grist-fiche-partenaire

Widget personnalisé Grist pour le CRM SequoIA (déployé via GitHub Pages) : l'**Espace SequoIA**, une seule
page à onglets pour tout le document.

## Widget

| Widget | URL | Table | Accès requis |
|---|---|---|---|
| **Espace SequoIA** | `/espace.html` | Structures | Complet (lit tout, thèses comprises ; écrit Structures, Contacts, Interactions, Opportunités, Actions et les tables Finance) |
| **SequoIA Hub** (en développement, branche `dev`) | `/hub/` | Toute table du Hub (ex. `Taches`) | Complet (lit les tables du modèle V1 ; écrit interactions, participants, tâches, opportunités et leurs historiques) |

**SequoIA Hub** est la nouvelle interface (lot 2), développée à côté de l'Espace sans le modifier :
architecture, sécurité, tests et hébergement de développement dans [`docs/hub/README.md`](docs/hub/README.md).
Aperçu local : `npm run serve:hub` → `http://localhost:8787/hub/` (documents Grist DEV ou TEST uniquement).

URL de base : `https://mathieuperson.github.io/sequoia-grist-widget/`

L'Espace a absorbé les widgets qui l'ont précédé — Pilotage Partenariats & Innovation (`pilotage.html`), CRM
fiche 360 (`crm.html`), Cartographie (`cartographie.html`) et Dashboard financement CIFRE
(`cifre-financement.html`) — : leurs fonctions sont décrites ci-dessous, onglet par onglet, et leur logique pure
vit toujours dans `pilotage.js`, `carte.js` et `cifre.js`. (`index.html` est l'ancienne fiche partenaire minimale,
gardée pour mémoire.)

### Espace SequoIA (`espace.html`)

Une application à onglets qui rassemble tout le document au même endroit : **Tableau de bord**, **Projets**,
**Partenaires**, **Carte**, **Contacts**, **Actions**, **CIFRE** et **Finance**. L'ergonomie s'inspire d'un espace de gestion de laboratoire (barre
d'onglets en pastilles, fiche qui glisse depuis la droite, vues cartes / tableau / calendrier, graphes de
relations), sur le modèle de données du Cluster. Aucun code n'en est repris.

- **Barre du haut** : « Qui êtes-vous ? » choisit son profil parmi les contacts (retenu dans le navigateur),
  ce qui allume les filtres « Mes projets » (colonne de contacts des opportunités) et « Mes actions ». La cloche
  liste les actions en retard ou dues dans la semaine et les échéances de projet à 30 jours ; les alertes
  consultées sont marquées comme vues.
- **Tableau de bord** : bandeau aux couleurs des trois piliers ; les **sept indicateurs du Pilotage** (actions en
  retard, cette semaine, partenaires à relancer, projets en discussion, pipeline pondéré, dossiers à déposer, CIFRE
  identifiées), chacun avec sa jauge et son total ; partenaires à relancer (projets en cours, sans contact depuis
  30 j, avec leur prochaine action), à faire cette semaine, dispositifs structurants ; échanges par mois, projets
  par étape avec leur montant, partenaires les plus engagés, réseau partenaires ↔ projets actifs, alertes,
  dernières interactions.
- **Projets** : cartes groupées par étape (glisser une carte, ou son menu « Déplacer vers… », change son étape ;
  « + Opportunité » au pied d'une colonne crée un projet à cette étape), par type ou par partenaire ; filtres à
  choix multiples **Dispositif**, **Partenaire** et **Équipe / laboratoire** repris du Pilotage, avec pastilles
  retirables (un projet sans partenaire se filtre comme « projet interne ») ;
  tableau triable ; calendrier annuel du début à l'échéance. La fiche d'un projet montre sa progression dans le
  temps, ses échanges (directs ou par ricochet via les actions) avec extrait du CR, ses actions (cochables, ajout
  rapide), ses personnes et ses **liens**.
- **Documents** (onglet de la fiche projet) : les **fichiers** du projet (brief, PDF, convention…), stockés dans une
  colonne de type *Pièces jointes* de la table Opportunités (`Documents`), qu'on dépose ou glisse dans la fiche et
  qu'on ouvre d'un clic ; et les **liens** vers des documents qui vivent ailleurs (colonne texte `Liens`, une ligne
  par lien, `Libellé | https://…`). Si une colonne manque, le widget propose de l'ajouter. Si l'instance refuse
  l'envoi de fichiers depuis le widget, le message dit pourquoi et rappelle qu'on peut déposer le fichier
  directement dans la cellule `Documents` du projet dans Grist : il apparaît alors dans la fiche.
- **Partenaires** : filtres par type, pilier et axe SequoIA ; quatre vues. **Fiche** (par défaut, comme le CRM) : la liste des structures à gauche, à droite
  la fiche 360° — en-tête (logo, piliers, axes, site), indicateurs (dernier contact et seuil de relance à 90 j,
  échanges, projets, prochaine action), projets, contacts (copie des adresses), actions (ajout rapide) et
  historique des échanges dont chaque **compte rendu se déplie en entier**, avec suites et pièces jointes ; « Tout
  déplier » les lit à la suite. **Vue globale** : un tableau triable de toutes les structures (projets actifs,
  montant, contacts, échanges, dernier contact, actions, prochaine action). **Cartes** et **Graphe**. Filtres
  Partenaires / À relancer / Prospects / Équipes / Tous. Cliquer une structure n'importe où dans l'Espace ouvre sa fiche.
- **Contacts** : tableau triable et graphe contacts ↔ structures.
- **Actions** : quatre vues.
  - **Liste** (par défaut) : la todo du Pilotage — actions groupées par urgence (en retard, aujourd'hui, cette
    semaine, plus tard, sans échéance, différées), triées par priorité puis par enjeu, avec motif, étape, effort
    estimé et charge du jour ; **saisie en une ligne** (« Relancer @Thales sur #TrustAI lundi !! ~30min », avec
    aperçu de ce qui est compris) ; **report** en un clic (demain, lundi, +1 semaine) ; **actions suggérées** par le
    moteur de règles de `pilotage.js` ; filtre « moins de 15 min » ; terminées du jour et historique ; clavier
    `n`, `j`/`k`, `x`, `e`/Entrée, `1`–`3`, `/`. Les actions déduites des échanges (« Prochaine échéance »,
    « Suites ») y figurent : les cocher vide l'échéance de l'échange (restaurée si l'on décoche), « → action » en
    fait une vraie action. Les colonnes optionnelles `Priorite`, `Duree_min`, `Debut` et `Recurrence` de la table
    des actions s'allument comme dans le Pilotage ; cocher une action récurrente crée la suivante. L'état propre au
    pilotage (actions déduites cochées, suggestions écartées) est gardé dans les options du widget, clé `pilotage`.
  - **Kanban** par `Statut` si la colonne existe (glisser une carte change le statut), sinon par échéance ;
    regroupable aussi par partenaire, priorité ou urgence.
  - **Matrice** d'Eisenhower : important (colonne `Important`, sinon priorité haute) × urgent (échéance) ; déplacer
    une carte re-décide sa priorité et son échéance.
  - **Calendrier** mensuel avec les échéances de projet.
  La fiche d'une action a un bouton « ✎ Modifier » (formulaire construit d'après les colonnes de la table).

- **Finance** : suivi budgétaire à partir des exports SIFAC — synthèse par exercice (prévu, engagé, facturé,
  payé, reste, courbe de consommation, catégories, lignes budgétaires), dépenses ventilables sur les lignes
  budgétaires et les projets, écritures brutes pour recouper SIFAC, import `.xlsx` / `.csv`. Trois tables
  (`Budget_lignes`, `Depenses`, `Sifac_lignes`) que le widget crée d'un clic. Attendu, circuit de travail et
  règles de calcul : **[docs/espace-finance.md](docs/espace-finance.md)**. Logique pure dans `finance.js`
  (`tests/finance.test.mjs`) ; lecture des `.xlsx` par `vendor/read-excel-file-5.8.8.min.js` (MIT).

- **Missions** : si les tables Opportunités et Actions ont une colonne `Mission` (Choice : Recherche partenariale,
  Transfert de technologies, Formation, Animation de l'écosystème…), le **Tableau de bord** affiche une tuile par
  mission — projets actifs et montant, actions ouvertes et en retard, date de la dernière activité — et un clic ouvre
  la liste des actions filtrée sur elle. **Projets** et **Actions** ont un filtre Mission, les cartes et les lignes
  portent la pastille de leur mission (couleurs de la colonne dans Grist), et les projets se groupent par mission.
  Une action prend la mission de son projet rattaché, sauf si elle a la sienne ; jamais celle d'un projet seulement
  deviné. Une case `International` (Bool) peut accompagner la mission. Logique pure : `missionAction()` et
  `resumeMissions()` dans `espace.js`.
- **Projet deviné** : pour une action issue d'un échange, le projet n'est deviné qu'à partir des partenaires externes
  (colonne Partenaire(s)) : un établissement ou le Cluster renseigné côté Cluster ne rattache plus l'échange à un
  projet interne sans rapport.

- **Modifier et créer** : structures, contacts, échanges (avec éditeur de compte rendu) et opportunités se
  modifient depuis leur fiche (« ✎ Modifier ») et se créent depuis les onglets et les fiches (« + Structure »,
  « + Contact », « + Échange », « + Opportunité », préremplis selon d'où on part). Le formulaire est construit
  d'après le type réel de chaque colonne du document (texte, nombre, date, choix, références simples ou multiples) :
  une colonne ajoutée dans Grist y apparaît sans toucher au widget ; les colonnes formules n'y figurent pas. Seules
  les valeurs changées sont écrites ; la suppression demande une confirmation.

- **Lire un compte rendu** : un clic sur un échange (fiche projet, contact) ou « 📖 Lire en grand » (fiche
  partenaire) ouvre le CR en pleine page, mis en forme (y compris les anciens CR en Markdown), avec ses participants,
  projets, suites et pièces jointes ; « ← Retour » ramène à la fiche d'origine.
- **Colonnes des structures** : associées dans les réglages du widget, ou à défaut retrouvées par leur nom
  (`url_logo`, `type_acteur`, `pilier_sequoia`, `axe_sequoia`, `entreprise_activite`, `recherche_structure`…).
  La fiche affiche type d'acteur, catégorie, secteur, taille, piliers et axes en badges.
- Dans les formulaires, les listes multiples montrent leurs valeurs en pastilles (retirables d'un clic) ; les colonnes
  « Laboratoire(s) / Équipe(s) / Établissement(s) Cluster » ne proposent que des structures de ce rôle.
- Dans le formulaire d'un échange ou d'un projet, les **structures viennent d'abord, les contacts ensuite** : chaque
  liste de contacts ne propose que les personnes rattachées aux structures retenues — « Contact(s) partenaire » suit
  les partenaires, « Contact(s) cluster » les établissements, laboratoires et équipes. Une ligne sous la liste dit
  d'où elle vient ; « Voir tout l'annuaire » lève le filtre. Un contact déjà choisi n'est jamais retiré en silence.

- **Carte** : les structures placées d'après les colonnes `latitude` / `longitude` de la table Structures
  (retrouvées par leur nom ; une virgule décimale est acceptée, un 0/0 est ignoré). Marqueurs regroupés en
  grappes, dans la couleur de type d'acteur des autres vues ; filtres Toutes / Partenaires / Prospects / Équipes,
  type d'acteur, pilier SequoIA et recherche, et sous « Filtres » catégorie, secteur, taille et axe. La vue
  **Statistiques** donne la répartition des structures filtrées par type, pilier, axe, secteur et taille (ces deux
  derniers sur les seules entreprises). La bulle d'un marqueur ouvre la **fiche partenaire** de l'Espace. La
  colonne de droite donne la légende et la liste des structures **sans coordonnées**, chacune cliquable pour
  ouvrir sa fiche et la compléter. Le cadrage choisi à la main est gardé tant que les filtres ne changent pas.
  Leaflet (`vendor/`) n'est chargé qu'à la première ouverture de l'onglet. Repris de l'ancien widget Cartographie.
- **CIFRE** : financement des thèses CIFRE, repris de l'ancien Dashboard financement CIFRE. La table des thèses (`Theses`)
  est lue par docApi et ses colonnes retrouvées par leur nom — lieu de thèse, entreprise (`Financement_Doctorant`),
  date de début, type de financement, laboratoire (une référence vers Structures, affichée par son nom) —, sans
  association à faire. Indicateurs (dont la répartition des thèses par établissement), pivot Établissement ›
  Entreprise avec la répartition monétaire / in-kind par année, graphique par année (montant ou nombre, regroupé
  ou non), filtres à choix multiples, export CSV. Une ligne de diagnostic
  dit combien de thèses la table contient, combien comptent comme CIFRE et quels autres financements sont écartés.
  Les **paramètres** de calcul (montants de la convention, durée) sont gardés dans les options du widget. Une
  colonne DateTime au fuseau de Paris est lue au bon jour : une thèse commencée le 1er janvier compte dans son année.

`espace.html?vue=projets` (ou `partenaires`, `carte`, `contacts`, `actions`, `cifre`, `finance`) ouvre directement
une vue. La logique pure vit dans `espace.js`, `carte.js` et `cifre.js`, testées par `tests/espace.test.mjs`,
`tests/carte.test.mjs` et `tests/cifre.test.mjs`.

### Logique du pilotage (`pilotage.js`)

La **gestion des projets** de l'Espace — indicateurs du tableau de bord, kanban des projets, liste des actions —
repose sur `pilotage.js`, repris du widget Pilotage. Rien n'y est stocké qui puisse se calculer : les sept
indicateurs, le pipeline, les relances, les motifs d'action et les suggestions sont déduits des tables du document
à chaque affichage.

**Indicateurs** — bandeau de sept indicateurs (actions en retard, actions cette semaine, partenaires à
relancer, projets en discussion, pipeline pondéré, dossiers à déposer, CIFRE identifiées), chacun avec **sa
jauge de part et son total** : « 5 partenaires à relancer » se lit autrement selon qu'il y en a six ou soixante,
et `computeKpis()` rend donc aussi les dénominateurs (`actionsOuvertes`, `projetsActifs`, `partenairesActifs`,
`pipelineTotal`). Un partenaire n'entre dans ce total que s'il porte un projet actif : c'est la population que
« à relancer » concerne, et le compte « à relancer » porte sur cette même population. Puis le pipeline en barres
proportionnelles au nombre de projets de l'étape et **colorées par étape**, partenaires à relancer (restreints à
ceux qui portent un projet en cours, du contact le plus ancien au plus récent, avec le projet concerné et la
prochaine action ou, à défaut, celle que le moteur suggère), les six prochaines actions, les dispositifs
structurants par type, et les dernières interactions.

**Projets** — une colonne par étape, **lues depuis les choix réels de la colonne Statut** : rien n'est figé dans
le widget. Les étapes sont ordonnées selon une liste canonique qui couvre à la fois les six statuts actuels
(Prospection → Abandonné) et les huit étapes cibles (Idée → Terminé / abandonné) ; une valeur inconnue est
rangée à la fin plutôt que perdue. Les indicateurs sont définis par **famille d'étape** et pas par position,
donc ils restent justes dans les deux vocabulaires. Glisser une carte d'une colonne à l'autre écrit le nouveau
statut ; chaque carte porte aussi un menu « Déplacer vers… » qui fait la même chose au clavier.

Une **palette de progression** colore le pipeline : chaque étape a sa couleur, en tête de colonne du Kanban, sur
les barres du tableau de bord et sur la puce d'étape des actions — voir
[Couleurs de statut](#couleurs-de-statut--la-palette-vient-du-document).

Trois **filtres à choix multiple** au-dessus du plateau : **Dispositif**, **Partenaire** et **Équipe /
laboratoire**. Chacun propose les valeurs réellement présentes dans les projets (jamais un filtre qui ne rendrait
rien), avec recherche et « tout cocher / décocher » — on isole donc les CIFRE seules, ou CIFRE + Chaire, ou tout
ce qui passe par le CIDRE. Les filtres actifs restent visibles en puces retirables d'un clic, avec un « Tout
effacer », et le sous-titre annonce combien de projets sont masqués (« 4 projets sur 14 »). Un projet sans
partenaire est filtrable comme « Projet interne (sans partenaire) » : c'est une catégorie, pas un trou. La
recherche globale et les filtres se cumulent.

**Créer une opportunité** : le bouton « + Opportunité » en tête, ou celui au pied de chaque colonne, qui
pré-sélectionne son étape. **Le partenaire est optionnel** : sans partenaire, c'est un projet interne au cluster —
la carte l'affiche comme tel plutôt qu'avec un tiret.

**Liste des actions** — une todo liste adossée à la table Actions (voir [La table Actions](#la-table-actions)), qui
affiche aussi, le temps de la transition, les actions encore déduites des interactions (**Prochaine échéance**
+ **Suites**). Elles sont regroupées par urgence (En retard / Aujourd'hui / Cette semaine / Plus tard / Sans
échéance / Différées — les groupes vides ne s'affichent pas), et chacune montre son **motif** (« PROMESSE NON
TENUE · 3 J », « DÉPÔT RÉGION BRETAGNE DANS 9 J », « BLOQUE 1,2 M€ », « PARTENAIRE À RELANCER »…), son étape de
pipeline et un **effort estimé**. Cocher une action de la table y écrit `Fait` et `Fait_le` ; cocher une action
déduite vide la prochaine échéance de son interaction (l'échéance est traitée) et la range dans « Terminé
aujourd'hui », décocher la restaure.

Le bloc **Actions suggérées** applique un moteur de règles extensible (`PILOTAGE_SUGGESTION_RULES` dans
`pilotage.js`), chaque suggestion affichant sa justification chiffrée : projet clos depuis plus de 60 j sans
échange depuis, partenaire silencieux depuis plus de 90 j alors qu'un projet est actif, pièce attendue
manquante avant une date de dépôt. « Ajouter » crée l'action réelle.

### Capture et triage

La vue porte les deux gestes qui font qu'une todo liste sert vraiment : écrire vite, et replanifier vite.

**Saisie en une ligne.** `parseQuickAction()` lit l'échéance et les rattachements dans la phrase :
« Relancer @Thales sur #TrustAI lundi » vaut trois champs remplis. Sont reconnus `aujourd'hui`, `demain`,
`après-demain`, les jours de la semaine (la prochaine occurrence, aujourd'hui exclu), `la semaine prochaine`,
`dans N jours/semaines/mois`, `+Nj`, `+Ns`, `JJ/MM[/AAAA]` (une date passée vise l'an prochain) et
`sans échéance`. `!!` (ou `p1`) marque la priorité haute, `!` la basse ; `~30min` ou `~2h` donnent la durée.
`@` désigne un partenaire, `#` une opportunité, retrouvés par correspondance approchée —
« @thales » suffit pour « Thales SIX GTS France ». Ce qui est reconnu quitte l'intitulé, préposition
orpheline comprise, et un aperçu montre l'interprétation avant de valider. La fonction est pure et couverte
par `tests/pilotage.test.mjs`.

**Reporter.** Trois boutons par ligne (demain, lundi, +1 semaine), révélés au survol pour ne pas saturer la
liste : replanifier est le geste le plus fréquent sur une todo, et ouvrir un formulaire pour ça coûte trop cher.
Le report écrit l'échéance de l'action, ou celle de l'interaction quand la ligne en est déduite.

**Clavier.** `n` met le curseur dans la saisie rapide, `j`/`k` parcourent les lignes, `x` coche celle au
curseur, `1`–`3` la reportent, `/` va à la recherche. Les raccourcis ne s'appliquent que dans la liste des actions,
jamais pendant une saisie ni un formulaire ouvert.

**Éditer.** Cliquer une ligne ouvre son formulaire — la case à cocher et les boutons de report gardent leur
geste propre. `e` (ou `Entrée`) l'ouvre sur la ligne au curseur. Le formulaire expose ce que porte la ligne
d'origine : une action de la table s'édite en entier (jusqu'à l'échange auquel elle se rattache) et peut être
supprimée, en deux clics, le bouton se réarmant en « Confirmer ». Une action déduite d'un échange édite
l'interaction elle-même — intitulé, échéance, **et ses rattachements** : partenaires et opportunités visent
alors les colonnes d'Interactions. Elle n'est pas supprimable : effacer l'interaction emporterait son compte
rendu, qui se modifie dans la fiche du partenaire.

**Projet deviné vs rattaché.** Faute de rattachement explicite, une action hérite du projet le plus avancé de
son partenaire (`mostAdvancedProject()`) — c'est ce qui donne un contexte aux actions anciennes. La liste
l'affiche alors en italique et le formulaire le dit, avec de quoi l'officialiser d'un clic : sans cette
distinction, la liste affirmerait un lien que le document ignore, et le formulaire semblerait avoir perdu la
valeur.

**Charge du jour.** Le sous-titre annonce la somme des efforts estimés des actions en retard et du jour
(« 2 h 45 à traiter aujourd'hui ») : de quoi voir qu'on a prévu six heures dans une journée qui n'en compte
pas tant. Le filtre **Moins de 15 min** ne garde que ce qui se case entre deux réunions.

### La table Actions

Une action est une **tâche**, distincte d'une interaction, qui est un échange : elle se rattache librement à
une opportunité, à des partenaires, à la réunion dont elle sort, ou à rien (une tâche interne). Elle vit dans
une table dédiée, résolue par son nom parmi `Actions_MP` / `ActionsMP` / `Actions`, avec les rôles `Intitule`,
`Echeance`, `Fait`, `Fait_le`, `Opportunite`, `Partenaires`, `Interaction`, `Notes`. Cocher une action écrit
`Fait` et `Fait_le` dans le document : l'état est visible dans Grist, et non plus seulement dans le widget.
Les colonnes de référence sont écrites selon leur type réel — `['L', …ids]` pour une RefList, l'id seul pour
une référence simple.

Quatre colonnes **optionnelles** allument chacune sa fonction le jour où elle existe, et restent silencieuses
sinon — même principe que « Lettres attendues » sur les opportunités :

| Colonne | Type | Ce qu'elle apporte |
|---|---|---|
| `Priorite` | Choice (`Haute` / `Normale` / `Basse`) | Tranche à échéance égale : à l'intérieur d'un groupe d'urgence, c'est elle qui ordonne. Affichée `!!` / `!` devant l'intitulé. Ne remplace pas l'urgence : une action « basse » en retard reste en retard. |
| `Duree_min` | Numeric (minutes) | Remplace l'heuristique de `estimatedEffortMinutes()` quand elle est renseignée, ce qui rend la charge du jour juste. |
| `Debut` | Date | Diffère l'action : tant que la date n'est pas venue, elle va dans le groupe « Différées » et ne pèse ni sur la charge ni sur les compteurs du jour. |
| `Recurrence` | Text (`chaque lundi`, `tous les 30 jours`, `mensuel`…) | Cocher l'action crée l'occurrence suivante, avec ses rattachements, sa priorité et sa durée. La règle est écrite en clair, donc lisible sans le widget. |

`nextOccurrence()` part de l'échéance courante quand elle est à venir, sinon d'aujourd'hui : une relance
mensuelle oubliée pendant trois mois repart de maintenant plutôt que de rattraper son retard d'un coup.

Cette table est **optionnelle** : son absence n'est pas signalée comme une anomalie. Sans elle, la vue retombe
sur les actions déduites des interactions — celles qui portent une « Prochaine échéance » ou des « Suites ».
Ces actions déduites restent affichées quand la table existe, marquées « issue d'un échange » le temps que la
liste en cours se vide ; elles se soldent comme avant (l'échéance est vidée, avec restauration au décochage) et
leur état vit dans les options du widget (`grist.setOption`).

Partenaires et équipes de recherche viennent de la même table Structures, distingués par les colonnes
*Laboratoire* / *Équipe – activité* (renseignées ⇒ équipe de recherche). Cette table est lue **sans filtre**
(via `docApi.fetchTable`, pas via les lignes que la section laisse passer) : un filtre posé sur la section Grist
— par exemple « sans les prospects » — ne doit pas faire disparaître le nom du partenaire d'un projet, ni des
porteurs listés sous un dispositif. Une référence qu'on n'arrive tout de même pas à résoudre s'affiche par son
id (`#123`) plutôt que de disparaître : un nom manquant en silence fait douter des décomptes qui l'entourent. L'équipe rattachée à un projet est lue
sur ses colonnes de référence vers Structures autres que Partenaire(s) (Établissement / Laboratoire / Équipe
Cluster), découvertes à la lecture du type Grist.

Deux colonnes **optionnelles** sur la table Opportunités activent la troisième règle de suggestion si elles
existent : « Lettres attendues » et « Lettres reçues » (résolues par leur nom, comme le reste). Sans elles, la
règle reste simplement silencieuse.

Limites assumées :

- **L'effort estimé est une heuristique** (déduite du verbe de l'action, puis de l'étape), pas une saisie : le
  document n'a pas de colonne pour ça. Le jour où elle existe, il suffira de la lire.
- « Depuis quand » une opportunité est à son étape se lit sur sa **date de début**, faute d'historique des
  changements d'étape dans le document.
- Les « lettres de soutien émises » du volet Dispositifs structurants ne sont pas affichées : aucune colonne du
  document ne les porte aujourd'hui.

## Couleurs de statut : la palette vient du document

Les couleurs d'un statut d'opportunité ne sont pas décidées par les widgets : **elles sont lues dans le
document**. Grist enregistre la couleur de chaque choix d'une colonne Choice dans ses `widgetOptions`
(`choiceOptions[libellé] = {fillColor, textColor}`) ; `fetchChoiceStyles()` les lit et `registerStatusStyles()`
les enregistre, puis `statusStyle()` / `statusColor()` / `statusTextColor()` (`common.js`) les servent à toute
l'interface.

Conséquence : un statut a la même couleur dans la table et dans l'Espace — et **changer une couleur dans Grist
suffit**, sans toucher au code ni redéployer.

Deux détails qui comptent :

- Quand le document donne une couleur de fond sans couleur de texte, `readableTextOn()` choisit noir ou blanc
  d'après la luminance. C'est ce qui rend un « Contractualisation » jaune vif lisible au lieu d'un texte blanc
  sur jaune.
- Les tokens `--status-*` de `common.css` restent comme **repli** : ils servent le temps de l'aller-retour REST,
  ou si la colonne ne porte pas de couleurs. Ils sont calés sur la palette du document (gris → bleu → orange →
  jaune → vert, rouge à part pour l'abandon). `espace.html` a en plus des tokens `--stage-*` pour les étapes
  cibles que le document ne connaît pas encore (Idée, Premier échange, Recherche d'équipe…).

## Mise en place dans Grist

1. Créer/ouvrir une page, ajouter un widget **Personnalisé** relié à la table **Structures**.
2. Coller l'URL `https://mathieuperson.github.io/sequoia-grist-widget/espace.html` dans **Widget → URL personnalisée**.
3. Accepter le niveau d'accès **complet** demandé : l'Espace lit toutes les tables et écrit dans plusieurs d'entre elles.
4. Facultatif : la section **Colonnes mappées** permet d'associer un rôle (« Nom », « Type d'acteur »…) à une colonne
   au nom inattendu. Sans association, les colonnes sont retrouvées par leur nom, comme celles des autres tables.

## Estampiller les fichiers partagés après les avoir modifiés

Un widget vit dans une iframe Grist : rafraîchir la page recharge son HTML, **pas ses sous-ressources**. Sans
estampille sur `common.css` / `common.js` / `pilotage.js` (et les autres fichiers partagés), le navigateur peut donc servir un CSS vieux de
plusieurs jours pendant que le HTML, lui, est à jour — le code est en ligne, GitHub Pages a déployé, et rien ne
change à l'écran. Le symptôme est trompeur : ce que porte le HTML apparaît, ce que portent les fichiers
partagés non. C'est arrivé assez souvent pour mériter un outil :

```
npm run bump:assets          # pose la date du jour : common.css?v=20260917
npm run bump:assets -- 42    # ou une valeur précise
```

À lancer **dès qu'un fichier partagé change**, avant de committer. `npm test` vérifie ensuite que chaque widget
référence bien ces fichiers avec une estampille et qu'une seule version circule — ce qui attrape le widget
oublié, à défaut de l'estampille qu'on a négligé d'incrémenter.

## Tests

`tests/common.test.mjs` couvre les fonctions pures de `common.js` (formatage, mapping, dates, couleurs de statut)
et inclut un test de non-régression sur l'autosave par champ. `tests/pilotage.test.mjs` couvre celles de
`pilotage.js` : ordre et familles d'étapes dans les deux vocabulaires, regroupement par urgence, effort estimé,
motifs, partenaires à relancer, pipeline, les sept indicateurs et le moteur de suggestions. `tests/espace.test.mjs`,
`tests/finance.test.mjs`, `tests/carte.test.mjs` et `tests/cifre.test.mjs` couvrent `espace.js`, `finance.js`,
`carte.js` et `cifre.js`. Tout lancer avec :

```
npm test
```

Aucune dépendance, aucun accès Grist nécessaire — ces tests ne couvrent pas les widgets eux-mêmes (qui exigent un vrai document Grist), voir la recette manuelle pour ça.

### Tests navigateur (simulent Grist, sans document réel)

`tests/browser/` charge l'Espace dans un vrai navigateur (Playwright) avec un faux `window.grist` (`tests/browser/mock-grist.mjs`) qui simule un document Grist en mémoire : tables, mapping des colonnes, écritures (`applyUserActions`), options du widget, liste de choix d'une colonne (`Choice`). Deux suites : `espace-onglets.mjs` (Carte et CIFRE, jeu de données `espaceCarteCifreConfig()` aux noms de colonnes du document réel) et `espace-pilotage.mjs` (indicateurs, liste des actions, matrice, kanban, filtres de Projets, Partenaires et Carte). Objectif : rejouer les scénarios d'usage et détecter les régressions avant de tester en vrai dans Grist.

```
npm install
npx playwright install chromium   # une seule fois
npm run test:browser
```

Dans un environnement sans accès réseau pour télécharger Chromium, pointer `PLAYWRIGHT_CHROMIUM_PATH` vers un binaire déjà installé.

Le faux document simule aussi les points d'entrée REST des colonnes et des pièces jointes. Les jeux de données
sont dans `tests/browser/fixtures.mjs`.

Limites : ces tests ne couvrent pas le rendu visuel (mise en page, troncature de texte) ni l'intégration Grist réelle (droits d'accès, résolution de références par Grist) — seulement la logique JS des widgets.

### Aperçu visuel (captures, sans Grist)

`npm run preview` ouvre l'Espace avec le même faux document et enregistre une capture par vue dans
`tests/browser/screenshots/`. Sert à vérifier la mise en page — ce que les tests ci-dessus ne font pas — avant de
publier.

```
npm run preview
```

Le jeu d'essai du pilotage (`pilotageConfig()` dans `tests/browser/fixtures.mjs` : 12 partenaires, 9 équipes de
recherche, 13 projets, 13 interactions) calcule ses échéances **relativement à aujourd'hui**, pour que les
groupes « En retard / Aujourd'hui / Cette semaine » ne se vident pas avec le temps.

## Notes techniques

- `common.css` / `common.js` sont partagés par tous les widgets (design, helpers de formatage, couleurs de statut lues dans le document, upload/téléchargement de pièces jointes via l'API REST Grist).
- `pilotage.js`, `espace.js`, `carte.js`, `cifre.js` et `finance.js` portent la logique métier en fonctions pures (aucun accès à `grist` ni au DOM), pour qu'elle soit testable sans navigateur ; `espace.html` ne fait que lire les tables, rendre et écrire. Ce sont des scripts classiques qui partagent l'espace global : un nom de fonction ne doit pas y apparaître deux fois.
- **Situer plutôt que nommer** : deux composants partagés donnent à voir ce qu'une étiquette se contente de dire.
  `statusProgressMarkup(statut, choix)` rend une jauge d'avancement — autant de segments que d'étapes, remplis
  jusqu'à la courante, dans la couleur de l'étape : « Montage » ne dit pas à soi seul si l'affaire commence ou
  s'achève. L'ordre vient des **choix réels de la colonne** (Grist les conserve dans l'ordre défini), donc aucune
  liste n'est figée dans le code, et une étape d'abandon se marque à part plutôt qu'en jauge pleine, qui se
  lirait comme un succès. `meterMarkup(valeur, seuil)` rend une jauge face à un seuil, utilisée sur « dernier
  contact » : un remplissage qui a débordé se lit plus vite qu'un nombre de jours en rouge. Styles `.sp-*` et
  `.mt-*` dans `common.css`.

- La **rampe d'étapes de repli** (`--stage-*`) a été re-étagée : « Recherche d'équipe » et « Montage », deux
  étapes voisines qui se touchent sur le pipeline et le Kanban, étaient à ΔE 4.2 en vision normale — mesuré,
  donc indissociables. Elles sont maintenant à 9.2, ce qui reste sous le seuil confortable de 15 : onze étapes
  ne tiennent pas dans une palette catégorielle. C'est acceptable ici parce que le libellé est **toujours**
  affiché à côté de la couleur — l'identité ne repose jamais sur elle seule. Rappel : ces variables ne sont
  qu'un repli, `statusStyle()` préférant les couleurs que porte le document.

- Le filtre à choix multiple (bouton + panneau à cases à cocher, recherche, tout cocher/décocher) est partagé : `msFilterMarkup()` / `createMultiSelect()` dans `common.js`, styles `.ms-*` dans `common.css`. Utilisé par l'Espace (filtres de Projets et de CIFRE), y compris comme champ de formulaire (le libellé est alors porté par le champ et masqué dans le bouton). **Les valeurs retenues remontent en tête du panneau**, séparées du reste par un filet : sur deux cents structures, ce qui est déjà coché est introuvable au milieu de l'ordre alphabétique. L'ordre n'est recalculé qu'à l'ouverture du panneau, pas à chaque clic — une case qui sauterait sous le curseur ferait décocher de travers.
- L'Espace écrit dans plusieurs tables via `grist.docApi.applyUserActions()` (helpers `addRecord` / `updateRecord` / `removeRecord` de `common.js`) et résout leurs colonnes avec `resolveColumns()`.
- Le compte-rendu (CR) accepte le markdown ; coller une image l'upload automatiquement en pièce jointe Grist et l'insère dans le texte.
