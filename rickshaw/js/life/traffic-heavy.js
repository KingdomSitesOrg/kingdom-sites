// Heavy vehicles: painted truck, local bus, microbus and ambulance, car,
// pickup, tractor with trailer. Same conventions as traffic-light.js.

import { MAT, SLOT, CODE, PART } from './traffic-build.js';
import { ART } from './traffic-atlas.js';
import { person, sit, stand, LADY } from './traffic-people.js';

const art = (name, mode = CODE.art) => ({ cell: name, code: mode + ART[name][0] });
const lamp = (b, x, y, z, r, dir, code, col, lod) => { b.use(MAT.lens, col, { code }); b.at(x, y, z, () => b.disc(r, 0, 1, lod ? 7 : 12, r * 0.35), dir > 0 ? -Math.PI / 2 : Math.PI / 2); };
const lampBox = (b, x, y, z, w, h, code, col) => { b.use(MAT.lens, col, { code }); b.box(w, h, 0.03, { x, y, z, bevel: 0.006 }); };
const PAINT = { slot: SLOT.paint }, TRIM = { slot: SLOT.trim };
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Piecewise linear lookup through [[x, y]…]. */
const curve = (P, x) => { for (let i = 1; i < P.length; i++) if (x <= P[i][0]) return mix(P[i - 1][1], P[i][1], clamp((x - P[i - 1][0]) / (P[i][0] - P[i - 1][0]))); return P[P.length - 1][1]; };
/** Bottom edge of a side panel at z: straight at y0, arching over the wheels [[z, y, r]…]. */
const arch = (wheels, y0, z) => { let y = y0; for (const [wz, wy, r] of wheels) { const d = Math.abs(z - wz); if (d < r) y = Math.max(y, wy + Math.sqrt(r * r - d * d)); } return y; };
/** Panel stations along z with extra ones around the wheel arches. */
const stations = (z0, z1, wheels, lod, n) => { const s = new Set([z0, z1]); for (let i = 1; i < n; i++) s.add(+mix(z0, z1, i / n).toFixed(3)); for (const [wz, , r] of wheels) for (const k of lod ? [-1.001, -0.7, 0, 0.7, 1.001] : [-1.001, -0.98, -0.85, -0.6, -0.3, 0, 0.3, 0.6, 0.85, 0.98, 1.001]) { const z = wz + k * r; if (z > z0 && z < z1) s.add(+z.toFixed(3)); } return [...s].sort((a, b) => a - b); };

