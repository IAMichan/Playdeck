/* Game-context: de enige API die een spel nodig heeft.
   - lifecycle: on/interval/timeout/loop/keys worden automatisch opgeruimd
   - toeval:    ctx.rng (seeded), ctx.rand/pick/shuffle gebruiken die ook
   - modus:     ctx.mode ('solo' | 'daily' | 'duel' | 'level' | 'local' | 'nearby' | 'online'), ctx.session
   - opties:    ctx.option()/ctx.optionSeg() (vergrendeld in dagelijks/duel)
   - einde:     ctx.finish({ win, score }) regelt XP, records, duel en eindscherm
   Zie README.md voor het volledige contract. */
(function (App) {
  'use strict';
  const { h, append } = App;
  /* ---------- game context ---------- */
  App.makeContext = function (game, root, hooks) {
    const cleanups = [];
    const key = (k) => App.profile.key('g:' + game.id + ':' + k);
    const session = hooks.session || { mode: 'solo' };
    const seed = session.seed != null ? session.seed >>> 0 : App.randomSeed();
    const rng = App.makeRng(seed);
    const locked = session.options || null; // dagelijks/duel: opties liggen vast
    const usedOptions = {};
    const saveKey = session.mode === 'solo' || !session.mode ? 'save' : session.mode === 'daily' ? 'save:daily:' + session.date : session.mode === 'level' ? 'save:level:' + session.level : null;
    let finished = false;
    const ctx = {
      game, root, h, svg: App.svg, icon: App.icon,
      session, mode: session.mode || 'solo', seed, rng, locked: !!locked,
      players: session.players || null, net: session.net || null,
      rand: rng.int, pick: rng.pick, range: App.range, shuffle: rng.shuffle,
      fmtTime: App.fmtTime, toast: App.toast, sfx: App.sfx, vibrate: App.vibrate, tone: App.tone,
      css: App.cssVar,
      cleanup(fn) { cleanups.push(fn); },
      on(target, ev, fn, o) { target.addEventListener(ev, fn, o); cleanups.push(() => target.removeEventListener(ev, fn, o)); },
      interval(fn, ms) { const id = setInterval(fn, ms); cleanups.push(() => clearInterval(id)); return id; },
      timeout(fn, ms) { const id = setTimeout(fn, ms); cleanups.push(() => clearTimeout(id)); return id; },
      loop(fn) {
        let id, last = performance.now(), alive = true;
        const step = (t) => { if (!alive) return; const dt = Math.min(0.05, (t - last) / 1000); last = t; fn(dt, t); id = requestAnimationFrame(step); };
        id = requestAnimationFrame(step);
        const stop = () => { alive = false; cancelAnimationFrame(id); };
        cleanups.push(stop);
        return stop;
      },
      keys(fn) { ctx.on(window, 'keydown', (e) => { if (e.target.tagName === 'INPUT' || document.querySelector('.modal-bg')) return; fn(e); }); },
      setting(k, d) { return App.store.get(key('set:' + k), d); },
      setSetting(k, v) { App.store.set(key('set:' + k), v); },
      /** Optie die in dagelijks/duel vastligt; anders de bewaarde voorkeur. */
      option(k, d) {
        // vergrendeld (dagelijks/duel/level): wat niet vastligt krijgt de standaardwaarde, zodat iedereen hetzelfde speelt
        const v = locked ? (k in locked ? locked[k] : d) : App.store.get(key('set:' + k), d);
        usedOptions[k] = v;
        return v;
      },
      /** Segmented control voor een optie. Vergrendeld: een vast label. Wijzigen herstart het spel. */
      optionSeg(k, options, d) {
        const v = ctx.option(k, d);
        if (locked) {
          const o = options.find((x) => (Array.isArray(x) ? x[0] : x) === v);
          return h('div', { class: 'seg locked' }, h('button', { class: 'active', disabled: true }, App.icon('lock'), Array.isArray(o) ? o[1] : String(v)));
        }
        return ctx.seg(options, v, (nv) => { App.store.set(key('set:' + k), nv); ctx.clearSave(); ctx.restart(); });
      },
      get options() { return Object.assign({}, usedOptions); },
      save(state) { if (saveKey) App.store.set(key(saveKey), state); },
      load() { return saveKey ? App.store.get(key(saveKey), null) : null; },
      clearSave() { if (saveKey) App.store.del(key(saveKey)); },
      best(k) { return App.store.get(key('best:' + k), null); },
      setBest(k, v, mode) {
        const cur = ctx.best(k);
        const better = cur == null || (mode === 'min' ? v < cur : v > cur);
        if (better) App.store.set(key('best:' + k), v);
        return better;
      },
      stat(k, d) { return App.store.get(key('stat:' + k), d); },
      setStat(k, v) { App.store.set(key('stat:' + k), v); },
      restart() { hooks.restart(); },
      onRestart: null,
      bar(items) {
        const els = {};
        const el = h('div', { class: 'g-bar' }, items.map((it) => {
          const b = h('b', null, it.value == null ? '–' : it.value);
          els[it.key] = b;
          return h('div', { class: 'stat' + (it.hl ? ' hl' : '') }, h('span', null, it.label), b);
        }));
        el.set = (k, v) => { if (els[k]) els[k].textContent = v; };
        el.label = (k, v) => { if (els[k]) els[k].previousSibling.textContent = v; };
        return el;
      },
      seg(options, value, onChange) {
        const el = h('div', { class: 'seg', role: 'tablist' });
        const btns = options.map((o) => {
          const [v, label] = Array.isArray(o) ? o : [o, o];
          const b = h('button', { class: v === value ? 'active' : '', onclick: () => {
            btns.forEach((x) => x.classList.remove('active'));
            b.classList.add('active');
            el.value = v;
            onChange(v);
          } }, label);
          return b;
        });
        el.value = value;
        append(el, btns);
        return el;
      },
      toggle(label, checked, onChange) {
        const input = h('input', { type: 'checkbox', checked, onchange: () => onChange(input.checked) });
        return h('label', { class: 'toggle' }, input, h('i'), label);
      },
      btn(label, onClick, cls, iconName) {
        return h('button', { class: 'btn sm ' + (cls || ''), onclick: onClick }, iconName ? App.icon(iconName) : null, label);
      },
      timer(onTick) {
        let start = 0, acc = 0, running = false, id = null;
        const t = {
          get() { return Math.floor((acc + (running ? performance.now() - start : 0)) / 1000); },
          start() { if (running) return; running = true; start = performance.now(); id = setInterval(() => onTick && onTick(t.get()), 250); onTick && onTick(t.get()); },
          stop() { if (!running) return; acc += performance.now() - start; running = false; clearInterval(id); },
          reset(sec) { t.stop(); acc = (sec || 0) * 1000; onTick && onTick(t.get()); },
          get running() { return running; },
        };
        cleanups.push(() => t.stop());
        const vis = () => { if (document.hidden && running) { t.stop(); t._paused = true; } else if (!document.hidden && t._paused) { t._paused = false; t.start(); } };
        ctx.on(document, 'visibilitychange', vis);
        return t;
      },
      /** Rond een potje af. score: getal in de eenheid van game.score (tijd in seconden, punten, zetten).
          De shell regelt geluid, XP, records, prestaties, dagelijks/duel en het eindscherm. */
      finish(o) {
        if (finished) return;
        finished = true;
        o = Object.assign({}, o || {});
        o.options = Object.assign({}, usedOptions, o.options);
        return hooks.finish(o);
      },
      /** @deprecated gebruik finish(); blijft werken voor oudere spellen. */
      end(o) { return ctx.finish(o); },
      get finished() { return finished; },
      /** Voor spellen met meerdere potjes in één sessie (bordspellen): staat een nieuwe finish() toe. */
      finishedReset() { finished = false; },
      canvas(w, hgt, parent) {
        const wrap = h('div', { class: 'canvas-wrap' });
        const cv = h('canvas');
        wrap.appendChild(cv);
        (parent || root).appendChild(wrap);
        const g = cv.getContext('2d');
        const fit = () => {
          const dpr = Math.min(3, devicePixelRatio || 1);
          cv.width = w * dpr; cv.height = hgt * dpr;
          g.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        fit();
        cv.style.aspectRatio = w + ' / ' + hgt;
        // convert client coords to logical coords
        const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * hgt }; };
        return { wrap, cv, g, w, h: hgt, pt };
      },
      swipe(el, fn) {
        let sx = 0, sy = 0, active = false;
        ctx.on(el, 'pointerdown', (e) => { sx = e.clientX; sy = e.clientY; active = true; });
        ctx.on(el, 'pointerup', (e) => {
          if (!active) return; active = false;
          const dx = e.clientX - sx, dy = e.clientY - sy;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return fn(null, e);
          fn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up', e);
        });
        ctx.on(el, 'pointercancel', () => (active = false));
      },
    };
    ctx._cleanup = () => { while (cleanups.length) { try { cleanups.pop()(); } catch (e) { console.error(e); } } };
    return ctx;
  };
})(window.App);
