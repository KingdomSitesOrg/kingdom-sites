// Vehicle geometry builder. Everything that moves on the roads (and the
// train) is drawn by one material in one batch, so every vertex carries its
// own surface: colour, roughness, metalness, dust, atlas cell, lamp code, and
// which moving part (wheel, pedal, handlebar, head) it belongs to.
//
// Model space: +Z forward, +X LEFT, origin on the ground. Metres.

import * as THREE from 'three';

const M4 = THREE.Matrix4, V3 = THREE.Vector3;
const _v = new V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new V3(), _s = new V3(), _c = new THREE.Color();

// Surfaces: r roughness, m metalness, dust how much road dirt clings.
export const MAT = {
  paint: { r: 0.36, m: 0, dust: 1 }, oldpaint: { r: 0.58, m: 0, dust: 1 }, chrome: { r: 0.16, m: 1, dust: 0.45 }, steel: { r: 0.42, m: 0.8, dust: 0.7 },
  iron: { r: 0.72, m: 0.35, dust: 0.9 }, rubber: { r: 0.9, m: 0, dust: 0.55 }, glass: { r: 0.06, m: 0, dust: 0.28 }, wood: { r: 0.85, m: 0, dust: 0.75 },
  vinyl: { r: 0.5, m: 0, dust: 0.35 }, cloth: { r: 0.95, m: 0, dust: 0 }, skin: { r: 0.62, m: 0, dust: 0 }, hair: { r: 0.5, m: 0, dust: 0 }, plastic: { r: 0.4, m: 0, dust: 0.4 },
  dark: { r: 0.9, m: 0, dust: 0.15 }, lens: { r: 0.12, m: 0.1, dust: 0.2 }, rough: { r: 0.97, m: 0, dust: 0 },
};
// Per-instance tint palettes, looked up in the shader (see vehicles.js).
export const SLOT = { none: 0, paint: 1, trim: 2, skin: 3, shirt: 4, lower: 5, shirt2: 6, lower2: 7, skin2: 8, shirt3: 9, sari: 10, skin3: 11 };
// Lamp and artwork codes (one byte per vertex).
export const CODE = { none: 0, head: 1, tail: 2, left: 3, right: 4, cabin: 5, beaconR: 6, beaconB: 7, crossA: 8, crossB: 9, loco: 10, fairy: 11, pattern: 12, pane: 13, decal: 16, cut: 32, art: 48 };
// Moving parts. The fraction carries a radius or amplitude (< 1).
export const PART = { none: 0, spin: 1, steerSpin: 2, steer: 3, crank: 4, pedalL: 5, pedalR: 6, thighL: 7, shinL: 8, footL: 9, thighR: 10, shinR: 11, footR: 12, wave: 13, flutter: 14, centreSteer: 15, shake: 16, fly: 17, head: 18 };

/** A pedalling rider's fixed geometry, shared with the shader: hip, crank centre, crank radius, thigh and shin lengths. */
export const PEDAL = { hipY: 0.955, hipZ: -0.2, crankY: 0.3, crankZ: 0, r: 0.165, thigh: 0.445, shin: 0.425 };

export const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Knee or elbow position for a two-bone limb, bending towards `hint`. */
export function ik(a, c, l1, l2, hint) {
  const d0 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], raw = Math.hypot(...d0) || 1e-4, d = Math.min(raw, (l1 + l2) * 0.999), u = d0.map((v) => v / raw);
  const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), dt = hint[0] * u[0] + hint[1] * u[1] + hint[2] * u[2];
  const p = [hint[0] - u[0] * dt, hint[1] - u[1] * dt, hint[2] - u[2] * dt], pl = Math.hypot(...p) || 1;
  return [a[0] + u[0] * k + (p[0] / pl) * h, a[1] + u[1] * k + (p[1] / pl) * h, a[2] + u[2] * k + (p[2] / pl) * h];
}

