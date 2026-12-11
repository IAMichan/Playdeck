import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { skipIntros, loadGames } from './helpers.mjs';

/* Rules of chess (FIDE), the chess puzzle bank, checkers (FMJD international and WCDF English) and Go against their
   official rules. The rules are pure, so these tests call them directly. */

async function open(page, ids) {
  await skipIntros(page);
  await page.goto('./');
  await loadGames(page, ids);
}

test.describe('chess (FIDE)', () => {
  test('move generation: perft of standard test positions', async ({ page }) => {
    await open(page, ['chess']);
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('chess').rules;
      return [
        R.perft(R.fen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), 3),
        R.perft(R.fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 2),
        R.perft(R.fen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 3),
        R.perft(R.fen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), 2),
        R.perft(R.fen('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8'), 2),
      ];
    });
    expect(r).toEqual([8902, 2039, 2812, 264, 1486]);
  });

  test('castling, en passant and promotion', async ({ page }) => {
    await open(page, ['chess']);
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('chess').rules;
      const sq = (n) => (n.charCodeAt(0) - 97) + (+n[1] - 1) * 8;
      const has = (s, u) => R.moves(s).some((m) => m.f === sq(u.slice(0, 2)) && m.t === sq(u.slice(2, 4)) && (m.p || '') === (u[4] || ''));
      const go = (s, u) => R.apply(s, { f: sq(u.slice(0, 2)), t: sq(u.slice(2, 4)), p: u[4] });
      // the f1 square is attacked by the bishop on c4: no short castling; long castling is fine
      const through = R.fen('r3k2r/8/8/8/2b5/8/8/R3K2R w KQkq - 0 1');
      // in check: no castling at all
      const inCheck = R.fen('r3k2r/8/8/8/8/8/4r3/R3K2R w KQ - 0 1');
      // a rook that moved and came back has lost its right
      let back = R.fen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
      back = go(go(go(go(back, 'h1h2'), 'a8a7'), 'h2h1'), 'a7a8');
      // en passant only right away
      let ep = R.fen('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
      ep = go(ep, 'd7d5');
      const epNow = has(ep, 'e5d6');
      const epLater = has(go(go(ep, 'e1d1'), 'e8d8'), 'e5d6');
      // en passant that would expose the own king: illegal, and the position counts as one without en passant
      const pinned = go(R.fen('7k/2p5/8/KP5r/8/8/8/8 b - - 0 1'), 'c7c5');
      const promo = R.moves(R.fen('7k/P7/8/8/8/8/8/K7 w - - 0 1')).filter((m) => m.f === sq('a7')).map((m) => m.p).sort();
      return {
        shortThrough: has(through, 'e1g1'), longOk: has(through, 'e1c1'),
        inCheck: has(inCheck, 'e1g1') || has(inCheck, 'e1c1'),
        backShort: has(back, 'e1g1'), backLong: has(back, 'e1c1'),
        epNow, epLater, pinnedEp: pinned.ep, pinnedCan: has(pinned, 'b5c6'), promo,
      };
    });
    expect(r).toEqual({ shortThrough: false, longOk: true, inCheck: false, backShort: false, backLong: true, epNow: true, epLater: false, pinnedEp: -1, pinnedCan: false, promo: ['b', 'n', 'q', 'r'] });
  });

  test('the end: mate, stalemate, dead positions, fifty moves and threefold repetition', async ({ page }) => {
    await open(page, ['chess']);
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('chess').rules;
      const sq = (n) => (n.charCodeAt(0) - 97) + (+n[1] - 1) * 8;
      const go = (s, u) => R.apply(s, { f: sq(u.slice(0, 2)), t: sq(u.slice(2, 4)), p: u[4] });
      const res = (fen) => R.result(R.fen(fen));
      let rep = R.setup(App.makeRng(1), {});
      for (const u of ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1']) rep = go(rep, u);
      const before = R.result(rep);
      rep = go(rep, 'f6g8');
      return {
        mate: res('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1'),
        stalemate: res('7k/8/6QK/8/8/8/8/8 b - - 0 1'),
        kk: res('7k/8/8/8/8/8/8/K7 w - - 0 1'),
        kbk: res('7k/8/8/8/8/8/8/KB6 w - - 0 1'),
        knnk: res('7k/8/8/8/8/8/8/KNN5 w - - 0 1'),
        bishopsSame: res('6bk/8/8/8/8/8/8/KB6 w - - 0 1'),
        bishopsOther: res('5b1k/8/8/8/8/8/8/KB6 w - - 0 1'),
        knVkn: res('6nk/8/8/8/8/8/8/KN6 w - - 0 1'),
        fifty: R.result(go(R.fen('7k/8/8/8/8/8/8/R6K w - - 99 1'), 'a1a2')),
        mateOnHundred: R.result(go(R.fen('7k/8/6K1/8/8/8/8/R7 w - - 99 1'), 'a1a8')),
        before, rep: R.result(rep),
      };
    });
    expect(r.mate).toEqual({ winner: 0, reason: 'mate' });
    expect(r.stalemate).toEqual({ winner: -1, reason: 'stalemate' });
    for (const k of ['kk', 'kbk', 'bishopsSame']) expect(r[k], k).toEqual({ winner: -1, reason: 'material' });
    for (const k of ['knnk', 'bishopsOther', 'knVkn']) expect(r[k], k).toBeNull(); // mate is still possible
    expect(r.fifty).toEqual({ winner: -1, reason: 'fifty' });
    expect(r.mateOnHundred).toEqual({ winner: 0, reason: 'mate' });
    expect(r.before).toBeNull();
    expect(r.rep).toEqual({ winner: -1, reason: 'repetition' });
  });
});

