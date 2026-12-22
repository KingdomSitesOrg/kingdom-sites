// Bodies and clothes. Limbs, trunk and garments are smooth fields blended into
// one another; meshes are made by shooting rays from the bones out to the
// surface, so edge loops sit where joints bend and shoulders flow into the
// trunk without a seam. The head is one field shared with the shader baker, so
// the face normal map and the mesh always agree.

import * as THREE from 'three';
import { REST, ARM, B } from './people-rig.js';

export const PART = { HEAD: 0, TORSO: 1, ARM: 2, HAND: 3, LEG: 4, FOOT: 5, SOLE: 6, SKIRT: 7, VEIL: 8, NECK: 9, BASKET: 10, GOODS: 11, SACK: 12, BAG: 13, SCARF: 14, WRAP: 15, STOOL: 16, POT: 17, TOOL: 18, CAP: 19, BUN: 20, COLLAR: 21, PALLU: 22 };
/** Optional parts: shown when bit (id) of the person's mask is set. 0 = always there. */
export const OPT = { LOAD: 1, SACK: 2, BAG: 3, WRAP: 4, SCARF: 5, STOOL: 6, POT: 7, TOOL: 8, CAP: 9, BUN: 10, VEIL: 11, COLLAR: 12, PALLU: 13 };

const PI = Math.PI, TAU = PI * 2, RAD = PI / 180;
const { sin, cos, abs, min, max, hypot } = Math;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const gauss = (x, w) => Math.exp(-(x * x) / (w * w));

// ------------------------------------------------------------------ fields
/** Capsule with two radii. */
function cone(ax, ay, az, bx, by, bz, r0, r1) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => { const px = x - ax, py = y - ay, pz = z - az, t = clamp01((px * dx + py * dy + pz * dz) / l2); return hypot(px - dx * t, py - dy * t, pz - dz * t) - mix(r0, r1, t); };
}

/**
 * A trunk or skirt described by cross-sections: rows of
 * [y, half width, front depth, back depth, squareness (2 = ellipse)].
 */
function loft(rows, extra) {
  const R = [...rows].sort((a, b) => a[0] - b[0]), n = R.length;
  // Monotone cubic through each column, so sections flow without bulging.
  const slope = R.map((r, i) => r.map((v, c) => {
    if (!c || i === 0 || i === n - 1) return 0;
    const a = (v - R[i - 1][c]) / (r[0] - R[i - 1][0]), b = (R[i + 1][c] - v) / (R[i + 1][0] - r[0]);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }));
  const at = (y, c) => {
    if (y <= R[0][0]) return R[0][c]; if (y >= R[n - 1][0]) return R[n - 1][c];
    let i = 0; while (y > R[i + 1][0]) i++;
    const h = R[i + 1][0] - R[i][0], t = (y - R[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return R[i][c] * (2 * t3 - 3 * t2 + 1) + slope[i][c] * h * (t3 - 2 * t2 + t) + R[i + 1][c] * (3 * t2 - 2 * t3) + slope[i + 1][c] * h * (t3 - t2);
  };
  const radius = (th, y) => {
    const s = abs(sin(th)), c = cos(th), e = at(y, 4), hw = at(y, 1), hz = c >= 0 ? at(y, 2) : at(y, 3);
    const r = Math.pow(Math.pow(s / hw, e) + Math.pow(abs(c) / hz, e), -1 / e);
    return extra ? r + extra(th, y) : r;
  };
  const f = (x, y, z) => { const rho = hypot(x, z), d = rho - radius(Math.atan2(x, z), y); return max(d * 0.86, y - R[n - 1][0], R[0][0] - 0.03 - y); }; // runs a little past the hem
  f.radius = radius; f.top = R[n - 1][0]; f.bottom = R[0][0];
  return f;
}

/** Distance along a ray to the surface of a field, starting inside it. */
function shoot(f, o, d, cap) {
  let t = 0, a = f(o[0], o[1], o[2]);
  if (a >= 0) return 0.001;
  for (let i = 0; i < 60; i++) {
    const n = t + 0.012, b = f(o[0] + d[0] * n, o[1] + d[1] * n, o[2] + d[2] * n);
    if (b >= 0) { // refine
      let lo = t, hi = n, fl = a, fh = b;
      for (let k = 0; k < 6; k++) { const m = mix(lo, hi, min(0.9, max(0.1, -fl / (fh - fl)))), v = f(o[0] + d[0] * m, o[1] + d[1] * m, o[2] + d[2] * m); if (v < 0) { lo = m; fl = v; } else { hi = m; fh = v; } }
      return min((lo + hi) / 2, cap);
    }
    t = n; a = b;
    if (t > cap) return cap;
  }
  return cap;
}

// ------------------------------------------------------------------ the head
export const HEAD_C = [0, 1.59, 0];
/** Modelling steps, each blended with softness k: ell = ellipsoid, cap = capsule, cut = the same but carved out. Coordinates from HEAD_C; mirrored in x. */
const HEAD = [
  ['ell', [0, 0.028, -0.014], [0.0725, 0.0815, 0.0885], 0], ['ell', [0, 0.034, 0.022], [0.0600, 0.0570, 0.0640], 0.03],
  ['ell', [0, -0.026, 0.024], [0.0590, 0.0620, 0.0600], 0.03], ['cap', [0.0475, -0.046, 0.000], [0.013, -0.092, 0.058], 0.0165, 0.0155, 0.034],
  ['ell', [0, -0.0955, 0.0665], [0.0170, 0.0150, 0.0165], 0.02], ['ell', [0.0435, -0.018, 0.050], [0.0205, 0.0175, 0.0190], 0.03],
  ['cap', [0.011, 0.0225, 0.0820], [0.044, 0.0205, 0.0650], 0.0090, 0.0080, 0.014],
  ['cut', [0.0315, 0.0035, 0.0960], [0.0185, 0.0120, 0.0160], 0.014],
  ['cap', [0, 0.0150, 0.0820], [0, -0.0285, 0.1010], 0.0072, 0.0098, 0.014], ['ell', [0, -0.0325, 0.1040], [0.0112, 0.0098, 0.0108], 0.008],
  ['ell', [0.0122, -0.0370, 0.0925], [0.0082, 0.0078, 0.0098], 0.008],
  ['ell', [0.0312, 0.0022, 0.0705], [0.0122, 0.0118, 0.0122], 0.002],
  ['cap', [0.0190, 0.0085, 0.0790], [0.0430, 0.0065, 0.0720], 0.0040, 0.0036, 0.006], ['cap', [0.0205, -0.0065, 0.0770], [0.0400, -0.0060, 0.0720], 0.0030, 0.0030, 0.006],
  ['ell', [0, -0.0640, 0.0690], [0.0290, 0.0200, 0.0200], 0.02],
  ['cap', [0.0040, -0.0585, 0.0885], [0.0190, -0.0622, 0.0810], 0.0044, 0.0024, 0.005], ['cap', [0, -0.0700, 0.0865], [0.0160, -0.0665, 0.0805], 0.0056, 0.0030, 0.005],
  ['cutcap', [0, -0.0640, 0.0945], [0.0225, -0.0650, 0.0830], 0.0016, 0.0012, 0.003],
  ['cut', [0.0068, -0.0425, 0.0980], [0.0038, 0.0030, 0.0046], 0.003],
  ['ell', [0.0755, -0.0030, -0.0100], [0.0085, 0.0310, 0.0180], 0.006], ['cut', [0.0840, -0.0010, -0.0040], [0.0060, 0.0170, 0.0090], 0.006],
];
function headField(x, y, z) {
  x = abs(x); y -= HEAD_C[1];
  let d = 1e3;
  for (let i = 0; i < HEAD.length; i++) {
    const [t, a, b, c, e, g] = HEAD[i];
    let v, k;
    if (t === 'ell' || t === 'cut') { const px = (x - a[0]) / b[0], py = (y - a[1]) / b[1], pz = (z - a[2]) / b[2], l = hypot(px, py, pz), m = hypot(px / b[0], py / b[1], pz / b[2]); v = (l * (l - 1)) / max(m, 1e-6); k = c; } else { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], q = clamp01(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)); v = hypot(x - a[0] - dx * q, y - a[1] - dy * q, z - a[2] - dz * q) - mix(c, e, q); k = g; }
    if (!i) d = v; else if (t[0] === 'c' && t[1] === 'u') { v = -v; const h = max(k - abs(d - v), 0) / k; d = max(d, v) + h * h * k * 0.25; } else d = smin(d, v, k);
  }
  return d;
}
const fl = (v) => (Number.isInteger(v) ? `${v}.` : String(v));
const v3 = (a) => `vec3(${a.map(fl).join(',')})`;
/** The same head as GLSL: float headField(vec3 p), p measured from HEAD_C. */
export const HEAD_GLSL = `
float hSmin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float hSmax(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return max(a,b)+h*h*k*.25; }
float hEll(vec3 p,vec3 r){ vec3 q=p/r; float l=length(q); return l*(l-1.)/max(length(q/r),1e-6); }
float hCap(vec3 p,vec3 a,vec3 b,float r0,float r1){ vec3 d=b-a; float t=clamp(dot(p-a,d)/dot(d,d),0.,1.); return length(p-a-d*t)-mix(r0,r1,t); }
float headField(vec3 p){ p.x=abs(p.x); float d;
${HEAD.map(([t, a, b, c, e, g], i) => { const shape = t === 'ell' || t === 'cut' ? `hEll(p-${v3(a)},${v3(b)})` : `hCap(p,${v3(a)},${v3(b)},${fl(c)},${fl(e)})`, k = fl(t === 'ell' || t === 'cut' ? c : g); return !i ? `d=${shape};` : t.startsWith('cut') ? `d=hSmax(d,-${shape},${k});` : `d=hSmin(d,${shape},${k});`; }).join('\n')}
return d; }`;

