/* Kakuro: cross sums. Every puzzle is generated from ctx.rng with exactly one solution:
   a random symmetric pattern, a random fill (that avoids 2×2 blocks whose digits could shift
   without changing a sum), and a solver that counts solutions. While there are two, a cell where
   they differ is blacked out. All of it counts nodes, never milliseconds, so it stays deterministic. */
(function (App) {
  'use strict';
  const T = App.T;

  const COMBOS = (() => { // COMBOS[k][s] = masks (bits 1..9) of k distinct digits summing to s
    const t = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => []));
    for (let m = 0; m < 512; m++) { let k = 0, s = 0; for (let d = 1; d <= 9; d++) if (m & (1 << (d - 1))) { k++; s += d; } t[k][s].push(m << 1); }
    return t;
  })();
  const pc = (m) => { let c = 0; while (m) { m &= m - 1; c++; } return c; };

  /** Runs of a board of B×B cells (row 0 and column 0 are always black). */
  function runsOf(B, white) {
    const runs = [], ra = new Int16Array(B * B).fill(-1), rd = new Int16Array(B * B).fill(-1);
    for (let r = 0; r < B; r++) for (let c = 0; c < B; c++) {
      const i = r * B + c;
      if (white[i]) continue;
      if (c + 1 < B && white[i + 1]) { const cells = []; for (let k = c + 1; k < B && white[r * B + k]; k++) { ra[r * B + k] = runs.length; cells.push(r * B + k); } runs.push({ clue: i, dir: 0, cells, sum: 0 }); }
      if (r + 1 < B && white[i + B]) { const cells = []; for (let k = r + 1; k < B && white[k * B + c]; k++) { rd[k * B + c] = runs.length; cells.push(k * B + c); } runs.push({ clue: i, dir: 1, cells, sum: 0 }); }
    }
    return { runs, ra, rd };
  }

  /** Finds up to `limit` solutions; n = -1 when the node budget runs out. */
  function solve(B, white, R, limit, budget) {
    const { runs, ra, rd } = R, NN = B * B, cells = [];
    for (let i = 0; i < NN; i++) if (white[i]) cells.push(i);
    const g = new Int8Array(NN), used = new Int32Array(runs.length), rem = runs.map((r) => r.sum), cnt = runs.map((r) => r.cells.length);
    const sols = [];
    let nodes = 0;
    const cand = (ri) => { let m = 0; const u = used[ri], L = COMBOS[cnt[ri]][rem[ri]]; if (!L) return 0; for (let k = 0; k < L.length; k++) if (!(L[k] & u)) m |= L[k]; return m; };
    (function rec() {
      if (sols.length >= limit || ++nodes > budget) return;
      let best = -1, bm = 0, bc = 10;
      for (let k = 0; k < cells.length; k++) {
        const i = cells[k];
        if (g[i]) continue;
        const m = cand(ra[i]) & cand(rd[i]), c = pc(m);
        if (c < bc) { bc = c; best = i; bm = m; if (c <= 1) break; }
      }
      if (best < 0) { sols.push(Array.from(g)); return; }
      if (!bc) return;
      const a = ra[best], d = rd[best];
      for (let v = 1; v <= 9; v++) if (bm & (1 << v)) {
        const b = 1 << v;
        g[best] = v; used[a] |= b; used[d] |= b; rem[a] -= v; rem[d] -= v; cnt[a]--; cnt[d]--;
        rec();
        g[best] = 0; used[a] &= ~b; used[d] &= ~b; rem[a] += v; rem[d] += v; cnt[a]++; cnt[d]++;
        if (sols.length >= limit || nodes > budget) return;
      }
    })();
    return { n: nodes > budget ? -1 : sols.length, sols, nodes };
  }

  /** Black out every white cell in a run of length 1 (keeping symmetry); then check size and connectivity. */
  function tidy(B, white, sym, minWhite) {
    const NN = B * B;
    for (let changed = true; changed;) {
      changed = false;
      for (let i = 0; i < NN; i++) {
        if (!white[i]) continue;
        const h = (white[i - 1] ? 1 : 0) + (i % B < B - 1 && white[i + 1] ? 1 : 0), v = (white[i - B] ? 1 : 0) + (i + B < NN && white[i + B] ? 1 : 0);
        if (!h || !v) { white[i] = 0; white[sym(i)] = 0; changed = true; }
      }
    }
    const cells = []; for (let i = 0; i < NN; i++) if (white[i]) cells.push(i);
    if (cells.length < minWhite) return false;
    const seen = new Uint8Array(NN), st = [cells[0]]; seen[cells[0]] = 1; let cnt = 0;
    while (st.length) {
      const i = st.pop(); cnt++;
      for (const j of [i - 1, i + 1, i - B, i + B]) if (j >= 0 && j < NN && white[j] && !seen[j] && (j === i - 1 || j === i + 1 ? ((j / B) | 0) === ((i / B) | 0) : true)) { seen[j] = 1; st.push(j); }
    }
    return cnt === cells.length;
  }

  /** Random fill: digits 1..9, distinct within each run. */
  function order(rng, bias) {
    const w = [0, 4, 3, 2, 1, 1, 1, 2, 3, 4].map((x) => x ** bias), out = [], pool = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    while (pool.length) {
      let t = 0; for (const d of pool) t += w[d];
      let x = rng.next() * t, k = 0;
      while (k < pool.length - 1 && (x -= w[pool[k]]) >= 0) k++;
      out.push(pool.splice(k, 1)[0]);
    }
    return out;
  }
  /** Could the 2×2 block ending at i be changed by +δ/−δ without changing any sum? Then the puzzle is never unique. */
  function swappable(g, ua, R, i, t, B) {
    const p = g[i - B - 1], q = g[i - B], s = g[i - 1];
    const top = ua[R.ra[i - B]], bot = ua[R.ra[i]] | (1 << t), lef = ua[R.rd[i - 1]], rig = ua[R.rd[i]] | (1 << t);
    const fits = (m, o1, o2, n1, n2) => { const r = m & ~(1 << o1) & ~(1 << o2); return n1 !== n2 && !(r & (1 << n1)) && !(r & (1 << n2)); };
    for (let d = -8; d <= 8; d++) {
      if (!d) continue;
      const P = p + d, Q = q - d, S = s - d, U = t + d;
      if (P < 1 || P > 9 || Q < 1 || Q > 9 || S < 1 || S > 9 || U < 1 || U > 9) continue;
      if (fits(top, p, q, P, Q) && fits(bot, s, t, S, U) && fits(lef, p, s, P, S) && fits(rig, q, t, Q, U)) return true;
    }
    return false;
  }
  function randomFill(B, white, R, rng, bias) {
    const NN = B * B, cells = [], g = new Int8Array(NN), ua = new Int32Array(R.runs.length);
    for (let i = 0; i < NN; i++) if (white[i]) cells.push(i);
    let nodes = 0;
    const ok = (function rec(k) {
      if (k === cells.length) return true;
      if (++nodes > 4000) return false;
      const i = cells[k], a = R.ra[i], d = R.rd[i], digits = order(rng, bias);
      for (const v of digits) {
        const b = 1 << v;
        if ((ua[a] | ua[d]) & b) continue;
        if (white[i - B - 1] && white[i - B] && white[i - 1] && swappable(g, ua, R, i, v, B)) continue;
        g[i] = v; ua[a] |= b; ua[d] |= b;
        if (rec(k + 1)) return true;
        g[i] = 0; ua[a] &= ~b; ua[d] &= ~b;
      }
      return false;
    })(0);
    return ok ? Array.from(g) : null;
  }

  /** Longest run through cell i (across or down). */
  function runLen(B, white, i, step) {
    let k = 1;
    for (let j = i - step; white[j]; j -= step) k++;
    for (let j = i + step; white[j]; j += step) k++;
    return k;
  }

  /** Random symmetric pattern: black cells are added one by one while the grid stays valid. */
  function pattern(B, rng, sym, minWhite, maxRun, target) {
    const NN = B * B, white = new Uint8Array(NN);
    for (let r = 1; r < B; r++) for (let c = 1; c < B; c++) white[r * B + c] = 1;
    let black = 0, fails = 0;
    const interior = (B - 1) * (B - 1);
    while (fails < 60) {
      const cells = [];
      let long = false;
      for (let i = 0; i < NN; i++) if (white[i] && (runLen(B, white, i, 1) > maxRun || runLen(B, white, i, B) > maxRun)) { cells.push(i); long = true; }
      if (!long) {
        if (black >= target * interior) break;
        for (let i = 0; i < NN; i++) if (white[i]) cells.push(i);
      }
      const i = cells[rng.int(cells.length)], copy = white.slice();
      copy[i] = 0; copy[sym(i)] = 0;
      if (tidy(B, copy, sym, minWhite)) { white.set(copy); black = interior - copy.reduce((a, b) => a + b, 0); } else fails++;
    }
    for (let i = 0; i < NN; i++) if (white[i] && (runLen(B, white, i, 1) > maxRun || runLen(B, white, i, B) > maxRun)) return null;
    return white;
  }

  /** Generates a Kakuro with a unique solution. n = interior size (5, 7, 9). */
  function generate(n, rng, opt) {
    const B = n + 1, NN = B * B, o = Object.assign({ black: 0.22, maxRun: 5, bias: 1.5, fills: 1, repairs: 12, minWhite: 0.5, budget: 8000 }, opt);
    const sym = (i) => { const r = (i / B) | 0, c = i % B; return (B - r) * B + (B - c); };
    const minWhite = Math.round(n * n * o.minWhite);
    const same = (i) => i;
    const sums = (R, fill) => R.runs.forEach((ru) => { ru.sum = 0; for (const i of ru.cells) ru.sum += fill[i]; });
    const done = (white, R, fill, attempt) => ({ B, n, white: Array.from(white), solution: fill.map((v, i) => (white[i] ? v : 0)), runs: R.runs.map((r) => ({ clue: r.clue, dir: r.dir, cells: r.cells, sum: r.sum })), attempt });
    for (let attempt = 0; attempt < 60; attempt++) {
      const white = pattern(B, rng, sym, minWhite, o.maxRun, o.black);
      if (!white) continue;
      let R = runsOf(B, white), fill = null, s = null;
      for (let f = 0; f < o.fills; f++) {
        const g = randomFill(B, white, R, rng, o.bias);
        if (!g) continue;
        fill = g; sums(R, fill);
        s = solve(B, white, R, 2, o.budget);
        if (s.n === 1) return done(white, R, fill, attempt);
        if (s.n < 0) break;
      }
      if (!fill || !s || s.n < 0) continue;
      for (let k = 0; k < o.repairs; k++) {
        const [x, y] = s.sols, diff = [];
        for (let i = 0; i < NN; i++) if (white[i] && x[i] !== y[i]) diff.push(i);
        let fixed = false;
        for (const i of rng.shuffle(diff)) {
          const copy = white.slice(); copy[i] = 0;
          if (tidy(B, copy, same, minWhite)) { white.set(copy); fixed = true; break; }
        }
        if (!fixed) break;
        R = runsOf(B, white); sums(R, fill);
        s = solve(B, white, R, 2, o.budget);
        if (s.n === 1) return done(white, R, fill, attempt);
        if (s.n < 0) break;
      }
    }
    return null;
  }

  /** Size per level and generator settings per size (tuned to stay well under 100 ms on a desktop). */
  const LV = { easy: [5, T('Easy', 'Makkelijk')], normal: [7, T('Normal', 'Normaal')], hard: [9, T('Hard', 'Moeilijk')] };
  const GEN = { 5: { black: 0.14, minWhite: 0.5 }, 6: { black: 0.14, minWhite: 0.5 }, 7: { black: 0.14, minWhite: 0.5 }, 8: { black: 0.16, minWhite: 0.45 }, 9: { black: 0.16, minWhite: 0.45 } };
  /** Always returns a puzzle: if a run of attempts fails, try again with looser settings (same rng, so still deterministic). */
  function make(n, rng) {
    const base = Object.assign({ maxRun: 5 }, GEN[n]);
    return generate(n, rng, base) || generate(n, rng, Object.assign({}, base, { maxRun: 4, minWhite: 0.4 })) || generate(n, rng, { black: 0.2, maxRun: 3, minWhite: 0.3, repairs: 30 });
  }
  /** Target time in seconds for three stars. */
  const PAR = { 5: 75, 6: 120, 7: 180, 8: 300, 9: 420 };
  const LEVELS = [5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 7, 7, 7, 7, 7, 7, 7, 7, 8, 8, 8, 8, 8, 8, 8, 8, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9];
  const sizeName = (n) => (n <= 6 ? 'easy' : n <= 8 ? 'normal' : 'hard');
  function kakuroLevel(n, t3, limit) {
    const t2 = t3 * 2, options = { n, level: sizeName(n) };
    if (limit) options.limit = limit;
    return {
      options,
      goal: limit ? T('Solve ' + (n === 8 ? 'an ' : 'a ') + n + '×' + n + ' Kakuro within ' + App.fmtTime(limit), 'Los een kakuro van ' + n + '×' + n + ' op binnen ' + App.fmtTime(limit))
        : T('Solve ' + (n === 8 ? 'an ' : 'a ') + n + '×' + n + ' Kakuro', 'Los een kakuro van ' + n + '×' + n + ' op'),
      stars: (r) => (r.hints ? 1 : r.score <= t3 ? 3 : r.score <= t2 ? 2 : 1),
      starsText: T('Stars without hints: ', 'Sterren zonder hints: ') + '3★ ≤ ' + App.fmtTime(t3) + ' · 2★ ≤ ' + App.fmtTime(t2),
    };
  }
  /* Endless levels (after the fixed 40): 9×9 with now and then an 8×8, the three-star time shrinking from the fixed levels'
     par towards two thirds of it, and every other level a time limit that shrinks from 3 towards 2 times that par. */
  function endlessLevel(k) {
    const G = App.levels, n = k % 4 === 0 ? 8 : 9, t3 = Math.round(G.grow(k, PAR[n], PAR[n] * 2 / 3, 40) / 5) * 5;
    return [n, t3, k % 2 === 0 ? Math.round(G.grow(k, PAR[n] * 3, PAR[n] * 2, 40) / 15) * 15 : 0];
  }

  /* Sandbox values (docs/game-contract.md, "Tune"). The size is an offset on the level, kept within the 5×5 to 9×9 the
     generator is tuned for (the levels use all of them), so generating stays fast and every puzzle has one solution. */
  const sign = (v) => (v > 0 ? '+' + v : String(v));
  const TUNE = [
    { key: 'size', name: T('Grid size', 'Roostergrootte'), desc: T('Rows and columns more or fewer than the level (5×5 to 9×9).', 'Rijen en kolommen meer of minder dan het niveau (5×5 tot 9×9).'), min: -2, max: 2, step: 1, def: 0, restart: true, fmt: sign },
    { key: 'reveal', name: T('Head start', 'Voorsprong'), desc: T('Part of the white squares already filled in at the start.', 'Deel van de witte vakjes dat aan het begin al is ingevuld.'), min: 0, max: 0.6, step: 0.05, def: 0, restart: true, fmt: (v) => Math.round(v * 100) + '%' },
    { key: 'mis', name: T('Mistakes allowed', 'Toegestane fouten'), desc: T('One more and the game is over.', 'Eén meer en het spel is voorbij.'), min: 0, max: 11, step: 1, def: 11, fmt: (v) => (v >= 11 ? '∞' : String(v)) },
    { key: 'limit', name: T('Time limit', 'Tijdslimiet'), min: 0, max: 1800, step: 30, def: 0, restart: true, fmt: (v) => (v ? App.fmtTime(v) : T('None', 'Geen')) },
    { key: 'marks', name: T('Show wrong digits', 'Foute cijfers tonen'), desc: T('Wrong digits turn red.', 'Foute cijfers worden rood.'), min: 0, max: 1, step: 1, def: 1, fmt: (v) => (v ? T('On', 'Aan') : T('Off', 'Uit')) },
  ];

  /** Digit combinations for a run of `len` cells with sum `sum` that contain all digits in mask `has`. */
  function combos(len, sum, has) {
    const out = [];
    for (const m of (COMBOS[len] && COMBOS[len][sum]) || []) if ((m & has) === has) { const d = []; for (let v = 1; v <= 9; v++) if (m & (1 << v)) d.push(v); out.push(d); }
    return out;
  }

  /* ---------- Explained hints: the easiest logical step (App.hintCoach in js/shell/assist.js) ----------
     From the digits on the board alone, easiest first: the last open square of a sum (what is left over), a sum that can
     be made in only one way crossing another, a digit every way to make a sum needs that fits in only one square, and
     the one digit two crossing sums both allow. Every step is sound, so on a board without mistakes it is always right.
     Returns { i, d, name, nudge, text, zone, why, goal }. */
  const kkCap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  const kkDigits = (m) => { const d = []; for (let v = 1; v <= 9; v++) if (m & (1 << v)) d.push(v); return d; };
  const kkList = (a) => (a.length < 2 ? String(a[0]) : a.slice(0, -1).join(', ') + T(' and ', ' en ') + a[a.length - 1]);
  function kkSteps(B, W, runs, grid) {
    const NN = B * B, ALL = 1022, ra = Array(NN).fill(-1), rd = Array(NN).fill(-1);
    runs.forEach((r, k) => r.cells.forEach((i) => { (r.dir ? rd : ra)[i] = k; }));
    const info = runs.map((r) => {
      const open = r.cells.filter((i) => !grid[i]), used = r.cells.reduce((m, i) => m | (grid[i] ? 1 << grid[i] : 0), 0);
      const have = r.cells.reduce((t, i) => t + (grid[i] || 0), 0), rem = r.sum - have;
      const list = ((COMBOS[open.length] || [])[rem] || []).filter((m) => !(m & used));
      return { open, used, have, rem, list, allowed: list.reduce((m, x) => m | x, 0), required: list.length ? list.reduce((m, x) => m & x, ALL) : 0 };
    });
    const allowed = (k) => (k < 0 ? ALL : info[k].allowed);
    const cand = (i) => allowed(ra[i]) & allowed(rd[i]);
    const rName = (k) => (runs[k].dir ? T(`the down sum ${runs[k].sum}`, `de verticale som ${runs[k].sum}`) : T(`the across sum ${runs[k].sum}`, `de horizontale som ${runs[k].sum}`));
    const opts = (k) => {
      const L = info[k].list;
      return L.length <= 3 ? L.map((m) => kkDigits(m).join(' + ')).join(T(' or ', ' of ')) : T(`the digits ${kkList(kkDigits(info[k].allowed))}`, `de cijfers ${kkList(kkDigits(info[k].allowed))}`);
    };
    const phrase = (k) => {
      const x = info[k], r = runs[k];
      if (x.open.length === r.cells.length) return x.list.length === 1
        ? T(`${kkCap(rName(k))} in ${r.cells.length} squares can only be ${opts(k)}.`, `${kkCap(rName(k))} in ${r.cells.length} vakjes kan alleen ${opts(k)} zijn.`)
        : T(`${kkCap(rName(k))} in ${r.cells.length} squares can be ${opts(k)}.`, `${kkCap(rName(k))} in ${r.cells.length} vakjes kan ${opts(k)} zijn.`);
      return T(`${kkCap(rName(k))} still needs ${x.rem} in ${x.open.length} open squares: ${opts(k)}.`, `${kkCap(rName(k))} heeft nog ${x.rem} nodig in ${x.open.length} lege vakjes: ${opts(k)}.`);
    };
    const opens = runs.flatMap((r, k) => info[k].open).filter((i, j, a) => a.indexOf(i) === j);
    for (let k = 0; k < runs.length; k++) { // the last open square of a sum
      const x = info[k];
      if (x.open.length !== 1 || x.rem < 1 || x.rem > 9) continue;
      const i = x.open[0], d = x.rem;
      if (!(cand(i) & (1 << d))) continue;
      return { i, d, name: T('Last square', 'Laatste vakje'), zone: runs[k].cells, why: [runs[k].clue, ...runs[k].cells.filter((j) => grid[j])], goal: [i],
        nudge: T(`Look at ${rName(k)}: only one square is still open.`, `Kijk naar ${rName(k)}: er is nog maar één vakje open.`),
        text: T(`${kkCap(rName(k))}: the other squares already add up to ${x.have}, so the last one is ${runs[k].sum} − ${x.have} = ${d}.`, `${kkCap(rName(k))}: de andere vakjes zijn samen al ${x.have}, dus het laatste is ${runs[k].sum} − ${x.have} = ${d}.`) };
    }
    const cross = (i, name, nudge) => {
      const a = ra[i], dn = rd[i], d = kkDigits(cand(i))[0];
      return { i, d, name, nudge, zone: [...(a >= 0 ? runs[a].cells : []), ...(dn >= 0 ? runs[dn].cells : [])], why: [a, dn].filter((k) => k >= 0).map((k) => runs[k].clue), goal: [i],
        text: [a, dn].filter((k) => k >= 0).map(phrase).concat(T(`The only digit both allow here is ${d}.`, `Het enige cijfer dat ze hier allebei toelaten is de ${d}.`)).join(' ') };
    };
    for (const i of opens) { // a sum with only one way to make it, crossing another
      if (pc(cand(i)) !== 1) continue;
      const k = [ra[i], rd[i]].find((x) => x >= 0 && info[x].list.length === 1);
      if (k == null) continue;
      return cross(i, T('Unique sum', 'Unieke som'), T(`Look at ${rName(k)}: in how many ways can you make it?`, `Kijk naar ${rName(k)}: op hoeveel manieren kun je die maken?`));
    }
    for (let k = 0; k < runs.length; k++) { // a digit every way needs, that fits in only one square
      const x = info[k];
      if (x.open.length < 2 || !x.list.length) continue;
      for (const d of kkDigits(x.required & ~x.used)) {
        const at = x.open.filter((i) => cand(i) & (1 << d));
        if (at.length !== 1) continue;
        const i = at[0], others = x.open.filter((j) => j !== i);
        const crossing = others.map((j) => (runs[k].dir ? ra[j] : rd[j])).filter((c) => c >= 0);
        return { i, d, name: T('Required digit', 'Verplicht cijfer'), zone: runs[k].cells, why: [runs[k].clue, ...crossing.map((c) => runs[c].clue)], goal: [i],
          nudge: T(`Look at ${rName(k)}: which digit must it contain, and where can that go?`, `Kijk naar ${rName(k)}: welk cijfer moet erin, en waar kan dat heen?`),
          text: T(`Every way to make ${x.rem} in ${x.open.length} squares uses a ${d} (${opts(k)}). The other open squares of ${rName(k)} can’t take a ${d} because of the sums that cross them, so it goes here.`,
            `Elke manier om ${x.rem} te maken in ${x.open.length} vakjes gebruikt een ${d} (${opts(k)}). De andere lege vakjes van ${rName(k)} kunnen geen ${d} hebben door de sommen die ze kruisen, dus hij komt hier.`) };
      }
    }
    for (const i of opens) { // two crossing sums that allow one digit only
      if (pc(cand(i)) !== 1 || ra[i] < 0 || rd[i] < 0) continue;
      return cross(i, T('Crossing sums', 'Kruisende sommen'), T(`Look where ${rName(ra[i])} and ${rName(rd[i])} cross.`, `Kijk waar ${rName(ra[i])} en ${rName(rd[i])} elkaar kruisen.`));
    }

    /* Nothing direct: narrow down what each open square can still take, one explained elimination at a time (at most
       eight), until a square has one digit left or a needed digit fits in one square only. */
    const C = new Map(opens.map((i) => [i, cand(i)]));
    const fits = (cells, m) => { // can the digits of m go in these cells, one each?
      const ds = kkDigits(m);
      if (ds.length !== cells.length) return false;
      const usedD = new Set();
      return (function rec(x) {
        if (x === cells.length) return true;
        for (const d of ds) if (!usedD.has(d) && C.get(cells[x]) & (1 << d)) { usedD.add(d); if (rec(x + 1)) return true; usedD.delete(d); }
        return false;
      })(0);
    };
    const feasible = (k) => info[k].list.filter((m) => fits(info[k].open, m));
    const optsOf = (L) => L.map((m) => kkDigits(m).join(' + ')).join(T(' or ', ' of '));
    function single() {
      for (const i of opens) if (pc(C.get(i)) === 1) return { i, d: kkDigits(C.get(i))[0], runs: [ra[i], rd[i]].filter((k) => k >= 0),
        text: T(`Now ${kkDigits(C.get(i))[0]} is the only digit this square can still take.`, `Nu is de ${kkDigits(C.get(i))[0]} het enige cijfer dat dit vakje nog kan hebben.`) };
      for (let k = 0; k < runs.length; k++) {
        const x = info[k];
        if (x.open.length < 2) continue;
        const F = feasible(k);
        if (!F.length) continue;
        for (const d of kkDigits(F.reduce((m, y) => m & y, ALL) & ~x.used)) {
          const at = x.open.filter((i) => C.get(i) & (1 << d));
          if (at.length === 1) return { i: at[0], d, runs: [k],
            text: T(`Now every way left for ${rName(k)} uses a ${d}, and only this square can still take it.`, `Nu gebruikt elke manier die nog over is voor ${rName(k)} een ${d}, en alleen dit vakje kan die nog hebben.`) };
        }
      }
      return null;
    }
    function* eliminations() {
      for (let k = 0; k < runs.length; k++) { // ways to make a sum that no longer fit its squares
        const x = info[k];
        if (x.open.length < 2) continue;
        const F = feasible(k);
        if (!F.length || F.length === x.list.length) continue;
        const keep = F.reduce((m, y) => m | y, 0), el = x.open.filter((i) => C.get(i) & ~keep).map((i) => [i, C.get(i) & ~keep]);
        if (el.length) yield { k, elims: el, why: [runs[k].clue, ...x.open],
          nudge: T(`Look at ${rName(k)}: which ways to make it still fit its squares?`, `Kijk naar ${rName(k)}: welke manieren om die te maken passen nog in de vakjes?`),
          text: T(`${kkCap(rName(k))} can’t be ${optsOf(x.list.filter((m) => !F.includes(m)))}: those digits don’t fit in its open squares. That leaves ${optsOf(F)}.`,
            `${kkCap(rName(k))} kan geen ${optsOf(x.list.filter((m) => !F.includes(m)))} zijn: die cijfers passen niet in de lege vakjes. Dan blijft ${optsOf(F)} over.`) };
      }
      for (let k = 0; k < runs.length; k++) { // a digit that would leave the rest of a sum unfillable
        const x = info[k];
        if (x.open.length < 2) continue;
        const F = feasible(k);
        for (const i of x.open) {
          const rest = x.open.filter((j) => j !== i);
          const bad = kkDigits(C.get(i)).filter((d) => !F.some((m) => m & (1 << d) && fits(rest, m & ~(1 << d))));
          if (!bad.length) continue;
          const m = bad.reduce((a, d) => a | (1 << d), 0);
          yield { k, elims: [[i, m]], why: [runs[k].clue, ...rest], i,
            nudge: T(`Look at ${rName(k)}: what can this square still be?`, `Kijk naar ${rName(k)}: wat kan dit vakje nog zijn?`),
            text: T(`If this square in ${rName(k)} held ${bad.join(T(' or ', ' of '))}, the other open squares couldn’t make up the rest with what they can still take, so it can’t.`,
              `Als dit vakje in ${rName(k)} een ${bad.join(T(' or ', ' of '))} had, konden de andere lege vakjes de rest niet maken met wat ze nog kunnen hebben, dus dat kan niet.`) };
        }
      }
    }
    const take = (e, sign) => e.elims.forEach(([i, m]) => C.set(i, sign > 0 ? C.get(i) & ~m : C.get(i) | m));
    const chain = [];
    let s = null;
    for (let depth = 0; depth < 8 && !s; depth++) {
      let first = null;
      for (const e of eliminations()) { // prefer an elimination that gives a single straight away
        if (!first) first = e;
        take(e, 1);
        s = single();
        if (s) { chain.push(e); break; }
        take(e, -1);
      }
      if (!first) return null;
      if (!s) { take(first, 1); chain.push(first); }
    }
    if (!s) return null;
    const why = new Set();
    chain.forEach((e) => e.why.forEach((i) => why.add(i)));
    s.runs.forEach((k) => why.add(runs[k].clue));
    why.delete(s.i);
    const zone = new Set();
    s.runs.concat(chain[0].k).forEach((k) => runs[k].cells.forEach((i) => zone.add(i)));
    return { i: s.i, d: s.d, name: T('Narrowing down', 'Wegstrepen'), zone: [...zone], why: [...why], goal: [s.i], chain: chain.map((e) => e.elims),
      nudge: chain[0].nudge, text: chain.map((e) => e.text).concat(s.text).join(' ') };
  }

  const css = `
  .pad button.pen { outline: 3px solid var(--hi, #F2C641); outline-offset: -4px; }
  .kakuro { --kk-line: color-mix(in srgb, var(--ill-ink) 25%, var(--p-paper)); --kk-sh: var(--ill-shadow); display: grid; grid-template-columns: repeat(var(--b), 1fr); width: min(100%, 470px); aspect-ratio: 1; border: 2px solid var(--ill-ink); border-radius: 6px; overflow: hidden; background: var(--ill-ink); gap: 1px; color: var(--ill-ink);
    box-shadow: 0 4px 0 var(--kk-sh), 6px 8px 0 -2px var(--p-cream), 6px 8px 0 0 var(--ill-ink); margin-bottom: 8px; user-select: none; -webkit-user-select: none; }
  [data-theme="dark"] .kakuro { --kk-sh: rgba(0, 0, 0, .55); }
  .kakuro > div { position: relative; display: grid; place-items: center; min-width: 0; }
  .kakuro .kakuro-blk { background: color-mix(in srgb, var(--ill-ink) 88%, var(--p-navy)); }
  .kakuro .kakuro-clue { background: linear-gradient(to top right, transparent calc(50% - .6px), color-mix(in srgb, var(--p-paper) 45%, transparent) 50%, transparent calc(50% + .6px)), color-mix(in srgb, var(--ill-ink) 88%, var(--p-navy)); }
  .kakuro .kakuro-clue b { position: absolute; font-size: calc(var(--cs) * .3); font-weight: 700; line-height: 1; color: var(--p-paper); font-variant-numeric: tabular-nums; padding: 1px 2px; border-radius: 3px; }
  .kakuro .kakuro-clue .kakuro-a { top: 9%; right: 7%; }
  .kakuro .kakuro-clue[data-hx] { outline-color: var(--hi, #F2C641); }
  .kakuro .kakuro-clue .kakuro-d { bottom: 9%; left: 7%; }
  .kakuro .kakuro-clue b.on { background: var(--p-yellow); color: var(--ill-ink); }
  .kakuro .kakuro-clue b.ok { color: var(--p-green); }
  .kakuro .kakuro-clue b.on.ok { color: var(--ill-ink); }
  .kakuro .kakuro-w { background: var(--p-paper); cursor: pointer; font-size: calc(var(--cs) * .58); font-weight: 560; color: var(--p-blue); font-family: ui-rounded, "SF Pro Rounded", var(--font); transition: background .12s; }
  .kakuro .kakuro-run { background: color-mix(in srgb, var(--p-yellow) 22%, var(--p-paper)); }
  .kakuro .kakuro-sel { background: color-mix(in srgb, var(--p-yellow) 62%, var(--p-paper)); box-shadow: inset 0 0 0 2px var(--ill-ink); }
  .kakuro .kakuro-err { color: var(--p-red); text-decoration: underline wavy var(--p-red) 1.5px; text-underline-offset: 3px; }
  .kakuro .kakuro-dup { color: var(--p-red); }
  .kakuro .kakuro-flash { animation: kakuro-flash .55s ease-out; }
  @keyframes kakuro-flash { 0% { background: color-mix(in srgb, var(--p-green) 45%, var(--p-paper)); } }
  .kakuro .kakuro-notes { display: grid; grid-template-columns: repeat(3, 1fr); width: 100%; height: 100%; padding: 1px; }
  .kakuro .kakuro-notes span { display: grid; place-items: center; font-size: calc(var(--cs) * .22); line-height: 1; color: #8A8273; font-weight: 600; font-family: var(--font); }
  .kakuro-combo { width: min(100%, 470px); min-height: 44px; display: flex; flex-direction: column; gap: 2px; font-size: 13px; color: var(--ink-2); margin: 0 0 8px; }
  .kakuro-combo div { display: flex; flex-wrap: wrap; gap: 4px 6px; align-items: baseline; }
  .kakuro-combo b { font-variant-numeric: tabular-nums; color: var(--ink); min-width: 4.2em; }
  .kakuro-combo span { padding: 0 6px; border-radius: 6px; background: var(--surface-2); font-variant-numeric: tabular-nums; letter-spacing: .04em; }
  .kakuro-combo span.kakuro-x { opacity: .4; text-decoration: line-through; }
  .kakuro-combo .kakuro-none { color: var(--muted); }
  .kakuro-tools .btn.on { background: var(--accent); color: var(--accent-ink); }
  .g-bar .stat.warn b { color: var(--p-red); }
  `;

  /* ---------- Make: a kakuro of your own (js/core/creator.js) ----------
     data: { v: 1, n: 4..9 (white area n×n), white: [(n+1)² of 0/1; row 0 and column 0 are black], sol: [(n+1)² digits, 0 on black] }
     The sums follow from the digits. The check: runs of 2 or more, no digit twice in a run, and exactly one solution. */
  const MK_SIZES = [5, 6, 7, 8, 9];
  const MK_BUDGET = 100000;
  const symOf = (B) => (i) => { const r = (i / B) | 0, c = i % B; return r && c ? (B - r) * B + (B - c) : i; };
  const setSums = (R, fill) => R.runs.forEach((ru) => { ru.sum = 0; for (const i of ru.cells) ru.sum += fill[i]; });
  /** A layout to start with: a symmetric pattern like the generator makes (always the same per size). */
  function mkLayout(n, rng) {
    const B = n + 1, o = GEN[n] || GEN[7];
    for (let k = 0; k < 30; k++) { const w = pattern(B, rng, symOf(B), Math.round(n * n * o.minWhite), 5, o.black); if (w) return Array.from(w); }
    return Array.from({ length: B * B }, (_, i) => (i >= B && i % B ? 1 : 0));
  }
  /** What breaks the rules: white squares in runs of 1, digits twice in a run, empty white squares. */
  function problems(B, white, sol) {
    const R = runsOf(B, white), short = new Set(), dup = new Set();
    let empty = 0;
    for (let i = 0; i < B * B; i++) if (white[i] && !sol[i]) empty++;
    for (const ru of R.runs) {
      if (ru.cells.length < 2) ru.cells.forEach((i) => short.add(i));
      const seen = {};
      for (const i of ru.cells) { const v = sol[i]; if (!v) continue; if (seen[v] != null) { dup.add(i); dup.add(seen[v]); } else seen[v] = i; }
    }
    return { R, short, dup, empty };
  }
  function validKakuro(d) {
    if (!d || typeof d !== 'object' || !Number.isInteger(d.n) || d.n < 4 || d.n > 9) return [T('The grid must be 4×4 to 9×9.', 'Het rooster moet 4×4 tot 9×9 zijn.')];
    const B = d.n + 1, NN = B * B;
    if (!Array.isArray(d.white) || d.white.length !== NN || !d.white.every((x) => x === 0 || x === 1)
      || !Array.isArray(d.sol) || d.sol.length !== NN || !d.sol.every((x) => Number.isInteger(x) && x >= 0 && x <= 9)
      || d.white.some((x, i) => x && (i < B || i % B === 0))) return [T('This kakuro is damaged.', 'Deze kakuro is beschadigd.')];
    const e = [], p = problems(B, d.white, d.sol), k = d.white.filter(Boolean).length;
    if (k < 4) e.push(T('Make at least 4 white squares.', 'Maak minstens 4 witte vakjes.'));
    if (p.short.size) e.push(T('Every white square needs a white neighbour across and down: runs of at least 2 (marked in red).', 'Elk wit vakje heeft een witte buur nodig, horizontaal en verticaal: reeksen van minstens 2 (rood gemarkeerd).'));
    if (p.dup.size) e.push(T('A digit appears twice in one run (marked in red).', 'Een cijfer staat twee keer in één reeks (rood gemarkeerd).'));
    if (p.empty) e.push(T(`Put a digit in every white square (${p.empty} still empty), or tap “Fill digits”.`, `Zet een cijfer in elk wit vakje (nog ${p.empty} leeg), of tik op “Cijfers invullen”.`));
    return e;
  }
  function solveKakuro(d) {
    const B = d.n + 1, R = runsOf(B, d.white), fill = d.sol.map((v, i) => (d.white[i] ? v : 0));
    setSums(R, fill);
    const s = solve(B, d.white, R, 2, MK_BUDGET);
    if (s.n < 0) return { count: -1 };
    if (s.n < 2) return { count: s.n };
    const [a, b] = s.sols, at = [];
    for (let i = 0; i < B * B; i++) if (d.white[i] && a[i] !== b[i]) at.push(i);
    return { count: 2, at, other: a.join() === fill.join() ? b : a,
      msg: T(`More than one solution: the digits in the ${at.length} marked squares can be swapped without changing a sum. Change a digit there, add a black square, or tap “Fill digits”.`,
        `Meer dan één oplossing: de cijfers in de ${at.length} gemarkeerde vakjes kunnen wisselen zonder dat een som verandert. Verander daar een cijfer, maak een vakje zwart of tik op “Cijfers invullen”.`) };
  }
  function fromData(d) {
    if (validKakuro(d).length || solveKakuro(d).count !== 1) return null;
    const B = d.n + 1, R = runsOf(B, d.white), solution = d.sol.map((v, i) => (d.white[i] ? v : 0));
    setSums(R, solution);
    return { n: d.n, B, white: d.white.slice(), solution, runs: R.runs.map((r) => ({ clue: r.clue, dir: r.dir, cells: r.cells, sum: r.sum })) };
  }
  /** New digits for the whole layout, the first fill with exactly one solution (or the last try). */
  function fillDigits(B, white, rng) {
    const R = runsOf(B, white);
    let last = null;
    for (let t = 0; t < 40; t++) {
      const g = randomFill(B, white, R, rng, 1.5);
      if (!g) continue;
      last = g; setSums(R, g);
      if (solve(B, white, R, 2, 20000).n === 1) return { sol: g, unique: true };
    }
    return last ? { sol: last, unique: false } : null;
  }

  function kakuroEditor(root, ed) {
    const { h } = ed;
    const d = ed.data, n = d.n, B = n + 1, NN = B * B, sym = symOf(B);
    let tab = ed.setting('mk-tab', 'layout'), mirror = ed.setting('mk-sym', true), sel = d.white.indexOf(1), paint = null, amb = [];
    const undo = [];
    const board = h('div', { class: 'kakuro board kk-mk-board', role: 'grid', 'aria-label': 'Kakuro', style: { '--b': B } });
    const cells = Array.from({ length: NN }, (_, i) => { const el = h('div', { dataset: { i } }); board.appendChild(el); return el; });
    const fit = () => { const w = board.clientWidth; if (w) board.style.setProperty('--cs', (w / B) + 'px'); };
    if (window.ResizeObserver) { const ro = new ResizeObserver(fit); ro.observe(board); ed.cleanup(() => ro.disconnect()); }
    const pad = h('div', { class: 'pad kk-mk-pad', style: { gridTemplateColumns: 'repeat(10, 1fr)' } });
    for (let k = 1; k <= 9; k++) pad.appendChild(h('button', { 'aria-label': String(k), onclick: () => put(k) }, String(k)));
    pad.appendChild(h('button', { 'aria-label': T('Erase', 'Wis'), onclick: () => put(0) }, App.icon('erase')));
    const status = h('p', { class: 'pg-note kk-mk-status', 'aria-live': 'polite' });
    const tools = h('div', { class: 'kk-mk-tools' });
    const randomPuzzle = () => { const p = make(n, App.makeRng(App.randomSeed())); if (p) edit(() => { d.white = p.white.slice(); d.sol = p.solution.slice(); }); App.sfx.good(); };
    const newLayout = () => edit(() => { d.white = mkLayout(n, App.makeRng(App.randomSeed())); d.sol = Array(NN).fill(0); });

    const snap = () => { undo.push([d.white.slice(), d.sol.slice()]); if (undo.length > 200) undo.shift(); };
    const changed = () => { amb = []; ed.change(); render(); };
    function edit(fn) { snap(); fn(); changed(); }
    function setCell(i, w) {
      for (const j of mirror ? [i, sym(i)] : [i]) { d.white[j] = w; if (!w) d.sol[j] = 0; }
    }
    function put(x) {
      if (tab !== 'digits' || sel < 0 || !d.white[sel] || d.sol[sel] === x) return;
      edit(() => { d.sol[sel] = x; });
      App.sfx.tap();
      if (x) { const next = step(sel, 0, 1); if (next !== sel && !d.sol[next]) sel = next; render(); }
    }
    ed.on(board, 'pointerdown', (e) => {
      const t = e.target.closest('.kk-mk-board > div');
      if (!t) return;
      const i = +t.dataset.i;
      if (tab === 'digits') { if (d.white[i]) { sel = i; render(); } return; }
      if (i < B || i % B === 0) return;
      e.preventDefault();
      snap();
      paint = d.white[i] ? 0 : 1;
      setCell(i, paint); render(); App.sfx.tap();
    });
    ed.on(window, 'pointermove', (e) => {
      if (paint == null) return;
      const el = document.elementFromPoint(e.clientX, e.clientY), t = el && el.closest && el.closest('.kk-mk-board > div');
      if (!t) return;
      const i = +t.dataset.i;
      if (i < B || i % B === 0 || d.white[i] === paint) return;
      setCell(i, paint); render();
    });
    const up = () => { if (paint == null) return; paint = null; changed(); };
    ed.on(window, 'pointerup', up);
    ed.on(window, 'pointercancel', up);
    function step(from, dr, dc) {
      let r = (from / B) | 0, c = from % B;
      for (;;) { r += dr; c += dc; if (r < 1 || c < 1 || r >= B || c >= B) return from; if (d.white[r * B + c]) return r * B + c; }
    }
    ed.keys((e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) { if ((e.metaKey || e.ctrlKey) && e.key === 'z') doUndo(); return; }
      if (tab !== 'digits') return;
      if (/^[1-9]$/.test(e.key)) put(+e.key);
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') put(0);
      else if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        const [dr, dc] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
        sel = step(sel, dr, dc); render();
      }
    });
    function doUndo() { const u = undo.pop(); if (!u) return; d.white = u[0]; d.sol = u[1]; changed(); }
    function render() {
      const p = problems(B, d.white, d.sol), runs = p.R.runs;
      if (sel < 0 || !d.white[sel]) sel = d.white.indexOf(1);
      const selRuns = sel >= 0 ? [p.R.ra[sel], p.R.rd[sel]] : [];
      cells.forEach((el, i) => {
        if (d.white[i]) {
          el.className = 'kakuro-w' + (tab === 'digits' && selRuns.includes(p.R.ra[i]) || tab === 'digits' && selRuns.includes(p.R.rd[i]) ? ' kakuro-run' : '') + (tab === 'digits' && i === sel ? ' kakuro-sel' : '')
            + (p.short.has(i) || p.dup.has(i) ? ' kk-mk-bad' : '') + (amb.includes(i) ? ' kk-mk-amb' : '');
          el.textContent = d.sol[i] || '';
          el.setAttribute('aria-label', d.sol[i] ? String(d.sol[i]) : T('empty', 'leeg'));
          return;
        }
        const a = runs.findIndex((r) => r.clue === i && r.dir === 0), dn = runs.findIndex((r) => r.clue === i && r.dir === 1);
        const sum = (k) => (runs[k].cells.every((c) => d.sol[c]) ? runs[k].cells.reduce((s, c) => s + d.sol[c], 0) : '?');
        el.className = a < 0 && dn < 0 ? 'kakuro-blk' : 'kakuro-clue';
        el.replaceChildren(...(a >= 0 ? [h('b', { class: 'kakuro-a' + (selRuns.includes(a) && tab === 'digits' ? ' on' : '') }, sum(a))] : []), ...(dn >= 0 ? [h('b', { class: 'kakuro-d' + (selRuns.includes(dn) && tab === 'digits' ? ' on' : '') }, sum(dn))] : []));
        el.removeAttribute('aria-label');
      });
      board.classList.toggle('kk-mk-layout', tab === 'layout');
      const k = d.white.filter(Boolean).length;
      status.textContent = T(`${k} white squares · ${runs.length} sums`, `${k} witte vakjes · ${runs.length} sommen`) + (p.empty ? T(` · ${p.empty} without a digit`, ` · ${p.empty} zonder cijfer`) : '');
    }
    function fill() {
      const p = problems(B, d.white, d.sol);
      if (p.short.size || d.white.filter(Boolean).length < 4) { App.toast(T('First fix the layout: runs of at least 2.', 'Maak eerst de indeling af: reeksen van minstens 2.')); return; }
      const r = fillDigits(B, d.white, App.makeRng(App.randomSeed()));
      if (!r) { App.toast(T('These runs are hard to fill. Add a black square in the longest runs.', 'Deze reeksen zijn lastig te vullen. Zet een zwart vakje in de langste reeksen.')); return; }
      edit(() => { d.sol = r.sol.map((v, i) => (d.white[i] ? v : 0)); });
      App.toast(r.unique ? T('New digits: exactly one solution', 'Nieuwe cijfers: precies één oplossing') : T('No digits with one solution found: add a black square where the squares are marked, and try again.', 'Geen cijfers met één oplossing gevonden: zet een zwart vakje waar vakjes gemarkeerd zijn en probeer opnieuw.'));
      App.sfx.good();
    }
    function renderTools() {
      pad.hidden = tab !== 'digits';
      if (tab === 'layout') tools.replaceChildren(ed.panel(T('Layout', 'Indeling'),
        status,
        ed.hint(T('Tap or drag to make squares white or black. The sums go in the black squares next to the white runs.', 'Tik of sleep om vakjes wit of zwart te maken. De sommen komen in de zwarte vakjes naast de witte reeksen.')),
        ed.tools(
          ed.btn(T('Undo', 'Ongedaan'), doUndo, '', 'undo'),
          ed.btn(T('Fill digits', 'Cijfers invullen'), fill, '', 'bulb')),
        ed.toggle(T('Symmetric', 'Symmetrisch'), mirror, (x) => { mirror = x; ed.setSetting('mk-sym', x); })));
      else tools.replaceChildren(ed.panel(T('Digits', 'Cijfers'),
        status,
        ed.hint(T('Tap a white square and pick its digit: you are writing the solution. The sums follow by themselves; after the check, yellow squares can still be swapped.', 'Tik op een wit vakje en kies het cijfer: je schrijft de oplossing. De sommen volgen vanzelf; na de controle kunnen gele vakjes nog wisselen.')),
        ed.tools(
          ed.btn(T('Undo', 'Ongedaan'), doUndo, '', 'undo'),
          ed.btn(T('Fill digits', 'Cijfers invullen'), fill, '', 'bulb'),
          ed.btn(T('Clear digits', 'Cijfers wissen'), () => edit(() => { d.sol = Array(NN).fill(0); }), 'ghost', 'x'))));
    }
    ed.onCheck((res) => { const s = res.solve; amb = s && s.count === 2 && s.at ? s.at : []; render(); });
    const tabs = ed.seg([['layout', T('Layout', 'Indeling')], ['digits', T('Digits', 'Cijfers')]], tab, (v) => { tab = v; ed.setSetting('mk-tab', v); renderTools(); render(); });
    root.append(h('div', { class: 'kk-mk' },
      h('div', { class: 'kk-mk-main' }, tabs, board, pad),
      h('div', { class: 'kk-mk-side' }, tools,
        ed.panel(T('Start from a random kakuro', 'Begin met een willekeurige kakuro'),
          ed.tools(
            ed.btn(T('Random', 'Willekeurig'), randomPuzzle, '', 'restart'),
            ed.btn(T('New layout', 'Nieuwe indeling'), newLayout, 'ghost', 'restart'))))));
    renderTools(); render(); fit();
  }
  function thumbKakuro(d) {
    const B = d.n + 1, s = 44 / B;
    let out = '<rect x="2" y="2" width="44" height="44" fill="#22324F"/>';
    d.white.forEach((w, i) => { if (w) out += `<rect x="${(2 + (i % B) * s + 0.5).toFixed(2)}" y="${(2 + ((i / B) | 0) * s + 0.5).toFixed(2)}" width="${(s - 1).toFixed(2)}" height="${(s - 1).toFixed(2)}" fill="#FBF6EA"/>`; });
    return out + '<rect x="2" y="2" width="44" height="44" rx="2" fill="none" stroke="#231F2A" stroke-width="2"/>';
  }
  const CREATE = {
    check: 'unique',
    sizes: MK_SIZES.map((n) => [n, n + '×' + n]),
    blank: (n) => { n = MK_SIZES.includes(+n) ? +n : 7; return { v: 1, n, white: mkLayout(n, App.makeRng(9173 + n)), sol: Array((n + 1) * (n + 1)).fill(0) }; },
    editor: kakuroEditor,
    validate: validKakuro,
    solve: solveKakuro,
    summary: (d) => T(`${d.n}×${d.n} · ${d.white.filter(Boolean).length} squares`, `${d.n}×${d.n} · ${d.white.filter(Boolean).length} vakjes`),
    thumb: thumbKakuro,
    css: `
    .kk-mk { display: flex; flex-direction: column; gap: 16px; align-items: center; width: 100%; }
    .kk-mk-main { display: flex; flex-direction: column; align-items: center; gap: 12px; width: 100%; max-width: 470px; }
    .kk-mk-board { touch-action: none; margin-inline: auto; }
    .kk-mk-board.kk-mk-layout > div { cursor: pointer; }
    .kk-mk-board .kakuro-w.kk-mk-bad { background: color-mix(in srgb, var(--p-red) 28%, var(--p-paper)); color: var(--p-red); }
    .kk-mk-board .kakuro-w.kk-mk-amb { background: color-mix(in srgb, var(--p-yellow) 60%, var(--p-paper)); }
    .kk-mk-board .kakuro-w.kk-mk-amb.kakuro-sel { box-shadow: inset 0 0 0 2px var(--ill-ink); }
    .kk-mk-side, .kk-mk-tools { display: flex; flex-direction: column; gap: 14px; width: 100%; max-width: 470px; }
    .kk-mk-pad { width: 100%; }
    .kk-mk-pad[hidden] { display: none; }
    .kk-mk-pad svg { width: 20px; height: 20px; }
    .kk-mk-status { margin: 0; font: 850 15px var(--round); color: var(--ink); font-variant-numeric: tabular-nums; }
    @container mk-stage (min-width: 740px) {
      .kk-mk { display: grid; grid-template-columns: minmax(0, 470px) minmax(240px, 300px); justify-content: center; align-items: start; gap: 22px; }
    }
    `,
  };

  App.register({
    id: 'kakuro',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-08', what: T('Make your own puzzles in the editor and share them in the gallery.', 'Maak je eigen puzzels in de editor en deel ze in de galerij.') },
      { by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls. Zen mode: play without a clock or a way to fail. Undo in the top bar.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing. Zen-modus: spelen zonder klok en zonder te kunnen verliezen. Ongedaan maken in de bovenbalk.') },
      { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with the grid size, a head start, mistakes allowed, a time limit and red marks.', 'Zandbak: speel met de roostergrootte, een voorsprong, toegestane fouten, een tijdslimiet en rode markeringen.') },
      { by: 'IAMichan', date: '2026-12-09', what: T('Hints explain themselves: first where to look, then why (from the last square of a sum to crossing sums), then the digit.', 'Hints leggen zichzelf uit: eerst waar je moet kijken, dan waarom (van het laatste vakje van een som tot kruisende sommen), dan het cijfer.') },
      { by: 'IAMichan', date: '2026-12-11', what: T('Endless levels after the last level, each a little harder.', 'Eindeloze levels na het laatste level, telkens iets moeilijker.') }],
    tune: TUNE,
    name: T('Kakuro', 'Kakuro'),
    cat: 'logic',
    desc: T('Cross sums: fill the white cells so every run adds up to its clue, without repeating a digit.', 'Kruissommen: vul de witte vakjes zo dat elke reeks optelt tot zijn som, zonder een cijfer te herhalen.'),
    tags: 'kakuro cross sums kruissommen sommen rekenen number logic puzzle',
    daily: true,
    score: { unit: 'time', better: 'min' },
    zen: { hide: ['time', 'mis'] }, // Zen: no clock and no mistake count (Kakuro has no fail state)
    undo: true, hints: { explain: true }, // the shell's Undo and Hint buttons; hints explain the step
    icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17"/><path d="M3.5 3.5l5.7 5.7"/><path d="M15.5 7h3"/>',
    art: '<rect x="1" y="1" width="46" height="46" rx="11" fill="#7B5CC8" stroke="#231F2A" stroke-width="2"/><path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)"/>' +
      '<ellipse cx="24" cy="41.5" rx="15" ry="2.6" fill="rgba(35,31,42,.24)"/>' +
      '<rect x="8" y="8" width="32" height="32" rx="3" fill="#FBF6EA" stroke="#231F2A" stroke-width="2"/>' +
      '<path d="M8 11a3 3 0 0 1 3-3h7.7v10.7H8zM29.3 18.7H40v10.7H29.3zM8 29.3h10.7V40H11a3 3 0 0 1-3-3z" fill="#22324F"/>' +
      '<path d="M18.7 8v32M29.3 8v32M8 18.7h32M8 29.3h32" stroke="#231F2A" stroke-width="1.5"/>' +
      '<path d="M8 8l10.7 10.7M29.3 18.7L40 29.4M8 29.3l10.7 10.7" stroke="#FBF6EA" stroke-width="1" opacity=".6"/>' +
      '<path d="M13.2 11.3h2.4l-1.6 2.4" fill="none" stroke="#F2C641" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M10.6 15.2h1.9a1 1 0 0 1 0 2h-1.9" fill="none" stroke="#F2C641" stroke-width="1.3" stroke-linecap="round"/>' +
      '<path d="M22.4 11.4c1.6-1 3.2.1 2.3 1.6l-2.3 3h3" fill="none" stroke="#3A78C9" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M33.4 10.6v5.6M31.6 11.9l1.8-1.3" fill="none" stroke="#3A78C9" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<rect x="19.4" y="19.4" width="9.2" height="9.2" fill="#F2C641" opacity=".55"/>' +
      '<path d="M23.9 21.4v5.6M21.6 23.8h4.6" stroke="#231F2A" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M22.6 32.2c2.6-.8 3.8 1.6 1.6 2.6 2.6.2 2.2 3.6-.6 3.2" fill="none" stroke="#3A78C9" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M35.6 32v6M33.2 36h3.8M33.3 36l2.3-4" fill="none" stroke="#3A78C9" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    bestLabel: (s) => { const v = s.get('best:normal', null); return v != null ? App.fmtTime(v) : null; },
    controls: [
      { keys: 'Arrows', pad: 'dpad', touch: T('Tap a cell', 'Tik op een vakje'), do: T('Choose a cell', 'Kies een vakje') },
      { keys: '1-9', touch: T('Tap a digit', 'Tik op een cijfer'), do: T('Write a digit', 'Cijfer invullen') },
      { pad: ['LT', 'RT'], do: T('Choose a digit on the pad', 'Kies een cijfer op het toetsenblok') },
      { pad: 'A', do: T('Write that digit', 'Dat cijfer invullen') },
      { keys: ['Backspace', '0'], pad: 'X', touch: T('Tap Erase', 'Tik op Wis'), do: T('Erase', 'Wissen') },
      { keys: 'N', pad: 'Y', touch: T('Tap Notes', 'Tik op Notities'), do: T('Notes on or off', 'Notities aan of uit') },
      { keys: 'C', touch: T('Tap Combos', 'Tik op Combi’s'), do: T('Show the combinations', 'Combinaties tonen') },
      { keys: 'Ctrl+Z', pad: 'LB', touch: T('Tap the Undo button', 'Tik op Ongedaan maken'), do: T('Undo', 'Ongedaan maken') },
    ],
    help: T(`<p>Fill every white cell with a digit from 1 to 9. The number in a dark cell is a clue: the digits in the run to its <b>right</b> (top number) or <b>below</b> it (bottom number) must add up to it.</p>
      <p>A digit can appear only once in each run. Every puzzle has exactly one solution.</p>
      <h3>How to play</h3><ul>
      <li>Tap a cell, then a digit on the number pad. The runs through that cell and their clues light up.</li>
      <li><b>Combos</b> lists the digit sets that fit those runs. A run of 2 with sum 3 can only be 1 and 2!</li>
      <li>Use <b>Notes</b> to pencil in candidates. <b>Hint</b> first shows where to look, then explains why, then fills in the cell.</li>
      <li>On a keyboard: digits, arrow keys, Backspace, N for notes and C for combos.</li></ul>
      <p>Your time counts. In the <b>levels</b> the grids grow from 5×5 to 9×9: fast and without hints earns three stars.</p>`,
    `<p>Vul elk wit vakje met een cijfer van 1 tot en met 9. Het getal in een donker vakje is een som: de cijfers in de reeks <b>rechts</b> ervan (bovenste getal) of <b>eronder</b> (onderste getal) moeten daar samen op uitkomen.</p>
      <p>Een cijfer mag maar één keer in elke reeks staan. Elke puzzel heeft precies één oplossing.</p>
      <h3>Zo speel je</h3><ul>
      <li>Tik op een vakje en dan op een cijfer. De reeksen door dat vakje en hun sommen lichten op.</li>
      <li><b>Combi’s</b> toont welke cijfersets in die reeksen passen. Een reeks van 2 met som 3 kan alleen 1 en 2 zijn!</li>
      <li>Met <b>Notities</b> zet je kandidaten neer. <b>Hint</b> wijst eerst aan waar je moet kijken, legt dan uit waarom en vult daarna het vakje in.</li>
      <li>Op een toetsenbord: cijfers, pijltjes, Backspace, N voor notities en C voor combi’s.</li></ul>
      <p>Je tijd telt. In de <b>levels</b> groeien de roosters van 5×5 naar 9×9: snel en zonder hints levert drie sterren op.</p>`),
    css,
    create: CREATE,
    levels: {
      count: LEVELS.length,
      worlds: [[T('Warm-up', 'Opwarmen'), 1], [T('Getting there', 'Op dreef'), 7], [T('Classic', 'Klassiek'), 13], [T('Advanced', 'Gevorderd'), 21], ['Expert', 29]],
      get: (k) => kakuroLevel(LEVELS[k - 1], PAR[LEVELS[k - 1]], 0),
      endless: (k) => kakuroLevel(...endlessLevel(k)),
    },
    achievements: [
      { id: 'clean', name: T('Clean sums', 'Zuivere sommen'), desc: T('Solve a 9×9 Kakuro without mistakes and without hints.', 'Los een kakuro van 9×9 op zonder fouten en zonder hints.'), icon: 'check', test: (e) => e.win && e.hints === 0 && e.data && e.data.n === 9 && e.data.mistakes === 0 },
      { id: 'quick', name: T('Quick maths', 'Snelle rekenaar'), desc: T('Solve a 7×7 Kakuro within 3 minutes.', 'Los een kakuro van 7×7 op binnen 3 minuten.'), icon: 'bolt', test: (e) => e.win && e.data && e.data.n === 7 && e.score <= 180 },
      { id: 'head', name: T('All in your head', 'Uit het hoofd'), desc: T('Solve a 9×9 Kakuro without opening Combos.', 'Los een kakuro van 9×9 op zonder Combi’s te openen.'), icon: 'bulb', test: (e) => e.win && e.data && e.data.n === 9 && e.data.combos === false },
      { id: 'w25', name: T('Sum total', 'Opgeteld'), desc: T('Solve 25 Kakuros.', 'Los 25 kakuro’s op.'), icon: 'trophy', test: () => App.records('kakuro').get('stat:solved', 0) >= 25 },
    ],

    mount(root, ctx) {
      const { h } = ctx;
      const isLevel = ctx.mode === 'level';
      const custom = ctx.custom ? fromData(ctx.custom) : null; // Make: a kakuro someone made themselves
      if (ctx.custom && !custom) { root.append(ctx.placeholder({ big: true, alert: true, art: 'x', text: T('This kakuro is damaged and cannot be played.', 'Deze kakuro is beschadigd en kan niet gespeeld worden.') })); return; }
      const level = custom ? sizeName(custom.n) : isLevel ? ctx.option('level', 'easy') : ctx.option('level', 'normal');
      const free = !custom && !isLevel; // the Sandbox values only change a normal round
      const n = custom ? custom.n : isLevel ? ctx.option('n', 5) : Math.min(9, Math.max(5, (LV[level] ? LV[level][0] : 7) + ctx.tune('size')));
      const reveal = free ? ctx.tune('reveal') : 0, limit = free ? ctx.tune('limit') : isLevel && !ctx.zen && 'limit' in (ctx.session.options || {}) ? ctx.option('limit', 0) : 0; // endless levels can have a time limit
      let st = ctx.load();
      if (custom) st = { seed: ctx.seed, n, level, B: custom.B, white: custom.white, solution: custom.solution, runs: custom.runs, grid: Array(custom.B * custom.B).fill(0), notes: Array(custom.B * custom.B).fill(0), mistakes: 0, hints: 0, time: 0, combos: false };
      else if (!st || st.done || st.n !== n || st.level !== level || st.seed !== ctx.seed || (ctx.sandbox && st.tk !== reveal + ':' + limit)) {
        const p = make(n, ctx.rng);
        st = { seed: ctx.seed, n, level, B: p.B, white: p.white, solution: p.solution, runs: p.runs, grid: Array(p.B * p.B).fill(0), notes: Array(p.B * p.B).fill(0), mistakes: 0, hints: 0, time: 0, combos: false };
        if (ctx.sandbox) st.tk = reveal + ':' + limit; // a Sandbox round restarts when its values change
        if (reveal) { // a head start: drawn only when asked, so the normal game draws the same numbers; always leaves a square open
          const ws = ctx.range(p.B * p.B).filter((i) => p.white[i]);
          ctx.shuffle(ws).slice(0, Math.min(ws.length - 1, Math.round(ws.length * reveal))).forEach((i) => { st.grid[i] = p.solution[i]; });
        }
      }
      const B = st.B, NN = B * B, W = st.white, runs = st.runs;
      const ra = Array(NN).fill(-1), rd = Array(NN).fill(-1);
      runs.forEach((r, k) => r.cells.forEach((i) => { (r.dir ? rd : ra)[i] = k; }));
      const whites = W.map((w, i) => (w ? i : -1)).filter((i) => i >= 0);
      let sel = whites[0], notesMode = false, showCombos = ctx.setting('combos', n <= 5);
      const undo = [];

      const bar = ctx.bar([{ key: 'lv', label: T('Grid', 'Rooster'), value: n + '×' + n }, { key: 'time', label: limit ? T('Left', 'Nog') : T('Time', 'Tijd'), value: limit ? ctx.fmtTime(limit) : '0:00' }, { key: 'mis', label: T('Mistakes', 'Fouten'), value: st.mistakes }]);
      let ready = false;
      const timer = ctx.timer((s) => {
        if (!limit) { bar.set('time', ctx.fmtTime(s)); return; }
        bar.set('time', ctx.fmtTime(Math.max(0, limit - s)));
        if (s >= limit && !st.done && ready) lose(T('Time’s up', 'Tijd is op'), T('You had ' + ctx.fmtTime(limit) + '.', 'Je had ' + ctx.fmtTime(limit) + '.'));
      });
      timer.reset(st.time);
      const persist = () => { st.time = timer.get(); ctx.save(st); };

      const seg = isLevel || custom ? null : ctx.optionSeg('level', Object.entries(LV).map(([k, x]) => [k, x[1] + ' · ' + x[0] + '×' + x[0]]), 'normal');
      const board = h('div', { class: 'kakuro board', role: 'grid', 'aria-label': 'Kakuro', style: { '--b': B } });
      const clueEls = {};
      const cells = Array.from({ length: NN }, (_, i) => {
        let d;
        if (W[i]) d = h('div', { class: 'kakuro-w', role: 'gridcell', onclick: () => { sel = i; render(); } });
        else {
          const a = runs.findIndex((r) => r.clue === i && r.dir === 0), dn = runs.findIndex((r) => r.clue === i && r.dir === 1);
          if (a < 0 && dn < 0) d = h('div', { class: 'kakuro-blk' });
          else {
            d = h('div', { class: 'kakuro-clue' });
            if (a >= 0) d.append(clueEls[a] = h('b', { class: 'kakuro-a', title: T('Across', 'Horizontaal') }, runs[a].sum));
            if (dn >= 0) d.append(clueEls[dn] = h('b', { class: 'kakuro-d', title: T('Down', 'Verticaal') }, runs[dn].sum));
          }
        }
        board.appendChild(d);
        return d;
      });
      const fit = () => { const w = board.clientWidth; if (w) board.style.setProperty('--cs', (w / B) + 'px'); };
      if (window.ResizeObserver) { const ro = new ResizeObserver(fit); ro.observe(board); ctx.cleanup(() => ro.disconnect()); }

      const comboEl = h('div', { class: 'kakuro-combo', 'aria-live': 'polite' });
      const pad = h('div', { class: 'pad', style: { gridTemplateColumns: 'repeat(9, 1fr)' } });
      ctx.range(9).forEach((k) => pad.appendChild(h('button', { 'aria-label': String(k + 1), onclick: () => input(k + 1) }, String(k + 1))));
      const notesBtn = ctx.btn(T('Notes', 'Notities'), () => { notesMode = !notesMode; notesBtn.classList.toggle('on', notesMode); }, '', 'pencil');
      const comboBtn = ctx.btn(T('Combos', 'Combi’s'), () => { showCombos = !showCombos; ctx.setSetting('combos', showCombos); if (showCombos) st.combos = true; render(); persist(); }, '', 'chart');
      const tools = h('div', { class: 'g-row kakuro-tools' }, ctx.btn(T('Erase', 'Wis'), () => input(0), '', 'erase'), notesBtn, comboBtn);
      ctx.onUndo(doUndo);
      // explained hints (js/shell/assist.js): where to look, then why, then fill it in; a mistake on the board comes first
      const coach = App.hintCoach(ctx, {
        cell: (i) => cells[i],
        key: () => st.grid.join(),
        counted: () => { st.hints++; persist(); },
        find() {
          if (st.done) return null;
          const bad = whites.find((i) => st.grid[i] && st.grid[i] !== st.solution[i]);
          if (bad != null) {
            const k = ra[bad] >= 0 ? ra[bad] : rd[bad];
            return { name: T('A mistake', 'Een fout'), zone: runs[k].cells, why: [], goal: [bad], apply: () => place(bad),
              nudge: T('Something in the marked sum isn’t right yet.', 'Er klopt iets nog niet in de gemarkeerde som.'),
              text: T(`The ${st.grid[bad]} in this square isn’t right, so it has to go: the ${st.solution[bad]} belongs here. Hints only reason from correct digits, so this comes first.`, `De ${st.grid[bad]} in dit vakje klopt niet en moet weg: hier hoort de ${st.solution[bad]}. Hints redeneren alleen vanuit goede cijfers, dus dit gaat voor.`) };
          }
          const s = kkSteps(B, W, runs, st.grid);
          if (s) s.apply = () => place(s.i);
          return s;
        },
        reveal: () => { const i = whites.find((k) => st.grid[k] !== st.solution[k]); return st.done || i == null ? null : { goal: [i], apply: () => place(i) }; },
      });
      ctx.onHint(hint);
      if (showCombos) st.combos = true;

      const runMask = (k) => runs[k].cells.reduce((m, i) => m | (st.grid[i] ? 1 << st.grid[i] : 0), 0);
      const runDone = (k) => runs[k].cells.every((i) => st.grid[i] === st.solution[i]);
      function render() {
        const a = ra[sel], d = rd[sel];
        cells.forEach((el, i) => {
          if (!W[i]) return;
          const x = st.grid[i];
          el.className = 'kakuro-w';
          if (ra[i] === a || rd[i] === d) el.classList.add('kakuro-run');
          if (i === sel) el.classList.add('kakuro-sel');
          if (x && x !== st.solution[i] && ctx.tune('marks')) el.classList.add('kakuro-err');
          if (x) el.textContent = x;
          else if (st.notes[i]) el.replaceChildren(h('div', { class: 'kakuro-notes' }, ctx.range(9).map((k) => h('span', null, st.notes[i] & (1 << (k + 1)) ? k + 1 : ''))));
          else el.textContent = '';
          el.setAttribute('aria-label', x ? String(x) : T('empty', 'leeg'));
        });
        for (const k in clueEls) { clueEls[k].classList.toggle('on', +k === a || +k === d); clueEls[k].classList.toggle('ok', runDone(+k)); }
        comboBtn.classList.toggle('on', showCombos);
        comboEl.replaceChildren(...(showCombos ? [a, d].map((k, j) => {
          const r = runs[k], list = combos(r.cells.length, r.sum, 0), ok = combos(r.cells.length, r.sum, runMask(k)).map(String);
          return h('div', null, h('b', null, (j ? '↓ ' : '→ ') + r.sum + ' / ' + r.cells.length),
            list.length > 8 ? h('span', { class: 'kakuro-none' }, ok.length + T(' combinations', ' combinaties')) : list.map((c) => h('span', { class: ok.includes(String(c)) ? '' : 'kakuro-x' }, c.join(''))));
        }) : [h('div', { class: 'kakuro-none' }, T('Tip: tap Combos to see which digits fit the selected runs.', 'Tip: tik op Combi’s om te zien welke cijfers in de gekozen reeksen passen.'))]));
        const mis = free ? ctx.tune('mis') : 11;
        bar.set('mis', mis < 11 ? st.mistakes + '/' + mis : st.mistakes);
        ctx.canUndo(undo.length > 0 && !st.done);
        coach.check();
      }

      function input(x) {
        if (st.done || sel < 0) return;
        timer.start();
        undo.push({ i: sel, v: st.grid[sel], n: st.notes[sel] });
        if (x === 0) { st.grid[sel] = 0; st.notes[sel] = 0; }
        else if (notesMode && !st.grid[sel]) { st.notes[sel] ^= 1 << x; ctx.sfx.tap(); }
        else if (st.grid[sel] === x) st.grid[sel] = 0;
        else {
          st.grid[sel] = x; st.notes[sel] = 0;
          if (x !== st.solution[sel]) { st.mistakes++; ctx.sfx.bad(); ctx.vibrate(25); }
          else {
            ctx.sfx.tap();
            for (const k of [ra[sel], rd[sel]]) for (const i of runs[k].cells) st.notes[i] &= ~(1 << x);
            for (const k of [ra[sel], rd[sel]]) if (runDone(k)) runs[k].cells.forEach((i, j) => ctx.timeout(() => { cells[i].classList.remove('kakuro-flash'); void cells[i].offsetWidth; cells[i].classList.add('kakuro-flash'); }, j * 30));
          }
        }
        render(); persist();
        const mis = free ? ctx.tune('mis') : 11;
        if (mis < 11 && st.mistakes > mis) { lose(T('Too many mistakes', 'Te veel fouten'), !mis ? T('Not a single mistake was allowed.', 'Je mocht geen enkele fout maken.') : T('You could make ' + mis + (mis === 1 ? ' mistake.' : ' mistakes.'), 'Je mocht ' + mis + (mis === 1 ? ' fout' : ' fouten') + ' maken.')); return; }
        checkWin();
      }
      /** Only in the Sandbox: too many mistakes or out of time. */
      function lose(title, text) {
        if (st.done) return;
        st.done = true; timer.stop();
        ctx.clearSave();
        ctx.finish({ win: false, score: limit || timer.get(), hints: st.hints, data: { n, level, mistakes: st.mistakes, combos: !!st.combos }, title, text, stats: [[T('Time', 'Tijd'), ctx.fmtTime(timer.get())], [T('Mistakes', 'Fouten'), st.mistakes]] });
      }
      function doUndo() { const u = undo.pop(); if (!u || st.done) return; st.grid[u.i] = u.v; st.notes[u.i] = u.n; sel = u.i; render(); persist(); }
      function hint() { return st.done ? false : coach.hint(); }
      /** Puts the right digit in square i (a hint's last step). */
      function place(i) {
        if (st.done) return;
        sel = i;
        if (st.grid[i] === st.solution[i]) { render(); return; }
        const keep = notesMode; notesMode = false; input(st.solution[i]); notesMode = keep;
      }
      function checkWin() {
        if (!whites.every((i) => st.grid[i] === st.solution[i])) return;
        st.done = true; timer.stop();
        const t = timer.get();
        const nb = !isLevel && !custom && st.hints === 0 && ctx.setBest(level, t, 'min');
        ctx.setStat('solved', ctx.stat('solved', 0) + 1);
        ctx.clearSave();
        ctx.timeout(() => ctx.finish({ win: true, score: t, hints: st.hints, data: { n, level, mistakes: st.mistakes, combos: !!st.combos }, title: T('Kakuro solved', 'Kakuro opgelost'),
          text: T('Every sum adds up.', 'Alle sommen kloppen.'), stats: [[T('Time', 'Tijd'), ctx.fmtTime(t), nb], [T('Mistakes', 'Fouten'), st.mistakes], ['Hints', st.hints]] }), 450);
      }
      /** Next white cell from `from` in direction (dr, dc), skipping dark cells. */
      function step(from, dr, dc) {
        let r = (from / B) | 0, c = from % B;
        for (;;) {
          r += dr; c += dc;
          if (r < 1 || c < 1 || r >= B || c >= B) return from;
          if (W[r * B + c]) return r * B + c;
        }
      }

      ctx.keys((e) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return; // Ctrl/Cmd+Z: the shell's Undo
        if (/^[1-9]$/.test(e.key)) input(+e.key);
        else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') input(0);
        else if (e.key === 'n' || e.key === 'N') notesBtn.click();
        else if (e.key === 'c' || e.key === 'C') comboBtn.click();
        else if (e.key.startsWith('Arrow')) {
          e.preventDefault();
          const [dr, dc] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
          sel = step(sel, dr, dc); render();
        }
      });

      // controller: LT/RT choose a digit on the pad below, A writes it (X erases, Y notes: see controls)
      let pen = 0;
      const showPen = () => [...pad.children].forEach((b, k) => b.classList.toggle('pen', k === pen));
      ctx.input.on((a) => {
        if (a.action === 'prev' || a.action === 'next') { pen = (pen + (a.action === 'next' ? 1 : 8)) % 9; showPen(); return; }
        if (a.action === 'confirm' && a.pad) { showPen(); input(pen + 1); return; }
        return false;
      });

      root.append(bar, seg ? h('div', { class: 'g-row' }, seg) : '', board, coach.el, comboEl, tools, pad);
      fit();
      render();
      ready = true;
      if (st.grid.some((x) => x) || limit) timer.start();
      persist();
    },
  });
  // for the tests
  if (App.byId && App.byId['kakuro']) App.byId['kakuro']._kk = { generate, make, solve, runsOf, combos, steps: kkSteps };
})(window.App);
