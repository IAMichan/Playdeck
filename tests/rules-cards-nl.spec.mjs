import { test, expect } from '@playwright/test';
import { skipIntros, loadGames } from './helpers.mjs';

/* Rule checks for the Dutch card games klaverjassen and toepen, added during a rules audit. */

async function open(page, id) {
  await skipIntros(page);
  await page.goto('./#/' + id);
  await loadGames(page, [id]);
}

test.describe('klaverjassen rules audit', () => {
  test('equal points is nat, pit earns 100 roem, a round always holds 162 card points', async ({ page }) => {
    await open(page, 'klaverjassen');
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('klaverjassen').rules;
      const lastTrick = (pts, won) => {
        const s = R.setup(App.makeRng(3), { rule: 'ams', trump: 'forced', match: '4', bots: '1' }, 4);
        s.phase = 'play'; s.trump = 'h'; s.taker = 0; s.lead = 0; s.act = 0; s.turn = 0;
        s.hands = [['Ar'], ['7s'], ['9k'], ['8s']]; // no roem in the last trick
        s.hist = Array.from({ length: 7 }, () => ({ l: 1, c: [], w: 1, r: 0 }));
        s.pts = pts; s.roem = [0, 0]; s.won = won;
        let x = s;
        for (let i = 0; i < 4; i++) x = R.apply(x, { card: x.hands[x.act][0] });
        return x.sheet[0];
      };
      return { tie: lastTrick([60, 81], [3, 4]), pit: lastTrick([141, 0], [7, 0]) };
    });
    // 60 + 11 + 10 (last trick) = 81 against 81: not more than half, so nat
    expect(r.tie.nat).toBe(true);
    expect(r.tie.s).toEqual([0, 162]);
    expect(r.pit.pit).toBe(0);
    expect(r.pit.r).toEqual([100, 0]);
    expect(r.pit.s).toEqual([262, 0]);
  });

  test('the computer only concludes "out of trumps" when a discard was made on a trick without trumps', async ({ page }) => {
    await open(page, 'klaverjassen');
    const v = await page.evaluate(() => {
      const R = App.turnbased.def('klaverjassen').rules, K = R._kj;
      const s = R.setup(App.makeRng(5), { rule: 'rot', trump: 'forced', match: '4', bots: '2' }, 4);
      s.phase = 'play'; s.trump = 's';
      // seat 1 leads hearts, seat 2 trumps with the nine, seat 3 cannot overtrump and discards: may still hold a low trump
      // seat 1 leads clubs, seat 2 discards a diamond on a trick without trumps: in Rotterdam that means no trumps at all
      s.hist = [{ l: 1, c: ['Ah', '9s', '7r', '8h'], w: 2, r: 0 }, { l: 1, c: ['Ak', '8r', '7k', '8k'], w: 1, r: 0 }];
      s.trick = [];
      const k = K.knowledge(s, 0);
      return { s3h: !!k.voids[3].h, s3s: !!k.voids[3].s, s2r: !!k.voids[2].k, s2s: !!k.voids[2].s };
    });
    expect(v.s3h).toBe(true); // did not follow hearts
    expect(v.s3s).toBe(false); // a trump (the nine) was already in the trick: only "no higher trump"
    expect(v.s2r).toBe(true); // did not follow clubs
    expect(v.s2s).toBe(true); // no trump on a trick without trumps (Rotterdam): out of trumps
  });

  test('every computer card is legal in whole matches, both rule sets', async ({ page }) => {
    await open(page, 'klaverjassen');
    const bad = await page.evaluate(() => {
      const R = App.turnbased.def('klaverjassen').rules;
      let bad = 0;
      for (let g = 0; g < 12; g++) {
        let s = R.setup(App.makeRng(g + 11), { rule: g % 2 ? 'rot' : 'ams', trump: g % 3 ? 'forced' : 'free', match: '4', bots: String(g % 3) }, 4);
        for (let i = 0; i < 1000 && s.phase !== 'over'; i++) {
          const m = R.ai(s);
          if (!R.moves(s).some((x) => JSON.stringify(x) === JSON.stringify(m))) bad++;
          s = R.apply(s, m);
        }
        if (s.phase !== 'over') bad++;
        for (const row of s.sheet) if (row.p[0] + row.p[1] !== 162) bad++;
      }
      return bad;
    });
    expect(bad).toBe(0);
  });
});

test.describe('toepen rules audit', () => {
  test('the computer plays only legal moves and every game ends with one player left', async ({ page }) => {
    await open(page, 'toepen');
    const r = await page.evaluate(() => {
      const R = App.byId.toepen.rules, rng = App.makeRng(42);
      let bad = 0, unfinished = 0;
      for (let g = 0; g < 15; g++) {
        let s = R.setup(App.makeRng(g + 1), { target: g % 2 ? 15 : 10, wash: ['both', 'white', 'off'][g % 3] }, 2 + (g % 5));
        for (let i = 0; i < 5000 && !R.result(s); i++) {
          const m = R.ai(s, g % 3, rng);
          if (!R.moves(s).some((x) => JSON.stringify(x) === JSON.stringify(m))) bad++;
          s = R.apply(s, m);
        }
        if (!R.result(s) || s.out.filter((o) => !o).length !== 1) unfinished++;
      }
      return { bad, unfinished };
    });
    expect(r).toEqual({ bad: 0, unfinished: 0 });
  });
});
