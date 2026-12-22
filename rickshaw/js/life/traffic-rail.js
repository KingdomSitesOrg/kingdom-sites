// Railway pieces for the fleet: diesel locomotive, coaches with their roof
// travellers, track, telegraph line and the furniture of a level crossing.
// Rolling stock stands with y = 0 on top of the rails, facing +Z.

import { MAT, SLOT, CODE, PART } from './traffic-build.js';
import { person, sit, stand, LADY } from './traffic-people.js';

const mix = (a, b, t) => a + (b - a) * t, G = 0.838; // half the gauge
const lamp = (b, x, y, z, r, dir, code, col, lod) => { b.use(MAT.lens, col, { code, dust: 0 }); b.at(x, y, z, () => b.disc(r, 0, 1, lod ? 8 : 12, r * 0.3), dir > 0 ? -Math.PI / 2 : Math.PI / 2); };

/** Bogie: frame, springs and steel wheels. axles: z of each. */
function bogie(b, lod, z, axles, r = 0.46) {
  b.use(MAT.iron, '#3c342c', { dust: 0.5 });
  if (lod === 2) { b.box(2.3, 0.5, axles.length * 1.3 + 0.7, { x: 0, y: 0.55, z }); return; }
  for (const d of [1, -1]) {
    b.use(MAT.iron, '#40382f', { dust: 0.5 }); b.box(0.16, 0.24, axles.length * 1.35 + 0.5, { x: d * 1.06, y: 0.62, z, bevel: lod ? 0 : 0.04 });
    for (const a of axles) { b.use(MAT.iron, '#5c5146', { dust: 0.5 }); b.box(0.20, 0.32, 0.30, { x: d * 1.10, y: r, z: z + a, bevel: lod ? 0 : 0.03 }); }
    if (!lod) for (const a of axles) { b.use(MAT.iron, '#2d2823'); b.at(d * 1.12, 0.78, z + a + 0.42, () => { for (let i = 0; i < 3; i++) b.lathe([[-0.08, 0.10], [0.08, 0.10]], 8); }, 0, 0, Math.PI / 2); }
    b.use(MAT.iron, '#4a3a2e', { dust: 0.4 }); b.box(0.12, 0.30, 0.34, { x: d * 0.98, y: 0.55, z });
  }
  for (const a of axles) b.part(PART.spin, 0, r, z + a, r, () => b.at(0, r, z + a, () => { for (const d of [1, -1]) { b.use(MAT.steel, '#8d8a84', { r: 0.35, dust: 0 }); b.at(d * G, 0, 0, () => b.lathe(d > 0 ? [[-0.07, r + 0.03], [-0.045, r + 0.03], [-0.04, r], [0.07, r - 0.01]] : [[-0.07, r - 0.01], [0.04, r], [0.045, r + 0.03], [0.07, r + 0.03]], lod ? 12 : 20)); b.use(MAT.iron, '#4b3d32', { cell: 'hubtractor', dust: 0.3 }); b.at(d * G, 0, 0, () => b.disc(r, d * 0.068, d, lod ? 12 : 20)); } b.use(MAT.iron, '#3a322b'); b.bar([-0.9, 0, 0], [0.9, 0, 0], 0.09, 6); }));
}
const buffers = (b, lod, z, d) => { b.use(MAT.iron, '#2f2a26'); for (const s of [1, -1]) { b.bar([s * 0.86, 1.05, z], [s * 0.86, 1.05, z + d * 0.42], 0.08, lod ? 5 : 8); if (lod < 2) b.at(s * 0.86, 1.05, z + d * 0.44, () => b.loft([[0, 0, -0.03], [0, 0, 0.03]], 0.22, 0.17, lod ? 8 : 12, { capA: true, capB: true })); } if (lod < 2) b.box(0.18, 0.22, 0.5, { x: 0, y: 1.0, z: z + d * 0.18 }); };

