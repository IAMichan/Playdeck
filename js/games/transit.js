/* Transit: draw lines between stations and get every passenger where they want to go. */
(function () {
  const T = App.T;
  const css = `
  .tr-wrap { max-width: min(460px, calc((100vh - 270px) * 360 / 520 + 20px)); min-width: min(100%, 260px); padding: 8px; border: 2px solid var(--ill-ink); border-radius: 18px; background: var(--p-wood); box-shadow: 0 4px 0 var(--tr-sh); --tr-sh: var(--ill-shadow); }
  [data-theme="dark"] .tr-wrap { --tr-sh: rgba(0, 0, 0, .6); }
  .tr-wrap canvas { border: 2px solid var(--ill-ink); border-radius: 10px; touch-action: none; }
  .tr-wrap .overlay { inset: 8px; border-radius: 10px; background: rgba(35, 31, 42, .2); backdrop-filter: none; }
  .tr-wrap .overlay > div { max-width: 78%; background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 20px; box-shadow: 0 4px 0 rgba(0, 0, 0, .35); animation: pop .3s; }
  .tr-wrap .overlay p { color: #5b5560; }
  .tr-legend { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; align-items: center; max-width: 460px; }
  .tr-chip { width: 40px; height: 40px; border-radius: 50%; border: 2px solid var(--ill-ink); background: var(--c); box-shadow: 0 3px 0 var(--ill-ink); display: grid; place-items: center; cursor: pointer; padding: 0; color: #fff; }
  .tr-chip svg { width: 18px; height: 18px; stroke: currentColor; stroke-width: 3; fill: none; stroke-linecap: round; filter: drop-shadow(0 1px 0 rgba(0, 0, 0, .4)); }
  .tr-chip.free { background: transparent; border-style: dashed; box-shadow: none; cursor: default; border-color: var(--c); }
  .tr-chip.locked { opacity: .25; border-color: var(--muted); }
  .tr-trains { font-size: 13px; color: var(--muted); margin-left: 6px; }
  .tr-trains b { color: var(--ink); }
  .tr-hint { font-size: 12.5px; color: var(--muted); text-align: center; max-width: 440px; }
  `;
  const W = 360, H = 520;
  const COLORS = ['#D6453D', '#3A78C9', '#E0A91E', '#4E9F5E', '#7B5CC8', '#EE8E33', '#E0679A'];
  const MAX_LINES = 7, CAP = 6, TRAIN_CAP = 6, SPEED = 72, WEEK = 50, OVERCROWD = 22;
  const INK = '#231F2A', PAPER = '#FBF6EA';

  /** Draws station shape s (0 circle, 1 triangle, 2 square, 3 diamond, 4 star) around (x, y) with radius r. */
  function shapePath(g, s, x, y, r) {
    g.beginPath();
    if (s === 0) g.arc(x, y, r, 0, Math.PI * 2);
    else if (s === 1) { g.moveTo(x, y - r * 1.15); g.lineTo(x + r * 1.1, y + r * 0.8); g.lineTo(x - r * 1.1, y + r * 0.8); }
    else if (s === 2) g.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
    else if (s === 3) { g.moveTo(x, y - r * 1.2); g.lineTo(x + r * 1.1, y); g.lineTo(x, y + r * 1.2); g.lineTo(x - r * 1.1, y); }
    else for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.5 : r * 1.2; g.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); }
    g.closePath();
  }

  App.register({
    id: 'transit', name: T('Transit', 'Spitsuur'), cat: 'logic',
    by: 'IAMichan', added: '2026-12-07',
    desc: T('Draw metro lines and get every passenger home on time.', 'Teken metrolijnen en breng elke reiziger op tijd thuis.'),
    tags: 'metro trein lijnen netwerk stad reizigers subway train lines network city passengers strategy',
    daily: true,
    score: { unit: 'points', better: 'max' },
    icon: '<circle cx="5.5" cy="6" r="2.5"/><path d="M8 6h5.5l4 6"/><rect x="15" y="12" width="5" height="5" rx=".5"/><path d="M17.5 17v1.5L9 19"/><path d="M8.5 21.5L5 15.5h7z"/>',
    bestLabel: (rec) => { const v = rec.get('best:score', null); return v ? T('Best ', 'Record ') + v : null; },
    help: T(`<p>Passengers appear at the stations. The shape above their head is where they want to go: <b>any</b> station with that shape will do.</p>
      <ul><li><b>Draw a line</b>: drag from one station across other stations. A train starts running on it right away.</li>
      <li><b>Extend a line</b>: drag the round handle at the end of a line to another station.</li>
      <li><b>Remove a line</b>: tap its coloured button under the map.</li></ul>
      <p>Passengers change trains by themselves where lines meet. When too many people wait at a station, a red ring fills up. If it fills completely, the game is over.</p>
      <p>Every week (50 seconds) you get a new line or an extra train. New stations keep appearing, so keep improving your network.</p>`,
    `<p>Op de stations verschijnen reizigers. De vorm boven hun hoofd is waar ze heen willen: <b>elk</b> station met die vorm is goed.</p>
      <ul><li><b>Lijn tekenen</b>: sleep vanaf een station over andere stations. Er gaat meteen een trein rijden.</li>
      <li><b>Lijn verlengen</b>: sleep het rondje aan het eind van een lijn naar een ander station.</li>
      <li><b>Lijn weghalen</b>: tik op het gekleurde knopje onder de kaart.</li></ul>
      <p>Reizigers stappen zelf over waar lijnen elkaar raken. Wachten er te veel mensen op een station, dan loopt er een rode ring vol. Is die helemaal vol, dan is het spel voorbij.</p>
      <p>Elke week (50 seconden) krijg je een nieuwe lijn of een extra trein. Er komen steeds meer stations bij, dus blijf je netwerk verbeteren.</p>`),
    achievements: [
      { id: 'd100', name: T('Commuter', 'Forens'), desc: T('Deliver 100 passengers.', 'Breng 100 reizigers weg.'), icon: 'flag', test: (e) => e.score >= 100 },
      { id: 'd300', name: T('Rush hour', 'Spitsuur'), desc: T('Deliver 300 passengers.', 'Breng 300 reizigers weg.'), icon: 'star', test: (e) => e.score >= 300 },
      { id: 'd600', name: T('Transport minister', 'Minister van Verkeer'), desc: T('Deliver 600 passengers.', 'Breng 600 reizigers weg.'), icon: 'crown', test: (e) => e.score >= 600 },
      { id: 'week8', name: T('Long haul', 'Lange adem'), desc: T('Keep your city running until week 8.', 'Houd je stad draaiende tot week 8.'), icon: 'clock', test: (e) => e.data && e.data.week >= 8 },
    ],
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const best = ctx.best('score') || 0;
      const bar = ctx.bar([{ key: 's', label: T('Delivered', 'Vervoerd'), value: 0, hl: true }, { key: 'w', label: T('Week', 'Week'), value: 1 }, { key: 'b', label: T('Best', 'Record'), value: best || '–' }]);
      root.appendChild(bar);
      const { wrap, cv, g, pt } = ctx.canvas(W, H);
      wrap.classList.add('tr-wrap');
      const legend = h('div', { class: 'tr-legend' });
      root.append(legend, h('div', { class: 'tr-hint' }, T('Drag from station to station to draw a line. Drag the round end of a line to extend it.', 'Sleep van station naar station om een lijn te tekenen. Sleep het rondje aan het eind om een lijn te verlengen.')));

      let stations = [], lines = [], nextId = 1, state = 'ready', time = 0, delivered = 0, week = 1, slots = 3, spare = 3;
      let stationT = 0, paxT = 0, weekT = 0, dist = {}, draw = null, failed = null, overT = 0;
      const river = [[-10, 150 + ctx.rand(60)], [120, 210 + ctx.rand(50)], [230, 300 + ctx.rand(50)], [W + 10, 360 + ctx.rand(60)]];

      // ---------- stations and passengers ----------
      function addStation(s) {
        for (let tries = 0; tries < 80; tries++) {
          const x = 34 + ctx.rand(W - 68), y = 40 + ctx.rand(H - 80);
          if (stations.some((o) => Math.hypot(o.x - x, o.y - y) < 62 - tries * 0.2)) continue;
          const st = { id: nextId++, x, y, s, q: [], crowd: 0, born: time };
          stations.push(st);
          return st;
        }
        return null;
      }
      const shapes = () => [...new Set(stations.map((s) => s.s))];
      function newStationShape() {
        const have = shapes();
        if (stations.length >= 7 && !have.includes(3) && ctx.rng.next() < 0.35) return 3;
        if (stations.length >= 11 && !have.includes(4) && ctx.rng.next() < 0.35) return 4;
        const r = ctx.rng.next();
        return r < 0.5 ? 0 : r < 0.8 ? 1 : 2;
      }
      function addPassenger() {
        const st = ctx.pick(stations), opts = shapes().filter((s) => s !== st.s);
        if (opts.length) st.q.push(ctx.pick(opts));
      }
      [0, 1, 2].forEach((s) => addStation(s));

      // ---------- network ----------
      const byId = (id) => stations.find((s) => s.id === id);
      function recompute() {
        const adj = new Map(stations.map((s) => [s.id, []]));
        for (const L of lines) for (let i = 1; i < L.st.length; i++) { adj.get(L.st[i - 1]).push(L.st[i]); adj.get(L.st[i]).push(L.st[i - 1]); }
        dist = {};
        for (const s of shapes()) {
          const d = new Map(), queue = [];
          for (const st of stations) if (st.s === s) { d.set(st.id, 0); queue.push(st.id); }
          while (queue.length) { const a = queue.shift(); for (const b of adj.get(a)) if (!d.has(b)) { d.set(b, d.get(a) + 1); queue.push(b); } }
          dist[s] = d;
        }
      }
      const hops = (shape, id) => { const d = dist[shape]; return d && d.has(id) ? d.get(id) : Infinity; };
      function newTrain() { return { at: 0, to: 1, t: 0, dir: 1, wait: 0.4, pax: [] }; }
      function busiest() {
        let bestL = null, n = -1;
        for (const L of lines) { const w = L.st.reduce((a, id) => a + byId(id).q.length, 0) / L.trains.length; if (w > n) { n = w; bestL = L; } }
        return bestL;
      }
      function removeLine(L) {
        for (const tr of L.trains) { const st = byId(L.st[tr.t > 0.5 ? tr.to : tr.at]); st.q.push(...tr.pax); spare++; }
        lines = lines.filter((x) => x !== L);
        recompute(); renderLegend(); ctx.sfx.soft();
      }

      // ---------- trains ----------
      function arrive(L, tr) {
        const st = byId(L.st[tr.at]);
        if (tr.at + tr.dir < 0 || tr.at + tr.dir >= L.st.length) tr.dir = -tr.dir;
        const next = L.st[tr.at + tr.dir];
        let moved = 0, got = 0;
        // off: arrived, or this train no longer brings them closer
        const stay = [];
        for (const p of tr.pax) {
          if (p === st.s) { delivered++; got++; moved++; continue; }
          if (hops(p, next) >= hops(p, st.id) && hops(p, st.id) !== Infinity) { st.q.push(p); moved++; continue; }
          stay.push(p);
        }
        if (got) ctx.tone(620 + Math.min(got, 6) * 60, 0.05, 'sine', 0.035);
        tr.pax = stay;
        // on: when the next stop is closer to where they want to go
        st.q = st.q.filter((p) => {
          if (tr.pax.length >= TRAIN_CAP || hops(p, next) >= hops(p, st.id)) return true;
          tr.pax.push(p); moved++;
          return false;
        });
        tr.to = tr.at + tr.dir; tr.t = 0;
        tr.wait = 0.3 + moved * 0.1;
        bar.set('s', delivered);
        if (delivered > best && best) bar.set('b', delivered);
      }
      function moveTrain(L, tr, dt) {
        if (L.st.length < 2) return;
        const n = L.st.length;
        if (tr.at < 0 || tr.at >= n || tr.to < 0 || tr.to >= n) { tr.at = Math.max(0, Math.min(tr.at, n - 1)); tr.dir = tr.at === 0 ? 1 : -1; tr.to = tr.at + tr.dir; tr.t = 0; }
        if (tr.wait > 0) { tr.wait -= dt; return; }
        const a = byId(L.st[tr.at]), b = byId(L.st[tr.to]);
        const len = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
        tr.t += (SPEED * dt) / len;
        if (tr.t >= 1) { tr.at = tr.to; tr.t = 0; arrive(L, tr); }
      }

      // ---------- legend ----------
      const X = '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>';
      function renderLegend() {
        const used = new Set(lines.map((L) => L.col));
        const chips = COLORS.map((col, i) => {
          const L = lines.find((x) => x.col === i);
          if (L) return h('button', { class: 'tr-chip', style: { '--c': col }, html: X, 'aria-label': T('Remove line', 'Lijn weghalen'), onclick: () => removeLine(L) });
          const free = i < slots && !used.has(i);
          return h('span', { class: 'tr-chip ' + (free ? 'free' : 'locked'), style: { '--c': col } });
        });
        legend.replaceChildren(...chips, h('span', { class: 'tr-trains' }, T('Spare trains: ', 'Treinen over: '), h('b', null, String(spare))));
      }
      renderLegend();

      // ---------- drawing lines ----------
      const stationAt = (p, r) => stations.find((s) => Math.hypot(s.x - p.x, s.y - p.y) < (r || 22));
      function handles() {
        const out = [];
        for (const L of lines) {
          if (L.st.length < 2) continue;
          for (const end of ['head', 'tail']) {
            const a = byId(end === 'head' ? L.st[0] : L.st[L.st.length - 1]), b = byId(end === 'head' ? L.st[1] : L.st[L.st.length - 2]);
            const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
            out.push({ L, end, x: a.x + ((a.x - b.x) / d) * 20, y: a.y + ((a.y - b.y) / d) * 20 });
          }
        }
        return out;
      }
      const freeColour = () => { const used = new Set(lines.map((L) => L.col)); for (let i = 0; i < slots; i++) if (!used.has(i)) return i; return -1; };

      ctx.on(cv, 'pointerdown', (e) => {
        e.preventDefault();
        if (state === 'ready' || state === 'paused') { start(); return; }
        if (state !== 'play') return;
        const p = pt(e);
        const hd = handles().find((k) => Math.hypot(k.x - p.x, k.y - p.y) < 16);
        if (hd) { draw = { L: hd.L, end: hd.end, added: [], p, isNew: false }; cv.setPointerCapture(e.pointerId); return; }
        const st = stationAt(p);
        if (!st) return;
        const col = freeColour();
        if (col < 0) { ctx.toast(T('All lines are in use. Remove one, or wait for a new week.', 'Alle lijnen zijn in gebruik. Haal er een weg of wacht op een nieuwe week.')); ctx.sfx.soft(); return; }
        const L = { col, st: [st.id], trains: [] };
        draw = { L, end: 'tail', added: [st.id], p, isNew: true };
        cv.setPointerCapture(e.pointerId);
        ctx.sfx.tap();
      });
      ctx.on(cv, 'pointermove', (e) => {
        if (!draw) return;
        const p = pt(e);
        draw.p = p;
        const st = stationAt(p, 18);
        if (!st) return;
        const L = draw.L, list = L.st;
        const endId = draw.end === 'tail' ? list[list.length - 1] : list[0];
        if (st.id === endId) return;
        const prevId = draw.end === 'tail' ? list[list.length - 2] : list[1];
        if (st.id === prevId && draw.added.includes(endId) && list.length > 1) {
          // back over the last station: take it off again
          if (draw.end === 'tail') list.pop(); else { list.shift(); L.trains.forEach((tr) => { tr.at--; tr.to--; }); }
          draw.added = draw.added.filter((id) => id !== endId);
          if (!draw.isNew) recompute();
          return;
        }
        if (list.includes(st.id)) return;
        if (draw.end === 'tail') list.push(st.id);
        else { list.unshift(st.id); L.trains.forEach((tr) => { tr.at++; tr.to++; }); }
        draw.added.push(st.id);
        ctx.tone(500 + list.length * 40, 0.04, 'sine', 0.035);
        if (!draw.isNew) recompute();
      });
      const endDraw = () => {
        if (!draw) return;
        const { L, isNew } = draw;
        draw = null;
        if (isNew) {
          if (L.st.length < 2) return;
          lines.push(L);
          if (spare > 0) { spare--; L.trains.push(newTrain()); }
          else ctx.toast(T('No spare train: this line waits for the next one.', 'Geen trein over: deze lijn wacht op de volgende.'));
        }
        recompute(); renderLegend();
      };
      ctx.on(cv, 'pointerup', endDraw);
      ctx.on(cv, 'pointercancel', endDraw);

      // ---------- game flow ----------
      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); };
      showOverlay(T('Tap to start', 'Tik om te starten'), T('Connect the shapes with lines. Passengers go to any station with their shape.', 'Verbind de vormen met lijnen. Reizigers gaan naar elk station met hun vorm.'));
      ctx.on(ov, 'pointerdown', (e) => { e.stopPropagation(); start(); });
      function start() { if (state === 'ready' || state === 'paused') { state = 'play'; ov.remove(); ctx.sfx.tap(); } }
      ctx.on(document, 'visibilitychange', () => { if (document.hidden && state === 'play') { state = 'paused'; draw = null; showOverlay(T('Paused', 'Pauze'), T('Tap to continue', 'Tik om verder te gaan')); } });

      function newWeek() {
        week++; bar.set('w', week);
        if (week % 2 === 0 && slots < MAX_LINES) { slots++; ctx.toast(T('New week: you get a new line', 'Nieuwe week: je krijgt een nieuwe lijn')); }
        else {
          const L = busiest();
          if (L) { L.trains.push(Object.assign(newTrain(), { at: L.st.length - 1, to: L.st.length - 2, dir: -1 })); ctx.toast(T('New week: an extra train on the busiest line', 'Nieuwe week: een extra trein op de drukste lijn')); }
          else { spare++; ctx.toast(T('New week: an extra train', 'Nieuwe week: een extra trein')); }
        }
        ctx.sfx.good();
        renderLegend();
      }
      function gameOver(st) {
        state = 'over'; failed = st;
        ctx.sfx.lose(); ctx.vibrate([30, 50, 30]);
        ctx.setBest('score', delivered, 'max');
        ctx.timeout(() => ctx.finish({
          win: delivered >= 100, score: delivered,
          data: { week, stations: stations.length, lines: lines.length },
          title: delivered > best && best ? T('New best', 'Nieuw record') : T('Station overcrowded', 'Station overvol'),
          text: T('Your network carried ' + delivered + ' passengers in ' + week + (week === 1 ? ' week.' : ' weeks.'), 'Je netwerk vervoerde ' + delivered + ' reizigers in ' + week + (week === 1 ? ' week.' : ' weken.')),
          stats: [[T('Delivered', 'Vervoerd'), delivered], [T('Weeks', 'Weken'), week], [T('Stations', 'Stations'), stations.length]],
        }), 1600);
      }

      ctx.loop((dt) => {
        if (state === 'play') {
          time += dt;
          stationT += dt; paxT += dt; weekT += dt;
          if (stationT >= Math.max(7, 13 - week)) { stationT = 0; if (stations.length < 22) { addStation(newStationShape()); recompute(); } }
          const every = Math.max(0.55, 2.6 - time * 0.006) * (5 / Math.max(5, stations.length)) * 1.4;
          if (paxT >= every) { paxT = 0; addPassenger(); }
          if (weekT >= WEEK) { weekT = 0; newWeek(); }
          for (const L of lines) for (const tr of L.trains) moveTrain(L, tr, dt);
          for (const st of stations) {
            if (st.q.length > CAP) st.crowd += dt / OVERCROWD;
            else st.crowd = Math.max(0, st.crowd - (dt / OVERCROWD) * 1.5);
            if (st.crowd >= 1) { gameOver(st); break; }
          }
        }
        overT += dt;
        render();
      });

      // ---------- render ----------
      function segOffsets() {
        const m = new Map();
        lines.concat(draw && draw.isNew ? [draw.L] : []).forEach((L) => { for (let i = 1; i < L.st.length; i++) { const k = Math.min(L.st[i - 1], L.st[i]) + '-' + Math.max(L.st[i - 1], L.st[i]); if (!m.has(k)) m.set(k, []); m.get(k).push(L.col); } });
        return (a, b, col) => {
          const list = m.get(Math.min(a.id, b.id) + '-' + Math.max(a.id, b.id)) || [col];
          const k = list.indexOf(col), off = (k - (list.length - 1) / 2) * 7;
          let nx = -(b.y - a.y), ny = b.x - a.x; const d = Math.hypot(nx, ny) || 1;
          if (a.id > b.id) { nx = -nx; ny = -ny; }
          return [(nx / d) * off, (ny / d) * off];
        };
      }
      function render() {
        g.fillStyle = '#F4EAD5'; g.fillRect(0, 0, W, H);
        g.strokeStyle = 'rgba(35,31,42,.05)'; g.lineWidth = 1;
        g.beginPath(); for (let x = 30; x < W; x += 30) { g.moveTo(x, 0); g.lineTo(x, H); } for (let y = 30; y < H; y += 30) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke();
        // the river
        g.lineCap = 'round'; g.lineJoin = 'round';
        g.strokeStyle = '#BFDCE6'; g.lineWidth = 26;
        g.beginPath(); g.moveTo(river[0][0], river[0][1]);
        g.bezierCurveTo(river[1][0], river[1][1], river[2][0], river[2][1], river[3][0], river[3][1]); g.stroke();
        const off = segOffsets();
        const all = lines.concat(draw && draw.isNew && draw.L.st.length > 1 ? [draw.L] : []);
        // lines: ink first, then colour
        for (const pass of [0, 1]) for (const L of all) {
          g.strokeStyle = pass ? COLORS[L.col] : INK; g.lineWidth = pass ? 6 : 10;
          for (let i = 1; i < L.st.length; i++) {
            const a = byId(L.st[i - 1]), b = byId(L.st[i]), [ox, oy] = off(a, b, L.col);
            g.beginPath(); g.moveTo(a.x + ox, a.y + oy); g.lineTo(b.x + ox, b.y + oy); g.stroke();
          }
        }
        // the line being drawn, up to the finger
        if (draw) {
          const list = draw.L.st, endSt = byId(draw.end === 'tail' ? list[list.length - 1] : list[0]);
          g.strokeStyle = COLORS[draw.L.col]; g.lineWidth = 6; g.setLineDash([8, 8]);
          g.beginPath(); g.moveTo(endSt.x, endSt.y); g.lineTo(draw.p.x, draw.p.y); g.stroke(); g.setLineDash([]);
        }
        // handles
        for (const k of handles()) {
          const a = byId(k.end === 'head' ? k.L.st[0] : k.L.st[k.L.st.length - 1]);
          g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(k.x, k.y); g.stroke();
          g.strokeStyle = COLORS[k.L.col]; g.lineWidth = 5; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(k.x, k.y); g.stroke();
          g.fillStyle = COLORS[k.L.col]; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(k.x, k.y, 6.5, 0, Math.PI * 2); g.fill(); g.stroke();
        }
        // stations, crowd rings and waiting passengers
        for (const st of stations) {
          const age = time - st.born, sc = Math.min(1, age * 4);
          if (st.crowd > 0) {
            g.strokeStyle = 'rgba(214,69,61,.25)'; g.lineWidth = 6; g.beginPath(); g.arc(st.x, st.y, 21, 0, Math.PI * 2); g.stroke();
            g.strokeStyle = '#D6453D'; g.beginPath(); g.arc(st.x, st.y, 21, -Math.PI / 2, -Math.PI / 2 + st.crowd * Math.PI * 2); g.stroke();
          }
          const r = 11 * (sc < 1 ? 0.4 + sc * 0.6 : 1) * (failed === st ? 1 + Math.abs(Math.sin(overT * 8)) * 0.3 : 1);
          shapePath(g, st.s, st.x, st.y, r);
          g.fillStyle = failed === st ? '#F6B3AE' : PAPER; g.fill(); g.strokeStyle = INK; g.lineWidth = 3.2; g.stroke();
          g.fillStyle = st.q.length > CAP ? '#D6453D' : INK;
          st.q.slice(0, 12).forEach((p, i) => { shapePath(g, p, st.x + 18 + (i % 6) * 8.5, st.y - 6 + Math.floor(i / 6) * 9, 3); g.fill(); });
          if (st.q.length > 12) { g.font = '700 10px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText('+' + (st.q.length - 12), st.x + 18, st.y + 21); }
        }
        // trains
        for (const L of lines) for (const tr of L.trains) {
          if (L.st.length < 2 || tr.at < 0 || tr.at >= L.st.length || tr.to < 0 || tr.to >= L.st.length) continue;
          const a = byId(L.st[tr.at]), b = byId(L.st[tr.to]), [ox, oy] = off(a, b, L.col);
          const x = a.x + (b.x - a.x) * tr.t + ox, y = a.y + (b.y - a.y) * tr.t + oy;
          g.save(); g.translate(x, y); g.rotate(Math.atan2(b.y - a.y, b.x - a.x));
          g.fillStyle = COLORS[L.col]; g.strokeStyle = INK; g.lineWidth = 2;
          g.beginPath(); g.roundRect(-14, -8, 28, 16, 4); g.fill(); g.stroke();
          g.fillStyle = PAPER;
          tr.pax.forEach((p, i) => { shapePath(g, p, -8.5 + (i % 3) * 8.5, i < 3 ? -3.4 : 3.4, 2.4); g.fill(); });
          g.restore();
        }
        // week clock
        if (state !== 'ready') {
          const cx = W - 22, cy = 22;
          g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 13, 0, Math.PI * 2); g.fill(); g.stroke();
          g.fillStyle = 'rgba(58,120,201,.55)'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 11, -Math.PI / 2, -Math.PI / 2 + (weekT / WEEK) * Math.PI * 2); g.closePath(); g.fill();
        }
      }
      recompute();
      render();
    },
  });
})();
