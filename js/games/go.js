/* Go: the ancient board game of surrounding territory, on 9×9, 13×13 or 19×19.
   Full rules: liberties and captures, no suicide, ko (simple, or positional superko as an option), passing, two
   passes end the game, then both players mark the dead stones and agree; area scoring (stones + surrounded empty
   points) with komi; handicap stones as an option.

   State (plain JSON): { n, b (board string, '0' empty, '1' black, '2' white, row by row from the top), turn (0 black,
   1 white), ko (-1 or the point that may not be retaken), pass (passes in a row), cap ([black, white] prisoners),
   komi, hc, kr ('simple' | 'super'), hist (board hashes, superko only), ph ('play' | 'mark' | 'end'), dead (marked
   dead groups: the lowest point of each), acc (agreements in a row), res (seat that resigned), mv, tn }.
   Moves: a point index (r * n + c), -1 pass, -2 resign; while marking { dead: [...] }, { ok: 1 }, { resume: 1 }.

   The computer is a small Monte-Carlo tree search (UCT with RAVE, light playouts that capture and escape atari) that
   thinks in time slices of a few milliseconds, so the page never freezes. Levels 1–12 are hand-made puzzles. */
(function (App) {
  'use strict';
  const T = App.T;
  const LETTERS = 'ABCDEFGHJKLMNOPQRST';
  const now = () => performance.now();

  /* ---------- pure rules on board arrays (0 empty, 1 black, 2 white) ---------- */
  const NB = {};
  function nbs(n) {
    if (NB[n]) return NB[n];
    const out = [];
    for (let i = 0; i < n * n; i++) {
      const r = (i / n) | 0, c = i % n, a = [];
      if (r > 0) a.push(i - n);
      if (r < n - 1) a.push(i + n);
      if (c > 0) a.push(i - 1);
      if (c < n - 1) a.push(i + 1);
      out.push(a);
    }
    return (NB[n] = out);
  }
  const toArr = (s) => { const a = new Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) - 48; return a; };
  const toStr = (a) => a.join('');
  /** The group at i: its stones and its liberties. */
  function group(b, n, i) {
    const col = b[i], N = nbs(n), seen = new Set([i]), st = [i], stones = [], libs = new Set();
    while (st.length) {
      const p = st.pop();
      stones.push(p);
      for (const q of N[p]) {
        if (b[q] === 0) libs.add(q);
        else if (b[q] === col && !seen.has(q)) { seen.add(q); st.push(q); }
      }
    }
    return { stones, libs };
  }
  /** Colour c plays at i (b is not changed): the new board and the captured points, or null (occupied or suicide). */
  function place(b, n, i, c) {
    if (b[i] !== 0) return null;
    const nb = b.slice(), o = 3 - c;
    nb[i] = c;
    let caps = [];
    for (const q of nbs(n)[i]) {
      if (nb[q] !== o) continue;
      const g = group(nb, n, q);
      if (!g.libs.size) { for (const p of g.stones) nb[p] = 0; caps = caps.concat(g.stones); }
    }
    if (!group(nb, n, i).libs.size) return null;
    return { b: nb, caps };
  }
  /** 32-bit FNV-1a hash of a board, for positional superko. */
  function hash(a) {
    let x = 0x811c9dc5;
    for (let i = 0; i < a.length; i++) { x ^= a[i] + 1; x = Math.imul(x, 16777619); }
    return x >>> 0;
  }
  /** Handicap points for k stones on an n×n board, in the traditional order. */
  function hcPoints(n, k) {
    const e = n < 13 ? 2 : 3, m = (n - 1) / 2, f = n - 1 - e, P = (r, c) => r * n + c;
    const corners = [P(e, f), P(f, e), P(f, f), P(e, e)], sides = [P(m, e), P(m, f), P(e, m), P(f, m)], mid = P(m, m);
    if (k <= 4) return corners.slice(0, k);
    if (k === 5) return corners.concat(mid);
    if (k === 6) return corners.concat(sides.slice(0, 2));
    if (k === 7) return corners.concat(sides.slice(0, 2), mid);
    if (k === 8) return corners.concat(sides);
    return corners.concat(sides, mid);
  }
  /** Star points to draw. */
  function stars(n) { return n === 9 ? hcPoints(9, 5) : n === 13 ? hcPoints(13, 5) : hcPoints(n, 9); }

  function placeOk(s, i) {
    if (i === s.ko) return false;
    const r = place(toArr(s.b), s.n, i, s.turn + 1);
    if (!r) return false;
    return !(s.kr === 'super' && s.hist && s.hist.includes(hash(r.b)));
  }
  /** Why a point can't be played (for the player), or ''. */
  function whyNot(s, i) {
    const a = toArr(s.b);
    if (a[i]) return T('That point is taken.', 'Dat punt is bezet.');
    if (i === s.ko) return T('Ko: you may not retake straight away. Play elsewhere first.', 'Ko: je mag niet meteen terugslaan. Speel eerst ergens anders.');
    const r = place(a, s.n, i, s.turn + 1);
    if (!r) return T('Suicide is not allowed: that stone would have no liberties.', 'Zelfmoord mag niet: die steen zou geen vrijheden hebben.');
    if (s.kr === 'super' && s.hist && s.hist.includes(hash(r.b))) return T('Superko: that would repeat an earlier position.', 'Superko: dan herhaal je een eerdere stelling.');
    return '';
  }
  function deadOk(s, list) {
    if (!Array.isArray(list) || list.length > 200) return false;
    const a = toArr(s.b);
    for (let k = 0; k < list.length; k++) {
      const p = list[k];
      if (!Number.isInteger(p) || p < 0 || p >= a.length || !a[p] || (k && list[k - 1] >= p)) return false;
      if (Math.min(...group(a, s.n, p).stones) !== p) return false;
    }
    return true;
  }
  /** Area scoring: stones plus empty regions that touch only one colour, after taking the dead stones off. */
  function areaScore(s, deadList) {
    const n = s.n, a = toArr(s.b), dead = deadList || s.dead || [];
    const deadPts = new Set();
    for (const p of dead) if (a[p]) for (const q of group(a, n, p).stones) deadPts.add(q);
    const prisoners = [0, 0];
    for (const p of deadPts) { prisoners[2 - a[p]]++; a[p] = 0; }
    const own = new Array(n * n).fill(0), N = nbs(n), seen = new Uint8Array(n * n);
    let B = 0, W = 0;
    for (let i = 0; i < n * n; i++) {
      if (a[i]) { own[i] = a[i]; if (a[i] === 1) B++; else W++; continue; }
      if (seen[i]) continue;
      const region = [], st = [i];
      let touch = 0;
      seen[i] = 1;
      while (st.length) {
        const p = st.pop();
        region.push(p);
        for (const q of N[p]) {
          if (a[q]) touch |= a[q];
          else if (!seen[q]) { seen[q] = 1; st.push(q); }
        }
      }
      if (touch === 1 || touch === 2) { for (const p of region) own[p] = touch; if (touch === 1) B += region.length; else W += region.length; }
    }
    return { b: B, w: W + s.komi, own, deadPts, prisoners };
  }

  /* ---------- Sandbox values (tune): copied into the state, the rules stay pure ---------- */
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  const TUNE = [
    { key: 'think', name: T('Thinking time', 'Bedenktijd'), desc: T('How long the computer may think about a move.', 'Hoe lang de computer over een zet mag nadenken.'), min: 0.25, max: 2, step: 0.05, def: 1, restart: true, fmt: pct(1) },
    { key: 'err', name: T('Computer mistakes', 'Fouten van de computer'), desc: T('How often the computer plays a careless move. Above 100% even the hard computer slips up.', 'Hoe vaak de computer een slordige zet doet. Boven 100% vergist zelfs de moeilijke computer zich.'), min: 0, max: 3, step: 0.1, def: 1, restart: true, fmt: pct(1) },
  ];
  const TD = Object.fromEntries(TUNE.map((t) => [t.key, t.def]));
  const tn = (s, k) => (s && s.tn && s.tn[k] != null ? s.tn[k] : TD[k]);
  const tuneOf = (o) => Object.fromEntries(TUNE.map((t) => [t.key, Number.isFinite(o && o.tune && o.tune[t.key]) ? o.tune[t.key] : t.def]));

  const rules = {
    setup(rng, o) {
      const n = [9, 13, 19].includes(+(o && o.size)) ? +o.size : 9;
      const hc = [2, 3, 4, 5, 9].includes(+(o && o.hc)) ? +o.hc : 0;
      const komi = hc ? 0.5 : [0.5, 5.5, 6.5, 7.5].includes(+(o && o.komi)) ? +o.komi : 6.5;
      const a = new Array(n * n).fill(0);
      if (hc) for (const p of hcPoints(n, hc)) a[p] = 1;
      const kr = o && o.ko === 'super' ? 'super' : 'simple';
      const s = { n, b: toStr(a), turn: hc ? 1 : 0, ko: -1, pass: 0, cap: [0, 0], komi, hc, kr, ph: 'play', dead: [], acc: 0, res: null, mv: 0, tn: tuneOf(o) };
      if (kr === 'super') s.hist = [hash(a)];
      return s;
    },
    moves(s) {
      if (rules.result(s)) return [];
      if (s.ph === 'mark') return [{ ok: 1 }, { resume: 1 }, { dead: [] }];
      const out = [];
      for (let i = 0; i < s.n * s.n; i++) if (s.b.charCodeAt(i) === 48 && placeOk(s, i)) out.push(i);
      out.push(-1, -2);
      return out;
    },
    valid(s, m) {
      if (s.res != null || s.ph === 'end') return false;
      if (s.ph === 'mark') {
        if (!m || typeof m !== 'object' || Object.keys(m).length !== 1) return false;
        if (m.ok === 1 || m.resume === 1) return true;
        return deadOk(s, m.dead);
      }
      if (m === -1 || m === -2) return true;
      return Number.isInteger(m) && m >= 0 && m < s.n * s.n && placeOk(s, m);
    },
    apply(s0, m) {
      const s = Object.assign({}, s0, { cap: s0.cap.slice() }), me = s.turn;
      if (s.ph === 'mark') {
        if (m.dead) { s.dead = m.dead.slice(); s.acc = 0; }
        else if (m.ok) { s.acc = (s.acc || 0) + 1; if (s.acc >= 2) s.ph = 'end'; else s.turn = 1 - me; }
        else if (m.resume) { s.ph = 'play'; s.dead = []; s.acc = 0; s.pass = 0; s.ko = -1; s.turn = 1 - me; }
        return s;
      }
      if (m === -2) { s.res = me; return s; }
      s.mv++;
      if (m === -1) {
        s.pass++; s.ko = -1; s.turn = 1 - me;
        if (s.pass >= 2) { s.ph = 'mark'; s.dead = []; s.acc = 0; }
        return s;
      }
      const r = place(toArr(s.b), s.n, m, me + 1);
      s.b = toStr(r.b);
      s.cap[me] += r.caps.length;
      s.pass = 0; s.ko = -1;
      if (r.caps.length === 1) { const g = group(r.b, s.n, m); if (g.stones.length === 1 && g.libs.size === 1) s.ko = r.caps[0]; }
      if (s.kr === 'super') s.hist = (s0.hist || []).concat(hash(r.b));
      s.turn = 1 - me;
      return s;
    },
    result(s) {
      if (s.res != null) return { winner: 1 - s.res, resigned: s.res };
      if (s.ph !== 'end') return null;
      const sc = areaScore(s);
      return { winner: sc.b > sc.w ? 0 : sc.w > sc.b ? 1 : -1 };
    },
    score: (s, i) => s.cap[i],
    ai: (s, level, rng, ctl) => aiMove(s, level, rng, ctl),
  };

  /* ---------- fast board for playouts: a border of 3s, groups as rings with pseudo-liberties ---------- */
  function Fast(n) {
    const W = n + 2, A = W * W;
    this.n = n; this.W = W; this.A = A;
    this.c = new Uint8Array(A); this.root = new Int16Array(A); this.nx = new Int16Array(A); this.lib = new Int16Array(A); this.sz = new Int16Array(A);
    this.emp = new Int16Array(n * n); this.at = new Int16Array(A); this.ne = 0; this.ko = 0;
    this.mk = new Int32Array(A); this.mk2 = new Int32Array(A); this.st = 1; this.st2 = 1; this.lastLib = 0; this.seed = 2463534242;
    this.D = [-W, 1, W, -1]; this.DG = [-W - 1, -W + 1, W - 1, W + 1];
  }
  Fast.prototype = {
    pt(i) { return (((i / this.n) | 0) + 1) * this.W + (i % this.n) + 1; },
    ix(p) { return (((p / this.W) | 0) - 1) * this.n + (p % this.W) - 1; },
    load(a, ko) {
      const { n, W } = this;
      this.c.fill(3); this.ne = 0;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const p = (r + 1) * W + c + 1; this.c[p] = 0; this.emp[this.ne] = p; this.at[p] = this.ne++; }
      for (let i = 0; i < a.length; i++) if (a[i]) this.place(this.pt(i), a[i]);
      this.ko = ko >= 0 ? this.pt(ko) : 0;
      return this;
    },
    copy(o) {
      this.c.set(o.c); this.root.set(o.root); this.nx.set(o.nx); this.lib.set(o.lib); this.sz.set(o.sz);
      this.emp.set(o.emp); this.at.set(o.at); this.ne = o.ne; this.ko = o.ko;
    },
    rnd(k) { let x = this.seed; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.seed = x >>> 0 || 1; return this.seed % k; },
    remEmpty(p) { const k = this.at[p], last = this.emp[--this.ne]; this.emp[k] = last; this.at[last] = k; },
    addEmpty(p) { this.emp[this.ne] = p; this.at[p] = this.ne++; },
    place(p, col) {
      const { c, root, nx, lib, sz, D } = this;
      this.remEmpty(p);
      c[p] = col; root[p] = p; nx[p] = p; sz[p] = 1; lib[p] = 0;
      for (let k = 0; k < 4; k++) if (c[p + D[k]] === 0) lib[p]++;
      const opp = 3 - col;
      let capd = 0, capAt = 0;
      for (let k = 0; k < 4; k++) {
        const q = p + D[k], v = c[q];
        if (v === col) { const r = root[q]; lib[r]--; if (r !== root[p]) this.merge(root[p], r); }
        else if (v === opp) { const r = root[q]; lib[r]--; if (lib[r] === 0) { capd += sz[r]; capAt = q; this.remove(r); } }
      }
      const rp = root[p];
      this.ko = capd === 1 && sz[rp] === 1 && lib[rp] === 1 ? capAt : 0;
    },
    merge(a, b) {
      const { root, nx, sz, lib } = this;
      if (sz[a] < sz[b]) { const t = a; a = b; b = t; }
      let s = b;
      do { root[s] = a; s = nx[s]; } while (s !== b);
      const t = nx[a]; nx[a] = nx[b]; nx[b] = t;
      sz[a] += sz[b]; lib[a] += lib[b];
    },
    remove(r) {
      const { c, nx, lib, root, D } = this;
      let s = r;
      do { c[s] = 0; this.addEmpty(s); s = nx[s]; } while (s !== r);
      s = r;
      do { for (let k = 0; k < 4; k++) { const v = c[s + D[k]]; if (v === 1 || v === 2) lib[root[s + D[k]]]++; } s = nx[s]; } while (s !== r);
    },
    legal(p, col) {
      const { c, root, lib, D } = this;
      if (c[p] !== 0 || p === this.ko) return false;
      for (let k = 0; k < 4; k++) if (c[p + D[k]] === 0) return true;
      for (let k = 0; k < 4; k++) {
        const v = c[p + D[k]];
        if (v === 3) continue;
        const r = root[p + D[k]];
        let cnt = 0;
        for (let j = 0; j < 4; j++) if (c[p + D[j]] === v && root[p + D[j]] === r) cnt++;
        if (v === col ? lib[r] > cnt : lib[r] === cnt) return true;
      }
      return false;
    },
    eye(p, col) {
      const { c, D, DG } = this;
      for (let k = 0; k < 4; k++) { const v = c[p + D[k]]; if (v !== col && v !== 3) return false; }
      let bad = 0, edge = 0;
      for (let k = 0; k < 4; k++) { const v = c[p + DG[k]]; if (v === 3) edge = 1; else if (v === 3 - col) bad++; }
      return edge ? bad === 0 : bad <= 1;
    },
    /** Real liberties of group r, counting up to max; the last one found is in lastLib. */
    realLibs(r, max) {
      const { c, nx, D, mk2 } = this, st = ++this.st2;
      let s = r, k = 0;
      do {
        for (let d = 0; d < 4; d++) { const q = s + D[d]; if (c[q] === 0 && mk2[q] !== st) { mk2[q] = st; this.lastLib = q; if (++k >= max) return k; } }
        s = nx[s];
      } while (s !== r);
      return k;
    },
    /** Would playing p leave the new group with one liberty (and capture nothing)? 0 no, 1 a single stone, 2 a group. */
    selfAtari(p, col) {
      const { c, root, nx, sz, D, mk } = this, st = ++this.st;
      mk[p] = st;
      let libs = 0, stones = 1;
      for (let k = 0; k < 4; k++) {
        const q = p + D[k], v = c[q];
        if (v === 0) { if (mk[q] !== st) { mk[q] = st; libs++; } }
        else if (v === 3 - col) { if (this.realLibs(root[q], 2) === 1) return 0; }
        else if (v === col) {
          const g = root[q];
          stones += sz[g];
          let s = g;
          do { for (let d = 0; d < 4; d++) { const e = s + D[d]; if (c[e] === 0 && mk[e] !== st) { mk[e] = st; libs++; } } s = nx[s]; } while (s !== g);
        }
        if (libs > 1) return 0;
      }
      return libs <= 1 ? (stones > 1 ? 2 : 1) : 0;
    },
    /** Playout policy: capture a group the last move left in atari, save your own, else a random move that does not
        fill your own eye. 0 = pass. */
    policy(col, last) {
      const { c, root, lib, D } = this;
      if (last > 0) {
        for (let k = -1; k < 4; k++) {
          const q = k < 0 ? last : last + D[k], v = c[q];
          if (v !== 1 && v !== 2) continue;
          const r = root[q];
          if (lib[r] > 4 || this.realLibs(r, 2) !== 1) continue;
          const p = this.lastLib;
          if (v === 3 - col) { if (this.legal(p, col)) return p; }
          else if (this.legal(p, col) && !this.selfAtari(p, col)) return p;
        }
      }
      const ne = this.ne;
      if (!ne) return 0;
      for (let t = 0; t < 6; t++) { const p = this.emp[this.rnd(ne)]; if (this.legal(p, col) && !this.eye(p, col) && this.selfAtari(p, col) !== 2) return p; }
      const start = this.rnd(ne);
      for (let k = 0; k < ne; k++) { const p = this.emp[(start + k) % ne]; if (this.legal(p, col) && !this.eye(p, col)) return p; }
      return 0;
    },
    /** Area winner (1 black, 2 white) of a played-out board; adds each point's owner to own (black +1, white -1). */
    finish(komi, own) {
      const { n, W, c, D } = this;
      let sc = -komi;
      for (let r = 0; r < n; r++) for (let x = 0; x < n; x++) {
        const p = (r + 1) * W + x + 1;
        let v = c[p];
        if (!v) { let m = 0; for (let k = 0; k < 4; k++) { const u = c[p + D[k]]; if (u === 1 || u === 2) m |= u; } v = m === 1 || m === 2 ? m : 0; }
        if (v === 1) { sc++; if (own) own[r * n + x]++; } else if (v === 2) { sc--; if (own) own[r * n + x]--; }
      }
      return sc > 0 ? 1 : 2;
    },
    /** Candidate moves with priors (virtual visits and wins from simple Go knowledge). */
    gen(col, early) {
      const { c, root, lib, sz, D, W, n } = this, out = [];
      for (let k = 0; k < this.ne; k++) {
        const p = this.emp[k];
        if (!this.legal(p, col) || this.eye(p, col)) continue;
        let w = 5;
        for (let d = 0; d < 4; d++) {
          const q = p + D[d], v = c[q];
          if (v !== 1 && v !== 2) continue;
          const g = root[q];
          if (lib[g] > 4 || this.realLibs(g, 2) !== 1) continue;
          w += v === col ? 3 : 4 + Math.min(4, sz[g]);
        }
        const sa = this.selfAtari(p, col);
        if (sa) w -= sa === 2 ? 4 : 1.5;
        const r = ((p / W) | 0) - 1, x = (p % W) - 1, line = Math.min(r, x, n - 1 - r, n - 1 - x);
        if (line === 0) w -= 2;
        else if (early && line === 1) w -= 1;
        else if (early && (line === 2 || line === 3)) w += 1;
        out.push({ m: p, n: 10, w: Math.max(0.5, Math.min(9.5, w)), rn: 0, rw: 0, v: 0, kids: null });
      }
      return out;
    },
  };

  /* yield to the browser between slices (a message is faster than setTimeout's 4 ms clamp) */
  const yieldNow = (() => {
    if (typeof MessageChannel === 'undefined') return (fn) => setTimeout(fn, 0);
    const ch = new MessageChannel(), q = [];
    ch.port1.onmessage = () => { const f = q.shift(); if (f) f(); };
    return (fn) => { q.push(fn); ch.port2.postMessage(0); };
  })();

  /** Monte-Carlo tree search from position s for the player to move. Resolves to { best (point or -1), wr, own
      (black ownership per point, -1..1), n (playouts) }, or null when cancelled. budget in ms, maxP playouts. */
  function think(s, budget, maxP, seed, ctl, treeless) {
    const n = s.n, col = s.turn + 1, rootB = new Fast(n).load(toArr(s.b), s.ko), b = new Fast(n);
    rootB.seed = seed >>> 0 || 7;
    const early = s.mv < (n * n) / 5;
    const root = { m: 0, n: 0, w: 0, rn: 0, rw: 0, v: 0, kids: treeless ? [] : rootB.gen(col, early) };
    if (!treeless && s.kr === 'super') root.kids = root.kids.filter((k) => placeOk(s, rootB.ix(k.m)));
    const own = new Float32Array(n * n), first = new Uint8Array(rootB.A), path = [], maxMoves = n * n * 3;
    let played = 0;
    const SQ = 0.2;
    function select(node) {
      let best = null, bv = -1e9;
      const lg = Math.log(node.v + 2);
      for (const k of node.kids) {
        const beta = k.rn / (k.rn + k.n + k.rn * k.n / 1200);
        const v = (1 - beta) * (k.w / k.n) + beta * (k.rn ? k.rw / k.rn : 0) + SQ * Math.sqrt(lg / (k.v + 1));
        if (v > bv) { bv = v; best = k; }
      }
      return best;
    }
    function iterate() {
      b.copy(rootB);
      b.seed = rootB.seed; rootB.seed = (rootB.seed * 1103515245 + 12345) >>> 0 || 3;
      first.fill(0);
      path.length = 0; path.push(root);
      let node = root, c = col, last = 0;
      while (node.kids && node.kids.length) {
        const k = select(node);
        b.place(k.m, c);
        if (!first[k.m]) first[k.m] = c;
        last = k.m; path.push(k); node = k; c = 3 - c;
        if (!node.kids) { if (node.v >= 1) node.kids = b.gen(c, early); break; }
      }
      let passes = 0, moves = 0;
      while (passes < 2 && moves < maxMoves) {
        const p = b.policy(c, last);
        if (p) { b.place(p, c); if (!first[p]) first[p] = c; passes = 0; } else passes++;
        last = p; c = 3 - c; moves++;
      }
      const win = b.finish(s.komi, own);
      for (let d = 0; d < path.length; d++) {
        const nd = path[d], mover = d % 2 ? col : 3 - col, toMove = 3 - mover;
        nd.n++; nd.v++;
        if (win === mover) nd.w++;
        if (nd.kids) for (const k of nd.kids) if (first[k.m] === toMove) { k.rn++; if (win === toMove) k.rw++; }
      }
      played++;
    }
    return new Promise((resolve) => {
      const t0 = now();
      const done = () => {
        let best = null;
        for (const k of root.kids) if (!best || k.v > best.v) best = k;
        for (let i = 0; i < own.length; i++) own[i] /= Math.max(1, played);
        const ranked = root.kids.filter((k) => k.v > 0).sort((x, y) => y.v - x.v).map((k) => ({ p: rootB.ix(k.m), v: k.v, wr: k.w / k.n }));
        resolve({ best: best ? rootB.ix(best.m) : -1, wr: best ? best.w / best.n : 0, own, n: played, ranked });
      };
      const slice = () => {
        if (ctl && ctl.cancelled) return resolve(null);
        const end = Math.min(now() + 10, t0 + budget);
        do iterate(); while (now() < end && played < maxP);
        if (now() >= t0 + budget || played >= maxP) done(); else yieldNow(slice);
      };
      slice();
    });
  }

  /* ---------- dead stones and the computer ---------- */
  /** Groups whose stones the playouts mostly give to the other colour: the lowest point of each, sorted. */
  function deadFromOwn(a, n, own) {
    const seen = new Uint8Array(n * n), out = [];
    for (let i = 0; i < n * n; i++) {
      if (!a[i] || seen[i]) continue;
      const g = group(a, n, i);
      let sum = 0;
      for (const p of g.stones) { seen[p] = 1; sum += own[p]; }
      const avg = sum / g.stones.length;
      if ((a[i] === 1 ? avg : -avg) < -0.3) out.push(Math.min(...g.stones));
    }
    return out.sort((x, y) => x - y);
  }
  const estCache = new Map();
  /** The computer's estimate of the dead groups (cached per position, so it never changes its mind about one). */
  async function deadEstimate(s, ctl, ms) {
    const key = s.n + ':' + s.b + ':' + s.komi;
    if (estCache.has(key)) return estCache.get(key);
    const r = await think(Object.assign({}, s, { turn: s.turn }), ms || 600, 6000, App.hash(key), ctl, true);
    if (!r) return null;
    const est = deadFromOwn(toArr(s.b), s.n, r.own);
    if (estCache.size > 40) estCache.clear();
    estCache.set(key, est);
    return est;
  }
  /** Score from seat me's point of view (own area minus the other's, komi included) with these dead groups. */
  const scoreFor = (s, dead, me) => { const sc = areaScore(s, dead); return me === 0 ? sc.b - sc.w : sc.w - sc.b; };

  const BUDGET = [180, 750, 1800];
  async function aiMove(s, level, rng, ctl) {
    level = level == null ? 1 : level;
    const me = s.turn;
    if (s.ph === 'mark') {
      const est = await deadEstimate(s, ctl);
      if (!est) return null;
      if (JSON.stringify(est) === JSON.stringify(s.dead)) return { ok: 1 };
      // the other player's marking is fine when it gives the computer at least as much as its own estimate
      if (s.acc > 0 && scoreFor(s, s.dead, me) >= scoreFor(s, est, me)) return { ok: 1 };
      return { dead: est };
    }
    const n = s.n, e = tn(s, 'err'), th = tn(s, 'think');
    const budget = BUDGET[level] * th * (n === 19 ? 1.4 : n === 13 ? 1.2 : 1);
    const r = await think(s, budget, level === 0 ? 900 : 60000, rng.int(2147483647), ctl);
    if (!r) return null;
    if (r.best < 0) return -1;
    // the opponent passed and the computer wins as things stand: pass too
    if (s.pass === 1) {
      const est = deadFromOwn(toArr(s.b), n, r.own);
      if (scoreFor(s, est, me) > 0) return -1;
    }
    // nothing worth fighting for: the best move lies in settled ground
    const sign = me === 0 ? 1 : -1;
    if (s.mv > n && Math.abs(r.own[r.best]) > 0.85 && r.own[r.best] * sign > 0 && r.wr > 0.45) return -1;
    if (level > 0 && r.wr < 0.04 && r.n >= 400 && s.mv > (n * n) / 3) return -2;
    const careless = level === 0 ? 0.12 * e : e > 1 ? (e - 1) / 6 : 0;
    if (rng.chance(Math.min(0.9, careless)) && r.ranked.length > 1) return rng.pick(r.ranked.slice(0, Math.min(r.ranked.length, level === 0 ? 8 : 4))).p;
    if (level === 0 && r.ranked.length > 1) return rng.pick(r.ranked.slice(0, Math.min(3, r.ranked.length))).p;
    return r.best;
  }

  /* ---------- puzzles: a small tactical reader for 'capture in k' ---------- */
  /** Can the attacker (colour A) capture the stone at tgt within d of their own moves? */
  function attack(b, n, tgt, d, A) {
    if (b[tgt] !== 3 - A) return true;
    const g = group(b, n, tgt);
    if (g.libs.size > d) return false;
    const cand = new Set(g.libs);
    if (d > 1) for (const l of g.libs) for (const q of nbs(n)[l]) if (b[q] === 0) cand.add(q);
    for (const m of cand) {
      const r = place(b, n, m, A);
      if (!r) continue;
      if (r.b[tgt] !== 3 - A) return true;
      if (d > 1 && defendAll(r.b, n, tgt, d - 1, A)) return true;
    }
    return false;
  }
  /** Defender's replies: the target's liberties, capturing attacker stones next to it, or passing. */
  function replies(b, n, tgt, A) {
    const g = group(b, n, tgt), out = [...g.libs], seen = new Set();
    for (const p of g.stones) for (const q of nbs(n)[p]) {
      if (b[q] !== A || seen.has(q)) continue;
      const ag = group(b, n, q);
      ag.stones.forEach((x) => seen.add(x));
      if (ag.libs.size === 1) out.push(...ag.libs);
    }
    return [...new Set(out)].concat(-1);
  }
  /** Does the attacker still capture, whatever the defender replies? */
  function defendAll(b, n, tgt, d, A) {
    for (const m of replies(b, n, tgt, A)) {
      const b2 = m < 0 ? b : place(b, n, m, 3 - A);
      if (!b2) continue;
      if (!attack(m < 0 ? b2 : b2.b, n, tgt, d, A)) return false;
    }
    return true;
  }
  /** Puzzles on 9×9, black to play. cap: capture the marked stones (at tgt) within k black moves (checked by the
      reader). vital: one right point (answers) kills or saves the group. */
  const PZ = [
    { k: 'cap', d: 1, tgt: [3, 3], rows: ['.........', '.........', '...X.....', '..XO.....', '...X.....', '.........', '.........', '.........', '.........'] },
    { k: 'cap', d: 1, tgt: [0, 3], rows: ['..XOOX...', '...X.....', '.........', '.........', '.........', '.........', '.........', '.........', '.........'] },
    { k: 'cap', d: 2, tgt: [8, 4], rows: ['.........', '.........', '.........', '.........', '.........', '.........', '.........', '.....X...', '...XO....'] },
    { k: 'cap', d: 2, tgt: [7, 4], rows: ['.........', '.........', '.........', '.........', '.........', '.........', '...XX....', '..XOO....', '...X.....'] },
    { k: 'cap', d: 3, tgt: [7, 1], rows: ['.........', '.........', '.........', '.........', '.........', '.........', '.X.......', 'XO.......', '.........'] },
    { k: 'cap', d: 3, tgt: [7, 7], rows: ['.........', '.........', '.........', '.........', '.........', '.........', '......XX.', '.......O.', '.......X.'] },
    { k: 'vital', goal: 'kill', ans: [[8, 3]], rows: ['.........', '.........', '.........', '.........', '.........', '.........', 'XXXXXXX..', 'XOOOOOX..', 'XO...OX..'] },
    { k: 'vital', goal: 'live', ans: [[8, 3]], rows: ['.........', '.........', '.........', '.........', '.........', '.........', 'OOOOOOO..', 'OXXXXXO..', 'OX...XO..'] },
    { k: 'vital', goal: 'kill', ans: [[8, 0]], rows: ['.........', '.........', '.........', '.........', '.........', 'XXX......', 'OOXX.....', '.OOX.....', '..OX.....'] },
    { k: 'vital', goal: 'live', ans: [[8, 0]], rows: ['.........', '.........', '.........', '.........', '.........', 'OOO......', 'XXOO.....', '.XXO.....', '..XO.....'] },
    { k: 'vital', goal: 'kill', ans: [[8, 3]], rows: ['.........', '.........', '.........', '.........', '.........', '.XXXXX...', 'XXOOOXX..', 'XOO.OOX..', 'XO...OX..'] },
    { k: 'vital', goal: 'live', ans: [[8, 3]], rows: ['.........', '.........', '.........', '.........', '.........', '.OOOOO...', 'OOXXXOO..', 'OXX.XXO..', 'OX...XO..'] },
  ];
  const pzBoard = (pz) => { const a = []; for (const row of pz.rows) for (const ch of row) a.push(ch === 'X' ? 1 : ch === 'O' ? 2 : 0); return a; };
  const ptOf = (rc) => rc[0] * 9 + rc[1];
  /** How many attacker moves it still takes to capture (1..d), or 0 when it can't be done within d. */
  function capDepth(b, n, tgt, d, A) { for (let k = 1; k <= d; k++) if (attack(b, n, tgt, k, A)) return k; return 0; }

  /* ---------- levels ---------- */
  const AI_TXT = { 0: T('easy', 'makkelijke'), 1: T('normal', 'normale'), 2: T('hard', 'moeilijke') };
  const LV = [];
  PZ.forEach((p, i) => LV.push({ pz: i + 1 }));
  [[9, '0', 4], [9, '0', 2], [9, '0', 0], [9, '1', 5], [9, '1', 4], [9, '1', 3], [9, '1', 2], [9, '1', 0], [9, '1', 0],
    [13, '0', 4], [13, '0', 0], [13, '1', 4], [13, '1', 2], [9, '2', 4], [9, '2', 2], [9, '2', 0], [19, '0', 9], [19, '1', 9]].forEach(([size, ai, hc]) => LV.push({ size, ai, hc }));
  const pzGoal = (p) => (p.k === 'cap'
    ? (p.d === 1 ? T('Capture the marked stones in one move', 'Vang de gemarkeerde stenen in één zet') : T('Capture the marked stones in ' + p.d + ' moves', 'Vang de gemarkeerde stenen in ' + p.d + ' zetten'))
    : p.goal === 'kill' ? T('Black to play: kill the white group', 'Zwart aan zet: maak de witte groep dood') : T('Black to play: make your group live', 'Zwart aan zet: laat je groep leven'));
  const levels = {
    count: LV.length,
    worlds: [[T('Capture', 'Vangen'), 1], [T('Life and death', 'Leven en dood'), 7], [T('Small board', 'Klein bord'), 13], [T('Bigger boards', 'Grotere borden'), 22], [T('Masterclass', 'Meesterklasse'), 26]],
    get(k) {
      const L = LV[Math.max(0, Math.min(LV.length - 1, k - 1))];
      if (L.pz) {
        return { options: { pz: L.pz }, goal: pzGoal(PZ[L.pz - 1]), stars: (r) => (!r.win ? 0 : !r.data || !r.data.mistakes ? 3 : r.data.mistakes === 1 ? 2 : 1),
          starsText: T('Three stars: solve it without a wrong move.', 'Drie sterren: los het op zonder foute zet.') };
      }
      return {
        options: { size: L.size, ai: L.ai, hc: L.hc, komi: 6.5, ko: 'simple' },
        goal: T('Beat the ' + AI_TXT[L.ai] + ' computer (', 'Win van de ' + AI_TXT[L.ai] + ' computer (') + L.size + '×' + L.size + (L.hc ? T(', ' + L.hc + ' handicap stones', ', ' + L.hc + ' voorgiftstenen') : '') + ')',
        stars: (r) => (!r.win ? 0 : r.hints ? 1 : r.data && r.data.margin >= 10 ? 3 : 2),
        starsText: T('Three stars: win without Undo by at least 10 points.', 'Drie sterren: win zonder Ongedaan met minstens 10 punten verschil.'),
      };
    },
  };

  /* ---------- the board (shared by games and puzzles) ---------- */
  const cname = (n, i) => LETTERS[i % n] + (n - Math.floor(i / n));
  function boardView(api, n, onTap) {
    const { h } = App;
    const ctx = api.ctx || api;
    const NS = 'http://www.w3.org/2000/svg';
    const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
    const V = n + 1, svg = svgEl('svg', { viewBox: '0 0 ' + V + ' ' + V, 'aria-hidden': 'true' });
    const lw = n === 19 ? 0.05 : n === 13 ? 0.06 : 0.075;
    for (let k = 1; k <= n; k++) {
      svg.appendChild(svgEl('line', { x1: 1, y1: k, x2: n, y2: k, 'stroke-width': k === 1 || k === n ? lw * 1.8 : lw }));
      svg.appendChild(svgEl('line', { x1: k, y1: 1, x2: k, y2: n, 'stroke-width': k === 1 || k === n ? lw * 1.8 : lw }));
    }
    for (const p of stars(n)) svg.appendChild(svgEl('circle', { cx: (p % n) + 1, cy: Math.floor(p / n) + 1, r: n === 19 ? 0.13 : 0.11, class: 'star' }));
    const fs = n === 19 ? 0.42 : 0.38;
    for (let k = 0; k < n; k++) {
      for (const [x, y, t] of [[k + 1, 0.5, LETTERS[k]], [k + 1, n + 0.62, LETTERS[k]], [0.42, k + 1.14, n - k], [n + 0.58, k + 1.14, n - k]]) {
        const tx = svgEl('text', { x, y, 'font-size': fs, 'text-anchor': 'middle', class: 'crd' });
        tx.textContent = t;
        svg.appendChild(tx);
      }
    }
    const grid = h('div', { class: 'go-grid', role: 'grid', 'aria-label': T('Go board', 'Go-bord'), style: { inset: (50 / V) + '%', gridTemplateColumns: 'repeat(' + n + ', 1fr)' } });
    const cells = [];
    for (let i = 0; i < n * n; i++) {
      const st = h('span', { class: 'st' });
      const c = h('button', { class: 'go-pt', 'aria-label': cname(n, i), onclick: () => onTap(i, false) }, st);
      c._st = st; c._k = '';
      cells.push(c);
      grid.appendChild(c);
    }
    const board = h('div', { class: 'go-board s' + n }, svg, grid);
    const coords = ctx.setting('coords', true);
    board.classList.toggle('nocrd', !coords);
    ctx.input.grid(grid, '.go-pt', { cols: n, start: Math.floor((n * n) / 2), keys: { t: 'secondary' }, activate: (el, idx) => onTap(idx, true), secondary: () => api.onSecondary && api.onSecondary() });
    const NAME = [T('empty', 'leeg'), T('black', 'zwart'), T('white', 'wit')];
    return {
      el: board,
      setCoords(on) { board.classList.toggle('nocrd', !on); },
      /** a: board array; o: { last, dead (Set), terr (array of 0/1/2 per point), tgt (Set), ghost: [point, colour], ko } */
      draw(a, o) {
        o = o || {};
        for (let i = 0; i < a.length; i++) {
          const v = a[i], dead = o.dead && o.dead.has(i), t = o.terr ? o.terr[i] : 0;
          const ghost = o.ghost && o.ghost[0] === i && !v ? o.ghost[1] : 0;
          const k = v + '|' + (i === o.last ? 1 : 0) + (dead ? 1 : 0) + (o.tgt && o.tgt.has(i) ? 1 : 0) + '|' + t + '|' + ghost + (i === o.ko ? 'k' : '');
          const c = cells[i];
          if (c._k === k) continue;
          c._k = k;
          const st = c._st;
          st.className = 'st' + (v === 1 ? ' b' : v === 2 ? ' w' : ghost ? ' ghost ' + (ghost === 1 ? 'b' : 'w') : '') + (i === o.last && v ? ' last' : '') + (dead ? ' dead' : '') + (o.tgt && o.tgt.has(i) ? ' tgt' : '');
          c.classList.toggle('tb', t === 1 && (!v || dead));
          c.classList.toggle('tw', t === 2 && (!v || dead));
          c.classList.toggle('ko', i === o.ko && !v);
          c.setAttribute('aria-label', cname(n, i) + ', ' + NAME[v] + (dead ? T(', dead', ', dood') : '') + (i === o.last && v ? T(', last move', ', laatste zet') : '') + (!v && t ? (t === 1 ? T(', black area', ', gebied zwart') : T(', white area', ', gebied wit')) : ''));
        }
      },
    };
  }

  /* ---------- extra facts for levels and achievements ---------- */
  let final = null;
  const seatOf = (info) => { const hs = info.players.map((p, i) => (p.ai || p.remote ? -1 : i)).filter((i) => i >= 0); return hs.length === 1 ? hs[0] : null; };
  function collect() {
    if (!final) return {};
    const { s, info } = final, r = info.result || {}, me = seatOf(info);
    const vsAI = info.players.some((p) => p.ai);
    if (me == null) return { vsAI, size: s.n };
    const sc = s.ph === 'end' ? areaScore(s) : null;
    const margin = sc ? Math.abs(sc.b - sc.w) : r.resigned != null ? 20 : 0;
    return { vsAI, size: s.n, hc: s.hc, won: r.winner === me, margin: r.winner === me ? margin : -margin, caps: s.cap[me], resigned: r.resigned != null };
  }

  const STONE = [T('Black', 'Zwart'), T('White', 'Wit')];
  const fmtK = (k) => String(k).replace('.', App.lang === 'nl' ? ',' : '.');

  const game = App.registerBoardGame({
    id: 'go',
    name: T('Go', 'Go'),
    cat: 'board',
    by: 'IAMichan',
    added: '2026-12-09',
    desc: T('Surround territory with your stones; capture what you enclose.', 'Omsingel gebied met je stenen en vang wat je insluit.'),
    tags: 'baduk weiqi igo stones territory capture stenen gebied',
    icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17"/><circle cx="9.2" cy="9.2" r="2.4" fill="currentColor"/><circle cx="14.8" cy="14.8" r="2.4" fill="currentColor"/><circle cx="14.8" cy="9.2" r="2.4"/>',
    help: T(
      '<p>Black and White take turns placing a stone on an empty point (where the lines cross). Black starts. Stones never move, but they can be captured.</p>'
      + '<p><b>Liberties</b>: the empty points right next to a stone or a connected group of stones. A group whose last liberty is taken is captured and leaves the board. You may not play a stone that would have no liberties (suicide), unless it captures.</p>'
      + '<p><b>Ko</b>: you may not take back a single stone straight away if that would repeat the position; play elsewhere first. With <b>Superko</b> no earlier position may ever return.</p>'
      + '<p><b>The end</b>: if you have nothing useful left, <b>Pass</b>. Two passes in a row end the game. Then tap the groups that are dead (they could be captured anyway) and press <b>Done</b>; the other player accepts or changes it, or you resume play. Against the computer it marks them for you.</p>'
      + '<p><b>Scoring</b> (area): your stones on the board plus the empty points only your stones surround. White gets <b>komi</b> (6.5 points by default) for moving second. With <b>handicap</b> stones Black starts with extra stones and komi is 0.5.</p>'
      + '<p>Show the computer\'s <b>territory estimate</b> at any time; the yellow dot marks the last move. Levels 1 to 12 are puzzles.</p>',
      '<p>Zwart en wit leggen om de beurt een steen op een leeg punt (waar de lijnen kruisen). Zwart begint. Stenen schuiven nooit, maar kunnen wel gevangen worden.</p>'
        + '<p><b>Vrijheden</b>: de lege punten direct naast een steen of een groep verbonden stenen. Een groep waarvan de laatste vrijheid bezet wordt, is gevangen en gaat van het bord. Je mag geen steen zetten die geen vrijheden heeft (zelfmoord), behalve als hij daarmee iets vangt.</p>'
        + '<p><b>Ko</b>: je mag één steen niet meteen terugslaan als dat de stelling herhaalt; speel eerst ergens anders. Met <b>Superko</b> mag geen enkele eerdere stelling terugkomen.</p>'
        + '<p><b>Het einde</b>: heb je niets nuttigs meer, <b>pas</b> dan. Twee keer passen na elkaar beëindigt het spel. Tik daarna de groepen aan die dood zijn (ze zouden toch gevangen worden) en druk op <b>Klaar</b>; de ander gaat akkoord of past het aan, of jullie spelen verder. Tegen de computer markeert die ze voor je.</p>'
        + '<p><b>Telling</b> (gebied): je stenen op het bord plus de lege punten die alleen jouw stenen omsluiten. Wit krijgt <b>komi</b> (standaard 6,5 punt) omdat hij als tweede zet. Met <b>voorgift</b> begint zwart met extra stenen en is de komi 0,5.</p>'
        + '<p>Laat op elk moment de <b>gebiedsschatting</b> van de computer zien; het gele stipje is de laatste zet. Levels 1 tot 12 zijn puzzels.</p>'),
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Choose a point', 'Kies een punt') },
      { keys: ['Enter', 'Space'], pad: 'A', touch: T('Tap a point (twice on big boards)', 'Tik op een punt (2× op groot bord)'), do: T('Place a stone, or mark a group dead', 'Leg een steen, of markeer een groep als dood') },
      { keys: 'P', pad: 'Y', touch: T('Tap Pass', 'Tik op Passen'), do: T('Pass', 'Passen') },
      { keys: 'T', pad: 'X', touch: T('Tap the Territory switch', 'Tik op de schakelaar Gebied'), do: T('Show or hide the territory estimate', 'Gebiedsschatting tonen of verbergen') },
    ],
    players: { min: 2, max: 2 },
    options: [
      { key: 'size', label: T('Board', 'Bord'), choices: [[9, '9×9'], [13, '13×13'], [19, '19×19']], def: 9 },
      { key: 'komi', label: 'Komi', choices: [[0.5, fmtK(0.5)], [5.5, fmtK(5.5)], [6.5, fmtK(6.5)], [7.5, fmtK(7.5)]], def: 6.5 },
      { key: 'hc', label: T('Handicap', 'Voorgift'), choices: [[0, T('None', 'Geen')], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [9, '9']], def: 0 },
      { key: 'ko', label: 'Ko', choices: [['simple', T('Simple', 'Gewoon')], ['super', 'Superko']], def: 'simple' },
    ],
    levels,
    tune: TUNE,
    achievements: [
      { id: 'nine', name: T('First territory', 'Eerste gebied'), desc: T('Beat the computer on 9×9.', 'Win op 9×9 van de computer.'), icon: 'flag', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.size === 9) },
      { id: 'thirteen', name: T('Wider horizons', 'Verder kijken'), desc: T('Beat the computer on 13×13.', 'Win op 13×13 van de computer.'), icon: 'globe', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.size === 13) },
      { id: 'nineteen', name: T('The full board', 'Het volle bord'), desc: T('Beat the computer on 19×19.', 'Win op 19×19 van de computer.'), icon: 'crown', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.size === 19) },
      { id: 'even', name: T('Even game', 'Gelijk op'), desc: T('Beat the normal or hard computer without handicap.', 'Win zonder voorgift van de normale of moeilijke computer.'), icon: 'medal', test: (e) => !!(e.data && e.data.vsAI && e.data.won && !e.data.hc && +(e.options && e.options.ai) >= 1) },
      { id: 'harvest', name: T('Big harvest', 'Grote oogst'), desc: T('Capture 20 stones in one game.', 'Vang 20 stenen in één spel.'), icon: 'flame', test: (e) => !!(e.data && e.data.caps >= 20) },
      { id: 'landslide', name: T('Landslide', 'Verpletterend'), desc: T('Beat the computer by 30 points or more.', 'Win met 30 punten of meer van de computer.'), icon: 'trophy', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.margin >= 30) },
      { id: 'reader', name: T('Sharp reader', 'Scherp gelezen'), desc: T('Solve a Go puzzle without a wrong move.', 'Los een Go-puzzel op zonder foute zet.'), icon: 'bulb', test: (e) => !!(e.data && e.data.puzzle && e.win && !e.data.mistakes) },
    ],
    rules,
    css: `
    .go { width: min(100%, 560px); display: flex; flex-direction: column; align-items: center; gap: 10px; }
    .go-board { position: relative; width: 100%; aspect-ratio: 1; border-radius: 12px; background: #E3B873;
      background-image: repeating-linear-gradient(91deg, transparent 0 13px, rgba(122, 74, 30, .08) 13px 15px, transparent 15px 31px, rgba(255, 236, 200, .12) 31px 33px);
      border: 2px solid var(--ill-ink); box-shadow: 0 5px 0 #A8743F, 0 5px 0 2px var(--ill-ink), 0 11px 0 2px var(--ill-shadow); }
    .go-board svg { position: absolute; inset: 0; width: 100%; height: 100%; stroke: #3B2A1A; }
    .go-board .star { fill: #3B2A1A; stroke: none; }
    .go-board .crd { fill: #5B3F22; stroke: none; font-family: var(--font); font-weight: 800; }
    .go-board.nocrd .crd { display: none; }
    .go-grid { position: absolute; display: grid; grid-auto-rows: 1fr; }
    .go-pt { position: relative; border: 0; padding: 0; margin: 0; background: none; min-width: 0; min-height: 0; cursor: pointer; display: grid; place-items: center; border-radius: 50%; }
    .go-pt:focus-visible { outline: none; }
    .go-pt .st { width: 94%; aspect-ratio: 1; border-radius: 50%; position: relative; pointer-events: none; }
    .go-pt .st.b { background: radial-gradient(circle at 34% 30%, #5E5868 0, #24202B 45%, #131117 100%); box-shadow: 0 0 0 1.4px #0B0910, 0 2px 0 rgba(11, 9, 16, .45); }
    .go-pt .st.w { background: radial-gradient(circle at 34% 30%, #FFFFFF 0, #F4EDDD 50%, #D9CDB4 100%); box-shadow: 0 0 0 1.4px var(--ill-ink), 0 2px 0 rgba(35, 31, 42, .35); }
    .go-pt .st.ghost { opacity: .45; }
    .go-pt .st.b.new, .go-pt .st.w.new { animation: go-drop .22s var(--ease); }
    .go-pt .st.last::after { content: ""; position: absolute; inset: 32%; border-radius: 50%; background: var(--p-yellow); box-shadow: 0 0 0 1.4px var(--ill-ink); }
    .go-pt .st.tgt::after { content: ""; position: absolute; inset: 28%; border-radius: 50%; border: 2.5px solid #D6453D; }
    .go-pt .st.dead { opacity: .42; }
    .go-pt .st.dead::before { content: "×"; position: absolute; inset: 0; display: grid; place-items: center; font-weight: 900; font-size: 1.1em; line-height: 1; color: #D6453D; opacity: 1; }
    .go-pt.tb::after, .go-pt.tw::after { content: ""; position: absolute; width: 34%; aspect-ratio: 1; border-radius: 2px; box-shadow: 0 0 0 1.2px var(--ill-ink); pointer-events: none; }
    .go-pt.tb::after { background: #231F2A; }
    .go-pt.tw::after { background: #FFFCF5; }
    .go-pt.ko::before { content: ""; position: absolute; width: 46%; aspect-ratio: 1; border: 2px solid #3B2A1A; border-radius: 2px; }
    .go-board.s19 .go-pt .st { width: 98%; }
    .go-board.s19 .go-pt .st.b, .go-board.s19 .go-pt .st.w { box-shadow: 0 0 0 1px #0B0910, 0 1.5px 0 rgba(11, 9, 16, .4); }
    .go-info { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 14px; font-size: 13.5px; color: var(--muted); }
    .go-info b { color: var(--ink); font-variant-numeric: tabular-nums; }
    .go-dot { display: inline-block; width: 11px; height: 11px; border-radius: 50%; vertical-align: -1px; margin-right: 4px; box-shadow: 0 0 0 1.4px var(--ill-ink); }
    .go-dot.b { background: #24202B; } .go-dot.w { background: #FBF6EA; }
    .go-msg { font-size: 14.5px; text-align: center; min-height: 21px; max-width: 520px; }
    .go-tools { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; align-items: center; }
    .go-pz { width: min(100%, 460px); display: flex; flex-direction: column; align-items: center; gap: 12px; }
    .tb-players:has(+ .board-stage .go) .tb-player[data-seat="0"] .sw { background: radial-gradient(circle at 34% 30%, #5E5868, #131117 70%) !important; box-shadow: 0 0 0 1.5px var(--ill-ink); }
    .tb-players:has(+ .board-stage .go) .tb-player[data-seat="1"] .sw { background: radial-gradient(circle at 34% 30%, #fff, #D9CDB4 80%) !important; box-shadow: 0 0 0 1.5px var(--ill-ink); }
    @keyframes go-drop { from { transform: scale(1.25); opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .go-pt .st.b.new, .go-pt .st.w.new { animation: none; } }
    `,
    view: {
      mount(el, api) {
        const { h } = api.ctx;
        const ctx = api.ctx;
        final = null;
        const n = api.state.n;
        const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
        let lastS = null, lastInfo = null, ghost = -1, terrOn = false, terr = null, terrKey = '', estimating = false, autoMarked = null;
        const terrCtl = { cancelled: false };
        ctx.cleanup(() => (terrCtl.cancelled = true));
        const bv = boardView(api, n, tap);
        const info = h('div', { class: 'go-info' });
        const msg = h('div', { class: 'go-msg', 'aria-live': 'polite' });
        const tools = h('div', { class: 'go-tools' });
        const opts = h('div', { class: 'go-tools' },
          ctx.toggle(T('Territory', 'Gebied'), false, (v) => { terrOn = v; redraw(); }),
          ctx.toggle(T('Coordinates', 'Coördinaten'), ctx.setting('coords', true), (v) => { ctx.setSetting('coords', v); bv.setCoords(v); }));
        el.appendChild(h('div', { class: 'go' }, info, bv.el, msg, tools, opts));
        api.onSecondary = () => { const t = opts.querySelector('input'); t.checked = !t.checked; terrOn = t.checked; redraw(); };
        ctx.input.on('tertiary', () => { if (canPlay()) doMove(-1); else return false; }, { keys: { p: 'tertiary' } });

        const canPlay = () => lastInfo && lastInfo.myTurn && lastS && lastS.ph === 'play' && !lastInfo.over;
        const who = (seat) => (lastInfo ? lastInfo.players[seat].name : STONE[seat]);
        function doMove(m) { ghost = -1; api.move(m); }
        function tap(i, sure) {
          const s = lastS;
          if (!s || !lastInfo || lastInfo.over) return;
          if (s.ph === 'mark') {
            if (!lastInfo.myTurn) return;
            const a = toArr(s.b);
            if (!a[i]) return;
            const rep = Math.min(...group(a, n, i).stones);
            const set = new Set(s.dead);
            if (set.has(rep)) set.delete(rep); else set.add(rep);
            doMove({ dead: [...set].sort((x, y) => x - y) });
            return;
          }
          if (!canPlay()) return;
          const why = whyNot(s, i);
          if (why) { App.sfx.bad(); App.toast(why); return; }
          // big boards on a touch screen: the first tap shows where the stone goes, the second places it
          if (coarse && n >= 13 && !sure && ghost !== i) { ghost = i; redraw(); return; }
          doMove(i);
        }
        function resign() {
          App.modal((close) => [
            h('h2', null, T('Resign this game?', 'Dit spel opgeven?')),
            h('p', { class: 'sub' }, T('The other player wins.', 'De ander wint.')),
            h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: close }, T('Cancel', 'Annuleer')),
              h('button', { class: 'btn primary', onclick: () => { close(); if (canPlay()) doMove(-2); } }, T('Resign', 'Opgeven'))),
          ]);
        }
        async function estimate(auto) {
          const s = lastS;
          if (estimating || !s || s.ph !== 'mark') return;
          estimating = true;
          msg.textContent = T('The computer is looking at the board…', 'De computer bekijkt het bord…');
          const est = await deadEstimate(s, terrCtl);
          estimating = false;
          if (!est || lastS !== s || !lastInfo.myTurn) return redraw();
          if (auto) autoMarked = s.b;
          if (JSON.stringify(est) !== JSON.stringify(s.dead)) doMove({ dead: est });
          else redraw();
        }
        function wantTerr(s) {
          const key = s.b + s.turn;
          if (terrKey === key || estimating) return;
          terrKey = key; terr = null;
          think(s, 220, 700, App.hash(key), terrCtl, true).then((r) => {
            if (!r || terrKey !== key) return;
            const a = toArr(s.b);
            terr = Array.from(r.own, (v, i) => (Math.abs(v) < 0.4 ? 0 : (v > 0 ? 1 : 2) === a[i] ? 0 : v > 0 ? 1 : 2));
            redraw();
          });
        }
        function redraw() {
          const s = lastS, inf = lastInfo;
          if (!s) return;
          const a = toArr(s.b);
          const scoring = s.ph !== 'play' && s.res == null;
          const sc = scoring ? areaScore(s) : null;
          let terrShow = null, deadSet = null;
          if (sc) { terrShow = sc.own; deadSet = sc.deadPts; }
          else if (terrOn) { wantTerr(s); terrShow = terr; }
          bv.draw(a, { last: typeof inf.last === 'number' && inf.last >= 0 ? inf.last : -1, dead: deadSet, terr: terrShow, ghost: ghost >= 0 ? [ghost, s.turn + 1] : null, ko: s.ph === 'play' ? s.ko : -1 });
          // info line
          const parts = [h('span', null, T('Captured ', 'Gevangen '), h('span', { class: 'go-dot b' }), h('b', null, s.cap[0]), ' ', h('span', { class: 'go-dot w' }), h('b', null, s.cap[1])), h('span', null, 'Komi ', h('b', null, fmtK(s.komi)))];
          if (s.hc) parts.push(h('span', null, T('Handicap ', 'Voorgift '), h('b', null, s.hc)));
          if (sc) parts.push(h('span', null, h('span', { class: 'go-dot b' }), h('b', null, fmtK(sc.b)), ' – ', h('span', { class: 'go-dot w' }), h('b', null, fmtK(sc.w))));
          info.replaceChildren(...parts);
          // message and buttons
          const btns = [];
          const mine = inf.myTurn && !inf.over;
          if (inf.over) {
            const r = inf.result || {};
            msg.textContent = r.resigned != null ? who(r.resigned) + T(' resigned.', ' heeft opgegeven.')
              : sc ? (sc.b > sc.w ? STONE[0] + T(' wins by ', ' wint met ') + fmtK(sc.b - sc.w) : STONE[1] + T(' wins by ', ' wint met ') + fmtK(sc.w - sc.b)) + T(' points.', ' punten.') : '';
          } else if (s.ph === 'mark') {
            if (mine) {
              msg.textContent = s.acc ? who(1 - s.turn) + T(' marked the dead stones (×). Accept, tap groups to change it, or resume play.', ' heeft de dode stenen gemarkeerd (×). Ga akkoord, tik groepen aan om het te veranderen, of speel verder.')
                : T('Both passed. Tap the dead groups (×), then press Done.', 'Allebei gepast. Tik de dode groepen aan (×) en druk op Klaar.');
              btns.push(ctx.btn(s.acc ? T('Accept', 'Akkoord') : T('Done', 'Klaar'), () => doMove({ ok: 1 }), 'primary'));
              btns.push(ctx.btn(T('Computer\'s estimate', 'Schatting van de computer'), () => estimate(false)));
              btns.push(ctx.btn(T('Resume play', 'Verder spelen'), () => doMove({ resume: 1 })));
              // against the computer: it marks the dead stones for you first
              if (inf.players.some((p) => p.ai) && !s.acc && !s.dead.length && autoMarked !== s.b) ctx.timeout(() => estimate(true), 50);
            } else msg.textContent = T('Counting: ', 'Tellen: ') + who(s.turn) + T(' checks the dead stones…', ' bekijkt de dode stenen…');
          } else {
            const lm = inf.last;
            let t = '';
            if (lm === -1 && s.pass) t = who(1 - s.turn) + T(' passed. ', ' heeft gepast. ');
            else if (typeof lm === 'number' && lm >= 0) t = who(1 - s.turn) + T(' played ', ' speelde ') + cname(n, lm) + '. ';
            msg.replaceChildren(t, mine ? h('b', null, T('Your move', 'Jij bent aan zet') + ' (' + STONE[s.turn].toLowerCase() + ')' + (s.pass ? T(': pass too to end the game.', ': pas ook om het spel te beëindigen.') : '.')) : h('span', null, who(s.turn) + T(' to move.', ' is aan zet.')));
            if (mine) {
              btns.push(ctx.btn(T('Pass', 'Passen'), () => doMove(-1)));
              btns.push(ctx.btn(T('Resign', 'Opgeven'), resign, 'ghost'));
            }
          }
          tools.replaceChildren(...btns);
        }
        let prevB = null;
        return {
          render(s, inf) {
            if (inf.over) final = { s, info: inf };
            if (s !== lastS) ghost = -1;
            lastS = s; lastInfo = inf;
            redraw();
            // drop animation for the newest stone
            if (prevB && typeof inf.last === 'number' && inf.last >= 0 && prevB[inf.last] === '0' && !App.reducedMotion()) {
              const st = bv.el.querySelectorAll('.go-pt')[inf.last]._st;
              st.classList.add('new');
              ctx.timeout(() => st.classList.remove('new'), 260);
            }
            prevB = s.b;
          },
        };
      },
    },
  });

  /* ---------- puzzle levels: a board, black to play, the reader answers ---------- */
  function puzzle(root, ctx, k) {
    const { h } = App;
    const pz = PZ[k - 1], n = 9;
    let a = pzBoard(pz), left = pz.d || 1, mistakes = 0, done = false, last = -1;
    const tgt = pz.k === 'cap' ? new Set(group(a, n, ptOf(pz.tgt)).stones) : null;
    const tgtPt = pz.k === 'cap' ? ptOf(pz.tgt) : -1;
    const start = a.slice();
    const msg = h('div', { class: 'go-msg', 'aria-live': 'polite' });
    const goal = h('div', { class: 'go-info' }, h('span', null, h('span', { class: 'go-dot b' }), h('b', null, T('Black to play', 'Zwart aan zet'))), h('span', null, pzGoal(pz)));
    const tools = h('div', { class: 'go-tools' });
    const bv = boardView(ctx, n, tap);
    root.append(h('div', { class: 'go go-pz' }, goal, bv.el, msg, tools));
    const draw = () => bv.draw(a, { last, tgt: tgt && a[tgtPt] === 2 ? new Set(group(a, n, tgtPt).stones) : null });
    function reset() { a = start.slice(); left = pz.d || 1; last = -1; draw(); tools.replaceChildren(); msg.textContent = T('Try again.', 'Probeer opnieuw.'); }
    function solved() {
      done = true;
      draw();
      msg.replaceChildren(h('b', null, pz.k === 'cap' ? T('Captured!', 'Gevangen!') : pz.goal === 'kill' ? T('That\'s the vital point: the group is dead.', 'Dat is het vitale punt: de groep is dood.') : T('That\'s the vital point: two eyes, the group lives.', 'Dat is het vitale punt: twee ogen, de groep leeft.')));
      App.sfx.good();
      ctx.timeout(() => ctx.finish({ win: true, title: T('Solved!', 'Opgelost!'), data: { puzzle: true, mistakes } }), 900);
    }
    function wrong(text) {
      mistakes++;
      App.sfx.bad();
      msg.textContent = text;
      tools.replaceChildren(ctx.btn(T('Try again', 'Opnieuw'), reset, 'primary', 'restart'));
    }
    function tap(i) {
      if (done || tools.childElementCount) return;
      if (pz.k === 'vital') {
        if (a[i]) return;
        if (pz.ans.some((rc) => ptOf(rc) === i)) { a[i] = 1; last = i; return solved(); }
        const r = place(a, n, i, 1);
        if (!r) return App.toast(T('You can\'t play there.', 'Daar kun je niet spelen.'));
        a = r.b; last = i; draw();
        return wrong(T('Not quite: that isn\'t the vital point.', 'Net niet: dat is niet het vitale punt.'));
      }
      const r = place(a, n, i, 1);
      if (!r) return App.toast(T('You can\'t play there.', 'Daar kun je niet spelen.'));
      a = r.b; last = i; left--;
      if (a[tgtPt] !== 2) return solved();
      draw();
      if (!left || !defendAll(a, n, tgtPt, left, 1)) {
        // white escapes: show how, then try again
        const esc = replies(a, n, tgtPt, 1).find((m) => { const b2 = m < 0 ? { b: a } : place(a, n, m, 2); return b2 && !attack(b2.b, n, tgtPt, Math.max(0, left), 1); });
        if (esc != null && esc >= 0) { a = place(a, n, esc, 2).b; last = esc; draw(); }
        return wrong(T('White gets away. Try another first move.', 'Wit ontsnapt. Probeer een andere eerste zet.'));
      }
      // white answers with the reply that holds out longest
      let best = -1, bd = -1;
      for (const m of replies(a, n, tgtPt, 1)) {
        if (m < 0) continue;
        const b2 = place(a, n, m, 2);
        if (!b2) continue;
        const d = capDepth(b2.b, n, tgtPt, left, 1);
        if (d > bd) { bd = d; best = m; }
      }
      msg.textContent = T('Good. White answers…', 'Goed. Wit antwoordt…');
      if (best >= 0) ctx.timeout(() => { a = place(a, n, best, 2).b; last = best; draw(); msg.textContent = T('Your move.', 'Jij bent aan zet.'); }, 450);
    }
    draw();
    msg.textContent = pz.k === 'cap' ? T('Tap a point to play black.', 'Tik een punt aan om zwart te spelen.') : T('Find the vital point.', 'Vind het vitale punt.');
  }

  /* Puzzle levels, and extra facts for levels and achievements on finish. */
  const mount0 = game.mount;
  game.mount = function (root, ctx) {
    if (ctx.mode === 'level') {
      const k = +ctx.option('pz', 0);
      if (k >= 1 && k <= PZ.length) return puzzle(root, ctx, k);
    }
    const c = Object.create(ctx);
    c.finish = (o) => ctx.finish(Object.assign({}, o, { data: Object.assign({}, o && o.data, collect()) }));
    return mount0.call(this, root, c);
  };

  // for tests and the curious: the rules' building blocks
  App.go = { place, group, areaScore, hcPoints, attack, defendAll, capDepth, PZ, pzBoard, ptOf, think, deadEstimate, Fast, toArr, toStr };
})(window.App);
