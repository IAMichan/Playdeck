import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* Draw & Guess over Nearby between two devices in different app languages: the guesser sees the word
   in their own language and a guess in their language counts (appel ↔ apple). */
test.describe('Draw & Guess across languages @local @chromium-only', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'WebRTC between two contexts is only tested in Chromium');

  async function player(browser, name, lang) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false }));
    await context.addInitScript((l) => localStorage.setItem('playdeck:lang', JSON.stringify(l)), lang);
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

  test('a Dutch drawer and an English guesser', async ({ browser }) => {
    const A = await player(browser, 'Noord', 'nl'), B = await player(browser, 'Zuid', 'en');
    await A.page.goto('./#/nearby/draw-guess');
    await A.page.getByText('Ik start: toon mijn code').click();
    await expect.poll(() => A.page.evaluate(() => window.__qr || '')).toMatch(/^SPKO1:/);
    const offer = await A.page.evaluate(() => window.__qr);

    await B.page.goto('./#/nearby');
    await B.page.getByText("Join: scan the other player's code").click();
    await B.page.evaluate((c) => window.__scan(c), offer);
    await expect.poll(() => B.page.evaluate(() => window.__qr || '')).toMatch(/^SPKA1:/);
    const answer = await B.page.evaluate(() => window.__qr);
    await A.page.locator('#lb-scan').click();
    await A.page.evaluate((c) => window.__scan(c), answer);

    // the host draws first, in Dutch
    const pick = A.page.locator('.dg-words .btn').first();
    await expect(pick).toBeVisible({ timeout: 20_000 });
    const nl = (await pick.textContent()).trim();
    const en = await A.page.evaluate((w) => { const { W, say } = App.byId['draw-guess']._dg; const e = W.easy.concat(W.hard).find((x) => say(x, 'nl') === w); return say(e, 'en'); }, nl);
    await pick.click();
    await expect(A.page.locator('.dg-head .dg-word')).toContainText('Zuid: ' + en);

    // the guesser's mask follows the English word
    const mask = B.page.locator('.dg-word.mask');
    await expect(mask).toBeVisible();
    expect((await mask.textContent()).length).toBe(en.length);

    // a guess in English counts
    await B.page.getByLabel('Your guess').fill(en);
    await B.page.getByRole('button', { name: 'Guess' }).click();
    await expect(B.page.locator('.g-msg', { hasText: 'Correct!' })).toBeVisible();
    await expect(B.page.locator('.dg-head .dg-word')).toHaveText('«' + en + '»');
    await expect(A.page.locator('.dg-head .dg-word')).toHaveText('«' + nl + '»');
    expect(A.errors.concat(B.errors)).toEqual([]);
    await A.context.close(); await B.context.close();
  });
});