/** Height of the hairline (from HEAD_C) around the head, 0 = front. Must match hairLine() in people-look.js. */
export function hairLine(th) {
  const a = abs(th) / RAD;
  const K = [[0, 0.058], [28, 0.056], [46, 0.047], [60, 0.036], [72, 0.012], [82, -0.016], [90, -0.006], [104, 0.016], [118, -0.012], [140, -0.046], [180, -0.062]];
  for (let i = 1; i < K.length; i++) if (a <= K[i][0]) return mix(K[i - 1][1], K[i][1], ss(K[i - 1][0], K[i][0], a));
  return K[K.length - 1][1];
}

// ------------------------------------------------------------------ mesh collector
class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.bone = []; this.wt = []; this.info = []; this.idx = []; this.count = 0; }
  vert(p, n, u, v, part, opt, along, w) {
    this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(u, v); this.info.push(part, opt, 1, along);
    // Four strongest bones.
    const e = Object.entries(w).filter((q) => q[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4);
    let sum = 0; for (const q of e) sum += q[1];
    for (let i = 0; i < 4; i++) { this.bone.push(e[i] ? B[e[i][0]] : 0); this.wt.push(e[i] ? e[i][1] / sum : 0); }
    return this.count++;
  }
  /**
   * A sheet of points S(t, a) → [x, y, z]. ts = rows, as = columns; wrap closes
   * it into a tube (as then lists one full turn, without repeating the start).
   * Normals come from the surface itself, not the mesh, so few triangles still shade smoothly.
   */
  sheet({ ts, as, S, part, opt = 0, wrap = true, uv, along, w, et = 0.004, ea = 0.03, normal }) {
    if (wrap) as = [...as, as[0] + TAU]; // repeat the seam column so patterns run on cleanly
    const base = this.count, nr = ts.length, nc = as.length;
    for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
      const t = ts[i], a = as[j], p = S(t, a);
      let n;
      if (normal) n = normal(t, a, p);
      else {
        const a0 = S(t, a - ea), a1 = S(t, a + ea), t0 = S(max(ts[0] < ts[nr - 1] ? ts[0] : ts[nr - 1], t - et), a), t1 = S(min(ts[0] < ts[nr - 1] ? ts[nr - 1] : ts[0], t + et), a);
        const ux = a1[0] - a0[0], uy = a1[1] - a0[1], uz = a1[2] - a0[2], vx = t1[0] - t0[0], vy = t1[1] - t0[1], vz = t1[2] - t0[2];
        n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      }
      const l = hypot(n[0], n[1], n[2]);
      n = l < 1e-12 ? [0, 0, 0] : [n[0] / l, n[1] / l, n[2] / l];
      const q = uv ? uv(t, a, p) : [a * 0.15, p[1]];
      this.vert(p, n, q[0], q[1], part, opt, along ? along(t, a, p) : 0, w(p, t, a));
    }
    if (!normal) this.outward(base, nr, nc, wrap);
    for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) {
      const a = base + i * nc + j, b = a + 1, c = a + nc, d = b + nc;
      this.face(a, b, d); this.face(a, d, c);
    }
    return this;
  }
  /** Turns the normals of a fresh sheet away from its own middle, and gives closed tips one that points along the tube. */
  outward(base, nr, nc, wrap) {
    const P = this.p, N = this.n, mid = [];
    let sum = 0;
    for (let i = 0; i < nr; i++) {
      const c = [0, 0, 0], m = wrap ? nc - 1 : nc;
      for (let j = 0; j < m; j++) for (let k = 0; k < 3; k++) c[k] += P[(base + i * nc + j) * 3 + k] / m;
      if (!wrap) { c[0] = 0; c[2] = 0; }
      mid.push(c);
      for (let j = 0; j < m; j++) { const o = (base + i * nc + j) * 3; for (let k = 0; k < 3; k++) sum += N[o + k] * (P[o + k] - c[k]); }
    }
    for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
      const o = (base + i * nc + j) * 3;
      if (sum < 0) for (let k = 0; k < 3; k++) N[o + k] = -N[o + k];
      if (N[o] || N[o + 1] || N[o + 2]) continue;
      const c = mid[i ? i - 1 : 1], d = [0, 1, 2].map((k) => mid[i][k] - c[k]), l = hypot(...d) || 1;
      for (let k = 0; k < 3; k++) N[o + k] = d[k] / l;
    }
  }
  /** Adds a triangle, skipping empty ones and turning it to match its normals. */
  face(a, b, c) {
    const P = this.p, N = this.n, ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-14) return;
    const k = nx * (N[a * 3] + N[b * 3] + N[c * 3]) + ny * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + nz * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]);
    if (k >= 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
  }
  box(cx, cy, cz, sx, sy, sz, part, opt, w, tilt = 0) {
    const ct = cos(tilt), st = sin(tilt);
    for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
      const n = [0, 0, 0]; n[ax] = s;
      const u = (ax + 1) % 3, v = (ax + 2) % 3, H = [sx / 2, sy / 2, sz / 2], id = [];
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const q = [0, 0, 0]; q[ax] = H[ax] * s; q[u] = H[u] * a; q[v] = H[v] * b;
        const y = q[1] * ct - q[2] * st, z = q[1] * st + q[2] * ct, ny = n[1] * ct - n[2] * st, nz = n[1] * st + n[2] * ct;
        id.push(this.vert([cx + q[0], cy + y, cz + z], [n[0], ny, nz], q[u] + cx, q[v] + cy, part, opt, 0, w));
      }
      this.face(id[0], id[1], id[2]); this.face(id[0], id[2], id[3]);
    }
    return this;
  }
  /** Darkens each vertex by how much of the body is close in front of it. */
  occlude(field) {
    for (let i = 0; i < this.count; i++) {
      const o = i * 3, part = this.info[i * 4];
      let occ = 0, k = 0.5;
      for (const h of [0.025, 0.06, 0.12, 0.2]) { const d = field(this.p[o] + this.n[o] * h, this.p[o + 1] + this.n[o + 1] * h, this.p[o + 2] + this.n[o + 2] * h); occ += (k * clamp01((h - max(d, -0.02)) / h)); k *= 0.62; }
      let ao = clamp01(1 - occ * 0.78);
      if (part === PART.HEAD) ao = mix(1, ao, 0.35); // the head has its own baked shading
      else if (part === PART.ARM || part === PART.HAND || part === PART.NECK) ao = mix(1, ao, 0.5); // arms swing about: only a hint
      this.info[i * 4 + 2] = max(0.25, ao);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aBone', new THREE.BufferAttribute(new Uint8Array(this.bone), 4)); g.setAttribute('aWeight', new THREE.BufferAttribute(new Uint8Array(this.wt.map((v) => Math.round(v * 255))), 4, true));
    g.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.info, 4)); g.setIndex(this.idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6); g.userData.shared = true;
    return g;
  }
}

