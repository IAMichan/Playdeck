import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Snack Tycoon (js/games/snack-tycoon.js): the pure rules (a seed keeps its season, upgrades change the outcome, the
   career and the level goals) and the game itself: a career you stop and continue, upgrades bought between seasons,
   and a level from start to end. */
const ID = 'snack-tycoon';

async function boot(page) {
  await skipIntros(page);
  await page.addInitScript(() => localStorage.setItem('playdeck:sound', 'false'));
  await page.goto('./');
  await loadGames(page, [ID]);
}
const closeModals = (page) => page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
const sty = (page, expr) => page.evaluate(`(() => { const S = document.querySelector('.sty').parentElement.sty; return ${expr}; })()`);

test('rules: the same seed gives the same season, and the new days with a choice come after the weather', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => {
    const S = App.snackTycoon;
    const a = S.season(App.makeRng(2026), 20, 0.3), b = S.season(App.makeRng(2026), 20, 0.3);
    const none = S.season(App.makeRng(2026), 20, 0); // no news: no days with a choice either
    let specials = 0, rivals = 0;
    for (let seed = 1; seed <= 40; seed++) { const x = S.season(App.makeRng(seed), 20, 0.3); specials += x.filter((d) => d.sp).length; rivals += x.some((d) => d.sp === 'rival') ? 1 : 0; }
    // a fixed strategy on the season without the days with a choice: the same cash as before they existed
    const sched = a.map((d) => Object.assign({}, d, { sp: null }));
    const s = { day: 1, cash: 150, rep: 1, staff: 0, stands: [1, 0, 0, 0], price: [1, 1, 1, 1], ad: false, best: 0 };
    for (let d = 1; d <= 20; d++) { if (d === 4) s.stands[1] = 1; S.playDay(s, sched, S.DIFF.normal, { demand: 1, cap: 1 }); }
    return {
      same: JSON.stringify(a) === JSON.stringify(b),
      days: a.map((d) => d.w[0] + (d.ev ? ':' + d.ev : '')).join(' '),
      noise: a[5].noise, evp: a[5].evp,
      specials, rivals, noSpecials: none.filter((d) => d.sp).length,
      cash: s.cash, rep: s.rep,
    };
  });
  expect(r.same).toBe(true);
  // the season of seed 2026 as it was before careers, levels and the days with a choice were added
  expect(r.days).toBe('s s s:festival s:craze s:roadworks s s:craze s r r:craze r r s h h h h:craze c c c h h');
  expect(r.noise).toEqual([0.97, 1.11, 1.04, 1.03]);
  expect(r.evp).toBe(2);
  expect([r.cash, r.rep]).toEqual([2026, 0.64]);
  expect(r.specials).toBeGreaterThan(20);
  expect(r.rivals).toBeGreaterThan(10);
  expect(r.noSpecials).toBe(0);
});

