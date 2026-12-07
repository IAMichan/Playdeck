import { test, expect } from '@playwright/test';
import { gameIds, watchErrors } from './helpers.mjs';

test('landing page shows all games and the open source section', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./over/');
  await expect(page.locator('h1')).toContainText(String(gameIds.length));
  await expect(page.locator('#games .card')).toHaveCount(gameIds.length);
  await expect(page.locator('#open-source')).toContainText('MIT license');
  // filter by category
  await page.locator('#cats .chip:has-text("Board")').click();
  const bord = await page.locator('#games .card').count();
  expect(bord).toBeGreaterThan(0);
  expect(bord).toBeLessThan(gameIds.length);
  // a game card opens the game in the app
  await page.locator('#games .card').first().click();
  await expect(page.locator('.topbar')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the service worker leaves the landing page alone @chromium-only', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'service worker check only in Chromium');
  await page.goto('./');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.goto('./over/');
  await expect(page.locator('.lp-hero h1')).toBeVisible();
  await expect(page.locator('#app')).toHaveCount(0);
});

test('landing page can be switched to Dutch', async ({ page }) => {
  await page.goto('./over/');
  await page.locator('#lang').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
  await expect(page.locator('#open-source')).toContainText('MIT-licentie');
  await expect(page.locator('#cats .chip', { hasText: 'Bord' })).toHaveCount(1);
});
