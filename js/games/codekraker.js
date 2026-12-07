(function () {
  const COLS = ['var(--p-red)', 'var(--p-yellow)', 'var(--p-green)', 'var(--p-blue)', 'var(--p-purple)', 'var(--p-pink)', 'var(--p-orange)', 'var(--p-teal)'];
  const css = `
  .ck { --ck-sh: var(--ill-shadow); --ck-grain: repeating-linear-gradient(92deg, transparent 0 9px, rgba(110, 62, 20, .09) 9px 11px, transparent 11px 23px, rgba(255, 240, 210, .12) 23px 25px);
    display: flex; flex-direction: column; gap: 4px; width: min(100%, 400px); padding: 10px; box-sizing: border-box; border: 2px solid var(--ill-ink); border-radius: 14px;
    background: var(--ck-grain), var(--p-wood); box-shadow: inset 0 -4px 0 var(--p-wood-d), 0 4px 0 var(--ck-sh); }
  [data-theme="dark"] .ck, [data-theme="dark"] .ck-palette { --ck-sh: rgba(0, 0, 0, .55); }
  .ck-row { display: grid; grid-template-columns: 22px 1fr 44px; align-items: center; gap: 10px; padding: 5px 10px; border-radius: 9px; border: 2px solid transparent; transition: opacity .2s; }
  .ck-row.cur { border-color: var(--ill-ink); background: color-mix(in srgb, var(--p-cream) 55%, var(--p-wood)); box-shadow: 0 2px 0 var(--p-wood-d); }
  .ck-row .no { font-size: 12px; color: color-mix(in srgb, var(--ill-ink) 70%, var(--p-wood-d)); font-weight: 750; text-align: right; font-variant-numeric: tabular-nums; }
  .ck-pegs { display: flex; gap: 8px; }
  .ck-peg { position: relative; width: 32px; height: 32px; border-radius: 50%; border: 0; padding: 0; cursor: default; background: color-mix(in srgb, var(--ill-ink) 55%, var(--p-wood-d)); box-shadow: inset 0 3px 0 rgba(0, 0, 0, .35), 0 1px 0 rgba(255, 240, 210, .35); transform: scale(.62); transition: transform .12s; }
  .ck-row.cur .ck-peg { cursor: pointer; }
  .ck-peg.f { transform: none; box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 -4px 0 rgba(0, 0, 0, .22), 0 3px 0 var(--ill-ink); animation: pop .2s var(--ease); }
  .ck-peg.f::after, .ck-palette button::after { content: ""; position: absolute; left: 22%; top: 16%; width: 30%; height: 20%; border-radius: 50%; background: rgba(255, 255, 255, .6); transform: rotate(-30deg); }
  .ck-fb { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; padding: 4px; border-radius: 7px; background: color-mix(in srgb, var(--ill-ink) 14%, var(--p-wood)); }
  .ck-fb i { width: 9px; height: 9px; border-radius: 50%; background: color-mix(in srgb, var(--ill-ink) 50%, var(--p-wood-d)); box-shadow: inset 0 1.5px 0 rgba(0, 0, 0, .35); }
  .ck-fb i.b { background: var(--ill-ink); box-shadow: 0 0 0 1px var(--ill-ink), inset 1.5px 1.5px 0 rgba(255, 255, 255, .25); animation: pop .2s var(--ease); }
  .ck-fb i.w { background: var(--p-paper); box-shadow: 0 0 0 1.5px var(--ill-ink); animation: pop .2s var(--ease); }
  .ck-palette { --ck-sh: var(--ill-shadow); display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; padding: 10px 14px 12px; border: 2px solid var(--ill-ink); border-radius: 30px; background: var(--p-felt); box-shadow: inset 0 3px 0 var(--p-felt-d), 0 4px 0 var(--ck-sh); }
  .ck-palette button { position: relative; width: 40px; height: 40px; border-radius: 50%; border: 0; cursor: pointer; box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 -4px 0 rgba(0, 0, 0, .22), 0 3px 0 var(--ill-ink); transition: transform .1s, box-shadow .1s; }
  .ck-palette button:hover { transform: translateY(-2px); box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 -4px 0 rgba(0, 0, 0, .22), 0 5px 0 var(--ill-ink); }
  .ck-palette button:active { transform: translateY(2px); box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 -4px 0 rgba(0, 0, 0, .22), 0 1px 0 var(--ill-ink); }
  .ck-secret { display: flex; justify-content: center; margin: 4px 0 2px; padding: 8px 12px; border-radius: 9px; border: 2px solid var(--ill-ink); background: var(--p-navy); box-shadow: inset 0 3px 0 rgba(0, 0, 0, .3); }
  .ck-secret .ck-peg:not(.f) { transform: none; background: var(--p-navy); box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--p-cream) 45%, var(--p-navy)); display: grid; place-items: center; color: color-mix(in srgb, var(--p-cream) 70%, var(--p-navy)); font-weight: 750; font-size: 15px; }
  .ck-secret .ck-peg:not(.f)::before { content: "?"; }
  .ck-secret.open { background: color-mix(in srgb, var(--p-cream) 55%, var(--p-wood)); box-shadow: none; }
  `;
  App.register({
    id: 'codekraker', name: 'Codekraker', cat: 'Logica',
    desc: 'Kraak de geheime kleurencode in zo min mogelijk pogingen.',
    tags: 'mastermind',
    daily: true,
    score: { unit: 'moves', better: 'min' },
    icon: '<circle cx="6" cy="12" r="2.5"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><circle cx="18" cy="12" r="2.5"/><path d="M4 6h16M4 18h16"/>',
    bestLabel: (s) => { const v = s.get('best:4', null); return v != null ? v + ' pogingen' : null; },
    help: `<p>De computer kiest een geheime code van gekleurde pinnen. Raad de code.</p><ul>
      <li>Een <b>dichte</b> stip: goede kleur op de goede plek.</li><li>Een <b>open</b> stip: goede kleur op de verkeerde plek.</li>
      <li>Kleuren kunnen vaker voorkomen. Je hebt 10 pogingen.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const len = ctx.option('len', 4), nc = len === 4 ? 6 : 8, tries = 10;
      const secret = ctx.range(len).map(() => ctx.rand(nc));
      const rows = []; let cur = Array(len).fill(-1), over = false;
      const seg = ctx.optionSeg('len', [[4, '4 pinnen · 6 kleuren'], [5, '5 pinnen · 8 kleuren']], 4);
      const list = h('div', { class: 'ck' });
      const palette = h('div', { class: 'ck-palette' }, COLS.slice(0, nc).map((c, i) => h('button', { style: { background: c }, 'aria-label': 'kleur ' + (i + 1), onclick: () => add(i) })));
      const submit = h('button', { class: 'btn primary', onclick: guess }, 'Controleer');
      function score(g) {
        let b = 0, w = 0; const s = Array(nc).fill(0), q = Array(nc).fill(0);
        g.forEach((v, i) => { if (v === secret[i]) b++; else { s[secret[i]]++; q[v]++; } });
        for (let k = 0; k < nc; k++) w += Math.min(s[k], q[k]);
        return { b, w };
      }
      function add(c) { if (over) return; const i = cur.indexOf(-1); if (i < 0) return; cur[i] = c; ctx.sfx.tap(); render(); }
      function guess() {
        if (over || cur.includes(-1)) { ctx.toast('Vul eerst alle pinnen'); return; }
        const sc = score(cur); rows.push({ g: cur, ...sc }); cur = Array(len).fill(-1);
        if (sc.b === len) { over = true; const nb = ctx.setBest(len, rows.length, 'min'); render(); ctx.finish({ win: true, score: rows.length, title: 'Code gekraakt', stats: [['Pogingen', rows.length, nb]] }); return; }
        ctx.sfx.soft();
        if (rows.length >= tries) { over = true; render(); ctx.finish({ win: false, score: tries + 1, title: 'Niet gekraakt', text: 'De code staat hieronder het spelbord.' }); return; }
        render();
      }
      function pegs(g, editable) {
        return h('div', { class: 'ck-pegs' }, g.map((v, i) => h('button', { class: 'ck-peg' + (v >= 0 ? ' f' : ''), style: v >= 0 ? { background: COLS[v] } : null, onclick: editable ? () => { cur[i] = -1; render(); } : null })));
      }
      function render() {
        list.replaceChildren();
        for (let r = 0; r < tries; r++) {
          const row = rows[r], isCur = !over && r === rows.length;
          const g = row ? row.g : isCur ? cur : Array(len).fill(-1);
          const fb = h('div', { class: 'ck-fb', style: { gridTemplateColumns: len === 4 ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)' } }, ctx.range(len).map((k) => h('i', { class: row ? (k < row.b ? 'b' : k < row.b + row.w ? 'w' : '') : '' })));
          list.appendChild(h('div', { class: 'ck-row' + (isCur ? ' cur' : ''), style: { opacity: row || isCur ? 1 : 0.45 } }, h('span', { class: 'no' }, r + 1), pegs(g, isCur), fb));
        }
        list.appendChild(h('div', { class: 'ck-secret' + (over ? ' open' : ''), 'aria-label': over ? 'Geheime code' : 'Verborgen code' }, pegs(over ? secret : Array(len).fill(-1))));
        submit.disabled = over;
      }
      root.append(h('div', { class: 'g-row' }, seg), list, palette, submit);
      render();
    },
  });
})();