export class VB {
  constructor(cells) {
    this.cells = cells;
    this.pos = []; this.nor = []; this.uv = []; this.col = []; this.mat = []; this.prt = []; this.idx = []; this.n = 0;
    this.st = [new M4()]; this.nm = new THREE.Matrix3();
    this.c = [1, 1, 1]; this.r = 0.6; this.m = 0; this.dust = 1; this.slot = 0; this.code = 0; this.cell = 'white'; this.pk = [0, 0, 0, 0];
  }
  // ---------------------------------------------------------------- state
  /** Surface for following shapes. o: { slot, code, cell, r, m, dust }. */
  use(mat, col = '#ffffff', o) {
    this.r = mat.r; this.m = mat.m; this.dust = mat.dust; this.slot = 0; this.code = 0; this.cell = 'white';
    if (o) for (const k in o) this[k] = o[k];
    _c.set(col); this.c = [_c.r, _c.g, _c.b];
    return this;
  }
  /** Everything built inside fn moves with this part. Pivot in current space. */
  part(kind, x, y, z, amount, fn) {
    const old = this.pk; _v.set(x, y, z).applyMatrix4(this.st[this.st.length - 1]);
    this.pk = [_v.x, _v.y, _v.z, kind + Math.min(0.999, amount)];
    fn(); this.pk = old;
    return this;
  }
  /** Places everything built inside fn. */
  at(x, y, z, fn, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const m = new M4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
    this.st.push(m.premultiply(this.st[this.st.length - 1])); this._norm();
    fn(); this.st.pop(); this._norm();
    return this;
  }
  _norm() { const m = this.st[this.st.length - 1]; this.nm.getNormalMatrix(m); this.flip = m.determinant() < 0; }
  /** Runs fn for +X and mirrored for -X. fn(side). */
  both(fn) { fn(1); this.at(0, 0, 0, () => fn(-1), 0, 0, 0, -1, 1, 1); return this; }

  // ---------------------------------------------------------------- raw output
  vert(x, y, z, nx, ny, nz, u = 0.5, v = 0.5, cell = this.cell) {
    _v.set(x, y, z).applyMatrix4(this.st[this.st.length - 1]); this.pos.push(_v.x, _v.y, _v.z);
    _v.set(nx, ny, nz).applyMatrix3(this.nm).normalize(); this.nor.push(_v.x, _v.y, _v.z);
    const r = this.cells[cell]; this.uv.push(r[0] + (r[2] - r[0]) * u, r[1] + (r[3] - r[1]) * v);
    const c = this.c; this.col.push(c[0], c[1], c[2], this.dust); this.mat.push(this.r, this.m, this.slot, this.code);
    this.prt.push(this.pk[0], this.pk[1], this.pk[2], this.pk[3]);
    return this.n++;
  }
  tri(a, b, c) { if (this.flip) this.idx.push(a, c, b); else this.idx.push(a, b, c); }

