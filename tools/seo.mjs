#!/usr/bin/env node
/* Vult de welkomstpagina in index.html met de echte spellen, zodat zoekmachines ze als gewone HTML zien:
   - de spelkaarten en de tegels bovenaan (tussen <!-- spellen:start/end --> en <!-- tegels:start/end -->)
   - een ItemList met alle spellen als structured data (<!-- jsonld:start/end -->)
   - elk <span data-count> met het aantal spellen
   In de repository blijven de markeringen leeg; tools/build.mjs en tools/serve.mjs vullen ze, net als de
   cacheversie. Zo botsen pull requests met een nieuw spel hier niet. Los draaien: node tools/seo.mjs */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { root } from './version.mjs';

export const SITE_URL = 'https://playdeck.infaris.app/';
const CAT_COLOR = { Logica: 'var(--c-logica)', Puzzel: 'var(--c-puzzel)', Woord: 'var(--c-woord)', Arcade: 'var(--c-arcade)', Bord: 'var(--c-bord)', Kaart: 'var(--c-kaart)', Kennis: 'var(--c-kennis)' };
const HERO = ['moorddoku', 'sudoku', 'woordjacht', 'slang', 'vieropeenrij', 'solitaire', 'quiz', 'memory', 'zeeslag', 'pesten', 'nonogram', 'reversi'];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const read = (f) => readFileSync(join(root, f), 'utf8');

/** Naam, categorie, beschrijving en tegel van elk spel, zonder de spellen te starten. */
export function games() {
  const meta = [];
  const grab = (g) => { if (g && g.id && !meta.some((m) => m.id === g.id)) meta.push(g); return g; }; // zoals de echte motor: spellen passen het teruggegeven object soms nog aan
  const App = { register: grab, registerBoardGame: grab };
  const ctx = vm.createContext({ window: { App }, self: {}, App, console, crypto: globalThis.crypto });
  for (const f of ['js/core/rng.js', 'js/shell/gameart.js', 'js/games/registry.js']) vm.runInContext(read(f), ctx, { filename: f });
  const ids = ctx.self.PLAYDECK_GAMES || [];
  for (const id of ids) {
    try { vm.runInContext(read(`js/games/${id}.js`), ctx, { filename: id }); }
    catch (e) { console.warn(`let op: ${id}.js niet gelezen voor de welkomstpagina (${e.message})`); }
  }
  const rank = Object.fromEntries(ids.map((id, i) => [id, i]));
  return meta.sort((a, b) => (rank[a.id] ?? 999) - (rank[b.id] ?? 999))
    .map((g) => ({ id: g.id, name: g.name, cat: g.cat, desc: g.desc, art: g.art || (App.GAME_ART || {})[g.id] || null, icon: g.icon }));
}

const tile = (g, cls) => g.art
  ? `<div class="gi art ${cls || ''}"><svg viewBox="0 0 48 48" aria-hidden="true">${g.art}</svg></div>`
  : `<div class="gi ${cls || ''}" style="--c:${CAT_COLOR[g.cat] || 'var(--muted)'}"><svg viewBox="0 0 24 24" aria-hidden="true">${g.icon || ''}</svg></div>`;

export const cardHtml = (g) => `<a class="card" href="#/${g.id}" data-cat="${esc(g.cat)}">${tile(g)}` +
  `<div><h3>${esc(g.name)}</h3><p>${esc(g.desc)}</p></div>` +
  `<div class="meta"><span class="lp-cat" style="--c:${CAT_COLOR[g.cat] || 'var(--muted)'}">${esc(g.cat)}</span></div></a>`;

function heroHtml(list) {
  const pick = HERO.map((id) => list.find((g) => g.id === id)).filter(Boolean);
  for (const g of list) { if (pick.length >= 12) break; if (!pick.includes(g)) pick.push(g); }
  return pick.slice(0, 12).map((g, i) => `<a class="lp-tile-link" href="#/${g.id}" title="${esc(g.name)}" aria-label="Speel ${esc(g.name)}">` +
    tile(g, 'lp-tile').replace('<div ', `<div style="--i:${i}" `) + '</a>').join('');
}

function jsonLd(list) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Spellen in Playdeck',
    numberOfItems: list.length,
    itemListElement: list.map((g, i) => ({
      '@type': 'ListItem', position: i + 1,
      item: { '@type': 'VideoGame', name: g.name, description: g.desc, genre: g.cat, inLanguage: 'nl', url: SITE_URL + '#/' + g.id, isAccessibleForFree: true, gamePlatform: 'Webbrowser' },
    })),
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

const fill = (html, name, content) => html.replace(new RegExp(`(<!-- ${name}:start -->)[\\s\\S]*?(<!-- ${name}:end -->)`), `$1${content}$2`);

/** index.html zoals hij gepubliceerd wordt. */
export function renderIndex(html = read('index.html')) {
  const list = games();
  let out = fill(html, 'spellen', list.map(cardHtml).join(''));
  out = fill(out, 'tegels', heroHtml(list));
  out = fill(out, 'jsonld', jsonLd(list));
  return out.replace(/(<span data-count>)\d*(<\/span>)/g, `$1${list.length}$2`);
}

/** robots.txt en sitemap.xml: alleen de startpagina, de rest van de app zit achter # en is één pagina. */
export const robotsTxt = () => `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`;
export const sitemapXml = (date = new Date().toISOString().slice(0, 10)) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  `  <url><loc>${SITE_URL}</loc><lastmod>${date}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>\n</urlset>\n`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const list = games();
  console.log(`${list.length} spellen voor de welkomstpagina: ${list.map((g) => g.name).join(', ')}`);
}
