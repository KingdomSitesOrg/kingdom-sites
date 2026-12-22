// Tools shared by the city files: a quicker GeoBuilder that also writes the
// extra vertex data the facade, sign and decal shaders need, pooled instances
// for loose street props, and the system that topples or flings pieces of
// merged geometry when something drives into them.

import * as THREE from 'three';
import { GeoBuilder, xf } from '../render/geo.js';

export { xf };

const _m = new THREE.Matrix4(), _c = new THREE.Color();
const colours = new Map();
/** Linear [r,g,b] for a css colour, remembered. */
export function col(css) {
  let a = colours.get(css);
  if (!a) { _c.set(css); a = [_c.r, _c.g, _c.b]; colours.set(css, a); }
  return a;
}
export const shade = (c, k) => { const a = Array.isArray(c) ? c : col(c); return [a[0] * k, a[1] * k, a[2] * k]; };
export const mixc = (a, b, t) => { a = Array.isArray(a) ? a : col(a); b = Array.isArray(b) ? b : col(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

/** What a facade quad shows. Must match the switch in city-facade.js. */
export const K = { PLAIN: 0, WINDOW: 1, DOOR: 2, VENT: 3, GLASS: 4, SHOP: 5, SHUTTER: 6, LOUVER: 7, BRICK: 8, CONCRETE: 9, ROOF: 10, OPENING: 12, GATE: 13, PAVE: 14, KERB: 15 };

const P = new Float64Array(12);

export class CityBuilder extends GeoBuilder {
  /** M: { fac, sign, paint, cut, decal } and any library materials. */
  constructor(M) { super(); this.M = M; /** Set to 256 for buildings that are kept clean. */ this.care = 0; }
  _col(c) { return c === undefined || c === null ? this.tint : Array.isArray(c) ? c : col(c); }

  /** Same as GeoBuilder.quad without the temporary objects. */
  quad(mat, a, b, c, d, color, uv, m) {
    const B = this._buf(mat), e = (m ? _m.multiplyMatrices(this.matrix, m) : this.matrix).elements, k = this._col(color), base = B.n;
    const put = (p, o) => { const x = p[0], y = p[1], z = p[2]; P[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; };
    put(a, 0); put(b, 3); put(c, 6); put(d, 9);
    // The normal comes from the diagonals, so triangles pretending to be quads work too.
    const ux = P[6] - P[0], uy = P[7] - P[1], uz = P[8] - P[2], vx = P[9] - P[3], vy = P[10] - P[4], vz = P[11] - P[5];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    let u0, v0, u1, v1;
    if (uv) { u0 = uv[0]; v0 = uv[1]; u1 = uv[2]; v1 = uv[3]; } else { u0 = 0; v0 = 0; u1 = Math.hypot(P[3] - P[0], P[4] - P[1], P[5] - P[2]); v1 = Math.hypot(P[6] - P[3], P[7] - P[4], P[8] - P[5]); }
    for (let i = 0; i < 12; i += 3) { B.pos.push(P[i], P[i + 1], P[i + 2]); B.nor.push(nx, ny, nz); B.col.push(k[0], k[1], k[2]); }
    B.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    B.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); B.n += 4;
    return this;
  }
  /** Box between two corners. faces as in GeoBuilder.box. */
  bx(mat, x0, y0, z0, x1, y1, z1, color, faces = 'xXyYzZ', m) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    for (let i = 0; i < faces.length; i++) switch (faces.charCodeAt(i)) {
      case 90: this.quad(mat, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, [x0, y0, x1, y1], m); break; // Z
      case 122: this.quad(mat, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, [x0, y0, x0 + w, y1], m); break; // z
      case 88: this.quad(mat, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color, [z0, y0, z0 + d, y1], m); break; // X
      case 120: this.quad(mat, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, [z0, y0, z0 + d, y0 + h], m); break; // x
      case 89: this.quad(mat, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color, [x0, z0, x1, z1], m); break; // Y
      default: this.quad(mat, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color, [x0, z0, x1, z1], m); // y
    }
    return this;
  }
  box(mat, w, h, d, m, color, faces = 'xXyYzZ') { return this.bx(mat, -w / 2, -h / 2, -d / 2, w / 2, h / 2, d / 2, color, faces, m || undefined); }

  /** Thin round bar without end caps, unless it is thick enough for them to show. */
  bar(mat, a, b, r = 0.03, sides = 6, color, r1 = r) {
    const B = this._buf(mat), e = this.matrix.elements, k = this._col(color), base = B.n;
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const len = Math.hypot(dx, dy, dz); if (len < 1e-5) return this; dx /= len; dy /= len; dz /= len;
    sides = Math.min(sides, r < 0.03 ? 3 : r < 0.06 ? 4 : sides); // thin rods never show their corners
    // Two directions across the bar.
    const up = Math.abs(dy) < 0.9; let ux = up ? dz : 0, uy = up ? 0 : -dz, uz = up ? -dx : dy; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul; const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux;
    const cap = r >= 0.08;
    for (let i = 0; i <= sides; i++) {
      const t = (i / sides) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nx = ux * c + vx * s, ny = uy * c + vy * s, nz = uz * c + vz * s;
      for (let j = 0; j < 2; j++) { const p = j ? b : a, q = j ? r1 : r, x = p[0] + nx * q, y = p[1] + ny * q, z = p[2] + nz * q; B.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); B.nor.push(e[0] * nx + e[4] * ny + e[8] * nz, e[1] * nx + e[5] * ny + e[9] * nz, e[2] * nx + e[6] * ny + e[10] * nz); B.uv.push(t * r, j * len); B.col.push(k[0], k[1], k[2]); }
    }
    for (let i = 0; i < sides; i++) { const o = base + i * 2; B.idx.push(o, o + 2, o + 3, o, o + 3, o + 1); }
    if (cap) for (let i = 1; i < sides - 1; i++) B.idx.push(base + 1, base + i * 2 + 1, base + i * 2 + 3);
    B.n += (sides + 1) * 2;
    return this;
  }

  // ---------------------------------------------------------------- levels of detail inside one mesh
  _tail(list, fn) { // moves the triangles fn adds to another part of the index
    const at = new Map(); for (const [m, b] of this.bufs) at.set(m, b.idx.length);
    fn();
    for (const [m, b] of this.bufs) { const n = at.get(m) || 0; if (b.idx.length > n) { const t = b[list] ||= []; for (let i = n; i < b.idx.length; i++) t.push(b.idx[i]); b.idx.length = n; } }
    return this;
  }
  /** Small relief: left out far away and in shadows. */
  trim(fn) { return this._tail('idxT', fn); }
  /** Plain shapes that only cast the shadow; the mesh then casts nothing else. */
  caster(fn) { return this._tail('idxS', fn); }
  /** Drawn and also casting its real shape, in a mesh that otherwise uses caster shapes. */
  solid(fn) { const at = new Map(); for (const [m, b] of this.bufs) at.set(m, b.idx.length); fn(); for (const [m, b] of this.bufs) { const t = b.idxS ||= []; for (let i = at.get(m) || 0; i < b.idx.length; i++) t.push(b.idx[i]); } return this; }

  // ---------------------------------------------------------------- facade
  _facPad(B, k0, k1, k2, k3) {
    if (!B.loc) { B.loc = []; B.cel = []; }
    while (B.loc.length < B.n * 4) { B.loc.push(0, 0, 0, 0); B.cel.push(k0, k1, k2, k3); }
  }
  /** Plain surface of a given kind. top = metres below the nearest ledge (rain streaks start there). */
  fbx(kind, x0, y0, z0, x1, y1, z1, color, faces, top = 1.2, seed = 0) {
    const B = this._buf(this.M.fac); this._facPad(B, 0, 0, 9, 0);
    this.bx(this.M.fac, x0, y0, z0, x1, y1, z1, color, faces);
    this._facPad(B, kind, seed, top, this.care);
    return this;
  }
  fquad(kind, a, b, c, d, color, uv, top = 1.2, seed = 0, style = 0) {
    const B = this._buf(this.M.fac); this._facPad(B, 0, 0, 9, 0);
    this.quad(this.M.fac, a, b, c, d, color, uv);
    this._facPad(B, kind, seed, top, style + this.care);
    return this;
  }
  /** Runs fn, then marks everything it added to the facade material with one kind. */
  fkind(kind, fn, top = 1.5, seed = 0) { const B = this._buf(this.M.fac); this._facPad(B, 0, 0, 9, 0); fn(this.M.fac); this._facPad(B, kind, seed, top, this.care); return this; }
  /**
   * One facade cell on the plane z of the current frame, with an opening of half
   * size hw,hh centred on cx,cy. ledge = height of the ledge above it.
   */
  cell(kind, x0, y0, x1, y1, z, cx, cy, hw, hh, seed, style, color, ledge = y1, u0 = 0) {
    const B = this._buf(this.M.fac); this._facPad(B, 0, 0, 9, 0);
    this.quad(this.M.fac, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], color, [x0 + u0, y0, x1 + u0, y1]);
    B.loc.push(x0 - cx, y0 - cy, hw, hh, x1 - cx, y0 - cy, hw, hh, x1 - cx, y1 - cy, hw, hh, x0 - cx, y1 - cy, hw, hh);
    const lo = Math.max(0, ledge - y0), hi = Math.max(0, ledge - y1); style += this.care;
    B.cel.push(kind, seed, lo, style, kind, seed, lo, style, kind, seed, hi, style, kind, seed, hi, style);
    return this;
  }
  /** Blank wall panel with rain streaks from its top edge. */
  blank(x0, y0, x1, y1, z, color, seed = 0, ledge = y1, u0 = 0) { return this.cell(K.PLAIN, x0, y0, x1, y1, z, 0, 0, 0, 0, seed, 0, color, ledge, u0); }

  // ---------------------------------------------------------------- signs and cloth
  _fxPad(B, g = 0, w = 0, l = 0, s = 0) { if (!B.fx) B.fx = []; while (B.fx.length < B.n * 4) B.fx.push(g, w, l, s); }
  /**
   * Quad from the sign atlas. rect = [u0,v0,u1,v1]; turn = 1 rotates the art a
   * quarter so sideways-stored vertical signs stand up. glow: night brightness.
   */
  sign(rect, a, b, c, d, { glow = 0, layer = 0, seed = 0, color = [1, 1, 1], turn = 0, wave = null } = {}) {
    const mat = this.M.sign, B = this._buf(mat); this._fxPad(B);
    this.quad(mat, a, b, c, d, color, rect);
    if (turn) { const o = B.uv.length - 8, [u0, v0, u1, v1] = rect; B.uv[o] = u0; B.uv[o + 1] = v1; B.uv[o + 2] = u0; B.uv[o + 3] = v0; B.uv[o + 4] = u1; B.uv[o + 5] = v0; B.uv[o + 6] = u1; B.uv[o + 7] = v1; }
    for (let i = 0; i < 4; i++) B.fx.push(glow, wave ? wave[i] : 0, layer, seed);
    return this;
  }
  /** Anything added to the sign material by fn gets this glow (tubes, lamps, plain cloth). */
  lit(glow, fn, { seed = 0, wave = 0 } = {}) { const B = this._buf(this.M.sign); this._fxPad(B); const n0 = B.uv.length; fn(this.M.sign); const w = this.M.white; for (let i = n0; i < B.uv.length; i += 2) { B.uv[i] = w[0]; B.uv[i + 1] = w[1]; } this._fxPad(B, glow, wave, 0, seed); return this; }

  // ---------------------------------------------------------------- road decals
  /** Flat decal: kind (see city-facade.js), centre, half sizes, rotation. Heights come from hAt(x,z). */
  decal(kind, x, z, hx, hz, rot, hAt, { color = [1, 1, 1], seed = 0, power = 1, step = 0 } = {}) {
    const mat = this.M.decal, B = this._buf(mat), c = Math.cos(rot), s = Math.sin(rot);
    if (!B.loc) { B.loc = []; B.cel = []; }
    const nx = step ? Math.max(1, Math.ceil((hx * 2) / step)) : 1, nz = step ? Math.max(1, Math.ceil((hz * 2) / step)) : 1, base = B.n;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const lx = -hx + (2 * hx * i) / nx, lz = -hz + (2 * hz * j) / nz, wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      B.pos.push(wx, hAt(wx, wz), wz); B.nor.push(0, 1, 0); B.uv.push(lx, lz); B.col.push(color[0], color[1], color[2]); B.loc.push(lx, lz, hx, hz); B.cel.push(kind, seed, power, 0);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = base + j * (nx + 1) + i; B.idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); }
    B.n += (nx + 1) * (nz + 1);
    return this;
  }

  geometry(mat) {
    const B = this.bufs.get(mat);
    if (!B || !B.n) return null;
    const core = B.idx.length, trim = B.idxT?.length || 0, cast = B.idxS?.length || 0;
    if (trim) B.idx = B.idx.concat(B.idxT); if (cast) B.idx = B.idx.concat(B.idxS);
    const g = super.geometry(mat), kind = mat.userData.city;
    g.userData.core = core; g.userData.trim = trim; g.userData.cast = cast;
    if (kind === 'facade') this._facPad(B, 0, 0, 9, 0);
    if (kind === 'facade' || kind === 'decal') { g.setAttribute('loc', new THREE.Float32BufferAttribute(B.loc, 4)); g.setAttribute('cel', new THREE.Float32BufferAttribute(B.cel, 4)); }
    if (kind === 'sign') { this._fxPad(B); g.setAttribute('fx', new THREE.Float32BufferAttribute(B.fx, 4)); }
    return g;
  }

  // ---------------------------------------------------------------- pieces that can break off
  /** Remember how much has been written, to find a piece's vertices later. */
  mark() { const o = new Map(); for (const [m, b] of this.bufs) o.set(m, b.n); return o; }
  since(mark) { const out = []; for (const [mat, b] of this.bufs) { const v0 = mark.get(mat) || 0; if (b.n > v0) out.push({ mat, v0, v1: b.n }); } return out; }

  /** Builds the meshes and hands each registered piece its mesh. */
  finish(parent, pieces = [], opts = {}) {
    const meshes = super.build(parent, opts); for (const m of meshes) ranges(m, opts.trimDist ?? 120, opts.castDist ?? 1e9);
    const byMat = new Map(meshes.map((m) => [m.material, m]));
    for (const p of pieces) for (const part of p.parts) part.mesh = byMat.get(part.mat);
    return meshes;
  }
}

