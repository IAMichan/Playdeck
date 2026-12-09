import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Hot Potato: name entry when opened alone, passing around the circle, the hidden fuse (sped up with a fake clock),
   lives with elimination and a ranked finish; and rounds mode with players from 'Play together'. */

async function open(page, session, settings = {}) {
  await skipIntros(page);
  await page.addInitScript(() => localStorage.setItem('playdeck:sound', 'false'));
  await page.goto('./');
  await loadGames(page, ['hot-potato']);
  await page.evaluate(([session, settings]) => {
    for (const [k, v] of Object.entries(settings)) App.profile.set('g:hot-potato:set:' + k, v);
    App.shell.mount(App.byId['hot-potato'], document.getElementById('app'), session);
    App.shell.current().session.onFinish = (o) => { window.__fin = o; };
  }, [session, settings]);
}

const play = (page) => page.locator('.hotp-play');
const holder = async (page) => (await page.locator('.hotp-holder .n').textContent()).trim();
const LONGEST = 60_000; // the long fuse is at most 60 s

/** Lets the fuse burn down and the boom screen close. */
async function burn(page) {
  for (let t = 0; t <= LONGEST && !(await page.locator('.hotp-play.boom').count()); t += 1000) await page.clock.runFor(1000);
  await expect(play(page)).toHaveClass(/\bboom\b/);
  await expect(page.locator('.hotp-boom-who')).not.toBeEmpty();
  await page.clock.runFor(2500);
  await expect(play(page)).toHaveCount(0);
}

test('alone: name entry, passing in circle order, lives and a winner', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { mode: 'solo', seed: 4 }, { goal: 'l1', fuse: 'short', names: [], count: 4 });
  await page.clock.install();

  // 4 players by default: one less, two names typed, the third keeps its default name
  await page.getByRole('button', { name: 'One player less' }).click();
  await expect(page.locator('.hotp-names input')).toHaveCount(3);
  await page.getByLabel('Name of player 1').fill('Ann');
  await page.getByLabel('Name of player 2').fill('Bob');
  await page.getByRole('button', { name: "Let's go" }).click();
  expect(await page.evaluate(() => App.profile.get('g:hot-potato:set:names'))).toEqual(['Ann', 'Bob']);
  expect(await page.evaluate(() => App.profile.get('g:hot-potato:set:count'))).toBe(3);

  await expect(page.locator('.hotp-card h3')).toHaveText('Round 1');
  await expect(page.locator('.hotp-board li')).toHaveCount(3);
  await page.getByRole('button', { name: 'Light the fuse!' }).click();
  await expect(play(page)).toBeVisible();
  await expect(page.locator('.hotp-chal b')).not.toBeEmpty();

  // every Pass moves the potato to the next player in the circle; a double tap passes once
  const circle = ['Ann', 'Bob', 'Player 3'];
  const first = await holder(page);
  const at = circle.indexOf(first);
  expect(at).toBeGreaterThanOrEqual(0);
  await page.locator('.hotp-pass').dblclick();
  await expect(page.locator('.hotp-holder .n')).toHaveText(circle[(at + 1) % 3]);
  await page.clock.runFor(400);
  await page.keyboard.press(' ');
  await expect(page.locator('.hotp-holder .n')).toHaveText(circle[(at + 2) % 3]);
  await expect(page.locator('.hotp-pass-sub')).toContainText(circle[at]);

  // another card on request
  const card = await page.locator('.hotp-chal b').textContent();
  await page.getByRole('button', { name: 'Other card' }).click();
  await expect(page.locator('.hotp-chal b')).not.toHaveText(card);

  // the fuse heats up and blows: the holder is out (1 life)
  await page.clock.runFor(9000);
  expect(Number(await play(page).getAttribute('data-heat'))).toBeGreaterThan(0);
  const burned = circle[(at + 2) % 3];
  await burn(page);
  await expect(page.locator('.hotp-res h3')).toHaveText(burned + ' is out!');
  await expect(page.locator('.hotp-board li.out')).toHaveCount(1);

  // round 2: the next one alive starts; Escape stops the round without a boom
  await page.getByRole('button', { name: 'Light the fuse!' }).click();
  await expect(play(page)).toBeVisible();
  const r2 = await holder(page);
  expect(r2).not.toBe(burned);
  await page.keyboard.press('Escape');
  await expect(play(page)).toHaveCount(0);
  await expect(page.locator('.hotp-board li.out')).toHaveCount(1);

  await page.getByRole('button', { name: 'Light the fuse!' }).click();
  const loser = await holder(page);
  await burn(page);
  await expect(page.locator('.hotp-board li.out')).toHaveCount(2);
  await page.getByRole('button', { name: 'See the winner' }).click();

  const fin = await page.evaluate(() => window.__fin);
  const winner = circle.find((n) => n !== burned && n !== loser);
  expect(fin.title).toBe(winner + ' wins');
  expect(fin.winner).toBe(circle.indexOf(winner));
  expect(fin.ranking).toEqual([circle.indexOf(winner), circle.indexOf(loser), circle.indexOf(burned)]);
  expect(fin.data.n).toBe(3);
  expect(fin.data.flawless).toBe(true);
  expect(errors).toEqual([]);
});

test('together: players from the shell, rounds mode, fewest explosions wins', async ({ page }) => {
  const errors = watchErrors(page);
  const players = [{ name: 'Ann', avatar: '🦊' }, { name: 'Bob', avatar: '🐻' }, { name: 'Cy', avatar: '🐰' }];
  await open(page, { mode: 'local', seed: 9, players }, { goal: 'r5', level: 'easy', fuse: 'short' });
  await page.clock.install();
  await expect(page.locator('.hotp-seat')).toHaveCount(3);
  await page.getByRole('button', { name: "Let's go" }).click();
  await expect(page.locator('.hotp-card h3')).toHaveText('Round 1 of 5');

  const booms = { Ann: 0, Bob: 0, Cy: 0 };
  for (let r = 1; r <= 5; r++) {
    await page.getByRole('button', { name: 'Light the fuse!' }).click();
    await expect(page.locator('.hotp-chal small')).toHaveText('Name');
    if (r % 2) { await page.locator('.hotp-pass').click(); await page.clock.runFor(400); }
    booms[await holder(page)]++;
    await burn(page);
    await expect(page.locator('.hotp-res h3')).toContainText('got burned!');
  }
  await page.getByRole('button', { name: 'See the winner' }).click();

  const fin = await page.evaluate(() => window.__fin);
  const names = players.map((p) => p.name);
  expect(fin.ranking).toHaveLength(3);
  const counts = fin.ranking.map((i) => booms[names[i]]);
  expect(counts).toEqual([...counts].sort((a, b) => a - b));
  expect(fin.winner).toBe(fin.ranking[0]);
  expect(fin.points).toEqual(names.map((n) => 5 - booms[n]));
  expect(fin.data.rounds).toBe(5);
  expect(fin.title).toBe(names[fin.winner] + ' wins');
  expect(errors).toEqual([]);
});
