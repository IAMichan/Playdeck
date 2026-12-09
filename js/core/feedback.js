/* Feedback: toasts, vibration, sound (WebAudio) and confetti. */
(function (App) {
  'use strict';
  const { h } = App;
  /* ---------- feedback ---------- */
  /** Short message at the bottom. Optional action { label, run } adds a button;
      ms === Infinity keeps the toast until the button is used. */
  App.toast = function (msg, ms, action) {
    const box = document.getElementById('toasts');
    const t = h('div', { class: action ? 'toast has-action' : 'toast', role: 'status' }, action ? h('span', { class: 'toast-msg' }, msg) : msg);
    const close = () => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 300);
    };
    if (action) t.appendChild(h('button', { type: 'button', class: 'toast-btn', onclick: () => { close(); action.run(); } }, action.label));
    box.appendChild(t);
    if (ms !== Infinity) setTimeout(close, ms || 1800);
  };
  App.vibrate = function (p) {
    if (App.store.get('haptics', true) && navigator.vibrate) {
      try { navigator.vibrate(p || 8); } catch (e) {}
    }
  };
  let actx = null;
  App.tone = function (freq, dur, type, vol) {
    // Silent under automation (Playwright and other WebDriver tools), so a test run makes no noise in any browser.
    if (!App.store.get('sound', true) || navigator.webdriver) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      const t = actx.currentTime, d = dur || 0.12;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.08, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(actx.destination);
      o.start(t);
      o.stop(t + d + 0.02);
    } catch (e) {}
  };
  App.sfx = {
    tap: () => App.tone(660, 0.05, 'sine', 0.04),
    soft: () => App.tone(420, 0.06, 'triangle', 0.05),
    good: () => { App.tone(660, 0.08, 'sine', 0.06); setTimeout(() => App.tone(990, 0.12, 'sine', 0.06), 70); },
    bad: () => App.tone(180, 0.18, 'square', 0.03),
    win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => App.tone(f, 0.18, 'triangle', 0.07), i * 110)),
    lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => App.tone(f, 0.2, 'triangle', 0.06), i * 140)),
  };

  App.confetti = function () {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = h('canvas', { class: 'confetti' });
    document.body.appendChild(cv);
    const dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    const cols = ['#2B59FF', '#6E56CF', '#18945A', '#F5A524', '#E0383E', '#0891B2'];
    const ps = App.range(110).map(() => ({
      x: innerWidth / 2 + (Math.random() - 0.5) * 120, y: innerHeight * 0.35,
      vx: (Math.random() - 0.5) * 12, vy: -Math.random() * 12 - 4,
      w: 5 + Math.random() * 5, h: 8 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
      c: cols[App.rand(cols.length)],
    }));
    let f = 0;
    (function loop() {
      g.clearRect(0, 0, innerWidth, innerHeight);
      ps.forEach((p) => {
        p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c;
        g.globalAlpha = Math.max(0, 1 - f / 140); g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); g.restore();
      });
      if (++f < 140) requestAnimationFrame(loop);
      else cv.remove();
    })();
  };

})(window.App);
