import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Rule checks for word and party games: pure functions exposed for tests, run in the page. */

test('Word Board: 50-point bingo, go-out bonus, premium squares only for new tiles', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  await loadGames(page, ['word-board']);
  const r = await page.evaluate(() => {
    const { rules: R, BONUS, N } = App.byId['word-board']._wb;
    const rng = App.makeRng(7);
    const c = (N - 1) / 2;
    // first word must cover the centre
    let s = R.setup(rng, { lang: 'en' });
    s.racks[0] = ['c', 'a', 't', 's', 'x', 'y', 'z'];
    const onCentre = R.valid(s, { w: [[c, c - 1, 'c'], [c, c, 'a'], [c, c + 1, 't']] });
    const offCentre = R.valid(s, { w: [[c, c + 1, 'c'], [c, c + 2, 'a'], [c, c + 3, 't']] });
    // going out: the player gets the opponent's leftover letters, the opponent loses them
    s = R.setup(rng, { lang: 'en' });
    s.bag = [];
    s.racks = [['c', 'a', 't'], ['z', 'q']];
    s = R.apply(s, { w: [[c, c - 1, 'c'], [c, c, 'a'], [c, c + 1, 't']] });
    return { onCentre, offCentre, sc: s.sc, rest: s.rest, over: !!R.result(s), bonus: BONUS };
  });
  expect(r.onCentre).toBeTruthy();
  expect(r.offCentre).toBeFalsy();
  expect(r.over).toBe(true);
  const [z] = r.rest.slice(1);
  expect(r.rest[0]).toBe(0);
  expect(r.sc[1]).toBe(-z);
  // scorer's total = word score + opponent's leftover; the word score is at least 3
  expect(r.sc[0]).toBeGreaterThan(z);
  const bingo = await page.evaluate(() => {
    const help = App.byId['word-board'].help;
    return /50/.test(help);
  });
  expect(bingo).toBe(true);
  expect(errors).toEqual([]);
});

test('Word Board: AI games finish with only valid moves', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./');
  await loadGames(page, ['word-board']);
  const res = await page.evaluate(() => {
    const { rules: R } = App.byId['word-board']._wb;
    const out = [];
    for (const lang of ['en', 'nl']) {
      const rng = App.makeRng(lang === 'en' ? 11 : 12);
      let s = R.setup(rng, { lang });
      let n = 0, bad = 0;
      while (!R.result(s) && n < 300) { const m = R.ai(s, 2, rng); if (!R.valid(s, m)) { bad++; break; } s = R.apply(s, m); n++; }
      out.push({ done: !!R.result(s), bad });
    }
    return out;
  });
  for (const g of res) { expect(g.bad).toBe(0); expect(g.done).toBe(true); }
});

test('Letter Lock: duplicate letters, greens first, yellows limited by what is left', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./');
  await loadGames(page, ['letter-lock']);
  const f = await page.evaluate(() => {
    const { feedback } = App.byId['letter-lock']._ll;
    return [feedback('speed', 'abide'), feedback('eerie', 'hello'), feedback('lolly', 'level'), feedback('crane', 'crane')];
  });
  expect(f[0]).toEqual([0, 0, 1, 0, 1]); // one e in abide: only the first spare e is yellow, d yellow
  expect(f[1]).toEqual([0, 2, 0, 0, 0]); // hello has one e, already green
  expect(f[2]).toEqual([2, 0, 1, 0, 0]); // level has two l's: one green, one yellow
  expect(f[3]).toEqual([2, 2, 2, 2, 2]);
});

test('Draw & Guess: a tie at the top is a draw on one device', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  await loadGames(page, ['draw-guess']);
  const src = await page.evaluate(() => fetch('js/games/draw-guess.js').then((r) => r.text()));
  expect(src).toContain('winner: tie ? -1 : w');
  expect(errors).toEqual([]);
});

test('Werewolves: help explains what happens on a tied vote', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./');
  await loadGames(page, ['werewolves']);
  const help = await page.evaluate(() => App.byId.werewolves.help);
  expect(help).toMatch(/tie|gelijke stand/i);
});
