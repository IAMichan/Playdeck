/* Drawn player avatars, in the toy style of the game icons: flat colours, dark outline (#231F2A), one animal head.
   A player's avatar is still stored and sent as an emoji (profiles, the server, rooms, duel links), so older
   versions and other devices keep working; this file only decides how that emoji is drawn.
   Loaded after the first screen (App.profile.loadArt), so it does not count toward the start of the app.
   App.avatarArt(emoji) returns the SVG markup for a known avatar, or '' for anything else (shown as text then). */
(function (App) {
  'use strict';

  const K = '#231F2A';
  const O = `stroke="${K}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
  const T = `stroke="${K}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"`;
  const N = 'stroke="none"';
  const W = '#FBF6EA'; // paper white
  const PINK = '#F3B4C4';

  const sh = (d, fill, s) => `<path d="${d}" fill="${fill}" ${s || O}/>`;
  const circ = (x, y, r, fill, s) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${s || O}/>`;
  const ell = (x, y, rx, ry, fill, s, rot) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${s || O}${rot ? ` transform="rotate(${rot} ${x} ${y})"` : ''}/>`;
  const ln = (d, col, w, op) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${op ? ` opacity="${op}"` : ''}/>`;
  const glint = (d) => ln(d, 'rgba(255,255,255,.6)', 1.6);
  /** Both eyes: dark dots with a white catch light. */
  const eyes = (y, dx, r) => [24 - dx, 24 + dx].map((x) => circ(x, y, r || 2.1, K, N) + circ(x - 0.6, y - 0.7, 0.75, '#fff', N)).join('');
  const blush = (y, dx, col) => [24 - dx, 24 + dx].map((x) => ell(x, y, 2.5, 1.5, col || '#F28CA8', 'stroke="none" opacity=".7"')).join('');
  const nose = (y, w) => sh(`M${24 - (w || 2.4)} ${y}h${2 * (w || 2.4)}l-${w || 2.4} ${(w || 2.4) * 1.1}z`, K, `stroke="${K}" stroke-width="1.2" stroke-linejoin="round"`);
  /** Cat-like mouth under the nose. */
  const mouth = (y, w) => ln(`M${24 - (w || 3)} ${y}q${(w || 3) / 2} ${(w || 3) * 0.7} ${w || 3} 0q${(w || 3) / 2} ${(w || 3) * 0.7} ${w || 3} 0`, K, 1.4);
  const smile = (y, w) => ln(`M${24 - w} ${y}q${w} ${w * 0.75} ${2 * w} 0`, K, 1.6);
  /** Mirror a path drawn on the left half to the right half. */
  const mirror = (svg) => svg + `<g transform="matrix(-1 0 0 1 48 0)">${svg}</g>`;

  const robot = (col, eye) =>
    ln('M24 14V8.5', K, 2) + circ(24, 7, 2.4, C.red) +
    `<rect x="8" y="21" width="4" height="8" rx="1.6" fill="${col}" ${O}/><rect x="36" y="21" width="4" height="8" rx="1.6" fill="${col}" ${O}/>` +
    `<rect x="11" y="14" width="26" height="22" rx="6" fill="${col}" ${O}/>` +
    `<rect x="14.5" y="18" width="19" height="10.5" rx="4" fill="${C.navy}" ${T}/>` +
    circ(19.5, 23.2, 2.4, eye, N) + circ(28.5, 23.2, 2.4, eye, N) + circ(18.8, 22.4, 0.8, '#fff', N) + circ(27.8, 22.4, 0.8, '#fff', N) +
    ln('M19 32.2h10', K, 1.6) + glint('M14.5 16.5a3.5 3.5 0 0 1 2.5-1');

  const C = {
    red: '#D6453D', orange: '#EE8E33', yellow: '#F2C641', green: '#4E9F5E', teal: '#2E9C9A', blue: '#3A78C9', purple: '#7B5CC8',
    navy: '#22324F', steel: '#DCE3EA', grey: '#8F99A6', brown: '#A8743F', tan: '#E3C08F',
  };

  const A = {
    '🦊': mirror(sh('M10.5 22L11.5 5.5L22 13.5z', C.orange) + sh('M13.2 18L13.8 10.2L18.6 14z', K, N)) + sh('M8 23C8 14 16 11.5 24 11.5S40 14 40 23C40 30 31 38 24 39.5C17 38 8 30 8 23z', C.orange) + sh('M9.6 26.5C15 25.5 20 27 24 31C28 27 33 25.5 38.4 26.5C35 33 29 38 24 39.5C19 38 13 33 9.6 26.5z', W, N) + ln('M8 23C8 30 17 38 24 39.5C31 38 40 30 40 23', K, 2) + eyes(23.5, 6) + nose(30.5, 2.2) + mouth(33.4, 2.4) + glint('M13 17a10 10 0 0 1 5-3.2'),
    '🐼': circ(13, 13.5, 5.5, K) + circ(35, 13.5, 5.5, K) + circ(24, 26, 15, W) + ell(18, 24.5, 4.2, 5.6, K, N, 28) + ell(30, 24.5, 4.2, 5.6, K, N, -28) + circ(18.6, 23.6, 1.7, '#fff', N) + circ(29.4, 23.6, 1.7, '#fff', N) + circ(18.8, 23.9, .9, K, N) + circ(29.2, 23.9, .9, K, N) + ell(24, 30.6, 2.6, 1.8, K, N) + mouth(32.6, 2.4) + blush(31, 9.5) + glint('M13.5 20a12 12 0 0 1 4.5-5'),
    '🦉': sh('M10 17L13 6.5L19.5 13Q24 11.5 28.5 13L35 6.5L38 17Q41 33 24 40.5Q7 33 10 17z', C.brown) + ln('M19.5 34.5l1.5 1.6l1.5-1.6M25.5 34.5l1.5 1.6l1.5-1.6', K, 1.2, .45) + circ(18, 22, 6.2, '#F6EBD3', T) + circ(30, 22, 6.2, '#F6EBD3', T) + circ(18, 22, 3, K, N) + circ(30, 22, 3, K, N) + circ(17.1, 21, 1, '#fff', N) + circ(29.1, 21, 1, '#fff', N) + sh('M21.8 27.4h4.4L24 31.6z', C.orange, T),
    '🐙': [['M15.5 29.5q-2.5 6-8.5 6.5', 0], ['M20 31.5q-.5 6.5-5 9', 0], ['M28 31.5q.5 6.5 5 9', 0], ['M32.5 29.5q2.5 6 8.5 6.5', 0]] .map(([d]) => ln(d, K, 8) + ln(d, '#E0679A', 4.4)).join('') + sh('M11 24.5C11 14 17 8.5 24 8.5S37 14 37 24.5C37 31 31 34 24 34S11 31 11 24.5z', '#E0679A') + circ(20, 13.5, 1.6, '#F3A1C2', N) + circ(28.5, 12.6, 2.2, '#F3A1C2', N) + circ(31.5, 17, 1.2, '#F3A1C2', N) + eyes(23.5, 5) + smile(27.4, 2.6) + blush(27.5, 9.2, '#B8406F') + glint('M15 17a10 10 0 0 1 4-5'),
    '🦁': Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return circ(+(24 + 14.5 * Math.cos(a)).toFixed(2), +(25 + 14.5 * Math.sin(a)).toFixed(2), 5.2, '#C8642A'); }).join('') + circ(24, 25, 14.6, '#C8642A', N) + circ(15.5, 16.5, 3.4, C.yellow) + circ(32.5, 16.5, 3.4, C.yellow) + circ(24, 26, 10.8, C.yellow) + circ(21.4, 30.4, 3.2, '#FBE7B0', N) + circ(26.6, 30.4, 3.2, '#FBE7B0', N) + eyes(23.2, 4.6, 1.9) + nose(27.2, 2) + ln('M24 29.4v2', K, 1.3),
    '🐸': circ(16, 15.5, 6.5, C.green) + circ(32, 15.5, 6.5, C.green) + ell(24, 28, 16, 11, C.green) + ln('M10.2 22.6C11 20 13 19.5 14 19.6M37.8 22.6C37 20 35 19.5 34 19.6', C.green, 3) + circ(16, 15.5, 4, W, T) + circ(32, 15.5, 4, W, T) + circ(16.4, 16, 2, K, N) + circ(31.6, 16, 2, K, N) + circ(15.8, 15.2, .7, '#fff', N) + circ(31, 15.2, .7, '#fff', N) + circ(22, 24.5, .8, K, N) + circ(26, 24.5, .8, K, N) + ln('M14.5 30Q24 37 33.5 30', K, 1.8) + blush(30, 13.2),
    '🐧': circ(24, 25, 15.5, C.navy) + sh('M24 17C27 12.6 34.5 13.6 34.5 22C34.5 31 29.5 36.5 24 36.5S13.5 31 13.5 22C13.5 13.6 21 12.6 24 17z', W, N) + eyes(23, 5) + sh('M20.6 27Q24 25 27.4 27Q24 31.2 20.6 27z', C.orange, T) + blush(28.5, 8.2) + glint('M13 17a12 12 0 0 1 4-4.4'),
    '🦄': sh('M21.5 13L24 1.8L26.5 13z', C.yellow) + ln('M22.4 9.6l3.2-1M23 6.3l2-.7', K, 1.1) + mirror(sh('M14.5 17L13 7.5L20.5 12.5z', W) + sh('M15.4 14.6L14.9 10.6L18 12.6z', PINK, N)) + sh('M12 22C12 14.5 17 11.5 24 11.5S36 14.5 36 22C36 27 35 31 33.5 34C31 38.5 17 38.5 14.5 34C13 31 12 27 12 22z', W) + ell(24, 32.5, 8, 5.2, PINK, T) + circ(21, 32, .9, K, N) + circ(27, 32, .9, K, N) + sh('M27.5 12.5C22 13 18.5 16 19 21C21 18 24 16.6 29 16.4C31 14.5 30 12.5 27.5 12.5z', C.purple, T) + sh('M30 13.2C33.5 14 35.5 16.5 35.6 20C34 18.4 32 17.5 29.6 17.2z', '#E0679A', T) + eyes(23.4, 5.6) + blush(28.4, 8.8),
    '🐯': mirror(circ(12.5, 14, 5, C.orange) + circ(12.5, 14, 2.4, W, N)) + circ(24, 26, 15, C.orange) + ln('M24 11.6v4.4M19.4 12.6l1.2 3.4M28.6 12.6l-1.2 3.4', K, 2) + mirror(ln('M9.4 23.5h4.2M9.8 28.5l3.8-1.2', K, 2)) + ell(24, 31, 7.2, 5, W, N) + eyes(23, 6) + nose(28.6, 2.2) + mouth(31.4, 2.4),
    '🐨': mirror(circ(11, 17, 7, C.grey) + circ(11, 17, 3.8, PINK, N)) + ell(24, 26, 14, 13, C.grey) + eyes(23, 7, 1.9) + ell(24, 28.2, 3.6, 4.8, '#3B3540', T) + glint('M22.8 25.4a1.6 1.6 0 0 1 1.4-1') + blush(30, 9.6),
    '🐳': [['M24 13.5V8'], ['M24 9q-3-3.5-6.5-2.4'], ['M24 9q3-3.5 6.5-2.4']].map(([d]) => ln(d, K, 5) + ln(d, '#8FD3F4', 2)).join('') + sh('M8 28C8 19 15 14 24 14S40 19 40 28C40 35 33 38.5 24 38.5S8 35 8 28z', C.blue) + sh('M10.6 31.2C16 35 32 35 37.4 31.2C35 36.4 30 38.5 24 38.5S13 36.4 10.6 31.2z', '#BFE0F2', N) + ln('M8 28C8 35 15 38.5 24 38.5S40 35 40 28', K, 2) + eyes(25, 6.2) + smile(28.6, 2.6) + blush(29, 10) + glint('M13 21a12 12 0 0 1 5-4.2'),
    '🦖': sh('M16 14L18.5 5.6L23 11.6z', C.orange) + sh('M22.4 11.4L25.6 3.6L29.4 11.8z', C.orange) + sh('M28.6 12.6L32.6 6.6L34.4 15z', C.orange) + sh('M10 25C10 15 16 11 24 11S38 15 38 25C38 33 32 38.5 24 38.5S10 33 10 25z', '#6DBE5E') + circ(15.5, 19.6, 1.5, '#9ED48F', N) + circ(32, 18, 2, '#9ED48F', N) + circ(34.4, 23, 1.2, '#9ED48F', N) + eyes(21.5, 6) + ln('M15.2 17.6l3.6 1M32.8 17.6l-3.6 1', K, 1.6) + circ(21.6, 27, .9, K, N) + circ(26.4, 27, .9, K, N) + ln('M15 30.6Q24 36 33 30.6', K, 1.7) + sh('M18.6 32.4l1.2 2.4l1.6-1.6zM29.4 32.4l-1.2 2.4l-1.6-1.6z', '#fff', `stroke="${K}" stroke-width="1"`),
    '🐝': ell(11.5, 17, 6, 4.4, 'rgba(255,255,255,.9)', T, -30) + ell(36.5, 17, 6, 4.4, 'rgba(255,255,255,.9)', T, 30) + ln('M20.5 14.5Q19 8.5 15 7.2M27.5 14.5Q29 8.5 33 7.2', K, 1.8) + circ(15, 7.2, 1.9, K, N) + circ(33, 7.2, 1.9, K, N) + circ(24, 27, 14, C.yellow) + sh('M12.4 20.6C18 16.6 30 16.6 35.6 20.6L36.9 23.9C30 20.2 18 20.2 11.1 23.9z', K, N) + eyes(27.4, 5.4) + smile(31.6, 2.6) + blush(31.8, 9.4),
    '🐢': sh('M4 49C4 33 13 26.5 24 26.5S44 33 44 49z', C.green) + ln('M9.5 35l5.5-1.8l2 6.4M38.5 35l-5.5-1.8l-2 6.4', '#2F6B3A', 1.6) + circ(24, 24, 10.8, '#9ACD6B') + eyes(23.4, 4.4, 1.9) + smile(27.4, 2.4) + blush(27, 7) + glint('M16.6 20a8 8 0 0 1 3-3.4'),
    '🦜': sh('M20 12C18.6 6.6 21.4 4 24 3C25.2 5.6 27 7 26.6 11.4', C.red) + sh('M24.6 12C25 7.6 28 5.8 30.4 5.6C30.6 8.6 30 10.8 28.6 13', C.yellow) + circ(24, 24, 14, C.red) + sh('M12.6 30.6Q24 41.5 35.4 30.6Q33 37.6 24 38S15 37.6 12.6 30.6z', C.yellow, N) + ln('M10 24C10 33 17 38 24 38S38 33 38 24', K, 2) + ell(18.4, 21.6, 4.6, 4, W, N) + ell(29.6, 21.6, 4.6, 4, W, N) + eyes(21.8, 5.6, 2) + sh('M21.4 29.6C21.6 32.6 23 34 25 34.2C26.2 33 26.4 31.2 26 29.6z', '#3B3540', T) + sh('M18.8 25.6C18.8 22.4 29.2 22.4 29.2 25.6C29.2 29.4 27.4 32.6 24.6 34.8C24.8 31.8 23.6 30 21.2 28.8C19.8 28 18.8 27 18.8 25.6z', '#F6EBD3') + glint('M21.2 24.8a4 4 0 0 1 3-.8'),
    '🐺': mirror(sh('M10.5 21L12 4.6L21.5 13z', C.grey) + sh('M13.2 17L14 9.6L18.2 13.4z', '#5E6672', N)) + sh('M8 23C8 14 16 11.5 24 11.5S40 14 40 23C40 30 31 38 24 39.5C17 38 8 30 8 23z', C.grey) + sh('M13 27.5C17 26.5 21 27.5 24 30C27 27.5 31 26.5 35 27.5C32.5 34 28.5 38 24 39.5C19.5 38 15.5 34 13 27.5z', '#DCE3EA', N) + ln('M8 23C8 30 17 38 24 39.5C31 38 40 30 40 23', K, 2) + eyes(23, 6) + ln('M15.4 19.6l3.4 1.2M32.6 19.6l-3.4 1.2', K, 1.6) + nose(30, 2.4) + mouth(33.1, 2.4),
    '🐻': mirror(circ(12, 14, 5.6, C.brown) + circ(12, 14, 2.8, C.tan, N)) + circ(24, 26, 14.5, C.brown) + ell(24, 31, 7, 5.4, C.tan, T) + ell(24, 29, 2.6, 1.8, K, N) + mouth(31.4, 2.2) + eyes(23, 6) + glint('M13.5 20a12 12 0 0 1 4.5-5'),
    '🐰': mirror(sh('M15.6 18C13 9.6 14 3.2 17.4 3.2S21.6 10 21.4 18z', W) + sh('M16.6 15.6C15.6 10.4 16 6.4 17.6 6.4S19.6 10.4 19.4 15.6z', PINK, N)) + ell(24, 28, 13.6, 11.6, W) + eyes(26, 5.4) + ell(24, 30.2, 1.8, 1.3, '#E0679A', N) + mouth(31.4, 2.2) + `<rect x="22.6" y="33" width="2.8" height="2.6" rx=".6" fill="#fff" ${T}/>` + blush(31, 8.8),
    '🦝': mirror(sh('M10.5 20L11.6 7L20 13.2z', C.grey) + sh('M13 17L13.6 10.6L17.2 13.4z', '#3B3540', N)) + sh('M8 24C8 15 16 11.5 24 11.5S40 15 40 24C40 32 32 38.5 24 38.5S8 32 8 24z', C.grey) + sh('M9.4 23.6C13 19.4 19 20.4 24 23.4C29 20.4 35 19.4 38.6 23.6C36.4 28.6 30 28.6 24 26.6C18 28.6 11.6 28.6 9.4 23.6z', '#3B3540', N) + ln('M12.4 19.4Q18 15.6 22.6 19.2M35.6 19.4Q30 15.6 25.4 19.2', W, 2) + circ(18, 23.8, 2.2, '#fff', N) + circ(30, 23.8, 2.2, '#fff', N) + circ(18.2, 24, 1.3, K, N) + circ(29.8, 24, 1.3, K, N) + ell(24, 32.4, 6.4, 4.4, W, N) + nose(29.6, 2) + mouth(32.6, 2.2),
    '🐮': mirror(sh('M14.8 13.6Q10.4 10.4 11 5.6Q15.6 7.6 17.6 12z', '#F6EBD3') + ell(8.6, 21, 4.6, 2.6, W, O, -20)) + sh('M12 21C12 14 17 11 24 11S36 14 36 21V29H12z', W) + sh('M26.6 11.4C31.6 10.8 35.4 14 34.6 18.6C31.4 19.6 28 17.2 26.6 11.4z', K, N) + circ(14.8, 21.6, 1.8, K, N) + ell(24, 31, 11, 7.2, PINK) + ell(20, 31, 1.6, 2.2, '#B8406F', N) + ell(28, 31, 1.6, 2.2, '#B8406F', N) + eyes(21.4, 5),
    '🐷': mirror(sh('M12.4 18.4L10 8L19.4 13z', '#F2A5BE')) + circ(24, 26, 14.6, '#F2A5BE') + ell(24, 30, 6.2, 4.4, '#E68AA8') + ell(22, 30, 1.1, 1.7, K, N) + ell(26, 30, 1.1, 1.7, K, N) + eyes(22.6, 6) + blush(28.8, 10.2, '#E0679A') + glint('M13.5 20a12 12 0 0 1 4.5-5'),
    '🐵': circ(9.6, 25, 5, '#8B5A3C') + circ(38.4, 25, 5, '#8B5A3C') + circ(9.6, 25, 2.5, '#E8C29A', N) + circ(38.4, 25, 2.5, '#E8C29A', N) + circ(24, 24.5, 13.6, '#8B5A3C') + sh('M24 18.2C27 15.2 34 16.2 34 23C34 25.6 33.2 27 32.2 28C35 31.4 32 37.6 24 37.6S13 31.4 15.8 28C14.8 27 14 25.6 14 23C14 16.2 21 15.2 24 18.2z', '#E8C29A', N) + eyes(23.4, 4.6) + circ(22.4, 29, .8, K, N) + circ(25.6, 29, .8, K, N) + smile(31.8, 3),
    '🐔': sh('M17 15C15.6 9.4 19.6 8 21.2 11.2C21 6.6 26.4 5.8 26.4 10.2C27.6 7 31.8 8.4 30.6 14', C.red) + circ(24, 26, 14, W) + eyes(22.4, 5.6) + sh('M20.4 26Q24 24 27.6 26L24 31.4z', C.orange) + sh('M23 31C21.2 33 22 36 24 36S26.6 33 25.2 31z', C.red, T) + blush(27.4, 9),
    '🦦': circ(12, 16, 3.6, '#9C6B45') + circ(36, 16, 3.6, '#9C6B45') + ell(24, 26, 14.6, 13, '#9C6B45') + sh('M15 30C15 26 20 25 24 27C28 25 33 26 33 30C33 35 28 37.4 24 37.4S15 35 15 30z', '#E8D2B0', N) + mirror(ln('M15 30.6l-5.6-1.4M15 33l-5.4 1', K, 1, .6)) + eyes(22.4, 5) + nose(27.4, 2.2) + mouth(30.2, 2.2),
    '🙂': circ(24, 24, 15, C.yellow) + ell(19, 21, 1.9, 2.8, K, N) + ell(29, 21, 1.9, 2.8, K, N) + smile(28, 5.4) + blush(28, 10.6) + glint('M13.5 18a12 12 0 0 1 5-5.4'),
    '🤖': robot('#DCE3EA', '#59D4F2'),
    '🦾': robot('#F2C641', '#59D4F2'),
    '👾': robot('#B9A3EE', '#7CF29A'),
    '🎲': `<rect x="10" y="10" width="28" height="28" rx="7" fill="${W}" ${O} transform="rotate(-8 24 24)"/>` + [[17, 17.6], [24, 24], [31, 30.4], [30.2, 16.6], [17.8, 31.4]].map(([x, y]) => circ(x, y, 2.4, K, N)).join(''),
  };

  /** SVG markup of a drawn avatar, or '' when this emoji has no drawing. */
  App.avatarArt = (emoji) => A[emoji] || '';
  App.AVATAR_ART = A;
})(window.App);
