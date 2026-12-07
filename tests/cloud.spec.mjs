import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors } from './helpers.mjs';

/* Cloudsync met een nagebootste Infaris Auth en Data API: geen echte accounts of netwerk nodig.
   Eén "cloud" per test, gedeeld door twee browsercontexten (twee apparaten). Zonder service worker: WebKit laat
   verzoeken van een pagina onder een service worker niet door page.route nabootsen. */
test.use({ serviceWorkers: 'block' });
function fakeCloud() {
  const rows = new Map(); // key -> { value, rev }
  let rev = 0;
  const pushed = [];
  const session = () => ({ access_token: 'at-' + Math.random(), refresh_token: 'rt', token_type: 'bearer', expires_in: 900, expires_at: Math.floor(Date.now() / 1000) + 900, user: { id: '00000000-0000-4000-8000-000000000001', email: 'speler@example.nl' } });
  // zoals de echte server: CORS voor de app (WebKit dwingt dat ook bij nagebootste antwoorden af)
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, authorization, content-type', 'access-control-allow-methods': 'POST, GET, OPTIONS' };
  const fulfill = (route, o) => route.fulfill({ ...o, headers: { ...cors, ...(o.headers || {}) } });
  const preflight = (route) => route.request().method() === 'OPTIONS' && (route.fulfill({ status: 204, headers: cors }), true);
  async function attach(context) {
    await context.route('https://hosting-api.infaris.com/auth/v1/**', async (route) => {
      if (preflight(route)) return;
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/login')) {
        expect(url.searchParams.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/);
        // geen 302: WebKit in Playwright kan een omleiding niet nabootsen
        const back = JSON.stringify(url.searchParams.get('redirect_to') + '?code=test-code');
        return route.fulfill({ contentType: 'text/html', body: `<script>location.replace(${back})</script>` });
      }
      if (url.pathname.endsWith('/token')) {
        const body = route.request().postDataJSON();
        if (url.searchParams.get('grant_type') === 'pkce') expect(body).toMatchObject({ auth_code: 'test-code' });
        return fulfill(route, { json: session() });
      }
      return fulfill(route, { status: 204 });
    });
    await context.route(/\/rest\/v1\/rpc\/sk_cloud_/, async (route) => {
      if (preflight(route)) return;
      const req = route.request();
      expect(req.headers().authorization).toMatch(/^Bearer at-/);
      const fn = new URL(req.url()).pathname.split('/').pop();
      const args = req.postDataJSON() || {};
      if (fn === 'sk_cloud_info') return fulfill(route, { json: { keys: [...rows.values()].filter((r) => r.value != null).length, rev, updated_at: null } });
      if (fn === 'sk_cloud_pull') return fulfill(route, { json: [...rows.entries()].filter(([, r]) => r.rev > args.p_after).sort((a, b) => a[1].rev - b[1].rev).map(([key, r]) => ({ key, value: r.value, rev: r.rev })) });
      if (fn === 'sk_cloud_push') {
        args.p_items.forEach((i) => { rows.set(i.k, { value: i.v, rev: ++rev }); pushed.push(i.k); });
        return fulfill(route, { json: rev });
      }
      if (fn === 'sk_cloud_reset') { rows.clear(); return fulfill(route, { status: 204 }); }
      return fulfill(route, { status: 404, json: { message: 'unknown' } });
    });
  }
  return { rows, pushed, attach };
}

async function signIn(page) {
  await page.goto('./#/profile');
  await page.getByRole('button', { name: 'Inloggen' }).click();
  await expect(page.locator('.cloud-card')).toContainText('speler@example.nl');
  await expect(page.locator('.cloud-card')).toContainText('Gesynchroniseerd op');
}

