// Bodies for the animals. All four-legged kinds share one mesh layout and so do
// all birds; each kind's real shape sits in a row of a small texture that the
// vertex shader reads. A herd of cows, goats and dogs is therefore one draw.

import * as THREE from 'three';

const { sin, cos, abs, PI, hypot } = Math, TAU = PI * 2;
export const BEAST = { cow: 0, calf: 1, goat: 2, dog: 3 }, BIRD = { hen: 0, rooster: 1, duck: 2, crow: 3, egret: 4, kite: 5 };

/** Collects vertices: position + paint, normal + shade, part data, pivots. */
class Shape {
  constructor() { this.a = []; this.idx = []; this.n = 0; }
  v(p, n, paint, part, w, w2, ph, piv) { const l = hypot(...n) || 1; this.a.push(p[0], p[1], p[2], paint, n[0] / l, n[1] / l, n[2] / l, 1, part, w, w2, ph, ...piv); return this.n++; }
  /** Tube through rings [centre, rx, rTop, rBottom, paint, w, w2]; closed ends come from tiny rings. */
  tube(rings, seg, part, ph, piv) {
    const base = this.n, R = rings.length;
    for (let i = 0; i < R; i++) {
      const [c, rx, rt, rb, paint, w, w2] = rings[i], a = rings[Math.max(0, i - 1)][0], b = rings[Math.min(R - 1, i + 1)][0], T = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...T) || 1; T[0] /= l; T[1] /= l; T[2] /= l;
      // Frame across the tube: sideways is x unless the tube itself runs sideways.
      let X = abs(T[0]) > 0.8 ? [0, 0, 1] : [1, 0, 0]; const dt = X[0] * T[0] + X[1] * T[1] + X[2] * T[2]; X = X.map((q, k) => q - T[k] * dt); const xl = hypot(...X); X = X.map((q) => q / xl); const N = [T[1] * X[2] - T[2] * X[1], T[2] * X[0] - T[0] * X[2], T[0] * X[1] - T[1] * X[0]];
      for (let j = 0; j < seg; j++) { const t = (j / seg) * TAU, s = sin(t), k = cos(t), r = k > 0 ? rt : rb, p = [0, 1, 2].map((q) => c[q] + X[q] * s * rx + N[q] * k * r), n = [0, 1, 2].map((q) => (X[q] * s) / Math.max(rx, 1e-3) + (N[q] * k) / Math.max(r, 1e-3)); const g = rings[Math.min(R - 1, i + 1)][1] - rings[Math.max(0, i - 1)][1]; const sl = -g / l, nl = hypot(...n) || 1; this.v(p, n.map((q, m) => q / nl + T[m] * sl * 0.9), paint, part, w, w2, ph, piv); }
    }
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * seg + j, b = base + i * seg + ((j + 1) % seg), c = a + seg, d = b + seg; this.idx.push(a, c, b, b, c, d); }
    return this;
  }
  /** Flat fan; its points are put in the order that turns its front to the normal, so all kinds can share one index. */
  tri(p, n, paint, part, w, w2, ph, piv) {
    const b = this.n, m = p.length, u = [0, 1, 2].map((k) => p[1][k] - p[0][k]), v = [0, 1, 2].map((k) => p[2][k] - p[0][k]), up = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] > 0;
    for (let i = 0; i < m; i++) { const j = up || !i ? i : m - i; this.v(p[j], n, paint, part, Array.isArray(w) ? w[j] : w, w2, ph, piv); } for (let i = 1; i < m - 1; i++) this.idx.push(b, b + i, b + i + 1);
  }
}
const P = { TRUNK: 0, FRONT: 1, REAR: 2, TAIL: 3, EAR: 4, ROPE: 5, WING: 6, LEG: 7, FAN: 8 };

