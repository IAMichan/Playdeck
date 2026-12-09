import { test, expect } from '@playwright/test';
import { gameIds, watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Tune (App.tune in js/core/context.js, docs/game-contract.md): every game is played in the Sandbox with all its values
   at the minimum, at the maximum and mixed, and with its feel settings at the extremes in the normal game. Nothing may
   break. And nothing played in the Sandbox counts. */

test('tune lists are checked, and values never leave their range', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  const r = await page.evaluate(() => {
    const ok = [{ key: 'speed', name: 'Speed', min: 1, max: 5, def: 2 }];
    const bad = [
      'x', [], [{ key: 'a b', name: 'A', min: 0, max: 1, def: 0 }], [{ key: 'a', name: 'A', min: 1, max: 1, def: 1 }],
      [{ key: 'a', name: 'A', min: 0, max: 1, def: 2 }], [{ key: 'a', name: 'A', min: 0, max: 1, def: 0, step: 0 }],
      [{ key: 'a', name: 'A', min: 0, max: 1, def: 0 }, { key: 'a', name: 'B', min: 0, max: 1, def: 0 }],
      [{ key: 'a', name: 'A', min: 0, max: 1, def: 0, feel: 'yes' }], [{ key: 'a', name: 'A', min: 0, max: 1, def: 0, extra: 1 }],
      [{ key: 'a', min: 0, max: 1, def: 0 }], [{ key: 'a', name: 'A', min: 0, max: 1, def: 0, fmt: 'x' }],
    ];
    const t = { key: 'k', name: 'K', min: 0.5, max: 2, step: 0.25, def: 1 };
    const C = (v) => App.tune.clean(t, v);
    return {
      ok: App.tuneErrors(ok), none: App.tuneErrors(undefined), bad: bad.map((b) => App.tuneErrors(b).length > 0),
      clean: [C(9), C(-3), C(1.3), C('x'), C(null), C(Infinity), C('1.5')],
    };
  });
  expect(r.ok).toEqual([]);
  expect(r.none).toEqual([]);
  expect(r.bad.every(Boolean)).toBe(true);
  // null is not a number: back to the default; Infinity is not finite: the default too
  expect(r.clean).toEqual([2, 0.5, 1.25, 1, 1, 1, 1.5]);
  expect(errors).toEqual([]);
});

/** Plays the open game a little: taps on its buttons, canvas and cells, and presses the usual keys. */
async function poke(page) {
  const stage = page.locator('.game-main .stage');
  for (let i = 0; i < 14; i++) {
    await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
    const targets = await stage.locator('button:not([disabled]), canvas, [role=button], .cell, td').evaluateAll((els) => els
      .filter((e) => !e.closest('.sandbox-panel, .mode-banner, .gs-make') && e.getClientRects().length)
      .map((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width * (0.2 + Math.random() * 0.6), y: r.top + r.height * (0.2 + Math.random() * 0.6) }; }));
    if (targets.length) {
      const p = targets[Math.floor(Math.random() * targets.length)];
      if (p.y > 0 && p.y < (await page.evaluate(() => innerHeight))) await page.mouse.click(p.x, p.y);
    }
    await page.keyboard.press(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter'][i % 6]);
    await page.waitForTimeout(60);
  }
}

