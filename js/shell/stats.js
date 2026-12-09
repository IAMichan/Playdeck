/* Statistics per game: #/stats (every game you played) and #/stats/<id> (one game). Loaded on demand (S.screens.stats in
   js/shell/assist.js loads this file), so it costs nothing at startup; the service worker still caches it for offline.
   Numbers come from App.history (js/core/history.js): played, won, win rate, best/average/median score, win streaks,
   a breakdown per difficulty or mode, and your recent results as a small chart with a table for screen readers.
   Opened from a game's settings (gear) and from the profile. */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const T = App.T;
  const PR = App.progress;
  const NS = 'http://www.w3.org/2000/svg';
  /* ---------- labels ---------- */
  const VAL = { easy: T('Easy', 'Makkelijk'), normal: T('Normal', 'Normaal'), medium: T('Normal', 'Normaal'), hard: T('Hard', 'Moeilijk'), expert: 'Expert', std: T('Standard', 'Standaard'), mini: 'Mini', race: T('Time race', 'Tijdrace') };
  const KEEP = ['level', 'lvl', 'size', 'n', 'var', 'mode', 'kind', 'shape', 'len', 'ai', 'draw', 'goal'];
  /** "level=hard&size=9" → "Hard · 9×9"; empty → Standard. Only the options that tell rounds apart for a player. */
  function optLabel(k) {
    if (!k) return T('Standard', 'Standaard');
    const parts = k.split('&').map((x) => x.split('=')).filter(([name]) => KEEP.includes(name));
    const out = parts.map(([name, v]) => {
      if (VAL[v]) return VAL[v];
      if ((name === 'size' || name === 'n') && /^\d+$/.test(v) && +v > 4 && +v < 40) return v + '×' + v;
      if (name === 'lvl' && /^\d+$/.test(v)) return T('Level ', 'Niveau ') + v;
      return v.charAt(0).toUpperCase() + v.slice(1);
    });
    return out.join(' · ') || T('Standard', 'Standaard');
  }
  const MODE = () => ({ daily: T('Daily challenge', 'Dagelijkse uitdaging'), level: 'Levels', duel: 'Duels', zen: 'Zen', local: T('Together', 'Samen'), nearby: T('Nearby', 'Dichtbij'), online: 'Online', async: T('At your pace', 'Op je gemak'), custom: T('Made by players', 'Gemaakt door spelers'), race: 'Race' });
  /** The group a round belongs to in the breakdown: its mode when that is special, otherwise its difficulty. */
  const groupOf = (e) => (e.m && e.m !== 'solo' ? 'm:' + e.m : 'o:' + (e.o || ''));
  const groupLabel = (g) => (g.startsWith('m:') ? MODE()[g.slice(2)] || g.slice(2) : optLabel(g.slice(2)));

  /* ---------- numbers ---------- */
  const better = (game) => (game && game.score && game.score.better === 'max' ? 1 : -1);
  function median(a) {
    if (!a.length) return null;
    const s = a.slice().sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  /** Best record from before the history (records per option combination, js/shell/results.js). */
  function bestRecord(game) {
    if (!game || !game.score) return null;
    const pre = App.profile.key('g:' + game.id + ':rec:');
    let best = null;
    App.store.keys(pre).forEach((k) => {
      const v = App.store.get(k, null);
      if (typeof v === 'number' && (best == null || (better(game) > 0 ? v > best : v < best))) best = v;
    });
    return best;
  }

  /** Everything the statistics screen shows for one game. */
  function stats(id) {
    const game = App.byId[id];
    const rounds = App.history.list(id);
    const st = App.progress.stats(), pg = st.perGame[id] || { played: 0, wins: 0 };
    const played = Math.max(pg.played, rounds.length), wins = Math.max(pg.wins, rounds.filter((e) => e.w).length);
    const ranked = rounds.filter((e) => !e.z);
    const scores = game && game.score ? ranked.filter((e) => e.w && e.s != null).map((e) => e.s) : [];
    const dir = better(game);
    let best = scores.length ? scores.reduce((a, b) => (dir > 0 ? Math.max(a, b) : Math.min(a, b))) : null;
    const rec = bestRecord(game);
    if (rec != null && (best == null || (dir > 0 ? rec > best : rec < best))) best = rec;
    // win streaks over the history, oldest first (zen rounds do not break or extend a streak)
    let cur = 0, top = 0;
    ranked.forEach((e) => { cur = e.w ? cur + 1 : 0; top = Math.max(top, cur); });
    const groups = {};
    rounds.forEach((e) => {
      const g = groupOf(e), x = (groups[g] = groups[g] || { key: g, label: groupLabel(g), played: 0, wins: 0, best: null, scores: [] });
      x.played++; if (e.w) x.wins++;
      if (e.w && e.s != null && !e.z) { x.scores.push(e.s); x.best = x.best == null ? e.s : dir > 0 ? Math.max(x.best, e.s) : Math.min(x.best, e.s); }
    });
    const breakdown = Object.values(groups).map((g) => Object.assign(g, { avg: g.scores.length ? g.scores.reduce((a, b) => a + b, 0) / g.scores.length : null })).sort((a, b) => b.played - a.played);
    return {
      game, played, wins, rate: played ? wins / played : 0, hints: rounds.reduce((n, e) => n + (e.h || 0), 0),
      best, avg: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null, median: median(scores),
      streak: cur, bestStreak: top, zen: rounds.filter((e) => e.z).length,
      recent: rounds.slice(-30), rounds, breakdown, tracked: rounds.length, before: Math.max(0, played - rounds.length),
    };
  }

  /** Games this profile has played, most played first. */
  function games() {
    const st = App.progress.stats();
    return App.games.map((g) => ({ game: g, played: Math.max((st.perGame[g.id] || {}).played || 0, App.history.list(g.id).length) })).filter((x) => x.played > 0).sort((a, b) => b.played - a.played);
  }

  Object.assign(App.history, { stats, games, optLabel, groupLabel });
  const CSS = `
    .st-tiles .stat.hl { background: color-mix(in srgb, var(--hi, #F2C641) 26%, var(--surface)); }
    .st-fig { margin: 0; padding: 12px 12px 8px; border-radius: var(--r-md); border: 2px solid var(--edge); box-shadow: var(--toy); background: var(--surface); }
    .st-fig figcaption { color: var(--muted); font-size: 12px; margin-top: 4px; }
    .st-chart { display: block; width: 100%; height: auto; overflow: visible; }
    .st-base { stroke: var(--line); stroke-width: 1; }
    .st-line { fill: none; stroke: var(--c); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .st-dot { fill: var(--c); stroke: var(--surface); stroke-width: 2; }
    .st-pt.best .st-dot { fill: var(--hi, #F2C641); stroke: var(--edge); }
    .st-hit { fill: transparent; }
    .st-pt:hover .st-dot { r: 6; }
    .st-ax { fill: var(--muted); font: 600 10px var(--round); }
    .st-win { fill: var(--ok); }
    .st-loss { fill: var(--surface-3); stroke: var(--line-2, var(--line)); stroke-width: 1; }
    .st-table { margin-top: 10px; }
    .st-table summary { cursor: pointer; font: 750 13.5px var(--round); color: var(--ink-2); padding: 4px 0; }
    .st-table table, .st-break { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
    .st-table th, .st-table td, .st-break th, .st-break td { text-align: left; padding: 7px 6px; border-bottom: 1px dashed var(--line); }
    .st-table thead th, .st-break thead th { color: var(--muted); font-weight: 650; font-size: 12px; }
    .st-break { background: var(--surface); border: 2px solid var(--edge); border-radius: var(--r-md); box-shadow: var(--toy); border-collapse: separate; border-spacing: 0; overflow: hidden; }
    .st-break tbody tr:last-child > * { border-bottom: 0; }
    .st-break tbody th { font-weight: 700; }
    .st-list { margin-top: 4px; }
    .st-all { margin-top: 10px; }
  `;

  /* SVG for the charts. Only these attributes (no event handlers or links), and values as text: the scores and dates
     in them come from stored data. */
  const SV_ATTRS = new Set(['viewBox', 'class', 'role', 'aria-label', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'width', 'height', 'd', 'style', 'text-anchor']);
  /* Literal tag names, so it is plain that a chart never makes a script element. */
  const svEl = (tag) => {
    switch (tag) {
      case 'svg': return document.createElementNS(NS, 'svg');
      case 'g': return document.createElementNS(NS, 'g');
      case 'line': return document.createElementNS(NS, 'line');
      case 'path': return document.createElementNS(NS, 'path');
      case 'circle': return document.createElementNS(NS, 'circle');
      case 'rect': return document.createElementNS(NS, 'rect');
      default: throw new Error('stats: unknown SVG tag ' + tag);
    }
  };
  const svAttrs = (el, attrs) => { for (const k in attrs) if (attrs[k] != null && SV_ATTRS.has(k)) el.setAttribute(k, String(attrs[k])); return el; };
  /** Shapes and groups: element children only, never text. */
  const sv = (tag, attrs, ...kids) => {
    const el = svAttrs(svEl(tag), attrs);
    for (const c of kids) {
      if (!(c instanceof Node)) continue;
      el.appendChild(c);
      if (svTexts.has(c)) c.textContent = svTexts.get(c);
    }
    return el;
  };
  /* Text in a chart (a label, or a tooltip title) is always plain text: the element goes in empty and gets its text
     as textContent once it is in place (see sv). */
  const svTexts = new WeakMap();
  const svText = (attrs, text) => { const el = svAttrs(document.createElementNS(NS, 'text'), attrs); svTexts.set(el, String(text)); return el; };
  const svTitle = (text) => { const el = document.createElementNS(NS, 'title'); svTexts.set(el, String(text)); return el; };
  const tile = (label, value, cls) => h('div', { class: 'stat' + (cls ? ' ' + cls : '') }, h('span', null, label), h('b', null, value));
  const pct = (x) => Math.round(x * 100) + '%';
  const when = (t) => new Date(t * 1000).toLocaleDateString(App.locale, { day: 'numeric', month: 'short' });
  const fmt = (game, v) => (v == null ? '–' : PR.formatScore(game, game.score && game.score.unit !== 'points' ? Math.round(v) : Math.round(v * 10) / 10));
  const result = (game, e) => (e.z ? T('Zen · ', 'Zen · ') : '') + (e.w ? T('Won', 'Gewonnen') : T('Not won', 'Niet gewonnen')) + (e.w && e.s != null && game.score ? ' · ' + fmt(game, e.s) : '');

  /** Recent scores as a line (games with a score) or recent results as a row of blocks (win or not). */
  function chart(st) {
    const game = st.game, pts = st.recent.filter((e) => e.w && e.s != null && !e.z);
    const W = 320, H = 120, padL = 8, padR = 8, padT = 14, padB = 18;
    if (game.score && pts.length >= 2) {
      const vals = pts.map((e) => e.s), lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
      const x = (i) => padL + (i * (W - padL - padR)) / (pts.length - 1);
      // better is always up: for times and moves (lower is better) the axis is turned around
      const up = game.score.better === 'max';
      const y = (v) => padT + (H - padT - padB) * (up ? (hi - v) / span : (v - lo) / span);
      const line = pts.map((e, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(e.s).toFixed(1)).join(' ');
      const best = st.best;
      const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'st-chart', role: 'img', 'aria-label': T(`Your last ${pts.length} scores, from ${fmt(game, vals[0])} to ${fmt(game, vals[vals.length - 1])}. Higher on the chart is better.`, `Je laatste ${pts.length} scores, van ${fmt(game, vals[0])} tot ${fmt(game, vals[vals.length - 1])}. Hoger in de grafiek is beter.`) },
        sv('line', { x1: padL, x2: W - padR, y1: H - padB + 4, y2: H - padB + 4, class: 'st-base' }),
        sv('path', { d: line, class: 'st-line', style: '--c:' + App.CATS[game.cat].color }),
        ...pts.map((e, i) => sv('g', { class: 'st-pt' + (best != null && e.s === best ? ' best' : '') },
          sv('circle', { cx: x(i), cy: y(e.s), r: 12, class: 'st-hit' }, svTitle(when(e.t) + ': ' + fmt(game, e.s))),
          sv('circle', { cx: x(i), cy: y(e.s), r: 4.5, class: 'st-dot', style: '--c:' + App.CATS[game.cat].color }))),
        svText({ x: padL, y: H - 2, class: 'st-ax' }, when(pts[0].t)),
        svText({ x: W - padR, y: H - 2, class: 'st-ax', 'text-anchor': 'end' }, when(pts[pts.length - 1].t)));
      return h('figure', { class: 'st-fig' }, svg, h('figcaption', null, T('Your recent winning scores · higher is better', 'Je recente winnende scores · hoger is beter')));
    }
    if (!st.recent.length) return null;
    const n = st.recent.length, bw = Math.min(16, (W - padL - padR) / n - 2);
    const svg = sv('svg', { viewBox: `0 0 ${W} 40`, class: 'st-chart st-strip', role: 'img', 'aria-label': T(`Last ${n} rounds: ${st.recent.filter((e) => e.w).length} won.`, `Laatste ${n} potjes: ${st.recent.filter((e) => e.w).length} gewonnen.`) },
      ...st.recent.map((e, i) => sv('rect', { x: padL + i * (bw + 2), y: e.w ? 6 : 18, width: bw, height: e.w ? 28 : 16, rx: 3, class: e.w ? 'st-win' : 'st-loss' }, svTitle(when(e.t) + ': ' + result(game, e)))));
    return h('figure', { class: 'st-fig' }, svg, h('figcaption', null, T('Your recent rounds · tall = won', 'Je recente potjes · hoog = gewonnen')));
  }

  /** The same recent rounds as a table: the chart's text alternative and for anyone who wants the numbers. */
  function table(st) {
    if (!st.recent.length) return null;
    return h('details', { class: 'st-table' }, h('summary', null, T('Recent rounds as a table', 'Recente potjes als tabel')),
      h('table', null,
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, T('Date', 'Datum')), h('th', { scope: 'col' }, T('Played as', 'Gespeeld als')), h('th', { scope: 'col' }, T('Result', 'Uitslag')), h('th', { scope: 'col' }, 'Hints'))),
        h('tbody', null, st.recent.slice().reverse().map((e) => h('tr', null, h('td', null, when(e.t)), h('td', null, App.history.groupLabel(e.m && e.m !== 'solo' ? 'm:' + e.m : 'o:' + (e.o || ''))), h('td', null, result(st.game, e)), h('td', null, String(e.h || 0)))))));
  }

  function breakdown(st) {
    if (st.breakdown.length < 1) return null;
    const sc = !!st.game.score;
    return h('table', { class: 'st-break' },
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, T('Played as', 'Gespeeld als')), h('th', { scope: 'col' }, T('Rounds', 'Potjes')), h('th', { scope: 'col' }, T('Won', 'Gewonnen')), sc ? h('th', { scope: 'col' }, T('Best', 'Beste')) : null, sc ? h('th', { scope: 'col' }, T('Average', 'Gemiddeld')) : null)),
      h('tbody', null, st.breakdown.map((g) => h('tr', null, h('th', { scope: 'row' }, g.label), h('td', null, g.played), h('td', null, g.wins + ' (' + pct(g.wins / g.played) + ')'), sc ? h('td', null, fmt(st.game, g.best)) : null, sc ? h('td', null, fmt(st.game, g.avg)) : null))));
  }

  const section = (title, ...kids) => h('section', { class: 'pg-sec' }, title ? h('h2', { class: 'pg-h' }, title) : null, ...kids);

  S.screens = S.screens || {};
  S.screens.stats = function (root, id) {
    App.injectCss('stats-screen', CSS);
    const game = id && App.byId[id];
    if (!game) {
      const list = App.history.games();
      return S.page(root, T('Statistics', 'Statistieken'), T('Per game', 'Per spel'), [
        list.length ? h('div', { class: 'ach-rows st-list' }, list.map(({ game: g, played }) => h('button', { class: 'ach-row', onclick: () => S.go('#/stats/' + g.id) },
          S.gameIcon(g), h('div', { class: 'ach-row-main' }, h('b', null, g.name)), h('small', null, played + '×'), icon('arrowR'))))
          : S.placeholder({ big: true, art: 'chart', color: '#7B5CC8', title: T('No statistics yet', 'Nog geen statistieken'), text: T('Play a game and its statistics appear here.', 'Speel een spel en de statistieken verschijnen hier.'),
            actions: h('button', { class: 'btn primary', onclick: () => S.go('#/') }, icon('play'), T('Pick a game', 'Kies een spel')) }),
      ], { back: () => S.go('#/profile') });
    }
    const st = App.history.stats(game.id), sc = !!game.score;
    S.page(root, game.name, T('Statistics', 'Statistieken'), [
      h('div', { class: 'pf-stats st-tiles' },
        tile(T('Played', 'Gespeeld'), st.played), tile(T('Won', 'Gewonnen'), st.wins), tile(T('Win rate', 'Winst'), pct(st.rate)),
        sc ? tile(T('Best', 'Beste'), fmt(game, st.best), 'hl') : null, sc ? tile(T('Average', 'Gemiddeld'), fmt(game, st.avg)) : null, sc ? tile(T('Median', 'Mediaan'), fmt(game, st.median)) : null,
        tile(T('Win streak', 'Winstreeks'), st.streak), tile(T('Best streak', 'Beste reeks'), st.bestStreak), tile('Hints', st.hints)),
      st.played ? null : S.placeholder({ art: 'chart', color: '#7B5CC8', text: T('No rounds yet. Play one and come back.', 'Nog geen potjes. Speel er een en kom terug.') }),
      st.recent.length ? section(T('Recent results', 'Recente uitslagen'), chart(st), table(st)) : null,
      st.breakdown.length ? section(T('Per difficulty and mode', 'Per niveau en modus'), breakdown(st)) : null,
      h('p', { class: 'pg-note' }, T(`The chart and breakdown use your last ${App.history.LIMIT} rounds of this game` + (st.before ? `; ${st.before} earlier rounds count in the totals.` : '.') + (st.zen ? ` Zen rounds (${st.zen}) count as played, not for scores or streaks.` : ''),
        `De grafiek en verdeling gebruiken je laatste ${App.history.LIMIT} potjes van dit spel` + (st.before ? `; ${st.before} eerdere potjes tellen mee in de totalen.` : '.') + (st.zen ? ` Zen-potjes (${st.zen}) tellen als gespeeld, niet voor scores of reeksen.` : ''))),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => S.go('#/' + game.id) }, icon('play'), T('Play ', 'Speel ') + game.name)),
    ], { back: () => S.go(S.statsBack || '#/' + game.id) });
    S.statsBack = null;
  };
})(window.App);
