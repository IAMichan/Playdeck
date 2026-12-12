/* Mancala (Kalah) via App.registerBoardGame.
   Pits: 0–5 are player 0's pits (left to right from their side), 6 is player 0's store,
   7–12 are player 1's pits, 13 is player 1's store. Sowing goes counter-clockwise and skips the opponent's store.
   A move is the index of the pit to sow from (a number).
   State (JSON): p (14 seed counts), turn, seeds (per pit at the start), ply, run (moves in a row by the player
   to move), best (longest run of moves in a row per player), cap (largest capture per player),
   end (1 once the last seeds have been swept). */
(function () {
  'use strict';
  const T = App.T;
  const STORE = [6, 13];
  const own = (side, i) => (side === 0 ? i >= 0 && i < 6 : i >= 7 && i < 13);
  const opposite = (i) => 12 - i;
  const sideEmpty = (p, side) => { const o = side * 7; for (let i = o; i < o + 6; i++) if (p[i]) return false; return true; };

  /* Tune (docs/game-contract.md). speed is a feel setting (only the sowing animation); the rules and the computer only
     change in the Sandbox. The rules are pure, so setup copies those into the state (s.tn); a state without them (At your
     pace replays, older saves, tests) plays with the defaults. */
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  const onOff = (v) => (v ? T('On', 'Aan') : T('Off', 'Uit'));
  const TUNE = [
    { key: 'again', name: T('Extra turn', 'Nog een beurt'), desc: T('Last seed in your own store: you go again.', 'Laatste zaadje in je eigen schuur: je bent nog een keer.'), min: 0, max: 1, step: 1, def: 1, restart: true, fmt: onOff },
    { key: 'capture', name: T('Capture', 'Slaan'), desc: T('Last seed in an empty pit of your own: take the seeds opposite.', 'Laatste zaadje in een leeg eigen kuiltje: pak de zaadjes van de overkant.'), min: 0, max: 1, step: 1, def: 1, restart: true, fmt: onOff },
    { key: 'err', name: T('Computer mistakes', 'Fouten van de computer'), desc: T('How often the computer plays a careless move. Above 100% even the hard computer slips up.', 'Hoe vaak de computer een slordige zet doet. Boven 100% vergist zelfs de moeilijke computer zich.'), min: 0, max: 3, step: 0.1, def: 1, restart: true, fmt: pct(1) },
    { key: 'think', name: T('Thinking time', 'Bedenktijd'), desc: T('How long the computer may think about a move.', 'Hoe lang de computer over een zet mag nadenken.'), min: 0.1, max: 1.3, step: 0.05, def: 1, restart: true, fmt: pct(1) },
    { key: 'speed', name: T('Sowing speed', 'Zaaisnelheid'), desc: T('How fast the seeds are sown. Only the animation.', 'Hoe snel de zaadjes gezaaid worden. Alleen de animatie.'), min: 0.4, max: 3, step: 0.1, def: 1, feel: true, fmt: pct(1) },
  ];
  const TD = Object.fromEntries(TUNE.map((t) => [t.key, t.def]));
  const tn = (s, k) => (s && s.tn && s.tn[k] != null ? s.tn[k] : TD[k]);
  const tuneOf = (o) => Object.fromEntries(TUNE.filter((t) => !t.feel).map((t) => [t.key, Number.isFinite(o && o.tune && o.tune[t.key]) ? o.tune[t.key] : t.def]));
  /** The sowing rules of a state: { again, capture } (both on in the real game). */
  const rulesOf = (s) => ({ again: tn(s, 'again') > 0, capture: tn(s, 'capture') > 0 });

  /** Sow from pit m: returns the new pits, the order in which pits received a seed, extra turn and capture.
      rl: the sowing rules (rulesOf); without it both extra turn and capture apply. */
  function sow(p0, side, m, rl) {
    const p = p0.slice(), drops = [];
    let n = p[m], i = m;
    p[m] = 0;
    while (n > 0) {
      i = (i + 1) % 14;
      if (i === STORE[1 - side]) continue;
      p[i]++; n--; drops.push(i);
    }
    let captured = 0, again = i === STORE[side] && (!rl || rl.again);
    if (own(side, i) && p[i] === 1 && p[opposite(i)] > 0 && (!rl || rl.capture)) {
      captured = p[opposite(i)] + 1;
      p[STORE[side]] += captured;
      p[i] = 0; p[opposite(i)] = 0;
    }
    // game over: whoever still has seeds on their side puts them in their own store
    let end = false;
    if (sideEmpty(p, 0) || sideEmpty(p, 1)) {
      end = true;
      for (let k = 0; k < 13; k++) if (k !== 6 && p[k]) { p[k < 6 ? 6 : 13] += p[k]; p[k] = 0; }
      again = false;
    }
    return { p, drops, again, captured, end, last: i };
  }

  const rules = {
    setup(rng, o) {
      const seeds = [3, 4, 5, 6].includes(+(o && o.seeds)) ? +o.seeds : 4;
      const p = Array(14).fill(seeds);
      p[6] = 0; p[13] = 0;
      return { p, turn: 0, seeds, ply: 0, run: 0, best: [0, 0], cap: [0, 0], end: 0, tn: tuneOf(o) };
    },
    moves(s) {
      if (s.end) return [];
      const out = [], o = s.turn * 7;
      for (let i = o; i < o + 6; i++) if (s.p[i]) out.push(i);
      return out;
    },
    apply(s, m) {
      const me = s.turn, r = sow(s.p, me, m, rulesOf(s));
      const run = r.again ? s.run + 1 : 0, best = s.best.slice(), cap = s.cap.slice();
      if (s.run + 1 > best[me]) best[me] = s.run + 1;
      if (r.captured > cap[me]) cap[me] = r.captured;
      const out = { p: r.p, turn: r.again ? me : 1 - me, seeds: s.seeds, ply: s.ply + 1, run, best, cap, end: r.end ? 1 : 0 };
      if (s.tn) out.tn = s.tn;
      return out;
    },
    result(s) {
      if (!s.end) return null;
      const a = s.p[6], b = s.p[13];
      return { winner: a > b ? 0 : b > a ? 1 : -1 };
    },
    score: (s, i) => s.p[STORE[i]],
    evaluate: (s, side) => evalP(s.p, side),
    ai(s, level, rng) {
      const ms = rules.moves(s);
      if (!ms.length) return null;
      // Sandbox: err scales the chance of a random move and the noise, think the time budget (both 1 in the real game)
      const e = tn(s, 'err'), th = tn(s, 'think');
      if (e > 1 && rng.chance((e - 1) / 4)) return rng.pick(ms);
      if (level === 0) return rng.chance(Math.min(1, 0.4 * e)) ? rng.pick(ms) : think(s, 2, 100 * th, rng, 1.5 * e);
      if (level === 1) return think(s, 5, 250 * th, rng, 0.6 * e);
      return think(s, 30, 650 * th, rng, 0);
    },
  };

  /** Seeds in the store count fully; seeds still on your side are likely (not certainly) yours. */
  function evalP(p, side) {
    let mine = 0, theirs = 0;
    for (let i = 0; i < 6; i++) { mine += p[side * 7 + i]; theirs += p[(1 - side) * 7 + i]; }
    return (p[STORE[side]] - p[STORE[1 - side]]) * 4 + (mine - theirs);
  }

  /** Negamax with alpha-beta and iterative deepening; an extra turn keeps the same player (no sign flip). */
  function think(s, maxD, budget, rng, noise) {
    const t0 = performance.now(), total = s.seeds * 12, rl = rulesOf(s);
    let nodes = 0, stop = false;
    function search(p, side, depth, alpha, beta) {
      if ((++nodes & 1023) === 0 && performance.now() - t0 > budget) stop = true;
      if (stop) return 0;
      // a store with more than half of all seeds has already won
      const d = p[STORE[side]] - p[STORE[1 - side]];
      if (p[STORE[side]] * 2 > total) return 1000 + d;
      if (p[STORE[1 - side]] * 2 > total) return -1000 + d;
      if (depth <= 0) return evalP(p, side);
      let best = -Infinity, any = false;
      const o = side * 7;
      for (let k = 5; k >= 0; k--) {
        const m = o + k;
        if (!p[m]) continue;
        any = true;
        const r = sow(p, side, m, rl);
        let v;
        if (r.end) { const e = r.p[STORE[side]] - r.p[STORE[1 - side]]; v = e > 0 ? 1000 + e : e < 0 ? -1000 + e : 0; }
        else v = r.again ? search(r.p, side, depth - 1, alpha, beta) : -search(r.p, 1 - side, depth - 1, -beta, -alpha);
        if (stop) return 0;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return any ? best : evalP(p, side);
    }
    let order = rng.shuffle(rules.moves(s)), bestMove = order[0];
    for (let dd = 1; dd <= maxD; dd++) {
      let alpha = -Infinity, bm = null;
      const sc = new Map();
      for (const m of order) {
        const r = sow(s.p, s.turn, m, rl);
        let v;
        if (r.end) { const e = r.p[STORE[s.turn]] - r.p[STORE[1 - s.turn]]; v = e > 0 ? 1000 + e : e < 0 ? -1000 + e : 0; }
        else v = r.again ? search(r.p, s.turn, dd - 1, alpha, Infinity) : -search(r.p, 1 - s.turn, dd - 1, -Infinity, -alpha);
        if (stop) break;
        if (noise) v += (rng.next() - 0.5) * noise * 2;
        sc.set(m, v);
        if (v > alpha) { alpha = v; bm = m; }
      }
      if (bm != null && (!stop || sc.has(order[0]))) bestMove = bm;
      if (stop) break;
      order = order.slice().sort((a, c) => (sc.get(c) ?? -Infinity) - (sc.get(a) ?? -Infinity));
      if (Math.abs(alpha) >= 1000) break;
      if (performance.now() - t0 > budget * 0.5) break;
    }
    return bestMove;
  }

  /* ---------- art ---------- */
  const K = '#231F2A';
  const SEEDC = ['#D6453D', '#3A78C9', '#F2C641', '#4E9F5E', '#E0679A', '#2E9C9A'];
  const seedA = (x, y, c) => `<ellipse cx="${x}" cy="${y}" rx="1.9" ry="1.6" fill="${c}" stroke="${K}" stroke-width="1"/>`;
  const pitA = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="4.4" ry="3.4" fill="#7E5530" stroke="${K}" stroke-width="1.6"/>`;
  const ART = `<rect x="1" y="1" width="46" height="46" rx="11" fill="#EE8E33" stroke="${K}" stroke-width="2" stroke-linejoin="round"/>`
    + '<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)"/>'
    + '<ellipse cx="24" cy="40.5" rx="19" ry="2.6" fill="rgba(35,31,42,.24)"/>'
    + `<rect x="3.5" y="15.5" width="41" height="20" rx="10" fill="#A8743F" stroke="${K}" stroke-width="2"/>`
    + `<rect x="3.5" y="12" width="41" height="20" rx="10" fill="#D9A86C" stroke="${K}" stroke-width="2"/>`
    + '<path d="M11 14.6h26" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1.4" stroke-linecap="round"/>'
    + `<rect x="6.5" y="15.5" width="6" height="13" rx="3" fill="#7E5530" stroke="${K}" stroke-width="1.6"/>`
    + `<rect x="35.5" y="15.5" width="6" height="13" rx="3" fill="#7E5530" stroke="${K}" stroke-width="1.6"/>`
    + pitA(18.5, 18) + pitA(29.5, 18) + pitA(18.5, 26) + pitA(29.5, 26)
    + seedA(17.6, 17.6, SEEDC[0]) + seedA(19.6, 18.6, SEEDC[2]) + seedA(29.5, 18.2, SEEDC[1])
    + seedA(17.8, 26.4, SEEDC[4]) + seedA(28.6, 25.7, SEEDC[2]) + seedA(30.6, 26.6, SEEDC[0])
    + seedA(38.5, 19, SEEDC[1]) + seedA(38.5, 22.3, SEEDC[0]) + seedA(38.5, 25.5, SEEDC[3]) + seedA(9.5, 22, SEEDC[3])
    + seedA(24, 7.5, SEEDC[0]) + '<path d="M20.5 5.5l-1.6-1.6M24 3.8V1.9M27.5 5.5l1.6-1.6" fill="none" stroke="rgba(255,255,255,.8)" stroke-width="1.4" stroke-linecap="round"/>';

  /* ---------- extra facts for levels and achievements ---------- */
  let final = null;
  const seatOf = (info) => { const hs = info.players.map((p, i) => (p.ai || p.remote ? -1 : i)).filter((i) => i >= 0); return hs.length === 1 ? hs[0] : null; };
  const mySeat = (info) => (info.localSeat != null ? info.localSeat : seatOf(info));
  function collect() {
    if (!final) return {};
    const { s, info } = final, r = info.result || {}, me = mySeat(info);
    const d = { vsAI: info.players.some((p) => p.ai), draw: r.winner === -1, seeds: s.seeds };
    if (me == null) return d;
    return Object.assign(d, { won: r.winner === me, mine: s.p[STORE[me]], theirs: s.p[STORE[1 - me]], margin: s.p[STORE[me]] - s.p[STORE[1 - me]], run: s.best[me], capture: s.cap[me] });
  }

  /* Seed positions inside a pit: a fixed spiral, so the same count always looks the same. */
  const SPOTS = [];
  for (let k = 0; k < 24; k++) { const a = k * 2.4, rr = k ? 13 + 26 * Math.sqrt(k / 24) : 0; SPOTS.push([50 + rr * Math.cos(a), 50 + rr * Math.sin(a)]); }

  const game = App.registerBoardGame({
    id: 'mancala', name: T('Mancala', 'Mancala'), cat: 'board',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing.') }, { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play without the extra turn or without capturing, and with the computer\'s mistakes and thinking time. Under the gear: the sowing speed.', 'Zandbak: speel zonder extra beurt of zonder slaan, en met de fouten en bedenktijd van de computer. Onder het tandwiel: de zaaisnelheid.') }],
    desc: T('Sow seeds around the board and fill your store.', 'Zaai zaadjes rond het bord en vul je eigen schuur.'),
    tags: 'mancala kalah kalaha oware awari seeds zaadjes bao',
    icon: '<rect x="2" y="6" width="20" height="12" rx="6"/><path d="M6.2 10v4"/><path d="M17.8 10v4"/><circle cx="10" cy="10" r="1.6"/><circle cx="14" cy="10" r="1.6"/><circle cx="10" cy="14" r="1.6"/><circle cx="14" cy="14" r="1.6"/>',
    art: ART,
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Choose a pit', 'Kies een kuiltje') },
      { keys: ['Enter', 'Space'], pad: 'A', touch: T('Tap a pit', 'Tik op een kuiltje'), do: T('Sow the stones of a pit', 'Stenen van een kuiltje zaaien') },
    ],
    help: T('<p>Each player has the six pits on their side of the board and the store on their right. Tap one of your pits: its seeds are sown one by one, counter-clockwise, into the next pits and your own store (never your opponent\'s store). You can also use the arrow keys and Enter or Space.</p>'
      + '<ul><li><b>Extra turn</b>: if your last seed lands in your own store, you go again.</li>'
      + '<li><b>Capture</b>: if your last seed lands in an empty pit on your side and the pit opposite has seeds, you take both your seed and all the seeds opposite into your store.</li>'
      + '<li><b>The end</b>: as soon as one side has no seeds left in its pits, the other player puts all seeds from their pits into their own store. Most seeds in the store wins; equal stores are a draw.</li></ul>'
      + '<p>Choose 3 to 6 seeds per pit: more seeds make a longer, more tactical game.</p>',
      '<p>Elke speler heeft de zes kuiltjes aan zijn kant van het bord en de schuur rechts van zich. Tik een van je kuiltjes aan: de zaadjes worden één voor één tegen de klok in gezaaid in de volgende kuiltjes en je eigen schuur (nooit in de schuur van de ander). Met de pijltjes en Enter of Spatie gaat het ook.</p>'
      + '<ul><li><b>Nog een beurt</b>: valt je laatste zaadje in je eigen schuur, dan ben je nog een keer aan de beurt.</li>'
      + '<li><b>Slaan</b>: valt je laatste zaadje in een leeg kuiltje aan jouw kant en liggen er zaadjes in het kuiltje ertegenover, dan gaan jouw zaadje en alle zaadjes van de overkant naar je schuur.</li>'
      + '<li><b>Einde</b>: zodra één kant geen zaadjes meer in zijn kuiltjes heeft, doet de ander alle zaadjes uit zijn kuiltjes in zijn eigen schuur. Wie de meeste zaadjes in de schuur heeft, wint; evenveel is gelijkspel.</li></ul>'
      + '<p>Kies 3 tot 6 zaadjes per kuiltje: meer zaadjes geeft een langer, tactischer potje.</p>'),
    players: { min: 2, max: 2 },
    options: [{ key: 'seeds', label: T('Seeds per pit', 'Zaadjes per kuiltje'), choices: [[3, '3'], [4, '4'], [5, '5'], [6, '6']], def: 4 }],
    tune: TUNE,
    achievements: [
      { id: 'haul', name: T('Big haul', 'Grote vangst'), desc: T('Capture at least 10 seeds in one move.', 'Sla minstens 10 zaadjes in één zet.'), icon: 'flame', test: (e) => !!(e.data && e.data.capture >= 10) },
      { id: 'chain', name: T('On a roll', 'Op dreef'), desc: T('Make four moves in a row thanks to extra turns.', 'Doe vier zetten achter elkaar dankzij extra beurten.'), icon: 'bolt', test: (e) => !!(e.data && e.data.run >= 4) },
      { id: 'landslide', name: T('Landslide', 'Verpletterend'), desc: T('Beat the computer by at least 20 seeds.', 'Win van de computer met minstens 20 zaadjes verschil.'), icon: 'trophy', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.margin >= 20) },
      { id: 'master', name: T('Seed master', 'Zaaimeester'), desc: T('Beat the hard computer.', 'Win van de moeilijke computer.'), icon: 'medal', test: (e) => !!(e.data && e.data.vsAI && e.data.won && String(e.options && e.options.ai) === '2') },
    ],
    rules,
    css: `
    .mancala-wrap { width: min(100%, 560px); display: flex; flex-direction: column; gap: 10px; }
    .mancala-board { position: relative; display: grid; grid-template-columns: 1.15fr repeat(6, 1fr) 1.15fr; grid-template-rows: 1fr 1fr; gap: 5px; padding: 9px; border-radius: 999px / 60%;
      background: repeating-linear-gradient(94deg, transparent 0 10px, rgba(60, 30, 5, .13) 10px 12px, transparent 12px 21px, rgba(255, 230, 190, .1) 21px 23px), var(--p-wood);
      border: 2px solid var(--ill-ink); box-shadow: 0 5px 0 var(--p-wood-d), 0 5px 0 2px var(--ill-ink), 0 12px 0 2px var(--ill-shadow); margin-bottom: 12px; }
    .mancala-pit, .mancala-store { position: relative; border: 0; padding: 0; margin: 0; min-width: 0; border-radius: 50%; aspect-ratio: 1; background: #7E5530;
      box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 4px 0 2px rgba(0,0,0,.28); display: block; outline: none; cursor: default; color: inherit; font: inherit; }
    .mancala-store { grid-row: 1 / 3; aspect-ratio: auto; border-radius: 999px; }
    .mancala-pit.can { cursor: pointer; box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 4px 0 2px rgba(0,0,0,.28), 0 0 0 3px var(--p-teal); }
    .mancala-pit.can:hover { background: #8D6139; }
    .mancala-pit:focus-visible { box-shadow: inset 0 0 0 2px var(--ill-ink), 0 0 0 3px var(--p-blue); }
    .mancala-pit.hit, .mancala-store.hit { background: #9A6B3F; }
    .mancala-pit.from { background: color-mix(in srgb, var(--p-teal) 40%, #7E5530); }
    .mancala-seeds { position: absolute; inset: 10%; pointer-events: none; }
    .mancala-store .mancala-seeds { inset: 12% 8%; }
    .mancala-seed { position: absolute; width: 22%; aspect-ratio: 1.15; border-radius: 50%; translate: -50% -50%; box-shadow: inset 0 0 0 1px var(--ill-ink), inset 1.5px 1.5px 0 rgba(255,255,255,.35); }
    .mancala-store .mancala-seed { width: 34%; }
    .mancala-n { position: absolute; left: 50%; bottom: -3px; translate: -50% 0; min-width: 20px; padding: 0 4px; border-radius: 8px; background: var(--p-paper); color: var(--ill-ink); border: 1.5px solid var(--ill-ink); font-size: 11.5px; font-weight: 700; line-height: 15px; text-align: center; font-variant-numeric: tabular-nums; z-index: 2; }
    .mancala-pit.top .mancala-n { bottom: auto; top: -3px; }
    .mancala-store .mancala-n { bottom: 6px; font-size: 13px; line-height: 17px; }
    .mancala-n.pop { animation: mancala-pop .22s var(--ease); }
    .mancala-status { font-size: 14px; color: var(--muted); text-align: center; min-height: 20px; }
    .mancala-status b { color: var(--ink); }
    .mancala-status .extra { color: var(--accent); font-weight: 650; }
    @keyframes mancala-pop { 0% { transform: scale(1.35); } 100% { transform: none; } }
    @media (max-width: 420px) { .mancala-board { gap: 3px; padding: 7px; } .mancala-n { font-size: 10.5px; min-width: 17px; line-height: 13px; } }
    @media (prefers-reduced-motion: reduce) { .mancala-n.pop { animation: none; } }
    `,
    view: {
      mount(el, api) {
        const { h } = api.ctx;
        final = null;
        const seedVar = ['--p-red', '--p-blue', '--p-yellow', '--p-green', '--p-pink', '--p-teal', '--p-orange', '--p-cream'];
        const board = h('div', { class: 'mancala-board board', role: 'group', 'aria-label': T('Mancala board', 'Mancalabord') });
        const status = h('div', { class: 'mancala-status', 'aria-live': 'polite' });
        el.appendChild(h('div', { class: 'mancala-wrap' }, board, status));
        const slots = [];
        let flip = null, S = api.state, I = null, shown = null, anim = null, hits = new Set(), from = -1, focusPit = -1;

        /** Lay out the board for the player at the bottom (bottom = me, my store on the right). */
        function layout() {
          const me = flip ? 1 : 0, them = 1 - me;
          board.replaceChildren();
          slots.length = 0;
          const mk = (i, cls, style) => {
            const isPit = i !== 6 && i !== 13;
            const el = h(isPit ? 'button' : 'div', { class: cls, style, onclick: isPit ? () => api.move(i) : null }, h('div', { class: 'mancala-seeds' }), h('span', { class: 'mancala-n' }));
            if (isPit) el.addEventListener('focus', () => { focusPit = i; });
            slots[i] = el;
            board.appendChild(el);
          };
          mk(STORE[them], 'mancala-store', { gridColumn: '1' });
          for (let k = 0; k < 6; k++) mk(them * 7 + 5 - k, 'mancala-pit top', { gridColumn: String(k + 2), gridRow: '1' });
          for (let k = 0; k < 6; k++) mk(me * 7 + k, 'mancala-pit', { gridColumn: String(k + 2), gridRow: '2' });
          mk(STORE[me], 'mancala-store', { gridColumn: '8' });
          slots.forEach((s) => { s._n = -1; });
        }
        board.addEventListener('keydown', (e) => {
          const dir = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 0, ArrowDown: 0 }[e.key];
          if (dir == null) return;
          e.preventDefault();
          const pits = [...board.querySelectorAll('.mancala-pit')];
          let k = pits.indexOf(document.activeElement);
          if (k < 0) k = 6;
          if (e.key === 'ArrowUp' && k >= 6) k -= 6;
          else if (e.key === 'ArrowDown' && k < 6) k += 6;
          else k = Math.max(0, Math.min(11, k + dir));
          pits[k].focus();
        });

        function paint(p) {
          const legal = I && I.myTurn && !anim ? new Set(api.legal(S)) : new Set();
          for (let i = 0; i < 14; i++) {
            const el = slots[i], n = p[i];
            el.classList.toggle('can', legal.has(i));
            el.classList.toggle('hit', hits.has(i));
            el.classList.toggle('from', i === from);
            if (el.tagName === 'BUTTON') {
              el.setAttribute('aria-disabled', legal.has(i) ? 'false' : 'true');
              el.setAttribute('aria-label', (own(0, i) ? i + 1 : i - 6) + ': ' + n + T(n === 1 ? ' seed' : ' seeds', n === 1 ? ' zaadje' : ' zaadjes'));
            } else el.setAttribute('aria-label', T('Store: ', 'Schuur: ') + n);
            if (el._n === n) continue;
            const num = el.lastChild;
            num.textContent = n;
            if (el._n >= 0 && n > el._n) { num.classList.remove('pop'); void num.offsetWidth; num.classList.add('pop'); }
            const box = el.firstChild, show = Math.min(n, 24), have = box.childElementCount;
            for (let k = have; k < show; k++) {
              const [x, y] = SPOTS[k];
              box.appendChild(h('span', { class: 'mancala-seed', style: { left: x + '%', top: y + '%', background: 'var(' + seedVar[(i * 5 + k * 3) % seedVar.length] + ')' } }));
            }
            for (let k = have; k > show; k--) box.lastChild.remove();
            el._n = n;
          }
        }

        function stopAnim() { if (anim) { clearInterval(anim); anim = null; } }
        /** Sow seed by seed from the previous position, then show the real result (with capture and sweep). */
        function animate(prev, m, side, done) {
          const r = sow(prev.p, side, m, rulesOf(prev));
          const p = prev.p.slice();
          let k = 0;
          from = m; p[m] = 0; hits = new Set();
          paint(p);
          const step = Math.max(40, Math.min(150, 650 / r.drops.length)) / api.ctx.tune('speed');
          anim = setInterval(() => {
            if (k >= r.drops.length) { stopAnim(); hits = new Set(); from = -1; done(); return; }
            const i = r.drops[k++];
            p[i]++; hits = new Set([i]);
            paint(p);
          }, step);
        }

        function text() {
          const names = I.players.map((p) => p.name), res = I.result;
          if (res) {
            status.replaceChildren(res.winner >= 0 ? h('b', null, names[res.winner] + T(' wins ', ' wint met ') + S.p[STORE[res.winner]] + '–' + S.p[STORE[1 - res.winner]] + '.') : h('b', null, T('Draw: ', 'Gelijkspel: ') + S.p[6] + '–' + S.p[13] + '.'));
            return;
          }
          const parts = [h('b', null, names[S.turn]), T(' to move', ' is aan zet')];
          if (S.run > 0) parts.push(' · ', h('span', { class: 'extra' }, T('extra turn!', 'nog een beurt!')));
          status.replaceChildren(...parts);
        }

        api.ctx.cleanup(stopAnim);
        return {
          render(s, info) {
            const prev = S, changed = s !== prev;
            S = s; I = info;
            if (info.over) final = { s, info };
            const nf = mySeat(info) === 1;
            if (nf !== flip) { flip = nf; layout(); }
            stopAnim(); hits = new Set(); from = -1;
            const sowed = changed && typeof info.last === 'number' && prev.ply + 1 === s.ply && own(prev.turn, info.last);
            const finish = () => { paint(S.p); text(); if (focusPit >= 0 && slots[focusPit] && I.myTurn && document.activeElement === document.body) slots[focusPit].focus(); };
            if (sowed && shown) { text(); animate(prev, info.last, prev.turn, finish); }
            else finish();
            shown = s;
          },
        };
      },
    },
  });

  game.rules = rules; // for tests and tools

  /* Pass extra facts to the game on finish (levels and achievements read them as data). */
  const mount0 = game.mount;
  game.mount = function (root, ctx) {
    const c = Object.create(ctx);
    c.finish = (o) => ctx.finish(Object.assign({}, o, { data: Object.assign({}, o && o.data, collect()) }));
    return mount0.call(this, root, c);
  };
})();
