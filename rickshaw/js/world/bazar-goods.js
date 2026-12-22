// Goods: ready-made models of the things people sell, stamped into shops and
// stalls, plus the recipes for heaps of loose produce. Fruit and vegetables
// are drawn twice: a cheap lumpy heap that is always there, and real single
// pieces laid over it when the player is near.

import { Kit, dim, mixc, rgb, LAYER } from './bazar-kit.js';
import { TAU } from '../core/util.js';

const PLASTIC = ['#c8281e', '#1f57a8', '#e0a91c', '#1d8250', '#d9d4c6', '#d4622a', '#2f86a8', '#b03a6a'];
export const plastic = (rng) => dim(rng.pick(PLASTIC), 0.8 + rng() * 0.25);

/**
 * Loose produce. g: which instanced shape (ball, sliver, fish); r = radius in
 * metres; s = stretch; c = colours; l = surface; gloss.
 */
export const PRODUCE = {
  orange: { g: 'ball', r: 0.038, s: [1, 0.94, 1], c: ['#e8801a', '#ef921f', '#d96f18', '#d99a28'], heap: '#e58420' },
  apple: { g: 'ball', r: 0.038, s: [1, 0.92, 1], c: ['#a81c1c', '#c42a22', '#b8402a', '#c9a045'], heap: '#a82a20' },
  greenapple: { g: 'ball', r: 0.038, s: [1, 0.92, 1], c: ['#93b23c', '#a8c24a', '#b9c860'], heap: '#94ae42' },
  tomato: { g: 'ball', r: 0.034, s: [1.05, 0.82, 1.05], c: ['#c8301a', '#d84424', '#dd6a2a', '#b82a18'], heap: '#c03a20' },
  potato: { g: 'ball', r: 0.033, s: [1.25, 0.86, 1], c: ['#b8945e', '#a88450', '#c4a26c', '#98784a'], heap: '#a88656' },
  onion: { g: 'ball', r: 0.031, s: [1, 0.88, 1], c: ['#98384a', '#842c42', '#b05a58', '#a84a50'], heap: '#8e3c48' },
  garlic: { g: 'ball', r: 0.024, s: [1, 0.85, 1], c: ['#e4dcd0', '#d8cabc', '#dcd0d0'], heap: '#d0c6b8' },
  brinjal: { g: 'ball', r: 0.036, s: [1, 1, 2.5], c: ['#34122f', '#45183f', '#2a0f2a', '#5a2450'], heap: '#36163a' },
  cauli: { g: 'ball', r: 0.082, s: [1, 0.72, 1], c: ['#e8e0c2', '#ddd4b0', '#efe8d0'], l: 'balls', leaf: '#5f8f3c', heap: '#c8c79a' },
  cabbage: { g: 'ball', r: 0.092, s: [1, 0.82, 1], c: ['#a4c272', '#b6cf88', '#8fb35e'], l: 'leafy', heap: '#93b067' },
  pumpkin: { g: 'ball', r: 0.15, s: [1, 0.66, 1], c: ['#b86c26', '#9a7a34', '#c98436', '#6f7a34'], heap: '#a87432' },
  coconut: { g: 'ball', r: 0.10, s: [1, 1.12, 1], c: ['#6a8c36', '#7d9c42', '#8a8a3c', '#577a2e'], heap: '#6c8838' },
  lime: { g: 'ball', r: 0.022, s: [1, 1, 1.1], c: ['#7ea832', '#98bb40', '#b5c44e'], heap: '#84a638' },
  guava: { g: 'ball', r: 0.04, s: [1, 1.05, 1], c: ['#b0c662', '#9cb854', '#c5cf78'], heap: '#a4bb5c' },
  papaya: { g: 'ball', r: 0.062, s: [1, 1, 1.8], c: ['#c58c28', '#8f9834', '#6f8a34', '#d8a03a'], heap: '#a08c34' },
  cucumber: { g: 'ball', r: 0.021, s: [1, 1, 4.2], c: ['#47752c', '#5a8a36', '#6f9a44'], heap: '#4a7430' },
  gourd: { g: 'ball', r: 0.05, s: [1, 1, 3.4], c: ['#a9c274', '#93b262', '#b8cc8a'], heap: '#98b46c' },
  egg: { g: 'ball', r: 0.023, s: [1, 1.28, 1], c: ['#d6ac84', '#e2c4a2', '#c99a70'], heap: '#cfa680' },
  chilli: { g: 'sliver', r: 0.007, s: [1, 1, 9], c: ['#2c7422', '#3a8a2a', '#24601c', '#4c9834'], heap: '#2f7024', layer: 'leafy', k: 2.1 },
  redchilli: { g: 'sliver', r: 0.008, s: [1, 1, 8.5], c: ['#8a160e', '#a42014', '#701008'], heap: '#84160e', layer: 'leafy', k: 2.1 },
  bean: { g: 'sliver', r: 0.007, s: [1, 1, 20], c: ['#5c8f3c', '#6fa24a', '#4b7c30'], heap: '#5a8a3c', layer: 'leafy', k: 1.5 },
  radish: { g: 'sliver', r: 0.021, s: [1, 1, 7.5], c: ['#e6e0d4', '#ded6c8', '#efeae0'], heap: '#d6cfc0', k: 1.2 },
  carrot: { g: 'sliver', r: 0.017, s: [1, 1, 6], c: ['#d65f1c', '#e07428', '#c4521a'], heap: '#cc6220', k: 1.5 },
  spinach: { g: 'sliver', r: 0.03, s: [1.2, 0.5, 5], c: ['#3a7228', '#4a8632', '#2f6022', '#6b9a48'], l: 'leafy', heap: '#3f7430', layer: 'leafy', k: 1.6 },
  rui: { g: 'fish', r: 0.2, s: [1, 1, 1], c: ['#a8a49c', '#8f8d88', '#b9a89c', '#9c9484'], heap: '#8c8a86', k: 1 },
  ilish: { g: 'fish', r: 0.15, s: [0.9, 1.05, 1], c: ['#c3c9cc', '#d3d7d8', '#aab2b8'], heap: '#a8aeb0', k: 1.1 },
  smallfish: { g: 'fish', r: 0.05, s: [1, 1, 1], c: ['#b9bdbd', '#a3a7a4', '#c9c4b4'], heap: '#a4a6a0', k: 1.4 },
  sweet: { g: 'ball', r: 0.022, s: [1, 0.95, 1], c: ['#efe8da', '#f4efe4'], heap: '#e8e0d0' },
  laddu: { g: 'ball', r: 0.024, s: [1, 0.95, 1], c: ['#db8a1c', '#e79a2c'], heap: '#d88a22' },
};

