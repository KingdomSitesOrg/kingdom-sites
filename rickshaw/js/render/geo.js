// GeoBuilder: collects simple shapes and merges them into one mesh per
// material, so a whole village chunk costs a handful of draw calls.
// UVs are always in metres; library materials already repeat to match.

import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Matrix3(), _c = new THREE.Color();

/** Matrix from position, rotation (radians, YXZ order) and scale. */
export function xf(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
}

class Buf {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; this.n = 0; }
}

export class GeoBuilder {
  constructor() { this.bufs = new Map(); this.stack = [new THREE.Matrix4()]; this.tint = [1, 1, 1]; }
  get matrix() { return this.stack[this.stack.length - 1]; }
  /** push(xf(...)) … pop(): everything between is placed relative to that frame. */
  push(m) { this.stack.push(new THREE.Matrix4().multiplyMatrices(this.matrix, m)); return this; }
  pop() { this.stack.pop(); return this; }
  /** Default vertex tint (linear or css colour) for following shapes. */
  color(c) { _c.set(c); this.tint = [_c.r, _c.g, _c.b]; return this; }
  _buf(mat) { let b = this.bufs.get(mat); if (!b) this.bufs.set(mat, (b = new Buf())); return b; }
  _col(c) { if (c === undefined || c === null) return this.tint; if (Array.isArray(c)) return c; _c.set(c); return [_c.r, _c.g, _c.b]; }
  _full(m) { return m ? _m.multiplyMatrices(this.matrix, m) : _m.copy(this.matrix); }

