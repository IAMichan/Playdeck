import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Werewolves: full games on one device with a game master (village win with the witch's heal and the discussion
   timer; a lovers' win with cupid, the hunter's shot and the poison), and the phone-in-the-middle night. */

async function open(page, session, settings = {}) {
  await skipIntros(page);
  await page.addInitScript(() => localStorage.setItem('playdeck:sound', 'false'));
  await page.goto('./');
  await loadGames(page, ['werewolves']);
  await page.evaluate(([session, settings]) => {
    App.profile.set('g:werewolves:set:voice', false);
    for (const k in settings) App.profile.set('g:werewolves:set:' + k, settings[k]);
    App.shell.mount(App.byId.werewolves, document.getElementById('app'), session);
    const cur = App.shell.current();
    cur.session.onFinish = (o) => { window.__fin = o; };
  }, [session, settings]);
}

/** Passes the phone around: every player looks at their role and hides it again. Returns { name: role }. */
async function dealAll(page, names) {
  const roles = {};
  for (const n of names) {
    await expect(page.locator('.ww-scr h2')).toHaveText('Pass the phone to ' + n);
    await page.getByRole('button', { name: `I'm ${n}: show my role` }).click();
    roles[n] = (await page.locator('.ww-card-role h2').textContent()).trim();
    await page.getByRole('button', { name: 'Hide my role' }).click();
  }
  return roles;
}
const pick = (page, name) => page.locator('.ww-pick').filter({ hasText: new RegExp('^' + name + '$') }).click();
const tap = (page, name) => page.getByRole('button', { name, exact: true }).click();
/** The setup wizard: from the step shown to the given one (Leader 1, Players 2, Roles 3, Options 4, overview 5). */
async function stepTo(page, n) {
  const wiz = page.locator('.wiz');
  for (;;) {
    const at = await wiz.locator('.wiz-count').textContent();
    const m = /Step (\d) of 5/.exec(at);
    if (!m || +m[1] >= n) return;
    await wiz.locator('.wiz-next').click();
    await expect(wiz.locator('.wiz-count')).not.toHaveText(at);
  }
}

