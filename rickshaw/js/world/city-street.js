// The streets of the town: raised pavements and kerbs, junction surfacing, the
// planted median of the two avenues, crossings, lamps and cable poles, and all
// the things that live on a Bangladeshi footpath.

import * as THREE from 'three';
import { makeRng, hash, clamp, smooth } from '../core/util.js';
import { K, xf, col, shade, mixc } from './city-kit.js';
import { D, CUT, cutUV } from './city-facade.js';
import { pole, HOLD } from './city-lines.js';
import { laundry, plant } from './city-buildings.js';

const CONC = col('#a29c8f'), STEEL = col('#7f8587'), RUST = col('#6e4028'), WOOD = col('#7a5a3a'), LEAF = [1, 1, 1], BARK = col('#6a5a48');
const RISE = 1.7, KERB = 0.13;
export const LAMP = ['#ffcf94', '#ffd6a4', '#e4ecff'];

// ------------------------------------------------------------------ the plan
export function createTown(ctx) {
  const L = ctx.layout, X = [], Z = [];
  for (let i = 0; i < 5; i++) { X.push(L.nodes[`c${i}0`].x); Z.push(L.nodes[`c0${i}`].z); }
  const major = (i) => i === 2, hw = (i) => L.ROAD[major(i) ? 'city' : 'cityst'].hw, pw = (i) => (major(i) ? 3.6 : 2.4) + 1.2;
  const R = 4, RB = 14.4, IS = L.roundabout, cx = X[2], cz = Z[2];
  const near = (A, v) => { let b = 0; for (let i = 1; i < 5; i++) if (Math.abs(A[i] - v) < Math.abs(A[b] - v)) b = i; return b; };
  /** Road surface level carried sideways on to the pavements, without steps at corners. */
  const level = (x, z) => {
    const i = near(X, x), j = near(Z, z), a = Math.max(Math.abs(x - X[i]) - hw(i), 0) + 0.3, b = Math.max(Math.abs(z - Z[j]) - hw(j), 0) + 0.3;
    const wa = 1 / (a * a), wb = 1 / (b * b); return (wa * L.lowland(X[i], clamp(z, Z[0] - 8, Z[4] + 8)) + wb * L.lowland(clamp(x, X[0] - 8, X[4] + 8), Z[j])) / (wa + wb) + RISE;
  };
  const top = (x, z) => level(x, z) + KERB;

  // --- kerb line, as short segments with an inner end for the paving
  const segs = new Map(), key = (x, z) => ctx.chunks.CHUNK && Math.floor((x + L.HALF) / 128) * 1000 + Math.floor((z + L.HALF) / 128);
  const emit = (pts, st, paint, seed) => {
    let u = 0;
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1], len = Math.hypot(b.x - a.x, b.z - a.z); if (len < 0.01) continue;
      const q = key((a.x + b.x) / 2, (a.z + b.z) / 2); if (!segs.has(q)) segs.set(q, []);
      segs.get(q).push({ a, b, u0: u, u1: u + len, st, paint, seed: seed + k * 0.013, h: hash(Math.round(a.x * 10), Math.round(a.z * 10), 7) }); u += len;
    }
  };
  const side = (px, pz, dx, dz, nx, nz, len, w, t0, t1, clampIn0, clampIn1) => { // points along a straight kerb
    const out = [], n = Math.max(1, Math.round((len - t0 - t1) / 2.7));
    for (let i = 0; i <= n; i++) { const t = t0 + ((len - t0 - t1) * i) / n, ti = clamp(t, clampIn0, len - clampIn1); out.push({ x: px + dx * t, z: pz + dz * t, ix: px + dx * ti + nx * w, iz: pz + dz * ti + nz * w, nx, nz }); }
    return out;
  };
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x0 = X[i] + hw(i), x1 = X[i + 1] - hw(i + 1), z0 = Z[j] + hw(j), z1 = Z[j + 1] - hw(j + 1), W = x1 - x0, H = z1 - z0;
    const S = [[x0, z0, 1, 0, 0, 1, W, pw(j)], [x1, z0, 0, 1, -1, 0, H, pw(i + 1)], [x1, z1, -1, 0, 0, -1, W, pw(j + 1)], [x0, z1, 0, -1, 1, 0, H, pw(i)]];
    const node = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], cut = node.map(([a, b]) => (a === 2 && b === 2 ? Math.sqrt(RB * RB - 49) - 7 : R));
    let loop = [];
    for (let k = 0; k < 4; k++) {
      const [px, pz, dx, dz, nx, nz, len, w] = S[k], w0 = S[(k + 3) % 4][7], w1 = S[(k + 1) % 4][7];
      loop.push(...side(px, pz, dx, dz, nx, nz, len, w, cut[k], cut[(k + 1) % 4], w0, w1));
      // Corner at the end of this side: u points back along it, v along the next one.
      const c = (k + 1) % 4, P = [px + dx * len, pz + dz * len], u = [-dx, -dz], v = [nx, nz], big = node[c][0] === 2 && node[c][1] === 2, ix = P[0] + v[0] * w + u[0] * w1, iz = P[1] + v[1] * w + u[1] * w1;
      for (let t = 1; t < 5; t++) {
        let x, z, mx, mz;
        if (big) { const a0 = Math.asin(7 / RB), a = a0 + ((Math.PI / 2 - 2 * a0) * t) / 5; mx = u[0] * Math.cos(a) + v[0] * Math.sin(a); mz = u[1] * Math.cos(a) + v[1] * Math.sin(a); x = cx + mx * RB; z = cz + mz * RB; }
        else { const a = (Math.PI / 2) * (t / 5); mx = v[0] * Math.cos(a) + u[0] * Math.sin(a); mz = v[1] * Math.cos(a) + u[1] * Math.sin(a); x = P[0] + (u[0] + v[0]) * R - mx * R; z = P[1] + (u[1] + v[1]) * R - mz * R; }
        loop.push({ x, z, ix, iz, nx: mx, nz: mz });
      }
    }
    loop.push({ ...loop[0] }); emit(loop, Math.floor(hash(i, j, 3) * 4), Math.floor(hash(i, j, 4) * 3), hash(i, j, 5));
    loop = null;
  }
  // Outer edge of the ring streets, open where the country roads come in.
  const E = [X[0] - hw(0), X[4] + hw(4), Z[0] - hw(0), Z[4] + hw(4)], w = pw(0), outer = (px, pz, dx, dz, nx, nz, len, mid, gap) => { const f = (t0, t1) => emit(side(px, pz, dx, dz, nx, nz, len, w, t0, len - t1, -99, -99), 0, 0, px * 0.01 + pz * 0.013); f(-w, mid - gap); f(mid + gap, len + w); };
  outer(E[0], E[2], 0, 1, -1, 0, E[3] - E[2], cz - E[2], 8.4); outer(E[1], E[3], 0, -1, 1, 0, E[3] - E[2], E[3] - cz, 8.4); outer(E[1], E[2], -1, 0, 0, -1, E[1] - E[0], E[1] - cx, 7.4); outer(E[0], E[3], 1, 0, 0, 1, E[1] - E[0], cx - E[0], 7.4);

  // --- medians
  const medians = [];
  for (const [id, a, b] of [['x02', 0, 1], ['x12', 0, 2], ['x22', 2, 0], ['x32', 0, 1], ['z20', 0, 1], ['z21', 0, 2], ['z22', 2, 0], ['z23', 0, 1]]) {
    const r = L.road[id], s0 = a === 2 ? 20.5 : 13, s1 = r.length - (b === 2 ? 20.5 : 13); medians.push({ road: r, s0, s1: 49 }, { road: r, s0: 60, s1 });
  }

  // --- cable poles with street lamps
  const poles = [];
  for (const r of L.roads) {
    if (!r.type.startsWith('city')) continue;
    const big = r.type === 'city', sd = big ? -1 : r.id[0] === 'x' ? (Number(r.id[2]) % 2 ? 1 : -1) : Number(r.id[1]) % 2 ? 1 : -1; let prev = null;
    for (const s of [17.5, 42.5, 67.5, 92.5]) {
      const p = L.along(r, s, sd * (r.hw + 0.5)), n = poles.length, P = { id: n, road: r, side: sd, s, type: 'town', x: p.x, z: p.z, y: top(p.x, p.z), rot: p.rot, lean: (hash(n, 14) - 0.5) * 0.05, tr: hash(n, 16) < 0.12, next: null, lamp: sd < 0 ? -1 : 1, lit: hash(n, 17) > 0.1, tone: hash(n, 18) < 0.72 ? 0 : 2 };
      if (prev) prev.next = P; poles.push(P); prev = P;
    }
    // Carry the line across the junction on to the same street's next block.
    r._first = poles[poles.length - 4]; r._last = prev;
  }
  for (const r of L.roads) { if (!r.type.startsWith('city')) continue; const k = r.id[0], i = +r.id[1], j = +r.id[2], nx = L.road[k === 'x' ? `x${i + 1}${j}` : `z${i}${j + 1}`]; if (nx && nx._first.side === r._last.side) r._last.next = nx._first; }
  for (const r of L.roads) { delete r._first; delete r._last; }

  const inIsland = (x, z) => Math.hypot(x - IS.x, z - IS.z);
  /**
   * Height of the raised footway, median or traffic island at a point, or null
   * on the carriageway and outside the town. Kerbs are ramped over 20 cm so a
   * wheel climbs them.
   */
  const groundY = (x, z) => {
    if (x < E[0] - w || x > E[1] + w || z < E[2] - w || z > E[3] + w) return null;
    const i = near(X, x), j = near(Z, z), dx = Math.abs(x - X[i]) - hw(i), dz = Math.abs(z - Z[j]) - hw(j), ri = inIsland(x, z);
    if (ri < RB) return ri < IS.r + 0.2 ? level(x, z) + 0.25 : null;
    if (dx <= 0 || dz <= 0) {
      if ((dx <= 0 && major(i) && Math.abs(x - X[2]) < 0.55 && dz > 8) || (dz <= 0 && major(j) && Math.abs(z - Z[2]) < 0.55 && dx > 8)) {
        const along = dx <= 0 ? z - Z[0] : x - X[0], q = along % 110; if (q > 49 && q < 60) return null;
        return level(x, z) + 0.17 * smooth(0, 0.2, 0.55 - Math.abs(dx <= 0 ? x - X[2] : z - Z[2]));
      }
      return null;
    }
    // Outside the ring streets the footway stops at the open mouths of the country roads.
    if ((x < X[0] || x > X[4]) && Math.abs(z - Z[2]) < 8.4) return null; if ((z < Z[0] || z > Z[4]) && Math.abs(x - X[2]) < 7.4) return null;
    let d = Math.min(dx, dz); if (dx > pw(i) && dz > pw(j)) return null;
    if (dx < R && dz < R) d = R - Math.hypot(R - dx, R - dz);
    return d <= 0 ? null : level(x, z) + KERB * smooth(0, 0.2, d);
  };
  return { X, Z, hw, pw, level, top, segs, key, medians, poles, groundY, KERB, bounds: E };
}

