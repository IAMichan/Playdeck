import { test, expect } from '@playwright/test';
import { gameIds, watchErrors, skipIntros } from './helpers.mjs';

test('English is the default language', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await page.evaluate(() => App.lang)).toBe('en');
});

test('language can be switched to Dutch in Settings and back', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('playdeck:welcome', 'true')); // returning player: the app, not the welcome page
  await page.goto('./');
  await page.locator('.topbar .icon-btn[aria-label="Settings"]').click();
  await page.locator('.settings-row', { hasText: 'Language' }).getByRole('button', { name: 'Nederlands' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
  // the page reloads in Dutch and stays on Settings
  await expect(page).toHaveURL(/#\/settings$/);
  await page.locator('.settings-row', { hasText: 'Taal' }).getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('every game starts without errors in Dutch', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.addInitScript(() => localStorage.setItem('playdeck:lang', '"nl"'));
  await page.goto('./');
  for (const id of gameIds) {
    await page.goto('./#/' + id);
    await page.waitForTimeout(150);
    await expect(page.locator('.placeholder', { hasText: 'kon niet starten' }), id).toHaveCount(0);
    await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
  }
  expect(errors).toEqual([]);
});
