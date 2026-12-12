/* FreeCell: the open solitaire. All 52 cards lie face up in eight columns; four free cells hold one card each.
   Build down in alternating colours, move every suit to the foundations from ace to king. Nearly every deal can be
   solved, so it suits the daily challenge and duels: everyone gets the same deal and the fastest time wins.

   Cards are numbers 0-51: suit = id / 13 (spades, hearts, diamonds, clubs), rank = id % 13 + 1.
   Deal: a shuffled deck, card k goes to column k % 8 (four columns of 7, four of 6).
   Moving a run of n cards needs room: n <= (free cells + 1) × 2^(empty columns), as if card by card.
   The level deals (LV) were checked with a solver beforehand, with that level's number of free cells. */
(function () {
  const T = App.T;
  const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'V', 'H'];
  const RANK_SHOW = App.lang === 'nl' ? {} : { B: 'J', V: 'Q', H: 'K' };
  const showRank = (r) => RANK_SHOW[r] || r;
  const SU = ['s', 'h', 'r', 'k'];
  const SUIT_NAME = [T('spades', 'schoppen'), T('hearts', 'harten'), T('diamonds', 'ruiten'), T('clubs', 'klaveren')];
  const RANK_NAME = { 1: T('ace', 'aas'), 11: T('jack', 'boer'), 12: T('queen', 'vrouw'), 13: T('king', 'heer') };
  const suitOf = (id) => (id / 13) | 0, rankOf = (id) => (id % 13) + 1, red = (id) => suitOf(id) === 1 || suitOf(id) === 2;
  const cardName = (id) => T((RANK_NAME[rankOf(id)] || rankOf(id)) + ' of ' + SUIT_NAME[suitOf(id)], SUIT_NAME[suitOf(id)] + ' ' + (RANK_NAME[rankOf(id)] || rankOf(id)));

  /* ---------- card drawings (the deck of js/games/solitaire.js) ---------- */
  const INK = '#231F2A';
  const SUIT_SVG = {
    h: '<path d="M12 21C5 15.6 2.5 12.2 2.5 8.6 2.5 5.7 4.7 3.5 7.4 3.5c1.9 0 3.6 1 4.6 2.7 1-1.7 2.7-2.7 4.6-2.7 2.7 0 4.9 2.2 4.9 5.1 0 3.6-2.5 7-9.5 12.4z"/>',
    r: '<path d="M12 1.8l7.6 10.2L12 22.2 4.4 12z"/>',
    s: '<path d="M12 2C9 6 3 9.5 3 14c0 2.7 2 4.6 4.5 4.6 1.6 0 3-.8 3.7-2L10 21.5h4l-1.2-4.9c.7 1.2 2.1 2 3.7 2 2.5 0 4.5-1.9 4.5-4.6C21 9.5 15 6 12 2z"/>',
    k: '<circle cx="12" cy="7.3" r="4.4"/><circle cx="6.8" cy="14" r="4.4"/><circle cx="17.2" cy="14" r="4.4"/><path d="M12 11l-1.8 10.5h3.6z"/>',
  };
  const suitSvg = (su, cls) => '<svg class="' + (cls || 'su') + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + SUIT_SVG[su] + '</svg>';
  function faceSvg(r, su) {
    const isRed = su === 'h' || su === 'r';
    const tint = isRed ? '#FBE3DC' : '#E1E8F4', body = isRed ? '#D6453D' : '#22324F';
    const st = ' stroke="' + INK + '" stroke-width="1.5" stroke-linejoin="round"';
    let back = '', top = '';
    if (r === 'V') back = '<path d="M9.5 34c-1.5-12 3-19 10.5-19s12 7 10.5 19c-2 1.5-4 1.5-5 0V26c-2.5-1-4.5-2.5-5.5-4.5-1 2-3 3.5-5.5 4.5v8c-1 1.5-3 1.5-5 0z" fill="#9A5530"' + st + '/>';
    if (r === 'H') top = '<path d="M13 30c.5 6 3.5 8.5 7 8.5s6.5-2.5 7-8.5c-2 1.8-4.3 2.4-7 2.4s-5-.6-7-2.4z" fill="#F6EBD3"' + st + '/><path d="M17 30.6q3-1.6 6 0" fill="none" stroke="' + INK + '" stroke-width="1.2" stroke-linecap="round"/>'
      + '<path d="M11.8 19.5l.8-9.5 3.9 4.6L20 8l3.5 6.6 3.9-4.6.8 9.5z" fill="#F2C641"' + st + '/><circle cx="20" cy="15.5" r="1.3" fill="#D6453D"/>';
    if (r === 'V') top = '<path d="M14.5 18.5l1.6-3.6 2.4 1.8L20 13l1.5 3.7 2.4-1.8 1.6 3.6z" fill="#F2C641"' + st + '/>';
    if (r === 'B') top = '<path d="M11.4 23.5c-.4-6.5 3.6-10 8.6-10s9 3.5 8.6 10c-2.6-1.4-5.5-2-8.6-2s-6 .6-8.6 2z" fill="#4E9F5E"' + st + '/><path d="M26.5 16c3-4.5 6.5-6 9-5-2 1.5-4.5 4-6.5 7.5z" fill="#F2C641"' + st + '/>';
    const chest = '<g transform="translate(16.4 42.5) scale(.3)" fill="' + (isRed ? '#FBE3DC' : '#F6EBD3') + '">' + SUIT_SVG[su] + '</g>';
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
  .fc-felt { width: min(100%, 664px); padding: 12px; border-radius: 18px; border: 8px solid var(--p-wood-d);
    background: radial-gradient(ellipse at 50% 30%, rgba(255,255,255,.08), transparent 70%), radial-gradient(rgba(0,0,0,.08) 1px, transparent 1.4px) 0 0 / 5px 5px, var(--p-felt);
    box-shadow: 0 0 0 2px var(--ill-ink), inset 0 0 0 2px var(--ill-ink), inset 0 4px 0 2px rgba(0,0,0,.18), 0 6px 0 2px var(--ill-shadow); }
  .fc { --gap: clamp(4px, 1.1vw, 9px); position: relative; width: 100%; user-select: none; -webkit-user-select: none; touch-action: none; }
  .fc-slot { position: absolute; border-radius: calc(var(--cw) * .1); border: 2px dashed rgba(246, 235, 211, .35); background: rgba(0,0,0,.1); display: grid; place-items: center; color: rgba(246, 235, 211, .5); font-size: calc(var(--cw) * .34); font-weight: 800; }
  .fc-slot svg { width: 44%; height: 44%; }
  .fc-slot.cell { border-style: solid; border-color: rgba(246, 235, 211, .3); background: rgba(0,0,0,.18); }
  .fc-slot.cell.off { opacity: .25; background: repeating-linear-gradient(45deg, rgba(0,0,0,.25) 0 4px, transparent 4px 9px); }
  .fc-card { position: absolute; left: 0; top: 0; width: var(--cw); height: var(--ch); border-radius: calc(var(--cw) * .11); background: #FFFCF3; color: var(--ill-ink);
    border: 1.5px solid var(--ill-ink); box-shadow: 0 2px 0 rgba(35,31,42,.3); cursor: pointer; will-change: transform;
    transition: transform .2s var(--ease); font-weight: 800; line-height: 1; overflow: hidden; padding: 0; font-family: var(--font); }
  .fc-card.red { color: #B5302A; }
  .fc-card .c { position: absolute; z-index: 1; left: 6%; top: 5%; display: flex; align-items: center; gap: 1px; font-size: calc(var(--cw) * .3); letter-spacing: -.06em; }
  .fc-card .c .su { width: calc(var(--cw) * .22); height: calc(var(--cw) * .22); }
  .fc-card .m { position: absolute; inset: 25% 13% 15% 13%; display: grid; place-items: center; }
  .fc-card .m .big { width: 62%; height: auto; filter: drop-shadow(0 1.5px 0 rgba(35,31,42,.22)); }
  .fc-card .m .fig { width: auto; height: 100%; max-width: 100%; }
  .fc-card .b { position: absolute; right: 6%; bottom: 4%; font-size: calc(var(--cw) * .22); transform: rotate(180deg); opacity: .9; }
  .fc-card.drag { transition: none; box-shadow: 0 2px 0 rgba(35,31,42,.3), 0 10px 0 rgba(0,0,0,.18); }
  .fc-card.nope { animation: fcNope .32s; }
  .fc-card.hint { box-shadow: 0 0 0 3px var(--p-yellow), 0 0 0 5px var(--ill-ink); }
  @keyframes fcNope { 0%,100% { translate: 0 0; } 25%,75% { translate: -4px 0; } 50% { translate: 4px 0; } }
  .fc-tools { display: flex; gap: 8px; justify-content: space-between; align-items: center; width: min(100%, 640px); flex-wrap: wrap; }
  .fc-stuck { font-size: 13.5px; color: var(--muted); text-align: center; min-height: 18px; }
  @media (max-width: 520px) { .fc-felt { padding: 7px; border-width: 6px; border-radius: 14px; } .fc-card { border-width: 1.2px; } }
  @media (prefers-reduced-motion: reduce) { .fc-card { transition: none; } .fc-card.nope { animation: none; } }
  `;

  /* ---------- levels ---------- */
  // [free cells, goal, n (cards for 'foundation'), limit in seconds, deal (seed), max moves]
  const LV = [
    [4, 'foundation', 8, 0, 1001], [4, 'foundation', 13, 0, 1005], [4, 'foundation', 20, 0, 1009], [4, 'foundation', 26, 0, 1000],
    [4, 'solve', 0, 0, 1012], [4, 'solve', 0, 0, 1002], [4, 'solve', 0, 0, 1010], [4, 'solve', 0, 600, 1003],
    [4, 'solve', 0, 0, 1011, 140], [4, 'solve', 0, 480, 1013],
    [3, 'solve', 0, 0, 3000], [3, 'solve', 0, 0, 3007], [3, 'solve', 0, 0, 3008], [3, 'solve', 0, 0, 3002],
    [3, 'solve', 0, 0, 3009], [3, 'solve', 0, 0, 3001], [3, 'solve', 0, 600, 3004], [3, 'solve', 0, 0, 3003, 160],
    [2, 'solve', 0, 0, 2001], [2, 'solve', 0, 0, 2008], [2, 'solve', 0, 0, 2007], [2, 'solve', 0, 0, 2010],
    [2, 'solve', 0, 0, 2003], [2, 'solve', 0, 0, 2005], [2, 'solve', 0, 0, 2011], [2, 'solve', 0, 0, 2004],
    [1, 'solve', 0, 0, 5002], [1, 'solve', 0, 0, 5005], [1, 'solve', 0, 0, 5017], [1, 'solve', 0, 900, 5002],
  ];
  const mmss = (t) => Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  const levels = {
    count: LV.length,
    worlds: [[T('Open cards', 'Open kaarten'), 1], [T('Three cells', 'Drie vakjes'), 11], [T('Two cells', 'Twee vakjes'), 19], [T('One cell', 'Eén vakje'), 27]],
    get(n) {
      const [cells, target, num, limit, deal, maxMoves] = LV[Math.max(0, Math.min(LV.length - 1, n - 1))];
      let goal = target === 'foundation' ? T('Move ' + num + ' cards to the foundations', 'Leg ' + num + ' kaarten af') : T('Solve the deal', 'Los het spel op');
      if (cells !== 4) goal += T(' with ' + cells + (cells === 1 ? ' free cell' : ' free cells'), ' met ' + cells + (cells === 1 ? ' vrij vakje' : ' vrije vakjes'));
      if (maxMoves) goal += T(' in at most ' + maxMoves + ' moves', ' in hoogstens ' + maxMoves + ' zetten');
      if (limit) goal += T(' within ', ' binnen ') + mmss(limit);
      const options = { cells, goal: target, n: num, limit, deal, maxMoves: maxMoves || 0 };
      if (maxMoves) {
        return {
          options, goal,
          pass: (r) => !!(r.win && r.data && r.data.moves <= maxMoves),
          stars: (r) => (r.data.moves <= maxMoves - 20 && !r.hints ? 3 : 2),
          starsText: T('Three stars: at most ' + (maxMoves - 20) + ' moves without Undo.', 'Drie sterren: hoogstens ' + (maxMoves - 20) + ' zetten zonder Ongedaan.'),
        };
      }
      let t2, t3;
      if (limit) { t2 = Math.round(limit * 0.75); t3 = Math.round(limit * 0.5); }
      else if (target === 'foundation') { t2 = num * 10; t3 = Math.max(45, num * 6); }
      else { const k = { 4: 1, 3: 1.3, 2: 1.7, 1: 2.4 }[cells]; t2 = Math.round(420 * k); t3 = Math.round(240 * k); }
      return {
        options, goal,
        stars: (r) => (r.score <= t3 ? 3 : r.score <= t2 ? 2 : 1),
        starsText: T('Stars: 2★ within ' + mmss(t2) + ', 3★ within ' + mmss(t3) + '.', 'Sterren: 2★ binnen ' + mmss(t2) + ', 3★ binnen ' + mmss(t3) + '.'),
      };
    },
  };

  const onOff = (v) => (v ? T('On', 'Aan') : T('Off', 'Uit'));
  const TUNE = [
    { key: 'cells', name: T('Free cells', 'Vrije vakjes'), desc: T('Fewer cells make it much harder.', 'Met minder vakjes wordt het veel moeilijker.'), min: 1, max: 4, step: 1, def: 4, restart: true },
    { key: 'auto', name: T('Auto to foundations', 'Vanzelf afleggen'), desc: T('Cards nobody needs any more go to the foundations by themselves.', 'Kaarten die niemand meer nodig heeft, gaan vanzelf naar de stapels.'), min: 0, max: 1, step: 1, def: 1, fmt: onOff },
    { key: 'speed', name: T('Card speed', 'Snelheid kaarten'), desc: T('How fast cards fly to the foundations.', 'Hoe snel kaarten naar de stapels vliegen.'), min: 0.5, max: 2.5, step: 0.25, def: 1, feel: true, fmt: (v) => Math.round(v * 100) + '%' },
  ];

  App.register({
    id: 'freecell', name: 'FreeCell', cat: 'cards',
    by: 'IAMichan', added: '2026-12-11',
    desc: T('Every card face up, four free cells: almost every deal can be solved, if you plan ahead.', 'Alle kaarten open, vier vrije vakjes: bijna elk spel is op te lossen, als je vooruitdenkt.'),
    tags: 'freecell free cell solitaire patience kaarten vrije vakjes',
    daily: true,
    score: { unit: 'time', better: 'min' },
    zen: { hide: ['t'] }, undo: true,
    hints: { max: 3, cost: T('Counts as a hint', 'Telt als hint') },
    icon: '<rect x="3" y="3.5" width="6" height="8" rx="1.2"/><rect x="10.5" y="3.5" width="6" height="8" rx="1.2" stroke-dasharray="2 1.6"/><rect x="5" y="9.5" width="7.5" height="11" rx="1.5"/><rect x="13.5" y="12" width="7.5" height="9" rx="1.5"/><path d="M8.7 13.6c-.9.8-1.5 1.3-1.5 2a.9.9 0 0 0 1.5.6.9.9 0 0 0 1.5-.6c0-.7-.6-1.2-1.5-2z"/>',
    bestLabel: (rec) => { const v = rec.get('rec:std', null); return v != null ? App.fmtTime(v) : null; },
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Choose a card', 'Kies een kaart') },
      { keys: 'Enter', pad: 'A', touch: T('Tap a card', 'Tik op een kaart'), do: T('Move the card where it fits', 'Kaart verplaatsen naar waar hij past') },
      { keys: ['U', 'Ctrl+Z'], pad: 'LB', touch: T('Tap the Undo button', 'Tik op Ongedaan maken'), do: T('Undo', 'Ongedaan maken') },
      { keys: 'H', pad: 'RB', touch: T('Tap Hint', 'Tik op Hint'), do: T('Hint', 'Hint') },
    ],
    help: T(
      `<p>Move all 52 cards onto the four foundations at the top right, one suit per pile, from ace to king.</p>
      <h3>Rules</h3><ul>
      <li>Every card lies face up in eight columns. You can only move the bottom card of a column.</li>
      <li>In the columns you build down in alternating red and black. Any card may go on an empty column.</li>
      <li>The four <b>free cells</b> at the top left each hold one card for a while.</li>
      <li>You may move a whole run at once if you have room for it: with more free cells and empty columns you can move longer runs.</li></ul>
      <h3>Controls</h3><ul>
      <li><b>Tap</b> a card and it goes to the best spot: a foundation, a column or a free cell.</li>
      <li>Or <b>drag</b> a card or run where you want it. Undo is always there.</li>
      <li>Cards nobody needs any more go to the foundations by themselves.</li></ul>
      <p>Nearly every deal can be solved. In the levels you play with fewer free cells: with one it's a real puzzle.</p>`,
      `<p>Leg alle 52 kaarten op de vier stapels rechtsboven, per kleur oplopend van aas tot heer.</p>
      <h3>Regels</h3><ul>
      <li>Alle kaarten liggen open in acht kolommen. Je kunt alleen de onderste kaart van een kolom verplaatsen.</li>
      <li>In de kolommen leg je aflopend, om en om rood en zwart. Op een lege kolom mag elke kaart.</li>
      <li>De vier <b>vrije vakjes</b> linksboven houden elk even één kaart vast.</li>
      <li>Een hele reeks mag in één keer als je er ruimte voor hebt: met meer vrije vakjes en lege kolommen verplaats je langere reeksen.</li></ul>
      <h3>Bediening</h3><ul>
      <li><b>Tik</b> op een kaart en hij gaat naar de beste plek: een stapel, een kolom of een vrij vakje.</li>
      <li>Of <b>sleep</b> een kaart of reeks naar de plek die je wilt. Ongedaan maken kan altijd.</li>
      <li>Kaarten die niemand meer nodig heeft, gaan vanzelf naar de stapels.</li></ul>
      <p>Bijna elk spel is op te lossen. In de levels speel je met minder vrije vakjes: met één is het echt puzzelen.</p>`),
    tutorial: {
      seed: 2026,
      steps: [
        { target: '.fc.board', text: T('Goal: move every card to the four piles at the top right, one suit per pile, from ace up to king.', 'Doel: leg alle kaarten op de vier stapels rechtsboven, één kleur per stapel, van aas tot heer.') },
        { target: '.fc-felt', waitFor: 'move', text: T('Tap the bottom card of a column. It jumps to the best spot: onto a card one higher of the other colour, or into a free cell.', 'Tik op de onderste kaart van een kolom. Hij springt naar de beste plek: op een kaart die één hoger is in de andere kleur, of in een vrij vakje.') },
        { target: '.fc-felt', text: T('The free cells at the top left are handy, but keep them empty where you can: you need them to move runs.', 'De vrije vakjes linksboven zijn handig, maar houd ze leeg waar het kan: je hebt ze nodig om reeksen te verplaatsen.') },
        { target: '.tb-undo', text: T('Wrong move? Undo is always there. Now try to solve it!', 'Verkeerde zet? Ongedaan maken kan altijd. Probeer het nu op te lossen!') },
      ],
    },
    css,
    levels,
    tune: TUNE,
    achievements: [
      { id: 'fast', name: T('Quick fingers', 'Vlugge vingers'), desc: T('Solve a deal within 4 minutes.', 'Los een spel op binnen 4 minuten.'), icon: 'bolt', test: (e) => !!(e.win && e.data && e.data.full && e.score <= 240) },
      { id: 'nocell', name: T('Cell-less', 'Zonder vakjes'), desc: T('Solve a deal without ever using a free cell.', 'Los een spel op zonder één keer een vrij vakje te gebruiken.'), icon: 'starFill', test: (e) => !!(e.win && e.data && e.data.full && e.data.cellUses === 0) },
      { id: 'nopeek', name: T('No peeking', 'Zonder spieken'), desc: T('Solve a deal without Undo or hints.', 'Los een spel op zonder Ongedaan of hints.'), icon: 'bulb', test: (e) => !!(e.win && e.data && e.data.full && !e.hints) },
      { id: 'thrifty', name: T('Thrifty', 'Zuinig'), desc: T('Solve a deal in at most 100 moves.', 'Los een spel op in hoogstens 100 zetten.'), icon: 'medal', test: (e) => !!(e.win && e.data && e.data.full && e.data.moves <= 100) },
      { id: 'onecell', name: T('One cell wonder', 'Eén vakje, één wonder'), desc: T('Solve a deal with a single free cell.', 'Los een spel op met maar één vrij vakje.'), icon: 'crown', test: (e) => !!(e.win && e.data && e.data.full && e.data.cells === 1) },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const level = ctx.mode === 'level';
      const L = level ? { goal: ctx.option('goal', 'solve'), n: +ctx.option('n', 0), limit: ctx.zen ? 0 : +ctx.option('limit', 0), deal: +ctx.option('deal', 0), maxMoves: ctx.zen ? 0 : +ctx.option('maxMoves', 0) } : null;
      const NCELL = level ? Math.max(1, Math.min(4, +ctx.option('cells', 4))) : ctx.tune('cells');

      // ----- state -----
      const deck = L && L.deal ? App.makeRng(L.deal).shuffle(ctx.range(52)) : ctx.shuffle(ctx.range(52));
      let S = { tab: ctx.range(8).map(() => []), cells: Array(NCELL).fill(-1), found: [[], [], [], []], moves: 0, cellUses: 0 };
      deck.forEach((id, k) => S.tab[k % 8].push(id));
      const history = [];
      const snap = () => JSON.stringify(S);
      let busy = false, done = false, undos = 0;

      // ----- UI -----
      const items = [{ key: 't', label: L && L.limit ? T('Left', 'Nog') : T('Time', 'Tijd'), value: L && L.limit ? mmss(L.limit) : '0:00', hl: true }, { key: 'm', label: T('Moves', 'Zetten'), value: 0 }, { key: 'f', label: T('Foundations', 'Afgelegd'), value: '0/52' }];
      const bar = ctx.bar(items);
      const timer = ctx.timer((sec) => {
        if (L && L.limit) {
          bar.set('t', mmss(Math.max(0, L.limit - sec)));
          if (sec >= L.limit && !done) timeUp();
        } else bar.set('t', ctx.fmtTime(sec));
      });
      const board = h('div', { class: 'fc board' });
      const slots = {
        cells: ctx.range(4).map((i) => h('div', { class: 'fc-slot cell' + (i >= NCELL ? ' off' : ''), role: 'img', 'aria-label': i >= NCELL ? T('Closed cell', 'Gesloten vakje') : T('Free cell', 'Vrij vakje') })),
        found: ctx.range(4).map((f) => h('div', { class: 'fc-slot', html: suitSvg(SU[f]), role: 'img', 'aria-label': T('Foundation ', 'Stapel ') + SUIT_NAME[f] })),
        tab: ctx.range(8).map(() => h('div', { class: 'fc-slot' })),
      };
      board.append(...slots.cells, ...slots.found, ...slots.tab);
      const els = ctx.range(52).map((id) => {
        const r = RANKS[rankOf(id)], su = SU[suitOf(id)], face = 'BVH'.includes(r);
        const el = h('div', { class: 'fc-card' + (red(id) ? ' red' : ''), dataset: { id }, role: 'img', 'aria-label': cardName(id) },
          h('span', { class: 'c', html: showRank(r) + suitSvg(su) }), h('span', { class: 'm', html: face ? faceSvg(r, su) : suitSvg(su, 'big') }), h('span', { class: 'b' }, showRank(r)));
        board.appendChild(el);
        return el;
      });
      const stuck = h('div', { class: 'fc-stuck', 'aria-live': 'polite' });
      ctx.onUndo(undo);
      ctx.onHint(hint);
      const tools = h('div', { class: 'fc-tools' }, ctx.btn(ctx.locked ? T('Start over', 'Opnieuw') : T('New game', 'Nieuw spel'), () => ctx.restart(), 'ghost', 'restart'));

      // ----- geometry -----
      let G = null;
      const pos = {};
      function geom() {
        const W = board.clientWidth || 320;
        const gap = parseFloat(getComputedStyle(board).getPropertyValue('--gap')) || 6;
        const cw = (W - gap * 7) / 8, ch = cw * 1.4;
        board.style.setProperty('--cw', cw + 'px'); board.style.setProperty('--ch', ch + 'px');
        const top = board.getBoundingClientRect().top + window.scrollY;
        const avail = Math.max(ch * 4, window.innerHeight - (top - window.scrollY) - ch - cw * 0.3 - 110);
        G = { W, gap, cw, ch, colX: (c) => c * (cw + gap), y0: ch + Math.max(gap * 1.6, cw * 0.25), avail };
      }
      function layout() {
        if (!G) geom();
        const { cw, ch, colX, y0 } = G;
        const place = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.width = cw + 'px'; el.style.height = ch + 'px'; };
        slots.cells.forEach((s, i) => place(s, colX(i), 0));
        slots.found.forEach((s, i) => place(s, colX(4 + i), 0));
        slots.tab.forEach((s, i) => place(s, colX(i), y0));
        let z = 1;
        S.cells.forEach((id, i) => { if (id >= 0) pos[id] = { x: colX(i), y: 0, z: z++ }; });
        S.found.forEach((p, f) => p.forEach((id) => { pos[id] = { x: colX(4 + f), y: 0, z: z++ }; }));
        let maxY = y0 + ch;
        S.tab.forEach((col, c) => {
          let off = cw * 0.38;
          if (col.length > 1 && off * (col.length - 1) > G.avail) off = Math.max(cw * 0.2, G.avail / (col.length - 1));
          col.forEach((id, i) => { pos[id] = { x: colX(c), y: y0 + i * off, z: 100 + z++ }; });
          if (col.length) maxY = Math.max(maxY, y0 + (col.length - 1) * off + ch);
        });
        board.style.height = Math.ceil(maxY + 4) + 'px';
        els.forEach((el, id) => {
          const p = pos[id];
          el.style.transform = `translate(${p.x}px, ${p.y}px)`;
          el.style.zIndex = p.z;
        });
        bar.set('m', S.moves);
        bar.set('f', foundCount() + '/52');
        ctx.canUndo(history.length > 0 && !busy && !done);
        ctx.canHint(!busy && !done);
      }
      const foundCount = () => S.found.reduce((s, p) => s + p.length, 0);

      // ----- rules -----
      function where(id) {
        let i = S.cells.indexOf(id); if (i >= 0) return { t: 'cell', p: i, top: true };
        for (let f = 0; f < 4; f++) { i = S.found[f].indexOf(id); if (i >= 0) return { t: 'found', p: f, i, top: i === S.found[f].length - 1 }; }
        for (let c = 0; c < 8; c++) { i = S.tab[c].indexOf(id); if (i >= 0) return { t: 'tab', p: c, i, top: i === S.tab[c].length - 1 }; }
        return null;
      }
      const fits = (id, onto) => rankOf(onto) === rankOf(id) + 1 && red(onto) !== red(id);
      const canFound = (id) => S.found[suitOf(id)].length === rankOf(id) - 1;
      /** A run from index i to the bottom of column c: descending, alternating colours. */
      function isRun(c, i) {
        const col = S.tab[c];
        for (let j = i + 1; j < col.length; j++) if (!fits(col[j], col[j - 1])) return false;
        return true;
      }
      const freeCells = () => S.cells.filter((x) => x < 0).length;
      const emptyCols = (except) => S.tab.filter((col, c) => !col.length && c !== except).length;
      const room = (destEmpty, dest) => (freeCells() + 1) * 2 ** emptyCols(destEmpty ? dest : -1);
      /** Can the card id (with everything below it) move to dest ({ t: 'found'|'tab'|'cell', p })? */
      function legal(id, dest) {
        const w = where(id);
        if (!w || w.t === 'found') return false;
        if (dest.t === w.t && dest.p === w.p) return false;
        const n = w.t === 'tab' ? S.tab[w.p].length - w.i : 1;
        if (w.t === 'tab' && !isRun(w.p, w.i)) return false;
        if (dest.t === 'found') return n === 1 && suitOf(id) === dest.p && canFound(id);
        if (dest.t === 'cell') return n === 1 && dest.p < NCELL && S.cells[dest.p] < 0;
        const col = S.tab[dest.p];
        if (col.length && !fits(id, col[col.length - 1])) return false;
        return n <= room(!col.length, dest.p);
      }
      function doMove(id, dest, quiet) {
        const w = where(id);
        history.push(snap());
        const cards = w.t === 'tab' ? S.tab[w.p].splice(w.i) : [S.cells[w.p]];
        if (w.t === 'cell') S.cells[w.p] = -1;
        if (dest.t === 'found') S.found[dest.p].push(...cards);
        else if (dest.t === 'cell') { S.cells[dest.p] = cards[0]; S.cellUses++; }
        else S.tab[dest.p].push(...cards);
        S.moves++;
        timer.start();
        if (!quiet) ctx.tone(dest.t === 'found' ? 760 : dest.t === 'cell' ? 480 : 560, 0.04, 'sine', 0.03);
        clearHint();
        commit();
        ctx.tutorialStep('move');
      }
      /** All the places card id could go, best first: foundation, a card, an empty column, a free cell. */
      function targets(id) {
        const w = where(id);
        if (!w || w.t === 'found') return [];
        const out = [];
        if (legal(id, { t: 'found', p: suitOf(id) })) out.push({ t: 'found', p: suitOf(id) });
        for (let c = 0; c < 8; c++) if (S.tab[c].length && legal(id, { t: 'tab', p: c })) out.push({ t: 'tab', p: c });
        const emptyOk = !(w.t === 'tab' && w.i === 0); // no pointless move from one empty column to another
        if (emptyOk) for (let c = 0; c < 8; c++) if (!S.tab[c].length && legal(id, { t: 'tab', p: c })) { out.push({ t: 'tab', p: c }); break; }
        if (w.t === 'tab') for (let i = 0; i < NCELL; i++) if (legal(id, { t: 'cell', p: i })) { out.push({ t: 'cell', p: i }); break; }
        return out;
      }
      function bestMove(id) {
        const ts = targets(id);
        if (!ts.length) return false;
        doMove(id, ts[0]);
        return true;
      }
      /** A card is safe to put away when no card on the table could still need it. */
      function safe(id) {
        const r = rankOf(id);
        if (!canFound(id)) return false;
        if (r <= 2) return true;
        const opp = red(id) ? [0, 3] : [1, 2];
        return opp.every((f) => S.found[f].length >= r - 1);
      }
      function autoStep() {
        if (!ctx.tune('auto') || done) return null;
        for (let c = 0; c < 8; c++) { const col = S.tab[c]; if (col.length && safe(col[col.length - 1])) return { id: col[col.length - 1], from: { t: 'tab', p: c } }; }
        for (let i = 0; i < NCELL; i++) if (S.cells[i] >= 0 && safe(S.cells[i])) return { id: S.cells[i], from: { t: 'cell', p: i } };
        return null;
      }
      function autoRun() {
        const a = autoStep();
        if (!a) { busy = false; layout(); check(); return; }
        busy = true;
        if (a.from.t === 'tab') S.tab[a.from.p].pop(); else S.cells[a.from.p] = -1;
        S.found[suitOf(a.id)].push(a.id);
        ctx.tone(600 + S.found[suitOf(a.id)].length * 25, 0.035, 'sine', 0.025);
        layout();
        if (full() || reached()) { busy = false; win(); return; }
        ctx.timeout(autoRun, App.reducedMotion() ? 40 : Math.round(110 / ctx.tune('speed')));
      }
      function commit() {
        layout();
        if (full() || reached()) return win();
        if (!busy) autoRun();
      }
      /** Any move left that is not a free cell shuffle? Tell the player when they are stuck. */
      function check() {
        if (done) return;
        let any = false;
        const bottoms = S.cells.filter((x) => x >= 0).concat(S.tab.filter((c) => c.length).map((c) => c[c.length - 1]));
        for (const id of bottoms) if (targets(id).length) { any = true; break; }
        if (!any) for (let c = 0; c < 8 && !any; c++) for (let i = 0; i < S.tab[c].length - 1 && !any; i++) if (isRun(c, i) && targets(S.tab[c][i]).length) any = true;
        stuck.textContent = any ? '' : T('No moves left. Undo a few moves or start a new game.', 'Geen zetten meer. Maak een paar zetten ongedaan of begin opnieuw.');
      }
      let hinted = null;
      function clearHint() { if (hinted != null) { els[hinted].classList.remove('hint'); hinted = null; } }
      /** A hint marks a card with a useful move: to a foundation, onto a card, then anything that frees a card. */
      function hint() {
        if (busy || done) return false;
        clearHint();
        const cand = [];
        S.cells.forEach((id) => { if (id >= 0) cand.push(id); });
        S.tab.forEach((col, c) => { for (let i = col.length - 1; i >= 0 && isRun(c, i); i--) cand.push(col[i]); });
        const score = (id) => {
          const ts = targets(id);
          if (!ts.length) return -1;
          const t = ts[0], w = where(id);
          if (t.t === 'found') return 100;
          if (t.t === 'tab' && S.tab[t.p].length) return w.t === 'cell' ? 80 : w.t === 'tab' && w.i === 0 ? 30 : 60 + (w.t === 'tab' ? 10 - w.i : 0);
          if (t.t === 'tab') return 20;
          return 10;
        };
        let best = null, bv = -1;
        for (const id of cand) { const v = score(id); if (v > bv) { bv = v; best = id; } }
        if (best == null || bv < 0) { ctx.toast(T('No useful move: try Undo.', 'Geen nuttige zet: probeer Ongedaan.')); return false; }
        hinted = best;
        els[best].classList.add('hint');
        return true;
      }
      function undo() {
        if (busy || done || !history.length) return;
        S = JSON.parse(history.pop());
        undos++;
        clearHint();
        ctx.sfx.tap();
        layout();
        check();
      }
      function nope(id) { const el = els[id]; el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); ctx.vibrate(15); }

      const full = () => foundCount() === 52;
      const reached = () => !!(L && L.goal === 'foundation' && foundCount() >= L.n);
      const data = () => ({ cells: NCELL, found: foundCount(), moves: S.moves, undos, cellUses: S.cellUses, full: full() });
      const statsOf = (t) => {
        const st = [[T('Time', 'Tijd'), ctx.fmtTime(t)], [T('Moves', 'Zetten'), S.moves]];
        if (!full()) st.push([T('Foundations', 'Afgelegd'), foundCount() + T(' of 52', ' van 52')]);
        if (NCELL !== 4) st.push([T('Free cells', 'Vrije vakjes'), NCELL]);
        return st;
      };
      function win() {
        if (done) return;
        done = true; timer.stop(); layout();
        const t = Math.max(1, timer.get());
        ctx.timeout(() => ctx.finish({ win: true, score: t, hints: undos + ctx.hintsUsed, title: full() ? T('FreeCell solved', 'FreeCell opgelost') : T('Goal reached', 'Doel gehaald'), text: full() ? T('All cards are in order.', 'Alle kaarten liggen op volgorde.') : T('Goal reached.', 'Doel gehaald.'), stats: statsOf(t), data: data() }), 450);
      }
      function timeUp() {
        if (done) return;
        done = true; timer.stop(); layout();
        ctx.finish({ win: false, hints: undos, title: T('Time\'s up', 'De tijd is op'), text: T('Try again: the same deal is ready for you.', 'Probeer het nog eens: hetzelfde spel ligt weer klaar.'), stats: statsOf(timer.get()), data: data() });
      }

      // ----- input: tap and drag -----
      let drag = null;
      function dropTarget(px, py) {
        const r = board.getBoundingClientRect();
        const x = px - r.left, y = py - r.top;
        const col = Math.max(0, Math.min(7, Math.floor((x + G.gap / 2) / (G.cw + G.gap))));
        if (y < G.y0 - G.gap / 2) return col >= 4 ? { t: 'found', p: col - 4 } : { t: 'cell', p: col };
        return { t: 'tab', p: col };
      }
      ctx.on(board, 'pointerdown', (e) => {
        if (busy || done || (e.pointerType === 'mouse' && e.button !== 0)) return;
        const el = e.target.closest('.fc-card');
        if (!el) return;
        const id = +el.dataset.id;
        const w = where(id);
        if (!w || w.t === 'found') return;
        if (w.t === 'tab' && !isRun(w.p, w.i)) { nope(id); return; }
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
        if (!d.moved) { if (!bestMove(d.id)) nope(d.id); return; }
        const r = els[d.id].getBoundingClientRect();
        const t = dropTarget(r.left + r.width / 2, r.top + Math.min(r.height / 2, G.cw * 0.4));
        if (t && legal(d.id, t)) doMove(d.id, t);
        else {
          if (t && t.t === 'tab' && d.group.length > 1) ctx.toast(T('Not enough room to move ' + d.group.length + ' cards at once', 'Niet genoeg ruimte om ' + d.group.length + ' kaarten tegelijk te verplaatsen'));
          layout();
        }
      };
      ctx.on(board, 'pointerup', (e) => endDrag(e, false));
      ctx.on(board, 'pointercancel', (e) => endDrag(e, true));
      ctx.on(board, 'contextmenu', (e) => e.preventDefault());
      ctx.on(window, 'resize', () => { geom(); layout(); });
      ctx.keys((e) => { if (e.key === 'u') { e.preventDefault(); undo(); } });

      root.append(bar, h('div', { class: 'fc-felt' }, board), stuck, tools);
      ctx.input.grid(board, '.fc-card', { keys: { ' ': false } });
      geom(); layout();
      ctx.timeout(() => { geom(); layout(); autoRun(); }, 60);
    },
  });
})();
