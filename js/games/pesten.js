/* Pesten: het Nederlandse kaartspel voor 2 tot 4 spelers.
   Kaarten zijn strings: rang + kleur ('10h', 'Bs', 'Ar') of een joker ('X1', 'X2').
   Kleuren: h harten, r ruiten, s schoppen, k klaveren. Rangen: 2-10, B(oer), V(rouw), H(eer), A(as).
   Zetten: { card }, { card, suit } (boer), { draw: true }, { pass: true } (na pakken).
   Alles wat toevallig is (schudden bij een lege stapel) loopt via state.seed, zodat apply puur blijft. */
(function () {
  const SUITS = ['h', 'r', 's', 'k'];
  const SUIT_SYM = { h: '♥', r: '♦', s: '♠', k: '♣' };
  const SUIT_NAME = { h: 'harten', r: 'ruiten', s: 'schoppen', k: 'klaveren' };
  const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'V', 'H', 'A'];
  const RANK_NAME = { B: 'boer', V: 'vrouw', H: 'heer', A: 'aas' };
  const isJoker = (c) => c[0] === 'X';
  const rank = (c) => (isJoker(c) ? 'X' : c.slice(0, -1));
  const suit = (c) => (isJoker(c) ? null : c.slice(-1));
  const red = (c) => suit(c) === 'h' || suit(c) === 'r';
  const SPECIAL = new Set(['2', '7', '8', 'B', 'A', 'X']);
  const cardName = (c) => (isJoker(c) ? 'joker' : SUIT_NAME[suit(c)] + ' ' + (RANK_NAME[rank(c)] || rank(c)));
  const cardShort = (c) => (isJoker(c) ? 'joker' : SUIT_SYM[suit(c)] + rank(c));

  /* deterministische rng in de state (mulberry32) */
  function srng(seed) {
    let s = seed >>> 0;
    const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return { next, get seed() { return s; } };
  }

  const top = (s) => s.discard[s.discard.length - 1];
  const nextSeat = (s, from, steps = 1) => { let t = from; for (let i = 0; i < steps; i++) t = (t + s.dir + s.n) % s.n; return t; };

  function canPlay(s, c) {
    if (s.pending > 0) return rank(c) === '2' || isJoker(c);
    if (isJoker(c) || rank(c) === 'B') return true;
    if (s.free) return true;
    const t = top(s);
    if (s.suit) return suit(c) === s.suit;
    return suit(c) === suit(t) || rank(c) === rank(t);
  }

  function clone(s) {
    return { n: s.n, hands: s.hands.map((h) => h.slice()), stock: s.stock.slice(), discard: s.discard.slice(), turn: s.turn, dir: s.dir, pending: s.pending, suit: s.suit, free: s.free, drawn: s.drawn, seed: s.seed, dry: s.dry, log: s.log };
  }
  /** Pak k kaarten voor speler p; is de stapel op, dan wordt de aflegstapel (behalve de bovenste) geschud. */
  function take(s, p, k) {
    const got = [];
    for (let i = 0; i < k; i++) {
      if (!s.stock.length) {
        const keep = s.discard.pop();
        const pile = s.discard;
        const r = srng(s.seed);
        for (let j = pile.length - 1; j > 0; j--) { const x = Math.floor(r.next() * (j + 1)); [pile[j], pile[x]] = [pile[x], pile[j]]; }
        s.seed = r.seed;
        s.stock = pile;
        s.discard = [keep];
        if (!s.stock.length) break;
      }
      const c = s.stock.pop();
      s.hands[p].push(c);
      got.push(c);
    }
    return got;
  }

  const rules = {
    setup(rng, options, n) {
      n = Math.max(2, Math.min(4, n || 2));
      const deck = [];
      for (const su of SUITS) for (const r of RANKS) deck.push(r + su);
      deck.push('X1', 'X2');
      rng.shuffle(deck);
      const hands = Array.from({ length: n }, () => []);
      for (let k = 0; k < 7; k++) for (let p = 0; p < n; p++) hands[p].push(deck.pop());
      // de beginkaart is nooit een pestkaart: leg die onderop
      let start = deck.pop(), guard = 0;
      while (SPECIAL.has(rank(start)) && guard++ < 60) { deck.unshift(start); start = deck.pop(); }
      return { n, hands, stock: deck, discard: [start], turn: 0, dir: 1, pending: 0, suit: null, free: false, drawn: null, seed: (rng.int(2147483647) + 1) >>> 0, dry: 0, log: null };
    },
    moves(s) {
      if (rules.result(s)) return [];
      const hand = s.hands[s.turn], out = [];
      const add = (c) => { if (rank(c) === 'B' && s.pending === 0) SUITS.forEach((su) => out.push({ card: c, suit: su })); else out.push({ card: c }); };
      if (s.drawn) {
        if (canPlay(s, s.drawn)) add(s.drawn);
        out.push({ pass: true });
        return out;
      }
      const seen = new Set();
      for (const c of hand) if (!seen.has(c) && canPlay(s, c)) { seen.add(c); add(c); }
      out.push({ draw: true });
      return out;
    },
    apply(s0, m) {
      const s = clone(s0), p = s.turn;
      if (m.pass) { s.drawn = null; s.turn = nextSeat(s, p); s.log = { p, a: 'pass' }; return s; }
      if (m.draw) {
        if (s.pending > 0) {
          const got = take(s, p, s.pending);
          s.log = { p, a: 'penalty', n: got.length };
          s.free = isJoker(top(s));
          s.pending = 0;
          s.turn = nextSeat(s, p);
          s.dry = got.length ? 0 : s.dry + 1;
          return s;
        }
        const got = take(s, p, 1);
        s.log = { p, a: 'draw', n: got.length };
        s.dry = got.length ? 0 : s.dry + 1;
        if (got.length && canPlay(s, got[0])) s.drawn = got[0];
        else s.turn = nextSeat(s, p);
        return s;
      }
      const c = m.card, hand = s.hands[p];
      hand.splice(hand.indexOf(c), 1);
      s.discard.push(c);
      s.suit = null; s.free = false; s.drawn = null; s.dry = 0;
      const log = { p, a: 'play', card: c };
      const r = rank(c);
      if (r === '2') { s.pending += 2; s.turn = nextSeat(s, p); log.to = s.turn; log.n = s.pending; }
      else if (r === 'X') { s.pending += 5; s.turn = nextSeat(s, p); log.to = s.turn; log.n = s.pending; }
      else if (r === '7') { s.turn = p; log.again = true; }
      else if (r === '8') { log.skip = nextSeat(s, p); s.turn = nextSeat(s, p, 2); }
      else if (r === 'B') { s.suit = m.suit; log.suit = m.suit; s.turn = nextSeat(s, p); }
      else if (r === 'A') { s.dir = -s.dir; log.rev = true; if (s.n === 2) { s.turn = p; log.again = true; } else s.turn = nextSeat(s, p); }
      else s.turn = nextSeat(s, p);
      s.log = log;
      return s;
    },
    result(s) {
      const w = s.hands.findIndex((h) => h.length === 0);
      if (w >= 0) return { winner: w };
      // vastgelopen (geen kaarten meer te pakken en niemand kan): wie de minste kaarten heeft wint
      if (s.dry >= s.n * 2) {
        const min = Math.min(...s.hands.map((h) => h.length)), who = s.hands.map((h, i) => (h.length === min ? i : -1)).filter((i) => i >= 0);
        return { winner: who.length === 1 ? who[0] : -1 };
      }
      return null;
    },
    score: (s, i) => s.hands[i].length,
    ai(s, level, rng) {
      const ms = rules.moves(s);
      if (!ms.length) return null;
      const plays = ms.filter((m) => m.card);
      const hand = s.hands[s.turn];
      const bestSuit = (without) => {
        const cnt = { h: 0, r: 0, s: 0, k: 0 };
        hand.forEach((c) => { if (c !== without && !isJoker(c) && rank(c) !== 'B') cnt[suit(c)]++; });
        return SUITS.slice().sort((a, b) => cnt[b] - cnt[a] || SUITS.indexOf(a) - SUITS.indexOf(b))[0];
      };
      const pickJack = (c) => ms.find((m) => m.card === c && m.suit === bestSuit(c));
      if (!plays.length) return ms[ms.length - 1];
      if (level === 0) {
        if (rng.chance(0.12)) return ms[ms.length - 1];
        const m = rng.pick(plays);
        return m.suit ? (rng.chance(0.5) ? pickJack(m.card) : m) : m;
      }
      const nxt = s.hands[nextSeat(s, s.turn)].length;
      const danger = nxt <= 2;
      let best = null, bv = -Infinity;
      for (const m of plays) {
        if (m.suit && m.suit !== bestSuit(m.card)) continue;
        const c = m.card, r = rank(c);
        let v = 0;
        const rest = hand.filter((x) => x !== c);
        if (s.pending > 0) v += r === '2' ? 6 : 3; // liever een 2 dan je joker
        if (r === 'X') v += danger ? 9 : level === 2 && rest.length > 2 ? -4 : 1;
        if (r === '2') v += danger ? 6 : 2;
        if (r === '8') v += danger ? 5 : 1.5;
        if (r === 'B') v += rest.length <= 1 ? 4 : -5;
        if (r === '7' || (r === 'A' && s.n === 2)) v += rest.some((x) => x !== c && (suit(x) === suit(c) || rank(x) === r || isJoker(x) || rank(x) === 'B')) ? 4 : -1;
        if (r === 'A' && s.n > 2) v += danger ? 3 : 0.5;
        // kleur waar je er veel van hebt: dan kun je straks weer
        if (!isJoker(c)) v += rest.filter((x) => suit(x) === suit(c)).length * 0.8;
        v += RANKS.indexOf(r) * 0.05;
        if (level === 1) v += rng.next() * 3;
        else v += rng.next() * 0.3;
        if (v > bv) { bv = v; best = m; }
      }
      if (!best) best = plays[0];
      if (s.drawn && level === 1 && rng.chance(0.15)) return ms[ms.length - 1];
      return best;
    },
  };

  App.registerBoardGame({
    undo: false,
    id: 'pesten', name: 'Pesten', cat: 'Kaart',
    desc: 'Het klassieke kaartspel: wie is als eerste door zijn kaarten heen?',
    tags: 'kaarten pestkaarten uno eenentwintigen',
    icon: '<rect x="3.5" y="5" width="10" height="14" rx="1.8" transform="rotate(-10 8.5 12)"/><rect x="10" y="4.5" width="10" height="14" rx="1.8" transform="rotate(8 15 11.5)"/><path d="M15.2 9.3c-.6-.8-2-.4-1.7.7.2.8 1.7 1.8 1.7 1.8s1.5-1 1.7-1.8c.3-1.1-1.1-1.5-1.7-.7z"/>',
    help: '<p>Iedereen krijgt 7 kaarten. Om de beurt leg je een kaart op de stapel met dezelfde <b>kleur</b> of dezelfde <b>waarde</b>. Kun of wil je niet, dan pak je een kaart; past die, dan mag je hem meteen opleggen. Wie als eerste geen kaarten meer heeft, wint.</p>'
      + '<p><b>Pestkaarten</b><br>2: de volgende pakt 2 kaarten.<br>Joker: de volgende pakt 5 kaarten, en daarna mag alles.<br>Een 2 of joker kun je doorgeven met een eigen 2 of joker; de straf telt dan op.<br>7: je bent nog een keer.<br>8: de volgende slaat een beurt over.<br>Boer: mag altijd, en je kiest de kleur.<br>Aas: de speelrichting draait om (met z\'n tweeën ben je nog een keer).</p>'
      + '<p>Samen op één toestel geef je het toestel na je beurt door, zodat niemand elkaars kaarten ziet.</p>',
    players: { min: 2, max: 4 },
    rules,
    css: `
    .pe { width: 100%; max-width: 760px; display: flex; flex-direction: column; align-items: center; gap: 14px; position: relative; }
    .pe-table { max-width: 560px; display: flex; align-items: center; justify-content: center; gap: 22px; padding: 18px 16px; width: 100%; border-radius: 20px; background: var(--surface); border: 1px solid var(--line); box-shadow: var(--shadow-sm); }
    .pe-pile { position: relative; width: 72px; height: 104px; flex: none; }
    .pe-pile > .pe-card { position: absolute; inset: 0; }
    .pe-stock { border: 0; padding: 0; background: none; cursor: default; display: flex; flex-direction: column; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); }
    .pe-stock.can { cursor: pointer; }
    .pe-stock.can .pe-pile { animation: pe-nudge 1.8s ease-in-out infinite; }
    .pe-stock small { font-variant-numeric: tabular-nums; }
    .pe-status:empty { display: none; }
    .pe-status { display: flex; flex-direction: column; gap: 6px; min-width: 92px; }
    .pe-chip { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px; border-radius: 99px; background: var(--surface-2); border: 1px solid var(--line); font-size: 12.5px; font-weight: 600; color: var(--ink-2); white-space: nowrap; animation: pop .25s var(--ease); }
    .pe-chip.bad { background: var(--bad-soft); border-color: transparent; color: var(--bad); }
    .pe-chip .sy { font-size: 15px; line-height: 1; }
    .pe-chip .sy.red { color: #D33A3A; }
    .pe-card { width: 72px; height: 104px; border-radius: 9px; background: var(--surface); border: 1px solid var(--line-2); box-shadow: 0 1px 2px rgba(0,0,0,.06), 0 4px 10px -6px rgba(0,0,0,.25); color: var(--ink); position: relative; user-select: none; flex: none; font-family: var(--font); }
    .pe-card.red { color: #D33A3A; }
    .pe-card .tl, .pe-card .br { position: absolute; display: flex; flex-direction: column; align-items: center; line-height: 1; font-weight: 700; font-size: 15px; letter-spacing: -.04em; }
    .pe-card .tl { top: 6px; left: 6px; } .pe-card .br { bottom: 6px; right: 6px; transform: rotate(180deg); }
    .pe-card .tl i, .pe-card .br i { font-style: normal; font-size: 13px; margin-top: 2px; }
    .pe-card .pip { position: absolute; inset: 0; display: grid; place-items: center; font-size: 34px; line-height: 1; }
    .pe-card.face .pip { font-size: 26px; font-weight: 700; letter-spacing: -.04em; }
    .pe-card.face .pip span { display: grid; place-items: center; width: 40px; height: 54px; border-radius: 6px; border: 1.5px solid currentColor; opacity: .9; }
    .pe-card.joker .pip { font-size: 13px; font-weight: 700; letter-spacing: .14em; writing-mode: vertical-rl; text-transform: uppercase; color: var(--accent); }
    .pe-card.joker .tl, .pe-card.joker .br { color: var(--accent); }
    .pe-card.back { background: var(--accent); border-color: transparent; background-image: repeating-linear-gradient(45deg, rgba(255,255,255,.14) 0 4px, transparent 4px 9px); box-shadow: inset 0 0 0 4px var(--accent), inset 0 0 0 5px rgba(255,255,255,.4), 0 1px 2px rgba(0,0,0,.08); }
    .pe-discard .pe-card { transform: rotate(var(--rot)); }
    .pe-discard .pe-card.in { animation: pe-in .38s var(--ease); }
    .pe-hand { display: flex; justify-content: center; width: 100%; padding: 14px 8px 4px; min-height: 126px; }
    .pe-slot { flex: 0 1 76px; min-width: 0; display: flex; }
    .pe-slot:last-child { flex: none; }
    .pe-hand .pe-card { cursor: default; transition: transform .18s var(--ease), box-shadow .18s, opacity .18s; }
    .pe-hand .pe-card.ok { cursor: pointer; transform: translateY(-10px); box-shadow: 0 0 0 2px var(--c, var(--accent)), 0 8px 18px -8px rgba(0,0,0,.35); }
    .pe-hand .pe-card.ok:hover { transform: translateY(-16px); }
    .pe-hand.mine .pe-card:not(.ok)::after { content: ""; position: absolute; inset: -1px; border-radius: inherit; background: color-mix(in srgb, var(--bg) 42%, transparent); pointer-events: none; }
    .pe-hand .pe-card.new { animation: pe-deal .4s var(--ease) both; }
    .pe-hand.backs .pe-slot { flex-basis: 26px; }
    .pe-actions { display: flex; gap: 8px; justify-content: center; min-height: 34px; }
    .pe-note { font-size: 14px; color: var(--muted); text-align: center; min-height: 20px; max-width: 520px; }
    .pe-note b { color: var(--ink); }
    .pe-suits { position: absolute; inset: 0; display: grid; place-items: center; background: color-mix(in srgb, var(--bg) 70%, transparent); backdrop-filter: blur(3px); border-radius: 20px; z-index: 5; animation: fade .15s; }
    .pe-suits > div { background: var(--surface); border: 1px solid var(--line); border-radius: 18px; box-shadow: var(--shadow-lg); padding: 18px; display: flex; flex-direction: column; gap: 12px; align-items: center; animation: sheet .25s var(--ease); }
    .pe-suits b { font-size: 15px; }
    .pe-suits .row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .pe-suits .row button { width: 64px; height: 72px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface); cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; font-size: 28px; line-height: 1; color: var(--ink); transition: border-color .15s, transform .1s; }
    .pe-suits .row button small { font-size: 11px; color: var(--muted); }
    .pe-suits .row button.red { color: #D33A3A; }
    .pe-suits .row button:hover { border-color: var(--ink); }
    .pe-suits .row button:active { transform: scale(.95); }
    .pe-cover { width: 100%; max-width: 420px; padding: 22px; border-radius: 18px; border: 1px dashed var(--line-2); display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; animation: fade .25s; }
    .pe-cover .av { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; font-size: 26px; background: color-mix(in srgb, var(--pc) 18%, var(--surface-2)); box-shadow: 0 0 0 3px var(--pc); }
    .pe-cover h3 { margin: 4px 0 0; font-size: 18px; letter-spacing: -.02em; }
    .pe-cover p { margin: 0; color: var(--muted); font-size: 13.5px; }
    .tb-players:has(+ .board-stage .pe) .tb-player b { display: block; }
    @media (max-width: 520px) {
      .tb-players:has(+ .board-stage .pe):has(> :nth-child(4)) { display: grid; grid-template-columns: 1fr 1fr; }
      .tb-players:has(+ .board-stage .pe):has(> :nth-child(3)) .tb-player { padding: 8px 10px; gap: 7px; }
    }
    @keyframes pe-in { from { transform: translateY(40px) rotate(0) scale(.9); opacity: 0; } to { transform: rotate(var(--rot)); opacity: 1; } }
    @keyframes pe-deal { from { transform: translateY(-30px) scale(.9); opacity: 0; } }
    @keyframes pe-nudge { 0%, 100% { transform: none; } 50% { transform: translateY(-3px); } }
    @media (max-width: 420px) {
      .pe-table { gap: 14px; padding: 14px 10px; }
      .pe-card, .pe-pile { width: 62px; height: 90px; }
      .pe-slot { flex-basis: 66px; }
      .pe-card .pip { font-size: 28px; }
      .pe-card.face .pip span { width: 34px; height: 46px; }
      .pe-status { min-width: 0; }
    }
    `,
    view: {
      mount(el, api) {
        const { h, toast } = api.ctx;
        const wrap = h('div', { class: 'pe' });
        const stockBtn = h('button', { class: 'pe-stock', 'aria-label': 'Pak een kaart', onclick: () => doMove({ draw: true }) });
        const discardEl = h('div', { class: 'pe-pile pe-discard', 'aria-label': 'Aflegstapel' });
        const status = h('div', { class: 'pe-status' });
        const table = h('div', { class: 'pe-table' }, stockBtn, discardEl, status);
        const note = h('div', { class: 'pe-note', 'aria-live': 'polite' });
        const handEl = h('div', { class: 'pe-hand' });
        const actions = h('div', { class: 'pe-actions' });
        wrap.append(table, note, handEl, actions);
        el.appendChild(wrap);

        let viewer = null, coverFor = null, coverTimer = null, prevS = null, lastInfo = null, shownHand = null, shownSeat = null;
        const rot = (c, i) => { let x = 0; for (const ch of c) x = (x * 31 + ch.charCodeAt(0)) % 997; return ((x % 13) - 6) * 1.1 + (i % 2 ? 2 : -2) + 'deg'; };

        function cardEl(c) {
          if (isJoker(c)) return h('div', { class: 'pe-card joker', 'aria-label': 'Joker' }, h('span', { class: 'tl' }, '★'), h('span', { class: 'pip' }, 'Joker'), h('span', { class: 'br' }, '★'));
          const r = rank(c), sy = SUIT_SYM[suit(c)], face = 'BVH'.includes(r);
          return h('div', { class: 'pe-card' + (red(c) ? ' red' : '') + (face ? ' face' : ''), 'aria-label': cardName(c) },
            h('span', { class: 'tl' }, r, h('i', null, sy)),
            h('span', { class: 'pip' }, face ? h('span', null, r) : sy),
            h('span', { class: 'br' }, r, h('i', null, sy)));
        }
        const back = () => h('div', { class: 'pe-card back' });
        const order = (c) => (isJoker(c) ? 100 : SUITS.indexOf(suit(c)) * 20 + RANKS.indexOf(rank(c)));
        const seatFixed = (info) => {
          if (info.localSeat != null) return info.localSeat;
          const humans = info.players.map((p, i) => (p.ai ? -1 : i)).filter((i) => i >= 0);
          return humans.length === 1 ? humans[0] : null;
        };
        const name = (i) => lastInfo.players[i].name;

        function doMove(m) {
          const want = JSON.stringify(m);
          const legal = api.legal().find((x) => JSON.stringify(x) === want);
          if (!legal || !canAct()) return;
          api.move(legal);
        }
        let canActNow = false;
        const canAct = () => canActNow && api.myTurn();

        function pickSuit(c) {
          const box = h('div', { class: 'pe-suits', onclick: (e) => { if (e.target === box) box.remove(); } },
            h('div', null, h('b', null, 'Welke kleur wordt het?'),
              h('div', { class: 'row' }, SUITS.map((su) => h('button', { class: su === 'h' || su === 'r' ? 'red' : '', 'aria-label': SUIT_NAME[su], onclick: () => { box.remove(); doMove({ card: c, suit: su }); } }, SUIT_SYM[su], h('small', null, SUIT_NAME[su])))),
              h('button', { class: 'btn sm ghost', onclick: () => box.remove() }, 'Annuleren')));
          wrap.appendChild(box);
        }

        function describe(s) {
          const L = s.log;
          if (!L) return '';
          const who = name(L.p);
          if (L.a === 'pass') return who + ' past.';
          if (L.a === 'penalty') return who + ' pakt ' + L.n + (L.n === 1 ? ' kaart.' : ' kaarten.');
          if (L.a === 'draw') return L.n ? who + ' pakt een kaart.' : 'De stapel is op.';
          let t = who + ' legt ' + cardShort(L.card) + ' op';
          if (L.to != null) t += '. ' + name(L.to) + ' moet ' + L.n + ' pakken of doorgeven';
          else if (L.suit) t += ' en kiest ' + SUIT_NAME[L.suit];
          else if (L.skip != null) t += '. ' + name(L.skip) + ' slaat een beurt over';
          else if (L.rev && !L.again) t += ' en draait de richting om';
          if (L.again) t += ' en is nog een keer';
          return t + '.';
        }

        function cover(s, info) {
          const p = info.players[s.turn];
          handEl.className = 'pe-hand';
          handEl.replaceChildren(h('div', { class: 'pe-cover', style: { '--pc': p.color } },
            h('div', { class: 'av' }, p.avatar || p.name.charAt(0)),
            h('h3', null, 'Geef het toestel aan ' + p.name),
            h('p', null, 'Alleen ' + p.name + ' mag nu kijken.'),
            h('button', { class: 'btn primary', onclick: () => { viewer = s.turn; coverFor = null; shownHand = null; draw(); } }, 'Toon mijn kaarten')));
          actions.replaceChildren();
          shownSeat = null;
        }

        function draw() {
          const s = api.state, info = lastInfo;
          if (!info) return;
          const over = !!info.result;
          wrap.querySelectorAll('.pe-suits').forEach((x) => x.remove());
          // tafel
          stockBtn.replaceChildren(h('div', { class: 'pe-pile' }, s.stock.length ? back() : h('div', { class: 'pe-card', style: { opacity: .3, borderStyle: 'dashed', boxShadow: 'none', background: 'transparent' } })), h('small', null, s.stock.length + ' over'));
          const shown = s.discard.slice(-3);
          const topChanged = !prevS || top(prevS) !== top(s) || prevS.discard.length !== s.discard.length;
          discardEl.replaceChildren(...shown.map((c, i) => { const e = cardEl(c); e.style.setProperty('--rot', rot(c, s.discard.length - shown.length + i)); if (i === shown.length - 1 && topChanged && prevS && s.log && s.log.a === 'play') e.classList.add('in'); return e; }));
          const chips = [];
          if (s.pending) chips.push(h('span', { class: 'pe-chip bad' }, 'Pakken: ' + s.pending));
          if (s.suit) chips.push(h('span', { class: 'pe-chip' }, 'Kleur ', h('span', { class: 'sy' + (s.suit === 'h' || s.suit === 'r' ? ' red' : '') }, SUIT_SYM[s.suit])));
          if (s.free && !s.pending) chips.push(h('span', { class: 'pe-chip' }, 'Alles mag'));
          if (s.n > 2) chips.push(h('span', { class: 'pe-chip' }, s.dir > 0 ? 'Richting →' : 'Richting ←'));
          s.hands.forEach((hd, i) => { if (hd.length === 1 && !over) chips.push(h('span', { class: 'pe-chip bad' }, info.players[i].name + ': laatste kaart')); });
          status.replaceChildren(...chips);

          // wie mag kijken?
          let seat = seatFixed(info);
          if (seat == null) {
            if (!over && viewer !== s.turn) {
              if (coverFor !== s.turn) {
                clearTimeout(coverTimer);
                coverFor = s.turn;
                coverTimer = viewer == null ? null : setTimeout(() => { coverTimer = null; viewer = null; draw(); }, 1100);
              }
              if (!coverTimer || viewer == null) { canActNow = false; stockBtn.classList.remove('can'); note.textContent = describe(s); return cover(s, info); }
            }
            seat = viewer == null ? s.turn : viewer;
          }
          canActNow = info.myTurn && seat === s.turn && !over;
          const legal = canActNow ? api.legal() : [];
          const playable = new Set(legal.filter((m) => m.card).map((m) => m.card));
          stockBtn.classList.toggle('can', canActNow && !s.drawn);
          stockBtn.disabled = !(canActNow && !s.drawn);

          // hand
          const hand = s.hands[seat].slice().sort((a, b) => order(a) - order(b));
          const fresh = new Set(shownSeat === seat && shownHand ? hand.filter((c) => !shownHand.includes(c)) : []);
          handEl.className = 'pe-hand' + (canActNow ? ' mine' : '');
          handEl.style.setProperty('--c', info.players[seat].color);
          handEl.replaceChildren(...hand.map((c, i) => {
            const e = cardEl(c);
            if (playable.has(c)) { e.classList.add('ok'); e.tabIndex = 0; e.setAttribute('role', 'button'); }
            if (fresh.has(c)) { e.classList.add('new'); e.style.animationDelay = i * 0 + [...fresh].indexOf(c) * 0.08 + 's'; }
            const act = () => { if (!playable.has(c)) return; if (rank(c) === 'B' && !s.pending) pickSuit(c); else doMove({ card: c }); };
            e.onclick = act;
            e.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); act(); } };
            return h('div', { class: 'pe-slot' }, e);
          }));
          shownHand = hand; shownSeat = seat;

          // knoppen en uitleg
          const btns = [];
          if (canActNow) {
            if (s.drawn) btns.push(h('button', { class: 'btn sm', onclick: () => doMove({ pass: true }) }, 'Passen'));
            else btns.push(h('button', { class: 'btn sm', onclick: () => doMove({ draw: true }) }, s.pending ? 'Pak ' + s.pending + ' kaarten' : 'Pak een kaart'));
          }
          actions.replaceChildren(...btns);
          const what = describe(s);
          if (over) note.textContent = what;
          else if (canActNow) {
            let todo = s.drawn ? (playable.size ? 'Leg de gepakte kaart op of pas.' : 'Pas.') : s.pending ? 'Leg een 2 of joker op, of pak ' + s.pending + '.' : playable.size ? 'Jij bent aan zet.' : 'Je kunt niet: pak een kaart.';
            note.replaceChildren(what ? what + ' ' : '', h('b', null, todo));
          } else note.replaceChildren(what ? what + ' ' : '', h('b', null, info.players[s.turn].name), ' is aan zet.');
        }
        api.ctx.cleanup(() => clearTimeout(coverTimer));

        return {
          render(s, info) {
            lastInfo = info;
            if (prevS && s !== prevS && !info.over) {
              s.hands.forEach((hd, i) => { if (hd.length === 1 && prevS.hands[i] && prevS.hands[i].length !== 1) toast(info.players[i].name + ': Laatste kaart!'); });
            }
            draw();
            prevS = s;
          },
        };
      },
    },
  });
})();
