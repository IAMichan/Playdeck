#!/usr/bin/env node
/* New game:  node tools/new-game.mjs <id> "<English name>" <Category> ["<Dutch name>"] [--multiplayer | --board] [--by <github-username>]
   Creates js/games/<id>.js with a working starting point and adds the id to js/games/registry.js.
   Flags:
     --multiplayer   2–6 player Online + Offline (Nearby) game using ctx.multiplayer({...})
     --board         2–4 player turn-based game using App.registerBoardGame({...})
     --by <user>     GitHub username for credits (defaults to `git config github.user`)
   Categories: logic, puzzle, words, arcade, board, cards, trivia.
   All texts in the template are T('English', 'Nederlands') (see js/core/i18n.js). */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const takeFlag = (flag) => { const i = argv.indexOf(flag); if (i < 0) return false; argv.splice(i, 1); return true; };
const isMultiplayer = takeFlag('--multiplayer');
const isBoard = takeFlag('--board');
const byAt = argv.indexOf('--by');
const byArg = byAt >= 0 ? argv.splice(byAt, 2)[1] : null;
const [id, name, cat = isBoard ? 'board' : 'puzzle', nlName = name] = argv;
let by = byArg;
if (!by) { try { by = execFileSync('git', ['config', '--get', 'github.user'], { encoding: 'utf8' }).trim(); } catch { by = ''; } }
if (by && !/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(by)) { console.error(`"${by}" is not a GitHub username`); process.exit(1); }
const added = new Date().toISOString().slice(0, 10);
const CATS = ['logic', 'puzzle', 'words', 'arcade', 'board', 'cards', 'trivia'];
if (!id || !/^[a-z][a-z0-9-]*$/.test(id) || !name) { console.error('Usage: node tools/new-game.mjs <id> "<English name>" <Category> ["<Dutch name>"] [--multiplayer | --board] [--by <github-username>]'); process.exit(1); }
if (!CATS.includes(cat)) { console.error('Category must be one of: ' + CATS.join(', ')); process.exit(1); }
if (isMultiplayer && isBoard) { console.error('Choose either --multiplayer or --board, not both.'); process.exit(1); }
const file = join(root, 'js/games', id + '.js');
if (existsSync(file)) { console.error(file + ' already exists'); process.exit(1); }

const q = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const byVal = by || 'your-github-name';

const soloTemplate = () => `/* ${name}. See docs/game-contract.md for the contract and all ctx functions. */
(function (App) {
  'use strict';
  const T = App.T; // T('English', 'Nederlands'): every visible text in both languages
  App.register({
    id: '${id}',
    name: T('${q(name)}', '${q(nlName)}'),
    cat: '${cat}',
    by: '${byVal}', // your GitHub username (or a list): shown in the credits and the changelog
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
`;

const multiplayerTemplate = () => `/* ${name} — 2–6 player Online + Offline (Nearby) multiplayer game using ctx.multiplayer(). */
(function (App) {
  'use strict';
  const T = App.T;
  App.register({
    id: '${id}',
    name: T('${q(name)}', '${q(nlName)}'),
    cat: '${cat}',
    by: '${byVal}',
    added: '${added}',
    desc: T('Play together with 2–6 players, online or offline.', 'Speel samen met 2–6 spelers, online of offline.'),
    icon: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M4 19c0-2.5 2-4 4-4s4 1.5 4 4M12 19c0-2.5 2-4 4-4s4 1.5 4 4"/>',
    help: T('<p>Everyone plays on their own device. Host a room online or offline (Nearby) and invite up to 6 players.</p>', '<p>Iedereen speelt op een eigen toestel. Maak een kamer online of offline (Dichtbij) en nodig tot 6 spelers uit.</p>'),
    online: true,
    setup: true,
    surprise: false,
    multiplayer: { min: 2, max: 6, devicesOnly: true },
    css: \`.${id}-board { display: flex; flex-direction: column; gap: 12px; }
.${id}-list { display: flex; flex-direction: column; gap: 6px; }
.${id}-row { display: flex; justify-content: space-between; align-items: center; padding: 10px 12px; border-radius: var(--r-sm); background: var(--surface); border: 1px solid var(--line); }
.${id}-row.me { border-color: var(--accent); }\`,

    mount(root, ctx) {
      const { h, put } = ctx;
      let offMsg = null;

      // Drop-in multiplayer lobby + Online & Offline (Nearby) connection for 2–6 players
      const mp = ctx.multiplayer({
        min: 2,
        max: 6,
        options: [
          { key: 'goal', label: T('Target', 'Doel'), choices: [['10', '10'], ['20', '20'], ['30', '30']], def: '10' },
        ],
        onStart(room, stage, info) {
          if (offMsg) { offMsg(); offMsg = null; }
          const goal = Number((info.options && info.options.goal) || 10);
          const scores = room.players.map(() => 0);
          let done = false;

          const listEl = h('div', { class: '${id}-list' });
          const render = () => {
            put(listEl, room.players.map((p, i) =>
              h('div', { class: '${id}-row' + (i === room.seat ? ' me' : '') },
                h('b', null, p.name + (i === room.seat ? T(' (you)', ' (jij)') : '')),
                h('span', null, scores[i] + ' / ' + goal))));
          };

          const checkWin = (seat) => {
            if (done || scores[seat] < goal) return;
            done = true;
            const win = seat === room.seat;
            const winner = room.players[seat] ? room.players[seat].name : '?';
            ctx.finish({
              win,
              title: win ? T('You win!', 'Jij wint!') : T(winner + ' wins!', winner + ' wint!'),
              again: room.host ? T('Back to lobby', 'Terug naar lobby') : T('Wait for next round', 'Wacht op volgende ronde'),
              onAgain: () => { ctx.finishedReset(); mp.showLobby(); },
            });
          };

          offMsg = room.onMessage((msg, fromSeat) => {
            if (done || !msg || msg.t !== 'tap') return;
            scores[fromSeat] = (scores[fromSeat] || 0) + 1;
            render();
            checkWin(fromSeat);
          });

          const btn = h('button', {
            class: 'btn primary block',
            onclick: () => {
              if (done) return;
              scores[room.seat]++;
              ctx.sfx.tap();
              room.send({ t: 'tap' });
              render();
              checkWin(room.seat);
            },
          }, T('Tap!', 'Tik!'));

          put(stage, h('div', { class: '${id}-board' }, listEl, btn));
          render();
        },
        onStop() {
          if (offMsg) { offMsg(); offMsg = null; }
        },
      });
    },
  });
})(window.App);
`;

