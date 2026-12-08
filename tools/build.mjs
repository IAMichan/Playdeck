#!/usr/bin/env node
/* Copies only the site files into dist/:  node tools/build.mjs
   Infaris Hosting publishes dist/, so tests, dev tools and node_modules don't go online.
   Nothing is bundled or transformed: the site runs exactly like the files in the repository,
   except that sw.js gets its cache version (tools/version.mjs) and index.html gets the games as plain HTML
   for search engines (tools/seo.mjs). robots.txt, sitemap.xml, _headers and .well-known/security.txt
   are created here (tools/headers.mjs). */
import { cpSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { root, siteVersion, swSource } from './version.mjs';
import { renderIndex, robotsTxt, sitemapXml } from './seo.mjs';
import { headersFile, securityTxt } from './headers.mjs';
import { META_FILE, metaSource } from './meta.mjs';
import { fileHashes } from './hashes.mjs';

const dist = join(root, 'dist');
export const SITE = ['index.html', 'over', 'sw.js', 'manifest.webmanifest', 'css', 'js', 'icons', 'LICENSE', 'THIRD_PARTY_NOTICES.md'];

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
for (const f of SITE) cpSync(join(root, f), join(dist, f), { recursive: true });
writeFileSync(join(dist, META_FILE), metaSource());
writeFileSync(join(dist, 'sw.js'), swSource(fileHashes()));
writeFileSync(join(dist, 'index.html'), renderIndex());
writeFileSync(join(dist, 'robots.txt'), robotsTxt());
writeFileSync(join(dist, 'sitemap.xml'), sitemapXml());
writeFileSync(join(dist, '_headers'), headersFile());
mkdirSync(join(dist, '.well-known'));
writeFileSync(join(dist, '.well-known', 'security.txt'), securityTxt());
console.log(`dist/ ready (cache ${siteVersion()}): ` + SITE.join(', '));