/** Transform a local instance into world space and append it to a flat array of 4x4 column-major matrices. */
function pushInst(out, M, x, y, z, ry, rx, rz, sx, sy, sz) {
  const cy = Math.cos(ry), s_y = Math.sin(ry), cx = Math.cos(rx), s_x = Math.sin(rx), cz = Math.cos(rz), s_z = Math.sin(rz);
  const r = [(cy * cz + s_y * s_x * s_z) * sx, (s_y * s_x * cz - cy * s_z) * sy, s_y * cx * sz, cx * s_z * sx, cx * cz * sy, -s_x * sz, (cy * s_x * s_z - s_y * cz) * sx, (s_y * s_z + cy * s_x * cz) * sy, cy * cx * sz];
  for (let c = 0; c < 3; c++) { for (let i = 0; i < 3; i++) out.push(M[i * 4] * r[c] + M[i * 4 + 1] * r[c + 3] + M[i * 4 + 2] * r[c + 6]); out.push(0); }
  for (let i = 0; i < 3; i++) out.push(M[i * 4] * x + M[i * 4 + 1] * y + M[i * 4 + 2] * z + M[i * 4 + 3]); out.push(1);
}

/**
 * A heap of produce. shape: 'cone' (r across, h high), 'pyramid' (neat stack),
 * 'tray' (flat box, r by rz), 'basket' (dome in a basket).
 * U is the unit being built (bazar-unit.js): U.S gets the cheap heap, U.pile() the single pieces.
 */
export function heap(U, type, shape, x, y, z, r, h, rz = r) {
  const P = PRODUCE[type], { S, D, F, rng } = U, big = P.r * (P.g === 'ball' ? 1 : 1), layer = P.layer || (P.g === 'ball' && P.r < 0.07 ? 'balls' : P.l === 'leafy' ? 'leafy' : 'balls');
  const base = dim(P.heap, 0.8 + rng() * 0.2), mats = [], cols = [], lift = P.g === 'ball' ? big * 0.55 : big * 0.6;
  S.m(layer, base);
  if (shape === 'pyramid') {
    // Square stack: full bottom layer, each layer up one fewer.
    const n = Math.max(3, Math.round(r / big));
    // The core stays a little inside the fruit, whose layers rise by 1.42 radii.
    const c = big * 0.35, x0 = r - big * 0.25, z0 = rz - big * 0.25, y1 = y + big * (n - 1) * 1.42 + big * 0.7;
    S.quad(x - x0, y, z + z0, x + x0, y, z + z0, x + c, y1, z + c, x - c, y1, z + c); S.quad(x + x0, y, z - z0, x - x0, y, z - z0, x - c, y1, z - c, x + c, y1, z - c);
    S.quad(x + x0, y, z + z0, x + x0, y, z - z0, x + c, y1, z - c, x + c, y1, z + c); S.quad(x - x0, y, z - z0, x - x0, y, z + z0, x - c, y1, z + c, x - c, y1, z - c);
    for (let l = 0; l < n; l++) { const m = n - l, y0 = y + big * (0.9 + l * 1.42); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { if (i && j && i < m - 1 && j < m - 1) continue; put(x + (i - (m - 1) / 2) * big * 2.02, y0, z + (j - (m - 1) / 2) * big * 2.02 * (rz / r)); } }
  } else if (shape === 'tray') {
    S.slab(x - r, z - rz, x + r, z + rz, y + h * 0.7, 2, 2);
    const step = big * (P.g === 'fish' ? 1.0 : 1.85), sz = P.g === 'fish' ? big * 0.55 : P.g === 'sliver' ? big * P.s[2] * 1.4 : step * P.s[2];
    for (let a = -r + step / 2; a < r; a += step) for (let b = -rz + sz / 2; b < rz; b += sz) put(x + a + (rng() - 0.5) * big * 0.5, y + h * 0.7 + big * (0.3 + rng() * 0.5), z + b + (rng() - 0.5) * big * 0.5);
  } else {
    // Cone or basket dome: scatter over the surface, evenly by area.
    const dome = shape === 'basket';
    D.borrow(S, () => D.m(layer, base).heap(x, y, z, r * 0.97, h * 0.93, 9, 3, rng, rz * 0.97)); F.borrow(S, () => F.m(layer, base).heap(x, y, z, r * 0.95, h * 0.95, 6, 2, null, rz * 0.95));
    const area = Math.PI * r * rz * (1 + h / r * 0.5), per = P.g === 'fish' ? big * big * 0.5 : P.g === 'sliver' ? P.r * P.r * P.s[2] * 5.5 / (P.k || 1) : big * big * P.s[0] * Math.min(P.s[2], 1.6) * 3.3;
    const n = Math.min(150, Math.round(area / per));
    for (let i = 0; i < n; i++) { const t = Math.sqrt((i + 0.5) / n), a = i * 2.39996 + rng() * 0.5, q = 1 - t; const yy = h * (1 - Math.pow(t, dome ? 2.2 : 1.35)); void q; put(x + Math.cos(a) * t * r * 0.97, y + yy + lift * 0.4, z + Math.sin(a) * t * rz * 0.97); }
  }
  function put(px, py, pz) {
    const k = 0.86 + rng() * 0.26, s = P.s, laid = P.g === 'ball' ? (s[2] > 1.4 ? 1 : 0) : 1;
    const ry = P.g === 'fish' ? Math.PI / 2 * (rng() < 0.5 ? 1 : -1) + (rng() - 0.5) * 0.5 : rng() * TAU, rx = laid ? (rng() - 0.5) * 0.5 : rng() * TAU, rr = P.g === 'fish' ? 1.45 + (rng() - 0.5) * 0.3 : rng() * (laid ? TAU : 1);
    const col = dim(rng.pick(P.c), 0.82 + rng() * 0.28), ly = LAYER[P.l || 'flat'];
    if (P.leaf) { pushInst(mats, S.M, px, py - big * 0.32, pz, ry, 0, 0, big * 1.22 * k, big * 0.78 * k, big * 1.22 * k); cols.push(...dim(P.leaf, 0.8 + rng() * 0.3), LAYER.leafy); }
    pushInst(mats, S.M, px, py, pz, ry, rx, rr, big * s[0] * k, big * s[1] * k, big * s[2] * k);
    cols.push(...col, ly);
  }
  U.pile(P.g, type, mats, cols, x, y + h * 0.5, z);
}

