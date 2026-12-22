// The places people know by name: tea stalls, the village garage, the school
// with its flag, the small mosques, the brick kiln, the ghats and what floats
// on the river. Same rules as rural-props.js: recipes take the context E.

import * as THREE from 'three';
import { TAU, lerp, clamp, smooth, noise2, makeRng } from '../core/util.js';
import { WATER_Y, RIVER_HW } from './layout.js';
import { LAYER as T, CUT as K, tint } from './rural-kit.js';
import { gableRoof, monoRoof, wall, door, windowIn, quadUV, posters } from './rural-houses.js';
import { TIMBER } from './rural-props.js';

const frameIn = (E, lot, y, gy) => { for (const B of [E.F, E.X, E.G, E.N, E.C]) { B.push(lot.x, y, lot.z, lot.rot); B.gy = gy; } };
const frameOut = (E) => { for (const B of [E.F, E.X, E.G, E.N, E.C]) B.pop(); };
/** Highest and lowest ground under a rectangular lot. */
function ground(E, lot, w = lot.w, d = lot.d) { let hi = -1e9, lo = 1e9; for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) { const p = E.off(lot.x, lot.z, lot.rot, a * w, b * d), h = E.h(p.x, p.z); hi = Math.max(hi, h); lo = Math.min(lo, h); } return { hi, lo, mid: (hi + lo) / 2 }; }
/** Runs fn in the four wall frames of a room: +Z faces outwards, x along the wall. */
function room(E, w, d, cz, fn) { [[0, w, d / 2], [Math.PI, w, d / 2], [Math.PI / 2, d, w / 2], [-Math.PI / 2, d, w / 2]].forEach(([a, len, off], f) => { for (const B of [E.F, E.N, E.C]) { B.push(0, 0, cz, a); B.push(0, 0, off); } fn(f, len); for (const B of [E.F, E.N, E.C]) { B.pop(); B.pop(); } }); }

export const places = { teastall, garage, school, mosque, kiln, kilnRows, ghat, liftnet, footbridge };

// ------------------------------------------------------------------ tea stall
function teastall(E, it, r) {
  const lot = it.lot, { F, N, C } = E, g = ground(E, lot), y = g.hi + 0.14, w = Math.min(lot.w * 0.86, 4.6), d = Math.min(lot.d * 0.62, 3.1), z0 = -lot.d / 2 + 0.25, zf = z0 + d, h = 2.35, wood = r.pick(TIMBER), skin = r.pick([T.tin, T.tinRust, T.beda, T.tin]), sc = skin === T.beda ? '#d8c8a4' : r.pick(['#fff', '#efe4d0', '#cfc0a0']);
  frameIn(E, lot, y, g.mid);
  F.slab(T.mud, 0, -0.14 - (g.hi - g.lo) - 0.4, (z0 + zf) / 2 + 0.3, w + 0.5, 0.54 + (g.hi - g.lo), d + 1.2, 0.04);
  // Back and side walls, open front.
  F.quad(skin, [w / 2, 0, z0], [-w / 2, 0, z0], [-w / 2, h, z0], [w / 2, h, z0], sc); F.quad(skin, [-w / 2, 0, z0 + 0.04], [w / 2, 0, z0 + 0.04], [w / 2, h, z0 + 0.04], [-w / 2, h, z0 + 0.04], tint(sc, 0.5));
  for (const s of [-1, 1]) { const x = (s * w) / 2, a = [x, 0, zf], b = [x, 0, z0], t = [x, h + 0.32, zf], u = [x, h, z0]; if (s > 0) { F.quad(skin, a, b, u, t, sc); F.quad(skin, [x - 0.03, 0, z0], [x - 0.03, 0, zf], [x - 0.03, h + 0.32, zf], [x - 0.03, h, z0], tint(sc, 0.5)); } else { F.quad(skin, b, a, t, u, sc); F.quad(skin, [x + 0.03, 0, zf], [x + 0.03, 0, z0], [x + 0.03, h, z0], [x + 0.03, h + 0.32, zf], tint(sc, 0.5)); } for (const [zz, hh] of [[zf, h + 0.32], [z0, h]]) N.bar(T.bamboo, [x, -0.2, zz], [x, hh + 0.05, zz], 0.045, 7, '#fff', 0.04); }
  monoRoof(E, w + 0.7, zf + 0.55, h + 0.4, z0 - 0.35, h - 0.02, { L: r.pick([T.tin, T.tinRust]), litter: r() * 0.6, r, trim: wood });
  // Faded plastic awning on two poles, sagging.
  const aw = r.pick(['#2f79ac', '#3a86b0', '#c9793f', '#4a8f7a']), za = zf + 0.5, zb = zf + 2.1, f = (u, v) => [(u - 0.5) * (w + 0.3), lerp(h + 0.18, 1.98, v) - 0.13 * Math.sin(v * Math.PI) * (0.6 + 0.5 * Math.sin(u * 7)) - 0.05 * Math.sin(u * Math.PI), lerp(za, zb, v)];
  const pole = N.mark(), cl = F.mark(); F.sheet(T.tarp, 7, 5, f, aw, { uv: (u, v) => [u * w, v * 1.8], two: true, flip: true, sway: (u, v) => 0.12 * v }); for (const s of [-1, 1]) N.bar(T.bamboo, [s * (w / 2 + 0.05), -0.4, zb + 0.05], [s * (w / 2 + 0.05), 2.1, zb], 0.036, 6, '#fff', 0.03, true); N.bar(T.bamboo, [-w / 2 - 0.25, 2.0, zb], [w / 2 + 0.25, 1.98, zb], 0.026, 6, '#fff'); const rp = N.since(pole), rc = F.since(cl);
  // Clay counter with the kettle, glasses and biscuit jars; shelf behind.
  const cx = -w * 0.14, cw = w * 0.62, ch = 0.82; F.slab(r() < 0.5 ? T.mud : T.plank, cx, 0, zf - 0.32, cw, ch, 0.56, 0.02, '#e8d8c0');
  const R = E.r('shelf'); F.quad(T.atlas, [-w * 0.44, 0.85, z0 + 0.09], [w * 0.44, 0.85, z0 + 0.09], [w * 0.44, 2.0, z0 + 0.09], [-w * 0.44, 2.0, z0 + 0.09], '#b8b0a4', R); for (const yy of [0.84, 1.42, 2.0]) N.box(T.beam, 0, yy, z0 + 0.16, w * 0.9, 0.035, 0.2, '#a08a6c', 'YyZ', true);
  const kx = cx + cw * 0.32; N.lathe(T.mud, kx, ch, zf - 0.32, [[0.17, 0], [0.18, 0.14], [0.13, 0.17], [0.1, 0.06]], 10, '#8a6a52'); N.lathe(T.metal, kx, ch + 0.17, zf - 0.32, [[0, 0], [0.12, 0.01], [0.135, 0.07], [0.09, 0.16], [0.04, 0.18], [0.02, 0.205], [0, 0.21]], 12, '#c9c4b8'); N.bar(T.metal, [kx + 0.11, ch + 0.24, zf - 0.3], [kx + 0.24, ch + 0.35, zf - 0.26], 0.02, 6, '#c9c4b8', 0.011); N.pipe(T.metal, [[kx - 0.09, ch + 0.32, zf - 0.32], [kx - 0.05, ch + 0.44, zf - 0.32], [kx + 0.05, ch + 0.44, zf - 0.32], [kx + 0.09, ch + 0.32, zf - 0.32]], 0.008, 4, '#4a4642');
  for (let i = 0; i < 3; i++) { const jx = cx - cw * 0.4 + i * 0.24; N.lathe(T.smooth, jx, ch, zf - 0.4, [[0.085, 0], [0.09, 0.02], [0.09, 0.2], [0.07, 0.22]], 10, r.pick(['#d9a860', '#c98a4a', '#e0c890', '#b87a5a'])); N.lathe(T.smooth, jx, ch + 0.215, zf - 0.4, [[0.075, 0], [0.075, 0.04], [0, 0.045]], 10, r.pick(['#b32c22', '#2d63a3', '#2f7a4a'])); }
  for (let i = 0; i < 7; i++) N.lathe(T.smooth, cx - 0.2 + (i % 4) * 0.09, ch, zf - 0.16 - (i >> 2) * 0.09, [[0.024, 0], [0.032, 0.075], [0.027, 0.074], [0.02, 0.02], [0, 0.02]], 7, i % 3 ? '#e2e0d6' : '#a8642c');
  // Strings of snack packets hanging in front.
  const sr = E.r('snacks'), n = 5; C.par = 0; for (let i = 0; i < n; i++) { const x = lerp(-w * 0.42, w * 0.42, (i + 0.5) / n), k = r() * 0.5, ww = 0.17, u0 = lerp(sr[0], sr[2], k), u1 = lerp(sr[0], sr[2], k + 0.5), z = zf + 0.08; N.bar(T.smooth, [x, h + 0.25, z], [x, h - 0.05, z], 0.004, 3, '#8c8478'); C.sway = 0.15; C.quad(K.atlas, [x - ww, 1.35 + r() * 0.2, z], [x + ww, 1.35 + r() * 0.2, z], [x + ww, h - 0.02, z], [x - ww, h - 0.02, z], '#fff', [u0, sr[1], u1, sr[3]]); C.sway = 0; }
  // Board above the front.
  F.quad(T.atlas, [-w * 0.45, h - 0.12 + 0.42, zf + 0.6], [w * 0.45, h + 0.3, zf + 0.6], [w * 0.45, h + 0.78, zf + 0.52], [-w * 0.45, h + 0.78, zf + 0.52], '#f0ece0', E.r(`tea${r.int(0, 3)}`)); F.quad(T.tinRust, [w * 0.45, h + 0.3, zf + 0.58], [-w * 0.45, h + 0.3, zf + 0.58], [-w * 0.45, h + 0.78, zf + 0.5], [w * 0.45, h + 0.78, zf + 0.5], '#fff'); for (const s of [-0.4, 0.4]) N.box(T.beam, s * w, h + 0.5, zf + 0.5, 0.05, 0.7, 0.04, wood, 'xXzZ');
  const lp = E.at(lot, 0, zf + 0.15, y + 2.15); E.light({ x: lp[0], y: lp[1], z: lp[2], color: '#ffe0a8', power: 1.4, halo: 0.8, range: 11 }); N.lathe(T.glow, 0, 2.12, zf + 0.15, [[0, 0], [0.032, 0.02], [0.035, 0.05], [0.015, 0.1]], 7, '#fff0d0'); N.bar(T.smooth, [0, 2.2, zf + 0.15], [0, h + 0.32, zf + 0.15], 0.004, 3, '#2a2724');
  frameOut(E);
  E.solid({ ...E.off(lot.x, lot.z, lot.rot, 0, (z0 + zf) / 2), hx: w / 2, hz: d / 2, rot: lot.rot, y0: g.lo - 1, y1: y + h + 0.3, mat: skin === T.beda ? 'bamboo' : 'tin' });
  for (const s of [-1, 1]) E.brk({ ...E.off(lot.x, lot.z, lot.rot, s * (w / 2 + 0.05), zb), r: 0.07, y0: g.lo - 0.5, y1: y + 2, mat: 'bamboo', breakable: 240 }, lot, [rp, E.farRange(lot, rc)], (info) => { E.ctx.fx?.debris({ pos: info.point, vel: info.vel, mat: 'cloth', count: 16 }); E.toss('pole', info.point.x, info.point.y + 0.6, info.point.z, info, 8); });
  // Benches and stools where the regulars sit.
  for (const [lx, lz, a] of [[-w * 0.2, zf + 1.1, 0], [w * 0.36, zf + 1.45, Math.PI / 2 + 0.1]]) { const p = E.off(lot.x, lot.z, lot.rot, lx, lz); if (r() < 0.9) E.loose('bench', p.x, E.h(p.x, p.z), p.z, lot.rot + a + r.gauss() * 0.08, { hx: 0.85, hy: 0.23, hz: 0.14, mass: 16, mat: 'wood' }); }
  for (let i = 0; i < 2; i++) { const p = E.off(lot.x, lot.z, lot.rot, r.range(-0.4, 0.5) * w, zf + 1.9 + r() * 0.5); E.loose(r.pick(['stool', 'crate', 'bucket']), p.x, E.h(p.x, p.z), p.z, r() * 6, { hx: 0.17, hy: 0.19, hz: 0.15, mass: 5, mat: 'wood' }); }
}

