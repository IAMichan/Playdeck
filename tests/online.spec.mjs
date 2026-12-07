import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors } from './helpers.mjs';

/* Online spelen met een nagebootste Infaris Auth (anoniem account met botcontrole) en Data API.
   Zonder service worker: WebKit laat verzoeken van een pagina onder een service worker niet nabootsen. */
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

test('online spelen maakt een anoniem account aan en een speler', async ({ page, context }) => {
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
  const online = await page.evaluate(() => JSON.parse(localStorage.getItem('speelkamer:p:p1:online')));
  expect(online).toMatchObject({ id: 'nieuw-id', secret: 'geheim', owner: ANON_USER });
  expect(errors).toEqual([]);
});

test('een speler van voor de accounts wordt met zijn geheim overgenomen', async ({ page, context }) => {
  const calls = await fakeServer(context);
  await skipIntros(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('speelkamer:p:p1:online')) localStorage.setItem('speelkamer:p:p1:online', JSON.stringify({ id: 'oud-id', secret: 'oud-geheim', friend_code: 'OUD123' }));
  });
  await page.goto('./#/friends');
  await expect(page.getByText('OUD123')).toBeVisible();
  expect(calls).toContain('sk_claim (token)');
  expect(calls).not.toContain('sk_register (token)');
  const online = await page.evaluate(() => JSON.parse(localStorage.getItem('speelkamer:p:p1:online')));
  expect(online).toMatchObject({ id: 'oud-id', owner: ANON_USER });
});
