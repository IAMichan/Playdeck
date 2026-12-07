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