export function loco(b, lod) {
  const C = lod === 2, bev = (v) => (lod ? 0 : v), n = lod ? 4 : 6, g = '#1d5c3c', y = '#d9ae2b', P = { r: 0.42, dust: 0.75 };
  bogie(b, lod, 5.3, [1.75, 0, -1.75]); bogie(b, lod, -5.3, [1.75, 0, -1.75]);
  b.use(MAT.iron, '#322d28'); b.box(2.72, 0.32, 17.2, { x: 0, y: 1.32, z: 0 }); b.use(MAT.oldpaint, y, P); b.box(2.78, 0.14, 17.24, { x: 0, y: 1.42, z: 0, skip: 'Yy' });
  b.use(MAT.iron, '#2a2622'); b.at(0, 0.82, 0, () => b.loft([[0, 0, -2.2], [0, 0, 2.2]], 1.15, 0.42, C ? 6 : 12, { L: [1, 0, 0], capA: true, capB: true, sq: 0.6 }));
  // Long hood behind the cab, with radiator grilles, fans and an exhaust stack.
  b.use(MAT.oldpaint, g, P); b.box(1.86, 2.0, 10.6, { x: 0, y: 2.48, z: -2.95, bevel: bev(0.12) }); b.use(MAT.oldpaint, y, P); b.box(1.89, 0.22, 10.62, { x: 0, y: 2.30, z: -2.95, skip: 'Yy' });
  b.use(MAT.oldpaint, g, P); b.box(2.86, 2.55, 2.5, { x: 0, y: 2.72, z: 3.65, bevel: bev(0.10) }); b.box(1.90, 1.32, 3.3, { x: 0, y: 2.14, z: 6.5, bevel: bev(0.14) }); // cab and short nose
  b.use(MAT.oldpaint, y, P); b.box(2.89, 0.24, 2.52, { x: 0, y: 2.30, z: 3.65, skip: 'Yy' }); b.box(1.93, 0.24, 3.32, { x: 0, y: 2.30, z: 6.5, skip: 'Yy' });
  b.use(MAT.oldpaint, '#b9b4a4', P); b.grid(C ? 3 : 8, 1, (u, v) => { const x = (u - 0.5) * 2; return [x * 1.5, 4.0 + 0.16 * (1 - x * x), mix(5.05, 2.25, v)]; }, { two: true });
  if (C) { b.use(MAT.glass, '#2a3032'); b.quad([-1.2, 3.0, 4.92], [1.2, 3.0, 4.92], [1.2, 3.75, 4.92], [-1.2, 3.75, 4.92]); for (const d of [1, -1]) { const q = [[d * 1.44, 3.0, 3.65 + d * 0.8], [d * 1.44, 3.0, 3.65 - d * 0.8], [d * 1.44, 3.7, 3.65 - d * 0.8], [d * 1.44, 3.7, 3.65 + d * 0.8]]; b.quad(...q); } lamp(b, 0, 2.95, 8.17, 0.2, 1, CODE.loco, '#f5efdc', lod); return; }
  b.use(MAT.dark, '#7d857d', { cell: 'louvre', dust: 0.6 }); b.both(() => { for (const [z, w] of [[-7.2, 1.8], [-4.6, 2.2], [-0.4, 2.4]]) b.quad([0.942, 2.45, z + w / 2], [0.942, 2.45, z - w / 2], [0.942, 3.25, z - w / 2], [0.942, 3.25, z + w / 2]); });
  b.use(MAT.oldpaint, g, { cell: 'locoside', code: CODE.decal, dust: 0.6 }); b.both((d) => { const q = [[0.955, 1.72, 2.1], [0.955, 1.72, -1.9], [0.955, 2.16, -1.9], [0.955, 2.16, 2.1]]; if (d > 0) b.quad(...q); else b.quad(q[0], q[1], q[2], q[3]); });
  b.use(MAT.glass, '#39464a'); for (const x of [-0.72, 0.72]) { b.quad([x - 0.5, 3.05, 4.915], [x + 0.5, 3.05, 4.915], [x + 0.5, 3.72, 4.915], [x - 0.5, 3.72, 4.915]); b.quad([x + 0.5, 3.35, 2.385], [x - 0.5, 3.35, 2.385], [x - 0.5, 3.8, 2.385], [x + 0.5, 3.8, 2.385]); }
  b.both(() => { b.use(MAT.dark, '#1b1d1c'); b.quad([1.436, 3.02, 4.5], [1.436, 3.02, 2.9], [1.436, 3.74, 2.9], [1.436, 3.74, 4.5]); });
  b.use(MAT.iron, '#25221e'); b.box(0.5, 0.34, 0.9, { x: 0, y: 3.62, z: -1.2, bevel: bev(0.05) }); for (const z of [-6.6, -5.2]) b.at(0, 3.50, z, () => b.lathe([[-0.05, 0.0], [-0.05, 0.62], [0.05, 0.62], [0.05, 0.0]], lod ? 10 : 18), 0, 0, Math.PI / 2);
  // Handrails down both walkways, steps, horns, lamps, a man in the cab window.
  b.use(MAT.steel, '#c9c3ae'); b.both(() => { const N = lod ? 5 : 11; for (let i = 0; i <= N; i++) { const z = mix(-8.4, 2.2, i / N); b.bar([1.32, 1.48, z], [1.32, 2.42, z], 0.018, 4); } b.bar([1.32, 2.42, -8.4], [1.32, 2.42, 2.2], 0.02, n); b.bar([1.32, 1.95, -8.4], [1.32, 1.95, 2.2], 0.014, 4); for (const z of [5.2, 8.3]) b.bar([1.32, 1.48, z], [1.32, 2.42, z], 0.02, 4); b.bar([1.32, 2.42, 5.2], [1.32, 2.42, 8.3], 0.02, n); });
  b.use(MAT.iron, '#4a4036'); b.both(() => { for (const z of [-8.35, 8.35]) for (let i = 0; i < 3; i++) b.box(0.36, 0.05, 0.40, { x: 1.18, y: 0.45 + i * 0.36, z }); });
  b.use(MAT.oldpaint, y, { cell: 'stripes', dust: 0.6 }); b.box(2.70, 0.55, 0.12, { x: 0, y: 1.12, z: 8.62 }); b.box(2.70, 0.55, 0.12, { x: 0, y: 1.12, z: -8.62 }); b.use(MAT.iron, '#38322b'); b.quad([-1.2, 0.28, 8.78], [1.2, 0.28, 8.78], [1.25, 0.86, 8.66], [-1.25, 0.86, 8.66], { two: true });
  buffers(b, lod, 8.65, 1); buffers(b, lod, -8.65, -1);
  b.use(MAT.iron, '#23211d'); b.box(0.62, 0.42, 0.10, { x: 0, y: 2.95, z: 8.14, bevel: bev(0.04) }); for (const x of [-0.15, 0.15]) lamp(b, x, 2.95, 8.20, 0.125, 1, CODE.loco, '#f7f1de', lod); for (const x of [-0.75, 0.75]) lamp(b, x, 1.75, 8.165, 0.08, 1, CODE.tail, '#b3221b', lod);
  b.use(MAT.chrome, '#c4bfae'); for (const x of [0.25, 0.45]) b.at(x, 4.24, 4.4, () => b.loft([[0, 0, 0], [0, 0, 0.35], [0, 0, 0.45]], [0.03, 0.05, 0.10], undefined, 7));
  if (!lod) b.at(-1.20, 2.62, 3.9, () => person(b, 1, { bust: true, hip: [0, 0.05, 0], footL: [0.1, -0.36, 0.42], footR: [-0.1, -0.36, 0.42], handL: [0.15, 0.4, 0.28], handR: [-0.25, 0.4, 0.2], yaw: -0.5, hat: 'cap', face: 1 }));
}

