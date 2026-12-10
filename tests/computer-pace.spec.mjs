import { test, expect } from '@playwright/test';
import { skipIntros } from './helpers.mjs';

/* The computer takes about as long over a move as a person would (thinkMs in js/core/turnbased.js), so you can see
   what it does. Automated tests keep the old short pause; the second test turns that off to see the real pace. */

test('thinkMs: forced moves are quick, many choices take longer, the opening and extra turns go faster', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./');
  const r = await page.evaluate(() => {
    const t = App.turnbased.thinkMs;
    const us = [0, 0.3, 0.6, 0.89, 0.95, 0.999];
    const all = (o) => us.map((u) => t({ ...o, u }));
    return {
      forced: all({ moves: 1, nth: 5 }),
      few: all({ moves: 4, nth: 5 }),
      many: all({ moves: 40, nth: 5 }),
      huge: all({ moves: 5000, nth: 5, level: 2 }),
      opening: t({ moves: 20, nth: 0, u: 0.5 }), middle: t({ moves: 20, nth: 6, u: 0.5 }),
      again: t({ moves: 20, nth: 6, again: true, u: 0.5 }),
      easy: t({ moves: 20, nth: 6, level: 0, u: 0.5 }), hard: t({ moves: 20, nth: 6, level: 2, u: 0.5 }),
      same: [t({ moves: 9, nth: 2, u: 0.42 }), t({ moves: 9, nth: 2, u: 0.42 })],
    };
  });
  for (const ms of r.forced) expect(ms).toBeLessThan(650);
  for (const ms of [...r.forced, ...r.few, ...r.many, ...r.huge]) { expect(ms).toBeGreaterThanOrEqual(380); expect(ms).toBeLessThanOrEqual(3400); }
  r.few.forEach((ms, i) => expect(r.many[i]).toBeGreaterThan(ms));
  expect(Math.max(...r.many)).toBeGreaterThan(1500);
  expect(r.opening).toBeLessThan(r.middle);
  expect(r.again).toBeLessThan(r.middle);
  expect(r.easy).toBeLessThan(r.hard);
  expect(r.same[0]).toBe(r.same[1]); // the same random number gives the same pause, so a seeded round stays the same
});

test('against a person the computer takes its time and shows that it is thinking', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  await skipIntros(page);
  await page.goto('./#/tic-tac-toe');
  await page.locator('.tb-mode').first().click();
  const cells = page.locator('.board-stage button');
  await cells.first().waitFor();
  const marked = () => page.evaluate(() => [...document.querySelectorAll('.board-stage button')].filter((b) => b.childElementCount).length);
  await cells.nth(Math.floor((await cells.count()) / 2)).click();
  const t0 = Date.now();
  await expect(page.locator('.tb-player.turn small')).toHaveText(/thinking|denkt na/);
  await page.waitForTimeout(300);
  expect(await marked()).toBe(1);
  await expect.poll(marked, { timeout: 5000 }).toBe(2);
  expect(Date.now() - t0).toBeGreaterThan(380);
});

test('the computer pace is a setting: in Settings and next to the computer level, and it scales the pause', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./#/settings');
  const row = page.locator('.settings-row', { hasText: /Computer pace|Tempo van de computer/ });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: /Calm|Rustig/ }).click();
  expect(await page.evaluate(() => [App.turnbased.pace.key(), App.turnbased.pace.get()])).toEqual(['calm', 1.6]);
  await row.getByRole('button', { name: /Fast|Snel/ }).click();
  expect(await page.evaluate(() => App.turnbased.pace.get())).toBeLessThan(1);
  // the board game's own settings show the same choice
  await page.goto('./#/tic-tac-toe');
  await expect(page.locator('.set-row', { hasText: /Computer pace|Tempo computer/ }).locator('.choice-btn')).toHaveText(/Fast|Snel/);
  await page.evaluate(() => App.store.set('aiPace', 'nonsense'));
  expect(await page.evaluate(() => [App.turnbased.pace.key(), App.turnbased.pace.get()])).toEqual(['normal', 1]);
});