// ------------------------------------------------------------------ four legs. Rings: [z, y, half width, up, down, neck weight]
const KIND = {
  cow: {
    spine: [[-0.735, 1.00, 0.02, 0.02, 0.02, 0], [-0.72, 0.97, 0.105, 0.10, 0.17, 0], [-0.60, 0.945, 0.195, 0.155, 0.27, 0], [-0.32, 0.895, 0.225, 0.185, 0.325, 0], [0.04, 0.875, 0.262, 0.20, 0.355, 0], [0.34, 0.895, 0.228, 0.235, 0.345, 0], [0.52, 0.94, 0.165, 0.285, 0.37, 0.02], [0.68, 0.995, 0.108, 0.165, 0.37, 0.3], [0.83, 1.045, 0.088, 0.115, 0.29, 0.7], [0.94, 1.09, 0.094, 0.092, 0.165, 1], [1.03, 1.095, 0.122, 0.082, 0.125, 1], [1.135, 1.025, 0.098, 0.078, 0.125, 1], [1.23, 0.945, 0.078, 0.068, 0.100, 1], [1.31, 0.875, 0.086, 0.064, 0.074, 1], [1.352, 0.838, 0.062, 0.048, 0.050, 1]],
    neck: [0.95, 0.52], front: [0.125, 0.82, 0.42, 0.40, 0.44, 0.415], rear: [0.135, 0.89, -0.50, 0.45, -0.665, -0.60], fr: [0.095, 0.070, 0.046, 0.052, 0.036, 0.041, 0.055], rr: [0.150, 0.108, 0.056, 0.053, 0.038, 0.043, 0.057], foot: 0.045,
    ear: [[0.100, 1.125, 0.965], [0.275, 1.045, 0.915], [0.010, 0.060, 0.030]], horn: [[0.066, 1.165, 0.985], [0.155, 1.235, 1.01], [0.160, 1.355, 1.085], 0.021], tail: [[0, 1.02, -0.72], [0, 0.93, -0.80], [0, 0.71, -0.80], [0, 0.52, -0.785], [0, 0.38, -0.78]], tr: [0.026, 0.019, 0.013, 0.032, 0.006], eye: [0.108, 1.070, 1.085, 0.0145], nose: [0, 0.862, 1.335, 0.092], belly: 0.52, rope: true, height: 1.2,
  },
  goat: {
    spine: [[-0.365, 0.50, 0.01, 0.01, 0.01, 0], [-0.355, 0.482, 0.062, 0.055, 0.085, 0], [-0.28, 0.468, 0.105, 0.080, 0.130, 0], [-0.14, 0.446, 0.132, 0.092, 0.166, 0], [0.02, 0.440, 0.142, 0.092, 0.172, 0], [0.16, 0.452, 0.118, 0.095, 0.158, 0], [0.25, 0.484, 0.086, 0.092, 0.142, 0.05], [0.315, 0.545, 0.062, 0.072, 0.112, 0.35], [0.37, 0.612, 0.050, 0.055, 0.076, 0.75], [0.42, 0.662, 0.052, 0.047, 0.062, 1], [0.47, 0.668, 0.057, 0.044, 0.060, 1], [0.53, 0.632, 0.045, 0.038, 0.050, 1], [0.585, 0.590, 0.034, 0.030, 0.038, 1], [0.622, 0.562, 0.032, 0.026, 0.026, 1], [0.638, 0.548, 0.014, 0.012, 0.012, 1]],
    neck: [0.485, 0.25], front: [0.062, 0.41, 0.20, 0.195, 0.212, 0.20], rear: [0.066, 0.44, -0.25, 0.215, -0.325, -0.295], fr: [0.046, 0.033, 0.021, 0.024, 0.016, 0.018, 0.023], rr: [0.068, 0.048, 0.025, 0.025, 0.017, 0.019, 0.024], foot: 0.022,
    ear: [[0.048, 0.680, 0.435], [0.118, 0.588, 0.445], [0.008, 0.016, 0.034]], horn: [[0.024, 0.705, 0.435], [0.036, 0.758, 0.405], [0.046, 0.785, 0.355], 0.011], tail: [[0, 0.515, -0.355], [0, 0.545, -0.40], [0, 0.57, -0.425], [0, 0.585, -0.44], [0, 0.59, -0.45]], tr: [0.019, 0.022, 0.019, 0.012, 0.004], eye: [0.053, 0.655, 0.500, 0.0084], nose: [0, 0.560, 0.630, 0.024], belly: 0.265, rope: true, height: 0.55,
  },
  dog: {
    spine: [[-0.345, 0.475, 0.008, 0.008, 0.008, 0], [-0.335, 0.462, 0.045, 0.045, 0.055, 0], [-0.26, 0.456, 0.070, 0.062, 0.078, 0], [-0.12, 0.456, 0.066, 0.060, 0.076, 0], [0.04, 0.446, 0.078, 0.066, 0.110, 0], [0.16, 0.452, 0.082, 0.075, 0.128, 0], [0.24, 0.482, 0.066, 0.072, 0.112, 0.08], [0.295, 0.522, 0.056, 0.060, 0.086, 0.4], [0.345, 0.575, 0.053, 0.054, 0.066, 0.8], [0.39, 0.614, 0.058, 0.050, 0.056, 1], [0.44, 0.624, 0.060, 0.046, 0.054, 1], [0.497, 0.598, 0.041, 0.034, 0.042, 1], [0.56, 0.578, 0.030, 0.027, 0.030, 1], [0.608, 0.568, 0.025, 0.024, 0.022, 1], [0.622, 0.566, 0.010, 0.010, 0.010, 1]],
    neck: [0.475, 0.23], front: [0.058, 0.43, 0.185, 0.215, 0.165, 0.185], rear: [0.060, 0.45, -0.25, 0.20, -0.325, -0.29], fr: [0.040, 0.028, 0.020, 0.020, 0.014, 0.018, 0.024], rr: [0.058, 0.044, 0.024, 0.021, 0.015, 0.018, 0.024], foot: 0.02,
    ear: [[0.034, 0.650, 0.405], [0.062, 0.722, 0.425], [0.014, 0.004, 0.030]], horn: [[0.01, 0.66, 0.41], [0.01, 0.66, 0.41], [0.01, 0.66, 0.41], 0.001], tail: [[0, 0.49, -0.335], [0, 0.555, -0.405], [0, 0.655, -0.425], [0, 0.715, -0.375], [0, 0.705, -0.315]], tr: [0.021, 0.021, 0.020, 0.016, 0.005], eye: [0.035, 0.624, 0.482, 0.0078], nose: [0, 0.572, 0.62, 0.019], belly: 0.31, rope: false, height: 0.52,
  },
};
// A calf is a small cow with long legs, a short face and no horns.
KIND.calf = { ...KIND.cow, spine: KIND.cow.spine.map(([z, y, a, b, c, w]) => [z * 0.92, y + 0.03, a * 0.84, b * (z > 0.4 && z < 0.8 ? 0.62 : 0.86), c * (z > 0.6 ? 0.66 : 0.84), w]), horn: KIND.dog.horn.map((p) => (Array.isArray(p) ? [0.02, 1.10, 0.90] : p)), ear: [[0.082, 1.150, 0.885], [0.225, 1.075, 0.840], [0.008, 0.052, 0.028]], eye: [0.091, 1.100, 0.998, 0.0135], nose: [0, 0.892, 1.228, 0.076], neck: [0.97, 0.48], rope: false };

