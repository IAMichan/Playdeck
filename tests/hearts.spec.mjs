import { test, expect } from '@playwright/test';
import { watchErrors as watchAll, skipIntros, loadGames } from './helpers.mjs';

/* Hearts (js/games/hearts.js): the rules (legal cards, trick winner, shooting the moon), whole matches played by the
   computer seats, a deal through the UI against the computer and the hand-over between people on one device. */

function watchErrors(page) {
  const all = watchAll(page);
  return { get list() { return all.filter((e) => !/game "(?!hearts")[a-z0-9-]+" not registered/.test(e)); } };
}

async function openRules(page) {
  await skipIntros(page);
  await page.goto('./#/hearts');
  await loadGames(page, ['hearts']);
}

test.describe('hearts', () => {
  test('rules: the 2 of clubs, following, the first trick and breaking hearts', async ({ page }) => {
    await openRules(page);
    const r = await page.evaluate(() => {
      const L = App.turnbased.def('hearts').rules._ht.legalCards;
      const W = App.turnbased.def('hearts').rules._ht.winnerOf;
      const t = (...xs) => xs.map(([s, c]) => ({ s, c }));
      return {
        two: L(['2k', '5k', 'Ah'], [], false, true),
        follow: L(['3r', 'Vr', 'Ah'], t([1, '9r']), false, false),
        firstNoPoints: L(['Vs', 'Ah', '4s'], t([1, '2k']), false, true),
        firstOnlyPoints: L(['Vs', 'Ah'], t([1, '2k']), false, true),
        noHeartLead: L(['3h', '9s'], [], false, false),
        onlyHearts: L(['3h', '9h'], [], false, false),
        broken: L(['3h', '9s'], [], true, false),
        win: W(t([0, '9r'], [1, 'Ar'], [2, 'Ah'], [3, '10r'])).s,
      };
    });
    expect(r.two).toEqual(['2k']);
    expect(r.follow).toEqual(['3r', 'Vr']);
    expect(r.firstNoPoints).toEqual(['4s']);
    expect(r.firstOnlyPoints).toEqual(['Vs', 'Ah']);
    expect(r.noHeartLead).toEqual(['9s']);
    expect(r.onlyHearts).toEqual(['3h', '9h']);
    expect(r.broken).toEqual(['3h', '9s']);
    expect(r.win).toBe(1); // the ace of the suit led; the ace of hearts does not count
  });

  test('scoring: 26 per deal, shooting the moon gives the others 26', async ({ page }) => {
    await openRules(page);
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('hearts').rules;
      const s = R.setup(App.makeRng(3), { target: '100', pass: 'no', bots: '1' }, 4);
      s.ev = []; s.taken = [26, 0, 0, 0]; s.qby = 0; s.hist = [];
      R._ht.endRound(s);
      const moon = s.sheet[0].s;
      s.taken = [3, 13, 10, 0]; s.qby = 1;
      R._ht.endRound(s);
      return { moon, normal: s.sheet[1].s, tot: s.tot };
    });
    expect(r.moon).toEqual([0, 26, 26, 26]);
    expect(r.normal).toEqual([3, 13, 10, 0]);
    expect(r.tot).toEqual([3, 39, 36, 26]);
  });

  test('whole matches between computers end with the lowest total winning', async ({ page }) => {
    await openRules(page);
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('hearts').rules;
      const out = [];
      for (let seed = 1; seed <= 6; seed++) {
        let s = R.setup(App.makeRng(seed), { target: seed % 2 ? '50' : '100', pass: seed % 3 ? 'yes' : 'no', bots: String(seed % 3) }, 1);
        let n = 0;
        while (!R.result(s) && n++ < 2000) {
          const ms = R.moves(s);
          const m = R.ai(s);
          if (!ms.some((x) => JSON.stringify(x) === JSON.stringify(m))) return { bad: JSON.stringify(m) };
          s = R.apply(s, m);
        }
        const sums = s.sheet.map((x) => x.s.reduce((a, b) => a + b, 0));
        out.push({ over: !!R.result(s), sums, tot: s.tot, winner: R.result(s).winner, target: s.target });
      }
      return out;
    });
    for (const m of r) {
      expect(m.bad).toBeUndefined();
      expect(m.over).toBe(true);
      for (const x of m.sums) expect([26, 78]).toContain(x);
      expect(Math.max(...m.tot)).toBeGreaterThanOrEqual(m.target);
      if (m.winner === 0) expect(m.tot[0]).toBe(Math.min(...m.tot));
    }
  });

  test('a deal against the computer through the UI: pass three cards, play thirteen', async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await skipIntros(page);
    await page.goto('./#/hearts');
    await page.evaluate(() => {
      for (const [k, v] of Object.entries({ target: '50', pass: 'yes', bots: '0' })) App.store.set(App.profile.key('g:hearts:set:' + k), v);
    });
    await page.reload();
    await page.locator('.tb-mode', { hasText: 'Against the computer' }).click();
    await expect(page.locator('.ht-table')).toBeVisible();
    await expect(page.locator('.ht-seat')).toHaveCount(4);
    await expect(page.locator('.ht-hand .ht-card')).toHaveCount(13);
    // on a phone the hand is a fan: the next card covers the middle of each card, so tap its visible left edge
    const tap = (card) => card.click({ position: { x: 10, y: 30 } });
    const cards = page.locator('.ht-hand.pick .ht-card');
    for (let i = 0; i < 3; i++) await tap(cards.nth(i));
    await page.locator('.ht-act .btn.primary').click();
    for (let i = 0; i < 13; i++) {
      const ok = page.locator('.ht-hand .ht-card.ok');
      await expect(ok.first()).toBeVisible({ timeout: 20_000 });
      await tap(ok.first());
      await expect(page.locator('.ht-hand .ht-card')).toHaveCount(12 - i, { timeout: 20_000 });
    }
    await expect(page.locator('.ht-panel .ht-sheet')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.ht-panel .ht-sheet tbody tr')).toHaveCount(1);
    await page.locator('.ht-panel .btn.primary').click();
    await page.keyboard.press('s');
    await expect(page.locator('.modal .ht-sheet')).toBeVisible();
    await page.keyboard.press('Escape');
    expect(errors.list).toEqual([]);
  });

  test('two people on one device hand the device over; computers fill the other seats', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./#/hearts');
    await page.locator('.tb-mode').first().waitFor();
    await page.evaluate(() => {
      App.shell.unmount();
      App.shell.mount(App.byId.hearts, document.getElementById('app'), { mode: 'local', players: [{ name: 'Ann', avatar: '🙂', local: true }, { name: 'Bob', avatar: '😎', local: true }] });
    });
    await expect(page.locator('.ht-cover')).toContainText('Ann');
    await page.locator('.ht-cover .btn').click();
    await expect(page.locator('.ht-hand.pick .ht-card')).toHaveCount(13);
    await expect(page.locator('.ht-table')).toContainText('Robbie');
    await expect(page.locator('.ht-table')).toContainText('Juul');
    expect(errors.list).toEqual([]);
  });

  test('a level starts straight at the table', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./#/hearts/level/1');
    await expect(page.locator('.ht-table')).toBeVisible();
    await expect(page.locator('.ht-hand .ht-card')).toHaveCount(13);
    expect(errors.list).toEqual([]);
  });
});
