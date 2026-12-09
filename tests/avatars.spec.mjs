import { expect, test } from '@playwright/test';
import { skipIntros } from './helpers.mjs';

test.use({ serviceWorkers: 'block' });

test('avatars are drawn once the drawings load after the first screen', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./#/profile');
  const av = page.locator('.pf-av .avatar');
  await expect(av).toHaveClass(/drawn/);
  await expect(av.locator('svg')).toBeVisible();
  await expect(page.locator('.avatar[data-av]')).toHaveCount(0);
  // the choice is still stored as the emoji, so other devices and older versions understand it
  expect(await page.evaluate(() => App.profile.AVATARS.includes(App.profile.active().avatar))).toBe(true);
  // every avatar you can pick has a drawing
  expect(await page.evaluate(() => App.profile.AVATARS.filter((a) => !App.avatarArt(a)))).toEqual([]);
});

test('an avatar shown before the drawings load is swapped for the drawing', async ({ page }) => {
  await page.route(/js\/core\/avatars\.js/, async (route) => { await new Promise((r) => setTimeout(r, 800)); await route.continue(); });
  await skipIntros(page);
  await page.goto('./#/profile', { waitUntil: 'domcontentloaded' });
  const av = page.locator('.pf-av .avatar');
  await expect(av).toHaveAttribute('data-av', /.+/);
  await expect(av).toHaveClass(/drawn/);
  await expect(av).not.toHaveAttribute('data-av', /.*/);
});
