// The road network as drivers see it: safe speeds along every road, and smooth
// turning paths between them, including clockwise round the roundabout.
// Offsets here are metres to the LEFT of the direction of travel.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const STEP = 1; // metres between points of a turning path

export function createNet(L) {
  const p = {}, q = {}, RB = L.roundabout, info = new Map(), conns = new Map();

  for (const road of L.roads) {
    const n = Math.max(2, Math.round(road.length / 4)), ds = road.length / n, lim = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) {
      // Curvature from headings a few metres either side.
      const a = L.along(road, clamp(i * ds - 7, 0, road.length), 0, p), ar = a.rot, as = a.s, b = L.along(road, clamp(i * ds + 7, 0, road.length), 0, q);
      let dr = Math.abs(b.rot - ar); if (dr > Math.PI) dr = 2 * Math.PI - dr;
      let v = Math.min(60, Math.sqrt(2.3 / Math.max(1e-5, dr / Math.max(1, b.s - as))));
      const s = i * ds;
      for (const h of road.bumps) if (Math.abs(s - h.s) < 4) v = Math.min(v, 3.2);
      for (const g of road.bridges) if (s > g.s0 - 6 && s < g.s1 + 6) v = Math.min(v, 11);
      lim[i] = v;
    }
    // Slow down in time and speed up again, whichever way one is driving.
    const back = Float32Array.from(lim), fwd = Float32Array.from(lim), B = 2 * 1.5 * ds;
    for (let i = n - 1; i >= 0; i--) fwd[i] = Math.min(fwd[i], Math.sqrt(fwd[i + 1] ** 2 + B));
    for (let i = 1; i <= n; i++) back[i] = Math.min(back[i], Math.sqrt(back[i - 1] ** 2 + B));
    info.set(road, { road, ds, n, fwd, back, nom: road.hw * 0.5, slows: [] });
  }

  const others = (node, road) => node.roads.filter((r) => r !== road);
  /** Distance from the node at which a road's traffic starts to turn. */
  function trim(road, node) {
    if (RB && Math.hypot(node.x - RB.x, node.z - RB.z) < 2) return RB.R + 7;
    const o = others(node, road);
    if (!o.length) return 14;
    // Roads that leave at a sharp angle need a longer run-up.
    const end = road.from === node.id ? 0 : road.length, a = L.along(road, end ? end - 10 : 10, 0, p), ax = a.x - node.x, az = a.z - node.z, al = Math.hypot(ax, az);
    let t = 0;
    for (const r of o) { const b = L.along(r, r.from === node.id ? 10 : r.length - 10, 0, q), bx = b.x - node.x, bz = b.z - node.z, cs = (ax * bx + az * bz) / (al * Math.hypot(bx, bz)); t = Math.max(t, r.hw + 3 + (cs > 0.2 ? 9 * cs : 0)); }
    return Math.min(t, road.length * 0.4);
  }

  function connector(from, fdir, to, tdir) {
    const key = `${from.id}${fdir}${to.id}${tdir}`;
    let c = conns.get(key); if (c) return c;
    const node = L.nodes[fdir > 0 ? from.to : from.from], tf = trim(from, node), tt = trim(to, node), nf = from.hw * 0.5, nt = to.hw * 0.5;
    const s0 = fdir > 0 ? from.length - tf : tf, s1 = tdir > 0 ? tt : to.length - tt;
    const a = { ...L.along(from, s0, -fdir * nf, p) }, b = { ...L.along(to, s1, -tdir * nt, q) };
    const ax = a.tx * fdir, az = a.tz * fdir, bx = b.tx * tdir, bz = b.tz * tdir, raw = [];
    const bez = (x0, z0, dx0, dz0, x1, z1, dx1, dz1, k) => { for (let i = 0; i <= 24; i++) { const t = i / 24, u = 1 - t, c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t; raw.push([x0 * c0 + (x0 + dx0 * k) * c1 + (x1 - dx1 * k) * c2 + x1 * c3, z0 * c0 + (z0 + dz0 * k) * c1 + (z1 - dz1 * k) * c2 + z1 * c3]); } };
    let round = null, uturn = false;
    if (RB && Math.hypot(node.x - RB.x, node.z - RB.z) < 2) {
      const r = (RB.r + RB.R) / 2 - 0.2, E = 0.62, a0 = Math.atan2(a.z - RB.z, a.x - RB.x) + E - 0.14; let a1 = Math.atan2(b.z - RB.z, b.x - RB.x) - E + 0.14; while (a1 < a0 + 0.05) a1 += Math.PI * 2;
      const P = (t) => [RB.x + Math.cos(t) * r, RB.z + Math.sin(t) * r], T = (t) => [-Math.sin(t), Math.cos(t)], e = P(a0), et = T(a0), f = P(a1), ft = T(a1);
      bez(a.x, a.z, ax, az, e[0], e[1], et[0], et[1], Math.hypot(e[0] - a.x, e[1] - a.z) * 0.38);
      const m = Math.ceil((a1 - a0) * r / 1.5); for (let i = 1; i < m; i++) raw.push(P(a0 + ((a1 - a0) * i) / m));
      bez(f[0], f[1], ft[0], ft[1], b.x, b.z, bx, bz, Math.hypot(f[0] - b.x, f[1] - b.z) * 0.38);
      round = { a0, a1, r };
    } else {
      uturn = from === to && fdir !== tdir; const d = Math.hypot(b.x - a.x, b.z - a.z);
      bez(a.x, a.z, ax, az, b.x, b.z, bx, bz, uturn ? 9 : d * (0.34 + 0.09 * (1 - (ax * bx + az * bz))));
    }
    // Even spacing, with headings, heights and the tightest bend.
    let len = 0; const cum = [0]; for (let i = 1; i < raw.length; i++) { len += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]); cum.push(len); }
    const n = Math.max(3, Math.round(len / STEP)), pts = new Float32Array((n + 1) * 5); let k = 0;
    for (let i = 0; i <= n; i++) { const s = (len * i) / n; while (k < cum.length - 2 && cum[k + 1] < s) k++; const g = cum[k + 1] - cum[k], t = g > 1e-6 ? (s - cum[k]) / g : 0; pts[i * 5] = raw[k][0] + (raw[k + 1][0] - raw[k][0]) * t; pts[i * 5 + 2] = raw[k][1] + (raw[k + 1][1] - raw[k][1]) * t; }
    let bend = 1e-4;
    for (let i = 0; i <= n; i++) {
      const i0 = Math.max(0, i - 1) * 5, i1 = Math.min(n, i + 1) * 5, dx = pts[i1] - pts[i0], dz = pts[i1 + 2] - pts[i0 + 2], l = Math.hypot(dx, dz) || 1; pts[i * 5 + 3] = dx / l; pts[i * 5 + 4] = dz / l;
      const t = i / n, h = L.roadAt(pts[i * 5], pts[i * 5 + 2], q); pts[i * 5 + 1] = h && h.edge < 1.5 ? h.y : a.y + (b.y - a.y) * t;
    }
    pts[3] = ax; pts[4] = az; pts[n * 5 + 3] = bx; pts[n * 5 + 4] = bz; pts[1] = a.y; pts[n * 5 + 1] = b.y;
    for (let it = 0; it < 6; it++) for (let i = 1; i < n; i++) pts[i * 5 + 1] = (pts[i * 5 - 4] + pts[i * 5 + 1] * 2 + pts[i * 5 + 6]) / 4;
    for (let i = 2; i < n - 1; i++) { const c1 = pts[i * 5 - 7] * pts[i * 5 + 9] - pts[i * 5 - 6] * pts[i * 5 + 8]; bend = Math.max(bend, Math.abs(Math.asin(clamp(c1, -1, 1))) / ((3 * len) / n)); }
    const cross = ax * bz - az * bx; // >0 turns right (x east, z south)
    c = { key, node, from, fdir, to, tdir, s0, s1, nf, nt, len, n, pts, round, uturn, vmax: clamp(Math.sqrt(2.1 / bend), 2.4, 40), turn: round ? 0 : uturn ? 1 : Math.abs(cross) < 0.35 && ax * bx + az * bz > 0 ? 0 : Math.sign(cross), straight: ax * bx + az * bz, clash: new Map() };
    conns.set(key, c);
    return c;
  }
  /** Do two turning paths at the same junction get in each other's way? */
  function clash(a, b) {
    if (a === b || (a.from === b.from && a.fdir === b.fdir)) return false;
    let r = a.clash.get(b); if (r !== undefined) return r;
    r = false; const need = 2.7 * 2.7;
    for (let i = 0; i <= a.n && !r; i++) for (let j = 0; j <= b.n; j++) { const dx = a.pts[i * 5] - b.pts[j * 5], dz = a.pts[i * 5 + 2] - b.pts[j * 5 + 2]; if (dx * dx + dz * dz < need) { r = true; break; } }
    a.clash.set(b, r); b.clash.set(a, r); return r;
  }
  /** Point on a turning path, shifted d metres to the left. */
  function onConn(c, s, d, out) {
    const f = clamp(s / c.len, 0, 1) * c.n, i = Math.min(c.n - 1, Math.floor(f)), t = f - i, k = i * 5, P = c.pts;
    let tx = P[k + 3] + (P[k + 8] - P[k + 3]) * t, tz = P[k + 4] + (P[k + 9] - P[k + 4]) * t; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    out.x = P[k] + (P[k + 5] - P[k]) * t + tz * d; out.z = P[k + 2] + (P[k + 7] - P[k + 2]) * t - tx * d; out.y = P[k + 1] + (P[k + 6] - P[k + 1]) * t; out.tx = tx; out.tz = tz;
    return out;
  }
  function limit(road, dir, s) { const I = info.get(road), f = clamp(s / I.ds, 0, I.n), i = Math.min(I.n - 1, Math.floor(f)), A = dir > 0 ? I.fwd : I.back; return A[i] + (A[i + 1] - A[i]) * (f - i); }
  return { info, connector, clash, onConn, limit, trim };
}
