import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Who am I?: tap/keyboard fallbacks, tilt detection with synthetic deviceorientation events
   (one tilt counts once, then back to neutral), and a 2-player local game that finishes with a ranking. */

/** Synthetic orientation event; beta 90 = phone upright (neutral), 135 = screen to the floor, 45 = to the ceiling. */
async function orient(page, beta, gamma = 0) {
  await page.evaluate(([beta, gamma]) => {
    let e;
    try { e = new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta, gamma }); } catch { e = null; }
    if (!e || e.beta !== beta) {
      e = new Event('deviceorientation');
      Object.defineProperty(e, 'beta', { value: beta });
      Object.defineProperty(e, 'gamma', { value: gamma });
    }
    window.dispatchEvent(e);
  }, [beta, gamma]);
}

async function open(page, session) {
  await skipIntros(page);
  await page.addInitScript(() => {
    // no permission prompt in tests (iOS-style API)
    if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') DeviceOrientationEvent.requestPermission = () => Promise.resolve('granted');
    localStorage.setItem('playdeck:sound', 'false');
  });
  await page.goto('./');
  await loadGames(page, ['who-am-i']);
  await page.evaluate((session) => {
    App.profile.set('g:who-am-i:set:time', 30);
    App.shell.mount(App.byId['who-am-i'], document.getElementById('app'), session);
  }, session);
}

const play = (page) => page.locator('.who-am-i-play');
const word = (page) => page.locator('.who-am-i-word');
/** Waits for the countdown to end and a word to show. */
async function waitWord(page) {
  await expect(play(page)).not.toHaveClass(/counting/, { timeout: 6000 });
  await expect(play(page)).not.toHaveClass(/\b(ok|pass)\b/);
  return (await word(page).textContent()).trim();
}

test('practice round: taps, buttons and keys count once each, overview lists the words', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { mode: 'solo', seed: 7 });
  await page.getByRole('button', { name: /Practice alone/ }).click();
  await page.getByRole('button', { name: /^Start/ }).click();
  await expect(play(page)).toBeVisible();
  const seen = [];

  // tap right half = correct
  seen.push(await waitWord(page));
  const box = await page.locator('.who-am-i-area').boundingBox();
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height / 2);
  await expect(play(page)).toHaveClass(/\bok\b/);
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height / 2); // ignored while flashing
  // tap left half = pass
  seen.push(await waitWord(page));
  await page.mouse.click(box.x + box.width * 0.2, box.y + box.height / 2);
  await expect(play(page)).toHaveClass(/\bpass\b/);
  // keyboard: arrow down = correct, backspace = pass, space = correct
  seen.push(await waitWord(page));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown'); // second press while flashing does nothing
  seen.push(await waitWord(page));
  await page.keyboard.press('Backspace');
  seen.push(await waitWord(page));
  await page.keyboard.press(' ');
  // big button
  seen.push(await waitWord(page));
  await page.locator('.who-am-i-ok').click();
  await waitWord(page);
  expect(new Set(seen).size).toBe(seen.length); // no repeats

  await page.keyboard.press('Escape'); // stop the round early
  await expect(play(page)).toHaveCount(0);
  await expect(page.locator('.who-am-i-big')).toHaveText('4');
  const items = page.locator('.who-am-i-list li');
  await expect(items).toHaveCount(7); // 6 answers + the word on screen when stopped
  await expect(page.locator('.who-am-i-list li.ok')).toHaveCount(4);
  await expect(page.locator('.who-am-i-list li.pass')).toHaveCount(2);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.modal h2')).toHaveText('Practice round done');
  expect(errors).toEqual([]);
});