// ------------------------------------------------------------------ painted truck
export function truck(b, lod) {
  const C = lod === 2, n = lod ? 5 : 8, bev = (v) => (lod ? 0 : v);
  for (const d of [1, -1]) { b.wheel(d * 0.93, 0.49, 2.28, 0.49, 0.26, 'truck', lod, true); b.wheel(d * 0.80, 0.49, -1.72, 0.49, 0.50, 'truck', lod); }
  b.use(MAT.iron, '#3a2a22'); for (const d of [1, -1]) b.box(0.10, 0.22, 6.5, { x: d * 0.42, y: 0.82, z: -0.25 }); b.box(1.7, 0.14, 0.16, { x: 0, y: 0.49, z: -1.72 }); if (!C) { b.box(1.6, 0.12, 0.12, { x: 0, y: 0.49, z: 2.28 }); b.at(0, 0.5, -1.72, () => b.ball(0, 0, 0, 0.2, 0.2, 0.2, 8, 6)); }
  // Bonnet: the old hump, rising to the screen, with its flat round-shouldered grille.
  const hood = (u, v) => { const x = (u - 0.5) * 2, z = mix(3.10, 1.72, v), w = mix(0.60, 0.80, v), top = mix(1.60, 1.80, v) - 0.10 * Math.max(0, 1 - v * 5) ** 2, k = (1 - Math.abs(x) ** 3.2) ** 0.45; return [x * w, 1.12 + (top - 1.12) * k, z]; };
  b.use(MAT.paint, '#ffffff', PAINT); b.grid(C ? 6 : lod ? 8 : 16, C ? 1 : lod ? 3 : 7, hood, {});
  b.grid(C ? 6 : lod ? 8 : 16, 1, (u, v) => { const p = hood(u, 0); return [p[0], mix(0.86, p[1], v), 3.10 + 0.012]; }, {});
  b.both(() => { // front wings, one sweep over the tyre and down to the step
    b.use(MAT.paint, '#ffffff', TRIM);
    const wing = (u, v) => { const a = mix(1.62, -1.35, v), r = 0.64, z = 2.28 + Math.sin(a) * r * (a < 0 ? 1.05 : 1), y = 0.50 + Math.cos(a) * r, x = mix(0.55, 1.10, u); return [x, y - 0.10 * Math.max(0, u - 0.7) / 0.3, z]; };
    b.grid(C ? 2 : 4, C ? 4 : lod ? 7 : 13, wing, { two: !C, flip: true });
    b.box(0.34, 0.05, 0.62, { x: 0.93, y: 0.55, z: 1.28, bevel: bev(0.015) });
    b.use(MAT.paint, '#ffffff', PAINT); b.quad([0.56, 0.86, 3.10], [0.80, 0.86, 1.72], [0.80, 1.14, 1.72], [0.60, 1.14, 3.10], { two: true });
  });
  b.use(MAT.chrome, '#8e8d86', { cell: 'grille', r: 0.45, dust: 0.9 }); b.quad([-0.45, 0.92, 3.118], [0.45, 0.92, 3.118], [0.43, 1.46, 3.118], [-0.43, 1.46, 3.118]);
  b.use(MAT.paint, '#ffffff', TRIM); b.box(2.16, 0.20, 0.10, { x: 0, y: 0.70, z: 3.30, bevel: bev(0.03) });
  for (const d of [1, -1]) { if (!C) { b.use(MAT.chrome, '#cfcec8'); b.at(d * 0.80, 1.14, 2.96, () => b.ball(0, 0, 0, 0.14, 0.14, 0.12, lod ? 8 : 12, 6)); } lamp(b, d * 0.80, 1.14, 3.06, 0.115, 1, CODE.head, '#efede2', lod); lamp(b, d * 0.80, 1.34, 2.93, 0.05, 1, d > 0 ? CODE.left : CODE.right, '#d98a2a', lod); }
  // Cab: wooden, square, with a painted sun board that overhangs the screen.
  const zb = 0.42, zf = 1.74, W = 1.08;
  b.use(MAT.paint, '#ffffff', PAINT);
  b.both(() => {
    if (C) { b.quad([W, 0.95, zf], [W, 0.95, zb], [W, 1.62, zb], [W, 1.62, zf]); b.quad([W, 2.28, zf - 0.1], [W, 2.28, zb], [W, 2.5, zb], [W, 2.5, zf - 0.1]); return; }
    b.box(0.05, 0.70, zf - zb, { x: W - 0.02, y: 1.27, z: (zf + zb) / 2, bevel: bev(0.012) }); b.box(0.06, 0.20, zf - zb - 0.05, { x: W - 0.03, y: 2.40, z: (zf + zb) / 2 - 0.03, bevel: bev(0.012) });
    b.box(0.06, 0.72, 0.13, { x: W - 0.03, y: 1.96, z: zb + 0.07 }); b.at(W - 0.03, 1.96, zf - 0.09, () => b.box(0.07, 0.76, 0.09), 0, -0.12);
    b.use(MAT.paint, '#ffffff', art('names')); b.quad([W + 0.008, 1.24, zf - 0.12], [W + 0.008, 1.24, zb + 0.12], [W + 0.008, 1.50, zb + 0.12], [W + 0.008, 1.50, zf - 0.12]);
    if (!lod) { b.use(MAT.iron, '#2c2c2a'); b.pipe([[W, 1.78, zf + 0.02], [W + 0.22, 1.86, zf + 0.10], [W + 0.22, 2.16, zf + 0.10], [W, 2.22, zf - 0.04]], 0.012, 5); b.use(MAT.chrome, '#8a9294'); b.box(0.16, 0.26, 0.015, { x: W + 0.25, y: 2.0, z: zf + 0.09, bevel: 0.01 }); b.use(MAT.chrome, '#c9c7be'); b.box(0.02, 0.03, 0.14, { x: W + 0.02, y: 1.56, z: zb + 0.22 }); }
    b.use(MAT.paint, '#ffffff', PAINT);
  });
  b.box(2 * W, 0.62, 0.06, { x: 0, y: 1.25, z: zf - 0.03, skip: 'xX' }); b.box(2 * W - 0.04, 1.55, 0.05, { x: 0, y: 1.72, z: zb, skip: 'xX' }); b.box(2 * W - 0.06, 0.05, zf - zb, { x: 0, y: 0.95, z: (zf + zb) / 2, skip: 'xXzZ' });
  b.grid(C ? 2 : 6, C ? 1 : 3, (u, v) => { const x = (u - 0.5) * 2; return [x * (W + 0.02), 2.49 + 0.09 * (1 - x ** 4) - (v < 0.05 ? 0.03 : 0), mix(zf + 0.16, zb - 0.06, v)]; }, { two: true });
  b.use(MAT.paint, '#ffffff', art('truckbrow')); b.at(0, 2.45, zf + 0.10, () => b.quad([-W - 0.02, -0.15, 0], [W + 0.02, -0.15, 0], [W + 0.02, 0.16, -0.05], [-W - 0.02, 0.16, -0.05], { two: true }), 0, -0.1);
  if (C) { b.use(MAT.glass, '#3c4749'); b.quad([-W, 1.6, zf], [W, 1.6, zf], [W, 2.32, zf - 0.08], [-W, 2.32, zf - 0.08]); } else {
    b.use(MAT.glass, '#9aa5a4', { code: CODE.pane }); for (const d of [1, -1]) b.quad([d > 0 ? 0.03 : -W + 0.06, 1.58, zf - 0.01], [d > 0 ? W - 0.06 : -0.03, 1.58, zf - 0.01], [d > 0 ? W - 0.06 : -0.03, 2.30, zf - 0.09], [d > 0 ? 0.03 : -W + 0.06, 2.30, zf - 0.09], { two: true });
    b.use(MAT.paint, '#ffffff', PAINT); b.at(0, 1.95, zf - 0.045, () => b.box(0.07, 0.76, 0.06), 0, -0.12); b.use(MAT.vinyl, '#4a2a22'); b.box(1.9, 0.16, 0.48, { x: 0, y: 1.30, z: zb + 0.36, bevel: bev(0.03) }); b.box(1.9, 0.55, 0.12, { x: 0, y: 1.68, z: zb + 0.10, bevel: bev(0.03) });
    b.at(-0.52, 1.62, zf - 0.32, () => { b.use(MAT.dark, '#1b1a18'); b.pipe(Array.from({ length: 13 }, (_, i) => [Math.cos(i / 12 * Math.PI * 2) * 0.24, 0, Math.sin(i / 12 * Math.PI * 2) * 0.24]), 0.016, 5); b.bar([0, 0, 0], [0, -0.3, 0], 0.03, 5); b.bar([-0.23, 0, 0], [0.23, 0, 0], 0.012, 4); }, 0, 0.6);
  }
  // Timber body: painted panels between posts, open top, tailgate.
  const f = 1.08, z0 = -3.62, z1 = 0.26, H = 1.16, X = 1.17, zc = (z0 + z1) / 2, L = z1 - z0;
  b.use(MAT.wood, '#9d8d74', { cell: 'planks' }); b.quad([-X, f, z1], [X, f, z1], [X, f, z0], [-X, f, z0]); b.use(MAT.wood, '#3d3024'); b.quad([X, f - 0.10, z1], [-X, f - 0.10, z1], [-X, f - 0.10, z0], [X, f - 0.10, z0]);
  b.use(MAT.oldpaint, '#ffffff', TRIM); b.both(() => b.quad([X, f - 0.11, z1], [X, f - 0.11, z0], [X, f + 0.02, z0], [X, f + 0.02, z1]));
  b.use(MAT.paint, '#ffffff', { ...art('trucksideA'), dust: 0.9 }); b.both(() => { b.quad([X + 0.012, f + 0.02, z1], [X + 0.012, f + 0.02, z0], [X + 0.012, f + H, z0], [X + 0.012, f + H, z1]); });
  b.use(MAT.oldpaint, '#ffffff', { slot: SLOT.paint, cell: 'planks' }); b.both(() => { b.quad([X - 0.05, f, z0], [X - 0.05, f, z1], [X - 0.05, f + H, z1], [X - 0.05, f + H, z0]); b.quad([X + 0.012, f + H, z1], [X + 0.012, f + H, z0], [X - 0.05, f + H, z0], [X - 0.05, f + H, z1]); });
  b.box(2 * X, H, 0.06, { x: 0, y: f + H / 2, z: z1 }); b.box(2 * X, H, 0.06, { x: 0, y: f + H / 2, z: z0 + 0.02 });
  b.use(MAT.paint, '#ffffff', { ...art('tailgate') }); b.quad([X, f - 0.08, z0 - 0.018], [-X, f - 0.08, z0 - 0.018], [-X, f + H, z0 - 0.018], [X, f + H, z0 - 0.018]);
  if (!C) {
    b.use(MAT.oldpaint, '#ffffff', TRIM);
    const P = lod ? 5 : 8; for (let i = 0; i <= P; i++) b.both(() => b.box(0.05, H + 0.16, 0.07, { x: X + 0.03, y: f + H / 2 - 0.02, z: mix(z0 + 0.06, z1 - 0.06, i / P), bevel: bev(0.012) }));
    b.both(() => b.box(0.07, 0.07, L + 0.06, { x: X, y: f + H + 0.02, z: zc })); b.box(2 * X + 0.1, 0.08, 0.08, { x: 0, y: f + H + 0.02, z: z0 }); b.box(2 * X + 0.1, 0.08, 0.08, { x: 0, y: f + H + 0.02, z: z1 });
    b.use(MAT.iron, '#4a4038'); b.box(2.1, 0.16, 0.08, { x: 0, y: 0.62, z: z0 + 0.02, bevel: bev(0.015) }); for (const d of [1, -1]) b.box(0.07, 0.36, 0.07, { x: d * 0.7, y: 0.78, z: z0 + 0.05 });
    b.use(MAT.rubber, '#25221f'); for (const d of [1, -1]) b.quad([d * 0.80 + 0.28, 0.24, -2.42], [d * 0.80 - 0.28, 0.24, -2.42], [d * 0.80 - 0.28, 0.98, -2.36], [d * 0.80 + 0.28, 0.98, -2.36], { two: true });
    b.use(MAT.iron, '#5a5048'); b.at(1.0, 0.72, -0.28, () => b.loft([[0, 0, -0.42], [0, 0, 0.42]], 0.23, 0.23, lod ? 8 : 14, { capA: true, capB: true })); b.box(0.46, 0.34, 0.6, { x: -0.92, y: 0.74, z: -0.30, bevel: bev(0.02) });
    b.use(MAT.paint, '#ffffff', art('plate')); b.quad([0.26, 0.56, z0 - 0.03], [-0.26, 0.56, z0 - 0.03], [-0.26, 0.69, z0 - 0.03], [0.26, 0.69, z0 - 0.03]); b.quad([-0.26, 0.64, 3.356], [0.26, 0.64, 3.356], [0.26, 0.77, 3.356], [-0.26, 0.77, 3.356]);
    if (!lod) { b.use(MAT.cloth, '#2c2822'); for (let i = 0; i < 9; i++) { const x = -0.9 + i * 0.225; b.part(PART.flutter, x, 0.62, 3.32, 0.12, () => b.quad([x - 0.05, 0.40, 3.33], [x + 0.05, 0.40, 3.33], [x + 0.05, 0.62, 3.34], [x - 0.05, 0.62, 3.34], { two: true })); } b.use(MAT.iron, '#b8b3a4'); for (const d of [1, -1]) for (const y of [0.35, 0.8]) b.box(0.1, 0.06, 0.03, { x: d * (X - 0.05), y: f + y, z: z0 - 0.03 }); }
  }
  for (const d of [1, -1]) { lamp(b, d * 0.92, 0.76, z0 - 0.035, 0.065, -1, CODE.tail, '#a91d17', lod); lamp(b, d * 0.74, 0.76, z0 - 0.035, 0.05, -1, d > 0 ? CODE.left : CODE.right, '#d98a2a', lod); }
}
export function truckCrew(b, lod) {
  person(b, lod, { hip: [-0.52, 1.48, 0.80], footL: [-0.40, 1.03, 1.32], footR: [-0.64, 1.03, 1.32], handL: [-0.30, 1.74, 1.34], handR: [-0.74, 1.74, 1.34], lean: 0.08, face: 1, look: 0.3 });
  sit(b, lod, 0.55, 1.38, 0.78, 1.0, { shirt: SLOT.shirt2, skin: SLOT.skin2, face: 0, look: 0.5, handL: [1.06, 1.68, 0.96], headYaw: 0.3 });
}
export function truckLoad(b, lod, kind) {
  const f = 1.08, z0 = -3.56, z1 = 0.18, X = 1.10, zc = (z0 + z1) / 2;
  if (kind === 'sand') { b.use(MAT.rough, '#c9b088', { dust: 0.2 }); const nu = lod === 2 ? 4 : lod ? 8 : 14; b.grid(nu, nu, (u, v) => { const x = (u - 0.5) * 2, z = (v - 0.5) * 2, k = (1 - x * x * 0.8) * (1 - z ** 4 * 0.7); return [x * X, f + 0.86 + 0.52 * k + (lod ? 0 : 0.035 * Math.sin(u * 23 + v * 9) * Math.cos(v * 31 - u * 5)), zc - z * (z1 - z0) / 2]; }, {}); } else if (kind === 'bricks') {
    const top = 1.36; b.use(MAT.rough, '#ffffff', { cell: 'bricks', dust: 0.3 }); const nx = lod === 2 ? 1 : 4, nz = lod === 2 ? 1 : 8;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const h = lod === 2 ? 0 : 0.06 * ((i * 7 + k * 5) % 4), w = 2 * X / nx, d = (z1 - z0) / nz; b.box(w - 0.004, top + h, d - 0.004, { x: -X + (i + 0.5) * w, y: f + (top + h) / 2, z: z0 + (k + 0.5) * d }); }
  } else if (kind === 'bamboo') {
    const N = lod === 2 ? 7 : lod ? 16 : 34; for (let i = 0; i < N; i++) { const r = Math.floor(Math.sqrt(i / N) * 5), a = (i * 2.399) % 6.28, x = Math.cos(a) * (1 - r * 0.02) * ((i * 37 % 100) / 100) * 0.98, y = f + 0.25 + (i / N) * 1.25, j = ((i * 53) % 17) / 17 - 0.5; b.use(MAT.wood, ['#b5a55a', '#9aa052', '#c2ab6a'][i % 3], { cell: 'bamboo', r: 0.6, dust: 0.2 }); b.bar([x, y, 0.15], [x * 0.9 + j * 0.2, y - 0.18 + j * 0.3, -5.2 - j * 0.9], lod === 2 ? 0.12 : 0.055, lod ? 4 : 6, lod === 2 ? 0.1 : 0.032, true); }
    b.use(MAT.cloth, '#c22a24'); b.part(PART.flutter, 0, 2.1, -5.4, 0.3, () => b.quad([0.14, 1.66, -5.44], [-0.14, 1.66, -5.44], [-0.14, 2.06, -5.4], [0.14, 2.06, -5.4], { two: true }));
  } else {
    // Bales of jute built up well over the sides, two men riding on top.
    const R = lod === 2 ? [[1, 2]] : [[4, 5], [4, 5], [3, 4]]; b.use(MAT.cloth, '#dcc99d', { cell: 'jute' });
    if (lod === 2) { b.box(2 * X + 0.2, 1.9, z1 - z0, { x: 0, y: f + 1.0, z: zc }); return; }
    R.forEach(([nx, nz], r) => { for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const w = (2 * X + r * 0.12) / 4, d = (z1 - z0) / 5; b.at((i - (nx - 1) / 2) * w, f + 0.36 + r * 0.66, zc + (k - (nz - 1) / 2) * d, () => b.loft([[0, 0, -d * 0.48], [0, 0, -d * 0.36], [0, 0, 0], [0, 0, d * 0.36], [0, 0, d * 0.48]], [w * 0.36, w * 0.49, w * 0.5, w * 0.49, w * 0.36], [0.26, 0.33, 0.34, 0.33, 0.26], lod ? 6 : 9, { capA: true, capB: true, sq: 0.7, tile: lod ? 1 : 3 }), ((i * 7 + k * 3 + r) % 5 - 2) * 0.03); } });
    b.use(MAT.cloth, '#8a7348'); for (const z of [-0.9, -2.5]) b.pipe([[-X - 0.07, f + 0.9, z], [-X - 0.05, f + 1.28, z], [-0.98, f + 1.52, z], [-0.86, f + 1.98, z], [0, f + 2.05, z], [0.86, f + 1.98, z], [0.98, f + 1.52, z], [X + 0.05, f + 1.28, z], [X + 0.07, f + 0.9, z]], 0.018, 4);
    sit(b, lod, 0.35, f + 2.02, -0.55, f + 1.72, { reach: 0.5, shirt: SLOT.shirt3, skin: SLOT.skin3, hat: 'gamcha', face: 1 }); sit(b, lod, -0.4, f + 2.02, -0.75, f + 1.72, { reach: 0.5, shirt: SLOT.shirt2, skin: SLOT.skin2, face: 0, headYaw: -0.5 });
  }
}

