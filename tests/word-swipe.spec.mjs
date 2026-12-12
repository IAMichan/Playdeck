import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* Word Swipe: a puzzle in English, Dutch and German, solved by swiping the first word across the wheel and typing the
   rest; an extra word, a wrong word, a hint and the end screen. Plus the generator: every grid word is made from the
   wheel letters and is in the dictionary, in every language and size. */
const W = () => document.querySelector('.wsw').wsw;

for (const lang of ['en', 'nl', 'de']) {
  test(`Word Swipe in ${lang}: swipe, type, extra word, hint and finish`, async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto(`./?lang=${lang}#/word-swipe`);
    await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
    await expect(page.locator('.wsw-wheel .wsw-l')).toHaveCount(6);
    const words = await page.evaluate(`(${W})().words()`);
    const letters = await page.evaluate(`(${W})().letters()`);
    expect(words.length).toBeGreaterThanOrEqual(5);
    for (const w of words) expect(w.split('').every((c) => letters.includes(c))).toBe(true);

    // swipe the first word: from letter to letter with the mouse held down
    const first = words[0], used = new Set(), btns = page.locator('.wsw-wheel .wsw-l');
    const centre = async (i) => { const b = await btns.nth(i).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    for (let k = 0; k < first.length; k++) {
      const i = letters.findIndex((c, j) => c === first[k] && !used.has(j)); used.add(i);
      const [x, y] = await centre(i);
      if (k === 0) { await page.mouse.move(x, y); await page.mouse.down(); } else await page.mouse.move(x, y, { steps: 6 });
    }
    await page.mouse.up();
    await expect.poll(() => page.evaluate(`(${W})().found.size`)).toBe(1);
    await expect(page.locator('.wsw-cell.on')).toHaveCount(first.length);

    // a wrong word does nothing; an extra word (when there is one) is counted
    await page.keyboard.type(letters.join('').slice(0, 3));
    await page.keyboard.press('Enter');
    const extra = await page.evaluate(`(() => { const w = (${W})(); return [...w.valid].find((x) => !w.words().includes(x)) || null; })()`);
    if (extra) {
      // the three letters above may already have made an extra word
      const [before, had] = await page.evaluate(`(() => { const w = (${W})(); return [w.extras.size, w.extras.has('${extra}')]; })()`);
      await page.keyboard.type(extra); await page.keyboard.press('Enter');
      await expect.poll(() => page.evaluate(`(${W})().extras.size`)).toBe(before + (had ? 0 : 1));
    }

    // a hint shows a letter, then type the other words
    await page.evaluate(() => App.view.hint());
    await expect(page.locator('.wsw-cell.hint, .wsw-cell.on')).not.toHaveCount(first.length);
    const rest = words.slice(1);
    for (const w of rest) { await page.keyboard.type(w); await page.keyboard.press('Enter'); }
    await expect(page.locator('.modal')).toBeVisible({ timeout: 8000 });
    expect(await page.evaluate(`(${W})().found.size`)).toBe(words.length);
    expect(errors).toEqual([]);
  });
}

test('Word Swipe generator: words fit the letters and come from the dictionary, in every language and size', async ({ page }) => {
  await skipIntros(page);
  await page.goto('./#/');
  await page.waitForFunction(() => window.App && App.loadGame);
  await page.evaluate(() => App.loadGame('word-swipe'));
  const bad = await page.evaluate(() => {
    const { generate, dict } = App.byId['word-swipe']._ws, out = [];
    const sizes = { 4: [3, 4, 7, 7], 5: [4, 6, 8, 8], 6: [5, 8, 9, 9], 7: [6, 10, 10, 10] };
    for (const lang of ['en', 'nl', 'de']) for (const n of [4, 5, 6, 7]) for (let s = 1; s <= 5; s++) {
      let a = s * 9301 + n;
      const rng = () => ((a = (a * 16807) % 2147483647) / 2147483647);
      const [lo, hi, c, r] = sizes[n], p = generate(rng, lang, n, lo, hi, c, r), ans = new Set(dict(lang).ans);
      const pool = p.letters.join('');
      if (p.words.length < lo) out.push(`${lang} ${n}: only ${p.words.length} words`);
      if (p.cols > c || p.rows > r) out.push(`${lang} ${n}: grid ${p.cols}×${p.rows}`);
      for (const x of p.words) {
        if (!ans.has(x.w)) out.push(`${lang}: ${x.w} not in the dictionary`);
        const left = pool.split('');
        for (const ch of x.w) { const i = left.indexOf(ch); if (i < 0) out.push(`${lang}: ${x.w} not from ${pool}`); else left.splice(i, 1); }
      }
      // crossing letters agree
      const cells = new Map();
      for (const x of p.words) x.w.split('').forEach((ch, k) => {
        const key = (x.r + x.d * k) + ',' + (x.c + (1 - x.d) * k);
        if (cells.has(key) && cells.get(key) !== ch) out.push(`${lang}: clash at ${key}`);
        cells.set(key, ch);
      });
    }
    return out;
  });
  expect(bad).toEqual([]);
});

test('Word Swipe: German words in an English app, chosen in the game, and ? gives a hint', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/word-swipe');
  await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
  await expect(page.locator('.wsw-wheel .wsw-l')).toHaveCount(6);
  // the game has levels, so its options sit behind the gear
  await page.getByRole('button', { name: 'Game settings' }).click();
  await page.getByRole('button', { name: 'Deutsch' }).click();
  await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
  await expect.poll(() => page.evaluate(() => document.querySelector('.wsw') && document.querySelector('.wsw').wsw.lang)).toBe('de');
  const de = await page.evaluate(async () => {
    const { dict } = App.byId['word-swipe']._ws, d = new Set(dict('de').ans);
    return document.querySelector('.wsw').wsw.words().every((w) => d.has(w));
  });
  expect(de).toBe(true);
  expect(await page.evaluate(() => App.lang)).toBe('en'); // the app stays English
  await page.keyboard.press('?');
  await expect(page.locator('.wsw-cell.hint')).toHaveCount(1);
  expect(errors).toEqual([]);
});
