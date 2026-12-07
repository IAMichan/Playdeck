#!/usr/bin/env node
/* Regenerates all app icons from tools/logo.mjs:  node tools/icons.mjs  (needs npm ci for Playwright)
   - icons/icon.svg, icon-192.png, icon-512.png: the outlined tile (browser, favicon, install)
   - icons/apple-180.png, maskable.svg, maskable-512.png: full-bleed yellow, iOS and Android round the corners themselves
   - js/shell/uiart.js: the logo inside the app (between the logo:start and logo:end markers) */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mark, tile, C } from './logo.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (f, s) => { writeFileSync(join(root, f), s); console.log('  ' + f); };

// dotted background like the app (css/toy.css)
const dots = `<pattern id="d" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r=".55" fill="rgba(35,31,42,.09)"/></pattern>`;
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${tile()}${mark()}</svg>`;
// full-bleed; maskable keeps everything inside the 80% safe circle
const full = (s) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs>${dots}</defs><rect width="48" height="48" fill="${C.yellow}"/><rect width="48" height="48" fill="url(#d)"/>` +
  `<g transform="translate(24 24) scale(${s}) translate(-24 -24)">${mark()}</g></svg>`;

out('icons/icon.svg', icon);
out('icons/maskable.svg', full(0.74));

const ui = join(root, 'js/shell/uiart.js');
const src = readFileSync(ui, 'utf8');
const next = src.replace(/\/\* logo:start \*\/[\s\S]*?\/\* logo:end \*\//, `/* logo:start */ A.brand = ${JSON.stringify(tile() + mark()).replace(/'/g, "\\'").replace(/^"|"$/g, "'").replace(/\\"/g, '"')}; /* logo:end */`);
if (next === src && !src.includes('logo:start')) throw new Error('marker logo:start is missing in uiart.js');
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
console.log('Now run node tools/check.mjs for the new cache version.');
