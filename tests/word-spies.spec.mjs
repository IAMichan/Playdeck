import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Word Spies duo on two devices, over App.net.loopback(): the host is mounted by the shell,
   the guest is a second game instance on the same page with its own context.
   Checks: the hint goes across, a tap counts against the hint giver's key, the turn passes,
   and loss and win agree on both sides, plus rematch and leaving. */
test('Word Spies duo: hint, tap, turn, lose, win and leave', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  await loadGames(page, ['word-spies']);
  await page.evaluate(() => {
    const game = App.byId['word-spies'];
    const [a, b] = App.net.loopback();
    App.shell.mount(game, document.getElementById('app'), { mode: 'nearby', net: a, host: true, seed: 4242, opponent: 'Guest', opponentAvatar: '🙂' });
    const div = document.createElement('div');
    div.id = 'guest';
    document.body.appendChild(div);
    window.__finB = null;
    const ctx = App.makeContext(game, div, {
      session: { mode: 'nearby', net: b, host: false, seed: 4242, opponent: 'Host', opponentAvatar: '🙂' },
      restart() {}, home() {}, played() {},
      finish(o) { window.__finB = o; },
    });
    window.__ctxB = ctx;
    game.mount(div, ctx);
  });
  const host = page.locator('#app .ws.duo'), guest = page.locator('#guest .ws.duo');
  const left = (side) => side.locator('.ws-team').first().locator('.left');
  const state = () => page.evaluate(() => document.querySelector('#app .ws.duo').ws.state);
  const keys = () => page.evaluate(() => document.querySelector('#app .ws.duo').ws.board.keys);
  const tap = (side, i) => page.evaluate(([sel, i]) => { const c = document.querySelectorAll(sel + ' .ws.duo .ws-card')[i]; c.click(); c.click(); }, [side, i]);
  const clue = (side, word, n) => page.evaluate(([sel, word, n]) => {
    const w = document.querySelector(sel + ' .ws.duo');
    w.querySelector('.ws-input').value = word;
    w.querySelectorAll('.ws-nums button')[n ? n - 1 : 9].click();
  }, [side, word, n]);
  const clearModals = () => page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));

  await expect(guest.locator('.ws-panel')).toContainText('Waiting for the hint from Host');
  await expect(host.locator('.ws-input')).toBeVisible();
  await expect(left(host)).toHaveText('13');

  // round 0: the host gives a hint, the guest finds an agent of the host's key, then a bystander
  let [A, B] = await keys();
  await clue('#app', 'zebrafish', 2);
  await expect(guest.locator('.ws-panel')).toContainText('"zebrafish" 2');
  await expect(host.locator('.ws-panel')).toContainText('Guest is guessing');
  const agentA = A.indexOf('a');
  await tap('#guest', agentA);
  await expect(left(host)).toHaveText('12');
  await expect(left(guest)).toHaveText('12');
  await expect(host.locator('.ws-card').nth(agentA)).toHaveClass(/found/);
  await expect(guest.locator('.ws-card').nth(agentA)).toHaveClass(/found/);
  const byA = A.findIndex((c, i) => c === 'n' && B[i] === 'n');
  await tap('#guest', byA);
  await expect(guest.locator('.ws-card').nth(byA)).toHaveClass(/by0/);
  expect((await state()).g).toBe(1); // turn passed to the guest
  await expect(guest.locator('.ws-input')).toBeVisible();
  await expect(host.locator('.ws-panel')).toContainText('Waiting for the hint from Guest');

  // the guest gives a hint, the host taps a traitor of the guest's key: both lose
  await clue('#guest', 'quartz', 1);
  await expect(host.locator('.ws-panel')).toContainText('"quartz" 1');
  await tap('#app', B.indexOf('x'));
  await expect(page.locator('.modal h2')).toHaveText('Mission failed');
  await expect.poll(() => page.evaluate(() => window.__finB && window.__finB.win)).toBe(false);

  // rematch from the host's end screen, then win by finding all 13 agents
  await page.getByRole('button', { name: 'Another round' }).click();
  await expect.poll(() => page.evaluate(() => document.querySelector('#guest .ws.duo').ws.round)).toBe(1);
  await expect(left(guest)).toHaveText('13');
  [A, B] = await keys();
  await clue('#app', 'nebula', 0);
  await expect(guest.locator('.ws-panel')).toContainText('"nebula" ∞');
  for (let i = 0; i < 25; i++) if (A[i] === 'a') await tap('#guest', i);
  await expect.poll(async () => (await state()).g).toBe(1); // all host agents found: the guest gives hints
  await expect(left(host)).toHaveText('5');
  await clue('#guest', 'harbor', 0);
  await expect(host.locator('.ws-panel')).toContainText('"harbor" ∞');
  for (let i = 0; i < 25; i++) if (B[i] === 'a' && A[i] !== 'a') await tap('#app', i);
  await expect(page.locator('.modal h2')).toHaveText('You found them all');
  await expect.poll(() => page.evaluate(() => window.__finB && window.__finB.win)).toBe(true);
  await clearModals();

  // the host leaves: the guest stops with a message
  await page.evaluate(() => App.shell.go('#/'));
  await expect(guest.locator('.ws-panel')).toContainText('has left the game');
  expect(errors).toEqual([]);
});