  // ---------------------------------------------------------------- shapes
  /** Flat four-sided face, corners counter-clockwise from the front, bottom-left first. rect = part of the cell. */
  quad(a, b, c, d, { rect = [0, 0, 1, 1], two = false } = {}) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, P = [a, b, c, d], T = [[rect[0], rect[1]], [rect[2], rect[1]], [rect[2], rect[3]], [rect[0], rect[3]]];
    for (let s = 0; s < (two ? 2 : 1); s++) {
      const k = this.n, g = s ? -1 : 1;
      for (let i = 0; i < 4; i++) this.vert(P[i][0], P[i][1], P[i][2], nx * g, ny * g, nz * g, T[i][0], T[i][1]);
      if (s) { this.tri(k, k + 2, k + 1); this.tri(k, k + 3, k + 2); } else { this.tri(k, k + 1, k + 2); this.tri(k, k + 2, k + 3); }
    }
    return this;
  }
  /**
   * Smooth surface through fn(u, v) -> [x, y, z]. Front is du x dv.
   * closed: u wraps round. two: visible from both sides. rect: part of the atlas cell.
   * tile: repeats of the cell round u, vstep: cells per ring; both mirror at the folds.
   */
  grid(nu, nv, fn, { rect = [0, 0, 1, 1], two = false, closed = false, flip = false, tile = 0, vstep = 0 } = {}) {
    const fold = (t) => { const m = ((t % 2) + 2) % 2; return m > 1 ? 2 - m : m; }, tu = (i) => (tile ? fold((i / nu) * tile) : i / nu), tv = (j) => (vstep ? fold(j * vstep) : j / nv);
    const w = nu + 1, P = new Array(w * (nv + 1)), N = new Array(P.length);
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); P[j * w + i] = p; cx += p[0]; cy += p[1]; cz += p[2]; }
    cx /= P.length; cy /= P.length; cz /= P.length;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const i0 = i > 0 ? i - 1 : closed ? nu - 1 : 0, i1 = i < nu ? i + 1 : closed ? 1 : nu, j0 = Math.max(0, j - 1), j1 = Math.min(nv, j + 1);
      const a = P[j * w + i0], b = P[j * w + i1], c = P[j0 * w + i], d = P[j1 * w + i];
      let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      if (ux * ux + uy * uy + uz * uz < 1e-10) { const jj = j === 0 ? 1 : j === nv ? nv - 1 : j, a2 = P[jj * w + i0], b2 = P[jj * w + i1]; ux = b2[0] - a2[0]; uy = b2[1] - a2[1]; uz = b2[2] - a2[2]; }
      const vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) { const p = P[j * w + i]; nx = p[0] - cx; ny = p[1] - cy; nz = p[2] - cz; l = Math.hypot(nx, ny, nz) || 1; }
      N[j * w + i] = [nx / l, ny / l, nz / l];
    }
    for (let s = 0; s < (two ? 2 : 1); s++) {
      const back = (s === 1) !== flip, g = back ? -1 : 1, k = this.n;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = P[j * w + i], n = N[j * w + i]; this.vert(p[0], p[1], p[2], n[0] * g, n[1] * g, n[2] * g, rect[0] + (rect[2] - rect[0]) * tu(i), rect[1] + (rect[3] - rect[1]) * tv(j)); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = k + j * w + i, b = a + 1, c = b + w, d = a + w;
        if (back) { this.tri(a, c, b); this.tri(a, d, c); } else { this.tri(a, b, c); this.tri(a, c, d); }
      }
    }
    return this;
  }
  /** Box centred on the origin. bevel rounds the edges. skip: faces to leave out, from 'xXyYzZ' (lower case = negative side). */
  box(w, h, d, { bevel = 0, skip = '', cells, x = 0, y = 0, z = 0 } = {}) {
    const X = w / 2, Y = h / 2, Z = d / 2, b = Math.min(bevel, X * 0.9, Y * 0.9, Z * 0.9), id = {};
    const F = [ // name, normal, corners as sign triples counter-clockwise from the front, bottom-left first
      ['Z', [0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]], ['z', [0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
      ['X', [1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]], ['x', [-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
      ['Y', [0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]], ['y', [0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
    ], UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const [f, n, C] of F) {
      if (skip.includes(f) && !b) continue;
      const k = this.n;
      C.forEach((s, i) => {
        const v = this.vert(x + s[0] * (X - (n[0] ? 0 : b)), y + s[1] * (Y - (n[1] ? 0 : b)), z + s[2] * (Z - (n[2] ? 0 : b)), n[0], n[1], n[2], UV[i][0], UV[i][1], cells?.[f] ?? this.cell);
        id[f + s.join()] = v;
      });
      if (!skip.includes(f)) { this.tri(k, k + 1, k + 2); this.tri(k, k + 2, k + 3); }
    }
    if (b) {
      const A = [['x', 'X'], ['y', 'Y'], ['z', 'Z']], s = [-1, 1];
      // Edge strips and corners share the face vertices, so shading rolls smoothly round.
      for (let a = 0; a < 3; a++) {
        const p = (a + 1) % 3, q = (a + 2) % 3;
        for (const sp of s) for (const sq of s) {
          const fp = A[p][(sp + 1) / 2], fq = A[q][(sq + 1) / 2], lo = [0, 0, 0], hi = [0, 0, 0];
          lo[p] = hi[p] = sp; lo[q] = hi[q] = sq; lo[a] = -1; hi[a] = 1;
          const v = [id[fp + lo.join()], id[fp + hi.join()], id[fq + hi.join()], id[fq + lo.join()]];
          if (sp * sq > 0) { this.tri(v[0], v[2], v[1]); this.tri(v[0], v[3], v[2]); } else { this.tri(v[0], v[1], v[2]); this.tri(v[0], v[2], v[3]); }
        }
      }
      for (const i of s) for (const j of s) for (const k of s) {
        const key = [i, j, k].join(), v = [id[A[0][(i + 1) / 2] + key], id[A[1][(j + 1) / 2] + key], id[A[2][(k + 1) / 2] + key]];
        if (i * j * k > 0) this.tri(v[0], v[1], v[2]); else this.tri(v[0], v[2], v[1]);
      }
    }
    return this;
  }
  /**
   * Skin over ellipses strung along a path. pts [[x,y,z]…], rx/ry radii (number
   * or one per point), L = sideways axis that rx follows. sq < 1 squares the section.
   */
  loft(pts, rx, ry = rx, sides = 8, { L = null, capA = false, capB = false, rect, two = false, sq = 1, a0 = 0, tile, vstep } = {}) {
    const n = pts.length, R = (r, i) => (Array.isArray(r) ? r[i] : r), fr = [];
    let lat = L ? new V3(...L) : null;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], T = new V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (!lat) lat = Math.abs(T.x) < 0.8 ? new V3(1, 0, 0) : new V3(0, 0, 1);
      const S = lat.clone().addScaledVector(T, -lat.dot(T)).normalize(); if (!L) lat = S;
      fr.push([S, new V3().crossVectors(T, S), T]);
    }
    const pw = (c) => (sq === 1 ? c : Math.sign(c) * Math.abs(c) ** sq);
    const ring = (i, u) => { const a = a0 + u * Math.PI * 2, c = pw(Math.cos(a)) * R(rx, i), s = pw(Math.sin(a)) * R(ry, i), [S, U] = fr[i], p = pts[i]; return [p[0] + S.x * c + U.x * s, p[1] + S.y * c + U.y * s, p[2] + S.z * c + U.z * s]; };
    this.grid(sides, n - 1, (u, v) => ring(Math.round(v * (n - 1)), u), { closed: true, rect, two, tile, vstep });
    const cap = (i, g) => { const T = fr[i][2], k = this.n; for (let s = 0; s < sides; s++) { const p = ring(i, s / sides); this.vert(p[0], p[1], p[2], T.x * g, T.y * g, T.z * g); } for (let s = 1; s < sides - 1; s++) g > 0 ? this.tri(k, k + s, k + s + 1) : this.tri(k, k + s + 1, k + s); };
    if (capA) cap(0, -1); if (capB) cap(n - 1, 1);
    return this;
  }
  /** Straight round bar. */
  bar(a, b, r, sides = 6, r1 = r, caps = false) { return this.loft([a, b], [r, r1], [r, r1], sides, { capA: caps, capB: caps }); }
  /** Pipe along points; smooth > 0 rounds the bends with that many pieces. */
  pipe(pts, r, sides = 6, smooth = 0, closed = false) {
    let p = pts;
    if (smooth) p = new THREE.CatmullRomCurve3(pts.map((q) => new V3(...q)), closed).getPoints(smooth).map((q) => [q.x, q.y, q.z]);
    return this.loft(p, r, r, sides);
  }
  /** Spun round the X axis: profile [[x, radius]…] running towards +X. */
  lathe(profile, sides = 16, opt = {}) {
    const n = profile.length - 1;
    return this.grid(sides, n, (u, v) => { const [x, r] = profile[Math.round(v * n)], a = u * Math.PI * 2; return [x, Math.cos(a) * r, -Math.sin(a) * r]; }, { closed: true, flip: true, ...opt });
  }
  /** Flat disc facing +X (dir 1) or -X (dir -1) with the atlas cell mapped across it. */
  disc(r, x = 0, dir = 1, sides = 16, dish = 0) {
    const k = this.vert(x + dish * dir, 0, 0, dir, 0, 0, 0.5, 0.5);
    for (let i = 0; i <= sides; i++) { const a = (i / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); this.vert(x, c * r, s * r, dir, 0, 0, 0.5 + s * 0.5 * dir * -1, 0.5 + c * 0.5); }
    for (let i = 0; i < sides; i++) dir > 0 ? this.tri(k, k + 1 + i, k + 2 + i) : this.tri(k, k + 2 + i, k + 1 + i);
    return this;
  }
  /** Round blob. */
  ball(x, y, z, rx, ry = rx, rz = rx, nu = 8, nv = 6, rect) {
    return this.grid(nu, nv, (u, v) => { const a = u * Math.PI * 2, b = (v - 0.5) * Math.PI; return [x + Math.sin(a) * Math.cos(b) * rx, y + Math.sin(b) * ry, z + Math.cos(a) * Math.cos(b) * rz]; }, { closed: true, rect });
  }
  /** Flat outline [[z, y]…] (counter-clockwise seen from +X, z running right to left) given thickness between x0 and x1. */
  slab(outline, x0, x1) {
    const pts = outline.map(([z, y]) => new THREE.Vector2(-z, y));
    if (THREE.ShapeUtils.isClockWise(pts)) { pts.reverse(); outline = [...outline].reverse(); }
    const T = THREE.ShapeUtils.triangulateShape(pts, []);
    for (const [x, d] of [[x1, 1], [x0, -1]]) { const k = this.n; outline.forEach(([z, y]) => this.vert(x, y, z, d, 0, 0)); T.forEach(([a, b, c]) => (d > 0 ? this.tri(k + a, k + b, k + c) : this.tri(k + a, k + c, k + b))); }
    outline.forEach(([z, y], i) => { const [z2, y2] = outline[(i + 1) % outline.length]; this.quad([x1, y, z], [x0, y, z], [x0, y2, z2], [x1, y2, z2]); });
    return this;
  }

  // ---------------------------------------------------------------- wheels
  /**
   * Wheel standing at x,y,z (hub). type: 'cycle' spoked, 'moto' cast alloy,
   * 'car', 'truck', 'tractor'. steer: true = turns about its own kingpin,
   * a number = turns about an upright axis on the centre line at that z.
   */
  wheel(x, y, z, r, w, type, lod, steer = false) {
    const seg = lod === 0 ? (type === 'cycle' ? 24 : 20) : lod === 1 ? 14 : 8, side = x >= 0 ? 1 : -1;
    const body = () => this.at(x, y, z, () => {
      if (type === 'cycle' || type === 'moto') {
        const t = w / 2;
        this.use(MAT.rubber, type === 'cycle' ? '#2b2926' : '#1d1c1b');
        const pr = lod === 0 ? [[-t * 0.5, r - t * 1.9], [-t, r - t], [-t * 0.62, r - t * 0.2], [0, r], [t * 0.62, r - t * 0.2], [t, r - t], [t * 0.5, r - t * 1.9]] : [[-t, r - t * 1.6], [0, r], [t, r - t * 1.6]];
        this.lathe(pr, seg);
        if (lod === 0) { this.use(MAT.steel, '#b9b7b0'); this.lathe([[-t * 0.8, r - t * 1.7], [-t * 0.7, r - t * 2.4], [0, r - t * 2.7], [t * 0.7, r - t * 2.4], [t * 0.8, r - t * 1.7]], seg, { flip: false, two: true }); }
        this.use(type === 'cycle' ? MAT.steel : MAT.iron, '#ffffff', { cell: type === 'cycle' ? 'spokes' : 'alloy', code: CODE.cut, dust: 0.5 });
        for (const d of [1, -1]) { this.disc(r - t * 1.5, 0.002 * d, d, lod === 0 ? 16 : 8, lod === 0 && type === 'cycle' ? 0.03 : 0); }
        if (lod === 0) { this.use(MAT.steel, '#8d8a84'); this.bar([-0.045, 0, 0], [0.045, 0, 0], type === 'cycle' ? 0.018 : 0.04, 6, undefined, true); }
      } else {
        const t = w / 2, ri = r * (type === 'car' ? 0.62 : type === 'tractor' ? 0.56 : 0.58);
        this.use(MAT.rubber, '#211f1d');
        this.lathe(lod === 2 ? [[-t, ri], [-t, r], [t, r], [t, ri]] : [[-t * 0.8, ri], [-t, r * 0.8], [-t * 0.96, r * 0.94], [-t * 0.7, r], [t * 0.7, r], [t * 0.96, r * 0.94], [t, r * 0.8], [t * 0.8, ri]], seg);
        if (type === 'tractor' && lod < 2) { this.use(MAT.rubber, '#1b1a18'); for (let i = 0; i < (lod ? 12 : 20); i++) { const a = (i / (lod ? 12 : 20)) * Math.PI * 2; for (const s of [1, -1]) this.at(s * t * 0.5, Math.cos(a) * r, Math.sin(a) * r, () => this.box(t * 1.05, 0.07, 0.05, { skip: 'y' }), s * 0.6, a); } }
        this.use(type === 'car' ? MAT.steel : MAT.oldpaint, '#ffffff', { cell: { car: 'hubcar', truck: 'hubtruck', tractor: 'hubtractor' }[type], dust: 0.9 });
        this.disc(ri * 1.01, side * t * 0.72, side, seg, type === 'truck' ? -0.05 : 0.012);
        this.use(MAT.dark, '#15130f'); this.disc(ri * 1.01, -side * t * 0.55, -side, Math.max(8, seg / 2), 0);
      }
    });
    if (typeof steer === 'number') { const old = this.pk; this.pk = [steer, y, z, PART.centreSteer + r]; body(); this.pk = old; return this; }
    return this.part(steer ? PART.steerSpin : PART.spin, x, y, z, r, body);
  }

  /** Plain typed-array geometry for the batch. */
  geometry() {
    const g = new THREE.BufferGeometry(), u8 = (a, k) => { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(0, Math.min(255, Math.round(k(a[i], i)))); return o; };
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    const nn = new Int8Array(this.n * 4); for (let i = 0; i < this.n; i++) for (let k = 0; k < 3; k++) nn[i * 4 + k] = Math.round(this.nor[i * 3 + k] * 127);
    g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    // Colours are stored as square roots so dark tones keep their steps.
    g.setAttribute('aCol', new THREE.BufferAttribute(u8(this.col, (v, i) => (i % 4 === 3 ? v : Math.sqrt(Math.max(0, v))) * 255), 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(u8(this.mat, (v, i) => (i % 4 < 2 ? v * 255 : v)), 4, true));
    g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(this.prt), 4));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1));
    return g;
  }
  get triangles() { return this.idx.length / 3; }
}
