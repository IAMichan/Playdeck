import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors } from './helpers.mjs';

/* Online play with a simulated Infaris Auth (anonymous account with bot check) and Data API.
   Without service worker: WebKit cannot simulate requests from a page under a service worker. */
test.use({ serviceWorkers: 'block' });

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, authorization, content-type', 'access-control-allow-methods': 'POST, GET, OPTIONS' };
const ANON_USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

async function fakeServer(context) {
  const calls = [];
  const salt = 'zout?expires=1', number = 1234;
  const challenge = createHash('sha256').update(salt + number).digest('hex');
  await context.route('https://hosting-api.infaris.com/auth/v1/**', async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    calls.push(req.method() + ' ' + url.pathname.split('/').pop());
    if (url.pathname.endsWith('/challenge')) return route.fulfill({ headers: cors, json: { algorithm: 'SHA-256', challenge, maxnumber: 5000, salt, signature: 'sig' } });
    if (url.pathname.endsWith('/anonymous')) {
      const altcha = JSON.parse(Buffer.from(req.postDataJSON().altcha, 'base64').toString());
      expect(altcha.number).toBe(number);
      return route.fulfill({ headers: cors, json: { access_token: 'anon-token', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 900, user: { id: ANON_USER, is_anonymous: true } } });
    }
    return route.fulfill({ status: 404, headers: cors });
  });
  await context.route(/\/rest\/v1\/rpc\//, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const fn = new URL(req.url()).pathname.split('/').pop(), args = req.postDataJSON() || {};
    const auth = req.headers().authorization;
    calls.push(fn + (auth === 'Bearer anon-token' ? ' (token)' : ''));
    const json = (body) => route.fulfill({ headers: cors, json: body });
    if (fn === 'sk_register') return json({ id: 'nieuw-id', secret: 'geheim', friend_code: 'NIEUW1' });
    if (fn === 'sk_claim') return args.p_secret === 'oud-geheim' ? json({ friend_code: 'OUD123' }) : route.fulfill({ status: 401, headers: cors, json: { message: 'unauthorized' } });
    if (fn === 'sk_friends') return json([]);
    if (fn === 'sk_update_profile') return json({ friend_code: 'X' });
    if (fn === 'sk_top_players') return json([]);
    return json(null);
  });
  return calls;
}

test('online play creates an anonymous account and a player', async ({ page, context }) => {
  const calls = await fakeServer(context);
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/friends');
  await expect(page.getByText('NIEUW1')).toBeVisible();
  expect(calls).toContain('GET challenge');
  expect(calls).toContain('POST anonymous');
  expect(calls).toContain('sk_register (token)');
  expect(calls).toContain('sk_friends (token)');
  expect(calls).not.toContain('sk_claim (token)');
  const online = await page.evaluate(() => JSON.parse(localStorage.getItem('playdeck:p:p1:online')));
  expect(online).toMatchObject({ id: 'nieuw-id', secret: 'geheim', owner: ANON_USER });
  expect(errors).toEqual([]);
});

test('a player from before accounts is taken over with its secret', async ({ page, context }) => {
  const calls = await fakeServer(context);
  await skipIntros(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('playdeck:p:p1:online')) localStorage.setItem('playdeck:p:p1:online', JSON.stringify({ id: 'oud-id', secret: 'oud-geheim', friend_code: 'OUD123' }));
  });
  await page.goto('./#/friends');
  await expect(page.getByText('OUD123')).toBeVisible();
  expect(calls).toContain('sk_claim (token)');
  expect(calls).not.toContain('sk_register (token)');
  const online = await page.evaluate(() => JSON.parse(localStorage.getItem('playdeck:p:p1:online')));
  expect(online).toMatchObject({ id: 'oud-id', owner: ANON_USER });
});

test('friends list keeps names readable on a narrow phone', async ({ page, context }) => {
  await fakeServer(context);
  // registered later, so it takes precedence over the empty friends list of fakeServer
  await context.route(/\/rest\/v1\/rpc\/sk_friends/, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: cors })
    : route.fulfill({ headers: cors, json: [{ friend_code: 'NIEUW1', name: 'Player', avatar: '🦊', level: 1, xp: 0, last_seen: new Date().toISOString(), today: {} }] }));
  await page.setViewportSize({ width: 320, height: 700 });
  await skipIntros(page);
  await page.goto('./#/friends');
  const name = page.locator('.friend .fr-main b');
  await expect(name).toHaveText(/Player/);
  // the daily squares go under the name instead of squeezing it into a narrow column
  const box = await name.boundingBox();
  expect(box.height).toBeLessThan(30);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('a name changed offline reaches the people you play with once you are back online', async ({ page, context }) => {
  await fakeServer(context);
  const sent = [];
  // registered later, so it takes precedence: remember which name the server got
  await context.route(/\/rest\/v1\/rpc\/sk_update_profile/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    sent.push(route.request().postDataJSON().p_name);
    return route.fulfill({ headers: cors, json: { friend_code: 'NIEUW1' } });
  });
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/friends');
  await expect(page.getByText('NIEUW1')).toBeVisible();
  await expect.poll(() => sent.at(-1)).toBe('Player');

  await context.setOffline(true);
  await page.evaluate(() => { location.hash = '#/profile'; });
  await page.getByRole('button', { name: 'Edit name and avatar' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Noor');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.pf-name h1')).toHaveText('Noor');
  expect(sent).not.toContain('Noor');
  expect(await page.evaluate(() => App.online.nameOutdated())).toBe(true);

  await context.setOffline(false);
  await expect.poll(() => sent.at(-1)).toBe('Noor');
  await expect.poll(() => page.evaluate(() => App.online.nameOutdated())).toBe(false);
  expect(errors).toEqual([]);
});

