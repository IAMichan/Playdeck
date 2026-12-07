import { readFileSync } from 'node:fs';

/** Alle spel-id's uit de registry, zodat elk nieuw spel automatisch getest wordt. */
export const gameIds = [...readFileSync(new URL('../js/games/registry.js', import.meta.url), 'utf8').matchAll(/^\s*'([a-z0-9-]+)',/gm)].map((m) => m[1]);

/** Verzamelt paginafouten en console-errors (zonder ruis van externe beacons of offline-verzoeken). */
export function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/cloudflareinsights|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text());
  });
  return errors;
}

/** Slaat de uitleg bij de eerste keer spelen over. */
export async function skipIntros(page) {
  await page.addInitScript((ids) => ids.forEach((id) => localStorage.setItem('speelkamer:seen:' + id, 'true')), gameIds);
}
