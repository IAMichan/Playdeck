(function () {
  const T = App.T;
  const GOAL = 2048;

  const css = `
  .du-wrap { width: min(100%, 440px); display: flex; flex-direction: column; gap: 12px; }
  .du { --du-sh: var(--ill-shadow); --g: clamp(7px, 2.4vw, 11px); position: relative; width: 100%; aspect-ratio: 1; padding: var(--g); padding-bottom: calc(var(--g) + 3px); box-sizing: border-box; border-radius: 14px; touch-action: none; container-type: inline-size; overflow: hidden;
    border: 2px solid var(--ill-ink); background: repeating-linear-gradient(90deg, transparent 0 13px, rgba(110, 62, 20, .1) 13px 15px, transparent 15px 31px, rgba(255, 240, 210, .14) 31px 33px), var(--p-wood-d);
    box-shadow: inset 0 -4px 0 rgba(0, 0, 0, .22), 0 4px 0 var(--du-sh); }
  [data-theme="dark"] .du { --du-sh: rgba(0, 0, 0, .55); }
  .du-cells, .du-tiles { position: absolute; inset: var(--g); bottom: calc(var(--g) + 3px); }
  .du-cells { display: grid; grid-template-columns: repeat(var(--n), 1fr); grid-template-rows: repeat(var(--n), 1fr); gap: var(--g); }
  .du-cells i { border-radius: 9px; background: color-mix(in srgb, var(--ill-ink) 28%, var(--p-wood-d)); box-shadow: inset 0 3px 0 rgba(0, 0, 0, .25); }
  .du-t { position: absolute; left: 0; top: 0; width: calc((100% - (var(--n) - 1) * var(--g)) / var(--n)); height: calc((100% - (var(--n) - 1) * var(--g)) / var(--n));
    transform: translate(calc(var(--x) * (100% + var(--g))), calc(var(--y) * (100% + var(--g)))); transition: transform .11s ease-in-out; will-change: transform; }
  .du-t b { position: absolute; inset: 0 0 3px; display: grid; place-items: center; border-radius: 9px; font-weight: 780; letter-spacing: -.03em; font-variant-numeric: tabular-nums; font-size: calc(42cqw / var(--n));
    background: var(--bg-t); color: var(--fg-t, var(--ill-ink)); border: 2px solid var(--ill-ink); box-shadow: inset 0 -5px 0 rgba(0, 0, 0, .14), 0 3px 0 var(--ill-ink); transition: background .12s, color .12s; overflow: hidden; }
  .du-t b::before { content: ""; position: absolute; left: 11%; top: 10%; width: 22%; height: 9%; border-radius: 99px; background: rgba(255, 255, 255, .55); }
  .du-t.d3 b { font-size: calc(33.6cqw / var(--n)); } .du-t.d4 b { font-size: calc(25.2cqw / var(--n)); } .du-t.d5 b { font-size: calc(20.4cqw / var(--n)); }
  .du { --n: 4; }
  .du-cells i.stone { position: relative; background: repeating-linear-gradient(135deg, transparent 0 6px, rgba(0, 0, 0, .12) 6px 8px), color-mix(in srgb, var(--p-cream) 35%, var(--ill-ink)); border: 2px solid var(--ill-ink); box-shadow: inset 0 -4px 0 rgba(0, 0, 0, .3), inset 0 2px 0 rgba(255, 255, 255, .25); }
  .du-goal { font-size: 13px; color: var(--muted); text-align: center; }
  .du-goal b { color: var(--ink); }
  .du-t.new b { animation: pop .2s var(--ease) .08s both; }
  .du-t.merged b { animation: bump .2s var(--ease); }
  .du-t.gone { z-index: 0; } .du-t { z-index: 1; }
  .du-t.v2    { --bg-t: var(--p-paper); }
  .du-t.v4    { --bg-t: color-mix(in srgb, var(--p-wood) 45%, var(--p-cream)); }
  .du-t.v8    { --bg-t: var(--p-yellow); }
  .du-t.v16   { --bg-t: var(--p-orange); }
  .du-t.v32   { --bg-t: var(--p-red); --fg-t: var(--p-paper); }
  .du-t.v64   { --bg-t: var(--p-pink); --fg-t: var(--p-paper); }
  .du-t.v128  { --bg-t: var(--p-purple); --fg-t: var(--p-paper); }
  .du-t.v256  { --bg-t: var(--p-blue); --fg-t: var(--p-paper); }
  .du-t.v512  { --bg-t: var(--p-teal); --fg-t: var(--p-paper); }
  .du-t.v1024 { --bg-t: var(--p-green); --fg-t: var(--p-paper); }
  .du-t.v2048 { --bg-t: var(--p-navy); --fg-t: var(--p-yellow); }
  .du-t.vmax  { --bg-t: var(--ill-ink); --fg-t: var(--p-yellow); }
  .du-t.v2048 b::after, .du-t.vmax b::after { content: ""; position: absolute; inset: 4px; border-radius: 6px; border: 1.5px dashed color-mix(in srgb, var(--p-yellow) 60%, transparent); }
  .du .overlay { z-index: 5; cursor: default; border-radius: inherit; }
  .du .overlay > div { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 16px; }
  .du .overlay .g-row { margin-top: 12px; }
  .du-hint { font-size: 12.5px; color: var(--muted); text-align: center; }
  `;

  /* Variants: board size 3×3, 5×5 and 6×6, and a 5×5 board with boulders that do not move. */
  const VARS = [['std', '4×4'], ['v3', '3×3'], ['v5', '5×5'], ['v6', '6×6'], ['boulders', T('Boulders', 'Keien')]];
  const VSET = { std: { n: 4, goal: 2048, stones: 0 }, v3: { n: 3, goal: 256, stones: 0 }, v5: { n: 5, goal: 2048, stones: 0 }, v6: { n: 6, goal: 4096, stones: 0 }, boulders: { n: 5, goal: 1024, stones: 3 } };
  const vOpt = (ctx, k, d) => { const v = ctx.locked ? ((ctx.session.options || {})[k] ?? d) : ctx.setting(k, d); if (v !== d) ctx.option(k, v); return v; };
  const lvOpt = (ctx, k, d) => (ctx.locked && k in (ctx.session.options || {}) ? ctx.option(k, d) : d);
  /* Sandbox values (docs/game-contract.md); board sizes stay variants. The spawn values are read with every move. */
  const TUNE = [
    { key: 'p4', name: T('Chance of a 4', 'Kans op een 4'), desc: T('How often a new tile is a 4 instead of a 2.', 'Hoe vaak een nieuwe tegel een 4 is in plaats van een 2.'), min: 0, max: 1, step: 0.05, def: 0.1, fmt: (v) => Math.round(v * 100) + '%' },
    { key: 'spawn', name: T('New tiles', 'Nieuwe tegels'), desc: T('How many tiles appear after every move.', 'Hoeveel tegels er na elke zet verschijnen.'), min: 1, max: 3, step: 1, def: 1 },
    { key: 'start', name: T('Starting tiles', 'Starttegels'), min: 1, max: 6, step: 1, def: 2, restart: true },
    { key: 'goal', name: T('Goal tile', 'Doeltegel'), desc: T('The tile to make: halved or doubled per step.', 'De tegel die je moet maken: per stap gehalveerd of verdubbeld.'), min: -4, max: 2, step: 1, def: 0, restart: true, fmt: (v) => (v === 0 ? '×1' : v > 0 ? '×' + 2 ** v : '÷' + 2 ** -v) },
  ];
  /** Moves in which a tile of value T is reachable (about 2.2 points of new tiles per move). */
  const par = (t) => Math.round(t / 2.2);
  const LEVELS = (() => {
    const out = [];
    const add = (n, goal, stones, limit) => out.push({ n, goal, stones: stones || 0, limit: limit || 0 });
    [32, 64, 64, 128, 128, 128, 256, 256, 256, 512].forEach((g) => add(4, g));
    [32, 32, 64, 64, 64, 128, 128, 128, 256, 256].forEach((g) => add(3, g));
    [128, 128, 256, 256, 256, 512, 512, 512, 1024, 1024].forEach((g) => add(5, g));
    [[128, 1], [128, 2], [256, 1], [256, 2], [256, 3], [512, 2], [512, 3], [512, 4], [512, 3], [1024, 3]].forEach(([g, k]) => add(5, g, k));
    [64, 128, 128, 128, 256, 256, 256, 512, 512, 512].forEach((g, i) => add(4, g, 0, Math.round(par(g) * (1.6 - i * 0.03) + 12)));
    [[6, 1024, 0], [4, 512, 1], [6, 1024, 2], [4, 1024, 0], [5, 1024, 4], [6, 2048, 0], [4, 1024, 1], [5, 2048, 2], [6, 2048, 3], [4, 2048, 0]].forEach(([n, g, k]) => add(n, g, k));
    return out;
  })();
  /* Endless levels (after the fixed 60), four kinds in turn: 2048 on 6×6 among more and more boulders (from 2 to 4, all
     always fit), 2048 on 5×5 among 2 to 3 boulders, 1024 on 4×4 with a move limit dropping from 1.5× par towards 1.3×,
     and plain 2048 on 4×4. */
  function endlessLevel(k) {
    const G = App.levels;
    return G.cycle(k, [
      () => ({ n: 6, goal: 2048, stones: Math.round(G.grow(k, 2, 4.5, 30)), limit: 0 }),
      () => ({ n: 5, goal: 2048, stones: Math.round(G.grow(k, 2, 3.5, 30)), limit: 0 }),
      () => ({ n: 4, goal: 1024, stones: 0, limit: Math.round(par(1024) * G.grow(k, 1.5, 1.3, 40) + 12) }),
      () => ({ n: 4, goal: 2048, stones: 0, limit: 0 }),
    ])();
  }
  function doubleLevel(L) {
    const p = par(L.goal), t3 = Math.round(p * 1.25 + 6), t2 = Math.round(p * 1.6 + 12);
    const options = { n: L.n, goal: L.goal, stones: L.stones };
    if (L.limit) options.limit = L.limit;
    return {
      options,
      goal: T('Make a ' + L.goal + ' tile' + (L.limit ? ' in at most ' + L.limit + ' moves' : '') + (L.stones ? ' among ' + L.stones + (L.stones === 1 ? ' boulder' : ' boulders') : ''), 'Maak een tegel van ' + L.goal + (L.limit ? ' in hoogstens ' + L.limit + ' zetten' : '') + (L.stones ? ' tussen ' + L.stones + (L.stones === 1 ? ' kei' : ' keien') : '')),
      stars: (r) => { const m = r.data && r.data.moves; return m <= t3 ? 3 : m <= t2 ? 2 : 1; },
      starsText: T('Stars: 3★ ≤ ' + t3 + ' moves · 2★ ≤ ' + t2 + ' moves', 'Sterren: 3★ ≤ ' + t3 + ' zetten · 2★ ≤ ' + t2 + ' zetten'),
    };
  }
  App.register({
    id: 'double-up', name: T('Double Up', 'Verdubbel'), cat: 'puzzle',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing.') }, { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with the chance of a 4, the new tiles per move, the starting tiles and the goal tile.', 'Zandbak: speel met de kans op een 4, de nieuwe tegels per zet, de starttegels en de doeltegel.') }, { by: 'IAMichan', date: '2026-12-10', what: T('Undo sits in the top bar, as in the other games.', 'Ongedaan maken zit in de bovenbalk, zoals bij de andere spellen.') }, { by: 'IAMichan', date: '2026-12-11', what: T('Endless levels after the last level, each a little harder.', 'Eindeloze levels na het laatste level, telkens iets moeilijker.') }],
    desc: T('Slide matching tiles together until you reach 2048.', 'Schuif gelijke tegels samen tot je 2048 haalt.'),
    tune: TUNE,
    undo: true,
    tags: '2048 schuiven tegels getallen slide tiles numbers',
    daily: true,
    score: { unit: 'points', better: 'max' },
    icon: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><path d="M14 17h6M17.5 14.5L20 17l-2.5 2.5"/>',
    bestLabel: (rec) => { const v = rec.get('rec:std', null); return v != null ? T('Best ', 'Record ') + App.fmtNum(v) : null; },
    levels: {
      count: LEVELS.length,
      get: (k) => doubleLevel(LEVELS[k - 1]),
      endless: (k) => doubleLevel(endlessLevel(k)),
      worlds: [[T('First tiles', 'Eerste tegels'), 1], [T('Small board', 'Klein bord'), 11], [T('Room to move', 'Ruim baan'), 21], [T('Boulders', 'Keien'), 31], [T('Thrifty', 'Zuinig'), 41], [T('Grandmaster', 'Grootmeester'), 51]],
    },
    achievements: [
      { id: 't2048', name: T('Twenty forty-eight', 'Tweeduizendachtenveertig'), desc: T('Make a 2048 tile.', 'Maak een tegel van 2048.'), icon: 'trophy', test: (e) => e.data && e.data.top >= 2048 },
      { id: 't4096', name: T('Twice as good', 'Dubbel zo goed'), desc: T('Make a 4096 tile.', 'Maak een tegel van 4096.'), icon: 'crown', test: (e) => e.data && e.data.top >= 4096 },
      { id: 'small', name: T('Small but brave', 'Klein maar dapper'), desc: T('Make a 256 tile on 3×3.', 'Maak een tegel van 256 op 3×3.'), icon: 'medal', test: (e) => e.data && e.data.n === 3 && e.data.top >= 256 },
      { id: 'boulders', name: T('Around the boulders', 'Om de keien heen'), desc: T('Make a 1024 tile on a board with boulders.', 'Maak een tegel van 1024 op een bord met keien.'), icon: 'flag', test: (e) => e.data && e.data.stones > 0 && e.data.top >= 1024 },
      { id: 'points', name: T('Point hunter', 'Puntenjager'), desc: T('Score 20,000 points in one game.', 'Scoor 20.000 punten in één potje.'), icon: 'bolt', test: (e) => e.mode !== 'level' && e.score >= 20000 },
      { id: 'roomy', name: T('Room to move', 'Ruim baan'), desc: T('Make a 2048 tile on 6×6.', 'Maak een tegel van 2048 op 6×6.'), icon: 'star', test: (e) => e.data && e.data.n === 6 && e.data.top >= 2048 },
      { id: 'noundo', name: T('No way back', 'Geen weg terug'), desc: T('Make 2048 on 4×4 without using undo.', 'Maak 2048 op 4×4 zonder ongedaan maken.'), icon: 'flame', test: (e) => e.data && e.data.n === 4 && e.data.top >= 2048 && e.data.undos === 0 },
    ],
    controls: [
      { keys: ['Arrows', 'WASD'], pad: 'dpad', touch: T('Swipe', 'Vegen'), do: T('Slide the tiles', 'Tegels schuiven') },
      { keys: ['U', 'Backspace'], pad: 'LB', touch: T('Tap the Undo button', 'Tik op Ongedaan maken'), do: T('Undo', 'Ongedaan maken') },
    ],
    help: T(`<p>Swipe or use the arrow keys to slide all the tiles at once. Two equal tiles that bump into each other become one tile with double the value, and you score that value in points.</p>
      <p>After every move a new tile appears (usually a 2, sometimes a 4). Reach the <b>2048</b> tile, or keep playing for the highest score you can. The game is over when no move is possible.</p>
      <h3>Tips</h3><ul><li>Keep your highest tile in a corner.</li><li>You can undo your last move once.</li><li>Your game is saved automatically.</li></ul>
      <h3>Variants</h3><ul><li><b>3×3</b>: little room, reach 256.</li><li><b>5×5</b> and <b>6×6</b>: more room; on 6×6 the goal is 4096.</li>
      <li><b>Boulders</b>: a 5×5 board with three boulders that never move. Tiles can't slide past them. Reach 1024.</li></ul>
      <p>In the <b>levels</b> you make a specific tile. The fewer moves, the more stars.</p>`, `<p>Veeg of gebruik de pijltjestoetsen om alle tegels tegelijk te schuiven. Twee gelijke tegels die tegen elkaar botsen worden één tegel met de dubbele waarde, en dat levert die waarde aan punten op.</p>
      <p>Na elke zet verschijnt er een nieuwe tegel (meestal een 2, soms een 4). Haal de tegel <b>2048</b>, of speel door voor een zo hoog mogelijke score. Het spel is voorbij als er geen zet meer mogelijk is.</p>
      <h3>Tips</h3><ul><li>Houd je hoogste tegel in een hoek.</li><li>Je kunt je laatste zet één keer ongedaan maken.</li><li>Je spel wordt automatisch bewaard.</li></ul>
      <h3>Varianten</h3><ul><li><b>3×3</b>: weinig ruimte, haal 256.</li><li><b>5×5</b> en <b>6×6</b>: meer ruimte; op 6×6 is het doel 4096.</li>
      <li><b>Keien</b>: een 5×5-bord met drie keien die nooit bewegen. Tegels schuiven er niet langs. Haal 1024.</li></ul>
      <p>In de <b>levels</b> maak je een bepaalde tegel. Hoe minder zetten, hoe meer sterren.</p>`),
    css,
    mount(root, ctx) {
      const { h } = ctx;
      // Fixed sequence of draws: the same seed gives the same tiles, even after undo.
      const rolls = [];
      const roll = (i) => { while (rolls.length <= i) rolls.push([ctx.rng.next(), ctx.rng.next()]); return rolls[i]; };

      const isLevel = ctx.mode === 'level';
      const v = isLevel ? 'std' : vOpt(ctx, 'var', 'std');
      const VS = VSET[v] || VSET.std;
      const N = isLevel ? lvOpt(ctx, 'n', 4) : VS.n;
      const GOALV = Math.max(8, (isLevel ? lvOpt(ctx, 'goal', 128) : VS.goal) * 2 ** ctx.tune('goal'));
      const nStones = isLevel ? lvOpt(ctx, 'stones', 0) : VS.stones;
      const limit = isLevel ? lvOpt(ctx, 'limit', 0) : 0;
      // boulders: fixed positions from the seed, never next to each other trapped in a corner
      const stones = new Set();
      if (nStones) {
        const inner = ctx.shuffle(ctx.range(N * N).filter((i) => { const r = (i / N) | 0, c = i % N; return r > 0 && c > 0 && r < N - 1 && c < N - 1; }));
        for (const i of inner) { if (stones.size >= nStones) break; if (![i - 1, i + 1, i - N, i + N].some((j) => stones.has(j))) stones.add(i); }
      }
      const isStone = (i) => stones.has(i);
      let st = ctx.load();
      // a game saved with other starting tiles (the Sandbox) is not resumed: the slider starts a new one
      const fresh = !st || st.over || !Array.isArray(st.grid) || st.grid.length !== N * N || (st.var || 'std') !== v || (st.start || 2) !== ctx.tune('start');
      if (fresh) st = { grid: Array(N * N).fill(0), score: 0, spawn: 0, moves: 0, won: false, cont: false, undo: null, undos: 0, var: v };
      if (ctx.tune('start') !== 2) st.start = ctx.tune('start');

      let nextId = 1, busy = [], over = false;
      const tiles = new Map(); // cell index → tile
      const recKey = v === 'std' ? 'rec:std' : 'rec:var=' + v;
      const best = () => Math.max(isLevel ? 0 : App.records('double-up').get(recKey, 0) || 0, st.score);

      const bar = ctx.bar([{ key: 'score', label: 'Score', value: 0, hl: true }, isLevel ? { key: 'best', label: limit ? T('Moves / max', 'Zetten / max') : T('Moves', 'Zetten'), value: 0 } : { key: 'best', label: T('Best', 'Record'), value: 0 }, { key: 'top', label: T('Highest', 'Hoogste'), value: 2 }]);
      const newBtn = ctx.btn(isLevel ? T('Play again', 'Opnieuw') : T('New game', 'Nieuw spel'), () => { if (isLevel) { ctx.clearSave(); ctx.restart(); } else if (st.moves && !over) stop(); else { ctx.clearSave(); ctx.restart(); } }, 'ghost', 'restart');
      const vseg = isLevel || ctx.locked ? null : ctx.choice(VARS, v, (nv) => { if (nv === v) return; ctx.setSetting('var', nv); ctx.restart(); }, 'var');
      const cellsEl = h('div', { class: 'du-cells' }, ctx.range(N * N).map((i) => h('i', { class: isStone(i) ? 'stone' : null })));
      const tilesEl = h('div', { class: 'du-tiles' });
      const board = h('div', { class: 'du board', style: { '--n': N, '--g': N >= 6 ? 'clamp(5px, 1.6vw, 8px)' : N === 5 ? 'clamp(6px, 2vw, 9px)' : null }, role: 'application', 'aria-label': T('Board, use the arrow keys', 'Speelveld, gebruik pijltjestoetsen') }, cellsEl, tilesEl);

      function cls(t) {
        const d = String(t.v).length;
        return 'du-t ' + (t.v > GOAL ? 'vmax' : 'v' + t.v) + (d >= 3 ? ' d' + Math.min(5, d) : '');
      }
      function makeTile(i, v, anim) {
        const t = { id: nextId++, v, i, el: h('div', null, h('b', null, String(v))) };
        t.el.className = cls(t) + (anim ? ' ' + anim : '');
        place(t);
        tilesEl.appendChild(t.el);
        tiles.set(i, t);
        return t;
      }
      function place(t) { t.el.style.setProperty('--x', t.i % N); t.el.style.setProperty('--y', (t.i / N) | 0); }
      function setValue(t, v) { t.v = v; t.el.firstChild.textContent = String(v); t.el.className = cls(t); }

      function rebuild() {
        flush();
        tilesEl.replaceChildren(); tiles.clear();
        st.grid.forEach((v, i) => { if (v) makeTile(i, v); });
      }
      function flush() { busy.forEach((f) => f()); busy = []; }

      function spawn() {
        const empty = []; st.grid.forEach((x, i) => { if (!x && !isStone(i)) empty.push(i); });
        if (!empty.length) return;
        const [a, b] = roll(st.spawn++);
        const i = empty[Math.floor(a * empty.length)], v = b < 1 - ctx.tune('p4') ? 2 : 4; // 1 - 0.1 is exactly 0.9
        st.grid[i] = v;
        makeTile(i, v, 'new');
      }

      function line(dir, k) {
        // indices of one row/column, in the slide direction (first = edge)
        const out = [];
        for (let j = 0; j < N; j++) {
          if (dir === 'left') out.push(k * N + j);
          else if (dir === 'right') out.push(k * N + (N - 1 - j));
          else if (dir === 'up') out.push(j * N + k);
          else out.push((N - 1 - j) * N + k);
        }
        return out;
      }
      /** A row/column, split into segments between boulders: each segment slides independently. */
      function segments(dir, k) {
        const out = [[]];
        line(dir, k).forEach((i) => { if (isStone(i)) out.push([]); else out[out.length - 1].push(i); });
        return out.filter((s) => s.length);
      }

      function canMove() {
        for (let i = 0; i < N * N; i++) {
          if (isStone(i)) continue;
          if (!st.grid[i]) return true;
          if (i % N < N - 1 && !isStone(i + 1) && st.grid[i] === st.grid[i + 1]) return true;
          if (i < N * (N - 1) && !isStone(i + N) && st.grid[i] === st.grid[i + N]) return true;
        }
        return false;
      }

      function move(dir) {
        if (over || overlay) return;
        flush();
        const before = { grid: st.grid.slice(), score: st.score, spawn: st.spawn, moves: st.moves };
        let moved = false, gained = 0;
        const grid = Array(N * N).fill(0);
        const nextTiles = new Map();
        for (let k = 0; k < N; k++) for (const idx of segments(dir, k)) {
          let pos = 0, last = null; // last = { tile, at, merged }
          for (const i of idx) {
            const t = tiles.get(i);
            if (!t) continue;
            if (last && !last.merged && last.tile.v === t.v) {
              // merge: t slides under last and disappears
              const target = last.tile, at = last.at, nv = t.v * 2;
              t.i = at; place(t); t.el.classList.add('gone');
              grid[at] = nv; gained += nv; moved = true;
              last.merged = true;
              busy.push(() => { t.el.remove(); setValue(target, nv); target.el.classList.add('merged'); });
            } else {
              const at = idx[pos++];
              if (t.i !== at) moved = true;
              t.i = at; place(t);
              grid[at] = t.v; nextTiles.set(at, t);
              last = { tile: t, at, merged: false };
            }
          }
        }
        if (!moved) return;
        tiles.clear(); nextTiles.forEach((t, i) => tiles.set(i, t));
        st.grid = grid; st.score += gained; st.moves++;
        st.undo = before;
        const fl = busy.slice();
        ctx.timeout(() => { if (busy.length && busy[0] === fl[0]) flush(); }, 115);
        for (let k = ctx.tune('spawn'); k > 0; k--) spawn();
        if (gained) ctx.tone(Math.min(1400, 300 + Math.log2(gained) * 70), 0.05, 'sine', 0.035); else ctx.sfx.tap();
        update();
        ctx.save(st);
        const top = Math.max(...st.grid);
        if (isLevel) {
          if (top >= GOALV) { over = true; ctx.timeout(() => levelEnd(true), 300); return; }
          if (limit && st.moves >= limit) { over = true; ctx.timeout(() => levelEnd(false, T('Out of moves', 'Zetten op')), 300); return; }
          if (!canMove()) { over = true; ctx.timeout(() => levelEnd(false, T('No moves left', 'Geen zetten meer')), 420); }
          return;
        }
        if (!st.won && top >= GOALV) { st.won = true; ctx.save(st); ctx.timeout(showWin, 260); return; }
        if (!canMove()) ctx.timeout(gameOver, 420);
      }

      function update() {
        bar.set('score', App.fmtNum(st.score));
        bar.set('best', isLevel ? (limit ? st.moves + ' / ' + limit : st.moves) : App.fmtNum(best()));
        bar.set('top', App.fmtNum(Math.max(2, ...st.grid)));
        ctx.canUndo(!!st.undo && !over); // Undo in the top bar (undo: true)
      }

      function doUndo() {
        if (!st.undo || over || overlay) return;
        const u = st.undo;
        st.grid = u.grid; st.score = u.score; st.spawn = u.spawn; st.moves = u.moves; st.undo = null; st.undos = (st.undos || 0) + 1;
        rebuild(); update(); ctx.save(st); ctx.sfx.tap();
      }

      let overlay = null;
      function showOverlay(title, text, buttons) {
        overlay = h('div', { class: 'overlay' }, h('div', null, h('h3', null, title), h('p', null, text), h('div', { class: 'g-row' }, buttons)));
        board.appendChild(overlay);
        const f = overlay.querySelector('.btn.primary'); if (f) f.focus({ preventScroll: true });
      }
      function hideOverlay() { if (overlay) overlay.remove(); overlay = null; }
      function showWin() {
        ctx.sfx.good(); ctx.vibrate([10, 30, 10]);
        showOverlay(T(GOALV + ' reached', GOALV + ' gehaald'), T('Nice work. Keep playing for a higher score or stop here.', 'Mooi werk. Speel door voor een hogere score of stop hier.'), [
          ctx.btn(T('Stop', 'Stoppen'), () => { hideOverlay(); stop(); }),
          ctx.btn(T('Keep playing', 'Doorspelen'), () => { hideOverlay(); st.cont = true; ctx.save(st); if (!canMove()) gameOver(); }, 'primary'),
        ]);
      }
      function stop() { end(T('Stopped', 'Gestopt')); }
      function gameOver() { end(T('No moves left', 'Geen zetten meer')); }
      function end(title) {
        if (over) return;
        flush();
        over = true; st.over = true; update();
        ctx.clearSave();
        const top = Math.max(...st.grid);
        ctx.finish({
          win: st.won ? true : undefined,
          score: st.score,
          data: { n: N, top, moves: st.moves, var: v, undos: st.undos || 0, stones: nStones },
          title: st.won ? (top > GOALV ? T('Beyond ' + GOALV, 'Voorbij ' + GOALV) : T(GOALV + ' reached', GOALV + ' gehaald')) : title,
          text: st.won ? T('Your highest tile was ' + App.fmtNum(top) + '.', 'Je hoogste tegel was ' + App.fmtNum(top) + '.') : T('Your highest tile was ' + App.fmtNum(top) + '. Can you reach ' + GOALV + ' next time?', 'Je hoogste tegel was ' + App.fmtNum(top) + '. Lukt ' + GOALV + ' de volgende keer?'),
          stats: [['Score', App.fmtNum(st.score)], [T('Highest tile', 'Hoogste tegel'), App.fmtNum(top)], [T('Moves', 'Zetten'), st.moves]],
        });
      }
      function levelEnd(win, title) {
        flush();
        over = true; st.over = true; update();
        ctx.clearSave();
        const top = Math.max(...st.grid);
        ctx.finish({
          win, score: st.score,
          data: { n: N, top, moves: st.moves, goal: GOALV, limit, undos: st.undos || 0, stones: nStones },
          title: win ? T(GOALV + ' reached', GOALV + ' gehaald') : title,
          text: win ? T('Tile ' + GOALV + ' in ' + st.moves + (st.moves === 1 ? ' move.' : ' moves.'), 'Tegel ' + GOALV + ' in ' + st.moves + ' zetten.') : T('Your highest tile was ' + App.fmtNum(top) + '. The goal was ' + GOALV + '.', 'Je hoogste tegel was ' + App.fmtNum(top) + '. Het doel was ' + GOALV + '.'),
          stats: [[T('Moves', 'Zetten'), st.moves], [T('Highest tile', 'Hoogste tegel'), App.fmtNum(top)], ['Score', App.fmtNum(st.score)]],
        });
      }

      ctx.swipe(board, (dir) => { if (dir) move(dir); });
      ctx.on(board, 'touchmove', (e) => e.preventDefault(), { passive: false });
      ctx.keys((e) => {
        const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' };
        if (map[e.key]) { e.preventDefault(); move(map[e.key]); }
        else if (!e.metaKey && !e.ctrlKey && (e.key === 'u' || e.key === 'Backspace')) { e.preventDefault(); doUndo(); } // Ctrl/Cmd+Z: the shell
      });
      ctx.onUndo(doUndo);

      root.append(bar, vseg ? h('div', { class: 'g-row' }, vseg) : '', isLevel || v !== 'std' || ctx.tune('goal') ? h('div', { class: 'du-goal' }, T('Goal: make a tile of ', 'Doel: maak een tegel van '), h('b', null, App.fmtNum(GOALV))) : '', h('div', { class: 'du-wrap' }, board, h('div', { class: 'g-row' }, newBtn), h('div', { class: 'du-hint' }, T('Swipe the board or use the arrow keys', 'Veeg over het bord of gebruik de pijltjestoetsen'))));
      if (fresh) for (let k = ctx.tune('start'); k > 0; k--) spawn();
      else rebuild();
      update();
      ctx.save(st);
      // resumed game where 2048 was already reached but no choice was made yet
      if (isLevel) { if (!fresh && Math.max(...st.grid) >= GOALV) levelEnd(true); else if (!fresh && !canMove()) levelEnd(false, T('No moves left', 'Geen zetten meer')); }
      else if (!fresh && st.won && !st.cont) showWin();
      else if (!fresh && !canMove()) gameOver();
    },
  });
})();
