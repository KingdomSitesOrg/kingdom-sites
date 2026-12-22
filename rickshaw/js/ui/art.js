// Painted artwork for the interface, all inline SVG: icons, the shapla crest,
// the speed dial, the rickshaw seen from above, medals and passenger faces.

const TAU = Math.PI * 2, f1 = (n) => n.toFixed(1);
const polar = (cx, cy, r, deg) => { const a = ((deg - 90) * Math.PI) / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };

// Brush-drawn icons on a 24 grid: thick round strokes, a few filled shapes.
const I = {
  drive: '<path d="M2.5 16.5V9.8q0-1.6 1.6-1.6h4.4l1.5 3.4h4.2l1.2-4.4h3.4q2.4 0 3.1 2.6l1 4.2v2.5" fill="none"/><path d="M2 6.2q.2-1.4 1.8-1.4h12.6q2.8 0 3.6 2.4"/><circle cx="6.6" cy="17.4" r="2.5"/><circle cx="19" cy="17.4" r="2.5"/><path d="M9.1 17.4h7.4"/>',
  races: '<path d="M5 21V3.4"/><path d="M5 4.2q3.6-2 7 0t7.2 0v8.4q-3.7 2-7.2 0t-7 0z"/><path d="M12 4.2v8.4M5 8.4h14.2" stroke-width="1.6"/>',
  garage: '<path d="M14.8 6.2a4.4 4.4 0 0 1 5.7-2.4l-3 3 .6 2.3 2.3.6 0 0 2-2a4.4 4.4 0 0 1-5.6 5.3L8.3 21.4a2.5 2.5 0 0 1-3.6-3.6l8.6-8.4a4.4 4.4 0 0 1 1.5-3.2z" transform="translate(-1 -.6)"/>',
  map: '<path d="M3 6.4l6-2.4 6 2.4 6-2.4v13.6l-6 2.4-6-2.4-6 2.4z"/><path d="M9 4v13.6M15 6.4V20" stroke-width="1.6"/>',
  settings: '<path d="M4 7h9M19 7h1M4 17h2M12 17h8"/><circle cx="16" cy="7" r="2.6"/><circle cx="9" cy="17" r="2.6"/>',
  log: '<path d="M5 4.5q3.4-1.4 7 .8 3.6-2.2 7-.8v14q-3.4-1.4-7 .8-3.6-2.2-7-.8z"/><path d="M12 5.3v14" stroke-width="1.6"/>',
  back: '<path d="M14.5 5L7.5 12l7 7"/><path d="M8 12h12"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  pause: '<path d="M8 5.5v13M16 5.5v13" stroke-width="3.6"/>',
  play: '<path d="M7.5 4.8l11 7.2-11 7.2z" fill="currentColor"/>',
  camera: '<path d="M3.4 8h4l1.8-2.6h5.6L16.6 8h4v11H3.4z"/><circle cx="12" cy="13.2" r="3.3"/>',
  recover: '<path d="M5.2 13a7 7 0 1 0 2.2-5.6"/><path d="M8.6 2.8L7 7.7l5 1.2"/>',
  horn: '<circle cx="5.6" cy="12" r="3.1" fill="currentColor"/><path d="M8.6 12q5-.4 10.8-5.4v10.8Q13.6 12.4 8.6 12z"/><path d="M21.8 9.8v4.4" stroke-width="1.8"/>',
  boost: '<path d="M13.4 2.6L5 13.4h5.4L9.6 21.4 19 9.8h-5.8z" fill="currentColor" stroke-width="1.6"/>',
  drift: '<path d="M4.5 21q1-8 8-10.5T19.5 3"/><path d="M10 21.5q.8-5.2 5.4-7T21 9.5" stroke-dasharray="3.4 2.8"/>',
  lock: '<path d="M5.5 11h13v9h-13z" fill="currentColor"/><path d="M8.2 11V7.8a3.8 3.8 0 0 1 7.6 0V11"/>',
  clock: '<circle cx="12" cy="12.6" r="8"/><path d="M12 8v4.8l3 2"/>',
  pin: '<path d="M12 21.5q-6.5-7-6.5-11.7a6.5 6.5 0 0 1 13 0q0 4.7-6.5 11.7z"/><circle cx="12" cy="9.8" r="2.2" fill="currentColor"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  here: '<circle cx="12" cy="12" r="5"/><path d="M12 2.5V6M12 18v3.5M2.5 12H6M18 12h3.5"/>',
  check: '<path d="M4.5 12.8l4.8 5L19.5 6.5" stroke-width="3"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  restart: '<path d="M18.8 13a7 7 0 1 1-2.2-5.6"/><path d="M15.4 2.8L17 7.7l-5 1.2"/>',
  exit: '<path d="M10 4H4.5v16H10"/><path d="M9.5 12H20M15.5 7.2L20.3 12l-4.8 4.8"/>',
  radio: '<path d="M3.5 9h17v10.5h-17z"/><path d="M6 9l11-5"/><circle cx="8.3" cy="14.2" r="2.4"/><path d="M14 12.5h4M14 16h4" stroke-width="1.8"/>',
  save: '<path d="M12 3.5v11M7.5 10.5l4.5 4.5 4.5-4.5"/><path d="M4 16v4.5h16V16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2 2M16.7 16.7l2 2M18.7 5.3l-2 2M7.3 16.7l-2 2"/>',
  tow: '<path d="M4 20V9l8-4.5 0 3"/><path d="M12 7.5v5a2.6 2.6 0 1 1-3 2.6"/><path d="M2.5 20h19"/>',
};
/** <svg> for an icon name. */
export const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${I[name] || ''}</svg>`;

/** Petal pointing up from the origin. */
const petal = (len, wide, tip = 0.18) => `M0 0C${f1(-wide)} ${f1(-len * 0.32)} ${f1(-wide * 0.72)} ${f1(-len * 0.82)} 0 ${f1(-len)}C${f1(wide * 0.72)} ${f1(-len * 0.82)} ${f1(wide)} ${f1(-len * 0.32)} 0 0Z${tip ? '' : ''}`;

/** Shapla (water lily) crest with leaves and a scroll either side, as painted on rickshaw backs. */
export function crest() {
  const p = [], put = (deg, len, wide, fill, line) => p.push(`<g transform="rotate(${deg})"><path d="${petal(len, wide)}" fill="${fill}" stroke="${line}" stroke-width="1.6"/><path d="M0 ${f1(-len * 0.3)}V${f1(-len * 0.8)}" stroke="${line}" stroke-width="1.1" opacity=".7"/></g>`);
  for (const d of [-88, 88, -64, 64]) put(d, 47, 11, '#e7899a', '#8d1710'); for (const d of [-41, 41]) put(d, 50, 12, '#f2b7bd', '#8d1710'); for (const d of [-20, 20]) put(d, 52, 12.5, '#f8dbd6', '#8d1710'); put(0, 54, 13, '#fff3e6', '#8d1710');
  const dots = [-24, -12, 0, 12, 24].map((d) => { const [x, y] = polar(0, 0, 17, d); return `<circle cx="${f1(x)}" cy="${f1(y)}" r="2.2" fill="#f3ab22"/>`; }).join('');
  const side = `<path d="M10 8C36 22 62 20 84 4 78 24 44 38 6 18Z" fill="#2f8a4e" stroke="#063524" stroke-width="1.6"/><path d="M14 13Q46 26 76 9" stroke="#a9d28a" stroke-width="1.4" fill="none"/><path d="M88 6c18-10 38-4 36 9-2 10-17 9-16 0 .6-4 5-5 7-2" fill="none" stroke="#f3ab22" stroke-width="3.2" stroke-linecap="round"/><path d="M96 14c12 12 30 14 46 4" fill="none" stroke="#c2261a" stroke-width="3.2" stroke-linecap="round"/><circle cx="149" cy="14" r="3.6" fill="#f7edd3"/><circle cx="159" cy="11" r="2.4" fill="#f3ab22"/>`;
  return `<svg class="crest" viewBox="-168 -60 336 104" aria-hidden="true"><g>${side}</g><g transform="scale(-1 1)">${side}</g><g transform="translate(0 10)">${p.join('')}${dots}</g></svg>`;
}

/** Medal: 1 gold, 2 silver, 3 bronze, 0 = an empty peg. */
export function medal(n, cls = '') {
  const [a, b, c] = [['none', '#7f9a88', '#7f9a88'], ['#f3b52c', '#8a5206', '#fff0b8'], ['#d5d9d8', '#59646a', '#ffffff'], ['#cf8148', '#6b3512', '#ffd9b3']][n] || [];
  if (!n) return `<svg class="medal ${cls}" viewBox="0 0 40 48" aria-hidden="true"><circle cx="20" cy="30" r="12" fill="none" stroke="${b}" stroke-width="2" stroke-dasharray="4 4"/></svg>`;
  const scal = Array.from({ length: 14 }, (_, i) => { const [x, y] = polar(20, 30, 13, (i * 360) / 14); return `<circle cx="${f1(x)}" cy="${f1(y)}" r="3.4"/>`; }).join('');
  return `<svg class="medal ${cls}" viewBox="0 0 40 48" aria-hidden="true"><path d="M10 0h9l4 17h-7z" fill="#c2261a"/><path d="M30 0h-9l-4 17h7z" fill="#0f6a45"/><g fill="${b}">${scal}</g><circle cx="20" cy="30" r="13" fill="${a}" stroke="${b}" stroke-width="1.6"/><circle cx="20" cy="30" r="9.5" fill="none" stroke="${c}" stroke-width="1.4"/><text x="20" y="35.5" text-anchor="middle" font-size="15" font-weight="800" fill="${b}" font-family="var(--display)">${['', '১', '২', '৩'][n]}</text></svg>`;
}

/** Passenger's face; set --mood (0..1) through mood(). */
export const face = (female) => `<svg class="face" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="#e8b57c" stroke="#063524" stroke-width="2"/>${female ? '<path d="M2 25Q1 2 24 2t22 23q-3 13-8 17 5-26-14-30Q5 16 10 42 4 37 2 25z" fill="#c2261a" stroke="#063524" stroke-width="1.5"/>' : '<path d="M3 20Q5 2 24 2t21 18q-6-8-21-8T3 20z" fill="#1d1712"/><path d="M15.5 30.5q4-4.2 8.5-1.8 4.5-2.4 8.5 1.8-4.5 1.4-8.5.2-4 1.2-8.5-.2z" fill="#1d1712"/>'}<circle cx="16.5" cy="23.5" r="2.4" fill="#1d1712"/><circle cx="31.5" cy="23.5" r="2.4" fill="#1d1712"/><path class="brow" d="" stroke="#1d1712" stroke-width="2.2" fill="none" stroke-linecap="round"/><path class="mouth" d="" stroke="#6b1a12" stroke-width="2.8" fill="none" stroke-linecap="round"/></svg>`;
/** Mouth and brows for a mood 0 (furious) .. 1 (delighted). */
export function mood(svg, m) { const c = (m - 0.4) * 14, b = Math.max(0, 0.5 - m) * 7, up = Math.max(0, m - 0.6) * 5; svg.querySelector('.mouth').setAttribute('d', `M16.5 ${f1(36 - c * 0.35)}Q24 ${f1(36 + c)} 31.5 ${f1(36 - c * 0.35)}`); svg.querySelector('.brow').setAttribute('d', `M12.5 ${f1(18 - b * 0.4 - up)}Q16 ${f1(16.5 - up)} 20 ${f1(18 + b * 0.5 - up)}M35.5 ${f1(18 - b * 0.4 - up)}Q32 ${f1(16.5 - up)} 28 ${f1(18 + b * 0.5 - up)}`); }

// ------------------------------------------------------------------ the dial
export const DIAL = { from: -132, to: 132, max: 340 };
export function dial() {
  const C = 110, out = [], N = 40;
  for (let i = 0; i < N; i++) { const [x, y] = polar(C, C, 88, (i * 360) / N); out.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="6.9" fill="${i % 2 ? '#c2261a' : '#f3ab22'}"/>`); }
  const ticks = []; for (let v = 0; v <= DIAL.max; v += 10) { const a = DIAL.from + ((DIAL.to - DIAL.from) * v) / DIAL.max, big = v % 50 === 0, [x0, y0] = polar(C, C, 80, a), [x1, y1] = polar(C, C, big ? 69 : 74.5, a); ticks.push(`<path d="M${f1(x0)} ${f1(y0)}L${f1(x1)} ${f1(y1)}" stroke-width="${big ? 3.2 : 1.5}" stroke="${v >= 250 ? '#f0614e' : '#f7edd3'}"/>`); if (big) { const [tx, ty] = polar(C, C, 57, a); ticks.push(`<text x="${f1(tx)}" y="${f1(ty + 4.6)}" text-anchor="middle" font-size="13.5" font-weight="700" fill="${v >= 250 ? '#ff9a86' : '#f7edd3'}">${v}</text>`); } }
  const hub = Array.from({ length: 8 }, (_, i) => `<path d="${petal(13, 4.6)}" transform="translate(${C} ${C}) rotate(${i * 45})" fill="${i % 2 ? '#f7edd3' : '#f3ab22'}" stroke="#7a4706" stroke-width=".8"/>`).join('');
  const arc = (r, a, b) => { const [x0, y0] = polar(C, C, r, a), [x1, y1] = polar(C, C, r, b); return `M${f1(x0)} ${f1(y0)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${f1(x1)} ${f1(y1)}`; };
  const L = ((DIAL.to - DIAL.from) / 360) * TAU * 103;
  return `<svg class="dial-face" viewBox="0 0 220 220" aria-hidden="true"><defs><radialGradient id="dg" cx=".42" cy=".34" r=".8"><stop offset="0" stop-color="#17684a"/><stop offset=".62" stop-color="#0a4430"/><stop offset="1" stop-color="#052a1d"/></radialGradient></defs>
<path class="boost-bed" d="${arc(103, DIAL.from, DIAL.to)}" fill="none" stroke="#052a1d" stroke-width="12" stroke-linecap="round"/><path class="boost-arc" d="${arc(103, DIAL.from, DIAL.to)}" fill="none" stroke="#f3ab22" stroke-width="7" stroke-linecap="round" stroke-dasharray="${f1(L)}" stroke-dashoffset="0" data-len="${f1(L)}"/>
<g>${out.join('')}</g><circle cx="${C}" cy="${C}" r="86" fill="url(#dg)" stroke="#f7edd3" stroke-width="3"/><g stroke-linecap="round" font-family="var(--display)">${ticks.join('')}</g>
</svg>
<svg class="dial-needle" viewBox="0 0 220 220" aria-hidden="true"><path d="M105.5 122L108.6 38q1.4-3 2.8 0L114.5 122q-4.5 5-9 0z" fill="#d63022" stroke="#f7edd3" stroke-width="1.3"/></svg>
<svg class="dial-hub" viewBox="0 0 220 220" aria-hidden="true">${hub}<circle cx="${C}" cy="${C}" r="4.6" fill="#c2261a" stroke="#7a4706"/></svg>`;
}

