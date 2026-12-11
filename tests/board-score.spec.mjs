import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors, loadGames } from './helpers.mjs';

/* Board games with a score (App.registerBoardGame with score + rules.points): records, duels and the daily challenge
   for rounds against the computer, while Nearby and Online stay real board games. */

test('a board game with a score plays its daily challenge straight against the computer and records the score', async ({ page }) => {
  const errors = watchErrors(page);
  await page.route('**/rest/v1/**', (r) => r.abort('internetdisconnected'));
  await skipIntros(page);
  await page.goto('./#/');
  await loadGames(page, ['mill', 'cannon-clash']);
  const meta = await page.evaluate(() => ['mill', 'cannon-clash'].map((id) => {
    const g = App.byId[id];
    return { score: g.score, daily: g.daily, net: App.netRange(g).kind, pool: App.progress.dailyPool().includes(g) };
  }));
  for (const m of meta) expect(m).toEqual({ score: { unit: 'points', better: 'max' }, daily: true, net: 'board', pool: true });

  // put Mill in today's selection, and end the round after the first move with a win for the player
  await page.evaluate(() => {
    App.progress.isDaily = () => true;
    const rules = App.turnbased.def('mill').rules, result = rules.result;
    rules.result = (s) => (s.ply >= 1 ? { winner: 0 } : result(s));
  });
  await page.goto('./#/daily/mill');
  // no setup screen: the board is there at once, against the computer
  await expect(page.locator('.tb-setup')).toHaveCount(0);
  await expect(page.locator('.tb-player')).toHaveCount(2);
  await expect(page.locator('.tb-player').nth(1)).toContainText('Computer');
  await page.locator('.ml-pt').first().click();
  // 100 for the win + 10 per piece + 60 − 1 for a quick win; the daily picks the board per day (6, 9 or 12 pieces)
  const variant = await page.evaluate(() => App.progress.dailyOptions(App.byId.mill).variant);
  const men = { six: 6, nine: 9, twelve: 12 }[variant];
  await expect.poll(() => page.evaluate(() => (App.progress.dailyResult('mill') || {}).score), { timeout: 10_000 }).toBe(100 + 10 * men + 59);
  expect(errors).toEqual([]);
});

test('board game points: a win always beats a loss, and a quicker or cleaner win scores more', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./#/');
  await loadGames(page, ['mill', 'cannon-clash']);
  const r = await page.evaluate(() => {
    const mill = App.turnbased.def('mill').rules, cc = App.turnbased.def('cannon-clash').rules;
    const rng = () => App.makeRng(7);
    // Mill: a finished state where white (0) has taken seven pieces
    const m0 = mill.setup(rng(), {}, 2);
    const mWin = Object.assign({}, m0, { hand: [0, 0], b: m0.b.map((_, i) => (i < 7 ? 0 : i < 9 ? 1 : -1)), cap: [7, 2], turn: 1, ply: 40 });
    // Cannon Clash: tank 1 destroyed by tank 0 after 3 shots, tank 0 at half health
    const c0 = cc.setup(rng(), {}, 2), full = c0.t[0].hp;
    const cWin = Object.assign({}, c0, { t: [Object.assign({}, c0.t[0], { hp: full / 2 }), Object.assign({}, c0.t[1], { hp: 0 })], st: [{ sh: 3, dd: full }, { sh: 3, dd: full / 2 }] });
    const cSlow = Object.assign({}, cWin, { st: [{ sh: 9, dd: full }, cWin.st[1]] });
    return {
      mill: [mill.points(mWin, 0), mill.points(mWin, 1), mill.points(m0, 0)],
      cc: [cc.points(cWin, 0), cc.points(cWin, 1), cc.points(cSlow, 0)],
    };
  });
  expect(r.mill[0]).toBeGreaterThan(r.mill[1]);
  expect(r.mill[2]).toBe(0);
  expect(r.cc[0]).toBeGreaterThanOrEqual(100);
  expect(r.cc[1]).toBeLessThan(100);
  expect(r.cc[0]).toBeGreaterThan(r.cc[2]);
});