// ------------------------------------------------------------------ village garage
function garage(E, it, r) {
  const lot = it.lot, { F, N } = E, g = ground(E, lot), y = g.hi + 0.12, w = lot.w * 0.9, d = lot.d * 0.62, z0 = -lot.d / 2 + 0.3, zf = z0 + d, h = 3, cz = (z0 + zf) / 2;
  frameIn(E, lot, y, g.mid);
  F.slab(T.concrete, 0, -0.5 - (g.hi - g.lo), cz + 0.7, w + 0.6, 0.5 + (g.hi - g.lo), d + 2, 0.03, '#b8b0a2');
  // Three walls, timber frame, open bay in front with a rolled shutter on one side.
  const tin = (i) => [i % 4 === 1 ? T.tinRust : T.tin, tint(i % 3 ? '#e6dcc8' : '#cfc0a4', 0.9 + (i % 5) * 0.04)];
  room(E, w, d, cz, (f, len) => { if (f === 0) return; const cuts = []; for (let x = -len / 2 + 0.8; x < len / 2; x += 0.8) cuts.push(x); const ops = f === 1 ? [] : [{ a: -0.6, b: 0.4, y0: 1.2, y1: 2 }]; wall(F, -len / 2, len / 2, -0.3, h, ops, cuts, tin); F.quad(T.tin, [len / 2, 0, -0.05], [-len / 2, 0, -0.05], [-len / 2, h, -0.05], [len / 2, h, -0.05], '#6b645a'); for (const o of ops) F.quad(T.smooth, [o.a, o.y0, -0.04], [o.b, o.y0, -0.04], [o.b, o.y1, -0.04], [o.a, o.y1, -0.04], '#1d1915'); if (f > 1) posters(E, -len / 2, len / 2, 1.4, r, 4); });
  gableRoof(E, w + 0.9, d + 0.6, h, 1.1, { L: T.tin, col: '#f0ebe0', over: 0.75, litter: 0.35, r, cz, trim: '#a8947a' });
  for (const s of [1, -1]) { F.push((s * w) / 2, 0, cz, (s * Math.PI) / 2); quadUV(F, T.tin, [[-d / 2, h, 0], [d / 2, h, 0], [0, h + 0.95, 0]], [[0, 0], [d, 0], [d / 2, 1]], '#cfc4b0'); F.pop(); }
  for (const x of [-w / 2, -w * 0.12, w / 2]) { N.box(T.beam, x, h / 2, zf, 0.13, h, 0.13, '#b09a7c', 'xXzZ'); }
  // Sign across the front, fixed to the eave.
  { const sz = zf + 1.14, sy = h - 0.42; F.box(T.beam, 0, sy + 0.48, sz - 0.035, w * 0.74, 0.96, 0.06, '#8a7a66', 'xXYyz'); F.quad(T.atlas, [-w * 0.37, sy, sz], [w * 0.37, sy, sz], [w * 0.37, sy + 0.96, sz], [-w * 0.37, sy + 0.96, sz], '#fff', E.r('garage')); for (const e of [-0.3, 0.3]) N.beam(T.beam, [e * w, sy + 0.8, sz - 0.08], [e * w, h + 0.35, zf + 0.3], 0.05, 0.05, '#b09a7c'); }
  // Workbench, vice, tool board, a calendar poster, oil on the floor.
  F.slab(T.plank, w * 0.2, 0.0, z0 + 0.5, w * 0.5, 0.86, 0.7, 0.02, '#8c7a62'); const t = E.r('tools'); F.quad(T.atlas, [-w * 0.05, 1.15, z0 + 0.09], [w * 0.45, 1.15, z0 + 0.09], [w * 0.45, 2.45, z0 + 0.09], [-w * 0.05, 2.45, z0 + 0.09], '#fff', t);
  N.box(T.rust, w * 0.1, 0.95, z0 + 0.72, 0.12, 0.18, 0.22, '#5a6a72', 'xXYzZ'); N.bar(T.metal, [w * 0.1 - 0.14, 0.95, z0 + 0.88], [w * 0.1 + 0.14, 0.95, z0 + 0.88], 0.012, 5); for (let i = 0; i < 6; i++) N.box(i % 2 ? T.metal : T.rust, w * (0.2 + i * 0.04), 0.88, z0 + 0.35 + (i % 3) * 0.14, 0.18, 0.03, 0.05, '#8c8478', 'xXYzZ'); N.box(T.paint, w * 0.4, 0.98, z0 + 0.5, 0.42, 0.22, 0.24, '#b3342a', 'xXYzZ');
  for (const [px, pz, rad] of [[-w * 0.1, zf - 0.8, 0.9], [w * 0.2, zf + 0.6, 0.6], [-w * 0.3, zf + 1, 0.45]]) { const nn = 10; for (let i = 0; i < nn; i++) { const a = (i / nn) * TAU, b = ((i + 1) / nn) * TAU, k = (q) => rad * (0.7 + 0.35 * noise2(Math.cos(q) * 2 + px, Math.sin(q) * 2, 4)); N.tri3(T.smooth, [px, 0.008, pz], [px + Math.cos(b) * k(b), 0.008, pz + Math.sin(b) * k(b)], [px + Math.cos(a) * k(a), 0.008, pz + Math.sin(a) * k(a)], '#2a2521'); } }
  // Inner tubes and tyres hanging from the beam.
  for (let i = 0; i < 6; i++) { const x = -w * 0.44 + i * 0.34, yy = h - 0.55 - (i % 2) * 0.12, q = 10, R = 0.23; for (let k = 0; k < q; k++) { const a = (k / q) * TAU, b = ((k + 1) / q) * TAU; N.bar(T.smooth, [x + Math.cos(a) * R * 0.86, yy + Math.sin(a) * R, zf + 0.1], [x + Math.cos(b) * R * 0.86, yy + Math.sin(b) * R, zf + 0.1], 0.035, 5, i % 3 === 2 ? '#7a3a30' : '#2f2c2a'); } }
  // Rolled steel shutter on the left bay.
  F.box(T.tin, -w * 0.31, h - 0.25, zf - 0.05, w * 0.37, 0.4, 0.3, '#9aa6ac', 'xXyZz');
  const lp = E.at(lot, 0, zf - 0.8, y + 2.6); E.light({ x: lp[0], y: lp[1], z: lp[2], color: '#eaf2ff', power: 2, halo: 0.9, range: 14 }); N.box(T.glow, 0, 2.72, zf - 0.8, 1.2, 0.04, 0.05, '#eef4ff', 'xXYyzZ');
  frameOut(E);
  E.solid({ ...E.off(lot.x, lot.z, lot.rot, 0, z0 + 0.35), hx: w / 2, hz: 0.42, rot: lot.rot, y0: g.lo - 1, y1: y + h, mat: 'tin' }); for (const s of [-1, 1]) E.solid({ ...E.off(lot.x, lot.z, lot.rot, (s * w) / 2, cz), hx: 0.09, hz: d / 2, rot: lot.rot, y0: g.lo - 1, y1: y + h, mat: 'tin' });
  E.solid({ ...E.off(lot.x, lot.z, lot.rot, 0, cz + 0.7), hx: w / 2 + 0.3, hz: d / 2 + 1, rot: lot.rot, y0: g.lo - 1, y1: y - 0.02, mat: 'concrete' }); // the floor carries the drums and tyres
  E.solid({ ...E.off(lot.x, lot.z, lot.rot, -w * 0.12, zf), r: 0.1, y0: g.lo - 1, y1: y + h, mat: 'wood' });
  for (let i = 0; i < 9; i++) { const lx = -w / 2 + 0.55 + (i % 3 === 2 ? 0.55 : 0), p = E.off(lot.x, lot.z, lot.rot, lx, zf + 0.9 + (i % 3 === 2 ? 0.2 : 0)); if (i < 7) E.loose('tyre', p.x, Math.max(E.h(p.x, p.z), y) + (i % 3 === 2 ? 0 : (i - Math.floor(i / 3)) * 0.122), p.z, r() * 6, { hx: 0.24, hy: 0.06, hz: 0.24, mass: 7, mat: 'cloth', bounce: 0.4 }); }
  for (const [k, lx, lz, o] of [['drum', w / 2 - 0.5, zf + 1, { hx: 0.28, hy: 0.45, hz: 0.28, mass: 24, mat: 'metal' }], ['drum', w / 2 - 1.15, zf + 1.1, { hx: 0.28, hy: 0.45, hz: 0.28, mass: 24, mat: 'metal' }], ['crate', w * 0.25, zf + 1.3, { hx: 0.3, hy: 0.16, hz: 0.2, mass: 9, mat: 'wood' }], ['stool', 0.4, zf + 0.9, { hx: 0.17, hy: 0.2, hz: 0.14, mass: 4, mat: 'wood' }], ['bicycle', -w * 0.02, zf - 0.6, { hx: 0.16, hy: 0.5, hz: 0.85, mass: 17, mat: 'metal' }], ['bucket', w * 0.1, zf + 0.7, {}]]) { const p = E.off(lot.x, lot.z, lot.rot, lx, lz); E.loose(k, p.x, Math.max(E.h(p.x, p.z), lz < zf + 1.6 ? y : -1e9), p.z, lot.rot + (k === 'bicycle' ? 1.3 : r() * 6), o); }
}

