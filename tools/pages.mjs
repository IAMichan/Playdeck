#!/usr/bin/env node
/* Static pages for search engines, generated from the games themselves (tools/catalog.mjs):
   - /games/ and /games/<id>/            English: a hub with every game, and one page per game
   - /nl/spellen/ and /nl/spellen/<id>/  the same in Dutch
   - /404.html (noindex), /sitemap.xml (every page with its hreflang alternates) and /llms.txt
   Every page is plain HTML: no JavaScript at all, the site CSP, its own title, description, canonical, hreflang pair,
   Open Graph and JSON-LD. The "Play" button opens the game in the app in the language of the page (/?lang=en#/<id>,
   /?lang=nl#/<id>); the brand and breadcrumb go to the start page itself (/), so only the app buttons carry ?lang=.
   Nothing here is in the repository: tools/build.mjs writes it into dist/, tools/serve.mjs serves it on the fly.
   Run on its own: node tools/pages.mjs (lists what it generates). */
import { fileURLToPath } from 'node:url';
import { catalog, authors, changes, contributors, lastChange } from './catalog.mjs';
import { metaCsp } from './headers.mjs';

export const SITE_URL = 'https://playdeck.infaris.app/';
const ORIGIN = SITE_URL.slice(0, -1);
export const REPO = 'https://github.com/IAMichan/playdeck';
const OG_IMAGE = SITE_URL + 'icons/og.png';

/** Where everything lives, per language. Paths are root-absolute, so they work in every folder.
    `app` and `play` open the app in the language of the page (js/core/i18n.js saves it and drops ?lang= from the address);
    the brand and breadcrumb link to `/` itself, the canonical start page. */
export const ROUTES = {
  en: { hub: '/games/', game: (id) => `/games/${id}/`, app: '/?lang=en', play: (id) => `/?lang=en#/${id}`, locale: 'en_GB', dates: 'en-GB' },
  nl: { hub: '/nl/spellen/', game: (id) => `/nl/spellen/${id}/`, app: '/?lang=nl', play: (id) => `/?lang=nl#/${id}`, locale: 'nl_NL', dates: 'nl-NL' },
};
const HOME = '/';
const OTHER = { en: 'nl', nl: 'en' };
const LANG_NAME = { en: 'English', nl: 'Nederlands' };

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** JSON-LD inside <script>: '<' never closes the script. */
export const ldJson = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
const t = (L, en, nl) => (L === 'nl' ? nl : en);
const abs = (path) => ORIGIN + path;
const ghUrl = (name) => 'https://github.com/' + encodeURIComponent(name);
const range = (min, max) => (min === max ? String(min) : `${min}–${max}`);
const sentence = (s) => { s = String(s || '').trim(); return s && !/[.!?…]$/.test(s) ? s + '.' : s; };
const joinList = (L, a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + t(L, ' and ', ' en ') + a[a.length - 1]);
const day = (L, d) => new Date(d + 'T12:00:00Z').toLocaleDateString(ROUTES[L].dates, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** The game tile: its illustration, else its line icon in the category colour. */
export const tile = (g, cls = '') => g.art
  ? `<div class="${['gi art', cls].filter(Boolean).join(' ')}"><svg viewBox="0 0 48 48" aria-hidden="true">${g.art}</svg></div>`
  : `<div class="${['gi', cls].filter(Boolean).join(' ')}" style="--c:${g.catColor || 'var(--muted)'}"><svg viewBox="0 0 24 24" aria-hidden="true">${g.icon || ''}</svg></div>`;

/* ---------- help: trusted repository HTML, but only an allow-list reaches the static pages ---------- */
const HELP_TAGS = new Set(['p', 'h3', 'h4', 'ul', 'ol', 'li', 'b', 'strong', 'i', 'em', 'br', 'code', 'kbd']);
const HELP_STYLE = /^color:\s*var\(--[a-z0-9-]+\)$/;
/** { html, issues }: the help with every tag outside the allow-list dropped (its text stays) and stray < > & escaped. */
export function cleanHelp(src) {
  const issues = [];
  const text = (s) => s.replace(/&(?!(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let out = '', last = 0;
  for (const m of String(src || '').matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^<>]*)>/g)) {
    out += text(src.slice(last, m.index));
    last = m.index + m[0].length;
    const [, close, name, rest] = m, tag = name.toLowerCase();
    if (!HELP_TAGS.has(tag)) { issues.push(`<${close}${tag}> is not allowed`); continue; }
    if (close) { out += `</${tag}>`; continue; }
    const attrs = rest.replace(/\/\s*$/, '').trim();
    const style = /^style\s*=\s*"([^"]*)"$/.exec(attrs);
    if (attrs && !(style && HELP_STYLE.test(style[1].trim()))) issues.push(`<${tag} ${attrs}>: only style="color:var(--…)" is allowed`);
    out += style && HELP_STYLE.test(style[1].trim()) ? `<${tag} style="${esc(style[1].trim())}">` : `<${tag}>`;
  }
  out += text(String(src || '').slice(last));
  return { html: out.trim(), issues };
}

