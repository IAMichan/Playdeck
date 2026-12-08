import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Dice Five and Merge: a full solo game of Dice Five with real clicks, a game together on one device,
   the scoring rules, and Merge played with the keyboard, including deterministic spawns per seed. */

async function open(page, hash = '#/') {
  await skipIntros(page);
  await page.goto('./' + hash);
  await expect(page.locator('#app .topbar')).toBeVisible();
  await loadGames(page, ['dice-five', 'merge-tiles']); // their rules come with the game files
}

/** Mounts a game with a fixed session and records what it passes to ctx.finish in window.__fin. */
async function mount(page, id, session) {
  await loadGames(page, [id]);
  await page.evaluate(({ id, session }) => {
    window.__fin = null;
    App.shell.mount(App.byId[id], document.getElementById('app'), Object.assign(session.mode === 'duel' ? { duel: { name: 'Rival', avatar: 'R', win: true, score: 1 } } : {}, session, { onFinish: (o) => { window.__fin = o; } }));
  }, { id, session });
}

test('Dice Five scoring rules', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const { points, totals } = App.diceFiveRules;
    return {
      fives: points('n5', [5, 5, 2, 5, 1]), three: points('three', [3, 3, 3, 1, 6]), noThree: points('three', [3, 3, 2, 1, 6]),
      four: points('four', [2, 2, 2, 2, 6]), full: points('full', [4, 4, 1, 1, 1]), notFull: points('full', [4, 4, 4, 4, 4]),
      small: points('small', [3, 1, 4, 2, 2]), noSmall: points('small', [1, 2, 3, 5, 6]), large: points('large', [6, 2, 3, 4, 5]),
      five: points('five', [6, 6, 6, 6, 6]), chance: points('chance', [1, 2, 3, 4, 6]),
      bonus: totals({ n1: 3, n2: 6, n3: 9, n4: 12, n5: 15, n6: 18, chance: 20 }),
    };
  });
  expect(r).toEqual({ fives: 15, three: 16, noThree: 0, four: 14, full: 25, notFull: 0, small: 30, noSmall: 0, large: 40, five: 50, chance: 16, bonus: { upper: 63, bonus: 35, lower: 20, total: 118 } });
});

/** Plays one turn: roll, hold the dice of the most common value, roll twice more, score the best open row. */
async function playTurn(page) {
  const roll = page.locator('.dice-five-roll');
  await roll.click();
  for (let r = 1; r < 3; r++) {
    await expect(page.locator('.dice-five-die.roll')).toHaveCount(0);
    await expect(roll).toBeEnabled();
    const dice = await page.evaluate(() => [...document.querySelectorAll('.dice-five-die')].map((d) => d.querySelectorAll('i.on').length));
    const c = [0, 0, 0, 0, 0, 0, 0];
    dice.forEach((v) => c[v]++);
    const keep = c.indexOf(Math.max(...c));
    for (let s = 0; s < 5; s++) {
      const held = (await page.locator('.dice-five-die').nth(s).getAttribute('aria-pressed')) === 'true';
      if ((dice[s] === keep) !== held) await page.locator('.dice-five-die').nth(s).click();
    }
    if (dice.every((v) => v === keep)) break;
    await roll.click();
  }
  await expect(page.locator('.dice-five-die.roll')).toHaveCount(0);
  const rows = page.locator('.dice-five-row.pot:not([disabled])');
  await expect(rows.first()).toBeVisible();
  const top = page.locator('.dice-five-row.top:not([disabled])');
  await ((await top.count()) ? top.first() : rows.first()).click();
}

test('Dice Five: a full solo game ends in ctx.finish with the sheet total', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await open(page);
  await mount(page, 'dice-five', { mode: 'duel', seed: 1234, options: {} });
  for (let t = 0; t < 13; t++) await playTurn(page);
  await expect.poll(() => page.evaluate(() => window.__fin)).not.toBeNull();
  const fin = await page.evaluate(() => window.__fin);
  const shown = Number(await page.locator('.dice-five-total b').textContent());
  expect(fin.score).toBe(shown);
  expect(fin.score).toBeGreaterThan(0);
  expect(fin.data.zeros).toBeGreaterThanOrEqual(0);
  await expect(page.locator('.dice-five-row.filled')).toHaveCount(13);
  expect(errors).toEqual([]);
});

test('Dice Five: the rolls depend only on the seed, not on which dice are held', async ({ page }) => {
  await open(page);
  const face = () => page.evaluate(() => [...document.querySelectorAll('.dice-five-die')].map((d) => d.querySelectorAll('i.on').length));
  const run = async (hold) => {
    await mount(page, 'dice-five', { mode: 'duel', seed: 77, options: {} });
    await page.keyboard.press('r');
    await expect(page.locator('.dice-five-die.roll')).toHaveCount(0);
    const first = await face();
    if (hold) await page.keyboard.press('1');
    await page.keyboard.press('r');
    await expect(page.locator('.dice-five-die.roll')).toHaveCount(0);
    return { first, second: await face() };
  };
  const a = await run(false), b = await run(true);
  expect(a.first).toEqual(b.first);
  expect(b.second[0]).toBe(a.first[0]); // held die stays
  expect(b.second.slice(1)).toEqual(a.second.slice(1)); // the others get the same values as without holding
});

