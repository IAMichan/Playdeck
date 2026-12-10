#!/usr/bin/env node
/* Bring a branch up to date with main without hand-solving the conflicts every new game causes:  npm run sync
   Two pull requests that each add a game always touch the same lines: the games badge and the counts in README.md,
   the end of a category table, the end of js/games/registry.js, the top of CHANGELOG.md and, now and then, a key in
   locales/en.json and nl.json. None of those needs a person:
   - README.md, locales/en.json, locales/nl.json are generated (tools/readme.mjs, tools/i18n.mjs): any side will do,
     they are rebuilt from the merged code afterwards.
   - js/games/registry.js and CHANGELOG.md keep the lines of both sides (one game per line, one entry per bullet);
     a game id that ends up twice in the registry is kept once.
   Any other conflict is real work: the script resolves what it can, lists the rest and stops. Solve those by hand
   (git add them) and run npm run sync again: it finishes the merge. After a merge without conflicts it still rebuilds
   the generated files, because the counts of two branches that each add a game are both wrong once merged.

   Run: npm run sync                 merges origin/main (fetched first) into the current branch
        node tools/sync.mjs <ref>     merges another ref, e.g. node tools/sync.mjs main
        node tools/sync.mjs --no-fetch   uses origin/main as it is locally
   The GitHub workflow .github/workflows/sync-prs.yml runs this for every open pull request that conflicts with main. */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const GENERATED = ['README.md', 'locales/en.json', 'locales/nl.json'];
const UNION = ['js/games/registry.js', 'CHANGELOG.md'];

const args = process.argv.slice(2);
const noFetch = args.includes('--no-fetch');
const base = args.find((a) => !a.startsWith('--')) || 'origin/main';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const tryGit = (...a) => { try { return { ok: true, out: git(...a) }; } catch (e) { return { ok: false, out: `${e.stdout || ''}${e.stderr || ''}`.trim() }; } };
const fail = (msg) => { console.error(msg); process.exit(1); };

// Work from the root of the repository the command runs in (not where this file lives: CI runs a copy of it).
const root = git('rev-parse', '--show-toplevel');
process.chdir(root);
const lines = (s) => (s ? s.split('\n').filter(Boolean) : []);
const unmerged = () => lines(git('diff', '--name-only', '--diff-filter=U'));
const merging = () => tryGit('rev-parse', '-q', '--verify', 'MERGE_HEAD').ok;

/** The text of a file at a merge stage (1 base, 2 ours, 3 theirs), or '' when that side has no such file. */
const stage = (n, f) => { const r = tryGit('show', `:${n}:${f}`); return r.ok ? `${r.out}\n` : ''; };

/** Keeps the lines of both sides (git merge-file --union) and stages the result. */
function union(f) {
  const dir = mkdtempSync(join(tmpdir(), 'playdeck-sync-'));
  try {
    const [o, b, t] = ['ours', 'base', 'theirs'].map((n) => join(dir, n));
    writeFileSync(o, stage(2, f)); writeFileSync(b, stage(1, f)); writeFileSync(t, stage(3, f));
    try { execFileSync('git', ['merge-file', '--union', o, b, t], { stdio: 'pipe' }); } catch { /* exit code = conflicts, none with --union */ }
    let text = readFileSync(o, 'utf8');
    if (f === 'js/games/registry.js') {
      // both branches may have added the same game: keep its first line only
      const seen = new Set();
      text = text.split('\n').filter((l) => { const m = /^\s*'([\w-]+)',\s*$/.exec(l); if (!m) return true; if (seen.has(m[1])) return false; seen.add(m[1]); return true; }).join('\n');
    }
    writeFileSync(f, text);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  git('add', '--', f);
}

const node = (...a) => execFileSync(process.execPath, a, { stdio: 'inherit' });
/** Rebuilds README.md and the translation template from the merged code and stages them. */
function regenerate() {
  if (existsSync('tools/readme.mjs')) node('tools/readme.mjs');
  if (existsSync('tools/i18n.mjs')) node('tools/i18n.mjs');
  git('add', '--', ...GENERATED.filter((f) => existsSync(f)));
}

if (!merging()) {
  if (lines(git('status', '--porcelain', '--untracked-files=no')).length) fail('You have uncommitted changes. Commit or stash them first, then run npm run sync again.');
  if (!noFetch && base.startsWith('origin/')) {
    const r = tryGit('fetch', 'origin', base.slice('origin/'.length));
    if (!r.ok) fail(`Could not fetch ${base}:\n${r.out}`);
  }
  if (tryGit('merge-base', '--is-ancestor', base, 'HEAD').ok) {
    console.log(`Already up to date with ${base}.`);
    process.exit(0);
  }
  const m = tryGit('merge', '--no-ff', '--no-edit', base);
  if (m.ok) {
    console.log(`Merged ${base} without conflicts.`);
    regenerate();
    if (lines(git('diff', '--cached', '--name-only')).length) {
      git('commit', '-m', `Rebuild README and translations after merging ${base}`);
      console.log('Rebuilt the generated files from the merged code and committed them.');
    }
    process.exit(0);
  }
  if (!merging()) fail(`git merge ${base} failed:\n${m.out}`);
}

const conflicts = unmerged();
for (const f of conflicts) {
  if (GENERATED.includes(f)) {
    // any side will do: regenerate() rebuilds it; a side that deleted it keeps it deleted
    if (stage(2, f)) { git('checkout', '--ours', '--', f); git('add', '--', f); } else git('rm', '-q', '--', f);
    console.log(`  ${f}: generated, rebuilt from the merged code`);
  } else if (UNION.includes(f)) {
    union(f);
    console.log(`  ${f}: kept the lines of both sides`);
  }
}

const left = unmerged();
if (left.length) {
  console.error(`\nThese conflicts need a person:\n${left.map((f) => `  ${f}`).join('\n')}\n`
    + 'Solve them, git add them and run npm run sync again to finish the merge (or git merge --abort to stop).');
  process.exit(2);
}

regenerate();
git('commit', '--no-edit');
console.log(`\nFinished the merge. Run npm run check to be sure the games, the offline cache and the counts are in order.`);
