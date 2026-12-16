// Démarre le Hub sur la source fictive (hors Grist). Les images de la marque
// sont servies depuis hub/assets : on corrige leur chemin relatif à la page.
(function () {
  const conteneur = document.getElementById('hub');
  new MutationObserver(() => conteneur.querySelectorAll('img[src^="./assets/"]').forEach((img) => {
    img.src = '../../hub/assets/' + img.getAttribute('src').slice(9);
  })).observe(conteneur, { childList: true, subtree: true });
  window.APP = window.Hub.demarrer({ source: window.SOURCE_FICTIVE, conteneur });
})();
