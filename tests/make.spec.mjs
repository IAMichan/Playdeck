import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors } from './helpers.mjs';

/* Make: every game with an editor starts one without errors, and a Murderdoku case goes the whole way:
   build → check (exactly one solution) → test → share with a link → play it. The gallery itself needs the server. */

const creatorGames = (page) => page.evaluate(() => App.creator.games().map((g) => ({ id: g.id })));

test('every game with an editor opens it, and its blank creation is checked without errors', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/make');
  const games = await creatorGames(page);
  expect(games.length).toBeGreaterThan(0);
  for (const g of games) {
    await page.goto('./#/make/' + g.id); // the app loads the game file itself (lazy loading)
    await page.waitForFunction((id) => App.loaded(App.byId[id]), g.id);
    if (await page.evaluate((id) => (App.byId[id].create.sizes || []).length, g.id)) await page.locator('.mk-sizes .btn').first().click();
    await expect(page).toHaveURL(/#\/edit\//);
    await expect(page.locator('.mk-stage')).not.toBeEmpty();
    await expect(page.locator('.mk-check li').first()).toBeVisible();
    await expect(page.locator('.mk-stage .placeholder')).toHaveCount(0);
    // the contract: blank → validate gives a list, thumb and summary don't throw
    const ok = await page.evaluate((id) => {
      const s = App.byId[id].create, d = s.blank(s.sizes ? s.sizes[0][0] : undefined);
      return Array.isArray(s.validate(d)) && (!s.thumb || typeof s.thumb(d) === 'string') && (!s.summary || typeof s.summary(d) === 'string');
    }, g.id);
    expect(ok, g.id).toBe(true);
  }
  expect(errors).toEqual([]);
});

/** Place every person of the case on its square (play screen). */
async function solveCase(page, sol) {
  for (let p = 0; p < sol.length; p++) {
    await page.locator('.md-roster .md-p').nth(p).click();
    await page.locator('.md-board .md-cell').nth(sol[p]).click();
  }
}

test('a Murderdoku case of your own: check, test, share and play', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/make/murderdoku');
  await page.locator('.mk-sizes .btn').first().click();
  await expect(page).toHaveURL(/#\/edit\//);
  const id = page.url().split('#/edit/')[1];

  // fill the draft with a generated case (rooms, furniture and people), but without its clues
  const sol = await page.evaluate((id) => {
    const pz = App.murderdoku.generate('easy', App.makeRng(7));
    const d = App.creator.draft(id);
    d.data = { v: 1, N: pz.N, reg: pz.reg, rooms: pz.rooms, furn: pz.furn, names: pz.names, sol: pz.sol, clues: [], story: { title: '', text: '' } };
    App.creator.saveDraft(d);
    return pz.sol;
  }, id);
  await page.reload();
  const unique = page.locator('.mk-ci', { hasText: 'Exactly one solution' });
  await expect(unique).toHaveClass(/fail/);
  await expect(page.locator('.mk-ci').filter({ has: page.locator('b', { hasText: /^Rules$/ }) })).toHaveClass(/ok/);

  // a clue that is not true is caught by the rules
  await page.evaluate((id) => {
    const d = App.creator.draft(id), wrong = d.data.reg[d.data.sol[0]] === 0 ? 1 : 0;
    d.data.clues = [{ t: 'room', p: 0, k: wrong }];
    App.creator.saveDraft(d);
  }, id);
  await page.reload();
  await expect(page.locator('.mk-ci').filter({ has: page.locator('b', { hasText: /^Rules$/ }) })).toContainText('Clue 1 does not match');
  await page.evaluate((id) => { const d = App.creator.draft(id); d.data.clues = []; App.creator.saveDraft(d); }, id);
  await page.reload();
  await page.locator('.mk-title').fill('The case of the test');

  // let Playdeck fill in the clues: now there is exactly one solution
  await page.getByRole('button', { name: 'Clues', exact: true }).click();
  await page.getByRole('button', { name: 'Fill in' }).click();
  await expect(unique).toHaveClass(/ok/);
  await page.getByRole('button', { name: 'Remove unneeded' }).click();
  await expect(unique).toHaveClass(/ok/);
  await expect(page.getByRole('button', { name: 'Share link' })).toBeEnabled();

  // test it yourself
  await page.getByRole('button', { name: 'Test', exact: true }).click();
  await expect(page).toHaveURL(/#\/test\//);
  await solveCase(page, sol);
  await expect(page.locator('.modal h2')).toHaveText('You beat it');
  await page.locator('.modal').getByRole('button', { name: 'Editor' }).click();
  await expect(page).toHaveURL(/#\/edit\//);

  // share with a link and play it as someone else would
  const link = await page.evaluate((id) => { const d = App.creator.draft(id); return App.creator.link(App.byId[d.game], d); }, id);
  await page.goto(link);
  await expect(page.locator('.mk-h1')).toHaveText('The case of the test');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/#\/play\//);
  await solveCase(page, sol);
  await expect(page.locator('.modal h2')).toHaveText('Solved!');

  // a damaged link is refused
  await page.goto(link.slice(0, -3) + 'zzz');
  await expect(page.locator('.placeholder')).toContainText('invalid or damaged');
  expect(errors).toEqual([]);
});

test('bad language in a name is refused', async ({ page }) => {
  await page.goto('./');
  const r = await page.evaluate(() => [App.creator.rude('De zaak van de kanker'), App.creator.rude('F*ck'), App.creator.rude('Sh1t happens'), App.creator.rude('Sussex manor'), App.creator.rude('De zaak van de parels')]);
  expect(r).toEqual([true, false, true, false, false]);
});
