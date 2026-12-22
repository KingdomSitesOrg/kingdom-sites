// Loose things on the pavements: parked cycle rickshaws and motorbikes, carts,
// stools, crates, drums. Instanced, and real bodies: hit one and it tumbles.

import * as THREE from 'three';
import { makeRng } from '../core/util.js';
import { CityBuilder, Pool, xf, col, shade } from './city-kit.js';

const TYRE = col('#1b1a19'), CHROME = col('#a9adae'), WOOD = col('#7d5a3a'), RED = col('#a3221d');

function wheel(b, P, x, y, z, r, t = 0.035, rim = CHROME, spokes = 7) {
  b.add(P, new THREE.TorusGeometry(r - t, t, 4, 14), xf(x, y, z, Math.PI / 2), TYRE); b.add(P, new THREE.TorusGeometry(r - t * 2.4, t * 0.5, 3, 12), xf(x, y, z, Math.PI / 2), rim);
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI * 2; b.cyl(P, 0.007, 0.007, r - t * 2.4, 3, new THREE.Matrix4().multiplyMatrices(xf(x, y, z, 0, a), xf(0, (r - t * 2.4) / 2, 0)), rim, false); }
  b.cyl(P, 0.035, 0.035, 0.11, 6, xf(x, y, z, 0, 0, Math.PI / 2), rim);
}
function rickshaw(P) { // the painted pedal rickshaw; instance colour tints it, so panels are pale
  const b = new CityBuilder({ paint: P }), fr = col('#8c2f2a'), pan = [0.9, 0.9, 0.9];
  wheel(b, P, 0.43, 0.35, -0.5, 0.35); wheel(b, P, -0.43, 0.35, -0.5, 0.35); wheel(b, P, 0, 0.35, 1.0, 0.35);
  b.bar(P, [-0.5, 0.35, -0.5], [0.5, 0.35, -0.5], 0.02, 5, CHROME); b.bar(P, [0, 0.42, -0.4], [0, 0.42, 0.45], 0.022, 5, fr); b.bar(P, [0, 0.42, 0.45], [0, 0.92, 0.42], 0.02, 5, fr); b.bar(P, [0, 0.8, 0.42], [0, 0.86, 0.82], 0.02, 5, fr); b.bar(P, [0, 0.42, 0.45], [0, 0.72, 0.86], 0.02, 5, fr);
  b.bar(P, [0, 1.0, 0.78], [0, 0.72, 0.88], 0.018, 5, CHROME); for (const s of [-1, 1]) b.bar(P, [s * 0.05, 0.72, 0.88], [s * 0.05, 0.35, 1.0], 0.014, 4, CHROME); b.tube(P, [[-0.27, 1.0, 0.6], [-0.2, 1.05, 0.76], [0.2, 1.05, 0.76], [0.27, 1.0, 0.6]], 0.013, 5, CHROME);
  b.box(P, 0.16, 0.07, 0.26, xf(0, 0.97, 0.38), TYRE); b.box(P, 0.05, 0.03, 0.6, xf(0, 0.72, 1.0, 0, -0.2), CHROME);
  // Seat box with painted panels, cushions, footrest.
  b.box(P, 0.92, 0.34, 0.5, xf(0, 0.62, -0.5), pan); b.box(P, 0.96, 0.05, 0.56, xf(0, 0.81, -0.48), RED); b.box(P, 0.86, 0.09, 0.44, xf(0, 0.87, -0.45), col('#7a1b3a')); b.box(P, 0.88, 0.46, 0.08, xf(0, 1.12, -0.73, 0, -0.16), col('#8a2146')); b.box(P, 0.9, 0.5, 0.03, xf(0, 1.1, -0.8, 0, -0.16), pan); b.box(P, 0.9, 0.04, 0.42, xf(0, 0.42, 0.02), WOOD); for (const s of [-1, 1]) { b.box(P, 0.05, 0.22, 0.5, xf(s * 0.46, 0.98, -0.5), pan); b.bar(P, [s * 0.46, 0.44, 0.2], [s * 0.46, 0.84, -0.2], 0.016, 4, CHROME); }
  // Hood, half open: ribs and cloth.
  const rib = (a, w, h) => { const pts = []; for (let i = 0; i <= 6; i++) { const t = (i / 6) * Math.PI; pts.push([Math.cos(t) * w, 1.05 + Math.sin(t) * h * Math.cos(a), -0.6 + Math.sin(t) * h * Math.sin(a)]); } return pts; };
  const R = [rib(-0.75, 0.47, 0.62), rib(-0.25, 0.48, 0.8), rib(0.28, 0.48, 0.86), rib(0.72, 0.47, 0.8)], hood = [0.62, 0.62, 0.62];
  for (let k = 0; k < 3; k++) for (let i = 0; i < 6; i++) { b.quad(P, R[k][i], R[k + 1][i], R[k + 1][i + 1], R[k][i + 1], hood); b.quad(P, R[k][i], R[k][i + 1], R[k + 1][i + 1], R[k + 1][i], shade(hood, 0.6)); }
  b.box(P, 0.5, 0.26, 0.02, xf(0, 0.5, -0.78), [0.95, 0.8, 0.3]); b.box(P, 0.36, 0.16, 0.022, xf(0, 0.5, -0.785), [0.2, 0.4, 0.75]);
  return b.geometry(P);
}
function motorbike(P) {
  const b = new CityBuilder({ paint: P }), body = [0.85, 0.85, 0.85], dk = col('#232425');
  wheel(b, P, 0, 0.3, -0.62, 0.3, 0.05, CHROME, 6); wheel(b, P, 0, 0.3, 0.68, 0.3, 0.045, CHROME, 6);
  b.box(P, 0.24, 0.3, 0.36, xf(0, 0.42, 0.02), dk); for (let i = 0; i < 4; i++) b.box(P, 0.28, 0.018, 0.2, xf(0, 0.46 + i * 0.05, 0.12), CHROME); b.add(P, new THREE.SphereGeometry(0.2, 9, 6), xf(0, 0.83, 0.17, 0, 0.25, 0, 0.75, 0.72, 1.35), body); b.box(P, 0.24, 0.09, 0.66, xf(0, 0.8, -0.38, 0, 0.05), dk); b.box(P, 0.2, 0.17, 0.42, xf(0, 0.7, -0.5, 0, 0.15), body); b.box(P, 0.15, 0.03, 0.46, xf(0, 0.64, 0.7, 0, 0.1), body); b.box(P, 0.16, 0.03, 0.4, xf(0, 0.66, -0.76, 0, -0.35), dk);
  for (const s of [-1, 1]) { b.bar(P, [s * 0.09, 0.3, 0.68], [s * 0.09, 0.95, 0.42], 0.02, 5, CHROME); b.bar(P, [s * 0.09, 0.3, -0.62], [s * 0.1, 0.68, -0.52], 0.024, 5, CHROME); b.bar(P, [s * 0.06, 1.0, 0.4], [s * 0.36, 1.05, 0.28], 0.014, 5, dk); b.bar(P, [s * 0.24, 1.04, 0.33], [s * 0.28, 1.22, 0.34], 0.006, 3, dk); b.box(P, 0.13, 0.08, 0.02, xf(s * 0.29, 1.25, 0.34), dk); }
  b.cyl(P, 0.09, 0.075, 0.09, 10, xf(0, 0.95, 0.5, 0, Math.PI / 2), CHROME); b.cyl(P, 0.045, 0.035, 0.62, 7, xf(0.15, 0.3, -0.42, 0, Math.PI / 2 - 0.1), CHROME); b.box(P, 0.12, 0.09, 0.03, xf(0, 0.72, -0.84), col('#b3201b')); b.box(P, 0.17, 0.1, 0.012, xf(0, 0.6, -0.87, 0, -0.2), [0.75, 0.75, 0.7]); b.bar(P, [0.05, 0.28, 0], [0.26, 0.02, -0.06], 0.012, 4, dk);
  return b.geometry(P);
}
function cart(P, fruit) { // three-wheeled van or a tea stall on wheels
  const b = new CityBuilder({ paint: P }), r = makeRng(fruit ? 5 : 9);
  wheel(b, P, 0.52, 0.33, -0.45, 0.33); wheel(b, P, -0.52, 0.33, -0.45, 0.33); wheel(b, P, 0, 0.33, 0.95, 0.33); b.bar(P, [-0.55, 0.33, -0.45], [0.55, 0.33, -0.45], 0.022, 5, TYRE); b.bar(P, [0, 0.4, -0.4], [0, 0.55, 0.9], 0.022, 5, col('#5a2c28')); b.bar(P, [0, 0.33, 0.95], [0, 0.98, 0.8], 0.018, 5, CHROME); b.bar(P, [-0.27, 1.0, 0.68], [0.27, 1.0, 0.68], 0.014, 5, CHROME);
  for (let i = 0; i < 7; i++) b.box(P, 0.145, 0.03, 1.45, xf(-0.46 + i * 0.153, 0.72, -0.35, r.range(-0.01, 0.01)), shade(WOOD, r.range(0.75, 1.25)));
  if (fruit) {
    for (const s of [-1, 1]) b.box(P, 0.03, 0.13, 1.45, xf(s * 0.53, 0.8, -0.35), RED); for (const s of [-1.06, 0.36]) b.box(P, 1.06, 0.13, 0.03, xf(0, 0.8, s), RED);
    const cs = ['#d97a1c', '#b8241c', '#e2c12c', '#7a9a2c'].map(col); for (let k = 0; k < 4; k++) for (let i = 0; i < 12; i++) { const x = (k % 2 ? 0.26 : -0.26) + r.range(-0.19, 0.19), z = -0.35 + (k > 1 ? 0.33 : -0.33) + r.range(-0.24, 0.24); b.add(P, new THREE.OctahedronGeometry(0.062, 0), xf(x, 0.8 + (0.22 - Math.hypot(x - (k % 2 ? 0.26 : -0.26), z + 0.35 - (k > 1 ? 0.33 : -0.33))) * 0.7, z, i, i * 0.7), shade(cs[k], r.range(0.75, 1.15))); }
    for (const s of [-0.5, 0.5]) b.bar(P, [s, 0.75, -1.0], [s, 2.0, -1.0], 0.018, 4, WOOD); for (const s of [-0.5, 0.5]) b.bar(P, [s, 0.75, 0.3], [s, 1.9, 0.3], 0.018, 4, WOOD); b.quad(P, [-0.72, 1.9, 0.5], [0.72, 1.9, 0.5], [0.72, 2.05, -1.2], [-0.72, 2.05, -1.2], col('#2a62a0')); b.quad(P, [-0.72, 1.89, -1.2], [0.72, 1.89, -1.2], [0.72, 1.88, 0.5], [-0.72, 1.88, 0.5], col('#1c4270'));
  } else {
    b.box(P, 0.95, 0.42, 1.2, xf(0, 0.95, -0.35), [0.35, 0.62, 0.55]); b.box(P, 1.0, 0.04, 1.26, xf(0, 1.18, -0.35), col('#b9a88a')); b.cyl(P, 0.13, 0.11, 0.2, 9, xf(-0.22, 1.3, -0.1), CHROME); b.cyl(P, 0.1, 0.03, 0.07, 9, xf(-0.22, 1.43, -0.1), CHROME); b.bar(P, [-0.1, 1.3, -0.1], [0.04, 1.4, -0.1], 0.02, 5, CHROME); for (let i = 0; i < 9; i++) b.cyl(P, 0.026, 0.034, 0.07, 6, xf(0.12 + (i % 3) * 0.1, 1.235, -0.2 + Math.floor(i / 3) * 0.1), [0.75, 0.72, 0.6]); for (let i = 0; i < 4; i++) b.cyl(P, 0.07, 0.07, 0.24, 8, xf(-0.33 + i * 0.2, 1.32, -0.75), [[0.8, 0.5, 0.2], [0.7, 0.2, 0.15], [0.75, 0.7, 0.5], [0.4, 0.25, 0.15]][i]);
    for (const [x, z] of [[-0.46, -0.93], [0.46, -0.93], [-0.46, 0.22], [0.46, 0.22]]) b.bar(P, [x, 1.15, z], [x, 2.05, z], 0.016, 4, WOOD); b.quad(P, [-0.7, 1.98, 0.5], [0.7, 1.98, 0.5], [0.7, 2.18, -1.2], [-0.7, 2.18, -1.2], col('#b0a68e')); b.quad(P, [-0.7, 1.98, -1.2], [0.7, 1.98, -1.2], [0.7, 1.96, 0.5], [-0.7, 1.96, 0.5], col('#5c5648'));
  }
  return b.geometry(P);
}
function ambulance(P) { // high-roofed microbus, white, with a red stripe
  const b = new CityBuilder({ paint: P }), w = [0.86, 0.86, 0.84], g = [0.02, 0.03, 0.035], red = col('#b81c1e'), dk = col('#1d1e1f');
  const S = [[-2.3, 0.42, 1.95], [-2.34, 0.42, 1.98], [1.15, 0.42, 2.02], [1.85, 0.42, 1.18], [2.3, 0.42, 1.02], [2.34, 0.45, 0.6]]; // z, sill, roof
  for (let i = 0; i < S.length - 1; i++) { const [z0, a0, h0] = S[i], [z1, a1, h1] = S[i + 1], m0 = Math.min(1.1, h0), m1 = Math.min(1.1, h1), t0 = 0.82 - (h0 > 1.3 ? 0.08 : 0), t1 = 0.82 - (h1 > 1.3 ? 0.08 : 0); for (const s of [1, -1]) { const q = (a, c, d, e, k) => (s > 0 ? b.quad(P, a, c, d, e, k) : b.quad(P, c, a, e, d, k)); q([s * 0.82, a1, z1], [s * 0.82, a0, z0], [s * 0.82, m0, z0], [s * 0.82, m1, z1], w); if (h0 > 1.12) q([s * 0.82, m1, z1], [s * 0.82, m0, z0], [s * t0, h0, z0], [s * t1, Math.max(h1, m1), z1], w); } b.quad(P, [-t1, h1, z1], [t1, h1, z1], [t0, h0, z0], [-t0, h0, z0], i === 2 ? g : w); }
  b.quad(P, [-0.82, 0.45, 2.34], [0.82, 0.45, 2.34], [0.82, 0.6, 2.34], [-0.82, 0.6, 2.34], dk); b.box(P, 1.66, 0.45, 0.04, xf(0, 0.8, 2.33), w); b.box(P, 1.62, 1.5, 0.03, xf(0, 1.2, -2.33), w); b.box(P, 1.2, 0.46, 0.03, xf(0, 1.55, -2.345), g);
  for (const s of [-1, 1]) { b.box(P, 0.012, 0.13, 4.5, xf(s * 0.826, 0.98, -0.02), red); b.box(P, 0.02, 0.44, 0.7, xf(s * 0.80, 1.47, 0.72, 0, 0, s * 0.08), g); for (const z of [-0.25, -1.3]) b.box(P, 0.02, 0.44, 0.9, xf(s * 0.80, 1.5, z, 0, 0, s * 0.08), g); b.box(P, 0.34, 0.16, 0.04, xf(s * 0.58, 0.82, 2.35), [0.8, 0.8, 0.75]); b.box(P, 0.12, 0.3, 0.04, xf(s * 0.72, 0.9, -2.35), red); for (const z of [-1.45, 1.5]) { b.cyl(P, 0.33, 0.33, 0.2, 14, xf(s * 0.74, 0.33, z, 0, 0, Math.PI / 2), dk); b.cyl(P, 0.18, 0.18, 0.22, 10, xf(s * 0.74, 0.33, z, 0, 0, Math.PI / 2), CHROME); } b.box(P, 0.05, 0.16, 0.12, xf(s * 0.93, 1.25, 1.35), dk); b.box(P, 0.014, 0.42, 0.13, xf(s * 0.79, 1.72, -1.95, 0, 0, s * 0.08), red); b.box(P, 0.014, 0.13, 0.42, xf(s * 0.79, 1.72, -1.95, 0, 0, s * 0.08), red); }
  b.box(P, 1.0, 0.12, 0.24, xf(0, 2.07, 0.9), [0.05, 0.12, 0.6]); b.box(P, 0.4, 0.13, 0.25, xf(0.3, 2.07, 0.9), red); b.box(P, 1.7, 0.14, 0.1, xf(0, 0.45, 2.36), dk); b.box(P, 1.7, 0.14, 0.1, xf(0, 0.45, -2.36), dk);
  return b.geometry(P);
}
function stool(P) { const b = new CityBuilder({ paint: P }), c = [0.9, 0.9, 0.9]; b.cyl(P, 0.15, 0.145, 0.035, 10, xf(0, 0.38, 0), c); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; b.bar(P, [Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19], [Math.cos(a) * 0.12, 0.37, Math.sin(a) * 0.12], 0.02, 4, c); } b.cyl(P, 0.165, 0.16, 0.03, 8, xf(0, 0.17, 0), c, false); return b.geometry(P); }
function crate(P) { const b = new CityBuilder({ paint: P }), c = [0.8, 0.8, 0.8]; for (let k = 0; k < 3; k++) { const y = 0.05 + k * 0.1; for (const s of [-1, 1]) { b.box(P, 0.56, 0.075, 0.018, xf(0, y, s * 0.19), c); b.box(P, 0.018, 0.075, 0.38, xf(s * 0.28, y, 0), c); } } b.box(P, 0.56, 0.02, 0.38, xf(0, 0.02, 0), c); for (let i = 0; i < 8; i++) b.cyl(P, 0.05, 0.05, 0.24, 6, xf(-0.2 + (i % 4) * 0.135, 0.17, i > 3 ? 0.09 : -0.09), i % 3 ? [0.3, 0.12, 0.05] : [0.25, 0.4, 0.2]); return b.geometry(P); }
function drum(P) { const b = new CityBuilder({ paint: P }), c = [0.85, 0.85, 0.85]; b.cyl(P, 0.27, 0.27, 0.84, 14, xf(0, 0.42, 0), c); for (const y of [0.02, 0.3, 0.56, 0.83]) b.cyl(P, 0.284, 0.284, 0.035, 14, xf(0, y, 0), shade(c, 0.85)); return b.geometry(P); }