// ------------------------------------------------------------------ always-visible street surfaces
/** Kerbs and paving inside one chunk. */
export function paving(b, town, chunk) {
  const list = town.segs.get(chunk.cx * 1000 + chunk.cz); if (!list) return;
  const { top, level } = town, F = b.M.fac;
  for (const s of list) {
    const { a, b: e, h } = s, r = h, sunk = r < 0.05 ? 0.07 : 0, gone = r > 0.94, k = gone ? 0.10 : sunk;
    const ya = top(a.x, a.z) - k, yb = top(e.x, e.z) - k, wa = 0.16, A = [a.x + a.nx * wa, 0, a.z + a.nz * wa], B = [e.x + e.nx * wa, 0, e.z + e.nz * wa], c = [1, 1, 1], g = [ya - 0.32, yb - 0.32];
    b.fquad(K.KERB, [e.x, g[1], e.z], [a.x, g[0], a.z], [a.x, ya - 0.03, a.z], [e.x, yb - 0.03, e.z], c, [s.u1, 0, s.u0, 0.3], 1, s.seed, s.paint);
    const m = 0.035; b.fquad(K.KERB, [e.x, yb - 0.03, e.z], [a.x, ya - 0.03, a.z], [a.x + a.nx * m, ya, a.z + a.nz * m], [e.x + e.nx * m, yb, e.z + e.nz * m], c, [s.u1, 0.3, s.u0, 0.34], 1, s.seed, s.paint);
    b.fquad(K.KERB, [A[0], ya, A[2]], [B[0], yb, B[2]], [e.x + e.nx * m, yb, e.z + e.nz * m], [a.x + a.nx * m, ya, a.z + a.nz * m], c, [s.u0, 0.45, s.u1, 0.34], 1, s.seed, s.paint);
    const w = Math.hypot(a.ix - a.x, a.iz - a.z), ia = top(a.ix, a.iz) - 0.02, ib = top(e.ix, e.iz) - 0.02, dy = sunk ? 0.04 : 0;
    b.fquad(K.PAVE, [a.ix, ia, a.iz], [e.ix, ib, e.iz], [B[0], yb - 0.006 + dy, B[2]], [A[0], ya - 0.006 + dy, A[2]], TILE[Math.floor(s.seed * 7.7) % TILE.length], [s.u0, w, s.u1, 0.16], 1, s.seed, s.st);
    if (e.ix !== a.ix || e.iz !== a.iz) b.quad(F, [e.ix, ib - 0.5, e.iz], [a.ix, ia - 0.5, a.iz], [a.ix, ia, a.iz], [e.ix, ib, e.iz], CONC);
    void level;
  }
}
const TILE = ['#8f8a80', '#97897a', '#8a8579', '#9c8f7c'].map(col);

/** Kerb, soil and planting strip of the avenues; railings and trees are breakable. */
export function medianBase(b, town, chunk, L) {
  for (const m of town.medians) {
    const n = Math.round((m.s1 - m.s0) / 4), st = (m.s1 - m.s0) / n, W = 0.55, H = 0.18;
    for (let i = 0; i < n; i++) {
      const s0 = m.s0 + i * st, s1 = s0 + st, mid = L.along(m.road, (s0 + s1) / 2); if (!inChunk(chunk, mid.x, mid.z)) continue;
      const p = (s, lat, y) => { const q = L.along(m.road, s, lat); return [q.x, q.y + y, q.z]; };
      for (const e of [-1, 1]) { const a = e > 0 ? s0 : s1, c = e > 0 ? s1 : s0; b.fquad(K.KERB, p(a, e * W, -0.1), p(c, e * W, -0.1), p(c, e * (W - 0.03), H), p(a, e * (W - 0.03), H), [1, 1, 1], [a, 0, c, 0.3], 1, 0.3, 1); b.fquad(K.KERB, p(a, e * (W - 0.03), H), p(c, e * (W - 0.03), H), p(c, e * (W - 0.17), H), p(a, e * (W - 0.17), H), [1, 1, 1], [a, 0.3, c, 0.44], 1, 0.3, 1); }
      b.fquad(K.CONCRETE, p(s0, 0.38, H - 0.03), p(s1, 0.38, H - 0.03), p(s1, -0.38, H - 0.03), p(s0, -0.38, H - 0.03), [0.14, 0.095, 0.055], null, 9, 0.4);
      for (const [s, d, on] of [[s0, -1, i === 0], [s1, 1, i === n - 1]]) if (on) { const a = p(s, d * W, -0.1), c = p(s, -d * W, -0.1); b.fquad(K.KERB, a, c, p(s, -d * W, H), p(s, d * W, H), [1, 1, 1], [0, 0, 1.1, 0.3], 1, 0.1, 2); }
    }
  }
}
const inChunk = (c, x, z) => x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1;

