// Yard and roadside things: haystacks, brick stacks, sacks, tube wells,
// clotheslines, bean trellises, cow sheds, carts. Each recipe takes the build
// context E (see rural.js) and an item { x, z, rot, seed, ... }.
//
// E.S small flat solids and E.M straw lying flat (left out in the distance),
// E.F far solids (always there), E.X far stand-ins (dropped when the near
// chunk exists), E.N near solids, E.C near cut-outs, E.G far cut-outs (straw).

import { TAU, lerp, smooth, noise2, makeRng } from '../core/util.js';
import { LAYER as T, CUT as K, tint, mix3 } from './rural-kit.js';

const UP = [0, 1, 0];
export const P2 = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
export const TIMBER = ['#d8cbb4', '#c6b496', '#b7a588', '#e2d6c0', '#a8967c'];
export const DOORS = ['#8c2f28', '#7a2a24', '#2d5f86', '#2f6b4a', '#6a4630', '#3a7f86', '#a3472f'];
const BRICKS = ['#ecd6c2', '#e2c4aa', '#e8d2be', '#dcb598', '#efe0d0', '#e4c8b2', '#cf9a7e'];

// ------------------------------------------------------------------ loose props (shared shapes)
export function wheel(B, x, y, z, R, sides = 14, axis = 0) {
  B.push(x, y, z, axis);
  // Tyre as a thin ring, rim inside it, and spokes. The axle is local X.
  const ring = (r0, r1, w, L, c) => { for (let i = 0; i < sides; i++) { const [a0, b0] = P2(1, (i / sides) * TAU), [a1, b1] = P2(1, ((i + 1) / sides) * TAU); B.quad(L, [w, a0 * r0, b0 * r0], [w, a0 * r1, b0 * r1], [w, a1 * r1, b1 * r1], [w, a1 * r0, b1 * r0], c); B.quad(L, [-w, a1 * r0, b1 * r0], [-w, a1 * r1, b1 * r1], [-w, a0 * r1, b0 * r1], [-w, a0 * r0, b0 * r0], c); if (r1 === R) B.quad(L, [w, a0 * r1, b0 * r1], [-w, a0 * r1, b0 * r1], [-w, a1 * r1, b1 * r1], [w, a1 * r1, b1 * r1], c); } };
  ring(R * 0.9, R, 0.018, T.smooth, '#35322f'); ring(R * 0.85, R * 0.9, 0.008, T.metal, '#d8d4cc');
  for (let i = 0; i < 9; i++) { const [a, b] = P2(R * 0.87, (i / 9) * TAU), k = i % 2 ? 0.028 : -0.028; B.bar(T.metal, [k, 0, 0], [0, a, b], 0.0035, 3, '#c9c6bf'); }
  B.bar(T.rust, [-0.05, 0, 0], [0.05, 0, 0], 0.024, 5, '#b8a898', 0.024, true);
  B.pop();
}
/** A full 50 kg sack lying on its side: plump in the middle, pinched at the sewn ends. */
const sackShape = (B, col, print, r) => {
  const w = 0.5, l = 0.86, h = 0.23, side = (x, z) => 1 - 0.13 * Math.pow(Math.abs(z), 3) + 0.05 * Math.pow(Math.abs(x * z), 4), bulge = (x, z) => Math.pow(1 - Math.pow(Math.abs(x), 3.2), 0.6) * Math.pow(1 - Math.pow(Math.abs(z), 4), 0.55);
  const up = (u, v) => { const x = u * 2 - 1, z = 1 - v * 2, k = bulge(x, z); return [x * w * 0.5 * side(x, z), h * 0.36 + h * 0.64 * k + 0.012 * Math.sin(z * 9 + x * 3) * k, z * l * 0.5 * side(z, x)]; }, dn = (u, v) => { const x = 1 - u * 2, z = 1 - v * 2, k = bulge(x, z); return [x * w * 0.5 * side(x, z), h * 0.36 * (1 - k), z * l * 0.5 * side(z, x)]; };
  B.sheet(T.tarp, 7, 7, up, col, { uv: (u, v) => [u * 0.6, v] }); B.sheet(T.tarp, 5, 5, dn, col, { uv: (u, v) => [u * 0.6, v] });
  if (print) { const [u0, v0, u1, v1] = r; B.sheet(T.atlas, 5, 5, (u, v) => { const p = up(lerp(0.14, 0.86, u), lerp(0.1, 0.9, v)); p[1] += 0.004; return p; }, col, { uv: (u, v) => [lerp(u0, u1, v), lerp(v0, v1, u)] }); }
};