const boardTemplate = () => `/* ${name} — 2–4 player turn-based game (AI, local, Nearby, Online & At your pace). */
(function (App) {
  'use strict';
  const T = App.T;
  App.registerBoardGame({
    id: '${id}',
    name: T('${q(name)}', '${q(nlName)}'),
    cat: '${cat}',
    by: '${byVal}',
    added: '${added}',
    desc: T('Turn-based game for 2–4 players.', 'Beurtspel voor 2–4 spelers.'),
    icon: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 4v16M4 12h16"/>',
    help: T('<p>Take turns claiming squares. Highest score wins.</p>', '<p>Claim om beurten vakjes. De hoogste score wint.</p>'),
    players: { min: 2, max: 4 },
    css: \`.${id}-grid { display: grid; grid-template-columns: repeat(3, 72px); gap: 8px; justify-content: center; }
.${id}-cell { height: 72px; font-size: 24px; font-weight: 800; }\`,

    rules: {
      setup(n) { return { board: Array(9).fill(-1), turn: 0, n }; },
      moves(s) { return s.board.map((v, i) => (v < 0 ? i : -1)).filter((i) => i >= 0); },
      apply(s, m) {
        const board = s.board.slice();
        board[m] = s.turn;
        return { board, turn: (s.turn + 1) % s.n, n: s.n };
      },
      status(s) {
        if (s.board.includes(-1)) return null;
        const counts = Array(s.n).fill(0);
        s.board.forEach((v) => { if (v >= 0) counts[v]++; });
        const best = Math.max(...counts);
        const winners = counts.map((c, i) => (c === best ? i : -1)).filter((i) => i >= 0);
        return { winner: winners.length === 1 ? winners[0] : -1, scores: counts };
      },
      evaluate(s, me) {
        return s.board.reduce((acc, v) => acc + (v === me ? 1 : v >= 0 ? -1 : 0), 0);
      },
    },

    view(root, ctx, api) {
      const { h, put } = ctx;
      const grid = h('div', { class: '${id}-grid' });
      root.append(grid);
      return {
        render(s, canPlay) {
          put(grid, s.board.map((owner, i) =>
            h('button', {
              class: 'btn ${id}-cell',
              disabled: !canPlay || owner >= 0,
              onclick: () => api.move(i),
            }, owner >= 0 ? String(owner + 1) : '')));
        },
      };
    },
  });
})(window.App);
`;

writeFileSync(file, isMultiplayer ? multiplayerTemplate() : isBoard ? boardTemplate() : soloTemplate());

const regFile = join(root, 'js/games/registry.js');
const reg = readFileSync(regFile, 'utf8');
const newReg = reg.replace(/\n\];/, `\n  '${id}',\n];`);
writeFileSync(regFile, newReg);
// the games badge at the top of README.md shows the number of games (tools/check.mjs fails when it doesn't)
const games = (/PLAYDECK_GAMES\s*=\s*\[([^\]]*)\]/.exec(newReg) || ['', ''])[1].match(/'[^']+'/g) || [];
const readmeFile = join(root, 'README.md');
const readme = readFileSync(readmeFile, 'utf8');
const bumped = readme.replace(/(img\.shields\.io\/badge\/games-)\d+(-)/, `$1${games.length}$2`);
if (bumped !== readme) writeFileSync(readmeFile, bumped);
console.log(`Created js/games/${id}.js (${isMultiplayer ? '2-6p multiplayer' : isBoard ? '2-4p board' : 'solo'}), added it to registry.js and set the games badge in README.md to ${games.length}.\nOpen the app, your game is at the bottom. Add a row for it to the Games table in README.md. Then run: node tools/check.mjs`);
if (!by) console.log(`Set "by" in js/games/${id}.js to your GitHub username, so you get the credits (or pass --by <username>).`);