/** One continuous sheet of asphalt over each junction, so the overlapping road ends do not show. */
export function junctions(ctx, town, chunk) {
  const { X, Z, hw } = town, L = ctx.layout;
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
    if (!inChunk(chunk, X[i], Z[j])) continue;
    const big = i === 2 && j === 2, hx = big ? 16 : hw(i) + 4.3, hz = big ? 16 : hw(j) + 4.3, nx = Math.ceil(hx / 0.9), nz = Math.ceil(hz / 0.9), pos = [], nor = [], road = [], ends = [], idx = [], w = nx + 1, main = i === 2 || j === 2;
    for (let b = 0; b <= nz; b++) for (let a = 0; a <= nx; a++) {
      const x = X[i] - hx + (2 * hx * a) / nx, z = Z[j] - hz + (2 * hz * b) / nz, ox = Math.abs(x - X[i]) < hw(i) + 1.45, oz = Math.abs(z - Z[j]) < hw(j) + 1.45, yv = L.lowland(X[i], z) + RISE, yh = L.lowland(x, Z[j]) + RISE;
      let y = ox && oz ? Math.max(yv, yh) : ox ? yv : oz ? yh : (yv + yh) / 2;
      if (Math.hypot(x - X[i], z - Z[j]) > 9 && town.groundY(x, z) !== null && town.groundY(x + Math.sign(X[i] - x) * 0.6, z + Math.sign(Z[j] - z) * 0.6) !== null) y -= 0.5; // tucked under the footway
      pos.push(x, y + 0.063, z); nor.push(0, 1, 0); road.push(x - X[i] + 45, z, 60, main ? 4 : 5); ends.push(9);
    }
    for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) { const k = b * w + a; idx.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('road', new THREE.Float32BufferAttribute(road, 4)); g.setAttribute('ends', new THREE.Float32BufferAttribute(ends, 1)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, ctx.roads.material); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = -49; chunk.group.add(m);
  }
}

/** Poles stand in the always-visible layer; their wires belong to the near one and are looked up when a pole falls. */
export function townPoles(b, town, chunk, pieces, lines) {
  for (const P of town.poles) {
    if (!inChunk(chunk, P.x, P.z)) continue;
    const r = makeRng(P.id * 331 + 7), mk = b.mark(), c = Math.cos(P.rot), s = Math.sin(P.rot);
    b.push(xf(P.x, P.y, P.z, P.rot, 0, -P.lean)); b.solid(() => b.fkind(K.CONCRETE, (mat) => pole(b, 'town', r, { lamp: P.lit ? P.lamp : 0, transformer: P.tr, mat }), 6, 0.2)); b.pop();
    const light = P.lit ? chunk.light({ x: P.x + P.lamp * 1.6 * c, y: P.y + 6.95, z: P.z - P.lamp * 1.6 * s, color: LAMP[P.tone], power: 3, halo: 1.05, range: 17 }) : null;
    lines.fell(chunk, b, pieces, P, mk, { *[Symbol.iterator]() { if (P.spans) yield* P.spans; } }, holdsOf(P), light);
  }
}
const EXTRA = [[0.1, 6.95, 0.1], [-0.12, 6.7, 0.05], [0.14, 6.45, -0.08], [0, 6.2, 0.12]];
const holdsOf = (P) => { const c = Math.cos(P.rot), s = Math.sin(P.rot); return [...HOLD.town, ...EXTRA].map(([x, y, z]) => [P.x + x * c + z * s + P.lean * y * c, P.y + y, P.z - x * s + z * c - P.lean * y * s]); };

/** Mains, telephone and internet cables: the tangle overhead. */
export function townWires(w, wm, town, chunk, plans, segs) {
  const mine = [];
  for (const P of town.poles) if (inChunk(chunk, P.x, P.z)) mine.push(P);
  for (const P of mine) {
    const r = makeRng(P.id * 77 + 3), H = holdsOf(P); P.spans ||= new Set();
    const own = (Q, i, wire, end) => { const rec = { i, wire, end, mesh: wm }; (Q.spans ||= new Set()).add(rec); chunk.onDispose(() => Q.spans.delete(rec)); };
    if (P.next) {
      const T = holdsOf(P.next), d = Math.hypot(P.x - P.next.x, P.z - P.next.z);
      for (let i = 0; i < 4; i++) { const q = w.add(H[i], T[i], d * d * 0.0006 * r.range(0.8, 1.4), 0.014, undefined, segs); own(P, i, q, 'a'); own(P.next, i, q, 'b'); }
      const n = r.int(3, 6); for (let k = 0; k < n; k++) { const i = 4 + (k % 4), q = w.add(H[i], T[4 + r.int(0, 3)], r.range(0.25, 1.15), r.range(0.018, 0.05), undefined, segs); own(P, i, q, 'a'); own(P.next, i, q, 'b'); }
    }
    // Service drops to the nearest house fronts.
    const near = plans.filter((S) => (S.lot.x - P.x) ** 2 + (S.lot.z - P.z) ** 2 < 26 * 26 && !S.inner).slice(0, 4);
    for (const S of near) { const [x, z] = S.at(r.range(-S.hx * 0.7, S.hx * 0.7), S.hz + 0.15), y = S.base + Math.min(S.H - 0.4, S.gh + r.range(0.1, 2)), i = 4 + r.int(0, 3), q = w.add(H[i], [x, y, z], r.range(0.2, 0.8), r.range(0.012, 0.022), undefined, segs); own(P, i, q, 'a'); }
  }
}

// ------------------------------------------------------------------ near clutter
export function tree(b, x, y, z, r, s = 1, kind = 0) {
  const H = (kind === 1 ? 3.0 : 2.7) * s, P = b.M.paint, lean = r.range(-0.15, 0.15), top = [x + lean, y + H * 0.6, z], bark = shade(BARK, r.range(0.7, 1.1)); b.bar(P, [x, y - 0.3, z], top, 0.075 * s, 6, bark, 0.05 * s);
  const M = b.M.cut, uv = cutUV(r.pick([CUT.LEAF, CUT.LEAF2, CUT.LEAF])), n = kind === 1 ? 16 : 24, cx = x + lean, cy = y + H * (kind === 1 ? 0.62 : 0.9), B = b._buf(M), dust = shade(r.pick([[0.86, 0.84, 0.72], [0.78, 0.8, 0.66], [0.92, 0.86, 0.68]]), r.range(0.62, 0.82));
  // A few main limbs, then clumps of leaves around their ends.
  const limbs = []; if (kind !== 1) for (let i = 0; i < 4; i++) { const a = i * 1.7 + r() * 0.8, d = r.range(0.3, 0.55) * s, e = [cx + Math.cos(a) * d, cy + r.range(-0.1, 0.45) * s, z + Math.sin(a) * d]; limbs.push(e); b.bar(P, top, e, 0.034 * s, 4, bark, 0.014 * s); }
  for (let i = 0; i < n; i++) {
    const t = i / n, a = i * 2.4 + r() * 0.5; let px, py, pz;
    if (kind === 1) { const rad = (0.40 * (1 - t) + 0.06) * s; px = cx + Math.cos(a) * rad; pz = z + Math.sin(a) * rad; py = cy + t * 2.0 * s; }
    else { const l = limbs[i % 4], rad = r.range(0.15, 0.5) * s; px = l[0] + Math.cos(a) * rad; pz = l[2] + Math.sin(a) * rad; py = l[1] + r.range(-0.28, 0.38) * s; }
    const w = (kind === 1 ? 0.56 - 0.2 * t : r.range(0.46, 0.74)) * s, ya = a + r.range(-0.6, 0.6), tl = r.range(-0.7, 0.7), c = Math.cos(ya), q = Math.sin(ya), ct = Math.cos(tl), st = Math.sin(tl), v0 = B.n, k = r.range(0.62, 1.12);
    b.quad(M, [px - c * w, py - ct * w, pz + q * w - st * w], [px + c * w, py - ct * w, pz - q * w - st * w], [px + c * w, py + ct * w, pz - q * w + st * w], [px - c * w, py + ct * w, pz + q * w + st * w], shade(dust, k), uv);
    // Normals point out from the crown so it shades as one soft mass, dark underneath.
    for (let j = v0; j < B.n; j++) { const nx = B.pos[j * 3] - cx, ny = B.pos[j * 3 + 1] - cy + 0.2 * s, nz = B.pos[j * 3 + 2] - z, l = Math.hypot(nx, ny, nz) || 1; B.nor[j * 3] = nx / l; B.nor[j * 3 + 1] = ny / l; B.nor[j * 3 + 2] = nz / l; const g = 0.62 + 0.38 * smooth(-0.6 * s, 0.7 * s, ny); for (let m = 0; m < 3; m++) B.col[j * 3 + m] *= g; }
  }
}

