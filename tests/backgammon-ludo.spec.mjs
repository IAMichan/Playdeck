import { test, expect } from '@playwright/test';
import { watchErrors as watchAll, skipIntros, loadGames } from './helpers.mjs';

/** Page errors, ignoring registration problems of other games (they have their own tests). */
function watchErrors(page) {
  const all = watchAll(page);
  return { get list() { return all.filter((e) => !/game "(?!backgammon"|ludo")[a-z0-9-]+" not registered/.test(e)); } };
}

/** Starts a board game on this device with the given players and options. */
async function startLocal(page, id, options = {}, n = 2) {
  await skipIntros(page);
  await page.goto('./#/' + id);
  await page.locator('.tb-mode').first().waitFor();
  await page.evaluate(({ id, options, n }) => {
    for (const [k, v] of Object.entries(options)) App.store.set(App.profile.key('g:' + id + ':set:' + k), v);
    const names = [['Ann', '🙂'], ['Bob', '😎'], ['Cas', '🐱'], ['Dee', '🦊']];
    App.shell.unmount();
    App.shell.mount(App.byId[id], document.getElementById('app'), { mode: 'local', players: names.slice(0, n).map(([name, avatar]) => ({ name, avatar, local: true })) });
  }, { id, options, n });
}

async function openRules(page, id) {
  await skipIntros(page);
  await page.goto('./#/' + id);
  await loadGames(page, [id]);
}

