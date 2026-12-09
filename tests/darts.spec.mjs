import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Darts: the computer's choices, a match against the computer and a match on two devices.
   Two devices: each page gets a loopback transport whose far end is relayed to the other page,
   so the real game code sends and receives every event. Throws are real pointer events. */

async function open(page, hash = '#/') {
  await skipIntros(page);
  await page.goto('./' + hash);
  await expect(page.locator('#app .topbar')).toBeVisible();
  await loadGames(page, ['darts']); // App.dartsRules comes with the game file
}

/** Throws one dart at a target { n, mult } (or 'miss') with the mouse. */
async function throwAt(page, target) {
  const wrap = page.locator('.dt-wrap');
  await expect(wrap).toHaveAttribute('data-ready', '1');
  const before = Number((await wrap.getAttribute('data-thrown')) || 0);
  const canvas = page.locator('.dt-wrap canvas');
  const p = target === 'miss' ? { x: 6, y: 6 } : await page.evaluate((t) => App.dartsRules.aimPoint(t), target);
  const { W, H } = await page.evaluate(() => App.dartsRules);
  // hover() waits until the board stands still: a box measured just before a layout shift (the message under the
  // board changes) put the press next to the board, and no dart was thrown
  const box = await canvas.boundingBox();
  await canvas.hover({ position: { x: (p.x / W) * box.width, y: (p.y / H) * box.height } });
  await page.mouse.down();
  await page.waitForTimeout(40);
  await page.mouse.up();
  // the dart left: counted on the board (the game also sets data-ready to 0 right away, so the next throw waits
  // for the board to be ready again)
  await expect.poll(() => wrap.getAttribute('data-thrown').then(Number)).toBeGreaterThan(before);
}
/** Single-segment plan to get from `left` to exactly 0 without busting. */
const plan = (left) => ({ n: Math.min(20, left), mult: 1 });
const leftOf = async (page, i) => Number(await page.locator('.dt-p b').nth(i).textContent());

test('the computer picks sensible targets', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const { aiTarget, aimPoint, hitAt } = App.dartsRules;
    const t = (...a) => { const x = aiTarget(...a); return (x.mult === 3 ? 'T' : x.mult === 2 ? 'D' : 'S') + x.n; };
    const all = [];
    for (let n = 1; n <= 20; n++) for (let m = 1; m <= 3; m++) all.push({ n, mult: m });
    all.push({ n: 25, mult: 1 }, { n: 25, mult: 2 });
    const roundTrip = all.every((x) => { const p = aimPoint(x), h = hitAt(p.x, p.y); return h.n === x.n && h.mult === x.mult; });
    return { roundTrip, far: t(501, 1, false, false), d20: t(40, 1, false, true), bull: t(50, 1, false, true), setup: t(3, 1, false, true), single: t(17, 1, false, false), clock: t(0, 7, true, false), clockBull: t(0, 21, true, false), d16: t(32, 1, false, true) };
  });
  expect(r).toEqual({ roundTrip: true, far: 'T20', d20: 'D20', bull: 'D25', setup: 'S1', single: 'S17', clock: 'S7', clockBull: 'S25', d16: 'D16' });
});

test('play against the computer to the end', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await open(page);
  await page.evaluate(() => { const k = (n) => App.profile.key('g:darts:set:' + n); App.store.set(k('play'), 'ai'); App.store.set(k('ai'), 'hard'); App.store.set(k('var'), '301'); App.store.set(k('out'), 'single'); App.store.set(k('aim'), 'easy'); });
  await page.goto('./#/darts');
  await expect(page.locator('.dt-p')).toHaveCount(2);
  await expect(page.locator('.dt-p').nth(1)).toContainText('Computer');
  // my first turn: three real darts, then the computer throws and it is my turn again
  for (let i = 0; i < 3; i++) await throwAt(page, { n: 20, mult: 1 });
  await expect(page.locator('.g-msg')).toContainText('Computer is throwing');
  await expect(page.locator('.g-msg')).toContainText('to go', { timeout: 15_000 });
  expect(await leftOf(page, 0)).toBe(241);
  expect(await leftOf(page, 1)).toBeLessThan(301);
  // from now on I miss on purpose: the computer must finish 301 exactly
  while (!(await page.locator('.modal-bg', { hasText: 'You lost' }).count())) {
    if ((await page.locator('.dt-wrap').getAttribute('data-ready')) === '1') await throwAt(page, 'miss');
    else await page.waitForTimeout(250);
  }
  expect(await leftOf(page, 1)).toBe(0);
  expect(errors).toEqual([]);
});

