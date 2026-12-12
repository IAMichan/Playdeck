import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Rule checks for Dice Five (extra five alike and joker rules), Pool (eight-ball fouls, ball in hand, the black on the
   break), Darts (double out and busts) and Table Tennis (win by 2, serve every 2 points and every point at deuce). */

async function open(page, ids) {
  await skipIntros(page);
  await page.goto('./#/');
  await expect(page.locator('#app .topbar')).toBeVisible();
  await loadGames(page, ids);
}

test('Dice Five: extra five alike bonus and joker rules', async ({ page }) => {
  await open(page, ['dice-five']);
  const r = await page.evaluate(() => {
    const { points, totals, joker } = App.diceFiveRules;
    const five = [4, 4, 4, 4, 4];
    return {
      // the first five alike is no joker: the Five alike row is still open
      first: joker({}, five),
      // Five alike holds 50 and Fours is open: bonus, and only Fours may be filled
      upper: joker({ five: 50 }, five),
      // Five alike holds 0: no bonus; Fours used: any open combo row
      lower: joker({ five: 0, n4: 12, full: 25 }, five),
      // all combo rows used: a 0 in an open number row
      zero: joker({ five: 50, n4: 12, three: 20, four: 20, full: 25, small: 30, large: 40, chance: 20 }, five),
      noFive: joker({ five: 50 }, [4, 4, 4, 4, 3]),
      jokerFull: points('full', five, 50, true), jokerSmall: points('small', five, 50, true), jokerLarge: points('large', five, 50, true),
      plainFull: points('full', five), jokerUpper: points('n2', five, 50, true),
      total: totals({ five: 50, chance: 20, xb: 2 }),
    };
  });
  expect(r.first).toBeNull();
  expect(r.upper).toEqual({ bonus: true, rows: ['n4'] });
  expect(r.lower).toEqual({ bonus: false, rows: ['three', 'four', 'small', 'large', 'chance'] });
  expect(r.zero).toEqual({ bonus: true, rows: ['n1', 'n2', 'n3', 'n5', 'n6'] });
  expect(r.noFive).toBeNull();
  expect([r.jokerFull, r.jokerSmall, r.jokerLarge, r.plainFull, r.jokerUpper]).toEqual([25, 30, 40, 0, 0]);
  expect(r.total).toEqual({ upper: 0, bonus: 0, lower: 270, total: 270 });
});

test('Dice Five: a joker roll only offers the allowed rows and adds the bonus', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, ['dice-five']);
  // find a seed whose very first roll is five alike, so a sheet with Five alike filled can be faked through the save
  const seed = await page.evaluate(() => {
    for (let s = 1; s < 200000; s++) { const r = App.makeRng(s), d = [0, 1, 2, 3, 4].map(() => 1 + r.int(6)); if (d.every((v) => v === d[0])) return s; }
    return null;
  });
  expect(seed).not.toBeNull();
  const v = await page.evaluate((seed) => { const r = App.makeRng(seed); return 1 + r.int(6); }, seed);
  await page.evaluate(({ seed, v }) => {
    window.__fin = null;
    const sheet = { five: 50 };
    // the matching number row is already used, so the dice act as a joker in the combo rows
    sheet['n' + v] = v * 3;
    App.store.set(App.profile.key('g:dice-five:save'), { v: 1, seed, t: 0, roll: 0, dice: [0, 0, 0, 0, 0], held: [false, false, false, false, false], sheets: [sheet], fives: 0 });
  }, { seed, v });
  await page.evaluate((seed) => App.shell.mount(App.byId['dice-five'], document.getElementById('app'), { mode: 'solo', seed, options: {}, onFinish: (o) => { window.__fin = o; } }), seed);
  await expect(page.locator('.dice-five-row.filled')).toHaveCount(2);
  await page.locator('.dice-five-roll').click();
  await expect(page.locator('.dice-five-die.roll')).toHaveCount(0);
  const enabled = await page.locator('.dice-five-row:not([disabled])').evaluateAll((els) => els.map((e) => e.dataset.cat));
  expect(enabled.sort()).toEqual(['chance', 'four', 'full', 'large', 'small', 'three']);
  await expect(page.locator('.dice-five-row[data-cat="large"] b')).toHaveText('40');
  await page.locator('.dice-five-row[data-cat="large"]').click();
  await expect(page.locator('.dice-five-total b')).toHaveText(String(50 + v * 3 + 40 + 100));
  expect(errors).toEqual([]);
});

