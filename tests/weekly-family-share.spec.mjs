import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

test('weekly tasks: the same three for everyone, progress counts and gives bonus XP', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  const r = await page.evaluate(() => {
    const PR = App.progress;
    const qs = PR.weeklyQuests(new Date('2026-12-09T12:00:00'));
    const same = JSON.stringify(qs) === JSON.stringify(PR.weeklyQuests(new Date('2026-12-13T20:00:00')));
    const other = JSON.stringify(qs) !== JSON.stringify(PR.weeklyQuests(new Date('2026-12-16T12:00:00')));
    // play enough rounds of every kind to finish this week's tasks
    const now = PR.weeklyQuests();
    const xp0 = PR.stats().xp;
    let doneSeen = 0, allSeen = false;
    const games = App.games.map((g) => g.id);
    for (let i = 0; i < 40; i++) {
      for (const q of now) {
        const game = q.game || (q.cat ? App.games.find((g) => g.cat === q.cat).id : games[i % games.length]);
        const mode = { daily: 'daily', levels: 'level', together: 'local', duel: 'duel' }[q.kind] || 'solo';
        const p = PR.record({ game, mode, win: true, score: 1, hints: 0, options: q.kind === 'hard' ? { level: 'hard' } : {}, duelResult: 1 });
        doneSeen += p.week.done.length;
        if (p.week.all) allSeen = true;
      }
    }
    const st = PR.weekState();
    return { n: qs.length, kinds: new Set(qs.map((q) => q.kind)).size, same, other, doneSeen, allSeen, allDone: st.allDone, gained: PR.stats().xp - xp0, weeksDone: PR.stats().weeksDone, ach: !!PR.unlocked().week1 };
  });
  expect(r.n).toBe(3);
  expect(r.kinds).toBe(3);
  expect(r.same).toBe(true);
  expect(r.other).toBe(true);
  expect(r.doneSeen).toBe(3);
  expect(r.allSeen).toBe(true);
  expect(r.allDone).toBe(true);
  expect(r.weeksDone).toBe(1);
  expect(r.ach).toBe(true);

  await page.goto('./#/daily');
  await expect(page.locator('.week-card .wk-q')).toHaveCount(3);
  await expect(page.locator('.week-card.all')).toBeVisible();
  await page.goto('./#/');
  await expect(page.locator('.ps-week')).toBeVisible();
  expect(errors).toEqual([]);
});

test('family leaderboard ranks every profile on the device', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  await page.evaluate(() => {
    const P = App.profile;
    const a = P.active();
    const b = P.add('Sanne'), c = P.add('Bram');
    P.setActive(b.id); for (let i = 0; i < 5; i++) App.progress.record({ game: 'sudoku', mode: 'solo', win: true });
    P.setActive(c.id); App.progress.record({ game: 'sudoku', mode: 'solo', win: false });
    P.setActive(a.id);
  });
  await page.goto('./#/profile/groups');
  const rows = page.locator('.fam .fam-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('Sanne');
  await rows.filter({ hasText: 'Bram' }).click();
  await expect(page.locator('.pf-head h1')).toHaveText('Bram');
  // switching keeps you on the groups tab, and the header lets you switch back in one tap
  await expect(page.locator('.fam .fam-row.me')).toContainText('Bram');
  await page.locator('.pf-switch .pf-chip', { hasText: 'Sanne' }).click();
  await expect(page.locator('.pf-head h1')).toHaveText('Sanne');
  expect(errors).toEqual([]);
});

test('a result can be shared as an image', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  const size = await page.evaluate(async () => {
    const blob = await App.shareCard.render({ game: App.byId.sudoku, kicker: 'Daily challenge #7', title: 'Sudoku', big: '3:12', sub: '0 hints', grid: ['🟧⬛⬛🟦⬛', '🟧🟧🟧🟧🟧'] });
    const blob2 = await App.shareCard.render({ kicker: 'Daily', title: 'Today', big: '3 of 9', lines: [['🟩 Sudoku', '3:12'], ['⬜ Binairo', '']] });
    const bmp = await createImageBitmap(blob);
    return { type: blob.type, w: bmp.width, h: bmp.height, ok2: blob2.size > 1000 };
  });
  expect(size).toEqual({ type: 'image/png', w: 1080, h: 1350, ok2: true });
  // without file sharing the image is shown in a dialog
  await page.evaluate(() => { navigator.canShare = () => false; App.shareCard.share({ game: App.byId.sudoku, kicker: 'x', title: 'Sudoku', big: '1:00' }); });
  await expect(page.locator('.share-card-img')).toBeVisible();
  expect(errors).toEqual([]);
});