export function definePool(pool, atlas) {
  const r = atlas.r;
  pool.define('post', (B) => { B.lathe(T.concrete, 0, 0, 0, [[0.05, 0], [0.074, 0.02], [0.074, 0.6], [0.062, 0.625], [0, 0.628]], 10, '#efece2'); });
  // What stays behind: a snapped post with its bars bent, a spill of bricks.
  pool.define('stump', (B) => { B.lathe(T.concrete, 0, -0.3, 0, [[0.076, 0], [0.074, 0.42], [0.05, 0.5], [0.045, 0.46], [0, 0.44]], 9, '#e2dccc', { wob: (a, b) => (b > 0 ? 0.84 + 0.08 * ((a * 7) % 3) : 1) }); for (let k = 0; k < 4; k++) { const a = k * 1.6; B.pipe(T.rust, [[Math.cos(a) * 0.035, 0.08, Math.sin(a) * 0.035], [Math.cos(a) * 0.045 + 0.02, 0.27, Math.sin(a) * 0.045], [Math.cos(a) * 0.05 + 0.09, 0.36 + 0.03 * k, Math.sin(a) * 0.06 + 0.02 * k]], 0.006, 4, '#b98a68'); } });
  pool.define('rubble', (B) => { const r = makeRng(31); B.sheet(T.chips, 12, 3, (u, v) => { const a = u * TAU, q = 1 - v; return [Math.cos(a) * 1.15 * q, 0.16 * (1 - q * q) - 0.03, Math.sin(a) * 0.72 * q]; }, '#fff0e2', { uv: (u, v, p) => [p[0] * 1.9, p[2] * 1.9], flip: true }); for (let i = 0; i < 26; i++) { const a = r() * TAU, q = Math.sqrt(r()); B.push(Math.cos(a) * q * 1.25, 0.12 * (1 - q) + 0.01, Math.sin(a) * q * 0.85, r() * 6, r.range(-0.5, 0.5), r.range(-0.3, 0.3)); B.box(T.smooth, 0, 0.035, 0, 0.115, 0.07, r() < 0.4 ? 0.12 : 0.24, r.pick(BRICKS), 'xXYyzZ'); B.pop(); } });
  pool.define('pot', (B) => B.lathe(T.smooth, 0, 0, 0, [[0, 0.01], [0.09, 0.015], [0.165, 0.09], [0.185, 0.17], [0.15, 0.25], [0.075, 0.295], [0.072, 0.325], [0.105, 0.35], [0.05, 0.3]], 10, '#a5593a'));
  pool.define('jug', (B) => B.lathe(T.metal, 0, 0, 0, [[0, 0.005], [0.09, 0.01], [0.15, 0.08], [0.165, 0.15], [0.12, 0.22], [0.06, 0.25], [0.06, 0.29], [0.09, 0.31], [0.05, 0.27]], 10, '#e6e3dc'));
  pool.define('bucket', (B) => { B.lathe(T.smooth, 0, 0, 0, [[0.105, 0], [0.15, 0.28], [0.165, 0.285], [0.15, 0.29], [0.1, 0.02], [0, 0.02]], 12, '#b32c22'); });
  pool.define('drum', (B) => { B.lathe(T.smooth, 0, 0, 0, [[0, 0], [0.25, 0], [0.28, 0.04], [0.28, 0.28], [0.29, 0.3], [0.28, 0.32], [0.28, 0.58], [0.29, 0.6], [0.28, 0.62], [0.27, 0.86], [0.2, 0.9], [0, 0.9]], 14, '#2d63a3'); });
  pool.define('basket', (B) => { B.lathe(T.beda, 0, 0, 0, [[0.33, 0], [0.35, 0.1], [0.3, 0.28], [0.19, 0.4], [0.09, 0.44]], 13, '#fff8e8', { two: true }); });
  pool.define('tray', (B) => { B.lathe(T.beda, 0, 0, 0, [[0, 0], [0.26, 0.01], [0.385, 0.13], [0.36, 0.13], [0.24, 0.035], [0, 0.03]], 13, '#fff'); });
  pool.define('crate', (B) => { const c = '#d9c7a4'; for (const y of [0.05, 0.16, 0.27]) { for (const z of [-0.2, 0.2]) B.box(T.beam, 0, y, z, 0.6, 0.085, 0.014, c, 'xXYyzZ', true); for (const x of [-0.3, 0.3]) B.box(T.beam, x, y, 0, 0.014, 0.085, 0.4, c, 'xXYyzZ', true); } for (const x of [-0.28, 0.28]) for (const z of [-0.185, 0.185]) B.box(T.beam, x, 0.16, z, 0.035, 0.32, 0.03, c); B.box(T.plank, 0, 0.012, 0, 0.6, 0.02, 0.4, c, 'Yy'); });
  pool.define('stool', (B) => { B.slab(T.beam, 0, 0.36, 0, 0.34, 0.04, 0.28, 0.008, '#b89a72'); B.box(T.beam, 0, 0.36, 0, 0.34, 0.002, 0.28, '#8a7050', 'y'); for (const x of [-0.13, 0.13]) for (const z of [-0.1, 0.1]) B.beam(T.beam, [x * 1.15, 0, z * 1.15], [x, 0.37, z], 0.035, 0.035, '#a98a62', [0, 0, 1], false); });
  pool.define('bench', (B) => { B.slab(T.beam, 0, 0.42, 0, 1.7, 0.045, 0.27, 0.01, '#bfa27a'); B.box(T.beam, 0, 0.418, 0, 1.7, 0.002, 0.27, '#8a7050', 'y'); for (const x of [-0.68, 0.68]) { for (const z of [-0.09, 0.09]) B.beam(T.beam, [x * 1.05, 0, z * 1.25], [x, 0.43, z], 0.05, 0.04, '#a98a62', [1, 0, 0], false); B.beam(T.beam, [x, 0.2, -0.1], [x, 0.2, 0.1], 0.03, 0.04, '#a98a62', UP, false); } });
  pool.define('brick', (B) => B.slab(T.smooth, 0, 0, 0, 0.115, 0.07, 0.24, 0.006, '#d59a7c'));
  pool.define('tyre', (B) => B.lathe(T.smooth, 0, 0, 0, [[0.15, 0.03], [0.17, 0], [0.24, 0], [0.265, 0.03], [0.265, 0.09], [0.24, 0.12], [0.17, 0.12], [0.15, 0.09], [0.15, 0.03]], 14, '#3b3936'));
  pool.define('sack', (B) => sackShape(B, '#fff', true, r('sack0')));
  pool.define('sackB', (B) => sackShape(B, '#fff', true, r('sack1')));
  pool.define('sackG', (B) => sackShape(B, '#cdb98f', false));
  pool.define('pole', (B) => { B.push(0, 0.035, 0); B.bar(T.bamboo, [0, 0, -1.6], [0, 0.01, 1.6], 0.034, 7, '#fff', 0.026, true); B.pop(); });
  pool.define('bicycle', (B) => {
    const c = '#25282c', f = T.paint, R = 0.33;
    wheel(B, 0, R, 0.54, R, 12); wheel(B, 0, R, -0.52, R, 12);
    const bb = [0, 0.29, -0.08], st = [0, 0.78, -0.2], hd = [0, 0.8, 0.36], hb = [0, 0.66, 0.41];
    B.pipe(f, [hd, st, bb, hb], 0.016, 6, c); for (const s of [-0.05, 0.05]) { B.bar(f, [s, R, 0.54], hb, 0.012, 5, c); B.bar(f, [s, R, -0.52], bb, 0.009, 4, c); B.bar(f, [s, R, -0.52], st, 0.009, 4, c); }
    B.bar(T.metal, hd, [0, 0.98, 0.33], 0.013, 5, '#d8d4cc'); B.pipe(T.metal, [[-0.27, 0.97, 0.16], [-0.24, 1.0, 0.3], [0.24, 1.0, 0.3], [0.27, 0.97, 0.16]], 0.012, 5, '#d8d4cc');
    for (const s of [-0.27, 0.27]) B.bar(T.smooth, [s, 0.97, 0.17], [s, 0.96, 0.05], 0.018, 6, '#2a2724', 0.018, true);
    B.lathe(T.smooth, 0, 0.8, -0.21, [[0.02, 0], [0.1, 0.02], [0.11, 0.05], [0.05, 0.085], [0, 0.088]], 8, '#3a2a22', { sx: 0.8, sz: 1.35 });
    B.bar(T.metal, [-0.02, 0.29, -0.08], [0.05, 0.29, -0.08], 0.075, 10, '#8c8479', 0.075, true); B.box(T.metal, 0, 0.7, -0.52, 0.12, 0.012, 0.34, '#b9b3a8', 'xXYyzZ'); // rear carrier
    for (const s of [-1, 1]) B.box(T.smooth, s * 0.11, 0.29 + s * 0.12, -0.08 + s * 0.05, 0.08, 0.02, 0.06, '#2a2724', 'xXYyzZ');
  });
  pool.define('van', (B) => {
    const R = 0.33, c = '#2f6f58', red = '#8f2f2a';
    wheel(B, 0.56, R, -0.55, R, 12); wheel(B, -0.56, R, -0.55, R, 12); wheel(B, 0, R, 1.28, R, 12);
    // Deck of worn planks on a timber frame, painted side boards.
    B.push(0, 0.76, -0.45, 0, 0.03);
    for (let i = 0; i < 7; i++) B.box(T.beam, -0.48 + i * 0.16, 0.02 + (i % 3) * 0.004, 0, 0.152, 0.025, 1.9, ['#bda98c', '#a8957a', '#c8b698', '#9c8a72'][i % 4], 'xXYyzZ', false);
    for (const s of [-1, 1]) { B.box(T.paint, s * 0.55, -0.05, 0, 0.035, 0.13, 1.9, c, 'xXYyzZ'); B.quad(T.atlas, [s * 0.57, -0.11, s * 0.94], [s * 0.57, -0.11, -s * 0.94], [s * 0.57, 0.01, -s * 0.94], [s * 0.57, 0.01, s * 0.94], '#fff', r('vanart')); }
    for (const z of [-0.94, 0.94]) B.box(T.paint, 0, -0.05, z, 1.1, 0.12, 0.035, red, 'xXYyzZ'); for (const z of [-0.4, 0.3]) B.box(T.beam, 0, -0.05, z, 1.06, 0.06, 0.06, '#8a745a', 'yzZ'); B.pop();
    for (const s of [-0.42, 0.42]) { B.bar(T.rust, [s, R, -0.55], [s, 0.7, -0.75], 0.013, 5, '#c0a898'); B.bar(T.rust, [s, R, -0.55], [s, 0.7, -0.35], 0.013, 5, '#c0a898'); } B.bar(T.rust, [-0.56, R, -0.55], [0.56, R, -0.55], 0.016, 6, '#a89888');
    const bb = [0, 0.3, 0.62], st = [0, 0.86, 0.46], hd = [0, 0.86, 1.06], k = '#8f2f2a'; B.pipe(T.paint, [hd, st, bb, [0, 0.72, 1.12]], 0.017, 6, k); B.bar(T.paint, bb, [0, 0.62, -0.4], 0.018, 6, k); for (const s of [-0.055, 0.055]) B.bar(T.paint, [s, R, 1.28], [s * 0.6, 0.72, 1.12], 0.012, 5, k);
    B.bar(T.metal, hd, [0, 1.05, 1.02], 0.013, 5, '#d8d4cc'); B.pipe(T.metal, [[-0.28, 1.03, 0.84], [-0.24, 1.07, 0.99], [0.24, 1.07, 0.99], [0.28, 1.03, 0.84]], 0.012, 5, '#d8d4cc');
    B.lathe(T.smooth, 0, 0.88, 0.45, [[0.02, 0], [0.1, 0.02], [0.11, 0.05], [0.05, 0.085], [0, 0.088]], 8, '#3a2a22', { sx: 0.8, sz: 1.35 });
  });
  for (const [name, canopy, L, cols] of [['boat', false, 6.8, ['#3d3a34', '#6b5a44']], ['boatRoof', true, 9.2, ['#2e2c29', '#5d4c3a']]]) pool.define(name, (B) => boatShape(B, L, canopy, cols));
  pool.define('boatMan', (B) => { boatShape(B, 6.8, false, ['#33302b', '#5d4c3a']); boatman(B); });
}

/** The man poling the boat: seen across the water, never close. */
function boatman(B) {
  const skin = '#6b4630', y = 0.66, z = -2.1; B.push(0, y, z, 0.15);
  B.lathe(T.cloth, 0, 0.12, 0, [[0.15, 0], [0.17, 0.3], [0.15, 0.62], [0.13, 0.7]], 9, '#4a6a8c', { sz: 0.8 }); for (const s of [-1, 1]) B.bar(T.smooth, [s * 0.09, 0, 0.02], [s * 0.08, 0.2, 0], 0.045, 6, skin);
  B.push(0, 0.78, 0, 0, 0.16); B.lathe(T.cloth, 0, 0, 0, [[0.13, 0], [0.16, 0.2], [0.19, 0.42], [0.12, 0.52], [0.05, 0.56]], 9, '#d8d2c2', { sz: 0.68 }); B.lathe(T.smooth, 0, 0.56, 0.02, [[0.045, 0], [0.05, 0.05], [0.09, 0.1], [0.1, 0.18], [0.08, 0.26], [0, 0.29]], 9, skin); B.lathe(T.cloth, 0, 0.74, 0.01, [[0.105, 0], [0.125, 0.04], [0.11, 0.1], [0, 0.12]], 9, '#a8432f');
  B.pipe(T.smooth, [[0.19, 0.44, 0], [0.3, 0.26, 0.16], [0.26, 0.4, 0.36]], 0.04, 6, skin); B.pipe(T.smooth, [[-0.19, 0.44, 0], [-0.24, 0.36, 0.2], [0.18, 0.62, 0.36]], 0.04, 6, skin); B.pop();
  B.bar(T.bamboo, [0.5, -2.6, -0.3], [0.1, 2.6, 0.62], 0.024, 6, '#fff'); B.pop();
}

