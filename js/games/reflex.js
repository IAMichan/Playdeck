(function () {
  const css = `
  .rf { --rf-sh: var(--ill-shadow); --lamp: var(--p-yellow); width: min(100%, 520px); aspect-ratio: 4 / 5; max-height: 62vh; box-sizing: border-box; border-radius: 26px; border: 2px solid var(--ill-ink); background: var(--p-navy); color: var(--p-paper);
    box-shadow: 0 6px 0 var(--rf-sh), inset 0 -8px 0 rgba(0, 0, 0, .2); display: grid; place-items: center; text-align: center; cursor: pointer; user-select: none; -webkit-user-select: none; touch-action: none; transition: background .12s, transform .06s, box-shadow .06s; padding: 20px; outline-offset: 4px; }
  [data-theme="dark"] .rf { --rf-sh: rgba(0, 0, 0, .6); border-color: #000; }
  .rf:active { transform: translateY(3px); box-shadow: 0 3px 0 var(--rf-sh), inset 0 -6px 0 rgba(0, 0, 0, .2); }
  .rf-lamp { position: relative; width: min(46vw, 180px); max-height: 26vh; aspect-ratio: 1; margin: 0 auto 18px; border-radius: 50%; background: var(--lamp); border: 2px solid var(--ill-ink);
    box-shadow: 0 7px 0 var(--ill-ink), inset 0 -10px 0 rgba(0, 0, 0, .18); display: grid; place-items: center; color: var(--ill-ink); }
  .rf-lamp::before { content: ""; position: absolute; left: 20%; top: 16%; width: 26%; height: 12%; border-radius: 99px; background: rgba(255, 255, 255, .55); transform: rotate(-28deg); }
  .rf-lamp svg { width: 40%; height: 40%; stroke: currentColor; fill: none; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  .rf h3 { margin: 0; font-size: clamp(26px, 8vw, 40px); letter-spacing: -.03em; font-weight: 800; font-variant-numeric: tabular-nums; }
  .rf p { margin: 8px 0 0; font-size: 15px; color: rgba(251, 246, 234, .72); }
  .rf.wait { --lamp: #8E2B26; }
  .rf.wait .rf-lamp { box-shadow: 0 7px 0 var(--ill-ink), inset 0 -10px 0 rgba(0, 0, 0, .25), inset 0 0 0 10px rgba(0, 0, 0, .12); }
  .rf.wait h3 { color: var(--p-paper); }
  .rf.go { --lamp: #7FE08F; background: var(--p-green); transition: none; }
  .rf.go .rf-lamp { box-shadow: 0 7px 0 var(--ill-ink), inset 0 -10px 0 rgba(0, 0, 0, .12), 0 0 0 10px rgba(255, 255, 255, .25), 0 0 60px rgba(200, 255, 200, .8); animation: pop .18s; }
  .rf.go p { color: rgba(255, 255, 255, .85); }
  .rf.early { --lamp: var(--p-red); background: #5A1E22; }
  .rf.early .rf-lamp { animation: shake .35s; color: #fff; }
  .rf.early h3 { color: #FFB4AE; }
  .rf.res { --lamp: var(--p-teal); }
  .rf.res .rf-lamp { color: #fff; }
  .rf.res h3 { color: var(--p-yellow); animation: pop .3s; }
  .rf-dots { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
  .rf-dots span { min-width: 58px; height: 32px; padding: 0 8px; box-sizing: border-box; border-radius: 10px; border: 2px solid var(--ill-ink); background: var(--p-cream); color: #8a8190; box-shadow: 0 3px 0 var(--ill-ink); display: grid; place-items: center; font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .rf-dots span.done { color: var(--ill-ink); background: var(--p-paper); }
  .rf-dots span.cur { background: var(--p-yellow); color: var(--ill-ink); }
  .rf.decoy { background: var(--dc); transition: none; }
  .rf.decoy .rf-lamp { --lamp: var(--dc); box-shadow: 0 7px 0 var(--ill-ink), inset 0 -10px 0 rgba(0, 0, 0, .15), 0 0 0 8px rgba(255, 255, 255, .18); }
  .rf.decoy p { color: rgba(255, 255, 255, .85); }
  .rf-want { display: inline-block; padding: 2px 10px; border-radius: 99px; border: 2px solid var(--ill-ink); background: var(--want); color: #fff; text-shadow: 0 1px 0 rgba(0, 0, 0, .35); font-weight: 800; }
  .rf-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; width: min(78vw, 300px); margin: 0 auto 14px; }
  .rf-cell { aspect-ratio: 1; border-radius: 50%; border: 2px solid var(--ill-ink); background: #3B4458; box-shadow: 0 5px 0 var(--ill-ink), inset 0 -6px 0 rgba(0, 0, 0, .25); position: relative; }
  .rf-cell::before { content: ""; position: absolute; left: 22%; top: 16%; width: 28%; height: 13%; border-radius: 99px; background: rgba(255, 255, 255, .3); transform: rotate(-28deg); }
  .rf-cell.on { background: #7FE08F; box-shadow: 0 5px 0 var(--ill-ink), inset 0 -6px 0 rgba(0, 0, 0, .12), 0 0 0 6px rgba(127, 224, 143, .35), 0 0 30px rgba(127, 224, 143, .8); animation: pop .18s; }
  .rf-cell.bad { background: var(--p-red); }
  .rf-cell.fake { background: var(--p-orange); }
  .rf.grid { cursor: default; }
  .rf.grid.go { background: var(--p-navy); }
  .rf-opts { flex-wrap: wrap; justify-content: center; gap: 8px; }
  `;
  const ROUNDS = 5, PENALTY = 100;
  // doelkleuren voor 'Kleur kiezen' (naam, kleur)
  const HUES = [['groen', '#4E9F5E'], ['blauw', '#3A78C9'], ['paars', '#8B5FBF'], ['oranje', '#EE8E33'], ['roze', '#E0679A']];
  const DECOY = ['#EE8E33', '#3A78C9', '#8B5FBF', '#E0679A'];

  /* 50 levels: haal een doelgemiddelde. Later met afleiders, kleuren kiezen en doelen in een raster. */
  function rfLevel(n) {
    const w = Math.floor((n - 1) / 10), i = (n - 1) % 10;
    const o = { var: 'classic', rounds: 3 + Math.min(4, Math.floor(i / 2)), decoys: 0 };
    let t;
    if (w === 0) t = 600 - i * 22;
    else if (w === 1) { o.decoys = 1 + Math.floor(i / 4); t = 560 - i * 18; }
    else if (w === 2) { o.var = 'color'; o.decoys = 2 + Math.floor(i / 4); t = 640 - i * 18; }
    else if (w === 3) { o.var = 'grid'; o.decoys = i < 5 ? 0 : 1; t = 760 - i * 22; }
    else { o.var = ['classic', 'color', 'grid'][i % 3]; o.decoys = 2; o.rounds = 7; t = { classic: 400, color: 470, grid: 560 }[o.var] - i * 6; }
    o.target = Math.round(t / 10) * 10;
    const names = { classic: '', color: ' · kleur kiezen', grid: ' · doelen' };
    return {
      options: o,
      goal: 'Gemiddeld ' + o.target + ' ms of sneller in ' + o.rounds + ' rondes' + names[o.var] + (o.decoys && o.var !== 'color' ? ' · met afleiders' : ''),
      pass: (r) => r.score != null && r.score <= o.target,
      stars: [o.target, o.target - 40, o.target - 80],
    };
  }

  App.register({
    id: 'reflex', name: 'Reflex', cat: 'Arcade',
    desc: 'Wacht op groen en tik zo snel als je kunt.',
    tags: 'reactie reactietijd snelheid',
    daily: true,
    score: { unit: 'points', better: 'min' },
    icon: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
    bestLabel: (s) => { const v = s.get('best:avg', null); return v ? v + ' ms' : null; },
    help: `<p>Het vlak wordt na een willekeurige tijd groen. Tik dan zo snel mogelijk. Na ${ROUNDS} rondes zie je je gemiddelde reactietijd in milliseconden: hoe lager, hoe beter.</p>
      <ul><li>Te vroeg getikt? Dan doe je die ronde opnieuw en komt er ${PENALTY} ms bij je totaal.</li><li>Spatie of Enter werkt ook.</li></ul>
      <p><b>Varianten</b></p>
      <ul><li><b>Kleur kiezen</b>: elke ronde krijg je een doelkleur. Het vlak wisselt eerst van kleur; tik pas bij de goede.</li><li><b>Doelen</b>: negen lampjes. Tik zo snel mogelijk op het lampje dat groen wordt. Het verkeerde lampje telt als te vroeg.</li></ul>
      <p>In de <b>levels</b> moet je gemiddelde onder een doeltijd blijven. Soms licht eerst een afleider op: daar niet op tikken.</p>`,
    css,
    levels: {
      count: 50,
      get: rfLevel,
      worlds: [['Wakker worden', 1], ['Afleiding', 11], ['Kleurenkenner', 21], ['Doelzoeker', 31], ['Reflexkoning', 41]],
    },
    achievements: [
      { id: 'sub250', name: 'Bliksem', desc: 'Gemiddeld onder 250 ms in de klassieke variant.', icon: 'bolt', test: (e) => e.mode !== 'level' && e.data && e.data.var === 'classic' && e.score < 250 },
      { id: 'sub200', name: 'Supersonisch', desc: 'Gemiddeld onder 200 ms in de klassieke variant.', icon: 'flame', test: (e) => e.mode !== 'level' && e.data && e.data.var === 'classic' && e.score < 200 },
      { id: 'flits', name: 'Flits', desc: 'Reageer in één ronde binnen 180 ms.', icon: 'clock', test: (e) => e.data && e.data.fastest < 180 },
      { id: 'ijskoud', name: 'IJskoud', desc: 'Speel Kleur kiezen uit zonder één keer te vroeg te tikken.', icon: 'check', test: (e) => e.data && e.data.var === 'color' && e.data.early === 0 && e.data.rounds >= 5 },
      { id: 'scherp', name: 'Scherpschutter', desc: 'Doelen gemiddeld onder 400 ms.', icon: 'flag', test: (e) => e.data && e.data.var === 'grid' && e.data.rounds >= 5 && e.score < 400 },
      { id: 'honderd', name: 'Honderd flitsen', desc: 'Reageer in totaal 100 keer.', icon: 'chart', test: () => App.records('reflex').get('stat:taps', 0) >= 100 },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const lvl = ctx.mode === 'level';
      const opt = (k, d) => (ctx.locked && !(k in ctx.session.options) ? d : ctx.option(k, d));
      const variant = opt('var', 'classic');
      const ROUNDS_N = lvl ? opt('rounds', ROUNDS) : ROUNDS;
      const decoys = lvl ? opt('decoys', 0) : variant === 'color' ? 2 : 0;
      const target = lvl ? opt('target', 500) : 0;
      const isGrid = variant === 'grid', isColor = variant === 'color';
      const best = ctx.best(variant === 'classic' ? 'avg' : 'avg:' + variant);
      const bar = ctx.bar([{ key: 'r', label: 'Ronde', value: '1/' + ROUNDS_N }, { key: 'a', label: 'Gemiddeld', value: '–', hl: true }, lvl ? { key: 'b', label: 'Doel', value: '≤ ' + target + ' ms' } : { key: 'b', label: 'Record', value: best ? best + ' ms' : '–' }]);
      const panel = h('div', { class: 'rf' + (isGrid ? ' grid' : ''), role: 'button', tabindex: 0 });
      const dots = h('div', { class: 'rf-dots' });
      root.appendChild(bar);
      if (!lvl && (!ctx.locked || 'var' in ctx.session.options)) root.appendChild(h('div', { class: 'g-row rf-opts' }, ctx.optionSeg('var', [['classic', 'Klassiek'], ['color', 'Kleur kiezen'], ['grid', 'Doelen']], 'classic')));
      root.append(panel, dots);

      const times = [];
      let state = 'ready', goAt = 0, early = 0, waitId = null, want = null, goCell = -1, taps = 0;
      const ICON = { bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>', hand: '<path d="M12 6v8M12 18v.01"/>', tap: '<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-.5a6 6 0 0 1-4.6-2.2L4.6 16a1.5 1.5 0 0 1 2.3-2l2.1 2V11"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>' };
      let cells = [];
      const set = (cls, title, text, ic, extra) => {
        panel.className = 'rf ' + (isGrid ? 'grid ' : '') + cls;
        let top;
        if (isGrid && (cls === 'wait' || cls === 'go' || cls === 'decoy')) {
          cells = Array.from({ length: 9 }, (_, i) => h('div', { class: 'rf-cell', 'data-i': i }));
          top = h('div', { class: 'rf-grid' }, cells);
        } else top = h('div', { class: 'rf-lamp', html: ic ? `<svg viewBox="0 0 24 24">${ICON[ic]}</svg>` : '' });
        panel.replaceChildren(h('div', null, top, h('h3', null, title), text ? h('p', null, text) : null, extra || null));
      };
      const wantTag = () => (want ? h('p', null, 'Tik bij ', h('span', { class: 'rf-want', style: { '--want': want[1] } }, want[0])) : null);
      const renderDots = () => {
        dots.replaceChildren(...Array.from({ length: ROUNDS_N }, (_, i) => h('span', { class: i < times.length ? 'done' : i === times.length && state !== 'ready' ? 'cur' : '' }, i < times.length ? times[i] + ' ms' : String(i + 1))));
        bar.set('r', Math.min(times.length + 1, ROUNDS_N) + '/' + ROUNDS_N);
        if (times.length) bar.set('a', Math.round(times.reduce((a, b) => a + b, 0) / times.length) + ' ms');
      };
      const intro = isGrid ? 'Tik op het lampje dat groen wordt.' : isColor ? 'Tik pas als het vlak de gevraagde kleur krijgt.' : decoys ? 'Tik alleen bij groen, niet bij een andere kleur.' : 'Wacht tot het vlak groen wordt en tik dan meteen.';
      set('', 'Tik om te starten', intro, 'bolt');
      renderDots();

      function arm() {
        state = 'wait';
        want = isColor ? ctx.pick(HUES) : null;
        const waitText = isColor ? null : isGrid ? 'Nog niet tikken' : 'Nog niet tikken';
        const showWait = () => { set('wait' + (want ? ' tint' : ''), isColor ? 'Wacht…' : 'Wacht op groen…', waitText, null, wantTag()); if (want) panel.style.setProperty('--want', want[1]); };
        showWait();
        renderDots();
        // afleiders: korte flitsen in een andere kleur (of een oranje lampje in het raster)
        const nd = decoys ? ctx.rand(decoys + 1) + (isColor ? 1 : 0) : 0;
        let t = 0;
        const plan = [];
        for (let k = 0; k < nd; k++) { t += 700 + ctx.rng.next() * 900; plan.push(t); }
        const delay = t + 1100 + ctx.rng.next() * (decoys ? 1800 : 2900);
        plan.forEach((at, k) => {
          ctx.timeout(() => {
            if (state !== 'wait') return;
            if (isGrid) { const c = cells[ctx.rand(9)]; c.classList.add('fake'); ctx.timeout(() => c.classList.remove('fake'), 420); return; }
            const col = isColor ? ctx.pick(HUES.filter((x) => x !== want))[1] : DECOY[k % DECOY.length];
            panel.className = 'rf decoy'; panel.style.setProperty('--dc', col);
            ctx.timeout(() => { if (state === 'wait') { panel.className = 'rf wait' + (want ? ' tint' : ''); } }, isColor ? 520 : 380);
          }, at);
        });
        waitId = ctx.timeout(() => {
          state = 'go';
          if (isGrid) { goCell = ctx.rand(9); panel.className = 'rf grid go'; cells[goCell].classList.add('on'); }
          else if (isColor) { set('go', 'Tik!', null, 'tap'); panel.style.background = want[1]; }
          else set('go', 'Tik!', null, 'tap');
          requestAnimationFrame(() => (goAt = performance.now()));
          goAt = performance.now();
        }, delay);
      }

      function tooEarly(cell) {
        clearTimeout(waitId);
        early++;
        state = 'early';
        panel.style.background = '';
        ctx.sfx.bad(); ctx.vibrate([20, 30, 20]);
        set('early', cell ? 'Mis' : 'Te vroeg', '+' + PENALTY + ' ms straftijd · tik om deze ronde opnieuw te doen', 'hand');
      }

      function tap(cellIdx) {
        if (state === 'ready' || state === 'res' || state === 'early') { ctx.sfx.tap(); panel.style.background = ''; return arm(); }
        if (state === 'wait') return tooEarly(false);
        if (state === 'go') {
          if (isGrid && cellIdx !== goCell) return tooEarly(true);
          const ms = Math.max(1, Math.round(performance.now() - goAt));
          times.push(ms); taps++;
          panel.style.background = '';
          ctx.tone(ms < 250 ? 990 : ms < 350 ? 770 : 560, 0.08, 'sine', 0.06);
          if (times.length >= ROUNDS_N) return done();
          state = 'res';
          set('res', ms + ' ms', ms < 220 ? 'Bliksemsnel! Tik voor de volgende ronde.' : ms < 300 ? 'Snel. Tik voor de volgende ronde.' : 'Tik voor de volgende ronde.', 'check');
          renderDots();
        }
      }

      function done() {
        state = 'over';
        renderDots();
        const sum = times.reduce((a, b) => a + b, 0) + early * PENALTY;
        const avg = Math.round(sum / ROUNDS_N);
        const fastest = Math.min(...times);
        set('res', avg + ' ms', 'gemiddeld over ' + ROUNDS_N + ' rondes', 'check');
        bar.set('a', avg + ' ms');
        ctx.setStat('taps', ctx.stat('taps', 0) + taps);
        const data = { var: variant, fastest, early, rounds: ROUNDS_N };
        if (lvl) {
          const ok = avg <= target;
          return ctx.timeout(() => ctx.finish({
            win: ok, score: avg, data,
            title: avg + ' ms gemiddeld',
            text: ok ? 'Onder de doeltijd van ' + target + ' ms.' : 'Net te langzaam: het doel was ' + target + ' ms.',
            stats: [['Gemiddeld', avg + ' ms'], ['Snelste', fastest + ' ms'], ['Te vroeg', early]],
          }), 700);
        }
        ctx.setBest(variant === 'classic' ? 'avg' : 'avg:' + variant, avg, 'min');
        ctx.timeout(() => ctx.finish({
          win: true, score: avg, data,
          title: avg + ' ms gemiddeld',
          text: avg < 230 ? 'Razendsnelle reflexen.' : avg < 300 ? 'Mooi snel.' : avg < 400 ? 'Netjes. Lukt het nog sneller?' : 'Probeer het nog eens, met volle focus.',
          stats: [['Gemiddeld', avg + ' ms'], ['Snelste', fastest + ' ms'], ['Te vroeg', early]],
        }), 700);
      }

      ctx.on(panel, 'pointerdown', (e) => {
        e.preventDefault();
        const c = e.target.closest && e.target.closest('.rf-cell');
        tap(c ? +c.dataset.i : -1);
      });
      ctx.keys((e) => { if (!isGrid && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); if (!e.repeat) tap(-1); } else if (isGrid && (e.key === ' ' || e.key === 'Enter') && state !== 'wait' && state !== 'go') { e.preventDefault(); tap(-1); } else if (isGrid && /^[1-9]$/.test(e.key)) { const k = +e.key - 1; tap([6, 7, 8, 3, 4, 5, 0, 1, 2][k]); } });
      // tab wisselen tijdens wachten: ronde opnieuw zonder straf
      ctx.on(document, 'visibilitychange', () => {
        if (document.hidden && (state === 'wait' || state === 'go')) { clearTimeout(waitId); state = 'ready'; panel.style.background = ''; set('', 'Gepauzeerd', 'Tik om deze ronde opnieuw te doen', 'bolt'); }
      });
    },
  });
})();
