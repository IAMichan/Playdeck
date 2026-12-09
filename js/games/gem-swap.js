/* Gem Swap: swap neighbouring gems to make rows of three or more. */
(function () {
  const T = App.T;
  const N = 8, COLS = 6;
  const css = `
  .gs-wrap { width: min(100%, 440px); display: flex; flex-direction: column; gap: 12px; align-items: center; }
  .gs { --gs-sh: var(--ill-shadow); --g: clamp(5px, 1.6vw, 8px); position: relative; width: 100%; aspect-ratio: 1; box-sizing: border-box; border-radius: 16px; border: 2px solid var(--ill-ink); padding: var(--g); overflow: hidden;
    background: repeating-conic-gradient(rgba(255, 255, 255, .05) 0 25%, transparent 0 50%) 0 0 / calc(200% / var(--gs-n, ${N})) calc(200% / var(--gs-n, ${N})), #33285A; box-shadow: 0 4px 0 var(--gs-sh), inset 0 -4px 0 rgba(0, 0, 0, .25); touch-action: none; user-select: none; -webkit-user-select: none; }
  [data-theme="dark"] .gs { --gs-sh: rgba(0, 0, 0, .6); }
  .gs-in { position: absolute; inset: var(--g); }
  .gs-t { position: absolute; left: 0; top: 0; width: calc(100% / var(--gs-n, ${N})); height: calc(100% / var(--gs-n, ${N})); transform: translate(calc(var(--x) * 100%), calc(var(--y) * 100%)); transition: transform .17s ease-in; cursor: pointer; }
  .gs-t.fall { transition-duration: var(--fd, .22s); transition-timing-function: cubic-bezier(.4, 0, .9, .6); }
  .gs-t.still { transition: none; }
  .gs-t svg { position: absolute; inset: 8%; width: 84%; height: 84%; overflow: visible; transition: transform .12s; }
  .gs-t.sel svg { transform: scale(1.16); filter: drop-shadow(0 0 6px rgba(255, 255, 255, .9)); }
  .gs-t.sel.held { outline: 3px dashed var(--hi, #F2C641); outline-offset: -3px; border-radius: 30%; }
  .gs-t.hint svg { animation: gshint .7s ease-in-out 2; }
  .gs-t.pop svg { animation: gspop .22s ease-in forwards; }
  .gs-t.born svg { animation: pop .25s var(--ease); }
  @keyframes gspop { 0% { transform: scale(1.15); filter: brightness(1.8); } 100% { transform: scale(0); opacity: 0; } }
  @keyframes gshint { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.2) rotate(8deg); } }
  .gs-beam { position: absolute; z-index: 3; pointer-events: none; background: linear-gradient(90deg, transparent, #fff 30%, #FFF3B0 50%, #fff 70%, transparent); animation: gsbeam .32s ease-out forwards; }
  .gs-beam.v { background: linear-gradient(180deg, transparent, #fff 30%, #FFF3B0 50%, #fff 70%, transparent); }
  @keyframes gsbeam { 0% { opacity: 1; } 100% { opacity: 0; } }
  .gs-boom { position: absolute; z-index: 3; pointer-events: none; border-radius: 50%; background: radial-gradient(circle, #fff 0 20%, rgba(255, 220, 120, .8) 45%, transparent 70%); animation: gsboom .35s ease-out forwards; }
  @keyframes gsboom { 0% { transform: scale(.3); opacity: 1; } 100% { transform: scale(1.2); opacity: 0; } }
  .gs-fx { position: absolute; z-index: 4; pointer-events: none; transform: translate(-50%, -50%); font-weight: 850; font-size: clamp(16px, 5vw, 22px); color: #fff; white-space: nowrap;
    text-shadow: 0 2px 0 var(--ill-ink), 2px 0 0 var(--ill-ink), -2px 0 0 var(--ill-ink), 0 -2px 0 var(--ill-ink); animation: gsup .8s ease-out forwards; }
  .gs-fx.big { font-size: clamp(22px, 7vw, 32px); color: var(--p-yellow); }
  @keyframes gsup { 0% { opacity: 0; margin-top: 8px; } 20% { opacity: 1; } 100% { opacity: 0; margin-top: -40px; } }
  .gs-hint { font-size: 12.5px; color: var(--muted); text-align: center; }
  `;
  /* Six gems, each with its own colour and shape (also clear without colour vision). */
  const K = '#231F2A';
  const GEMS = [
    ['#D6453D', '<path d="M20 3l15 17-15 17L5 20z"/>'],
    ['#3A78C9', '<circle cx="20" cy="20" r="15.5"/>'],
    ['#4E9F5E', '<rect x="5" y="5" width="30" height="30" rx="6"/>'],
    ['#F2C641', '<path d="M20 4l16 29H4z"/>'],
    ['#9B6FE0', '<path d="M20 3.5l14.5 8.4v16.2L20 36.5 5.5 28.1V11.9z"/>'],
    ['#EE8E33', '<path d="M20 3l4.8 10.3 11.2 1.4-8.3 7.7 2.2 11.1L20 28l-9.9 5.5 2.2-11.1L4 14.7l11.2-1.4z"/>'],
  ];
  const gemSvg = (c, sp) => {
    const [col, shape] = GEMS[c];
    const extra = sp === 'h' ? `<path d="M7 16h26M7 24h26" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`
      : sp === 'v' ? `<path d="M16 7v26M24 7v26" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`
        : sp === 'b' ? `<circle cx="20" cy="20" r="7" fill="#fff" stroke="${K}" stroke-width="2"/><circle cx="20" cy="20" r="3" fill="${col}"/>` : '';
    return `<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="${col}" stroke="${K}" stroke-width="2.4" stroke-linejoin="round">${shape}</g>` +
      `<path d="M13 11.5l4-2" stroke="rgba(255,255,255,.75)" stroke-width="2.6" stroke-linecap="round"/>${extra}</svg>`;
  };
  const MODES = { moves: 25, blitz: 60 };
  /* Sandbox values (docs/game-contract.md). Moves, time and the hint are read where they are used, so the sliders work
     at once; the board and the gems are laid out at the start. */
  const TUNE = [
    { key: 'size', name: T('Board size', 'Bordgrootte'), min: 5, max: 10, step: 1, def: N, restart: true, fmt: (v) => v + '×' + v },
    { key: 'cols', name: T('Kinds of gems', 'Soorten stenen'), desc: T('Fewer kinds make rows and chain reactions easier.', 'Met minder soorten maak je makkelijker rijen en kettingreacties.'), min: 3, max: COLS, step: 1, def: COLS, restart: true },
    { key: 'moves', name: T('Moves', 'Zetten'), desc: T('The moves you get in the 25 moves mode.', 'De zetten die je krijgt in de stand 25 zetten.'), min: 5, max: 80, step: 1, def: MODES.moves },
    { key: 'time', name: T('Blitz time', 'Blitztijd'), min: 10, max: 180, step: 5, def: MODES.blitz, fmt: (v) => v + ' s' },
    { key: 'hint', name: T('Hint after', 'Hint na'), desc: T('Seconds without a move before a swap lights up.', 'Seconden zonder zet voordat een wissel oplicht.'), min: 2, max: 30, step: 1, def: 7, fmt: (v) => v + ' s' },
  ];

  App.register({
    id: 'gem-swap', name: T('Gem Swap', 'Edelstenen'), cat: 'puzzle',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing.') }],
    desc: T('Swap gems to make rows of three and set off chain reactions.', 'Wissel stenen om rijen van drie te maken en kettingreacties te ontketenen.'),
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with the board size, the kinds of gems, the moves, the Blitz time and the hint.', 'Zandbak: speel met de bordgrootte, de soorten stenen, de zetten, de Blitztijd en de hint.') }],
    tune: TUNE,
    tags: 'match 3 drie op een rij edelstenen wisselen gems swap combo cascade',
    daily: true,
    score: { unit: 'points', better: 'max' },
    icon: '<path d="M7 3l4 4.5L7 12 3 7.5z"/><circle cx="17" cy="7.5" r="3.6"/><rect x="3.5" y="14" width="7" height="7" rx="1.5"/><path d="M17 13.5l4 7h-8z"/>',
    bestLabel: (rec) => { const v = rec.get('best:moves', null); return v != null ? T('Best ', 'Record ') + App.fmtNum(v) : null; },
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Move the cursor', 'Cursor verplaatsen') },
      { keys: ['Enter', 'Space'], pad: 'A', do: T('Pick up the gem; the next arrow swaps it', 'Steen oppakken; de volgende pijl wisselt hem') },
      { keys: 'Shift+Arrows', do: T('Swap right away', 'Meteen wisselen') },
    ],
    help: T(`<p>Swap two neighbouring gems by swiping, or by tapping one gem and then the other. A swap only counts when it makes a row or column of <b>three or more</b> of the same gem.</p>
      <p>Matched gems disappear, the rest fall down and new gems drop in. Chain reactions score more and more points.</p>
      <h3>Special gems</h3><ul><li><b>Four in a row</b> makes a striped gem. When it goes, it clears its whole row or column.</li><li><b>Five in a row</b>, or an <b>L or T shape</b>, makes a bomb. It blows up everything around it, and you can swap a bomb with any gem to set it off.</li></ul>
      <h3>Variants</h3><ul><li><b>25 moves</b>: score as much as you can in 25 swaps.</li><li><b>Blitz</b>: as many points as you can in 60 seconds.</li></ul>`,
    `<p>Wissel twee stenen die naast elkaar liggen door te vegen, of door eerst de ene en dan de andere aan te tikken. Een wissel telt alleen als er een rij of kolom van <b>drie of meer</b> dezelfde stenen ontstaat.</p>
      <p>Die stenen verdwijnen, de rest valt naar beneden en er vallen nieuwe stenen bij. Kettingreacties leveren steeds meer punten op.</p>
      <h3>Speciale stenen</h3><ul><li><b>Vier op een rij</b> maakt een gestreepte steen. Verdwijnt die, dan gaat zijn hele rij of kolom mee.</li><li><b>Vijf op een rij</b>, of een <b>L- of T-vorm</b>, maakt een bom. Die blaast alles eromheen weg, en je kunt een bom met elke steen wisselen om hem te laten ontploffen.</li></ul>
      <h3>Varianten</h3><ul><li><b>25 zetten</b>: scoor zoveel mogelijk in 25 wissels.</li><li><b>Blitz</b>: zoveel mogelijk punten in 60 seconden.</li></ul>`),
    achievements: [
      { id: 'cascade5', name: T('Chain reaction', 'Kettingreactie'), desc: T('Get a cascade of 5 in one move.', 'Haal een kettingreactie van 5 in één zet.'), icon: 'bolt', test: (e) => e.data && e.data.maxCascade >= 5 },
      { id: 'bomb', name: T('Kaboom', 'Kaboem'), desc: T('Set off 5 bombs in one game.', 'Laat 5 bommen ontploffen in één potje.'), icon: 'flame', test: (e) => e.data && e.data.bombs >= 5 },
      { id: 'p5000', name: T('Treasure hunter', 'Schattenjager'), desc: T('Score 5,000 points in 25 moves.', 'Scoor 5.000 punten in 25 zetten.'), icon: 'star', test: (e) => e.data && e.data.mode === 'moves' && e.score >= 5000 },
      { id: 'p10000', name: T('Crown jewels', 'Kroonjuwelen'), desc: T('Score 10,000 points in one game.', 'Scoor 10.000 punten in één potje.'), icon: 'crown', test: (e) => e.score >= 10000 },
      { id: 'blitz', name: T('Lightning hands', 'Bliksemhanden'), desc: T('Score 4,000 points in Blitz.', 'Scoor 4.000 punten in Blitz.'), icon: 'clock', test: (e) => e.data && e.data.mode === 'blitz' && e.score >= 4000 },
    ],
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const mode = ctx.option('mode', 'moves');
      const best = ctx.best(mode) || 0;
      // this game's board and gems (N and COLS shadow the module's 8 and 6)
      const N = ctx.tune('size'), COLS = ctx.tune('cols');
      let used = 0, moves = ctx.tune('moves'), timeLeft = ctx.tune('time'), score = 0, busy = false, over = false, sel = null, nextId = 1;
      let maxCascade = 0, bombs = 0, stripes = 0, started = false, idleT = 0, hinted = false;

      const bar = ctx.bar([{ key: 's', label: 'Score', value: 0, hl: true }, { key: 'm', label: mode === 'blitz' ? T('Time', 'Tijd') : T('Moves', 'Zetten'), value: mode === 'blitz' ? timeLeft + ' s' : moves }, { key: 'b', label: T('Best', 'Record'), value: best ? App.fmtNum(best) : '–' }]);
      const inner = h('div', { class: 'gs-in' });
      const board = h('div', { class: 'gs board', role: 'grid', 'aria-label': T('Gems', 'Edelstenen'), style: { '--gs-n': N } }, inner);
      const newBtn = ctx.btn(T('New game', 'Nieuw spel'), () => { if (score && !over) finish(T('Stopped', 'Gestopt')); else ctx.restart(); }, 'ghost', 'restart');
      root.append(bar, h('div', { class: 'g-row' }, ctx.optionSeg('mode', [['moves', T('25 moves', '25 zetten')], ['blitz', T('Blitz · 60 s', 'Blitz · 60 s')]], 'moves')),
        h('div', { class: 'gs-wrap' }, board, h('div', { class: 'g-row' }, newBtn), h('div', { class: 'gs-hint' }, T('Swipe a gem, or tap two neighbours to swap them', 'Veeg een steen, of tik twee buren aan om ze te wisselen'))));

      /* grid[y][x] = { c, sp, el } or null */
      const grid = ctx.range(N).map(() => Array(N).fill(null));
      const at = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? grid[y][x] : null);
      const wait = (ms) => new Promise((res) => ctx.timeout(res, ms));
      const pos = (gm, x, y) => { gm.x = x; gm.y = y; gm.el.style.setProperty('--x', x); gm.el.style.setProperty('--y', y); };
      function make(c, sp, x, y) {
        const gm = { id: nextId++, c, sp: sp || null, el: h('div', { class: 'gs-t', html: gemSvg(c, sp) }) };
        gm.el.gem = gm;
        pos(gm, x, y);
        inner.appendChild(gm.el);
        return gm;
      }
      function setSpecial(gm, sp) { gm.sp = sp; gm.el.innerHTML = gemSvg(gm.c, sp); gm.el.classList.remove('born'); void gm.el.offsetWidth; gm.el.classList.add('born'); }

      // start: random gems without ready-made rows (again = recolour the gems on the board)
      function fill(again) {
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          let c;
          do c = ctx.rand(COLS);
          while ((x >= 2 && grid[y][x - 1].c === c && grid[y][x - 2].c === c) || (y >= 2 && grid[y - 1][x].c === c && grid[y - 2][x].c === c));
          if (!again) grid[y][x] = make(c, null, x, y);
          else { const gm = grid[y][x]; gm.c = c; gm.sp = null; gm.el.innerHTML = gemSvg(c, null); }
        }
      }
      fill(false);

      /** All runs of 3+ in rows and columns. */
      function runs() {
        const out = [];
        for (let y = 0; y < N; y++) for (let x = 0; x < N;) {
          const c = grid[y][x] && grid[y][x].c;
          let e = x + 1;
          while (e < N && grid[y][e] && grid[y][e].c === c) e++;
          if (c != null && e - x >= 3) out.push({ dir: 'h', cells: ctx.range(e - x).map((k) => [x + k, y]) });
          x = e;
        }
        for (let x = 0; x < N; x++) for (let y = 0; y < N;) {
          const c = grid[y][x] && grid[y][x].c;
          let e = y + 1;
          while (e < N && grid[e][x] && grid[e][x].c === c) e++;
          if (c != null && e - y >= 3) out.push({ dir: 'v', cells: ctx.range(e - y).map((k) => [x, y + k]) });
          y = e;
        }
        return out;
      }
      function swapCells(a, b) {
        const ga = grid[a[1]][a[0]], gb = grid[b[1]][b[0]];
        grid[a[1]][a[0]] = gb; grid[b[1]][b[0]] = ga;
        if (gb) pos(gb, a[0], a[1]);
        if (ga) pos(ga, b[0], b[1]);
      }
      /** A swap that would make a row, or null when there is none. */
      function findMove() {
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
          const b = [x + dx, y + dy];
          if (b[0] >= N || b[1] >= N) continue;
          const ga = grid[y][x], gb = grid[b[1]][b[0]];
          if (ga.sp === 'b' || gb.sp === 'b') return [[x, y], b];
          [grid[y][x], grid[b[1]][b[0]]] = [gb, ga];
          const ok = runs().length > 0;
          [grid[y][x], grid[b[1]][b[0]]] = [ga, gb];
          if (ok) return [[x, y], b];
        }
        return null;
      }

      const fx = (text, x, y, big) => { const el = h('div', { class: 'gs-fx' + (big ? ' big' : ''), style: { left: Math.max(12, Math.min(88, ((x + 0.5) / N) * 100)) + '%', top: Math.max(6, ((y + 0.5) / N) * 100) + '%' } }, text); inner.appendChild(el); ctx.timeout(() => el.remove(), 820); };
      function beam(dir, k) {
        const el = h('div', { class: 'gs-beam' + (dir === 'v' ? ' v' : ''), style: dir === 'h' ? { left: 0, right: 0, top: (k / N) * 100 + 2 + '%', height: 100 / N - 4 + '%' } : { top: 0, bottom: 0, left: (k / N) * 100 + 2 + '%', width: 100 / N - 4 + '%' } });
        inner.appendChild(el); ctx.timeout(() => el.remove(), 340);
      }
      function boom(x, y) {
        const el = h('div', { class: 'gs-boom', style: { left: ((x - 1) / N) * 100 + '%', top: ((y - 1) / N) * 100 + '%', width: 300 / N + '%', height: 300 / N + '%' } });
        inner.appendChild(el); ctx.timeout(() => el.remove(), 360);
      }

      /** Clears matches (and special gems) until the board is still. moved = the cells of the swap. */
      async function resolve(moved, forced) {
        let level = 0;
        for (;;) {
          const rs = runs();
          const clear = new Map(); // key → [x, y]
          const create = []; // [x, y, colour, special]
          const key = (x, y) => y * N + x;
          if (forced) { forced.forEach(([x, y]) => clear.set(key(x, y), [x, y])); forced = null; }
          // cells that are in a horizontal and a vertical run: L/T shape → bomb
          const hs = new Set(), vs = new Set();
          rs.forEach((r) => r.cells.forEach(([x, y]) => (r.dir === 'h' ? hs : vs).add(key(x, y))));
          const used = new Set();
          for (const k of hs) if (vs.has(k) && !used.has(k)) { const x = k % N, y = (k - x) / N; create.push([x, y, grid[y][x].c, 'b']); used.add(k); }
          for (const r of rs) {
            r.cells.forEach(([x, y]) => clear.set(key(x, y), [x, y]));
            if (r.cells.some(([x, y]) => used.has(key(x, y)))) continue;
            if (r.cells.length >= 4) {
              const pick = r.cells.find(([x, y]) => moved && moved.some((m) => m[0] === x && m[1] === y)) || r.cells[Math.floor(r.cells.length / 2)];
              create.push([pick[0], pick[1], grid[pick[1]][pick[0]].c, r.cells.length >= 5 ? 'b' : r.dir]);
            }
          }
          if (!clear.size) break;
          level++;
          // special gems that get cleared go off and take more with them
          const queue = [...clear.values()];
          const fired = new Set();
          while (queue.length) {
            const [x, y] = queue.pop();
            const gm = grid[y][x];
            if (!gm || !gm.sp || fired.has(gm.id)) continue;
            fired.add(gm.id);
            const extra = [];
            if (gm.sp === 'h') { for (let i = 0; i < N; i++) extra.push([i, y]); beam('h', y); stripes++; }
            else if (gm.sp === 'v') { for (let i = 0; i < N; i++) extra.push([x, i]); beam('v', x); stripes++; }
            else { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy)) extra.push([x + dx, y + dy]); boom(x, y); bombs++; ctx.vibrate(25); }
            for (const [ex, ey] of extra) if (!clear.has(key(ex, ey))) { clear.set(key(ex, ey), [ex, ey]); queue.push([ex, ey]); }
          }
          // points
          const gain = clear.size * 10 * level + create.length * 30;
          score += gain;
          maxCascade = Math.max(maxCascade, level);
          const cx = [...clear.values()].reduce((a, [x]) => a + x, 0) / clear.size, cy = [...clear.values()].reduce((a, [, y]) => a + y, 0) / clear.size;
          fx('+' + gain + (level > 1 ? '  ×' + level : ''), cx, cy, level > 2 || clear.size >= 8);
          ctx.tone(440 + Math.min(level, 8) * 110, 0.08, 'triangle', 0.06);
          if (fired.size) ctx.tone(160, 0.18, 'sawtooth', 0.04);
          update();
          // pop
          for (const [x, y] of clear.values()) {
            const gm = grid[y][x];
            if (!gm) continue;
            const keep = create.find((c) => c[0] === x && c[1] === y);
            if (keep) { setSpecial(gm, keep[3]); gm.c = keep[2]; continue; }
            gm.el.classList.add('pop');
            grid[y][x] = null;
            ctx.timeout(() => gm.el.remove(), 230);
          }
          await wait(230);
          // fall
          let maxDrop = 0;
          for (let x = 0; x < N; x++) {
            let w = N - 1;
            for (let y = N - 1; y >= 0; y--) {
              const gm = grid[y][x];
              if (!gm) continue;
              if (w !== y) { grid[w][x] = gm; grid[y][x] = null; gm.el.classList.add('fall'); gm.el.style.setProperty('--fd', (0.12 + (w - y) * 0.045) + 's'); pos(gm, x, w); maxDrop = Math.max(maxDrop, w - y); }
              w--;
            }
            const missing = w + 1;
            for (let k = 0; k < missing; k++) {
              const y = w - k;
              const gm = make(ctx.rand(COLS), null, x, y - missing);
              gm.el.classList.add('still');
              grid[y][x] = gm;
              maxDrop = Math.max(maxDrop, missing);
              requestAnimationFrame(() => requestAnimationFrame(() => { gm.el.classList.remove('still'); gm.el.classList.add('fall'); gm.el.style.setProperty('--fd', (0.12 + missing * 0.045) + 's'); pos(gm, x, y); }));
            }
          }
          await wait(140 + maxDrop * 45 + 60);
          inner.querySelectorAll('.fall').forEach((el) => el.classList.remove('fall'));
          moved = null;
        }
        return level;
      }
      async function trySwap(a, b) {
        if (busy || over || (mode === 'blitz' && started && timeLeft <= 0)) return;
        const ga = at(a[0], a[1]), gb = at(b[0], b[1]);
        if (!ga || !gb || Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return;
        busy = true; idleT = 0; clearHint();
        if (!started) { started = true; if (mode === 'blitz') startClock(); }
        swapCells(a, b);
        ctx.sfx.tap();
        await wait(180);
        const bombsIn = [ga, gb].filter((g) => g.sp === 'b');
        if (!runs().length && !bombsIn.length) {
          swapCells(a, b);
          ctx.sfx.soft();
          await wait(180);
          busy = false;
          return;
        }
        if (mode === 'moves') used++;
        update();
        const forced = bombsIn.map((g) => [g.x, g.y]);
        await resolve([a, b], forced.length ? forced : null);
        if (over) return;
        if (mode === 'moves' && moves <= 0) return finish(T('Out of moves', 'Zetten op'));
        if (mode === 'blitz' && timeLeft <= 0) return finish(T("Time's up", 'Tijd op'));
        if (!findMove()) await reshuffle();
        busy = false;
      }

      async function reshuffle() {
        ctx.toast(T('No moves left: shuffling', 'Geen zetten meer: schudden'));
        const all = [];
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) all.push(grid[y][x]);
        for (let tries = 0; tries < 50; tries++) {
          const order = ctx.shuffle(all.slice());
          for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) grid[y][x] = order[y * N + x];
          if (!runs().length && findMove()) break;
        }
        // a small board with many kinds can have no move in any order: then new gems, drawn like at the start
        for (let tries = 0; tries < 400 && (runs().length || !findMove()); tries++) fill(true);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) pos(grid[y][x], x, y);
        await wait(250);
      }

      function update() {
        if (mode === 'moves') moves = Math.max(0, ctx.tune('moves') - used); // the Sandbox slider works at once
        bar.set('s', App.fmtNum(score));
        bar.set('m', mode === 'blitz' ? Math.max(0, Math.ceil(timeLeft)) + ' s' : moves);
        if (score > best && best) bar.set('b', App.fmtNum(score));
      }
      function startClock() {
        const t0 = performance.now();
        const id = ctx.interval(() => {
          if (over) return clearInterval(id);
          timeLeft = Math.max(0, ctx.tune('time') - (performance.now() - t0) / 1000);
          update();
          if (timeLeft <= 5 && timeLeft > 0 && Math.abs(timeLeft - Math.round(timeLeft)) < 0.13) ctx.tone(900, 0.04, 'square', 0.02);
          if (timeLeft <= 0 && !busy) { clearInterval(id); finish(T("Time's up", 'Tijd op')); }
        }, 250);
      }
      function finish(title) {
        if (over) return;
        over = true; busy = true;
        ctx.setBest(mode, score, 'max');
        ctx.finish({
          win: score > 0 ? true : undefined, score,
          data: { mode, maxCascade, bombs, stripes },
          title: score > best && best ? T('New best', 'Nieuw record') : title,
          text: T('Longest chain reaction: ' + maxCascade + '.', 'Langste kettingreactie: ' + maxCascade + '.'),
          stats: [['Score', App.fmtNum(score)], [T('Best chain', 'Langste ketting'), maxCascade ? '×' + maxCascade : '–'], [T('Bombs', 'Bommen'), bombs]],
        });
      }

      // hint after a while without moving
      function clearHint() { inner.querySelectorAll('.hint').forEach((el) => el.classList.remove('hint')); hinted = false; }
      ctx.interval(() => {
        if (busy || over) return;
        idleT += 1;
        if (idleT >= ctx.tune('hint') && !hinted) { const m = findMove(); if (m) { hinted = true; m.forEach(([x, y]) => grid[y][x].el.classList.add('hint')); ctx.timeout(clearHint, 1500); } idleT = 0; }
      }, 1000);

      // input: swipe or two taps
      let down = null;
      const cellOf = (e) => { const r = inner.getBoundingClientRect(); return [Math.floor(((e.clientX - r.left) / r.width) * N), Math.floor(((e.clientY - r.top) / r.height) * N)]; };
      const select = (c) => { if (sel) { const g0 = at(sel[0], sel[1]); if (g0) g0.el.classList.remove('sel'); } sel = c; if (c) { const g1 = at(c[0], c[1]); if (g1) g1.el.classList.add('sel'); } };
      ctx.on(board, 'pointerdown', (e) => {
        if (busy || over) return;
        e.preventDefault();
        const c = cellOf(e);
        if (!at(c[0], c[1])) return;
        down = { c, x: e.clientX, y: e.clientY, done: false };
      });
      ctx.on(board, 'pointermove', (e) => {
        if (!down || down.done) return;
        const dx = e.clientX - down.x, dy = e.clientY - down.y, cs = inner.getBoundingClientRect().width / N;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < cs * 0.35) return;
        down.done = true;
        const [x, y] = down.c;
        const to = Math.abs(dx) > Math.abs(dy) ? [x + Math.sign(dx), y] : [x, y + Math.sign(dy)];
        select(null);
        trySwap(down.c, to);
      });
      ctx.on(window, 'pointerup', () => {
        if (!down) return;
        const d = down; down = null;
        if (d.done) return;
        if (sel && Math.abs(sel[0] - d.c[0]) + Math.abs(sel[1] - d.c[1]) === 1) { const a = sel; select(null); trySwap(a, d.c); }
        else if (sel && sel[0] === d.c[0] && sel[1] === d.c[1]) select(null);
        else { select(d.c); ctx.sfx.tap(); }
      });
      ctx.on(board, 'touchmove', (e) => e.preventDefault(), { passive: false });
      // keyboard: arrows move a cursor, Enter picks up the gem (or Shift+arrow) and the next arrow swaps
      let held = false;
      const hold = (v) => { held = v; const g = sel && at(sel[0], sel[1]); if (g) g.el.classList.toggle('held', v); };
      ctx.keys((e) => {
        const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        if ((e.key === 'Enter' || e.key === ' ') && sel) { e.preventDefault(); hold(!held); ctx.sfx.tap(); return; }
        if (dirs[e.key]) {
          e.preventDefault();
          const cur = sel || [3, 3];
          const nx = Math.max(0, Math.min(N - 1, cur[0] + dirs[e.key][0])), ny = Math.max(0, Math.min(N - 1, cur[1] + dirs[e.key][1]));
          if ((e.shiftKey || held) && sel) { hold(false); select(null); trySwap(cur, [nx, ny]); } else select([nx, ny]);
        }
      });

      if (!findMove()) reshuffle();
      update();
    },
  });
})();
