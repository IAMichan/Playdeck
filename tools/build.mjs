#!/usr/bin/env node
/* Zet alleen de bestanden van de site in dist/:  node tools/build.mjs
   Infaris Hosting publiceert dist/, zodat tests, ontwikkeltools en node_modules niet online komen.
   Er wordt niets gebundeld of omgezet: de site draait precies zoals de bestanden in de repository. */
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
export const SITE = ['index.html', 'over', 'sw.js', 'manifest.webmanifest', 'css', 'js', 'icons', 'LICENSE', 'THIRD_PARTY_NOTICES.md'];

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
for (const f of SITE) cpSync(join(root, f), join(dist, f), { recursive: true });
console.log('dist/ klaar: ' + SITE.join(', '));
