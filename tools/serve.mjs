#!/usr/bin/env node
/* Kleine statische server zonder dependencies:  node tools/serve.mjs [poort]
   Gedraagt zich zoals de productiehost (Cloudflare Pages): /index.html stuurt door naar /, een map zonder / krijgt er een
   en onbekende paden zonder extensie krijgen index.html. Gebruikt door de tests in CI. */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.argv[2] || process.env.PORT || 3000);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.endsWith('/index.html')) { res.writeHead(308, { Location: path.slice(0, -10) || '/' }); return res.end(); }
  let file = normalize(join(root, path));
  if (!file.startsWith(root) || /[\\/]\.|node_modules/.test(file.slice(root.length))) { res.writeHead(404); return res.end(); }
  try {
    if ((await stat(file)).isDirectory()) {
      // zoals de productiehost: /over → /over/, zodat relatieve paden in die pagina kloppen
      if (!path.endsWith('/')) { res.writeHead(308, { Location: path + '/' }); return res.end(); }
      file = join(file, 'index.html');
    }
  }
  catch { if (!extname(path)) file = join(root, 'index.html'); }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch { res.writeHead(404); res.end('Niet gevonden'); }
}).listen(port, () => console.log(`Playdeck op http://localhost:${port}`));
