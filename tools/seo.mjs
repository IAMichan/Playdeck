#!/usr/bin/env node
/* Fills the welcome page in index.html with the real games, so search engines see them as plain HTML:
   - the game cards and the tiles at the top (between <!-- games:start/end --> and <!-- tiles:start/end -->)
   - an ItemList with all games as structured data (<!-- jsonld:start/end -->)
   - every <span data-count> with the number of games
   The HTML is English (the default language); js/shell/welcome.js re-renders cards and tile names for Dutch.
   In the repository the markers stay empty; tools/build.mjs and tools/serve.mjs fill them, just like the
   cache version. That way pull requests with a new game don't conflict here. Run on its own: node tools/seo.mjs */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { root } from './version.mjs';

export const SITE_URL = 'https://playdeck.infaris.app/';
const CAT_COLOR = { Logica: 'var(--c-logica)', Puzzel: 'var(--c-puzzel)', Woord: 'var(--c-woord)', Arcade: 'var(--c-arcade)', Bord: 'var(--c-bord)', Kaart: 'var(--c-kaart)', Kennis: 'var(--c-kennis)' };
/** English category labels, as in App.CATS (js/core/registry.js); the keys are internal. */
const CAT_LABEL = { Logica: 'Logic', Puzzel: 'Puzzle', Woord: 'Words', Arcade: 'Arcade', Bord: 'Board', Kaart: 'Cards', Kennis: 'Trivia' };
const catLabel = (c) => CAT_LABEL[c] || c;
const HERO = ['murderdoku', 'sudoku', 'word-hunt', 'snake', 'four-in-a-row', 'solitaire', 'quiz', 'memory', 'sea-battle', 'crazy-eights', 'nonogram', 'reversi'];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const read = (f) => readFileSync(join(root, f), 'utf8');

/** Name, category, description and tile of every game (in English), without starting the games. */
export function games() {
  const meta = [];
  const grab = (g) => { if (g && g.id && !meta.some((m) => m.id === g.id)) meta.push(g); return g; }; // like the real engine: games sometimes still modify the returned object
  const App = { register: grab, registerBoardGame: grab, lang: 'en', locale: 'en-GB', T: (en) => en, catLabel, withoutLang: (o) => o };
  const ctx = vm.createContext({ window: { App }, self: {}, App, console, crypto: globalThis.crypto });
  for (const f of ['js/core/rng.js', 'js/shell/gameart.js', 'js/games/registry.js']) vm.runInContext(read(f), ctx, { filename: f });
  const ids = ctx.self.PLAYDECK_GAMES || [];
  for (const name of ctx.self.PLAYDECK_DATA || []) vm.runInContext(read(`js/data/${name}.js`), ctx, { filename: name });
  for (const id of ids) {
    try { vm.runInContext(read(`js/games/${id}.js`), ctx, { filename: id }); }
    catch (e) { console.warn(`note: ${id}.js not read for the welcome page (${e.message})`); }
  }
  const rank = Object.fromEntries(ids.map((id, i) => [id, i]));
  return meta.sort((a, b) => (rank[a.id] ?? 999) - (rank[b.id] ?? 999))
    .map((g) => ({ id: g.id, name: g.name, cat: g.cat, desc: g.desc, art: g.art || (App.GAME_ART || {})[g.id] || null, icon: g.icon, by: g.by, added: g.added, changes: g.changes }));
}

const tile = (g, cls) => g.art
  ? `<div class="gi art ${cls || ''}"><svg viewBox="0 0 48 48" aria-hidden="true">${g.art}</svg></div>`
  : `<div class="gi ${cls || ''}" style="--c:${CAT_COLOR[g.cat] || 'var(--muted)'}"><svg viewBox="0 0 24 24" aria-hidden="true">${g.icon || ''}</svg></div>`;

export const cardHtml = (g) => `<a class="card" href="#/${g.id}" data-cat="${esc(g.cat)}">${tile(g)}` +
  `<div><h3>${esc(g.name)}</h3><p>${esc(g.desc)}</p></div>` +
  `<div class="meta"><span class="lp-cat" style="--c:${CAT_COLOR[g.cat] || 'var(--muted)'}">${esc(catLabel(g.cat))}</span></div></a>`;

function heroHtml(list) {
  const pick = HERO.map((id) => list.find((g) => g.id === id)).filter(Boolean);
  for (const g of list) { if (pick.length >= 12) break; if (!pick.includes(g)) pick.push(g); }
  return pick.slice(0, 12).map((g, i) => `<a class="lp-tile-link" href="#/${g.id}" title="${esc(g.name)}" aria-label="Play ${esc(g.name)}">` +
    tile(g, 'lp-tile').replace('<div ', `<div style="--i:${i}" `) + '</a>').join('');
}

function jsonLd(list) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Games in Playdeck',
    numberOfItems: list.length,
    itemListElement: list.map((g, i) => ({
      '@type': 'ListItem', position: i + 1,
      item: { '@type': 'VideoGame', name: g.name, description: g.desc, genre: catLabel(g.cat), inLanguage: 'en', url: SITE_URL + '#/' + g.id, isAccessibleForFree: true, gamePlatform: 'Web browser' },
    })),
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

const fill = (html, name, content) => html.replace(new RegExp(`(<!-- ${name}:start -->)[\\s\\S]*?(<!-- ${name}:end -->)`), `$1${content}$2`);

/** index.html as it is published. */
export function renderIndex(html = read('index.html')) {
  const list = games();
  let out = fill(html, 'games', list.map(cardHtml).join(''));
  out = fill(out, 'tiles', heroHtml(list));
  out = fill(out, 'jsonld', jsonLd(list));
  return out.replace(/(<span data-count>)\d*(<\/span>)/g, `$1${list.length}$2`);
}

/** robots.txt and sitemap.xml: only the start page; the rest of the app sits behind # and is a single page. */
export const robotsTxt = () => `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`;
export const sitemapXml = (date = new Date().toISOString().slice(0, 10)) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  `  <url><loc>${SITE_URL}</loc><lastmod>${date}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>\n</urlset>\n`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const list = games();
  console.log(`${list.length} games for the welcome page: ${list.map((g) => g.name).join(', ')}`);
}