test.describe('backgammon', () => {
  test('rules: start, the bar, the higher die, hitting and bearing off', async ({ page }) => {
    await openRules(page, 'backgammon');
    const r = await page.evaluate(() => {
      const R = App.byId.backgammon.rules;
      const s0 = R.setup(App.makeRng(7), { match: 1, cube: 'on' });
      const count = (s, p) => s.b.reduce((a, v) => a + (p === 0 ? Math.max(0, v) : Math.max(0, -v)), 0) + s.bar[p] + s.off[p];
      const at = (over) => Object.assign({}, s0, { phase: 'move', open: null, skip: null }, over);
      const fresh = s0.b.slice();

      // a checker on the bar must come in first
      const barB = fresh.slice(); barB[5] = 4;
      const bar = R.moves(at({ b: barB, bar: [1, 0], turn: 0, dice: [3, 1] }));

      // only one die can be played: it must be the higher one
      const hiB = Array(24).fill(0); hiB[12] = 1; hiB[1] = -2; hiB[23] = -13;
      const high = R.moves(at({ b: hiB, bar: [0, 0], off: [14, 0], turn: 0, dice: [6, 5] }));

      // a hit sends the blot to the bar
      const hitB = fresh.slice(); hitB[0] = -1; hitB[4] = -1;
      const hs = at({ b: hitB, bar: [0, 0], off: [0, 0], turn: 0, dice: [3, 1] });
      const hitOk = R.valid(hs, { t: 'm', s: [[8, 3], [6, 1]] }) && R.valid(hs, { t: 'm', s: [[6, 1], [8, 3]] });
      const hit = R.apply(hs, { t: 'm', s: [[8, 3], [6, 1]] });

      // bearing off: a higher die from the highest point, never past a checker further back
      const offB = Array(24).fill(0); offB[3] = 2; offB[1] = 13; offB[23] = -15;
      const os = at({ b: offB, bar: [0, 0], off: [0, 0], turn: 0, dice: [6, 5] });
      return {
        start: [count(s0, 0), count(s0, 1), s0.b[23], s0.b[0], s0.b[5], s0.b[18]],
        opening: s0.phase === 'move' && s0.dice[0] !== s0.dice[1] && s0.dice[0] > s0.dice[1],
        bar: bar.length > 0 && bar.every((m) => m.s[0][0] === 25),
        high: high.map((m) => m.s),
        hitOk, hit: { bar: hit.bar, b4: hit.b[4], turn: hit.turn, phase: hit.phase },
        off: R.valid(os, { t: 'm', s: [[4, 5], [4, 6]] }), offBad: R.valid(os, { t: 'm', s: [[2, 6], [4, 5]] }),
        offMoves: R.moves(os).length,
      };
    });
    expect(r.start).toEqual([15, 15, 2, -2, 5, -5]);
    expect(r.opening).toBe(true);
    expect(r.bar).toBe(true);
    expect(r.high).toEqual([[[13, 6]]]);
    expect(r.hitOk).toBe(true);
    expect(r.hit).toEqual({ bar: [0, 1], b4: 2, turn: 1, phase: 'roll' });
    expect(r.off).toBe(true);
    expect(r.offBad).toBe(false);
    expect(r.offMoves).toBe(1);
  });

  test('rules: gammons, backgammons, the cube and the Crawford game', async ({ page }) => {
    await openRules(page, 'backgammon');
    const r = await page.evaluate(() => {
      const R = App.byId.backgammon.rules;
      const s0 = R.setup(App.makeRng(3), { match: 1, cube: 'on' });
      const end = (over) => { const s = Object.assign({}, s0, { phase: 'move', open: null, turn: 0, dice: [2, 1], bar: [0, 0], off: [14, 0] }, over); return R.apply(s, R.moves(s)[0]); };
      const gB = Array(24).fill(0); gB[0] = 1; gB[19] = -15;
      const bgB = Array(24).fill(0); bgB[0] = 1; bgB[19] = -14; bgB[2] = -1;
      const sB = Array(24).fill(0); sB[0] = 1; sB[19] = -14;
      const gammon = end({ b: gB }), backgammon = end({ b: bgB }), single = end({ b: sB, off: [14, 1] });

      // the cube (not in a match to 1): double, take (the taker owns it), and a drop loses at the old stakes
      const roll = Object.assign({}, R.setup(App.makeRng(3), { match: 3, cube: 'on' }), { phase: 'roll', dice: [], open: null, turn: 0 });
      const oneUp = R.moves(Object.assign({}, s0, { phase: 'roll', dice: [], open: null })).map((m) => m.t);
      const offered = R.apply(roll, { t: 'double' });
      const taken = R.apply(offered, { t: 'take' });
      const dropped = R.apply(offered, { t: 'drop' });
      const noCube = R.moves(Object.assign({}, roll, { cubeOn: false })).map((m) => m.t);

      // a match to 3: after 2–0 the next game is the Crawford game, without doubling
      const m3 = Object.assign({}, R.setup(App.makeRng(4), { match: 3, cube: 'on' }), { score: [1, 0] });
      const next = end(Object.assign({}, m3, { b: sB, off: [14, 1], bar: [0, 0], cube: 1, phase: 'move', open: null, turn: 0, dice: [2, 1] }));
      return {
        gammon: [gammon.phase, gammon.winner, gammon.score, gammon.hist.at(-1)[2]],
        backgammon: [backgammon.score, backgammon.hist.at(-1)[2]],
        single: [single.score, single.hist.at(-1)[2]],
        rollMoves: R.moves(roll).map((m) => m.t), noCube,
        offered: [offered.phase, offered.turn, R.moves(offered).map((m) => m.t)],
        taken: [taken.cube, taken.owner, taken.turn, R.moves(taken).map((m) => m.t)],
        dropped: [dropped.score, dropped.last.kind, dropped.phase], oneUp,
        crawford: [next.score, next.phase, next.crawford, next.game],
        crawMoves: R.moves(Object.assign({}, next, { phase: 'roll', dice: [] })).map((m) => m.t),
      };
    });
    expect(r.gammon).toEqual(['over', 0, [2, 0], 2]);
    expect(r.backgammon).toEqual([[3, 0], 3]);
    expect(r.single).toEqual([[1, 0], 1]);
    expect(r.rollMoves).toEqual(['roll', 'double']);
    expect(r.noCube).toEqual(['roll']);
    expect(r.offered).toEqual(['take', 1, ['take', 'drop']]);
    expect(r.taken).toEqual([2, 1, 0, ['roll']]);
    expect(r.dropped).toEqual([[1, 0], 0, 'move']);
    expect(r.oneUp).toEqual(['roll']);
    expect(r.crawford[0]).toEqual([2, 0]);
    expect(r.crawford.slice(1)).toEqual(['move', true, 2]);
    expect(r.crawMoves).toEqual(['roll']);
  });

  test('computers finish a match and the dice replay from the seed', async ({ page }) => {
    test.setTimeout(120_000);
    await openRules(page, 'backgammon');
    const out = await page.evaluate(() => {
      const R = App.byId.backgammon.rules, rng = App.makeRng(9);
      const play = (seed, levels, match) => {
        let s = R.setup(App.makeRng(seed), { match, cube: 'on' }), plies = 0, slowest = 0;
        const moves = [];
        while (!R.result(s) && plies < 3000) {
          const t0 = performance.now();
          const m = R.ai(s, levels[s.turn], rng);
          slowest = Math.max(slowest, performance.now() - t0);
          if (!m || !R.valid(s, m)) return { bad: JSON.stringify(m), plies };
          moves.push(m); s = R.apply(s, m); plies++;
        }
        return { r: R.result(s), plies, slowest, s, moves };
      };
      const a = play(11, [0, 1], 3);
      // the same seed and moves give exactly the same match
      let s = R.setup(App.makeRng(11), { match: 3, cube: 'on' });
      for (const m of a.moves) s = R.apply(s, m);
      // one move of the hard computer stays quick
      const hs = R.setup(App.makeRng(2), { match: 1 });
      const t0 = performance.now(); const hm = R.ai(hs, 2, rng); const hard = performance.now() - t0;
      return { r: a.r, bad: a.bad, plies: a.plies, slowest: a.slowest, score: a.s.score, same: JSON.stringify(s) === JSON.stringify(a.s), hard, hardOk: R.valid(hs, hm) };
    });
    expect(out.bad).toBeUndefined();
    expect(out.r).not.toBeNull();
    expect(Math.max(...out.score)).toBeGreaterThanOrEqual(3);
    expect(out.same).toBe(true);
    expect(out.slowest).toBeLessThan(1500);
    expect(out.hardOk).toBe(true);
    expect(out.hard).toBeLessThan(2500);
  });

  test('a turn through the UI: pick checkers, Done, the next player rolls', async ({ page }) => {
    const errors = watchErrors(page);
    await startLocal(page, 'backgammon', { cube: 'on', match: 3 });
    await expect(page.locator('.bg-pt')).toHaveCount(24);
    await expect(page.locator('.bg-status')).toContainText('starts with');
    const first = await page.evaluate(() => document.querySelector('.tb-player.turn').dataset.seat);
    const done = page.getByRole('button', { name: 'Done', exact: true });
    const playSteps = async () => {
      for (let k = 0; k < 12 && !(await done.isEnabled()); k++) {
        const can = page.locator('.bg-pt.can, .bg-bar.can');
        if (!(await can.count())) { await page.waitForTimeout(100); continue; }
        await can.first().click();
        const tg = page.locator('.bg-pt.tg, .bg-off.tg');
        if (await tg.count()) await tg.first().click();
        await page.waitForTimeout(350);
      }
    };
    await playSteps();
    await expect(done).toBeEnabled();
    // a step can be taken back
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(done).toBeDisabled();
    await playSteps();
    await expect(done).toBeEnabled();
    await done.click();
    await expect(page.locator('.bg-status')).toContainText('to roll');
    const now = await page.evaluate(() => document.querySelector('.tb-player.turn').dataset.seat);
    expect(now).not.toBe(first);
    await expect(page.getByRole('button', { name: /^Double to 2$/ })).toBeVisible();
    await page.keyboard.press('r');
    await expect(page.locator('.bg-status')).toContainText(/plays|to roll/);
    expect(errors.list).toEqual([]);
  });

  test('against the computer: it answers your move', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./#/backgammon');
    await page.evaluate(() => { App.store.set(App.profile.key('g:backgammon:set:ai'), '0'); App.store.set(App.profile.key('g:backgammon:set:cube'), 'off'); });
    await page.reload();
    await page.locator('.tb-mode').first().click();
    await expect(page.locator('.bg-pt')).toHaveCount(24);
    // whoever starts, within a few seconds it is the human's turn to move or roll again
    await expect(page.locator('.bg-pt.can, .bg-bar.can').or(page.getByRole('button', { name: 'Roll', exact: true })).first()).toBeVisible({ timeout: 15_000 });
    expect(errors.list).toEqual([]);
  });

  test('layout at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    await startLocal(page, 'backgammon');
    await expect(page.locator('.bg-pt')).toHaveCount(24);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/backgammon-360.png', fullPage: true });
  });
});

