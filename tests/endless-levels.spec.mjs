import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Endless levels (levels.endless in js/core/levels.js): after the fixed levels the levels never run out, every endless
   level is the same twice, has a goal and stars, and the map, the bar and the routes keep going past the last fixed level. */
const GAMES = ['air-hockey', 'binairo', 'block-fit', 'brick-breaker', 'bubble-pop', 'codebreaker', 'darts',
  'double-up', 'gem-swap', 'hangman', 'hoops', 'kakuro', 'lights-out', 'link-up', 'memory', 'merge-tiles',
  'minesweeper', 'murderdoku', 'nonogram', 'pipe-link', 'planet-drop', 'quiz', 'reaction-duel', 'reflex',
  'rock-blaster', 'sequence', 'sky-hopper', 'sliding-puzzle', 'snack-tycoon', 'snake', 'sudoku', 'table-tennis',
  'tower-stack', 'word-duel', 'word-hunt', 'word-search'];

test('the helpers rise towards a limit, rotate and count rings', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./');
  const r = await page.evaluate(() => {
    const L = App.levels;
    return {
      g0: L.grow(0, 4, 8, 25), g25: L.grow(25, 4, 8, 25), g1000: L.grow(1000, 4, 8, 25), up: L.grow(11, 4, 8, 25) > L.grow(10, 4, 8, 25),
      c: [1, 2, 3, 4].map((k) => L.cycle(k, ['a', 'b', 'c'])), t: [1, 10, 11, 25].map((k) => L.tier(k, 10)),
    };
  });
  expect(r.g0).toBe(4);
  expect(r.g25).toBeCloseTo(6, 5);
  expect(r.g1000).toBeLessThan(8);
  expect(r.g1000).toBeGreaterThan(7.99);
  expect(r.up).toBe(true);
  expect(r.c).toEqual(['a', 'b', 'c', 'a']);
  expect(r.t).toEqual([0, 0, 1, 2]);
});

for (const id of GAMES) {
  test(`${id}: endless levels are fixed, with a goal and stars, deep down too`, async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./');
    await loadGames(page, [id]);
    const info = await page.evaluate((id) => {
      const g = App.byId[id], c = g.levels.count, bad = [];
      for (const k of [1, 2, 3, 4, 5, 9, 10, 27, 100, 999]) {
        const a = App.levels.cfg(g, c + k), b = App.levels.cfg(g, c + k);
        if (JSON.stringify(a.options) !== JSON.stringify(b.options) || a.goal !== b.goal) bad.push(k + ': not the same twice');
        if (!a.goal || /—|undefined|NaN/.test(a.goal)) bad.push(k + ': bad goal ' + a.goal);
        if (!a.stars) bad.push(k + ': no stars');
        if (/NaN|null/.test(JSON.stringify(a.options))) bad.push(k + ': bad options ' + JSON.stringify(a.options));
      }
      return { endless: App.levels.endless(g), max: App.levels.max(g), bad };
    }, id);
    expect(info.endless).toBe(true);
    expect(info.max).toBe(Infinity);
    expect(info.bad).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('snake: the map, the bar and the routes keep going after level 60', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  await loadGames(page, ['snake']);
  // every fixed level and 13 endless levels passed: level 74 (endless 14) is next
  await page.evaluate(() => { const d = {}; for (let i = 1; i <= 73; i++) d[i] = 2; App.profile.set('lv:snake', d); });
  const t = await page.evaluate(() => App.levels.totals(App.byId.snake));
  expect(t).toMatchObject({ passed: 73, fixed: 60, deep: 13, endless: true });
  expect(await page.evaluate(() => App.levels.unlocked(App.byId.snake))).toBe(74);

  await page.goto('./#/snake/levels');
  await expect(page.locator('.lv-sign', { hasText: /Endless 2|Eindeloos 2/ })).toBeVisible();
  await expect(page.locator('.lv-tile.cur')).toHaveText(/74/);
  await expect(page.locator('.lv-tile', { hasText: /^80/ })).toHaveClass(/locked/);
  await expect(page.locator('.lv-tile', { hasText: /^90/ })).toHaveClass(/locked/); // the chapter after yours, locked
  await expect(page.locator('.lv-tile', { hasText: /^91/ })).toHaveCount(0); // and no further
  await page.locator('.lv-tile.cur').dispatchEvent('click'); // the current tile pulses, so it is never "stable"
  await expect(page.locator('.mode-banner.level')).toContainText(/Level 74 · (endless|eindeloos) 14/);
  // a locked endless level sends you back to the map
  await page.goto('./#/snake/level/200');
  await expect(page).toHaveURL(/#\/snake\/levels$/);
  // passing an endless level always unlocks the next one (grading stores the stars, so this comes last)
  expect(await page.evaluate(() => App.levels.grade(App.byId.snake, 74, { win: true, data: { time: 1 } }).next)).toBe(75);
  expect(errors).toEqual([]);
});
