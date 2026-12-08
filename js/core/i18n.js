/* Language: English is the default, Dutch can be chosen in Settings.
   Use App.T('English', 'Nederlands') everywhere, so each text sits next to its translation.
   The language is picked at startup; switching reloads the app (App.setLang). */
(function () {
  'use strict';
  const App = (window.App = window.App || {});
  const KEY = App.legacy.PREFIX + 'lang'; // same prefix as App.store
  const LANGS = { en: 'English', nl: 'Nederlands' };
  let lang = 'en';
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (LANGS[v]) lang = v;
  } catch (e) {}
  // ?lang=nl or ?lang=en in a link (the static game pages, tools/pages.mjs): use that language from now on, and drop the
  // parameter from the address (keeping the rest and the hash), so a reload or the language button doesn't flip it back.
  // Only a known language is used; any other value is just removed.
  try {
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) {
      const q = url.searchParams.get('lang');
      if (typeof LANGS[q] === 'string') { // a known language, never 'toString' and the like
        lang = q;
        try { localStorage.setItem(KEY, JSON.stringify(q)); } catch (_err) { /* private mode: only for this visit */ }
      }
      url.searchParams.delete('lang');
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    }
  } catch (_err) { /* no URL or history: keep the stored language */ }
  // css/welcome.css keeps the English welcome page hidden until js/shell/welcome.js has made it Dutch (js/boot.js sets this
  // before the first paint, from storage or a ?lang= link)
  if (lang === 'nl') document.documentElement.dataset.lang = 'nl';
  else delete document.documentElement.dataset.lang;

  App.LANGS = LANGS;
  App.lang = lang;
  /** Locale for numbers and dates. */
  App.locale = lang === 'nl' ? 'nl-NL' : 'en-GB';
  /** Pick the text for the active language. Falls back to English if the Dutch text is missing. */
  App.T = (en, nl) => (lang === 'nl' && nl != null ? nl : en);
  /** Switch language: save and reload, so all texts (including those of games) are rebuilt. */
  App.setLang = (l) => {
    if (!LANGS[l] || l === lang) return;
    try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) {}
    location.reload();
  };
  /** Game options without the content language ('lang'): it only decides which words/questions a duel uses,
      and does not belong in record keys or labels. */
  App.withoutLang = (o) => { const r = Object.assign({}, o); delete r.lang; return r; };
  document.documentElement.lang = lang;
})();
