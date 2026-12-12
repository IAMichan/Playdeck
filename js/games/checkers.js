/* Checkers / draughts via App.registerBoardGame, in two variants:
   - 'intl': international (Dutch) draughts on 10×10. Men move one square diagonally forward but capture
     forwards and backwards, kings fly (any distance), capturing is mandatory and you must take the maximum
     number of pieces. A man only becomes a king if it ends its move on the far row.
   - 'eng': English checkers on 8×8. Men move and capture forwards only, kings move and capture one square
     in any direction, capturing is mandatory (any sequence, but it must be completed), and a man that reaches
     the far row during a capture is crowned and its move ends.
   Light (player 0) starts at the bottom. Light moves first in the international game, dark in English checkers (WCDF). Squares: i = row * n + col, row 0 at the top.
   A move is the list of squares the piece stands on: [from, landing, landing, ...], e.g. [61, 50] or [61, 39, 17].
   State (JSON): n, v, b (0 empty, 1 light man, 2 light king, -1 dark man, -2 dark king), turn, hm (half-moves
   without a capture or a man moving), h (position keys since the last irreversible move), ply,
   cap (pieces captured by each side), kg (kings crowned by each side), mx (longest capture by each side),
   eg ([pieces on the board, half-moves played] while an endgame count of the international rules runs, else [0, 0]).
   Draw: the same position three times, or 25 (international) / 40 (English) moves per side without a capture or man move.
   International endgame counts (FMJD Official Rules, article 6, the 16- and 5-move rules):
   - three kings, two kings and one man, or one king and two men against a lone king: a draw after each player has
     made 16 more moves;
   - two kings, one king and one man, or one king against a lone king: a draw after each player has made 5 more moves.
   The count starts with the first move after the position arises (the move that creates it does not count). A capture
   always changes the configuration (4 → 3 → 2 pieces), so it starts a new count, e.g. a capture from three kings
   against one to two kings against one starts the 5-move count afresh. A man crowning within the same configuration
   (one king and two men → two kings and one man) does not restart it. Other material (men only against the king,
   a lone man instead of a lone king, five or more pieces) has no count. English (WCDF) rules have no such count:
   only repetition and the 40-move rule apply there. */