const turn = (n, off = 0) => Array.from({ length: n }, (_, i) => ((i + off) / n) * TAU - PI);

// ------------------------------------------------------------------ which bones move what
const LR = (x, w = 0.09) => ss(-w, w, x);
function wTrunk([x, y]) {
  const w = {}, hips = 1 - ss(0.96, 1.08, y), chest = ss(1.08, 1.24, y), neck = ss(1.395, 1.47, y);
  w.hips = hips; w.spine = max(0, 1 - hips - chest); w.chest = chest * (1 - neck); w.neck = neck;
  const arm = ss(0.105, 0.185, abs(x)) * ss(1.22, 1.33, y) * 0.6;
  if (arm) { for (const k in w) w[k] *= 1 - arm; w[x > 0 ? 'uarmL' : 'uarmR'] = arm; }
  const th = ss(1.0, 0.80, y) * 0.8; // shirt tails move with the legs
  if (th) { for (const k in w) w[k] *= 1 - th; w.thighL = th * LR(x); w.thighR = th * (1 - LR(x)); }
  return w;
}
function wArm(k, s) {
  const c = 0.55 * (1 - ss(-0.05, 0.085, s)), f = ss(ARM.upper - 0.045, ARM.upper + 0.045, s), h = ss(ARM.upper + ARM.fore - 0.035, ARM.upper + ARM.fore + 0.02, s);
  return { chest: c, [`uarm${k}`]: (1 - c) * (1 - f), [`farm${k}`]: f * (1 - h), [`hand${k}`]: h };
}
function wLeg(k, y) {
  const h = 0.55 * ss(0.8, 0.93, y), s = 1 - ss(0.43, 0.545, y), f = 1 - ss(0.062, 0.112, y);
  return { hips: h, [`thigh${k}`]: (1 - h) * (1 - s), [`shin${k}`]: s * (1 - f), [`foot${k}`]: f };
}
/** Long garments follow both legs, shared out across the middle so the cloth stretches between them. */
function wSkirt([x, y]) {
  const t = ss(0.985, 0.74, y), s = ss(0.58, 0.34, y) * 0.86, l = LR(x, 0.105);
  return { hips: 1 - t, thighL: t * (1 - s) * l, thighR: t * (1 - s) * (1 - l), shinL: t * s * l, shinR: t * s * (1 - l) };
}

// ------------------------------------------------------------------ trunk shapes: [y, half width, front, back, squareness]
const NECKLINE = [[1.50, 0.046, 0.050, 0.052, 2], [1.462, 0.052, 0.050, 0.057, 2], [1.438, 0.068, 0.054, 0.070, 2], [1.414, 0.104, 0.060, 0.082, 2], [1.390, 0.134, 0.070, 0.094, 2.1]];
const TRUNK = {
  // A shirt hanging from the chest and shoulder blades, loose at the waist.
  shirt: [...NECKLINE, [1.35, 0.150, 0.090, 0.106, 2.3], [1.30, 0.156, 0.104, 0.115, 2.5], [1.25, 0.155, 0.112, 0.117, 2.5], [1.17, 0.149, 0.112, 0.110, 2.4], [1.08, 0.146, 0.112, 0.102, 2.3], [0.99, 0.154, 0.115, 0.110, 2.3], [0.90, 0.168, 0.122, 0.125, 2.3], [0.815, 0.174, 0.127, 0.128, 2.3]],
  tunic: [...NECKLINE, [1.35, 0.150, 0.090, 0.106, 2.3], [1.30, 0.157, 0.105, 0.115, 2.5], [1.25, 0.156, 0.113, 0.117, 2.5], [1.17, 0.151, 0.114, 0.111, 2.4], [1.08, 0.150, 0.116, 0.105, 2.3], [0.99, 0.160, 0.120, 0.115, 2.3], [0.88, 0.178, 0.130, 0.133, 2.3], [0.70, 0.192, 0.140, 0.142, 2.3], [0.50, 0.204, 0.150, 0.154, 2.3]],
  blouse: [...NECKLINE, [1.35, 0.143, 0.088, 0.100, 2.2], [1.31, 0.149, 0.106, 0.105, 2.3], [1.262, 0.148, 0.126, 0.105, 2.3], [1.20, 0.139, 0.119, 0.097, 2.2], [1.10, 0.130, 0.101, 0.091, 2.1], [1.02, 0.144, 0.106, 0.104, 2.1], [0.93, 0.170, 0.116, 0.128, 2.1], [0.86, 0.182, 0.122, 0.136, 2.1]],
  kameez: [...NECKLINE, [1.35, 0.143, 0.088, 0.100, 2.2], [1.31, 0.150, 0.106, 0.105, 2.3], [1.262, 0.149, 0.126, 0.106, 2.3], [1.20, 0.142, 0.120, 0.099, 2.2], [1.10, 0.137, 0.107, 0.096, 2.1], [1.02, 0.150, 0.112, 0.108, 2.1], [0.93, 0.176, 0.124, 0.135, 2.1], [0.75, 0.196, 0.137, 0.149, 2.1], [0.50, 0.214, 0.152, 0.162, 2.1]],
  burqa: [...NECKLINE, [1.35, 0.152, 0.100, 0.112, 2.2], [1.30, 0.164, 0.122, 0.124, 2.3], [1.25, 0.168, 0.136, 0.128, 2.3], [1.10, 0.176, 0.136, 0.126, 2.2], [0.93, 0.190, 0.142, 0.150, 2.1], [0.60, 0.214, 0.166, 0.176, 2.1], [0.30, 0.232, 0.190, 0.200, 2.1], [0.045, 0.250, 0.212, 0.224, 2.1]],
};
const SKIRTS = {
  // Checked lungi: a tube of cloth knotted in front, a thick bunch of pleats down the middle.
  lungi: { rows: [[1.0, 0.130, 0.090, 0.092, 2.2], [0.90, 0.149, 0.104, 0.108, 2.3], [0.83, 0.160, 0.114, 0.117, 2.3], [0.74, 0.176, 0.130, 0.132, 2.3], [0.48, 0.188, 0.146, 0.146, 2.3], [0.19, 0.200, 0.158, 0.160, 2.3]],
    fold: (th, y) => { const k = ss(0.98, 0.35, y); return 0.022 * gauss(th - 0.1, 0.17) * ss(0.88, 0.74, y) + k * (0.010 * cos(th * 5 + 0.7) + 0.008 * cos(th * 8 + 2.1 + y * 2) + 0.005 * cos(th * 13 + 1)); } },
  sari: { rows: [[1.02, 0.146, 0.110, 0.108, 2.1], [0.92, 0.172, 0.122, 0.132, 2.1], [0.78, 0.184, 0.134, 0.146, 2.1], [0.48, 0.190, 0.150, 0.158, 2.1], [0.035, 0.216, 0.188, 0.192, 2.1]],
    fold: (th, y) => { const k = ss(1.0, 0.3, y); return k * (0.010 * cos(th * 6 + 1.2) + 0.007 * cos(th * 9 + 0.4 + y) ) + 0.012 * abs(cos(th * 8)) * gauss(th - 0.18, 0.42) * ss(1.02, 0.7, y); } },
};

