import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Explain It: a full game with 4 named players in 2 teams (split, move, shuffle, turns with a full card, review
   corrections, explainer rotation, ranked finish for game night), and the no-names path with team names, the
   countdown cancel, the clock running out and ending the game early. */

async function open(page, session, settings = {}) {
  await skipIntros(page);
  await page.addInitScript(() => localStorage.setItem('playdeck:sound', 'false'));
  await page.goto('./');
  await loadGames(page, ['explain-it']);
  await page.evaluate(([session, settings]) => {
    for (const k in settings) App.profile.set('g:explain-it:set:' + k, settings[k]);
    App.shell.mount(App.byId['explain-it'], document.getElementById('app'), session);
    App.shell.current().session.onFinish = (o) => { window.__fin = o; };
  }, [session, settings]);
}

const playEl = (page) => page.locator('.expl-play');
const cardWords = (page) => page.locator('.expl-play .expl-w');
const texts = async (loc) => (await loc.allTextContents()).map((s) => s.trim());

test('four players, two teams: a full game to 3 rounds with a ranked finish', async ({ page }) => {
  const errors = watchErrors(page);
  const players = ['Ann', 'Bob', 'Cas', 'Dee'].map((name) => ({ name, avatar: '' }));
  await open(page, { mode: 'local', seed: 9, players });

  // setup: 2 teams of 2; moving a name leaves a team too small, Shuffle fixes it
  const teamsEl = page.locator('.expl-team');
  await expect(teamsEl).toHaveCount(2);
  await expect(page.locator('.expl-chip')).toHaveCount(4);
  await teamsEl.nth(0).locator('.expl-chip').first().click();
  await expect(teamsEl.nth(0).locator('.expl-chip')).toHaveCount(1);
  await expect(page.locator('.expl-warn')).toHaveText('Every team needs at least 2 players.');
  await page.getByRole('button', { name: 'Start the game' }).click();
  await expect(page.locator('.expl-play')).toHaveCount(0);
  await page.getByRole('button', { name: 'Shuffle' }).click();
  await expect(teamsEl.nth(0).locator('.expl-chip')).toHaveCount(2);
  await expect(page.locator('.expl-warn')).toHaveCount(1);
  await expect(page.locator('.expl-warn')).toBeEmpty();
  const teamA = await texts(teamsEl.nth(0).locator('.expl-chip'));
  const teamB = await texts(teamsEl.nth(1).locator('.expl-chip'));

  // settings: play to 3 rounds
  await page.locator('.expl-set summary').click();
  await page.locator('.expl-set').getByRole('button', { name: '3 rounds' }).click();
  await expect(page.locator('.expl-set summary small')).toContainText('to 3 rounds');
  await page.getByRole('button', { name: 'Start the game' }).click();

  const seen = [];
  /** One turn: checks team and explainer, ticks words with fn, ends with Esc, returns the review count. */
  async function turn(team, explainer, fn) {
    await expect(page.locator('.expl-banner b')).toHaveText(team);
    await expect(page.locator('.expl-who b')).toHaveText(explainer);
    await page.getByRole('button', { name: 'Ready? Go!' }).click();
    await expect(playEl(page)).toBeVisible();
    await expect(playEl(page)).not.toHaveClass(/counting/, { timeout: 6000 });
    await expect(cardWords(page)).toHaveCount(5);
    seen.push(...(await texts(cardWords(page))));
    await fn();
    await page.keyboard.press('Escape');
    await expect(playEl(page)).toHaveCount(0);
    return Number((await page.locator('.expl-pts').textContent()).replace('+', ''));
  }
  const addBtn = () => page.getByRole('button', { name: /^Add \d+ points?$/ });

  // turn 1, team A: a full card (a new one slides in), one more, then fix one in the review
  let n = await turn('Red Foxes', teamA[0], async () => {
    for (let i = 0; i < 5; i++) await cardWords(page).nth(i).click();
    await expect(page.locator('.expl-foot b')).toHaveText('5');
    await expect(cardWords(page).first()).not.toHaveClass(/\bok\b/, { timeout: 3000 }); // new card
    seen.push(...(await texts(cardWords(page))));
    await cardWords(page).nth(2).click();
    await expect(page.locator('.expl-foot b')).toHaveText('6');
  });
  expect(n).toBe(6);
  await expect(page.locator('.expl-rev .expl-w')).toHaveCount(10);
  await page.locator('.expl-rev .expl-w.ok').first().click();
  await expect(page.locator('.expl-pts')).toHaveText('+5');
  await addBtn().click();
  await expect(page.locator('.expl-brow').nth(0).locator('.sc')).toContainText('5');

  // turn 2, team B: keyboard 1 and 2, then 2 again (undo) = 1
  n = await turn('Blue Whales', teamB[0], async () => {
    await page.keyboard.press('1');
    await page.keyboard.press('2');
    await page.keyboard.press('2');
    await expect(page.locator('.expl-foot b')).toHaveText('1');
  });
  expect(n).toBe(1);
  await addBtn().click();

  // turns 3 to 6: the explainer rotates within the team
  n = await turn('Red Foxes', teamA[1], async () => { await cardWords(page).nth(0).click(); await cardWords(page).nth(1).click(); });
  expect(n).toBe(2);
  await addBtn().click();
  n = await turn('Blue Whales', teamB[1], async () => { await cardWords(page).nth(4).click(); });
  await addBtn().click();
  n = await turn('Red Foxes', teamA[0], async () => {});
  expect(n).toBe(0);
  await expect(page.getByText('No words this time.')).toHaveCount(0); // the words are listed, none green
  await addBtn().click();
  expect(await page.evaluate(() => window.__fin)).toBeUndefined(); // B still has a turn in round 3
  n = await turn('Blue Whales', teamB[0], async () => { await cardWords(page).nth(0).click(); });
  await addBtn().click();

  // A 7, B 3: finished, every player gets their team's points
  const fin = await page.evaluate(() => window.__fin);
  expect(fin.title).toBe('Red Foxes win!');
  expect(fin.data.margin).toBe(4);
  expect(fin.data.full).toBe(1);
  const idx = (name) => players.findIndex((p) => p.name === name);
  for (const name of teamA) expect(fin.points[idx(name)]).toBe(7);
  for (const name of teamB) expect(fin.points[idx(name)]).toBe(3);
  expect(fin.ranking.slice(0, 2).sort()).toEqual(teamA.map(idx).sort());
  expect(teamA.map(idx)).toContain(fin.winner);
  expect(new Set(seen).size).toBe(seen.length); // never the same word twice
  expect(errors).toEqual([]);
});

