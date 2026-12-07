(function () {
  const T = App.T;
  const css = `
  .sp { --sp-sh: var(--ill-shadow); --g: clamp(4px, 1.3vw, 6px); --sp-grain: repeating-linear-gradient(97deg, transparent 0 6px, rgba(110, 62, 20, .1) 6px 7.5px, transparent 7.5px 15px, rgba(255, 240, 210, .18) 15px 16px);
    position: relative; width: min(100%, 440px); aspect-ratio: 1; padding: clamp(14px, 4.2vw, 20px); box-sizing: border-box; border-radius: 14px; touch-action: none; container-type: inline-size;
    border: 2px solid var(--ill-ink); background: var(--sp-grain), var(--p-wood-d); box-shadow: inset 0 -4px 0 rgba(0, 0, 0, .22), 0 4px 0 var(--sp-sh); }
  [data-theme="dark"] .sp { --sp-sh: rgba(0, 0, 0, .55); }
  .sp::before { content: ""; position: absolute; inset: clamp(9px, 2.8vw, 14px); border-radius: 8px; border: 2px solid var(--ill-ink); background: color-mix(in srgb, var(--ill-ink) 55%, var(--p-wood-d)); box-shadow: inset 0 4px 0 rgba(0, 0, 0, .3); }
  .sp-in { position: absolute; inset: clamp(14px, 4.2vw, 20px); }
  .sp-t { all: unset; box-sizing: border-box; position: absolute; left: 0; top: 0; width: calc((100% - (var(--n) - 1) * var(--g)) / var(--n)); height: calc((100% - (var(--n) - 1) * var(--g)) / var(--n));
    transform: translate(calc(var(--x) * (100% + var(--g))), calc(var(--y) * (100% + var(--g)))); transition: transform .14s var(--ease), background .3s, color .3s; cursor: pointer;
    display: grid; place-items: center; border-radius: 7px; border: 2px solid var(--ill-ink); background: var(--sp-grain), var(--p-wood);
    box-shadow: inset 0 -4px 0 color-mix(in srgb, var(--p-wood-d) 80%, transparent), inset 0 2px 0 rgba(255, 240, 210, .45);
    font-weight: 800; letter-spacing: -.02em; font-variant-numeric: tabular-nums; color: var(--ill-ink); font-size: calc(36cqw / var(--n)); text-shadow: 0 1.5px 0 rgba(255, 240, 210, .55); }
  .sp-t.ok { color: var(--p-blue); }
  .sp-t.ok::after { content: ""; position: absolute; bottom: 13%; width: 16%; height: 4px; border-radius: 2px; background: currentColor; }
  .sp-t:focus-visible { outline: 3px solid var(--p-yellow); outline-offset: 1px; }
  .sp.done .sp-t { background: var(--sp-grain), var(--p-yellow); color: var(--ill-ink); box-shadow: inset 0 -4px 0 var(--p-orange), inset 0 2px 0 rgba(255, 255, 255, .5); }
  .sp.done .sp-t::after { display: none; }
  .sp-hint { font-size: 12.5px; color: var(--muted); text-align: center; }
  .sp-t.pic { color: transparent; text-shadow: none; background-repeat: no-repeat; }
  .sp-t.pic i { position: absolute; left: 5px; top: 3px; font-style: normal; font-size: 11px; font-weight: 800; color: rgba(255, 255, 255, .92); text-shadow: 0 1px 0 rgba(0, 0, 0, .55); }
  .sp-t.pic.ok::after { display: none; }
  .sp.done .sp-t.pic { background-color: transparent; box-shadow: none; border-color: transparent; border-radius: 0; }
  .sp.done .sp-t.pic i { display: none; }
  .sp-t.col { color: transparent; text-shadow: none; background: var(--sp-grain), var(--tc); box-shadow: inset 0 -4px 0 rgba(0, 0, 0, .18), inset 0 2px 0 rgba(255, 255, 255, .35); }
  .sp-t.col.ok::after { background: rgba(255, 255, 255, .8); }
  .sp.done .sp-t.col { background: var(--sp-grain), var(--tc); }
  .sp-goal { display: flex; align-items: center; gap: 10px; font-size: 12.5px; color: var(--muted); }
  .sp-goal .mini { display: grid; width: 54px; height: 54px; gap: 2px; padding: 3px; box-sizing: border-box; border: 2px solid var(--ill-ink); border-radius: 6px; background: var(--p-wood-d); }
  .sp-goal .mini i { border-radius: 2px; }
  .sp-goal .pic { width: 54px; height: 54px; border: 2px solid var(--ill-ink); border-radius: 6px; background-size: cover; }
  `;

  /* Pictures for the Picture variant: hand-drawn scenes (viewBox 0 0 100 100). */
  const K = '#231F2A';
  const PICS = [
    [T('Sunset', 'Zonsondergang'), `<rect width="100" height="100" fill="#F6C76B"/><rect width="100" height="38" fill="#EE8E33"/><rect y="38" width="100" height="16" fill="#F2A65A"/><circle cx="50" cy="56" r="17" fill="#D6453D" stroke="${K}" stroke-width="2"/><path d="M0 62h100v38H0z" fill="#3A78C9" stroke="${K}" stroke-width="2"/><path d="M14 72h20M58 70h26M30 82h28M70 86h18M8 92h14" stroke="#F6EBD3" stroke-width="2.5" stroke-linecap="round"/><path d="M0 62c14-10 26-12 38-4c-12 2-24 4-38 4zM100 62c-16-12-30-12-40-3c12 1 26 3 40 3z" fill="#4E9F5E" stroke="${K}" stroke-width="2"/><path d="M16 20l5-3 5 3M66 14l5-3 5 3M78 26l4-2 4 2" fill="none" stroke="${K}" stroke-width="2" stroke-linecap="round"/>`],
    [T('Cottage', 'Huisje'), `<rect width="100" height="100" fill="#A9D4F0"/><circle cx="82" cy="18" r="9" fill="#F2C641" stroke="${K}" stroke-width="2"/><path d="M0 74h100v26H0z" fill="#4E9F5E" stroke="${K}" stroke-width="2"/><rect x="22" y="46" width="44" height="34" fill="#F6EBD3" stroke="${K}" stroke-width="2.5"/><path d="M16 48l28-24 28 24z" fill="#D6453D" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><rect x="38" y="60" width="12" height="20" fill="#8A5A35" stroke="${K}" stroke-width="2"/><rect x="27" y="53" width="9" height="9" fill="#3A78C9" stroke="${K}" stroke-width="2"/><rect x="53" y="53" width="9" height="9" fill="#3A78C9" stroke="${K}" stroke-width="2"/><rect x="56" y="26" width="7" height="12" fill="#8A5A35" stroke="${K}" stroke-width="2"/><rect x="80" y="52" width="6" height="26" fill="#8A5A35" stroke="${K}" stroke-width="2"/><circle cx="83" cy="46" r="13" fill="#2E9C9A" stroke="${K}" stroke-width="2.5"/><path d="M8 30c4-4 10-4 14 0c3-3 8-2 9 2H6c-1-1 0-2 2-2z" fill="#fff" stroke="${K}" stroke-width="1.8"/>`],
    [T('Sailboat', 'Zeilboot'), `<rect width="100" height="100" fill="#BDE3F2"/><path d="M10 22c3-5 10-6 14-2c3-4 10-3 11 2z" fill="#fff" stroke="${K}" stroke-width="1.8"/><path d="M62 14c3-5 10-6 14-2c3-4 10-3 11 2z" fill="#fff" stroke="${K}" stroke-width="1.8"/><path d="M0 66h100v34H0z" fill="#22324F"/><path d="M0 66c8 4 17 4 25 0s17-4 25 0 17 4 25 0 17-4 25 0v8H0z" fill="#3A78C9"/><path d="M50 18v46" stroke="${K}" stroke-width="2.5"/><path d="M52 20l28 40H52z" fill="#F6EBD3" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><path d="M48 26L26 58h22z" fill="#D6453D" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><path d="M20 62h62l-9 12H29z" fill="#8A5A35" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><path d="M50 18l10 4-10 4" fill="#F2C641" stroke="${K}" stroke-width="2"/><path d="M14 86h14M60 84h20M34 92h18" stroke="#BDE3F2" stroke-width="2.5" stroke-linecap="round"/>`],
    [T('Fish', 'Vis'), `<rect width="100" height="100" fill="#2E9C9A"/><path d="M0 88c10-6 20-6 30 0s20 6 30 0 20-6 40 0v12H0z" fill="#E7C595" stroke="${K}" stroke-width="2"/><path d="M12 92c0-10 4-16 4-24M20 94c0-8-3-12-2-18" stroke="#4E9F5E" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M22 48c10-18 38-20 52 0c-14 20-42 18-52 0z" fill="#EE8E33" stroke="${K}" stroke-width="2.5"/><path d="M74 48l16-14v28z" fill="#F2C641" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><path d="M44 34v28M54 36v24" stroke="#F6EBD3" stroke-width="4"/><circle cx="32" cy="45" r="3.4" fill="#fff" stroke="${K}" stroke-width="2"/><circle cx="32" cy="45" r="1.4" fill="${K}"/><path d="M42 30l8-10 8 12" fill="#D6453D" stroke="${K}" stroke-width="2" stroke-linejoin="round"/><g fill="none" stroke="#F6EBD3" stroke-width="2"><circle cx="16" cy="32" r="3"/><circle cx="12" cy="20" r="4"/><circle cx="18" cy="10" r="2.5"/><circle cx="82" cy="16" r="3"/></g>`],
    [T('Rocket', 'Raket'), `<rect width="100" height="100" fill="#22324F"/><g fill="#F2C641"><circle cx="14" cy="16" r="2"/><circle cx="80" cy="12" r="2.4"/><circle cx="88" cy="44" r="1.8"/><circle cx="10" cy="60" r="2.2"/><circle cx="24" cy="86" r="1.6"/><circle cx="84" cy="80" r="2"/></g><circle cx="22" cy="36" r="9" fill="#E0679A" stroke="${K}" stroke-width="2"/><path d="M13 36c4-2 14-2 18 0" stroke="${K}" stroke-width="1.6" fill="none"/><path d="M50 12c12 10 14 30 10 50H40c-4-20-2-40 10-50z" fill="#F6EBD3" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><path d="M50 12c5 4 8 8 9 14H41c1-6 4-10 9-14z" fill="#D6453D" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="50" cy="38" r="6" fill="#3A78C9" stroke="${K}" stroke-width="2.5"/><path d="M40 48l-10 16h11zM60 48l10 16H59z" fill="#D6453D" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><path d="M42 62c2 10 4 16 8 22 4-6 6-12 8-22z" fill="#EE8E33" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><path d="M46 64c1 6 2 9 4 12 2-3 3-6 4-12z" fill="#F2C641"/>`],
    [T('Mushroom', 'Paddenstoel'), `<rect width="100" height="100" fill="#DCEFD8"/><path d="M0 76h100v24H0z" fill="#4E9F5E" stroke="${K}" stroke-width="2"/><path d="M8 76l3-8 3 8M84 76l3-9 3 9M64 78l2-6 2 6" fill="#2E7D4A" stroke="${K}" stroke-width="1.6"/><path d="M40 52h20l3 26H37z" fill="#F6EBD3" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><path d="M14 52c0-22 16-34 36-34s36 12 36 34z" fill="#D6453D" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><g fill="#F6EBD3" stroke="${K}" stroke-width="1.8"><circle cx="34" cy="34" r="5"/><circle cx="54" cy="27" r="4"/><circle cx="70" cy="40" r="5"/><circle cx="24" cy="46" r="3"/><circle cx="48" cy="44" r="3.5"/></g><circle cx="46" cy="64" r="2" fill="${K}"/><circle cx="54" cy="64" r="2" fill="${K}"/><path d="M80 12l3 3M86 8l-1 5M90 16l-5 1" stroke="#EE8E33" stroke-width="2" stroke-linecap="round"/>`],
    [T('Owl', 'Uil'), `<rect width="100" height="100" fill="#3B2E5A"/><circle cx="80" cy="20" r="11" fill="#F6EBD3" stroke="${K}" stroke-width="2"/><circle cx="76" cy="17" r="2.5" fill="#E5D8BC"/><g fill="#F2C641"><circle cx="12" cy="12" r="1.8"/><circle cx="30" cy="22" r="1.4"/><circle cx="58" cy="8" r="1.6"/></g><path d="M0 82c30-6 70-6 100 0" stroke="#8A5A35" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M28 80c-4-30 6-48 22-48s26 18 22 48z" fill="#8A5A35" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><path d="M30 36l4-12 8 9M70 36l-4-12-8 9" fill="#8A5A35" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><path d="M36 60c4 12 24 12 28 0c-2 14-26 14-28 0z" fill="#E7C595" stroke="${K}" stroke-width="2"/><circle cx="40" cy="46" r="8" fill="#F6EBD3" stroke="${K}" stroke-width="2.5"/><circle cx="60" cy="46" r="8" fill="#F6EBD3" stroke="${K}" stroke-width="2.5"/><circle cx="40" cy="46" r="3.5" fill="${K}"/><circle cx="60" cy="46" r="3.5" fill="${K}"/><path d="M47 53l3 6 3-6z" fill="#EE8E33" stroke="${K}" stroke-width="1.8" stroke-linejoin="round"/><path d="M40 80l-2 5M46 80l0 5M56 80l0 5M62 80l2 5" stroke="#F2C641" stroke-width="2.5" stroke-linecap="round"/>`],
    [T('Windmill', 'Molen'), `<rect width="100" height="100" fill="#BFE1F5"/><path d="M0 70h100v30H0z" fill="#4E9F5E" stroke="${K}" stroke-width="2"/><g stroke="${K}" stroke-width="1.6"><circle cx="10" cy="82" r="3" fill="#D6453D"/><circle cx="22" cy="88" r="3" fill="#F2C641"/><circle cx="76" cy="84" r="3" fill="#E0679A"/><circle cx="88" cy="90" r="3" fill="#D6453D"/><circle cx="64" cy="92" r="3" fill="#F2C641"/><circle cx="14" cy="94" r="3" fill="#E0679A"/></g><path d="M40 82l4-40h12l4 40z" fill="#8A5A35" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><path d="M40 44l10-10 10 10z" fill="#5E3B22" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><rect x="46" y="66" width="8" height="16" fill="#F6EBD3" stroke="${K}" stroke-width="2"/><g fill="#F6EBD3" stroke="${K}" stroke-width="2" stroke-linejoin="round"><path d="M50 40L24 14l6-6 24 28z"/><path d="M50 40l26-26 6 6-28 24z"/><path d="M50 40L76 66l-6 6-24-28z"/><path d="M50 40L24 66l-6-6 28-24z"/></g><circle cx="50" cy="40" r="3.5" fill="#D6453D" stroke="${K}" stroke-width="2"/>`],
  ];
  const picUrl = (k) => 'url("data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">${PICS[k][1]}</svg>`) + '")';
  const COLORS = ['var(--p-red)', 'var(--p-orange)', 'var(--p-yellow)', 'var(--p-green)', 'var(--p-teal)', 'var(--p-blue)', 'var(--p-purple)', 'var(--p-pink)', 'var(--p-navy)'];
  const PATS = {
    rows: (r, c) => r, cols: (r, c) => c, diag: (r, c) => r + c,
    rings: (r, c, n) => Math.min(r, c, n - 1 - r, n - 1 - c), halves: (r, c, n) => (r < n / 2 ? 0 : 2) + (c < n / 2 ? 0 : 1),
  };
  const VARS = [['std', T('Numbers', 'Getallen')], ['col', T('Colours', 'Kleuren')], ['pic', T('Picture', 'Plaatje')], ['lim', T('Move limit', 'Zettenlimiet')]];
  const LIMIT = { 3: 70, 4: 220, 5: 550 };
  const FAIR = { 3: 30, 4: 90, 5: 200 };
  const vOpt = (ctx, k, d) => { const v = ctx.locked ? ((ctx.session.options || {})[k] ?? d) : ctx.setting(k, d); if (v !== d) ctx.option(k, v); return v; };
  const lvOpt = (ctx, k, d) => (ctx.locked && k in (ctx.session.options || {}) ? ctx.option(k, d) : d);

  const LEVELS = (() => {
    const out = [];
    const add = (size, steps, kind, extra) => out.push(Object.assign({ size, steps, kind }, extra || {}));
    [6, 8, 10, 12, 14, 16, 20, 24, 28, 34].forEach((s) => add(3, s, 'num'));
    [12, 16, 20, 26, 40].forEach((s) => add(3, s, 'col', { pat: 'rows' }));
    [20, 26, 32, 40, 50].forEach((s) => add(4, s, 'col', { pat: 'rows' }));
    [12, 18, 24, 30, 40].forEach((s, i) => add(3, s, 'pic', { pic: i }));
    [20, 30, 40, 50, 60].forEach((s, i) => add(4, s, 'pic', { pic: (i + 5) % PICS.length }));
    [20, 26, 32, 40, 60].forEach((s) => add(3, s, 'num', { limit: Math.round(Math.min(s, FAIR[3]) * 1.6 + 10) }));
    [30, 40, 50, 60, 80].forEach((s) => add(4, s, 'num', { limit: Math.round(Math.min(s, FAIR[4]) * 1.5 + 20) }));
    [[4, 40, 'cols'], [4, 50, 'diag'], [4, 60, 'rings'], [4, 80, 'halves'], [4, 120, 'diag'], [5, 50, 'rows'], [5, 70, 'rings'], [5, 90, 'cols'], [5, 110, 'diag'], [5, 140, 'halves']].forEach(([n, s, pat]) => add(n, s, 'col', { pat }));
    [[5, 60, 'num'], [5, 80, 'pic', 1], [5, 100, 'num'], [5, 120, 'pic', 3], [5, 150, 'num'], [5, 180, 'pic', 7], [5, 200, 'num'], [4, 400, 'num', null, LIMIT[4]], [5, 300, 'pic', 4, 500], [5, 800, 'num', null, LIMIT[5]]].forEach(([n, s, k, pic, limit]) => add(n, s, k, Object.assign(pic != null ? { pic } : {}, limit ? { limit } : {})));
    return out;
  })();

  App.register({
    id: 'sliding-puzzle', name: T('Sliding Puzzle', 'Schuifpuzzel'), cat: 'puzzle',
    by: 'IAMichan', added: '2026-12-07',
    desc: T('Slide the tiles back into order.', 'Schuif de tegels terug op volgorde.'),
    tags: 'vijftien 15 puzzle schuiven fifteen sliding',
    daily: true,
    score: { unit: 'moves', better: 'min' },
    icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 12h17M12 3.5V12"/><path d="M14.5 16.2h3M16 14.7l1.5 1.5-1.5 1.5"/>',
    bestLabel: (rec) => { const v = rec.get('rec:size=4', null) ?? rec.get('rec:size=3', null); return v != null ? T(v + (v === 1 ? ' move' : ' moves'), v + ' zetten') : null; },
    help: T(`<p>Put the tiles in order from 1 at the top left to the highest number, with the empty space at the bottom right.</p>
      <h3>Controls</h3><ul><li>Tap a tile in the same row or column as the empty space: all the tiles in between slide along.</li>
      <li>The arrow keys slide a tile in that direction into the empty space.</li>
      <li>A tile in its correct spot gets a small line. Every tile you slide counts as one move.</li></ul>
      <h3>Variants</h3><ul>
      <li><b>Colours</b>: recreate the colour pattern. Tiles of the same colour are interchangeable.</li>
      <li><b>Picture</b>: put the drawing back together. The small number helps you along.</li>
      <li><b>Move limit</b>: solve within a maximum number of moves (70 on 3×3, 220 on 4×4, 550 on 5×5).</li></ul>
      <p>In the <b>levels</b> the puzzle is shuffled less and you know exactly how many moves you need for stars.</p>`, `<p>Zet de tegels op volgorde van 1 linksboven tot het hoogste getal, met het lege vak rechtsonder.</p>
      <h3>Bediening</h3><ul><li>Tik op een tegel in dezelfde rij of kolom als het lege vak: alle tegels ertussen schuiven mee.</li>
      <li>Pijltjestoetsen schuiven een tegel in die richting het lege vak in.</li>
      <li>Een tegel op zijn juiste plek krijgt een streepje. Elke verschoven tegel telt als één zet.</li></ul>
      <h3>Varianten</h3><ul>
      <li><b>Kleuren</b>: leg het kleurpatroon na. Tegels met dezelfde kleur zijn uitwisselbaar.</li>
      <li><b>Plaatje</b>: maak de tekening weer heel. Het kleine getal helpt je op weg.</li>
      <li><b>Zettenlimiet</b>: los op binnen een maximum aantal zetten (70 bij 3×3, 220 bij 4×4, 550 bij 5×5).</li></ul>
      <p>In de <b>levels</b> is de puzzel minder ver geschud en weet je precies hoeveel zetten er nodig zijn om sterren te halen.</p>`),
    css,
    levels: {
      count: LEVELS.length,
      get(k) {
        const L = LEVELS[k - 1];
        const options = { size: L.size, steps: L.steps, kind: L.kind };
        if (L.pat) options.pat = L.pat;
        if (L.pic != null) options.pic = L.pic;
        if (L.limit) options.limit = L.limit;
        const t3 = Math.round(Math.min(L.steps, FAIR[L.size]) * 1.25), t2 = Math.round(t3 * 1.6);
        const what = L.kind === 'pic' ? T('Complete the picture', 'Maak het plaatje heel') : L.kind === 'col' ? T('Recreate the colour pattern', 'Leg het kleurpatroon') : T('Slide into order', 'Schuif op volgorde');
        return {
          options,
          goal: what + T(L.limit ? ' in at most ' + L.limit + ' moves' : ', 3 stars at ≤ ' + t3 + ' moves', L.limit ? ' in hoogstens ' + L.limit + ' zetten' : ', 3 sterren bij ≤ ' + t3 + ' zetten'),
          pass: (r) => r.win && (!L.limit || r.score <= L.limit),
          stars: [L.limit || t2 * 3, Math.min(L.limit || 1e9, t2), t3],
        };
      },
      worlds: [[T('First slides', 'Eerste schuifjes'), 1], [T('Colourful', 'Kleurrijk'), 11], [T('Pictures', 'Plaatjes'), 21], [T('Thrifty sliding', 'Zuinig schuiven'), 31], [T('Patterns', 'Patronen'), 41], [T('Master slider', 'Meesterschuiver'), 51]],
    },
    achievements: [
      { id: 'thrifty3', name: T('Thrifty slider', 'Zuinige schuiver'), desc: T('Solve a fully shuffled 3×3 in at most 40 moves.', 'Los een volledig geschudde 3×3 op in hoogstens 40 zetten.'), icon: 'bulb', test: (e) => e.win && e.mode !== 'level' && e.data && e.data.n === 3 && e.score <= 40 },
      { id: 'nimble4', name: T('Nimble fingers', 'Vlotte vingers'), desc: T('Solve a 4×4 within 2 minutes.', 'Los een 4×4 op binnen 2 minuten.'), icon: 'bolt', test: (e) => e.win && e.data && e.data.n === 4 && e.data.steps >= 300 && e.data.time <= 120 },
      { id: 'grandmaster', name: T('Grandmaster', 'Grootmeester'), desc: T('Solve a fully shuffled 5×5.', 'Los een volledig geschudde 5×5 op.'), icon: 'crown', test: (e) => e.win && e.data && e.data.n === 5 && e.data.steps >= 800 },
      { id: 'art', name: T('Art lover', 'Kunstkenner'), desc: T('Put a picture back together.', 'Maak een plaatje weer heel.'), icon: 'camera', test: (e) => e.win && e.data && e.data.kind === 'pic' },
      { id: 'colour', name: T('Colour splendour', 'Kleurenpracht'), desc: T('Recreate a colour pattern.', 'Leg een kleurpatroon na.'), icon: 'star', test: (e) => e.win && e.data && e.data.kind === 'col' },
      { id: 'limit', name: T('Inside the lines', 'Binnen de lijntjes'), desc: T('Win the Move limit variant.', 'Win de variant met zettenlimiet.'), icon: 'flag', test: (e) => e.win && e.mode !== 'level' && e.data && e.data.limit > 0 },
      { id: 'w50', name: T('Sliding champion', 'Schuifkampioen'), desc: T('Solve 50 sliding puzzles.', 'Los 50 schuifpuzzels op.'), icon: 'trophy', test: () => App.records('sliding-puzzle').get('stat:solved', 0) >= 50 },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const isLevel = ctx.mode === 'level';
      const v = isLevel ? 'std' : vOpt(ctx, 'var', 'std');
      let n = isLevel ? +lvOpt(ctx, 'size', 3) : +ctx.option('size', 4);
      if (![3, 4, 5].includes(n)) n = 4;
      const kind = isLevel ? lvOpt(ctx, 'kind', 'num') : v === 'col' ? 'col' : v === 'pic' ? 'pic' : 'num';
      const limit = isLevel ? lvOpt(ctx, 'limit', 0) : v === 'lim' ? LIMIT[n] : 0;
      const total = n * n;
      // pos[tile] = cell; tile 0 = the gap
      let grid = ctx.range(total).map((i) => (i + 1) % total); // cell → tile
      const solvedNum = () => grid.every((t, i) => t === (i + 1) % total);

      // shuffle with random legal moves from the solved state
      let gap = total - 1, prev = -1;
      const neighbours = (c) => { const r = (c / n) | 0, k = c % n, o = []; if (r > 0) o.push(c - n); if (r < n - 1) o.push(c + n); if (k > 0) o.push(c - 1); if (k < n - 1) o.push(c + 1); return o; };
      const steps = isLevel ? lvOpt(ctx, 'steps', 20) : { 3: 120, 4: 400, 5: 800 }[n];
      for (let s = 0; s < steps || solvedNum(); s++) {
        const opts = neighbours(gap).filter((c) => c !== prev);
        const c = ctx.pick(opts);
        grid[gap] = grid[c]; grid[c] = 0; prev = gap; gap = c;
      }
      // variant: picture or colour pattern (chosen after shuffling, so the regular puzzle stays the same)
      const pic = kind === 'pic' ? (isLevel ? lvOpt(ctx, 'pic', 0) : ctx.rand(PICS.length)) % PICS.length : -1;
      const pat = kind === 'col' ? (isLevel ? lvOpt(ctx, 'pat', 'rows') : ctx.pick(['rows', 'cols', 'rings', 'diag'])) : null;
      const colorOfCell = (c) => { const r = (c / n) | 0, k = c % n; return PATS[pat](r, k, n) % COLORS.length; };
      const colorOf = (t) => colorOfCell(t - 1);
      const goodAt = (t, c) => (kind === 'col' ? colorOf(t) === colorOfCell(c) : t === c + 1);
      const solved = () => (kind === 'col' ? grid[total - 1] === 0 && grid.every((t, i) => !t || goodAt(t, i)) : solvedNum());
      if (kind === 'col' && solved()) { // (rarely) solved by chance: shuffle a bit more
        for (let s = 0; s < 6 || solved(); s++) { const opts = neighbours(gap).filter((c) => c !== prev); const c = ctx.pick(opts); grid[gap] = grid[c]; grid[c] = 0; prev = gap; gap = c; }
      }

      let moves = 0, done = false;
      const bar = ctx.bar([{ key: 'm', label: limit ? T('Moves / max', 'Zetten / max') : T('Moves', 'Zetten'), value: 0, hl: true }, { key: 't', label: T('Time', 'Tijd'), value: '0:00' }, { key: 'ok', label: T('In place', 'Op zijn plek'), value: '' }]);
      const timer = ctx.timer((s) => bar.set('t', ctx.fmtTime(s)));
      const seg = isLevel ? null : ctx.optionSeg('size', [[3, '3×3'], [4, '4×4'], [5, '5×5']], 4);
      const vseg = isLevel || ctx.locked ? null : ctx.choice(VARS, v, (nv) => { ctx.setSetting('var', nv); ctx.restart(); }, 'var');
      const inner = h('div', { class: 'sp-in' });
      const board = h('div', { class: 'sp board', style: { '--n': n } }, inner);
      const tiles = [];
      for (let t = 1; t < total; t++) {
        const tc = t - 1, x = tc % n, y = (tc / n) | 0;
        const el = h('button', { class: 'sp-t' + (kind === 'pic' ? ' pic' : kind === 'col' ? ' col' : ''), 'aria-label': T('Tile ', 'Tegel ') + t, onpointerdown: (e) => { e.preventDefault(); tap(t); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(t); } } }, kind === 'pic' ? h('i', null, String(t)) : String(t));
        if (kind === 'pic') { el.style.backgroundImage = picUrl(pic); el.style.backgroundSize = n * 100 + '% ' + n * 100 + '%'; el.style.backgroundPosition = (x / (n - 1)) * 100 + '% ' + (y / (n - 1)) * 100 + '%'; }
        if (kind === 'col') el.style.setProperty('--tc', COLORS[colorOf(t)]);
        tiles[t] = el; inner.appendChild(el);
      }
      let goalEl = null;
      if (kind === 'pic') goalEl = h('div', { class: 'sp-goal' }, h('div', { class: 'pic', style: { backgroundImage: picUrl(pic) } }), h('span', null, T('Put the ', 'Maak '), h('b', null, App.lang === 'nl' ? PICS[pic][0] : PICS[pic][0].toLowerCase()), T(' back together', ' weer heel')));
      else if (kind === 'col') goalEl = h('div', { class: 'sp-goal' }, h('div', { class: 'mini', style: { gridTemplateColumns: `repeat(${n}, 1fr)` } }, ctx.range(total).map((c) => h('i', { style: { background: c === total - 1 ? 'transparent' : COLORS[colorOfCell(c)] } }))), h('span', null, T('Recreate this pattern, with the gap at the bottom right', 'Leg dit patroon, met het gat rechtsonder')));

      function render() {
        let ok = 0;
        grid.forEach((t, c) => {
          if (!t) return;
          const el = tiles[t];
          el.style.setProperty('--x', c % n); el.style.setProperty('--y', (c / n) | 0);
          const good = goodAt(t, c); if (good) ok++;
          el.classList.toggle('ok', good);
        });
        bar.set('m', limit ? moves + ' / ' + limit : moves); bar.set('ok', ok + '/' + (total - 1));
      }

      function slideFrom(c) {
        // slides the group between cell c and the gap towards the gap
        if (done || c === gap) return false;
        const gr = (gap / n) | 0, gc = gap % n, r = (c / n) | 0, k = c % n;
        if (r !== gr && k !== gc) return false;
        const step = r === gr ? (k < gc ? -1 : 1) : (r < gr ? -n : n);
        let cnt = 0;
        while (gap !== c) { const nx = gap + step; grid[gap] = grid[nx]; grid[nx] = 0; gap = nx; cnt++; }
        moves += cnt;
        timer.start();
        ctx.tone(440 + Math.min(cnt, 4) * 40, 0.04, 'sine', 0.03);
        render();
        if (solved()) win();
        else if (limit && moves >= limit) lose();
        return true;
      }
      function tap(t) {
        if (done) return;
        const c = grid.indexOf(t);
        if (!slideFrom(c)) { const el = tiles[t]; el.animate([{ translate: '0 0' }, { translate: '3px 0' }, { translate: '-3px 0' }, { translate: '0 0' }], { duration: 180 }); }
      }
      const data = () => ({ n, kind, steps, limit, time: timer.get(), pic, pat });
      function win() {
        done = true; timer.stop();
        board.classList.add('done');
        const t = timer.get();
        ctx.setStat('solved', ctx.stat('solved', 0) + 1);
        const what = kind === 'pic' ? T('The ' + PICS[pic][0].toLowerCase() + ' is whole again.', PICS[pic][0] + ' is weer heel.') : kind === 'col' ? T(n + '×' + n + ' colour pattern done.', 'Kleurpatroon van ' + n + '×' + n + ' gelegd.') : T(n + '×' + n + ' puzzle solved.', 'Puzzel van ' + n + '×' + n + ' opgelost.');
        ctx.timeout(() => ctx.finish({ win: true, score: moves, data: data(), title: T('In order', 'Op volgorde'), text: what, stats: [[T('Moves', 'Zetten'), moves], [T('Time', 'Tijd'), ctx.fmtTime(t)]] }), 500);
      }
      function lose() {
        done = true; timer.stop();
        ctx.timeout(() => ctx.finish({ win: false, score: moves, data: data(), title: T('Out of moves', 'Zetten op'), text: T('You had at most ' + limit + ' moves.', 'Je had maximaal ' + limit + ' zetten.'), stats: [[T('Moves', 'Zetten'), moves], [T('Time', 'Tijd'), ctx.fmtTime(timer.get())]] }), 300);
      }

      ctx.keys((e) => {
        const gr = (gap / n) | 0, gc = gap % n;
        // arrow = direction the tile moves; so the tile is on the other side of the gap
        const map = { ArrowLeft: gc < n - 1 ? gap + 1 : -1, ArrowRight: gc > 0 ? gap - 1 : -1, ArrowUp: gr < n - 1 ? gap + n : -1, ArrowDown: gr > 0 ? gap - n : -1 };
        if (e.key in map) { e.preventDefault(); if (map[e.key] >= 0) slideFrom(map[e.key]); }
      });

      root.append(bar, seg || vseg ? h('div', { class: 'g-row' }, seg, vseg) : '', goalEl || '', board, h('div', { class: 'g-row' }, ctx.btn(isLevel ? T('Play again', 'Opnieuw') : T('Shuffle again', 'Opnieuw schudden'), () => ctx.restart(), 'ghost', 'restart')), h('div', { class: 'sp-hint' }, T('Tap a tile or use the arrow keys', 'Tik op een tegel of gebruik de pijltjestoetsen')));
      render();
    },
  });
})();
