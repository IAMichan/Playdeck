# Bijdragen aan Playdeck

Leuk dat je wilt helpen! Nieuwe spellen, levels, verbeteringen en bugfixes zijn welkom.

## Zo begin je

```bash
git clone https://github.com/IAMichan/playdeck.git && cd playdeck
npm ci                      # alleen ontwikkeltools: Biome en Playwright
npm start                   # http://localhost:3000
```

De app zelf heeft geen build-stap en geen dependencies: gewone JavaScript-bestanden in de browser.

## Een nieuw spel

```bash
node tools/new-game.mjs ruimteschip "Ruimteschip" Arcade
```

Dat maakt `js/games/ruimteschip.js` en zet het spel in de registry. Het spelcontract staat in `js/core/registry.js`, en `ctx` (de enige API die een spel gebruikt) in `js/core/context.js`.

## Voor je een pull request opent

```bash
git fetch origin && git rebase origin/main   # bijwerken met main, dan blijft de pull request mergebaar
node tools/check.mjs        # syntax, registry en offline-cache
npm run lint                # Biome
npx playwright install chromium && npm test -- --project=chromium
```

De cacheversie van de service worker hoef je niet bij te werken: die staat niet in de repository maar wordt bij de build berekend (`tools/version.mjs`). Laat `const VERSION = 'dev';` in `sw.js` staan.

## Merge conflicts voorkomen

- Houd een pull request klein en over één onderwerp; hoe korter hij openstaat, hoe minder kans op conflicten.
- Werk je branch bij met `git rebase origin/main` (of `git merge origin/main`) voordat je om review vraagt en als GitHub een conflict meldt.
- Nieuw spel: voeg alleen je eigen regel toe aan `js/games/registry.js` (dat doet `tools/new-game.mjs`). Botst die regel met een ander nieuw spel, houd dan beide regels.
- Pas geen code aan die je pull request niet nodig heeft: geen herformattering, hernoeming of opruimwerk in bestanden waar je verder niets doet.

CI draait voor elke pull request:

- controle en lint
- elk spel op desktop (Chromium) en telefoon (WebKit, iPhone)
- een Dichtbij-wedstrijd tussen twee browsers zonder internet
- de offline-modus
- CodeQL

Na de merge zet Infaris Hosting `main` automatisch live. De workflow **Live** test daarna de echte site.

## Afspraken

- Teksten in de app zijn Nederlands.
- Geen externe scripts, trackers of CDN's: de app moet volledig offline werken.
- Kleine, gerichte pull requests met een korte uitleg en bij UI-wijzigingen een screenshot.
- Door bij te dragen ga je akkoord met de [MIT-licentie](LICENSE) en de [gedragscode](CODE_OF_CONDUCT.md).