test('game master: a full game the village wins, with the witch, the seer and the timer', async ({ page }) => {
  const errors = watchErrors(page);
  const names = ['Ann', 'Bob', 'Cas', 'Dee', 'Eve', 'Fay'];
  await page.clock.install();
  await open(page, { mode: 'local', seed: 4, players: names.map((name) => ({ name, avatar: '🙂' })) }, { talk: 60 });
  // the setup wizard starts with who leads; the players from Play together are on the list
  await expect(page.locator('.wiz-title')).toHaveText('Who leads the game?');
  await expect(page.getByRole('radio', { name: /^Game master/ })).toHaveAttribute('aria-checked', 'true');
  await stepTo(page, 2);
  await expect(page.locator('.ww-name input')).toHaveCount(6);
  // recommended for 6: one werewolf, a seer and a witch
  await stepTo(page, 3);
  await expect(page.locator('.ww-role.wide b')).toHaveText('1');
  await expect(page.locator('.ww-balmsg')).toHaveText('Balanced');
  await stepTo(page, 5);
  await expect(page.locator('.wiz-sum')).toContainText('Werewolf · Seer · Witch · 3× Villager');
  await expect(page.locator('.wiz-sum')).toContainText('Discuss 1 min');
  await tap(page, 'Deal the roles');
  const roles = await dealAll(page, names);
  const by = (r) => names.filter((n) => roles[n] === r);
  expect(by('Werewolf')).toHaveLength(1);
  expect(by('Seer')).toHaveLength(1);
  expect(by('Witch')).toHaveLength(1);
  expect(by('Villager')).toHaveLength(3);
  const wolf = by('Werewolf')[0], victim = by('Villager')[0];

  await tap(page, 'Start the first night');
  await expect(page.locator('.ww-phase')).toContainText('Night 1');
  await expect(page.locator('.ww-play')).toHaveClass(/night/);
  await tap(page, 'Continue');
  // seer sees the werewolf
  await pick(page, wolf);
  await tap(page, 'Look at ' + wolf);
  await expect(page.locator('.ww-card-role')).toContainText('Werewolf');
  await tap(page, 'Done');
  await tap(page, 'Next');
  // werewolves: the wolf is not on the list
  await expect(page.locator('.ww-say')).toHaveText('Werewolves, open your eyes and choose a victim.');
  await expect(page.locator('.ww-pick')).toHaveCount(5);
  await pick(page, victim);
  await tap(page, 'Choose ' + victim);
  await tap(page, 'Next');
  // witch heals the victim
  await expect(page.locator('.ww-scr')).toContainText('Tonight the werewolves chose ' + victim);
  await tap(page, 'Heal ' + victim);
  await tap(page, 'No poison');
  await tap(page, 'Next');

  // day 1: nobody died, the discussion timer runs
  await expect(page.locator('.ww-phase')).toContainText('Day 1');
  await expect(page.locator('.ww-play')).not.toHaveClass(/night/);
  await expect(page.locator('.ww-say')).toContainText('Nobody died tonight');
  await tap(page, 'Continue');
  await expect(page.locator('.ww-timer')).toHaveText('1:00');
  await page.clock.runFor(5000);
  await expect(page.locator('.ww-timer')).toHaveText('0:55');
  await tap(page, 'Pause');
  await page.clock.runFor(5000);
  await expect(page.locator('.ww-timer')).toHaveText('0:55');
  await tap(page, 'To the vote');
  await expect(page.locator('.ww-pick')).toHaveCount(6);
  await pick(page, wolf);
  await tap(page, 'Vote out ' + wolf);
  await expect(page.locator('.ww-dead')).toContainText(wolf);
  await expect(page.locator('.ww-dead')).toContainText('Role: Werewolf');
  await tap(page, 'Continue');

  await expect(page.locator('.ww-scr h2')).toHaveText('The village wins!');
  await expect(page.locator('.ww-tr')).toHaveCount(6);
  await expect(page.locator('.ww-tr.win')).toHaveCount(5);
  await tap(page, 'Finish');
  await expect(page.locator('.ww-play')).toHaveCount(0);
  const fin = await page.evaluate(() => window.__fin);
  const wi = names.indexOf(wolf);
  expect(fin.title).toBe('The village wins!');
  expect(fin.data).toMatchObject({ winner: 'village', n: 6, innocent: 0, nights: 1 });
  expect(fin.ranking).toHaveLength(6);
  expect(fin.ranking[5]).toBe(wi);
  expect(fin.winner).toBe(names.findIndex((n) => n !== wolf));
  expect(fin.points).toEqual(names.map((n) => (n === wolf ? 0 : 2)));
  expect(errors).toEqual([]);
});

