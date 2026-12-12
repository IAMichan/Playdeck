/* Merge: slide the whole board, equal orbs melt into one of double the value.
   Spawns come from a stream drawn from the seed: spawn k always uses the k-th pair of draws,
   so the same seed and the same moves give the same orbs (daily, duels, levels), and an undo
   in solo play replays the same spawn instead of rerolling it. */
(function (App) {
  'use strict';
  const T = App.T;
  const SLIDE = 120; // ms, the default of the glide feel setting (the CSS reads it from --mt-slide)
  /* Sandbox values (docs/game-contract.md); the board size stays an option. The spawn values are read with every move,
     glide is a feel setting: only how fast the orbs slide on screen. */
  const TUNE = [
    { key: 'p4', name: T('Chance of a 4', 'Kans op een 4'), desc: T('How often a new orb is a 4 instead of a 2.', 'Hoe vaak een nieuwe bol een 4 is in plaats van een 2.'), min: 0, max: 1, step: 0.05, def: 0.1, fmt: (v) => Math.round(v * 100) + '%' },
    { key: 'spawn', name: T('New orbs', 'Nieuwe bollen'), desc: T('How many orbs appear after every move.', 'Hoeveel bollen er na elke zet verschijnen.'), min: 1, max: 3, step: 1, def: 1 },
    { key: 'start', name: T('Starting orbs', 'Startbollen'), min: 1, max: 6, step: 1, def: 2, restart: true },
    { key: 'glide', name: T('Slide speed', 'Schuiftijd'), desc: T('How long the orbs take to slide on screen.', 'Hoe lang de bollen over het scherm schuiven.'), min: 0, max: 300, step: 10, def: SLIDE, feel: true, fmt: (v) => v + ' ms' },
  ];

  /** Slides one line (values, index 0 = the edge we slide towards). Returns { out, gained, moves: [[from, to, merged]] }. */
  function slideLine(line) {
    const out = line.map(() => 0), moves = [];
    let gained = 0, w = 0, last = -1;
    for (let i = 0; i < line.length; i++) {
      const v = line[i];
      if (!v) continue;
      if (last >= 0 && out[last] === v && moves[moves.length - 1].mergeable) {
        out[last] = v * 2; gained += v * 2;
        moves[moves.length - 1].mergeable = false;
        moves.push({ from: i, to: last, merged: true });
      } else {
        out[w] = v;
        moves.push({ from: i, to: w, merged: false, mergeable: true });
        last = w; w++;
      }
    }
    return { out, gained, moves };
  }
  /** Cell indexes of line i for a direction, starting at the edge the tiles move towards. */
  function lineCells(n, dir, i) {
    const a = [];
    for (let k = 0; k < n; k++) {
      if (dir === 'left') a.push(i * n + k);
      else if (dir === 'right') a.push(i * n + (n - 1 - k));
      else if (dir === 'up') a.push(k * n + i);
      else a.push((n - 1 - k) * n + i);
    }
    return a;
  }
  /** Pure move on a flat grid of values. Returns { grid, gained, moved, steps: [{ from, to, merged }] } (cell indexes). */
  function move(grid, n, dir) {
    const next = grid.slice(), steps = [];
    let gained = 0, moved = false;
    for (let i = 0; i < n; i++) {
      const cells = lineCells(n, dir, i);
      const r = slideLine(cells.map((c) => grid[c]));
      cells.forEach((c, k) => { next[c] = r.out[k]; if (r.out[k] !== grid[c]) moved = true; });
      gained += r.gained;
      r.moves.forEach((m) => steps.push({ from: cells[m.from], to: cells[m.to], merged: m.merged }));
    }
    return { grid: next, gained, moved, steps };
  }
  const canMove = (grid, n) => ['left', 'right', 'up', 'down'].some((d) => move(grid, n, d).moved);
  App.mergeTilesRules = { slideLine, move, canMove };

  /* Levels: reach a target orb; stars for doing it in few moves. */
  const LEVELS = [];
  [[4, 32], [4, 64], [4, 64], [4, 128], [4, 128], [4, 128], [4, 256], [4, 256], [4, 256], [4, 512], [4, 512], [4, 1024]].forEach(([n, t]) => LEVELS.push({ n, t }));
  [[5, 128], [5, 128], [5, 256], [5, 256], [5, 512], [5, 512], [5, 512], [5, 1024], [5, 1024], [5, 2048], [4, 2048], [5, 4096]].forEach(([n, t]) => LEVELS.push({ n, t }));
  const par = (t) => Math.round(t / 2.2); // about 2.2 points of new orbs per move

  /* Endless levels (after the fixed 24): 2048 or 4096 on 5×5 and 2048 on the cramped 4×4, with the share of 4×4 boards
     rising from a quarter towards 60%, and the moves for three stars dropping from 1.2× par towards 1.1×. */
  function endlessLevel(k) {
    const G = App.levels, small = (k * 0.618034) % 1 < G.grow(k, 0.25, 0.6, 30);
    return { n: small ? 4 : 5, t: small || k % 3 === 2 ? 2048 : 4096, f3: G.grow(k, 1.2, 1.1, 40), f2: G.grow(k, 1.5, 1.4, 40) };
  }
  function mergeLevel(L) {
    const p = par(L.t), m3 = Math.round(p * (L.f3 || 1.2) + 6), m2 = Math.round(p * (L.f2 || 1.5) + 12);
    return {
      options: { size: L.n, target: L.t },
      goal: T('Make a ' + L.t + ' orb on ' + L.n + '×' + L.n, 'Maak een bol van ' + L.t + ' op ' + L.n + '×' + L.n),
      pass: (res) => res.win,
      stars: (res) => { const m = (res.data && res.data.moves) || 1e9; return m <= m3 ? 3 : m <= m2 ? 2 : 1; },
      starsText: T('Stars: 3★ ≤ ' + m3 + ' moves · 2★ ≤ ' + m2 + ' moves', 'Sterren: 3★ ≤ ' + m3 + ' zetten · 2★ ≤ ' + m2 + ' zetten'),
    };
  }

  const css = `
  .merge-tiles { width: min(100%, 440px); display: flex; flex-direction: column; gap: 12px; }
  .merge-tiles-board { --n: 4; --g: clamp(6px, 2.2vw, 10px); position: relative; width: 100%; aspect-ratio: 1; box-sizing: border-box; padding: var(--g); border-radius: 22px; touch-action: none; user-select: none; -webkit-user-select: none; container-type: inline-size; overflow: hidden; outline: none;
    background: radial-gradient(circle at 30% 20%, color-mix(in srgb, var(--p-teal) 10%, var(--surface-2)), var(--surface-2) 70%); border: 1.5px solid var(--line-2); }
  .merge-tiles-board:focus-visible { box-shadow: 0 0 0 3px color-mix(in srgb, var(--p-teal) 45%, transparent); }
  .merge-tiles-cells, .merge-tiles-layer { position: absolute; inset: var(--g); }
  .merge-tiles-cells { display: grid; grid-template-columns: repeat(var(--n), 1fr); grid-template-rows: repeat(var(--n), 1fr); gap: var(--g); }
  .merge-tiles-cells i { border-radius: 50%; margin: 9%; background: color-mix(in srgb, var(--ink) 6%, transparent); box-shadow: inset 0 2px 0 color-mix(in srgb, var(--ink) 8%, transparent); }
  .merge-tiles-t { position: absolute; left: 0; top: 0; z-index: 1; width: calc((100% - (var(--n) - 1) * var(--g)) / var(--n)); aspect-ratio: 1;
    transform: translate(calc(var(--x) * (100% + var(--g))), calc(var(--y) * (100% + var(--g)))); transition: transform var(--mt-slide, ${SLIDE}ms) ease-out; will-change: transform; }
  .merge-tiles-t.gone { z-index: 0; }
  .merge-tiles-t b { position: absolute; inset: 3%; display: grid; place-items: center; border-radius: 50%; background: var(--c); color: var(--fg, var(--p-paper));
    border: 2px solid var(--ill-ink); box-shadow: inset 0 -6% 0 rgba(0, 0, 0, .18), inset 0 0 0 4px color-mix(in srgb, var(--c) 70%, var(--p-paper)), 0 3px 0 var(--ill-ink);
    font-weight: 800; font-variant-numeric: tabular-nums; letter-spacing: -.04em; font-size: calc(40cqw / var(--n)); line-height: 1; }
  .merge-tiles-t b::before { content: ""; position: absolute; left: 22%; top: 13%; width: 26%; height: 13%; border-radius: 50%; background: rgba(255, 255, 255, .5); transform: rotate(-25deg); }
  .merge-tiles-t.d3 b { font-size: calc(32cqw / var(--n)); } .merge-tiles-t.d4 b { font-size: calc(25cqw / var(--n)); } .merge-tiles-t.d5 b { font-size: calc(20cqw / var(--n)); }
  .merge-tiles-t.new b { animation: merge-tiles-in .22s var(--ease) calc(var(--mt-slide, ${SLIDE}ms) - 20ms) both; }
  .merge-tiles-t.merged { z-index: 2; }
  .merge-tiles-t.merged b { animation: merge-tiles-melt .26s var(--ease) calc(var(--mt-slide, ${SLIDE}ms) - 10ms) both; }
  .merge-tiles-t.halo b { box-shadow: inset 0 -6% 0 rgba(0, 0, 0, .18), inset 0 0 0 4px color-mix(in srgb, var(--c) 70%, var(--p-paper)), 0 3px 0 var(--ill-ink), 0 0 0 4px color-mix(in srgb, var(--c) 35%, transparent); }
  @keyframes merge-tiles-in { from { transform: scale(0); } to { transform: scale(1); } }
  @keyframes merge-tiles-melt { 0% { transform: scale(.6); opacity: 0; } 1% { opacity: 1; } 55% { transform: scale(1.16); } 100% { transform: scale(1); } }
  @media (prefers-reduced-motion: reduce) { .merge-tiles-t { transition: none; } .merge-tiles-t b { animation: none !important; } }
  .merge-tiles-t.v2 { --c: var(--p-teal); }
  .merge-tiles-t.v4 { --c: var(--p-blue); }
  .merge-tiles-t.v8 { --c: var(--p-purple); }
  .merge-tiles-t.v16 { --c: var(--p-pink); }
  .merge-tiles-t.v32 { --c: var(--p-red); }
  .merge-tiles-t.v64 { --c: var(--p-orange); --fg: var(--ill-ink); }
  .merge-tiles-t.v128 { --c: var(--p-yellow); --fg: var(--ill-ink); }
  .merge-tiles-t.v256 { --c: var(--p-green); }
  .merge-tiles-t.v512 { --c: var(--p-felt); }
  .merge-tiles-t.v1024 { --c: var(--p-navy); --fg: var(--p-yellow); }
  .merge-tiles-t.v2048 { --c: var(--ill-ink); --fg: var(--p-yellow); }
  .merge-tiles-t.vmax { --c: var(--p-cream); --fg: var(--ill-ink); }
  .merge-tiles-board .overlay { z-index: 5; cursor: default; border-radius: inherit; }
  .merge-tiles-board .overlay > div { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 16px; }
  .merge-tiles-tools { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
  .merge-tiles-hint { font-size: 12.5px; color: var(--muted); text-align: center; margin: 0; }
  .merge-tiles-goal { font-size: 13px; color: var(--muted); text-align: center; margin: 0; }
  .merge-tiles-goal b { color: var(--ink); }
  `;

  const icon = '<circle cx="7.5" cy="7.5" r="4"/><circle cx="16.5" cy="7.5" r="4"/><circle cx="12" cy="17" r="4.5"/><path d="M10.5 10.6l.8 1.5M13.5 10.6l-.8 1.5"/>';
  const K = '#231F2A', O = `stroke="${K}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
  const orb = (x, y, r, fill, ring) => `<circle cx="${x}" cy="${y + 2}" r="${r}" fill="rgba(35,31,42,.35)" ${O}/><circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${O}/>` +
    `<circle cx="${x}" cy="${y}" r="${r - 2.6}" fill="none" stroke="${ring}" stroke-width="1.4"/>` +
    `<path d="M${x - r * 0.55} ${y - r * 0.3}a${r * 0.6} ${r * 0.6} 0 0 1 ${r * 0.45} -${r * 0.4}" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.6" stroke-linecap="round"/>`;
  const art = `<rect x="1" y="1" width="46" height="46" rx="11" fill="#3A78C9" ${O}/>` +
    '<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)"/>' +
    '<ellipse cx="24" cy="41.5" rx="15" ry="2.6" fill="rgba(35,31,42,.24)"/>' +
    orb(13, 14, 7, '#2E9C9A', '#7CC9C7') + orb(35, 14, 7, '#2E9C9A', '#7CC9C7') +
    '<path d="M18.5 19.5l2.6 3.4M29.5 19.5l-2.6 3.4" fill="none" stroke="#FBF6EA" stroke-width="2" stroke-linecap="round"/>' +
    orb(24, 30, 9.5, '#7B5CC8', '#B4A0E6') +
    '<path d="M20.8 27.4c0-1.6 1.2-2.5 2.6-2.5s2.4.9 2.4 2.2c0 2.2-5 3.6-5 6h5.2" fill="none" stroke="#FBF6EA" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" transform="translate(.6 0)"/>';

  App.register({
    id: 'merge-tiles',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing.') }, { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with the chance of a 4, the new orbs per move and the starting orbs. The slide speed is under the gear.', 'Zandbak: speel met de kans op een 4, de nieuwe bollen per zet en de startbollen. De schuiftijd staat onder het tandwiel.') }, { by: 'IAMichan', date: '2026-12-10', what: T('Undo sits in the top bar, as in the other games.', 'Ongedaan maken zit in de bovenbalk, zoals bij de andere spellen.') }, { by: 'IAMichan', date: '2026-12-11', what: T('Endless levels after the last level, each a little harder.', 'Eindeloze levels na het laatste level, telkens iets moeilijker.') }],
    name: T('Merge', 'Samensmelten'),
    cat: 'puzzle',
    desc: T('Slide the board and melt equal orbs together into ever bigger numbers.', 'Schuif het bord en smelt gelijke bollen samen tot steeds grotere getallen.'),
    tune: TUNE,
    undo: true,
    tags: 'merge slide tiles numbers samenvoegen schuiven getallen bollen 2048',
    icon,
    art,
    controls: [
      { keys: ['Arrows', 'WASD'], pad: 'dpad', touch: T('Swipe', 'Vegen'), do: T('Slide the board', 'Bord schuiven') },
      { keys: ['Z', 'U', 'Backspace'], pad: 'LB', touch: T('Tap the Undo button', 'Tik op Ongedaan maken'), do: T('Undo', 'Ongedaan maken') },
    ],
    help: T(
      `<p>Swipe (or use the arrow keys or WASD) to slide <b>every orb</b> on the board as far as it goes. Two orbs with the same number that bump into each other <b>melt into one</b> with double the value, and those points go on your score.</p>
      <p>After each move a new 2 (sometimes a 4) appears in an empty spot. The game ends when the board is full and nothing can merge anymore.</p>
      <p>Tip: keep your biggest orb in a corner and build a chain towards it. In free play you can <b>undo</b> your last move; in the daily challenge, duels and levels you can't. Everyone with the same challenge gets the same new orbs.</p>`,
      `<p>Veeg (of gebruik de pijltjestoetsen of WASD) om <b>alle bollen</b> op het bord zo ver mogelijk te schuiven. Twee bollen met hetzelfde getal die tegen elkaar botsen <b>smelten samen</b> tot één met de dubbele waarde, en die punten gaan bij je score.</p>
      <p>Na elke zet verschijnt er een nieuwe 2 (soms een 4) op een leeg plekje. Het spel is voorbij als het bord vol is en er niets meer kan samensmelten.</p>
      <p>Tip: houd je grootste bol in een hoek en bouw er een ketting naartoe. In vrij spel kun je je laatste zet <b>ongedaan maken</b>; in de dagelijkse uitdaging, duels en levels niet. Iedereen met dezelfde uitdaging krijgt dezelfde nieuwe bollen.</p>`),
    score: { unit: 'points', better: 'max' },
    daily: true,
    achievements: [
      { id: 'm512', name: T('Half way there', 'Halverwege'), desc: T('Make a 512 orb.', 'Maak een bol van 512.'), icon: 'star', test: (e) => e.data && e.data.top >= 512 },
      { id: 'm2048', name: T('Big melt', 'Grote smelt'), desc: T('Make a 2048 orb.', 'Maak een bol van 2048.'), icon: 'trophy', test: (e) => e.data && e.data.top >= 2048 },
      { id: 'pure', name: T('No regrets', 'Geen spijt'), desc: T('Make a 1024 orb without using undo.', 'Maak een bol van 1024 zonder ongedaan maken.'), icon: 'medal', test: (e) => e.data && e.data.top >= 1024 && !e.data.undos },
      { id: 'roomy', name: T('Wide open', 'Alle ruimte'), desc: T('Score 30,000 points on 5×5.', 'Scoor 30.000 punten op 5×5.'), icon: 'crown', test: (e) => e.data && e.data.n === 5 && e.score >= 30000 },
      { id: 'combo', name: T('Chain reaction', 'Kettingreactie'), desc: T('Make three merges in a single move.', 'Laat drie keer samensmelten in één zet.'), icon: 'bolt', test: (e) => e.data && e.data.combo >= 3 },
    ],
    levels: {
      count: LEVELS.length,
      worlds: [[T('4×4', '4×4'), 1], [T('Wide board', 'Groot bord'), 13]],
      get: (k) => mergeLevel(LEVELS[k - 1]),
      endless: (k) => mergeLevel(endlessLevel(k)),
    },
    css,

    mount(root, ctx) {
      const { h } = ctx;
      const level = ctx.mode === 'level';
      const n = +ctx.option('size', 4) === 5 ? 5 : 4;
      const target = level ? +ctx.option('target', 2048) : 0;
      const canUndo = ctx.mode === 'solo';
      const N2 = n * n;

      /* ---------- state ---------- */
      const saved = ctx.load();
      // a game saved with other starting orbs (the Sandbox) is not resumed: the slider starts a new one
      const fresh = !(saved && saved.v === 1 && saved.n === n && Array.isArray(saved.grid) && saved.grid.length === N2 && (saved.start || 2) === ctx.tune('start'));
      const st = fresh
        ? { v: 1, n, seed: ctx.seed, grid: new Array(N2).fill(0), score: 0, moves: 0, k: 0, top: 0, undos: 0, combo: 0, prev: null }
        : saved;
      if (ctx.tune('start') !== 2) st.start = ctx.tune('start');
      // spawn stream: two draws per spawn, cached so undo and resume replay the same spawns
      const stream = App.makeRng(st.seed), draws = [];
      const draw = (i) => { while (draws.length <= i) draws.push(stream.next()); return draws[i]; };
      /** Puts spawn number st.k on the grid. Returns the cell index (or -1). */
      function spawn(grid) {
        const empty = [];
        grid.forEach((v, i) => { if (!v) empty.push(i); });
        if (!empty.length) return -1;
        const a = draw(st.k * 2), b = draw(st.k * 2 + 1);
        st.k++;
        const cell = empty[Math.floor(a * empty.length)];
        grid[cell] = b < 1 - ctx.tune('p4') ? 2 : 4; // 1 - 0.1 is exactly 0.9
        return cell;
      }

      /* ---------- view ---------- */
      const bar = ctx.bar([
        { key: 'score', label: T('Score', 'Score'), value: 0, hl: true },
        { key: 'top', label: T('Biggest', 'Grootste'), value: 2 },
        { key: 'moves', label: T('Moves', 'Zetten'), value: 0 },
      ]);
      const sizeSeg = level ? null : ctx.optionSeg('size', [[4, '4×4'], [5, '5×5']], 4);
      const board = h('div', { class: 'merge-tiles-board', tabindex: '0', 'aria-label': T('Board, use the arrow keys to slide', 'Bord, schuif met de pijltjestoetsen'), style: { '--n': n } });
      const cellsEl = h('div', { class: 'merge-tiles-cells', 'aria-hidden': 'true' }, Array.from({ length: N2 }, () => h('i')));
      const layer = h('div', { class: 'merge-tiles-layer', 'aria-hidden': 'true' });
      board.append(cellsEl, layer);
      const live = h('p', { class: 'merge-tiles-hint', 'aria-live': 'polite' }, T('Swipe or use the arrow keys.', 'Veeg of gebruik de pijltjestoetsen.'));
      const goal = level ? h('p', { class: 'merge-tiles-goal' }, T('Goal: make a ', 'Doel: maak een bol van '), h('b', null, String(target)), T(' orb', '')) : null;
      const wrap = h('div', { class: 'merge-tiles' }, goal, board, h('div', { class: 'g-row merge-tiles-tools' }, sizeSeg), live);
      root.append(bar, wrap);

      /* ---------- tiles in the DOM ---------- */
      let tiles = new Array(N2).fill(null); // cell → element
      let doomed = [];
      const flush = () => { doomed.forEach((el) => el.remove()); doomed = []; };
      function tileEl(v, cell, cls) {
        const digits = String(v).length;
        const el = h('div', { class: 'merge-tiles-t ' + (v > 2048 ? 'vmax' : 'v' + v) + (digits > 2 ? ' d' + digits : '') + (v >= 128 ? ' halo' : '') + (cls ? ' ' + cls : '') }, h('b', null, String(v)));
        place(el, cell);
        layer.appendChild(el);
        return el;
      }
      function place(el, cell) { el.style.setProperty('--x', cell % n); el.style.setProperty('--y', Math.floor(cell / n)); }
      function rebuild() {
        flush();
        layer.replaceChildren();
        tiles = st.grid.map((v, i) => (v ? tileEl(v, i) : null));
      }
      function stats() {
        bar.set('score', App.fmtNum(st.score));
        bar.set('top', st.top || Math.max(...st.grid));
        bar.set('moves', st.moves);
        if (canUndo) ctx.canUndo(!!st.prev && !over); // Undo in the top bar (undo: true)
      }

      /* ---------- play ---------- */
      let over = false;
      if (fresh) for (let k = ctx.tune('start'); k > 0; k--) spawn(st.grid);
      st.top = Math.max(st.top, ...st.grid);
      rebuild();
      stats();
      ctx.save(st);

      function go(dir) {
        if (over || ctx.finished) return;
        const r = move(st.grid, n, dir);
        if (!r.moved) { board.animate && board.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(' + (dir === 'left' ? -4 : dir === 'right' ? 4 : 0) + 'px) translateY(' + (dir === 'up' ? -4 : dir === 'down' ? 4 : 0) + 'px)' }, { transform: 'none' }], { duration: 140 }); return; }
        flush();
        const slide = ctx.tune('glide');
        board.style.setProperty('--mt-slide', slide + 'ms');
        const snapshot = canUndo ? { grid: st.grid.slice(), score: st.score, moves: st.moves, k: st.k, top: st.top } : null;
        // animate: every tile slides to its new cell; merged pairs slide in and are replaced by one new orb
        const next = new Array(N2).fill(null);
        let merges = 0;
        r.steps.forEach((s) => {
          const el = tiles[s.from];
          if (!el) return;
          place(el, s.to);
          if (s.merged) {
            merges++;
            el.classList.add('gone');
            doomed.push(el);
            const other = next[s.to];
            if (other) { other.classList.add('gone'); doomed.push(other); }
            next[s.to] = tileEl(r.grid[s.to], s.to, 'merged'); // appears once the pair has arrived
          } else next[s.to] = el;
        });
        tiles = next;
        if (doomed.length) { const gone = doomed.slice(); ctx.timeout(() => gone.forEach((el) => el.remove()), slide + 40); }
        st.grid = r.grid;
        st.score += r.gained;
        st.moves++;
        st.combo = Math.max(st.combo, merges);
        for (let k = ctx.tune('spawn'); k > 0; k--) {
          const cell = spawn(st.grid);
          if (cell >= 0) tiles[cell] = tileEl(st.grid[cell], cell, 'new');
        }
        const before = st.top;
        st.top = Math.max(st.top, ...st.grid);
        if (canUndo) st.prev = snapshot;
        merges ? ctx.sfx.tap() : null;
        if (st.top > before && st.top >= 256) { ctx.sfx.good(); live.textContent = T('New biggest orb: ' + st.top, 'Nieuwe grootste bol: ' + st.top); }
        if (!level && before < 2048 && st.top >= 2048) ctx.toast(T('2048! Keep going for a higher score.', '2048! Ga door voor een hogere score.'));
        stats();
        ctx.save(st);
        if (level && st.top >= target) return finish(true);
        if (!canMove(st.grid, n)) finish(false);
      }
      function undo() {
        if (!st.prev || over || ctx.finished) return;
        Object.assign(st, st.prev);
        st.prev = null;
        st.undos++;
        rebuild();
        stats();
        ctx.save(st);
        ctx.sfx.tap();
      }
      function finish(reached) {
        over = true;
        stats();
        ctx.clearSave();
        const data = { top: st.top, n, moves: st.moves, undos: st.undos, combo: st.combo };
        const stats2 = [[T('Score', 'Score'), App.fmtNum(st.score)], [T('Biggest orb', 'Grootste bol'), String(st.top)], [T('Moves', 'Zetten'), String(st.moves)]];
        ctx.timeout(() => {
          board.append(h('div', { class: 'overlay' }, h('div', null, h('h3', null, reached ? T('Goal reached', 'Doel gehaald') : T('No moves left', 'Geen zetten meer')), h('p', null, T(App.fmtNum(st.score) + ' points', App.fmtNum(st.score) + ' punten')))));
          if (level) ctx.finish({ win: reached, score: st.score, data, stats: stats2, text: reached ? null : T('The board is full before the goal.', 'Het bord zat vol voor het doel.') });
          else ctx.finish({ score: st.score, data, title: T('No moves left', 'Geen zetten meer'), stats: stats2 });
        }, ctx.tune('glide') + 260);
      }

      const DIRS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down' };
      ctx.keys((e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (DIRS[e.key]) { e.preventDefault(); go(DIRS[e.key]); }
        else if (canUndo && (e.key === 'z' || e.key === 'u' || e.key === 'Backspace')) { e.preventDefault(); undo(); }
      });
      ctx.swipe(board, (dir) => { if (dir) go(dir); });
      if (canUndo) ctx.onUndo(undo);
    },
  });
})(window.App);
