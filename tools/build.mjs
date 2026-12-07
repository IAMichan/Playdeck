#!/usr/bin/env node
/* Copies only the site's files into dist/:  node tools/build.mjs
   Infaris Hosting publishes dist/, so tests, dev tools and node_modules never go online.
   Nothing is bundled or transpiled: the site runs exactly as the files in the repository. */
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
export const SITE = ['index.html', 'sw.js', 'manifest.webmanifest', 'css', 'js', 'icons', 'LICENSE', 'THIRD_PARTY_NOTICES.md'];

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
for (const f of SITE) cpSync(join(root, f), join(dist, f), { recursive: true });
console.log('dist/ ready: ' + SITE.join(', '));
