(function () {
  const T = App.T;
  const css = `
  .bb-wrap { max-width: 440px; cursor: none; border: 2px solid var(--ill-ink); border-radius: 14px; box-shadow: 0 4px 0 var(--bb-sh); background: var(--p-navy); --bb-sh: var(--ill-shadow); }
  [data-theme="dark"] .bb-wrap { --bb-sh: rgba(0, 0, 0, .6); }
  .bb-wrap .overlay { cursor: pointer; background: rgba(20, 24, 40, .35); backdrop-filter: none; }
  .bb-wrap .overlay > div { background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 22px; box-shadow: 0 4px 0 rgba(0, 0, 0, .4); animation: pop .3s; }
  .bb-wrap .overlay p { color: #5b5560; }
  .bb-hint { font-size: 13px; color: var(--muted); text-align: center; }
  `;
  const W = 400, H = 500, COLS = 10, GAP = 4, SIDE = 14, TOP = 58, BH = 15;
  const BW = (W - SIDE * 2 - GAP * (COLS - 1)) / COLS;
  const PY = 462, PH = 10, R = 6;
  /* Sandbox values (docs/game-contract.md). Only a running round reads them; the editor and its check keep the constants.
     The ball speed scales the time step of moveBall, which already moves in steps of at most 3 px, so a fast ball still
     can't pass through a brick or the paddle. The ball size stays fixed: the check of the editor counts on it. */
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  const TUNE = [
    { key: 'speed', name: T('Ball speed', 'Snelheid van de bal'), min: 0.5, max: 2, step: 0.05, def: 1, fmt: pct(1) },
    { key: 'paddle', name: T('Paddle width', 'Breedte van de peddel'), min: 40, max: 200, step: 4, def: 76, fmt: pct(76) },
    { key: 'lives', name: T('Lives', 'Levens'), desc: T('Not in One life.', 'Niet bij Eén leven.'), min: 1, max: 9, step: 1, def: 3, restart: true },
    { key: 'caps', name: T('Capsule chance', 'Kans op een capsule'), desc: T('How often a broken brick drops a capsule.', 'Hoe vaak een gebroken steen een capsule laat vallen.'), min: 0, max: 0.6, step: 0.02, def: 0.12, fmt: (v) => Math.round(v * 100) + '%' },
    { key: 'power', name: T('Capsule time', 'Duur van capsules'), desc: T('How long wide, slow and fire last.', 'Hoe lang breed, traag en vuur duren.'), min: 0.25, max: 3, step: 0.05, def: 1, fmt: pct(1) },
  ];

  /* ---------- designed levels ----------
     Drawn pictures ('.' empty, '1' normal, '2' sturdy, '#' steel) and shapes with fixed rules.
     Everything is deterministic: level n looks the same for everyone. */
  const PICS = [
    ['.11....11.', '1221..1221', '1111111111', '1111111111', '.11111111.', '..111111..', '...1111...', '....11....'], // heart
    ['..222222..', '.21111112.', '2111111112', '21#1111#12', '2111111112', '21#1111#12', '.21####12.', '..222222..'], // smiley
    ['2.2.22.2.2', '2222222222', '.11111111.', '.11#11#11.', '.11111111.', '.111..111.', '.111..111.'], // castle
    ['....22....', '...2112...', '..211112..', '.21111112.', '2222222222', '.11111111.', '.11#11.11.', '.11#11.11.'], // house
    ['....1.....', '....11....', '1111111...', '11111111..', '111111111.', '11111111..', '1111111...', '....11....', '....1.....'], // arrow
    ['1...11...1', '11.1111.11', '1111111111', '2222222222', '1#1#11#1#1', '2222222222'], // crown
    ['...1111...', '.11111111.', '1.1111111.', '1111111111', '.11111111.', '...1111..1', '........11'], // fish
    ['...2222...', '.22122122.', '2212222122', '2222222222', '...1111...', '...1111...', '...1111...'], // mushroom
    ['....1.....', '....11....', '....111...', '....1111..', '....1.....', '2222222222', '.22222222.', '..222222..'], // boat
    ['..1....1..', '...1..1...', '..111111..', '.11#11#11.', '1111111111', '1.111111.1', '1.1....1.1', '...11.11..'], // monster
    ['....22....', '...2222...', '..222222..', '.22222222.', '2222222222', '....##....', '....##....'], // tree
    ['...2222...', '...2112...', '...2112...', '...2112...', '..222222..', '#1111111#.', '#22222222#'], // hat
  ];
  const SHAPES = [
    (r, c, R) => true,
    (r, c, R) => (r + c) % 2 === 0 || r < 2,
    (r, c, R) => Math.abs(c - 4.5) <= r * 0.75 + 0.5,
    (r, c, R) => Math.abs(c - 4.5) + Math.abs(r - (R - 1) / 2) * 1.4 <= 5,
    (r, c, R) => r % 2 === 0,
    (r, c, R) => c !== 4 && c !== 5,
    (r, c, R) => c % 3 !== 2,
    (r, c, R) => !(r > 0 && r < R - 1 && c > 1 && c < 8),
    (r, c, R) => Math.abs(c - 4.5) >= r * 0.6,
    (r, c, R) => (c + r) % 4 !== 0,
    (r, c, R) => c < 2 || c > 7 || r === 0 || r === R - 1 || (r % 2 === 1 && c > 2 && c < 7),
    (r, c, R) => (Math.floor(c / 2) + r) % 2 === 0,
  ];
  // sturdy bricks: which cells need two hits
  const TOUGH = [
    () => false,
    (r) => r === 0,
    (r, c) => c === 0 || c === 9,
    (r, c, R) => r === R - 1,
    (r, c) => (r + c) % 3 === 0,
    (r) => r < 2,
    (r, c) => c % 2 === 0,
  ];
  // steel (unbreakable), always with gaps so every brick stays reachable
  const STEEL = [
    (r, c, R) => r === R - 1 && (c === 1 || c === 8),
    (r, c, R) => r === Math.floor(R / 2) && (c === 0 || c === 3 || c === 6 || c === 9),
    (r, c, R) => r === R - 1 && c % 3 === 0 && c !== 0 && c !== 9,
    (r, c, R) => r === 2 && (c === 2 || c === 7),
  ];
  /** Extra ball speed (px/s) of level stage n: 2 per level up to 60, then rising towards +200 without end. */
  const stageSpeed = (n) => (n <= 60 ? (n - 1) * 2 : App.levels.grow(n - 60, 118, 200, 40));
  function layout(n) {
    if (n % 5 === 0) return { pic: PICS[(n / 5 - 1) % PICS.length] };
    const k = n - Math.floor(n / 5);
    return {
      shape: k === 1 ? 0 : (k * 7) % SHAPES.length,
      rows: Math.min(5 + Math.floor(n / 9), 9),
      tough: n <= 10 ? (n > 3 ? 1 : 0) : 1 + (k % (TOUGH.length - 1)),
      steel: n > 30 ? k % STEEL.length : -1,
    };
  }
  function sbLevel(n) {
    const o = { stage: n, lives: n > 50 ? 1 : 3, fast: n > 40 ? 1 : 0, caps: n > 50 ? 0.18 : 0.12 };
    // endless (after 60): one life and a fast ball, every level a new wall, a quicker ball (see stageSpeed) and fewer capsules
    if (n > 60) o.caps = Math.round(App.levels.grow(n - 60, 0.18, 0.06, 30) * 100) / 100;
    return {
      options: o,
      goal: T('Clear all the bricks' + (o.lives === 1 ? ' with one life' : '') + (o.fast ? ', fast ball' : ''), 'Ruim alle stenen op' + (o.lives === 1 ? ' met één leven' : '') + (o.fast ? ', snelle bal' : '')),
      stars: (r) => { const lost = r.data ? r.data.lost : 3; return lost === 0 ? 3 : lost === 1 ? 2 : 1; },
      starsText: o.lives === 1 ? T('With one life, every win is worth three stars.', 'Met één leven is elke overwinning drie sterren waard.') : T('Stars: 3★ without losing a life · 2★ with one life lost', 'Sterren: 3★ zonder een leven te verliezen · 2★ met één verloren leven'),
    };
  }

  /** The rows of design n as pictures ('.' empty, '1' normal, '2' sturdy, '#' steel). */
  function designRows(n) {
    const L = layout(n);
    if (L.pic) return L.pic.map((row) => (row + '..........').slice(0, COLS));
    const R = L.rows, shape = SHAPES[L.shape], tough = TOUGH[L.tough], steel = L.steel >= 0 ? STEEL[L.steel] : null;
    const rows = [];
    for (let r = 0; r < R; r++) {
      let row = '';
      for (let c = 0; c < COLS; c++) row += steel && steel(r, c, R) ? '#' : shape(r, c, R) ? (tough(r, c, R) ? '2' : '1') : '.';
      rows.push(row);
    }
    return rows;
  }
  const brickAt = (r, c, ch) => {
    const steel = ch === '#', hp = steel ? Infinity : ch === '2' ? 2 : 1;
    return { x: SIDE + c * (BW + GAP), y: TOP + r * (BH + GAP), r, hp, max: steel ? 1 : hp, hit: 0, steel };
  };
  const fromRows = (rows) => {
    const out = [];
    rows.forEach((row, r) => { for (let c = 0; c < COLS; c++) { const ch = row[c]; if (ch === '1' || ch === '2' || ch === '#') out.push(brickAt(r, c, ch)); } });
    return out;
  };

  /* ---------- drawing (the game and the editor) ---------- */
  const palette = (css) => ({ ink: css('--ill-ink'), navy: css('--p-navy'), red: css('--p-red'), green: css('--p-green'), orange: css('--p-orange'), cream: css('--p-cream'), paper: css('--p-paper'), wood: css('--p-wood'), woodD: css('--p-wood-d'), font: css('--font'),
    rows: ['--p-red', '--p-orange', '--p-yellow', '--p-green', '--p-teal', '--p-blue', '--p-purple', '--p-pink'].map((v) => css(v)) });
  const rrG = (g, x, y, w, hh, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, hh, r) : g.rect(x, y, w, hh); };
  const DOTS = Array.from({ length: 40 }, (_, i) => ({ x: (i * 131) % W, y: (i * 197) % (H - 60) + 10, r: (i % 3) * 0.4 + 0.6 }));
  function drawBack(g, P) {
    g.fillStyle = P.navy; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255, 255, 255, .07)';
    for (const d of DOTS) { g.beginPath(); g.arc(d.x, d.y, d.r, 0, Math.PI * 2); g.fill(); }
    // floor under the paddle
    g.fillStyle = 'rgba(0, 0, 0, .18)'; g.fillRect(0, PY + PH + 8, W, H - PY);
    g.strokeStyle = 'rgba(255, 255, 255, .08)'; g.lineWidth = 2; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(0, PY + PH + 8); g.lineTo(W, PY + PH + 8); g.stroke(); g.setLineDash([]);
  }
  function drawBrick(g, br, P) {
    const c = br.steel ? '#9AA3B2' : P.rows[br.r % P.rows.length];
    const x = br.x, y = br.y;
    g.fillStyle = 'rgba(0, 0, 0, .35)'; rrG(g, x + 1, y + 3, BW, BH, 3); g.fill();
    g.fillStyle = c; rrG(g, x, y, BW, BH, 3); g.fill();
    // bottom edge slightly darker, top edge a highlight
    g.fillStyle = 'rgba(0, 0, 0, .18)'; g.fillRect(x + 1, y + BH - 4, BW - 2, 3);
    g.fillStyle = 'rgba(255, 255, 255, .45)'; rrG(g, x + 3, y + 2.5, BW * 0.45, 2.5, 1.2); g.fill();
    g.fillStyle = 'rgba(255, 255, 255, .45)'; g.fillRect(x + BW * 0.45 + 5, y + 2.5, 2.5, 2.5);
    if (br.max === 2) {
      // sturdy brick: rivets; a crack after one hit
      g.fillStyle = P.ink;
      for (const sx of [5, BW - 5]) { g.beginPath(); g.arc(x + sx, y + BH / 2 + 1, 1.7, 0, Math.PI * 2); g.fill(); }
      if (br.hp === 1) {
        g.strokeStyle = P.ink; g.lineWidth = 1.3; g.beginPath();
        g.moveTo(x + BW * 0.42, y + 1); g.lineTo(x + BW * 0.52, y + BH * 0.45); g.lineTo(x + BW * 0.44, y + BH * 0.62); g.lineTo(x + BW * 0.56, y + BH - 1); g.stroke();
      }
    }
    if (br.steel) {
      g.strokeStyle = 'rgba(35, 31, 42, .45)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x + 6, y + BH - 3); g.lineTo(x + 12, y + 3); g.moveTo(x + BW - 12, y + BH - 3); g.lineTo(x + BW - 6, y + 3); g.stroke();
      g.fillStyle = P.ink; for (const sx of [4, BW - 4]) { g.beginPath(); g.arc(x + sx, y + 4, 1.2, 0, Math.PI * 2); g.fill(); }
    }
    g.strokeStyle = P.ink; g.lineWidth = 1.6; rrG(g, x, y, BW, BH, 3); g.stroke();
    if (br.hit) { g.globalAlpha = br.hit * 0.7; g.fillStyle = '#fff'; rrG(g, x, y, BW, BH, 3); g.fill(); g.globalAlpha = 1; }
  }

  /* ---------- Make: a field of your own (js/core/creator.js) ----------
     data: { v: 1, rows: ['..11..11..', ...] (at most 12 rows of 10: '.' empty, '1' normal, '2' sturdy, '#' steel),
             lives: 1-5, fast: 0/1, caps: chance of a capsule per brick (0-0.3) }
     The check: at least one brick to break, every breakable brick can be reached (steel cannot wall it in),
     and the maker cleared it in Test. */
  const MAX_ROWS = 12, CAPS_OPTS = [0, 0.12, 0.25];
  const PIC_NAMES = [T('Heart', 'Hart'), T('Smiley', 'Smiley'), T('Castle', 'Kasteel'), T('House', 'Huis'), T('Arrow', 'Pijl'), T('Crown', 'Kroon'), T('Fish', 'Vis'), T('Mushroom', 'Paddenstoel'), T('Boat', 'Boot'), T('Monster', 'Monster'), T('Tree', 'Boom'), T('Hat', 'Hoed')];
  /** Rows filled up to MAX_ROWS, for editing. */
  const fullRows = (rows) => Array.from({ length: MAX_ROWS }, (_, r) => ((rows[r] || '') + '..........').slice(0, COLS));
  /** Rows without the empty ones at the bottom, for storing. */
  const trimRows = (rows) => { const out = rows.slice(); while (out.length > 1 && /^\.+$/.test(out[out.length - 1])) out.pop(); return out; };
  /** Breakable bricks the ball can never reach: walled in by steel (the 4 px seams are too narrow for the ball). */
  function walledIn(rows) {
    const R = rows.length, seen = new Set(), stack = [];
    const open = (r, c) => rows[r][c] !== '#';
    for (let r = 0; r < R; r++) for (let c = 0; c < COLS; c++) if ((r === 0 || r === R - 1 || c === 0 || c === COLS - 1) && open(r, c)) { seen.add(r * COLS + c); stack.push([r, c]); }
    while (stack.length) {
      const [r, c] = stack.pop();
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= R || nc >= COLS || seen.has(nr * COLS + nc) || !open(nr, nc)) continue;
        seen.add(nr * COLS + nc); stack.push([nr, nc]);
      }
    }
    const out = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < COLS; c++) if ((rows[r][c] === '1' || rows[r][c] === '2') && !seen.has(r * COLS + c)) out.push([r, c]);
    return out;
  }
  function validateField(d) {
    if (!d || typeof d !== 'object' || d.v !== 1 || !Array.isArray(d.rows) || !d.rows.length || d.rows.length > MAX_ROWS || d.rows.some((r) => typeof r !== 'string' || !/^[.12#]{10}$/.test(r))) return [T('This field is damaged.', 'Dit veld is beschadigd.')];
    const e = [];
    if (![1, 2, 3, 4, 5].includes(d.lives)) e.push(T('Choose 1 to 5 lives.', 'Kies 1 tot 5 levens.'));
    if (d.fast !== 0 && d.fast !== 1) e.push(T('Choose a ball speed.', 'Kies een balsnelheid.'));
    if (!CAPS_OPTS.includes(d.caps)) e.push(T('Choose how many capsules fall.', 'Kies hoeveel capsules er vallen.'));
    const breakable = d.rows.join('').replace(/[^12]/g, '').length;
    if (!breakable) e.push(T('Place at least one brick that can break.', 'Zet minstens één steen neer die kan breken.'));
    const shut = walledIn(d.rows);
    if (shut.length) e.push(T(`${shut.length === 1 ? 'A brick is' : shut.length + ' bricks are'} walled in by steel: the ball can never reach ${shut.length === 1 ? 'it' : 'them'}.`, `${shut.length === 1 ? 'Een steen zit' : shut.length + ' stenen zitten'} ingesloten door staal: de bal kan er nooit bij.`));
    return e;
  }
  function thumbField(d) {
    const cols = ['#D6453D', '#EE8E33', '#F2C641', '#4E9F5E', '#2E9C9A', '#3A78C9', '#7B5CC8', '#D9669B'];
    let out = '<rect width="48" height="48" rx="4" fill="#22324F"/><rect x="18" y="43" width="12" height="2.5" rx="1" fill="#C99A5E"/>';
    const bw = 4.2, bh = 2.6, gx = 0.4, gy = 0.6, x0 = 2.8, y0 = 4;
    d.rows.forEach((row, r) => { for (let c = 0; c < COLS; c++) { const ch = row[c]; if (ch === '.' || !ch) continue; out += `<rect x="${(x0 + c * (bw + gx)).toFixed(1)}" y="${(y0 + r * (bh + gy)).toFixed(1)}" width="${bw}" height="${bh}" rx=".6" fill="${ch === '#' ? '#9AA3B2' : cols[r % 8]}"${ch === '2' ? ' stroke="#231F2A" stroke-width=".6"' : ''}/>`; } });
    return out;
  }
  /** The editor: paint bricks on the grid of the real field. */
  function fieldEditor(root, ed) {
    const { h } = ed;
    const d = ed.data;
    let rows = fullRows(d.rows), tool = '1', paint = null, P = null, shut = [];
    const store = () => { d.rows = trimRows(rows); shut = walledIn(d.rows); ed.change(); draw(); };
    const TOOLS = [['1', T('Brick', 'Steen')], ['2', T('Sturdy', 'Stevig')], ['#', T('Steel', 'Staal')], ['.', T('Eraser', 'Gum')]];
    const tools = ed.seg(TOOLS, tool, (v) => { tool = v; });
    tools.classList.add('bb-ed-tools');
    const designs = ed.choice([['', T('Load a design…', 'Ontwerp laden…')]].concat(PIC_NAMES.map((n, i) => [String(i), n])), '', (v) => {
      if (v === '') return;
      rows = fullRows(PICS[+v]); store();
      designs.choose('');
    }, T('Design', 'Ontwerp'));
    const { wrap, cv, g, pt } = ed.canvas(W, H, h('div'));
    wrap.classList.add('bb-wrap', 'bb-ed');
    const count = h('p', { class: 'bb-ed-count' });
    const opt = (label, control) => h('div', { class: 'bb-ed-opt' }, h('span', null, label), control);
    root.append(h('div', { class: 'bb-ed-bench' },
      h('div', { class: 'bb-ed-main' }, wrap),
      h('div', { class: 'bb-ed-side' },
        ed.panel(T('Bricks', 'Stenen'),
          count,
          tools,
          ed.hint(T('Tap or drag over the field to paint bricks; tap a brick of the same kind to remove it. Mirror copies the left half to the right.', 'Tik of sleep over het veld om stenen te tekenen; tik op een steen van dezelfde soort om hem weg te halen. Spiegel kopieert de linkerhelft naar rechts.')),
          ed.tools(
            ed.btn(T('Mirror', 'Spiegel'), () => { rows = rows.map((r) => r.slice(0, 5) + r.slice(0, 5).split('').reverse().join('')); store(); }, '', 'copy'),
            ed.btn(T('Empty', 'Leeg'), () => { rows = fullRows([]); store(); }, 'ghost', 'erase'))),
        ed.panel(T('Start from a design', 'Begin met een ontwerp'), designs),
        ed.panel(T('Rules', 'Regels'),
          opt(T('Lives', 'Levens'), ed.seg([[1, '1'], [2, '2'], [3, '3'], [5, '5']], d.lives, (v) => { d.lives = v; ed.change(); })),
          opt(T('Ball', 'Bal'), ed.seg([[0, T('Normal', 'Normaal')], [1, T('Fast', 'Snel')]], d.fast, (v) => { d.fast = v; ed.change(); })),
          opt(T('Capsules', 'Capsules'), ed.seg([[0, T('None', 'Geen')], [0.12, T('Some', 'Wat')], [0.25, T('Many', 'Veel')]], d.caps, (v) => { d.caps = v; ed.change(); }))))));
    const cellAt = (e) => {
      const p = pt(e), c = Math.floor((p.x - SIDE + GAP / 2) / (BW + GAP)), r = Math.floor((p.y - TOP + GAP / 2) / (BH + GAP));
      return r >= 0 && r < MAX_ROWS && c >= 0 && c < COLS ? [r, c] : null;
    };
    const set = (r, c, ch) => { if (rows[r][c] === ch) return false; rows[r] = rows[r].slice(0, c) + ch + rows[r].slice(c + 1); return true; };
    ed.on(cv, 'pointerdown', (e) => {
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (x) { /* not supported */ }
      const at = cellAt(e);
      if (!at) return;
      paint = rows[at[0]][at[1]] === tool ? '.' : tool; // tapping the same kind again removes it
      if (set(at[0], at[1], paint)) draw();
    });
    ed.on(cv, 'pointermove', (e) => { if (!paint) return; const at = cellAt(e); if (at && set(at[0], at[1], paint)) draw(); });
    const up = () => { if (paint) { paint = null; store(); } };
    ed.on(cv, 'pointerup', up);
    ed.on(cv, 'pointercancel', up);
    function draw() {
      const n = rows.join('').replace(/[^12]/g, '').length;
      count.textContent = T(`${n} ${n === 1 ? 'brick' : 'bricks'}`, `${n} ${n === 1 ? 'steen' : 'stenen'}`);
      if (!P) P = palette(ed.css);
      drawBack(g, P);
      // the grid you can paint on
      g.strokeStyle = 'rgba(255, 255, 255, .12)'; g.lineWidth = 1; g.setLineDash([3, 3]);
      for (let r = 0; r < MAX_ROWS; r++) for (let c = 0; c < COLS; c++) if (rows[r][c] === '.') g.strokeRect(SIDE + c * (BW + GAP) + 0.5, TOP + r * (BH + GAP) + 0.5, BW - 1, BH - 1);
      g.setLineDash([]);
      for (const br of fromRows(rows)) drawBrick(g, br, P);
      for (const [r, c] of shut) { const x = SIDE + c * (BW + GAP), y = TOP + r * (BH + GAP); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x + 4, y + 3); g.lineTo(x + BW - 4, y + BH - 3); g.moveTo(x + BW - 4, y + 3); g.lineTo(x + 4, y + BH - 3); g.stroke(); }
      // the paddle and the ball, for scale
      const px = W / 2 - 38;
      g.fillStyle = P.wood; rrG(g, px, PY, 76, PH + 1, 5); g.fill();
      g.fillStyle = P.red; rrG(g, px, PY, 13, PH + 1, [5, 0, 0, 5]); g.fill(); rrG(g, px + 63, PY, 13, PH + 1, [0, 5, 5, 0]); g.fill();
      g.strokeStyle = P.ink; g.lineWidth = 1.8; rrG(g, px, PY, 76, PH + 1, 5); g.stroke();
      g.fillStyle = P.paper; g.beginPath(); g.arc(W / 2, PY - R - 1, R, 0, Math.PI * 2); g.fill(); g.strokeStyle = P.ink; g.lineWidth = 1.6; g.stroke();
    }
    shut = walledIn(trimRows(rows));
    draw();
  }
  const CREATE = {
    check: 'beaten',
    blank: () => ({ v: 1, rows: PICS[0].slice(), lives: 3, fast: 0, caps: 0.12 }),
    editor: fieldEditor,
    validate: validateField,
    summary: (d) => { const n = d.rows.join('').replace(/[^12]/g, '').length; return T(`${n} bricks · ${d.lives} ${d.lives === 1 ? 'life' : 'lives'}`, `${n} stenen · ${d.lives} ${d.lives === 1 ? 'leven' : 'levens'}`) + (d.fast ? T(' · fast', ' · snel') : ''); },
    thumb: thumbField,
    css: `
    .bb-ed { cursor: crosshair; touch-action: none; user-select: none; -webkit-user-select: none; }
    .bb-ed-bench { display: flex; flex-direction: column; gap: 16px; align-items: center; width: 100%; }
    .bb-ed-main { width: 100%; max-width: 440px; }
    .bb-ed-main .bb-wrap { width: 100%; }
    .bb-ed-side { display: flex; flex-direction: column; gap: 14px; width: 100%; max-width: 440px; }
    @container mk-stage (min-width: 720px) {
      .bb-ed-bench { display: grid; grid-template-columns: minmax(0, 420px) minmax(240px, 300px); justify-content: center; align-items: start; gap: 22px; }
    }
    .bb-ed-count { margin: 0; font: 850 15px var(--round); color: var(--ink); font-variant-numeric: tabular-nums; }
    .bb-ed-side .choice, .bb-ed-side .choice-btn { width: 100%; }
    .bb-ed-side .choice-btn { justify-content: space-between; }
    .bb-ed-opt { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 14px; color: var(--ink-2); }
    `,
  };

  App.register({
    id: 'brick-breaker', name: T('Brick Breaker', 'Steenbreker'), cat: 'arcade',
    by: 'IAMichan', added: '2026-12-07',
    desc: T('Bounce the ball off the bricks and clear every level.', 'Kaats de bal tegen de stenen en ruim elk level op.'),
    tags: 'breakout arkanoid bricks',
    daily: true,
    score: { unit: 'points', better: 'max' },
    icon: '<rect x="3" y="4" width="5" height="3" rx="1"/><rect x="9.5" y="4" width="5" height="3" rx="1"/><rect x="16" y="4" width="5" height="3" rx="1"/><rect x="6" y="9" width="5" height="3" rx="1"/><rect x="13" y="9" width="5" height="3" rx="1"/><circle cx="12" cy="15.5" r="1.5"/><path d="M8 20h8"/>',
    bestLabel: (s) => { const v = s.get('best:score', null); return v ? v + T(v === 1 ? ' point' : ' points', ' punten') : null; },
    controls: [
      { keys: ['Left', 'Right'], pad: 'dpad', touch: T('Drag', 'Slepen'), do: T('Move the paddle', 'Batje bewegen') },
      { keys: ['Space', 'Up'], pad: 'A', touch: T('Tap', 'Tikken'), do: T('Launch the ball', 'Bal afschieten') },
      { keys: 'P', pad: 'X', touch: T('Tap How to play or Settings', 'Tik op Uitleg of Instellingen'), do: T('Pause', 'Pauze') },
    ],
    help: T(`<p>Move the paddle and keep the ball in play. Every brick you break scores points; bricks with rivets need two hits. Grey steel bricks never break.</p>
      <ul><li>Drag across the field or use the arrow keys. Tap or space launches the ball.</li><li>Catch falling capsules: <b>W</b> makes the paddle wider, <b>3</b> gives three balls, <b>S</b> slows the ball down, <b>F</b> is a fireball that smashes straight through bricks and <b>+</b> gives an extra life.</li><li>You have three lives. The further the level, the more points per brick.</li></ul>
      <p><b>Variants</b>: <b>One life</b> (one miss and it's over), <b>Fast</b> (the ball flies hard right away) and <b>Designs</b> (the 60 hand-drawn levels in a row).</p>
      <p>In the <b>levels</b> you clear one design. You get three stars without losing a life.</p>`, `<p>Beweeg de peddel en houd de bal in het spel. Elke steen die breekt levert punten op; stenen met klinknagels moet je twee keer raken. Grijze stalen stenen breken nooit.</p>
      <ul><li>Sleep over het veld of gebruik de pijltjes. Tik of spatie lanceert de bal.</li><li>Vang vallende capsules: <b>B</b> maakt de peddel breder, <b>3</b> geeft drie ballen, <b>T</b> maakt de bal trager, <b>V</b> is een vuurbal die dwars door stenen gaat en <b>+</b> geeft een extra leven.</li><li>Je hebt drie levens. Hoe verder het level, hoe meer punten per steen.</li></ul>
      <p><b>Varianten</b>: <b>Eén leven</b> (één misser en het is voorbij), <b>Snel</b> (de bal vliegt meteen hard) en <b>Ontwerpen</b> (de 60 getekende levels achter elkaar).</p>
      <p>In de <b>levels</b> ruim je één ontwerp op. Drie sterren haal je zonder een leven te verliezen.</p>`),
    css,
    tune: TUNE,
    changes: [{ by: 'IAMichan', date: '2026-12-08', what: T('Build your own maps in the editor and share them in the gallery.', 'Bouw je eigen kaarten in de editor en deel ze in de galerij.') },
      { by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing.') },
      { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with the ball speed, the paddle, your lives and the capsules.', 'Zandbak: speel met de snelheid van de bal, de peddel, je levens en de capsules.') },
      { by: 'IAMichan', date: '2026-12-11', what: T('Endless levels after the last level, each a little harder.', 'Eindeloze levels na het laatste level, telkens iets moeilijker.') }],
    create: CREATE,
    levels: {
      count: 60,
      get: sbLevel,
      endless: (k, n) => sbLevel(n),
      worlds: [[T('Bricks', 'Bakstenen'), 1], [T('Sturdy Walls', 'Stevige muren'), 11], [T('Buildings', 'Bouwwerken'), 21], [T('Steel', 'Staal'), 31], [T('Express Train', 'Sneltrein'), 41], [T('One Life', 'Eén leven'), 51]],
    },
    achievements: [
      { id: 'p5000', name: T('Wrecking Ball', 'Sloopkogel'), desc: T('Score 5,000 points in one game.', 'Haal 5.000 punten in één potje.'), icon: 'trophy', test: (e) => e.mode !== 'level' && e.score >= 5000 },
      { id: 'lv8', name: T('Stayer', 'Volhouder'), desc: T('Reach level 8 in one game.', 'Haal level 8 in één potje.'), icon: 'flag', test: (e) => e.mode !== 'level' && e.data && e.data.stage >= 8 },
      { id: 'fire', name: T('Fire Breather', 'Vuurspuwer'), desc: T('Break 15 bricks with one fireball.', 'Breek 15 stenen met één vuurbal.'), icon: 'flame', test: (e) => e.data && e.data.fireBest >= 15 },
      { id: 'balls5', name: T('Ball Pit', 'Ballenbak'), desc: T('Have 5 balls in play at once.', 'Heb 5 ballen tegelijk in het spel.'), icon: 'starFill', test: (e) => e.data && e.data.maxBalls >= 5 },
      { id: 'onelife', name: T('On the Edge', 'Op het randje'), desc: T('Clear a field in One life.', 'Ruim een veld op bij Eén leven.'), icon: 'medal', test: (e) => e.data && e.data.lives1 && e.data.cleared >= 1 },
      { id: 'fast3', name: T('Supersonic', 'Supersonisch'), desc: T('Clear 3 fields in Fast.', 'Ruim 3 velden op bij Snel.'), icon: 'bolt', test: (e) => e.options && e.options.var === 'fast' && e.data && e.data.cleared >= 3 },
      { id: 'bricks5000', name: T('Stonemason', 'Steenhouwer'), desc: T('Break 5,000 bricks in total.', 'Breek in totaal 5.000 stenen.'), icon: 'crown', test: () => App.records('brick-breaker').get('stat:bricks', 0) >= 5000 },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const best = ctx.best('score') || 0;
      const lvl = ctx.mode === 'level';
      // Make: a field someone built themselves (checked again here: it can come from a link)
      const custom = ctx.custom ? (validateField(ctx.custom).length ? false : ctx.custom) : null;
      if (custom === false) { root.append(ctx.placeholder({ big: true, alert: true, art: 'x', text: T('This field is damaged and cannot be played.', 'Dit veld is beschadigd en kan niet gespeeld worden.') })); return; }
      const fixed = lvl || !!custom; // one field to clear
      const opt = (k, d) => (ctx.locked && !(k in ctx.session.options) ? d : ctx.option(k, d));
      const variant = fixed ? 'level' : opt('var', 'classic');
      const stageOpt = lvl ? opt('stage', 1) : 0;
      const design = variant === 'design' || lvl;
      const fast = custom ? !!custom.fast : variant === 'fast' || (lvl && opt('fast', 0));
      const startLives = custom ? custom.lives : lvl ? opt('lives', 3) : variant === 'one' ? 1 : ctx.tune('lives');
      const capChance = () => (custom ? custom.caps : lvl ? opt('caps', 0.12) : ctx.tune('caps'));
      const padW = () => ctx.tune('paddle'); // read live: the paddle eases to a new width at once
      const dots3 = (n) => '●'.repeat(Math.max(0, n)) || '–';
      const bar = ctx.bar([{ key: 's', label: 'Score', value: 0, hl: true }, { key: 'lv', label: 'Level', value: custom ? '★' : lvl ? stageOpt : 1 }, { key: 'l', label: T('Lives', 'Levens'), value: dots3(startLives) }, fixed ? { key: 'b', label: T('Bricks', 'Stenen'), value: '–' } : { key: 'b', label: T('Best', 'Record'), value: best || '–' }]);
      root.appendChild(bar);
      if (!fixed && (!ctx.locked || 'var' in ctx.session.options)) root.appendChild(h('div', { class: 'g-row' }, ctx.optionSeg('var', [['classic', T('Classic', 'Klassiek')], ['one', T('One life', 'Eén leven')], ['fast', T('Fast', 'Snel')], ['design', T('Designs', 'Ontwerpen')]], 'classic')));
      const { wrap, cv, g, pt } = ctx.canvas(W, H);
      wrap.classList.add('bb-wrap');
      const touch = matchMedia('(pointer: coarse)').matches;
      root.appendChild(h('div', { class: 'bb-hint' }, touch ? T('Drag to move · tap to launch', 'Sleep om te bewegen · tik om te lanceren') : T('Mouse or arrow keys · space launches · P pauses', 'Muis of pijltjes · spatie lanceert · P pauzeert')));

      let pal = null, palTheme = null;
      const colors = () => {
        const t = document.documentElement.dataset.theme;
        if (t !== palTheme) {
          palTheme = t;
          pal = palette(ctx.css);
        }
        return pal;
      };

      let level = lvl ? stageOpt : 1, lives = startLives, score = 0, state = 'ready', bricks = [], balls = [], caps = [], parts = [];
      let px = W / 2, pw = padW(), wideT = 0, slowT = 0, fireT = 0, fireCount = 0, target = null, keyL = false, keyR = false, flash = 0;
      let lost = 0, cleared = 0, fireBest = 0, maxBalls = 1, broken = 0;

      const baseSpeed = () => (fixed ? 290 + stageSpeed(level) : Math.min(300 + (level - 1) * 22, 420)) + (fast ? 110 : 0);
      const pts = () => (fixed ? Math.ceil(level / 6) : level);
      const left = () => bricks.filter((b) => !b.steel).length;

      /* ---------- levels ---------- */
      const PATTERNS = [
        (r, c, R) => true,
        (r, c, R) => (r + c) % 2 === 0 || r < 2,
        (r, c, R) => Math.abs(c - 4.5) <= r * 0.75 + 0.5,
        (r, c, R) => Math.abs(c - 4.5) + Math.abs(r - (R - 1) / 2) * 1.4 <= 5,
        (r, c, R) => r % 2 === 0,
        (r, c, R) => c !== 4 && c !== 5,
        (r, c, R) => c % 3 !== 2,
        (r, c, R) => !(r > 0 && r < R - 1 && c > 1 && c < 8),
      ];
      function buildDesign(n) { bricks = fromRows(designRows(n)); }
      function buildLevel() {
        if (custom) { bricks = fromRows(custom.rows); return; }
        if (design) return buildDesign(lvl ? stageOpt : ((level - 1) % 60) + 1);
        bricks = [];
        const rows = Math.min(5 + level, 9);
        const pat = level === 1 ? PATTERNS[0] : PATTERNS[1 + ctx.rand(PATTERNS.length - 1)];
        const holes = level > 2 ? 0.08 : 0;
        const tough = Math.min(0.06 + level * 0.05, 0.4);
        for (let r = 0; r < rows; r++) for (let c = 0; c < COLS; c++) {
          if (!pat(r, c, rows) || ctx.rng.next() < holes) continue;
          const hp = level > 1 && ctx.rng.next() < tough ? 2 : 1;
          bricks.push({ x: SIDE + c * (BW + GAP), y: TOP + r * (BH + GAP), r, hp, max: hp, hit: 0 });
        }
        if (bricks.length < 12) return buildLevel();
      }
      function resetBall() {
        balls = [{ x: px, y: PY - R - 1, vx: 0, vy: 0, stuck: true }];
        caps = []; wideT = 0; pw = padW(); slowT = 0; fireT = 0;
      }
      function launch() {
        for (const b of balls) if (b.stuck) {
          const s = baseSpeed(), a = (ctx.rng.next() - 0.5) * 0.7;
          b.vx = Math.sin(a) * s; b.vy = -Math.cos(a) * s; b.stuck = false;
          ctx.sfx.tap();
        }
      }
      buildLevel(); resetBall();

      /* ---------- overlay and pause ---------- */
      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); };
      showOverlay(T('Tap to start', 'Tik om te starten'), touch ? T('Drag the paddle, tap to launch', 'Sleep de peddel, tik om te lanceren') : T('Mouse or arrow keys, space launches', 'Muis of pijltjes, spatie lanceert'));
      ctx.on(ov, 'pointerup', (e) => { e.stopPropagation(); start(); });
      function start() {
        if (state === 'ready' || state === 'paused') { ov.remove(); const was = state; state = 'play'; if (was === 'ready') ctx.timeout(launch, 250); }
      }
      function pause() { if (state === 'play') { state = 'paused'; showOverlay(T('Paused', 'Pauze'), T('Tap to continue', 'Tik om verder te gaan')); } }
      ctx.on(document, 'visibilitychange', () => { if (document.hidden) pause(); });
      ctx.on(window, 'blur', pause);

      /* ---------- input ---------- */
      const aim = (e) => { target = pt(e).x; };
      ctx.on(cv, 'pointermove', aim);
      ctx.on(cv, 'pointerdown', (e) => { aim(e); if (state === 'play') launch(); });
      ctx.keys((e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { keyL = true; target = null; e.preventDefault(); }
        else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keyR = true; target = null; e.preventDefault(); }
        else if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); if (state === 'play') launch(); else start(); }
        else if (e.key === 'p' || e.key === 'P') { if (state === 'play') pause(); else start(); }
        else if (e.key === 'ArrowDown') e.preventDefault();
      });
      ctx.on(window, 'keyup', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keyL = false;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keyR = false;
      });

      /* ---------- physics ---------- */
      const overlaps = (b, x, y, w, hh) => b.x + R > x && b.x - R < x + w && b.y + R > y && b.y - R < y + hh;
      function hitBrick(br, fire) {
        br.hit = 1;
        if (br.steel) { ctx.tone(180, 0.05, 'square', 0.03); return; }
        br.hp = fire ? 0 : br.hp - 1;
        if (br.hp <= 0) {
          bricks.splice(bricks.indexOf(br), 1);
          broken++;
          if (fire) { fireCount++; fireBest = Math.max(fireBest, fireCount); }
          if (fixed) bar.set('b', left());
          score += 10 * pts() * br.max;
          ctx.tone(440 + (8 - br.r) * 40, 0.05, 'triangle', 0.05);
          // rng use same as before (6 × 2 draws), extra shards with Math.random
          for (let i = 0; i < 9; i++) {
            const vx = i < 6 ? (ctx.rng.next() - 0.5) * 200 : (Math.random() - 0.5) * 200, vy = i < 6 ? (ctx.rng.next() - 0.75) * 180 : (Math.random() - 0.75) * 180;
            parts.push({ x: br.x + 4 + Math.random() * (BW - 8), y: br.y + BH / 2, vx, vy, t: 0.6, c: br.r, a: Math.random() * 6, va: (Math.random() - 0.5) * 14, s: 3 + Math.random() * 3 });
          }
          if (ctx.rng.next() < capChance()) { const k = ctx.rng.next(); caps.push({ x: br.x + BW / 2, y: br.y + BH / 2, kind: k < 0.32 ? 'wide' : k < 0.62 ? 'multi' : k < 0.78 ? 'slow' : k < 0.92 ? 'fire' : 'life' }); }
        } else { score += 5 * pts(); ctx.tone(300, 0.05, 'triangle', 0.04); }
        bar.set('s', score);
      }
      function moveBall(b, dt) {
        const speed = Math.hypot(b.vx, b.vy);
        const n = Math.max(1, Math.ceil((speed * dt) / 3)), sdt = dt / n;
        for (let i = 0; i < n; i++) {
          // x axis
          b.x += b.vx * sdt;
          if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx); }
          if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx); }
          for (const br of bricks.slice()) if (overlaps(b, br.x, br.y, BW, BH)) { if (fireT > 0 && !br.steel) { hitBrick(br, true); continue; } b.x -= b.vx * sdt; b.vx = -b.vx; hitBrick(br); break; }
          // y axis
          b.y += b.vy * sdt;
          if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy); }
          for (const br of bricks.slice()) if (overlaps(b, br.x, br.y, BW, BH)) { if (fireT > 0 && !br.steel) { hitBrick(br, true); continue; } b.y -= b.vy * sdt; b.vy = -b.vy; hitBrick(br); break; }
          // paddle
          if (b.vy > 0 && overlaps(b, px - pw / 2, PY, pw, PH) && b.y < PY + PH / 2) {
            const off = Math.max(-1, Math.min(1, (b.x - px) / (pw / 2 + R)));
            const s = Math.min(Math.hypot(b.vx, b.vy) * 1.012, 560), a = off * 1.05;
            b.vx = Math.sin(a) * s; b.vy = -Math.cos(a) * s; b.y = PY - R;
            ctx.tone(330, 0.04, 'sine', 0.04);
          }
          if (b.y > H + R) { b.dead = true; return; }
        }
        // avoid paths that are too flat
        if (Math.abs(b.vy) < 70) { const s = Math.hypot(b.vx, b.vy); b.vy = (b.vy < 0 ? -1 : 1) * 70; b.vx = Math.sign(b.vx) * Math.sqrt(Math.max(0, s * s - 4900)); }
      }

      function update(dt) {
        if (target != null) px += (target - px) * Math.min(1, dt * 24);
        if (keyL) px -= 460 * dt;
        if (keyR) px += 460 * dt;
        px = Math.max(pw / 2, Math.min(W - pw / 2, px));
        if (wideT > 0) { wideT -= dt; pw += (padW() + 40 - pw) * Math.min(1, dt * 10); if (wideT <= 0) wideT = 0; } else pw += (padW() - pw) * Math.min(1, dt * 10);
        if (slowT > 0) slowT -= dt;
        if (fireT > 0) { fireT -= dt; if (fireT <= 0) fireCount = 0; }
        const bdt = (slowT > 0 ? dt * 0.62 : dt) * ctx.tune('speed');
        for (const b of balls) { if (b.stuck) { b.x = px; b.y = PY - R - 1; } else moveBall(b, bdt); }
        balls = balls.filter((b) => !b.dead);
        for (const c of caps) {
          c.y += 130 * dt;
          if (c.y > PY - 6 && c.y < PY + PH + 6 && Math.abs(c.x - px) < pw / 2 + 12) {
            c.dead = true; ctx.sfx.good();
            if (c.kind === 'wide') wideT = 12 * ctx.tune('power');
            else if (c.kind === 'slow') slowT = 8 * ctx.tune('power');
            else if (c.kind === 'fire') { fireT = 6 * ctx.tune('power'); fireCount = 0; }
            else if (c.kind === 'life') { lives = Math.min(Math.max(5, startLives), lives + 1); bar.set('l', dots3(lives)); }
            else {
              const src = balls.find((b) => !b.stuck) || balls[0];
              if (src) for (const a of [-0.5, 0.5]) { const s = Math.hypot(src.vx, src.vy) || baseSpeed(); balls.push({ x: src.x, y: src.y, vx: Math.sin(a) * s, vy: -Math.cos(a) * s }); }
              maxBalls = Math.max(maxBalls, balls.length);
            }
          }
          if (c.y > H + 10) c.dead = true;
        }
        caps = caps.filter((c) => !c.dead);
        if (!balls.length) {
          lives--; lost++; flash = 1; ctx.sfx.bad(); ctx.vibrate([20, 40, 20]);
          bar.set('l', dots3(lives));
          if (lives <= 0) return gameOver();
          resetBall();
        }
        if (!left()) {
          cleared++;
          if (fixed) return levelDone();
          level++; ctx.sfx.win(); bar.set('lv', level);
          buildLevel(); resetBall();
          state = 'ready';
          showOverlay('Level ' + level, T('Tap to continue', 'Tik om verder te gaan'));
        }
      }
      const data = () => ({ lost, cleared, fireBest, maxBalls, stage: level, lives1: startLives === 1 });
      const tally = () => ctx.setStat('bricks', ctx.stat('bricks', 0) + broken);
      function levelDone() {
        state = 'over'; tally();
        ctx.timeout(() => ctx.finish({
          win: true, score, data: data(),
          title: T('Field cleared', 'Veld leeg'),
          text: lost ? T('Cleared, with ' + lost + (lost === 1 ? ' life lost.' : ' lives lost.'), 'Opgeruimd, met ' + lost + (lost === 1 ? ' verloren leven.' : ' verloren levens.')) : T('Cleared without losing a life.', 'Opgeruimd zonder een leven te verliezen.'),
          stats: [['Score', score], [T('Lives lost', 'Verloren levens'), lost]],
        }), 500);
      }
      function gameOver() {
        state = 'over'; tally();
        if (fixed) return ctx.timeout(() => ctx.finish({ win: false, score, data: data(), title: T('Out of balls', 'Geen ballen meer'), text: T(left() + (left() === 1 ? ' brick' : ' bricks') + ' to go.', 'Nog ' + left() + ' stenen te gaan.'), stats: [['Score', score], [T('Bricks left', 'Stenen over'), left()]] }), 700);
        ctx.setBest('score', score, 'max');
        ctx.timeout(() => ctx.finish({
          win: score > 0, score, data: data(),
          title: score > best && best ? T('New best', 'Nieuw record') : T('Out of balls', 'Geen ballen meer'),
          text: T('You reached level ' + level + '.', 'Je haalde level ' + level + '.'),
          stats: [['Score', score], ['Level', level]],
        }), 700);
      }
      if (fixed) bar.set('b', left());

      ctx.loop((dt) => {
        if (document.querySelector('.modal-bg')) pause(); // the help or the settings are open (touch has no pause key)
        if (state === 'play') update(dt);
        for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; p.t -= dt; p.a += (p.va || 0) * dt; }
        parts = parts.filter((p) => p.t > 0);
        for (const br of bricks) br.hit = Math.max(0, br.hit - dt * 6);
        flash = Math.max(0, flash - dt * 2);
        draw();
      });

      /* ---------- drawing ---------- */
      const rr = (x, y, w, hh, r) => rrG(g, x, y, w, hh, r);
      const CAPS = { wide: [(P) => P.green, T('W', 'B')], multi: [(P) => P.orange, '3'], slow: [() => '#3A78C9', T('S', 'T')], fire: [(P) => P.red, T('F', 'V')], life: [() => '#D9669B', '+'] };
      function draw() {
        const P = colors();
        drawBack(g, P);
        if (flash) { g.fillStyle = P.red; g.globalAlpha = flash * 0.25; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
        for (const br of bricks) drawBrick(g, br, P);
        for (const p of parts) {
          g.globalAlpha = Math.min(1, Math.max(0, p.t * 2.5));
          g.save(); g.translate(p.x, p.y); g.rotate(p.a || 0);
          const s = p.s || 4;
          g.fillStyle = P.rows[p.c % P.rows.length]; g.fillRect(-s / 2, -s / 2, s, s * 0.7);
          g.strokeStyle = P.ink; g.lineWidth = 1; g.strokeRect(-s / 2, -s / 2, s, s * 0.7);
          g.restore();
        }
        g.globalAlpha = 1;
        for (const c of caps) {
          g.fillStyle = 'rgba(0, 0, 0, .35)'; rr(c.x - 15, c.y - 5, 30, 15, 7.5); g.fill();
          g.fillStyle = CAPS[c.kind][0](P);
          rr(c.x - 15, c.y - 8, 30, 15, 7.5); g.fill();
          g.fillStyle = 'rgba(255, 255, 255, .45)'; rr(c.x - 10, c.y - 5.5, 12, 3, 1.5); g.fill();
          g.strokeStyle = P.ink; g.lineWidth = 1.6; rr(c.x - 15, c.y - 8, 30, 15, 7.5); g.stroke();
          g.fillStyle = '#fff'; g.font = '800 10px ' + P.font; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(CAPS[c.kind][1], c.x, c.y + 0.5);
        }
        // paddle: wooden plank with coloured ends
        {
          const x = px - pw / 2;
          g.fillStyle = 'rgba(0, 0, 0, .35)'; rr(x + 1, PY + 3.5, pw, PH + 1, 5); g.fill();
          g.fillStyle = wideT > 0 ? P.green : P.wood; rr(x, PY, pw, PH + 1, 5); g.fill();
          g.fillStyle = P.red; rr(x, PY, 13, PH + 1, [5, 0, 0, 5]); g.fill(); rr(x + pw - 13, PY, 13, PH + 1, [0, 5, 5, 0]); g.fill();
          g.strokeStyle = 'rgba(80, 45, 15, .3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 16, PY + 4); g.lineTo(x + pw - 16, PY + 4); g.moveTo(x + 22, PY + 7.5); g.lineTo(x + pw - 26, PY + 7.5); g.stroke();
          g.fillStyle = 'rgba(255, 255, 255, .5)'; rr(x + 3, PY + 2, pw * 0.35, 2, 1); g.fill();
          g.strokeStyle = P.ink; g.lineWidth = 1.8; rr(x, PY, pw, PH + 1, 5); g.stroke();
          g.beginPath(); g.moveTo(x + 13, PY); g.lineTo(x + 13, PY + PH + 1); g.moveTo(x + pw - 13, PY); g.lineTo(x + pw - 13, PY + PH + 1); g.stroke();
        }
        // balls
        for (const b of balls) {
          g.fillStyle = 'rgba(0, 0, 0, .3)'; g.beginPath(); g.arc(b.x + 1, b.y + 3, R, 0, Math.PI * 2); g.fill();
          if (fireT > 0) { g.fillStyle = 'rgba(242, 140, 51, .45)'; g.beginPath(); g.arc(b.x - b.vx * 0.02, b.y - b.vy * 0.02, R + 3, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = fireT > 0 ? P.orange : slowT > 0 ? '#BFD8F5' : P.paper; g.beginPath(); g.arc(b.x, b.y, R, 0, Math.PI * 2); g.fill();
          g.strokeStyle = P.ink; g.lineWidth = 1.6; g.stroke();
          g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x - 2, b.y - 2, 1.8, 0, Math.PI * 2); g.fill();
        }
      }
    },
  });
})();
