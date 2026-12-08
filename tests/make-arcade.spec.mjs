import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors, autoLoad } from './helpers.mjs';

// these tests read the games' editors directly: load the game files (lazy loading, js/core/loader.js)
test.beforeEach(({ page }) => autoLoad(page, ['scrap-climb', 'snake', 'sky-hopper', 'brick-breaker']));

/* Make for the arcade games (Scrap Climb, Brick Breaker, Snake, Sky Hopper): a map built in code passes the check once it
   has been beaten, a broken one is refused by the rules, and a shared link plays without errors. */

const GAMES = {
  'scrap-climb': {
    valid: 'blank',
    broken: (d) => { d.p.push(['crate', d.sx, -30, 60, 60, 0]); return d; }, // the robot starts inside a crate
  },
  'brick-breaker': {
    valid: 'blank',
    broken: (d) => { d.rows = ['..###.....', '..#1#.....', '..###.....']; return d; }, // a brick walled in by steel
  },
  snake: {
    valid: 'blank',
    broken: (d) => { d.walls = [d.start[1] * 17 + d.start[0]]; return d; }, // the head on a stone
  },
  'sky-hopper': {
    valid: 'blank',
    broken: (d) => { d.gates[1][2] = 40; return d; }, // a gap too narrow to fly through
  },
};

for (const [id, spec] of Object.entries(GAMES)) {
  test(`${id}: a map of your own is checked, refused when broken, and plays from a link`, async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./');
    const r = await page.evaluate(([id, broken]) => {
      const game = App.byId[id], C = App.creator, s = game.create;
      const data = s.blank();
      const proved = C.check(game, { title: 'Test', data, proof: { hash: C.fingerprint(data), win: true } });
      const unproved = C.check(game, { title: 'Test', data, proof: null });
      const bad = new Function('d', 'return (' + broken + ')(d)')(JSON.parse(JSON.stringify(data)));
      // damaged data from a link or the server never throws
      const junk = [null, 7, {}, { v: 1 }, { v: 1, p: 'x', rows: 3, walls: {}, gates: [[1, 2]] }].map((j) => { try { return s.validate(j).length > 0; } catch (e) { return 'throws: ' + e.message; } });
      return {
        ok: proved.ok,
        items: proved.items.filter((i) => i.state !== 'ok').map((i) => i.id + ': ' + i.msg),
        beaten: unproved.items.find((i) => i.id === 'beaten').state,
        brokenErrors: s.validate(bad),
        junk,
        bytes: JSON.stringify(data).length,
        thumb: typeof s.thumb(data) === 'string' && typeof s.summary(data) === 'string',
        link: C.link(game, { title: 'Test map', data }),
      };
    }, [id, spec.broken.toString()]);
    expect(r.items, id).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.beaten).toBe('todo');
    expect(r.brokenErrors.length, id + ' broken map').toBeGreaterThan(0);
    expect(r.junk).toEqual([true, true, true, true, true]);
    expect(r.bytes).toBeLessThan(16000);
    expect(r.thumb).toBe(true);

    // share with a link and play it: the round starts and runs without errors
    await page.goto(r.link);
    await expect(page.locator('.mk-h1')).toHaveText('Test map');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page).toHaveURL(/#\/play\//);
    await expect(page.locator('canvas').first()).toBeVisible();
    const ov = page.locator('.overlay');
    if (await ov.count()) await ov.first().click();
    else await page.locator('canvas').first().click();
    await page.waitForTimeout(1500);
    expect(errors).toEqual([]);
  });
}

test('scrap-climb: the original course loads into the editor and passes the rules', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/make/scrap-climb');
  await expect(page).toHaveURL(/#\/edit\//);
  await page.getByRole('button', { name: 'Original course' }).click();
  await page.locator('.modal').getByRole('button', { name: 'Replace' }).click();
  await expect(page.locator('.sc-ed-info')).toContainText('Top at 264 m');
  const rules = page.locator('.mk-ci').filter({ has: page.locator('b', { hasText: /^Rules$/ }) });
  await expect(rules).toHaveClass(/ok/);
  // a piece of scrap added from the palette lands on the course
  await page.getByRole('button', { name: 'Crate' }).click();
  await expect(page.locator('.sc-ed-info')).toContainText('41 pieces');
  expect(errors).toEqual([]);
});

test('snake: eating every apple in Test is the proof, and the editor paints stones', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/make/snake');
  await expect(page).toHaveURL(/#\/edit\//);
  const id = page.url().split('#/edit/')[1];
  // paint a stone with a tap on the field
  await page.locator('.sn-ed canvas').click({ position: { x: 20, y: 20 } });
  await expect.poll(() => page.evaluate((id) => App.creator.draft(id).data.walls.length, id)).toBe(1);
  // one apple right in front of the snake (leave the editor first: it saves its own copy when it closes)
  await page.goto('./#/make');
  await page.evaluate((id) => {
    const d = App.creator.draft(id);
    d.data = { v: 1, walls: [], apples: [8 * 17 + 5], start: [2, 8, 0], goal: 'apples', target: 10, wrap: 0, speed: 1 };
    App.creator.saveDraft(d);
  }, id);
  await page.goto('./#/test/' + id);
  await page.locator('.overlay').click();
  await expect(page.locator('.modal h2')).toHaveText('You beat it', { timeout: 8000 });
  expect(await page.evaluate((id) => !!App.creator.proofFor(App.creator.draft(id)), id)).toBe(true);
  expect(errors).toEqual([]);
});
