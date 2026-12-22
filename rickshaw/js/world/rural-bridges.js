// River bridges. `redrail` is the one from the third video: a stained concrete
// parapet with a dark red steel rail on leaning brackets, a kerb with a sandy
// walkway, drain holes and dark expansion joints. `girder` is the highway
// bridge, a steel bowstring truss on the same kind of concrete deck.

import { lerp, clamp, noise2 } from '../core/util.js';
import { WATER_Y } from './layout.js';
import { LAYER as T, tint } from './rural-kit.js';
import { tuft } from './rural-props.js';
import { chaff } from './rural-road.js';

const RED = '#7e3a33', STEEL = '#7d8c88';

export function planBridges(ctx, P) {
  const L = ctx.layout;
  for (const b of L.bridges) {
    const m = P.at(b.road, (b.s0 + b.s1) / 2, 0);
    P.add({ k: 'bridge', x: m.x, z: m.z, b });
    // Paddy or chillies drying where the deck begins, as in the video.
    if (b.style === 'redrail') { const hw = L.road[b.road].hw, p = P.at(b.road, b.s1 - 5, -(hw - 1.15)); P.add({ k: 'grainSheet', x: p.x, z: p.z, rot: p.rot + Math.PI / 2, w: 1.5, d: 2.6 }); P.block(p.x, p.z, 1.6); }
  }
}