function umbrella(b, x, y, z, r, cols) {
  const P = b.M.paint, h = r.range(2.05, 2.3), R = r.range(1.0, 1.25), a = r.range(-0.12, 0.12), tx = x + a * h; b.bar(P, [x, y, z], [tx, y + h, z], 0.02, 5, STEEL);
  for (let i = 0; i < 8; i++) { const a0 = (i / 8) * 6.2832, a1 = ((i + 1) / 8) * 6.2832, c = cols[i % cols.length], p0 = [tx + Math.cos(a0) * R, y + h - 0.32, z + Math.sin(a0) * R], p1 = [tx + Math.cos(a1) * R, y + h - 0.32, z + Math.sin(a1) * R], m0 = [tx + Math.cos(a0) * R * 0.55, y + h - 0.08, z + Math.sin(a0) * R * 0.55], m1 = [tx + Math.cos(a1) * R * 0.55, y + h - 0.08, z + Math.sin(a1) * R * 0.55], t = [tx, y + h + 0.05, z]; b.quad(P, p1, p0, m0, m1, c); b.tri(P, m1, m0, t, c); b.quad(P, p0, p1, m1, m0, shade(c, 0.45)); }
}

export function clutter(ctx, b, town, chunk, pieces, toppler, props, near) {
  const L = ctx.layout, { top, level } = town, P = b.M.paint, A = b.M.atlases;
  const piece = (x, y, z, h, mode, def, fn) => { const mk = b.mark(); fn(); const p = { parts: b.since(mk), x, y, z, h, mode }; pieces.push(p); chunk.collider({ x, z, y0: y - 0.6, y1: y + h, ...def, onBreak: (i) => { toppler.start(p, i.vel); ctx.fx?.debris?.({ pos: new THREE.Vector3(x, y + 0.7, z), vel: i.vel, mat: def.mat, count: def.bits || 7 }); } }); };

  // ---- median: railings, little trees, lamps
  for (const m of town.medians) {
    const n = Math.floor((m.s1 - m.s0 - 1.2) / 2.6), r = makeRng(m.road.index * 31 + Math.round(m.s0));
    for (let i = 0; i < n; i++) {
      const s = m.s0 + 0.9 + i * 2.6 + 1.3, p = L.along(m.road, s), dead = r() < 0.09, tr = i % 3 === 1, sd = r() * 1e6, x = p.x, z = p.z; if (!inChunk(chunk, x, z)) continue;
      const y = p.y + 0.15;
      if (!dead) piece(x, y, z, 0.95, 'fling', { hx: 0.05, hz: 1.25, rot: p.rot, mat: 'metal', breakable: 700 }, () => { const e = makeRng(sd); b.push(xf(x, y, z, p.rot, e.chance(0.12) ? e.range(-0.05, 0.05) : 0, e.range(-0.05, 0.05))); const c = e.chance(0.85) ? shade(col('#3f6a56'), e.range(0.7, 1.05)) : shade(RUST, 0.8); for (const u of [-1.3, 0]) { b.quad(b.M.cut, [0, 0.05, u + 1.3], [0, 0.05, u], [0, 0.95, u], [0, 0.95, u + 1.3], c, cutUV(CUT.SPEAR)); } b.bx(P, -0.03, -0.15, -1.33, 0.03, 0.98, -1.27, c); b.pop(); });
      if (tr) piece(x + (r() - 0.5) * 0.1, y, z, 2.6, 'topple', { r: 0.09, mat: 'tree', breakable: 1400 }, () => tree(b, x, y, z, makeRng(sd + 3), 0.85 + (sd % 7) * 0.03, sd % 2 < 1 ? 1 : 0));
      else { const e = makeRng(sd + 5); for (let k = 0; k < 2; k++) if (e() < near) { const q = L.along(m.road, s + e.range(-1.1, 1.1), e.range(-0.25, 0.25)); plant(b, q.x, y, q.z, e.range(0.5, 0.85), e, false); } }
    }
    for (const s of [28, 82]) { // twin-arm lamps
      if (s < m.s0 || s > m.s1) continue; const p = L.along(m.road, s), x = p.x, z = p.z, y = p.y + 0.12; if (!inChunk(chunk, x, z)) continue; const c = Math.cos(p.rot), q = Math.sin(p.rot), lights = [];
      const mk = b.mark(); b.push(xf(x, y, z, p.rot)); b.cyl(P, 0.10, 0.06, 7.8, 8, xf(0, 3.9, 0), col('#8f9693'), false); b.cyl(P, 0.15, 0.14, 0.7, 8, xf(0, 0.35, 0), col('#2f4a40')); for (const e of [-1, 1]) { b.bar(P, [0, 7.6, 0], [e * 1.9, 8.1, 0], 0.035, 5, col('#8f9693')); b.bx(P, e * 2 - 0.32, 8.06, -0.13, e * 2 + 0.32, 8.17, 0.13, col('#9aa09e')); b.lit(8, (k) => b.bx(k, e * 2 - 0.25, 8.04, -0.1, e * 2 + 0.25, 8.055, 0.1, col('#eef2ff'), 'y')); lights.push(chunk.light({ x: x + e * 2 * c, y: y + 8, z: z - e * 2 * q, color: '#eaf0ff', power: 3, halo: 1.1, range: 18 })); } b.pop();
      const pc = { parts: b.since(mk), x, y, z, h: 7.8, mode: 'topple' }; pieces.push(pc); chunk.collider({ x, z, r: 0.14, y0: y - 0.6, y1: y + 7.5, mat: 'metal', breakable: 4800, onBreak: (i) => { toppler.start(pc, i.vel); lights.forEach((l) => { l.off = true; }); ctx.fx?.sparks?.(new THREE.Vector3(x, y + 1, z), new THREE.Vector3(0, 1, 0), 18); } });
    }
  }

  // ---- cloth banners strung over the streets
  for (const rd of L.roads) {
    if (!rd.type.startsWith('city')) continue; const r = makeRng(rd.index * 53 + 9);
    for (const s0 of [24, 58, 88]) {
      const go = r.chance(rd.type === 'city' ? 0.4 : 0.36), s = s0 + r.range(-3, 3), id = r.int(33, 39), h = r.range(6.0, 6.8), w = Math.min(rd.hw * 1.1, 6), sag = r.range(0.2, 0.5), p = L.along(rd, s); if (!go || !inChunk(chunk, p.x, p.z)) continue;
      const W = rd.hw + 2.2, hh = w / 8; b.push(xf(p.x, p.y, p.z, p.rot)); for (const e of [-1, 1]) for (const k of [-1, 1]) b.bar(P, [e * W, h + 0.5 + k * 0.3, 0], [e * w / 2, h - sag + k * hh, 0], 0.012, 3, col('#c8c2b0'));
      const n = 6; for (const f of [1, -1]) for (let i = 0; i < n; i++) { const u = (q) => -w / 2 + (w * q) / n, y0 = (q) => h - sag - Math.sin((q / n) * Math.PI) * 0.10, R = A.shop(id), du = (R[2] - R[0]) / n, a = f > 0 ? i : n - i, c = f > 0 ? i + 1 : n - i - 1; b.sign([R[0] + du * i, R[1], R[0] + du * (i + 1), R[3]], [u(a), y0(a) - hh, f * 0.01], [u(c), y0(c) - hh, f * 0.01], [u(c), y0(c) + hh, f * 0.01], [u(a), y0(a) + hh, f * 0.01], { wave: f > 0 ? [0.09, 0.09, 0.01, 0.01] : null }); } b.pop();
    }
  }

  // ---- both footways of every street
  const kinds = (big) => ({ none: big ? 4.6 : 6.2, rickshaw: big ? 1.7 : 1.9, bikes: 1.5, tea: 0.85, fruit: 0.9, tree: big ? 2.6 : 0.9, mat: big ? 1.3 : 0.5, brolly: big ? 0.9 : 0.5, bin: 0.5, drums: 0.45, bricks: big ? 0.2 : 0.7, sand: big ? 0.1 : 0.4, sacks: 0.4 });
  for (const rd of L.roads) {
    if (!rd.type.startsWith('city')) continue; const big = rd.type === 'city', mid = L.along(rd, 55); if (Math.abs(mid.x - chunk.x) > 135 || Math.abs(mid.z - chunk.z) > 135) continue;
    for (const sd of [-1, 1]) for (let i = 0; i < 17; i++) {
      const r = makeRng(rd.index * 4096 + i * 17 + (sd > 0 ? 9000 : 0)), s = 13.5 + i * 5.1 + r.range(-0.7, 0.7), k = r.weighted(kinds(big)), lat = sd * (rd.hw + (big ? 0.85 : 0.75)), p = L.along(rd, s, lat), x = p.x, z = p.z;
      if (!inChunk(chunk, x, z) || k === 'none' || r() > near + 0.25) continue;
      if (town.poles.some((q) => q.road === rd && q.side === sd && Math.abs(q.s - s) < 1.5) || (town.keep || []).some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < q.r * q.r)) continue;
      const y = top(x, z), rot = p.rot, inR = sd < 0 ? rot + Math.PI / 2 : rot - Math.PI / 2; // facing the buildings
      const O = (a, l) => { const q = L.along(rd, s + a, lat + sd * l); return [q.x, top(q.x, q.z), q.z]; };
      if (k === 'rickshaw') { const n = big ? r.int(1, 3) : r.int(1, 2); for (let j = 0; j < n; j++) { const [a, h, c] = O(j * 1.25, r.range(0.5, 0.8)); props.place(chunk, 'rickshaw', a, h, c, inR + Math.PI + r.range(-0.35, 0.35) + (sd > 0 ? 0.5 : -0.5), r); } }
      else if (k === 'bikes') { const n = r.int(2, 4); for (let j = 0; j < n; j++) { const [a, h, c] = O(j * 0.82 - 1, r.range(0.25, 0.42)); props.place(chunk, 'bike', a, h, c, inR + r.range(-0.12, 0.12), r); } }
      else if (k === 'tea') { props.place(chunk, 'tea', x, y, z, rot + r.range(-0.15, 0.15), r); for (let j = 0; j < r.int(2, 4); j++) { const [a, h, c] = O(r.range(-1.3, 1.3), r.range(0.95, 1.4)); props.place(chunk, 'stool', a, h, c, r() * 3, r); } }
      else if (k === 'fruit') { props.place(chunk, 'fruit', x, y, z, rot + r.range(-0.2, 0.2) + (r.chance(0.5) ? Math.PI : 0), r); if (r.chance(0.5)) { const [a, h, c] = O(1.6, 0.4); props.place(chunk, 'crate', a, h, c, r() * 3, r); } }
      else if (k === 'tree') { piece(x, y, z, 2.4, 'topple', { r: 0.11, mat: 'tree', breakable: 2600 }, () => { tree(b, x, y, z, r, r.range(1.15, 1.75), 0); b.push(xf(x, y, z, rot)); for (let e = 0; e < 4; e++) { b.push(xf(0, 0, 0, e * Math.PI / 2)); b.fbx(K.BRICK, -0.55, -0.05, 0.45, 0.55, 0.22, 0.55, col('#a05a42'), 'zZY', 0.2, 0.2); b.pop(); } b.pop(); }); }
      else if (k === 'mat') { // goods spread on a plastic sheet
        piece(x, y, z, 0.35, 'fling', { hx: 0.6, hz: 0.95, rot, mat: 'cloth', breakable: 60, bits: 14 }, () => { b.push(xf(x, y, z, rot)); b.bx(P, -0.6, 0.004, -0.95, 0.6, 0.02, 0.95, shade(col(r.pick(['#2a62a0', '#7a8f2a', '#b8b0a0'])), 0.9), 'xXzZY'); const c0 = r.pick(['#b3262a', '#d8a01c', '#2e7a4c', '#c84a7a', '#d8d2c4', '#1f5a8c']); for (let j = 0; j < 22; j++) { const a = r.range(-0.48, 0.48), c = r.range(-0.8, 0.8), h = r.range(0.04, 0.16); b.box(P, r.range(0.12, 0.26), h, r.range(0.12, 0.3), xf(a, 0.02 + h / 2, c, r() * 3), shade(mixc(c0, r.pick(['#ffffff', '#3a3f4a', '#d8702a', '#1f5a8c', '#e0c23a']), r()), r.range(0.7, 1)), 'xXzZY'); } b.pop(); });
      } else if (k === 'brolly') { piece(x, y, z, 2.2, 'fling', { r: 0.4, mat: 'cloth', breakable: 120, bits: 10 }, () => { umbrella(b, x, y, z, r, r.pick([[col('#1b1c22')], [col('#b3262a'), col('#e0c23a'), col('#1f5a8c'), col('#2e7a4c')], [col('#c8c4b8'), col('#2a5a96')]])); b.push(xf(x, y, z, rot + r.range(-0.2, 0.2))); b.bx(P, -0.4, 0, -0.6, 0.25, 0.62, 0.5, shade(WOOD, r.range(0.8, 1.2)), 'xXzZY'); for (let j = 0; j < 9; j++) b.box(P, 0.13, r.range(0.05, 0.2), 0.13, xf(-0.3 + (j % 3) * 0.2, 0.68, -0.45 + Math.floor(j / 3) * 0.3), shade(col(r.pick(['#d8a01c', '#b3262a', '#d8d2c4', '#2e7a4c'])), r.range(0.8, 1.1)), 'xXzZY'); b.pop(); }); if (r.chance(0.7)) { const [a, h, c] = O(0.2, 0.75); props.place(chunk, 'stool', a, h, c, 0, r); } }
      else if (k === 'bin') { piece(x, y, z, 0.95, 'fling', { r: 0.28, mat: 'metal', breakable: 160 }, () => { b.push(xf(x, y, z, rot)); b.bar(P, [-0.3, 0, 0], [-0.3, 0.95, 0], 0.02, 5, STEEL); b.bar(P, [0.3, 0, 0], [0.3, 0.95, 0], 0.02, 5, STEEL); b.cyl(P, 0.17, 0.22, 0.58, 10, xf(0, 0.6, 0, 0, r.range(-0.3, 0.3)), shade(col(r.chance(0.5) ? '#1f7a4a' : '#c8601c'), 0.9)); b.pop(); }); b.decal(D.LITTER, x, z, 1.6, 1.2, rot, (a, c) => top(a, c) + 0.012, { seed: r(), power: 1.2 }); }
      else if (k === 'drums') { for (let j = 0; j < r.int(1, 3); j++) { const [a, h, c] = O(j * 0.62, r.range(0, 0.4)); props.place(chunk, 'drum', a, h, c, 0, r); } }
      else if (k === 'bricks') { const w0 = r.range(1.2, 2), h = r.range(0.5, 1.0); piece(x, y, z, h, 'fling', { hx: 0.42, hz: w0 / 2, rot, mat: 'brick', breakable: 5200, bits: 26 }, () => { b.push(xf(x, y, z, rot)); b.fbx(K.BRICK, -0.42, 0, -w0 / 2, 0.42, h, w0 / 2, col('#b0644a'), 'xXzZY', 3, r()); for (let j = 0; j < 7; j++) b.box(P, 0.25, 0.075, 0.12, xf(r.range(-0.4, 0.6), j < 4 ? h + 0.035 : 0.04, r.range(-w0 / 2, w0 / 2), r() * 3), shade(col('#a4583e'), r.range(0.7, 1.15)), 'xXzZY'); b.pop(); }); }
      else if (k === 'sand') { const cS = shade(col('#c9b894'), r.range(0.75, 1)); b.push(xf(x, y - 0.02, z, r() * 6)); const n = 10, R0 = r.range(0.6, 0.78), hh = r.range(0.32, 0.5); b.fkind(K.CONCRETE, (m) => { for (let j = 0; j < n; j++) { const a0 = (j / n) * 6.2832, a1 = ((j + 1) / n) * 6.2832, e0 = R0 * (0.85 + 0.25 * hash(j % n, i, 3)), e1 = R0 * (0.85 + 0.25 * hash((j + 1) % n, i, 3)); b.quad(m, [Math.cos(a1) * e1, 0, Math.sin(a1) * e1], [Math.cos(a0) * e0, 0, Math.sin(a0) * e0], [Math.cos(a0) * e0 * 0.4, hh * 0.8, Math.sin(a0) * e0 * 0.4], [Math.cos(a1) * e1 * 0.4, hh * 0.8, Math.sin(a1) * e1 * 0.4], cS); b.tri(m, [Math.cos(a1) * e1 * 0.4, hh * 0.8, Math.sin(a1) * e1 * 0.4], [Math.cos(a0) * e0 * 0.4, hh * 0.8, Math.sin(a0) * e0 * 0.4], [0, hh, 0], cS); } }, 9); b.pop(); chunk.collider({ x, z, r: R0 * 0.85, y0: y - 0.5, y1: y + hh, soft: 5, mat: 'hay' }); }
      else if (k === 'sacks') { piece(x, y, z, 0.7, 'fling', { hx: 0.4, hz: 0.6, rot, mat: 'cloth', breakable: 900, bits: 12 }, () => { b.push(xf(x, y, z, rot + r.range(-0.2, 0.2))); for (let j = 0; j < 6; j++) b.add(P, SACK, xf((j % 2) * 0.42 - 0.2, 0.13 + Math.floor(j / 2) * 0.22, r.range(-0.12, 0.12), r.range(-0.2, 0.2), 0, 0, 0.27, 0.13, 0.42), shade(col(r.pick(['#cfc7b2', '#b89a68', '#d8d6cc'])), r.range(0.8, 1.05))); b.pop(); }); }
    }
  }
  void level;
}
const SACK = (() => { const g = new THREE.SphereGeometry(1, 9, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.55); p.setXYZ(i, f(p.getX(i)), f(p.getY(i)) * 0.95, f(p.getZ(i))); } g.computeVertexNormals(); g.userData.shared = true; return g; })();

