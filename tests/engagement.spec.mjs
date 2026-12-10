import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors } from './helpers.mjs';

test('the home screen suggests an unplayed game like the ones you played', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/');
  // nothing played yet: a game to try, without a reason (js/shell/suggest.js loads after the start)
  await expect(page.locator('.feature.suggest .f-kicker')).toHaveText(/Try this one|Probeer deze eens/);
  await expect(page.locator('.feature.suggest .f-why')).toHaveCount(0);
  const pick = await page.evaluate(() => {
    for (let i = 0; i < 5; i++) App.shell.meta.played('sudoku', true);
    App.shell.meta.touch('sudoku');
    App.shell.render();
    const s = App.shell.suggest.pick();
    return { id: s.game.id, cat: s.game.cat, because: s.because && s.because.id };
  });
  expect(pick.id).not.toBe('sudoku'); // never a game you already play
  expect(pick.because).toBe('sudoku');
  expect(pick.cat).toBe('logic'); // the same kind of game as the one you play
  await expect(page.locator('.feature.suggest .f-kicker')).toHaveText(/You might like this too|Misschien vind je deze ook leuk/);
  await expect(page.locator('.feature.suggest .f-why')).toContainText('Sudoku');
  await page.locator('.feature.suggest').click();
  await expect(page).toHaveURL(new RegExp('#/' + pick.id + '$'));
  expect(await page.evaluate((id) => !!App.profile.get('suggest').shown[id].opened, pick.id)).toBe(true);
  expect(errors).toEqual([]);
});

test('suggestions follow your thumbs and games players like you liked', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./#/');
  await page.waitForFunction(() => App.shell.suggest);
  const r = await page.evaluate(() => {
    const S = App.shell, top = () => S.suggest.rank().map((x) => x.game.id);
    S.meta.played('sudoku', true); S.meta.played('chess', true);
    App.profile.set('votes', { chess: 1, sudoku: -1 });
    const liked = top().slice(0, 5).map((id) => App.byId[id].cat);
    // a game you gave a thumbs down never comes back as a suggestion
    App.profile.set('votes', { chess: 1, sudoku: -1, checkers: -1 });
    const noDown = !top().includes('checkers');
    // players who liked chess also liked word search: it rises to the top
    const before = top().indexOf('word-search');
    localStorage.setItem('playdeck-cache:related', JSON.stringify({ at: Date.now(), data: { chess: { 'word-search': 1 } } }));
    const after = top().indexOf('word-search');
    return { liked, noDown, before, after };
  });
  expect(r.liked.filter((c) => c === 'board').length).toBeGreaterThanOrEqual(3); // like chess, not like sudoku
  expect(r.noDown).toBe(true);
  expect(r.after).toBe(0);
  expect(r.before).toBeGreaterThan(0);
});

test('a suggestion you liked or disliked becomes a lesson for the next one', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./#/');
  await page.waitForFunction(() => App.shell.suggest);
  const r = await page.evaluate(() => {
    const S = App.shell;
    S.meta.played('chess', true); App.profile.set('votes', { chess: 1 });
    const w0 = S.suggest.stats().weights;
    const a = S.suggest.pick().game.id;
    App.profile.set('votes', { chess: 1, [a]: 1 }); // the suggestion was a hit
    const s1 = S.suggest.stats();
    // a suggestion nobody opened in two weeks counts as a miss
    const l = App.profile.get('suggest');
    l.shown.minesweeper = { at: Date.now() - 15 * 864e5, day: 'x', days: 5, x: [0.2, 0, 0.1], plays: 0 };
    App.profile.set('suggest', l);
    const s2 = S.suggest.stats();
    // changing your mind: the thumbs down replaces the thumbs up
    App.profile.set('votes', { chess: 1, [a]: -1 });
    const s3 = S.suggest.stats();
    return { w0, s1, s2, s3 };
  });
  expect(r.s1.good).toBe(1);
  expect(r.s1.weights).not.toEqual(r.w0); // the mix learned from it
  expect(r.s2.bad).toBe(1);
  expect(r.s3).toMatchObject({ good: 0, bad: 2 });
});

test('Surprise me opens a random solo game with a one-time XP bonus', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/');
  await page.locator('.btn.surprise').click();
  await expect(page.locator('.mode-banner.surprise')).toBeVisible();
  const id = await page.evaluate(() => App.shell.current().game.id);
  expect(await page.evaluate((g) => App.byId[g].surprise, id)).not.toBe(false);
  // never a game that needs other players or devices, never the game you are in
  // the pick on its own, without navigating 300 times (Safari allows about 100 history changes per 10 s)
  const picks = await page.evaluate(() => {
    const seen = new Set();
    for (let i = 0; i < 300; i++) seen.add(App.shell.surprisePick());
    return [...seen];
  });
  expect(picks).not.toContain(id); // never the game you are in
  expect(picks).not.toContain('escape-room');
  expect(picks).not.toContain('draw-guess');
  expect(picks).not.toContain('schwazi');
  expect(picks.length).toBeGreaterThan(10);
  // the bonus counts once
  const xp = await page.evaluate(() => {
    const ev = { game: 'snake', mode: 'solo', win: false, score: 5, hints: 0, options: {} };
    const a = App.progress.record(Object.assign({ surprise: true }, ev)).xp, b = App.progress.record(ev).xp;
    return a - b;
  });
  expect(xp).toBe(20);
  expect(errors).toEqual([]);
});

