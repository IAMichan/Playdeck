import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* Transit and Scrap Climb are really played: draw a line and deliver passengers, push the robot up and carry on later. */
const stat = (page, i) => page.locator('.g-bar .stat b').nth(i);

async function open(page, id) {
  await skipIntros(page);
  await page.goto('./#/' + id);
  await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
  await page.locator('.overlay').click();
  const cv = page.locator('canvas');
  const box = await cv.boundingBox();
  const k = box.width / 360;
  return { cv, at: (x, y) => ({ x: box.x + x * k, y: box.y + y * k }) };
}

test('Transit: draw a line, deliver passengers, remove the line', async ({ page }) => {
  test.slow(); // passengers arrive on game time, which runs slower on a busy machine
  const errors = watchErrors(page);
  const { at } = await open(page, 'transit');
  // the stations are paper coloured on the map: find them in the canvas
  const stations = await page.evaluate(() => {
    const cv = document.querySelector('canvas'), k = cv.width / 360, g = cv.getContext('2d');
    const d = g.getImageData(0, 0, cv.width, cv.height).data, found = [];
    for (let y = 40; y < 500; y += 2) for (let x = 20; x < 340; x += 2) {
      const i = (Math.round(y * k) * cv.width + Math.round(x * k)) * 4;
      if (d[i] === 251 && d[i + 1] === 246 && d[i + 2] === 234 && !found.some((p) => Math.hypot(p.x - x, p.y - y) < 30)) found.push({ x, y });
    }
    return found;
  });
  expect(stations.length).toBe(3);
  const [first, ...rest] = stations;
  const p0 = at(first.x + 2, first.y + 2);
  await page.mouse.move(p0.x, p0.y);
  await page.mouse.down();
  for (const s of rest) { const p = at(s.x + 2, s.y + 2); await page.mouse.move(p.x, p.y, { steps: 15 }); }
  await page.mouse.up();
  const chip = page.locator('.tr-chip').first();
  await expect(chip).toHaveAttribute('aria-label', 'Remove line');
  await expect(page.locator('.tr-trains b')).toHaveText('2');
  // a train runs on the new line and brings passengers home
  await expect.poll(async () => Number(await stat(page, 0).textContent()), { timeout: 150_000 }).toBeGreaterThan(0);
  await chip.click();
  await expect(page.locator('button.tr-chip')).toHaveCount(0);
  await expect(page.locator('.tr-trains b')).toHaveText('3');
  expect(errors).toEqual([]);
});

test('Scrap Climb: push the robot up and carry on after a reload', async ({ page }) => {
  const errors = watchErrors(page);
  const { at } = await open(page, 'scrap-climb');
  // the robot stands on the ground at x 110; lift the plunger, then press it into the ground
  let p = at(115, 380);
  await page.mouse.move(p.x, p.y, { steps: 3 });
  await page.waitForTimeout(250);
  p = at(115, 505);
  await page.mouse.move(p.x, p.y, { steps: 3 });
  p = at(115, 558);
  await page.mouse.move(p.x, p.y, { steps: 3 });
  // the best height is shown as a record (the bar shows the highest point reached)
  await expect.poll(async () => parseInt(await stat(page, 2).textContent(), 10) || 0, { timeout: 5_000 }).toBeGreaterThan(2);
  await page.waitForTimeout(1300); // the climb is saved every second
  await page.reload();
  await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
  await expect(page.locator('.overlay h3')).toHaveText('Carry on climbing');
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.locator('.overlay h3')).toHaveText('Tap to start');
  expect(errors).toEqual([]);
});
