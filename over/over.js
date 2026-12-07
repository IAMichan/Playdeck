/* Landingspagina: gebruikt de bouwstenen van de app zelf (App.h, S.art, S.gameIcon en de CSS),
   en leest de spellen live uit js/games/registry.js. Een nieuw spel verschijnt hier dus vanzelf.
   De spellen worden niet gestart: App.register vangt alleen naam, categorie, beschrijving en tegel op. */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const ids = self.PLAYDECK_GAMES || [];
  const meta = [];
  const grab = (g) => { if (g && g.id && !meta.some((m) => m.id === g.id)) meta.push(g); return g; }; // zoals de echte motor: spellen passen het teruggegeven object soms nog aan
  App.register = grab;
  App.registerBoardGame = grab;

  const setCount = (n) => document.querySelectorAll('[data-count]').forEach((el) => { el.textContent = n; });
  setCount(ids.length);

  /* ---------- geïllustreerde iconen uit de app ---------- */
  document.querySelectorAll('[data-art]').forEach((el) => {
    const art = S.art(el.dataset.art);
    el.replaceChildren(...art.childNodes);
  });

  /* ---------- thema: zelfde instelling als in de app ---------- */
  const KEY = 'speelkamer:theme';
  const themeBtn = document.getElementById('theme');
  const paintTheme = () => themeBtn.replaceChildren(icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'));
  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { /* privémodus */ }
    paintTheme();
  });
  paintTheme();

  /* ---------- topbalk krijgt een rand bij scrollen, zoals in de app ---------- */
  const top = document.querySelector('.topbar');
  const onScroll = () => top.classList.toggle('scrolled', scrollY > 4);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- spellen ---------- */
  const grid = document.getElementById('games');
  const chips = document.getElementById('cats');
  const hero = document.getElementById('hero-tiles');
  let filter = 'Alles';

  const card = (g, i) => h('a', { class: 'card', href: '../#/' + g.id, style: { animationDelay: Math.min(i * 18, 300) + 'ms' } },
    S.gameIcon(g),
    h('div', null, h('h3', null, g.name), h('p', null, g.desc)),
    h('div', { class: 'meta' }, h('span', { class: 'lp-cat', style: { '--c': (App.CATS[g.cat] || {}).color } }, g.cat)));

  function renderGames() {
    grid.replaceChildren(...meta.filter((g) => filter === 'Alles' || g.cat === filter).map(card));
  }

  function renderChips() {
    const counts = { Alles: meta.length };
    meta.forEach((g) => { counts[g.cat] = (counts[g.cat] || 0) + 1; });
    const cats = ['Alles', ...Object.keys(App.CATS).filter((c) => counts[c])];
    chips.replaceChildren(...cats.map((c) => h('button', {
      class: 'chip' + (filter === c ? ' active' : ''), type: 'button', 'aria-pressed': String(filter === c),
      onclick: () => { filter = c; renderChips(); renderGames(); },
    }, App.CATS[c] ? h('span', { class: 'sw', style: { background: App.CATS[c].color } }) : null, c, h('span', { class: 'n' }, counts[c]))));
  }

  function renderHero() {
    // een vaste selectie uit zoveel mogelijk categorieën, aangevuld tot 12 tegels
    const want = ['moorddoku', 'sudoku', 'woordjacht', 'slang', 'vieropeenrij', 'solitaire', 'quiz', 'memory', 'zeeslag', 'pesten', 'nonogram', 'reversi'];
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
