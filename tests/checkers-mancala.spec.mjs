import { test, expect } from '@playwright/test';
import { watchErrors as watchAll, skipIntros, loadGames } from './helpers.mjs';

/** Page errors, ignoring registration problems of other games (they have their own tests). */
function watchErrors(page) {
  const all = watchAll(page);
  return { get list() { return all.filter((e) => !/game "(?!checkers"|mancala")[a-z0-9-]+" not registered/.test(e)); } };
}

/** Starts a board game for two players on this device, with the given options. */
async function startLocal(page, id, options = {}) {
  await skipIntros(page);
  await page.goto('./#/' + id);
  await page.locator('.tb-mode').first().waitFor();
  await page.evaluate(({ id, options }) => {
    for (const [k, v] of Object.entries(options)) App.store.set(App.profile.key('g:' + id + ':set:' + k), v);
    App.shell.unmount();
    App.shell.mount(App.byId[id], document.getElementById('app'), { mode: 'local', players: [{ name: 'Ann', avatar: '🙂', local: true }, { name: 'Bob', avatar: '😎', local: true }] });
  }, { id, options });
}

test.describe('checkers', () => {
  test('captures are mandatory and taken via the UI', async ({ page }) => {
    const errors = watchErrors(page);
    await startLocal(page, 'checkers', { variant: 'intl' });
    const sq = (i) => page.locator('.checkers-sq').nth(i);
    await expect(page.locator('.checkers-sq')).toHaveCount(100);
    await expect(page.locator('.checkers-sq.mv')).toHaveCount(5); // the front row of light can move
    // light 63 → 54, dark 36 → 45: now light must capture 45
    await sq(63).click();
    await expect(sq(63)).toHaveClass(/sel/);
    await expect(sq(54)).toHaveClass(/tg/);
    await sq(54).click();
    await sq(36).click();
    await sq(45).click();
    await expect(page.locator('.checkers-status')).toContainText('must capture');
    await expect(page.locator('.checkers-sq.mv')).toHaveCount(1);
    // a quiet move is not allowed: the piece cannot be selected
    await sq(61).click();
    await expect(sq(61)).not.toHaveClass(/sel/);
    await sq(54).click();
    await expect(sq(36)).toHaveClass(/tg/);
    await sq(36).click();
    await expect(sq(36).locator('.checkers-pc.l')).toHaveCount(1);
    await expect(sq(45).locator('.checkers-pc:not(.gone)')).toHaveCount(0);
    await expect(page.locator('.tb-player .sc').nth(1)).toHaveText('19');
    expect(errors.list).toEqual([]);
  });

  test('rules: maximum capture, flying kings and English men', async ({ page }) => {
    await skipIntros(page);
    await page.goto('./#/checkers');
    await loadGames(page, ['checkers']);
    const r = await page.evaluate(() => {
      const R = App.byId.checkers.rules;
      const st = (n, v, pieces) => { const b = Array(n * n).fill(0); for (const [i, x] of pieces) b[i] = x; return { n, v, b, turn: 0, hm: 0, h: [1], ply: 0, cap: [0, 0], kg: [0, 0], mx: [0, 0] }; };
      return {
        max: R.moves(st(10, 'intl', [[65, 1], [54, -1], [56, -1], [38, -1], [1, -1]])),
        back: R.moves(st(10, 'intl', [[65, 1], [74, -1], [1, -1]])),
        fly: R.moves(st(10, 'intl', [[90, 2], [54, -1], [1, -1]])),
        engBack: R.moves(st(8, 'eng', [[42, 1], [51, -1], [7, -1]])),
        crown: R.moves(st(8, 'eng', [[17, 1], [10, -1], [12, -1], [56, -1]])),
      };
    });
    expect(r.max).toEqual([[65, 47, 29]]);
    expect(r.back).toEqual([[65, 83]]);
    expect(r.fly).toEqual([[90, 45], [90, 36], [90, 27], [90, 18], [90, 9]]);
    expect(r.engBack).toEqual([[42, 33], [42, 35]]);
    expect(r.crown).toEqual([[17, 3]]); // crowned during the capture: the move ends there
  });

  test('rules: the 16- and 5-move endgame counts (international)', async ({ page }) => {
    await skipIntros(page);
    await page.goto('./#/checkers');
    await loadGames(page, ['checkers']);
    const r = await page.evaluate(() => {
      const R = App.byId.checkers.rules;
      const st = (n, v, pieces, turn = 0, eg) => { const b = Array(n * n).fill(0); for (const [i, x] of pieces) b[i] = x; const s = { n, v, b, turn, hm: 0, h: [1], ply: 0, cap: [0, 0], kg: [0, 0], mx: [0, 0] }; if (eg) s.eg = eg; return s; };
      const pieces = (s) => s.b.filter((x) => x).length;
      const endsWell = (res) => !res || res.reason === 'sixteen' || res.reason === 'five';
      /** A quiet move that loses nothing, gives nothing away and preferably reaches a new position. */
      const safe = (s) => {
        const ok = R.moves(s).filter((m) => { const t = R.apply(s, m); return pieces(t) === pieces(s) && endsWell(R.result(t)) && R.moves(t).every((mm) => pieces(R.apply(t, mm)) === pieces(t)); });
        return ok.find((m) => !s.h.includes(R.apply(s, m).h.at(-1))) || ok[0];
      };
      /** Plays safe moves until the game ends (or max half-moves); returns the half-moves played and the result. */
      const run = (s, max = 200) => { let k = 0, res = null; while (!(res = R.result(s)) && k < max) { const m = safe(s); if (!m) return { k, stuck: true }; s = R.apply(s, m); k++; } return { k, res, eg: s.eg, pieces: pieces(s) }; };
      const kings3 = st(10, 'intl', [[92, 2], [94, 2], [96, 2], [9, -2]]); // the lone king holds the long diagonal
      const kings2 = st(10, 'intl', [[92, 2], [94, 2], [9, -2]]);
      // the lone king takes one of three kings: the 5-move count starts afresh
      const take = R.apply(st(10, 'intl', [[45, -2], [56, 2], [1, 2], [3, 2]], 1, [4, 20]), [45, 89]);
      // a capture from five pieces to three kings against one starts the 16-move count
      const into = R.apply(st(10, 'intl', [[56, 2], [96, 2], [98, 2], [45, -1], [9, -2]]), [56, 34]);
      // crowning a man within the same configuration does not restart the count
      const crown = R.apply(st(10, 'intl', [[98, 2], [12, 1], [72, 1], [49, -2]], 0, [4, 5]), [12, 1]);
      const near = st(10, 'intl', [[92, 2], [94, 2], [96, 2], [9, -2]], 0, [4, 31]);
      return {
        start3: R.endgame(kings3), start2: R.endgame(kings2),
        k3: run(kings3), k2: run(kings2),
        take: { eg: take.eg, res: R.result(take), left: R.endgame(take), after: run(take) },
        into: { eg: into.eg, left: R.endgame(into) },
        crown: { eg: crown.eg, king: crown.b[1] },
        near: { left: R.endgame(near), ai: Array.isArray(R.ai(near, 2, App.makeRng(3))), evalAfter: R.evaluate(R.apply(near, R.moves(near)[0]), 0) },
        eng: { start: R.endgame(st(8, 'eng', [[56, 2], [58, 2], [60, 2], [7, -2]])), run: run(st(8, 'eng', [[56, 2], [7, -2]]), 12) },
      };
    });
    expect(r.start3).toEqual({ rule: 16, left: 16 });
    expect(r.start2).toEqual({ rule: 5, left: 5 });
    // exactly 16 moves each (32 half-moves), resp. 5 moves each (10 half-moves)
    expect(r.k3).toMatchObject({ k: 32, res: { winner: -1, reason: 'sixteen' }, pieces: 4 });
    expect(r.k2).toMatchObject({ k: 10, res: { winner: -1, reason: 'five' }, pieces: 3 });
    expect(r.take.eg).toEqual([3, 0]);
    expect(r.take.res).toBeNull();
    expect(r.take.left).toEqual({ rule: 5, left: 5 });
    expect(r.take.after).toMatchObject({ k: 10, res: { winner: -1, reason: 'five' } });
    expect(r.into).toEqual({ eg: [4, 0], left: { rule: 16, left: 16 } });
    expect(r.crown).toEqual({ eg: [4, 6], king: 2 });
    expect(r.near.left).toEqual({ rule: 16, left: 1 });
    expect(r.near.ai).toBe(true);
    expect(r.near.evalAfter).toBe(0);
    // English rules have no such count
    expect(r.eng.start).toBeNull();
    expect(r.eng.run).toMatchObject({ k: 12, res: null, eg: [0, 0] }); // king against king: well past 5 moves each, no draw
  });

  for (const variant of ['intl', 'eng']) {
    test(`a full computer game ends (${variant})`, async ({ page }) => {
      await skipIntros(page);
      await page.goto('./#/checkers');
      await loadGames(page, ['checkers']);
      const out = await page.evaluate((variant) => {
        const R = App.byId.checkers.rules, rng = App.makeRng(5);
        let s = R.setup(App.makeRng(1), { variant }, 2), r = null, plies = 0, slowest = 0;
        while (!(r = R.result(s)) && plies < 500) {
          const t0 = performance.now();
          const m = R.ai(s, s.turn === 0 ? 1 : 2, rng);
          slowest = Math.max(slowest, performance.now() - t0);
          s = R.apply(s, m); plies++;
        }
        return { r, plies, slowest };
      }, variant);
      expect(out.r).not.toBeNull();
      expect(out.slowest).toBeLessThan(1500);
    });
  }

  test('play against the computer through the UI until the end', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./#/checkers');
    await page.evaluate(() => { App.store.set(App.profile.key('g:checkers:set:variant'), 'eng'); App.store.set(App.profile.key('g:checkers:set:ai'), '0'); });
    await page.reload();
    await page.locator('.tb-mode').first().click();
    const done = page.locator('.modal-bg, .checkers-status b', { hasText: /wins|won|lost|Draw|You/ });
    // bounded by time, not by a number of tries: the computer is slower on a busy machine
    for (const end = Date.now() + 200_000; Date.now() < end;) {
      if (await done.count()) break;
      const mv = page.locator('.checkers-sq.mv');
      if (!(await mv.count())) { await page.waitForTimeout(150); continue; }
      await mv.first().click();
      for (let k = 0; k < 6 && (await page.locator('.checkers-sq.sel').count()); k++) {
        const target = page.locator('.checkers-sq.tg, .checkers-sq.via');
        if (!(await target.count())) break;
        await target.first().click();
      }
    }
    await expect(done.first()).toBeVisible({ timeout: 20_000 });
    expect(errors.list).toEqual([]);
  });

  test('layout at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    await startLocal(page, 'checkers', { variant: 'intl' });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/checkers-360.png', fullPage: true });
  });
});

