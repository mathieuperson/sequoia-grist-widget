// SequoIA Hub — rendu Markdown assaini.
// marked (15.0.12) et DOMPurify (3.4.16) sont vendorisés et épinglés dans
// vendor/. Tout texte saisi par un utilisateur (comptes rendus, pages wiki,
// commentaires) passe par un rendu assaini, jamais d'innerHTML direct.
// Liste blanche stricte : pas de style, pas de script, pas d'iframe, pas de
// formulaire ; liens et images en http(s) uniquement ; liens ouverts dans un
// nouvel onglet sans référent. Le Markdown échappe le HTML brut. Seules
// les notes historiques des interactions ont un rendu HTML dédié.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});

  const BALISES = ['p', 'br', 'hr', 'strong', 'em', 'b', 'i', 'u', 's', 'del', 'code', 'pre', 'blockquote',
    'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'span', 'input'];
  const ATTRIBUTS = ['href', 'title', 'alt', 'src', 'colspan', 'rowspan', 'type', 'checked', 'disabled'];
  const URL_AUTORISEE = /^(?:https?:|mailto:|#)/i;
  let crochetPose = false;
  let instance = null;
  let instanceDe = null;

  // Une instance marked dédiée : le HTML brut éventuellement présent dans le
  // texte est affiché tel quel (échappé), jamais interprété. DOMPurify reste
  // la seconde barrière, pour les liens et images produits par le Markdown.
  function analyseur(marked) {
    if (instance && instanceDe === marked) return instance;
    instanceDe = marked;
    if (typeof marked.Marked === 'function') {
      instance = new marked.Marked({ gfm: true, breaks: true, async: false });
      instance.use({ renderer: { html(token) { return Hub.echapper(token && typeof token === 'object' ? token.text : token); } } });
    } else {
      instance = { parse: (src) => marked.parse(src, { gfm: true, breaks: true, async: false }) };
    }
    return instance;
  }

  function texteBrut(md) {
    return '<p>' + Hub.echapper(md).replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>') + '</p>';
  }

  function config() {
    return {
      ALLOWED_TAGS: BALISES,
      ALLOWED_ATTR: ATTRIBUTS,
      ALLOWED_URI_REGEXP: URL_AUTORISEE,
      ALLOW_DATA_ATTR: false,
      ALLOW_ARIA_ATTR: false,
      FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form', 'svg', 'math', 'link', 'meta', 'base'],
      FORBID_ATTR: ['style', 'class', 'id', 'srcset'],
      KEEP_CONTENT: true,
      RETURN_TRUSTED_TYPE: false,
    };
  }

  function poserCrochets(purify) {
    if (crochetPose || !purify.addHook) return;
    purify.addHook('afterSanitizeAttributes', (n) => {
      if (n.tagName === 'A') {
        n.setAttribute('target', '_blank');
        n.setAttribute('rel', 'noopener noreferrer nofollow');
      }
      if (n.tagName === 'IMG') {
        const src = n.getAttribute('src') || '';
        if (!/^https:\/\//i.test(src)) n.removeAttribute('src');
        n.setAttribute('loading', 'lazy');
        n.setAttribute('referrerpolicy', 'no-referrer');
      }
      // Les cases à cocher des listes de tâches restent inertes.
      if (n.tagName === 'INPUT') {
        if (n.getAttribute('type') !== 'checkbox') n.remove();
        else n.setAttribute('disabled', '');
      }
    });
    crochetPose = true;
  }

  function rendreMarkdown(md, deps) {
    const source = String(md == null ? '' : md);
    if (!source.trim()) return '';
    const marked = (deps && deps.marked) || racine.marked;
    const purify = (deps && deps.DOMPurify) || racine.DOMPurify;
    if (!marked || !purify || !purify.sanitize || !purify.isSupported) return texteBrut(source);
    poserCrochets(purify);
    let html;
    try { html = analyseur(marked).parse(source); }
    catch (e) { return texteBrut(source); }
    return purify.sanitize(html, config());
  }

  // Les anciens éditeurs ont enregistré des documents HTML complets.
  // Conserver leur structure sans charger les images externes des imports,
  // ni reprendre les polices, les styles ou les contrôles de formulaire.
  function rendreNoteHtml(source) {
    const purify = racine.DOMPurify;
    if (!purify?.isSupported || !purify.sanitize) return texteBrut(source);
    poserCrochets(purify);
    return purify.sanitize(source, {
      ...config(),
      ALLOWED_TAGS: [...BALISES.filter(t => !['img','input','span'].includes(t)), 'div','caption','tfoot','sub','sup'],
      ALLOWED_ATTR: ['href','title','colspan','rowspan'],
    });
  }

  Hub.markdown = { rendreMarkdown, rendreNoteHtml, texteBrut, BALISES, ATTRIBUTS };
})(typeof window !== 'undefined' ? window : globalThis);