test('rules: upgrades, the rival, the inspector and the supplier deal change the outcome', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => {
    const S = App.snackTycoon, k = { demand: 1, cap: 1 };
    const sched = S.season(App.makeRng(7), 20, 0).map((d) => Object.assign({}, d, { sp: null }));
    const mk = () => ({ day: 1, cash: 500, rep: 1, staff: 1, stands: [3, 2, 0, 0], price: [1, 1, 1, 1], ad: false, best: 0 });
    const run = (up, f) => { const s = mk(); for (let d = 1; d <= 20; d++) { if (f) f(s, d); S.playDay(s, sched, S.DIFF.normal, k, S.effects(up)); } return s; };
    const base = run({}), recipes = run({ rec: 3 }), bigger = run({ cap: 5 }), supplier = run({ supp: 4 });
    // marketing: ads every day bring more and cost less
    const adsOn = (s) => { s.ad = true; };
    const ads = run({}, adsOn), adsMkt = run({ mkt: 3 }, adsOn);
    // loyalty card: a pricey price costs reputation, with the card it drops slower
    const pricey = (s) => { s.price = [2, 2, 2, 2]; };
    const rep0 = run({}, pricey).rep, rep4 = run({ loyal: 4 }, pricey).rep;
    // one day with a special
    const day = (sp, set) => { const s = mk(); Object.assign(s, set || {}); const sc = sched.map((d) => Object.assign({}, d, { sp })); return [S.playDay(s, sc, S.DIFF.normal, k), s]; };
    const [plain] = day(null), [rival] = day('rival'), [rivalCheap] = day('rival', { price: [0, 1, 1, 1] }), [plainCheap] = day(null, { price: [0, 1, 1, 1] });
    const [dirty, sd] = day('inspect'), [clean, sc] = day('inspect', { clean: true });
    const [deal, sdeal] = day('deal', { takeDeal: true });
    return {
      base: base.cash, recipes: recipes.cash, bigger: bigger.cash, supplier: supplier.cash, ads: ads.cash, adsMkt: adsMkt.cash, rep0, rep4,
      rivalLem: rival.lines[0].demand, plainLem: plain.lines[0].demand, rivalCheap: rivalCheap.lines[0].demand, plainCheap: plainCheap.lines[0].demand,
      fine: dirty.fine, dirtyRep: sd.rep, cleanFine: clean.fine, cleanRep: sc.rep, cleanCap: clean.lines[0].cap, plainCap: plain.lines[0].cap,
      fee: deal.fee, dealCogs: deal.cogs, plainCogs: plain.cogs, dealLeft: sdeal.deal,
      maxed: S.effects({ rec: 99 }).demand, tiers: S.UPGRADES.map((u) => u.cost.length),
    };
  });
  expect(r.recipes).toBeGreaterThan(r.base);
  expect(r.bigger).toBeGreaterThan(r.base);
  expect(r.supplier).toBeGreaterThan(r.base);
  expect(r.adsMkt).toBeGreaterThan(r.ads);
  expect(r.rep4).toBeGreaterThan(r.rep0);
  expect(r.rivalLem).toBeLessThan(r.plainLem); // the rival takes customers from the busiest snack (3 lemonade stands)
  expect(r.rivalCheap / r.plainCheap).toBeGreaterThan(r.rivalLem / r.plainLem); // cheap keeps more of them
  expect(r.fine).toBe(25 * 5);
  expect(r.cleanFine).toBe(0);
  expect(r.cleanRep).toBeGreaterThan(r.dirtyRep);
  expect(r.cleanCap).toBeLessThan(r.plainCap);
  expect(r.fee).toBeGreaterThan(0);
  expect(r.dealCogs).toBeLessThan(r.plainCogs);
  expect(r.dealLeft).toBe(4);
  expect(r.maxed).toBeCloseTo(1.4); // tiers stop at the last one
  r.tiers.forEach((t) => { expect(t).toBeGreaterThanOrEqual(3); expect(t).toBeLessThanOrEqual(5); });
});

