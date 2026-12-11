import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Levels for Sky Hopper, Hoops and Darts: the level map is there, the first and last level start with the level bar,
   every level is fixed, and the pass and star rules give what the goal promises. */
const GAMES = ['sky-hopper', 'hoops', 'darts'];

async function open(page, hash = '#/') {
  await skipIntros(page);
  await page.goto('./' + hash);
  await expect(page.locator('#app .topbar')).toBeVisible();
  await loadGames(page, GAMES);
}
/** Unlocks every level of a game for the active profile. */
const unlockAll = (page, id) => page.evaluate((id) => {
  const g = App.byId[id], done = {};
  for (let i = 1; i < g.levels.count; i++) done[i] = 1;
  App.profile.set('lv:' + id, done);
}, id);

for (const id of GAMES) {
  test(`${id}: levels are fixed, in worlds, each with a goal`, async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    const r = await page.evaluate((id) => {
      const g = App.byId[id], L = g.levels;
      const all = [];
      for (let n = 1; n <= L.count; n++) {
        const a = App.levels.cfg(g, n), b = App.levels.cfg(g, n);
        all.push({ same: JSON.stringify(a.options) === JSON.stringify(b.options) && String(a.goal) === String(b.goal), goal: String(a.goal || ''), opts: JSON.stringify(a.options) });
      }
      return { count: L.count, worlds: L.worlds.length, firstWorld: L.worlds[0][1], all, changes: g.changes.some((c) => c.date === '2026-12-11' && c.by === 'IAMichan') };
    }, id);
    expect(r.count).toBeGreaterThanOrEqual(30);
    expect(r.count).toBeLessThanOrEqual(45);
    expect(r.worlds).toBeGreaterThanOrEqual(3);
    expect(r.worlds).toBeLessThanOrEqual(5);
    expect(r.firstWorld).toBe(1);
    expect(r.changes).toBe(true);
    for (const [i, l] of r.all.entries()) {
      expect(l.same, `level ${i + 1} is the same every time`).toBe(true);
      expect(l.goal.length, `level ${i + 1} has a goal`).toBeGreaterThan(3);
      expect(l.goal, `level ${i + 1}: no em-dash`).not.toContain('—');
    }
    // levels differ in more than one number: at least 3 different option shapes across the map
    const kinds = new Set(r.all.map((l) => Object.keys(JSON.parse(l.opts)).filter((k) => { const v = JSON.parse(l.opts)[k]; return v && v !== 'any' && v !== 'single'; }).sort().join(',')));
    expect(kinds.size).toBeGreaterThanOrEqual(3);
    expect(errors).toEqual([]);
  });

  test(`${id}: the first and the last level start with the level bar`, async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await unlockAll(page, id);
    const count = await page.evaluate((id) => App.byId[id].levels.count, id);
    for (const n of [1, count]) {
      await page.goto(`./#/${id}/level/${n}`);
      await expect(page.locator('.stage .mode-banner.level')).toHaveCount(1);
      await expect(page.locator('.placeholder', { hasText: "couldn't start" })).toHaveCount(0);
      await page.waitForTimeout(300);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(overflow, `level ${n} scrolls sideways`).toBeLessThanOrEqual(1);
      await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
    }
    expect(errors).toEqual([]);
  });
}

test('sky-hopper: stars and passing follow the gates and the stars caught', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const g = App.byId['sky-hopper'];
    const grade = (n, res) => App.levels.grade(g, n, Object.assign({ hints: 0 }, res)).stars;
    const c1 = App.levels.cfg(g, 1), o1 = c1.options;
    const c15 = App.levels.cfg(g, 15), o15 = c15.options;
    const max15 = Math.floor(o15.gates / o15.star);
    return {
      o1, o15, o25: App.levels.cfg(g, 25).options, o35: App.levels.cfg(g, 35).options,
      crash: grade(1, { win: false, score: 3, data: { stars: 0 } }),
      finish: grade(1, { win: true, score: o1.gates, data: { stars: 0 } }),
      allStars: grade(1, { win: true, score: o1.gates + 2 * Math.floor(o1.gates / o1.star), data: { stars: Math.floor(o1.gates / o1.star) } }),
      shortOfStars: c15.pass({ win: true, score: o15.gates, data: { stars: o15.need - 1 } }),
      enough: grade(15, { win: true, score: o15.gates + 2 * o15.need, data: { stars: o15.need } }),
      every: grade(15, { win: true, score: o15.gates + 2 * max15, data: { stars: max15 } }),
    };
  });
  expect(r.o1.need).toBe(0);
  expect(r.o15.need).toBeGreaterThan(0); // Star Trail asks for stars
  expect(r.o25.move).toBeGreaterThan(0); // Swaying Posts
  expect(r.o35.gust).toBeGreaterThan(0); // Storm Front
  expect(r.crash).toBe(0);
  expect(r.finish).toBe(1);
  expect(r.allStars).toBe(3);
  expect(r.shortOfStars).toBe(false);
  expect(r.enough).toBeGreaterThanOrEqual(1);
  expect(r.every).toBe(3);
});

test('sky-hopper: a crash ends the level as not passed', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await page.goto('./#/sky-hopper/level/1');
  await expect(page.locator('.stage .mode-banner.level')).toHaveCount(1);
  await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
  await expect(page.locator('.sh-wrap .overlay')).toContainText('Fly through all 6 gates');
  await page.locator('.sh-wrap canvas').dispatchEvent('pointerdown');
  // no more taps: the copter drops to the ground
  await expect(page.getByRole('heading', { name: 'Level 1 not passed' })).toBeVisible({ timeout: 15_000 });
  expect(errors).toEqual([]);
});

