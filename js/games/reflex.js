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
      const ICON = { bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>', hand: '<path d="M12 6v8M12 18v.01"/>', tap: '<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-.5a6 6 0 0 1-4.6-2.2L4.6 16a1.5 1.5 0 0 1 2.3-2l2.1 2V11"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>' };
      const set = (cls, title, text, ic) => {
        panel.className = 'rf ' + cls;
        panel.replaceChildren(h('div', null, h('div', { class: 'rf-lamp', html: ic ? `<svg viewBox="0 0 24 24">${ICON[ic]}</svg>` : '' }), h('h3', null, title), text ? h('p', null, text) : null));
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
          set('go', 'Tik!', null, 'tap');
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
          set('res', ms + ' ms', ms < 220 ? 'Bliksemsnel! Tik voor de volgende ronde.' : ms < 300 ? 'Snel. Tik voor de volgende ronde.' : 'Tik voor de volgende ronde.', 'check');
          renderDots();
        }
      }

      function done() {
        state = 'over';
        renderDots();
        const sum = times.reduce((a, b) => a + b, 0) + early * PENALTY;
        const avg = Math.round(sum / ROUNDS);
        const fastest = Math.min(...times);
        set('res', avg + ' ms', 'gemiddeld over ' + ROUNDS + ' rondes', 'check');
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
