(function () {
  const css = `
  .rf { width: min(100%, 520px); aspect-ratio: 4 / 5; max-height: 62vh; border-radius: var(--r); border: 1px solid var(--line); background: var(--surface); display: grid; place-items: center; text-align: center; cursor: pointer; user-select: none; -webkit-user-select: none; touch-action: none; transition: background .12s, border-color .12s, color .12s; padding: 20px; }
  .rf h3 { margin: 0; font-size: clamp(26px, 8vw, 40px); letter-spacing: -.03em; font-weight: 700; font-variant-numeric: tabular-nums; }
  .rf p { margin: 8px 0 0; font-size: 15px; color: var(--muted); }
  .rf svg { width: 44px; height: 44px; margin-bottom: 10px; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .rf.wait { background: var(--surface-2); }
  .rf.wait h3 { color: var(--ink-2); }
  .rf.go { background: var(--ok); border-color: var(--ok); color: #fff; transition: none; }
  .rf.go p { color: rgba(255,255,255,.85); }
  .rf.early { background: var(--bad-soft); border-color: var(--bad); }
  .rf.early h3 { color: var(--bad); }
  .rf.res h3 { color: var(--accent); }
  .rf-dots { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
  .rf-dots span { min-width: 58px; height: 30px; padding: 0 8px; border-radius: 99px; border: 1px solid var(--line); background: var(--surface); display: grid; place-items: center; font-size: 13px; font-weight: 600; color: var(--muted); font-variant-numeric: tabular-nums; }
  .rf-dots span.done { color: var(--ink); border-color: var(--line-2); }
  .rf-dots span.cur { border-color: var(--accent); color: var(--accent); }
  `;
  const ROUNDS = 5, PENALTY = 100;

  App.register({
    id: 'reflex', name: 'Reflex', cat: 'Arcade',
    desc: 'Wacht op groen en tik zo snel als je kunt.',
    tags: 'reactie reactietijd snelheid',
    daily: true,
    score: { unit: 'points', better: 'min' },
    icon: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
    bestLabel: (s) => { const v = s.get('best:avg', null); return v ? v + ' ms' : null; },
    help: `<p>Het vlak wordt na een willekeurige tijd groen. Tik dan zo snel mogelijk. Na ${ROUNDS} rondes zie je je gemiddelde reactietijd in milliseconden: hoe lager, hoe beter.</p>
      <ul><li>Te vroeg getikt? Dan doe je die ronde opnieuw en komt er ${PENALTY} ms bij je totaal.</li><li>Spatie of Enter werkt ook.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const best = ctx.best('avg');
      const bar = ctx.bar([{ key: 'r', label: 'Ronde', value: '1/' + ROUNDS }, { key: 'a', label: 'Gemiddeld', value: '–', hl: true }, { key: 'b', label: 'Record', value: best ? best + ' ms' : '–' }]);
      const panel = h('div', { class: 'rf', role: 'button', tabindex: 0 });
      const dots = h('div', { class: 'rf-dots' });
      root.append(bar, panel, dots);

      const times = [];
      let state = 'ready', goAt = 0, early = 0, waitId = null;
      const ICON = { bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>', hand: '<path d="M12 8v5M12 16.5v.01"/><circle cx="12" cy="12" r="9"/>' };
      const set = (cls, title, text, ic) => {
        panel.className = 'rf ' + cls;
        panel.replaceChildren(h('div', null, ic ? h('div', { html: `<svg viewBox="0 0 24 24">${ICON[ic]}</svg>` }) : null, h('h3', null, title), text ? h('p', null, text) : null));
      };
      const renderDots = () => {
        dots.replaceChildren(...Array.from({ length: ROUNDS }, (_, i) => h('span', { class: i < times.length ? 'done' : i === times.length && state !== 'ready' ? 'cur' : '' }, i < times.length ? times[i] + ' ms' : String(i + 1))));
        bar.set('r', Math.min(times.length + 1, ROUNDS) + '/' + ROUNDS);
        if (times.length) bar.set('a', Math.round(times.reduce((a, b) => a + b, 0) / times.length) + ' ms');
      };
      set('', 'Tik om te starten', 'Wacht tot het vlak groen wordt en tik dan meteen.', 'bolt');
      renderDots();

      function arm() {
        state = 'wait';
        set('wait', 'Wacht op groen…', 'Nog niet tikken');
        renderDots();
        const delay = 1100 + ctx.rng.next() * 2900;
        waitId = ctx.timeout(() => {
          state = 'go';
          set('go', 'Tik!', null);
          requestAnimationFrame(() => (goAt = performance.now()));
          goAt = performance.now();
        }, delay);
      }

      function tap() {
        if (state === 'ready' || state === 'res' || state === 'early') { ctx.sfx.tap(); return arm(); }
        if (state === 'wait') {
          clearTimeout(waitId);
          early++;
          state = 'early';
          ctx.sfx.bad(); ctx.vibrate([20, 30, 20]);
          set('early', 'Te vroeg', '+' + PENALTY + ' ms straftijd · tik om deze ronde opnieuw te doen', 'hand');
          return;
        }
        if (state === 'go') {
          const ms = Math.max(1, Math.round(performance.now() - goAt));
          times.push(ms);
          ctx.tone(ms < 250 ? 990 : ms < 350 ? 770 : 560, 0.08, 'sine', 0.06);
          if (times.length >= ROUNDS) return done();
          state = 'res';
          set('res', ms + ' ms', ms < 220 ? 'Bliksemsnel! Tik voor de volgende ronde.' : ms < 300 ? 'Snel. Tik voor de volgende ronde.' : 'Tik voor de volgende ronde.');
          renderDots();
        }
      }

      function done() {
        state = 'over';
        renderDots();
        const sum = times.reduce((a, b) => a + b, 0) + early * PENALTY;
        const avg = Math.round(sum / ROUNDS);
        const fastest = Math.min(...times);
        set('res', avg + ' ms', 'gemiddeld over ' + ROUNDS + ' rondes');
        bar.set('a', avg + ' ms');
        ctx.setBest('avg', avg, 'min');
        ctx.timeout(() => ctx.finish({
          win: true, score: avg,
          title: avg + ' ms gemiddeld',
          text: avg < 230 ? 'Razendsnelle reflexen.' : avg < 300 ? 'Mooi snel.' : avg < 400 ? 'Netjes. Lukt het nog sneller?' : 'Probeer het nog eens, met volle focus.',
          stats: [['Gemiddeld', avg + ' ms'], ['Snelste', fastest + ' ms'], ['Te vroeg', early]],
        }), 700);
      }

      ctx.on(panel, 'pointerdown', (e) => { e.preventDefault(); tap(); });
      ctx.keys((e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) tap(); } });
      // tab wisselen tijdens wachten: ronde opnieuw zonder straf
      ctx.on(document, 'visibilitychange', () => {
        if (document.hidden && (state === 'wait' || state === 'go')) { clearTimeout(waitId); state = 'ready'; set('', 'Gepauzeerd', 'Tik om deze ronde opnieuw te doen', 'bolt'); }
      });
    },
  });
})();