test('Pool: eight-ball fouls, ball in hand and the black on the break', async ({ page }) => {
  await open(page, ['pool']);
  const r = await page.evaluate(() => {
    const R = App.turnbased.def('pool').rules;
    const base = (b, extra) => Object.assign({ b, turn: 0, g: ['s', 't'], hand: false, ply: 5, win: null, ev: null }, extra);
    const empty = () => Array(16).fill(null);
    // a soft touch on the 1: nothing pocketed and no ball reaches a cushion: foul
    const b = empty(); b[0] = [100, 50]; b[1] = [105.6, 50]; b[9] = [20, 20]; b[8] = [150, 80];
    const soft = R.apply(base(b), { x: 1000, y: 0, p: 8 });
    // a firm shot that sends the 1 to a cushion: no foul, but no pot either, so the turn passes
    const firm = R.apply(base(b), { x: 1000, y: 0, p: 60 });
    // ball in hand after a normal foul: anywhere on the table; after a foul on the break: only behind the line
    const anywhere = R.valid(base(b, { hand: true }), { x: 1000, y: 0, p: 30, c: [1700, 300] });
    const kitchen = R.valid(base(b, { hand: 'k' }), { x: 1000, y: 0, p: 30, c: [1700, 300] });
    const kitchenOk = R.valid(base(b, { hand: 'k' }), { x: 1000, y: 0, p: 30, c: [300, 300] });
    // the black and the cue ball both in on the break: not a loss, the black is spotted again and it is a foul
    // (a shot found by searching the deterministic simulation: both balls drop)
    const bb = empty(); bb[0] = [110, 82]; bb[8] = [132, 46]; bb[1] = [30, 50];
    const brk = R.apply(base(bb, { ply: 0, g: null }), { x: 481, y: -877, p: 68 });
    return {
      soft: soft.ev.foul, softTurn: soft.turn, softHand: soft.hand,
      firm: firm.ev.foul, firmTurn: firm.turn,
      anywhere, kitchen, kitchenOk,
      brk: brk && { win: brk.win, eight: !!brk.b[8], hand: brk.hand, turn: brk.turn, cueX: brk.b[0] && brk.b[0][0] },
    };
  });
  expect(r.soft).toBe('rail');
  expect(r.softTurn).toBe(1);
  expect(r.softHand).toBe(true);
  expect(r.firm).toBeNull();
  expect(r.firmTurn).toBe(1);
  expect([r.anywhere, r.kitchen, r.kitchenOk]).toEqual([true, false, true]);
  expect(r.brk).not.toBeNull();
  expect(r.brk.win).toBeNull();
  expect(r.brk.eight).toBe(true);
  expect(r.brk.hand).toBe('k');
  expect(r.brk.turn).toBe(1);
  expect(r.brk.cueX).toBeLessThanOrEqual(50);
});

test('Darts: double out and busts', async ({ page }) => {
  await open(page, ['darts']);
  const r = await page.evaluate(() => {
    const { x01 } = App.dartsRules;
    const S = (n) => ({ n, mult: 1, pts: n }), D = (n) => ({ n, mult: 2, pts: 2 * n });
    const bull = { n: 25, mult: 2, pts: 50 }, outer = { n: 25, mult: 1, pts: 25 };
    return [
      x01(40, D(20), true), x01(40, S(20), true), x01(40, { n: 20, mult: 2, pts: 40 }, false), x01(20, S(20), true), x01(20, S(20), false),
      x01(21, S(20), true), x01(21, S(20), false), x01(10, S(20), false), x01(50, bull, true), x01(25, outer, true),
    ];
  });
  expect(r).toEqual([
    { left: 0, bust: false, out: true }, { left: 20, bust: false, out: false }, { left: 0, bust: false, out: true },
    { left: null, bust: true, out: false }, { left: 0, bust: false, out: true },
    { left: null, bust: true, out: false }, { left: 1, bust: false, out: false }, { left: null, bust: true, out: false },
    { left: 0, bust: false, out: true }, { left: null, bust: true, out: false },
  ]);
});

test('Table Tennis: game to 11, win by 2, serve every 2 points and every point at 10-10', async ({ page }) => {
  await open(page, ['table-tennis']);
  const r = await page.evaluate(() => {
    const { server, won, GOAL } = App.tableTennisRules;
    const serves = [];
    for (let n = 0; n < 8; n++) serves.push(server(0, n, 0, 11));
    return {
      GOAL, serves,
      deuce: [server(0, 10, 10, 11), server(0, 11, 10, 11), server(0, 11, 11, 11), server(0, 12, 11, 11)],
      wins: [won(11, 9, 11), won(11, 10, 11), won(12, 10, 11), won(10, 8, 11), won(13, 11, 11)],
    };
  });
  expect(r.GOAL).toBe(11);
  expect(r.serves).toEqual([0, 0, 1, 1, 0, 0, 1, 1]);
  expect(r.deuce).toEqual([0, 1, 0, 1]);
  expect(r.wins).toEqual([true, false, true, false, true]);
});
