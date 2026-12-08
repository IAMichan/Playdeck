import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors, autoLoad } from './helpers.mjs';

// these tests read the games' editors directly: load the game files (lazy loading, js/core/loader.js)
test.beforeEach(({ page }) => autoLoad(page, ['sudoku', 'kakuro', 'binairo', 'nonogram']));

/* Make for the logic puzzles (sudoku, kakuro, binairo, nonogram): a creation built in code passes the check,
   a broken or ambiguous one fails (and the editor marks where), and a shared link plays to the end. */

/** Build a valid creation per game in the page, with its solution (cell → value) for playing it. */
const build = {
  // a 6×6 solution; givens are removed while there is still exactly one solution
  sudoku: () => {
    const s = App.byId.sudoku.create, sol = [1, 2, 3, 4, 5, 6, 4, 5, 6, 1, 2, 3, 2, 3, 1, 5, 6, 4, 5, 6, 4, 2, 3, 1, 3, 1, 2, 6, 4, 5, 6, 4, 5, 3, 1, 2];
    const givens = sol.slice(), rng = App.makeRng(5);
    for (const i of rng.shuffle(sol.map((_, i) => i))) { const v = givens[i]; givens[i] = 0; if (s.validate({ v: 1, n: 6, givens }).length || s.solve({ v: 1, n: 6, givens }).count !== 1) givens[i] = v; }
    return { data: { v: 1, n: 6, givens }, sol };
  },
  // from an empty 6×6: add a given where two solutions differ, until there is one
  binairo: () => {
    const s = App.byId.binairo.create, d = s.blank(6);
    for (let k = 0; k < 36; k++) { const r = s.solve(d); if (r.count === 1) return { data: d, sol: r.solution }; d.givens[r.at[0]] = r.solution[r.at[0]]; }
    return null;
  },
  // the heart from the built-in pictures
  nonogram: () => {
    const cells = '.#.#.|#####|#####|.###.|..#..'.replace(/\|/g, '').split('').map((c) => (c === '#' ? 1 : 0));
    return { data: { v: 1, n: 5, cells, name: 'Heart' }, sol: cells };
  },
  // a generated 5×5 kakuro
  kakuro: () => {
    const p = App.byId.kakuro._kk.make(5, App.makeRng(3));
    return { data: { v: 1, n: 5, white: p.white, sol: p.solution }, sol: p.solution };
  },
};
/** A creation that breaks a rule, and one with more than one solution. */
const broken = {
  // two 1s in the top row; and one given less than a minimal puzzle
  sudoku: (d) => [Object.assign({}, d, { givens: d.givens.map((x, i) => (i < 2 ? 1 : x)) }), Object.assign({}, d, { givens: d.givens.map((x, i) => (i === d.givens.findIndex(Boolean) ? 0 : x)) })],
  binairo: (d) => [Object.assign({}, d, { givens: [0, 0, 0].concat(Array(33).fill(-1)) }), App.byId.binairo.create.blank(6)],
  nonogram: (d) => [Object.assign({}, d, { cells: d.cells.map(() => 0) }), Object.assign({}, d, { cells: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1] })],
  kakuro: (d) => {
    // two squares of a 2×2 block traded so every sum stays: find a block whose cross swap keeps the runs valid
    const B = d.n + 1, w = d.white, s = d.sol, kk = App.byId.kakuro;
    let amb = null;
    for (let i = B + 1; i < B * B - B - 1 && !amb; i++) if (w[i] && w[i + 1] && w[i + B] && w[i + B + 1]) {
      for (let dl = -8; dl <= 8 && !amb; dl++) {
        if (!dl) continue;
        const t = s.slice(); t[i] += dl; t[i + 1] -= dl; t[i + B] -= dl; t[i + B + 1] += dl;
        const c = Object.assign({}, d, { sol: t });
        if ([i, i + 1, i + B, i + B + 1].every((k) => t[k] >= 1 && t[k] <= 9) && !kk.create.validate(c).length && kk.create.solve(c).count === 2) amb = c;
      }
    }
    return [Object.assign({}, d, { sol: d.sol.map((x, i) => (i === d.white.indexOf(1) ? 0 : x)) }), amb || Object.assign({}, d, { sol: d.sol.map(() => 0) })];
  },
};
const AMB = { sudoku: '.sd-mk-amb', binairo: '.bn-mk-amb', nonogram: '.ng-mk-amb', kakuro: '.kk-mk-amb' };

