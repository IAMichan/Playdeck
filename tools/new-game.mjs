#!/usr/bin/env node
/* New game:  node tools/new-game.mjs <id> "<English name>" <Category> ["<Dutch name>"] [--by <github-username>]
   Creates js/games/<id>.js with a working starting point and adds the id to js/games/registry.js.
   Your GitHub username goes into "by", for the credits; without --by it is taken from `git config github.user`.
   Categories: logic, puzzle, words, arcade, board, cards, trivia.
   All texts in the template are T('English', 'Nederlands') (see js/core/i18n.js). */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const byAt = argv.indexOf('--by');
const byArg = byAt >= 0 ? argv.splice(byAt, 2)[1] : null;
const [id, name, cat = 'puzzle', nlName = name] = argv;
let by = byArg;
if (!by) { try { by = execFileSync('git', ['config', '--get', 'github.user'], { encoding: 'utf8' }).trim(); } catch { by = ''; } }
if (by && !/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(by)) { console.error(`"${by}" is not a GitHub username`); process.exit(1); }
const added = new Date().toISOString().slice(0, 10);
const CATS = ['logic', 'puzzle', 'words', 'arcade', 'board', 'cards', 'trivia'];
if (!id || !/^[a-z][a-z0-9-]*$/.test(id) || !name) { console.error('Usage: node tools/new-game.mjs <id> "<English name>" <Category> ["<Dutch name>"] [--by <github-username>]'); process.exit(1); }
if (!CATS.includes(cat)) { console.error('Category must be one of: ' + CATS.join(', ')); process.exit(1); }
const file = join(root, 'js/games', id + '.js');
if (existsSync(file)) { console.error(file + ' already exists'); process.exit(1); }

const q = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
writeFileSync(file, `/* ${name}. See README.md for the contract and all ctx functions. */
(function (App) {
  'use strict';
  const T = App.T; // T('English', 'Nederlands'): every visible text in both languages
  App.register({
    id: '${id}',
    name: T('${q(name)}', '${q(nlName)}'),
    cat: '${cat}',
    by: '${by || 'your-github-name'}', // your GitHub username (or a list): shown in the credits and the changelog
    added: '${added}', // the day the game was added
    // changes: [{ by: 'github-name', date: 'YYYY-MM-DD', what: T('What changed', 'Wat er veranderde') }], // later changes, oldest first
    desc: T('Short one-sentence description.', 'Korte omschrijving van één zin.'),
    icon: '<rect x="4" y="4" width="16" height="16" rx="3"/>',
    help: T('<p>Explain in a few sentences how the game works.</p>', '<p>Leg hier in een paar zinnen uit hoe het spel werkt.</p>'),
    score: { unit: 'points', better: 'max' }, // omit if there is no score
    daily: true,                                // part of the daily challenge (requires score + ctx.rng)
    css: \`.${id}-btn { font-size: 32px; padding: 24px 32px; }\`,

    mount(root, ctx) {
      const { h } = ctx;
      const level = ctx.option('level', 'normal');
      let taps = 0;
      const target = 5 + ctx.rand(5); // always use ctx.rng: that makes daily and duels work
      const info = h('p', { class: 'g-msg' }, T('Tap ' + target + ' times.', 'Tik ' + target + ' keer.'));
      const btn = h('button', { class: 'btn ${id}-btn', onclick: () => {
        taps++;
        ctx.sfx.tap();
        if (taps === target) ctx.finish({ win: true, score: target, options: ctx.options });
      } }, T('Tap', 'Tik'));
      root.append(ctx.optionSeg('level', [['easy', T('Easy', 'Makkelijk')], ['normal', T('Normal', 'Normaal')], ['hard', T('Hard', 'Moeilijk')]], 'normal'), info, btn);
    },
  });
})(window.App);
`);

const regFile = join(root, 'js/games/registry.js');
const reg = readFileSync(regFile, 'utf8');
writeFileSync(regFile, reg.replace(/\n\];/, `\n  '${id}',\n];`));
console.log(`Created js/games/${id}.js and added it to registry.js.\nOpen the app, your game is at the bottom. Then run: node tools/check.mjs`);
if (!by) console.log(`Set "by" in js/games/${id}.js to your GitHub username, so you get the credits (or pass --by <username>).`);
