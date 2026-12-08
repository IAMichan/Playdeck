(function () {
  const { range } = App;
  const T = App.T;
  /** English: 'a heart', 'an owl', 'mushrooms'. */
  const enA = (name) => { const w = name.toLowerCase(); return /s$/.test(w) && w !== 'bus' ? w : (/^[aeiou]/.test(w) ? 'an ' : 'a ') + w; };
  let R = App.makeRng(App.randomSeed());
  const rand = (n) => R.int(n), pick = (a) => R.pick(a), shuffle = (a) => R.shuffle(a), random = () => R.next();
  const clueOf = (line) => { const out = []; let run = 0; line.forEach((v) => { if (v === 1) run++; else if (run) { out.push(run); run = 0; } }); if (run) out.push(run); return out.length ? out : [0]; };

  /* Fixed pictures (# = filled). All verified: solvable with row and column logic alone, so a single solution. */
  const PICS = {
    5: [
      [T('Heart', 'Hart'), '.#.#.|#####|#####|.###.|..#..'],
      [T('Star', 'Ster'), '..#..|.###.|#####|.###.|.#.#.'],
      [T('House', 'Huis'), '..#..|.###.|#####|.#.#.|.###.'],
      [T('Arrow', 'Pijl'), '..#..|.###.|#.#.#|..#..|..#..'],
      [T('Little boat', 'Bootje'), '..#..|..##.|..#..|#####|.###.'],
      [T('Cat', 'Kat'), '#...#|##.##|#####|#.#.#|.###.'],
      [T('Cup', 'Beker'), '#####|#####|.###.|..#..|.###.'],
      [T('Tree', 'Boom'), '..#..|.###.|#####|..#..|..#..'],
      [T('Fish', 'Vis'), '..#..|.##.#|#####|.##.#|..#..'],
      [T('Crown', 'Kroon'), '#.#.#|#####|#.#.#|#####|.....'],
      [T('Hourglass', 'Zandloper'), '#####|.###.|..#..|.###.|#####'],
      [T('Table', 'Tafel'), '#####|#####|.#.#.|.#.#.|.#.#.'],
      [T('Umbrella', 'Paraplu'), '.###.|#####|..#..|..#..|.##..'],
      [T('Key', 'Sleutel'), '###..|#.###|###.#|.....|.....'],
      [T('Church', 'Kerk'), '..#..|.###.|..#..|#####|##.##'],
    ],
    10: [
      [T('Heart', 'Hart'), '..##..##..|.########.|##########|##########|##########|.########.|..######..|...####...|....##....|..........'],
      [T('House', 'Huis'), '....##....|...####...|..######..|.########.|##########|.########.|.#..##..#.|.#..##..#.|.###..###.|.###..###.'],
      [T('Star', 'Ster'), '....##....|....##....|...####...|##########|.########.|..######..|..######..|.###..###.|.##....##.|.#......#.'],
      [T('Christmas tree', 'Kerstboom'), '....##....|...####...|..######..|.########.|...####...|..######..|.########.|##########|....##....|...####...'],
      [T('Fish', 'Vis'), '..........|...####...|.#######.#|##.#######|##########|.########.|..######.#|...####...|..........|..........'],
      [T('Cat', 'Kat'), '.#......#.|.##....##.|.########.|##.####.##|##########|###.##.###|.###..###.|..######..|...####...|..........'],
      [T('Mushroom', 'Paddenstoel'), '...####...|.########.|###.##.###|##########|#.######.#|..........|...####...|...####...|...####...|..######..'],
      [T('Sailboat', 'Zeilboot'), '....#.....|....##....|....###...|....####..|....#####.|....#.....|##########|.########.|..######..|..........'],
      [T('Apple', 'Appel'), '.....#....|....#.....|..##.###..|.########.|##########|##########|##########|.########.|..######..|...#..#...'],
      [T('Rocket', 'Raket'), '....##....|...####...|...#..#...|...####...|...####...|..######..|.########.|##..##..##|....##....|...#..#...'],
      [T('Ice cream', 'IJsje'), '...####...|..######..|.########.|.########.|..######..|...####...|...####...|....##....|....##....|....##....'],
      [T('Coffee', 'Koffie'), '..#.#.#...|...#.#....|..........|#######...|#######.##|#######..#|#######.##|.#####....|..###.....|##########'],
      [T('Bell', 'Bel'), '....##....|...####...|..######..|..######..|..######..|.########.|.########.|##########|..........|....##....'],
      [T('Music note', 'Muzieknoot'), '....######|....######|....#....#|....#....#|....#....#|..###..###|.####.####|.####.####|..##...##.|..........'],
      [T('Umbrella', 'Paraplu'), '....##....|..######..|.########.|##########|#.#.##.#.#|....##....|....##....|....##....|.#..##....|..###.....'],
      [T('Moon', 'Maan'), '...####...|..###.....|.###......|.##.......|.##.......|.##.......|.###......|..###.....|...####...|..........'],
      [T('Sun', 'Zon'), '....##....|.#..##..#.|..######..|.########.|##########|##########|.########.|..######..|.#..##..#.|....##....'],
      [T('Anchor', 'Anker'), '....##....|...#..#...|....##....|..######..|....##....|....##....|#...##...#|##..##..##|.###..###.|..######..'],
      [T('Crown', 'Kroon'), '#...##...#|##.####.##|##########|##########|#.##.#.##.|##########|..........|##########|##########|..........'],
      [T('Turtle', 'Schildpad'), '..........|...####...|..######..|.##.##.##.|##########|.########.|.#.#..#.#.|.#......#.|..........|..........'],
      [T('Butterfly', 'Vlinder'), '##......##|###....###|####..####|#####.####|.###..###.|..##..##..|#####.###.|#####.####|#####.####|.##....##.'],
      [T('Duck', 'Eend'), '..###.....|.#.###....|#######...|..####....|..####....|.#######.#|##########|.########.|..######..|..........'],
      [T('Snail', 'Slak'), '.....#..#.|.....#..#.|..####.##.|.#....####|#..##..###|#.#..#.###|#..##..###|.#....#.##|##########|..........'],
      [T('Hat', 'Hoed'), '..........|...####...|..######..|..######..|..######..|..#....#..|..######..|##########|.########.|..........'],
      [T('Castle', 'Kasteel'), '#.#....#.#|###....###|###.##.###|###.##.###|##########|#.#.##.#.#|##########|####..####|###....###|###....###'],
      [T('Car', 'Auto'), '..........|...####...|..#..#.#..|.#...#..#.|##########|##########|##.####.##|.#.#..#.#.|..#....#..|..........'],
      [T('Pear', 'Peer'), '.....#....|....##....|....##....|...####...|...####...|..######..|.########.|.########.|.########.|..######..'],
      [T('Mouse', 'Muis'), '.##....##.|####..####|##########|.########.|.#.####.#.|.########.|..##..##..|...####...|....##....|.......###'],
      [T('Hammer', 'Hamer'), '.######...|########..|########..|.######...|...##.....|...##.....|...##.....|...##.....|...##.....|..####....'],
      [T('Train', 'Trein'), '.....###..|.##..###..|.##..###..|#########.|##########|##########|##########|.##..#..##|.#.#.#.#..|..........'],
    ],
    15: [
      [T('Elephant', 'Olifant'), '...............|....#######....|...#########...|..###########..|.##.#########..|.#############.|.##############|.##############|..#####.#######|..#.##..##..###|..#.##..##..##.|..#.##..##..##.|.##.##..##..##.|...............|...............'],
      [T('Cottage', 'Huisje'), '.......#.......|......###......|.....#####..##.|....#######.##.|...#########.#.|..###########..|.#############.|###############|.#############.|.#..##...##..#.|.#..##...##..#.|.#.......##..#.|.#.......##..#.|.##############|...............'],
      [T('Boat', 'Boot'), '.......#.......|.......##......|.......###.....|.......####....|....#..#####...|...##..######..|..###..#######.|.####..########|.......#.......|###############|.#############.|..###########..|...#########...|###############|...............'],
      [T('Owl', 'Uil'), '..##.......##..|..###.....###..|..###########..|.####.###.####.|.###.#.#.#.###.|.####.###.####.|..#####.#####..|..#####.#####..|..####...####..|..###.#.#.###..|..####.#.####..|...#########...|....#######....|....#.#.#.#....|###############'],
      [T('Sheep', 'Schaap'), '...............|...#########...|..###########..|.#############.|###############|#.#############|#.#############|###############|.#############.|..###########..|...#.#...#.#...|...#.#...#.#...|...#.#...#.#...|..##.##.##.##..|...............'],
      [T('Robot', 'Robot'), '......###......|.......#.......|...#########...|...#.##.##.#...|...#.##.##.#...|...#########...|...#.#####.#...|...#########...|.#...#####...#.|.#############.|.#.#########.#.|...#########...|...###...###...|...###...###...|..####...####..'],
      [T('Rabbit', 'Konijn'), '...##....##....|...##....##....|...##....##....|...##....##....|...#########...|..###########..|..##.#####.##..|..###########..|..#####.#####..|...####.####...|....#######....|..###########..|.#############.|.#############.|..####...####..'],
      [T('Mushrooms', 'Paddenstoelen'), '....#######....|..###########..|.###..###..###.|###############|#.##.#####.##.#|.....#####.....|.....#####.....|.....#####.....|....#######....|...............|#######.#######|.##.##...##.##.|..#.#.....#.#..|...#.......#...|###############'],
      [T('Lighthouse', 'Vuurtoren'), '......###......|.....#####.....|.....#...#.....|.....#####.....|......###......|......###......|.....#####.....|.....#...#.....|.....#####.....|.....#####.....|....#######....|....##...##....|....#######....|...............|###############'],
      [T('Cat', 'Kat'), '.#.....#.......|.##...##.......|.#######.......|.##.#.##.......|.#######.......|..#####........|..######.......|.########......|.#########...#.|.##########.##.|.#############.|.############..|.############..|..##.##..##.##.|...............'],
      [T('Heart', 'Hart'), '..####...####..|.######.######.|###############|###############|###############|###############|.#############.|..###########..|...#########...|....#######....|.....#####.....|......###......|.......#.......|...............|...............'],
      [T('Castle', 'Kasteel'), '#.#.#.....#.#.#|#####.....#####|#####..#..#####|#####.###.#####|#####.###.#####|###############|#.#.#.#.#.#.#.#|###############|###############|######...######|#####.....#####|#####.....#####|#####.....#####|###############|...............'],
      [T('Whale', 'Walvis'), '...............|.........#.#...|..........#....|...######.#....|.##########....|###########...#|#.#########..##|#############.#|##############.|.#############.|..###########..|...............|...............|...............|...............'],
      [T('Cake', 'Taart'), '....#..#..#....|....#..#..#....|...............|..###########..|..#.#.#.#.#.#..|..###########..|.#############.|.#..#..#..#..#.|.#############.|###############|#.#.#.#.#.#.#.#|###############|###############|...............|...............'],
      [T('Penguin', 'Pinguin'), '.....#####.....|....#######....|...###.#.###...|...#########...|...###...###...|..####.#.####..|.#####...#####.|.####.....####.|.####.....####.|..###.....###..|..###.....###..|...##.....##...|....#######....|...###...###...|...............'],
    ],
  };
  function fromPic(n, k) {
    const [name, rowsTxt] = PICS[n][k];
    const sol = rowsTxt.split('|').join('').split('').map((c) => (c === '#' ? 1 : 0));
    const rows = range(n).map((r) => clueOf(sol.slice(r * n, r * n + n)));
    const cols = range(n).map((c) => clueOf(range(n).map((r) => sol[r * n + c])));
    return { sol, rows, cols, name, key: n + ':' + k };
  }

  // line solver: known: -1 unknown, 0 empty, 1 filled. returns new known or null if contradiction
  function solveLine(clue, known) {
    const L = known.length, blocks = clue[0] === 0 ? [] : clue;
    const canF = Array(L).fill(false), canE = Array(L).fill(false);
    let any = false;
    const cur = Array(L).fill(0);
    const memo = new Map();
    function place(b, start) {
      const key = b * 64 + start;
      if (memo.has(key)) return memo.get(key);
      let ok = false;
      if (b === blocks.length) {
        ok = true;
        for (let i = start; i < L; i++) if (known[i] === 1) { ok = false; break; }
        memo.set(key, ok);
        return ok;
      }
      const len = blocks[b];
      for (let s = start; s + len <= L; s++) {
        if (s > start && known[s - 1] === 1) break;
        let fits = true;
        for (let i = s; i < s + len; i++) if (known[i] === 0) { fits = false; break; }
        if (!fits) continue;
        if (s + len < L && known[s + len] === 1) continue;
        if (place(b + 1, s + len + 1)) ok = true;
      }
      memo.set(key, ok);
      return ok;
    }
    // collect possibilities via second pass
    function mark(b, start) {
      if (b === blocks.length) { for (let i = start; i < L; i++) canE[i] = true; any = true; return; }
      const len = blocks[b];
      for (let s = start; s + len <= L; s++) {
        if (s > start && known[s - 1] === 1) break;
        let fits = true;
        for (let i = s; i < s + len; i++) if (known[i] === 0) { fits = false; break; }
        if (!fits) continue;
        if (s + len < L && known[s + len] === 1) continue;
        if (!place(b + 1, s + len + 1)) continue;
        for (let i = start; i < s; i++) canE[i] = true;
        for (let i = s; i < s + len; i++) canF[i] = true;
        if (s + len < L) canE[s + len] = true;
        mark(b + 1, s + len + 1);
      }
    }
    if (!place(0, 0)) return null;
    mark(0, 0);
    if (!any) return null;
    return known.map((v, i) => (canF[i] && !canE[i] ? 1 : canE[i] && !canF[i] ? 0 : v));
  }
  function lineSolvable(rows, cols, n) {
    const g = Array(n * n).fill(-1);
    let changed = true;
    while (changed) {
      changed = false;
      for (let r = 0; r < n; r++) {
        const k = g.slice(r * n, r * n + n), s = solveLine(rows[r], k);
        if (!s) return false;
        s.forEach((v, i) => { if (v !== k[i]) { g[r * n + i] = v; changed = true; } });
      }
      for (let c = 0; c < n; c++) {
        const k = range(n).map((r) => g[r * n + c]), s = solveLine(cols[c], k);
        if (!s) return false;
        s.forEach((v, i) => { if (v !== k[i]) { g[i * n + c] = v; changed = true; } });
      }
    }
    return !g.includes(-1);
  }
  function generate(n, rng) {
    if (rng) R = rng;
    for (let t = 0; t < 400; t++) {
      const d = 0.52 + random() * 0.12;
      const sol = range(n * n).map(() => (random() < d ? 1 : 0));
      const rows = range(n).map((r) => clueOf(sol.slice(r * n, r * n + n)));
      const cols = range(n).map((c) => clueOf(range(n).map((r) => sol[r * n + c])));
      if (lineSolvable(rows, cols, n)) return { sol, rows, cols };
    }
    return null;
  }

  const css = `
  .ng { --ng-line: color-mix(in srgb, var(--ill-ink) 20%, var(--p-paper)); --ng-sh: var(--ill-shadow); display: grid; width: min(100%, 520px); user-select: none; touch-action: none; padding: 10px 12px 12px 6px; box-sizing: border-box;
    background: var(--p-paper); border: 2px solid var(--ill-ink); border-radius: 6px; box-shadow: 0 4px 0 var(--ng-sh); color: var(--ill-ink); }
  [data-theme="dark"] .ng { --ng-sh: rgba(0, 0, 0, .55); }
  .ng .cc, .ng .rc { color: var(--ill-ink); font-weight: 700; font-variant-numeric: tabular-nums; transition: color .2s, opacity .2s; }
  .ng .cc { display: flex; flex-direction: column; justify-content: flex-end; align-items: center; padding-bottom: 4px; gap: 1px; line-height: 1.05; }
  .ng .cc:nth-child(odd), .ng .rc.alt { background: color-mix(in srgb, var(--p-yellow) 14%, transparent); border-radius: 3px 3px 0 0; }
  .ng .rc.alt { border-radius: 3px 0 0 3px; }
  .ng .rc { display: flex; justify-content: flex-end; align-items: center; padding-right: 6px; gap: 5px; }
  .ng .ok { color: color-mix(in srgb, var(--ill-ink) 35%, var(--p-paper)); text-decoration: line-through 1.5px; }
  .ng .cl { position: relative; background: var(--p-paper); box-shadow: inset -1px -1px 0 var(--ng-line); display: grid; place-items: center; cursor: pointer; }
  .ng .cl.f::before { content: ""; position: absolute; inset: 2px; border-radius: 2px; box-shadow: inset 0 0 0 1.5px var(--ill-ink), inset 0 -3px 0 rgba(0, 0, 0, .28); animation: pop .16s var(--ease);
    background: linear-gradient(rgba(255, 255, 255, .3), rgba(255, 255, 255, .3)) 22% 20% / 28% 14% no-repeat, var(--p-navy); transition: background .3s; }
  .ng .cl.x::after { content: "×"; color: #8A8273; font-size: 78%; line-height: 1; font-weight: 600; }
  .ng .cl.hl { background: color-mix(in srgb, var(--p-yellow) 26%, var(--p-paper)); }
  .ng.solved .cl.x::after { content: ""; }
  .ng.solved .cl.f::before { inset: 0; border-radius: 0; box-shadow: none; background: var(--p-teal); animation: none; }
  .ng-note { font-size: 12.5px; color: var(--muted); text-align: center; }
  .ng-note b { color: var(--ink); }
  .g-bar .stat.warn b { color: var(--p-red); }
  `;

  const VARS = [['std', T('Random', 'Willekeurig')], ['pic', T('Pictures', 'Plaatjes')], ['race', T('Time race', 'Tijdrace')]];
  const RACE = { 5: 60, 10: 300, 15: 720, 20: 1200 };
  const BASE = { 5: 30, 10: 180, 15: 480, 20: 900 };
  const vOpt = (ctx, k, d) => { const v = ctx.locked ? ((ctx.session.options || {})[k] ?? d) : ctx.setting(k, d); if (v !== d) ctx.option(k, v); return v; };
  const lvOpt = (ctx, k, d) => (ctx.locked && k in (ctx.session.options || {}) ? ctx.option(k, d) : d);
  const PIC_TOTAL = PICS[5].length + PICS[10].length + PICS[15].length;
  const LEVELS = (() => {
    const out = [];
    PICS[5].forEach((_, k) => out.push({ size: 5, pic: k }));
    PICS[10].forEach((_, k) => out.push({ size: 10, pic: k }));
    PICS[15].forEach((_, k) => out.push({ size: 15, pic: k }));
    [[10], [10], [10, 300], [10], [10, 240], [10], [10, 200], [15], [15], [15, 720]].forEach(([n, lim]) => out.push({ size: n, limit: lim || 0 }));
    [[15], [15, 600], [15], [15, 540], [20], [20], [20, 1200], [20], [20, 1000], [20, 900]].forEach(([n, lim]) => out.push({ size: n, limit: lim || 0 }));
    return out;
  })();
  App.register({
    id: 'nonogram', name: 'Nonogram', cat: 'logic',
    by: 'IAMichan', added: '2026-12-07',
    desc: T('Fill in squares based on the numbers along the edges.', 'Kleur vakjes op basis van de getallen langs de randen.'),
    tags: 'picross griddler hanjie',
    daily: true,
    score: { unit: 'time', better: 'min' },
    icon: '<rect x="8" y="8" width="12.5" height="12.5" rx="1.5"/><path d="M3.5 9.5h2M3.5 13.5h2M3.5 17.5h2M10 3.5v2M14 3.5v2M18 3.5v2"/><rect x="10.5" y="10.5" width="3" height="3" fill="currentColor"/><rect x="14.5" y="14.5" width="3" height="3" fill="currentColor"/>',
    bestLabel: (s) => { const v = s.get('best:10', null); return v != null ? App.fmtTime(v) : null; },
    help: T(`<p>The numbers tell you how many consecutive squares in that row or column are filled, in that order. There is at least one empty square between two groups.</p>
      <h3>Controls</h3><ul><li>Tap or drag to fill squares.</li><li>Choose <b>Cross</b> to mark squares as empty.</li><li>Every puzzle has one solution that can be found without guessing.</li></ul>
      <h3>Variants</h3><ul><li><b>Pictures</b>: there’s a drawing hidden behind the puzzle (5×5, 10×10 or 15×15). What will it be?</li>
      <li><b>Time race</b>: solve it before time runs out (1 minute on 5×5 up to 20 minutes on 20×20).</li></ul>
      <p>In the <b>levels</b> you colour in all ${PIC_TOTAL} pictures, then ever bigger puzzles. Checking costs a star.</p>`, `<p>De getallen geven aan hoeveel aaneengesloten vakjes in die rij of kolom gekleurd zijn, in die volgorde. Tussen twee groepen zit minstens één leeg vakje.</p>
      <h3>Bediening</h3><ul><li>Tik of sleep om vakjes te kleuren.</li><li>Kies <b>Kruisje</b> om vakjes als leeg te markeren.</li><li>Elke puzzel heeft één oplossing die zonder gokken te vinden is.</li></ul>
      <h3>Varianten</h3><ul><li><b>Plaatjes</b>: achter de puzzel zit een tekening (5×5, 10×10 of 15×15). Wat wordt het?</li>
      <li><b>Tijdrace</b>: los op voor de tijd om is (1 minuut bij 5×5 tot 20 minuten bij 20×20).</li></ul>
      <p>In de <b>levels</b> kleur je alle ${PIC_TOTAL} plaatjes in en daarna steeds grotere puzzels. Controleren kost een ster.</p>`),
    css,
    levels: {
      count: LEVELS.length,
      get(k) {
        const L = LEVELS[k - 1], t3 = BASE[L.size], t2 = t3 * 2;
        const options = { size: L.size };
        if (L.pic != null) options.pic = L.pic;
        if (L.limit) options.limit = L.limit;
        return {
          options,
          goal: T((L.pic != null ? 'Discover the ' : 'Solve a ') + L.size + '×' + L.size + (L.pic != null ? ' picture' : ' puzzle') + (L.limit ? ' within ' + App.fmtTime(L.limit) : ''),
            (L.pic != null ? 'Ontdek het plaatje van ' : 'Los een puzzel op van ') + L.size + '×' + L.size + (L.limit ? ' binnen ' + App.fmtTime(L.limit) : '')),
          stars: (r) => (r.hints ? 1 : r.score <= t3 ? 3 : r.score <= t2 ? 2 : 1),
          starsText: T('Stars without checking: ', 'Sterren zonder controleren: ') + '3★ ≤ ' + App.fmtTime(t3) + ' · 2★ ≤ ' + App.fmtTime(t2),
        };
      },
      worlds: [[T('Doodles', 'Krabbels'), 1], [T('Sketchbook', 'Schetsboek'), 16], [T('Gallery', 'Galerij'), 31], [T('Big canvas', 'Groot doek'), 46], [T('Quick sketch', 'Snelschets'), 61], [T('Masterpiece', 'Meesterwerk'), 71]],
    },
    achievements: [
      { id: 'art10', name: T('Gallery owner', 'Galeriehouder'), desc: T('Discover 10 different pictures.', 'Ontdek 10 verschillende plaatjes.'), icon: 'camera', test: () => (App.records('nonogram').get('stat:pics', []) || []).length >= 10 },
      { id: 'artall', name: T('Complete collection', 'Volledige collectie'), desc: T('Discover every picture.', 'Ontdek alle plaatjes.'), icon: 'crown', test: () => (App.records('nonogram').get('stat:pics', []) || []).length >= PIC_TOTAL },
      { id: 'large', name: T('Large format', 'Groot formaat'), desc: T('Solve a 20×20 puzzle.', 'Los een puzzel van 20×20 op.'), icon: 'trophy', test: (e) => e.win && e.data && e.data.n >= 20 },
      { id: 'fast10', name: T('Quick pen', 'Snelle pen'), desc: T('Solve a 10×10 within 2 minutes.', 'Los een 10×10 op binnen 2 minuten.'), icon: 'bolt', test: (e) => e.win && e.data && e.data.n === 10 && e.score <= 120 },
      { id: 'nocheck', name: T('No checking', 'Zonder controle'), desc: T('Solve a 15×15 without checking.', 'Los een 15×15 op zonder te controleren.'), icon: 'check', test: (e) => e.win && e.hints === 0 && e.data && e.data.n >= 15 },
      { id: 'race', name: T('Clockwork', 'Klokwerk'), desc: T('Win a time race.', 'Win een tijdrace.'), icon: 'clock', test: (e) => e.win && e.data && e.data.limit > 0 },
      { id: 'five', name: T('Warm-up', 'Opwarmertje'), desc: T('Solve a 5×5 within 15 seconds.', 'Los een 5×5 op binnen 15 seconden.'), icon: 'flame', test: (e) => e.win && e.data && e.data.n === 5 && e.score <= 15 },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const isLevel = ctx.mode === 'level';
      const v = isLevel ? 'std' : vOpt(ctx, 'var', 'std');
      const n = isLevel ? lvOpt(ctx, 'size', 10) : ctx.option('size', 10);
      const limit = isLevel ? lvOpt(ctx, 'limit', 0) : v === 'race' ? RACE[n] || 300 : 0;
      let picK = isLevel ? lvOpt(ctx, 'pic', -1) : -1;
      if (v === 'pic' && PICS[n]) { // preferably a picture you have not discovered yet
        const seen = ctx.stat('pics', []) || [], fresh = range(PICS[n].length).filter((k) => !seen.includes(n + ':' + k));
        picK = ctx.pick(fresh.length ? fresh : range(PICS[n].length));
      }
      let pz = picK >= 0 && PICS[n] && PICS[n][picK] ? fromPic(n, picK) : generate(n, ctx.rng);
      while (!pz) pz = generate(n, ctx.rng);
      let checks = 0;
      const g = Array(n * n).fill(0); // 0 empty, 1 filled, 2 cross
      let mode = 'fill', done = false, drag = null, mistakesShown = false;
      const bar = ctx.bar([{ key: 'size', label: pz.name ? T('Picture', 'Plaatje') : T('Grid', 'Raster'), value: n + '×' + n }, { key: 'time', label: limit ? T('Left', 'Nog') : T('Time', 'Tijd'), value: limit ? ctx.fmtTime(limit) : '0:00' }]);
      const timer = ctx.timer((s) => {
        if (!limit) { bar.set('time', ctx.fmtTime(s)); return; }
        bar.set('time', ctx.fmtTime(Math.max(0, limit - s)));
        bar.querySelectorAll('.stat')[1].classList.toggle('warn', limit - s <= 15);
        if (s >= limit && !done) timeUp();
      });
      const seg = isLevel ? null : ctx.optionSeg('size', v === 'pic' ? [[5, '5×5'], [10, '10×10'], [15, '15×15']] : [[5, '5×5'], [10, '10×10'], [15, '15×15'], [20, '20×20']], 10);
      const vseg = isLevel || ctx.locked ? null : ctx.choice(VARS, v, (nv) => { ctx.setSetting('var', nv); ctx.restart(); }, 'var');
      const modeSeg = ctx.seg([['fill', T('Fill', 'Kleuren')], ['cross', T('Cross', 'Kruisje')]], mode, (v) => (mode = v));
      const maxR = Math.max(...pz.rows.map((r) => r.length)), maxC = Math.max(...pz.cols.map((c) => c.length));
      const fs = n >= 20 ? 9 : n >= 15 ? 10 : n >= 10 ? 12 : 15;
      const board = h('div', { class: 'ng board', style: { gridTemplateColumns: `minmax(${maxR * fs}px, auto) repeat(${n}, 1fr)`, fontSize: fs + 'px' } });
      board.appendChild(h('div'));
      const colEls = pz.cols.map((c) => { const e = h('div', { class: 'cc' }, c.map((x) => h('span', null, x))); board.appendChild(e); return e; });
      const rowEls = [], cells = [];
      for (let r = 0; r < n; r++) {
        const e = h('div', { class: 'rc' + (r % 2 ? '' : ' alt') }, pz.rows[r].map((x) => h('span', null, x)));
        rowEls.push(e); board.appendChild(e);
        for (let c = 0; c < n; c++) {
          const i = r * n + c;
          const cl = h('div', { class: 'cl', style: { aspectRatio: '1' } });
          cl.dataset.i = i;
          if (c % 5 === 4 || c === n - 1) cl.style.borderRight = '2px solid var(--ill-ink)';
          if (r % 5 === 4 || r === n - 1) cl.style.borderBottom = '2px solid var(--ill-ink)';
          if (!c) cl.style.borderLeft = '2px solid var(--ill-ink)';
          if (!r) cl.style.borderTop = '2px solid var(--ill-ink)';
          cells.push(cl); board.appendChild(cl);
        }
      }
      board.style.gridTemplateRows = `${Math.max(maxC * (fs + 2), 24)}px repeat(${n}, auto)`;

      function lineState(idx) { return idx.map((i) => (g[i] === 1 ? 1 : 0)); }
      function render() {
        cells.forEach((el, i) => { el.classList.toggle('f', g[i] === 1); el.classList.toggle('x', g[i] === 2); });
        for (let r = 0; r < n; r++) rowEls[r].classList.toggle('ok', clueOf(lineState(range(n).map((c) => r * n + c))).join() === pz.rows[r].join());
        for (let c = 0; c < n; c++) colEls[c].classList.toggle('ok', clueOf(lineState(range(n).map((r) => r * n + c))).join() === pz.cols[c].join());
      }
      function apply(i) {
        if (drag.done.has(i)) return;
        drag.done.add(i);
        g[i] = drag.value;
        render();
      }
      function highlight(i) {
        const r = (i / n) | 0, c = i % n;
        cells.forEach((el, k) => el.classList.toggle('hl', (k / n | 0) === r || k % n === c));
      }
      ctx.on(board, 'pointerdown', (e) => {
        const t = e.target.closest('.cl');
        if (!t || done) return;
        e.preventDefault();
        timer.start();
        const i = +t.dataset.i;
        const target = mode === 'fill' ? 1 : 2;
        drag = { value: g[i] === target ? 0 : target, done: new Set(), axis: null, start: i };
        apply(i); highlight(i); ctx.sfx.tap();
      });
      ctx.on(window, 'pointermove', (e) => {
        if (!drag) return;
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const t = el && el.closest && el.closest('.ng .cl');
        if (!t) return;
        let i = +t.dataset.i;
        const sr = (drag.start / n) | 0, sc = drag.start % n, r = (i / n) | 0, c = i % n;
        if (!drag.axis && i !== drag.start) drag.axis = r === sr ? 'row' : c === sc ? 'col' : null;
        if (drag.axis === 'row') i = sr * n + c; else if (drag.axis === 'col') i = r * n + sc;
        // fill the gap between start and current
        const a = drag.axis === 'row' ? [sc, c] : drag.axis === 'col' ? [sr, r] : null;
        if (a) for (let k = Math.min(a[0], a[1]); k <= Math.max(a[0], a[1]); k++) apply(drag.axis === 'row' ? sr * n + k : k * n + sc);
        else apply(i);
        highlight(i);
      });
      const up = () => { if (!drag) return; drag = null; cells.forEach((el) => el.classList.remove('hl')); check(); };
      ctx.on(window, 'pointerup', up);
      ctx.on(window, 'pointercancel', up);
      function check() {
        const ok = range(n).every((r) => rowEls[r].classList.contains('ok')) && range(n).every((c) => colEls[c].classList.contains('ok'));
        if (!ok) return;
        done = true; timer.stop();
        board.classList.add('solved');
        const t = timer.get(), nb = !isLevel && v === 'std' && !mistakesShown && ctx.setBest(n, t, 'min');
        ctx.setStat('solved', ctx.stat('solved', 0) + 1);
        if (pz.key) { const seen = ctx.stat('pics', []) || []; if (!seen.includes(pz.key)) ctx.setStat('pics', seen.concat(pz.key)); }
        if (pz.name) note.replaceChildren(T('It’s ', 'Het is '), h('b', null, T(enA(pz.name), pz.name.toLowerCase())), '!');
        setTimeout(() => ctx.finish({ win: true, score: t, hints: checks, data: { n, limit, pic: pz.key || null, var: v }, title: pz.name ? T('It’s ' + enA(pz.name), 'Het is een plaatje: ' + pz.name.toLowerCase()) : T('Puzzle solved', 'Puzzel opgelost'), stats: [[T('Grid', 'Raster'), n + '×' + n], [T('Time', 'Tijd'), ctx.fmtTime(t), nb], [T('Checks', 'Gecontroleerd'), checks]] }), 700);
      }
      function timeUp() {
        done = true; timer.stop(); drag = null;
        ctx.finish({ win: false, score: limit, hints: checks, data: { n, limit, var: v }, title: T('Time’s up', 'Tijd is op'), text: T('You had ' + ctx.fmtTime(limit) + ' for this puzzle.', 'Je had ' + ctx.fmtTime(limit) + ' voor deze puzzel.'), stats: [[T('Grid', 'Raster'), n + '×' + n]] });
      }
      const note = h('div', { class: 'ng-note' }, pz.name ? T('What picture is hiding here?', 'Welk plaatje zit hierachter?') : '');
      root.append(bar, seg || vseg ? h('div', { class: 'g-row' }, seg, vseg) : '', board, note, h('div', { class: 'g-row' }, modeSeg,
        ctx.btn(T('Check', 'Controleer'), () => {
          if (done) return;
          mistakesShown = true; checks++;
          let wrong = 0;
          cells.forEach((el, i) => { if ((g[i] === 1 && !pz.sol[i]) || (g[i] === 2 && pz.sol[i])) { wrong++; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); el.style.outline = '2px solid var(--bad)'; setTimeout(() => (el.style.outline = ''), 1400); } });
          ctx.toast(wrong ? T(wrong + (wrong === 1 ? ' mistake found' : ' mistakes found'), wrong + (wrong === 1 ? ' fout gevonden' : ' fouten gevonden')) : T('No mistakes so far', 'Nog geen fouten'));
        }, '', 'check')));
      render();
      if (limit) timer.start();
    },
  });
})();
