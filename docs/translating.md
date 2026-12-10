# Translating Playdeck

Playdeck is written in English and Dutch. Every other language comes from a translation file in
[`locales/`](../locales), so you can translate Playdeck without reading or touching any JavaScript.

Contents: [How it works](#how-it-works) · [Translate in Weblate](#translate-in-weblate) ·
[Translate with a pull request](#translate-with-a-pull-request) · [The file format](#the-file-format) ·
[Placeholders, HTML and punctuation](#placeholders-html-and-punctuation) · [Add a new language](#add-a-new-language) ·
[When a language shows up in the app](#when-a-language-shows-up-in-the-app) · [For developers](#for-developers) ·
[Limits](#limits) · [Setting up Weblate (maintainers)](#setting-up-weblate-maintainers)

## How it works

- In the code every text is written as `T('English', 'Nederlands')` ([`js/core/i18n.js`](../js/core/i18n.js)).
  English and Dutch stay there, inline.
- `npm run i18n` ([`tools/i18n.mjs`](../tools/i18n.mjs)) reads every `T()` call in `js/` and writes
  **`locales/en.json`**, the template with every English text (about 4,700), and **`locales/nl.json`**, the Dutch text
  of each one as context for translators. Both are generated: never edit them by hand.
- A translation is **`locales/<code>.json`**, for example [`locales/de.json`](../locales/de.json): the English text as
  the key, the translation as the value.
- The build turns every translation into `locales/<code>.js` and writes `locales/index.js`, the list of languages with
  their name and how much is translated. The app loads the file of the active language before anything else runs, and
  the service worker keeps every language on the device, so a translated Playdeck works offline too.
- A text without a translation is shown in English. A half-finished language is still usable.

## Translate in Weblate

Weblate is the easiest way: a web editor that shows the English text, the Dutch text as a second example, and checks
your placeholders. Once the maintainers have set up the Weblate project (see
[below](#setting-up-weblate-maintainers)), its address is linked here and in the README. Sign in, pick the language
(or ask for a new one) and translate. Weblate sends the changes back to this repository as a pull request.

Until then, translate with a pull request.

## Translate with a pull request

1. Fork the repository and open `locales/<code>.json` (or create it, see [Add a new language](#add-a-new-language)).
2. Add a line per text: the key is copied exactly from `locales/en.json`, the value is your translation.
   ```json
   {
     "Settings": "Einstellungen",
     "{n} players": "{n} Spieler"
   }
   ```
3. Unsure what a text means? Look it up in `locales/nl.json` (the Dutch version), or find where the code uses it:
   `npm run i18n -- --missing <code>` lists every text still to translate with the file and line it comes from.
4. Check your work: `npm run i18n` prints the coverage of every language and lists keys that are not (or no longer) in
   the template. `npm start` and open `http://localhost:3000/?lang=<code>` to see it in the app.
5. Open a pull request. You don't have to translate everything: start with what people see first (the home screen,
   settings, menus, the end screen) and leave the rest out. Untranslated texts stay English.

You don't need to know JavaScript, and you never need to change a `.js` file to translate.

## The file format

Monolingual JSON, the format Weblate calls **JSON file** (key-value, not nested):

- **Key**: the exact English text from `locales/en.json`, including spaces at the start or end, punctuation and
  typographic characters (`…`, `’`, `·`, `–`). If the key differs by one character, the translation is not used.
- **Value**: your translation. An empty string counts as not translated.
- Keys that are no longer in the template are ignored by the app and listed by `npm run i18n` (and as a warning by
  `node tools/check.mjs`), so they can be removed.
- The order of the keys doesn't matter; keeping the order of `locales/en.json` keeps the file tidy.

Why this format: the key is the English text itself, so a new text in the code needs no id, the template can be
generated from the code without anyone choosing names, and Weblate supports it natively with `en.json` as the
monolingual base file. Weblate shows Dutch (`nl.json`) next to it as a second language for context. Gettext `.po` would
also work, but would need a compile step and a parser in the app for no gain here.

One consequence: the same English text has one translation per language. A few short words have more than one meaning
(`"Draw"` is both a tie and drawing a card). Translate the most common meaning; `npm run i18n -- --ambiguous` lists the
texts that Dutch translates in more than one way. A developer can make such a text unambiguous in the English source.

## Placeholders, HTML and punctuation

**Placeholders** are written in curly braces and are filled in by the app: `{n}`, `{game.name}`, `{0}`. Keep every
placeholder of the English text in your translation, spelled exactly the same, and move it wherever your language
needs it:

```json
"Play {game.name} against me in Playdeck! Code: {i.code}": "Spiel {game.name} gegen mich in Playdeck! Code: {i.code}",
"You beat {d.name}'s {0}!": "Du hast {0} von {d.name} geschlagen!"
```

The name tells you what goes there (`{n}` a number, `{game.name}` a game, `{d.name}` a player); a number (`{0}`) is
something longer, often an already translated text or a score. Weblate checks that no placeholder is missing.

**Texts that start or end with a space** (`" · new"`, `"Waiting for "`) are pieces of a sentence the app glues
together. Keep the space where the English has it.

**Singular and plural** are separate texts (`" star"` and `" stars"`, `"1 game waiting for your move"` and
`"{n} games waiting for your move"`). Translate each; languages with more plural forms use the plural text for all of
them.

**HTML** in help texts (`<p>`, `<b>`, `<ul>`, `<li>`, `<kbd>`, …): keep the tags and translate the text between them.
Don't add other tags or attributes.

## Add a new language

1. Create `locales/<code>.json` with `{}` or your first translations. The code is a language code as in BCP 47:
   `de`, `fr`, `pt-BR`, `zh-Hant`. `en` and `nl` are built in and can't be added.
2. Run `npm run i18n`. The language is picked up automatically: its name in its own language (Deutsch, Français) comes
   from the browser's language data, the coverage is counted, and the build includes it. There is no list to edit.
3. In Weblate: "Start new translation" does the same.

## When a language shows up in the app

- **Settings → Language** lists English, Dutch and every language with at least **60 %** translated, with its
  percentage. With more than two languages the buttons become a drop-down.
- Below 60 % a language works but is hidden: open the app with **`?lang=<code>`** (for example
  `https://playdeck.infaris.app/?lang=de`), which selects it and keeps it, or set the developer flag in the browser
  console: `localStorage.setItem('playdeck.devLangs', 'true')` (and reload) to list every language.
- The threshold is `THRESHOLD` in [`js/core/i18n.js`](../js/core/i18n.js).
- German (`de`) currently translates the shell: home screen, settings, menus and navigation, the game bar, the end
  screen, the lobbies for Nearby and Online, and the level map. The games themselves (help, achievements, in-game
  texts) are still English, so it stays below the threshold. Help to complete it is welcome.

## For developers

- **Translatable units are the literal arguments of `T()`.** Keep each sentence whole in one `T()` call:
  `` T(`${n} games waiting`, …) `` gives the key `"{n} games waiting"`, which a translator can reorder.
  `T('Made by ') + name + T(' in ') + year` gives three loose pieces that can't be translated well.
- An expression inside a text becomes a placeholder named after it when it is a name or a property path (`n`,
  `game.name`), otherwise a number. A choice between literals (`T(n === 1 ? 'move' : 'moves', …)`) gives one key per
  branch, and so does `T(n + (n === 1 ? ' move' : ' moves'), …)`. A list (`T(['One', 'Two'], ['Een', 'Twee'])`) gives
  one key per item.
- A `T()` whose English argument is not built from literals (`T(e.en, e.nl)`) can't be extracted: the tool reports it.
  Data tables with `{ en, nl }` pairs are therefore English in other languages for now.
- After adding or changing texts, run **`npm run i18n`** and commit `locales/en.json` and `locales/nl.json`.
  `node tools/check.mjs` (and CI) fails when they are out of date. On a merge conflict in these files, `npm run sync`
  solves it (or take either side and run `npm run i18n` again).
- `App.lang` is the active language (`'en'`, `'nl'`, `'de'`, …). For content that only exists in English and Dutch
  (word lists, quiz questions, the server), use `App.lang === 'nl'` or `App.baseLang` (`'en'` or `'nl'`), never
  `App.lang === 'en' ? … : dutch`. `App.locale` is for numbers and dates.
- `App.i18n.tr(text)` translates a finished English text (the loader uses it for the metadata of lazily loaded games).
  With the developer flag on, `App.i18n.missing` collects the English texts the current visit could not translate.

## Limits

- The welcome page (`#/welcome`, static HTML in `index.html`) and the static pages for search engines
  (`/games/<id>/`, `/nl/spellen/<id>/`, [`tools/pages.mjs`](../tools/pages.mjs)) exist in English and Dutch only. A
  language of its own there means adding it to `ROUTES` in `tools/pages.mjs` and to `LANGS` in
  [`tools/catalog.mjs`](../tools/catalog.mjs) (which would need to load the catalog into its sandbox); not done yet.
- Push notifications for At your pace (written by the service worker and the server) are English or Dutch.
- Right-to-left languages are not supported yet (no `dir="rtl"`).

## Setting up Weblate (maintainers)

One component, created from this repository:

| Setting | Value |
|---|---|
| File format | JSON file |
| File mask | `locales/*.json` |
| Monolingual base language file | `locales/en.json` |
| Template for new translations | `locales/en.json` |
| Edit base file | off (it is generated by `npm run i18n`) |
| Source language | English |
| Translation flags | `placeholders:r"\{[^{}]+\}", safe-html` |
| Language filter | `^(?!en$).*$` |

- **Dutch** (`locales/nl.json`) is generated too: lock that translation in Weblate (Translation → Lock) so it only
  serves as the second language translators see. Dutch is fixed in the code.
- Let Weblate push to a branch and open pull requests; CI checks them like any other change. Review them like code:
  help texts are shown as HTML, so a translation must not add tags, attributes or links (the `safe-html` check helps). A translation changes no
  generated file, so `node tools/check.mjs` passes as is.
- Add the "Squash Git commits" add-on per language, and link the project in this document and the README.
