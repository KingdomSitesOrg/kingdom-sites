// Turns a list of waypoints into something to race along: an evenly spaced
// line with room to either side, a racing line through it, the speed each part
// can take, and places for the gates. Rivals, the autopilot, the race rules and
// the maps all use it.
//
// Sideways offsets follow the road convention: positive = right of travel.

import { clamp, clamp01, lerp } from '../core/util.js';

const STEP = 3; // metres between samples

const AVENUE = 3.8; // middle of the left carriageway where a planted strip divides the road

/**
 * Turns a run of road points ({ x, z, road }) into the strip to drive in: the
 * left carriageway on the two city avenues, and clear of the vendors who sit
 * along both edges of the bazar. Corners get the point where the strips meet.
 */
export function lanes(pts) {
  const runs = []; for (const p of pts) { const r = runs[runs.length - 1]; if (r && r.road === p.road) r.p.push(p); else runs.push({ road: p.road, p: [p] }); }
  const out = [], clean = runs.filter((r) => r.p.length > 1 && Math.hypot(r.p[r.p.length - 1].x - r.p[0].x, r.p[r.p.length - 1].z - r.p[0].z) > 1);
  for (const r of clean) {
    const p = r.p, n = p.length, dir = (a, b) => { const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [(b.x - a.x) / l, (b.z - a.z) / l]; };
    r.shift = r.road?.type === 'city' ? AVENUE : 0; r.hw = r.shift ? 3.2 : r.road?.type === 'bazar' ? 3.7 : r.road?.hw || 4; r.type = r.road?.type || 'field';
    r.q = p.map((o, i) => { const [tx, tz] = dir(p[Math.max(0, i - 1)], p[Math.min(n - 1, i + 1)]); return { x: o.x + tz * r.shift, z: o.z - tx * r.shift, hw: r.hw, type: r.type, tx, tz }; });
  }
  for (let i = 0; i < clean.length; i++) {
    const r = clean[i], next = clean[i + 1], prev = clean[i - 1], a = r.p[0], b = r.p[r.p.length - 1], cutA = prev && (prev.shift || r.shift), cutB = next && (next.shift || r.shift);
    r.p.forEach((o, k) => { if ((cutA && Math.hypot(o.x - a.x, o.z - a.z) < 12) || (cutB && Math.hypot(o.x - b.x, o.z - b.z) < 12)) return; out.push(r.q[k]); });
    if (!cutB) continue;
    const u = r.q[r.q.length - 1], w = next.q[0], c = u.tx * w.tz - u.tz * w.tx; if (Math.abs(c) < 0.35) continue; // straight on: no corner to mark
    const t = ((w.x - u.x) * w.tz - (w.z - u.z) * w.tx) / c; out.push({ x: u.x + u.tx * t, z: u.z + u.tz * t, hw: Math.min(r.hw, next.hw), type: r.type });
  }
  return out.length > 1 ? out : pts.map((p) => ({ x: p.x, z: p.z, hw: p.road?.hw || 4, type: p.road?.type || 'field' }));
}

/** Joins waypoints: along the roads where both ends are on one, straight across country otherwise. */
export function joinWaypoints(L, way, loop) {
  const at = (w) => (Array.isArray(w) ? { road: L.road[w[0]], s: w[1] * L.road[w[0]].length } : w), W = way.map(at), out = []; let run = []; // run: road points not yet turned into lanes
  const push = (x, z, hw, type) => { const q = out[out.length - 1]; if (!q || (q.x - x) ** 2 + (q.z - z) ** 2 > 1) out.push({ x, z, hw, type }); };
  const flush = () => { if (run.length) for (const p of lanes(run)) push(p.x, p.z, p.hw, p.type); run = []; };
  for (let i = 0; i < W.length - (loop ? 0 : 1); i++) {
    const a = W[i], b = W[(i + 1) % W.length];
    if (a.road && b.road) { run.push(...L.route(a.road, a.s, b.road, b.s).points); continue; }
    flush();
    const A = a.road ? L.along(a.road, a.s) : a, B = b.road ? L.along(b.road, b.s) : b, n = Math.max(1, Math.round(Math.hypot(B.x - A.x, B.z - A.z) / 8));
    for (let k = 0; k <= n; k++) push(lerp(A.x, B.x, k / n), lerp(A.z, B.z, k / n), lerp(a.hw || 5, b.hw || 5, k / n), 'field');
  }
  flush();
  return out;
}

