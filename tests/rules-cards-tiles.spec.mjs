import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Rule checks for the card and tile games: Solitaire, Crazy Eights (Pesten), Dominoes and Tile Rummy. */

test.describe('Solitaire', () => {
  test('with an open deal only a run built down in alternating colours can be moved', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./#/');
    await loadGames(page, ['solitaire']);
    // the Sandbox with every card in the columns face up
    await page.evaluate(() => { const g = App.byId.solitaire; const t = App.tune.items(g).find((x) => x.key === 'open'); App.tune.set(g, t, 'sandbox', 1); });
    await page.goto('./#/solitaire/sandbox');
    await expect(page.locator('.sl-card')).toHaveCount(52);
    await page.waitForTimeout(400);
    await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
    // a face-up card under other cards that do not form a valid run, while it would fit on another column
    const find = () => page.evaluate(() => {
      const rank = (id) => (id % 13) + 1, red = (id) => ((id / 13) | 0) === 1 || ((id / 13) | 0) === 2;
      const cards = [...document.querySelectorAll('.sl-card')].map((el) => {
        const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(el.style.transform);
        return { id: +el.dataset.id, x: Math.round(+m[1]), y: +m[2], down: el.classList.contains('down') };
      });
      const y0 = Math.min(...cards.filter((c) => c.y > 0).map((c) => c.y));
      const cols = {};
      cards.filter((c) => c.y >= y0).forEach((c) => (cols[c.x] = cols[c.x] || []).push(c));
      const list = Object.values(cols).map((col) => col.sort((a, b) => a.y - b.y));
      const tops = list.map((col) => col[col.length - 1]);
      for (const col of list) {
        for (let i = 0; i < col.length - 1; i++) {
          const c = col[i];
          let valid = true;
          for (let j = i + 1; j < col.length; j++) if (rank(col[j].id) !== rank(col[j - 1].id) - 1 || red(col[j].id) === red(col[j - 1].id)) valid = false;
          if (valid || c.down) continue;
          const fits = tops.some((t) => t !== col[col.length - 1] && rank(t.id) === rank(c.id) + 1 && red(t.id) !== red(c.id));
          if (fits) return { id: c.id, x: c.x, y: c.y };
        }
      }
      return null;
    });
    let c = await find();
    for (let k = 0; k < 12 && !c; k++) {
      await page.locator('.sl-tools button', { hasText: 'New game' }).click();
      await page.waitForTimeout(300);
      c = await find();
    }
    expect(c, 'a deal with an unordered run that fits elsewhere').not.toBeNull();
    const el = page.locator(`.sl-card[data-id="${c.id}"]`);
    const box = await el.boundingBox();
    await page.mouse.click(box.x + box.width * 0.3, box.y + 4);
    await page.waitForTimeout(300);
    // the card stays where it was: the unordered run did not move
    const [x, y] = (await el.evaluate((e) => e.style.transform)).match(/[-\d.]+(?=px)/g).map(Number);
    expect(Math.round(x)).toBe(c.x);
    expect(Math.abs(y - c.y)).toBeLessThan(1);
    expect(errors).toEqual([]);
  });
});

test.describe('Crazy Eights (Pesten)', () => {
  test('rules: suit or value, action cards, stacking, strict and the reshuffle', async ({ page }) => {
    await skipIntros(page);
    await page.goto('./#/');
    await loadGames(page, ['crazy-eights']);
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('crazy-eights').rules;
      const base = (o) => Object.assign({ rule: 'classic', n: 2, hands: [[], []], stock: ['3s', '4s', '5s'], discard: ['9h'], turn: 0, dir: 1, pending: 0, suit: null, free: false, drawn: null, seed: 5, dry: 0, log: null }, o);
      const cards = (s) => R.moves(s).filter((m) => m.card).map((m) => m.card + (m.suit || ''));
      const out = {};
      // same suit or same value; jacks and jokers always; a jack picks one of four suits
      out.match = cards(base({ hands: [['2h', '9k', '5s', 'Bs', 'X1'], ['4r']] }));
      // after a jack only the chosen suit (and jacks and jokers)
      let s = R.apply(base({ hands: [['Bs', '5k'], ['9k', '5r', 'Br']] }), { card: 'Bs', suit: 'r' });
      out.afterJack = { turn: s.turn, moves: cards(s) };
      // a 2 makes the next draw 2 unless they pass it on with a 2 or joker; the penalty adds up
      s = R.apply(base({ hands: [['2h', '5k'], ['2s', 'X1', '9h', 'Bh']] }), { card: '2h' });
      out.onTwo = cards(s);
      s = R.apply(s, { card: 'X1' });
      out.stacked = s.pending;
      s = R.apply(s, { draw: true });
      out.penalty = { hand: s.hands[0].length, free: s.free, turn: s.turn };
      // 8: the next player skips (with two players you go again); ace with two players: you go again; 7: you go again
      out.eight = R.apply(base({ hands: [['8h', '5k'], ['9k']] }), { card: '8h' }).turn;
      out.ace = R.apply(base({ hands: [['Ah', '5k'], ['9k']] }), { card: 'Ah' }).turn;
      out.seven = R.apply(base({ hands: [['7h', '5k'], ['9k']] }), { card: '7h' }).turn;
      // strict: you may not go out on an action card
      out.strict = cards(base({ rule: 'strict', hands: [['7h'], ['9k']] }));
      // drawing from an empty stock shuffles the discard pile except its top card
      s = R.apply(base({ hands: [['5k'], ['9k']], stock: [], discard: ['3s', '4s', 'Vr', '9h'] }), { draw: true });
      out.reshuffle = { top: s.discard[s.discard.length - 1], discard: s.discard.length, total: s.stock.length + s.hands[0].length };
      return out;
    });
    expect(r.match.sort()).toEqual(['2h', '9k', 'Bsh', 'Bsk', 'Bsr', 'Bss', 'X1'].sort());
    expect(r.afterJack).toEqual({ turn: 1, moves: ['5r', 'Brh', 'Brr', 'Brs', 'Brk'] });
    expect(r.onTwo.sort()).toEqual(['2s', 'X1']);
    expect(r.stacked).toBe(7);
    // 3 from the stock and 2 from the reshuffled discard pile (all but the joker on top): the pile runs out at 5
    expect(r.penalty).toEqual({ hand: 1 + 5, free: true, turn: 1 });
    expect([r.eight, r.ace, r.seven]).toEqual([0, 0, 0]);
    expect(r.strict).toEqual([]);
    expect(r.reshuffle).toEqual({ top: '9h', discard: 1, total: 4 });
  });
});