test.describe('chess puzzles', () => {
  test('every puzzle in the bank is a legal position with a legal solution and a unique key move', async ({ page }) => {
    test.setTimeout(120_000);
    const src = fs.readFileSync(new URL('../js/games/chess-puzzles.js', import.meta.url), 'utf8');
    const start = src.indexOf('const BANK = ') + 'const BANK = '.length;
    const bank = Function('return ' + src.slice(start, src.indexOf('\n  };', start) + 4))();
    await open(page, ['chess', 'chess-puzzles']);
    const errors = await page.evaluate((bank) => {
      const CH = App.chess, out = [];
      const board = (fen) => { const b = Array(64).fill('.'); fen.split(' ')[0].split('/').forEach((row, i) => { let f = 0; for (const c of row) { if (/\d/.test(c)) f += +c; else b[(7 - i) * 8 + f++] = c; } }); return b; };
      const sq = (n) => (n.charCodeAt(0) - 97) + (+n[1] - 1) * 8;
      const mateIn = (p, n) => p.legal().some((m) => { p.make(m); const ok = defLoses(p, n); p.unmake(); return ok; });
      function defLoses(p, n) {
        const rs = p.legal();
        if (!rs.length) return p.inCheck();
        if (n === 1) return false;
        return rs.every((r) => { p.make(r); const ok = mateIn(p, n - 1); p.unmake(); return ok; });
      }
      for (const tier of [1, 2, 3]) bank[tier].forEach(([fen, line], i) => {
        const id = tier + '/' + i, b = board(fen), side = fen.endsWith(' b') ? 1 : 0, cnt = (c) => b.filter((x) => x === c).length;
        if (cnt('K') !== 1 || cnt('k') !== 1 || b.some((c, j) => /p/i.test(c) && (j < 8 || j >= 56)) || cnt('P') > 8 || cnt('p') > 8) out.push(id + ' position');
        if (CH.load({ b: b.join(''), turn: 1 - side, c: 0, ep: -1, hm: 0 }).inCheck()) out.push(id + ' side not to move in check');
        const p = CH.load({ b: b.join(''), turn: side, c: 0, ep: -1, hm: 0 }), moves = line.split(' ');
        if (moves.length !== tier * 2 - 1) out.push(id + ' length');
        for (const u of moves) {
          const m = p.legal().find((x) => { const t = CH.toMove(x); return t.f === sq(u.slice(0, 2)) && t.t === sq(u.slice(2, 4)) && (t.p || '') === (u[4] || ''); });
          if (m == null) { out.push(id + ' illegal ' + u); return; }
          p.make(m);
        }
        if (!(p.inCheck() && !p.legal().length)) out.push(id + ' no mate');
        // the key move (from and to square) is the only one that forces mate in time
        const q = CH.load({ b: b.join(''), turn: side, c: 0, ep: -1, hm: 0 });
        const keys = new Set();
        for (const m of q.legal()) { q.make(m); if (defLoses(q, tier)) { const t = CH.toMove(m); keys.add(CH.sqName(t.f) + CH.sqName(t.t)); } q.unmake(); }
        if (keys.size !== 1 || !keys.has(moves[0].slice(0, 4))) out.push(id + ' key ' + [...keys].join(','));
      });
      return out;
    }, bank);
    expect(errors).toEqual([]);
  });
});

