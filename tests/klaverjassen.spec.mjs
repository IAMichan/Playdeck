import { test, expect } from '@playwright/test';
import { watchErrors as watchAll, skipIntros, loadGames } from './helpers.mjs';

/* Klaverjas (js/games/klaverjassen.js): the rules (legal cards, roem, scoring, going nat), whole matches played by the
   computer seats, a round through the UI against the computer and the hand-over between people on one device. */

function watchErrors(page) {
  const all = watchAll(page);
  return { get list() { return all.filter((e) => !/game "(?!klaverjassen")[a-z0-9-]+" not registered/.test(e)); } };
}

async function openRules(page) {
  await skipIntros(page);
  await page.goto('./#/klaverjassen');
  await loadGames(page, ['klaverjassen']);
}

test.describe('klaverjassen', () => {
  test('rules: following, trumping, overtrumping, Amsterdam and Rotterdam', async ({ page }) => {
    await openRules(page);
    const r = await page.evaluate(() => {
      const L = App.turnbased.def('klaverjassen').rules._kj.legalCards;
      const t = (...xs) => xs.map(([s, c]) => ({ s, c }));
      return {
        follow: L(['Ah', '7s', '9h'], t([1, 'Hh']), 's', 'ams', 2),
        mustTrump: L(['Ar', '7s', '9s'], t([1, 'Hh']), 's', 'rot', 2),
        amsPartnerFree: L(['Ar', '7s', '9s'], t([0, 'Ah'], [1, 'Hh']), 's', 'ams', 2),
        rotPartnerTrump: L(['Ar', '7s', '9s'], t([0, 'Ah'], [1, 'Hh']), 's', 'rot', 2),
        amsNoUndertrump: L(['Ar', '7s', 'Bs'], t([3, 'Hh'], [0, '9s'], [1, '7h']), 's', 'ams', 2),
        overtrump: L(['Ar', '7s', 'Bs'], t([0, 'Ah'], [1, '9s']), 's', 'rot', 2),
        noUndertrump: L(['Ar', '7s', '8s'], t([0, 'Ah'], [1, '9s']), 's', 'rot', 2),
        onlyLowTrumps: L(['7s', '8s'], t([0, 'Ah'], [1, '9s']), 's', 'rot', 2),
        trumpLed: L(['7s', 'Bs', 'Ah'], t([0, '9s']), 's', 'ams', 1),
        lead: L(['7s', 'Bs'], [], 's', 'ams', 1),
      };
    });
    expect(r.follow).toEqual(['Ah', '9h']);
    expect(r.mustTrump).toEqual(['7s', '9s']);
    expect(r.amsPartnerFree).toEqual(['Ar', '7s', '9s']);
    expect(r.rotPartnerTrump).toEqual(['7s', '9s']);
    expect(r.amsNoUndertrump).toEqual(['Ar', 'Bs']); // partner (seat 0) wins with the 9: no need to trump, never undertrump
    expect(r.overtrump).toEqual(['Bs']);
    expect(r.noUndertrump).toEqual(['Ar']);
    expect(r.onlyLowTrumps).toEqual(['7s', '8s']);
    expect(r.trumpLed).toEqual(['Bs']);
    expect(r.lead).toEqual(['7s', 'Bs']);
  });

  test('rules: roem, trick winner and going nat', async ({ page }) => {
    await openRules(page);
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('klaverjassen').rules, K = R._kj;
      const roem = (cards, tr) => K.roemOf(cards, tr).v;
      // a round where the playing team (seat 0) only wins the last trick: nat
      const s = R.setup(App.makeRng(7), { rule: 'ams', trump: 'forced', match: '4', bots: '1' }, 4);
      s.phase = 'play'; s.trump = 'h'; s.taker = 0; s.lead = 0; s.act = 0; s.turn = 0;
      s.hands = [['7s'], ['As'], ['8s'], ['10s']];
      s.hist = Array.from({ length: 7 }, () => ({ l: 1, c: [], w: 1, r: 0 }));
      s.pts = [0, 130]; s.roem = [20, 0]; s.won = [1, 6]; // seat 0's team won one trick (with roem), so no pit
      let x = s;
      for (let i = 0; i < 4; i++) x = R.apply(x, { card: x.hands[x.act][0] });
      return {
        jacks: roem(['Bh', 'Br', 'Bs', 'Bk'], 'h'),
        aces: roem(['Ah', 'Ar', 'As', 'Ak'], 'h'),
        run4: roem(['7h', '8h', '9h', '10h'], 's'),
        run3stuk: roem(['Hs', 'Vs', 'Bs', 'Ah'], 's'),
        stuk: roem(['Hs', 'Vs', '7h', '8r'], 's'),
        none: roem(['Hs', 'Vs', '7h', '8r'], 'h'),
        win: K.winnerOf([{ s: 0, c: 'Ah' }, { s: 1, c: '7s' }, { s: 2, c: '10h' }, { s: 3, c: 'Hh' }], 's').s,
        win2: K.winnerOf([{ s: 0, c: '10h' }, { s: 1, c: 'Ah' }, { s: 2, c: 'Br' }, { s: 3, c: 'Hh' }], 's').s,
        row: x.sheet[0],
      };
    });
    expect(r.jacks).toBe(200);
    expect(r.aces).toBe(100);
    expect(r.run4).toBe(50);
    expect(r.run3stuk).toBe(40);
    expect(r.stuk).toBe(20);
    expect(r.none).toBe(0);
    expect(r.win).toBe(1);
    expect(r.win2).toBe(1);
    // seat 1 wins the last trick (ace and ten, plus 10 for the last trick): 0 + 20 roem against 150 → nat, the others get 162 + all roem
    expect(r.row.nat).toBe(true);
    expect(r.row.s).toEqual([0, 182]);
  });

  test('whole matches with only computer seats are legal, deterministic and score 162 a round', async ({ page }) => {
    await openRules(page);
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('klaverjassen').rules;
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      const out = { illegal: 0, bad: 0, rounds: 0, done: 0, replay: true };
      for (let g = 0; g < 20; g++) {
        const opts = { rule: g % 2 ? 'rot' : 'ams', trump: g % 3 ? 'free' : 'forced', match: g % 4 ? '8' : 't1500', bots: String(g % 3) };
        let s = R.setup(App.makeRng(g + 1), opts, 1 + (g % 4));
        const moves = [];
        let guard = 0;
        while (!R.result(s) && guard++ < 2000) {
          const m = R.ai(s);
          if (!R.moves(s).some((x) => same(x, m))) out.illegal++;
          moves.push(m);
          s = R.apply(s, m);
        }
        if (R.result(s)) out.done++;
        s.sheet.forEach((row) => { out.rounds++; if (!row.nat && row.p[0] + row.p[1] !== 162) out.bad++; });
        // replaying the moves from the seed gives the same final state (At your pace, replays)
        let t = R.setup(App.makeRng(g + 1), opts, 1 + (g % 4));
        moves.forEach((m) => (t = R.apply(t, m)));
        if (!same(t.tot, s.tot) || !same(t.sheet, s.sheet)) out.replay = false;
      }
      return out;
    });
    expect(r.illegal).toBe(0);
    expect(r.bad).toBe(0);
    expect(r.done).toBe(20);
    expect(r.rounds).toBeGreaterThan(100);
    expect(r.replay).toBe(true);
  });

  test('a round against the computer through the UI, with the score sheet', async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await skipIntros(page);
    await page.goto('./#/klaverjassen');
    await page.evaluate(() => {
      for (const [k, v] of Object.entries({ match: '4', trump: 'forced', bots: '0' })) App.store.set(App.profile.key('g:klaverjassen:set:' + k), v);
    });
    await page.reload();
    await page.locator('.tb-mode', { hasText: 'Against the computer' }).click();
    await expect(page.locator('.kj-table')).toBeVisible();
    await expect(page.locator('.kj-seat')).toHaveCount(4);
    // the first deal: you sit left of the dealer and must choose trump
    await expect(page.locator('.kj-bid .suit')).toHaveCount(4);
    await expect(page.locator('.kj-bid')).not.toContainText('Pass');
    await page.locator('.kj-bid .suit').first().click();
    await expect(page.locator('.kj-info .tr')).toContainText('hearts');
    for (let i = 0; i < 8; i++) {
      const ok = page.locator('.kj-hand .kj-card.ok');
      await expect(ok.first()).toBeVisible({ timeout: 20_000 });
      // only legal cards light up; the others are disabled
      const n = await page.locator('.kj-hand .kj-card').count();
      expect(n).toBe(8 - i);
      await ok.first().click();
      await expect(page.locator('.kj-hand .kj-card')).toHaveCount(7 - i, { timeout: 20_000 });
    }
    await expect(page.locator('.kj-panel .kj-sheet')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.kj-panel .kj-sheet tbody tr')).toHaveCount(1);
    await page.locator('.kj-panel .btn.primary').click();
    await expect(page.locator('.kj-panel')).toHaveCount(0);
    await page.keyboard.press('s');
    await expect(page.locator('.modal .kj-sheet')).toBeVisible();
    await page.keyboard.press('Escape');
    expect(errors.list).toEqual([]);
  });

  test('two people on one device hand the device over; computers fill the other seats', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./#/klaverjassen');
    await page.locator('.tb-mode').first().waitFor();
    await page.evaluate(() => {
      App.shell.unmount();
      App.shell.mount(App.byId.klaverjassen, document.getElementById('app'), { mode: 'local', players: [{ name: 'Ann', avatar: '🙂', local: true }, { name: 'Bob', avatar: '😎', local: true }] });
    });
    await expect(page.locator('.kj-cover')).toContainText('Ann');
    await page.locator('.kj-cover .btn').click();
    await expect(page.locator('.kj-bid .suit')).toHaveCount(4);
    await expect(page.locator('.kj-seat')).toContainText(['Ann']);
    await expect(page.locator('.kj-table')).toContainText('Robbie');
    await expect(page.locator('.kj-table')).toContainText('Juul');
    expect(errors.list).toEqual([]);
  });

  test('a level starts straight at the table', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./#/klaverjassen/level/1');
    await expect(page.locator('.kj-table')).toBeVisible();
    await expect(page.locator('.kj-bid .suit')).toHaveCount(4);
    expect(errors.list).toEqual([]);
  });
});
