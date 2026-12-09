/* The Playdeck game kit: the part of every game made with Build with AI that should not be written again each time.

   A model that writes a whole game from nothing spends most of its words (and makes most of its mistakes) on the
   same plumbing: fitting a canvas to any screen, a steady game loop, touch and keyboard controls, sound, a start and
   a game over screen, the best score. The kit does all of that, tested once, with Playdeck's look; the model writes
   only the game itself, so even a small free model gets the controls, screens and polish right.

   How it gets into a game: the model writes <script src="kit.js"></script> in the <head> (prompt.js documents the
   API). The function replaces that tag with the kit's source on one line (expandKit), so a version in the app is one
   complete HTML file that runs anywhere, and the game's line numbers stay as the model wrote them. Before a game goes
   back to a model the kit is folded back into the tag (collapseKit): the model never sees or edits it, and the next
   change brings the newest kit along.

   The function kit() runs in the game's page (sandbox.html), never on the server; it is a function here so it is
   linted and tested like the rest. */

export const KIT_VERSION = 1;
export const KIT_TAG = '<script src="kit.js"></script>';

function kit(window) {
  'use strict';
  const document = window.document;
  if (window.Kit) return;

  /* ---------- words on the kit's own screens, in the game's language (<html lang>) ---------- */
  const WORDS = {
    en: { play: 'Play', again: 'Play again', best: 'Best', score: 'Score', over: 'Game over', win: 'You win!', paused: 'Paused', resume: 'Continue', newBest: 'New best!', level: 'Level', pause: 'Pause', sound: 'Sound', broke: 'Oops, the game hit an error.' },
    nl: { play: 'Spelen', again: 'Nog een keer', best: 'Record', score: 'Score', over: 'Game over', win: 'Gewonnen!', paused: 'Gepauzeerd', resume: 'Verder', newBest: 'Nieuw record!', level: 'Level', pause: 'Pauze', sound: 'Geluid', broke: 'Oeps, het spel liep vast op een fout.' },
    de: { play: 'Spielen', again: 'Nochmal', best: 'Rekord', score: 'Punkte', over: 'Game over', win: 'Gewonnen!', paused: 'Pause', resume: 'Weiter', newBest: 'Neuer Rekord!', level: 'Level', pause: 'Pause', sound: 'Ton', broke: 'Hoppla, im Spiel ist ein Fehler aufgetreten.' },
    fr: { play: 'Jouer', again: 'Rejouer', best: 'Record', score: 'Score', over: 'Partie terminée', win: 'Gagné !', paused: 'Pause', resume: 'Continuer', newBest: 'Nouveau record !', level: 'Niveau', pause: 'Pause', sound: 'Son', broke: 'Oups, le jeu a rencontré une erreur.' },
    es: { play: 'Jugar', again: 'Otra vez', best: 'Récord', score: 'Puntos', over: 'Fin del juego', win: '¡Ganaste!', paused: 'Pausa', resume: 'Seguir', newBest: '¡Nuevo récord!', level: 'Nivel', pause: 'Pausa', sound: 'Sonido', broke: 'Uy, el juego tuvo un error.' },
  };
  const lang = String(document.documentElement.getAttribute('lang') || navigator.language || 'en').slice(0, 2).toLowerCase();
  const words = Object.assign({}, WORDS.en, WORDS[lang] || {});

  const COLORS = { paper: '#F4ECDD', ink: '#231F2A', white: '#FFFDF7', yellow: '#F2C641', red: '#D6453D', orange: '#EE8E33', green: '#4E9F5E', teal: '#2E9C9A', blue: '#3A78C9', purple: '#7B5CC8', pink: '#E0679A', sky: '#9CD3E8', grass: '#8CC46B' };
  const FONT = 'ui-rounded, "SF Pro Rounded", "Nunito", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
  const touchy = () => { try { return window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window; } catch { return false; } };

  /* ---------- small helpers ---------- */
  const rand = (a, b) => (b === undefined ? Math.random() * (a === undefined ? 1 : a) : a + Math.random() * (b - a));
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const shuffle = (list) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  const angle = (x1, y1, x2, y2) => Math.atan2(y2 - y1, x2 - x1);
  /** Overlap of two shapes: { x, y, w, h } boxes (x, y = top left) or { x, y, r } circles (x, y = centre). */
  function hit(a, b) {
    if (!a || !b) return false;
    const ac = a.r != null, bc = b.r != null;
    if (ac && bc) return dist(a.x, a.y, b.x, b.y) < a.r + b.r;
    if (!ac && !bc) return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const c = ac ? a : b, r = ac ? b : a;
    const nx = clamp(c.x, r.x, r.x + r.w), ny = clamp(c.y, r.y, r.y + r.h);
    return (c.x - nx) * (c.x - nx) + (c.y - ny) * (c.y - ny) < c.r * c.r;
  }
  const ease = {
    linear: (t) => t,
    inQuad: (t) => t * t,
    outQuad: (t) => t * (2 - t),
    inOutQuad: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    outBack: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    outElastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
    outBounce: (t) => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
  };
  function load(key, fallback) {
    try { const v = window.localStorage.getItem('kit:' + key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
  }
  function save(key, value) {
    try { window.localStorage.setItem('kit:' + key, JSON.stringify(value)); } catch { /* full or blocked: not worth breaking the game */ }
  }

  /* ---------- sound: everything synthesised, no files ---------- */
  let actx = null, master = null, noiseBuf = null, gestured = false, muted = !!load('muted', false);
  const lastSfx = {};
  function audio() {
    if (!gestured) return null;
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { actx = new AC(); master = actx.createGain(); master.gain.value = muted ? 0 : 0.55; master.connect(actx.destination); } catch { actx = null; return null; }
    }
    if (actx.state === 'suspended') { try { actx.resume().catch(() => {}); } catch { /* not now */ } }
    return actx;
  }
  const unlock = () => { gestured = true; audio(); };
  ['pointerdown', 'keydown', 'touchend'].forEach((t) => window.addEventListener(t, unlock, { capture: true, passive: true }));
  function tone(freq, dur, o) {
    o = o || {};
    const ac = audio();
    if (!ac || muted) return;
    dur = dur || 0.12;
    const t = ac.currentTime + (o.delay || 0);
    const osc = ac.createOscillator(), g = ac.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(Math.max(20, freq), t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    const v = o.vol == null ? 0.25 : o.vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(o.out || master);
    osc.start(t); osc.stop(t + dur + 0.03);
  }
  function noise(dur, o) {
    o = o || {};
    const ac = audio();
    if (!ac || muted) return;
    dur = dur || 0.2;
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = ac.currentTime + (o.delay || 0);
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noiseBuf; src.loop = true;
    f.type = o.filter || 'lowpass';
    f.frequency.setValueAtTime(o.freq || 1200, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t + dur);
    const v = o.vol == null ? 0.3 : o.vol;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + dur + 0.03);
  }
  const notes = (list, step, type, vol) => list.forEach((f, i) => tone(f, step * 1.6, { delay: i * step, type: type || 'square', vol: vol || 0.18 }));
  const SFX = {
    jump: () => tone(300, 0.2, { to: 760, vol: 0.16 }),
    coin: () => { tone(988, 0.07, { vol: 0.16 }); tone(1319, 0.16, { delay: 0.06, vol: 0.16 }); },
    pickup: () => notes([660, 880, 1100], 0.04, 'triangle', 0.22),
    hit: () => { noise(0.14, { freq: 1600, to: 300, vol: 0.35 }); tone(200, 0.14, { to: 70, type: 'sawtooth', vol: 0.18 }); },
    hurt: () => { tone(420, 0.25, { to: 110, type: 'sawtooth', vol: 0.22 }); noise(0.12, { freq: 900, vol: 0.2 }); },
    explode: () => { noise(0.6, { freq: 900, to: 60, vol: 0.55 }); tone(110, 0.4, { to: 40, type: 'sine', vol: 0.35 }); },
    shoot: () => tone(1100, 0.1, { to: 260, vol: 0.12 }),
    laser: () => tone(1500, 0.14, { to: 180, type: 'sawtooth', vol: 0.1 }),
    power: () => notes([523, 659, 784, 1047, 1319], 0.05, 'square', 0.15),
    bounce: () => tone(240, 0.1, { to: 520, type: 'sine', vol: 0.3 }),
    pop: () => tone(520, 0.07, { to: 1100, type: 'sine', vol: 0.3 }),
    click: () => tone(700, 0.04, { type: 'triangle', vol: 0.22 }),
    select: () => tone(880, 0.06, { type: 'triangle', vol: 0.22 }),
    tick: () => tone(1500, 0.025, { vol: 0.07 }),
    whoosh: () => noise(0.28, { freq: 3000, to: 400, vol: 0.2, filter: 'bandpass' }),
    correct: () => { tone(660, 0.09, { type: 'triangle', vol: 0.25 }); tone(990, 0.18, { delay: 0.08, type: 'triangle', vol: 0.25 }); },
    wrong: () => { tone(220, 0.12, { type: 'sawtooth', vol: 0.15 }); tone(180, 0.22, { delay: 0.1, type: 'sawtooth', vol: 0.15 }); },
    levelup: () => notes([392, 523, 659, 784, 1047], 0.07, 'square', 0.15),
    win: () => notes([523, 659, 784, 1047, 784, 1047], 0.09, 'square', 0.15),
    lose: () => { tone(392, 0.2, { type: 'triangle', vol: 0.3 }); tone(311, 0.2, { delay: 0.18, type: 'triangle', vol: 0.3 }); tone(247, 0.45, { delay: 0.36, type: 'triangle', vol: 0.3, to: 180 }); },
    start: () => notes([392, 523, 784], 0.06, 'square', 0.14),
  };
  /** Play a sound by name (Kit.sounds lists them), at most once per 35 ms each so a busy frame doesn't roar. */
  function sfx(name) {
    const fn = SFX[name];
    if (!fn) return;
    const now = window.performance.now();
    if (lastSfx[name] && now - lastSfx[name] < 35) return;
    lastSfx[name] = now;
    try { fn(); } catch { /* sound is never worth an error */ }
  }

  /* background music: a short generated loop; Kit.music('happy' | 'calm' | 'tense' | 'spooky') or Kit.music(false) */
  const SCALES = { happy: [0, 2, 4, 7, 9], calm: [0, 3, 5, 7, 10], tense: [0, 1, 3, 7, 8], spooky: [0, 1, 6, 7, 10] };
  const ROOTS = { happy: 262, calm: 220, tense: 196, spooky: 185 };
  let musicStyle = null, musicTimer = null, musicStep = 0, musicNext = 0, musicGain = null, musicPattern = null;
  function music(style) {
    musicStyle = style && SCALES[style] ? style : style ? 'happy' : null;
    if (!musicStyle) { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } return; }
    const sc = SCALES[musicStyle];
    musicPattern = [];
    for (let i = 0; i < 16; i++) musicPattern.push(Math.random() < 0.7 ? sc[Math.floor(Math.random() * sc.length)] + (Math.random() < 0.25 ? 12 : 0) : null);
    if (musicTimer) return;
    musicTimer = setInterval(() => {
      const ac = audio();
      if (!ac || muted || !musicStyle || !playing()) { musicNext = 0; return; }
      if (!musicGain) { musicGain = ac.createGain(); musicGain.gain.value = 0.35; musicGain.connect(master); }
      const beat = musicStyle === 'calm' || musicStyle === 'spooky' ? 0.3 : musicStyle === 'tense' ? 0.16 : 0.2;
      if (musicNext < ac.currentTime) musicNext = ac.currentTime + 0.05;
      while (musicNext < ac.currentTime + 0.25) {
        const root = ROOTS[musicStyle], i = musicStep % 16, bar = Math.floor(musicStep / 16) % 4;
        const shift = [0, 5, 7, 3][bar];
        const delay = musicNext - ac.currentTime;
        if (i % 4 === 0) tone(root / 2 * Math.pow(2, shift / 12), beat * 1.8, { delay, type: 'triangle', vol: 0.22, out: musicGain });
        const n = musicPattern[i];
        if (n != null) tone(root * Math.pow(2, (n + shift) / 12), beat * 0.9, { delay, type: musicStyle === 'calm' ? 'sine' : 'square', vol: 0.07, out: musicGain });
        musicStep++; musicNext += beat;
      }
    }, 90);
  }
  function setMuted(m) {
    muted = !!m;
    save('muted', muted);
    if (master && actx) master.gain.setTargetAtTime(muted ? 0 : 0.55, actx.currentTime, 0.02);
    if (soundBtn) { soundBtn.textContent = muted ? '🔇' : '🔊'; soundBtn.setAttribute('aria-pressed', String(!muted)); }
  }

  /* ---------- styles ---------- */
  const CSS = `
html,body{margin:0;width:100%;height:100%;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;overscroll-behavior:none;-webkit-touch-callout:none}
.kit-canvas{position:fixed;left:0;top:0;width:100%;height:100%;display:block}
.kit-root{position:fixed;overflow:hidden;font-family:${FONT};color:${COLORS.ink}}
.kit-root.kit-over-canvas{pointer-events:none}.kit-root.kit-over-canvas>*{pointer-events:auto}
.kit-fx{position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:8}
.kit-hud{position:fixed;z-index:10;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:8px;box-sizing:border-box;pointer-events:none;font:800 18px/1 ${FONT};color:${COLORS.ink}}
.kit-hud[hidden],.kit-controls[hidden],.kit-screen[hidden]{display:none}
.kit-hud-l,.kit-hud-r{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.kit-pill{background:rgba(255,253,247,.9);border:2.5px solid ${COLORS.ink};border-radius:999px;padding:5px 11px;white-space:nowrap;box-shadow:0 2px 0 ${COLORS.ink}}
.kit-pill:empty{display:none}
.kit-icon{pointer-events:auto;width:40px;height:40px;border-radius:50%;border:2.5px solid ${COLORS.ink};background:rgba(255,253,247,.9);box-shadow:0 2px 0 ${COLORS.ink};font-size:18px;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;color:${COLORS.ink}}
.kit-icon:active{transform:translateY(2px);box-shadow:none}
.kit-screen{position:fixed;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;background:rgba(35,31,42,.5);font-family:${FONT}}
.kit-card{background:${COLORS.white};color:${COLORS.ink};border:3px solid ${COLORS.ink};border-radius:24px;box-shadow:0 7px 0 ${COLORS.ink};padding:22px 22px 24px;width:min(380px,100%);max-height:100%;overflow:auto;box-sizing:border-box;text-align:center;display:flex;flex-direction:column;align-items:center;gap:12px;animation:kit-in .35s cubic-bezier(.2,1.4,.4,1)}
.kit-icon-big{font-size:clamp(44px,13vw,68px);line-height:1;animation:kit-bob 1.6s ease-in-out infinite}
.kit-title{margin:0;font:900 clamp(26px,8vw,40px)/1.05 ${FONT};letter-spacing:-.01em}
.kit-how{margin:0;font:600 16px/1.35 ${FONT};opacity:.85;max-width:32ch}
.kit-stats{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.kit-stat{border:2.5px solid ${COLORS.ink};border-radius:14px;padding:6px 14px;min-width:70px;background:${COLORS.paper}}
.kit-stat small{display:block;font:700 12px/1.2 ${FONT};text-transform:uppercase;letter-spacing:.06em;opacity:.7}
.kit-stat b{display:block;font:900 26px/1.15 ${FONT}}
.kit-badge{background:${COLORS.yellow};border:2.5px solid ${COLORS.ink};border-radius:999px;padding:3px 12px;font:800 14px/1.3 ${FONT};transform:rotate(-3deg)}
.kit-play{font:900 21px/1 ${FONT};color:${COLORS.ink};background:${COLORS.yellow};border:3px solid ${COLORS.ink};border-radius:999px;box-shadow:0 5px 0 ${COLORS.ink};padding:15px 34px;min-width:170px;cursor:pointer;margin-top:4px;transition:transform .08s}
.kit-play:hover{filter:brightness(1.05)}
.kit-play:active{transform:translateY(4px);box-shadow:0 1px 0 ${COLORS.ink}}
.kit-play:focus-visible,.kit-icon:focus-visible{outline:3px solid ${COLORS.blue};outline-offset:3px}
.kit-play:disabled{opacity:.6}
.kit-keys{margin:0;font:600 13px/1.3 ${FONT};opacity:.6}
.kit-controls{position:fixed;left:0;right:0;bottom:0;z-index:15;pointer-events:none;display:flex;justify-content:space-between;align-items:flex-end;padding:0 max(14px,env(safe-area-inset-left)) max(14px,env(safe-area-inset-bottom));box-sizing:border-box}
.kit-pad{display:flex;gap:12px;align-items:flex-end}
.kit-btn{pointer-events:auto;width:72px;height:72px;border-radius:50%;background:rgba(255,253,247,.82);border:3px solid ${COLORS.ink};box-shadow:0 4px 0 ${COLORS.ink};font:900 26px/1 ${FONT};color:${COLORS.ink};display:flex;align-items:center;justify-content:center;touch-action:none;-webkit-user-select:none;user-select:none;box-sizing:border-box}
.kit-btn.kit-on{transform:translateY(3px);box-shadow:0 1px 0 ${COLORS.ink};background:${COLORS.yellow}}
.kit-btn.kit-a{width:84px;height:84px;background:rgba(242,198,65,.9)}
.kit-btn.kit-b{background:rgba(156,211,232,.92)}
.kit-dpad{display:grid;grid-template-columns:58px 58px 58px;grid-template-rows:58px 58px 58px;gap:2px}
.kit-dpad .kit-btn{width:58px;height:58px;border-radius:16px;font-size:22px}
.kit-stick{pointer-events:auto;position:relative;width:128px;height:128px;border-radius:50%;background:rgba(255,253,247,.55);border:3px solid ${COLORS.ink};touch-action:none;box-sizing:border-box}
.kit-knob{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:${COLORS.yellow};border:3px solid ${COLORS.ink};box-shadow:0 3px 0 ${COLORS.ink};box-sizing:border-box}
.kit-crash{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:40;background:${COLORS.white};border:3px solid ${COLORS.ink};border-radius:16px;padding:10px 16px;font:700 15px/1.3 ${FONT};color:${COLORS.ink};box-shadow:0 4px 0 ${COLORS.ink};max-width:90vw;text-align:center}
@keyframes kit-in{from{transform:scale(.85) translateY(12px);opacity:0}to{transform:none;opacity:1}}
@keyframes kit-bob{50%{transform:translateY(-6px) rotate(-4deg)}}
@media (prefers-reduced-motion: reduce){.kit-card,.kit-icon-big{animation:none}}
`;

  /* ---------- the one game ---------- */
  let cfg = null, g = null, canvas = null, ctx = null, root = null, fx = null, hud = null, screen = null, controls = null, soundBtn = null, pauseBtn = null;
  let state = 'loading', started = false, crashed = false, raf = 0, last = 0, endAt = 0, freezeLeft = 0;
  const view = { W: 0, H: 0, dpr: 1, scale: 1, ox: 0, oy: 0, reserve: 0 };
  const playing = () => state === 'play' || state === 'ending';

  /* input state */
  const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'action', KeyZ: 'action', KeyJ: 'action', Enter: 'action', KeyX: 'action2', KeyK: 'action2', ShiftLeft: 'action2', ShiftRight: 'action2' };
  const ACTIONS = ['left', 'right', 'up', 'down', 'action', 'action2'];
  const held = {}, hitNow = {}, keyHeld = {}, keyHit = {};
  const sources = {}; // action -> Set of things holding it (keys, buttons, the stick, the pad)
  const stick = { x: 0, y: 0 };
  const pointer = { x: 0, y: 0, down: false, justDown: false, justUp: false, startX: 0, startY: 0, dx: 0, dy: 0, id: null };
  const pointers = new Map();
  let taps = [], swipe = null, swipeFrom = null, padHeld = new Set();
  function press(action, src) {
    if (!sources[action]) sources[action] = new Set();
    if (!sources[action].size) hitNow[action] = true;
    sources[action].add(src);
    held[action] = true;
  }
  function release(action, src) {
    if (!sources[action]) return;
    sources[action].delete(src);
    held[action] = sources[action].size > 0;
  }
  function releaseAll() {
    ACTIONS.forEach((a) => { if (sources[a]) sources[a].clear(); held[a] = false; });
    for (const k in keyHeld) keyHeld[k] = false;
    stick.x = stick.y = 0;
    pointer.down = false;
    pointers.clear();
    document.querySelectorAll('.kit-btn.kit-on').forEach((b) => b.classList.remove('kit-on'));
  }
  function clearFrameInput() {
    for (const k in hitNow) hitNow[k] = false;
    for (const k in keyHit) keyHit[k] = false;
    taps = []; swipe = null;
    pointer.justDown = pointer.justUp = false;
  }
  const toGame = (cx, cy) => ({ x: (cx - view.ox) / view.scale, y: (cy - view.oy) / view.scale });

  function onKeyDown(e) {
    const code = e.code || e.key;
    if (state === 'title' || state === 'over') {
      if ((code === 'Enter' || code === 'Space') && !e.repeat) { e.preventDefault(); const b = screen && screen.querySelector('.kit-play:not(:disabled)'); if (b) b.click(); }
      return;
    }
    if (state === 'paused') { if ((code === 'Enter' || code === 'Space' || code === 'Escape' || code === 'KeyP') && !e.repeat) { e.preventDefault(); resume(); } return; }
    if ((code === 'Escape' || code === 'KeyP') && state === 'play' && cfg.pause !== false) { e.preventDefault(); pause(); return; }
    if (!keyHeld[code] && !e.repeat) keyHit[code] = true;
    keyHeld[code] = true;
    if (e.key && e.key.length === 1) { const k = 'Key:' + e.key.toLowerCase(); if (!keyHeld[k]) keyHit[k] = true; keyHeld[k] = true; }
    const a = KEYS[code];
    if (a) { if (!e.repeat) press(a, 'key:' + code); if (e.target === document.body || e.target === canvas) e.preventDefault(); }
  }
  function onKeyUp(e) {
    const code = e.code || e.key;
    keyHeld[code] = false;
    if (e.key && e.key.length === 1) keyHeld['Key:' + e.key.toLowerCase()] = false;
    const a = KEYS[code];
    if (a) release(a, 'key:' + code);
  }
  function inGameTarget(e) { return e.target === canvas || e.target === document.body || e.target === document.documentElement || (fx && e.target === fx); }
  function onPointerDown(e) {
    if (!playing() || !inGameTarget(e)) return;
    const p = toGame(e.clientX, e.clientY);
    pointers.set(e.pointerId, p);
    taps.push({ x: p.x, y: p.y, id: e.pointerId });
    if (pointer.id == null || !pointer.down) {
      Object.assign(pointer, { x: p.x, y: p.y, down: true, justDown: true, startX: p.x, startY: p.y, dx: 0, dy: 0, id: e.pointerId });
      swipeFrom = { x: e.clientX, y: e.clientY, t: window.performance.now(), done: false };
    }
    if (cfg.controls === 'tap') press('action', 'tap:' + e.pointerId);
    try { if (e.target.setPointerCapture) e.target.setPointerCapture(e.pointerId); } catch { /* fine */ }
    if (e.pointerType !== 'mouse' && e.cancelable) e.preventDefault(); // a mouse click must still focus the frame for the keys
  }
  function onPointerMove(e) {
    const p = toGame(e.clientX, e.clientY);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
    if (e.pointerId === pointer.id || (!pointer.down && e.pointerType === 'mouse')) {
      pointer.x = p.x; pointer.y = p.y;
      if (pointer.down) { pointer.dx = p.x - pointer.startX; pointer.dy = p.y - pointer.startY; }
    }
    if (swipeFrom && !swipeFrom.done && e.pointerId === pointer.id) {
      const dx = e.clientX - swipeFrom.x, dy = e.clientY - swipeFrom.y;
      if (Math.hypot(dx, dy) > 36) { swipe = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); swipeFrom.done = true; }
    }
  }
  function onPointerUp(e) {
    pointers.delete(e.pointerId);
    release('action', 'tap:' + e.pointerId);
    if (e.pointerId === pointer.id) {
      const p = toGame(e.clientX, e.clientY);
      pointer.x = p.x; pointer.y = p.y; pointer.down = false; pointer.justUp = true; pointer.id = null;
      swipeFrom = null;
    }
  }

  /* gamepads */
  let padsSeen = false; // only ask for gamepads once one connected: Safari logs an error for every question in a sandbox
  window.addEventListener('gamepadconnected', () => { padsSeen = true; });
  function pollPads() {
    if (!padsSeen) return;
    let pads = [];
    try { pads = (navigator.getGamepads && navigator.getGamepads()) || []; } catch { return; }
    const now = new Set();
    for (const p of pads) {
      if (!p) continue;
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0, b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
      if (ax < -0.4 || b(14)) now.add('left');
      if (ax > 0.4 || b(15)) now.add('right');
      if (ay < -0.4 || b(12)) now.add('up');
      if (ay > 0.4 || b(13)) now.add('down');
      if (b(0)) now.add('action');
      if (b(1) || b(2)) now.add('action2');
      if (b(9) && !padHeld.has('start')) { if (state === 'title' || state === 'over') { const btn = screen && screen.querySelector('.kit-play:not(:disabled)'); if (btn) btn.click(); } else if (state === 'play') pause(); else if (state === 'paused') resume(); }
      if (b(9)) now.add('start');
      if (Math.abs(ax) > 0.2 || Math.abs(ay) > 0.2) { stick.x = ax; stick.y = ay; }
    }
    padHeld.forEach((a) => { if (!now.has(a) && a !== 'start') release(a, 'pad'); });
    now.forEach((a) => { if (!padHeld.has(a) && a !== 'start') press(a, 'pad'); });
    padHeld = now;
  }

  /* ---------- on-screen controls (touch screens only) ---------- */
  const CONTROL_MODES = ['lr', 'dpad', 'joystick', 'tap', 'none'];
  function holdButton(el, action) {
    const on = (e) => { e.preventDefault(); gestured = true; if (!playing()) return; el.classList.add('kit-on'); press(action, el); try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } };
    const off = () => { el.classList.remove('kit-on'); release(action, el); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('lostpointercapture', off);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    return el;
  }
  function btn(action, label, cls) {
    const b = Object.assign(document.createElement('div'), { className: 'kit-btn ' + (cls || ''), textContent: label });
    b.setAttribute('role', 'button');
    b.setAttribute('aria-label', action);
    return holdButton(b, action);
  }
  function makeStick() {
    const base = Object.assign(document.createElement('div'), { className: 'kit-stick' });
    const knob = Object.assign(document.createElement('div'), { className: 'kit-knob' });
    base.appendChild(knob);
    let id = null;
    const set = (e) => {
      const r = base.getBoundingClientRect(), R = r.width / 2;
      let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
      const m = Math.hypot(x, y);
      if (m > 1) { x /= m; y /= m; }
      stick.x = x; stick.y = y;
      knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`;
      const dead = 0.35;
      [['left', x < -dead], ['right', x > dead], ['up', y < -dead], ['down', y > dead]].forEach(([a, on]) => {
        if (!on) release(a, base);
        else if (!(sources[a] && sources[a].has(base))) press(a, base);
      });
    };
    const end = () => { id = null; stick.x = stick.y = 0; knob.style.transform = ''; ['left', 'right', 'up', 'down'].forEach((a) => release(a, base)); };
    base.addEventListener('pointerdown', (e) => { e.preventDefault(); gestured = true; if (!playing()) return; id = e.pointerId; try { base.setPointerCapture(id); } catch { /* fine */ } set(e); });
    base.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
    return base;
  }
  function buildControls() {
    const mode = cfg.controls;
    if (!touchy() || mode === 'tap' || mode === 'none') return null;
    const el = Object.assign(document.createElement('div'), { className: 'kit-controls' });
    const left = Object.assign(document.createElement('div'), { className: 'kit-pad' });
    const right = Object.assign(document.createElement('div'), { className: 'kit-pad' });
    if (mode === 'lr') { left.append(btn('left', '◀'), btn('right', '▶')); }
    else if (mode === 'dpad') {
      const pad = Object.assign(document.createElement('div'), { className: 'kit-dpad' });
      const cell = () => document.createElement('span');
      pad.append(cell(), btn('up', '▲'), cell(), btn('left', '◀'), cell(), btn('right', '▶'), cell(), btn('down', '▼'), cell());
      left.append(pad);
    } else if (mode === 'joystick') left.append(makeStick());
    const labels = cfg.buttons || {};
    if (labels.action2) right.append(btn('action2', labels.action2, 'kit-b'));
    if (labels.action !== false) right.append(btn('action', labels.action || '●', 'kit-a'));
    el.append(left, right);
    return el;
  }

  /* ---------- layout ---------- */
  function layout() {
    const W = window.innerWidth || document.documentElement.clientWidth || 360;
    const H = window.innerHeight || document.documentElement.clientHeight || 640;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    // on-screen controls get their own strip under a portrait game, so they never cover it
    view.reserve = controls && H > W * 1.05 ? Math.min(Math.round(H * 0.26), cfg.controls === 'dpad' ? 200 : cfg.controls === 'joystick' ? 165 : 120) : 0;
    const aw = W, ah = H - view.reserve;
    if (cfg.width && cfg.height) {
      view.scale = Math.min(aw / cfg.width, ah / cfg.height);
      g.width = cfg.width; g.height = cfg.height;
    } else {
      view.scale = 1;
      g.width = aw; g.height = ah;
    }
    view.ox = Math.round((aw - g.width * view.scale) / 2);
    view.oy = Math.round((ah - g.height * view.scale) / 2);
    view.W = W; view.H = H; view.dpr = dpr;
    if (canvas) {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    const box = { left: view.ox + 'px', top: view.oy + 'px', width: g.width * view.scale + 'px', height: g.height * view.scale + 'px' };
    if (root) Object.assign(root.style, box);
    // the top bar goes above a letterboxed game when there is room, so it covers nothing of it
    const above = cfg.width && view.oy >= 58;
    if (hud) Object.assign(hud.style, { left: Math.max(0, view.ox) + 'px', top: (above ? view.oy - 58 : Math.max(0, view.oy)) + 'px', width: Math.min(W, g.width * view.scale) + 'px' });
    if (controls) controls.style.height = view.reserve ? view.reserve + 'px' : '';
    if (g.width !== layout.w || g.height !== layout.h) {
      layout.w = g.width; layout.h = g.height;
      if (started && cfg.resize) cfg.resize(g);
    }
    if (state !== 'play') render();
  }

  /* ---------- effects ---------- */
  let parts = [], floats = [], timers = [], tweens = [], shakeAmt = 0, shakeTime = 0, shakeLeft = 0, flashColor = null, flashTime = 0, flashLeft = 0, timerId = 0;
  function resetFx() { parts = []; floats = []; timers = []; tweens = []; shakeLeft = 0; flashLeft = 0; freezeLeft = 0; }
  function burst(x, y, o) {
    o = o || {};
    const n = Math.min(o.count == null ? 14 : o.count, 200);
    const colors = Array.isArray(o.color) ? o.color : [o.color || COLORS.yellow];
    for (let i = 0; i < n; i++) {
      const a = (o.angle || 0) + (o.spread == null ? Math.PI * 2 : o.spread) * (o.spread == null ? Math.random() : Math.random() - 0.5);
      const sp = (o.speed == null ? 170 : o.speed) * (0.35 + Math.random() * 0.75);
      const life = (o.life || 0.6) * (0.6 + Math.random() * 0.6);
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life, size: (o.size || 5) * (0.6 + Math.random() * 0.7), color: colors[i % colors.length], g: o.gravity || 0, emoji: o.emoji || null, rot: Math.random() * 6, spin: rand(-6, 6), shape: o.shape || 'circle' });
    }
    if (parts.length > 700) parts.splice(0, parts.length - 700);
  }
  function floatText(x, y, text, o) {
    o = o || {};
    floats.push({ x, y, text: String(text), color: o.color || COLORS.ink, size: o.size || 22, life: o.life || 0.9, max: o.life || 0.9 });
    if (floats.length > 60) floats.shift();
  }
  function shake(amount, time) { if (reduced()) amount = (amount || 8) * 0.25; shakeAmt = Math.max(shakeLeft > 0 ? shakeAmt : 0, amount == null ? 8 : amount); shakeTime = shakeLeft = time || 0.25; }
  function flash(color, time) { if (reduced()) return; flashColor = color || '#FFFFFF'; flashTime = flashLeft = time || 0.15; }
  function after(sec, fn) { timers.push({ id: ++timerId, at: g.time + (sec || 0), fn, every: 0 }); return timerId; }
  function every(sec, fn) { timers.push({ id: ++timerId, at: g.time + (sec || 1), fn, every: Math.max(0.016, sec || 1) }); return timerId; }
  function cancel(id) { timers = timers.filter((t) => t.id !== id); }
  function tween(obj, to, time, o) {
    o = o || {};
    const from = {};
    for (const k in to) from[k] = obj[k];
    const tw = { obj, from, to, time: Math.max(0.001, time || 0.3), t: -(o.delay || 0), ease: typeof o.ease === 'function' ? o.ease : ease[o.ease || 'outQuad'] || ease.outQuad, done: o.done };
    tweens.push(tw);
    return tw;
  }
  function stepFx(dt) {
    for (const p of parts) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - Math.min(1, dt * 1.5); p.rot += p.spin * dt; }
    parts = parts.filter((p) => p.life > 0);
    for (const f of floats) { f.life -= dt; f.y -= 46 * dt; }
    floats = floats.filter((f) => f.life > 0);
    if (shakeLeft > 0) shakeLeft -= dt;
    if (flashLeft > 0) flashLeft -= dt;
  }
  function stepTimers(dt) {
    for (const tw of tweens.slice()) {
      tw.t += dt;
      if (tw.t < 0) continue;
      const k = Math.min(1, tw.t / tw.time), e = tw.ease(k);
      for (const key in tw.to) tw.obj[key] = tw.from[key] + (tw.to[key] - tw.from[key]) * e;
      if (k >= 1) { tweens.splice(tweens.indexOf(tw), 1); if (tw.done) tw.done(); }
    }
    for (const t of timers.slice()) {
      if (g.time < t.at || timers.indexOf(t) < 0) continue;
      if (t.every) t.at += t.every; else timers.splice(timers.indexOf(t), 1);
      t.fn();
      if (!playing()) return;
    }
  }
  function drawFx(c) {
    for (const p of parts) {
      const a = Math.max(0, p.life / p.max);
      c.globalAlpha = a;
      if (p.emoji) { emoji(p.emoji, p.x, p.y, p.size * 3, { rotate: p.rot }); continue; }
      c.fillStyle = p.color;
      const s = p.size * (0.4 + 0.6 * a);
      if (p.shape === 'square') { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-s, -s, s * 2, s * 2); c.restore(); }
      else { c.beginPath(); c.arc(p.x, p.y, s, 0, Math.PI * 2); c.fill(); }
    }
    c.globalAlpha = 1;
    for (const f of floats) {
      const a = Math.min(1, (f.life / f.max) * 2.2);
      const grow = 1 + Math.max(0, f.life - f.max + 0.15) * 2;
      c.globalAlpha = a;
      text(f.text, f.x, f.y, { size: f.size * grow, color: f.color, stroke: COLORS.white, weight: 900 });
    }
    c.globalAlpha = 1;
  }

  /* ---------- drawing helpers (on the game's canvas, in game units) ---------- */
  function strokeWith(o) {
    if (!o || o.stroke === false || o.stroke == null) return;
    ctx.lineWidth = o.lineWidth || 3;
    ctx.strokeStyle = o.stroke === true ? COLORS.ink : o.stroke;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  function circle(x, y, r, fill, o) {
    ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    strokeWith(o === true ? { stroke: true } : o);
  }
  function rect(x, y, w, h, fill, o) {
    o = o === true ? { stroke: true } : o || {};
    ctx.beginPath();
    const r = Math.min(o.radius || 0, Math.abs(w) / 2, Math.abs(h) / 2);
    if (r > 0 && ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    strokeWith(o);
  }
  function line(x1, y1, x2, y2, color, width) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = color || COLORS.ink; ctx.lineWidth = width || 3; ctx.lineCap = 'round'; ctx.stroke();
  }
  function text(str, x, y, o) {
    o = o || {};
    ctx.font = `${o.weight || 800} ${o.size || 20}px ${o.font || FONT}`;
    ctx.textAlign = o.align || 'center';
    ctx.textBaseline = o.baseline || 'middle';
    if (o.stroke) { ctx.lineWidth = o.lineWidth || Math.max(3, (o.size || 20) / 6); ctx.strokeStyle = o.stroke === true ? COLORS.white : o.stroke; ctx.lineJoin = 'round'; ctx.strokeText(String(str), x, y); }
    ctx.fillStyle = o.color || COLORS.ink;
    ctx.fillText(String(str), x, y);
  }
  const emojiCache = new Map();
  /** An emoji (or any short text) as a sprite: drawn once to a small canvas, then copied, which is much faster. */
  function emoji(ch, x, y, size, o) {
    o = o || {};
    size = size || 32;
    const px = Math.max(8, Math.min(512, Math.round(size * view.scale * view.dpr)));
    const key = ch + '|' + px;
    let img = emojiCache.get(key);
    if (!img) {
      img = document.createElement('canvas');
      img.width = img.height = Math.ceil(px * 1.3);
      const c = img.getContext('2d');
      c.font = `${px}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",${FONT}`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(ch, img.width / 2, img.height / 2 + px * 0.06);
      if (emojiCache.size > 300) emojiCache.clear();
      emojiCache.set(key, img);
    }
    const s = (size * 1.3);
    ctx.save();
    ctx.translate(x, y);
    if (o.rotate) ctx.rotate(o.rotate);
    if (o.flip) ctx.scale(-1, 1);
    if (o.alpha != null) ctx.globalAlpha *= o.alpha;
    ctx.drawImage(img, -s / 2, -s / 2, s, s);
    ctx.restore();
  }

  /* ---------- the HUD and the screens ---------- */
  function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  let hudScore = null, hudExtra = null, hudShown = '';
  function buildHud() {
    hud = el('div', 'kit-hud');
    hud.hidden = true;
    const l = el('div', 'kit-hud-l'), r = el('div', 'kit-hud-r');
    hudScore = el('span', 'kit-pill');
    hudExtra = el('span', 'kit-pill');
    if (cfg.hud !== false) l.append(hudScore, hudExtra);
    soundBtn = el('button', 'kit-icon', muted ? '🔇' : '🔊');
    soundBtn.type = 'button';
    soundBtn.setAttribute('aria-label', words.sound);
    soundBtn.setAttribute('aria-pressed', String(!muted));
    soundBtn.addEventListener('click', (e) => { e.stopPropagation(); setMuted(!muted); soundBtn.blur(); });
    pauseBtn = el('button', 'kit-icon', '⏸');
    pauseBtn.type = 'button';
    pauseBtn.setAttribute('aria-label', words.pause);
    pauseBtn.addEventListener('click', (e) => { e.stopPropagation(); pause(); });
    r.append(soundBtn);
    if (cfg.pause !== false) r.append(pauseBtn);
    hud.append(l, r);
    document.body.appendChild(hud);
  }
  function updateHud() {
    if (cfg.hud === false || !hudScore) return;
    const extra = [];
    if (g.level != null) extra.push(words.level + ' ' + g.level);
    if (typeof g.lives === 'number') extra.push(g.lives > 0 && g.lives <= 8 ? '❤️'.repeat(g.lives) : '❤️ ' + Math.max(0, g.lives));
    if (g.status) extra.push(String(g.status));
    const score = (cfg.lowScoreWins ? words.score + ' ' : '⭐ ') + fmt(g.score);
    const s = score + '|' + extra.join('  ·  ');
    if (s === hudShown) return;
    hudShown = s;
    hudScore.textContent = score;
    hudExtra.textContent = extra.join('  ·  ');
  }
  const fmt = (n) => (typeof n === 'number' && Number.isFinite(n) ? (Math.round(n * 100) / 100).toLocaleString(lang) : String(n == null ? '' : n));
  function showScreen(kind, info) {
    if (screen) screen.remove();
    screen = el('div', 'kit-screen');
    const card = el('div', 'kit-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    if (kind === 'title') {
      if (cfg.icon) card.append(el('div', 'kit-icon-big', cfg.icon));
      card.append(el('h1', 'kit-title', cfg.title || document.title || 'Game'));
      if (cfg.howTo) card.append(el('p', 'kit-how', cfg.howTo));
      if (g.best != null && g.best > 0) { const st = el('div', 'kit-stats'); st.append(stat(words.best, fmt(g.best))); card.append(st); }
      const b = el('button', 'kit-play', '▶  ' + words.play);
      b.type = 'button';
      b.addEventListener('click', () => { gestured = true; sfx('start'); start(); });
      card.append(b);
      if (!touchy() && cfg.keys !== false) card.append(el('p', 'kit-keys', cfg.keys || keysHint()));
    } else if (kind === 'paused') {
      card.append(el('h2', 'kit-title', words.paused));
      const st = el('div', 'kit-stats'); st.append(stat(words.score, fmt(g.score))); card.append(st);
      const b = el('button', 'kit-play', '▶  ' + words.resume);
      b.type = 'button';
      b.addEventListener('click', () => resume());
      card.append(b);
    } else {
      if (info.win && cfg.icon) card.append(el('div', 'kit-icon-big', cfg.icon));
      card.append(el('h2', 'kit-title', info.title || (info.win ? words.win : words.over)));
      if (info.text) card.append(el('p', 'kit-how', info.text));
      if (info.newBest) card.append(el('div', 'kit-badge', words.newBest));
      const st = el('div', 'kit-stats');
      if (cfg.hud !== false || info.score) st.append(stat(words.score, fmt(info.score)));
      if (g.best != null) st.append(stat(words.best, fmt(g.best)));
      card.append(st);
      const b = el('button', 'kit-play', '↻  ' + words.again);
      b.type = 'button';
      b.disabled = true;
      setTimeout(() => { b.disabled = false; if (!touchy() && document.hasFocus()) b.focus(); }, 550);
      b.addEventListener('click', () => { sfx('start'); start(); });
      card.append(b);
    }
    screen.append(card);
    document.body.appendChild(screen);
    const b = card.querySelector('.kit-play');
    // only when the game has the focus already: moving the focus into a frame needs a tap or a key
    if (b && !b.disabled && !touchy()) setTimeout(() => { if (document.hasFocus()) b.focus(); }, 30);
  }
  function stat(label, value) { const d = el('div', 'kit-stat'); d.append(el('small', null, label), el('b', null, value)); return d; }
  function keysHint() {
    const m = cfg.controls;
    if (m === 'tap') return lang === 'nl' ? 'Spatie of klikken' : 'Space or click';
    if (m === 'none') return '';
    const arrows = m === 'lr' ? '← →' : '← ↑ → ↓';
    return arrows + ' · ' + (lang === 'nl' ? 'spatie' : 'space') + (cfg.buttons && cfg.buttons.action2 ? ' · X' : '');
  }
  function hideScreen() { if (screen) { screen.remove(); screen = null; } }

  /* ---------- the loop ---------- */
  function start() {
    hideScreen();
    releaseAll();
    clearFrameInput();
    resetFx();
    Object.assign(g, { score: 0, time: 0, frame: 0, level: null, lives: undefined, status: '', timeScale: 1 });
    state = 'play';
    started = true;
    crashed = false;
    hudShown = '';
    if (hud) hud.hidden = false;
    if (controls) controls.hidden = false;
    if (cfg.dom && root) root.replaceChildren();
    if (cfg.init) cfg.init(g);
    if (typeof g.score !== 'number') g.score = 0;
    lastScore = null;
    updateHud();
    last = window.performance.now();
  }
  function pause() {
    if (state !== 'play' || cfg.pause === false) return;
    state = 'paused';
    releaseAll();
    showScreen('paused');
  }
  function resume() {
    if (state !== 'paused') return;
    hideScreen();
    state = 'play';
    releaseAll();
    clearFrameInput();
    last = window.performance.now();
  }
  let lastScore = null;
  function over(info) {
    if (state !== 'play') return;
    info = info || {};
    const win = !!info.win;
    if (info.score != null && Number.isFinite(+info.score)) g.score = +info.score;
    const score = typeof g.score === 'number' ? g.score : 0;
    const lowWins = cfg.lowScoreWins === true;
    const better = g.best == null || (lowWins ? score < g.best : score > g.best);
    const newBest = (win || !lowWins) && better && (lowWins || score > 0);
    if (newBest) { g.best = score; save('best', score); }
    state = 'ending';
    endAt = g.time + (info.delay == null ? 0.7 : info.delay);
    releaseAll();
    if (cfg.sounds !== false) sfx(win ? 'win' : 'lose');
    try { if (window.playdeck) window.playdeck.gameOver({ score, win }); } catch { /* not in Playdeck */ }
    g._end = { win, score, newBest, title: info.title, text: info.text };
  }
  function render() {
    if (!ctx) return;
    const c = ctx;
    c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    c.globalAlpha = 1;
    if (cfg.dom) c.clearRect(0, 0, view.W, view.H);
    else { c.fillStyle = cfg.border || shade(cfg.background || COLORS.paper); c.fillRect(0, 0, view.W, view.H); }
    c.save();
    c.translate(view.ox, view.oy);
    c.scale(view.scale, view.scale);
    c.beginPath(); c.rect(0, 0, g.width, g.height); c.clip();
    if (!cfg.dom && cfg.background !== 'none') { c.fillStyle = cfg.background || COLORS.paper; c.fillRect(0, 0, g.width, g.height); }
    if (shakeLeft > 0) { const k = shakeAmt * (shakeLeft / shakeTime); c.translate(rand(-k, k), rand(-k, k)); }
    if (cfg.draw && started) { c.save(); cfg.draw(c, g); c.restore(); }
    else if (cfg.draw && cfg.preview !== false && state === 'title') { c.save(); cfg.draw(c, g); c.restore(); }
    c.save();
    drawFx(c);
    c.restore();
    if (flashLeft > 0) { c.globalAlpha = Math.max(0, flashLeft / flashTime) * 0.6; c.fillStyle = flashColor; c.fillRect(-50, -50, g.width + 100, g.height + 100); c.globalAlpha = 1; }
    c.restore();
  }
  function shade(hex) {
    const m = /^#([0-9a-f]{6})$/i.exec(String(hex));
    if (!m) return COLORS.ink;
    const n = parseInt(m[1], 16), k = 0.82;
    return 'rgb(' + Math.round(((n >> 16) & 255) * k) + ',' + Math.round(((n >> 8) & 255) * k) + ',' + Math.round((n & 255) * k) + ')';
  }
  function frame(t) {
    raf = window.requestAnimationFrame(frame);
    if (crashed) return;
    try {
      const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
      last = t;
      pollPads();
      if (state === 'play') {
        if (freezeLeft > 0) freezeLeft -= dt;
        else {
          const sdt = dt * (g.timeScale == null ? 1 : g.timeScale);
          g.time += sdt; g.frame++;
          stepTimers(sdt);
          if (state === 'play' && cfg.update) cfg.update(sdt, g);
        }
        if (g.score !== lastScore) { lastScore = g.score; try { if (window.playdeck && typeof g.score === 'number') window.playdeck.score(g.score); } catch { /* fine */ } }
        updateHud();
      } else if (state === 'ending') {
        g.time += dt;
        stepTimers(dt);
        if (g.time >= endAt) { state = 'over'; if (hud) hud.hidden = true; if (controls) controls.hidden = true; showScreen('over', g._end); }
      }
      stepFx(dt);
      render();
      clearFrameInput();
    } catch (err) {
      crash();
      throw err;
    }
  }
  function crash() {
    if (crashed) return;
    crashed = true;
    window.cancelAnimationFrame(raf);
    if (document.body) document.body.appendChild(el('div', 'kit-crash', words.broke));
  }
  /** An error in the game's own code while the kit starts it: Safari reports errors of a page's first run only as
      "Script error.", so it is thrown again from a timer, where Playdeck's sandbox sees the real message. */
  function fail(err) {
    crash();
    setTimeout(() => { throw err; }, 0);
  }

  /* ---------- Kit.game ---------- */
  function problem(options) {
    if (cfg) return 'Kit.game can only be called once per page.';
    if (!options || typeof options !== 'object') return 'Kit.game needs an object: Kit.game({ title, init(g), update(dt, g), draw(ctx, g) }).';
    for (const k of ['init', 'update', 'draw', 'resize']) if (options[k] != null && typeof options[k] !== 'function') return `Kit.game: ${k} must be a function.`;
    if (options.controls != null && !CONTROL_MODES.includes(options.controls)) return `Kit.game: controls must be one of ${CONTROL_MODES.join(', ')}.`;
    if ((options.width == null) !== (options.height == null)) return 'Kit.game: give both width and height (a fixed game size), or neither (the game fills the screen).';
    return null;
  }
  function game(options) {
    const wrong = problem(options);
    if (wrong) { fail(new Error(wrong)); return null; }
    cfg = Object.assign({ controls: 'tap' }, options);
    g = {
      width: 0, height: 0, score: 0, best: load('best', null), time: 0, frame: 0, level: null, lives: undefined, status: '', timeScale: 1,
      get state() { return state; },
      get root() { return root; },
      // input
      down: (a) => !!held[a],
      pressed: (a) => !!hitNow[a],
      key: (k) => !!(keyHeld[k] || keyHeld['Key:' + String(k).toLowerCase()]),
      keyPressed: (k) => !!(keyHit[k] || keyHit['Key:' + String(k).toLowerCase()]),
      axis() {
        let x = (held.right ? 1 : 0) - (held.left ? 1 : 0), y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
        if (Math.abs(stick.x) > 0.15 || Math.abs(stick.y) > 0.15) { x = stick.x; y = stick.y; }
        const m = Math.hypot(x, y);
        return m > 1 ? { x: x / m, y: y / m } : { x, y };
      },
      pointer,
      get pointers() { return Array.from(pointers.values()); },
      get taps() { return taps; },
      get swipe() { return swipe; },
      // flow
      over, win: (text) => over({ win: true, text }), lose: (text) => over({ win: false, text }), pause, restart: () => start(),
      addScore(n, x, y, o) { g.score += n; if (x != null && y != null) floatText(x, y, (n > 0 ? '+' : '') + n, o); return g.score; },
      // juice
      burst, floatText, shake, flash, tween, after, every, cancel,
      freeze(sec) { freezeLeft = Math.max(freezeLeft, sec || 0.06); },
      // drawing
      circle, rect, line, text, emoji,
      /** The centre of an element (DOM games) in game units, for effects such as g.burst. */
      center(elem) { const r = elem.getBoundingClientRect(); return toGame(r.left + r.width / 2, r.top + r.height / 2); },
    };
    const boot = () => {
      const style = el('style', null, CSS);
      document.head.appendChild(style);
      document.body.style.background = cfg.border || shade(cfg.background && cfg.background !== 'none' ? cfg.background : COLORS.paper);
      canvas = el('canvas', 'kit-canvas');
      ctx = canvas.getContext('2d');
      root = el('div', 'kit-root' + (cfg.dom ? '' : ' kit-over-canvas'));
      if (cfg.dom) {
        root.style.background = cfg.background && cfg.background !== 'none' ? cfg.background : COLORS.paper;
        canvas.classList.add('kit-fx');
        document.body.append(root, canvas);
        document.body.style.background = cfg.background && cfg.background !== 'none' ? cfg.background : COLORS.paper;
      } else document.body.prepend(canvas, root);
      g.canvas = canvas; g.ctx = ctx;
      buildHud();
      controls = buildControls();
      if (controls) { controls.hidden = true; document.body.appendChild(controls); }
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('pointerdown', onPointerDown, { passive: false });
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
      window.addEventListener('touchmove', (e) => { if (e.cancelable && !(e.target && e.target.closest && e.target.closest('.kit-card'))) e.preventDefault(); }, { passive: false });
      window.addEventListener('contextmenu', (e) => { if (playing()) e.preventDefault(); });
      window.addEventListener('blur', () => releaseAll());
      document.addEventListener('visibilitychange', () => { if (document.hidden) { if (state === 'play' && cfg.pause !== false) pause(); else releaseAll(); } });
      window.addEventListener('resize', layout);
      layout();
      // the scene behind the start screen: init once so draw has something to show
      state = 'title';
      try {
        if (cfg.init && cfg.start !== false) cfg.init(g);
        render();
        if (cfg.start === false) start(); else showScreen('title');
      } catch (err) { fail(err); return; }
      last = window.performance.now();
      raf = window.requestAnimationFrame(frame);
    };
    if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot);
    return g;
  }

  window.Kit = Object.freeze({
    version: 1, game, sfx, sounds: Object.keys(SFX), tone, noise, music, muted: () => muted, setMuted,
    colors: COLORS, font: FONT, words, lang,
    rand, randInt, pick, shuffle, clamp, lerp, dist, angle, hit, ease, load, save,
  });
}