// ------------------------------------------------------------------ village school
function school(E, it, r) {
  const lot = it.lot, { F, N } = E, g = ground(E, lot, lot.w, lot.d * 0.7), w = Math.min(lot.w * 0.86, 36), d = 6.4, ver = 2, z0 = -lot.d / 2 + 0.6, zf = z0 + d, cz = z0 + d / 2, h = 3.1, y = g.hi + 0.5, cream = '#ecdcae', trim = '#8f3a30', green = '#2f6b52';
  frameIn(E, lot, y, g.mid);
  F.slab(T.brick, 0, -0.5 - (g.hi - g.lo) - 0.4, cz + ver / 2, w + 0.8, 0.9 + (g.hi - g.lo), d + ver + 0.8, 0.05, '#dccfc0'); for (const s of [-0.25, 0.25]) for (let i = 0; i < 3; i++) F.slab(T.concrete, s * w, -0.6, zf + ver + 0.4 + 0.18 + i * 0.34, 2.4, 0.6 - 0.16 * (i + 1) + 0.02, 0.36, 0.02);
  const rooms = 4, bay = w / rooms, front = [];
  for (let i = 0; i < rooms; i++) { const m = -w / 2 + bay * (i + 0.5); front.push({ a: m - bay * 0.34 - 0.5, b: m - bay * 0.34 + 0.5, y0: 0, y1: 2.1, door: true, open: i === 1 }); for (const k of [-0.02, 0.24]) front.push({ a: m + bay * k - 0.62, b: m + bay * k + 0.62, y0: 0.9, y1: 2.15 }); }
  const back = []; for (let i = 0; i < rooms; i++) for (const k of [-0.2, 0.2]) { const m = -w / 2 + bay * (i + 0.5 + k); back.push({ a: m - 0.6, b: m + 0.6, y0: 1, y1: 2.1 }); }
  room(E, w, d, cz, (f, len) => {
    const ops = f === 0 ? front : f === 1 ? back : []; wall(F, -len / 2, len / 2, -0.05, h, ops, [], () => [T.plaster, cream]);
    for (const o of ops) if (o.door) door(E, o, 0.2, green, r, T.plaster, cream); else windowIn(E, o, 0.2, green, r, T.plaster, cream, { lit: false });
    // Dark red skirting band, chipped and splashed.
    let a = -len / 2; for (const o of [...ops.filter((q) => q.door), { a: len / 2, b: len / 2 }]) { F.quad(T.paint, [a, -0.04, 0.012], [o.a, -0.04, 0.012], [o.a, 0.62, 0.012], [a, 0.62, 0.012], trim); a = o.b; }
  });
  // Veranda: square pillars, a low half wall, beam.
  const np = rooms * 2, zp = zf + ver - 0.15; for (let i = 0; i <= np; i++) { const x = lerp(-w / 2 + 0.15, w / 2 - 0.15, i / np); F.box(T.plaster, x, h * 0.45, zp, 0.3, h * 0.9, 0.3, cream, 'xXzZ'); F.box(T.paint, x, 0.31, zp, 0.32, 0.62, 0.32, trim, 'xXzZ'); E.solid({ ...E.off(lot.x, lot.z, lot.rot, x, zp), hx: 0.15, hz: 0.15, rot: lot.rot, y0: g.lo - 0.5, y1: y + h, mat: 'concrete' }); }
  F.box(T.plaster, 0, h * 0.9 + 0.12, zp, w, 0.34, 0.26, cream, 'xXyzZ');
  gableRoof(E, w + 1, d, h, 1.55, { L: T.tinPaint, col: '#a8473a', over: 0.3, litter: 0.3, r, cz, trim: '#a08a6c' }); monoRoof(E, w + 1, zf + ver + 0.5, h * 0.9 + 0.32, zf - 0.02, h + 0.22, { L: T.tinPaint, col: '#a04338', litter: 0.25, r, trim: '#a08a6c' });
  for (const s of [1, -1]) { F.push((s * w) / 2, 0, cz, (s * Math.PI) / 2); quadUV(F, T.plaster, [[-d / 2, h, 0], [d / 2, h, 0], [0, h + 1.5, 0]], [[0, 0], [d, 0], [d / 2, 1.5]], cream); F.pop(); }
  // Name board over the middle of the veranda.
  const bw = 7.2; F.box(T.concrete, 0, h + 0.75, zp + 0.34, bw + 0.3, 1.34, 0.12, '#e6dcc4', 'xXYyz'); F.quad(T.atlas, [-bw / 2, h + 0.16, zp + 0.41], [bw / 2, h + 0.16, zp + 0.41], [bw / 2, h + 1.34, zp + 0.41], [-bw / 2, h + 1.34, zp + 0.41], '#fff', E.r('school')); F.quad(T.concrete, [-bw / 2 - 0.15, h + 0.1, zp + 0.4], [bw / 2 + 0.15, h + 0.1, zp + 0.4], [bw / 2 + 0.15, h + 1.42, zp + 0.4], [-bw / 2 - 0.15, h + 1.42, zp + 0.4], '#e6dcc4');
  // Flag on its concrete stand in the yard.
  const fz = lot.d / 2 - 3.2, fp = E.off(lot.x, lot.z, lot.rot, 0, fz), fy = E.h(fp.x, fp.z) - y, H = 7.4; for (let i = 0; i < 3; i++) F.slab(T.concrete, 0, fy - 0.3, fz, 1.9 - i * 0.55, 0.42 + i * 0.16, 1.9 - i * 0.55, 0.03, '#e6e0d0'); F.bar(T.metal, [0, fy, fz], [0, fy + H, fz], 0.045, 8, '#e0ddd4', 0.03); F.lathe(T.paint, 0, fy + H, fz, [[0.03, 0], [0.07, 0.04], [0.07, 0.09], [0, 0.13]], 8, '#c9a83a');
  const R = E.r('flag'), fw = 1.75, fh = 1.05; F.gy = -1e4; F.sheet(T.atlas, 10, 5, (u, v) => [0.04 + u * fw * 0.94, fy + H - 0.15 - (1 - v) * fh - u * u * 0.22, fz + 0.12 * Math.sin(u * 7.5 + v) * u], '#fff', { uv: (u, v) => [lerp(R[0], R[2], u), lerp(R[1], R[3], v)], two: true, sway: (u) => u * 0.95 }); N.bar(T.smooth, [0.06, fy + 0.8, fz], [0.05, fy + H - 0.1, fz], 0.005, 3, '#d8d2c4');
  E.brk({ x: fp.x, z: fp.z, r: 0.3, y0: y + fy - 0.3, y1: y + fy + 1.4, mat: 'concrete', breakable: 90000 }, lot, [], null, 'flag'); E.solid({ x: fp.x, z: fp.z, hx: 0.9, hz: 0.9, rot: lot.rot, y0: y + fy - 1, y1: y + fy + 0.45, mat: 'concrete' });
  frameOut(E);
  E.solid({ ...E.off(lot.x, lot.z, lot.rot, 0, cz), hx: w / 2, hz: d / 2, rot: lot.rot, y0: g.lo - 1, y1: y + h, mat: 'brick' }); E.solid({ ...E.off(lot.x, lot.z, lot.rot, 0, cz + ver / 2), hx: w / 2 + 0.4, hz: (d + ver) / 2 + 0.4, rot: lot.rot, y0: g.lo - 1, y1: y - 0.02, mat: 'brick' });
  for (let i = 0; i < 4; i++) { const p = E.off(lot.x, lot.z, lot.rot, (i - 1.5) * bay + 1, zf + 0.6); E.loose('bench', p.x, y, p.z, lot.rot, { hx: 0.85, hy: 0.23, hz: 0.14, mass: 16, mat: 'wood' }); }
}

