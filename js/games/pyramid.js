/* Pyramid: a solitaire of pairs. 28 cards lie face up in a pyramid of seven rows, the other 24 form the stock.
   Remove two cards that add up to 13 (ace 1, jack 11, queen 12, king 13 on its own). A card is free once both cards
   covering it are gone. Draw from the stock onto the waste; its top card pairs too. Clear the pyramid to win.

   Cards are numbers 0-51: suit = id / 13 (spades, hearts, diamonds, clubs), rank = id % 13 + 1.
   Deal: a shuffled deck, the first 28 cards form the pyramid row by row, the rest is the stock (drawn from the front).
   Outside the levels the deal is checked with the solver below so it can be cleared (tune 'solvable'); the level deals
   (LV) were checked with the same solver beforehand, with that level's number of passes. */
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

  /* ---------- the pyramid: index k = row r (0-6), place i (0-r) ---------- */
  const POS = [];
  for (let r = 0; r < 7; r++) for (let i = 0; i <= r; i++) POS.push([r, i]);
  const at = (r, i) => (r * (r + 1)) / 2 + i;
  const ALL = (1 << 28) - 1;
  /** Is pyramid card k free: still there, and both cards covering it gone? (mask: bit k set = removed) */
  function isFree(mask, k) {
    if (mask & (1 << k)) return false;
    const [r, i] = POS[k];
    return r === 6 || (!!(mask & (1 << at(r + 1, i))) && !!(mask & (1 << at(r + 1, i + 1))));
  }
  function dealOf(order) { return { pyr: order.slice(0, 28), stock: order.slice(28) }; }

  /** Can this position still be cleared? Depth-first with memory; null when it took too long to tell. */
  function solvable(pyr, mask, deck, p, passes, limit) {
    const seen = new Set();
    let n = 0;
    function go(mask, deck, p, rec) {
      if (mask === ALL) return true;
      if (++n > limit) throw 0;
      const key = mask + '|' + deck.join(',') + '|' + p + '|' + rec;
      if (seen.has(key)) return false;
      seen.add(key);
      const fr = [];
      for (let k = 0; k < 28; k++) if (isFree(mask, k)) fr.push(k);
      for (const k of fr) if (rankOf(pyr[k]) === 13 && go(mask | (1 << k), deck, p, rec)) return true;
      for (let a = 0; a < fr.length; a++) for (let b = a + 1; b < fr.length; b++) if (rankOf(pyr[fr[a]]) + rankOf(pyr[fr[b]]) === 13 && go(mask | (1 << fr[a]) | (1 << fr[b]), deck, p, rec)) return true;
      if (p > 0) {
        const w = deck[p - 1], nd = deck.slice();
        nd.splice(p - 1, 1);
        if (rankOf(w) === 13 && go(mask, nd, p - 1, rec)) return true;
        for (const k of fr) if (rankOf(pyr[k]) + rankOf(w) === 13 && go(mask | (1 << k), nd, p - 1, rec)) return true;
      }
      if (p < deck.length) return go(mask, deck, p + 1, rec);
      return rec > 0 && deck.length > 0 && go(mask, deck, 0, rec - 1);
    }
    try { return go(mask, deck, p, passes); } catch (_) { return null; }
  }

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
  .py-felt { width: min(100%, 560px); padding: 12px; border-radius: 18px; border: 8px solid var(--p-wood-d);
    background: radial-gradient(ellipse at 50% 30%, rgba(255,255,255,.08), transparent 70%), radial-gradient(rgba(0,0,0,.08) 1px, transparent 1.4px) 0 0 / 5px 5px, var(--p-felt);
    box-shadow: 0 0 0 2px var(--ill-ink), inset 0 0 0 2px var(--ill-ink), inset 0 4px 0 2px rgba(0,0,0,.18), 0 6px 0 2px var(--ill-shadow); }
  .py { position: relative; width: 100%; user-select: none; -webkit-user-select: none; }
  .py-slot { position: absolute; border-radius: calc(var(--cw) * .1); border: 2px dashed rgba(246, 235, 211, .35); background: rgba(0,0,0,.12); display: grid; place-items: center; color: rgba(246, 235, 211, .7); font-size: calc(var(--cw) * .2); font-weight: 800; padding: 0; font-family: var(--font); }
  button.py-slot { cursor: pointer; border-style: solid; }
  .py-slot svg { width: 46%; height: 46%; }
  .py-card { position: absolute; left: 0; top: 0; width: var(--cw); height: var(--ch); border-radius: calc(var(--cw) * .11); background: #FFFCF3; color: var(--ill-ink);
    border: 1.5px solid var(--ill-ink); box-shadow: 0 2px 0 rgba(35,31,42,.3); cursor: pointer; will-change: transform;
    transition: transform .22s var(--ease), opacity .22s, filter .2s; font-weight: 800; line-height: 1; overflow: hidden; padding: 0; font-family: var(--font); }
  .py-card.red { color: #B5302A; }
  .py-card.back { background: repeating-linear-gradient(45deg, #2C5E8C 0 5px, #3A72A6 5px 10px); }
  .py-card.back > * { visibility: hidden; }
  .py-card.blocked { filter: brightness(.82) saturate(.8); cursor: default; }
  .py-card.sel { box-shadow: 0 0 0 3px var(--p-yellow), 0 0 0 5px var(--ill-ink); translate: 0 -4px; }
  .py-card.hint { box-shadow: 0 0 0 3px var(--p-green), 0 0 0 5px var(--ill-ink); }
  .py-card.gone { opacity: 0; pointer-events: none; }
  .py-card.cov .m { visibility: hidden; }
  .py-card .c { position: absolute; left: 7%; top: 5%; display: flex; align-items: center; gap: 1px; font-size: calc(var(--cw) * .27); letter-spacing: -.06em; }
  .py-card .c .su { width: calc(var(--cw) * .2); height: calc(var(--cw) * .2); }
  .py-card .m { position: absolute; inset: 30% 14% 12% 14%; display: grid; place-items: center; }
  .py-card .m .big { width: 58%; height: auto; filter: drop-shadow(0 1.5px 0 rgba(35,31,42,.22)); }
  .py-card .m .fig { width: auto; height: 100%; max-width: 100%; }
  .py-card.nope { animation: pyNope .32s; }
  @keyframes pyNope { 0%,100% { translate: 0 0; } 25%,75% { translate: -4px 0; } 50% { translate: 4px 0; } }
  .py-tools { display: flex; gap: 8px; justify-content: center; align-items: center; width: min(100%, 560px); flex-wrap: wrap; }
  .py-msg { font-size: 13.5px; color: var(--muted); text-align: center; min-height: 18px; }
  @media (max-width: 520px) { .py-felt { padding: 7px; border-width: 6px; border-radius: 14px; } .py-card { border-width: 1.2px; } }
  @media (prefers-reduced-motion: reduce) { .py-card { transition: none; } .py-card.nope { animation: none; } }
  `;

  /* ---------- levels ---------- */
  // [recycles, deal (seed), limit in seconds]
  const LV = [
    [5, 7000], [5, 7012], [5, 7013], [5, 7005], [5, 7014], [5, 7017], [5, 7011], [5, 7015, 300],
    [2, 7100], [2, 7101], [2, 7104], [2, 7108], [2, 7113], [2, 7112], [2, 7109], [2, 7107, 300],
    [1, 7202], [1, 7208], [1, 7228], [1, 7214], [1, 7232], [1, 7230], [1, 7226], [1, 7204, 300],
    [0, 7385], [0, 7358], [0, 7475], [0, 7405], [0, 7512], [0, 7640, 300],
  ];
  const mmss = (t) => Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  const passesTxt = (rc) => rc === 0 ? T('one pass through the stock', 'één keer door de stapel') : T((rc + 1) + ' passes through the stock', (rc + 1) + ' keer door de stapel');
  const levels = {
    count: LV.length,
    worlds: [[T('Plenty of passes', 'Volop rondes'), 1], [T('Three passes', 'Drie rondes'), 9], [T('Two passes', 'Twee rondes'), 17], [T('One pass', 'Eén ronde'), 25]],
    get(n) {
      const [recycles, deal, limit] = LV[Math.max(0, Math.min(LV.length - 1, n - 1))];
      let goal = T('Clear the pyramid with ', 'Ruim de piramide op met ') + passesTxt(recycles);
      if (limit) goal += T(' within ', ' binnen ') + mmss(limit);
      const t2 = limit ? Math.round(limit * 0.7) : 300, t3 = limit ? Math.round(limit * 0.45) : 150;
      return {
        options: { recycles, deal, limit: limit || 0 }, goal,
        stars: (r) => (r.score <= t3 ? 3 : r.score <= t2 ? 2 : 1),
        starsText: T('Stars: 2★ within ' + mmss(t2) + ', 3★ within ' + mmss(t3) + '.', 'Sterren: 2★ binnen ' + mmss(t2) + ', 3★ binnen ' + mmss(t3) + '.'),
      };
    },
  };

  const onOff = (v) => (v ? T('On', 'Aan') : T('Off', 'Uit'));
  const TUNE = [
    { key: 'recycles', name: T('Extra passes', 'Extra rondes'), desc: T('How often you may turn the waste over and go through the stock again.', 'Hoe vaak je de aflegstapel mag omdraaien om opnieuw door de stapel te gaan.'), min: 0, max: 5, step: 1, def: 2, restart: true },
    { key: 'solvable', name: T('Always solvable', 'Altijd op te lossen'), desc: T('Only deal games that can be cleared.', 'Deel alleen spellen die op te lossen zijn.'), min: 0, max: 1, step: 1, def: 1, fmt: onOff, restart: true },
    { key: 'free', name: T('Show free cards', 'Vrije kaarten tonen'), desc: T('Darken the cards that are still covered.', 'Maak de kaarten die nog bedekt zijn donkerder.'), min: 0, max: 1, step: 1, def: 1, fmt: onOff, feel: true },
  ];

  App.register({
    id: 'pyramid', name: T('Pyramid', 'Piramide'), cat: 'cards',
    by: 'IAMichan', added: '2026-12-11',
    desc: T('Pairs that add up to 13: clear the pyramid of cards before the stock runs out.', 'Paren die samen 13 zijn: ruim de kaartenpiramide op voordat de stapel op is.'),
    tags: 'pyramid piramide solitaire patience kaarten 13 pairs paren',
    daily: true,
    score: { unit: 'time', better: 'min' },
    zen: { hide: ['t'] }, undo: true,
    hints: { cost: T('Counts as a hint', 'Telt als hint') },
    icon: '<rect x="9.2" y="3" width="5.6" height="7" rx="1"/><rect x="5.5" y="8.5" width="5.6" height="7" rx="1"/><rect x="12.9" y="8.5" width="5.6" height="7" rx="1"/><rect x="2" y="14" width="5.6" height="7" rx="1"/><rect x="9.2" y="14" width="5.6" height="7" rx="1"/><rect x="16.4" y="14" width="5.6" height="7" rx="1"/>',
    bestLabel: (rec) => { const v = rec.get('rec:std', null); return v != null ? App.fmtTime(v) : null; },
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Choose a card', 'Kies een kaart') },
      { keys: 'Enter', pad: 'A', do: T('Pick the card, or draw from the stock', 'Kaart kiezen, of een kaart van de stapel pakken') },
      { keys: 'D', pad: 'X', do: T('Draw from the stock', 'Pak een kaart van de stapel') },
      { keys: ['U', 'Ctrl+Z'], pad: 'LB', do: T('Undo', 'Ongedaan maken') },
      { keys: 'H', pad: 'RB', do: T('Hint', 'Hint') },
    ],
    help: T(
      `<p>Clear the pyramid by removing pairs of cards that add up to <b>13</b>.</p>
      <h3>Values</h3><ul>
      <li>Ace 1, number cards their number, jack 11, queen 12. A <b>king</b> is 13 and goes on its own.</li>
      <li>So: ace with queen, 2 with jack, 3 with 10, 4 with 9, 5 with 8, 6 with 7.</li></ul>
      <h3>Rules</h3><ul>
      <li>You may only take a card that is <b>free</b>: both cards lying on top of it are gone.</li>
      <li>Stuck? Tap the stock to turn up a card. The top card of the waste pairs with the pyramid too.</li>
      <li>When the stock is empty you may turn the waste over a few times, see <i>Extra passes</i>.</li></ul>
      <p>Tap two cards to pair them; a king goes with one tap. Undo is always there.</p>`,
      `<p>Ruim de piramide op door steeds twee kaarten weg te halen die samen <b>13</b> zijn.</p>
      <h3>Waarden</h3><ul>
      <li>Aas 1, de getallen hun getal, boer 11, vrouw 12. Een <b>heer</b> is 13 en mag alleen weg.</li>
      <li>Dus: aas met vrouw, 2 met boer, 3 met 10, 4 met 9, 5 met 8, 6 met 7.</li></ul>
      <h3>Regels</h3><ul>
      <li>Je mag alleen een kaart pakken die <b>vrij</b> ligt: beide kaarten erop zijn weg.</li>
      <li>Vast? Tik op de stapel om een kaart om te draaien. De bovenste kaart van de aflegstapel past ook bij de piramide.</li>
      <li>Is de stapel op, dan mag je de aflegstapel een paar keer omdraaien, zie <i>Extra rondes</i>.</li></ul>
      <p>Tik twee kaarten aan om ze samen weg te halen; een heer gaat met één tik. Ongedaan maken kan altijd.</p>`),
    tutorial: {
      seed: 2026,
      steps: [
        { target: '.py.board', text: T('Goal: clear the pyramid. Take away two cards that add up to 13. A king is 13 by itself.', 'Doel: ruim de piramide op. Haal steeds twee kaarten weg die samen 13 zijn. Een heer is in zijn eentje 13.') },
        { target: '.py.board', text: T('Only the bright cards are free: nothing lies on top of them. The bottom row is free from the start.', 'Alleen de lichte kaarten liggen vrij: er ligt niets meer op. De onderste rij is meteen vrij.') },
        { target: '.py-stock', waitFor: 'draw', text: T('No pair? Tap the stock to turn up a card. Try it now.', 'Geen paar? Tik op de stapel om een kaart om te draaien. Probeer het nu.') },
        { target: '.tb-hint', text: T('Stuck? A hint shows a pair. Now clear the pyramid!', 'Vast? Een hint wijst een paar aan. Ruim nu de piramide op!') },
      ],
    },
    css,
    levels,
    tune: TUNE,
    achievements: [
      { id: 'clear', name: T('Pharaoh', 'Farao'), desc: T('Clear a pyramid.', 'Ruim een piramide op.'), icon: 'crown', test: (e) => !!(e.win && e.data && e.data.full) },
      { id: 'fast', name: T('Quick fingers', 'Vlugge vingers'), desc: T('Clear a pyramid within 2 minutes.', 'Ruim een piramide op binnen 2 minuten.'), icon: 'bolt', test: (e) => !!(e.win && e.data && e.data.full && e.score <= 120) },
      { id: 'onepass', name: T('One go', 'In één keer'), desc: T('Clear a pyramid going through the stock only once.', 'Ruim een piramide op terwijl je maar één keer door de stapel gaat.'), icon: 'medal', test: (e) => !!(e.win && e.data && e.data.full && e.data.passes === 1) },
      { id: 'nopeek', name: T('No peeking', 'Zonder spieken'), desc: T('Clear a pyramid without Undo or hints.', 'Ruim een piramide op zonder Ongedaan of hints.'), icon: 'bulb', test: (e) => !!(e.win && e.data && e.data.full && !e.hints) },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const level = ctx.mode === 'level';
      const L = level ? { deal: +ctx.option('deal', 0), limit: ctx.zen ? 0 : +ctx.option('limit', 0) } : null;
      const RECYCLES = level ? Math.max(0, Math.min(5, +ctx.option('recycles', 2))) : ctx.tune('recycles');

      // ----- the deal -----
      let order;
      if (L && L.deal) order = App.makeRng(L.deal).shuffle(ctx.range(52));
      else {
        order = ctx.shuffle(ctx.range(52));
        if (ctx.tune('solvable')) {
          for (let tries = 0; tries < 40; tries++) {
            const d = dealOf(order);
            if (solvable(d.pyr, 0, d.stock, 0, RECYCLES, 30000) === true) break;
            order = ctx.shuffle(ctx.range(52));
          }
        }
      }
      const { pyr, stock } = dealOf(order);
      // deck: stock and waste in one list; deck[0..p) is the waste (top = p - 1), deck[p..] the stock (top = p)
      let S = { mask: 0, deck: stock.slice(), p: 0, rec: RECYCLES, pass: 1, moves: 0 };
      const history = [];
      let sel = null, done = false, undos = 0, hinted = [];

      // ----- UI -----
      const items = [{ key: 't', label: L && L.limit ? T('Left', 'Nog') : T('Time', 'Tijd'), value: L && L.limit ? mmss(L.limit) : '0:00', hl: true }, { key: 'c', label: T('Pyramid', 'Piramide'), value: '28' }, { key: 's', label: T('Stock', 'Stapel'), value: '24' }];
      const bar = ctx.bar(items);
      const timer = ctx.timer((sec) => {
        if (L && L.limit) {
          bar.set('t', mmss(Math.max(0, L.limit - sec)));
          if (sec >= L.limit && !done) lose(T('Time\'s up', 'De tijd is op'));
        } else bar.set('t', ctx.fmtTime(sec));
      });
      const board = h('div', { class: 'py board' });
      const wasteSlot = h('div', { class: 'py-slot' });
      const stockBtn = h('button', { class: 'py-slot py-stock', type: 'button', onclick: () => draw() });
      board.append(wasteSlot);
      const els = ctx.range(52).map((id) => {
        const r = RANKS[rankOf(id)], su = SU[suitOf(id)], face = 'BVH'.includes(r);
        const el = h('div', { class: 'py-card' + (red(id) ? ' red' : ''), dataset: { id }, role: 'button', 'aria-label': showRank(r) + ', ' + cardName(id), onclick: () => tap(id) },
          h('span', { class: 'c', html: showRank(r) + suitSvg(su) }), h('span', { class: 'm', html: face ? faceSvg(r, su) : suitSvg(su, 'big') }));
        board.appendChild(el);
        return el;
      });
      board.append(stockBtn);
      const msg = h('div', { class: 'py-msg', 'aria-live': 'polite' });
      const giveUp = ctx.btn(T('End game', 'Stoppen'), () => lose(T('No moves left', 'Geen zetten meer')), 'ghost');
      giveUp.hidden = true;
      const tools = h('div', { class: 'py-tools' }, giveUp, ctx.btn(T('New game', 'Nieuw spel'), () => ctx.restart(), 'ghost', 'restart'));
      ctx.onUndo(undo);
      ctx.onHint(hint);

      // ----- geometry -----
      let G = null;
      function geom() {
        const W = board.clientWidth || 320;
        const gap = Math.max(3, Math.min(8, W * 0.012));
        const cw = Math.min(84, (W - gap * 6) / 7), ch = cw * 1.4;
        board.style.setProperty('--cw', cw + 'px'); board.style.setProperty('--ch', ch + 'px');
        G = { W, gap, cw, ch, dy: ch * 0.5, low: ch * 4 + gap * 3 };
      }
      const pyrPos = (k) => { const [r, i] = POS[k]; return { x: G.W / 2 - ((r + 1) * G.cw + r * G.gap) / 2 + i * (G.cw + G.gap), y: r * G.dy }; };
      const wasteTop = () => (S.p > 0 ? S.deck[S.p - 1] : -1);
      const where = (id) => { const k = pyr.indexOf(id); if (k >= 0) return { t: 'pyr', k }; const j = S.deck.indexOf(id); if (j >= 0) return { t: j < S.p ? 'waste' : 'stock', j }; return { t: 'gone' }; };
      const available = (id) => { const w = where(id); return w.t === 'pyr' ? isFree(S.mask, w.k) : w.t === 'waste' && id === wasteTop(); };
      function layout() {
        if (!G) geom();
        const { W, cw, ch, gap, low } = G;
        const sx = W / 2 - cw - gap * 2, wx = W / 2 + gap * 2;
        const place = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.width = cw + 'px'; el.style.height = ch + 'px'; };
        place(stockBtn, sx, low); place(wasteSlot, wx, low);
        const showFree = ctx.tune('free');
        els.forEach((el, id) => {
          const w = where(id);
          let x, y, z;
          if (w.t === 'pyr') { const p = pyrPos(w.k); x = p.x; y = p.y; z = 10 + w.k; }
          else if (w.t === 'waste') { x = wx; y = low; z = 100 + w.j; }
          else if (w.t === 'stock') { x = sx; y = low; z = 200 + (S.deck.length - w.j); }
          else { x = el._x || 0; y = el._y || 0; z = 1; }
          el._x = x; el._y = y;
          el.style.transform = `translate(${x}px, ${y}px)`;
          el.style.zIndex = z;
          const gone = w.t === 'gone' || (w.t === 'pyr' && (S.mask & (1 << w.k)));
          if (gone) { el._x = x; el._y = y; }
          el.classList.toggle('gone', !!gone);
          el.classList.toggle('back', w.t === 'stock');
          const av = !gone && available(id);
          el.classList.toggle('free', av);
          el.classList.toggle('cov', !gone && w.t === 'pyr' && !av);
          el.classList.toggle('blocked', !gone && w.t === 'pyr' && !av && !!showFree);
          el.classList.toggle('sel', sel === id);
          el.setAttribute('aria-disabled', av ? 'false' : 'true');
          el.tabIndex = -1;
        });
        stockBtn.style.zIndex = 400;
        const left = S.deck.length - S.p;
        stockBtn.style.background = left ? 'transparent' : '';
        stockBtn.style.borderColor = left ? 'transparent' : '';
        stockBtn.innerHTML = left ? '' : S.rec > 0 && S.p > 0 ? '<span>↻ ' + S.rec + '</span>' : '<span>×</span>';
        stockBtn.setAttribute('aria-label', left ? T('Stock, ' + left + ' cards: draw a card', 'Stapel, ' + left + ' kaarten: pak een kaart') : S.rec > 0 && S.p > 0 ? T('Turn the waste over (' + S.rec + ' left)', 'Aflegstapel omdraaien (nog ' + S.rec + ')') : T('Stock empty', 'Stapel leeg'));
        board.style.height = Math.ceil(low + ch + 4) + 'px';
        bar.set('c', String(28 - popcount(S.mask)));
        bar.set('s', String(left));
        ctx.canUndo(history.length > 0 && !done);
        ctx.canHint(!done);
      }
      const popcount = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };

      // ----- moves -----
      const snap = () => JSON.stringify(S);
      function save() { history.push(snap()); timer.start(); S.moves++; }
      function clearMarks() { hinted.forEach((el) => el.classList.remove('hint')); hinted = []; }
      function removeCards(ids) {
        save();
        for (const id of ids) {
          const w = where(id);
          if (w.t === 'pyr') S.mask |= 1 << w.k;
          else if (w.t === 'waste') { S.deck.splice(w.j, 1); S.p--; }
        }
        sel = null;
        clearMarks();
        ctx.tone(ids.length === 1 ? 820 : 700, 0.05, 'sine', 0.035);
        ctx.tutorialStep('pair');
        after();
      }
      function tap(id) {
        if (done) return;
        const w = where(id);
        if (w.t === 'stock') return draw();
        if (!available(id)) return nope(id);
        if (rankOf(id) === 13) return removeCards([id]);
        if (sel === id) { sel = null; layout(); return; }
        if (sel != null && available(sel) && rankOf(sel) + rankOf(id) === 13) return removeCards([sel, id]);
        if (sel != null) nope(sel);
        sel = id;
        ctx.sfx.tap();
        layout();
      }
      function draw() {
        if (done) return;
        if (S.p < S.deck.length) { save(); S.p++; }
        else if (S.rec > 0 && S.p > 0) { save(); S.p = 0; S.rec--; S.pass++; }
        else { ctx.vibrate(15); return; }
        sel = null;
        clearMarks();
        ctx.tone(440, 0.03, 'triangle', 0.025);
        ctx.tutorialStep('draw');
        after();
      }
      function undo() {
        if (done || !history.length) return;
        S = JSON.parse(history.pop());
        undos++; sel = null; clearMarks();
        ctx.sfx.tap();
        after();
      }
      function nope(id) { const el = els[id]; el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); ctx.vibrate(15); }
      /** The pairs that can be taken now: kings first, then two pyramid cards, then the waste with the pyramid. */
      function pairs() {
        const av = pyr.filter((id, k) => isFree(S.mask, k));
        const w = wasteTop();
        if (w >= 0) av.push(w);
        const out = [];
        for (const id of av) if (rankOf(id) === 13) out.push([id]);
        for (let a = 0; a < av.length; a++) for (let b = a + 1; b < av.length; b++) if (rankOf(av[a]) + rankOf(av[b]) === 13) out.push([av[a], av[b]]);
        return out;
      }
      const canDraw = () => S.p < S.deck.length || (S.rec > 0 && S.p > 0);
      function hint() {
        if (done) return false;
        clearMarks();
        const ps = pairs();
        if (ps.length) hinted = ps[0].map((id) => els[id]);
        else if (canDraw()) hinted = [stockBtn];
        else { ctx.toast(T('No moves left: try Undo.', 'Geen zetten meer: probeer Ongedaan.')); return false; }
        hinted.forEach((el) => el.classList.add('hint'));
        if (hinted[0] === stockBtn) ctx.toast(T('No pair: draw from the stock.', 'Geen paar: pak een kaart van de stapel.'));
        return true;
      }
      function after() {
        layout();
        if (S.mask === ALL) return win();
        const stuck = !pairs().length && !canDraw();
        msg.textContent = stuck ? T('No moves left. Undo a few moves or end the game.', 'Geen zetten meer. Maak een paar zetten ongedaan of stop het spel.') : '';
        giveUp.hidden = !stuck;
      }

      const data = () => ({ full: S.mask === ALL, cleared: popcount(S.mask), passes: S.pass, moves: S.moves, undos });
      const statsOf = (t) => {
        const st = [[T('Time', 'Tijd'), ctx.fmtTime(t)], [T('Moves', 'Zetten'), S.moves], [T('Passes', 'Rondes'), S.pass]];
        if (S.mask !== ALL) st.push([T('Pyramid cleared', 'Piramide opgeruimd'), popcount(S.mask) + T(' of 28', ' van 28')]);
        return st;
      };
      function win() {
        if (done) return;
        done = true; timer.stop(); giveUp.hidden = true; msg.textContent = '';
        ctx.canUndo(false); ctx.canHint(false);
        
        const t = Math.max(1, timer.get());
        ctx.timeout(() => ctx.finish({ win: true, score: t, hints: undos + ctx.hintsUsed, title: T('Pyramid cleared', 'Piramide opgeruimd'), text: T('Every card of the pyramid is gone.', 'Alle kaarten van de piramide zijn weg.'), stats: statsOf(t), data: data() }), 450);
      }
      function lose(title) {
        if (done) return;
        done = true; timer.stop();
        ctx.canUndo(false); ctx.canHint(false);
        ctx.finish({ win: false, hints: undos, title, text: T('Try again: a new deal is ready for you.', 'Probeer het nog eens: er ligt een nieuw spel voor je klaar.'), stats: statsOf(timer.get()), data: data() });
      }

      ctx.on(window, 'resize', () => { geom(); layout(); });
      ctx.keys((e) => {
        if (e.key === 'u') { e.preventDefault(); undo(); }
        else if (e.key === 'd') { e.preventDefault(); draw(); }
      });
      ctx.input.padKeys && ctx.input.padKeys({ X: 'd' });
      root.append(bar, h('div', { class: 'py-felt' }, board), msg, tools);
      ctx.input.grid(board, '.py-card.free, .py-stock');
      geom(); after();
      ctx.timeout(() => { geom(); layout(); }, 60);
    },
  });
})();