export function bridge(E, it, r) {
  const { b } = it, L = E.ctx.layout, road = L.road[b.road], hw = road.hw, { F, N, X } = E, truss = b.style === 'girder', len = b.s1 - b.s0, S0 = b.s0 - 1.5, S1 = b.s1 + 1.5;
  const at = (s, lat) => L.along(b.road, s, lat, {}), fr = (s) => { const p = at(s, 0); return { x: p.x, y: p.y, z: p.z, rx: -p.tz, rz: p.tx, s }; };
  const pt = (s, lat, up) => { const p = at(s, lat); return [p.x, p.y + up, p.z]; };
  const n = Math.round((S1 - S0) / 4.1), frames = []; for (let i = 0; i <= n; i++) frames.push(fr(lerp(S0, S1, i / n)));
  const spans = truss ? 4 : 5, joints = []; for (let i = 0; i <= spans; i++) joints.push(lerp(b.s0, b.s1, i / spans));
  const K0 = hw - 0.2, W0 = hw + 0.42, W1 = hw + 0.66, PH = truss ? 0.8 : 0.74; // kerb, parapet inner and outer face, parapet height
  F.gy = N.gy = X.gy = WATER_Y;

  // ---- deck, girders
  const conc = tint('#f2ecdf'), out = W1 + 0.12;
  F.sweep(T.concrete, frames, [[out, -0.02], [out, -0.36], [W0 - 0.5, -0.46], [-W0 + 0.5, -0.46], [-out, -0.36], [-out, -0.02]], tint('#d9d2c2'), { caps: false });
  for (const g of [-0.62, 0, 0.62]) F.sweep(T.concrete, frames, [[g * hw + 0.24, -0.4], [g * hw + 0.24, -1.5], [g * hw - 0.24, -1.5], [g * hw - 0.24, -0.4]], tint('#c9c2b2'), { caps: false });
  // Kerb, walkway and parapet, one solid per side. In short lengths, each with its own stains and a gap between.
  for (const sd of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const a = fr(lerp(S0, S1, i / n) + 0.012), m = fr(lerp(S0, S1, (i + 0.5) / n)), e = fr(lerp(S0, S1, (i + 1) / n) - 0.012), t = tint('#f4eee0', r.range(0.86, 1.08)), k = [a, m, e];
      const walk = [[K0, -0.05], [K0 + 0.015, 0.125], [K0 + 0.05, 0.15], [K0 + 0.2, 0.15], [K0 + 0.2, 0.115], [W0, 0.12]], wall = [[W0, 0.1], [W0 + 0.025, PH - 0.05], [W0 + 0.07, PH], [W1 - 0.05, PH], [W1, PH - 0.05], [W1, -0.06], [out, -0.06], [out, -0.36]];
      const mir = (p) => (sd > 0 ? p : p.map(([x, y]) => [-x, y]).reverse());
      F.sweep(T.concrete, k, mir(walk), tint('#f6e8cc', r.range(0.88, 1.06)), { caps: false }); F.sweep(T.concrete, k, mir(wall), t, { caps: true });
      // Collider along each length; the top is low enough to fly over from a ramp.
      const q = at(m.s, sd * (W0 + W1) / 2); E.solid({ x: q.x, z: q.z, hx: (W1 - W0) / 2, hz: (e.s - a.s) / 2 + 0.05, rot: q.rot, y0: q.y - 2.2, y1: q.y + PH, mat: 'concrete' });
    }
    // Drain holes: dark slots at the foot of the walkway, a cracked slab beside them.
    for (let s = b.s0 + 6; s < b.s1 - 4; s += 11.7) {
      N.quad(T.smooth, pt(s + 0.32 * sd, sd * (K0 - 0.004), 0.02), pt(s - 0.32 * sd, sd * (K0 - 0.004), 0.02), pt(s - 0.32 * sd, sd * (K0 - 0.004), 0.095), pt(s + 0.32 * sd, sd * (K0 - 0.004), 0.095), '#17130f');
      if (r() < 0.6) { const p = at(s + 0.9, sd * (W0 - 0.27)); N.push(p.x, p.y + 0.12, p.z, p.rot + r.range(-0.2, 0.2), 0, sd * r.range(0.04, 0.12)); N.slab(T.concrete, 0, 0, 0, 0.44, 0.07, 0.8, 0.015, '#e8dcc4'); N.pop(); }
      N.bar(T.rust, pt(s, sd * (out - 0.05), -0.2), pt(s, sd * (out + 0.18), -0.62), 0.05, 7, '#9c8878'); // spout
    }
  }
  // ---- piers standing in the river
  for (let i = 1; i < spans; i++) {
    const s = joints[i], p = at(s, 0), bed = Math.min(E.ctx.terrain.gridHeight(p.x, p.z), WATER_Y) - 1.5, capY = p.y - 1.5;
    for (const B of [F]) { B.push(p.x, 0, p.z, p.rot); B.box(T.concrete, 0, capY - 0.42, 0, hw * 1.9, 0.84, 1.3, '#cfc8b8', 'xXYyzZ'); for (const e of [-1, 1]) { B.quad(T.concrete, [e * hw * 0.95, capY - 0.84, -0.65 * e], [e * hw * 0.95, capY - 0.84, 0.65 * e], [e * (hw * 0.95 + 0.5), capY - 0.2, 0.65 * e], [e * (hw * 0.95 + 0.5), capY - 0.2, -0.65 * e], '#bdb6a6'); } for (const e of truss ? [-0.6, 0, 0.6] : [-0.55, 0.55]) { B.bar(T.concrete, [e * hw, bed, 0], [e * hw, capY - 0.8, 0], 0.62, 14, '#d6cfbf'); } B.box(T.concrete, 0, WATER_Y + 0.25, 0, hw * 1.7, 0.7, 2.3, '#b9b2a0', 'xXYyzZ'); B.pop(); }
    for (const e of truss ? [-0.6, 0, 0.6] : [-0.55, 0.55]) { const q = at(s, e * hw); E.solid({ x: q.x, z: q.z, r: 0.66, y0: bed, y1: capY - 0.1, mat: 'concrete' }); }
  }
  // ---- expansion joints: a dark rubber strip between steel edges, with bolt heads
  for (const s of joints) {
    const y = 0.052; for (const [a, c, L2, col] of [[-0.17, -0.06, T.rust, '#6e645c'], [-0.06, 0.06, T.smooth, '#1d1a18'], [0.06, 0.17, T.rust, '#6e645c']]) F.quad(L2, pt(s + a, -K0, y), pt(s + a, K0, y), pt(s + c, K0, y), pt(s + c, -K0, y), col);
    for (let i = 0; i < 16; i++) for (const a of [-0.115, 0.115]) { const q = pt(s + a, lerp(-K0 + 0.15, K0 - 0.15, i / 15), y); N.lathe(T.rust, q[0], q[1], q[2], [[0.026, 0], [0.022, 0.012], [0, 0.014]], 6, '#57493f'); }
  }
  // ---- abutments and wing walls, with concrete blocks laid down the banks
  for (const [s, dir] of [[b.s0 - 0.4, -1], [b.s1 + 0.4, 1]]) {
    const p = at(s, 0), foot = E.ctx.terrain.gridHeight(...xz(at(s - dir * 7, 0))) - 1.2; F.push(p.x, 0, p.z, p.rot);
    F.box(T.concrete, 0, (p.y - 0.4 + foot) / 2, 0, out * 2, p.y - 0.4 - foot, 1.1, '#c9c2b2', 'xXzZ'); F.pop();
    for (const sd of [-1, 1]) { // wing walls stepping back into the embankment
      const a = pt(s, sd * (out - 0.1), -0.05), e = pt(s + dir * 7.5, sd * (out + 2.4), -0.35), f = (q, y) => [q[0], y, q[2]], back = pt(s + dir * 7.5, sd * (out + 2.2), -0.35), a2 = pt(s, sd * (out - 0.32), -0.05), lo = foot;
      const front = [f(a, lo), f(e, lo), e, a], rear = [f(back, lo), f(a2, lo), a2, back]; if (sd * dir > 0) { F.quad(T.concrete, front[0], front[1], front[2], front[3], '#d3ccbb'); F.quad(T.concrete, a, e, back, a2, '#e6dfcf'); F.quad(T.concrete, rear[0], rear[1], rear[2], rear[3], '#d3ccbb'); } else { F.quad(T.concrete, front[1], front[0], front[3], front[2], '#d3ccbb'); F.quad(T.concrete, e, a, a2, back, '#e6dfcf'); F.quad(T.concrete, rear[1], rear[0], rear[3], rear[2], '#d3ccbb'); }
    }
    const hgt = E.ctx.terrain.gridHeight; F.gy = -1e4;
    F.sheet(T.blocks, 16, 12, (u, v) => { const q = at(s - dir * lerp(-7, 17, v), lerp(-17, 17, u)); return [q.x, hgt(q.x, q.z) + 0.09, q.z]; }, '#fff', { uv: (u, v) => [u * 34, v * 24], flip: dir < 0, keep: (u, v) => { const lat = Math.abs(lerp(-17, 17, u)), d = lerp(-7, 17, v); return !(d < 0 && lat < out + 2.6 + d * 0.2) && noise2(u * 9 + it.seed % 31, v * 7 + dir * 5, 3) > 0.16; } }); F.gy = WATER_Y;
  }

  if (!truss) rail(E, b, pt, at, r, { W0, W1, PH }); else steel(E, b, pt, at, { W1, PH, len });

  // Sand, chaff and straw that collect along the kerbs.
  if (E.near) for (let s = b.s0 + 1; s < b.s1; s += r.range(1.1, 2.4)) for (const sd of [-1, 1]) {
    if (r() < 0.3) continue; const on = r() < 0.35, q = at(s, sd * (on ? W0 - 0.32 : K0 - r.range(0.3, 1.1)));
    chaff(E, q.x, q.z, on ? 0.27 : r.range(0.5, 1.2), r, r.pick(['#fff4dc', '#e8d0a8', '#fff8ea']), q.y + (on ? 0.137 : 0.046));
    if (!on && r() < 0.6) tuft(E, q.x, q.z, r, '#f4e8cc', 0, true);
  }

}
const xz = (p) => [p.x, p.z];