/* ---------- texts ---------- */
const CAT_INTRO = {
  logic: ['Number and logic puzzles: fill the grid by reasoning, never by guessing.', 'Cijfer- en logicapuzzels: vul het raster door te redeneren, nooit door te gokken.'],
  puzzle: ['Calm puzzles with tiles, blocks and pictures, for a few minutes or an hour.', 'Rustige puzzels met tegels, blokken en plaatjes, voor even tussendoor of een uur lang.'],
  words: ['Word games in English and Dutch: find, guess and build words, alone or with a group.', 'Woordspellen in het Nederlands en Engels: woorden zoeken, raden en bouwen, alleen of met een groep.'],
  arcade: ['Quick action games for sharp reflexes and high scores.', 'Snelle actiespellen voor scherpe reflexen en hoge scores.'],
  board: ['Classic board games against the computer, a friend on the same device, or online.', 'Klassieke bordspellen tegen de computer, een vriend op hetzelfde toestel of online.'],
  cards: ['Card games with a standard deck: patience on your own or a game with others.', 'Kaartspellen met een gewoon kaartspel: patience voor jezelf of een potje met anderen.'],
  trivia: ['Quizzes and party games about general knowledge, for one player or the whole table.', 'Quizzen en partyspellen over algemene kennis, voor één speler of de hele tafel.'],
};

/** Facts about a game, as [label, value] rows. */
function facts(L, g) {
  const mp = g.multiplayer ? (typeof g.multiplayer === 'object' ? g.multiplayer : {}) : null;
  const yes = t(L, 'Yes', 'Ja'), no = t(L, 'No', 'Nee');
  const onDevice = g.players && g.computer ? t(L, `1 against the computer, or ${range(g.players.min, g.players.max)} on one device`, `1 tegen de computer, of ${range(g.players.min, g.players.max)} op één toestel`)
    : g.players ? t(L, `${range(g.players.min, g.players.max)} on one device`, `${range(g.players.min, g.players.max)} op één toestel`)
    : g.computer ? t(L, '1, alone or against the computer', '1, alleen of tegen de computer')
    : mp && mp.devicesOnly ? t(L, 'Each player on their own device', 'Elke speler op een eigen toestel') : t(L, '1 (solo)', '1 (alleen)');
  // g.net is what the lobby offers (App.netRange in js/core/registry.js)
  const net = g.net, devices = net && range(net.min, net.max);
  const together = !net ? no
    : net.kind === 'race' ? `${yes}, ${t(L, `a race on ${devices} devices`, `een race op ${devices} toestellen`)}`
    : net.nearbyOnly ? `${yes}, ${t(L, `${devices} devices, Nearby only`, `${devices} toestellen, alleen Dichtbij`)}`
    : net.max === 2 ? `${yes}, ${t(L, 'two devices', 'twee toestellen')}` : `${yes}, ${t(L, `${devices} devices`, `${devices} toestellen`)}`;
  return [
    [t(L, 'Category', 'Categorie'), g.catLabel],
    [t(L, 'Players', 'Spelers'), onDevice],
    [t(L, 'Nearby and Online', 'Dichtbij en Online'), together],
    [t(L, 'At your pace (take turns over days)', 'Op je gemak (om de beurt, over dagen)'), g.async ? yes : no],
    [t(L, 'Daily challenge', 'Dagelijkse uitdaging'), g.daily ? yes : no],
    [t(L, 'Levels', 'Levels'), g.levels ? t(L, `${g.levels} levels with stars`, `${g.levels} levels met sterren`) : no],
    [t(L, 'Duels via link or QR code', 'Duels via link of QR-code'), g.duel ? yes : no],
    [t(L, 'Achievements', 'Prestaties'), g.achievements.length ? String(g.achievements.length) : no],
    [t(L, 'Works offline', 'Werkt offline'), net ? t(L, 'Yes (Online play needs internet)', 'Ja (Online spelen heeft internet nodig)') : yes],
    [t(L, 'Price', 'Prijs'), t(L, 'Free, no ads, no account needed', 'Gratis, geen advertenties, geen account nodig')],
  ];
}