/** Country boat: a long curved hull, high at both ends, plank deck and a bamboo roof on the bigger ones. */
function boatShape(B, len, canopy, [dark, inner]) {
  const w = len * 0.17, prof = (t) => { const e = Math.abs(t * 2 - 1); return { half: w * Math.pow(Math.max(0, 1 - Math.pow(e, 2.6)), 0.75), gun: 0.46 + 0.72 * Math.pow(e, 2.7), keel: -0.16 + 0.95 * Math.pow(e, 3.4), z: (t - 0.5) * len }; };
  for (const s of [-1, 1]) {
    B.sheet(T.plank, 14, 4, (u, v) => { const p = prof(u), k = Math.pow(v, 0.7); return [s * p.half * k, lerp(p.keel, p.gun, Math.pow(v, 1.7)), p.z]; }, dark, { uv: (u, v) => [v * 0.8, u * len], flip: s > 0 });
    B.sheet(T.plank, 14, 2, (u, v) => { const p = prof(u), k = Math.pow(0.45 + v * 0.55, 0.7); return [s * p.half * k * 0.94, lerp(p.keel, p.gun, Math.pow(0.45 + v * 0.55, 1.7)) + 0.03, p.z]; }, inner, { uv: (u, v) => [v * 0.6, u * len], flip: s < 0 });
    for (let i = 0; i < 12; i++) { const a = prof(i / 12), b = prof((i + 1) / 12); B.beam(T.beam, [s * a.half, a.gun + 0.02, a.z], [s * b.half, b.gun + 0.02, b.z], 0.06, 0.045, '#75654f', UP, false); }
  }
  B.sheet(T.plank, 1, 12, (u, v) => { const t = 0.08 + v * 0.84, p = prof(t); return [(u - 0.5) * 2 * p.half * 0.8, Math.max(0.27, p.gun - 0.2), p.z]; }, '#a08a6a', { uv: (u, v) => [u * 1.2, v * len], flip: true });
  for (const t of [0.24, 0.76]) { const p = prof(t); B.box(T.beam, 0, p.gun - 0.03, p.z, p.half * 1.9, 0.045, 0.2, '#9c8462', 'xXYyzZ', true); }
  if (canopy) {
    const R = w * 0.92, H = 1.02, l = len * 0.36;
    B.sheet(T.beda, 10, 4, (u, v) => { const a = (u - 0.5) * Math.PI * 1.02; return [Math.sin(a) * R, 0.42 + Math.cos(a) * H, (v - 0.5) * l - 0.3]; }, '#cbb894', { uv: (u, v) => [u * 3, v * l], two: true, flip: true });
    for (const z of [-0.5, -0.17, 0.17, 0.5]) { const pts = []; for (let i = 0; i <= 8; i++) { const a = (i / 8 - 0.5) * Math.PI * 1.02; pts.push([Math.sin(a) * (R + 0.02), 0.42 + Math.cos(a) * (H + 0.02), z * l - 0.3]); } B.pipe(T.bamboo, pts, 0.022, 4, '#e8dcc0'); }
  }
  B.bar(T.bamboo, [0.35, 0.62, -len * 0.3], [0.2, 0.75, len * 0.34], 0.026, 5, '#fff'); // pole laid along the deck
  B.beam(T.beam, [0, 0.95, -len * 0.4], [0.25, -0.35, -len * 0.55], 0.16, 0.03, '#5f5446', [0, 0, 1]); // steering oar
}

// ------------------------------------------------------------------ straw
/** Rounded haystack: straw combed down the sides, tufts breaking the outline, golden apron at the foot. */
export function haystack(E, it, r) {
  const { x, z } = it, R = it.r, H = it.h, long = it.long || 1, g = E.low(x, z, R * 0.8, it.rot), G = E.G, C = E.C, k = r.range(0.95, 1.15), r0 = r.range(0.5, 0.72), warm = r.pick(['#f4ead2', '#e0d2b4', '#fff8e6', '#d4c4a4']);
  const mg = G.mark(), mc = C.mark();
  const lump = (a, v) => 1 + (noise2(Math.cos(a) * 1.7 + it.seed % 97, Math.sin(a) * 1.7 + v * 2.1, 5) - 0.5) * 0.42 + (noise2(Math.cos(a) * 5 + 9, Math.sin(a) * 5 + v * 6, 8) - 0.5) * 0.08;
  const sq = r.range(1.9, 2.7), waist = r.range(0.92, 1.02), prof = (v) => (v < 0.3 ? lerp(waist, 1, Math.sin((v / 0.3) * Math.PI * 0.5)) : Math.pow(Math.max(0, 1 - Math.pow((v - 0.3) / 0.7, sq)), r0));
  const pt = (u, v) => { const a = u * TAU, l = lump(a, v), q = R * prof(v) * l; return [Math.cos(a) * q, v * H * (0.97 + 0.05 * l) - 0.12, Math.sin(a) * q * long]; };
  G.push(x, g, z, it.rot); G.gy = -1e4;
  const nu = E.q.mobile ? 15 : 20, nv = E.q.mobile ? 8 : 9;
  G.sheet(K.straw, nu, nv, pt, tint(warm, k), { uv: (u, v) => [v * H * 0.72 + 0.03 * Math.sin(u * 40), u * R * long * 4.1], flip: true, sh: (u, v) => 0.74 + 0.26 * smooth(0, 0.4, v) });
  // Loose straw lying around the foot.
  const lift = (dx, dz) => { const p = G.world(dx, 0, dz); return (p[0] || p[2] ? E.h(p[0], p[2]) : g) - g + 0.05; };
  G.sheet(K.straw, 12, 3, (u, v) => { const a = u * TAU, q = R * lerp(0.7, 1.5 + 0.3 * Math.sin(a * 3 + it.seed), v), px = Math.cos(a) * q, pz = Math.sin(a) * q * lerp(long, (long + 1) / 2, v); return [px, lift(px, pz) + 0.14 * (1 - v) * (1 - v), pz]; }, tint('#fff4dc'), { uv: (u, v) => [u * 5 + v, v * 1.3], par: (u, v) => v * v * 1.02, up: 0.4 });
  G.pop();
  C.push(x, g, z, it.rot);
  // Tufts: hanging straws that catch the light and hide the smooth outline.
  const n = Math.round(R * long * H * (E.q.mobile ? 9 : 17));
  for (let i = 0; i < n; i++) {
    const u = r(), v = Math.pow(r(), 1.25) * 0.97, p = pt(u, v), q = pt(u, Math.min(1, v + 0.06)), a = u * TAU, ox = Math.cos(a), oz = Math.sin(a), l = r.range(0.45, 0.8), w = r.range(0.28, 0.5), out = r.range(0.03, 0.13) + (v < 0.15 ? 0.1 : 0), sx = -oz * w * 0.5, sz = ox * w * 0.5, tw = r.range(-0.3, 0.3);
    const dn = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], dl = Math.hypot(...dn) || 1; const f = l / dl;
    const A = [p[0] - dn[0] * f * 0.4, p[1] - dn[1] * f * 0.4, p[2] - dn[2] * f * 0.4], B = [p[0] + dn[0] * f * 0.6 + ox * out + sx * tw, p[1] + dn[1] * f * 0.6, p[2] + dn[2] * f * 0.6 + oz * out + sz * tw];
    card(C, A, B, [sx, 0, sz], r, tint(r.pick(['#fff4dc', '#f0e2c2', '#ffffff', '#d8c8a4']), k * r.range(0.85, 1.15)), [ox, 0.35 + v * 0.8, oz]);
  }
  C.pop();
  const c = E.solid({ x, z, ...(long > 1.25 ? { hx: R * 0.88, hz: R * long * 0.88, rot: it.rot } : { r: R * 0.9 }), y0: g - 0.5, y1: g + H * 0.86, mat: 'hay', soft: 5, bounce: 0 });
  // Ploughing through at speed knocks the stack down into a heap.
  if (c) E.onSoft(c, it, G.since(mg), g);
  if (E.near) E.slumpNear(it, C.since(mc));
  if (r.chance(0.5)) { const m = E.N.mark(); E.N.bar(T.bamboo, [x, g + H * 0.8, z], [x + 0.06, g + H + r.range(0.3, 0.8), z + 0.04], 0.032, 6, '#fff'); if (E.near) E.slumpNear(it, E.N.since(m)); }
}

/** One straw card between two points; s = half-width vector. Uses a random quarter of the card sheet. */
export function card(C, a, b, s, r, col, n, thin = false) {
  const k = thin ? 3 : Math.floor(r() * 3), u0 = (k % 2) * 0.5 + 0.012, v0 = (k >> 1) * 0.5 + 0.012, u1 = u0 + 0.476, v1 = v0 + 0.476, f = r() < 0.5, U0 = f ? u1 : u0, U1 = f ? u0 : u1;
  C.par = 0.42;
  const i = C.vert(K.card, a[0] - s[0], a[1] - s[1], a[2] - s[2], n[0], n[1], n[2], U0, v0, col); C.vert(K.card, a[0] + s[0], a[1] + s[1], a[2] + s[2], n[0], n[1], n[2], U0, v1, col);
  C.vert(K.card, b[0] + s[0], b[1] + s[1], b[2] + s[2], n[0], n[1], n[2], U1, v1, col); C.vert(K.card, b[0] - s[0], b[1] - s[1], b[2] - s[2], n[0], n[1], n[2], U1, v0, col);
  C.face(i, i + 1, i + 2, i + 3); C.par = 0;
}

