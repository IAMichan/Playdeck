import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* Backup without an account (js/core/backup.js, js/shell/backup.js, js/shell/backup-ui.js): a file with every
   profile's progress, importing it with a preview (merge or replace), the snapshot that undoes an import, and moving
   it to another device over Nearby. */

/** Two players with XP, a record, level stars, an achievement and a streak. */
async function seed(page) {
  await page.evaluate(() => {
    const ann = App.profile.active();
    App.profile.update(ann.id, { name: 'Ann' });
    const bob = App.profile.add('Bob', '🐼');
    App.store.set('p:' + ann.id + ':stats', { played: 12, wins: 9, xp: 640, perGame: { sudoku: { played: 12, wins: 9 } }, cats: { logic: 12 }, modes: { solo: 12 }, daily: 3, streak: 3, bestStreak: 5, lastDaily: App.today() });
    App.store.set('p:' + ann.id + ':g:sudoku:best:easy', 95);
    App.store.set('p:' + ann.id + ':lv:sudoku', { 1: 3, 2: 2 });
    App.store.set('p:' + ann.id + ':ach', { first: 1000 });
    App.store.set('p:' + ann.id + ':online', { id: 'x', secret: 'do-not-export' });
    App.store.set('p:' + bob.id + ':stats', { played: 2, wins: 1, xp: 45 });
  });
}
const openBackup = async (page) => {
  await page.evaluate(() => App.shell.openSettings());
  await page.locator('.bk-open').click();
  await expect(page.locator('.modal h2', { hasText: 'Backup and transfer' })).toBeVisible();
};
const backupFile = (text) => ({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) });

test('export, clear and import restores players, XP, records and levels; undo puts it back', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  await seed(page);
  await openBackup(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.bk-export').click()]);
  expect(dl.suggestedFilename()).toMatch(/^playdeck-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const text = readFileSync(await dl.path(), 'utf8');
  const file = JSON.parse(text);
  expect(file).toMatchObject({ app: 'playdeck', kind: 'backup', schema: 1 });
  expect(text).not.toContain('do-not-export'); // the online secret stays on the device
  expect(Object.keys(file.data)).not.toContain('lang');

  // clear everything, as on a new device
  await page.evaluate(() => { App.store.clearAll(); });
  await page.reload();
  expect(await page.evaluate(() => App.profile.list().map((p) => p.name))).toEqual(['Player']);

  await openBackup(page);
  await page.locator('.bk-file').setInputFiles(backupFile(text));
  const preview = page.locator('.modal', { hasText: 'Import this backup?' });
  await expect(preview.locator('.bk-theirs .bk-p')).toHaveCount(2);
  await expect(preview.locator('.bk-theirs')).toContainText('Ann');
  await expect(preview.locator('.bk-theirs')).toContainText('640 XP');
  await expect(preview.locator('.bk-mine')).toContainText('Player');
  await Promise.all([page.waitForEvent('load'), preview.locator('.bk-replace').click()]);
  await expect(page.locator('.toast', { hasText: 'Backup restored' })).toBeVisible();

  const after = await page.evaluate(() => {
    const ps = App.profile.list(), ann = ps.find((p) => p.name === 'Ann');
    return { names: ps.map((p) => p.name), xp: App.profile.getFor(ann.id, 'stats').xp, best: App.store.get('p:' + ann.id + ':g:sudoku:best:easy'), lv: App.store.get('p:' + ann.id + ':lv:sudoku'), ach: App.store.get('p:' + ann.id + ':ach'), streak: App.profile.getFor(ann.id, 'stats').bestStreak };
  });
  expect(after).toEqual({ names: ['Ann', 'Bob'], xp: 640, best: 95, lv: { 1: 3, 2: 2 }, ach: { first: 1000 }, streak: 5 });

  // the snapshot taken before the import undoes it
  await openBackup(page);
  page.once('dialog', (d) => d.accept());
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Undo import' }).click()]);
  expect(await page.evaluate(() => App.profile.list().map((p) => p.name))).toEqual(['Player']);
  expect(errors).toEqual([]);
});

test('merge keeps the best of both and importing twice changes nothing', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  const res = await page.evaluate(async () => {
    await App.shell.loadBackup();
    await App.loadGame('sudoku');
    const me = App.profile.active().id;
    App.profile.update(me, { name: 'Here' });
    App.store.set('p:' + me + ':stats', { played: 10, wins: 4, xp: 300, perGame: { sudoku: { played: 10, wins: 4 } }, streak: 2, bestStreak: 2, lastDaily: '2026-12-01' });
    App.store.set('p:' + me + ':g:sudoku:best:easy', 120);
    App.store.set('p:' + me + ':g:sudoku:stat:solved', 4);
    App.store.set('p:' + me + ':lv:sudoku', { 1: 3, 2: 1 });
    App.store.set('p:' + me + ':ach', { first: 500 });
    App.store.set('p:' + me + ':g:sudoku:save', { mine: true });
    App.store.set('profilesRemoved', { gone: 1 });
    const data = {
      profiles: [{ id: me, name: 'There', avatar: '🦊' }, { id: 'gone', name: 'Back again', avatar: '🐸' }],
      ['p:' + me + ':stats']: { played: 8, wins: 6, xp: 900, perGame: { sudoku: { played: 8, wins: 6 } }, streak: 6, bestStreak: 9, lastDaily: '2026-12-05' },
      ['p:' + me + ':g:sudoku:best:easy']: 90,
      ['p:' + me + ':g:sudoku:stat:solved']: 3,
      ['p:' + me + ':lv:sudoku']: { 1: 1, 2: 3, 3: 2 },
      ['p:' + me + ':ach']: { first: 900, w10: 700 },
      ['p:' + me + ':g:sudoku:save']: { theirs: true },
      'p:gone:stats': { played: 1, xp: 25 },
    };
    const b = App.backup.parse({ app: 'playdeck', kind: 'backup', schema: 1, data });
    App.backup.apply(b, 'merge');
    const read = () => ({
      names: App.profile.list().map((p) => p.name),
      stats: App.profile.getFor(me, 'stats'),
      best: App.store.get('p:' + me + ':g:sudoku:best:easy'),
      solved: App.store.get('p:' + me + ':g:sudoku:stat:solved'),
      lv: App.store.get('p:' + me + ':lv:sudoku'),
      ach: App.store.get('p:' + me + ':ach'),
      save: App.store.get('p:' + me + ':g:sudoku:save'),
      removed: App.store.get('profilesRemoved'),
    });
    const once = read();
    App.backup.apply(b, 'merge');
    return { once, twice: read() };
  });
  const { once, twice } = res;
  expect(once.names).toEqual(['Here', 'Back again']); // the same player keeps this device's name; a removed one comes back
  expect(once.stats).toMatchObject({ played: 10, wins: 6, xp: 900, streak: 6, bestStreak: 9, lastDaily: '2026-12-05', perGame: { sudoku: { played: 10, wins: 6 } } });
  expect(once.best).toBe(90); // Sudoku: the fastest time
  expect(once.solved).toBe(4);
  expect(once.lv).toEqual({ 1: 3, 2: 3, 3: 2 });
  expect(once.ach).toEqual({ first: 500, w10: 700 });
  expect(once.save).toEqual({ mine: true }); // anything else: this device wins
  expect(once.removed).toEqual({});
  expect(twice).toEqual(once);
  expect(errors).toEqual([]);
});