// ------------------------------------------------------------------ local bus
export function bus(b, lod) {
  const C = lod === 2, n = lod ? 5 : 8, W = 1.19, zf = 4.55, zb = -4.6, y0 = 0.62, belt = 1.62, top = 2.52, roof = 2.92, bev = (v) => (lod ? 0 : v), wh = [[2.75, 0.49, 0.62], [-2.15, 0.49, 0.62]];
  for (const d of [1, -1]) { b.wheel(d * 1.0, 0.49, 2.75, 0.49, 0.27, 'truck', lod, true); b.wheel(d * 0.90, 0.49, -2.15, 0.49, 0.48, 'truck', lod); }
  b.use(MAT.dark, '#1b1916'); b.box(2.0, 0.08, 8.6, { x: 0, y: 0.74, z: -0.1 });
  const door = [3.52, 4.36]; // on the left, just behind the front corner
  const wob = lod ? () => 0 : (z, y) => 0.008 * Math.sin(z * 5.3 + y * 3) * Math.sin(z * 2.1 + 1) + 0.006 * Math.sin(z * 11 + y * 9); // panel beaten many times
  for (const d of [1, -1]) {
    const st = C ? [zb, zf] : stations(zb, zf, wh, lod, lod ? 6 : 14).concat(d > 0 ? door : []).sort((p, q) => p - q);
    for (let i = 0; i < st.length - 1; i++) {
      const a = st[i], c = st[i + 1]; if (d > 0 && !C && a >= door[0] - 1e-3 && c <= door[1] + 1e-3) continue;
      const uv = (z) => (d > 0 ? (zf - z) / (zf - zb) : (z - zb) / (zf - zb)), rows = C ? 1 : 2;
      for (let r = 0; r < rows; r++) { // lower side: paint with the company's name over it
        const P = (z, k) => { const lo = C ? y0 : arch(wh, y0, z), y = mix(lo, belt, k); return [d * (W + wob(z, y)), y, z]; };
        const k0 = r / rows, k1 = (r + 1) / rows, A = P(a, k0), B = P(c, k0), Cc = P(c, k1), D = P(a, k1); b.use(MAT.oldpaint, '#ffffff', { slot: SLOT.paint, ...art('busside', CODE.decal), r: 0.45 });
        const k = b.n, V = (p, z) => b.vert(p[0], p[1], p[2], d, 0, 0, uv(z), clamp((p[1] - y0) / (belt - y0)));
        V(A, a); V(B, c); V(Cc, c); V(D, a); if (d < 0) { b.tri(k, k + 1, k + 2); b.tri(k, k + 2, k + 3); } else { b.tri(k, k + 2, k + 1); b.tri(k, k + 3, k + 2); }
      }
    }
    b.use(MAT.oldpaint, '#ffffff', { slot: SLOT.trim, r: 0.5 });
    const hdr = [[W, top], [W - 0.02, 2.72], [W - 0.14, 2.86], [W - 0.40, roof]]; b.grid(C ? 1 : lod ? 6 : 16, 3, (u, v) => { const [x, y] = hdr[Math.round(v * 3)], z = d > 0 ? mix(zf - 0.02, zb, u) : mix(zb, zf - 0.02, u); return [d * (x + (v < 0.5 ? wob(z, y) : 0)), y, z]; }, { two: !lod });
    if (C) { b.use(MAT.glass, '#39423f'); b.quad([d * W, belt, d > 0 ? zf : zb], [d * W, belt, d > 0 ? zb : zf], [d * W, top, d > 0 ? zb : zf], [d * W, top, d > 0 ? zf : zb]); } else {
      const np = 9, ze = d > 0 ? door[0] : zf - 0.55; // window posts, sliding panes half open
      for (let i = 0; i <= np; i++) { b.use(MAT.oldpaint, '#ffffff', { slot: SLOT.trim }); const z = mix(zb + 0.1, ze - 0.05, i / np); b.box(0.05, top - belt + 0.04, 0.085, { x: d * (W - 0.015), y: (top + belt) / 2, z }); if (i < np) { const g = (ze - zb - 0.15) / np, half = (i * 7 + (d > 0 ? 3 : 0)) % 3; if (half < 2) { b.use(MAT.glass, '#93a09c', { code: CODE.pane }); const s = d > 0 ? [z + g * 0.55, z + 0.04] : [z + 0.04, z + g * 0.55]; b.quad([d * (W - 0.02), belt + 0.02, s[0]], [d * (W - 0.02), belt + 0.02, s[1]], [d * (W - 0.02), top, s[1]], [d * (W - 0.02), top, s[0]], { two: true }); } if (!lod) { b.use(MAT.steel, '#a19f97'); b.bar([d * (W - 0.01), belt + 0.2, z], [d * (W - 0.01), belt + 0.2, z + g], 0.008, 4); } } }
      b.use(MAT.steel, '#8d8b84'); b.box(0.03, 0.06, zf - zb - 0.1, { x: d * (W + 0.012), y: belt - 0.01, z: d > 0 ? (zb + door[0]) / 2 : (zf + zb) / 2, sz: 1 }); if (!lod) b.box(0.035, 0.05, 2.9, { x: d * (W + 0.014), y: 0.98, z: 0.3 });
      if (d < 0) { b.use(MAT.glass, '#93a09c', { code: CODE.pane }); b.quad([-W + 0.02, belt, zf - 0.5], [-W + 0.02, belt, zf - 0.02], [-W + 0.02, top, zf - 0.1], [-W + 0.02, top, zf - 0.5], { two: true }); }
    }
  }
  // Roof, floor, front and back.
  b.use(MAT.oldpaint, '#ffffff', { slot: SLOT.trim, r: 0.6 }); b.grid(C ? 1 : 5, C ? 1 : 6, (u, v) => { const x = (u - 0.5) * 2; return [x * (W - 0.40), roof + 0.045 * (1 - x * x), mix(zf - 0.03, zb, v)]; }, {});
  if (!C) { b.use(MAT.oldpaint, '#b9b5a6'); b.quad([W - 0.1, top + 0.26, zf - 0.15], [-W + 0.1, top + 0.26, zf - 0.15], [-W + 0.1, top + 0.26, zb + 0.04], [W - 0.1, top + 0.26, zb + 0.04]); b.use(MAT.dark, '#12110f'); for (const [z, y, r] of wh) b.both(() => b.grid(6, 1, (u, v) => { const a = mix(1.6, -1.6, u); return [mix(W - 0.01, W - 0.55, v), y + Math.cos(a) * r, z + Math.sin(a) * r]; }, { two: true })); }
  b.use(MAT.wood, '#6a5a48'); b.quad([-W, 0.80, zf - 0.1], [W, 0.80, zf - 0.1], [W, 0.80, zb], [-W, 0.80, zb]);
  const face = (u, v, y) => { const x = (u - 0.5) * 2; return [x * W, y, zf + 0.16 * (1 - Math.abs(x) ** 3) - 0.10 * clamp((y - belt) / 1.3)]; };
  b.use(MAT.oldpaint, '#ffffff', { slot: SLOT.paint, r: 0.42 }); b.grid(C ? 3 : lod ? 6 : 12, C ? 1 : 3, (u, v) => face(u, v, mix(y0 - 0.02, 1.48, v)), {}); b.use(MAT.oldpaint, '#ffffff', TRIM); b.grid(C ? 3 : 8, 2, (u, v) => { const p = face(u, v, mix(2.48, roof - 0.02, v)); const x = Math.abs((u - 0.5) * 2); p[1] -= 0.18 * x ** 6 * v; p[2] -= 0.12 * v * v; return p; }, {});
  b.use(MAT.glass, C ? '#3c4644' : '#95a19e', C ? {} : { code: CODE.pane }); b.grid(C ? 3 : 8, 1, (u, v) => face(u, v, mix(1.48, 2.48, v)), { two: !C });
  b.use(MAT.paint, '#ffffff', art('names')); b.grid(4, 1, (u, v) => { const p = face(0.2 + u * 0.6, v, mix(2.53, 2.74, v)); p[2] += 0.012 - 0.04 * v * v; return p; }, {});
  if (!C) { b.use(MAT.oldpaint, '#ffffff', TRIM); for (const x of [-W + 0.03, 0, W - 0.03]) { const p = face(x / W / 2 + 0.5, 0, 1.48), t = face(x / W / 2 + 0.5, 0, 2.5); b.bar(p, t, 0.035, n); } b.use(MAT.chrome, '#8f8e87', { cell: 'grille', r: 0.4 }); b.grid(4, 1, (u, v) => { const p = face(0.28 + u * 0.44, v, mix(0.86, 1.22, v)); p[2] += 0.012; return p; }, {}); b.use(MAT.paint, '#ffffff', { cell: 'sticker' }); for (const x of [0.12, 0.8]) b.grid(1, 1, (u, v) => { const p = face(x + u * 0.08, v, mix(1.28, 1.46, v)); p[2] += 0.012; return p; }, {}); }
  for (const d of [1, -1]) { const z = face(d * 0.33 + 0.5, 0, 1.02)[2]; lamp(b, d * 0.80, 1.04, z + 0.02, 0.115, 1, CODE.head, '#efede2', lod); lamp(b, d * 1.02, 1.04, z - 0.055, 0.06, 1, d > 0 ? CODE.left : CODE.right, '#d98a2a', lod); lampBox(b, d * 0.98, 1.10, zb - 0.02, 0.16, 0.16, CODE.tail, '#a91d17'); lampBox(b, d * 0.98, 1.28, zb - 0.02, 0.16, 0.10, d > 0 ? CODE.left : CODE.right, '#d98a2a'); }
  b.use(MAT.iron, '#6f6a60'); b.box(2.42, 0.22, 0.10, { x: 0, y: 0.60, z: zf + 0.20, bevel: bev(0.03) }); b.box(2.36, 0.20, 0.09, { x: 0, y: 0.62, z: zb - 0.08, bevel: bev(0.03) });
  b.use(MAT.oldpaint, '#ffffff', { slot: SLOT.paint, r: 0.42 }); b.quad([W, y0, zb], [-W, y0, zb], [-W, belt + 0.12, zb], [W, belt + 0.12, zb], { two: true }); b.use(MAT.oldpaint, '#ffffff', TRIM); b.quad([W, top, zb], [-W, top, zb], [-W + 0.40, roof, zb], [W - 0.40, roof, zb], { two: true });
  if (!C) { for (const d of [1, -1]) b.box(0.30, top - belt - 0.08, 0.04, { x: d * (W - 0.15), y: (top + belt) / 2 + 0.04, z: zb + 0.01 }); }
  b.use(MAT.glass, C ? '#39423f' : '#95a19e', C ? {} : { code: CODE.pane }); b.quad([W - 0.3, belt + 0.12, zb], [-W + 0.3, belt + 0.12, zb], [-W + 0.3, top, zb], [W - 0.3, top, zb], { two: !C });
  b.use(MAT.paint, '#ffffff', art('tailgate')); b.quad([0.72, 0.92, zb - 0.012], [-0.72, 0.92, zb - 0.012], [-0.72, 1.66, zb - 0.012], [0.72, 1.66, zb - 0.012]); b.use(MAT.paint, '#ffffff', art('plate')); b.quad([0.26, 0.74, zb - 0.014], [-0.26, 0.74, zb - 0.014], [-0.26, 0.88, zb - 0.014], [0.26, 0.88, zb - 0.014]);
  if (C) return;
  // Roof rack, ladder, mirrors, seats, driver's wheel, steps.
  b.use(MAT.steel, '#8a877e'); const rx = 0.86, rz0 = zb + 0.3, rz1 = 2.7;
  for (const y of lod ? [3.24] : [3.12, 3.24]) b.pipe([[rx, y, rz1], [rx, y, rz0], [-rx, y, rz0], [-rx, y, rz1], [rx, y, rz1]], 0.016, 5); for (let i = 0; i <= (lod ? 3 : 7); i++) for (const d of [1, -1]) { const z = mix(rz0, rz1, i / (lod ? 3 : 7)); b.bar([d * rx, roof - 0.02, z], [d * rx, 3.24, z], 0.014, 5); }
  for (const x of [0.32, 0.68]) b.pipe([[x, 0.9, zb - 0.10], [x, 2.8, zb - 0.10], [x, 3.2, zb + 0.1], [x, 3.24, rz0]], 0.014, 5); for (let i = 0; i < 7; i++) b.bar([0.32, 1.0 + i * 0.28, zb - 0.10], [0.68, 1.0 + i * 0.28, zb - 0.10], 0.011, 4);
  b.use(MAT.vinyl, '#5d6f8a'); const ns = lod ? 5 : 9; for (let i = 0; i < ns; i++) for (const d of [1, -1]) { const z = mix(zb + 0.55, 2.5, i / (ns - 1)); b.box(0.84, 0.10, 0.40, { x: d * 0.70, y: 1.22, z }); b.box(0.84, 0.62, 0.07, { x: d * 0.70, y: 1.58, z: z - 0.22, bevel: bev(0.02) }); }
  for (const d of [1, -1]) { b.use(MAT.iron, '#2c2c2a'); b.pipe([[d * W, 2.35, zf - 0.1], [d * (W + 0.26), 2.30, zf + 0.18], [d * (W + 0.26), 2.05, zf + 0.20]], 0.012, 5); b.use(MAT.chrome, '#8a9294'); b.box(0.17, 0.30, 0.02, { x: d * (W + 0.26), y: 2.02, z: zf + 0.18, bevel: bev(0.01) }); }
  b.use(MAT.iron, '#4d4a44'); b.box(0.36, 0.05, door[1] - door[0] - 0.06, { x: W - 0.17, y: 0.44, z: (door[0] + door[1]) / 2 }); b.use(MAT.steel, '#b9b7ad'); for (const z of [door[0] + 0.03, door[1] - 0.03]) b.bar([W - 0.02, 0.8, z], [W - 0.02, 2.45, z], 0.016, 5); b.use(MAT.oldpaint, '#ffffff', TRIM); b.box(0.05, 0.10, door[1] - door[0], { x: W - 0.02, y: 2.50, z: (door[0] + door[1]) / 2 }); b.box(0.06, 1.9, 0.09, { x: W - 0.02, y: 1.55, z: door[0] }); b.box(0.06, 1.9, 0.09, { x: W - 0.02, y: 1.55, z: door[1] + 0.02 });
  if (!lod) { b.use(MAT.iron, '#554c40'); b.at(-0.55, 0.62, 0.6, () => b.box(0.5, 0.3, 0.9, { bevel: 0.02 })); b.use(MAT.cloth, '#d9d2bd'); }
}
export function busPeople(b, lod, kind) {
  // Driver on the right, passengers at the windows, the helper hanging from the door.
  const W = 1.19, z = (i) => -4.05 + i * 0.82, S = [SLOT.shirt, SLOT.shirt2, SLOT.shirt3], K = [SLOT.skin, SLOT.skin2, SLOT.skin3];
  person(b, lod, { hip: [-0.62, 1.28, 3.55], footL: [-0.50, 0.87, 4.05], footR: [-0.76, 0.87, 4.05], handL: [-0.40, 1.60, 4.10], handR: [-0.86, 1.60, 4.10], lean: 0.12, face: 1, look: 0.25, bottom: 'pants' });
  if (lod < 2) { b.use(MAT.dark, '#1b1a18'); b.at(-0.63, 1.52, 4.13, () => b.pipe(Array.from({ length: 11 }, (_, i) => [Math.cos(i / 10 * Math.PI * 2) * 0.24, 0, Math.sin(i / 10 * Math.PI * 2) * 0.24]), 0.015, 5), 0, 0.5); b.use(MAT.vinyl, '#3b3027'); b.box(0.6, 0.12, 0.45, { x: -0.62, y: 1.14, z: 3.5 }); }
  const heads = lod === 2 ? 4 : lod ? 8 : 12; // inside, only head and shoulders can be seen
  for (let i = 0; i < heads; i++) { const d = i % 2 ? 1 : -1, r = (i * 5) % 8, k = (i * 7 + kind) % 3, x = d * (0.86 - (i % 3) * 0.04), lady = (i + kind) % 4 === 1; b.at(x, 1.27, z(r) + 0.05, () => { if (lod < 2) person(b, lod + 1, { bust: true, hip: [0, 0.05, 0], footL: [0.1, -0.36, 0.42], footR: [-0.1, -0.36, 0.42], handL: [0.15, 0.2, 0.28], handR: [-0.15, 0.2, 0.28], shirt: S[k], skin: K[(k + i) % 3], bottom: 'pants', face: k, look: 0.6, headYaw: d * 0.5, ...(lady ? LADY : {}), bottom: 'pants' }); else { b.use(MAT.cloth, '#ffffff', { slot: S[k] }); b.loft([[0, 0.1, 0], [0, 0.45, 0], [0, 0.58, 0]], [0.18, 0.18, 0.06], [0.12, 0.11, 0.06], 4, { L: [1, 0, 0] }); b.use(MAT.hair, '#15110d'); b.ball(0, 0.74, 0, 0.08, 0.12, 0.1, 5, 4); } }); }
  person(b, lod, { hip: [W + 0.06, 1.36, 3.92], footL: [W - 0.10, 0.54, 4.02], footR: [W - 0.12, 0.54, 3.82], handL: [W + 0.36, 1.60, 4.22], handR: [W - 0.02, 1.98, 3.56], yaw: 0.25, side: 0.25, lean: 0.05, bottom: 'pants', shirt: SLOT.shirt2, skin: SLOT.skin3, sleeve: 'long', gamchaNeck: true, face: 0, look: 0.5, headYaw: 0.4 });
  if (kind) person(b, lod, { hip: [W - 0.10, 1.40, 3.74], footL: [W - 0.18, 0.86, 3.86], footR: [W - 0.30, 0.86, 3.62], handL: [W - 0.0, 2.05, 4.30], handR: [W - 0.3, 1.5, 3.9], yaw: 0.9, lean: 0.02, bottom: 'lungi', shirt: SLOT.shirt3, skin: SLOT.skin2, face: 1, look: 0.4 });
}
export function busRoof(b, lod) {
  // Roof luggage and riders: sacks, a trunk, baskets, a bicycle would be too much.
  const y = 2.97; b.use(MAT.cloth, '#4c6a86', { cell: 'tarp' }); b.box(1.3, 0.42, 1.5, { x: -0.1, y: y + 0.22, z: -2.6, bevel: lod ? 0 : 0.10 }); b.use(MAT.steel, '#7f8b90'); b.box(0.9, 0.36, 0.5, { x: 0.2, y: y + 0.19, z: 1.5, bevel: 0.02 });
  if (lod < 2) { b.use(MAT.wood, '#b99a62', { cell: 'cane' }); for (const [x, z] of [[-0.45, 1.3], [-0.4, 0.75]]) b.loft([[x, y, z], [x, y + 0.2, z], [x, y + 0.36, z]], [0.20, 0.27, 0.29], undefined, lod ? 7 : 12, { L: [1, 0, 0], capB: true }); b.use(MAT.cloth, '#efeadf', { cell: 'sack' }); b.ball(0.4, y + 0.16, 0.6, 0.26, 0.17, 0.42, 8, 5); b.ball(-0.35, y + 0.16, -1.5, 0.42, 0.17, 0.26, 8, 5); }
  sit(b, lod, 0.62, y + 0.02, 0.1, y - 0.1, { yaw: 0.9, reach: 0.45, shirt: SLOT.shirt2, skin: SLOT.skin2, face: 0, look: 0.5 }); sit(b, lod, -0.2, y + 0.02, -0.1, y - 0.1, { yaw: -0.5, reach: 0.45, shirt: SLOT.shirt3, skin: SLOT.skin3, hat: 'cap', face: 2, look: 0.5 }); sit(b, lod, 0.25, y + 0.02, -0.75, y - 0.1, { yaw: 0.2, reach: 0.45, shirt: SLOT.shirt, skin: SLOT.skin2, hat: 'gamcha', face: 1, look: 0.5 });
}

