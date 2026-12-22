// The rickshaw's metal, vinyl and glass, built in vehicle space: +Z forward,
// +X left, origin on the ground. Everything that can bend, drop off or move
// on its own becomes a separate geometry; the rest is one mesh.

import * as THREE from 'three';
import { clamp, lerp, smooth, makeRng, TAU } from '../core/util.js';
import { xf } from '../render/geo.js';
import { Parts, surf, ring, curve1, bakeAO } from './rickshaw-parts.js';
import { LAMP } from './rickshaw-materials.js';

const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const sgnPow = (c, p) => Math.sign(c) * Math.abs(c) ** p;

/** Surface kinds, shared by all parts of the model. */
export const K = {
  paint: surf(0.20, 0, 0.12, 'body'), paintIn: surf(0.32, 0, 0.18, 'body'), panel: surf(0.20, 0, 0.12), dark: surf(0.55, 0, 0.2, 'dark'), frame: surf(0.24, 0, 0.35, 'body'),
  chrome: surf(0.07, 1, 0.55), chromeTube: surf(0.15, 1, 0.3), steel: surf(0.40, 0.85, 0.7), alu: surf(0.33, 0.9, 0.8), iron: surf(0.75, 0.25, 0.8), black: surf(0.48, 0, 0.6), gloss: surf(0.16, 0, 0.7), rubber: surf(0.86, 0, 0.4), gasket: surf(0.62, 0, 0.35),
  vinyl: surf(0.38, 0, 0.5), mat: surf(0.88, 0, 0.5), red: surf(0.28, 0, 0.9), boot: surf(0.55, 0, 0.9), coat: surf(0.35, 0, 0.6), sheet: surf(0.4, 0, 0.3),
  cloth: surf(0.55, 0, 0.25), clothEdge: surf(0.6, 0, 0.8), loose: surf(0.7, 0, 1), mirror: surf(0.05, 1, 0.6),
};
const CHROME = '#dcdedd', BLACK = '#17181a', GREY = '#5c5f60', IRON = '#2b2826';

// ------------------------------------------------------------------ the main curves
const NA = curve1([[0.32, 0.50], [0.5, 0.535], [0.62, 0.546], [0.75, 0.543], [0.84, 0.528]]), NF = curve1([[0.32, 1.13], [0.46, 1.185], [0.6, 1.205], [0.74, 1.175], [0.84, 1.095]]), NZ = 0.42, NN = 3.3;
/** Front of the nose at a height and sideways place. */
export const noseZ = (x, y) => NZ + (NF(y) - NZ) * Math.max(0, 1 - Math.abs(x / NA(y)) ** NN) ** (1 / NN);
// Evenly spaced places around the nose's plan curve.
const planTable = (() => { const n = 400, pts = []; let len = 0, px, pz; for (let i = 0; i <= n; i++) { const a = Math.PI * (1 - i / n), x = 0.54 * sgnPow(Math.cos(a), 2 / NN), z = 0.77 * Math.sin(a) ** (2 / NN); if (i) len += Math.hypot(x - px, z - pz); px = x; pz = z; pts.push([len, a]); } return (t) => { const w = t * len; let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m][0] < w) lo = m; else hi = m; } const k = (w - pts[lo][0]) / Math.max(1e-9, pts[hi][0] - pts[lo][0]); return lerp(pts[lo][1], pts[hi][1], clamp(k, 0, 1)); }; })();
const noseAt = (t, y, out = 0) => { const a = planTable(t); return [(NA(y) + out) * sgnPow(Math.cos(a), 2 / NN), NZ + (NF(y) + out - NZ) * Math.max(0, Math.sin(a)) ** (2 / NN)]; };
const noseTop = (z) => 0.70 + 0.14 * smooth(0.60, 0.88, z);
const wheelNotch = (x) => 0.33 + 0.35 * smooth(0.205, 0.125, Math.abs(x));

/** The nose's shape, for the light version of the rickshaw. */
export const FORM = { plan: planTable, nose: noseAt, top: noseTop, notch: wheelNotch };

/** Canopy height above the ground. */
export const roofY = (x, z) => { const a = Math.abs(x) / 0.6; const bow = Math.min(1, Math.min(Math.abs(z - 0.36), Math.abs(z + 0.42), Math.abs(z + 1.2)) / 0.38); return 1.80 - 0.035 * a * a - 0.105 * a ** 7 - 0.065 * smooth(0.45, 0.93, z) - 0.05 * smooth(-1.0, -1.29, z) - 0.012 * bow * (1 - a * a); };

/** Windscreen plane: x across, h up along the slope (0..0.86). */
const HTOP = 0.86;
export const screenAt = (x, h) => { const w = x * (1 - 0.055 * h), b = w / 0.5; return [w, 0.838 + h * 0.945, 1.055 - h * 0.315 - 0.105 * b * b]; };
const screenN = (x, h) => { const e = 0.004, a = V3(screenAt(x + e, h)).sub(V3(screenAt(x - e, h))), b = V3(screenAt(x, h + e)).sub(V3(screenAt(x, h - e))); return a.cross(b).normalize(); };
/** Half width of the opening at a height, with rounded corners. */
const halfW = (h, w, y0, y1, rb, rt) => { let q = w; if (h < y0 + rb) { const d = y0 + rb - h; q = w - rb + Math.sqrt(Math.max(0, rb * rb - d * d)); } if (h > y1 - rt) { const d = h - (y1 - rt); q = w - rt + Math.sqrt(Math.max(0, rt * rt - d * d)); } return q; };

export const AXIS = { p: V3([0, 0.27, 1.02]), d: V3([0, 0.875, -0.4841]).normalize() }; // steering axis: hub, upwards and back
const onAxis = (t, x = 0) => [x, AXIS.p.y + AXIS.d.y * t, AXIS.p.z + AXIS.d.z * t];

/** Polished pole turned to look like bamboo: smooth stretches between groups of tight joints. */
function bamboo(P, a, b, r, sides, fine = 1, groups) {
  const A = V3(a), D = V3(b).sub(A), L = D.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize());
  const pr = [[r * 0.9, 0]], ringL = r * [1.8, 1.55, 1.34][fine]; let y = 0.004;
  const plan = groups || [0.05, 5, 0.115, 4, 0.105, 5, 0.12, 4, 0.115, 5, 0.1, 4, 0.11, 5, 0.1, 5, 0.1];
  const steps = fine > 1 ? [0, 0.09, 0.5, 0.91] : [0, 0.17, 0.83];
  const barrel = (len) => { for (const t of steps) { const g = Math.min(t, 1 - t) * len, k = 1 - 0.15 * Math.exp(-((g / 0.0024) ** 2)) - 0.05 * Math.exp(-((g / 0.007) ** 2)); if (y + t * len < L) pr.push([r * k, y + t * len]); } y += len; };
  for (let i = 0; y < L - 0.02; i = (i + 1) % plan.length) { if (i % 2) for (let k = 0; k < plan[i] && y < L - ringL; k++) barrel(ringL); else barrel(Math.min(plan[i], L - y)); }
  pr.push([r * 0.9, L]);
  P.push(new THREE.Matrix4().compose(A, q, new THREE.Vector3(1, 1, 1))); P.lathe(K.chrome, pr, sides, CHROME); P.pop();
}

/** Black two-bolt pipe clamp round a pole at height t along it. */
function clampOn(P, x, y, z, r, ry) {
  P.push(xf(x, y, z, ry)); P.lathe(K.black, [[r, -0.014], [r + 0.007, -0.014], [r + 0.007, -0.014], [r + 0.009, -0.008], [r + 0.009, 0.008], [r + 0.007, 0.014], [r + 0.007, 0.014], [r, 0.014]], 14, '#1d1512');
  for (const s of [-1, 1]) { P.fine(() => P.rbox(K.black, 0.03, 0.026, 0.016, 0.004, xf(s * (r + 0.02), 0, 0), '#1d1512')); P.bolt(K.steel, xf(s * (r + 0.022), 0, 0.008, 0, Math.PI / 2), 0.0055, '#8b8883'); P.bolt(K.steel, xf(s * (r + 0.022), 0, -0.008, 0, -Math.PI / 2), 0.0045, '#6f6b66'); }
  P.pop();
}

/** Padded slab: flat with soft rolled edges. art covers the top. */
function cushion(P, w, h, d, m, art, color, piping, det) {
  P.push(m);
  const pack = (s) => { const a = 2 * s - 1; return Math.sign(a) * (1 - (1 - Math.abs(a)) ** 1.9); };
  P.patch(K.vinyl, (s, t) => { const a = pack(s), b = pack(t), e = Math.max(Math.abs(a), Math.abs(b)), roll = Math.sqrt(Math.max(0, 1 - Math.max(0, (e - 0.86) / 0.14) ** 2)); return [a * w / 2 * (e > 0.999 ? 1 : 1), h * (0.45 + 0.55 * roll) + 0.012 * Math.cos(a * 1.4) * Math.cos(b * 1.4), -b * d / 2]; }, 16 * det, 10 * det, { art, size: [w, d], color });
  const sec = 5; for (const [x0, z0, x1, z1, L] of [[-1, 1, 1, 1, w], [1, 1, 1, -1, d], [1, -1, -1, -1, w], [-1, -1, -1, 1, d]]) P.patch(K.vinyl, (s, t) => { const bul = 0.008 * Math.sin(Math.PI * t); const X = lerp(x0, x1, s) * w / 2, Z = lerp(z0, z1, s) * d / 2, nx = (z1 - z0) ? Math.sign(x0) : 0, nz = (x1 - x0) ? Math.sign(z0) : 0; return [X + nx * bul, t * h * 0.45, Z + nz * bul]; }, sec, 2, { art, artV: [0.02, 0.10], size: [L, h] , color });
  if (piping) { const q = 0.99; P.pipe(K.vinyl, [[-w / 2 * q, h * 0.46, d / 2 * q], [0, h * 0.46, d / 2 * q + 0.006], [w / 2 * q, h * 0.46, d / 2 * q], [w / 2 * q + 0.004, h * 0.46, 0], [w / 2 * q, h * 0.46, -d / 2 * q], [0, h * 0.46, -d / 2 * q - 0.004], [-w / 2 * q, h * 0.46, -d / 2 * q], [-w / 2 * q - 0.004, h * 0.46, 0]], 0.0055, 4, { closed: true, seg: 28, color: piping }); }
  P.pop();
}