test.describe('ludo', () => {
  test('rules: a six to leave the yard, captures, safe squares and the exact roll home', async ({ page }) => {
    await openRules(page, 'ludo');
    const r = await page.evaluate(() => {
      const R = App.byId.ludo.rules;
      /** The state with the die counter moved so the next roll is d. */
      const rollTo = (s, d) => { let n = s.n; while (R.die(s.seed, n) !== d) n++; return Object.assign({}, s, { n }); };
      const s2 = R.setup(App.makeRng(1), {}, 2), s3 = R.setup(App.makeRng(1), {}, 3), s4 = R.setup(App.makeRng(1), {}, 4);
      const stuck = R.apply(rollTo(s2, 3), { t: 'roll' });
      const six = R.apply(rollTo(s2, 6), { t: 'roll' });
      const out = R.apply(six, { t: 'm', k: 0 });
      const three = R.apply(rollTo(Object.assign({}, s2, { sixes: 2, tok: [[0, -1, -1, -1], [-1, -1, -1, -1]] }), 6), { t: 'roll' });

      // red (seat 0) on its start square, yellow (seat 1) four squares ahead: a 4 captures
      const cap = R.apply(Object.assign({}, s2, { tok: [[0, -1, -1, -1], [30, -1, -1, -1]], phase: 'move', die: 4 }), { t: 'm', k: 0 });
      // the star square (track 9) is safe
      const safeS = Object.assign({}, s2, { tok: [[4, -1, -1, -1], [34, -1, -1, -1]], phase: 'move', die: 4 });
      const safeA = R.apply(safeS, { t: 'm', k: 0 });
      const unsafe = R.apply(Object.assign({}, safeS, { safe: false }), { t: 'm', k: 0 });

      const near = Object.assign({}, s2, { tok: [[54, 56, 56, 56], [-1, -1, -1, -1]] });
      const win = R.apply(Object.assign({}, near, { phase: 'move', die: 2 }), { t: 'm', k: 0 });
      return {
        cols: [s2.cols, s3.cols, s4.cols], yard: s4.tok.flat().every((x) => x === -1),
        stuck: [stuck.turn, stuck.phase, stuck.note.kind],
        six: [six.turn, six.phase, R.moves(six).length], out: [out.tok[0][0], out.turn, out.phase],
        three: [three.turn, three.phase, three.note.kind],
        cap: [cap.tok[1][0], cap.tok[0][0], cap.caps, cap.lost],
        safe: [safeA.tok[1][0], safeA.tok[0][0]], unsafe: unsafe.tok[1][0],
        exact: [R.target(near, 0, 0, 3), R.target(near, 0, 0, 2)],
        win: [win.phase, win.winner, R.result(win)],
      };
    });
    expect(r.cols).toEqual([[0, 2], [0, 1, 2], [0, 1, 2, 3]]);
    expect(r.yard).toBe(true);
    expect(r.stuck).toEqual([1, 'roll', 'stuck']);
    expect(r.six).toEqual([0, 'move', 4]);
    expect(r.out).toEqual([0, 0, 'roll']); // a six: the same player rolls again
    expect(r.three).toEqual([1, 'roll', 'three']);
    expect(r.cap).toEqual([-1, 4, [1, 0], [0, 1]]);
    expect(r.safe).toEqual([34, 8]);
    expect(r.unsafe).toBe(-1);
    expect(r.exact).toEqual([null, 56]);
    expect(r.win).toEqual(['over', 0, { winner: 0 }]);
  });

  test('computers at a full table finish a game', async ({ page }) => {
    await openRules(page, 'ludo');
    const out = await page.evaluate(() => {
      const R = App.byId.ludo.rules, rng = App.makeRng(4);
      const res = [];
      for (const n of [2, 3, 4]) {
        let s = R.setup(App.makeRng(20 + n), {}, n), plies = 0, slowest = 0;
        while (!R.result(s) && plies < 6000) {
          const t0 = performance.now();
          const m = R.ai(s, s.turn % 3, rng);
          slowest = Math.max(slowest, performance.now() - t0);
          if (!m || !R.moves(s).some((x) => JSON.stringify(x) === JSON.stringify(m))) { res.push({ bad: JSON.stringify(m) }); break; }
          s = R.apply(s, m); plies++;
        }
        res.push({ n, r: R.result(s), slowest });
      }
      return res;
    });
    for (const g of out) {
      expect(g.bad).toBeUndefined();
      expect(g.r).not.toBeNull();
      expect(g.slowest).toBeLessThan(100);
    }
  });

  test('rolling and moving through the UI', async ({ page }) => {
    const errors = watchErrors(page);
    await startLocal(page, 'ludo', { safe: 'on' }, 2);
    await expect(page.locator('.ludo-tok')).toHaveCount(8);
    await expect(page.locator('.ludo-status')).toContainText('to roll');
    const roll = page.getByRole('button', { name: 'Roll', exact: true });
    await roll.click();
    await expect(page.locator('.ludo-die i.on').first()).toBeAttached();
    // roll until a token has left its yard (a 6) and moved on; a token with no choice moves by itself
    const moved = page.locator('.ludo-tok[aria-label*="square"]:not([aria-label*="square 1 of"])');
    for (const end = Date.now() + 60_000; Date.now() < end && !(await moved.count());) {
      if (await roll.isEnabled()) await page.keyboard.press('r');
      // tokens that can move bob up and down: tap without waiting for them to stand still
      const can = page.locator('.ludo-tok.can');
      if (await can.count()) await can.first().dispatchEvent('click').catch(() => {});
      await page.waitForTimeout(250);
    }
    await expect(moved.first()).toBeAttached();
    expect(errors.list).toEqual([]);
  });

  test('against three computers from the start screen', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./#/ludo');
    await page.getByRole('button', { name: /Against more computers/ }).click();
    await expect(page.locator('.tb-player')).toHaveCount(4);
    await expect(page.locator('.ludo-tok')).toHaveCount(16);
    await expect(page.getByRole('button', { name: 'Roll' })).toBeEnabled({ timeout: 15_000 });
    await page.keyboard.press('r');
    await expect(page.locator('.ludo-die i.on').first()).toBeAttached();
    expect(errors.list).toEqual([]);
  });

  test('layout at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    await startLocal(page, 'ludo', {}, 4);
    await expect(page.locator('.ludo-tok')).toHaveCount(16);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/ludo-360.png', fullPage: true });
  });
});