/** Straw thrown down in a yard to dry, or left beside a stack. */
export function strawPatch(E, it, r) {
  const { x, z, r: R } = it, n = 12, G = E.M, y = (dx, dz) => E.h(x + dx, z + dz), warm = r.pick(['#ffffff', '#f6ecd4', '#e6d8b8']), sq = r.range(0.6, 0.95);
  const edge = (a) => R * (0.8 + 0.34 * noise2(Math.cos(a) * 2 + it.seed % 89, Math.sin(a) * 2, 3));
  G.sheet(K.straw, n, 5, (u, v) => { const a = u * TAU, q = edge(a) * v, dx = Math.cos(a) * q, dz = Math.sin(a) * q * sq; return [x + dx, y(dx, dz) + 0.045 + (1 - v * v) * (it.h || 0.1) * (0.6 + 0.8 * noise2(dx * 1.5, dz * 1.5, 4)), z + dz]; }, warm, { uv: (u, v, p) => [p[0] * 0.66 + p[2] * 0.2, p[2] * 0.66], par: (u, v) => smooth(0.55, 1, v) * 1.02, up: 0.3 });
  for (let i = 0; i < R * R * 5; i++) { const a = r() * TAU, q = Math.sqrt(r()) * edge(a) * 1.12, dx = Math.cos(a) * q, dz = Math.sin(a) * q * sq; tuft(E, x + dx, z + dz, r, warm, (it.h || 0.1) * 0.6); }
}
/** A shaggy handful of straw on the ground: a card leaning a little out of the mat. */
export function tuft(E, x, z, r, warm, lift = 0.05, flat = false, dir = null) {
  if (!E.near) { r(); r(); r(); r(); r(); return; }
  const a = dir === null ? r() * TAU : dir + r.gauss() * 0.35, l = r.range(0.34, 0.62), w = r.range(0.14, 0.27), dx = Math.sin(a), dz = Math.cos(a), t = flat ? 0.004 : r.range(0.02, 0.15), y0 = E.h(x - dx * l, z - dz * l) + 0.035 + lift * (flat ? 0 : 1), y1 = E.h(x + dx * l, z + dz * l) + 0.045 + lift * (flat ? 0 : 0.8) + t;
  card(E.C, [x - dx * l, y0, z - dz * l], [x + dx * l, y1, z + dz * l], [dz * w, 0, -dx * w], r, tint(warm, r.range(0.75, 1.2)), [dx * 0.12, 1, dz * 0.12], flat && r() < 0.6);
}

/** Heap under a tarpaulin with bricks holding the corners down. */
export function tarpHeap(E, it, r) {
  const { x, z, rot } = it, w = r.range(1.5, 2.3), d = r.range(1.1, 1.7), h = r.range(0.8, 1.35), g = E.low(x, z, 1, rot), col = r.pick(['#5b93ad', '#4a86a4', '#c98452', '#5f9a94', '#4f8aa8', '#d6d3c8']);
  const F = E.F, G = E.G; F.push(x, g, z, rot); F.gy = g;
  // The sheet drapes over the lumps: broad shoulders, folds that open towards the hem, a corner or two pulled out.
  const sd = it.seed % 71, f = (u, v) => {
    const a = u * TAU, ca = Math.cos(a), sa = Math.sin(a), lump = noise2(ca * v * 1.3 + sd, sa * v * 1.3, 6), hem = smooth(0.45, 1, v), fold = Math.sin(a * 9 + sd + 2 * noise2(ca * 2, sa * 2 + sd, 8)) * 0.5 + Math.sin(a * 17 + sd * 2) * 0.25;
    const e = 1 + 0.10 * Math.pow(Math.abs(Math.cos(a * 2)), 3) * hem + 0.06 * fold * hem, k = v * e, c = Math.pow(Math.max(0, 1 - Math.pow(v, 2.6)), 0.62);
    return [ca * w * k, h * c * (0.84 + 0.32 * lump) + 0.05 + 0.05 * fold * hem * c, sa * d * k];
  };
  F.sheet(T.tarp, 28, 7, f, (u, v) => tint(col, 0.86 + 0.2 * noise2(u * 9, v * 4 + sd, 7) - 0.14 * smooth(0.8, 1, v)), { uv: (u, v, p) => [p[0] + p[1] * 0.3, p[2] - p[1] * 0.4] });
  F.pop();
  for (let i = 0; i < 5; i++) { const a = r() * TAU, q = f(a / TAU, 0.9); E.N.push(x, g, z, rot).push(q[0], q[1], q[2], r() * 3); E.N.slab(T.smooth, 0, 0, 0, 0.115, 0.07, 0.24, 0.006, r.pick(BRICKS)); E.N.pop().pop(); }
  // Straw showing under the edge.
  G.push(x, g, z, rot); G.sheet(K.straw, 14, 2, (u, v) => { const a = u * TAU, q = 0.86 + v * 0.42; return [Math.cos(a) * w * q, 0.24 * (1 - v) + 0.04, Math.sin(a) * d * q]; }, '#fff4dc', { uv: (u, v) => [u * 6, v * 0.6], par: (u, v) => v * v, up: 0.3 }); G.pop();
  E.solid({ x, z, hx: w * 0.8, hz: d * 0.8, rot, y0: g - 0.5, y1: g + h * 0.8, mat: 'hay', soft: 3.5 });
}

/** Plastic sheet spread with paddy, chillies or brown pulses drying in the sun. */
export function grainSheet(E, it, r) {
  const { x, z, rot } = it, w = it.w || r.range(2, 3), d = it.d || r.range(1.5, 2.2), col = r.pick(['#e8e4da', '#d9854a', '#e8e4da', '#3f86ad', '#c9b26a']), crop = r.pick([['#ffffff', T.grain], ['#ffffff', T.grain], ['#94493a', T.grain], ['#a8886a', T.grain]]), B = E.S;
  const at = (u, v, k, lift) => { const lx = (u - 0.5) * w * k, lz = (v - 0.5) * d * k, c = Math.cos(rot), s = Math.sin(rot), X = x + lx * c + lz * s, Z = z - lx * s + lz * c; return [X, E.h(X, Z) + 0.045 + lift, Z]; };
  B.gy = -1e4;
  B.sheet(T.tarp, 6, 5, (u, v) => { const e = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2, j = noise2(u * 7 + it.seed % 53, v * 7, 2); return at(u + (j - 0.5) * 0.05, v, 1.12, smooth(0.86, 1, e) * (0.05 + 0.12 * j)); }, col, { uv: (u, v) => [u * w, v * d], flip: true });
  B.sheet(crop[1], 9, 8, (u, v) => { const e = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2; const j = noise2(u * 5 + it.seed % 47, v * 5, 6), p = at(0.5 + (u - 0.5) * (0.86 + 0.16 * j), 0.5 + (v - 0.5) * (0.84 + 0.18 * j), 0.97, 0.03 + 0.03 * (1 - e) + 0.02 * j - smooth(0.8, 1, e) * 0.04); return p; }, crop[0], { uv: (u, v) => [u * w, v * d], flip: true });
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = at(u, v, 1.08, 0.02); E.N.push(p[0], p[1], p[2], r() * 3); E.N.slab(T.smooth, 0, 0, 0, 0.115, 0.07, 0.24, 0.006, r.pick(BRICKS)); E.N.pop(); }
}

// ------------------------------------------------------------------ stacks, heaps, building material
/** Neat stack of new bricks, some pushed out of line. Knocked over by a good hit. */
export function brickStack(E, it, r) {
  // Whole bricks only, so the ones modelled on top line up with those in the texture.
  const { x, z, rot } = it, bw = 0.125, rh = 0.078125, L = Math.round((it.w || r.range(1.6, 3)) / bw) * bw, D = Math.round((it.d || r.range(0.75, 1)) / bw) * bw, rows = it.rows || r.int(9, 17), h = rows * rh, g = E.low(x, z, 0.8, rot), B = E.N, X = E.X, old = 1 - (it.tone || 0) * 0.45;
  const core = (C) => { const c = tint('#fff', old); for (const [w, off, ry] of [[L, D / 2, 0], [L, D / 2, Math.PI], [D, L / 2, Math.PI / 2], [D, L / 2, -Math.PI / 2]]) { C.push(0, 0, 0, ry); const u = Math.floor((ry + 4) * 3) * bw; C.quad(T.stack, [-w / 2, -rh * 2, off], [w / 2, -rh * 2, off], [w / 2, h, off], [-w / 2, h, off], c, [u, 0, u + w, h + rh * 2]); C.pop(); } C.quad(T.stack, [-L / 2, h, D / 2], [L / 2, h, D / 2], [L / 2, h, -D / 2], [-L / 2, h, -D / 2], c, [0, 0, L, D]); };
  X.push(x, g, z, rot); X.gy = g; const mx = X.mark(); core(X); const rx = X.since(mx); X.pop();
  B.push(x, g, z, rot); B.gy = g; const m = B.mark(); core(B);
  const n = E.q.mobile ? 0.06 : 0.1;
  for (const [w, off, ry] of [[L, D / 2, 0], [L, D / 2, Math.PI], [D, L / 2, Math.PI / 2], [D, L / 2, -Math.PI / 2]]) {
    B.push(0, 0, 0, ry); const nx = Math.round(w / bw);
    for (let j = 0; j < rows; j++) for (let i = 0; i < nx; i++) if (r() < n) { const o = r.range(0.012, 0.045); B.box(T.smooth, -w / 2 + (i + 0.5) * bw, (j + 0.5) * rh, off + o / 2, bw - 0.012, rh - 0.009, o, tint(r.pick(BRICKS), r.range(0.85, 1.05) * old), 'xXYZ'); }
    B.pop();
  }
  for (let i = 0; i < L * 4; i++) { B.push((r() - 0.5) * (L - 0.2), h, (r() - 0.5) * (D - 0.25), r() < 0.7 ? 0 : r() * 3); B.box(T.smooth, 0, 0.034, 0, 0.115, 0.068, 0.24, tint(r.pick(BRICKS), r.range(0.85, 1.05) * old), 'xXYzZ'); B.pop(); }
  const range = B.since(m); B.pop();
  E.brk({ x, z, hx: L / 2, hz: D / 2, rot, y0: g - 0.5, y1: g + h, mat: 'brick', breakable: 3600 }, it, [range, E.farRange(it, rx)], (info) => {
    for (let i = 0; i < (E.q.mobile ? 5 : 11); i++) { const a = r() * TAU, q = r() * 0.5; E.toss('brick', x + Math.cos(a) * q * L, g + 0.1 + r() * h * 0.8, z + Math.sin(a) * q, info, 2.6); }
  }, 0, { name: 'rubble', x, y: g, z, rot });
}

