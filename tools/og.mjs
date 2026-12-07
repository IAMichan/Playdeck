#!/usr/bin/env node
/* Deelafbeelding voor links (Open Graph, 1200×630):  node tools/og.mjs  (vraagt npm ci voor Playwright)
   Logo, kop en een raster echte speltegels in de stijl van de app. Schrijft icons/og.png.
   Opnieuw draaien als het logo of de spellen flink veranderen; het aantal spellen staat er bewust niet in. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './version.mjs';
import { games } from './seo.mjs';
import { tile, mark } from './logo.mjs';

const pick = ['moorddoku', 'sudoku', 'woordjacht', 'slang', 'vieropeenrij', 'solitaire', 'quiz', 'memory', 'zeeslag', 'pesten', 'nonogram', 'reversi'];
const list = games();
const tiles = pick.map((id) => list.find((g) => g.id === id)).filter((g) => g && g.art).slice(0, 12);

const page = `<!DOCTYPE html><html><head><style>
  * { margin: 0; box-sizing: border-box; }
  body { width: 1200px; height: 630px; overflow: hidden; font-family: ui-rounded, "SF Pro Rounded", Nunito, system-ui, sans-serif; color: #231F2A;
    background: #F4ECDD radial-gradient(rgba(35,31,42,.08) 1.6px, transparent 1.8px); background-size: 22px 22px; }
  .l { position: absolute; left: 72px; top: 64px; width: 600px; }
  .brand { display: flex; align-items: center; gap: 16px; font-size: 40px; font-weight: 800; }
  .brand svg { width: 72px; height: 72px; filter: drop-shadow(0 4px 0 #231F2A); }
  h1 { font-size: 64px; line-height: 1.04; letter-spacing: -.03em; font-weight: 850; margin: 36px 0 28px; }
  h1 span { color: #7B5CC8; }
  .tags { display: flex; flex-wrap: wrap; gap: 12px; }
  .tags b { font-size: 22px; font-weight: 750; padding: 8px 18px; border: 3px solid #231F2A; border-radius: 99px; background: #FFFCF5; box-shadow: 0 4px 0 #231F2A; }
  .tags b.y { background: #F2C641; }
  .r { position: absolute; right: -10px; top: 40px; width: 560px; height: 560px; }
  .r::before { content: ""; position: absolute; inset: 20px; border-radius: 44px; background: #F2C641; border: 3px solid #231F2A; box-shadow: 0 8px 0 #231F2A; transform: rotate(-4deg); }
  .g { position: absolute; inset: 50px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; transform: rotate(3deg); }
  .g svg { width: 100%; height: auto; filter: drop-shadow(0 6px 0 rgba(35,31,42,.35)); }
  .g svg:nth-child(odd) { translate: 0 12px; }
</style></head><body>
  <div class="l">
    <div class="brand"><svg viewBox="0 0 48 48">${tile()}${mark()}</svg>Playdeck</div>
    <h1>Gratis spellen.<br>Eén app.<br><span>Ook zonder internet.</span></h1>
    <div class="tags"><b class="y">Open source</b><b>Geen account nodig</b><b>Geen advertenties</b></div>
  </div>
  <div class="r"><div class="g">${tiles.map((g) => `<svg viewBox="0 0 48 48">${g.art}</svg>`).join('')}</div></div>
</body></html>`;

const { chromium } = await import('@playwright/test');
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await p.setContent(page);
writeFileSync(join(root, 'icons/og.png'), await p.screenshot({ type: 'png' }));
await browser.close();
console.log('  icons/og.png');
