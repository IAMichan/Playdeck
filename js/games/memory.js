(function () {
  // Symbolen: eenvoudige gevulde vormen (viewBox 24), elk uniek.
  const SYM = [
    '<circle cx="12" cy="12" r="8"/>',
    '<path d="M12 3.5l9 16H3z"/>',
    '<rect x="4.5" y="4.5" width="15" height="15" rx="3"/>',
    '<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/>',
    '<path d="M12 20.5s-8.5-5-8.5-11A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.5c0 6-8.5 11-8.5 11z"/>',
    '<path d="M12 2.5l8 9.5-8 9.5-8-9.5z"/>',
    '<path d="M19.5 15.5A8.5 8.5 0 0 1 8.5 4.5a8.5 8.5 0 1 0 11 11z"/>',
    '<path d="M13.8 2L5 13.5h6.2L10 22l9-12h-6.2z"/>',
    '<path d="M4.5 19.5C4.5 10 10 4.5 20 4c-.3 10-5.8 15.5-15.5 15.5z"/><path d="M4.5 19.5L13 11" fill="none" stroke="var(--mm-face)" stroke-width="1.6" stroke-linecap="round"/>',
    '<path d="M12 2.5s6.8 7.4 6.8 12.2a6.8 6.8 0 0 1-13.6 0C5.2 9.9 12 2.5 12 2.5z"/>',
    '<path d="M7 18.5a4.6 4.6 0 0 1-.7-9.1A6 6 0 0 1 17.8 9a4.8 4.8 0 0 1-.3 9.5z"/>',
    '<circle cx="12" cy="6.8" r="3.8"/><circle cx="17.2" cy="12" r="3.8"/><circle cx="12" cy="17.2" r="3.8"/><circle cx="6.8" cy="12" r="3.8"/><circle cx="12" cy="12" r="2.4" fill="var(--mm-face)"/>',
    '<path d="M9.4 3.5h5.2v5.9h5.9v5.2h-5.9v5.9H9.4v-5.9H3.5V9.4h5.9z"/>',
    '<path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z"/>',
    '<circle cx="12" cy="12" r="6.6" fill="none" stroke="currentColor" stroke-width="3.6"/>',
    '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
    '<path d="M3.5 14.5L12 6l8.5 8.5-3 3L12 12l-5.5 5.5z"/>',
    '<circle cx="12" cy="12" r="4.4"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    '<path d="M12 3l9 6.6-3.4 10.4H6.4L3 9.6z"/>',
    '<path d="M3.5 15a8.5 8.5 0 0 1 17 0z"/><rect x="3.5" y="17" width="17" height="2.6" rx="1.3"/>',
  ];
  const COLORS = ['var(--c-puzzel)', 'var(--c-arcade)', 'var(--c-woord)', 'var(--c-bord)', 'var(--c-logica)', 'var(--c-kaart)'];
  const SIZES = { '4x4': [4, 4], '4x6': [4, 6], '6x6': [6, 6] };

  const css = `
  .mm { --mm-face: var(--surface); display: grid; gap: var(--mm-gap); width: min(100%, var(--mm-max)); touch-action: manipulation; user-select: none; -webkit-user-select: none; }
  .mm-c { all: unset; box-sizing: border-box; position: relative; aspect-ratio: 1; perspective: 700px; cursor: pointer; border-radius: var(--r-md); }
  .mm-c:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .mm-in { position: absolute; inset: 0; transform-style: preserve-3d; transition: transform .38s var(--ease); }
  .mm-c.up .mm-in { transform: rotateY(180deg); }
  .mm-f, .mm-b { position: absolute; inset: 0; border-radius: inherit; backface-visibility: hidden; -webkit-backface-visibility: hidden; display: grid; place-items: center; border: 1px solid var(--line); border-radius: var(--r-md); }
  .mm-b { background-color: var(--surface); box-shadow: var(--shadow-sm);
    background-image: radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--accent) 16%, transparent) 0 1.6px, transparent 2px);
    background-size: 12px 12px; background-position: center; }
  .mm-b::after { content: ""; width: 26%; aspect-ratio: 1; border-radius: 30%; border: 2px solid color-mix(in srgb, var(--accent) 45%, transparent); background: var(--surface); transform: rotate(45deg); }
  .mm-c:not(.up):hover .mm-b { border-color: color-mix(in srgb, var(--accent) 40%, var(--line)); }
  .mm-c:not(.up):active .mm-in { transform: scale(.96); }
  .mm-f { background: var(--mm-face); transform: rotateY(180deg); color: var(--sym); }
  .mm-f svg { width: 58%; height: 58%; }
  .mm-c.got .mm-f { border-color: var(--who, var(--line)); box-shadow: inset 0 0 0 1px var(--who, transparent); }
  .mm-c.got .mm-f svg { animation: bump .35s var(--ease); }
  .mm-c.got { cursor: default; }
  .mm.solo .mm-c.got .mm-f { opacity: .5; border-color: var(--line); box-shadow: none; transition: opacity .4s .3s; }
  .mm-c.miss .mm-f { animation: shake .35s; }
  .mm-pl { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; width: 100%; max-width: 560px; }
  .mm-p { display: flex; align-items: center; gap: 8px; padding: 6px 12px 6px 6px; border-radius: 99px; border: 1px solid var(--line); background: var(--surface); font-size: 13.5px; color: var(--muted); transition: border-color .2s, color .2s, box-shadow .2s; }
  .mm-p i { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font-style: normal; font-size: 16px; background: color-mix(in srgb, var(--pc) 18%, var(--surface)); }
  .mm-p b { font-variant-numeric: tabular-nums; color: var(--ink); font-weight: 650; }
  .mm-p.on { border-color: var(--pc); color: var(--ink); box-shadow: 0 0 0 3px color-mix(in srgb, var(--pc) 18%, transparent); }
  `;

  App.register({
    id: 'memory', name: 'Memory', cat: 'Puzzel',
    desc: 'Draai kaarten om en vind alle paren.',
    tags: 'geheugen paren kaarten',
    daily: true,
    score: { unit: 'moves', better: 'min' },
    players: { min: 1, max: 4 },
    icon: '<rect x="3" y="5" width="8" height="13" rx="1.8"/><rect x="13" y="5" width="8" height="13" rx="1.8"/><path d="M7 9.5l1.2 2-1.2 2-1.2-2zM17 9.5l1.2 2-1.2 2-1.2-2z"/>',
    bestLabel: (rec) => { const v = rec.get('rec:size=4x4', null); return v != null ? 'Record ' + v + ' zetten' : null; },
    help: `<p>Alle kaarten liggen omgekeerd. Draai er steeds twee om. Zijn ze gelijk, dan blijven ze open liggen; anders draaien ze terug. Onthoud waar alles ligt.</p>
      <h3>Solo</h3><p>Vind alle paren in zo weinig mogelijk zetten. Elke twee omgedraaide kaarten zijn één zet.</p>
      <h3>Samen</h3><p>Om de beurt draaien. Vind je een paar, dan mag je nog een keer. Wie de meeste paren heeft, wint.</p>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      let size = ctx.option('size', '4x4');
      if (!SIZES[size]) size = '4x4';
      const [cols, rows] = SIZES[size];
      const pairs = (cols * rows) / 2;
      const multi = ctx.mode === 'local' && Array.isArray(ctx.players) && ctx.players.length > 1;
      const players = multi ? ctx.players : null;

      const syms = ctx.shuffle(ctx.range(SYM.length)).slice(0, pairs);
      const deck = ctx.shuffle(syms.concat(syms));

      let first = -1, second = -1, lock = false, moves = 0, found = 0, turn = 0, done = false;
      const points = multi ? players.map(() => 0) : null;
      const got = new Uint8Array(deck.length);

      const bar = multi
        ? ctx.bar([{ key: 'm', label: 'Zetten', value: 0 }, { key: 'p', label: 'Paren', value: '0/' + pairs, hl: true }])
        : ctx.bar([{ key: 'm', label: 'Zetten', value: 0, hl: true }, { key: 'p', label: 'Paren', value: '0/' + pairs }, { key: 't', label: 'Tijd', value: '0:00' }]);
      const timer = ctx.timer((s) => bar.set('t', ctx.fmtTime(s)));
      const seg = ctx.optionSeg('size', [['4x4', '4×4'], ['4x6', '4×6'], ['6x6', '6×6']], '4x4');

      const plEls = multi ? players.map((p, i) => h('div', { class: 'mm-p', style: { '--pc': p.color || 'var(--accent)' } }, h('i', null, p.avatar || (p.name || '?')[0]), h('span', null, p.name), h('b', null, '0'))) : null;
      const plRow = multi ? h('div', { class: 'mm-pl', 'aria-live': 'polite' }, plEls) : null;

      const board = h('div', { class: 'mm board' + (multi ? '' : ' solo'), style: { gridTemplateColumns: `repeat(${cols}, 1fr)`, '--mm-gap': cols > 4 ? 'clamp(5px, 1.6vw, 9px)' : 'clamp(7px, 2vw, 12px)', '--mm-max': `max(280px, min(${cols > 4 ? 560 : rows > 4 ? 400 : 440}px, calc((100svh - ${multi ? 300 : 250}px) * ${(cols / rows).toFixed(3)})))` } });
      const cards = deck.map((s, i) => {
        const c = h('button', { class: 'mm-c', 'aria-label': 'Kaart ' + (i + 1) + ', dicht', onclick: () => flip(i) },
          h('div', { class: 'mm-in' }, h('div', { class: 'mm-b' }), h('div', { class: 'mm-f', style: { '--sym': COLORS[s % COLORS.length] }, html: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + SYM[s] + '</svg>' })));
        board.appendChild(c);
        return c;
      });

      function renderPlayers() {
        if (!multi) return;
        plEls.forEach((el, i) => { el.classList.toggle('on', i === turn && !done); el.lastChild.textContent = points[i]; });
      }

      function flip(i) {
        if (done || lock || got[i] || i === first) return;
        cards[i].classList.add('up');
        cards[i].setAttribute('aria-label', 'Kaart ' + (i + 1) + ', open');
        ctx.tone(620, 0.03, 'sine', 0.025);
        if (first < 0) { first = i; if (!multi) timer.start(); return; }
        second = i; moves++; bar.set('m', moves);
        if (deck[first] === deck[second]) {
          const a = first, b = second;
          got[a] = got[b] = 1; found++;
          first = second = -1;
          [a, b].forEach((k) => { cards[k].classList.add('got'); if (multi) cards[k].style.setProperty('--who', players[turn].color || 'var(--accent)'); });
          if (multi) points[turn]++;
          bar.set('p', found + '/' + pairs);
          ctx.timeout(() => ctx.sfx.good(), 120);
          renderPlayers();
          if (found === pairs) end();
        } else {
          lock = true;
          const a = first, b = second;
          ctx.timeout(() => { cards[a].classList.add('miss'); cards[b].classList.add('miss'); }, 380);
          ctx.timeout(() => {
            [a, b].forEach((k) => { cards[k].classList.remove('up', 'miss'); cards[k].setAttribute('aria-label', 'Kaart ' + (k + 1) + ', dicht'); });
            first = second = -1; lock = false;
            if (multi) { turn = (turn + 1) % players.length; renderPlayers(); }
          }, 1000);
        }
      }

      function end() {
        done = true; timer.stop();
        renderPlayers();
        if (!multi) {
          const t = timer.get();
          const perfect = moves === pairs;
          ctx.timeout(() => ctx.finish({ win: true, score: moves, title: perfect ? 'Foutloos' : 'Alle paren gevonden', text: pairs + ' paren in ' + moves + ' zetten.', stats: [['Zetten', moves], ['Tijd', ctx.fmtTime(t)], ['Paren', pairs]] }), 600);
          return;
        }
        const ranking = players.map((_, i) => i).sort((a, b) => points[b] - points[a] || a - b);
        const top = points[ranking[0]];
        const tied = ranking.filter((i) => points[i] === top);
        const winner = tied.length > 1 ? -1 : ranking[0];
        const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        const title = winner < 0 ? 'Gelijkspel' : players[winner].name + ' wint';
        const text = winner < 0
          ? tied.map((i) => esc(players[i].name)).join(' en ') + ' vonden elk ' + top + ' paren.'
          : esc(players[winner].name) + ' vond ' + top + ' van de ' + pairs + ' paren.';
        ctx.timeout(() => ctx.finish({
          win: true, winner, ranking, points: points.slice(), title, text,
          stats: ranking.map((i) => [players[i].name, points[i] + (points[i] === 1 ? ' paar' : ' paren')]),
        }), 600);
      }

      // pijltjes verplaatsen de focus over de kaarten
      ctx.keys((e) => {
        const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
        if (!d) return;
        e.preventDefault();
        const cur = cards.indexOf(document.activeElement);
        const next = cur < 0 ? 0 : Math.max(0, Math.min(cards.length - 1, cur + d));
        cards[next].focus();
      });

      root.append(...[bar, plRow, h('div', { class: 'g-row' }, seg), board].filter(Boolean));
      renderPlayers();
    },
  });
})();