/** Play a creation on the play screen with its solution. */
async function play(page, game, data, sol) {
  if (game === 'sudoku') {
    for (let i = 0; i < sol.length; i++) if (!data.givens[i]) { await page.locator('.sd > div').nth(i).click(); await page.keyboard.press(String(sol[i])); }
  } else if (game === 'binairo') {
    for (let i = 0; i < sol.length; i++) if (data.givens[i] < 0) for (let k = 0; k <= sol[i]; k++) await page.locator('.bn button').nth(i).click();
  } else if (game === 'nonogram') {
    for (let i = 0; i < sol.length; i++) if (sol[i]) await page.locator('.ng .cl').nth(i).click();
  } else if (game === 'kakuro') {
    for (let i = 0; i < sol.length; i++) if (data.white[i]) { await page.locator('.kakuro > div').nth(i).click(); await page.keyboard.press(String(sol[i])); }
  }
}

for (const game of ['sudoku', 'binairo', 'nonogram', 'kakuro']) {
  test(`${game}: a creation of your own is checked, marked in the editor, shared and played`, async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./#/make');
    const c = await page.evaluate(build[game]);
    expect(c, 'built a creation').toBeTruthy();
    const bad = await page.evaluate(broken[game], c.data);

    // the check: valid passes; a broken rule and more than one solution both fail
    const res = await page.evaluate(([id, data, bad]) => {
      const g = App.byId[id], C = App.creator;
      const fails = bad.map((d) => C.check(g, { title: 'Test', data: d }));
      return {
        ok: C.check(g, { title: 'Test', data }).ok,
        bad: fails.map((r) => ({ ok: r.ok, rules: r.items.find((i) => i.id === 'rules').state, unique: r.items.find((i) => i.id === 'unique').state })),
        damaged: [null, {}, { n: 99 }, Object.assign({}, data, { v: 1, n: data.n, givens: 'x', cells: 'x', white: [1], sol: null })].map((d) => g.create.validate(d).length > 0),
        thumb: typeof g.create.thumb(data) === 'string' && typeof g.create.summary(data) === 'string',
      };
    }, [game, c.data, bad]);
    expect(res.ok).toBe(true);
    expect(res.bad[0]).toMatchObject({ ok: false, rules: 'fail' });
    expect(res.bad[1]).toMatchObject({ ok: false });
    expect(res.damaged).toEqual([true, true, true, true]);
    expect(res.thumb).toBe(true);

    // the editor marks where an ambiguous one can go more than one way
    if (game !== 'kakuro' || res.bad[1].unique === 'fail') {
      const id = await page.evaluate(([id, data]) => App.creator.remix(App.byId[id], data, 'Two ways').id, [game, bad[1]]);
      await page.goto('./#/edit/' + id);
      await expect(page.locator('.mk-ci', { hasText: 'Exactly one solution' })).toHaveClass(/fail/);
      await expect(page.locator(AMB[game]).first()).toBeVisible();
    }

    // share with a link and play it to the end
    const link = await page.evaluate(([id, data]) => App.creator.link(App.byId[id], { title: 'Test puzzle', data }), [game, c.data]);
    await page.goto(link);
    await expect(page.locator('.mk-h1')).toHaveText('Test puzzle');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page).toHaveURL(/#\/play\//);
    await play(page, game, c.data, c.sol);
    await expect(page.locator('.modal h2')).toHaveText('Solved!');
    expect(errors).toEqual([]);
  });
}

test('sudoku editor: givens by tapping, and "Add a given" makes it unique', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/make/sudoku');
  await page.locator('.mk-sizes .btn', { hasText: '6×6' }).click();
  await expect(page).toHaveURL(/#\/edit\//);
  // enter one row by tapping and the number pad
  for (const [i, v] of [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 4], [7, 5], [8, 6]]) {
    await page.locator('.sd-mk-board > div').nth(i).click();
    await page.locator('.sd-mk-pad button', { hasText: String(v) }).click();
  }
  const unique = page.locator('.mk-ci', { hasText: 'Exactly one solution' });
  await expect(unique).toHaveClass(/fail/);
  for (let k = 0; k < 30 && !/\bok\b/.test((await unique.getAttribute('class')) || ''); k++) {
    await page.getByRole('button', { name: 'Add a given' }).click();
    await page.waitForTimeout(450);
  }
  await expect(unique).toHaveClass(/ok/);
  await page.getByRole('button', { name: 'Remove extra' }).click();
  await expect(unique).toHaveClass(/ok/);
  expect(errors).toEqual([]);
});

test('kakuro editor: draw the layout, fill digits and the sums follow', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/make/kakuro');
  await page.locator('.mk-sizes .btn').first().click();
  await expect(page).toHaveURL(/#\/edit\//);
  await page.getByRole('button', { name: 'Layout', exact: true }).click();
  const rules = page.locator('.mk-ci').filter({ has: page.locator('b', { hasText: /^Rules$/ }) });
  await expect(rules).toContainText('Put a digit in every white square');
  await page.getByRole('button', { name: 'Fill digits' }).first().click();
  await expect(rules).toHaveClass(/ok/);
  await expect(page.locator('.kk-mk-board .kakuro-clue b').first()).toHaveText(/^\d+$/);
  expect(errors).toEqual([]);
});
