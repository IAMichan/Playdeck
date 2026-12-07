/* Landing page: uses the app's own building blocks (App.h, S.art, S.gameIcon and the CSS),
   and reads the games live from js/games/registry.js. So a new game shows up here automatically.
   The games are not started: App.register only captures name, category, description and tile. */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const ids = self.PLAYDECK_GAMES || [];
  const meta = [];
  const grab = (g) => { if (g && g.id && !meta.some((m) => m.id === g.id)) meta.push(g); return g; }; // like the real engine: games sometimes still modify the returned object
  App.register = grab;
  App.registerBoardGame = grab;

  /* ---------- language: English in the HTML, Dutch from this table (same setting as the app) ---------- */
  const NL = {
    skip: 'Naar de inhoud', nav: 'Hoofdmenu', 'nav.games': 'Spellen', 'nav.play': 'Zo speel je',
    lang: 'English', source: 'Broncode op GitHub', theme: 'Thema', 'theme.toggle': 'Thema wisselen', play: 'Speel nu',
    'hero.pill': 'Open source · iedereen kan spellen toevoegen',
    'hero.title': '<span class="lp-n" data-count>28</span> spellen.<br>Eén app.<br><span>Ook zonder internet.</span>',
    'hero.text': 'Puzzels, woordspellen, arcade, bord- en kaartspellen. Speel alleen, samen op één toestel, met iemand naast je zonder internet of online tegen vrienden.',
    'hero.play': 'Speel nu, gratis', 'hero.build': 'Bouw mee',
    'fact.account': 'Geen account', 'fact.ads': 'Geen advertenties', 'fact.offline': 'Werkt offline', mit: 'MIT-licentie',
    'mode.solo': 'Niveaus, records, levels met sterren en prestaties', daily: 'Dagelijkse uitdaging',
    'mode.daily': 'Elke dag dezelfde puzzels voor iedereen', 'mode.duel': 'Daag iemand uit met een link of QR-code',
    party: 'Spelavond', 'mode.party': '2 tot 8 spelers op één toestel, met podium', nearby: 'Dichtbij',
    'mode.nearby': 'Twee toestellen via QR, zonder internet', 'mode.online': 'Vrienden, live potjes en ranglijsten',
    'games.title': 'Alle spellen', 'games.more': '<span data-count>28</span> en er komen er meer bij', 'games.filter': 'Filter op categorie',
    'add.title': 'Jouw spel hier?', 'add.text': 'Playdeck is open source. Voeg je eigen spel toe met één bestand.',
    'oss.tag': 'MIT-licentie · voor iedereen', 'oss.title': 'Van iedereen, voor iedereen. Bouw mee.',
    'oss.text': 'Alle code van Playdeck staat openbaar op GitHub. Je mag hem lezen, aanpassen, zelf hosten en verbeteren. Nieuwe spellen, levels, verbeteringen en bugfixes zijn welkom.',
    'oss.code': 'Bekijk de code', term: "Terminal met de commando's om een spel toe te voegen",
    'term.1': '# 1. Haal de code op en start lokaal', 'term.2': '# 2. Maak je eigen spel', 'term.3': '# 3. Controleer en klaar',
    'steps.title': 'Een spel toevoegen in drie stappen',
    'steps.1': 'Maak het spel aan', 'steps.1t': 'Eén commando maakt <code>js/games/&lt;id&gt;.js</code> en zet het in de lijst.',
    'steps.2': 'Bouw het in <code>mount(root, ctx)</code>', 'steps.2t': 'Gewone JavaScript, zonder framework of build-stap. <code>ctx</code> geeft je knoppen, timers, canvas, geluid en seeded toeval.',
    'steps.3': 'Open een pull request', 'steps.3t': 'Na de merge staat je spel live, voor iedereen.',
    'free.title': 'Dit krijgt je spel automatisch', 'free.home': 'Plek op het startscherm', 'free.xp': 'XP, niveaus en records',
    'free.ach': 'Prestaties', 'free.duel': 'Duels via link of QR', 'free.lb': 'Ranglijsten', 'free.theme': 'Licht en donker',
    'join.title': 'Doe mee', 'join.game': 'Voeg een spel toe', 'join.gamet': 'Lees de handleiding en het spelcontract',
    'join.idea': 'Deel een idee', 'join.ideat': 'Geen programmeur? Stel een spel of level voor',
    'join.bug': 'Meld een bug', 'join.bugt': 'Iets klopt niet? Laat het weten',
    'join.host': 'Host het zelf', 'join.hostt': 'Een statische site, geen server nodig',
    'faq.title': 'Goed om te weten',
    'faq.1q': 'Wat kost Playdeck?', 'faq.1a': 'Niets. Playdeck is gratis, zonder advertenties en zonder aankopen in de app.',
    'faq.2q': 'Hoe installeer ik het als app?', 'faq.2a': 'Open Playdeck in je browser. Op iPhone en iPad kies je Delen en dan Zet op beginscherm. Op Android en in Chrome of Edge op de computer kies je Installeren in het menu.',
    'faq.3q': 'Werkt het echt zonder internet?', 'faq.3a': 'Ja. Na het eerste bezoek staan alle spellen op je toestel. Alleen Online en Vrienden hebben internet nodig. Dichtbij werkt via hetzelfde wifi-netwerk of de hotspot van een telefoon, ook zonder internet.',
    'faq.4q': 'Wat gebeurt er met mijn gegevens?', 'faq.4a': 'Je voortgang en profielen staan alleen op je eigen toestel. Er zijn geen trackers. Voor Online wordt een anoniem account aangemaakt, zonder e-mail of wachtwoord.',
    'faq.5q': 'Mag ik de code gebruiken voor mijn eigen project?', 'faq.5a': 'Ja. Playdeck valt onder de MIT-licentie: je mag de code gebruiken, aanpassen en verspreiden, zolang de licentietekst erbij blijft.',
    'final.title': 'Klaar voor een potje?', 'final.text': '<span data-count>28</span> spellen, direct in je browser',
    foot: 'Playdeck · open source onder de <a href="https://github.com/IAMichan/playdeck/blob/main/LICENSE" rel="noopener">MIT-licentie</a>',
    'foot.contrib': 'Bijdragen', 'foot.sec': 'Beveiliging', 'foot.app': 'Naar de app',
    title: 'Playdeck: tientallen spellen, gratis en open source',
    desc: 'Puzzels, woordspellen, arcade, bord- en kaartspellen in één app. Speel alleen, samen, zonder internet of online. Gratis, zonder reclame en open source: iedereen kan spellen toevoegen.',
  };
  if (App.lang === 'nl') {
    // static, trusted strings from the table above
    document.querySelectorAll('[data-i18n]').forEach((el) => { const v = NL[el.dataset.i18n]; if (v != null) el.innerHTML = v; });
    document.querySelectorAll('[data-i18n-attr]').forEach((el) => el.dataset.i18nAttr.split(';').forEach((pair) => {
      const [attr, key] = pair.split(':');
      if (NL[key] != null) el.setAttribute(attr, NL[key]);
    }));
    document.title = NL.title;
    document.querySelector('meta[name="description"]').setAttribute('content', NL.desc);
  }
  const langBtn = document.getElementById('lang');
  langBtn.textContent = App.lang === 'nl' ? 'EN' : 'NL';
  langBtn.addEventListener('click', () => App.setLang(App.lang === 'nl' ? 'en' : 'nl'));

  const setCount = (n) => document.querySelectorAll('[data-count]').forEach((el) => { el.textContent = n; });
  setCount(ids.length);

  /* ---------- illustrated icons from the app ---------- */
  document.querySelectorAll('[data-art]').forEach((el) => {
    const art = S.art(el.dataset.art);
    el.replaceChildren(...art.childNodes);
  });

  /* ---------- theme: same setting as in the app ---------- */
  const KEY = App.legacy.PREFIX + 'theme';
  const themeBtn = document.getElementById('theme');
  const paintTheme = () => themeBtn.replaceChildren(icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'));
  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { /* private mode */ }
    paintTheme();
  });
  paintTheme();

  /* ---------- top bar gets a border when scrolling, like in the app ---------- */
  const top = document.querySelector('.topbar');
  const onScroll = () => top.classList.toggle('scrolled', scrollY > 4);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- games ---------- */
  const grid = document.getElementById('games');
  const chips = document.getElementById('cats');
  const hero = document.getElementById('hero-tiles');
  const ALL = 'all'; // internal filter value, like in the app
  let filter = ALL;

  const card = (g, i) => h('a', { class: 'card', href: '../#/' + g.id, style: { animationDelay: Math.min(i * 18, 300) + 'ms' } },
    S.gameIcon(g),
    h('div', null, h('h3', null, g.name), h('p', null, g.desc)),
    h('div', { class: 'meta' }, h('span', { class: 'lp-cat', style: { '--c': (App.CATS[g.cat] || {}).color } }, App.catLabel(g.cat))));

  function renderGames() {
    grid.replaceChildren(...meta.filter((g) => filter === ALL || g.cat === filter).map(card));
  }

  function renderChips() {
    const counts = { [ALL]: meta.length };
    meta.forEach((g) => { counts[g.cat] = (counts[g.cat] || 0) + 1; });
    const cats = [ALL, ...Object.keys(App.CATS).filter((c) => counts[c])];
    chips.replaceChildren(...cats.map((c) => h('button', {
      class: 'chip' + (filter === c ? ' active' : ''), type: 'button', 'aria-pressed': String(filter === c),
      onclick: () => { filter = c; renderChips(); renderGames(); },
    }, App.CATS[c] ? h('span', { class: 'sw', style: { background: App.CATS[c].color } }) : null, c === ALL ? App.T('All', 'Alles') : App.catLabel(c), h('span', { class: 'n' }, counts[c]))));
  }

  function renderHero() {
    // a fixed selection from as many categories as possible, topped up to 12 tiles
    const want = ['murderdoku', 'sudoku', 'word-hunt', 'snake', 'four-in-a-row', 'solitaire', 'quiz', 'memory', 'sea-battle', 'crazy-eights', 'nonogram', 'reversi'];
    const pick = want.map((id) => meta.find((m) => m.id === id)).filter(Boolean);
    for (const g of meta) { if (pick.length >= 12) break; if (!pick.includes(g)) pick.push(g); }
    hero.replaceChildren(...pick.slice(0, 12).map((g, i) => {
      const t = S.gameIcon(g, 'lp-tile');
      t.style.setProperty('--i', i);
      t.title = g.name;
      return t;
    }));
  }

  function load(id) {
    return new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = '../js/games/' + id + '.js';
      s.async = false;
      s.onload = s.onerror = () => resolve();
      document.head.appendChild(s);
    });
  }

  Promise.all(ids.map(load)).then(() => {
    const rank = Object.fromEntries(ids.map((id, i) => [id, i]));
    meta.sort((a, b) => (rank[a.id] ?? 999) - (rank[b.id] ?? 999));
    setCount(meta.length || ids.length);
    renderHero();
    renderChips();
    renderGames();
  });
})(window.App);