/** Draws only the parts of a mesh's index that matter for the distance and for shadows. */
function ranges(mesh, trimDist, castDist) {
  const g = mesh.geometry, { core, trim, cast } = g.userData;
  g.computeBoundingBox();
  const dist = (cam) => g.boundingBox.distanceToPoint(cam.position);
  if (trim || cast) mesh.onBeforeRender = (r, sc, cam) => { g.setDrawRange(0, trim && dist(cam) < trimDist ? core + trim : core); };
  if (trim || cast || castDist < 1e8) mesh.onBeforeShadow = (r, o, cam) => { if (dist(cam) > castDist) g.setDrawRange(0, 0); else if (cast) g.setDrawRange(core + trim, cast); else g.setDrawRange(0, core); };
  if (!trim && !cast && castDist < 1e8) mesh.onBeforeRender = () => { g.setDrawRange(0, Infinity); };
}

/**
 * Instanced street props. Every frame the visible ones are copied to the front
 * of the instance buffer, so one draw call covers the whole town.
 */
export class Pool {
  constructor(ctx, name, geometry, material, { max = 160, dist = 110, cast = true, radius = 1.6 } = {}) {
    this.ctx = ctx; this.items = []; this.max = max; this.dist = dist; this.radius = radius;
    const mesh = this.mesh = new THREE.InstancedMesh(geometry, material, max);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.castShadow = cast; mesh.receiveShadow = true; mesh.count = 0; mesh.visible = false; mesh.name = `city:${name}`; mesh.matrixAutoUpdate = false;
    ctx.scene.add(mesh);
  }
  /** item: { m: Matrix4, c: [r,g,b] }. */
  add(m, c = [1, 1, 1]) { const it = { m, c }; this.items.push(it); return it; }
  remove(it) { const i = this.items.indexOf(it); if (i >= 0) { this.items[i] = this.items[this.items.length - 1]; this.items.pop(); } }
  update(px, py, pz, fx, fz) {
    const { items, mesh, max } = this, D = this.dist * this.dist, A = mesh.instanceMatrix.array, C = mesh.instanceColor.array, near = this.radius + 9;
    let n = 0;
    for (let i = 0; i < items.length && n < max; i++) {
      const e = items[i].m.elements, dx = e[12] - px, dz = e[14] - pz, d2 = dx * dx + dz * dz;
      if (d2 > D) continue;
      // Behind the camera only the close ones matter, for their shadows.
      if (d2 > near * near && dx * fx + dz * fz < -this.radius) continue;
      const o = n * 16;
      for (let k = 0; k < 16; k++) A[o + k] = e[k];
      const c = items[i].c; C[n * 3] = c[0]; C[n * 3 + 1] = c[1]; C[n * 3 + 2] = c[2];
      n++;
    }
    mesh.count = n; mesh.visible = n > 0;
    if (n) {
      mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, n * 16); mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.clearUpdateRanges(); mesh.instanceColor.addUpdateRange(0, n * 3); mesh.instanceColor.needsUpdate = true;
    }
  }
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _ax = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

