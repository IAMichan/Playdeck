#!/usr/bin/env node
/* Turns docs/good-first-issues.md into GitHub issues with the GitHub CLI (gh). Maintainers only.
     node tools/issues.mjs                         dry run (the default): prints each issue, its labels and body size
     node tools/issues.mjs --only 2,5              only these issues (numbered in the order of the file)
     node tools/issues.mjs --body                  dry run that also prints the full bodies
     node tools/issues.mjs --create                creates them (needs `gh auth login`); skips titles that already exist
     node tools/issues.mjs --create --create-labels   also creates labels that do not exist yet
     node tools/issues.mjs --repo owner/name       another repository than the one gh detects
   The file format: every `### ` heading under `## Issues` is an issue; its `**Labels:**` line holds the labels in
   backticks; everything else in the section (files, description, acceptance criteria) becomes the body.
   No dependencies; gh is called without a shell, the body goes in through stdin. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = 'docs/good-first-issues.md';
const LABEL_COLOURS = { accessibility: '5319E7', tests: 'BFD4F2' };

/** The issues in the markdown: [{ n, title, labels, body }]. Exported for tests. */
export function parseIssues(md, repo = 'IAMichan/playdeck') {
  const part = md.split(/^## Issues\s*$/m)[1];
  if (!part) throw new Error(`${FILE} has no "## Issues" section`);
  const issues = part.split(/^## /m)[0].split(/^### /m).slice(1);
  return issues.map((sec, i) => {
    const [head, ...rest] = sec.split('\n');
    let text = rest.join('\n');
    const m = /^\*\*Labels:\*\*(.*)$/m.exec(text);
    const labels = m ? [...m[1].matchAll(/`([^`]+)`/g)].map((x) => x[1]) : [];
    if (m) text = text.replace(m[0] + '\n', '');
    const blob = `https://github.com/${repo}/blob/main/`;
    const body = `${text.trim()}\n\n---\nFrom [${FILE}](${blob}${FILE}). Want to work on it? Say so in a comment, and read [CONTRIBUTING.md](${blob}CONTRIBUTING.md).\n`;
    return { n: i + 1, title: head.trim(), labels, body };
  });
}

function args(argv) {
  const o = { create: false, createLabels: false, body: false, only: null, repo: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--create') o.create = true;
    else if (a === '--dry-run') o.create = false;
    else if (a === '--create-labels') o.createLabels = true;
    else if (a === '--body') o.body = true;
    else if (a === '--only') o.only = new Set(String(argv[++i] || '').split(',').map(Number));
    else if (a === '--repo') o.repo = argv[++i];
    else if (a === '--help' || a === '-h') { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0].replace(/^#!.*\n\/\* ?/, '')); process.exit(0); }
    else { console.error(`Unknown option ${a}; see --help`); process.exit(2); }
  }
  return o;
}

const gh = (opts, a, input) => execFileSync('gh', opts.repo ? [...a, '--repo', opts.repo] : a, { encoding: 'utf8', input, stdio: [input == null ? 'ignore' : 'pipe', 'pipe', 'pipe'] });

function main() {
  const opts = args(process.argv.slice(2));
  const root = fileURLToPath(new URL('..', import.meta.url));
  const pkgRepo = /github\.com\/([^/]+\/[^/.]+)/.exec(JSON.parse(readFileSync(root + 'package.json', 'utf8')).repository?.url || '');
  const all = parseIssues(readFileSync(root + FILE, 'utf8'), opts.repo || (pkgRepo ? pkgRepo[1] : undefined));
  const issues = opts.only ? all.filter((x) => opts.only.has(x.n)) : all;
  if (!issues.length) { console.error('No issues selected.'); process.exit(1); }

  if (!opts.create) {
    console.log(`Dry run: ${issues.length} of ${all.length} issues from ${FILE}. Nothing is created; add --create to create them.\n`);
    for (const x of issues) {
      console.log(`${String(x.n).padStart(2)}. ${x.title}\n    labels: ${x.labels.join(', ') || '(none)'}\n    body: ${x.body.split('\n').length} lines`);
      if (opts.body) console.log('\n' + x.body.replace(/^/gm, '    | ') + '\n');
    }
    return;
  }

  try { gh(opts, ['auth', 'status']); } catch { console.error('The GitHub CLI is missing or not signed in: install it from https://cli.github.com and run gh auth login.'); process.exit(1); }
  const existingLabels = new Set(JSON.parse(gh(opts, ['label', 'list', '--limit', '500', '--json', 'name'])).map((l) => l.name));
  const wanted = [...new Set(issues.flatMap((x) => x.labels))].filter((l) => !existingLabels.has(l));
  for (const l of wanted) {
    if (!opts.createLabels) { console.log(`label "${l}" does not exist: left off (add --create-labels to create it)`); continue; }
    gh(opts, ['label', 'create', l, '--color', LABEL_COLOURS[l] || 'EDEDED']);
    existingLabels.add(l);
    console.log(`created label "${l}"`);
  }
  const titles = new Set(JSON.parse(gh(opts, ['issue', 'list', '--state', 'all', '--limit', '1000', '--json', 'title'])).map((i) => i.title));
  for (const x of issues) {
    if (titles.has(x.title)) { console.log(`${x.n}. skipped, already exists: ${x.title}`); continue; }
    const labels = x.labels.filter((l) => existingLabels.has(l));
    const url = gh(opts, ['issue', 'create', '--title', x.title, '--body-file', '-', ...labels.flatMap((l) => ['--label', l])], x.body).trim();
    console.log(`${x.n}. created ${url}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