/** points: [{ x, z, hw, type }]. opts: { loop, margin (metres kept from the edge), line (false = stay in the middle) }. */
export function makeCourse(points, { loop = false, margin = 1.3, line = true, avoid = [] } = {}) {
  // Even spacing.
  const cum = [0], P = points; if (loop) P.push({ ...P[0] });
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  const total = cum[cum.length - 1], n = Math.max(4, Math.round(total / STEP)) + (loop ? 0 : 1), div = loop ? n : n - 1;
  const cx = new Float64Array(n), cz = new Float64Array(n), hw = new Float32Array(n), type = new Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    const s = (total * i) / div; while (j < P.length - 2 && cum[j + 1] < s) j++;
    const t = clamp01((s - cum[j]) / (cum[j + 1] - cum[j] || 1)); cx[i] = lerp(P[j].x, P[j + 1].x, t); cz[i] = lerp(P[j].z, P[j + 1].z, t); hw[i] = Math.min(P[j].hw, P[j + 1].hw); type[i] = P[j].type;
  }
  const I = loop ? (i) => ((i % n) + n) % n : (i) => clamp(i, 0, n - 1);
  // The racing line: a springy strip of points, each free to move but held
  // inside the road, that settles where it bends least (out, in, out). Coarse
  // first, or the wide entries never travel far enough down the straights.
  const px = Float64Array.from(cx), pz = Float64Array.from(cz), foot = { x: 0, z: 0, i: 0 };
  const lumps = avoid.filter((m) => { for (let i = 0; i < n; i += 4) if ((cx[i] - m.x) ** 2 + (cz[i] - m.z) ** 2 < 400) return true; return false; });
  const hold = (i, room) => { // keep point i within `room` metres of the middle of the road
    // Around heaps of sand and timber ramps that stand partly on the road.
    if (room !== 1e9) for (const m of lumps) { const dx = px[i] - m.x, dz = pz[i] - m.z, d = Math.hypot(dx, dz) || 1; if (d < m.r) { px[i] = m.x + (dx * m.r) / d; pz[i] = m.z + (dz * m.r) / d; } }
    let best = 1e18, bi = i;
    for (let k = i - 6; k <= i + 6; k++) { const j = I(k), d = (cx[j] - px[i]) ** 2 + (cz[j] - pz[i]) ** 2; if (d < best) { best = d; bi = k; } }
    let bd = 1e18;
    for (let k = bi - 1; k <= bi; k++) { const a = I(k), b = I(k + 1), dx = cx[b] - cx[a], dz = cz[b] - cz[a], t = clamp01(((px[i] - cx[a]) * dx + (pz[i] - cz[a]) * dz) / (dx * dx + dz * dz || 1)), fx = cx[a] + dx * t, fz = cz[a] + dz * t, d = (fx - px[i]) ** 2 + (fz - pz[i]) ** 2; if (d < bd) { bd = d; foot.x = fx; foot.z = fz; foot.i = t < 0.5 ? a : b; } }
    const d = Math.sqrt(bd), r = room ?? Math.max(0.2, hw[foot.i] - margin);
    if (d > r) { px[i] = foot.x + ((px[i] - foot.x) * r) / d; pz[i] = foot.z + ((pz[i] - foot.z) * r) / d; }
  };
  for (const [g, times] of line ? [[8, 160], [4, 200], [2, 200], [1, 40]] : [[1, 14]]) {
    const m = Math.floor(n / g), J = loop ? (k) => (((k % m) + m) % m) * g : (k) => clamp(k, 0, m - 1) * g;
    for (let t = 0; t < times; t++) for (let k = loop ? 0 : 1; k < (loop ? m : m - 1); k++) {
      const i = k * g, a = J(k - 1), b = J(k + 1);
      if (line) {
        const a2 = J(k - 2), b2 = J(k + 2);
        px[i] += (((4 * (px[a] + px[b]) - px[a2] - px[b2]) / 6) * 0.95 + (px[a] + px[b]) * 0.025 - px[i]) * 1.1; pz[i] += (((4 * (pz[a] + pz[b]) - pz[a2] - pz[b2]) / 6) * 0.95 + (pz[a] + pz[b]) * 0.025 - pz[i]) * 1.1;
      } else { px[i] = (px[a] + 2 * px[i] + px[b]) / 4; pz[i] = (pz[a] + 2 * pz[i] + pz[b]) / 4; }
      hold(i, line ? undefined : 2);
    }
    if (g > 1) for (let i = 0; i < n; i++) if (i % g) { const k = Math.floor(i / g), a = J(k), b = J(k + 1), t = (i % g) / g; if (a !== b) { px[i] = lerp(px[a], px[b], t); pz[i] = lerp(pz[a], pz[b], t); } }
  }
  const off = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = px[i], z = pz[i]; hold(i, 1e9); const a = I(foot.i - 1), b = I(foot.i + 1), dx = cx[b] - cx[a], dz = cz[b] - cz[a], l = Math.hypot(dx, dz) || 1; off[i] = ((x - foot.x) * -dz + (z - foot.z) * dx) / l; hw[i] = hw[foot.i]; }
  const X = new Float32Array(n), Z = new Float32Array(n), S = new Float32Array(n + 1), TX = new Float32Array(n), TZ = new Float32Array(n), K = new Float32Array(n);
  for (let i = 0; i < n; i++) { X[i] = px[i]; Z[i] = pz[i]; }
  for (let i = 1; i <= n; i++) S[i] = S[i - 1] + (i < n || loop ? Math.hypot(X[I(i)] - X[i - 1], Z[I(i)] - Z[i - 1]) : 0);
  const length = loop ? S[n] : S[n - 1];
  for (let i = 0; i < n; i++) { const a = I(i - 1), b = I(i + 1), dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1; TX[i] = dx / l; TZ[i] = dz / l; }
  for (let i = 0; i < n; i++) { // signed curvature over about 12 m, + = bending right
    const a = I(i - 2), b = I(i + 2), d = Math.hypot(X[b] - X[a], Z[b] - Z[a]) || 1; K[i] = (TX[a] * TZ[b] - TZ[a] * TX[b]) / d;
  }

  const wrap = (s) => (loop ? ((s % length) + length) % length : clamp(s, 0, length));
  const index = (s) => { let i = Math.min(n - 1, Math.floor((s / length) * n)); while (i > 0 && S[i] > s) i--; while (i < n - 1 && S[i + 1] <= s) i++; return i; };
  const course = {
    n, loop, length, X, Z, S, TX, TZ, K, hw, type, off,
    /** Position at s (wrapped on loops), lat metres right of the racing line. Fills and returns out. */
    at(s, lat = 0, out = {}) {
      s = wrap(s); const i = index(s), j = I(i + 1), t = clamp01((s - S[i]) / (S[i + 1] - S[i] || 1));
      let tx = lerp(TX[i], TX[j], t), tz = lerp(TZ[i], TZ[j], t); const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      out.x = lerp(X[i], X[j], t) - tz * lat; out.z = lerp(Z[i], Z[j], t) + tx * lat; out.tx = tx; out.tz = tz; out.rot = Math.atan2(tx, tz); out.i = i;
      out.left = Math.max(0, hw[i] + off[i]); out.right = Math.max(0, hw[i] - off[i]); // room to the road edges
      return out;
    },
    /** Nearest place on the course: { s, lat, d }. With a hint only the stretch within `span` metres of it is searched. */
    project(x, z, hint = null, span = 60, out = {}) {
      let best = 1e18, bi = 0; const from = hint === null ? 0 : index(wrap(hint)) - Math.ceil(span / STEP), to = hint === null ? n - 1 : index(wrap(hint)) + Math.ceil(span / STEP);
      for (let k = from; k <= to; k++) { const i = I(k), d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < best) { best = d; bi = i; } }
      const along = (x - X[bi]) * TX[bi] + (z - Z[bi]) * TZ[bi]; out.s = wrap(S[bi] + along); out.lat = (x - X[bi]) * -TZ[bi] + (z - Z[bi]) * TX[bi]; out.d = Math.sqrt(best); out.i = bi;
      return out;
    },
    /** Speed (m/s) at every sample for a driver: { side, brake, top } accelerations in m/s². Loose ground takes less. */
    speeds({ side = 11, brake = 8, top = 60, bazar = 24, dirt = 0.72 } = {}) {
      const V = new Float32Array(n);
      for (let i = 0; i < n; i++) { const loose = type[i] === 'dirt' || type[i] === 'field'; V[i] = Math.min(top, type[i] === 'bazar' ? bazar : 1e3, loose ? top * 0.9 : 1e3, Math.sqrt((side * (loose ? dirt : 1)) / Math.max(1e-4, Math.abs(K[i])))); }
      for (let pass = 0; pass < (loop ? 2 : 1); pass++) for (let i = n - (loop ? 1 : 2); i >= 0; i--) { const j = I(i + 1), loose = type[i] === 'dirt' || type[i] === 'field'; V[i] = Math.min(V[i], Math.sqrt(V[j] ** 2 + 2 * brake * (loose ? 0.7 : 1) * STEP)); }
      return V;
    },
    /** A steady place for a gate near s: the straightest sample within 24 m. */
    straight(s) { let best = s, bk = 1e9; for (let d = -24; d <= 24; d += 4) { const i = index(wrap(s + d)), k = Math.abs(K[i]) + Math.abs(d) * 1e-4; if (k < bk) { bk = k; best = s + d; } } return best; },
  };
  return course;
}

/** Rough lap time for a speed profile, limited by how hard the motor pulls. */
export function lapTime(course, V, pull = 7, power = 330) {
  let t = 0, v = 0;
  for (let i = 1; i < course.n; i++) { const ds = course.S[i] - course.S[i - 1]; v = Math.min(V[i], Math.sqrt(v * v + 2 * Math.min(pull, power / Math.max(v, 4)) * ds)); t += ds / Math.max(v, 2); }
  return t;
}

/** Things on or beside the roads that a driver steers around, as circles. */
export const lumps = (L) => [...L.mounds.map((m) => ({ x: m.x, z: m.z, r: m.r + 1 })), ...L.ramps.map((q) => ({ x: q.x, z: q.z, r: q.w / 2 + 1.1 }))];
