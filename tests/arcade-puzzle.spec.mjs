import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* Plays a few real moves in Block Fit, Gem Swap, Tower Stack and Sky Hopper. */
const score = (page) => page.locator('.g-bar .stat').first().locator('b');

test('Block Fit: tap a block, then a square, and it lands on the board', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/block-fit');
  await expect(page.locator('.bf-c')).toHaveCount(64);
  await page.locator('.bf-slot').first().click();
  await expect(page.locator('.bf-slot.sel')).toHaveCount(1);
  await page.locator('.bf-c').first().click();
  await expect(page.locator('.bf-c.f').first()).toBeVisible();
  expect(Number(await score(page).textContent())).toBeGreaterThan(0);
  await expect(page.locator('.bf-slot').first().locator('.bf-p')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Block Fit: drag a block onto the board', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/block-fit');
  const slot = page.locator('.bf-slot').nth(1);
  await expect(slot.locator('.bf-p')).toHaveCount(1);
  // measure right before dragging: on a busy machine the layout can still shift just after loading
  await expect(async () => {
    const from = await slot.boundingBox(), to = await page.locator('.bf-c').nth(27).boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + 10, to.y + 10, { steps: 8 });
    await page.mouse.up();
    await expect(page.locator('.bf-c.f').first()).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  expect(errors).toEqual([]);
});

test('Gem Swap: a matching swap scores and uses a move', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/gem-swap');
  await expect(page.locator('.gs-t')).toHaveCount(64);
  // find a swap that makes three in a row, from the colours on the board
  const move = await page.evaluate(() => {
    const g = [];
    document.querySelectorAll('.gs-t').forEach((el) => { const x = +el.style.getPropertyValue('--x'), y = +el.style.getPropertyValue('--y'); (g[y] = g[y] || [])[x] = el.querySelector('g').getAttribute('fill'); });
    const line = (b) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { if (x < 6 && b[y][x] === b[y][x + 1] && b[y][x] === b[y][x + 2]) return true; if (y < 6 && b[y][x] === b[y + 1][x] && b[y][x] === b[y + 2][x]) return true; } return false; };
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
      if (x + dx > 7 || y + dy > 7) continue;
      const b = g.map((r) => r.slice());
      [b[y][x], b[y + dy][x + dx]] = [b[y + dy][x + dx], b[y][x]];
      if (line(b)) return [x, y, x + dx, y + dy];
    }
    return null;
  });
  expect(move).not.toBeNull();
  const box = await page.locator('.gs-in').boundingBox(), cs = box.width / 8;
  const at = (x, y) => ({ x: box.x + (x + 0.5) * cs, y: box.y + (y + 0.5) * cs });
  await page.mouse.click(at(move[0], move[1]).x, at(move[0], move[1]).y);
  await page.mouse.click(at(move[2], move[3]).x, at(move[2], move[3]).y);
  await expect(page.locator('.g-bar .stat').nth(1).locator('b')).toHaveText('24');
  await expect.poll(async () => Number((await score(page).textContent()).replace(/\D/g, ''))).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Tower Stack: stack a block, then miss and see the result', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/tower-stack');
  const cv = page.locator('.ts-wrap');
  await cv.click(); // start
  await page.waitForTimeout(1200); // the block slides in over the base
  await page.keyboard.press('Space');
  await expect.poll(async () => Number(await score(page).textContent())).toBeGreaterThanOrEqual(1);
  // drop each new block right away, while it is still off the side: sooner or later that's a miss
  const modal = page.locator('.modal-bg');
  for (let i = 0; i < 40 && !(await modal.count()); i++) await page.keyboard.press('Space');
  await expect(modal).toBeVisible({ timeout: 5000 });
  expect(errors).toEqual([]);
});

test('Sky Hopper: flying without tapping ends in a crash landing', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/sky-hopper');
  await page.locator('.sh-wrap').click();
  await expect(page.locator('.modal-bg')).toBeVisible({ timeout: 6000 });
  expect(errors).toEqual([]);
});
