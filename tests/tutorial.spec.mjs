import { test, expect } from '@playwright/test';
import { gameIds, stubVotes, watchErrors } from './helpers.mjs';

/* Interactive first-round tutorials (js/core/tutorial.js, js/shell/tutorial.js). Sudoku's tutorial plays a fixed mini
   sudoku (seed and options in its `tutorial` field) and waits for the player to select a cell and place a number. */

async function fresh(page, except) {
  await page.context().routeWebSocket(/\/realtime\/v1\/websocket/, () => {});
  await stubVotes(page);
  // every game's first-open dialog is already seen, except the one under test
  await page.addInitScript(([ids, except]) => ids.filter((id) => id !== except).forEach((id) => localStorage.setItem('playdeck:seen:' + id, 'true')), [gameIds, except]);
}

test('Sudoku offers its tutorial on first open and the player completes it', async ({ page }) => {
  const errors = watchErrors(page);
  await fresh(page, 'sudoku');
  await page.goto('./#/sudoku');
  const offer = page.locator('.modal', { hasText: 'New to Sudoku?' });
  await expect(offer).toBeVisible();
  await offer.getByRole('button', { name: 'Show me' }).click();

  const bubble = page.locator('.coach-bubble');
  await expect(bubble).toBeVisible();
  await expect(page.locator('.mode-banner.tutorial')).toContainText('Practice round');
  // a fixed mini sudoku: 6×6
  await expect(page.locator('.sd.board > div')).toHaveCount(36);
  await expect(bubble).toContainText('Step 1 of 5');
  await expect(page.locator('.coach-spot')).toBeVisible();
  await expect(page.locator('.coach [role=status]')).toContainText('Step 1 of 5');
  await expect(page.locator('.coach-next')).toBeFocused();
  await page.locator('.coach-next').click();

  // step 2 waits for the player: no Next button, select an empty cell
  await expect(bubble).toContainText('Step 2 of 5');
  await expect(page.locator('.coach-next')).toBeHidden();
  await page.locator('.sd.board > div:not(.given)').first().click();

  await expect(bubble).toContainText('Step 3 of 5');
  await page.locator('.sd-pad button').first().click();

  await expect(bubble).toContainText('Step 4 of 5');
  await page.locator('.coach-next').click();
  await expect(bubble).toContainText('Step 5 of 5');
  await expect(page.locator('.coach-next')).toHaveText('Done');
  await page.locator('.coach-next').click();
  await expect(bubble).toHaveCount(0);
  expect(await page.evaluate(() => App.profile.get('tut:sudoku', null))).toMatchObject({ done: expect.any(Number) });
  // nothing of the practice round is saved over a real game
  expect(await page.evaluate(() => (App.profile.get('g:sudoku:save', null) || {}).var)).not.toBe('mini');

  // the same puzzle every time: the fixed seed
  const grid = await page.evaluate(() => Array.from(document.querySelectorAll('.sd.board > div.given')).map((d) => d.textContent).join(''));
  await page.locator('.mode-banner.tutorial button', { hasText: 'Play for real' }).click();
  await expect(page.locator('.mode-banner.tutorial')).toHaveCount(0);
  await page.evaluate(() => App.shell.startTutorial(App.byId.sudoku));
  await expect(page.locator('.coach-bubble')).toBeVisible();
  expect(await page.evaluate(() => Array.from(document.querySelectorAll('.sd.board > div.given')).map((d) => d.textContent).join(''))).toBe(grid);
  expect(errors).toEqual([]);
});

test('a tutorial can be skipped, replayed from the help dialog and left with Escape', async ({ page }) => {
  const errors = watchErrors(page);
  await fresh(page, 'sudoku');
  await page.goto('./#/sudoku');
  const offer = page.locator('.modal', { hasText: 'New to Sudoku?' });
  await offer.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(offer).toHaveCount(0);
  await expect(page.locator('.coach')).toHaveCount(0);
  expect(await page.evaluate(() => App.profile.get('tut:sudoku', null))).toMatchObject({ skipped: expect.any(Number) });

  // not offered again
  await page.reload();
  await expect(page.locator('.sd.board')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('.modal')).toHaveCount(0);

  // replay from the help dialog
  await page.evaluate(() => App.shell.openHelp(App.byId.sudoku));
  await page.getByRole('button', { name: 'Show me how' }).click();
  await expect(page.locator('.coach-bubble')).toContainText('Step 1 of 5');
  await page.keyboard.press('Escape');
  await expect(page.locator('.coach')).toHaveCount(0);

  // the skip button in the bubble
  await page.evaluate(() => App.shell.startTutorial(App.byId.sudoku));
  await page.getByRole('button', { name: 'Skip tutorial' }).click();
  await expect(page.locator('.coach')).toHaveCount(0);
  expect(await page.evaluate(() => App.profile.get('tut:sudoku', null))).toMatchObject({ skipped: expect.any(Number) });
  expect(errors).toEqual([]);
});

test('every tutorial is valid and points at elements that exist', async ({ page }) => {
  const errors = watchErrors(page);
  await fresh(page, 'none');
  await page.goto('./');
  await page.waitForFunction(() => window.App && App.loadGame);
  const ids = await page.evaluate(async (ids) => {
    const games = await Promise.all(ids.map((id) => App.loadGame(id)));
    return games.filter((g) => g && g.tutorial).map((g) => g.id);
  }, gameIds);
  expect(ids.length).toBeGreaterThanOrEqual(8);
  const invalid = await page.evaluate(async (ids) => {
    await App.shell.loadCoach();
    return ids.map((id) => [id, App.coach.specErrors(App.byId[id].tutorial)]).filter((x) => x[1].length);
  }, ids);
  expect(invalid).toEqual([]);
  for (const id of ids) {
    await page.goto('./#/' + id);
    await page.waitForFunction((id) => App.shell.current() && App.shell.current().game.id === id, id);
    await page.evaluate((id) => App.shell.startTutorial(App.byId[id]), id);
    await expect(page.locator('.coach-bubble'), id).toBeVisible();
    // the first step's target (if any) is on the board
    const missing = await page.evaluate((id) => {
      const g = App.byId[id], root = App.shell.current().ctx.root, s = g.tutorial.steps[0];
      if (!s.target) return null;
      const el = typeof s.target === 'function' ? s.target(root) : root.querySelector(s.target);
      return el ? null : String(s.target);
    }, id);
    expect(missing, id + ': first step target').toBeNull();
    await page.keyboard.press('Escape');
    await expect(page.locator('.coach'), id).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
