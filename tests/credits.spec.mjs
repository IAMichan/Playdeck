import { test, expect } from '@playwright/test';
import { gameIds, skipIntros, watchErrors } from './helpers.mjs';

test('every game names its maker and the day it was added', async ({ page }) => {
  await page.goto('./#/');
  const missing = await page.evaluate(() => App.games.filter((g) => !App.authors(g).length || !/^\d{4}-\d{2}-\d{2}$/.test(g.added || '')).map((g) => g.id));
  expect(missing).toEqual([]);
  expect(await page.evaluate(() => App.games.length)).toBe(gameIds.length);
  // the contract rejects anything that is not a GitHub username or a date
  const errors = await page.evaluate(() => App.validateGame({ id: 'zz', name: 'Z', cat: 'puzzle', desc: 'd', icon: '', mount() {}, by: 'not a name', added: '7-12-2026' }));
  expect(errors.join(' ')).toContain('"by"');
  expect(errors.join(' ')).toContain('"added"');
});

test('Settings open the changelog and the credits; the help dialog shows the maker', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/');
  await page.getByRole('button', { name: 'Settings' }).first().click();
  await page.locator('.settings-row', { hasText: 'Changelog' }).getByRole('button').click();
  await expect(page).toHaveURL(/#\/changelog$/);
  await expect(page.locator('.cl-row').first()).toBeVisible();
  expect(await page.locator('.cl-row').count()).toBe(gameIds.length);
  await expect(page.locator('.cl-row', { hasText: 'Sudoku' })).toContainText('Added by @IAMichan');
  await expect(page.locator('.cl-row a').first()).toHaveAttribute('href', 'https://github.com/IAMichan');

  await page.getByRole('button', { name: 'Credits' }).click();
  await expect(page).toHaveURL(/#\/credits$/);
  await expect(page.locator('.cr-maker', { hasText: '@IAMichan' })).toContainText(`${gameIds.length} games`);
  await expect(page.getByText('jsQR')).toBeVisible();

  // back goes home with Settings open again
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.locator('.modal h2', { hasText: 'Settings' })).toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();

  await page.goto('./#/sudoku');
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(page.locator('.made-by')).toContainText('Made by @IAMichan');
  await expect(page.locator('.made-by')).toContainText('added 7 December 2026');
  await page.locator('.made-by').getByRole('button', { name: 'All credits' }).click();
  await expect(page).toHaveURL(/#\/credits$/);
  await expect(page.locator('.modal-bg')).toHaveCount(0);
  expect(errors).toEqual([]);
});