/** Sacks of fertiliser and cement piled up, red print showing. Loose: they tumble when hit. */
export function sackPile(E, it, r) {
  const { x, z, rot } = it, n = it.n || r.int(3, 6), kind = r.pick(['sack', 'sackB', 'sack', 'sackG']), c = Math.cos(rot), s = Math.sin(rot);
  let k = 0;
  for (let row = 0; k < n; row++) for (let i = 0; i < Math.max(1, 3 - row) && k < n; i++, k++) { const lx = (i - (2 - row) / 2) * 0.54 + (r() - 0.5) * 0.08, lz = (r() - 0.5) * 0.16, X = x + lx * c + lz * s, Z = z - lx * s + lz * c; E.loose(kind, X, E.h(X, Z) + row * 0.2, Z, rot + (r() - 0.5) * 0.35, { hx: 0.25, hy: 0.1, hz: 0.42, mass: 34, mat: 'cloth', friction: 0.9, bounce: 0.02 }); }
}

export function firewood(E, it, r) {
  const { x, z, rot } = it, g = E.low(x, z, 0.6, rot), B = E.N; B.push(x, g, z, rot); B.gy = g; const m = B.mark();
  for (let k = 0; k < 4; k++) for (let i = 0; i < 7 - k; i++) { const y = 0.05 + k * 0.095, zz = (i - (6 - k) / 2) * 0.105 + (r() - 0.5) * 0.03, l = r.range(0.42, 0.7); B.bar(T.beam, [-l, y + (r() - 0.5) * 0.03, zz], [l, y + (r() - 0.5) * 0.04, zz + (r() - 0.5) * 0.08], r.range(0.03, 0.05), 5, tint(r.pick(TIMBER), r.range(0.6, 0.95)), r.range(0.025, 0.045), true); }
  const rg = B.since(m); B.pop();
  E.brk({ x, z, hx: 0.6, hz: 0.38, rot, y0: g - 0.3, y1: g + 0.42, mat: 'wood', breakable: 900 }, it, [rg]);
}

/** Bamboo poles leaning together against a cross-pole. */
export function bambooRack(E, it, r) {
  const { x, z, rot } = it, g = E.low(x, z, 0.8, rot), B = E.N; B.push(x, g, z, rot); B.gy = g; const m = B.mark();
  B.bar(T.bamboo, [-1, 0, 0], [-0.95, 1.9, 0.05], 0.045, 6, '#fff', 0.038, true); B.bar(T.bamboo, [1, 0, 0], [0.95, 1.85, -0.03], 0.045, 6, '#fff', 0.038, true); B.bar(T.bamboo, [-1.25, 1.75, 0.03], [1.25, 1.7, 0.03], 0.04, 6, '#fff');
  const n = r.int(8, 15); for (let i = 0; i < n; i++) { const px = -0.9 + (1.8 * i) / n + (r() - 0.5) * 0.12, l = r.range(3, 4.6), t = r.range(0.28, 0.42), s = r() < 0.75 ? 1 : -1; B.bar(T.bamboo, [px + (r() - 0.5) * 0.3, 0, s * 0.75], [px + (r() - 0.5) * 0.5, l * Math.cos(t), s * 0.75 - s * l * Math.sin(t)], r.range(0.028, 0.042), 5, tint(r.pick(['#ffffff', '#e6dfc4', '#cfd4a8', '#d8c8a0'])), 0.02, true); }
  const rg = B.since(m); B.pop();
  E.brk({ x, z, hx: 1.1, hz: 0.7, rot, y0: g - 0.3, y1: g + 2.2, mat: 'bamboo', breakable: 700 }, it, [rg], (info) => { for (let i = 0; i < 4; i++) E.toss('pole', x + (r() - 0.5) * 1.6, g + 0.5 + r(), z + (r() - 0.5), info, 9); });
}

/** Small heaps of broken brick, sand or soil beside the road (low: wheels just bump over their edge). */
export function heap(E, it, r) {
  const { x, z } = it, R = it.r, H = it.h, L = { chips: T.chips, sand: T.sand, soil: T.dung, clay: T.mud }[it.mat], col = { chips: '#f4dcd0', sand: '#fff', soil: '#e8cdb0', clay: '#c9b6a0' }[it.mat], F = E.F, g = E.low(x, z, R * 0.7, 0);
  const lift = (dx, dz) => E.h(x + dx, z + dz);
  F.gy = -1e4;
  F.sheet(L, 14, 5, (u, v) => { const a = u * TAU, q = v * R * (0.85 + 0.3 * noise2(Math.cos(a) * 1.6 + it.seed % 61, Math.sin(a) * 1.6, 7)), dx = Math.cos(a) * q, dz = Math.sin(a) * q, k = Math.max(0, 1 - v), y = lift(dx, dz) + H * (Math.pow(k, 1.15) * 1.05 - 0.12 * k * k) * (0.85 + 0.35 * noise2(dx * 1.3, dz * 1.3, 9)) - (v > 0.99 ? 0.06 : 0); return [x + dx, y, z + dz]; }, col, { uv: (u, v, p) => (it.mat === 'sand' ? [u * 6, v * R] : [p[0], p[2]]) });
  if (it.mat === 'chips') for (let i = 0; i < 16; i++) { const a = r() * TAU, q = R * r.range(0.75, 1.35), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q; E.N.push(px, E.h(px, pz) + 0.01, pz, r() * 3, r(), r()); const s = r.range(0.03, 0.08); E.N.box(T.smooth, 0, s / 2, 0, s * 1.5, s, s, r.pick(BRICKS)); E.N.pop(); }
  E.solid({ x, z, r: R * 0.6, y0: g - 0.5, y1: g + H * 0.6, mat: it.mat === 'chips' ? 'brick' : 'clay', soft: 2.6 });
}

// ------------------------------------------------------------------ yard life
export function tubewell(E, it, r) {
  const { x, z, rot } = it, g = E.h(x, z), B = E.N, c = r.pick(['#2d4a3c', '#2f4d66', '#3b3a36', '#6a3a2c']); B.push(x, g, z, rot); B.gy = g;
  B.slab(T.concrete, 0, -0.25, 0.25, 1.5, 0.33, 1.7, 0.03, '#d8d3c6'); for (const [a, b, w, d] of [[-0.7, 0.25, 0.09, 1.7], [0.7, 0.25, 0.09, 1.7], [0, -0.56, 1.5, 0.09]]) B.slab(T.concrete, a, 0.05, b, w, 0.11, d, 0.02, '#cfc9ba'); B.slab(T.concrete, 0, -0.1, 1.5, 0.22, 0.14, 0.9, 0.02, '#b8b2a2');
  const mp = B.mark();
  B.lathe(T.paint, 0, 0.06, 0, [[0.11, 0], [0.11, 0.03], [0.045, 0.05], [0.045, 0.42], [0.09, 0.45], [0.095, 0.5], [0.075, 0.52], [0.078, 0.86], [0.1, 0.88], [0.1, 0.93], [0.035, 0.96], [0.03, 1.0]], 8, c);
  B.pipe(T.paint, [[0, 0.72, 0.05], [0, 0.73, 0.2], [0, 0.66, 0.3], [0, 0.58, 0.31]], 0.034, 7, c); B.beam(T.paint, [0, 0.98, -0.02], [0, 1.16, -0.1], 0.03, 0.05, c); B.pipe(T.metal, [[0, 1.12, 0.06], [0, 1.16, -0.1], [0, 1.02, -0.42], [0, 0.78, -0.66]], 0.017, 6, '#c9c2b6'); B.bar(T.metal, [0, 1.12, 0.05], [0, 0.94, 0.0], 0.012, 5, '#c9c2b6');
  const rg = B.since(mp); B.pop();
  E.brk({ x, z, r: 0.17, y0: g - 0.3, y1: g + 1.1, mat: 'metal', breakable: 5200 }, it, [rg]);
  E.loose(r.pick(['bucket', 'jug']), ...at3(E, x, z, rot, 0.1, 0.42, 0.13), r() * 3, { hx: 0.14, hy: 0.15, hz: 0.14, mass: 3, mat: 'metal' });
}
const at3 = (E, x, z, rot, lx, lz, lift = 0) => { const c = Math.cos(rot), s = Math.sin(rot), X = x + lx * c + lz * s, Z = z - lx * s + lz * c; return [X, E.h(X, Z) + lift, Z]; };

