import { test, expect } from '@playwright/test';
import { loadGames, skipIntros } from './helpers.mjs';

/* The logical step finders behind the explained hints (App.hintCoach, js/shell/assist.js). Each one walks through whole
   generated puzzles step by step: every placement must match the unique solution and no elimination may ever take away
   the solution's digit. A finder may give up (the hint then offers a plain reveal), but it may never be wrong. */

test.beforeEach(async ({ page }) => {
  await skipIntros(page);
  await page.goto('./');
  await loadGames(page, ['sudoku', 'binairo', 'kakuro']);
});

test('Sudoku: every step on 9×9 and 6×6 puzzles is right, from easy to expert', async ({ page }) => {
  const r = await page.evaluate(() => {
    const S = App.byId.sudoku._steps, out = { steps: 0, stuck: 0, wrong: [], names: {} };
    const runs = [[9, 40], [9, 32], [9, 27], [9, 23], [9, 22], [6, 18], [6, 13]];
    for (const [N, target] of runs) for (let seed = 1; seed <= 20; seed++) {
      const { puzzle, solution } = S.generate(target, seed * 7919 + target, N);
      const g = puzzle.slice();
      for (;;) {
        if (!g.includes(0)) break;
        const s = S.next(g, N);
        if (!s) { out.stuck++; break; }
        out.steps++;
        out.names[s.name] = (out.names[s.name] || 0) + 1;
        for (const c of s.chain) for (const [i, m] of c.elims) if (m & (1 << solution[i])) out.wrong.push([N, target, seed, c.name, 'elim', i]);
        if (g[s.i] || s.d !== solution[s.i]) { out.wrong.push([N, target, seed, s.name, 'place', s.i, s.d, solution[s.i]]); break; }
        if (!s.text || !s.nudge || !s.zone.length || s.goal[0] !== s.i) { out.wrong.push([N, target, seed, s.name, 'text']); break; }
        g[s.i] = s.d;
      }
    }
    return out;
  });
  console.log('sudoku', JSON.stringify(r));
  expect(r.wrong).toEqual([]);
  expect(r.steps).toBeGreaterThan(1000);
});

test('Binairo: every step on 4×4 to 10×10 puzzles is right', async ({ page }) => {
  const r = await page.evaluate(() => {
    const S = App.byId.binairo._steps, out = { steps: 0, stuck: 0, wrong: [], names: {} };
    for (const n of [4, 6, 8, 10]) for (let seed = 1; seed <= 15; seed++) {
      const { puzzle, solution } = S.generate(n, seed * 104729 + n);
      const g = puzzle.slice();
      for (;;) {
        if (!g.includes(-1)) break;
        const s = S.next(g, n);
        if (!s) { out.stuck++; break; }
        out.steps++;
        out.names[s.name] = (out.names[s.name] || 0) + 1;
        if (!s.text || !s.nudge || !s.zone.length || !s.goal.length || s.goal.length !== s.vals.length) { out.wrong.push([n, seed, s.name, 'shape']); break; }
        const bad = s.goal.filter((i, k) => g[i] !== -1 || s.vals[k] !== solution[i]);
        if (bad.length) { out.wrong.push([n, seed, s.name, bad]); break; }
        s.goal.forEach((i, k) => { g[i] = s.vals[k]; });
      }
    }
    return out;
  });
  console.log('binairo', JSON.stringify(r));
  expect(r.wrong).toEqual([]);
  expect(r.steps).toBeGreaterThan(300);
});

test('Kakuro: every step on 5×5 to 9×9 puzzles is right', async ({ page }) => {
  const r = await page.evaluate(() => {
    const K = App.byId.kakuro._kk, out = { steps: 0, stuck: 0, wrong: [], names: {} };
    for (const n of [5, 6, 7, 8, 9]) for (let seed = 1; seed <= 8; seed++) {
      const p = K.make(n, App.makeRng(seed * 15485863 + n));
      const g = Array(p.B * p.B).fill(0), whites = p.white.map((w, i) => (w ? i : -1)).filter((i) => i >= 0);
      for (;;) {
        if (whites.every((i) => g[i])) break;
        const s = K.steps(p.B, p.white, p.runs, g);
        if (!s) { out.stuck++; break; }
        out.steps++;
        out.names[s.name] = (out.names[s.name] || 0) + 1;
        if (!s.text || !s.nudge || !s.zone.length || s.goal[0] !== s.i) { out.wrong.push([n, seed, s.name, 'shape']); break; }
        for (const c of s.chain || []) for (const [i, m] of c) if (m & (1 << p.solution[i])) out.wrong.push([n, seed, s.name, 'elim', i]);
        if (g[s.i] || s.d !== p.solution[s.i]) { out.wrong.push([n, seed, s.name, s.i, s.d, p.solution[s.i]]); break; }
        g[s.i] = s.d;
      }
    }
    return out;
  });
  console.log('kakuro', JSON.stringify(r));
  expect(r.wrong).toEqual([]);
  expect(r.steps).toBeGreaterThan(300);
});