const LEN = 20.2; // coach body
export function coach(b, lod) {
  const C = lod === 2, H = LEN / 2, W = 1.46, blue = '#24508a', cream = '#dccfa8', P = { r: 0.5, dust: 0.85 };
  bogie(b, lod, 7.1, [1.25, -1.25]); bogie(b, lod, -7.1, [1.25, -1.25]);
  const wob = (z, y) => (lod ? 0 : 0.007 * Math.sin(z * 3.1 + y * 5) + 0.005 * Math.sin(z * 9.3));
  // Side sheets in three painted bands; doorways left open near the ends.
  const doors = [[-9.35, -8.45], [8.45, 9.35]], S = C ? [[-H, H]] : [[-H, -9.35], [-8.45, 8.45], [9.35, H]];
  for (const d of [1, -1]) {
    for (const [z0, z1] of S) { const N = C ? 1 : z1 - z0 > 5 ? (lod ? 4 : 20) : 1; for (const [y0, y1, c] of [[0.98, 1.86, blue], [1.86, 2.74, cream], [2.74, 3.02, blue]]) { b.use(MAT.oldpaint, c, P); b.grid(N, 1, (u, v) => { const z = d > 0 ? mix(z1, z0, u) : mix(z0, z1, u), y = mix(y0, y1, v); return [d * (W + wob(z, y)), y, z]; }, {}); } }
    if (!C) for (const [z0, z1] of doors) { b.use(MAT.oldpaint, blue, P); b.box(0.06, 0.20, z1 - z0, { x: d * (W - 0.03), y: 2.95, z: (z0 + z1) / 2 }); b.use(MAT.dark, '#1d1a17'); b.quad(...(d > 0 ? [[W - 0.55, 0.98, z1], [W - 0.55, 0.98, z0], [W - 0.55, 2.9, z0], [W - 0.55, 2.9, z1]] : [[-W + 0.55, 0.98, z0], [-W + 0.55, 0.98, z1], [-W + 0.55, 2.9, z1], [-W + 0.55, 2.9, z0]])); b.use(MAT.oldpaint, cream, P); for (const z of [z0, z1]) b.box(0.55, 2.0, 0.05, { x: d * (W - 0.28), y: 1.98, z }); b.use(MAT.steel, '#b9b4a6'); for (const z of [z0 - 0.06, z1 + 0.06]) b.bar([d * (W + 0.05), 1.15, z], [d * (W + 0.05), 2.5, z], 0.018, 5); b.use(MAT.iron, '#3e362e'); for (const [y, x] of [[0.42, 0.02], [0.70, 0.0]]) b.box(0.30, 0.04, 0.8, { x: d * (W - 0.12 + x), y, z: (z0 + z1) / 2 }); }
    // Windows: dark openings with bars, shutters half down here and there.
    const nw = 12; if (C) { b.use(MAT.dark, '#26241f', { code: CODE.cabin }); const q = [[d * (W + 0.012), 1.98, d * 8.2], [d * (W + 0.012), 1.98, -d * 8.2], [d * (W + 0.012), 2.60, -d * 8.2], [d * (W + 0.012), 2.60, d * 8.2]]; b.quad(...q); b.use(MAT.oldpaint, cream, P); for (let i = 1; i < nw; i++) { const z = mix(-8.2, 8.2, i / nw); b.quad(...[[d * (W + 0.016), 1.98, z + d * 0.15], [d * (W + 0.016), 1.98, z - d * 0.15], [d * (W + 0.016), 2.60, z - d * 0.15], [d * (W + 0.016), 2.60, z + d * 0.15]]); } } else for (let i = 0; i < nw; i++) {
      const z = mix(-7.55, 7.55, i / (nw - 1)), w = 0.50, y0 = 1.98, y1 = 2.60, X = d * (W + 0.012); const q = (x, a, c, e) => [[x, a, z + d * e], [x, a, z - d * e], [x, c, z - d * e], [x, c, z + d * e]];
      b.use(MAT.dark, '#1c1a17', { code: CODE.cabin }); b.quad(...q(X, y0, y1, w)); if ((i * 7 + (d > 0 ? 2 : 0)) % 5 === 0) { b.use(MAT.oldpaint, '#8b8a78', { cell: 'louvre', dust: 0.8 }); b.quad(...q(X + d * 0.006, y0 + 0.28, y1, w)); }
      b.use(MAT.oldpaint, blue, P); b.box(0.03, 0.05, w * 2 + 0.12, { x: d * (W + 0.015), y: y0 - 0.02, z }); if (!lod) { b.box(0.03, 0.05, w * 2 + 0.12, { x: d * (W + 0.015), y: y1 + 0.02, z }); for (const e of [w + 0.03, -w - 0.03]) b.box(0.03, y1 - y0, 0.05, { x: d * (W + 0.015), y: (y0 + y1) / 2, z: z + e }); b.use(MAT.steel, '#8f8b80'); for (let k = i % 6 === 3 ? 1 : 3; k < 5; k++) b.bar([X + d * 0.02, y0 + k * 0.125, z - w], [X + d * 0.02, y0 + k * 0.125, z + w], 0.008, 3); }
    }
    if (!C) { b.use(MAT.oldpaint, blue, { cell: 'coach', code: CODE.decal, dust: 0.7 }); b.quad([d * (W + 0.018), 1.28, d * 3.1], [d * (W + 0.018), 1.28, -d * 3.1], [d * (W + 0.018), 1.76, -d * 3.1], [d * (W + 0.018), 1.76, d * 3.1]); }
  }
  // Roof, ends, gangways and underframe.
  b.use(MAT.oldpaint, '#8f887a', { r: 0.8, dust: 1 }); b.grid(C ? 5 : lod ? 7 : 12, C ? 1 : lod ? 2 : 10, (u, v) => { const a = (u - 0.5) * Math.PI, x = Math.sin(a), z = mix(H, -H, v); return [x * (W + 0.03), 3.0 + 0.62 * Math.cos(a) ** 0.8 + (lod ? 0 : 0.012 * Math.sin(v * 63)), z]; }, {});
  for (const d of [1, -1]) { b.use(MAT.oldpaint, blue, P); b.quad([-d * W, 0.98, d * H], [d * W, 0.98, d * H], [d * W, 3.02, d * H], [-d * W, 3.02, d * H]); b.use(MAT.oldpaint, '#7d7668', P); b.grid(C ? 4 : 8, 1, (u, v) => { const a = (u - 0.5) * Math.PI * d, x = Math.sin(a); return [x * W, 3.0 + 0.60 * Math.max(0, Math.cos(a)) ** 0.8 * v, d * H]; }, {}); b.use(MAT.rubber, '#26231f'); b.box(1.15, 2.0, 0.34, { x: 0, y: 2.05, z: d * (H + 0.16), bevel: lod ? 0 : 0.04 }); if (!C) buffers(b, lod, d * H, d); }
  b.use(MAT.iron, '#322c26'); b.box(2.6, 0.24, LEN - 0.1, { x: 0, y: 0.92, z: 0 }); if (!C) { b.box(1.5, 0.45, 1.8, { x: 0.3, y: 0.60, z: 1.2 }); b.at(-0.7, 0.58, -1.6, () => b.loft([[0, 0, -0.9], [0, 0, 0.9]], 0.24, 0.24, lod ? 7 : 12, { capA: true, capB: true })); b.box(0.5, 0.4, 1.2, { x: 0.9, y: 0.62, z: -2.6 }); b.use(MAT.steel, '#6d675b'); for (let i = 0; i < 6; i++) b.at(0, 3.64, mix(-8, 8, i / 5), () => b.loft([[0, -0.06, 0], [0, 0.08, 0], [0, 0.10, 0]], [0.12, 0.16, 0.03], undefined, 7, { L: [1, 0, 0] })); }
  for (const d of [1, -1]) lamp(b, d * 1.1, 1.55, -H - 0.02, 0.07, -1, CODE.tail, '#a91d17', lod);
}
/** A roof traveller seen from far off: just the seated outline. */
function outline(b, x, y, z, yaw, shirt, skin) {
  b.at(x, y, z, () => {
    b.use(MAT.cloth, '#ffffff', { slot: shirt }); b.loft([[0, 0, 0], [0, 0.34, 0.02], [0, 0.56, 0.04]], [0.18, 0.20, 0.07], [0.13, 0.12, 0.06], 4, { L: [1, 0, 0] });
    b.use(MAT.cloth, '#ffffff', { slot: SLOT.lower2 }); b.bar([0, 0.06, 0.05], [0, 0.20, 0.42], 0.14, 3, 0.10); b.bar([0, 0.20, 0.42], [0, -0.05, 0.58], 0.09, 3, 0.07);
    b.use(MAT.hair, '#1a1410'); b.ball(0, 0.70, 0.0, 0.085, 0.10, 0.09, 4, 3); b.use(MAT.skin, '#ffffff', { slot: skin }); b.ball(0, 0.665, 0.03, 0.072, 0.10, 0.08, 4, 3);
  }, yaw);
}
/** People on the roof, in the doorways and at the windows. */
export function coachPeople(b, lod, kind) {
  const S = [SLOT.shirt, SLOT.shirt2, SLOT.shirt3], K = [SLOT.skin, SLOT.skin2, SLOT.skin3], hats = [null, 'gamcha', null, 'cap', null], n = 13;
  for (let i = 0; i < n; i++) { // in small knots along the ridge, some facing out over the edge
    const z = -8.6 + ((i * 5 + kind * 3) % n) * (17.0 / n) + ((i * 37 + kind * 11) % 10) * 0.07, d = i % 2 ? 1 : -1, k = (i + kind) % 3, x = d * (0.28 + ((i * 13 + kind) % 5) * 0.12), yaw = [0.9, 1.5, -0.2, 0.4, 2.2][(i + kind * 2) % 5] * d, y = 3.60 - x * x * 0.33;
    if (lod === 2) outline(b, x, y, z, yaw, S[k], K[(k + i) % 3]);
    else sit(b, lod === 0 && i % 3 === 0 ? 1 : 2, x, y - 0.02, z, y - 0.22, { yaw, reach: 0.44, shirt: S[k], skin: K[(k + i) % 3], lower: SLOT.lower2, hat: hats[(i + kind) % 5], face: k, bottom: i % 3 ? 'pants' : 'lungi', look: 0.5 });
  }
  if (lod === 2) return;
  const W = 1.46; // hanging out of the doors by the handrails
  for (const [d, zc, k] of [[1, 8.9, kind], [-1, -8.9, kind + 1], [kind ? 1 : -1, kind ? -8.9 : 8.9, kind + 2]]) {
    person(b, lod + 1, { hip: [d * (W + 0.10), 1.58, zc], footL: [d * (W - 0.12), 0.80, zc + 0.12], footR: [d * (W - 0.12), 0.80, zc - 0.12], handL: [d * (W + 0.04), 2.25, zc + d * 0.5], handR: [d * (W + 0.3), 1.6, zc - d * 0.35], yaw: d * 1.35, side: 0, lean: 0.12, bottom: 'pants', shirt: S[k % 3], skin: K[k % 3], sleeve: 'long', face: k % 3, look: 0.5 });
    if (!lod) stand(b, 2, d * (W - 0.34), 0.98, zc - 0.2, { yaw: d * 1.4, shirt: S[(k + 1) % 3], skin: K[(k + 1) % 3], bottom: 'pants' });
  }
  for (let i = 0; i < (lod ? 4 : 6); i++) { // heads and elbows out of the windows
    const slot = [0, 4, 8, 1, 10, 6][i] + (kind ? 1 : 0), z = mix(-7.55, 7.55, slot / 11), d = i % 2 ? 1 : -1, lady = i % 4 === 1, y = 1.78 + ((i * 3) % 4) * 0.02;
    person(b, lod + 1, { bust: true, hip: [d * (W - 0.44), y, z], footL: [d * W, y - 0.4, z], footR: [d * W, y - 0.4, z], handL: [d * (W + 0.10), 2.02, z + 0.26], handR: [d * (W + 0.02), 2.02, z - 0.26], elbow: [0.7, -0.2, 0.6], yaw: d * (1.57 + ((i * 5) % 3 - 1) * 0.12), lean: 0.95, headPitch: -0.55, shirt: S[i % 3], skin: K[i % 3], ...(lady ? { shirt: SLOT.sari, hat: 'scarf' } : {}), bottom: 'pants' });
  }
}

