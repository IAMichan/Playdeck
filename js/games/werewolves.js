/* Werewolves: the classic village and werewolf party game (public domain, the "Mafia" family) for 5 to 16 players
   on one phone. The phone is the narrator and deals the roles.
   - Setup: names (from Play together, or typed here and remembered), roles with a recommended mix per player count,
     a balance hint, and options (reveal roles on death, discussion timer, spoken narration).
   - Roles: pass the phone; tap to see your role, tap to hide it, pass it on.
   - Night: a step-by-step script (cupid on night 1, seer, werewolves, witch, as in the official game), read aloud with speechSynthesis if wanted.
     Narrator 'gm': a game master holds the phone and doesn't play (the default, simplest).
     Narrator 'middle': the phone lies in the middle and every role taps its own step; roles that are out still get a
     silent fake turn, so nobody learns anything from a skipped step.
   - Day: who died (lovers die of grief, the hunter shoots), a discussion timer and the vote.
   - Win check after every death and its consequences; the end screen shows every role, then ctx.finish. */
(function (App) {
  'use strict';
  const T = App.T;

  /* ---------- art: toy style, 48×48, thick outline, flat colours, highlight and shadow ---------- */
  const INK = '#231F2A';
  const SK = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
  const NO = 'stroke="none"';
  const tile = (bg, inner) => `<rect x="1" y="1" width="46" height="46" rx="11" fill="${bg}" ${SK}/>` +
    `<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)" ${NO}/>` +
    `<ellipse cx="24" cy="42.6" rx="13" ry="2.4" fill="rgba(35,31,42,.22)" ${NO}/>` + inner;
  const face = (cx, cy) => `<circle cx="${cx - 3.6}" cy="${cy}" r="1.3" fill="${INK}" ${NO}/><circle cx="${cx + 3.6}" cy="${cy}" r="1.3" fill="${INK}" ${NO}/>`;
  const RART = {
    wolf: tile('#3B4A6B',
      `<circle cx="38.5" cy="9.5" r="3.6" fill="#F2C641" ${NO}/>` +
      `<path d="M10 9l8 10h12l8-10 1 15-5 9-6 6h-8l-6-6-5-9z" fill="#9A95A8" ${SK}/>` +
      `<path d="M12.6 13.4l3.4 4.8h-3zM35.4 13.4L32 18.2h3z" fill="#E0679A" ${NO}/>` +
      `<path d="M18 31c2-2.5 10-2.5 12 0l-2 7h-8z" fill="#ECE8F1" ${SK}/>` +
      `<path d="M15.5 24.5l5 1.2-4.2 1.8zM32.5 24.5l-5 1.2 4.2 1.8z" fill="#F2C641" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>` +
      `<ellipse cx="24" cy="31.6" rx="2.4" ry="1.7" fill="${INK}" ${NO}/>` +
      `<path d="M21.5 36.4l1-1.4 1.5 1.4 1.5-1.4 1 1.4" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`),
    villager: tile('#4E9F5E',
      `<circle cx="24" cy="28" r="10" fill="#EBC48E" ${SK}/>` +
      `<path d="M15 21c0-7 4-10 9-10s9 3 9 10z" fill="#F2C641" ${SK}/>` +
      `<path d="M15.6 18.2h16.8" stroke="#D6453D" stroke-width="2.4" fill="none"/>` +
      `<ellipse cx="24" cy="21" rx="15" ry="3.2" fill="#F2C641" ${SK}/>` + face(24, 27.6) +
      `<circle cx="18.2" cy="31.4" r="1.7" fill="#E0679A" opacity=".6" ${NO}/><circle cx="29.8" cy="31.4" r="1.7" fill="#E0679A" opacity=".6" ${NO}/>` +
      `<path d="M21 32.4c1.8 1.5 4.2 1.5 6 0" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/>`),
    seer: tile('#7B5CC8',
      `<path d="M9 8l1 2.4 2.4 1-2.4 1L9 14.8l-1-2.4-2.4-1 2.4-1zM39 30l.8 1.8 1.8.8-1.8.8-.8 1.8-.8-1.8-1.8-.8 1.8-.8z" fill="#F2C641" ${NO}/>` +
      `<path d="M15 39l3-6h12l3 6z" fill="#A8743F" ${SK}/>` +
      `<circle cx="24" cy="22" r="11" fill="#9FD8E6" ${SK}/>` +
      `<path d="M17 22c4-4.5 10-4.5 14 0-4 4.5-10 4.5-14 0z" fill="#FBF6EA" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>` +
      `<circle cx="24" cy="22" r="2.4" fill="#7B5CC8" stroke="${INK}" stroke-width="1.3"/>` +
      `<path d="M17.6 16.4a8 8 0 0 1 4-3" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>`),
    witch: tile('#2E9C9A',
      `<path d="M12.5 30.5c.5 5.5 3.5 8.5 7.5 8.5s7-3 7.5-8.5z" fill="#EBC48E" ${SK}/>` + face(20, 33) +
      `<path d="M11 27L20 6l3 5 6 16z" fill="#4A3A7A" ${SK}/>` +
      `<path d="M13.3 22.5h14" stroke="#F2C641" stroke-width="2.6" fill="none"/>` +
      `<ellipse cx="20" cy="28" rx="13" ry="3.2" fill="#4A3A7A" ${SK}/>` +
      `<path d="M34 27h5v3a5 5 0 1 1-5 0z" fill="#8BD17C" ${SK}/>` +
      `<rect x="33.4" y="24.2" width="6.2" height="3" rx="1" fill="#A8743F" ${SK}/>` +
      `<circle cx="35.4" cy="34.4" r="1.1" fill="#FBF6EA" ${NO}/><circle cx="38" cy="32.4" r=".8" fill="#FBF6EA" ${NO}/>`),
    hunter: tile('#EE8E33',
      `<circle cx="24" cy="29" r="9.5" fill="#EBC48E" ${SK}/>` + face(24, 28.4) +
      `<path d="M18.5 34c2.5-2.6 4.5-2.4 5.5-.8 1-1.6 3-1.8 5.5.8-2.5.4-4 0-5.5-.8-1.5.8-3 1.2-5.5.8z" fill="#7A4A26" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>` +
      `<path d="M14 22c0-6 4-10 10-10s10 4 10 10z" fill="#2F6B4F" ${SK}/>` +
      `<path d="M14.7 19.2h18.6" stroke="#7A4A26" stroke-width="2.4" fill="none"/>` +
      `<path d="M9 22.5c4-2 26-2 30 0-4 1.8-26 1.8-30 0z" fill="#2F6B4F" ${SK}/>` +
      `<path d="M31 18.5c2-7 7-10 10-9-1 5-5 9-10 9z" fill="#D6453D" ${SK}/>` +
      `<path d="M31.4 18.2l6.4-6.2" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>`),
    cupid: tile('#E0679A',
      `<path d="M8 36l16-11" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>` +
      `<path d="M5.4 33.4l2.6 2.6M7.6 31.6l2.6 2.6" fill="none" stroke="#FBF6EA" stroke-width="2" stroke-linecap="round"/>` +
      `<path d="M24 38C11 30 9 21 14 16.5c3.6-3.2 8.2-2 10 1.8 1.8-3.8 6.4-5 10-1.8 5 4.5 3 13.5-10 21.5z" fill="#D6453D" ${SK}/>` +
      `<path d="M15.6 21c.3-1.6 1.3-2.8 2.8-3.3" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>` +
      `<path d="M27 23l12-8.5" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>` +
      `<path d="M42 12.2l-6.2.9 3.3 4.4z" fill="${INK}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`),
    grave: tile('#8E8A9C',
      `<path d="M14 40V20a10 10 0 0 1 20 0v20z" fill="#C9C5D3" ${SK}/>` +
      `<path d="M24 18.5v12M19.5 23h9" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>` +
      `<path d="M9 40h30" fill="none" stroke="#4E9F5E" stroke-width="3" stroke-linecap="round"/>`),
    back: tile('#22324F',
      `<circle cx="36" cy="12" r="4" fill="#F2C641" ${NO}/>` +
      `<path d="M10 10h.01M15 17h.01M38 32h.01" fill="none" stroke="#FBF6EA" stroke-width="2" stroke-linecap="round"/>` +
      `<path d="M19 20a5 5 0 1 1 6.8 4.6c-1.2.5-1.8 1.4-1.8 2.7v1.4" fill="none" stroke="#FBF6EA" stroke-width="3.2" stroke-linecap="round"/>` +
      `<circle cx="24" cy="34.6" r="2" fill="#FBF6EA" ${NO}/>`),
    night: tile('#22324F',
      `<path d="M9 9h.01M14 15h.01M40 31h.01M8 27h.01M37 9h.01" fill="none" stroke="#FBF6EA" stroke-width="2" stroke-linecap="round"/>` +
      `<circle cx="24" cy="22" r="11" fill="#F2C641" ${SK}/>` +
      `<circle cx="20.5" cy="19" r="2.2" fill="#E0B23A" ${NO}/><circle cx="27.5" cy="25.5" r="1.6" fill="#E0B23A" ${NO}/><circle cx="26" cy="17" r="1" fill="#E0B23A" ${NO}/>` +
      `<path d="M17.6 15.6a9 9 0 0 1 3.4-2.6" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>`),
    day: tile('#7CC0E8',
      `<path d="M24 5v4M24 35v4M7 22h4M37 22h4M12 10l2.8 2.8M33.2 31.2L36 34M12 34l2.8-2.8M33.2 12.8L36 10" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>` +
      `<circle cx="24" cy="22" r="8.5" fill="#F2C641" ${SK}/>` +
      `<path d="M19.6 18.6a6 6 0 0 1 2.6-2.2" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>`),
  };
  // the game's own card art: a moonlit village with a howling wolf
  const ART = `<rect x="1" y="1" width="46" height="46" rx="11" fill="#22324F" ${SK}/>` +
    `<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.08)" ${NO}/>` +
    `<path d="M8 9h.01M15 6h.01M43 25h.01M6 20h.01M41 7h.01" fill="none" stroke="#FBF6EA" stroke-width="2" stroke-linecap="round"/>` +
    `<circle cx="31" cy="15" r="8" fill="#F2C641" ${SK}/>` +
    `<circle cx="28.5" cy="13" r="1.7" fill="#E0B23A" ${NO}/><circle cx="33.6" cy="18" r="1.1" fill="#E0B23A" ${NO}/>` +
    `<path d="M2 36c8-6 18-8 26-6s13 2 18-1v8a10 10 0 0 1-10 9H12A10 10 0 0 1 2 36z" fill="#2F6B4F" ${SK}/>` +
    `<path d="M27 33.5v-7l5-4.2 5 4.2v7z" fill="#D9A86C" ${SK}/><rect x="30.6" y="27.4" width="2.8" height="3" fill="#F2C641" ${NO}/>` +
    `<path d="M37.5 32.5v-5l3.5-3 3.5 3v5" fill="#D6453D" ${SK}/><rect x="40" y="28.4" width="2" height="2.2" fill="#F2C641" ${NO}/>` +
    `<path d="M9 37.5l.8-7.5 2.4-4.6.8-5.4 2.2-3.2 1 3.2 3.2-.8-2 4 1 3.4-.8 5.4 2 5.5z" fill="${INK}" ${SK}/>` +
    `<path d="M17.4 13.6l1.6-2M19.6 15.4l2.2-1.2" fill="none" stroke="#FBF6EA" stroke-width="1.4" stroke-linecap="round"/>`;
  const ICON = '<path d="M5 4l3.5 5h7L19 4l1 9-3 5-5 3-5-3-3-5z"/><path d="M9.5 12.5h.01M14.5 12.5h.01"/><path d="M10.5 16.5l1.5 1 1.5-1"/>';

  /* ---------- roles ---------- */
  const ROLES = {
    wolf: { team: 'wolves', name: T('Werewolf', 'Weerwolf'),
      text: T('Every night you and the other werewolves secretly pick a villager to eat. By day, act innocent.', 'Elke nacht kiezen jij en de andere weerwolven stiekem een dorpeling om op te eten. Overdag speel je onschuldig.'),
      goal: T('Goal: be as many as the others.', 'Doel: word net zo talrijk als de rest.') },
    villager: { team: 'village', name: T('Villager', 'Burger'),
      text: T('No special powers, just your wits. Listen, watch and find the werewolves.', 'Geen speciale krachten, alleen je verstand. Luister, kijk en ontmasker de weerwolven.'),
      goal: T('Goal: vote out every werewolf.', 'Doel: stem alle weerwolven weg.') },
    seer: { team: 'village', name: T('Seer', 'Ziener'),
      text: T('Every night you may secretly see the role of one player. Use what you know, but carefully.', 'Elke nacht mag je stiekem de rol van één speler bekijken. Gebruik wat je weet, maar voorzichtig.'),
      goal: T('Goal: vote out every werewolf.', 'Doel: stem alle weerwolven weg.') },
    witch: { team: 'village', name: T('Witch', 'Heks'),
      text: T('You have two potions, each for one use: one heals the werewolves’ victim, the other poisons a player of your choice.', 'Je hebt twee drankjes, elk voor één keer: één geneest het slachtoffer van de weerwolven, het andere vergiftigt een speler naar keuze.'),
      goal: T('Goal: vote out every werewolf.', 'Doel: stem alle weerwolven weg.') },
    hunter: { team: 'village', name: T('Hunter', 'Jager'),
      text: T('When you die, you fire one last shot: the player you point at dies with you.', 'Als je sterft, schiet je nog één keer: de speler die je aanwijst gaat met je mee.'),
      goal: T('Goal: vote out every werewolf.', 'Doel: stem alle weerwolven weg.') },
    cupid: { team: 'village', name: T('Cupid', 'Cupido'),
      text: T('On the first night you make two players fall in love. If one of them dies, the other dies of grief.', 'In de eerste nacht laat je twee spelers verliefd worden. Sterft één van hen, dan sterft de ander van verdriet.'),
      goal: T('Goal: vote out every werewolf.', 'Doel: stem alle weerwolven weg.') },
  };
  const SPECIAL = ['seer', 'witch', 'hunter', 'cupid'];
  const maxWolves = (n) => Math.max(1, Math.min(4, Math.floor((n - 1) / 2)));
  const villagers = (c, n) => n - c.wolves - SPECIAL.filter((k) => c[k]).length;
  /** The recommended mix for n players. */
  function recommend(n) {
    return { wolves: n <= 6 ? 1 : n <= 9 ? 2 : n <= 13 ? 3 : 4, seer: true, witch: n >= 6, hunter: n >= 7, cupid: n >= 10 };
  }
  /** Keeps a mix possible for n players: drop optional roles first, then werewolves. */
  function fix(c, n) {
    c.wolves = Math.max(1, Math.min(maxWolves(n), c.wolves | 0));
    for (const k of ['cupid', 'hunter', 'witch', 'seer']) if (villagers(c, n) < 0 && c[k]) c[k] = false;
    while (villagers(c, n) < 0 && c.wolves > 1) c.wolves--;
    return c;
  }
  /** Rough balance: village strength per werewolf. kind: 'wolves' (hard for the village) | 'ok' | 'village'. */
  function balance(c, n) {
    let r = (n - c.wolves + 0.8 * ((c.seer ? 1 : 0) + (c.witch ? 1 : 0)) + 0.4 * (c.hunter ? 1 : 0)) / c.wolves;
    if (c.wolves === 1) r *= 0.75; // a lone wolf has nobody to cover for it
    return { pos: Math.max(0, Math.min(1, (r - 1.5) / 5)), kind: r < 2.6 ? 'wolves' : r > 5.2 ? 'village' : 'ok' };
  }
  const TALK = [[0, T('Off', 'Uit')], [60, '1 min'], [120, '2 min'], [180, '3 min'], [300, '5 min']];

  const css = `
  .werewolves { width: min(100%, 560px); display: flex; flex-direction: column; gap: 12px; }
  .ww-card { box-sizing: border-box; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); padding: 16px; display: flex; flex-direction: column; gap: 12px; }
  .ww-card p { margin: 0; color: var(--muted); font-size: 14px; }
  .ww-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .ww-hero { flex-direction: row; align-items: center; gap: 14px; }
  .ww-hero svg { width: 72px; height: 72px; flex: none; }
  .ww-hero h2 { margin: 0 0 2px; font-size: 22px; letter-spacing: -.02em; }
  .ww-count { display: flex; align-items: center; gap: 8px; }
  .ww-count b { font-size: 24px; min-width: 2ch; text-align: center; font-variant-numeric: tabular-nums; }
  .ww-stepper { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .ww-stepper b { font-size: 18px; font-variant-numeric: tabular-nums; }
  .ww-rec { display: flex; justify-content: flex-end; min-height: 34px; align-items: center; }
  .ww-step { width: 44px; height: 44px; padding: 0; justify-content: center; font-size: 22px; font-weight: 700; }
  .ww-step.sm { width: 36px; height: 36px; font-size: 19px; }
  .ww-names { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 6px; }
  .ww-name { display: flex; align-items: center; gap: 2px; min-width: 0; }
  .ww-name .input { min-width: 0; height: 42px; flex: 1; }
  .ww-name .icon-btn { width: 34px; height: 34px; flex: none; }
  .ww-name .icon-btn:disabled { opacity: .3; }
  .ww-roles { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 6px; }
  .ww-role { display: flex; align-items: center; gap: 8px; min-height: 54px; padding: 6px 10px 6px 6px; border: 2px solid var(--line); border-radius: var(--r-sm); background: var(--surface); color: var(--ink); font: inherit; font-weight: 650; text-align: left; cursor: pointer; transition: border-color .15s, color .15s; }
  .ww-role svg { width: 38px; height: 38px; flex: none; transition: filter .2s, opacity .2s; }
  .ww-role > span { flex: 1; min-width: 0; }
  .ww-role small { display: block; font-weight: 500; color: var(--muted); font-size: 12px; }
  .ww-role[aria-pressed="true"], .ww-role.on { border-color: var(--ink); }
  .ww-role[aria-pressed="false"], .ww-role.none { color: var(--muted); }
  .ww-role[aria-pressed="false"] svg, .ww-role.none svg { filter: grayscale(1); opacity: .45; }
  .ww-role.wide { grid-column: 1 / -1; cursor: default; }
  .ww-role.fixed { cursor: default; border-style: dashed; }
  .ww-bal { display: flex; flex-direction: column; gap: 6px; }
  .ww-meter { position: relative; height: 8px; border-radius: 4px; background: linear-gradient(90deg, var(--bad), var(--warn) 22%, var(--ok) 40% 60%, var(--warn) 78%, var(--bad)); }
  .ww-meter i { position: absolute; top: 50%; width: 12px; height: 12px; margin: -9px 0 0 -9px; border-radius: 50%; background: var(--surface); border: 3px solid var(--ink); transition: left .3s var(--ease); }
  .ww-ends { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); }
  .ww-balmsg { font-weight: 650; font-size: 14px; }
  .ww-balmsg.ok { color: var(--ok); }
  .ww-balmsg.off { color: var(--warn); }
  .ww-opt { display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; flex-wrap: wrap; font-size: 14px; font-weight: 600; }
  .ww-opt .seg { width: 100%; display: flex; }
  .ww-opt .seg button { flex: 1; min-width: 0; padding-left: 4px; padding-right: 4px; white-space: nowrap; }

  .ww-play { position: fixed; inset: 0; z-index: 60; box-sizing: border-box; display: flex; flex-direction: column; padding: calc(8px + var(--safe-t)) 0 var(--safe-b); --ww-bg: var(--bg); background: var(--ww-bg); color: var(--ink); transition: background-color .7s var(--ease), color .7s var(--ease); touch-action: manipulation; }
  .ww-play::before { content: ''; position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity .9s;
    background-image: radial-gradient(circle at 20% 30%, var(--p-paper) 0 1px, transparent 1.6px), radial-gradient(circle at 70% 60%, var(--p-paper) 0 1.2px, transparent 1.8px), radial-gradient(circle at 40% 80%, var(--p-yellow) 0 .9px, transparent 1.5px);
    background-size: 97px 89px, 131px 113px, 173px 157px; }
  .ww-play.night { --ww-bg: var(--p-navy); color: var(--p-paper); }
  .ww-play.night::before { opacity: .4; }
  .ww-top { position: relative; display: flex; align-items: center; gap: 4px; padding: 0 8px 6px; min-height: 44px; }
  .ww-phase { flex: 1; min-width: 0; font-weight: 750; font-size: 16px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 4px; }
  .ww-phase small { font-weight: 500; font-size: 13px; opacity: .75; }
  .ww-ib { width: 44px; height: 44px; padding: 0; justify-content: center; color: inherit !important; }
  .ww-logbtn { height: 40px; color: inherit !important; }
  .ww-main { position: relative; flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
  .ww-scr { box-sizing: border-box; width: min(100%, 560px); min-height: 100%; margin: 0 auto; padding: 6px 16px 12px; display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center; animation: ww-in .35s var(--ease); }
  @keyframes ww-in { from { opacity: 0; transform: translateY(10px); } }
  .ww-scr h2 { margin: 0; font-size: 24px; line-height: 1.2; letter-spacing: -.02em; text-wrap: balance; }
  .ww-scr > p { margin: 0; font-size: 15.5px; line-height: 1.45; opacity: .88; text-wrap: pretty; max-width: 34em; }
  .ww-scr .ww-say { font-size: 21px; font-weight: 700; opacity: 1; }
  .ww-art-l { width: 128px; height: 128px; flex: none; }
  .ww-art-m { width: 84px; height: 84px; flex: none; }
  .ww-art-s { width: 30px; height: 30px; flex: none; }
  .ww-spacer { flex: 1; }
  /* a phone on its side: smaller pictures and gaps, so the button stays on screen */
  @media (orientation: landscape) and (max-height: 600px) {
    .ww-top { min-height: 36px; padding-bottom: 2px; }
    .ww-scr { gap: 8px; padding-top: 2px; }
    .ww-art-l { width: 76px; height: 76px; }
    .ww-art-m { width: 56px; height: 56px; }
    .ww-scr h2 { font-size: 21px; }
    .ww-foot { padding-top: 6px; }
    .ww-foot .btn { min-height: 46px; }
    .ww-timer { font-size: 56px; }
  }
  .ww-foot { position: sticky; bottom: 0; z-index: 1; box-sizing: border-box; width: 100%; display: flex; flex-direction: column; gap: 8px; padding: 10px 0 6px; background: var(--ww-bg); }
  .ww-foot .btn { width: 100%; min-height: 54px; font-size: 17px; font-weight: 700; justify-content: center; }
  .ww-foot .btn:disabled { opacity: .5; }
  .ww-play.night .btn:not(.primary) { background: color-mix(in srgb, var(--p-paper) 10%, transparent); border-color: color-mix(in srgb, var(--p-paper) 24%, transparent); color: var(--p-paper); }
  .ww-play.night .btn.ghost { background: transparent; border-color: transparent; }
  .ww-play.night .btn.primary { background: var(--p-yellow); border-color: var(--p-yellow); color: var(--ill-ink); }
  .ww-grid { width: 100%; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .ww-pick { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 56px; padding: 8px 10px; border: 2px solid var(--line); border-radius: var(--r-sm); background: var(--surface); color: var(--ink); font: inherit; font-size: 16px; font-weight: 650; cursor: pointer; overflow-wrap: anywhere; transition: transform .12s, background-color .15s, border-color .15s, color .15s; }
  .ww-pick:active { transform: scale(.97); }
  .ww-pick[aria-pressed="true"] { background: var(--ink); border-color: var(--ink); color: var(--bg); }
  .ww-play.night .ww-pick { background: color-mix(in srgb, var(--p-paper) 10%, transparent); border-color: color-mix(in srgb, var(--p-paper) 24%, transparent); color: var(--p-paper); }
  .ww-play.night .ww-pick[aria-pressed="true"] { background: var(--p-yellow); border-color: var(--p-yellow); color: var(--ill-ink); }
  .ww-card-role { box-sizing: border-box; width: min(100%, 330px); display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 20px 18px; border: 2px solid var(--ill-ink); border-radius: 18px; background: var(--p-paper); color: var(--ill-ink); box-shadow: var(--shadow-lg); animation: ww-flip .45s var(--ease); }
  @keyframes ww-flip { from { opacity: 0; transform: perspective(700px) rotateY(75deg); } }
  .ww-card-role h2 { font-size: 30px; }
  .ww-card-role p { margin: 0; font-size: 15px; line-height: 1.45; }
  .ww-card-role .ww-goal { font-weight: 700; }
  .ww-team { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 750; letter-spacing: .06em; text-transform: uppercase; background: var(--p-green); color: var(--p-paper); }
  .ww-team.wolves { background: var(--p-red); }
  .ww-deadlist { width: 100%; display: flex; flex-direction: column; gap: 8px; }
  .ww-dead { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); color: var(--ink); text-align: left; animation: ww-in .45s var(--ease) both; }
  .ww-dead svg { width: 52px; height: 52px; flex: none; }
  .ww-dead b { display: block; font-size: 18px; overflow-wrap: anywhere; }
  .ww-dead small { display: block; color: var(--muted); font-size: 13.5px; }
  .ww-timer { font-size: 76px; font-weight: 800; line-height: 1; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
  .ww-timer.low { color: var(--bad); }
  .ww-row { width: 100%; display: flex; gap: 8px; }
  .ww-row .btn { flex: 1; min-height: 48px; justify-content: center; }
  .ww-note { box-sizing: border-box; width: 100%; margin: 0; padding: 9px 12px; border-radius: var(--r-sm); font-size: 14px; line-height: 1.4; background: color-mix(in srgb, currentColor 9%, transparent); }
  .ww-wait { font-size: 34px; letter-spacing: .3em; animation: ww-pulse 1.4s ease-in-out infinite; }
  @keyframes ww-pulse { 50% { opacity: .25; } }
  .ww-table { width: 100%; display: flex; flex-direction: column; gap: 4px; text-align: left; }
  .ww-tr { display: flex; align-items: center; gap: 10px; padding: 5px 10px 5px 6px; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--surface); color: var(--ink); }
  .ww-tr.dead .ww-tn { text-decoration: line-through; opacity: .6; }
  .ww-tr.win { border-color: var(--ok); box-shadow: inset 3px 0 0 var(--ok); }
  .ww-tn { flex: 1; min-width: 0; font-weight: 650; overflow-wrap: anywhere; }
  .ww-tr small { color: var(--muted); font-size: 13px; text-align: right; }
  .ww-more { width: 100%; text-align: left; }
  .ww-more summary { cursor: pointer; font-weight: 650; padding: 6px 0; }
  .ww-log { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; font-size: 14px; text-align: left; }
  .ww-log li { display: flex; gap: 8px; }
  .ww-log li b { flex: none; min-width: 4.6em; color: var(--muted); font-weight: 600; }
  .ww-log li.secret span { font-style: italic; }
  .ww-modal h3 { margin: 14px 0 8px; font-size: 15px; }
  @media (prefers-reduced-motion: reduce) {
    .ww-scr, .ww-card-role, .ww-dead, .ww-wait { animation: none; }
    .ww-play, .ww-play::before, .ww-meter i, .ww-pick, .ww-role { transition: none; }
  }`;

  App.register({
    id: 'werewolves',
    name: T('Werewolves', 'Weerwolven'),
    cat: 'logic',
    by: 'IAMichan',
    added: '2026-12-09',
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('The screen stays on during a round.', 'Het scherm blijft aan tijdens een ronde.') }, { by: 'IAMichan', date: '2026-12-09', what: T('Set up a game step by step: one question per screen, then an overview with Change and Start.', 'Stel een potje stap voor stap in: één vraag per scherm, daarna een overzicht met Wijzig en Start.') },
      { by: 'IAMichan', date: '2026-12-12', what: T('Fits a phone on its side.', 'Past op een liggende telefoon.') },
      { by: 'IAMichan', date: '2026-12-12', what: T('The seer wakes before the werewolves, as in the official game; a tied vote is explained.', 'De ziener wordt vóór de weerwolven wakker, zoals in het echte spel; een gelijke stemming wordt uitgelegd.') }
    ],
    desc: T('The phone narrates, the werewolves hunt at night. Unmask them before the village is gone.', 'De telefoon vertelt, de weerwolven jagen ’s nachts. Ontmasker ze voordat het dorp leeg is.'),
    icon: ICON,
    art: ART,
    tags: 'werewolf werewolves mafia wakkerdam weerwolf party group bluff deduction narrator game master spelleider liegen bluffen groep feest',
    badge: T('New', 'Nieuw'),
    players: { min: 5, max: 16 },
    // the narrator's voice speed only changes how it sounds; the potions only change the game in the Sandbox
    tune: [
      { key: 'voice', name: T('Narrator speed', 'Snelheid verteller'), desc: T('How fast the phone speaks when narration is on.', 'Hoe snel de telefoon praat als vertellen aan staat.'), min: 0.6, max: 1.6, step: 0.05, def: 0.95, feel: true, fmt: (v) => Math.round((v / 0.95) * 100) + '%' },
      { key: 'heal', name: T('Healing potions', 'Levensdrankjes'), desc: T('How often the witch may save the victim.', 'Hoe vaak de heks het slachtoffer mag redden.'), min: 0, max: 3, step: 1, def: 1, restart: true },
      { key: 'poison', name: T('Poison potions', 'Gifdrankjes'), desc: T('How often the witch may poison a player.', 'Hoe vaak de heks een speler mag vergiftigen.'), min: 0, max: 3, step: 1, def: 1, restart: true },
    ],
    setup: true,
    surprise: false,
    online: false,
    async: false,
    duel: false,
    help: T(`<p>The classic party game of bluffing and deduction for 5 to 16 players, with the phone as narrator. Every night the werewolves secretly eat a villager; every day the village votes out someone they suspect.</p>
      <h3>Getting ready</h3>
      <ul><li>Choose who leads: a <b>game master</b> who holds the phone and doesn't play (easiest), or <b>phone in the middle</b> so everyone plays and each role taps its own turn.</li>
      <li>Enter the names. The roles get a recommended mix for your group; change it if you like.</li>
      <li>Pass the phone around. Tap to see your role, tap to hide it, pass it on. Keep your role secret!</li></ul>
      <h3>Night and day</h3>
      <ul><li><b>Night:</b> everyone closes their eyes. The phone calls the roles one by one: the seer looks at someone's role, the werewolves pick a victim, the witch may heal the victim or poison someone (each potion once).</li>
      <li><b>Day:</b> the phone tells who died. Discuss, accuse and bluff, then vote: the player with the most votes is out. On a tie, nobody is voted out that day.</li>
      <li>The <b>hunter</b> shoots someone when they die. <b>Cupid</b> makes two players fall in love on the first night: if one dies, so does the other.</li></ul>
      <h3>Who wins?</h3>
      <ul><li>The <b>village</b> wins when all werewolves are gone.</li>
      <li>The <b>werewolves</b> win when they are as many as the others.</li>
      <li>The <b>lovers</b> win if they are the last two left, a werewolf and a villager.</li></ul>
      <p>Tap <b>Log</b> any time to see what happened. With spoken narration on, the phone reads every step aloud.</p>`,
    `<p>Het klassieke feestspel vol bluf en speurwerk voor 5 tot 16 spelers, met de telefoon als verteller. Elke nacht eten de weerwolven stiekem een dorpeling op; elke dag stemt het dorp iemand weg die ze verdenken.</p>
      <h3>Voorbereiden</h3>
      <ul><li>Kies wie leidt: een <b>spelleider</b> die de telefoon vasthoudt en niet meedoet (het makkelijkst), of <b>telefoon in het midden</b> zodat iedereen meespeelt en elke rol zelf tikt als hij aan de beurt is.</li>
      <li>Vul de namen in. De rollen krijgen een aanbevolen mix voor jullie groep; pas hem aan als je wilt.</li>
      <li>Geef de telefoon rond. Tik om je rol te zien, tik om hem te verbergen en geef door. Houd je rol geheim!</li></ul>
      <h3>Nacht en dag</h3>
      <ul><li><b>Nacht:</b> iedereen doet de ogen dicht. De telefoon roept de rollen één voor één: de ziener bekijkt iemands rol, de weerwolven kiezen een slachtoffer, de heks kan het slachtoffer redden of iemand vergiftigen (elk drankje één keer).</li>
      <li><b>Dag:</b> de telefoon vertelt wie er gestorven is. Overleg, beschuldig en bluf, en stem dan: wie de meeste stemmen krijgt, is af. Bij een gelijke stand gaat die dag niemand weg.</li>
      <li>De <b>jager</b> schiet iemand neer als hij sterft. <b>Cupido</b> laat in de eerste nacht twee spelers verliefd worden: sterft de een, dan sterft de ander ook.</li></ul>
      <h3>Wie wint?</h3>
      <ul><li>Het <b>dorp</b> wint als alle weerwolven weg zijn.</li>
      <li>De <b>weerwolven</b> winnen als ze net zo talrijk zijn als de rest.</li>
      <li>De <b>geliefden</b> winnen als zij als laatste twee over zijn, een weerwolf en een dorpeling.</li></ul>
      <p>Tik op elk moment op <b>Logboek</b> om te zien wat er gebeurd is. Met voorlezen aan leest de telefoon elke stap hardop voor.</p>`),
    controls: [
      { keys: ['Arrows', 'Tab'], pad: 'dpad', do: T('Move between buttons', 'Tussen knoppen bewegen') },
      { keys: 'Enter', pad: 'A', touch: T('Tap Show my role, then Hide my role', 'Tik op Toon mijn rol, dan Verberg mijn rol'), do: T('See your role and hide it', 'Je rol bekijken en verbergen') },
      { touch: T('Tap a player, then confirm', 'Tik een speler aan en bevestig'), do: T('Choose a player', 'Kies een speler') },
      { touch: T('Tap Continue or Next', 'Tik op Verder of Volgende'), do: T('Go to the next step', 'Naar de volgende stap') },
      { touch: T('Tap Log', 'Tik op Logboek'), do: T('See what happened', 'Bekijk wat er gebeurd is') },
    ],
    achievements: [
      { id: 'pack', name: T('Pack Leader', 'Roedelleider'), desc: T('The werewolves win a game.', 'De weerwolven winnen een spel.'), icon: 'moon', test: (e) => !!(e.data && e.data.winner === 'wolves') },
      { id: 'clean', name: T('Clean Hands', 'Schone handen'), desc: T('The village wins without voting out a single innocent.', 'Het dorp wint zonder één onschuldige weg te stemmen.'), icon: 'starFill', test: (e) => !!(e.data && e.data.winner === 'village' && e.data.innocent === 0) },
      { id: 'love', name: T('Love Wins', 'Liefde wint'), desc: T('The lovers are the last two standing.', 'De geliefden blijven als laatste twee over.'), icon: 'party', test: (e) => !!(e.data && e.data.winner === 'lovers') },
      { id: 'fullmoon', name: T('Full Moon', 'Volle maan'), desc: T('Play Werewolves with 12 or more players.', 'Speel Weerwolven met 12 of meer spelers.'), icon: 'users', test: (e) => !!(e.data && e.data.n >= 12) },
    ],
    css,

    mount(root, ctx) {
      const { h } = ctx;
      const app = h('div', { class: 'werewolves' });
      root.appendChild(app);
      const art = (k, cls) => ctx.svg(RART[k] || RART.villager, cls || 'ww-art-m', '0 0 48 48');
      const ico = (n) => App.icon(n);
      const defName = (i) => T('Player ', 'Speler ') + (i + 1);

      /* ---------- spoken narration ---------- */
      const canSpeak = typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance === 'function';
      let voiceOn = canSpeak && ctx.setting('voice', true) !== false;
      const want = App.lang === 'nl' ? 'nl-NL' : 'en-GB';
      const norm = (l) => String(l || '').replace('_', '-').toLowerCase();
      function pickVoice() {
        try {
          const vs = window.speechSynthesis.getVoices() || [];
          return vs.find((v) => norm(v.lang) === want.toLowerCase()) || vs.find((v) => norm(v.lang).startsWith(App.lang === 'nl' ? 'nl' : 'en')) || null;
        } catch { return null; }
      }
      if (canSpeak) try { window.speechSynthesis.getVoices(); } catch { /* voices load later */ }
      function say(text) {
        if (!voiceOn || !canSpeak || !text) return;
        try {
          window.speechSynthesis.cancel();
          const u = new window.SpeechSynthesisUtterance(text);
          u.lang = want;
          const v = pickVoice();
          if (v) u.voice = v;
          u.rate = ctx.tune('voice'); u.pitch = 0.95;
          window.speechSynthesis.speak(u);
        } catch { /* no speech: the text stays on screen */ }
      }
      function hush() { if (canSpeak) try { window.speechSynthesis.cancel(); } catch { /* ignore */ } }
      ctx.cleanup(hush);

      /* ---------- sounds: atmospheric but subtle ---------- */
      const seq = (notes, gap, type, vol, dur) => notes.forEach((f, i) => ctx.timeout(() => ctx.tone(f, dur || 0.16, type || 'sine', vol || 0.035), i * gap));
      const SND = {
        night: () => seq([392, 330, 262, 196], 230, 'triangle', 0.045, 0.3),
        howl: () => seq([300, 340, 400, 470, 520, 545, 520, 470, 400, 340], 65, 'sine', 0.03, 0.12),
        day: () => seq([392, 523, 659, 784], 140, 'sine', 0.045, 0.22),
        magic: () => seq([880, 1175, 1397, 1760], 80, 'sine', 0.022),
        bubble: () => seq([520, 700, 610, 820], 70, 'triangle', 0.03, 0.08),
        heart: () => seq([660, 880, 660, 880], 150, 'sine', 0.03, 0.12),
        death: () => { ctx.tone(196, 0.5, 'triangle', 0.06); ctx.timeout(() => ctx.tone(147, 0.7, 'triangle', 0.05), 260); ctx.vibrate([40, 60, 90]); },
        bang: () => { ctx.tone(110, 0.25, 'square', 0.05); ctx.vibrate(90); },
      };

      /* ---------- screen awake while playing ---------- */
      let unhold = null; // the shared screen wake lock (js/core/display.js App.wake)
      function wake(on) {
        if (on && !unhold) unhold = App.wake.hold();
        else if (!on && unhold) { unhold(); unhold = null; }
      }
      ctx.cleanup(() => wake(false));

      /* ---------- setup state (remembered) ---------- */
      const fromShell = ctx.mode === 'local' && Array.isArray(ctx.players) && ctx.players.length > 0;
      let rows;
      if (fromShell) rows = ctx.players.slice(0, 16).map((p, i) => ({ name: p.name || defName(i), avatar: p.avatar || '', src: i }));
      else {
        const saved = ctx.setting('names', null);
        rows = (Array.isArray(saved) && saved.length >= 5 ? saved.slice(0, 16) : Array.from({ length: 8 }, (_, i) => defName(i))).map((n) => ({ name: String(n || '').slice(0, 16), avatar: '', src: -1 }));
      }
      while (rows.length < 5) rows.push({ name: defName(rows.length), avatar: '', src: -1 });
      let narr = ctx.setting('narr', 'gm') === 'middle' ? 'middle' : 'gm';
      const savedRoles = ctx.setting('roles', null);
      let auto = !savedRoles || savedRoles.auto !== false;
      let cfg = fix(auto ? recommend(rows.length) : { wolves: +savedRoles.wolves || 1, seer: !!savedRoles.seer, witch: !!savedRoles.witch, hunter: !!savedRoles.hunter, cupid: !!savedRoles.cupid }, rows.length);
      let reveal = ctx.setting('reveal', true) !== false;
      let talk = +ctx.setting('talk', 120);
      if (!TALK.some((t) => t[0] === talk)) talk = 120;
      const saveRoles = () => ctx.setSetting('roles', Object.assign({ auto }, cfg));

      /* ---------- setup screen: a wizard (leading, players, roles, options), then an overview with Deal ---------- */
      const N = () => rows.length;
      const touch = () => { auto = false; saveRoles(); };
      function leadBody() {
        return ctx.cards([
          ['gm', T('Game master', 'Spelleider'), T('One person holds the phone and doesn’t play. Easiest.', 'Eén persoon houdt de telefoon vast en speelt niet mee. Het makkelijkst.')],
          ['middle', T('Phone in the middle', 'Telefoon in het midden'), T('Everyone plays. Each role taps its own turn.', 'Iedereen speelt. Elke rol tikt zelf als hij aan de beurt is.')],
        ], narr, (v) => { narr = v; ctx.setSetting('narr', v); }, T('Who leads the game?', 'Wie leidt het spel?'));
      }
      function playersBody() {
        const countEl = h('b', { 'aria-live': 'polite' });
        const namesEl = h('div', { class: 'ww-names' });
        function drawNames() {
          countEl.textContent = T(N() + ' players', N() + ' spelers');
          minus.disabled = N() <= 5; plus.disabled = N() >= 16;
          namesEl.replaceChildren(...rows.map((r, i) => {
            const inp = h('input', { class: 'input', value: r.name, maxlength: 16, placeholder: defName(i), 'aria-label': T('Name of player ', 'Naam van speler ') + (i + 1),
              oninput: () => { r.name = inp.value; },
              onchange: () => { r.name = inp.value.replace(/\s+/g, ' ').trim(); inp.value = r.name; } });
            return h('div', { class: 'ww-name' }, inp,
              h('button', { type: 'button', class: 'icon-btn', disabled: N() <= 5, 'aria-label': T('Remove ', 'Verwijder ') + (r.name || defName(i)),
                onclick: () => { if (N() <= 5) return; rows.splice(i, 1); changedCount(); } }, ico('x')));
          }));
        }
        function changedCount() {
          cfg = auto ? recommend(N()) : fix(cfg, N());
          drawNames();
        }
        function setCount(d) {
          if (d > 0 && N() < 16) rows.push({ name: defName(N()), avatar: '', src: -1 });
          else if (d < 0 && N() > 5) rows.pop();
          else return;
          ctx.sfx.tap();
          changedCount();
          if (d > 0) { const ins = namesEl.querySelectorAll('input'); ins[ins.length - 1] && ins[ins.length - 1].select && ins[ins.length - 1].select(); }
        }
        const minus = h('button', { type: 'button', class: 'btn ww-step', 'aria-label': T('One player less', 'Eén speler minder'), onclick: () => setCount(-1) }, '−');
        const plus = h('button', { type: 'button', class: 'btn ww-step', 'aria-label': T('One player more', 'Eén speler meer'), onclick: () => setCount(1) }, '+');
        drawNames();
        return [h('div', { class: 'ww-stepper' }, minus, countEl, plus), namesEl];
      }
      function rolesBody() {
        const rolesEl = h('div', { class: 'ww-roles' });
        const recEl = h('div', { class: 'ww-rec' });
        const meterDot = h('i');
        const balMsg = h('span', { class: 'ww-balmsg' });
        function drawRoles() {
          const n = N(), v = villagers(cfg, n);
          const change = () => { touch(); drawRoles(); };
          const wm = h('button', { type: 'button', class: 'btn ww-step sm', 'aria-label': T('One werewolf less', 'Eén weerwolf minder'), disabled: cfg.wolves <= 1, onclick: () => { cfg.wolves--; ctx.sfx.tap(); change(); } }, '−');
          const wp = h('button', { type: 'button', class: 'btn ww-step sm', 'aria-label': T('One werewolf more', 'Eén weerwolf meer'), disabled: cfg.wolves >= maxWolves(n) || v < 1,
            onclick: () => { if (cfg.wolves < maxWolves(n) && villagers(cfg, n) >= 1) { cfg.wolves++; ctx.sfx.tap(); change(); } } }, '+');
          rolesEl.replaceChildren(
            h('div', { class: 'ww-role wide on' }, art('wolf'), h('span', null, ROLES.wolf.name, h('small', null, T('1 to ' + maxWolves(n) + ' for ' + n + ' players', '1 tot ' + maxWolves(n) + ' bij ' + n + ' spelers'))),
              h('div', { class: 'ww-count' }, wm, h('b', null, String(cfg.wolves)), wp)),
            ...SPECIAL.map((k) => h('button', { type: 'button', class: 'ww-role', 'aria-pressed': String(!!cfg[k]), onclick: () => {
              if (!cfg[k] && villagers(cfg, n) < 1) return ctx.toast(T('Not enough players for another role', 'Niet genoeg spelers voor nog een rol'));
              cfg[k] = !cfg[k]; ctx.sfx.tap(); change();
            } }, art(k), h('span', null, ROLES[k].name, h('small', null, cfg[k] ? T('In the game', 'Doet mee') : T('Off', 'Uit'))))),
            h('div', { class: 'ww-role fixed' + (v > 0 ? '' : ' none') }, art('villager'), h('span', null, ROLES.villager.name, h('small', null, T(v + ' (the rest)', v + ' (de rest)')))));
          recEl.replaceChildren(auto
            ? h('small', { class: 'pg-note' }, T('Recommended for ' + n, 'Aanbevolen bij ' + n))
            : h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { auto = true; cfg = recommend(n); saveRoles(); ctx.sfx.tap(); drawRoles(); } }, ico('restart'), T('Recommended', 'Aanbevolen')));
          const b = balance(cfg, n);
          meterDot.style.left = (b.pos * 100).toFixed(1) + '%';
          balMsg.className = 'ww-balmsg ' + (b.kind === 'ok' ? 'ok' : 'off');
          balMsg.textContent = b.kind === 'ok' ? T('Balanced', 'In balans') : b.kind === 'wolves' ? T('Hard for the village', 'Zwaar voor het dorp') : T('Easy for the village', 'Makkelijk voor het dorp');
        }
        cfg = fix(cfg, N());
        drawRoles();
        return [recEl, rolesEl,
          h('div', { class: 'ww-bal' },
            h('div', { class: 'ww-head' }, h('small', { class: 'pg-note' }, T('Balance', 'Balans')), balMsg),
            h('div', { class: 'ww-meter', 'aria-hidden': 'true' }, meterDot),
            h('div', { class: 'ww-ends', 'aria-hidden': 'true' }, h('span', null, T('Werewolves', 'Weerwolven')), h('span', null, T('Village', 'Dorp'))))];
      }
      function optionsBody() {
        return [
          h('div', { class: 'ww-opt' }, h('span', null, T('Time to discuss each day', 'Overlegtijd per dag')), ctx.seg(TALK, talk, (v) => { talk = v; ctx.setSetting('talk', v); })),
          ctx.toggle(T('Show the role of players who die', 'Laat de rol zien van wie sterft'), reveal, (v) => { reveal = v; ctx.setSetting('reveal', v); }),
          canSpeak ? ctx.toggle(T('Read the narration aloud', 'Verhaal hardop voorlezen'), voiceOn, (v) => { voiceOn = v; ctx.setSetting('voice', v); if (v) say(T('Hello village.', 'Hallo dorp.')); else hush(); }) : null,
        ].filter(Boolean);
      }
      const rolesText = () => {
        const n = N(), c = fix(cfg, n), v = villagers(c, n);
        const many = (k, name) => (k > 1 ? k + '× ' : '') + name;
        return [many(c.wolves, ROLES.wolf.name), ...SPECIAL.filter((k) => c[k]).map((k) => ROLES[k].name), v > 0 ? many(v, ROLES.villager.name) : null].filter(Boolean).join(' · ');
      };
      const optionsText = () => [
        talk ? T('Discuss ' + (TALK.find((t) => t[0] === talk) || TALK[0])[1], 'Overleg ' + (TALK.find((t) => t[0] === talk) || TALK[0])[1]) : T('No discussion timer', 'Geen overlegtimer'),
        reveal ? T('roles shown on death', 'rol zichtbaar bij sterven') : T('roles stay secret', 'rollen blijven geheim'),
        canSpeak ? (voiceOn ? T('read aloud', 'voorlezen aan') : T('not read aloud', 'voorlezen uit')) : null,
      ].filter(Boolean).join(' · ');
      function renderSetup() {
        const wizard = ctx.wizard({
          steps: [
            { label: T('Leader', 'Leiding'), title: T('Who leads the game?', 'Wie leidt het spel?'), hint: T('The phone deals the roles and narrates the night. Who holds it?', 'De telefoon deelt de rollen uit en vertelt de nacht. Wie houdt hem vast?'),
              body: leadBody, summary: () => (narr === 'gm' ? T('Game master', 'Spelleider') : T('Phone in the middle', 'Telefoon in het midden')) },
            { label: T('Players', 'Spelers'), title: T('Who is playing?', 'Wie spelen er mee?'),
              // read at every visit: the list depends on who leads
              get hint() {
                return narr === 'gm'
                  ? T('5 to 16 players. Only the players: the game master is not on the list.', '5 tot 16 spelers. Alleen de spelers: de spelleider staat niet in de lijst.')
                  : T('5 to 16 players. Everyone plays. The phone lies in the middle.', '5 tot 16 spelers. Iedereen speelt mee. De telefoon ligt in het midden.');
              },
              body: playersBody, summary: () => T(N() + ' players: ', N() + ' spelers: ') + rows.map((r, i) => r.name.trim() || defName(i)).join(', ') },
            { label: T('Roles', 'Rollen'), title: T('Which roles are in the game?', 'Welke rollen doen mee?'), hint: T('Tap a role to add or remove it. Everyone else is a villager.', 'Tik op een rol om hem toe te voegen of weg te halen. De rest is burger.'),
              body: rolesBody, summary: rolesText },
            { label: T('Options', 'Opties'), title: T('A few last choices', 'Nog een paar keuzes'), hint: T('You can change reading aloud during the game too.', 'Voorlezen kun je tijdens het spel ook nog aan- of uitzetten.'),
              body: optionsBody, summary: optionsText },
          ],
          remember: 'setup',
          done: { label: T('Deal the roles', 'Rollen uitdelen'), icon: 'play', onClick: start },
        });
        app.replaceChildren(
          h('div', { class: 'ww-card ww-hero' }, ctx.svg(ART, '', '0 0 48 48'),
            h('div', null, h('h2', null, T('Werewolves', 'Weerwolven')), h('p', null, T('5 to 16 players, one phone. The phone deals the roles and narrates the night.', '5 tot 16 spelers, één telefoon. De telefoon deelt de rollen uit en vertelt de nacht.')))),
          h('div', { class: 'ww-card ww-wiz' }, wizard));
      }

      /* ---------- the game ---------- */
      let G = null;          // the running game
      let play = null, main = null, phaseEl = null;
      let scr = 0, tick = null, depth = 0, at = '';
      const P = (i) => G.players[i];
      const nm = (i) => P(i).name;
      const isWolf = (i) => P(i).role === 'wolf';
      const alive = () => G.players.map((_, i) => i).filter((i) => P(i).alive);
      const has = (role) => G.players.some((p) => p.role === role);
      const holder = (role) => G.players.findIndex((p) => p.role === role);
      const roleName = (i) => ROLES[P(i).role].name;
      const gm = () => G.narr === 'gm';
      const list = (ids) => ids.map(nm).join(T(' and ', ' en '));

      function start() {
        const N = rows.length;
        const names = rows.map((r, i) => r.name.replace(/\s+/g, ' ').trim() || defName(i));
        // two players with the same name: number the second one
        names.forEach((n, i) => { let k = 2, m = n; while (names.slice(0, i).includes(m)) m = n + ' ' + k++; names[i] = m; });
        if (!fromShell) ctx.setSetting('names', names);
        cfg = fix(cfg, N);
        const deck = [];
        for (let i = 0; i < cfg.wolves; i++) deck.push('wolf');
        SPECIAL.forEach((k) => { if (cfg[k]) deck.push(k); });
        while (deck.length < N) deck.push('villager');
        const roles = ctx.shuffle(deck);
        G = {
          players: rows.map((r, i) => ({ name: names[i], src: r.src, role: roles[i], alive: true, when: '' })),
          narr, reveal, talk, kind: 'deal', night: 0, day: 0, heal: ctx.tune('heal'), poison: ctx.tune('poison'), lovers: null,
          victim: null, healed: false, poisoned: null, log: [], over: false, result: null, innocent: 0, seerWolves: 0,
        };
        depth = 0; at = '';
        ctx.sfx.good();
        openPlay();
        deal(0);
      }

      function openPlay() {
        phaseEl = h('div', { class: 'ww-phase' });
        main = h('div', { class: 'ww-main' });
        const voiceBtn = canSpeak ? h('button', { type: 'button', class: 'btn ghost ww-ib', 'aria-pressed': String(voiceOn), 'aria-label': T('Read aloud', 'Voorlezen'), title: T('Read aloud', 'Voorlezen'), onclick: () => {
          voiceOn = !voiceOn; ctx.setSetting('voice', voiceOn);
          voiceBtn.setAttribute('aria-pressed', String(voiceOn));
          voiceBtn.replaceChildren(ico(voiceOn ? 'volume' : 'mute'));
          if (!voiceOn) hush();
        } }, ico(voiceOn ? 'volume' : 'mute')) : null;
        play = h('div', { class: 'ww-play night', role: 'dialog', 'aria-label': T('Werewolves', 'Weerwolven') },
          h('div', { class: 'ww-top' },
            h('button', { type: 'button', class: 'btn ghost ww-ib', 'aria-label': T('Stop the game', 'Spel stoppen'), title: T('Stop the game', 'Spel stoppen'), onclick: quit }, ico('x')),
            phaseEl, voiceBtn,
            h('button', { type: 'button', class: 'btn sm ghost ww-logbtn', onclick: openLog }, T('Log', 'Logboek'))),
          main);
        root.appendChild(play);
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        wake(true);
      }
      function closePlay() {
        scr++;
        if (tick) clearInterval(tick);
        hush(); wake(false);
        if (play) play.remove();
        play = null;
      }
      function quit() {
        if (G && G.over) { closePlay(); renderSetup(); return; }
        App.modal((close) => [h('h2', null, T('Stop this game?', 'Dit spel stoppen?')),
          h('p', { class: 'sub' }, T('The roles are lost and you go back to the setup.', 'De rollen gaan verloren en je gaat terug naar het instellen.')),
          h('div', { class: 'actions' },
            h('button', { class: 'btn', onclick: close }, T('Keep playing', 'Verder spelen')),
            h('button', { class: 'btn danger', onclick: () => { close(); if (G) G.over = true; closePlay(); renderSetup(); } }, T('Stop', 'Stoppen')))]);
      }

      /** Top bar: the phase and how many are alive; night look for dealing and nights. */
      function phase(kind) {
        G.kind = kind;
        const n = alive().length;
        const label = kind === 'night' ? T('Night ', 'Nacht ') + G.night : kind === 'day' ? T('Day ', 'Dag ') + G.day : kind === 'deal' ? T('Dealing the roles', 'Rollen uitdelen') : T('Game over', 'Einde');
        if (kind === 'night' || kind === 'day') at = label;
        phaseEl.replaceChildren(...[label, kind === 'deal' ? null : h('small', null, ' · ' + T(n + ' alive', n + ' in leven'))].filter(Boolean));
        play.classList.toggle('night', kind === 'night' || kind === 'deal' || (kind === 'end' && G.result === 'wolves'));
      }
      /** Replaces the screen; timers of the previous screen stop. */
      function show(...kids) {
        scr++;
        if (tick) { clearInterval(tick); tick = null; }
        main.replaceChildren(h('div', { class: 'ww-scr' }, ...kids));
        main.scrollTop = 0;
      }
      /** A timeout that only fires if the screen did not change meanwhile. */
      function later(ms, fn) { const s = scr; ctx.timeout(() => { if (s === scr && G && !G.over) fn(); }, ms); }
      const spacer = () => h('div', { class: 'ww-spacer' });
      const foot = (...b) => h('div', { class: 'ww-foot' }, ...b);
      const btn = (label, fn, cls, icon) => h('button', { type: 'button', class: 'btn ' + (cls == null ? 'primary' : cls), onclick: fn }, icon ? ico(icon) : null, label);
      const note = (text) => h('p', { class: 'ww-note' }, text);
      /** Log entry: full is for the game master (and the end), pub for everyone; secret entries only show in full. */
      function log(full, pub, secret) { G.log.push({ at: at || T('Start', 'Begin'), full, pub: pub == null ? full : pub, secret: !!secret }); }

      /** Player buttons: tap to choose, then confirm. o: { count, label(sel), done(sel), extra, roles } */
      function picker(ids, o) {
        const count = o.count || 1, sel = [];
        const confirm = h('button', { type: 'button', class: 'btn primary', disabled: true, onclick: () => { if (sel.length === count) o.done(sel.slice()); } });
        const upd = () => {
          confirm.disabled = sel.length !== count;
          confirm.textContent = sel.length === count ? o.label(sel) : count === 1 ? T('Tap a player', 'Tik een speler aan') : T('Tap ' + count + ' players', 'Tik ' + count + ' spelers aan');
        };
        const btns = ids.map((i) => h('button', { type: 'button', class: 'ww-pick', 'aria-pressed': 'false', onclick: () => {
          const k = sel.indexOf(i);
          if (k >= 0) sel.splice(k, 1);
          else { if (sel.length >= count) sel.shift(); sel.push(i); }
          btns.forEach((b, j) => b.setAttribute('aria-pressed', String(sel.includes(ids[j]))));
          ctx.sfx.tap(); ctx.vibrate(8); upd();
        } }, o.roles ? art(P(i).role, 'ww-art-s') : null, h('span', null, nm(i))));
        upd();
        return [h('div', { class: 'ww-grid', role: 'group' }, btns), spacer(), foot(confirm, o.extra || null)];
      }
      const run = (steps, done) => { let i = 0; const next = () => { if (G.over) return; if (i >= steps.length) return done(); steps[i++](next); }; next(); };

      /* ---------- dealing: pass the phone ---------- */
      function deal(k) {
        phase('deal');
        const p = P(k);
        show(art('back', 'ww-art-l'),
          h('h2', null, T('Pass the phone to ', 'Geef de telefoon aan ') + p.name),
          h('p', null, T('Only ' + p.name + ' may look at the screen now.', 'Alleen ' + p.name + ' mag nu naar het scherm kijken.')),
          h('p', null, T('Player ' + (k + 1) + ' of ' + G.players.length, 'Speler ' + (k + 1) + ' van ' + G.players.length)),
          spacer(), foot(btn(T("I'm " + p.name + ': show my role', 'Ik ben ' + p.name + ': toon mijn rol'), () => showRole(k), 'primary', 'lock')));
      }
      function showRole(k) {
        const p = P(k), R = ROLES[p.role];
        ctx.sfx.soft(); ctx.vibrate(20);
        const pack = p.role === 'wolf' ? G.players.filter((q, j) => j !== k && q.role === 'wolf').map((q) => q.name) : [];
        show(h('div', { class: 'ww-card-role' }, art(p.role, 'ww-art-l'),
          h('span', { class: 'ww-team ' + R.team }, R.team === 'wolves' ? T('Werewolves', 'Weerwolven') : T('Village', 'Dorp')),
          h('h2', null, R.name), h('p', null, R.text), h('p', { class: 'ww-goal' }, R.goal),
          pack.length ? h('p', null, h('b', null, T('Your pack: ', 'Jouw roedel: ')), pack.join(', ')) : null),
          spacer(), foot(btn(T('Hide my role', 'Verberg mijn rol'), () => { ctx.sfx.tap(); if (k + 1 < G.players.length) deal(k + 1); else dealt(); }, 'primary', 'check')));
      }
      function dealt() {
        log(T('Roles dealt to ' + G.players.length + ' players', 'Rollen uitgedeeld aan ' + G.players.length + ' spelers'));
        show(art('night', 'ww-art-l'),
          h('h2', null, T('Everyone knows their role', 'Iedereen kent zijn rol')),
          h('p', null, gm()
            ? T('Give the phone back to the game master. Game master: tap Log at any time to see every role.', 'Geef de telefoon terug aan de spelleider. Spelleider: tik op elk moment op Logboek om alle rollen te zien.')
            : T('Put the phone in the middle, where everyone can reach it. It tells you what to do.', 'Leg de telefoon in het midden, waar iedereen erbij kan. Hij vertelt wat je moet doen.')),
          spacer(), foot(btn(T('Start the first night', 'Begin de eerste nacht'), nightStart, 'primary', 'moon')));
      }

      /* ---------- night ---------- */
      function nightStart() {
        if (G.over) return;
        G.night++; G.victim = null; G.healed = false; G.poisoned = null;
        phase('night');
        const steps = [stepSleep];
        if (G.night === 1 && has('cupid')) steps.push(stepCupid, stepLovers);
        if (has('seer')) steps.push(stepSeer);
        steps.push(stepWolves);
        if (has('witch')) steps.push(stepWitch);
        run(steps, dawn);
      }
      function stepSleep(next) {
        SND.night();
        const txt = T('Night falls over the village. Everybody, close your eyes.', 'De nacht valt over het dorp. Iedereen, ogen dicht.');
        say(txt);
        show(art('night', 'ww-art-l'), h('h2', null, T('Night ', 'Nacht ') + G.night), h('p', { class: 'ww-say' }, txt),
          note(gm() ? T('Wait until every eye is closed, then continue.', 'Wacht tot alle ogen dicht zijn en ga dan verder.') : T('Tap Continue, then close your eyes too.', 'Tik op Verder en doe dan ook je ogen dicht.')),
          spacer(), foot(btn(T('Continue', 'Verder'), next, 'primary', 'arrowR')));
      }
      /** One role's turn. o: { role, wake, sleep, can, sound, act(head, done) }.
          A role that is out still gets a short silent turn, so the others learn nothing from it. */
      function roleStep(o, next) {
        say(o.wake);
        if (o.sound) o.sound();
        const head = () => [art(o.role, 'ww-art-m'), h('h2', { class: 'ww-say' }, o.wake)];
        const sleep = () => {
          say(o.sleep);
          show(art(o.role, 'ww-art-m'), h('h2', { class: 'ww-say' }, o.sleep), spacer(), foot(btn(T('Next', 'Volgende'), next, 'primary', 'arrowR')));
          if (!gm()) later(3500, next);
        };
        if (!o.can) {
          if (gm()) show(...head(), note(T('Nobody can act here now. Read it out anyway, wait a few seconds so nobody notices, then continue.', 'Niemand kan hier nu iets doen. Lees het toch voor, wacht een paar tellen zodat niemand iets merkt en ga dan verder.')), spacer(), foot(btn(T('Continue', 'Verder'), sleep, 'primary', 'arrowR')));
          else { show(...head(), h('div', { class: 'ww-wait', 'aria-hidden': 'true' }, '•••')); later(4000 + ctx.rand(3000), sleep); }
          return;
        }
        if (gm()) o.act(head, sleep);
        else show(...head(), h('p', null, T('Only you look at the phone. Tap when you are ready.', 'Alleen jij kijkt naar de telefoon. Tik als je klaar bent.')),
          spacer(), foot(btn(T("I'm awake", 'Ik ben wakker'), () => { ctx.sfx.tap(); o.act(head, sleep); }, 'primary', 'play')));
      }
      function stepCupid(next) {
        const c = holder('cupid');
        roleStep({ role: 'cupid', can: c >= 0 && P(c).alive, sound: SND.heart,
          wake: T('Cupid, open your eyes. Choose two players who fall in love.', 'Cupido, open je ogen. Kies twee spelers die verliefd worden.'),
          sleep: T('Cupid, tap your two lovers softly on the shoulder, then close your eyes.', 'Cupido, tik je twee geliefden zachtjes op de schouder en doe dan je ogen dicht.'),
          act(head, done) {
            show(...head(), ...picker(alive(), { count: 2, roles: gm(), label: () => T('Make them lovers', 'Maak ze verliefd'), done: (sel) => {
              G.lovers = sel; SND.heart();
              log(T('Cupid made ' + list(sel) + ' lovers', 'Cupido maakte ' + list(sel) + ' verliefd'), null, true);
              done();
            } }));
          } }, next);
      }
      function stepLovers(next) {
        if (!G.lovers) return next();
        const txt = T('Lovers, open your eyes and look at each other. You live and die together. Now close your eyes again.', 'Geliefden, open je ogen en kijk elkaar aan. Jullie leven en sterven samen. Doe je ogen nu weer dicht.');
        say(txt);
        show(art('cupid', 'ww-art-m'), h('h2', { class: 'ww-say' }, txt),
          gm() ? note(T('The lovers: ', 'De geliefden: ') + list(G.lovers)) : null,
          spacer(), foot(btn(T('Next', 'Volgende'), next, 'primary', 'arrowR')));
        if (!gm()) later(9000, next);
      }
      function stepWolves(next) {
        roleStep({ role: 'wolf', can: true, sound: SND.howl,
          wake: T('Werewolves, open your eyes and choose a victim.', 'Weerwolven, open je ogen en kies een slachtoffer.'),
          sleep: T('Werewolves, close your eyes.', 'Weerwolven, ogen dicht.'),
          act(head, done) {
            show(...head(),
              h('p', null, gm() ? T('Tap the player the werewolves point at.', 'Tik de speler aan die de weerwolven aanwijzen.') : T('Agree without a sound, then tap your victim.', 'Kies samen zonder geluid en tik je slachtoffer aan.')),
              ...picker(alive().filter((i) => !isWolf(i)), { roles: gm(), label: (s) => T('Choose ', 'Kies ') + nm(s[0]), done: ([v]) => {
                G.victim = v;
                log(T('The werewolves chose ', 'De weerwolven kozen ') + nm(v), null, true);
                done();
              } }));
          } }, next);
      }
      function stepSeer(next) {
        const s = holder('seer');
        roleStep({ role: 'seer', can: s >= 0 && P(s).alive, sound: SND.magic,
          wake: T('Seer, open your eyes. Whose role do you want to see?', 'Ziener, open je ogen. Van wie wil je de rol zien?'),
          sleep: T('Seer, close your eyes.', 'Ziener, ogen dicht.'),
          act(head, done) {
            show(...head(), ...picker(alive().filter((i) => i !== s), { roles: gm(), label: (x) => T('Look at ', 'Bekijk ') + nm(x[0]), done: ([v]) => {
              if (isWolf(v)) G.seerWolves++;
              log(T('The seer looked at ', 'De ziener bekeek ') + nm(v) + ': ' + roleName(v), null, true);
              SND.magic(); ctx.vibrate(20);
              show(h('div', { class: 'ww-card-role' }, art(P(v).role, 'ww-art-l'), h('h2', null, nm(v)),
                h('span', { class: 'ww-team ' + ROLES[P(v).role].team }, roleName(v))),
                gm() ? note(T('Point at the card, so only the seer sees it.', 'Wijs de kaart aan, zodat alleen de ziener hem ziet.')) : null,
                spacer(), foot(btn(T('Done', 'Klaar'), done, 'primary', 'check')));
            } }));
          } }, next);
      }
      function stepWitch(next) {
        const w = holder('witch');
        roleStep({ role: 'witch', can: w >= 0 && P(w).alive && (G.heal || G.poison), sound: SND.bubble,
          wake: T('Witch, open your eyes.', 'Heks, open je ogen.'),
          sleep: T('Witch, close your eyes.', 'Heks, ogen dicht.'),
          act(head, done) {
            const v = G.victim;
            const victim = () => (v == null ? null : h('p', null, T('Tonight the werewolves chose ', 'Vannacht kozen de weerwolven '), h('b', null, nm(v)), '.'));
            const poison = () => {
              if (!G.poison) return done();
              show(...head(), h('p', null, T('Do you want to use your poison? Choose a player, or skip.', 'Wil je je gif gebruiken? Kies een speler, of sla over.')),
                ...picker(alive().filter((i) => i !== w && !(i === v && !G.healed)), { roles: gm(), label: (x) => T('Poison ', 'Vergiftig ') + nm(x[0]),
                  extra: btn(T('No poison', 'Geen gif'), done, ''),
                  done: ([t]) => { G.poison--; G.poisoned = t; SND.bubble(); log(T('The witch poisoned ', 'De heks vergiftigde ') + nm(t), null, true); done(); } }));
            };
            if (G.heal && v != null) {
              show(...head(), victim(), h('p', null, T('Use your healing potion to save them?', 'Gebruik je je levensdrankje om te redden?')),
                spacer(), foot(
                  btn(T('Heal ', 'Red ') + nm(v), () => { G.heal--; G.healed = true; SND.bubble(); log(T('The witch healed ', 'De heks redde ') + nm(v), null, true); poison(); }, 'primary', 'check'),
                  btn(T("Don't heal", 'Niet redden'), poison, '')));
            } else {
              show(...head(), victim(), note(T('Your healing potion is used up.', 'Je levensdrankje is op.')), spacer(), foot(btn(T('Continue', 'Verder'), poison, 'primary', 'arrowR')));
            }
          } }, next);
      }

      /* ---------- day ---------- */
      const NIGHTLY = { wolves: 1, poison: 1 };
      function cause(c, full) {
        if (!full && NIGHTLY[c]) return T('did not survive the night', 'heeft de nacht niet overleefd');
        return {
          wolves: T('was eaten by the werewolves', 'is opgegeten door de weerwolven'),
          poison: T('was poisoned by the witch', 'is vergiftigd door de heks'),
          lynch: T('was voted out by the village', 'is weggestemd door het dorp'),
          hunter: T('was shot by the hunter', 'is neergeschoten door de jager'),
          grief: T('died of a broken heart', 'stierf aan een gebroken hart'),
        }[c];
      }
      function kill(i, c) {
        const p = P(i);
        p.alive = false; p.when = at; p.cause = c;
        const role = ' (' + roleName(i) + ')';
        log(p.name + ' ' + cause(c, true) + role, p.name + ' ' + cause(c, false) + (G.reveal ? role : ''));
      }
      function dawn() {
        G.day = G.night;
        phase('day');
        SND.day();
        const ds = [];
        if (G.victim != null && !G.healed) ds.push({ i: G.victim, c: 'wolves' });
        if (G.poisoned != null && !ds.some((d) => d.i === G.poisoned)) ds.push({ i: G.poisoned, c: 'poison' });
        if (!ds.length) {
          const txt = T('Everybody, wake up! Nobody died tonight.', 'Iedereen wakker worden! Er is vannacht niemand gestorven.');
          say(txt);
          log(T('Nobody died in the night', 'Niemand stierf in de nacht'));
          show(art('day', 'ww-art-l'), h('h2', null, T('Day ', 'Dag ') + G.day), h('p', { class: 'ww-say' }, txt), spacer(),
            foot(btn(T('Continue', 'Verder'), discuss, 'primary', 'arrowR')));
          return;
        }
        const ids = ds.map((d) => d.i);
        deaths(ds, T('Day ', 'Dag ') + G.day, T('Everybody, wake up! ', 'Iedereen wakker worden! ') + T(list(ids) + ' did not survive the night.', list(ids) + (ids.length > 1 ? ' hebben de nacht niet overleefd.' : ' heeft de nacht niet overleefd.')), discuss);
      }
      /** Deaths on one screen, then their consequences (grief, the hunter), then the win check. */
      function deaths(ds, title, lead, done) {
        ds = ds.filter((d) => P(d.i).alive);
        ds.forEach((d) => kill(d.i, d.c));
        phase(G.kind === 'night' ? 'day' : G.kind);
        say(lead);
        SND.death();
        show(h('h2', null, title), h('p', { class: 'ww-say' }, lead),
          h('div', { class: 'ww-deadlist' }, ds.map((d, k) => h('div', { class: 'ww-dead', style: { animationDelay: k * 0.12 + 's' } },
            art(G.reveal ? P(d.i).role : 'grave', ''),
            h('div', null, h('b', null, nm(d.i)), h('small', null, cause(d.c, false)),
              h('small', null, G.reveal ? T('Role: ', 'Rol: ') + roleName(d.i) : T('Their role stays secret.', 'Zijn of haar rol blijft geheim.')))))),
          spacer(), foot(btn(T('Continue', 'Verder'), () => after(ds, done), 'primary', 'arrowR')));
      }
      function after(ds, done) {
        const tasks = [];
        ds.forEach((d) => {
          if (G.lovers && G.lovers.includes(d.i)) {
            const o = G.lovers[0] === d.i ? G.lovers[1] : G.lovers[0];
            tasks.push((nx) => (P(o).alive ? grief(o, d.i, nx) : nx()));
          }
          if (P(d.i).role === 'hunter') tasks.push((nx) => hunter(d.i, nx));
        });
        depth++;
        run(tasks, () => {
          depth--;
          if (depth === 0) { const w = winner(); if (w) return end(w); }
          done();
        });
      }
      function grief(o, lost, nx) {
        SND.heart();
        deaths([{ i: o, c: 'grief' }], T('A broken heart', 'Een gebroken hart'),
          T(nm(o) + ' cannot live without ' + nm(lost) + ' and dies of grief.', nm(o) + ' kan niet leven zonder ' + nm(lost) + ' en sterft van verdriet.'), nx);
      }
      function hunter(hi, nx) {
        const targets = alive();
        if (!targets.length) return nx();
        const txt = T(nm(hi) + ' was the hunter! With a last shot, the hunter takes someone along.', nm(hi) + ' was de jager! Met een laatste schot neemt de jager iemand mee.');
        say(txt);
        show(art('hunter', 'ww-art-m'), h('h2', { class: 'ww-say' }, txt),
          h('p', null, T('Hunter, point at a player. Tap who it is.', 'Jager, wijs een speler aan. Tik aan wie het is.')),
          ...picker(targets, { label: (s) => T('Shoot ', 'Schiet op ') + nm(s[0]),
            extra: btn(T("Don't shoot", 'Niet schieten'), () => { log(T('The hunter did not shoot', 'De jager schoot niet')); nx(); }, 'ghost'),
            done: ([t]) => { SND.bang(); deaths([{ i: t, c: 'hunter' }], T('Bang!', 'Pang!'), T(nm(hi) + ' shot ' + nm(t) + '.', nm(hi) + ' schoot ' + nm(t) + ' neer.'), nx); } }));
      }
      function discuss() {
        if (G.over) return;
        phase('day');
        if (!G.talk) return vote();
        let left = G.talk * 1000, running = true, last = performance.now(), lastSec = -1;
        const tEl = h('div', { class: 'ww-timer', role: 'timer' });
        const pauseLabel = h('span', null, T('Pause', 'Pauze'));
        const draw = () => {
          const sec = Math.max(0, Math.ceil(left / 1000));
          tEl.textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
          tEl.classList.toggle('low', sec <= 10);
          if (sec !== lastSec && sec <= 5 && sec > 0 && lastSec !== -1) ctx.tone(880, 0.06, 'square', 0.025);
          lastSec = sec;
        };
        const txt = T('Discuss! Who do you think is a werewolf?', 'Overleg! Wie is volgens jullie een weerwolf?');
        say(txt);
        show(art('day', 'ww-art-m'), h('h2', { class: 'ww-say' }, txt),
          h('p', null, T('Accuse, defend, bluff. The dead stay silent.', 'Beschuldig, verdedig, bluf. De doden zwijgen.')),
          tEl,
          h('div', { class: 'ww-row' },
            h('button', { type: 'button', class: 'btn', onclick: () => { running = !running; last = performance.now(); pauseLabel.textContent = running ? T('Pause', 'Pauze') : T('Resume', 'Verder'); } }, pauseLabel),
            h('button', { type: 'button', class: 'btn', onclick: () => { left += 30000; draw(); } }, '+30 s')),
          spacer(), foot(btn(T('To the vote', 'Naar de stemming'), vote, 'primary', 'arrowR')));
        draw();
        tick = ctx.interval(() => {
          const now = performance.now();
          if (running && left > 0) {
            left -= now - last;
            if (left <= 0) {
              left = 0;
              ctx.tone(330, 0.4, 'triangle', 0.07); ctx.vibrate([60, 60, 60]);
              say(T("Time's up! Time to vote.", 'De tijd is om! Tijd om te stemmen.'));
            }
            draw();
          }
          last = now;
        }, 250);
      }
      function vote() {
        if (G.over) return;
        const txt = T('Time to vote. Who will the village vote out?', 'Tijd om te stemmen. Wie stemt het dorp weg?');
        say(txt);
        show(h('h2', { class: 'ww-say' }, txt),
          h('p', null, T('Count to three and everyone points at a player. Tap who gets the most votes. A tie? Then nobody goes today.', 'Tel tot drie en iedereen wijst iemand aan. Tik aan wie de meeste stemmen krijgt. Gelijke stand? Dan gaat er vandaag niemand weg.')),
          ...picker(alive(), { label: (s) => T('Vote out ', 'Stem weg: ') + nm(s[0]),
            extra: btn(T('Nobody today', 'Vandaag niemand'), () => { ctx.sfx.soft(); log(T('The village voted out nobody', 'Het dorp stemde niemand weg')); nightStart(); }, 'ghost'),
            done: ([v]) => {
              if (!isWolf(v)) G.innocent++;
              deaths([{ i: v, c: 'lynch' }], T('The village has spoken', 'Het dorp heeft gesproken'), T(nm(v) + ' is voted out.', nm(v) + ' is weggestemd.'), nightStart);
            } }));
      }

      /* ---------- the end ---------- */
      function winner() {
        const al = alive();
        if (!al.length) return 'nobody';
        const L = G.lovers;
        if (L && al.length === 2 && al.includes(L[0]) && al.includes(L[1]) && isWolf(L[0]) !== isWolf(L[1])) return 'lovers';
        const w = al.filter(isWolf).length;
        if (!w) return 'village';
        if (w >= al.length - w) return 'wolves';
        return null;
      }
      const isWinner = (i, w) => (w === 'wolves' ? isWolf(i) : w === 'village' ? !isWolf(i) : w === 'lovers' ? !!(G.lovers && G.lovers.includes(i)) : false);
      const TITLE = {
        wolves: T('The werewolves win!', 'De weerwolven winnen!'),
        village: T('The village wins!', 'Het dorp wint!'),
        lovers: T('Love wins: the lovers win!', 'De liefde wint: de geliefden winnen!'),
        nobody: T('Nobody survived', 'Niemand heeft het overleefd'),
      };
      const SUB = {
        wolves: T('The werewolves are as many as the rest. Nobody is safe anymore.', 'De weerwolven zijn net zo talrijk als de rest. Niemand is nog veilig.'),
        village: T('All werewolves are gone. The village can sleep again.', 'Alle weerwolven zijn weg. Het dorp kan weer rustig slapen.'),
        lovers: T('Only the lovers are left. Together, at last.', 'Alleen de geliefden zijn over. Eindelijk samen.'),
        nobody: T('The village is empty. Only the moon is watching.', 'Het dorp is leeg. Alleen de maan kijkt nog.'),
      };
      function rolesTable(full, w) {
        return h('div', { class: 'ww-table' }, G.players.map((p, i) => {
          const known = full || (!p.alive && G.reveal);
          return h('div', { class: 'ww-tr' + (p.alive ? '' : ' dead') + (w && isWinner(i, w) ? ' win' : '') },
            art(known ? p.role : p.alive ? 'back' : 'grave', 'ww-art-s'),
            h('span', { class: 'ww-tn' }, p.name + (full && G.lovers && G.lovers.includes(i) ? ' ♥' : '')),
            h('small', null, (known ? ROLES[p.role].name : '?') + (p.alive ? '' : ' · ' + T('out', 'af') + (p.when ? ' (' + p.when + ')' : ''))));
        }));
      }
      function logList(full) {
        const items = G.log.filter((e) => full || !e.secret);
        return items.length
          ? h('ol', { class: 'ww-log' }, items.map((e) => h('li', { class: e.secret ? 'secret' : '' }, h('b', null, e.at), h('span', null, full ? e.full : e.pub))))
          : h('p', { class: 'sub' }, T('Nothing has happened yet.', 'Er is nog niets gebeurd.'));
      }
      function openLog() {
        if (!G) return;
        const full = gm() || G.over;
        App.modal(() => [h('div', { class: 'ww-modal' },
          h('h2', null, T('Game log', 'Logboek')),
          h('p', { class: 'sub' }, full ? (G.over ? '' : T('Game master only: this shows every secret role.', 'Alleen voor de spelleider: hier staan alle geheime rollen.'))
            : T('Everyone may see this: secret roles stay hidden.', 'Iedereen mag dit zien: geheime rollen blijven verborgen.')),
          rolesTable(full, G.over ? G.result : null),
          h('h3', null, T('What happened', 'Wat er gebeurde')), logList(full))], { wide: true });
      }
      function end(w) {
        G.over = true; G.result = w;
        phase('end');
        log(TITLE[w]);
        say(TITLE[w] + ' ' + SUB[w]);
        if (w === 'nobody') ctx.sfx.lose(); else ctx.sfx.win();
        ctx.vibrate([30, 40, 30, 40, 80]);
        show(art({ wolves: 'wolf', village: 'villager', lovers: 'cupid', nobody: 'grave' }[w], 'ww-art-l'),
          h('h2', null, TITLE[w]), h('p', null, SUB[w]),
          rolesTable(true, w),
          h('details', { class: 'ww-more' }, h('summary', null, T('What happened', 'Wat er gebeurde')), logList(true)),
          spacer(), foot(btn(T('Finish', 'Afronden'), finish, 'primary', 'trophy')));
      }
      function finish() {
        const w = G.result, n = G.players.length;
        const idx = G.players.map((_, i) => i);
        const wins = idx.filter((i) => isWinner(i, w));
        const data = { winner: w, n, innocent: G.innocent, nights: G.night, seer: G.seerWolves };
        const title = TITLE[w];
        const text = T(n + ' players · ' + G.night + (G.night === 1 ? ' night' : ' nights'), n + ' spelers · ' + G.night + (G.night === 1 ? ' nacht' : ' nachten'));
        const stats = G.players.map((p) => [p.name, ROLES[p.role].name + (p.alive ? '' : ' · ' + T('out', 'af'))]);
        closePlay();
        if (fromShell) {
          // winners first (survivors before the fallen), then the others; players left out (a game master) last
          const order = idx.slice().sort((a, b) => (isWinner(b, w) - isWinner(a, w)) || (P(b).alive - P(a).alive) || a - b);
          const ranking = order.map((i) => P(i).src).filter((s) => s >= 0);
          ctx.players.forEach((_, s) => { if (!ranking.includes(s)) ranking.push(s); });
          const points = ctx.players.map(() => 0);
          wins.forEach((i) => { if (P(i).src >= 0) points[P(i).src] = P(i).alive ? 2 : 1; });
          const first = order.find((i) => isWinner(i, w) && P(i).src >= 0);
          ctx.finish({ win: true, winner: first == null ? -1 : P(first).src, ranking, points, data, title, text, stats });
        } else ctx.finish({ win: true, data, title, text, stats });
      }

      renderSetup();
    },
  });
})(window.App);
