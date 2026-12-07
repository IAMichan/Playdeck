import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* Nearby: two players connect directly over WebRTC by scanning each other's QR code.
   The camera is replaced: the test passes the code on as if someone scanned it.
   navigator.onLine is off, so no STUN server is used (as without internet). */
test.describe('Nearby (WebRTC, no internet) @local @chromium-only', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'WebRTC between two contexts is only tested in Chromium');

  async function player(browser, name) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false }));
    const page = await context.newPage();
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./');
    await page.evaluate((n) => {
      App.profile.update(App.profile.active().id, { name: n });
      const svg = App.qr.svg;
      App.qr.svg = (t, s) => { window.__qr = t; return svg(t, s); };
      App.qr.scan = () => new Promise((res) => { window.__scan = res; });
    }, name);
    return { page, context, errors };
  }
  const discs = (p) => p.locator('.v4-disc').count();
  async function move(from, to, col) {
    const before = await discs(to);
    await from.locator('.v4-col').nth(col).click();
    await expect.poll(() => discs(to)).toBe(before + 1);
  }
  async function playToWin(a, b) {
    for (let i = 0; i < 3; i++) { await move(a, b, 0); await move(b, a, 1); }
    await move(a, b, 0);
    await expect(a.locator('.g-msg')).toContainText('Noord wins');
    await expect(b.locator('.g-msg')).toContainText('Noord wins');
  }

  test('connect, play, rematch and leave', async ({ browser }) => {
    const A = await player(browser, 'Noord'), B = await player(browser, 'Zuid');
    await A.page.goto('./#/nearby/four-in-a-row');
    await A.page.getByText("I'll host: show my code").click();
    await expect.poll(() => A.page.evaluate(() => window.__qr || '')).toMatch(/^SPKO1:/);
    const offer = await A.page.evaluate(() => window.__qr);

    await B.page.goto('./#/nearby');
    await B.page.getByText("Join: scan the other player's code").click();
    await B.page.evaluate((c) => window.__scan(c), offer);
    await expect.poll(() => B.page.evaluate(() => window.__qr || '')).toMatch(/^SPKA1:/);
    const answer = await B.page.evaluate(() => window.__qr);

    await A.page.locator('#lb-scan').click();
    await A.page.evaluate((c) => window.__scan(c), answer);
    await expect(A.page.locator('.v4-grid')).toBeVisible({ timeout: 20_000 });
    await expect(B.page.locator('.v4-grid')).toBeVisible({ timeout: 20_000 });
    await expect(B.page.locator('.tb-player b')).toContainText(['Noord', 'Zuid']);

    await playToWin(A.page, B.page);
    for (let round = 0; round < 2; round++) {
      await A.page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
      await A.page.getByRole('button', { name: 'Another round' }).first().click();
      await expect.poll(() => discs(B.page)).toBe(0);
      await expect(A.page.locator('.v4-grid')).toHaveCount(1);
      await playToWin(A.page, B.page);
    }

    // the opponent leaves: exactly one notice, even after several rematches
    await B.page.goto('./#/');
    await expect(A.page.locator('.toast', { hasText: 'has left the game' })).toHaveCount(1);
    expect(A.errors.concat(B.errors)).toEqual([]);
    await A.context.close(); await B.context.close();
  });
});
