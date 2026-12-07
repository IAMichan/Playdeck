(function () {
  const T = App.T;
  // Thema's per taal. Engels is de standaard.
  const THEMES_NL = {"Dieren": "hond kat paard koe schaap geit varken kip eend gans muis rat konijn haas vos wolf beer leeuw tijger zebra giraffe olifant aap egel uil mol das otter zalm haai walvis dolfijn kikker slang", "Fruit": "appel peer banaan kiwi mango druif citroen limoen meloen ananas pruim perzik kers aardbei framboos braam bes vijg dadel papaja lychee abrikoos mandarijn kokosnoot grapefruit", "Beroepen": "bakker slager kapper dokter leraar piloot boer visser kok ober schilder smid tuinman notaris rechter advocaat zanger acteur danser agent soldaat koster dominee monteur", "Landen": "spanje frankrijk duitsland polen zweden noorwegen finland ierland portugal turkije egypte marokko china japan india peru chili cuba canada mexico rusland kenia", "Sport": "voetbal hockey tennis golf judo karate boksen zwemmen roeien zeilen surfen turnen rugby honkbal korfbal handbal darten biljart schaken atletiek wielrennen polo squash", "Keuken": "pan pot mes vork lepel bord kom kopje schaal oven fornuis zeef garde rasp kurk kraan aanrecht koelkast pollepel trechter deegrol schort mixer theedoek", "Muziek": "piano gitaar viool cello harp fluit trommel drum bas orgel tuba hoorn banjo koor zang noot ritme maat akkoord melodie refrein concert dirigent opera trompet", "Natuur": "bos boom blad tak wortel bloem gras mos heide duin strand zee rivier beek meer berg heuvel dal rots grot wolk regen wind zon maan ster vulkaan", "Vervoer": "auto bus tram trein metro fiets step boot schip kano jacht pont taxi vrachtwagen tractor scooter brommer vliegtuig raket ballon zeppelin kar slee camper", "Kleding": "jas broek rok jurk trui vest blouse sok schoen laars sandaal pet hoed muts sjaal das riem pyjama badpak shirt colbert handschoen overall poncho", "Kleuren": "rood geel blauw groen oranje paars roze bruin zwart wit grijs beige goud zilver brons turquoise indigo violet magenta karmijn oker olijf azuur zalm", "Lichaam": "hoofd haar oog oor neus mond tand tong kin nek arm hand vinger duim buik rug been knie voet teen hiel hart long maag lever nier", "Vogels": "mus merel spreeuw duif valk arend havik reiger ooievaar zwaan gans haan kraai ekster specht pinguin papegaai kanarie meeuw zwaluw kievit fazant pauw struisvogel flamingo kolibrie", "Groente": "kool prei sla tomaat wortel komkommer paprika spinazie andijvie biet radijs bonen erwten courgette aubergine pompoen broccoli bloemkool asperge selderij knoflook champignon venkel witlof spruitjes", "Weer": "regen zon wind storm hagel sneeuw mist wolk onweer bliksem donder ijzel dauw vorst hitte bui orkaan tornado regenboog motregen windstil hagelbui zonneschijn", "In huis": "bank stoel tafel bed kast lamp deur raam trap muur vloer dak zolder kelder gang douche bad spiegel kussen deken gordijn tapijt plant klok", "School": "pen potlood gum schrift boek tas schaar lijm liniaal bord krijt les klas juf meester toets rapport pauze gym rekenen dictee agenda etui passer", "Vakantie": "koffer tent camping strand hotel paspoort ticket kaart vliegveld zwembad ijsje slippers duiken snorkel bergen wandelen foto souvenir caravan zonnebril", "Feest": "taart slinger ballon cadeau kaars muziek dansen gast confetti hoed toeter limonade chips spel verjaardag lampion polonaise karaoke disco feestmuts", "Ruimte": "maan ster aarde mars venus jupiter saturnus uranus neptunus komeet planeet raket heelal baan krater meteoor satelliet astronaut telescoop melkweg nevel ufo eclips lichtjaar", "Gereedschap": "hamer zaag boor tang schroef spijker moer bout beitel vijl schaaf ladder emmer kwast verf lijm waterpas duimstok rolmaat schep hark bijl zaklamp", "Zee": "golf zand schelp krab vis kwal zeester zeehond boot zeil anker vuurtoren eb vloed meeuw koraal wier oester mossel garnaal haring zeewier", "Snoep en gebak": "drop snoep lolly koek cake wafel donut muffin kaneel suiker room chocolade marsepein spekje zuurtje toffee praline noga speculaas gebak tompoes soes pepernoot oliebol stroopwafel", "Spelletjes": "schaak dammen domino puzzel galgje bingo ganzenbord pion koning dame toren loper hinkelen tikkertje knikkers jojo tol kwartet pesten dobbelsteen kiekeboe", "Computer": "muis scherm toets laptop tablet code app chip data server router kabel printer webcam modem wifi website link menu icoon cursor bestand map wachtwoord download internet software", "Kriebelbeestjes": "mier bij wesp vlieg mug vlinder rups kever krekel sprinkhaan libelle mot luis vlo spin slak worm pissebed oorworm hommel termiet kakkerlak wants teek duizendpoot", "Bloemen": "roos tulp lelie iris narcis krokus orchidee zonnebloem madeliefje klaproos lavendel margriet viooltje dahlia anjer hyacint aster papaver begonia geranium petunia fresia gerbera hortensia kamille korenbloem"};
  const THEMES_EN = {"Animals": "dog cat horse cow sheep goat pig hen duck goose mouse rat rabbit hare fox wolf bear lion tiger zebra giraffe elephant monkey hedgehog owl mole badger otter salmon shark whale dolphin frog snake", "Fruit": "apple pear banana kiwi mango grape lemon lime melon pineapple plum peach cherry strawberry raspberry blackberry berry fig date papaya lychee apricot tangerine coconut grapefruit", "Jobs": "baker butcher barber doctor teacher pilot farmer fisher cook waiter painter smith gardener lawyer judge nurse singer actor dancer officer soldier vicar mechanic plumber vet", "Countries": "spain france germany poland sweden norway finland ireland portugal turkey egypt morocco china japan india peru chile cuba canada mexico russia kenya italy greece", "Sport": "football hockey tennis golf judo karate boxing swimming rowing sailing surfing rugby baseball handball darts snooker chess athletics cycling polo squash cricket skiing", "Kitchen": "pan pot knife fork spoon plate bowl cup dish oven stove sieve whisk grater cork tap sink fridge ladle funnel apron mixer teatowel kettle toaster", "Music": "piano guitar violin cello harp flute drum bass organ tuba horn banjo choir song note rhythm beat chord melody chorus concert opera trumpet tempo", "Nature": "forest tree leaf branch root flower grass moss heath dune beach sea river stream lake mountain hill valley rock cave cloud rain wind sun moon star volcano", "Transport": "car bus tram train metro bike scooter boat ship canoe yacht ferry taxi lorry tractor moped plane rocket balloon zeppelin cart sledge van", "Clothing": "coat trousers skirt dress jumper vest blouse sock shoe boot sandal cap hat beanie scarf tie belt pyjamas swimsuit shirt blazer glove overalls poncho", "Colours": "red yellow blue green orange purple pink brown black white grey beige gold silver bronze turquoise indigo violet magenta crimson ochre olive azure salmon", "Body": "head hair eye ear nose mouth tooth tongue chin neck arm hand finger thumb belly back leg knee foot toe heel heart lung stomach liver kidney", "Birds": "sparrow blackbird starling pigeon falcon eagle hawk heron stork swan goose cockerel crow magpie woodpecker penguin parrot canary seagull swallow robin pheasant peacock ostrich flamingo", "Vegetables": "cabbage leek lettuce tomato carrot cucumber pepper spinach endive beetroot radish beans peas courgette aubergine pumpkin broccoli cauliflower asparagus celery garlic mushroom fennel onion sprouts", "Weather": "rain sun wind storm hail snow fog cloud thunder lightning sleet dew frost heat shower hurricane tornado rainbow drizzle breeze sunshine mist gale", "At home": "sofa chair table bed cupboard lamp door window stairs wall floor roof attic cellar hall shower bath mirror cushion blanket curtain carpet plant clock", "School": "pen pencil eraser notebook book bag scissors glue ruler board chalk lesson class teacher test report break gym maths spelling diary compass desk", "Holiday": "suitcase tent campsite beach hotel passport ticket map airport pool lolly sandals diving snorkel mountains hiking photo souvenir caravan sunglasses sunscreen", "Party": "cake streamer balloon present candle music dancing guest confetti hat lemonade crisps game birthday lantern karaoke disco cupcake pinata", "Space": "moon star earth mars venus jupiter saturn uranus neptune comet planet rocket universe orbit crater meteor satellite astronaut telescope galaxy nebula ufo eclipse alien", "Tools": "hammer saw drill pliers screw nail nut bolt chisel file plane ladder bucket brush paint glue level tape spade rake axe torch spanner", "Sea": "wave sand shell crab fish jellyfish starfish seal boat sail anchor lighthouse tide coral seaweed oyster mussel shrimp herring dolphin whale gull harbour", "Sweets and cakes": "liquorice sweets lollipop biscuit cake waffle doughnut muffin cinnamon sugar cream chocolate marzipan toffee fudge praline nougat gingerbread pastry eclair brownie cookie tart flapjack", "Games": "chess draughts dominoes puzzle hangman bingo pawn king queen rook bishop knight hopscotch tag marbles yoyo cards dice snap ludo charades", "Computer": "mouse screen key laptop tablet code app chip data server router cable printer webcam modem wifi website link menu icon cursor file folder password download internet software", "Creepy crawlies": "ant bee wasp fly mosquito butterfly caterpillar beetle cricket grasshopper dragonfly moth louse flea spider snail worm woodlouse earwig bumblebee termite cockroach ladybird tick centipede", "Flowers": "rose tulip lily iris daffodil crocus orchid sunflower daisy poppy lavender violet dahlia carnation hyacinth aster begonia geranium petunia freesia gerbera hydrangea camomile cornflower bluebell"};
  // Opvulletters met ongeveer Nederlandse en Engelse letterfrequenties.
  const FILL_NL = 'eeeeeeeeeennnnnnaaaaaatttttiiiiirrrrroooooddddsssslllggggkkkvvhhhmmmuuubbppwwjjzzcfy';
  const FILL_EN = 'eeeeeeeeeeeetttttttttaaaaaaaaooooooooiiiiiiinnnnnnnsssssshhhhhhrrrrrrddddllllccccuuummmwwffggyyppbbvkjxqz';
  const DIRS = { e: [0, 1], s: [1, 0], se: [1, 1], ne: [-1, 1], w: [0, -1], n: [-1, 0], nw: [-1, -1], sw: [1, -1] };
  const SETS = { 8: ['e', 's', 'se', 'ne'], 10: ['e', 's', 'se', 'ne', 'w', 'n'], 12: Object.keys(DIRS) };
  const COUNT = { 8: 8, 10: 10, 12: 12 };
  // Markeerstiftkleuren (helder, half doorzichtig op papier).
  const HUES = ['#F2D33A', '#7FD37A', '#FF8FB8', '#7DB8F5', '#FFA65A', '#5FD6CF', '#B79BF2', '#C9E25A', '#F57D6E', '#8CC8FF', '#F7B3E0', '#A6E3B0'];

  const DIRSETS = { fwd: ['e', 's', 'se', 'ne'], all: Object.keys(DIRS), diag: ['se', 'ne', 'nw', 'sw', 'w', 'n'], plus: ['e', 's'] };
  const variant = (ctx, k, d, ok) => {
    const lk = ctx.session && ctx.session.options;
    if (lk && k in lk) return ctx.option(k, d);
    if (ctx.mode !== 'solo') return d;
    const v = ctx.setting(k, d);
    return v === d || (ok && !ok.includes(v)) ? d : ctx.option(k, d);
  };
  const variantSeg = (ctx, k, opts, d) => ctx.mode !== 'solo' ? null : ctx.seg(opts, (opts.find((o) => o[0] === ctx.setting(k, d)) || [d])[0], (nv) => { ctx.setSetting(k, nv); ctx.clearSave(); ctx.restart(); });
  const RACE = { 8: 120, 10: 180, 12: 270 };

  // Levels: grotere rasters, meer woorden, alleen schuin en achterstevoren, een geheime lijst en tot slot tegen de klok.
  const WORLDS = [[T('Warm-up', 'Instap'), 1], [T('Criss-cross', 'Kriskras'), 13], [T('Mirror image', 'Spiegelbeeld'), 25], [T('Secret code', 'Geheimschrift'), 37], [T('Sprint', 'Sprint'), 49]];
  function levelCfg(n) {
    const w = Math.floor((n - 1) / 12), k = (n - 1) % 12;
    const o = [
      { size: k < 6 ? 7 : 8, count: 5 + Math.floor(k / 3), dirs: k < 4 ? 'plus' : 'fwd' },
      { size: k < 6 ? 9 : 10, count: 8 + Math.floor(k / 4), dirs: 'all' },
      { size: k < 6 ? 10 : 11, count: 9 + Math.floor(k / 4), dirs: 'diag' },
      { size: k < 6 ? 10 : 12, count: 8 + Math.floor(k / 3), dirs: 'all', blind: 1 },
      { size: k < 6 ? 12 : 13, count: 11 + Math.floor(k / 4), dirs: k % 2 ? 'diag' : 'all', blind: k >= 9 ? 1 : 0 },
    ][w];
    const per = (o.blind ? 16 : 10) + (o.dirs === 'diag' ? 4 : 0) + o.size - 8;
    const time = w === 4 ? Math.round(o.count * per * (1.6 - k * 0.03) / 5) * 5 : 0;
    const t3 = o.count * per, t2 = Math.round(t3 * 1.8);
    const options = { size: o.size, count: o.count, dirs: o.dirs, blind: o.blind || 0, time };
    const what = { plus: T('straight', 'recht'), fwd: T('forwards and diagonal', 'vooruit en schuin'), all: T('in all directions', 'in alle richtingen'), diag: T('only diagonal and backwards', 'alleen schuin en achterstevoren') }[o.dirs];
    const goal = T('Find ' + o.count + ' words, ' + what + (o.blind ? ', with a secret list' : '') + (time ? ', within ' + App.fmtTime(time) : ''),
      'Vind ' + o.count + ' woorden, ' + what + (o.blind ? ', met een geheime lijst' : '') + (time ? ', binnen ' + App.fmtTime(time) : ''));
    return { options, goal, stars: [time || 99999, Math.max(t2, t3 + 1), t3] };
  }

  function build(THEMES, FILL, n, theme, ctx, dirSet, count) {
    const dirs = DIRSETS[dirSet] || SETS[n] || DIRSETS.all;
    const want = count || COUNT[n] || n;
    for (let attempt = 0; attempt < 40; attempt++) {
      const grid = Array(n * n).fill('');
      const cand = ctx.shuffle(THEMES[theme].split(' ').filter((w) => w.length <= n && w.length >= 3));
      const placed = [];
      // langere woorden eerst plaatsen
      const pick = cand.slice(0, Math.min(cand.length, want + 6)).sort((a, b) => b.length - a.length);
      for (const w of pick) {
        if (placed.length >= want) break;
        const opts = [];
        for (const d of dirs) {
          const [dr, dc] = DIRS[d];
          for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
            const er = r + dr * (w.length - 1), ec = c + dc * (w.length - 1);
            if (er < 0 || er >= n || ec < 0 || ec >= n) continue;
            let ok = true, overlap = 0;
            for (let k = 0; k < w.length; k++) { const ch = grid[(r + dr * k) * n + c + dc * k]; if (ch && ch !== w[k]) { ok = false; break; } if (ch) overlap++; }
            if (ok && overlap < w.length) opts.push([r, c, dr, dc, overlap]);
          }
        }
        if (!opts.length) continue;
        // lichte voorkeur voor kruisingen
        const withX = opts.filter((o) => o[4] > 0);
        const o = withX.length && ctx.rand(3) === 0 ? ctx.pick(withX) : ctx.pick(opts);
        const cells = [];
        for (let k = 0; k < w.length; k++) { const i = (o[0] + o[2] * k) * n + o[1] + o[3] * k; grid[i] = w[k]; cells.push(i); }
        placed.push({ w, cells });
      }
      if (placed.length < want) continue;
      for (let i = 0; i < grid.length; i++) if (!grid[i]) grid[i] = ctx.pick(FILL.split(''));
      // geen woorden die per ongeluk twee keer voorkomen
      const str = (cells) => cells.map((i) => grid[i]).join('');
      let dup = false;
      for (const p of placed) { let hits = 0; scan(n, (cells) => { const s = str(cells); if (s === p.w) hits++; }, p.w.length); if (hits > (p.w === p.w.split('').reverse().join('') ? 2 : 1)) { dup = true; break; } }
      if (dup) continue;
      return { grid, words: placed.sort((a, b) => a.w.localeCompare(b.w)) };
    }
    return null;
  }
  function scan(n, fn, len) {
    for (const d in DIRS) {
      const [dr, dc] = DIRS[d];
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const er = r + dr * (len - 1), ec = c + dc * (len - 1);
        if (er < 0 || er >= n || ec < 0 || ec >= n) continue;
        const cells = []; for (let k = 0; k < len; k++) cells.push((r + dr * k) * n + c + dc * k);
        fn(cells);
      }
    }
  }

  const css = `
  .wz-head { display: flex; align-items: baseline; gap: 8px; }
  .wz-head b { font-size: 18px; letter-spacing: -.02em; }
  .wz-head span { color: var(--muted); font-size: 13px; }
  .wz-grid { position: relative; width: min(100%, 480px); aspect-ratio: 1; border: 2px solid var(--ill-ink); border-radius: 6px; box-shadow: 0 4px 0 var(--ill-shadow); touch-action: none; padding: 8px; margin-top: 6px;
    background-color: var(--p-paper);
    background-image: linear-gradient(rgba(58,120,201,.10) 1px, transparent 1px), linear-gradient(90deg, rgba(58,120,201,.10) 1px, transparent 1px);
    background-size: calc((100% - 16px) / var(--wz-n)) calc((100% - 16px) / var(--wz-n)); background-position: 8px 8px; }
  [data-theme="dark"] .wz-grid { box-shadow: 0 4px 0 rgba(0,0,0,.55); }
  .wz-grid::before { content: ""; position: absolute; z-index: 3; top: -12px; left: 50%; width: 96px; height: 22px; transform: translateX(-50%) rotate(-2.5deg); background: rgba(242,198,65,.72); border-left: 2px dotted rgba(255,255,255,.6); border-right: 2px dotted rgba(255,255,255,.6); pointer-events: none; }
  .wz-cells { position: relative; display: grid; grid-template-rows: repeat(var(--wz-n), minmax(0, 1fr)); width: 100%; height: 100%; z-index: 1; line-height: 1; }
  .wz-cells div { display: grid; place-items: center; font-weight: 700; text-transform: uppercase; color: #2A2533; font-size: var(--wz-fs); transition: color .15s, transform .15s; }
  .wz-cells div.sel { color: #C2342C; transform: scale(1.12); }
  .wz-cells div.tap { color: #C2342C; box-shadow: inset 0 0 0 2px #C2342C; border-radius: 50%; }
  .wz-svg { position: absolute; inset: 8px; width: calc(100% - 16px); height: calc(100% - 16px); pointer-events: none; }
  .wz-svg line { stroke-linecap: round; }
  .wz-svg .found { opacity: .62; mix-blend-mode: multiply; }
  .wz-svg .drag { stroke: #F2D33A; opacity: .55; mix-blend-mode: multiply; }
  .wz-svg .found.new { animation: wz-in .4s var(--ease); }
  @keyframes wz-in { from { opacity: 0; stroke-dasharray: 0 40; } to { stroke-dasharray: 40 0; } }
  .wz-list { display: flex; flex-wrap: wrap; gap: 7px; justify-content: center; width: min(100%, 520px); }
  .wz-list span { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 5px; border: 2px solid var(--ill-ink); background: var(--p-paper); box-shadow: 0 2px 0 var(--ill-shadow); color: #2A2533; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; transition: all .2s; }
  .wz-list span i { width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid var(--ill-ink); background: transparent; }
  .wz-list span b { font: inherit; }
  .wz-list.blind span:not(.done) b { letter-spacing: .06em; }
  .wz-list span.done { color: #6B6372; text-decoration: line-through 2px; text-decoration-color: #231F2A; box-shadow: none; transform: translateY(2px); }
  `;

  App.register({
    id: 'woordzoeker', name: T('Word Search', 'Woordzoeker'), cat: 'Woord',
    desc: T('Find all the hidden words around a theme.', 'Vind alle verstopte woorden rond een thema.'),
    tags: 'woordzoeker zoekwoorden puzzel thema word search wordsearch theme',
    daily: true,
    score: { unit: 'time', better: 'min' },
    icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M7.5 8.5l9 7" stroke-width="3.2" opacity=".35"/><path d="M8 13h.01M12 8h.01M16 12h.01M12 16h.01"/>',
    bestLabel: (s) => { const v = s.get('best:10', null); return v != null ? App.fmtTime(v) : null; },
    help: T(`<p>Find all the words from the list in the grid. Words run horizontally, vertically or diagonally, and in bigger grids also backwards.</p>
      <ul><li><b>Drag</b> across the letters from the first to the last letter of a word.</li><li>Or <b>tap</b> the first letter and then the last.</li>
      <li>The clock is running: find everything as fast as you can.</li></ul>
      <h3>Variants</h3><ul>
      <li><b>Diagonal and back</b>: words only run diagonally or backwards, never simply left to right or top to bottom.</li>
      <li><b>Secret list</b>: you only see the first letter and the length of each word.</li>
      <li><b>Time race</b>: find everything before the clock hits zero.</li></ul>
      <p>With 27 themes, from birds and flowers to space and tools.</p>
      <h3>Levels</h3><p>Sixty levels with bigger grids, more words, trickier directions and a secret list. Finishing faster earns more stars.</p>`, `<p>Zoek alle woorden uit de lijst in het raster. Woorden staan horizontaal, verticaal of schuin, en bij grotere rasters ook achterstevoren.</p>
      <ul><li><b>Sleep</b> over de letters van het eerste tot het laatste teken van een woord.</li><li>Of <b>tik</b> op de eerste letter en daarna op de laatste.</li>
      <li>Je tijd telt: vind alles zo snel mogelijk.</li></ul>
      <h3>Varianten</h3><ul>
      <li><b>Schuin en terug</b>: woorden staan alleen schuin of achterstevoren, nooit gewoon van links naar rechts of van boven naar beneden.</li>
      <li><b>Geheime lijst</b>: je ziet alleen de eerste letter en de lengte van elk woord.</li>
      <li><b>Tijdrace</b>: vind alles voordat de klok op nul staat.</li></ul>
      <p>Met 27 thema's, van vogels en bloemen tot ruimte en gereedschap.</p>
      <h3>Levels</h3><p>Zestig levels met grotere rasters, meer woorden, lastigere richtingen en een geheime lijst. Sneller klaar geeft meer sterren.</p>`),
    css,
    levels: { count: 60, get: levelCfg, worlds: WORLDS },
    achievements: [
      { id: 'snel', name: T('Eagle eye', 'Arendsoog'), desc: T('Find everything in a 10×10 grid within 90 seconds.', 'Vind alles in een 10×10-raster binnen 90 seconden.'), icon: 'bolt', test: (e) => e.win && e.mode !== 'level' && e.options && e.options.size === 10 && e.score <= 90 },
      { id: 'groot', name: T('Sleuth', 'Speurneus'), desc: T('Complete a grid of 12×12 or bigger.', 'Maak een raster van 12×12 of groter vol.'), icon: 'scan', test: (e) => e.win && e.data && e.data.size >= 12 },
      { id: 'blind', name: T('Secret agent', 'Geheimagent'), desc: T('Find everything with a secret list.', 'Vind alles met een geheime lijst.'), icon: 'lock', test: (e) => e.win && e.data && e.data.blind },
      { id: 'race', name: T('Against the clock', 'Tegen de klok'), desc: T('Win a time race.', 'Win een tijdrace.'), icon: 'clock', test: (e) => e.win && e.data && e.data.time > 0 },
      { id: 'themas', name: T('Theme expert', 'Thema-expert'), desc: T('Finish puzzles in 15 different themes.', 'Maak puzzels in 15 verschillende thema\'s af.'), icon: 'starFill', test: () => App.records('woordzoeker').get('stat:themes', []).length >= 15 },
      { id: 'woorden', name: T('Word catcher', 'Woordenvanger'), desc: T('Find 500 words in total.', 'Vind in totaal 500 woorden.'), icon: 'medal', test: () => App.records('woordzoeker').get('stat:words', 0) >= 500 },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const n = ctx.option('size', 10);
      const isLevel = ctx.mode === 'level';
      const mode = isLevel ? 'level' : variant(ctx, 'mode', 'std', ['std', 'diag', 'blind', 'race']);
      const dirSet = isLevel ? ctx.option('dirs', 'all') : mode === 'diag' ? 'diag' : null;
      const count = isLevel ? ctx.option('count', 10) : null;
      const blind = isLevel ? !!ctx.option('blind', 0) : mode === 'blind';
      const limit = isLevel ? ctx.option('time', 0) : mode === 'race' ? RACE[n] || 180 : 0;
      // De taal ligt vast in dagelijks/duel, zodat iedereen dezelfde puzzel krijgt.
      const nl = ctx.option('lang', App.lang) === 'nl';
      const THEMES = nl ? THEMES_NL : THEMES_EN, FILL = nl ? FILL_NL : FILL_EN;
      const themeNames = Object.keys(THEMES);
      let theme = ctx.pick(themeNames), data = build(THEMES, FILL, n, theme, ctx, dirSet, count);
      for (let k = 0; !data && k < themeNames.length; k++) { theme = themeNames[k]; data = build(THEMES, FILL, n, theme, ctx, dirSet, count); }
      const { grid, words } = data;
      words.forEach((w, i) => { w.hue = HUES[i % HUES.length]; });
      const found = new Set();
      let done = false;

      const seg = isLevel ? null : ctx.optionSeg('size', [[8, '8 × 8'], [10, '10 × 10'], [12, '12 × 12']], 10);
      const modeSeg = variantSeg(ctx, 'mode', [['std', T('Standard', 'Standaard')], ['diag', T('Diagonal and back', 'Schuin en terug')], ['blind', T('Secret list', 'Geheime lijst')], ['race', T('Time race', 'Tijdrace')]], 'std');
      const bar = ctx.bar([{ key: 't', label: limit ? T('Left', 'Over') : T('Time', 'Tijd'), value: ctx.fmtTime(limit || 0) }, { key: 'f', label: T('Found', 'Gevonden'), value: '0 / ' + words.length, hl: true }]);
      const timer = ctx.timer((s) => {
        if (!limit) return bar.set('t', ctx.fmtTime(s));
        const left = Math.max(0, limit - s);
        bar.set('t', ctx.fmtTime(left));
        if (left <= 0 && !done) timeUp();
      });
      const head = h('div', { class: 'wz-head' }, h('span', null, T('Theme', 'Thema')), h('b', null, theme));
      const cellsEl = h('div', { class: 'wz-cells', style: { gridTemplateColumns: `repeat(${n}, 1fr)`, '--wz-fs': `clamp(14px, ${(68 / n).toFixed(1)}vw, ${Math.round(250 / n)}px)` } });
      const cells = grid.map((ch) => { const d = h('div', null, ch); cellsEl.appendChild(d); return d; });
      const svg = ctx.svg('', 'wz-svg', `0 0 ${n} ${n}`);
      svg.setAttribute('stroke-width', '0.8');
      const dragLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      dragLine.setAttribute('class', 'drag'); dragLine.style.display = 'none';
      svg.appendChild(dragLine);
      const gridEl = h('div', { class: 'wz-grid board', style: { '--wz-n': n } }, svg, cellsEl);
      const masked = (w) => w[0] + ' ' + '·'.repeat(w.length - 1).split('').join(' ');
      const list = h('div', { class: 'wz-list' + (blind ? ' blind' : '') }, words.map((w) => (w.el = h('span', { 'aria-label': blind ? T('Word of ' + w.w.length + ' letters, starts with ' + w.w[0], 'Woord van ' + w.w.length + ' letters, begint met ' + w.w[0]) : null }, h('i'), h('b', null, blind ? masked(w.w) : w.w)))));

      const rc = (i) => [(i / n) | 0, i % n];
      function cellAt(e) {
        const r = cellsEl.getBoundingClientRect();
        const c = Math.floor(((e.clientX - r.left) / r.width) * n), ro = Math.floor(((e.clientY - r.top) / r.height) * n);
        return { r: Math.max(0, Math.min(n - 1, ro)), c: Math.max(0, Math.min(n - 1, c)), fr: ((e.clientY - r.top) / r.height) * n - 0.5, fc: ((e.clientX - r.left) / r.width) * n - 0.5 };
      }
      // Pad van start naar een punt, gesnapt op 8 richtingen.
      function path(start, p) {
        const [r0, c0] = rc(start);
        const dr = p.fr - r0, dc = p.fc - c0;
        const len = Math.round(Math.max(Math.abs(dr), Math.abs(dc)));
        if (!len) return [start];
        const ang = Math.atan2(dr, dc), step = Math.round(ang / (Math.PI / 4));
        const sr = Math.round(Math.sin(step * Math.PI / 4)), sc = Math.round(Math.cos(step * Math.PI / 4));
        const diag = sr && sc;
        let L = diag ? Math.round(Math.max(Math.abs(dr), Math.abs(dc))) : len;
        const out = [start];
        for (let k = 1; k <= L; k++) { const r = r0 + sr * k, c = c0 + sc * k; if (r < 0 || r >= n || c < 0 || c >= n) break; out.push(r * n + c); }
        return out;
      }
      function showDrag(p) {
        cells.forEach((d) => d.classList.remove('sel'));
        if (!p || p.length < 1) { dragLine.style.display = 'none'; return; }
        p.forEach((i) => cells[i].classList.add('sel'));
        const [a, b] = [rc(p[0]), rc(p[p.length - 1])];
        dragLine.setAttribute('x1', a[1] + 0.5); dragLine.setAttribute('y1', a[0] + 0.5); dragLine.setAttribute('x2', b[1] + 0.5); dragLine.setAttribute('y2', b[0] + 0.5);
        dragLine.style.display = '';
      }
      function addLine(w, fresh) {
        const [a, b] = [rc(w.cells[0]), rc(w.cells[w.cells.length - 1])];
        const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        l.setAttribute('class', 'found' + (fresh ? ' new' : ''));
        l.setAttribute('x1', a[1] + 0.5); l.setAttribute('y1', a[0] + 0.5); l.setAttribute('x2', b[1] + 0.5); l.setAttribute('y2', b[0] + 0.5);
        l.style.stroke = w.hue;
        svg.insertBefore(l, dragLine);
      }
      function check(p) {
        if (p.length < 2) return false;
        const key = p.join(','), rev = p.slice().reverse().join(',');
        const s = p.map((i) => grid[i]).join(''), sr = s.split('').reverse().join('');
        const w = words.find((x) => !found.has(x.w) && (x.cells.join(',') === key || x.cells.join(',') === rev || x.w === s || x.w === sr));
        if (!w) return false;
        if (w.w === s || w.w === sr) w.cells = w.w === s ? p : p.slice().reverse();
        found.add(w.w);
        addLine(w, true);
        w.el.classList.add('done'); w.el.firstChild.style.background = w.hue; w.el.lastChild.textContent = w.w; w.el.style.background = `color-mix(in srgb, ${w.hue} 55%, var(--p-paper))`;
        bar.set('f', found.size + ' / ' + words.length);
        ctx.sfx.good(); ctx.vibrate(10);
        if (found.size === words.length) win();
        return true;
      }
      const data2 = () => ({ size: n, blind, time: limit, dirs: dirSet || 'std', theme });
      function win() {
        done = true; timer.stop();
        const t = Math.max(1, timer.get()), bk = mode === 'std' ? n : n + ':' + mode;
        const nb = !isLevel && ctx.best(bk) != null & ctx.setBest(bk, t, 'min');
        ctx.setStat('wins', ctx.stat('wins', 0) + 1);
        ctx.setStat('words', ctx.stat('words', 0) + words.length);
        const ts = ctx.stat('themes', []); if (!ts.includes(theme)) ctx.setStat('themes', ts.concat(theme));
        ctx.timeout(() => ctx.finish({ win: true, score: t, title: T('All found', 'Alles gevonden'), text: T('Theme: ', 'Thema: ') + theme.toLowerCase() + '.', data: data2(), stats: [[T('Time', 'Tijd'), ctx.fmtTime(t), nb], [T('Words', 'Woorden'), words.length], [T('Grid', 'Raster'), n + ' × ' + n]] }), 500);
      }
      function timeUp() {
        done = true; timer.stop();
        ctx.setStat('words', ctx.stat('words', 0) + found.size);
        words.filter((w) => !found.has(w.w)).forEach((w) => { addLine(w, true); w.el.lastChild.textContent = w.w; w.el.style.opacity = '.55'; });
        ctx.sfx.bad();
        ctx.timeout(() => ctx.finish({ win: false, title: T("Time's up", 'Tijd is om'), text: T('Found ' + found.size + ' of ' + words.length + ' words. Theme: ', found.size + ' van de ' + words.length + ' woorden gevonden. Thema: ') + theme.toLowerCase() + '.', data: data2(), stats: [[T('Found', 'Gevonden'), found.size + ' / ' + words.length], [T('Grid', 'Raster'), n + ' × ' + n]] }), 900);
      }

      let start = -1, cur = null, moved = false, tapStart = -1, pid = null;
      ctx.on(gridEl, 'pointerdown', (e) => {
        if (done || pid != null) return;
        e.preventDefault();
        pid = e.pointerId; gridEl.setPointerCapture(e.pointerId);
        const p = cellAt(e); start = p.r * n + p.c; moved = false;
        if (!timer.running) timer.start();
        cur = [start]; showDrag(tapStart >= 0 ? null : cur);
      });
      ctx.on(gridEl, 'pointermove', (e) => {
        if (e.pointerId !== pid || start < 0) return;
        const p = cellAt(e);
        if (p.r * n + p.c !== start) moved = true;
        if (!moved) return;
        if (tapStart >= 0) { cells[tapStart].classList.remove('tap'); tapStart = -1; }
        cur = path(start, p); showDrag(cur);
      });
      const up = (e) => {
        if (e.pointerId !== pid) return;
        pid = null;
        if (start < 0) return;
        if (!moved) {
          // tikmodus: eerste tik = begin, tweede tik = eind
          if (tapStart < 0) { tapStart = start; cells[start].classList.add('tap'); showDrag(null); ctx.sfx.tap(); }
          else {
            const [r0, c0] = rc(tapStart), [r1, c1] = rc(start);
            cells[tapStart].classList.remove('tap');
            const dr = r1 - r0, dc = c1 - c0;
            if ((dr === 0 || dc === 0 || Math.abs(dr) === Math.abs(dc)) && start !== tapStart) {
              const p = path(tapStart, { fr: r1, fc: c1 });
              if (!check(p)) { ctx.sfx.soft(); }
            }
            tapStart = -1; showDrag(null);
          }
        } else {
          if (!check(cur || [])) { if (cur && cur.length > 1) ctx.sfx.soft(); }
          showDrag(null);
        }
        start = -1; cur = null;
      };
      ctx.on(gridEl, 'pointerup', up);
      ctx.on(gridEl, 'pointercancel', (e) => { if (e.pointerId !== pid) return; pid = null; start = -1; cur = null; showDrag(null); });

      root.append(...[seg ? h('div', { class: 'g-row' }, seg) : null, modeSeg ? h('div', { class: 'g-row' }, modeSeg) : null, bar, head, gridEl, list].filter(Boolean));
      timer.start();
    },
  });
})();
