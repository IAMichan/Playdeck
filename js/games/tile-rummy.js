/* Tile Rummy: the traditional rummy game with number tiles, for 2 to 4 players.
   Tiles are numbers: id = copy * 52 + colour * 13 + (number - 1) for 0..103, and 104, 105 for the two jokers.
   A set is a run (3 or more consecutive numbers in one colour) or a group (3 or 4 of one number in different colours).
   A turn is one move: { d: 1 } draws a tile (or passes when the pool is empty), { t: [[ids], ...] } is the whole new
   table after the turn. rules.valid checks it: every set valid, every tile that was on the table still there, at least
   one tile from the player's rack, and before a player's first play the old sets untouched and the new sets worth at
   least the initial meld (30). So rearranging the table is free, as long as everything adds up at the end of the turn.
   The rules are exposed as App.tileRummyRules for the tests (tests/tile-games.spec.mjs). */
(function (App) {
  'use strict';
  const T = App.T;

  /* ---------- tiles ---------- */
  const JOKER = 104;
  const isJ = (id) => id >= JOKER;
  const colOf = (id) => ((id % 52) / 13) | 0;
  const numOf = (id) => (id % 13) + 1;
  const COLORS = ['#D6453D', '#2F68B5', '#C7651C', '#231F2A'];
  const COLOR_NAME = [T('Red', 'Rood'), T('Blue', 'Blauw'), T('Orange', 'Oranje'), T('Black', 'Zwart')];
  const tileName = (id) => (isJ(id) ? T('Joker', 'Joker') : COLOR_NAME[colOf(id)] + ' ' + numOf(id));
  /** Points a tile costs when it is still on your rack at the end. */
  const penalty = (id) => (isJ(id) ? 30 : numOf(id));

  /** A valid set: { kind, value, order } with the tiles in the order they are shown (jokers where they stand in), or null.
      Jokers in a run fill the gaps first, then extend the run upwards, and downwards when 13 is reached. */
  function setInfo(ids) {
    if (!Array.isArray(ids) || ids.length < 3 || ids.length > 13) return null;
    const js = ids.filter(isJ), rs = ids.filter((id) => !isJ(id));
    if (!rs.length) return null;
    const n0 = numOf(rs[0]);
    if (ids.length <= 4 && rs.every((id) => numOf(id) === n0) && new Set(rs.map(colOf)).size === rs.length) {
      return { kind: 'group', value: n0 * ids.length, order: rs.slice().sort((a, b) => colOf(a) - colOf(b)).concat(js) };
    }
    const c0 = colOf(rs[0]);
    if (!rs.every((id) => colOf(id) === c0)) return null;
    const sorted = rs.slice().sort((a, b) => numOf(a) - numOf(b));
    for (let i = 1; i < sorted.length; i++) if (numOf(sorted[i]) === numOf(sorted[i - 1])) return null;
    const lo = numOf(sorted[0]), hi = numOf(sorted[sorted.length - 1]), span = hi - lo + 1;
    if (span > ids.length) return null;
    const extra = ids.length - span, up = Math.min(extra, 13 - hi), start = lo - (extra - up);
    if (start < 1) return null;
    const order = [], jk = js.slice();
    let value = 0;
    for (let k = start; k < start + ids.length; k++) {
      const real = sorted.find((id) => numOf(id) === k);
      order.push(real != null ? real : jk.shift());
      value += k;
    }
    return { kind: 'run', value, order, start };
  }
  const arrange = (set) => { const i = setInfo(set); return i ? i.order : set.slice(); };
  const setKey = (set) => set.slice().sort((a, b) => a - b).join(',');

  /** Checks a proposed table for player p: { ok, why?, bad?, added?, value? }.
      why: 'bad' (damaged move), 'none' (no tile from the rack), 'sets' (bad holds the invalid sets), 'locked' (before the
      first play the old sets must stay as they are), 'meld' (value is below s.meld). */
  function check(s, t, p) {
    if (p == null) p = s.turn;
    if (!Array.isArray(t) || t.length > 60) return { ok: false, why: 'bad' };
    const seen = new Set();
    for (const set of t) {
      if (!Array.isArray(set) || !set.length) return { ok: false, why: 'bad' };
      for (const id of set) {
        if (!Number.isInteger(id) || id < 0 || id > 105 || seen.has(id)) return { ok: false, why: 'bad' };
        seen.add(id);
      }
    }
    const old = new Set(s.table.flat());
    for (const id of old) if (!seen.has(id)) return { ok: false, why: 'bad' };
    const hand = new Set(s.hands[p]);
    const added = [...seen].filter((id) => !old.has(id));
    if (!added.every((id) => hand.has(id))) return { ok: false, why: 'bad' };
    if (!added.length) return { ok: false, why: 'none' };
    const bad = [];
    t.forEach((set, i) => { if (!setInfo(set)) bad.push(i); });
    if (bad.length) return { ok: false, why: 'sets', bad, added };
    let value = 0;
    if (!s.opened[p]) {
      const left = {};
      s.table.forEach((set) => { const k = setKey(set); left[k] = (left[k] || 0) + 1; });
      const addedSet = new Set(added);
      for (const set of t) {
        const k = setKey(set);
        if (left[k]) { left[k]--; continue; }
        if (!set.every((id) => addedSet.has(id))) return { ok: false, why: 'locked', added };
        value += setInfo(set).value;
      }
      if (Object.values(left).some((v) => v > 0)) return { ok: false, why: 'locked', added };
      if (value < s.meld) return { ok: false, why: 'meld', value, added };
    }
    return { ok: true, added, value };
  }

  /* ---------- the computer ---------- */
  /** The best sets to lay down from a rack alone, as lists of tile ids. Searches combinations of runs and groups
      (jokers included) within a budget; maximises the tiles played, or the points when the meld is still to come. */
  function handSets(hand, budget, byValue) {
    const cnt = new Array(52).fill(0), ids = {};
    let J = 0;
    const jokers = [];
    hand.forEach((id) => {
      if (isJ(id)) { J++; jokers.push(id); return; }
      const k = colOf(id) * 13 + numOf(id) - 1;
      cnt[k]++;
      (ids[k] = ids[k] || []).push(id);
    });
    const pats = [];
    for (let c = 0; c < 4; c++) {
      for (let a = 1; a <= 11; a++) {
        for (let b = a + 2; b <= 13; b++) {
          const need = [];
          let miss = 0, val = 0;
          for (let n = a; n <= b; n++) { val += n; if (cnt[c * 13 + n - 1]) need.push(c * 13 + n - 1); else miss++; }
          if (miss > J || !need.length) { if (miss > J) break; continue; }
          pats.push({ need, k: miss, val, size: b - a + 1 });
        }
      }
    }
    for (let n = 1; n <= 13; n++) {
      const have = [0, 1, 2, 3].filter((c) => cnt[c * 13 + n - 1]);
      for (let mask = 1; mask < 1 << have.length; mask++) {
        const need = have.filter((_, i) => mask & (1 << i)).map((c) => c * 13 + n - 1);
        for (let k = 0; k <= J; k++) {
          const size = need.length + k;
          if (size >= 3 && size <= 4) pats.push({ need, k, val: n * size, size });
        }
      }
    }
    pats.sort((x, y) => y.size - x.size || x.k - y.k || y.val - x.val);
    let best = [], bestScore = -1, nodes = 0;
    const chosen = [];
    const score = (tiles, val) => (byValue ? val * 100 + tiles : tiles * 1000 + val);
    function dfs(i, j, tiles, val) {
      const sc = score(tiles, val);
      if (sc > bestScore) { bestScore = sc; best = chosen.slice(); }
      if (++nodes > budget) return;
      for (let q = i; q < pats.length; q++) {
        const pt = pats[q];
        if (pt.k > j || !pt.need.every((k) => cnt[k] > 0)) continue;
        pt.need.forEach((k) => cnt[k]--);
        chosen.push(pt);
        dfs(q, j - pt.k, tiles + pt.size, val + pt.val);
        chosen.pop();
        pt.need.forEach((k) => cnt[k]++);
        if (nodes > budget) return;
      }
    }
    dfs(0, J, 0, 0);
    const used = {};
    return best.map((pt) => pt.need.map((k) => { used[k] = (used[k] || 0) + 1; return ids[k][used[k] - 1]; }).concat(jokers.splice(0, pt.k)));
  }
  /** Adds rack tiles to sets on the table where they fit. Returns the tiles that are left. */
  function layOff(table, rest, jokersToo) {
    let changed = true;
    while (changed) {
      changed = false;
      for (const id of rest.slice()) {
        if (isJ(id) && !jokersToo) continue;
        for (let i = 0; i < table.length; i++) {
          const next = table[i].concat(id);
          if (setInfo(next)) { table[i] = arrange(next); rest.splice(rest.indexOf(id), 1); changed = true; break; }
        }
      }
    }
    return rest;
  }
  /** Splits a run in two around a rack tile with the same number (3-7 plus a 5 becomes 3-5 and 5-7). */
  function split(table, rest) {
    for (const id of rest.slice()) {
      if (isJ(id)) continue;
      for (let i = 0; i < table.length; i++) {
        const inf = setInfo(table[i]);
        if (!inf || inf.kind !== 'run' || colOf(inf.order.find((x) => !isJ(x))) !== colOf(id)) continue;
        const at = numOf(id) - inf.start;
        if (at < 2 || at > inf.order.length - 3) continue;
        const a = inf.order.slice(0, at + 1), b = [id].concat(inf.order.slice(at + 1));
        if (setInfo(a) && setInfo(b)) { table.splice(i, 1, arrange(a), arrange(b)); rest.splice(rest.indexOf(id), 1); break; }
      }
    }
    return rest;
  }
  /** Completes two rack tiles with a tile taken from a long set on the table (the end of a run of 4 or more, or one of
      a group of 4), as long as that set stays valid. */
  function borrow(table, rest) {
    let again = true;
    while (again) {
      again = false;
      const rs = rest.filter((id) => !isJ(id));
      outer: for (let a = 0; a < rs.length; a++) {
        for (let b = a + 1; b < rs.length; b++) {
          for (let i = 0; i < table.length; i++) {
            const set = table[i], inf = set.length >= 4 && setInfo(set);
            if (!inf) continue;
            const cands = inf.kind === 'group' ? set : [inf.order[0], inf.order[inf.order.length - 1]];
            for (const t of cands) {
              const left = set.filter((id) => id !== t);
              if (!setInfo(left) || !setInfo([rs[a], rs[b], t])) continue;
              table[i] = arrange(left);
              table.push(arrange([rs[a], rs[b], t]));
              rest.splice(rest.indexOf(rs[a]), 1);
              rest.splice(rest.indexOf(rs[b]), 1);
              again = true;
              break outer;
            }
          }
        }
      }
    }
    return rest;
  }
  /** The hard computer: rebuilds the whole table from scratch with its own rack. Tiles of the same colour and number
      are interchangeable, so it searches with counts: every tile on the table must end up in a set (the first tile
      still to place picks which sets to try), and the sets may take tiles from the rack. Returns the new table or null. */
  function rebuild(s, p, budget) {
    const kindOf = (id) => colOf(id) * 13 + numOf(id) - 1;
    const tIds = {}, hIds = {}, avail = new Array(52).fill(0), req = new Array(52).fill(0), used = new Array(52).fill(0);
    const tJ = [], hJ = [];
    s.table.flat().forEach((id) => { if (isJ(id)) tJ.push(id); else { const k = kindOf(id); req[k]++; avail[k]++; (tIds[k] = tIds[k] || []).push(id); } });
    s.hands[p].forEach((id) => { if (isJ(id)) hJ.push(id); else { const k = kindOf(id); avail[k]++; (hIds[k] = hIds[k] || []).push(id); } });
    const J = tJ.length + hJ.length;
    // the sets that could hold each kind: runs of 3 to 5 (longer runs are two of these) and groups of 3 or 4
    const byKind = [];
    for (let k = 0; k < 52; k++) byKind.push([]);
    for (let c = 0; c < 4; c++) {
      for (let a = 1; a <= 11; a++) {
        for (let len = 3; len <= 5 && a + len - 1 <= 13; len++) {
          const need = [];
          let miss = 0;
          for (let n = a; n < a + len; n++) { if (avail[c * 13 + n - 1]) need.push(c * 13 + n - 1); else miss++; }
          if (miss > J || !need.length) continue;
          const pt = { need, k: miss };
          need.forEach((k) => byKind[k].push(pt));
        }
      }
    }
    for (let n = 1; n <= 13; n++) {
      const have = [0, 1, 2, 3].filter((c) => avail[c * 13 + n - 1]);
      for (let mask = 1; mask < 1 << have.length; mask++) {
        const need = have.filter((_, i) => mask & (1 << i)).map((c) => c * 13 + n - 1);
        for (let k = 0; k <= Math.min(J, 4 - need.length); k++) {
          if (need.length + k < 3) continue;
          const pt = { need, k };
          need.forEach((x) => byKind[x].push(pt));
        }
      }
    }
    let best = null, bestScore = -1, nodes = 0;
    const chosen = [];
    function dfs(jLeft) {
      if (++nodes > budget) return;
      let k = 0;
      while (k < 52 && used[k] >= req[k]) k++;
      if (k === 52) {
        let fromHand = 0;
        for (let x = 0; x < 52; x++) fromHand += used[x] - req[x];
        const jUsed = J - jLeft;
        if (jUsed < tJ.length) return; // a table joker would be left over
        const score = fromHand + (jUsed - tJ.length);
        if (score > bestScore) { bestScore = score; best = chosen.slice(); }
        return;
      }
      for (const pt of byKind[k]) {
        if (pt.k > jLeft || !pt.need.every((x) => used[x] < avail[x])) continue;
        pt.need.forEach((x) => used[x]++);
        chosen.push(pt);
        dfs(jLeft - pt.k);
        chosen.pop();
        pt.need.forEach((x) => used[x]--);
        if (nodes > budget) return;
      }
    }
    dfs(J);
    if (!best) return null;
    const take = (k) => ((tIds[k] && tIds[k].length) ? tIds[k].shift() : hIds[k].shift());
    const jokers = tJ.concat(hJ);
    const table = best.map((pt) => arrange(pt.need.map(take).concat(jokers.splice(0, pt.k))));
    const usedIds = new Set(table.flat());
    let rest = s.hands[p].filter((id) => !usedIds.has(id));
    const more = handSets(rest, 600, false);
    const more2 = new Set(more.flat());
    rest = rest.filter((id) => !more2.has(id));
    const out = table.concat(more);
    layOff(out, rest, rest.every(isJ) || rest.length <= 3);
    return out;
  }
  let cpuLevel = 1; // computer level when the engine passes none (a game with more computers)
  function ai(s, level, rng) {
    if (level == null) level = cpuLevel;
    const p = s.turn, hand = s.hands[p];
    const draw = { d: 1 };
    if (!s.opened[p]) {
      let sets = handSets(hand, [80, 2500, 9000][level] || 2500, true);
      const value = sets.reduce((v, set) => v + setInfo(set).value, 0);
      if (value < s.meld) return draw;
      if (level === 0 && sets.length > 1 && rng.chance(0.5)) {
        // the easy computer lays down just enough
        const keep = [];
        let v = 0;
        for (const set of sets) { if (v >= s.meld) break; keep.push(set); v += setInfo(set).value; }
        sets = keep;
      }
      const m = { t: s.table.map((x) => x.slice()).concat(sets) };
      return check(s, m.t, p).ok ? m : draw;
    }
    const sets = handSets(hand, [80, 2500, 9000][level] || 2500, false);
    if (level === 0 && sets.length > 1 && rng.chance(0.4)) sets.length = 1;
    const table = s.table.map((x) => x.slice()).concat(sets);
    const used = new Set(sets.flat());
    let rest = hand.filter((id) => !used.has(id));
    if (level >= 1) rest = layOff(table, rest, false);
    if (level >= 2) { rest = split(table, rest); rest = borrow(table, rest); rest = layOff(table, rest, false); }
    // jokers go down when they finish the rack, or (hard) when only a few tiles are left
    if ((rest.length && rest.every(isJ)) || (level >= 2 && rest.length <= 3)) rest = layOff(table, rest, true);
    let m = { t: table };
    if (rest.length === hand.length || !check(s, m.t, p).ok) {
      // something went wrong in the extras: just the sets from the rack
      m = { t: s.table.map((x) => x.slice()).concat(sets) };
      if (!sets.length || !check(s, m.t, p).ok) m = null;
    }
    if (level >= 2) {
      // the hard computer also tries rebuilding the whole table, and keeps whichever plays more tiles
      const t = rebuild(s, p, 6000);
      const c = t && check(s, t, p);
      if (c && c.ok && (!m || c.added.length > check(s, m.t, p).added.length)) m = { t };
    }
    return m || draw;
  }

  /* ---------- the rules ---------- */
  const TUNE = [
    { key: 'meld', name: T('First play', 'Eerste zet'), desc: T('Points your first play must be worth.', 'Hoeveel punten je eerste zet minstens waard moet zijn.'), min: 0, max: 50, step: 5, def: 30, restart: true },
    { key: 'jokers', name: T('Jokers', 'Jokers'), desc: T('Jokers in the game.', 'Jokers in het spel.'), min: 0, max: 2, step: 1, def: 2, restart: true },
  ];
  const tuneOf = (o) => Object.fromEntries(TUNE.map((t) => [t.key, Number.isFinite(o && o.tune && o.tune[t.key]) ? o.tune[t.key] : t.def]));

  const rules = {
    setup(rng, options, n) {
      const tune = tuneOf(options);
      const start = +(options && options.start) === 10 ? 10 : 14;
      const pool = [];
      for (let id = 0; id < 104; id++) pool.push(id);
      for (let k = 0; k < tune.jokers; k++) pool.push(JOKER + k);
      rng.shuffle(pool);
      const hands = [];
      for (let i = 0; i < n; i++) hands.push(pool.splice(pool.length - start, start));
      return { n, hands, pool, table: [], opened: new Array(n).fill(false), turn: 0, idle: 0, meld: tune.meld, log: null };
    },
    moves(s) { return rules.result(s) ? [] : [{ d: 1 }]; },
    valid(s, m) {
      if (!m || typeof m !== 'object') return false;
      if (m.d === 1) return Object.keys(m).length === 1;
      return Object.keys(m).length === 1 && check(s, m.t).ok;
    },
    apply(s, m) {
      const p = s.turn, ns = Object.assign({}, s, { hands: s.hands.slice(), turn: (p + 1) % s.n });
      if (m.d) {
        if (s.pool.length) {
          ns.pool = s.pool.slice();
          ns.hands[p] = s.hands[p].concat(ns.pool.pop());
          ns.idle = 0;
          ns.log = { p, a: 'draw' };
        } else {
          ns.idle = (s.idle || 0) + 1;
          ns.log = { p, a: 'pass' };
        }
        return ns;
      }
      const old = new Set(s.table.flat());
      const added = m.t.flat().filter((id) => !old.has(id));
      const gone = new Set(added);
      ns.table = m.t.map(arrange);
      ns.hands[p] = s.hands[p].filter((id) => !gone.has(id));
      ns.opened = s.opened.slice();
      ns.opened[p] = true;
      ns.idle = 0;
      ns.log = { p, a: 'play', ids: added };
      return ns;
    },
    result(s) {
      const out = s.hands.findIndex((hd) => !hd.length);
      if (out >= 0) return { winner: out };
      if (s.idle >= s.n) {
        // the pool is empty and nobody can play: the lowest rack wins
        const pts = s.hands.map((hd) => hd.reduce((v, id) => v + penalty(id), 0));
        const low = Math.min(...pts), who = pts.map((v, i) => (v === low ? i : -1)).filter((i) => i >= 0);
        return { winner: who.length === 1 ? who[0] : -1 };
      }
      return null;
    },
    score: (s, i) => s.hands[i].length,
    ai,
  };

  App.tileRummyRules = { rules, setInfo, check, handSets, layOff, split, borrow, rebuild, ai, arrange, penalty, colOf, numOf, isJ, JOKER };

  /* ---------- against more computers and levels ---------- */
  const CPU = [['Computer', '🤖'], ['Robbie', '🦾'], ['Pixel', '👾']];
  const RIVALS = ['#D6453D', '#3A78C9', '#4E9F5E', '#EE8E33', '#7B5CC8'];
  const LV = [];
  const add = (k, cpus, lvl, start) => { for (let i = 0; i < k; i++) LV.push([cpus, lvl, start]); };
  add(3, 1, '0', 10); add(3, 1, '0', 14); add(4, 1, '1', 14); add(2, 2, '0', 14); add(4, 2, '1', 14);
  add(4, 1, '2', 14); add(3, 3, '1', 14); add(3, 2, '2', 14); add(4, 3, '2', 14);
  const AI_TXT = { 0: T('easy', 'makkelijke'), 1: T('normal', 'normale'), 2: T('hard', 'moeilijke') };
  const levels = {
    count: LV.length,
    worlds: [[T('One on one', 'Eén tegen één'), 1], [T('Three at the table', 'Drie aan tafel'), 11], [T('Full table', 'Volle tafel'), 21]],
    get(n) {
      const [cpus, lvl, start] = LV[Math.max(0, Math.min(LV.length - 1, n - 1))];
      const who = cpus === 1 ? T('the ', 'de ') + AI_TXT[lvl] + ' computer' : cpus + ' ' + AI_TXT[lvl] + ' computers';
      return {
        options: { cpus, ai: lvl, start },
        goal: T('Beat ', 'Win van ') + who + (start === 10 ? T(' (10 tiles)', ' (10 stenen)') : ''),
        stars: (r) => (!r.win ? 0 : r.data && r.data.drawn <= 4 ? 3 : 2),
        starsText: T('Three stars: win and draw at most 4 tiles.', 'Drie sterren: win en pak hoogstens 4 stenen.'),
      };
    },
  };

  /* ---------- extra facts for achievements ---------- */
  let track = null, final = null;
  const seatOf = (info) => { const hs = info.players.map((p, i) => (p.ai || p.remote ? -1 : i)).filter((i) => i >= 0); return hs.length === 1 ? hs[0] : null; };
  function follow(prev, s, info) {
    const me = seatOf(info);
    if (me == null) return;
    if (!track) track = { drawn: 0, moved: 0, last: 0 };
    const L = s.log;
    if (!prev || prev === s || !L || L.p !== me) return;
    if (L.a === 'draw') track.drawn++;
    if (L.a === 'play') {
      const now = {};
      s.table.forEach((set) => { const k = setKey(set); now[k] = (now[k] || 0) + 1; });
      const moved = prev.table.filter((set) => { const k = setKey(set); if (now[k]) { now[k]--; return false; } return true; }).length;
      track.moved = Math.max(track.moved, moved);
      track.last = L.ids.length;
    }
  }
  function collect(ctx, fin) {
    if (!fin) return {};
    const { s, info } = fin, r = info.result || {}, me = seatOf(info);
    const vsAI = info.players.some((p) => p.ai);
    if (me == null) return { vsAI, players: s.n };
    const mine = s.hands[me].reduce((v, id) => v + penalty(id), 0);
    const rank = 1 + s.hands.filter((hd, i) => i !== me && hd.reduce((v, id) => v + penalty(id), 0) < mine).length;
    return { vsAI, players: s.n, won: r.winner === me, rank, drawn: track ? track.drawn : 0, moved: track ? track.moved : 0, last: track ? track.last : 0 };
  }

  /* ---------- art ---------- */
  const K = '#231F2A';
  const O = `stroke="${K}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
  const SYM = [
    (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`,
    (x, y, r) => `<rect x="${x - r * 0.85}" y="${y - r * 0.85}" width="${r * 1.7}" height="${r * 1.7}" rx="${r * 0.2}"/>`,
    (x, y, r) => `<path d="M${x} ${y - r}L${x + r * 1.05} ${y + r * 0.8}H${x - r * 1.05}z"/>`,
    (x, y, r) => `<path d="M${x} ${y - r * 1.1}L${x + r} ${y}L${x} ${y + r * 1.1}L${x - r} ${y}z"/>`,
  ];
  const STAR = 'M12 3.5l2.4 5.2 5.6.6-4.2 3.8 1.2 5.6L12 15.9l-5 2.8 1.2-5.6L4 9.3l5.6-.6z';
  const artTile = (x, n, c) => `<rect x="${x}" y="11" width="11" height="17" rx="2" fill="#FFFCF3" ${O}/>`
    + `<text x="${x + 5.5}" y="21.6" text-anchor="middle" font-family="Nunito, ui-rounded, system-ui, sans-serif" font-weight="900" font-size="9" fill="${COLORS[c]}">${n}</text>`
    + `<g fill="${COLORS[c]}">${SYM[c](x + 5.5, 24.6, 1.6)}</g>`;
  const ART = `<rect x="1" y="1" width="46" height="46" rx="11" fill="#EE8E33" ${O}/>`
    + '<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)"/>'
    + '<ellipse cx="24" cy="40.5" rx="17" ry="2.6" fill="rgba(35,31,42,.24)"/>'
    + artTile(8.5, 6, 1) + artTile(18.5, 7, 0) + artTile(28.5, 8, 3)
    + `<path d="M5 27.5h38l-2.6 9.5H7.6z" fill="#D9A86C" ${O}/><path d="M7 31h34" stroke="#A8743F" stroke-width="1.6" stroke-linecap="round"/>`;

  const game = App.registerBoardGame({
    undo: false,
    id: 'tile-rummy',
    name: T('Tile Rummy', 'Rummy met stenen'),
    cat: 'board',
    by: 'IAMichan',
    added: '2026-12-09',
    desc: T('Lay down runs and groups of number tiles and rearrange the table. Empty your rack first!', 'Leg rijtjes en groepjes met cijferstenen en schuif de tafel om. Wie als eerste zijn rekje leeg heeft, wint!'),
    tags: 'rummy rummikub stenen tiles tegels cijfers numbers runs groups rijtjes rekje',
    icon: '<rect x="2.5" y="5" width="6" height="9" rx="1.2"/><rect x="9" y="5" width="6" height="9" rx="1.2"/><rect x="15.5" y="5" width="6" height="9" rx="1.2"/><path d="M5.5 8v3M12 8v3M18.5 8v3M2 17.5h20l-1.6 3H3.6z"/>',
    art: ART,
    help: T(
      '<p>Everyone starts with 14 tiles: the numbers 1 to 13 in four colours, twice, plus two jokers. Be the first to play all the tiles on your rack.</p>'
      + '<h3>Sets</h3><ul><li><b>Run</b>: three or more consecutive numbers in one colour, such as red 4, 5, 6. A 1 can\'t follow a 13.</li><li><b>Group</b>: three or four tiles of the same number, each in a different colour.</li><li>A <b>joker</b> stands in for any tile.</li></ul>'
      + '<h3>Your turn</h3><p>Tap tiles to pick them, then tap <b>+</b> on a set to add them there, or <b>New set</b> to start a set. Tap <b>Done</b> when every set on the table is valid. Can\'t or won\'t play? Tap <b>Draw a tile</b>: you take one tile from the pool and your turn ends.</p>'
      + '<p>Your <b>first play</b> must be sets from your own rack worth at least 30 points together (a joker counts as the tile it stands for). After that you may also rearrange the table: split runs, move tiles between sets and take jokers, as long as every set is valid at the end of your turn and you played at least one tile of your own. Tiles from the table never go to your rack, so a joker you take must go into another set that turn.</p>'
      + '<p>The first to empty their rack wins. When the pool is empty and nobody can play, the player with the fewest points left on their rack wins (a joker costs 30).</p>'
      + '<p><b>10 tiles</b>: everyone starts with 10 tiles instead of 14, for a shorter game.</p>'
      + '<p>Playing together on one device, hand the device over after your turn so nobody sees anyone else\'s tiles.</p>',
      '<p>Iedereen begint met 14 stenen: de getallen 1 tot en met 13 in vier kleuren, twee keer, plus twee jokers. Speel als eerste alle stenen van je rekje uit.</p>'
      + '<h3>Combinaties</h3><ul><li><b>Rijtje</b>: drie of meer opeenvolgende getallen in één kleur, zoals rood 4, 5, 6. Na een 13 komt geen 1.</li><li><b>Groepje</b>: drie of vier stenen met hetzelfde getal, elk in een andere kleur.</li><li>Een <b>joker</b> vervangt elke steen.</li></ul>'
      + '<h3>Je beurt</h3><p>Tik op stenen om ze te kiezen en tik dan op <b>+</b> bij een combinatie om ze daar neer te leggen, of op <b>Nieuwe combinatie</b>. Tik op <b>Klaar</b> als elke combinatie op tafel klopt. Kun of wil je niet? Tik op <b>Pak een steen</b>: je pakt één steen uit de pot en je beurt is voorbij.</p>'
      + '<p>Je <b>eerste zet</b> moet bestaan uit combinaties van je eigen rekje die samen minstens 30 punten waard zijn (een joker telt als de steen die hij vervangt). Daarna mag je ook de tafel omgooien: rijtjes splitsen, stenen verschuiven en jokers pakken, zolang aan het eind van je beurt elke combinatie klopt en je minstens één eigen steen hebt gelegd. Stenen van tafel gaan nooit naar je rekje, dus een joker die je pakt, moet die beurt in een andere combinatie.</p>'
      + '<p>Wie als eerste zijn rekje leeg heeft, wint. Is de pot leeg en kan niemand meer, dan wint wie de minste punten op zijn rekje heeft (een joker kost 30).</p>'
      + '<p><b>10 stenen</b>: iedereen begint met 10 in plaats van 14 stenen, voor een korter spel.</p>'
      + '<p>Samen op één toestel geef je het toestel na je beurt door, zodat niemand elkaars stenen ziet.</p>'),
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Move between tiles and buttons', 'Ga naar stenen en knoppen') },
      { keys: ['Enter', 'Space'], pad: 'A', touch: T('Tap a tile, then + on a set', 'Tik op een steen en dan op +'), do: T('Pick a tile or put the picked tiles on a set', 'Kies een steen of leg de gekozen stenen bij een combinatie') },
      { keys: 'N', pad: 'X', touch: T('Tap + New set', 'Tik op + Nieuwe combinatie'), do: T('New set from the picked tiles', 'Nieuwe combinatie met de gekozen stenen') },
      { keys: 'E', pad: 'Y', touch: T('Tap Done or Draw a tile', 'Tik op Klaar of Pak een steen'), do: T('Done, or draw a tile', 'Klaar, of pak een steen') },
    ],
    players: { min: 2, max: 4 },
    options: [
      { key: 'start', label: T('Tiles', 'Stenen'), choices: [[14, T('14 tiles', '14 stenen')], [10, T('10 tiles', '10 stenen')]], def: 14 },
    ],
    levels,
    tune: TUNE,
    achievements: [
      { id: 'table', name: T('King of the table', 'Tafelkoning'), desc: T('Beat three computers at once.', 'Win van drie computers tegelijk.'), icon: 'crown', test: (e) => !!(e.data && e.data.vsAI && e.data.won && e.data.players === 4) },
      { id: 'nodraw', name: T('Straight from the rack', 'Zo van het rekje'), desc: T('Win without drawing a single tile.', 'Win zonder één steen te pakken.'), icon: 'starFill', test: (e) => !!(e.data && e.data.won && e.data.drawn === 0) },
      { id: 'juggler', name: T('Juggler', 'Jongleur'), desc: T('Rearrange three or more sets on the table in one turn.', 'Gooi in één beurt drie of meer combinaties op tafel om.'), icon: 'sparkle', test: (e) => !!(e.data && e.data.moved >= 3) },
      { id: 'finale', name: T('Grand finale', 'Grote finale'), desc: T('Go out by playing 6 or more tiles in your last turn.', 'Ga uit door in je laatste beurt 6 of meer stenen te leggen.'), icon: 'flame', test: (e) => !!(e.data && e.data.won && e.data.last >= 6) },
    ],
    rules,
    css: `
    .tr { width: 100%; max-width: 760px; display: flex; flex-direction: column; align-items: center; gap: 12px; position: relative; --tw: 34px; --th: 46px; }
    .tr-bar { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; font-size: 13px; }
    .tr-chip { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px; border-radius: 99px; background: var(--p-cream); border: 2px solid var(--ill-ink); box-shadow: 0 2px 0 rgba(0,0,0,.25); font-weight: 650; color: var(--ill-ink); white-space: nowrap; font-variant-numeric: tabular-nums; }
    .tr-chip.ok { background: #BFE6C6; }
    .tr-table { width: 100%; min-height: 120px; padding: 14px 12px; border-radius: 22px; display: flex; flex-wrap: wrap; gap: 10px 12px; align-content: flex-start; justify-content: center;
      background: radial-gradient(ellipse at 50% 40%, rgba(255,255,255,.08), transparent 70%), radial-gradient(rgba(0,0,0,.08) 1px, transparent 1.4px) 0 0 / 5px 5px, var(--p-felt);
      border: 9px solid var(--p-wood-d); box-shadow: 0 0 0 2px var(--ill-ink), inset 0 0 0 2px var(--ill-ink), inset 0 4px 0 2px rgba(0,0,0,.18), 0 6px 0 2px var(--ill-shadow); outline: 2px solid var(--ill-ink); outline-offset: -2px; }
    .tr-empty { color: #E8F2EA; font-size: 13.5px; align-self: center; text-align: center; padding: 18px 8px; }
    .tr-set { display: flex; align-items: center; gap: 2px; padding: 4px; border-radius: 10px; border: 2px solid transparent; min-width: 0; flex-wrap: wrap; }
    .tr-set.draft { border-color: rgba(255,255,255,.55); border-style: dashed; }
    .tr-set.bad { border-color: #F2C641; border-style: solid; background: rgba(214,69,61,.35); }
    .tr-set.last .tr-t.fresh { box-shadow: 0 0 0 3px #F2C641, 0 3px 0 rgba(35,31,42,.28); }
    .tr-t { width: var(--tw); height: var(--th); flex: none; padding: 0; margin: 0; border-radius: 6px; background: #FFFCF3; border: 2px solid var(--ill-ink); box-shadow: 0 3px 0 rgba(35,31,42,.28);
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; font-family: var(--font); font-weight: 900; font-size: 19px; line-height: 1; color: var(--c); cursor: default;
      transition: transform .15s var(--ease), box-shadow .15s; -webkit-tap-highlight-color: transparent; user-select: none; }
    .tr-t svg { width: 11px; height: 11px; fill: var(--c); }
    .tr-t.joker svg { width: 20px; height: 20px; stroke: var(--ill-ink); stroke-width: 1.4; stroke-linejoin: round; }
    .tr-t.can { cursor: pointer; }
    .tr-t.sel { transform: translateY(-6px); box-shadow: 0 0 0 3px var(--p-yellow), 0 0 0 5px var(--ill-ink), 0 6px 0 3px rgba(35,31,42,.22); }
    .tr-t.in { animation: tr-in .3s var(--ease); }
    .tr-t:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
    .tr-plus { width: 30px; height: var(--th); flex: none; border-radius: 6px; border: 2px dashed rgba(255,255,255,.8); background: rgba(255,255,255,.12); color: #fff; font-size: 20px; font-weight: 800; cursor: pointer; padding: 0; }
    .tr-plus:hover { background: rgba(255,255,255,.24); }
    .tr-new { height: calc(var(--th) + 12px); padding: 0 14px; border-radius: 10px; border: 2px dashed rgba(255,255,255,.8); background: rgba(255,255,255,.12); color: #fff; font-weight: 700; font-size: 13.5px; cursor: pointer; }
    .tr-note { font-size: 14px; color: var(--muted); text-align: center; min-height: 20px; max-width: 560px; }
    .tr-note b { color: var(--ink); }
    .tr-note .warn { color: var(--p-red); font-weight: 650; }
    .tr-rack { width: 100%; min-height: calc(var(--th) + 26px); padding: 10px 10px 14px; border-radius: 14px; display: flex; flex-wrap: wrap; gap: 6px 4px; justify-content: center; align-content: flex-start;
      background: linear-gradient(#EBC48E, #D9A86C); border: 2px solid var(--ill-ink); box-shadow: inset 0 -6px 0 #A8743F, 0 3px 0 var(--ill-ink); }
    .tr-rack.mine .tr-t:not(.can) { filter: brightness(.95); }
    .tr-backs { display: flex; gap: 3px; flex-wrap: wrap; justify-content: center; }
    .tr-back { width: calc(var(--tw) * .6); height: calc(var(--th) * .6); border-radius: 4px; background: #B83A33; border: 2px solid var(--ill-ink); }
    .tr-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; min-height: 34px; }
    .tr-cover { width: 100%; max-width: 420px; padding: 22px; border-radius: 18px; border: 1px dashed var(--line-2); display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; background: var(--surface); }
    .tr-cover .av { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; font-size: 26px; background: color-mix(in srgb, var(--pc) 18%, var(--surface-2)); box-shadow: 0 0 0 3px var(--pc); }
    .tr-cover h3 { margin: 4px 0 0; font-size: 18px; letter-spacing: -.02em; }
    .tr-cover p { margin: 0; color: var(--muted); font-size: 13.5px; }
    @keyframes tr-in { from { transform: translateY(-14px) scale(.9); opacity: 0; } }
    @media (max-width: 480px) { .tr { --tw: 28px; --th: 39px; } .tr-t { font-size: 16px; } .tr-t svg { width: 9px; height: 9px; } .tr-table { padding: 10px 6px; border-width: 7px; } }
    @media (prefers-reduced-motion: reduce) { .tr-t, .tr-t.in { animation: none; transition: none; } }
    `,
    view: {
      mount(el, api) {
        const { h, toast } = api.ctx;
        track = null; final = null;
        const bar = h('div', { class: 'tr-bar' });
        const tableEl = h('div', { class: 'tr-table', role: 'group', 'aria-label': T('Table', 'Tafel') });
        const note = h('div', { class: 'tr-note', 'aria-live': 'polite' });
        const rackEl = h('div', { class: 'tr-rack', role: 'group', 'aria-label': T('Rack', 'Rekje') });
        const actions = h('div', { class: 'tr-actions' });
        const wrap = h('div', { class: 'tr' }, bar, tableEl, note, rackEl, actions);
        el.appendChild(wrap);

        let S = null, I = null, prevS = null, work = null, workFor = null, sel = [], warn = null, badSets = [];
        let viewer = null, coverFor = null, coverTimer = null;
        let sortBy = api.ctx.setting('sort', 'color') === 'number' ? 'number' : 'color';
        const name = (i) => I.players[i].name;

        const seatFixed = (info) => {
          if (info.replay) return null;
          if (info.localSeat != null) return info.localSeat;
          const humans = info.players.map((p, i) => (p.ai ? -1 : i)).filter((i) => i >= 0);
          return humans.length === 1 ? humans[0] : null;
        };
        function tileEl(id, extra) {
          const j = isJ(id);
          const b = h('button', { type: 'button', class: 'tr-t' + (j ? ' joker' : '') + (extra || ''), 'data-k': String(id), 'aria-label': tileName(id),
            style: { '--c': j ? '#7B5CC8' : COLORS[colOf(id)] },
            html: j ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg>` : `<span aria-hidden="true">${numOf(id)}</span><svg viewBox="0 0 12 12" aria-hidden="true">${SYM[colOf(id)](6, 6, 4.4)}</svg>` });
          return b;
        }
        const sortRack = (ids) => ids.slice().sort((a, b) => {
          if (isJ(a) || isJ(b)) return (isJ(a) ? 1 : 0) - (isJ(b) ? 1 : 0) || a - b;
          return sortBy === 'color' ? colOf(a) - colOf(b) || numOf(a) - numOf(b) || a - b : numOf(a) - numOf(b) || colOf(a) - colOf(b) || a - b;
        });

        /* ----- this turn's work: the table and the rack as the player is arranging them ----- */
        function freshWork(seat) {
          work = { table: S.table.map((x) => x.slice()), hand: seat == null ? [] : S.hands[seat].slice() };
          workFor = S; sel = []; warn = null; badSets = [];
        }
        const mine = (seat) => new Set(seat == null ? [] : S.hands[seat]);
        const changed = () => work.table.length !== S.table.length || work.table.some((set, i) => setKey(set) !== setKey(S.table[i]));
        function movable(id, seat) { return mine(seat).has(id) || !!S.opened[seat]; }
        function moveSel(target) {
          const ids = sel.slice();
          if (!ids.length) return;
          const set = new Set(ids);
          let dest = target == null ? null : work.table[target];
          work.table = work.table.map((x) => { const y = x.filter((id) => !set.has(id)); if (x === dest) dest = y; return y; });
          work.hand = work.hand.filter((id) => !set.has(id));
          if (dest) dest.push(...ids); else work.table.push(ids);
          work.table = work.table.filter((x) => x.length).map((x) => (setInfo(x) ? arrange(x) : x));
          sel = []; warn = null; badSets = [];
          api.ctx.sfx.tap();
          draw();
        }
        function backToRack(seat) {
          const own = mine(seat), back = sel.filter((id) => own.has(id) && !work.hand.includes(id));
          if (!back.length) return;
          const set = new Set(back);
          work.table = work.table.map((x) => x.filter((id) => !set.has(id))).filter((x) => x.length).map((x) => (setInfo(x) ? arrange(x) : x));
          work.hand = work.hand.concat(back);
          sel = []; warn = null; badSets = [];
          draw();
        }
        function endTurn(seat) {
          if (!canEdit(seat)) return;
          if (!changed()) { api.move({ d: 1 }); return; }
          const c = check(S, work.table, seat);
          if (c.ok) { api.move({ t: work.table.map(arrange) }); return; }
          api.ctx.sfx.bad();
          badSets = c.bad || [];
          warn = c.why === 'none' ? T('Play at least one tile from your rack, or tap Reset and draw a tile.', 'Leg minstens één steen van je rekje, of tik op Opnieuw en pak een steen.')
            : c.why === 'sets' ? T('The marked sets are not valid. A set is a run in one colour or a group of one number in different colours, with at least 3 tiles.', 'De gemarkeerde combinaties kloppen niet. Een combinatie is een rijtje in één kleur of een groepje van één getal in verschillende kleuren, met minstens 3 stenen.')
              : c.why === 'locked' ? T('Before your first play you can\'t change the sets on the table: lay down new sets from your own rack.', 'Voor je eerste zet mag je niet aan de combinaties op tafel komen: leg nieuwe combinaties van je eigen rekje.')
                : c.why === 'meld' ? T('Your first play must be worth at least ' + S.meld + ' points. Now: ' + c.value + '.', 'Je eerste zet moet minstens ' + S.meld + ' punten waard zijn. Nu: ' + c.value + '.')
                  : T('That is not a valid play.', 'Dat is geen geldige zet.');
          draw();
        }
        let editSeat = null;
        const canEdit = (seat) => !!(I && !I.result && I.myTurn && seat != null && seat === S.turn && api.myTurn());

        function describe() {
          const L = S.log;
          if (!L) return '';
          if (L.a === 'draw') return name(L.p) + T(' draws a tile.', ' pakt een steen.');
          if (L.a === 'pass') return name(L.p) + T(' passes.', ' past.');
          const k = L.ids.length;
          return name(L.p) + T(' plays ' + k + (k === 1 ? ' tile.' : ' tiles.'), ' legt ' + k + (k === 1 ? ' steen.' : ' stenen.'));
        }

        function cover(info) {
          const p = info.players[S.turn];
          rackEl.className = 'tr-rack';
          rackEl.replaceChildren(h('div', { class: 'tr-cover', style: { '--pc': p.color } },
            h('div', { class: 'av' }, App.profile.art(p.avatar) || p.name.charAt(0)),
            h('h3', null, T('Hand the device to ', 'Geef het toestel aan ') + p.name),
            h('p', null, T('Only ' + p.name + ' may look now.', 'Alleen ' + p.name + ' mag nu kijken.')),
            h('button', { class: 'btn primary', onclick: () => { viewer = S.turn; coverFor = null; draw(); } }, T('Show my tiles', 'Toon mijn stenen'))));
          actions.replaceChildren();
        }

        function draw() {
          if (!S || !I) return;
          const over = !!I.result;
          const focusKey = document.activeElement && wrap.contains(document.activeElement) ? document.activeElement.getAttribute('data-k') : null;
          let seat = seatFixed(I);
          let covered = false;
          if (I.replay) seat = S.turn;
          else if (seat == null) {
            if (!over && viewer !== S.turn) {
              if (coverFor !== S.turn) {
                clearTimeout(coverTimer);
                coverFor = S.turn;
                coverTimer = viewer == null ? null : setTimeout(() => { coverTimer = null; viewer = null; draw(); }, 1100);
              }
              if (!coverTimer || viewer == null) covered = true;
            }
            if (!covered) seat = viewer == null ? S.turn : viewer;
          }
          if (seat === -1) seat = null; // watching: nobody's rack
          if (workFor !== S || editSeat !== seat) freshWork(seat);
          editSeat = seat;
          const edit = !covered && canEdit(seat);
          if (!edit && (sel.length || changed())) freshWork(seat);

          // the bar: the pool and the first play
          const chips = [h('span', { class: 'tr-chip' }, T('Pool: ', 'Pot: ') + S.pool.length)];
          if (seat != null && !covered && !S.opened[seat] && !over) {
            const own = mine(seat);
            const v = work.table.filter((set) => set.length && set.every((id) => own.has(id))).reduce((a, set) => a + ((setInfo(set) || { value: 0 }).value), 0);
            chips.push(h('span', { class: 'tr-chip' + (v >= S.meld ? ' ok' : '') }, T('First play: ', 'Eerste zet: ') + v + ' / ' + S.meld));
          }
          bar.replaceChildren(...chips);

          // the table
          const fresh = new Set(S.log && S.log.a === 'play' && S.log.p !== seat ? S.log.ids : []);
          const shown = new Set(workFor === S && prevShown ? prevShown : []);
          const sets = work.table.map((set, i) => {
            const draft = edit && (i >= S.table.length || setKey(set) !== setKey(S.table[i]));
            const box = h('div', { class: 'tr-set' + (draft ? ' draft' : '') + (badSets.includes(i) || (draft && !setInfo(set)) ? ' bad' : '') + (set.some((id) => fresh.has(id)) ? ' last' : ''), role: 'group', 'aria-label': T('Set ', 'Combinatie ') + (i + 1) + (setInfo(set) ? '' : T(', not valid yet', ', klopt nog niet')) });
            const ordered = setInfo(set) ? arrange(set) : set;
            ordered.forEach((id) => {
              const can = edit && movable(id, seat);
              const t = tileEl(id, (can ? ' can' : '') + (sel.includes(id) ? ' sel' : '') + (fresh.has(id) ? ' fresh' : '') + (!shown.has(id) && fresh.has(id) ? ' in' : ''));
              t.setAttribute('aria-pressed', sel.includes(id) ? 'true' : 'false');
              t.disabled = !edit;
              t.onclick = () => {
                if (!edit) return;
                if (!can) { warn = T('Before your first play you can\'t use tiles from the table.', 'Voor je eerste zet mag je geen stenen van tafel gebruiken.'); draw(); return; }
                sel = sel.includes(id) ? sel.filter((x) => x !== id) : sel.concat(id);
                draw();
              };
              box.appendChild(t);
            });
            if (edit && sel.length && !sel.every((id) => set.includes(id))) box.appendChild(h('button', { type: 'button', class: 'tr-plus', 'data-k': 'plus' + i, 'aria-label': T('Put the picked tiles on set ', 'Leg de gekozen stenen bij combinatie ') + (i + 1), onclick: () => moveSel(i) }, '+'));
            return box;
          });
          if (edit && sel.length) sets.push(h('button', { type: 'button', class: 'tr-new', 'data-k': 'new', onclick: () => moveSel(null) }, T('+ New set', '+ Nieuwe combinatie')));
          if (!sets.length) sets.push(h('div', { class: 'tr-empty' }, T('The table is still empty.', 'De tafel is nog leeg.')));
          tableEl.replaceChildren(...sets);
          prevShown = work.table.flat();

          // the rack
          if (covered) { note.textContent = describe(); cover(I); return; }
          if (seat == null) {
            rackEl.className = 'tr-rack';
            rackEl.replaceChildren(h('div', { class: 'tr-backs' }, S.hands[S.turn].map(() => h('span', { class: 'tr-back' }))));
          } else {
            rackEl.className = 'tr-rack' + (edit ? ' mine' : '');
            rackEl.setAttribute('aria-label', T('Rack of ', 'Rekje van ') + name(seat));
            rackEl.replaceChildren(...sortRack(work.hand).map((id) => {
              const t = tileEl(id, (edit ? ' can' : '') + (sel.includes(id) ? ' sel' : ''));
              t.setAttribute('aria-pressed', sel.includes(id) ? 'true' : 'false');
              t.disabled = !edit;
              t.onclick = () => { if (!edit) return; sel = sel.includes(id) ? sel.filter((x) => x !== id) : sel.concat(id); draw(); };
              return t;
            }));
          }

          // the buttons
          const btns = [];
          if (seat != null && !over) {
            btns.push(api.ctx.btn(sortBy === 'color' ? T('Sort: 1 2 3', 'Sorteer: 1 2 3') : T('Sort: colours', 'Sorteer: kleuren'), () => {
              sortBy = sortBy === 'color' ? 'number' : 'color';
              api.ctx.setSetting('sort', sortBy);
              draw();
            }, 'sm tr-sort'));
          }
          if (edit) {
            const own = mine(seat);
            if (sel.some((id) => own.has(id) && !work.hand.includes(id))) btns.push(api.ctx.btn(T('Back to rack', 'Terug naar rekje'), () => backToRack(seat), 'sm tr-back-btn'));
            if (changed() || sel.length) btns.push(api.ctx.btn(T('Reset', 'Opnieuw'), () => { freshWork(seat); draw(); }, 'sm ghost tr-reset', 'restart'));
            const label = changed() ? T('Done', 'Klaar') : S.pool.length ? T('Draw a tile', 'Pak een steen') : T('Pass', 'Passen');
            btns.push(api.ctx.btn(label, () => endTurn(seat), 'primary tr-end'));
          }
          actions.replaceChildren(...btns);

          // the note
          const what = describe();
          if (over) note.textContent = what;
          else if (edit) {
            const todo = warn ? h('span', { class: 'warn' }, warn)
              : sel.length ? h('b', null, T('Tap + on a set, or New set.', 'Tik op + bij een combinatie, of op Nieuwe combinatie.'))
                : changed() ? h('b', null, T('Tap Done when every set is valid.', 'Tik op Klaar als elke combinatie klopt.'))
                  : h('b', null, S.opened[seat] ? T('Your turn: play tiles or draw one.', 'Jij bent: leg stenen of pak er een.') : T('Your turn: lay down ' + S.meld + ' points or draw a tile.', 'Jij bent: leg ' + S.meld + ' punten of pak een steen.'));
            note.replaceChildren(what ? what + ' ' : '', todo);
          } else note.replaceChildren(what ? what + ' ' : '', h('b', null, name(S.turn)), T('\'s turn.', ' is aan zet.'));

          if (focusKey) {
            const f = wrap.querySelector('[data-k="' + focusKey + '"]') || (focusKey === 'new' || focusKey.startsWith('plus') ? actions.querySelector('.tr-end') : null);
            if (f && !f.disabled) f.focus();
          }
        }
        let prevShown = null;
        api.ctx.cleanup(() => clearTimeout(coverTimer));
        api.ctx.input.on('secondary', () => { if (!sel.length || !canEdit(editSeat)) return false; moveSel(null); }, { keys: { n: 'secondary' } });
        api.ctx.input.on('tertiary', () => { if (!canEdit(editSeat)) return false; endTurn(editSeat); }, { keys: { e: 'tertiary' } });

        return {
          render(s, info) {
            S = s; I = info;
            follow(prevS, s, info);
            if (info.over) final = { s, info };
            if (prevS && s !== prevS && !info.over && s.log && s.log.a === 'play' && !prevS.opened[s.log.p] && s.opened[s.log.p] && seatFixed(info) !== s.log.p) {
              toast(info.players[s.log.p].name + T(' has made a first play.', ' heeft een eerste zet gedaan.'));
            }
            draw();
            prevS = s;
          },
        };
      },
    },
  });

  /* Custom finish (data for levels and achievements) and playing against 2 or 3 computers. The engine only knows one
     opponent against the computer; with more computers the game starts as 'together' with computer players, and the
     result is seen from the player's side again here (as in js/games/crazy-eights.js). */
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
      const data = collect(ctx, final);
      if (c.__crowd != null) {
        const w = o.winnerPlayer;
        o.win = o.winner === -1 ? undefined : !!(w && !w.ai);
        o.title = !w ? T('Draw', 'Gelijkspel') : o.win ? T('You won!', 'Gewonnen!') : w.name + T(' wins', ' wint');
        o.text = o.win ? '' : data.rank ? T('You finish ' + data.rank + (['', 'st', 'nd', 'rd'][data.rank] || 'th') + '.', 'Jij eindigt als ' + data.rank + 'e.') : '';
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
        const btn = h('button', { class: 'tb-mode tr-crowd', onclick: () => { root.replaceChildren(); crowd(root, c, ctx, n, +ctx.option('ai', '1')); } },
          App.shell.art ? App.shell.art('robot', 'tb-art') : h('div', { class: 'gi', style: { '--c': 'var(--c-board)' } }, icon('users')),
          h('div', null, h('b', null, T('Against more computers', 'Tegen meer computers')), h('small', null, T('You and ' + n + ' computers at the table', 'Jij en ' + n + ' computers aan tafel'))), icon('arrowR', 'chev'));
        first.after(App.settingsCard([[T('At the table', 'Aan tafel'), pick]]), btn);
      }
    }
    return out;
  };
})(window.App);