// ------------------------------------------------------------------ village mosque
/** Smooth dome on a low drum, with a slender brass finial. */
function dome(B, x, y, z, R, col, sides = 24, fin = '#c9a94a') {
  const prof = [[R * 1.04, 0], [R * 1.04, R * 0.16], [R * 0.98, R * 0.2]]; for (let i = 0; i <= 11; i++) { const a = (i / 11) * Math.PI * 0.5; prof.push([R * Math.pow(Math.cos(a), 0.86) * (1 + 0.05 * Math.sin(a * 2)), R * 0.2 + R * 1.08 * Math.sin(a)]); }
  B.lathe(T.wash, x, y, z, prof, sides, col); const t = y + R * 1.27; B.lathe(T.metal, x, t - 0.02, z, [[R * 0.09, 0], [R * 0.05, R * 0.07], [R * 0.1, R * 0.15], [R * 0.03, R * 0.24], [R * 0.06, R * 0.32], [R * 0.012, R * 0.4], [0, R * 0.62]], 8, fin);
}
/** Pointed arch between x0 and x1 cut in a wall plane z = 0: surround, reveal and the dark behind it. */
function arch(E, x0, x1, y0, ys, yt, depth, wallTop, white, edge, back) {
  const { F, N } = E, m = (x0 + x1) / 2, hw = (x1 - x0) / 2, n = 7, pts = []; for (let i = -n; i <= n; i++) { const t = i / n; pts.push([m + t * hw, ys + (yt - ys) * Math.pow(1 - Math.pow(Math.abs(t), 1.75), 0.72)]); }
  for (let i = 0; i < pts.length - 1; i++) { const [a, ya] = pts[i], [b, yb] = pts[i + 1]; F.quad(T.wash, [a, ya, 0], [b, yb, 0], [b, wallTop, 0], [a, wallTop, 0], white, [a, ya, b, wallTop]); F.quad(T.wash, [a, ya, -depth], [b, yb, -depth], [b, yb, 0], [a, ya, 0], tint(white, 0.7)); N.beam(T.paint, [a, ya + 0.05, 0.02], [b, yb + 0.05, 0.02], 0.05, 0.1, edge, [0, 1, 0], false); if (back) F.quad(T.smooth, [a, y0, -depth], [b, y0, -depth], [b, yb, -depth], [a, ya, -depth], back); }
  F.quad(T.wash, [x0, y0, 0], [x0, y0, -depth], [x0, ys, -depth], [x0, ys, 0], tint(white, 0.85)); F.quad(T.wash, [x1, y0, -depth], [x1, y0, 0], [x1, ys, 0], [x1, ys, -depth], tint(white, 0.85));
}
function mosque(E, it, r) {
  const lot = it.lot, { F, N } = E, g = ground(E, lot, lot.w, lot.d * 0.8), W = Math.min(11.5, lot.w * 0.7), D = 8.2, ver = 2.7, z0 = -lot.d / 2 + 1.4, zb = z0 + D, zf = zb + ver, h = 4.1, y = g.hi + 0.55, white = r.pick(['#f4f1e6', '#eef1ea', '#f2eee2']), green = r.pick(['#2f7a58', '#2a6f5e', '#3a8463']), DARK = '#2a2f2c';
  frameIn(E, lot, y, g.mid);
  F.slab(T.concrete, 0, -0.9 - (g.hi - g.lo), (z0 + zf) / 2 + 0.3, W + 1.6, 0.9 + (g.hi - g.lo), D + ver + 1.8, 0.05, '#d9d4c6'); for (let i = 0; i < 3; i++) F.slab(T.concrete, 0, -0.62, zf + 1.2 + 0.18 + i * 0.36, 3.4, 0.62 - 0.17 * (i + 1) + 0.02, 0.38, 0.02, '#d9d4c6');
  /** Wall with evenly spaced arched windows. */
  const arcade = (len, n, wd, y0, ys, yt, top, depth, back) => { const step = len / n; let a = -len / 2; for (let i = 0; i < n; i++) { const m = -len / 2 + step * (i + 0.5), x0 = m - wd / 2, x1 = m + wd / 2; F.quad(T.wash, [a, -0.02, 0], [x0, -0.02, 0], [x0, top, 0], [a, top, 0], white, [a, 0, x0, top]); if (y0 > 0.05) F.quad(T.wash, [x0, -0.02, 0], [x1, -0.02, 0], [x1, y0, 0], [x0, y0, 0], white, [x0, 0, x1, y0]); arch(E, x0, x1, y0, ys, yt, depth, top, white, green, back); if (back) { for (let k = 1; k < 5; k++) N.bar(T.paint, [lerp(x0, x1, k / 5), y0, -0.08], [lerp(x0, x1, k / 5), ys + (yt - ys) * 0.75, -0.08], 0.011, 5, green); for (const q of [0.3, 0.65]) N.box(T.paint, m, lerp(y0, ys, q), -0.08, wd, 0.025, 0.012, green, 'YyZ'); F.box(T.wash, m, y0 - 0.05, 0.05, wd + 0.24, 0.1, 0.12, green, 'xXYyZ'); } a = x1; } F.quad(T.wash, [a, -0.02, 0], [len / 2, -0.02, 0], [len / 2, top, 0], [a, top, 0], white, [a, 0, len / 2, top]); };
  room(E, W, D, z0 + D / 2, (f, len) => { if (f === 0) { arcade(len, 3, 1.35, 0, 2.05, 2.8, h, 0.25, DARK); for (const x of [-len / 3, 0, len / 3]) N.quad(T.paint, [x - 0.64, 0, -0.2], [x + 0.64, 0, -0.2], [x + 0.64, 2.1, -0.2], [x - 0.64, 2.1, -0.2], green); } else arcade(len, f === 1 ? 3 : 3, 1.05, 0.95, 2.15, 2.8, h, 0.22, DARK); });
  // Veranda with an open three-arch front.
  const vh = 3.5; for (const B of [F, N]) B.push(0, 0, zf); arcade(W, 3, 2.5, 0, 2.0, 2.95, vh, 0.28, null); for (const B of [F, N]) B.pop();
  F.quad(T.wash, [W / 2, 0, zf - 0.28], [-W / 2, 0, zf - 0.28], [-W / 2, 0.02, zf - 0.28], [W / 2, 0.02, zf - 0.28], white);
  for (const s of [-1, 1]) { F.push((s * W) / 2, 0, zb + ver / 2, (s * Math.PI) / 2); F.quad(T.wash, [-ver / 2, 0, 0], [ver / 2, 0, 0], [ver / 2, vh, 0], [-ver / 2, vh, 0], white); F.quad(T.wash, [ver / 2, 0, -0.28], [-ver / 2, 0, -0.28], [-ver / 2, vh, -0.28], [ver / 2, vh, -0.28], tint(white, 0.7)); F.pop(); }
  F.box(T.concrete, 0, vh + 0.08, zb + ver / 2, W + 0.5, 0.16, ver + 0.5, '#e6e2d6', 'xXYyzZ');
  // Parapets with a green line, corner turrets, dome, minaret.
  const band = (w, d, yy, z) => { F.box(T.wash, 0, yy + 0.3, z + d / 2 - 0.09, w + 0.16, 0.6, 0.18, white, 'xXYzZ'); F.box(T.wash, 0, yy + 0.3, z - d / 2 + 0.09, w + 0.16, 0.6, 0.18, white, 'xXYzZ'); for (const s of [-1, 1]) F.box(T.wash, s * (w / 2 - 0.02), yy + 0.3, z, 0.18, 0.6, d - 0.3, white, 'xXY'); F.box(T.paint, 0, yy + 0.06, z, w + 0.3, 0.1, d + 0.14, green, 'xXYyzZ'); };
  F.box(T.concrete, 0, h + 0.06, z0 + D / 2, W + 0.4, 0.14, D + 0.3, '#e6e2d6', 'xXYyzZ'); band(W, D, h + 0.1, z0 + D / 2); F.box(T.wash, 0, vh + 0.36, zf + 0.12, W + 0.4, 0.44, 0.16, white, 'xXYzZ'); F.box(T.paint, 0, vh + 0.17, zf + 0.13, W + 0.56, 0.08, 0.24, green, 'xXYyzZ');
  for (const sx of [-1, 1]) for (const zz of [z0 + 0.1, zb - 0.1]) { const x = sx * (W / 2 - 0.05); F.lathe(T.wash, x, h - 0.4, zz, [[0.3, 0], [0.3, 1.45], [0.38, 1.5], [0.38, 1.6], [0.26, 1.66]], 10, white); dome(F, x, h + 1.2, zz, 0.27, green, 10); }
  F.lathe(T.wash, 0, h + 0.12, z0 + D / 2, [[2.35, 0], [2.35, 0.7], [2.45, 0.74], [2.45, 0.86]], 20, white); dome(F, 0, h + 0.9, z0 + D / 2, 2.1, r.pick([green, white]), 26);
  { const x = (r() < 0.5 ? -1 : 1) * (W / 2 + 0.75), z = zf - 0.4, H = 11.5; F.box(T.wash, x, 0.9 - 0.4, z, 1.7, 2.6, 1.7, white, 'xXYzZ'); F.lathe(T.wash, x, 1.8, z, [[0.78, 0], [0.74, 0.12], [0.62, 0.2], [0.55, H - 3.4], [0.6, H - 3.3], [0.95, H - 2.9], [0.95, H - 2.72]], 12, white); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, b = ((i + 1) / 12) * TAU; N.bar(T.paint, [x + Math.cos(a) * 0.9, 1.8 + H - 2.72, z + Math.sin(a) * 0.9], [x + Math.cos(a) * 0.9, 1.8 + H - 2.1, z + Math.sin(a) * 0.9], 0.03, 5, green); F.bar(T.paint, [x + Math.cos(a) * 0.9, 1.8 + H - 2.1, z + Math.sin(a) * 0.9], [x + Math.cos(b) * 0.9, 1.8 + H - 2.1, z + Math.sin(b) * 0.9], 0.035, 5, green); }
    F.lathe(T.wash, x, 1.8 + H - 2.72, z, [[0.42, 0], [0.42, 1.9], [0.56, 1.98], [0.56, 2.1], [0.4, 2.14]], 12, white); dome(F, x, 1.8 + H - 0.6, z, 0.44, green, 12); for (const q of [0.3, 0.62]) F.lathe(T.paint, x, 1.8 + H * q, z, [[0.6, 0], [0.64, 0.03], [0.64, 0.12], [0.6, 0.15]], 12, green);
    E.solid({ ...E.off(lot.x, lot.z, lot.rot, x, z), hx: 0.85, hz: 0.85, rot: lot.rot, y0: g.lo - 1, y1: y + H, mat: 'brick' }); }
  // Name board, water tank with taps for washing.
  F.quad(T.atlas, [-2.6, vh + 0.62, zf + 0.22], [2.6, vh + 0.62, zf + 0.22], [2.6, vh + 1.42, zf + 0.22], [-2.6, vh + 1.42, zf + 0.22], '#fff', E.r(`mosque:${lot.road}`)); F.box(T.concrete, 0, vh + 1.02, zf + 0.15, 5.4, 0.96, 0.12, '#e6e2d6', 'xXYyz');
  const lp = E.at(lot, 0, zf - 1, y + 3.1); E.light({ x: lp[0], y: lp[1], z: lp[2], color: '#eaffea', power: 1.6, halo: 0.8, range: 14 }); N.box(T.glow, 0, 3.22, zf - 1, 1.2, 0.04, 0.05, '#eefff0', 'xXYyzZ');
  frameOut(E);
  E.solid({ ...E.off(lot.x, lot.z, lot.rot, 0, (z0 + zf) / 2), hx: W / 2, hz: (D + ver) / 2, rot: lot.rot, y0: g.lo - 1, y1: y + h, mat: 'brick' }); E.solid({ ...E.off(lot.x, lot.z, lot.rot, 0, (z0 + zf) / 2 + 0.3), hx: W / 2 + 0.8, hz: (D + ver) / 2 + 0.9, rot: lot.rot, y0: g.lo - 1, y1: y - 0.02, mat: 'concrete' });
}