/** Paint and grime on the road, litter on the pavements, and pools of lamplight. */
export function decals(ctx, b, town, chunk, near) {
  const L = ctx.layout, { X, Z, hw, top } = town;
  for (const rd of L.roads) {
    if (!rd.type.startsWith('city')) continue; const mid = L.along(rd, 55); if (Math.abs(mid.x - chunk.x) > 140 || Math.abs(mid.z - chunk.z) > 140) continue;
    const big = rd.type === 'city', r = makeRng(rd.index * 911 + 5), road = (x, z) => { const q = L.along(rd, rd.id[0] === 'x' ? x - X[+rd.id[1]] : z - Z[+rd.id[2]]); return q.y + 0.062; };
    for (const end of [0, 1]) {
      const node = end ? rd.to : rd.from, ni = +node[1], nj = +node[2], cross = rd.id[0] === 'x' ? hw(ni) : hw(nj), round = node === 'c22', d = round ? 17.4 : cross + 5.6, s = end ? rd.length - d : d, main = big || ni === 2 || nj === 2;
      if (!main && r() < 0.5) continue; const p = L.along(rd, s); if (!inChunk(chunk, p.x, p.z)) continue;
      b.decal(D.ZEBRA, p.x, p.z, rd.hw - 0.25, 1.35, p.rot, road, { seed: r(), step: 3 });
      const q = L.along(rd, s + (end ? -2.5 : 2.5), (end ? -1 : 1) * rd.hw / 2); if (big || main) b.decal(D.STOP, q.x, q.z, rd.hw / 2 - 0.3, 0.17, p.rot, road, { seed: r() });
    }
    for (let i = 0; i < Math.round((big ? 22 : 17) * near); i++) { const s = r.range(9, 101), lat = r.range(-rd.hw + 0.8, rd.hw - 0.8), p = L.along(rd, s, lat), k = r(); const a = r.range(0.5, 2.3), c = r() , e = r(); if (!inChunk(chunk, p.x, p.z)) continue; b.decal(k < 0.55 ? D.STAIN : k < 0.72 ? D.PATCH : k < 0.80 ? D.WET : D.LITTER, p.x, p.z, a, k < 0.72 && k >= 0.55 ? a * 0.7 : a * (0.6 + 0.8 * c), p.rot + (k < 0.72 && k >= 0.55 ? 0 : e * 3), road, { color: k < 0.55 ? [0.045, 0.042, 0.038] : [0.075, 0.074, 0.072], seed: e, power: k < 0.55 ? 0.6 : 0.8, step: 1.4 }); }
    for (const s of [30, 77]) { const p = L.along(rd, s + r.range(-4, 4), r.range(-1, 1) * rd.hw * 0.4); if (inChunk(chunk, p.x, p.z)) b.decal(D.MANHOLE, p.x, p.z, 0.36, 0.36, 0, road, { seed: r() }); }
    for (const sd of [-1, 1]) for (let i = 0; i < 9; i++) { // pale dust banked along the gutters and tyre-swept thin in the lanes
      const p = L.along(rd, 11 + i * 11 + r.range(-3, 3), sd * (rd.hw - r.range(0.1, 0.7))), a = r.range(0.9, 1.7), c = r.range(4, 8), e = r(); if (inChunk(chunk, p.x, p.z)) b.decal(D.STAIN, p.x, p.z, a, c, p.rot, road, { color: [0.40, 0.33, 0.235], seed: e, power: 0.62, step: 2.2 });
    }
    for (const sd of [-1, 1]) for (let i = 0; i < Math.round(9 * near); i++) { // rubbish collects against the kerb
      const s = r.range(11, 99), gut = r() < 0.5, p = L.along(rd, s, sd * (gut ? rd.hw - 0.35 : rd.hw + r.range(0.5, 1.9))), pw = r.range(0.35, 0.9), a = r.range(0.8, 2.2), e = r(); if (!inChunk(chunk, p.x, p.z)) continue;
      b.decal(r() < 0.6 ? D.LITTER : D.STAIN, p.x, p.z, gut ? 0.33 : r.range(0.5, 1), a, p.rot, gut ? road : (x, z) => top(x, z) + 0.012, { seed: e, power: pw, color: [0.05, 0.043, 0.036], step: 1.4 });
    }
  }
  for (const P of town.poles) if (P.lit && inChunk(chunk, P.x, P.z)) { const c = Math.cos(P.rot), s = Math.sin(P.rot), x = P.x + P.lamp * 1.6 * c, z = P.z - P.lamp * 1.6 * s; b.decal(D.POOL, x, z, 8, 9, P.rot, (a, d) => town.level(a, d) + 0.17, { color: col(LAMP[P.tone]), power: 0.23, step: 4 }); }
}

