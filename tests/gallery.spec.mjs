import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors, autoLoad } from './helpers.mjs';

// these tests read the games' editors directly: load the game files (lazy loading, js/core/loader.js)
test.beforeEach(({ page }) => autoLoad(page, ['murderdoku']));

/* The gallery with a simulated Infaris Auth and Data API: browse, sort, open, like, report, play and finish a
   creation; publishing asks you to sign in first. The real SQL lives in server/schema.sql (sk_gallery, sk_creation_*). */
test.use({ serviceWorkers: 'block' });

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, authorization, content-type', 'access-control-allow-methods': 'POST, GET, OPTIONS' };

async function fakeServer(context, rows) {
  const calls = [];
  await context.route('https://hosting-api.infaris.com/auth/v1/**', (route) => {
    const req = route.request(), url = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname.endsWith('/challenge')) return route.fulfill({ headers: cors, json: { algorithm: 'SHA-256', challenge: 'x', maxnumber: 1, salt: 's', signature: 'sig' } });
    if (url.pathname.endsWith('/anonymous')) return route.fulfill({ headers: cors, json: { access_token: 'anon-token', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 900, user: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', is_anonymous: true } } });
    return route.fulfill({ status: 404, headers: cors });
  });
  await context.route(/\/rest\/v1\/rpc\//, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const fn = new URL(req.url()).pathname.split('/').pop(), args = req.postDataJSON() || {};
    calls.push({ fn, args });
    const json = (body) => route.fulfill({ headers: cors, json: body });
    const row = rows.find((r) => r.code === args.p_code);
    if (fn === 'sk_register') return json({ id: 'p-id', secret: 's', friend_code: 'ME1234' });
    if (fn === 'sk_gallery') return json(args.p_sort === 'likes' ? rows.slice().reverse() : rows);
    if (fn === 'sk_creation_get') return json(row ? Object.assign({ board: [{ name: 'Sanne', avatar: '🐼', friend_code: 'S1', score: 61 }], hidden: false }, row) : null);
    if (fn === 'sk_creation_me') return json({ played: false, finished: false, score: null, liked: false, mine: false });
    if (fn === 'sk_creation_like') return json({ likes: row.likes + (args.p_on ? 1 : 0) });
    return json({ ok: true });
  });
  return calls;
}

test('browse the gallery, like, report, play and finish a creation', async ({ page, context }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  const pz = await page.evaluate(() => App.murderdoku.generate('easy', App.makeRng(11)));
  const data = { v: 1, N: pz.N, reg: pz.reg, rooms: pz.rooms, furn: pz.furn, names: pz.names, sol: pz.sol, clues: pz.clues, story: { title: '', text: '' } };
  const base = { game: 'murderdoku', data, created_at: new Date().toISOString(), author_code: 'A1', trend: 3 };
  const rows = [
    Object.assign({ code: 'abc1234', title: 'The manor mystery', author: 'Anna', avatar: '🦊', plays: 12, finishes: 9, likes: 4 }, base),
    Object.assign({ code: 'xyz9876', title: 'Murder at the zoo', author: 'Bram', avatar: '🐻', plays: 3, finishes: 1, likes: 7 }, base),
  ];
  const calls = await fakeServer(context, rows);

  await page.goto('./#/gallery');
  await expect(page.locator('.mk-card')).toHaveCount(2);
  await expect(page.locator('.mk-card').first()).toContainText('The manor mystery');
  await expect(page.locator('.mk-card .mk-thumb svg').first()).toBeVisible();
  expect(calls.find((c) => c.fn === 'sk_gallery').args.p_sort).toBe('trending');
  await page.getByRole('button', { name: 'Most liked' }).click();
  await expect(page.locator('.mk-card').first()).toContainText('Murder at the zoo');

  await page.locator('.mk-card', { hasText: 'The manor mystery' }).click();
  await expect(page.locator('.mk-h1')).toHaveText('The manor mystery');
  await expect(page.locator('.mk-detail-stats')).toContainText('9 (75%)');
  await expect(page.locator('.mk-board')).toContainText('Sanne');
  await page.getByRole('button', { name: /^Like/ }).click();
  await expect.poll(() => calls.some((c) => c.fn === 'sk_creation_like' && c.args.p_on === true)).toBe(true);

  await page.getByRole('button', { name: 'Report' }).click();
  await page.getByRole('button', { name: 'Offensive name or text' }).click();
  await expect.poll(() => calls.some((c) => c.fn === 'sk_creation_report' && c.args.p_reason === 'offensive')).toBe(true);
  await expect(page.getByText('You reported this')).toBeVisible();

  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/#\/play\/abc1234/);
  await expect.poll(() => calls.some((c) => c.fn === 'sk_creation_play')).toBe(true);
  for (let p = 0; p < pz.sol.length; p++) {
    await page.locator('.md-roster .md-p').nth(p).click();
    await page.locator('.md-board .md-cell').nth(pz.sol[p]).click();
  }
  await expect(page.locator('.modal h2')).toHaveText('Solved!');
  await expect.poll(() => calls.find((c) => c.fn === 'sk_creation_finish')?.args.p_better).toBe('min');
  expect(errors).toEqual([]);
});

test('publishing asks you to sign in first', async ({ page, context }) => {
  await fakeServer(context, []);
  await skipIntros(page);
  await page.goto('./#/make/murderdoku');
  await page.locator('.mk-sizes .btn').first().click();
  const id = page.url().split('#/edit/')[1];
  await page.evaluate((id) => {
    const pz = App.murderdoku.generate('easy', App.makeRng(3)), d = App.creator.draft(id);
    d.title = 'Ready to go';
    d.data = { v: 1, N: pz.N, reg: pz.reg, rooms: pz.rooms, furn: pz.furn, names: pz.names, sol: pz.sol, clues: pz.clues, story: { title: '', text: '' } };
    App.creator.saveDraft(d);
  }, id);
  await page.reload();
  await expect(page.locator('.mk-ci.fail, .mk-ci.todo')).toHaveCount(0);
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.locator('.modal h2')).toHaveText('Sign in to publish');
});