export function buildBody(ctx, art) {
  const det = ctx.q.mobile ? 0.55 : ctx.quality === 'medium' ? 0.66 : ctx.quality === 'ultra' ? 0.95 : 0.665, n = (x) => Math.max(2, Math.round(x * det)), near = (x) => Math.max(3, Math.round(x * Math.min(1, det * 1.34))), rnd = makeRng(1684);
  const R = art.region, out = {}, P = new Parts(art);

  // ---------------------------------------------------------------- nose and dash
  P.patch(K.panel, (s, t) => { const a = planTable(s), x0 = 0.54 * sgnPow(Math.cos(a), 2 / NN), z0 = NZ + 0.75 * Math.max(0, Math.sin(a)) ** (2 / NN), y = lerp(wheelNotch(x0), noseTop(z0), t), [x, z] = noseAt(s, y); return [x, y, z]; }, n(56), n(11),
    { art: R('nose'), size: [2.1, 0.5], back: { t: 0.016, key: K.paintIn, step: 2, edges: 'btlr', color: '#ffffff' } });
  // Scuttle: the ledge under the windscreen, stepping down to the dash.
  P.patch(K.paintIn, (s, t) => { const q = 0.10 + 0.80 * s, a = planTable(q), z0 = NZ + 0.75 * Math.max(0, Math.sin(a)) ** (2 / NN), y0 = noseTop(z0), [xo, zo] = noseAt(q, y0), w = smooth(0, 0.16, s) * smooth(1, 0.84, s), k = smooth(0, 1, t), xi = xo * lerp(0.965, 0.905, w), zi = lerp(zo, Math.min(zo - 0.02, 0.945 - 0.13 * smooth(0.36, 0.5, Math.abs(xo))), w); return [lerp(xo, xi, k), y0 + 0.012 * w * Math.sin(Math.min(1, t * 3) * Math.PI) - 0.045 * smooth(0.62, 1, t) * lerp(0.35, 1, w), lerp(zo, zi, Math.min(1, t * 1.1))]; }, n(30), 5, { size: [1.4, 0.2] });
  const wallZ = (x) => 0.945 - 0.13 * smooth(0.36, 0.5, Math.abs(x));
  P.patch(K.panel, (s, t) => { const x = 0.485 - 0.97 * s, y0 = Math.max(0.355, 0.355 + 0.33 * smooth(0.215, 0.14, Math.abs(x))); return [x, lerp(y0, 0.802, t), wallZ(x)]; }, n(30), n(6), { art: R('wall'), artAt: (s, t) => { const x = 0.485 - 0.97 * s, y0 = 0.355 + 0.33 * smooth(0.215, 0.14, Math.abs(x)); return [s, (lerp(y0, 0.802, t) - 0.342) / 0.46]; }, size: [1, 0.45], back: { t: 0.006, key: K.paintIn, step: 3, edges: 'b' } });
  // Locker on the driver's left with the embossed lid.
  const lidY = (z) => 0.664 + (z - 0.43) * 0.072;
  P.patch(K.panel, (s, t) => [0.082, lerp(0.36, lidY(0.955 - 0.525 * s), t), 0.955 - 0.525 * s], n(8), n(5), { art: R('box'), size: [0.5, 0.3], flip: false });
  P.patch(K.panel, (s, t) => [0.51 - 0.428 * s, lerp(0.36, lidY(0.43), t), 0.43], n(8), n(5), { art: R('box'), size: [0.43, 0.3] });
  P.sweep(K.paintIn, [[0.082, lidY(0.955), 0.955], [0.082, lidY(0.43), 0.43]].map(([x, y, z]) => ({ p: V3([x, y, z]), a: V3([-1, 0, 0]), b: V3([0, 1, 0]) })), ring(0.007, 8), {});
  P.sweep(K.paintIn, [[0.51, lidY(0.43), 0.43], [0.082, lidY(0.43), 0.43]].map(([x, y, z]) => ({ p: V3([x, y, z]), a: V3([0, 0, -1]), b: V3([0, 1, 0]) })), ring(0.007, 8), {});
  P.patch(K.black, (s, t) => [0.508 - 0.424 * s, lidY(lerp(0.432, 0.95, t)) - 0.003, lerp(0.432, 0.95, t)], 2, 2, { color: '#0c0d0c' });
  const lid = (s, t) => { const x = 0.490 - 0.396 * s, z = lerp(0.442, 0.936, t), e = Math.min(s, 1 - s, t * 1.25, (1 - t) * 1.25); return [x, lidY(z) + 0.0085 - 0.004 * Math.exp(-e * 90), z]; };
  P.patch(K.panel, lid, n(12), n(14), { art: R('lid'), size: [0.4, 0.5], back: { t: 0.007, key: K.paintIn, edges: 'btlr', step: 5 } });
  const onLid = (px, py) => { const q = lid(px / 0.4, 1 - py / 0.5); return xf(q[0], q[1], q[2], 0, 0.072); };
  P.push(onLid(0.2, 0.31)); P.fine(() => P.lathe(K.chrome, [[0.011, 0], [0.011, 0.002], [0.0065, 0.004], [0.0055, 0.016], [0.010, 0.020], [0.0175, 0.0225], [0.0185, 0.026], [0.0175, 0.029], [0.012, 0.031], [0, 0.0315]], near(18), CHROME)); P.pop();
  P.push(onLid(0.235, 0.405)); P.fine(() => P.lathe(K.chrome, [[0.0165, 0], [0.0165, 0.003], [0.015, 0.0045], [0.0125, 0.0045], [0.0125, 0.0045], [0.0115, 0.0035], [0, 0.0035]], near(16), CHROME)); P.box(K.black, 0.0032, 0.0012, 0.013, xf(0, 0.0038, 0, 0.6), '#050505'); P.lathe(K.black, [[0.0032, 0.0042], [0, 0.0042]], 8, '#050505'); P.pop();
  for (const z of [0.52, 0.86]) { P.push(xf(0.497, lidY(z) + 0.012, z, 0, Math.PI / 2)); P.lathe(K.steel, [[0, -0.03], [0.005, -0.03], [0.005, 0.03], [0, 0.03]], 8, '#7d827d'); P.pop(); }

  // Frame tube carrying the steering head, seen through the footwell.
  P.pipe(K.black, [[0, 0.79, 0.94], [0, 0.80, 0.84], onAxis(0.60)], 0.02, n(10), { color: '#141614', seg: 6 });
  P.push(new THREE.Matrix4().compose(V3(onAxis(0.52)), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), AXIS.d), new THREE.Vector3(1, 1, 1))); P.lathe(K.black, [[0.026, 0], [0.03, 0.004], [0.03, 0.02], [0.026, 0.024], [0.026, 0.12], [0.03, 0.124], [0.03, 0.14], [0.026, 0.144]], n(14), '#151716'); P.pop();

  // ---------------------------------------------------------------- floor, sills, step
  const floorY = 0.362;
  P.patch(K.mat, (s, t) => [0.5 - 1.0 * s, floorY, lerp(-0.76, 0.63, t)], n(6), n(8), { color: '#3a3733' });
  for (const [x0, z0] of [[0.495, 0.10], [0, 0.10], [0, -0.76], [0.495, -0.76]]) P.patch(K.mat, (s, t) => [x0 - 0.493 * s, floorY + 0.004, lerp(z0, z0 + (z0 < 0 ? 0.36 : 0.5), t)], 3, 3, { art: R('mat'), artV: [0, z0 < 0 ? 0.72 : 1] });
  P.patch(K.mat, (s, t) => [-0.155 - 0.33 * s, floorY + 0.002, lerp(0.62, 0.95, t)], 3, 3, { art: R('mat'), artV: [0, 0.66], artU: [0, 0.66] });
  P.patch(K.dark, (s, t) => [-0.5 + 1.0 * s, 0.335, lerp(-1.24, 0.66, t)], 3, 4, { flip: true });
  P.both((side) => {
    P.rbox(K.paint, 0.06, 0.098, 0.92, 0.016, xf(0.522, 0.334, -0.02), '#ffffff', 2);
    // Step: ribbed plate in a chrome loop, more worn on the client's side.
    P.pipe(K.chromeTube, [[0.54, 0.318, -0.38], [0.60, 0.306, -0.375], [0.618, 0.302, -0.33], [0.618, 0.302, -0.05], [0.60, 0.306, -0.005], [0.54, 0.318, 0.0]], 0.0105, n(8), { color: CHROME, seg: n(22) });
    P.rbox(K.alu, 0.055, 0.006, 0.31, 0.002, xf(0.578, 0.31, -0.19), side > 0 ? '#9b9d98' : '#8d8f8a'); P.fine(() => { for (let i = 0; i < 11; i++) P.box(K.alu, 0.05, 0.004, 0.006, xf(0.578, 0.3145, -0.325 + i * 0.027), '#b5b7b2', 'XyzZ'); });
    for (const z of [-0.36, -0.02, 0.2, 0.38]) P.bolt(K.steel, xf(0.552, 0.335, z, 0, 0, -Math.PI / 2), 0.005, '#8a8a84');
    // Door-side edge of the nose, folded and riveted.
    P.fine(() => { for (let i = 0; i < 5; i++) P.ball(K.black, 0.005, 0.005, 0.004, xf(0.505 + 0.02 * smooth(0.36, 0.6, 0.40 + i * 0.065), 0.40 + i * 0.065, 0.418), '#101211', 5, 3); });
  });

  // ---------------------------------------------------------------- windscreen frame
  const path = (w, y0, y1, rb, rt) => { // rounded rectangle, counter-clockwise from the front
    const pts = [], arc = (cx, cy, r, a0, a1, m) => { for (let i = 0; i <= m; i++) { const a = lerp(a0, a1, i / m); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } }, line = (x0, h0, x1, h1, m) => { for (let i = 1; i < m; i++) pts.push([lerp(x0, x1, i / m), lerp(h0, h1, i / m)]); };
    const a = n(5), b = n(11), c = n(8), H = Math.PI / 2;
    line(-w + rb, y0, w - rb, y0, c * 2); arc(w - rb, y0 + rb, rb, -H, 0, a); line(w, y0 + rb, w, y1 - rt, c); arc(w - rt, y1 - rt, rt, 0, H, b); line(w - rt, y1, -w + rt, y1, c); arc(-w + rt, y1 - rt, rt, H, 2 * H, b); line(-w, y1 - rt, -w, y0 + rb, c); arc(-w + rb, y0 + rb, rb, 2 * H, 3 * H, a);
    const L = pts.length;
    return pts.map(([x, h], i) => { const p = V3(screenAt(x, h)), T = V3(screenAt(...pts[(i + 1) % L])).sub(V3(screenAt(...pts[(i - 1 + L) % L]))).normalize(), N = screenN(x, h), O = T.clone().cross(N).normalize(); return { p, a: O.clone().cross(T).normalize(), b: O }; });
  };
  const wF = 0.468, rT = 0.255, hw = 0.418;
  const base = path(wF, 0.028, HTOP - 0.028, 0.075, rT);
  P.sweep(K.frame, base, [[-0.020, -0.028], [0.012, -0.030], [0.020, -0.022], [0.022, 0.018], [0.014, 0.028], [-0.014, 0.030], [-0.021, 0.022], [-0.022, -0.018]].map(([a, b]) => [a, b]), { closed: true });
  // Rubber gasket, the white trim inside it, and a white bead round the outside.
  P.sweep(K.gasket, base, [[-0.016, -0.046], [0.012, -0.046], [0.017, -0.038], [0.014, -0.028], [-0.018, -0.028], [-0.021, -0.036]], { closed: true, color: '#161615' });
  P.sweep(K.coat, base, [[-0.010, -0.056], [0.004, -0.056], [0.006, -0.046], [-0.012, -0.045], [-0.014, -0.051]], { closed: true, color: '#cfccc0' });
  P.sweep(K.coat, base, [[-0.012, 0.028], [0.010, 0.028], [0.010, 0.034], [-0.012, 0.034]], { closed: true, color: '#c9c6ba' });
  for (let i = 0; i < 12; i++) { const F = base[Math.floor(((i + 0.5) / 12) * base.length)], m = new THREE.Matrix4().makeBasis(F.b.clone().cross(F.a).negate(), F.a.clone().negate(), F.b).setPosition(F.p.clone().addScaledVector(F.a, -0.022)); P.bolt(K.steel, m, 0.004, '#8f918c'); }
  // Wiper, parked across the bottom of the glass.
  { const g = (x, h, o) => V3(screenAt(x, h)).addScaledVector(screenN(x, h), o).toArray(); P.pipe(K.black, [g(-0.03, 0.03, 0.026), g(-0.10, 0.10, 0.022), g(-0.24, 0.17, 0.014)], 0.0042, 6, { color: BLACK }); P.pipe(K.rubber, [g(-0.10, 0.135, 0.008), g(-0.24, 0.17, 0.009), g(-0.38, 0.205, 0.007)], 0.0048, 5, { color: '#121212' }); P.push(xf(-0.03, 0.872, 1.075, 0, 1.2)); P.lathe(K.black, [[0.014, -0.01], [0.014, 0.01], [0.009, 0.016], [0, 0.017]], 10, BLACK); P.pop(); }
  const G = new Parts(null);
  G.patch(K.sheet, (s, t) => { const h = lerp(0.070, HTOP - 0.070, t), w = halfW(h, hw + 0.006, 0.066, HTOP - 0.066, 0.05, rT - 0.045), x = (2 * s - 1) * w; return screenAt(x, h); }, 12, 8);
  { const g = G.merged(), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) + 0.45) / 0.9, (p.getY(i) - 0.88) / 0.74); out.glass = g; }

  // ---------------------------------------------------------------- seats
  P.patch(K.panel, (s, t) => [-0.47 + 0.94 * s, lerp(floorY, 0.525, t), 0.008], 6, 3, { art: R('box'), size: [0.94, 0.17] });
  P.patch(K.paintIn, (s, t) => [0.47 - 0.94 * s, lerp(floorY, 0.525, t), -0.365], 4, 2, {});
  P.both(() => P.patch(K.paintIn, (s, t) => [0.47, lerp(floorY, 0.525, t), 0.008 - 0.373 * s], 3, 2, {}));
  cushion(P, 0.985, 0.092, 0.40, xf(0, 0.525, -0.18), R('cushion'), '#ffffff', '#c9a23a', det);
  // Low driver's backrest: bent chrome tube with a pad.
  P.pipe(K.chromeTube, [[0.25, 0.53, -0.385], [0.25, 0.80, -0.405], [0.22, 0.86, -0.41], [0, 0.875, -0.415], [-0.22, 0.86, -0.41], [-0.25, 0.80, -0.405], [-0.25, 0.53, -0.385]], 0.011, n(8), { color: CHROME, seg: n(26) });
  cushion(P, 0.44, 0.05, 0.15, xf(0, 0.785, -0.395, 0, Math.PI / 2 - 0.05), R('cushion'), '#ffffff', '#c9a23a', det * 0.7);
  P.patch(K.panel, (s, t) => [-0.44 + 0.88 * s, lerp(floorY, 0.55, t), -0.735], 5, 3, { art: R('box'), size: [0.9, 0.2] });
  cushion(P, 0.90, 0.10, 0.44, xf(0, 0.548, -0.95), R('cushion'), '#ffffff', '#c9a23a', det);
  cushion(P, 0.96, 0.062, 0.45, xf(0, 0.875, -1.215, 0, Math.PI / 2 - 0.10), R('back'), '#ffffff', '#c9a23a', det);

  // ---------------------------------------------------------------- rear tub
  const arcZ = (s) => (s < 0.05 ? lerp(-0.462, -0.482, s / 0.05) : s > 0.95 ? lerp(-1.118, -1.175, (s - 0.95) / 0.05) : -0.8 + 0.318 * Math.cos(((s - 0.05) / 0.9) * Math.PI));
  const arch = (z) => Math.abs(z + 0.8) < 0.3185 ? Math.max(0.36, 0.27 + Math.sqrt(Math.max(0, 0.325 * 0.325 - (z + 0.8) ** 2))) : 0.36;
  const tubTop = (z) => 0.735 + 0.165 * smooth(-0.455, -0.66, z), tubX = (y) => 0.557 + 0.012 * Math.sin(((y - 0.3) / 0.6) * Math.PI);
  for (const side of [1, -1]) {
    const Q = new Parts(art);
    // Seen from outside: u runs to the viewer's right (backwards on the left side, forwards on the right).
    Q.patch(K.panel, (s, t) => { const z = arcZ(side > 0 ? s : 1 - s), y = lerp(arch(z), tubTop(z), t); return [side * tubX(y), y, z]; }, n(30), n(6), { art: R(side > 0 ? 'tubL' : 'tubR'), artAt: (s, t) => { const z = arcZ(side > 0 ? s : 1 - s), y = lerp(arch(z), tubTop(z), t), u = (z + 1.18) / 0.72; return [side > 0 ? 1 - u : u, clamp((y - 0.36) / 0.54, 0, 1)]; }, size: [0.72, 0.5], back: { t: 0.008, key: K.paintIn, color: '#ffffff', step: 2 } });
    // Rolled lip round the wheel opening.
    const lip = []; for (let i = 0; i <= n(22); i++) { const a = Math.PI * (0.015 + 0.97 * (i / n(22))) * 1; lip.push([side * 0.575, 0.27 + Math.sin(a) * 0.325 + (a < 0.3 || a > 2.84 ? 0.0 : 0), -0.8 + Math.cos(a) * 0.322]); }
    Q.pipe(K.paint, lip.map((p) => [p[0], Math.max(0.352, p[1]), p[2]]), 0.0105, 6, { seg: n(26) });
    for (const [z, y] of [[-0.50, 0.62], [-1.13, 0.62], [-0.56, 0.80], [-1.12, 0.86]]) Q.bolt(K.steel, xf(side * (tubX(y) + 0.001), y, z, 0, 0, -side * Math.PI / 2), 0.0055, '#83857f');
    out[side > 0 ? 'panelL' : 'panelR'] = Q.merged();
  }
  // Back of the tub with rounded corners.
  const rearPath = (s) => { const c = 0.12, L1 = (Math.PI / 2) * c, W = 2 * (0.565 - c), L = 2 * L1 + W; let d = s * L; if (d < L1) { const a = d / c; return [0.565 - c + c * Math.cos(a), -1.18 - c * Math.sin(a)]; } d -= L1; if (d < W) return [0.565 - c - d, -1.30]; d -= W; const a = Math.PI / 2 + d / c; return [-0.565 + c + c * Math.cos(a), -1.18 - c * Math.sin(a)]; };
  P.patch(K.panel, (s, t) => { const [x, z] = rearPath(s), y = lerp(0.36, 0.90, t); return [x, y, z - 0.012 * Math.sin(t * Math.PI)]; }, n(34), n(8), { art: R('rear'), size: [1.27, 0.54], back: { t: 0.012, key: K.paintIn, step: 2, color: '#ffffff' } });
  P.both(() => { // inner skin and wheel box
    P.patch(K.paintIn, (s, t) => [0.525, lerp(0.60, 0.88, t), lerp(-0.62, -1.2, s)], n(8), 3, { back: { t: 0.006 } });
    P.patch(K.dark, (s, t) => { const a = Math.PI * s; return [lerp(0.548, 0.42, t), 0.27 + Math.max(0.09, Math.sin(a) * 0.335), -0.8 + Math.cos(a) * 0.335]; }, n(16), 1, { flip: true, color: '#6f6f6a', back: { t: -0.004, edges: '' } });
    P.patch(K.dark, (s, t) => { const a = Math.PI * s, r = 0.335 * t; return [0.42, 0.27 + Math.max(0.09, Math.sin(a) * r), -0.8 + Math.cos(a) * r]; }, n(16), 1, { flip: false, color: '#5d5d58', back: { t: 0.004, edges: '' } });
    P.rbox(K.paintIn, 0.03, 0.40, 0.03, 0.006, xf(0.545, 0.55, -0.462), '#ffffff');
    // Mud flap with a painted border.
    P.patch(K.mat, (s, t) => [0.595 - 0.2 * s, lerp(0.16, 0.375, t), -1.165 - 0.03 * (1 - t) - 0.008 * Math.sin(s * 5)], 4, 4, { art: R('flap'), back: { t: 0.005, color: '#1c1b1a' } });
    P.rod(K.steel, [0.60, 0.372, -1.158], [0.39, 0.372, -1.158], 0.006, 6, '#74726c');
  });
  // Half-round beads over the seams between the side panels and the back.
  P.both(() => { P.patch(K.paint, (s, t) => { const a = lerp(-1.75, 1.75, s), y = lerp(0.355, 0.905, t); return [tubX(y) + 0.010 * Math.cos(a), y, -1.176 - 0.016 * Math.sin(a)]; }, 6, 5, { size: [0.03, 0.55] }); for (let i = 0; i < 4; i++) P.bolt(K.steel, xf(tubX(0.6) + 0.010, 0.42 + i * 0.145, -1.176, 0, 0, -Math.PI / 2), 0.0042, '#83857f'); });
  // Chrome rail along the top of the tub.
  const top = []; top.push([0.552, 0.70, -0.455]); for (const z of [-0.50, -0.56, -0.62, -0.70, -0.9, -1.1]) top.push([0.552, tubTop(z) + 0.022, z]); for (const s of [0.05, 0.12]) { const [x, z] = rearPath(s); top.push([x * 0.985, 0.922, z + 0.006]); }
  const rail = [...top, ...[...top].reverse().map(([x, y, z]) => [-x, y, z])]; P.pipe(K.chromeTube, rail, 0.0115, n(8), { color: CHROME, seg: n(56) });
  for (const [x, z] of [[0.552, -0.75], [0.552, -1.05], [0.3, -1.294], [0, -1.294], [-0.3, -1.294], [-0.552, -1.05], [-0.552, -0.75]]) P.rod(K.steel, [x, 0.89, z], [x, 0.918, z], 0.006, 6, '#9a9c98');

  // ---------------------------------------------------------------- poles, side bars, hoops
  const py = (x, z) => roofY(x, z) - 0.016;
  bamboo(P, [0.452, 0.385, 0.36], [0.468, py(0.468, 0.355), 0.355], 0.0212, near(14), det > 0.66 ? 2 : 1);
  bamboo(P, [-0.452, 0.385, 0.36], [-0.468, py(0.468, 0.355), 0.355], 0.0212, n(13), 1);
  for (const x of [0.505, -0.505]) { bamboo(P, [x, 0.38, -0.425], [x * 0.985, py(0.497, -0.425), -0.425], 0.0185, n(9), 1); bamboo(P, [x * 0.985, 0.915, -1.205], [x * 0.97, py(0.49, -1.21), -1.21], 0.0185, n(9), 0); }
  for (const s of [1, -1]) { clampOn(P, s * 0.4655, 1.505, 0.356, 0.0212, s * 0.5); clampOn(P, s * 0.499, 1.42, -0.425, 0.0185, s * 1.2); P.pipe(K.black, [[s * 0.468, 1.505, 0.38], [s * 0.472, 1.51, 0.56], [s * 0.458, 1.50, 0.755]], 0.007, 6, { color: '#1b1714' });
    P.push(xf(s * 0.452, 0.383, 0.36)); P.lathe(K.steel, [[0.036, 0], [0.036, 0.005], [0.036, 0.005], [0.026, 0.007], [0.025, 0.022], [0.021, 0.024]], n(14), '#a7a9a6'); P.pop(); }
  // Safety bars on the driver's right; the client's side stays open.
  for (const y of [0.63, 0.80]) P.pipe(K.chromeTube, [[-0.455, y, 0.35], [-0.50, y - 0.004, 0.18], [-0.515, y - 0.004, -0.2], [-0.505, y, -0.415]], 0.0095, n(8), { color: CHROME, seg: n(12) });
  P.pipe(K.chromeTube, [[0.505, 0.80, -0.41], [0.53, 0.80, -0.36], [0.535, 0.77, -0.31], [0.532, 0.62, -0.295], [0.525, 0.40, -0.29]], 0.0095, n(8), { color: CHROME, seg: n(16) });
  for (const z of [0.355, -0.425, -1.21]) { const pts = []; for (let i = 0; i <= 10; i++) { const x = lerp(-0.565, 0.565, i / 10); pts.push([x, roofY(x, z) - 0.022, z]); } P.pipe(K.black, pts, 0.0095, 6, { color: '#26302a', seg: n(22) }); }
  P.both(() => P.pipe(K.black, [[0.555, roofY(0.555, 0.86) - 0.02, 0.86], [0.565, roofY(0.565, 0.36) - 0.02, 0.36], [0.565, roofY(0.565, -0.42) - 0.02, -0.42], [0.565, roofY(0.565, -1.2) - 0.02, -1.24]], 0.008, 6, { color: '#26302a', seg: n(16) }));

  // ---------------------------------------------------------------- chassis, axle hangers, batteries, wiring
  P.both((side) => {
    P.box(K.iron, 0.04, 0.06, 1.95, xf(0.27, 0.303, -0.30), IRON);
    for (let k = 0; k < 3; k++) { const L = 0.33 - k * 0.09; P.sweep(K.iron, [-1, -0.6, -0.2, 0.2, 0.6, 1].map((t) => { const z = -0.8 + t * L; return { p: V3([0.355, 0.262 + 0.05 * (z + 0.8) ** 2 / 0.11 - k * 0.0075, z]), a: V3([1, 0, 0]), b: V3([0, 1, 0]) }; }).map((f) => ({ ...f, a: V3([-1, 0, 0]) })), [[-0.022, -0.003], [0.022, -0.003], [0.022, 0.003], [-0.022, 0.003]], { color: '#38332f', smooth: false }); }
    for (const z of [-0.47, -1.13]) P.box(K.iron, 0.05, 0.05, 0.03, xf(0.355, 0.317, z), IRON);
    P.box(K.black, 0.19, 0.17, 0.34, xf(0.2, 0.275, -0.17 + 0.02 * side), side > 0 ? '#1f2022' : '#232527'); P.box(K.black, 0.195, 0.02, 0.345, xf(0.2, 0.345, -0.17 + 0.02 * side), '#6b1a14');
  });
  for (const z of [0.5, -0.42, -1.2]) P.box(K.iron, 0.9, 0.045, 0.04, xf(0, 0.31, z), IRON);
  P.fine(() => { P.pipe(K.red, [[0.1, 0.36, -0.3], [0.05, 0.30, -0.45], [-0.04, 0.29, -0.6], [-0.05, 0.27, -0.72]], 0.006, 6, { color: '#8e1d16' }); P.pipe(K.black, [[0.13, 0.36, -0.3], [0.09, 0.29, -0.47], [0.0, 0.285, -0.62], [-0.03, 0.27, -0.72]], 0.006, 5, { color: BLACK }); });
  // Loose wiring behind the dash.
  P.fine(() => { for (const [c, x, k] of [['#8e1d16', -0.05, 0.02], ['#c2a02c', -0.075, 0.05], ['#1c4f86', -0.09, 0.0], [BLACK, -0.11, 0.035], ['#2c6b3a', -0.10, 0.06]]) P.pipe(K.black, [[x * 0.4, 0.78, 0.90], [x - 0.03, 0.70 - k, 0.86 - k], [x - 0.10, 0.60 - k, 0.88], [x - 0.13, 0.47, 0.91 - k * 0.5], [x - 0.12, 0.40, 0.945]], 0.0032, 4, { color: c, seg: 12 }); });
  P.rbox(K.black, 0.09, 0.06, 0.05, 0.006, xf(-0.29, 0.62, 0.918), '#1b1c1d'); P.ball(K.red, 0.008, 0.008, 0.008, xf(-0.27, 0.62, 0.89), '#a3150f', 8, 5); P.ball(K.coat, 0.008, 0.008, 0.008, xf(-0.305, 0.62, 0.89), '#c9c6ba', 8, 5);

  // ---------------------------------------------------------------- garage-built boost rig
  { const cy = 0.262, cz = -1.205, L = 0.40; P.push(xf(-0.03, cy, cz, 0, 0, Math.PI / 2)); P.lathe(K.coat, [[0, -L / 2 - 0.035], [0.03, -L / 2 - 0.03], [0.052, -L / 2 - 0.012], [0.060, -L / 2 + 0.012], [0.060, L / 2 - 0.012], [0.052, L / 2 + 0.012], [0.032, L / 2 + 0.03], [0.02, L / 2 + 0.035], [0.02, L / 2 + 0.05], [0.014, L / 2 + 0.05], [0.014, L / 2 + 0.075], [0, L / 2 + 0.075]], n(18), '#24507e', { tint: (t) => (t > 0.42 && t < 0.5 ? [2.2, 1.6, 1.0] : [1, 1, 1]) }); for (const y of [-0.13, 0.13]) P.lathe(K.steel, [[0.0605, y - 0.012], [0.0635, y - 0.012], [0.0635, y + 0.012], [0.0605, y + 0.012]], n(16), '#8d8a84'); P.pop();
    P.box(K.iron, 0.30, 0.03, 0.05, xf(-0.03, 0.335, cz), IRON); P.push(xf(-0.27, cy + 0.012, cz, 0, Math.PI / 2)); P.lathe(K.steel, [[0, -0.012], [0.017, -0.012], [0.019, -0.006], [0.019, 0.008], [0.016, 0.012], [0, 0.012]], 14, '#b9b5a4'); P.pop();
    // Braided hose, hose clips and the injector block on the pipes.
    P.fine(() => P.pipe(K.steel, [[-0.268, cy + 0.02, cz], [-0.31, cy + 0.06, cz + 0.02], [-0.29, 0.335, cz + 0.13], [-0.10, 0.325, cz + 0.20], [0.10, 0.315, cz + 0.19], [0.235, 0.30, cz + 0.10]], 0.0075, n(8), { color: '#8f918f', seg: n(30) }));
    P.rbox(K.alu, 0.075, 0.045, 0.05, 0.005, xf(0.262, 0.293, cz + 0.06), '#a9aba7'); P.bolt(K.steel, xf(0.262, 0.315, cz + 0.06), 0.007, '#b0702c');
    for (const x of [0.228, 0.296]) { P.pipe(K.steel, [[x * 0.72, 0.285, -0.78], [x * 0.9, 0.262, -0.95], [x, 0.272, -1.1], [x, 0.285, -1.24], [x, 0.292, -1.36]], 0.0195, n(12), { color: '#6f6a66', seg: n(20), caps: false, tint: (t) => (t > 0.72 ? [lerp(1, 0.75, t), lerp(1, 0.62, t), lerp(1, 0.85, t)] : [1, 1, 1]) }); P.push(xf(x, 0.292, -1.385, 0, Math.PI / 2 - 0.06)); P.lathe(K.steel, [[0.021, -0.03], [0.0245, 0.0], [0.0255, 0.028], [0.0255, 0.028], [0.0215, 0.028], [0.0215, 0.028], [0.019, -0.03]], n(14), '#5b534f'); P.pop(); P.push(xf(x, 0.288, -1.345, 0, Math.PI / 2 - 0.06)); P.lathe(K.black, [[0, 0], [0.019, 0]], 10, '#050404'); P.pop(); }
    P.box(K.iron, 0.12, 0.012, 0.03, xf(0.262, 0.318, -1.27), '#4a3c33'); for (const x of [0.21, 0.314]) P.rod(K.iron, [x, 0.318, -1.27], [x, 0.36, -1.265], 0.005, 6, '#5a4436');
  }

  // ---------------------------------------------------------------- lamp housings, plates, lamps
  const Lp = new Parts(null), lens = (Q, m, r, ch, color, dome = 0.25, sides = 18) => { Q.push(m); const pr = []; for (let i = 0; i <= 5; i++) { const a = i / 5; pr.push([r * (1 - a), r * dome * (1 - (1 - a) ** 2)]); } const k = surf(ch, 0, 0.5), b = Q._buf(k), at = b.uv.length; Q.lathe(k, pr, sides, color); const W = sides + 1; for (let i = 0; i < pr.length; i++) for (let s = 0; s < W; s++) { const a = (s / sides) * TAU, o = at + (i * W + s) * 2; b.uv[o] = (Math.cos(a) * pr[i][0]) / r; b.uv[o + 1] = (Math.sin(a) * pr[i][0]) / r; } Q.pop(); };
  const facing = (p, nrm) => new THREE.Matrix4().compose(V3(p), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V3(nrm).normalize()), new THREE.Vector3(1, 1, 1));
  const housing = (m, r, deep = 0.03) => { P.push(m); P.lathe(K.chrome, [[r * 1.02, -deep], [r * 1.18, 0], [r * 1.12, r * 0.10], [r * 1.02, r * 0.12], [r * 1.0, r * 0.04]], n(r > 0.05 ? 26 : 16), CHROME); P.pop(); };
  for (const s of [1, -1]) {
    const z = noseZ(0.335, 0.60); let m = facing([s * 0.335, 0.60, z + 0.018], [s * 0.18, 0, 1]); housing(m, 0.072, 0.07); lens(Lp, m, 0.0725, s > 0 ? LAMP.headL : LAMP.headR, '#eef0ea', 0.28, n(26));
    m = facing([s * 0.485, 0.735, noseZ(0.485, 0.735) + 0.012], [s * 0.75, 0, 0.66]); housing(m, 0.026, 0.02); lens(Lp, m, 0.026, s > 0 ? LAMP.turnL : LAMP.turnR, '#e07a14', 0.6, n(14));
    for (const [y, ch, c, r] of [[0.785, s > 0 ? LAMP.turnL : LAMP.turnR, '#e07a14', 0.031], [0.700, LAMP.tail, '#b3130d', 0.036], [0.606, LAMP.brake, '#c0140d', 0.036]]) { m = facing([s * 0.468, y, -1.311 - 0.012 * Math.sin(((y - 0.36) / 0.54) * Math.PI)], [s * 0.12, 0, -1]); housing(m, r, 0.02); lens(Lp, m, r, ch, c, 0.32, n(18)); }
    P.box(K.coat, 0.075, 0.028, 0.006, xf(s * 0.468, 0.43, -1.309), '#a3150f');
    m = facing([s * 0.50, 1.665, 0.925], [s * 0.2, 0, 1]); lens(Lp, m, 0.013, LAMP.fog, s > 0 ? '#e07a14' : '#3fae5a', 0.7, 8);
  }
  { const m = facing([0, 1.712, -0.62], [0, -1, 0]); housing(m, 0.034, 0.02); lens(Lp, m, 0.034, LAMP.fog, '#ffe0b0', 0.5, 10); } // cabin lamp
  out.lamps = Lp.merged();

  // ---------------------------------------------------------------- canopy (its own mesh: it ripples, sags and tears)
  const C = new Parts(art);
  const cx = (s) => { const a = 2 * s - 1; return 0.60 * (1.13 * a - 0.13 * a ** 5); }, narrow = (z) => 1 - 0.075 * smooth(0.55, 0.93, z) - 0.03 * smooth(-1.05, -1.29, z);
  const roof = (s, t, o = 0) => { const z = lerp(0.925, -1.285, t), x = cx(s) * narrow(z); return [x * (1 - o * 0.5), roofY(x / narrow(z), z) - o, z]; };
  C.patch(K.cloth, (s, t) => roof(s, t), n(20), n(26), { art: R('canopy'), artV: [0.99, 0.01], size: [1.36, 2.3] });
  C.patch(K.cloth, (s, t) => roof(1 - s, t, 0.011), n(12), n(14), { art: R('liner'), artU: [0.02, 0.98], artV: [0.02, 0.98], size: [1.3, 2.2] });
  // Scalloped border all round.
  const scal = (fn, cnt) => { for (let i = 0; i < cnt; i++) C.patch(K.clothEdge, (s, t) => { const d = (1 - t) * (0.036 + 0.036 * Math.abs(Math.sin(s * 4 * Math.PI))), [x, y, z] = fn((i + s) / cnt); return [x + (Math.abs(x) > 0.5 ? Math.sign(x) * d * 0.10 : 0), y - d + 0.004, z - (Math.abs(z + 1.29) < 0.01 ? d * 0.12 : 0)]; }, n(24), 1, { art: R('valance'), artAt: (s, t) => [s, 1 - ((1 - t) * (0.036 + 0.036 * Math.abs(Math.sin(s * 4 * Math.PI)))) / 0.075] }); };
  const edgeY = (z) => roofY(0.6, z);
  scal((s) => { const z = lerp(-1.285, 0.925, s); return [-0.60 * narrow(z), edgeY(z), z]; }, 5); scal((s) => { const z = lerp(0.925, -1.285, s); return [0.60 * narrow(z), edgeY(z), z]; }, 5);
  scal((s) => { const x = lerp(0.58, -0.58, s); return [x, roofY(x / narrow(-1.285), -1.285), -1.29]; }, 3);
  // Sign board over the windscreen.
  C.patch(K.panel, (s, t) => { const x = lerp(-0.548, 0.548, s), yt = roofY(x / narrow(0.925), 0.925) + 0.004, a = Math.abs(x) / 0.548; return [x, yt - (1 - t) * lerp(0.118, 0.045, smooth(0.72, 1, a)), 0.930 + 0.012 * (1 - a * a)]; }, n(26), 2, { art: R('brow'), artAt: (s, t) => [clamp((s - 0.5) * 1.096 / 0.84 + 0.5, 0.004, 0.996), t], back: { t: 0.01, key: K.paintIn } });
  // Rexine back with a clear window.
  const hy0 = 0.915, hy1 = roofY(0, -1.285), back = (x, y) => [x, y, -1.282 - 0.018 * Math.cos((x / 0.55) * 1.4) * Math.sin(clamp((y - hy0) / (hy1 - hy0), 0, 1) * Math.PI)];
  const wx = 0.285, w0 = 1.275, w1 = 1.515, sheet = (x0, x1, y0, y1, nu, nv) => { const at = (s, t) => { const x = lerp(x0, x1, s), hi = Math.min(y1, roofY(x / narrow(-1.285), -1.285)), y = lerp(Math.min(y0, hi), hi, t); return [x, y]; }; C.patch(K.cloth, (s, t) => back(...at(s, t)), nu, nv, { art: R('hood'), artAt: (s, t) => { const [x, y] = at(s, t); return [0.5 - x / 1.10, clamp((y - hy0) / 0.83, 0, 1)]; }, size: [x0 - x1, y1 - y0] }); };
  sheet(0.545, -0.545, hy0, w0 + 0.004, n(20), n(7)); sheet(0.545, wx, w0, w1, n(6), n(5)); sheet(-wx, -0.545, w0, w1, n(6), n(5)); sheet(0.545, -0.545, w1 - 0.004, hy1, n(20), n(5));
  { const fr = []; const cr = 0.035, m = 5; for (const [sx, sy, a0] of [[-1, -1, 0], [1, -1, 1], [1, 1, 2], [-1, 1, 3]]) for (let i = 0; i <= m; i++) { const a = Math.PI + a0 * Math.PI / 2 + (i / m) * Math.PI / 2; fr.push([sx * (wx - cr) + Math.cos(a) * cr, (sy < 0 ? w0 + cr : w1 - cr) + Math.sin(a) * cr]); } const L = fr.length; C.sweep(K.cloth, fr.map(([x, y], i) => { const T = V3(back(...fr[(i + 1) % L])).sub(V3(back(...fr[(i - 1 + L) % L]))).normalize(), N = V3([0, 0, -1]), O = N.clone().cross(T).normalize(); return { p: V3(back(x, y)), a: O, b: T.clone().cross(O) }; }), [[-0.014, -0.004], [0.010, -0.005], [0.012, 0.0], [0.010, 0.005], [-0.014, 0.004]], { closed: true, color: '#1a1a18' }); }
  C.both(() => C.patch(K.clothEdge, (s, t) => { const y = lerp(0.90, 1.60, t), z = lerp(-1.285, -1.285 + 0.10 + 0.17 * smooth(0.25, 1, t), s); return [0.556 + 0.012 * Math.sin(t * 3), Math.min(y, roofY(0.58, z)), z]; }, 5, n(8), { art: R('hood'), artU: [0.02, 0.10], artV: [0.05, 0.95], size: [0.2, 0.7] }));
  // Tassels at the corners and a garland of plastic marigolds under the sign.
  const tassel = (x, y, z, s) => { C.push(xf(x, y, z)); C.rod(K.loose, [0, 0, 0], [0, -0.03, 0], 0.002, 4, '#c9a23a'); C.ball(K.loose, 0.011, 0.010, 0.011, xf(0, -0.036, 0), s ? '#b3261c' : '#c9a23a', 8, 5); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, c = ['#b3261c', '#c9a23a', '#1f7a4a', '#c65a86'][i % 4]; C.quad(K.loose, [Math.cos(a) * 0.004, -0.04, Math.sin(a) * 0.004], [Math.cos(a + 0.9) * 0.007, -0.04, Math.sin(a + 0.9) * 0.007], [Math.cos(a + 0.7) * 0.016, -0.125 - 0.01 * (i % 3), Math.sin(a + 0.7) * 0.016], [Math.cos(a) * 0.014, -0.125, Math.sin(a) * 0.014], c); } C.pop(); };
  for (const s of [1, -1]) { tassel(s * 0.553, 1.585, 0.90, s > 0); tassel(s * 0.560, 1.565, -1.27, s < 0); }
  for (let i = 0; i <= 26; i++) { const t = i / 26, u = (t * 4) % 1, x = lerp(-0.50, 0.50, t), y = 1.632 - 0.10 * (Math.abs(x) / 0.5) ** 6 - 0.030 * Math.sin(u * Math.PI) - 0.012; C.push(xf(x, y, 0.918 + 0.004 * (i % 2), rnd() * 3, rnd() * 2)); C.ball(K.loose, 0.0135, 0.0105, 0.0135, xf(), ['#d9831a', '#e2ae22', '#d9831a', '#c65a86', '#ded6bd'][i % 5], 6, 3); C.pop(); if (i % 3 === 1) C.tri(K.loose, [x, y, 0.918], [x + 0.014, y - 0.028, 0.922], [x - 0.006, y - 0.030, 0.920], '#2c6b3a'); }
  out.canopy = C.merged();
  const Wn = new Parts(null); Wn.patch(K.sheet, (s, t) => back(lerp(wx, -wx, s), lerp(w0, w1, t)), 6, 3); { const g = Wn.merged(), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.15 + u.getX(i) * 0.5, 0.45 + u.getY(i) * 0.35); out.window = g; }

  // ---------------------------------------------------------------- front guard with the pointed arch
  const Gd = new Parts(art), gz = (x) => 1.342 - 0.30 * (Math.abs(x) / 0.60) ** 3.2, TB = (pts, r = 0.0135, seg) => Gd.pipe(K.chromeTube, pts, r, n(11), { color: '#cfd1d0', seg: seg <= 4 ? seg : n(seg || pts.length * 5) });
  const lo = 0.735, bot = 0.42;
  TB([[0.592, bot + 0.02, 0.985], [0.603, 0.50, 0.985], [0.605, 0.60, 0.985], [0.600, 0.69, 0.992], [0.575, 0.728, 1.035], [0.50, lo, gz(0.5)], [0.36, lo, gz(0.36)], [0.18, lo, gz(0.18)], [0, lo, gz(0)], [-0.18, lo, gz(0.18)], [-0.36, lo, gz(0.36)], [-0.50, lo, gz(0.5)], [-0.575, 0.728, 1.035], [-0.600, 0.69, 0.992], [-0.605, 0.60, 0.985], [-0.603, 0.50, 0.985], [-0.592, bot + 0.02, 0.985]], 0.0145, 62);
  TB([[0.595, bot + 0.05, 0.985], [0.58, bot + 0.006, 1.03], [0.50, bot, gz(0.5)], [0.25, bot, gz(0.25)], [0, bot, gz(0)], [-0.25, bot, gz(0.25)], [-0.50, bot, gz(0.5)], [-0.58, bot + 0.006, 1.03], [-0.595, bot + 0.05, 0.985]], 0.0135, 34);
  for (const s of [1, -1]) {
    const p = (x, y, dz = 0) => [s * x, y, gz(x) + dz];
    TB([p(0.445, lo), p(0.452, 0.84), p(0.447, 0.925), p(0.425, 0.968), p(0.375, 0.982), p(0.20, 0.985)], 0.0125, 26); TB([p(0.20, lo), p(0.20, 0.985)], 0.0125, 1);
    // The ogee: steep off the post, flattening, then sharp up to the point.
    TB([p(0.200, 0.975), p(0.190, 1.012), p(0.166, 1.045), p(0.128, 1.072), p(0.088, 1.094), p(0.050, 1.118), p(0.022, 1.150), p(0.004, 1.188)], 0.0125, 30);
    TB([p(0.30, bot), p(0.30, lo)], 0.0105, 1); TB([p(0.13, bot), p(0.13, lo)], 0.0105, 1);
    TB([[s * 0.603, 0.60, 0.985], [s * 0.53, 0.60, 0.95]], 0.0095, 2); TB([p(0.26, lo - 0.004), [s * 0.26, 0.742, noseZ(0.26, 0.742) - 0.01]], 0.010, 2); TB([p(0.28, bot), [s * 0.28, 0.40, 1.08]], 0.010, 2);
    Gd.bolt(K.steel, xf(s * 0.62, 0.60, 0.985, 0, 0, -s * Math.PI / 2), 0.007, '#a5a7a3'); Gd.bolt(K.steel, xf(s * 0.62, 0.50, 0.985, 0, 0, -s * Math.PI / 2), 0.007, '#a5a7a3');
    for (const x of [0.20]) Gd.ball(K.chromeTube, 0.0155, 0.0155, 0.0155, xf(s * x, 0.984, gz(x)), '#c4c6c5', 10, 6);
  }
  Gd.ball(K.chromeTube, 0.0125, 0.017, 0.0125, xf(0, 1.190, gz(0)), '#cfd1d0', 10, 6); TB([[0, lo, gz(0)], [0, lo - 0.05, gz(0) - 0.01], [0, 0.66, 1.20]], 0.009, 4);
  Gd.patch(K.panel, (s, t) => [-0.18 + 0.36 * s, lerp(0.505, 0.62, t), gz(0) + 0.016 - 0.0 * s], 2, 1, { art: R('plate'), back: { t: 0.003 } });
  out.guard = Gd.merged();

  // ---------------------------------------------------------------- rear bumper
  const Bm = new Parts(art), bz = -1.372; Bm.pipe(K.chromeTube, [[0.53, 0.40, -1.20], [0.565, 0.40, -1.30], [0.53, 0.40, bz], [0.30, 0.40, bz], [0, 0.40, bz], [-0.30, 0.40, bz], [-0.53, 0.40, bz], [-0.565, 0.40, -1.30], [-0.53, 0.40, -1.20]], 0.0155, n(10), { color: CHROME, seg: n(36) });
  Bm.pipe(K.chromeTube, [[0.50, 0.40, bz], [0.50, 0.515, bz], [0.46, 0.545, bz], [0.24, 0.545, bz], [0.21, 0.52, bz], [0.21, 0.40, bz]], 0.0115, n(8), { color: CHROME, seg: n(26) }); Bm.pipe(K.chromeTube, [[-0.50, 0.40, bz], [-0.50, 0.515, bz], [-0.46, 0.545, bz], [-0.24, 0.545, bz], [-0.21, 0.52, bz], [-0.21, 0.40, bz]], 0.0115, n(8), { color: CHROME, seg: n(26) });
  for (const s of [1, -1]) { Bm.rod(K.iron, [s * 0.36, 0.40, bz], [s * 0.36, 0.385, -1.25], 0.010, 8, IRON); Bm.rod(K.chromeTube, [s * 0.355, 0.40, bz], [s * 0.355, 0.545, bz], 0.009, 8, CHROME); Bm.ball(K.rubber, 0.024, 0.024, 0.02, xf(s * 0.565, 0.40, -1.30), '#1b1a19', 8, 6); }
  Bm.patch(K.panel, (s, t) => [0.18 - 0.36 * s, lerp(0.342, 0.457, t), bz - 0.019], 2, 1, { art: R('plate'), back: { t: 0.003, key: K.steel } }); for (const s of [1, -1]) Bm.bolt(K.steel, xf(s * 0.15, 0.40, bz - 0.021, 0, -Math.PI / 2), 0.0045, '#9c9c96');
  out.bumper = Bm.merged();

  // ---------------------------------------------------------------- mirrors with a posy at the stem
  for (const s of [1, -1]) {
    const M = new Parts(art), c = [s * 0.625, 1.475, 0.80]; M.pipe(K.chromeTube, [[s * 0.452, 1.36, 0.80], [s * 0.50, 1.365, 0.82], [s * 0.565, 1.40, 0.835], [s * 0.612, 1.452, 0.825]], 0.0062, n(8), { color: CHROME, seg: 12 });
    M.push(xf(c[0], c[1], c[2], s * 0.20, 0.05)); const rad = (k, z, w = 1) => { const o = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * TAU, e = 0.72; o.push([0.066 * k * w * sgnPow(Math.cos(a), e), 0.046 * k * w * sgnPow(Math.sin(a), e), z]); } return o; };
    const rings = [rad(0.55, 0.030), rad(0.86, 0.022), rad(1.0, 0.006), rad(1.03, -0.006), rad(0.95, -0.009)];
    for (let k = 0; k + 1 < rings.length; k++) M.patch(K.gloss, (u, t) => { const i = Math.min(15, Math.floor(u * 16)), f = u * 16 - i, a = rings[k], b = rings[k + 1]; return [0, 1, 2].map((q) => lerp(lerp(a[i][q], a[i + 1][q], f), lerp(b[i][q], b[i + 1][q], f), t)); }, 16, 1, { color: '#141516', flip: true });
    M.patch(K.gloss, (u, t) => { const a = u * TAU; return [0.036 * sgnPow(Math.cos(a), 0.72) * t, 0.025 * sgnPow(Math.sin(a), 0.72) * t, 0.030]; }, 16, 1, { color: '#141516', flip: true });
    M.patch(K.mirror, (u, t) => { const a = -u * TAU; return [0.063 * sgnPow(Math.cos(a), 0.72) * t, 0.0435 * sgnPow(Math.sin(a), 0.72) * t, -0.0085]; }, 18, 1, { color: '#e6e9ea', flip: true }); M.pop();
    for (let i = 0; i < 7; i++) { const a = i * 2.4, q = 0.012 + 0.003 * (i % 3); M.push(xf(s * 0.50 + Math.cos(a) * 0.022, 1.372 + Math.sin(a) * 0.020, 0.812 + 0.008 * (i % 2), a, i)); M.ball(K.boot, q, q * 0.75, q, xf(), ['#b3261c', '#e2ae22', '#ded6bd', '#c65a86'][i % 4], 7, 4); M.pop(); } for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; M.tri(K.boot, [s * 0.50, 1.372, 0.81], [s * 0.50 + Math.cos(a) * 0.05, 1.372 + Math.sin(a) * 0.045, 0.80], [s * 0.50 + Math.cos(a + 0.35) * 0.044, 1.372 + Math.sin(a + 0.35) * 0.04, 0.815], '#2c6b3a'); M.tri(K.boot, [s * 0.50, 1.372, 0.81], [s * 0.50 + Math.cos(a + 0.35) * 0.044, 1.372 + Math.sin(a + 0.35) * 0.04, 0.815], [s * 0.50 + Math.cos(a) * 0.05, 1.372 + Math.sin(a) * 0.045, 0.80], '#2c6b3a'); }
    out[s > 0 ? 'mirrorL' : 'mirrorR'] = M.merged();
  }
  out.body = P.merged();
  buildSteer(out, art, near, lens, facing, det);
  buildWheels(out, n, det, art);

  // Stand-ins for the light bake.
  const boxes = [[-0.57, 0.57, 1.66, 1.78, -1.28, 0.9, 0.0], [-0.5, 0.5, 0.31, 0.355, -1.25, 0.62, 0], [-0.5, 0.5, 0.36, 0.82, 0.97, 1.08, 0.05], [0.10, 0.49, 0.37, 0.655, 0.45, 0.93, 0], [-0.46, 0.46, 0.38, 0.59, -0.35, -0.01, 0], [-0.44, 0.44, 0.38, 0.62, -1.16, -0.75, 0], [-0.46, 0.46, 0.66, 1.08, -1.25, -1.215, 0], [0.535, 0.552, 0.6, 0.88, -1.17, -0.58, 0], [-0.552, -0.535, 0.6, 0.88, -1.17, -0.58, 0], [-0.5, 0.5, 0.4, 0.88, -1.292, -1.27, 0], [-0.5, 0.5, 0.95, 1.6, -1.292, -1.272, 0.35], [-0.21, 0.21, 0.62, 1.16, -0.27, -0.08, 0.1], [0.505, 0.525, 0.38, 0.69, 0.46, 0.9, 0], [-0.525, -0.505, 0.38, 0.69, 0.46, 0.9, 0], [-0.09, 0.09, 0.95, 1.16, 0.56, 0.74, 0.2]];
  bakeAO([out.body, out.panelL, out.panelR, out.canopy, out.guard, out.bumper, out.lamps, out.steer, out.fork, out.boot, out.axle, out.podLamp, out.mirrorL, out.mirrorR], boxes, ctx.q.mobile ? 26 : 40);
  return out;
}

