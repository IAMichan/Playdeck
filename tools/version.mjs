#!/usr/bin/env node
/* Cacheversie van de service worker:  node tools/version.mjs
   De versie is een hash van alle sitebestanden en staat bewust niet in de repository: een vastgelegde
   hash in sw.js veranderde bij elke pull request en gaf steeds merge conflicts.
   tools/build.mjs zet hem in dist/sw.js en tools/serve.mjs bij elk verzoek, zodat installaties
   een update oppakken zodra er iets verandert. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const VERSION_LINE = /const VERSION = '[^']*';/;

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

/** Alle bestanden die de site vormen (en dus in de hash horen). */
export function siteFiles() {
  return ['js', 'css', 'icons'].flatMap((d) => walk(join(root, d)))
    .concat(['index.html', 'manifest.webmanifest', 'sw.js'].map((f) => join(root, f)));
}

export function siteVersion() {
  const hash = createHash('sha256');
  siteFiles().sort().forEach((f) => hash.update(relative(root, f)).update(readFileSync(f)));
  return 'sk-' + hash.digest('hex').slice(0, 10);
}

/** sw.js zoals hij gepubliceerd wordt: met de berekende versie. */
export function swSource() {
  return readFileSync(join(root, 'sw.js'), 'utf8').replace(VERSION_LINE, `const VERSION = '${siteVersion()}';`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) console.log(siteVersion());
