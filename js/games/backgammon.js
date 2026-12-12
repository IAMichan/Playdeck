/* Backgammon via App.registerBoardGame: the classic race game for two, with hitting, the bar, bearing off,
   gammons and backgammons, an optional doubling cube and matches to 1, 3, 5 or 7 points.

   Board (state, JSON): b[0..23] is point 1..24 seen from player 0, positive = player 0's checkers, negative = player 1's.
   Player 0 moves from 24 down to 1 (home board 1–6), player 1 from 1 up to 24 (home board 19–24).
   bar[p] and off[p] count the checkers on the bar and borne off.

   Rules work in "relative" coordinates of the player to move: m[1..24] own checkers by distance to home
   (m[25] = bar, m[0] = borne off), o[1..24] the opponent's checkers on those same points (o[0] = their bar,
   o[25] = their borne off). A step is [from, die] in those coordinates.

   A turn is: { t: 'roll' } (or { t: 'double' } first, answered with { t: 'take' } / { t: 'drop' }), then one move
   { t: 'm', s: [[from, die], ...] } with every step of the turn, so the view can take steps back before confirming.
   The dice come from the seed and a roll counter (die()), so At your pace, replays and duels replay exactly.
   A finished game inside a longer match starts the next one straight away (newGame); the match is the round. */
