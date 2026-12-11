// Point d'entrée (fichier séparé : la politique de sécurité interdit les
// scripts en ligne). Démarre dans Grist une fois la page prête.
(function () {
  const go = () => window.Hub.demarrerDansGrist();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
  else go();
})();