test('ghost duel: the score timeline travels in the duel code and runs alongside', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/');
  const code = await page.evaluate(() => {
    const ghost = [[0.5, 10], [1, 20], [2, 30], [3, 40], [4, 50], [600, 60]];
    const c = App.duel.encode({ game: 'snake', seed: 42, options: {}, score: 60, win: true, name: 'Anna', avatar: '🦊', ghost });
    const d = App.duel.decode(c);
    return { c, ghost: d.ghost, at: [App.duel.ghostAt(d.ghost, 0), App.duel.ghostAt(d.ghost, 2.5), App.duel.ghostAt(d.ghost, 9999)] };
  });
  expect(code.ghost[0]).toEqual([0.5, 10]);
  expect(code.ghost[code.ghost.length - 1]).toEqual([600, 60]);
  expect(code.at).toEqual([0, 30, 60]);
  // a long round is thinned to at most 24 samples, keeping its end
  const thin = await page.evaluate(() => {
    const tl = Array.from({ length: 500 }, (_, i) => [i / 2, i]);
    return App.duel.decode(App.duel.encode({ game: 'snake', seed: 1, score: 499, win: true, name: 'B', ghost: tl })).ghost;
  });
  expect(thin.length).toBeLessThanOrEqual(24);
  expect(thin[thin.length - 1]).toEqual([249.5, 499]);
  // old codes without a ghost still work
  expect(await page.evaluate(() => App.duel.decode(App.duel.encode({ game: 'snake', seed: 1, score: 3, win: true, name: 'C' })).ghost)).toBeNull();

  await page.goto('./#/duel/' + code.c);
  await page.getByRole('button', { name: /Accept the challenge/ }).click();
  const hud = page.locator('.ghost-hud');
  await expect(hud).toBeVisible();
  await expect(hud).toContainText('Anna');
  // the game's highlighted score item reports the live score
  await page.evaluate(() => App.shell.current().ctx.live(35));
  await page.mouse.click(10, 10);
  await expect(hud).toHaveAttribute('data-state', /ahead|behind|even/);
  expect(await page.evaluate(() => App.shell.current().ctx.liveScore)).toBe(35);
  expect(errors).toEqual([]);
});

test('a highlighted score in the game bar becomes the live score', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./#/');
  const r = await page.evaluate(() => {
    const root = document.createElement('div');
    const ctx = App.makeContext(App.byId.snake, root, { session: { mode: 'solo' }, restart() {}, finish: (o) => o });
    const bar = ctx.bar([{ key: 's', label: 'Score', value: 0, hl: true }, { key: 'l', label: 'Length', value: 3 }]);
    bar.set('l', 9);
    bar.set('s', '1.240');
    bar.set('s', '12/40');
    const live = ctx.liveScore;
    const o = ctx.finish({ win: true, score: 12 });
    ctx._cleanup();
    return { live, ghost: o.ghost };
  });
  expect(r.live).toBe(12);
  expect(r.ghost[r.ghost.length - 1][1]).toBe(12);
  expect(r.ghost.length).toBe(2);
});

test('friends are ranked by today\'s daily result', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./#/');
  const r = await page.evaluate(() => {
    const rows = [
      { name: 'A', friend_code: 'AAAAAA', today: { sudoku: { win: true, score: 300, hints: 0 } } },
      { name: 'B', friend_code: 'BBBBBB', today: { sudoku: { win: true, score: 200, hints: 1 } } },
      { name: 'C', friend_code: 'CCCCCC', today: { sudoku: { win: true, score: 200, hints: 0 } } },
      { name: 'D', friend_code: 'DDDDDD', today: { sudoku: { win: false, score: null, hints: 0 } } },
      { name: 'E', friend_code: 'EEEEEE', today: {} },
    ];
    const f = App.online.rankFriends(rows, App.byId.sudoku);
    const g = App.online.rankFriends([{ name: 'X', today: { snake: { win: true, score: 5 } } }, { name: 'Y', today: { snake: { win: true, score: 9 } } }], App.byId.snake);
    return { order: f.done.map((x) => x.name + x.rank), waiting: f.waiting.map((x) => x.name), total: f.total, max: g.done.map((x) => x.name) };
  });
  expect(r.order).toEqual(['C1', 'B2', 'A3']);
  expect(r.waiting).toEqual(['E']);
  expect(r.total).toBe(5);
  expect(r.max).toEqual(['Y', 'X']);
});