// ------------------------------------------------------------------ brick kiln
const KILN = { w: 46, d: 17, h: 2.7, H: 38 };
function kiln(E, it, r) {
  const lot = it.lot, { F, N } = E, g = ground(E, lot, KILN.w, KILN.d), y = g.lo - 0.1, { w, d, h, H } = KILN; frameIn(E, lot, y, g.mid);
  // The oven: a long block with leaning brick walls and rounded ends, ash on top.
  const oval = (t, k) => { const a = t * TAU, e = (q) => Math.sign(q) * Math.pow(Math.abs(q), 0.62); return [e(Math.cos(a)) * (w / 2 - k), e(Math.sin(a)) * (d / 2 - k)]; }, seg = 48, top = (x, z) => h + (noise2(x * 0.6, z * 0.6, 3) - 0.5) * 0.3;
  F.sheet(T.brick, seg, 3, (u, v) => { const p = oval(u, v * 1.15); return [p[0], v * h - 0.3 * (1 - v), p[1]]; }, '#d8b8a8', { uv: (u, v) => [u * 112, v * 3.1], flip: true });
  F.sheet(T.dung, seg, 4, (u, v) => { const p = oval(u, 1.15), k = 1 - v; return [p[0] * k, v < 0.01 ? h : top(p[0] * k, p[1] * k), p[1] * k]; }, '#c9b4a4', { uv: (u, v, p) => [p[0], p[2]], flip: true });
  // Firing doors along both long sides, most bricked up, some open and sooty.
  for (const s of [-1, 1]) for (let i = 0; i < 11; i++) { const x = lerp(-w * 0.4, w * 0.4, i / 10), open = r() < 0.35; for (const B of [F, N]) B.push(x, 0, (s * d) / 2 - s * 0.35, s > 0 ? 0 : Math.PI, -0.4); const c = open ? '#1b1512' : '#a8968a'; F.quad(open ? T.smooth : T.brick, [-0.6, -0.1, 0.06], [0.6, -0.1, 0.06], [0.6, 1.3, 0.06], [-0.6, 1.3, 0.06], c); F.tri3(open ? T.smooth : T.brick, [-0.6, 1.3, 0.06], [0.6, 1.3, 0.06], [0, 1.85, 0.06], c); for (const e of [-1, 1]) { N.beam(T.brick, [e * 0.7, -0.1, 0.09], [e * 0.7, 1.35, 0.09], 0.22, 0.12, '#cfa898', [0, 0, 1]); N.beam(T.brick, [e * 0.72, 1.3, 0.09], [0, 2.0, 0.09], 0.22, 0.12, '#cfa898', [0, 0, 1]); } for (const B of [F, N]) B.pop(); }
  // Chimney: square base, then a tapering stack with iron bands and white lettering.
  F.box(T.brick, 0, h + 1, 0, 6.4, 3.4, 6.4, '#d9b0a0', 'xXYzZ'); F.box(T.concrete, 0, h + 2.75, 0, 6.8, 0.25, 6.8, '#cfc6b6', 'xXYyzZ');
  const R = (t) => lerp(2.35, 1.15, Math.pow(t, 0.9)), prof = []; for (let i = 0; i <= 10; i++) prof.push([R(i / 10), (i / 10) * H]); prof.push([1.32, H + 0.05], [1.32, H + 0.6], [0.95, H + 0.62], [0.9, H - 1]); F.lathe(T.brick, 0, h + 2.8, 0, prof, 22, '#d9a894'); for (let i = 1; i < 9; i++) F.lathe(T.rust, 0, h + 2.8 + (H * i) / 9, 0, [[R(i / 9) + 0.01, 0], [R(i / 9) + 0.05, 0.02], [R(i / 9) + 0.045, 0.14], [R(i / 9), 0.16]], 22, '#7a5a4a');
  const cr = E.r('chimney'); for (const s of [0, Math.PI]) F.sheet(T.atlas, 6, 6, (u, v) => { const yy = lerp(H * 0.36, H * 0.86, v), a = s + (u - 0.5) * 1.25, q = R(yy / H) + 0.035; return [Math.sin(a) * q, h + 2.8 + yy, Math.cos(a) * q]; }, '#efe6d6', { uv: (u, v) => [lerp(cr[0], cr[2], u), lerp(cr[1], cr[3], v)] });
  for (let i = 0; i < 46; i++) { const yy = i * 0.8; N.bar(T.rust, [R(yy / H) + 0.14, h + 2.9 + yy, -0.2], [R(yy / H) + 0.14, h + 2.9 + yy, 0.2], 0.016, 4, '#6a5548'); }
  // Steps up the side, a tin shelter on top, bricks waiting to be loaded.
  for (let i = 0; i < 9; i++) F.slab(T.brick, -w * 0.3, -0.4, d / 2 + 1.7 - i * 0.24, 2.2, 0.4 + (i + 1) * 0.3, 0.3, 0.02, '#d0b0a0');
  for (const x of [-w * 0.28, w * 0.24]) { const hh = 2.3; for (const a of [-1, 1]) for (const b of [-1, 1]) N.bar(T.bamboo, [x + a * 3, h - 0.2, b * 2.6 + 0.2], [x + a * 3, h + hh + (b < 0 ? 0.6 : 0), b * 2.6 + 0.2], 0.05, 6, '#e6dcc0'); F.quad(T.tinRust, [x - 3.6, h + hh - 0.1, 3.4], [x + 3.6, h + hh - 0.1, 3.4], [x + 3.6, h + hh + 0.72, -3.2], [x - 3.6, h + hh + 0.72, -3.2]); F.quad(T.tin, [x + 3.6, h + hh - 0.13, 3.4], [x - 3.6, h + hh - 0.13, 3.4], [x - 3.6, h + hh + 0.69, -3.2], [x + 3.6, h + hh + 0.69, -3.2], '#4c463d'); }
  for (let i = 0; i < 7; i++) { const x = lerp(-w * 0.4, w * 0.42, r()), z = (r() < 0.5 ? -1 : 1) * d * 0.27; if (Math.abs(x) < 4.4) continue; F.box(T.stack, x, h + 0.55, z, r.range(1.2, 2.6), 1.3, 1.1, '#e0a894', 'xXYzZ'); }
  // Company board at the gate.
  const zz = lot.d / 2 - 1.2; F.quad(T.atlas, [-4.2, 2.1, zz], [4.2, 2.1, zz], [4.2, 3.35, zz], [-4.2, 3.35, zz], '#fff', E.r('kiln')); F.quad(T.tinRust, [4.2, 2.1, zz - 0.04], [-4.2, 2.1, zz - 0.04], [-4.2, 3.35, zz - 0.04], [4.2, 3.35, zz - 0.04]); for (const s of [-4, 0, 4]) F.bar(T.rust, [s, -0.4, zz - 0.06], [s, 3.5, zz - 0.06], 0.05, 6, '#8c7464');
  frameOut(E);
  E.solid({ x: lot.x, z: lot.z, hx: w / 2 - 0.5, hz: d / 2 - 0.5, rot: lot.rot, y0: y - 1, y1: y + h, mat: 'brick' }); for (const s of [-4, 0, 4]) E.solid({ ...E.off(lot.x, lot.z, lot.rot, s, zz - 0.06), r: 0.07, y0: y - 1, y1: y + 3.4, mat: 'metal' });
}
/** One drying row of green (still grey) bricks, or a finished red stack. */
function kilnRows(E, it, r) {
  const { x, z, rot, w } = it, { F, N } = E;
  if (it.red) { const g = E.low(x, z, w * 0.4, rot), h = r.range(1.5, 2.2), d = it.d; F.push(x, g, z, rot); F.gy = g; F.box(T.stack, 0, h / 2 - 0.1, 0, w, h + 0.2, d, tint(r.pick(['#e6a890', '#dc9c84', '#ecb8a0']), 1)); for (let i = 0; i < 3; i++) F.box(T.stack, r.range(-0.4, 0.4) * w, h + 0.12, r.range(-0.25, 0.25) * d, r.range(0.6, 1.6), 0.26, 0.7, '#e6a890'); F.pop(); E.solid({ x, z, hx: w / 2, hz: d / 2, rot, y0: g - 0.5, y1: g + h, mat: 'brick' }); return; }
  const n = Math.max(1, Math.round(w / 4)), c = Math.cos(rot), s = Math.sin(rot), h = r.range(0.75, 1.05), L = r() < 0.18 ? 0 : 1;
  for (let i = 0; i < n; i++) {
    const lx = -w / 2 + (i + 0.5) * (w / n), px = x + lx * c, pz = z - lx * s, g = E.low(px, pz, 1, rot), hh = h * r.range(0.85, 1.05); F.push(px, g, pz, rot); F.gy = g; const m = F.mark(); F.box(T.stack, 0, hh / 2 - 0.05, 0, w / n - 0.04, hh + 0.1, 0.52, tint('#a7a59c', r.range(0.92, 1.06)));
    if (L) F.sheet(T.tarp, 4, 4, (u, v) => { const a = (v - 0.5) * 2; return [(u - 0.5) * (w / n), hh + 0.16 * (1 - Math.abs(a)) - 0.24 * Math.max(0, Math.abs(a) - 0.75), a * 0.48]; }, it.cover, { uv: (u, v) => [u * 3 + i, v], flip: true, two: true, sway: (u, v) => (Math.abs(v - 0.5) > 0.45 ? 0.15 : 0) }); const rg = F.since(m); F.pop();
    N.push(px, g, pz, rot); N.gy = g; for (let k = 0; k < 8; k++) { N.push((r() - 0.5) * 3, r() * 0.05, (r() - 0.5) * 0.5, r() * 3, r.range(-0.3, 0.3)); N.slab(T.smooth, 0, 0, 0, 0.115, 0.07, 0.24, 0.006, '#a59c8c'); N.pop(); } N.pop();
    E.brk({ x: px, z: pz, hx: w / n / 2, hz: 0.28, rot, y0: g - 0.5, y1: g + hh, mat: 'brick', breakable: 1300 }, it, [E.farRange(it, rg, i)], (info) => { for (let k = 0; k < 5; k++) E.toss('brick', px + (r() - 0.5) * 2, g + r(), pz + (r() - 0.5) * 0.4, info, 2.6); }, i);
  }
}

