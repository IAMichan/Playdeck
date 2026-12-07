#!/usr/bin/env node
/* Controle voor je publiceert:  node tools/check.mjs
   - syntax van alle JavaScript
   - elk spel in js/games/registry.js heeft een bestand, en elk spelbestand staat in de lijst
   - elk script uit index.html staat ook in de precache van sw.js (anders werkt het offline niet)
   - VERSION in sw.js blijft 'dev'; de echte cacheversie komt pas in de build (tools/version.mjs).
     Daardoor wijzigt sw.js niet bij elke pull request en botsen pull requests daar niet meer op.
   Verandert geen bestanden; --ci wordt nog geaccepteerd maar doet hetzelfde. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative } from 'node:path';
import { root, siteFiles, siteVersion } from './version.mjs';
import { games, renderIndex } from './seo.mjs';

const errors = [], warn = [];
const files = siteFiles();

for (const f of files.concat(readdirSync(join(root, 'tools')).filter((f) => f.endsWith('.mjs')).map((f) => join(root, 'tools', f))).filter((f) => /\.m?js$/.test(f))) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { errors.push('syntax: ' + relative(root, f) + '\n' + String(e.stderr).split('\n').slice(0, 4).join('\n')); }
}

const reg = readFileSync(join(root, 'js/games/registry.js'), 'utf8');
const ids = [...reg.matchAll(/^\s*'([a-z0-9-]+)',/gm)].map((m) => m[1]);
const gameFiles = readdirSync(join(root, 'js/games')).filter((f) => f.endsWith('.js') && f !== 'registry.js').map((f) => f.slice(0, -3));
ids.filter((id) => !gameFiles.includes(id)).forEach((id) => errors.push(`registry: js/games/${id}.js ontbreekt`));
gameFiles.filter((id) => !ids.includes(id)).forEach((id) => warn.push(`js/games/${id}.js staat niet in registry.js`));
if (new Set(ids).size !== ids.length) errors.push('registry: dubbel id');
for (const id of ids.filter((id) => gameFiles.includes(id))) {
  const src = readFileSync(join(root, 'js/games', id + '.js'), 'utf8');
  if (!new RegExp(`id:\\s*'${id}'`).test(src)) errors.push(`${id}.js: registreert geen spel met id '${id}'`);
}

const html = readFileSync(join(root, 'index.html'), 'utf8');
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const refs = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map((m) => m[1]);
refs.filter((r) => !sw.includes(`'${r}'`)).forEach((r) => errors.push(`sw.js: '${r}' uit index.html staat niet in SHELL`));
[...sw.matchAll(/'((?:js|css|icons)\/[^']+)'/g)].map((m) => m[1]).forEach((r) => { try { statSync(join(root, r)); } catch { errors.push(`sw.js: ${r} bestaat niet`); } });

// welkomstpagina: de markeringen moeten er staan, in de repository leeg (de build vult ze) en elk spel moet leesbaar zijn
for (const m of ['spellen', 'tegels', 'jsonld']) {
  if (!new RegExp(`<!-- ${m}:start --><!-- ${m}:end -->`).test(html)) errors.push(`index.html: <!-- ${m}:start --><!-- ${m}:end --> ontbreekt of is niet leeg (de build vult hem)`);
}
try {
  const seen = games().map((g) => g.id);
  ids.filter((id) => !seen.includes(id)).forEach((id) => errors.push(`welkomstpagina: ${id}.js kon niet gelezen worden (tools/seo.mjs)`));
  renderIndex(html);
} catch (e) { errors.push('welkomstpagina: ' + e.message); }

// een vastgelegde hash geeft weer bij elke pull request een conflict; de build vult hem in
if (!sw.includes("const VERSION = 'dev';")) errors.push("sw.js: zet VERSION terug op 'dev'. De cacheversie komt automatisch in de build (tools/version.mjs).");
const version = siteVersion();

warn.forEach((w) => console.warn('let op: ' + w));
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`ok · ${ids.length} spellen · cache ${version}`);
