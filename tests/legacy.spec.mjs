import { test, expect } from '@playwright/test';
import { stubVotes, watchErrors } from './helpers.mjs';

// the vote totals and level of the week load a moment after every start: keep them off the real server
test.beforeEach(async ({ page }) => { await stubVotes(page); });

/* Installations from before the rename have progress under 'speelkamer:' with Dutch ids, categories, option values
   and achievement ids. js/core/legacy.js converts it once; puzzles must stay exactly the same. */

const OLD = {
  'speelkamer:lang': '"nl"',
  'speelkamer:profiles': JSON.stringify([{ id: 'p1', name: 'Anna', avatar: '🦊', color: '#2B59FF', created: 1 }]),
  'speelkamer:activeProfile': '"p1"',
  'speelkamer:favs': JSON.stringify(['galgje', 'sudoku']),
  'speelkamer:filter': '"Woord"',
  'speelkamer:welkom': 'true',
  'speelkamer:seen:galgje': 'true',
  'speelkamer:meta': JSON.stringify({ galgje: { plays: 3, wins: 2 } }),
  'speelkamer:p:p1:stats': JSON.stringify({ played: 5, wins: 3, xp: 120, perGame: { galgje: { played: 3, wins: 2 } }, cats: { Woord: 3, Logica: 2 } }),
  'speelkamer:p:p1:ach': JSON.stringify({ first: 1, 'galgje:foutloos': 2, 'sudoku:smet': 3 }),
  'speelkamer:p:p1:lv:lichtjes': JSON.stringify({ 1: 3, 2: 2 }),
  'speelkamer:p:p1:g:galgje:set:mode': '"streng"',
  'speelkamer:p:p1:g:galgje:best:all:streng': '42',
  'speelkamer:p:p1:g:zeeslag:rec:fleet=klein&zee=eilanden': JSON.stringify({ score: 30 }),
  'speelkamer:p:p1:g:vieropeenrij:set:rij': '"5"',
};

test('stored progress from before the rename is migrated', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript((old) => { if (!localStorage.getItem('playdeck:migrated')) for (const [k, v] of Object.entries(old)) localStorage.setItem(k, v); }, OLD);
  await page.goto('./');
  const s = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
  expect(Object.keys(s).filter((k) => k.startsWith('speelkamer:'))).toEqual([]);
  expect(JSON.parse(s['playdeck:lang'])).toBe('nl');
  expect(JSON.parse(s['playdeck:favs'])).toEqual(['hangman', 'sudoku']);
  expect(JSON.parse(s['playdeck:filter'])).toBe('words');
  expect(s['playdeck:seen:hangman']).toBe('true');
  expect(s['playdeck:welcome']).toBe('true');
  expect(JSON.parse(s['playdeck:meta'])).toEqual({ hangman: { plays: 3, wins: 2 } });
  const stats = JSON.parse(s['playdeck:p:p1:stats']);
  expect(stats.perGame).toEqual({ hangman: { played: 3, wins: 2 } });
  expect(stats.cats).toEqual({ words: 3, logic: 2 });
  expect(Object.keys(JSON.parse(s['playdeck:p:p1:ach'])).sort()).toEqual(['first', 'hangman:flawless', 'sudoku:spotless']);
  expect(JSON.parse(s['playdeck:p:p1:lv:lights-out'])).toEqual({ 1: 3, 2: 2 });
  expect(JSON.parse(s['playdeck:p:p1:g:hangman:set:mode'])).toBe('strict');
  expect(s['playdeck:p:p1:g:hangman:best:all:strict']).toBe('42');
  expect(s['playdeck:p:p1:g:sea-battle:rec:fleet=small&sea=islands']).toBeTruthy();
  expect(JSON.parse(s['playdeck:p:p1:g:four-in-a-row:set:line'])).toBe('5');
  // the app opens in Dutch with the migrated profile and favourites
  await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
  expect(errors).toEqual([]);
});

test('old links and duel codes still work', async ({ page }) => {
  await page.goto('./#/galgje');
  await expect(page).toHaveURL(/#\/hangman$/);
  await page.goto('./#/welkom');
  await expect(page).toHaveURL(/#\/welcome$/);
  await expect(page.locator('#welcome')).toBeVisible();
  await page.goto('./#/beurten/nieuw/vieropeenrij');
  await expect(page).toHaveURL(/#\/turns\/new\/four-in-a-row$/);
  // a duel code made before the rename: Dutch game id and option value
  const code = await page.evaluate(() => {
    const enc = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const payload = enc(JSON.stringify({ g: 'galgje', s: 123, o: { mode: 'streng' }, c: 5, w: 1, n: 'Bram', a: '🐼', t: 1 }));
    const real = App.duel.encode({ game: 'hangman', seed: 1, options: {}, score: 1, win: true, name: 'x' });
    const [v] = real.split('.');
    const sum = (App.hash('duel:' + payload) % 1679616).toString(36).padStart(4, '0');
    return v + '.' + payload + '.' + sum;
  });
  const d = await page.evaluate((c) => App.duel.decode(c), code);
  expect(d.game).toBe('hangman');
  expect(d.options).toEqual({ mode: 'strict' });
});

test('daily and level puzzles are generated from the old ids', async ({ page }) => {
  await page.goto('./');
  const seeds = await page.evaluate(() => ({
    daily: App.dailySeed('hangman', '2026-12-01') === App.hash('speelkamer:galgje:2026-12-01'),
    opts: App.dailySeed('murderdoku:opts', '2026-12-01') === App.hash('speelkamer:moorddoku:opts:2026-12-01'),
    level: App.levels.session(App.byId['lights-out'], 3).seed === App.hash('speelkamer:level:lichtjes:3'),
  }));
  expect(seeds).toEqual({ daily: true, opts: true, level: true });
});

test('cloud rows with old names are converted, new names pass unchanged', async ({ page }) => {
  await page.goto('./');
  const r = await page.evaluate(() => ({
    old: App.legacy.convertKey('p:p1:g:galgje:set:mode', 'streng'),
    stats: App.legacy.convertKey('p:p1:stats', { perGame: { zeeslag: { played: 1 } }, cats: { Bord: 1 } }),
    same: App.legacy.convertKey('p:p1:g:hangman:set:mode', 'strict'),
    inbox: App.legacy.convertKey('p:p1:turns:inbox', {}),
  }));
  expect(r.old).toEqual(['p:p1:g:hangman:set:mode', 'strict']);
  expect(r.stats).toEqual(['p:p1:stats', { perGame: { 'sea-battle': { played: 1 } }, cats: { board: 1 } }]);
  expect(r.same).toEqual(['p:p1:g:hangman:set:mode', 'strict']);
  expect(r.inbox).toBeNull();
});
