#!/usr/bin/env node
/* Controle voor je publiceert:  node tools/check.mjs
   - syntax van alle JavaScript
   - elk spel in js/games/registry.js heeft een bestand, en elk spelbestand staat in de lijst
   - elk script uit index.html staat ook in de precache van sw.js (anders werkt het offline niet)
   - werkt VERSION in sw.js bij op basis van de inhoud, zodat installaties de update oppakken
     (met --ci: faalt als VERSION niet klopt in plaats van hem bij te werken) */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [], warn = [];
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = ['js', 'css', 'icons'].flatMap((d) => walk(join(root, d))).concat(['index.html', 'manifest.webmanifest', 'sw.js'].map((f) => join(root, f)));

// over/ (de landingspagina) telt niet mee voor de cacheversie: de service worker cachet die niet
for (const f of files.concat(walk(join(root, 'over'))).filter((f) => f.endsWith('.js'))) {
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

const hash = createHash('sha256');
files.filter((f) => !f.endsWith('sw.js')).sort().forEach((f) => hash.update(relative(root, f)).update(readFileSync(f)));
const version = 'sk-' + hash.digest('hex').slice(0, 10);
const nextSw = sw.replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`);
// in CI niets herschrijven maar falen: een vergeten versie betekent dat installaties de update niet krijgen
if (nextSw !== sw) {
  if (process.argv.includes('--ci')) errors.push(`sw.js: VERSION is niet bijgewerkt (verwacht '${version}'). Draai node tools/check.mjs en commit sw.js.`);
  else writeFileSync(join(root, 'sw.js'), nextSw);
}

warn.forEach((w) => console.warn('let op: ' + w));
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`ok · ${ids.length} spellen · cache ${version}`);
