/* Pipe Link: a rotation puzzle. Every tile holds a piece of pipe; turn them until the water from the pump reaches every
   pipe on the board with no loose ends. A puzzle is a random spanning tree on the grid (at most three arms per tile, so
   ends, straights, bends and T-pieces), and every tile is then turned at random. The win is checked by connectivity, so
   any way of linking everything up counts, not only the stored solution. Expert boards wrap around: a pipe that leaves
   one edge comes back on the other side. See docs/game-contract.md for the contract and all ctx functions. */
(function (App) {
  'use strict';
  const T = App.T;

  /* ---------- pieces and the grid ---------- */
  // directions: 0 up, 1 right, 2 down, 3 left; a piece is a mask with bit d set for an arm in direction d
  const DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1];
  /** The mask turned r quarter turns clockwise. */
  const rotM = (m, r) => { r = ((r % 4) + 4) % 4; return ((m << r) | (m >> (4 - r))) & 15; };
  const bits = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
  /** Neighbour of cell i in direction d, or -1 off the board (never with wrap-around). */
  const nbOf = (n, wrap, i, d) => {
    let r = ((i / n) | 0) + DR[d], c = (i % n) + DC[d];
    if (wrap) { r = (r + n) % n; c = (c + n) % n; } else if (r < 0 || c < 0 || r >= n || c >= n) return -1;
    return r * n + c;
  };
  /** A random spanning tree from the pump outwards. A tile with two arms gets a third (a T-piece) with relative weight
      `junc` against 1 for growing a tip, so a low value gives long winding pipes with few dead ends. No tile gets four
      arms (a cross never needs turning). Tested: every size from 3×3 to 13×13, with and without wrap-around and with
      junc 0 to 1, finishes on the first try in well under 3 ms. */
  function generate(n, wrap, rng, junc) {
    const N = n * n, src = ((n / 2) | 0) * n + ((n / 2) | 0);
    for (let at = 0; at < 20; at++) {
      const maxDeg = at < 15 ? 3 : 4;
      const m = new Array(N).fill(0), deg = new Uint8Array(N), inT = new Uint8Array(N), tree = [src];
      inT[src] = 1;
      while (tree.length < N) {
        const ca = [], cd = [], cw = [];
        let tot = 0;
        for (const a of tree) {
          if (deg[a] >= maxDeg) continue;
          const w = deg[a] >= 2 ? junc : 1;
          for (let d = 0; d < 4; d++) { const b = nbOf(n, wrap, a, d); if (b >= 0 && !inT[b]) { ca.push(a); cd.push(d); cw.push(w); tot += w; } }
        }
        if (!ca.length) break;
        let k = 0;
        if (tot > 0) { let x = rng.next() * tot; while (k < ca.length - 1 && (x -= cw[k]) >= 0) k++; } else k = rng.int(ca.length);
        const a = ca[k], d = cd[k], b = nbOf(n, wrap, a, d);
        m[a] |= 1 << d; m[b] |= 1 << ((d + 2) & 3); deg[a]++; deg[b]++; inT[b] = 1; tree.push(b);
      }
      if (tree.length === N) return { m, src };
    }
    return null;
  }
  /** Quarter turns (clockwise, 0..3) that bring a tile turned r back to a working position, cheapest first. */
  const fixes = (m, r) => [0, 1, 2, 3].filter((x) => rotM(m, r + x) === m).sort((a, b) => Math.min(a, 4 - a) - Math.min(b, 4 - b));
  const cost = (x) => Math.min(x, 4 - x);
  const KIND = (m) => { const b = bits(m); return b === 1 ? 'end' : b === 3 ? 'tee' : b === 4 ? 'cross' : m === 5 || m === 10 ? 'straight' : 'bend'; };
  const KIND_NAME = { end: T('Pipe end', 'Eindstuk'), straight: T('Straight pipe', 'Recht stuk'), bend: T('Bend', 'Bocht'), tee: T('T-piece', 'T-stuk'), cross: T('Cross', 'Kruis') };
  const BOX = ['·', '╹', '╺', '┗', '╻', '┃', '┏', '┣', '╸', '┛', '━', '┻', '┓', '┫', '┳', '╋']; // the share grid

  /* ---------- settings, levels, tune ---------- */
  const SIZES = { easy: [5, 0], normal: [7, 0], hard: [9, 0], expert: [11, 1] };
  const LVL = [['easy', T('Easy 5×5', 'Makkelijk 5×5')], ['normal', T('Normal 7×7', 'Normaal 7×7')], ['hard', T('Hard 9×9', 'Moeilijk 9×9')], ['expert', T('Expert 11×11', 'Expert 11×11')]];
  /** Seconds for three stars: about 1.15 s a tile, more with wrap-around. Two stars at double. */
  const par = (n, wrap) => Math.round(n * n * (wrap ? 1.7 : 1.15));
  const LEVELS = (() => {
    const out = [];
    const sizes = [[4, 4, 4, 5, 5, 5, 5, 5, 5, 5], [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], [7, 7, 7, 7, 7, 7, 7, 7, 7, 7], [8, 8, 8, 8, 8, 8, 8, 8, 8, 8], [9, 9, 9, 9, 9, 9, 9, 9, 9, 9], [5, 6, 6, 7, 7, 8, 8, 9, 10, 11]];
    sizes.forEach((row, w) => row.forEach((n, k) => out.push({ n, wrap: w === 5 ? 1 : 0, junc: 8 + k * 2 })));
    return out;
  })();
  /* Endless levels (after the fixed 60): the board grows from 9×9 towards 12×12 and branches more, from 20% towards 45%
     junctions; every other level has wrap-around edges. */
  function endlessLevel(k) {
    const G = App.levels;
    return { n: Math.floor(G.grow(k, 9, 13, 30)), wrap: k % 2 ? 0 : 1, junc: Math.round(G.grow(k, 20, 45, 30)) };
  }
  function pipeLevel(L) {
    const t3 = par(L.n, L.wrap), t2 = t3 * 2;
    return {
      options: { n: L.n, wrap: L.wrap, junc: L.junc },
      goal: L.wrap ? T(`Water a ${L.n}×${L.n} board with wrap-around edges`, `Bewater een bord van ${L.n}×${L.n} met rondlopende randen`) : T(`Water a ${L.n}×${L.n} board`, `Bewater een bord van ${L.n}×${L.n}`),
      stars: (r) => (r.score <= t3 ? 3 : r.score <= t2 ? 2 : 1),
      starsText: T('Stars (hints add time): ', 'Sterren (hints kosten tijd): ') + '3★ ≤ ' + App.fmtTime(t3) + ' · 2★ ≤ ' + App.fmtTime(t2),
    };
  }
  const TUNE = [
    { key: 'size', name: T('Board size', 'Bordgrootte'), desc: T('Rows and columns more or fewer than the difficulty (3×3 to 13×13).', 'Rijen en kolommen meer of minder dan de moeilijkheid (3×3 tot 13×13).'), min: -2, max: 2, step: 1, def: 0, restart: true, fmt: (v) => (v > 0 ? '+' + v : String(v)) },
    { key: 'junc', name: T('Junctions', 'Splitsingen'), desc: T('How often the network branches: more T-pieces and more loose ends to place.', 'Hoe vaak het netwerk zich splitst: meer T-stukken en meer eindjes om te plaatsen.'), min: 0, max: 100, step: 5, def: 15, restart: true, fmt: (v) => v + '%' },
    { key: 'mess', name: T('Scramble', 'Husselen'), desc: T('The share of tiles that start turned at random.', 'Het deel van de tegels dat willekeurig gedraaid begint.'), min: 20, max: 100, step: 10, def: 100, restart: true, fmt: (v) => v + '%' },
    { key: 'pen', name: T('Hint penalty', 'Hintstraf'), desc: T('Seconds added to your time for each hint.', 'Seconden die elke hint bij je tijd optelt.'), min: 0, max: 60, step: 5, def: 15, fmt: (v) => v + ' s' },
    { key: 'limit', name: T('Time limit', 'Tijdslimiet'), desc: T('Water everything within this many minutes, or no limit.', 'Bewater alles binnen zoveel minuten, of geen limiet.'), min: 0, max: 15, step: 1, def: 0, restart: true, fmt: (v) => (v ? v + ' min' : T('None', 'Geen')) },
    { key: 'flow', name: T('Water speed', 'Watersnelheid'), desc: T('How fast the water runs through the pipes.', 'Hoe snel het water door de buizen stroomt.'), min: 0.5, max: 2, step: 0.1, def: 1, feel: true, fmt: (v) => Math.round(v * 100) + '%' },
  ];

  /* ---------- look ---------- */
  const K = '#231F2A';
  const arm = (d) => `M50 50L${50 + DC[d] * 50} ${50 + DR[d] * 50}`;
  /** The svg of one tile: the turning pipe (arms in the solved position, turned by CSS), then the centre (pump or end
      pot, which never turn) and the pin. */
  function tileSvg(m, isSrc) {
    const ds = [0, 1, 2, 3].filter((d) => (m >> d) & 1);
    let o = '', b = '', w = '', lk = '';
    ds.forEach((d) => {
      o += `<path class="pl-o" d="${arm(d)}"/>`;
      b += `<path class="pl-b" d="${arm(d)}"/>`;
      w += `<path class="pl-w" data-d="${d}" d="${arm(d)}"/>`;
      lk += `<circle class="pl-lk" data-d="${d}" cx="${50 + DC[d] * 41}" cy="${50 + DR[d] * 41}" r="6.5"/>`;
    });
    const end = ds.length === 1 && !isSrc;
    const centre = isSrc
      ? '<circle class="pl-pulse" cx="50" cy="50" r="26"/><circle class="pl-pump" cx="50" cy="50" r="25"/><path class="pl-drop" d="M50 33c-6 8-9 12.5-9 16.5a9 9 0 0 0 18 0c0-4-3-8.5-9-16.5z"/><path class="pl-gl" d="M45 50a5 5 0 0 0 3 4.5"/>'
      : end ? '<circle class="pl-pot" cx="50" cy="50" r="20"/><ellipse class="pl-seed" cx="50" cy="51" rx="5" ry="3.6"/><g class="pl-sprout"><path class="pl-stem" d="M50 60V45"/><path class="pl-leaf" d="M50 47c-2-7-9-9-14-7 1 6 7 9 14 7z"/><path class="pl-leaf" d="M50 44c2-8 9-10 15-8-1 7-8 10-15 8z"/></g>' : '';
    return `<svg class="pl-svg" viewBox="0 0 100 100" aria-hidden="true"><g class="pl-g">${o}<circle class="pl-jo" cx="50" cy="50" r="16"/>${b}<circle class="pl-jb" cx="50" cy="50" r="10.5"/>${w}${lk}</g>${centre}` +
      `<g class="pl-pin"><path d="M79 25l-6 14" stroke="${K}" stroke-width="4" stroke-linecap="round"/><circle cx="80" cy="20" r="11.5"/><path d="M76 15.5a5 5 0 0 1 4.5-2" stroke="rgba(255,255,255,.7)" stroke-width="2.8" fill="none" stroke-linecap="round"/></g></svg>`;
  }

  const css = `
  .pl { display: flex; flex-direction: column; align-items: center; gap: 10px; width: min(100%, var(--pl-w, 460px)); margin-inline: auto; }
  .pl-board { --pl-sp: 1; width: 100%; box-sizing: border-box; padding: clamp(6px, 2vw, 10px); border: 2px solid var(--ill-ink); border-radius: 16px; background: var(--p-navy);
    box-shadow: inset 0 -5px 0 rgba(0, 0, 0, .3), 0 4px 0 var(--ill-shadow); touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  [data-theme="dark"] .pl-board { box-shadow: inset 0 -5px 0 rgba(0, 0, 0, .3), 0 4px 0 rgba(0, 0, 0, .55); }
  .pl-grid { display: grid; width: 100%; aspect-ratio: 1; border-radius: 8px; overflow: hidden; }
  .pl-wrap .pl-grid { border-radius: 4px; }
  .pl-wrap .pl-board { background: repeating-linear-gradient(45deg, var(--p-navy) 0 8px, color-mix(in srgb, var(--p-navy) 82%, var(--p-blue)) 8px 16px); }
  .pl-t { position: relative; display: block; min-width: 0; min-height: 0; padding: 0; margin: 0; border: 0; border-radius: 0; cursor: pointer; background: #F1E6CE;
    box-shadow: inset 0 0 0 .5px rgba(35, 31, 42, .22); -webkit-tap-highlight-color: transparent; transition: background .2s; }
  .pl-t.wet { background: #E2EEF2; }
  .pl-t.lock { background: #DECDAA; }
  .pl-t.lock.wet { background: #C9DCE2; }
  .pl-t:focus-visible { outline: none; }
  .pl-t.pl-no { animation: pl-no .22s; }
  .pl-svg { display: block; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
  .pl-g { transform-box: view-box; transform-origin: 50% 50%; transition: transform .17s cubic-bezier(.3, 1.5, .55, 1); }
  .pl-o { stroke: ${K}; stroke-width: 31; fill: none; }
  .pl-jo { fill: ${K}; }
  .pl-b { stroke: #CDC6B8; stroke-width: 19; fill: none; transition: stroke .22s var(--dl, 0ms); }
  .pl-jb { fill: #CDC6B8; transition: fill .22s var(--dl, 0ms); }
  .pl-w { stroke: #A39B8B; stroke-width: 5; fill: none; transition: stroke .22s var(--dl, 0ms); }
  .wet .pl-b { stroke: #3B8FDB; }
  .wet .pl-jb { fill: #3B8FDB; }
  .wet .pl-w { stroke: #D2EDFF; stroke-dasharray: 9 11; animation: pl-flow calc(.9s / var(--pl-sp)) linear infinite; }
  .wet .pl-w.in { animation-direction: reverse; }
  .pl-lk { display: none; fill: #fff; stroke: ${K}; stroke-width: 3; }
  .pl-lk.on { display: inline; animation: pl-drip 1s ease-in-out infinite; transform-box: fill-box; transform-origin: 50% 50%; }
  .pl-pump { fill: #F2C641; stroke: ${K}; stroke-width: 4; }
  .pl-drop { fill: #3B8FDB; stroke: ${K}; stroke-width: 3; stroke-linejoin: round; }
  .pl-gl { stroke: rgba(255, 255, 255, .75); stroke-width: 2.6; fill: none; stroke-linecap: round; }
  .pl-pulse { fill: none; stroke: #F2C641; stroke-width: 3; opacity: 0; transform-box: fill-box; transform-origin: 50% 50%; animation: pl-pulse 2.2s ease-out infinite; }
  .pl-pot { fill: #A9855C; stroke: ${K}; stroke-width: 4; transition: fill .25s var(--dl, 0ms); }
  .pl-seed { fill: #5E4630; }
  .pl-sprout { display: none; }
  .wet .pl-pot { fill: #5DAA6B; }
  .wet .pl-seed { display: none; }
  .wet .pl-sprout { display: inline; transform-box: view-box; transform-origin: 50% 60%; animation: pl-grow .45s var(--dl, 0ms) cubic-bezier(.3, 1.6, .5, 1) both; }
  .pl-stem { stroke: ${K}; stroke-width: 4; stroke-linecap: round; }
  .pl-leaf { fill: #C8F0A6; stroke: ${K}; stroke-width: 2.6; stroke-linejoin: round; }
  .pl-pin { display: none; }
  .pl-pin circle { fill: #D6453D; stroke: ${K}; stroke-width: 3; }
  .lock .pl-pin { display: inline; }
  .pl-done .pl-pin, .pl-done .pl-lk { display: none; }
  .hint .pl-pin circle { fill: #F2C641; }
  .pl-ghost { position: relative; overflow: hidden; opacity: .5; background: #F1E6CE; pointer-events: none; }
  .pl-ghost .pl-svg { position: absolute; }
  .pl-ghost.t { box-shadow: inset 0 -2px 0 var(--p-navy); } .pl-ghost.b { box-shadow: inset 0 2px 0 var(--p-navy); }
  .pl-ghost.l { box-shadow: inset -2px 0 0 var(--p-navy); } .pl-ghost.r { box-shadow: inset 2px 0 0 var(--p-navy); }
  .pl-ghost.t .pl-svg, .pl-ghost.b .pl-svg { width: 100%; height: auto; aspect-ratio: 1; left: 0; }
  .pl-ghost.t .pl-svg { bottom: 0; } .pl-ghost.b .pl-svg { top: 0; }
  .pl-ghost.l .pl-svg, .pl-ghost.r .pl-svg { height: 100%; width: auto; aspect-ratio: 1; top: 0; }
  .pl-ghost.l .pl-svg { right: 0; } .pl-ghost.r .pl-svg { left: 0; }
  .pl-ghost .pl-pulse { display: none; }
  .pl-won .pl-t .pl-svg { animation: pl-pop .42s var(--wd, 0ms) both; }
  .pl-legend { margin: 0; font-size: 12.5px; color: var(--muted); text-align: center; max-width: 440px; line-height: 1.4; }
  .pl-legend b { color: var(--ink); }
  @keyframes pl-flow { to { stroke-dashoffset: -20; } }
  @keyframes pl-drip { 50% { transform: scale(.7); } }
  @keyframes pl-pulse { 0% { opacity: .8; transform: scale(.95); } 100% { opacity: 0; transform: scale(1.45); } }
  @keyframes pl-grow { from { transform: scale(.2); } to { transform: none; } }
  @keyframes pl-pop { 40% { transform: scale(1.14); filter: brightness(1.12); } }
  @keyframes pl-no { 25% { transform: translateX(-3px); } 75% { transform: translateX(3px); } }
  @media (prefers-reduced-motion: reduce) {
    .pl-g, .pl-b, .pl-jb, .pl-w, .pl-pot, .pl-t { transition: none; }
    .wet .pl-w, .pl-lk.on, .pl-pulse, .wet .pl-sprout, .pl-won .pl-t .pl-svg, .pl-t.pl-no { animation: none; }
  }
  `;

  App.register({
    id: 'pipe-link',
    name: T('Pipe Link', 'Buizenwerk'),
    cat: 'logic',
    by: 'IAMichan',
    added: '2026-12-10',
    changes: [{ by: 'IAMichan', date: '2026-12-11', what: T('Endless levels after the last level, each a little harder.', 'Eindeloze levels na het laatste level, telkens iets moeilijker.') }],
    badge: T('New', 'Nieuw'),
    desc: T('Turn the pipe tiles until water from the pump reaches every pipe.', 'Draai de buizen tot het water uit de pomp elke buis bereikt.'),
    tags: 'pipes plumbing network rotate water connect net puzzle buizen leidingen loodgieter draaien water verbinden netwerk',
    icon: '<path d="M3 8h7a6 6 0 0 1 6 6v7"/><path d="M3 14h5a2 2 0 0 1 2 2v5"/><path d="M3 6.5v9.5M8.5 21h9"/><path d="M19.5 3.5c-1.2 1.6-1.8 2.6-1.8 3.4a1.8 1.8 0 0 0 3.6 0c0-.8-.6-1.8-1.8-3.4z"/>',
    art: (function () {
      const O = `stroke="${K}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
      const pipe = 'M8 17H40M24 17V31';
      return `<rect x="1" y="1" width="46" height="46" rx="11" fill="#7B5CC8" ${O}/>` +
        '<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)"/>' +
        '<ellipse cx="24" cy="42" rx="15" ry="2.6" fill="rgba(35,31,42,.24)"/>' +
        `<path d="${pipe}" fill="none" stroke="${K}" stroke-width="13.6" stroke-linejoin="round"/>` +
        `<path d="${pipe}" fill="none" stroke="#3B8FDB" stroke-width="10" stroke-linejoin="round"/>` +
        '<path d="M11 14.6h9M27.5 14.6H36" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.6" stroke-linecap="round"/>' +
        `<rect x="4" y="9.5" width="6" height="15" rx="1.6" fill="#CDC6B8" ${O}/><rect x="38" y="9.5" width="6" height="15" rx="1.6" fill="#CDC6B8" ${O}/>` +
        `<rect x="16.5" y="29" width="15" height="5.5" rx="1.6" fill="#CDC6B8" ${O}/>` +
        `<circle cx="24" cy="17" r="7.6" fill="#F2C641" ${O}/><path d="M24 12.8v8.4M19.8 17h8.4" stroke="${K}" stroke-width="2" stroke-linecap="round"/>` +
        `<path d="M24 35.6c-2 2.5-3 4-3 5.2a3 3 0 0 0 6 0c0-1.2-1-2.7-3-5.2z" fill="#8FD0FA" ${O}/>` +
        '<path d="M5.6 12v6M40 12v6" stroke="rgba(255,255,255,.6)" stroke-width="1.4" stroke-linecap="round"/>';
    })(),
    help: T(`<p>Every tile holds a piece of pipe. Turn the tiles so the water from the <b>pump</b> runs through every pipe on the board. You win when everything is connected and there are <b>no loose ends</b>: every pipe end meets another pipe, and every bud at the end of a line sprouts.</p>
      <ul><li><b>Tap</b> a tile to turn it a quarter clockwise. <b>Right-click</b> (or X) turns it back.</li>
      <li><b>Press and hold</b> (or F) to pin a tile you are sure of, so it can't turn by accident. Hold it again to unpin.</li>
      <li>Wet pipes are blue with water running through them; dry pipes are pale. A white dot marks a pipe end that leaks.</li>
      <li>Pipes at the edge can't point off the board, which is a good place to start.</li></ul>
      <h3>Sizes</h3><ul><li><b>Easy</b> 5×5, <b>Normal</b> 7×7, <b>Hard</b> 9×9.</li>
      <li><b>Expert</b> 11×11 with edges that wrap around: a pipe that leaves one side comes back on the opposite side. The faded strips around the board show what is on the other side.</li></ul>
      <p><b>Hint</b> turns one tile the right way and pins it, but adds time. In the <b>levels</b> the boards grow from 4×4 to 9×9 and end with wrap-around boards; be quick for three stars.</p>`,
    `<p>Elke tegel heeft een stuk buis. Draai de tegels zo dat het water uit de <b>pomp</b> door elke buis op het bord loopt. Je wint als alles verbonden is en er <b>geen losse eindjes</b> zijn: elk uiteinde sluit op een andere buis aan, en elk knopje aan het eind van een leiding loopt uit.</p>
      <ul><li><b>Tik</b> op een tegel om hem een kwartslag met de klok mee te draaien. <b>Rechtsklik</b> (of X) draait hem terug.</li>
      <li><b>Houd ingedrukt</b> (of F) om een tegel waar je zeker van bent vast te pinnen, zodat hij niet per ongeluk draait. Nog eens vasthouden maakt hem los.</li>
      <li>Natte buizen zijn blauw en er stroomt water door; droge buizen zijn bleek. Een wit bolletje wijst een lekkend uiteinde aan.</li>
      <li>Buizen aan de rand kunnen niet van het bord af wijzen: een goede plek om te beginnen.</li></ul>
      <h3>Groottes</h3><ul><li><b>Makkelijk</b> 5×5, <b>Normaal</b> 7×7, <b>Moeilijk</b> 9×9.</li>
      <li><b>Expert</b> 11×11 met randen die rondlopen: een buis die aan de ene kant het bord verlaat, komt er aan de overkant weer in. De vage randen rond het bord laten zien wat er aan de overkant ligt.</li></ul>
      <p><b>Hint</b> draait één tegel goed en pint hem vast, maar kost tijd. In de <b>levels</b> groeit het bord van 4×4 naar 9×9, en aan het eind lopen de randen rond; wees snel voor drie sterren.</p>`),
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Choose a tile', 'Kies een tegel') },
      { keys: ['Enter', 'Space'], pad: 'A', touch: T('Tap a tile', 'Tik op een tegel'), do: T('Turn clockwise', 'Met de klok mee draaien') },
      { keys: 'X', pad: 'X', do: T('Turn back (anticlockwise)', 'Terugdraaien (tegen de klok in)') },
      { keys: 'F', pad: 'Y', touch: T('Tap and hold a tile', 'Tik en houd een tegel vast'), do: T('Pin or unpin the tile', 'Tegel vastpinnen of losmaken') },
      { keys: 'Ctrl+Z', pad: 'LB', touch: T('Tap the Undo button', 'Tik op Ongedaan maken'), do: T('Undo', 'Ongedaan maken') },
      { keys: 'H', pad: 'RB', touch: T('Tap the Hint button', 'Tik op Hint'), do: T('Hint', 'Hint') },
    ],
    tutorial: {
      options: { lvl: 'easy' },
      seed: 2026,
      steps: [
        { target: '.pl-t.src', text: T('This is the pump. Water flows from it through every pipe that connects. Your job: fill every pipe on the board.', 'Dit is de pomp. Het water stroomt hieruit door elke buis die aansluit. Jouw taak: vul elke buis op het bord.') },
        { target: '.pl-board', waitFor: 'turn', text: T('Tap a tile to turn it a quarter clockwise. Right-click or press X to turn it back. Try it now.', 'Tik op een tegel om hem een kwartslag met de klok mee te draaien. Rechtsklik of druk op X om terug te draaien. Probeer het maar.') },
        { target: '.pl-board', text: T('Wet pipes turn blue with running water, and the buds at the ends sprout. A white dot shows a loose end that leaks.', 'Natte buizen worden blauw met stromend water, en de knopjes aan de uiteinden lopen uit. Een wit bolletje wijst een los eindje aan dat lekt.') },
        { target: '.pl-board', text: T('Sure a tile is right? Press and hold it (or press F) to pin it, so it can’t turn by accident.', 'Zeker dat een tegel goed ligt? Houd hem ingedrukt (of druk op F) om hem vast te pinnen, zodat hij niet per ongeluk draait.') },
        { target: '.tb-hint', text: T('Stuck? A hint turns one tile the right way and pins it, but adds time. Now water the whole garden!', 'Vast? Een hint draait één tegel goed en pint hem vast, maar kost tijd. Bewater nu de hele tuin!') },
      ],
    },
    score: { unit: 'time', better: 'min' },
    daily: true,
    zen: true,
    undo: true,
    hints: { cost: T('Adds time', 'Kost tijd') },
    tune: TUNE,
    css,
    bestLabel: (rec) => { const v = rec.get('best:normal', null); if (v != null) return App.fmtTime(v) + ' · 7×7'; const w = rec.get('stat:wins', 0); return w ? T(w + ' solved', w + ' opgelost') : null; },
    levels: {
      count: LEVELS.length,
      get: (k) => pipeLevel(LEVELS[k - 1]),
      endless: (k) => pipeLevel(endlessLevel(k)),
      worlds: [[T('Garden hose', 'Tuinslang'), 1], [T('Backyard', 'Achtertuin'), 11], [T('Allotment', 'Volkstuin'), 21], [T('Greenhouse', 'Kas'), 31], [T('Waterworks', 'Waterleiding'), 41], [T('Round the bend', 'Rondom'), 51]],
    },
    achievements: [
      { id: 'clean', name: T('Clean hands', 'Schone handen'), desc: T('Solve a 9×9 or bigger board without hints.', 'Los een bord van 9×9 of groter op zonder hints.'), icon: 'bulb', test: (e) => e.win && !e.hints && e.data && e.data.n >= 9 },
      { id: 'sprint', name: T('Plumber’s sprint', 'Spurtende loodgieter'), desc: T('Solve a 9×9 or bigger board within 2 minutes.', 'Los een bord van 9×9 of groter op binnen 2 minuten.'), icon: 'bolt', test: (e) => e.win && e.data && e.data.n >= 9 && e.score <= 120 },
      { id: 'expert', name: T('Round the world', 'De wereld rond'), desc: T('Solve an 11×11 board with wrap-around edges.', 'Los een bord van 11×11 met rondlopende randen op.'), icon: 'trophy', test: (e) => e.win && e.data && e.data.wrap && e.data.n >= 11 },
      { id: 'sharp', name: T('Not a turn too many', 'Geen draai te veel'), desc: T('Solve a 7×7 or bigger board without hints, with at most 5 turns more than needed.', 'Los een bord van 7×7 of groter op zonder hints, met hoogstens 5 draaien meer dan nodig.'), icon: 'starFill', test: (e) => e.win && !e.hints && e.data && e.data.n >= 7 && e.data.turns <= e.data.need + 5 },
      { id: 'quick', name: T('Quick fix', 'Snelle klus'), desc: T('Solve a 5×5 or bigger board within 20 seconds.', 'Los een bord van 5×5 of groter op binnen 20 seconden.'), icon: 'clock', test: (e) => e.win && e.data && e.data.n >= 5 && e.score <= 20 },
      { id: 'w50', name: T('Master plumber', 'Meesterloodgieter'), desc: T('Solve 50 puzzles.', 'Los 50 puzzels op.'), icon: 'crown', test: () => App.records('pipe-link').get('stat:wins', 0) >= 50 },
    ],

    mount(root, ctx) {
      const { h } = ctx;
      const isLevel = ctx.mode === 'level';
      const lvl = isLevel ? null : ctx.option('lvl', 'normal');
      const base = SIZES[lvl] || SIZES.normal;
      const n0 = isLevel ? ctx.option('n', 7) : base[0];
      const n = Math.max(3, Math.min(13, n0 + (isLevel ? 0 : ctx.tune('size'))));
      const wrap = isLevel ? !!ctx.option('wrap', 0) : !!base[1];
      const junc = isLevel ? ctx.option('junc', 15) : ctx.tune('junc');
      const mess = ctx.tune('mess'), limit = ctx.zen ? 0 : ctx.tune('limit') * 60;
      const N = n * n;
      const nb = (i, d) => nbOf(n, wrap, i, d);
      const reduced = App.reducedMotion();

      /* ---------- the puzzle: resume a saved one made with the same values, or make a new one from the seed ---------- */
      const tk = [n, wrap ? 1 : 0, junc, mess, isLevel ? ctx.session.level : lvl].join();
      let st = ctx.load();
      const okSave = st && st.v === 1 && st.tk === tk && !st.done && Array.isArray(st.m) && st.m.length === N && Array.isArray(st.r) && st.r.length === N && Array.isArray(st.lock) && st.lock.length === N;
      if (!okSave) {
        const g = generate(n, wrap, ctx.rng, junc / 100);
        const r = new Array(N).fill(0);
        const pickT = ctx.shuffle(ctx.range(N)).slice(0, Math.max(1, Math.round((N * mess) / 100)));
        pickT.forEach((i) => { r[i] = ctx.rand(4); });
        st = { v: 1, tk, m: g.m, src: g.src, r, lock: new Array(N).fill(0), time: 0, hints: 0, turns: 0, need: 0 };
        // never start solved: give a tile that is still right a quarter turn
        for (let guard = 0; guard < 4 && flowOf(st).solved; guard++) {
          const i = pickT.find((k) => bits(st.m[k]) < 4 && rotM(st.m[k], r[k]) === st.m[k]) ?? pickT[0];
          r[i] = (r[i] + 1) & 3;
        }
        st.need = st.m.reduce((s, m, i) => s + cost(fixes(m, st.r[i])[0] || 0), 0);
      }
      const src = st.src;
      const ang = st.r.slice(); // quarter turns shown, counted without wrapping so the animation always turns the right way
      // distance from the pump along the stored solution: hints follow the water outwards
      const solDist = (() => {
        const d = new Int16Array(N).fill(-1), q = [src];
        d[src] = 0;
        for (let k = 0; k < q.length; k++) { const a = q[k]; for (let e = 0; e < 4; e++) if ((st.m[a] >> e) & 1) { const b = nb(a, e); if (b >= 0 && d[b] < 0) { d[b] = d[a] + 1; q.push(b); } } }
        return d;
      })();

      /** Where the water gets to: distance from the pump per tile (-1 dry), the side it comes in from, and loose ends. */
      function flowOf(s) {
        const cm = s.m.map((m, i) => rotM(m, s.r[i]));
        const dist = new Int16Array(N).fill(-1), from = new Int8Array(N).fill(-1), leak = new Uint8Array(N), q = [s.src];
        dist[s.src] = 0;
        for (let k = 0; k < q.length; k++) {
          const a = q[k];
          for (let d = 0; d < 4; d++) {
            if (!((cm[a] >> d) & 1)) continue;
            const b = nbOf(n, wrap, a, d);
            if (b < 0 || dist[b] >= 0 || !((cm[b] >> ((d + 2) & 3)) & 1)) continue;
            dist[b] = dist[a] + 1; from[b] = (d + 2) & 3; q.push(b);
          }
        }
        let leaks = 0;
        for (let a = 0; a < N; a++) for (let d = 0; d < 4; d++) {
          if (!((cm[a] >> d) & 1)) continue;
          const b = nbOf(n, wrap, a, d);
          if (b < 0 || !((cm[b] >> ((d + 2) & 3)) & 1)) { leak[a] |= 1 << d; leaks++; }
        }
        return { dist, from, leak, wet: q.length, solved: q.length === N && !leaks };
      }

      /* ---------- view ---------- */
      let done = false;
      const bar = ctx.bar([
        { key: 'time', label: limit ? T('Left', 'Nog') : T('Time', 'Tijd'), value: ctx.fmtTime(limit || st.time) },
        { key: 'turns', label: T('Turns', 'Draaien'), value: st.turns },
        { key: 'wet', label: T('Watered', 'Bewaterd'), value: '0%', hl: true },
      ]);
      const timer = ctx.timer((s) => {
        if (!limit) { bar.set('time', ctx.fmtTime(s)); return; }
        bar.set('time', ctx.fmtTime(Math.max(0, limit - s)));
        const el = bar.querySelectorAll('.stat')[0];
        if (el) el.classList.toggle('warn', limit - s <= 20);
        if (s >= limit && !done) timeUp();
      });
      timer.reset(st.time);

      const cols = wrap ? `.42fr repeat(${n}, 1fr) .42fr` : `repeat(${n}, 1fr)`;
      const grid = h('div', { class: 'pl-grid', style: { gridTemplateColumns: cols, gridTemplateRows: cols } });
      const board = h('div', { class: 'pl-board' }, grid);
      board.style.setProperty('--pl-sp', ctx.tune('flow'));
      const off = wrap ? 2 : 1;
      const tiles = st.m.map((m, i) => {
        const btn = h('button', { type: 'button', class: 'pl-t' + (i === src ? ' src' : ''), dataset: { i }, style: { gridRow: String(((i / n) | 0) + off), gridColumn: String((i % n) + off) } });
        btn.innerHTML = tileSvg(m, i === src);
        const svg = btn.firstChild;
        grid.appendChild(btn);
        return { btn, svg, g: svg.querySelector('.pl-g'), w: [...svg.querySelectorAll('.pl-w')], lk: [...svg.querySelectorAll('.pl-lk')], kind: KIND(m) };
      });
      // wrap-around: faded strips around the board show the tiles on the opposite side
      const ghosts = [];
      if (wrap) {
        for (let k = 0; k < n; k++) {
          [['t', 1, k + 2, (n - 1) * n + k], ['b', n + 2, k + 2, k], ['l', k + 2, 1, k * n + n - 1], ['r', k + 2, n + 2, k * n]].forEach(([side, row, col, of]) => {
            const el = h('div', { class: 'pl-ghost ' + side, style: { gridRow: String(row), gridColumn: String(col) } });
            grid.appendChild(el);
            ghosts.push({ el, of });
          });
        }
      }

      let prev = null;
      function render(quiet) {
        const f = flowOf(st);
        let minNew = Infinity;
        if (prev) for (let i = 0; i < N; i++) if (f.dist[i] >= 0 && prev.dist[i] < 0) minNew = Math.min(minNew, f.dist[i]);
        const step = reduced ? 0 : 42 / ctx.tune('flow');
        tiles.forEach((t, i) => {
          const wet = f.dist[i] >= 0, fresh = prev && wet && prev.dist[i] < 0;
          t.g.style.transform = `rotate(${ang[i] * 90}deg)`;
          t.svg.classList.toggle('wet', wet);
          t.svg.classList.toggle('lock', !!st.lock[i]);
          t.svg.classList.toggle('hint', st.lock[i] === 2);
          t.svg.style.setProperty('--dl', fresh ? Math.round((f.dist[i] - minNew) * step) + 'ms' : '0ms');
          t.btn.classList.toggle('wet', wet);
          t.btn.classList.toggle('lock', !!st.lock[i]);
          const r = st.r[i];
          t.w.forEach((p) => p.classList.toggle('in', wet && f.from[i] === ((+p.dataset.d + r) & 3)));
          t.lk.forEach((c) => c.classList.toggle('on', wet && !!((f.leak[i] >> ((+c.dataset.d + r) & 3)) & 1)));
          t.btn.setAttribute('aria-label', (i === src ? T('Pump', 'Pomp') + ', ' : '') + KIND_NAME[t.kind] + ', ' + (wet ? T('watered', 'nat') : T('dry', 'droog')) + (st.lock[i] ? ', ' + T('pinned', 'vastgepind') : ''));
        });
        ghosts.forEach((gh) => { const c = tiles[gh.of].svg.cloneNode(true); c.querySelector('.pl-g').style.transition = 'none'; gh.el.replaceChildren(c); });
        bar.set('turns', st.turns);
        bar.set('wet', Math.floor((f.wet / N) * 100) + '%');
        ctx.canUndo(undo.length > 0 && !done);
        ctx.canHint(!done);
        if (!quiet && prev) {
          if (f.wet > prev.wet) {
            const fr = f.wet / N;
            ctx.tone(330 + fr * 520, 0.09, 'triangle', 0.05);
            ctx.timeout(() => ctx.tone(420 + fr * 640, 0.07, 'sine', 0.035), 70);
          } else if (f.wet < prev.wet) ctx.tone(200, 0.08, 'sine', 0.03);
        }
        prev = f;
        return f;
      }

      /* ---------- moves ---------- */
      const undo = [];
      const persist = () => { st.time = timer.get(); ctx.save(st); };
      let pinTold = false;
      function turn(i, k, fromUndo) {
        if (done || i < 0 || i >= N) return;
        if (st.lock[i] && !fromUndo) {
          const b = tiles[i].btn;
          b.classList.remove('pl-no'); void b.offsetWidth; b.classList.add('pl-no');
          ctx.tone(150, 0.06, 'square', 0.02);
          if (!pinTold) { pinTold = true; ctx.toast(T('This tile is pinned. Press and hold (or F) to unpin it.', 'Deze tegel is vastgepind. Houd hem ingedrukt (of druk op F) om hem los te maken.')); }
          return;
        }
        timer.start();
        ang[i] += k; st.r[i] = (st.r[i] + k + 4) & 3;
        if (!fromUndo) { st.turns++; undo.push({ i, k }); ctx.tutorialStep('turn'); }
        ctx.tone(k > 0 ? 760 : 640, 0.025, 'square', 0.012);
        const f = render();
        persist();
        if (f.solved) win();
      }
      function pin(i) {
        if (done || i < 0 || i >= N) return;
        undo.push({ i, pin: st.lock[i] });
        st.lock[i] = st.lock[i] ? 0 : 1;
        ctx.tone(st.lock[i] ? 520 : 380, 0.05, 'triangle', 0.04);
        ctx.vibrate(15);
        render(true);
        persist();
      }
      function doUndo() {
        if (done) return;
        const u = undo.pop();
        if (!u) return;
        if (u.pin != null) { st.lock[u.i] = u.pin; render(true); persist(); } else turn(u.i, -u.k, true);
      }
      ctx.onUndo(doUndo);
      ctx.onHint(() => {
        if (done) return false;
        // the tile nearest the pump (along the solution) that is not right yet
        let best = -1;
        for (let i = 0; i < N; i++) if (rotM(st.m[i], st.r[i]) !== st.m[i] && (best < 0 || solDist[i] < solDist[best])) best = i;
        if (best < 0) return false;
        const x = fixes(st.m[best], st.r[best])[0];
        st.hints++;
        for (let k = undo.length - 1; k >= 0; k--) if (undo[k].i === best) undo.splice(k, 1); // undo never takes a hint back
        timer.start();
        ang[best] += x === 3 ? -1 : x; st.r[best] = (st.r[best] + x) & 3; st.lock[best] = 2;
        ctx.sfx.good();
        const f = render();
        persist();
        if (f.solved) win();
        return true;
      });

      function stats(t) {
        const out = [[T('Time', 'Tijd'), ctx.fmtTime(t)], [T('Turns', 'Draaien'), st.turns]];
        if (st.hints) out.push(['Hints', st.hints]);
        return out;
      }
      function win() {
        if (done) return;
        done = true; timer.stop();
        const t = timer.get(), score = t + st.hints * ctx.tune('pen');
        st.done = true;
        ctx.clearSave();
        ctx.setStat('wins', ctx.stat('wins', 0) + 1);
        const nb2 = !isLevel && !ctx.sandbox && n === base[0] && ctx.setBest(lvl, score, 'min');
        const st2 = stats(t);
        if (st.hints) st2.unshift([T('Score', 'Score'), ctx.fmtTime(score), nb2]); else st2[0].push(nb2);
        // a wave of water from the pump outwards, then the end screen
        const f = prev;
        let far = 0;
        tiles.forEach((tl, i) => { far = Math.max(far, f.dist[i]); tl.svg.style.setProperty('--wd', f.dist[i] * 40 + 'ms'); });
        board.classList.add('pl-done');
        if (!reduced) board.classList.add('pl-won');
        [523, 659, 784].forEach((fq, k) => ctx.timeout(() => ctx.tone(fq, 0.12, 'triangle', 0.05), k * 90));
        ctx.vibrate(30);
        const shareGrid = n <= 9 ? Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => BOX[st.m[r * n + c]]).join('')) : undefined;
        ctx.timeout(() => ctx.finish({
          win: true, score, hints: st.hints,
          data: { n, wrap, time: t, turns: st.turns, need: st.need },
          title: T('Everything is flowing', 'Alles stroomt'),
          text: st.turns <= st.need + 5 && !st.hints ? T('Hardly a turn wasted. Proper plumbing!', 'Bijna geen draai verspild. Vakwerk!') : st.hints ? T(`Watered with ${st.hints} ${st.hints === 1 ? 'hint' : 'hints'}. Can you do it on your own?`, `Bewaterd met ${st.hints} ${st.hints === 1 ? 'hint' : 'hints'}. Lukt het ook zonder?`) : T(`Solved in ${st.turns} turns. It could be done in ${st.need}.`, `Opgelost in ${st.turns} draaien. Het kon in ${st.need}.`),
          stats: st2, shareGrid,
        }), reduced ? 350 : Math.min(1400, 500 + far * 40));
      }
      function timeUp() {
        if (done) return;
        done = true; timer.stop();
        ctx.clearSave();
        const f = prev, left = N - f.wet;
        ctx.finish({ win: false, score: limit, hints: st.hints, data: { n, wrap, time: limit, turns: st.turns, need: st.need },
          title: T('Time’s up', 'Tijd is op'),
          text: T(`You had ${ctx.fmtTime(limit)}. ${left} ${left === 1 ? 'tile was' : 'tiles were'} still dry.`, `Je had ${ctx.fmtTime(limit)}. Nog ${left} ${left === 1 ? 'tegel was' : 'tegels waren'} droog.`),
          stats: stats(limit) });
      }

      /* ---------- pointer: tap turns clockwise, right-click anticlockwise, press and hold pins ---------- */
      let press = null, lastTouch = 0;
      const tileOf = (e) => { const b = e.target.closest && e.target.closest('.pl-t'); return b && grid.contains(b) ? +b.dataset.i : -1; };
      const cancelPress = () => { if (press) { clearTimeout(press.timer); press = null; } };
      ctx.cleanup(cancelPress);
      ctx.on(grid, 'pointerdown', (e) => {
        if (e.button > 0) return;
        const i = tileOf(e);
        if (i < 0 || done) return;
        if (e.pointerType !== 'mouse') lastTouch = Date.now();
        cancelPress();
        const p = { i, id: e.pointerId, x: e.clientX, y: e.clientY, held: false };
        p.timer = setTimeout(() => { p.held = true; pin(p.i); }, 430);
        press = p;
      });
      ctx.on(grid, 'pointermove', (e) => {
        if (!press || e.pointerId !== press.id) return;
        if (Math.abs(e.clientX - press.x) + Math.abs(e.clientY - press.y) > 14) cancelPress();
      });
      ctx.on(grid, 'pointerup', (e) => {
        if (!press || e.pointerId !== press.id) return;
        const p = press;
        clearTimeout(p.timer); press = null;
        if (e.pointerType !== 'mouse') lastTouch = Date.now();
        if (!p.held && tileOf(e) === p.i) turn(p.i, 1);
      });
      ctx.on(grid, 'pointercancel', cancelPress);
      ctx.on(grid, 'contextmenu', (e) => {
        e.preventDefault();
        if (Date.now() - lastTouch < 900) return; // a long press on a touch screen: that pins, it doesn't turn
        const i = tileOf(e);
        if (i >= 0) turn(i, -1);
      });
      // assistive tech clicks a button without pointer events (detail 0); a key the grid already handled is skipped
      let keyAt = 0;
      ctx.on(grid, 'click', (e) => {
        if (e.detail !== 0 || Date.now() - keyAt < 500) return;
        const i = tileOf(e);
        if (i >= 0) turn(i, 1);
      });

      /* ---------- keyboard and controller ---------- */
      const cursor = ctx.input.grid(grid, '.pl-t', {
        cols: n, wrap,
        start: () => src,
        activate: (el) => { keyAt = Date.now(); turn(+el.dataset.i, 1); },
        secondary: (el) => { keyAt = Date.now(); turn(+el.dataset.i, -1); },
      });
      ctx.input.on('tertiary', () => { const el = cursor.cell; if (!el || done) return false; pin(+el.dataset.i); return true; }, { keys: { f: 'tertiary' } });

      /* ---------- around the board ---------- */
      const newBtn = isLevel || ctx.locked ? null : ctx.btn(T('New puzzle', 'Nieuwe puzzel'), () => { ctx.clearSave(); ctx.restart(); }, 'ghost', 'restart');
      const seg = isLevel ? null : ctx.optionSeg('lvl', LVL, 'normal');
      const legend = h('p', { class: 'pl-legend' }, wrap
        ? T('The edges wrap around: a pipe that leaves one side comes back on the opposite side. The faded strips show what is over there.', 'De randen lopen rond: een buis die aan de ene kant het bord verlaat, komt aan de overkant terug. De vage randen laten zien wat daar ligt.')
        : T('Tap: turn · Right-click or X: turn back · Hold or F: pin', 'Tik: draaien · Rechtsklik of X: terugdraaien · Vasthouden of F: vastpinnen'));
      const wrapEl = h('div', { class: 'pl' + (wrap ? ' pl-wrap' : ''), style: { '--pl-w': n <= 5 ? '400px' : n <= 7 ? '460px' : '520px' } }, board, legend);
      root.append(bar, wrapEl, seg || newBtn ? h('div', { class: 'g-row' }, seg, newBtn) : '');
      render(true);
      if (st.turns || st.hints) timer.start();
      persist();
    },
  });
})(window.App);