test.describe('checkers', () => {
  test('who moves first: light in international draughts (FMJD), dark in English checkers (WCDF)', async ({ page }) => {
    await open(page, ['checkers']);
    const r = await page.evaluate(() => {
      const R = App.byId.checkers.rules, rng = App.makeRng(1);
      const intl = R.setup(rng, { variant: 'intl' }), eng = R.setup(rng, { variant: 'eng' });
      return { intl: intl.turn, eng: eng.turn, engMoves: R.moves(eng).every((p) => eng.b[p[0]] < 0), engPieces: [eng.b.filter((x) => x > 0).length, eng.b.filter((x) => x < 0).length] };
    });
    expect(r).toEqual({ intl: 0, eng: 1, engMoves: true, engPieces: [12, 12] });
  });

  test('international: a man passing the far row during a capture stays a man; a piece is never jumped twice', async ({ page }) => {
    await open(page, ['checkers']);
    const r = await page.evaluate(() => {
      const R = App.byId.checkers.rules;
      const st = (pieces) => { const b = Array(100).fill(0); for (const [i, x] of pieces) b[i] = x; return { n: 10, v: 'intl', b, turn: 0, hm: 0, h: [1], ply: 0, cap: [0, 0], kg: [0, 0], mx: [0, 0] }; };
      const through = st([[21, 1], [12, -1], [14, -1], [90, -1]]);
      const m = R.moves(through), after = R.apply(through, m[0]);
      // a flying king next to four pieces in a ring: each piece may be taken only once (Turkish strike)
      const ring = st([[90, 2], [72, -1], [32, -1], [36, -1], [76, -1], [9, -1]]);
      const rm = R.moves(ring);
      return { m, man: after.b[25], caps: R.apply(ring, rm[0]).b.filter((x) => x < 0).length, len: rm[0].length };
    });
    expect(r.m).toEqual([[21, 3, 25]]);
    expect(r.man).toBe(1);
    expect(r.len).toBeGreaterThan(1);
    expect(r.caps).toBe(5 - (r.len - 1));
  });
});

test.describe('go', () => {
  test('captures, suicide, ko and two passes', async ({ page }) => {
    await open(page, ['go']);
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('go').rules, P = (row, c) => row * 9 + c;
      const mk = (rows, turn, o = {}) => Object.assign(R.setup(App.makeRng(1), o), { b: rows.join('').replace(/\./g, '0').replace(/X/g, '1').replace(/O/g, '2'), turn });
      const E = '.........';
      let s = mk(['.XO......', 'X.XO.....', '.XO......', E, E, E, E, E, E], 1);
      s = R.apply(s, P(1, 1));
      const koNow = R.valid(s, P(1, 2));
      const koLater = R.valid(R.apply(R.apply(s, P(8, 8)), P(8, 0)), P(1, 2));
      const suicide = R.valid(mk(['.X.......', 'X........', E, E, E, E, E, E, E], 1), 0);
      // a stone without liberties is fine when it captures
      const capture = mk(['.OX......', 'OX.......', E, E, E, E, E, E, E], 0);
      const capOk = R.valid(capture, 0) && R.apply(capture, 0).b.slice(0, 2) === '10';
      let end = mk([E, E, E, E, E, E, E, E, E], 0);
      end = R.apply(R.apply(end, -1), -1);
      const ph = end.ph;
      end = R.apply(R.apply(end, { ok: 1 }), { ok: 1 });
      return { koNow, koLater, suicide, capOk, ph, res: R.result(end), cap: R.apply(capture, 0).cap };
    });
    expect(r).toEqual({ koNow: false, koLater: true, suicide: false, capOk: true, ph: 'mark', res: { winner: 1 }, cap: [1, 0] });
  });
});