/** Everything that turns with the handlebar, in vehicle space at zero steer. */
function buildSteer(out, art, n, lens, facing, det) {
  const S = new Parts(art), F = new Parts(art), B = new Parts(art), R = art.region, q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), AXIS.d);
  const leg = (P, x, t) => P.push(new THREE.Matrix4().compose(V3(onAxis(t, x)), q, new THREE.Vector3(1, 1, 1)));
  for (const s of [1, -1]) {
    const x = s * 0.088;
    // Red cover with the word cut through it, silver collar, black cap.
    leg(S, x, 0.455); S.lathe(K.red, [[0.030, 0], [0.041, 0.0], [0.041, 0.0], [0.0425, 0.006], [0.0415, 0.012], [0.0415, 0.222], [0.0425, 0.228], [0.041, 0.234], [0.041, 0.234]], n(26), '#a3150f');
    S.patch(K.red, (u, t) => { const a = lerp(0.95, -0.95, t) + (s > 0 ? -1.15 : Math.PI + 1.15); return [Math.cos(a) * 0.0422, 0.202 - u * 0.172, Math.sin(a) * 0.0422]; }, 3, n(12), { art: R('speed'), size: [0.17, 0.08], flip: false });
    S.lathe(K.alu, [[0.041, 0.234], [0.0405, 0.236], [0.0405, 0.262], [0.039, 0.268], [0.032, 0.272]], n(24), '#b9bcb9'); S.lathe(K.black, [[0.032, 0.270], [0.040, 0.274], [0.0415, 0.279], [0.0415, 0.302], [0.039, 0.309], [0.031, 0.311], [0.029, 0.308], [0, 0.311]], n(20), '#1d1e1f'); S.pop();
    // Bracket ear with its bolt, reaching up to the headlamp shell.
    leg(S, x, 0.62); const sh = new THREE.Shape(); sh.moveTo(-0.03, -0.055); sh.lineTo(0.03, -0.05); sh.lineTo(0.036, 0.02); sh.quadraticCurveTo(0.055, 0.075, 0.052, 0.118); sh.absarc(0.032, 0.122, 0.021, 0, Math.PI, false); sh.quadraticCurveTo(0.004, 0.07, -0.03, 0.045); sh.closePath(); const h1 = new THREE.Path(); h1.absarc(0.018, 0.052, 0.0085, 0, TAU, true); sh.holes.push(h1);
    S.add(K.red, new THREE.ExtrudeGeometry(sh, { depth: 0.005, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 1, curveSegments: 8 }), xf(s * 0.034, 0, 0.012, -Math.PI / 2 + 0.0, 0, 0), '#a3150f'); S.push(xf(s * 0.041, 0.122, 0.044, 0, 0, -s * Math.PI / 2)); S.lathe(K.steel, [[0.013, 0], [0.013, 0.003], [0.013, 0.003], [0.0085, 0.003], [0.0085, 0.012], [0.0085, 0.012], [0.006, 0.014], [0, 0.014]], 6, '#b9b4a5'); S.pop(); S.pop();
    // Lower slider, rides with the wheel.
    leg(F, x, 0.0); F.lathe(K.alu, [[0, -0.032], [0.022, -0.030], [0.027, -0.02], [0.027, 0.03], [0.023, 0.05], [0.023, 0.215], [0.031, 0.22], [0.031, 0.235], [0.02, 0.24], [0.019, 0.42]], n(16), '#8a8c89'); F.pop();
    F.push(xf(x, 0.27, 1.02, 0, 0, Math.PI / 2)); F.lathe(K.steel, [[0, -0.022], [0.014, -0.022], [0.014, 0.022], [0, 0.022]], 6, '#8b8a84'); F.pop();
    // Ribbed brass-yellow boot, squeezed as the shock works.
    leg(B, x, 0.235); const pr = [[0.030, 0]]; for (let i = 0; i < 9; i++) { const y = 0.006 + i * 0.0245; pr.push([0.0375, y], [0.0462, y + 0.007], [0.0462, y + 0.015]); } pr.push([0.0375, 0.226]); B.lathe(K.boot, pr, n(15), '#ffffff', { tint: (t) => { const k = 0.8 + 0.25 * Math.sin(t * 57); return [0.52 * k, 0.30 * k, 0.075 * k]; } }); B.pop();
  }
  out.bootBase = onAxis(0.235);
  // Triple clamps and stem.
  S.push(new THREE.Matrix4().compose(V3(onAxis(0.735)), q, new THREE.Vector3(1, 1, 1))); S.rbox(K.black, 0.235, 0.030, 0.075, 0.012, null, '#1b1c1d', 1); S.lathe(K.steel, [[0.019, 0.015], [0.019, 0.028], [0.014, 0.03], [0, 0.03]], 6, '#a3a49f'); S.bolt(K.steel, xf(0.06, 0.0, -0.038, 0, -Math.PI / 2), 0.0065, '#a3a49f'); S.bolt(K.steel, xf(-0.06, 0.0, -0.038, 0, -Math.PI / 2), 0.0065, '#a3a49f'); S.pop();
  S.push(new THREE.Matrix4().compose(V3(onAxis(0.45)), q, new THREE.Vector3(1, 1, 1))); S.rbox(K.black, 0.225, 0.034, 0.066, 0.012, null, '#17181a', 1); S.pop();
  // Handlebar, grips, levers.
  const top = onAxis(0.80); S.rbox(K.black, 0.075, 0.05, 0.05, 0.01, xf(0, top[1], top[2], 0, 0.5), '#1b1c1d'); const bar = [[-0.30, 1.069, 0.442], [-0.225, 1.080, 0.492], [-0.165, 1.088, 0.530], [-0.10, 1.062, 0.580], [-0.04, 1.008, 0.612], [0, 1.0, 0.615], [0.04, 1.008, 0.612], [0.10, 1.062, 0.580], [0.165, 1.088, 0.530], [0.225, 1.080, 0.492], [0.30, 1.069, 0.442]];
  S.pipe(K.chromeTube, bar, 0.0108, n(10), { color: CHROME, seg: n(34) });
  for (const s of [1, -1]) {
    const a = V3([s * 0.172, 1.0885, 0.526]), b = V3([s * 0.302, 1.0685, 0.4405]), d = b.clone().sub(a), qq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), L = d.length(), pr = [[0.0125, 0], [0.021, 0], [0.021, 0], [0.021, 0.006], [0.0165, 0.009]];
    for (let i = 0; i < 9; i++) { const y = 0.012 + i * 0.014; pr.push([0.0174, y], [0.0174, y + 0.008], [0.0155, y + 0.0105]); } pr.push([0.0185, L - 0.012], [0.0195, L - 0.004], [0.017, L], [0, L + 0.001]);
    S.push(new THREE.Matrix4().compose(a, qq, new THREE.Vector3(1, 1, 1))); S.lathe(K.rubber, pr, n(14), s > 0 ? '#191919' : '#1c1a19'); S.pop();
    // Switch block and brake lever.
    S.push(new THREE.Matrix4().compose(a.clone().addScaledVector(d, -0.10), qq, new THREE.Vector3(1, 1, 1))); S.rbox(K.black, 0.042, 0.034, 0.044, 0.008, null, '#202122', 1); S.fine(() => { S.rbox(K.red, 0.010, 0.006, 0.010, 0.002, xf(-0.005, 0.006, -0.024), s > 0 ? '#b3261c' : '#c9a23a'); S.ball(K.black, 0.005, 0.005, 0.003, xf(0.010, -0.006, -0.023), '#0b5a33', 6, 4); }); S.pop();
    S.pipe(K.alu, [[s * 0.150, 1.085, 0.553], [s * 0.185, 1.083, 0.566], [s * 0.235, 1.070, 0.548], [s * 0.285, 1.058, 0.512], [s * 0.312, 1.054, 0.489]], (t) => 0.0062 * (t > 0.96 ? 1.5 : 1.1 - 0.2 * t), 7, { color: '#a5a7a4', seg: n(16) });
    S.fine(() => { S.ball(K.alu, 0.0085, 0.0085, 0.0085, xf(s * 0.313, 1.054, 0.488), '#a5a7a4', 8, 5);
    // Cables loop forward and down to the head.
    S.pipe(K.black, [[s * 0.148, 1.082, 0.560], [s * 0.120, 1.10, 0.62], [s * 0.095, 1.02, 0.70], [s * 0.060, 0.90, 0.74], [s * 0.03, 0.80, 0.76]], 0.0036, 5, { color: '#131313', seg: n(14) }); });
  }
  S.fine(() => S.pipe(K.black, [[-0.148, 1.075, 0.55], [-0.13, 1.12, 0.60], [-0.07, 1.06, 0.72], [-0.05, 0.88, 0.75], [-0.02, 0.79, 0.77]], 0.0042, 5, { color: '#3a3a38', seg: n(14) }));

  // Glossy headlamp shell and the faceted instrument pod on top of it.
  S.push(xf(0, 0.945, 0.745, 0, 0.06)); S.push(xf(0, 0, 0, 0, Math.PI / 2)); S.lathe(K.gloss, [[0, -0.085], [0.03, -0.083], [0.062, -0.070], [0.086, -0.045], [0.099, -0.010], [0.103, 0.030], [0.104, 0.075], [0.104, 0.075], [0.107, 0.077], [0.107, 0.090], [0.103, 0.095], [0.097, 0.093]], n(30), '#101112'); S.pop(); S.rbox(K.black, 0.05, 0.022, 0.03, 0.004, xf(0.035, 0.080, -0.028, 0, -0.6), '#08090a'); S.pop();
  const PL = new Parts(null); lens(PL, facing([0, 0.940, 0.836], [0, -0.06, 1]), 0.0965, LAMP.pod, '#eef0ea', 0.22, n(28));
  // Facets: rings of an uneven octagon from the display bezel to the beak.
  const base = xf(0, 1.098, 0.628, 0, 0.50); // tilted so the display faces the rider
  S.push(base); const oct = (w, t, b, z, k = 0.56) => [[-w * k, t, z], [w * k, t, z], [w, t * 0.30, z], [w * 0.90, -b * 0.62, z], [w * 0.46, -b, z], [-w * 0.46, -b, z], [-w * 0.90, -b * 0.62, z], [-w, t * 0.30, z]];
  const rings = [oct(0.094, 0.060, 0.056, -0.008), oct(0.104, 0.070, 0.066, -0.010), oct(0.112, 0.077, 0.072, 0.012), oct(0.113, 0.080, 0.070, 0.055), oct(0.092, 0.066, 0.052, 0.108, 0.62), oct(0.055, 0.036, 0.034, 0.142, 0.7)];
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < 8; i++) { const a = rings[k], b = rings[k + 1], j = (i + 1) % 8, c = 0.8 + 0.3 * ((i * 7 + k * 3) % 5) / 5; S.quad(K.black, a[j], a[i], b[i], b[j], new THREE.Color('#1c1d1f').multiplyScalar(c).toArray()); }
  for (let i = 1; i < 7; i++) { S.tri(K.black, rings[5][0], rings[5][i], rings[5][i + 1], '#1c1d1f'); }
  // Pressed grooves across the brow of the pod.
  S.fine(() => { for (let i = 0; i < 6; i++) S.box(K.black, 0.115 - i * 0.006, 0.0022, 0.0035, xf(0, 0.0785 + 0.0004 * i, 0.016 + i * 0.0072), '#3b3c3d'); });
  S.quad(K.black, [0.093, -0.054, -0.003], [-0.093, -0.054, -0.003], [-0.093, 0.058, -0.003], [0.093, 0.058, -0.003], '#0b0c0d');
  S.push(xf(0.0, -0.066, -0.014, 0, -Math.PI / 2)); S.lathe(K.chrome, [[0.0115, -0.004], [0.0115, 0.004], [0.0095, 0.006], [0.008, 0.005], [0, 0.005]], 14, CHROME); S.box(K.black, 0.002, 0.001, 0.010, xf(0, 0.0056, 0), '#050505'); S.pop(); S.pop();
  const D = new Parts(null); D.push(base); D.quad(K.sheet, [0.078, -0.046, -0.0085], [-0.078, -0.046, -0.0085], [-0.078, 0.052, -0.0085], [0.078, 0.052, -0.0085], null, [0, 0, 1, 1]); D.pop(); out.screen = D.merged();
  // Chrome mudguard hugging the front wheel.
  F.patch(K.chrome, (s, t) => { const a = lerp(-0.25, Math.PI * 0.99, t), w = lerp(-0.068, 0.068, s), r = 0.312 - 0.020 * (Math.abs(w) / 0.068) ** 2.5; return [-w, 0.27 + Math.sin(a) * r, 1.02 + Math.cos(a) * r]; }, 8, n(24), { color: CHROME, size: [0.14, 0.9], flip: false, back: { t: 0.003, step: 2, key: K.steel, color: '#6a6660' } });
  for (const s of [1, -1]) for (const a of [0.35, 2.4]) F.rod(K.chromeTube, [s * 0.088, 0.27, 1.02], [s * 0.060, 0.27 + Math.sin(a) * 0.30, 1.02 + Math.cos(a) * 0.30], 0.0045, 6, '#b5b7b5');
  F.patch(K.mat, (s, t) => { const a = Math.PI * 0.99; return [0.055 - 0.11 * s, 0.27 + Math.sin(a) * 0.31 - 0.10 * (1 - t), 1.02 + Math.cos(a) * 0.31 - 0.012 * (1 - t)]; }, 2, 2, { color: '#1b1a19', back: { t: 0.003 } });
  out.steer = S.merged(); out.fork = F.merged(); out.boot = B.merged(); out.podLamp = PL.merged();
  void det;
}

