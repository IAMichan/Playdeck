import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* Home with a category picked (js/shell/home.js, js/shell/nav.js): there is always a clear way back to every game. */

test('a category on the home screen has a way back to all games', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  const home = page.locator('#app .home');
  await expect(home.locator('.section-h h2', { hasText: 'All games' })).toBeVisible();

  // a category: its name as the title, the full home screen hidden, an 'All games' button to go back
  await home.locator('.chip', { hasText: 'Arcade' }).click();
  await expect(home.locator('.chip.active')).toContainText('Arcade');
  await expect(home.locator('.filtered-h h2')).toHaveText('Arcade');
  await expect(home.locator('.shelves')).toBeHidden();
  await home.locator('.back-all').click();
  await expect(home.locator('.chip.active')).toContainText('All');
  await expect(home.locator('.filtered-h')).toHaveCount(0);
  await expect(home.locator('.shelves')).toBeVisible();

  // the Play tab, tapped while on it, also goes back from a category
  await home.locator('.chip', { hasText: 'Arcade' }).click();
  await expect(home.locator('.filtered-h h2')).toHaveText('Arcade');
  await page.locator('.tabbar a[href="#/"]').click();
  await expect(home.locator('.chip.active')).toContainText('All');

  // and a category is not kept for the next visit
  await home.locator('.chip', { hasText: 'Arcade' }).click();
  await page.reload();
  await expect(page.locator('#app .home .chip.active')).toContainText('All');
  expect(errors).toEqual([]);
});
