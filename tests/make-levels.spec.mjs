import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors, autoLoad } from './helpers.mjs';

// these tests read the games' editors directly: load the game files (lazy loading, js/core/loader.js)
test.beforeEach(({ page }) => autoLoad(page, ['ricochet', 'little-bot', 'transit', 'alchemy', 'block-fit']));

/* Make: levels of your own for Ricochet, Little Bot, Transit, Alchemy and Block Fit.
   Per game: a creation built here passes the check, a broken one fails, and a shared link plays it. */

/** Runs the full check; for 'beaten' with a proof that the maker finished exactly this data. */
const check = (page, id, data) => page.evaluate(({ id, data }) => {
  const g = App.byId[id];
  const proof = g.create.check === 'beaten' ? { hash: App.creator.fingerprint(data), win: true } : null;
  const r = App.creator.check(g, { title: 'Test', data, proof });
  return { ok: r.ok, kind: g.create.check, fails: r.items.filter((i) => i.state !== 'ok').map((i) => i.id + ': ' + i.msg) };
}, { id, data });

/** Opens a creation through its share link and presses Play. */
async function playLink(page, id, data) {
  const link = await page.evaluate(({ id, data }) => App.creator.link(App.byId[id], { title: 'Test', data }), { id, data });
  await page.goto(link);
  await expect(page.locator('.mk-h1')).toHaveText('Test');
  await expect(page.locator('.pg-note.warn')).toHaveCount(0);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/#\/play\//);
}

test.beforeEach(async ({ page }) => {
  await skipIntros(page);
  await page.goto('./#/make');
});

test('Block Fit: a puzzle of your own is solved by the solver and played from a link', async ({ page }) => {
  const errors = watchErrors(page);
  const grid = Array(64).fill(0);
  for (let c = 0; c < 6; c++) grid[56 + c] = 3; // bottom row, two squares short
  const data = { v: 1, grid, pieces: [1], goal: 'clear' }; // shape 1 is a flat domino
  expect(await check(page, 'block-fit', data)).toEqual({ ok: true, kind: 'valid', fails: [] });
  // a single square can never clear a line; a full row at the start is not allowed; damaged data is caught
  const one = Array(64).fill(0); one[0] = 1;
  expect((await check(page, 'block-fit', { v: 1, grid: one, pieces: [0], goal: 'clear' })).fails.join()).toContain('never be cleared');
  const full = grid.slice(); full[62] = 1; full[63] = 1;
  expect((await check(page, 'block-fit', { v: 1, grid: full, pieces: [1], goal: 'place' })).ok).toBe(false);
  expect((await check(page, 'block-fit', { v: 1, grid: [1, 2], pieces: 'x', goal: 'clear' })).ok).toBe(false);

  await playLink(page, 'block-fit', data);
  await page.locator('.bf-slot').first().click();
  await page.locator('.bf-c').nth(62).click();
  await expect(page.locator('.modal h2')).toHaveText('Solved!');
  expect(errors).toEqual([]);
});

test('Alchemy: a challenge of your own with forbidden elements', async ({ page }) => {
  const errors = watchErrors(page);
  const data = { v: 1, start: ['water', 'earth', 'fire', 'air'], target: 'brick', ban: ['steam'] };
  expect(await check(page, 'alchemy', data)).toEqual({ ok: true, kind: 'valid', fails: [] });
  expect((await check(page, 'alchemy', { v: 1, start: ['water', 'fire'], target: 'water', ban: [] })).ok).toBe(false);
  expect((await check(page, 'alchemy', { v: 1, start: ['water', 'nope'], target: 'brick', ban: [] })).ok).toBe(false);
  expect((await check(page, 'alchemy', { v: 1, start: ['water', 'water'], target: 'brick', ban: [] })).ok).toBe(false);

  await playLink(page, 'alchemy', data);
  const chip = (name) => page.locator('.al-tray .al-chip').filter({ has: page.locator('.al-nm', { hasText: new RegExp('^' + name + '$') }) });
  // steam is forbidden in this challenge
  await chip('Water').click();
  await chip('Fire').click();
  await expect(page.locator('.al-msg')).toContainText('forbidden');
  await chip('Water').click();
  await chip('Earth').click();
  await chip('Mud').click();
  await chip('Fire').click();
  await expect(page.locator('.modal h2')).toHaveText('Solved!');
  expect(errors).toEqual([]);
});

