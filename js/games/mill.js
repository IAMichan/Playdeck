/* Mill (Nine men's morris, Molenspel) via App.registerBoardGame, on three boards:
   - 'nine': three nested squares, 24 points, 9 pieces each; with three pieces left a player may fly (option 'fly').
   - 'six': two squares, 16 points, 6 pieces each, mills only along the sides, no flying.
   - 'twelve': like nine plus the corner diagonals (they connect points and make mills), 12 pieces each.
   Points: ring r (0 = outer) has 8 points clockwise from its top-left corner, i = r * 8 + k (k even = corner).
   A move is one whole turn { f, t, x }: from (-1 = from the hand), to, and the opponent's piece taken after a mill
   (-1 = none), so the computer, At your pace and replays see atomic moves; the view asks for it in two or three taps.
   State (JSON): v, fly, b (-1 empty, 0 white, 1 black), hand, turn, ply, q (moves without a capture once every piece is
   on the board), h (position keys since the last capture, moving phase only), cap (pieces taken by each side),
   ml (mills closed), dm (double mills), fl (has flown), tn (tune).
   The end: fewer than three pieces or no move loses; a full board, the same position three times or too many moves
   without a capture is a draw. */
(function () {
  'use strict';
  const T = App.T;

  /* ---------- geometry ---------- */
  const GEO = {};
  function geo(v) {
    if (GEO[v]) return GEO[v];
    const R = v === 'six' ? 2 : 3, span = R * 2, P = [], ADJ = [], LINES = [];
    for (let r = 0; r < R; r++) {
      const s = span - 2 * r, m = s / 2;
      [[0, 0], [m, 0], [s, 0], [s, m], [s, s], [m, s], [0, s], [0, m]].forEach(([x, y]) => P.push([r + x, r + y]));
    }
    const N = P.length;
    for (let i = 0; i < N; i++) ADJ.push([]);
    const link = (a, b) => { ADJ[a].push(b); ADJ[b].push(a); };
    for (let r = 0; r < R; r++) for (let k = 0; k < 8; k++) link(r * 8 + k, r * 8 + ((k + 1) % 8));
    for (let r = 0; r < R - 1; r++) for (let k = 0; k < 8; k++) if (k % 2 || v === 'twelve') link(r * 8 + k, (r + 1) * 8 + k);
    for (let r = 0; r < R; r++) for (let k = 0; k < 8; k += 2) LINES.push([r * 8 + k, r * 8 + k + 1, r * 8 + ((k + 2) % 8)]);
    if (R === 3) for (let k = 0; k < 8; k++) if (k % 2 || v === 'twelve') LINES.push([k, 8 + k, 16 + k]);
    const AT = P.map((_, i) => LINES.filter((l) => l.includes(i)));
    return (GEO[v] = { v, N, P, ADJ, LINES, AT, span, men: v === 'six' ? 6 : v === 'twelve' ? 12 : 9 });
  }
  const mv = (f, t, x) => ({ f, t, x }); // always this key order: the engine compares moves as JSON
  const count = (b, p) => { let k = 0; for (const v of b) if (v === p) k++; return k; };
  const keyOf = (b, turn) => b.map((v) => v + 1).join('') + turn;

  /* Sandbox values (tune, docs/game-contract.md). The rules are pure, so setup copies them into the state (s.tn); a state
     without them (At your pace replays, older saves) plays with the defaults. */
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  const TUNE = [
    { key: 'quiet', name: T('Moves without a capture', 'Zetten zonder slaan'), desc: T('Once every piece is on the board: how many moves (both players together) without a capture before it is a draw.', 'Als alle stenen op het bord liggen: na hoeveel zetten (samen) zonder slaan het gelijkspel is.'), min: 10, max: 200, step: 2, def: 50, restart: true },
    { key: 'rep', name: T('Repetitions for a draw', 'Herhalingen voor gelijkspel'), desc: T('How often the same position may appear before it is a draw.', 'Hoe vaak dezelfde stand mag voorkomen voor het gelijkspel is.'), min: 2, max: 6, step: 1, def: 3, restart: true, fmt: (v) => v + '×' },
    { key: 'men', name: T('Extra pieces', 'Extra stenen'), desc: T('More or fewer pieces for each player than the board normally has (9, 6 or 12).', 'Meer of minder stenen per speler dan normaal op dit bord (9, 6 of 12).'), min: -3, max: 3, step: 1, def: 0, restart: true, fmt: (v) => (v > 0 ? '+' + v : String(v)) },
    { key: 'err', name: T('Computer mistakes', 'Fouten van de computer'), desc: T('How often the computer plays a careless move. Above 100% even the hard computer slips up.', 'Hoe vaak de computer een slordige zet doet. Boven 100% vergist zelfs de moeilijke computer zich.'), min: 0, max: 3, step: 0.1, def: 1, restart: true, fmt: pct(1) },
    { key: 'think', name: T('Thinking time', 'Bedenktijd'), desc: T('How long the computer may think about a move.', 'Hoe lang de computer over een zet mag nadenken.'), min: 0.1, max: 1.3, step: 0.05, def: 1, restart: true, fmt: pct(1) },
  ];
  const TD = Object.fromEntries(TUNE.map((t) => [t.key, t.def]));
  const tn = (s, k) => (s && s.tn && s.tn[k] != null ? s.tn[k] : TD[k]);
  const tuneOf = (o) => Object.fromEntries(TUNE.map((t) => [t.key, Number.isFinite(o && o.tune && o.tune[t.key]) ? o.tune[t.key] : t.def]));

  /* ---------- move generation (shared by the rules and the search) ----------
     genOn(b, hand, cnt, p, G, fly) → [[f, t, x], ...]; b is changed while it runs and restored. */
  function genOn(b, hand, cnt, p, G, fly) {
    const out = [], o = 1 - p, N = G.N, AT = G.AT;
    const full = (l, q) => b[l[0]] === q && b[l[1]] === q && b[l[2]] === q;
    const push = (f, t) => {
      if (f >= 0) b[f] = -1;
      b[t] = p;
      if (AT[t].some((l) => full(l, p))) {
        let any = false;
        for (let i = 0; i < N; i++) if (b[i] === o && !AT[i].some((l) => full(l, o))) { out.push([f, t, i]); any = true; }
        // all of the opponent's pieces stand in mills: then any of them may go
        if (!any) { for (let i = 0; i < N; i++) if (b[i] === o) { out.push([f, t, i]); any = true; } }
        if (!any) out.push([f, t, -1]);
      } else out.push([f, t, -1]);
      b[t] = -1;
      if (f >= 0) b[f] = p;
    };
    if (hand[p] > 0) { for (let t = 0; t < N; t++) if (b[t] < 0) push(-1, t); return out; }
    const flying = fly && cnt[p] === 3;
    for (let f = 0; f < N; f++) {
      if (b[f] !== p) continue;
      if (flying) { for (let t = 0; t < N; t++) if (b[t] < 0) push(f, t); }
      else for (const t of G.ADJ[f]) if (b[t] < 0) push(f, t);
    }
    return out;
  }
  const canFly = (s, p) => !!s.fly && s.hand[p] === 0 && count(s.b, p) === 3;
  const cache = new WeakMap();
  function gen(s) {
    let g = cache.get(s);
    if (!g) { g = genOn(s.b.slice(), s.hand, [count(s.b, 0), count(s.b, 1)], s.turn, geo(s.v), !!s.fly).map((m) => mv(m[0], m[1], m[2])); cache.set(s, g); }
    return g;
  }

  /* ---------- evaluation (from the point of view of p, the side to move in the search) ---------- */
  function evalB(b, hand, cnt, p, G, fly) {
    const ADJ = G.ADJ, N = G.N, placing = hand[0] + hand[1] > 0;
    const fl = [fly && !hand[0] && cnt[0] === 3, fly && !hand[1] && cnt[1] === 3];
    const mills = [0, 0], two = [0, 0], thr = [0, 0], mob = [0, 0], blk = [0, 0], hub = [0, 0];
    for (let i = 0; i < N; i++) {
      const v = b[i];
      if (v < 0) continue;
      let free = 0;
      for (const j of ADJ[i]) if (b[j] < 0) free++;
      mob[v] += free; hub[v] += ADJ[i].length;
      if (!free) blk[v]++;
    }
    for (const l of G.LINES) {
      let n0 = 0, n1 = 0, e = -1;
      for (const j of l) { const v = b[j]; if (v === 0) n0++; else if (v === 1) n1++; else e = j; }
      if (n0 === 3) mills[0]++;
      else if (n1 === 3) mills[1]++;
      else if (e >= 0 && (n0 === 2 || n1 === 2)) {
        const q = n0 === 2 ? 0 : 1;
        two[q]++;
        // a real threat: a piece can reach the open point next turn
        if (hand[q] > 0 || fl[q]) thr[q]++;
        else for (const j of ADJ[e]) if (b[j] === q && j !== l[0] && j !== l[1] && j !== l[2]) { thr[q]++; break; }
      }
    }
    let s = (hand[0] + cnt[0] - hand[1] - cnt[1]) * 160;
    if (placing) s += (mills[0] - mills[1]) * 18 + (two[0] - two[1]) * 14 + (mob[0] - mob[1]) * 2 + (hub[0] - hub[1]) * 3 - (blk[0] - blk[1]) * 5;
    else {
      s += (mills[0] - mills[1]) * 22 + (thr[0] - thr[1]) * 40 + (two[0] - two[1]) * 8;
      if (!fl[0]) s += mob[0] * 5 - blk[0] * 10 - (mob[0] === 0 ? 600 : 0);
      if (!fl[1]) s -= mob[1] * 5 - blk[1] * 10 - (mob[1] === 0 ? 600 : 0);
    }
    let v = p === 0 ? s : -s;
    if (thr[p] > 0) v += 70; // the side to move closes a mill next
    else if (thr[1 - p] > 1) v -= 50; // two threats: only one can be blocked
    return v;
  }

  /* ---------- AI: negamax with alpha-beta and iterative deepening within a time budget ---------- */
  const WIN = 1e6;
  function think(s, maxD, budget, rng, noise) {
    const G = geo(s.v), N = G.N, AT = G.AT, fly = !!s.fly, t0 = performance.now();
    const b = s.b.slice(), hand = s.hand.slice(), cnt = [count(b, 0), count(b, 1)];
    let nodes = 0, stop = false;
    const make = (p, m) => { if (m[0] < 0) { hand[p]--; cnt[p]++; } else b[m[0]] = -1; b[m[1]] = p; if (m[2] >= 0) { b[m[2]] = -1; cnt[1 - p]--; } };
    const unmake = (p, m) => { if (m[2] >= 0) { b[m[2]] = 1 - p; cnt[1 - p]++; } b[m[1]] = -1; if (m[0] < 0) { hand[p]++; cnt[p]--; } else b[m[0]] = p; };
    /** Captures first, then moves that block a line of two. */
    function order(ms, p) {
      if (ms.length < 2) return ms;
      const o = 1 - p;
      const sc = ms.map((m) => {
        let v = m[2] >= 0 ? 1000 : 0;
        for (const l of AT[m[1]]) { let k = 0; for (const j of l) if (j !== m[1] && b[j] === o) k++; if (k === 2) v += 100; }
        return v;
      });
      return ms.map((m, i) => [m, sc[i]]).sort((x, y) => y[1] - x[1]).map((x) => x[0]);
    }
    function negamax(p, d, alpha, beta, ply) {
      if ((++nodes & 511) === 0 && performance.now() - t0 > budget) stop = true;
      if (stop) return 0;
      if (hand[p] + cnt[p] < 3) return -WIN + ply;
      const ms = genOn(b, hand, cnt, p, G, fly);
      if (!ms.length) return cnt[0] + cnt[1] === N ? 0 : -WIN + ply;
      if (d <= 0) return evalB(b, hand, cnt, p, G, fly);
      let best = -Infinity;
      for (const m of order(ms, p)) {
        make(p, m);
        const v = -negamax(1 - p, d - 1, -beta, -alpha, ply + 1);
        unmake(p, m);
        if (stop) return 0;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    }
    const p = s.turn, root = genOn(b, hand, cnt, p, G, fly);
    if (root.length === 1) return root[0];
    const seen = new Set(s.h || []);
    let list = rng.shuffle(root.slice()), best = list[0];
    for (let d = 1; d <= maxD; d++) {
      let alpha = -Infinity, bm = null;
      const sc = new Map();
      for (const m of list) {
        make(p, m);
        let v = -negamax(1 - p, d - 1, -Infinity, -alpha, 1);
        const rep = seen.size && !hand[0] && !hand[1] && seen.has(keyOf(b, 1 - p));
        unmake(p, m);
        if (stop) break;
        if (rep && v > 0) v -= 60; // ahead: don't let the game slide into a draw by repetition
        if (noise) v += (rng.next() - 0.5) * noise * 2;
        sc.set(m, v);
        if (v > alpha) { alpha = v; bm = m; }
      }
      // an aborted iteration may only replace the move once the previous best has been searched
      if (bm && (!stop || sc.has(list[0]))) best = bm;
      if (stop) break;
      list = list.slice().sort((a, c) => (sc.get(c) ?? -Infinity) - (sc.get(a) ?? -Infinity));
      if (Math.abs(alpha) > WIN - 1000) break;
      if (performance.now() - t0 > budget * 0.5) break;
    }
    return best;
  }

  /* ---------- rules ---------- */
  const rules = {
    setup(rng, o) {
      const v = ['nine', 'six', 'twelve'].includes(o && o.variant) ? o.variant : 'nine';
      const tune = tuneOf(o), G = geo(v), men = Math.max(3, G.men + Math.round(tune.men));
      return { v, fly: v !== 'six' && !(o && o.fly === 'off'), b: Array(G.N).fill(-1), hand: [men, men], turn: 0, ply: 0, q: 0, h: [], cap: [0, 0], ml: [0, 0], dm: [0, 0], fl: [0, 0], tn: tune };
    },
    moves: (s) => (rules.result(s) ? [] : gen(s)),
    apply(s, m) {
      const p = s.turn, G = geo(s.v), b = s.b.slice(), hand = s.hand.slice();
      const flying = m.f >= 0 && canFly(s, p);
      if (m.f < 0) hand[p]--; else b[m.f] = -1;
      b[m.t] = p;
      let formed = 0;
      for (const l of G.AT[m.t]) if (l.every((j) => b[j] === p)) formed++;
      if (m.x >= 0) b[m.x] = -1;
      const cap = s.cap.slice(), ml = s.ml.slice(), dm = s.dm.slice(), fl = s.fl.slice();
      if (m.x >= 0) cap[p]++;
      if (formed) ml[p]++;
      if (formed > 1) dm[p]++;
      if (flying) fl[p] = 1;
      const turn = 1 - p, moving = !hand[0] && !hand[1], k = moving ? keyOf(b, turn) : null;
      const out = { v: s.v, fly: s.fly, b, hand, turn, ply: s.ply + 1, q: moving && m.x < 0 ? s.q + 1 : 0, h: !moving ? [] : m.x >= 0 ? [k] : s.h.concat(k), cap, ml, dm, fl };
      if (s.tn) out.tn = s.tn;
      return out;
    },
    result(s) {
      const p = s.turn, left = (i) => s.hand[i] + count(s.b, i);
      if (left(p) < 3) return { winner: 1 - p, reason: 'taken' };
      if (left(1 - p) < 3) return { winner: p, reason: 'taken' };
      if (!gen(s).length) return s.b.every((v) => v >= 0) ? { winner: -1, reason: 'full' } : { winner: 1 - p, reason: 'blocked' };
      if (s.h.length) {
        const last = s.h[s.h.length - 1];
        let reps = 0;
        for (const x of s.h) if (x === last) reps++;
        if (reps >= tn(s, 'rep')) return { winner: -1, reason: 'repetition' };
      }
      if (s.q >= tn(s, 'quiet')) return { winner: -1, reason: 'quiet' };
      return null;
    },
    score: (s, i) => s.hand[i] + count(s.b, i),
    /* Score against the computer (records, daily challenge, duels): 10 per piece you took; a win adds 100, 10 per piece
       you still have and up to 60 for winning quickly (one less per move of yours); a draw adds 30. */
    points(s, i) {
      const r = rules.result(s), base = 10 * s.cap[i];
      if (!r) return base;
      if (r.winner === i) return base + 100 + 10 * (s.hand[i] + count(s.b, i)) + Math.max(0, 60 - Math.ceil(s.ply / 2));
      return r.winner === -1 ? base + 30 : base;
    },
    evaluate: (s, p) => evalB(s.b, s.hand, [count(s.b, 0), count(s.b, 1)], p, geo(s.v), !!s.fly),
    ai(s, level, rng) {
      const ms = gen(s);
      if (!ms.length) return null;
      if (ms.length === 1) return ms[0];
      // Sandbox: err scales the chance of a careless move and the noise, think the time budget (both 1 in the real game)
      const e = tn(s, 'err'), th = tn(s, 'think');
      if (e > 1 && rng.chance((e - 1) / 4)) return rng.pick(ms);
      let a;
      if (level === 0) {
        if (rng.chance(Math.min(1, 0.35 * e))) return rng.pick(ms);
        a = think(s, 2, 120 * th, rng, 60 * e);
      } else if (level === 1) a = think(s, 5, 320 * th, rng, 12 * e);
      else a = think(s, 20, 900 * th, rng, 0);
      return mv(a[0], a[1], a[2]);
    },
  };

  /* ---------- texts ---------- */
  const VNAME = { nine: T('Nine men\'s', 'Negen stenen'), six: T('Six men\'s', 'Kleine molen'), twelve: T('Twelve men\'s', 'Twaalf stenen') };
  const SIDE = [T('White', 'Wit'), T('Black', 'Zwart')];
  const REASON = {
    taken: T('Fewer than three pieces left.', 'Minder dan drie stenen over.'),
    blocked: T('No move left.', 'Geen zet meer mogelijk.'),
    full: T('Draw: the board is full.', 'Gelijkspel: het bord is vol.'),
  };
  function reasonOf(s, r) {
    if (r.reason === 'repetition') { const n = tn(s, 'rep'); return n === 3 ? T('Draw: the same position three times.', 'Gelijkspel: drie keer dezelfde stand.') : T(`Draw: the same position ${n} times.`, `Gelijkspel: ${n} keer dezelfde stand.`); }
    if (r.reason === 'quiet') { const n = tn(s, 'quiet'); return T(`Draw: ${n} moves without a capture.`, `Gelijkspel: ${n} zetten zonder slaan.`); }
    return REASON[r.reason] || '';
  }

  /* ---------- levels: from the little board against an easy computer to the hard one without flying ---------- */
  const LV = [];
  const add = (n, v, ai, fly) => { for (let i = 0; i < n; i++) LV.push([v, ai, fly || 'on']); };
  add(4, 'six', '0'); add(4, 'nine', '0'); add(4, 'six', '1'); add(6, 'nine', '1'); add(3, 'twelve', '1');
  add(3, 'nine', '2'); add(3, 'twelve', '2'); add(3, 'nine', '2', 'off');
  const AI_TXT = { 0: T('easy', 'makkelijke'), 1: T('normal', 'normale'), 2: T('hard', 'moeilijke') };
  const levels = {
    count: LV.length,
    worlds: [[T('Little mill', 'Kleine molen'), 1], [T('Village mill', 'Dorpsmolen'), 9], [T('Master miller', 'Meester-molenaar'), 22]],
    get(n) {
      const [variant, ai, fly] = LV[Math.max(0, Math.min(LV.length - 1, n - 1))];
      const where = VNAME[variant] + (fly === 'off' ? T(', no flying', ', zonder springen') : '');
      return {
        options: { variant, fly, ai },
        goal: T(`Beat the ${AI_TXT[ai]} computer (${where})`, `Win van de ${AI_TXT[ai]} computer (${where})`),
        stars: (r) => { const lost = (r.data && r.data.lost) || 0; return Math.max(1, (lost <= 1 ? 3 : lost <= 3 ? 2 : 1) - (r.hints ? 1 : 0)); },
        starsText: T('3 stars: lose at most one piece. 2 stars: at most three. One star less if you used Undo.', '3 sterren: verlies hooguit één steen. 2 sterren: hooguit drie. Met Ongedaan één ster minder.'),
      };
    },
  };

  /* ---------- extra facts for levels and achievements ---------- */
  let final = null;
  const seatOf = (info) => { const hs = info.players.map((p, i) => (p.ai || p.remote ? -1 : i)).filter((i) => i >= 0); return hs.length === 1 ? hs[0] : null; };
  const mySeat = (info) => (info.localSeat != null ? info.localSeat : seatOf(info));
  function collect() {
    if (!final) return {};
    const { s, info } = final, r = info.result || {}, me = mySeat(info);
    const d = { vsAI: info.players.some((p) => p.ai), variant: s.v, reason: r.reason, draw: r.winner === -1 };
    if (me == null || me < 0) return d;
    return Object.assign(d, { won: r.winner === me, lost: s.cap[1 - me], dbl: s.dm[me], flew: !!s.fl[me] });
  }

  /* ---------- art and icon ---------- */
  const K = '#231F2A';
  const disc = (x, y, top, side) => `<circle cx="${x}" cy="${y + 1.6}" r="4.2" fill="${side}" stroke="${K}" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="4.2" fill="${top}" stroke="${K}" stroke-width="1.6"/>`
    + `<path d="M${x - 2.4} ${y - 0.6}a2.6 2.6 0 0 1 2-2" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.2" stroke-linecap="round"/>`;
  const ART = `<rect x="1" y="1" width="46" height="46" rx="11" fill="#EE8E33" stroke="${K}" stroke-width="2" stroke-linejoin="round"/>`
    + '<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)"/>'
    + '<ellipse cx="24" cy="41.5" rx="17" ry="2.6" fill="rgba(35,31,42,.24)"/>'
    + `<rect x="6.5" y="8.5" width="35" height="33" rx="4" fill="#A8743F" stroke="${K}" stroke-width="2"/>`
    + `<rect x="6.5" y="6.5" width="35" height="33" rx="4" fill="#EBC48E" stroke="${K}" stroke-width="2"/>`
    + '<path d="M11 11h26v24H11zM15.5 15h17v16h-17zM20 19h8v8h-8zM24 11v8M24 27v8M11 23h9M28 23h9" fill="none" stroke="#8A5A35" stroke-width="1.5" stroke-linejoin="round"/>'
    + '<path d="M11 11h26" fill="none" stroke="#F2C641" stroke-width="4.5" stroke-linecap="round" opacity=".9"/>'
    + disc(11, 11, '#22324F', '#100D16') + disc(24, 11, '#22324F', '#100D16') + disc(37, 11, '#22324F', '#100D16')
    + disc(15.5, 23, '#FBF6EA', '#CFC3A8') + disc(24, 31, '#FBF6EA', '#CFC3A8') + disc(32.5, 31, '#FBF6EA', '#CFC3A8')
    + '<path d="M8.5 8.8h6" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.4" stroke-linecap="round"/>';

  const game = App.registerBoardGame({
    id: 'mill', name: T('Mill', 'Molenspel'), cat: 'board',
    by: 'IAMichan', added: '2026-12-10', badge: T('New', 'Nieuw'),
    score: { unit: 'points', better: 'max' }, daily: true,
    desc: T('Line up three to make a mill and take your opponent\'s pieces.', 'Zet er drie op een rij voor een molen en neem stenen van de ander weg.'),
    tags: 'mill nine mens morris molen molenspel negen stenen merels muhle mühle morabaraba twelve six kleine molen twaalf stenen strategy strategie',
    icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="1.5"/><rect x="8" y="8" width="8" height="8" rx="1"/><path d="M12 3.5V8M12 16v4.5M3.5 12H8M16 12h4.5"/>',
    art: ART,
    help: T(
      '<p>Each player has nine pieces; white starts. Get three in a row on a line, a <b>mill</b>, and you take one of your opponent\'s pieces off the board.</p>'
      + '<ul><li><b>Placing</b>: take turns putting a piece on any free point until all pieces are on the board.</li>'
      + '<li><b>Moving</b>: then slide one of your pieces along a line to the free point next to it. Tap a piece, then where it goes.</li>'
      + '<li><b>Flying</b>: down to three pieces? Then you may jump to any free point (you can switch this off).</li>'
      + '<li><b>Taking</b>: after a mill, tap one of the ringed pieces. Pieces in a mill are safe, unless all of them stand in mills.</li></ul>'
      + '<p>You lose with fewer than three pieces or when you can\'t move. A full board, the same position three times or 50 moves without a capture is a draw.</p>'
      + '<h3>Boards</h3><ul><li><b>Nine men\'s</b>: three squares, 9 pieces each.</li><li><b>Six men\'s</b>: two squares, 6 pieces each, mills only along the sides, no flying.</li>'
      + '<li><b>Twelve men\'s</b>: the corners are joined diagonally (those lines make mills too), 12 pieces each.</li></ul>'
      + '<p>Tip: a piece that can slide back and forth between two mills takes a piece every turn.</p>'
      + '<h3>Score</h3><p>Against the computer (and in the daily challenge and duels) you get 10 points for every piece you take. A win adds 100, plus 10 for every piece you still have and up to 60 for winning quickly; a draw adds 30.</p>',
      '<p>Iedereen heeft negen stenen; wit begint. Krijg je er drie op een lijn, een <b>molen</b>, dan neem je een steen van de ander van het bord.</p>'
        + '<ul><li><b>Zetten</b>: om de beurt leg je een steen op een vrij punt, tot alle stenen op het bord liggen.</li>'
        + '<li><b>Schuiven</b>: daarna schuif je een eigen steen langs een lijn naar het vrije punt ernaast. Tik een steen aan en dan waar hij heen gaat.</li>'
        + '<li><b>Springen</b>: nog maar drie stenen over? Dan mag je naar elk vrij punt springen (dat kun je uitzetten).</li>'
        + '<li><b>Wegnemen</b>: na een molen tik je een van de stenen met een ring aan. Stenen in een molen zijn veilig, behalve als ze allemaal in een molen staan.</li></ul>'
        + '<p>Je verliest met minder dan drie stenen of als je niet meer kunt zetten. Een vol bord, drie keer dezelfde stand of 50 zetten zonder slaan is gelijkspel.</p>'
        + '<h3>Borden</h3><ul><li><b>Negen stenen</b>: drie vierkanten, 9 stenen elk.</li><li><b>Kleine molen</b>: twee vierkanten, 6 stenen elk, alleen molens langs de zijkanten, niet springen.</li>'
        + '<li><b>Twaalf stenen</b>: de hoeken zijn schuin verbonden (die lijnen maken ook molens), 12 stenen elk.</li></ul>'
        + '<p>Tip: een steen die heen en weer kan tussen twee molens, pakt elke beurt een steen.</p>'
        + '<h3>Score</h3><p>Tegen de computer (en in de dagelijkse uitdaging en duels) krijg je 10 punten voor elke steen die je wegneemt. Winnen geeft er 100 bij, plus 10 voor elke steen die je nog hebt en tot 60 voor snel winnen; gelijkspel geeft er 30 bij.</p>'),
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Move over the points', 'Over de punten bewegen') },
      { keys: ['Enter', 'Space'], pad: 'A', touch: T('Tap a point or piece', 'Tik op een punt of steen'), do: T('Place or pick up a piece, move it, take a piece after a mill', 'Steen zetten of oppakken, verschuiven, na een molen een steen wegnemen') },
      { keys: 'Esc', touch: T('Tap the piece again', 'Tik nog eens op de steen'), do: T('Put the piece back', 'Steen terugzetten') },
    ],
    players: { min: 2, max: 2 },
    options: [
      { key: 'variant', label: T('Board', 'Bord'), choices: [['nine', VNAME.nine], ['six', VNAME.six], ['twelve', VNAME.twelve]], def: 'nine' },
      { key: 'fly', label: T('Flying with three', 'Springen bij drie'), choices: [['on', T('On', 'Aan')], ['off', T('Off', 'Uit')]], def: 'on' },
    ],
    levels,
    tune: TUNE,
    achievements: [
      { id: 'clean', name: T('Spotless', 'Ongeschonden'), desc: T('Beat the computer without losing a single piece.', 'Win van de computer zonder één steen te verliezen.'), icon: 'medal', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.lost === 0) },
      { id: 'double', name: T('Double mill', 'Dubbele molen'), desc: T('Close two mills with one move.', 'Maak twee molens met één zet.'), icon: 'sparkle', test: (e) => !!(e.data && e.data.dbl > 0) },
      { id: 'flyer', name: T('Flying finish', 'Vliegende Hollander'), desc: T('Win a game after you were down to three pieces and flying.', 'Win een potje nadat je met nog drie stenen moest springen.'), icon: 'bolt', test: (e) => !!(e.data && e.data.won && e.data.flew) },
      { id: 'blockade', name: T('Boxed in', 'Ingesloten'), desc: T('Win by leaving your opponent without a move.', 'Win doordat de ander geen zet meer heeft.'), icon: 'flame', test: (e) => !!(e.data && e.data.won && e.data.reason === 'blocked') },
      { id: 'master', name: T('Miller', 'Molenaar'), desc: T('Beat the hard computer at Nine men\'s.', 'Win van de moeilijke computer bij Negen stenen.'), icon: 'trophy', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.variant === 'nine' && String(e.options && e.options.ai) === '2') },
      { id: 'twelve', name: T('Full house', 'Volle molen'), desc: T('Beat the normal or hard computer at Twelve men\'s.', 'Win van de normale of moeilijke computer bij Twaalf stenen.'), icon: 'crown', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.variant === 'twelve' && String(e.options && e.options.ai) !== '0') },
    ],
    rules,
    css: `
    .ml-wrap { width: min(100%, 520px); display: flex; flex-direction: column; gap: 8px; }
    .ml-trays { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .ml-tray { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-width: 0; min-height: 40px; padding: 6px 10px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); font-size: 12.5px; color: var(--muted); transition: border-color .2s, box-shadow .2s; }
    .ml-tray.turn { border-color: var(--ink); box-shadow: 0 0 0 1px var(--ink); color: var(--ink); }
    .ml-tray > span:nth-child(2) { white-space: nowrap; }
    .ml-stack { display: flex; padding-left: 6px; min-width: 0; overflow: hidden; }
    .ml-stack i { position: relative; flex: none; width: 13px; height: 13px; margin-left: -6px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--ill-ink); }
    .ml-mini { position: relative; display: inline-block; flex: none; width: 18px; height: 18px; border-radius: 50%; vertical-align: -4px; box-shadow: inset 0 0 0 1.5px var(--ill-ink), 0 1.5px 0 var(--ill-ink); }
    .ml-p0 { background: radial-gradient(circle at 35% 30%, #fff, var(--p-paper) 45%, #E4D8BE); --side: #CFC3A8; }
    .ml-p1 { background: radial-gradient(circle at 35% 30%, #415887, var(--p-navy) 50%, #172238); --side: #100D16; }
    .ml-p0::after, .ml-p1::after { content: ""; position: absolute; pointer-events: none; }
    .ml-p0::after { inset: 27%; border-radius: 50%; border: 2px solid rgba(35, 31, 42, .38); }
    .ml-p1::after { inset: 34%; border-radius: 2px; background: rgba(255, 255, 255, .6); transform: rotate(45deg); }
    .ml-stack i::after, .ml-mini::after { border-width: 1.5px; }
    .ml-status { font-size: 14px; color: var(--muted); text-align: center; min-height: 40px; display: flex; align-items: center; justify-content: center; gap: 6px; flex-wrap: wrap; line-height: 1.35; }
    .ml-status b { color: var(--ink); }
    .ml-status .do { color: var(--ink); font-weight: 600; }
    .ml-status .mill { color: var(--ink); font-weight: 700; }
    .ml-status .warn { color: var(--warn); }
    .ml-frame { position: relative; padding: 8px; border-radius: 16px; border: 2px solid var(--ill-ink); margin-bottom: 10px;
      background: repeating-linear-gradient(94deg, transparent 0 10px, rgba(60, 30, 5, .13) 10px 12px, transparent 12px 21px, rgba(255, 230, 190, .1) 21px 23px), var(--p-wood-d);
      box-shadow: 0 5px 0 #7E5530, 0 5px 0 2px var(--ill-ink), 0 12px 0 2px var(--ill-shadow); }
    .ml-board { position: relative; aspect-ratio: 1; border-radius: 10px; border: 2px solid var(--ill-ink);
      background: repeating-linear-gradient(97deg, transparent 0 11px, rgba(120, 70, 20, .09) 11px 13px, transparent 13px 23px, rgba(255, 230, 190, .13) 23px 25px), var(--p-wood);
      box-shadow: inset 0 3px 0 rgba(255, 240, 215, .35), inset 0 -3px 0 rgba(90, 50, 15, .2); }
    .ml-lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    .ml-glow { filter: drop-shadow(0 0 3px rgba(242, 198, 65, .95)); animation: ml-glow 1.1s ease-in-out infinite alternate; }
    .ml-pt { position: absolute; transform: translate(-50%, -50%); padding: 0; margin: 0; border: 0; border-radius: 50%; background: none; display: grid; place-items: center; cursor: default; outline: none; z-index: 1; -webkit-tap-highlight-color: transparent; }
    .ml-pt::before { content: ""; width: 30%; height: 30%; border-radius: 50%; background: #6E4522; box-shadow: inset 0 2px 0 rgba(0, 0, 0, .35), 0 1px 0 rgba(255, 240, 210, .55); transition: width .15s, height .15s, background-color .15s; }
    .ml-pt.pl, .ml-pt.tg, .ml-pt.can { cursor: pointer; }
    .ml-pt.pl:hover::before { width: 42%; height: 42%; background: #8A5A35; }
    .ml-pt.tg::before { width: 40%; height: 40%; background: var(--p-teal); box-shadow: 0 0 0 2px var(--ill-ink); }
    .ml-pt.lf::after { content: ""; position: absolute; inset: 18%; border-radius: 50%; border: 2px dashed rgba(35, 31, 42, .6); }
    .ml-pt.lx::after { content: ""; position: absolute; inset: 24%; pointer-events: none;
      background: linear-gradient(45deg, transparent 43%, rgba(214, 69, 61, .9) 43% 57%, transparent 57%), linear-gradient(-45deg, transparent 43%, rgba(214, 69, 61, .9) 43% 57%, transparent 57%); }
    .ml-pt:focus-visible { box-shadow: 0 0 0 3px var(--p-blue); }
    .ml-pcs { position: absolute; inset: 0; pointer-events: none; z-index: 2; }
    .ml-pc { --base: inset 0 0 0 2px var(--ill-ink), 0 3px 0 -1px var(--side), 0 3px 0 1px var(--ill-ink);
      position: absolute; border-radius: 50%; transform: translate(-50%, -58%); box-shadow: var(--base);
      transition: left .32s var(--ease), top .32s var(--ease), transform .18s var(--ease), box-shadow .2s, outline-color .2s; outline: 0 solid transparent; outline-offset: 2px; }
    .ml-pc.can { outline: 2.5px solid var(--p-teal); }
    .ml-pc.sel { outline: 3px solid var(--p-teal); transform: translate(-50%, -72%) scale(1.08); box-shadow: inset 0 0 0 2px var(--ill-ink), 0 3px 0 -1px var(--side), 0 3px 0 1px var(--ill-ink), 0 9px 0 0 var(--ill-shadow); }
    .ml-pc.last { outline: 2.5px solid var(--p-yellow); }
    .ml-pc.mill { box-shadow: var(--base), 0 0 0 3px var(--p-yellow), 0 0 14px 4px rgba(242, 198, 65, .85); }
    .ml-pc.rm { outline: 3px dashed var(--p-red); outline-offset: 3px; animation: ml-wob .8s ease-in-out infinite; }
    .ml-pc.drop { animation: ml-drop .34s var(--ease); }
    .ml-pc.gone { animation: ml-gone .44s var(--ease) forwards; outline: 0; }
    @keyframes ml-drop { 0% { transform: translate(-50%, -130%) scale(1.25); opacity: 0; } 60% { transform: translate(-50%, -50%) scale(.94); opacity: 1; } 100% { transform: translate(-50%, -58%); } }
    @keyframes ml-gone { 0% { opacity: 1; transform: translate(-50%, -58%); } 30% { opacity: 1; transform: translate(-50%, -85%) scale(1.12); } 100% { opacity: 0; transform: translate(-50%, -30%) scale(.3) rotate(30deg); } }
    @keyframes ml-wob { 0%, 100% { transform: translate(-50%, -58%) rotate(0); } 25% { transform: translate(-50%, -58%) rotate(-7deg); } 75% { transform: translate(-50%, -58%) rotate(7deg); } }
    @keyframes ml-glow { from { opacity: .7; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .ml-pc { transition: none; } .ml-pc.drop, .ml-pc.rm, .ml-glow { animation: none; } .ml-pc.gone { display: none; } }
    @media (max-width: 400px) { .ml-tray { padding: 5px 8px; font-size: 12px; } .ml-frame { padding: 6px; } }
    `,
    view: {
      mount(el, api) {
        const ctx = api.ctx, { h } = ctx;
        final = null;
        const G = geo(api.state.v), N = G.N, SP = G.span + 1.2, U = 100 / SP;
        const at = (i) => ({ left: (G.P[i][0] + 0.6) * U + '%', top: (G.P[i][1] + 0.6) * U + '%' });
        const pname = (i) => 'abcdefg'[G.P[i][0]] + (G.span + 1 - G.P[i][1]);
        const note = (m) => (m.f >= 0 ? pname(m.f) + '-' : '') + pname(m.t) + (m.x >= 0 ? '×' + pname(m.x) : '');

        let seg = '';
        G.ADJ.forEach((ns, i) => ns.forEach((j) => { if (j > i) seg += `<path d="M${G.P[i]}L${G.P[j]}"/>`; }));
        const svg = ctx.svg(`<g stroke="rgba(255,238,205,.6)" stroke-width=".11" transform="translate(.035 .05)">${seg}</g><g stroke="#5E3B1B" stroke-width=".1">${seg}</g><g class="ml-glow" stroke="#F2C641" stroke-width=".2"></g>`, 'ml-lines', `-0.6 -0.6 ${SP} ${SP}`);
        svg.setAttribute('aria-hidden', 'true');
        const glowG = svg.querySelector('.ml-glow');
        const ptLayer = h('div', { class: 'ml-pts' }), pcLayer = h('div', { class: 'ml-pcs', 'aria-hidden': 'true' });
        const pts = [], pcs = Array(N).fill(null);
        for (let i = 0; i < N; i++) {
          const b = h('button', { class: 'ml-pt', type: 'button', style: Object.assign(at(i), { width: U * 0.98 + '%', height: U * 0.98 + '%' }), onclick: () => tap(i) });
          pts.push(b); ptLayer.append(b);
        }
        const board = h('div', { class: 'ml-board board', role: 'group', 'aria-label': T('Mill board', 'Molenbord') }, svg, ptLayer, pcLayer);
        const trays = [0, 1].map((i) => {
          const t = h('div', { class: 'ml-tray' });
          t._txt = h('span'); t._stack = h('span', { class: 'ml-stack', 'aria-hidden': 'true' }); t._n = -1;
          t.append(h('span', { class: 'ml-mini ml-p' + i, 'aria-hidden': 'true' }), t._txt, t._stack);
          return t;
        });
        const status = h('div', { class: 'ml-status', 'aria-live': 'polite' });
        el.append(h('div', { class: 'ml-wrap' }, h('div', { class: 'ml-trays' }, trays), status, h('div', { class: 'ml-frame' }, board)));

        let S = api.state, I = null, sel = -1, pend = null, flash = '';
        const human = (pl) => pl && !pl.ai && !pl.remote;
        const mini = (p) => h('span', { class: 'ml-mini ml-p' + p, 'aria-hidden': 'true' });
        const chime = () => { App.tone(523, 0.09, 'triangle', 0.06); ctx.timeout(() => App.tone(784, 0.14, 'triangle', 0.06), 80); };

        if (ctx.input) {
          ctx.input.grid(board, '.ml-pt');
          ctx.input.on('back', () => { if (!pend && sel < 0) return false; cancel(); return true; });
        }

        function cancel() {
          flash = '';
          if (pend) { const p = pend; pend = null; sel = p.f; return draw(p.f >= 0 ? { f: p.t, t: p.f } : null); }
          sel = -1; draw();
        }
        function go(f, t, c) {
          if (c.length === 1 && c[0].x < 0) { sel = -1; api.move(c[0]); return; }
          pend = { f, t, rm: c.map((m) => m.x) }; sel = -1;
          chime(); ctx.vibrate(15);
          draw(f >= 0 ? { f, t } : { f: -1, t });
        }
        function tap(i) {
          if (!I || !I.myTurn || I.over) return;
          const ms = api.legal(S), p = S.turn, b = S.b;
          flash = '';
          if (pend) {
            if (pend.rm.includes(i)) { const m = mv(pend.f, pend.t, i); pend = null; sel = -1; api.move(m); return; }
            if (i === pend.t || i === pend.f) return cancel();
            flash = 'rm'; ctx.sfx.bad(); return draw();
          }
          if (S.hand[p] > 0) {
            const c = ms.filter((m) => m.t === i);
            if (!c.length) { ctx.sfx.bad(); return; }
            return go(-1, i, c);
          }
          if (b[i] === p) {
            if (sel === i) { sel = -1; return draw(); }
            if (ms.some((m) => m.f === i)) { sel = i; App.tone(520, 0.04, 'sine', 0.04); return draw(); }
            flash = 'stuck'; ctx.sfx.bad(); return draw();
          }
          if (b[i] < 0) {
            let f = sel;
            if (f < 0) { const fs = [...new Set(ms.filter((m) => m.t === i).map((m) => m.f))]; if (fs.length === 1) f = fs[0]; }
            const c = f >= 0 ? ms.filter((m) => m.f === f && m.t === i) : [];
            if (!c.length) { flash = sel >= 0 ? 'far' : 'pick'; if (sel >= 0) ctx.sfx.bad(); return draw(); }
            return go(f, i, c);
          }
          sel = -1; draw();
        }

        function piece(o, i, cls) {
          const e = h('div', { class: 'ml-pc ml-p' + o + (cls ? ' ' + cls : ''), style: Object.assign(at(i), { width: U * 0.74 + '%', height: U * 0.74 + '%' }) });
          e._o = o; pcLayer.append(e);
          return e;
        }
        /** Bring the pieces on screen in line with board disp; hint { f, t } animates a move or a placement. */
        function sync(disp, hint) {
          const anim = !App.reducedMotion();
          if (hint && hint.f >= 0 && pcs[hint.f] && !pcs[hint.t] && disp[hint.f] < 0 && disp[hint.t] === pcs[hint.f]._o) {
            const e = pcs[hint.f];
            pcs[hint.f] = null; pcs[hint.t] = e;
            e.classList.remove('drop');
            Object.assign(e.style, at(hint.t));
          }
          for (let i = 0; i < N; i++) {
            const v = disp[i], e = pcs[i];
            if (e && (v < 0 || e._o !== v)) {
              pcs[i] = null;
              if (anim) { e.className = 'ml-pc ml-p' + e._o + ' gone'; ctx.timeout(() => e.remove(), 460); } else e.remove();
            }
            if (v >= 0 && !pcs[i]) pcs[i] = piece(v, i, anim && hint && hint.f < 0 && hint.t === i ? 'drop' : '');
          }
        }

        function draw(hint) {
          if (!I) return;
          const p = S.turn, my = I.myTurn && !I.over, placing = S.hand[p] > 0, flying = canFly(S, p);
          const disp = S.b.slice();
          if (pend) { if (pend.f >= 0) disp[pend.f] = -1; disp[pend.t] = p; }
          sync(disp, hint);
          const ms = my ? api.legal(S) : [];
          const movable = new Set(my && !pend && !placing && sel < 0 ? ms.map((m) => m.f) : []);
          const tg = new Set(my && sel >= 0 && !pend ? ms.filter((m) => m.f === sel).map((m) => m.t) : []);
          const rm = new Set(pend ? pend.rm : []);
          const L = !pend && I.last && typeof I.last === 'object' && I.last.t != null ? I.last : null;
          // the mills just closed: by the last move, or by the one waiting for its capture
          const mt = pend ? pend.t : L ? L.t : -1, glow = new Set();
          let gl = '';
          if (mt >= 0 && disp[mt] >= 0) for (const l of G.AT[mt]) if (l.every((j) => disp[j] === disp[mt])) { l.forEach((j) => glow.add(j)); gl += `<path d="M${G.P[l[0]]}L${G.P[l[1]]}L${G.P[l[2]]}"/>`; }
          glowG.innerHTML = gl;
          pts.forEach((b, i) => {
            const v = disp[i], c = pcs[i];
            b.className = 'ml-pt' + (tg.has(i) ? ' tg' : '') + (my && placing && !pend && v < 0 ? ' pl' : '') + (movable.has(i) || rm.has(i) ? ' can' : '')
              + (L && L.f === i && v < 0 && !tg.has(i) ? ' lf' : '') + (L && L.x === i && v < 0 && !tg.has(i) ? ' lx' : '');
            b.setAttribute('aria-label', pname(i) + (v < 0 ? T(', free', ', vrij') : ', ' + SIDE[v].toLowerCase()) + (i === sel ? T(', picked up', ', opgepakt') : '')
              + (movable.has(i) ? T(', can move', ', kan schuiven') : '') + (tg.has(i) ? T(', can move here', ', kan hierheen') : '') + (rm.has(i) ? T(', can be taken', ', kan weg') : ''));
            if (c) {
              c.classList.toggle('can', movable.has(i));
              c.classList.toggle('sel', i === sel || (!!pend && i === pend.t));
              c.classList.toggle('rm', rm.has(i));
              c.classList.toggle('mill', glow.has(i));
              c.classList.toggle('last', !!L && L.t === i && !glow.has(i));
            }
          });
          trays.forEach((t, i) => {
            t.classList.toggle('turn', !I.over && p === i);
            const hand = S.hand[i], on = count(S.b, i);
            t._txt.textContent = hand ? T(`${hand} to place`, `nog ${hand} te zetten`) : canFly(S, i) ? T('3 left: flying', 'nog 3: springen') : T(`${on} on the board`, `${on} op het bord`);
            if (t._n !== hand) { t._stack.replaceChildren(...Array.from({ length: hand }, () => h('i', { class: 'ml-p' + i }))); t._n = hand; }
          });

          const nm = (i) => I.players[i].name;
          if (I.result) {
            const r = I.result;
            status.replaceChildren(h('b', null, reasonOf(S, r)), r.winner >= 0 ? h('span', null, mini(r.winner), ' ' + nm(r.winner) + T(' wins.', ' wint.')) : '');
            return;
          }
          const parts = [mini(p)];
          if (my) {
            if (!I.players.some((pl) => pl.ai || pl.remote)) parts.push(h('b', null, nm(p) + ':'));
            const FLASH = {
              rm: T('Tap one of the ringed pieces to take it.', 'Tik een van de stenen met een ring aan om hem weg te nemen.'),
              stuck: T('That piece is stuck. Pick one with a ring.', 'Die steen zit vast. Kies een steen met een ring.'),
              far: flying ? T('Pick a free point.', 'Kies een vrij punt.') : T('It can only go to a free point next to it.', 'Hij kan alleen naar een vrij punt ernaast.'),
              pick: T('First pick one of your ringed pieces.', 'Kies eerst een van je stenen met een ring.'),
            };
            let txt;
            if (pend) txt = h('span', { class: 'mill' }, T('Mill! Take one of the ringed pieces.', 'Molen! Neem een steen met een ring weg.'));
            else if (flash) txt = FLASH[flash];
            else if (placing) txt = S.hand[p] === 1 ? T('Place your last piece on a free point.', 'Zet je laatste steen op een vrij punt.') : T('Place a piece on a free point.', 'Zet een steen op een vrij punt.');
            else if (sel >= 0) txt = flying ? T('Now tap any free point.', 'Tik nu een vrij punt aan.') : T('Now tap a dot next to it.', 'Tik nu een stip ernaast aan.');
            else txt = flying ? T('Three left: you may fly. Pick a piece, then any free point.', 'Nog drie: je mag springen. Kies een steen en dan een vrij punt.') : T('Move a piece: tap one with a ring.', 'Schuif een steen: tik er een met een ring aan.');
            parts.push(h('span', { class: 'do' }, txt));
          } else {
            const pl = I.players[p];
            parts.push(h('b', null, nm(p)), pl.ai ? T(' is thinking…', ' denkt na…') : T(' is to move', ' is aan zet'));
          }
          if (!S.hand[0] && !S.hand[1]) {
            const left = tn(S, 'quiet') - S.q;
            if (left <= 10) parts.push(h('span', { class: 'warn' }, '· ' + T(`draw after ${left} more moves without a capture`, `gelijkspel na nog ${left} zetten zonder slaan`)));
          }
          if (L && !pend) { const n = note(L); parts.push(h('span', null, '· ' + T(`last move ${n}`, `vorige zet ${n}`))); }
          status.replaceChildren(...parts);
        }

        /** Sound and a buzz for the move just made (the player's own mill already chimed when it was formed). */
        function feedback(prev, s, info) {
          const p = prev.turn, m = info.last;
          if (s.ml[p] > prev.ml[p] && !human(info.players[p])) chime();
          if (m.x >= 0) {
            ctx.timeout(() => App.tone(196, 0.14, 'triangle', 0.07), 160);
            if (human(info.players[1 - p]) && !human(info.players[p])) ctx.vibrate(40);
          }
        }

        return {
          render(s, info) {
            let hint = null;
            if (s !== S) {
              const step = s.ply === S.ply + 1 && info.last && typeof info.last === 'object';
              if (step) { hint = info.last; feedback(S, s, info); }
              sel = -1; pend = null; flash = '';
            }
            S = s; I = info;
            if (info.over) final = { s, info };
            if (!info.myTurn) { sel = -1; pend = null; }
            draw(hint);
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
    c.finish = (o) => {
      // say which rule ended it
      const r = final && final.info.result, why = r && reasonOf(final.s, r);
      const text = why ? why + (o && o.text ? ' ' + o.text : '') : o && o.text;
      return ctx.finish(Object.assign({}, o, { text, data: Object.assign({}, o && o.data, collect()) }));
    };
    return mount0.call(this, root, c);
  };
})();