/** The kit as a script for the game's page. */
export const KIT_SOURCE = '(' + kit.toString() + ')(window);';

const TAG_RE = /<script\b[^>]*\bsrc\s*=\s*["']?(?:\.\/|\/)?(?:playdeck-)?kit\.js["']?[^>]*>\s*<\/script>/gi;
const INLINE_OPEN = /<script\b[^>]*\bdata-playdeck-kit\b[^>]*>/gi;
const inline = () => `<script data-playdeck-kit="${KIT_VERSION}">new Function(${JSON.stringify(KIT_SOURCE).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')})();</script>`;

/** Put the kit into a game: its <script src="kit.js"> tag becomes the kit itself, on one line (so the game's own
    line numbers stay the same). A game without the tag is left as it is. */
export function expandKit(html) {
  if (typeof html !== 'string') return html;
  // one walk through the file: the first tag becomes the kit, a second one is left out
  const re = new RegExp(TAG_RE.source, 'gi');
  let out = '', from = 0, found = false, m;
  while ((m = re.exec(html))) {
    out += html.slice(from, m.index) + (found ? '' : inline());
    found = true;
    from = re.lastIndex;
  }
  return found ? out + html.slice(from) : html;
}
/** The other way round, before a game goes to a model: the kit becomes the short tag again. Walks the file once:
    each <script data-playdeck-kit …> up to its </script> becomes the tag, and nothing of it is left over. */
export function collapseKit(html) {
  if (typeof html !== 'string') return html;
  const lower = html.toLowerCase();
  let out = '', from = 0, m;
  INLINE_OPEN.lastIndex = 0;
  while ((m = INLINE_OPEN.exec(html))) {
    const end = lower.indexOf('</script>', m.index + m[0].length);
    if (end < 0) break;
    out += html.slice(from, m.index) + KIT_TAG;
    from = INLINE_OPEN.lastIndex = end + '</script>'.length;
  }
  return out + html.slice(from);
}
/** True when a game has the kit tag (folded). */
export const hasKitTag = (html) => new RegExp(TAG_RE.source, 'i').test(html);
