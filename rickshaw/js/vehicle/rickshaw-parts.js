// Shape tools for the rickshaw: bent panels, sweeps, lathes and rounded boxes,
// all merged into a few meshes. On top of position/normal/uv/colour every vertex
// carries aSurf (roughness, metalness, stiffness against dents, ambient light)
// and uv1 (its place in the painted atlas).

import * as THREE from 'three';
import { GeoBuilder } from '../render/geo.js';

const v = (a) => new THREE.Vector3(a[0], a[1], a[2]);

/**
 * A surface kind: roughness, metalness, stiffness (0 = crumples freely, 1 = never
 * bends) and the flat atlas patch it uses where no art is given: white, body, dark, trim, vinyl.
 */
const kinds = new Map();
export function surf(rough, metal = 0, stiff = 0.3, tone = 'white') {
  const k = `${rough}|${metal}|${stiff}|${tone}`;
  if (!kinds.has(k)) kinds.set(k, { rough, metal, stiff, tone });
  return kinds.get(k);
}

export class Parts extends GeoBuilder {
  /** art: the painted atlas (or null for models without one). */
  constructor(art = null) { super(); this.artAtlas = art; }

  _buf(key) { const b = super._buf(key); if (!b.art) { b.art = []; b.flat = this.artAtlas ? this.artAtlas.solid(key.tone) : [0, 0]; } return b; }
  _padArt(b) { while (b.art.length < b.n * 2) b.art.push(b.flat[0], b.flat[1]); }

  /** Runs fn twice, the second time mirrored left to right. fn(side) gets +1 or -1. */
  both(fn) { fn(1); this.push(new THREE.Matrix4().makeScale(-1, 1, 1)); fn(-1); return this.pop(); }
  /** Small detail made in fn is drawn only when the camera is near: its triangles go to the end of the index. */
  fine(fn) {
    if (this._fine) { fn(); return this; }
    this._fine = true; const at = new Map(); for (const [k, b] of this.bufs) at.set(k, b.idx.length);
    fn(); this._fine = false;
    for (const [k, b] of this.bufs) { const a = at.get(k) ?? 0; if (b.idx.length > a) (b.fine ||= []).push([a, b.idx.length]); }
    return this;
  }
  /** Mirrored frames turn triangles inside out: put the ones added since `from` right again. */
  _fix(b, from) { if (this.matrix.determinant() < 0) for (let i = from; i < b.idx.length; i += 3) { const t = b.idx[i + 1]; b.idx[i + 1] = b.idx[i + 2]; b.idx[i + 2] = t; } }
  quad(key, a, b, c, d, color, uv, m) { return this.matrix.determinant() < 0 ? super.quad(key, a, d, c, b, color, uv, m) : super.quad(key, a, b, c, d, color, uv, m); }
  tri(key, a, b, c, color, m) { return this.matrix.determinant() < 0 ? super.tri(key, a, c, b, color, m) : super.tri(key, a, b, c, color, m); }