(function () {
  'use strict';
  const T = App.T;

  /* ---------- geometry ---------- */
  const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]]; // up-left, up-right, down-left, down-right
  const GEO = {};
  /** RAY[sq][d]: the squares from sq in direction d, nearest first. */
  function geo(n) {
    if (GEO[n]) return GEO[n];
    const RAY = [];
    for (let sq = 0; sq < n * n; sq++) {
      const r0 = Math.floor(sq / n), c0 = sq % n;
      RAY[sq] = DIRS.map(([dr, dc]) => { const out = []; let r = r0 + dr, c = c0 + dc; while (r >= 0 && r < n && c >= 0 && c < n) { out.push(r * n + c); r += dr; c += dc; } return out; });
    }
    return (GEO[n] = { n, RAY });
  }
  const dark = (n, sq) => (Math.floor(sq / n) + (sq % n)) % 2 === 1;
  const rowsFor = (n) => (n === 10 ? 4 : 3);

  /* ---------- move generation ----------
     gen(b, n, intl, side) → { list: [{ p: path, c: captured squares, k: crowns }], cap: bool }.
     b is mutated temporarily (the moving piece is lifted) and restored. */
  function gen(b, n, intl, side) {
    const { RAY } = geo(n), sg = side === 0 ? 1 : -1, promoRow = side === 0 ? 0 : n - 1;
    const caps = [];
    let most = 0;
    for (let sq = 0; sq < b.length; sq++) {
      const v = b[sq];
      if (v * sg <= 0) continue;
      const king = v * sg === 2;
      b[sq] = 0;
      const path = [sq], got = [];
      const dfs = (cur) => {
        let found = false;
        for (let d = 0; d < 4; d++) {
          if (!king && !intl && (side === 0 ? d > 1 : d < 2)) continue; // English men capture forwards only
          const ray = RAY[cur][d];
          if (king && intl) {
            let i = 0;
            while (i < ray.length && b[ray[i]] === 0) i++;
            if (i >= ray.length - 1 || b[ray[i]] * sg >= 0 || got.includes(ray[i])) continue;
            got.push(ray[i]);
            for (let j = i + 1; j < ray.length && b[ray[j]] === 0; j++) {
              found = true;
              path.push(ray[j]); dfs(ray[j]); path.pop();
            }
            got.pop();
          } else {
            if (ray.length < 2 || b[ray[0]] * sg >= 0 || b[ray[1]] !== 0 || got.includes(ray[0])) continue;
            found = true;
            got.push(ray[0]); path.push(ray[1]);
            // English: a man that reaches the far row is crowned and its move ends
            if (!intl && !king && Math.floor(ray[1] / n) === promoRow) record();
            else dfs(ray[1]);
            path.pop(); got.pop();
          }
        }
        if (!found && got.length) record();
      };
      const record = () => {
        if (intl && got.length < most) return;
        if (intl && got.length > most) { most = got.length; caps.length = 0; }
        caps.push({ p: path.slice(), c: got.slice() });
      };
      dfs(sq);
      b[sq] = v;
    }
    if (caps.length) return { list: caps, cap: true };
    const list = [];
    for (let sq = 0; sq < b.length; sq++) {
      const v = b[sq];
      if (v * sg <= 0) continue;
      const king = v * sg === 2;
      for (let d = 0; d < 4; d++) {
        if (!king && (side === 0 ? d > 1 : d < 2)) continue;
        const ray = RAY[sq][d];
        for (let i = 0; i < ray.length && b[ray[i]] === 0; i++) {
          list.push({ p: [sq, ray[i]], c: [] });
          if (!(king && intl)) break;
        }
      }
    }
    return { list, cap: false };
  }

  /** Board after a move (from gen), with crowning. */
  function make(b, n, m) {
    const nb = b.slice(), from = m.p[0], to = m.p[m.p.length - 1];
    let v = nb[from];
    nb[from] = 0;
    for (const c of m.c) nb[c] = 0;
    const r = Math.floor(to / n);
    if (v === 1 && r === 0) v = 2;
    else if (v === -1 && r === n - 1) v = -2;
    nb[to] = v;
    return nb;
  }

  /** The squares jumped over between two landings (on the board before the move, with the mover lifted). */
  function capturedBy(b, n, path) {
    const out = [], from = path[0], keep = b[from];
    b[from] = 0;
    for (let k = 1; k < path.length; k++) {
      const a = path[k - 1], z = path[k];
      const dr = Math.sign(Math.floor(z / n) - Math.floor(a / n)), dc = Math.sign((z % n) - (a % n));
      for (let sq = a + dr * n + dc; sq !== z; sq += dr * n + dc) if (b[sq] !== 0) out.push(sq);
    }
    b[from] = keep;
    return out;
  }

  /** 53-bit position key for the repetition rule (safe as a JSON number). */
  function key(b, turn) {
    let h1 = 2166136261 ^ turn, h2 = 5381 + turn;
    for (let i = 0; i < b.length; i++) { const x = b[i] + 3; h1 = Math.imul(h1 ^ x, 16777619); h2 = (Math.imul(h2, 33) + x) | 0; }
    return (h1 >>> 0) + (h2 & 0x1FFFFF) * 4294967296;
  }

  /* Sandbox values (tune, docs/game-contract.md). The rules are pure, so setup copies them into the state (s.tn); a state
     without them (At your pace replays, older saves, the tests' positions) plays with the defaults. */
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  const TUNE = [
    { key: 'quiet', name: T('Moves without capture', 'Zetten zonder slaan'), desc: T('How long you may play without a capture or a man moving before it is a draw (25 moves on 10×10, 40 on 8×8).', 'Hoe lang je mag spelen zonder slaan of schijfzet voor het remise is (25 zetten op 10×10, 40 op 8×8).'), min: 0.2, max: 3, step: 0.1, def: 1, restart: true, fmt: pct(1) },
    { key: 'rep', name: T('Repetitions for a draw', 'Herhalingen voor remise'), desc: T('How often the same position may appear before it is a draw.', 'Hoe vaak dezelfde stand mag voorkomen voor het remise is.'), min: 2, max: 6, step: 1, def: 3, restart: true, fmt: (v) => v + '×' },
    { key: 'err', name: T('Computer mistakes', 'Fouten van de computer'), desc: T('How often the computer plays a careless move. Above 100% even the hard computer slips up.', 'Hoe vaak de computer een slordige zet doet. Boven 100% vergist zelfs de moeilijke computer zich.'), min: 0, max: 3, step: 0.1, def: 1, restart: true, fmt: pct(1) },
    { key: 'think', name: T('Thinking time', 'Bedenktijd'), desc: T('How long the computer may think about a move.', 'Hoe lang de computer over een zet mag nadenken.'), min: 0.1, max: 1, step: 0.05, def: 1, restart: true, fmt: pct(1) },
  ];
  const TD = Object.fromEntries(TUNE.map((t) => [t.key, t.def]));
  const tn = (s, k) => (s && s.tn && s.tn[k] != null ? s.tn[k] : TD[k]);
  const tuneOf = (o) => Object.fromEntries(TUNE.map((t) => [t.key, Number.isFinite(o && o.tune && o.tune[t.key]) ? o.tune[t.key] : t.def]));
  const quietLimit = (s) => (tn(s, 'quiet') === 1 ? (s.v === 'eng' ? 80 : 50) : Math.max(2, Math.round((s.v === 'eng' ? 80 : 50) * tn(s, 'quiet'))));
  const cache = new WeakMap();
  function legalOf(s) {
    let g = cache.get(s);
    if (!g) { g = gen(s.b.slice(), s.n, s.v !== 'eng', s.turn); cache.set(s, g); }
    return g;
  }
  /* ---------- international endgame counts (FMJD art. 6) ---------- */
  /** Pieces on the board when the 16- or 5-move rule applies to board b, else 0. */
  function egKind(b) {
    const k = [0, 0], m = [0, 0];
    for (const v of b) if (v) (Math.abs(v) === 2 ? k : m)[v > 0 ? 0 : 1]++;
    for (let lone = 0; lone < 2; lone++) {
      const o = 1 - lone;
      if (k[lone] !== 1 || m[lone] !== 0 || !k[o]) continue;
      const t = k[o] + m[o];
      if (t <= 3) return t + 1; // 4: three kings / 2K+1M / 1K+2M, 3: two kings / 1K+1M, 2: king against king
    }
    return 0;
  }
  /** Half-moves allowed in a count: each player 16 (four pieces) or 5 (two or three) moves. */
  const egLimit = (kind) => (kind === 4 ? 32 : kind ? 10 : Infinity);
  /** The count after a move to board nb (prev: the count before it, [kind, half-moves]). */
  function egNext(prev, nb) {
    const kind = egKind(nb);
    return [kind, kind && kind === prev[0] ? prev[1] + 1 : 0];
  }
  const egOf = (s) => (s.v === 'eng' ? [0, 0] : s.eg || [egKind(s.b), 0]);
  const egDraw = (eg) => eg[0] > 0 && eg[1] >= egLimit(eg[0]);

  const count = (b, side) => { let k = 0; for (const v of b) if (side === 0 ? v > 0 : v < 0) k++; return k; };

  /* ---------- evaluation ---------- */
  const CENTRE = {};
  function centreOf(n) {
    if (CENTRE[n]) return CENTRE[n];
    const m = (n - 1) / 2, out = [];
    for (let sq = 0; sq < n * n; sq++) out.push(Math.max(0, n / 2 - Math.max(Math.abs(Math.floor(sq / n) - m), Math.abs((sq % n) - m))));
    return (CENTRE[n] = out);
  }
  /** Score from the point of view of side (0 light, 1 dark). */
  function evalBoard(b, n, intl, side) {
    const C = centreOf(n), KING = intl ? 330 : 175;
    let s = 0, mat0 = 0, mat1 = 0, men = 0;
    for (let sq = 0; sq < b.length; sq++) {
      const v = b[sq];
      if (!v) continue;
      const r = Math.floor(sq / n);
      if (v === 1) { men++; const adv = n - 1 - r; mat0 += 100; s += 100 + adv * adv * (intl ? 0.9 : 1.6) + C[sq] * 2 + (r === n - 1 ? 9 : 0); }
      else if (v === -1) { men++; const adv = r; mat1 += 100; s -= 100 + adv * adv * (intl ? 0.9 : 1.6) + C[sq] * 2 + (r === 0 ? 9 : 0); }
      else if (v === 2) { mat0 += KING; s += KING + C[sq] * 3; }
      else { mat1 += KING; s -= KING + C[sq] * 3; }
    }
    // when ahead, trading down is good; late in the game the edge matters less than reaching kings
    const tot = mat0 + mat1;
    if (tot) s += ((mat0 - mat1) * 220) / tot * (men < 6 ? 1.5 : 1);
    return side === 0 ? s : -s;
  }

  /* ---------- AI: negamax with alpha-beta, iterative deepening and capture extension ---------- */
  const WIN = 1e6;
  function think(s, maxD, budget, rng, noise) {
    const n = s.n, intl = s.v !== 'eng', t0 = performance.now();
    let nodes = 0, stop = false;
    // eg: the international endgame count (a draw by the 16- or 5-move rule scores 0)
    function negamax(b, side, depth, alpha, beta, ply, eg) {
      if ((++nodes & 511) === 0 && performance.now() - t0 > budget) stop = true;
      if (stop) return 0;
      const g = gen(b, n, intl, side);
      if (!g.list.length) return -WIN + ply;
      if (intl && egDraw(eg)) return 0;
      // captures are forced: keep searching them past the horizon (quiescence), and forced single moves cost no depth
      if (depth <= 0 && (!g.cap || ply > 24)) return evalBoard(b, n, intl, side);
      const nd = g.list.length === 1 && ply < 30 ? depth : depth - 1;
      let best = -Infinity;
      const list = g.list.length > 1 && !g.cap ? orderQuiet(b, g.list, side) : g.list;
      for (const m of list) {
        const nb = make(b, n, m);
        const v = -negamax(nb, 1 - side, nd, -beta, -alpha, ply + 1, intl ? egNext(eg, nb) : eg);
        if (stop) return 0;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    }
    function orderQuiet(b, list, side) {
      const promo = side === 0 ? 0 : n - 1;
      return list.map((m) => [m, Math.abs(b[m.p[0]]) === 1 && Math.floor(m.p[1] / n) === promo ? 1 : 0]).sort((x, y) => y[1] - x[1]).map((x) => x[0]);
    }
    const root = gen(s.b.slice(), n, intl, s.turn).list, eg0 = egOf(s);
    if (root.length === 1) return root[0].p;
    let order = rng.shuffle(root.slice()), bestMove = order[0];
    for (let d = 1; d <= maxD; d++) {
      let alpha = -Infinity, bm = null;
      const sc = new Map();
      for (const m of order) {
        const nb = make(s.b, n, m);
        let v = -negamax(nb, 1 - s.turn, d - 1, -Infinity, -alpha, 1, intl ? egNext(eg0, nb) : eg0);
        if (stop) break;
        if (noise) v += (rng.next() - 0.5) * noise * 2;
        sc.set(m, v);
        if (v > alpha) { alpha = v; bm = m; }
      }
      // an aborted iteration may only replace the move once the previous best has been searched
      if (bm && (!stop || sc.has(order[0]))) bestMove = bm;
      if (stop) break;
      order = order.slice().sort((a, c) => (sc.get(c) ?? -Infinity) - (sc.get(a) ?? -Infinity));
      if (Math.abs(alpha) > WIN - 1000) break;
      if (performance.now() - t0 > budget * 0.5) break;
    }
    return bestMove.p;
  }

  const rules = {
    setup(rng, o) {
      const v = o && o.variant === 'eng' ? 'eng' : 'intl', n = v === 'eng' ? 8 : 10, R = rowsFor(n);
      const b = Array(n * n).fill(0);
      for (let sq = 0; sq < n * n; sq++) {
        if (!dark(n, sq)) continue;
        const r = Math.floor(sq / n);
        if (r < R) b[sq] = -1;
        else if (r >= n - R) b[sq] = 1;
      }
      // international (FMJD): light (white) moves first; English (WCDF): dark (black) moves first
      const turn = v === 'eng' ? 1 : 0;
      return { n, v, b, turn, hm: 0, h: [key(b, turn)], ply: 0, cap: [0, 0], kg: [0, 0], mx: [0, 0], eg: [0, 0], tn: tuneOf(o) };
    },
    moves: (s) => legalOf(s).list.map((m) => m.p),
    apply(s, path) {
      const n = s.n, b = s.b.slice(), from = path[0], to = path[path.length - 1];
      const caps = capturedBy(b, n, path);
      const v = b[from], nb = make(b, n, { p: path, c: caps });
      const crowned = Math.abs(v) === 1 && Math.abs(nb[to]) === 2;
      const turn = 1 - s.turn, k = key(nb, turn);
      const irreversible = caps.length > 0 || Math.abs(v) === 1;
      const me = s.turn, cap = s.cap.slice(), kg = s.kg.slice(), mx = s.mx.slice();
      cap[me] += caps.length;
      if (crowned) kg[me]++;
      if (caps.length > mx[me]) mx[me] = caps.length;
      const eg = s.v === 'eng' ? [0, 0] : egNext(egOf(s), nb);
      const out = { n, v: s.v, b: nb, turn, hm: irreversible ? 0 : s.hm + 1, h: irreversible ? [k] : s.h.concat(k), ply: s.ply + 1, cap, kg, mx, eg };
      if (s.tn) out.tn = s.tn;
      return out;
    },
    result(s) {
      if (!legalOf(s).list.length) return { winner: 1 - s.turn, reason: count(s.b, s.turn) ? 'blocked' : 'taken' };
      const last = s.h[s.h.length - 1];
      let reps = 0;
      for (const x of s.h) if (x === last) reps++;
      if (reps >= tn(s, 'rep')) return { winner: -1, reason: 'repetition' };
      const eg = egOf(s);
      if (egDraw(eg)) return { winner: -1, reason: eg[0] === 4 ? 'sixteen' : 'five' };
      if (s.hm >= quietLimit(s)) return { winner: -1, reason: 'quiet' };
      return null;
    },
    score: (s, i) => count(s.b, i),
    evaluate: (s, p) => (egDraw(egOf(s)) ? 0 : evalBoard(s.b, s.n, s.v !== 'eng', p)),
    /** The running international endgame count: { rule: 16 | 5, left: moves left for the side to move } or null. */
    endgame(s) {
      const eg = egOf(s);
      if (!eg[0]) return null;
      return { rule: eg[0] === 4 ? 16 : 5, left: Math.max(0, Math.ceil((egLimit(eg[0]) - eg[1]) / 2)) };
    },
    ai(s, level, rng) {
      const ms = legalOf(s).list;
      if (!ms.length) return null;
      if (ms.length === 1) return ms[0].p;
      const big = s.n === 10;
      // Sandbox: err scales the chance of a random move and the noise, think the time budget (both 1 in the real game)
      const e = tn(s, 'err'), th = tn(s, 'think');
      if (e > 1 && rng.chance((e - 1) / 4)) return rng.pick(ms).p;
      if (level === 0) return rng.chance(Math.min(1, 0.3 * e)) ? rng.pick(ms).p : think(s, 2, 150 * th, rng, 45 * e);
      if (level === 1) return think(s, big ? 4 : 5, 300 * th, rng, 6 * e);
      return think(s, 16, (big ? 800 : 650) * th, rng, 0);
    },
  };

  /* ---------- notation: dark squares numbered 1 to n²/2, row by row from the top ---------- */
  const num = (n, sq) => Math.floor(sq / n) * (n / 2) + Math.floor((sq % n) / 2) + 1;
  const notation = (n, path, took) => path.map((sq) => num(n, sq)).join(took ? '×' : '-');

  /* ---------- art and icon ---------- */
  const K = '#231F2A';
  const disc = (x, y, rx, top, side) => `<path d="M${x - rx} ${y}v3.2a${rx} ${rx * 0.42} 0 0 0 ${rx * 2} 0V${y}" fill="${side}" stroke="${K}" stroke-width="2" stroke-linejoin="round"/>`
    + `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${rx * 0.42}" fill="${top}" stroke="${K}" stroke-width="2"/>`
    + `<ellipse cx="${x}" cy="${y}" rx="${rx * 0.62}" ry="${rx * 0.25}" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1.2"/>`;
  const ART = `<rect x="1" y="1" width="46" height="46" rx="11" fill="#EE8E33" stroke="${K}" stroke-width="2" stroke-linejoin="round"/>`
    + '<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)"/>'
    + '<ellipse cx="24" cy="41" rx="17" ry="2.6" fill="rgba(35,31,42,.24)"/>'
    + `<g transform="translate(5 31) skewX(-20)"><rect x="0" y="0" width="36" height="9" rx="1.5" fill="#EBC48E" stroke="${K}" stroke-width="2"/>`
    + '<path d="M6 0h6v4.5H6zM18 0h6v4.5h-6zM30 0h4.5A1.5 1.5 0 0 1 36 1.5v3h-6zM0 4.5h6V9H1.5A1.5 1.5 0 0 1 0 7.5zM12 4.5h6V9h-6zM24 4.5h6V9h-6z" fill="#A8743F"/></g>'
    + disc(31, 30.5, 9, '#FBF6EA', '#CFC3A8')
    + disc(20, 23.5, 10, '#22324F', '#100D16') + disc(20, 17, 10, '#22324F', '#100D16')
    + `<path d="M14.8 13.2l-1.2-6 3.8 2.8L20 5.4l2.6 4.6 3.8-2.8-1.2 6z" fill="#F2C641" stroke="${K}" stroke-width="1.8" stroke-linejoin="round"/>`
    + '<path d="M13.5 15.6a8 3 0 0 1 4-1.6" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.4" stroke-linecap="round"/>';
  const CROWN = '<path d="M5 17.5L3.5 8l5 4L12 5.5 15.5 12l5-4L19 17.5z"/>';

  /* ---------- extra facts for levels and achievements ---------- */
  let final = null;
  const seatOf = (info) => { const hs = info.players.map((p, i) => (p.ai || p.remote ? -1 : i)).filter((i) => i >= 0); return hs.length === 1 ? hs[0] : null; };
  const mySeat = (info) => (info.localSeat != null ? info.localSeat : seatOf(info));
  function collect() {
    if (!final) return {};
    const { s, info } = final, r = info.result || {}, me = mySeat(info);
    const d = { vsAI: info.players.some((p) => p.ai), variant: s.v, reason: r.reason, draw: r.winner === -1 };
    if (me == null) return d;
    return Object.assign(d, { won: r.winner === me, chain: s.mx[me], kings: s.kg[me], left: count(s.b, me), lost: (s.n === 10 ? 20 : 12) - count(s.b, me) });
  }

  const SIDE = [T('Light', 'Wit'), T('Dark', 'Zwart')];
  const REASON = {
    taken: T('All pieces captured.', 'Alle stukken geslagen.'),
    blocked: T('No moves left.', 'Geen zetten meer.'),
    repetition: T('Draw: the same position three times.', 'Remise: drie keer dezelfde stand.'),
    quiet: T('Draw: too long without a capture or a man moving.', 'Remise: te lang niet geslagen en geen schijf verzet.'),
    sixteen: T('Draw: 16-move rule.', 'Remise: 16-zettenregel.'),
    five: T('Draw: 5-move rule.', 'Remise: 5-zettenregel.'),
  };
  /** Why a round ended; the repetition rule can differ in the Sandbox, so name its number then. */
  const reasonOf = (s, r) => (r.reason === 'repetition' && tn(s, 'rep') !== 3 ? T('Draw: the same position ' + tn(s, 'rep') + ' times.', 'Remise: ' + tn(s, 'rep') + ' keer dezelfde stand.') : REASON[r.reason]);

  const game = App.registerBoardGame({
    id: 'checkers', name: T('Checkers', 'Dammen'), cat: 'board',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing.') }, { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with the draw rules (moves without a capture, repetitions) and the computer\'s mistakes and thinking time.', 'Zandbak: speel met de remiseregels (zetten zonder slaan, herhalingen) en de fouten en bedenktijd van de computer.') }, { by: 'IAMichan', date: '2026-12-12', what: T('Checkers on 8×8: dark moves first, as in the official rules.', 'Dammen op 8×8: donker begint, zoals in de officiële regels.') }],
    desc: T('Jump diagonally over your opponent\'s pieces and crown your own.', 'Spring schuin over de stukken van de ander en haal een dam.'),
    tags: 'checkers draughts dammen damspel dam king schijven',
    icon: '<ellipse cx="12" cy="15.5" rx="8" ry="3.2"/><path d="M4 15.5v2.3c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2v-2.3"/><path d="M8 12.6L7 5.5l3 2.5 2-3.5 2 3.5 3-2.5-1 7.1"/>',
    art: ART,
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Move over the board', 'Over het bord bewegen') },
      { keys: ['Enter', 'Space'], pad: 'A', touch: T('Tap a piece, then a square', 'Tik op een stuk, dan op een vak'), do: T('Pick a piece, then a square', 'Kies een stuk, dan een vak') },
      { keys: 'Esc', touch: T('Tap the piece again', 'Tik nog eens op het stuk'), do: T('Drop the piece', 'Stuk loslaten') },
    ],
    help: T('<p>Light moves first on 10×10, dark on 8×8. Tap one of your pieces (they are ringed when they can move), then tap where it should go. With several jumps in one move, tap the square where the piece ends up; if there are several routes to it, tap the squares along the way. You can also use the arrow keys and Enter or Space.</p>'
      + '<ul><li><b>Men</b> move one square diagonally forwards.</li><li><b>Capturing</b>: jump over an opposing piece to the empty square right behind it. If you can then jump again, you must: the whole series is one move. Capturing is <b>mandatory</b>.</li>'
      + '<li>A man that ends its move on the far row becomes a <b>king</b> (with a crown).</li></ul>'
      + '<h3>International (10×10)</h3><ul><li>Men may also capture backwards.</li><li>Kings <b>fly</b>: they move and capture along a whole diagonal and may land on any empty square behind the piece they take.</li>'
      + '<li>You must take the <b>most pieces</b> possible. Captured pieces are removed at the end of the move and can\'t be jumped twice.</li></ul>'
      + '<h3>English (8×8)</h3><ul><li>Men only move and capture forwards.</li><li>Kings move and capture one square at a time, in any direction.</li><li>You may choose which capture to make, but must finish it. A man that is crowned during a capture stops there.</li></ul>'
      + '<h3>The end</h3><p>You win when your opponent has no pieces left or can\'t move. It is a draw when the same position appears three times, or after 25 (10×10) or 40 (8×8) moves each without a capture or a man moving.</p>'
      + '<p>10×10 endgames against a lone king: with three kings, two kings and a man, or a king and two men it is a draw after 16 more moves each; with two kings, a king and a man, or one king after 5 more moves each.</p>',
      '<p>Op 10×10 begint wit, op 8×8 zwart. Tik een eigen stuk aan (stukken die kunnen zetten hebben een ring) en tik daarna waar het heen moet. Sla je meerdere stukken in één zet, tik dan het veld waar je stuk eindigt; kan dat via verschillende routes, tik dan de velden onderweg aan. Met de pijltjes en Enter of Spatie gaat het ook.</p>'
      + '<ul><li><b>Schijven</b> zetten één veld schuin vooruit.</li><li><b>Slaan</b>: spring over een stuk van de ander naar het lege veld er direct achter. Kun je daarna weer slaan, dan moet dat: de hele reeks is één zet. Slaan is <b>verplicht</b>.</li>'
      + '<li>Een schijf die zijn zet op de overkant eindigt, wordt een <b>dam</b> (met kroon).</li></ul>'
      + '<h3>Internationaal (10×10)</h3><ul><li>Schijven mogen ook achteruit slaan.</li><li>Dammen <b>vliegen</b>: ze zetten en slaan over een hele diagonaal en mogen op elk leeg veld achter het geslagen stuk landen.</li>'
      + '<li>Je moet <b>zoveel mogelijk</b> stukken slaan (meerslag gaat voor). Geslagen stukken gaan pas aan het eind van de zet van het bord en mag je niet twee keer overspringen.</li></ul>'
      + '<h3>Engels (8×8)</h3><ul><li>Schijven zetten en slaan alleen vooruit.</li><li>Dammen zetten en slaan één veld tegelijk, in elke richting.</li><li>Je kiest zelf welke slag je maakt, maar moet hem afmaken. Een schijf die tijdens het slaan dam wordt, stopt daar.</li></ul>'
      + '<h3>Einde</h3><p>Je wint als de ander geen stukken meer heeft of niet meer kan zetten. Remise is het als dezelfde stand drie keer voorkomt, of na 25 (10×10) of 40 (8×8) zetten per kant zonder slaan of schijfzet.</p>'
      + '<p>Eindspel op 10×10 tegen één dam: met drie dammen, twee dammen en een schijf of een dam en twee schijven is het remise na nog 16 zetten per kant; met twee dammen, een dam en een schijf of één dam na nog 5 zetten per kant.</p>'),
    players: { min: 2, max: 2 },
    options: [{ key: 'variant', label: T('Rules', 'Regels'), choices: [['intl', T('International 10×10', 'Internationaal 10×10')], ['eng', T('English 8×8', 'Engels 8×8')]], def: 'intl' }],
    tune: TUNE,
    achievements: [
      { id: 'multi', name: T('Chain reaction', 'Kettingreactie'), desc: T('Capture at least four pieces in one move and win.', 'Sla minstens vier stukken in één zet en win.'), icon: 'bolt', test: (e) => !!(e.data && e.data.won && e.data.chain >= 4) },
      { id: 'kings', name: T('Royal court', 'Hofhouding'), desc: T('Win a game in which you crowned three kings.', 'Win een potje waarin je drie dammen haalde.'), icon: 'crown', test: (e) => !!(e.data && e.data.won && e.data.kings >= 3) },
      { id: 'clean', name: T('Untouchable', 'Onaantastbaar'), desc: T('Beat the computer losing at most two pieces.', 'Win van de computer en verlies hooguit twee stukken.'), icon: 'medal', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.lost <= 2) },
      { id: 'master', name: T('Grandmaster', 'Grootmeester'), desc: T('Beat the hard computer at international draughts.', 'Win van de moeilijke computer op 10×10.'), icon: 'trophy', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.variant === 'intl' && String(e.options && e.options.ai) === '2') },
    ],
    rules,
    css: `
    .checkers-wrap { width: min(100%, 460px); display: flex; flex-direction: column; gap: 8px; }
    .checkers-wrap.n10 { width: min(100%, 500px); }
    .checkers-frame { position: relative; padding: 7px; border-radius: 14px; border: 2px solid var(--ill-ink);
      background: repeating-linear-gradient(94deg, transparent 0 10px, rgba(60, 30, 5, .13) 10px 12px, transparent 12px 21px, rgba(255, 230, 190, .1) 21px 23px), var(--p-wood-d);
      box-shadow: 0 5px 0 #7E5530, 0 5px 0 2px var(--ill-ink), 0 12px 0 2px var(--ill-shadow); margin-bottom: 10px; }
    .checkers-grid { display: grid; aspect-ratio: 1; border: 2px solid var(--ill-ink); border-radius: 4px; overflow: hidden; }
    .checkers-sq { position: relative; border: 0; padding: 0; margin: 0; min-width: 0; min-height: 0; aspect-ratio: 1; background: var(--p-cream); display: grid; place-items: center; outline: none; cursor: default; }
    .checkers-sq.dk { background: var(--p-wood); }
    .checkers-sq.can { cursor: pointer; }
    .checkers-sq.last::before { content: ""; position: absolute; inset: 0; background: color-mix(in srgb, var(--p-yellow) 50%, transparent); }
    .checkers-sq.sel::before { content: ""; position: absolute; inset: 0; background: color-mix(in srgb, var(--p-teal) 50%, transparent); }
    .checkers-sq.way::before { content: ""; position: absolute; inset: 0; background: color-mix(in srgb, var(--p-teal) 30%, transparent); }
    .checkers-sq.tg::after { content: ""; position: absolute; width: 34%; aspect-ratio: 1; border-radius: 50%; background: var(--p-teal); box-shadow: 0 0 0 2px var(--ill-ink); z-index: 3; pointer-events: none; }
    .checkers-sq.via::after { content: ""; position: absolute; width: 30%; aspect-ratio: 1; border-radius: 50%; box-shadow: inset 0 0 0 2.5px var(--ill-ink); z-index: 3; pointer-events: none; }
    .checkers-sq:focus-visible { box-shadow: inset 0 0 0 3px var(--p-blue); z-index: 4; }
    .checkers-pc { position: relative; width: 78%; aspect-ratio: 1; border-radius: 50%; margin-top: -7%; z-index: 1; pointer-events: none; display: grid; place-items: center;
      box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 0 0 5px rgba(255,255,255,.14), 0 3.5px 0 -1.5px var(--side), 0 3.5px 0 .5px var(--ill-ink); }
    .checkers-pc.l { background: var(--p-paper); --side: #CFC3A8; }
    .checkers-pc.d { background: var(--p-navy); --side: #100D16; }
    .checkers-pc::after { content: ""; position: absolute; inset: 24%; border-radius: 50%; border: 1.5px solid rgba(35, 31, 42, .18); }
    .checkers-pc.d::after { border-color: rgba(255, 255, 255, .18); }
    .checkers-pc svg { position: relative; width: 62%; height: 62%; fill: var(--p-yellow); stroke: var(--ill-ink); stroke-width: 1.8; z-index: 1; }
    .checkers-sq.mv .checkers-pc { box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 0 0 5px rgba(255,255,255,.14), 0 3.5px 0 -1.5px var(--side), 0 3.5px 0 .5px var(--ill-ink), 0 0 0 3px var(--p-teal); }
    .checkers-pc.land { animation: checkers-land .28s var(--ease); }
    .checkers-pc.gone { position: absolute; animation: checkers-gone .45s var(--ease) forwards; }
    .checkers-status { font-size: 14px; color: var(--muted); text-align: center; min-height: 20px; }
    .checkers-status b { color: var(--ink); }
    .checkers-status .must { color: var(--accent); font-weight: 650; }
    @keyframes checkers-land { 0% { transform: translateY(-14%) scale(1.12); } 100% { transform: none; } }
    @keyframes checkers-gone { 0% { opacity: 1; transform: none; } 100% { opacity: 0; transform: scale(.4); } }
    @media (prefers-reduced-motion: reduce) { .checkers-pc.land, .checkers-pc.gone { animation: none; } .checkers-pc.gone { display: none; } }
    `,
    view: {
      mount(el, api) {
        const { h } = api.ctx;
        final = null;
        const n = api.state.n, NN = n * n;
        const grid = h('div', { class: 'checkers-grid board', role: 'group', 'aria-label': T('Draughts board', 'Dambord'), style: { gridTemplateColumns: 'repeat(' + n + ', 1fr)' } });
        const cells = [];
        for (let d = 0; d < NN; d++) cells.push(grid.appendChild(h('button', { class: 'checkers-sq', tabindex: d === 0 ? '0' : '-1', onclick: () => tap(d) })));
        const status = h('div', { class: 'checkers-status', 'aria-live': 'polite' });
        el.appendChild(h('div', { class: 'checkers-wrap n' + n }, h('div', { class: 'checkers-frame' }, grid), status));

        let S = api.state, I = null, flip = false, cursor = -1, sel = -1, cand = null, way = [], prevB = null;
        const sqAt = (d) => (flip ? NN - 1 - d : d);
        const reset = () => { sel = -1; cand = null; way = []; };
        const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

        function tap(d) {
          if (!I) return;
          cursor = d;
          const sq = sqAt(d);
          if (!I.myTurn) return draw();
          if (cand) {
            const fin = cand.filter((p) => p[p.length - 1] === sq);
            if (fin.length === 1) { const m = fin[0]; reset(); api.move(m); return; }
            if (fin.length > 1) { cand = fin; return draw(); }
            const mid = cand.filter((p) => p.indexOf(sq) > 0 && p.indexOf(sq) < p.length - 1);
            if (mid.length) {
              cand = mid; way.push(sq);
              if (cand.length === 1 || cand.every((p) => same(p, cand[0]))) { const m = cand[0]; reset(); api.move(m); return; }
              return draw();
            }
          }
          const from = api.legal(S).filter((p) => p[0] === sq);
          if (from.length && sq !== sel) { sel = sq; cand = from; way = []; } else reset();
          draw();
        }
        grid.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') { if (sel < 0) return; e.preventDefault(); reset(); draw(); return; }
          const dd = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 }[e.key];
          if (dd == null) return;
          e.preventDefault();
          let d = Math.max(cursor, 0);
          const r = Math.floor(d / n), c = d % n;
          if ((dd === -n && r === 0) || (dd === n && r === n - 1) || (dd === -1 && c === 0) || (dd === 1 && c === n - 1)) return;
          d += dd; cursor = d;
          cells.forEach((x, i) => x.setAttribute('tabindex', i === d ? '0' : '-1'));
          cells[d].focus();
        });

        const crown = () => { const s = api.ctx.svg(CROWN, '', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); return s; };
        const piece = (v, cls) => h('div', { class: 'checkers-pc ' + (v > 0 ? 'l' : 'd') + (cls ? ' ' + cls : '') }, Math.abs(v) === 2 ? crown() : null);
        const NAME = { 1: T('light man', 'witte schijf'), 2: T('light king', 'witte dam'), '-1': T('dark man', 'zwarte schijf'), '-2': T('dark king', 'zwarte dam') };

        function draw(anim) {
          if (!I) return;
          const legal = I.myTurn ? api.legal(S) : [];
          const movable = new Set(legal.map((p) => p[0]));
          const tg = new Set(), via = new Set();
          if (cand) {
            for (const p of cand) tg.add(p[p.length - 1]);
            // the landings on the way: tap one to choose a route (only those that tell the routes apart)
            for (const p of cand) for (let k = 1; k < p.length - 1; k++) if (!cand.every((q) => q.includes(p[k]))) via.add(p[k]);
          }
          const last = Array.isArray(I.last) ? I.last : null;
          const lastSet = new Set(last || []);
          const gone = anim && prevB ? prevB.map((v, i) => (v && !S.b[i] && !(last && last[0] === i) ? v : 0)) : null;
          cells.forEach((cell, d) => {
            const sq = sqAt(d), v = S.b[sq], dk = dark(n, sq);
            const cls = ['checkers-sq'];
            if (dk) cls.push('dk');
            if (lastSet.has(sq)) cls.push('last');
            if (sq === sel) cls.push('sel');
            if (way.includes(sq)) cls.push('way');
            if (tg.has(sq)) cls.push('tg');
            else if (via.has(sq)) cls.push('via');
            if (!cand && movable.has(sq)) cls.push('mv');
            if (I.myTurn && dk && (movable.has(sq) || tg.has(sq) || via.has(sq))) cls.push('can');
            cell.className = cls.join(' ');
            const k = String(v);
            const landed = anim && last && sq === last[last.length - 1];
            if (cell._k !== k || landed || (gone && gone[sq])) {
              const kids = [];
              if (v) kids.push(piece(v, landed ? 'land' : ''));
              else if (gone && gone[sq]) kids.push(piece(gone[sq], 'gone'));
              cell.replaceChildren(...kids);
              cell._k = k;
            }
            cell.setAttribute('aria-label', dk ? num(n, sq) + (v ? ', ' + NAME[v] : '') + (sq === sel ? T(', selected', ', gekozen') : '') + (tg.has(sq) ? T(', can move here', ', kan hierheen') : via.has(sq) ? T(', on the way', ', onderweg') : '') : '');
            cell.setAttribute('tabindex', d === Math.max(cursor, 0) ? '0' : '-1');
          });
          prevB = S.b;

          const names = I.players.map((p) => p.name), res = I.result;
          if (res) {
            status.replaceChildren(h('b', null, reasonOf(S, res) || ''), res.winner >= 0 ? ' ' + SIDE[res.winner] + ' (' + names[res.winner] + T(') wins.', ') wint.') : '');
            return;
          }
          const g = legalOf(S);
          const parts = [h('b', null, SIDE[S.turn]), ' (' + names[S.turn] + T(') to move', ') aan zet')];
          if (g.cap) parts.push(' · ', h('span', { class: 'must' }, T('must capture', 'moet slaan')));
          const eg = rules.endgame(S);
          if (eg) parts.push(' · ' + T(eg.rule + '-move rule: ' + eg.left + (eg.left === 1 ? ' move' : ' moves') + ' left', eg.rule + '-zettenregel: nog ' + eg.left + (eg.left === 1 ? ' zet' : ' zetten')));
          if (cand && cand.length > 1 && new Set(cand.map((p) => p[p.length - 1])).size === 1) parts.push(' · ', T('several routes: tap a ringed square', 'meerdere routes: tik een veld met ring'));
          else if (last) parts.push(' · ' + notation(n, last, prevTook));
          status.replaceChildren(...parts);
        }
        let prevTook = false;

        return {
          render(s, info) {
            const changed = s !== S;
            if (changed) { reset(); prevTook = s.cap[0] + s.cap[1] !== S.cap[0] + S.cap[1]; }
            const anim = changed && Array.isArray(info.last) && S.ply + 1 === s.ply;
            S = s; I = info;
            if (info.over) final = { s, info };
            const nf = mySeat(info) === 1;
            if (nf !== flip) { flip = nf; cells.forEach((c) => { c._k = null; }); }
            if (!info.myTurn) reset();
            draw(anim);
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
      // a draw: say which rule ended it
      const r = final && final.info.result, why = r && r.winner === -1 && reasonOf(final.s, r);
      const text = why ? why + (o && o.text ? ' ' + o.text : '') : o && o.text;
      return ctx.finish(Object.assign({}, o, { text, data: Object.assign({}, o && o.data, collect()) }));
    };
    return mount0.call(this, root, c);
  };
})();
