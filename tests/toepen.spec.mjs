import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Toepen (js/games/toepen.js): the rules, the computer and the table. */

async function open(page) {
  await skipIntros(page);
  await page.goto('./#/toepen');
  await page.locator('.tb-mode').first().waitFor();
  await loadGames(page, ['toepen']);
}

test('rules: 32 cards, follow suit, J Q K A 7 8 9 10 and only the last trick counts', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const R = App.byId.toepen.rules;
    const s = R.setup(App.makeRng(7), { target: 10, wash: 'off' }, 3);
    const cards = s.hands.flat().concat(s.stock);
    // a hand-made deal: player 0 leads
    const st = JSON.parse(JSON.stringify(s));
    st.hands = [['10h', 'Bh', 'Ak', '7s'], ['Vh', '9k', '8s', 'Hr'], ['7r', '8r', '9r', 'Ar']];
    st.turn = 0; st.dealer = 2;
    const step = (x, m) => R.apply(x, m);
    let a = step(st, { c: 'Bh' });
    const follow = R.moves(a); // player 1 holds a heart: must play it (or knock)
    a = step(a, { c: 'Vh' });
    const free = R.moves(a); // player 2 has no hearts: anything
    a = step(a, { c: '7r' });
    const trick1 = a.last; // the queen of hearts wins over the jack
    // play the deal out: player 1 leads the rest
    a = step(a, { c: '9k' }); a = step(a, { c: '8r' }); a = step(a, { c: 'Ak' }); // 9k wins (ace is lower than 9)
    a = step(a, { c: '8s' }); a = step(a, { c: '9r' }); a = step(a, { c: '7s' }); // 8s wins
    const before = a.pts.slice();
    a = step(a, { c: 'Hr' }); a = step(a, { c: 'Ar' }); a = step(a, { c: '10h' }); // ace of diamonds beats the king: player 2 wins the deal
    return { n: cards.length, uniq: new Set(cards).size, hands: s.hands.map((x) => x.length), follow, free: free.length, trick1, before, after: a.pts, dealNo: a.dealNo, phase: a.ph };
  });
  expect(r.n).toBe(32);
  expect(r.uniq).toBe(32);
  expect(r.hands).toEqual([4, 4, 4]);
  expect(r.follow).toEqual([{ t: 1 }, { c: 'Vh' }]);
  expect(r.free).toBe(5);
  expect(r.trick1.w).toBe(1);
  expect(r.before).toEqual([0, 0, 0]);
  expect(r.after).toEqual([1, 1, 0]); // only the last trick counted: player 2 won it, the others pay the stake
  expect(r.dealNo).toBe(2);
  expect(r.phase).toBe('play');
});

test('rules: knocking raises the stake, folding costs the old stake, and you cannot knock twice in a row', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const R = App.byId.toepen.rules;
    let s = R.setup(App.makeRng(3), { target: 10, wash: 'off' }, 3);
    const first = s.turn;
    s = R.apply(s, { t: 1 });
    const afterKnock = { stake: s.stake, ph: s.ph, moves: R.moves(s) };
    s = R.apply(s, { f: 1 }); // the next player folds: 1 point (the stake before the knock)
    const folder = (first + 1) % 3;
    const foldPts = s.pts[folder];
    s = R.apply(s, { go: 1 }); // the last one goes along: back to the knocker
    const back = { turn: s.turn, ph: s.ph, canKnock: R.moves(s).some((m) => m.t) };
    // everyone folds after a knock: the knocker wins at once
    let q = R.setup(App.makeRng(4), { target: 10, wash: 'off' }, 2);
    const k = q.turn;
    q = R.apply(q, { t: 1 });
    q = R.apply(q, { f: 1 });
    return { first, afterKnock, foldPts, back, quick: { pts: q.pts, dealNo: q.dealNo, knocker: k } };
  });
  expect(r.afterKnock).toEqual({ stake: 2, ph: 'resp', moves: [{ go: 1 }, { f: 1 }] });
  expect(r.foldPts).toBe(1);
  expect(r.back).toEqual({ turn: r.first, ph: 'play', canKnock: false });
  expect(r.quick.dealNo).toBe(2);
  expect(r.quick.pts[r.quick.knocker]).toBe(0);
  expect(r.quick.pts[1 - r.quick.knocker]).toBe(1);
});