  /**
   * A curved panel. fn(u, v) -> [x, y, z] with u to the right and v up, seen from the front.
   * o: { color, art: atlas region, artU: [u0,u1], artV: [v0,v1], size: [w,h] metres for the wear pattern, flip,
   *      back: { t, key, color, art } adds an inner face t metres behind plus closed edges, tint(u,v) -> rgb multiplier, artAt(u,v) -> own atlas place }
   */
  patch(key, fn, nu, nv, o = {}) {
    nu = Math.max(1, Math.round(nu)); nv = Math.max(1, Math.round(nv));
    const M = this.matrix, B = this._buf(key), base = B.n, col = this._col(o.color), e = 1e-3, i0 = B.idx.length;
    this._padArt(B);
    const [aw, ah] = o.size || [1, 1], [au0, au1] = o.artU || [0, 1], [av0, av1] = o.artV || [0, 1];
    const nm = new THREE.Matrix3().getNormalMatrix(M), P = [], N = [];
    const at = (s, t) => { const p = fn(s, t); return new THREE.Vector3(p[0], p[1], p[2]); };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv, p = at(s, t);
      const du = at(Math.min(1, s + e), t).sub(at(Math.max(0, s - e), t)), dv = at(s, Math.min(1, t + e)).sub(at(s, Math.max(0, t - e)));
      let n = du.cross(dv);
      if (n.lengthSq() < 1e-17) { // a pinched edge: take the direction from just inside
        const s1 = Math.min(0.97, Math.max(0.03, s)), t1 = Math.min(0.97, Math.max(0.03, t));
        n = at(s1 + e, t1).sub(at(s1 - e, t1)).cross(at(s1, t1 + e).sub(at(s1, t1 - e)));
      }
      if (o.flip) n.negate();
      if (n.lengthSq() < 1e-20) n.copy(N[N.length - 1] || new THREE.Vector3(0, 1, 0)); else n.normalize();
      P.push(p); N.push(n);
      const k = o.tint ? o.tint(s, t) : null, a = o.art ? (o.artAt ? o.art.uv(...o.artAt(s, t)) : o.art.uv(au0 + (au1 - au0) * s, av0 + (av1 - av0) * t)) : B.flat;
      const w = p.clone().applyMatrix4(M), m = n.clone().applyMatrix3(nm).normalize();
      B.pos.push(w.x, w.y, w.z); B.nor.push(m.x, m.y, m.z); B.uv.push(s * aw, t * ah); B.art.push(a[0], a[1]);
      B.col.push(col[0] * (k ? k[0] : 1), col[1] * (k ? k[1] : 1), col[2] * (k ? k[2] : 1));
    }
    const W = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * W + i, b = a + 1, c = b + W, d = a + W;
      if (o.flip) B.idx.push(a, c, b, a, d, c); else B.idx.push(a, b, c, a, c, d);
    }
    B.n += (nu + 1) * (nv + 1); this._fix(B, i0);
    if (o.back) {
      const bk = o.back, get = (i, j) => { const k = j * W + i; return [P[k], N[k]]; };
      const inner = (i, j) => { const [p, n] = get(i, j); return p.clone().addScaledVector(n, -bk.t); };
      // Inner face: same grid, reversed, half as fine.
      const st = bk.step || 1, bu = Math.ceil(nu / st), bv = Math.ceil(nv / st);
      const lerpAt = (s, t) => { const q = inner(Math.min(nu, Math.round(s * nu)), Math.min(nv, Math.round(t * nv))); return [q.x, q.y, q.z]; };
      const bb = this._buf(bk.key || key), b0 = bb.n, bi = bb.idx.length, c2 = this._col(bk.color ?? o.color); this._padArt(bb);
      for (let j = 0; j <= bv; j++) for (let i = 0; i <= bu; i++) {
        const gi = Math.min(nu, Math.round((i / bu) * nu)), gj = Math.min(nv, Math.round((j / bv) * nv)), q = lerpAt(i / bu, j / bv), n = get(gi, gj)[1];
        const w = v(q).applyMatrix4(M), m = n.clone().negate().applyMatrix3(nm).normalize(), a = bk.art ? bk.art.uv(1 - i / bu, j / bv) : bb.flat;
        bb.pos.push(w.x, w.y, w.z); bb.nor.push(m.x, m.y, m.z); bb.uv.push((i / bu) * aw, (j / bv) * ah); bb.art.push(a[0], a[1]); bb.col.push(c2[0], c2[1], c2[2]);
      }
      for (let j = 0; j < bv; j++) for (let i = 0; i < bu; i++) {
        const a = b0 + j * (bu + 1) + i, b = a + 1, c = b + bu + 1, d = a + bu + 1;
        if (o.flip) bb.idx.push(a, b, c, a, c, d); else bb.idx.push(a, c, b, a, d, c);
      }
      bb.n += (bu + 1) * (bv + 1); this._fix(bb, bi);
      // Closed edges.
      const ek = bk.key || key, edge = (list) => {
        for (let k = 0; k + 1 < list.length; k++) {
          const [a, na] = get(...list[k]), [b, nb] = get(...list[k + 1]), a2 = a.clone().addScaledVector(na, -bk.t), b2 = b.clone().addScaledVector(nb, -bk.t);
          const Q = o.flip ? [b, a, a2, b2] : [a, b, b2, a2];
          this.quad(ek, Q[1].toArray(), Q[0].toArray(), Q[3].toArray(), Q[2].toArray(), bk.rim ?? o.color);
        }
        this._padArt(this._buf(ek));
      };
      const line = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i));
      const sides = bk.edges ?? 'btlr';
      if (sides.includes('b')) edge(line(nu, (i) => [i, 0]));
      if (sides.includes('t')) edge(line(nu, (i) => [nu - i, nv]));
      if (sides.includes('r')) edge(line(nv, (i) => [nu, i]));
      if (sides.includes('l')) edge(line(nv, (i) => [0, nv - i]));
    }
    return this;
  }

  /**
   * Sweeps a cross-section along a path. path: [{ p, a, b }] where a and b are the
   * section's two axes. section: [[x along a, y along b], …], counter-clockwise
   * when looking along the path from behind. smooth: soft section corners.
   */
  sweep(key, path, section, { color, closed = false, loop = true, caps = !closed, smooth = true, tint } = {}) {
    const B = this._buf(key), M = this.matrix, nm = new THREE.Matrix3().getNormalMatrix(M), col = this._col(color), i0 = B.idx.length;
    this._padArt(B);
    const S = [];
    const cnt = section.length;
    for (let i = 0; i < cnt; i++) {
      const prev = section[(i - 1 + cnt) % cnt], cur = section[i], next = section[(i + 1) % cnt];
      const n1 = [cur[1] - prev[1], prev[0] - cur[0]], n2 = [next[1] - cur[1], cur[0] - next[0]], norm = (q) => { const l = Math.hypot(q[0], q[1]) || 1; return [q[0] / l, q[1] / l]; };
      const a = norm(n1), b = norm(n2);
      if (!loop && i === 0) S.push([cur, b]); else if (!loop && i === cnt - 1) S.push([cur, a]);
      else if (smooth) S.push([cur, norm([a[0] + b[0], a[1] + b[1]])]); else { S.push([cur, a]); S.push([cur, b]); }
    }
    if (loop) S.push(S.shift(), S[0]);
    if (loop && !smooth) { /* the list starts on a hard corner's second half, so pairs line up */ }
    const base = B.n, W = S.length, L = path.length;
    let run = 0;
    for (let i = 0; i < L + (closed ? 1 : 0); i++) {
      const F = path[i % L];
      if (i) run += F.p.distanceTo(path[(i - 1) % L].p);
      let along = 0;
      for (let k = 0; k < W; k++) {
        const [c, n] = S[k], p = F.p.clone().addScaledVector(F.a, c[0]).addScaledVector(F.b, c[1]).applyMatrix4(M), m = F.a.clone().multiplyScalar(n[0]).addScaledVector(F.b, n[1]).applyMatrix3(nm).normalize();
        if (k) along += Math.hypot(c[0] - S[k - 1][0][0], c[1] - S[k - 1][0][1]);
        const t = tint ? tint(i / L, k / W) : null;
        B.pos.push(p.x, p.y, p.z); B.nor.push(m.x, m.y, m.z); B.uv.push(along, run); B.art.push(B.flat[0], B.flat[1]); B.col.push(col[0] * (t ? t[0] : 1), col[1] * (t ? t[1] : 1), col[2] * (t ? t[2] : 1));
      }
    }
    B.n += (L + (closed ? 1 : 0)) * W;
    for (let i = 0; i < L - (closed ? 0 : 1); i++) for (let k = 0; k < W - 1; k++) {
      const a = base + i * W + k, b = a + 1, c = b + W, d = a + W;
      B.idx.push(a, b, c, a, c, d);
    }
    if (caps && loop) for (const end of [0, L - 1]) {
      const F = path[end], nx = path[end === 0 ? 1 : L - 2].p, n = F.p.clone().sub(nx).applyMatrix3(nm).normalize(), cb = B.n;
      for (const c of section) { const p = F.p.clone().addScaledVector(F.a, c[0]).addScaledVector(F.b, c[1]).applyMatrix4(M); B.pos.push(p.x, p.y, p.z); B.nor.push(n.x, n.y, n.z); B.uv.push(c[0], c[1]); B.art.push(B.flat[0], B.flat[1]); B.col.push(...col); }
      for (let k = 1; k < cnt - 1; k++) end === 0 ? B.idx.push(cb, cb + k + 1, cb + k) : B.idx.push(cb, cb + k, cb + k + 1);
      B.n += cnt;
    }
    this._fix(B, i0);
    return this;
  }

  /** Round pipe through points. r may be a function of 0..1. */
  pipe(key, pts, r = 0.015, sides = 8, { color, seg, closed = false, caps = true, tension = 0.5, tint } = {}) {
    const P = pts.map(v), curve = new THREE.CatmullRomCurve3(P, closed, tension === 0.5 ? 'centripetal' : 'catmullrom', tension);
    const n = Math.max(2, Math.round(seg ?? (pts.length === 2 ? 1 : pts.length * 5)));
    const fr = curve.computeFrenetFrames(n, closed), path = [];
    for (let i = 0; i < n + (closed ? 0 : 1); i++) { const k = typeof r === 'function' ? r(i / n) : 1; path.push({ p: curve.getPointAt(i / n), a: fr.normals[i].clone().multiplyScalar(k), b: fr.binormals[i].clone().multiplyScalar(k) }); }
    const R = typeof r === 'function' ? 1 : r;
    return this.sweep(key, path, ring(R, sides), { color, closed, caps, tint });
  }
  /** Straight round rod. */
  rod(key, a, b, r = 0.01, sides = 8, color, r1 = r) {
    const A = v(a), D = v(b).sub(A), q = new THREE.Quaternion().setFromUnitVectors(UP, D.clone().normalize());
    this.push(new THREE.Matrix4().compose(A, q, ONE)); this.lathe(key, [[0, 0], [r, 0], [r, 0], [r1, D.length()], [r1, D.length()], [0, D.length()]], sides, color); return this.pop();
  }

  /** Turned shape around local Y. profile: [[radius, y], …] upwards on the outside; repeat a point for a hard edge. */
  lathe(key, profile, sides = 16, color, { a0 = 0, a1 = Math.PI * 2, tint } = {}) {
    const B = this._buf(key), M = this.matrix, nm = new THREE.Matrix3().getNormalMatrix(M), col = this._col(color);
    this._padArt(B);
    const i0 = B.idx.length, n = profile.length, same = (i, j) => Math.abs(profile[i][0] - profile[j][0]) + Math.abs(profile[i][1] - profile[j][1]) < 1e-7, base = B.n, t = new THREE.Vector3();
    let len = 0;
    for (let i = 0; i < n; i++) {
      const lo = i > 0 && !same(i, i - 1) ? i - 1 : i, hi = i < n - 1 && !same(i, i + 1) ? i + 1 : i;
      let nr = profile[hi][1] - profile[lo][1], ny = profile[lo][0] - profile[hi][0]; const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l;
      if (i) len += Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]);
      const k = tint ? tint(i / (n - 1), profile[i]) : null;
      for (let s = 0; s <= sides; s++) {
        const a = a0 + ((a1 - a0) * s) / sides, c = Math.cos(a), d = Math.sin(a);
        t.set(c * profile[i][0], profile[i][1], d * profile[i][0]).applyMatrix4(M); B.pos.push(t.x, t.y, t.z);
        t.set(c * nr, ny, d * nr).applyMatrix3(nm).normalize(); B.nor.push(t.x, t.y, t.z);
        B.uv.push(a * Math.max(profile[i][0], 0.01), len); B.art.push(B.flat[0], B.flat[1]); B.col.push(col[0] * (k ? k[0] : 1), col[1] * (k ? k[1] : 1), col[2] * (k ? k[2] : 1));
      }
    }
    const W = sides + 1;
    for (let i = 0; i < n - 1; i++) {
      if (same(i, i + 1)) continue;
      for (let s = 0; s < sides; s++) { const a = base + i * W + s, b = a + 1, c = b + W, d = a + W; if (profile[i][0] > 1e-6) B.idx.push(a, c, b); if (profile[i + 1][0] > 1e-6) B.idx.push(a, d, c); }
    }
    B.n += n * W; this._fix(B, i0);
    return this;
  }

  /** Box with rounded edges, centred on its matrix. seg = bevel steps. */
  rbox(key, w, h, d, r, m, color, seg = 1) {
    if (m) this.push(m);
    const H = [w / 2, h / 2, d / 2], lines = (x) => { const o = []; for (let i = 0; i <= seg; i++) o.push(-x + (r * i) / seg); for (let i = seg; i >= 0; i--) o.push(x - (r * i) / seg); return o; };
    const B = this._buf(key), M = this.matrix, nm = new THREE.Matrix3().getNormalMatrix(M), col = this._col(color), p = new THREE.Vector3(), q = new THREE.Vector3(), t = new THREE.Vector3(), i0 = B.idx.length;
    this._padArt(B);
    for (let ax = 0; ax < 3; ax++) for (const sgn of [1, -1]) {
      const u = (ax + 1) % 3, w2 = (ax + 2) % 3, U = lines(H[u]), W = lines(H[w2]), base = B.n;
      for (const b of W) for (const a of U) {
        const c = [0, 0, 0]; c[ax] = sgn * H[ax]; c[u] = a; c[w2] = b;
        q.set(...c.map((x, i) => Math.max(-(H[i] - r), Math.min(H[i] - r, x)))); p.set(...c).sub(q);
        if (p.lengthSq() < 1e-14) p.set(ax === 0 ? sgn : 0, ax === 1 ? sgn : 0, ax === 2 ? sgn : 0); p.normalize();
        t.copy(q).addScaledVector(p, r).applyMatrix4(M); B.pos.push(t.x, t.y, t.z);
        t.copy(p).applyMatrix3(nm).normalize(); B.nor.push(t.x, t.y, t.z);
        B.uv.push(a, b); B.art.push(B.flat[0], B.flat[1]); B.col.push(col[0], col[1], col[2]);
      }
      const N = U.length;
      for (let j = 0; j < W.length - 1; j++) for (let i = 0; i < N - 1; i++) { const a = base + j * N + i, b = a + 1, c = b + N, e = a + N; sgn > 0 ? B.idx.push(a, b, c, a, c, e) : B.idx.push(a, c, b, a, e, c); }
      B.n += U.length * W.length;
    }
    this._fix(B, i0);
    if (m) this.pop();
    return this;
  }
  /** Squashed ball. */
  ball(key, rx, ry, rz, m, color, w = 10, h = 7) { this.push(m); this.push(new THREE.Matrix4().makeScale(rx, ry, rz)); const pr = []; for (let i = 0; i <= h; i++) { const a = -Math.PI / 2 + (Math.PI * i) / h; pr.push([Math.max(0, Math.cos(a)), Math.sin(a)]); } this.lathe(key, pr, w, color); this.pop(); return this.pop(); }
  /** Bolt head with washer, pointing along local +Y. */
  bolt(key, m, r = 0.007, color) { this.push(m); this.fine(() => this.lathe(key, r < 0.0058 ? [[r * 1.25, 0], [r, r * 1.1], [0, r * 1.35]] : [[r * 1.6, r * 0.25], [r, r * 0.3], [r, r * 0.3], [r, r * 1.25], [r, r * 1.25], [0, r * 1.35]], 6, color)); return this.pop(); }

  /** Everything merged into one geometry with the extra attributes. */
  merged() {
    let n = 0, ni = 0;
    for (const b of this.bufs.values()) { this._padArt(b); n += b.n; ni += b.idx.length; }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), art = new Float32Array(n * 2), col = new Float32Array(n * 3), sf = new Float32Array(n * 4), idx = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let o = 0, io = 0; const late = [];
    for (const [key, b] of this.bufs) {
      pos.set(b.pos, o * 3); nor.set(b.nor, o * 3); uv.set(b.uv, o * 2); art.set(b.art, o * 2); col.set(b.col, o * 3);
      for (let i = 0; i < b.n; i++) { const k = (o + i) * 4; sf[k] = key.rough; sf[k + 1] = key.metal; sf[k + 2] = key.stiff; sf[k + 3] = 1; }
      let from = 0;
      for (const [a, e] of [...(b.fine || []), [b.idx.length, b.idx.length]]) { for (let i = from; i < a; i++) idx[io++] = b.idx[i] + o; for (let i = a; i < e; i++) late.push(b.idx[i] + o); from = e; }
      o += b.n;
    }
    const coarse = io; for (const i of late) idx[io++] = i;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('uv1', new THREE.BufferAttribute(art, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSurf', new THREE.BufferAttribute(sf, 4)); g.setAttribute('aDmg', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.coarse = coarse; // indices to draw from afar
    return g;
  }
}