/** Everything one kind of figure is made of. */
const KINDS = {
  lungi: { trunk: 'shirt', skirt: 'lungi', legs: 'bare', opts: ['LOAD', 'SACK', 'WRAP', 'SCARF', 'STOOL', 'TOOL', 'COLLAR', 'CAP'] },
  trousers: { trunk: 'shirt', legs: 'cloth', opts: ['BAG', 'STOOL', 'CAP', 'COLLAR', 'LOAD'] },
  panjabi: { trunk: 'tunic', legs: 'baggy', opts: ['CAP', 'SCARF', 'STOOL', 'COLLAR'] },
  sari: { trunk: 'blouse', skirt: 'sari', legs: 'bare', opts: ['BUN', 'VEIL', 'PALLU', 'POT', 'LOAD'] },
  salwar: { trunk: 'kameez', legs: 'baggy', opts: ['BUN', 'VEIL', 'BAG', 'SCARF'] },
  burqa: { trunk: 'burqa', legs: 'bare', opts: ['VEIL', 'BAG'] },
};
export const KIND_NAMES = Object.keys(KINDS);

/** Bends the slit sides of a tunic inwards so front and back read as two panels. */
const slits = (kind) => (th, y) => {
  if (kind !== 'tunic' && kind !== 'kameez' && kind !== 'burqa') return 0;
  const k = ss(0.95, 0.6, y);
  if (kind === 'burqa') return ss(1.1, 0.2, y) * (0.011 * cos(th * 6 + 0.4) + 0.009 * cos(th * 9 + 2 + y));
  return k * (0.007 * cos(th * 6 + 0.8) + 0.005 * cos(th * 10 + y * 3)) - ss(0.86, 0.8, y) * 0.022 * (gauss(abs(th) - PI / 2, 0.1));
};

