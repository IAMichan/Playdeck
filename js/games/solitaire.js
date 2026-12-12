(function () {
  const T = App.T;
  const SUITS = ['♠︎', '♥︎', '♦︎', '♣︎']; // spades, hearts, diamonds, clubs
  const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'V', 'H'];
  /** Rank as shown on the card: in English J, Q, K (the internal codes stay B, V, H). */
  const RANK_SHOW = App.lang === 'nl' ? {} : { B: 'J', V: 'Q', H: 'K' };
  const showRank = (r) => RANK_SHOW[r] || r;
  const suitOf = (id) => (id / 13) | 0, rankOf = (id) => (id % 13) + 1, red = (id) => suitOf(id) === 1 || suitOf(id) === 2;

  /* ---------- card drawings (custom style, flat illustration) ---------- */
  const INK = '#231F2A';
  const SUIT_SVG = {
    h: '<path d="M12 21C5 15.6 2.5 12.2 2.5 8.6 2.5 5.7 4.7 3.5 7.4 3.5c1.9 0 3.6 1 4.6 2.7 1-1.7 2.7-2.7 4.6-2.7 2.7 0 4.9 2.2 4.9 5.1 0 3.6-2.5 7-9.5 12.4z"/>',
    r: '<path d="M12 1.8l7.6 10.2L12 22.2 4.4 12z"/>',
    s: '<path d="M12 2C9 6 3 9.5 3 14c0 2.7 2 4.6 4.5 4.6 1.6 0 3-.8 3.7-2L10 21.5h4l-1.2-4.9c.7 1.2 2.1 2 3.7 2 2.5 0 4.5-1.9 4.5-4.6C21 9.5 15 6 12 2z"/>',
    k: '<circle cx="12" cy="7.3" r="4.4"/><circle cx="6.8" cy="14" r="4.4"/><circle cx="17.2" cy="14" r="4.4"/><path d="M12 11l-1.8 10.5h3.6z"/>',
  };
  const suitSvg = (su, cls) => '<svg class="' + (cls || 'su') + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + SUIT_SVG[su] + '</svg>';
  function faceSvg(r, su) {
    const isRed = su === 'h' || su === 'r', joker = r === 'X';
    const tint = joker ? '#EFE6FA' : isRed ? '#FBE3DC' : '#E1E8F4';
    const body = joker ? '#7B5CC8' : isRed ? '#D6453D' : '#22324F';
    const st = ' stroke="' + INK + '" stroke-width="1.5" stroke-linejoin="round"';
    let back = '', top = '';
    if (r === 'V') back = '<path d="M9.5 34c-1.5-12 3-19 10.5-19s12 7 10.5 19c-2 1.5-4 1.5-5 0V26c-2.5-1-4.5-2.5-5.5-4.5-1 2-3 3.5-5.5 4.5v8c-1 1.5-3 1.5-5 0z" fill="#9A5530"' + st + '/>';
    if (r === 'H') top = '<path d="M13 30c.5 6 3.5 8.5 7 8.5s6.5-2.5 7-8.5c-2 1.8-4.3 2.4-7 2.4s-5-.6-7-2.4z" fill="#F6EBD3"' + st + '/><path d="M17 30.6q3-1.6 6 0" fill="none" stroke="' + INK + '" stroke-width="1.2" stroke-linecap="round"/>'
      + '<path d="M11.8 19.5l.8-9.5 3.9 4.6L20 8l3.5 6.6 3.9-4.6.8 9.5z" fill="#F2C641"' + st + '/><circle cx="20" cy="15.5" r="1.3" fill="#D6453D"/>';
    if (r === 'V') top = '<path d="M14.5 18.5l1.6-3.6 2.4 1.8L20 13l1.5 3.7 2.4-1.8 1.6 3.6z" fill="#F2C641"' + st + '/>';
    if (r === 'B') top = '<path d="M11.4 23.5c-.4-6.5 3.6-10 8.6-10s9 3.5 8.6 10c-2.6-1.4-5.5-2-8.6-2s-6 .6-8.6 2z" fill="#4E9F5E"' + st + '/><path d="M26.5 16c3-4.5 6.5-6 9-5-2 1.5-4.5 4-6.5 7.5z" fill="#F2C641"' + st + '/>';
    if (joker) top = '<path d="M12 22.5L6 10.5l9 4.5L20 6l5 9 9-4.5-6 12z" fill="#7B5CC8"' + st + '/><path d="M20 6l5 9 9-4.5-6 12h-8z" fill="#F2C641"' + st + '/><circle cx="6" cy="10.5" r="2" fill="#F2C641"' + st + '/><circle cx="34" cy="10.5" r="2" fill="#7B5CC8"' + st + '/><circle cx="20" cy="5.5" r="2" fill="#E0679A"' + st + '/>';
    const chest = joker ? '<circle cx="20" cy="46" r="2.4" fill="#F2C641"' + st + '/>' : '<g transform="translate(16.4 42.5) scale(.3)" fill="' + (isRed ? '#FBE3DC' : '#F6EBD3') + '">' + SUIT_SVG[su] + '</g>';
    return '<svg class="fig" viewBox="0 0 40 54" aria-hidden="true"><rect x="1" y="1" width="38" height="52" rx="4" fill="' + tint + '"' + st + '/>'
      + back + '<path d="M4.5 53c0-10.5 6.5-15.5 15.5-15.5s15.5 5 15.5 15.5z" fill="' + body + '"' + st + '/>'
      + '<path d="M14 38.4l6 5.6 6-5.6" fill="none" stroke="#F2C641" stroke-width="2.4" stroke-linejoin="round"/>' + chest
      + '<rect x="17.5" y="32" width="5" height="6" fill="#EFC39A"' + st + '/>'
      + '<circle cx="20" cy="26.5" r="7.8" fill="#F5CFA8"' + st + '/>'
      + '<circle cx="17.3" cy="26" r=".95" fill="' + INK + '"/><circle cx="22.7" cy="26" r=".95" fill="' + INK + '"/>'
      + '<circle cx="15.6" cy="29" r="1.3" fill="#E0679A" opacity=".45"/><circle cx="24.4" cy="29" r="1.3" fill="#E0679A" opacity=".45"/>'
      + (r === 'H' ? '' : '<path d="M18 29.6q2 1.5 4 0" fill="none" stroke="' + INK + '" stroke-width="1.1" stroke-linecap="round"/>')
      + top + '</svg>';
  }

  const css = `
  .sl-felt { width: min(100%, 664px); padding: 12px; border-radius: 18px; border: 8px solid var(--p-wood-d);
    background: radial-gradient(ellipse at 50% 30%, rgba(255,255,255,.08), transparent 70%), radial-gradient(rgba(0,0,0,.08) 1px, transparent 1.4px) 0 0 / 5px 5px, var(--p-felt);
    box-shadow: 0 0 0 2px var(--ill-ink), inset 0 0 0 2px var(--ill-ink), inset 0 4px 0 2px rgba(0,0,0,.18), 0 6px 0 2px var(--ill-shadow); }
  .sl { --gap: clamp(4px, 1.2vw, 10px); --sl-face: #FFFCF3; --sl-black: #231F2A; --sl-red: var(--p-red); position: relative; isolation: isolate; width: 100%; user-select: none; -webkit-user-select: none; touch-action: none; }
  .sl-slot { position: absolute; border-radius: calc(var(--cw) * .1); border: 2px dashed rgba(246, 235, 211, .35); background: rgba(0,0,0,.1); display: grid; place-items: center; color: rgba(246, 235, 211, .45); font-size: calc(var(--cw) * .4); font-weight: 800; }
  .sl-slot svg { width: 42%; height: 42%; }
  .sl-slot.stock { cursor: pointer; color: var(--p-cream); }
  .sl-card { position: absolute; left: 0; top: 0; width: var(--cw); height: var(--ch); border-radius: calc(var(--cw) * .11); background: var(--sl-face); color: var(--sl-black);
    border: 1.5px solid var(--ill-ink); box-shadow: 0 2px 0 rgba(35,31,42,.3); cursor: pointer; will-change: transform;
    transition: transform .22s var(--ease); font-weight: 800; line-height: 1; overflow: hidden; }
  .sl-card.red { color: var(--sl-red); }
  .sl-card .c { position: absolute; z-index: 1; left: 6%; top: 5%; display: flex; align-items: center; gap: 1px; font-size: calc(var(--cw) * .3); letter-spacing: -.06em; }
  .sl-card .c .su { width: calc(var(--cw) * .22); height: calc(var(--cw) * .22); }
  .sl-card .m { position: absolute; inset: 25% 13% 15% 13%; display: grid; place-items: center; }
  .sl-card .m .big { width: 62%; height: auto; filter: drop-shadow(0 1.5px 0 rgba(35,31,42,.22)); }
  .sl-card .m .fig { width: auto; height: 100%; max-width: 100%; }
  .sl-card .b { position: absolute; right: 6%; bottom: 4%; font-size: calc(var(--cw) * .22); transform: rotate(180deg); opacity: .9; }
  .sl-card.down { background-color: #B83A33; cursor: default;
    background-image: radial-gradient(circle at 50% 50%, #F2C641 0 calc(var(--cw) * .09), var(--ill-ink) calc(var(--cw) * .09 + .5px) calc(var(--cw) * .12), transparent calc(var(--cw) * .12 + .5px)),
      repeating-linear-gradient(45deg, rgba(246,235,211,.35) 0 1.2px, transparent 1.2px 6px), repeating-linear-gradient(-45deg, rgba(246,235,211,.35) 0 1.2px, transparent 1.2px 6px); }
  .sl-card.down::after { content: ""; position: absolute; inset: 5%; border-radius: calc(var(--cw) * .07); border: 1.5px solid rgba(255, 252, 243, .8); }
  .sl-card.down > * { display: none; }
  .sl-card.drag { transition: none; box-shadow: 0 2px 0 rgba(35,31,42,.3), 0 10px 0 rgba(0,0,0,.18); }
  .sl-card.nope { animation: slNope .32s; }
  @keyframes slNope { 0%,100% { translate: 0 0; } 25%,75% { translate: -4px 0; } 50% { translate: 4px 0; } }
  .sl-tools { display: flex; gap: 8px; justify-content: space-between; align-items: center; width: min(100%, 640px); }
  .sl-tools .g-row { width: auto; }
  .sl-slot.stock.nopass { color: rgba(246, 235, 211, .3); cursor: default; }
  .sl .cnt { position: absolute; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: var(--p-yellow); color: var(--ill-ink); border: 1.5px solid var(--ill-ink); font-size: 11.5px; font-weight: 800; display: grid; place-items: center; z-index: 400; }
  .sl.spider .sl-card .c { font-size: calc(var(--cw) * .34); }
  .sl.spider .sl-card .b { display: none; }
  .sl-kind { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
  @media (max-width: 520px) { .sl-felt { padding: 7px; border-width: 6px; border-radius: 14px; } .sl-card { border-width: 1.2px; } }
  `;

  /* ---------- variants ---------- */
  const KINDS = [['klondike', 'Klondike'], ['vegas', 'Vegas'], ['spider1', T('Spider 1 suit', 'Spin 1 kleur')], ['spider2', T('Spider 2 suits', 'Spin 2 kleuren')]];

  /* ---------- levels ---------- */
  // [kind, draw, goal, n, limit in seconds, fixed deal (seed), max moves]
  // The fixed deals were checked beforehand with a solver: the goal is achievable in that deal.
  const LV = [
    ['klondike', 1, 'foundation', 8, 0, 1006], ['klondike', 1, 'foundation', 12, 0, 1008], ['klondike', 1, 'foundation', 16, 0, 1011], ['klondike', 1, 'foundation', 20, 0, 1012],
    ['klondike', 1, 'solve', 0, 0, 1013], ['klondike', 1, 'foundation', 26, 0, 1015], ['klondike', 1, 'solve', 0, 0, 1016], ['klondike', 1, 'solve', 0, 0, 1017],
    ['klondike', 1, 'foundation', 30, 300, 1018], ['klondike', 1, 'solve', 0, 600, 1019],
    ['spider1', 1, 'runs', 1], ['spider1', 1, 'runs', 2], ['spider1', 1, 'runs', 3], ['spider1', 1, 'runs', 4], ['spider1', 1, 'runs', 5],
    ['spider1', 1, 'runs', 6], ['spider1', 1, 'runs', 8], ['spider1', 1, 'runs', 8], ['spider1', 1, 'runs', 4, 420], ['spider1', 1, 'runs', 8, 1200],
    ['klondike', 3, 'foundation', 10, 0, 2002], ['klondike', 3, 'foundation', 16, 0, 2009], ['klondike', 3, 'solve', 0, 0, 2011], ['klondike', 3, 'foundation', 24, 0, 2029],
    ['klondike', 3, 'solve', 0, 0, 2032], ['klondike', 3, 'solve', 0, 0, 2036], ['klondike', 3, 'solve', 0, 0, 2000], ['klondike', 3, 'foundation', 30, 360, 2042],
    ['klondike', 3, 'solve', 0, 600, 2044], ['klondike', 3, 'solve', 0, 0, 2004],
    ['vegas', 1, 'vegas', 0, 0, 3001], ['vegas', 1, 'vegas', 0, 0, 3002], ['vegas', 1, 'vegas', 20, 0, 3008], ['vegas', 3, 'vegas', 20, 0, 4023],
    ['vegas', 1, 'vegas', 40, 0, 3017], ['vegas', 1, 'vegas', 50, 0, 3027], ['vegas', 3, 'vegas', 50, 0, 4041], ['vegas', 1, 'vegas', 70, 0, 3028],
    ['vegas', 1, 'vegas', 100, 0, 3029], ['vegas', 1, 'solve', 0, 0, 5054],
    ['klondike', 1, 'solve', 0, 0, 1076, 150], ['klondike', 1, 'solve', 0, 0, 1035, 145], ['klondike', 1, 'solve', 0, 480, 1020], ['klondike', 1, 'solve', 0, 0, 1140, 145],
    ['klondike', 1, 'solve', 0, 0, 1023, 140], ['klondike', 1, 'solve', 0, 420, 1009], ['klondike', 1, 'solve', 0, 0, 1030, 135], ['klondike', 3, 'solve', 0, 0, 2050, 130],
    ['klondike', 1, 'solve', 0, 0, 1081, 130], ['klondike', 1, 'solve', 0, 600, 1014],
    ['spider2', 1, 'runs', 1], ['spider2', 1, 'runs', 2], ['spider1', 1, 'runs', 8, 900], ['spider2', 1, 'runs', 3], ['klondike', 3, 'solve', 0, 0, 2010],
    ['spider2', 1, 'runs', 4], ['klondike', 1, 'solve', 0, 0, 1024, 165], ['spider1', 1, 'runs', 8, 720], ['spider2', 1, 'runs', 5], ['klondike', 3, 'solve', 0, 480, 2014],
  ];
  const mmss = (t) => Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  const levels = {
    count: LV.length,
    worlds: [[T('First cards', 'Eerste kaarten'), 1], [T('Spider', 'Spin'), 11], [T('Draw three', 'Trek drie'), 21], ['Vegas', 31], [T('Move master', 'Zettenmeester'), 41], [T('Spider\'s web', 'Spinnenweb'), 51]],
    get(n) {
      const [kind, draw, target, num, limit, deal, maxMoves] = LV[Math.max(0, Math.min(LV.length - 1, n - 1))];
      const spider = kind.startsWith('spider'), two = kind === 'spider2';
      const options = { kind, goal: target, n: num, limit: limit || 0, deal: deal || 0, maxMoves: maxMoves || 0 };
      if (!spider) options.draw = draw;
      let goal;
      if (target === 'foundation') goal = T('Move ' + num + ' cards to the foundations', 'Leg ' + num + ' kaarten af');
      else if (target === 'vegas') goal = T('Score ' + num + ' Vegas points', 'Haal ' + num + ' Vegas-punten');
      else if (target === 'runs') goal = num >= 8 ? T('Solve Spider', 'Los Spin op') : T('Complete ' + num + (num === 1 ? ' run' : ' runs'), 'Maak ' + num + (num === 1 ? ' complete reeks' : ' complete reeksen'));
      else goal = kind === 'vegas' ? T('Solve it in one round', 'Los op in één ronde') : T('Solve the game', 'Los het spel op');
      if (maxMoves) goal += T(' in at most ' + maxMoves + ' moves', ' in hoogstens ' + maxMoves + ' zetten');
      if (limit) goal += T(' within ', ' binnen ') + mmss(limit);
      goal += spider ? (two ? T(' (2 suits)', ' (2 kleuren)') : T(' (1 suit)', ' (1 kleur)')) : T(' (draw ', ' (trek ') + draw + ')';
      // stars by time (or by moves for a move goal)
      let t2, t3;
      if (limit) { t2 = Math.round(limit * 0.8); t3 = Math.round(limit * 0.55); }
      else if (target === 'foundation') { t2 = num * 12; t3 = Math.max(60, num * 7); }
      else if (target === 'runs') { t2 = num * (two ? 150 : 90); t3 = num * (two ? 90 : 50); }
      else if (target === 'vegas') { t2 = 420; t3 = 240; }
      else { t2 = draw === 3 ? 480 : 420; t3 = draw === 3 ? 300 : 240; }
      if (maxMoves) {
        return {
          options, goal,
          pass: (r) => !!(r.win && r.data && r.data.moves <= maxMoves),
          stars: (r) => (r.data.moves <= maxMoves - 15 && !r.hints ? 3 : 2),
          starsText: T('Three stars: at most ' + (maxMoves - 15) + ' moves without Undo.', 'Drie sterren: hoogstens ' + (maxMoves - 15) + ' zetten zonder Ongedaan.'),
        };
      }
      return {
        options, goal,
        stars: (r) => (r.score <= t3 ? 3 : r.score <= t2 ? 2 : 1),
        starsText: T('Stars: 2★ within ' + mmss(t2) + ', 3★ within ' + mmss(t3) + '.', 'Sterren: 2★ binnen ' + mmss(t2) + ', 3★ binnen ' + mmss(t3) + '.'),
      };
    },
  };

  /* The values players may change in the Sandbox (App.tune, docs/game-contract.md). Draw 1 or 3 stays an option: it is
     fixed in the daily challenge and the levels. */
  const NO_LIMIT = 11; // redeals at the top of the slider: as often as you like, as in classic Klondike
  const onOff = (v) => (v ? T('On', 'Aan') : T('Off', 'Uit'));
  const TUNE = [
    { key: 'redeals', name: T('Passes through the pile', 'Keren door de stapel'), desc: T('Klondike: how often you may turn the pile over again. Vegas keeps its own rule.', 'Klondike: hoe vaak je de stapel opnieuw mag omdraaien. Vegas houdt zijn eigen regel.'), min: 0, max: NO_LIMIT, step: 1, def: NO_LIMIT, fmt: (v) => (v >= NO_LIMIT ? '∞' : String(v)) },
    { key: 'open', name: T('Deal face up', 'Open delen'), desc: T('Every card in the columns starts face up.', 'Alle kaarten in de kolommen liggen meteen open.'), min: 0, max: 1, step: 1, def: 0, restart: true, fmt: onOff },
    { key: 'vegasCard', name: T('Vegas points per card', 'Vegas-punten per kaart'), min: 1, max: 20, step: 1, def: 5 },
    { key: 'vegasBuy', name: T('Vegas stake', 'Vegas-inzet'), desc: T('The points you start Vegas with below zero.', 'Met hoeveel punten onder nul je Vegas begint.'), min: 0, max: 104, step: 4, def: 52, restart: true, fmt: (v) => (v ? '−' + v : '0') },
  ];

  App.register({
    id: 'solitaire', name: T('Solitaire', 'Patience'), cat: 'cards',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('A guided first round.', 'Een begeleid eerste potje.') }, { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with the passes through the pile, an open deal and the Vegas points.', 'Zandbak: speel met het aantal keren door de stapel, open delen en de Vegas-punten.') }, { by: 'IAMichan', date: '2026-12-11', what: T('The cards no longer show through the game menu and dialogs.', 'De kaarten schijnen niet meer door het spelmenu en vensters heen.') }, { by: 'IAMichan', date: '2026-12-12', what: T('Only properly built runs can be moved.', 'Alleen goed gebouwde reeksen kunnen worden verplaatst.') }],
    tutorial: {
      options: { kind: 'klondike', draw: 1 },
      seed: 2026,
      steps: [
        { target: '.sl.board', text: T('Goal: move every card to the four piles at the top right, one suit per pile, from ace up to king.', 'Doel: leg alle kaarten op de vier stapels rechtsboven, één kleur per stapel, van aas tot heer.') },
        { target: '.sl-slot.stock', waitFor: 'draw', text: T('Tap the face-down pile at the top left to turn over a card.', 'Tik op de dichte stapel linksboven om een kaart om te draaien.') },
        { target: '.sl-felt', waitFor: 'move', text: T('In the columns you build down, alternating red and black. Tap a face-up card and it jumps to the best spot. Find a card that fits.', 'In de kolommen leg je aflopend, om en om rood en zwart. Tik op een open kaart en hij springt naar de beste plek. Zoek een kaart die past.') },
        { target: '.sl-felt', text: T('You can also drag a card, or a whole face-up run. Only a king may go on an empty column.', 'Je kunt een kaart ook slepen, of een hele open reeks. Op een lege kolom mag alleen een heer.') },
        { target: '.tb-undo', text: T('Wrong move? Undo is always there. Now try to finish the game!', 'Verkeerde zet? Ongedaan maken kan altijd. Probeer het spel nu uit te spelen!') },
      ],
    },
    desc: T('Classic Klondike: build up every suit in order.', 'Klassiek Klondike: leg alle kaarten op volgorde per kleur.'),
    tags: 'solitaire klondike kaarten patience spider spin vegas',
    daily: true,
    score: { unit: 'time', better: 'min' },
    zen: { hide: ['t'] }, undo: true,
    icon: '<rect x="4" y="3.5" width="11" height="15" rx="2"/><path d="M9 21h8.5a2 2 0 0 0 2-2V8"/><path d="M9.5 8.3c-1.4 1.2-2.3 2-2.3 3a1.3 1.3 0 0 0 2.3.8 1.3 1.3 0 0 0 2.3-.8c0-1-.9-1.8-2.3-3zM9.5 12v2"/>',
    bestLabel: (rec) => { const v = rec.get('rec:draw=1', null) ?? rec.get('rec:draw=3', null); return v != null ? App.fmtTime(v) : null; },
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Choose a card', 'Kies een kaart') },
      { keys: 'Enter', pad: 'A', touch: T('Tap the card', 'Tik op de kaart'), do: T('Move the card where it fits', 'Kaart verplaatsen naar waar hij past') },
      { keys: ['Space', 'D'], pad: 'X', touch: T('Tap the face-down pile', 'Tik op de dichte stapel'), do: T('Draw from the stock', 'Van de stapel pakken') },
      { keys: ['U', 'Ctrl+Z'], pad: 'LB', touch: T('Tap the Undo button', 'Tik op Ongedaan maken'), do: T('Undo', 'Ongedaan maken') },
    ],
    help: T(
      `<p>Move all the cards onto the four piles at the top right, one suit per pile, in order from ace to king.</p>
      <h3>Rules</h3><ul>
      <li>In the seven columns you build down in alternating red and black. You can also move a whole face-up run that is built that way, and take a card back from the foundations.</li>
      <li>Only a king (K) can go on an empty column.</li>
      <li>Tap the face-down pile at the top left to draw cards. When it's empty, tap to start over.</li></ul>
      <h3>Variants</h3><ul>
      <li><b>Draw 1 or Draw 3</b>: how many cards you draw from the pile at a time.</li>
      <li><b>Vegas</b>: Klondike with points. You start at -52 and get 5 points for every card on the foundations (take one back and you lose 5). With Draw 1 you can go through the pile only once, with Draw 3 three times. Stop whenever you like.</li>
      <li><b>Spider</b>: ten columns with two decks of cards (104). Build down regardless of suit. A run of the same suit can be moved as a whole. A complete run from king to ace disappears automatically. Tap the pile to deal one card onto every column (only when no column is empty). With 1 suit it's quite doable, with 2 suits it's tougher.</li></ul>
      <h3>Controls</h3><ul>
      <li><b>Tap</b> a card to move it to the best spot automatically.</li>
      <li>Or <b>drag</b> a card or run to where you want it.</li>
      <li>You can always undo. Once the pile is used up and every card in the columns is face up and in order, Klondike finishes itself.</li></ul>
      <p>In the levels you play fixed deals with a goal, such as moving a number of cards to the foundations, a points target in Vegas, a time limit or a maximum number of moves.</p>`,
      `<p>Leg alle kaarten op de vier stapels rechtsboven, per kleur oplopend van aas tot heer.</p>
        <h3>Regels</h3><ul>
        <li>In de zeven kolommen leg je kaarten aflopend en om en om rood en zwart. Je mag ook een hele open reeks verplaatsen die zo is opgebouwd, en een kaart van de stapels rechtsboven terugleggen.</li>
        <li>Op een lege kolom mag alleen een heer (H).</li>
        <li>Tik op de dichte stapel linksboven om kaarten te trekken. Is hij leeg, tik dan om opnieuw te beginnen.</li></ul>
        <h3>Varianten</h3><ul>
        <li><b>Trek 1 of Trek 3</b>: hoeveel kaarten je per keer van de stapel trekt.</li>
        <li><b>Vegas</b>: Klondike met punten. Je begint op -52 en krijgt 5 punten voor elke kaart op de stapels (haal je er een terug, dan gaan er 5 af). Bij Trek 1 mag je de stapel maar één keer doorlopen, bij Trek 3 drie keer. Stop wanneer je wilt.</li>
        <li><b>Spin</b>: tien kolommen met twee spellen kaarten (104). Leg kaarten aflopend op elkaar, de kleur maakt niet uit. Een reeks van dezelfde kleur mag je in zijn geheel verplaatsen. Een complete reeks van heer tot aas verdwijnt vanzelf. Tik op de stapel om op elke kolom een kaart te delen (alleen als er geen kolom leeg is). Met 1 kleur is het goed te doen, met 2 kleuren is het pittiger.</li></ul>
        <h3>Bediening</h3><ul>
        <li><b>Tik</b> op een kaart om hem automatisch naar de beste plek te verplaatsen.</li>
        <li>Of <b>sleep</b> een kaart of reeks naar de gewenste plek.</li>
        <li>Ongedaan maken kan altijd. Zodra de stapel op is en alle kaarten in de kolommen open en op volgorde liggen, rondt Klondike zichzelf af.</li></ul>
        <p>In de levels speel je vaste spellen met een doel, zoals een aantal kaarten afleggen, een puntendoel in Vegas, een tijdlimiet of een maximum aantal zetten.</p>`),
    css,
    levels,
    achievements: [
      { id: 'fast', name: T('Lightning hands', 'Bliksemleggen'), desc: T('Solve Klondike within 3 minutes.', 'Los Klondike op binnen 3 minuten.'), icon: 'bolt', test: (e) => !!(e.win && e.data && e.data.full && e.data.kind === 'klondike' && e.score <= 180) },
      { id: 'draw3', name: T('Three at a time', 'Drie tegelijk'), desc: T('Solve Klondike with Draw 3.', 'Los Klondike op met Trek 3.'), icon: 'starFill', test: (e) => !!(e.win && e.data && e.data.full && e.data.kind !== 'spider1' && e.data.kind !== 'spider2' && e.data.draw === 3) },
      { id: 'thrifty', name: T('Thrifty', 'Zuinig'), desc: T('Solve Klondike in at most 115 moves.', 'Los Klondike op in hoogstens 115 zetten.'), icon: 'medal', test: (e) => !!(e.win && e.data && e.data.full && e.data.kind === 'klondike' && e.data.moves <= 115) },
      { id: 'nopeek', name: T('No peeking', 'Zonder spieken'), desc: T('Solve a game without Undo.', 'Los een spel op zonder Ongedaan.'), icon: 'bulb', test: (e) => !!(e.win && e.data && e.data.full && !e.data.undos) },
      { id: 'vegas', name: T('Vegas winnings', 'Winst in Vegas'), desc: T('Finish a Vegas game with more than 0 points.', 'Eindig een Vegas-spel met meer dan 0 punten.'), icon: 'trophy', test: (e) => !!(e.data && e.data.kind === 'vegas' && e.data.vegas > 0) },
      { id: 'spider1', name: T('Spider catcher', 'Spinnenvanger'), desc: T('Solve Spider with 1 suit.', 'Los Spin met 1 kleur op.'), icon: 'flag', test: (e) => !!(e.win && e.data && e.data.kind === 'spider1' && e.data.runs >= 8) },
      { id: 'spider2', name: T('Two-tone spider', 'Tweekleurige spin'), desc: T('Solve Spider with 2 suits.', 'Los Spin met 2 kleuren op.'), icon: 'crown', test: (e) => !!(e.win && e.data && e.data.kind === 'spider2' && e.data.runs >= 8) },
    ],
    tune: TUNE,
    mount(root, ctx) {
      const { h } = ctx;
      const level = ctx.mode === 'level';
      // kind: Klondike stays without an extra option, so existing records and the daily challenge stay the same
      const lockedKind = !!(ctx.session.options && 'kind' in ctx.session.options);
      let kind = ctx.mode === 'daily' ? 'klondike' : lockedKind ? ctx.option('kind', 'klondike') : ctx.setting('kind', 'klondike');
      if (!KINDS.some((k) => k[0] === kind)) kind = 'klondike';
      if (kind !== 'klondike' && !lockedKind) ctx.option('kind', kind);
      const spider = kind === 'spider1' || kind === 'spider2', vegas = kind === 'vegas';
      let draw = spider ? 1 : +ctx.option('draw', 1);
      if (draw !== 1 && draw !== 3) draw = 1;
      // level goals
      const L = level ? { goal: ctx.option('goal', 'solve'), n: +ctx.option('n', 0), limit: ctx.zen ? 0 : +ctx.option('limit', 0), deal: +ctx.option('deal', 0), maxMoves: ctx.zen ? 0 : +ctx.option('maxMoves', 0) } : null;

      const NC = spider ? 10 : 7, NF = spider ? 8 : 4, NCARD = spider ? 104 : 52;
      const suitOf = spider ? (kind === 'spider1' ? () => 0 : (id) => (((id / 13) | 0) % 2 ? 1 : 0)) : (id) => (id / 13) | 0;
      const rankOf = (id) => (id % 13) + 1, red = (id) => suitOf(id) === 1 || suitOf(id) === 2;

      // ----- state -----
      const deck = L && L.deal ? App.makeRng(L.deal).shuffle(ctx.range(NCARD)) : ctx.shuffle(ctx.range(NCARD));
      const open = !!ctx.tune('open'), stake = -ctx.tune('vegasBuy');
      let S = { stock: [], waste: [], found: ctx.range(NF).map(() => []), tab: ctx.range(NC).map(() => []), up: Array(NCARD).fill(false), moves: 0, vegas: stake, rc: 0 };
      let k = 0;
      if (spider) {
        for (let c = 0; c < NC; c++) { const n = c < 4 ? 6 : 5; for (let r = 0; r < n; r++) { const id = deck[k++]; S.tab[c].push(id); S.up[id] = open || r === n - 1; } }
      } else {
        for (let c = 0; c < 7; c++) for (let r = 0; r <= c; r++) { const id = deck[k++]; S.tab[c].push(id); S.up[id] = open || r === c; }
      }
      while (k < NCARD) S.stock.push(deck[k++]);
      // how often you may turn the pile over (read where it is used: the slider applies at once)
      const maxRc = () => { if (vegas) return draw === 1 ? 0 : 2; const r = ctx.tune('redeals'); return r >= NO_LIMIT ? Infinity : r; };
      const perCard = () => ctx.tune('vegasCard');

      const history = [];
      const snap = () => JSON.stringify(S);
      let busy = false, done = false, undos = 0;

      // ----- UI -----
      const items = [{ key: 't', label: L && L.limit ? T('Left', 'Nog') : T('Time', 'Tijd'), value: L && L.limit ? mmss(L.limit) : '0:00', hl: true }, { key: 'm', label: T('Moves', 'Zetten'), value: 0 }];
      items.push(spider ? { key: 'f', label: T('Runs', 'Reeksen'), value: '0/8' } : { key: 'f', label: T('Foundations', 'Afgelegd'), value: '0/52' });
      if (vegas) items.push({ key: 'v', label: T('Points', 'Punten'), value: stake });
      const bar = ctx.bar(items);
      const timer = ctx.timer((sec) => {
        if (L && L.limit) {
          bar.set('t', mmss(Math.max(0, L.limit - sec)));
          if (sec >= L.limit && !done) timeUp();
        } else bar.set('t', ctx.fmtTime(sec));
      });
      const segs = [];
      if (ctx.mode !== 'daily') {
        if (lockedKind) segs.push(ctx.optionSeg('kind', KINDS, 'klondike'));
        else segs.push(ctx.choice(KINDS, kind, (nv) => { ctx.setSetting('kind', nv); ctx.restart(); }, 'kind'));
      }
      if (!spider) segs.push(ctx.optionSeg('draw', [[1, T('Draw 1', 'Trek 1')], [3, T('Draw 3', 'Trek 3')]], 1));
      const board = h('div', { class: 'sl board' + (spider ? ' spider' : '') });
      const recycle = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3 4v4.5h4.5"/></svg>';
      const cross = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      const slots = {
        stock: h('div', { class: 'sl-slot stock', html: spider ? '' : recycle, 'aria-label': spider ? T('Deal', 'Delen') : T('Stock', 'Stapel') }),
        waste: h('div', { class: 'sl-slot' }),
        found: ctx.range(NF).map(() => h('div', { class: 'sl-slot' }, spider ? showRank('H') : 'A')),
        tab: ctx.range(NC).map(() => h('div', { class: 'sl-slot' }, spider ? '' : showRank('H'))),
      };
      const dealCount = spider ? h('span', { class: 'cnt' }) : null;
      board.append(slots.stock, slots.waste, ...slots.found, ...slots.tab);
      if (dealCount) board.appendChild(dealCount);
      const SU = ['s', 'h', 'r', 'k'];
      const SUITS = ['♠︎', '♥︎', '♦︎', '♣︎'];
      const els = ctx.range(NCARD).map((id) => {
        const r = RANKS[rankOf(id)], su = SU[suitOf(id)], face = 'BVH'.includes(r);
        const el = h('div', { class: 'sl-card' + (red(id) ? ' red' : ''), dataset: { id }, 'aria-label': showRank(r) + ' ' + SUITS[suitOf(id)] },
          h('span', { class: 'c', html: showRank(r) + suitSvg(su) }), h('span', { class: 'm', html: face ? faceSvg(r, su) : suitSvg(su, 'big') }), h('span', { class: 'b' }, showRank(r)));
        board.appendChild(el);
        return el;
      });
      ctx.onUndo(undo);
      const right = h('div', { class: 'g-row' });
      if (vegas) right.prepend(ctx.btn(T('Stop', 'Stoppen'), () => stopVegas(), 'ghost', 'flag'));
      const tools = h('div', { class: 'sl-tools' }, ctx.btn(ctx.locked ? T('Start over', 'Opnieuw') : T('New game', 'Nieuw spel'), () => ctx.restart(), 'ghost', 'restart'), right);

      // ----- geometry -----
      let G = null;
      const pos = {}; // id → { x, y, z }
      function geom() {
        const W = board.clientWidth || 320;
        const gap = parseFloat(getComputedStyle(board).getPropertyValue('--gap')) * (spider ? 0.6 : 1) || 6;
        const cw = (W - gap * (NC - 1)) / NC, ch = cw * 1.4;
        board.style.setProperty('--cw', cw + 'px'); board.style.setProperty('--ch', ch + 'px');
        const top = board.getBoundingClientRect().top + window.scrollY;
        const avail = Math.max(ch * 4, window.innerHeight - (top - window.scrollY) - ch - cw * 0.3 - 90);
        G = { W, gap, cw, ch, colX: (c) => c * (cw + gap), y0: ch + Math.max(gap * 1.6, cw * 0.22), avail };
      }
      function colOffsets(col) {
        const n = col.length; let dn = G.cw * 0.16, upO = G.cw * (spider ? 0.42 : 0.36);
        const need = () => col.slice(0, -1).reduce((s, id) => s + (S.up[id] ? upO : dn), 0);
        if (n > 1 && need() > G.avail) {
          const f = Math.max(0.55, G.avail / need());
          dn *= f; upO *= f;
        }
        return { dn, upO };
      }
      const foundX = (f) => G.colX(spider ? 2 + f : 3 + f);

      function layout() {
        if (!G) geom();
        const { cw, ch, colX, y0 } = G;
        const place = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.width = cw + 'px'; el.style.height = ch + 'px'; };
        place(slots.stock, colX(0), 0); place(slots.waste, colX(1), 0);
        slots.waste.style.visibility = 'hidden';
        slots.found.forEach((s, i) => place(s, foundX(i), 0));
        slots.tab.forEach((s, i) => place(s, colX(i), y0));
        slots.stock.style.opacity = S.stock.length ? 0 : 1;
        let z = 1;
        S.stock.forEach((id, i) => { pos[id] = { x: colX(0) + (spider ? Math.min(4, Math.floor(i / 10)) * cw * 0.08 : 0), y: 0, z: z++ }; });
        const fan = draw === 3 ? Math.min(3, S.waste.length) : 1;
        S.waste.forEach((id, i) => {
          const j = i - (S.waste.length - fan);
          pos[id] = { x: colX(1) + (j > 0 ? j * cw * 0.42 : 0), y: 0, z: z++ };
        });
        S.found.forEach((p, f) => p.forEach((id) => { pos[id] = { x: foundX(f), y: 0, z: z++ }; }));
        let maxY = y0 + ch;
        S.tab.forEach((col, c) => {
          const { dn, upO } = colOffsets(col);
          let y = y0;
          col.forEach((id) => { pos[id] = { x: colX(c), y, z: 100 + z++ }; y += S.up[id] ? upO : dn; });
          if (col.length) maxY = Math.max(maxY, y - (S.up[col[col.length - 1]] ? upO : dn) + ch);
        });
        board.style.height = Math.ceil(maxY + 4) + 'px';
        els.forEach((el, id) => {
          const p = pos[id];
          el.style.transform = `translate(${p.x}px, ${p.y}px)`;
          el.style.zIndex = p.z;
          el.classList.toggle('down', !S.up[id]);
        });
        if (dealCount) {
          const left = Math.ceil(S.stock.length / 10);
          dealCount.textContent = left;
          dealCount.style.display = left ? '' : 'none';
          dealCount.style.left = colX(0) + cw - 14 + 'px'; dealCount.style.top = '-8px';
        }
        if (!spider) {
          const none = !S.stock.length && S.rc >= maxRc();
          if (none !== !!slots.stock.none) { slots.stock.none = none; slots.stock.classList.toggle('nopass', none); slots.stock.innerHTML = none ? cross : recycle; }
        }
        bar.set('m', S.moves);
        bar.set('f', spider ? runs() + '/8' : foundCount() + '/52');
        if (vegas) bar.set('v', S.vegas);
        ctx.canUndo(history.length > 0 && !busy && !done);
      }
      const foundCount = () => S.found.reduce((s, p) => s + p.length, 0);
      const runs = () => S.found.filter((p) => p.length).length;

      // ----- rules -----
      function where(id) {
        let i = S.stock.indexOf(id); if (i >= 0) return { t: 'stock', i };
        i = S.waste.indexOf(id); if (i >= 0) return { t: 'waste', i, top: i === S.waste.length - 1 };
        for (let f = 0; f < NF; f++) { i = S.found[f].indexOf(id); if (i >= 0) return { t: 'found', p: f, i, top: i === S.found[f].length - 1 }; }
        for (let c = 0; c < NC; c++) { i = S.tab[c].indexOf(id); if (i >= 0) return { t: 'tab', p: c, i, top: i === S.tab[c].length - 1 }; }
        return null;
      }
      const canFound = (id, f) => { if (spider) return false; const p = S.found[f]; return p.length ? suitOf(p[p.length - 1]) === suitOf(id) && rankOf(id) === rankOf(p[p.length - 1]) + 1 : rankOf(id) === 1; };
      const canTab = (id, c) => {
        const col = S.tab[c];
        if (!col.length) return spider || rankOf(id) === 13;
        const t = col[col.length - 1];
        return S.up[t] && (spider || red(t) !== red(id)) && rankOf(t) === rankOf(id) + 1;
      };
      /** A run may only move as a whole if it is a valid build: in Klondike descending in alternating colours (which
          matters when the columns are dealt face up), in Spider descending and of one suit. */
      function movable(c, i) {
        const col = S.tab[c];
        if (!S.up[col[i]]) return false;
        for (let j = i + 1; j < col.length; j++) {
          if (rankOf(col[j]) !== rankOf(col[j - 1]) - 1) return false;
          if (spider ? suitOf(col[j]) !== suitOf(col[i]) : red(col[j]) === red(col[j - 1])) return false;
        }
        return true;
      }
      function foundFor(id) { for (let f = 0; f < NF; f++) if (S.found[f].length && canFound(id, f)) return f; for (let f = 0; f < NF; f++) if (canFound(id, f)) return f; return -1; }

      function take(w) {
        if (w.t === 'waste') return [S.waste.pop()];
        if (w.t === 'found') return [S.found[w.p].pop()];
        return S.tab[w.p].splice(w.i);
      }
      function flipTop(c) { const col = S.tab[c]; if (col.length && !S.up[col[col.length - 1]]) S.up[col[col.length - 1]] = true; }
      function afterMove(w) { if (w.t === 'tab') flipTop(w.p); }
      /** Spider: complete runs (king to ace, one suit) are removed automatically. */
      function clearRuns() {
        if (!spider) return false;
        let any = false;
        S.tab.forEach((col, c) => {
          if (col.length < 13) return;
          const run = col.slice(-13);
          if (run.every((id, j) => S.up[id] && rankOf(id) === 13 - j && suitOf(id) === suitOf(run[0]))) {
            col.splice(-13);
            const f = S.found.findIndex((p) => !p.length);
            S.found[f].push(...run.slice().reverse());
            flipTop(c);
            any = true;
          }
        });
        if (any) ctx.sfx.good();
        return any;
      }
      /** Tries to move card id (with everything on top) to the destination. dest = { t: 'found'|'tab', p } */
      function tryMove(id, dest) {
        const w = where(id);
        if (!w || w.t === 'stock' || !S.up[id]) return false;
        if (w.t !== 'tab' && !w.top) return false;
        if (w.t === 'tab' && !movable(w.p, w.i)) return false;
        if (dest.t === w.t && dest.p === w.p) return false;
        if (dest.t === 'found') { if (!(w.t === 'tab' ? w.top : true) || !canFound(id, dest.p)) return false; }
        else if (!canTab(id, dest.p)) return false;
        history.push(snap());
        const cards = take(w);
        (dest.t === 'found' ? S.found[dest.p] : S.tab[dest.p]).push(...cards);
        afterMove(w);
        if (dest.t === 'found') S.vegas += perCard();
        if (w.t === 'found') S.vegas -= perCard();
        S.moves++;
        timer.start();
        ctx.tone(dest.t === 'found' ? 760 : 560, 0.04, 'sine', 0.03);
        clearRuns();
        commit();
        ctx.tutorialStep('move');
        return true;
      }
      function bestMove(id) {
        const w = where(id);
        if (!w || !S.up[id]) return false;
        const isTop = w.top;
        if (w.t !== 'tab' && !isTop) return false;
        if (w.t === 'tab' && !movable(w.p, w.i)) return false;
        if (isTop && w.t !== 'found') { const f = foundFor(id); if (f >= 0 && tryMove(id, { t: 'found', p: f })) return true; }
        // tableau: preferably onto a card (in Spider of the same suit), otherwise an empty column (no pointless moves)
        const cands = ctx.range(NC).filter((c) => !(w.t === 'tab' && w.p === c) && canTab(id, c));
        const nonEmpty = cands.filter((c) => S.tab[c].length);
        const same = nonEmpty.filter((c) => suitOf(S.tab[c][S.tab[c].length - 1]) === suitOf(id));
        const empty = cands.filter((c) => !S.tab[c].length && !(w.t === 'tab' && w.i === 0));
        const c = same.length ? same[0] : nonEmpty.length ? nonEmpty[0] : empty.length ? empty[0] : -1;
        return c >= 0 && tryMove(id, { t: 'tab', p: c });
      }
      function drawStock() {
        if (busy || done) return;
        if (spider) {
          if (!S.stock.length) return;
          if (S.tab.some((col) => !col.length)) { ctx.toast(T('First put a card in every empty column', 'Leg eerst een kaart in elke lege kolom')); ctx.sfx.bad(); return; }
          history.push(snap());
          for (let c = 0; c < NC && S.stock.length; c++) { const id = S.stock.pop(); S.up[id] = true; S.tab[c].push(id); }
          S.moves++;
          timer.start();
          ctx.sfx.tap();
          clearRuns();
          commit();
          return;
        }
        if (!S.stock.length && !S.waste.length) return;
        if (!S.stock.length && S.rc >= maxRc()) { ctx.toast(!vegas ? T('You may not turn the pile over again', 'Je mag de stapel niet nog eens omdraaien') : draw === 1 ? T('In Vegas with Draw 1 you only go through the pile once', 'Bij Vegas met Trek 1 ga je maar één keer door de stapel') : T('You\'ve already been through the pile three times', 'Je hebt de stapel al drie keer doorlopen')); return; }
        history.push(snap());
        if (S.stock.length) {
          const n = Math.min(draw, S.stock.length);
          for (let i = 0; i < n; i++) { const id = S.stock.pop(); S.up[id] = true; S.waste.push(id); }
        } else {
          while (S.waste.length) { const id = S.waste.pop(); S.up[id] = false; S.stock.push(id); }
          S.rc++;
        }
        S.moves++;
        timer.start();
        ctx.sfx.tap();
        commit();
        ctx.tutorialStep('draw');
      }
      function undo() {
        if (busy || done || !history.length) return;
        S = JSON.parse(history.pop());
        undos++;
        ctx.sfx.tap();
        layout();
      }
      function nope(id) { const el = els[id]; el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); ctx.vibrate(15); }

      const full = () => (spider ? runs() === 8 : S.found.every((p) => p.length === 13));
      function reached() {
        if (!L) return false;
        if (L.goal === 'foundation') return foundCount() >= L.n;
        if (L.goal === 'vegas') return S.vegas >= L.n;
        if (L.goal === 'runs') return runs() >= Math.min(8, L.n);
        return false;
      }
      function commit() {
        layout();
        if (full()) return win();
        if (reached()) return win();
        // every card face up and every column in order (with an open deal that is not the case by itself): it finishes itself
        if (!spider && !S.stock.length && !S.waste.length && S.tab.every((col, c) => !col.length || movable(c, 0))) autoFinish();
      }
      function autoFinish() {
        if (busy) return;
        busy = true; layout();
        const step = () => {
          let best = null;
          S.tab.forEach((col, c) => { if (col.length) { const id = col[col.length - 1]; if (foundFor(id) >= 0 && (best == null || rankOf(id) < rankOf(best.id))) best = { id, c }; } });
          if (!best) { busy = false; layout(); return; }
          const f = foundFor(best.id);
          S.tab[best.c].pop(); S.found[f].push(best.id); S.moves++; S.vegas += perCard();
          ctx.tone(600 + S.found[f].length * 25, 0.035, 'sine', 0.025);
          layout();
          if (full() || reached()) { busy = false; win(); return; }
          ctx.timeout(step, 85);
        };
        ctx.timeout(step, 200);
      }
      const data = () => ({ kind, draw: spider ? 0 : draw, found: foundCount(), runs: spider ? runs() : 0, vegas: vegas ? S.vegas : null, moves: S.moves, undos, full: full() });
      const statsOf = (t) => {
        const st = [[T('Time', 'Tijd'), ctx.fmtTime(t)], [T('Moves', 'Zetten'), S.moves]];
        if (vegas) st.push([T('Vegas points', 'Vegas-punten'), S.vegas]);
        if (spider) st.push([T('Runs', 'Reeksen'), runs() + T(' of 8', ' van 8')]);
        else if (!full()) st.push([T('Foundations', 'Afgelegd'), foundCount() + T(' of 52', ' van 52')]);
        return st;
      };
      const kindName = () => (spider ? T('Spider', 'Spin') : vegas ? 'Vegas' : T('Solitaire', 'Patience'));
      function win() {
        if (done) return;
        done = true; timer.stop(); layout();
        const t = Math.max(1, timer.get());
        const text = full() ? (spider ? T('All eight runs are complete.', 'Alle acht reeksen zijn compleet.') : T('All cards are in order (draw ' + draw + ').', 'Alle kaarten liggen op volgorde (trek ' + draw + ').')) : T('Goal reached.', 'Doel gehaald.');
        ctx.timeout(() => ctx.finish({ win: true, score: t, hints: undos, title: full() ? T(kindName() + ' solved', kindName() + ' opgelost') : T('Goal reached', 'Doel gehaald'), text, stats: statsOf(t), data: data() }), 450);
      }
      function timeUp() {
        if (done) return;
        done = true; timer.stop(); layout();
        ctx.finish({ win: false, hints: undos, title: T('Time\'s up', 'De tijd is op'), text: T('Try again: the same deal is ready for you.', 'Probeer het nog eens: hetzelfde spel ligt weer klaar.'), stats: statsOf(timer.get()), data: data() });
      }
      function stopVegas() {
        if (done || busy) return;
        done = true; timer.stop(); layout();
        ctx.finish({ win: false, hints: undos, title: S.vegas > 0 ? T('Stopped with a profit', 'Met winst gestopt') : T('Stopped', 'Gestopt'), text: T('You finish with ' + S.vegas + ' Vegas points.', 'Je eindigt met ' + S.vegas + ' Vegas-punten.'), stats: statsOf(timer.get()), data: data() });
      }

      // ----- input: tap and drag -----
      let drag = null;
      function dropTarget(px, py) {
        const r = board.getBoundingClientRect();
        const x = px - r.left, y = py - r.top;
        const col = Math.max(0, Math.min(NC - 1, Math.floor((x + G.gap / 2) / (G.cw + G.gap))));
        if (y < G.y0 - G.gap / 2) return !spider && col >= 3 ? { t: 'found', p: col - 3 } : null;
        return { t: 'tab', p: col };
      }
      ctx.on(board, 'pointerdown', (e) => {
        if (busy || done || (e.pointerType === 'mouse' && e.button !== 0)) return;
        const el = e.target.closest('.sl-card');
        const onStock = e.target.closest('.sl-slot.stock') || (el && where(+el.dataset.id).t === 'stock');
        if (onStock) { e.preventDefault(); drawStock(); return; }
        if (!el) return;
        let id = +el.dataset.id;
        const w = where(id);
        if (w.t === 'waste') id = S.waste[S.waste.length - 1];
        if (!S.up[id]) return;
        if (w.t === 'found' && (!w.top || spider)) return;
        if (w.t === 'tab' && !movable(w.p, w.i)) { nope(id); return; }
        const group = w.t === 'tab' ? S.tab[w.p].slice(w.i) : [id];
        drag = { id, group, sx: e.clientX, sy: e.clientY, moved: false, pid: e.pointerId };
        try { board.setPointerCapture(e.pointerId); } catch (_) { /* no capture */ }
      });
      ctx.on(board, 'pointermove', (e) => {
        if (!drag || e.pointerId !== drag.pid) return;
        const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
        if (!drag.moved && Math.hypot(dx, dy) <= 6) return;
        if (!drag.moved) { drag.moved = true; drag.group.forEach((id, i) => { els[id].classList.add('drag'); els[id].style.zIndex = 1000 + i; }); }
        drag.group.forEach((id) => { const p = pos[id]; els[id].style.transform = `translate(${p.x + dx}px, ${p.y + dy}px)`; });
      });
      const endDrag = (e, cancel) => {
        if (!drag || (e && e.pointerId !== drag.pid)) return;
        const d = drag; drag = null;
        d.group.forEach((id) => els[id].classList.remove('drag'));
        if (cancel) { layout(); return; }
        if (!d.moved) { if (!bestMove(d.id)) { nope(d.id); } return; }
        // the centre of the top dragged card determines the target
        const r = els[d.id].getBoundingClientRect();
        const t = dropTarget(r.left + r.width / 2, r.top + Math.min(r.height / 2, G.cw * 0.4));
        if (!t || !tryMove(d.id, t)) layout();
      };
      ctx.on(board, 'pointerup', (e) => endDrag(e, false));
      ctx.on(board, 'pointercancel', (e) => endDrag(e, true));
      ctx.on(board, 'contextmenu', (e) => e.preventDefault());
      ctx.on(window, 'resize', () => { geom(); layout(); });
      ctx.keys((e) => {
        if (e.key === ' ' || e.key === 'd' || e.key === 'D') { e.preventDefault(); drawStock(); }
        else if (e.key === 'u') { e.preventDefault(); undo(); }
      });

      root.append(bar, h('div', { class: 'g-row sl-kind' }, segs), h('div', { class: 'sl-felt' }, board), tools);
      // keys and controller: move over the face-up cards and the stock; Enter/A taps (the card goes where it fits best)
      ctx.input.grid(board, '.sl-card:not(.down), .sl-slot.stock', { keys: { ' ': false } });
      geom(); layout();
      // fonts or scrollbar may still change the width
      ctx.timeout(() => { geom(); layout(); }, 60);
    },
  });
})();
