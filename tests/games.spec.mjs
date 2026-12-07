import { test, expect } from '@playwright/test';
import { gameIds, watchErrors, skipIntros } from './helpers.mjs';

test('startscherm laadt en toont alle spellen', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page); // terugkerende speler: direct het startscherm, niet de welkomstpagina
  await page.goto('./');
  await expect(page.locator('#app .topbar')).toBeVisible();
  expect(await page.evaluate(() => App.games.length)).toBe(gameIds.length);
  expect(errors).toEqual([]);
});

for (const id of gameIds) {
  test(`spel ${id} start zonder fouten`, async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./');
    const levels = await page.evaluate((id) => {
      const g = App.byId[id];
      if (!g || !App.levels.has(g)) return 0;
      const done = {};
      for (let i = 1; i < g.levels.count; i++) done[i] = 1; // alle levels vrijspelen
      App.profile.set('lv:' + id, done);
      return g.levels.count;
    }, id);
    const routes = ['#/' + id];
    if (levels) routes.push(`#/${id}/levels`, `#/${id}/level/1`, `#/${id}/level/${Math.ceil(levels / 2)}`, `#/${id}/level/${levels}`);
    for (const route of routes) {
      await page.goto('./' + route);
      await page.waitForTimeout(300);
      await expect(page.locator('.empty', { hasText: 'kon niet starten' }), route).toHaveCount(0);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(overflow, `${route} schuift horizontaal`).toBeLessThanOrEqual(1);
      await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
    }
    expect(errors).toEqual([]);
  });
}