/** lod 0 = close, 1 = middle distance. */
export function buildKind(kind, lod) {
  const K = KINDS[kind], G = new Geo(), near = lod === 0, female = kind === 'sari' || kind === 'salwar' || kind === 'burqa';
  const trunk = loft(TRUNK[K.trunk], slits(K.trunk)), sk = K.skirt ? SKIRTS[K.skirt] : null, skirt = sk ? loft(sk.rows, sk.fold) : null;
  const slim = female ? 0.9 : 1;
  const arms = [1, -1].map((s) => {
    const p = (k) => [(REST.uarmL[0] + ARM.dir[0] * k) * s, REST.uarmL[1] + ARM.dir[1] * k, REST.uarmL[2]];
    const a = p(-0.012), m = p(0.12), e = p(ARM.upper), q = p(ARM.upper + 0.08), w = p(ARM.upper + ARM.fore);
    const f = [cone(...a, ...m, 0.0485 * slim, 0.0425 * slim), cone(...m, ...e, 0.0425 * slim, 0.0345 * slim), cone(...e, ...q, 0.0345 * slim, 0.0355 * slim), cone(...q, ...w, 0.0355 * slim, 0.0245 * slim)];
    return (x, y, z) => smin(min(f[0](x, y, z), f[1](x, y, z)), min(f[2](x, y, z), f[3](x, y, z)), 0.015);
  });
  const upper = (x, y, z) => smin(trunk(x, y, z), x > 0 ? arms[0](x, y, z) : arms[1](x, y, z), 0.055);

  // --- legs
  const L = { bare: [0.080, 0.052, 0.050, 0.033], cloth: [0.083, 0.066, 0.062, 0.056], baggy: [0.096, 0.080, 0.074, 0.058] }[K.legs];
  const legs = [1, -1].map((s) => {
    const h = REST.thighL, k = REST.shinL, a = REST.footL;
    const f = [cone(h[0] * s, h[1], h[2], k[0] * s, k[1], k[2], L[0], L[1]), cone(k[0] * s, k[1], k[2] - 0.004, 0.100 * s, 0.33, -0.016, L[1], L[2]), cone(0.100 * s, 0.33, -0.016, a[0] * s, 0.06, a[2] + 0.002, L[2], L[3])];
    return (x, y, z) => smin(f[0](x, y, z), smin(f[1](x, y, z), f[2](x, y, z), 0.02), 0.03);
  });
  const pelvis = loft([[1.04, 0.126, 0.086, 0.082, 2.2], [0.93, 0.146, 0.095, 0.102, 2.2], [0.80, 0.150, 0.088, 0.100, 2.4]]); // sits just inside the shirt
  const lower = (x, y, z) => smin(pelvis(x, y, z), x > 0 ? legs[0](x, y, z) : legs[1](x, y, z), 0.04);

  // --- trunk
  const long = trunk.bottom < 0.6;
  const rows = near ? (kind === 'burqa' ? [1.445, 1.412, 1.375, 1.29, 1.2, 1.08, 0.95, 0.76, 0.54, 0.3, 0.045] : long ? [1.445, 1.412, 1.375, 1.29, 1.2, 1.1, 0.98, 0.86, 0.70, 0.5] : female ? [1.445, 1.412, 1.375, 1.31, 1.24, 1.16, 1.08, 0.98, 0.87] : [1.445, 1.412, 1.375, 1.29, 1.2, 1.09, 0.97, 0.815]) : (kind === 'burqa' ? [1.44, 1.385, 1.22, 1.0, 0.6, 0.045] : long ? [1.44, 1.385, 1.22, 1.05, 0.82, 0.5] : [1.44, 1.385, 1.22, 1.05, female ? 0.87 : 0.815]);
  const tc = near ? (kind === 'burqa' ? 18 : 14) : 9;
  G.sheet({
    ts: rows, as: turn(tc, 0.5), part: PART.TORSO, uv: (y, a) => [a * 0.155, y], w: (p) => (long && p[1] < 0.98 ? wSkirt(p) : wTrunk(p)), along: (y) => ss(0.95, 0.4, y),
    S: (y, a) => { const d = [sin(a), 0, cos(a)], r = shoot(upper, [0, y, -0.004], d, trunk.radius(a, y) + 0.042); return [d[0] * r, y, -0.004 + d[2] * r]; },
  });

  // --- arms, hands
  for (const s of [1, -1]) {
    const k = s > 0 ? 'L' : 'R', d = [ARM.dir[0] * s, ARM.dir[1], 0], out = [cos(33 * RAD) * s, sin(33 * RAD), 0], o = REST[`uarm${k}`], T = ARM.upper + ARM.fore;
    const f = s > 0 ? (x, y, z) => smin(trunk(x, y, z), arms[0](x, y, z), 0.055) : (x, y, z) => smin(trunk(x, y, z), arms[1](x, y, z), 0.055);
    G.sheet({
      ts: near ? [-0.022, 0.055, 0.15, 0.188, 0.194, 0.265, 0.36, 0.488, 0.494, 0.525] : [-0.022, 0.09, 0.19, 0.28, 0.40, 0.525], as: turn(near ? 8 : 5, 0), part: PART.ARM, uv: (t, a) => [a * 0.05, t], along: (t) => t / T, w: (p, t) => wArm(k, t),
      S: (t, a) => { const c = [o[0] + d[0] * t, o[1] + d[1] * t, o[2]], q = [out[0] * sin(a), out[1] * sin(a), cos(a)], lim = mix(0.058, 0.030, clamp01(t / T)) * 1.32 + 0.004, r = shoot(f, c, q, lim) * (1 - 0.2 * ss(0.05, -0.022, t)); return [c[0] + q[0] * r, c[1] + q[1] * r, c[2] + q[2] * r]; },
    });
    // Hand: a relaxed, slightly curled mitten; the shader draws the fingers.
    const w0 = REST[`hand${k}`], inw = [-out[0], -out[1], 0], hs = female ? 0.9 : 1;
    const H = [[0, 0.0225, 0.0175], [0.14, 0.027, 0.0165], [0.36, 0.039, 0.0145], [0.56, 0.0405, 0.0125], [0.8, 0.034, 0.0095], [0.97, 0.019, 0.006]];
    const hw = loft(H.map((q) => [q[0], q[1], q[2], q[2], 2.4]));
    const hand = (t, a) => { const u = t, r = hw.radius(a, u), curl = 0.036 * u * u * u + 0.004, l = ARM.hand * hs * (u - 0.09 * u * u * u); const fz = sin(a) * r * hs, th = cos(a) * r * hs + curl; return [w0[0] + d[0] * l + inw[0] * th, w0[1] + d[1] * l + inw[1] * th, w0[2] + fz + 0.004 * u]; };
    const wh = (p, t) => ({ [`hand${k}`]: ss(-0.1, 0.14, t), [`farm${k}`]: 1 - ss(-0.1, 0.14, t) });
    G.sheet({ ts: near ? [0, 0.2, 0.42, 0.62, 0.82, 0.985] : [0, 0.45, 0.985], as: turn(near ? 7 : 4, 0.25), part: PART.HAND, uv: (t, a) => [sin(a), t], S: hand, w: wh, along: (t, a) => 0.5 + 0.5 * cos(a), et: 0.02 });
    const tb = [w0[0] + d[0] * 0.034, w0[1] + d[1] * 0.034, w0[2] + 0.017], tdir = [d[0] * 0.80 + inw[0] * 0.28, d[1] * 0.80 + inw[1] * 0.28, 0.53];
    if (near) G.sheet({ ts: [0, 0.35, 0.75, 1], as: turn(5), part: PART.HAND, uv: (t, a) => [3 + sin(a) * 0.4, t], along: () => 0.3, w: () => ({ [`hand${k}`]: 1 }), et: 0.05, S: (t, a) => { const r = mix(0.0135, 0.0098, t) * (t > 0.9 ? 0.45 : 1), l = 0.068 * t * hs; return [tb[0] + tdir[0] * l + inw[0] * sin(a) * r, tb[1] + tdir[1] * l + inw[1] * sin(a) * r + 0, tb[2] + tdir[2] * l + cos(a) * r * 0.9]; } });
  }

  // --- neck and head
  if (kind !== 'burqa' || near) G.sheet({ ts: near ? [1.385, 1.425, 1.47, 1.53] : [1.39, 1.53], as: turn(near ? 9 : 5), part: PART.NECK, w: ([, y]) => ({ chest: 1 - ss(1.39, 1.44, y), neck: ss(1.39, 1.44, y) * (1 - ss(1.46, 1.525, y)), head: ss(1.46, 1.525, y) }), S: (y, a) => { const r = female ? 0.0465 : 0.0535, z = mix(-0.022, 0.0, ss(1.39, 1.53, y)); return [sin(a) * r * (1 + 0.22 * ss(1.43, 1.385, y)), y, z + cos(a) * r * 1.06]; } });
  const deg = near ? [0, 10, 21, 34, 49, 67, 84, 93, 105, 126, 153] : [0, 24, 50, 88, 132], cols = [...deg.slice(1).reverse().map((v) => -v), ...deg, 180].map((v) => v * RAD);
  const headP = (ph, th) => { const q = [sin(th) * cos(ph), sin(ph), cos(th) * cos(ph)], r = shoot((x, y, z) => headField(x, y, z), [0, HEAD_C[1] - 0.004, 0], q, 0.14); return [q[0] * r, HEAD_C[1] - 0.004 + q[1] * r, q[2] * r]; };
  G.sheet({
    ts: (near ? [89.5, 72, 55, 38, 22, 10, 1, -8, -17, -26, -36, -47, -60] : [89.5, 50, 20, 0, -18, -36, -58]).map((v) => v * RAD), as: cols, part: PART.HEAD, S: headP, et: 0.012, ea: 0.012, w: () => ({ head: 1 }),
    normal: (ph, th, p) => { const e = 0.0015, f = headField; return [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)]; },
    // How far inside the hair this vertex is: the shader pushes it out by the person's hair thickness.
    along: (ph, th, p) => ss(-0.006, 0.022, p[1] - HEAD_C[1] - hairLine(th)) * (0.5 + 0.5 * ss(0.02, 0.075, p[1] - HEAD_C[1])),
  });

  // --- lower body
  if (skirt) {
    const hem = skirt.bottom;
    G.sheet({
      ts: near ? (kind === 'lungi' ? [1.0, 0.90, 0.80, 0.70, 0.52, 0.36, hem] : [1.02, 0.93, 0.80, 0.63, 0.48, 0.30, 0.14, hem]) : [1.0, 0.85, 0.60, 0.36, hem], as: turn(near ? 20 : 10, 0.12), part: PART.SKIRT, uv: (y, a) => [a * 0.19, y], along: (y) => clamp01((1 - y) / (1 - hem)), w: wSkirt,
      S: (y, a) => { const r = skirt.radius(a, y); return [sin(a) * r, y, cos(a) * r]; },
    });
  } else if (kind !== 'burqa') G.sheet({ ts: near ? [1.03, 0.94, 0.85] : [1.0, 0.86], as: turn(near ? 11 : 7), part: PART.LEG, uv: (y, a) => [a * 0.15, y], along: () => 0, w: (p) => { const t = ss(0.97, 0.80, p[1]) * 0.7; return { hips: 1 - t, thighL: t * LR(p[0]), thighR: t * (1 - LR(p[0])) }; }, S: (y, a) => { const d = [sin(a), 0, cos(a)], r = shoot(lower, [0, y, 0], d, pelvis.radius(a, y) + 0.03); return [d[0] * r, y, d[2] * r]; } });
  for (const s of [1, -1]) {
    const k = s > 0 ? 'L' : 'R', h = REST.thighL, n = REST.shinL, a0 = REST.footL, f = K.legs === 'bare' ? legs[s > 0 ? 0 : 1] : lower;
    const cx = (y) => (y > n[1] ? mix(n[0], h[0], (y - n[1]) / (h[1] - n[1])) : mix(a0[0], n[0], (y - a0[1]) / (n[1] - a0[1]))) * s, cz = (y) => (y > n[1] ? mix(n[2], h[2], (y - n[1]) / (h[1] - n[1])) : mix(a0[2], n[2], ss(a0[1], n[1], y)));
    const ys = K.legs === 'bare' ? (kind === 'lungi' ? (near ? [0.56, 0.47, 0.35, 0.2, 0.09, 0.05] : [0.56, 0.33, 0.06]) : (near ? [0.34, 0.2, 0.09, 0.05] : [0.3, 0.06])) : (near ? [0.90, 0.80, 0.66, 0.55, 0.49, 0.42, 0.29, 0.12, 0.052] : [0.9, 0.72, 0.5, 0.3, 0.055]);
    G.sheet({ ts: ys, as: turn(near ? 8 : 5, 0.5), part: PART.LEG, uv: (y, a) => [a * 0.07, y], along: (y) => 1 - y / 0.9, w: (p, y) => wLeg(k, y), S: (y, a) => { const c = [cx(y), y, cz(y)], d = [sin(a), 0, cos(a)], r = shoot(f, c, d, mix(L[3], L[0], ss(0.1, 0.85, y)) * 1.18 + 0.004); return [c[0] + d[0] * r, y, c[2] + d[2] * r]; } });
    // Foot: heel to toe, flat underneath, splayed slightly.
    const F = loft([[-0.056, 0.012, 0.030, 0.010, 2.3], [-0.045, 0.027, 0.050, 0.013, 2.4], [-0.005, 0.031, 0.070, 0.015, 2.3], [0.045, 0.034, 0.052, 0.015, 2.3], [0.095, 0.0435, 0.031, 0.014, 2.5], [0.140, 0.041, 0.019, 0.013, 2.6], [0.168, 0.020, 0.010, 0.010, 2.4]]);
    const fc = REST[`foot${k}`], wf = () => ({ [`foot${k}`]: 1 }), sp = 0.12 * s;
    const foot = (t, a) => { const r = F.radius(a, t), x = sin(a) * r, z = t; return [fc[0] + x * cos(sp) + z * sin(sp), 0.029 + max(-0.0135, cos(a) * r), fc[2] + z * cos(sp) - x * sin(sp)]; };
    G.sheet({ ts: near ? [-0.056, -0.04, 0.0, 0.05, 0.1, 0.143, 0.168] : [-0.055, 0.0, 0.09, 0.165], as: turn(near ? 7 : 4, near ? 0 : 0.5), part: PART.FOOT, uv: (t, a) => [sin(a), t], along: (t) => t, S: foot, w: wf });
    if (near) { // sandal sole
      const O = [[-0.062, 0.0], [-0.045, 0.026], [0, 0.032], [0.05, 0.035], [0.1, 0.047], [0.15, 0.041], [0.176, 0.012]], ring = [...O, ...O.slice(1, -1).reverse().map(([z, x]) => [z, -x])];
      const pt = (i, y, g) => { const [z, x] = ring[i % ring.length]; return [fc[0] + x * g * cos(sp) + z * sin(sp), y, fc[2] + z * cos(sp) - x * g * sin(sp)]; };
      const N = ring.length, base = G.count;
      for (let r = 0; r < 2; r++) for (let i = 0; i < N; i++) { const p = pt(i, r ? 0.0165 : 0.001, r ? 1.06 : 1); G.vert(p, [p[0] - fc[0], 0.0, p[2] - fc[2] - 0.05].map((v) => v / 0.06), 0, 0, PART.SOLE, 0, 0, wf()); }
      for (let i = 0; i < N; i++) { const j = (i + 1) % N; G.face(base + i, base + j, base + N + j); G.face(base + i, base + N + j, base + N + i); }
      const c0 = G.count; for (let i = 0; i < N; i++) G.vert(pt(i, 0.001, 1), [0, -1, 0], 0, 0, PART.SOLE, 0, 0, wf());
      for (let i = 1; i < N - 1; i++) G.face(c0, c0 + i, c0 + i + 1);
    }
  }

  // --- things worn and carried
  const has = (o) => K.opts.includes(o), body = (x, y, z) => min(upper(x, y, z), headField(x, y, z));
  if (has('COLLAR')) {
    // Shirt collar or stand-up band: open at the throat, folded over behind.
    G.sheet({ ts: near ? [0, 0.4, 0.6, 1] : [0, 0.5, 1], as: turn(near ? 11 : 7, 0.5), part: PART.COLLAR, opt: OPT.COLLAR, uv: (t, a) => [a * 0.07, 1.42 + t * 0.03], w: (p) => ({ chest: 0.55, neck: 0.45 }), et: 0.03, S: (t, a) => { const v = gauss(a, 0.42), r = mix(0.080, 0.0655, t) + 0.007 * sin(t * PI), y = mix(1.408, 1.452, min(1, t * 1.55)) - (t > 0.6 ? 0.016 * (t - 0.6) / 0.4 : 0) - 0.034 * v * ss(0.1, 0.7, t) - 0.012 * v; return [sin(a) * r * 1.02, y + 0.012 * (1 - cos(a)) * 0.5, cos(a) * r * 1.02 - 0.014 + 0.004 * v]; } });
  }
  if (has('BUN') && near) G.sheet({ ts: [-86, -40, 0, 40, 86].map((v) => v * RAD), as: turn(7), part: PART.BUN, opt: OPT.BUN, uv: (t, a) => [a * 0.03, t * 0.03], w: () => ({ head: 1 }), S: (t, a) => [sin(a) * cos(t) * 0.040, 1.556 + sin(t) * 0.036, -0.108 + cos(a) * cos(t) * 0.030] });
  if (has('CAP')) G.sheet({ ts: near ? [0, 0.3, 0.62, 0.8, 1] : [0, 0.7, 1], as: turn(near ? 12 : 7), part: PART.CAP, opt: OPT.CAP, uv: (t, a) => [a * 0.085, t * 0.09], along: (t) => t, w: () => ({ head: 1 }), et: 0.02, S: (t, a) => { const g = 1 - 0.32 * ss(0.55, 0.8, t) - 0.68 * ss(0.8, 1, t), y = mix(1.642, 1.716, ss(0, 0.8, t)) + 0.004 * ss(0.8, 1, t) + 0.006 * cos(a) * (1 - t); return [sin(a) * 0.0835 * g, y, cos(a) * 0.1005 * g - 0.012]; } });
  if (has('WRAP')) G.sheet({ ts: near ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1], as: turn(near ? 13 : 7), part: PART.WRAP, opt: OPT.WRAP, uv: (t, a) => [a * 0.09, t * 0.12], w: () => ({ head: 1 }), et: 0.03, S: (t, a) => { const tw = sin(a * 4 + t * 9) * 0.0045 + sin(a * 2.5 + 1) * 0.004, r = 0.004 + 0.030 * sin(PI * t) + tw, y = mix(1.628, 1.700, t) + 0.010 * sin(a + 0.6); return [sin(a) * (0.076 * (1 - 0.22 * t * t) + r), y, cos(a) * (0.091 * (1 - 0.22 * t * t) + r) - 0.012]; } });
  if (has('SCARF')) {
    // Gamcha: round the back of the neck, both ends down the chest.
    const P = (t) => { const s = t * 2 - 1, k = abs(s), sg = s < 0 ? -1 : 1; if (k < 0.36) { const g = (k / 0.36) * (PI / 2); return [sg * sin(g) * 0.082, 1.435 + 0.012 * sin(g), -0.014 - cos(g) * 0.082, 0]; } const q = (k - 0.36) / 0.64; return [sg * mix(0.082, sg > 0 ? 0.085 : 0.062, ss(0, 0.5, q)), mix(1.447, sg > 0 ? 1.04 : 1.12, q), 0, 1]; };
    const edge = (t, a) => { const c = P(t), wd = a * 0.036 * (1 + 0.5 * ss(0.36, 1, abs(t * 2 - 1))); if (!c[3]) return [c[0] * (1 + a * 0.10), c[1] - a * 0.026 + 0.012 * (1 - a * a), c[2] * 1.02 - a * 0.012]; const x = c[0] + wd, r = Math.atan2(x, 0.1), y = min(c[1], 1.425 + 0.02), z0 = shoot(upper, [x, min(y, 1.40), -0.02], [0, 0, 1], 0.16) - 0.02; void r; return [x, c[1], z0 + 0.018 + 0.007 * (1 - a * a) + 0.004 * sin(t * 40 + a * 2) + ss(1.40, 1.45, c[1]) * -0.028]; };
    G.sheet({ ts: near ? [0, 0.1, 0.2, 0.27, 0.32, 0.41, 0.5, 0.59, 0.68, 0.73, 0.8, 0.9, 1] : [0, 0.17, 0.32, 0.5, 0.68, 0.83, 1], as: near ? [-1, 0, 1] : [-1, 1], wrap: false, part: PART.SCARF, opt: OPT.SCARF, uv: (t, a) => [a * 0.05, t * 1.4], along: (t) => abs(t * 2 - 1), w: (p, t) => { const k = abs(t * 2 - 1); return { neck: 0.4 * (1 - ss(0.2, 0.45, k)), chest: 1 - ss(0.75, 1, k) * 0.35, spine: ss(0.75, 1, k) * 0.35 }; }, normal: (t, a, p) => (abs(t * 2 - 1) < 0.34 ? [p[0], 0.05 + a * -0.05, p[2] + 0.014] : [a * 0.5, 0.15, 1]), S: edge });
  }
  if (has('VEIL')) {
    // Head cloth: closed over the crown, open at the face, falling over the shoulders and back.
    const full = kind === 'burqa', orna = kind === 'salwar', end = full ? 0.86 : orna ? 1.02 : 0.90;
    const open = (y) => (y > 1.695 ? 0 : full ? mix(66, 0, ss(1.565, 1.475, y)) : y > 1.44 ? mix(40, 73, ss(1.695, 1.625, y)) : mix(73, orna ? 16 : 40, ss(1.44, 1.30, y))) * RAD * (y > 1.695 ? 0 : ss(1.7, 1.665, y) * 0.75 + 0.25);
    const R = (y, th) => {
      const head = shoot(headField, [0, min(y, 1.688), -0.004], [sin(th), 0, cos(th)], 0.13) + 0.021 + 0.005 * sin(th * 3 + 1);
      const top = y > 1.688 ? Math.sqrt(max(0, 1 - ((y - 1.688) / 0.046) ** 2)) : 1;
      const bell = (0.086 + 0.018 * abs(sin(th)) + (cos(th) < 0 ? 0.016 : 0.004)) * ss(1.60, 1.53, y) + 0.020 * ss(1.50, 1.42, y);
      const sh = y < 1.45 ? shoot(upper, [0, y, -0.004], [sin(th), 0, cos(th)], 0.215) + 0.020 : 0, k = 0.03, m = -smin(-max(head * top, bell), -sh, k);
      const back = y < 1.3 ? 0.010 * cos(th * 7 + 1) * ss(1.3, 1.0, y) + 0.022 * ss(1.3, 0.9, y) : 0;
      return m + back + (y < 1.5 ? 0.004 * cos(th * 9) : 0);
    };
    const ys = near ? [1.7335, 1.721, 1.690, 1.645, 1.595, 1.54, 1.48, 1.435, 1.40, 1.355, 1.27, 1.14, end] : [1.7335, 1.70, 1.62, 1.53, 1.44, 1.37, 1.2, end], nc = near ? 15 : 8;
    G.sheet({
      ts: ys, as: Array.from({ length: nc }, (_, i) => (i / (nc - 1)) * 2 - 1), wrap: false, part: PART.VEIL, opt: full ? 0 : OPT.VEIL, uv: (y, a) => [a * 0.42, y], along: (y) => ss(1.3, end, y), ea: 0.02,
      w: ([x, y]) => { const h = ss(1.44, 1.545, y), c = 1 - h, f = ss(1.3, end, y) * 0.75, arm = ss(0.13, 0.22, abs(x)) * ss(1.05, 1.3, y) * (1 - h) * 0.45, m = c * (1 - arm); return { head: h, neck: m * 0.3 * ss(1.35, 1.44, y), chest: m * (1 - 0.3 * ss(1.35, 1.44, y)) * (1 - f), veil: m * f, [x > 0 ? 'uarmL' : 'uarmR']: c * arm }; },
      S: (y, a) => { const th = PI + a * (PI - open(y)), r = R(y, th); return [-sin(th) * -r, y, cos(th) * r - 0.004]; },
    });
  }
  if (has('PALLU')) {
    // Loose end of the sari: up across the chest, over the left shoulder, down the back.
    const ts = near ? [0, 0.14, 0.27, 0.36, 0.43, 0.5, 0.6, 0.74, 0.88, 1] : [0, 0.25, 0.4, 0.52, 0.75, 1];
    const P = (t, a) => {
      const wide = mix(0.075, 0.105, ss(0.4, 1, t));
      if (t < 0.36) { const q = t / 0.36, y = mix(1.03, 1.385, q) + a * 0.05, x = mix(-0.135, 0.085, q) + a * mix(-0.02, 0.05, q); return [x, y, shoot(upper, [x, min(y, 1.38), -0.02], [0, 0, 1], 0.2) - 0.02 + 0.012]; }
      if (t < 0.5) { const q = (t - 0.36) / 0.14, g = q * PI; const x = 0.092 + a * 0.045; return [x, 1.402 + 0.020 * sin(g) - abs(a) * 0.012, mix(0.075, -0.105, q)]; }
      const q = (t - 0.5) / 0.5, y = mix(1.385, 0.66, q), x = mix(0.092, 0.075, q) + a * wide; return [x, y, -(shoot(upper, [x * 0.9, max(0.9, min(y, 1.37)), 0], [0, 0, -1], 0.22) + 0.02 + 0.03 * q + 0.008 * cos(a * 6))];
    };
    G.sheet({ ts, as: near ? [-1, -0.33, 0.33, 1] : [-1, 1], wrap: false, part: PART.PALLU, opt: OPT.PALLU, uv: (t, a) => [a * 0.12, t * 1.6], along: (t) => ss(0.5, 1, t), ea: 0.05, et: 0.01, w: (p, t) => { const f = ss(0.6, 1, t) * 0.7, c = wTrunk(p); if (t < 0.36) return c; return { chest: 1 - f, veil: f }; }, S: P, normal: (t, a) => (t < 0.36 ? [0.1 + a * 0.2, 0.15, 1] : t < 0.5 ? [0.15, 1, cos(((t - 0.36) / 0.14) * PI)] : [a * 0.3, 0.1, -1]) });
  }
  if (has('LOAD')) {
    const wl = () => ({ load: 1 });
    G.sheet({ ts: near ? [0, 0.12, 0.7, 0.86, 1] : [0, 0.12, 1], as: turn(near ? 13 : 8), part: PART.BASKET, opt: OPT.LOAD, uv: (t, a) => [a * 0.2, t * 0.12], along: (t) => t, w: wl, et: 0.02, S: (t, a) => { const r = t < 0.12 ? mix(0.02, 0.168, t / 0.12) : t < 0.86 ? mix(0.168, 0.226, (t - 0.12) / 0.74) : mix(0.226, 0.243, (t - 0.86) / 0.14), y = t < 0.12 ? 1.701 : mix(1.701, 1.812, (t - 0.12) / 0.88); return [sin(a) * r, y, cos(a) * r]; } });
    G.sheet({ ts: near ? [0, 0.35, 0.7, 1] : [0, 0.6, 1], as: turn(near ? 11 : 7, 0.3), part: PART.GOODS, opt: OPT.LOAD, uv: (t, a) => [a * 0.2, t * 0.3], along: (t) => t, w: wl, et: 0.04, S: (t, a) => { const r = 0.224 * Math.pow(max(0, 1 - t * t), 0.55) * (1 + 0.10 * sin(a * 3 + 1) + 0.07 * sin(a * 5 + t * 6)), y = 1.80 + 0.175 * t * (1 + 0.16 * sin(a * 2 + 2) * (1 - t)); return [sin(a) * r, y, cos(a) * r]; } });
  }
  if (has('SACK')) G.sheet({ // black sack slung over the left shoulder, as in the video
    ts: near ? [0, 0.1, 0.3, 0.52, 0.72, 0.88, 1] : [0, 0.3, 0.7, 1], as: turn(near ? 10 : 6), part: PART.SACK, opt: OPT.SACK, uv: (t, a) => [a * 0.16, t * 0.6], w: ([, y]) => ({ chest: 0.35 + 0.65 * ss(1.0, 1.25, y), spine: 0.65 * (1 - ss(1.0, 1.25, y)) }), et: 0.02,
    S: (t, a) => { const y = mix(0.80, 1.425, t), r = 0.006 + 0.185 * Math.pow(max(0, sin(PI * min(0.97, 0.03 + Math.pow(t, 0.72)))), 0.8) * (1 - 0.5 * ss(0.6, 1, t)) + 0.006 * cos(a * 6 + t * 3) * ss(0.2, 0.6, t), cx = mix(-0.02, 0.085, ss(0.45, 1, t)), cz = mix(-0.255, -0.095, ss(0.5, 1, t)); return [cx + sin(a) * r, y, cz + cos(a) * r * 0.72]; },
  });
  if (has('BAG')) G.sheet({ ts: near ? [0, 0.08, 0.5, 0.86, 1] : [0, 0.1, 0.85, 1], as: turn(near ? 10 : 6, 0.5), part: PART.BAG, opt: OPT.BAG, uv: (t, a) => [a, t], along: (t) => t, w: ([, y]) => ({ chest: 0.4 + 0.6 * ss(1.02, 1.2, y), spine: 0.6 * (1 - ss(1.02, 1.2, y)) }), et: 0.03, S: (t, a) => { const e = 3.6, g = t < 0.08 ? mix(0.05, 0.94, t / 0.08) : t > 0.86 ? mix(1, 0.3, (t - 0.86) / 0.14) : 1, r = Math.pow(Math.pow(abs(sin(a)) / (0.145 * g), e) + Math.pow(abs(cos(a)) / (0.068 * g), e), -1 / e); return [sin(a) * r, mix(0.985, 1.375, t), -0.192 + cos(a) * r]; } });
  if (has('POT')) { // water pot on the left hip
    const pr = [[0.0, 0.02], [0.03, 0.07], [0.22, 0.125], [0.42, 0.138], [0.62, 0.115], [0.76, 0.062], [0.84, 0.05], [1, 0.074]], ph = (t) => { let i = 0; while (i < pr.length - 2 && t > pr[i + 1][0]) i++; return mix(pr[i][1], pr[i + 1][1], ss(pr[i][0], pr[i + 1][0], t)); };
    G.sheet({ ts: near ? pr.map((q) => q[0]) : [0, 0.4, 0.8, 1], as: turn(near ? 11 : 7), part: PART.POT, opt: OPT.POT, uv: (t, a) => [a * 0.12, t * 0.27], along: (t) => t, w: () => ({ hips: 0.75, spine: 0.25 }), et: 0.02, S: (t, a) => { const r = ph(t), y = (t - 0.4) * 0.27, tl = 0.3; const px = sin(a) * r, pz = cos(a) * r; return [0.262 + px * cos(tl) + y * sin(tl), 1.0 + y * cos(tl) - px * sin(tl), 0.045 + pz]; } });
  }
  if (has('STOOL')) { const w = { root: 1 }; G.box(0, 0.325, -0.14, 0.42, 0.045, 0.27, PART.STOOL, OPT.STOOL, w); for (const [x, z] of [[-0.17, -0.24], [0.17, -0.24], [-0.17, -0.04], [0.17, -0.04]]) G.box(x, 0.15, z, 0.045, 0.31, 0.04, PART.STOOL, OPT.STOOL, w); }
  if (has('TOOL')) { // long-handled wooden rake
    const [x, y, z] = REST.tool, w = { tool: 1 };
    G.sheet({ ts: [-1.02, 0.7], as: turn(5), part: PART.TOOL, opt: OPT.TOOL, w: () => w, S: (t, a) => [x + sin(a) * 0.014, y + t, z + cos(a) * 0.014] });
    G.box(x, y - 1.02, z, 0.5, 0.035, 0.035, PART.TOOL, OPT.TOOL, w);
    if (near) for (let i = 0; i < 6; i++) G.box(x - 0.22 + i * 0.088, y - 1.05, z - 0.03, 0.013, 0.014, 0.085, PART.TOOL, OPT.TOOL, w, 0.6);
  }

  G.occlude((x, y, z) => { let d = min(body(x, y, z), skirt ? skirt(x, y, z) : lower(x, y, z)); if (kind !== 'burqa' || y < 0.5) d = min(d, x > 0 ? legs[0](x, y, z) : legs[1](x, y, z)); return d; });
  return G.build();
}

