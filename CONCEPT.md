# Speelkamer: concept

**Eén app met tientallen spellen die je alleen, samen op één toestel, met mensen in de buurt (zonder internet) of online tegen vrienden speelt. Elk potje telt mee voor je niveau, je reeks en je rivaliteit met vrienden.**

Het idee in één zin: *"Wordle-gevoel × spelavond × rivaliteit met je vrienden, en het werkt ook in het vliegtuig."*

---

## 1. Vijf manieren van spelen

| Modus | Wat | Internet nodig? |
|---|---|---|
| **Solo** | Gewoon spelen, met niveau, records en prestaties | Nee |
| **Dagelijkse uitdaging** | Elke dag dezelfde Moorddoku, Sudoku, Woordjacht en meer voor iedereen ter wereld (via een seed op de datum, zonder server). Met een reeks en een deelbare uitslag ("Moorddoku #142 · 3:12 · 0 hints") | Nee |
| **Duel (uitdagen)** | Speel een potje en daag iemand uit met een link, QR-code of korte code. Die persoon krijgt *exact dezelfde puzzel* en ziet daarna wie wint. Uitslagen worden bijgehouden per rivaal | Nee (de link delen gaat via WhatsApp en dergelijke) |
| **Samen op één toestel** | Om de beurt (bordspellen), split-screen (Tafeltennis, Reactieduel voor 2 tot 4 spelers op één tablet) en **Spelavond**: 2 tot 8 spelers, een reeks spellen, rondescores en een podium | Nee |
| **Dichtbij** | Twee toestellen die direct met elkaar verbinden. Je scant een QR-code en verbindt via hetzelfde wifi-netwerk of de **hotspot van één telefoon** (die hotspot heeft zelf geen internet nodig) | Nee |
| **Online** (fase 3) | Vrienden toevoegen, live tegen elkaar, wereldwijde ranglijst van de dagelijkse uitdaging | Ja, plus een kleine server |

> **Over Bluetooth, eerlijk gezegd:** een webapp kan niet rechtstreeks via Bluetooth met een andere telefoon praten (browsers mogen geen Bluetooth-"zender" zijn). De hotspot + QR-route geeft hetzelfde gevoel: geen internet, telefoons naast elkaar. Echte Bluetooth of Nearby kan later via een native schil (Capacitor) rond dezelfde code, zonder de spellen te herschrijven.

## 2. Waarom mensen blijven spelen

- **Niveau en XP**: elk potje levert XP op (meer voor winst, moeilijkheid en geen hints). Niveau 1 tot 50 met titels (Speurneus, Kraker, Meesterbrein...).
- **Reeksen**: het aantal dagen achter elkaar dat je de dagelijkse uitdaging speelt, met een vlam-icoon. Een "reeksbevriezer" verdien je met prestaties.
- **Prestaties**: ongeveer 60 badges, verdeeld over spellen en modi ("Eerste zaak opgelost", "Sudoku Expert onder 10 minuten", "Win 10 duels", "Spelavond met 6 spelers").
- **Rivalen**: elke tegenstander krijgt een eigen kaart met de stand tussen jullie ("Jij 7 – 5 Sanne"). Dat is de motor achter "nog één potje".
- **Profielen op één toestel**: handig voor gezinnen. Elk profiel heeft een avatar en kleur, plus een gezinsranglijst.
- **Wekelijks thema**: elke week drie bonusopdrachten (seed per week), bijvoorbeeld "Los 3 Moorddoku's op Moeilijk op".
- **Deelbare uitslagen**: een nette kaart (afbeelding) of tekst met emoji-raster, net als bij Wordle.

## 3. Spellen (huidig plus nieuw)

**Logica**: Moorddoku ★, Sudoku, Binairo, Nonogram, Codekraker, Lichtjes uit
**Puzzel**: Verdubbel, Mijnenveger, Schuifpuzzel, Memory
**Woord**: Woordjacht, Galgje, Woordzoeker, *Woordduel* (nieuw: dezelfde letters, wie maakt binnen 60 seconden de meeste woorden)
**Arcade**: Slang, Steenbreker, Tafeltennis (1 of 2 spelers), Reeks, Reflex, *Reactieduel* (nieuw: 2 tot 4 spelers op één scherm)
**Bord**: Boter-kaas-en-eieren, Vier op een rij, Reversi, Kamertje verhuren, *Zeeslag* (nieuw, ideaal voor Dichtbij)
**Kaart**: Solitaire, *Pesten* (nieuw, 2 tot 4 spelers, ideaal voor Dichtbij)
**Party** (nieuw): *Moorddoku-race* (zelfde zaak, wie het eerst oplost), *Quiz* (offline vragenbank in het Nederlands), *Wie ben ik?*

Per spel staat vast welke modi het ondersteunt; het startscherm en de lobby tonen dat automatisch.

## 4. Architectuur (modulair, een spel toevoegen = één bestand)

```
js/core/      registry · store · utils · dom · feedback · modal · context · loader
              rng (seeded) · profile · progress (XP, reeks, prestaties) · duel (codes) · net (transports) · qr
js/shell/     state · chrome · home · view · settings · main · lobby · profile-screen · daily
js/games/     registry.js (de enige lijst) + één bestand per spel
tools/        new-game.mjs (scaffold) · check.mjs (contract- en determinismetest)
sw.js         precache uit registry.js, stale-while-revalidate
```

**Het spelcontract wordt uitgebreid met:**
- `modes: ['solo','daily','duel','local','nearby']`
- `score: { unit: 'time'|'points'|'moves', better: 'min'|'max' }`: daarmee werken duels, records en ranglijsten automatisch voor elk spel
- `ctx.rng`: elke vorm van toeval loopt via een seeded generator. Dezelfde seed geeft dus dezelfde puzzel, en daar draaien de dagelijkse uitdaging en de duels op
- `ctx.finish({ win, score })`: één aanroep, en de shell regelt XP, records, prestaties, duelresultaat en het eindscherm
- **Bordspellen** leveren alleen hun regels aan (`init`, `moves`, `apply`, `winner`, eventueel `ai`). Eén gedeelde motor speelt ze tegen de computer, om de beurt op één toestel of via Dichtbij/Online. Een nieuw bordspel krijgt zo alle multiplayer-vormen gratis.

**Transports** (`core/net`) hebben één interface (`send`, `onMessage`), met drie implementaties: lokaal (zelfde toestel), WebRTC via QR (Dichtbij) en later WebSocket (Online). Spellen weten niet welke transport ze gebruiken.

**Duelcode**: `SPK-<spel>-<niveau>-<seed>-<score>-<naam>` in base32 met een controlegetal, als link `…/#/duel/<code>` of als QR-code. Zonder server is valsspelen niet uit te sluiten. Voor vrienden onderling is dat prima; de online ranglijst krijgt validatie op de server.

## 5. Fasering

1. **Fase 1, fundament en solo-plezier**: alle 23 spellen, seeded rng, dagelijkse uitdaging, profielen, XP, reeksen, prestaties en duelcodes.
2. **Fase 2, samen**: Spelavond, split-screen spellen, de bordspelmotor, Dichtbij via QR + WebRTC, en de nieuwe spellen Zeeslag, Pesten en Moorddoku-race.
3. **Fase 3, online**: kleine server (vrienden, live potjes, wereldranglijst dagelijkse uitdaging). Optioneel: een native schil voor Bluetooth en de app stores.