function buildBeast(K) {
  const S = new Shape(), np = [K.neck[0], K.neck[1], 0, 0];
  S.tube(K.spine.map(([z, y, a, b, c, w], i) => [[0, y, z], a, b, c, i >= 13 ? 2 : 0, w, i / 14]), 9, P.TRUNK, 0, np);
  for (const [D, r, part, ph] of [[K.front, K.fr, P.FRONT, 0.25], [K.rear, K.rr, P.REAR, 0]]) for (const s of [1, -1]) { // hip, thigh, knee, shin, fetlock, hoof
    const [x, hy, hz, ky, kz, fz] = D, pt = (t) => (t < 0.5 ? [x * s * (1 - t * 0.1), hy + (ky - hy) * t * 2, hz + (kz - hz) * t * 2] : [x * s * 0.95, ky * (1 - (t - 0.5) * 2) + K.foot * (t - 0.5) * 2, kz + (fz - kz) * (t - 0.5) * 2]);
    const rows = [[pt(0), r[0], 0], [pt(0.22), r[1], 0], [pt(0.45), r[2], 0.35], [pt(0.54), r[3], 0.7], [pt(0.78), r[4], 1], [pt(0.95), r[5], 1], [[x * s * 0.95, K.foot * 0.5, fz + r[6] * 0.35], r[6], 1], [[x * s * 0.95, 0.002, fz + r[6] * 0.45], r[6] * 1.02, 1]];
    S.tube(rows.map(([c, q, w], i) => [c, q * (i < 2 ? 0.8 : 0.92), q * (i < 2 ? 1.35 : 1), q * (i < 2 ? 1.25 : 1), i >= 6 ? 1 : 0, 1, w]), 6, part, ph + (s > 0 ? 0 : 0.5), [hy, hz, ky, kz]);
  }
  for (const s of [1, -1]) { const [b, t, w] = K.ear, m = [0, 1, 2].map((k) => (b[k] + t[k]) / 2), at = (p, f) => [(p[0] + w[0] * f) * s, p[1] + w[1] * f, p[2] + w[2] * f]; S.tri([at(b, 0), at(m, 1), at(t, 0), at(m, -0.85)], [w[2] > 0.032 || K.height < 0.53 ? s : 0.5 * s, 0.2, 0.7], 3, P.EAR, 1, 0, s > 0 ? 0 : 0.5, np); }
  for (const s of [1, -1]) { const [a, b, c, r] = K.horn; S.tube([[a, r], [b, r * 0.8], [c, r * 0.25]].map(([p, q]) => [[p[0] * s, p[1], p[2]], q, q, q, 1, 1, 0]), 5, P.TRUNK, 0, np); }
  S.tube(K.tail.map((p, i) => [p, K.tr[i], K.tr[i], K.tr[i], i > 2 && K.height > 1 ? 4 : 0, i / 4, 0]), 4, P.TAIL, 0, [K.tail[0][1], K.tail[0][2], 0, 0]);
  // Tether: from the neck down to a peg in the grass.
  const a = [0.0, K.neck[0] - 0.12 * K.height, K.neck[1] + 0.2 * K.height], e = [0.9, 0.012, K.neck[1] + 1.0]; const on = K.rope ? 1 : 0;
  S.tube([0, 0.3, 0.62, 0.9, 1].map((t) => [[a[0] + (e[0] - a[0]) * t * on, on ? Math.max(0.012, a[1] * (1 - t) ** 2.2) : 0.3, a[2] * (on ? 1 : 0) + (e[2] - a[2]) * t * on], 0.007 * on, 0.007 * on, 0.007 * on, 5, (1 - t) ** 2, 0]), 3, P.ROPE, 0, np);
  return S;
}

