import { test, expect } from '@playwright/test';
import { gameIds, watchErrors } from './helpers.mjs';

test('nieuwe bezoeker ziet eerst de welkomstpagina met alle spellen', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  await expect(page.locator('#welkom')).toBeVisible();
  await expect(page.locator('#app')).toBeHidden();
  await expect(page.locator('#welkom h1')).toContainText(String(gameIds.length));
  await expect(page.locator('#wk-games .card')).toHaveCount(gameIds.length);
  await expect(page.locator('#wk-open-source')).toContainText('MIT-licentie');
  // filteren op categorie
  await page.locator('#wk-cats .chip', { hasText: 'Bord' }).click();
  const bord = await page.locator('#wk-games .card').count();
  expect(bord).toBeGreaterThan(0);
  expect(bord).toBeLessThan(gameIds.length);
  // ankers scrollen zonder de app te openen
  await page.locator('#welkom .pill').click();
  await expect(page.locator('#welkom')).toBeVisible();
  // Speel nu → startscherm van de app
  await page.locator('#welkom .lp-hero [data-play]').click();
  await expect(page.locator('#welkom')).toBeHidden();
  await expect(page.locator('#app .search input')).toBeVisible();
  expect(errors).toEqual([]);
});

test('de welkomstpagina staat als gewone HTML in de pagina (SEO)', async ({ request }) => {
  const html = await (await request.get('./')).text();
  expect(html).toContain('<link rel="canonical" href="https://playdeck.infaris.app/">');
  expect(html).toContain('"@type":"ItemList"');
  expect((html.match(/class="card"/g) || []).length).toBe(gameIds.length);
  const robots = await (await request.get('./robots.txt')).text();
  expect(robots).toContain('sitemap.xml');
  expect(await (await request.get('./sitemap.xml')).text()).toContain('<urlset');
});

test('wie al gespeeld heeft gaat direct naar de app, #/welkom opent de welkomstpagina', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('speelkamer:welkom', 'true'));
  await page.goto('./');
  await expect(page.locator('#app .search input')).toBeVisible();
  await expect(page.locator('#welkom')).toBeHidden();
  await page.goto('./#/welkom');
  await expect(page.locator('#welkom')).toBeVisible();
  // een spelkaart opent het spel in de app
  await page.locator('#wk-games .card').first().click();
  await expect(page.locator('#welkom')).toBeHidden();
  await expect(page.locator('.game-top')).toBeVisible();
});

test('de tegels bovenaan openen hun spel', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#wk-tiles .lp-tile-link')).toHaveCount(12);
  await page.locator('#wk-tiles .lp-tile-link[href="#/sudoku"]').click();
  await expect(page).toHaveURL(/#\/sudoku$/);
  await expect(page.locator('#welkom')).toBeHidden();
  await expect(page.locator('.game-top')).toContainText('Sudoku');
});

test('/over/ stuurt door naar de welkomstpagina', async ({ page }) => {
  await page.goto('./over/');
  await expect(page).toHaveURL(/#\/welkom$/);
  await expect(page.locator('#welkom')).toBeVisible();
});