const SPEC = {
  rickshaw: { hx: 0.52, hy: 0.85, hz: 1.2, com: 0.5, mass: 95, mat: 'metal', dist: 88, max: 60, r: 1.7, cols: ['#1f7a54', '#b3262a', '#1f5a9c', '#c8901c', '#7a2a7a', '#2c8a8a'] },
  bike: { hx: 0.34, hy: 0.55, hz: 0.98, com: 0.42, mass: 125, mat: 'metal', dist: 62, max: 60, r: 1.3, cols: ['#a01c1c', '#1c1d20', '#1c3f8a', '#8a8d90', '#1d1d1f'] },
  ambulance: { hx: 0.85, hy: 1.05, hz: 2.35, com: 0.75, mass: 1700, mat: 'metal', dist: 140, max: 8, r: 3, cols: ['#ffffff'] },
  tea: { hx: 0.6, hy: 0.95, hz: 1.1, com: 0.6, mass: 110, mat: 'wood', dist: 88, max: 24, r: 1.7, cols: ['#ffffff', '#e8e0d0', '#d8e4e0'] },
  fruit: { hx: 0.6, hy: 0.9, hz: 1.1, com: 0.6, mass: 120, mat: 'fruit', dist: 88, max: 24, r: 1.7, cols: ['#ffffff', '#f0e8dc', '#e8f0e8'] },
  stool: { hx: 0.17, hy: 0.2, hz: 0.17, mass: 2.5, mat: 'plastic', dist: 60, max: 110, r: 0.5, cols: ['#b3201b', '#1f5a9c', '#d8d4c8', '#1f7a44', '#c8901c'] },
  crate: { hx: 0.28, hy: 0.15, hz: 0.19, mass: 9, mat: 'wood', dist: 60, max: 90, r: 0.5, cols: ['#c0281f', '#1f6aa0', '#d8a01c', '#7d5a3a'] },
  drum: { hx: 0.27, hy: 0.42, hz: 0.27, mass: 16, mat: 'metal', dist: 80, max: 60, r: 0.6, cols: ['#1f5a9c', '#1f6a4c', '#8a3a22', '#3a4a5a'] },
};