// ------------------------------------------------------------------ birds. Rings: [z, y, half width, half height, neck weight, paint]
const AIR = {
  hen: { leg: 0.10, spine: [[-0.165, 0.265, 0.004, 0.004, 0], [-0.14, 0.25, 0.032, 0.04, 0], [-0.08, 0.212, 0.066, 0.074, 0], [0, 0.195, 0.080, 0.086, 0], [0.065, 0.212, 0.070, 0.082, 0.05], [0.11, 0.252, 0.044, 0.056, 0.4], [0.132, 0.30, 0.027, 0.032, 0.8], [0.145, 0.335, 0.022, 0.025, 1], [0.158, 0.36, 0.024, 0.026, 1], [0.178, 0.362, 0.019, 0.02, 1], [0.192, 0.356, 0.010, 0.010, 1], [0.215, 0.347, 0.002, 0.002, 1]], tail: [0.075, 0.085, 0.125], wing: [0.24, 0.13, 0.17], comb: 0.013, hip: [0.032, 0.15, 0.0], lw: 0.007, foot: 0.05, eye: [0.02, 0.366, 0.172, 0.0042] },
  duck: { leg: 0.055, spine: [[-0.215, 0.185, 0.006, 0.004, 0], [-0.18, 0.165, 0.036, 0.025, 0], [-0.10, 0.128, 0.076, 0.058, 0], [0, 0.112, 0.092, 0.068, 0], [0.09, 0.122, 0.078, 0.064, 0.03], [0.14, 0.165, 0.042, 0.05, 0.4], [0.152, 0.225, 0.024, 0.027, 0.8], [0.16, 0.265, 0.024, 0.025, 1], [0.175, 0.287, 0.029, 0.028, 1], [0.20, 0.285, 0.024, 0.022, 1], [0.225, 0.274, 0.014, 0.008, 1], [0.27, 0.266, 0.013, 0.003, 1]], tail: [0.05, 0.05, 0.03], wing: [0.36, 0.13, 0.22], comb: 0, hip: [0.04, 0.08, -0.03], lw: 0.008, foot: 0.055, eye: [0.026, 0.292, 0.19, 0.0045] },
  crow: { leg: 0.06, spine: [[-0.115, 0.135, 0.006, 0.006, 0], [-0.09, 0.133, 0.024, 0.022, 0], [-0.05, 0.133, 0.040, 0.038, 0], [0, 0.140, 0.049, 0.048, 0], [0.05, 0.156, 0.045, 0.046, 0.05], [0.085, 0.178, 0.032, 0.036, 0.4], [0.103, 0.198, 0.027, 0.029, 0.8], [0.118, 0.214, 0.027, 0.028, 1], [0.135, 0.220, 0.024, 0.024, 1], [0.152, 0.217, 0.012, 0.013, 1], [0.175, 0.211, 0.008, 0.009, 1], [0.205, 0.204, 0.001, 0.001, 1]], tail: [0.045, -0.01, 0.15], wing: [0.42, 0.15, 0.27], comb: 0, hip: [0.02, 0.10, 0.0], lw: 0.0045, foot: 0.045, eye: [0.021, 0.224, 0.138, 0.0042] },
  egret: { leg: 0.27, spine: [[-0.19, 0.335, 0.005, 0.005, 0], [-0.15, 0.345, 0.026, 0.026, 0], [-0.08, 0.365, 0.045, 0.048, 0], [0, 0.39, 0.052, 0.056, 0], [0.07, 0.425, 0.040, 0.048, 0.06], [0.115, 0.475, 0.020, 0.028, 0.3], [0.115, 0.555, 0.013, 0.015, 0.6], [0.098, 0.64, 0.012, 0.013, 0.85], [0.112, 0.70, 0.016, 0.017, 1], [0.14, 0.712, 0.015, 0.015, 1], [0.165, 0.704, 0.007, 0.007, 1], [0.255, 0.685, 0.001, 0.001, 1]], tail: [0.035, -0.02, 0.07], wing: [0.52, 0.19, 0.28], comb: 0, hip: [0.022, 0.35, -0.02], lw: 0.005, foot: 0.06, eye: [0.012, 0.712, 0.142, 0.0036] },
  kite: { leg: 0.04, spine: [[-0.21, 0.10, 0.006, 0.006, 0], [-0.17, 0.10, 0.032, 0.028, 0], [-0.08, 0.10, 0.055, 0.05, 0], [0, 0.10, 0.066, 0.06, 0], [0.09, 0.104, 0.058, 0.055, 0], [0.15, 0.11, 0.043, 0.044, 0.2], [0.18, 0.116, 0.038, 0.038, 0.5], [0.21, 0.12, 0.035, 0.034, 1], [0.235, 0.12, 0.028, 0.027, 1], [0.255, 0.115, 0.014, 0.016, 1], [0.27, 0.106, 0.008, 0.010, 1], [0.282, 0.092, 0.001, 0.001, 1]], tail: [0.10, -0.004, 0.27], wing: [0.72, 0.24, 0.34], comb: 0, hip: [0.02, 0.07, -0.04], lw: 0.006, foot: 0.03, eye: [0.028, 0.126, 0.225, 0.005] },
};
AIR.rooster = { ...AIR.hen, spine: AIR.hen.spine.map(([z, y, a, b, w]) => [z * 1.08, y * 1.08 + 0.045 + w * 0.045, a * 1.02, b * 1.04, w]), leg: 0.14, tail: [0.085, 0.215, 0.17], comb: 0.034, hip: [0.034, 0.19, 0.0], eye: [0.02, 0.485, 0.184, 0.0044], foot: 0.06 };