// ------------------------------------------------------------------ steps down to the water
function ghat(E, it, r) {
  const { x, z, rot, len, y0, y1 } = it, { F, N } = E, w = it.w, n = Math.max(4, Math.round((y0 - y1) / 0.17)), tile = r() < 0.5; // rot: +Z points at the water; x,z = top edge
  F.push(x, 0, z, rot); N.push(x, 0, z, rot); F.gy = N.gy = it.water - 0.3;
  F.slab(T.concrete, 0, y0 - 1.6, -1.1, w + 0.7, 1.68, 2.3, 0.04, '#e0d8c6');
  for (let i = 0; i < n; i++) { const t = i / n, yy = lerp(y0, y1, (i + 1) / n), zz = lerp(0.02, len, t), dz = len / n; F.box(T.concrete, 0, yy - 0.5, zz + dz / 2, w, 1, dz + 0.02, tile ? '#d9a48c' : '#d6cfbe', 'xXYZ'); N.box(T.concrete, 0, yy + 0.012, zz + dz - 0.03, w, 0.03, 0.08, '#efe8d6', 'YZ', true); }
  for (const s of [-1, 1]) { const a = [(s * (w + 0.35)) / 2, y0 + 0.28, -0.1], b = [(s * (w + 0.35)) / 2, y1 + 0.38, len + 0.1]; F.beam(T.concrete, [a[0], a[1] - 0.5, a[2]], [b[0], b[1] - 0.5, b[2]], 0.35, 1.1, '#cfc7b4', [0, 1, 0]); F.slab(T.concrete, a[0], y0 - 0.6, -0.35, 0.55, 1.35, 0.55, 0.05, '#e6dfcc'); }
  if (it.big) for (const s of [-1, 1]) { const bx = s * (w / 2 + 1.1); F.slab(T.concrete, bx, y0 - 0.5, -1.2, 1, 0.95, 2.2, 0.04, '#dcd4c0'); }
  F.pop(); N.pop();
  for (const s of [-1, 1]) E.solid({ ...E.off(x, z, rot, (s * (w + 0.35)) / 2, len / 2), hx: 0.18, hz: len / 2, rot, y0: y1 - 1, y1: (y0 + y1) / 2 + 0.3, mat: 'concrete' });
  for (let i = 0; i < 3; i++) { const p = E.off(x, z, rot, r.range(-0.4, 0.4) * w, -0.6 - r() * 0.8); E.loose(r.pick(['jug', 'bucket', 'pot', 'basket']), p.x, y0 + 0.08, p.z, r() * 6, { hx: 0.16, hy: 0.16, hz: 0.16, mass: 4, mat: 'metal' }); }
}

