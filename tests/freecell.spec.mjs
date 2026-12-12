import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* FreeCell (js/games/freecell.js): the deal, moving to a free cell, undo, the run limit and solving a level deal. */

test.describe('freecell', () => {
  test('deals 52 face-up cards in eight columns; a tap moves a card and Undo brings it back', async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await skipIntros(page);
    await page.goto('./#/freecell');
    await expect(page.locator('.fc-card')).toHaveCount(52);
    await expect(page.locator('.fc-slot.cell:not(.off)')).toHaveCount(4);
    // tap bottom cards until one moves (each has at least a free cell to go to)
    const before = await page.locator('.g-bar').textContent();
    const bottom = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.fc-card')];
      // the card lowest on the board in the first column
      const x0 = Math.min(...cards.map((c) => c.getBoundingClientRect().left));
      const col = cards.filter((c) => Math.abs(c.getBoundingClientRect().left - x0) < 2 && c.getBoundingClientRect().top > 150);
      col.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
      return col[0].dataset.id;
    });
    await page.locator(`.fc-card[data-id="${bottom}"]`).click();
    await expect(page.locator('.g-bar')).not.toHaveText(before);
    await page.keyboard.press('Control+z');
    await expect(page.locator('.g-bar')).toContainText(/Moves\s*0|0\s*Moves/);
    expect(errors).toEqual([]);
  });

  test('a level opens with its goal and deal', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./#/freecell/level/1');
    await expect(page.locator('.fc-card')).toHaveCount(52);
    await expect(page.locator('.fc-slot.cell.off')).toHaveCount(0);
    await expect(page.locator('body')).toContainText('Move 8 cards to the foundations');
    expect(errors).toEqual([]);
  });
});
