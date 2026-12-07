/* Moorddoku — moord-deductiepuzzel in een raster.
   Regels: elke rij en elke kolom bevat precies één persoon. Meubels blokkeren
   (tafel, plant, kast) of zijn betreedbaar (stoel, tapijt). De dader is de enige
   verdachte die in dezelfde kamer staat als het slachtoffer. */
(function () {
  const NAMES = ['Anna', 'Bram', 'Cato', 'Daan', 'Eva', 'Floor', 'Gijs', 'Hugo'];
  const VICTIMS = ['Victor', 'Vera', 'Valentijn', 'Vivian', 'Vincent'];
  const COLORS = ['#6E56CF', '#0E9F6E', '#D97706', '#0891B2', '#DB2777', '#4F46E5', '#65A30D'];
  const ROOMS = ['Keuken', 'Bibliotheek', 'Salon', 'Hal', 'Serre', 'Eetkamer', 'Studeerkamer', 'Wijnkelder', 'Biljartkamer', 'Balzaal'];
  // kamers in grijstinten: de dikke wanden doen het werk, kleur blijft voor de verdachten
  const SHADES = [0, 7, 3.5, 10.5, 1.5, 8.5, 5, 12];
  const roomBg = (r, extra) => `color-mix(in srgb, var(--ink) ${SHADES[r % SHADES.length] + (extra || 0)}%, var(--surface))`;
  const LET = 'ABCDEFGH';
  const FURN = {
    stoel: { stand: true, de: 'een stoel', art: '<path d="M8 3v18M8 13h8v8M8 9h0"/><path d="M8 13h8"/>' },
    tapijt: { stand: true, de: 'een tapijt', art: '<rect x="4" y="6" width="16" height="12" rx="1"/><path d="M8 6v12M16 6v12"/>' },
    tafel: { stand: false, de: 'een tafel', art: '<path d="M3 10h18M6 10v9M18 10v9M4 10l2-3h12l2 3"/>' },
    plant: { stand: false, de: 'een plant', art: '<path d="M8 15h8l-1 6H9z"/><path d="M12 15V9M12 11c-3 0-5-2-5-5 3 0 5 2 5 5zM12 9c0-3 2-5 5-5 0 3-2 5-5 5z"/>' },
    kast: { stand: false, de: 'een kast', art: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M12 3v18M10 11v2M14 11v2"/>' },
  };
  const LEVELS = {
    easy: { n: 5, rooms: 4, min: 0, label: 'Makkelijk' },
    normal: { n: 6, rooms: 5, min: 0.55, label: 'Normaal' },
    hard: { n: 7, rooms: 6, min: 1, label: 'Moeilijk' },
  };

  const { range } = App;
  let R = App.makeRng(App.randomSeed());
  const rand = (n) => R.int(n), pick = (a) => R.pick(a), shuffle = (a) => R.shuffle(a), random = () => R.next();

  function nb4(c, N) {
    const r = (c / N) | 0, k = c % N, o = [];
    if (r > 0) o.push(c - N);
    if (r < N - 1) o.push(c + N);
    if (k > 0) o.push(c - 1);
    if (k < N - 1) o.push(c + 1);
    return o;
  }
  function regions(N, R) {
    const NN = N * N, reg = Array(NN).fill(-1);
    const seeds = shuffle(range(NN)).slice(0, R);
    seeds.forEach((s, i) => (reg[s] = i));
    const front = seeds.slice();
    while (front.length) {
      const i = rand(front.length), c = front[i];
      const open = nb4(c, N).filter((n) => reg[n] < 0);
      if (!open.length) { front.splice(i, 1); continue; }
      const n = pick(open);
      reg[n] = reg[c];
      front.push(n);
    }
    const size = Array(R).fill(0);
    reg.forEach((r) => size[r]++);
    if (size.some((s) => s < 3 || s > (NN / R) * 1.9)) return null;
    return reg;
  }

  /* ---------- clue evaluation ---------- */
  function evaluator(pz) {
    const { N, reg, furn } = pz;
    const row = (c) => (c / N) | 0, col = (c) => c % N;
    const edge = (c) => row(c) === 0 || col(c) === 0 || row(c) === N - 1 || col(c) === N - 1;
    const corner = (c) => (row(c) === 0 || row(c) === N - 1) && (col(c) === 0 || col(c) === N - 1);
    const near = (c, t) => nb4(c, N).some((n) => furn[n] === t);
    const unary = {
      room: (c, k) => reg[c] === k, nroom: (c, k) => reg[c] !== k,
      row: (c, k) => row(c) === k, col: (c, k) => col(c) === k,
      on: (c, k) => furn[c] === k, near: (c, k) => near(c, k), nnear: (c, k) => !near(c, k),
      edge: (c) => edge(c), nedge: (c) => !edge(c), corner: (c) => corner(c),
    };
    const rel = {
      same: (a, b) => reg[a] === reg[b], diff: (a, b) => reg[a] !== reg[b],
      north: (a, b) => row(a) < row(b), west: (a, b) => col(a) < col(b),
    };
    return {
      isRel: (cl) => cl.q != null,
      u: (cl) => (c) => unary[cl.t](c, cl.k),
      r: (cl) => (a, b) => rel[cl.t](a, b),
      test: (cl, pos) => (cl.q != null ? rel[cl.t](pos[cl.p], pos[cl.q]) : unary[cl.t](pos[cl.p], cl.k)),
      edge, corner, near, row, col,
    };
  }

  function solve(pz, clues, limit) {
    const { N, P, furn } = pz, NN = N * N, ev = evaluator(pz);
    const un = range(P).map(() => []), relBy = range(P).map(() => []);
    clues.forEach((cl) => {
      if (ev.isRel(cl)) { const f = ev.r(cl); const o = { p: cl.p, q: cl.q, f }; relBy[cl.p].push(o); relBy[cl.q].push(o); }
      else un[cl.p].push(ev.u(cl));
    });
    const dom = range(P).map((p) => range(NN).filter((c) => !(furn[c] && !FURN[furn[c]].stand) && un[p].every((f) => f(c))));
    const order = range(P).sort((a, b) => dom[a].length - dom[b].length);
    const pos = Array(P).fill(-1), ru = Array(N).fill(0), cu = Array(N).fill(0);
    let count = 0; const sols = [];
    (function dfs(i) {
      if (count >= limit) return;
      if (i === P) { count++; sols.push(pos.slice()); return; }
      const p = order[i];
      for (const c of dom[p]) {
        const r = (c / N) | 0, k = c % N;
        if (ru[r] || cu[k]) continue;
        pos[p] = c;
        let ok = true;
        for (const o of relBy[p]) {
          const a = pos[o.p], b = pos[o.q];
          if (a >= 0 && b >= 0 && !o.f(a, b)) { ok = false; break; }
        }
        if (ok) { ru[r] = cu[k] = 1; dfs(i + 1); ru[r] = cu[k] = 0; if (count >= limit) { pos[p] = -1; return; } }
        pos[p] = -1;
      }
    })(0);
    return { count, sols };
  }

  function candidates(pz) {
    const { N, P, sol, reg, furn, victim, murderer, rooms } = pz, ev = evaluator(pz), out = [];
    const add = (cl, w) => { cl.w = w; out.push(cl); };
    for (let p = 0; p < P; p++) {
      const c = sol[p], k = reg[c];
      add({ t: 'room', p, k }, 3);
      for (let k2 = 0; k2 < rooms.length; k2++) if (k2 !== k) add({ t: 'nroom', p, k: k2 }, 0.8);
      add({ t: 'row', p, k: ev.row(c) }, 0.9);
      add({ t: 'col', p, k: ev.col(c) }, 0.9);
      if (furn[c] && FURN[furn[c]].stand) add({ t: 'on', p, k: furn[c] }, 3.2);
      for (const t of Object.keys(FURN)) {
        if (ev.near(c, t)) add({ t: 'near', p, k: t }, 2.6);
        else add({ t: 'nnear', p, k: t }, 0.5);
      }
      if (ev.corner(c)) add({ t: 'corner', p }, 2);
      else if (ev.edge(c)) add({ t: 'edge', p }, 1.4);
      else add({ t: 'nedge', p }, 1.2);
      for (let q = 0; q < P; q++) {
        if (q === p) continue;
        const d = sol[q];
        if (q > p && reg[c] === reg[d] && p !== victim && q !== victim) add({ t: 'same', p, q }, 2);
        if (q > p && reg[c] !== reg[d] && !(p === victim && q === murderer) && !(q === victim && p === murderer)) add({ t: 'diff', p, q }, 1);
        if (ev.row(c) < ev.row(d)) add({ t: 'north', p, q }, 1.3);
        if (ev.col(c) < ev.col(d)) add({ t: 'west', p, q }, 1.3);
      }
    }
    return out;
  }

  function generate(level, rng) {
    if (rng) R = rng;
    const L = LEVELS[level], N = L.n, P = N, NN = N * N;
    for (let attempt = 0; attempt < 400; attempt++) {
      const rp = shuffle(range(N)), cp = shuffle(range(N));
      const sol = range(P).map((p) => rp[p] * N + cp[p]);
      const victim = P - 1;
      const reg = regions(N, L.rooms);
      if (!reg) continue;
      const vr = reg[sol[victim]];
      const inRoom = range(P - 1).filter((p) => reg[sol[p]] === vr);
      if (inRoom.length !== 1) continue;
      const murderer = inRoom[0];
      const furn = Array(NN).fill(null);
      const occ = new Set(sol);
      const free = shuffle(range(NN).filter((c) => !occ.has(c)));
      const nBlock = Math.round(N * 1.1) + rand(3);
      for (let i = 0; i < nBlock && i < free.length; i++) furn[free[i]] = pick(['tafel', 'plant', 'kast']);
      const open = shuffle(range(NN).filter((c) => !furn[c]));
      const nStand = Math.round(N * 0.9) + rand(2);
      for (let i = 0; i < nStand && i < open.length; i++) furn[open[i]] = random() < 0.55 ? 'stoel' : 'tapijt';
      // the murderer's room must have at least one more free cell, else trivial
      const names = shuffle(NAMES.slice()).slice(0, P - 1).sort();
      names.push(pick(VICTIMS));
      const pz = { N, P, sol, reg, furn, victim, murderer, names, rooms: shuffle(ROOMS.slice()).slice(0, L.rooms), level };

      // greedy clue selection
      const cands = candidates(pz), ev = evaluator(pz), clues = [], per = Array(P).fill(0);
      let res = solve(pz, clues, 2), guard = 0;
      while (res.count > 1 && guard++ < 60) {
        const alt = res.sols.find((s) => s.some((c, i) => c !== sol[i]));
        const elim = cands.filter((cl) => !clues.includes(cl) && !ev.test(cl, alt));
        if (!elim.length) break;
        const ws = elim.map((cl) => cl.w / (1 + per[cl.p] * 1.6 + (cl.q != null ? per[cl.q] * 0.6 : 0)));
        let t = random() * ws.reduce((a, b) => a + b, 0), chosen = elim[0];
        for (let i = 0; i < elim.length; i++) { t -= ws[i]; if (t <= 0) { chosen = elim[i]; break; } }
        clues.push(chosen);
        per[chosen.p]++;
        res = solve(pz, clues, 2);
      }
      if (res.count !== 1) continue;
      // minimise
      if (L.min > 0) {
        for (const cl of shuffle(clues.slice())) {
          if (random() > L.min) continue;
          const rest = clues.filter((x) => x !== cl);
          if (solve(pz, rest, 2).count === 1) clues.splice(clues.indexOf(cl), 1);
        }
      }
      if (clues.length < P - 1) continue; // keep it interesting
      pz.clues = clues.map(({ t, p, q, k }) => ({ t, p, q, k })).sort((a, b) => a.p - b.p || (a.q == null) - (b.q == null));
      return pz;
    }
    throw new Error('generation failed');
  }

  function clueParts(pz, cl) {
    const isV = (p) => p === pz.victim;
    const P = (p) => ({ person: p });
    const st = isV(cl.p) ? 'werd gevonden' : 'stond';
    const was = isV(cl.p) ? 'werd gevonden' : 'was';
    switch (cl.t) {
      case 'room': return [P(cl.p), ` ${was} in de `, { room: cl.k }, '.'];
      case 'nroom': return [P(cl.p), ` ${was} niet in de `, { room: cl.k }, '.'];
      case 'row': return [P(cl.p), ` ${st} in rij ${cl.k + 1}.`];
      case 'col': return [P(cl.p), ` ${st} in kolom ${LET[cl.k]}.`];
      case 'on': return cl.k === 'stoel' ? [P(cl.p), isV(cl.p) ? ' werd gevonden op een stoel.' : ' zat op een stoel.'] : [P(cl.p), ` ${st} op een tapijt.`];
      case 'near': return [P(cl.p), ` ${st} direct naast ${FURN[cl.k].de}.`];
      case 'nnear': return [P(cl.p), ` ${st} niet naast ${FURN[cl.k].de}.`];
      case 'edge': return [P(cl.p), ` ${st} tegen een buitenmuur.`];
      case 'nedge': return [P(cl.p), ` ${st} niet tegen een buitenmuur.`];
      case 'corner': return [P(cl.p), ` ${st} in een hoek van het huis.`];
      case 'same': return [P(cl.p), ' en ', P(cl.q), ' waren in dezelfde kamer.'];
      case 'diff': return [P(cl.p), ' was niet in dezelfde kamer als ', P(cl.q), '.'];
      case 'north': return [P(cl.p), ` ${st} ergens boven `, P(cl.q), ' (in een hogere rij).'];
      case 'west': return [P(cl.p), ` ${st} ergens links van `, P(cl.q), '.'];
    }
    return ['?'];
  }

  const css = `
  .md { width: 100%; display: grid; gap: 16px; align-items: start; justify-items: center; }
  @media (min-width: 760px) { .md { grid-template-columns: minmax(0, 1fr) 280px; justify-items: stretch; } .md .md-side { position: sticky; top: 76px; } }
  .md-left { display: flex; flex-direction: column; gap: 12px; align-items: center; width: 100%; }
  .md-boardwrap { display: grid; grid-template-columns: 18px 1fr; grid-template-rows: 18px 1fr; gap: 4px; width: min(100%, 460px); }
  .md-lbl { display: grid; font-size: 11px; color: var(--muted); font-weight: 600; text-align: center; }
  .md-lbl span { display: grid; place-items: center; }
  .md-board { display: grid; gap: 1px; background: var(--line); border: 2px solid var(--ink); border-radius: 8px; overflow: hidden; aspect-ratio: 1; }
  .md-cell { position: relative; display: grid; place-items: center; cursor: pointer; transition: background .15s; }
  .md-cell .rn { position: absolute; top: 2px; left: 4px; font-size: 8.5px; font-weight: 650; letter-spacing: .02em; text-transform: uppercase; color: var(--ink-2); opacity: .7; pointer-events: none; white-space: nowrap; z-index: 1; }
  .md-cell .fu { width: 46%; height: 46%; color: var(--ink-2); opacity: .75; }
  .md-cell.block .fu { opacity: .9; }
  .md-cell.block { cursor: not-allowed; }
  .md-cell.block::before { content: ""; position: absolute; inset: 0; background: color-mix(in srgb, var(--ink) 7%, transparent); }
  .md-cell.rug::after { content: ""; position: absolute; inset: 14%; border: 1.5px dashed color-mix(in srgb, var(--ink) 35%, transparent); border-radius: 3px; pointer-events: none; }
  .md-cell.rug .fu { display: none; }
  .md-cell.dim { background-image: repeating-linear-gradient(135deg, transparent 0 5px, color-mix(in srgb, var(--ink) 6%, transparent) 5px 6px); }
  .md-cell.has .fu { position: absolute; right: 2px; bottom: 2px; width: 30%; height: 30%; opacity: .55; }
  .md-cell .x { width: 34%; height: 34%; color: var(--muted); opacity: .8; }
  .md-cell:hover:not(.block) { filter: brightness(.97); }
  .md-av { width: 68%; aspect-ratio: 1; border-radius: 50%; color: #fff; display: grid; place-items: center; font-weight: 680; font-size: clamp(11px, 3.4vw, 17px); box-shadow: 0 2px 6px rgba(0,0,0,.18); animation: pop .25s var(--ease); z-index: 2; position: relative; }
  .md-av.victim { background: var(--surface) !important; color: var(--bad); box-shadow: 0 0 0 2px var(--bad) inset, 0 2px 6px rgba(0,0,0,.12); }
  .md-av.wrong { box-shadow: 0 0 0 3px var(--bad), 0 2px 6px rgba(0,0,0,.18); }
  .md-roster { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; width: 100%; max-width: 460px; }
  .md-p { display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 12px 0 4px; border-radius: 99px; border: 1px solid var(--line); background: var(--surface); cursor: pointer; font-size: 13.5px; font-weight: 560; transition: all .15s; }
  .md-p .md-av { width: 28px; font-size: 12px; animation: none; box-shadow: none; }
  .md-p.sel { border-color: var(--ink); box-shadow: 0 0 0 1px var(--ink); }
  .md-p.placed { opacity: .45; }
  .md-p.placed.sel { opacity: 1; }
  .md-side { width: 100%; max-width: 460px; display: flex; flex-direction: column; gap: 10px; }
  .md-clues { border: 1px solid var(--line); border-radius: 16px; background: var(--surface); overflow: hidden; }
  .md-clues h4 { margin: 0; padding: 12px 14px; font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; }
  .md-clue { display: flex; gap: 10px; padding: 10px 14px; border-bottom: 1px solid var(--line); cursor: pointer; font-size: 14px; line-height: 1.4; transition: opacity .15s, background .15s; align-items: flex-start; }
  .md-clue:last-child { border-bottom: 0; }
  .md-clue:hover { background: var(--surface-2); }
  .md-clue .dot { flex: none; width: 8px; height: 8px; border-radius: 50%; margin-top: 7px; }
  .md-clue.done { opacity: .38; }
  .md-clue.done span.t { text-decoration: line-through; }
  .md-clue b { font-weight: 640; }
  .md-clue i { font-style: normal; font-weight: 600; padding: 0 4px; border-radius: 4px; }
  .md-rule { font-size: 12.5px; color: var(--muted); padding: 2px 4px; line-height: 1.5; }
  `;

  App.register({
    id: 'moorddoku',
    name: 'Moorddoku',
    cat: 'Logica',
    badge: 'Nieuw',
    featured: true,
    /** Illustratie voor 'Uitgelicht': een klein plattegrondje met kamers, verdachten en het slachtoffer. */
    preview() {
      const h = App.h;
      const rooms = ['a','a','b','b','b','a','a','b','c','c','d','d','e','c','c','d','d','e','e','c','d','e','e','e','c'];
      const who = { 1: ['A'], 8: ['B'], 12: ['C'], 15: ['D'], 23: ['E'] };
      return h('div', { class: 'mini-board', style: { gridTemplateColumns: 'repeat(5, 1fr)' } }, rooms.map((r, i) => {
        const cell = h('div', { style: { background: (r.charCodeAt(0) % 2) ? 'var(--surface)' : 'var(--surface-2)' } });
        if (who[i]) cell.append(h('span', { class: 'av', style: { background: 'var(--ink)', color: 'var(--bg)' } }, who[i][0]));
        if (i === 19) cell.append(h('span', { class: 'av', style: { background: 'var(--accent)' } }, '?'));
        if (i === 6 || i === 17) cell.append(h('span', { style: { color: 'var(--muted)', fontSize: '15px', fontWeight: 700 } }, '×'));
        return cell;
      }));
    },
    daily: true,
    score: { unit: 'time', better: 'min' },
    desc: 'Plaats elke verdachte en ontmasker de dader.',
    tags: 'moord detective murder deductie sudoku',
    icon: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.6-4.6"/><circle cx="10.5" cy="9" r="1.8"/><path d="M7.3 13.6c.7-1.3 1.8-2 3.2-2s2.5.7 3.2 2"/>',
    bestLabel: (s) => { const v = s.get('stat:solved', 0); return v ? v + ' opgelost' : null; },
    help: `<p>Er is een moord gepleegd in het landhuis. Het huis is een raster met kamers. Zet iedere persoon op het juiste vakje met behulp van de aanwijzingen.</p>
      <h3>Regels</h3><ul>
      <li>In elke <b>rij</b> en elke <b>kolom</b> staat precies één persoon.</li>
      <li>Op een <b>tafel</b>, <b>plant</b> of <b>kast</b> kan niemand staan. Een <b>stoel</b> en een <b>tapijt</b> (gestippeld vak) wel.</li>
      <li>"Naast" betekent direct boven, onder, links of rechts.</li>
      <li>Alle aanwijzingen zijn waar en er is precies één oplossing.</li>
      <li>De <b>dader</b> is de enige verdachte die in dezelfde kamer stond als het slachtoffer.</li></ul>
      <h3>Bediening</h3><ul>
      <li>Kies een persoon onder het raster en tik op een vakje om die persoon te plaatsen. Tik nog eens om weg te halen.</li>
      <li>Schakel naar <b>Kruisje</b> om vakjes uit te sluiten.</li>
      <li>Tik op een aanwijzing om hem af te strepen.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h, svg } = ctx;
      let level = ctx.option('level', 'easy');
      let pz, place, marks, done, hints, mode = 'place', sel = 0, finished = false, caseNo;
      const saved = ctx.load();
      if (saved && saved.pz && !saved.finished && saved.pz.level === level) {
        ({ pz, place, marks, done, hints, caseNo } = saved);
        level = pz.level;
      } else newCase();

      function newCase() {
        pz = generate(level, ctx.rng);
        place = Array(pz.P).fill(-1);
        marks = [];
        done = [];
        hints = 0;
        caseNo = ctx.stat('case', 0) + 1;
        ctx.setStat('case', caseNo);
      }
      const persist = () => ctx.save({ pz, place, marks, done, hints, caseNo, time: timer.get(), finished });

      const bar = ctx.bar([
        { key: 'case', label: 'Zaak', value: '#' + caseNo },
        { key: 'time', label: 'Tijd', value: '0:00' },
        { key: 'left', label: 'Te plaatsen', value: '' },
      ]);
      const timer = ctx.timer((s) => bar.set('time', ctx.fmtTime(s)));
      timer.reset(saved && !saved.finished ? saved.time || 0 : 0);

      const seg = ctx.optionSeg('level', Object.entries(LEVELS).map(([k, v]) => [k, v.label]), 'easy');
      const modeSeg = ctx.seg([['place', 'Plaatsen'], ['cross', 'Kruisje']], mode, (v) => (mode = v));

      const boardEl = h('div', { class: 'md-board board' });
      const colLbl = h('div', { class: 'md-lbl' });
      const rowLbl = h('div', { class: 'md-lbl' });
      const roster = h('div', { class: 'md-roster' });
      const clueBox = h('div', { class: 'md-clues' });
      const msg = h('div', { class: 'g-msg' });

      const N = pz.N, ev = evaluator(pz);
      boardEl.style.gridTemplateColumns = `repeat(${N}, 1fr)`;
      colLbl.style.gridTemplateColumns = `repeat(${N}, 1fr)`;
      rowLbl.style.gridTemplateRows = `repeat(${N}, 1fr)`;
      for (let i = 0; i < N; i++) { colLbl.appendChild(h('span', null, LET[i])); rowLbl.appendChild(h('span', null, i + 1)); }

      // room label positions: first cell (reading order) of each room
      const firstOf = {};
      pz.reg.forEach((r, i) => { if (firstOf[r] == null) firstOf[r] = i; });

      const avatar = (p, extra) => h('span', { class: 'md-av' + (p === pz.victim ? ' victim' : '') + (extra || ''), style: { background: COLORS[p % COLORS.length] } }, pz.names[p][0]);

      const cells = range(N * N).map((i) => {
        const r = pz.reg[i], x = i % N, y = (i / N) | 0, sh = [];
        if (y > 0 && pz.reg[i - N] !== r) sh.push('inset 0 2px 0 var(--ink)');
        if (x > 0 && pz.reg[i - 1] !== r) sh.push('inset 2px 0 0 var(--ink)');
        if (y < N - 1 && pz.reg[i + N] !== r) sh.push('inset 0 -1px 0 var(--ink)');
        if (x < N - 1 && pz.reg[i + 1] !== r) sh.push('inset -1px 0 0 var(--ink)');
        const f = pz.furn[i];
        const el = h('div', {
          class: 'md-cell' + (f && !FURN[f].stand ? ' block' : '') + (f === 'tapijt' ? ' rug' : ''),
          style: { background: roomBg(r), boxShadow: sh.join(',') },
          onclick: () => tapCell(i),
        });
        el.title = pz.rooms[r] + (f ? ' · ' + f : '');
        return el;
      });
      cells.forEach((c) => boardEl.appendChild(c));

      function renderCells() {
        const usedR = new Set(), usedC = new Set();
        place.forEach((c) => { if (c >= 0) { usedR.add((c / N) | 0); usedC.add(c % N); } });
        const assist = ctx.setting('assist', true);
        cells.forEach((el, i) => {
          el.replaceChildren();
          const f = pz.furn[i];
          if (firstOf[pz.reg[i]] === i) el.appendChild(h('span', { class: 'rn' }, pz.rooms[pz.reg[i]]));
          const p = place.indexOf(i);
          if (f) el.appendChild(svg(FURN[f].art, 'fu'));
          if (p >= 0) el.appendChild(avatar(p, el._wrong ? ' wrong' : ''));
          else if (marks.includes(i)) el.appendChild(svg('<path d="M6 6l12 12M18 6L6 18"/>', 'x'));
          el.classList.toggle('has', p >= 0);
          el.classList.toggle('dim', assist && p < 0 && !(f && !FURN[f].stand) && (usedR.has((i / N) | 0) || usedC.has(i % N)));
        });
        bar.set('left', place.filter((c) => c < 0).length);
      }

      function renderRoster() {
        roster.replaceChildren(...range(pz.P).map((p) => h('button', {
          class: 'md-p' + (p === sel ? ' sel' : '') + (place[p] >= 0 ? ' placed' : ''),
          onclick: () => { sel = p; mode = 'place'; modeSeg.querySelectorAll('button').forEach((b, i) => b.classList.toggle('active', i === 0)); renderRoster(); },
        }, avatar(p), pz.names[p] + (p === pz.victim ? ' †' : ''))));
      }

      function renderClues() {
        const nameEl = (p) => h('b', { style: { color: p === pz.victim ? 'var(--bad)' : COLORS[p % COLORS.length] } }, pz.names[p]);
        clueBox.replaceChildren(
          h('h4', null, h('span', null, 'Aanwijzingen'), h('span', null, done.length + '/' + pz.clues.length)),
          ...pz.clues.map((cl, idx) => {
            const parts = clueParts(pz, cl).map((x) => (typeof x === 'string' ? x : x.person != null ? nameEl(x.person) : h('i', { style: { background: roomBg(x.room, 6) } }, pz.rooms[x.room])));
            return h('div', {
              class: 'md-clue' + (done.includes(idx) ? ' done' : ''),
              onclick: () => { const j = done.indexOf(idx); if (j >= 0) done.splice(j, 1); else done.push(idx); ctx.sfx.tap(); renderClues(); persist(); },
            }, h('span', { class: 'dot', style: { background: cl.p === pz.victim ? 'var(--bad)' : COLORS[cl.p % COLORS.length] } }), h('span', { class: 't' }, parts));
          }));
      }

      function tapCell(i) {
        if (finished) return;
        const f = pz.furn[i];
        if (f && !FURN[f].stand) { cells[i].classList.remove('shake'); void cells[i].offsetWidth; cells[i].classList.add('shake'); ctx.sfx.bad(); return; }
        timer.start();
        cells.forEach((c) => (c._wrong = false));
        const p = place.indexOf(i);
        if (mode === 'cross') {
          if (p >= 0) return;
          const j = marks.indexOf(i);
          if (j >= 0) marks.splice(j, 1); else marks.push(i);
          ctx.sfx.tap();
        } else if (p >= 0) {
          place[p] = -1;
          sel = p;
          ctx.sfx.soft();
        } else {
          place[sel] = i;
          const m = marks.indexOf(i);
          if (m >= 0) marks.splice(m, 1);
          ctx.sfx.tap(); ctx.vibrate(6);
          const next = range(pz.P).map((k) => (sel + 1 + k) % pz.P).find((k) => place[k] < 0);
          if (next != null) sel = next;
        }
        renderCells(); renderRoster(); persist();
        check();
      }

      function check() {
        if (place.some((c) => c < 0)) { msg.textContent = ''; return; }
        const ok = place.every((c, p) => c === pz.sol[p]);
        if (!ok) {
          msg.replaceChildren('Iedereen staat, maar nog niet alles klopt. ', h('b', null, 'Controleer de aanwijzingen.'));
          ctx.sfx.bad();
          return;
        }
        finished = true;
        timer.stop();
        const t = timer.get();
        const solved = ctx.stat('solved', 0) + 1;
        ctx.setStat('solved', solved);
        const isBest = !hints && ctx.setBest('time:' + level, t, 'min');
        persist();
        ctx.clearSave();
        const m = pz.murderer, room = pz.rooms[pz.reg[pz.sol[pz.victim]]];
        msg.replaceChildren('De dader is ', h('b', null, pz.names[m]), '.');
        cells.forEach((c, i) => { if (pz.reg[i] === pz.reg[pz.sol[pz.victim]]) c.style.outline = '0'; });
        setTimeout(() => ctx.finish({
          win: true, score: t, hints,
          title: 'Zaak opgelost',
          text: `<b style="color:var(--ink)">${pz.names[m]}</b> was als enige samen met ${pz.names[pz.victim]} in de ${room}. De dader is ontmaskerd.`,
          stats: [['Tijd', ctx.fmtTime(t), isBest], ['Hints', hints], ['Opgelost', solved]],
          again: 'Nieuwe zaak',
        }), 450);
      }

      function hint() {
        if (finished) return;
        // first fix a wrong placement, otherwise place a missing person
        let p = range(pz.P).find((k) => place[k] >= 0 && place[k] !== pz.sol[k]);
        if (p != null) {
          cells[place[p]]._wrong = true;
          renderCells();
          ctx.toast(pz.names[p] + ' staat nog niet goed');
          hints++; persist();
          return;
        }
        const missing = range(pz.P).filter((k) => place[k] < 0);
        if (!missing.length) return;
        p = ctx.pick(missing);
        const occupant = place.indexOf(pz.sol[p]);
        if (occupant >= 0) place[occupant] = -1;
        place[p] = pz.sol[p];
        hints++;
        timer.start();
        ctx.toast(pz.names[p] + ' is geplaatst');
        renderCells(); renderRoster(); persist(); check();
      }

      root.append(
        bar,
        h('div', { class: 'g-row' }, seg),
        h('div', { class: 'md' },
          h('div', { class: 'md-left' },
            h('div', { class: 'md-boardwrap' }, h('span'), colLbl, rowLbl, boardEl),
            roster,
            h('div', { class: 'g-row' }, modeSeg,
              ctx.btn('Hint', hint, '', 'bulb'),
              ctx.btn('Wissen', () => { if (finished) return; place.fill(-1); marks = []; sel = 0; renderCells(); renderRoster(); persist(); msg.textContent = ''; }, 'ghost', 'erase')),
            msg),
          h('div', { class: 'md-side' },
            clueBox,
            h('div', { class: 'md-rule' }, 'Eén persoon per rij en kolom. De dader is de enige verdachte in dezelfde kamer als ', h('b', null, pz.names[pz.victim]), '.'),
            h('div', { class: 'g-row', style: { justifyContent: 'flex-start' } }, ctx.toggle('Hulparcering', ctx.setting('assist', true), (v) => { ctx.setSetting('assist', v); renderCells(); })))));

      sel = Math.max(0, place.findIndex((c) => c < 0));
      renderCells(); renderRoster(); renderClues();
      if (place.some((c) => c >= 0)) timer.start();
      persist();
    },
  });

  App.moorddoku = { generate, solve }; // exposed for tests
})();