/** Shore-operated lift net: a cross of long bent poles carrying a square net, hung from a bamboo jib. */
function liftnet(E, it, r) {
  const { x, z, rot } = it, { N, X } = E, wy = it.water, up = r.range(1.2, 2.6), half = 3.6, cz = 8.4, cy = wy + up + 2.7; for (const B of [N, X]) { B.push(x, 0, z, rot); B.gy = wy; }
  const g = E.h(x, z), tip = [0, cy + 0.35, cz], c = '#d8caa0', J = (B, s) => { for (const e of [-1, 1]) { B.bar(T.bamboo, [e * 1.5, g - 0.4, 0], [e * 0.25, tip[1] - 0.3, cz - 0.6], 0.06, s, c, 0.04); B.bar(T.bamboo, [e * 1.3, g - 0.3, 0.1], [e * 0.5, g + 3.3, -3.2], 0.05, s, c); } B.bar(T.bamboo, [-1.7, g + 0.4, 0], [1.7, g + 0.4, 0], 0.05, s, c); };
  J(N, 6); J(X, 3); N.bar(T.bamboo, [-0.6, g + 3.2, -3.1], [0.6, g + 3.2, -3.1], 0.04, 5, c); N.bar(T.smooth, [0, g + 3.2, -3.1], tip, 0.012, 4, '#8c8264'); N.bar(T.smooth, [0, g + 3.2, -3.1], [0.4, g - 0.05, -5.4], 0.012, 4, '#8c8264'); N.lathe(T.mud, 0.4, g - 0.1, -5.5, [[0.16, 0], [0.2, 0.12], [0.1, 0.28], [0, 0.3]], 7, '#8c7a68');
  const corner = (i, j) => [i * half, wy + up, cz + j * half];
  for (const i of [-1, 1]) for (const j of [-1, 1]) { const k = corner(i, j); let p = [0, cy, cz]; for (let q = 1; q <= 5; q++) { const t = q / 5, n = [lerp(0, k[0], t), cy + (k[1] - cy) * t * t, lerp(cz, k[2], t)]; N.bar(T.bamboo, p, n, 0.03, 5, c, 0.026); X.bar(T.bamboo, p, n, 0.03, 3, c); p = n; } }
  const nt = E.q.mobile ? 9 : 15, f = (u, v) => { const a = 2 * u - 1, b = 2 * v - 1; return [a * half, wy + up - 1.5 * (1 - a * a) * (1 - b * b) - 0.12 * (1 - Math.abs(a)) * (1 - Math.abs(b)), cz + b * half]; };
  N.sway = 0.1; for (let i = 0; i <= nt; i++) for (let k = 0; k < 8; k++) { const e = i === 0 || i === nt ? 0.016 : 0.0065, col = i === 0 || i === nt ? '#6a6a58' : '#8fa39a'; N.bar(T.smooth, f(i / nt, k / 8), f(i / nt, (k + 1) / 8), e, 3, col); N.bar(T.smooth, f(k / 8, i / nt), f((k + 1) / 8, i / nt), e, 3, col); } N.sway = 0;
  for (const B of [N, X]) B.pop(); E.brk({ x, z, hx: 1.6, hz: 0.25, rot, y0: g - 0.5, y1: g + 2.4, mat: 'bamboo', breakable: 700 }, it, null);
}

/** Bamboo footbridge: crossed poles every few steps, two or three poles to walk on, one to hold. */
function footbridge(E, it, r) {
  const { ax, az, bx, bz } = it, len = Math.hypot(bx - ax, bz - az), rot = Math.atan2(bx - ax, bz - az), { F, N } = E, n = Math.round(len / 2.7), h = E.ctx.terrain.gridHeight, wy = WATER_Y; F.push(ax, 0, az, rot); N.push(ax, 0, az, rot); F.gy = N.gy = wy;
  const y0 = h(ax, az) + 0.12, y1 = h(bx, bz) + 0.12, Y = (t) => lerp(y0, y1, t) + (Math.max(wy + 2.2, lerp(y0, y1, t)) - lerp(y0, y1, t)) * smooth(0, 0.16, Math.min(t, 1 - t)) + 0.25 * Math.sin(t * Math.PI), c = ['#e6dcc0', '#d0c39c', '#bdb088']; let prev = null;
  for (let i = 0; i <= n; i++) {
    const t = i / n, z = t * len, y = Y(t), wob = r.gauss() * 0.07, bed = Math.min(h(lerp(ax, bx, t), lerp(az, bz, t)), y - 0.4) - 0.3;
    if (i && i < n) { const dx = Math.min(1.1, (y - bed) * 0.22 + 0.2); N.bar(T.bamboo, [-dx, bed, z + wob], [dx * 0.45, y + 1.15, z - wob], 0.042, 6, r.pick(c)); N.bar(T.bamboo, [dx, bed, z - wob], [-dx * 0.45, y + 0.75, z + wob], 0.042, 6, r.pick(c)); }
    if (prev) { for (const x of [-0.13, 0, 0.13]) F.bar(T.bamboo, [x, prev[0], prev[1] - 0.1], [x + r.gauss() * 0.02, y, z + 0.1], 0.038, 5, r.pick(c)); N.bar(T.bamboo, [0.42, prev[0] + 0.98, prev[1] - 0.15], [0.42, y + 0.98, z + 0.15], 0.022, 5, r.pick(c)); }
    prev = [y, z];
  }
  F.pop(); N.pop();
}

// ------------------------------------------------------------------ planning
export function planPlaces(ctx, P) {
  const { layout: L, terrain } = ctx, r = makeRng(4242), S = L.river.samples;
  // Brick kiln yard: drying rows of green bricks, red stacks ready for sale.
  const kl = L.lots.find((l) => l.kind === 'kiln'), pad = L.pads.find((p) => p.zone === 'kiln');
  if (kl && pad) {
    const covers = ['#cfd0c8', '#b8bcb4', '#3f7fa8', '#d8d2c0'];
    for (let j = 0; j < 17; j++) for (let i = 0; i < 6; i++) { const w = 16, x = pad.x - pad.rx * 0.78 + 8 + i * 20 + (j % 2) * 3, z = pad.z - pad.rz * 0.62 + j * 4.4 + (j > 8 ? 5 : 0); if (i > 3 && j < 7) continue; if (r() < 0.12) continue; let ok = true; for (const k of [-0.5, 0, 0.5]) if (!P.open(x + k * w, z, 1, 1.5, 2) || Math.hypot((x - pad.x) / pad.rx, (z - pad.z) / pad.rz) > 0.86) ok = false; if (!ok) continue; P.add({ k: 'kilnRows', x, z, rot: r.gauss() * 0.012, w, cover: covers[(j >> 2) % 4] }); for (const k of [-0.4, -0.2, 0, 0.2, 0.4]) P.block(x + k * w, z, 1.4); L.reserve(x, z, w + 2, 3.4, 0); }
    for (let i = 0; i < 26; i++) { const x = pad.x + r.range(0.18, 0.84) * pad.rx, z = pad.z - r.range(0.12, 0.8) * pad.rz, w = r.range(3, 6), d = r.range(1.4, 2.4); if (!P.open(x, z, w * 0.6, 2, 1) || Math.hypot((x - pad.x) / pad.rx, (z - pad.z) / pad.rz) > 0.9) continue; P.add({ k: 'kilnRows', red: true, x, z, rot: Math.round(r() * 2) * (Math.PI / 2) + r.gauss() * 0.04, w, d }); P.block(x, z, w * 0.62); L.reserve(x, z, w + 1.5, w + 1.5, 0); }
    for (let i = 0; i < 6; i++) { const x = pad.x + r.range(-0.7, 0.8) * pad.rx, z = pad.z + r.range(-0.8, 0.8) * pad.rz, R = r.range(1.6, 2.6); if (P.open(x, z, R, 1.5, 1)) { P.add({ k: 'heap', x, z, r: R, h: R * 0.55, mat: r.pick(['clay', 'chips', 'soil']) }); P.block(x, z, R); } }
    for (let i = 0; i < 5; i++) { const x = pad.x + r.range(-0.5, 0.8) * pad.rx, z = pad.z - r.range(0, 0.8) * pad.rz; if (P.open(x, z, 1.5, 1, 1)) { P.add({ k: 'cart', x, z, rot: r() * 6 }); P.block(x, z, 1.5); } }
  }
  // Ghats at the ponds: from the bank that faces the nearest houses.
  const wet = [];
  const steps = (x, z, dx, dz, water, w, big) => {
    // Walk outwards from the water until the bank is reached, then a little up it.
    const rot = Math.atan2(-dx, -dz); let d = 0; while (d < 60 && terrain.gridHeight(x + dx * d, z + dz * d) < water + 0.02) d += 0.25; if (d >= 60) return null;
    let e = d, y0 = 0; while (e < d + 16) { y0 = terrain.gridHeight(x + dx * e, z + dz * e); if (y0 > water + (big ? 2.2 : 1.05) || terrain.gridHeight(x + dx * (e + 1), z + dz * (e + 1)) - y0 < 0.05 && y0 > water + 0.55) break; e += 0.25; }
    const tx = x + dx * e, tz = z + dz * e, y1 = water - 0.55, len = Math.max(2.4, (y0 - y1) / 0.17 * 0.34, e - d + 1.6); if (L.roadAt(tx, tz)?.edge < 2.5) return null;
    P.add({ k: 'ghat', x: tx, z: tz, rot, len, w, y0: y0 + 0.08, y1, water, big }); P.block(tx, tz, w * 0.7); P.block(tx - dx * len, tz - dz * len, w * 0.6); L.reserve(tx - dx * len * 0.4, tz - dz * len * 0.4, w + 3, len + 6, rot); return { x: tx, z: tz, sx: x + dx * (d - 0.4), sz: z + dz * (d - 0.4), dx, dz, rot };
  };
  for (const p of L.ponds) { let best = null, bd = 1e9; for (const l of L.lotsNear(p.x, p.z, 90)) { const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < bd) { bd = d; best = l; } } const a = best ? Math.atan2(best.z - p.z, best.x - p.x) : r() * TAU; for (const k of [0, 0.5, -0.5, 1, -1]) if (steps(p.x, p.z, Math.cos(a + k), Math.sin(a + k), p.y, r.range(2.4, 3.4), false)) break; }
  // River ghats: at the poi, and below each red bridge.
  const bank = (i, side) => { const s = S[clamp(i, 1, S.length - 2)], q = S[clamp(i + 1, 1, S.length - 1)], tx = q.x - s.x, tz = q.z - s.z, l = Math.hypot(tx, tz); return { x: s.x, z: s.z, dx: (-tz / l) * side, dz: (tx / l) * side, tx: tx / l, tz: tz / l }; };
  const nearest = (x, z) => { let b = 0, d = 1e9; S.forEach((s, i) => { const e = (s.x - x) ** 2 + (s.z - z) ** 2; if (e < d) { d = e; b = i; } }); return b; };
  const spots = []; const gp = L.poi.ghat; if (gp) spots.push([nearest(gp.x, gp.z), gp.x < S[nearest(gp.x, gp.z)].x ? 1 : -1, true]);
  for (const b of L.bridges) if (b.style === 'redrail') { const m = P.at(b.road, (b.s0 + b.s1) / 2, 0), i = nearest(m.x, m.z); spots.push([i + 5, 1, false], [i - 5, -1, false]); }
  for (const [i, sd, big] of spots) { let q = null; for (const j of [0, 1, -1, 2, -2, 3]) { const b = bank(i + j, sd); q = steps(b.x, b.z, b.dx, b.dz, WATER_Y, big ? 6.5 : 3.6, true); if (q) { wet.push({ ...q, tx: b.tx, tz: b.tz, big }); break; } } }
  // Lift nets along the quieter reaches.
  // Most of them where the roads run beside or over the water.
  let nets = 0; const reach = []; for (let i = 232; i < 470; i += 6) reach.push(i); for (let i = 60; i < 220; i += 14) reach.push(i);
  for (const i of reach) { if (nets >= 9 || (i >= 230 && nets >= 7)) continue; const sd = r() < 0.5 ? -1 : 1, b = bank(i, sd), e = RIVER_HW + 0.5; let d = e - 4; while (d < 60 && terrain.gridHeight(b.x + b.dx * d, b.z + b.dz * d) < WATER_Y + 0.35) d += 0.3; const x = b.x + b.dx * d, z = b.z + b.dz * d, a = L.nearestRoad(x, z); if (a.dist < 18 || r() < 0.4) continue; if (L.roadAt(x, z) || P.clash(x, z, 4) || P.lotGap(x, z, 6) < 5) continue; P.add({ k: 'liftnet', x, z, rot: Math.atan2(-b.dx, -b.dz), water: WATER_Y }); P.block(x, z, 3); L.reserve(x, z, 8, 8, 0); nets++; }
  // One bamboo footbridge where two villages face each other across the water.
  { const i = nearest(262, 300); for (const j of [0, 3, -3, 6, -6, 10]) { const b = bank(i + j, 1); let d0 = 20, d1 = 20; while (d0 < 60 && terrain.gridHeight(b.x + b.dx * d0, b.z + b.dz * d0) < WATER_Y + 0.9) d0 += 0.3; while (d1 < 60 && terrain.gridHeight(b.x - b.dx * d1, b.z - b.dz * d1) < WATER_Y + 0.9) d1 += 0.3; const ax = b.x - b.dx * d1, az = b.z - b.dz * d1, bx = b.x + b.dx * d0, bz = b.z + b.dz * d0; if (L.roadAt(ax, az)?.edge < 6 || L.roadAt(bx, bz)?.edge < 6) continue; P.add({ k: 'footbridge', x: b.x, z: b.z, ax, az, bx, bz }); L.reserve(ax, az, 4, 6, 0); L.reserve(bx, bz, 4, 6, 0); break; } }
  P.moorings = wet;
}