// ------------------------------------------------------------------ cars: one builder, three bodies
const CAR = {
  car: { zf: 2.17, zb: -2.17, wz: [1.36, -1.22], r: 0.305, w: 0.19, W: 0.845, y0: 0.24, belt: [[-2.17, 0.86], [-1.6, 0.94], [0.7, 0.92], [2.17, 0.66]], roofY: 1.44, roof: [[-1.72, 0.94], [-1.0, 1.39], [-0.3, 1.445], [0.25, 1.40], [1.02, 0.935]], tum: 0.17, doors: [0.62, -0.32, -1.12], hoodZ: 1.02 },
  microbus: { zf: 2.32, zb: -2.36, wz: [1.62, -1.32], r: 0.325, w: 0.20, W: 0.845, y0: 0.27, belt: [[-2.36, 1.10], [1.7, 1.09], [2.12, 1.05], [2.32, 0.96]], roofY: 1.96, roof: [[-2.33, 1.10], [-2.24, 1.86], [-1.7, 1.95], [1.0, 1.96], [1.52, 1.88], [2.14, 1.05]], tum: 0.10, doors: [1.42, 0.45, -0.85], hoodZ: 2.17 },
  pickup: { zf: 2.32, zb: -2.36, wz: [1.52, -1.38], r: 0.345, w: 0.22, W: 0.85, y0: 0.36, belt: [[-2.36, 1.02], [0.9, 1.02], [2.32, 0.84]], roofY: 1.74, roof: [[-0.42, 1.02], [-0.30, 1.68], [0.1, 1.735], [0.45, 1.70], [1.10, 1.02]], tum: 0.13, doors: [0.98, 0.02], hoodZ: 1.10, bed: -0.48 },
};
function carBody(b, lod, k) {
  const S = CAR[k], C = lod === 2, W = S.W, wh = S.wz.map((z) => [z, S.r, S.r + 0.055]), bev = (v) => (lod ? 0 : v), belt = (z) => curve(S.belt, z), rnd = (z) => 0.10 * clamp((Math.abs(z) - (S.zf - 0.42)) / 0.42) ** 2 * (k === 'car' ? 1.3 : 1); // plan view pinches in at the ends
  for (const d of [1, -1]) { b.wheel(d * (W - S.w * 0.55), S.r, S.wz[0], S.r, S.w, 'car', lod, true); b.wheel(d * (W - S.w * 0.55), S.r, S.wz[1], S.r, S.w, 'car', lod); }
  const PT = { slot: SLOT.paint, r: 0.24, dust: 0.75 }, prof = [[-0.03, 0], [0.0, 0.10], [0.035, 0.42], [0.042, 0.60], [0.018, 0.86], [-0.028, 1]]; // side section from sill to belt
  const bx = (t) => { for (let i = 1; i < prof.length; i++) if (t <= prof[i][1] + 1e-6) return mix(prof[i - 1][0], prof[i][0], (t - prof[i - 1][1]) / (prof[i][1] - prof[i - 1][1])); return prof[prof.length - 1][0]; };
  const zs = C ? [S.zb, S.wz[1], S.wz[0], S.zf] : stations(S.zb, S.zf, wh, lod, lod ? 8 : 18), rows = C ? 1 : prof.length - 1;
  b.use(MAT.paint, '#ffffff', PT);
  for (const d of [1, -1]) b.grid(zs.length - 1, rows, (u, v) => { const z = zs[Math.round((d > 0 ? 1 - u : u) * (zs.length - 1))], lo = C ? S.y0 : arch(wh, S.y0, z), t = belt(z), [px, by] = C ? [v ? -0.028 : 0, v] : prof[Math.round(v * rows)], yf = mix(S.y0, t, by), y = Math.max(yf, mix(lo, t, by * 0.6 + (by === 1 ? 0.4 : 0))); return [d * (W + px - rnd(z)), by === 1 ? t : y, z]; }, { two: !lod });
  if (!C) { b.use(MAT.dark, '#12110f'); for (const [z, y, r] of wh) b.both(() => b.grid(6, 1, (u, v) => { const a = mix(1.6, -1.6, u); return [mix(W - 0.02, W - 0.34, v), y + Math.cos(a) * r * 0.995, z + Math.sin(a) * r * 0.995]; }, { two: true })); b.box(2 * W - 0.3, 0.05, S.zf - S.zb - 0.3, { x: 0, y: S.y0 + 0.02, z: 0 }); }
  // Bonnet and boot (or roof) as one skin lofted along z between belt and glass.
  const top = (z0, z1, m, rise) => b.grid(C ? 2 : lod ? 5 : 9, m, (u, v) => { const x = (u - 0.5) * 2, z = mix(z0, z1, v); return [x * (W - 0.028 - rnd(z)), belt(z) + rise * (1 - x ** 4) * Math.min(1, (S.zf - Math.abs(z)) * 3 + 0.25), z]; }, {});
  b.use(MAT.paint, '#ffffff', PT); top(S.zf - 0.02, S.hoodZ - 0.05, C ? 1 : 4, 0.035); if (k === 'car') top(-1.62, S.zb + 0.02, C ? 1 : 3, 0.03);
  // Nose and tail, curved in plan, sharing the corner line with the sides. k runs -1..1 across, t 0..1 from sill to belt.
  const van = k === 'microbus', bulge = van ? [[0, 0.02], [0.12, 0.08], [0.34, 0.09], [0.45, 0.05], [0.8, 0.03], [1, -0.04]] : [[0, 0.0], [0.12, 0.08], [0.42, 0.085], [0.5, 0.05], [0.82, 0.03], [1, -0.03]];
  const endAt = (d, q, t, off = 0) => { const z = d > 0 ? S.zf : S.zb, y1 = belt(z), e = 1 - Math.abs(q) ** 5; return [q * (W + (C ? -0.02 : bx(t)) - rnd(z)), mix(S.y0, y1, t), z + d * ((0.085 * (1 - Math.abs(q) ** 2.6) + curve(bulge, t)) * e + off)]; };
  const tz = (d, y) => clamp((y - S.y0) / (belt(d > 0 ? S.zf : S.zb) - S.y0)); // height to t
  for (const d of [1, -1]) b.grid(C ? 3 : lod ? 8 : 14, rows, (u, v) => endAt(d, (u - 0.5) * 2 * d, C ? v : prof[Math.round(v * rows)][1]), {});
  if (!C) { b.use(MAT.dark, '#26282a', { r: 0.6, dust: 0.9 }); for (const d of [1, -1]) b.grid(lod ? 6 : 12, 2, (u, v) => endAt(d, (u - 0.5) * 1.96 * d, 0.02 + v * 0.13, 0.012), {}); } // black lower bumper
  // Greenhouse: roof line profile with the glass set into it.
  const R = S.roof, xr = (y) => W - 0.03 - S.tum * ((y - 1.0) / (S.roofY - 1.0)) * (y > 1 ? 1 : 0), nR = R.length;
  const cross = C ? 2 : lod ? 5 : 9;
  for (let i = 0; i < nR - 1; i++) { // from back to front: back glass, roof panels, windscreen
    const glass = (i === nR - 2) || (i === 0 && k !== 'pickup'), A = R[i], B = R[i + 1];
    if (glass) b.use(MAT.glass, C ? '#2b3335' : i ? '#5d696b' : '#2f3638', C ? {} : { code: CODE.pane }); else b.use(MAT.paint, '#ffffff', PT);
    b.grid(cross, C || glass ? 1 : 2, (u, v) => { const x = (u - 0.5) * 2, y = mix(B[1], A[1], v), z = mix(B[0], A[0], v), bow = 1 - x ** 4; return [x * xr(y), y + (glass ? 0 : 0.028 * bow), z + (glass ? (i ? 1 : -1) * 0.07 * bow : 0)]; }, { two: glass && !C });
    if (!C && !glass) { b.use(MAT.cloth, '#8d8778'); b.grid(3, 1, (u, v) => { const x = (u - 0.5) * 2, y = mix(B[1], A[1], v) - 0.02, z = mix(B[0], A[0], v); return [x * (xr(y) - 0.02), y, z]; }, { flip: true }); }
  }
  if (C) { b.use(MAT.glass, '#2b3335'); for (const d of [1, -1]) { const P = R.map(([z, y]) => [z, y]); for (let i = 0; i < nR - 1; i++) { const [z, y] = P[i], [z2, y2] = P[i + 1], q = [[d * xr(1), belt(z), z], [d * xr(1), belt(z2), z2], [d * xr(y2), y2, z2], [d * xr(y), y, z]]; d > 0 ? b.quad(q[1], q[0], q[3], q[2]) : b.quad(q[0], q[1], q[2], q[3]); } } } else {
    // Side frames: pillars round openings, dark glass a little inside.
    const roofAt = (z) => curve(R, z), pill = S.doors, fr = R[nR - 1][0], bk = R[0][0];
    for (const d of [1, -1]) {
      const P = (z, y) => [d * xr(y), y, z];
      b.use(MAT.glass, '#333b3d', { code: CODE.pane }); const N = lod ? 5 : 9; b.grid(N, 1, (u, v) => { const z = mix(fr - 0.12, bk + 0.10, d > 0 ? u : 1 - u), y = v ? Math.max(belt(z), roofAt(z) - 0.03) : belt(z) - 0.005; const p = P(z, y); p[0] -= d * 0.012; return p; }, { two: true });
      b.use(MAT.paint, '#ffffff', PT); const rail = [[fr, belt(fr)], ...R.slice(1, nR - 1).reverse(), [bk, belt(bk)]].map(([z, y]) => P(z, y)); b.pipe(rail, 0.034, lod ? 4 : 6); b.use(MAT.dark, '#17181a'); for (const z of pill) { const y = roofAt(z); b.bar(P(z, belt(z) - 0.02), P(z - 0.05, y - 0.02), 0.032, 5); }
      b.use(MAT.dark, '#1c1d1e'); b.pipe(Array.from({ length: 6 }, (_, i) => { const z = mix(fr, bk, i / 5); return [d * (W - 0.02), belt(z) + 0.004, z]; }), 0.012, 4);
      if (!lod) { for (const z of [...pill, k === 'pickup' ? -0.40 : pill[pill.length - 1]]) { b.use(MAT.dark, '#141414'); b.pipe([[d * (W + 0.0195), belt(z) - 0.03, z], [d * (W + 0.0435), S.y0 + 0.42, z], [d * (W + 0.0375), S.y0 + 0.28, z], [d * (W + 0.002), S.y0 + 0.08, z]], 0.0035, 3); } b.use(MAT.dark, '#1a1a1b'); for (const z of pill.slice(1)) b.box(0.02, 0.028, 0.15, { x: d * (W + 0.034), y: belt(z) - 0.13, z: z + 0.16, bevel: 0.006 }); b.use(MAT.paint, '#ffffff', PT); b.at(d * (W + 0.10), belt(fr) + 0.06, fr - 0.30, () => b.box(0.17, 0.13, 0.08, { bevel: 0.03 })); b.use(MAT.chrome, '#7f888b'); b.box(0.14, 0.10, 0.01, { x: d * (W + 0.10), y: belt(fr) + 0.06, z: fr - 0.345 }); }
    }
    // Inside: seats, dash and steering wheel.
    b.use(MAT.vinyl, k === 'car' ? '#7d735f' : '#565a5e'); const sy = k === 'microbus' ? 0.86 : k === 'pickup' ? 0.78 : 0.50, zs2 = k === 'car' ? [0.02, -0.85] : k === 'microbus' ? [1.08, 0.12, -0.68, -1.48] : [0.22]; for (const z of zs2) { b.box(1.3, 0.16, 0.46, { x: 0, y: sy - 0.08, z, bevel: bev(0.04) }); b.box(1.3, 0.56, 0.12, { x: 0, y: sy + 0.27, z: z - 0.27, bevel: bev(0.04) }); }
    b.use(MAT.dark, '#1e1f20'); b.box(2 * W - 0.24, 0.16, 0.28, { x: 0, y: belt(fr) - 0.09, z: fr - 0.24, bevel: bev(0.04) }); b.at(-0.36, belt(fr) - 0.02, zs2[0] + 0.46, () => b.pipe(Array.from({ length: 11 }, (_, i) => [Math.cos(i / 10 * Math.PI * 2) * 0.185, Math.sin(i / 10 * Math.PI * 2) * 0.185, 0]), 0.013, 4), 0, -0.5);
  }
  // Face: grille, lamps, plates.
  const patch = (d, k0, k1, y0, y1, off, n = 4) => b.grid(C ? 1 : n, C ? 1 : 2, (u, v) => endAt(d, mix(k0, k1, d > 0 ? u : 1 - u), tz(d, mix(y0, y1, v)), off), {});
  const fy = van ? 0.80 : k === 'car' ? 0.565 : 0.735, ly = fy + (van ? 0.02 : 0.0);
  b.use(MAT.dark, '#1b1d1e', { cell: C ? 'white' : 'grille', r: 0.4 }); patch(1, -0.50, 0.50, fy - 0.055, fy + 0.06, 0.010, 6); b.use(MAT.dark, '#141516'); patch(1, -0.55, 0.55, S.y0 + 0.055, S.y0 + 0.13, 0.020, 6);
  b.use(MAT.chrome, '#d0d0cc', { r: 0.2 }); if (!C) { patch(1, -0.52, 0.52, fy + 0.055, fy + 0.075, 0.016, 6); if (!lod) { const c = endAt(1, 0, tz(1, fy), 0.02); b.ball(c[0], c[1], c[2], 0.045, 0.03, 0.012, 8, 4); } }
  for (const s of [1, -1]) { const p = (d, a0, a1, y0, y1, off, n) => (s > 0 ? patch(d, a0, a1, y0, y1, off, n) : patch(d, -a1, -a0, y0, y1, off, n));
    b.use(MAT.dark, '#33383a'); p(1, 0.53, 0.975, ly - 0.07, ly + 0.085, 0.008, 6); b.use(MAT.lens, '#e6eae9', { code: CODE.head, r: 0.08 }); p(1, 0.55, 0.86, ly - 0.055, ly + 0.07, 0.016, 5); b.use(MAT.lens, '#d98a2a', { code: s > 0 ? CODE.left : CODE.right }); p(1, 0.87, 0.965, ly - 0.055, ly + 0.065, 0.014, 3);
    const ry = van ? 0.86 : k === 'pickup' ? 0.80 : 0.70, h = k === 'car' ? 0.065 : 0.15, a0 = k === 'car' ? 0.60 : 0.84;
    b.use(MAT.lens, '#9d1b16', { code: CODE.tail }); p(-1, a0, 0.975, ry - h * 0.4, ry + h, 0.012, 4); b.use(MAT.lens, '#d98a2a', { code: s > 0 ? CODE.left : CODE.right }); p(-1, a0, 0.975, ry - h, ry - h * 0.42, 0.012, 4); }
  const pl = (d, y) => { const c = endAt(d, 0, tz(d, y), 0.024)[2]; b.use(MAT.paint, '#ffffff', art('plate')); b.quad([-0.24 * d, y - 0.055, c], [0.24 * d, y - 0.055, c], [0.24 * d, y + 0.055, c], [-0.24 * d, y + 0.055, c]); };
  pl(1, S.y0 + 0.19); pl(-1, S.y0 + (k === 'car' ? 0.36 : 0.30));
  if (!C && k === 'car') { b.use(MAT.chrome, '#cfcfca'); patch(-1, -0.35, 0.35, 0.76, 0.775, 0.014, 4); }
}
export function car(b, lod) { carBody(b, lod, 'car'); }
export function microbus(b, lod) { carBody(b, lod, 'microbus'); if (lod < 2) { b.use(MAT.steel, '#9b9a94'); b.both(() => { b.box(0.015, 0.02, 2.2, { x: CAR.microbus.W + 0.036, y: 0.98, z: -0.9 }); }); } }
export function ambulance(b, lod) {
  carBody(b, lod, 'microbus'); const W = CAR.microbus.W;
  b.use(MAT.paint, '#ffffff', { cell: 'ambulance', code: CODE.decal + ART.fixed[0], slot: SLOT.paint }); const side = [[0.62, 0.044], [0.73, 0.049], [0.80, 0.048], [0.93, 0.031], [1.06, -0.007]]; // follows the swell of the body
  for (const d of [1, -1]) b.grid(1, 4, (u, v) => { const [y, x] = side[Math.round(v * 4)]; return [d * (W + x), y, mix(d * 1.05, -d * 1.05, u) - 0.06]; }, {});
  b.use(MAT.plastic, '#d8d8d4'); b.box(1.16, 0.05, 0.24, { x: 0, y: 2.00, z: 0.9 }); b.use(MAT.lens, '#b3211b', { code: CODE.beaconR }); b.box(0.42, 0.12, 0.20, { x: 0.36, y: 2.07, z: 0.9, bevel: lod ? 0 : 0.03 }); b.use(MAT.lens, '#2447b5', { code: CODE.beaconB }); b.box(0.42, 0.12, 0.20, { x: -0.36, y: 2.07, z: 0.9, bevel: lod ? 0 : 0.03 });
}
export function pickup(b, lod) {
  carBody(b, lod, 'pickup'); const S = CAR.pickup, W = S.W - 0.03, y = 0.66, C = lod === 2;
  b.use(MAT.oldpaint, '#ffffff', { slot: SLOT.paint }); b.quad([-W, y, S.bed], [W, y, S.bed], [W, y, S.zb], [-W, y, S.zb]); for (const d of [1, -1]) { const q = [[d * (W - 0.05), y, S.zb], [d * (W - 0.05), y, S.bed], [d * (W - 0.05), 1.03, S.bed], [d * (W - 0.05), 1.03, S.zb]]; b.quad(...q, { two: true }); b.box(0.08, 0.03, S.bed - S.zb, { x: d * (W - 0.01), y: 1.025, z: (S.bed + S.zb) / 2 }); }
  b.box(2 * W, 0.62, 0.04, { x: 0, y: 0.72, z: S.bed }); b.box(2 * W - 0.1, 0.40, 0.04, { x: 0, y: 0.83, z: S.zb + 0.01 });
  b.use(MAT.glass, '#39423f'); b.quad([0.55, 1.10, -0.415], [-0.55, 1.10, -0.415], [-0.5, 1.58, -0.33], [0.5, 1.58, -0.33]);
  if (!C) { b.use(MAT.iron, '#2a2b2b'); for (const d of [1, -1]) b.pipe([[d * (W - 0.05), 1.03, S.bed - 0.06], [d * (W - 0.14), 1.72, S.bed - 0.02], [0, 1.80, S.bed - 0.02]], 0.026, 6); b.use(MAT.paint, '#ffffff', art('names')); b.quad([0.55, 0.78, S.zb - 0.135], [-0.55, 0.78, S.zb - 0.135], [-0.55, 0.96, S.zb - 0.125], [0.55, 0.96, S.zb - 0.125]); }
}
export function pickupLoad(b, lod, kind) {
  const y = 0.67;
  if (kind) { // crates of vegetables under a net of ropes
    const c = ['#8aa04a', '#b5482f', '#6b4a86', '#d9c9a0']; for (let i = 0; i < (lod === 2 ? 2 : 10); i++) { const r = Math.floor(i / 6), k = i % 6, x = (k % 2 - 0.5) * 0.74, z = -0.82 - Math.floor(k / 2) * 0.58; if (lod === 2) { b.use(MAT.wood, '#a5814f'); b.box(1.4, 0.7, 0.9, { x: 0, y: y + 0.36, z: -0.95 - i * 0.9 }); continue; } b.use(MAT.wood, '#b08a56', { cell: 'slats' }); b.box(0.68, 0.36, 0.52, { x, y: y + 0.19 + r * 0.40, z, skip: 'Y' }); b.use(MAT.plastic, c[(i * 3) % 4], { r: 0.6 }); b.ball(x, y + 0.34 + r * 0.40, z, 0.32, 0.10, 0.24, lod ? 6 : 10, 4); }
  } else { for (const [x, z, k, yw] of [[0.55, -0.9, 0, -1.57], [-0.55, -1.0, 1, 1.57], [0.55, -1.55, 2, -1.57], [-0.55, -1.7, 0, 1.57]]) sit(b, lod, x, y + 0.36, z, y, { yaw: yw, reach: 0.36, shirt: [SLOT.shirt, SLOT.shirt2, SLOT.shirt3][k], skin: [SLOT.skin2, SLOT.skin3, SLOT.skin2][k], lower: SLOT.lower2, face: k, look: 0.5, hat: [null, 'cap', null][k], bottom: k ? 'lungi' : 'pants' }); }
}
const drive = (b, lod, z, seat, o = {}) => person(b, lod, { hip: [-0.36, seat + 0.09, z], footL: [-0.28, seat - 0.22, z + 0.62], footR: [-0.46, seat - 0.22, z + 0.62], handL: [-0.22, seat + 0.36, z + 0.42], handR: [-0.52, seat + 0.36, z + 0.42], lean: -0.16, bottom: 'pants', face: 0, look: 0.25, ...o });
const ride = (b, lod, x, z, seat, o = {}) => person(b, lod, { hip: [x, seat + 0.09, z], footL: [x + 0.09, seat - 0.24, z + 0.55], footR: [x - 0.09, seat - 0.24, z + 0.55], handL: [x + 0.13, seat + 0.19, z + 0.32], handR: [x - 0.13, seat + 0.19, z + 0.32], lean: -0.16, bottom: 'pants', look: 0.4, bust: true, ...o });
export function carPeople(b, lod) { if (lod === 2) return void drive(b, 2, 0.02, 0.50); drive(b, lod ? 1 : 0, 0.02, 0.50); ride(b, 1, 0.34, 0.0, 0.50, { shirt: SLOT.shirt2, skin: SLOT.skin2, face: 1 }); ride(b, 1, 0.30, -0.86, 0.50, { ...LADY, bottom: 'pants', skin: SLOT.skin3 }); }
export function microPeople(b, lod) { drive(b, lod, 1.08, 0.86); if (lod === 2) return; ride(b, 1, 0.36, 1.05, 0.86, { shirt: SLOT.shirt2, skin: SLOT.skin2 }); ride(b, 1, 0.45, 0.10, 0.86, { shirt: SLOT.shirt3, skin: SLOT.skin3, hat: 'cap', face: 2 }); ride(b, 1, -0.42, 0.10, 0.86, { ...LADY, bottom: 'pants', skin: SLOT.skin2 }); ride(b, 1, 0.1, -0.72, 0.86, { shirt: SLOT.shirt2, skin: SLOT.skin }); }
export function pickupDriver(b, lod) { drive(b, lod, 0.22, 0.78, { face: 1 }); if (lod < 2) ride(b, 1, 0.36, 0.2, 0.78, { shirt: SLOT.shirt2, skin: SLOT.skin2 }); }

