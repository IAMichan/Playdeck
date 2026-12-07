(function () {
  const css = `
  .rk { --rk-sh: var(--ill-shadow); position: relative; width: min(100%, 420px); aspect-ratio: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 14px; padding: 16px 16px 20px; box-sizing: border-box; user-select: none; -webkit-user-select: none; touch-action: none;
    border: 2px solid var(--ill-ink); border-radius: 26px; box-shadow: 0 5px 0 var(--rk-sh);
    background: repeating-linear-gradient(94deg, transparent 0 9px, rgba(120, 72, 30, .13) 9px 11px, transparent 11px 23px), var(--p-wood); }
  [data-theme="dark"] .rk { --rk-sh: rgba(0, 0, 0, .6); }
  .rk-pad { position: relative; border: 2px solid var(--ill-ink); border-radius: 22px; cursor: pointer; background: var(--c); touch-action: none; padding: 0;
    box-shadow: 0 6px 0 var(--ill-ink), inset 0 -8px 0 rgba(0, 0, 0, .14); filter: brightness(.74) saturate(.8);
    transition: filter .2s, transform .08s, box-shadow .08s; }
  .rk-pad::before { content: ""; position: absolute; left: 30%; top: 24%; width: 30%; height: 8%; border-radius: 99px; background: rgba(255, 255, 255, .5); }
  .rk-pad::after { content: ""; position: absolute; left: 63%; top: 24%; width: 8%; height: 8%; border-radius: 50%; background: rgba(255, 255, 255, .5); }
  .rk-pad:nth-child(n+3)::before, .rk-pad:nth-child(n+3)::after { top: 12%; }
  .rk-pad:nth-child(1) { border-top-left-radius: 56% 56%; }
  .rk-pad:nth-child(2) { border-top-right-radius: 56% 56%; }
  .rk-pad:nth-child(3) { border-bottom-left-radius: 56% 56%; }
  .rk-pad:nth-child(odd)::before { left: 26%; } .rk-pad:nth-child(odd)::after { left: 59%; }
  .rk-pad:nth-child(even)::before { left: 14%; } .rk-pad:nth-child(even)::after { left: 47%; }
  .rk-pad:nth-child(4) { border-bottom-right-radius: 56% 56%; }
  .rk.input .rk-pad { filter: brightness(.9) saturate(.95); }
  .rk-pad.lit { filter: brightness(1.12) saturate(1.1); transition: filter .03s, transform .08s, box-shadow .08s;
    box-shadow: 0 6px 0 var(--ill-ink), inset 0 -8px 0 rgba(0, 0, 0, .1), inset 0 0 0 4px rgba(255, 255, 255, .55), 0 0 0 5px color-mix(in srgb, var(--c) 45%, transparent), 0 0 34px color-mix(in srgb, var(--c) 70%, transparent); }
  .rk-pad.press { transform: translateY(4px); box-shadow: 0 2px 0 var(--ill-ink), inset 0 -5px 0 rgba(0, 0, 0, .14); }
  .rk-pad.wrong { filter: grayscale(1) brightness(.55); animation: rk-shake .35s; }
  @keyframes rk-shake { 25% { transform: translateX(-6px); } 75% { transform: translateX(6px); } }
  .rk-hub { position: absolute; left: 50%; top: calc(50% - 2px); width: 34%; aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%; background: var(--p-cream); color: var(--ill-ink); border: 2px solid var(--ill-ink); box-shadow: 0 5px 0 var(--ill-ink), inset 0 -5px 0 rgba(168, 116, 63, .3); display: grid; place-items: center; text-align: center; pointer-events: none; }
  .rk-hub b { display: block; font-size: clamp(28px, 9vw, 40px); font-weight: 800; letter-spacing: -.03em; font-variant-numeric: tabular-nums; line-height: 1; }
  .rk-hub span { display: block; font-size: 11px; color: #6b6470; text-transform: uppercase; letter-spacing: .07em; font-weight: 700; margin-top: 4px; }
  .rk-hub.go { pointer-events: auto; cursor: pointer; background: var(--p-red); color: #fff; box-shadow: 0 5px 0 var(--ill-ink), inset 0 -5px 0 rgba(0, 0, 0, .18); transition: transform .08s, box-shadow .08s; }
  .rk-hub.go:active { transform: translate(-50%, calc(-50% + 3px)); box-shadow: 0 2px 0 var(--ill-ink), inset 0 -3px 0 rgba(0, 0, 0, .18); }
  .rk-hub.go span { color: inherit; opacity: .85; }
  .rk-hub.go b { font-size: clamp(17px, 5vw, 21px); letter-spacing: -.01em; }
  .rk-hub > div { animation: pop .25s; }
  `;
  const COLORS = ['--p-teal', '--p-orange', '--p-purple', '--p-yellow'];
  const FREQ = [329.6, 392, 493.9, 587.3];
  const KEYS = { 1: 0, 2: 1, 3: 2, 4: 3, q: 0, w: 1, a: 2, s: 3, Q: 0, W: 1, A: 2, S: 3 };

  App.register({
    id: 'reeks', name: 'Reeks', cat: 'Arcade',
    desc: 'Onthoud de reeks van licht en toon. Elke ronde één langer.',
    tags: 'simon geheugen memory',
    daily: true,
    score: { unit: 'points', better: 'max' },
    icon: '<path d="M11 3.5A8.5 8.5 0 0 0 3.5 11H11z"/><path d="M13 3.5a8.5 8.5 0 0 1 7.5 7.5H13z"/><path d="M11 20.5A8.5 8.5 0 0 1 3.5 13H11z"/><path d="M13 20.5a8.5 8.5 0 0 0 7.5-7.5H13z"/>',
    bestLabel: (s) => { const v = s.get('best:score', null); return v ? 'reeks van ' + v : null; },
    help: `<p>Kijk en luister: de vlakken lichten één voor één op. Tik daarna dezelfde reeks na. Elke ronde komt er één bij en gaat het iets sneller.</p>
      <ul><li>Eén fout en het is voorbij. Je score is de langste reeks die je foutloos nadeed.</li><li>Op een toetsenbord: 1 tot 4, of Q, W, A en S.</li><li>De dagelijkse uitdaging heeft voor iedereen dezelfde reeks.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const best = ctx.best('score') || 0;
      const bar = ctx.bar([{ key: 'l', label: 'Reeks', value: 0, hl: true }, { key: 'b', label: 'Record', value: best || '–' }]);
      const msg = h('div', { class: 'g-msg' }, 'Tik op Start en kijk goed.');
      const hub = h('div', { class: 'rk-hub go' }, h('div', null, h('b', null, 'Start'), h('span', null, 'tik hier')));
      const pads = COLORS.map((c, i) => {
        const b = h('button', { class: 'rk-pad', 'aria-label': 'Vlak ' + (i + 1) });
        b.style.setProperty('--c', 'var(' + c + ')');
        ctx.on(b, 'pointerdown', (e) => { e.preventDefault(); press(i); });
        return b;
      });
      const board = h('div', { class: 'rk' }, pads, hub);
      root.append(bar, board, msg);

      const seq = [];
      let pos = 0, state = 'ready', done = 0;
      const timing = () => { const n = seq.length; return { on: Math.max(0.2, 0.46 - n * 0.016), gap: Math.max(0.07, 0.16 - n * 0.005) }; };

      const setHub = (big, small, go) => { hub.className = 'rk-hub' + (go ? ' go' : ''); hub.replaceChildren(h('div', null, h('b', null, big), h('span', null, small))); };
      const light = (i, ms) => { pads[i].classList.add('lit'); ctx.tone(FREQ[i], ms / 1000, 'triangle', 0.07); ctx.timeout(() => pads[i].classList.remove('lit'), ms); };

      ctx.on(hub, 'click', () => { if (state === 'ready') { ctx.sfx.tap(); nextRound(); } });

      function nextRound() {
        seq.push(ctx.rand(4));
        pos = 0; state = 'show';
        board.classList.remove('input');
        setHub(seq.length, 'kijk');
        msg.textContent = 'Kijk en luister…';
        const { on, gap } = timing();
        let t = 550;
        seq.forEach((i) => { ctx.timeout(() => light(i, on * 1000), t); t += (on + gap) * 1000; });
        ctx.timeout(() => { state = 'input'; board.classList.add('input'); setHub(seq.length, 'jouw beurt'); msg.textContent = 'Tik de reeks na.'; }, t);
      }

      function press(i) {
        if (state !== 'input') return;
        pads[i].classList.add('press');
        ctx.timeout(() => pads[i].classList.remove('press'), 110);
        if (i !== seq[pos]) return fail(i);
        light(i, 180);
        pos++;
        if (pos === seq.length) {
          done = seq.length;
          bar.set('l', done);
          state = 'wait';
          board.classList.remove('input');
          setHub('✓', 'goed');
          msg.textContent = done >= 5 && done % 5 === 0 ? 'Al ' + done + ' op een rij!' : 'Goed zo.';
          ctx.timeout(nextRound, 750);
        }
      }

      function fail(i) {
        state = 'over';
        board.classList.remove('input');
        pads[i].classList.add('wrong');
        const right = seq[pos];
        ctx.tone(150, 0.4, 'sawtooth', 0.04);
        ctx.vibrate([30, 40, 30]);
        let k = 0;
        ctx.interval(() => { if (k++ < 6) pads[right].classList.toggle('lit'); }, 160);
        setHub(done, 'bereikt');
        msg.textContent = 'Mis. Dit vlak was het.';
        ctx.timeout(() => {
          ctx.setBest('score', done, 'max');
          ctx.finish({
            win: done > 0, score: done,
            title: done > best && best ? 'Nieuw record' : done ? 'Reeks van ' + done : 'Volgende keer beter',
            text: done ? 'Je deed een reeks van ' + done + ' foutloos na.' : 'De eerste kleur ging al mis.',
            stats: [['Reeks', done], ['Record', Math.max(best, done)]],
          });
        }, 1300);
      }

      ctx.keys((e) => {
        if (e.key === ' ' || e.key === 'Enter') { if (state === 'ready') { e.preventDefault(); nextRound(); } return; }
        const i = KEYS[e.key];
        if (i != null) { e.preventDefault(); press(i); }
      });
    },
  });
})();
