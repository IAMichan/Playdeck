import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Tower Stack, Sequence and Reflex: the new levels, variants and their rules. The page clock is faked where timing
   matters, so a sliding block, a flashing pad or a waiting light is exactly where the test expects it. */

const setOpt = (page, id, k, v) => page.evaluate(([id, k, v]) => App.store.set(App.profile.key('g:' + id + ':set:' + k), v), [id, k, v]);
const unlock = (page, id, upto) => page.evaluate(([id, upto]) => { const d = {}; for (let i = 1; i <= upto; i++) d[i] = 1; App.profile.set('lv:' + id, d); }, [id, upto]);
const closeModals = (page) => page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
const grade = (page, id, n, res) => page.evaluate(([id, n, res]) => { App.profile.set('lv:' + id, {}); return App.levels.grade(App.byId[id], n, res).stars; }, [id, n, res]);

test.describe('Tower Stack', () => {
  test('has 36 levels in four worlds with goals and star rules', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./');
    await loadGames(page, ['tower-stack']);
    const info = await page.evaluate(() => {
      const g = App.byId['tower-stack'];
      return { count: g.levels.count, worlds: g.levels.worlds.length, l1: g.levels.get(1), l19: g.levels.get(19).options, l11: g.levels.get(11).options };
    });
    expect(info.count).toBe(36);
    expect(info.worlds).toBe(4);
    expect(info.l1.options).toMatchObject({ goal: 'h', target: 6, var: 'classic' });
    expect(info.l19).toMatchObject({ goal: 'g', var: 'power' });
    expect(info.l11.base).toBeLessThan(200); // a narrow base
    // height goal: stars by perfects (3★ with 40 %, 2★ with 20 %)
    expect(await grade(page, 'tower-stack', 1, { win: true, score: 6, data: { perfects: 3, height: 6 } })).toBe(3);
    expect(await grade(page, 'tower-stack', 1, { win: true, score: 6, data: { perfects: 2, height: 6 } })).toBe(2);
    expect(await grade(page, 'tower-stack', 1, { win: true, score: 6, data: { perfects: 0, height: 6 } })).toBe(1);
    expect(await grade(page, 'tower-stack', 1, { win: false, score: 3, data: { perfects: 3, height: 3 } })).toBe(0);
    // perfects goal: stars by how few floors it took
    expect(await grade(page, 'tower-stack', 4, { win: true, score: 4, data: { perfects: 2, height: 4 } })).toBe(3);
    expect(await grade(page, 'tower-stack', 4, { win: true, score: 9, data: { perfects: 2, height: 9 } })).toBe(1);
    expect(errors).toEqual([]);
  });

  test('level 1: well-timed drops reach the goal and the level finishes itself', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.clock.install();
    await page.goto('./#/tower-stack/level/1');
    await closeModals(page);
    await expect(page.locator('.g-bar')).toContainText('0/6');
    await page.locator('.ts-wrap').dispatchEvent('pointerdown');
    // every block starts at the edge of its swing, 108.8 px from the base (8 % of the field past the side), and slides
    // at 150 + 6.5 px/s per layer
    for (let n = 1; n <= 6; n++) {
      await page.clock.runFor(Math.round((108.8 / (150 + 6.5 * n)) * 1000));
      await page.keyboard.press('Space');
    }
    await expect(page.locator('.g-bar')).toContainText('6/6');
    await page.clock.runFor(1500);
    await expect(page.locator('.modal-bg')).toContainText(/tower is 6 blocks|toren is 6 blokken/);
    expect(errors).toEqual([]);
  });

  test('a level ends without a win when the tower is missed', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./#/tower-stack/level/1');
    await closeModals(page);
    await page.locator('.ts-wrap').dispatchEvent('pointerdown');
    const modal = page.locator('.modal-bg');
    for (let i = 0; i < 40 && !(await modal.count()); i++) await page.keyboard.press('Space');
    await expect(modal).toContainText(/You got to|Je kwam tot/, { timeout: 5000 });
    expect(errors).toEqual([]);
  });

  test('Power blocks: a separate variant with points, not offered in the daily challenge', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./');
    await setOpt(page, 'tower-stack', 'var', 'power');
    await page.goto('./#/tower-stack');
    await expect(page.locator('.stage .choice')).toHaveCount(2);
    await expect(page.locator('.g-bar .stat').first()).toContainText(/Points|Punten/);
    await page.locator('.ts-wrap').dispatchEvent('pointerdown');
    await page.waitForTimeout(600);
    // the daily challenge keeps the classic game, whatever the player picked
    await page.evaluate(() => { const g = App.byId['tower-stack']; App.shell.mount(g, document.getElementById('app'), { mode: 'daily', date: App.today(), seed: App.dailySeed(g.id), options: App.progress.dailyOptions(g) }); });
    await expect(page.locator('.stage canvas')).toBeVisible();
    await expect(page.locator('.stage .choice')).toHaveCount(0);
    await expect(page.locator('.g-bar .stat').first()).toContainText(/Height|Hoogte/);
    expect(errors).toEqual([]);
  });
});

