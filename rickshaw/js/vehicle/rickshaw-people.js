// The driver and the passenger: one skinned mesh each, modelled straight into
// their seated pose in vehicle space. Bones are flat: every bone matrix says
// how that part has moved away from the modelled pose, so there is no rest
// pose to fight with and the hands stay glued to the grips.

import * as THREE from 'three';
import { clamp, lerp, smooth, makeRng, noise2, TAU } from '../core/util.js';
import { xf } from '../render/geo.js';
import { Parts, surf, bakeAO } from './rickshaw-parts.js';

const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
export const BONE = { root: 0, spine: 1, chest: 2, head: 3, armL: 4, foreL: 5, handL: 6, armR: 7, foreR: 8, handR: 9, count: 10 };
// roughness, pattern, second choice: see humanMaterial.
const H = { skin: surf(0.52, 0, 0), check: surf(0.92, 1, 0), lungi: surf(0.9, 2, 0), plain: surf(0.9, 3, 0), gamcha: surf(0.95, 4, 0), sari: surf(0.82, 5, 0), border: surf(0.7, 5, 1), hair: surf(0.5, 6, 0), shoe: surf(0.6, 0, 0) };

class Figure extends Parts {
  constructor() { super(null); this.weight = () => [BONE.root, 1, 0, 0]; }
  _skin() { const p = new THREE.Vector3(); for (const b of this.bufs.values()) { b.si ||= []; b.sw ||= []; for (let i = b.si.length / 4; i < b.n; i++) { p.fromArray(b.pos, i * 3); const w = this.weight(p); b.si.push(w[0], w[2], 0, 0); b.sw.push(w[1], w[3], 0, 0); } } }
  /** Everything drawn in fn follows the bones given by weight(p) -> [bone, w, bone, w]. */
  on(weight, fn) { this._skin(); const old = this.weight; this.weight = weight; fn(); this._skin(); this.weight = old; }
  /** Soft body tube. rings: { p, r: [across, deep], c? }; x is the across axis unless ref says otherwise. */
  loft(kind, rings, nu, nv, { color, ref = [1, 0, 0], bump, exp = 1, size = [0.6, 0.6], closeTop = false, tint } = {}) {
    const n = rings.length, at = (get, t) => { const x = clamp(t, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i, a = get(rings[Math.max(0, i - 1)]), b = get(rings[i]), c = get(rings[i + 1]), d = get(rings[Math.min(n - 1, i + 2)]), f2 = f * f, f3 = f2 * f; return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f2 + (3 * b - a - 3 * c + d) * f3); };
    const P = (t) => V3([0, 1, 2].map((k) => at((r) => r.p[k], t))), R = V3(ref);
    this.patch(kind, (s, t) => {
      const p = P(t), T = P(Math.min(1, t + 0.004)).sub(P(Math.max(0, t - 0.004))).normalize(), A = R.clone().addScaledVector(T, -R.dot(T)).normalize(), B = T.clone().cross(A), a = s * TAU, c = Math.cos(a), d = Math.sin(a), k = bump ? bump(a, t) : 0, cap = closeTop ? Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.9) / 0.1) ** 2)) : 1;
      const r1 = (at((r) => r.r[0], t) + k) * cap, r2 = (at((r) => r.r[1], t) + k) * cap, e = (v) => Math.sign(v) * Math.abs(v) ** exp;
      return [p.x + A.x * e(c) * r1 + B.x * e(d) * r2, p.y + A.y * e(c) * r1 + B.y * e(d) * r2, p.z + A.z * e(c) * r1 + B.z * e(d) * r2];
    }, nu, nv, { color, size, tint });
  }
  merged() {
    this._skin(); const g = super.merged(), n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); let o = 0;
    for (const b of this.bufs.values()) { si.set(b.si, o); sw.set(b.sw, o); o += b.n * 4; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.deleteAttribute('aDmg'); g.deleteAttribute('uv1');
    return g;
  }
}