/** 32 m of line. y = 0 is the height the track is laid to; rail tops are 6 cm above. */
export function track(b, lod) {
  const n = 49, L = 32, step = L / n;
  for (const s of [1, -1]) {
    const x = s * G;
    b.use(MAT.steel, '#9d9890', { r: 0.28, dust: 0 }); b.quad([x - 0.034, 0.06, L / 2], [x + 0.034, 0.06, L / 2], [x + 0.034, 0.06, -L / 2], [x - 0.034, 0.06, -L / 2]); // bright running surface
    b.use(MAT.iron, '#5f4637', { r: 0.85, dust: 0 });
    for (const d of [1, -1]) { const q = (x0, y0, x1, y1) => (d > 0 ? b.quad([x + x0, y0, L / 2], [x + x0, y0, -L / 2], [x + x1, y1, -L / 2], [x + x1, y1, L / 2]) : b.quad([x - x0, y0, -L / 2], [x - x0, y0, L / 2], [x - x1, y1, L / 2], [x - x1, y1, -L / 2])); if (lod === 2) q(0.05, -0.10, 0.034, 0.06); else { q(0.036, 0.02, 0.034, 0.06); q(0.012, -0.075, 0.012, 0.012); q(0.068, -0.10, 0.012, -0.075); } }
  }
  if (lod === 2) { b.use(MAT.wood, '#6a5a4a', { r: 1, dust: 0 }); return; }
  for (let i = 0; i < n; i++) {
    const z = -L / 2 + (i + 0.5) * step + 0.02 * Math.sin(i * 7.7), tone = ['#6d5c4b', '#7a6a58', '#5e4f41', '#847663'][(i * 7) % 4]; b.use(MAT.wood, tone, { cell: 'planks', dust: 0 });
    b.at(0.03 * Math.sin(i * 5.1), 0, z, () => { if (lod) b.quad([-1.35, -0.095, 0.12], [1.35, -0.095, 0.12], [1.35, -0.095, -0.12], [-1.35, -0.095, -0.12]); else { b.box(2.7, 0.09, 0.24, { x: 0, y: -0.14, z: 0, skip: 'y' }); b.use(MAT.iron, '#5a3a28', { dust: 0 }); for (const s of [1, -1]) b.box(0.26, 0.018, 0.15, { x: s * G, y: -0.088, z: 0, skip: 'y' }); } }, 0.012 * Math.sin(i * 3.3));
  }
  if (!lod) { b.use(MAT.iron, '#4d3222', { dust: 0 }); for (const s of [1, -1]) for (const z of [-6.5, 6.5]) for (const d of [1, -1]) b.box(0.022, 0.07, 0.62, { x: s * G + d * 0.024, y: -0.03, z }); }
}

