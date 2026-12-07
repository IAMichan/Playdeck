import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* Kakuro: generated puzzles are unique, generation is quick and deterministic, and solving via the number pad finishes.
   Letter Lock: per-letter feedback (including duplicates), word validation, winning, both languages. */

async function open(page, lang) {
  if (lang) await page.addInitScript((l) => localStorage.setItem('playdeck:lang', JSON.stringify(l)), lang);
  await skipIntros(page);
  await page.goto('./');
  await page.waitForFunction(() => window.App && App.byId && App.byId.kakuro && App.byId['letter-lock']);
}


/** Opens a game as today's daily puzzle, also on days it is not in the daily selection. */
async function openDaily(page, id) {
  await page.goto('./');
  await page.evaluate((id) => {
    const g = App.byId[id];
    App.shell.mount(g, document.getElementById('app'), { mode: 'daily', date: App.today(), seed: App.dailySeed(id), options: App.progress.dailyOptions(g) });
  }, id);
}

test.describe('Kakuro', () => {
  test('generated puzzles have exactly one solution and are generated quickly', async ({ page }) => {
    await open(page);
    const res = await page.evaluate(() => {
      const { make, solve, runsOf } = App.byId.kakuro._kk;
      const out = [];
      for (const n of [5, 7, 9]) for (let s = 1; s <= 8; s++) {
        const seed = s * 104729 + n;
        const t = performance.now();
        const p = make(n, App.makeRng(seed));
        const ms = performance.now() - t;
        const again = make(n, App.makeRng(seed));
        const R = runsOf(p.B, p.white);
        R.runs.forEach((r, k) => { r.sum = p.runs[k].sum; });
        const check = solve(p.B, p.white, R, 2, 5e6);
        const sumsOk = p.runs.every((r) => r.cells.reduce((a, i) => a + p.solution[i], 0) === r.sum && new Set(r.cells.map((i) => p.solution[i])).size === r.cells.length && r.cells.length >= 2);
        out.push({ n, seed, ms, unique: check.n, sameAsSolution: check.sols[0].every((v, i) => !p.white[i] || v === p.solution[i]), deterministic: JSON.stringify(again) === JSON.stringify(p), sumsOk, whites: p.white.filter(Boolean).length });
      }
      return out;
    });
    for (const r of res) {
      expect(r.unique, `n=${r.n} seed=${r.seed}`).toBe(1);
      expect(r.sameAsSolution).toBe(true);
      expect(r.deterministic).toBe(true);
      expect(r.sumsOk).toBe(true);
      expect(r.whites).toBeGreaterThanOrEqual(Math.round(r.n * r.n * 0.3));
    }
    const max = Math.max(...res.map((r) => r.ms));
    expect(max, 'slowest generation in ms').toBeLessThan(1000);
    const avg9 = res.filter((r) => r.n === 9).reduce((a, r) => a + r.ms, 0) / 8;
    expect(avg9, 'average 9×9 generation in ms').toBeLessThan(300);
  });

  test('solving the daily puzzle with the number pad finishes the game', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await openDaily(page, 'kakuro');
    await expect(page.locator('.kakuro')).toBeVisible();
    const sol = await page.evaluate(() => {
      const game = App.byId.kakuro, o = App.progress.dailyOptions(game);
      const p = game._kk.make(o.n || { easy: 5, normal: 7, hard: 9 }[o.level || 'normal'], App.makeRng(App.dailySeed('kakuro')));
      return p.solution;
    });
    const cells = page.locator('.kakuro > div');
    expect(await cells.count()).toBe(sol.length);
    const whites = sol.map((v, i) => [i, v]).filter(([, v]) => v);
    // a wrong digit counts as a mistake
    await cells.nth(whites[0][0]).click();
    await page.locator('.pad button', { hasText: String((whites[0][1] % 9) + 1) }).click();
    await expect(page.locator('.g-bar .stat', { hasText: 'Mistakes' }).locator('b')).toHaveText('1');
    // fill in the solution: tap a cell, then the pad (first few), the rest with the keyboard
    for (const [k, [i, v]] of whites.entries()) {
      await cells.nth(i).click();
      if (k < 6) await page.locator('.pad button', { hasText: String(v) }).click();
      else await page.keyboard.press(String(v));
    }
    await expect(page.locator('.modal', { hasText: 'Kakuro solved' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('a level and the hard grid fit at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await open(page);
    for (const route of ['#/kakuro/level/1', '#/kakuro']) {
      await page.goto('./' + route);
      await expect(page.locator('.kakuro')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    }
    // the hard level (9×9 grid + clue row and column)
    await page.evaluate(() => App.store.set(App.profile.key('g:kakuro:set:level'), 'hard'));
    await page.goto('./#/');
    await page.goto('./#/kakuro');
    await expect(page.locator('.kakuro')).toBeVisible();
    expect(await page.locator('.kakuro > div').count()).toBe(100);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/kakuro-360.png', fullPage: true });
  });
});

test.describe('Letter Lock', () => {
  test('feedback handles duplicate letters', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => {
      const f = App.byId['letter-lock']._ll.feedback;
      return { a: f('paper', 'apple'), b: f('eerie', 'crane'), c: f('speed', 'abide'), d: f('llama', 'hello'), e: f('apple', 'apple'), f: f('geese', 'eagle') };
    });
    expect(r.a).toEqual([1, 1, 2, 1, 0]);
    expect(r.b).toEqual([0, 0, 1, 0, 2]);
    expect(r.c).toEqual([0, 0, 1, 0, 1]); // one e in abide: only the first unplaced e gets a ring
    expect(r.d).toEqual([1, 1, 0, 0, 0]);
    expect(r.e).toEqual([2, 2, 2, 2, 2]);
    expect(r.f).toEqual([1, 1, 0, 0, 2]);
  });

  test('lists are clean in both languages', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => {
      const { lists } = App.byId['letter-lock']._ll;
      return ['en', 'nl'].map((l) => { const L = lists(l); return { l, answers: L.answers.length, valid: L.valid.size, bad: [...L.valid].filter((w) => !/^[a-z]{5}$/.test(w)), missing: L.answers.filter((w) => !L.valid.has(w)) }; });
    });
    for (const x of r) {
      expect(x.bad, x.l).toEqual([]);
      expect(x.missing, x.l).toEqual([]);
      expect(x.answers, x.l).toBeGreaterThanOrEqual(500);
      expect(x.valid, x.l).toBeGreaterThanOrEqual(x.l === 'nl' ? 2600 : 3500);
    }
  });

  test('raw lists have no duplicates and answers and extras do not overlap', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => {
      const { WORDS } = App.byId['letter-lock']._ll;
      return Object.entries(WORDS).map(([l, w]) => {
        const a = w.answers.split(' '), e = w.extra.split(' '), all = a.concat(e);
        return { l, dupes: all.filter((x, i) => all.indexOf(x) !== i), five: all.every((x) => /^[a-z]{5}$/.test(x)) };
      });
    });
    expect(r.map((x) => x.l).sort()).toEqual(['en', 'nl']);
    for (const x of r) {
      expect(x.dupes, x.l).toEqual([]);
      expect(x.five, x.l).toBe(true);
    }
  });

  test('proofread lists accept real words and refuse the removed ones', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => {
      const { lists } = App.byId['letter-lock']._ll;
      const has = (l, ws) => ws.split(' ').filter((w) => lists(l).valid.has(w));
      return {
        nlOk: has('nl', 'laten vloot boten loopt sliep grote kocht zesde'),
        nlGone: has('nl', 'fotos alpen anden scene crepe'),
        enGone: has('en', 'wanna kinda dafts mecca jello'),
        nlAnswerGone: lists('nl').answers.filter((w) => ['alpen', 'opium', 'slaaf', 'moord'].includes(w)),
      };
    });
    expect(r.nlOk).toEqual('laten vloot boten loopt sliep grote kocht zesde'.split(' '));
    expect(r.nlGone).toEqual([]);
    expect(r.enGone).toEqual([]);
    expect(r.nlAnswerGone).toEqual([]);
  });

  for (const lang of ['en', 'nl']) {
    test(`invalid words are rejected and the right word wins (${lang})`, async ({ page }) => {
      const errors = watchErrors(page);
      await page.setViewportSize({ width: 360, height: 780 });
      await open(page, lang);
      await openDaily(page, 'letter-lock');
      await expect(page.locator('.letter-lock-plate')).toBeVisible();
      const { answer, other } = await page.evaluate((l) => {
        const L = App.byId['letter-lock']._ll.lists(l);
        const answer = App.makeRng(App.dailySeed('letter-lock')).pick(L.answers);
        return { answer, other: L.answers.find((w) => w !== answer && w[0] !== answer[0]) };
      }, lang);
      // nonsense is rejected and does not use up a try
      await page.keyboard.type('qzxqz');
      await page.keyboard.press('Enter');
      await expect(page.locator('.letter-lock-msg')).toHaveText(lang === 'en' ? 'Not in the word list' : 'Staat niet in de woordenlijst');
      for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace');
      // too short
      await page.keyboard.type('ab');
      await page.keyboard.press('Enter');
      await expect(page.locator('.letter-lock-msg')).toHaveText(lang === 'en' ? 'Five letters needed' : 'Er zijn vijf letters nodig');
      await page.keyboard.press('Backspace'); await page.keyboard.press('Backspace');
      // a valid wrong word via the on-screen keyboard
      for (const c of other) await page.locator('.letter-lock-kb button', { hasText: new RegExp('^' + c + '$', 'i') }).click();
      await page.locator('.letter-lock-kb button.wide').first().click();
      await expect(page.locator('.letter-lock-row').first().locator('.letter-lock-dial.letter-lock-set, .letter-lock-dial.letter-lock-near, .letter-lock-dial.letter-lock-off')).toHaveCount(5);
      await expect(page.locator('.letter-lock-kb button.letter-lock-off, .letter-lock-kb button.letter-lock-near, .letter-lock-kb button.letter-lock-set').first()).toBeVisible();
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/letter-lock-360-${lang}.png`, fullPage: true });
      // then the answer with the physical keyboard
      await page.keyboard.type(answer);
      await page.keyboard.press('Enter');
      await expect(page.locator('.modal', { hasText: answer.toUpperCase() })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      expect(errors).toEqual([]);
    });
  }

  test('strict mode demands that pins stay in place', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => {
      const { strictError, feedback } = App.byId['letter-lock']._ll;
      const tries = [{ word: 'crane', fb: feedback('crane', 'crate') }];
      return [strictError('trace', tries), strictError('crate', tries), strictError('craft', tries)];
    });
    expect(r[0]).not.toBe('');
    expect(r[1]).toBe('');
    expect(r[2]).not.toBe('');
  });
});
