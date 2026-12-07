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