/** Players for JSON-LD and the description: { min, max } over one device and every device together. */
function playerCount(g) {
  const mp = g.multiplayer ? (typeof g.multiplayer === 'object' ? g.multiplayer : {}) : null;
  const min = g.computer ? 1 : g.players ? g.players.min : mp && mp.devicesOnly ? mp.min || 2 : 1;
  const max = Math.max(g.players ? g.players.max : 1, mp ? mp.max || 2 : 0, g.net ? g.net.max : 0);
  return { min, max };
}

/** ~50-60 characters, unique per game and language. */
export function gameTitle(L, g) {
  const long = `${g.name} – ${t(L, 'play free online, even offline', 'gratis online spelen, ook offline')} | Playdeck`;
  return long.length <= 62 ? long : `${g.name} – ${t(L, 'free online game', 'gratis online spel')} | Playdeck`;
}

/** ~120-160 characters: the game's own description plus what makes it worth playing. */
export function gameDescription(L, g) {
  const n = playerCount(g);
  const feats = [];
  if (g.computer) feats.push(t(L, 'a computer opponent', 'een computertegenstander'));
  if (g.levels) feats.push(t(L, `${g.levels} levels`, `${g.levels} levels`));
  if (g.daily) feats.push(t(L, 'a daily challenge', 'een dagelijkse uitdaging'));
  if (g.net) feats.push(g.net.nearbyOnly ? t(L, 'Nearby play', 'spelen via Dichtbij') : t(L, 'Nearby and Online play', 'spelen via Dichtbij en Online'));
  else if (n.max > 1) feats.push(t(L, `${range(n.min, n.max)} players`, `${range(n.min, n.max)} spelers`));
  const tails = [t(L, 'Works offline, no account, no ads.', 'Werkt offline, geen account, geen advertenties.'), t(L, 'Free and offline.', 'Gratis en offline.'), ''];
  for (let k = Math.min(2, feats.length); k >= 0; k--) {
    const play = t(L, 'Play free in your browser', 'Speel gratis in je browser') + (k ? t(L, ' with ', ' met ') + joinList(L, feats.slice(0, k)) : '') + '.';
    for (const tail of tails) {
      const s = [sentence(g.desc), play, tail].filter(Boolean).join(' ');
      if (s.length <= 160) return s;
    }
  }
  return sentence(g.desc).slice(0, 160);
}

/* ---------- page frame ---------- */
function head(L, { title, desc, path, alt, noindex, ld }) {
  const R = ROUTES[L];
  const hreflang = alt ? [['en', alt.en], ['nl', alt.nl], ['x-default', alt.en]].map(([l, p]) => `<link rel="alternate" hreflang="${l}" href="${esc(abs(p))}">`).join('\n  ') : '';
  return `<!DOCTYPE html>
<html lang="${L}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta http-equiv="Content-Security-Policy" content="${metaCsp().replace(/[&"<>]/g, (c) => esc(c))}">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
${noindex ? '  <meta name="robots" content="noindex, follow">' : `  <link rel="canonical" href="${esc(abs(path))}">
  ${hreflang}
  <meta name="robots" content="index, follow, max-image-preview:large">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Playdeck">
  <meta property="og:locale" content="${R.locale}">
  <meta property="og:locale:alternate" content="${ROUTES[OTHER[L]].locale}">
  <meta property="og:url" content="${esc(abs(path))}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:image" content="${OG_IMAGE}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(t(L, 'Playdeck: free games in one app', 'Playdeck: gratis spellen in één app'))}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(desc)}">
  <meta name="twitter:image" content="${OG_IMAGE}">
  <meta name="twitter:image:alt" content="${esc(t(L, 'Playdeck: free games in one app', 'Playdeck: gratis spellen in één app'))}">`}
  <meta name="theme-color" content="#F4ECDD" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#131117" media="(prefers-color-scheme: dark)">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/icons/apple-180.png">
  <link rel="stylesheet" href="/css/app.css">
  <link rel="stylesheet" href="/css/toy.css">
  <link rel="stylesheet" href="/css/page.css">
${ld ? '  ' + ldJson(ld) + '\n' : ''}</head>`;
}