/** Wheels around their own axle (local X), and the rear axle in vehicle space. */
function buildWheels(out, n, det, art) {
  const tyre = (P, side) => {
    const R = 0.27, W = 0.047; P.push(xf(0, 0, 0, 0, 0, Math.PI / 2));
    // Tread with two grooves, rounded shoulders, bulging walls.
    P.lathe(K.rubber, [[0.166, -0.038], [0.174, -0.0435], [0.205, -0.050], [0.240, -0.0485], [0.259, -0.041], [0.2665, -0.028], [0.2675, -0.019], [0.2675, -0.019], [0.262, -0.0165], [0.2685, -0.013], [0.2685, -0.013], [0.2685, 0.013], [0.2685, 0.013], [0.262, 0.0165], [0.2675, 0.019], [0.2675, 0.019], [0.2665, 0.028], [0.259, 0.041], [0.240, 0.0485], [0.205, 0.050], [0.174, 0.0435], [0.166, 0.038]], n(36), '#232120', { tint: (t) => (t > 0.2 && t < 0.8 ? [1.28, 1.2, 1.08] : [1, 1, 1]) });
    // Pressed steel rim, dished to the outside.
    const d = side; P.lathe(K.steel, [[0.150, -0.043], [0.170, -0.045], [0.172, -0.040], [0.158, -0.034], [0.150, -0.030], [0.146, 0.0], [0.150, 0.030], [0.158, 0.034], [0.172, 0.040], [0.170, 0.045], [0.150, 0.043]], n(26), '#8f918e');
    P.lathe(K.steel, [[0.150, 0.043], [0.145, 0.0], [0.150, -0.043]], n(24), '#77756f');
    const disc = [[0.1465, 0.012], [0.128, 0.020], [0.110, 0.012], [0.085, 0.004], [0.062, 0.016], [0.040, 0.022], [0.034, 0.030], [0.026, 0.034], [0.0, 0.036]]; P.lathe(K.steel, d > 0 ? disc.map(([r, y]) => [r, y]) : disc.map(([r, y]) => [r, -y]).reverse(), n(24), '#a2a4a0'); P.lathe(K.steel, d > 0 ? disc.map(([r, y]) => [r, y - 0.006]).reverse() : disc.map(([r, y]) => [r, 0.006 - y]), n(20), '#5a5a57');
    P.lathe(K.chrome, (d > 0 ? [[0.030, 0.030], [0.030, 0.046], [0.024, 0.053], [0.0, 0.055]] : [[0.0, -0.055], [0.024, -0.053], [0.030, -0.046], [0.030, -0.030]]), n(18), CHROME);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; P.push(xf(Math.cos(a) * 0.104, d * 0.0115, Math.sin(a) * 0.104, -a)); P.push(new THREE.Matrix4().makeScale(0.8, 1, 1.25)); P.lathe(K.black, d > 0 ? [[0.0155, 0], [0.013, 0.0015], [0, 0.0015]] : [[0, -0.0015], [0.013, -0.0015], [0.0155, 0]], 10, '#070707'); P.pop(); P.pop(); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; P.bolt(K.steel, xf(Math.cos(a) * 0.052, d * 0.018, Math.sin(a) * 0.052, 0, d > 0 ? 0 : Math.PI), 0.0062, '#c2bfb4'); }
    // Shoulder lugs, slightly uneven.
    const L = det > 0.6 ? 28 : 16; for (let i = 0; i < L; i++) for (const s of [1, -1]) { const a = ((i + (s > 0 ? 0 : 0.5)) / L) * TAU; P.push(xf(Math.cos(a) * 0.2615, s * 0.0325, Math.sin(a) * 0.2615, -a, 0, s * 0.42)); P.box(K.rubber, 0.0095, 0.019, 0.026, null, '#2b2826', 'XzZ'); P.pop(); }
    P.lathe(K.black, [[0.005, d * 0.0], [0.005, d * 0.0]], 4, BLACK); P.push(xf(0.152, d * 0.044, 0.0, 0, 0, -0.5 * d)); P.lathe(K.black, [[0.0035, -0.02], [0.0035, 0.012], [0.0045, 0.013], [0.0045, 0.02], [0, 0.021]], 6, BLACK); P.pop();
    void R; void W; P.pop();
  };
  for (const [name, side] of [['wheelF', 1], ['wheelL', -1], ['wheelR', 1]]) { const P = new Parts(art); tyre(P, side); if (name === 'wheelF') { P.push(xf(0, 0, 0, 0, 0, Math.PI / 2)); P.lathe(K.alu, [[0.05, -0.012], [0.062, -0.016], [0.062, -0.034], [0.03, -0.040], [0, -0.040]].reverse(), n(18), '#8d8f8b'); P.pop(); } out[name] = P.merged(); }
  const A = new Parts(art); A.rod(K.iron, [0.45, 0.27, -0.8], [-0.45, 0.27, -0.8], 0.028, 12, '#312c29'); A.push(xf(0.06, 0.27, -0.8, 0, 0, Math.PI / 2)); A.lathe(K.iron, [[0, -0.10], [0.05, -0.095], [0.085, -0.05], [0.095, 0], [0.085, 0.05], [0.05, 0.095], [0, 0.10]], n(18), '#3a3431'); for (let i = 0; i < 8; i++) A.bolt(K.steel, xf(Math.cos(i * 0.785) * 0.082, 0.0, Math.sin(i * 0.785) * 0.082, -i * 0.785, 0, -Math.PI / 2), 0.005, '#6a655e'); A.pop();
  A.push(xf(0.06, 0.275, -0.62, 0, Math.PI / 2)); A.lathe(K.iron, [[0, -0.09], [0.07, -0.09], [0.076, -0.08], [0.076, 0.08], [0.07, 0.09], [0.03, 0.10], [0, 0.10]], n(20), '#3d4244'); for (let i = 0; i < 12; i++) A.box(K.iron, 0.004, 0.13, 0.012, xf(Math.cos(i * 0.5236) * 0.078, 0, Math.sin(i * 0.5236) * 0.078, -i * 0.5236 + Math.PI / 2), '#33383a'); A.pop();
  for (const s of [1, -1]) { A.push(xf(s * 0.425, 0.27, -0.8, 0, 0, Math.PI / 2)); A.lathe(K.iron, [[0.03, -0.03], [0.105, -0.03], [0.11, -0.024], [0.11, 0.024], [0.105, 0.03], [0.03, 0.03]], n(20), '#3a3431'); A.pop(); A.box(K.iron, 0.055, 0.03, 0.10, xf(s * 0.355, 0.245, -0.8), IRON); for (const z of [-0.77, -0.83]) A.rod(K.steel, [s * 0.355, 0.225, z], [s * 0.355, 0.305, z], 0.005, 6, '#6a655e'); }
  out.axle = A.merged();
}