/** Twin-mouth clay stove under a lean-to scrap of tin, with pots standing by. */
export function stove(E, it, r) {
  const { x, z, rot } = it, g = E.h(x, z), B = E.N; B.push(x, g, z, rot); B.gy = g;
  B.sheet(T.mud, 12, 5, (u, v) => { const a = u * TAU, q = 1 - v, k = Math.pow(Math.max(0, 1 - Math.pow(q, 3)), 0.6); let h = 0.3 * k; const px = Math.cos(a) * 0.62 * q, pz = Math.sin(a) * 0.36 * q; for (const o of [-0.26, 0.26]) if (Math.hypot(px - o, pz) < 0.15) h = 0.12; return [px, h - 0.02, pz]; }, '#c9a88a', { uv: (u, v, p) => [p[0], p[2]], flip: true });
  for (const o of [-0.26, 0.26]) { B.lathe(T.smooth, o, 0.24, 0, [[0.12, 0.02], [0.15, 0.1], [0.165, 0.09]], 8, '#3a2f28', { two: true }); }
  B.lathe(T.smooth, 0.26, 0.33, 0, [[0.05, 0], [0.16, 0.05], [0.18, 0.14], [0.15, 0.19], [0.17, 0.2], [0, 0.17]], 9, '#4a4642'); B.box(T.smooth, 0, 0.03, 0.36, 0.5, 0.05, 0.12, '#2e2824', 'YZ');
  for (let i = 0; i < 4; i++) B.bar(T.beam, [-0.3 + r() * 0.5, 0.06, 0.2], [-0.5 + r(), 0.04, 0.9], 0.02, 4, '#8a7258'); B.pop();
  E.solid({ x, z, hx: 0.5, hz: 0.3, rot, y0: g - 0.3, y1: g + 0.32, mat: 'clay' });
  for (let i = 0; i < 3; i++) E.loose(r.pick(['pot', 'jug', 'pot']), ...at3(E, x, z, rot, -0.9 - i * 0.05, -0.4 + i * 0.42), r() * 3, { hx: 0.16, hy: 0.17, hz: 0.16, mass: 5, mat: 'clay' });
}
export function pots(E, it, r) { const n = r.int(3, 6); for (let i = 0; i < n; i++) { const a = r() * TAU, q = 0.2 + r() * 0.55, X = it.x + Math.cos(a) * q, Z = it.z + Math.sin(a) * q, k = r.pick(['pot', 'pot', 'jug', 'bucket', 'basket', 'tray']); E.loose(k, X, E.h(X, Z), Z, r() * 6, { hx: k === 'basket' ? 0.33 : 0.17, hy: k === 'tray' ? 0.07 : 0.17, hz: k === 'basket' ? 0.33 : 0.17, mass: k === 'pot' ? 6 : 2, mat: k === 'pot' ? 'clay' : k === 'jug' ? 'metal' : 'bamboo' }); } }
export function henBaskets(E, it, r) { for (let i = 0; i < r.int(1, 3); i++) { const X = it.x + (r() - 0.5) * 1.6, Z = it.z + (r() - 0.5) * 1.2; E.loose('basket', X, E.h(X, Z), Z, r() * 6, { hx: 0.33, hy: 0.22, hz: 0.33, mass: 3, mat: 'bamboo' }); } }
export const cart = (E, it) => E.loose('van', it.x, E.h(it.x, it.z), it.z, it.rot, { hx: 0.6, hy: 0.45, hz: 1.45, mass: 85, com: 0.4, mat: 'wood' });
export const bicycle = (E, it) => E.loose('bicycle', it.x, E.h(it.x, it.z), it.z, it.rot, { hx: 0.16, hy: 0.5, hz: 0.85, mass: 17, com: 0.5, mat: 'metal' });

/** Garments: shirt hung by its sleeves, folded lungi or sari, gamcha. All sway more towards the hem. */
export function garment(E, B, x, y, z, ry, kind, r) {
  B.push(x, y, z, ry); B.gy = -1e4;
  if (kind === 'shirt' || kind === 'kurta') {
    const c = r.pick(['#d9c22e', '#e8e4da', '#3f6fa8', '#a83440', '#5a7f5a', '#2f3440', '#d8a0a8', '#7fa8b8']), H = kind === 'kurta' ? 0.95 : 0.66, W = r.range(0.46, 0.56);
    B.sheet(T.cloth, 5, 5, (u, v) => { const t = 1 - v, w = W * (1 + 0.10 * t), sag = v > 0.99 ? -0.05 * Math.sin(u * Math.PI) : 0; return [(u - 0.5) * w, -t * H + sag, 0.03 * Math.sin(u * 9 + t * 4) * t]; }, c, { uv: (u, v) => [u * W, v * H], two: true, sway: (u, v) => 0.75 * (1 - v) });
    for (const s of [-1, 1]) B.sheet(T.cloth, 3, 2, (u, v) => { const q = s < 0 ? 1 - u : u; return [s * (W * 0.5 - 0.01 + q * 0.44), -0.02 - (1 - v) * lerp(0.23, 0.14, q) - 0.03 * Math.sin(q * Math.PI), 0]; }, c, { uv: (u, v) => [u * 0.4, v * 0.2], two: true, sway: (u, v) => 0.12 * (1 - v) });
  } else {
    const long = kind === 'sari', w = long ? r.range(1.3, 2) : kind === 'gamcha' ? 0.55 : 0.95, h = long ? r.range(1, 1.25) : kind === 'gamcha' ? 0.6 : 0.95, name = long ? `sari${r.int(0, 2)}` : kind === 'gamcha' ? 'gamcha' : `lungi${r.int(0, 1)}`, R = E.r(name), plain = r() < 0.35, c = plain ? r.pick(['#b8d85a', '#b0a89c', '#c86a7a', '#e2ddd0', '#4a7f9c']) : '#fff';
    for (const [f, dz] of [[1, 0.022], [0.72, -0.022]]) B.sheet(plain ? T.cloth : T.atlas, 8, 2, (u, v) => { const t = 1 - v; const pin = Math.abs(Math.sin(u * Math.PI * 3)), ph = dz * 40 + x; return [(u - 0.5) * w * (1 - 0.07 * t), -t * h * f - 0.035 * pin * (1 - t) - 0.03 * Math.sin(u * 7 + ph) * t, dz * (1 + t) + 0.06 * Math.sin(u * 14 + ph) * (0.25 + 0.75 * t)]; }, c, { uv: plain ? (u, v) => [u * w, v * h] : (u, v) => [lerp(R[0], R[2], u), lerp(R[1], R[3], v)], two: true, sway: (u, v) => 0.8 * (1 - v) });
  }
  B.pop();
}
/** Washing on a bamboo pole or rope between two posts. */
export function clothesline(E, it, r) {
  const { x, z, rot } = it, L = it.w || r.range(3.6, 6), B = E.N, h = r.range(1.65, 2), c = Math.cos(rot), s = Math.sin(rot), pole = r() < 0.55, A = [x - (c * L) / 2, 0, z + (s * L) / 2], D = [x + (c * L) / 2, 0, z - (s * L) / 2];
  A[1] = E.h(A[0], A[2]); D[1] = E.h(D[0], D[2]); B.gy = -1e4; const m = B.mark(), top = [A[0], A[1] + h, A[2]], end = [D[0], D[1] + h, D[2]];
  const long = r() < 0.4 ? r.range(1.5, 4.5) : 0.25;
  B.bar(T.bamboo, [A[0], A[1] - 0.2, A[2]], [A[0] + 0.05, top[1] + long, A[2]], 0.035, 6, '#fff', 0.024, true); B.bar(T.bamboo, [D[0], D[1] - 0.2, D[2]], [D[0] - 0.04, end[1] + 0.25, D[2]], 0.035, 6, '#fff', 0.028, true);
  const sag = pole ? 0.03 : 0.17, pt = (t) => { const p = mix3(top, end, t); p[1] -= sag * 4 * t * (1 - t); return p; };
  if (pole) B.bar(T.bamboo, pt(-0.06), pt(1.06), 0.022, 5, '#fff'); else for (let i = 0; i < 5; i++) B.bar(T.smooth, pt(i / 5), pt((i + 1) / 5), 0.006, 3, '#b9b39c');
  let t = 0.1;
  while (t < 0.9) { const kind = r.pick(['shirt', 'lungi', 'sari', 'gamcha', 'kurta', 'shirt', 'lungi']), w = { shirt: 1.35, kurta: 1.35, lungi: 1, sari: 1.8, gamcha: 0.6 }[kind] / L; if (t + w > 0.98) { t += 0.12; continue; } const p = pt(t + w / 2); garment(E, B, p[0], p[1] - 0.005, p[2], rot, kind, r); t += w + r.range(0.02, 0.1); }
  const rg = B.since(m);
  E.brk({ x, z, hx: L / 2, hz: 0.12, rot, y0: Math.min(A[1], D[1]) - 0.2, y1: Math.max(top[1], end[1]), mat: 'bamboo', breakable: 220 }, it, [rg], (info) => { E.ctx.fx?.debris({ pos: info.point, vel: info.vel, mat: 'cloth', count: 14 }); E.toss('pole', A[0], A[1] + 1, A[2], info, 8); });
}