// ------------------------------------------------------------------ boats
/** Moored and drifting boats: always in the prop pool, only moved when somebody can see them. */
export function createWaterLife(ctx, pool, spots) {
  const { layout: L, phys, terrain } = ctx, r = makeRng(77), list = [], S = L.river.samples;
  const add = (name, x, z, rot, len, path) => { const b = { id: pool.add(name, x, WATER_Y, z, rot), x, z, rot, ph: r() * 9, len, path }; if (b.id < 0) return; list.push(b); if (!path) phys.addStatic({ x, z, hx: len * 0.17, hz: len * 0.42, rot, y0: WATER_Y - 1, y1: WATER_Y + 0.55, mat: 'wood' }); };
  for (const w of spots) { const n = w.big ? 5 : 2; for (let i = 0; i < n; i++) { const roof = r() < 0.45, len = roof ? 9.2 : 6.8, o = (i - (n - 1) / 2) * 3 + (w.big ? (i > 2 ? 3 : -3) : i ? 3.6 : -3.6); let out = len * 0.42 + r.range(0.4, 1.4), x = 0, z = 0; const at = () => { x = w.sx + w.tx * o - w.dx * out; z = w.sz + w.tz * o - w.dz * out; return terrain.gridHeight(x, z); }; while (at() > WATER_Y - 0.4 && out < 22) out += 0.5; if (out >= 22) continue; add(roof ? 'boatRoof' : 'boat', x, z, Math.atan2(w.dx, w.dz) + r.gauss() * 0.22, len, null); } }
  for (const [i, dir, off] of [[218, 1, 7], [262, -1, -9], [300, 1, 11], [240, -1, -4], [120, 1, 6]]) add('boatMan', S[i].x, S[i].z, 0, 6.8, { i, dir, off, t: 0 });
  const e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), p = new THREE.Vector3(); let clock = 0;
  return {
    list,
    update(dt) {
      clock += dt; const c = ctx.camera.position;
      for (const b of list) {
        if (b.path) { // drifting along the river, turning back at the ends of its beat
          const k = b.path; k.t += dt * 0.12 * k.dir; if (Math.abs(k.t) > 22) k.dir = -Math.sign(k.t); const f = clamp(k.i + k.t, 1, S.length - 3), i = Math.floor(f), t = f - i, A = S[i], B = S[i + 1], tx = B.x - A.x, tz = B.z - A.z, l = Math.hypot(tx, tz) || 1;
          b.x = A.x + tx * t - (tz / l) * k.off; b.z = A.z + tz * t + (tx / l) * k.off; const want = Math.atan2(tx * k.dir, tz * k.dir); let d = want - b.rot; d = Math.atan2(Math.sin(d), Math.cos(d)); b.rot += d * Math.min(1, dt * 0.3);
        }
        if ((b.x - c.x) ** 2 + (b.z - c.z) ** 2 > 260 * 260 && b.seen) continue; b.seen = true;
        const w = clock * 0.9 + b.ph; e.set(Math.sin(w * 0.8) * 0.016, b.rot, Math.sin(w * 1.13) * 0.035); q.setFromEuler(e); p.set(b.x, WATER_Y - 0.12 + Math.sin(w) * 0.03, b.z); pool.set(b.id, p, q);
      }
    },
  };
}

// ------------------------------------------------------------------ smoke over the kiln
/** A tall lazy plume, one draw call, animated on the graphics card. */
export function createKilnSmoke(ctx) {
  const lot = ctx.layout.lots.find((l) => l.kind === 'kiln'); if (!lot) return { update() {} };
  const n = ctx.q.mobile ? 22 : 40, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const s = new Float32Array(n * 2), r = makeRng(5); for (let i = 0; i < n; i++) { s[i * 2] = i / n; s[i * 2 + 1] = r(); } g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 2)); g.instanceCount = n;
  const y = ctx.terrain.height(lot.x, lot.z) + KILN.h + 2.8 + KILN.H;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uOrigin: { value: new THREE.Vector3(lot.x, y, lot.z) }, uClock: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) } }]),
    vertexShader: `#include <common>
      #include <fog_pars_vertex>
      attribute vec2 aS; uniform vec3 uOrigin; uniform float uClock; varying vec2 vP; varying float vA; varying float vR;
      void main(){ float t=fract(aS.x+uClock*.021), r=aS.y; vP=position.xy; vR=r*40.; float up=pow(t,.62)*46.; vec3 c=uOrigin+vec3(t*t*88.+sin(t*7.+r*6.)*4.*t, up+cos(r*30.+t*5.)*2.5*t, t*t*30.+sin(r*50.+t*6.)*4.*t); float s=1.1+t*17.*(.7+.6*r); vA=smoothstep(0.,.03,t)*pow(1.-t,1.5)*.62;
        vec4 mvPosition=viewMatrix*vec4(c,1.); float a=r*6.3+t*2.; mvPosition.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*s; gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      uniform vec3 uLight; varying vec2 vP; varying float vA; varying float vR;
      float h(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*37.); }
      float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y); }
      void main(){ float d=length(vP); vec2 q=vP*2.2+vR; float n=ns(q)*.55+ns(q*2.3)*.3+ns(q*5.1)*.15; float a=smoothstep(1.,.15,d+(.5-n)*.75)*vA; if(a<.004) discard; gl_FragColor=vec4(uLight*(.30+.32*n+.10*vP.y),a);
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 20; mesh.name = 'kilnSmoke'; ctx.scene.add(mesh);
  return { update(dt) { const c = ctx.camera.position, on = Math.hypot(c.x - lot.x, c.z - lot.z) < ctx.q.viewDist * 1.25; mesh.visible = on; if (!on) return; m.uniforms.uClock.value += dt; m.uniforms.uLight.value.setScalar(1 - 0.93 * ctx.atm.night); } };
}
