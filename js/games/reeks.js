(function () {
  const css = `
  .rk { position: relative; width: min(100%, 420px); aspect-ratio: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; user-select: none; -webkit-user-select: none; touch-action: none; }
  .rk-pad { position: relative; border: 0; border-radius: 22px; cursor: pointer; background: var(--c); opacity: .38; transition: opacity .18s, transform .1s, box-shadow .18s, filter .18s; touch-action: none; }
  .rk-pad:nth-child(1) { border-top-left-radius: 48% 48%; }
  .rk-pad:nth-child(2) { border-top-right-radius: 48% 48%; }
  .rk-pad:nth-child(3) { border-bottom-left-radius: 48% 48%; }
  .rk-pad:nth-child(4) { border-bottom-right-radius: 48% 48%; }
  [data-theme="dark"] .rk-pad { opacity: .3; }
  .rk-pad.lit { opacity: 1; transition: opacity .04s, transform .1s; box-shadow: 0 0 0 4px color-mix(in srgb, var(--c) 25%, transparent), 0 0 40px color-mix(in srgb, var(--c) 45%, transparent); filter: saturate(1.1) brightness(1.06); }
  .rk-pad.press { transform: scale(.97); }
  .rk.input .rk-pad { opacity: .62; }
  .rk.input .rk-pad.lit { opacity: 1; }
  .rk-pad.wrong { opacity: 1; filter: grayscale(1) brightness(.55); animation: rk-shake .35s; }
  @keyframes rk-shake { 25% { transform: translateX(-6px); } 75% { transform: translateX(6px); } }
  .rk-hub { position: absolute; left: 50%; top: 50%; width: 34%; aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%; background: var(--surface); border: 1px solid var(--line); box-shadow: var(--shadow); display: grid; place-items: center; text-align: center; pointer-events: none; }
  .rk-hub b { display: block; font-size: clamp(28px, 9vw, 40px); font-weight: 700; letter-spacing: -.03em; font-variant-numeric: tabular-nums; line-height: 1; }
  .rk-hub span { display: block; font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: .07em; font-weight: 600; margin-top: 4px; }
  .rk-hub.go { pointer-events: auto; cursor: pointer; background: var(--ink); color: var(--bg); border-color: var(--ink); }
  .rk-hub.go span { color: inherit; opacity: .7; }
  .rk-hub.go b { font-size: clamp(17px, 5vw, 20px); letter-spacing: -.01em; }
  `;
  const COLORS = ['--c-woord', '--c-arcade', '--c-bord', '--c-puzzel'];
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