function topbar(L, alt, cta) {
  const R = ROUTES[L], O = OTHER[L];
  const lang = alt ? `<a class="btn sm pg-lang" href="${esc(alt[O])}" hreflang="${O}" lang="${O}" title="${LANG_NAME[O]}" aria-label="${LANG_NAME[O]}">${O.toUpperCase()}</a>` : '';
  return `<a class="pg-skip" href="#main">${t(L, 'Skip to content', 'Naar de inhoud')}</a>
  <header class="topbar">
    <div class="wrap">
      <a class="brand" href="${HOME}"><span class="ui-art brand-mark"><img src="/icons/icon.svg" alt="" width="32" height="32"></span>Playdeck</a>
      <nav class="pg-nav" aria-label="${t(L, 'Main menu', 'Hoofdmenu')}"><a href="${R.hub}">${t(L, 'All games', 'Alle spellen')}</a></nav>
      <div class="spacer"></div>
      ${lang}
      <a class="btn primary sm" href="${esc(cta.href)}">${esc(cta.label)}</a>
    </div>
  </header>`;
}

function crumbs(L, items) {
  return `<nav class="pg-crumbs" aria-label="${t(L, 'Breadcrumb', 'Kruimelpad')}"><ol>` +
    items.map(([name, href], i) => (i === items.length - 1 ? `<li aria-current="page">${esc(name)}</li>` : `<li><a href="${esc(href)}">${esc(name)}</a></li>`)).join('') + '</ol></nav>';
}
const breadcrumbLd = (id, items) => ({
  '@type': 'BreadcrumbList', '@id': id,
  itemListElement: items.map(([name, , url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url })),
});

function footer(L) {
  return `<footer class="foot pg-foot">
      <span>${t(L, `Playdeck · open source under the <a href="${REPO}/blob/main/LICENSE" rel="noopener">MIT license</a>`, `Playdeck · open source onder de <a href="${REPO}/blob/main/LICENSE" rel="noopener">MIT-licentie</a>`)}</span>
      <span class="pg-foot-links">
        <a href="${ROUTES.en.hub}" hreflang="en" lang="en">All games</a>
        <a href="${ROUTES.nl.hub}" hreflang="nl" lang="nl">Alle spellen</a>
        <a href="${REPO}" rel="noopener">GitHub</a>
        <a href="${REPO}/blob/main/CONTRIBUTING.md" rel="noopener">${t(L, 'Add a game', 'Voeg een spel toe')}</a>
        <a href="${esc(ROUTES[L].app)}">${t(L, 'Open Playdeck', 'Open Playdeck')}</a>
      </span>
    </footer>`;
}

const page = (L, opts, main) => `${head(L, opts)}
<body class="pg">
  ${topbar(L, opts.alt, opts.cta)}
  <main id="main" class="wrap pg-main" tabindex="-1">
    ${main}
    ${footer(L)}
  </main>
</body>
</html>
`;

const card = (L, g, h = 'h3') => `<a class="card" href="${ROUTES[L].game(g.id)}">${tile(g)}<div><${h}>${esc(g.name)}</${h}><p>${esc(g.desc)}</p></div>` +
  `<div class="meta"><span class="pg-cat" style="--c:${g.catColor || 'var(--muted)'}">${esc(g.catLabel)}</span></div></a>`;

const SITE_NODE = { '@type': 'WebSite', '@id': SITE_URL + '#website', url: SITE_URL, name: 'Playdeck' };

