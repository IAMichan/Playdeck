# Bundled third-party code and content

Playdeck itself is licensed under the MIT License (see `LICENSE`). These files come from others and keep their own
licence. The app shows them under Settings → Credits (`#/credits`), except the public-domain ENABLE word list.

## Code

| File | Project | License |
| --- | --- | --- |
| `js/vendor/qrcode.js` | [QR Code Generator for JavaScript](https://github.com/kazuhikoarase/qrcode-generator), Kazuhiko Arase | MIT |
| `js/vendor/jsqr.js` | [jsQR](https://github.com/cozmo/jsQR), Cosmo Wolfe | Apache License 2.0 |
| `fonts/nunito-*.woff2` | [Nunito](https://github.com/googlefonts/nunito), Vernon Adams and the Nunito project authors | SIL Open Font License 1.1 |

The code files are included unmodified and are excluded from linting and code scanning.

## Word lists

| File | Source | License |
| --- | --- | --- |
| `js/data/dict-en.js`, `js/data/dict-en-x.js` | The ENABLE word list | Public domain |
| `js/data/dict-nl.js`, `js/data/words-common.js` and the Dutch word lists in the word games | Compiled from the [wordfreq](https://github.com/rspeer/wordfreq) frequency list (Robyn Speer) and checked against the [OpenTaal](https://www.opentaal.org) word list (Stichting OpenTaal) | wordfreq: MIT (code), CC BY-SA 4.0 (data); OpenTaal: BSD / CC BY 3.0 |

A game that builds on someone else's work (inspiration, sounds, a word list) thanks them in its `credits` field, which
the app shows with the game.
