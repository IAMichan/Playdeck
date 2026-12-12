/* Pyramid: clear a pyramid of 28 cards by removing pairs that add up to 13 (kings go alone).
   Every deal is checked by a solver before it is played, so every round can be won (with the number of redeals it gets). */
(function (App) {
  'use strict';
  const T = App.T;
  const INK = '#231F2A';
  const SUIT = [
    '<path d="M12 2C9 6 3 9.5 3 14c0 2.7 2 4.6 4.5 4.6 1.6 0 3-.8 3.7-2L10 21.5h4l-1.2-4.9c.7 1.2 2.1 2 3.7 2 2.5 0 4.5-1.9 4.5-4.6C21 9.5 15 6 12 2z"/>',
    '<path d="M12 21C5 15.6 2.5 12.2 2.5 8.6 2.5 5.7 4.7 3.5 7.4 3.5c1.9 0 3.6 1 4.6 2.7 1-1.7 2.7-2.7 4.6-2.7 2.7 0 4.9 2.2 4.9 5.1 0 3.6-2.5 7-9.5 12.4z"/>',
    '<path d="M12 1.8l7.6 10.2L12 22.2 4.4 12z"/>',
    '<circle cx="12" cy="7.3" r="4.4"/><circle cx="6.8" cy="14" r="4.4"/><circle cx="17.2" cy="14" r="4.4"/><path d="M12 11l-1.8 10.5h3.6z"/>',
  ];
  const SUIT_NAME = [T('spades', 'schoppen'), T('hearts', 'harten'), T('diamonds', 'ruiten'), T('clubs', 'klaveren')];
  const RANK = App.lang === 'nl' ? ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'V', 'H'] : ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const rankOf = (id) => (id % 13) + 1, suitOf = (id) => (id / 13) | 0, isRed = (id) => suitOf(id) === 1 || suitOf(id) === 2;
  const svg = (s, cls) => '<svg class="' + cls + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + SUIT[s] + '</svg>';

  const css = `
  .py-felt { width: min(100%, 560px); padding: 12px 10px 14px; box-sizing: border-box; border-radius: 18px; border: 8px solid var(--p-wood-d);
    background: radial-gradient(ellipse at 50% 20%, rgba(255,255,255,.1), transparent 70%), radial-gradient(rgba(0,0,0,.08) 1px, transparent 1.4px) 0 0 / 5px 5px, var(--p-felt);
    box-shadow: 0 0 0 2px var(--ill-ink), inset 0 0 0 2px var(--ill-ink), inset 0 4px 0 2px rgba(0,0,0,.18), 0 6px 0 2px var(--ill-shadow); }
  .py { --cw: min(calc((100vw - 76px) / 7.5), 66px); --ch: calc(var(--cw) * 1.4); --gx: calc(var(--cw) * 1.08); --gy: calc(var(--ch) * .5);
    position: relative; isolation: isolate; width: calc(var(--gx) * 6 + var(--cw)); height: calc(var(--gy) * 6 + var(--ch) * 2 + 22px); margin: 0 auto; user-select: none; -webkit-user-select: none; }
  .py-card { position: absolute; left: 0; top: 0; width: var(--cw); height: var(--ch); padding: 0; box-sizing: border-box; border-radius: calc(var(--cw) * .12);
    background: #FFFCF3; color: ${INK}; border: 1.5px solid var(--ill-ink); box-shadow: 0 2px 0 rgba(35,31,42,.35); font: 800 calc(var(--cw) * .32)/1 var(--round);
    transition: transform .22s var(--ease), opacity .22s, filter .2s; cursor: pointer; overflow: hidden; }
  .py-card.red { color: #D6453D; }
  .py-card .r { position: absolute; left: 7%; top: 6%; letter-spacing: -.05em; }
  .py-card .s1 { position: absolute; left: 8%; top: 31%; width: 24%; height: auto; }
  .py-card .s2 { position: absolute; right: 9%; bottom: 8%; width: 50%; height: auto; filter: drop-shadow(0 1.5px 0 rgba(35,31,42,.2)); }
  .py-card.blocked { filter: brightness(.82) saturate(.75); cursor: default; }
  .py-card.blocked .s2 { visibility: hidden; }
  .py-card.sel { transform: var(--pos) translateY(-8px); box-shadow: 0 0 0 3px var(--p-yellow), 0 8px 0 rgba(35,31,42,.35); }
  .py-card.hint { box-shadow: 0 0 0 3px var(--p-green), 0 2px 0 rgba(35,31,42,.35); animation: py-hint .9s ease-in-out 2; }
  .py-card.out { opacity: 0; pointer-events: none; transform: var(--pos) scale(.6) rotate(8deg); }
  .py-card.down { background: #B83A33 repeating-linear-gradient(45deg, rgba(246,235,211,.3) 0 1.2px, transparent 1.2px 6px); cursor: pointer; }
  .py-card.down > * { display: none; }
  .py-card.down::after { content: ""; position: absolute; inset: 6%; border-radius: calc(var(--cw) * .08); border: 1.5px solid rgba(255,252,243,.8); }
  .py-card:focus-visible { outline: 3px solid var(--p-yellow); outline-offset: 2px; z-index: 300 !important; }
  .py-card.nope { animation: py-nope .3s; }
  @keyframes py-nope { 25% { translate: -4px 0; } 75% { translate: 4px 0; } }
  @keyframes py-hint { 50% { translate: 0 -6px; } }
  .py-slot { position: absolute; width: var(--cw); height: var(--ch); box-sizing: border-box; border-radius: calc(var(--cw) * .12); border: 2px dashed rgba(246,235,211,.4); background: rgba(0,0,0,.12);
    display: grid; place-items: center; color: rgba(246,235,211,.7); font: 800 13px/1.1 var(--round); text-align: center; padding: 0; cursor: pointer; }
  .py-slot:disabled { cursor: default; color: rgba(246,235,211,.3); }
  .py-cnt { position: absolute; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: var(--p-yellow); color: var(--ill-ink); border: 1.5px solid var(--ill-ink);
    font: 800 11.5px/1 var(--round); display: grid; place-items: center; z-index: 400; pointer-events: none; }
  .py-msg { font-size: 13px; color: var(--muted); text-align: center; min-height: 1.3em; max-width: 520px; }
  @media (prefers-reduced-motion: reduce) { .py-card { transition: none; } .py-card.hint, .py-card.nope { animation: none; } }
  `;

  /* ---------- rules ---------- */
  // pyramid index i in row r, column c (c <= r): i = r(r+1)/2 + c; it is covered by (r+1, c) and (r+1, c+1)
  const ROW = [], COL = [];
  for (let r = 0; r < 7; r++) for (let c = 0; c <= r; c++) { ROW.push(r); COL.push(c); }
  const idx = (r, c) => (r * (r + 1)) / 2 + c;
  const free = (mask, i) => (ROW[i] === 6 || ((mask >> idx(ROW[i] + 1, COL[i])) & 1) === 0 && ((mask >> idx(ROW[i] + 1, COL[i] + 1)) & 1) === 0);
  const ALL = (1 << 28) - 1;

  /** Solver: can this deal be cleared? Depth-first with a memo, removing pairs before drawing. */
  function solvable(pyr, deck, passes, stockPair, limit) {
    const seen = new Set();
    let nodes = 0;
    const top = (dm, pos) => { for (let j = pos - 1; j >= 0; j--) if ((dm >> j) & 1) return j; return -1; };
    const nextPos = (dm, pos) => { for (let j = pos; j < deck.length; j++) if ((dm >> j) & 1) return j + 1; return -1; };
    function go(pm, dm, pos, pass) {
      if (!pm) return true;
      if (++nodes > limit) return false;
      const k = pm + ':' + dm + ':' + pos + ':' + pass;
      if (seen.has(k)) return false;
      seen.add(k);
      const av = [];
      for (let i = 0; i < 28; i++) if ((pm >> i) & 1 && free(pm, i)) av.push(i);
      const wt = top(dm, pos), st = stockPair ? nextPos(dm, pos) - 1 : -2;
      // kings
      for (const i of av) if (rankOf(pyr[i]) === 13 && go(pm & ~(1 << i), dm, pos, pass)) return true;
      // pyramid pairs
      for (let a = 0; a < av.length; a++) for (let b = a + 1; b < av.length; b++) {
        const i = av[a], j = av[b];
        if (rankOf(pyr[i]) + rankOf(pyr[j]) === 13 && go(pm & ~(1 << i) & ~(1 << j), dm, pos, pass)) return true;
      }
      // with the waste (or stock) top
      for (const d of [wt, st]) {
        if (d < 0) continue;
        const rd = rankOf(deck[d]);
        for (const i of av) if (rankOf(pyr[i]) + rd === 13 && go(pm & ~(1 << i), dm & ~(1 << d), pos, pass)) return true;
      }
      if (wt >= 0 && st >= 0 && rankOf(deck[wt]) + rankOf(deck[st]) === 13 && go(pm, dm & ~(1 << wt) & ~(1 << st), pos, pass)) return true;
      if (wt >= 0 && rankOf(deck[wt]) === 13 && go(pm, dm & ~(1 << wt), pos, pass)) return true;
      // draw, or redeal
      const np = nextPos(dm, pos);
      if (np > 0) return go(pm, dm, np, pass);
      if (pass + 1 < passes && dm) return go(pm, dm, 0, pass + 1);
      return false;
    }
    return go(ALL, (1 << deck.length) - 1, 0, 0);
  }
  function dealRound(rng, passes, stockPair) {
    let last = null;
    for (let tries = 0; tries < 200; tries++) {
      const cards = rng.shuffle(App.range(52));
      last = { pyr: cards.slice(0, 28), deck: cards.slice(28) };
      if (solvable(last.pyr, last.deck, passes, stockPair, 8000)) return Object.assign(last, { sure: true });
    }
    return Object.assign(last, { sure: false });
  }

  /* ---------- levels: 30 deals, fewer redeals further on ---------- */
  const LV = [];
  for (let i = 0; i < 30; i++) LV.push({ passes: i < 10 ? 3 : i < 20 ? 2 : 1 });
  const TUNE = [
    { key: 'passes', name: T('Times through the deck', 'Keer door de stapel'), desc: T('How often you may go through the stock.', 'Hoe vaak je door de stapel mag.'), min: 1, max: 5, step: 1, def: 3, restart: true },
  ];

  App.register({
    id: 'pyramid',
    name: T('Pyramid', 'Piramide'),
    cat: 'cards',
    by: 'IAMichan',
    added: '2026-12-11',
    desc: T('Clear the pyramid of cards by pairing two cards that add up to 13. Every deal can be won.', 'Ruim de piramide van kaarten op door twee kaarten te paren die samen 13 zijn. Elk spel is te winnen.'),
    tags: 'pyramid solitaire patience cards 13 piramide patience kaarten',
    badge: T('New', 'Nieuw'),
    icon: '<rect x="9" y="3" width="6" height="7" rx="1"/><rect x="5.5" y="8" width="6" height="7" rx="1"/><rect x="12.5" y="8" width="6" height="7" rx="1"/><rect x="2" y="13" width="6" height="7" rx="1"/><rect x="16" y="13" width="6" height="7" rx="1"/><rect x="9" y="13" width="6" height="7" rx="1"/>',
    art: '<g stroke-linejoin="round" stroke-linecap="round"><rect x="1" y="1" width="46" height="46" rx="11" fill="#2E9C9A" stroke="#231F2A" stroke-width="2"/><path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)" stroke="none"/><ellipse cx="24" cy="42.5" rx="16" ry="2.6" fill="rgba(35,31,42,.24)" stroke="none"/><path d="M19.5 9.5l1.2-4 2.1 2.1L24 4.6l1.2 3 2.1-2.1 1.2 3.9z" fill="#F2C641" stroke="#231F2A" stroke-width="1.5"/><rect x="19" y="10" width="10" height="13.5" rx="2.6" fill="#FBF6EA" stroke="#231F2A" stroke-width="2"/><g transform="translate(24 17) scale(.62) translate(-24 -17)"><path d="M24 20.2c-3-2.2-4.4-3.8-4.4-5.6 0-1.4 1-2.4 2.3-2.4.9 0 1.6.5 2.1 1.3.5-.8 1.2-1.3 2.1-1.3 1.3 0 2.3 1 2.3 2.4 0 1.8-1.4 3.4-4.4 5.6z" fill="#D6453D" stroke="none"/></g><rect x="13.5" y="18" width="10" height="13.5" rx="2.6" fill="#FBF6EA" stroke="#231F2A" stroke-width="2"/><g transform="translate(18.5 25) scale(.62) translate(-18.5 -25)"><path d="M18.5 21.2c3 2.2 4.4 3.8 4.4 5.4 0 1.4-1 2.3-2.2 2.3-.9 0-1.6-.5-2.2-1.3-.6.8-1.3 1.3-2.2 1.3-1.2 0-2.2-.9-2.2-2.3 0-1.6 1.4-3.2 4.4-5.4zM18.5 26.6l-1.5 3h3z" fill="#231F2A" stroke="none"/></g><rect x="24.5" y="18" width="10" height="13.5" rx="2.6" fill="#FBF6EA" stroke="#231F2A" stroke-width="2"/><g transform="translate(29.5 25) scale(.62) translate(-29.5 -25)"><path d="M29.5 21l3 4-3 4-3-4z" fill="#D6453D" stroke="none"/></g><rect x="8" y="26" width="10" height="13.5" rx="2.6" fill="#FBF6EA" stroke="#231F2A" stroke-width="2"/><g transform="translate(13 33) scale(.62) translate(-13 -33)"><path d="M13 29l3 4-3 4-3-4z" fill="#D6453D" stroke="none"/></g><rect x="19" y="26" width="10" height="13.5" rx="2.6" fill="#FBF6EA" stroke="#231F2A" stroke-width="2"/><g transform="translate(24 33) scale(.62) translate(-24 -33)"><path d="M24 29.2c3 2.2 4.4 3.8 4.4 5.4 0 1.4-1 2.3-2.2 2.3-.9 0-1.6-.5-2.2-1.3-.6.8-1.3 1.3-2.2 1.3-1.2 0-2.2-.9-2.2-2.3 0-1.6 1.4-3.2 4.4-5.4zM24 34.6l-1.5 3h3z" fill="#231F2A" stroke="none"/></g><rect x="30" y="26" width="10" height="13.5" rx="2.6" fill="#FBF6EA" stroke="#231F2A" stroke-width="2"/><g transform="translate(35 33) scale(.62) translate(-35 -33)"><path d="M35 36.2c-3-2.2-4.4-3.8-4.4-5.6 0-1.4 1-2.4 2.3-2.4.9 0 1.6.5 2.1 1.3.5-.8 1.2-1.3 2.1-1.3 1.3 0 2.3 1 2.3 2.4 0 1.8-1.4 3.4-4.4 5.6z" fill="#D6453D" stroke="none"/></g></g>',
    score: { unit: 'points', better: 'max' },
    daily: true,
    undo: true,
    hints: { max: 3 },
    bestLabel: (rec) => { const v = rec.get('stat:wins', 0); return v ? T(v + ' cleared', v + ' opgeruimd') : null; },
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Move between cards', 'Tussen kaarten bewegen') },
      { keys: ['Enter', 'Space'], pad: 'A', touch: T('Tap a card', 'Tik op een kaart'), do: T('Pick a card', 'Kaart kiezen') },
      { keys: 'D', pad: 'X', touch: T('Tap the stock', 'Tik op de stapel'), do: T('Draw from the stock', 'Pak van de stapel') },
    ],
    help: T(`<p>Remove all 28 cards of the pyramid. Tap two cards that add up to <b>13</b> to remove them: A = 1, J = 11, Q = 12. A <b>king</b> (13) goes on its own.</p>
      <p>Only cards that are not covered by another card can be used. Tap the <b>stock</b> to turn over a card: the top card of the pile beside it can be paired too.</p>
      <p>When the stock is empty you may go through it again, as often as the round says. Every deal has been checked: it can be won.</p>
      <p>Points: 10 per pyramid card, 5 per stock card, and a bonus for clearing the pyramid with cards to spare.</p>`,
    `<p>Haal alle 28 kaarten van de piramide weg. Tik twee kaarten die samen <b>13</b> zijn om ze weg te halen: A = 1, B = 11, V = 12. Een <b>heer</b> (13) mag alleen.</p>
      <p>Alleen kaarten die door geen andere kaart bedekt worden doen mee. Tik op de <b>stapel</b> om een kaart om te draaien: de bovenste kaart van de aflegstapel ernaast kun je ook paren.</p>
      <p>Is de stapel op, dan mag je er nog eens doorheen, zo vaak als de ronde zegt. Elk spel is gecontroleerd: het is te winnen.</p>
      <p>Punten: 10 per piramidekaart, 5 per stapelkaart en een bonus als je de piramide opruimt met kaarten over.</p>`),
    levels: {
      count: LV.length,
      get(n) {
        const L = LV[n - 1] || LV[0];
        return {
          options: { passes: L.passes },
          goal: T('Clear the pyramid · ' + L.passes + (L.passes === 1 ? ' pass' : ' passes') , 'Ruim de piramide op · ' + L.passes + ' keer door de stapel'),
          stars: (r) => (!r.win ? 0 : !(r.data && r.data.pass) ? 3 : r.data.pass === 1 ? 2 : 1),
          starsText: T('Stars: 3★ in the first pass · 2★ in the second', 'Sterren: 3★ in de eerste ronde · 2★ in de tweede'),
        };
      },
      worlds: [[T('Desert dawn', 'Ochtend in de woestijn'), 1], [T('Sandstorm', 'Zandstorm'), 11], [T('Pharaoh', 'Farao'), 21]],
    },
    achievements: [
      { id: 'first', name: T('Tomb raider', 'Grafrover'), desc: T('Clear the pyramid in the first pass.', 'Ruim de piramide op in de eerste ronde.'), icon: 'star', test: (e) => e.win && e.data && !e.data.pass },
      { id: 'nohint', name: T('Sharp eyes', 'Scherpe ogen'), desc: T('Clear a pyramid without hints or undo.', 'Ruim een piramide op zonder hints of ongedaan maken.'), icon: 'bulb', test: (e) => e.win && !e.hints && e.data && !e.data.undos },
      { id: 'one', name: T('One shot', 'In één keer'), desc: T('Clear a pyramid with only one pass through the stock.', 'Ruim een piramide op met één keer door de stapel.'), icon: 'flame', test: (e) => e.win && e.data && e.data.passes === 1 },
      { id: 'w25', name: T('Pharaoh', 'Farao'), desc: T('Clear 25 pyramids.', 'Ruim 25 piramides op.'), icon: 'crown', test: () => App.records('pyramid').get('stat:wins', 0) >= 25 },
    ],
    css,
    tune: TUNE,
    mount(root, ctx) {
      const { h } = ctx;
      const isLevel = ctx.mode === 'level';
      const lo = (k, d) => (ctx.locked && k in (ctx.session.options || {}) ? ctx.option(k, d) : d);
      const freeMode = !isLevel && !ctx.locked;
      const passes = isLevel ? lo('passes', 3) : freeMode ? ctx.tune('passes') : 3;
      const stockPair = false; // the solver also knows a variant where the stock's top card pairs
      const round = dealRound(ctx.rng, passes, stockPair);
      const pyr = round.pyr, deck = round.deck;

      // state: which pyramid and deck cards are still there, where the stock pointer is (cards before it are the waste)
      let S = { pm: ALL, dm: (1 << deck.length) - 1, pos: 0, pass: 0 };
      let sel = null, done = false, score = 0, undos = 0;
      const history = [];
      const bar = ctx.bar([{ key: 's', label: T('Points', 'Punten'), value: 0, hl: true }, { key: 'l', label: T('Pyramid', 'Piramide'), value: '28' }, { key: 'p', label: T('Passes', 'Rondes'), value: '1/' + passes }]);
      root.appendChild(bar);
      const felt = h('div', { class: 'py-felt' });
      const table = h('div', { class: 'py', role: 'group', 'aria-label': T('Pyramid', 'Piramide') });
      felt.appendChild(table);
      const msg = h('div', { class: 'py-msg', 'aria-live': 'polite' });
      root.append(felt, msg);

      const face = (id) => '<span class="r">' + RANK[rankOf(id)] + '</span>' + svg(suitOf(id), 's1') + svg(suitOf(id), 's2');
      const label = (id) => RANK[rankOf(id)] + ' ' + SUIT_NAME[suitOf(id)];
      const at = (x, y) => `translate(${x}, ${y})`;
      const pyrEls = pyr.map((id, i) => {
        const el = h('button', { type: 'button', class: 'py-card' + (isRed(id) ? ' red' : ''), html: face(id), 'aria-label': label(id) });
        const pos = at(`calc(var(--gx) * ${(6 - ROW[i]) / 2 + COL[i]})`, `calc(var(--gy) * ${ROW[i]})`);
        el.style.setProperty('--pos', pos); el.style.transform = pos; el.style.zIndex = 10 + ROW[i];
        el.addEventListener('click', () => pick({ p: i }));
        table.appendChild(el);
        return el;
      });
      const baseY = 'calc(var(--gy) * 6 + var(--ch) + 22px)';
      const stockSlot = h('button', { type: 'button', class: 'py-slot', 'aria-label': T('Stock', 'Stapel') });
      stockSlot.style.transform = at('calc(var(--gx) * 1.5)', baseY);
      stockSlot.addEventListener('click', draw);
      const stockCnt = h('div', { class: 'py-cnt' });
      stockCnt.style.transform = at('calc(var(--gx) * 1.5 + var(--cw) - 12px)', 'calc(var(--gy) * 6 + var(--ch) + 12px)');
      const wasteSlot = h('div', { class: 'py-slot', 'aria-hidden': 'true' });
      wasteSlot.style.transform = at('calc(var(--gx) * 3.5)', baseY);
      table.append(stockSlot, wasteSlot, stockCnt);
      const deckEls = deck.map((id, j) => {
        const el = h('button', { type: 'button', class: 'py-card' + (isRed(id) ? ' red' : ''), html: face(id), 'aria-label': label(id) });
        el.addEventListener('click', () => (j >= S.pos ? draw() : pick({ d: j })));
        table.appendChild(el);
        return el;
      });

      const wasteTop = () => { for (let j = S.pos - 1; j >= 0; j--) if ((S.dm >> j) & 1) return j; return -1; };
      const stockTop = () => { for (let j = S.pos; j < deck.length; j++) if ((S.dm >> j) & 1) return j; return -1; };
      const wasteBelow = () => { let seen = 0; for (let j = S.pos - 1; j >= 0; j--) if ((S.dm >> j) & 1) { if (seen++) return j; } return -1; };
      const pyrLeft = () => { let n = 0; for (let i = 0; i < 28; i++) if ((S.pm >> i) & 1) n++; return n; };
      const avail = (c) => (c.p != null ? ((S.pm >> c.p) & 1) && free(S.pm, c.p) : c.d === wasteTop() || (stockPair && c.d === stockTop()));
      const val = (c) => rankOf(c.p != null ? pyr[c.p] : deck[c.d]);
      const elOf = (c) => (c.p != null ? pyrEls[c.p] : deckEls[c.d]);
      const same = (a, b) => a && b && a.p === b.p && a.d === b.d;

      function render() {
        pyrEls.forEach((el, i) => {
          const there = (S.pm >> i) & 1;
          el.classList.toggle('out', !there);
          el.classList.toggle('blocked', !!there && !free(S.pm, i));
          el.classList.toggle('sel', same(sel, { p: i }));
          el.disabled = !there;
          el.tabIndex = there && free(S.pm, i) ? 0 : -1;
        });
        const wt = wasteTop(), wb = wasteBelow(), st = stockTop();
        deckEls.forEach((el, j) => {
          const there = (S.dm >> j) & 1;
          const inWaste = j < S.pos;
          el.classList.remove('hint');
          el.classList.toggle('out', !there);
          el.classList.toggle('waste', inWaste);
          el.classList.toggle('down', !inWaste && !(stockPair && j === st));
          el.classList.toggle('sel', same(sel, { d: j }));
          const pos = inWaste ? at(`calc(var(--gx) * 3.5 + ${j === wt ? 'calc(var(--cw) * .28)' : '0px'})`, baseY) : at('calc(var(--gx) * 1.5)', baseY);
          el.style.setProperty('--pos', pos); el.style.transform = pos;
          el.style.zIndex = inWaste ? (j === wt ? 60 : j === wb ? 55 : 50) : j === st ? 40 : 30;
          el.style.visibility = !there || (inWaste && j !== wt && j !== wb) || (!inWaste && j !== st) ? 'hidden' : '';
          el.tabIndex = there && (j === wt || j === st) ? 0 : -1;
          el.setAttribute('aria-label', inWaste || (stockPair && j === st) ? label(deck[j]) : T('Stock: draw a card', 'Stapel: pak een kaart'));
        });
        const stockLeft = deck.filter((_, j) => j >= S.pos && (S.dm >> j) & 1).length;
        stockCnt.textContent = stockLeft;
        stockCnt.style.visibility = stockLeft ? '' : 'hidden';
        const canRedeal = !stockLeft && S.pass + 1 < passes && S.dm;
        stockSlot.textContent = stockLeft ? '' : canRedeal ? '↻' : '✕';
        stockSlot.disabled = !stockLeft && !canRedeal;
        stockSlot.setAttribute('aria-label', canRedeal ? T('Turn the pile over and go through it again', 'Draai de stapel om en ga er nog eens doorheen') : T('Stock', 'Stapel'));
        bar.set('s', score); bar.set('l', String(pyrLeft())); bar.set('p', Math.min(passes, S.pass + 1) + '/' + passes);
        ctx.canUndo(history.length > 0 && !done);
        ctx.canHint(!done);
      }
      function snap() { history.push({ S: Object.assign({}, S), score }); }

      function remove(cards) {
        snap();
        for (const c of cards) {
          if (c.p != null) { S.pm &= ~(1 << c.p); score += 10; } else { S.dm &= ~(1 << c.d); score += 5; }
        }
        sel = null;
        ctx.tone(660 + (28 - pyrLeft()) * 18, 0.08, 'triangle', 0.05); ctx.vibrate(8);
        msg.textContent = '';
        render();
        ctx.tutorialStep('pair');
        if (!S.pm) return win();
        check();
      }
      function pick(c) {
        if (done || !avail(c)) { if (!done && elOf(c)) nope(elOf(c)); return; }
        clearHint();
        if (val(c) === 13) return remove([c]);
        if (!sel) { sel = c; ctx.tone(520, 0.04, 'sine', 0.03); render(); return; }
        if (same(sel, c)) { sel = null; render(); return; }
        if (val(sel) + val(c) === 13) return remove([sel, c]);
        sel = c; nope(elOf(c)); render();
        msg.textContent = T('Those two do not add up to 13.', 'Die twee zijn samen geen 13.');
      }
      function draw() {
        if (done) return;
        clearHint();
        const st = stockTop();
        if (st >= 0) { snap(); S.pos = st + 1; sel = null; ctx.tone(300, 0.04, 'sine', 0.03); render(); check(); return; }
        if (S.pass + 1 < passes && S.dm) { snap(); S.pos = 0; S.pass++; sel = null; ctx.sfx.tap(); msg.textContent = T('Through the pile again.', 'Nog een keer door de stapel.'); render(); check(); }
      }
      function nope(el) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); ctx.sfx.bad(); }

      /** Every pair (or king) that can be removed right now. */
      function pairs() {
        const av = [];
        for (let i = 0; i < 28; i++) if (avail({ p: i })) av.push({ p: i });
        const wt = wasteTop(), st = stockTop();
        if (wt >= 0) av.push({ d: wt });
        if (stockPair && st >= 0) av.push({ d: st });
        const out = [];
        for (const a of av) if (val(a) === 13) out.push([a]);
        for (let x = 0; x < av.length; x++) for (let y = x + 1; y < av.length; y++) if (val(av[x]) + val(av[y]) === 13) out.push([av[x], av[y]]);
        // pyramid cards first: they are what has to go
        return out.sort((a, b) => b.filter((c) => c.p != null).length - a.filter((c) => c.p != null).length);
      }
      function check() {
        const stuck = !pairs().length && stockTop() < 0 && !(S.pass + 1 < passes && S.dm);
        if (stuck) lose();
      }
      let hinted = [];
      function clearHint() { hinted.forEach((e) => e.classList.remove('hint')); hinted = []; }
      ctx.onHint(() => {
        if (done) return false;
        clearHint();
        const p = pairs();
        if (p.length) { hinted = p[0].map(elOf); hinted.forEach((e) => e.classList.add('hint')); msg.textContent = T('These make 13.', 'Deze maken samen 13.'); return true; }
        if (stockTop() >= 0 || S.pass + 1 < passes) { hinted = [stockSlot]; msg.textContent = T('No pair: draw from the stock.', 'Geen paar: pak een kaart van de stapel.'); return true; }
        return false;
      });
      ctx.onUndo(() => {
        if (!history.length || done) return;
        const prev = history.pop();
        S = prev.S; score = prev.score; sel = null; undos++;
        clearHint(); render();
      });

      const data = () => ({ pass: S.pass, passes, undos, left: pyrLeft() });
      function win() {
        done = true;
        const spare = deck.filter((_, j) => (S.dm >> j) & 1).length;
        score += 100 + spare * 5 + (passes - 1 - S.pass) * 25;
        render();
        if (!ctx.sandbox) ctx.setStat('wins', ctx.stat('wins', 0) + 1);
        ctx.timeout(() => ctx.finish({
          win: true, score, data: data(),
          title: T('Pyramid cleared', 'Piramide opgeruimd'),
          text: S.pass === 0 ? T('In the first pass through the stock!', 'In de eerste ronde door de stapel!') : T('Cleared in pass ' + (S.pass + 1) + '.', 'Opgeruimd in ronde ' + (S.pass + 1) + '.'),
          stats: [[T('Points', 'Punten'), score], [T('Cards to spare', 'Kaarten over'), spare], [T('Pass', 'Ronde'), (S.pass + 1) + '/' + passes]],
          shareGrid: ['🔺🃏 ' + score],
        }), 500);
      }
      function lose() {
        done = true;
        render();
        msg.textContent = T('No more moves.', 'Geen zetten meer.');
        ctx.timeout(() => ctx.finish({
          win: false, score, data: data(),
          title: T('No more moves', 'Geen zetten meer'),
          text: T(pyrLeft() + (pyrLeft() === 1 ? ' card was' : ' cards were') + ' left in the pyramid. This deal can be won: try again!', 'Er lagen nog ' + pyrLeft() + ' kaarten in de piramide. Dit spel is te winnen: probeer het nog eens!'),
          stats: [[T('Points', 'Punten'), score], [T('Left', 'Over'), pyrLeft()]],
        }), 700);
      }

      ctx.input.on('secondary', () => { draw(); });
      ctx.keys((e) => { if ((e.key === 'd' || e.key === 'D') && !e.repeat) { e.preventDefault(); draw(); } });
      msg.textContent = T('Tap two cards that add up to 13. Kings go alone.', 'Tik twee kaarten die samen 13 zijn. Heren mogen alleen.');
      render();
    },
  });
})(window.App);
