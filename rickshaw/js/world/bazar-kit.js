// The bazar's own geometry builder. One Kit collects everything a shop or a
// stall needs into a single vertex buffer: which surface it is made of, its
// tint, how shaded it is and how much lamp light falls on it are all stored per
// vertex, so a street full of different materials is one draw call.

import * as THREE from 'three';

/** Surface layers, in the order the texture array in bazar-mat.js bakes them. */
export const LAYERS = ['plaster', 'tin', 'rusty', 'tinpaint', 'concrete', 'wood', 'bamboo', 'brick', 'cloth', 'tarp', 'paint', 'shutter', 'weave', 'balls', 'grain', 'metal', 'leafy', 'tiles', 'flat'];
export const LAYER = Object.fromEntries(LAYERS.map((n, i) => [n, i]));
LAYER.sign = 31;  // the hand-painted atlas, UVs 0..1
LAYER.cable = 30; // thin wire that never gets thinner than a pixel

const _c = new THREE.Color(), cssCache = new Map();
/** css colour -> [r, g, b] linear 0..1. Arrays pass through. */
export function rgb(c) {
  if (typeof c !== 'string') return c;
  let v = cssCache.get(c);
  if (!v) { _c.set(c); cssCache.set(c, (v = [_c.r, _c.g, _c.b])); }
  return v;
}
/** Scales a colour, for wear and variety. */
export const dim = (c, f) => { const v = rgb(c); return [v[0] * f, v[1] * f, v[2] * f]; };
export const mixc = (a, b, t) => { a = rgb(a); b = rgb(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

const sin = Math.sin, cos = Math.cos, PI = Math.PI, TAU = PI * 2;
const b8 = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0);

export class Kit {
  constructor(cap = 2048) {
    this.cap = 0; this.icap = 0; this.n = 0; this.ni = 0;
    this._grow(cap); this._growI(cap * 2);
    this.stack = []; this.M = new Float64Array(12); this.N = new Float64Array(9);
    this.uo = 0; this.vo = 0; this.ao = 1; this.sway = 0; this.glow = 0; this.lod = 1; // lod < 1: fewer sides, for models seen from afar
    this.identity();
    this.m('flat', '#fff');
  }
  _grow(cap) {
    const g = (old, T, k) => { const a = new T(cap * k); if (old) a.set(old.subarray(0, this.n * k)); return a; };
    this.pos = g(this.pos, Float32Array, 3); this.nor = g(this.nor, Int8Array, 4); this.uv = g(this.uv, Float32Array, 2);
    this.col = g(this.col, Uint8Array, 4); this.fx = g(this.fx, Uint8Array, 4); this.lit = g(this.lit, Uint8Array, 4);
    this.cap = cap;
  }
  _growI(cap) { const a = new Uint32Array(cap); if (this.idx) a.set(this.idx.subarray(0, this.ni)); this.idx = a; this.icap = cap; }
  need(v, i) { if (this.n + v > this.cap) this._grow(Math.max(this.cap * 2, this.n + v)); if (this.ni + i > this.icap) this._growI(Math.max(this.icap * 2, this.ni + i)); }
  reset() { this.n = 0; this.ni = 0; this.stack.length = 0; this.identity(); this.ao = 1; this.sway = 0; this.glow = 0; return this; }

  // ---------------------------------------------------------------- frames
  identity() { this.M.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]); this._normal(); return this; }
  _normal() { // cofactors: correct for uneven scale and mirroring, normalised when used
    const m = this.M, n = this.N;
    n[0] = m[5] * m[10] - m[6] * m[9]; n[1] = m[6] * m[8] - m[4] * m[10]; n[2] = m[4] * m[9] - m[5] * m[8];
    n[3] = m[2] * m[9] - m[1] * m[10]; n[4] = m[0] * m[10] - m[2] * m[8]; n[5] = m[1] * m[8] - m[0] * m[9];
    n[6] = m[1] * m[6] - m[2] * m[5]; n[7] = m[2] * m[4] - m[0] * m[6]; n[8] = m[0] * m[5] - m[1] * m[4];
    this.flip = m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0; this.sgn = this.flip ? -127 : 127;
  }
  /** Following shapes are placed in this frame until end(). Rotation order YXZ, like the rest of the game. */
  at(x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const m = this.M;
    this.stack.push(m.slice());
    const cy = cos(ry), s_y = sin(ry), cx = cos(rx), s_x = sin(rx), cz = cos(rz), s_z = sin(rz);
    const r0 = (cy * cz + s_y * s_x * s_z) * sx, r1 = (s_y * s_x * cz - cy * s_z) * sy, r2 = s_y * cx * sz;
    const r4 = cx * s_z * sx, r5 = cx * cz * sy, r6 = -s_x * sz;
    const r8 = (cy * s_x * s_z - s_y * cz) * sx, r9 = (s_y * s_z + cy * s_x * cz) * sy, r10 = cy * cx * sz;
    for (let i = 0; i < 12; i += 4) {
      const a = m[i], b = m[i + 1], c = m[i + 2], d = m[i + 3];
      m[i] = a * r0 + b * r4 + c * r8; m[i + 1] = a * r1 + b * r5 + c * r9; m[i + 2] = a * r2 + b * r6 + c * r10; m[i + 3] = a * x + b * y + c * z + d;
    }
    this._normal();
    return this;
  }
  end() { this.M.set(this.stack.pop()); this._normal(); return this; }

  // ---------------------------------------------------------------- state
  /** Surface and tint for the following shapes. gloss < 1 makes it shinier than the surface normally is. */
  m(layer, color = '#fff', gloss = 1) {
    this.L = LAYER[layer]; const c = rgb(color);
    this.c0 = b8(c[0]); this.c1 = b8(c[1]); this.c2 = b8(c[2]); this.c3 = b8(gloss);
    this.uo = (this.uo + 0.377) % 1.9; this.vo = (this.vo + 0.613) % 1.7;
    return this;
  }
  v(x, y, z, nx, ny, nz, u, w) {
    const k = this.n++, m = this.M, q = this.N, p = this.pos, k3 = k * 3, k4 = k * 4;
    p[k3] = m[0] * x + m[1] * y + m[2] * z + m[3]; p[k3 + 1] = m[4] * x + m[5] * y + m[6] * z + m[7]; p[k3 + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
    const a = q[0] * nx + q[1] * ny + q[2] * nz, b = q[3] * nx + q[4] * ny + q[5] * nz, c = q[6] * nx + q[7] * ny + q[8] * nz, l = this.sgn / (Math.sqrt(a * a + b * b + c * c) || 1);
    this.nor[k4] = a * l; this.nor[k4 + 1] = b * l; this.nor[k4 + 2] = c * l;
    this.uv[k * 2] = u; this.uv[k * 2 + 1] = w;
    this.col[k4] = this.c0; this.col[k4 + 1] = this.c1; this.col[k4 + 2] = this.c2; this.col[k4 + 3] = this.c3;
    this.fx[k4] = this.L; this.fx[k4 + 1] = b8(this.ao); this.fx[k4 + 2] = b8(this.sway); this.fx[k4 + 3] = b8(this.glow);
    this.lit[k4] = this.lit[k4 + 1] = this.lit[k4 + 2] = 0; this.lit[k4 + 3] = 255;
    return k;
  }
  t(a, b, c) { const i = this.idx; if (this.flip) { i[this.ni++] = a; i[this.ni++] = c; i[this.ni++] = b; } else { i[this.ni++] = a; i[this.ni++] = b; i[this.ni++] = c; } }

  // ---------------------------------------------------------------- shapes
  _sides(n, min) { return this.lod === 1 ? n : Math.max(min, Math.round(n * this.lod)); }
  /** Four corners, counter-clockwise from the front. Without u0.. the UVs are in metres. */
  quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, u0, v0, u1, v1) {
    this.need(4, 6);
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = dx - ax, e2y = dy - ay, e2z = dz - az;
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    if (nx * nx + ny * ny + nz * nz < 1e-14) { const f1 = cx - bx, f2 = cy - by, f3 = cz - bz; nx = e1y * f3 - e1z * f2; ny = e1z * f1 - e1x * f3; nz = e1x * f2 - e1y * f1; }
    if (u0 === undefined) { u0 = this.uo; v0 = this.vo; u1 = u0 + Math.sqrt(e1x * e1x + e1y * e1y + e1z * e1z); v1 = v0 + Math.sqrt(e2x * e2x + e2y * e2y + e2z * e2z); }
    const a = this.v(ax, ay, az, nx, ny, nz, u0, v0); this.v(bx, by, bz, nx, ny, nz, u1, v0); this.v(cx, cy, cz, nx, ny, nz, u1, v1); this.v(dx, dy, dz, nx, ny, nz, u0, v1);
    this.t(a, a + 1, a + 2); this.t(a, a + 2, a + 3);
    return this;
  }
  tri(ax, ay, az, bx, by, bz, cx, cy, cz) {
    this.need(3, 3);
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, u = this.uo, w = this.vo, len = Math.hypot(e1x, e1y, e1z);
    const a = this.v(ax, ay, az, nx, ny, nz, u, w); this.v(bx, by, bz, nx, ny, nz, u + len, w); this.v(cx, cy, cz, nx, ny, nz, u + len / 2, w + Math.hypot(e2x, e2y, e2z));
    this.t(a, a + 1, a + 2);
    return this;
  }
  /** Box: x,z = centre, y = underside. faces: 1 front, 2 back, 4 left(+x), 8 right(-x), 16 top, 32 bottom. */
  box(x, y, z, w, h, d, faces = 63) {
    const a = x - w / 2, b = x + w / 2, c = y + h, e = z - d / 2, f = z + d / 2;
    if (faces & 1) this.quad(a, y, f, b, y, f, b, c, f, a, c, f);
    if (faces & 2) this.quad(b, y, e, a, y, e, a, c, e, b, c, e);
    if (faces & 4) this.quad(b, y, f, b, y, e, b, c, e, b, c, f);
    if (faces & 8) this.quad(a, y, e, a, y, f, a, c, f, a, c, e);
    if (faces & 16) this.quad(a, c, f, b, c, f, b, c, e, a, c, e);
    if (faces & 32) this.quad(a, y, e, b, y, e, b, y, f, a, y, f);
    return this;
  }
  /** Box with softened upper and front edges, for things seen close up. */
  cbox(x, y, z, w, h, d, r = 0.02) {
    const a = x - w / 2, b = x + w / 2, c = y + h, e = z - d / 2, f = z + d / 2;
    this.quad(a + r, y, f, b - r, y, f, b - r, c - r, f, a + r, c - r, f); this.quad(b - r, y, e, a + r, y, e, a + r, c - r, e, b - r, c - r, e);
    this.quad(b, y, f - r, b, y, e + r, b, c - r, e + r, b, c - r, f - r); this.quad(a, y, e + r, a, y, f - r, a, c - r, f - r, a, c - r, e + r);
    this.quad(a + r, c, f - r, b - r, c, f - r, b - r, c, e + r, a + r, c, e + r);
    this.quad(a + r, c - r, f, b - r, c - r, f, b - r, c, f - r, a + r, c, f - r); this.quad(b - r, c - r, e, a + r, c - r, e, a + r, c, e + r, b - r, c, e + r);
    this.quad(b, c - r, f - r, b, c - r, e + r, b - r, c, e + r, b - r, c, f - r); this.quad(a, c - r, e + r, a, c - r, f - r, a + r, c, f - r, a + r, c, e + r);
    this.quad(b - r, y, f, b, y, f - r, b, c - r, f - r, b - r, c - r, f); this.quad(a, y, f - r, a + r, y, f, a + r, c - r, f, a, c - r, f - r);
    this.quad(b, y, e + r, b - r, y, e, b - r, c - r, e, b, c - r, e + r); this.quad(a + r, y, e, a, y, e + r, a, c - r, e + r, a + r, c - r, e);
    return this;
  }
  /** Vertical wall split into a grid so shading can fade across it. Runs from (x0,z0) to (x1,z1); the face looks to the right-hand side seen from above when walking backwards, i.e. a wall from -x to +x faces +z. */
  wall(x0, z0, x1, z1, y0, y1, nu = 3, nv = 3) {
    const w = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / w, nz = (x1 - x0) / w, h = y1 - y0, b = this.n;
    this.need((nu + 1) * (nv + 1), nu * nv * 6);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const s = i / nu, r = j / nv; this.v(x0 + (x1 - x0) * s, y0 + h * r, z0 + (z1 - z0) * s, nx, 0, nz, this.uo + w * s, this.vo + h * r); }
    this._grid(b, nu, nv);
    return this;
  }
  /** Horizontal rectangle split into a grid. up = false faces down (ceilings). */
  slab(x0, z0, x1, z1, y, nu = 3, nv = 3, up = true) {
    const b = this.n, w = x1 - x0, d = z1 - z0;
    this.need((nu + 1) * (nv + 1), nu * nv * 6);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const s = i / nu, r = j / nv; this.v(x0 + w * s, y, up ? z1 - d * r : z0 + d * r, 0, up ? 1 : -1, 0, this.uo + w * s, this.vo + d * r); }
    this._grid(b, nu, nv);
    return this;
  }
  _grid(b, nu, nv) { const w = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = b + j * w + i; this.t(k, k + 1, k + w + 1); this.t(k, k + w + 1, k + w); } }

  /** Upright round shape. y = underside. */
  cyl(x, y, z, r0, r1, h, sides = 8, caps = 3) {
    sides = this._sides(sides, 4); if (this.lod < 1) caps &= 1;
    const b = this.n, sl = (r0 - r1) / h, R = Math.max(r0, r1);
    this.need((sides + 1) * 4, sides * 12);
    for (let i = 0; i <= sides; i++) { const a = (i / sides) * TAU, c = cos(a), s = sin(a), u = (i / sides) * TAU * R + this.uo; this.v(x + c * r0, y, z + s * r0, c, sl, s, u, this.vo); this.v(x + c * r1, y + h, z + s * r1, c, sl, s, u, this.vo + h); }
    for (let i = 0; i < sides; i++) { const o = b + i * 2; this.t(o, o + 1, o + 3); this.t(o, o + 3, o + 2); }
    if (caps & 1 && r1 > 1e-4) this.disc(x, y + h, z, r1, sides, true);
    if (caps & 2 && r0 > 1e-4) this.disc(x, y, z, r0, sides, false);
    return this;
  }
  disc(x, y, z, r, sides = 8, up = true, rz = r) {
    sides = this._sides(sides, 4);
    const b = this.n; this.need(sides, (sides - 2) * 3);
    for (let i = 0; i < sides; i++) { const a = (i / sides) * TAU; this.v(x + cos(a) * r, y, z + sin(a) * rz, 0, up ? 1 : -1, 0, this.uo + cos(a) * r, this.vo + sin(a) * rz); }
    for (let i = 1; i < sides - 1; i++) up ? this.t(b, b + i + 1, b + i) : this.t(b, b + i, b + i + 1);
    return this;
  }
  /** Round bar between two points. */
  bar(ax, ay, az, bx, by, bz, r = 0.03, sides = 5, r1 = r, caps = true) {
    sides = this._sides(sides, 3); caps = caps && this.lod === 1;
    let dx = bx - ax, dy = by - ay, dz = bz - az; const len = Math.hypot(dx, dy, dz); if (len < 1e-5) return this;
    dx /= len; dy /= len; dz /= len;
    // Two axes square to the bar.
    let ux, uy, uz; if (Math.abs(dy) < 0.9) { ux = dz; uy = 0; uz = -dx; } else { ux = 0; uy = -dz; uz = dy; }
    const l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
    const wx = uy * dz - uz * dy, wy = uz * dx - ux * dz, wz = ux * dy - uy * dx, b = this.n;
    this.need((sides + 1) * 2 + sides * 2, sides * 12);
    for (let i = 0; i <= sides; i++) { const a = (i / sides) * TAU, c = cos(a), s = sin(a), nx = ux * c + wx * s, ny = uy * c + wy * s, nz = uz * c + wz * s, u = (i / sides) * TAU * r + this.uo; this.v(ax + nx * r, ay + ny * r, az + nz * r, nx, ny, nz, u, this.vo); this.v(bx + nx * r1, by + ny * r1, bz + nz * r1, nx, ny, nz, u, this.vo + len); }
    for (let i = 0; i < sides; i++) { const o = b + i * 2; this.t(o, o + 1, o + 3); this.t(o, o + 3, o + 2); }
    if (caps) for (let k = 0; k < 2; k++) {
      const q = this.n, px = k ? bx : ax, py = k ? by : ay, pz = k ? bz : az, R = k ? r1 : r, sg = k ? 1 : -1;
      for (let i = 0; i < sides; i++) { const a = (i / sides) * TAU, c = cos(a) * R, s = sin(a) * R; this.v(px + ux * c + wx * s, py + uy * c + wy * s, pz + uz * c + wz * s, dx * sg, dy * sg, dz * sg, c + this.uo, s + this.vo); }
      for (let i = 1; i < sides - 1; i++) k ? this.t(q, q + i + 1, q + i) : this.t(q, q + i, q + i + 1);
    }
    return this;
  }
  /** Hanging wire between two points, `sag` metres deep in the middle. */
  wire(ax, ay, az, bx, by, bz, sag, r = 0.012, seg = 7) {
    for (let i = 0; i < seg; i++) { const a = i / seg, c = (i + 1) / seg, s0 = sag * 4 * a * (1 - a), s1 = sag * 4 * c * (1 - c); this.bar(ax + (bx - ax) * a, ay + (by - ay) * a - s0, az + (bz - az) * a, ax + (bx - ax) * c, ay + (by - ay) * c - s1, az + (bz - az) * c, r, 3, r, false); }
    return this;
  }
  /** Turned shape: profile is a flat list r0,y0, r1,y1, … from bottom to top. */
  lathe(x, y, z, prof, sides = 10, sx = 1, sz = 1) {
    sides = this._sides(sides, 5); if (this.lod < 0.6 && prof.length > 10) { const m = prof.length / 2, q = []; for (let i = 0; i < m; i++) if (i % 2 === 0 || i === m - 1) q.push(prof[i * 2], prof[i * 2 + 1]); prof = q; }
    const k = prof.length / 2, b = this.n; this.need(k * (sides + 1), (k - 1) * sides * 6);
    let len = this.vo;
    for (let j = 0; j < k; j++) {
      const r = prof[j * 2], h = prof[j * 2 + 1], j0 = Math.max(0, j - 1), j1 = Math.min(k - 1, j + 1);
      const dr = prof[j1 * 2] - prof[j0 * 2], dh = prof[j1 * 2 + 1] - prof[j0 * 2 + 1];
      if (j) len += Math.hypot(r - prof[j * 2 - 2], h - prof[j * 2 - 1]);
      for (let i = 0; i <= sides; i++) { const a = (i / sides) * TAU, c = cos(a), s = sin(a); this.v(x + c * r * sx, y + h, z + s * r * sz, c * dh, -dr, s * dh, this.uo + a * 0.16 * Math.max(1, r * 6), len); }
    }
    const w = sides + 1;
    for (let j = 0; j < k - 1; j++) for (let i = 0; i < sides; i++) { const o = b + j * w + i; this.t(o, o + w, o + w + 1); this.t(o, o + w + 1, o + 1); }
    return this;
  }
  /** Curved sheet: fn(u, v, out) fills out[0..2]. Normals follow the surface. UVs in metres, or a 0..1 rectangle when uv is given. */
  sheet(nu, nv, fn, uv, w = 1, h = 1) {
    const b = this.n, W = nu + 1, o = [0, 0, 0], P = new Float64Array(W * (nv + 1) * 3);
    this.need(W * (nv + 1), nu * nv * 6);
    for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { fn(i / nu, j / nv, o); P[k++] = o[0]; P[k++] = o[1]; P[k++] = o[2]; }
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const l = (j * W + Math.max(0, i - 1)) * 3, r = (j * W + Math.min(nu, i + 1)) * 3, d = (Math.max(0, j - 1) * W + i) * 3, u = (Math.min(nv, j + 1) * W + i) * 3, k = (j * W + i) * 3;
      const ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[u] - P[d], by = P[u + 1] - P[d + 1], bz = P[u + 2] - P[d + 2];
      const s = i / nu, t = j / nv;
      this.v(P[k], P[k + 1], P[k + 2], ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx, uv ? uv[0] + (uv[2] - uv[0]) * s : this.uo + s * w, uv ? uv[1] + (uv[3] - uv[1]) * t : this.vo + t * h);
    }
    this._grid(b, nu, nv);
    return this;
  }
  /** Round-ish lump, squashed by sx, sy, sz. y = centre. */
  ball(x, y, z, r, sides = 6, rings = 4, sx = 1, sy = 1, sz = 1) {
    sides = this._sides(sides, 4); rings = this._sides(rings, 3);
    const b = this.n, W = sides + 1; this.need(W * (rings + 1), sides * rings * 6);
    for (let j = 0; j <= rings; j++) { const p = (j / rings) * PI, sp = sin(p), cp = -cos(p); for (let i = 0; i <= sides; i++) { const a = (i / sides) * TAU, c = cos(a) * sp, s = sin(a) * sp; this.v(x + c * r * sx, y + cp * r * sy, z + s * r * sz, c / sx, cp / sy, s / sz, this.uo + a * r, this.vo + p * r); } }
    for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) { const o = b + j * W + i; if (j) this.t(o, o + W + 1, o + 1); if (j < rings - 1) this.t(o, o + W, o + W + 1); }
    return this;
  }
  /** Heap: a rounded cone with a wandering edge. */
  heap(x, y, z, r, h, sides = 9, rings = 3, rng = null, rz = r) {
    const b = this.n, W = sides + 1; this.need(W * (rings + 1), sides * rings * 6);
    const wob = []; for (let i = 0; i < sides; i++) wob.push(rng ? 0.88 + rng() * 0.24 : 1); wob.push(wob[0]);
    for (let j = 0; j <= rings; j++) { const t = j / rings, q = 1 - t, yy = h * (1 - Math.pow(q, 1.5)); for (let i = 0; i <= sides; i++) { const a = (i / sides) * TAU, c = cos(a), s = sin(a), k = q * (1 + (wob[i] - 1) * q); this.v(x + c * r * k, y + yy, z + s * rz * k, c * h, (r + rz) * 0.5 * (0.45 + t), s * h, this.uo + c * r * k, this.vo + s * rz * k); } }
    for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) { const o = b + j * W + i; this.t(o, o + W + 1, o + 1); if (j < rings - 1) this.t(o, o + W, o + W + 1); }
    return this;
  }
  /** Picture from the painted atlas on a flat rectangle facing +z. r = [u0, v0, u1, v1]. */
  pic(x, y, z, w, h, r) { return this.quad(x - w / 2, y, z, x + w / 2, y, z, x + w / 2, y + h, z, x - w / 2, y + h, z, r[0], r[1], r[2], r[3]); }
  /** Carton or packet: atlas picture on the front, its edge colours carried round the sides. */
  carton(x, y, z, w, h, d, r) {
    const a = x - w / 2, b = x + w / 2, c = y + h, e = z - d / 2, f = z + d / 2, um = r[0] + (r[2] - r[0]) * 0.12, vm = r[3] - (r[3] - r[1]) * 0.12;
    this.quad(a, y, f, b, y, f, b, c, f, a, c, f, r[0], r[1], r[2], r[3]);
    this.quad(b, y, f, b, y, e, b, c, e, b, c, f, um, r[1], um, r[3]); this.quad(a, y, e, a, y, f, a, c, f, a, c, e, um, r[1], um, r[3]);
    this.quad(a, c, f, b, c, f, b, c, e, a, c, e, r[0], vm, r[2], vm);
    return this;
  }
  /** Copies a finished template in. tint multiplies its colours. */
  stamp(T, x, y, z, ry = 0, s = 1, tint = null, rx = 0, rz = 0) {
    this.at(x, y, z, ry, rx, rz, s);
    this.need(T.n, T.ni);
    const b = this.n, m = this.M, q = this.N, c = tint ? rgb(tint) : null;
    for (let i = 0; i < T.n; i++) {
      const k = b + i, i3 = i * 3, k3 = k * 3, i4 = i * 4, k4 = k * 4, X = T.pos[i3], Y = T.pos[i3 + 1], Z = T.pos[i3 + 2], nx = T.nor[i4], ny = T.nor[i4 + 1], nz = T.nor[i4 + 2];
      this.pos[k3] = m[0] * X + m[1] * Y + m[2] * Z + m[3]; this.pos[k3 + 1] = m[4] * X + m[5] * Y + m[6] * Z + m[7]; this.pos[k3 + 2] = m[8] * X + m[9] * Y + m[10] * Z + m[11];
      const a = q[0] * nx + q[1] * ny + q[2] * nz, e = q[3] * nx + q[4] * ny + q[5] * nz, f = q[6] * nx + q[7] * ny + q[8] * nz, l = this.sgn / (Math.sqrt(a * a + e * e + f * f) || 1);
      this.nor[k4] = a * l; this.nor[k4 + 1] = e * l; this.nor[k4 + 2] = f * l;
      this.uv[k * 2] = T.uv[i * 2]; this.uv[k * 2 + 1] = T.uv[i * 2 + 1];
      // Templates mark the parts that take the tint with alpha-free white; painted parts keep their own colour.
      const tk = c && T.tinted[i];
      this.col[k4] = tk ? T.col[i4] * c[0] : T.col[i4]; this.col[k4 + 1] = tk ? T.col[i4 + 1] * c[1] : T.col[i4 + 1]; this.col[k4 + 2] = tk ? T.col[i4 + 2] * c[2] : T.col[i4 + 2]; this.col[k4 + 3] = T.col[i4 + 3];
      this.fx[k4] = T.fx[i4]; this.fx[k4 + 1] = T.fx[i4 + 1] * this.ao; this.fx[k4 + 2] = T.fx[i4 + 2]; this.fx[k4 + 3] = T.fx[i4 + 3];
      this.lit[k4] = this.lit[k4 + 1] = this.lit[k4 + 2] = 0; this.lit[k4 + 3] = 255;
    }
    this.n += T.n;
    for (let i = 0; i < T.ni; i += 3) this.t(b + T.idx[i], b + T.idx[i + 1], b + T.idx[i + 2]);
    return this.end();
  }

  /** Runs fn with this kit placed in another kit's current frame and shade. */
  borrow(from, fn) { const m = this.M.slice(), a = this.ao, w = this.sway; this.M.set(from.M); this._normal(); this.ao = from.ao; this.sway = from.sway; fn(this); this.M.set(m); this._normal(); this.ao = a; this.sway = w; return this; }

  // ---------------------------------------------------------------- finishing
  /** Compact copy as a template for stamp(). Vertices for which tintable(r,g,b) is true take the tint. */
  template() {
    const t = { n: this.n, ni: this.ni, pos: this.pos.slice(0, this.n * 3), nor: this.nor.slice(0, this.n * 4), uv: this.uv.slice(0, this.n * 2), col: this.col.slice(0, this.n * 4), fx: this.fx.slice(0, this.n * 4), lit: this.lit.slice(0, this.n * 4), idx: this.idx.slice(0, this.ni), tinted: new Uint8Array(this.n) };
    for (let i = 0; i < this.n; i++) { const c = t.col, k = i * 4; t.tinted[i] = Math.abs(c[k] - c[k + 1]) < 6 && Math.abs(c[k + 1] - c[k + 2]) < 6 && c[k] > 150 ? 1 : 0; }
    return t;
  }
  geometry() { return kitGeometry(this.n, this.ni, this); }
}

/** BufferGeometry from raw kit arrays (copied). */
export function kitGeometry(n, ni, s) {
  const g = new THREE.BufferGeometry(), A = THREE.BufferAttribute;
  g.setAttribute('position', new A(s.pos.slice(0, n * 3), 3)); g.setAttribute('normal', new A(s.nor.slice(0, n * 4), 4, true)); g.setAttribute('uv', new A(s.uv.slice(0, n * 2), 2));
  g.setAttribute('color', new A(s.col.slice(0, n * 4), 4, true)); g.setAttribute('fx', new A(s.fx.slice(0, n * 4), 4)); g.setAttribute('lit', new A(s.lit.slice(0, n * 4), 4, true));
  g.setIndex(new A(n > 65535 ? s.idx.slice(0, ni) : new Uint16Array(s.idx.subarray(0, ni)), 1));
  // Bounds from the vertices directly: cheaper than computing both a box and a sphere.
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; const p = s.pos;
  for (let i = 0; i < n * 3; i += 3) { if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1]; if (p[i + 2] < z0) z0 = p[i + 2]; if (p[i + 2] > z1) z1 = p[i + 2]; }
  g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}
