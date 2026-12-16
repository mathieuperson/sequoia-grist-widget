// SequoIA Hub — composants d'interface partagés.
// Toute chaîne HTML est produite par le gabarit `html` : chaque valeur
// interpolée est échappée, sauf si elle est explicitement marquée sûre
// (brut(), produite par un autre gabarit ou par rendreMarkdown()).
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { echapper } = Hub;

  class Sur { constructor(v) { this.v = String(v); } toString() { return this.v; } }
  const brut = (v) => new Sur(v);
  function valeur(v) {
    if (v instanceof Sur) return v.v;
    if (Array.isArray(v)) return v.map(valeur).join('');
    if (v === null || v === undefined || v === false) return '';
    return echapper(v);
  }
  function html(chaines, ...vals) {
    let s = chaines[0];
    vals.forEach((v, i) => { s += valeur(v) + chaines[i + 1]; });
    return new Sur(s);
  }

  // Icônes au trait (24×24), sans dépendance.
  const ICONES = {
    menu: 'M3 5h18M3 12h18M3 19h18',
    panneau: 'M3 4h18v16H3zM3 10h18M10 10v10',
    calendrier: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 15h3',
    maison: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    reseau: 'M12 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm14 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 5v6m0 0l-6 6m6-6l6 6',
    cible: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-4a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0-4a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
    bulle: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
    coche: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
    institution: 'M3 9l9-5 9 5M4 10h16M6 11v7m4-7v7m4-7v7m4-7v7M4 19h16m-17 2h18',
    personne: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
    livre: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM20 17v4H6.5A2.5 2.5 0 0 1 4 18.5',
    graphe: 'M3 3v18h18M7 15l4-4 3 3 5-6',
    etincelle: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
    recherche: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zm10 2l-4.3-4.3',
    actualiser: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5',
    plus: 'M12 5v14M5 12h14',
    fermer: 'M6 6l12 12M18 6L6 18',
    retour: 'M15 18l-6-6 6-6',
    suivant: 'M9 18l6-6-6-6',
    precedent: 'M19 12H5m6-6-6 6 6 6',
    avancer: 'M5 12h14m-6-6 6 6-6 6',
    monter: 'M12 19V5m-6 6 6-6 6 6',
    lien: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    cadenas: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
    alerte: 'M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
    code: 'M8 8l-5 4 5 4M16 8l5 4-5 4M14 4l-4 16',
    donnees: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zm0 0v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
    brevet: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h4',
  };
  function icone(nom, taille) {
    const t = taille || 18;
    return brut(`<svg class="ico" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONES[nom] || ''}"/></svg>`);
  }

  const lien = (route, texte, classe) => html`<a class="${classe || 'lien'}" href="#/${route}">${texte}</a>`;
  const vide = (texte) => html`<p class="vide">${texte}</p>`;
  // Fil d'Ariane commun à toutes les vues : étapes cliquables [route, libellé],
  // puis la page courante, non cliquable et annoncée comme telle. Le séparateur
  // « › » est posé en CSS : aucun séparateur orphelin possible.
  function ariane(etapes, courant) {
    const pas = (etapes || []).filter((e) => e && e[1]);
    return html`<nav class="ariane" aria-label="Fil d’Ariane"><ol>${pas.map(([route, label]) => html`<li>${lien(route, label)}</li>`)}${courant ? html`<li aria-current="page" title="${courant}">${courant}</li>` : ''}</ol></nav>`;
  }

  // Couleur d'un statut : classe stable dérivée du libellé.
  const classeStatut = (s) => 'st-' + Hub.normaliser(s || 'aucun').replace(/[^a-z0-9]+/g, '-');
  const badge = (texte, classe) => (texte ? html`<span class="badge ${classe || ''}">${texte}</span>` : '');
  const badgeStatut = (s) => html`<span class="badge statut ${classeStatut(s)}">${s || 'Statut à fixer'}</span>`;
  const badgePriorite = (p) => (p ? html`<span class="badge prio prio-${Hub.normaliser(p)}">${p}</span>` : '');
  const badgeConfidentialite = (c) => (c === 'Restreint' || c === 'Confidentiel' ? html`<span class="badge conf" title="Confidentialité ${c}">${icone('cadenas', 12)} ${c}</span>` : '');
  const etiquettes = (e) => (e && e.etiquettes && e.etiquettes.length ? html`<span class="etats">${e.etiquettes.map((x) => html`<span class="etat etat-${x.niveau}">${x.label}</span>`)}</span>` : '');
  const avatar = (nom, classe) => html`<span class="avatar ${classe || ''}">${Hub.initiales(nom)}</span>`;
  function logoStructure(s, taille) {
    const brut = String(s.Logo || s.url_logo || s.logo_url || s.URL_logo || '').trim();
    // Les données embarquées ne servent qu'aux images PNG de démonstration.
    const src = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(brut) ? brut : Hub.urlSure(brut);
    return html`<span class="avatar logo-acteur ${taille || ''}" aria-hidden="true">${Hub.initiales(s.Sigle || s.Nom)}
      ${src ? html`<img src="${src}" alt="" loading="lazy" referrerpolicy="no-referrer" data-logo-acteur>` : ''}
    </span>`;
  }


  const symbolesSections = {
    'Compte rendu':'bulle', 'Suites':'cible', 'Tâches liées':'coche',
    'Partenaires':'institution', 'Cluster':'reseau', 'Autres participants':'personne',
    'À propos':'livre', 'Objectif du projet':'cible', 'Présentation de la chaire':'livre',
    'Personnes':'personne', 'Coordonnées':'personne', 'Acteurs':'personne', 'Parties prenantes':'personne',
    'Composantes':'institution', 'Sites':'institution', 'Rattachements':'reseau', 'Relations':'reseau',
    'Opportunités':'cible', 'Projets':'graphe', 'Pilotage':'graphe', 'Missions':'panneau',
    'Journal des échanges':'bulle', 'Interactions':'bulle', 'Interactions récentes':'bulle',
    'Tâches':'coche', 'Prochaines actions':'coche', 'Historique des statuts':'calendrier',
    'Présentation':'livre', 'Présentation de la technologie':'livre', 'Calendrier':'calendrier',
    'Rattachement scientifique':'etincelle', 'Maturité et propriété intellectuelle':'cadenas', 'Source et vérifications':'lien',
    'Opportunités d’origine':'cible', 'Projets et dossiers':'graphe', 'Projets issus':'graphe', 'Briques technologiques':'etincelle',
  };
  function section(titre, contenu, opts) {
    const o = opts || {};
    const symbole = symbolesSections[titre];
    return html`<section class="bloc ${o.classe || ''}">
      <header class="bloc-tete"><h3>${symbole ? html`<i class="repere repere-${symbole}">${icone(symbole,16)}</i>` : ''}${titre}${typeof o.nombre === 'number' ? html` <span class="compte">${o.nombre}</span>` : ''}</h3>${o.actions || ''}</header>
      <div class="bloc-corps">${contenu}</div></section>`;
  }
  // Montant estimé affiché : « Non estimé » (discret) quand il vaut 0 ou est vide.
  const montant = (o) => {
    const v = Hub.metier.montantEstime(o);
    return v === null ? html`<span class="non-estime">Non estimé</span>` : Hub.formatMontant(v, o.Devise);
  };
  // Total d'une liste d'opportunités et mention des dossiers ignorés (non estimés).
  function kpiMontants(ops, label, opts) {
    const { total, nonEstimes } = Hub.metier.totalMontants(ops);
    return kpi(total ? Hub.formatMontant(total) : html`<span class="non-estime">Non estimé</span>`,
      html`${label}${nonEstimes ? html`<small class="non-estimes">hors ${nonEstimes} non estimé${nonEstimes > 1 ? 's' : ''}</small>` : ''}`, opts);
  }
  function kpi(valeur, label, opts) {
    const o = opts || {};
    return html`<div class="kpi ${o.ton ? 'kpi-' + o.ton : ''}">${o.route ? html`<a href="#/${o.route}">` : ''}<strong>${valeur}</strong><span>${label}</span>${o.route ? brut('</a>') : ''}</div>`;
  }

  // ---- Toasts ----
  let minuterie = null;
  function toast(message, erreur) {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('hub-toast');
    if (!el) { el = document.createElement('div'); el.id = 'hub-toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.className = 'toast visible' + (erreur ? ' erreur' : '');
    el.textContent = message;
    clearTimeout(minuterie);
    minuterie = setTimeout(() => el.classList.remove('visible'), 2800);
  }

  // ---- Focus clavier ----
  // Sélecteur qui retrouve « le même » contrôle après un re-rendu : les vues
  // réécrivent leur HTML, l'élément focalisé est alors détruit puis recréé.
  const echapperCss = (v) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\]/g, '\\$&'));
  function signature(el) {
    if (!el || !el.tagName || el === document.body) return null;
    if (el.id) return '#' + echapperCss(el.id);
    const attrs = [...el.attributes].filter((a) => a.name.startsWith('data-') || (el.tagName === 'A' && a.name === 'href') || a.name === 'name');
    if (!attrs.length) return null;
    return el.tagName.toLowerCase() + attrs.map((a) => `[${a.name}="${echapperCss(a.value)}"]`).join('');
  }
  const FOCALISABLES = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';
  const focalisables = (zone) => [...zone.querySelectorAll(FOCALISABLES)].filter((e) => !e.closest('[hidden]') && e.getClientRects().length);

  // ---- Fenêtre modale de formulaire ----
  // Le focus reste dans la modale (Tab et Maj+Tab bouclent) et revient, à la
  // fermeture, sur le contrôle qui l'a ouverte, même si la vue a été re-rendue.
  let numeroModale = 0;
  // champs : [{ nom, label, type: text|textarea|date|datetime|select|acteurs, options, requis, valeur }]
  function modale({ titre, corps, valider, libelleValider }) {
    const avant = document.activeElement;
    const retour = signature(avant);
    const idTitre = 'modale-titre-' + ++numeroModale;
    const fond = document.createElement('div');
    fond.className = 'modale-fond';
    fond.innerHTML = String(html`<div class="modale" role="dialog" aria-modal="true" aria-labelledby="${idTitre}">
      <header><h2 id="${idTitre}">${titre}</h2><button type="button" class="btn-icone" data-fermer aria-label="Fermer">${icone('fermer')}</button></header>
      <form novalidate><div class="modale-corps">${corps}</div><p class="erreurs" hidden></p>
      <footer><button type="button" class="btn" data-fermer>Annuler</button><button type="submit" class="btn primaire">${libelleValider || 'Enregistrer'}</button></footer></form></div>`);
    document.body.appendChild(fond);
    const dialogue = fond.querySelector('.modale');
    const rendreFocus = () => {
      const cible = avant && avant.isConnected ? avant : retour && document.querySelector(retour);
      if (cible) cible.focus({ preventScroll: true });
      else (document.querySelector('#hub-contenu h2') || document.getElementById('hub-contenu'))?.focus({ preventScroll: true });
    };
    const fermer = () => { if (!fond.isConnected) return; fond.remove(); rendreFocus(); };
    fond.querySelectorAll('[data-fermer]').forEach((b) => b.addEventListener('click', fermer));
    fond.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); fermer(); return; }
      if (e.key !== 'Tab') return;
      const liste = focalisables(dialogue);
      if (!liste.length) return;
      const premier = liste[0], dernier = liste[liste.length - 1];
      const dedans = dialogue.contains(document.activeElement);
      if (e.shiftKey && (!dedans || document.activeElement === premier)) { e.preventDefault(); dernier.focus(); }
      else if (!e.shiftKey && (!dedans || document.activeElement === dernier)) { e.preventDefault(); premier.focus(); }
    });
    // Un clic hors du dialogue ne doit pas laisser le focus derrière la modale.
    fond.addEventListener('focusout', (e) => { if (e.relatedTarget && !fond.contains(e.relatedTarget) && fond.isConnected) dialogue.querySelector('h2 + button, [data-fermer]')?.focus(); });
    const form = fond.querySelector('form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const zone = fond.querySelector('.erreurs');
      const bouton = form.querySelector('[type=submit]');
      bouton.disabled = true;
      try {
        const erreurs = (await valider(form)) || [];
        if (erreurs.length) { zone.hidden = false; zone.textContent = erreurs.join(' '); bouton.disabled = false; return; }
        fermer();
      } catch (err) {
        zone.hidden = false; zone.textContent = err && err.message ? err.message : 'Enregistrement impossible.'; bouton.disabled = false;
      }
    });
    // Premier champ réellement saisissable (un input caché ne prend pas le focus,
    // qui resterait alors derrière la modale), sinon le bouton Fermer.
    (focalisables(form).find((e) => e.matches('input, textarea, select')) || fond.querySelector('[data-fermer]')).focus();
    return fond;
  }

  // Champ de saisie de date au format attendu par Grist (Date : minuit UTC).
  const dateVersChamp = (sec) => (typeof sec === 'number' ? new Date(sec * 1000).toISOString().slice(0, 10) : '');
  const champVersDate = (v) => (v ? Date.parse(v + 'T00:00:00Z') / 1000 : null);
  const options = (liste, sel, vide) => [vide !== undefined ? html`<option value="">${vide}</option>` : '', ...liste.map((v) => html`<option value="${v}" ${v === sel ? 'selected' : ''}>${v}</option>`)];

  // Sélecteur d'acteurs : recherche plein texte et pastilles retirables.
  // items : [{ id, label, sous }]. La valeur est lue par lireSelecteur().
  function selecteur(nom, items, choisis, placeholder) {
    const sel = new Set(choisis || []);
    return html`<div class="selecteur" data-selecteur="${nom}" data-items="${JSON.stringify(items)}">
      <div class="pastilles">${items.filter((i) => sel.has(i.id)).map((i) => html`<span class="pastille" data-id="${i.id}">${i.label}<button type="button" aria-label="Retirer ${i.label}">×</button></span>`)}</div>
      <input type="search" placeholder="${placeholder || 'Rechercher…'}" autocomplete="off"><ul class="propositions" hidden></ul></div>`;
  }
  function activerSelecteurs(racineEl) {
    racineEl.querySelectorAll('[data-selecteur]').forEach((zone) => {
      const items = JSON.parse(zone.dataset.items || '[]');
      const entree = zone.querySelector('input');
      const liste = zone.querySelector('.propositions');
      const pastilles = zone.querySelector('.pastilles');
      const choisis = () => new Set([...pastilles.querySelectorAll('.pastille')].map((p) => Number(p.dataset.id)));
      const ajouter = (it) => {
        if (choisis().has(it.id)) return;
        const span = document.createElement('span');
        span.className = 'pastille'; span.dataset.id = it.id;
        span.textContent = it.label;
        const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'Retirer ' + it.label); b.textContent = '×';
        span.appendChild(b); pastilles.appendChild(span);
      };
      pastilles.addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') e.target.parentElement.remove(); });
      entree.addEventListener('input', () => {
        const q = entree.value;
        const deja = choisis();
        const res = q.trim() ? items.filter((i) => !deja.has(i.id) && Hub.contient(i.label + ' ' + (i.sous || ''), q)).slice(0, 8) : [];
        liste.innerHTML = res.map((i) => String(html`<li data-id="${i.id}">${i.label}${i.sous ? html` <small>${i.sous}</small>` : ''}</li>`)).join('');
        liste.hidden = !res.length;
      });
      liste.addEventListener('mousedown', (e) => {
        const li = e.target.closest('li');
        if (!li) return;
        e.preventDefault();
        ajouter(items.find((i) => i.id === Number(li.dataset.id)));
        entree.value = ''; liste.hidden = true; entree.focus();
      });
      entree.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !liste.hidden) { e.preventDefault(); const li = liste.querySelector('li'); if (li) li.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); }
      });
      entree.addEventListener('blur', () => setTimeout(() => { liste.hidden = true; }, 150));
    });
  }
  const lireSelecteur = (form, nom) => [...form.querySelectorAll(`[data-selecteur="${nom}"] .pastille`)].map((p) => Number(p.dataset.id));

  Hub.ui = {
    html, brut, icone, lien, vide, ariane, badge, badgeStatut, badgePriorite, badgeConfidentialite, classeStatut, etiquettes, avatar, logoStructure,
    section, kpi, kpiMontants, montant, toast, signature, focalisables, modale, dateVersChamp, champVersDate, options, selecteur, activerSelecteurs, lireSelecteur,
  };
})(typeof window !== 'undefined' ? window : globalThis);
