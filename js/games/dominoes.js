/* Dominoes: the traditional draw or block game with a double-six set, for 2 to 4 players, played to a target score.
   Tiles are strings of two digits, low first ('36' is three-six, '00' double blank). The line is a list of oriented
   tiles [left, right]; its open ends are line[0][0] and line[last][1].
   Moves: { tile, end: 'L' | 'R' }, { draw: 1 } (draw game, nothing fits), { pass: 1 } (nothing fits and nothing to
   draw), { next: 1 } (deal the next hand, by the player to move once a hand is over).
   A hand ends when someone plays their last tile, or when nobody can play (blocked: the lowest pip count wins it).
   The winner of a hand scores the pips left in everyone else's hands. Anything random (dealing the next hand) goes
   through state.seed, so apply stays pure and At your pace can replay the moves. */
(function (App) {
  'use strict';
  const T = App.T;

  /* deterministic rng in the state (mulberry32) */
  function srng(seed) {
    let s = seed >>> 0;
    const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return { next, get seed() { return s; } };
  }

  const ALL = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) ALL.push('' + a + b);
  const lo = (t) => +t[0], hi = (t) => +t[1];
  const pips = (t) => lo(t) + hi(t);
  const isDouble = (t) => t[0] === t[1];
  const handPips = (hd) => hd.reduce((a, t) => a + pips(t), 0);
  const tileName = (t) => (isDouble(t) ? T('double ' + lo(t), 'dubbele ' + lo(t)) : lo(t) + '–' + hi(t));

  /* Sandbox values (tune): copied into the state, the rules stay pure */
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  const TUNE = [
    { key: 'err', name: T('Computer mistakes', 'Fouten van de computer'), desc: T('How often the computer plays carelessly. Above 100% even the hard computer slips up.', 'Hoe vaak de computer slordig speelt. Boven 100% vergist zelfs de moeilijke computer zich.'), min: 0, max: 3, step: 0.1, def: 1, restart: true, fmt: pct(1) },
    { key: 'small', name: T('Tiles per player (3 or 4 players)', 'Stenen per speler (3 of 4 spelers)'), desc: T('How many tiles everyone gets in a draw game with 3 or 4 players. Two players always get 7.', 'Hoeveel stenen iedereen krijgt in een koopspel met 3 of 4 spelers. Met z\'n tweeën krijg je er altijd 7.'), min: 3, max: 7, step: 1, def: 5, restart: true },
  ];
  const TD = Object.fromEntries(TUNE.map((t) => [t.key, t.def]));
  const tn = (s, k) => (s && s.tn && s.tn[k] != null ? s.tn[k] : TD[k]);
  const tuneOf = (o) => Object.fromEntries(TUNE.map((t) => [t.key, Number.isFinite(o && o.tune && o.tune[t.key]) ? o.tune[t.key] : t.def]));

  const ends = (s) => (s.line.length ? [s.line[0][0], s.line[s.line.length - 1][1]] : null);
  const nextSeat = (s, p) => (p + 1) % s.n;

  /** Deal a new hand into s (mutates s, which is already a copy). leader: who leads, or -1 for the lead rule. */
  function deal(s, leader) {
    const r = srng(s.seed), tiles = ALL.slice();
    for (let j = tiles.length - 1; j > 0; j--) { const x = Math.floor(r.next() * (j + 1)); [tiles[j], tiles[x]] = [tiles[x], tiles[j]]; }
    s.seed = r.seed;
    const per = s.mode === 'block' || s.n === 2 ? 7 : Math.max(3, Math.min(7, tn(s, 'small')));
    s.hands = Array.from({ length: s.n }, (_, p) => tiles.slice(p * per, p * per + per));
    s.bone = tiles.slice(s.n * per);
    s.line = []; s.passes = 0; s.ph = 'play'; s.hr = null; s.lead = null;
    if (leader >= 0) s.turn = leader;
    else {
      // the highest double leads, with that double; without doubles in play the heaviest tile does
      let best = null, who = 0;
      s.hands.forEach((hd, p) => hd.forEach((t) => {
        const v = (isDouble(t) ? 100 : 0) + pips(t) * 2 + hi(t) / 10;
        if (!best || v > best.v) { best = { t, v }; who = p; }
      }));
      s.turn = who; s.lead = best.t;
    }
    s.log = { a: 'deal', p: s.turn };
  }

  function clone(s) {
    return Object.assign({}, s, { hands: s.hands.map((h) => h.slice()), bone: s.bone.slice(), line: s.line.map((t) => t.slice()), pts: s.pts.slice(),
      st: { go: s.st.go.slice(), blk: s.st.blk.slice(), best: s.st.best.slice() } });
  }

  /** The hand is over: w the seat that went out, or -1 when blocked. */
  function endHand(s, w) {
    const left = s.hands.map(handPips);
    const blocked = w < 0;
    if (blocked) {
      const min = Math.min(...left), low = left.map((v, i) => (v === min ? i : -1)).filter((i) => i >= 0);
      w = low.length === 1 ? low[0] : -1;
    }
    const gain = w >= 0 ? left.reduce((a, v, i) => a + (i === w ? 0 : v), 0) : 0;
    if (w >= 0) {
      s.pts[w] += gain;
      if (blocked) s.st.blk[w]++; else s.st.go[w]++;
      s.st.best[w] = Math.max(s.st.best[w], gain);
    }
    s.hr = { w, gain, blocked, left };
    s.round++;
    s.ph = w >= 0 && (s.pts[w] >= s.target || s.target === 1) ? 'over' : 'hand';
    if (w >= 0) s.turn = w;
  }

  const rules = {
    setup(rng, o, n) {
      n = Math.max(2, Math.min(4, n || 2));
      const mode = o && o.mode === 'block' ? 'block' : 'draw';
      const target = [1, 50, 100, 150].includes(+(o && o.target)) ? +o.target : 100;
      const s = { n, mode, target, pts: Array(n).fill(0), round: 0, seed: (rng.int(2147483647) + 1) >>> 0, turn: 0,
        st: { go: Array(n).fill(0), blk: Array(n).fill(0), best: Array(n).fill(0) }, tn: tuneOf(o) };
      deal(s, -1);
      return s;
    },
    moves(s) {
      if (s.ph === 'over') return [];
      if (s.ph === 'hand') return [{ next: 1 }];
      const hand = s.hands[s.turn], out = [], e = ends(s);
      for (const t of hand) {
        if (s.lead && t !== s.lead) continue;
        if (!e) { out.push({ tile: t, end: 'R' }); continue; }
        const fitL = lo(t) === e[0] || hi(t) === e[0], fitR = lo(t) === e[1] || hi(t) === e[1];
        if (fitL && !(fitR && e[0] === e[1])) out.push({ tile: t, end: 'L' });
        if (fitR) out.push({ tile: t, end: 'R' });
      }
      if (out.length) return out;
      return [s.mode === 'draw' && s.bone.length ? { draw: 1 } : { pass: 1 }];
    },
    apply(s0, m) {
      const s = clone(s0), p = s.turn;
      if (m.next) { deal(s, s.hr && s.hr.w >= 0 ? s.hr.w : -1); return s; }
      if (m.draw) { s.hands[p].push(s.bone.pop()); s.log = { a: 'draw', p }; return s; }
      if (m.pass) {
        s.passes++; s.log = { a: 'pass', p };
        if (s.passes >= s.n) { endHand(s, -1); return s; }
        s.turn = nextSeat(s, p);
        return s;
      }
      const t = m.tile, hand = s.hands[p];
      hand.splice(hand.indexOf(t), 1);
      const e = ends(s);
      let piece;
      if (!e) { piece = [lo(t), hi(t)]; s.line.push(piece); }
      else if (m.end === 'L') { piece = hi(t) === e[0] ? [lo(t), hi(t)] : [hi(t), lo(t)]; s.line.unshift(piece); }
      else { piece = lo(t) === e[1] ? [lo(t), hi(t)] : [hi(t), lo(t)]; s.line.push(piece); }
      s.passes = 0; s.lead = null;
      s.log = { a: 'play', p, t, e: m.end };
      if (!hand.length) { endHand(s, p); return s; }
      s.turn = nextSeat(s, p);
      return s;
    },
    result(s) {
      if (s.ph !== 'over') return null;
      const best = Math.max(...s.pts);
      return { winner: s.pts.indexOf(best) };
    },
    score: (s, i) => s.pts[i],
    ai(s, level, rng) {
      if (level == null) level = cpuLevel;
      const ms = rules.moves(s);
      if (ms.length <= 1) return ms[0] || null;
      const e = tn(s, 'err');
      if (e > 1 && rng.chance(Math.min(0.9, (e - 1) / 4))) return rng.pick(ms);
      if (level === 0) return rng.chance(Math.min(1, 0.5 * e)) ? rng.pick(ms) : heaviest(ms, rng);
      const hand = s.hands[s.turn];
      // what nobody else can hold any more: on the line or in this hand
      const seen = new Set(hand);
      s.line.forEach(([a, b]) => seen.add('' + Math.min(a, b) + Math.max(a, b)));
      const unseen = (v) => ALL.filter((t) => !seen.has(t) && (lo(t) === v || hi(t) === v)).length;
      const nextLeft = s.hands[nextSeat(s, s.turn)].length;
      let best = null, bv = -Infinity;
      for (const m of ms) {
        const t = m.tile, rest = hand.filter((x) => x !== t);
        const after = rules.apply(s, m), ne = ends(after);
        let v = pips(t) * (level === 2 ? 1 : 0.8) + (isDouble(t) ? 3 : 0);
        if (level === 2) {
          // keep tiles that still fit the line, and close the ends others need
          v += rest.filter((x) => ne.includes(lo(x)) || ne.includes(hi(x))).length * 2;
          for (const end of new Set(ne)) if (unseen(end) === 0) v += nextLeft <= 2 ? 6 : 3;
          if (!after.hands[s.turn].length) v += 100;
        }
        v += rng.next() * (level === 1 ? 4 : 0.5) * e;
        if (v > bv) { bv = v; best = m; }
      }
      return best;
    },
  };
  function heaviest(ms, rng) {
    let best = null, bv = -1;
    for (const m of ms) { const v = (m.tile ? pips(m.tile) : 0) + rng.next(); if (v > bv) { bv = v; best = m; } }
    return best;
  }

  /* ---------- against more computers ---------- */
  let cpuLevel = 1; // computer level when the engine passes none (game with multiple computers)
  const CPU = [['Computer', '🤖'], ['Robbie', '🦾'], ['Pixel', '👾']];
  const RIVALS = ['#D6453D', '#3A78C9', '#4E9F5E', '#EE8E33', '#7B5CC8'];

  /* ---------- levels: [computers, level, game, target] ---------- */
  const LV = [];
  const add = (k, cpus, ai, mode, target) => { for (let i = 0; i < k; i++) LV.push([cpus, ai, mode, target]); };
  // 1–12 one on one, 13–20 three at the table, 21–26 a full table, 27–30 the hard computer
  add(3, 1, '0', 'draw', 1); add(2, 1, '0', 'block', 1); add(2, 1, '0', 'draw', 50);
  add(2, 1, '1', 'draw', 1); add(1, 1, '1', 'block', 50); add(2, 1, '1', 'draw', 50);
  add(2, 2, '0', 'draw', 50); add(2, 2, '1', 'draw', 1); add(2, 2, '1', 'block', 50); add(2, 2, '1', 'draw', 50);
  add(2, 3, '1', 'draw', 1); add(2, 3, '1', 'draw', 50); add(2, 3, '1', 'block', 50);
  add(1, 1, '2', 'block', 50); add(1, 1, '2', 'draw', 100); add(1, 2, '2', 'draw', 50); add(1, 3, '2', 'draw', 50);
  const AI_TXT = { 0: T('easy', 'makkelijke'), 1: T('normal', 'normale'), 2: T('hard', 'moeilijke') };
  const MODE_TXT = { draw: T('draw game', 'koopspel'), block: T('block game', 'blokspel') };
  const TARGET_TXT = (t) => (t === 1 ? T('one hand', 'één hand') : T('to ' + t, 'tot ' + t));
  const levels = {
    count: LV.length,
    worlds: [[T('One on one', 'Eén tegen één'), 1], [T('Three at the table', 'Drie aan tafel'), 13], [T('Full table', 'Volle tafel'), 21], [T('Masterclass', 'Meesterklasse'), 27]],
    get(k) {
      const [cpus, ai, mode, target] = LV[Math.max(0, Math.min(LV.length - 1, k - 1))];
      const who = cpus === 1 ? T('the ', 'de ') + AI_TXT[ai] + ' computer' : cpus + ' ' + AI_TXT[ai] + ' computers';
      return {
        options: { cpus, ai, mode, target },
        goal: T('Beat ', 'Win van ') + who + ' (' + MODE_TXT[mode] + ', ' + TARGET_TXT(target) + ')',
        stars: (r) => (!r.win ? 0 : r.data && r.data.close ? 2 : 3),
        starsText: T('Three stars: win while every other player stays below half the target.', 'Drie sterren: win terwijl iedereen anders onder de helft van het doel blijft.'),
      };
    },
  };

  /* ---------- extra facts for levels and achievements ---------- */
  let final = null;
  const seatOf = (info) => { const hs = info.players.map((p, i) => (p.ai || p.remote ? -1 : i)).filter((i) => i >= 0); return hs.length === 1 ? hs[0] : null; };
  function collect() {
    if (!final) return {};
    const { s, info } = final, r = info.result || {}, me = seatOf(info);
    const vsAI = info.players.some((p) => p.ai);
    if (me == null) return { vsAI, players: s.n };
    const opp = Math.max(...s.pts.filter((_, i) => i !== me));
    return { vsAI, players: s.n, mode: s.mode, won: r.winner === me, pts: s.pts[me], opp, close: s.target > 1 && opp * 2 >= s.target,
      outs: s.st.go[me], blocks: s.st.blk[me], best: s.st.best[me], hands: s.round };
  }

  /* ---------- drawing a tile ---------- */
  const PIP = { 0: [], 1: [[5, 5]], 2: [[2.6, 2.6], [7.4, 7.4]], 3: [[2.6, 2.6], [5, 5], [7.4, 7.4]], 4: [[2.6, 2.6], [7.4, 2.6], [2.6, 7.4], [7.4, 7.4]],
    5: [[2.6, 2.6], [7.4, 2.6], [5, 5], [2.6, 7.4], [7.4, 7.4]], 6: [[2.6, 2.4], [7.4, 2.4], [2.6, 5], [7.4, 5], [2.6, 7.6], [7.4, 7.6]] };
  /** SVG for a tile with a on the left (or top) and b on the right (or bottom). */
  function tileSvg(a, b, vertical) {
    const W = vertical ? 10 : 20, H = vertical ? 20 : 10;
    let s = '<svg viewBox="-.6 -.6 ' + (W + 1.2) + ' ' + (H + 1.2) + '" aria-hidden="true"><rect class="dm-face" x="0" y="0" width="' + W + '" height="' + H + '" rx="1.6"/>';
    s += vertical ? '<path class="dm-mid" d="M1.6 10h6.8"/>' : '<path class="dm-mid" d="M10 1.6v6.8"/>';
    [[a, 0], [b, 1]].forEach(([v, k]) => {
      const dx = vertical ? 0 : k * 10, dy = vertical ? k * 10 : 0;
      for (const [x, y] of PIP[v]) s += '<circle class="dm-pip" cx="' + (dx + (vertical ? y : x)) + '" cy="' + (dy + (vertical ? x : y)) + '" r="1"/>';
    });
    return s + '</svg>';
  }

  const game = App.registerBoardGame({
    undo: false,
    id: 'dominoes',
    name: T('Dominoes', 'Domino'),
    cat: 'board',
    by: 'IAMichan',
    added: '2026-12-09',
    desc: T('Match the ends of the line and be the first to play all your tiles.', 'Leg passende stenen aan de lijn en speel als eerste al je stenen weg.'),
    tags: 'domino dominoes tiles stenen double six dubbel zes',
    icon: '<rect x="3" y="7.5" width="18" height="9" rx="2"/><path d="M12 7.5v9"/><circle cx="7.5" cy="12" r="1" fill="currentColor"/><circle cx="15" cy="10" r="1" fill="currentColor"/><circle cx="18" cy="14" r="1" fill="currentColor"/>',
    help: T(
      '<p>A double-six set has 28 tiles, each with two ends of 0 to 6 pips. Everyone gets a hand of tiles. The highest double starts the first hand by playing it (without any double in play, the heaviest tile); after that the winner of the last hand starts with any tile.</p>'
      + '<p>Take turns adding a tile to one end of the line. The touching ends must show the same number. A double is laid crosswise.</p>'
      + '<p><b>Draw game</b>: if nothing fits, draw from the boneyard until something does. When the boneyard is empty, pass. Two players get 7 tiles, three or four get 5.<br><b>Block game</b>: there is no drawing; if nothing fits, you pass. Everyone gets 7 tiles.</p>'
      + '<p>The hand ends when someone plays their last tile, or when nobody can play (blocked); then the lowest pip count wins it (on a tie nobody scores). The winner of a hand scores all the pips left in the other hands. The first to reach the target wins the game.</p>'
      + '<p>Playing together on one device, hand the device over after your turn so nobody sees anyone else\'s tiles.</p>',
      '<p>Een dubbel-zes-spel heeft 28 stenen, elk met twee helften van 0 tot 6 ogen. Iedereen krijgt een hand stenen. De hoogste dubbele begint de eerste hand door die te spelen (is er geen dubbele in het spel, dan de zwaarste steen); daarna begint de winnaar van de vorige hand met een steen naar keuze.</p>'
        + '<p>Leg om de beurt een steen aan een van de uiteinden van de lijn. De helften die elkaar raken, moeten hetzelfde aantal ogen hebben. Een dubbele leg je dwars.</p>'
        + '<p><b>Koopspel</b>: past er niets, koop dan stenen uit de pot tot er iets past. Is de pot leeg, dan pas je. Met z\'n tweeën krijg je 7 stenen, met drie of vier 5.<br><b>Blokspel</b>: kopen kan niet; past er niets, dan pas je. Iedereen krijgt 7 stenen.</p>'
        + '<p>De hand is voorbij als iemand zijn laatste steen speelt, of als niemand meer kan (geblokkeerd); dan wint wie de minste ogen over heeft (bij gelijkspel scoort niemand). De winnaar van een hand krijgt alle ogen die de anderen nog hebben. Wie als eerste het doel haalt, wint het spel.</p>'
        + '<p>Samen op één toestel geef je het toestel na je beurt door, zodat niemand elkaars stenen ziet.</p>'),
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Choose a tile or an end of the line', 'Kies een steen of een uiteinde van de lijn') },
      { keys: ['Enter', 'Space'], pad: 'A', touch: T('Tap a tile, then Here if asked', 'Tik op een steen, zo nodig op Hier'), do: T('Play the tile', 'Speel de steen') },
      { keys: 'D', pad: 'Y', touch: T('Tap Draw a tile, Pass or Next hand', 'Tik op Koop een steen, Passen of Volgende hand'), do: T('Draw, pass or deal the next hand', 'Kopen, passen of de volgende hand delen') },
    ],
    players: { min: 2, max: 4 },
    options: [
      { key: 'mode', label: T('Game', 'Spel'), choices: [['draw', T('Draw', 'Kopen')], ['block', T('Block', 'Blokkeren')]], def: 'draw' },
      { key: 'target', label: T('Play to', 'Spelen tot'), choices: [[1, T('One hand', 'Eén hand')], [50, '50'], [100, '100'], [150, '150']], def: 100 },
    ],
    levels,
    tune: TUNE,
    achievements: [
      { id: 'domino', name: T('Domino!', 'Domino!'), desc: T('Win a hand by playing your last tile.', 'Win een hand door je laatste steen te spelen.'), icon: 'starFill', test: (e) => !!(e.data && e.data.outs >= 1) },
      { id: 'blocker', name: T('Roadblock', 'Wegversperring'), desc: T('Win a blocked hand with the lowest pip count.', 'Win een geblokkeerde hand met de minste ogen.'), icon: 'flag', test: (e) => !!(e.data && e.data.blocks >= 1) },
      { id: 'haul', name: T('Big haul', 'Grote buit'), desc: T('Score 30 points or more in one hand.', 'Scoor 30 punten of meer in één hand.'), icon: 'flame', test: (e) => !!(e.data && e.data.best >= 30) },
      { id: 'table', name: T('King of the table', 'Tafelkoning'), desc: T('Beat three computers at once.', 'Win van drie computers tegelijk.'), icon: 'crown', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.players === 4) },
      { id: 'shutout', name: T('Shutout', 'De nul gehouden'), desc: T('Win a game to 50 or more while nobody else scores a point.', 'Win een spel tot 50 of meer terwijl niemand anders een punt scoort.'), icon: 'medal', test: (e) => !!(e.data && e.data.won && e.data.opp === 0 && e.data.pts >= 50) },
      { id: 'century', name: T('Century', 'Honderdklapper'), desc: T('Beat the hard computer in a game to 100.', 'Win een spel tot 100 van de moeilijke computer.'), icon: 'trophy', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.pts >= 100 && +(e.options && e.options.ai) === 2) },
    ],
    rules,
    css: `
    .dm { width: 100%; max-width: 760px; display: flex; flex-direction: column; align-items: center; gap: 12px; position: relative; }
    .dm-info { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 14px; font-size: 13.5px; color: var(--muted); }
    .dm-info b { color: var(--ink); font-variant-numeric: tabular-nums; }
    .dm-table { width: 100%; max-width: 640px; min-height: 120px; padding: 16px 10px; border-radius: 22px; display: flex; align-items: center; justify-content: center;
      background: radial-gradient(ellipse at 50% 40%, rgba(255,255,255,.08), transparent 70%), radial-gradient(rgba(0,0,0,.08) 1px, transparent 1.4px) 0 0 / 5px 5px, var(--p-felt);
      border: 9px solid var(--p-wood-d); box-shadow: 0 0 0 2px var(--ill-ink), inset 0 0 0 2px var(--ill-ink), 0 6px 0 2px var(--ill-shadow); }
    .dm-line { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 3px 2px; max-width: 100%; }
    .dm-line .dm-t { width: 46px; height: 23px; }
    .dm-line .dm-t.v { width: 23px; height: 46px; }
    .dm-line .dm-t.in { animation: dm-in .3s var(--ease); }
    .dm-empty { color: #E8F2EA; font-size: 13.5px; text-align: center; }
    .dm-t { display: inline-block; flex: none; line-height: 0; filter: drop-shadow(0 2px 0 rgba(35,31,42,.3)); }
    .dm-t svg { width: 100%; height: 100%; display: block; }
    .dm-face { fill: #FFFCF3; stroke: var(--ill-ink); stroke-width: .8; }
    .dm-mid { stroke: var(--ill-ink); stroke-width: .6; stroke-linecap: round; }
    .dm-pip { fill: var(--ill-ink); }
    .dm-end { border: 2px dashed #F6EBD3; border-radius: 8px; background: rgba(255,255,255,.12); color: #FFFCF3; font: inherit; font-size: 12.5px; font-weight: 700; padding: 6px 8px; min-height: 40px; cursor: pointer; flex: none; }
    .dm-end:hover, .dm-end:focus-visible { background: rgba(255,255,255,.28); }
    .dm-hand { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; width: 100%; padding: 10px 6px 2px; min-height: 92px; }
    .dm-hand .dm-tb { border: 0; padding: 0; background: none; cursor: default; border-radius: 9px; width: 34px; height: 68px; transition: transform .18s var(--ease), filter .18s; }
    .dm-hand .dm-tb .dm-t { width: 100%; height: 100%; }
    .dm-hand.mine .dm-tb:not(.ok) { filter: brightness(.88) saturate(.7); }
    .dm-hand .dm-tb.ok { cursor: pointer; transform: translateY(-8px); }
    .dm-hand .dm-tb.ok .dm-face { stroke-width: 1.2; }
    .dm-hand .dm-tb.ok { box-shadow: 0 0 0 3px var(--p-yellow), 0 0 0 5px var(--ill-ink); }
    .dm-hand .dm-tb.sel { transform: translateY(-14px); }
    .dm-hand .dm-tb:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }
    .dm-back { width: 34px; height: 68px; border-radius: 6px; background: #B83A33; border: 2px solid var(--ill-ink); box-shadow: inset 0 0 0 3px #FFFCF3, inset 0 0 0 4.5px var(--ill-ink); }
    .dm-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; min-height: 34px; }
    .dm-note { font-size: 14px; color: var(--muted); text-align: center; min-height: 20px; max-width: 540px; }
    .dm-note b { color: var(--ink); }
    .dm-sum { width: 100%; max-width: 520px; display: flex; flex-direction: column; gap: 6px; }
    .dm-sum .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 6px 10px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
    .dm-sum .row b { min-width: 70px; }
    .dm-sum .row .tiles { display: flex; flex-wrap: wrap; gap: 3px; flex: 1; }
    .dm-sum .row .tiles .dm-t { width: 34px; height: 17px; }
    .dm-sum .row .pp { margin-left: auto; font-variant-numeric: tabular-nums; color: var(--muted); font-size: 13px; }
    .dm-cover { width: 100%; max-width: 420px; padding: 22px; border-radius: 18px; border: 1px dashed var(--line-2); display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; }
    .dm-cover .av { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; font-size: 26px; background: color-mix(in srgb, var(--pc) 18%, var(--surface-2)); box-shadow: 0 0 0 3px var(--pc); }
    .dm-cover h3 { margin: 4px 0 0; font-size: 18px; letter-spacing: -.02em; }
    .dm-cover p { margin: 0; color: var(--muted); font-size: 13.5px; }
    @keyframes dm-in { from { transform: scale(1.3); opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .dm-line .dm-t.in { animation: none; } }
    @media (max-width: 420px) {
      .dm-line .dm-t { width: 38px; height: 19px; } .dm-line .dm-t.v { width: 19px; height: 38px; }
      .dm-hand .dm-tb, .dm-back { width: 30px; height: 60px; }
    }
    `,
    view: {
      mount(el, api) {
        const { h } = api.ctx;
        const ctx = api.ctx;
        final = null;
        const info = h('div', { class: 'dm-info' });
        const lineEl = h('div', { class: 'dm-line', role: 'group', 'aria-label': T('The line of tiles', 'De lijn met stenen') });
        const table = h('div', { class: 'dm-table' }, lineEl);
        const note = h('div', { class: 'dm-note', 'aria-live': 'polite' });
        const handEl = h('div', { class: 'dm-hand' });
        const actions = h('div', { class: 'dm-actions' });
        const wrap = h('div', { class: 'dm' }, info, table, note, handEl, actions);
        el.appendChild(wrap);

        let viewer = null, coverFor = null, coverTimer = null, lastInfo = null, prevS = null, sel = null, canActNow = false;
        const name = (i) => lastInfo.players[i].name;
        const seatFixed = (inf) => {
          if (inf.localSeat != null) return inf.localSeat;
          const humans = inf.players.map((p, i) => (p.ai ? -1 : i)).filter((i) => i >= 0);
          return humans.length === 1 ? humans[0] : null;
        };
        const tileEl = (a, b, vertical, extra) => h('span', { class: 'dm-t' + (vertical ? ' v' : '') + (extra ? ' ' + extra : ''), html: tileSvg(a, b, vertical) });
        const canAct = () => canActNow && api.myTurn();
        function doMove(m) {
          const want = JSON.stringify(m);
          const legal = api.legal().find((x) => JSON.stringify(x) === want);
          if (!legal || !canAct()) return;
          sel = null;
          api.move(legal);
        }
        /** The one move without a tile: draw, pass or deal. */
        const other = () => (canAct() ? api.legal().find((m) => !m.tile) : null);
        ctx.input.on('tertiary', () => { const m = other(); if (m) doMove(m); else return false; }, { keys: { d: 'tertiary' } });

        function describe(s) {
          const L = s.log;
          if (!L) return '';
          const who = name(L.p);
          if (L.a === 'deal') return s.lead ? T(who + ' has the ' + tileName(s.lead) + ' and starts.', who + ' heeft de ' + tileName(s.lead) + ' en begint.') : T(who + ' starts this hand.', who + ' begint deze hand.');
          if (L.a === 'draw') return T(who + ' draws a tile.', who + ' koopt een steen.');
          if (L.a === 'pass') return T(who + ' can\'t play and passes.', who + ' kan niet en past.');
          return T(who + ' plays the ' + tileName(L.t) + '.', who + ' speelt de ' + tileName(L.t) + '.');
        }

        function cover(s, inf) {
          const p = inf.players[s.turn];
          handEl.className = 'dm-hand';
          handEl.replaceChildren(h('div', { class: 'dm-cover', style: { '--pc': p.color } },
            h('div', { class: 'av' }, App.profile.art(p.avatar) || p.name.charAt(0)),
            h('h3', null, T('Hand the device to ', 'Geef het toestel aan ') + p.name),
            h('p', null, T('Only ' + p.name + ' may look now.', 'Alleen ' + p.name + ' mag nu kijken.')),
            h('button', { class: 'btn primary', onclick: () => { viewer = s.turn; coverFor = null; draw(); } }, T('Show my tiles', 'Toon mijn stenen'))));
          actions.replaceChildren();
        }

        function drawLine(s, opts) {
          const kids = [];
          const fresh = prevS && s.log && s.log.a === 'play' && prevS !== s ? s.log.e : null;
          if (opts.left) kids.push(opts.left);
          if (!s.line.length) kids.push(h('div', { class: 'dm-empty' }, T('The line is empty: the first tile starts it.', 'De lijn is leeg: de eerste steen begint hem.')));
          s.line.forEach(([a, b], i) => {
            const isNew = (fresh === 'L' && i === 0) || (fresh === 'R' && i === s.line.length - 1);
            kids.push(tileEl(a, b, a === b, isNew && !App.reducedMotion() ? 'in' : ''));
          });
          if (opts.right) kids.push(opts.right);
          const e = ends(s);
          lineEl.setAttribute('aria-label', e ? T('Line of ' + s.line.length + ' tiles, open ends ' + e[0] + ' and ' + e[1], 'Lijn van ' + s.line.length + ' stenen, open uiteinden ' + e[0] + ' en ' + e[1]) : T('The line is empty', 'De lijn is leeg'));
          lineEl.replaceChildren(...kids);
        }

        function summary(s, inf) {
          const r = s.hr;
          handEl.className = 'dm-hand';
          handEl.replaceChildren(h('div', { class: 'dm-sum' }, s.hands.map((hd, i) => h('div', { class: 'row' },
            h('b', null, inf.players[i].name),
            h('span', { class: 'tiles' }, hd.length ? hd.map((t) => tileEl(lo(t), hi(t), false)) : h('span', null, T('out', 'uit'))),
            h('span', { class: 'pp' }, T(r.left[i] + ' pips', r.left[i] + ' ogen'))))));
        }

        function draw() {
          const s = api.state, inf = lastInfo;
          if (!inf) return;
          const over = !!inf.result;
          // info line
          const parts = [h('span', null, T('Hand ', 'Hand '), h('b', null, s.round + (s.ph === 'play' ? 1 : 0))),
            h('span', null, T('Play to ', 'Spelen tot '), h('b', null, s.target === 1 ? T('one hand', 'één hand') : s.target))];
          if (s.mode === 'draw') parts.push(h('span', null, T('Boneyard ', 'Pot '), h('b', null, s.bone.length)));
          else parts.push(h('span', null, h('b', null, T('Block game', 'Blokspel'))));
          info.replaceChildren(...parts);

          // the hand is over: everyone's tiles and the points
          if (s.ph !== 'play') {
            drawLine(s, {});
            summary(s, inf);
            const r = s.hr;
            const head = r.w < 0 ? T('Blocked, and a tie for the lowest count: nobody scores.', 'Geblokkeerd, en een gelijke laagste telling: niemand scoort.')
              : (r.blocked ? T('Blocked. ' + name(r.w) + ' has the fewest pips', 'Geblokkeerd. ' + name(r.w) + ' heeft de minste ogen') : T(name(r.w) + ' played their last tile', name(r.w) + ' speelde de laatste steen')) + T(' and scores ' + r.gain + '.', ' en scoort ' + r.gain + '.');
            canActNow = !over && inf.myTurn;
            note.replaceChildren(h('b', null, head), over ? '' : ' ' + (canActNow ? '' : T(name(s.turn) + ' deals the next hand.', name(s.turn) + ' deelt de volgende hand.')));
            actions.replaceChildren(...(canActNow ? [h('button', { class: 'btn primary', onclick: () => doMove({ next: 1 }) }, T('Next hand', 'Volgende hand'))] : []));
            viewer = null; coverFor = null;
            return;
          }

          // who may look?
          let seat = seatFixed(inf);
          if (seat == null) {
            if (viewer !== s.turn) {
              if (coverFor !== s.turn) {
                clearTimeout(coverTimer);
                coverFor = s.turn;
                coverTimer = viewer == null ? null : setTimeout(() => { coverTimer = null; viewer = null; draw(); }, 1100);
              }
              if (!coverTimer || viewer == null) { canActNow = false; drawLine(s, {}); note.textContent = describe(s); return cover(s, inf); }
            }
            seat = viewer == null ? s.turn : viewer;
          }
          canActNow = inf.myTurn && seat === s.turn && !over;
          const legal = canActNow ? api.legal() : [];
          const byTile = {};
          legal.forEach((m) => { if (m.tile) (byTile[m.tile] = byTile[m.tile] || []).push(m.end); });
          if (sel && !byTile[sel]) sel = null;

          // the line, with both ends to pick from when the chosen tile fits either
          const pick = sel && byTile[sel].length > 1;
          const endBtn = (end) => h('button', { class: 'dm-end', onclick: () => doMove({ tile: sel, end }), 'aria-label': end === 'L' ? T('Play on the left end', 'Aan het linker uiteinde spelen') : T('Play on the right end', 'Aan het rechter uiteinde spelen') }, end === 'L' ? T('◀ Here', '◀ Hier') : T('Here ▶', 'Hier ▶'));
          drawLine(s, pick ? { left: endBtn('L'), right: endBtn('R') } : {});

          // the hand of the seat that may look; the others face down
          const hand = s.hands[seat].slice().sort();
          handEl.className = 'dm-hand' + (canActNow ? ' mine' : '');
          handEl.replaceChildren(...hand.map((t) => {
            const ok = !!byTile[t];
            const b = h('button', { class: 'dm-tb' + (ok ? ' ok' : '') + (sel === t ? ' sel' : ''), 'aria-label': tileName(t) + (ok ? T(', can be played', ', kan gespeeld worden') : ''), 'aria-pressed': sel === t ? 'true' : 'false' },
              tileEl(lo(t), hi(t), true));
            b.onclick = () => {
              if (!ok || !canAct()) return;
              if (byTile[t].length === 1) return doMove({ tile: t, end: byTile[t][0] });
              sel = sel === t ? null : t;
              draw();
              const first = lineEl.querySelector('.dm-end');
              if (sel && first) first.focus();
            };
            return b;
          }));

          // buttons and explanation
          const o = canActNow ? legal.find((m) => !m.tile) : null;
          actions.replaceChildren(...(o ? [h('button', { class: 'btn primary', onclick: () => doMove(o) }, o.draw ? T('Draw a tile', 'Koop een steen') : T('Pass', 'Passen'))] : []));
          const what = describe(s);
          if (canActNow) {
            const todo = o ? (o.draw ? T('Nothing fits: draw a tile.', 'Er past niets: koop een steen.') : T('Nothing fits: pass.', 'Er past niets: pas.'))
              : pick ? T('Choose an end of the line.', 'Kies een uiteinde van de lijn.') : s.lead ? T('Start with the ' + tileName(s.lead) + '.', 'Begin met de ' + tileName(s.lead) + '.') : T('Your turn: play a tile.', 'Jij bent aan zet: speel een steen.');
            note.replaceChildren(what ? what + ' ' : '', h('b', null, todo));
          } else note.replaceChildren(what ? what + ' ' : '', h('b', null, name(s.turn)), T(' is to move.', ' is aan zet.'));
          // the other players' tiles, face down
          if (!canActNow && seatFixed(inf) == null && viewer == null) handEl.replaceChildren(...s.hands[s.turn].map(() => h('span', { class: 'dm-back' })));
        }
        ctx.cleanup(() => clearTimeout(coverTimer));

        return {
          render(s, inf) {
            lastInfo = inf;
            if (inf.over) final = { s, info: inf };
            if (prevS && prevS.ph !== s.ph) sel = null;
            draw();
            prevS = s;
          },
        };
      },
    },
  });

  /* Custom finish (data for levels and achievements) and playing against 2 or 3 computers. The engine only knows
     one opponent against the computer; with more computers the game starts as 'together' with computer players,
     and here the result is viewed from the player's side again (like js/games/crazy-eights.js). */
  const mount0 = game.mount;
  function crowd(root, c, ctx, cpus, lvl) {
    const me = App.profile.active();
    const colors = RIVALS.filter((x) => x.toLowerCase() !== String(me.color || '').toLowerCase());
    c.players = [{ name: me.name, avatar: me.avatar, color: me.color, local: true }]
      .concat(CPU.slice(0, cpus).map(([nm, avatar], i) => ({ name: nm, avatar, color: colors[i], ai: true })));
    c.__crowd = lvl;
    cpuLevel = lvl;
    let mounting = true;
    Object.defineProperty(c, 'mode', { get: () => (mounting ? 'local' : ctx.mode), configurable: true });
    try { return mount0.call(game, root, c); } finally { mounting = false; }
  }
  game.mount = function (root, ctx) {
    const c = Object.create(ctx);
    c.finish = (o) => {
      o = Object.assign({}, o);
      const data = collect();
      if (c.__crowd != null) {
        const w = o.winnerPlayer;
        o.win = o.winner === -1 ? undefined : !!(w && !w.ai);
        o.title = !w ? T('Draw', 'Gelijkspel') : o.win ? T('You won!', 'Gewonnen!') : w.name + T(' wins', ' wint');
        o.options = Object.assign({}, o.options, { ai: String(c.__crowd), cpus: c.players.length - 1 });
        if (o.win && !ctx.sandbox) App.records(game.id).set('stat:aiwins', App.records(game.id).get('stat:aiwins', 0) + 1);
      }
      o.data = Object.assign({}, o.data, data);
      return ctx.finish(o);
    };
    if (ctx.mode === 'level') {
      const cpus = +ctx.option('cpus', 1);
      if (cpus > 1) return crowd(root, c, ctx, Math.min(3, cpus), +ctx.option('ai', '1'));
    }
    const out = mount0.call(this, root, c);
    if (ctx.mode === 'solo') {
      // extra choice on the start screen: against 2 or 3 computers
      const setup = root.querySelector('.tb-setup'), first = setup && setup.querySelector('.tb-mode');
      if (setup && first) {
        const { h, icon } = App;
        const n = +ctx.setting('cpus', 2) === 3 ? 3 : 2;
        const pick = ctx.seg([[2, '2 computers'], [3, '3 computers']], n, (v) => { ctx.setSetting('cpus', v); ctx.restart(); });
        const btn = h('button', { class: 'tb-mode', onclick: () => { root.replaceChildren(); crowd(root, c, ctx, n, +ctx.option('ai', '1')); } },
          App.shell.art ? App.shell.art('robot', 'tb-art') : h('div', { class: 'gi', style: { '--c': 'var(--c-board)' } }, icon('users')),
          h('div', null, h('b', null, T('Against more computers', 'Tegen meer computers')), h('small', null, T('You and ' + n + ' computers at the table', 'Jij en ' + n + ' computers aan tafel'))), icon('arrowR', 'chev'));
        first.after(App.settingsCard([[T('At the table', 'Aan tafel'), pick]]), btn);
      }
    }
    return out;
  };

  // for tests: the rules' building blocks
  App.dominoes = { rules, ALL, deal, endHand, tileSvg };
})(window.App);