const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);

/** Circle section for sweeps. */
export function ring(r, sides) { const o = []; for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2; o.push([Math.cos(a) * r, Math.sin(a) * r]); } return o; }

/** Smooth curve through [x, y] pairs with x rising: y at x. */
export function curve1(pts) {
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    const n = pts.length; if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (pts[i + 1][0] < x) i++;
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)], h = c[0] - b[0], t = (x - b[0]) / h;
    const m0 = ((c[1] - a[1]) / Math.max(1e-6, c[0] - a[0])) * h, m1 = ((d[1] - b[1]) / Math.max(1e-6, d[0] - b[0])) * h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[1] + (t3 - t2) * m1;
  };
}

/**
 * Soft ambient light per vertex: a few dozen rays against plain boxes that
 * stand in for the big parts, so the footwell and the space under the canopy are dark.
 * boxes: [x0, x1, y0, y1, z0, z1, how much light it lets through].
 */
export function bakeAO(geometries, boxes, rays = 24) {
  const dirs = [];
  for (let i = 0; i < rays; i++) { const y = 1 - ((i + 0.5) / rays) * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963; dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  const memo = new Map(), nb = boxes.length;
  for (const g of geometries) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, S = g.attributes.aSurf.array, n = g.attributes.position.count;
    for (let i = 0; i < n; i++) {
      const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], ox = P[i * 3] + nx * 0.02, oy = P[i * 3 + 1] + ny * 0.02, oz = P[i * 3 + 2] + nz * 0.02;
      const key = ((Math.round(ox * 80) + 512) * 1048576 + (Math.round(oy * 80) + 512) * 1024 + (Math.round(oz * 80) + 512)) * 64 + Math.round(nx * 1.5 + 1.5) * 16 + Math.round(ny * 1.5 + 1.5) * 4 + Math.round(nz * 1.5 + 1.5);
      let ao = memo.get(key);
      if (ao === undefined) {
        let sum = 0, w = 0;
        for (let d = 0; d < rays; d++) {
          const D = dirs[d], c = D[0] * nx + D[1] * ny + D[2] * nz; if (c <= 0.05) continue;
          let L = 1;
          const ix = 1 / (D[0] || 1e-6), iy = 1 / (D[1] || 1e-6), iz = 1 / (D[2] || 1e-6);
          for (let b = 0; b < nb; b++) {
            const q = boxes[b];
            let a0 = (q[0] - ox) * ix, a1 = (q[1] - ox) * ix, t0 = Math.min(a0, a1), t1 = Math.max(a0, a1);
            a0 = (q[2] - oy) * iy; a1 = (q[3] - oy) * iy; t0 = Math.max(t0, Math.min(a0, a1)); t1 = Math.min(t1, Math.max(a0, a1));
            a0 = (q[4] - oz) * iz; a1 = (q[5] - oz) * iz; t0 = Math.max(t0, Math.min(a0, a1)); t1 = Math.min(t1, Math.max(a0, a1));
            if (t1 > t0 && t0 > 0.004) { L *= q[6]; if (L < 0.05) break; }
          }
          // Ground under the rickshaw is in its own shade.
          if (D[1] < 0 && L > 0.05) { const t = -oy * iy, gx = Math.abs(ox + D[0] * t) - 0.62, gz = Math.abs(oz + D[2] * t) - 1.35, out = Math.max(gx, gz); L *= Math.max(0.12, Math.min(1, 0.15 + out * 1.1)); }
          sum += L * c; w += c;
        }
        ao = w ? Math.max(0.06, sum / w) : 1; memo.set(key, ao);
      }
      S[i * 4 + 3] = ao;
    }
    g.attributes.aSurf.needsUpdate = true;
  }
}
