import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* The trivia games built on js/data/facts.js: Estimate, Timeline and Higher or Lower. One round of each through
   the UI, with no errors on the way. */

const SHOTS = process.env.PD_SHOTS;

async function open(page, id) {
  await skipIntros(page);
  await page.goto('./#/' + id);
  await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
}

test.describe('trivia', () => {
  test('estimate: a typed guess is scored and the next question follows', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, 'estimate');
    await expect(page.locator('.es-q')).toBeVisible();
    if (SHOTS) await page.screenshot({ path: SHOTS + '/estimate-q.png' });
    await page.locator('.es-in input').fill('1000');
    await page.keyboard.press('Enter');
    await expect(page.locator('.es-res, .es-pts').first()).toBeVisible();
    if (SHOTS) await page.screenshot({ path: SHOTS + '/estimate-a.png' });
    await page.getByRole('button', { name: /Next question|See the result/ }).click();
    await expect(page.locator('.es-in input')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('timeline: a card placed on the line is marked right or wrong', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, 'timeline');
    await expect(page.locator('.tl-line .tl-ev')).toHaveCount(1);
    if (SHOTS) await page.screenshot({ path: SHOTS + '/timeline-q.png' });
    await page.locator('.tl-gap:not([disabled])').first().click();
    await expect(page.locator('.tl-ev.ok, .tl-ev.bad')).toHaveCount(1);
    if (SHOTS) await page.screenshot({ path: SHOTS + '/timeline-a.png' });
    expect(errors).toEqual([]);
  });

  test('higher or lower: the arrow key answers and the hidden value is revealed', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, 'higher-lower');
    await expect(page.locator('.hl-card')).toHaveCount(2);
    if (SHOTS) await page.screenshot({ path: SHOTS + '/higher-lower-q.png' });
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('.hl-msg')).not.toBeEmpty();
    if (SHOTS) await page.screenshot({ path: SHOTS + '/higher-lower-a.png' });
    expect(errors).toEqual([]);
  });

  test('on a phone screen (360 px) nothing sticks out sideways', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    for (const id of ['estimate', 'timeline', 'higher-lower']) {
      await open(page, id);
      await page.waitForTimeout(400);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), id).toBeLessThanOrEqual(360);
    }
  });
});
