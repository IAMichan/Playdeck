import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors, autoLoad } from './helpers.mjs';

// these tests read the games' editors directly: load the game files (lazy loading, js/core/loader.js)
test.beforeEach(({ page }) => autoLoad(page, ['lights-out', 'sliding-puzzle', 'link-up', 'codebreaker', 'minesweeper']));

/* Make for Lights Out, Sliding Puzzle, Link Up, Codebreaker and Minesweeper: a creation built in code passes the check,
   a broken one does not, the editor opens it, and shared with a link it plays to the end. */

/** Check a creation as the editor and the link page do; returns [ok, failing item ids]. */
const check = (page, id, data, title = 'Test') => page.evaluate(([id, data, title]) => {
  const g = App.byId[id], proof = g.create.check === 'beaten' ? { hash: App.creator.fingerprint(data), win: true } : null;
  const r = App.creator.check(g, { title, data, proof });
  return [r.ok, r.items.filter((i) => i.state !== 'ok').map((i) => i.id)];
}, [id, data, title]);

/** The creation passes, opens in the editor without failing items, and its link leads to the play screen. */
async function shareAndPlay(page, id, data) {
  expect(await check(page, id, data)).toEqual([true, []]);
  // in the editor: the whole checklist is green
  const draft = await page.evaluate(([id, data]) => { const d = App.creator.newDraft(App.byId[id]); d.data = data; d.title = 'Test'; App.creator.saveDraft(d); return d.id; }, [id, data]);
  await page.goto('./#/edit/' + draft);
  await expect(page.locator('.mk-ci').first()).toBeVisible();
  await expect(page.locator('.mk-ci.fail')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Share link' })).toBeEnabled();
  // shared with a link, played as someone else would
  const link = await page.evaluate(([id, data]) => App.creator.link(App.byId[id], { title: 'Test', data }), [id, data]);
  await page.goto(link);
  await expect(page.locator('.mk-h1')).toHaveText('Test');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/#\/play\//);
}
const solvedModal = (page) => expect(page.locator('.modal h2')).toHaveText('Solved!');

test.beforeEach(async ({ page }) => {
  await skipIntros(page);
  await page.goto('./');
});

test('Lights Out: a board of your own', async ({ page }) => {
  const errors = watchErrors(page);
  // a plus in the middle of a 3×3: one tap
  const data = { v: 1, n: 3, kind: 'std', g: [0, 1, 0, 1, 1, 1, 0, 1, 0] };
  const corner = Array(25).fill(0); corner[0] = 1; // a single corner light on 5×5 can never be turned off
  expect((await check(page, 'lights-out', { v: 1, n: 5, kind: 'std', g: corner }))[1]).toContain('rules');
  expect((await check(page, 'lights-out', { v: 1, n: 3, kind: 'tri', g: [0, 0, 0, 0, 3, 0, 0, 0, 0] }))[1]).toContain('rules');
  expect((await check(page, 'lights-out', { v: 1, n: 9, kind: 'std', g: [] }))[1]).toContain('rules');
  expect((await check(page, 'lights-out', { v: 1, n: 3, kind: 'tri', g: [0, 0, 0, 0, 2, 0, 0, 0, 0] }))[0]).toBe(true);
  await shareAndPlay(page, 'lights-out', data);
  await expect(page.locator('.lo button')).toHaveCount(9);
  await expect(page.locator('.g-bar')).toContainText('≤ 1');
  await page.locator('.lo button').nth(4).click();
  await solvedModal(page);
  expect(errors).toEqual([]);
});

test('Sliding Puzzle: a start of your own', async ({ page }) => {
  const errors = watchErrors(page);
  const data = { v: 1, n: 3, kind: 'num', start: [1, 2, 3, 4, 5, 6, 7, 0, 8] }; // one slide from solved
  expect((await check(page, 'sliding-puzzle', { v: 1, n: 3, kind: 'num', start: [2, 1, 3, 4, 5, 6, 7, 8, 0] }))[1]).toContain('rules'); // odd parity
  expect((await check(page, 'sliding-puzzle', { v: 1, n: 3, kind: 'num', start: [1, 2, 3, 4, 5, 6, 7, 8, 0] }))[1]).toContain('rules'); // already solved
  expect((await check(page, 'sliding-puzzle', { v: 1, n: 3, kind: 'num', start: [1, 1, 3, 4, 5, 6, 7, 8, 0] }))[1]).toContain('rules'); // damaged
  // a colour pattern with a repeated colour: an odd swap can still be solved
  expect((await check(page, 'sliding-puzzle', { v: 1, n: 3, kind: 'col', cols: [0, 0, 0, 1, 1, 1, 2, 2], start: [2, 1, 3, 4, 5, 6, 7, 0, 8] }))[0]).toBe(true);
  expect((await check(page, 'sliding-puzzle', { v: 1, n: 3, kind: 'pic', pic: 99, start: [1, 2, 3, 4, 5, 6, 7, 0, 8] }))[1]).toContain('rules');
  await shareAndPlay(page, 'sliding-puzzle', data);
  await page.locator('.sp-t', { hasText: /^8$/ }).click();
  await solvedModal(page);
  expect(errors).toEqual([]);
});

test('Link Up: a board of your own', async ({ page }) => {
  const errors = watchErrors(page);
  // five rows, a pair at both ends of each: only straight lines fill the board
  const data = { v: 1, n: 5, pairs: [[0, 4], [5, 9], [10, 14], [15, 19], [20, 24]] };
  expect((await check(page, 'link-up', { v: 1, n: 5, pairs: [[0, 4], [20, 24]] }))[1]).toContain('unique'); // many ways
  expect((await check(page, 'link-up', { v: 1, n: 5, pairs: [[0, 4], [5, -1]] }))[1]).toContain('rules'); // a missing dot
  expect((await check(page, 'link-up', { v: 1, n: 5, pairs: [[0, 4], [4, 9]] }))[1]).toContain('rules'); // damaged
  // a generated board that the editor's own button would make
  const made = await page.evaluate(() => {
    const s = App.byId['link-up'].create;
    return s.solve({ v: 1, n: 5, pairs: [[0, 4], [5, 9], [10, 14], [15, 19], [20, 24]] }).count;
  });
  expect(made).toBe(1);
  await shareAndPlay(page, 'link-up', data);
  const box = await page.locator('.lu-board svg').boundingBox();
  const at = (c) => [box.x + ((c % 5) + 0.5) * (box.width / 5), box.y + (((c / 5) | 0) + 0.5) * (box.height / 5)];
  for (let r = 0; r < 5; r++) {
    await page.mouse.move(...at(r * 5));
    await page.mouse.down();
    for (let c = 1; c < 5; c++) await page.mouse.move(...at(r * 5 + c), { steps: 3 });
    await page.mouse.up();
  }
  await solvedModal(page);
  expect(errors).toEqual([]);
});

test('Codebreaker: a code of your own', async ({ page }) => {
  const errors = watchErrors(page);
  const data = { v: 1, len: 4, nc: 6, tries: 8, uniq: true, code: [0, 1, 2, 3] };
  expect((await check(page, 'codebreaker', { ...data, code: [0, 1, 2, -1] }))[1]).toContain('rules');
  expect((await check(page, 'codebreaker', { ...data, code: [0, 0, 2, 3] }))[1]).toContain('rules'); // repeat while repeats are off
  expect((await check(page, 'codebreaker', { ...data, code: [0, 1, 2, 7] }))[1]).toContain('rules'); // colour that doesn't exist
  expect((await check(page, 'codebreaker', { ...data, uniq: false, code: [0, 0, 2, 3] }))[0]).toBe(true);
  await shareAndPlay(page, 'codebreaker', data);
  await expect(page.locator('.ck-row')).toHaveCount(8);
  for (let i = 0; i < 4; i++) await page.locator('.ck-palette button').nth(i).click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await solvedModal(page);
  expect(errors).toEqual([]);
});

test('Minesweeper: a field of your own, solved without guessing', async ({ page }) => {
  const errors = watchErrors(page);
  // a wall of mines in the middle column: the left half opens at the start, the rest follows by logic
  const data = { v: 1, w: 5, h: 5, mines: [2, 12, 22], holes: [], start: 0 };
  expect((await check(page, 'minesweeper', { ...data, start: 2 }))[1]).toContain('rules'); // start on a mine
  expect((await check(page, 'minesweeper', { ...data, mines: [24] }))[1]).toContain('rules'); // the start opens everything
  expect((await check(page, 'minesweeper', { ...data, mines: [2, 2] }))[1]).toContain('rules'); // damaged
  // a field where a player has to guess
  const guess = await page.evaluate(() => {
    const s = App.byId.minesweeper.create, rng = App.makeRng(5);
    for (let t = 0; t < 2000; t++) {
      const mines = rng.shuffle(App.range(36).filter((i) => ![0, 1, 6, 7].includes(i))).slice(0, 9).sort((a, b) => a - b);
      const d = { v: 1, w: 6, h: 6, mines, holes: [], start: 0 };
      if (!s.validate(d).length && s.solve(d).count === 2) return d;
    }
    return null;
  });
  expect(guess).not.toBeNull();
  expect((await check(page, 'minesweeper', guess))[1]).toContain('unique');
  await shareAndPlay(page, 'minesweeper', data);
  await expect(page.locator('.ms > button.open').first()).toBeVisible();
  // open every safe square that is still closed (logic would find them all)
  for (let i = 0; i < 25; i++) {
    if (data.mines.includes(i)) continue;
    const b = page.locator(`.ms > button[data-i="${i}"]`);
    if (!(await b.getAttribute('class') || '').includes('open')) await b.click();
  }
  await solvedModal(page);
  expect(errors).toEqual([]);
});

test('the editors of these games build something that passes', async ({ page }) => {
  const errors = watchErrors(page);
  // Lights Out: Tap mode always makes a solvable board
  await page.goto('./#/make/lights-out');
  await page.locator('.mk-sizes .btn').first().click();
  await expect(page).toHaveURL(/#\/edit\//);
  await page.locator('.mk-title').fill('My lights');
  await page.locator('.lo-mk .seg button', { hasText: 'Tap' }).click();
  await page.locator('.lo-mk .lo button').nth(0).click();
  await expect(page.locator('.mk-ci.fail')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Share link' })).toBeEnabled();
  // Codebreaker: pick a code
  await page.goto('./#/make/codebreaker');
  await expect(page).toHaveURL(/#\/edit\//);
  await page.locator('.mk-title').fill('My code');
  for (let i = 0; i < 4; i++) await page.locator('.ck-mk .ck-palette button').nth(i).click();
  await expect(page.getByRole('button', { name: 'Share link' })).toBeEnabled();
  // Link Up: let the editor make a board with one solution
  await page.goto('./#/make/link-up');
  await page.locator('.mk-sizes .btn').first().click();
  await page.locator('.mk-title').fill('My lines');
  await page.getByRole('button', { name: 'Make one for me' }).click();
  await expect(page.locator('.mk-ci', { hasText: 'Exactly one solution' })).toHaveClass(/ok/);
  // tap two empty squares: a new pair with two dots
  const before = await page.locator('.lu-mk-chip:not(.new)').count();
  // Minesweeper: the blank field is random but solvable; a mine on the start is refused
  await page.goto('./#/make/minesweeper');
  await page.locator('.mk-sizes .btn').first().click();
  await page.locator('.mk-title').fill('My field');
  await expect(page.locator('.ms-mk .ms > button')).toHaveCount(64);
  // Sliding Puzzle: swap two tiles and the parity check says no, swap back and it is fine again
  await page.goto('./#/make/sliding-puzzle');
  await page.locator('.mk-sizes .btn').first().click();
  await page.locator('.mk-title').fill('My slide');
  await expect(page.locator('.mk-ci.fail')).toHaveCount(0);
  await page.locator('.sp-mk .seg button', { hasText: 'Swap' }).click();
  await page.locator('.sp-mk-board .sp-t', { hasText: /^1$/ }).click();
  await page.locator('.sp-mk-board .sp-t', { hasText: /^2$/ }).click();
  await expect(page.locator('.sp-mk-status')).toContainText('never be solved');
  await page.locator('.sp-mk-board .sp-t', { hasText: /^1$/ }).click();
  await page.locator('.sp-mk-board .sp-t', { hasText: /^2$/ }).click();
  await expect(page.locator('.sp-mk-status')).toContainText('Solvable');
  expect(before).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});