/** Shape of a head around its centre, for a direction. Returns metres. */
function headShape(x, y, z, female) {
  let X = x * 0.0755, Y = y * 0.119, Z = z * (z < 0 ? 0.103 : 0.093);
  const low = smooth(0.0, -1, y); X *= 1 - 0.30 * low; if (z > 0) Z *= 1 - 0.10 * low; else Z *= 1 - 0.42 * smooth(-0.15, -0.9, y);
  if (z > 0) { // the face
    const front = smooth(0.35, 0.9, z), g = (cx, cy, rx, ry) => Math.exp(-(((X - cx) / rx) ** 2) - ((Y - cy) / ry) ** 2), ax = Math.abs(X), ge = (cy, rx, ry, cx) => Math.exp(-(((ax - cx) / rx) ** 2) - ((Y - cy) / ry) ** 2);
    const ridge = smooth(0.032, -0.012, Y) * smooth(-0.036, -0.022, Y); Z += front * (0.0185 * ridge * Math.exp(-((X / (0.0095 + 0.0095 * smooth(0.005, -0.024, Y))) ** 2)) - 0.0095 * ge(0.011, 0.015, 0.011, 0.031) + 0.0055 * ge(0.029, 0.026, 0.008, 0.028) + 0.006 * g(0, -0.052, 0.021, 0.0045) + 0.005 * g(0, -0.063, 0.017, 0.0045) - 0.004 * g(0, -0.0575, 0.024, 0.0022) + 0.006 * g(0, -0.092, 0.02, 0.014) + 0.004 * ge(-0.018, 0.018, 0.018, 0.045)); if (female) Z -= 0.002 * front * ridge;
  }
  return [X, Y, Z];
}

/**
 * opts: { pose: 'drive' | 'ride', female, seed, at: [x, y, z] shift from the driver's place, skin, shirt, cloth, det, boxes }
 * Returns { geometry, joints, split } where indices before `split` are head, hair and torso.
 */
