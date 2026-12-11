import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* Pyramid (js/games/pyramid.js): a king goes with one tap, two cards that make 13 go together, the stock draws onto
   the waste, Undo puts things back, and a level opens with its goal. */

const SHOTS = process.env.PD_SHOTS;

async function open(page, hash) {
  await skipIntros(page);
  await page.goto('./' + hash);
  await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
}
const rankOf = (id) => (id % 13) + 1;

test.describe('pyramid', () => {
  test('pairs of 13 and kings leave the pyramid, the stock draws, Undo brings a card back', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, '#/pyramid');
    await expect(page.locator('.py-card')).toHaveCount(52);
    await expect(page.locator('.py-card.free')).toHaveCount(7);
    if (SHOTS) await page.screenshot({ path: SHOTS + '/pyramid.png' });
    // play greedily through the UI until something was removed and the stock was used
    let removed = 0;
    for (let step = 0; step < 80 && removed < 4; step++) {
      const free = await page.locator('.py-card.free').evaluateAll((els) => els.map((e) => +e.dataset.id));
      const king = free.find((id) => rankOf(id) === 13);
      let pair = king != null ? [king] : null;
      for (let a = 0; !pair && a < free.length; a++) for (let b = a + 1; !pair && b < free.length; b++) if (rankOf(free[a]) + rankOf(free[b]) === 13) pair = [free[a], free[b]];
      if (!pair) { await page.locator('.py-stock').click(); continue; }
      for (const id of pair) await page.locator(`.py-card[data-id="${id}"]`).click();
      await expect(page.locator(`.py-card[data-id="${pair[0]}"]`)).toHaveClass(/gone/);
      removed += pair.length;
    }
    expect(removed).toBeGreaterThan(0);
    const gone = await page.locator('.py-card.gone').count();
    await page.keyboard.press('u');
    await expect(page.locator('.py-card.gone')).not.toHaveCount(gone);
    if (SHOTS) await page.screenshot({ path: SHOTS + '/pyramid-play.png' });
    expect(errors).toEqual([]);
  });

  test('a level opens with its goal and the stock can be turned over', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, '#/pyramid/level/1');
    await expect(page.getByText(/Clear the pyramid with 6 passes/)).toBeVisible();
    for (let i = 0; i < 24; i++) await page.keyboard.press('d');
    await expect(page.locator('.py-stock')).toHaveAttribute('aria-label', /Turn the waste over \(5 left\)/);
    await page.keyboard.press('d');
    await expect(page.locator('.py-card.back')).toHaveCount(24);
    await expect(page.locator('.py-stock')).toHaveAttribute('aria-label', /Stock, 24 cards/);
    expect(errors).toEqual([]);
  });
});
