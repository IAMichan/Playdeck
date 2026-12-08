import { test, expect } from '@playwright/test';
import { skipIntros, loadGames } from './helpers.mjs';

/* Bad networks and a full device: the app must say what is going on instead of hanging or losing data silently. */

test('a request that hangs gives up and marks the connection as down; an answer marks it up again', async ({ page }) => {
  await skipIntros(page);
  await page.route('**/hang', () => { /* never answers, like hotel Wi-Fi */ });
  await page.route('**/answer', (r) => r.fulfill({ status: 200, body: 'ok' }));
  await page.goto('./#/');
  const r = await page.evaluate(async () => {
    const t0 = Date.now();
    const err = await App.fetch('/hang', {}, 400).then(() => null, (e) => e);
    const down = App.link.up();
    await App.fetch('/answer');
    return { network: err && err.network, message: err && err.message, waited: Date.now() - t0, down, up: App.link.up() };
  });
  expect(r).toMatchObject({ network: true, message: 'timeout', down: false, up: true });
  expect(r.waited).toBeLessThan(5000);
  await expect(page.locator('.topbar .sync-chip')).toBeHidden();
});

test('a full storage is reported once instead of losing progress silently', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./#/');
  const changed = await page.evaluate(() => {
    const keys = [];
    const prev = App.store.onChange;
    App.store.onChange = (k) => keys.push(k);
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };
    try { App.store.set('probe', 1); App.store.set('probe', 2); } finally { Storage.prototype.setItem = set; App.store.onChange = prev; }
    return { keys, full: App.store.full };
  });
  // nothing was stored, so nothing may be synced as if it changed
  expect(changed).toEqual({ keys: [], full: true });
  await expect(page.locator('.toast', { hasText: 'storage on this device is full' })).toHaveCount(1);
});

test('the home screen starts without loading game files, and a game loads when it opens', async ({ page }) => {
  await skipIntros(page);
  const loaded = [];
  // only the page's own requests: the service worker meanwhile caches every game for offline play
  page.on('request', (r) => { if (r.serviceWorker()) return; const m = /\/js\/games\/([a-z0-9-]+)\.js$/.exec(r.url()); if (m && m[1] !== 'registry' && m[1] !== 'meta') loaded.push(m[1]); });
  await page.goto('./#/');
  await expect(page.locator('.grid .card').first()).toBeVisible();
  expect(await page.evaluate(() => App.lazy)).toBe(true);
  expect(await page.evaluate(() => App.games.length)).toBeGreaterThan(40);
  // only the featured game loads (for its illustration)
  const featured = await page.evaluate(() => App.games.filter((g) => g.featured).map((g) => g.id));
  expect(loaded.filter((id) => !featured.includes(id))).toEqual([]);
  await page.goto('./#/sudoku');
  await expect(page.locator('.stage .choice').first()).toBeAttached();
  expect(loaded.filter((id) => !featured.includes(id))).toEqual(['sudoku']);
});

test('an installed version serves its files from the cache without asking the network again @chromium-only', async ({ page, context }) => {
  await skipIntros(page);
  await page.goto('./#/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => App.offline.ask('status').then((s) => s && s.missing.length)), { timeout: 30_000 }).toBe(0);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  // the cache knows which version of every file it holds, so the next update only fetches what changed
  const pinned = await page.evaluate(async () => {
    for (const k of await caches.keys()) { const r = await (await caches.open(k)).match('__hashes'); if (r) return Object.keys(await r.json()).length; }
    return 0;
  });
  expect(pinned).toBeGreaterThan(50);
  const fetched = [];
  context.on('request', (r) => { if (r.serviceWorker() && /\/(js|css)\//.test(r.url())) fetched.push(r.url()); });
  await page.reload();
  await expect(page.locator('.grid .card').first()).toBeVisible();
  await page.goto('./#/sudoku');
  await expect(page.locator('.stage .choice').first()).toBeAttached();
  expect(fetched).toEqual([]);
});

test('word games share their dictionaries, loaded once before the game', async ({ page }) => {
  await skipIntros(page);
  const data = [];
  page.on('request', (r) => { if (!r.serviceWorker() && /\/js\/data\//.test(r.url())) data.push(r.url().split('/').pop()); });
  await page.goto('./#/');
  await loadGames(page, ['word-duel', 'word-board']);
  expect(data.sort()).toEqual(['dict-en-x.js', 'dict-en.js', 'dict-nl.js']);
  const sizes = await page.evaluate(() => Object.fromEntries(Object.entries(App.DATA).map(([k, v]) => [k, v.length])));
  expect(Object.keys(sizes).sort()).toEqual(['dict-en', 'dict-en-x', 'dict-nl']);
  Object.values(sizes).forEach((n) => expect(n).toBeGreaterThan(40000));
  await page.goto('./#/word-board');
  await expect(page.locator('.tb-mode').first()).toBeVisible();
});