test('rules: laundry claims, challenges and swaps', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const R = App.byId.toepen.rules;
    const base = R.setup(App.makeRng(9), { target: 10, wash: 'both' }, 2);
    const mk = (hand) => { const s = JSON.parse(JSON.stringify(base)); s.turn = 0; s.dealer = 1; s.hands[0] = hand; return s; };
    const moves = R.moves(mk(['Bh', 'Vh', 'Hk', 'As']));
    // a real white laundry, challenged: the challenger pays and the cards are swapped
    let a = R.apply(mk(['Bh', 'Vh', 'Hk', 'As']), { w: 'w' });
    const ph = a.ph;
    a = R.apply(a, { ch: 1 });
    const real = { pts: a.pts, swapped: a.hands[0].join() !== 'Bh,Vh,Hk,As', turn: a.turn, ph: a.ph };
    // a bluff, challenged: the claimer pays and keeps the hand
    let b = R.apply(mk(['10h', 'Vh', 'Hk', 'As']), { w: 'v' });
    b = R.apply(b, { ch: 1 });
    const bluff = { pts: b.pts, kept: b.hands[0].join() === '10h,Vh,Hk,As' };
    // a bluff nobody challenges: swapped all the same
    let c = R.apply(mk(['10h', '9h', 'Hk', 'As']), { w: 'w' });
    c = R.apply(c, { ok: 1 });
    const trusted = { pts: c.pts, swapped: c.hands[0].join() !== '10h,9h,Hk,As', canAgain: R.moves(c) };
    // dirty laundry: three of J Q K A and a 7
    let d = R.apply(mk(['7h', 'Vh', 'Hk', 'As']), { w: 'v' });
    d = R.apply(d, { ch: 1 });
    return { moves, ph, real, bluff, trusted, dirty: d.pts };
  });
  expect(r.moves).toEqual([{ k: 1 }, { w: 'w' }, { w: 'v' }]);
  expect(r.ph).toBe('check');
  expect(r.real).toEqual({ pts: [0, 1], swapped: true, turn: 1, ph: 'wash' });
  expect(r.bluff).toEqual({ pts: [1, 0], kept: true });
  expect(r.trusted.pts).toEqual([0, 0]);
  expect(r.trusted.swapped).toBe(true);
  expect(r.trusted.canAgain).toEqual([{ k: 1 }, { w: 'w' }, { w: 'v' }]); // player 1's turn to decide now
  expect(r.dirty).toEqual([0, 1]);
});

test('the computer plays whole games for 2 to 6 players, deterministically and within the rules', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const R = App.byId.toepen.rules;
    const out = [];
    for (let n = 2; n <= 6; n++) {
      for (const level of [0, 1, 2]) {
        const play = (seed) => {
          const rng = App.makeRng(seed * 31 + n);
          let s = R.setup(App.makeRng(seed), { target: 10, wash: 'both' }, n);
          let moves = 0, bad = null, knocks = 0, folds = 0, claims = 0;
          while (!R.result(s) && moves < 4000) {
            const m = R.ai(s, level, rng);
            if (!R.moves(s).some((x) => JSON.stringify(x) === JSON.stringify(m))) { bad = JSON.stringify(m); break; }
            if (m.t) knocks++; if (m.f) folds++; if (m.w) claims++;
            s = R.apply(s, m);
            moves++;
            const live = s.hands.flat().concat(s.played.filter((c) => !s.trick.some((t) => t.c === c)));
            if (new Set(s.hands.flat()).size !== s.hands.flat().length) { bad = 'duplicate card'; break; }
            if (!live.length && !R.result(s)) { bad = 'no cards'; break; }
          }
          return { winner: R.result(s) && R.result(s).winner, moves, bad, knocks, folds, claims, pts: s.pts };
        };
        const a = play(100 + n), b = play(100 + n);
        out.push({ n, level, a, same: JSON.stringify(a) === JSON.stringify(b) });
      }
    }
    return out;
  });
  for (const g of r) {
    expect(g.a.bad, `n=${g.n} level=${g.level}`).toBeNull();
    expect(g.a.winner, `n=${g.n} level=${g.level}`).toBeGreaterThanOrEqual(0);
    expect(g.same).toBe(true);
  }
  // the computer knocks, folds and claims laundry now and then
  expect(r.reduce((a, g) => a + g.a.knocks, 0)).toBeGreaterThan(0);
  expect(r.reduce((a, g) => a + g.a.folds, 0)).toBeGreaterThan(0);
  expect(r.reduce((a, g) => a + g.a.claims, 0)).toBeGreaterThan(0);
});

