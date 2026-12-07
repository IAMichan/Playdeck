/* Registry: namespace, categorieën en het spelcontract.
   Elk spel roept App.register({...}) aan. Het contract staat in README.md. */
(function () {
  'use strict';
  const App = (window.App = window.App || {});
  App.games = [];
  App.byId = {};

  /** Categorieën. Een nieuwe categorie toevoegen = één regel hier + een kleur in css/app.css. */
  /* De sleutel (Logica, Puzzel, ...) is intern en blijft Nederlands; toon altijd App.catLabel(cat). */
  const T = App.T;
  App.CATS = {
    Logica: { color: 'var(--c-logica)', label: T('Logic', 'Logica') },
    Puzzel: { color: 'var(--c-puzzel)', label: T('Puzzle', 'Puzzel') },
    Woord: { color: 'var(--c-woord)', label: T('Words', 'Woord') },
    Arcade: { color: 'var(--c-arcade)', label: T('Arcade', 'Arcade') },
    Bord: { color: 'var(--c-bord)', label: T('Board', 'Bord') },
    Kaart: { color: 'var(--c-kaart)', label: T('Cards', 'Kaart') },
    Kennis: { color: 'var(--c-kennis)', label: T('Trivia', 'Kennis') },
  };
  App.catLabel = (c) => (App.CATS[c] ? App.CATS[c].label : c);

  const REQUIRED = { id: 'string', name: 'string', cat: 'string', desc: 'string', icon: 'string', mount: 'function' };
  const OPTIONAL = {
    help: 'string', css: 'string', tags: 'string', badge: 'string', order: 'number',
    bestLabel: 'function', // (records) => string|null, korte regel op de kaart
    featured: 'boolean', preview: 'function', // uitgelicht op het startscherm, met optionele illustratie
    score: 'object', // { unit: 'time'|'points'|'moves', better: 'min'|'max' } → duels, records, ranglijsten
    daily: 'boolean', // doet mee aan de dagelijkse uitdaging (vereist score en ctx.rng)
    duel: 'boolean', // false = geen duelcodes (standaard aan als score bestaat)
    players: 'object', // { min, max } spelers op één toestel (ctx.players)
    setup: 'boolean', // true = het spel kiest zelf spelers/tegenstander (anders toont de shell 'Samen spelen')
    online: 'boolean', // speelbaar via Dichtbij/Online (ctx.net), zie js/core/turnbased.js
    art: 'string', // geïllustreerde spelicoon, SVG-inhoud voor viewBox 0 0 48 48 (anders App.GAME_ART[id] of icon)
    levels: 'object', // { count, get(n) → { options, goal?, pass?, stars? }, worlds? }, zie js/core/levels.js
    achievements: 'object', // [{ id, name, desc, test(ev, stats) }] eigen prestaties
  };

  /** Controleert een spel tegen het contract. Geeft een lijst met fouten terug (leeg = in orde). */
  App.validateGame = function (g) {
    const errors = [];
    if (!g || typeof g !== 'object') return ['register() verwacht een object'];
    for (const [k, t] of Object.entries(REQUIRED)) if (typeof g[k] !== t) errors.push(`"${k}" ontbreekt of is geen ${t}`);
    for (const [k, t] of Object.entries(OPTIONAL)) if (g[k] != null && typeof g[k] !== t) errors.push(`"${k}" moet een ${t} zijn`);
    for (const k of Object.keys(g)) if (!(k in REQUIRED) && !(k in OPTIONAL)) errors.push(`onbekend veld "${k}"`);
    if (typeof g.id === 'string' && !/^[a-z0-9-]+$/.test(g.id)) errors.push('"id" mag alleen kleine letters, cijfers en - bevatten');
    if (g.cat && !App.CATS[g.cat]) errors.push(`onbekende categorie "${g.cat}" (kies uit ${Object.keys(App.CATS).join(', ')})`);
    if (g.id && App.byId[g.id]) errors.push(`id "${g.id}" is al geregistreerd`);
    if (g.score && (!['time', 'points', 'moves'].includes(g.score.unit) || !['min', 'max'].includes(g.score.better))) errors.push('"score" moet { unit: time|points|moves, better: min|max } zijn');
    if (g.daily && !g.score) errors.push('"daily" vereist "score"');
    if (g.players && !(g.players.min >= 1 && g.players.max >= g.players.min)) errors.push('"players" moet { min, max } zijn');
    return errors;
  };

  App.register = function (g) {
    const errors = App.validateGame(g);
    if (errors.length) {
      const msg = `[Playdeck] spel "${(g && g.id) || '?'}" niet geregistreerd:\n  - ` + errors.join('\n  - ');
      console.error(msg);
      App.registerErrors = (App.registerErrors || []).concat({ id: g && g.id, errors });
      return false;
    }
    App.games.push(g);
    App.byId[g.id] = g;
    return true;
  };

  /** Voegt de CSS van een spel één keer toe aan <head>, pas wanneer het spel opent. */
  const injected = new Set();
  App.injectCss = function (id, css) {
    if (!css || injected.has(id)) return;
    injected.add(id);
    const s = document.createElement('style');
    s.dataset.game = id;
    s.textContent = css;
    document.head.appendChild(s);
  };
})();
