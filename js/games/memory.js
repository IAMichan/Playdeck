(function () {
  // Plaatjes: platte illustraties met donkere omlijning (viewBox 48). Elk uniek; volgorde = identiteit.
  const R = '#D6453D', O = '#EE8E33', Y = '#F2C641', G = '#4E9F5E', T = '#2E9C9A', B = '#3A78C9', P = '#7B5CC8', K = '#E0679A', C = '#F6EBD3', WD = '#D9A86C', WDD = '#A8743F', TC = '#C8643B';
  const HL = (d) => '<path d="' + d + '" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".6"/>';
  const SYM = [
    // appel
    '<path d="M24 16c-4-3-13-3-15 5-2 9 3 19 10 20 2 .3 3-.6 5-.6s3 .9 5 .6c7-1 12-11 10-20-2-8-11-8-15-5z" fill="' + R + '"/><path d="M24 16c0-4 1-7 3-9" fill="none"/><path d="M26 12c3-4 9-5 11-2-3 3-8 4-11 2z" fill="' + G + '"/>' + HL('M14 23c0-3 2-5 4-6'),
    // peer
    '<path d="M24 8c-3 0-4.5 3-4.5 7 0 4-8.5 7-8.5 16 0 7 6 11 13 11s13-4 13-11c0-9-8.5-12-8.5-16 0-4-1.5-7-4.5-7z" fill="#A6C64F"/><path d="M24 8V4" fill="none"/><path d="M25 7c2-3 6-3 8-1-2 2-6 3-8 1z" fill="' + G + '"/>' + HL('M16 31c0-3 1-5 3-7'),
    // kersen
    '<path d="M16 28c2-9 6-15 12-19M32 30c-1-9-2-15-4-21" fill="none"/><path d="M28 9c4-4 10-3 12 0-4 3-9 3-12 0z" fill="' + G + '"/><circle cx="15" cy="34" r="7.5" fill="' + R + '"/><circle cx="32" cy="36" r="7.5" fill="' + R + '"/>' + HL('M11.5 32.5a3.5 3.5 0 0 1 3-3') + HL('M28.5 34.5a3.5 3.5 0 0 1 3-3'),
    // citroen
    '<path d="M7 27c0-8 8-15 17-15s17 7 17 15-8 13-17 13S7 35 7 27z" transform="rotate(-18 24 26)" fill="' + Y + '"/><path d="M6 31l-2 2M42 21l2-2" fill="none"/><path d="M30 11c2-4 7-5 10-3-2 3-7 4-10 3z" fill="' + G + '"/>' + HL('M13 26c1-4 4-7 8-8'),
    // aardbei
    '<path d="M24 42c-8-3-14-13-13-20 1-5 7-6 13-6s12 1 13 6c1 7-5 17-13 20z" fill="' + R + '"/><path d="M14 16l5 1 2-6 3 5 3-5 2 6 5-1-3 5H17z" fill="' + G + '"/><g fill="' + Y + '" stroke="none"><ellipse cx="18" cy="25" rx="1" ry="1.5"/><ellipse cx="24" cy="23" rx="1" ry="1.5"/><ellipse cx="30" cy="25" rx="1" ry="1.5"/><ellipse cx="21" cy="31" rx="1" ry="1.5"/><ellipse cx="27" cy="31" rx="1" ry="1.5"/><ellipse cx="24" cy="37" rx="1" ry="1.5"/></g>',
    // druiven
    '<path d="M24 14c0-4 1-6 3-8" fill="none"/><path d="M26 11c4-3 9-2 11 1-4 2-8 2-11-1z" fill="' + G + '"/><g fill="' + P + '"><circle cx="16.5" cy="19" r="5"/><circle cx="24" cy="18" r="5"/><circle cx="31.5" cy="19" r="5"/><circle cx="20" cy="27" r="5"/><circle cx="28" cy="27" r="5"/><circle cx="24" cy="35" r="5"/></g>' + HL('M14.5 18a2 2 0 0 1 2-2') + HL('M22 17a2 2 0 0 1 2-2'),
    // watermeloen
    '<path d="M5 17h38a19 19 0 0 1-38 0z" fill="' + G + '"/><path d="M9.5 17h29a14.5 14.5 0 0 1-29 0z" fill="' + R + '" stroke="none"/><path d="M9.5 17a14.5 14.5 0 0 0 29 0" fill="none" stroke="#F3E3C0" stroke-width="2"/><g fill="#231F2A" stroke="none"><ellipse cx="17" cy="22" rx="1.2" ry="1.8"/><ellipse cx="24" cy="26" rx="1.2" ry="1.8"/><ellipse cx="31" cy="22" rx="1.2" ry="1.8"/><ellipse cx="24" cy="20" rx="1.2" ry="1.8"/></g>',
    // wortel
    '<path d="M31 15c-3-1-6 0-8 2L9 39c-1 2 0 3 2 2l22-14c2-2 3-5 2-8-.6-2-2-3.4-4-4z" fill="' + O + '"/><path d="M20 24l3 2M15 31l3 2M25 20l2 2" fill="none"/><path d="M33 15c-1-5 0-8 2-10M34 16c3-3 6-4 9-3M35 17c4 0 6 1 8 4" fill="none" stroke="' + G + '" stroke-width="3"/>',
    // vis
    '<path d="M6 24c6-8 18-11 27-3l9-6v18l-9-6c-9 8-21 5-27-3z" fill="' + B + '"/><path d="M19 17c3 2 4 5 3 7" fill="none"/><circle cx="13" cy="22.5" r="1.8" fill="#231F2A" stroke="none"/><path d="M24 28c2 2 5 3 7 2" fill="none"/>' + HL('M14 18c2-1 4-1.5 6-1.5'),
    // vogel
    '<path d="M11 22l-6-4 1 8z" fill="' + O + '"/><circle cx="22" cy="26" r="12" fill="' + Y + '"/><path d="M33 22l8 3-8 3z" fill="' + O + '"/><path d="M13 27c5-1 9 1 10 6-5 2-10 0-10-6z" fill="' + O + '"/><circle cx="27" cy="22" r="1.9" fill="#231F2A" stroke="none"/><path d="M19 38v4M25 38v4" fill="none"/>' + HL('M15 20a8 8 0 0 1 4-4'),
    // lieveheersbeestje
    '<path d="M18 13c0-3 2-5 6-5s6 2 6 5" fill="#231F2A"/><path d="M20 9l-3-4M28 9l3-4" fill="none"/><circle cx="24" cy="28" r="14" fill="' + R + '"/><path d="M24 14v28" fill="none"/><g fill="#231F2A" stroke="none"><circle cx="17" cy="23" r="2.6"/><circle cx="31" cy="23" r="2.6"/><circle cx="18" cy="33" r="2.2"/><circle cx="30" cy="33" r="2.2"/></g>' + HL('M14 25a10 10 0 0 1 3-7'),
    // paddenstoel
    '<path d="M18 27h12l1.5 12c0 2-3 3-7.5 3s-7.5-1-7.5-3z" fill="' + C + '"/><path d="M6 27c0-11 8-18 18-18s18 7 18 18z" fill="' + R + '"/><g fill="#fff" stroke="none"><circle cx="16" cy="18" r="2.6"/><circle cx="27" cy="15" r="2.2"/><circle cx="34" cy="22" r="2.4"/><circle cx="22" cy="23" r="1.8"/></g>',
    // cactus in pot
    '<path d="M20 30V13a4 4 0 0 1 8 0v17z" fill="' + G + '"/><path d="M20 23h-3a3 3 0 0 1-3-3v-4a2 2 0 0 1 4 0v3h2M28 20h2v-3a2 2 0 0 1 4 0v3a4 4 0 0 1-4 4h-2" fill="' + G + '"/><path d="M24 13v14" fill="none" stroke="#2F7140" stroke-width="1.4"/><path d="M14 33h20l-2.5 10h-15z" fill="' + TC + '"/><path d="M12 29h24v5H12z" fill="' + TC + '"/>',
    // huisje
    '<path d="M12 22h24v19H12z" fill="' + C + '"/><path d="M7 23L24 8l17 15z" fill="' + R + '"/><path d="M20 41V31h8v10z" fill="' + B + '"/><path d="M29 25h4v4h-4zM15 25h4v4h-4z" fill="' + Y + '"/><path d="M31 9h4v8l-4-3.5z" fill="' + WDD + '"/>',
    // sleutel
    '<circle cx="15" cy="24" r="9" fill="' + Y + '"/><circle cx="15" cy="24" r="3.2" fill="#FBF6EA"/><path d="M23.5 21h19v6h-3v5h-4.5v-5h-3v4h-4.5v-4h-4z" fill="' + Y + '"/>' + HL('M10 21a5.5 5.5 0 0 1 3-3'),
    // mok
    '<path d="M33 21h3a5.5 5.5 0 0 1 0 11h-3" fill="none" stroke-width="3.2"/><path d="M11 17h22v18a6 6 0 0 1-6 6H17a6 6 0 0 1-6-6z" fill="' + B + '"/><path d="M11 22h22" fill="none"/><path d="M18 5c-2 2 2 4 0 7M25 5c-2 2 2 4 0 7" fill="none" stroke-width="1.8" opacity=".6"/>' + HL('M15 27v7'),
    // zeilbootje
    '<path d="M25 6v26" fill="none"/><path d="M27 9l12 21H27z" fill="' + C + '"/><path d="M23 12v18H13z" fill="' + Y + '"/><path d="M7 32h34l-5 9H12z" fill="' + R + '"/><path d="M3 44c4-2 6-2 9 0s6 2 9 0 6-2 9 0 6 2 9 0 5-2 6-1" fill="none" stroke="' + B + '" stroke-width="2.4"/>',
    // ballon
    '<path d="M24 35c2 3-2 5 0 8s-1 4-1 4" fill="none" stroke-width="1.6"/><path d="M24 5c-8 0-13 6-13 13 0 8 8 15 13 17 5-2 13-9 13-17 0-7-5-13-13-13z" fill="' + K + '"/><path d="M21.5 37.5h5l-2.5-3z" fill="' + K + '"/>' + HL('M16 16a8 8 0 0 1 5-6'),
    // zonnebloem
    '<path d="M24 34v10" fill="none" stroke="' + G + '" stroke-width="3.2"/><path d="M24 40c3-4 7-4 9-3-2 3-6 4-9 3z" fill="' + G + '"/><g fill="' + Y + '">' + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => '<ellipse cx="24" cy="10" rx="4.4" ry="7" transform="rotate(' + a + ' 24 21)"/>').join('') + '</g><circle cx="24" cy="21" r="7" fill="' + WDD + '"/><g fill="#6E4A2C" stroke="none"><circle cx="22" cy="19" r="1"/><circle cx="26" cy="20" r="1"/><circle cx="23" cy="24" r="1"/></g>',
    // uil
    '<path d="M12 14l3 6M36 14l-3 6" fill="none"/><path d="M12 13l5 4h14l5-4v19c0 6-5 10-12 10s-12-4-12-10z" fill="' + WD + '"/><path d="M17 33c2 4 5 5 7 5s5-1 7-5c-2-2-5-3-7-3s-5 1-7 3z" fill="' + C + '" stroke="none"/><circle cx="19" cy="24" r="5" fill="#fff"/><circle cx="29" cy="24" r="5" fill="#fff"/><circle cx="19.5" cy="24.5" r="2.2" fill="#231F2A" stroke="none"/><circle cx="28.5" cy="24.5" r="2.2" fill="#231F2A" stroke="none"/><path d="M22.5 28.5h3L24 31z" fill="' + O + '"/>',
  ];
  // Zachte achtergrondplaat per plaatje.
  const TINTS = [R, G, R, Y, K, P, G, O, B, Y, R, R, G, B, Y, B, T, K, Y, WD];
  const SIZES = { '4x4': [4, 4], '4x6': [4, 6], '6x6': [6, 6] };
  const BACK = "url(\"data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path d="M20 4l16 16-16 16L4 20z" fill="none" stroke="#3A4C70" stroke-width="2"/><circle cx="20" cy="20" r="2.4" fill="#3A4C70"/><circle cx="0" cy="0" r="2.4" fill="#3A4C70"/><circle cx="40" cy="0" r="2.4" fill="#3A4C70"/><circle cx="0" cy="40" r="2.4" fill="#3A4C70"/><circle cx="40" cy="40" r="2.4" fill="#3A4C70"/></svg>') + "\")";
  const EMBLEM = "url(\"data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="#F6EBD3" stroke="#231F2A" stroke-width="2"/><path d="M20 7l3.6 9.4L33 20l-9.4 3.6L20 33l-3.6-9.4L7 20l9.4-3.6z" fill="#F2C641" stroke="#231F2A" stroke-width="2" stroke-linejoin="round"/><circle cx="20" cy="20" r="2.6" fill="#D6453D" stroke="#231F2A" stroke-width="1.5"/></svg>') + "\")";

  const css = `
  .mm { display: grid; gap: var(--mm-gap); width: min(100%, var(--mm-max)); touch-action: manipulation; user-select: none; -webkit-user-select: none; padding-bottom: 4px; }
  .mm-c { all: unset; box-sizing: border-box; position: relative; aspect-ratio: 1; perspective: 700px; cursor: pointer; border-radius: 10px; }
  .mm-c:focus-visible { outline: 2.5px solid var(--p-yellow); outline-offset: 3px; }
  .mm-in { position: absolute; inset: 0; transform-style: preserve-3d; transition: transform .42s var(--ease); }
  .mm-c.up .mm-in { transform: rotateY(180deg); }
  .mm-f, .mm-b { position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; display: grid; place-items: center; border: 2px solid var(--ill-ink); border-radius: 10px; box-shadow: 0 3px 0 var(--ill-shadow); }
  [data-theme="dark"] .mm-f, [data-theme="dark"] .mm-b { box-shadow: 0 3px 0 rgba(0,0,0,.55); }
  .mm-b { background-color: var(--p-navy); background-image: ${BACK}; background-size: var(--mm-pat) var(--mm-pat); background-position: center; transition: transform .15s var(--ease), box-shadow .15s; }
  .mm-b::before { content: ""; position: absolute; inset: 5px; border-radius: 6px; border: 1.5px solid #F6EBD3; opacity: .85; }
  .mm-b::after { content: ""; width: 38%; aspect-ratio: 1; background: ${EMBLEM} center / contain no-repeat; }
  .mm-c:not(.up):hover .mm-b { transform: translateY(-2px); box-shadow: 0 5px 0 var(--ill-shadow); }
  .mm-c:not(.up):active .mm-in { transform: scale(.96); }
  .mm-f { background: var(--p-paper); transform: rotateY(180deg); overflow: hidden; }
  .mm-f::before { content: ""; position: absolute; width: 74%; aspect-ratio: 1; border-radius: 50%; background: color-mix(in srgb, var(--tint) 20%, var(--p-paper)); }
  .mm-f svg { position: relative; width: 74%; height: 74%; overflow: visible; }
  .mm-c.got .mm-f { border-color: var(--who, var(--ill-ink)); box-shadow: 0 3px 0 var(--ill-shadow), inset 0 0 0 3px var(--who, transparent); }
  .mm-c.got .mm-f svg { animation: bump .4s var(--ease); }
  .mm-c.got { cursor: default; }
  .mm.solo .mm-c.got .mm-f { background: color-mix(in srgb, var(--p-green) 16%, var(--p-paper)); }
  .mm.solo .mm-c.got .mm-f::after { content: ""; position: absolute; right: 5%; top: 5%; width: 18%; aspect-ratio: 1; border-radius: 50%; background: var(--p-green) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M6 12.5l4 4 8-9' fill='none' stroke='white' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / 72% no-repeat; border: 1.5px solid var(--ill-ink); animation: pop .3s var(--ease) .15s both; }
  .mm-c.miss .mm-f { animation: mmShake .35s; }
  @keyframes mmShake { 0%, 100% { transform: rotateY(180deg); } 20%, 60% { transform: rotateY(180deg) translateX(-5px); } 40%, 80% { transform: rotateY(180deg) translateX(5px); } }
  .mm-pl { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; width: 100%; max-width: 560px; }
  .mm-p { display: flex; align-items: center; gap: 8px; padding: 5px 12px 5px 5px; border-radius: 99px; border: 1px solid var(--line); background: var(--surface); font-size: 13.5px; color: var(--muted); transition: border-color .2s, color .2s, box-shadow .2s, transform .2s; }
  .mm-p i { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font-style: normal; font-size: 16px; background: color-mix(in srgb, var(--pc) 22%, var(--surface)); border: 2px solid var(--pc); }
  .mm-p b { font-variant-numeric: tabular-nums; color: var(--ink); font-weight: 650; }
  .mm-p.on { border-color: var(--pc); color: var(--ink); box-shadow: 0 3px 0 var(--pc); transform: translateY(-2px); }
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

      const board = h('div', { class: 'mm board' + (multi ? '' : ' solo'), style: { gridTemplateColumns: `repeat(${cols}, 1fr)`, '--mm-gap': cols > 4 ? 'clamp(6px, 1.8vw, 10px)' : 'clamp(8px, 2.4vw, 14px)', '--mm-pat': cols > 4 ? '18px' : '24px', '--mm-max': `max(280px, min(${cols > 4 ? 560 : rows > 4 ? 400 : 440}px, calc((100svh - ${multi ? 300 : 250}px) * ${(cols / rows).toFixed(3)})))` } });
      const cards = deck.map((s, i) => {
        const c = h('button', { class: 'mm-c', 'aria-label': 'Kaart ' + (i + 1) + ', dicht', onclick: () => flip(i) },
          h('div', { class: 'mm-in' }, h('div', { class: 'mm-b' }), h('div', { class: 'mm-f', style: { '--tint': TINTS[s] }, html: '<svg viewBox="0 0 48 48" stroke="#231F2A" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + SYM[s] + '</svg>' })));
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
