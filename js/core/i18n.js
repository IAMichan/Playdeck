/* Taal: Engels is de standaard, Nederlands kan in Instellingen.
   Gebruik overal App.T('English', 'Nederlands'): de tekst staat zo naast zijn vertaling.
   De taal wordt bij het opstarten gekozen; wisselen herlaadt de app (App.setLang). */
(function () {
  'use strict';
  const App = (window.App = window.App || {});
  const KEY = 'speelkamer:lang'; // zelfde voorvoegsel als App.store
  const LANGS = { en: 'English', nl: 'Nederlands' };
  let lang = 'en';
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (LANGS[v]) lang = v;
  } catch (e) {}

  App.LANGS = LANGS;
  App.lang = lang;
  /** Locale voor getallen en datums. */
  App.locale = lang === 'nl' ? 'nl-NL' : 'en-GB';
  /** Kies de tekst voor de actieve taal. Ontbreekt de Nederlandse tekst, dan Engels. */
  App.T = (en, nl) => (lang === 'nl' && nl != null ? nl : en);
  /** Taal wisselen: opslaan en herladen, zodat alle teksten (ook van spellen) opnieuw worden opgebouwd. */
  App.setLang = (l) => {
    if (!LANGS[l] || l === lang) return;
    try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) {}
    location.reload();
  };
  /** Spelopties zonder de inhoudstaal ('lang'): die bepaalt alleen welke woorden/vragen een duel gebruikt,
      en hoort niet in recordsleutels of labels. */
  App.withoutLang = (o) => { const r = Object.assign({}, o); delete r.lang; return r; };
  document.documentElement.lang = lang;
})();