/* ---------- one game ---------- */
/** 4-8 other games: the same category first, then games that play alike (multiplayer, daily) from elsewhere. */
function related(list, g) {
  const same = list.filter((x) => x.cat === g.cat && x.id !== g.id);
  const out = same.slice(0, 8);
  if (out.length < 4) {
    const alike = (x) => !!x.net === !!g.net && x.daily === g.daily;
    out.push(...list.filter((x) => x.id !== g.id && !out.includes(x) && alike(x)).slice(0, 6 - out.length));
  }
  return out;
}

export function gamePage(L, g, list) {
  const R = ROUTES[L], url = abs(R.game(g.id));
  const alt = { en: ROUTES.en.game(g.id), nl: ROUTES.nl.game(g.id) };
  const title = gameTitle(L, g), desc = gameDescription(L, g);
  const play = R.play(g.id), playLabel = t(L, `Play ${g.name}`, `Speel ${g.name}`);
  const makers = authors(g), others = contributors(g), log = changes(g), updated = lastChange(g);
  const n = playerCount(g);
  const help = cleanHelp(g.help).html;
  const items = [['Playdeck', HOME, SITE_URL], [t(L, 'Games', 'Spellen'), R.hub, abs(R.hub)], [g.name, R.game(g.id), url]];
  const person = (name) => ({ '@type': 'Person', name, url: ghUrl(name) });
  const modes = [n.min === 1 && 'https://schema.org/SinglePlayer', n.max > 1 && 'https://schema.org/MultiPlayer'].filter(Boolean);
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      SITE_NODE,
      {
        '@type': 'WebPage', '@id': url + '#webpage', url, name: title, description: desc, inLanguage: L,
        isPartOf: { '@id': SITE_URL + '#website' }, breadcrumb: { '@id': url + '#breadcrumb' }, mainEntity: { '@id': url + '#game' },
        ...(g.added ? { datePublished: g.added } : {}), ...(updated ? { dateModified: updated } : {}),
      },
      {
        '@type': 'VideoGame', '@id': url + '#game', name: g.name, description: g.desc, url, image: OG_IMAGE,
        genre: g.catLabel, gamePlatform: ['Web browser', 'PC', 'Mobile'], applicationCategory: 'GameApplication', operatingSystem: 'Any (web browser)',
        playMode: modes, numberOfPlayers: { '@type': 'QuantitativeValue', minValue: n.min, maxValue: n.max },
        inLanguage: L, isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR', url: abs(play) },
        ...(makers.length ? { author: makers.map(person) } : {}), ...(others.length ? { contributor: others.map(person) } : {}),
        ...(g.added ? { datePublished: g.added } : {}), ...(updated ? { dateModified: updated } : {}),
        isPartOf: { '@id': SITE_URL + '#app' },
      },
      breadcrumbLd(url + '#breadcrumb', items),
    ],
  };
  const rel = related(list, g);
  const madeBy = makers.length ? makers.map((m) => `<a href="${ghUrl(m)}" rel="noopener">${esc(m)}</a>`).join(', ') : t(L, 'the Playdeck community', 'de Playdeck-community');
  const credit = [
    `<p>${t(L, 'Made by', 'Gemaakt door')} ${madeBy}${g.added ? `${t(L, ', added on ', ', toegevoegd op ')}<time datetime="${esc(g.added)}">${day(L, g.added)}</time>` : ''}.` +
      (others.length ? ` ${t(L, 'Improved by', 'Verbeterd door')} ${others.map((m) => `<a href="${ghUrl(m)}" rel="noopener">${esc(m)}</a>`).join(', ')}.` : '') + '</p>',
    g.credits ? `<p>${esc(g.credits)}</p>` : '',
    log.length ? `<h3>${t(L, 'Recent changes', 'Recente wijzigingen')}</h3><ul class="pg-log">` +
      log.slice(0, 5).map((c) => `<li><time datetime="${esc(c.date)}">${day(L, c.date)}</time> ${esc(c.what)}</li>`).join('') + '</ul>' : '',
  ].join('');
  const main = `${crumbs(L, items)}
    <section class="pg-hero">
      ${tile(g, 'pg-art')}
      <div class="pg-hero-copy">
        <span class="pg-cat" style="--c:${g.catColor || 'var(--muted)'}">${esc(g.catLabel)}</span>
        <h1>${esc(g.name)}</h1>
        <p class="pg-lead">${esc(g.desc)}</p>
        <div class="pg-cta"><a class="btn primary lg" href="${esc(play)}">${esc(playLabel)}</a></div>
        <p class="pg-note">${t(L, 'Free in your browser · no account · no ads · works offline', 'Gratis in je browser · geen account · geen advertenties · werkt offline')}</p>
      </div>
    </section>
    <div class="pg-cols">
      <section class="pg-sec pg-help" aria-labelledby="h-help">
        <h2 id="h-help">${t(L, 'How to play', 'Zo speel je')}</h2>
        ${help || `<p>${esc(g.desc)}</p>`}
      </section>
      <aside class="pg-sec" aria-labelledby="h-facts">
        <h2 id="h-facts">${t(L, 'Facts', 'Feiten')}</h2>
        <dl class="pg-facts">${facts(L, g).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      </aside>
    </div>
    ${g.achievements.length ? `<section class="pg-sec" aria-labelledby="h-ach">
      <h2 id="h-ach">${t(L, 'Achievements', 'Prestaties')}</h2>
      <ul class="pg-ach">${g.achievements.map((a) => `<li><b>${esc(a.name)}</b> <span>${esc(a.desc)}</span></li>`).join('')}</ul>
    </section>` : ''}
    <section class="pg-sec" aria-labelledby="h-credits">
      <h2 id="h-credits">${t(L, 'Who made it', 'Wie maakte het')}</h2>
      ${credit}
      <p>${t(L, `Playdeck is open source: <a href="${REPO}/blob/main/js/games/${esc(g.id)}.js" rel="noopener">read the code of ${esc(g.name)}</a> or <a href="${REPO}/blob/main/CONTRIBUTING.md" rel="noopener">add your own game</a>.`,
        `Playdeck is open source: <a href="${REPO}/blob/main/js/games/${esc(g.id)}.js" rel="noopener">lees de code van ${esc(g.name)}</a> of <a href="${REPO}/blob/main/CONTRIBUTING.md" rel="noopener">voeg je eigen spel toe</a>.`)}</p>
    </section>
    <section class="pg-sec" aria-labelledby="h-more">
      <h2 id="h-more">${rel.every((x) => x.cat === g.cat) ? t(L, `More games in ${g.catLabel}`, `Meer spellen in de categorie ${g.catLabel}`) : t(L, `More games like ${g.name}`, `Meer spellen zoals ${g.name}`)}</h2>
      <div class="grid">${rel.map((x) => card(L, x)).join('')}</div>
      <p class="pg-all"><a href="${R.hub}">${t(L, `All ${list.length} games`, `Alle ${list.length} spellen`)} →</a></p>
    </section>
    <section class="pg-final" aria-label="${esc(playLabel)}">
      <span class="ui-art mt-art"><img src="/icons/icon.svg" alt="" width="44" height="44"></span>
      <div><b>${esc(playLabel)}</b><small>${t(L, 'Right in your browser, nothing to download', 'Direct in je browser, zonder downloaden')}</small></div>
      <a class="btn primary" href="${esc(play)}">${t(L, 'Play now', 'Speel nu')}</a>
    </section>`;
  return page(L, { title, desc, path: R.game(g.id), alt, ld, cta: { href: play, label: playLabel } }, main);
}