test('team names without players: countdown cancel, the clock runs out, end early', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { mode: 'solo', seed: 4 }, { time: 30 });
  await page.clock.install();
  await expect(page.getByRole('button', { name: /Add players by name/ })).toBeVisible();
  const first = page.locator('.expl-team').first();
  await first.locator('input').fill('Aces');
  await first.locator('input').press('Enter');
  await first.getByRole('button', { name: 'One player more' }).click();
  await expect(first.locator('.expl-count b')).toHaveText('3');
  await page.getByRole('button', { name: 'Start the game' }).click();
  await expect(page.locator('.expl-banner b')).toHaveText('Aces');
  await expect(page.locator('.expl-who b')).toHaveText('Player 1 of 3');

  // × during 3-2-1 cancels: the same team again
  await page.getByRole('button', { name: 'Ready? Go!' }).click();
  await expect(page.locator('.expl-big')).toHaveText('3');
  await page.getByRole('button', { name: 'End turn' }).click();
  await expect(playEl(page)).toHaveCount(0);
  await expect(page.locator('.expl-banner b')).toHaveText('Aces');

  await page.getByRole('button', { name: 'Ready? Go!' }).click();
  await page.clock.runFor(2700);
  await expect(cardWords(page)).toHaveCount(5);
  await expect(page.locator('.expl-time')).toHaveText('30');
  await cardWords(page).nth(0).click();
  await cardWords(page).nth(3).click();
  // one tap on × only arms it
  await page.getByRole('button', { name: 'End turn' }).click();
  await expect(page.locator('.expl-x')).toHaveClass(/armed/);
  await page.clock.runFor(26000);
  await expect(playEl(page)).toHaveClass(/\blow\b/);
  await expect(page.locator('.expl-time')).toHaveText('4');
  await page.clock.runFor(4200);
  await expect(page.locator('.expl-msg')).toHaveText("Time's up!");
  await page.clock.runFor(1500);
  await expect(playEl(page)).toHaveCount(0);
  await expect(page.locator('.expl-pts')).toHaveText('+2');
  await page.getByRole('button', { name: 'Add 2 points' }).click();
  await expect(page.locator('.expl-brow').nth(0).locator('.sc')).toContainText('2');
  await expect(page.locator('.expl-banner b')).toHaveText('Blue Whales');

  // end early: the leader wins
  await page.getByRole('button', { name: 'End the game now' }).click();
  await page.locator('.modal').getByRole('button', { name: 'End game' }).click();
  const fin = await page.evaluate(() => window.__fin);
  expect(fin.title).toBe('Aces win!');
  expect(fin.data.early).toBe(true);
  expect(fin.winner).toBeUndefined();
  expect(fin.stats[0]).toEqual(['🦊 Aces', '2 points']);
  expect(errors).toEqual([]);
});
