/* Het Playdeck-logo, in de speelgoedstijl van de spelicons (donkere omlijning, felle kleuren, glimlichtjes).
   Eén tekening in een vlak van 48×48; gebruikt door tools/icons.mjs (app-iconen) en js/shell/uiart.js (in de app). */
export const K = '#231F2A';
export const C = { yellow: '#F2C641', red: '#D6453D', blue: '#3A78C9', green: '#4E9F5E', purple: '#7B5CC8', paper: '#FBF6EA', orange: '#EE8E33' };
const O = (w = 2) => `stroke="${K}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const HL = 'fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.6" stroke-linecap="round"';
const fx = (n) => +n.toFixed(2);
function star(cx, cy, R, r) {
  const p = [];
  for (let i = 0; i < 10; i++) { const a = (-90 + i * 36) * Math.PI / 180, q = i % 2 ? r : R; p.push(fx(cx + q * Math.cos(a)) + ' ' + fx(cy + q * Math.sin(a))); }
  return 'M' + p.join('L') + 'z';
}
const card = (rot, col, inner = '') => `<g transform="rotate(${rot} 23.5 40)"><rect x="16" y="9" width="15" height="21" rx="2.8" fill="${col}" ${O()}/>${inner}</g>`;
const sparkle = (x, y, r) => `<path d="M${x} ${y - r}C${x + r * .18} ${y - r * .18} ${x + r * .18} ${y - r * .18} ${x + r} ${y}C${x + r * .18} ${y + r * .18} ${x + r * .18} ${y + r * .18} ${x} ${y + r}C${x - r * .18} ${y + r * .18} ${x - r * .18} ${y + r * .18} ${x - r} ${y}C${x - r * .18} ${y - r * .18} ${x - r * .18} ${y - r * .18} ${x} ${y - r}z" fill="#fff" stroke="${K}" stroke-width="1.2" stroke-linejoin="round"/>`;

/** De tekening zonder achtergrond (kaartenwaaier met dobbelsteen). */
export function mark() {
  const back = () => `<rect x="18.6" y="11.6" width="9.8" height="15.8" rx="1.5" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1.3"/>`;
  return `<g transform="translate(26.4 24.6) scale(.9) translate(-24 -24)">` + `<ellipse cx="25" cy="40.6" rx="13.5" ry="2.6" fill="rgba(35,31,42,.22)"/>` +
    card(-30, C.blue, back()) +
    card(-8, C.green, back()) +
    card(14, C.paper, `<path d="${star(23.5, 19, 5.2, 2.2)}" fill="${C.red}" ${O(1.5)}/>`) +
    // dobbelsteen
    `<g transform="rotate(-12 32.5 32.5)"><rect x="25.5" y="25.5" width="14" height="14" rx="3.3" fill="${C.red}" ${O()}/>` +
    `<path d="M28.2 28.6v-.5a1.6 1.6 0 0 1 1.6-1.6h.6" ${HL}/>` +
    [[29.3, 29.3], [32.5, 32.5], [35.7, 35.7]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.45" fill="${C.paper}"/>`).join('') + `</g>` +
    sparkle(38.5, 9.5, 3.8) + sparkle(7.5, 37, 2.8) + `</g>`;
}

/** Tegel zoals in de app: gele achtergrond met omlijning en glans. */
export const tile = () => `<rect x="1" y="1" width="46" height="46" rx="11" fill="${C.yellow}" ${O()}/>` +
  `<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.14)"/>`;