test.describe('Dominoes', () => {
  test('a blocked hand goes to the lowest pip count, a tie scores nothing', async ({ page }) => {
    await skipIntros(page);
    await page.goto('./#/');
    await loadGames(page, ['dominoes']);
    const r = await page.evaluate(() => {
      const R = App.turnbased.def('dominoes').rules;
      const s0 = R.setup(App.makeRng(3), { mode: 'block', target: 100 }, 2);
      const pos = (hands) => Object.assign({}, s0, { hands, bone: [], line: [[6, 6]], lead: null, turn: 0, passes: 0, pts: [0, 0] });
      const play = (s) => { s = R.apply(s, R.moves(s)[0]); return R.apply(s, R.moves(s)[0]); };
      const win = play(pos([['01', '23'], ['45', '55']]));
      const tie = play(pos([['01', '23'], ['12', '03']]));
      return { win: win.hr, pts: win.pts, tie: tie.hr, tiePts: tie.pts };
    });
    expect(r.win.blocked).toBe(true);
    expect(r.win.w).toBe(0);
    expect(r.pts).toEqual([19, 0]);
    expect(r.tie.w).toBe(-1);
    expect(r.tiePts).toEqual([0, 0]);
  });
});

test.describe('Tile Rummy', () => {
  test('rules: 106 tiles, no 1 after 13, the first play from your own rack only', async ({ page }) => {
    await skipIntros(page);
    await page.goto('./#/');
    await loadGames(page, ['tile-rummy']);
    const r = await page.evaluate(() => {
      const { rules, setInfo, check } = App.tileRummyRules;
      const id = (c, n, copy = 0) => copy * 52 + c * 13 + n - 1;
      const s = rules.setup(App.makeRng(9), {}, 4);
      const count = s.pool.length + s.hands.flat().length;
      const wrap = setInfo([id(0, 12), id(0, 13), id(0, 1)]);
      const jokerEnd = setInfo([id(0, 12), id(0, 13), 104]);
      const group5 = setInfo([id(0, 5), id(1, 5), id(2, 5), id(3, 5), 104]);
      const groupSame = setInfo([id(0, 5), id(0, 5, 1), id(1, 5)]);
      // table: blue 1-2-3; the player has not played yet and holds red 10 11 12 and blue 4
      const pos = Object.assign({}, s, { table: [[id(1, 1), id(1, 2), id(1, 3)]], hands: [[id(0, 10), id(0, 11), id(0, 12), id(1, 4)], [], [], []], opened: [false, true, false, false], turn: 0 });
      const meld = check(pos, pos.table.concat([[id(0, 10), id(0, 11), id(0, 12)]]));
      const addOn = check(pos, [[id(1, 1), id(1, 2), id(1, 3), id(1, 4)], [id(0, 10), id(0, 11), id(0, 12)]]);
      const opened = Object.assign({}, pos, { opened: [true, true, false, false] });
      const later = check(opened, [[id(1, 1), id(1, 2), id(1, 3), id(1, 4)]]);
      const takeBack = check(opened, [[id(0, 10), id(0, 11), id(0, 12)]]);
      return { count, hands: s.hands.map((h) => h.length), wrap, jokerEnd: jokerEnd && jokerEnd.start, group5, groupSame, meld: meld.ok, meldValue: meld.value, addOn: addOn.why, later: later.ok, takeBack: takeBack.ok };
    });
    expect(r.count).toBe(106);
    expect(r.hands).toEqual([14, 14, 14, 14]);
    expect(r.wrap).toBeNull();
    expect(r.jokerEnd).toBe(11);
    expect(r.group5).toBeNull();
    expect(r.groupSame).toBeNull();
    expect(r.meld).toBe(true);
    expect(r.meldValue).toBe(33);
    expect(r.addOn).toBe('locked');
    expect(r.later).toBe(true);
    expect(r.takeBack).toBe(false);
  });
});