/* ---------- the hub ---------- */
export function hubTitle(L, n) {
  return t(L, `${n} free online games: puzzle, word & board games | Playdeck`, `${n} gratis spellen: puzzels, woord- en bordspellen | Playdeck`);
}
export function hubDescription(L, list) {
  const names = ['sudoku', 'murderdoku', 'solitaire', 'chess', 'four-in-a-row'].map((id) => list.find((g) => g.id === id)).filter(Boolean).map((g) => g.name);
  return t(L, `All ${list.length} games in Playdeck with rules and tips: ${names.join(', ')} and more. Free, no account, no ads, works offline.`,
    `Alle ${list.length} spellen in Playdeck met uitleg: ${names.join(', ')} en meer. Gratis, geen account, geen advertenties, werkt offline.`);
}

export function hubPage(L, C) {
  const R = ROUTES[L], list = C.games, url = abs(R.hub);
  const alt = { en: ROUTES.en.hub, nl: ROUTES.nl.hub };
  const title = hubTitle(L, list.length), desc = hubDescription(L, list);
  const items = [['Playdeck', HOME, SITE_URL], [t(L, 'Games', 'Spellen'), R.hub, url]];
  const cats = Object.keys(C.cats).filter((c) => list.some((g) => g.cat === c));
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      SITE_NODE,
      {
        '@type': 'CollectionPage', '@id': url + '#webpage', url, name: title, description: desc, inLanguage: L,
        isPartOf: { '@id': SITE_URL + '#website' }, breadcrumb: { '@id': url + '#breadcrumb' }, mainEntity: { '@id': url + '#games' },
        dateModified: list.map(lastChange).filter(Boolean).sort().pop(),
      },
      {
        '@type': 'ItemList', '@id': url + '#games', name: t(L, 'Games in Playdeck', 'Spellen in Playdeck'), numberOfItems: list.length,
        itemListElement: list.map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(R.game(g.id)), name: g.name })),
      },
      breadcrumbLd(url + '#breadcrumb', items),
    ],
  };
  const main = `${crumbs(L, items)}
    <section class="pg-intro">
      <h1>${t(L, `All ${list.length} games`, `Alle ${list.length} spellen`)}</h1>
      <p class="pg-lead">${t(L,
        `Playdeck has ${list.length} free games in one app: logic puzzles, word games, arcade, board games, card games and trivia. Play alone, together on one device, with someone next to you without internet (Nearby) or online against friends. Every game works offline after your first visit, without an account and without ads.`,
        `Playdeck heeft ${list.length} gratis spellen in één app: logicapuzzels, woordspellen, arcade, bordspellen, kaartspellen en kennisspellen. Speel alleen, samen op één toestel, met iemand naast je zonder internet (Dichtbij) of online tegen vrienden. Elk spel werkt offline na je eerste bezoek, zonder account en zonder advertenties.`)}</p>
      <div class="pg-cta"><a class="btn primary lg" href="${esc(R.app)}">${t(L, 'Open Playdeck', 'Open Playdeck')}</a></div>
      <nav class="chips pg-chips" aria-label="${t(L, 'Categories', 'Categorieën')}">${cats.map((c) => `<a class="chip" href="#${c}" style="--c:${C.cats[c].color}"><span class="sw"></span>${esc(C.cats[c].label)}<span class="n">${list.filter((g) => g.cat === c).length}</span></a>`).join('')}</nav>
    </section>
    ${cats.map((c) => `<section class="pg-sec" id="${c}" aria-labelledby="h-${c}">
      <h2 id="h-${c}"><span class="pg-cat" style="--c:${C.cats[c].color}">${esc(C.cats[c].label)}</span></h2>
      ${CAT_INTRO[c] ? `<p class="pg-cat-intro">${esc(t(L, ...CAT_INTRO[c]))}</p>` : ''}
      <div class="grid">${list.filter((g) => g.cat === c).map((g) => card(L, g)).join('')}</div>
    </section>`).join('\n    ')}`;
  return page(L, { title, desc, path: R.hub, alt, ld, cta: { href: R.app, label: t(L, 'Play now', 'Speel nu') } }, main);
}