for (const id of gameIds) {
  test(`${id}: plays in the Sandbox at the extremes, and nothing counts there`, async ({ page }) => {
    test.slow();
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./');
    await loadGames(page, [id]);
    const info = await page.evaluate((id) => { const g = App.byId[id]; return { n: App.tune.items(g).length, sandbox: App.tune.hasSandbox(g), feel: App.tune.items(g).filter((t) => t.feel).length }; }, id);
    expect(info.n, 'the game has a tune list').toBeGreaterThan(0);
    const route = info.sandbox ? `#/${id}/sandbox` : `#/${id}`;
    for (const pass of ['min', 'max', 'mixed']) {
      await page.goto('./#/');
      await loadGames(page, [id]);
      await page.evaluate(([id, pass]) => {
        const g = App.byId[id];
        App.tune.items(g).forEach((t, i) => {
          const v = pass === 'min' ? t.min : pass === 'max' ? t.max : i % 2 ? t.min : t.max;
          App.tune.set(g, t, 'sandbox', v);
          if (t.feel) App.tune.set(g, t, 'feel', v);
        });
      }, [id, pass]);
      await page.goto('./' + route);
      await page.waitForTimeout(400);
      await expect(page.locator('.empty', { hasText: "couldn't start" }), `${pass}: the game starts`).toHaveCount(0);
      if (info.sandbox) {
        await expect(page.locator('.mode-banner.sandbox')).toBeVisible();
        await expect(page.locator('.sandbox-panel input[type=range]')).toHaveCount(info.n);
      }
      await poke(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(overflow, `${pass}: the page scrolls horizontally`).toBeLessThanOrEqual(1);
      expect(errors, `${pass}: errors`).toEqual([]);
    }
    if (info.sandbox) {
      // a finished round in the Sandbox: no XP, no record, no played game, and a note that says so
      await page.goto('./#/');
      await loadGames(page, [id]);
      await page.goto(`./${route}`);
      await page.waitForTimeout(300);
      await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
      // everything stored, except the Sandbox's own values and save
      const stored = () => page.evaluate(() => Object.keys(localStorage).filter((k) => !/:(sandbox|tune):|:save:sandbox/.test(k)).sort().map((k) => k + '=' + localStorage.getItem(k)));
      // opening the game writes its 'last played' time a moment later: wait until that has settled
      let before = await stored();
      await expect.poll(async () => { const now = await stored(); const same = JSON.stringify(now) === JSON.stringify(before); before = now; return same; }, { intervals: [300] }).toBe(true);
      await page.evaluate(() => { const c = App.shell.current().ctx; c.finishedReset(); c.finish({ win: true, score: 1, stats: [['Test', '1']] }); });
      await expect(page.locator('.modal .sandbox-note')).toBeVisible();
      const after = await stored();
      expect(after).toEqual(before);
    }
    expect(errors).toEqual([]);
  });
}

test('feel settings sit under the gear, the Sandbox has its own copy of every value', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/scrap-climb');
  await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
  await page.getByRole('button', { name: 'Game settings' }).click();
  const sens = page.locator('.modal .gs-feel input[type=range]');
  await expect(sens).toHaveCount(1);
  await sens.fill('1.5');
  await expect(page.locator('.modal .gs-feel output')).toHaveText('150%');
  // applies at once to the running game, and only to the feel setting
  expect(await page.evaluate(() => App.shell.current().ctx.tune('sens'))).toBe(1.5);
  expect(await page.evaluate(() => App.shell.current().ctx.tune('grav'))).toBe(1400);
  await page.locator('.modal').getByRole('button', { name: 'Sandbox' }).click();
  await expect(page).toHaveURL(/#\/scrap-climb\/sandbox$/);
  await expect(page.locator('.mode-banner.sandbox')).toBeVisible();
  await expect.poll(() => page.evaluate(() => App.shell.current() && App.shell.current().ctx.sandbox)).toBe(true);
  const grav = page.locator('.sandbox-panel input[data-key=grav]');
  await grav.fill('600');
  expect(await page.evaluate(() => App.shell.current().ctx.tune('grav'))).toBe(600);
  // the Sandbox starts from the defaults, not from the feel setting of the normal game
  expect(await page.evaluate(() => App.shell.current().ctx.tune('sens'))).toBe(1);
  // the normal game keeps its own values
  await page.locator('.sandbox-panel').getByRole('button', { name: 'Normal game' }).click();
  await expect(page).toHaveURL(/#\/scrap-climb$/);
  await expect.poll(() => page.evaluate(() => App.shell.current() && App.shell.current().ctx.sandbox)).toBe(false);
  expect(await page.evaluate(() => [App.shell.current().ctx.tune('grav'), App.shell.current().ctx.tune('sens')])).toEqual([1400, 1.5]);
  // and back in the Sandbox, its values are still there; All standard resets them
  await page.goto('./#/scrap-climb/sandbox');
  await expect(page.locator('.sandbox-panel input[data-key=grav]')).toHaveValue('600');
  await page.locator('.sandbox-panel').getByRole('button', { name: 'All standard' }).click();
  await expect(page.locator('.sandbox-panel input[data-key=grav]')).toHaveValue('1400');
  expect(await page.evaluate(() => App.shell.current().ctx.tune('grav'))).toBe(1400);
  expect(errors).toEqual([]);
});

test('a game only played with other devices has no Sandbox', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  const roomOnly = await page.evaluate(() => App.games.filter((g) => g.multiplayer && g.multiplayer.devicesOnly).map((g) => g.id));
  for (const id of roomOnly) {
    await page.goto(`./#/${id}/sandbox`);
    await expect(page).toHaveURL(new RegExp(`#/${id}$`));
    await expect.poll(() => page.evaluate(() => App.shell.current() && App.shell.current().ctx.sandbox)).toBe(false);
    await expect(page.locator('.mode-banner.sandbox')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('board games: Undo before your first move does nothing, after it goes back to your turn', async ({ page }) => {
  // found by the Sandbox test above: Undo at the start threw away the whole history and the game crashed
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/tic-tac-toe');
  await page.getByRole('button', { name: /Against the computer/ }).click();
  const filled = () => page.locator('.ttt.board button:has(svg)').count();
  await expect(page.locator('.ttt.board button')).toHaveCount(9);
  await page.waitForTimeout(1200); // the computer may start
  const start = await filled();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.ttt.board button')).toHaveCount(9);
  expect(await filled()).toBe(start);
  await page.locator('.ttt.board button:not(:has(svg))').first().click();
  await expect.poll(filled, { timeout: 5_000 }).toBeGreaterThanOrEqual(start + 2); // your move and the computer's answer
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(filled).toBe(start);
  expect(errors).toEqual([]);
});
