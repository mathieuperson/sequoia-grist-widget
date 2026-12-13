// Les préchargements sont parallèles, l’exécution respecte les dépendances.
(async function () {
  const etat = document.getElementById('hub-attente');
  const message = etat.querySelector('p');
  const fichiers = Array.from(document.querySelectorAll('link[data-module]'));
  function charger(url) {
    return new Promise((ok, erreur) => {
      const script = document.createElement('script');
      script.onload = ok;
      script.onerror = () => { script.remove(); erreur(new Error(url)); };
      script.src = url;
      document.head.appendChild(script);
    });
  }
  try {
    let panne = false;
    const signaler = () => { panne = true; };
    window.addEventListener('error', signaler);
    try {
      for (const [i, lien] of fichiers.entries()) {
        message.textContent = 'Chargement des modules… ' + (i + 1) + ' / ' + fichiers.length;
        try { await charger(lien.href); }
        catch {
          message.textContent = 'Connexion interrompue. Nouvelle tentative…';
          const url = new URL(lien.href);
          url.searchParams.set('retry', '1');
          await charger(url.href);
        }
        if (panne) throw new Error(lien.href);
      }
    } finally { window.removeEventListener('error', signaler); }
    window.Hub.demarrerDansGrist();
    etat.remove();
  } catch (e) {
    console.error('Démarrage du Hub impossible', e);
    message.textContent = 'Le chargement du Hub a échoué. Vérifie ta connexion et réessaie.';
    document.getElementById('hub').hidden = true;
  }
})();