test('tilt: down = correct, up = pass, counted once until back in neutral', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { mode: 'solo', seed: 11 });
  await page.getByRole('button', { name: /Practice alone/ }).click();
  await page.getByRole('button', { name: /^Start/ }).click();
  // neutral during the countdown = calibration
  for (let i = 0; i < 4; i++) { await orient(page, 90); await page.waitForTimeout(150); }
  const w1 = await waitWord(page);
  await expect(page.locator('.who-am-i-sub')).toContainText('Tilt down');
  const n = () => page.evaluate(() => document.querySelectorAll('.who-am-i-play').length);
  expect(await n()).toBe(1);

  // small wobble: nothing happens
  await orient(page, 100); await orient(page, 82);
  await expect(play(page)).not.toHaveClass(/\b(ok|pass)\b/);
  // tilt down and stay down: counts once
  await orient(page, 140);
  await expect(play(page)).toHaveClass(/\bok\b/);
  for (let i = 0; i < 5; i++) { await orient(page, 145 + i); await page.waitForTimeout(150); }
  await expect(play(page)).toHaveClass(/\bok\b/); // still waiting for neutral, no new word
  // also over the gamma wrap (phone held sideways): beta 180 + gamma 50 is still screen down
  await orient(page, 180, 50);
  await expect(word(page)).toHaveText('Correct!');
  // back to neutral: next word
  await orient(page, 92);
  const w2 = await waitWord(page);
  expect(w2).not.toBe(w1);
  // tilt up = pass
  await orient(page, 40);
  await expect(play(page)).toHaveClass(/\bpass\b/);
  await orient(page, 35);
  await orient(page, 89);
  await waitWord(page);
  // the sideways neutral (gamma -90 / beta 0) is neutral too: no false trigger
  await orient(page, 0, -89);
  await orient(page, 180, 89);
  await page.waitForTimeout(200);
  await expect(play(page)).not.toHaveClass(/\b(ok|pass)\b/);

  await page.keyboard.press('Escape');
  await expect(page.locator('.who-am-i-list li.ok')).toHaveCount(1);
  await expect(page.locator('.who-am-i-list li.pass')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('two players on one device: turns, round overview and a ranked finish', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { mode: 'local', seed: 3, players: [{ name: 'Ann', avatar: '🦊' }, { name: 'Bob', avatar: '🐻' }] });
  await page.evaluate(() => {
    const cur = App.shell.current();
    cur.session.onFinish = (o) => { window.__fin = o; };
  });
  await page.getByRole('button', { name: "Let's go" }).click();
  await expect(page.locator('.who-am-i-card h3')).toHaveText('Pass the phone to Ann');

  // Ann: 1 correct
  await page.getByRole('button', { name: "I'm Ann, start" }).click();
  await waitWord(page);
  await page.keyboard.press('ArrowDown');
  await waitWord(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('.who-am-i-big')).toHaveText('1');
  await page.getByRole('button', { name: 'Next: Bob' }).click();

  // Bob: 2 correct, 1 pass
  await page.getByRole('button', { name: "I'm Bob, start" }).click();
  for (const k of ['ArrowDown', 'ArrowUp', 'ArrowDown']) { await waitWord(page); await page.keyboard.press(k); }
  await waitWord(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('.who-am-i-big')).toHaveText('2');
  await expect(page.locator('.who-am-i-sc').nth(1)).toContainText('2');
  await page.getByRole('button', { name: 'See the winner' }).click();

  const fin = await page.evaluate(() => window.__fin);
  expect(fin.winner).toBe(1);
  expect(fin.ranking).toEqual([1, 0]);
  expect(fin.points).toEqual([1, 2]);
  expect(fin.title).toBe('Bob wins');
  expect(errors).toEqual([]);
});

test('time runs out and the round ends by itself', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { mode: 'solo', seed: 5 });
  await page.clock.install();
  await page.getByRole('button', { name: /Practice alone/ }).click();
  await page.getByRole('button', { name: /^Start/ }).click();
  await page.clock.runFor(3000);
  await expect(play(page)).not.toHaveClass(/counting/);
  await page.clock.runFor(30300);
  await expect(word(page)).toHaveText("Time's up!");
  await page.clock.runFor(1500);
  await expect(play(page)).toHaveCount(0);
  await expect(page.locator('.who-am-i-list li.time')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('tilt tester: live gauge, sensitivity setting, one hit per tilt', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { mode: 'solo' });
  const card = page.locator('.who-am-i-test');
  await card.locator('summary').click();
  await card.getByRole('button', { name: 'Small tilt' }).click();
  expect(await page.evaluate(() => App.profile.get('g:who-am-i:set:sens'))).toBe('high');
  await card.getByRole('button', { name: 'Test', exact: true }).click();
  for (let i = 0; i < 4; i++) { await orient(page, 90); await page.waitForTimeout(100); }
  await page.waitForTimeout(600);
  const gauge = page.locator('.who-am-i-gauge');
  await expect(gauge).toBeVisible();
  await orient(page, 105); // 15° down: not enough, even with a small tilt (20°)
  await expect(gauge).not.toHaveAttribute('data-hit', /.+/);
  await orient(page, 115); // 25° down → correct with small tilt
  await expect(gauge).toHaveAttribute('data-hit', 'ok');
  await orient(page, 90);
  await expect(gauge).not.toHaveAttribute('data-hit', /.+/);
  await orient(page, 65); // 25° up → pass
  await expect(gauge).toHaveAttribute('data-hit', 'pass');
  expect(errors).toEqual([]);
});

test('tilt tester without a sensor says so', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { mode: 'solo' });
  await page.locator('.who-am-i-test summary').click();
  await page.locator('.who-am-i-test').getByRole('button', { name: 'Test', exact: true }).click();
  await expect(page.locator('.who-am-i-tmsg')).toContainText('No motion sensor', { timeout: 3000 });
  expect(errors).toEqual([]);
});
