import { test, expect } from '@playwright/test';
import { watchErrors as watchAll, skipIntros, loadGames } from './helpers.mjs';

/* Rule variants of the classic board games: Ultimate tic-tac-toe, Pop out (Four in a Row) and Anti-Reversi, next to
   the variants they already had (Vanishing, five in a row on 9×7, 6×6 and a board with holes). */

const IDS = ['tic-tac-toe', 'four-in-a-row', 'reversi'];

/** Page errors, ignoring registration problems of other games (they have their own tests). */
function watchErrors(page) {
  const all = watchAll(page);
  return { get list() { return all.filter((e) => !/game "(?!tic-tac-toe"|four-in-a-row"|reversi")[a-z0-9-]+" not registered/.test(e)); } };
}

async function open(page) {
  await skipIntros(page);
  await page.goto('./#/tic-tac-toe');
  await loadGames(page, IDS);
}

test.describe('board game variants: rules', () => {
  test('tic-tac-toe Ultimate: sent to a board, free choice when it is decided, three boards in a row win', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('tic-tac-toe').rules, rng = App.makeRng(3);
      const s0 = R.setup(rng, { size: 9 });
      const fresh = { u: s0.u, cells: s0.b.length, moves: R.moves(s0).length, nx: s0.nx };
      // square 4 (the centre) of board 0 sends the other player to board 4
      const s1 = R.apply(s0, 0 * 9 + 4);
      const sent = { nx: s1.nx, boards: [...new Set(R.moves(s1).map((m) => Math.floor(m / 9)))], count: R.moves(s1).length };
      // board 0 already won by X: a move on square 0 elsewhere sends O to board 0, so O may choose freely
      const d = JSON.parse(JSON.stringify(s0));
      d.b[0] = d.b[1] = d.b[2] = 0; d.w[0] = 0; d.b[30] = 1;
      const d1 = R.apply(d, 3 * 9 + 0); // X plays square 0 of board 3
      const free = { nx: d1.nx, boards: [...new Set(R.moves(d1).map((m) => Math.floor(m / 9)))].sort((a, b) => a - b), into0: R.moves(d1).some((m) => m < 9) };
      // a full board without a row is decided too (w = -1)
      const f = JSON.parse(JSON.stringify(s0));
      [0, 1, 0, 0, 1, 1, 1, 0].forEach((v, i) => (f.b[9 * 8 + i] = v));
      const f1 = R.apply(f, 9 * 8 + 8);
      const full = { w8: f1.w[8], nx: f1.nx };
      // forced win: X owns boards 0 and 1 and two in a row on board 2; X is sent to board 2
      const w = JSON.parse(JSON.stringify(s0));
      w.w[0] = 0; w.w[1] = 0; w.b[0] = w.b[1] = w.b[2] = 0; w.b[9] = w.b[10] = w.b[11] = 0;
      w.b[18] = w.b[19] = 0; w.b[27] = w.b[28] = w.b[36] = w.b[37] = 1; w.nx = 2;
      const pick = [1, 2].map((lv) => R.ai(w, lv, App.makeRng(lv + 1)));
      const won = R.result(R.apply(w, 20));
      const legalAI = R.moves(s1).includes(R.ai(s1, 2, App.makeRng(9)));
      const json = JSON.stringify(JSON.parse(JSON.stringify(s1))) === JSON.stringify(s1);
      const classic = R.setup(rng, {});
      return { fresh, sent, free, full, pick, won, legalAI, json, classic: { n: classic.n, u: classic.u, len: classic.b.length } };
    });
    expect(r.fresh).toEqual({ u: 1, cells: 81, moves: 81, nx: -1 });
    expect(r.sent).toEqual({ nx: 4, boards: [4], count: 9 });
    expect(r.free.nx).toBe(-1);
    expect(r.free.into0).toBe(false);
    expect(r.free.boards).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(r.full).toEqual({ w8: -1, nx: -1 });
    expect(r.pick).toEqual([20, 20]);
    expect(r.won).toEqual({ winner: 0, line: [0, 1, 2], boards: true });
    expect(r.legalAI).toBe(true);
    expect(r.json).toBe(true);
    expect(r.classic).toEqual({ n: 3, u: undefined, len: 9 });
  });

  test('four in a row Pop out: popping, a simultaneous four, a full rack and the move cap', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('four-in-a-row').rules;
      const s0 = R.setup(App.makeRng(1), { rule: 'pop' });
      const fresh = { pop: s0.pop, moves: R.moves(s0).slice().sort((a, b) => a - b) };
      const s1 = R.apply(s0, 3); // X drops in column 3
      const oMoves = R.moves(s1).filter((m) => m < 0);
      const s2 = R.apply(s1, 3); // O on top
      const xPops = R.moves(s2).filter((m) => m < 0);
      const s3 = R.apply(s2, -4); // X pops its disc out: O slides down
      const popped = { bottom: s3.b[5 * 7 + 3], above: s3.b[4 * 7 + 3], turn: s3.turn, ply: s3.ply };
      // simultaneous four: X pops column 3, X gets row 4 and O gets the bottom row; the player who popped loses
      const e = R.setup(App.makeRng(1), { rule: 'pop' });
      const at = (r, c) => r * 7 + c;
      [0, 1, 2].forEach((c) => { e.b[at(5, c)] = 1; e.b[at(4, c)] = 0; });
      e.b[at(5, 3)] = 0; e.b[at(4, 3)] = 1; e.b[at(3, 3)] = 0;
      const before = R.result(e), canPop = R.moves(e).includes(-4);
      const both = R.result(R.apply(e, -4));
      // a forced win: X has three on the bottom row
      const f = R.setup(App.makeRng(1), { rule: 'pop' });
      [0, 1, 2].forEach((c) => { f.b[at(5, c)] = 0; f.b[at(4, c)] = 1; });
      const picks = [1, 2].map((lv) => R.ai(f, lv, App.makeRng(lv)));
      // a full rack without a row: no draw yet, X may pop
      const rows = [[0, 1, 1, 0, 0, 1, 1], [1, 1, 0, 0, 1, 0, 1], [0, 0, 0, 1, 0, 0, 0], [1, 1, 0, 0, 0, 1, 1], [0, 1, 1, 0, 1, 0, 1], [0, 0, 1, 1, 1, 0, 1]];
      const full = R.setup(App.makeRng(1), { rule: 'pop' });
      full.b = rows.flat();
      const classicFull = R.setup(App.makeRng(1), {});
      classicFull.b = rows.flat();
      const fullR = { pop: R.result(full), popMoves: R.moves(full).slice().sort((a, b) => a - b), classic: R.result(classicFull) };
      const capped = R.result(Object.assign({}, s1, { ply: 150 }));
      const aiFull = R.ai(full, 2, App.makeRng(4));
      return { fresh, oMoves, xPops, popped, before, canPop, both, picks, fullR, capped, aiFullLegal: R.moves(full).includes(aiFull), classic: R.setup(App.makeRng(1), {}).pop };
    });
    expect(r.fresh).toEqual({ pop: 1, moves: [0, 1, 2, 3, 4, 5, 6] });
    expect(r.oMoves).toEqual([]); // the bottom disc is not O's
    expect(r.xPops).toEqual([-4]);
    expect(r.popped).toEqual({ bottom: 1, above: null, turn: 1, ply: 3 });
    expect(r.before).toBe(null);
    expect(r.canPop).toBe(true);
    expect(r.both.winner).toBe(1);
    expect(r.both.line.every((i) => i >= 35)).toBe(true); // O's row on the bottom
    expect(r.picks).toEqual([3, 3]);
    expect(r.fullR.pop).toBe(null);
    expect(r.fullR.popMoves).toEqual([-6, -2, -1]);
    expect(r.fullR.classic).toEqual({ winner: -1 });
    expect(r.capped).toEqual({ winner: -1 });
    expect(r.aiFullLegal).toBe(true);
    expect(r.classic).toBe(undefined);
  });

  test('reversi: 6×6, seeded holes and Anti-Reversi (fewest discs wins)', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('reversi').rules;
      const six = R.setup(App.makeRng(1), { size: 6 });
      const holes = (seed) => R.setup(App.makeRng(seed), { size: 8, start: 'holes' }).b.map((v, i) => (v === -1 ? i : -1)).filter((i) => i >= 0);
      const h1 = holes(42), h2 = holes(42);
      const mirrored = h1.every((i) => h1.includes(63 - i));
      const centre = h1.some((i) => [27, 28, 35, 36].includes(i));
      // moves never land on a hole, and you can't trap across one
      const hs = R.setup(App.makeRng(42), { size: 8, start: 'holes' });
      const onHole = R.moves(hs).some((m) => hs.b[m] === -1);
      const anti = R.setup(App.makeRng(1), { goal: 'least' });
      const after = R.apply(anti, R.moves(anti)[0]);
      // an ended board: X 40, O 24
      const end = Array(64).fill(0).map((_, i) => (i < 24 ? 1 : 0));
      const resAnti = R.result({ b: end, turn: 0, a: 1 }), resClassic = R.result({ b: end, turn: 0 });
      // the easy computer (greedy: as few flips as possible in Anti-Reversi) plays legal moves
      const mid = R.apply(R.apply(anti, R.moves(anti)[0]), R.moves(after)[0]);
      const ms = R.moves(mid);
      let greedyOk = true;
      for (let i = 0; i < 20; i++) { const rng = App.makeRng(1000 + i); const m = R.ai(mid, 0, rng); if (!ms.includes(m)) greedyOk = false; }
      const hard = R.ai(after, 2, App.makeRng(3));
      return {
        six: { len: six.b.length, moves: R.moves(six).length },
        h1, same: JSON.stringify(h1) === JSON.stringify(h2), other: JSON.stringify(holes(43)) !== JSON.stringify(h1), mirrored, centre, onHole,
        anti: { a: anti.a, keeps: after.a }, resAnti, resClassic, greedyOk, hardLegal: R.moves(after).includes(hard), classicA: R.setup(App.makeRng(1), {}).a,
      };
    });
    expect(r.six).toEqual({ len: 36, moves: 4 });
    expect(r.h1.length).toBe(4);
    expect(r.same).toBe(true);
    expect(r.other).toBe(true);
    expect(r.mirrored).toBe(true);
    expect(r.centre).toBe(false);
    expect(r.onHole).toBe(false);
    expect(r.anti).toEqual({ a: 1, keeps: 1 });
    expect(r.resAnti).toEqual({ winner: 1 });
    expect(r.resClassic).toEqual({ winner: 0 });
    expect(r.greedyOk).toBe(true);
    expect(r.hardLegal).toBe(true);
    expect(r.classicA).toBe(undefined);
  });

  test('levels: the old levels stay the same, the new variants come after them', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => {
      const L = (id) => App.turnbased.def(id).levels;
      return {
        ttt: [L('tic-tac-toe').get(45).options, L('tic-tac-toe').get(46).options, L('tic-tac-toe').worlds.at(-1)[1]],
        v4: [L('four-in-a-row').get(43).options, L('four-in-a-row').get(44).options, L('four-in-a-row').worlds.at(-1)[1]],
        rv: [L('reversi').get(47).options, L('reversi').get(48).options, L('reversi').worlds.at(-1)[1]],
      };
    });
    expect(r.ttt).toEqual([{ size: 5, rule: 'classic', ai: '2' }, { size: 9, rule: 'classic', ai: '0' }, 46]);
    expect(r.v4).toEqual([{ board: '97', line: '4', ai: '2' }, { board: '76', line: '4', ai: '0', rule: 'pop' }, 44]);
    expect(r.rv).toEqual([{ size: 10, start: 'holes', ai: '2' }, { size: 6, start: 'cross', ai: '0', goal: 'least' }, 48]);
  });
});

