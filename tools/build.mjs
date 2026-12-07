#!/usr/bin/env node
/* Zet alleen de bestanden van de site in dist/:  node tools/build.mjs
   Infaris Hosting publiceert dist/, zodat tests, ontwikkeltools en node_modules niet online komen.
   Er wordt niets gebundeld of omgezet: de site draait precies zoals de bestanden in de repository,
   alleen krijgt sw.js zijn cacheversie (tools/version.mjs) en krijgt index.html de spellen als gewone HTML
   voor zoekmachines (tools/seo.mjs). robots.txt en sitemap.xml worden hier gemaakt. */
import { cpSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { root, siteVersion, swSource } from './version.mjs';
import { renderIndex, robotsTxt, sitemapXml } from './seo.mjs';

const dist = join(root, 'dist');
export const SITE = ['index.html', 'over', 'sw.js', 'manifest.webmanifest', 'css', 'js', 'icons', 'LICENSE', 'THIRD_PARTY_NOTICES.md'];

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
for (const f of SITE) cpSync(join(root, f), join(dist, f), { recursive: true });
writeFileSync(join(dist, 'sw.js'), swSource());
writeFileSync(join(dist, 'index.html'), renderIndex());
writeFileSync(join(dist, 'robots.txt'), robotsTxt());
writeFileSync(join(dist, 'sitemap.xml'), sitemapXml());
console.log(`dist/ klaar (cache ${siteVersion()}): ` + SITE.join(', '));
