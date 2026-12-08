/* Link Up: a path puzzle on a square grid. Every pair of numbered dots must be joined by
   a line through neighbouring cells; lines can't cross and together they fill the whole board.
   Puzzles are generated from ctx.rng: a random path through every cell (backbite moves on a
   serpentine) is cut into pieces of at least three cells, and only the ends of each piece are shown.
   Any full, valid solution counts, not just the generated one. */
(function (App) {
  'use strict';
  const T = App.T;
  /* Pair colours: the illustrated palette, plus a sky blue and a lilac grey for the biggest boards.
     Each dot also carries its number, so colours never have to be told apart on their own. */
  const COLORS = ['#D6453D', '#3A78C9', '#F2C641', '#4E9F5E', '#7B5CC8', '#EE8E33', '#E0679A', '#2E9C9A', '#22324F', '#A8743F', '#86BDE8', '#A49CB4'];
  const NOTES = [523, 587, 659, 784, 880, 988, 1047, 1175, 1319, 1568, 1760, 1976];
  const SIZES = [[5, '5×5'], [6, '6×6'], [7, '7×7'], [8, '8×8']];
  const css = `
  .lu-board { position: relative; width: min(100%, 460px); aspect-ratio: 1; box-sizing: border-box; padding: clamp(6px, 2vw, 10px); border: 2px solid var(--ill-ink); border-radius: 16px;
    background: var(--p-paper); box-shadow: inset 0 -4px 0 color-mix(in srgb, var(--ill-ink) 10%, transparent), 0 4px 0 var(--lu-sh, var(--ill-shadow));
    touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; outline: none; cursor: pointer; }
  [data-theme="dark"] .lu-board { --lu-sh: rgba(0, 0, 0, .55); background: color-mix(in srgb, var(--p-paper) 88%, var(--p-navy)); }
  .lu-board:focus-visible { box-shadow: 0 0 0 3px var(--accent), 0 4px 0 var(--lu-sh, var(--ill-shadow)); }
  .lu-board svg { display: block; width: 100%; height: 100%; overflow: visible; }
  .lu-cell { fill: color-mix(in srgb, var(--ill-ink) 4%, transparent); }
  .lu-gl { stroke: color-mix(in srgb, var(--ill-ink) 13%, transparent); stroke-width: .03; }
  .lu-fill { fill-opacity: .2; transition: fill-opacity .2s; }
  .lu-out { fill: none; stroke: var(--ill-ink); stroke-width: .44; stroke-linecap: round; stroke-linejoin: round; }
  .lu-line { fill: none; stroke-width: .3; stroke-linecap: round; stroke-linejoin: round; }
  .lu-halo { fill-opacity: .22; pointer-events: none; }
  .lu-dot { transform-box: fill-box; transform-origin: center; }
  .lu-dot .lu-dsh { fill: var(--ill-ink); }
  .lu-dot .lu-dc { stroke: var(--ill-ink); stroke-width: .07; }
  .lu-dot .lu-gli { fill: none; stroke: rgba(255, 255, 255, .55); stroke-width: .06; stroke-linecap: round; }
  .lu-dot text { font-size: .36px; font-weight: 900; fill: #fff; stroke: var(--ill-ink); stroke-width: .09px; paint-order: stroke; text-anchor: middle; dominant-baseline: central; pointer-events: none; }
  .lu-dot.on { animation: lu-pop .38s var(--ease); }
  .lu-ring { fill: none; stroke-width: .08; transform-box: fill-box; transform-origin: center; animation: lu-ring .5s ease-out forwards; pointer-events: none; }
  .lu-cur { fill: none; stroke: var(--ill-ink); stroke-width: .07; stroke-dasharray: .16 .1; opacity: 0; pointer-events: none; }
  .lu-board.kb .lu-cur { opacity: .85; }
  .lu-board.won .lu-dot { animation: lu-wave .6s var(--ease) both; animation-delay: var(--d); }
  .lu-board.won .lu-fill { fill-opacity: .34; }
  .lu-keys { font-size: 12px; color: var(--muted); text-align: center; max-width: 460px; }
  @media (pointer: coarse) { .lu-keys { display: none; } }
  @keyframes lu-pop { 0% { transform: scale(1); } 45% { transform: scale(1.32); } 100% { transform: scale(1); } }
  @keyframes lu-ring { from { transform: scale(.7); opacity: .9; } to { transform: scale(1.9); opacity: 0; } }
  @keyframes lu-wave { 0%, 100% { transform: translateY(0) scale(1); } 40% { transform: translateY(-.14px) scale(1.25); } }
  @media (prefers-reduced-motion: reduce) { .lu-dot.on, .lu-board.won .lu-dot, .lu-ring { animation: none !important; } }
  `;

  /* ---------- generator ---------- */
  /** Random full partition of an n×n grid into k paths of at least 3 cells, from rng. */
  function generate(n, k, rng) {
    const N = n * n;
    const nb = (i) => { const r = (i / n) | 0, c = i % n, o = []; if (r > 0) o.push(i - n); if (r < n - 1) o.push(i + n); if (c > 0) o.push(i - 1); if (c < n - 1) o.push(i + 1); return o; };
    const path = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) path.push(r * n + (r % 2 ? n - 1 - c : c));
    const pos = new Int32Array(N);
    path.forEach((x, i) => (pos[x] = i));
    const rev = (a, b) => { for (; a < b; a++, b--) { const t = path[a]; path[a] = path[b]; path[b] = t; pos[path[a]] = a; pos[path[b]] = b; } };
    const backbite = (times) => {
      for (let t = 0; t < times; t++) {
        if (rng.next() < 0.5) {
          const opts = nb(path[0]), j = pos[opts[rng.int(opts.length)]];
          if (j > 1) rev(0, j - 1);
        } else {
          const opts = nb(path[N - 1]), j = pos[opts[rng.int(opts.length)]];
          if (j < N - 2) rev(j + 1, N - 1);
        }
      }
    };
    const adj = (a, b) => Math.abs(((a / n) | 0) - ((b / n) | 0)) + Math.abs((a % n) - (b % n)) === 1;
    backbite(N * 30);
    let best = null, bestBad = Infinity;
    for (let tries = 0; tries < 60 && bestBad > 0; tries++) {
      if (tries) backbite(N * 4);
      // lengths: 3 each, the rest spread with random weights so some lines are long and winding
      const len = Array(k).fill(3), w = len.map(() => 0.25 + rng.next());
      const tw = w.reduce((a, b) => a + b, 0);
      for (let e = N - 3 * k; e > 0; e--) { let x = rng.next() * tw, i = 0; while (x > w[i] && i < k - 1) x -= w[i++]; len[i]++; }
      const segs = [];
      let at = 0;
      len.forEach((l) => { segs.push(path.slice(at, at + l)); at += l; });
      // a pair whose dots touch while its line is longer invites a shortcut: avoid those
      const bad = segs.filter((s) => s.length > 3 && adj(s[0], s[s.length - 1])).length;
      if (bad < bestBad) { bestBad = bad; best = segs; }
    }
    return rng.shuffle(best).map((s) => [s[0], s[s.length - 1]]);
  }

  /* ---------- levels: four worlds, one per board size ---------- */
  const LEVELS = (() => {
    const out = [];
    [[5, [6, 6, 6, 5, 6, 5, 5, 5, 5, 5, 4, 5, 4, 4, 4]], [6, [8, 8, 7, 8, 7, 7, 7, 6, 7, 6, 6, 6, 6, 5, 5]],
      [7, [10, 9, 9, 9, 8, 9, 8, 8, 8, 7, 8, 7, 7, 7, 6]], [8, [12, 11, 11, 10, 11, 10, 10, 9, 10, 9, 9, 9, 8, 8, 8]]]
      .forEach(([size, ks]) => ks.forEach((pairs) => out.push({ size, pairs })));
    return out;
  })();

  App.register({
    id: 'link-up',
    name: T('Link Up', 'Lijntjes'),
    cat: 'puzzle',
    by: 'IAMichan',
    added: '2026-12-08',
    desc: T('Join every pair of dots and fill the whole board with lines.', 'Verbind elk paar stippen en vul het hele bord met lijntjes.'),
    tags: 'numberlink lines paths pipes connect dots lijnen paden verbinden stippen',
    badge: T('New', 'Nieuw'),
    daily: true,
    score: { unit: 'moves', better: 'min' },
    icon: '<circle cx="6" cy="6" r="2.4"/><circle cx="18" cy="18" r="2.4"/><path d="M8.4 6H14a4 4 0 0 1 4 4v5.6"/><circle cx="6" cy="17" r="1.6"/><path d="M6 15.4V11"/>',
    art: (function () {
      const K = '#231F2A', O = `stroke="${K}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
      const dbl = (d, col) => `<path d="${d}" fill="none" stroke="${K}" stroke-width="7.6" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<path d="${d}" fill="none" stroke="${col}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
      const dot = (x, y, c) => `<circle cx="${x}" cy="${y + 1.4}" r="4.6" fill="${K}"/><circle cx="${x}" cy="${y}" r="4.6" fill="${c}" ${O}/>` +
        `<path d="M${x - 2.4} ${y - 1}a2.8 2.8 0 0 1 2-2" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.5" stroke-linecap="round"/>`;
      return `<rect x="1" y="1" width="46" height="46" rx="11" fill="#3A78C9" ${O}/>` +
        `<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)"/>` +
        `<ellipse cx="24" cy="42" rx="16" ry="2.6" fill="rgba(35,31,42,.24)"/>` +
        `<rect x="7" y="6.5" width="34" height="34" rx="6" fill="#FBF6EA" ${O}/>` +
        `<path d="M18.3 8v31M29.7 8v31M8.5 17.8h31M8.5 29.2h31" stroke="rgba(35,31,42,.13)" stroke-width="1"/>` +
        dbl('M13 12.5V35h11.3', '#D6453D') + dbl('M24.3 23.8V12.5h11.3V35', '#F2C641') +
        dot(13, 12.5, '#D6453D') + dot(24.3, 35, '#D6453D') + dot(24.3, 23.8, '#F2C641') + dot(35.6, 35, '#F2C641');
    })(),
    bestLabel: (rec) => { const v = rec.get('stat:wins', 0); return v ? T(v + ' solved', v + ' opgelost') : null; },
    help: T(`<p>Every coloured dot has a twin with the same number. Drag from a dot to draw a line through neighbouring cells (up, down, left or right) to its twin.</p>
      <ul><li>Lines can't cross. Draw over another line and you cut it; back off and it comes back.</li>
      <li>Drag back along your own line to undo part of it. Tap a dot to clear its line.</li>
      <li>The puzzle is solved when every pair is joined <b>and</b> every cell is filled.</li></ul>
      <p>A move is a stroke with a different colour than the last one, so one stroke per pair is perfect. On a keyboard, the arrow keys move the cursor; Enter or Space picks up a dot or line, then the arrows draw. Enter again lets go.</p>
      <p>In the <b>levels</b> the boards grow from 5×5 to 8×8. The fewer moves, the more stars.</p>`,
    `<p>Elke gekleurde stip heeft een tweeling met hetzelfde nummer. Sleep vanaf een stip om een lijntje door aangrenzende vakjes (boven, onder, links of rechts) naar zijn tweeling te trekken.</p>
      <ul><li>Lijntjes mogen elkaar niet kruisen. Teken je over een ander lijntje, dan knip je het door; ga je terug, dan komt het weer terug.</li>
      <li>Sleep terug over je eigen lijntje om een stuk ongedaan te maken. Tik op een stip om zijn lijntje te wissen.</li>
      <li>De puzzel is opgelost als elk paar verbonden is <b>en</b> elk vakje gevuld is.</li></ul>
      <p>Een zet is een streek met een andere kleur dan de vorige, dus één streek per paar is perfect. Op een toetsenbord verplaatsen de pijltjes de cursor; Enter of Spatie pakt een stip of lijntje op, daarna tekenen de pijltjes. Nog een keer Enter laat los.</p>
      <p>In de <b>levels</b> groeit het bord van 5×5 naar 8×8. Hoe minder zetten, hoe meer sterren.</p>`),
    css,
    levels: {
      count: LEVELS.length,
      get(k) {
        const L = LEVELS[k - 1], p = L.pairs;
        return {
          options: { size: L.size, pairs: p },
          goal: T('Join ' + p + ' pairs on ' + L.size + '×' + L.size, 'Verbind ' + p + ' paren op ' + L.size + '×' + L.size),
          stars: (r) => (r.score <= p ? 3 : r.score <= p * 2 ? 2 : 1),
          starsText: T('Stars: 3★ = ' + p + ' moves · 2★ ≤ ' + p * 2 + ' moves', 'Sterren: 3★ = ' + p + ' zetten · 2★ ≤ ' + p * 2 + ' zetten'),
        };
      },
      worlds: [[T('Doodles', 'Krabbels'), 1], [T('Threads', 'Draadjes'), 16], [T('Wiring', 'Bedrading'), 31], [T('Tangle', 'Kluwen'), 46]],
    },
    achievements: [
      { id: 'steady', name: T('Steady hand', 'Vaste hand'), desc: T('Solve a 6×6 or bigger board with one stroke per pair.', 'Los een bord van 6×6 of groter op met één streek per paar.'), icon: 'starFill', test: (e) => e.win && e.data && e.data.n >= 6 && e.data.perfect },
      { id: 'quick', name: T('Quick draw', 'Vlotte pen'), desc: T('Solve a 7×7 or bigger board within 45 seconds.', 'Los een bord van 7×7 of groter op binnen 45 seconden.'), icon: 'bolt', test: (e) => e.win && e.data && e.data.n >= 7 && e.data.time < 45 },
      { id: 'wide', name: T('Wide open', 'Wijde vlakte'), desc: T('Solve an 8×8 board.', 'Los een bord van 8×8 op.'), icon: 'trophy', test: (e) => e.win && e.data && e.data.n >= 8 },
      { id: 'rainbow', name: T('Rainbow', 'Regenboog'), desc: T('Solve a puzzle with 11 or more pairs.', 'Los een puzzel op met 11 of meer paren.'), icon: 'star', test: (e) => e.win && e.data && e.data.pairs >= 11 },
      { id: 'w50', name: T('Line master', 'Lijnenmeester'), desc: T('Solve 50 puzzles.', 'Los 50 puzzels op.'), icon: 'crown', test: () => App.records('link-up').get('stat:wins', 0) >= 50 },
    ],

    mount(root, ctx) {
      const { h } = ctx;
      const isLevel = ctx.mode === 'level';
      const lockedOpt = (k) => ctx.locked && k in (ctx.session.options || {});
      let n = +ctx.option('size', 6);
      if (!(n >= 5 && n <= 8)) n = 6;
      const N = n * n;

      // puzzle: resume a saved game of the same size, otherwise generate one from the seed
      const st = ctx.load();
      const resume = st && st.v === 1 && st.n === n && Array.isArray(st.pairs) && st.pairs.length >= 2 && Array.isArray(st.paths) && st.paths.length === st.pairs.length && (!lockedOpt('pairs') || st.pairs.length === ctx.option('pairs', 0));
      let pairs;
      if (resume) pairs = st.pairs;
      else {
        const k = lockedOpt('pairs') ? ctx.option('pairs', 6) : { 5: 4 + ctx.rand(2), 6: 5 + ctx.rand(3), 7: 7 + ctx.rand(2), 8: 8 + ctx.rand(3) }[n];
        pairs = generate(n, Math.max(2, Math.min(COLORS.length, k, Math.floor(N / 3))), ctx.rng);
      }
      const K = pairs.length;
      const dotAt = new Int16Array(N).fill(-1);
      pairs.forEach(([a, b], c) => { dotAt[a] = c; dotAt[b] = c; });

      let paths = resume ? st.paths.map((p) => (Array.isArray(p) ? p.filter((x) => x >= 0 && x < N) : [])) : pairs.map(() => []);
      let moves = resume ? st.moves | 0 : 0, last = resume ? st.last : -1;
      let active = -1, base = null, before = '', done = false, t0 = 0;
      let cur = pairs[0][0], prevConn = new Set();

      const isConn = (c) => { const p = paths[c]; return p.length >= 2 && p[0] !== p[p.length - 1] && dotAt[p[0]] === c && dotAt[p[p.length - 1]] === c; };
      const owners = () => { const o = new Int16Array(N).fill(-1); paths.forEach((p, c) => { if (p.length >= 2) p.forEach((x) => (o[x] = c)); }); return o; };
      const adjacent = (a, b) => Math.abs(((a / n) | 0) - ((b / n) | 0)) + Math.abs((a % n) - (b % n)) === 1;

      /* ---------- view ---------- */
      const ctr = (i) => [(i % n) + 0.5, ((i / n) | 0) + 0.5];
      let grid = '';
      for (let i = 0; i < N; i++) grid += `<rect class="lu-cell" x="${(i % n) + 0.04}" y="${((i / n) | 0) + 0.04}" width=".92" height=".92" rx=".14"/>`;
      for (let j = 1; j < n; j++) grid += `<path class="lu-gl" d="M${j} .1V${n - 0.1}M.1 ${j}H${n - 0.1}"/>`;
      const dotsSvg = pairs.map(([a, b], c) => [a, b].map((x) => {
        const [cx, cy] = ctr(x);
        return `<g class="lu-dot" data-c="${c}" data-cell="${x}" style="--d:${(c * 0.06).toFixed(2)}s"><circle class="lu-dsh" cx="${cx}" cy="${cy + 0.05}" r=".33"/>` +
          `<circle class="lu-dc" cx="${cx}" cy="${cy}" r=".33" fill="${COLORS[c]}"/><path class="lu-gli" d="M${cx - 0.18} ${cy - 0.06}a.2 .2 0 0 1 .14-.15"/><text x="${cx}" y="${cy + 0.01}">${c + 1}</text></g>`;
      }).join('')).join('');
      const wrap = h('div', { html: `<svg viewBox="0 0 ${n} ${n}" data-n="${n}" role="img"><g>${grid}</g><g class="lu-fills"></g><g class="lu-paths"></g><g>${dotsSvg}</g><g class="lu-fx"></g><rect class="lu-cur" width=".9" height=".9" rx=".16"/></svg>` });
      const svg = wrap.firstChild;
      const board = h('div', { class: 'lu-board', tabindex: '0', 'aria-label': T('Puzzle board', 'Puzzelbord') }, svg);
      const gFills = svg.querySelector('.lu-fills'), gPaths = svg.querySelector('.lu-paths'), gFx = svg.querySelector('.lu-fx'), curEl = svg.querySelector('.lu-cur');
      const dotEls = Array.from(svg.querySelectorAll('.lu-dot'));

      const bar = ctx.bar([{ key: 'p', label: T('Pairs', 'Paren'), value: '0/' + K, hl: true }, { key: 'f', label: T('Filled', 'Gevuld'), value: '0%' }, { key: 'm', label: T('Moves', 'Zetten'), value: moves }]);

      function ring(x, c) {
        const [cx, cy] = ctr(x);
        const el = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        el.setAttribute('class', 'lu-ring'); el.setAttribute('cx', cx); el.setAttribute('cy', cy); el.setAttribute('r', '.36'); el.setAttribute('stroke', COLORS[c]);
        gFx.appendChild(el);
        ctx.timeout(() => el.remove(), 600);
      }
      function render() {
        const own = owners();
        let fills = '', lines = '', filled = 0;
        for (let i = 0; i < N; i++) if (own[i] >= 0) { filled++; fills += `<rect class="lu-fill" x="${(i % n) + 0.04}" y="${((i / n) | 0) + 0.04}" width=".92" height=".92" rx=".14" fill="${COLORS[own[i]]}"/>`; }
        paths.forEach((p, c) => {
          if (p.length < 2) return;
          const pts = p.map((x) => ctr(x).join(',')).join(' ');
          lines += `<polyline class="lu-out" points="${pts}"/><polyline class="lu-line" points="${pts}" stroke="${COLORS[c]}"/>`;
        });
        if (active >= 0 && paths[active].length) {
          const [hx, hy] = ctr(paths[active][paths[active].length - 1]);
          lines += `<circle class="lu-halo" cx="${hx}" cy="${hy}" r=".48" fill="${COLORS[active]}"/>`;
        }
        gFills.innerHTML = fills;
        gPaths.innerHTML = lines;
        const conn = new Set();
        for (let c = 0; c < K; c++) if (isConn(c)) conn.add(c);
        dotEls.forEach((el) => el.classList.toggle('on', conn.has(+el.dataset.c)));
        bar.set('p', conn.size + '/' + K);
        bar.set('f', Math.floor((filled / N) * 100) + '%');
        bar.set('m', moves);
        const [cx, cy] = ctr(cur);
        curEl.setAttribute('x', cx - 0.45); curEl.setAttribute('y', cy - 0.45);
        return conn;
      }
      /** Render and give feedback for lines that were just joined. */
      function update(quiet) {
        const conn = render();
        if (!quiet) {
          conn.forEach((c) => {
            if (prevConn.has(c)) return;
            ctx.tone(NOTES[Math.min(NOTES.length - 1, conn.size - 1)], 0.16, 'triangle', 0.06);
            ctx.vibrate(12);
            pairs[c].forEach((x) => ring(x, c));
          });
        }
        prevConn = conn;
      }

      /* ---------- drawing ---------- */
      function begin(cell) {
        if (done) return false;
        const snap = paths.map((p) => p.slice());
        const d = dotAt[cell];
        if (d >= 0) { paths[d] = [cell]; active = d; }
        else {
          const o = owners()[cell];
          if (o < 0) return false;
          paths[o] = paths[o].slice(0, paths[o].indexOf(cell) + 1);
          active = o;
        }
        base = snap;
        before = JSON.stringify(snap);
        if (!t0) t0 = performance.now();
        ctx.tone(440 + active * 30, 0.04, 'sine', 0.03);
        update();
        return true;
      }
      /** Cut other lines where the active line runs over them (measured from the state at the start of the stroke). */
      function cuts() {
        const on = new Set(paths[active]);
        for (let c = 0; c < K; c++) {
          if (c === active) continue;
          const bp = base[c], i = bp.findIndex((x) => on.has(x));
          paths[c] = i < 0 ? bp.slice() : bp.slice(0, i);
        }
      }
      /** Move the head of the active line one cell to y. Returns false when blocked. */
      function step(y) {
        const p = paths[active];
        if (!adjacent(p[p.length - 1], y)) return false;
        const i = p.indexOf(y);
        if (i >= 0) paths[active] = p.slice(0, i + 1);
        else {
          if (isConn(active)) return false;
          if (dotAt[y] >= 0 && dotAt[y] !== active) return false;
          p.push(y);
        }
        cuts();
        return true;
      }
      /** Walk the head towards cell t, one orthogonal step at a time (fast drags skip cells). */
      function toward(t) {
        let moved = false;
        for (let guard = 0; guard < 2 * n; guard++) {
          const p = paths[active], hd = p[p.length - 1];
          if (hd === t) break;
          const dr = ((t / n) | 0) - ((hd / n) | 0), dc = (t % n) - (hd % n);
          const nx = Math.abs(dr) >= Math.abs(dc) ? hd + Math.sign(dr) * n : hd + Math.sign(dc);
          if (!step(nx)) {
            // try the other axis once before giving up
            const alt = Math.abs(dr) >= Math.abs(dc) ? (dc ? hd + Math.sign(dc) : -1) : (dr ? hd + Math.sign(dr) * n : -1);
            if (alt < 0 || !step(alt)) break;
          }
          moved = true;
        }
        if (moved) { cur = paths[active][paths[active].length - 1]; update(); if (solved()) end(); }
        return moved;
      }
      function end() {
        if (active < 0) return;
        if (paths[active].length === 1) paths[active] = [];
        if (JSON.stringify(paths) !== before && active !== last) { moves++; last = active; }
        active = -1; base = null;
        update(true);
        if (solved()) win();
        else ctx.save({ v: 1, n, pairs, paths, moves, last });
      }
      function solved() {
        for (let c = 0; c < K; c++) if (!isConn(c)) return false;
        return owners().every((o) => o >= 0);
      }
      function win() {
        if (done) return;
        done = true;
        ctx.clearSave();
        board.classList.add('won');
        const time = t0 ? (performance.now() - t0) / 1000 : 0;
        ctx.setStat('wins', ctx.stat('wins', 0) + 1);
        const perfect = moves <= K;
        ctx.timeout(() => ctx.finish({
          win: true, score: moves,
          data: { n, pairs: K, moves, time, perfect },
          title: T('All linked up', 'Alles verbonden'),
          text: perfect ? T('Flawless: one stroke per pair.', 'Foutloos: één streek per paar.') : T('Solved in ' + moves + ' moves. Perfect is ' + K + '.', 'Opgelost in ' + moves + ' zetten. Perfect is ' + K + '.'),
          stats: [[T('Moves', 'Zetten'), moves], [T('Pairs', 'Paren'), K], [T('Time', 'Tijd'), ctx.fmtTime(Math.round(time))]],
        }), 900);
      }

      /* ---------- pointer ---------- */
      let pid = null;
      const cellAt = (e) => {
        const r = svg.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * n, y = ((e.clientY - r.top) / r.height) * n;
        if (x < 0 || y < 0 || x >= n || y >= n) return -1;
        return ((y | 0) * n) + (x | 0);
      };
      ctx.on(board, 'pointerdown', (e) => {
        if (pid !== null || done || (e.button != null && e.button > 0)) return;
        board.classList.remove('kb');
        if (active >= 0) end();
        const cell = cellAt(e);
        if (cell < 0) return;
        cur = cell;
        if (!begin(cell)) return;
        pid = e.pointerId;
        try { board.setPointerCapture(pid); } catch (_e) { /* not capturable (synthetic event) */ }
        e.preventDefault();
      });
      ctx.on(board, 'pointermove', (e) => {
        if (e.pointerId !== pid || active < 0) return;
        const cell = cellAt(e);
        if (cell >= 0) toward(cell);
      });
      const up = (e) => { if (e.pointerId !== pid) return; pid = null; end(); };
      ctx.on(board, 'pointerup', up);
      ctx.on(board, 'pointercancel', up);
      ctx.on(board, 'lostpointercapture', up);

      /* ---------- keyboard ---------- */
      const DIRS = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 };
      ctx.keys((e) => {
        if (done) return;
        const d = DIRS[e.key];
        if (d != null) {
          e.preventDefault();
          board.classList.add('kb');
          const nx = cur + d;
          if (nx < 0 || nx >= N || !adjacent(cur, nx)) return;
          if (active >= 0) {
            if (!step(nx)) { ctx.sfx.bad(); return; }
            cur = paths[active][paths[active].length - 1];
            update();
            if (solved() || isConn(active)) end();
          } else { cur = nx; render(); }
          return;
        }
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
          if (e.target && e.target.closest && e.target.closest('button, a, .choice, input, select') && e.key !== 'Escape') return;
          e.preventDefault();
          board.classList.add('kb');
          if (active >= 0) end();
          else if (e.key !== 'Escape' && !begin(cur)) ctx.sfx.bad();
          else if (e.key !== 'Escape') render();
        }
      });

      /* ---------- controls ---------- */
      const clearBtn = ctx.btn(T('Clear', 'Wissen'), () => {
        if (done || !paths.some((p) => p.length)) return;
        paths = pairs.map(() => []); last = -1; active = -1;
        update(true); ctx.save({ v: 1, n, pairs, paths, moves, last });
      }, 'ghost', 'erase');
      const newBtn = isLevel || ctx.locked ? null : ctx.btn(T('New puzzle', 'Nieuwe puzzel'), () => { ctx.clearSave(); ctx.restart(); }, 'ghost', 'restart');
      const sizeSeg = isLevel ? null : ctx.optionSeg('size', SIZES, 6);
      root.append(bar, h('div', { class: 'g-row' }, sizeSeg, clearBtn, newBtn), board,
        h('div', { class: 'lu-keys' }, T('Arrows move · Enter picks up a dot or line · arrows draw', 'Pijltjes verplaatsen · Enter pakt een stip of lijntje · pijltjes tekenen')));
      update(true);
    },
  });
})(window.App);