test('a file that is not a valid backup is refused with a clear message', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  await openBackup(page);
  const err = page.locator('.bk-err');
  const valid = await page.evaluate(() => App.backup.text());

  await page.locator('.bk-file').setInputFiles(backupFile('this is not json'));
  await expect(err).toHaveText(/isn't a Playdeck backup/);
  await page.locator('.bk-file').setInputFiles(backupFile(JSON.stringify({ app: 'other', data: {} })));
  await expect(err).toHaveText(/isn't a Playdeck backup/);
  const changed = JSON.parse(valid); changed.data.favs = ['sudoku', 'hacked'];
  await page.locator('.bk-file').setInputFiles(backupFile(JSON.stringify(changed)));
  await expect(err).toHaveText(/damaged or was changed/);
  const newer = JSON.parse(valid); newer.schema = 99;
  await page.locator('.bk-file').setInputFiles(backupFile(JSON.stringify(newer)));
  await expect(err).toHaveText(/newer version of Playdeck/);
  await expect(page.locator('.modal', { hasText: 'Import this backup?' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

/* Device to device: the old device shows a code, the new one scans it and shows its reply, the old one scans that.
   The camera is replaced: the test passes the code on as if someone scanned it (as in tests/multiplayer.spec.mjs). */
test.describe('transfer over Nearby @local @chromium-only', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'WebRTC between two contexts is only tested in Chromium');

  async function device(browser) {
    const context = await browser.newContext({ viewport: { width: 360, height: 780 }, serviceWorkers: 'block' });
    await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false }));
    const page = await context.newPage();
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./');
    await page.evaluate(() => {
      const svg = App.qr.svg;
      App.qr.svg = (t, s) => { window.__qr = t; return svg(t, s); };
      App.qr.scan = () => new Promise((res) => { window.__scan = res; });
    });
    return { page, context, errors };
  }

  test('send all progress from an old device and merge it on a new one', async ({ browser }) => {
    const old = await device(browser), neu = await device(browser);
    await seed(old.page);
    await old.page.evaluate(() => { for (let i = 0; i < 400; i++) App.store.set('p:' + App.profile.active().id + ':g:quiz:stat:x' + i, 'x'.repeat(300)); }); // > 100 kB: several parts
    await openBackup(old.page);
    await old.page.locator('.bk-send').click();
    await expect.poll(() => old.page.evaluate(() => window.__qr || '')).toMatch(/^SPKO2:/);
    const offer = await old.page.evaluate(() => window.__qr);

    await openBackup(neu.page);
    await neu.page.locator('.bk-receive').click();
    await neu.page.waitForFunction(() => window.__scan);
    await neu.page.evaluate((c) => window.__scan(c), offer);
    await expect.poll(() => neu.page.evaluate(() => window.__qr || '')).toMatch(/^SPKA2:/);
    const answer = await neu.page.evaluate(() => window.__qr);

    await old.page.evaluate(() => { window.__scan = null; });
    await old.page.locator('.bk-scan').click();
    await old.page.waitForFunction(() => window.__scan);
    await old.page.evaluate((c) => window.__scan(c), answer);

    const preview = neu.page.locator('.modal', { hasText: 'Import this backup?' });
    await expect(preview).toBeVisible({ timeout: 20_000 });
    await expect(old.page.locator('.bk-status')).toContainText('Sent!');
    await expect(preview.locator('.bk-theirs')).toContainText('Ann');
    await Promise.all([neu.page.waitForEvent('load'), preview.locator('.bk-merge').click()]);
    const got = await neu.page.evaluate(() => {
      const ann = App.profile.list().find((p) => p.name === 'Ann');
      return ann && { xp: App.profile.getFor(ann.id, 'stats').xp, best: App.store.get('p:' + ann.id + ':g:sudoku:best:easy'), online: App.store.get('p:' + ann.id + ':online', null) };
    });
    expect(got).toEqual({ xp: 640, best: 95, online: null });
    expect(old.errors.concat(neu.errors)).toEqual([]);
    await old.context.close(); await neu.context.close();
  });
});