test('the computer leads its last 10 and goes along with a sure win', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const R = App.byId.toepen.rules, G = App.byId.toepen;
    const s = R.setup(App.makeRng(5), { target: 10, wash: 'off' }, 2);
    s.hands = [['10h'], ['7k']]; s.tno = 4; s.turn = 0; s.trick = []; s.played = [];
    const lead = G.think(s, 2, App.makeRng(1));
    // it led the 10 of hearts in the last trick, and the other player knocks: going along is a sure win
    const resp = JSON.parse(JSON.stringify(s));
    Object.assign(resp, { ph: 'resp', toeper: 1, stake: 2, turn: 0, hands: [[], ['7k']], trick: [{ p: 0, c: '10h' }], played: ['10h'] });
    const answer = G.think(resp, 2, App.makeRng(1));
    return { lead: lead.move, answer: answer.move };
  });
  expect(r.lead).toEqual({ t: 1 }); // a sure win: knock first
  expect(r.answer).toEqual({ go: 1 });
});

test('against the computer: laundry, a card on the table and the stake', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await page.locator('.tb-mode').first().click();
  await expect(page.locator('.tp-spot')).toHaveCount(2);
  await expect(page.locator('.tp-chip.stake')).toHaveText(/Stake 1/);
  // wait until it is our move, then keep the cards or play
  const hand = page.locator('.tp-hand .tp-card');
  await expect(hand).toHaveCount(4);
  for (let i = 0; i < 30; i++) {
    const keep = page.getByRole('button', { name: 'Keep my cards' });
    const trust = page.getByRole('button', { name: 'Trust it' });
    const go = page.getByRole('button', { name: /Go along/ });
    if (await keep.isVisible()) await keep.click();
    else if (await trust.isVisible()) await trust.click();
    else if (await go.isVisible()) await go.click();
    else if (await page.locator('.tp-hand .tp-card.ok').count()) { await page.locator('.tp-hand .tp-card.ok').first().click(); break; }
    await page.waitForTimeout(250);
  }
  await expect(page.locator('.tp-slot .tp-card').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('together on one device: a hand-over screen hides the cards', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await page.evaluate(() => {
    App.store.set(App.profile.key('g:toepen:set:wash'), 'off');
    App.shell.unmount();
    App.shell.mount(App.byId.toepen, document.getElementById('app'), { mode: 'local', players: [{ name: 'Ann', avatar: '🙂', local: true }, { name: 'Bob', avatar: '😎', local: true }] });
  });
  await expect(page.locator('.tp-cover h3')).toHaveText('Hand the device to Ann');
  await expect(page.locator('.tp-hand .tp-card')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show my cards' }).click();
  await expect(page.locator('.tp-hand .tp-card.ok')).toHaveCount(4);
  await page.locator('.tp-hand .tp-card.ok').first().click();
  await expect(page.locator('.tp-cover h3')).toHaveText('Hand the device to Bob', { timeout: 4000 });
  await expect(page.locator('.tp-slot .tp-card')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('against more computers: a table of six, with the knock key', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await page.getByRole('button', { name: '5', exact: true }).click();
  await page.locator('.tb-mode', { hasText: 'Against more computers' }).click();
  await expect(page.locator('.tp-spot')).toHaveCount(6);
  await expect(page.locator('.tb-player')).toHaveCount(6);
  // keep playing with the keyboard: K knocks when it is allowed, Enter plays a card
  for (let i = 0; i < 40; i++) {
    const keep = page.getByRole('button', { name: 'Keep my cards' });
    if (await keep.isVisible()) { await page.keyboard.press('f'); }
    else if (await page.getByRole('button', { name: /Knock/ }).isVisible()) { await page.keyboard.press('k'); break; }
    else if (await page.getByRole('button', { name: 'Trust it' }).isVisible()) await page.keyboard.press('f');
    else if (await page.getByRole('button', { name: /Go along/ }).isVisible()) await page.keyboard.press('k');
    await page.waitForTimeout(250);
  }
  await expect(page.locator('.tp-chip.stake')).toHaveText(/Stake 2/);
  expect(errors).toEqual([]);
});