test('hoops: levels with a clock, with a fixed number of balls, a moving hoop and wind', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const r = await page.evaluate(() => {
    const g = App.byId.hoops;
    const grade = (n, res) => App.levels.grade(g, n, Object.assign({ hints: 0 }, res)).stars;
    const c1 = App.levels.cfg(g, 1), c11 = App.levels.cfg(g, 11);
    return {
      o1: c1.options, o11: c11.options, o13: App.levels.cfg(g, 13).options, o21: App.levels.cfg(g, 21).options, o40: App.levels.cfg(g, 40).options,
      lowPoints: grade(1, { win: false, score: 4, data: { count: 4 } }),
      points: grade(1, { win: true, score: 6, data: { count: 6 } }),
      lotsOfPoints: grade(1, { win: true, score: 12, data: { count: 12 } }),
      // a win without reaching the goal does not pass (the game never reports that, the rule still holds)
      notEnough: c11.pass({ win: true, data: { count: c11.options.target - 1 } }),
      baskets: grade(11, { win: true, score: 6, data: { count: c11.options.target } }),
      allBaskets: grade(11, { win: true, score: 20, data: { count: c11.options.target + 2 } }),
    };
  });
  expect(r.o1).toMatchObject({ goal: 'points', time: 60, balls: 0 });
  expect(r.o11).toMatchObject({ goal: 'baskets', balls: 6, time: 0 });
  expect(r.o13).toMatchObject({ goal: 'threes', zone: 'three' });
  expect(r.o21.move).toBeGreaterThan(0);
  expect(r.o40.wind).not.toBe(0);
  expect(r.o40.rim).toBeLessThan(1);
  expect(r.lowPoints).toBe(0);
  expect(r.points).toBe(1);
  expect(r.lotsOfPoints).toBe(3);
  expect(r.notEnough).toBe(false);
  expect(r.baskets).toBe(1);
  expect(r.allBaskets).toBe(3);

  // a level with balls shows them instead of the clock, and the goal in the bar
  await unlockAll(page, 'hoops');
  await page.goto('./#/hoops/level/11');
  await expect(page.locator('.stage .mode-banner.level')).toHaveCount(1);
  await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
  await expect(page.locator('.g-bar')).toContainText('Balls');
  await expect(page.locator('.g-bar')).toContainText('0/3');
  await expect(page.locator('.hoops-opts')).toHaveCount(0); // no option row in a level
  expect(errors).toEqual([]);
});

/** Throws one dart at a target { n, mult } with the mouse (as in darts.spec.mjs). */
async function throwAt(page, target) {
  const wrap = page.locator('.dt-wrap');
  await expect(wrap).toHaveAttribute('data-ready', '1');
  const before = Number((await wrap.getAttribute('data-thrown')) || 0);
  const canvas = page.locator('.dt-wrap canvas');
  const p = await page.evaluate((t) => App.dartsRules.aimPoint(t), target);
  const { W, H } = await page.evaluate(() => App.dartsRules);
  const box = await canvas.boundingBox();
  await canvas.hover({ position: { x: (p.x / W) * box.width, y: (p.y / H) * box.height } });
  await page.mouse.down();
  await page.waitForTimeout(40);
  await page.mouse.up();
  await expect.poll(() => wrap.getAttribute('data-thrown').then(Number)).toBeGreaterThan(before);
}

test('darts: stars go by the darts used, or by the points in a scoring level', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const g = App.byId.darts;
    const grade = (n, res) => App.levels.grade(g, n, Object.assign({ hints: 0 }, res)).stars;
    const c4 = App.levels.cfg(g, 4);
    return {
      o1: App.levels.cfg(g, 1).options, o4: c4.options, o3: App.levels.cfg(g, 3).options, o21: App.levels.cfg(g, 21).options, o31: App.levels.cfg(g, 31).options,
      fail: grade(1, { win: false, score: 9, data: { goal: 'hit', hits: 2 } }),
      slow: grade(1, { win: true, score: 9, data: { goal: 'hit', hits: 3 } }),
      quick: grade(1, { win: true, score: 3, data: { goal: 'hit', hits: 3 } }),
      scoreShort: c4.pass({ win: true, score: 6, data: { total: 90 } }),
      scoreOk: grade(4, { win: true, score: 6, data: { total: 100 } }),
      scoreBig: grade(4, { win: true, score: 6, data: { total: 160 } }),
    };
  });
  expect(r.o1).toMatchObject({ var: 'hit', n: 20, need: 3, limit: 9, aim: 'easy', wind: 0 });
  expect(r.o3).toMatchObject({ var: 'clock', to: 5 });
  expect(r.o4).toMatchObject({ var: 'score', need: 100, limit: 6 });
  expect(r.o21.aim).toBe('hard'); // Shaky Night
  expect(r.o31.wind).toBeGreaterThan(0); // Windy Garden
  expect(r.fail).toBe(0);
  expect(r.slow).toBe(1);
  expect(r.quick).toBe(3);
  expect(r.scoreShort).toBe(false);
  expect(r.scoreOk).toBe(1);
  expect(r.scoreBig).toBe(3);
});

test('darts: level 1 is passed by hitting the 20 three times', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await page.goto('./#/darts/level/1');
  await expect(page.locator('.stage .mode-banner.level')).toHaveCount(1);
  await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
  await expect(page.locator('.g-bar')).toContainText('0/3');
  for (let i = 0; i < 3; i++) await throwAt(page, { n: 20, mult: 1 });
  await expect(page.getByRole('heading', { name: 'Level 1 passed' })).toBeVisible();
  expect(await page.evaluate(() => App.levels.starsOf('darts', 1))).toBe(3);
  expect(errors).toEqual([]);
});