export function buildFigure(opts) {
  const { pose = 'drive', female = false, seed = 1, at = [0, 0, 0], det = 1 } = opts, F = new Figure(), rnd = makeRng(seed), n = (x) => Math.max(3, Math.round(x * det)), drive = pose === 'drive', lite = det < 0.35; // lite: opponents, never seen from close by
  const skin = opts.skin || '#6b4128', shirt = opts.shirt || '#76858f', cloth = opts.cloth || '#54407c', dark = new THREE.Color(skin).multiplyScalar(0.55).getStyle();
  const lean = drive ? 0 : -0.075, B = BONE, sh = { x: female ? 0.15 : 0.168, y: 1.085, z: -0.088 + lean };
  const J = { waist: V3([0, 0.72, -0.20]), chest: V3([0, 0.90, -0.17 + lean * 0.5]), neck: V3([0, 1.165, -0.088 + lean]) };
  const torsoW = (p) => { const k = smooth(0.74, 0.98, p.y); return k < 0.5 ? [B.root, 1 - k * 2, B.spine, k * 2] : [B.spine, 2 - k * 2, B.chest, k * 2 - 1]; }, chestW = () => [B.chest, 1, 0, 0], headW = (p) => { const k = smooth(1.15, 1.215, p.y); return [B.chest, 1 - k, B.head, k]; };
  const cen = [0, 1.315, -0.050 + lean], hair = (a, b) => noise2(a * 14 + seed, b * 14, 3) - 0.5;
  F.push(xf(...at));

  // ------------------------------------------------ head
  const dirAt = (s, y) => { const u = 2 * s - 1, a = (0.42 * u + 0.58 * u * u * u) * Math.PI, c = Math.sqrt(Math.max(0, 1 - y * y)); return [Math.sin(a) * c, y, Math.cos(a) * c]; }; // columns crowd round the face
  const headP = (s, y, off = 0) => { const d = dirAt(s, y), p = headShape(...d, female), q = off ? new THREE.Vector3(d[0] / 0.0755, d[1] / 0.119, d[2] / 0.098).normalize() : null; return [cen[0] + p[0] + (q ? q.x * off : 0), cen[1] + p[1] + (q ? q.y * off : 0), cen[2] + p[2] + (q ? q.z * off : 0)]; };
  F.on(headW, () => {
    F.patch(H.skin, (s, t) => headP(s, -Math.cos(lerp(0.12, Math.PI - 0.02, t))), n(40), n(30), { color: skin, size: [0.5, 0.35], tint: (s, t) => { const front = 1 - Math.abs(2 * s - 1) * 2.2, y = -Math.cos(lerp(0.12, Math.PI, t)) * 0.119; if (front <= 0) return [1, 1, 1]; const st = female ? 0 : smooth(-0.025, -0.05, y) * smooth(0, 0.5, front) * 0.24, lip = 0, eye = Math.exp(-(((y - 0.012) / 0.012) ** 2)) * smooth(0.4, 0.7, front) * 0.3; return [1 - st - eye + lip * (female ? 0.35 : 0), 1 - st - eye - lip * 0.22, 1 - st * 0.85 - eye - lip * 0.16]; } });
    F.loft(H.skin, [{ p: [0, 1.105, -0.10 + lean], r: [0.060, 0.058] }, { p: [0, 1.16, -0.092 + lean], r: [0.050, 0.052] }, { p: [0, 1.21, -0.072 + lean], r: [0.049, 0.053] }, { p: [0, 1.25, -0.062 + lean], r: [0.050, 0.056] }], n(14), 4, { color: skin });
    for (const s of [1, -1]) {
      F.ball(H.skin, 0.0085, 0.029, 0.017, xf(cen[0] + s * 0.0765, cen[1] - 0.004, cen[2] - 0.010, s * 0.35, -0.15), skin, lite ? 5 : 8, lite ? 4 : 7);
      const ez = headShape(0.41 * s, 0.09, 0.9, female)[2]; F.ball(H.shoe, 0.0118, 0.0088, 0.0105, xf(cen[0] + s * 0.0298, cen[1] + 0.0105, cen[2] + ez - 0.0045), '#c9c2b4', lite ? 5 : 9, lite ? 3 : 6); F.ball(H.shoe, 0.0052, 0.0054, 0.0035, xf(cen[0] + s * 0.0305, cen[1] + 0.0105, cen[2] + ez + 0.0042), '#120b07', lite ? 4 : 8, lite ? 2 : 5);
      if (lite) continue;
      F.ball(H.skin, 0.0150, 0.0058, 0.0112, xf(cen[0] + s * 0.0298, cen[1] + 0.0172, cen[2] + ez - 0.0032, s * 0.2, 0.15), dark, 9, 5); F.ball(H.skin, 0.0135, 0.0036, 0.0095, xf(cen[0] + s * 0.0298, cen[1] + 0.0025, cen[2] + ez - 0.0045), dark, 9, 5);
      F.ball(H.hair, 0.0185, 0.0028, 0.0045, xf(cen[0] + s * 0.032, cen[1] + 0.0295, cen[2] + ez + 0.0048, s * 0.42, 0, s * 0.07), '#21160f', 8, 4);
    }
    if (!female && !lite) for (const s of [1, -1]) { const z = headShape(0.17 * s, -0.36, 0.92, false)[2]; F.ball(H.hair, 0.0165, 0.0042, 0.0042, xf(cen[0] + s * 0.0105, cen[1] - 0.0432, cen[2] + z - 0.0012, s * 0.34, 0.25, -s * 0.12), '#241911', 8, 4); }
    if (!lite) for (const [y, c, r] of [[-0.0540, 0.74, 0.0036], [-0.0608, 0.82, 0.0043]]) F.ball(H.skin, 0.0200, r, 0.0060, xf(cen[0], cen[1] + y, cen[2] + headShape(0, y / 0.119, Math.sqrt(1 - (y / 0.119) ** 2), female)[2] - 0.0030), new THREE.Color(skin).multiply(new THREE.Color(1, c, c)).getStyle(), 9, 4);
    // Hair: a shell from the hairline to the crown.
    const line = (s) => { const u = Math.abs(2 * s - 1), a = (0.42 * u + 0.58 * u * u * u); return a < 0.28 ? 0.565 - 0.10 * smooth(0.02, 0.14, a) + 0.03 * smooth(0.14, 0.28, a) + 0.02 * Math.sin(s * 90) : a < 0.42 ? lerp(0.495, -0.05, smooth(0.28, 0.38, a)) : a < 0.56 ? lerp(-0.05, 0.10, smooth(0.42, 0.5, a)) * (1 - smooth(0.5, 0.56, a)) + smooth(0.5, 0.56, a) * -0.3 : lerp(-0.3, female ? -0.62 : -0.5, smooth(0.56, 0.8, a)); };
    F.patch(H.hair, (s, t) => { const y0 = line(s), y = Math.sin(lerp(Math.asin(y0), Math.PI / 2 - 0.02, t)), th = (female ? 0.010 : 0.0105) * smooth(0, 0.35, t) + 0.0012; return headP(s, y, th * (1 + 0.8 * hair(s * 5, t * 3)) - 0.003 * smooth(0.6, 1, t)); }, n(44), n(14), { color: '#1d1511', size: [0.5, 0.25] });
    if (female) F.ball(H.hair, 0.036, 0.033, 0.026, xf(cen[0], cen[1] - 0.045, cen[2] - 0.112), '#1d1511', 12, 8);
  });

  // ------------------------------------------------ torso
  const fold = (k, f1, f2) => (a, t) => k * (Math.sin(a * f1 + t * 9 + seed) * 0.5 + Math.sin(a * f2 - t * 17) * 0.5) * (0.5 + 0.5 * Math.sin(t * 7 + a)), top = drive ? 1 : 0.96;
  F.on(torsoW, () => {
    F.loft(female ? H.plain : H.check, [{ p: [0, 0.615, -0.205], r: [0.170, 0.128] }, { p: [0, 0.69, -0.212], r: [0.172, 0.133] }, { p: [0, 0.79, -0.206 + lean * 0.3], r: [female ? 0.138 : 0.158, 0.120] }, { p: [0, 0.91, -0.178 + lean * 0.7], r: [female ? 0.142 : 0.164, female ? 0.122 : 0.118] }, { p: [0, 1.01, -0.138 + lean], r: [0.176 * top, 0.114] }, { p: [0, 1.085, -0.108 + lean], r: [0.172 * top, 0.090] }, { p: [0, 1.130, -0.098 + lean], r: [0.118, 0.072] }, { p: [0, 1.155, -0.092 + lean], r: [0.068, 0.062] }], n(30), n(24), { color: shirt, bump: fold(0.0065, 3, 7), size: [1.0, 0.56] });
    if (!female && !lite) { // collar, placket and buttons
      F.loft(H.check, [{ p: [0, 1.135, -0.092 + lean], r: [0.075, 0.070] }, { p: [0, 1.165, -0.088 + lean], r: [0.064, 0.064] }, { p: [0, 1.150, -0.088 + lean], r: [0.078, 0.076] }], n(18), 5, { color: shirt, size: [0.45, 0.06] });
      for (let i = 0; i < 4; i++) { const y = 1.08 - i * 0.095, z = [-0.020, -0.022, -0.040, -0.072][i] + lean; F.ball(H.shoe, 0.0048, 0.0048, 0.003, xf(0.004, y, z + 0.004), '#d6d0bd', 6, 4); }
    }
  });
  if (opts.gamcha ?? drive) F.on(chestW, () => { // cotton gamcha round the neck, ends down the front
    const ringP = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ringP.push([Math.sin(a) * 0.084, 1.152 - 0.030 * Math.max(0, Math.cos(a)) + 0.012 * Math.max(0, -Math.cos(a)), -0.088 + lean + Math.cos(a) * 0.080]); }
    F.pipe(H.gamcha, ringP, 0.0225, 8, { color: '#a3241d', closed: true, seg: n(30) });
    for (const s of [1, -1]) { const L = s > 0 ? 0.24 : 0.19, rough = det < 0.5, wave = rough ? 0 : 0.010, off = rough ? 0.027 : 0.010; F.patch(H.gamcha, (u, t) => { const y = 1.135 - (1 - t) * L, k = smooth(1.13, 0.90, y); return [s * lerp(0.050, 0.078, k) - 0.036 + 0.072 * u, y, lerp(-0.005, -0.068, k) + lean + wave * Math.sin(u * 5 + y * 40) + off + 0.016 * Math.sin(u * Math.PI)]; }, 5, n(10), { color: '#a3241d', size: [0.08, 0.24] }); }
  });

  // ------------------------------------------------ legs
  F.on(() => [B.root, 1, 0, 0], () => {
    const knees = (a, t) => { const up = Math.max(0, Math.sin(a)), k = smooth(0.18, 0.42, t); return k * (0.012 * Math.exp(-(((Math.abs(Math.cos(a)) - 0.52) / 0.26) ** 2)) - 0.020 * Math.exp(-((Math.cos(a) / 0.22) ** 2))) * (0.6 + 0.4 * up) + 0.0055 * Math.sin(a * 9 + t * 11 + seed) * smooth(0.3, 1, t) + 0.003 * Math.sin(a * 17 - t * 6); };
    F.loft(female ? H.sari : H.lungi, [{ p: [0, 0.785, -0.206], r: [0.160, 0.122] }, { p: [0, 0.715, -0.205], r: [0.182, 0.140] }, { p: [0, 0.680, -0.125], r: [0.196, 0.112] }, { p: [0, 0.683, 0.0], r: [0.192, 0.084] }, { p: [0, 0.690, 0.115], r: [0.182, 0.080] }, { p: [0, 0.655, 0.205], r: [0.176, 0.080] }, { p: [0, 0.565, 0.232], r: [0.176, 0.070] }, { p: [0, female ? 0.45 : 0.485, 0.226], r: [0.184, 0.074] }, { p: [0, female ? 0.39 : 0.435, 0.222], r: [0.190, 0.080] }], n(38), n(34), { color: cloth, bump: knees, size: [1.05, 0.95] });
    for (const s of [1, -1]) {
      const x = s * 0.092; F.loft(H.skin, [{ p: [x, 0.52, 0.215], r: [0.045, 0.050] }, { p: [x, 0.455, 0.220], r: [0.038, 0.042] }, { p: [x + s * 0.004, 0.408, 0.222], r: [0.030, 0.034] }], n(10), 4, { color: skin });
      F.loft(H.skin, [{ p: [x + s * 0.002, 0.398, 0.175], r: [0.022, 0.020] }, { p: [x + s * 0.004, 0.396, 0.205], r: [0.032, 0.030] }, { p: [x + s * 0.008, 0.390, 0.260], r: [0.036, 0.022] }, { p: [x + s * 0.012, 0.386, 0.315], r: [0.042, 0.014] }, { p: [x + s * 0.012, 0.384, 0.340], r: [0.036, 0.010] }], n(10), 7, { color: skin, closeTop: true });
      if (lite) { F.box(H.shoe, 0.090, 0.014, 0.205, xf(x + s * 0.009, 0.3735, 0.262), '#2a2320'); continue; }
      F.rbox(H.shoe, 0.090, 0.014, 0.205, 0.006, xf(x + s * 0.009, 0.3735, 0.262, s * 0.05), female ? '#5a2a30' : '#2a2320'); F.pipe(H.shoe, [[x - 0.034, 0.380, 0.250], [x - 0.015, 0.412, 0.268], [x + s * 0.006, 0.408, 0.305], [x + 0.026, 0.412, 0.264], [x + 0.050, 0.380, 0.248]], 0.0055, 5, { color: female ? '#a3543f' : '#33426b', seg: 10 });
    }
  });
  const markArms = [...F.bufs.values()].map((b) => b.idx.length);

  // ------------------------------------------------ arms
  const arms = {};
  F.both((side) => {
    const L = side > 0, A = L ? B.armL : B.armR, Fo = L ? B.foreL : B.foreR, Ha = L ? B.handL : B.handR;
    // Built on the left and mirrored: positions inside `both` are always for +x.
    const S = V3([sh.x, sh.y, sh.z]), W = drive ? V3([0.246, 1.106, 0.412]) : V3([L ? 0.062 : 0.050, 0.795, 0.010]), pole = drive ? V3([0.55, -0.85, -0.1]) : V3([0.75, -0.6, -0.35]);
    const La = 0.268, Lb = 0.250, E = elbow(S, W, La, Lb, pole);
    const wx = (p) => new THREE.Vector3(Math.abs(p.x - at[0]), p.y - at[1], p.z - at[2]), t1 = new THREE.Vector3(), up = E.clone().sub(S).normalize(), fo = W.clone().sub(E).normalize();
    const upperW = (p) => { t1.copy(wx(p)).sub(S); const k = smooth(-0.045, 0.055, t1.dot(up)); return [B.chest, 1 - k, A, k]; }, foreW = (p) => { t1.copy(wx(p)).sub(E); const k = smooth(-0.045, 0.045, t1.dot(fo)); return [A, 1 - k, Fo, k]; }, handW = (p) => { t1.copy(wx(p)).sub(W); const k = smooth(-0.035, 0.02, t1.dot(fo)); return [Fo, 1 - k, Ha, k]; };
    const mid = (a, b, t, dy = 0) => { const p = a.clone().lerp(b, t); return [p.x, p.y + dy, p.z]; }, ref = [0, 0.2, 1];
    const an = (x) => Math.max(4, Math.round(x * (lite ? det : drive ? Math.max(det, 0.86) : det)));
    // Sleeve to just past the elbow, rolled cuff.
    const sleeveEnd = drive ? 0.22 : female ? -0.12 : 0.75;
    F.on(upperW, () => F.loft(female ? H.plain : H.check, [{ p: mid(S, E, -0.20, 0.004), r: [0.050, 0.058] }, { p: mid(S, E, 0.02, 0.006), r: [0.066, 0.068] }, { p: mid(S, E, 0.30), r: [0.058, 0.060] }, { p: mid(S, E, 0.62), r: [0.052, 0.053] }, { p: mid(S, E, sleeveEnd < 0 ? 0.80 : 0.95), r: [0.049, 0.050] }], an(17), an(11), { color: shirt, ref, bump: fold(0.0045, 2, 5), size: [0.36, 0.3] }));
    F.on(foreW, () => {
      if (sleeveEnd > 0) F.loft(H.check, [{ p: mid(E, S, 0.08), r: [0.050, 0.051] }, { p: mid(E, W, 0.02), r: [0.053, 0.055] }, { p: mid(E, W, sleeveEnd * 0.6), r: [0.053, 0.055] }, { p: mid(E, W, sleeveEnd - 0.03), r: [0.054, 0.056] }, { p: mid(E, W, sleeveEnd), r: [0.053, 0.055] }, { p: mid(E, W, sleeveEnd + 0.004), r: [0.049, 0.051] }, { p: mid(E, W, sleeveEnd - 0.012), r: [0.043, 0.045] }], an(17), an(11), { color: shirt, ref, bump: fold(0.0022, 3, 6), size: [0.34, 0.12] });
      F.loft(H.skin, [{ p: mid(E, S, female ? 0.24 : 0.08), r: [0.036, 0.038] }, { p: mid(E, W, 0.05), r: [0.038, 0.039] }, { p: mid(E, W, 0.28), r: [0.038, 0.036] }, { p: mid(E, W, 0.60), r: [0.031, 0.029] }, { p: mid(E, W, 0.88), r: [0.0245, 0.0205] }, { p: mid(E, W, 1.03), r: [0.0255, 0.0195] }], an(16), an(11), { color: skin, ref, size: [0.24, 0.26] });
      if (L && drive && !lite) { F.push(new THREE.Matrix4().compose(V3(mid(E, W, 0.90)), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), fo), new THREE.Vector3(1, 1, 0.86))); F.lathe(H.shoe, [[0.0245, -0.007], [0.0275, -0.006], [0.0275, 0.006], [0.0245, 0.007]], 14, '#8a7a4a'); F.lathe(H.shoe, [[0.0265, -0.016], [0.0265, -0.016]], 6, '#8a7a4a'); F.pop(); }
    });
    F.on(handW, () => {
      // Hand frame: X out along the grip, Y up, Z forward.
      const m = new THREE.Matrix4();
      if (drive) { const c = V3([0.236, 1.0785, 0.484]), X = V3([0.130, -0.020, -0.0855]).normalize(), Y = V3([0, 1, 0]).addScaledVector(X, -X.y).normalize(); m.makeBasis(X, Y, X.clone().cross(Y)).setPosition(c); m.multiply(xf(0, 0, 0, 0, 0.18)); } else m.multiplyMatrices(xf(W.x - 0.022, W.y - 0.028, W.z + 0.085, -0.55, -0.12), xf());
      F.push(m);
      const hn = (x) => Math.max(3, Math.round(x * (lite ? 0.3 : Math.max(det, drive ? (det < 0.5 ? 0.45 : det < 0.58 ? 0.72 : 0.78) : 0.5)))), joint = (t) => { const k = 1 - 0.20 * Math.exp(-(((t - 0.34) / 0.05) ** 2)) - 0.16 * Math.exp(-(((t - 0.62) / 0.045) ** 2)); return [k, k * 0.99, k * 0.98]; };
      const back = (cx) => cx.map(([x, y, z, a, b]) => ({ p: [x, y, z], r: [a, b] }));
      if (drive) {
        // Back of the hand rolling over into the first finger bones, as one skin; the fingers only add their ridges to it.
        F.loft(H.skin, back([[-0.004, 0.034, -0.070, 0.0235, 0.0190], [-0.002, 0.0355, -0.050, 0.0325, 0.0180], [0.001, 0.0345, -0.028, 0.0400, 0.0155], [0.002, 0.0315, -0.006, 0.0415, 0.0125], [0.002, 0.0255, 0.012, 0.0405, 0.0105], [0.001, 0.0130, 0.0235, 0.0395, 0.0090], [0, -0.003, 0.0245, 0.0385, 0.0080]]), hn(18), hn(16), { color: skin, size: [0.18, 0.12], bump: (a, t) => (Math.sin(a) > 0 ? 0.0011 * Math.cos(Math.cos(a) * 12.4 + 0.2) * smooth(0.30, 0.55, t) : 0) });
        F.ball(H.skin, 0.0400, 0.0262, 0.0195, xf(0.004, 0.003, -0.031), skin, hn(14), hn(9)); // heel of the hand on the grip
        if (!lite) F.ball(H.skin, 0.0175, 0.0200, 0.0250, xf(-0.0270, 0.013, -0.034, 0.25), skin, hn(12), hn(8)); // ball of the thumb
      } else F.loft(H.skin, back([[0.012, 0.012, -0.075, 0.025, 0.019], [0.006, 0.012, -0.05, 0.035, 0.018], [0, 0.010, -0.02, 0.041, 0.016], [0, 0.006, 0.012, 0.040, 0.012]]), hn(14), hn(8), { color: skin, size: [0.18, 0.09], closeTop: true });
      const len = [0.92, 1.04, 1.0, 0.82];
      for (let i = 0; i < 4; i++) {
        const x = -0.0305 + i * 0.0205 + 0.002, w = len[i], pts = drive ? [[x, 0.0250, -0.012], [x, 0.0275, 0.004], [x, 0.0250, 0.0185 * w], [x, 0.0120, 0.0285 * w], [x - 0.001, -0.0065, 0.0270 * w], [x - 0.002, -0.0200, 0.0145 * w], [x - 0.002, -0.0230, -0.001], [x - 0.002, -0.0190, -0.011]] : [[x, 0.010, -0.004], [x, 0.012, 0.018], [x, 0.008, 0.040 * w], [x, -0.002, 0.060 * w], [x, -0.012, 0.070 * w]];
        F.pipe(H.skin, pts, (t) => (drive ? 0.0112 : 0.0104) * (1 - 0.15 * t) * (1 + 0.09 * Math.exp(-(((t - 0.36) / 0.06) ** 2)) + 0.05 * Math.exp(-(((t - 0.62) / 0.05) ** 2))) * (t > 0.95 ? 0.78 : 1), hn(9), { color: skin, seg: hn(drive ? 16 : 12), tint: joint });
        if (!drive && !lite) F.ball(H.skin, 0.0052, 0.002, 0.006, xf(x, -0.0045, 0.0715 * w, 0, 0.7), '#c79a83', 6, 4);
      }
      const th = drive ? [[-0.0240, 0.018, -0.044], [-0.0370, 0.0125, -0.031], [-0.0425, 0.000, -0.0185], [-0.0405, -0.0165, -0.0075], [-0.0330, -0.0245, 0.0055], [-0.0230, -0.0235, 0.0170]] : [[-0.026, 0.010, -0.050], [-0.044, 0.008, -0.030], [-0.050, 0.004, -0.004], [-0.044, 0.0, 0.020]];
      F.pipe(H.skin, th, (t) => 0.0138 * (1 - 0.30 * t) * (1 + 0.07 * Math.exp(-(((t - 0.6) / 0.08) ** 2))) * (t > 0.95 ? 0.8 : 1), hn(9), { color: skin, seg: hn(13), tint: (t) => { const k = 1 - 0.18 * Math.exp(-(((t - 0.6) / 0.05) ** 2)); return [k, k, k]; } });
      F.pop();
    });
    const sg = new THREE.Vector3(side, 1, 1), o = V3(at); arms[L ? 'L' : 'R'] = { S: S.clone().multiply(sg).add(o), E: E.clone().multiply(sg).add(o), W: W.clone().multiply(sg).add(o), La, Lb, pole: pole.clone().multiply(sg).normalize() };
  });

  // ------------------------------------------------ sari drape over shoulder and hair
  if (female) F.on((p) => { const k = smooth(1.14, 1.24, p.y - at[1]); return [B.chest, 1 - k, B.head, k]; }, () => {
    const veil = (s, t, off = 0) => { const a = lerp(0.36, 1.64, s) * Math.PI, y = lerp(0.96, 1.452, t), hr = smooth(1.12, 1.30, y), sr = 1 - smooth(0.98, 1.17, y), top2 = Math.sqrt(Math.max(0, 1 - smooth(1.33, 1.455, y) ** 1.6)); const rx = (lerp(0.105, 0.098, hr) + sr * 0.10) * lerp(0.10, 1, top2) + off, rz = (lerp(0.105, 0.118, hr) + sr * 0.02) * lerp(0.10, 1, top2) + off, w = 0.004 * Math.sin(a * 9 + y * 20) * (0.4 + sr); return [Math.sin(a) * (rx + w), y, lerp(-0.092, -0.062, hr) + lean + Math.cos(a) * (rz + w)]; };
    F.patch(H.sari, (s, t) => veil(s, t), n(26), n(16), { color: cloth, size: [0.7, 0.5], back: { t: 0.004, step: 2 } });
    F.patch(H.border, (s, t) => veil(0.0 + s * 0.035, t, 0.0012), 1, n(16), { color: cloth, size: [0.05, 0.5] }); F.patch(H.border, (s, t) => veil(0.965 + s * 0.035, t, 0.0012), 1, n(16), { color: cloth, size: [0.05, 0.5] });
    F.patch(H.sari, (s, t) => { const y = lerp(0.66, 1.12, t), x = lerp(-0.13, 0.16, t) + (s - 0.5) * 0.17; return [x, y, -0.085 + lean + 0.105 * Math.sqrt(Math.max(0, 1 - (x / 0.2) ** 2)) - 0.02 * smooth(0.95, 1.12, y) + 0.004 * Math.sin(s * 22) + 0.018 * (1 - t)]; }, n(10), n(12), { color: cloth, size: [0.2, 0.5] });
  });
  F.pop();
  const g = F.merged();
  // Index order: head, torso and legs come first in each material run, arms after. Rebuild so arms and legs sit at the end.
  const split = regroup(g, (i) => { const k = g.attributes.skinIndex.array[i * 4], w = g.attributes.skinWeight.array[i * 4], k2 = w > 0.5 ? k : g.attributes.skinIndex.array[i * 4 + 1]; const y = g.attributes.position.array[i * 3 + 1] - at[1]; return k2 >= B.armL || (k2 === B.root && y < 0.80); });
  bakeAO([g], opts.boxes || [], 32);
  void markArms; void rnd;
  for (const k in J) J[k].add(V3(at));
  return { geometry: g, joints: J, arms, split };
}