function buildBird(K) {
  const S = new Shape(), S0 = K.spine, mid = S0[3], np = [S0[4][1], S0[4][0], 0, 0];
  S.tube(S0.map(([z, y, a, b, w], i) => [[0, y, z], a, b, b, i >= 10 ? 1 : i >= 8 ? 6 : 0, w, i / 11]), 7, P.TRUNK, 0, np);
  const h = S0[8]; // comb and wattle
  S.tri([[0, h[1] + h[3] * 0.5, h[0] - 0.012], [0, h[1] + h[3] + K.comb * 0.8, h[0] - 0.030], [0, h[1] + h[3] + K.comb, h[0] - 0.002], [0, h[1] + h[3] * 0.4, h[0] + 0.034]], [1, 0, 0], 2, P.TRUNK, 1, 1, 0, np);
  const [tw, tu, tl] = K.tail, t0 = S0[1], z1 = t0[0] + 0.055; // tail fan, in three feathers so a rooster's can arch and a kite's can fork
  for (const f of [-1, 0, 1]) { const tip = K === AIR.kite ? (f ? 1 : 0.72) : f ? 0.92 : 1, p = [[f * tw * 0.2 - tw * 0.3, t0[1] + 0.012, z1], [f * tw * 0.6 - tw * 0.42, t0[1] + tu * 0.8, z1 - tl * 0.62], [f * tw * 0.8 - tw * 0.3, t0[1] + tu * (tu > 0.1 ? 0.82 : 1), z1 - tl * tip], [f * tw * 0.8 + tw * 0.3, t0[1] + tu * (tu > 0.1 ? 0.8 : 1), z1 - tl * tip], [f * tw * 0.6 + tw * 0.42, t0[1] + tu * 0.8, z1 - tl * 0.62], [f * tw * 0.2 + tw * 0.3, t0[1] + 0.012, z1]]; S.tri(p, [0, 1, 0.4], 3, P.FAN, [0, 0.6, 1, 1, 0.6, 0], 0, 0, [t0[1], z1, 0, 0]); }
  const [span, chord, fold] = K.wing, U = 4, V = 3; // wings: resting along the flank, or spread; the shader mixes the two
  for (const s of [1, -1]) {
    const base = S.n; for (let i = 0; i <= U; i++) for (let j = 0; j < V; j++) { const u = i / U, v = j / (V - 1), y = mid[1] + mid[3] * (0.55 - v * 0.95) + (tu > 0.1 ? 0 : 0.01), z = mid[0] + 0.07 * (mid[2] / 0.08) - u * fold - v * 0.01, bx = mid[2] * (1.09 - 0.55 * u * u) * Math.sqrt(Math.max(0.2, 1 - (0.55 - v * 0.95) ** 2 * 0.5)); const cw = chord * (1 - 0.62 * u * u), lead = 0.05 + 0.10 * sin(u * PI * 0.8) * (chord / 0.15) - u * u * 0.08; S.v([s * bx, y - u * u * 0.006, z], [s, 0.35 - v * 0.6, 0], 7, P.WING, u, v, s, [s * (mid[2] * 0.55 + u * span), mid[1] + mid[3] * 0.55, mid[0] + lead - v * cw - (v === 1 && i ? 0.012 * (i % 2) : 0), 0]); }
    for (let i = 0; i < U; i++) for (let j = 0; j < V - 1; j++) { const a = base + i * V + j, b = a + 1, c = a + V, d = c + 1; if (s > 0) S.idx.push(a, c, b, b, c, d); else S.idx.push(a, b, c, b, d, c); }
  }
  for (const s of [1, -1]) { const [x, y, z] = K.hip, w = K.lw; S.tube([[[x * s, y, z], w * 2.6], [[x * s, K.leg * 0.95 + (y - K.leg) * 0.35, z - 0.004], w * 1.1], [[x * s, 0.006, z + 0.004], w * 0.9]].map(([c, q], i) => [c, q, q, q, i ? 1 : 0, 1, 0]), 3, P.LEG, s > 0 ? 0 : 0.5, [y, z, 0, 0]); S.tri([[x * s, 0.008, z - K.foot * 0.35], [x * s - K.foot * 0.42, 0.004, z + K.foot * 0.62], [x * s, 0.004, z + K.foot * 0.8], [x * s + K.foot * 0.42, 0.004, z + K.foot * 0.62]], [0, 1, 0], 1, P.LEG, 1, 0, s > 0 ? 0 : 0.5, [y, z, 0, 0]); }
  return S;
}

