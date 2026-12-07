#!/usr/bin/env node
/* Maakt alle app-iconen opnieuw uit tools/logo.mjs:  node tools/icons.mjs  (vraagt npm ci voor Playwright)
   - icons/icon.svg, icon-192.png, icon-512.png: de tegel met omlijning (browser, favicon, installatie)
   - icons/apple-180.png, maskable.svg, maskable-512.png: vlakvullend geel, iOS en Android ronden zelf af
   - js/shell/uiart.js: het logo in de app (tussen de markeringen logo:start en logo:end) */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mark, tile, C } from './logo.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (f, s) => { writeFileSync(join(root, f), s); console.log('  ' + f); };

// stippenachtergrond zoals de app (css/toy.css)
const dots = `<pattern id="d" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r=".55" fill="rgba(35,31,42,.09)"/></pattern>`;
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${tile()}${mark()}</svg>`;
// vlakvullend; maskable houdt alles binnen de veilige cirkel van 80%
const full = (s) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs>${dots}</defs><rect width="48" height="48" fill="${C.yellow}"/><rect width="48" height="48" fill="url(#d)"/>` +
  `<g transform="translate(24 24) scale(${s}) translate(-24 -24)">${mark()}</g></svg>`;

out('icons/icon.svg', icon);
out('icons/maskable.svg', full(0.74));

const ui = join(root, 'js/shell/uiart.js');
const src = readFileSync(ui, 'utf8');
const next = src.replace(/\/\* logo:start \*\/[\s\S]*?\/\* logo:end \*\//, `/* logo:start */ A.brand = ${JSON.stringify(tile() + mark()).replace(/'/g, "\\'").replace(/^"|"$/g, "'").replace(/\\"/g, '"')}; /* logo:end */`);
if (next === src && !src.includes('logo:start')) throw new Error('markering logo:start ontbreekt in uiart.js');
writeFileSync(ui, next); console.log('  js/shell/uiart.js');

const { chromium } = await import('@playwright/test');
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, svg, size] of [['icons/icon-192.png', icon, 192], ['icons/icon-512.png', icon, 512], ['icons/apple-180.png', full(0.88), 180], ['icons/maskable-512.png', full(0.74), 512]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  out(file, await page.screenshot({ omitBackground: true }));
}
await browser.close();
console.log('Draai nu node tools/check.mjs voor de nieuwe cacheversie.');
