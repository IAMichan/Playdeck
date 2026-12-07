/* Welkomstpagina: de eerste pagina voor nieuwe bezoekers en zoekmachines (#welkom in index.html).
   De inhoud staat als gewone HTML in index.html (tools/seo.mjs vult de spellen in bij de build);
   dit bestand maakt hem interactief met de bouwstenen van de app en regelt wisselen naar de app.
   - <html data-view="welkom|app"> bepaalt wat zichtbaar is; het inlinescript in index.html kiest bij het laden.
   - #/welkom opent hem opnieuw; "Speel nu" en elk spel gaan naar de app. */
(function (App) {
  'use strict';
  const { h, icon, store } = App;
  const S = App.shell;
  const el = document.getElementById('welkom');
  const html = document.documentElement;
  const TITLE = document.title;
  let built = false;

  S.welkom = {
    active: () => html.dataset.view === 'welkom',
    show() {
      build();
      html.dataset.view = 'welkom';
      document.title = TITLE;
      window.scrollTo(0, 0);
    },
    /** Naar de app; daarna slaat het startscherm de welkomstpagina voortaan over. */
    hide() {
      if (!S.welkom.active()) return;
      html.dataset.view = 'app';
      store.set('welkom', true);
      window.scrollTo(0, 0);
    },
  };
  if (!el) return;

  /* ---------- opbouwen met de bouwstenen van de app ---------- */
  let filter = 'Alles';
  const grid = el.querySelector('#wk-games');
  const chips = el.querySelector('#wk-cats');

  const card = (g) => h('a', { class: 'card', href: '#/' + g.id, dataset: { cat: g.cat } },
    S.gameIcon(g),
    h('div', null, h('h3', null, g.name), h('p', null, g.desc)),
    h('div', { class: 'meta' }, h('span', { class: 'lp-cat', style: { '--c': App.CATS[g.cat].color } }, g.cat)));

  function renderChips() {
    const counts = { Alles: App.games.length };
    App.games.forEach((g) => { counts[g.cat] = (counts[g.cat] || 0) + 1; });
    const cats = ['Alles', ...Object.keys(App.CATS).filter((c) => counts[c])];
    chips.replaceChildren(...cats.map((c) => h('button', {
      class: 'chip' + (filter === c ? ' active' : ''), type: 'button', 'aria-pressed': String(filter === c),
      onclick: () => { filter = c; renderChips(); renderGames(); },
    }, App.CATS[c] ? h('span', { class: 'sw', style: { background: App.CATS[c].color } }) : null, c, h('span', { class: 'n' }, counts[c]))));
  }
  function renderGames() {
    grid.replaceChildren(...App.games.filter((g) => filter === 'Alles' || g.cat === filter).map(card));
  }
  const paintTheme = () => el.querySelector('#wk-theme').replaceChildren(icon(S.theme.current() === 'dark' ? 'sun' : 'moon'));

  function build() {
    if (built) return;
    built = true;
    el.querySelectorAll('[data-art]').forEach((n) => n.replaceChildren(...S.art(n.dataset.art).childNodes));
    el.querySelectorAll('[data-count]').forEach((n) => { n.textContent = App.games.length; });
    renderChips();
    renderGames();
    paintTheme();
  }

  /* ---------- interactie ---------- */
  el.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (a && a.hasAttribute('data-play')) {
      e.preventDefault();
      S.welkom.hide();
      S.go('#/');
      return;
    }
    // ankers binnen de pagina: scrollen zonder de router (die luistert naar de hash)
    const href = a && a.getAttribute('href');
    if (href && /^#wk-/.test(href)) {
      e.preventDefault();
      const t = document.getElementById(href.slice(1));
      if (t) { t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); if (href === '#wk-inhoud') t.focus({ preventScroll: true }); }
    }
  });
  el.querySelector('#wk-theme').addEventListener('click', () => { S.theme.toggle(); paintTheme(); S.render(); });

  App.ready.then(() => { if (S.welkom.active()) build(); });
})(window.App);
