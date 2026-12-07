import { test, expect } from '@playwright/test';
import { gameIds, watchErrors } from './helpers.mjs';

test('landingspagina toont alle spellen en de open-sourcesectie', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./over/');
  await expect(page.locator('h1')).toContainText(String(gameIds.length));
  await expect(page.locator('#games .card')).toHaveCount(gameIds.length);
  await expect(page.locator('#open-source')).toContainText('MIT-licentie');
  // filteren op categorie
  await page.locator('#cats .chip:has-text("Bord")').click();
  const bord = await page.locator('#games .card').count();
  expect(bord).toBeGreaterThan(0);
  expect(bord).toBeLessThan(gameIds.length);
  // een spelkaart opent het spel in de app
  await page.locator('#games .card').first().click();
  await expect(page.locator('.topbar')).toBeVisible();
  expect(errors).toEqual([]);
});

test('de service worker laat de landingspagina met rust @chromium-only', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'service worker-controle alleen in Chromium');
  await page.goto('./');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.goto('./over/');
  await expect(page.locator('.lp-hero h1')).toBeVisible();
  await expect(page.locator('#app')).toHaveCount(0);
});
