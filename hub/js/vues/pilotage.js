// Espace « Indicateurs » (Pilotage) : chiffres pour le COPIL, calculés en
// direct sur les tables. Choix de la période, répartition par pilier P1/P2/P3,
// chaque chiffre ouvre la liste exacte qu'il compte, et le tableau se copie
// en texte tabulé (collable dans un tableur ou une diapositive). Lecture seule.
(function (racine) {
  const Hub = (racine.Hub = racine.Hub || {});
  const { html, section, kpi, badgeStatut, vide, lien, icone } = Hub.ui;
  Hub.vues = Hub.vues || {};

  function barres(entrees, opts) {
    const o = opts || {};
    const max = Math.max(1, ...entrees.map((e) => e.valeur));
    return html`<ul class="barres">${entrees.map((e) => html`<li><span class="barre-label">${o.badge ? badgeStatut(e.label) : e.label}</span>
      <span class="barre"><span style="width:${Math.round((e.valeur / max) * 100)}%"></span></span><span class="barre-valeur">${o.format ? o.format(e.valeur) : e.valeur}</span></li>`)}</ul>`;
  }
  // Histogramme de la période : l'année est lisible (sur le premier mois et
  // sur chaque janvier) ; au-delà de 12 barres, un libellé par trimestre.
  function histogramme(s, periode) {
    const max = Math.max(1, ...s.serie.map((x) => x.valeur));
    const mois = (cle, format) => new Intl.DateTimeFormat('fr-FR', { month: format, timeZone: 'UTC' }).format(new Date(cle + '-01T00:00:00Z'));
    const dense = s.serie.length > 12;
    return html`<div class="histogramme" role="img" aria-label="Interactions par ${s.pas === 'annee' ? 'année' : 'mois'}, ${periode.label} : ${s.serie.map((x) => `${s.pas === 'annee' ? x.cle : mois(x.cle, 'long') + ' ' + x.cle.slice(0, 4)} ${x.valeur}`).join(', ')}">
      ${s.serie.map((x, i) => {
        const annee = s.pas === 'annee' ? x.cle : x.cle.slice(0, 4);
        const m = s.pas === 'annee' ? 1 : Number(x.cle.slice(5));
        const repere = s.pas === 'annee' || i === 0 || m === 1;
        const libelle = s.pas === 'annee' ? x.cle : !dense || repere || (m - 1) % 3 === 0 ? mois(x.cle, 'short') : '';
        return html`<div class="colonne-h" title="${s.pas === 'annee' ? x.cle : mois(x.cle, 'long') + ' ' + annee} : ${x.valeur}"><span class="valeur">${x.valeur || ''}</span><span class="tige" style="height:${Math.round((x.valeur / max) * 100)}%"></span><span class="mois-h">${libelle}${s.pas === 'mois' && repere ? html`<b class="annee-h">${annee}</b>` : ''}</span></div>`;
      })}</div>`;
  }

  const NOMS_PILIERS = { P1: 'IA fondamentale', P2: 'IA, cybersécurité et défense', P3: 'IA, environnement et océan' };
  const nomPilier = (ctx, code) => {
    const t = ctx.db.lignes('thematiques').find((x) => x.Code === code && !x.Archive);
    return (t && (t.Nom_FR || t.Nom_EN)) || NOMS_PILIERS[code];
  };

  // Tous les chiffres de l'écran, avec les objets qu'ils comptent : la tuile
  // affiche items.length, sa liste rend items. Une seule source, donc pas d'écart.
  function calculer(ctx, cleP) {
    const M = Hub.metier;
    const P = M.periode(cleP, ctx.now);
    const parTheme = (id) => ctx.db.parId('thematiques', id);
    const nature = (p) => Hub.vues.outilsDossiers.natureDossier(ctx, p);
    const ops = ctx.db.lignes('opportunites').filter((o) => !o.Archive);
    const actives = ops.filter(M.opportuniteActive);
    const projetsActifs = ctx.db.lignes('projets').filter((p) => !p.Archive && M.projetActif(p));
    const taches = ctx.db.lignes('taches').filter((t) => !t.Archive);
    const g = M.grouperTaches(taches, ctx.now);
    const interactions = ctx.db.lignes('interactions').filter((i) => !i.Archive && M.dansPeriode(i.Date, P)).sort((a, b) => b.Date - a.Date);
    // Structures côté partenaire présentes dans au moins un échange de la période.
    const I = ctx.rel.index();
    const rencontres = new Map();
    interactions.forEach((i) => {
      const vues = new Set();
      (I.participantsParInteraction.get(i.id) || []).forEach((p) => {
        if (Hub.normaliser(p.Cote || '') === 'cluster') return;
        [p.Structure_representee, p.Structure].filter(Boolean).forEach((sid) => vues.add(sid));
      });
      vues.forEach((sid) => {
        const s = ctx.db.parId('structures', sid);
        if (!s || s.Archive) return;
        const x = rencontres.get(sid) || { structure: s, echanges: 0, dernier: null };
        x.echanges++; x.dernier = Math.max(x.dernier || 0, i.Date);
        rencontres.set(sid, x);
      });
    });
    const structures = [...rencontres.values()].sort((a, b) => b.echanges - a.echanges || Hub.comparerFr(a.structure.Nom, b.structure.Nom));
    const au = 'au ' + Hub.formatDate(ctx.now, { utc: false });
    const indicateurs = [
      { cle: 'interactions', groupe: 'periode', court: 'interactions', titre: 'Interactions', type: 'interactions', items: interactions,
        description: 'Échanges datés de la période (les rendez-vous à venir ne sont pas comptés).' },
      { cle: 'structures', groupe: 'periode', court: 'structures partenaires rencontrées', titre: 'Structures partenaires rencontrées', retour: 'Structures rencontrées', type: 'structures', items: structures,
        description: 'Structures présentes côté partenaire dans au moins un échange de la période.' },
      { cle: 'taches-realisees', groupe: 'periode', court: 'tâches réalisées', titre: 'Tâches réalisées', type: 'taches',
        items: taches.filter((t) => t.Statut === 'Réalisée' && M.dansPeriode(t.Date_realisation, P)), description: 'Tâches cochées comme réalisées pendant la période.' },
      { cle: 'opportunites-actives', groupe: 'etat', court: 'opportunités actives', titre: 'Opportunités actives', type: 'opportunites', items: actives,
        description: 'Opportunités au statut ni concrétisé, ni abandonné, ni clos.' },
      { cle: 'projets-actifs', groupe: 'etat', court: 'projets actifs', titre: 'Projets actifs', type: 'projets', items: projetsActifs,
        description: 'Projets validés, planifiés, en cours ou en attente.' },
      { cle: 'cifre', groupe: 'etat', court: 'CIFRE en cours', titre: 'CIFRE en cours', type: 'projets', items: projetsActifs.filter((p) => nature(p) === 'cifre'),
        description: 'Projets actifs de type CIFRE.' },
      { cle: 'chaires', groupe: 'etat', court: 'chaires en cours', titre: 'Chaires en cours', type: 'projets', items: projetsActifs.filter((p) => nature(p) === 'chaire'),
        description: 'Chaires actives.' },
      { cle: 'taches-ouvertes', groupe: 'etat', court: 'tâches ouvertes', titre: 'Tâches ouvertes', type: 'taches', items: taches.filter(M.tacheOuverte).sort(M.trierTaches),
        description: 'Tâches ni réalisées ni annulées.' },
      { cle: 'taches-retard', groupe: 'etat', court: 'tâches en retard', titre: 'Tâches en retard', type: 'taches', items: g.retard, ton: 'alerte',
        description: 'Tâches ouvertes dont l’échéance est dépassée.' },
    ].map((x) => ({ ...x, quand: x.groupe === 'periode' ? P.label : au }));
    // Pilier d'une interaction : le sien, sinon celui des dossiers qu'elle concerne.
    const piliersInteraction = (i) => {
      const propres = M.piliers(i.Thematiques, parTheme);
      if (propres.length) return propres;
      const dossiers = [...(i.Opportunites || []).map((id) => ctx.db.parId('opportunites', id)), ...(i.Projets || []).map((id) => ctx.db.parId('projets', id))];
      return M.piliers(dossiers.flatMap((d) => (d && d.Thematiques) || []), parTheme);
    };
    const parCle = Object.fromEntries(indicateurs.map((x) => [x.cle, x]));
    const colonnes = [
      { cle: 'opportunites-actives', label: 'Opportunités actives', rep: M.repartitionPiliers(actives, (o) => M.piliers(o.Thematiques, parTheme)) },
      { cle: 'projets-actifs', label: 'Projets actifs', rep: M.repartitionPiliers(projetsActifs, (p) => M.piliers(p.Thematiques, parTheme)) },
      { cle: 'interactions', label: `Interactions · ${P.label}`, rep: M.repartitionPiliers(interactions, piliersInteraction) },
    ].map((c) => ({ ...c, type: parCle[c.cle].type, quand: parCle[c.cle].quand }));
    const lignes = [...M.CODES_PILIERS.map((c) => ({ cle: c, label: `${c} · ${nomPilier(ctx, c)}` })), { cle: 'sans', label: 'Sans pilier' }];
    return { periode: P, au, indicateurs, parCle, actives, colonnes, lignes, interactions };
  }

  // Liste derrière un chiffre : « interactions », ou « interactions.P2 » pour une case du tableau des piliers.
  function liste(calc, cle) {
    if (calc.parCle[cle]) return calc.parCle[cle];
    const [col, ligne] = cle.split('.');
    const c = calc.colonnes.find((x) => x.cle === col);
    const l = calc.lignes.find((x) => x.cle === ligne);
    if (!c || !l) return null;
    // Libellé du bouton Retour : « P2 · opportunités », jamais tronqué.
    const retour = `${l.cle === 'sans' ? 'Sans pilier' : l.cle} · ${c.label.split(' · ')[0].split(' ')[0].toLowerCase()}`;
    return { cle, titre: `${c.label.split(' · ')[0]} · ${l.label}`, retour, type: c.type, items: c.rep[l.cle], quand: c.quand,
      description: l.cle === 'sans' ? 'Aucun pilier renseigné (ni axe rattaché à un pilier).' : `Rattachées au pilier ${l.cle} par leurs piliers et axes${col === 'interactions' ? ' (ou par ceux de leurs dossiers)' : ''}. Un élément sur plusieurs piliers figure dans chacun.` };
  }
  const routeListe = (calc, cle) => `pilotage/liste/${cle}/${calc.periode.cle}`;

  // Texte tabulé : une ligne par indicateur (libellé, valeur, période, date de
  // calcul), puis le tableau des piliers. Collé dans un tableur, chaque valeur
  // tombe dans sa cellule.
  function texteTableau(ctx, calc) {
    const P = calc.periode;
    const bornes = P.debut === null ? `jusqu’au ${Hub.formatDate(P.fin, { utc: false })}` : `du ${Hub.formatDate(P.debut, { utc: false })} au ${Hub.formatDate(P.fin, { utc: false })}`;
    const calcule = Hub.formatDate(ctx.now, { heure: true });
    const { total, nonEstimes } = Hub.metier.totalMontants(calc.actives);
    const propre = (v) => String(v).replace(/[\t\r\n]+/g, ' ');
    const lignes = [
      ['Indicateurs SequoIA Hub'], ['Période', `${P.label} (${bornes})`], ['Calculé le', calcule], [],
      ['Indicateur', 'Valeur', 'Période', 'Calculé le'],
      ...calc.indicateurs.map((x) => [x.titre, x.items.length, x.quand, calcule]),
      [`Montant estimé en cours (€)${nonEstimes ? ` hors ${nonEstimes} non estimé${nonEstimes > 1 ? 's' : ''}` : ''}`, total, calc.au, calcule],
      [],
      ['Pilier', ...calc.colonnes.map((c) => c.label)],
      ...calc.lignes.map((l) => [l.label, ...calc.colonnes.map((c) => c.rep[l.cle].length)]),
      ['Total (éléments distincts)', ...calc.colonnes.map((c) => c.rep.total)],
    ];
    return lignes.map((l) => l.map(propre).join('\t')).join('\n');
  }

  function tableauPiliers(calc) {
    const cellule = (c, l) => {
      const n = c.rep[l.cle].length;
      return html`<td class="num">${n ? lien(routeListe(calc, `${c.cle}.${l.cle}`), String(n)) : '0'}</td>`;
    };
    const multi = calc.colonnes.reduce((n, c) => n + c.rep.multi, 0);
    return html`<div class="ind-piliers-scroll"><table class="tableau ind-piliers"><thead><tr><th scope="col">Pilier</th>${calc.colonnes.map((c) => html`<th scope="col" class="num">${c.label}</th>`)}</tr></thead><tbody>
      ${calc.lignes.map((l) => html`<tr><th scope="row">${l.cle === 'sans' ? html`<span class="ind-sans">${l.label}</span>` : html`<span class="chip pilier-${l.cle}">${l.cle}</span> ${l.label.split(' · ')[1]}`}</th>${calc.colonnes.map((c) => cellule(c, l))}</tr>`)}
      </tbody><tfoot><tr><th scope="row">Total (éléments distincts)</th>${calc.colonnes.map((c) => html`<td class="num">${c.rep.total ? lien(routeListe(calc, c.cle), String(c.rep.total)) : '0'}</td>`)}</tr></tfoot></table></div>
      <p class="aide">Un élément rattaché à plusieurs piliers compte dans chacun${multi ? ` (${multi} cas)` : ''} : la somme des piliers peut dépasser le total. Pilier d’une interaction : le sien, sinon celui de ses dossiers.</p>`;
  }

  function vueListe(ctx, params) {
    const calc = calculer(ctx, params[2]);
    const l = liste(calc, params[1] || '');
    const etapes = [['activites', 'Pilotage'], ['pilotage', 'Indicateurs']];
    if (!l) return html`${Hub.ui.ariane(etapes, 'Liste introuvable')}${vide('Cet indicateur n’existe pas.')}`;
    return Hub.vues.outilsListes.pageListe(ctx, { etapes, cle: l.cle, liste: { ...l, description: html`${l.description} <strong>${l.quand === calc.periode.label ? `Période : ${l.quand}` : `État ${l.quand}`}.</strong>` } });
  }

  Hub.vues.pilotage = {
    id: 'pilotage', titre: 'Indicateurs', icone: 'graphe',
    rendre(ctx, params, etat) {
      if (params && params[0] === 'liste') return vueListe(ctx, params);
      const e = etat || {};
      const calc = calculer(ctx, e.periode);
      const P = calc.periode;
      const ind = Hub.metier.indicateurs({ opportunites: ctx.db.lignes('opportunites'), interactions: ctx.db.lignes('interactions'), taches: ctx.db.lignes('taches'), projets: ctx.db.lignes('projets') }, ctx.now);
      const ordre = Hub.schema.ETAPES_OPPORTUNITE.map((x) => x.statut);
      const statuts = Object.entries(ind.opportunites.parStatut).map(([label, valeur]) => ({ label: label === '(non renseigné)' ? '' : label, valeur }))
        .sort((a, b) => (ordre.indexOf(a.label) + 1 || 0) - (ordre.indexOf(b.label) + 1 || 0));
      const montants = {};
      ctx.db.lignes('opportunites').forEach((o) => { const v = Hub.metier.montantEstime(o); if (v !== null) montants[o.Statut || ''] = (montants[o.Statut || ''] || 0) + v; });
      const parType = Object.entries(Hub.metier.compter(calc.interactions, 'Type')).map(([label, valeur]) => ({ label, valeur })).sort((a, b) => b.valeur - a.valeur);
      const parSM = {};
      calc.interactions.forEach((i) => { const l = i.Sous_mission ? ctx.rel.libelle('missions', i.Sous_mission) : 'Sans sous-mission'; parSM[l] = (parSM[l] || 0) + 1; });
      const bornes = P.debut === null ? `jusqu’au ${Hub.formatDate(P.fin, { utc: false })}` : `du ${Hub.formatDate(P.debut, { utc: false })} au ${Hub.formatDate(P.fin, { utc: false })}`;
      const tuile = (x) => kpi(x.items.length, x.court, { ton: x.ton && x.items.length ? x.ton : '', route: routeListe(calc, x.cle) });
      return html`
        <div class="ind-barre" data-titre-vue="Indicateurs">
          <div class="segments" role="group" aria-label="Période">${Hub.metier.PERIODES.map((x) => html`<button type="button" class="segment ${x.cle === P.cle ? 'actif' : ''}" data-etat-periode="${x.cle}" aria-pressed="${String(x.cle === P.cle)}">${x.label}</button>`)}</div>
          <button type="button" class="btn" data-copier-indicateurs>${icone('coche', 16)} Copier le tableau</button>
        </div>
        <h3 class="ind-groupe">Sur la période · ${P.label} <small>${bornes}</small></h3>
        <div class="kpis ind-kpis">${calc.indicateurs.filter((x) => x.groupe === 'periode').map(tuile)}</div>
        <h3 class="ind-groupe">En cours <small>${calc.au}</small></h3>
        <div class="kpis ind-kpis">${calc.indicateurs.filter((x) => x.groupe === 'etat').slice(0, 1).map(tuile)}${Hub.ui.kpiMontants(calc.actives, 'montant estimé en cours', { route: routeListe(calc, 'opportunites-actives') })}${calc.indicateurs.filter((x) => x.groupe === 'etat').slice(1).map(tuile)}</div>
        <div class="copie-repli" hidden><p class="aide" role="status"></p><textarea readonly rows="8" aria-label="Tableau des indicateurs en texte tabulé"></textarea></div>
        ${section('Répartition par pilier', tableauPiliers(calc), { classe: 'ind-bloc-piliers' })}
        <div class="grille-2">
          ${section(`Interactions par ${P.cle === 'tout' && calc.interactions.length && Hub.metier.seriePeriode(calc.interactions.map((i) => i.Date), P).pas === 'annee' ? 'année' : 'mois'} · ${P.label}`, histogramme(Hub.metier.seriePeriode(calc.interactions.map((i) => i.Date), P), P))}
          ${section('Opportunités par statut', statuts.length ? barres(statuts, { badge: true }) : vide('Aucune opportunité.'))}
          ${section('Montant estimé par statut', Object.keys(montants).length ? barres(Object.entries(montants).map(([label, valeur]) => ({ label, valeur })).sort((a, b) => b.valeur - a.valeur), { badge: true, format: (v) => Hub.formatMontant(v) }) : vide('Aucun montant.'))}
          ${section(`Interactions par type · ${P.label}`, parType.length ? barres(parType) : vide('Aucune interaction sur la période.'))}
          ${section(`Activité par sous-mission · ${P.label}`, Object.keys(parSM).length ? barres(Object.entries(parSM).map(([label, valeur]) => ({ label, valeur })).sort((a, b) => b.valeur - a.valeur)) : vide('Aucune activité sur la période.'))}
        </div>
        <p class="meta">Indicateurs calculés en direct sur les tables du Hub. Chaque chiffre ouvre la liste qu’il compte.</p>`;
    },
    apres(el, ctx, params, etat) {
      const bouton = el.querySelector('[data-copier-indicateurs]');
      if (!bouton) return;
      bouton.addEventListener('click', async () => {
        const texte = texteTableau(ctx, calculer(ctx, (etat || {}).periode));
        const repli = el.querySelector('.copie-repli');
        try {
          if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('presse-papiers indisponible');
          await navigator.clipboard.writeText(texte);
          repli.hidden = true;
          Hub.ui.toast('Tableau copié : collez-le dans un tableur ou une diapositive ✓');
        } catch (err) {
          // Dans l'iframe Grist, l'accès au presse-papiers peut être refusé : on
          // affiche le texte, sélectionné, pour une copie manuelle (jamais d'échec muet).
          const zone = repli.querySelector('textarea');
          zone.value = texte;
          repli.hidden = false;
          zone.focus(); zone.select();
          let copie = false;
          try { copie = document.execCommand && document.execCommand('copy'); } catch (e) { copie = false; }
          repli.querySelector('p').textContent = copie ? 'Tableau copié. Le texte reste affiché ci-dessous.'
            : 'Copie automatique refusée par le navigateur : le tableau est sélectionné ci-dessous, faites Ctrl+C (⌘+C sur Mac).';
          Hub.ui.toast(copie ? 'Tableau copié ✓' : 'Copie automatique impossible : texte sélectionné ci-dessous.', !copie);
        }
      });
    },
  };
  Hub.vues.outilsIndicateurs = { calculer, liste, texteTableau, routeListe };
})(typeof window !== 'undefined' ? window : globalThis);
