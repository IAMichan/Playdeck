import { test, expect } from '@playwright/test';
import { skipIntros, loadGames } from './helpers.mjs';

/* Official rules of the classic board games, checked straight on their pure rules (App.turnbased.def(id).rules):
   backgammon, ludo, mill, mancala, reversi, four in a row, tic-tac-toe and dots and boxes. */

async function openRules(page, id) {
  await skipIntros(page);
  await page.goto('./#/' + id);
  await loadGames(page, [id]);
}

test.describe('official rules of the classic board games', () => {
  test('backgammon: both dice must be played when possible, a double is four moves', async ({ page }) => {
    await openRules(page, 'backgammon');
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('backgammon').rules;
      const s0 = R.setup(App.makeRng(3), { match: 1, cube: 'off' });
      const at = (over) => Object.assign({}, s0, { phase: 'move', open: null, skip: null }, over);
      // one checker on 8, the 2-point blocked: the 6 can only be played after the 1 (8 → 7 → 1)
      const b = Array(24).fill(0); b[7] = 1; b[1] = -2; b[23] = -13;
      const both = R.moves(at({ b, bar: [0, 0], off: [14, 0], turn: 0, dice: [6, 1] })).map((m) => m.s);
      const onlySix = R.valid(at({ b, bar: [0, 0], off: [14, 0], turn: 0, dice: [6, 1] }), { t: 'm', s: [[8, 1]] });
      const dbl = R.moves(at({ b: s0.b.slice(), bar: [0, 0], off: [0, 0], turn: 0, dice: [2, 2] }));
      return { both, onlySix, dbl: [dbl.length > 0, dbl.every((m) => m.s.length === 4 && m.s.every((st) => st[1] === 2))] };
    });
    expect(r.both).toEqual([[[8, 1], [7, 6]]]);
    expect(r.onlySix).toBe(false);
    expect(r.dbl).toEqual([true, true]);
  });

  test('ludo: a six rolls again, the third six in a row ends the turn without a move', async ({ page }) => {
    await openRules(page, 'ludo');
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('ludo').rules;
      const s0 = R.setup(App.makeRng(5), {}, 2);
      // find a roll counter that rolls a six for this seed
      let n = 0;
      while (R.die(s0.seed, n) !== 6) n++;
      const tok = [[10, -1, -1, -1], [-1, -1, -1, -1]];
      const third = R.apply(Object.assign({}, s0, { tok, n, sixes: 2 }), { t: 'roll' });
      const first = R.apply(Object.assign({}, s0, { tok, n, sixes: 0 }), { t: 'roll' });
      const moved = R.apply(first, { t: 'm', k: 0 });
      const off = R.apply(Object.assign({}, s0, { tok, n, sixes: 2, three: false }), { t: 'roll' });
      return { third: [third.turn, third.phase, third.tok[0][0]], first: [first.turn, first.phase], moved: [moved.turn, moved.phase, moved.tok[0][0]], off: [off.turn, off.phase] };
    });
    expect(r.third).toEqual([1, 'roll', 10]);
    expect(r.first).toEqual([0, 'move']);
    expect(r.moved).toEqual([0, 'roll', 16]);
    expect(r.off).toEqual([0, 'move']);
  });

  test('mill: a piece in a mill is safe unless every piece stands in a mill; two pieces lose', async ({ page }) => {
    await openRules(page, 'mill');
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('mill').rules;
      const s0 = R.setup(App.makeRng(1), { variant: 'nine' });
      // white closes 0-1-2 by moving 9 → 1; black has a mill on 16-17-18 and a loose piece on 12
      const b = Array(24).fill(-1);
      b[0] = 0; b[2] = 0; b[9] = 0; b[5] = 0; b[16] = 1; b[17] = 1; b[18] = 1; b[12] = 1;
      const s = Object.assign({}, s0, { b, hand: [0, 0], turn: 0 });
      const takes = [...new Set(R.moves(s).filter((m) => m.f === 9 && m.t === 1).map((m) => m.x))];
      b[12] = -1;
      const all = [...new Set(R.moves(Object.assign({}, s, { b })).filter((m) => m.f === 9 && m.t === 1).map((m) => m.x))].sort((a, c) => a - c);
      const two = Array(24).fill(-1); two[0] = 0; two[2] = 0; two[9] = 0; two[16] = 1; two[18] = 1;
      return { takes, all, lost: R.result(Object.assign({}, s0, { b: two, hand: [0, 0], turn: 1 })) };
    });
    expect(r.takes).toEqual([12]);
    expect(r.all).toEqual([16, 17, 18]);
    expect(r.lost).toEqual({ winner: 0, reason: 'taken' });
  });

  test('mancala: sowing skips the opponent\'s store, and the last seeds go to their own side\'s store', async ({ page }) => {
    await openRules(page, 'mancala');
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('mancala').rules;
      const s0 = R.setup(App.makeRng(1), { seeds: 4 });
      // 13 seeds from pit 0: a full lap past both sides, never into store 13, the last seed back in the emptied pit 0
      const p = [13, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 0];
      const lap = R.apply(Object.assign({}, s0, { p }), 0);
      // player 1 empties their last pit into their store: player 0's seeds are swept into store 6
      const q = [2, 0, 3, 0, 0, 0, 10, 0, 0, 0, 0, 0, 1, 20];
      const end = R.apply(Object.assign({}, s0, { p: q, turn: 1 }), 12);
      return { lap: [lap.p[13], lap.p[6], lap.p[0], lap.p[12]], end: [end.p[6], end.p[13], R.result(end)] };
    });
    // the last seed lands in the emptied pit 0 and captures itself and the 2 seeds in pit 12 (store 6: 1 sown + 3)
    expect(r.lap).toEqual([0, 1 + 3, 0, 0]);
    expect(r.end).toEqual([15, 21, { winner: 1 }]);
  });

  test('reversi: the standard start, a pass when stuck and the end when nobody can move', async ({ page }) => {
    await openRules(page, 'reversi');
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('reversi').rules;
      const s0 = R.setup(App.makeRng(1), {});
      const start = [s0.b[27], s0.b[28], s0.b[35], s0.b[36], s0.b.filter((v) => v != null).length, R.moves(s0).sort((a, c) => a - c)];
      // player 0 has no move, player 1 still does: no result, the engine passes
      const b = Array(64).fill(null); b[0] = 1; b[1] = 0; b[2] = 0;
      const stuck = Object.assign({}, s0, { b, turn: 0 });
      // nobody can move: the game ends on the disc count
      const e = Array(64).fill(null); e[0] = 0; e[63] = 1; e[62] = 1;
      return { start, stuck: [R.moves(stuck).length, R.result(stuck), R.pass(stuck).turn, R.moves(R.pass(stuck))], end: R.result(Object.assign({}, s0, { b: e })) };
    });
    expect(r.start).toEqual([1, 0, 0, 1, 4, [19, 26, 37, 44]]);
    expect(r.stuck).toEqual([0, null, 1, [3]]);
    expect(r.end).toEqual({ winner: 1 });
  });

  test('four in a row and tic-tac-toe: a full board without a row is a draw', async ({ page }) => {
    await openRules(page, 'four-in-a-row');
    await loadGames(page, ['tic-tac-toe']);
    const r = await page.evaluate(() => {
      const F = App.turnbased.def('four-in-a-row').rules, X = App.turnbased.def('tic-tac-toe').rules;
      const f0 = F.setup(App.makeRng(1), {});
      const fb = [];
      for (let row = 0; row < 6; row++) for (let c = 0; c < 7; c++) fb.push((Math.floor(c / 2) + row) % 2);
      // gravity: a disc falls to the lowest free space
      const drop = F.apply(F.apply(f0, 3), 3);
      const x0 = X.setup(App.makeRng(1), {});
      const xb = [0, 1, 0, 0, 1, 1, 1, 0, 0];
      const xw = [0, 0, 0, 1, 1, null, null, null, null];
      return {
        size: [f0.w, f0.h, f0.k], drop: [drop.b[38], drop.b[31]], full: F.result(Object.assign({}, f0, { b: fb })),
        draw: X.result(Object.assign({}, x0, { b: xb })), win: X.result(Object.assign({}, x0, { b: xw })).winner,
      };
    });
    expect(r.size).toEqual([7, 6, 4]);
    expect(r.drop).toEqual([0, 1]);
    expect(r.full).toEqual({ winner: -1 });
    expect(r.draw).toEqual({ winner: -1 });
    expect(r.win).toBe(0);
  });

  test('dots and boxes: closing a box gives another turn', async ({ page }) => {
    await openRules(page, 'dots-and-boxes');
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('dots-and-boxes').rules;
      // 3×3: horizontal lines 0–11, vertical lines 12–23; box 0 has lines 0, 3, 12 and 13
      let s = R.setup(App.makeRng(1), { size: 3 }, 2);
      s = R.apply(s, 0); s = R.apply(s, 3); s = R.apply(s, 12);
      const before = s.turn;
      const closed = R.apply(s, 13);
      const plain = R.apply(closed, 23);
      return [before, closed.turn, closed.boxes[0], plain.turn];
    });
    expect(r).toEqual([1, 1, 1, 0]);
  });
});