test('Little Bot: a diorama of your own gets its par from the solver and is played from a link', async ({ page }) => {
  const errors = watchErrors(page);
  const data = await page.evaluate(() => App.byId['little-bot'].create.blank(5));
  expect(await check(page, 'little-bot', data)).toEqual({ ok: true, kind: 'valid', fails: [] });
  expect(await page.evaluate((d) => App.byId['little-bot'].create.summary(d), data)).toContain('par 8');
  // no flag; a flag nobody can reach (water all around); damaged data
  const noFlag = JSON.parse(JSON.stringify(data)); noFlag.layers[0][4] = 'GGGGG';
  expect((await check(page, 'little-bot', noFlag)).fails.join()).toContain('flag');
  const island = JSON.parse(JSON.stringify(data)); island.layers[0][3] = '~~~~~'; island.layers[0][4] = 'GGGGF';
  expect((await check(page, 'little-bot', island)).fails.join()).toContain('never reach');
  expect((await check(page, 'little-bot', { v: 1, W: 5, D: 5, H: 1, layers: [['xx']], start: [0, 0, 1], sliders: [] })).ok).toBe(false);

  await playLink(page, 'little-bot', data);
  await expect(page.locator('.lb-stage')).toBeVisible();
  for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown']) await page.keyboard.press(k);
  await expect(page.locator('.modal h2')).toHaveText('Solved!');
  expect(errors).toEqual([]);
});

test('Ricochet: a level of your own is beaten and played from a link', async ({ page }) => {
  const errors = watchErrors(page);
  const data = { v: 1, b: [{ x: 180, y: 90, w: 320, h: 20, a: 0, k: 'target', c: 2 }, { t: 'w', x: 60, y: 400, s: 40, a: 0, k: 'steel' }], p: [] };
  expect(await check(page, 'ricochet', data)).toEqual({ ok: true, kind: 'beaten', fails: [] });
  // without the proof it is not done yet
  const todo = await page.evaluate((d) => App.creator.check(App.byId.ricochet, { title: 'Test', data: d, proof: null }).items.find((i) => i.id === 'beaten').state, data);
  expect(todo).toBe('todo');
  expect((await check(page, 'ricochet', { v: 1, b: [{ x: 180, y: 90, w: 100, h: 20, a: 0, k: 'steel' }], p: [] })).ok).toBe(false);
  expect((await check(page, 'ricochet', { v: 1, b: [{ x: 'a', y: 1 }], p: [] })).ok).toBe(false);

  await playLink(page, 'ricochet', data);
  // shoot straight up into the wide block: drag forward from the launch spot and let go
  const box = await page.locator('.rc-wrap canvas').boundingBox();
  const at = (x, y) => [box.x + (x / 360) * box.width, box.y + (y / 480) * box.height];
  await page.mouse.move(...at(180, 320));
  await page.mouse.down();
  await page.mouse.move(...at(180, 260), { steps: 5 });
  await page.mouse.move(...at(180, 200), { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('.modal h2')).toHaveText('Solved!', { timeout: 8000 });
  expect(errors).toEqual([]);
});

test('Transit: a map of your own passes the check and opens from a link', async ({ page }) => {
  const errors = watchErrors(page);
  const data = { v: 1, st: [[90, 130, 0], [260, 220, 1], [120, 380, 2], [280, 420, 0]], goal: 50, lines: 3, trains: 3, grow: false, river: true };
  expect(await check(page, 'transit', data)).toEqual({ ok: true, kind: 'beaten', fails: [] });
  expect((await check(page, 'transit', Object.assign({}, data, { st: [[90, 130, 0], [95, 130, 1], [200, 300, 2]] }))).fails.join()).toContain('too close');
  expect((await check(page, 'transit', Object.assign({}, data, { st: [[90, 130, 0], [200, 200, 0], [200, 400, 0]] }))).ok).toBe(false);
  expect((await check(page, 'transit', Object.assign({}, data, { goal: 7 }))).ok).toBe(false);
  expect((await check(page, 'transit', { v: 1, st: 'x' })).ok).toBe(false);

  await playLink(page, 'transit', data);
  await expect(page.locator('.tr-wrap canvas')).toBeVisible();
  await expect(page.locator('.stat').filter({ hasText: 'Goal' })).toContainText('50');
  expect(errors).toEqual([]);
});
