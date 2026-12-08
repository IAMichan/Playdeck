#!/usr/bin/env node
/* Small static server without dependencies:  node tools/serve.mjs [port]
   Behaves like the production host (Cloudflare Pages): /index.html redirects to /, a folder without / gets one,
   unknown paths without an extension get index.html. Just like in the build, sw.js gets its cache version,
   index.html gets the games as HTML, and there are robots.txt, sitemap.xml, security.txt and the security headers.
   Used by the tests in CI. */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { root, swSource } from './version.mjs';
import { renderIndex, robotsTxt, sitemapXml } from './seo.mjs';
import { securityHeaders, securityTxt } from './headers.mjs';
import { metaSource } from './meta.mjs';
import { fileHashes } from './hashes.mjs';

const port = Number(process.argv[2] || process.env.PORT || 3000);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };
const GENERATED = { '/robots.txt': robotsTxt, '/sitemap.xml': sitemapXml, '/.well-known/security.txt': securityTxt, '/js/games/meta.js': metaSource };

createServer(async (req, res) => {
  // the same security headers as dist/_headers, so a CSP violation also shows up in the tests
  for (const [k, v] of Object.entries(securityHeaders())) res.setHeader(k, v);
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (GENERATED[path]) { res.writeHead(200, { 'Content-Type': types[extname(path)], 'Cache-Control': 'no-cache' }); return res.end(GENERATED[path]()); }
  if (path.endsWith('/index.html')) { res.writeHead(308, { Location: path.slice(0, -10) || '/' }); return res.end(); }
  let file = normalize(join(root, path));
  if (!file.startsWith(root) || /[\\/]\.|node_modules/.test(file.slice(root.length))) { res.writeHead(404); return res.end(); }
  try {
    if ((await stat(file)).isDirectory()) {
      // like the production host: /over → /over/, so relative paths in that page work
      if (!path.endsWith('/')) { res.writeHead(308, { Location: path + '/' }); return res.end(); }
      file = join(file, 'index.html');
    }
  }
  catch { if (!extname(path)) file = join(root, 'index.html'); }
  try {
    // sw.js with a fresh cache version, just like in dist/: so the browser picks up every change
    const body = file === join(root, 'sw.js') ? swSource(fileHashes()) : file === join(root, 'index.html') ? renderIndex() : await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(port, () => console.log(`Playdeck at http://localhost:${port}`));
