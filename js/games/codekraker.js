(function () {
  const COLS = ['#E0383E', '#F59E0B', '#18945A', '#2B59FF', '#8B5CF6', '#EC4899', '#0891B2', '#78716C'];
  const css = `
  .ck { display: flex; flex-direction: column; gap: 6px; width: min(100%, 400px); }
  .ck-row { display: grid; grid-template-columns: 22px 1fr 44px; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 12px; border: 1px solid transparent; }
  .ck-row.cur { border-color: var(--line); background: var(--surface); box-shadow: var(--shadow-sm); }
  .ck-row .no { font-size: 11px; color: var(--muted); font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; }
  .ck-pegs { display: flex; gap: 8px; }
  .ck-peg { width: 34px; height: 34px; border-radius: 50%; background: var(--surface-2); box-shadow: inset 0 0 0 1px var(--line); border: 0; padding: 0; cursor: pointer; }
  .ck-peg.f { box-shadow: inset 0 -3px 0 rgba(0,0,0,.15); animation: pop .2s var(--ease); }
  .ck-fb { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; }
  .ck-fb i { width: 10px; height: 10px; border-radius: 50%; background: var(--surface-3); }
  .ck-fb i.b { background: var(--ink); }
  .ck-fb i.w { background: var(--surface); box-shadow: inset 0 0 0 2px var(--ink); }
  .ck-palette { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
  .ck-palette button { width: 42px; height: 42px; border-radius: 50%; border: 0; cursor: pointer; box-shadow: inset 0 -3px 0 rgba(0,0,0,.15); transition: transform .1s; }
  .ck-palette button:active { transform: scale(.9); }
  .ck-secret { display: flex; gap: 8px; justify-content: center; padding: 10px; border-radius: 12px; background: var(--surface-2); }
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
          const fb = h('div', { class: 'ck-fb' }, ctx.range(len).map((k) => h('i', { class: row ? (k < row.b ? 'b' : k < row.b + row.w ? 'w' : '') : '' })));
          list.appendChild(h('div', { class: 'ck-row' + (isCur ? ' cur' : ''), style: { opacity: row || isCur ? 1 : 0.45 } }, h('span', { class: 'no' }, r + 1), pegs(g, isCur), fb));
        }
        if (over) list.appendChild(h('div', { class: 'ck-secret' }, pegs(secret)));
        submit.disabled = over;
      }
      root.append(h('div', { class: 'g-row' }, seg), list, palette, submit);
      render();
    },
  });
})();