// ------------------------------------------------------------------ tractor and trailer
export function tractor(b, lod) {
  const C = lod === 2, n = lod ? 5 : 8, bev = (v) => (lod ? 0 : v);
  for (const d of [1, -1]) { b.wheel(d * 0.62, 0.37, 1.15, 0.37, 0.17, 'truck', lod, true); b.wheel(d * 0.70, 0.66, -0.72, 0.66, 0.34, 'tractor', lod); }
  b.use(MAT.iron, '#4b4a46'); b.box(0.36, 0.38, 1.9, { x: 0, y: 0.68, z: 0.2, bevel: bev(0.03) }); b.box(1.2, 0.10, 0.12, { x: 0, y: 0.37, z: 1.15 }); b.box(1.1, 0.24, 0.26, { x: 0, y: 0.66, z: -0.72, bevel: bev(0.03) });
  b.use(MAT.paint, '#ffffff', PAINT); b.loft([[0, 0.98, 0.20], [0, 1.0, 0.3], [0, 1.0, 1.2], [0, 0.96, 1.62], [0, 0.94, 1.70]], [0.24, 0.26, 0.255, 0.235, 0.20], [0.26, 0.29, 0.29, 0.27, 0.23], C ? 6 : lod ? 8 : 14, { L: [1, 0, 0], capA: true, capB: true, sq: 0.55 });
  b.use(MAT.dark, '#1c1c1b', { cell: 'grille' }); b.quad([-0.17, 0.76, 1.705], [0.17, 0.76, 1.705], [0.17, 1.10, 1.705], [-0.17, 1.10, 1.705]); if (!lod) b.both(() => { b.use(MAT.dark, '#1b1b1a', { cell: 'grille' }); b.quad([0.262, 0.82, 1.45], [0.262, 0.82, 0.85], [0.262, 1.08, 0.85], [0.262, 1.08, 1.45]); });
  b.both(() => { b.use(MAT.paint, '#ffffff', PAINT); b.grid(C ? 1 : 3, C ? 3 : lod ? 6 : 11, (u, v) => { const a = mix(1.25, -1.35, v); return [mix(0.42, 0.92, u), 0.66 + Math.cos(a) * 0.76 - 0.03 * u ** 4, -0.72 + Math.sin(a) * 0.76]; }, { two: true, flip: true }); });
  b.use(MAT.vinyl, '#242322'); b.box(0.46, 0.09, 0.42, { x: 0, y: 1.05, z: -0.62, bevel: bev(0.03) }); b.box(0.44, 0.28, 0.07, { x: 0, y: 1.22, z: -0.84, bevel: bev(0.025) });
  if (!C) {
    b.use(MAT.iron, '#222220'); b.bar([0.16, 1.2, 1.05], [0.16, 1.95, 1.05], 0.032, n); b.bar([0.16, 1.45, 1.05], [0.16, 1.75, 1.05], 0.05, n, 0.05, true); b.bar([0, 1.0, 0.22], [0, 1.34, -0.02], 0.022, n); b.at(0, 1.36, -0.04, () => b.pipe(Array.from({ length: 11 }, (_, i) => [Math.cos(i / 10 * Math.PI * 2) * 0.20, 0, Math.sin(i / 10 * Math.PI * 2) * 0.20]), 0.014, 5), 0, 0.7);
    b.use(MAT.iron, '#3b3a37'); for (const d of [1, -1]) b.box(0.26, 0.03, 0.42, { x: d * 0.34, y: 0.58, z: 0.02 }); b.use(MAT.iron, '#8d8b84'); b.box(0.12, 0.06, 0.30, { x: 0, y: 0.50, z: -1.30 }); b.use(MAT.paint, '#d9b13a'); b.pipe([[-0.32, 0.62, 1.86], [-0.2, 0.80, 1.88], [0.2, 0.80, 1.88], [0.32, 0.62, 1.86]], 0.025, n); for (const d of [1, -1]) b.bar([d * 0.15, 0.62, 1.12], [d * 0.27, 0.70, 1.87], 0.024, 5);
    // Canopy on four posts.
    b.use(MAT.iron, '#2b2b29'); for (const d of [1, -1]) { b.bar([d * 0.42, 1.30, -1.05], [d * 0.44, 2.12, -1.05], 0.018, n); b.bar([d * 0.34, 0.98, 0.24], [d * 0.44, 2.12, 0.30], 0.018, n); } b.use(MAT.cloth, '#ffffff', { slot: SLOT.trim, cell: 'stripes' }); b.grid(4, 5, (u, v) => [(u - 0.5) * 1.16, 2.13 + 0.07 * Math.sin(u * Math.PI) - 0.01 * Math.sin(v * 9), mix(0.46, -1.24, v)], { two: true });
  }
  for (const d of [1, -1]) { lamp(b, d * 0.30, 1.12, 1.60, 0.07, 1, CODE.head, '#eeebdf', lod); lamp(b, d * 0.70, 1.20, -1.36, 0.045, -1, CODE.tail, '#a91d17', lod); }
}
export const tractorDriver = (b, lod) => person(b, lod, { hip: [0, 1.17, -0.62], footL: [0.32, 0.67, 0.0], footR: [-0.32, 0.67, 0.0], handL: [0.18, 1.42, -0.06], handR: [-0.18, 1.42, -0.06], lean: 0.12, bottom: 'lungi', hat: 'gamcha', face: 1, look: 0.4 });
export function trailer(b, lod) {
  // Origin at the axle; the hitch is 2.35 m ahead.
  const C = lod === 2, f = 0.98, H = 0.55, X = 0.98, z0 = -1.75, z1 = 1.55, bev = (v) => (lod ? 0 : v);
  for (const d of [1, -1]) b.wheel(d * 0.86, 0.42, 0, 0.42, 0.24, 'truck', lod);
  b.use(MAT.iron, '#5a2c24'); for (const d of [1, -1]) { b.box(0.08, 0.12, z1 - z0, { x: d * 0.45, y: f - 0.12, z: (z0 + z1) / 2 }); b.bar([d * 0.42, f - 0.14, z1], [0, 0.52, 2.35], 0.045, C ? 3 : 6); } b.box(1.5, 0.10, 0.10, { x: 0, y: 0.42, z: 0 }); b.box(0.10, 0.36, 0.30, { x: 0.5, y: 0.66, z: 0 }); b.box(0.10, 0.36, 0.30, { x: -0.5, y: 0.66, z: 0 });
  b.use(MAT.steel, '#6d675c', { r: 0.7 }); b.quad([-X, f, z1], [X, f, z1], [X, f, z0], [-X, f, z0]); b.use(MAT.dark, '#2a221b'); b.quad([X, f - 0.05, z1], [-X, f - 0.05, z1], [-X, f - 0.05, z0], [X, f - 0.05, z0]);
  b.use(MAT.oldpaint, '#ffffff', PAINT); for (const d of [1, -1]) b.box(0.04, H, z1 - z0, { x: d * X, y: f + H / 2 - 0.04, z: (z0 + z1) / 2, bevel: bev(0.01) }); b.box(2 * X, H, 0.04, { x: 0, y: f + H / 2 - 0.04, z: z1 }); b.box(2 * X, H, 0.04, { x: 0, y: f + H / 2 - 0.04, z: z0 });
  if (!C) { b.use(MAT.oldpaint, '#ffffff', TRIM); for (let i = 0; i < 5; i++) for (const d of [1, -1]) b.box(0.05, H + 0.04, 0.05, { x: d * (X + 0.03), y: f + H / 2 - 0.05, z: mix(z0 + 0.05, z1 - 0.05, i / 4) }); b.use(MAT.paint, '#ffffff', art('names')); b.quad([0.62, f + 0.08, z0 - 0.025], [-0.62, f + 0.08, z0 - 0.025], [-0.62, f + 0.36, z0 - 0.025], [0.62, f + 0.36, z0 - 0.025]); }
  for (const d of [1, -1]) lamp(b, d * 0.85, f - 0.02, z0 - 0.03, 0.04, -1, CODE.tail, '#a91d17', lod);
}
export function trailerLoad(b, lod, kind) {
  const f = 0.98, X = 0.94, z0 = -1.71, z1 = 1.51;
  if (kind === 'paddy') { // cut paddy stacked high, wider than the trailer
    const nu = lod === 2 ? 8 : lod ? 14 : 26, nv = lod === 2 ? 3 : lod ? 5 : 9, H = 1.72, q = (x, p) => Math.sign(x) * Math.abs(x) ** p, y0 = f + 0.12;
    // One loaf of straw: bulges over the sides, rounds off at the top, never quite even.
    const wide = (v) => curve([[0, 0.93], [0.24, 0.98], [0.38, 1.30], [0.62, 1.24], [0.82, 0.98], [0.94, 0.62], [1, 0.05]], v), long = (v) => curve([[0, 1.55], [0.24, 1.60], [0.38, 1.92], [0.62, 1.84], [0.82, 1.55], [0.94, 1.05], [1, 0.1]], v);
    const at = (a, v) => { const lump = lod === 2 ? 1 : 1 + 0.030 * Math.sin(a * 5 + v * 9) + 0.022 * Math.sin(a * 13 - v * 17) + 0.012 * Math.sin(a * 29 + v * 31); return [q(Math.cos(a), 0.62) * wide(v) * lump, y0 + H * (1 - (1 - v) ** 1.1) + 0.05 * Math.sin(a * 3) * v, -0.1 - q(Math.sin(a), 0.62) * long(v) * lump]; };
    b.use(MAT.rough, '#8d7038', { cell: lod === 2 ? 'jute' : 'white' }); b.grid(nu, nv, (u, v) => at(u * Math.PI * 2, v), { closed: true, tile: lod === 2 ? 2 : 1 });
    // Bundles laid in courses like thatch, ends hanging down and out; the rope over the top.
    const rows = lod === 2 ? 0 : lod ? 5 : 11, per = lod ? 26 : 84, col = ['#b99b5e', '#a08146', '#c2a566', '#cbb277', '#8f713b', '#b0915a']; for (let r = 0; r < rows; r++) for (let i = 0; i < per; i++) {
      const jt = ((i * 37 + r * 91) % 17) / 17, j2 = ((i * 53 + r * 29) % 13) / 13, a = ((i + (r % 2) * 0.5 + jt * 0.5) / per) * Math.PI * 2, v = mix(0.13, 0.97, (r + 0.8 * j2) / rows), p = at(a, v), dn = at(a + (jt - 0.5) * 0.06, Math.max(0.02, v - (lod ? 0.24 : 0.15) - 0.05 * jt)), ox = Math.cos(a), oz = -Math.sin(a), t = (lod ? 0.17 : 0.048) * (0.7 + 0.6 * j2) * (1.25 - 0.6 * v), out = 0.05 + 0.10 * jt * j2;
      b.use(MAT.rough, col[(i * 5 + r * 3) % 6], { cell: 'white' }); const m = [(p[0] + dn[0]) / 2 + ox * out * 0.6, (p[1] + dn[1]) / 2 + 0.02, (p[2] + dn[2]) / 2 + oz * out * 0.6], n = [ox * 0.8, 0.45 + v * 0.4, oz * 0.8], k = b.n;
      b.vert(p[0] - oz * t * 0.5, p[1], p[2] + ox * t * 0.5, ...n); b.vert(p[0] + oz * t * 0.5, p[1], p[2] - ox * t * 0.5, ...n); b.vert(m[0] - oz * t, m[1], m[2] + ox * t, ...n); b.vert(m[0] + oz * t, m[1], m[2] - ox * t, ...n); b.vert(dn[0] + ox * out - oz * t * (j2 - 0.5), dn[1] - 0.04 * j2, dn[2] + oz * out + ox * t * (j2 - 0.5), ...n);
      b.tri(k, k + 2, k + 1); b.tri(k + 1, k + 2, k + 3); b.tri(k + 2, k + 4, k + 3);
    }
    if (lod < 2) { b.use(MAT.cloth, '#5f7d4a'); for (const z of [0.75, -0.75]) b.pipe(Array.from({ length: 13 }, (_, i) => { const t = i / 12, x = mix(1.27, -1.27, t); return [x, y0 + 0.62 + 1.10 * Math.sqrt(Math.max(0, 1 - (x / 1.29) ** 2)), z + 0.05 * Math.sin(i * 2.1)]; }), 0.014, 4); }
    sit(b, lod, 0.18, f + 1.78, 0.35, f + 1.6, { reach: 0.5, shirt: SLOT.shirt3, skin: SLOT.skin3, hat: 'gamcha', face: 1 });
  } else { b.use(MAT.rough, '#ffffff', { cell: 'bricks' }); const nz = lod === 2 ? 1 : 6; for (let i = 0; i < (lod === 2 ? 1 : 3); i++) for (let k = 0; k < nz; k++) { const nx = lod === 2 ? 1 : 3, h = 0.66 + 0.06 * ((i * 5 + k * 3) % 3), wd = 2 * X / nx, d = (z1 - z0) / nz; b.box(wd - 0.005, h, d - 0.005, { x: -X + (i + 0.5) * wd, y: f + h / 2, z: z0 + (k + 0.5) * d }); } if (lod < 2) sit(b, lod, -0.3, f + 0.76, 0.7, f + 0.6, { reach: 0.5, shirt: SLOT.shirt2, skin: SLOT.skin2, hat: 'gamcha', face: 1 }); }
}
void stand;
