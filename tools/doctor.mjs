#!/usr/bin/env node
/* Is this machine ready to work on Playdeck?  npm run doctor  (or node tools/doctor.mjs [--no-port])
   Checks, and prints a fix for everything that is not right:
   - the Node.js version against "engines" in package.json;
   - the dev tools (devDependencies) are installed in exactly the pinned version, so `npm ci` is not needed;
   - the Playwright browsers the tests use (chromium, webkit) are downloaded;
   - port 3000 (npm start) and the test port (4173, or TEST_PORT) are free, or already serve Playdeck.
   Needs no npm install itself. Exit code 1 when something must be fixed, 0 with only warnings. */
import { existsSync, readFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const skipPorts = process.argv.includes('--no-port');
let failed = 0, warned = 0;

const ok = (msg) => console.log(`  ok    ${msg}`);
const warn = (msg, fix) => { warned++; console.log(`  warn  ${msg}${fix ? `\n        fix: ${fix}` : ''}`); };
const fail = (msg, fix) => { failed++; console.log(`  FAIL  ${msg}${fix ? `\n        fix: ${fix}` : ''}`); };

console.log('Playdeck doctor\n');

// 1. Node.js
const need = Number(/\d+/.exec(pkg.engines?.node || '22')[0]);
const major = Number(process.versions.node.split('.')[0]);
if (major >= need) ok(`Node.js ${process.versions.node} (needs ${need} or newer)`);
else fail(`Node.js ${process.versions.node} is too old; Playdeck needs ${need} or newer`, `install Node.js ${need} LTS from https://nodejs.org, or with nvm: nvm install ${need} && nvm use ${need}`);

// 2. dev tools, in the exact pinned version
const installed = (name) => {
  try { return JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8')).version; } catch { return null; }
};
const deps = Object.entries(pkg.devDependencies || {});
const missing = deps.filter(([name]) => !installed(name));
const stale = deps.filter(([name, want]) => installed(name) && installed(name) !== want);
if (!missing.length && !stale.length) ok(`dev tools installed: ${deps.map(([n, v]) => `${n}@${v}`).join(', ')}`);
for (const [name, want] of missing) fail(`${name}@${want} is not installed`, 'npm ci');
for (const [name, want] of stale) fail(`${name} is ${installed(name)}, package.json pins ${want}`, 'npm ci   (installs exactly what package-lock.json says)');

// 3. Playwright browsers
if (installed('@playwright/test')) {
  try {
    const pw = await import('@playwright/test');
    for (const [name, project] of [['chromium', 'chromium'], ['webkit', 'webkit-mobile']]) {
      let path = '';
      try { path = pw[name].executablePath(); } catch {}
      if (path && existsSync(path)) ok(`Playwright ${name} is downloaded (project ${project})`);
      else if (name === 'chromium') fail('Playwright chromium is not downloaded; the tests cannot run', 'npx playwright install chromium   (on a fresh Linux machine: npx playwright install --with-deps chromium)');
      else warn(`Playwright ${name} is not downloaded; only needed for --project=${project}`, `npx playwright install ${name}   (on Linux: npx playwright install --with-deps ${name})`);
    }
  } catch (e) {
    fail(`Playwright could not be loaded: ${e.message}`, 'npm ci');
  }
} else console.log('  skip  Playwright browsers (install the dev tools first)');

// 4. ports
/** Free when nothing answers on localhost (IPv4 or IPv6) and we can listen on it ourselves. */
const answers = (port, host) => new Promise((resolve) => {
  const c = connect({ port, host });
  c.setTimeout(1000, () => { c.destroy(); resolve(false); });
  c.once('connect', () => { c.destroy(); resolve(true); });
  c.once('error', () => resolve(false));
});
const free = async (port) => {
  if ((await answers(port, '127.0.0.1')) || (await answers(port, '::1'))) return false;
  return new Promise((resolve) => {
    const s = createServer();
    s.once('error', () => resolve(false));
    s.once('listening', () => s.close(() => resolve(true)));
    s.listen(port);
  });
};
/** What answers on this port: a Playdeck server (tools/serve.mjs) or something else. */
const whoIs = async (port) => {
  try {
    const r = await fetch(`http://localhost:${port}/sw.js`, { signal: AbortSignal.timeout(2000) });
    return r.ok && /const VERSION = /.test(await r.text()) ? 'playdeck' : 'other';
  } catch { return 'other'; }
};
if (!skipPorts) {
  const testPort = Number(process.env.TEST_PORT) || 4173;
  for (const [port, what, flag] of [[3000, 'npm start', 'node tools/serve.mjs 3001'], [testPort, 'the Playwright tests', `TEST_PORT=${testPort + 1} npx playwright test`]]) {
    if (await free(port)) ok(`port ${port} is free (${what})`);
    else if ((await whoIs(port)) === 'playdeck') warn(`port ${port} already runs a Playdeck server (${what}); fine if it serves this checkout`, `stop it, or use another port: ${flag}`);
    else fail(`port ${port} is in use by another program (${what})`, `stop that program, or use another port: ${flag}${process.platform === 'win32' ? '' : `   (see what uses it: lsof -i :${port})`}`);
  }
}

console.log(failed ? `\n${failed} problem${failed > 1 ? 's' : ''} to fix${warned ? `, ${warned} warning${warned > 1 ? 's' : ''}` : ''}.` : `\nAll set${warned ? ` (${warned} warning${warned > 1 ? 's' : ''})` : ''}. Start the app with: npm start`);
process.exitCode = failed ? 1 : 0;
