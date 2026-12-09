/* Pig Dice: the example game pack (docs/game-packs.md).
   Runs inside pack.html, a sandboxed frame: no access to Playdeck itself, no network. Everything it needs comes
   from ctx: the seeded dice (ctx.rand), texts in English and Dutch (ctx.T), sound, its own storage and finish(). */
Playdeck.register({
  mount(root, ctx) {
    const T = ctx.T;
    const GOAL = 50;
    const TURNS = 10;
    const FACES = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
    let banked = 0;
    let turn = 1;
    let pot = 0;
    let last = 0;
    let over = false;

    const el = (tag, cls, text) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      return e;
    };
    const style = el('style');
    style.textContent = `
      .pig { width: 100%; max-width: 420px; display: flex; flex-direction: column; gap: 14px; align-items: stretch; text-align: center; }
      .pig h1 { margin: 0; font-size: 24px; }
      .pig .die { font-size: 88px; line-height: 1; min-height: 92px; }
      .pig .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
      .pig .stats b { display: block; font-size: 26px; }
      .pig .stats small { color: var(--muted); }
      .pig .row { display: flex; gap: 10px; justify-content: center; }
      .pig .row .pd-btn { flex: 1; }
      .pig .msg { min-height: 1.4em; margin: 0; font-weight: 700; }
      .pig .best { color: var(--muted); margin: 0; }
    `;
    document.head.appendChild(style);

    const box = el('div', 'pig');
    const title = el('h1', null, T('Pig Dice', 'Varkensdobbelen'));
    const die = el('div', 'die', '🎲');
    die.setAttribute('aria-live', 'polite');
    const stats = el('div', 'stats pd-card');
    const stat = (label) => {
      const s = el('div');
      const b = el('b', null, '0');
      s.append(b, el('small', null, label));
      stats.append(s);
      return b;
    };
    const bankEl = stat(T('Banked', 'Gespaard'));
    const potEl = stat(T('This turn', 'Deze beurt'));
    const turnEl = stat(T('Turn', 'Beurt'));
    const msg = el('p', 'msg', T(`Reach ${GOAL} in ${TURNS} turns.`, `Haal ${GOAL} in ${TURNS} beurten.`));
    const roll = el('button', 'pd-btn primary', T('Roll', 'Gooi'));
    const hold = el('button', 'pd-btn', T('Hold', 'Houden'));
    const row = el('div', 'row');
    row.append(roll, hold);
    const best = ctx.storage.get('best', null);
    const bestEl = el('p', 'best', best ? T(`Best: ${best} turns`, `Record: ${best} beurten`) : '');
    box.append(title, die, stats, msg, row, bestEl);
    root.append(box);

    function draw() {
      bankEl.textContent = String(banked);
      potEl.textContent = String(pot);
      turnEl.textContent = `${Math.min(turn, TURNS)}/${TURNS}`;
      die.textContent = last ? FACES[last] : '🎲';
      hold.disabled = over || pot === 0;
      roll.disabled = over;
    }

    function end(win) {
      over = true;
      draw();
      const turnsUsed = Math.min(turn, TURNS);
      if (win) {
        msg.textContent = T(`You made it in ${turnsUsed} turns!`, `Gelukt in ${turnsUsed} beurten!`);
        const prev = ctx.storage.get('best', null);
        if (!prev || turnsUsed < prev) ctx.storage.set('best', turnsUsed);
        ctx.sound('win');
      } else {
        msg.textContent = T(`Out of turns with ${banked} points.`, `Geen beurten meer, met ${banked} punten.`);
        ctx.sound('lose');
      }
      ctx.finish({ win, score: win ? turnsUsed : banked });
    }

    function nextTurn() {
      pot = 0;
      if (turn >= TURNS) return end(false);
      turn++;
      draw();
    }

    roll.addEventListener('click', () => {
      if (over) return;
      last = 1 + ctx.rand(6);
      if (last === 1) {
        msg.textContent = T('A one! This turn is lost.', 'Een één! Deze beurt is weg.');
        ctx.sound('bad');
        ctx.vibrate(40);
        nextTurn();
      } else {
        pot += last;
        msg.textContent = T('Roll again or hold?', 'Nog eens gooien of houden?');
        ctx.sound('tap');
        draw();
        if (banked + pot >= GOAL) {
          banked += pot;
          pot = 0;
          end(true);
        }
      }
    });
    hold.addEventListener('click', () => {
      if (over || pot === 0) return;
      banked += pot;
      msg.textContent = T(`Banked ${pot}.`, `${pot} gespaard.`);
      ctx.sound('good');
      nextTurn();
    });
    draw();
  },
});