/** Dark red round rail held by plates that lean in over the parapet. */
function rail(E, b, pt, at, r, { W0, W1, PH }) {
  const { F, N, X } = E, mid = (W0 + W1) / 2 + 0.03, RY = PH + 0.33, s0 = b.s0 - 1.2, s1 = b.s1 + 1.2;
  for (const sd of [-1, 1]) {
    const n = Math.round((s1 - s0) / 4.1), P = []; for (let i = 0; i <= n; i++) P.push(pt(lerp(s0, s1, i / n), sd * mid, RY));
    F.pipe(T.paint, P, 0.052, E.q.mobile ? 6 : 8, RED);
    for (const [s, d] of [[s0, -1], [s1, 1]]) F.pipe(T.paint, [pt(s, sd * mid, RY), pt(s + d * 0.55, sd * mid, RY - 0.04), pt(s + d * 0.85, sd * mid, RY - 0.24)], 0.052, 8, RED); // the ends dip
    const m = Math.round((s1 - s0 - 0.6) / 1.78);
    for (let i = 0; i <= m; i++) {
      const s = lerp(s0 + 0.3, s1 - 0.3, i / m) + r.gauss() * 0.02, p = at(s, sd * mid), t = tint(RED, r.range(0.72, 1.05));
      X.bar(T.paint, pt(s, sd * mid, PH), pt(s, sd * mid, RY), 0.05, 3, RED);
      N.push(p.x, p.y + PH - 0.012, p.z, p.rot, 0, 0); N.gy = -1e4;
      // Tapered plate with a web behind: wide at the foot, curling over to hold the rail.
      const w = 0.012, prof = [[0.13, 0], [-0.12, 0], [-0.075, 0.13], [-0.055, 0.30], [0.045, 0.33], [0.04, 0.19]], q = (x, y, z) => [x * sd * -1, y, z];
      for (const z of [-0.055, 0.055]) { const f = prof.map(([x, y]) => q(x, y, z + w)), g = prof.map(([x, y]) => q(x, y, z - w)), ccw = sd > 0; for (const [i0, i1, i2, i3] of [[0, 1, 2, 5], [5, 2, 3, 4]]) { if (ccw) { N.quad(T.paint, f[i0], f[i1], f[i2], f[i3], t); N.quad(T.paint, g[i1], g[i0], g[i3], g[i2], t); } else { N.quad(T.paint, f[i1], f[i0], f[i3], f[i2], t); N.quad(T.paint, g[i0], g[i1], g[i2], g[i3], t); } } }
      const bk = (a, c) => { const A = q(prof[a][0], prof[a][1], -0.055), B2 = q(prof[a][0], prof[a][1], 0.055), C2 = q(prof[c][0], prof[c][1], 0.055), D = q(prof[c][0], prof[c][1], -0.055); N.quad2(T.paint, A, B2, C2, D, t); }; bk(1, 2); bk(2, 3);
      N.box(T.rust, 0, 0.015, 0, 0.26, 0.02, 0.18, '#7a5a4c', 'xXYzZ'); N.pop();
    }
  }
}