/** Fixed street pieces: footbridge, bus stops, signals, police box, skips. */
export function furniture(ctx, b, town, chunk, pieces, toppler) {
  const L = ctx.layout, { X, Z, top } = town, P = b.M.paint, A = b.M.atlases;
  const breakAway = (x, y, z, h, mode, def, fn, lights) => { const mk = b.mark(); fn(); const p = { parts: b.since(mk), x, y, z, h, mode }; pieces.push(p); chunk.collider({ x, z, y0: y - 0.6, y1: y + h, ...def, onBreak: (i) => { toppler.start(p, i.vel); lights?.forEach((l) => { l.off = true; }); ctx.fx?.debris?.({ pos: new THREE.Vector3(x, y + 1, z), vel: i.vel, mat: def.mat, count: 12 }); } }); };

  for (const [id, s, sd] of BUS) { // shelters
    const rd = L.road[id], p = L.along(rd, s, sd * (rd.hw + 1.75)), x = p.x, z = p.z; if (!inChunk(chunk, x, z)) continue; const y = top(x, z), rot = sd < 0 ? p.rot - Math.PI / 2 : p.rot + Math.PI / 2;
    breakAway(x, y, z, 2.6, 'topple', { hx: 2, hz: 0.55, rot, mat: 'metal', breakable: 5200 }, () => { b.push(xf(x, y, z, rot)); const c = col('#2f5f8a'); for (const a of [-1.9, 1.9]) for (const q of [-0.5, 0.45]) b.bar(P, [a, -0.2, q], [a, 2.5, q], 0.035, 6, c); b.bx(P, -2.1, 2.5, -0.7, 2.1, 2.58, 0.85, shade(c, 0.9)); b.bx(P, -2.05, 0.42, -0.42, 2.05, 0.48, -0.05, STEEL, 'xXzZYy'); for (const a of [-1.4, 0, 1.4]) b.bar(P, [a, 0, -0.25], [a, 0.44, -0.25], 0.025, 5, STEEL); b.bx(P, -1.9, 0.75, -0.53, 1.9, 2.1, -0.5, shade(c, 0.7), 'xXzYy'); b.sign(A.board(chunk.cx % 6), [-1.85, 0.8, -0.495], [1.85, 0.8, -0.495], [1.85, 2.06, -0.495], [-1.85, 2.06, -0.495], { layer: 1, glow: 0.9 }); b.bx(P, -0.75, 2.6, 0.5, 0.75, 3.1, 0.55, shade(c, 0.8)); b.sign(A.busStop, [-0.72, 2.62, 0.556], [0.72, 2.62, 0.556], [0.72, 3.08, 0.556], [-0.72, 3.08, 0.556], { glow: 0.8 }); b.pop(); });
  }
  for (const [i, j] of [[1, 2], [3, 2], [2, 1], [2, 3]]) for (let k = 0; k < 4; k++) { // signals that nobody watches
    const a = (k * Math.PI) / 2, fx = Math.round(Math.sin(a)), fz = Math.round(Math.cos(a)), onV = fx === 0, w = town.hw(onV ? i : j), o = town.hw(onV ? j : i) + 4.4; // f = direction of the traffic that reads it
    const x = X[i] - fx * o + fz * (w + 0.45), z = Z[j] - fz * o - fx * (w + 0.45); if (!inChunk(chunk, x, z)) continue; const y = top(x, z), rot = Math.atan2(-fx, -fz), ph = onV ? 0.0 : 0.5;
    breakAway(x, y, z, 3.6, 'topple', { r: 0.12, mat: 'metal', breakable: 1500 }, () => { b.push(xf(x, y, z, rot, 0, 0.02)); b.bar(P, [0, -0.2, 0], [0, 3.6, 0], 0.06, 7, col('#c8b23a')); for (let q = 0; q < 6; q++) b.cyl(P, 0.064, 0.064, 0.3, 7, xf(0, 0.3 + q * 0.6, 0), col('#1c1c1c'), false); b.bx(P, -0.16, 2.7, 0.05, 0.16, 3.65, 0.28, col('#1a1c1b')); [['#ff2a18', 2], ['#ffa81c', 3], ['#1ce07a', 4]].forEach(([c, code], q) => { const yy = 3.48 - q * 0.3; b.lit(1, (m) => b.cyl(m, 0.1, 0.1, 0.03, 12, xf(0, yy, 0.29, 0, Math.PI / 2), col(c)), { seed: code + ph }); b.bx(P, -0.13, yy + 0.09, 0.28, 0.13, yy + 0.115, 0.44, col('#1a1c1b'), 'xXzZYy'); }); b.pop(); });
  }
  { // traffic police box by the west signals, with its umbrella
    const x = X[1] + town.hw(1) + 2.7, z = Z[2] + town.hw(2) + 2.7; if (inChunk(chunk, x, z)) { const y = top(x, z); breakAway(x, y, z, 2.5, 'topple', { r: 0.95, mat: 'metal', breakable: 6500 }, () => { b.push(xf(x, y, z, 0.4)); b.cyl(P, 0.95, 0.95, 0.16, 8, xf(0, 0.08, 0), col('#d8d2c0')); b.cyl(P, 0.85, 0.85, 0.95, 8, xf(0, 0.62, 0), col('#1f3f78'), false); b.cyl(P, 0.86, 0.86, 0.16, 8, xf(0, 0.86, 0), col('#e0dcd0'), false); for (let q = 0; q < 8; q++) { const a = (q / 8) * 6.2832; b.bar(P, [Math.cos(a) * 0.82, 1.1, Math.sin(a) * 0.82], [Math.cos(a) * 0.82, 2.15, Math.sin(a) * 0.82], 0.03, 4, col('#e0dcd0')); } b.cyl(P, 1.2, 0.1, 0.5, 8, xf(0, 2.42, 0), col('#1f3f78')); b.cyl(P, 1.2, 1.2, 0.1, 8, xf(0, 2.13, 0), col('#e0dcd0')); for (let q = 0; q < 4; q++) { b.push(xf(0, 0, 0, q * Math.PI / 2 + Math.PI / 8)); b.sign(A.police, [-0.33, 2.28, 0.99], [0.33, 2.28, 0.99], [0.33, 2.62, 0.72], [-0.33, 2.62, 0.72], { glow: 0.6 }); b.pop(); } b.pop(); }); }
  }
  for (const [id, s, sd] of SKIPS) { // overflowing municipal skips
    const rd = L.road[id], p = L.along(rd, s, sd * (rd.hw + 1.0)), x = p.x, z = p.z; if (!inChunk(chunk, x, z)) continue; const y = top(x, z), r = makeRng(Math.round(x * 7 + z)), c = shade(col('#2f6a4c'), 0.8); b.push(xf(x, y, z, p.rot));
    const Q = (y0, y1, a0, a1, d0, d1) => { b.quad(P, [-a0, y0, d0], [a0, y0, d0], [a1, y1, d1], [-a1, y1, d1], c); b.quad(P, [a0, y0, -d0], [-a0, y0, -d0], [-a1, y1, -d1], [a1, y1, -d1], c); b.quad(P, [a0, y0, d0], [a0, y0, -d0], [a1, y1, -d1], [a1, y1, d1], c); b.quad(P, [-a0, y0, -d0], [-a0, y0, d0], [-a1, y1, d1], [-a1, y1, -d1], c); }; Q(0.12, 1.15, 0.62, 0.8, 1.15, 1.6); for (const q of [-1, 0, 1]) for (const e of [-1, 1]) b.bx(P, e * 0.72 - 0.05, 0.1, q * 1.0 - 0.04, e * 0.72 + 0.1 * e + 0.05, 1.15, q * 1.0 + 0.04, shade(c, 0.75)); b.bx(P, -0.84, 1.12, -1.64, 0.84, 1.2, 1.64, shade(c, 0.85), 'xXzZ');
    for (let q = 0; q < 46; q++) { const a = r() * 6.28, d = Math.sqrt(r()), w = r.range(0.12, 0.4), h = 1.05 + (1 - d) * 0.5; b.box(P, w, r.range(0.06, 0.25), w * r.range(0.5, 1.2), xf(Math.cos(a) * d * 0.75, h, Math.sin(a) * d * 1.45, r() * 6, r.range(-0.6, 0.6), r.range(-0.6, 0.6)), shade(col(r.pick(['#4a4034', '#7a7464', '#2a2c30', '#8a8478', '#3a5a7a', '#6a5a3a', '#9a9488', '#7a3a2a', '#4a5a34'])), r.range(0.6, 1.1)), 'xXzZY'); }
    for (let q = 0; q < 16; q++) { const w = r.range(0.1, 0.35); b.box(P, w, r.range(0.04, 0.16), w, xf(r.range(-1.3, 1.1), 0.05, r.range(-2.4, 2.4), r() * 6), shade(col(r.pick(['#4a4034', '#7a7464', '#2a2c30', '#8a8478', '#6a5a3a'])), r.range(0.6, 1.1)), 'xXzZY'); } b.pop();
    b.decal(D.STAIN, x, z, 1.9, 2.7, p.rot, (a, d) => (town.groundY(a, d) ?? town.level(a, d) + 0.05) + 0.016, { color: [0.03, 0.027, 0.02], power: 0.75, seed: 0.4, step: 0.6 }); b.decal(D.LITTER, x, z, 2.2, 3.4, p.rot, (a, d) => (town.groundY(a, d) ?? town.level(a, d) + 0.05) + 0.018, { power: 1.6, seed: 0.7, step: 0.6 });
    chunk.collider({ x, z, hx: 0.75, hz: 1.5, rot: p.rot, y0: y - 0.5, y1: y + 1.3, mat: 'metal' });
  }
}
export const BUS = [['x12', 84, 1], ['x22', 34, -1], ['z20', 40, 1], ['z22', 82, -1], ['x02', 86, -1]];
export const SKIPS = [['z10', 64, 1], ['x21', 78, 1], ['z31', 26, -1], ['x13', 30, 1], ['z12', 84, -1], ['x03', 70, -1], ['z33', 74, 1]];
export const BRIDGES = [['x22', 78], ['z20', 74]];