/* Against the computer in the real app: set the options, start, make a move and wait until it is our turn again. */
const PLAY = [
  { id: 'tic-tac-toe', name: 'Ultimate', options: { size: 9 }, cell: '.ttt-c:not(:disabled)', pieces: '.ttt-c svg' },
  { id: 'four-in-a-row', name: 'Pop out', options: { rule: 'pop' }, cell: '.v4-col:not(:disabled)', pieces: '.v4-disc' },
  { id: 'reversi', name: 'Anti-Reversi', options: { goal: 'least' }, cell: '.rv-cell.ok', pieces: '.rv-disc' },
  { id: 'reversi', name: '6×6 with holes', options: { size: 6, start: 'holes' }, cell: '.rv-cell.ok', pieces: '.rv-disc' },
];
for (const v of PLAY) {
  test(`${v.id} ${v.name}: starts against the computer, which answers with a legal move`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 360, height: 760 });
    await skipIntros(page);
    await page.goto('./#/' + v.id);
    await page.locator('.tb-mode').first().waitFor();
    await page.evaluate(({ id, options }) => { for (const [k, val] of Object.entries(options)) App.store.set(App.profile.key('g:' + id + ':set:' + k), val); }, v);
    await page.locator('.tb-mode').first().click();
    const board = page.locator('.board-stage .board');
    await board.waitFor();
    const box = await board.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(361); // fits at 360 px
    const before = await page.locator(v.pieces).count();
    await page.locator(v.cell).first().click();
    // the computer answers: our turn again, with one more piece on the board than after our move
    await expect(page.locator('.tb-player[data-seat="0"]')).toHaveClass(/turn/, { timeout: 15000 });
    await expect(page.locator('.tb-player[data-seat="1"]')).not.toHaveClass(/turn/);
    expect(await page.locator(v.pieces).count()).toBeGreaterThan(before + 1);
    if (v.id === 'four-in-a-row') {
      // a pop button under every column
      await expect(page.locator('.v4-pop')).toHaveCount(7);
    }
    if (v.id === 'tic-tac-toe') await expect(page.locator('.ttt-rule')).toHaveText(/board|bord/);
    expect(errors.list).toEqual([]);
  });
}
