import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors } from './helpers.mjs';

test('the daily challenge is a small, varied selection that is the same for everyone', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/daily');
  await expect(page.locator('.daily-row')).toHaveCount(5);
  const r = await page.evaluate(() => {
    const days = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];
    const picks = days.map((d) => App.progress.dailyGames(d).map((g) => g.id));
    return {
      sizes: picks.map((p) => p.length),
      stable: JSON.stringify(App.progress.dailyGames('2026-12-07').map((g) => g.id)) === JSON.stringify(picks[0]),
      cats: days.map((d) => ['logic', 'puzzle', 'arcade', 'words'].every((c) => App.progress.dailyGames(d).some((g) => g.cat === c))),
      varies: new Set(picks.map((p) => p.join())).size > 1,
      outside: App.progress.dailyPool().find((g) => !App.progress.isDaily(g)).id,
    };
  });
  expect(r.sizes.every((n) => n === 5)).toBe(true);
  expect(r.stable).toBe(true);
  expect(r.cats.every(Boolean)).toBe(true);
  expect(r.varies).toBe(true);
  // a game that is not in today's selection sends you back to the overview
  await page.goto('./#/daily/' + r.outside);
  await expect(page).toHaveURL(/#\/daily$/);
  expect(errors).toEqual([]);
});