/** Bamboo frame with a roof of beans and gourds. */
export function trellis(E, it, r) {
  const { x, z, rot } = it, w = it.w || r.range(2.6, 4), d = it.d || r.range(1.8, 2.6), h = r.range(1.75, 2.1), g = E.low(x, z, 1.2, rot), { N, G, C } = E;
  for (const B of [N, G, C]) B.push(x, g, z, rot);
  const mn = N.mark(), mg = G.mark(), mc = C.mark();
  for (const sx of [-0.5, 0, 0.5]) for (const sz of [-0.5, 0.5]) N.bar(T.bamboo, [sx * w, -0.35, sz * d], [sx * w + (r() - 0.5) * 0.1, h + 0.1, sz * d + (r() - 0.5) * 0.1], 0.032, 6, '#e6dcc0', 0.026, true);
  for (const sz of [-0.5, -0.17, 0.17, 0.5]) N.bar(T.bamboo, [-w * 0.56, h, sz * d], [w * 0.56, h + (r() - 0.5) * 0.08, sz * d], 0.022, 5, '#d8ccb0'); for (const sx of [-0.5, -0.2, 0.2, 0.5]) N.bar(T.bamboo, [sx * w, h + 0.03, -d * 0.56], [sx * w, h + 0.03, d * 0.56], 0.02, 5, '#d8ccb0');
  const f = (u, v) => { const n = noise2(u * 6 + it.seed % 43, v * 6, 4); return [(u - 0.5) * w * 1.14, h + 0.08 + n * 0.22 - 0.10 * Math.pow(Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2, 6), (v - 0.5) * d * 1.16]; };
  // The canopy has holes, so light falls through it.
  G.sheet(K.leaf, 5, 4, f, '#fff', { uv: (u, v) => [u * w * 0.72, v * d * 0.72], flip: true, par: (u, v) => 0.4 + 0.5 * Math.pow(Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2, 5), up: 0.5 });
  const n = Math.round(w * d * (E.q.mobile ? 2.2 : 4.5));
  for (let i = 0; i < n; i++) { const p = f(r(), r()), a = r() * TAU, s = r.range(0.22, 0.42), t = r.range(-0.5, 0.5); leafCard(C, p[0], p[1] + 0.05, p[2], a, t, s, r); }
  for (let i = 0; i < n * 0.4; i++) { const e = r() < 0.5, p = f(e ? r() : r() < 0.5 ? 0 : 1, e ? (r() < 0.5 ? 0 : 1) : r()); leafCard(C, p[0], p[1] - r() * 0.5, p[2], e ? 0 : Math.PI / 2, 1.35, r.range(0.2, 0.36), r); }
  const rs = [N.since(mn), G.since(mg), C.since(mc)]; for (const B of [N, G, C]) B.pop();
  E.brk({ x, z, hx: w / 2, hz: d / 2, rot, y0: g - 0.3, y1: g + h + 0.1, mat: 'bamboo', breakable: 900 }, it, [rs[0], rs[2], E.farRange(it, rs[1])], (info) => { E.ctx.fx?.debris({ pos: info.point, vel: info.vel, mat: 'crop', count: 40 }); for (let i = 0; i < 3; i++) E.toss('pole', x + (r() - 0.5) * w, g + 1, z + (r() - 0.5) * d, info, 8); });
}
/** A bunch of leaves; tilt 0 lies flat, 1.35 hangs. */
export function leafCard(C, x, y, z, a, tilt, s, r, col) {
  // Full in the middle and thinning towards the corners, so the square never shows.
  C.push(x, y, z, a, tilt); C.sway = 0.12; const c = tint(col || r.pick(['#fff', '#e8f0c8', '#d8e8b0', '#f4f0d0']), r.range(0.8, 1.15)), o = r(), q = r(), k = 1.5; C.par = 0.2; const i = C.vert(K.leaf, 0, 0.03, 0, 0, 1, 0.1, o, q, c); C.par = 1;
  for (let e = 0; e < 6; e++) { const t = (e / 6) * TAU, w = s * r.range(0.95, 1.35), px = Math.cos(t) * w, pz = -Math.sin(t) * w; C.vert(K.leaf, px, -0.03, pz, px * 0.5, 0.9, pz * 0.5, o + px * k, q + pz * k, c); }
  for (let e = 0; e < 6; e++) C.tri(i, i + 1 + e, i + 1 + ((e + 1) % 6)); C.par = 0; C.sway = 0; C.pop();
}

/** Open cow shed: four posts, a patched tin roof, two round troughs. */
export function cowshed(E, it, r) {
  const { x, z, rot } = it, w = r.range(3, 4.4), d = 2.5, g = E.low(x, z, 1.4, rot), { F, N, G } = E, h = 1.95;
  F.push(x, g, z, rot); N.push(x, g, z, rot); G.push(x, g, z, rot); F.gy = N.gy = g;
  if (r() < 0.55) { for (let i = 0; i < 3; i++) { const a = -w * 0.56 + (i * w * 1.12) / 3; F.quad(r.pick([T.tinRust, T.tin, T.tinRust]), [a, h - 0.02 + i * 0.006, d * 0.62], [a + w * 0.39, h - 0.02, d * 0.62], [a + w * 0.39, h + 0.55, -d * 0.62], [a, h + 0.55, -d * 0.62], tint(r.pick(['#fff', '#e0d6c8', '#cfc6b8']))); } F.quad(T.tin, [w * 0.58, h - 0.05, d * 0.62], [-w * 0.58, h - 0.05, d * 0.62], [-w * 0.58, h + 0.51, -d * 0.62], [w * 0.58, h + 0.51, -d * 0.62], '#5a554c'); } else {
    G.sheet(K.straw, 5, 3, (u, v) => [(u - 0.5) * w * 1.2, h - 0.12 + v * 0.62 + 0.05 * noise2(u * 5, v * 5, 3), (0.5 - v) * d * 1.3], '#b89a70', { uv: (u, v) => [v * 2.2, u * w], par: (u, v) => (v < 0.02 ? 0.7 : 0) }); G.sheet(K.straw, 3, 2, (u, v) => [(u - 0.5) * w * 1.18, h - 0.24 + v * 0.62, (0.5 - v) * d * 1.26], '#5a4a34', { uv: (u, v) => [v * 2, u * w], flip: true }); }
  for (const sx of [-0.5, 0, 0.5]) { N.bar(T.beam, [sx * w, -0.3, d * 0.5], [sx * w, h, d * 0.5], 0.05, 6, '#a8977c', 0.042); N.bar(T.beam, [sx * w, -0.3, -d * 0.5], [sx * w, h + 0.48, -d * 0.5], 0.05, 6, '#a8977c', 0.042); N.bar(T.bamboo, [sx * w, h - 0.02, d * 0.6], [sx * w, h + 0.5, -d * 0.6], 0.03, 5, '#cbbf9c'); }
  for (const zz of [-0.5, 0.5]) N.bar(T.bamboo, [-w * 0.55, zz > 0 ? h - 0.03 : h + 0.44, zz * d], [w * 0.55, zz > 0 ? h - 0.03 : h + 0.44, zz * d], 0.03, 5, '#cbbf9c');
  for (let i = 0; i < 2; i++) { const px = -w * 0.25 + i * w * 0.5; N.lathe(T.mud, px, 0, d * 0.2, [[0.36, 0], [0.44, 0.24], [0.47, 0.26], [0.42, 0.27], [0.34, 0.1], [0, 0.1]], 12, '#d8c8b4'); N.lathe(T.grain, px, 0.17, d * 0.2, [[0.39, 0], [0.2, 0.03], [0, 0.05]], 10, '#a8a070'); }
  const mn = N.mark(), mf = F.mark(); N.quad(T.beda, [-w * 0.5, 0, -d * 0.5 + 0.02], [w * 0.5, 0, -d * 0.5 + 0.02], [w * 0.5, 1.3, -d * 0.5 + 0.02], [-w * 0.5, 1.3, -d * 0.5 + 0.02], '#d0c4a8'); F.quad(T.beda, [w * 0.5, 0, -d * 0.5], [-w * 0.5, 0, -d * 0.5], [-w * 0.5, 1.3, -d * 0.5], [w * 0.5, 1.3, -d * 0.5], '#d0c4a8');
  const rn = N.since(mn), rf = F.since(mf); F.pop(); N.pop(); G.pop();
  E.brk({ ...E.off(x, z, rot, 0, -d * 0.5), hx: w * 0.5, hz: 0.12, rot, y0: g - 0.5, y1: g + 1.3, mat: 'bamboo', breakable: 900 }, it, [rn, E.farRange(it, rf)]);
  for (const sx of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) E.solid({ ...E.off(x, z, rot, sx * w, sz * d), r: 0.09, y0: g - 0.5, y1: g + h, mat: 'wood' });
}