/**
 * Pieces of merged chunk geometry that fall over or fly off when hit. The
 * vertices are moved on the CPU for the second or two it takes, so standing
 * scenery costs no extra draw calls.
 */
export function createToppler(ctx) {
  const live = [];
  const write = (f) => {
    for (const p of f.parts) {
      const pa = p.mesh.geometry.attributes.position, na = p.mesh.geometry.attributes.normal, n = p.v1 - p.v0;
      for (let i = 0; i < n; i++) {
        _v.set(p.pos[i * 3] - f.x, p.pos[i * 3 + 1] - f.y, p.pos[i * 3 + 2] - f.z).applyQuaternion(_q);
        const o = (p.v0 + i) * 3; pa.array[o] = _v.x + f.px; pa.array[o + 1] = _v.y + f.py; pa.array[o + 2] = _v.z + f.pz;
        _v.set(p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2]).applyQuaternion(_q);
        na.array[o] = _v.x; na.array[o + 1] = _v.y; na.array[o + 2] = _v.z;
      }
      pa.addUpdateRange(p.v0 * 3, n * 3); na.addUpdateRange(p.v0 * 3, n * 3); pa.needsUpdate = na.needsUpdate = true;
    }
  };
  return {
    /**
     * piece: { parts, x, y, z (pivot on the ground), h (height), mode: 'topple' | 'fling', onMove(quat, x, y, z) }
     * vel: the vehicle's velocity at impact.
     */
    start(piece, vel) {
      if (piece.done) return;
      piece.done = true;
      const parts = piece.parts.filter((p) => p.mesh);
      for (const p of parts) { const g = p.mesh.geometry.attributes; p.pos = g.position.array.slice(p.v0 * 3, p.v1 * 3); p.nor = g.normal.array.slice(p.v0 * 3, p.v1 * 3); }
      const sp = Math.hypot(vel.x, vel.z) || 1, dx = vel.x / sp, dz = vel.z / sp;
      const f = { ...piece, parts, px: piece.x, py: piece.y, pz: piece.z, ax: dz, az: -dx, a: 0.03, w: Math.min(3.2, (sp / Math.max(piece.h, 1)) * 0.55), t: 0, bounces: 0 };
      if (piece.mode === 'fling') Object.assign(f, { vx: vel.x * 0.75, vz: vel.z * 0.75, vy: 2.2 + sp * 0.17, w: 3 + sp * 0.4, ground: piece.y });
      live.push(f);
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const f = live[i];
        f.t += dt;
        let done = f.t > 6;
        if (f.mode === 'fling') {
          f.vy -= 9.81 * dt; f.px += f.vx * dt; f.py += f.vy * dt; f.pz += f.vz * dt; f.a += f.w * dt;
          const g = ctx.terrain.height(f.px, f.pz) + 0.12;
          if (f.py < g) { f.py = g; f.vy = Math.abs(f.vy) * 0.28; f.vx *= 0.55; f.vz *= 0.55; f.w *= 0.45; if (++f.bounces > 4) { f.a = Math.round(f.a / (Math.PI / 2) + 0.01) * (Math.PI / 2); done = true; } }
        } else {
          // An inverted pendulum: slow to start, fast at the end, with one small bounce.
          f.w += (13.5 / Math.max(f.h, 1.2)) * Math.sin(f.a) * dt; f.a += f.w * dt;
          const end = 1.52;
          if (f.a > end) { f.a = end; if (f.w > 0.35 && f.bounces++ < 3) f.w *= -0.22; else done = true; }
        }
        _q.setFromAxisAngle(_ax.set(f.ax, 0, f.az), f.a);
        write(f);
        f.onMove?.(_q, f.px, f.py, f.pz);
        if (done) { for (const p of f.parts) p.pos = p.nor = null; live.splice(i, 1); }
      }
    },
    /** Forget pieces whose chunk is going away. */
    drop(pieces) { for (let i = live.length - 1; i >= 0; i--) if (pieces.some((p) => p.x === live[i].x && p.z === live[i].z)) live.splice(i, 1); },
  };
}

/** Moves a point that was attached to a toppling piece. */
export function swing(q, px, py, pz, piece, ax, ay, az, out) { return out.copy(_w.set(ax - piece.x, ay - piece.y, az - piece.z).applyQuaternion(q)).add(_v.set(px, py, pz)); }

export function yawMatrix(x, y, z, rot, s = 1, tilt = 0) { _q2.setFromAxisAngle(Y, rot); if (tilt) _q2.multiply(_q.setFromAxisAngle(_ax.set(0, 0, 1), tilt)); return new THREE.Matrix4().compose(_v.set(x, y, z), _q2, _w.set(s, s, s)); }
