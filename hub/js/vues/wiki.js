// Espace « Wiki du cluster » (MVP 2) : lecture des pages wiki existantes.
// Une page est un Document de type « Page wiki » ; son texte est la version
// courante (dernière version publiée) dans Versions_documents. L'édition
// versionnée viendra au lot 4.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, lien, vide, section, badge, icone } = Hub.ui;
  Hub.vues = Hub.vues || {};

  function versionCourante(ctx, doc) {
    if (doc.Version_courante) return ctx.db.parId('versions', doc.Version_courante);
    // Repli si la colonne calculée manque : dernière version publiée et datée.
    const vs = (ctx.rel.index().versionsParDocument.get(doc.id) || []).filter((v) => v.Statut === 'Publiée' && v.Date_version);
    return vs.sort((a, b) => b.Date_version - a.Date_version || b.id - a.id)[0] || null;
  }

  Hub.vues.wiki = {
    id: 'wiki', titre: 'Wiki du cluster', icone: 'livre',
    rendre(ctx, params) {
      if (!ctx.db.disponible('documents')) return vide('Les tables Documents et Versions_documents ne sont pas disponibles dans ce document.');
      const pages = ctx.db.lignes('documents').filter((d) => d.Type === 'Page wiki' && !d.Archive).sort((a, b) => Hub.comparerFr(a.Titre, b.Titre));
      const id = Number(params[0]);
      const courante = id ? pages.find((p) => p.id === id) : null;
      const sommaire = html`<nav class="sommaire">${pages.length ? pages.map((p) => lien(`wiki/${p.id}`, p.Titre || 'Sans titre', 'entree ' + (courante && courante.id === p.id ? 'active' : ''))) : html`<p class="meta">Aucune page.</p>`}</nav>`;
      let contenu;
      if (courante) {
        const v = versionCourante(ctx, courante);
        contenu = html`<article class="page-wiki"><h2>${courante.Titre}</h2>
          <p class="meta">${v ? `Version ${v.Version} publiée le ${Hub.formatDate(v.Date_version, { utc: false })}` : 'Aucune version publiée'}</p>
          ${v && v.Contenu_markdown ? html`<div class="texte">${Hub.ui.brut(Hub.markdown.rendreMarkdown(v.Contenu_markdown))}</div>` : vide('Cette page n’a pas encore de contenu publié.')}</article>`;
      } else {
        contenu = html`<div class="bandeau info">${icone('livre', 16)} Le wiki collectif arrive au lot 4 : fiches des domaines et des missions, contenus versionnés, publication et restauration. Les pages déjà publiées dans Grist s'affichent ici en lecture.</div>
          ${section('Pages', pages.length ? html`<ul class="liste-simple">${pages.map((p) => html`<li>${lien(`wiki/${p.id}`, p.Titre || 'Sans titre')} ${badge(p.Statut, 'discret')}</li>`)}</ul>` : vide('Aucune page wiki pour le moment.'), { nombre: pages.length })}`;
      }
      return html`<div class="wiki">${sommaire}<div>${contenu}</div></div>`;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
