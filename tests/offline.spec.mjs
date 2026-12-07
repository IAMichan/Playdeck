import { test, expect } from '@playwright/test';
import { skipIntros } from './helpers.mjs';

test('works offline and after reload thanks to the service worker @chromium-only', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'offline emulation with a service worker is only reliable in Chromium');
  await skipIntros(page);
  await page.goto('./');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  // wait a moment for the precache to finish
  await page.evaluate(() => caches.keys().then((k) => Promise.all(k.map((n) => caches.open(n).then((c) => c.keys())))));
  await page.waitForTimeout(1500);
  await context.setOffline(true);
  for (const route of ['', '#/sudoku', '#/sudoku/level/2', '#/profile']) {
    await page.goto('./' + route);
    await page.reload();
    await expect(page.locator('#app .topbar'), route || '/').toBeVisible();
  }
});
