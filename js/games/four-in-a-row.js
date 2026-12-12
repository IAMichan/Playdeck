/* Connect Four: standard 7 columns, 6 rows. Custom AI with iterative deepening (negamax + alpha-beta).
   Variants: board size (7×6, 8×7, 5×5, 9×7), five in a row and Pop out (you may also push one of your own discs out of
   the bottom row). Width, height, line length and s.pop live in the state. */
(function () {
  const T = App.T;
  const GEOS = {};
  /** Geometry for a w×h board with lines of k: windows, windows per cell, column order and centre value. */
  function geo(w, h, k) {
    const key = w + 'x' + h + 'x' + k;
    if (GEOS[key]) return GEOS[key];
    const N = w * h, WINDOWS = [];
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const er = r + dr * (k - 1), ec = c + dc * (k - 1);
        if (er < 0 || er >= h || ec < 0 || ec >= w) continue;
        const win = [];
        for (let j = 0; j < k; j++) win.push((r + dr * j) * w + (c + dc * j));
        WINDOWS.push(win);
      }
    }
    const BY_CELL = Array.from({ length: N }, () => []);
    WINDOWS.forEach((win) => win.forEach((i) => BY_CELL[i].push(win)));
    const mid = (w - 1) / 2;
    const ORDER = Array.from({ length: w }, (_, c) => c).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b);
    const CENTER = Array.from({ length: w }, (_, c) => Math.max(0, Math.round(mid - Math.abs(c - mid) + (w % 2 ? 1 : 0.5))));
    return (GEOS[key] = { W: w, H: h, K: k, N, WINDOWS, BY_CELL, ORDER, CENTER });
  }
  const G = (s) => geo(s.w || 7, s.h || 6, s.k || 4);
  const BOARDS = { '76': [7, 6], '87': [8, 7], '55': [5, 5], '97': [9, 7] };

  /* Tune (docs/game-contract.md). drop is a feel setting (only the animation); the computer's values only change in the
     Sandbox. The rules are pure, so setup copies those into the state (s.tn); a state without them plays with the defaults. */
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  const TUNE = [
    { key: 'drop', name: T('Drop speed', 'Valsnelheid'), desc: T('How fast a disc falls into the rack. Only the animation.', 'Hoe snel een schijf in het rek valt. Alleen de animatie.'), min: 0.4, max: 3, step: 0.1, def: 1, feel: true, fmt: pct(1) },
    { key: 'err', name: T('Computer mistakes', 'Fouten van de computer'), desc: T('How often the computer plays a careless move. Above 100% even the hard computer slips up.', 'Hoe vaak de computer een slordige zet doet. Boven 100% vergist zelfs de moeilijke computer zich.'), min: 0, max: 3, step: 0.1, def: 1, restart: true, fmt: pct(1) },
    { key: 'think', name: T('Thinking time', 'Bedenktijd'), desc: T('How long the computer may think about a move.', 'Hoe lang de computer over een zet mag nadenken.'), min: 0.1, max: 1.5, step: 0.05, def: 1, restart: true, fmt: pct(1) },
  ];
  const TD = Object.fromEntries(TUNE.map((t) => [t.key, t.def]));
  const tn = (s, k) => (s && s.tn && s.tn[k] != null ? s.tn[k] : TD[k]);
  const tuneOf = (o) => Object.fromEntries(TUNE.filter((t) => !t.feel).map((t) => [t.key, Number.isFinite(o && o.tune && o.tune[t.key]) ? o.tune[t.key] : t.def]));

  const winLine = (g, b) => g.WINDOWS.find((win) => b[win[0]] != null && win.every((i) => b[i] === b[win[0]]));
  const dropRow = (g, b, c) => { for (let r = g.H - 1; r >= 0; r--) if (b[r * g.W + c] == null) return r; return -1; };

  /** Heuristic score for player p (positive = good for p). */
  function evaluate(g, b, p) {
    let s = 0;
    for (let i = 0; i < g.N; i++) if (b[i] != null) s += (b[i] === p ? 1 : -1) * g.CENTER[i % g.W] * 3;
    for (const w of g.WINDOWS) {
      let m = 0, t = 0;
      for (const i of w) { const v = b[i]; if (v === p) m++; else if (v != null) t++; }
      if (m && t) continue;
      if (m === g.K - 1) s += 50; else if (m === g.K - 2) s += 8; else if (t === g.K - 1) s -= 60; else if (t === g.K - 2) s -= 8;
    }
    return s;
  }

  /* ---------- Pop out ----------
     A move is a column c (drop a disc) or -(c + 1) (push your own disc out of the bottom of column c; the discs above
     slide down). After a pop both players can have a row at once: then the other player wins, because you gave them
     theirs. A full rack is no draw, since you may still pop; with no move left, or after POP_CAP moves, it's a draw. */
  const POP_CAP = 150;
  const popOf = (m) => -m - 1;
  function popMoves(g, b, p) {
    const out = g.ORDER.filter((c) => b[c] == null);
    for (const c of g.ORDER) if (b[(g.H - 1) * g.W + c] === p) out.push(-c - 1);
    return out;
  }
  function popApply(g, b, m, p) {
    const nb = b.slice();
    if (m >= 0) { nb[dropRow(g, nb, m) * g.W + m] = p; return nb; }
    const c = popOf(m);
    for (let r = g.H - 1; r > 0; r--) nb[r * g.W + c] = nb[(r - 1) * g.W + c];
    nb[c] = null;
    return nb;
  }
  /** Who has a row: { line, owners: Set }. */
  function rows(g, b) {
    let line = null;
    const owners = new Set();
    for (const win of g.WINDOWS) {
      const v = b[win[0]];
      if (v == null || owners.has(v)) continue;
      if (win.every((i) => b[i] === v)) { owners.add(v); if (!line) line = win; if (owners.size === 2) break; }
    }
    return { line, owners };
  }
  function popResult(s) {
    const g = G(s), { owners } = rows(g, s.b);
    if (owners.size) {
      // both at once (only after a pop): whoever popped (the player not to move) loses
      const winner = owners.size === 2 ? s.turn : [...owners][0];
      return { winner, line: g.WINDOWS.find((win) => win.every((i) => s.b[i] === winner)) };
    }
    if ((s.ply || 0) >= POP_CAP || !popMoves(g, s.b, s.turn).length) return { winner: -1 };
    return null;
  }
  /** Negamax over Pop out positions (immutable boards: pops shift whole columns). */
  function popSearch(state, maxDepth, budget) {
    const g = G(state), me = state.turn, t0 = performance.now();
    let nodes = 0, aborted = false;
    const term = (st, ply) => { const r = popResult(st); return r ? (r.winner === -1 ? 0 : r.winner === st.turn ? 100000 - ply : -100000 + ply) : null; };
    function negamax(st, depth, alpha, beta, ply) {
      if ((++nodes & 255) === 0 && performance.now() - t0 > budget) { aborted = true; return 0; }
      const t = term(st, ply);
      if (t != null) return t;
      if (depth === 0) return evaluate(g, st.b, st.turn);
      let best = -Infinity;
      for (const m of popMoves(g, st.b, st.turn)) {
        const v = -negamax({ b: popApply(g, st.b, m, st.turn), turn: 1 - st.turn, ply: st.ply + 1, w: st.w, h: st.h, k: st.k, pop: 1 }, depth - 1, -beta, -alpha, ply + 1);
        if (aborted) return 0;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    }
    let order = popMoves(g, state.b, me), bestMove = order[0];
    const ply0 = state.ply || 0;
    for (let d = 1; d <= maxDepth; d++) {
      let alpha = -Infinity, bm = null;
      const sc = {};
      for (const m of order) {
        const v = -negamax({ b: popApply(g, state.b, m, me), turn: 1 - me, ply: ply0 + 1, w: state.w, h: state.h, k: state.k, pop: 1 }, d - 1, -Infinity, -alpha, 1);
        if (aborted) break;
        sc[m] = v;
        if (v > alpha) { alpha = v; bm = m; }
      }
      if (aborted || bm == null) break;
      bestMove = bm;
      order = order.slice().sort((x, y) => sc[y] - sc[x]);
      if (Math.abs(alpha) >= 90000) break;
    }
    return bestMove;
  }

  /* ---------- fast search on a mutable board ---------- */
  function search(state, maxDepth, budget) {
    const g = G(state), { W, N, ORDER, BY_CELL, K } = g;
    const b = state.b.slice(), me = state.turn;
    const t0 = performance.now();
    let nodes = 0, aborted = false;
    const wins = (i, p) => BY_CELL[i].some((w) => { for (let j = 0; j < K; j++) if (b[w[j]] !== p) return false; return true; });
    function negamax(p, depth, alpha, beta, ply, filled) {
      if ((++nodes & 1023) === 0 && performance.now() - t0 > budget) { aborted = true; return 0; }
      if (filled === N) return 0;
      // immediate win?
      for (const c of ORDER) { const r = dropRow(g, b, c); if (r < 0) continue; const i = r * W + c; b[i] = p; const w = wins(i, p); b[i] = null; if (w) return 100000 - ply; }
      if (depth === 0) return evaluate(g, b, p);
      let best = -Infinity;
      for (const c of ORDER) {
        const r = dropRow(g, b, c); if (r < 0) continue;
        const i = r * W + c; b[i] = p;
        const v = -negamax(1 - p, depth - 1, -beta, -alpha, ply + 1, filled + 1);
        b[i] = null;
        if (aborted) return 0;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    }
    const filled0 = b.filter((v) => v != null).length;
    let bestMove = ORDER.find((c) => dropRow(g, b, c) >= 0), order = ORDER.filter((c) => dropRow(g, b, c) >= 0);
    for (let d = 1; d <= maxDepth; d++) {
      let alpha = -Infinity, bm = null, scores = {};
      for (const c of order) {
        const r = dropRow(g, b, c), i = r * W + c;
        b[i] = me;
        const v = wins(i, me) ? 100000 : -negamax(1 - me, d - 1, -Infinity, -alpha, 1, filled0 + 1);
        b[i] = null;
        if (aborted) break;
        scores[c] = v;
        if (v > alpha) { alpha = v; bm = c; }
      }
      if (aborted) break;
      bestMove = bm;
      order = order.slice().sort((x, y) => scores[y] - scores[x]);
      if (alpha >= 90000 || alpha <= -90000) break;
      if (filled0 + d >= N) break;
    }
    return bestMove;
  }

  /* ---------- levels ---------- */
  // [board, line length, computer, extra, rule] with extra: null, or { moves: n } = win within n own moves
  const LV = [];
  const add = (n, board, k, ai, extra, rule) => { for (let i = 0; i < n; i++) LV.push([board, k, ai, extra || null, rule || 'drop']); };
  add(4, '76', '4', '0'); add(2, '55', '4', '0'); add(2, '76', '4', '0', { moves: 12 });
  add(4, '76', '4', '1'); add(2, '55', '4', '1'); add(2, '87', '4', '1');
  add(3, '87', '5', '0'); add(2, '97', '5', '0'); add(3, '87', '5', '1'); add(2, '97', '5', '1');
  add(2, '76', '4', '1', { moves: 14 }); add(2, '87', '4', '1', { moves: 14 }); add(2, '55', '4', '2'); add(2, '97', '5', '2');
  add(3, '76', '4', '2'); add(3, '87', '4', '2'); add(2, '87', '5', '2'); add(1, '97', '4', '2');
  // Pop out (added later, at the end, so the levels before keep their number)
  add(3, '76', '4', '0', null, 'pop'); add(3, '76', '4', '1', null, 'pop'); add(2, '87', '4', '1', null, 'pop'); add(2, '76', '4', '2', null, 'pop');
  const BNAME = { '76': '7×6', '87': '8×7', '55': '5×5', '97': '9×7' };
  const AI_TXT = { 0: T('easy', 'makkelijke'), 1: T('normal', 'normale'), 2: T('hard', 'moeilijke') };
  const levels = {
    count: LV.length,
    worlds: [[T('First discs', 'Eerste schijven'), 1], [T('Rack work', 'Rekwerk'), 9], [T('Five in a row', 'Vijf op een rij'), 17], [T('Tempo and tactics', 'Tempo en tactiek'), 27], [T('Master of the rack', 'Meester van het rek'), 35], [T('Pop out', 'Uitduwen'), 44]],
    get(n) {
      const [board, k, ai, extra, rule] = LV[Math.max(0, Math.min(LV.length - 1, n - 1))];
      const opts = { board, line: k, ai };
      if (rule === 'pop') opts.rule = 'pop';
      const where = ' (' + BNAME[board] + (k === '5' ? T(', five in a row', ', vijf op een rij') : '') + (rule === 'pop' ? T(', pop out', ', uitduwen') : '') + ')';
      if (extra && extra.moves) {
        return {
          options: opts, goal: T('Beat the ' + AI_TXT[ai] + ' computer within ' + extra.moves + ' moves' + where, 'Win binnen ' + extra.moves + ' zetten van de ' + AI_TXT[ai] + ' computer' + where),
          pass: (r) => !!(r.win && r.data && r.data.myMoves <= extra.moves),
          stars: (r) => (r.hints ? 1 : r.data.myMoves <= extra.moves - 3 ? 3 : 2),
          starsText: T('Three stars: win within ' + (extra.moves - 3) + ' moves without Undo.', 'Drie sterren: win binnen ' + (extra.moves - 3) + ' zetten zonder Ongedaan.'),
        };
      }
      return {
        options: opts, goal: T('Beat the ' + AI_TXT[ai] + ' computer' + where, 'Win van de ' + AI_TXT[ai] + ' computer' + where),
        stars: (r) => (r.hints ? 1 : r.data && r.data.myMoves <= (k === '5' || rule === 'pop' ? 16 : 13) ? 3 : 2),
        starsText: T('Three stars: win without Undo within ' + (k === '5' || rule === 'pop' ? 16 : 13) + ' moves.', 'Drie sterren: win zonder Ongedaan binnen ' + (k === '5' || rule === 'pop' ? 16 : 13) + ' zetten.'),
      };
    },
  };

  /* ---------- extra facts for levels and achievements ---------- */
  let final = null;
  const seatOf = (info) => { const hs = info.players.map((p, i) => (p.ai || p.remote ? -1 : i)).filter((i) => i >= 0); return hs.length === 1 ? hs[0] : null; };
  function collect(ctx) {
    if (!final) return {};
    const { s, info } = final, r = info.result || {}, me = seatOf(info), g = G(s);
    const vsAI = info.players.some((p) => p.ai);
    // with Pop out discs leave the rack again, so count the moves instead
    const mine = me == null ? 0 : s.pop ? Math.ceil(((s.ply || 0) - me) / 2) : s.b.filter((v) => v === me).length;
    const line = r.line || [];
    const dirs = line.length > 1 ? line[1] - line[0] : 0;
    const d = { vsAI, w: g.W, h: g.H, k: g.K, pop: !!s.pop, won: me != null && r.winner === me, draw: r.winner === -1, myMoves: mine, full: s.b.every((v) => v != null), diag: dirs === g.W + 1 || dirs === g.W - 1 };
    if (vsAI) ctx.setStat('streak', d.won ? ctx.stat('streak', 0) + 1 : 0);
    return d;
  }

  const game = App.registerBoardGame({
    id: 'four-in-a-row', name: T('Four in a Row', 'Vier op een rij'), cat: 'board',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls. Colour-blind mode puts a symbol on every colour.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing. Kleurenblindmodus zet een symbool op elke kleur.') }, { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with the computer\'s mistakes and thinking time. Under the gear: how fast the discs drop.', 'Zandbak: speel met de fouten en bedenktijd van de computer. Onder het tandwiel: hoe snel de schijven vallen.') }, { by: 'IAMichan', date: '2026-12-11', what: T('New variant Pop out: you may also push one of your own discs out of the bottom row. With its own levels and achievement.', 'Nieuwe variant Uitduwen: je mag ook een eigen schijf uit de onderste rij duwen. Met eigen levels en prestatie.') }],
    desc: T('Drop discs and get four in a row.', 'Laat schijven vallen en maak er vier op een rij.'),
    tags: 'connect four 4 in a row op een rij pop out uitduwen',
    icon: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8" cy="9" r="1.6"/><circle cx="12" cy="9" r="1.6"/><circle cx="16" cy="9" r="1.6"/><circle cx="8" cy="15" r="1.6" fill="currentColor"/><circle cx="12" cy="15" r="1.6" fill="currentColor"/><circle cx="16" cy="15" r="1.6"/>',
    controls: [
      { keys: ['Left', 'Right'], pad: 'dpad', do: T('Choose a column', 'Kies een kolom') },
      { keys: ['Enter', 'Space', 'Down'], pad: 'A', touch: T('Tap a column', 'Tik op een kolom'), do: T('Drop your disc', 'Schijf laten vallen') },
      { keys: ['P', 'Up'], pad: 'X', touch: T('Tap the button under the column', 'Tik op de knop onder de kolom'), do: T('Pop out: push your disc out of the bottom', 'Uitduwen: duw je schijf er onderaan uit') },
    ],
    help: T(
      '<p>Take turns dropping a disc into a column; it falls to the lowest free space. The first to get four discs in a row (horizontally, vertically or diagonally) wins. A full rack without a row is a draw.</p><p>Tap a column to drop your disc.</p>'
      + '<h3>Variants</h3><ul><li><b>Rack</b>: play on the classic 7×6 rack, a big 8×7 or 9×7 rack, or a small 5×5 rack that fills up fast.</li>'
      + '<li><b>Five in a row</b>: you need five discs in a row. That takes more patience and works best on a big rack.</li>'
      + '<li><b>Pop out</b>: instead of dropping a disc you may push one of your own discs out of the bottom row; the discs above it slide down one place. Tap the button under the column to pop your disc out. If a pop gives both players a row at once, the other player wins. A full rack is no draw here, because you can still pop; after 150 moves it is a draw.</li></ul>'
      + '<p>The levels also include speed challenges: win within a set number of moves.</p>',
      '<p>Om de beurt laat je een schijf in een kolom vallen; hij zakt naar het laagste vrije vak. Wie als eerste vier schijven op een rij heeft (horizontaal, verticaal of diagonaal) wint. Is het rek vol zonder rij, dan is het gelijkspel.</p><p>Tik op een kolom om je schijf te laten vallen.</p>'
        + '<h3>Varianten</h3><ul><li><b>Rek</b>: speel op het klassieke rek van 7×6, een groot rek van 8×7 of 9×7, of een klein rek van 5×5 waar alles snel vol zit.</li>'
        + '<li><b>Vijf op een rij</b>: je hebt vijf schijven op een rij nodig. Dat vraagt meer geduld en werkt het best op een groot rek.</li>'
        + '<li><b>Uitduwen</b>: in plaats van een schijf te laten vallen mag je een eigen schijf uit de onderste rij duwen; de schijven erboven zakken een plek. Tik op de knop onder de kolom om je schijf eruit te duwen. Krijgen door het uitduwen allebei de spelers tegelijk een rij, dan wint de ander. Een vol rek is hier geen gelijkspel, want je kunt nog uitduwen; na 150 zetten is het gelijkspel.</li></ul>'
        + '<p>In de levels zijn er ook snelheidsopdrachten: win binnen een aantal zetten.</p>'),
    players: { min: 2, max: 2 },
    options: [
      { key: 'board', label: T('Rack', 'Rek'), choices: [['76', '7×6'], ['87', '8×7'], ['97', '9×7'], ['55', '5×5']], def: '76' },
      { key: 'line', label: T('In a row', 'Op een rij'), choices: [['4', T('Four', 'Vier')], ['5', T('Five', 'Vijf')]], def: '4' },
      { key: 'rule', label: T('Rules', 'Regels'), choices: [['drop', T('Classic', 'Klassiek')], ['pop', T('Pop out', 'Uitduwen')]], def: 'drop' },
    ],
    levels,
    tune: TUNE,
    achievements: [
      { id: 'diagonal', name: T('Slant shot', 'Scheve schaats'), desc: T('Beat the computer with a diagonal row.', 'Win van de computer met een schuine rij.'), icon: 'bolt', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.diag) },
      { id: 'fast', name: T('Rocket start', 'Raketstart'), desc: T('Beat the computer within 7 moves.', 'Win van de computer binnen 7 zetten.'), icon: 'flame', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.myMoves <= 7) },
      { id: 'five', name: T('Handful', 'Handvol'), desc: T('Beat the computer in a game of five in a row.', 'Win een potje vijf op een rij van de computer.'), icon: 'starFill', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.k === 5) },
      { id: 'big', name: T('Big racks', 'Grote rekken'), desc: T('Beat the computer on the 9×7 rack.', 'Win op het rek van 9×7 van de computer.'), icon: 'trophy', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.w === 9) },
      { id: 'small', name: T('Tight squeeze', 'Krap behuisd'), desc: T('Beat the normal or hard computer on the 5×5 rack.', 'Win op het rek van 5×5 van de normale of moeilijke computer.'), icon: 'medal', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.w === 5 && String(e.options && e.options.ai) !== '0') },
      { id: 'master', name: T('Rack master', 'Rekmeester'), desc: T('Beat the hard computer.', 'Win van de moeilijke computer.'), icon: 'crown', test: (e) => !!(e.data && e.data.vsAI && e.data.won && String(e.options && e.options.ai) === '2') },
      { id: 'streak', name: T('Unstoppable', 'Niet te stoppen'), desc: T('Beat the computer five times in a row.', 'Win vijf keer op rij van de computer.'), icon: 'flag', test: () => App.records('four-in-a-row').get('stat:streak', 0) >= 5 },
      { id: 'pop', name: T('Pop star', 'Uitduwer'), desc: T('Beat the computer at Pop out.', 'Win een potje Uitduwen van de computer.'), icon: 'restart', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.pop) },
      { id: 'full', name: T('To the brim', 'Tot de rand'), desc: T('Play a game until the rack is completely full.', 'Speel een potje tot het rek helemaal vol is.'), icon: 'clock', test: (e) => !!(e.data && e.data.full && e.data.draw) },
    ],
    rules: {
      setup(rng, o) {
        const bd = BOARDS[o && o.board] || BOARDS['76'];
        const k = String(o && o.line) === '5' ? 5 : 4;
        const s = { w: bd[0], h: bd[1], k, b: Array(bd[0] * bd[1]).fill(null), turn: 0, tn: tuneOf(o) };
        if (o && o.rule === 'pop') { s.pop = 1; s.ply = 0; }
        return s;
      },
      moves: (s) => { const g = G(s); if (s.pop) return popResult(s) ? [] : popMoves(g, s.b, s.turn); return winLine(g, s.b) ? [] : g.ORDER.filter((c) => s.b[c] == null); },
      apply: (s, c) => {
        const g = G(s);
        if (s.pop) { const o = { w: s.w, h: s.h, k: s.k, b: popApply(g, s.b, c, s.turn), turn: 1 - s.turn, pop: 1, ply: (s.ply || 0) + 1 }; if (s.tn) o.tn = s.tn; return o; }
        const b = s.b.slice(); b[dropRow(g, b, c) * g.W + c] = s.turn; const o = { w: s.w, h: s.h, k: s.k, b, turn: 1 - s.turn }; if (s.tn) o.tn = s.tn; return o;
      },
      result: (s) => { if (s.pop) return popResult(s); const l = winLine(G(s), s.b); return l ? { winner: s.b[l[0]], line: l } : s.b.every((v) => v != null) ? { winner: -1 } : null; },
      evaluate: (s, p) => evaluate(G(s), s.b, p),
      ai(s, level, rng) {
        const ms = s.pop ? popMoves(G(s), s.b, s.turn) : G(s).ORDER.filter((c) => s.b[c] == null);
        if (!ms.length) return null;
        // Sandbox: err scales the chance of a careless move, think the time budget (both 1 in the real game: same draws)
        const e = tn(s, 'err'), th = tn(s, 'think');
        if (e > 1 && rng.chance((e - 1) / 4)) return rng.pick(ms);
        const find = s.pop ? popSearch : search;
        if (level === 0) return rng.chance(Math.min(1, 0.45 * e)) ? rng.pick(ms) : find(s, 2, 200 * th);
        if (level === 1) return rng.chance(Math.min(1, 0.1 * e)) ? find(s, 2, 200 * th) : find(s, 4, 300 * th);
        return find(s, 42, 560 * th);
      },
    },
    css: `
    .v4 { width: min(100%, 440px); display: flex; flex-direction: column; gap: 4px; padding-bottom: 18px; }
    .v4-grid { position: relative; display: grid; grid-template-columns: repeat(7, 1fr); gap: 0; padding: 8px; border-radius: 16px; aspect-ratio: 7 / 6.1;
      background: #2A3D63; border: 2px solid var(--ill-ink); box-shadow: inset 0 2px 0 rgba(255,255,255,.14), 0 5px 0 #172440, 0 5px 0 2px var(--ill-ink); }
    /* legs of the rack */
    .v4-grid::before, .v4-grid::after { content: ""; position: absolute; bottom: -20px; width: 15%; height: 14px; border: 2px solid var(--ill-ink); border-radius: 4px 4px 6px 6px; background: #2A3D63; box-shadow: inset 0 3px 0 rgba(255,255,255,.12), 0 3px 0 var(--ill-shadow); z-index: -1; }
    .v4-grid::before { left: -3%; transform: skewX(-8deg); } .v4-grid::after { right: -3%; transform: skewX(8deg); }
    .v4-col { display: grid; grid-template-rows: repeat(6, 1fr); border: 0; background: none; padding: 0; cursor: pointer; border-radius: 0; position: relative; min-width: 0; background: #0C1322; }
    .v4-col:disabled { cursor: default; }
    .v4-cell { position: relative; display: grid; place-items: center; }
    /* front of the rack with holes: lies over the discs */
    .v4-cell::after { content: ""; position: absolute; inset: -1px; z-index: 2; pointer-events: none;
      background: radial-gradient(circle at 50% 56%, transparent 0 39%, rgba(0,0,0,.28) 39.5% 44%, transparent 44.5%),
        radial-gradient(circle at 50% 44%, transparent 0 39%, rgba(255,255,255,.2) 39.5% 43%, transparent 43.5%), #2A3D63;
      -webkit-mask: radial-gradient(circle at 50% 50%, transparent 0 38.5%, #000 39%); mask: radial-gradient(circle at 50% 50%, transparent 0 38.5%, #000 39%); }
    .v4-col:first-child .v4-cell::after { border-left: 0; }
    .v4-col:not(:disabled):hover .v4-cell::after, .v4-col.focus .v4-cell::after { background-color: #34507F; }
    .v4-disc { position: relative; width: 82%; aspect-ratio: 1; border-radius: 50%; background: var(--c); z-index: 1;
      box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 0 0 6px rgba(0,0,0,.14), inset 0 0 0 7.5px rgba(255,255,255,.2); }
    .v4-disc::after { content: ""; position: absolute; left: 24%; top: 20%; width: 22%; height: 13%; border-radius: 50%; background: rgba(255,255,255,.55); transform: rotate(-35deg); }
    .v4-disc.drop { animation: v4-drop var(--t, .4s) cubic-bezier(.45, 0, .9, .5) both, v4-land .2s var(--t, .4s) ease-out; }
    .v4-disc.win { animation: v4-win 1.1s ease-in-out infinite; background: radial-gradient(circle, var(--p-yellow) 0 22%, var(--ill-ink) 23% 27%, var(--c) 28%); }
    .v4-disc.dim { filter: saturate(.35) brightness(.75); transition: filter .4s; }
    .v4-head { display: grid; grid-template-columns: repeat(7, 1fr); padding: 0 10px; height: 26px; align-items: end; }
    .v4-head i { justify-self: center; width: 62%; max-width: 44px; aspect-ratio: 1; margin-bottom: -10px; border-radius: 50%; background: var(--c); box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 0 0 6px rgba(0,0,0,.14); opacity: 0; transform: translateY(-6px); transition: opacity .15s, transform .15s; }
    .v4-head i.on { opacity: 1; transform: none; }
    @keyframes v4-drop { from { transform: translateY(var(--from)); } to { transform: translateY(0); } }
    @keyframes v4-land { 0% { transform: scaleY(1); } 40% { transform: scale(1.06, .9) translateY(4%); } 100% { transform: none; } }
    @keyframes v4-win { 0%, 100% { transform: scale(1); } 50% { transform: scale(.9); } }
    .v4.wide { width: min(100%, 520px); }
    .v4-rule { font-size: 13px; color: var(--muted); text-align: center; margin: -4px 0 0; }
    .v4-pops { display: grid; gap: 0; padding: 0 8px; margin-top: 14px; }
    .v4-pop { justify-self: center; width: 86%; max-width: 46px; min-height: 30px; padding: 0; border-radius: 8px; border: 2px solid var(--ill-ink); background: var(--surface); color: var(--ink);
      display: grid; place-items: center; cursor: pointer; }
    .v4-pop svg { width: 18px; height: 18px; }
    .v4-pop:disabled { opacity: .3; cursor: default; }
    .v4-pop:not(:disabled):hover, .v4-pop.focus { background: var(--p-yellow); }
    .v4-disc.popme { box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 0 0 6px rgba(0,0,0,.14), inset 0 0 0 7.5px rgba(255,255,255,.2), 0 0 0 3px var(--p-yellow); }
    @media (prefers-reduced-motion: reduce) { .v4-disc.win { animation: none; } }
    `,
    view: {
      mount(el, api) {
        const { h } = api.ctx;
        const { W, H } = G(api.state);
        let hover = -1, focusCol = Math.floor(W / 2), lastB = null, info0 = null;
        final = null;
        const head = h('div', { class: 'v4-head', style: { gridTemplateColumns: 'repeat(' + W + ', 1fr)' } });
        const arrows = api.ctx.range(W).map(() => head.appendChild(h('i')));
        const grid = h('div', { class: 'v4-grid board', role: 'grid', 'aria-label': T('Game board', 'Speelbord'), style: { gridTemplateColumns: 'repeat(' + W + ', 1fr)', aspectRatio: W + ' / ' + (H + 0.1) } });
        const cols = api.ctx.range(W).map((c) => {
          const col = h('button', {
            class: 'v4-col', 'aria-label': T('Column ', 'Kolom ') + (c + 1),
            onclick: () => api.move(c),
            onpointerenter: () => { hover = c; paintHead(); },
            onpointerleave: () => { if (hover === c) hover = -1; paintHead(); },
          });
          col.style.gridTemplateRows = 'repeat(' + H + ', 1fr)';
          col._cells = api.ctx.range(H).map(() => col.appendChild(h('div', { class: 'v4-cell' })));
          grid.appendChild(col);
          return col;
        });
        const s0 = api.state;
        if ((s0.k || 4) !== 4 || W !== 7 || H !== 6) el.appendChild(h('p', { class: 'v4-rule' }, T(W + '×' + H + ' rack' + ((s0.k || 4) === 5 ? ', five in a row wins.' : ', four in a row wins.'), 'Rek van ' + W + '×' + H + ((s0.k || 4) === 5 ? ', vijf op een rij wint.' : ', vier op een rij wint.'))));
        if (s0.pop) el.appendChild(h('p', { class: 'v4-rule' }, T('Pop out: the buttons under the rack push your own disc out of the bottom row.', 'Uitduwen: met de knoppen onder het rek duw je een eigen schijf uit de onderste rij.')));
        // Pop out: a button under every column (move -(c + 1))
        const pops = s0.pop ? api.ctx.range(W).map((c) => {
          const b = h('button', { class: 'v4-pop', 'aria-label': T('Pop out column ', 'Uitduwen kolom ') + (c + 1), onclick: () => api.move(-c - 1),
            onpointerenter: () => { hover = c; paintHead(); }, onpointerleave: () => { if (hover === c) hover = -1; paintHead(); } });
          b.appendChild(api.ctx.svg('<path d="M12 5v13M6 12l6 6 6-6" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'));
          return b;
        }) : null;
        const popRow = pops ? h('div', { class: 'v4-pops', style: { gridTemplateColumns: 'repeat(' + W + ', 1fr)' } }, pops) : null;
        el.appendChild(h('div', { class: 'v4' + (W > 7 ? ' wide' : '') }, head, grid, popRow));
        api.ctx.keys((e) => {
          if (e.key === 'ArrowLeft') { focusCol = Math.max(0, focusCol - 1); hover = focusCol; paintHead(); }
          else if (e.key === 'ArrowRight') { focusCol = Math.min(W - 1, focusCol + 1); hover = focusCol; paintHead(); }
          else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') { if (e.target.tagName === 'BUTTON' && e.key !== 'ArrowDown') return; e.preventDefault(); api.move(focusCol); }
          else if (/^[1-9]$/.test(e.key) && +e.key <= W) api.move(+e.key - 1);
          else if (pops && (e.key === 'p' || e.key === 'P' || e.key === 'ArrowUp')) { e.preventDefault(); api.move(-focusCol - 1); }
        });
        function paintHead() {
          const s = api.state, can = info0 && info0.myTurn;
          if (info0) { head.style.setProperty('--c', info0.players[s.turn].color); head.dataset.sym = s.turn; } // data-sym: colour-blind symbol (css/a11y.css)
          arrows.forEach((a, c) => a.classList.toggle('on', !!can && c === hover && s.b[c] == null));
          if (pops) pops.forEach((b, c) => {
            const own = s.b[(H - 1) * W + c] === s.turn, d = cols[c]._cells[H - 1].firstChild;
            b.classList.toggle('focus', !!can && own && c === hover);
            if (d) d.classList.toggle('popme', !!can && own && c === hover); // the disc a pop would push out
          });
        }
        return {
          render(s, info) {
            info0 = info;
            if (info.over) final = { s, info };
            const line = info.result && info.result.line;
            for (let c = 0; c < W; c++) {
              const col = cols[c];
              col.disabled = !info.myTurn || s.b[c] != null;
              for (let r = 0; r < H; r++) {
                const i = r * W + c, v = s.b[i], cell = col._cells[r];
                let d = cell.firstChild;
                if (v == null) { if (d) d.remove(); continue; }
                if (!d || d._v !== v) {
                  if (d) d.remove();
                  d = h('div', { class: 'v4-disc' });
                  d._v = v;
                  // new disc: drops from the top
                  if (lastB && lastB[i] == null) {
                    d.classList.add('drop');
                    d.style.setProperty('--from', 'calc(' + -(r + 1) * 100 + '% - ' + (r + 1) * 25 + '%)');
                    d.style.setProperty('--t', ((0.22 + 0.05 * r) / api.ctx.tune('drop')).toFixed(2) + 's');
                  }
                  cell.appendChild(d);
                }
                d.style.setProperty('--c', info.players[v].color);
                d.dataset.sym = v;
                d.classList.toggle('win', !!line && line.includes(i));
                d.classList.toggle('dim', !!line && !line.includes(i));
              }
            }
            if (pops) pops.forEach((b, c) => (b.disabled = !info.myTurn || s.b[(H - 1) * W + c] !== s.turn));
            lastB = s.b.slice();
            paintHead();
          },
        };
      },
    },
  });

  /* Pass extra facts to the game on finish (levels and achievements read them as data). */
  const mount0 = game.mount;
  game.mount = function (root, ctx) {
    const c = Object.create(ctx);
    c.finish = (o) => ctx.finish(Object.assign({}, o, { data: Object.assign({}, o && o.data, collect(ctx)) }));
    return mount0.call(this, root, c);
  };
})();
