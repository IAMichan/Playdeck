/* Geïllustreerde iconen voor de schil (startscherm, modals, profiel, banners), in dezelfde
   speelgoedstijl als de spelicons: gekleurde tegel, donkere omlijning (#231F2A) en één voorwerp.
   S.art(naam) geeft een tegel; een naam zonder tekening valt terug op het lijnicoon op een tegel.
   S.medal(icoon, behaald) tekent een prestatie als medaille met het lijnicoon erin. */
(function (App) {
  'use strict';
  const { h } = App;
  const S = App.shell;

  const K = '#231F2A';
  const C = {
    red: '#D6453D', orange: '#EE8E33', yellow: '#F2C641', green: '#4E9F5E', teal: '#2E9C9A', blue: '#3A78C9',
    purple: '#7B5CC8', pink: '#E0679A', cream: '#F6EBD3', paper: '#FBF6EA', woodD: '#A8743F', navy: '#22324F', steel: '#DCE3EA',
  };
  const O = `stroke="${K}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
  const T = `stroke="${K}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"`;
  const N = 'stroke="none"';
  const HL = 'rgba(255,255,255,.55)';
  const tile = (col) => `<rect x="1" y="1" width="46" height="46" rx="11" fill="${col}" ${O}/>` +
    `<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)" ${N}/>`;
  const shadow = (cx, cy, rx) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="2.6" fill="rgba(35,31,42,.24)" ${N}/>`;
  const dbl = (d, col, w) => `<path d="${d}" fill="none" stroke="${K}" stroke-width="${w + 3.6}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const line = (d, col, w) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const glint = (d) => line(d, HL, 1.6);
  const fx = (n) => +n.toFixed(2);
  function star(cx, cy, R, r) {
    const p = [];
    for (let i = 0; i < 10; i++) {
      const a = (-90 + i * 36) * Math.PI / 180, q = i % 2 ? r : R;
      p.push(fx(cx + q * Math.cos(a)) + ' ' + fx(cy + q * Math.sin(a)));
    }
    return 'M' + p.join('L') + 'z';
  }
  const pawn = (x, y, col) => `<path d="M${x - 7} ${y}c0-4 2-6 4.2-7.5-1.4-1-2.2-2.2-2.2-3.5h6c0 1.3-.8 2.5-2.2 3.5 2.2 1.5 4.2 3.5 4.2 7.5z" fill="${col}" ${O}/>` +
    `<circle cx="${x}" cy="${y - 15}" r="4.4" fill="${col}" ${O}/>` + glint(`M${x - 2} ${y - 16.5}a2.4 2.4 0 0 1 1.6-1.6`);

  const A = {};
  // het Playdeck-logo; gemaakt door tools/icons.mjs uit tools/logo.mjs, niet met de hand aanpassen
  /* logo:start */ A.brand = '<rect x="1" y="1" width="46" height="46" rx="11" fill="#F2C641" stroke="#231F2A" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.14)"/><g transform="translate(26.4 24.6) scale(.9) translate(-24 -24)"><ellipse cx="25" cy="40.6" rx="13.5" ry="2.6" fill="rgba(35,31,42,.22)"/><g transform="rotate(-30 23.5 40)"><rect x="16" y="9" width="15" height="21" rx="2.8" fill="#3A78C9" stroke="#231F2A" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><rect x="18.6" y="11.6" width="9.8" height="15.8" rx="1.5" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1.3"/></g><g transform="rotate(-8 23.5 40)"><rect x="16" y="9" width="15" height="21" rx="2.8" fill="#4E9F5E" stroke="#231F2A" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><rect x="18.6" y="11.6" width="9.8" height="15.8" rx="1.5" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1.3"/></g><g transform="rotate(14 23.5 40)"><rect x="16" y="9" width="15" height="21" rx="2.8" fill="#FBF6EA" stroke="#231F2A" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="M23.5 13.8L24.79 17.22L28.45 17.39L25.59 19.68L26.56 23.21L23.5 21.2L20.44 23.21L21.41 19.68L18.55 17.39L22.21 17.22z" fill="#D6453D" stroke="#231F2A" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></g><g transform="rotate(-12 32.5 32.5)"><rect x="25.5" y="25.5" width="14" height="14" rx="3.3" fill="#D6453D" stroke="#231F2A" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="M28.2 28.6v-.5a1.6 1.6 0 0 1 1.6-1.6h.6" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.6" stroke-linecap="round"/><circle cx="29.3" cy="29.3" r="1.45" fill="#FBF6EA"/><circle cx="32.5" cy="32.5" r="1.45" fill="#FBF6EA"/><circle cx="35.7" cy="35.7" r="1.45" fill="#FBF6EA"/></g><path d="M38.5 5.7C39.184 8.816 39.184 8.816 42.3 9.5C39.184 10.184 39.184 10.184 38.5 13.3C37.816 10.184 37.816 10.184 34.7 9.5C37.816 8.816 37.816 8.816 38.5 5.7z" fill="#fff" stroke="#231F2A" stroke-width="1.2" stroke-linejoin="round"/><path d="M7.5 34.2C8.004 36.496 8.004 36.496 10.3 37C8.004 37.504 8.004 37.504 7.5 39.8C6.996 37.504 6.996 37.504 4.7 37C6.996 36.496 6.996 36.496 7.5 34.2z" fill="#fff" stroke="#231F2A" stroke-width="1.2" stroke-linejoin="round"/></g>'; /* logo:end */

  A.trophy = tile(C.teal) + shadow(24, 41, 11) +
    dbl('M14.5 14H11c0 4.5 2 7 5.5 7.5', C.yellow, 2.2) + dbl('M33.5 14H37c0 4.5-2 7-5.5 7.5', C.yellow, 2.2) +
    `<rect x="16" y="34" width="16" height="5.5" rx="1.6" fill="${C.woodD}" ${O}/>` +
    `<path d="M21 34l1-6h4l1 6z" fill="${C.yellow}" ${O}/>` +
    `<path d="M14 10h20v6.5C34 23 29.5 28 24 28s-10-5-10-11.5z" fill="${C.yellow}" ${O}/>` +
    `<path d="${star(24, 17.5, 4.2, 1.8)}" fill="${C.orange}" ${T}/>` + glint('M17.5 13.5v3.5c0 2.2.8 4 2 5.2');
  A.party = A.trophy;

  A.calendar = tile(C.blue) + shadow(24, 41.5, 13) +
    `<rect x="11" y="12" width="26" height="27" rx="4" fill="${C.paper}" ${O}/>` +
    `<path d="M11 16a4 4 0 0 1 4-4h18a4 4 0 0 1 4 4v4H11z" fill="${C.red}" ${O}/>` +
    `<rect x="16" y="8.5" width="3.4" height="7" rx="1.7" fill="${C.cream}" ${O}/><rect x="28.6" y="8.5" width="3.4" height="7" rx="1.7" fill="${C.cream}" ${O}/>` +
    [[15, 24], [21.8, 24], [28.6, 24], [15, 30.6], [21.8, 30.6]].map(([x, y]) => `<rect x="${x}" y="${y}" width="4.6" height="4.6" rx="1.2" fill="#E5D9C2" ${N}/>`).join('') +
    `<rect x="28.2" y="30.2" width="5.4" height="5.4" rx="1.4" fill="${C.green}" ${T}/>`;

  A.nearby = tile(C.green) + shadow(22, 41, 10) +
    dbl('M32.5 18a6.5 6.5 0 0 1 0 9', C.yellow, 1.9) + dbl('M36.5 14a12 12 0 0 1 0 17', C.yellow, 1.9) +
    `<rect x="13" y="11" width="15" height="27" rx="3.4" fill="${C.navy}" ${O}/>` +
    `<rect x="15.6" y="14.6" width="9.8" height="15.4" rx="1.6" fill="${C.teal}" ${N}/>` +
    `<circle cx="20.5" cy="34.2" r="1.3" fill="${C.paper}" ${N}/>` + glint('M17.4 17.5v3');
  A.wifi = A.nearby;

  A.online = tile(C.purple) + shadow(24, 41, 11) +
    `<circle cx="24" cy="23" r="13" fill="${C.blue}" ${O}/>` +
    `<path d="M15.5 14.5c3-1.4 6.3-.4 6.3 2.6s-3 3.2-3.8 6c-.6 2.2-3.4 1.4-4.2-.8-.8-2.4-.4-6.2 1.7-7.8z" fill="${C.green}" ${T}/>` +
    `<path d="M27.5 25.5c2.2-1.2 5.4-.4 5.4 2 0 2.2-2.4 4.4-4.4 4.4s-3.2-1.2-3-3c.2-1.6.8-2.6 2-3.4z" fill="${C.green}" ${T}/>` +
    `<path d="M27.5 11.6c2.6-.2 4.6.8 5.8 2.8-2.2.4-4.4.2-5.8-.8z" fill="${C.green}" ${T}/>` +
    `<circle cx="24" cy="23" r="13" fill="none" ${O}/>` + glint('M14.6 18.6a10 10 0 0 1 4.6-5.6');
  A.globe = A.online;

  A.friends = tile(C.red) + shadow(24, 40.5, 14) + pawn(30.5, 37, C.blue) + pawn(18, 39, C.yellow);
  A.users = A.friends;

  A.robot = tile(C.blue) + shadow(24, 40, 12) + line('M24 13V9', K, 2) + `<circle cx="24" cy="8.4" r="2.6" fill="${C.red}" ${T}/>` +
    `<rect x="8.6" y="19.5" width="4" height="8" rx="1.6" fill="${C.red}" ${T}/><rect x="35.4" y="19.5" width="4" height="8" rx="1.6" fill="${C.red}" ${T}/>` +
    `<rect x="12" y="13" width="24" height="22" rx="5.5" fill="${C.steel}" ${O}/>` +
    `<circle cx="19" cy="22" r="3.4" fill="${C.yellow}" ${T}/><circle cx="29" cy="22" r="3.4" fill="${C.yellow}" ${T}/>` +
    `<circle cx="19.6" cy="22.4" r="1.3" fill="${K}" ${N}/><circle cx="29.6" cy="22.4" r="1.3" fill="${K}" ${N}/>` +
    `<rect x="18" y="28.4" width="12" height="3.2" rx="1.6" fill="${C.navy}" ${N}/>` + glint('M15 17.5a3 3 0 0 1 2.5-2');
  A.computer = A.robot;

  A.swords = tile(C.red) + shadow(24, 41, 12) +
    dbl('M33 32L14.5 13.5', C.steel, 3.2) + dbl('M28.5 33.5l5-5', C.yellow, 2.4) + dbl('M35.5 35.5l-2.6-2.6', C.woodD, 3) +
    dbl('M15 32L33.5 13.5', C.steel, 3.2) + dbl('M14.5 28.5l5 5', C.yellow, 2.4) + dbl('M12.5 35.5l2.6-2.6', C.woodD, 3);

  A.clock = tile(C.orange) + shadow(24, 41, 11) +
    `<circle cx="24" cy="23.5" r="13" fill="${C.paper}" ${O}/>` +
    line('M24 13.5v2M24 31.5v2M14 23.5h2M32 23.5h2', K, 1.6) + line('M24 23.5v-7M24 23.5l5 3', K, 2.3) +
    `<circle cx="24" cy="23.5" r="1.8" fill="${C.red}" ${T}/>`;

  A.bolt = tile(C.purple) + shadow(24, 42, 8) + `<path d="M27.5 6.5L14 27h9.5l-3 14L35 20h-9.5z" fill="${C.yellow}" ${O}/>` + glint('M24.5 11.5l-5.5 9');
  A.flag = tile(C.green) + shadow(19, 41, 8) + dbl('M15.5 9.5v30', C.woodD, 2.4) +
    `<path d="M17 10.5c5-2 8 2 13 0 2.4-1 4.2-1 6 0v12c-1.8-1-3.6-1-6 0-5 2-8-2-13 0z" fill="${C.red}" ${O}/>` + glint('M20 13.5c2-.6 3.6-.2 5 .4');
  A.mail = tile(C.yellow) + shadow(24, 40.5, 14) +
    `<rect x="9" y="14" width="30" height="22" rx="3.4" fill="${C.paper}" ${O}/>` +
    `<path d="M10.5 16.5l13.5 10 13.5-10" fill="none" ${O}/>` +
    `<path d="M10.5 34.5l10-8.6M37.5 34.5l-10-8.6" fill="none" ${T}/>` +
    `<circle cx="36" cy="14.5" r="5.6" fill="${C.red}" ${O}/>` + glint('M12.5 18.5l3 2.2');
  A.check = tile(C.green) + dbl('M14 25l7 7 13-14', C.paper, 4);
  A.x = tile(C.red) + dbl('M16.5 16.5l15 15M31.5 16.5l-15 15', C.paper, 4);
  A.star = tile(C.blue) + shadow(24, 41, 10) + `<path d="${star(24, 23.5, 14, 6.2)}" fill="${C.yellow}" ${O}/>` + glint('M21 15.5l-1.4 3.4');

  /** Losse vormen zonder tegel, voor kleine plekken naast tekst. */
  const FREE = {
    flame: `<path d="M24 4c2.5 7 11 11 11 22a11 11 0 0 1-22 0c0-5.6 3.2-9 5.4-11 0 3.4 1.2 5.6 3.2 6.6C21.6 14 21 9 24 4z" fill="${C.orange}" ${O}/>` +
      `<path d="M24 23c1.2 3.4 5.4 5.4 5.4 9.6a5.4 5.4 0 0 1-10.8 0c0-3 1.8-5 3-6 .4 1.4 1 2.4 2 3 0-2.4-.4-4.4.4-6.6z" fill="${C.yellow}" ${T}/>`,
    starOn: `<path d="${star(24, 25, 20, 9)}" fill="${C.yellow}" ${O}/>` + glint('M20 14.5l-2 4.6'),
  };

  /** Kleur van een medaille per lijnicoon, zodat prestaties een vaste kleur hebben. */
  const MEDAL = { crown: C.yellow, trophy: C.yellow, starFill: C.yellow, star: C.yellow, bolt: C.orange, flame: C.orange, clock: C.blue, flag: C.green, bulb: C.yellow,
    globe: C.teal, chart: C.purple, check: C.green, users: C.pink, swords: C.red, medal: C.orange, lock: C.purple, restart: C.teal, party: C.pink };
  function medalSvg(name) {
    const col = MEDAL[name] || C.orange;
    const ic = App.ICONS[name] || App.ICONS.medal || '';
    return `<path d="M15.5 4h7l3.2 15h-7z" fill="${C.red}" ${O}/><path d="M32.5 4h-7l-3.2 15h7z" fill="${C.blue}" ${O}/>` +
      `<circle cx="24" cy="30" r="13.5" fill="${col}" ${O}/><circle cx="24" cy="30" r="9.8" fill="rgba(255,255,255,.28)" stroke="rgba(255,255,255,.55)" stroke-width="1.4"/>` +
      `<g transform="translate(16.8 22.8) scale(.6)" fill="none" stroke="${K}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">${ic}</g>`;
  }
  /** Lijnicoon op een tegel, voor namen zonder eigen tekening. */
  function fallback(name, col) {
    const ic = App.ICONS[name] || name;
    return tile(col || C.blue) +
      `<g transform="translate(9.6 9.6) scale(1.2)" fill="none" stroke="${K}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${ic}</g>` +
      `<g transform="translate(9.6 9.6) scale(1.2)" fill="none" stroke="${C.paper}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ic}</g>`;
  }

  App.UI_ART = A;
  /** Geïllustreerde tegel (of losse vorm) als <span class="ui-art">. */
  S.art = (name, cls, col) => h('span', { class: 'ui-art ' + (cls || ''), 'aria-hidden': 'true' },
    App.svg(FREE[name] || A[name] || fallback(name, col), null, '0 0 48 48'));
  /** Prestatie als medaille; niet behaald wordt grijs via CSS (.ui-medal.off). */
  S.medal = (name, got) => h('span', { class: 'ui-art ui-medal' + (got === false ? ' off' : ''), 'aria-hidden': 'true' }, App.svg(medalSvg(name), null, '0 0 48 48'));
})(window.App);
