import { test, expect } from '@playwright/test';
import { gameIds, watchErrors } from './helpers.mjs';

test('a new visitor first sees the welcome page with all games', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  await expect(page.locator('#welcome')).toBeVisible();
  await expect(page.locator('#app')).toBeHidden();
  await expect(page.locator('#welcome h1')).toContainText(String(gameIds.length));
  await expect(page.locator('#wc-games .card')).toHaveCount(gameIds.length);
  await expect(page.locator('#wc-open-source')).toContainText('MIT license');
  // filter by category
  await page.locator('#wc-cats .chip', { hasText: 'Board' }).click();
  const bord = await page.locator('#wc-games .card').count();
  expect(bord).toBeGreaterThan(0);
  expect(bord).toBeLessThan(gameIds.length);
  // anchors scroll without opening the app
  await page.locator('#welcome .lp-kicker').click();
  await expect(page.locator('#welcome')).toBeVisible();
  // Play now → the app's home screen
  await page.locator('#welcome .lp-hero [data-play]').click();
  await expect(page.locator('#welcome')).toBeHidden();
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

test('returning players go straight to the app, #/welcome opens the welcome page', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('playdeck:welcome', 'true'));
  await page.goto('./');
  await expect(page.locator('#app .search input')).toBeVisible();
  await expect(page.locator('#welcome')).toBeHidden();
  await page.goto('./#/welcome');
  await expect(page.locator('#welcome')).toBeVisible();
  // a game card opens the game in the app
  await page.locator('#wc-games .card').first().click();
  await expect(page.locator('#welcome')).toBeHidden();
  await expect(page.locator('.game-top')).toBeVisible();
});

test('the tiles at the top open their game', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#wc-tiles .lp-tile-link')).toHaveCount(12);
  await page.locator('#wc-tiles .lp-tile-link[href="#/sudoku"]').click();
  await expect(page).toHaveURL(/#\/sudoku$/);
  await expect(page.locator('#welcome')).toBeHidden();
  await expect(page.locator('.game-top')).toContainText('Sudoku');
});

test('/over/ redirects to the welcome page', async ({ page }) => {
  await page.goto('./over/');
  await expect(page).toHaveURL(/#\/welcome$/);
  await expect(page.locator('#welcome')).toBeVisible();
});

test('the welcome page can be switched to Dutch', async ({ page }) => {
  await page.goto('./');
  await page.locator('#wc-lang').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
  // still the welcome page after the reload: the language alone doesn't make you a returning player
  await expect(page.locator('#welcome')).toBeVisible();
  await expect(page.locator('#wc-open-source')).toContainText('MIT-licentie');
  await expect(page.locator('#wc-cats .chip', { hasText: 'Bord' })).toHaveCount(1);
  await expect(page.locator('#welcome h1')).toContainText('gratis spellen');
  await expect(page).toHaveTitle(/gratis spellen/);
});

test('in Dutch, a refresh never shows the English welcome page first', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('playdeck:lang', '"nl"'));
  // hold back welcome.js (which translates the page): the English HTML must stay hidden in the meantime
  let release;
  const held = new Promise((r) => { release = r; });
  await page.route('**/js/shell/welcome.js', async (route) => { await held; await route.continue(); });
  await page.goto('./#/welcome', { waitUntil: 'commit' });
  await expect(page.locator('#welcome h1')).toBeAttached();
  await expect(page.locator('#welcome')).toBeHidden();
  release();
  await expect(page.locator('#welcome')).toBeVisible();
  await expect(page.locator('#welcome h1')).toContainText('gratis spellen');
});
