// One painted sheet for all vehicles: hand-painted panels and lettering,
// spoked wheels, number plates, planks, cloth patterns, faces, sacks, bricks.
// Everything is drawn with 2D canvas calls at load. The paint style follows
// real Bangladeshi rickshaw, truck and bus art.

import { canvasTexture } from '../render/texbaker.js';
import { makeRng, TAU } from '../core/util.js';

const S = 2048;
const FONT = '"Hind Siliguri","Baloo Da 2","Noto Sans Bengali","Bangla Sangam MN","Bangla MN","Nirmala UI","Vrinda","FreeSans",sans-serif';

// name: [x, y, w, h] in sheet pixels. Groups of variants are stacked downwards.
const CELLS = {
  spokes: [0, 0, 512, 512], hubcar: [512, 0, 256, 256], hubtruck: [768, 0, 256, 256], alloy: [512, 256, 256, 256], hubtractor: [768, 256, 256, 256],
  face0: [1024, 0, 128, 128], face1: [1152, 0, 128, 128], face2: [1280, 0, 128, 128], face3: [1408, 0, 128, 128],
  planks: [1024, 128, 384, 384], bamboo: [1408, 128, 128, 384],
  rickback: [1536, 0, 384, 192],            // x4 down to 768
  slats: [1920, 0, 128, 256], mesh: [1920, 256, 128, 256], white: [1936, 528, 32, 32], tread: [1920, 576, 128, 192],
  trucksideA: [0, 512, 1024, 160],          // x3 down to 992
  hood: [1024, 512, 512, 256],              // x2 down to 1024
  tailgate: [1536, 768, 512, 224],          // x3 down to 1440
  busside: [0, 992, 1024, 144],             // x4 down to 1568
  names: [1024, 1024, 512, 104],            // x6 down to 1648
  plate: [1536, 1440, 256, 64],             // x6 down to 1824
  sack: [1792, 1440, 256, 256], bricks: [1792, 1696, 256, 256],
  check: [0, 1568, 128, 128], lungi: [128, 1568, 128, 128], // lungi x3 down to 1952
  gamcha: [0, 1696, 128, 128], print: [0, 1824, 128, 128], sari: [256, 1568, 128, 128], // sari x3
  jute: [384, 1568, 256, 192], tarp: [640, 1568, 256, 192], ambulance: [384, 1760, 512, 112], coach: [384, 1872, 512, 80],
  sticker: [896, 1568, 128, 128], glassfront: [896, 1696, 128, 128], grille: [896, 1824, 128, 128],
  truckbrow: [1024, 1648, 512, 96],         // x3 down to 1936
  cane: [1536, 1824, 128, 128], stripes: [1664, 1824, 128, 128],
  railsign: [0, 1952, 512, 96], stop: [512, 1952, 96, 96], locoside: [608, 1952, 512, 96], louvre: [1120, 1952, 256, 96],
};
/** Artwork groups: [number of variants, sheet height of one]. Index = CODE.decal/art offset. */
export const ART = { fixed: [0, 1, 0], rickback: [1, 4, 192], trucksideA: [2, 3, 160], hood: [3, 2, 256], tailgate: [4, 3, 224], busside: [5, 4, 144], names: [6, 6, 104], plate: [7, 6, 64], lungi: [8, 3, 128], sari: [9, 3, 128], truckbrow: [10, 3, 96] };
export const ART_GLSL = `const vec2 ART[11]=vec2[11](${Object.values(ART).sort((a, b) => a[0] - b[0]).map(([, n, h]) => `vec2(${n}.,${(h / S).toFixed(7)})`).join(',')});`;

const C = { red: '#b8281f', maroon: '#7a1c22', yellow: '#e2b13a', orange: '#cf6a24', green: '#1f7a4a', leaf: '#3f8f3c', blue: '#2560a8', sky: '#7fb6cf', pink: '#d8587e', white: '#efe9da', black: '#1c1a18', cream: '#e8d9ae', teal: '#1f8a8c', brown: '#7a4a2a' };