export function latrine(E, it, r) {
  const { x, z, rot } = it, g = E.low(x, z, 0.6, rot), { F, N } = E, L = r.pick([T.tin, T.tinRust, T.tinPaint]), c = L === T.tinPaint ? r.pick(['#7fa8b0', '#8fae8a']) : '#f0ece2';
  F.push(x, g, z, rot, 0, (r() - 0.5) * 0.05); N.push(x, g, z, rot); F.gy = N.gy = g;
  F.slab(T.concrete, 0, -0.3, 0, 1.5, 0.5, 1.5, 0.03); const mf = F.mark(), mn = N.mark(); F.box(L, 0, 1.2, 0, 1.15, 2, 1.15, c, 'xXz'); F.quad(L, [-0.57, 0.2, 0.57], [0.57, 0.2, 0.57], [0.57, 2.2, 0.57], [-0.57, 2.2, 0.57], tint(c, 0.8)); F.quad(T.tinRust, [-0.75, 2.12, 0.8], [0.75, 2.12, 0.8], [0.75, 2.34, -0.75], [-0.75, 2.34, -0.75], '#fff'); F.quad(T.tinRust, [0.75, 2.1, 0.8], [-0.75, 2.1, 0.8], [-0.75, 2.32, -0.75], [0.75, 2.32, -0.75], '#5a5248');
  N.box(T.tin, 0, 1.12, 0.6, 0.72, 1.75, 0.03, r.pick(['#d8d0c0', '#a8b8c0']), 'xXYZ'); for (const y of [0.4, 1.12, 1.85]) N.box(T.beam, 0, y, 0.625, 0.72, 0.05, 0.03, '#b8a488', 'xXYyZ', true); for (const s of [-0.57, 0.57]) N.box(T.beam, s, 1.2, 0.59, 0.06, 2, 0.05, '#b8a488', 'xXZ');
  const rf = F.since(mf), rn = N.since(mn); F.pop(); N.pop();
  E.brk({ x, z, hx: 0.6, hz: 0.6, rot, y0: g - 0.5, y1: g + 2.2, mat: 'tin', breakable: 3800 }, it, [rn, E.farRange(it, rf)], (info) => E.ctx.fx?.debris({ pos: info.point, vel: info.vel, mat: 'tin', count: 24, size: 1.8 }));
}

/** Bamboo fence run: leaning uprights, two rails, some woven panels. Each panel breaks on its own. */
export function fence(E, it, r) {
  const { x, z, rot } = it, L = it.w, n = Math.max(1, Math.round(L / 2.2)), step = L / n, B = E.N, c = Math.cos(rot), s = Math.sin(rot), h = r.range(0.95, 1.35), style = r.pick(['pickets', 'pickets', 'woven', 'rails']);
  for (let i = 0; i < n; i++) {
    const a = -L / 2 + i * step, b = a + step, pa = [x + c * a, 0, z - s * a], pb = [x + c * b, 0, z - s * b]; pa[1] = E.h(pa[0], pa[2]); pb[1] = E.h(pb[0], pb[2]);
    const m = B.mark(), P = (t, y, o = 0) => { const p = mix3(pa, pb, t); return [p[0] + s * o, p[1] + y, p[2] + c * o]; }; B.gy = Math.min(pa[1], pb[1]);
    B.bar(T.bamboo, P(0, -0.2), P((r() - 0.5) * 0.05, h + 0.12), 0.034, 6, '#e0d6b8', 0.03, true);
    for (const y of [0.3, h * 0.8]) B.bar(T.bamboo, P(-0.02, y + (r() - 0.5) * 0.06, 0.03), P(1.02, y + (r() - 0.5) * 0.06, 0.03), 0.019, 5, '#d8caa4');
    if (style === 'woven') { const q = [P(0, 0.03), P(1, 0.03), P(1, h), P(0, h)]; B.quad2(T.beda, q[0], q[1], q[2], q[3], tint('#d8ccb0', r.range(0.8, 1))); } else if (style === 'pickets') for (let k = 0; k < 9; k++) { const t = (k + 0.5) / 9 + (r() - 0.5) * 0.04; B.beam(T.bamboo, P(t, -0.05, -0.02), P(t + (r() - 0.5) * 0.03, h * r.range(0.86, 1.1), -0.02), 0.045, 0.012, tint(r.pick(['#e6dcc0', '#cabd98', '#bdb394'])), [s, 0, c], false); }
    const mx = (pa[0] + pb[0]) / 2, mz = (pa[2] + pb[2]) / 2;
    E.brk({ x: mx, z: mz, hx: step / 2, hz: 0.07, rot, y0: pa[1] - 0.3, y1: pb[1] + h, mat: 'bamboo', breakable: 250 }, it, [B.since(m)], i % 2 ? null : (info) => E.toss('pole', mx, info.point.y, mz, info, 7), i);
  }
}

/** Big sheets of corrugated iron nailed to a timber frame, leaning on props: straight from the video. */
export function leaningTin(E, it, r) {
  const { x, z, rot } = it, w = it.w || r.range(4.5, 8), h = it.h || r.range(2.3, 3), a = r.range(0.55, 0.75), g = E.low(x, z, 1, rot), { F, N } = E, n = Math.round(w / 0.85), c = '#cdb898';
  F.push(x, g, z, rot, -a); N.push(x, g, z, rot, -a); F.gy = N.gy = g; const mf = F.mark(), mn = N.mark();
  // Local Y runs up the sheet; the frame is on the face you see.
  for (let i = 0; i < n; i++) { const x0 = -w / 2 + (i * w) / n, x1 = x0 + w / n + 0.03, y0 = (r() - 0.5) * 0.08, t = tint('#fff', r.range(0.86, 1.08)); F.quad(T.tin, [x0, y0, 0.004 * (i % 2)], [x1, y0, 0.004 * (i % 2)], [x1, h + y0, 0], [x0, h + y0, 0], t); F.quad(T.tin, [x1, y0, -0.01], [x0, y0, -0.01], [x0, h + y0, -0.01], [x1, h + y0, -0.01], tint('#8c8678')); }
  for (let i = 0; i <= Math.round(w / 1.05); i++) { const px = -w / 2 + (i * w) / Math.round(w / 1.05); N.box(T.beam, px + (r() - 0.5) * 0.05, h / 2, 0.032, 0.06, h + 0.12, 0.05, tint(c, r.range(0.8, 1.05)), 'xXYyZ'); }
  for (const t of [0.03, 0.36, 0.69, 0.98]) N.box(T.beam, 0, h * t, 0.045, w + 0.1, 0.055, 0.045, tint(c, r.range(0.8, 1.05)), 'xXYyZ', true);
  F.pop(); N.pop(); N.push(x, g, z, rot);
  const top = [h * Math.cos(a), -h * Math.sin(a)]; for (const s of [-0.42, 0, 0.42]) N.bar(T.bamboo, [s * w, -0.1, top[1] - 0.35], [s * w, top[0] * 0.96, top[1] * 0.95], 0.04, 6, '#e6dcc0'); N.pop();
  const rf = F.since(mf), rn = N.since(mn), y1 = g + h * Math.cos(a);
  E.brk({ ...E.off(x, z, rot, 0, -h * Math.sin(a) * 0.5), hx: w / 2, hz: h * Math.sin(a) * 0.5, rot, y0: g - 0.3, y1, mat: 'tin', breakable: 1500 }, it, [rn, E.farRange(it, rf)], (info) => { E.ctx.fx?.debris({ pos: info.point, vel: info.vel, mat: 'tin', count: 26, size: 2 }); for (let i = 0; i < 3; i++) E.toss('pole', x + (r() - 0.5) * w, g + 0.6, z, info, 8); });
}

/** Old cut trunk or log lying at the verge. */
export function log(E, it, r) { const { x, z, rot } = it, l = r.range(1.2, 2.6), R = r.range(0.11, 0.2), y = E.h(x, z) + R * 0.7, c = Math.cos(rot), s = Math.sin(rot); E.F.gy = y - R; E.F.bar(T.mud, [x - c * l, y, z + s * l], [x + c * l, y + 0.05, z - s * l], R, 8, '#a89a84', R * 0.8, true); E.solid({ x, z, hx: l, hz: R, rot, y0: y - 1, y1: y + R * 0.8, mat: 'wood' }); }

/** Brown strip of cow dung or compost spread along the verge between the posts. */
export function dungStrip(E, it, r) {
  const F = E.S, n = Math.max(2, Math.round((it.s1 - it.s0) / 1.4)), kind = it.mat === 'chaff';
  F.gy = -1e4; const p = {};
  const at = (u, v) => { const s = lerp(it.s0, it.s1, u), wob = (noise2(s * 0.9 + it.seed % 37, v * 2, 3) - 0.5) * 0.35; E.along(it.road, s, lerp(it.l0 + (it.l0 < it.l1 ? 0 : wob), it.l1 + (it.l0 < it.l1 ? wob : 0), v), p); const e = Math.min(u, 1 - u) * n, k = Math.min(1, e * 1.4) * Math.min(1, Math.min(v, 1 - v) * 5); return [p.x, E.h(p.x, p.z) + 0.012 + k * (0.05 + 0.06 * noise2(s * 1.7, v * 4, 6)) - (k < 0.02 ? 0.05 : 0), p.z]; };
  F.sheet(T.dung, n, 5, at, kind ? '#e8d0a0' : tint(r.pick(['#fff', '#e6d6c4', '#ffeed8'])), { uv: (u, v) => [u * (it.s1 - it.s0), v * Math.abs(it.l1 - it.l0)], flip: it.l0 < it.l1 });
  // Round cakes set out in rows on some of them.
  if (it.cakes) for (let i = 0; i < (it.s1 - it.s0) * 2.2; i++) { E.along(it.road, lerp(it.s0, it.s1, r()), lerp(it.l0, it.l1, r.range(0.15, 0.85)), p); E.N.lathe(T.dung, p.x, E.h(p.x, p.z) + 0.06, p.z, [[0.11, 0], [0.1, 0.03], [0, 0.045]], 7, tint('#c9a888', r.range(0.7, 1.1))); }
}
