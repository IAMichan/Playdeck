/* Chess: full rules (castling, en passant, promotion, check, mate, stalemate, draw by insufficient
   material, the 50-move rule and threefold repetition) via App.registerBoardGame.
   Squares: 0 = a1, 7 = h1, 56 = a8, 63 = h8. A move is { f, t } or with promotion { f, t, p: 'q' | 'r' | 'b' | 'n' }.
   State (JSON): b = 64 chars ('.' empty, uppercase white, lowercase black), turn, c (castling rights as bits:
   1 white short, 2 white long, 4 black short, 8 black long), ep (en passant square or -1), hm (half-moves since a capture
   or pawn move), ply, h (position keys since the last irreversible move), x (captured pieces), pr (promotions per colour).
   The AI works on its own mutable position with make/unmake; the rules themselves stay pure. */
(function () {
  'use strict';
  const T = App.T;

  /* ---------- pieces and tables ---------- */
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  const CH = '.pnbrqk';
  const toChar = (v) => (v === 0 ? '.' : v > 0 ? CH[v].toUpperCase() : CH[-v]);
  const fromChar = (c) => { if (c === '.') return 0; const i = CH.indexOf(c.toLowerCase()); return c === c.toLowerCase() ? -i : i; };
  const PROMO = { n: N, b: B, r: R, q: Q };
  const PROMO_CH = ['', '', 'n', 'b', 'r', 'q'];
  const F_EP = 1, F_CASTLE = 2, F_DOUBLE = 4;
  const START = 'RNBQKBNRPPPPPPPP' + '.'.repeat(32) + 'pppppppprnbqkbnr';

  const KNIGHT = [], KING = [], RAYS = [];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  for (let sq = 0; sq < 64; sq++) {
    const f = sq & 7, r = sq >> 3;
    KNIGHT[sq] = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]].filter(([a, b]) => f + a >= 0 && f + a < 8 && r + b >= 0 && r + b < 8).map(([a, b]) => sq + a + b * 8);
    KING[sq] = DIRS.filter(([a, b]) => f + a >= 0 && f + a < 8 && r + b >= 0 && r + b < 8).map(([a, b]) => sq + a + b * 8);
    RAYS[sq] = DIRS.map(([a, b]) => { const out = []; let x = f + a, y = r + b; while (x >= 0 && x < 8 && y >= 0 && y < 8) { out.push(x + y * 8); x += a; y += b; } return out; });
  }
  // castling rights lost when anything moves from or to this square
  const CMASK = new Array(64).fill(15);
  CMASK[4] = 15 & ~3; CMASK[7] = 15 & ~1; CMASK[0] = 15 & ~2;
  CMASK[60] = 15 & ~12; CMASK[63] = 15 & ~4; CMASK[56] = 15 & ~8;

  /* Zobrist keys from a fixed seed: every install computes the same keys. */
  function mulberry(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) | 0; }; }
  const zr = mulberry(0x5C4A4E);
  const ZP1 = new Int32Array(12 * 64).map(zr), ZP2 = new Int32Array(12 * 64).map(zr);
  const ZC1 = new Int32Array(16).map(zr), ZC2 = new Int32Array(16).map(zr);
  const ZE1 = new Int32Array(8).map(zr), ZE2 = new Int32Array(8).map(zr);
  const ZS1 = zr(), ZS2 = zr();
  const zi = (v, sq) => (v > 0 ? v - 1 : 5 - v) * 64 + sq;

  /* ---------- mutable position ---------- */
  function Pos() { this.b = new Int8Array(64); this.side = 0; this.castle = 0; this.ep = -1; this.hm = 0; this.k = [4, 60]; this.z1 = 0; this.z2 = 0; this.st = []; }
  Pos.prototype.hash = function () {
    let a = 0, c = 0;
    for (let sq = 0; sq < 64; sq++) { const v = this.b[sq]; if (v) { a ^= ZP1[zi(v, sq)]; c ^= ZP2[zi(v, sq)]; } }
    a ^= ZC1[this.castle]; c ^= ZC2[this.castle];
    if (this.ep >= 0) { a ^= ZE1[this.ep & 7]; c ^= ZE2[this.ep & 7]; }
    if (this.side) { a ^= ZS1; c ^= ZS2; }
    this.z1 = a; this.z2 = c;
  };
  /** 53-bit position key for the repetition rule (safe as a JSON number). */
  Pos.prototype.key = function () { return (this.z1 >>> 0) + (this.z2 & 0x1FFFFF) * 4294967296; };
  Pos.prototype.put = function (sq, v) { this.b[sq] = v; const i = zi(v, sq); this.z1 ^= ZP1[i]; this.z2 ^= ZP2[i]; };
  Pos.prototype.take = function (sq) { const v = this.b[sq]; this.b[sq] = 0; const i = zi(v, sq); this.z1 ^= ZP1[i]; this.z2 ^= ZP2[i]; return v; };

  /** Is square sq attacked by colour by (0 white, 1 black)? */
  Pos.prototype.attacked = function (sq, by) {
    const b = this.b, f = sq & 7, s = by ? -1 : 1;
    if (by === 0) { if (f > 0 && sq >= 9 && b[sq - 9] === P) return true; if (f < 7 && sq >= 7 && b[sq - 7] === P) return true; }
    else { if (f > 0 && sq + 7 < 64 && b[sq + 7] === -P) return true; if (f < 7 && sq + 9 < 64 && b[sq + 9] === -P) return true; }
    const kn = KNIGHT[sq]; for (let i = 0; i < kn.length; i++) if (b[kn[i]] === s * N) return true;
    const kg = KING[sq]; for (let i = 0; i < kg.length; i++) if (b[kg[i]] === s * K) return true;
    const rays = RAYS[sq];
    for (let d = 0; d < 8; d++) {
      const ray = rays[d], a = d < 4 ? R : B;
      for (let i = 0; i < ray.length; i++) {
        const v = b[ray[i]];
        if (!v) continue;
        if (v === s * a || v === s * Q) return true;
        break;
      }
    }
    return false;
  };
  Pos.prototype.inCheck = function () { return this.attacked(this.k[this.side], this.side ^ 1); };

  const mv = (f, t, pr, fl) => f | (t << 6) | (pr << 12) | (fl << 15);
  /** Pseudo-legal moves into out. caps: only captures and queen promotions (for quiescence search). */
  Pos.prototype.gen = function (out, caps) {
    const b = this.b, us = this.side, s = us ? -1 : 1;
    for (let sq = 0; sq < 64; sq++) {
      const v = b[sq];
      if (!v || (v > 0) === !!us) continue;
      const a = v * s;
      if (a === P) {
        const dir = us ? -8 : 8, t = sq + dir, last = us ? (t >> 3) === 0 : (t >> 3) === 7, f = sq & 7;
        if (b[t] === 0) {
          if (last) { out.push(mv(sq, t, Q, 0)); if (!caps) out.push(mv(sq, t, R, 0), mv(sq, t, B, 0), mv(sq, t, N, 0)); }
          else if (!caps) { out.push(mv(sq, t, 0, 0)); if ((sq >> 3) === (us ? 6 : 1) && b[t + dir] === 0) out.push(mv(sq, t + dir, 0, F_DOUBLE)); }
        }
        for (let df = -1; df <= 1; df += 2) {
          if (f + df < 0 || f + df > 7) continue;
          const c = t + df, w = b[c];
          if (w && (w > 0) === !!us) {
            if (last) { out.push(mv(sq, c, Q, 0)); if (!caps) out.push(mv(sq, c, R, 0), mv(sq, c, B, 0), mv(sq, c, N, 0)); }
            else out.push(mv(sq, c, 0, 0));
          } else if (c === this.ep && !w) out.push(mv(sq, c, 0, F_EP));
        }
      } else if (a === N || a === K) {
        const ts = a === N ? KNIGHT[sq] : KING[sq];
        for (let i = 0; i < ts.length; i++) {
          const t = ts[i], w = b[t];
          if (!w) { if (!caps) out.push(mv(sq, t, 0, 0)); } else if ((w > 0) === !!us) out.push(mv(sq, t, 0, 0));
        }
        if (a === K && !caps) {
          const home = us ? 60 : 4, them = us ^ 1;
          if (sq === home) {
            const kr = us ? 4 : 1, qr = us ? 8 : 2;
            if ((this.castle & kr) && !b[home + 1] && !b[home + 2] && b[home + 3] === s * R && !this.attacked(home, them) && !this.attacked(home + 1, them) && !this.attacked(home + 2, them)) out.push(mv(home, home + 2, 0, F_CASTLE));
            if ((this.castle & qr) && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === s * R && !this.attacked(home, them) && !this.attacked(home - 1, them) && !this.attacked(home - 2, them)) out.push(mv(home, home - 2, 0, F_CASTLE));
          }
        }
      } else {
        const rays = RAYS[sq], d0 = a === B ? 4 : 0, d1 = a === R ? 4 : 8;
        for (let d = d0; d < d1; d++) {
          const ray = rays[d];
          for (let i = 0; i < ray.length; i++) {
            const t = ray[i], w = b[t];
            if (!w) { if (!caps) out.push(mv(sq, t, 0, 0)); continue; }
            if ((w > 0) === !!us) out.push(mv(sq, t, 0, 0));
            break;
          }
        }
      }
    }
    return out;
  };

  Pos.prototype.make = function (m) {
    const b = this.b, f = m & 63, t = (m >> 6) & 63, pr = (m >> 12) & 7, fl = m >> 15, us = this.side, s = us ? -1 : 1;
    const capSq = fl & F_EP ? t - 8 * s : t;
    const cap = b[capSq];
    this.st.push(m, cap, this.castle, this.ep, this.hm, this.z1, this.z2, this.k[us]);
    this.z1 ^= ZC1[this.castle]; this.z2 ^= ZC2[this.castle];
    if (this.ep >= 0) { this.z1 ^= ZE1[this.ep & 7]; this.z2 ^= ZE2[this.ep & 7]; }
    if (cap) this.take(capSq);
    const v = this.take(f);
    this.put(t, pr ? s * pr : v);
    if (fl & F_CASTLE) { if (t > f) this.put(t - 1, this.take(t + 1)); else this.put(t + 1, this.take(t - 2)); }
    if (v * s === K) this.k[us] = t;
    this.castle &= CMASK[f] & CMASK[t];
    this.ep = -1;
    if (fl & F_DOUBLE) {
      const tf = t & 7;
      if ((tf > 0 && b[t - 1] === -s * P) || (tf < 7 && b[t + 1] === -s * P)) this.ep = (f + t) >> 1;
    }
    this.hm = v * s === P || cap ? 0 : this.hm + 1;
    this.side = us ^ 1;
    this.z1 ^= ZS1 ^ ZC1[this.castle]; this.z2 ^= ZS2 ^ ZC2[this.castle];
    if (this.ep >= 0) { this.z1 ^= ZE1[this.ep & 7]; this.z2 ^= ZE2[this.ep & 7]; }
    return cap;
  };
  Pos.prototype.unmake = function () {
    const st = this.st, n = st.length - 8;
    const m = st[n], cap = st[n + 1], b = this.b, kprev = st[n + 7];
    this.castle = st[n + 2]; this.ep = st[n + 3]; this.hm = st[n + 4]; this.z1 = st[n + 5]; this.z2 = st[n + 6];
    st.length = n;
    this.side ^= 1;
    const us = this.side, s = us ? -1 : 1, f = m & 63, t = (m >> 6) & 63, pr = (m >> 12) & 7, fl = m >> 15;
    this.k[us] = kprev;
    b[f] = pr ? s * P : b[t];
    b[t] = 0;
    if (fl & F_EP) b[t - 8 * s] = cap; else b[t] = cap;
    if (fl & F_CASTLE) { if (t > f) { b[t + 1] = b[t - 1]; b[t - 1] = 0; } else { b[t - 2] = b[t + 1]; b[t + 1] = 0; } }
  };
  /** Legal moves (as numbers). */
  Pos.prototype.legal = function () {
    const out = [], ps = this.gen([], false), us = this.side;
    for (const m of ps) { this.make(m); if (!this.attacked(this.k[us], us ^ 1)) out.push(m); this.unmake(); }
    return out;
  };

  function load(s) {
    const p = new Pos();
    for (let i = 0; i < 64; i++) { const v = fromChar(s.b[i]); p.b[i] = v; if (v === K) p.k[0] = i; else if (v === -K) p.k[1] = i; }
    p.side = s.turn; p.castle = s.c | 0; p.ep = s.ep == null ? -1 : s.ep; p.hm = s.hm | 0;
    p.hash();
    return p;
  }
  const boardStr = (p) => { let o = ''; for (let i = 0; i < 64; i++) o += toChar(p.b[i]); return o; };
  const toMove = (m) => { const o = { f: m & 63, t: (m >> 6) & 63 }; const pr = (m >> 12) & 7; if (pr) o.p = PROMO_CH[pr]; return o; };

  /** Derive the internal number from a move object (without the move generator, so apply stays fast). */
  function encode(p, m) {
    const v = p.b[m.f], a = Math.abs(v);
    let fl = 0;
    if (a === P && Math.abs(m.t - m.f) === 16) fl = F_DOUBLE;
    else if (a === P && (m.t & 7) !== (m.f & 7) && !p.b[m.t]) fl = F_EP;
    else if (a === K && Math.abs(m.t - m.f) === 2) fl = F_CASTLE;
    const pr = a === P && ((m.t >> 3) === 0 || (m.t >> 3) === 7) ? PROMO[m.p] || Q : 0;
    return mv(m.f, m.t, pr, fl);
  }

  /** Nobody can mate any more: only kings, or one minor piece, or only bishops on the same square colour. */
  function insufficient(b) {
    let minors = 0, knights = 0, bc = -1, mixed = false;
    for (let sq = 0; sq < 64; sq++) {
      const a = Math.abs(b[sq]);
      if (!a || a === K) continue;
      if (a === P || a === R || a === Q) return false;
      minors++;
      if (a === N) knights++;
      else { const c = ((sq >> 3) + (sq & 7)) & 1; if (bc === -1) bc = c; else if (bc !== c) mixed = true; }
    }
    if (minors <= 1) return true;
    return knights === 0 && !mixed;
  }

  /* ---------- Sandbox values (tune, docs/game-contract.md) ----------
     The rules are pure, so setup copies them into the state (s.tn); a state without them (At your pace replays, older
     saves, positions from fen()) plays with the defaults. */
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  const TUNE = [
    { key: 'fifty', name: T('Moves without capture', 'Zetten zonder slaan'), desc: T('Draw after this many moves per side without a capture or pawn move.', 'Remise na zoveel zetten per kant zonder slaan of pionzet.'), min: 10, max: 100, step: 5, def: 50, restart: true },
    { key: 'rep', name: T('Repetitions for a draw', 'Herhalingen voor remise'), desc: T('How often the same position may appear before it is a draw.', 'Hoe vaak dezelfde stelling mag voorkomen voor het remise is.'), min: 2, max: 5, step: 1, def: 3, restart: true, fmt: (v) => v + '×' },
    { key: 'err', name: T('Computer mistakes', 'Fouten van de computer'), desc: T('How often the computer plays a careless move. Above 100% even the hard computer slips up.', 'Hoe vaak de computer een slordige zet doet. Boven 100% vergist zelfs de moeilijke computer zich.'), min: 0, max: 3, step: 0.1, def: 1, restart: true, fmt: pct(1) },
    { key: 'think', name: T('Thinking time', 'Bedenktijd'), desc: T('How long the computer may think about a move.', 'Hoe lang de computer over een zet mag nadenken.'), min: 0.1, max: 1, step: 0.05, def: 1, restart: true, fmt: pct(1) },
  ];
  const TD = Object.fromEntries(TUNE.map((t) => [t.key, t.def]));
  const tn = (s, k) => (s && s.tn && s.tn[k] != null ? s.tn[k] : TD[k]);
  const tuneOf = (o) => Object.fromEntries(TUNE.map((t) => [t.key, Number.isFinite(o && o.tune && o.tune[t.key]) ? o.tune[t.key] : t.def]));
  const quiet = (s) => tn(s, 'fifty') * 2; // half-moves without a capture or pawn move until a draw (100)

  /* ---------- rules (pure, on JSON state) ---------- */
  const cache = new WeakMap();
  function analyse(s) {
    let a = cache.get(s);
    if (a) return a;
    const p = load(s);
    const legal = p.legal();
    const check = p.inCheck();
    let res = null;
    if (!legal.length) res = check ? { winner: 1 - s.turn, reason: 'mate' } : { winner: -1, reason: 'stalemate' };
    else if (insufficient(p.b)) res = { winner: -1, reason: 'material' };
    else if (s.hm >= quiet(s)) res = { winner: -1, reason: 'fifty' };
    else { const h = s.h || [], cur = h[h.length - 1]; if (h.filter((x) => x === cur).length >= tn(s, 'rep')) res = { winner: -1, reason: 'repetition' }; }
    a = { legal, check, res, moves: res ? [] : legal.map(toMove), king: p.k[s.turn] };
    cache.set(s, a);
    return a;
  }

  function fromPos(p, ply, h, x, pr, tune) {
    const s = { b: boardStr(p), turn: p.side, c: p.castle, ep: p.ep, hm: p.hm, ply, h, x, pr };
    if (tune) s.tn = tune;
    return s;
  }

  const rules = {
    setup(rng, o) {
      const p = load({ b: START, turn: 0, c: 15, ep: -1, hm: 0 });
      return fromPos(p, 0, [p.key()], '', [0, 0], tuneOf(o));
    },
    moves(s) { return analyse(s).moves; },
    apply(s, m) {
      const p = load(s), us = s.turn;
      const im = encode(p, m);
      const cap = p.make(im);
      // repetition (FIDE 9.2.2): an en passant square only counts when the capture is actually legal (not pinned)
      if (p.ep >= 0 && !p.legal().some((x) => (x >> 15) & F_EP)) { p.z1 ^= ZE1[p.ep & 7]; p.z2 ^= ZE2[p.ep & 7]; p.ep = -1; }
      const pr = (s.pr || [0, 0]).slice();
      if ((im >> 12) & 7) pr[us]++;
      const key = p.key();
      return fromPos(p, (s.ply || 0) + 1, p.hm === 0 ? [key] : (s.h || []).concat(key), (s.x || '') + (cap ? toChar(cap) : ''), pr, s.tn);
    },
    result(s) { return analyse(s).res; },
    ai(s, level, rng) {
      const p = load(s), legal = p.legal();
      if (!legal.length) return null;
      if (legal.length === 1) return toMove(legal[0]);
      // Sandbox: err scales the chance of a random move and the noise, think the time budget (both 1 in the real game)
      const e = tn(s, 'err'), th = tn(s, 'think');
      if (e > 1 && rng.chance((e - 1) / 4)) return toMove(rng.pick(legal));
      if (level <= 0) {
        if (rng.chance(Math.min(1, 0.3 * e))) return toMove(rng.pick(legal));
        return toMove(think(p, s, 2, 150 * th, rng, 40 * e));
      }
      if (level === 1) return toMove(think(p, s, 4, 500 * th, rng, 12 * e));
      return toMove(think(p, s, 64, 900 * th, rng, 0));
    },
    /** Tests only: state from a FEN string. */
    fen(fen) {
      const [pl, side, cs, ep, hm] = fen.trim().split(/\s+/);
      const b = new Array(64).fill('.');
      pl.split('/').forEach((row, i) => { let f = 0; for (const c of row) { if (/\d/.test(c)) f += +c; else b[(7 - i) * 8 + f++] = c; } });
      let c = 0;
      if (cs && cs !== '-') { if (cs.includes('K')) c |= 1; if (cs.includes('Q')) c |= 2; if (cs.includes('k')) c |= 4; if (cs.includes('q')) c |= 8; }
      const e = ep && ep !== '-' ? (ep.charCodeAt(0) - 97) + (+ep[1] - 1) * 8 : -1;
      const p = load({ b: b.join(''), turn: side === 'b' ? 1 : 0, c, ep: e, hm: +hm || 0 });
      return fromPos(p, 0, [p.key()], '', [0, 0]);
    },
    /** Tests only: fast perft on the internal position. */
    perft(s, d) {
      const p = load(s);
      const go = (d) => { if (d === 0) return 1; const ms = p.legal(); if (d === 1) return ms.length; let n = 0; for (const m of ms) { p.make(m); n += go(d - 1); p.unmake(); } return n; };
      return go(d);
    },
  };

  /* ---------- AI: alpha-beta with iterative deepening ---------- */
  const VAL = [0, 100, 320, 330, 500, 900, 0];
  // piece-square tables for white, from a8 (index 0) to h1 (index 63)
  const PST = [null,
    [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
  ];
  const KING_END = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
  const PHASE = [0, 0, 1, 1, 2, 4, 0];

  /** Score from the side to move. */
  function evaluate(p) {
    const b = p.b;
    let sc = 0, phase = 0, bw = 0, bb = 0;
    for (let sq = 0; sq < 64; sq++) {
      const v = b[sq];
      if (!v) continue;
      const a = v > 0 ? v : -v, idx = v > 0 ? (7 - (sq >> 3)) * 8 + (sq & 7) : sq;
      phase += PHASE[a];
      if (a === K) continue;
      const x = VAL[a] + PST[a][idx];
      if (v > 0) { sc += x; if (a === B) bw++; } else { sc -= x; if (a === B) bb++; }
    }
    if (phase > 24) phase = 24;
    const kw = p.k[0], kb = p.k[1], iw = (7 - (kw >> 3)) * 8 + (kw & 7);
    sc += (PST[K][iw] * phase + KING_END[iw] * (24 - phase)) / 24;
    sc -= (PST[K][kb] * phase + KING_END[kb] * (24 - phase)) / 24;
    if (bw >= 2) sc += 30;
    if (bb >= 2) sc -= 30;
    return p.side ? -sc : sc;
  }

  const MATE = 100000;
  function think(p, s, maxD, budget, rng, noise) {
    const t0 = performance.now();
    let nodes = 0, stop = false;
    const best = new Map(); // position key → best move, only for move ordering
    const killers = [], hist = new Int32Array(64 * 64);
    const path = (s.h || []).map((k) => (k % 4294967296) | 0);
    const limit = quiet(s);

    const victim = (m) => { const fl = m >> 15; return fl & F_EP ? P : Math.abs(p.b[(m >> 6) & 63]); };
    function order(ms, ply, hm) {
      const sc = new Array(ms.length), kl = killers[ply] || [];
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i], v = victim(m), pr = (m >> 12) & 7;
        sc[i] = m === hm ? 1e7 : v ? 1e6 + VAL[v] * 10 - VAL[Math.abs(p.b[m & 63])] / 10 : pr ? 9e5 + VAL[pr] : m === kl[0] ? 8e5 : m === kl[1] ? 7e5 : hist[m & 4095];
      }
      return sc;
    }
    function pickNext(ms, sc, i) {
      let bi = i;
      for (let j = i + 1; j < ms.length; j++) if (sc[j] > sc[bi]) bi = j;
      if (bi !== i) { const t = ms[i]; ms[i] = ms[bi]; ms[bi] = t; const u = sc[i]; sc[i] = sc[bi]; sc[bi] = u; }
      return ms[i];
    }

    function qs(alpha, beta, ply) {
      if ((++nodes & 1023) === 0 && performance.now() - t0 > budget) stop = true;
      if (stop) return 0;
      const stand = evaluate(p);
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      if (ply > 30) return stand;
      const ms = p.gen([], true), sc = order(ms, ply, 0), us = p.side;
      for (let i = 0; i < ms.length; i++) {
        const m = pickNext(ms, sc, i);
        p.make(m);
        if (p.attacked(p.k[us], us ^ 1)) { p.unmake(); continue; }
        const v = -qs(-beta, -alpha, ply + 1);
        p.unmake();
        if (stop) return 0;
        if (v >= beta) return v;
        if (v > alpha) alpha = v;
      }
      return alpha;
    }

    function search(d, alpha, beta, ply) {
      if ((++nodes & 1023) === 0 && performance.now() - t0 > budget) stop = true;
      if (stop) return 0;
      if (p.hm >= limit) return 0;
      // repetition within the search tree or with the game counts as a draw
      for (let i = path.length - 3, lim = path.length - 1 - p.hm; i >= 0 && i >= lim; i -= 2) if (path[i] === p.z1) return 0;
      const us = p.side, check = p.attacked(p.k[us], us ^ 1);
      if (check && ply < 40) d++;
      if (d <= 0) return qs(alpha, beta, ply);
      const ms = p.gen([], false), hm = best.get(p.z1) || 0, sc = order(ms, ply, hm);
      let legal = 0, bestV = -Infinity, bestM = 0;
      const a0 = alpha;
      for (let i = 0; i < ms.length; i++) {
        const m = pickNext(ms, sc, i);
        p.make(m);
        if (p.attacked(p.k[us], us ^ 1)) { p.unmake(); continue; }
        legal++;
        path.push(p.z1);
        const v = -search(d - 1, -beta, -alpha, ply + 1);
        path.pop();
        p.unmake();
        if (stop) return 0;
        if (v > bestV) { bestV = v; bestM = m; }
        if (v > alpha) alpha = v;
        if (alpha >= beta) {
          if (!victim(m) && !((m >> 12) & 7)) {
            const kl = killers[ply] || (killers[ply] = [0, 0]);
            if (kl[0] !== m) { kl[1] = kl[0]; kl[0] = m; }
            hist[m & 4095] += d * d;
          }
          break;
        }
      }
      if (!legal) return check ? -MATE + ply : 0;
      if (bestV > a0) best.set(p.z1, bestM);
      return bestV;
    }

    // root: own loop so that after an aborted iteration we keep the best fully searched move
    let root = rng.shuffle(p.legal().slice());
    let bestMove = root[0];
    for (let d = 1; d <= maxD; d++) {
      let alpha = -Infinity, bm = 0, first = true;
      const scores = new Map();
      for (const m of root) {
        p.make(m);
        path.push(p.z1);
        let v = -search(d - 1, -Infinity, -alpha, 1);
        path.pop();
        p.unmake();
        if (stop) break;
        if (noise) v += (rng.next() - 0.5) * noise * 2;
        scores.set(m, v);
        if (v > alpha) { alpha = v; bm = m; }
        first = false;
      }
      // an aborted iteration may only replace the move if the previous best was already searched
      if (bm && (!stop || !first)) bestMove = bm;
      if (stop) break;
      root = root.slice().sort((a, b) => (b === bm) - (a === bm) || scores.get(b) - scores.get(a));
      if (Math.abs(alpha) > MATE - 1000) break;
      if (performance.now() - t0 > budget * 0.55) break; // the next depth would not fit anyway
    }
    return bestMove;
  }

  /* ---------- pieces as illustrations ---------- */
  const SHAPES = {
    p: '<path class="f" d="M14 31c1-6 3-9 3.5-12h5c.5 3 2.5 6 3.5 12z"/><rect class="f" x="15" y="17.5" width="10" height="3" rx="1.5"/><circle class="f" cx="20" cy="12" r="5"/><path class="hl" d="M17.4 10.4a3 3 0 0 1 2-1.8"/>',
    r: '<path class="f" d="M13.5 31L15 16h10l1.5 15z"/><path class="f" d="M12 8.5h3.6v3h2.6v-3h3.6v3h2.6v-3H28V16H12z"/><path class="hl" d="M16.5 19.5l-.6 8"/>',
    n: '<path class="f" d="M13 31c0-6 3-9 4.5-11.5-2.5 1-4.7 1.5-6 0-1-1.5-.5-3 1-4.5 2.5-2.5 4.5-5 5.5-8l2 2c5 0 8.5 4 8.5 11 0 4-1 7-1.5 11z"/><circle class="d" cx="19.6" cy="12.6" r=".9"/><path class="hl" d="M22 10.6c2.6.9 4.2 3.3 4.4 6.6"/>',
    b: '<path class="f" d="M14.5 31c1.5-5 3-8 3-10h5c0 2 1.5 5 3 10z"/><rect class="f" x="15.5" y="18.8" width="9" height="2.6" rx="1.3"/><path class="f" d="M20 7c-5.5 4.5-6 9-3.5 12h7c2.5-3 2-7.5-3.5-12z"/><circle class="f" cx="20" cy="5.4" r="1.8"/><path class="d" d="M22 10.6l-2.8 4"/><path class="hl" d="M17.6 11.4c-.8 1.2-1.1 2.4-1 3.4"/>',
    q: '<path class="f" d="M13.5 31l-2-16 4.3 7 .2-9 4 8 4-8 .2 9 4.3-7-2 16z"/><rect class="f" x="13" y="25.5" width="14" height="2.6" rx="1.3"/><circle class="f" cx="11.5" cy="14" r="2"/><circle class="f" cx="16" cy="12" r="2"/><circle class="f" cx="20" cy="10.8" r="2.1"/><circle class="f" cx="24" cy="12" r="2"/><circle class="f" cx="28.5" cy="14" r="2"/>',
    k: '<path class="f" d="M13.5 31c-1.5-7-2-13 1.5-14.5 2.5-1 4.5.5 5 2.5.5-2 2.5-3.5 5-2.5 3.5 1.5 3 7.5 1.5 14.5z"/><rect class="f" x="13" y="25.5" width="14" height="2.6" rx="1.3"/><path class="f" d="M18.6 6h2.8v2.6H24v2.8h-2.6v4.2h-2.8v-4.2H16V8.6h2.6z"/><path class="hl" d="M15 20c.2-1.2.8-1.9 1.6-2.1"/>',
  };
  const BASE = '<ellipse class="sh" cx="20" cy="36.4" rx="11" ry="2"/><rect class="f" x="10" y="30.5" width="20" height="5" rx="2"/>';
  const pieceSVG = (c) => BASE + SHAPES[c.toLowerCase()];
  /** Same pieces with fixed colours, for the game card. */
  const artPiece = (c, fill, det) => pieceSVG(c)
    .replace(/class="f"/g, `fill="${fill}" stroke="#231F2A" stroke-width="2" stroke-linejoin="round"`)
    .replace(/class="d"/g, `fill="${det}" stroke="${det}" stroke-width="1.6" stroke-linecap="round"`)
    .replace(/class="hl"/g, 'fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.4" stroke-linecap="round"')
    .replace(/class="sh"/g, 'fill="rgba(35,31,42,.25)"');

  const ART = '<rect x="1" y="1" width="46" height="46" rx="11" fill="#EE8E33" stroke="#231F2A" stroke-width="2" stroke-linejoin="round"/>'
    + '<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)"/>'
    + '<ellipse cx="24" cy="41" rx="17" ry="2.6" fill="rgba(35,31,42,.24)"/>'
    + '<g transform="translate(5 34) skewX(-20)"><rect x="0" y="0" width="36" height="6" rx="1.5" fill="#EBC48E" stroke="#231F2A" stroke-width="2"/>'
    + '<path d="M6 0h6v6H6zM18 0h6v6h-6zM30 0h4.5a1.5 1.5 0 0 1 1.5 1.5V6h-6z" fill="#A8743F"/></g>'
    + '<g transform="translate(-1.5 2.5) scale(.86)">' + artPiece('K', '#FBF6EA', '#231F2A') + '</g>'
    + '<g transform="translate(15.5 8.5) scale(.78)">' + artPiece('n', '#22324F', '#F6EBD3') + '</g>';

  /* ---------- extra facts for levels and achievements ---------- */
  let final = null;
  const seatOf = (info) => { const hs = info.players.map((p, i) => (p.ai || p.remote ? -1 : i)).filter((i) => i >= 0); return hs.length === 1 ? hs[0] : null; };
  const mySeat = (info) => (info.localSeat != null ? info.localSeat : seatOf(info));
  function collect() {
    if (!final) return {};
    const { s, info } = final, r = info.result || {}, me = mySeat(info);
    const vsAI = info.players.some((p) => p.ai);
    const d = { vsAI, reason: r.reason, draw: r.winner === -1 };
    if (me == null) return d;
    return Object.assign(d, { won: r.winner === me, myMoves: me === 0 ? Math.ceil(s.ply / 2) : Math.floor(s.ply / 2), promoted: !!(s.pr && s.pr[me]) });
  }

  const NAMES = { p: T('pawn', 'pion'), n: T('knight', 'paard'), b: T('bishop', 'loper'), r: T('rook', 'toren'), q: T('queen', 'dame'), k: T('king', 'koning') };
  const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const sqName = (i) => 'abcdefgh'[i & 7] + ((i >> 3) + 1);
  const isWhite = (c) => c !== '.' && c === c.toUpperCase();
  const REASON = {
    mate: T('Checkmate.', 'Schaakmat.'),
    stalemate: T('Stalemate: draw.', 'Pat: remise.'),
    material: T('Draw: not enough pieces to checkmate.', 'Remise: te weinig stukken om mat te zetten.'),
    fifty: T('Draw: 50 moves without a capture or pawn move.', 'Remise: 50 zetten zonder slaan of pionzet.'),
    repetition: T('Draw: the same position three times.', 'Remise: drie keer dezelfde stelling.'),
  };

  const game = App.registerBoardGame({
    id: 'chess', name: T('Chess', 'Schaken'), cat: 'board',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing.') }, { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with the draw rules (moves without a capture, repetitions) and the computer\'s mistakes and thinking time.', 'Zandbak: speel met de remiseregels (zetten zonder slaan, herhalingen) en de fouten en bedenktijd van de computer.') }, { by: 'IAMichan', date: '2026-12-12', what: T('Repetition: an en passant capture only makes a position different when it is legal.', 'Herhaling: een en-passantslag maakt een stelling alleen anders als hij mag.') }],
    desc: T('The classic strategy game: checkmate the other king.', 'Het klassieke denkspel: zet de koning van de ander mat.'),
    tags: 'chess schaak koning dame toren loper paard pion mat king queen rook bishop knight pawn checkmate',
    icon: '<path d="M7 20.5h11"/><path d="M8.6 20.5c0-3.6 1.6-5.6 3.4-7.1-1.6.7-3.4.9-4.3-.1-.8-1.1-.2-2.3 1-3.3C10.4 8.3 11.4 6.6 12 4.5l1.4 1.6c3.5.3 5.6 3.2 5.6 7.4 0 2.8-.5 5-1 7"/><path d="M12.6 9.1h.01"/>',
    art: ART,
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Move over the board', 'Over het bord bewegen') },
      { keys: ['Enter', 'Space'], pad: 'A', touch: T('Tap a piece, then a square', 'Tik op een stuk, dan op een vak'), do: T('Pick a piece, then a square', 'Kies een stuk, dan een vak') },
      { keys: 'Esc', touch: T('Tap the piece again', 'Tik nog eens op het stuk'), do: T('Drop the piece', 'Stuk loslaten') },
    ],
    help: T('<p>White moves first. Tap a piece, then tap one of the highlighted squares. You can also use the arrow keys and Enter or Space.</p>'
      + '<ul><li><b>King</b>: one square in any direction.</li><li><b>Queen</b>: as far as you like, straight and diagonally.</li><li><b>Rook</b>: straight.</li><li><b>Bishop</b>: diagonally.</li>'
      + '<li><b>Knight</b>: an L-shaped jump, and may jump over pieces.</li><li><b>Pawn</b>: one square forward, two from its starting row. Captures diagonally forward.</li></ul>'
      + '<h3>Special moves</h3><ul><li><b>Castling</b>: the king moves two squares towards a rook, and the rook jumps over it. Only allowed if neither king nor rook has moved, nothing stands between them and the king is not in, passing through or moving into check. Move the king two squares sideways.</li>'
      + '<li><b>En passant</b>: if a pawn moves two squares forward to land beside your pawn, you may capture it right away as if it had moved one square.</li>'
      + '<li><b>Promotion</b>: when a pawn reaches the far side, you choose a queen, rook, bishop or knight.</li></ul>'
      + '<h3>The end</h3><p>If your king is attacked, you are in <b>check</b> and must get out of it. If you can\'t, it is <b>checkmate</b> and you lose. '
      + 'It is a draw on <b>stalemate</b> (no legal move and not in check), too few pieces to checkmate, 50 moves per side without a capture or pawn move, or the same position three times.</p>',
      '<p>Wit begint. Tik een stuk aan en tik daarna op een van de gemarkeerde velden. Met de pijltjes en Enter of Spatie gaat het ook.</p>'
      + '<ul><li><b>Koning</b>: één veld in elke richting.</li><li><b>Dame</b>: zo ver je wilt, recht en schuin.</li><li><b>Toren</b>: recht.</li><li><b>Loper</b>: schuin.</li>'
      + '<li><b>Paard</b>: een L-sprong, en mag over stukken heen.</li><li><b>Pion</b>: één veld vooruit, vanaf de beginrij ook twee. Slaat schuin vooruit.</li></ul>'
      + '<h3>Bijzondere zetten</h3><ul><li><b>Rokeren</b>: koning twee velden naar een toren, de toren springt erover. Mag alleen als koning en toren nog niet bewogen hebben, er niets tussen staat en de koning niet in, door of naar schaak gaat. Zet de koning twee velden opzij.</li>'
      + '<li><b>En passant</b>: zet een pion twee velden vooruit naast jouw pion, dan mag je hem direct daarna slaan alsof hij één veld had gezet.</li>'
      + '<li><b>Promotie</b>: bereikt een pion de overkant, dan kies je een dame, toren, loper of paard.</li></ul>'
      + '<h3>Einde</h3><p>Staat je koning aangevallen, dan sta je <b>schaak</b> en moet je dat opheffen. Kan dat niet, dan is het <b>schaakmat</b> en verlies je. '
      + 'Remise is het bij <b>pat</b> (geen zet en niet schaak), te weinig stukken om mat te zetten, 50 zetten per kant zonder slaan of pionzet, of drie keer dezelfde stelling.</p>'),
    players: { min: 2, max: 2 },
    tune: TUNE,
    achievements: [
      { id: 'quickmate', name: T('Lightning Mate', 'Bliksemmat'), desc: T('Checkmate the computer in fewer than 20 moves.', 'Zet de computer mat in minder dan 20 zetten.'), icon: 'bolt', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.reason === 'mate' && e.data.myMoves < 20) },
      { id: 'promotion', name: T('Promotion', 'Promotie'), desc: T('Win a game in which you promoted a pawn.', 'Win een potje waarin je een pion hebt laten promoveren.'), icon: 'crown', test: (e) => !!(e.data && e.data.won && e.data.promoted) },
      { id: 'master', name: T('Grandmaster', 'Grootmeester'), desc: T('Beat the hard computer.', 'Win van de moeilijke computer.'), icon: 'trophy', test: (e) => !!(e.data && e.data.vsAI && e.data.won && String(e.options && e.options.ai) === '2') },
      { id: 'draw', name: T('Tough Defender', 'Taaie verdediger'), desc: T('Draw against the hard computer.', 'Speel remise tegen de moeilijke computer.'), icon: 'medal', test: (e) => !!(e.data && e.data.vsAI && e.data.draw && String(e.options && e.options.ai) === '2') },
    ],
    rules,
    css: `
    .ch { width: min(100%, 460px); display: flex; flex-direction: column; gap: 8px; }
    .ch-cap { display: flex; align-items: center; gap: 0; min-height: 22px; font-size: 13px; font-weight: 620; color: var(--muted); font-variant-numeric: tabular-nums; }
    .ch-cap svg { width: 20px; height: 20px; margin-right: -6px; flex: none; }
    .ch-cap span { margin-left: 10px; }
    .ch-frame { position: relative; padding: 8px; border-radius: 14px; border: 2px solid var(--ill-ink);
      background: repeating-linear-gradient(94deg, transparent 0 10px, rgba(60, 30, 5, .13) 10px 12px, transparent 12px 21px, rgba(255, 230, 190, .1) 21px 23px), var(--p-wood-d);
      box-shadow: 0 5px 0 #7E5530, 0 5px 0 2px var(--ill-ink), 0 12px 0 2px var(--ill-shadow); margin-bottom: 10px; }
    .ch-grid { display: grid; grid-template-columns: repeat(8, 1fr); aspect-ratio: 1; border: 2px solid var(--ill-ink); border-radius: 4px; overflow: hidden; }
    .ch-sq { position: relative; border: 0; padding: 0; margin: 0; min-width: 0; min-height: 0; aspect-ratio: 1; background: var(--p-cream); cursor: default; display: grid; place-items: center; outline: none; }
    .ch-sq.dk { background: var(--p-wood); }
    .ch-sq.can { cursor: pointer; }
    .ch-sq.last::before { content: ""; position: absolute; inset: 0; background: color-mix(in srgb, var(--p-yellow) 55%, transparent); }
    .ch-sq.sel::before { content: ""; position: absolute; inset: 0; background: color-mix(in srgb, var(--p-teal) 45%, transparent); }
    .ch-sq.chk::before { content: ""; position: absolute; inset: 0; background: radial-gradient(circle, var(--p-red) 0 35%, color-mix(in srgb, var(--p-red) 40%, transparent) 70%, transparent 72%); }
    .ch-sq.tg::after { content: ""; position: absolute; width: 30%; aspect-ratio: 1; border-radius: 50%; background: rgba(35, 31, 42, .3); z-index: 2; pointer-events: none; }
    .ch-sq.tg.x::after { width: 86%; background: transparent; box-shadow: inset 0 0 0 4px rgba(35, 31, 42, .32); }
    .ch-sq:focus-visible { box-shadow: inset 0 0 0 3px var(--p-blue); z-index: 3; }
    .ch-sq svg { position: relative; width: 92%; height: 92%; z-index: 1; pointer-events: none; }
    .ch-sq svg.mv { animation: ch-land .25s var(--ease); }
    .ch-co { position: absolute; font-size: 9px; font-weight: 700; line-height: 1; color: rgba(35, 31, 42, .55); pointer-events: none; z-index: 2; }
    .ch-co.r { left: 2px; top: 2px; } .ch-co.f { right: 2px; bottom: 2px; }
    .ch-pc .f { stroke: var(--ill-ink); stroke-width: 2; stroke-linejoin: round; }
    .ch-pc.w .f { fill: var(--p-paper); } .ch-pc.b .f { fill: var(--p-navy); }
    .ch-pc .d { stroke-width: 1.6; stroke-linecap: round; }
    .ch-pc.w .d { fill: var(--ill-ink); stroke: var(--ill-ink); } .ch-pc.b .d { fill: var(--p-cream); stroke: var(--p-cream); }
    .ch-pc .hl { fill: none; stroke: rgba(255, 255, 255, .6); stroke-width: 1.4; stroke-linecap: round; }
    .ch-pc.w .hl { stroke: rgba(255, 255, 255, .9); }
    .ch-pc .sh { fill: rgba(35, 31, 42, .25); stroke: none; }
    .ch-promo { position: absolute; inset: 0; display: none; place-items: center; background: rgba(35, 31, 42, .45); border-radius: 12px; z-index: 5; }
    .ch-promo.on { display: grid; }
    .ch-promo > div { display: flex; gap: 6px; padding: 10px; background: var(--surface); border: 2px solid var(--ill-ink); border-radius: 14px; box-shadow: 0 6px 0 var(--ill-shadow); }
    .ch-promo button { width: 56px; height: 56px; border: 2px solid var(--line); border-radius: 10px; background: var(--p-cream); cursor: pointer; padding: 2px; display: grid; place-items: center; }
    .ch-promo button:hover, .ch-promo button:focus-visible { border-color: var(--ill-ink); outline: none; }
    .ch-promo svg { width: 100%; height: 100%; }
    .ch-status { font-size: 14px; color: var(--muted); text-align: center; min-height: 20px; }
    .ch-status b { color: var(--ink); }
    .ch-status .ck { color: var(--bad); font-weight: 680; }
    @keyframes ch-land { 0% { transform: translateY(-10%) scale(1.12); } 100% { transform: none; } }
    @media (prefers-reduced-motion: reduce) { .ch-sq svg.mv { animation: none; } }
    `,
    view: {
      mount(el, api) {
        const { h } = api.ctx;
        final = null;
        const pc = (c, cls) => { const s = api.ctx.svg(pieceSVG(c), 'ch-pc ' + (isWhite(c) ? 'w' : 'b') + (cls ? ' ' + cls : ''), '0 0 40 40'); s.setAttribute('stroke-width', '0'); s.setAttribute('aria-hidden', 'true'); return s; };

        const grid = h('div', { class: 'ch-grid board', role: 'group', 'aria-label': T('Chessboard', 'Schaakbord') });
        const cells = [];
        for (let d = 0; d < 64; d++) {
          const c = h('button', { class: 'ch-sq', tabindex: d === 0 ? '0' : '-1', onclick: () => tap(d) });
          cells.push(grid.appendChild(c));
        }
        const promo = h('div', { class: 'ch-promo', onclick: (e) => { if (e.target === promo) closePromo(); } });
        const frame = h('div', { class: 'ch-frame' }, grid, promo);
        const capTop = h('div', { class: 'ch-cap' }), capBot = h('div', { class: 'ch-cap' });
        const status = h('div', { class: 'ch-status', 'aria-live': 'polite' });
        el.appendChild(h('div', { class: 'ch' }, capTop, frame, capBot, status));

        let S = api.state, I = null, sel = -1, cursor = -1, flip = null, lastS = null, pending = null;
        const sqAt = (d) => { const r = d >> 3, c = d & 7; return flip ? r * 8 + (7 - c) : (7 - r) * 8 + c; };
        const dispOf = (sq) => { for (let d = 0; d < 64; d++) if (sqAt(d) === sq) return d; return 0; };
        const movesFrom = (sq) => (I && I.myTurn ? api.legal(S).filter((m) => m.f === sq) : []);

        function tap(d) {
          if (!I) return;
          const sq = sqAt(d);
          cursor = d;
          if (!I.myTurn) return draw();
          if (sel >= 0) {
            const ms = movesFrom(sel).filter((m) => m.t === sq);
            if (ms.length) {
              if (ms.length > 1) return openPromo(ms);
              sel = -1;
              api.move(ms[0]);
              return;
            }
          }
          const c = S.b[sq];
          sel = c !== '.' && isWhite(c) === (S.turn === 0) && movesFrom(sq).length && sel !== sq ? sq : -1;
          draw();
        }
        function openPromo(ms) {
          pending = ms;
          const white = S.turn === 0;
          const box = h('div', null, ...['q', 'r', 'b', 'n'].map((k) => {
            const m = ms.find((x) => x.p === k);
            return h('button', { 'aria-label': T('Promote to ', 'Promoveer tot ') + NAMES[k], onclick: () => { closePromo(); sel = -1; api.move(m); } }, pc(white ? k.toUpperCase() : k));
          }));
          promo.replaceChildren(box);
          promo.classList.add('on');
          box.firstChild.focus();
        }
        function closePromo() {
          if (!pending) return;
          pending = null;
          promo.classList.remove('on');
          promo.replaceChildren();
          if (cursor >= 0) cells[cursor].focus();
        }
        promo.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closePromo(); } });
        grid.addEventListener('keydown', (e) => {
          const k = e.key;
          if (k === 'Escape') { if (sel < 0) return; e.preventDefault(); sel = -1; draw(); return; }
          const dd = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 }[k];
          if (dd == null) return;
          e.preventDefault();
          let d = Math.max(cursor, 0);
          const r = d >> 3, c = d & 7;
          if ((dd === -8 && r === 0) || (dd === 8 && r === 7) || (dd === -1 && c === 0) || (dd === 1 && c === 7)) return;
          d += dd;
          cursor = d;
          cells.forEach((x, i) => x.setAttribute('tabindex', i === d ? '0' : '-1'));
          cells[d].focus();
        });

        function capBar(bar, side) {
          // pieces this side has captured (so of the other colour) and the material difference
          const took = (S.x || '').split('').filter((c) => isWhite(c) !== (side === 0)).sort((a, b) => WORTH[b.toLowerCase()] - WORTH[a.toLowerCase()]);
          let diff = 0;
          for (const c of S.b) if (c !== '.') diff += (isWhite(c) ? 1 : -1) * WORTH[c.toLowerCase()];
          if (side === 1) diff = -diff;
          const key = took.join('') + diff;
          if (bar._k === key) return;
          bar._k = key;
          bar.replaceChildren(...took.map((c) => pc(c)), ...(diff > 0 ? [h('span', null, '+' + diff)] : []));
          bar.setAttribute('aria-label', (side === 0 ? T('White', 'Wit') : T('Black', 'Zwart')) + T(' captured: ', ' sloeg: ') + (took.map((c) => NAMES[c.toLowerCase()]).join(', ') || T('nothing', 'niets')));
        }

        function draw() {
          if (!I) return;
          const a = analyse(S);
          const targets = sel >= 0 ? movesFrom(sel) : [];
          const tset = new Set(targets.map((m) => m.t));
          const last = I.last && typeof I.last === 'object' ? I.last : null;
          const canSel = I.myTurn, animSq = last && S !== lastS ? last.t : -1;
          cells.forEach((cell, d) => {
            const sq = sqAt(d), c = S.b[sq], r = sq >> 3, f = sq & 7;
            cell.className = 'ch-sq' + ((r + f) % 2 === 0 ? ' dk' : '');
            if (last && (sq === last.f || sq === last.t)) cell.classList.add('last');
            if (sq === sel) cell.classList.add('sel');
            if (a.check && sq === a.king) cell.classList.add('chk');
            if (tset.has(sq)) { cell.classList.add('tg'); if (c !== '.' || (sq === S.ep && S.b[sel].toLowerCase() === 'p')) cell.classList.add('x'); }
            const mine = c !== '.' && isWhite(c) === (S.turn === 0);
            if (canSel && (tset.has(sq) || mine)) cell.classList.add('can');
            const k = c + (flip ? 1 : 0), moved = sq === animSq;
            if (cell._k !== k || moved) {
              const kids = [];
              if (c !== '.') kids.push(pc(c, moved ? 'mv' : ''));
              if (d % 8 === 0) kids.push(h('span', { class: 'ch-co r' }, String(r + 1)));
              if (d >= 56) kids.push(h('span', { class: 'ch-co f' }, 'abcdefgh'[f]));
              cell.replaceChildren(...kids);
              cell._k = k;
            }
            cell.setAttribute('aria-label', sqName(sq) + (c === '.' ? '' : ', ' + (isWhite(c) ? T('white ', 'witte ') : T('black ', 'zwarte ')) + NAMES[c.toLowerCase()]) + (sq === sel ? T(', selected', ', gekozen') : '') + (tset.has(sq) ? T(', can move here', ', kan hierheen') : ''));
            cell.setAttribute('tabindex', d === Math.max(cursor, 0) ? '0' : '-1');
          });
          lastS = S;
          const topSide = flip ? 0 : 1;
          capBar(capTop, topSide); capBar(capBot, 1 - topSide);

          const res = I.result, col = (t) => (t === 0 ? T('White', 'Wit') : T('Black', 'Zwart'));
          const names = I.players.map((p) => p.name);
          if (res) {
            // the draw rules can differ in the Sandbox: name the numbers of this round
            const why = res.reason === 'fifty' ? T('Draw: ' + tn(S, 'fifty') + ' moves without a capture or pawn move.', 'Remise: ' + tn(S, 'fifty') + ' zetten zonder slaan of pionzet.')
              : res.reason === 'repetition' && tn(S, 'rep') !== 3 ? T('Draw: the same position ' + tn(S, 'rep') + ' times.', 'Remise: ' + tn(S, 'rep') + ' keer dezelfde stelling.') : REASON[res.reason];
            status.replaceChildren(h('b', null, why || ''), res.winner >= 0 ? ' ' + col(res.winner) + ' (' + names[res.winner] + T(') wins.', ') wint.') : '');
          } else {
            status.replaceChildren(a.check ? h('span', { class: 'ck' }, T('Check! ', 'Schaak! ')) : '', h('b', null, col(S.turn)), ' (' + names[S.turn] + T(') to move', ') aan zet'),
              last ? ' · ' + sqName(last.f) + '-' + sqName(last.t) + (last.p ? '=' + last.p.toUpperCase() : '') : '');
          }
        }

        return {
          render(s, info) {
            if (s !== S) { sel = -1; if (pending) closePromo(); }
            S = s; I = info;
            if (info.over) final = { s, info };
            const seat = mySeat(info);
            const nf = seat === 1;
            if (nf !== flip) { flip = nf; cursor = dispOf(flip ? 52 : 12); cells.forEach((c) => { c._k = null; }); }
            if (!info.myTurn) sel = -1;
            draw();
          },
        };
      },
    },
  });

  /* Shared with Chess Puzzles (js/games/chess-puzzles.js): rules engine, pieces and the board CSS. */
  App.chess = { Pos, load, boardStr, toMove, encode, pieceSVG, artPiece, css: game.css, NAMES, sqName, isWhite };

  /* Pass extra facts to the game on finish (levels and achievements read them as data). */
  const mount0 = game.mount;
  game.mount = function (root, ctx) {
    const c = Object.create(ctx);
    c.finish = (o) => ctx.finish(Object.assign({}, o, { data: Object.assign({}, o && o.data, collect()) }));
    return mount0.call(this, root, c);
  };
})();