test('inloggen is optioneel en synchroniseert voortgang naar een tweede apparaat', async ({ browser }) => {
  const cloud = fakeCloud();

  // apparaat A: eigen speler en een record, daarna inloggen → alles gaat naar de cloud
  const a = await browser.newContext({ serviceWorkers: 'block' });
  await cloud.attach(a);
  const pa = await a.newPage();
  const errA = watchErrors(pa);
  await skipIntros(pa);
  await pa.addInitScript(() => {
    if (localStorage.getItem('speelkamer:profiles')) return;
    localStorage.setItem('speelkamer:profiles', JSON.stringify([{ id: 'p1', name: 'Sanne', avatar: '🦊', color: '#2B59FF', created: 1 }]));
    localStorage.setItem('speelkamer:activeProfile', '"p1"');
    localStorage.setItem('speelkamer:p:p1:g:sudoku:best:easy', '93');
    localStorage.setItem('speelkamer:theme', '"dark"');
  });
  await pa.goto('./');
  await expect(pa.locator('#app .topbar')).toBeVisible();
  await signIn(pa);
  expect(cloud.rows.get('profiles').value[0].name).toBe('Sanne');
  expect(cloud.rows.get('p:p1:g:sudoku:best:easy').value).toBe(93);
  expect(cloud.rows.has('theme')).toBe(false); // thema blijft per toestel

  // apparaat B: leeg, inloggen → krijgt de voortgang van A
  const b = await browser.newContext({ serviceWorkers: 'block' });
  await cloud.attach(b);
  const pb = await b.newPage();
  const errB = watchErrors(pb);
  await skipIntros(pb);
  await pb.goto('./');
  await expect(pb.locator('#app .topbar')).toBeVisible();
  await signIn(pb);
  await expect.poll(() => pb.evaluate(() => JSON.parse(localStorage.getItem('speelkamer:profiles'))[0].name)).toBe('Sanne');
  expect(await pb.evaluate(() => localStorage.getItem('speelkamer:p:p1:g:sudoku:best:easy'))).toBe('93');

  // wijziging op B gaat (na een korte pauze) naar de cloud en komt op A binnen bij terugkeren
  await pb.evaluate(() => App.store.set('p:p1:g:sudoku:best:easy', 71));
  await expect.poll(() => cloud.rows.get('p:p1:g:sudoku:best:easy').value, { timeout: 8000 }).toBe(71);
  await pa.evaluate(() => App.cloud.sync());
  expect(await pa.evaluate(() => localStorage.getItem('speelkamer:p:p1:g:sudoku:best:easy'))).toBe('71');

  // uitloggen laat de voortgang staan
  await pa.goto('./#/profile');
  await pa.getByRole('button', { name: 'Uitloggen' }).click();
  await expect(pa.getByRole('button', { name: 'Inloggen' })).toBeVisible();
  expect(await pa.evaluate(() => localStorage.getItem('speelkamer:p:p1:g:sudoku:best:easy'))).toBe('71');

  expect(errA).toEqual([]);
  expect(errB).toEqual([]);
  await a.close();
  await b.close();
});

test('bij eigen voortgang op beide kanten kies je welke blijft', async ({ browser }) => {
  const cloud = fakeCloud();
  cloud.rows.set('profiles', { value: [{ id: 'p9', name: 'Cloud', avatar: '🐼', color: '#0E9F6E', created: 1 }], rev: 1 });
  cloud.rows.set('p:p9:g:sudoku:best:easy', { value: 50, rev: 2 });
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  await cloud.attach(ctx);
  const page = await ctx.newPage();
  await skipIntros(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('speelkamer:p:p1:g:memory:best:normal')) localStorage.setItem('speelkamer:p:p1:g:memory:best:normal', '12');
  });
  await page.goto('./#/profile');
  await page.getByRole('button', { name: 'Inloggen' }).click();
  await expect(page.getByRole('dialog')).toContainText('Er staat al voortgang in je account');
  await page.getByRole('button', { name: 'Voortgang uit de cloud gebruiken' }).click();
  await expect(page.locator('.cloud-card')).toContainText('Gesynchroniseerd op');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('speelkamer:profiles'))[0].name)).toBe('Cloud');
  expect(await page.evaluate(() => localStorage.getItem('speelkamer:p:p1:g:memory:best:normal'))).toBeNull();
  await ctx.close();
});

test('zonder inloggen gaat er niets naar de cloud', async ({ page, context }) => {
  let calls = 0;
  await context.route(/sk_cloud_|\/auth\/v1\//, (route) => { calls++; return route.abort(); });
  await skipIntros(page);
  await page.goto('./#/profile');
  await expect(page.getByRole('button', { name: 'Inloggen' })).toBeVisible();
  await page.evaluate(() => App.store.set('p:p1:g:sudoku:best:easy', 40));
  await page.waitForTimeout(500);
  expect(calls).toBe(0);
});