/* ---------- 404 ---------- */
export function notFoundPage() {
  const main = `<section class="pg-intro">
      <h1>Page not found</h1>
      <p class="pg-lead">This address doesn't exist (any more). All games are in the app and on the games page.</p>
      <p class="pg-lead" lang="nl">Deze pagina bestaat niet (meer). Alle spellen staan in de app en op de spellenpagina.</p>
      <div class="pg-cta">
        <a class="btn primary lg" href="/">Open Playdeck</a>
        <a class="btn lg" href="${ROUTES.en.hub}">All games</a>
        <a class="btn lg" href="${ROUTES.nl.hub}" hreflang="nl" lang="nl">Alle spellen</a>
      </div>
    </section>`;
  return page('en', { title: 'Page not found | Playdeck', desc: 'This page does not exist. Open Playdeck or see all games.', noindex: true, cta: { href: '/', label: 'Play now' } }, main);
}

/* ---------- sitemap and llms.txt ---------- */
/** Every indexable URL with its alternates and a lastmod that only moves when the content does (no build date). */
export function sitemapEntries(C = catalog()) {
  const newest = C.en.games.map(lastChange).filter(Boolean).sort().pop() || null;
  const pair = (en, nl) => ({ en: abs(en), nl: abs(nl) });
  const out = [{ loc: SITE_URL, lastmod: newest }];
  const hub = pair(ROUTES.en.hub, ROUTES.nl.hub);
  out.push({ loc: hub.en, lastmod: newest, alt: hub }, { loc: hub.nl, lastmod: newest, alt: hub });
  for (const g of C.en.games) {
    const p = pair(ROUTES.en.game(g.id), ROUTES.nl.game(g.id)), lastmod = lastChange(g);
    out.push({ loc: p.en, lastmod, alt: p }, { loc: p.nl, lastmod, alt: p });
  }
  return out;
}

