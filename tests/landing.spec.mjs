import { test, expect } from '@playwright/test';
import { gameIds, watchErrors } from './helpers.mjs';

test('a new visitor first sees the welcome page with all games', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  await expect(page.locator('#welkom')).toBeVisible();
  await expect(page.locator('#app')).toBeHidden();
  await expect(page.locator('#welkom h1')).toContainText(String(gameIds.length));
  await expect(page.locator('#wk-games .card')).toHaveCount(gameIds.length);
  await expect(page.locator('#wk-open-source')).toContainText('MIT license');
  // filter by category
  await page.locator('#wk-cats .chip', { hasText: 'Board' }).click();
  const bord = await page.locator('#wk-games .card').count();
  expect(bord).toBeGreaterThan(0);
  expect(bord).toBeLessThan(gameIds.length);
  // anchors scroll without opening the app
  await page.locator('#welkom .pill').click();
  await expect(page.locator('#welkom')).toBeVisible();
  // Play now → the app's home screen
  await page.locator('#welkom .lp-hero [data-play]').click();
  await expect(page.locator('#welkom')).toBeHidden();
  await expect(page.locator('#app .search input')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the welcome page is plain HTML in the page (SEO)', async ({ request }) => {
  const html = await (await request.get('./')).text();
  expect(html).toContain('<link rel="canonical" href="https://playdeck.infaris.app/">');
  expect(html).toContain('"@type":"ItemList"');
  expect((html.match(/class="card"/g) || []).length).toBe(gameIds.length);
  const robots = await (await request.get('./robots.txt')).text();
  expect(robots).toContain('sitemap.xml');
  expect(await (await request.get('./sitemap.xml')).text()).toContain('<urlset');
});

test('returning players go straight to the app, #/welkom opens the welcome page', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('speelkamer:welkom', 'true'));
  await page.goto('./');
  await expect(page.locator('#app .search input')).toBeVisible();
  await expect(page.locator('#welkom')).toBeHidden();
  await page.goto('./#/welkom');
  await expect(page.locator('#welkom')).toBeVisible();
  // a game card opens the game in the app
  await page.locator('#wk-games .card').first().click();
  await expect(page.locator('#welkom')).toBeHidden();
  await expect(page.locator('.game-top')).toBeVisible();
});

test('the tiles at the top open their game', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#wk-tiles .lp-tile-link')).toHaveCount(12);
  await page.locator('#wk-tiles .lp-tile-link[href="#/sudoku"]').click();
  await expect(page).toHaveURL(/#\/sudoku$/);
  await expect(page.locator('#welkom')).toBeHidden();
  await expect(page.locator('.game-top')).toContainText('Sudoku');
});

test('/over/ redirects to the welcome page', async ({ page }) => {
  await page.goto('./over/');
  await expect(page).toHaveURL(/#\/welkom$/);
  await expect(page.locator('#welkom')).toBeVisible();
});

test('the welcome page can be switched to Dutch', async ({ page }) => {
  await page.goto('./');
  await page.locator('#wk-lang').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
  // still the welcome page after the reload: the language alone doesn't make you a returning player
  await expect(page.locator('#welkom')).toBeVisible();
  await expect(page.locator('#wk-open-source')).toContainText('MIT-licentie');
  await expect(page.locator('#wk-cats .chip', { hasText: 'Bord' })).toHaveCount(1);
  await expect(page.locator('#welkom h1')).toContainText('gratis spellen');
  await expect(page).toHaveTitle(/gratis spellen/);
});