/** Timbers that carry a road over the rails: one metre of it, stretched to the width of the road. */
export function deck(b, lod) {
  const bev = lod ? 0 : 0.012, tone = ['#6f604f', '#7c6c59', '#645646', '#85755f', '#74644f', '#6a5b4a'];
  for (let i = 0; i < 6; i++) { b.use(MAT.wood, tone[i], { cell: 'planks', dust: 0.9 }); b.box(0.232, 0.13, 1, { x: -0.62 + i * 0.248, y: -0.018 - (i % 2) * 0.004, z: 0, bevel: bev, skip: 'y' }); }
  for (const d of [1, -1]) for (let i = 0; i < 2; i++) { b.use(MAT.wood, tone[i + (d > 0 ? 1 : 3)], { cell: 'planks', dust: 0.9 }); b.box(0.232, 0.13, 1, { x: d * (1.03 + i * 0.25), y: -0.018 - i * 0.012, z: 0, bevel: bev, skip: 'y' }); }
  b.use(MAT.dark, '#2a2520', { dust: 0.6 }); for (const d of [1, -1]) b.quad([d * G - 0.09, -0.005, 0.5], [d * G + 0.075, -0.005, 0.5], [d * G + 0.075, -0.005, -0.5], [d * G - 0.09, -0.005, -0.5]);
}