export function sitemapXml(C = catalog()) {
  const link = (l, href) => `<xhtml:link rel="alternate" hreflang="${l}" href="${esc(href)}"/>`;
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    sitemapEntries(C).map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}` +
      (u.alt ? link('en', u.alt.en) + link('nl', u.alt.nl) + link('x-default', u.alt.en) : '') + '</url>').join('\n') + '\n</urlset>\n';
}

/** llms.txt (llmstxt.org): a plain summary with links, for answer engines. */
export function llmsTxt(C = catalog()) {
  const list = C.en.games;
  const cats = Object.keys(C.en.cats).filter((c) => list.some((g) => g.cat === c));
  return [
    '# Playdeck', '',
    `> Playdeck is a free, open-source (MIT) web app with ${list.length} games: logic puzzles, word games, arcade, board games, card games and trivia. ` +
      'It runs in the browser and installs as an app (PWA), works fully offline after the first visit, needs no account and has no ads. ' +
      'Play alone, together on one device, on two devices without internet (Nearby, WebRTC) or online against friends. English and Dutch.', '',
    `- [Open the app](${SITE_URL})`,
    `- [All games, with rules](${abs(ROUTES.en.hub)})`,
    `- [Alle spellen, in het Nederlands](${abs(ROUTES.nl.hub)})`,
    `- [Source code on GitHub](${REPO})`,
    `- [README](${REPO}/blob/main/README.md): how it works, self-hosting`,
    `- [CONTRIBUTING](${REPO}/blob/main/CONTRIBUTING.md): add a game with a single file`, '',
    '## Games', '',
    ...cats.flatMap((c) => [`### ${C.en.cats[c].label}`, '', ...list.filter((g) => g.cat === c).map((g) => `- [${g.name}](${abs(ROUTES.en.game(g.id))}): ${sentence(g.desc)}`), '']),
  ].join('\n');
}

/* ---------- everything ---------- */
let memo = null;
/** { 'games/index.html': html, 'games/sudoku/index.html': html, ..., '404.html', 'sitemap.xml', 'llms.txt' }: paths as in dist/. */
export function staticFiles() {
  const C = catalog();
  if (memo && memo.C === C) return memo.files;
  const files = {};
  for (const L of Object.keys(ROUTES)) {
    const R = ROUTES[L], list = C[L].games;
    files[R.hub.slice(1) + 'index.html'] = hubPage(L, C[L]);
    for (const g of list) files[R.game(g.id).slice(1) + 'index.html'] = gamePage(L, g, list);
  }
  files['404.html'] = notFoundPage();
  files['sitemap.xml'] = sitemapXml(C);
  files['llms.txt'] = llmsTxt(C);
  memo = { C, files };
  return files;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const t0 = Date.now(), files = staticFiles();
  console.log(`${Object.keys(files).length} static files in ${Date.now() - t0} ms`);
  for (const [f, s] of Object.entries(files).slice(0, 4)) console.log(`  ${f} (${(s.length / 1024).toFixed(1)} KB)`);
}