export function createAtlas(q) {
  const rng = makeRng(71), k = q.texScale >= 1 ? 1 : 0.5;
  const tex = canvasTexture(S * k, S * k, (g) => {
    g.scale(k, k);
    g.lineJoin = g.lineCap = 'round';
    // ------------------------------------------------------------ helpers
    const cell = (name, fn, i = 0) => { const [x, y, w, h] = CELLS[name]; g.save(); g.translate(x, y + i * h); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(w, h); g.restore(); };
    const rect = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const circle = (x, y, r, c, line, lw = 2) => { g.beginPath(); g.arc(x, y, r, 0, TAU); if (c) { g.fillStyle = c; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); } };
    const poly = (pts, c, line, lw = 2) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (c) { g.fillStyle = c; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); } };
    const curve = (pts, c, lw) => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 4) g.quadraticCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]); g.strokeStyle = c; g.lineWidth = lw; g.stroke(); };
    const text = (t, x, y, maxW, px, c, line, lw = 0, weight = 700) => {
      g.font = `${weight} ${px}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const w = g.measureText(t).width; if (w > maxW) { px *= maxW / w; g.font = `${weight} ${px}px ${FONT}`; }
      if (line) { g.strokeStyle = line; g.lineWidth = lw || px * 0.16; g.strokeText(t, x, y); } g.fillStyle = c; g.fillText(t, x, y);
    };
    const petal = (x, y, a, l, w, c, c2) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -w, l, 0); g.quadraticCurveTo(l * 0.5, w, 0, 0); g.fillStyle = c; g.fill(); if (c2) { g.beginPath(); g.moveTo(l * 0.15, 0); g.quadraticCurveTo(l * 0.5, -w * 0.45, l * 0.85, 0); g.quadraticCurveTo(l * 0.5, w * 0.2, l * 0.15, 0); g.fillStyle = c2; g.fill(); } g.restore(); };
    const flower = (x, y, r, c, c2 = C.white, n = 7, heart = C.yellow) => { for (let i = 0; i < n; i++) petal(x, y, (i / n) * TAU + 0.3, r, r * 0.42, c, c2); circle(x, y, r * 0.24, heart, C.maroon, r * 0.05); };
    const leaves = (x, y, r, n = 3, a0 = 0) => { for (let i = 0; i < n; i++) petal(x, y, a0 + (i - (n - 1) / 2) * 0.7, r, r * 0.3, C.green, '#69b05a'); };
    const lotus = (x, y, r, c = C.pink) => { for (const a of [-1.15, -0.75, -0.38, 0, 0.38, 0.75, 1.15]) petal(x, y, a - Math.PI / 2, r * (1 - Math.abs(a) * 0.14), r * 0.24, Math.abs(a) < 0.5 ? '#f0b7c6' : c, C.white); petal(x, y, Math.PI, r * 0.9, r * 0.18, C.green); petal(x, y, 0, r * 0.9, r * 0.18, C.green); };
    const bird = (x, y, s, dir, body, wing) => { // a doyel-like bird, tail up
      g.save(); g.translate(x, y); g.scale(dir * s, s); poly([[-10, 0], [-34, -20], [-30, -4], [-12, 6]], wing); g.beginPath(); g.ellipse(0, 0, 17, 10, -0.25, 0, TAU); g.fillStyle = body; g.fill(); circle(14, -9, 7.5, body); poly([[20, -11], [29, -8], [20, -6]], C.orange);
      g.beginPath(); g.ellipse(-4, -1, 12, 6, 0.3, 0, TAU); g.fillStyle = wing; g.fill(); circle(16, -10, 1.7, C.white); circle(16.4, -10, 0.9, C.black); g.restore();
    };
    const peacock = (x, y, s) => { for (let i = 0; i < 11; i++) { const a = -Math.PI * (0.08 + 0.84 * (i / 10)); petal(x, y, a, 62 * s, 9 * s, C.green, C.teal); const ex = x + Math.cos(a) * 54 * s, ey = y + Math.sin(a) * 54 * s; circle(ex, ey, 7 * s, C.yellow); circle(ex, ey, 4 * s, C.blue); } g.beginPath(); g.ellipse(x, y - 4 * s, 10 * s, 18 * s, 0, 0, TAU); g.fillStyle = C.blue; g.fill(); circle(x, y - 27 * s, 7 * s, C.blue); poly([[x + 6 * s, y - 28 * s], [x + 14 * s, y - 25 * s], [x + 6 * s, y - 23 * s]], C.yellow); for (const d of [-3, 0, 3]) curve([x, y - 33 * s, x + d * s, y - 38 * s, x + d * 1.6 * s, y - 43 * s], C.yellow, 1.6 * s); circle(x + 2.5 * s, y - 28 * s, 1.5 * s, C.white); };
    const palm = (x, y, h, lean = 6) => { curve([x, y, x + lean * 0.2, y - h * 0.5, x + lean, y - h], C.brown, h * 0.06); for (let i = 0; i < 8; i++) petal(x + lean, y - h, (i / 8) * TAU, h * 0.42, h * 0.05, i % 2 ? '#2f7d3a' : '#4d9a45'); };
    const boat = (x, y, w, sail) => { g.beginPath(); g.moveTo(x - w / 2, y - w * 0.12); g.quadraticCurveTo(x, y + w * 0.2, x + w / 2, y - w * 0.16); g.quadraticCurveTo(x, y + w * 0.05, x - w / 2, y - w * 0.12); g.fillStyle = C.brown; g.fill(); g.strokeStyle = C.black; g.lineWidth = 1.5; g.stroke(); curve([x, y, x, y - w * 0.3, x, y - w * 0.62], C.black, 2); poly([[x + 2, y - w * 0.6], [x + w * 0.32, y - w * 0.3], [x + 2, y - w * 0.08]], sail, C.maroon, 1.5); };
    const hut = (x, y, w) => { rect(x - w * 0.4, y - w * 0.36, w * 0.8, w * 0.36, '#c98f56'); rect(x - w * 0.09, y - w * 0.26, w * 0.18, w * 0.26, C.maroon); poly([[x - w * 0.55, y - w * 0.33], [x - w * 0.32, y - w * 0.62], [x + w * 0.32, y - w * 0.62], [x + w * 0.55, y - w * 0.33]], '#8a5a2c', C.black, 1.5); };
    const scene = (w, h, sky0, sky1, kind) => { // village by the river, the classic
      const gr = g.createLinearGradient(0, 0, 0, h * 0.62); gr.addColorStop(0, sky0); gr.addColorStop(1, sky1); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      circle(w * (kind % 2 ? 0.7 : 0.3), h * 0.3, h * 0.13, '#f4d060'); for (let i = 0; i < 5; i++) { const x = w * (0.4 + i * 0.09), y = h * (0.14 + (i % 2) * 0.05); curve([x - 7, y, x - 3, y - 5, x, y, x + 3, y - 5, x + 7, y], C.black, 1.6); }
      for (let i = 0; i < 9; i++) circle((i / 8) * w, h * 0.55, h * (0.09 + 0.04 * ((i * 7) % 3)), i % 2 ? '#2f6e3c' : '#3f8547'); rect(0, h * 0.56, w, h * 0.44, '#4f97b8'); for (let i = 0; i < 14; i++) curve([rng() * w, h * (0.6 + 0.3 * rng()), 0, 0, 0, 0].slice(0, 2).concat([rng() * w, h * 0.7, rng() * w, h * (0.62 + 0.3 * rng())]), '#ffffff2e', 1.4);
      g.beginPath(); g.moveTo(0, h * 0.62); g.quadraticCurveTo(w * 0.25, h * 0.7, w * 0.36, h); g.lineTo(0, h); g.fillStyle = '#6da542'; g.fill(); hut(w * 0.13, h * 0.8, h * 0.42); palm(w * 0.27, h * 0.86, h * 0.6, -8); palm(w * 0.04, h * 0.76, h * 0.5, 8);
    };
    const border = (w, h, b, c1, c2, n) => { rect(0, 0, w, b, c1); rect(0, h - b, w, b, c1); rect(0, 0, b, h, c1); rect(w - b, 0, b, h, c1); const st = w / n; for (let i = 0; i < n; i++) for (const y of [b / 2, h - b / 2]) { circle((i + 0.5) * st, y, b * 0.3, c2); } const m = Math.max(2, Math.round(h / st)); for (let i = 0; i < m; i++) for (const x of [b / 2, w - b / 2]) circle(x, ((i + 0.5) * h) / m, b * 0.3, c2); };
    const diamonds = (x, y, w, h, n, c) => { const st = w / n; for (let i = 0; i < n; i++) { const cx = x + (i + 0.5) * st; poly([[cx - st / 2, y + h / 2], [cx, y], [cx + st / 2, y + h / 2], [cx, y + h]], c[i % c.length]); poly([[cx - st / 4, y + h / 2], [cx, y + h / 4], [cx + st / 4, y + h / 2], [cx, y + (3 * h) / 4]], c[(i + 1) % c.length]); } };
    const wear = (w, h, n, c, a) => { for (let i = 0; i < n; i++) { g.globalAlpha = a * (0.3 + 0.7 * rng()); const x = rng() * w, y = rng() * h, r = 1 + rng() * rng() * h * 0.09; g.beginPath(); g.ellipse(x, y, r * (1 + rng() * 2), r, rng() * 3, 0, TAU); g.fillStyle = c; g.fill(); } for (let i = 0; i < n / 3; i++) { g.globalAlpha = a * 0.7; const x = rng() * w, y = rng() * h; curve([x, y, x + (rng() - 0.5) * 40, y + (rng() - 0.5) * 20, x + (rng() - 0.5) * 90, y + (rng() - 0.5) * 30], c, 0.6 + rng()); } g.globalAlpha = 1; };

    // ------------------------------------------------------------ wheels
    cell('spokes', (w) => { // 36 crossed spokes, rim and hub
      const c = w / 2; g.lineCap = 'butt';
      for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU, t = (i % 4 < 2 ? 1 : -1) * 0.62, r0 = c * 0.075, r1 = c * 0.95; g.beginPath(); g.moveTo(c + Math.cos(a + t) * r0, c + Math.sin(a + t) * r0); g.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); g.strokeStyle = i % 5 ? '#b5b2a8' : '#8f7c62'; g.lineWidth = 3.4; g.stroke(); }
      circle(c, c, c * 0.955, null, '#9d9a92', c * 0.075); circle(c, c, c * 0.93, null, '#55514a', 3); circle(c, c, c * 0.085, '#5d5850', '#2c2925', 5); circle(c, c, c * 0.03, '#9c968a');
    });
    cell('alloy', (w) => { const c = w / 2; circle(c, c, c * 0.95, null, '#3a3a3b', c * 0.12); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; poly([[c + Math.cos(a - 0.35) * c * 0.2, c + Math.sin(a - 0.35) * c * 0.2], [c + Math.cos(a - 0.08) * c * 0.94, c + Math.sin(a - 0.08) * c * 0.94], [c + Math.cos(a + 0.1) * c * 0.94, c + Math.sin(a + 0.1) * c * 0.94], [c + Math.cos(a + 0.35) * c * 0.2, c + Math.sin(a + 0.35) * c * 0.2]], '#343436', '#6d6d6f', 2); } circle(c, c, c * 0.34, '#8d8d8c', '#4b4b4b', 4); circle(c, c, c * 0.17, '#2a2a2a', '#77756f', 3); });
    cell('hubcar', (w) => { const c = w / 2; rect(0, 0, w, w, '#191816'); circle(c, c, c * 0.97, '#a9aaa8'); circle(c, c, c * 0.86, '#c6c7c5'); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; g.save(); g.translate(c, c); g.rotate(a); g.beginPath(); g.moveTo(c * 0.34, -c * 0.07); g.lineTo(c * 0.76, -c * 0.13); g.quadraticCurveTo(c * 0.83, 0, c * 0.76, c * 0.13); g.lineTo(c * 0.34, c * 0.07); g.closePath(); g.fillStyle = '#2a2a2b'; g.fill(); g.restore(); } circle(c, c, c * 0.24, '#8f908f', '#5d5e5d', 3); wear(w, w, 60, '#7a6a52', 0.3); });
    cell('hubtruck', (w) => { const c = w / 2; rect(0, 0, w, w, '#171512'); circle(c, c, c * 0.98, '#8e2f22'); circle(c, c, c * 0.84, '#c9992f'); circle(c, c, c * 0.72, '#7b241b'); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; circle(c + Math.cos(a) * c * 0.56, c + Math.sin(a) * c * 0.56, c * 0.085, '#14110e'); } circle(c, c, c * 0.38, '#5e5a52', '#2a2620', 4); for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; circle(c + Math.cos(a) * c * 0.31, c + Math.sin(a) * c * 0.31, c * 0.045, '#9a958a'); } circle(c, c, c * 0.18, '#b3a37a', '#3a342a', 3); wear(w, w, 120, '#5b4a34', 0.4); });
    cell('hubtractor', (w) => { const c = w / 2; rect(0, 0, w, w, '#17130f'); circle(c, c, c * 0.98, '#c7a02d'); circle(c, c, c * 0.8, '#a37e1f'); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; circle(c + Math.cos(a) * c * 0.6, c + Math.sin(a) * c * 0.6, c * 0.1, '#2a2013'); } circle(c, c, c * 0.32, '#7d7461', '#3a3020', 4); wear(w, w, 160, '#6b5236', 0.5); });
    // ------------------------------------------------------------ faces (skin = white, tinted later)
    [0, 1, 2, 3].forEach((i) => cell(`face${i}`, (w, h) => {
      rect(0, 0, w, h, '#ffffff'); const gr = g.createRadialGradient(w / 2, h * 0.5, w * 0.12, w / 2, h * 0.5, w * 0.66); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#c9beb6'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const ex = w * 0.17, ey = h * 0.47; for (const s of [-1, 1]) { const x = w / 2 + s * ex; g.fillStyle = '#a08a80'; g.beginPath(); g.ellipse(x, ey + 1, 11, 7.5, 0, 0, TAU); g.fill(); g.fillStyle = '#e9e4dd'; g.beginPath(); g.ellipse(x, ey, 7.5, 3.8, 0, 0, TAU); g.fill(); circle(x, ey, 3.6, '#16100c'); curve([x - 9, ey - 3, x, ey - 8, x + 9, ey - 2], '#1b120d', 2.2); curve([x - 11, ey - 12, x, ey - 17 - (i === 3 ? 1 : 0), x + 11, ey - 11], '#1a120e', i === 3 ? 2.6 : 4.6); }
      curve([w / 2 - 7, h * 0.62, w / 2, h * 0.655, w / 2 + 7, h * 0.62], '#7a5c50', 2.6); g.fillStyle = i === 3 ? '#a8443f' : '#8d5248'; g.beginPath(); g.ellipse(w / 2, h * 0.745, 11, 3.8, 0, 0, TAU); g.fill(); curve([w / 2 - 11, h * 0.742, w / 2, h * 0.755, w / 2 + 11, h * 0.742], '#3d1f1a', 1.6);
      if (i === 1) { g.fillStyle = '#1a130f'; g.beginPath(); g.moveTo(w / 2 - 15, h * 0.735); g.quadraticCurveTo(w / 2, h * 0.655, w / 2 + 15, h * 0.735); g.quadraticCurveTo(w / 2, h * 0.7, w / 2 - 15, h * 0.735); g.fill(); }
      if (i === 2) { g.fillStyle = '#cfcac2'; g.beginPath(); g.moveTo(w * 0.2, h * 0.6); g.quadraticCurveTo(w * 0.3, h * 0.74, w * 0.42, h * 0.7); g.quadraticCurveTo(w * 0.5, h * 0.66, w * 0.58, h * 0.7); g.quadraticCurveTo(w * 0.7, h * 0.74, w * 0.8, h * 0.6); g.lineTo(w * 0.8, h); g.lineTo(w * 0.2, h); g.fill(); g.fillStyle = '#7d4a42'; g.beginPath(); g.ellipse(w / 2, h * 0.76, 10, 3.4, 0, 0, TAU); g.fill(); }
      if (i === 3) circle(w / 2, h * 0.36, 2.6, '#a3202a');
      if (i === 0) { g.globalAlpha = 0.16; g.fillStyle = '#201610'; g.fillRect(w * 0.2, h * 0.68, w * 0.6, h * 0.3); g.globalAlpha = 1; }
    }));
    // ------------------------------------------------------------ timber, bamboo, slats
    cell('planks', (w, h) => { const n = 9; for (let i = 0; i < n; i++) { const x = (i * w) / n, b = 118 + rng() * 44; rect(x, 0, w / n, h, `rgb(${b * 1.1},${b * 0.95},${b * 0.76})`); for (let j = 0; j < 16; j++) { g.globalAlpha = 0.16 + rng() * 0.2; const gx = x + rng() * (w / n); curve([gx, 0, gx + (rng() - 0.5) * 9, h / 2, gx + (rng() - 0.5) * 6, h], rng() < 0.6 ? '#5d4632' : '#d9c7a6', 0.7 + rng() * 1.2); } g.globalAlpha = 1; rect(x, 0, 2.6, h, '#2a2018'); for (const y of [0.06, 0.5, 0.94]) for (const d of [0.25, 0.75]) circle(x + (w / n) * d, h * y, 2.2, '#3b2b20'); if (rng() < 0.5) rect(x, h * rng(), w / n, 2.5, '#33271c'); } wear(w, h, 90, '#4a3826', 0.26); wear(w, h, 40, '#cbb48c', 0.3); });
    cell('bamboo', (w, h) => { for (let i = 0; i < 8; i++) { const x = (i * w) / 8, gr = g.createLinearGradient(x, 0, x + w / 8, 0); gr.addColorStop(0, '#6f5f33'); gr.addColorStop(0.45, i % 3 ? '#d2bf7c' : '#b9b06a'); gr.addColorStop(1, '#5f4f2b'); g.fillStyle = gr; g.fillRect(x, 0, w / 8, h); for (let y = rng() * 60; y < h; y += 62 + rng() * 22) { rect(x, y, w / 8, 3, '#4e3f22'); rect(x, y + 3, w / 8, 2, '#e4d59a'); } } wear(w, h, 50, '#4d3e22', 0.3); });
    cell('slats', (w, h) => { rect(0, 0, w, h, '#14100c'); for (let i = 0; i < 8; i++) { const y = (i * h) / 8 + 2, gr = g.createLinearGradient(0, y, 0, y + h / 8 - 5); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#9b9488'); g.fillStyle = gr; g.fillRect(0, y, w, h / 8 - 5); } wear(w, h, 40, '#5a4836', 0.35); });
    cell('mesh', (w, h) => { g.strokeStyle = '#d5d5d0'; g.lineWidth = 3.2; for (let i = 0; i <= 8; i++) { const x = (i * w) / 8; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let i = 0; i <= 16; i++) { const y = (i * h) / 16; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } });
    cell('white', (w, h) => rect(0, 0, w, h, '#fff')); rect(1920, 512, 128, 64, '#fff');
    cell('tread', (w, h) => { rect(0, 0, w, h, '#fff'); for (let i = 0; i < 12; i++) { const y = (i * h) / 12; g.strokeStyle = '#8a8a8a'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, y); g.lineTo(w / 2, y + h / 24); g.lineTo(w, y); g.stroke(); } });

    // ------------------------------------------------------------ rickshaw back panels
    const names = ['মায়ের দোয়া', 'সোনার তরী', 'পথের সাথী', 'শাপলা'];
    for (let i = 0; i < 4; i++) cell('rickback', (w, h) => {
      if (i === 0) scene(w, h, '#e88a4a', '#f7dc9a', 0); else if (i === 1) { rect(0, 0, w, h, '#1b4f86'); peacock(w * 0.5, h * 0.82, 1.35); flower(w * 0.17, h * 0.62, 30, C.red, '#f2a0a0'); flower(w * 0.83, h * 0.62, 30, C.red, '#f2a0a0'); leaves(w * 0.17, h * 0.72, 30, 3, 1.4); leaves(w * 0.83, h * 0.72, 30, 3, 1.7); } else if (i === 2) { scene(w, h, '#3f78b8', '#e8c3b4', 1); boat(w * 0.68, h * 0.82, 92, C.red); } else { rect(0, 0, w, h, '#c7352b'); lotus(w * 0.5, h * 0.78, 78); bird(w * 0.2, h * 0.5, 1.25, 1, C.black, C.white); bird(w * 0.8, h * 0.5, 1.25, -1, C.black, C.white); }
      if (i === 2) boat(w * 0.45, h * 0.72, 48, C.yellow);
      border(w, h, 13, i % 2 ? C.yellow : C.red, i % 2 ? C.maroon : C.white, 22);
      text(names[i], w / 2, 36, w * 0.6, 32, C.yellow, C.maroon, 7); wear(w, h, 60, '#7d6b52', 0.25);
    }, i);
    // ------------------------------------------------------------ rickshaw hoods
    for (let i = 0; i < 2; i++) cell('hood', (w, h) => {
      const base = i ? '#1f3f86' : '#a81f2b', a = i ? '#f0c23c' : '#f2d045', b = i ? '#d43a5e' : '#1c8a5c';
      rect(0, 0, w, h, base); for (let x = 0; x < w; x += 64) { rect(x, 0, 5, h, '#00000030'); }
      for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) { const x = c * 64 + 34, y = 64 + r * 58; if ((r + c) % 2) flower(x, y, 21, a, C.white, 6, b); else { const p = []; for (let s = 0; s < 10; s++) { const an = (s / 10) * TAU - Math.PI / 2, rr = s % 2 ? 9 : 21; p.push([x + Math.cos(an) * rr, y + Math.sin(an) * rr]); } poly(p, b, C.white, 2); } }
      for (const y of [0, h - 32]) { rect(0, y, w, 32, a); for (let c = 0; c < 16; c++) { g.beginPath(); g.arc(c * 32 + 16, y ? y : 32, 15, y ? Math.PI : 0, y ? TAU : Math.PI); g.fillStyle = c % 2 ? b : C.white; g.fill(); circle(c * 32 + 16, y + 16, 5, base); } }
      wear(w, h, 90, '#3a2a20', 0.22); wear(w, h, 30, '#e8dcc0', 0.2);
    }, i);
    // ------------------------------------------------------------ truck sides, tailgates, brows
    const truck = ['সোনাপুর পরিবহন', 'ভাই ভাই ট্রান্সপোর্ট', 'মেঘনা পাড়ের যাত্রী'];
    for (let i = 0; i < 3; i++) cell('trucksideA', (w, h) => {
      const base = [C.yellow, '#d99a2b', C.yellow][i]; rect(0, 0, w, h, base); const n = 8, pw = w / n;
      for (let p = 0; p < n; p++) {
        g.save(); g.translate(p * pw, 0); const alt = (p + i) % 4; rect(6, 14, pw - 12, h - 28, [C.red, C.blue, C.green, C.maroon][alt]); rect(12, 20, pw - 24, h - 40, [C.cream, '#a9d2dc', C.yellow, '#e7b7a0'][alt]);
        g.beginPath(); g.rect(12, 20, pw - 24, h - 40); g.clip(); g.translate(12, 20); const W = pw - 24, H = h - 40;
        if (alt === 0) { flower(W / 2, H * 0.52, 36, C.red, '#f1a08f', 8); leaves(W * 0.22, H * 0.8, 30, 3, -0.6); leaves(W * 0.78, H * 0.8, 30, 3, Math.PI + 0.6); } else if (alt === 1) scene(W, H, '#6fa6cc', '#efe2bf', p); else if (alt === 2) { lotus(W / 2, H * 0.82, 52); circle(W / 2, H * 0.16, 9, C.red); } else { bird(W / 2, H * 0.56, 1.7, p % 2 ? 1 : -1, C.black, C.white); leaves(W * 0.2, H * 0.92, 32, 3, -1); }
        g.restore();
      }
      diamonds(0, 0, w, 13, 48, [C.red, C.white, C.blue]); diamonds(0, h - 13, w, 13, 48, [C.green, C.white, C.red]); wear(w, h, 220, '#6e5236', 0.3); wear(w, h, 60, '#2d241b', 0.25);
    }, i);
    const warn = ['১০০ হাত দূরে থাকুন', 'সাবধান! ধীরে চলুন', 'দেখা হবে আবার'];
    for (let i = 0; i < 3; i++) cell('tailgate', (w, h) => {
      rect(0, 0, w, h, [C.yellow, '#c8452c', '#2b6ba6'][i]); g.save(); g.beginPath(); g.rect(w * 0.26, 20, w * 0.48, h * 0.62); g.clip(); g.translate(w * 0.26, 20); if (i === 1) { rect(0, 0, w * 0.5, h * 0.62, '#f0dca6'); peacock(w * 0.24, h * 0.56, 1.5); } else { scene(w * 0.48, h * 0.62, i ? '#e79a5a' : '#6aa3cb', '#f4e3b8', i); if (!i) boat(w * 0.33, h * 0.52, 64, C.red); } g.restore();
      g.strokeStyle = C.maroon; g.lineWidth = 7; g.strokeRect(w * 0.26, 20, w * 0.48, h * 0.62); g.strokeStyle = C.white; g.lineWidth = 2; g.strokeRect(w * 0.26 - 6, 14, w * 0.48 + 12, h * 0.62 + 12);
      for (const x of [w * 0.13, w * 0.87]) { flower(x, h * 0.37, 44, i === 1 ? C.yellow : C.red, C.white, 9, C.maroon); leaves(x, h * 0.62, 34, 3, Math.PI / 2); }
      text(warn[i], w / 2, h * 0.86, w * 0.86, 40, i === 0 ? C.red : C.yellow, i === 0 ? C.white : C.maroon, 8); diamonds(0, 0, w, 10, 32, [C.red, C.white, C.green]); wear(w, h, 160, '#5f4a34', 0.34);
    }, i);
    for (let i = 0; i < 3; i++) cell('truckbrow', (w, h) => { rect(0, 0, w, h, [C.red, C.green, C.blue][i]); diamonds(0, 0, w, 14, 34, [C.yellow, C.white, C.maroon]); diamonds(0, h - 14, w, 14, 34, [C.yellow, C.white, C.maroon]); flower(44, h / 2, 24, C.yellow, C.white, 7, C.red); flower(w - 44, h / 2, 24, C.yellow, C.white, 7, C.red); text(truck[i], w / 2, h / 2 + 2, w * 0.7, 50, C.white, C.black, 6); wear(w, h, 70, '#5a452f', 0.3); }, i);
    // ------------------------------------------------------------ buses (transparent: paint shows through)
    const bus = [['সোনাপুর এক্সপ্রেস', '#c9281e', '#f3e7c6'], ['শাপলা পরিবহন', '#1c6b46', '#f0d24a'], ['মেঘদূত পরিবহন', '#1f4f9b', '#ffffff'], ['নবযাত্রা সার্ভিস', '#7a1f5c', '#f3c53d']];
    for (let i = 0; i < 4; i++) cell('busside', (w, h) => {
      const [name, a, b] = bus[i]; g.beginPath(); g.moveTo(0, h * 0.7); g.bezierCurveTo(w * 0.3, h * 0.5, w * 0.35, h * 1.02, w, h * 0.42); g.lineTo(w, h * 0.72); g.bezierCurveTo(w * 0.5, h * 1.1, w * 0.3, h * 0.75, 0, h * 0.95); g.fillStyle = a; g.fill(); g.beginPath(); g.moveTo(0, h * 0.62); g.bezierCurveTo(w * 0.3, h * 0.42, w * 0.35, h * 0.92, w, h * 0.32); g.strokeStyle = b === '#ffffff' ? a : b; g.lineWidth = 7; g.stroke();
      text(name, w * 0.4, h * 0.36, w * 0.5, 66, a, '#ffffffcc', 7); text(['সোনাপুর - শহর', 'বাজার - বাঁশবাগান', 'উত্তরপাড়া - শহর', 'সোনাপুর - ঘাট'][i], w * 0.8, h * 0.2, w * 0.26, 30, C.black, '#ffffffaa', 4); text('গেইটলক', w * 0.1, h * 0.34, w * 0.13, 34, C.red, C.white, 5);
      g.globalCompositeOperation = 'destination-out'; wear(w, h, 160, '#000', 0.55); g.globalCompositeOperation = 'source-over';
    }, i);
    // ------------------------------------------------------------ name strips and plates
    const strips = [['মায়ের দোয়া', '#0b5a3c', C.yellow], ['ভাই ভাই পরিবহন', C.red, C.white], ['জননী এন্টারপ্রাইজ', C.yellow, C.red], ['পথের সাথী', C.blue, C.yellow], ['শিমুল পরিবহন', C.white, C.green], ['স্বপ্নের গাড়ি', '#2a2a2c', '#f0d24a']];
    strips.forEach(([t, bg, fg], i) => cell('names', (w, h) => { rect(0, 0, w, h, bg); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(9, 9, w - 18, h - 18); flower(50, h / 2, 27, i % 2 ? C.yellow : C.pink, C.white, 6, C.red); flower(w - 50, h / 2, 27, i % 2 ? C.yellow : C.pink, C.white, 6, C.red); text(t, w / 2, h / 2 + 3, w * 0.66, 54, fg, '#00000055', 5); wear(w, h, 70, '#6d5a40', 0.3); }, i));
    ['ট ১১-০৪২৭', 'গ ১৩-৭৭৫২', 'ব ১১-২১০৯', 'চ ১৪-৬৩৮১', 'ল ১২-৯০৪৬', 'থ ১৫-১৮৩৫'].forEach((t, i) => cell('plate', (w, h) => { rect(0, 0, w, h, i % 3 === 2 ? '#e9c84a' : '#e9e6da'); g.strokeStyle = C.black; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10); text(`সোনাপুর-${t}`, w / 2, h / 2 + 2, w * 0.88, 40, C.black, null, 0, 700); wear(w, h, 40, '#75614a', 0.45); }, i));
    // ------------------------------------------------------------ loads
    cell('sack', (w, h) => { rect(0, 0, w, h, '#ece8de'); for (let i = 0; i < h; i += 4) { g.globalAlpha = 0.10; rect(0, i, w, 1.5, '#8f8672'); rect((i * w) / h, 0, 1.2, h, '#8f8672'); } g.globalAlpha = 1; rect(0, h * 0.34, w, h * 0.3, '#c33a30'); text('সোনালী ফিড', w / 2, h * 0.49, w * 0.8, 54, '#fff'); text('৫০ কেজি', w / 2, h * 0.76, w * 0.5, 32, '#c33a30'); circle(w * 0.5, h * 0.18, 20, '#e0b13a'); wear(w, h, 60, '#a08c68', 0.3); });
    cell('bricks', (w, h) => { rect(0, 0, w, h, '#4b332a'); const r = 14; for (let y = 0; y < r; y++) for (let x = -1; x < 6; x++) { const end = (y % 3) === 1, bw = end ? w / 10 : w / 5, n = end ? 2 : 1; for (let e = 0; e < n; e++) { const v = 0.8 + rng() * 0.4; rect((x + (y % 2) * 0.5) * (w / 5) + e * bw + 1.5, (y * h) / r + 1.5, bw - 3, h / r - 3, `rgb(${168 * v},${86 * v},${60 * v})`); } } wear(w, h, 80, '#d7b9a0', 0.25); });
    cell('jute', (w, h) => { rect(0, 0, w, h, '#a98d58'); for (let i = 0; i < 900; i++) { g.globalAlpha = 0.5; const x = rng() * w, y = rng() * h; curve([x - 30, y, x, y + (rng() - 0.5) * 9, x + 34, y + (rng() - 0.5) * 7], ['#d8c28c', '#8a6e40', '#c2a566', '#6e5530'][Math.floor(rng() * 4)], 0.8 + rng() * 1.4); } g.globalAlpha = 1; for (const y of [0.25, 0.75]) rect(0, h * y - 3, w, 6, '#5e4828'); });
    cell('tarp', (w, h) => { rect(0, 0, w, h, '#f3f3f3'); for (let i = 0; i < 24; i++) { g.globalAlpha = 0.25; const x = rng() * w, y = rng() * h; curve([x, y, x + (rng() - 0.5) * 120, y + (rng() - 0.5) * 60, x + (rng() - 0.5) * 200, y + (rng() - 0.5) * 120], rng() < 0.5 ? '#8a8a8a' : '#ffffff', 2 + rng() * 7); } g.globalAlpha = 1; for (let i = 0; i < w; i += 5) rect(i, 0, 1, h, '#0000000d'); });
    // ------------------------------------------------------------ cloth (white based, tinted per person)
    cell('check', (w, h) => { rect(0, 0, w, h, '#fff'); for (let i = 0; i < 8; i++) { rect(0, i * 16, w, 6, '#00000024'); rect(i * 16, 0, 6, h, '#00000024'); rect(0, i * 16 + 10, w, 1.6, '#ffffff'); rect(i * 16 + 10, 0, 1.6, h, '#00000022'); } });
    [['#3d7d8a', '#c9b24a', '#6e2f4a'], ['#4a3a72', '#a84a3a', '#d9c9a0'], ['#2f6a44', '#e0dccb', '#8a2f2a']].forEach(([a, b, c], v) => cell('lungi', (w, h) => { rect(0, 0, w, h, a); for (let i = 0; i < 6; i++) { const p = i * 21.4; rect(0, p, w, 6, b); rect(0, p + 9, w, 2, c); g.globalAlpha = 0.5; rect(p, 0, 6, h, c); rect(p + 10, 0, 3, h, b); g.globalAlpha = 1; } }, v));
    cell('gamcha', (w, h) => { rect(0, 0, w, h, '#c9332f'); for (let i = 0; i < 8; i++) { g.globalAlpha = 0.62; rect(0, i * 16, w, 7, '#f3e7d9'); rect(i * 16, 0, 7, h, '#f3e7d9'); g.globalAlpha = 1; } });
    cell('print', (w, h) => { rect(0, 0, w, h, '#fff'); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) flower(i * 32 + 16 + (j % 2) * 8, j * 32 + 16, 10, '#00000055', '#ffffff', 5, '#00000066'); });
    [['#b3243c', '#e8b93c'], ['#1d7a5a', '#e9d27a'], ['#6a2a86', '#f0a63a']].forEach(([a, b], v) => cell('sari', (w, h) => { rect(0, 0, w, h, a); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) petal(i * 32 + 12, j * 30 + 14, 0.6, 14, 4, b); rect(0, h - 26, w, 26, b); for (let i = 0; i < 8; i++) petal(i * 16 + 8, h - 5, -Math.PI / 2, 17, 5, a); }, v));
    cell('ambulance', (w, h) => { rect(0, h * 0.32, w, h * 0.4, '#c4221c'); text('অ্যাম্বুলেন্স', w / 2, h * 0.53, w * 0.7, 52, '#fff', '#c4221c', 12); });
    cell('coach', (w, h) => { text('সোনাপুর এক্সপ্রেস', w * 0.32, h / 2, w * 0.52, 46, '#f1ead2', '#1b3a63', 5); text('শোভন  ৬০ আসন', w * 0.79, h / 2, w * 0.34, 34, '#f1ead2', '#1b3a63', 4); });
    cell('railsign', (w, h) => { rect(0, 0, w, h, '#e9e2cc'); g.strokeStyle = '#b5231c'; g.lineWidth = 9; g.strokeRect(7, 7, w - 14, h - 14); text('সাবধান! সামনে রেলগেট', w / 2, h / 2 + 3, w * 0.84, 50, '#1d1b19'); wear(w, h, 60, '#7a5a3a', 0.35); });
    cell('stop', (w, h) => { poly(Array.from({ length: 8 }, (_, i) => [w / 2 + Math.cos((i + 0.5) * Math.PI / 4) * 47, h / 2 + Math.sin((i + 0.5) * Math.PI / 4) * 47]), '#b5231c', '#efe9da', 4); text('থামুন', w / 2, h / 2 + 2, 66, 32, '#f4efe2'); });
    cell('locoside', (w, h) => { text('সোনাপুর রেলওয়ে', w * 0.36, h / 2 + 2, w * 0.58, 54, '#f0d24a', '#123d2a', 5); text('২৬১৪', w * 0.84, h / 2 + 2, w * 0.24, 56, '#f0d24a', '#123d2a', 5); });
    cell('louvre', (w, h) => { rect(0, 0, w, h, '#ffffff'); for (let i = 0; i < 8; i++) { rect(0, i * 12, w, 6, '#00000090'); rect(0, i * 12 + 6, w, 2, '#00000030'); } for (let i = 0; i <= 4; i++) rect(i * 64 - 3, 0, 6, h, '#d8d8d8'); });
    cell('sticker', (w, h) => { rect(0, 0, w, h, C.yellow); circle(w / 2, h / 2, 52, C.red, C.white, 5); flower(w / 2, h / 2, 42, C.yellow, C.white, 8, C.green); });
    cell('glassfront', (w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8b9797'); gr.addColorStop(0.35, '#4d5757'); gr.addColorStop(1, '#22282a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.globalAlpha = 0.5; g.beginPath(); g.ellipse(w / 2, h, w * 0.46, h * 0.62, 0, Math.PI, TAU); g.fillStyle = '#6f7a78'; g.fill(); g.globalAlpha = 1; wear(w, h, 50, '#b8a888', 0.18); });
    cell('grille', (w, h) => { rect(0, 0, w, h, '#0e0d0c'); for (let i = 0; i < 9; i++) { const gr = g.createLinearGradient(0, i * 14.2, 0, i * 14.2 + 8); gr.addColorStop(0, '#f2f2ee'); gr.addColorStop(1, '#6b6a66'); g.fillStyle = gr; g.fillRect(3, i * 14.2 + 1, w - 6, 7); } rect(w / 2 - 3, 0, 6, h, '#bdbcb6'); });
    cell('cane', (w, h) => { rect(0, 0, w, h, '#8a6a3c'); for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { const o = (i + j) % 2; rect(i * 8 + 0.6, j * 8 + 0.6, 6.8, 6.8, o ? '#d3ae6c' : '#b18a4c'); } wear(w, h, 40, '#4b3418', 0.35); });
    cell('stripes', (w, h) => { rect(0, 0, w, h, '#e8e2d2'); for (let i = -4; i < 8; i++) poly([[i * 32, h], [i * 32 + 16, h], [i * 32 + 16 + h, 0], [i * 32 + h, 0]], '#b7261d'); wear(w, h, 60, '#6b5a44', 0.45); });
  }, { aniso: q.aniso });
  tex.generateMipmaps = true;
  // Cell rectangles in texture space, pulled in a little so mips do not bleed.
  const uv = {};
  for (const n in CELLS) { const [x, y, w, h] = CELLS[n], p = n === 'spokes' || n === 'alloy' ? 0.5 : 2.5; uv[n] = [(x + p) / S, 1 - (y + h - p) / S, (x + w - p) / S, 1 - (y + p) / S]; }
  return { tex, cells: uv };
}