/** Round basket with a heap in it. */
export function basketOf(U, G, type, x, y, z, r = 0.3, h = 0.16) {
  U.S.stamp(G.basket, x, y, z, U.rng() * 6, r / 0.34, dim('#c9b48c', 0.8 + U.rng() * 0.3));
  heap(U, type, 'basket', x, y + 0.17 * (r / 0.34), z, r * 0.94, h);
}

export function createGoods(signs) {
  const T = {}, k = new Kit(4096);
  // Every model comes in two versions: the full one, and a plain one for the
  // far end of the street, either drawn by hand (far) or with fewer sides.
  const make = (id, fn, far) => {
    k.reset(); fn(k); T[id] = k.template(); k.reset(); k.lod = 0.45; (far || fn)(k, true); k.lod = 1;
    T[id].far = k.template();
  };
  const W = '#ffffff';

  make('crate', () => {
    const w = 0.52, h = 0.3, d = 0.36;
    k.m('wood', '#b09468'); k.box(0, 0.01, 0, w - 0.02, 0.015, d - 0.02, 49);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.02), 0.03, h, 0.03, 31);
    for (let i = 0; i < 3; i++) { const y = 0.02 + i * 0.098; k.m('wood', dim('#c0a272', 0.85 + (i % 2) * 0.2)); for (const s of [-1, 1]) { k.box(0, y, s * d / 2, w, 0.072, 0.012, 63); k.box(s * w / 2, y, 0, 0.012, 0.072, d, 63); } }
  }, () => { k.m('wood', '#a88c62'); k.box(0, 0, 0, 0.52, 0.3, 0.36, 31); });
  make('caret', () => { // stackable plastic crate, tinted
    const w = 0.54, h = 0.28, d = 0.38; k.m('flat', W, 0.8);
    k.box(0, 0, 0, w, 0.02, d); for (const s of [-1, 1]) { k.box(0, 0.02, s * (d / 2 - 0.008), w, h - 0.02, 0.016, 63); k.box(s * (w / 2 - 0.008), 0.02, 0, 0.016, h - 0.02, d, 63); }
    k.m('flat', '#f0f0f0'); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.box(-w * 0.36 + i * w * 0.24, 0.02, s * (d / 2 + 0.006), 0.02, h - 0.03, 0.012, 29); k.box(0, h - 0.03, d / 2, w + 0.02, 0.03, 0.03, 63); k.box(0, h - 0.03, -d / 2, w + 0.02, 0.03, 0.03, 63);
  }, () => { k.m('flat', W); k.box(0, 0, 0, 0.54, 0.28, 0.38, 31); });
  make('basket', () => { k.m('weave', W); k.lathe(0, 0, 0, [0.001, 0.005, 0.22, 0, 0.30, 0.09, 0.34, 0.19, 0.355, 0.2, 0.33, 0.2, 0.28, 0.09, 0.2, 0.03, 0.001, 0.03], 11); }, () => { k.m('weave', W); k.lathe(0, 0, 0, [0.22, 0, 0.34, 0.19, 0.2, 0.12], 6); });
  make('bucket', () => { k.m('flat', W, 0.75); k.lathe(0, 0, 0, [0.001, 0.004, 0.112, 0, 0.15, 0.25, 0.163, 0.252, 0.163, 0.272, 0.146, 0.27, 0.105, 0.02, 0.001, 0.02], 10); k.m('metal', '#9a9a9a'); for (let i = 0; i < 6; i++) { const a = Math.PI * i / 6, b = Math.PI * (i + 1) / 6; k.bar(Math.cos(a) * 0.158, 0.255 + Math.sin(a) * 0.055, 0.03 + Math.sin(a) * 0.12, Math.cos(b) * 0.158, 0.255 + Math.sin(b) * 0.055, 0.03 + Math.sin(b) * 0.12, 0.004, 3, 0.004, false); } }, () => { k.m('flat', W); k.cyl(0, 0, 0, 0.112, 0.16, 0.27, 6, 0); });
  make('bucketStack', () => { k.m('flat', W, 0.75); k.lathe(0, 0, 0, [0.112, 0, 0.15, 0.25, 0.163, 0.252, 0.163, 0.275, 0.152, 0.275], 9); for (let i = 1; i < 7; i++) { const y = i * 0.075; k.lathe(0, y, 0, [0.146, 0.2, 0.163, 0.252, 0.163, 0.275, 0.148, 0.275], 9); } k.lathe(0, 0.45, 0, [0.148, 0.274, 0.105, 0.05, 0.001, 0.05], 9); }, () => { k.m('flat', W); k.cyl(0, 0, 0, 0.115, 0.165, 0.27, 6, 0); k.cyl(0, 0.27, 0, 0.152, 0.163, 0.45, 6, 1); });
  make('mug', () => { k.m('flat', W, 0.7); k.lathe(0, 0, 0, [0.001, 0.002, 0.055, 0, 0.066, 0.12, 0.06, 0.12, 0.05, 0.01], 8); k.box(0.085, 0.03, 0, 0.012, 0.07, 0.02, 63); k.box(0.072, 0.09, 0, 0.03, 0.012, 0.02, 63); }, () => { k.m('flat', W); k.box(0, 0, 0, 0.11, 0.12, 0.11, 29); });
  make('jug', () => { k.m('flat', W, 0.7); k.lathe(0, 0, 0, [0.001, 0.002, 0.075, 0, 0.09, 0.08, 0.07, 0.19, 0.08, 0.24, 0.072, 0.24, 0.05, 0.12], 8); k.box(0.12, 0.05, 0, 0.016, 0.14, 0.024, 63); k.box(0.1, 0.18, 0, 0.05, 0.016, 0.024, 63); }, () => { k.m('flat', W); k.box(0, 0, 0, 0.15, 0.24, 0.13, 29); });
  make('stool', () => { k.m('flat', W, 0.75); k.cbox(0, 0.4, 0, 0.29, 0.035, 0.29, 0.02); k.box(0, 0.365, 0, 0.27, 0.036, 0.27, 47); for (const a of [-1, 1]) for (const b of [-1, 1]) k.bar(a * 0.115, 0.38, b * 0.115, a * 0.155, 0, b * 0.155, 0.022, 4, 0.02); k.box(0, 0.18, 0.135, 0.26, 0.025, 0.012, 63); k.box(0, 0.18, -0.135, 0.26, 0.025, 0.012, 63); }, () => { k.m('flat', W); k.box(0, 0.37, 0, 0.29, 0.06, 0.29, 31); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * 0.135, 0, b * 0.135, 0.04, 0.37, 0.04, a * b > 0 ? 5 : 9); });
  make('chair', () => {
    k.m('flat', W, 0.72); k.cbox(0, 0.41, 0, 0.46, 0.03, 0.44, 0.02); for (const a of [-1, 1]) { k.bar(a * 0.19, 0.41, 0.18, a * 0.23, 0, 0.22, 0.026, 5, 0.02); k.bar(a * 0.19, 0.41, -0.18, a * 0.22, 0, -0.24, 0.026, 5, 0.02); k.bar(a * 0.225, 0.42, 0.17, a * 0.245, 0.62, 0.13, 0.02, 4); k.bar(a * 0.245, 0.63, 0.15, a * 0.215, 0.66, -0.23, 0.024, 4); k.bar(a * 0.2, 0.42, -0.2, a * 0.2, 0.84, -0.3, 0.024, 4); }
    k.at(0, 0.44, -0.215, 0, -0.22); for (let i = -2; i <= 2; i++) k.box(i * 0.074, 0.02, 0, 0.05, 0.36, 0.016, 63); k.cbox(0, 0.37, 0, 0.42, 0.07, 0.024, 0.012); k.end();
  }, () => { k.m('flat', W); k.box(0, 0.4, 0, 0.46, 0.04, 0.44, 31); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * 0.21, 0, b * 0.2, 0.045, 0.4, 0.045, a * b > 0 ? 5 : 9); k.at(0, 0.44, -0.215, 0, -0.22); k.box(0, 0, 0, 0.42, 0.44, 0.03, 3); k.end(); for (const a of [-1, 1]) k.box(a * 0.23, 0.62, -0.03, 0.04, 0.03, 0.4, 29); });
  make('jerry', () => { k.m('flat', W, 0.7); k.cbox(0, 0, 0, 0.26, 0.36, 0.17, 0.035); k.box(0.02, 0.4, 0, 0.13, 0.022, 0.03, 63); k.box(-0.04, 0.36, 0, 0.022, 0.05, 0.03, 63); k.box(0.08, 0.36, 0, 0.022, 0.05, 0.03, 63); k.m('flat', '#222'); k.cyl(-0.09, 0.355, 0, 0.026, 0.026, 0.035, 7, 1); }, () => { k.m('flat', W); k.box(0, 0, 0, 0.26, 0.36, 0.17, 31); });
  make('drum', () => { k.m('flat', W, 0.9); k.lathe(0, 0, 0, [0.001, 0.01, 0.28, 0, 0.29, 0.02, 0.28, 0.28, 0.295, 0.3, 0.28, 0.32, 0.28, 0.58, 0.295, 0.6, 0.28, 0.62, 0.29, 0.86, 0.28, 0.88, 0.265, 0.86, 0.001, 0.86], 12); }, () => { k.m('flat', W); k.cyl(0, 0, 0, 0.285, 0.285, 0.87, 8, 1); });
  make('pot', () => { k.m('metal', W); k.lathe(0, 0, 0, [0.001, 0.004, 0.16, 0, 0.215, 0.05, 0.225, 0.13, 0.2, 0.2, 0.22, 0.215, 0.225, 0.225, 0.19, 0.215, 0.2, 0.12, 0.14, 0.02, 0.001, 0.02], 12); });
  make('potLid', () => { k.m('metal', W); k.lathe(0, 0, 0, [0.001, 0.004, 0.2, 0, 0.27, 0.06, 0.285, 0.18, 0.255, 0.27, 0.285, 0.285, 0.285, 0.295, 0.2, 0.32, 0.03, 0.335, 0.02, 0.36, 0.03, 0.375, 0.001, 0.38], 14); });
  make('kolshi', () => { k.m('metal', W); k.lathe(0, 0, 0, [0.001, 0.003, 0.08, 0, 0.17, 0.07, 0.19, 0.15, 0.15, 0.23, 0.07, 0.27, 0.065, 0.31, 0.105, 0.335, 0.095, 0.336, 0.05, 0.29], 12); });
  make('kettle', () => { k.m('metal', '#c9c6be'); k.lathe(0, 0, 0, [0.001, 0.003, 0.11, 0, 0.14, 0.05, 0.125, 0.12, 0.07, 0.16, 0.06, 0.17, 0.02, 0.185, 0.018, 0.21, 0.001, 0.215], 11); k.bar(0.11, 0.06, 0, 0.22, 0.17, 0, 0.022, 6, 0.012); k.m('flat', '#1a1512'); for (let i = 0; i < 5; i++) { const a = 0.35 + i * 0.48, b = a + 0.48; k.bar(Math.cos(a) * 0.1, 0.12 + Math.sin(a) * 0.13, 0, Math.cos(b) * 0.1, 0.12 + Math.sin(b) * 0.13, 0, 0.01, 4, 0.01, false); } }, () => { k.m('metal', '#c9c6be'); k.cyl(0, 0, 0, 0.13, 0.07, 0.16, 6, 1); k.bar(0.1, 0.06, 0, 0.22, 0.17, 0, 0.018, 3); });
  make('gas', () => { k.m('paint', W, 0.8); k.lathe(0, 0, 0, [0.13, 0, 0.13, 0.03, 0.15, 0.05, 0.158, 0.1, 0.158, 0.4, 0.13, 0.47, 0.06, 0.5, 0.001, 0.505], 11); k.m('metal', '#8a8a86'); k.cyl(0, 0.49, 0, 0.02, 0.016, 0.07, 6); k.m('paint', W); for (let i = 0; i < 6; i++) { const a = i * 0.9; k.at(0, 0, 0, a); k.box(0, 0.47, 0.105, 0.085, 0.13, 0.008, 63); k.end(); } }, () => { k.m('paint', W); k.cyl(0, 0, 0, 0.158, 0.13, 0.47, 6, 1); k.box(0, 0.47, 0, 0.14, 0.13, 0.14, 13); });
  make('tyre', () => { k.m('flat', '#1b1a19', 1.6); torus(k, 0.27, 0.075, 14, 6); });
  make('bikeTyre', () => { k.m('flat', '#1d1c1b', 1.6); torus(k, 0.31, 0.022, 18, 4); });
  make('wheel', () => wheel(k, 0.31));
  make('bicycle', () => {
    // Faces +z: front wheel ahead.
    k.at(0, 0.33, 0.52, Math.PI / 2); wheel(k, 0.33); k.end(); k.at(0, 0.33, -0.52, Math.PI / 2); wheel(k, 0.33); k.end();
    k.m('paint', W, 0.6); const b = (a, c, r = 0.016) => k.bar(a[0], a[1], a[2], c[0], c[1], c[2], r, 5, r, false), BB = [0, 0.3, -0.06], SE = [0, 0.82, -0.24], HD = [0, 0.84, 0.3], HL = [0, 0.66, 0.36];
    b(BB, SE); b([0, 0.78, -0.22], HD); b(BB, HL); b(HD, HL, 0.02); for (const s of [-1, 1]) { b([s * 0.03, 0.33, -0.52], [s * 0.02, 0.3, -0.06], 0.01); b([s * 0.03, 0.33, -0.52], [s * 0.02, 0.76, -0.22], 0.009); b([s * 0.045, 0.33, 0.52], [s * 0.03, 0.66, 0.37], 0.012); }
    k.m('metal', '#c4c4c0'); b([-0.28, 0.98, 0.2], [0.28, 0.98, 0.2], 0.012); b([0, 0.84, 0.3], [0, 0.98, 0.27], 0.014); b([-0.1, 0.3, -0.06], [0.1, 0.3, -0.06], 0.014); k.at(0.03, 0.3, -0.06, 0, 0, -Math.PI / 2); k.disc(0, 0, 0, 0.09, 10); k.end();
    k.m('flat', '#1a1512'); k.box(0, 0.85, -0.27, 0.13, 0.06, 0.25); k.bar(-0.28, 0.98, 0.2, -0.27, 0.97, 0.08, 0.016, 5); k.bar(0.28, 0.98, 0.2, 0.27, 0.97, 0.08, 0.016, 5); k.box(0.13, 0.28, 0.02, 0.07, 0.02, 0.05); k.box(-0.13, 0.3, -0.14, 0.07, 0.02, 0.05);
    k.m('metal', '#a8a8a4'); k.box(0, 0.7, -0.56, 0.14, 0.012, 0.34); for (const s of [-1, 1]) { k.bar(s * 0.06, 0.7, -0.66, s * 0.03, 0.34, -0.52, 0.006, 3, 0.006, false); } k.box(0, 0.665, 0.52, 0.05, 0.008, 0.3); k.box(0, 0.665, -0.5, 0.05, 0.008, 0.34);
  }, () => { k.m('flat', '#26221f'); for (const z of [0.52, -0.52]) { k.at(0, 0.33, z, Math.PI / 2); wheel(k, 0.33); k.end(); } k.m('paint', W); const b = (a, c) => k.bar(a[0], a[1], a[2], c[0], c[1], c[2], 0.02, 3, 0.02, false); b([0, 0.3, -0.06], [0, 0.82, -0.24]); b([0, 0.78, -0.22], [0, 0.84, 0.3]); b([0, 0.3, -0.06], [0, 0.66, 0.36]); b([0, 0.33, 0.52], [0, 0.95, 0.25]); b([0, 0.33, -0.52], [0, 0.76, -0.22]); k.m('metal', '#c4c4c0'); b([-0.28, 0.98, 0.2], [0.28, 0.98, 0.2]); k.m('flat', '#1a1512'); k.box(0, 0.85, -0.27, 0.13, 0.06, 0.25, 29); });
  // Printed sack lying on its side, as in the footage: pinched flat seams at both ends.
  const sack = (id, r) => make(id, (_, far) => {
    if (far) { k.m('sign'); k.sheet(3, 3, (u, v, o) => { const t = u * 2 - 1, a = v * Math.PI, e = 1 - Math.pow(Math.abs(t), 4) * 0.9, ca = Math.cos(a); o[0] = t * 0.42; o[1] = 0.03 + Math.sin(a) * 0.23 * e; o[2] = Math.sign(ca) * Math.pow(Math.abs(ca), 0.6) * 0.265; }, r); return; }
    const L = 0.42, w = 0.27, h = 0.125, nu = 10, nv = 6;
    for (const top of [1, 0]) { k.m('sign', top ? '#ffffff' : '#d8d2c4'); k.sheet(nv, nu / 2, (u, v, o) => { const t = u * 2 - 1, a = (top ? v : 1 + v) * Math.PI, e = 1 - Math.pow(Math.abs(t), 5) * 0.94, q = 1 - Math.pow(Math.abs(t), 3) * 0.12, ca = Math.cos(a), sa = Math.sin(a); o[0] = t * L; o[1] = h + sa * h * e * (top ? 1.12 : 1); o[2] = Math.sign(ca) * Math.pow(Math.abs(ca), 0.75) * w * q; }, top ? r : [r[0], r[1], r[0] + (r[2] - r[0]) * 0.05, r[1] + (r[3] - r[1]) * 0.05]); }
  });
  sack('sackRice', signs.sacks[0]); sack('sackFert', signs.sacks[1]);
  make('sackPlain', () => { k.m('cloth', W); k.sheet(5, 10, (u, v, o) => { const t = u * 2 - 1, a = v * TAU, e = 1 - Math.pow(Math.abs(t), 5) * 0.9, ca = Math.cos(a), sa = Math.sin(a); o[0] = t * 0.4; o[1] = 0.12 + sa * 0.12 * e; o[2] = Math.sign(ca) * Math.pow(Math.abs(ca), 0.75) * 0.25; }, null, 0.8, 1.2); }, () => { k.m('cloth', W); k.sheet(4, 3, (u, v, o) => { const t = u * 2 - 1, a = v * Math.PI, e = 1 - Math.pow(Math.abs(t), 4) * 0.9, ca = Math.cos(a); o[0] = t * 0.4; o[1] = 0.02 + Math.sin(a) * 0.23 * e; o[2] = Math.sign(ca) * Math.pow(Math.abs(ca), 0.6) * 0.25; }, null, 0.8, 0.8); });
  // Standing jute sack with a rolled rim, filled afterwards.
  make('sackOpen', () => { k.m('cloth', W); k.lathe(0, 0, 0, [0.001, 0.01, 0.2, 0, 0.245, 0.05, 0.25, 0.22, 0.225, 0.4, 0.235, 0.44, 0.262, 0.47, 0.255, 0.5, 0.225, 0.485, 0.21, 0.43], 11, 1.05, 0.95); }, () => { k.m('cloth', W); k.lathe(0, 0, 0, [0.21, 0, 0.25, 0.2, 0.262, 0.47, 0.21, 0.45], 7); });
  make('sackShut', () => { k.m('cloth', W); k.lathe(0, 0, 0, [0.001, 0.01, 0.21, 0, 0.26, 0.08, 0.265, 0.32, 0.22, 0.52, 0.09, 0.62, 0.05, 0.655, 0.08, 0.72, 0.03, 0.73], 10, 1.08, 0.92); }, () => { k.m('cloth', W); k.lathe(0, 0, 0, [0.22, 0, 0.265, 0.32, 0.09, 0.62, 0.07, 0.72], 7); });
  make('bananas', () => { // one hand hanging from its stalk
    k.m('flat', '#5a5a24'); k.bar(0, 0, 0, 0, -0.42, 0, 0.018, 5);
    for (let l = 0; l < 4; l++) for (let i = 0; i < 8; i++) { const a = i * 0.785 + l * 0.35, c = Math.cos(a), s = Math.sin(a), y = -0.05 - l * 0.105, r1 = 0.075 + l * 0.004; k.m('flat', l === 3 && i % 3 === 0 ? '#9aa83a' : ['#d8b02c', '#e2bd3a', '#cfa024'][i % 3]); k.bar(c * 0.015, y, s * 0.015, c * r1, y - 0.012, s * r1, 0.009, 4, 0.018, false); k.bar(c * r1, y - 0.012, s * r1, c * (r1 + 0.026), y + 0.062, s * (r1 + 0.026), 0.018, 4, 0.006, false); }
  }, () => { k.m('flat', '#c9a42c'); k.ball(0, -0.2, 0, 0.115, 5, 4, 1, 1.75, 1); k.m('flat', '#7c7a30'); k.bar(0, 0, 0, 0, -0.12, 0, 0.016, 3); });
  make('hen', () => { k.m('leafy', W); k.ball(0, 0.15, 0, 0.1, 7, 5, 0.85, 0.85, 1.25); k.ball(0, 0.26, 0.11, 0.042, 6, 4, 1, 1.1, 1.1); k.bar(0, 0.19, 0.07, 0, 0.26, 0.11, 0.04, 5, 0.032, false); k.tri(-0.03, 0.17, -0.1, 0.03, 0.17, -0.1, 0, 0.29, -0.2); k.tri(0.03, 0.17, -0.1, -0.03, 0.17, -0.1, 0, 0.29, -0.2); k.m('flat', '#b8201a'); k.box(0, 0.29, 0.115, 0.01, 0.035, 0.045); k.m('flat', '#d89a2a'); k.bar(0, 0.255, 0.15, 0, 0.245, 0.185, 0.012, 4, 0.002); k.bar(0.03, 0.08, 0, 0.03, 0, 0.01, 0.006, 3); k.bar(-0.03, 0.08, 0, -0.03, 0, 0.01, 0.006, 3); }, () => { k.m('leafy', W); k.ball(0, 0.16, 0, 0.1, 5, 3, 0.85, 0.95, 1.4); k.ball(0, 0.27, 0.12, 0.04, 4, 3); });
  make('cage', () => {
    const w = 0.95, h = 0.5, d = 0.6; k.m('bamboo', '#c8b48c'); for (const a of [-1, 1]) for (const b of [-1, 1]) k.bar(a * w / 2, 0, b * d / 2, a * w / 2, h, b * d / 2, 0.016, 5); for (const y of [0.02, h]) { for (const s of [-1, 1]) { k.bar(-w / 2, y, s * d / 2, w / 2, y, s * d / 2, 0.014, 5); k.bar(s * w / 2, y, -d / 2, s * w / 2, y, d / 2, 0.014, 5); } }
    for (let i = 1; i < 12; i++) for (const s of [-1, 1]) k.bar(-w / 2 + (i / 12) * w, 0, s * d / 2, -w / 2 + (i / 12) * w, h, s * d / 2, 0.006, 3, 0.006, false); for (let i = 1; i < 7; i++) for (const s of [-1, 1]) k.bar(s * w / 2, 0, -d / 2 + (i / 7) * d, s * w / 2, h, -d / 2 + (i / 7) * d, 0.006, 3, 0.006, false); for (let i = 1; i < 8; i++) k.bar(-w / 2 + (i / 8) * w, h, -d / 2, -w / 2 + (i / 8) * w, h, d / 2, 0.008, 3, 0.008, false);
    k.m('wood', '#8a7050'); k.box(0, 0, 0, w, 0.02, d, 49);
  }, () => { k.m('bamboo', '#b8a47c'); for (const y of [0.02, 0.5]) for (const s of [-1, 1]) { k.box(0, y - 0.02, s * 0.3, 0.97, 0.035, 0.03, 17 | (s > 0 ? 1 : 2)); k.box(s * 0.47, y - 0.02, 0, 0.03, 0.035, 0.6, 28); } for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.box(-0.47 + i * 0.235, 0, s * 0.3, 0.025, 0.5, 0.02, 3); });
  make('scale', () => { k.m('paint', '#2a6a8a'); k.cbox(0, 0, 0, 0.26, 0.1, 0.24, 0.02); k.m('metal', '#d0d0cc'); k.box(0, 0.12, 0, 0.3, 0.012, 0.26); k.cyl(0, 0.1, 0, 0.02, 0.02, 0.03, 5); k.m('flat', '#efeadc'); k.at(0, 0.055, 0.121, 0, 0, 0); k.box(0, -0.035, 0, 0.17, 0.07, 0.006, 1); k.end(); }, () => { k.m('paint', '#2a6a8a'); k.box(0, 0, 0, 0.26, 0.1, 0.24, 29); k.m('metal', '#d0d0cc'); k.box(0, 0.12, 0, 0.3, 0.012, 0.26, 16); });
  make('balance', () => { k.m('metal', '#8a8070'); k.bar(-0.3, 0, 0, 0.3, 0, 0, 0.01, 5); k.bar(0, 0, 0, 0, 0.22, 0, 0.006, 4); for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { const a = i * 2.09; k.bar(s * 0.29, 0, 0, s * 0.29 + Math.cos(a) * 0.13, -0.36, Math.sin(a) * 0.13, 0.003, 3, 0.003, false); } k.m('metal', '#b8b0a0'); k.lathe(s * 0.29, -0.4, 0, [0.001, 0.0, 0.09, 0.008, 0.14, 0.04, 0.13, 0.04, 0.08, 0.014, 0.001, 0.01], 10); k.m('metal', '#8a8070'); } }, () => { k.m('metal', '#8a8070'); k.box(0, 0, 0, 0.6, 0.02, 0.02, 3); for (const s of [-1, 1]) k.disc(s * 0.29, -0.39, 0, 0.14, 5); });
  make('stove', () => { k.m('concrete', '#b0835a'); k.lathe(0, 0, 0, [0.3, 0, 0.29, 0.34, 0.22, 0.36, 0.17, 0.33, 0.15, 0.1], 12); k.m('flat', '#0e0b0a'); k.disc(0, 0.12, 0, 0.16, 10); k.box(0, 0, 0.285, 0.18, 0.18, 0.03, 1); }, () => { k.m('concrete', '#b0835a'); k.cyl(0, 0, 0, 0.3, 0.25, 0.35, 6, 1); });
  make('kadai', () => { k.m('flat', '#1f1c1a', 0.9); k.lathe(0, 0, 0, [0.001, 0.0, 0.16, 0.03, 0.29, 0.11, 0.31, 0.12, 0.28, 0.12, 0.15, 0.045, 0.001, 0.03], 13); for (const s of [-1, 1]) { k.bar(s * 0.3, 0.12, -0.05, s * 0.36, 0.15, 0, 0.01, 4); k.bar(s * 0.36, 0.15, 0, s * 0.3, 0.12, 0.05, 0.01, 4); } }, () => { k.m('flat', '#1f1c1a'); k.lathe(0, 0, 0, [0.1, 0, 0.31, 0.12, 0.05, 0.04], 6); });
  make('fan', () => { k.m('metal', '#b8b4a8'); k.bar(0, 0, 0, 0, -0.4, 0, 0.012, 5); k.cyl(0, -0.5, 0, 0.09, 0.11, 0.09, 9); k.m('flat', '#cfcabb'); for (let i = 0; i < 3; i++) { k.at(0, -0.46, 0, i * 2.094); k.at(0.36, 0, 0, 0, 0.12); k.box(0, 0, 0, 0.52, 0.008, 0.13); k.end(); k.end(); } }, () => { k.m('flat', '#cfcabb'); for (let i = 0; i < 3; i++) { k.at(0, -0.46, 0, i * 2.094); k.box(0.36, 0, 0, 0.52, 0.01, 0.13, 32); k.end(); } });
  make('bench', () => { k.m('wood', '#8f7350'); k.box(0, 0.42, 0, 1.5, 0.035, 0.27); for (const s of [-1, 1]) { k.box(s * 0.6, 0, 0.09, 0.05, 0.42, 0.04); k.box(s * 0.6, 0, -0.09, 0.05, 0.42, 0.04); k.box(s * 0.6, 0.12, 0, 0.03, 0.04, 0.16); } }, () => { k.m('wood', '#8f7350'); k.box(0, 0.41, 0, 1.5, 0.045, 0.27, 19); for (const s of [-1, 1]) k.box(s * 0.6, 0, 0, 0.05, 0.42, 0.2, 13); });
  make('table', () => { k.m('wood', '#8a6c48'); k.cbox(0, 0.7, 0, 1.2, 0.045, 0.62, 0.012); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * 0.54, 0, b * 0.25, 0.055, 0.7, 0.055, 15); k.box(0, 0.6, 0.27, 1.1, 0.1, 0.02); k.box(0, 0.6, -0.27, 1.1, 0.1, 0.02); }, () => { k.m('wood', '#8a6c48'); k.box(0, 0.6, 0, 1.2, 0.145, 0.62, 31); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * 0.54, 0, b * 0.25, 0.055, 0.6, 0.055, a * b > 0 ? 5 : 9); });
  make('sewing', () => { k.m('wood', '#7a5836'); k.box(0, 0.7, 0, 0.9, 0.035, 0.42); k.m('flat', '#17181a'); for (const s of [-1, 1]) { k.box(s * 0.32, 0, 0, 0.03, 0.7, 0.34); } k.box(0, 0.12, 0, 0.36, 0.02, 0.26); k.box(-0.02, 0.735, 0, 0.36, 0.035, 0.15); k.box(0.12, 0.77, 0, 0.06, 0.2, 0.08); k.box(-0.04, 0.93, 0, 0.36, 0.07, 0.08); k.box(-0.19, 0.8, 0, 0.05, 0.14, 0.06); k.m('metal', '#a8a49a'); k.at(0.19, 0.92, 0, 0, 0, Math.PI / 2); k.cyl(0, -0.02, 0, 0.075, 0.075, 0.03, 9); k.end(); }, () => { k.m('wood', '#7a5836'); k.box(0, 0.7, 0, 0.9, 0.035, 0.42, 31); k.m('flat', '#17181a'); for (const s of [-1, 1]) k.box(s * 0.32, 0, 0, 0.03, 0.7, 0.34, 12); k.box(0, 0.735, 0, 0.36, 0.26, 0.08, 31); });
  make('coil', () => { k.m('cloth', W); for (let i = 0; i < 4; i++) { k.at(0, 0.03 + i * 0.045, 0, 0, Math.PI / 2); torus(k, 0.19 - (i % 2) * 0.02, 0.026, 11, 4); k.end(); } });
  make('cup', () => { k.m('flat', '#c9b28c', 0.4); k.lathe(0, 0, 0, [0.001, 0.002, 0.022, 0, 0.032, 0.08, 0.029, 0.08], 6); k.m('flat', '#8a4a1c'); k.disc(0, 0.06, 0, 0.028, 6); }, () => { k.m('flat', '#c9b28c'); k.box(0, 0, 0, 0.055, 0.08, 0.055, 17); });
  make('tray', () => { k.m('metal', W); k.lathe(0, 0, 0, [0.001, 0.0, 0.24, 0.0, 0.28, 0.035, 0.27, 0.036, 0.235, 0.01, 0.001, 0.01], 12); }, () => { k.m('metal', W); k.disc(0, 0.025, 0, 0.28, 6); });
  make('broom', () => { k.m('bamboo', '#cbb07a'); k.bar(0, 0.4, 0, 0, 1.15, 0, 0.012, 4); k.m('weave', '#c9a868'); k.cyl(0, 0, 0, 0.09, 0.025, 0.45, 7); }, () => { k.m('weave', '#c9a868'); k.cyl(0, 0, 0, 0.09, 0.02, 0.6, 4, 0); });
  make('mat', () => { k.m('weave', W); k.at(0, 0.09, 0, 0, 0, Math.PI / 2); k.cyl(0, -0.75, 0, 0.09, 0.09, 1.5, 8); k.end(); });

  // Barrel or jar wrapped in an atlas picture.
  T.wrap = (kit, x, y, z, r, h, sides, uv, tint = '#fff') => { kit.m('sign', tint); kit.need((sides + 1) * 2, sides * 6); const b = kit.n; for (let i = 0; i <= sides; i++) { const a = (i / sides) * TAU, c = Math.cos(a), s = Math.sin(a), u = uv[0] + (uv[2] - uv[0]) * (1 - Math.abs(((i / sides) * 2) % 2 - 1)); kit.v(x + c * r, y, z + s * r, c, 0, s, u, uv[1]); kit.v(x + c * r, y + h, z + s * r, c, 0, s, u, uv[3]); } for (let i = 0; i < sides; i++) { const o = b + i * 2; kit.t(o, o + 1, o + 3); kit.t(o, o + 3, o + 2); } };
  return T;
}