/** Bowstring truss: a bent top chord each side, uprights, diagonals, and cross-frames high above the lorries. */
function steel(E, b, pt, at, { W1, PH, len }) {
  const { F, N } = E, m = 16, lat = W1 + 0.3, h = (t) => 1.5 + 5.6 * Math.pow(Math.sin(Math.PI * clamp(t, 0, 1)), 0.62), S = (i) => lerp(b.s0 + 0.5, b.s1 - 0.5, i / m), side = (s, sd) => { const p = at(s, 0); return [-p.tz * sd, 0, p.tx * sd]; };
  F.gy = N.gy = -1e4;
  for (const sd of [-1, 1]) {
    for (let i = 0; i < m; i++) {
      const a = S(i), c = S(i + 1), ha = i ? h(i / m) : 0, hc = i < m - 1 ? h((i + 1) / m) : 0, up = side(a, sd), A = pt(a, sd * lat, ha), C2 = pt(c, sd * lat, hc);
      F.beam(T.paint, A, C2, 0.42, 0.42, STEEL, up); F.beam(T.paint, pt(a, sd * lat, -0.35), pt(c, sd * lat, -0.35), 0.4, 0.6, STEEL, [0, 1, 0]);
      if (i) { F.beam(T.paint, pt(a, sd * lat, -0.3), A, 0.26, 0.3, tint(STEEL, 0.94), up, false); const q = at(a, sd * lat); E.solid({ x: q.x, z: q.z, hx: 0.16, hz: 0.18, rot: q.rot, y0: q.y - 1, y1: q.y + ha, mat: 'metal' }); }
      if (i && i < m - 1) { const f = i < m / 2; N.beam(T.paint, pt(f ? c : a, sd * lat, 0.1), pt(f ? a : c, sd * lat, f ? ha : hc), 0.12, 0.16, tint(STEEL, 0.9), up, false); F.quad(T.paint, pt(a - 0.4 * sd, sd * (lat - 0.17), 0.15), pt(a + 0.4 * sd, sd * (lat - 0.17), 0.15), pt(a + 0.3 * sd, sd * (lat - 0.17), 0.85), pt(a - 0.3 * sd, sd * (lat - 0.17), 0.85), tint(STEEL, 0.85)); }
      // Handrail pipes along the parapet.
      F.bar(T.paint, pt(a, sd * (W1 - 0.12), PH + 0.36), pt(c, sd * (W1 - 0.12), PH + 0.36), 0.04, 6, '#d8d2c0'); for (let k = 0; k < 3; k++) { const s = lerp(a, c, k / 3); N.bar(T.paint, pt(s, sd * (W1 - 0.12), PH - 0.02), pt(s, sd * (W1 - 0.12), PH + 0.36), 0.03, 6, '#d8d2c0'); }
    }
  }
  for (let i = 3; i <= m - 3; i++) {
    const s = S(i), hh = h(i / m); if (hh < 5.7) continue;
    F.beam(T.paint, pt(s, -lat, hh), pt(s, lat, hh), 0.26, 0.3, STEEL, [0, 1, 0], false);
    for (const sd of [-1, 1]) N.beam(T.paint, pt(s, sd * lat, hh - 1.1), pt(s, sd * (lat - 1.5), hh), 0.1, 0.12, tint(STEEL, 0.92), [0, 0, 1], false);
    if (i < m - 3 && h((i + 1) / m) >= 5.7) { const h1 = h((i + 1) / m); N.beam(T.paint, pt(s, -lat, hh), pt(S(i + 1), lat, h1), 0.1, 0.1, tint(STEEL, 0.9), [0, 1, 0], false); N.beam(T.paint, pt(s, lat, hh), pt(S(i + 1), -lat, h1), 0.1, 0.1, tint(STEEL, 0.9), [0, 1, 0], false); }
  }
  // Height board on the first cross-frame of either end.
  const R = E.r('hazard'); for (const [i, d] of [[3, -1], [m - 3, 1]]) { const hh = h(i / m) - 0.75; const a = pt(S(i) + d * 0.2, lat * d, hh), c = pt(S(i) + d * 0.2, -lat * d, hh), up = (p) => [p[0], p[1] + 0.5, p[2]]; if (hh > 4.6) { F.quad(T.atlas, a, c, up(c), up(a), '#fff', R); } }

}