test('own setup: cupid, the hunter and the poison, and the lovers win', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { mode: 'solo', seed: 9 }, { talk: 0 });
  // no players given: the game's own setup with 8 default names
  await stepTo(page, 2);
  await expect(page.locator('.ww-name input')).toHaveCount(8);
  await page.getByRole('button', { name: 'One player less' }).click();
  await expect(page.locator('.ww-name input')).toHaveCount(7);
  await page.locator('.ww-name input').first().fill('Ann');
  // recommended for 7: two werewolves, seer, witch, hunter; add cupid
  await stepTo(page, 3);
  await expect(page.locator('.ww-role.wide b')).toHaveText('2');
  await page.getByRole('button', { name: /^Cupid/ }).click();
  await expect(page.getByRole('button', { name: /^Cupid/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Recommended' })).toBeVisible();
  await expect(page.locator('.ww-role.fixed small')).toHaveText('1 (the rest)');
  await stepTo(page, 5);
  await expect(page.locator('.wiz-sum')).toContainText('7 players: Ann, Player 2');
  await expect(page.locator('.wiz-sum')).toContainText('2× Werewolf · Seer · Witch · Hunter · Cupid · Villager');
  await tap(page, 'Deal the roles');
  const names = ['Ann', 'Player 2', 'Player 3', 'Player 4', 'Player 5', 'Player 6', 'Player 7'];
  expect(await page.evaluate(() => App.profile.get('g:werewolves:set:names'))).toEqual(names);
  const roles = await dealAll(page, names);
  const by = (r) => names.filter((n) => roles[n] === r);
  const [w1, w2] = by('Werewolf'), [v] = by('Villager'), [hunter] = by('Hunter'), [seer] = by('Seer'), [witch] = by('Witch'), [cupid] = by('Cupid');
  expect([w1, w2, v, hunter, seer, witch, cupid].every(Boolean)).toBe(true);

  await tap(page, 'Start the first night');
  await tap(page, 'Continue');
  // cupid: a werewolf and a villager fall in love
  await expect(page.locator('.ww-say')).toContainText('Cupid, open your eyes');
  await pick(page, w1);
  await pick(page, v);
  await tap(page, 'Make them lovers');
  await tap(page, 'Next');
  await expect(page.locator('.ww-note')).toContainText('The lovers: ');
  await tap(page, 'Next');
  // seer
  await pick(page, w2);
  await tap(page, 'Look at ' + w2);
  await tap(page, 'Done');
  await tap(page, 'Next');
  // werewolves eat the hunter
  await pick(page, hunter);
  await tap(page, 'Choose ' + hunter);
  await tap(page, 'Next');
  // witch: no heal, poisons the other werewolf
  await tap(page, "Don't heal");
  await pick(page, w2);
  await tap(page, 'Poison ' + w2);
  await tap(page, 'Next');

  // day 1: two dead, the hunter shoots the seer
  await expect(page.locator('.ww-dead')).toHaveCount(2);
  await expect(page.locator('.ww-say')).toContainText('did not survive the night');
  await tap(page, 'Continue');
  await expect(page.locator('.ww-say')).toContainText('was the hunter');
  await pick(page, seer);
  await tap(page, 'Shoot ' + seer);
  await expect(page.locator('.ww-scr h2').first()).toHaveText('Bang!');
  await tap(page, 'Continue');
  // no discussion time: straight to the vote; cupid is voted out (an innocent)
  await expect(page.locator('.ww-pick')).toHaveCount(4);
  await pick(page, cupid);
  await tap(page, 'Vote out ' + cupid);
  await tap(page, 'Continue');

  // night 2: the seer is dead but still gets a silent turn
  await expect(page.locator('.ww-phase')).toContainText('Night 2');
  await expect(page.locator('.ww-phase')).toContainText('3 alive');
  await tap(page, 'Continue');
  await expect(page.locator('.ww-note')).toContainText('Nobody can act here now');
  await tap(page, 'Continue');
  await tap(page, 'Next');
  await pick(page, witch);
  await tap(page, 'Choose ' + witch);
  await tap(page, 'Next');
  // the witch still has her healing potion, but lets herself go; the poison is used up
  await expect(page.locator('.ww-scr')).toContainText('Tonight the werewolves chose ' + witch);
  await tap(page, "Don't heal");
  await tap(page, 'Next');

  // day 2: only the lovers are left
  await tap(page, 'Continue');
  await expect(page.locator('.ww-scr h2').first()).toHaveText('Love wins: the lovers win!');
  await expect(page.locator('.ww-tr.win')).toHaveCount(2);
  await page.getByRole('button', { name: 'Log', exact: true }).click();
  await expect(page.locator('.modal .ww-log')).toContainText('Cupid made');
  await expect(page.locator('.modal .ww-log')).toContainText(seer + ' was shot by the hunter');
  await page.keyboard.press('Escape');
  await tap(page, 'Finish');
  await expect(page.locator('.ww-play')).toHaveCount(0);
  const fin = await page.evaluate(() => window.__fin);
  expect(fin.title).toBe('Love wins: the lovers win!');
  expect(fin.ranking).toBeUndefined(); // alone on the device: no game-night ranking
  expect(fin.data).toMatchObject({ winner: 'lovers', n: 7, innocent: 1, nights: 2 });
  expect(errors).toEqual([]);
});

test('phone in the middle: each role wakes itself, steps go on by themselves', async ({ page }) => {
  const errors = watchErrors(page);
  const names = ['Ann', 'Bob', 'Cas', 'Dee', 'Eve'];
  await page.clock.install();
  await open(page, { mode: 'local', seed: 2, players: names.map((name) => ({ name })) });
  await page.getByRole('radio', { name: /^Phone in the middle/ }).click();
  await stepTo(page, 5);
  await tap(page, 'Deal the roles');
  const roles = await dealAll(page, names);
  const prey = names.find((n) => roles[n] !== 'Werewolf');
  await expect(page.locator('.ww-scr p').first()).toContainText('Put the phone in the middle');
  await tap(page, 'Start the first night');
  await tap(page, 'Continue');
  // the seer wakes first, as in the official game; the choice is hidden until they tap
  await expect(page.locator('.ww-say')).toContainText('Seer, open your eyes');
  await expect(page.locator('.ww-pick')).toHaveCount(0);
  await tap(page, "I'm awake");
  await expect(page.locator('.ww-pick')).toHaveCount(4);
  // no role icons on the player buttons for everyone to see
  await expect(page.locator('.ww-pick svg')).toHaveCount(0);
  const seer = names.find((n) => roles[n] === 'Seer');
  const look = names.find((n) => n !== seer);
  await pick(page, look);
  await tap(page, 'Look at ' + look);
  await tap(page, 'Done');
  await expect(page.locator('.ww-say')).toHaveText('Seer, close your eyes.');
  await page.clock.runFor(3600);
  // then the werewolves
  await expect(page.locator('.ww-say')).toContainText('Werewolves, open your eyes');
  await tap(page, "I'm awake");
  await expect(page.locator('.ww-pick')).toHaveCount(4);
  await pick(page, prey);
  await tap(page, 'Choose ' + prey);
  await expect(page.locator('.ww-say')).toHaveText('Werewolves, close your eyes.');
  // the log in this mode keeps the roles secret
  await page.getByRole('button', { name: 'Log', exact: true }).click();
  await expect(page.locator('.modal .ww-tr small').first()).toHaveText('?');
  await page.keyboard.press('Escape');
  // stopping the game goes back to the setup
  await page.getByRole('button', { name: 'Stop the game' }).click();
  await page.locator('.modal').getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('.ww-play')).toHaveCount(0);
  // once a game started, the setup opens on the overview
  await expect(page.locator('.wiz-title')).toHaveText('Ready to play?');
  await expect(page.locator('.wiz-sum')).toContainText('Phone in the middle');
  await expect(page.getByRole('button', { name: 'Deal the roles' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('setup wizard: steps, Back, the step track, and Change from the overview', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { mode: 'solo', seed: 1 }, { talk: 120 });
  const wiz = page.locator('.wiz');
  await expect(wiz.locator('.wiz-count')).toHaveText('Step 1 of 5');
  await expect(wiz.getByRole('button', { name: /^Roles\s*, step 3 of 5$/ })).toBeDisabled(); // not reached yet
  await wiz.getByRole('button', { name: 'Next' }).click();
  await expect(wiz.locator('.wiz-title')).toHaveText('Who is playing?');
  await expect(wiz.locator('.wiz-hint')).toContainText('the game master is not on the list');
  await wiz.getByRole('button', { name: 'Back' }).click();
  await wiz.getByRole('radio', { name: /^Game master/ }).press('ArrowDown');
  await expect(wiz.getByRole('radio', { name: /^Phone in the middle/ })).toHaveAttribute('aria-checked', 'true');
  await wiz.getByRole('button', { name: /^Players\s*, step 2 of 5$/ }).click();
  await expect(wiz.locator('.wiz-hint')).toContainText('Everyone plays');
  await page.getByRole('button', { name: 'One player less' }).click();
  await stepTo(page, 3);
  await expect(page.locator('.ww-role.wide b')).toHaveText('2'); // recommended for 7
  await stepTo(page, 4);
  await wiz.getByRole('button', { name: '5 min' }).click();
  await wiz.getByRole('button', { name: 'Overview' }).click();
  await expect(wiz.locator('.wiz-sum')).toContainText('Phone in the middle');
  await expect(wiz.locator('.wiz-sum')).toContainText('7 players: Player 1');
  await expect(wiz.locator('.wiz-sum')).toContainText('Discuss 5 min · roles shown on death');
  // Change goes back to that step, the overview shows the new choice
  await wiz.getByRole('button', { name: 'Change Roles' }).click();
  await expect(wiz.locator('.wiz-count')).toHaveText('Step 3 of 5');
  await page.getByRole('button', { name: /^Hunter/ }).click();
  await expect(page.getByRole('button', { name: 'Recommended' })).toBeVisible();
  await wiz.getByRole('button', { name: /^Start\s*, step 5 of 5$/ }).click(); // a step you saw can be picked again
  await expect(wiz.locator('.wiz-sum')).toContainText('2× Werewolf · Seer · Witch · 3× Villager');
  expect(await page.evaluate(() => App.profile.get('g:werewolves:set:roles'))).toMatchObject({ auto: false, hunter: false });
  expect(await page.evaluate(() => App.profile.get('g:werewolves:set:talk'))).toBe(300);
  expect(await page.evaluate(() => App.profile.get('g:werewolves:set:narr'))).toBe('middle');
  expect(errors).toEqual([]);
});
