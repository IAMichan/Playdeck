import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors, autoLoad } from './helpers.mjs';

/* Rule checks for the logic and puzzle games: the official rules as the games implement them (generated binairos,
   sudokus and kakuros are valid and unique, two equal binairo rows are marked as a mistake, a match-3 board always
   starts with a legal swap). */

test.beforeEach(({ page }) => autoLoad(page, ['binairo', 'gem-swap', 'sudoku', 'kakuro']));

test('Binairo: generated puzzles follow the rules and have exactly one solution', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./#/make');
  const r = await page.evaluate(() => {
    const B = App.byId.binairo, out = [];
    for (const n of [4, 6, 8]) for (let seed = 1; seed <= 6; seed++) {
      const { puzzle, solution } = B._steps.generate(n, seed * 131 + n);
      const rows = (g) => App.range(n).map((k) => g.slice(k * n, k * n + n));
      const cols = (g) => App.range(n).map((k) => App.range(n).map((j) => g[j * n + k]));
      const lines = rows(solution).concat(cols(solution));
      const balanced = lines.every((l) => l.filter((x) => x === 1).length === n / 2);
      const noThree = lines.every((l) => l.every((v, j) => j < 2 || v !== l[j - 1] || v !== l[j - 2]));
      const distinct = new Set(rows(solution).map(String)).size === n && new Set(cols(solution).map(String)).size === n;
      const givensOk = puzzle.every((v, i) => v < 0 || v === solution[i]);
      const unique = B.create.solve({ v: 1, n, givens: puzzle }).count === 1;
      if (!(balanced && noThree && distinct && givensOk && unique)) out.push({ n, seed, balanced, noThree, distinct, givensOk, unique });
    }
    return out;
  });
  expect(r).toEqual([]);
});

test('Binairo: two equal full rows are marked as a mistake while playing', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/make');
  // a 6×6 of your own with exactly one solution, and two rows whose givens allow a copy of the first one
  const c = await page.evaluate(() => {
    const s = App.byId.binairo.create, d = s.blank(6);
    let sol = null;
    for (let k = 0; k < 36 && !sol; k++) { const r = s.solve(d); if (r.count === 1) sol = r.solution; else d.givens[r.at[0]] = r.solution[r.at[0]]; }
    if (!sol) return null;
    for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) {
      if (a === b) continue;
      if (App.range(6).every((j) => d.givens[b * 6 + j] < 0 || d.givens[b * 6 + j] === sol[a * 6 + j])) return { data: d, sol, a, b };
    }
    return null;
  });
  expect(c, 'built a binairo with a copyable row').toBeTruthy();
  const link = await page.evaluate((data) => App.creator.link(App.byId.binairo, { title: 'Twins', data }), c.data);
  await page.goto(link);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/#\/play\//);
  const cells = page.locator('.bn button');
  // tap to cycle: empty, open (0), filled (1)
  const put = async (i, v) => { for (let k = 0; k <= v; k++) await cells.nth(i).click(); };
  for (let j = 0; j < 6; j++) {
    if (c.data.givens[c.a * 6 + j] < 0) await put(c.a * 6 + j, c.sol[c.a * 6 + j]);
    if (c.data.givens[c.b * 6 + j] < 0) await put(c.b * 6 + j, c.sol[c.a * 6 + j]);
  }
  // each row alone is fine (balanced, no three in a row), but the two are the same
  for (const row of [c.a, c.b]) for (let j = 0; j < 6; j++) await expect(cells.nth(row * 6 + j)).toHaveClass(/\bbad\b/);
  expect(errors).toEqual([]);
});