/** Moves triangles for which keep(vertex) holds to the end of the index; returns where they start. */
function regroup(g, keep) { const ix = g.index.array, a = [], b = []; for (let i = 0; i < ix.length; i += 3) (keep(ix[i]) && keep(ix[i + 1]) && keep(ix[i + 2]) ? b : a).push(ix[i], ix[i + 1], ix[i + 2]); ix.set(a, 0); ix.set(b, a.length); return a.length; }

const _d = new THREE.Vector3(), _p = new THREE.Vector3();
/** Where the elbow goes for a given shoulder and wrist. */
export function elbow(S, W, a, b, pole, out = new THREE.Vector3()) {
  _d.subVectors(W, S); const L = Math.min(_d.length(), (a + b) * 0.9995); _d.normalize();
  const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - x * x));
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  return out.copy(S).addScaledVector(_d, x).addScaledVector(_p, h);
}

/** A figure on a skinned mesh with flat bones, and the maths to pose it. */
export class Rider {
  /** far: an optional lighter figure of the same person, shown when the camera is some metres away. */
  constructor(fig, material, far = null) {
    this.fig = this.shown = fig; this.near = fig; this.far = far; this.bones = []; for (let i = 0; i < BONE.count; i++) { const b = new THREE.Bone(); b.matrixAutoUpdate = false; this.bones.push(b); }
    const inv = this.bones.map(() => new THREE.Matrix4()), mesh = this.mesh = new THREE.SkinnedMesh(fig.geometry, material);
    for (const b of this.bones) mesh.add(b); mesh.bind(new THREE.Skeleton(this.bones, inv), new THREE.Matrix4());
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    this.hideTop = false;
    // From the driver's own eyes the head and shirt are not drawn, but they still cast their shadow.
    mesh.onBeforeRender = (r, s, c, g) => { if (this.hideTop) g.setDrawRange(this.shown.split, g.index.count - this.shown.split); else g.setDrawRange(0, g.index.count); };
    mesh.onBeforeShadow = (r, o, c, sc, g) => g.setDrawRange(0, g.index.count);
    this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._c = new THREE.Vector3(); this._w = new THREE.Vector3(); this._e = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._m = new THREE.Matrix4(); this._t = new THREE.Matrix4(); this._eu = new THREE.Euler();
  }
  /** Switches between the detailed and the light figure; both hang on the same bones. */
  detail(near) { this.shown = near || !this.far ? this.near : this.far; this.mesh.geometry = this.shown.geometry; }
  /** Rotates bone i about joint by angles, on top of parent bone p. */
  turn(i, p, joint, rx, ry, rz) {
    const m = this.bones[i].matrix; m.makeRotationFromEuler(this._eu.set(rx, ry, rz, 'YXZ')); this._t.makeTranslation(joint.x, joint.y, joint.z); m.premultiply(this._t); this._t.makeTranslation(-joint.x, -joint.y, -joint.z); m.multiply(this._t);
    if (p >= 0) m.premultiply(this.bones[p].matrix);
  }
  /** Arm: shoulder follows the chest, wrist goes to `wrist`, the hand takes rotation `hand` about its modelled wrist. */
  arm(side, wrist, hand) {
    const A = this.fig.arms[side], u = side === 'L' ? BONE.armL : BONE.armR, S = this._a.copy(A.S).applyMatrix4(this.bones[BONE.chest].matrix), E = elbow(S, wrist, A.La, A.Lb, A.pole, this._e);
    this.aim(u, A.S, A.E, S, E); this.aim(u + 1, A.E, A.W, E, wrist);
    const m = this.bones[u + 2].matrix; m.makeRotationFromQuaternion(hand); m.setPosition(0, 0, 0); this._c.copy(A.W).applyQuaternion(hand); m.setPosition(wrist.x - this._c.x, wrist.y - this._c.y, wrist.z - this._c.z);
  }
  aim(i, a0, b0, a1, b1) { this._b.subVectors(b0, a0).normalize(); this._w.subVectors(b1, a1).normalize(); this._q.setFromUnitVectors(this._b, this._w); const m = this.bones[i].matrix; m.makeRotationFromQuaternion(this._q); this._c.copy(a0).applyQuaternion(this._q); m.setPosition(a1.x - this._c.x, a1.y - this._c.y, a1.z - this._c.z); }
  dispose() { this.near.geometry.dispose(); this.far?.geometry.dispose(); this.mesh.skeleton.dispose(); this.mesh.removeFromParent(); }
}