(function (App) {
  'use strict';
  const T = App.T;

  /* ---------- tune (docs/game-contract.md) ---------- */
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  const TUNE = [
    { key: 'err', name: T('Computer mistakes', 'Fouten van de computer'), desc: T('How often the computer plays carelessly. Above 100% even the hard computer slips up.', 'Hoe vaak de computer slordig speelt. Boven 100% vergist zelfs de moeilijke computer zich.'), min: 0, max: 3, step: 0.1, def: 1, restart: true, fmt: pct(1) },
    { key: 'bold', name: T('Computer boldness', 'Durf van de computer'), desc: T('How easily the computer leaves single checkers open to a hit.', 'Hoe makkelijk de computer losse stenen open laat staan.'), min: 0.3, max: 2, step: 0.1, def: 1, restart: true, fmt: pct(1) },
    { key: 'cubeAt', name: T('Computer doubles at', 'Computer verdubbelt bij'), desc: T('How sure of winning the computer must be before it offers the cube.', 'Hoe zeker de computer van winst moet zijn voor hij de kubus aanbiedt.'), min: 0.55, max: 0.95, step: 0.01, def: 0.7, restart: true, fmt: (v) => Math.round(v * 100) + '%' },
    { key: 'speed', name: T('Checker speed', 'Snelheid van de stenen'), desc: T('How fast checkers slide and dice tumble. Only the animation.', 'Hoe snel stenen schuiven en dobbelstenen rollen. Alleen de animatie.'), min: 0.4, max: 3, step: 0.1, def: 1, feel: true, fmt: pct(1) },
  ];
  const TD = Object.fromEntries(TUNE.map((t) => [t.key, t.def]));
  const tn = (s, k) => (s && s.tn && s.tn[k] != null ? s.tn[k] : TD[k]);
  const tuneOf = (o) => Object.fromEntries(TUNE.filter((t) => !t.feel).map((t) => [t.key, Number.isFinite(o && o.tune && o.tune[t.key]) ? o.tune[t.key] : t.def]));

  /* ---------- dice: a pure function of the seed and the roll counter ---------- */
  function die(seed, k) {
    let x = (seed ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    x ^= x >>> 16;
    return 1 + ((x >>> 0) % 6);
  }
  const expand = (d) => (!d || d.length < 2 ? [] : d[0] === d[1] ? [d[0], d[0], d[0], d[0]] : [d[0], d[1]]);
  const START = [[24, 2], [13, 5], [8, 3], [6, 5]]; // [point, checkers] for player 0; player 1 mirrored

  /* ---------- relative coordinates ---------- */
  function toRel(s, p) {
    const m = Array(26).fill(0), o = Array(26).fill(0);
    for (let a = 1; a <= 24; a++) {
      const v = s.b[a - 1];
      if (!v) continue;
      const r = p === 0 ? a : 25 - a;
      if ((v > 0) === (p === 0)) m[r] = Math.abs(v); else o[r] = Math.abs(v);
    }
    m[25] = s.bar[p]; m[0] = s.off[p]; o[0] = s.bar[1 - p]; o[25] = s.off[1 - p];
    return { m, o };
  }
  function fromRel(m, o, p) {
    const b = Array(24).fill(0), sg = p === 0 ? 1 : -1;
    for (let r = 1; r <= 24; r++) {
      const a = p === 0 ? r : 25 - r;
      if (m[r]) b[a - 1] = sg * m[r]; else if (o[r]) b[a - 1] = -sg * o[r];
    }
    const bar = [0, 0], off = [0, 0];
    bar[p] = m[25]; off[p] = m[0]; bar[1 - p] = o[0]; off[1 - p] = o[25];
    return { b, bar, off };
  }
  /** The same position seen by the other player. */
  function flip(m, o) {
    const m2 = Array(26).fill(0), o2 = Array(26).fill(0);
    for (let r = 1; r <= 24; r++) { m2[r] = o[25 - r]; o2[r] = m[25 - r]; }
    m2[25] = o[0]; m2[0] = o[25]; o2[0] = m[25]; o2[25] = m[0];
    return { m: m2, o: o2 };
  }

  /* ---------- steps ---------- */
  function canStep(m, o, f, d) {
    if (!m[f] || f < 1) return false;
    if (m[25] && f !== 25) return false; // checkers on the bar enter first
    const t = f - d;
    if (t >= 1) return o[t] < 2;
    for (let i = 7; i <= 25; i++) if (m[i]) return false; // bearing off only with everyone home
    if (t === 0) return true;
    for (let i = f + 1; i <= 6; i++) if (m[i]) return false; // a higher die only from the highest point
    return true;
  }
  /** Plays a step on m and o (mutates); returns true on a hit. */
  function doStep(m, o, f, d) {
    const t = Math.max(0, f - d);
    m[f]--; m[t]++;
    if (t >= 1 && o[t] === 1) { o[t] = 0; o[0]++; return true; }
    return false;
  }
  const uniq = (a) => [...new Set(a)];
  const without = (a, d) => { const i = a.indexOf(d), c = a.slice(); c.splice(i, 1); return c; };
  /** Most dice that can still be played from this position. */
  function maxDepth(m, o, dice, memo) {
    if (!dice.length) return 0;
    const key = m.join() + '|' + o.join() + '|' + dice.join();
    const hit = memo.get(key);
    if (hit != null) return hit;
    let best = 0;
    outer: for (const d of uniq(dice)) {
      for (let f = 25; f >= 1; f--) {
        if (!canStep(m, o, f, d)) continue;
        const m2 = m.slice(), o2 = o.slice();
        doStep(m2, o2, f, d);
        const r = 1 + maxDepth(m2, o2, without(dice, d), memo);
        if (r > best) best = r;
        if (best === dice.length) break outer;
      }
    }
    memo.set(key, best);
    return best;
  }
  /** A turn in relative coordinates: the dice, how many must be played and the higher-die rule. */
  function turnOf(m, o, roll) {
    const dice = expand(roll), memo = new Map();
    const total = maxDepth(m, o, dice, memo);
    let high = 0;
    if (total === 1 && dice.length === 2 && dice[0] !== dice[1]) {
      const hi = Math.max(dice[0], dice[1]);
      for (let f = 25; f >= 1 && !high; f--) if (canStep(m, o, f, hi)) high = hi;
    }
    return { dice, total, high, memo };
  }
  /** Legal next steps after `done` steps were played (dice: the dice still left). */
  function nextSteps(m, o, dice, need, tr) {
    if (need <= 0) return [];
    const out = [];
    for (const d of uniq(dice)) {
      if (tr.high && d !== tr.high) continue;
      for (let f = 25; f >= 1; f--) {
        if (!canStep(m, o, f, d)) continue;
        const m2 = m.slice(), o2 = o.slice();
        doStep(m2, o2, f, d);
        if (1 + maxDepth(m2, o2, without(dice, d), tr.memo) >= need) out.push([f, d]);
      }
    }
    return out;
  }
  /** Every distinct end position of a turn: [{ s: steps, m, o, hits }]. */
  function finals(m0, o0, roll) {
    const tr = turnOf(m0, o0, roll), out = new Map(), seen = new Set();
    if (!tr.total) return { list: [], tr };
    (function go(m, o, dice, path, hits) {
      const need = tr.total - path.length;
      const key = m.join() + '|' + o.join() + '|' + dice.join();
      if (seen.has(key)) return;
      seen.add(key);
      if (!need) { const k = m.join() + '|' + o.join(); if (!out.has(k)) out.set(k, { s: path, m, o, hits }); return; }
      for (const [f, d] of nextSteps(m, o, dice, need, tr)) {
        const m2 = m.slice(), o2 = o.slice();
        const h = doStep(m2, o2, f, d);
        go(m2, o2, without(dice, d), path.concat([[f, d]]), hits + (h ? 1 : 0));
      }
    })(m0, o0, tr.dice, [], 0);
    return { list: [...out.values()], tr };
  }
  const pips = (m) => { let n = 0; for (let i = 1; i <= 25; i++) n += i * m[i]; return n; };

  /* ---------- games and the match ---------- */
  function freshBoard() {
    const b = Array(24).fill(0);
    START.forEach(([a, n]) => { b[a - 1] = n; b[24 - a] = -n; });
    return b;
  }
  /** Starts the next game of the match: a new board and the opening roll (one die each, the higher one starts). */
  function newGame(s) {
    let k = s.n, d0 = 0, d1 = 0;
    for (let i = 0; i < 60; i++) { d0 = die(s.seed, 2 * k); d1 = die(s.seed, 2 * k + 1); k++; if (d0 !== d1) break; }
    if (d0 === d1) d1 = (d0 % 6) + 1;
    const lead = Math.max(s.score[0], s.score[1]);
    const crawford = s.match > 1 && !s.crawDone && lead === s.match - 1;
    return Object.assign(s, {
      b: freshBoard(), bar: [0, 0], off: [0, 0], n: k, turn: d0 > d1 ? 0 : 1, dice: [Math.max(d0, d1), Math.min(d0, d1)], open: [d0, d1],
      phase: 'move', cube: 1, owner: -1, offer: -1, game: (s.game || 0) + 1, crawford, crawDone: s.crawDone || crawford, skip: null,
    });
  }
  /** Player w wins the current game: gammon (2×) when the loser bore off nothing, backgammon (3×) when the loser still
      has a checker on the bar or in w's home board. A dropped double (kind 0) scores the cube as it was. */
  function winGame(s, w, dropped) {
    const l = 1 - w;
    let kind = 1;
    if (dropped) kind = 0;
    else if (!s.off[l]) {
      const { m } = toRel(s, l);
      kind = m[25] || m[19] + m[20] + m[21] + m[22] + m[23] + m[24] ? 3 : 2;
    }
    const pts = (kind || 1) * s.cube;
    const score = s.score.slice();
    score[w] += pts;
    const hist = (s.hist || []).concat([[w, pts, kind, s.cube]]);
    const out = Object.assign({}, s, { score, hist, last: { w, pts, kind, game: s.game }, dice: [], offer: -1 });
    if (score[w] >= s.match) return Object.assign(out, { phase: 'over', winner: w });
    return newGame(out);
  }
  const canDouble = (s) => s.cubeOn && s.phase === 'roll' && !s.crawford && (s.owner === -1 || s.owner === s.turn) && s.cube < 64 && s.score[s.turn] + s.cube < s.match;

  const rules = {
    setup(rng, o) {
      const match = [1, 3, 5, 7].includes(+(o && o.match)) ? +o.match : 1;
      const s = { v: 1, seed: rng.int(2147483647), n: 0, match, cubeOn: !o || o.cube !== 'off', score: [0, 0], hist: [], crawDone: false, game: 0, ply: 0, tn: tuneOf(o) };
      return newGame(s);
    },
    moves(s) {
      if (s.phase === 'over') return [];
      if (s.phase === 'take') return [{ t: 'take' }, { t: 'drop' }];
      if (s.phase === 'roll') return canDouble(s) ? [{ t: 'roll' }, { t: 'double' }] : [{ t: 'roll' }];
      const { m, o } = toRel(s, s.turn);
      return finals(m, o, s.dice).list.map((f) => ({ t: 'm', s: f.s }));
    },
    /** A move is checked step by step, so every order of the same steps is accepted (not only the one moves() lists). */
    valid(s, mv) {
      if (!mv || typeof mv !== 'object') return false;
      if (mv.t !== 'm') return rules.moves(s).some((x) => x.t === mv.t);
      if (s.phase !== 'move' || !Array.isArray(mv.s)) return false;
      const { m, o } = toRel(s, s.turn), tr = turnOf(m, o, s.dice);
      if (mv.s.length !== tr.total) return false;
      let dice = tr.dice;
      for (let k = 0; k < mv.s.length; k++) {
        const st = mv.s[k];
        if (!Array.isArray(st) || !nextSteps(m, o, dice, tr.total - k, tr).some(([f, d]) => f === st[0] && d === st[1])) return false;
        doStep(m, o, st[0], st[1]);
        dice = without(dice, st[1]);
      }
      return true;
    },
    apply(s, mv) {
      const p = s.turn, base = Object.assign({}, s, { ply: (s.ply || 0) + 1, open: null, skip: null });
      if (mv.t === 'double') return Object.assign(base, { phase: 'take', offer: p, turn: 1 - p });
      if (mv.t === 'take') return Object.assign(base, { phase: 'roll', cube: s.cube * 2, owner: p, offer: -1, turn: 1 - p });
      if (mv.t === 'drop') return winGame(base, 1 - p, true);
      if (mv.t === 'roll') {
        const dice = [die(s.seed, 2 * s.n), die(s.seed, 2 * s.n + 1)];
        const { m, o } = toRel(s, p);
        if (!turnOf(m, o, dice).total) return Object.assign(base, { n: s.n + 1, dice: [], phase: 'roll', turn: 1 - p, skip: { p, dice } });
        return Object.assign(base, { n: s.n + 1, dice, phase: 'move' });
      }
      const { m, o } = toRel(s, p);
      for (const [f, d] of mv.s) doStep(m, o, f, d);
      const out = Object.assign(base, fromRel(m, o, p), { dice: [], phase: 'roll', turn: 1 - p });
      return m[0] === 15 ? winGame(out, p, false) : out;
    },
    result: (s) => (s.phase === 'over' ? { winner: s.winner } : null),
    score: (s, i) => (s.match > 1 ? s.score[i] : ''),
    ai(s, level, rng) {
      const ms = rules.moves(s);
      if (!ms.length) return null;
      const p = s.turn, e = tn(s, 'err');
      if (s.phase === 'take') {
        const pr = winProb(s, p) + (rng.next() - 0.5) * 0.08 * e;
        return pr >= (level === 0 ? 0.16 : 0.24) ? ms[0] : ms[1];
      }
      if (s.phase === 'roll') {
        if (ms.length > 1 && level > 0) {
          const pr = winProb(s, p);
          if (pr > tn(s, 'cubeAt') && pr < 0.96) return ms[1];
        } else if (ms.length > 1 && winProb(s, p) > 0.82 && rng.chance(0.5)) return ms[1];
        return ms[0];
      }
      if (ms.length === 1) return ms[0];
      const { m, o } = toRel(s, p), fl = finals(m, o, s.dice).list, bold = tn(s, 'bold');
      if (e > 1 && rng.chance((e - 1) / 4)) return { t: 'm', s: rng.pick(fl).s };
      if (level === 0 && rng.chance(Math.min(1, 0.45 * e))) return { t: 'm', s: rng.pick(fl).s };
      const noise = [9, 2.5, 0.4][level] * e;
      const scored = fl.map((f) => ({ f, v: evalPos(f.m, f.o, bold) + (rng.next() - 0.5) * noise }));
      scored.sort((a, b) => b.v - a.v);
      if (level < 2) return { t: 'm', s: scored[0].f.s };
      // hard: look one roll ahead at the opponent's best answer to the most promising plays
      const deadline = performance.now() + 700;
      let best = scored[0], bv = -Infinity;
      for (const c of scored.slice(0, 6)) {
        const v = performance.now() > deadline ? c.v : lookahead(c.f.m, c.f.o, bold);
        if (v > bv) { bv = v; best = c; }
      }
      return { t: 'm', s: best.f.s };
    },
  };

  /* ---------- the computer: a heuristic evaluation (pips, blots, points, primes, the bar) ---------- */
  function evalPos(m, o, bold = 1) {
    if (m[0] === 15) return 1000;
    if (o[25] === 15) return -1000;
    const mine = pips(m);
    let theirs = 25 * o[0];
    for (let i = 1; i <= 24; i++) theirs += (25 - i) * o[i];
    let back = 0, front = 25;
    for (let i = 25; i >= 1; i--) if (m[i]) { back = i; break; }
    if (o[0]) front = 0; else for (let i = 1; i <= 24; i++) if (o[i]) { front = i; break; }
    let v = theirs - mine;
    if (back < front) { // a pure race: pips, and a little for checkers not stacked deep
      for (let i = 1; i <= 6; i++) if (m[i] > 3) v -= (m[i] - 3) * 0.4;
      return v * 1.2 + m[0] * 0.3;
    }
    let run = 0, prime = 0, home = 0, theirHome = 0;
    for (let i = 1; i <= 24; i++) {
      if (m[i] >= 2) {
        v += i <= 6 ? (i >= 4 ? 4 : 3) : i === 7 ? 3.5 : i >= 19 ? 2.5 : 1.5;
        if (i <= 6) home++;
        run++; prime = Math.max(prime, run);
      } else run = 0;
      if (i >= 19 && o[i] >= 2) theirHome++;
      if (m[i] > 3) v -= (m[i] - 3) * 1.2;
    }
    if (prime >= 3) v += (prime - 2) * (prime - 2) * 2.5;
    v -= m[25] * (5 + theirHome * 2.2);
    v += o[0] * (5 + home * 2.2);
    // blots: chance of being hit (direct shots count most) times what a hit costs
    for (let i = 1; i <= 24; i++) {
      if (m[i] !== 1) continue;
      let pr = 0;
      for (let j = Math.max(0, i - 12); j < i; j++) {
        if (!(j === 0 ? o[0] : o[j])) continue;
        const d = i - j;
        pr += d <= 6 ? 11 / 36 : 3 / 36;
      }
      if (pr) v -= Math.min(0.9, pr) * (25 - i + 8) * 0.55 / bold;
    }
    return v;
  }
  /** Average over the opponent's 21 rolls of their best answer (seen from me). */
  function lookahead(m, o, bold) {
    const them = flip(m, o);
    let sum = 0;
    for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) {
      const w = a === b ? 1 : 2, fl = finals(them.m, them.o, [a, b]).list;
      let best = fl.length ? -Infinity : evalPos(them.m, them.o, bold);
      for (const f of fl) { const v = evalPos(f.m, f.o, bold); if (v > best) best = v; }
      sum -= best * w;
    }
    return sum / 36;
  }
  function winProb(s, p) {
    const { m, o } = toRel(s, p);
    return 1 / (1 + Math.exp(-evalPos(m, o) / 13));
  }

  /* ---------- art ---------- */
  const K = '#231F2A', O = `stroke="${K}" stroke-width="2" stroke-linejoin="round"`;
  const tri = (x, up, c) => (up ? `<path d="M${x} 33l2.6-9 2.6 9z" fill="${c}"/>` : `<path d="M${x} 13l2.6 9 2.6-9z" fill="${c}"/>`);
  let tris = '';
  for (let k = 0; k < 3; k++) { tris += tri(9 + k * 5.2, false, k % 2 ? '#2E9C9A' : '#D6453D') + tri(9 + k * 5.2, true, k % 2 ? '#D6453D' : '#2E9C9A'); tris += tri(24.6 + k * 5.2, false, k % 2 ? '#2E9C9A' : '#D6453D') + tri(24.6 + k * 5.2, true, k % 2 ? '#D6453D' : '#2E9C9A'); }
  const ck = (x, y, c) => `<circle cx="${x}" cy="${y}" r="2.5" fill="${c}" stroke="${K}" stroke-width="1.3"/>`;
  const ART = `<rect x="1" y="1" width="46" height="46" rx="11" fill="#2E9C9A" ${O}/>`
    + '<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)"/>'
    + '<ellipse cx="24" cy="41" rx="19" ry="2.6" fill="rgba(35,31,42,.24)"/>'
    + `<rect x="5" y="9.5" width="38" height="28" rx="4" fill="#7E5530" ${O}/><rect x="5" y="8" width="38" height="28" rx="4" fill="#A8743F" ${O}/>`
    + `<rect x="8" y="11" width="32" height="22" rx="1.5" fill="#F6EBD3" stroke="${K}" stroke-width="1.5"/>` + tris
    + `<rect x="22.6" y="11" width="2.8" height="22" fill="#A8743F" stroke="${K}" stroke-width="1.2"/>`
    + ck(11.6, 30.4, '#FBF6EA') + ck(11.6, 26, '#FBF6EA') + ck(32.4, 30.4, '#FBF6EA') + ck(16.8, 13.6, '#22324F') + ck(16.8, 18, '#22324F') + ck(37.6, 13.6, '#22324F')
    + `<g transform="rotate(-14 35 33)"><rect x="29" y="27" width="11" height="11" rx="2.6" fill="#FBF6EA" ${O}/><circle cx="32" cy="30" r="1.2" fill="${K}"/><circle cx="34.5" cy="32.5" r="1.2" fill="${K}"/><circle cx="37" cy="35" r="1.2" fill="${K}"/></g>`;

  /* ---------- levels: ever stronger computers, longer matches and the cube ---------- */
  const LV = [];
  const add = (n, ai, match, cube) => { for (let i = 0; i < n; i++) LV.push([ai, match, cube]); };
  add(6, '0', 1, 'off'); add(2, '0', 3, 'on'); add(4, '1', 1, 'off'); add(4, '1', 3, 'on'); add(3, '2', 1, 'off'); add(3, '2', 3, 'on'); add(2, '2', 5, 'on');
  const AI_TXT = { 0: T('easy', 'makkelijke'), 1: T('normal', 'normale'), 2: T('hard', 'moeilijke') };
  const levels = {
    count: LV.length,
    worlds: [[T('Practice', 'Oefenen'), 1], [T('Challenge', 'Uitdaging'), 9], [T('Masterclass', 'Meesterklasse'), 17]],
    get(n) {
      const [ai, match, cube] = LV[Math.max(0, Math.min(LV.length - 1, n - 1))];
      return {
        options: { ai, match, cube },
        goal: T('Beat the ', 'Win van de ') + AI_TXT[ai] + ' computer' + (match > 1 ? T(` (match to ${match}, with the cube)`, ` (partij tot ${match}, met kubus)`) : ''),
        stars: (r) => (!r.win ? 0 : 1 + (r.hints ? 0 : 1) + (r.data && (r.data.gammons > 0 || (r.data.match > 1 && r.data.theirs === 0)) ? 1 : 0)),
        starsText: T('Two stars: win without Undo. Three stars: also win a gammon, or a whole match without giving away a point.', 'Twee sterren: win zonder Ongedaan. Drie sterren: win ook een gammon, of een hele partij zonder een punt weg te geven.'),
      };
    },
  };

  /* ---------- extra facts for levels and achievements ---------- */
  let final = null;
  const seatOf = (info) => { const hs = info.players.map((p, i) => (p.ai || p.remote ? -1 : i)).filter((i) => i >= 0); return hs.length === 1 ? hs[0] : null; };
  const mySeat = (info) => (info.localSeat != null && info.localSeat >= 0 ? info.localSeat : seatOf(info));
  function collect() {
    if (!final) return {};
    const { s, info } = final, me = mySeat(info);
    const d = { vsAI: info.players.some((p) => p.ai), match: s.match };
    if (me == null) return d;
    const mine = (s.hist || []).filter((g) => g[0] === me);
    return Object.assign(d, {
      won: s.winner === me, mine: s.score[me], theirs: s.score[1 - me],
      gammons: mine.filter((g) => g[2] >= 2).length, backgammons: mine.filter((g) => g[2] === 3).length, big: Math.max(0, ...mine.map((g) => g[1])),
    });
  }

  const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const KIND = (k) => [T('a dropped double', 'een geweigerde verdubbeling'), T('a single game', 'een enkel spel'), T('a gammon', 'een gammon'), T('a backgammon', 'een backgammon')][k];

  const game = App.registerBoardGame({
    id: 'backgammon',
    name: T('Backgammon', 'Backgammon'),
    cat: 'board',
    by: 'IAMichan',
    added: '2026-12-09',
    desc: T('Race your fifteen checkers home and bear them off, hitting your opponent on the way.', 'Race met je vijftien stenen naar huis en speel ze uit, en sla onderweg de stenen van de ander.'),
    tags: 'backgammon tavla trictrac dice dobbelstenen race gammon doubling cube verdubbelkubus',
    icon: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/><path d="M5.5 4.5l1.5 5 1.5-5M14.5 4.5l1.5 5 1.5-5M5.5 19.5l1.5-5 1.5 5M14.5 19.5l1.5-5 1.5 5"/>',
    art: ART,
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Move over the points', 'Over de punten bewegen') },
      { keys: ['Enter', 'Space'], pad: 'A', touch: T('Tap a checker, then where it goes', 'Tik op een steen, dan waar hij heen gaat'), do: T('Pick a checker, then where it goes', 'Kies een steen, dan waar hij heen gaat') },
      { keys: 'R', pad: 'X', touch: T('Tap Roll', 'Tik op Gooi'), do: T('Roll the dice', 'Dobbelen') },
      { keys: 'Backspace', pad: 'LB', touch: T('Tap Undo', 'Tik op Ongedaan'), do: T('Take back a step of this turn', 'Een stap van deze beurt terugnemen') },
      { keys: 'C', pad: 'Y', touch: T('Tap Done', 'Tik op Klaar'), do: T('Confirm the move', 'Zet bevestigen') },
      { keys: 'D', touch: T('Tap Double to …', 'Tik op Verdubbel naar …'), do: T('Offer a double', 'Verdubbeling aanbieden') },
    ],
    help: T(`<p>Both players have fifteen checkers. You move yours around the board towards your <b>home board</b> (the bottom right quarter) and then <b>bear them off</b>. The first to bear off all fifteen wins.</p>
      <ul><li>Roll two dice and move one checker per die, the number of points shown. A <b>double</b> lets you play that number four times.</li>
      <li>To start, each player rolls one die: the higher one begins and plays those two numbers. If you can't move at all, your turn passes.</li>
      <li>You may not land on a point with two or more of your opponent's checkers. A point with one opposing checker (a <b>blot</b>) you may <b>hit</b>: it goes to the <b>bar</b> in the middle.</li>
      <li>Checkers on the bar must come back in first, in your opponent's home board, before you move anything else.</li>
      <li>You must use both dice if you can. If only one can be played, you must play the higher one when possible.</li>
      <li>Bearing off is allowed once all your checkers are in your home board. A die higher than needed bears off from the highest point you have.</li></ul>
      <p><b>Scoring</b>: a win is worth 1 point, a <b>gammon</b> 2 (your opponent bore off nothing) and a <b>backgammon</b> 3 (they still have a checker on the bar or in your home board). In a match to 3, 5 or 7 points you play games until someone reaches the target.</p>
      <p><b>Doubling cube</b>: before you roll you may offer to double the stakes. Your opponent either accepts (and then owns the cube: only they can double next) or passes and loses the game at the current stakes. In the game right after someone gets within one point of winning the match, nobody may double.</p>
      <p>Tap a checker to see where it can go, then tap a destination; a checker with one destination moves at once. Undo takes a step back, Done ends your turn.</p>`,
    `<p>Beide spelers hebben vijftien stenen. Je verplaatst ze rond het bord naar je <b>thuisbord</b> (het kwart rechtsonder) en speelt ze daarna <b>uit</b>. Wie als eerste alle vijftien uitgespeeld heeft, wint.</p>
      <ul><li>Gooi twee dobbelstenen en verplaats per steen één schijf, zoveel punten als de worp. Met een <b>dubbele worp</b> speel je dat getal vier keer.</li>
      <li>Aan het begin gooit iedereen één dobbelsteen: de hoogste begint en speelt die twee getallen. Kun je helemaal niet zetten, dan gaat de beurt over.</li>
      <li>Je mag niet landen op een punt met twee of meer stenen van de ander. Een punt met één steen van de ander (een <b>blot</b>) mag je <b>slaan</b>: die gaat naar de <b>bar</b> in het midden.</li>
      <li>Stenen op de bar moeten eerst weer binnenkomen, in het thuisbord van de ander, voor je iets anders verplaatst.</li>
      <li>Je moet beide dobbelstenen gebruiken als dat kan. Kan er maar één, dan moet je de hoogste spelen als dat mogelijk is.</li>
      <li>Uitspelen mag zodra al je stenen in je thuisbord staan. Met een hogere worp dan nodig speel je uit vanaf je hoogste punt.</li></ul>
      <p><b>Punten</b>: winnen is 1 punt waard, een <b>gammon</b> 2 (de ander speelde niets uit) en een <b>backgammon</b> 3 (de ander heeft nog een steen op de bar of in jouw thuisbord). In een partij tot 3, 5 of 7 punten speel je spellen tot iemand het doel haalt.</p>
      <p><b>Verdubbelkubus</b>: voor je gooit mag je aanbieden de inzet te verdubbelen. De ander neemt aan (en heeft dan de kubus: alleen die mag daarna verdubbelen) of past en verliest het spel tegen de huidige inzet. In het spel direct nadat iemand op één punt van de winst komt, mag niemand verdubbelen.</p>
      <p>Tik een steen aan om te zien waar hij heen kan en tik dan de bestemming; een steen met één bestemming gaat meteen. Ongedaan neemt een stap terug, Klaar beëindigt je beurt.</p>`),
    players: { min: 2, max: 2 },
    options: [
      { key: 'match', label: T('Match to', 'Partij tot'), choices: [[1, '1'], [3, '3'], [5, '5'], [7, '7']], def: 1 },
      { key: 'cube', label: T('Doubling cube', 'Verdubbelkubus'), choices: [['on', T('On', 'Aan')], ['off', T('Off', 'Uit')]], def: 'on' },
    ],
    levels,
    tune: TUNE,
    achievements: [
      { id: 'gammon', name: T('Gammon', 'Gammon'), desc: T('Win a gammon: your opponent bore off nothing.', 'Win een gammon: de ander speelde niets uit.'), icon: 'flame', test: (e) => !!(e.data && e.data.gammons > 0) },
      { id: 'backgammon', name: T('Backgammon!', 'Backgammon!'), desc: T('Win a backgammon, worth three times the stakes.', 'Win een backgammon, drie keer de inzet waard.'), icon: 'bolt', test: (e) => !!(e.data && e.data.backgammons > 0) },
      { id: 'cube', name: T('High stakes', 'Hoge inzet'), desc: T('Win a single game worth 4 points or more.', 'Win één spel dat 4 punten of meer waard is.'), icon: 'starFill', test: (e) => !!(e.data && e.data.big >= 4) },
      { id: 'match', name: T('Match winner', 'Partijwinnaar'), desc: T('Beat the computer in a match to 5 or 7.', 'Win van de computer een partij tot 5 of 7.'), icon: 'medal', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.match >= 5) },
      { id: 'master', name: T('Backgammon master', 'Backgammonmeester'), desc: T('Beat the hard computer.', 'Win van de moeilijke computer.'), icon: 'trophy', test: (e) => !!(e.data && e.data.vsAI && e.data.won && String(e.options && e.options.ai) === '2') },
    ],
    rules,
    css: `
    .bg-wrap { width: min(100%, 580px); display: flex; flex-direction: column; gap: 10px; }
    .bg-frame { position: relative; padding: 6px; border-radius: 14px; border: 2px solid var(--ill-ink); background: repeating-linear-gradient(94deg, transparent 0 10px, rgba(60, 30, 5, .13) 10px 12px, transparent 12px 21px, rgba(255, 230, 190, .1) 21px 23px), var(--p-wood-d);
      box-shadow: 0 5px 0 #7E5530, 0 5px 0 2px var(--ill-ink), 0 12px 0 2px var(--ill-shadow); margin-bottom: 10px; }
    .bg-board { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)) minmax(0, .8fr) repeat(6, minmax(0, 1fr)) minmax(0, .85fr); grid-template-rows: minmax(0, 1fr) minmax(30px, 13%) minmax(0, 1fr);
      aspect-ratio: 1.16; border-radius: 6px; overflow: hidden; background: var(--p-cream); border: 2px solid var(--ill-ink); }
    .bg-pt, .bg-bar, .bg-off { position: relative; border: 0; padding: 0; margin: 0; min-width: 0; min-height: 0; background: none; display: flex; flex-direction: column; align-items: center; cursor: default; outline: none; color: inherit; font: inherit; }
    .bg-pt.bot, .bg-bar.bot, .bg-off.bot { flex-direction: column-reverse; }
    .bg-pt::before { content: ""; position: absolute; inset: 0 4%; background: var(--tri); clip-path: polygon(0 0, 100% 0, 50% 88%); opacity: .92; }
    .bg-pt.bot::before { clip-path: polygon(0 100%, 100% 100%, 50% 12%); }
    .bg-pt.c0 { --tri: var(--p-red); } .bg-pt.c1 { --tri: var(--p-teal); }
    .bg-bar { background: var(--p-wood-d); box-shadow: inset 2px 0 0 var(--ill-ink), inset -2px 0 0 var(--ill-ink); justify-content: flex-end; }
    .bg-bar.bot { justify-content: flex-end; }
    .bg-mid-bar { grid-column: 7; grid-row: 2; background: var(--p-wood-d); box-shadow: inset 2px 0 0 var(--ill-ink), inset -2px 0 0 var(--ill-ink); display: grid; place-items: center; }
    .bg-off { background: color-mix(in srgb, var(--p-wood) 70%, var(--p-cream)); box-shadow: inset 2px 0 0 var(--ill-ink); gap: 1px; padding: 3px 0; }
    .bg-mid-off { grid-column: 14; grid-row: 2; background: color-mix(in srgb, var(--p-wood) 70%, var(--p-cream)); box-shadow: inset 2px 0 0 var(--ill-ink); }
    .bg-mid { grid-column: 1 / 7; grid-row: 2; display: flex; align-items: center; justify-content: center; gap: 6px; }
    .bg-mid.r { grid-column: 8 / 14; }
    .bg-ck { position: relative; z-index: 1; flex: none; width: 88%; aspect-ratio: 1; border-radius: 50%; pointer-events: none; display: grid; place-items: center; font-size: 11px; font-weight: 750; line-height: 1;
      box-shadow: inset 0 0 0 1.5px var(--ill-ink), inset 0 0 0 4px rgba(255, 255, 255, .14); }
    .bg-ck.p0 { background: var(--p-paper); color: var(--ill-ink); }
    .bg-ck.p1 { background: var(--p-navy); color: var(--p-paper); }
    .bg-ck::after { content: ""; position: absolute; inset: 26%; border-radius: 50%; border: 1.5px solid rgba(35, 31, 42, .16); }
    .bg-ck.p1::after { border-color: rgba(255, 255, 255, .16); }
    .bg-ck.fly { position: fixed; z-index: 50; width: auto; margin: 0; }
    .bg-slab { flex: none; width: 78%; height: 5.2%; border-radius: 2px; box-shadow: inset 0 0 0 1.2px var(--ill-ink); }
    .bg-slab.p0 { background: var(--p-paper); } .bg-slab.p1 { background: var(--p-navy); }
    .bg-pt.can .bg-ck:last-child, .bg-bar.can .bg-ck:last-child { box-shadow: inset 0 0 0 1.5px var(--ill-ink), 0 0 0 3px var(--p-yellow); }
    .bg-pt.sel .bg-ck:last-child, .bg-bar.sel .bg-ck:last-child { box-shadow: inset 0 0 0 1.5px var(--ill-ink), 0 0 0 3px var(--p-blue); transform: translateY(-2px); }
    .bg-pt.can, .bg-bar.can, .bg-pt.tg, .bg-off.tg { cursor: pointer; }
    .bg-pt.tg::after, .bg-off.tg::after { content: ""; position: absolute; left: 50%; top: 50%; width: 56%; aspect-ratio: 1; translate: -50% -50%; border-radius: 50%; background: var(--p-yellow); box-shadow: 0 0 0 2px var(--ill-ink); z-index: 3; animation: bg-pulse 1s ease-in-out infinite alternate; }
    .bg-pt.tg.hit::after { background: var(--p-orange); }
    .bg-pt.last::before { opacity: 1; filter: brightness(1.12); }
    .bg-pt:focus-visible, .bg-bar:focus-visible, .bg-off:focus-visible { box-shadow: inset 0 0 0 3px var(--p-blue); z-index: 4; }
    .bg-n { position: absolute; z-index: 2; font-size: 10px; font-weight: 700; color: var(--ill-ink); opacity: .55; pointer-events: none; }
    .bg-pt.top .bg-n { bottom: 1px; } .bg-pt.bot .bg-n { top: 1px; }
    .bg-die { position: relative; width: clamp(22px, 6.8vw, 34px); aspect-ratio: 1; display: grid; grid-template: repeat(3, 1fr) / repeat(3, 1fr); padding: 14%; border-radius: 22%; box-sizing: border-box;
      background: var(--p-paper); border: 2px solid var(--ill-ink); box-shadow: inset 0 -3px 0 rgba(35, 31, 42, .16), 0 2px 0 var(--ill-ink); }
    .bg-die.p1 { background: var(--p-navy); } .bg-die.p1 i { background: var(--p-paper); }
    .bg-die i { place-self: center; width: 78%; aspect-ratio: 1; border-radius: 50%; background: var(--ill-ink); visibility: hidden; }
    .bg-die i.on { visibility: visible; }
    .bg-die.used { opacity: .35; }
    .bg-die.roll { animation: bg-tumble calc(.5s / var(--bg-speed, 1)) cubic-bezier(.3, .7, .3, 1) both; }
    .bg-cube { width: clamp(20px, 6vw, 30px); aspect-ratio: 1; display: grid; place-items: center; border-radius: 5px; background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); font-weight: 800; font-size: 12px; transition: transform .3s var(--ease); }
    .bg-cube.me { transform: translateY(70%); } .bg-cube.them { transform: translateY(-70%); }
    .bg-cube.off { opacity: .45; }
    .bg-status { font-size: 14px; color: var(--muted); text-align: center; min-height: 20px; }
    .bg-status b { color: var(--ink); }
    .bg-pips { font-size: 12px; color: var(--muted); text-align: center; font-variant-numeric: tabular-nums; }
    .bg-tools { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; min-height: 40px; }
    .bg-tools .btn { min-width: 96px; }
    @keyframes bg-tumble { 0% { transform: translate(-40%, -60%) rotate(-240deg) scale(.7); } 55% { transform: translate(5%, 5%) rotate(20deg); } 80% { transform: rotate(-6deg); } 100% { transform: none; } }
    @keyframes bg-pulse { from { scale: .8; } to { scale: 1; } }
    @media (max-width: 420px) { .bg-frame { padding: 4px; } .bg-ck { font-size: 9px; } .bg-n { font-size: 8.5px; } .bg-tools .btn { min-width: 0; } }
    @media (prefers-reduced-motion: reduce) { .bg-die.roll, .bg-pt.tg::after, .bg-off.tg::after { animation: none; } }
    `,
    view: {
      mount(el, api) {
        const { h } = api.ctx;
        final = null;
        const board = h('div', { class: 'bg-board board', role: 'group', 'aria-label': T('Backgammon board', 'Backgammonbord') });
        const status = h('div', { class: 'bg-status', 'aria-live': 'polite' });
        const pipsEl = h('div', { class: 'bg-pips' });
        const toolsEl = h('div', { class: 'bg-tools' });
        el.appendChild(h('div', { class: 'bg-wrap' }, h('div', { class: 'bg-frame' }, board), status, toolsEl, pipsEl));

        let S = api.state, I = null, view = 0, pend = [], sel = null, busy = false, committed = false, dead = false, queue = Promise.resolve(), focusKey = null, autoT = null;
        const pts = {}, bars = [], offs = [];
        const midL = h('div', { class: 'bg-mid' }), midR = h('div', { class: 'bg-mid r' }), cubeEl = h('div', { class: 'bg-cube', 'aria-hidden': 'true' });
        api.ctx.cleanup(() => { dead = true; });

        /* ---------- layout: the seat `view` sits at the bottom, its home board bottom right ---------- */
        const place = (r) => (r <= 6 ? [3, 14 - r] : r <= 12 ? [3, 13 - r] : r <= 18 ? [1, r - 12] : [1, r - 11]);
        const absOf = (r, p) => (p === 0 ? r : 25 - r);
        function layout() {
          board.replaceChildren();
          for (let a = 1; a <= 24; a++) {
            const r = absOf(a, view), [row, col] = place(r);
            const b = h('button', { type: 'button', class: 'bg-pt ' + (row === 1 ? 'top' : 'bot') + ' c' + (a % 2), tabindex: '-1', style: { gridRow: String(row), gridColumn: String(col) }, dataset: { key: 'p' + a, row, col }, onclick: () => tap({ k: 'pt', a }) });
            b.num = h('span', { class: 'bg-n' }, String(r));
            pts[a] = b;
            board.appendChild(b);
          }
          [view, 1 - view].forEach((p, i) => {
            const row = i === 0 ? 3 : 1;
            bars[p] = h('button', { type: 'button', class: 'bg-bar ' + (row === 1 ? 'top' : 'bot'), tabindex: '-1', style: { gridRow: String(row), gridColumn: '7' }, dataset: { key: 'b' + p, row, col: 7 }, onclick: () => tap({ k: 'bar', p }) });
            offs[p] = h('button', { type: 'button', class: 'bg-off ' + (row === 1 ? 'top' : 'bot'), tabindex: '-1', style: { gridRow: String(row), gridColumn: '14' }, dataset: { key: 'o' + p, row, col: 14 }, onclick: () => tap({ k: 'off', p }) });
            board.append(bars[p], offs[p]);
          });
          board.append(midL, midR, h('div', { class: 'bg-mid-bar' }, cubeEl), h('div', { class: 'bg-mid-off' }));
          pts[absOf(1, view)].tabIndex = 0;
        }

        /* ---------- the position on screen ---------- */
        const names = () => (I ? I.players.map((p) => p.name) : [T('White', 'Wit'), T('Black', 'Zwart')]);
        const stackOf = (n, p) => {
          const kids = [];
          const show = Math.min(n, 5);
          for (let k = 0; k < show; k++) kids.push(h('span', { class: 'bg-ck p' + p }, k === show - 1 && n > 5 ? String(n) : ''));
          return kids;
        };
        function paintPos(pos, marks) {
          const nm = names();
          for (let a = 1; a <= 24; a++) {
            const v = pos.b[a - 1], p = v > 0 ? 0 : 1, n = Math.abs(v), el = pts[a];
            el.replaceChildren(el.num, ...stackOf(n, p));
            const r = absOf(a, view);
            el.setAttribute('aria-label', T('Point ', 'Punt ') + r + ': ' + (n ? n + ' ' + nm[p] : T('empty', 'leeg')) + (marks.tg.has('p' + a) ? T(', move here', ', zet hierheen') : marks.can.has('p' + a) ? T(', can move', ', kan zetten') : ''));
          }
          for (let p = 0; p < 2; p++) {
            bars[p].replaceChildren(...stackOf(pos.bar[p], p));
            bars[p].setAttribute('aria-label', T('Bar of ', 'Bar van ') + nm[p] + ': ' + pos.bar[p] + (marks.can.has('b' + p) ? T(', can move', ', kan zetten') : ''));
            offs[p].replaceChildren(...Array.from({ length: pos.off[p] }, () => h('span', { class: 'bg-slab p' + p })));
            offs[p].setAttribute('aria-label', T('Borne off by ', 'Uitgespeeld door ') + nm[p] + ': ' + pos.off[p] + (marks.tg.has('o' + p) ? T(', bear off here', ', hier uitspelen') : ''));
          }
          board.querySelectorAll('.can, .sel, .tg, .hit, .last').forEach((x) => x.classList.remove('can', 'sel', 'tg', 'hit', 'last'));
          const key = (k) => (k[0] === 'p' ? pts[+k.slice(1)] : k[0] === 'b' ? bars[+k.slice(1)] : offs[+k.slice(1)]);
          marks.can.forEach((k) => key(k).classList.add('can'));
          marks.tg.forEach((k) => key(k).classList.add('tg'));
          marks.hit.forEach((k) => key(k).classList.add('hit'));
          marks.last.forEach((k) => key(k).classList.add('last'));
          if (marks.sel) key(marks.sel).classList.add('sel');
          [...board.querySelectorAll('button')].forEach((b) => b.setAttribute('aria-disabled', b.classList.contains('can') || b.classList.contains('tg') ? 'false' : 'true'));
        }
        const dieEl = (v, p, used) => h('span', { class: 'bg-die p' + p + (used ? ' used' : ''), 'aria-hidden': 'true' }, Array.from({ length: 9 }, (_, i) => h('i', { class: PIPS[v].includes(i) ? 'on' : '' })));
        function paintDice(s, used, roll) {
          midL.replaceChildren(); midR.replaceChildren();
          let dice = s.dice, p = s.turn;
          const left = used ? used.slice() : [];
          const isUsed = (d) => { const k = left.indexOf(d); if (k >= 0) left.splice(k, 1); return k >= 0; };
          if (s.skip) { dice = s.skip.dice; p = s.skip.p; }
          if (s.open && s.phase === 'move') { // the opening roll: one die each, on each side
            const mine = s.open[view], theirs = s.open[1 - view];
            midR.append(dieEl(mine, view, isUsed(mine))); midL.append(dieEl(theirs, 1 - view, isUsed(theirs)));
          } else if (dice && dice.length) {
            const shown = dice[0] === dice[1] ? [dice[0], dice[0], dice[0], dice[0]] : dice.slice();
            const els = shown.map((d) => dieEl(d, p, isUsed(d) || !!s.skip));
            (p === view ? midR : midL).append(...els);
          }
          if (roll && !App.reducedMotion()) board.querySelectorAll('.bg-die').forEach((d, k) => { d.style.animationDelay = k * 40 + 'ms'; d.classList.add('roll'); });
          // the cube in the middle of the bar; it slides to the side of its owner
          cubeEl.textContent = s.cube > 1 ? String(s.cube) : '64';
          cubeEl.className = 'bg-cube' + (s.owner === -1 ? '' : s.owner === view ? ' me' : ' them') + (!s.cubeOn || s.crawford ? ' off' : '');
          cubeEl.style.visibility = s.cubeOn ? '' : 'hidden';
        }

        /* ---------- my turn: steps taken so far (pend) on top of the state ---------- */
        function turnNow() {
          const p = S.turn, { m, o } = toRel(S, p), tr = turnOf(m, o, S.dice);
          let dice = tr.dice;
          for (const [f, d] of pend) { doStep(m, o, f, d); dice = without(dice, d); }
          const steps = nextSteps(m, o, dice, tr.total - pend.length, tr);
          return { p, m, o, tr, dice, steps, done: pend.length === tr.total };
        }
        const canAct = () => I && I.myTurn && !busy && S.phase === 'move' && !I.over;
        const elOf = (r, p) => (r === 25 ? bars[p] : r === 0 ? offs[p] : pts[absOf(r, p)]);
        const keyOf = (r, p) => (r === 25 ? 'b' + p : r === 0 ? 'o' + p : 'p' + absOf(r, p));
        /** Destinations of the selected checker: [{ t, d }] (the lowest die for bearing off). */
        function destsOf(tn0, f) {
          const out = [];
          tn0.steps.filter((st) => st[0] === f).sort((a, b) => a[1] - b[1]).forEach(([, d]) => { const t = Math.max(0, f - d); if (!out.some((x) => x.t === t)) out.push({ t, d }); });
          return out;
        }
        function tap(c) {
          if (!canAct()) return;
          const tn0 = turnNow(), p = tn0.p;
          const r = c.k === 'pt' ? (p === 0 ? c.a : 25 - c.a) : c.k === 'bar' ? (c.p === p ? 25 : -1) : c.p === p ? 0 : -1;
          if (sel != null) {
            const hit = destsOf(tn0, sel).find((x) => x.t === r);
            if (hit) return step([sel, hit.d]);
            if (r === sel) { sel = null; return paint(); }
          }
          if (r >= 1 && tn0.steps.some((st) => st[0] === r)) {
            const ds = destsOf(tn0, r);
            if (ds.length === 1) return step([r, ds[0].d]);
            sel = r;
            focusKey = keyOf(ds[0].t, p);
            return paint();
          }
          sel = null;
          paint();
        }
        async function step(st) {
          const tn0 = turnNow();
          sel = null;
          busy = true;
          await fly(tn0.m, tn0.o, tn0.p, st, () => { pend.push(st); paint(true); });
          busy = false;
          api.ctx.sfx.tap();
          paint();
          const t1 = turnNow();
          if (t1.done) toolsEl.querySelector('.primary')?.focus();
          else if (t1.steps.length) focusKey = keyOf(t1.steps[0][0], t1.p);
        }
        function undoStep() {
          if (!canAct() || !pend.length) return;
          pend.pop(); sel = null; paint();
        }
        function confirm() {
          if (!canAct()) return;
          const tn0 = turnNow();
          if (!tn0.done) return;
          committed = true;
          if (!api.move({ t: 'm', s: pend.slice() })) committed = false;
        }
        const act = (m) => { if (I && I.myTurn && !busy) api.move(m); };

        /** Slides one checker for step st; `after` updates the position underneath (with the checker hidden on arrival). */
        function fly(m, o, p, st, after) {
          const [f, d] = st, t = Math.max(0, f - d);
          const src = elOf(f, p), from = src.querySelector('.bg-ck:last-child');
          const fr = from ? from.getBoundingClientRect() : src.getBoundingClientRect();
          after();
          const dst = elOf(t, p), to = t === 0 ? dst.lastElementChild : dst.querySelector('.bg-ck:last-child');
          if (!to || App.reducedMotion() || !fr.width) return Promise.resolve();
          const tr = to.getBoundingClientRect(), size = Math.min(fr.width, fr.height) || tr.width;
          const ghost = h('span', { class: 'bg-ck fly p' + p, style: { left: fr.left + 'px', top: fr.top + 'px', width: size + 'px', height: size + 'px' } });
          document.body.appendChild(ghost);
          to.style.visibility = 'hidden';
          const ms = 260 / api.ctx.tune('speed');
          const anim = ghost.animate([{ transform: 'none' }, { transform: `translate(${(tr.left - fr.left) / 2}px, ${(tr.top - fr.top) / 2 - 18}px) scale(1.12)`, offset: 0.5 }, { transform: `translate(${tr.left - fr.left}px, ${tr.top - fr.top}px)` }], { duration: ms, easing: 'ease-in-out' });
          return new Promise((res) => {
            const done = () => { ghost.remove(); to.style.visibility = ''; res(); };
            anim.onfinish = done; anim.oncancel = done;
            api.ctx.timeout(done, ms + 120);
          });
        }
        /** Plays the steps of someone else's move (the computer, a remote player, a replay) one by one. */
        async function animateMove(prev, steps) {
          const p = prev.turn, { m, o } = toRel(prev, p);
          paintPos(fromRel(m, o, p), marksEmpty());
          for (const st of steps) {
            if (dead) return;
            await fly(m, o, p, st, () => { doStep(m, o, st[0], st[1]); paintPos(fromRel(m, o, p), marksEmpty()); });
            api.ctx.sfx.tap();
          }
        }
        const marksEmpty = () => ({ can: new Set(), tg: new Set(), hit: new Set(), last: new Set(), sel: null });

        /* ---------- drawing everything ---------- */
        function paint(quiet) {
          const s = S, info = I, marks = marksEmpty();
          let pos = s, used = [];
          const mine = canAct() || (busy && info && info.myTurn && s.phase === 'move');
          if (mine && s.phase === 'move') {
            const tn0 = turnNow();
            pos = fromRel(tn0.m, tn0.o, tn0.p);
            used = pend.map((x) => x[1]);
            if (!busy) {
              if (sel != null) {
                marks.sel = keyOf(sel, tn0.p);
                destsOf(tn0, sel).forEach(({ t }) => { const k = keyOf(t, tn0.p); marks.tg.add(k); if (t > 0 && tn0.o[t] === 1) marks.hit.add(k); });
              } else tn0.steps.forEach(([f]) => marks.can.add(keyOf(f, tn0.p)));
            }
          } else if (info && info.last && info.last.t === 'm' && s.phase !== 'move') {
            const p = 1 - s.turn;
            if (s.phase === 'roll' || s.phase === 'take') info.last.s.forEach(([f, d]) => { const t = Math.max(0, f - d); if (t > 0) marks.last.add('p' + absOf(t, p)); });
          }
          paintPos(pos, marks);
          if (!quiet) { paintDice(s, used, false); tools(); text(); }
          const fk = focusKey && board.querySelector(`[data-key="${focusKey}"]`);
          if (fk) { board.querySelectorAll('[tabindex="0"]').forEach((b) => { b.tabIndex = -1; }); fk.tabIndex = 0; if (board.contains(document.activeElement)) fk.focus(); }
          if (!board.querySelector('[tabindex="0"]')) pts[absOf(1, view)].tabIndex = 0;
        }
        function tools() {
          const s = S, my = I && I.myTurn && !busy && !I.over, kids = [];
          if (my && s.phase === 'roll') {
            kids.push(h('button', { type: 'button', class: 'btn primary', onclick: () => act({ t: 'roll' }) }, T('Roll', 'Gooi')));
            if (canDouble(s)) kids.push(h('button', { type: 'button', class: 'btn', onclick: () => act({ t: 'double' }) }, T(`Double to ${s.cube * 2}`, `Verdubbel naar ${s.cube * 2}`)));
          } else if (my && s.phase === 'take') {
            kids.push(h('button', { type: 'button', class: 'btn primary', onclick: () => act({ t: 'take' }) }, T(`Accept (${s.cube * 2})`, `Aannemen (${s.cube * 2})`)));
            kids.push(h('button', { type: 'button', class: 'btn', onclick: () => act({ t: 'drop' }) }, T(`Pass (lose ${s.cube})`, `Passen (verlies ${s.cube})`)));
          } else if (my && s.phase === 'move') {
            const tn0 = turnNow();
            kids.push(h('button', { type: 'button', class: 'btn', disabled: !pend.length, onclick: undoStep }, T('Undo', 'Ongedaan')));
            kids.push(h('button', { type: 'button', class: 'btn' + (tn0.done ? ' primary' : ''), disabled: !tn0.done, onclick: confirm }, T('Done', 'Klaar')));
          }
          toolsEl.replaceChildren(...kids);
        }
        function text() {
          const s = S, nm = names(), res = I && I.result;
          const { m: m0 } = toRel(s, 0), { m: m1 } = toRel(s, 1);
          const pp = [pips(m0), pips(m1)];
          pipsEl.textContent = T('Pips', 'Pips') + ': ' + nm[view] + ' ' + pp[view] + ' · ' + nm[1 - view] + ' ' + pp[1 - view] + (s.match > 1 ? ' · ' + T(`match to ${s.match}`, `partij tot ${s.match}`) + (s.crawford ? T(' · no doubling this game', ' · dit spel geen verdubbeling') : '') : '');
          if (res) { status.replaceChildren(h('b', null, nm[res.winner]), T(' wins', ' wint') + (s.last ? T(' with ', ' met ') + KIND(s.last.kind) : '') + '.'); return; }
          const who = h('b', null, nm[s.turn]);
          if (s.phase === 'take') status.replaceChildren(h('b', null, nm[s.offer]), T(` doubles to ${s.cube * 2}. `, ` verdubbelt naar ${s.cube * 2}. `), who, T(': accept or pass?', ': aannemen of passen?'));
          else if (s.phase === 'roll') status.replaceChildren(...(s.skip ? [h('b', null, nm[s.skip.p]), T(` rolled ${s.skip.dice.join('–')} and can't move. `, ` gooide ${s.skip.dice.join('–')} en kan niet zetten. `)] : []), who, T(' to roll', ' moet gooien'));
          else if (s.open) status.replaceChildren(who, T(` starts with ${s.dice.join('–')}`, ` begint met ${s.dice.join('–')}`));
          else {
            const left = canAct() ? turnNow() : null;
            status.replaceChildren(who, T(` plays ${s.dice.join('–')}`, ` speelt ${s.dice.join('–')}`), left && !left.done ? T(` · ${left.tr.total - pend.length} to go`, ` · nog ${left.tr.total - pend.length}`) : '');
          }
        }

        /* ---------- keyboard: arrows over the board, Enter/Space picks ---------- */
        board.addEventListener('keydown', (e) => {
          const dir = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
          if (!dir) return;
          e.preventDefault();
          const cur = document.activeElement && document.activeElement.closest ? document.activeElement.closest('[data-key]') : null;
          let row = cur ? +cur.dataset.row : 3, col = cur ? +cur.dataset.col : 13;
          if (dir[0]) row = row === 1 ? 3 : 1; else col = Math.max(1, Math.min(14, col + dir[1]));
          const next = board.querySelector(`[data-row="${row}"][data-col="${col}"]`);
          if (next) { board.querySelectorAll('[tabindex="0"]').forEach((b) => { b.tabIndex = -1; }); next.tabIndex = 0; next.focus(); focusKey = next.dataset.key; }
        });
        api.ctx.keys((e) => {
          if (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter')) return;
          const k = e.key.toLowerCase();
          if (k === 'r' || (k === ' ' && S.phase === 'roll')) { if (I && I.myTurn && S.phase === 'roll') { e.preventDefault(); act({ t: 'roll' }); } }
          else if (k === 'd' && I && I.myTurn && canDouble(S)) { e.preventDefault(); act({ t: 'double' }); }
          else if (k === 'backspace' && pend.length) { e.preventDefault(); undoStep(); }
          else if (k === 'c') { e.preventDefault(); confirm(); }
        });

        async function draw(s, info) {
          if (dead) return;
          const prev = S, changed = s !== prev;
          S = s; I = info;
          if (info.over) final = { s, info };
          const nv = mySeat(info) === 1 ? 1 : 0;
          if (nv !== view || !board.childElementCount) { view = nv; layout(); }
          if (autoT) { clearTimeout(autoT); autoT = null; }
          const L = info.last;
          if (changed) { pend = []; sel = null; }
          if (changed && L && L.t === 'm' && !committed && prev && prev.phase === 'move') {
            busy = true;
            paintDice(prev, [], false);
            await animateMove(prev, L.s);
            busy = false;
            if (dead) return;
          }
          committed = false;
          if (changed && s.last && (!prev.last || prev.last.game !== s.last.game) && !info.over) {
            const nm = names();
            api.ctx.toast(nm[s.last.w] + T(' wins ', ' wint ') + KIND(s.last.kind) + ' (' + T(s.last.pts === 1 ? '1 point' : s.last.pts + ' points', s.last.pts === 1 ? '1 punt' : s.last.pts + ' punten') + ')');
          }
          if (changed && L && L.t === 'double') api.ctx.sfx.tap();
          paint();
          if (changed && L && (L.t === 'roll' || (s.open && s.game !== prev.game))) paintDice(s, [], true);
          // a turn with only one way to play is played for you
          if (I.myTurn && S.phase === 'move' && !I.replay) {
            const tn0 = turnNow();
            const { list } = finals(toRel(S, S.turn).m, toRel(S, S.turn).o, S.dice);
            if (list.length === 1 && tn0.tr.total > 0) {
              const only = list[0].s, at = S;
              autoT = setTimeout(() => { autoT = null; if (S === at && !busy && !pend.length && !dead) { api.ctx.toast(T('Only one way to play: moved for you', 'Maar één manier om te spelen: voor je gezet')); api.move({ t: 'm', s: only }); } }, 900 / api.ctx.tune('speed'));
            }
          }
        }
        api.ctx.cleanup(() => { if (autoT) clearTimeout(autoT); });
        return {
          render(s, info) {
            queue = queue.then(() => draw(s, info)).catch((e) => console.error(e));
          },
        };
      },
    },
  });

  game.rules = Object.assign(rules, { toRel, fromRel, finals, evalPos, die, pips }); // for tests and tools

  /* Pass extra facts to the game on finish (levels and achievements read them as data). */
  const mount0 = game.mount;
  game.mount = function (root, ctx) {
    const c = Object.create(ctx);
    c.finish = (o) => ctx.finish(Object.assign({}, o, { data: Object.assign({}, o && o.data, collect()) }));
    return mount0.call(this, root, c);
  };
})(window.App);