test.describe('Sequence', () => {
  test('60 levels; the last world brings eight buttons, fresh and mirrored sequences', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./');
    await loadGames(page, ['sequence']);
    const lv = await page.evaluate(() => { const g = App.byId.sequence; return { count: g.levels.count, worlds: g.levels.worlds.length, l50: g.levels.get(50).options, l51: g.levels.get(51).options, l52: g.levels.get(52).options, l53: g.levels.get(53).options }; });
    expect(lv.count).toBe(60);
    expect(lv.worlds).toBe(6);
    expect(lv.l50.tw).toBeUndefined(); // the old levels stay as they were
    expect(lv.l51).toMatchObject({ pads: 8 });
    expect(lv.l52).toMatchObject({ tw: 'fresh' });
    expect(lv.l53).toMatchObject({ tw: 'mirror' });
    expect(await grade(page, 'sequence', 51, { win: true, score: 6, data: { misses: 0 } })).toBe(3);
    expect(await grade(page, 'sequence', 51, { win: true, score: 6, data: { misses: 1 } })).toBe(2);
    await unlock(page, 'sequence', 50);
    await page.goto('./#/sequence/level/51');
    await expect(page.locator('.sq.eight .sq-pad')).toHaveCount(8);
    expect(errors).toEqual([]);
  });

  for (const right of [true, false]) {
    test(`Mirror: the pad on the other side of the row is ${right ? 'right' : 'wrong'}`, async ({ page }) => {
      const errors = watchErrors(page);
      await skipIntros(page);
      await page.clock.install();
      await page.goto('./');
      await setOpt(page, 'sequence', 'var', 'mirror');
      await page.goto('./#/sequence');
      await closeModals(page);
      await page.locator('.sq-hub').click();
      await page.clock.runFor(700); // the first light is on
      const lit = await page.evaluate(() => [...document.querySelectorAll('.sq-pad')].findIndex((p) => p.classList.contains('lit')));
      expect(lit).toBeGreaterThanOrEqual(0);
      await page.clock.runFor(1000); // your turn
      await expect(page.locator('.sq.sq-in')).toHaveCount(1);
      const mirrored = [1, 0, 3, 2][lit];
      await page.locator('.sq-pad').nth(right ? mirrored : lit).dispatchEvent('pointerdown');
      if (right) await expect(page.locator('.sq-hub')).toContainText('✓');
      else await expect(page.locator('.sq-pad.wrong')).toHaveCount(1);
      expect(errors).toEqual([]);
    });
  }

  test('Second chance: one mistake shows the same sequence again', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.clock.install();
    await page.goto('./');
    await setOpt(page, 'sequence', 'var', 'spare');
    await page.goto('./#/sequence');
    await closeModals(page);
    await expect(page.locator('.g-bar')).toContainText('●●');
    await page.locator('.sq-hub').click();
    await page.clock.runFor(700);
    const lit = await page.evaluate(() => [...document.querySelectorAll('.sq-pad')].findIndex((p) => p.classList.contains('lit')));
    await page.clock.runFor(1000);
    await page.locator('.sq-pad').nth((lit + 1) % 4).dispatchEvent('pointerdown');
    await expect(page.locator('.sq-hub')).toContainText('×');
    await expect(page.locator('.g-bar')).toContainText('●');
    await page.clock.runFor(1600);
    await expect(page.locator('.modal-bg')).toHaveCount(0); // not over yet
    expect(errors).toEqual([]);
  });
});