/**
 * One very light figure for the distance and for shadows. The shader widens its
 * legs into a skirt for people in lungi, sari or tunic, so all share one mesh.
 */
export function buildFar() {
  const G = new Geo(), trunk = loft(TRUNK.shirt);
  G.sheet({ ts: [1.44, 1.36, 1.18, 0.86], as: turn(6, 0.5), part: PART.TORSO, w: wTrunk, uv: (y, a) => [a * 0.155, y], S: (y, a) => { const r = trunk.radius(a, y); return [sin(a) * r, y, cos(a) * r]; } });
  for (const s of [1, -1]) {
    const k = s > 0 ? 'L' : 'R', o = REST[`uarm${k}`], d = [ARM.dir[0] * s, ARM.dir[1]], ot = [cos(33 * RAD) * s, sin(33 * RAD)];
    G.sheet({ ts: [-0.03, ARM.upper, 0.52, 0.66], as: turn(3), part: PART.ARM, along: (t) => t / 0.52, w: (p, t) => wArm(k, t), S: (t, a) => { const r = t < 0 ? 0.062 : t < 0.3 ? 0.044 : t < 0.55 ? 0.031 : 0.02; return [o[0] + d[0] * t + ot[0] * sin(a) * r, o[1] + d[1] * t + ot[1] * sin(a) * r, o[2] + cos(a) * r]; } });
    G.sheet({ ts: [0.92, 0.49, 0.06], as: turn(4, 0.5), part: PART.LEG, along: (y) => 1 - y / 0.9, w: (p, y) => wLeg(k, y), S: (y, a) => { const r = [0.055, 0.066, 0.092][y > 0.8 ? 2 : y > 0.3 ? 1 : 0], c = y > 0.3 ? 0.092 : 0.1; return [c * s + sin(a) * r, y, cos(a) * r]; } });
    G.box(REST[`foot${k}`][0], 0.03, 0.03, 0.075, 0.055, 0.21, PART.FOOT, 0, { [`foot${k}`]: 1 });
  }
  G.sheet({ ts: [88, 35, -8, -55].map((v) => v * RAD), as: turn(6), part: PART.HEAD, w: () => ({ head: 1 }), along: (t) => ss(-0.3, 0.4, t), S: (ph, th) => [sin(th) * cos(ph) * 0.078, 1.595 + sin(ph) * 0.112, cos(th) * cos(ph) * 0.096 - 0.004] });
  G.sheet({ ts: [0, 0.5, 1], as: turn(6), part: PART.BASKET, opt: OPT.LOAD, along: (t) => t, w: () => ({ load: 1 }), S: (t, a) => { const r = t < 0.3 ? 0.17 : t < 0.8 ? 0.24 : 0.09; return [sin(a) * r, 1.714 + t * 0.24, cos(a) * r]; } });
  G.occlude((x, y, z) => trunk(x, y, z));
  return G.build();
}