/** Telegraph pole; the wires to the next one are a separate piece, 40 m long towards +Z. */
export function pole(b, lod) {
  b.use(MAT.iron, '#8c857a', { r: 0.8, dust: 0.6 }); b.bar([0, -0.5, 0], [0, 7.4, 0], 0.085, lod === 2 ? 4 : lod ? 6 : 9, 0.055, true);
  b.use(MAT.wood, '#5d4a38'); for (const y of [7.05, 6.55]) b.box(1.5, 0.09, 0.07, { x: 0, y, z: 0.06 });
  if (lod < 2) { b.use(MAT.chrome, '#e6e4da', { m: 0, r: 0.2 }); for (const y of [7.05, 6.55]) for (const x of [-0.68, -0.38, 0.38, 0.68]) b.loft([[x, y + 0.04, 0.06], [x, y + 0.10, 0.06], [x, y + 0.17, 0.06]], [0.03, 0.045, 0.025], undefined, lod ? 4 : 7, { L: [1, 0, 0], capB: true }); b.use(MAT.steel, '#7d786e'); b.bar([0.5, 7.0, 0.05], [0, 6.2, 0.05], 0.012, 3); b.bar([-0.5, 7.0, 0.05], [0, 6.2, 0.05], 0.012, 3); }
}
export function wires(b, lod) {
  b.use(MAT.dark, '#3a3733', { dust: 0 }); const N = lod === 2 ? 4 : lod ? 7 : 12, r = [0.007, 0.010, 0.015][lod]; // thicker far away, or they break up into dashes
  for (const y of [7.05, 6.55]) for (const x of lod === 2 ? [-0.6, 0.6] : [-0.68, -0.38, 0.38, 0.68]) b.loft(Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [x, y + 0.16 - (0.42 + x * 0.1) * 4 * t * (1 - t), 0.06 + t * 40]; }), r, r, 3);
}

