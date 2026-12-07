<img src="icons/icon.svg" alt="Playdeck-logo" width="96" align="right">

# Playdeck

[![CI](https://github.com/IAMichan/playdeck/actions/workflows/ci.yml/badge.svg)](https://github.com/IAMichan/playdeck/actions/workflows/ci.yml)
[![Live](https://github.com/IAMichan/playdeck/actions/workflows/live.yml/badge.svg)](https://github.com/IAMichan/playdeck/actions/workflows/live.yml)
[![CodeQL](https://github.com/IAMichan/playdeck/actions/workflows/codeql.yml/badge.svg)](https://github.com/IAMichan/playdeck/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/IAMichan/playdeck/badge)](https://scorecard.dev/viewer/?uri=github.com/IAMichan/playdeck)
[![Website](https://img.shields.io/website?url=https%3A%2F%2Fplaydeck.infaris.app&label=playdeck.infaris.app)](https://playdeck.infaris.app)
[![Licentie: MIT](https://img.shields.io/github/license/IAMichan/playdeck)](LICENSE)
<br>
[![Spellen](https://img.shields.io/badge/spellen-30-E5382B)](js/games/registry.js)
[![PWA](https://img.shields.io/badge/PWA-werkt_offline-5A0FC8?logo=pwa)](https://playdeck.infaris.app)
[![Geen dependencies](https://img.shields.io/badge/runtime_dependencies-0-brightgreen)](package.json)
[![Getest met Playwright](https://img.shields.io/badge/getest_met-Playwright-2EAD33?logo=playwright)](tests)
[![Biome](https://img.shields.io/badge/lint-Biome-60A5FA?logo=biome)](biome.json)
[![PR's welkom](https://img.shields.io/badge/PR's-welkom-brightgreen)](CONTRIBUTING.md)

Een PWA met tientallen spellen die je solo speelt, samen op één toestel, met iemand naast je zonder internet (Dichtbij), online tegen vrienden of Op je gemak: om de beurt, elk wanneer het uitkomt, met een melding als je aan zet bent. Met een dagelijkse uitdaging, duels via link/QR, niveaus, reeksen en prestaties.

Live: **https://playdeck.infaris.app** · Open source onder de [MIT-licentie](LICENSE).

Geen bundler, geen dependencies: gewone JavaScript-bestanden, direct te serveren vanaf elke statische host (`tools/build.mjs` kopieert alleen de sitebestanden naar `dist/`). Zie [CONCEPT.md](CONCEPT.md) voor het productidee.

```bash
npm start                   # lokaal draaien op http://localhost:3000 (of: npx serve .)
node tools/check.mjs        # syntax, registry en offline-cache
npm ci && npm test          # Playwright-tests (ontwikkeltools, de app zelf heeft geen dependencies)
node tools/new-game.mjs ruimteschip "Ruimteschip" Arcade   # nieuw spel aanmaken
```

## Mappen

```
index.html               welkomstpagina (gewone HTML voor nieuwe bezoekers en zoekmachines) en laadt core → games/registry.js → loader → shell
css/app.css              design tokens (licht/donker) en gedeelde componenten
css/shell.css            schermen buiten een spel (profiel, spelavond, lobby)
js/core/                 geen UI-schermen, alleen bouwstenen
  registry.js            App.register(), het spelcontract en de validatie
  store.js · utils.js · dom.js · rng.js · feedback.js · modal.js
  profile.js             profielen; alle voortgang hangt aan het actieve profiel
  progress.js            XP, niveaus, reeksen, prestaties, rivalen, dagelijkse uitdaging
  duel.js                duelcodes en delen
  context.js             ctx: de enige API die een spel gebruikt
  turnbased.js           bordspelmotor (AI, samen, Dichtbij, Online)
  net.js · qr.js         transports (Dichtbij via WebRTC + QR) en QR-codes
  online.js              koppeling met de server (vrienden, kamers, ranglijsten)
  loader.js              laadt alle spellen uit js/games/registry.js
js/games/registry.js     DE lijst met spellen (één regel per spel)
js/games/<id>.js         één bestand per spel
js/shell/                schermen: home, spel, resultaten, dagelijks, duel, profiel, spelavond, lobby
  turns.js               Op je gemak: potjes, uitnodigingen en beurtmeldingen
sw.js                    service worker; leest js/games/registry.js voor de offline-cache
server/                  databaseschema en functies voor het online deel
tools/                   new-game.mjs, check.mjs, build.mjs, version.mjs (cacheversie), seo.mjs (spellen in de welkomstpagina, robots.txt, sitemap.xml), og.mjs (deelafbeelding)
```

## Een spel toevoegen

1. `node tools/new-game.mjs <id> "<Naam>" <Categorie>` maakt `js/games/<id>.js` aan vanuit de template en zet het id in `js/games/registry.js`.
2. Bouw het spel in `mount(root, ctx)`.
3. `node tools/check.mjs` en klaar. Het spel staat op het startscherm, werkt offline en krijgt automatisch XP, records, prestaties en (met `score`) duels en ranglijsten.

### Het contract

```js
App.register({
  id: 'mijnspel',               // verplicht: kleine letters, cijfers, -
  name: 'Mijn spel',            // verplicht
  cat: 'Puzzel',                // verplicht: Logica | Puzzel | Woord | Arcade | Bord | Kaart | Kennis
  desc: 'Eén zin.',             // verplicht
  icon: '<path d="…"/>',        // verplicht: SVG-inhoud, viewBox 0 0 24 24, lijn 1.8
  mount(root, ctx) {},          // verplicht: bouw het spel in root

  help: '<p>Regels…</p>',       // uitleg (wordt de eerste keer automatisch getoond)
  css: '.mijnspel { … }',       // eigen CSS, pas ingeladen als het spel opent; prefix je klassen
  tags: 'zoekwoorden',
  badge: 'Nieuw',
  score: { unit: 'time' | 'points' | 'moves', better: 'min' | 'max' },  // → records, duels, ranglijsten
  daily: true,                  // doet mee aan de dagelijkse uitdaging (vereist score)
  duel: false,                  // duels uitzetten (staat aan als er een score is)
  players: { min: 2, max: 4 },  // spelers op één toestel; die staan dan in ctx.players
  setup: true,                  // het spel kiest zelf spelers; anders toont de shell 'Samen spelen'
  // ctx.finish in mode 'local': geef winner (index, -1 = gelijk) en liefst ranking en points mee,
  // dan telt het spel mee in de spelavond. Spellen met score doen automatisch mee als race (Dichtbij/Online).
  bestLabel: (rec) => rec.get('stat:wins', 0) + ' gewonnen',   // regel op de kaart
  achievements: [{ id: 'snel', name: 'Snel', desc: 'Win onder 1 minuut', icon: 'bolt', test: (ev) => ev.win && ev.score < 60 }],
  // ev = { game, mode, win, score, hints, options, level?, levelStars?, data? }; data = ctx.finish({ data })
  levels: {                     // levelkaart met sterren en ontgrendelen (#/<id>/levels), zie js/core/levels.js
    count: 60,
    worlds: [['Begin', 1], ['Gevorderd', 21], ['Expert', 41]],
    get: (n) => ({ options: { level: n < 20 ? 'easy' : 'hard' }, goal: 'Los op binnen 3 minuten', stars: [300, 180, 120] }),
  },
  art: '<rect .../>',           // eigen geïllustreerde icoon (viewBox 0 0 48 48); anders uit js/shell/gameart.js
});
```

Elk spel krijgt automatisch prestaties voor spelen en winnen, en met `levels` ook voor levels en sterren.
In een level geldt `ctx.mode === 'level'`, `ctx.session.level` is het nummer en `ctx.rng` en de opties liggen vast,
zodat level n voor iedereen hetzelfde is. Bordspellen krijgen 30 standaardlevels tegen een steeds sterkere computer.

### ctx in het kort

| Onderdeel | Wat |
|---|---|
| `ctx.rng`, `ctx.rand(n)`, `ctx.pick(a)`, `ctx.shuffle(a)` | **Seeded** toeval. Gebruik nooit `Math.random()` voor spelinhoud, anders werken dagelijks en duels niet. |
| `ctx.mode`, `ctx.session` | `solo`, `daily`, `duel`, `level`, `local`, `nearby`, `online`, `async` (Op je gemak) |
| `ctx.option(key, def)` / `ctx.optionSeg(key, [[v, label]], def)` | Instellingen (niveau, formaat) als compacte keuzeknop. Liggen vast in dagelijks/duel; wijzigen herstart het spel. |
| `ctx.finish({ win, score, hints?, title?, text?, stats? })` | Altijd aanroepen aan het eind. De shell regelt geluid, confetti, XP, records, duel, dagelijks en het eindscherm. |
| `ctx.bar([...])`, `ctx.choice()`, `ctx.seg()`, `ctx.btn()`, `ctx.toggle()`, `ctx.timer()` | UI-bouwstenen in de huisstijl. `choice` voor instellingen (uitklapmenu, zet ze samen in één `g-row`), `seg` voor knoppen tijdens het spelen (bijv. Kleuren/Kruisje) |
| `ctx.canvas(w, h)`, `ctx.loop(fn)`, `ctx.swipe(el, fn)`, `ctx.keys(fn)` | Voor arcadespellen |
| `ctx.on()`, `ctx.interval()`, `ctx.timeout()`, `ctx.cleanup()` | Worden automatisch opgeruimd bij verlaten of herstarten |
| `ctx.save(state)`, `ctx.load()`, `ctx.clearSave()` | Spel hervatten (per modus gescheiden) |
| `ctx.setting()`, `ctx.stat()`, `ctx.best()` | Opslag per spel binnen het actieve profiel |
| `ctx.sfx.tap/good/bad/win`, `ctx.vibrate()`, `ctx.toast()` | Feedback |

### Bordspellen

Beurtspellen gebruiken `App.registerBoardGame` en leveren alleen regels en een weergave aan. Daarmee krijgen ze vanzelf: tegen de computer (minimax op basis van `evaluate`), samen op één toestel, Dichtbij, Online en Op je gemak.

Op je gemak speelt een potje opnieuw af vanaf de seed met de zettenlijst van de server. Daarom moeten `setup` en `apply` deterministisch zijn en zetten klein en JSON-serialiseerbaar (maximaal 2 kB per zet). Spellen met te veel mogelijke zetten om op te sommen (zoals Woordbord) leveren `rules.valid(state, move)`. Wil een spel niet Op je gemak, geef dan `async: false` mee. Zie `js/core/turnbased.js` voor het contract en `js/games/bke.js` voor een compleet voorbeeld van 80 regels.

## Regels voor kwaliteit

- Geen tekst in het Engels in de UI; Nederlands, kort en direct.
- Alleen kleuren uit de CSS-variabelen (`--ink`, `--surface`, `--accent` …), zodat licht en donker kloppen.
- Werkt met muis, touch en toetsenbord; geen hover-afhankelijke bediening.
- Speelbaar op 360 px breed.
- Geen netwerkverzoeken in spellen; online loopt uitsluitend via `ctx.net`/`App.online`.


## Online (server)

- Guard Hosting, persoonlijke werkruimte: site `playdeck.infaris.app` (Cloudflare), database `speelkamer` (PostgreSQL 17, interne naam) met Data API.
- Schema: `server/schema.sql`, toepassen met `infaris-guard hosting db change <databaseId> --file ...` (eerst `--dry-run`).
- Elke speler heeft een Infaris Auth-identiteit: het account waarmee hij inlogt, of anders een anoniem account van het toestel (aangemaakt bij de eerste online actie). Alle `sk_*`-functies zijn SECURITY INVOKER; RLS-regels op de tabellen bepalen wat een gebruiker mag (`auth.uid()` = `owner_id` van een speler). Alleen ranglijsten en tellingen werken ook zonder token (rol anon).
- Een speler verhuist naar een andere gebruiker (inloggen, nieuw toestel) met zijn geheim via `sk_claim`; het geheim staat gehasht in de database.
- `js/config.js` bevat alleen de publieke (publishable) sleutel. Nooit een secret key in de code.
- Op je gemak gebruikt de tabel `sk_async` en de functies `sk_async_create`, `_join`, `_list`, `_get`, `_move`, `_resign` en `_inbox` (in de Data API zetten); `sk_async_row` blijft dicht. De server bewaakt wie aan zet is en de volgorde van de zetten; de spelregels draaien in de app.
- Beurtmeldingen: in de app (startscherm, toast, app-badge), als systeemmelding zolang Playdeck op de achtergrond open is, en als echte pushmelding als de app dicht is, ook op iPhone (Playdeck op het beginscherm, iOS 16.4 of nieuwer).
- Pushdienst: een trigger op `sk_async` zet berichten in `sk_push_queue`; de private edge function `server/functions/beurtpush` (Deno, zonder dependencies) verstuurt ze elke minuut als Web Push met VAPID. Configuratie in `server/infaris.toml`, uitrollen met `infaris-guard hosting dev push --file server/infaris.toml`. In de Data API: `sk_push_subscribe`, `sk_push_unsubscribe`, `sk_push_take` en `sk_push_forget` (de laatste twee alleen met het token van de function). Geheimen alleen op Hosting: `infaris-guard hosting functions secrets set beurtpush PUSH_TOKEN --value-stdin` en idem `VAPID_PRIVATE_JWK`; de hash van het token staat in `sk_push_config`. De publieke VAPID-sleutel staat in `js/config.js`.

### Account en cloud (optioneel)

- Inloggen is nooit verplicht: zonder account blijft alles lokaal, precies zoals altijd.
- Wie wil synchroniseren logt in (of maakt een account aan) via de gehoste loginpagina van Infaris Auth, project `playdeck` (code per e-mail of passkey). De app gebruikt PKCE zonder SDK: `js/core/cloud.js`.
- Met een access token draait de Data API als rol `authenticated` en is `auth.uid()` de gebruiker. De `sk_cloud_*`-functies uit `server/schema.sql` zijn SECURITY INVOKER: RLS op `sk_cloud` laat iedere gebruiker alleen zijn eigen rijen zien, en anon kan er niet bij.
- Wat er synchroniseert: alles onder `speelkamer:` behalve thema, geluid, trillen, actieve speler en het filter op het startscherm (die blijven per toestel). Per sleutel wint de laatste wijziging.
- Eerste keer inloggen op een toestel met eigen voortgang terwijl de cloud ook voortgang heeft: de app vraagt welke blijft.
- Uitloggen laat de voortgang op het toestel staan. Onder Instellingen kan de speler de cloudgegevens zelf verwijderen.
- Productie: de `sk_cloud_*`-functies moeten in de Data API staan voor rol `authenticated` en het auth-project moet nieuwe accounts toestaan (`signupPolicy` open).

## Welkomstpagina en SEO

Nieuwe bezoekers zien op `/` eerst de welkomstpagina (`#welkom` in `index.html`, `js/shell/welkom.js`, `css/welkom.css`);
wie al gespeeld heeft of de app geïnstalleerd heeft, gaat direct naar het startscherm. `#/welkom` opent hem altijd, ook via
Instellingen en de voet van het startscherm.

- De inhoud staat als gewone HTML in `index.html`, met meta-tags, Open Graph, structured data (WebApplication, FAQ) en `icons/og.png`.
- `tools/seo.mjs` zet bij de build (en in `npm start`) de spelkaarten en een ItemList van alle spellen in de pagina en maakt
  `robots.txt` en `sitemap.xml`. In de repository blijven die markeringen leeg, zodat een nieuw spel geen conflicten geeft.
- `npm run og` maakt de deelafbeelding opnieuw. `/over/` stuurt door naar de welkomstpagina.

## Publiceren

Merge naar `main`: Infaris Hosting bouwt en zet https://playdeck.infaris.app automatisch live, en de workflow
[Live](.github/workflows/live.yml) controleert daarna de echte site. De cacheversie van de service worker is een hash
van alle sitebestanden die `tools/build.mjs` in `dist/sw.js` zet; in de repository blijft hij `'dev'`, zodat pull requests
daar niet op botsen.

## Zelf hosten

Playdeck werkt zonder server: zet `online.url` in `js/config.js` leeg en alles behalve Online en Vrienden blijft werken.
Wil je ook online spelen op je eigen installatie, gebruik dan je eigen PostgreSQL met een PostgREST-achtige Data API:
pas `server/schema.sql` toe, zet de `sk_*`-functies in de API (`sk_me` niet) en zorg voor inloggen met JWT's waarvan `sub`
in `auth.uid()` terechtkomt, met anonieme accounts aan (zoals Infaris Auth). Zet je eigen URL's en publieke sleutel in `js/config.js`. De meegeleverde sleutel werkt alleen vanaf playdeck.infaris.app.

## CI/CD

| Workflow | Wanneer | Wat |
| --- | --- | --- |
| [CI](.github/workflows/ci.yml) | elke push en pull request | `check.mjs`, Biome, Playwright: alle spellen op desktop (Chromium) en iPhone (WebKit), een Dichtbij-wedstrijd tussen twee browsers zonder internet, offline-modus |
| Deploy | merge naar `main` | Infaris Hosting draait `node tools/build.mjs` en zet `dist/` live zodra CI groen is (controle, Chromium en WebKit); elke pull request krijgt een preview-link |
| [Live](.github/workflows/live.yml) | na elke deploy en elke 6 uur | wacht tot de nieuwe versie live staat en test https://playdeck.infaris.app |
| [CodeQL](.github/workflows/codeql.yml) | push, pull request, wekelijks | beveiligingsanalyse van de JavaScript en de workflows |
| [Scorecard](.github/workflows/scorecard.yml) | push naar `main`, wekelijks | OpenSSF-beveiligingsscore van het project |
| [Release](.github/workflows/release.yml) | tag `v*.*.*` | GitHub-release met release notes en een zip van de site |

Dependabot houdt de ontwikkeltools en actions bij. Zie [CONTRIBUTING.md](CONTRIBUTING.md) om mee te doen.

## Bijdragen

Nieuwe spellen zijn welkom. Begin met `node tools/new-game.mjs`, houd je aan het contract hierboven en draai
`node tools/check.mjs` voor je een pull request opent ([CONTRIBUTING.md](CONTRIBUTING.md)). Alle toeval loopt via `ctx.rng`, zodat dagelijkse uitdagingen,
duels en races voor iedereen gelijk zijn. Teksten zijn Nederlands.

## Licentie

MIT, zie [LICENSE](LICENSE). Code van derden staat in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