function torus(k, R, r, n, m) {
  if (k.lod < 1) { n = Math.max(8, Math.round(n * k.lod)); m = 3; }
  const b = k.n, w = m + 1; k.need((n + 1) * w, n * m * 6);
  for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a); for (let j = 0; j <= m; j++) { const q = (j / m) * TAU, cq = Math.cos(q), sq = Math.sin(q); k.v(c * (R + r * cq), s * (R + r * cq), r * sq, c * cq, s * cq, sq, a * R, q * r); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const o = b + i * w + j; k.t(o, o + w, o + w + 1); k.t(o, o + w + 1, o + 1); }
}
/** Spoked wheel in the xy plane. */
export function wheel(k, R, tyre = 0.02) {
  if (k.lod < 1) { // a flat ring, seen from both sides
    k.m('flat', '#26221f'); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, b = ((i + 1) / 8) * TAU, r = R - tyre * 2.2, q = R + tyre, A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)]; k.quad(A[0] * r, A[1] * r, 0, A[0] * q, A[1] * q, 0, B[0] * q, B[1] * q, 0, B[0] * r, B[1] * r, 0); k.quad(A[0] * q, A[1] * q, 0, A[0] * r, A[1] * r, 0, B[0] * r, B[1] * r, 0, B[0] * q, B[1] * q, 0); }
    return;
  }
  k.m('flat', '#1d1c1b', 1.6); torus(k, R, tyre, 18, 4); k.m('metal', '#b4b2ac'); torus(k, R - tyre * 1.3, tyre * 0.5, 18, 3);
  k.at(0, 0, 0, 0, Math.PI / 2); k.cyl(0, -0.035, 0, 0.022, 0.022, 0.07, 6); k.end();
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; k.bar(Math.cos(a) * 0.02, Math.sin(a) * 0.02, (i % 2 ? 1 : -1) * 0.025, Math.cos(a + 0.12) * (R - 0.02), Math.sin(a + 0.12) * (R - 0.02), 0, 0.0022, 3, 0.0022, false); }
}

