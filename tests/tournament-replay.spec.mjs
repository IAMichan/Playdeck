import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

// Tournaments (js/shell/tournament.js) and replays (js/shell/replay.js), both loaded on demand.

test('a 5-player knockout with byes, finished with results entered by hand', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto('./#/tournament');
  await expect(page.locator('.cup-start')).toBeVisible();
  for (const name of ['Ann', 'Bob', 'Cas', 'Dee']) {
    await page.getByPlaceholder("Guest's name").fill(name);
    await page.getByRole('button', { name: 'Guest', exact: true }).click();
  }
  await expect(page.locator('.pp-list .pf-chip.active')).toHaveCount(5);
  await page.locator('.cup-format[data-format="knockout"]').click();
  await page.locator('.cup-games .party-g[data-game=""]').click(); // in real life
  await page.locator('.cup-start').click();

  // 5 players → a bracket of 8: three byes in the first round, then semi-finals and the final
  await expect(page.locator('.cup-bracket .cup-col')).toHaveCount(3);
  await expect(page.locator('.cup-bracket .cup-col').first().locator('.cup-m')).toHaveCount(4);
  await expect(page.locator('.cup-bracket .cup-p.bye')).toHaveCount(3);
  await expect(page.locator('.cup-progress')).toContainText('0 of 4 matches played');
  // fits a 360 px phone: the bracket scrolls inside its own box, the page does not scroll sideways
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  const playNext = async (last) => {
    await expect(page.locator('.cup-next')).toBeVisible();
    await page.locator('.cup-next .cup-enter').click();
    await expect(page.locator('.modal .cup-draw')).toHaveCount(0); // a knockout match needs a winner
    await page.locator('.modal .cup-win-a').click();
    if (!last) await expect(page.locator('.cup-flash')).toContainText('wins');
  };
  await playNext();
  await playNext();
  await expect(page.locator('.cup-progress')).toContainText('2 of 4 matches played');

  // the tournament survives a reload and shows up on the home screen
  await page.reload();
  await expect(page.locator('.cup-progress')).toContainText('2 of 4 matches played');
  await page.goto('./#/');
  await expect(page.locator('.turn-alert', { hasText: 'Tournament in progress' })).toBeVisible();
  await page.locator('.turn-alert', { hasText: 'Tournament in progress' }).click();
  await expect(page).toHaveURL(/#\/tournament$/);

  await playNext();
  await expect(page.locator('.cup-next')).toContainText('Final');
  await playNext(true);

  await expect(page.locator('.party-champ')).toContainText('is the champion!');
  await expect(page.locator('.podium .pd')).toHaveCount(3);
  await expect(page.locator('.party-board .pb-row')).toHaveCount(5);
  await expect(page.locator('.cup-share')).toBeVisible();
  const champ = await page.locator('.party-champ').textContent();
  await page.reload();
  await expect(page.locator('.party-champ')).toHaveText(champ);
  await page.goto('./#/');
  await expect(page.locator('.turn-alert', { hasText: 'Tournament in progress' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a round robin match played in the app fills in its own result', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/tournament');
  await page.waitForFunction(() => window.App && App.tournament);
  // start from a known tournament (seeding as listed), stored the way the setup screen stores it
  await page.evaluate(() => {
    const t = App.tournament.create({ name: 'Cup', format: 'league', seeding: 'order', game: 'tic-tac-toe', players: ['Ann', 'Bob', 'Cas'].map((name, i) => ({ name, avatar: '🙂', color: App.profile.COLORS[i] })) });
    App.store.set('tournament', t);
  });
  await page.reload();
  await expect(page.locator('.cup-next')).toBeVisible();
  const [a, b] = await page.locator('.cup-next .cup-vs-p b').allTextContents();
  await page.locator('.cup-next .cup-play').click();
  await expect(page.locator('.ttt')).toBeVisible();
  // the first player makes the top row; the second plays the middle row
  for (const i of [0, 3, 1, 4, 2]) await page.locator('.ttt button').nth(i).click();
  await expect(page.locator('.cup-flash')).toContainText(a + ' wins', { timeout: 10000 });
  await expect(page.locator('.cup-table tbody tr').first()).toHaveAttribute('data-player', a);
  await expect(page.locator('.cup-table tbody tr').first().locator('.cup-pts')).toHaveText('3');
  await expect(page.locator(`.cup-table tbody tr[data-player="${b}"] .cup-pts`)).toHaveText('0');
  expect(errors).toEqual([]);
});

test('round robin: schedule and standings math', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/tournament');
  await page.waitForFunction(() => window.App && App.tournament);
  const r = await page.evaluate(() => {
    const TN = App.tournament;
    const make = (names) => TN.create({ format: 'league', seeding: 'order', game: '', players: names.map((name) => ({ name, avatar: '🙂', color: '#3A78C9' })) });
    const idx = (t, n) => t.players.findIndex((p) => p.name === n);
    const play = (t, x, y, sx, sy) => {
      const a = idx(t, x), b = idx(t, y);
      for (let ri = 0; ri < t.rounds.length; ri++) {
        const mi = t.rounds[ri].findIndex((m) => (m.a === a && m.b === b) || (m.a === b && m.b === a));
        if (mi < 0) continue;
        const m = t.rounds[ri][mi], flip = m.a !== a;
        const res = sx === sy ? 'draw' : (sx > sy) !== flip ? 'a' : 'b';
        return TN.record(t, ri, mi, res, flip ? sy : sx, flip ? sx : sy);
      }
      return false;
    };
    const table = (t) => TN.standings(t).map((x) => [x.p.name, x.rank, x.pts, x.w, x.d, x.l, x.diff]);

    // 1. score difference breaks a tie when the tied players drew each other
    const t1 = make(['A', 'B', 'C', 'D']);
    const schedule = t1.rounds.map((rd) => rd.length);
    const pairs = new Set(t1.rounds.flat().map((m) => [m.a, m.b].sort().join('-')));
    play(t1, 'A', 'B', 3, 1); play(t1, 'A', 'C', 2, 0); play(t1, 'D', 'A', 1, 0);
    play(t1, 'B', 'C', 2, 2); play(t1, 'B', 'D', 4, 0);
    const doneBefore = t1.done;
    play(t1, 'C', 'D', 3, 2);

    // 2. head to head beats score difference
    const t2 = make(['A', 'B', 'C', 'D']);
    play(t2, 'A', 'B', 1, 0); play(t2, 'C', 'A', 1, 0); play(t2, 'A', 'D', 1, 0);
    play(t2, 'B', 'C', 9, 0); play(t2, 'B', 'D', 9, 0); play(t2, 'C', 'D', 0, 0);

    // 3. five players: everyone sits out once, all ten pairs play once; three equal players share first place
    const t3 = make(['A', 'B', 'C', 'D', 'E']);
    const sitOut = t3.rounds.map((rd) => 5 - rd.length * 2);
    const pairs3 = new Set(t3.rounds.flat().map((m) => [m.a, m.b].sort().join('-')));
    const t4 = make(['A', 'B', 'C']);
    play(t4, 'A', 'B', 1, 1); play(t4, 'B', 'C', 0, 0); play(t4, 'A', 'C', 2, 2);

    // knockout with 5 players: bracket of 8, byes for seeds 1 to 3
    const ko = TN.create({ format: 'knockout', seeding: 'order', game: '', players: ['A', 'B', 'C', 'D', 'E'].map((name) => ({ name, avatar: '🙂', color: '#000' })) });
    return {
      schedule, pairs: pairs.size, doneBefore, done: t1.done, t1: table(t1), t2: table(t2),
      sitOut, pairs3: pairs3.size, rounds3: t3.rounds.length, t4: table(t4).map((x) => x[1]),
      order: TN.bracketOrder(8), koRounds: ko.rounds.map((rd) => rd.length), koByes: ko.rounds[0].filter((m) => m.r === 'bye').length,
      koFirst: ko.rounds[0].map((m) => [m.a, m.b]), koSemis: ko.rounds[1].map((m) => [m.a, m.b]), koNext: TN.next(ko),
      noDraw: TN.record(ko, 0, 1, 'draw'),
    };
  });
  expect(r.schedule).toEqual([2, 2, 2]);
  expect(r.pairs).toBe(6);
  expect(r.doneBefore).toBe(false);
  expect(r.done).toBe(true);
  // [name, rank, points, won, drawn, lost, score difference]
  expect(r.t1).toEqual([['A', 1, 6, 2, 0, 1, 3], ['B', 2, 4, 1, 1, 1, 2], ['C', 3, 4, 1, 1, 1, -1], ['D', 4, 3, 1, 0, 2, -4]]);
  expect(r.t2).toEqual([['A', 1, 6, 2, 0, 1, 1], ['B', 2, 6, 2, 0, 1, 17], ['C', 3, 4, 1, 1, 1, -8], ['D', 4, 1, 0, 1, 2, -10]]);
  expect(r.rounds3).toBe(5);
  expect(r.sitOut).toEqual([1, 1, 1, 1, 1]);
  expect(r.pairs3).toBe(10);
  expect(r.t4).toEqual([1, 1, 1]);
  expect(r.order).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  expect(r.koRounds).toEqual([4, 2, 1]);
  expect(r.koByes).toBe(3);
  expect(r.koFirst).toEqual([[0, -1], [3, 4], [1, -1], [2, -1]]);
  expect(r.koSemis).toEqual([[0, null], [1, 2]]);
  expect(r.koNext).toEqual({ ri: 0, mi: 1 });
  expect(r.noDraw).toBe(false);
  expect(errors).toEqual([]);
});

test('a Tic-Tac-Toe game against the computer replays from its share link in a fresh browser', async ({ page, browser }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/tic-tac-toe');
  await page.getByRole('button', { name: /Against the computer/ }).click();
  const end = page.locator('.modal-bg');
  for (let k = 0; k < 20 && !(await end.isVisible()); k++) {
    const cell = page.locator('.ttt button:enabled').first();
    await Promise.race([cell.waitFor({ timeout: 6000 }), end.waitFor({ timeout: 6000 })]).catch(() => {});
    if (await end.isVisible()) break;
    await cell.click({ timeout: 2000 }).catch(() => {});
  }
  await expect(end).toBeVisible();
  const board = () => document.querySelectorAll('.ttt button').length ? [...document.querySelectorAll('.ttt button')].map((b) => b.getAttribute('aria-label')) : null;
  const original = await page.evaluate(board);
  expect(original.filter((l) => /cross|circle/.test(l)).length).toBeGreaterThanOrEqual(5);
  const saved = await page.evaluate(() => App.replays.list());
  expect(saved.length).toBe(1);
  const moves = saved[0].m.length;

  await page.locator('.modal').getByRole('button', { name: 'Watch replay' }).click();
  await expect(page).toHaveURL(/#\/replay\/local\//);
  await expect(page.locator('.rp-controls')).toBeVisible();
  await page.locator('.rp-actions').getByRole('button', { name: 'Share' }).click();
  await expect(page.locator('.modal .qr-box svg')).toBeVisible();
  const url = (await page.locator('.modal .rp-link code').textContent()).trim();
  expect(url).toMatch(/#\/replay\/R1\.[A-Za-z0-9_-]+\.[0-9a-z]{4}$/);

  // a fresh browser context: nothing stored, only the link
  const other = await browser.newContext();
  const p2 = await other.newPage();
  const errors2 = watchErrors(p2);
  await skipIntros(p2);
  await p2.goto(url);
  await expect(p2.locator('.rp-controls')).toBeVisible();
  expect(await p2.evaluate(() => App.replays.list().length)).toBe(0);
  await p2.locator('.rp-last').click();
  await expect(p2.locator('.rp-count')).toHaveText(`Move ${moves} of ${moves}`);
  expect(await p2.evaluate(board)).toEqual(original);
  await expect(p2.locator('.rp-msg')).toContainText(/wins!|Draw/);
  await expect(p2.locator('.rp-msg')).not.toContainText('changed');
  // step back and forward, and the scrubber
  await p2.locator('.rp-prev').click();
  await expect(p2.locator('.rp-count')).toHaveText(`Move ${moves - 1} of ${moves}`);
  expect((await p2.evaluate(board)).filter((l) => /cross|circle/.test(l)).length).toBe(moves - 1);
  await p2.locator('.rp-next').click();
  expect(await p2.evaluate(board)).toEqual(original);
  await p2.locator('.rp-first').click();
  await expect(p2.locator('.rp-count')).toHaveText('Start');
  expect((await p2.evaluate(board)).filter((l) => /cross|circle/.test(l)).length).toBe(0);
  await p2.locator('.rp-scrub').fill(String(moves));
  await expect(p2.locator('.rp-count')).toHaveText(`Move ${moves} of ${moves}`);
  // the board is read-only
  expect(await p2.locator('.ttt button:enabled').count()).toBe(0);
  // play runs to the end by itself
  await p2.locator('.rp-first').click();
  await p2.locator('.rp-row').nth(2).getByRole('button', { name: '4×' }).click();
  await p2.locator('.rp-play').click();
  await expect(p2.locator('.rp-count')).toHaveText(`Move ${moves} of ${moves}`, { timeout: 10000 });
  await other.close();
  expect(errors).toEqual([]);
  expect(errors2).toEqual([]);
});

test('an invalid replay link shows a friendly error', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/replay/R1.bm90LWEtcmVhbC1yZXBsYXk.zzzz');
  await expect(page.locator('.rp-error')).toContainText('incomplete or damaged');
  await page.goto('./#/replay/R1.' + 'A'.repeat(7000) + '.0000');
  await expect(page.locator('.rp-error')).toContainText('too long');
  await page.goto('./#/replay/nonsense');
  await expect(page.locator('.rp-error')).toContainText('incomplete or damaged');

  // a correct checksum around bad content is still rejected, and nothing in it runs
  const codes = await page.evaluate(() => {
    const enc = (o) => {
      const p = btoa(unescape(encodeURIComponent(typeof o === 'string' ? o : JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      return 'R1.' + p + '.' + (App.hash('replay:' + p) % 1679616).toString(36).padStart(4, '0');
    };
    return {
      proto: enc('{"g":"tic-tac-toe","s":1,"o":{},"p":[["A",""],["B",""]],"m":[{"__proto__":{"x":1}}]}'),
      noGame: enc({ g: 'no-such-game', s: 1, o: {}, p: [['A', ''], ['B', '']], m: [0] }),
      illegal: enc({ g: 'tic-tac-toe', s: 1, o: {}, p: [['A', ''], ['B', '']], m: [4, 4] }),
      markup: enc({ g: 'tic-tac-toe', s: 1, o: {}, p: [['<svg onload=pwned=1>', ''], ['B', '']], m: [4] }),
      notBoard: enc({ g: 'sudoku', s: 1, o: {}, p: [['A', ''], ['B', '']], m: [0] }),
    };
  });
  await page.goto('./#/replay/' + codes.proto);
  await expect(page.locator('.rp-error')).toContainText('incomplete or damaged');
  await page.goto('./#/replay/' + codes.noGame);
  await expect(page.locator('.rp-error')).toContainText('incomplete or damaged');
  await page.goto('./#/replay/' + codes.notBoard);
  await expect(page.locator('.rp-error')).toContainText("doesn't hold a replay of a board game");
  await page.goto('./#/replay/' + codes.illegal);
  await expect(page.locator('.rp-error')).toContainText("doesn't fit this version");
  // a name with markup is shown as text
  await page.goto('./#/replay/' + codes.markup);
  await expect(page.locator('.tb-players')).toContainText('<svg onload=pwned=1>');
  expect(await page.evaluate(() => window.pwned)).toBeUndefined();
  await page.goto('./#/replay/' + codes.illegal);
  await page.locator('.rp-error').getByRole('button', { name: 'Saved replays' }).click();
  await expect(page).toHaveURL(/#\/replay$/);
  await expect(page.locator('.page-wrap .placeholder')).toContainText('watch it again here');
  expect(errors).toEqual([]);
});