test('two devices: throws arrive, turns pass, the end, rematch and leaving @chromium-only', async ({ browser }) => {
  test.setTimeout(240_000);
  const mk = async (name) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = watchErrors(page);
    await open(page);
    await page.evaluate((n) => App.profile.update(App.profile.active().id, { name: n }), name);
    return { page, context, errors };
  };
  const A = await mk('Noord'), B = await mk('Zuid');
  const sent = { A: [], B: [] };
  const relay = async (from, to, key) => from.page.exposeFunction('__relay', (m) => { sent[key].push(m); return to.page.evaluate((x) => window.__peer && window.__peer.send(x), m); });
  await relay(A, B, 'A'); await relay(B, A, 'B');
  const start = (p, host, opp) => p.page.evaluate(({ host, opp }) => {
    const [a, b] = App.net.loopback();
    window.__peer = b; window.__net = a;
    b.onMessage((m) => window.__relay(m));
    App.shell.mount(App.byId.darts, document.getElementById('app'), { mode: 'online', net: a, host, seed: 7, options: { var: '301', out: 'single', aim: 'easy' }, opponent: opp, opponentAvatar: '🙂' });
  }, { host, opp });
  await start(A, true, 'Zuid'); await start(B, false, 'Noord');

  // the host starts; the guest waits
  await expect(A.page.locator('.dt-wrap')).toHaveAttribute('data-ready', '1');
  await expect(B.page.locator('.g-msg')).toContainText('Noord is throwing');
  await throwAt(A.page, { n: 20, mult: 1 });
  await expect.poll(() => B.page.locator('.dt-throws .done').count()).toBe(1);
  await expect.poll(() => leftOf(B.page, 0)).toBe(281);
  expect(sent.A[0]).toMatchObject({ t: 'throw', p: 0, r: 0 });

  async function playRound(winner, loser) {
    for (;;) {
      if (await winner.page.locator('.modal-bg', { hasText: 'You won' }).count()) return;
      if ((await winner.page.locator('.dt-wrap').getAttribute('data-ready')) === '1') {
        const i = await winner.page.evaluate(() => [...document.querySelectorAll('.dt-p')].findIndex((e) => e.classList.contains('on')));
        await throwAt(winner.page, plan(await leftOf(winner.page, i)));
      } else if ((await loser.page.locator('.dt-wrap').getAttribute('data-ready')) === '1') await throwAt(loser.page, 'miss');
      else await winner.page.waitForTimeout(150);
    }
  }
  await playRound(A, B);
  await expect(B.page.locator('.modal-bg')).toContainText('You lost');
  expect(await leftOf(A.page, 0)).toBe(0);
  expect(await leftOf(B.page, 0)).toBe(0); // the guest saw the host go out
  expect(sent.A.some((m) => m.t === 'turn' && m.p === 1)).toBe(true);
  expect(sent.B.some((m) => m.t === 'turn' && m.p === 0)).toBe(true);

  // rematch from the loser's side: the guest starts round 1
  await B.page.getByRole('button', { name: 'Another round' }).click();
  await expect(A.page.locator('.modal-bg')).toHaveCount(0);
  await expect(B.page.locator('.dt-wrap')).toHaveAttribute('data-ready', '1');
  await expect(A.page.locator('.g-msg')).toContainText('Zuid is throwing');
  expect(await leftOf(A.page, 0)).toBe(301);
  await throwAt(B.page, { n: 20, mult: 1 });
  await expect.poll(() => leftOf(A.page, 1)).toBe(281);

  // the guest leaves: one notice on the host
  await B.page.evaluate(() => { location.hash = '#/nearby'; });
  await expect(A.page.locator('.toast', { hasText: 'has left the game' })).toHaveCount(1);
  // the connection drops: the game stops with an overlay
  await A.page.evaluate(() => window.__net._closed());
  await expect(A.page.locator('.dt-wrap .overlay')).toContainText('Connection lost');
  await expect(A.page.locator('.dt-wrap')).toHaveAttribute('data-ready', '0');
  expect(A.errors.concat(B.errors)).toEqual([]);
  await A.context.close(); await B.context.close();
});
