/* Reversi (Othello): standard 8×8, outflank discs to flip them. Custom AI with iterative deepening.
   Variants: 6×6, 8×8 or 10×10 board, and the starting setup (cross, side by side or with holes in the board).
   Goal: most discs (classic) or fewest discs (Anti-Reversi, s.a = 1).
   Board size lives in the state (s.S); a hole in the board is -1. */
(function () {
  const T = App.T;
  const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const GEOS = {};
  /** Weights per cell for an S×S board: corners are gold, X- and C-squares are dangerous. */
  function geo(S) {
    if (GEOS[S]) return GEOS[S];
    const N = S * S, W = [], NEAR = {};
    for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) {
      const er = Math.min(r, S - 1 - r), ec = Math.min(c, S - 1 - c), lo = Math.min(er, ec), hi = Math.max(er, ec);
      let v;
      if (hi === 0) v = 120;
      else if (lo === 0 && hi === 1) v = -20;
      else if (lo === 1 && hi === 1) v = -40;
      else if (lo === 0) v = hi === 2 ? 20 : 5;
      else if (lo === 1) v = -5;
      else if (lo === 2 && hi === 2) v = 15;
      else v = 3;
      W.push(v);
      if (hi <= 1 && !(hi === 0)) NEAR[r * S + c] = (r < S / 2 ? 0 : S - 1) * S + (c < S / 2 ? 0 : S - 1);
    }
    const CORNERS = [0, S - 1, N - S, N - 1];
    return (GEOS[S] = { S, N, WEIGHTS: W, NEAR, CORNERS });
  }
  const sz = (b) => Math.round(Math.sqrt(b.length));

  /* Sandbox values (tune, docs/game-contract.md). The rules are pure, so setup copies them into the state (s.tn); a state
     without them (At your pace replays, older saves) plays with the defaults. */
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  const TUNE = [
    { key: 'holes', name: T('Extra holes', 'Extra gaten'), desc: T('Pairs of holes on top of the chosen start, also on a board without holes.', 'Paren gaten bovenop de gekozen start, ook op een bord zonder gaten.'), min: 0, max: 4, step: 1, def: 0, restart: true, fmt: (v) => (v ? '+' + v * 2 : '0') },
    { key: 'err', name: T('Computer mistakes', 'Fouten van de computer'), desc: T('How often the computer plays a careless move. Above 100% even the hard computer slips up.', 'Hoe vaak de computer een slordige zet doet. Boven 100% vergist zelfs de moeilijke computer zich.'), min: 0, max: 3, step: 0.1, def: 1, restart: true, fmt: pct(1) },
    { key: 'think', name: T('Thinking time', 'Bedenktijd'), desc: T('How long the computer may think about a move.', 'Hoe lang de computer over een zet mag nadenken.'), min: 0.1, max: 1.3, step: 0.05, def: 1, restart: true, fmt: pct(1) },
  ];
  const TD = Object.fromEntries(TUNE.map((t) => [t.key, t.def]));
  const tn = (s, k) => (s && s.tn && s.tn[k] != null ? s.tn[k] : TD[k]);
  const tuneOf = (o) => Object.fromEntries(TUNE.map((t) => [t.key, Number.isFinite(o && o.tune && o.tune[t.key]) ? o.tune[t.key] : t.def]));
  const next = (s, b, turn) => { const o = { b, turn }; if (s.a) o.a = 1; if (s.tn) o.tn = s.tn; return o; };

  function flips(b, i, p) {
    if (b[i] != null) return null;
    const S = sz(b), r0 = Math.floor(i / S), c0 = i % S, out = [];
    for (const [dr, dc] of DIRS) {
      let r = r0 + dr, c = c0 + dc;
      const run = [];
      while (r >= 0 && r < S && c >= 0 && c < S && b[r * S + c] === 1 - p) { run.push(r * S + c); r += dr; c += dc; }
      if (run.length && r >= 0 && r < S && c >= 0 && c < S && b[r * S + c] === p) out.push(...run);
    }
    return out.length ? out : null;
  }
  const canMove = (b, i, p) => {
    if (b[i] != null) return false;
    const S = sz(b), r0 = Math.floor(i / S), c0 = i % S;
    for (const [dr, dc] of DIRS) {
      let r = r0 + dr, c = c0 + dc, n = 0;
      while (r >= 0 && r < S && c >= 0 && c < S && b[r * S + c] === 1 - p) { n++; r += dr; c += dc; }
      if (n && r >= 0 && r < S && c >= 0 && c < S && b[r * S + c] === p) return true;
    }
    return false;
  };
  const legal = (b, p) => { const out = []; for (let i = 0; i < b.length; i++) if (canMove(b, i, p)) out.push(i); return out; };
  const count = (b, p) => { let n = 0; for (let i = 0; i < b.length; i++) if (b[i] === p) n++; return n; };

  /** Anti-Reversi: fewest discs wins. Stable discs (corners, edges) are a burden, giving the other player corners is
      good, few discs and many moves are good, and at the end every disc counts against you. */
  function evaluateAnti(b, p) {
    const { WEIGHTS, CORNERS } = geo(sz(b));
    let pos = 0, empty = 0;
    for (let i = 0; i < b.length; i++) {
      const v = b[i];
      if (v == null) { empty++; continue; }
      if (v < 0) continue;
      pos += v === p ? -WEIGHTS[i] : WEIGHTS[i];
    }
    const diff = count(b, p) - count(b, 1 - p);
    if (empty === 0) return -diff * 1000;
    const mm = legal(b, p).length, tm = legal(b, 1 - p).length;
    const mob = mm + tm ? (100 * (mm - tm)) / (mm + tm + 2) : 0;
    let corner = 0;
    for (const c of CORNERS) if (b[c] === p) corner -= 30; else if (b[c] === 1 - p) corner += 30;
    return pos * 0.6 + mob + corner - diff * (empty < 14 ? 14 - empty + 2 : 2);
  }

  function evaluate(b, p, anti) {
    if (anti) return evaluateAnti(b, p);
    const { WEIGHTS, NEAR, CORNERS } = geo(sz(b));
    let pos = 0, empty = 0;
    for (let i = 0; i < b.length; i++) {
      const v = b[i];
      if (v == null) { empty++; continue; }
      if (v < 0) continue;
      let w = WEIGHTS[i];
      if (i in NEAR && b[NEAR[i]] != null && b[NEAR[i]] >= 0) w = 4;
      pos += v === p ? w : -w;
    }
    if (empty === 0) { const d = count(b, p) - count(b, 1 - p); return d * 1000; }
    const mm = legal(b, p).length, tm = legal(b, 1 - p).length;
    const mob = mm + tm ? (100 * (mm - tm)) / (mm + tm + 2) : 0;
    let corner = 0;
    for (const c of CORNERS) if (b[c] === p) corner += 25; else if (b[c] === 1 - p) corner -= 25;
    const disc = empty < 12 ? (count(b, p) - count(b, 1 - p)) * (12 - empty) : 0;
    return pos + mob * 0.8 + corner + disc;
  }

  function search(state, maxDepth, budget) {
    const t0 = performance.now(), me = state.turn, { WEIGHTS } = geo(sz(state.b)), anti = !!state.a;
    let nodes = 0, aborted = false;
    // try the promising squares first: corners in the classic game, the quiet middle in Anti-Reversi
    function order(b, p, ms) { return ms.map((i) => [i, anti ? -WEIGHTS[i] : WEIGHTS[i]]).sort((a, c) => c[1] - a[1]).map((x) => x[0]); }
    function negamax(b, p, depth, alpha, beta, passed) {
      if ((++nodes & 255) === 0 && performance.now() - t0 > budget) { aborted = true; return 0; }
      if (depth === 0) return evaluate(b, p, anti);
      const ms = legal(b, p);
      if (!ms.length) {
        if (passed) { const d = (count(b, p) - count(b, 1 - p)) * (anti ? -1 : 1); return d > 0 ? 100000 + d : d < 0 ? -100000 + d : 0; }
        return -negamax(b, 1 - p, depth, -beta, -alpha, true);
      }
      let best = -Infinity;
      for (const i of order(b, p, ms)) {
        const nb = b.slice(); nb[i] = p; for (const f of flips(b, i, p)) nb[f] = p;
        const v = -negamax(nb, 1 - p, depth - 1, -beta, -alpha, false);
        if (aborted) return 0;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    }
    let root = order(state.b, me, legal(state.b, me));
    let bestMove = root[0];
    for (let d = 1; d <= maxDepth; d++) {
      let alpha = -Infinity, bm = null; const sc = {};
      for (const i of root) {
        const nb = state.b.slice(); nb[i] = me; for (const f of flips(state.b, i, me)) nb[f] = me;
        const v = -negamax(nb, 1 - me, d - 1, -Infinity, -alpha, false);
        if (aborted) break;
        sc[i] = v;
        if (v > alpha) { alpha = v; bm = i; }
      }
      if (aborted) break;
      bestMove = bm;
      root = root.slice().sort((x, y) => sc[y] - sc[x]);
      if (Math.abs(alpha) >= 100000) break;
    }
    return bestMove;
  }

  const rules = {
    setup(rng, o) {
      const S = [6, 8, 10].includes(+(o && o.size)) ? +o.size : 8, N = S * S, m = S / 2;
      const b = Array(N).fill(null), at = (r, c) => r * S + c;
      const start = o && o.start;
      if (start === 'side') { b[at(m - 1, m - 1)] = 1; b[at(m, m - 1)] = 1; b[at(m - 1, m)] = 0; b[at(m, m)] = 0; }
      else { b[at(m - 1, m - 1)] = 1; b[at(m, m)] = 1; b[at(m - 1, m)] = 0; b[at(m, m - 1)] = 0; }
      const tune = tuneOf(o);
      if (start === 'holes' || tune.holes > 0) {
        // holes in mirrored pairs, outside the centre and not on a corner (plus the Sandbox's extra pairs)
        const pairs = (start === 'holes' ? (S === 6 ? 1 : S === 8 ? 2 : 3) : 0) + tune.holes;
        let tries = 0, made = 0;
        while (made < pairs && tries++ < 200) {
          const r = rng.int(S), c = rng.int(S), i = at(r, c), j = at(S - 1 - r, S - 1 - c);
          if (Math.abs(r - (m - 0.5)) < 2 && Math.abs(c - (m - 0.5)) < 2) continue;
          if ((r === 0 || r === S - 1) && (c === 0 || c === S - 1)) continue;
          if (b[i] != null || b[j] != null || i === j) continue;
          b[i] = -1; b[j] = -1; made++;
        }
      }
      const s = { b, turn: 0, tn: tune };
      if (o && o.goal === 'least') s.a = 1;
      return s;
    },
    moves: (s) => legal(s.b, s.turn),
    apply: (s, i) => { const b = s.b.slice(); b[i] = s.turn; for (const f of flips(s.b, i, s.turn)) b[f] = s.turn; return next(s, b, 1 - s.turn); },
    pass: (s) => next(s, s.b, 1 - s.turn),
    autoPass: true,
    result(s) {
      const full = s.b.every((v) => v != null);
      if (!full && (legal(s.b, 0).length || legal(s.b, 1).length)) return null;
      const a = count(s.b, 0), c = count(s.b, 1);
      if (s.a) return { winner: a < c ? 0 : c < a ? 1 : -1 }; // Anti-Reversi: fewest discs wins
      return { winner: a > c ? 0 : c > a ? 1 : -1 };
    },
    score: (s, i) => count(s.b, i),
    evaluate: (s, p) => evaluate(s.b, p, !!s.a),
    ai(s, level, rng) {
      const ms = legal(s.b, s.turn);
      if (!ms.length) return null;
      // Sandbox: err scales the chance of a careless move, think the time budget (both 1 in the real game: same draws)
      const e = tn(s, 'err'), th = tn(s, 'think');
      if (e > 1 && rng.chance((e - 1) / 4)) return rng.pick(ms);
      if (level === 0) {
        if (rng.chance(Math.min(1, 0.5 * e))) return rng.pick(ms);
        // greedy: as many discs as possible (in Anti-Reversi as few as possible)
        let best = ms[0], bn = -Infinity;
        for (const i of rng.shuffle(ms.slice())) { const n = flips(s.b, i, s.turn).length * (s.a ? -1 : 1); if (n > bn) { bn = n; best = i; } }
        return best;
      }
      if (level === 1) return rng.chance(Math.min(1, 0.15 * e)) ? rng.pick(ms) : search(s, 2, 250 * th);
      return search(s, 20, (sz(s.b) > 8 ? 650 : 520) * th);
    },
  };

  /* ---------- levels ---------- */
  const LV = [];
  const add = (n, size, start, ai, goal) => { for (let i = 0; i < n; i++) LV.push([size, start, ai, goal || 'most']); };
  add(4, 6, 'cross', '0'); add(2, 6, 'side', '0'); add(4, 6, 'cross', '1');
  add(3, 8, 'cross', '0'); add(5, 8, 'cross', '1'); add(2, 8, 'side', '1'); add(2, 8, 'holes', '1');
  add(2, 6, 'holes', '1'); add(2, 10, 'holes', '1'); add(2, 6, 'cross', '2'); add(2, 6, 'holes', '2');
  add(2, 10, 'cross', '0'); add(4, 10, 'cross', '1'); add(2, 10, 'side', '1'); add(2, 10, 'cross', '2');
  add(3, 8, 'cross', '2'); add(2, 8, 'side', '2'); add(1, 8, 'holes', '2'); add(1, 10, 'holes', '2');
  // Anti-Reversi (added later, at the end, so the levels before keep their number)
  add(3, 6, 'cross', '0', 'least'); add(3, 8, 'cross', '0', 'least'); add(3, 6, 'cross', '1', 'least'); add(3, 8, 'cross', '1', 'least'); add(2, 8, 'cross', '2', 'least');
  const AI_TXT = { 0: T('easy', 'makkelijke'), 1: T('normal', 'normale'), 2: T('hard', 'moeilijke') };
  const START_TXT = { cross: '', side: T(', side by side', ', naast elkaar'), holes: T(', with holes', ', met gaten') };
  const wideMargin = (size) => (size === 6 ? 6 : size === 8 ? 10 : 16);
  const levels = {
    count: LV.length,
    worlds: [[T('Small board', 'Klein bord'), 1], [T('The real deal', 'Het echte werk'), 11], [T('Swiss cheese', 'Gatenkaas'), 23], [T('Wide field', 'Groot veld'), 31], [T('Master move', 'Meesterzet'), 41], [T('Fewest wins', 'Minste wint'), 48]],
    get(n) {
      const [size, start, ai, goal] = LV[Math.max(0, Math.min(LV.length - 1, n - 1))];
      const need = goal === 'least' ? Math.round(wideMargin(size) / 2) : wideMargin(size);
      const options = { size, start, ai };
      if (goal === 'least') options.goal = 'least';
      return {
        options,
        goal: T('Beat the ' + AI_TXT[ai] + ' computer (', 'Win van de ' + AI_TXT[ai] + ' computer (') + size + '×' + size + START_TXT[start] + (goal === 'least' ? T(', fewest discs wins', ', minste schijven wint') : '') + ')',
        stars: (r) => (r.hints ? 1 : r.data && r.data.margin >= need ? 3 : 2),
        starsText: T('Three stars: win without Undo by at least ' + need + ' discs.', 'Drie sterren: win zonder Ongedaan met minstens ' + need + ' schijven verschil.'),
      };
    },
  };

  /* ---------- extra facts for levels and achievements ---------- */
  let final = null;
  const seatOf = (info) => { const hs = info.players.map((p, i) => (p.ai || p.remote ? -1 : i)).filter((i) => i >= 0); return hs.length === 1 ? hs[0] : null; };
  function collect() {
    if (!final) return {};
    const { s, info } = final, r = info.result || {}, me = seatOf(info), S = sz(s.b), g = geo(S);
    const vsAI = info.players.some((p) => p.ai);
    if (me == null) return { vsAI, size: S };
    const mine = count(s.b, me), theirs = count(s.b, 1 - me);
    // margin: how far you won by (in Anti-Reversi you win with fewer discs)
    return { vsAI, size: S, holes: s.b.some((v) => v === -1), anti: !!s.a, won: r.winner === me, mine, theirs, margin: s.a ? theirs - mine : mine - theirs, corners: g.CORNERS.filter((c) => s.b[c] === me).length };
  }

  const game = App.registerBoardGame({
    id: 'reversi', name: 'Reversi', cat: 'board',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls. Colour-blind mode puts a symbol on every colour.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing. Kleurenblindmodus zet een symbool op elke kleur.') }, { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with extra holes in the board and the computer\'s mistakes and thinking time.', 'Zandbak: speel met extra gaten in het bord en de fouten en bedenktijd van de computer.') }, { by: 'IAMichan', date: '2026-12-11', what: T('New variant Anti-Reversi: whoever has the fewest discs at the end wins. With its own levels and achievement.', 'Nieuwe variant Anti-reversi: wie aan het eind de minste schijven heeft, wint. Met eigen levels en prestatie.') }],
    desc: T('Trap discs and flip them to your colour.', 'Sluit schijven in en draai ze om naar jouw kleur.'),
    tags: 'othello flip discs anti reversi antireversi minste schijven',
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Choose a square', 'Kies een vak') },
      { keys: ['Enter', 'Space'], pad: 'A', touch: T('Tap a square', 'Tik op een vak'), do: T('Place your disc', 'Leg je schijf') },
    ],
    icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><circle cx="9" cy="9" r="2.3"/><circle cx="15" cy="9" r="2.3" fill="currentColor"/><circle cx="9" cy="15" r="2.3" fill="currentColor"/><circle cx="15" cy="15" r="2.3"/>',
    help: T(
      '<p>Place a disc so that you trap one or more of your opponent\'s discs between your new disc and another of your discs, in a straight or diagonal line. The trapped discs become yours.</p><p>The dots show where you can move. If you can\'t move, you lose your turn. When nobody can move any more, whoever has the most discs wins.</p>'
      + '<h3>Variants</h3><ul><li><b>Board</b>: 6×6 for a quick game, classic 8×8, or 10×10 for a long battle.</li>'
      + '<li><b>Start</b>: the classic cross, the four discs side by side (each colour in its own column), or a board with holes where nobody can play. You can\'t trap across a hole.</li>'
      + '<li><b>Goal</b>: classic, where the most discs win, or Anti-Reversi, where whoever has the <i>fewest</i> discs at the end wins. The rules for placing and flipping stay the same; in Anti-Reversi corners and edges are a burden, because those discs never flip back.</li></ul>',
      '<p>Leg een schijf zo dat je een of meer schijven van de ander insluit tussen jouw nieuwe schijf en een andere schijf van jou, recht of schuin. Die ingesloten schijven worden van jou.</p><p>De stipjes tonen waar je mag zetten. Kun je niet, dan ben je de beurt kwijt. Als niemand meer kan, wint wie de meeste schijven heeft.</p>'
        + '<h3>Varianten</h3><ul><li><b>Bord</b>: 6×6 voor een snel potje, 8×8 klassiek of 10×10 voor een lange strijd.</li>'
        + '<li><b>Start</b>: het klassieke kruis, de vier schijven naast elkaar (elke kleur in een eigen kolom), of een bord met gaten waar niemand mag liggen. Over een gat kun je niet insluiten.</li>'
        + '<li><b>Doel</b>: klassiek, waarbij de meeste schijven winnen, of Anti-reversi, waarbij wie aan het eind de <i>minste</i> schijven heeft wint. Leggen en omdraaien gaan hetzelfde; bij Anti-reversi zijn hoeken en randen een last, want die schijven draaien nooit meer terug.</li></ul>'),
    players: { min: 2, max: 2 },
    options: [
      { key: 'size', label: T('Board', 'Bord'), choices: [[6, '6×6'], [8, '8×8'], [10, '10×10']], def: 8 },
      { key: 'start', label: T('Start', 'Start'), choices: [['cross', T('Cross', 'Kruis')], ['side', T('Side by side', 'Naast elkaar')], ['holes', T('With holes', 'Met gaten')]], def: 'cross' },
      { key: 'goal', label: T('Goal', 'Doel'), choices: [['most', T('Most discs', 'Meeste schijven')], ['least', T('Fewest discs', 'Minste schijven')]], def: 'most' },
    ],
    levels,
    tune: TUNE,
    achievements: [
      { id: 'corners', name: T('Four corners', 'Vier hoeken'), desc: T('Beat the computer while holding all four corners.', 'Win van de computer met alle vier de hoeken.'), icon: 'crown', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.corners === 4) },
      { id: 'wipeout', name: T('Clean sweep', 'Schoon schip'), desc: T('Win with the computer left without a single disc.', 'Win zo dat de computer geen enkele schijf meer heeft.'), icon: 'flame', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.theirs === 0) },
      { id: 'crushing', name: T('Overwhelming', 'Overmacht'), desc: T('Beat the computer by at least 30 discs.', 'Win van de computer met minstens 30 schijven verschil.'), icon: 'trophy', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.margin >= 30) },
      { id: 'close', name: T('By a whisker', 'Op het nippertje'), desc: T('Beat the computer by 2 discs or fewer.', 'Win van de computer met 2 schijven verschil of minder.'), icon: 'clock', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.margin <= 2) },
      { id: 'big', name: T('Landowner', 'Grootgrondbezitter'), desc: T('Beat the computer on 10×10.', 'Win op 10×10 van de computer.'), icon: 'globe', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.size === 10) },
      { id: 'holes', name: T('Swiss cheese', 'Gatenkaas'), desc: T('Beat the computer in a game with holes.', 'Win een potje met gaten van de computer.'), icon: 'bulb', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.holes) },
      { id: 'anti', name: T('Less is more', 'Minder is meer'), desc: T('Beat the computer at Anti-Reversi.', 'Win een potje Anti-reversi van de computer.'), icon: 'restart', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.anti) },
      { id: 'master', name: T('Flip master', 'Omdraaimeester'), desc: T('Beat the hard computer on 8×8.', 'Win op 8×8 van de moeilijke computer.'), icon: 'medal', test: (e) => !!(e.data && e.data.vsAI && e.data.won && !e.data.anti && e.data.size === 8 && String(e.options && e.options.ai) === '2') },
    ],
    rules,
    css: `
    .rv { width: min(100%, 460px); padding-bottom: 8px; }
    .rv-grid { position: relative; display: grid; grid-template-columns: repeat(8, 1fr); grid-template-rows: repeat(8, 1fr); gap: 2px; padding: 12px; border-radius: 16px; aspect-ratio: 1;
      background: linear-gradient(var(--p-felt-d), var(--p-felt-d)) content-box,
        repeating-linear-gradient(94deg, transparent 0 10px, rgba(60, 30, 5, .13) 10px 12px, transparent 12px 21px, rgba(255, 230, 190, .1) 21px 23px), var(--p-wood-d);
      border: 2px solid var(--ill-ink); box-shadow: inset 0 0 0 10px transparent, 0 5px 0 #7E5530, 0 5px 0 2px var(--ill-ink), 0 12px 0 2px var(--ill-shadow); }
    .rv-grid::after { content: ""; position: absolute; inset: 10px; border: 2px solid var(--ill-ink); border-radius: 5px; pointer-events: none; }
    .rv-cell { position: relative; border: 0; padding: 0; border-radius: 2px; min-height: 0; background: var(--p-felt); display: grid; place-items: center; cursor: default; perspective: 300px; transition: background .15s; min-width: 0;
      background-image: radial-gradient(rgba(255,255,255,.05) 1px, transparent 1.4px); background-size: 5px 5px; }
    .rv-cell.ok { cursor: pointer; }
    .rv-cell.ok::after { content: ""; width: 26%; aspect-ratio: 1; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 1.5px var(--ill-ink); opacity: .55; transition: transform .15s, opacity .15s; }
    .rv-cell.ok:hover { background-color: #3A7C5D; }
    .rv-cell.ok:hover::after { transform: scale(1.6); opacity: .85; }
    .rv-cell.last::before { content: ""; position: absolute; right: 9%; top: 9%; width: 16%; aspect-ratio: 1; border-radius: 50%; background: var(--p-yellow); box-shadow: 0 0 0 1.5px var(--ill-ink); z-index: 2; }
    .rv-disc { position: relative; width: 80%; aspect-ratio: 1; border-radius: 50%; background: var(--to); margin-top: -6%;
      box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 0 0 5px rgba(255,255,255,.16), 0 3.5px 0 -1.5px color-mix(in srgb, var(--to) 55%, #000), 0 3.5px 0 .5px var(--ill-ink); }
    .rv-disc::after { content: ""; position: absolute; left: 22%; top: 18%; width: 24%; height: 14%; border-radius: 50%; background: rgba(255,255,255,.5); transform: rotate(-35deg); }
    .rv-disc.new { animation: rv-drop .3s var(--ease); }
    .rv-disc.flip { animation: rv-flip .5s var(--d, 0s) var(--ease) both; }
    .rv.wide { width: min(100%, 520px); }
    .rv-grid.s10 { gap: 1.5px; padding: 10px; }
    .rv-cell.hole { background: var(--p-wood-d); background-image: repeating-linear-gradient(45deg, rgba(35,31,42,.18) 0 2px, transparent 2px 6px); box-shadow: inset 0 0 0 1.5px var(--ill-ink), inset 0 3px 0 rgba(0,0,0,.25); border-radius: 4px; }
    @keyframes rv-drop { 0% { transform: translateY(-30%) scale(1.2); opacity: 0; } 60% { transform: translateY(3%) scale(.95); opacity: 1; } 100% { transform: none; } }
    @keyframes rv-flip {
      0% { transform: translateY(0) rotateY(0); background: var(--from); }
      49.9% { background: var(--from); }
      50% { transform: translateY(-18%) rotateY(90deg); background: var(--to); }
      100% { transform: translateY(0) rotateY(0); background: var(--to); }
    }
    `,
    view: {
      mount(el, api) {
        const { h } = api.ctx;
        const S = sz(api.state.b), N = S * S;
        final = null;
        const grid = h('div', { class: 'rv-grid board s' + S, role: 'grid', 'aria-label': T('Game board', 'Speelbord'), style: { gridTemplateColumns: 'repeat(' + S + ', 1fr)', gridTemplateRows: 'repeat(' + S + ', 1fr)' } });
        const cells = api.ctx.range(N).map((i) => grid.appendChild(h('button', { class: 'rv-cell' + (api.state.b[i] === -1 ? ' hole' : ''), 'aria-label': T('Square ', 'Vak ') + 'ABCDEFGHIJ'[i % S] + (Math.floor(i / S) + 1) + (api.state.b[i] === -1 ? T(', hole', ', gat') : ''), onclick: () => api.move(i) })));
        el.appendChild(h('div', { class: 'rv' + (S > 8 ? ' wide' : '') }, grid));
        api.ctx.input.grid(grid, '.rv-cell:not(.hole)', { start: (list) => list.findIndex((c) => !c.disabled) });
        let prev = null;
        return {
          render(s, info) {
            if (info.over) final = { s, info };
            const ms = info.myTurn ? new Set(legal(s.b, s.turn)) : new Set();
            const placed = typeof info.last === 'number' && prev && prev[info.last] == null ? info.last : -1;
            grid.style.setProperty('--c', info.players[s.turn].color);
            cells.forEach((c, i) => {
              const v = s.b[i];
              if (v === -1) { c.disabled = true; return; }
              c.classList.toggle('ok', ms.has(i));
              c.disabled = !ms.has(i);
              c.classList.toggle('last', i === info.last && v != null);
              let d = c.firstChild;
              if (v == null) { if (d) d.remove(); c._v = null; return; }
              if (!d) { d = c.appendChild(h('div', { class: 'rv-disc' + (prev && prev[i] == null ? ' new' : '') })); }
              const col = info.players[v].color;
              if (c._v != null && c._v !== v) {
                d.style.setProperty('--from', info.players[c._v].color);
                const dist = placed >= 0 ? Math.max(Math.abs(Math.floor(placed / S) - Math.floor(i / S)), Math.abs((placed % S) - (i % S))) : 1;
                d.style.setProperty('--d', (dist - 1) * 0.06 + 's');
                d.classList.remove('flip'); void d.offsetWidth; d.classList.add('flip');
              }
              d.style.setProperty('--to', col);
              d.dataset.sym = v; // colour-blind symbol of the owner (css/a11y.css)
              c._v = v;
            });
            prev = s.b.slice();
          },
        };
      },
    },
  });

  /* Pass extra facts to the game on finish (levels and achievements read them as data). */
  const mount0 = game.mount;
  game.mount = function (root, ctx) {
    const c = Object.create(ctx);
    c.finish = (o) => ctx.finish(Object.assign({}, o, { data: Object.assign({}, o && o.data, collect()) }));
    return mount0.call(this, root, c);
  };
})();