test.describe('mancala', () => {
  /** Pit element: the top row shows pits 12..7, the bottom row 0..5 (player 0 at the bottom). */
  const pit = (page, i) => page.locator('.mancala-pit').nth(i < 6 ? 6 + i : 12 - i);
  const store = (page, side) => page.locator('.mancala-store').nth(side === 0 ? 1 : 0);

  test('extra turn when the last seed lands in your store', async ({ page }) => {
    const errors = watchErrors(page);
    await startLocal(page, 'mancala', { seeds: 4 });
    await expect(page.locator('.mancala-pit')).toHaveCount(12);
    await expect(pit(page, 2).locator('.mancala-n')).toHaveText('4');
    await pit(page, 2).click();
    await expect(store(page, 0).locator('.mancala-n')).toHaveText('1');
    await expect(page.locator('.mancala-status')).toContainText('extra turn');
    await expect(page.locator('.tb-player').nth(0)).toHaveClass(/turn/);
    await expect(pit(page, 2).locator('.mancala-n')).toHaveText('0');
    expect(errors.list).toEqual([]);
  });

  test('capture the opposite pit', async ({ page }) => {
    const errors = watchErrors(page);
    await startLocal(page, 'mancala', { seeds: 4 });
    await pit(page, 4).click();
    await expect(page.locator('.tb-player').nth(1)).toHaveClass(/turn/);
    await pit(page, 7).click();
    await expect(page.locator('.tb-player').nth(0)).toHaveClass(/turn/);
    await expect(pit(page, 8).locator('.mancala-n')).toHaveText('6');
    await pit(page, 0).click(); // last seed in the empty pit 4, opposite pit 8 holds 6
    await expect(store(page, 0).locator('.mancala-n')).toHaveText('8');
    await expect(pit(page, 8).locator('.mancala-n')).toHaveText('0');
    await expect(pit(page, 4).locator('.mancala-n')).toHaveText('0');
    expect(errors.list).toEqual([]);
  });

  test('play against the hard computer through the UI until the end', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./#/mancala');
    await page.evaluate(() => App.store.set(App.profile.key('g:mancala:set:ai'), '2'));
    await page.reload();
    await page.locator('.tb-mode').first().click();
    const done = page.locator('.modal-bg, .mancala-status b', { hasText: /wins|won|lost|Draw|You/ });
    for (let i = 0; i < 200; i++) {
      if (await done.count()) break;
      const can = page.locator('.mancala-pit.can');
      if (!(await can.count())) { await page.waitForTimeout(150); continue; }
      await can.last().click();
    }
    await expect(done.first()).toBeVisible({ timeout: 20_000 });
    expect(errors.list).toEqual([]);
  });

  test('layout at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    await startLocal(page, 'mancala', { seeds: 4 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/mancala-360.png', fullPage: true });
  });
});