test('rules: career stars, upgrades, unlocked snacks and the level goals', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => {
    const S = App.snackTycoon, C = S.career.fresh();
    const out = [];
    out.push(S.career.buy(C, 'rec')); // no stars yet
    const first = S.career.start(C, App.makeRng(1));
    const e1 = S.career.end(C, 6100, false);
    out.push(S.career.buy(C, 'rec'), S.career.buy(C, 'mkt'), S.career.buy(C, 'rec'));
    const lv1 = S.level(1), lv9 = S.level(9), lv23 = S.level(23);
    return {
      out, first: { np: first.np, days: first.days, cash: first.s.cash }, e1, season: C.season, stars: C.stars, up: C.up, cur: C.cur,
      products: [1, 2, 3, 4, 8].map(S.career.products), broke: S.career.stars(9000, 4000, true),
      levels: S.LEVELS.length, lv1: { only: lv1.only, np: lv1.np, days: lv1.days },
      win1: S.levelWin(lv1, { cash: 520, broke: false }), lose1: S.levelWin(lv1, { cash: 480, broke: false }), broke1: S.levelWin(lv1, { cash: 900, broke: true }),
      win9: S.levelWin(lv9, { cash: 10, stands: 6, broke: false }), lose9: S.levelWin(lv9, { cash: 9000, stands: 5, broke: false }),
      lv23np: lv23.np, stars1: [480, 700, 900].map((c) => S.levelStars(lv1, c)),
      same: [5, 5].map((n) => JSON.stringify([App.byId['snack-tycoon'].levels.get(n).options, App.byId['snack-tycoon'].levels.get(n).goal])),
    };
  });
  expect(r.out).toEqual([false, true, true, false]); // 6 ★: recipes (2), marketing (3), then recipes tier 2 (4) is too expensive
  expect(r.first).toEqual({ np: 4, days: 20, cash: 150 });
  expect(r.e1).toEqual({ season: 1, stars: 3 + 3, goal: 4000, win: true });
  expect(r.season).toBe(2);
  expect(r.stars).toBe(1);
  expect(r.up).toEqual({ rec: 1, mkt: 1 });
  expect(r.cur).toBeNull();
  expect(r.products).toEqual([4, 5, 5, 6, 6]);
  expect(r.broke).toBe(0);
  expect(r.levels).toBe(30);
  expect(r.lv1).toEqual({ only: [0], np: 4, days: 8 });
  expect([r.win1, r.lose1, r.broke1, r.win9, r.lose9]).toEqual([true, false, false, true, false]);
  expect(r.lv23np).toBe(6);
  expect(r.stars1).toEqual([1, 2, 3]);
  expect(r.same[0]).toBe(r.same[1]);
});

test('career: start a season, stop, continue later, earn stars and buy an upgrade', async ({ page }) => {
  const errors = watchErrors(page);
  await boot(page);
  await page.evaluate(() => App.store.set(App.profile.key('g:snack-tycoon:set:mode'), 'career'));
  await page.goto('./#/' + ID);
  await closeModals(page);

  // the office: season 1, every upgrade with its tiers, the locked snacks
  await expect(page.locator('.sty-banner').first()).toContainText('Career · season 1');
  await expect(page.locator('.sty-upg')).toHaveCount(5);
  await expect(page.locator('.sty-upg').first().getByRole('img')).toHaveAttribute('aria-label', 'Level 0 of 5');
  await expect(page.locator('.sty-prod.locked')).toHaveCount(2);
  await page.getByRole('button', { name: 'Start season 1 →' }).click();

  // the season: four snacks, open two days
  await expect(page.locator('.sty-shop')).toHaveCount(4);
  await expect(page.locator('.sty-banner')).toContainText('Career · season 1');
  await page.keyboard.press('o');
  await page.keyboard.press('o');
  await expect(page.locator('.g-bar [data-key="day"] b')).toHaveText('3/20');
  const cash = await sty(page, 'S.G.s.cash');

  // stop and come back later: the same day and cash
  await page.goto('./');
  await page.goto('./#/' + ID);
  await closeModals(page);
  await expect(page.locator('.g-bar [data-key="day"] b')).toHaveText('3/20');
  expect(await sty(page, 'S.G.s.cash')).toBe(cash);
  expect(await page.evaluate(() => App.records('snack-tycoon').get('career').cur.s.day)).toBe(3);

  // the last day with €9,000: season over, 4 + 3 stars
  await sty(page, '(S.G.s.day = 20, S.G.s.cash = 9000, S.openDay())');
  await expect(page.locator('.modal')).toContainText('Season 1', { timeout: 8000 });
  const c = await page.evaluate(() => App.records('snack-tycoon').get('career'));
  expect(c.season).toBe(2);
  expect(c.cur).toBeNull();
  expect(c.stars).toBeGreaterThanOrEqual(7);

  // back in the office: season 2 with smoothies, and an upgrade
  await page.goto('./');
  await page.goto('./#/' + ID);
  await closeModals(page);
  await expect(page.locator('.sty-banner').first()).toContainText('Career · season 2');
  await expect(page.locator('.sty-prod.locked')).toHaveCount(1);
  const rec = page.locator('.sty-upg').first();
  await rec.getByRole('button', { name: /Upgrade · 2 ★/ }).click();
  await expect(rec.getByRole('img')).toHaveAttribute('aria-label', 'Level 1 of 5');
  const after = await page.evaluate(() => App.records('snack-tycoon').get('career'));
  expect(after.up.rec).toBe(1);
  expect(after.stars).toBe(c.stars - 2);

  // season 2 has five snacks and the upgrade is in play
  await page.getByRole('button', { name: 'Start season 2 →' }).click();
  await expect(page.locator('.sty-shop')).toHaveCount(5);
  expect(await page.evaluate(() => App.records('snack-tycoon').get('career').cur.np)).toBe(5);
  expect(errors).toEqual([]);
});