// ------------------------------------------------------------------ level crossing
export function barrier(b, lod) { // post at the hinge; the arm turns about (0, 1.0, 0) and points along +Z
  b.use(MAT.rough, '#a89f8e', { dust: 0.9 }); b.box(0.62, 0.34, 0.62, { x: 0, y: 0.10, z: 0, bevel: lod ? 0 : 0.03 });
  b.use(MAT.oldpaint, '#c9c2ae'); for (const d of [1, -1]) b.box(0.05, 1.05, 0.30, { x: d * 0.16, y: 0.72, z: 0, bevel: lod ? 0 : 0.012 }); b.use(MAT.oldpaint, '#a8281f'); b.box(0.26, 0.42, 0.24, { x: 0, y: 0.48, z: 0, bevel: lod ? 0 : 0.03 }); if (lod < 2) { b.use(MAT.steel, '#7b766c'); b.bar([-0.22, 1.0, 0], [0.22, 1.0, 0], 0.035, 7, 0.035, true); }
}
export function arm(b, lod) { // 6 m long, hinge at the origin
  b.use(MAT.oldpaint, '#ffffff', { dust: 0.55 }); const n = lod === 2 ? 6 : 12; for (let i = 0; i < n; i++) { const z0 = -0.2 + (i * 6.2) / n, z1 = -0.2 + ((i + 1) * 6.2) / n; b.use(MAT.oldpaint, i % 2 ? '#e3ddcb' : '#b0281f', { dust: 0.5 }); b.bar([0, 0, z0], [0, 0, z1], mix(0.055, 0.035, i / n), lod === 2 ? 4 : lod ? 6 : 8, mix(0.055, 0.035, (i + 1) / n), i === n - 1); }
  b.use(MAT.iron, '#3f3932'); b.box(0.24, 0.30, 0.55, { x: 0, y: -0.02, z: -0.62, bevel: lod ? 0 : 0.03 }); b.bar([0, 0, -0.62], [0, 0, 0], 0.045, 5);
  if (lod < 2) { b.use(MAT.oldpaint, '#c5bfae', { dust: 0.4 }); for (let i = 1; i < 6; i++) b.bar([0, -0.04, i], [0, -0.62, i], 0.008, 3); b.bar([0, -0.62, 0.8], [0, -0.62, 5.2], 0.008, 3); } lamp(b, 0.0, 0.10, 3.1, 0.06, 1, CODE.crossA, '#8e1d17', lod);
}
export function crossSign(b, lod) { // saltire, twin lamps and bell
  b.use(MAT.oldpaint, '#cfc8b4'); b.bar([0, -0.4, 0], [0, 3.35, 0], 0.055, lod ? 5 : 8, 0.05, true);
  for (const a of [0.72, -0.72]) b.at(0, 2.95, a > 0 ? 0.07 : 0.09, () => { b.use(MAT.oldpaint, '#e8e2d0', { dust: 0.5 }); b.box(1.35, 0.20, 0.02, {}); b.use(MAT.oldpaint, '#b0261e', { dust: 0.5 }); for (const d of [1, -1]) b.box(0.30, 0.205, 0.024, { x: d * 0.53 }); }, 0, 0, a);
  b.use(MAT.dark, '#1a1917'); b.box(1.0, 0.36, 0.05, { x: 0, y: 2.25, z: 0.08, bevel: lod ? 0 : 0.02 }); for (const d of [1, -1]) { lamp(b, d * 0.32, 2.25, 0.115, 0.115, 1, d > 0 ? CODE.crossA : CODE.crossB, '#7d1812', lod); lamp(b, d * 0.32, 2.25, 0.045, 0.115, -1, d > 0 ? CODE.crossB : CODE.crossA, '#7d1812', lod); if (!lod) { b.use(MAT.dark, '#1a1917'); b.at(d * 0.32, 2.25, 0.11, () => b.grid(8, 1, (u, v) => { const t = (u - 0.5) * 2.6; return [Math.sin(t) * 0.15, Math.cos(t) * 0.15, v * 0.16]; }, { two: true })); } }
  b.use(MAT.paint, '#ffffff', { cell: 'stop', code: CODE.cut, dust: 0.4 }); b.quad([-0.3, 1.38, 0.075], [0.3, 1.38, 0.075], [0.3, 1.98, 0.075], [-0.3, 1.98, 0.075]); b.use(MAT.steel, '#8b867b', { dust: 0.5 }); { const k = b.n; for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; b.vert(Math.cos(a) * 0.294, 1.68 + Math.sin(a) * 0.294, 0.068, 0, 0, -1); } for (let i = 1; i < 7; i++) b.tri(k, k + i + 1, k + i); } // plain back
  if (lod < 2) { b.use(MAT.steel, '#8d8676', { r: 0.4 }); b.ball(0, 3.45, 0.02, 0.15, 0.11, 0.15, lod ? 7 : 12, 6); }
}
export function warnSign(b, lod) {
  b.use(MAT.oldpaint, '#d8d2c0'); for (const d of [1, -1]) b.bar([d * 0.62, -0.4, 0], [d * 0.62, 2.2, 0], 0.035, lod ? 4 : 7, 0.035, true);
  b.use(MAT.paint, '#ffffff', { cell: 'railsign', dust: 0.5 }); b.quad([-0.86, 1.72, 0.045], [0.86, 1.72, 0.045], [0.86, 2.05, 0.045], [-0.86, 2.05, 0.045]); b.use(MAT.steel, '#8a857a'); b.quad([0.86, 1.72, 0.04], [-0.86, 1.72, 0.04], [-0.86, 2.05, 0.04], [0.86, 2.05, 0.04]);
  const t = (r, z, c) => { b.use(MAT.oldpaint, c, { dust: 0.5 }); const k = b.n; for (const [x, y] of [[-r, 2.60 - r * 0.58], [r, 2.60 - r * 0.58], [0, 2.60 + r * 1.15]]) b.vert(x, y, z, 0, 0, 1); b.tri(k, k + 1, k + 2); }; t(0.42, 0.045, '#b3241c'); t(0.29, 0.05, '#ebe5d3');
  if (lod < 2) { b.use(MAT.dark, '#1b1a18'); b.box(0.20, 0.10, 0.004, { x: 0, y: 2.53, z: 0.055 }); b.box(0.07, 0.09, 0.004, { x: -0.05, y: 2.62, z: 0.055 }); b.box(0.26, 0.02, 0.004, { x: 0, y: 2.46, z: 0.055 }); b.use(MAT.steel, '#8a857a'); b.bar([0, 2.0, 0.02], [0, 2.4, 0.02], 0.03, 5); }
}
export function hut(b, lod) { // gatekeeper's hut, door towards +X
  const bev = (v) => (lod ? 0 : v); b.use(MAT.rough, '#9a7f66', { cell: 'bricks', dust: 0.5 }); b.box(2.9, 0.40, 2.7, { x: 0, y: 0.05, z: 0 });
  b.use(MAT.rough, '#dfc98c', { dust: 0.8 }); b.box(2.4, 2.25, 2.2, { x: 0, y: 1.37, z: 0, bevel: bev(0.02) }); b.use(MAT.rough, '#9c3b2c', { dust: 0.9 }); b.box(2.43, 0.62, 2.23, { x: 0, y: 0.56, z: 0, skip: 'Yy' });
  b.use(MAT.steel, '#9b8f80', { r: 0.75, cell: 'slats', dust: 0.4 }); for (const d of [1, -1]) b.quad(...(d > 0 ? [[1.75, 2.42, 1.5], [1.75, 2.42, -1.5], [0, 3.05, -1.5], [0, 3.05, 1.5]] : [[-1.75, 2.42, -1.5], [-1.75, 2.42, 1.5], [0, 3.05, 1.5], [0, 3.05, -1.5]]), { two: true }); b.use(MAT.rough, '#c9b37c'); for (const d of [1, -1]) { const k = b.n; for (const [x, y] of [[-1.2, 2.49], [1.2, 2.49], [0, 2.98]]) b.vert(x * d, y, d * 1.1, 0, 0, d); b.tri(k, k + 1, k + 2); }
  b.use(MAT.oldpaint, '#2d6a52', { cell: 'planks' }); b.quad([1.212, 0.26, 0.55], [1.212, 0.26, -0.30], [1.212, 2.05, -0.30], [1.212, 2.05, 0.55]); b.use(MAT.dark, '#1f1d1a'); b.quad([-0.45, 1.25, 1.112], [0.45, 1.25, 1.112], [0.45, 2.0, 1.112], [-0.45, 2.0, 1.112]); b.quad([0.45, 1.25, -1.112], [-0.45, 1.25, -1.112], [-0.45, 2.0, -1.112], [0.45, 2.0, -1.112]);
  if (lod === 2) return; b.use(MAT.oldpaint, '#2d6a52'); for (const d of [1, -1]) { for (const x of [-0.5, 0, 0.5]) b.box(0.05, 0.85, 0.05, { x, y: 1.62, z: d * 1.12 }); for (const y of [1.2, 2.03]) b.box(1.1, 0.06, 0.07, { x: 0, y, z: d * 1.12 }); for (let i = 1; i < 5; i++) b.bar([-0.48, 1.25 + i * 0.15, d * 1.13], [0.48, 1.25 + i * 0.15, d * 1.13], 0.009, 4); } b.box(0.06, 1.9, 0.07, { x: 1.215, y: 1.2, z: 0.60 }); b.box(0.06, 1.9, 0.07, { x: 1.215, y: 1.2, z: -0.35 }); b.box(0.06, 0.07, 1.0, { x: 1.215, y: 2.1, z: 0.12 });
  b.use(MAT.wood, '#6f4e32'); b.box(0.9, 0.05, 0.3, { x: 1.85, y: 0.72, z: -0.85 }); for (const x of [1.5, 2.2]) b.box(0.05, 0.75, 0.24, { x, y: 0.35, z: -0.85 }); b.use(MAT.lens, '#f0d9a0', { code: CODE.cabin }); b.ball(1.35, 2.2, 0.12, 0.05, 0.07, 0.05, 6, 5);
}
export const keeper = (b, lod) => { stand(b, lod, 0, 0, 0, { yaw: 0, face: 1, hat: 'cap', bottom: 'pants', look: 0.6, shirt: SLOT.shirt2, handL: [0.42, 1.22, 0.28] }); b.use(MAT.wood, '#7a5a3a'); b.bar([0.42, 0.95, 0.28], [0.44, 1.85, 0.36], 0.012, 4); b.use(MAT.cloth, '#2c7a42', { dust: 0.3 }); b.part(PART.flutter, 0.44, 1.8, 0.36, 0.25, () => b.grid(lod === 2 ? 1 : 7, lod === 2 ? 1 : 3, (u, v) => { const s = u * u; return [0.44 + u * 0.40 - 0.05 * s, 1.50 + v * 0.33 - 0.13 * s * (1.3 - v * 0.5), 0.36 + 0.035 * Math.sin(u * 7 + v * 1.4) * u + 0.03 * u]; }, { two: true })); };