/** Steel footbridge across an avenue, hoardings on its flanks. Drawn in the always-visible layer. */
export function footbridge(ctx, b, town, chunk) {
  const L = ctx.layout, A = b.M.atlases;
  for (const [id, s] of BRIDGES) {
    const rd = L.road[id], p = L.along(rd, s), x = p.x, z = p.z; if (!inChunk(chunk, x, z)) continue; const y = p.y, c = Math.cos(p.rot), q = Math.sin(p.rot), W = rd.hw + 1.5, dk = 5.55, st = col('#4d7f73'), rs = shade(RUST, 0.9);
    b.push(xf(x, y, z, p.rot)); // local X spans the road, Z runs along it
    b.fbx(K.CONCRETE, -W - 0.8, dk - 0.32, -1.05, W + 0.8, dk, 1.05, CONC, 'xXzZYy', 0.3);
    b.fkind(K.CONCRETE, (m) => {
      for (const e of [-1, 1]) { // trusses
        b.bx(m, -W - 0.8, dk + 1.12, e * 1.02 - 0.05, W + 0.8, dk + 1.22, e * 1.02 + 0.05, st); b.bx(m, -W - 0.8, dk + 0.02, e * 1.02 - 0.05, W + 0.8, dk + 0.12, e * 1.02 + 0.05, st); const n = 11; for (let i = 0; i <= n; i++) { const a = -W - 0.7 + ((2 * W + 1.4) * i) / n; b.bar(m, [a, dk, e * 1.02], [a, dk + 1.2, e * 1.02], 0.028, 4, st); if (i < n) b.bar(m, [a, dk + (i % 2 ? 1.15 : 0.08), e * 1.02], [a + (2 * W + 1.4) / n, dk + (i % 2 ? 0.08 : 1.15), e * 1.02], 0.022, 4, st); }
        for (const f of [-1, 1]) b.bar(m, [f * (W + 0.35), -0.3, e * 0.8], [f * (W + 0.35), dk - 0.3, e * 0.8], 0.15, 8, CONC); b.bar(m, [0, 0, e * 0.7], [0, dk - 0.3, e * 0.7], 0.17, 8, CONC);
      }
      for (const f of [-1, 1]) { b.bx(m, f * (W + 0.35) - 0.2, dk - 0.6, -1.1, f * (W + 0.35) + 0.2, dk - 0.32, 1.1, CONC); // stairs, one each way along the footway
        const dir = f, L0 = 8.6, n = 24; for (let i = 0; i < n; i++) { const t = i / n, zz = dir * (1.05 + L0 * t); b.bx(m, f * (W + 0.05) - 0.7, dk - 0.06 - (dk * (i + 1)) / (n + 1), Math.min(zz, zz + dir * L0 / n), f * (W + 0.05) + 0.7, dk - 0.0 - (dk * (i + 1)) / (n + 1), Math.max(zz, zz + dir * L0 / n), CONC, 'zZY'); }
        for (const e of [-0.72, 0.72]) { const xx = f * (W + 0.05) + e; b.bar(m, [xx, dk - 0.3, dir * 1.05], [xx, 0.0, dir * (1.05 + L0)], 0.07, 4, rs); b.bar(m, [xx, dk + 1.05, dir * 1.05], [xx, 1.05, dir * (1.05 + L0)], 0.028, 5, st); for (let i = 0; i <= 8; i++) { const t = i / 8; b.bar(m, [xx, dk * (1 - t) - 0.1, dir * (1.05 + L0 * t)], [xx, dk * (1 - t) + 1.05, dir * (1.05 + L0 * t)], 0.018, 4, st); } } }
    }, 2);
    for (const e of [-1, 1]) for (const [f, k] of [[-0.5, 0], [0.5, 3]]) { const w = W * 0.92, h = w * 0.39, cx = f * W * 0.98, zz = e * 1.12, y0 = dk - 0.55; const a = [cx - e * w / 2, y0, zz], d = [cx + e * w / 2, y0, zz]; b.sign(A.board((k + (e > 0 ? 1 : 2)) % 6), a, d, [d[0], y0 + h, zz], [a[0], y0 + h, zz], { layer: 1, glow: 0.6 }); }
    b.pop();
    for (const f of [-1, 1]) { for (const e of [-1, 1]) { const lx = f * (W + 0.35), lz = e * 0.8; chunk.collider({ x: x + lx * c + lz * q, z: z - lx * q + lz * c, r: 0.17, y0: y - 1, y1: y + dk - 0.3, mat: 'concrete' }); } const lx = f * (W + 0.05), lz = f * 7.3; chunk.collider({ x: x + lx * c + lz * q, z: z - lx * q + lz * c, hx: 0.75, hz: 2.4, rot: p.rot, y0: y - 1, y1: y + 2.4, mat: 'concrete' }); }
    for (const e of [-1, 1]) chunk.collider({ x: x + e * 0.7 * q, z: z + e * 0.7 * c, r: 0.19, y0: y - 1, y1: y + dk - 0.3, mat: 'concrete' });
  }
}
void laundry;