test('levels: level 1 has its own goal, only lemonade, and passes with enough cash', async ({ page }) => {
  const errors = watchErrors(page);
  await boot(page);
  await page.goto('./#/' + ID + '/level/1');
  await closeModals(page);
  await expect(page.locator('.mode-banner.level')).toContainText('Earn €500 with only lemonade');
  await expect(page.locator('.sty-shop')).toHaveCount(1);
  await expect(page.locator('.g-bar [data-key="day"] b')).toHaveText('1/8');
  await page.keyboard.press('o');
  await expect(page.locator('.g-bar [data-key="day"] b')).toHaveText('2/8');
  await sty(page, '(S.G.s.day = 8, S.G.s.cash = 1000, S.openDay())');
  await expect(page.locator('.modal')).toContainText('Level 1 passed', { timeout: 8000 });
  expect(await page.evaluate(() => App.levels.starsOf('snack-tycoon', 1))).toBe(3);
  expect(await page.evaluate(() => App.levels.unlocked(App.byId['snack-tycoon']))).toBe(2);

  // a level that is not passed
  await page.goto('./#/' + ID + '/level/2');
  await closeModals(page);
  await expect(page.locator('.sty-shop')).toHaveCount(2);
  await sty(page, '(S.G.s.day = 10, S.G.s.cash = 200, S.openDay())');
  await expect(page.locator('.modal')).toContainText('Level 2 not passed', { timeout: 8000 });
  expect(errors).toEqual([]);
});

test('a normal season still has the four snacks, the difficulty and a choice on special days', async ({ page }) => {
  const errors = watchErrors(page);
  await boot(page);
  await page.goto('./#/' + ID);
  await closeModals(page);
  await expect(page.locator('.sty-shop')).toHaveCount(4);
  await expect(page.locator('.sty-banner')).toHaveCount(0);
  // make today an inspector's day and check the choice
  await sty(page, '(S.G.sched[0].sp = "inspect", S.render())');
  await expect(page.locator('.sty-sp')).toContainText('The health inspector comes today');
  await page.locator('.sty-sp .toggle').click();
  expect(await sty(page, 'S.G.s.clean')).toBe(true);
  await page.keyboard.press('o');
  await expect(page.locator('.sty-report')).toContainText('The inspector was impressed.');

  // from the season to the career and back
  await page.getByRole('button', { name: 'Go to your career' }).click();
  await expect(page.locator('.sty-banner').first()).toContainText('Career · season 1');
  await page.getByRole('button', { name: 'Play a single season' }).click();
  await expect(page.locator('.sty-shop')).toHaveCount(4);
  await expect(page.locator('.g-bar [data-key="day"] b')).toHaveText('2/20'); // the season you left is still there
  expect(errors).toEqual([]);
});