function pack(list, build) {
  const shapes = list.map(build), n = shapes[0].n, data = new Float32Array(n * 4 * 4 * list.length);
  shapes.forEach((s, k) => { if (s.n !== n) throw new Error('beast layouts differ'); for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) for (let e = 0; e < 4; e++) data[((k * 4 + c) * n + i) * 4 + e] = s.a[i * 16 + c * 4 + e]; });
  const t = new THREE.DataTexture(data, n, 4 * list.length, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setIndex(shapes[0].idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  return { texture: t, geometry: g, tris: shapes[0].idx.length / 3 };
}

const HEAD = /* glsl */`
uniform highp sampler2D tShape; uniform float uT;
attribute vec4 aAnim, aMore, aCoat;
vec4 sh(int c){ return texelFetch(tShape,ivec2(gl_VertexID,int(aMore.x+.5)*4+c),0); }
void turn(inout vec3 p, inout vec3 n, float y, float z, float a){ float c=cos(a),s=sin(a); vec2 q=vec2(p.y-y,p.z-z); p.y=y+q.x*c+q.y*s; p.z=z+q.y*c-q.x*s; vec2 m=n.yz; n.y=m.x*c+m.y*s; n.z=m.y*c-m.x*s; }
`;
// aAnim: stride phase, stride size, head down, lying. aMore: kind, tether, tail swing, seed. aCoat: colour, markings.
const BEAST_VERT = /* glsl */`
void creature(out vec3 p, out vec3 n, out vec4 paint, out vec3 rest){
  vec4 a=sh(0),b=sh(1),c=sh(2),d=sh(3); p=a.xyz; n=b.xyz; rest=p; paint=vec4(a.w,c.y,c.z,b.w); int part=int(c.x+.5);
  float ph=aAnim.x*6.28318, am=aAnim.y, lie=aAnim.w; float drop=0.;
  if(part==${P.FRONT}||part==${P.REAR}){ float f=part==${P.FRONT}?1.:-1.; float w=ph+c.w*6.28318; float sw=sin(w)*am, lift=max(0.,cos(w))*am;
    float knee=(f>0.?-1.25:-.85)*lift; float hip=sw+(f<0.?.35*lift:.25*lift);
    hip=mix(hip,f>0.?.92:1.20,lie); knee=mix(knee,f>0.?-2.30:.10,lie); p.x*=1.+lie*(f<0.?.42:.18)*smoothstep(.0,.6,1.-(p.y-d.z)/(d.x-d.z)*.6);
    turn(p,n,d.z,d.w,knee*c.z); turn(p,n,d.x,d.y,hip); }
  else if(part==${P.TAIL}){ float s=sin(uT*1.7+aMore.w*20.)*.6+sin(uT*4.1+aMore.w*7.)*.4; p.x+=s*aMore.z*c.y*c.y*.28; if(aMore.x<1.5){ p.z+=lie*c.y*.05; p.y+=lie*c.y*c.y*.34; p.x+=lie*c.y*c.y*.22; } }
  else { if(part==${P.EAR}) p.y+=sin(uT*5.+aMore.w*31.+c.w*9.)*.012*step(.92,sin(uT*.7+aMore.w*17.+c.w*5.)); if(part==${P.ROPE}&&aMore.y<.5) p=vec3(0.);
    float g=aAnim.z+.03*sin(uT*1.3+aMore.w*11.); vec3 r=p; if(part!=${P.ROPE}||c.y>.0) turn(p,n,d.x,d.y,-g*c.y); }
  p.y+=abs(sin(ph))*am*.03;
  if(lie>0.&&part!=${P.ROPE}){ p.y-=lie*BELLY; p.y=max(p.y,.01); }
}`;
// A folded wing shows the underside of its sheet, hence the turned normal.
// aAnim: stride phase, wing fold (1 = folded), head down, flap phase. aMore: kind, flap size, tail, seed.
const BIRD_VERT = /* glsl */`
void creature(out vec3 p, out vec3 n, out vec4 paint, out vec3 rest){
  vec4 a=sh(0),b=sh(1),c=sh(2),d=sh(3); p=a.xyz; n=b.xyz; rest=p; paint=vec4(a.w,c.y,c.z,b.w); int part=int(c.x+.5); float fo=aAnim.y, ph=aAnim.x*6.28318;
  if(part==${P.WING}){ float u=c.y, s=c.w; vec3 o=d.xyz; float fl=aAnim.w*6.28318, amp=aMore.y; float ang=(sin(fl)*amp+.10)-.55*amp*u*cos(fl); float x0=o.x-s*u*0.; float L=abs(o.x); o.y+=sin(ang)*L; o.x=s*cos(ang)*L; vec3 m=normalize(vec3(-s*sin(ang),cos(ang),.12)); p=mix(o,p,fo); n=mix(m,-n,fo); }
  else if(part==${P.LEG}){ turn(p,n,d.x,d.y,sin(ph+c.w*6.28318)*.55*aMore.z*fo); p=mix(vec3(p.x*.6,d.x,d.y-(d.x-p.y)*.9),p,fo); }
  else if(part==${P.FAN}){ p.x*=1.+(1.-fo)*.9*c.y; if(fo<.99) p.y=mix(d.x+.01,p.y,fo); }
  else { float g=aAnim.z; turn(p,n,d.x,d.y,-g*c.y); if(fo<.5&&int(aMore.x+.5)==4) { p.z-=c.y*.10; p.y=mix(p.y,d.x+.05,c.y*.75*(1.-fo)); } }
}`;
const FRAG_HEAD = /* glsl */`
varying vec3 vR; varying vec4 vPaint; varying vec4 vCoat; flat varying vec3 vKind; float bRough=.85;
float bh(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float bn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(bh(i),bh(i+vec3(1,0,0)),f.x),mix(bh(i+vec3(0,1,0)),bh(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh(i+vec3(0,0,1)),bh(i+vec3(1,0,1)),f.x),mix(bh(i+vec3(0,1,1)),bh(i+vec3(1,1,1)),f.x),f.y),f.z); }
uniform vec4 uEye[6]; uniform vec4 uNose[6];`;
const BEAST_FRAG = /* glsl */`{
  int k=int(vKind.x+.5), pt=int(vKind.z+.5); vec3 c=vCoat.rgb, R=vR; float sd=vKind.y; float cow=k<2?1.:0.; float s=cow>.5?1.:2.1;
  float hair=bn(R*vec3(70.,40.,22.)*s); float m=bn(R*3.4*s+sd*37.)*.65+bn(R*8.*s+sd*11.)*.35; float mk=vCoat.w;
  vec3 col=c; if(mk>.55) col=mix(col,vec3(.62,.58,.50),smoothstep(.50,.53,m+(mk-.75)*.35)); else if(mk>.3) col=mix(col,c*.35,smoothstep(.45,.75,m));
  float belly=smoothstep(.75,.45,R.y*(cow>.5?1.:2.2)); col=mix(col,col*1.25+vec3(.05,.045,.035),belly*.35*step(vKind.z,.5));
  if(cow>.5) col=mix(col,col*.55,smoothstep(.45,.15,R.y)*.5); col*=.80+.40*hair;
  if(pt==1) { col=vec3(.045,.036,.03)*(.7+.8*hair); bRough=.55; } else if(pt==3) col=gl_FrontFacing?mix(col*.75,vec3(.30,.18,.15),.3):col*.9; else if(pt==4) col=vec3(.035,.028,.022)*(.6+hair); else if(pt==5) { col=vec3(.30,.22,.11)*(.5+.5*sin(R.y*500.+R.z*400.)); }
  vec4 e=uEye[k], no=uNose[k]; vec3 ax=vec3(abs(R.x),R.yz); if(pt==0||pt==2){ float d=length(ax-e.xyz); col=mix(col,col*.35,smoothstep(e.w*2.1,e.w*1.1,d)); float ey=smoothstep(e.w*1.05,e.w*.9,d); col=mix(col,vec3(.012,.008,.006),ey); col+=ey*vec3(.5)*smoothstep(e.w*.35,e.w*.2,length(ax-e.xyz-vec3(.3,.45,.2)*e.w)); bRough=mix(bRough,.15,ey); float nd=length((R-no.xyz)*vec3(.75,1.,1.)); col=mix(col,cow>.5?mix(vec3(.05,.04,.04),vec3(.30,.17,.14),step(.6,sd)):vec3(.02),smoothstep(no.w,no.w*.6,nd)); }
  diffuseColor.rgb=col; }`;
const BIRD_FRAG = /* glsl */`{
  int k=int(vKind.x+.5), pt=int(vKind.z+.5); vec3 c=vCoat.rgb, R=vR; float sd=vKind.y; float f=bn(R*vec3(130.,130.,60.)); float bar=.5+.5*sin(R.z*260.+R.y*140.); vec3 col=c*(.78+.44*f); bRough=.7;
  if(k==0||k==1){ col*=mix(1.,.70+.45*bar,.6*vCoat.w); if(k==1){ col=mix(col,vec3(.40,.17,.03),smoothstep(.45,.8,vPaint.z)); if(pt==3) col=vec3(.010,.030,.024); if(pt==7) col=mix(col,vec3(.02,.03,.03),smoothstep(.5,.9,vPaint.y)); } if(pt==1) col=R.y>.2?vec3(.42,.27,.09):vec3(.40,.27,.08); if(pt==2) col=vec3(.42,.02,.015); if(pt==6) col=mix(col,vec3(.38,.05,.03),.55); }
  else if(k==2){ if(vCoat.w>.5){ if(vPaint.z>.6&&pt!=1) col=vec3(.010,.055,.030); } if(pt==1) col=R.y>.15?vec3(.42,.28,.05):vec3(.45,.17,.03); if(pt==2) discard; }
  else if(k==3){ float g=smoothstep(.40,.56,vPaint.z)*smoothstep(.78,.68,vPaint.z); col=mix(vec3(.012,.012,.016),vec3(.10,.095,.09),pt==0?g:0.)*(.8+.4*f); bRough=.42; if(pt==1) col=vec3(.012); if(pt==2) discard; }
  else if(k==4){ col=vec3(.60,.60,.57)*(.9+.15*f); if(pt==1) col=R.y>.5?vec3(.50,.30,.04):vec3(.03,.03,.025); if(pt==2) discard; }
  else { col=vec3(.115,.062,.030)*(.6+.8*f); if(pt==7){ col=mix(col,vec3(.030,.020,.014),smoothstep(.55,.95,vPaint.y)); col=mix(col,vec3(.17,.10,.05),smoothstep(.2,.0,abs(vPaint.y-.5))*(1.-vPaint.z)*.6); } if(pt==1) col=R.z>.1?vec3(.05,.05,.05):vec3(.4,.28,.05); if(pt==2) discard; }
  if(pt==0||pt==6){ vec4 e=uEye[k]; float d=length(vec3(abs(R.x),R.yz)-e.xyz); col=mix(col,vec3(.008),smoothstep(e.w*1.2,e.w,d)); }
  if(pt==7) col*=.86+.28*smoothstep(.2,.8,abs(fract(vPaint.y*9.)-.5)*2.);
  diffuseColor.rgb=col; }`;

export function createBeasts(ctx) {
  const quads = ['cow', 'calf', 'goat', 'dog'].map((k) => KIND[k]), birds = ['hen', 'rooster', 'duck', 'crow', 'egret', 'kite'].map((k) => AIR[k]);
  const make = (name, list, build, max, vert, frag, depth) => {
    const { texture, geometry, tris } = pack(list, build), v4 = (a) => { const o = a.map((q) => new THREE.Vector4(...q)); while (o.length < 6) o.push(new THREE.Vector4()); return o; };
    const U = { tShape: { value: texture }, uT: ctx.atm.uniforms.uTime, uEye: { value: v4(list.map((k) => k.eye)) }, uNose: { value: v4(list.map((k) => k.nose || [0, 0, 0, 0])) } };
    const code = `${HEAD}${vert.replace('BELLY', '(aMore.x<1.5?.50:aMore.x<2.5?.25:.30)')}`;
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }); mat.name = name;
    mat.onBeforeCompile = (s) => {
      ctx.atm.patch(s); Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${code}\nvarying vec3 vR; varying vec4 vPaint; varying vec4 vCoat; flat varying vec3 vKind;`).replace('#include <beginnormal_vertex>', 'vec3 cP,objectNormal; creature(cP,objectNormal,vPaint,vR); vCoat=aCoat; vKind=vec3(aMore.x,aMore.w,vPaint.x);').replace('#include <begin_vertex>', 'vec3 transformed=cP;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_HEAD}`).replace('#include <map_fragment>', frag).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=bRough;');
    };
    mat.customProgramCacheKey = () => name;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', geometry.attributes.position); g.setAttribute('normal', geometry.attributes.position); /* without one the material turns itself flat */ g.setIndex(geometry.index); g.boundingSphere = geometry.boundingSphere; g.instanceCount = Infinity;
    const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }, A = [at('aAnim'), at('aMore'), at('aCoat')];
    const m = new THREE.InstancedMesh(g, mat, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; m.count = 0; m.visible = false; m.name = name;
    if (depth) {
      const d = new THREE.MeshDepthMaterial(); d.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${code}`).replace('#include <begin_vertex>', 'vec3 transformed,cN,cR; vec4 cQ; creature(transformed,cN,cQ,cR); transformed-=cN*.01;'); }; d.customProgramCacheKey = () => `${name}Depth`;
      m.customDepthMaterial = d; m.castShadow = true;
      m.onBeforeShadow = (r, o, cam, sc) => { if (sc === ctx.atm.sun.shadow.getCamera(1)) { o.userData.hold = o.count; o.count = 0; } }; m.onAfterShadow = (r, o, cam, sc) => { if (sc === ctx.atm.sun.shadow.getCamera(1)) o.count = o.userData.hold; };
    }
    let n = 0; const M = m.instanceMatrix.array, [AN, MO, CO] = A.map((a) => a.array);
    return {
      mesh: m, tris, begin() { n = 0; },
      /** heading, pitch and bank in radians. */
      add(x, y, z, s, rot, pitch, bank, a0, a1, a2, a3, kind, m1, m2, seed, coat) {
        if (n >= max) return; const o = n * 16, q = n * 4, cy = cos(rot), sy = sin(rot), cp = cos(pitch), sp = sin(pitch), cb = cos(bank), sb = sin(bank);
        M[o] = (cy * cb + sy * sp * sb) * s; M[o + 1] = cp * sb * s; M[o + 2] = (-sy * cb + cy * sp * sb) * s; M[o + 3] = 0; M[o + 4] = (-cy * sb + sy * sp * cb) * s; M[o + 5] = cp * cb * s; M[o + 6] = (sy * sb + cy * sp * cb) * s; M[o + 7] = 0; M[o + 8] = sy * cp * s; M[o + 9] = -sp * s; M[o + 10] = cy * cp * s; M[o + 11] = 0; M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1;
        AN[q] = a0; AN[q + 1] = a1; AN[q + 2] = a2; AN[q + 3] = a3; MO[q] = kind; MO[q + 1] = m1; MO[q + 2] = m2; MO[q + 3] = seed; CO[q] = coat[0]; CO[q + 1] = coat[1]; CO[q + 2] = coat[2]; CO[q + 3] = coat[3]; n++;
      },
      end() { m.count = n; m.visible = n > 0; if (!n) return; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; for (const a of A) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } },
      get count() { return n; },
    };
  };
  const low = ctx.q.mobile, beasts = make('beasts', quads, buildBeast, low ? 18 : 34, BEAST_VERT, BEAST_FRAG, true), flock = make('birds', birds, buildBird, low ? 60 : 130, BIRD_VERT, BIRD_FRAG, false);
  return { beasts, flock };
}