test('Dice Five together: two players take turns and finish with a ranking', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await open(page);
  await mount(page, 'dice-five', { mode: 'local', seed: 5, players: [{ name: 'Ann', avatar: 'A' }, { name: 'Bob', avatar: 'B' }] });
  await expect(page.locator('.dice-five-p')).toHaveCount(2);
  await expect(page.locator('.dice-five-p.on')).toContainText('Ann');
  await playTurn(page);
  await expect(page.locator('.dice-five-p.on')).toContainText('Bob');
  for (let t = 1; t < 26; t++) await playTurn(page);
  await expect.poll(() => page.evaluate(() => window.__fin)).not.toBeNull();
  const fin = await page.evaluate(() => window.__fin);
  expect(fin.ranking.slice().sort()).toEqual([0, 1]);
  expect(fin.points).toHaveLength(2);
  expect(fin.points[fin.ranking[0]]).toBeGreaterThanOrEqual(fin.points[fin.ranking[1]]);
  expect(errors).toEqual([]);
});

test('Merge rules: lines slide and merge once per move', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const { slideLine, move, canMove } = App.mergeTilesRules;
    return {
      a: slideLine([2, 2, 2, 2]).out, b: slideLine([0, 4, 4, 8]).out, c: slideLine([2, 0, 2, 4]).out, gained: slideLine([2, 2, 4, 4]).gained,
      right: move([2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4, 'right').grid.slice(0, 4),
      stuck: canMove([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2], 4),
    };
  });
  expect(r).toEqual({ a: [4, 4, 0, 0], b: [8, 8, 0, 0], c: [4, 4, 0, 0], gained: 12, right: [0, 0, 0, 4], stuck: false });
});

test('Merge: keyboard moves, and the same seed gives the same spawns', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const grid = () => page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.merge-tiles-t:not(.gone)').forEach((t) => out.push([+t.style.getPropertyValue('--x'), +t.style.getPropertyValue('--y'), +t.textContent]));
    return out.sort((a, b) => a[1] - b[1] || a[0] - b[0]).map((x) => x.join(':')).join(' ');
  });
  const play = async (seed) => {
    await mount(page, 'merge-tiles', { mode: 'duel', seed, options: { size: 4 } });
    const boards = [await grid()];
    for (const k of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
      await page.keyboard.press(k);
      await page.waitForTimeout(220);
      boards.push(await grid());
    }
    return { boards, moves: await page.locator('.g-bar .stat').nth(2).locator('b').textContent() };
  };
  const a = await play(4242), b = await play(4242), c = await play(999);
  expect(a.boards[0].split(' ')).toHaveLength(2); // two orbs to start
  expect(a).toEqual(b);
  expect(c.boards).not.toEqual(a.boards);
  expect(Number(a.moves)).toBeGreaterThan(0);
  await expect(page.locator('.merge-tiles .btn', { hasText: 'Undo' })).toHaveCount(0); // no undo in a duel
  expect(errors).toEqual([]);
});

test('Merge solo: undo restores the board and replays the same spawn; the game resumes', async ({ page }) => {
  await open(page, '#/merge-tiles');
  await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
  const state = () => page.evaluate(() => App.store.get(App.profile.key('g:merge-tiles:save'), null));
  let before = await state();
  for (const k of ['ArrowLeft', 'ArrowUp', 'ArrowRight']) {
    before = await state();
    await page.keyboard.press(k);
    await page.waitForTimeout(200);
    if ((await state()).moves > before.moves) break;
  }
  const after = await state();
  expect(after.moves).toBe(before.moves + 1);
  await page.locator('.merge-tiles .btn', { hasText: 'Undo' }).click();
  expect((await state()).grid).toEqual(before.grid);
  await page.reload();
  await expect(page.locator('.merge-tiles-board')).toBeVisible();
  expect((await state()).grid).toEqual(before.grid);
  expect(await page.locator('.merge-tiles-t').count()).toBe(before.grid.filter(Boolean).length);
});

test('Merge finishes when no move is left', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await page.evaluate(() => {
    // one move left (right); after it the board is stuck whatever spawns in the corner
    const grid = [2, 4, 2, 4, 4, 2, 4, 2, 8, 4, 2, 8, 8, 16, 2, 2];
    App.store.set(App.profile.key('g:merge-tiles:save'), { v: 1, n: 4, seed: 1, grid, score: 100, moves: 50, k: 60, top: 16, undos: 0, combo: 0, prev: null });
    App.store.set(App.profile.key('g:merge-tiles:set:size'), 4);
  });
  await page.goto('./#/merge-tiles');
  await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
  await expect(page.locator('.g-bar .stat').first().locator('b')).toHaveText('100');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.modal-bg h2')).toHaveText('No moves left');
  await expect(page.locator('.modal-bg')).toContainText('104'); // 100 + the merge of two 2s
  expect(errors).toEqual([]);
});