test.describe('Reflex', () => {
  test('60 levels; the last world has stop signs and multiple targets', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./');
    await loadGames(page, ['reflex']);
    const lv = await page.evaluate(() => { const g = App.byId.reflex; return { count: g.levels.count, worlds: g.levels.worlds.length, l50: g.levels.get(50).options, l51: g.levels.get(51).options, l52: g.levels.get(52).options }; });
    expect(lv.count).toBe(60);
    expect(lv.worlds).toBe(6);
    expect(lv.l50.var).not.toBe('nogo');
    expect(lv.l51.var).toBe('nogo');
    expect(lv.l52.var).toBe('multi');
    // lower is better: under the target is a pass, 40 and 80 ms under give more stars
    const t = lv.l51.target;
    expect(await grade(page, 'reflex', 51, { win: true, score: t })).toBe(1);
    expect(await grade(page, 'reflex', 51, { win: true, score: t - 80 })).toBe(3);
    expect(await grade(page, 'reflex', 51, { win: false, score: t + 10 })).toBe(0);
    expect(errors).toEqual([]);
  });

  test('Stop signs: hold back and it passes, tap and it counts as too early', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.clock.install();
    await page.goto('./');
    await setOpt(page, 'reflex', 'var', 'nogo');
    await loadGames(page, ['reflex']);
    const panel = page.locator('.rf');
    let heldDone = false, tapDone = false;
    // fixed seeds, so the rounds are the same every run; a next seed when a game ends before both cases came up
    for (let seed = 1; seed <= 8 && !(heldDone && tapDone); seed++) {
      await page.evaluate((seed) => { document.querySelectorAll('.modal-bg').forEach((m) => m.remove()); App.shell.mount(App.byId.reflex, document.getElementById('app'), { mode: 'solo', seed }); }, seed);
      let needTap = true;
      for (let round = 0; round < 20 && !(heldDone && tapDone); round++) {
        if (needTap) await panel.dispatchEvent('pointerdown'); // start or next round
        needTap = true;
        let cls = '';
        for (let k = 0; k < 80; k++) { await page.clock.runFor(100); cls = await panel.getAttribute('class'); if (/\b(go|stop)\b/.test(cls)) break; }
        if (/\bgo\b/.test(cls)) { await panel.dispatchEvent('pointerdown'); continue; }
        if (!/\bstop\b/.test(cls)) break; // the game is over
        if (!heldDone) {
          await page.clock.runFor(1200);
          await expect(panel).toContainText(/Held back|Ingehouden/);
          heldDone = true;
          await page.clock.runFor(900); // the next round starts by itself
          needTap = false;
          continue;
        }
        await panel.dispatchEvent('pointerdown');
        await expect(panel).toContainText(/That was a stop sign|Dat was een stopbord/);
        tapDone = true;
      }
    }
    expect(heldDone && tapDone).toBe(true);
    expect(errors).toEqual([]);
  });

  test('Multi targets: every green light must be tapped, a dark one is a miss', async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.clock.install();
    await page.goto('./');
    await setOpt(page, 'reflex', 'var', 'multi');
    await page.goto('./#/reflex');
    await closeModals(page);
    const panel = page.locator('.rf');
    await panel.dispatchEvent('pointerdown');
    for (let k = 0; k < 120 && !(await page.locator('.rf.go').count()); k++) await page.clock.runFor(100);
    const on = await page.evaluate(() => [...document.querySelectorAll('.rf-cell')].map((c, i) => (c.classList.contains('on') ? i : -1)).filter((i) => i >= 0));
    expect(on.length).toBeGreaterThanOrEqual(2);
    // one hit is not enough
    await page.locator('.rf-cell').nth(on[0]).dispatchEvent('pointerdown', { bubbles: true });
    await expect(page.locator('.rf-cell.hit')).toHaveCount(1);
    await expect(page.locator('.rf.go')).toHaveCount(1);
    for (const i of on.slice(1)) await page.locator('.rf-cell').nth(i).dispatchEvent('pointerdown', { bubbles: true });
    await expect(page.locator('.rf.res h3')).toContainText('ms');
    // next round: a dark light is a miss
    await panel.dispatchEvent('pointerdown');
    for (let k = 0; k < 120 && !(await page.locator('.rf.go').count()); k++) await page.clock.runFor(100);
    const off = await page.evaluate(() => [...document.querySelectorAll('.rf-cell')].findIndex((c) => !c.classList.contains('on')));
    await page.locator('.rf-cell').nth(off).dispatchEvent('pointerdown', { bubbles: true });
    await expect(panel).toContainText(/Miss|Mis/);
    expect(errors).toEqual([]);
  });
});
