// Les préchargements sont parallèles, l’exécution respecte les dépendances.
(async function () {
  const etat = document.getElementById('hub-attente');
  const message = etat.querySelector('p');
  const fichiers = Array.from(document.querySelectorAll('link[data-module]'));
  function charger(url, nom) {
    return new Promise((ok, erreur) => {
      const script = document.createElement('script');
      script.onload = () => {
        if (nom === '-' || nom.split('.').reduce((obj, cle) => obj?.[cle], window)) ok();
        else erreur(new Error('Module absent : ' + nom));
      };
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
        const nom = lien.dataset.module;
        try { await charger(lien.href, nom); }
        catch {
          message.textContent = 'Connexion interrompue. Nouvelle tentative…';
          const url = new URL(lien.href);
          url.searchParams.set('retry', String(Date.now()));
          await charger(url.href, nom);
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
