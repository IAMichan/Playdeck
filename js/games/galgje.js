(function () {
  const CATS = { "Dieren": "olifant giraffe krokodil kangoeroe pinguin dolfijn eekhoorn schildpad vlinder libelle egeltje nijlpaard neushoorn zeehond flamingo papegaai struisvogel chimpansee luipaard jaguar hamster konijn kameel dromedaris wasbeer stinkdier vleermuis kikker salamander hagedis octopus kwallen zeepaardje walrus ijsbeer pelikaan ooievaar kolibrie spinnen sprinkhaan", "Eten en drinken": "pannenkoek stroopwafel boterham hagelslag bitterbal frikandel appeltaart chocolade spaghetti lasagne erwtensoep stamppot hutspot oliebol poffertjes ontbijt aardappel komkommer courgette paprika champignon spinazie broccoli bloemkool spruitjes avocado ananas framboos aardbei watermeloen mandarijn sinaasappel citroen pistache hazelnoot pindakaas yoghurt havermout croissant", "In huis": "slaapkamer badkamer keukentafel woonkamer zolder kelder trapleuning schoorsteen vensterbank gordijnen kussen dekbed matras boekenkast wasmachine koelkast vriezer magnetron stofzuiger strijkijzer vaatwasser kapstok voordeur brievenbus deurbel radiator spiegel klerenkast bureau", "Beroepen": "bakker slager timmerman loodgieter elektricien schilder kapper tandarts dokter apotheker brandweerman politieagent leraar juffrouw professor journalist fotograaf architect advocaat rechter piloot stewardess kapitein matroos boerin tuinman postbode chauffeur programmeur ingenieur", "Natuur": "regenboog onweer bliksem donder sneeuwvlok hagelsteen zonsopgang waterval vulkaan woestijn oerwoud gletsjer rivier beekje heuvel bergtop eilanden strand duinen paddenstoel eikenboom kastanje dennenboom zonnebloem madeliefje lavendel brandnetel klaproos", "Vrije tijd": "voetbal hockey tennis zwemmen schaatsen fietsen wandelen kamperen picknick vakantie dierentuin pretpark bioscoop museum theater concert gitaar trompet saxofoon drumstel schaakbord dammen kaartspel puzzelen tekenen knutselen voorlezen", "School": "schooltas potlood liniaal passer rekenmachine schrift woordenboek krijtje schoolbord gymzaal speelplaats klaslokaal huiswerk proefwerk rapport diploma tekenles", "Vervoer": "bromfiets motorfiets autobus vrachtwagen tractor vliegtuig helikopter zeilboot roeiboot veerpont luchtballon caravan camper ambulance skateboard", "Kleding": "spijkerbroek trainingspak regenjas winterjas sjaaltje handschoen sokken pantoffels laarzen sandalen sneakers stropdas overhemd blouse vestje pyjama badpak zwembroek ochtendjas capuchon riempje zonnebril horloge armband halsketting oorbellen", "Lichaam": "schouder elleboog vingers knieschijf wenkbrauw wimpers neusgat tandvlees hersenen longen nieren ruggengraat enkels voetzool duimnagel kuiten bovenarm", "Landen": "nederland frankrijk duitsland spanje portugal oostenrijk zwitserland denemarken zweden noorwegen finland ierland engeland schotland hongarije griekenland turkije marokko egypte canada mexico australie" };
  const MAX = 10;
  const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  // Galg: één lijn per fout (10 stuks).
  const PARTS = [
    '<path d="M14 112h52"/>', '<path d="M30 112V10"/>', '<path d="M30 10h44"/>', '<path d="M74 10v14"/>',
    '<circle cx="74" cy="33" r="9"/>', '<path d="M74 42v32"/>', '<path d="M74 50l-13 12"/>', '<path d="M74 50l13 12"/>',
    '<path d="M74 74l-11 18"/>', '<path d="M74 74l11 18"/>',
  ];

  const css = `
  .gg-wrap { display: grid; grid-template-columns: 120px 1fr; gap: 18px; align-items: center; width: min(100%, 520px); }
  .gg-svg { width: 120px; height: 125px; color: var(--ink); stroke-width: 3.2; }
  .gg-svg .base { stroke: var(--line); }
  .gg-svg .on { stroke-dasharray: 160; stroke-dashoffset: 160; animation: gg-draw .45s var(--ease) forwards; }
  .gg-svg.lost .on { stroke: var(--bad); }
  @keyframes gg-draw { to { stroke-dashoffset: 0; } }
  .gg-info { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .gg-cat { font-size: 11px; font-weight: 650; color: var(--muted); text-transform: uppercase; letter-spacing: .08em; }
  .gg-lives { display: flex; gap: 4px; }
  .gg-lives i { flex: 1; max-width: 18px; height: 6px; border-radius: 3px; background: var(--surface-3); transition: background .25s; }
  .gg-lives i.used { background: var(--bad); }
  .gg-word { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 36px)); gap: 5px; justify-content: center; width: min(100%, 560px); }
  .gg-word span { height: clamp(32px, 10vw, 46px); display: grid; place-items: center; border-bottom: 2.5px solid var(--ink-2); font-size: min(26px, calc((100vw - 40px) / var(--n) * .6)); font-weight: 680; text-transform: uppercase; }
  .gg-word span.show { animation: pop .25s var(--ease); }
  .gg-word span.missed { color: var(--bad); border-bottom-color: var(--bad); }
  .gg-word.won span { color: var(--ok); border-bottom-color: var(--ok); }
  .gg-setup { display: flex; flex-direction: column; gap: 12px; width: min(100%, 400px); padding: 20px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); box-shadow: var(--shadow-sm); }
  .gg-setup h3 { margin: 0; font-size: 17px; letter-spacing: -.015em; }
  .gg-setup p { margin: 0; color: var(--muted); font-size: 13.5px; }
  .gg-setup label { display: flex; flex-direction: column; gap: 5px; font-size: 12px; font-weight: 600; color: var(--muted); }
  .gg-setup input { height: 44px; border-radius: 11px; border: 1px solid var(--line); background: var(--surface-2); color: var(--ink); padding: 0 12px; font: inherit; font-size: 16px; font-weight: 450; outline: none; }
  .gg-setup input:focus { border-color: var(--accent); }
  .gg-err { color: var(--bad); font-size: 13px; min-height: 18px; }
  .gg-turn { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--muted); }
  .gg-turn b { color: var(--ink); }
  .gg-dot { width: 10px; height: 10px; border-radius: 50%; }
  @media (max-width: 380px) { .gg-wrap { grid-template-columns: 96px 1fr; gap: 12px; } .gg-svg { width: 96px; height: 100px; } }
  `;

  App.register({
    id: 'galgje', name: 'Galgje', cat: 'Woord',
    desc: 'Raad het woord letter voor letter voordat de galg af is.',
    tags: 'hangman woord raden',
    daily: true,
    score: { unit: 'moves', better: 'min' },
    players: { min: 1, max: 2 },
    icon: '<path d="M4 21h9M7 21V3h9v3"/><circle cx="16" cy="9" r="2.5"/><path d="M16 11.5v5M13.5 14h5M16 16.5l-2 3M16 16.5l2 3"/>',
    bestLabel: (s) => { const w = s.get('stat:wins', 0); return w ? w + ' geraden' : null; },
    help: `<p>Raad het woord door letters te kiezen. Elke letter die niet in het woord zit, tekent een lijn aan de galg. Na <b>10 fouten</b> is het spel voorbij.</p>
      <ul><li>De categorie staat boven de galg als hint.</li><li>Je score is het aantal fouten: hoe minder, hoe beter.</li>
      <li>Samen spelen: speler 1 bedenkt een woord, speler 2 raadt.</li><li>Typ met je toetsenbord of tik op de letters.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const duo = ctx.mode === 'local' && ctx.players && ctx.players.length >= 2;
      const lvl = duo ? 'all' : ctx.option('lvl', 'all');
      const pool = [];
      for (const cat in CATS) for (const w of CATS[cat].split(' ')) {
        if (lvl === 'short' && w.length > 8) continue;
        if (lvl === 'long' && w.length < 9) continue;
        pool.push([w, cat]);
      }
      const seg = duo ? null : ctx.optionSeg('lvl', [['all', 'Alle woorden'], ['short', 'Kort'], ['long', 'Lang']], 'all');

      if (duo) setup(); else play(...ctx.pick(pool));

      function setup() {
        const [p1, p2] = ctx.players;
        const word = h('input', { type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, maxlength: 14, placeholder: 'Bijvoorbeeld: vuurtoren' });
        const hint = h('input', { type: 'text', autocomplete: 'off', maxlength: 24, placeholder: 'Optioneel, bijvoorbeeld: gebouw' });
        const err = h('div', { class: 'gg-err' });
        const go = () => {
          const w = word.value.trim().toLowerCase();
          if (!/^[a-z]{3,14}$/.test(w)) { err.textContent = 'Gebruik 3 tot 14 letters, zonder spaties of accenten.'; word.focus(); return; }
          setupEl.remove();
          play(w, hint.value.trim() || 'Bedacht door ' + p1.name);
        };
        ctx.on(word, 'keydown', (e) => { if (e.key === 'Enter') go(); });
        ctx.on(hint, 'keydown', (e) => { if (e.key === 'Enter') go(); });
        const setupEl = h('div', { class: 'gg-setup' },
          h('h3', null, p1.avatar + ' ' + p1.name + ', bedenk een woord'),
          h('p', null, p2.name + ' kijkt even niet. Daarna raadt ' + p2.name + ' het woord.'),
          h('label', null, 'Geheim woord', word), h('label', null, 'Hint', hint), err,
          h('button', { class: 'btn primary block', onclick: go }, 'Geef door aan ' + p2.name));
        root.append(setupEl);
        ctx.timeout(() => word.focus(), 50);
      }

      function play(word, cat) {
        const guessed = new Set();
        let miss = 0, over = false;
        const letters = [...new Set(word)];
        const svg = ctx.svg(PARTS.map((p) => p.replace('<path', '<path class="base"').replace('<circle', '<circle class="base"')).join('') + '<g class="parts"></g>', 'gg-svg', '0 0 100 120');
        const parts = svg.querySelector('.parts');
        const lives = h('div', { class: 'gg-lives' }, ctx.range(MAX).map(() => h('i')));
        const info = h('div', { class: 'gg-info' }, h('div', { class: 'gg-cat' }, cat), lives, h('div', { class: 'g-msg', style: { textAlign: 'left' } }, h('b', null, word.length), ' letters'));
        const bar = ctx.bar([{ key: 'f', label: 'Fouten', value: '0 / ' + MAX }, { key: 'l', label: 'Te gaan', value: '', hl: true }]);
        const wordEl = h('div', { class: 'gg-word board', style: { '--n': word.length } }, word.split('').map(() => h('span')));
        const keyEls = {};
        const kb = h('div', { class: 'kb' }, ROWS.map((row) => h('div', { class: 'r' }, row.split('').map((c) => (keyEls[c] = h('button', { onclick: () => guess(c) }, c))))));
        const turn = duo ? h('div', { class: 'gg-turn' }, h('i', { class: 'gg-dot', style: { background: ctx.players[1].color } }), h('span', null, h('b', null, ctx.players[1].name), ' raadt het woord van ' + ctx.players[0].name)) : null;

        function render(fresh) {
          word.split('').forEach((c, i) => {
            const s = wordEl.children[i], show = guessed.has(c);
            if (show && !s.textContent) { s.textContent = c; if (fresh) s.classList.add('show'); }
          });
          lives.querySelectorAll('i').forEach((el, i) => el.classList.toggle('used', i < miss));
          bar.set('f', miss + ' / ' + MAX);
          const left = letters.filter((c) => !guessed.has(c)).length; bar.set('l', left + (left === 1 ? ' letter' : ' letters'));
        }
        function guess(c) {
          if (over || guessed.has(c)) return;
          guessed.add(c);
          if (word.includes(c)) { keyEls[c].classList.add('hit'); ctx.sfx.good(); }
          else {
            keyEls[c].classList.add('miss'); miss++; ctx.sfx.bad(); ctx.vibrate(20);
            parts.insertAdjacentHTML('beforeend', PARTS[miss - 1].replace(/^<(\w+)/, '<$1 class="on"'));
          }
          render(true);
          if (letters.every((l) => guessed.has(l))) end(true);
          else if (miss >= MAX) end(false);
        }
        function end(won) {
          over = true;
          if (!won) { svg.classList.add('lost'); word.split('').forEach((c, i) => { const s = wordEl.children[i]; if (!s.textContent) { s.textContent = c; s.classList.add('missed'); } }); }
          else wordEl.classList.add('won');
          const W = word.toUpperCase();
          if (duo) {
            const [p1, p2] = ctx.players, winner = won ? 1 : 0;
            ctx.timeout(() => ctx.finish({ win: true, winner, ranking: won ? [1, 0] : [0, 1], score: miss, title: (won ? p2 : p1).name + ' wint', text: won ? p2.name + ' raadde <b>' + W + '</b> met ' + miss + ' ' + (miss === 1 ? 'fout' : 'fouten') + '.' : p2.name + ' kwam er niet uit. Het woord was <b>' + W + '</b>.', stats: [['Woord', W], ['Fouten', miss + ' / ' + MAX]] }), 700);
            return;
          }
          if (won) {
            ctx.setStat('wins', ctx.stat('wins', 0) + 1);
            const nb = ctx.best(lvl) != null & ctx.setBest(lvl, miss, 'min');
            ctx.timeout(() => ctx.finish({ win: true, score: miss, title: miss === 0 ? 'Foutloos' : 'Geraden', text: 'Het woord was <b>' + W + '</b>.', stats: [['Fouten', miss + ' / ' + MAX, nb], ['Categorie', cat]] }), 700);
          } else ctx.timeout(() => ctx.finish({ win: false, score: MAX, title: 'Opgehangen', text: 'Het woord was <b>' + W + '</b>.', stats: [['Categorie', cat]] }), 700);
        }
        ctx.keys((e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (/^[a-zA-Z]$/.test(e.key)) guess(e.key.toLowerCase()); });
        root.append(...[seg ? h('div', { class: 'g-row' }, seg) : null, turn, bar, h('div', { class: 'gg-wrap' }, svg, info), wordEl, kb].filter(Boolean));
        render(false);
      }
    },
  });
})();