/** The three-wheeler from above, nose up. Zones: front, rear, left, right, roof, w0..w2. */
export const condition = () => `<svg class="cond" viewBox="0 0 64 112" aria-hidden="true"><g stroke="#05281b" stroke-width="2.2" stroke-linejoin="round">
<rect data-z="w0" x="28" y="2" width="8" height="19" rx="3.5"/><rect data-z="w1" x="2" y="72" width="8" height="21" rx="3.5"/><rect data-z="w2" x="54" y="72" width="8" height="21" rx="3.5"/>
<path data-z="front" d="M12 38Q12 12 32 11t20 27l-3 5H15z"/><path data-z="left" d="M11 43h9v43h-9q-2-22 0-43z"/><path data-z="right" d="M53 43h-9v43h9q2-22 0-43z"/><path data-z="rear" d="M11 86h42l-2 15q-19 6-38 0z"/><rect data-z="roof" x="19" y="42" width="26" height="46" rx="3"/></g>
<path d="M24 47h16M24 83h16" stroke="#05281b" stroke-width="1.5" opacity=".55"/><path d="M19 32q13-9 26 0" stroke="#05281b" stroke-width="1.8" fill="none" opacity=".6"/></svg>`;

/** Small lotus used between lines. */
export const sprig = () => '<svg class="sprig" viewBox="-60 -16 120 24" aria-hidden="true"><path d="M-56 0H-20M20 0H56" stroke="#f3ab22" stroke-width="2" stroke-linecap="round"/><circle cx="-14" cy="0" r="2.2" fill="#c2261a"/><circle cx="14" cy="0" r="2.2" fill="#c2261a"/>' + [-50, 50, -26, 26, 0].map((d) => `<path d="${petal(14, 4)}" transform="translate(0 5) rotate(${d})" fill="${d ? '#e7899a' : '#fff3e6'}" stroke="#8d1710" stroke-width=".9"/>`).join('') + '</svg>';