/** Low-poly shapes for the instanced produce. */
export function produceShapes() {
  const out = {}, k = new Kit(256);
  k.reset(); k.m('flat', '#fff'); 
  { // Twenty faces with round shading: from the driver's seat that reads as a ball.
    const g = (1 + Math.sqrt(5)) / 2, l = 1 / Math.hypot(1, g), P = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]], b = k.n; k.need(12, 60);
    for (const p of P) k.v(p[0] * l * 1.06, p[1] * l * 1.06, p[2] * l * 1.06, p[0] * l, p[1] * l, p[2] * l, p[0] * l, p[1] * l);
    for (const t of [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1].reduce((a, v, i) => { if (i % 3) a[a.length - 1].push(v); else a.push([v]); return a; }, [])) k.t(b + t[0], b + t[1], b + t[2]);
  }
  out.ball = k.geometry();
  k.reset(); k.m('flat', '#fff'); { const n = 3; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, r = (t) => Math.max(0.05, Math.sin(Math.min(1, t * 1.2 + 0.18) * Math.PI * 0.86)), bend = (t) => Math.sin(t * Math.PI) * 0.9; k.bar(0, bend(a), a * 2 - 1, 0, bend(b), b * 2 - 1, r(a), 3, r(b), false); } } out.sliver = k.geometry();
  // Fish: flattened body, forked tail, length 2 along z before scaling by its radius.
  k.reset(); k.m('flat', '#ffffff', 0.35); { const N = 6, prof = [[-1, 0.03], [-0.8, 0.16], [-0.45, 0.29], [0, 0.33], [0.45, 0.24], [0.78, 0.11], [0.95, 0.07]]; const b = k.n; k.need(prof.length * (N + 1), prof.length * N * 6); prof.forEach(([z, r]) => { for (let i = 0; i <= N; i++) { const a = (i / N) * TAU, c = Math.cos(a), s = Math.sin(a); const belly = s < 0 ? 1.08 : 1; k.c0 = k.c1 = k.c2 = s < -0.2 ? 255 : s > 0.6 ? 120 : 205; k.v(c * r * 0.45, s * r * belly, z, c, s * 0.5, 0, 0, 0); } }); for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < N; i++) { const o = b + j * (N + 1) + i; k.t(o, o + 1, o + N + 2); k.t(o, o + N + 2, o + N + 1); } k.m('flat', '#a8968c'); for (const s of [1, -1]) { k.tri(0.004 * s, 0.05 * s, 0.9, 0.004 * s, 0.3 * s, 1.3, 0.004 * s, 0, 1.08); k.tri(-0.004 * s, 0, 1.08, -0.004 * s, 0.3 * s, 1.3, -0.004 * s, 0.05 * s, 0.9); } } out.fish = k.geometry();
  return out;
}
export { mixc, rgb };