/** Board of today's first daily game with two signed-in players, and the calls the app makes. */
async function dailyBoardServer(context) {
  const calls = await fakeServer(context);
  await context.route(/\/rest\/v1\/rpc\/sk_daily_board/, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: cors })
    : route.fulfill({ headers: cors, json: [{ rank: 1, name: 'Sanne', avatar: '🦊', score: 1, hints: 0, friend_code: 'AAAAAA' }, { rank: 2, name: 'Bram', avatar: '🐻', score: 1000000, hints: 0, friend_code: 'BBBBBB' }] }));
  return calls;
}
/** A first attempt at today's first daily game, won with a middle score. */
const playedDaily = () => {
  const g = App.progress.dailyGames()[0];
  App.progress.setDailyResult(g.id, { at: Date.now(), win: true, score: 500, hints: 0 });
  return g.id;
};

test('without signing in you see the leaderboard and your place, but your score is not sent', async ({ page, context }) => {
  const calls = await dailyBoardServer(context);
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/');
  await page.evaluate(playedDaily);
  await page.goto('./#/daily');
  const board = page.locator('.board-wrap .lb');
  await expect(board.locator('.lb-row')).toHaveCount(3);
  // between the two others, at rank 2, marked as only visible to you
  await expect(board.locator('.lb-row').nth(1)).toHaveClass(/local/);
  await expect(board.locator('.lb-row').nth(1)).toContainText('(you)');
  await expect(board.locator('.lb-row').nth(1).locator('.lb-rank')).toHaveText('(2)');
  await expect(board.locator('.lb-note')).toContainText('Only signed-in players');
  await page.waitForTimeout(2000); // catch-up runs after 1.5 s: it must not send anything either
  expect(calls.filter((c) => c.startsWith('sk_submit_daily'))).toEqual([]);
  expect(errors).toEqual([]);
});

test('once signed in, the first attempt goes to the leaderboard', async ({ page, context }) => {
  const calls = await dailyBoardServer(context);
  await skipIntros(page);
  // played first without an account, then signed in: the next start sends it. (Setting the result after the app
  // has started raced its catch-up timer, which on a slow load such as live had already fired.)
  await page.goto('./#/');
  const id = await page.evaluate(playedDaily);
  await page.addInitScript(() => localStorage.setItem('playdeck-cloud:session', JSON.stringify({ access_token: 'user-token', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 900, user: { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', email: 'test@example.com' } })));
  await page.goto('./#/daily');
  await page.reload();
  await expect.poll(() => calls.filter((c) => c.startsWith('sk_submit_daily')).length).toBe(1);
  await expect.poll(() => page.evaluate((g) => App.progress.dailyResult(g).sent, id)).toBe(true);
  await expect(page.locator('.board-wrap .lb-row.local')).toHaveCount(0);
  await expect(page.locator('.board-wrap .lb-note')).toHaveCount(0);
});

test('friends board without signing in: your result shows only to you, not as not played', async ({ page, context }) => {
  await fakeServer(context);
  await context.route(/\/rest\/v1\/rpc\/sk_friends/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const g = await page.evaluate(() => App.progress.dailyGames()[0].id).catch(() => null);
    return route.fulfill({ headers: cors, json: [
      { friend_code: 'NIEUW1', name: 'Player', avatar: '🙂', level: 1, xp: 0, last_seen: new Date().toISOString(), today: {} },
      { friend_code: 'SANNE1', name: 'Sanne', avatar: '🦊', level: 3, xp: 200, last_seen: new Date().toISOString(), today: g ? { [g]: { win: true, score: 1, hints: 0 } } : {} },
    ] });
  });
  // an empty At-your-pace inbox, as the real server answers (the default fake answers null)
  await context.route(/\/rest\/v1\/rpc\/sk_async_inbox/, (route) => route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: cors }) : route.fulfill({ headers: cors, json: { games: [] } }));
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.addInitScript(() => localStorage.setItem('playdeck:p:p1:online', JSON.stringify({ id: 'nieuw-id', secret: 'geheim', friend_code: 'NIEUW1' })));
  await page.goto('./#/');
  await page.evaluate(playedDaily);
  await page.goto('./#/daily');
  const board = page.locator('.board-wrap .lb');
  await expect(board.locator('.lb-row')).toHaveCount(2);
  await expect(board.locator('.lb-row.local')).toContainText('(you)');
  await expect(board.locator('.lb-waiting')).toHaveCount(0);
  await expect(board.locator('.lb-note')).toContainText('Only signed-in players');
  expect(errors).toEqual([]);
});