  /** Four corners counter-clockwise seen from the front. uv: [u0,v0,u1,v1] in metres, or null for automatic. */
  quad(mat, a, b, c, d, color, uv, m) {
    const B = this._buf(mat), M = this._full(m), base = B.n, col = this._col(color);
    const P = [a, b, c, d].map((p) => new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(M));
    const n = new THREE.Vector3().subVectors(P[1], P[0]).cross(new THREE.Vector3().subVectors(P[3], P[0]));
    if (n.lengthSq() < 1e-12) n.subVectors(P[2], P[1]).cross(new THREE.Vector3().subVectors(P[3], P[1]));
    n.normalize();
    const w = P[0].distanceTo(P[1]), h = P[1].distanceTo(P[2]);
    const [u0, v0, u1, v1] = uv || [0, 0, w, h];
    const UV = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    P.forEach((p, i) => { B.pos.push(p.x, p.y, p.z); B.nor.push(n.x, n.y, n.z); B.uv.push(UV[i][0], UV[i][1]); B.col.push(col[0], col[1], col[2]); });
    B.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); B.n += 4;
    return this;
  }
  /** Triangle, counter-clockwise from the front. */
  tri(mat, a, b, c, color, m) {
    const B = this._buf(mat), M = this._full(m), base = B.n, col = this._col(color);
    const P = [a, b, c].map((p) => new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(M));
    const n = new THREE.Vector3().subVectors(P[1], P[0]).cross(new THREE.Vector3().subVectors(P[2], P[0])).normalize();
    const w = P[0].distanceTo(P[1]);
    const ex = new THREE.Vector3().subVectors(P[1], P[0]).normalize(), ey = new THREE.Vector3().crossVectors(n, ex);
    P.forEach((p) => { _v.subVectors(p, P[0]); B.pos.push(p.x, p.y, p.z); B.nor.push(n.x, n.y, n.z); B.uv.push(_v.dot(ex), _v.dot(ey)); B.col.push(col[0], col[1], col[2]); });
    B.idx.push(base, base + 1, base + 2); B.n += 3;
    void w;
    return this;
  }
  /** Box centred on its matrix (default origin). faces: subset of 'xXyYzZ' (lower case = negative side). */
  box(mat, w, h, d, m, color, faces = 'xXyYzZ') {
    const x = w / 2, y = h / 2, z = d / 2, mm = m ? m.clone() : undefined;
    if (faces.includes('Z')) this.quad(mat, [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], color, [0, 0, w, h], mm);
    if (faces.includes('z')) this.quad(mat, [x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], color, [0, 0, w, h], mm);
    if (faces.includes('X')) this.quad(mat, [x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], color, [0, 0, d, h], mm);
    if (faces.includes('x')) this.quad(mat, [-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], color, [0, 0, d, h], mm);
    if (faces.includes('Y')) this.quad(mat, [-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], color, [0, 0, w, d], mm);
    if (faces.includes('y')) this.quad(mat, [-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], color, [0, 0, w, d], mm);
    return this;
  }
  /** Upright cylinder or cone centred on its matrix. */
  cyl(mat, r0, r1, h, sides = 10, m, color, caps = true) {
    const B = this._buf(mat), M = this._full(m).clone(), col = this._col(color), base = B.n;
    _n.getNormalMatrix(M);
    const slope = (r0 - r1) / h;
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (let k = 0; k < 2; k++) {
        const r = k ? r1 : r0;
        _v.set(c * r, k ? h / 2 : -h / 2, s * r).applyMatrix4(M); B.pos.push(_v.x, _v.y, _v.z);
        _v.set(c, slope, s).applyMatrix3(_n).normalize(); B.nor.push(_v.x, _v.y, _v.z);
        B.uv.push((i / sides) * Math.PI * 2 * Math.max(r0, r1), k * h); B.col.push(col[0], col[1], col[2]);
      }
    }
    for (let i = 0; i < sides; i++) { const o = base + i * 2; B.idx.push(o, o + 1, o + 3, o, o + 3, o + 2); }
    B.n += (sides + 1) * 2;
    if (caps) for (let k = 0; k < 2; k++) {
      const r = k ? r1 : r0; if (r < 1e-4) continue;
      const cb = B.n; _v.set(0, k ? 1 : -1, 0).applyMatrix3(_n).normalize(); const nx = _v.x, ny = _v.y, nz = _v.z;
      for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2; _v.set(Math.cos(a) * r, k ? h / 2 : -h / 2, Math.sin(a) * r).applyMatrix4(M); B.pos.push(_v.x, _v.y, _v.z); B.nor.push(nx, ny, nz); B.uv.push(Math.cos(a) * r, Math.sin(a) * r); B.col.push(col[0], col[1], col[2]); }
      for (let i = 1; i < sides - 1; i++) k ? B.idx.push(cb, cb + i + 1, cb + i) : B.idx.push(cb, cb + i, cb + i + 1);
      B.n += sides;
    }
    return this;
  }
  /** Round bar between two points (poles, rails, bamboo). */
  bar(mat, a, b, r = 0.03, sides = 6, color, r1 = r) {
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), len = D.length();
    if (len < 1e-5) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.clone().divideScalar(len));
    return this.cyl(mat, r, r1, len, sides, new THREE.Matrix4().compose(A.addScaledVector(D, 0.5), q, new THREE.Vector3(1, 1, 1)), color);
  }
  /** Tube along a list of points, smooth normals. */
  tube(mat, points, r = 0.03, sides = 6, color, closed = false) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed);
    return this.add(mat, new THREE.TubeGeometry(curve, Math.max(4, points.length * 4), r, sides, closed), null, color, [curve.getLength(), Math.PI * 2 * r]);
  }
  /** Pitched roof (gable along local X). w,d = footprint incl. overhang, h = ridge height, t = thickness. */
  gable(mat, w, d, h, m, color, t = 0.05) {
    const x = w / 2, z = d / 2, L = Math.hypot(z, h), M = m ? m.clone() : undefined;
    this.quad(mat, [-x, 0, z], [x, 0, z], [x, h, 0], [-x, h, 0], color, [0, 0, w, L], M);
    this.quad(mat, [x, 0, -z], [-x, 0, -z], [-x, h, 0], [x, h, 0], color, [0, 0, w, L], M);
    this.quad(mat, [x, -t, z], [-x, -t, z], [-x, h - t, 0], [x, h - t, 0], color, [0, 0, w, L], M);
    this.quad(mat, [-x, -t, -z], [x, -t, -z], [x, h - t, 0], [-x, h - t, 0], color, [0, 0, w, L], M);
    this.quad(mat, [-x, -t, z], [x, -t, z], [x, 0, z], [-x, 0, z], color, null, M);
    this.quad(mat, [x, -t, -z], [-x, -t, -z], [-x, 0, -z], [x, 0, -z], color, null, M);
    return this;
  }
  /** Any BufferGeometry. uvScale multiplies its 0..1 UVs into metres. */
  add(mat, geometry, m, color, uvScale) {
    const B = this._buf(mat), M = this._full(m).clone(), base = B.n, g = geometry, P = g.attributes.position;
    if (!g.attributes.normal) g.computeVertexNormals();
    const N = g.attributes.normal, T = g.attributes.uv, K = g.attributes.color, col = this._col(color), [su, sv] = uvScale ? (Array.isArray(uvScale) ? uvScale : [uvScale, uvScale]) : [1, 1];
    _n.getNormalMatrix(M);
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(M); B.pos.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); B.nor.push(_v.x, _v.y, _v.z);
      B.uv.push(T ? T.getX(i) * su : 0, T ? T.getY(i) * sv : 0);
      if (K) B.col.push(K.getX(i) * col[0], K.getY(i) * col[1], K.getZ(i) * col[2]); else B.col.push(col[0], col[1], col[2]);
    }
    const flip = M.determinant() < 0;
    const ix = g.index ? g.index.array : null, cnt = ix ? ix.length : P.count;
    for (let i = 0; i < cnt; i += 3) { const a = base + (ix ? ix[i] : i), b = base + (ix ? ix[i + 1] : i + 1), c = base + (ix ? ix[i + 2] : i + 2); flip ? B.idx.push(a, c, b) : B.idx.push(a, b, c); }
    B.n += P.count;
    return this;
  }
  /** One BufferGeometry for a material (or null). */
  geometry(mat) {
    const b = this.bufs.get(mat);
    if (!b || !b.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.setIndex(b.n > 65535 ? new THREE.Uint32BufferAttribute(b.idx, 1) : new THREE.Uint16BufferAttribute(b.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
  /** Adds one mesh per material to `parent`. Returns the meshes. */
  build(parent, { cast = true, receive = true } = {}) {
    const out = [];
    for (const [mat, b] of this.bufs) {
      if (!b.n) continue;
      const mesh = new THREE.Mesh(this.geometry(mat), mat);
      mesh.castShadow = cast && mat.userData.noCast !== true; mesh.receiveShadow = receive;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh); out.push(mesh);
    }
    return out;
  }
  get triangles() { let t = 0; for (const b of this.bufs.values()) t += b.idx.length / 3; return t; }
}