test('Gem Swap: a new board never starts without a legal swap, even 5×5 with six kinds', async ({ page }) => {
  test.slow();
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/');
  await page.evaluate(() => {
    const g = App.byId['gem-swap'];
    for (const t of App.tune.items(g)) if (t.key === 'size') App.tune.set(g, t, 'sandbox', 5); else if (t.key === 'cols') App.tune.set(g, t, 'sandbox', t.max);
  });
  await page.goto('./#/gem-swap/sandbox');
  await expect(page.locator('.gs-t')).toHaveCount(25);
  const r = await page.evaluate(async () => {
    /** Is there a swap of two neighbours that makes a row or column of three (a bomb can always be swapped)? */
    const hasMove = () => {
      const N = 5, g = App.range(N).map(() => Array(N).fill(null));
      document.querySelectorAll('.gs-t').forEach((el) => { const m = el.gem; if (m && !el.classList.contains('pop')) g[m.y][m.x] = m; });
      const run = () => {
        for (let y = 0; y < N; y++) for (let x = 0; x + 2 < N; x++) if (g[y][x].c === g[y][x + 1].c && g[y][x].c === g[y][x + 2].c) return true;
        for (let x = 0; x < N; x++) for (let y = 0; y + 2 < N; y++) if (g[y][x].c === g[y + 1][x].c && g[y][x].c === g[y + 2][x].c) return true;
        return false;
      };
      if (run()) return 'starts with a row';
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const X = x + dx, Y = y + dy;
        if (X >= N || Y >= N) continue;
        if (g[y][x].sp === 'b' || g[Y][X].sp === 'b') return true;
        [g[y][x], g[Y][X]] = [g[Y][X], g[y][x]];
        const ok = run();
        [g[y][x], g[Y][X]] = [g[Y][X], g[y][x]];
        if (ok) return true;
      }
      return false;
    };
    const bad = [];
    for (let k = 0; k < 120; k++) {
      const res = hasMove();
      if (res !== true) bad.push([k, res]);
      App.shell.current().ctx.restart();
      await new Promise((ok) => setTimeout(ok, 0));
    }
    return bad;
  });
  expect(r).toEqual([]);
  expect(errors).toEqual([]);
});

test('Sudoku and Kakuro: generated puzzles are valid and have exactly one solution', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./#/make');
  const r = await page.evaluate(() => {
    const out = [];
    const S = App.byId.sudoku;
    for (const [N, target] of [[9, 23], [9, 32], [6, 13]]) for (let seed = 1; seed <= 5; seed++) {
      const { puzzle, solution } = S._steps.generate(target, seed * 977 + target, N);
      const box = N === 9 ? (i) => (((i / 9) | 0) / 3 | 0) * 3 + ((i % 9) / 3 | 0) : (i) => (((i / 6) | 0) / 2 | 0) * 2 + ((i % 6) / 3 | 0);
      const units = [];
      for (let k = 0; k < N; k++) units.push(App.range(N).map((j) => k * N + j), App.range(N).map((j) => j * N + k), App.range(N * N).filter((i) => box(i) === k));
      const valid = units.every((u) => new Set(u.map((i) => solution[i])).size === N);
      const givensOk = puzzle.every((v, i) => !v || v === solution[i]);
      const unique = S.create.solve({ v: 1, n: N, givens: puzzle }).count === 1;
      if (!(valid && givensOk && unique)) out.push({ game: 'sudoku', N, seed, valid, givensOk, unique });
    }
    const K = App.byId.kakuro._kk;
    for (const n of [5, 7, 9]) for (let seed = 1; seed <= 5; seed++) {
      const p = K.make(n, App.makeRng(seed * 31 + n));
      const R = K.runsOf(p.B, p.white);
      R.runs.forEach((ru, k) => { ru.sum = p.runs[k].sum; });
      const runsOk = p.runs.every((ru) => {
        const d = ru.cells.map((i) => p.solution[i]);
        return d.length >= 2 && new Set(d).size === d.length && d.every((x) => x >= 1 && x <= 9) && d.reduce((a, b) => a + b, 0) === ru.sum;
      });
      const unique = K.solve(p.B, p.white, R, 2, 2e6).n === 1;
      if (!(runsOk && unique)) out.push({ game: 'kakuro', n, seed, runsOk, unique });
    }
    return out;
  });
  expect(r).toEqual([]);
});