export function createProps(ctx, M) {
  const P = M.paint, make = { rickshaw: () => rickshaw(P), bike: () => motorbike(P), ambulance: () => ambulance(P), tea: () => cart(P, false), fruit: () => cart(P, true), stool: () => stool(P), crate: () => crate(P), drum: () => drum(P) };
  const pools = {}, pos = new THREE.Vector3(), quat = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const k = ctx.q.mobile ? 0.6 : 1;
  for (const id in SPEC) { const s = SPEC[id]; pools[id] = new Pool(ctx, id, make[id](), P, { max: s.max, dist: s.dist * k, radius: s.r, cast: id !== 'stool' }); }
  const sync = (body) => { body.place(pos, quat); body.data.m.compose(pos, quat, one); };
  return {
    /** Stands one loose thing on the ground. It goes away with the chunk. */
    place(chunk, id, x, y, z, rot, r, colour) {
      const s = SPEC[id], m = new THREE.Matrix4().compose(pos.set(x, y, z), quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), one);
      const item = pools[id].add(m, shade(col(colour || r.pick(s.cols)), r.range(0.8, 1.1)));
      const body = ctx.phys.addBody({ x, y, z, rot, hx: s.hx, hy: s.hy, hz: s.hz, com: s.com, mass: s.mass, mat: s.mat, tag: 'prop', data: item, onSync: sync, friction: 0.55 });
      chunk.onDispose(() => { pools[id].remove(item); ctx.phys.removeBody(body); });
      return body;
    },
    update(cam, fx, fz) { for (const id in pools) pools[id].update(cam.x, cam.y, cam.z, fx, fz); },
  };
}
