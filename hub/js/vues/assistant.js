// Espace « Assistant IA » : réservé, hors MVP. Aucune connexion à un service
// d'IA n'est faite par le widget ; l'espace présente seulement le cadre.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, icone } = Hub.ui;
  Hub.vues = Hub.vues || {};

  Hub.vues.assistant = {
    id: 'assistant', titre: 'Assistant IA', icone: 'etincelle', future: true,
    rendre() {
      return html`<div class="ecran-futur">${icone('etincelle', 40)}
        <h2>Assistant IA — extension future</h2>
        <p>L'assistant est hors du MVP : aucune donnée n'est envoyée à un service d'IA.</p>
        <p class="meta">Pistes à instruire le moment venu : synthèse d'un dossier partenaire, préparation d'un rendez-vous, recherche dans le wiki — dans le respect des niveaux de confidentialité et des autorisations de traitement.</p></div>`;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
