// The skeleton everybody shares, a small pose solver (forward kinematics for
// the trunk, two-bone reach for arms and legs) and all the moves people make.
// Every move is a function of time; at load they are sampled into one float
// texture of bone matrices that the crowd shader reads.
//
// Model space: metres, facing +Z, +X on the person's LEFT, feet at y = 0.
// Angles in degrees. Pitch + leans forward, yaw + turns left, roll + leans right.

import * as THREE from 'three';

export const BONES = ['root', 'hips', 'spine', 'chest', 'neck', 'head', 'uarmL', 'farmL', 'handL', 'uarmR', 'farmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'load', 'veil', 'tool'];
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const NB = BONES.length;
export const CLIP_WIDTH = NB * 3;

const RAD = Math.PI / 180, PI2 = Math.PI * 2;
const ARM_A = 33 * RAD; // how far the arms stand off the body in the modelling pose
export const ARM = { upper: 0.275, fore: 0.245, hand: 0.17, dir: [Math.sin(ARM_A), -Math.cos(ARM_A), 0] };
const shoulder = [0.154, 1.355, -0.018];
const along = (k) => [shoulder[0] + ARM.dir[0] * k, shoulder[1] + ARM.dir[1] * k, shoulder[2]];

/** Joint positions in the modelling pose (left side; the right side mirrors x). */
export const REST = {
  root: [0, 0, 0], hips: [0, 0.93, 0], spine: [0, 1.04, -0.012], chest: [0, 1.19, -0.018], neck: [0, 1.425, -0.02], head: [0, 1.5, -0.004],
  uarmL: shoulder, farmL: along(ARM.upper), handL: along(ARM.upper + ARM.fore),
  thighL: [0.087, 0.885, -0.004], shinL: [0.096, 0.487, 0.012], footL: [0.102, 0.082, -0.022],
  load: [0, 1.72, 0], veil: [0, 1.33, -0.1], tool: [0, 1, 0.3],
};
for (const k of ['uarm', 'farm', 'hand', 'thigh', 'shin', 'foot']) { const l = REST[`${k}L`]; REST[`${k}R`] = [-l[0], l[1], l[2]]; }

// ------------------------------------------------------------------ tiny 3x3 / vec3 kit (arrays, row major)
const V = (x = 0, y = 0, z = 0) => [x, y, z];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const mm = (a, b) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]; return o; };
const mt = (a) => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const Rx = (d) => { const c = Math.cos(d * RAD), s = Math.sin(d * RAD); return [1, 0, 0, 0, c, -s, 0, s, c]; };
const Ry = (d) => { const c = Math.cos(d * RAD), s = Math.sin(d * RAD); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const Rz = (d) => { const c = Math.cos(d * RAD), s = Math.sin(d * RAD); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
const euler = (pitch, yaw, roll) => mm(Ry(yaw), mm(Rx(pitch), Rz(roll)));
const axisAngle = (a, d) => { const c = Math.cos(d * RAD), s = Math.sin(d * RAD), t = 1 - c, [x, y, z] = a; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; };
/** Rotation that takes the rest frame (direction d0, bend side f0) to (d1, f1). */
const frame = (d, f) => { const g = cross(d, f); return [d[0], f[0], g[0], d[1], f[1], g[1], d[2], f[2], g[2]]; };
const perp = (v, d) => { const k = dot(v, d); return nrm([v[0] - d[0] * k, v[1] - d[1] * k, v[2] - d[2] * k]); };

const armRest = {}, legRest = {};
for (const [s, k] of [[1, 'L'], [-1, 'R']]) {
  const d = [ARM.dir[0] * s, ARM.dir[1], 0];
  armRest[k] = { d, f: V(0, 0, 1), inv: mt(frame(d, V(0, 0, 1))), inward: nrm(V(-s * Math.cos(ARM_A), -Math.sin(ARM_A), 0)) };
  const h = REST[`thigh${k}`], n = REST[`shin${k}`], a = REST[`foot${k}`], d1 = nrm(sub(n, h)), d2 = nrm(sub(a, n));
  legRest[k] = { a: len(sub(n, h)), b: len(sub(a, n)), inv1: mt(frame(d1, perp(V(0, 0, 1), d1))), inv2: mt(frame(d2, perp(V(0, 0, 1), d2))) };
}

/** One pose under construction. Clip functions call these in any order, then solve() works it out. */
class Poser {
  reset() {
    this.h = [0, 0, 0, 0, 0, 0]; this.s = V(); this.c = V(); this.n = V(); this.hd = V();
    this.feet = { L: { x: 0, z: 0, lift: 0, pitch: 0, yaw: 0, out: 6 }, R: { x: 0, z: 0, lift: 0, pitch: 0, yaw: 0, out: 6 } };
    this.arms = { L: null, R: null }; this.hands = { L: V(8, 0, 0), R: V(8, 0, 0) };
    this.arm('L', 4, 9, 14); this.arm('R', 4, 9, 14);
    this.loadUp = 0; this.veilR = V(); this.toolAt = null; this.rootRot = null; this.air = 0;
    return this;
  }
  hips(x, y, z, pitch = 0, yaw = 0, roll = 0) { this.h = [x, y, z, pitch, yaw, roll]; return this; }
  spine(p, y = 0, r = 0) { this.s = V(p, y, r); return this; }
  chest(p, y = 0, r = 0) { this.c = V(p, y, r); return this; }
  neck(p, y = 0, r = 0) { this.n = V(p, y, r); return this; }
  head(p, y = 0, r = 0) { this.hd = V(p, y, r); return this; }
  /** Foot: x outwards from its natural place, z forward, lift, pitch (+ heel up, - toe up), yaw (+ toes out), out = knee turned out. */
  foot(k, x, z, lift = 0, pitch = 0, yaw = 8, out = 6) { this.feet[k] = { x, z, lift, pitch, yaw, out }; return this; }
  /** Arm by angles: fwd swing, out from the body, elbow bend, twist (+ forearm folds inward). */
  arm(k, fwd, out, bend, twist = 0) { this.arms[k] = { fwd, out, bend, twist }; return this; }
  /** Arm by target: wrist goes to a point. space: 'model', 'chest' or 'head' (offsets from that joint). Elbow points towards (ex, ey, ez), ex outwards. */
  reach(k, x, y, z, ex = 1, ey = -1, ez = -0.4, space = 'model') { this.arms[k] = { t: V(x, y, z), e: V(ex, ey, ez), space }; return this; }
  /** Hand: curl towards the palm, tilt towards the thumb, turn (+ palm forward). */
  hand(k, curl, tilt = 0, turn = 0) { this.hands[k] = V(curl, tilt, turn); return this; }

  solve(out, o) {
    const G = new Array(NB), P = new Array(NB);
    const set = (name, R, p) => { G[B[name]] = R; P[B[name]] = p; };
    const joint = (name, parent) => add(P[B[parent]], mv(G[B[parent]], sub(REST[name], REST[parent])));
    set('root', I3, V());
    const h = this.h, Rh = euler(h[3], h[4], h[5]);
    set('hips', Rh, add(REST.hips, h));
    const Rs = mm(Rh, euler(...this.s)); set('spine', Rs, joint('spine', 'hips'));
    const Rc = mm(Rs, euler(...this.c)); set('chest', Rc, joint('chest', 'spine'));
    const Rn = mm(Rc, euler(...this.n)); set('neck', Rn, joint('neck', 'chest'));
    const Rd = mm(Rn, euler(...this.hd)); set('head', Rd, joint('head', 'neck'));

    for (const [s, k] of [[1, 'L'], [-1, 'R']]) {
      // --- arm
      const S = joint(`uarm${k}`, 'chest'), a = this.arms[k], rest = armRest[k];
      let d, f, e, g;
      if (a.t) {
        const base = a.space === 'head' ? P[B.head] : a.space === 'chest' ? P[B.chest] : null, Rb = a.space === 'head' ? Rd : Rc;
        const t = V(a.t[0] * s, a.t[1], a.t[2]), T = base ? add(base, mv(Rb, t)) : t;
        const v = sub(T, S), D = Math.min(Math.max(len(v), 0.09), ARM.upper + ARM.fore - 0.004), n = nrm(v);
        const pole = perp(mv(Rc, V(a.e[0] * s, a.e[1], a.e[2])), n);
        const ca = (ARM.upper ** 2 + D * D - ARM.fore ** 2) / (2 * ARM.upper * D), al = Math.acos(Math.max(-1, Math.min(1, ca)));
        d = add(V(n[0] * Math.cos(al), n[1] * Math.cos(al), n[2] * Math.cos(al)), pole, Math.sin(al));
        e = nrm(sub(add(S, n, D), add(S, d, ARM.upper)));
        const q = dot(d, e); f = q > 0.9995 ? perp([-pole[0], -pole[1], -pole[2]], d) : perp(e, d);
      } else {
        const Rf = mm(Rc, Rx(-a.fwd)), so = Math.sin(a.out * RAD), co = Math.cos(a.out * RAD), ct = Math.cos(a.twist * RAD), st = Math.sin(a.twist * RAD);
        d = mv(Rf, V(s * so, -co, 0));
        const f0 = mv(Rf, V(0, 0, 1)), inw = mv(Rf, V(-s * co, -so, 0));
        f = add(V(f0[0] * ct, f0[1] * ct, f0[2] * ct), inw, st);
        const cb = Math.cos(a.bend * RAD), sb = Math.sin(a.bend * RAD);
        e = add(V(d[0] * cb, d[1] * cb, d[2] * cb), f, sb);
      }
      g = perp(f, e); if (dot(e, d) < 0.9995) g = perp(sub(e, V(d[0] / Math.max(dot(e, d), 0.05), d[1] / Math.max(dot(e, d), 0.05), d[2] / Math.max(dot(e, d), 0.05))), e);
      if (dot(g, f) < 0) g = V(-g[0], -g[1], -g[2]);
      const Ru = mm(frame(d, f), rest.inv), Re = mm(frame(e, g), rest.inv), el = add(S, d, ARM.upper), wr = add(el, e, ARM.fore);
      set(`uarm${k}`, Ru, S); set(`farm${k}`, Re, el);
      const q = this.hands[k];
      const Rl = mm(axisAngle(rest.d, -q[2] * s), mm(axisAngle(rest.inward, q[1] * s), axisAngle(rest.f, -q[0] * s)));
      set(`hand${k}`, mm(Re, Rl), wr);

      // --- leg
      const L = legRest[k], H = joint(`thigh${k}`, 'hips'), ft = this.feet[k], F0 = REST[`foot${k}`];
      const Rfoot = mm(Ry(ft.yaw * s), Rx(ft.pitch));
      // Heel up pivots on the ball of the foot, toe up pivots on the heel, so the contact point stays put.
      const piv = ft.pitch > 0 ? V(0, -0.082, 0.105) : V(0, -0.082, -0.04);
      let A = add(V(F0[0] * s * s + 0, F0[1], F0[2]), V(ft.x * s, ft.lift, ft.z));
      A = add(add(A, mv(Ry(ft.yaw * s), piv)), mv(Rfoot, piv), -1);
      const v = sub(A, H), max = L.a + L.b - 0.0015, D0 = len(v), D = Math.min(Math.max(D0, 0.16), max), n = nrm(v);
      const pole = perp(mv(mm(Ry(h[4] * 0.6), Ry(ft.out * s)), V(0, 0.15, 1)), n);
      const ca = (L.a ** 2 + D * D - L.b ** 2) / (2 * L.a * D), al = Math.acos(Math.max(-1, Math.min(1, ca)));
      const td = add(V(n[0] * Math.cos(al), n[1] * Math.cos(al), n[2] * Math.cos(al)), pole, Math.sin(al));
      const kn = add(H, td, L.a), an = add(H, n, D), sd = nrm(sub(an, kn));
      set(`thigh${k}`, mm(frame(td, perp(pole, td)), L.inv1), H);
      set(`shin${k}`, mm(frame(sd, perp(pole, sd)), L.inv2), kn);
      set(`foot${k}`, Rfoot, an);
    }
    // A load on the head stays nearly level and rides the head's position.
    set('load', mm(Ry(h[4] * 0.5), euler(this.hd[0] * 0.1, 0, h[5] * 0.4)), add(joint('load', 'head'), V(0, 0, 0)));
    set('veil', mm(Rc, euler(...this.veilR)), joint('veil', 'chest'));
    if (this.toolAt) { // modelled along Y through its joint
      const [p, dir] = this.toolAt(P), d = nrm(dir), x = perp(V(1, 0, 0), d);
      set('tool', mt([...x, ...d, ...cross(x, d)]), p);
    } else set('tool', Rc, joint('tool', 'chest'));

    // Whole-body turn in the air (dives and tumbles), about a pivot.
    const rr = this.rootRot;
    for (let b = 0; b < NB; b++) {
      let R = G[b], p = P[b];
      const r0 = REST[BONES[b]];
      if (rr && b !== B.root) { R = mm(rr.R, R); p = add(add(rr.p, mv(rr.R, sub(p, rr.p))), rr.t); }
      const t = sub(p, mv(R, r0));
      out[o++] = R[0]; out[o++] = R[1]; out[o++] = R[2]; out[o++] = t[0];
      out[o++] = R[3]; out[o++] = R[4]; out[o++] = R[5]; out[o++] = t[1];
      out[o++] = R[6]; out[o++] = R[7]; out[o++] = R[8]; out[o++] = t[2];
    }
    this.lastP = P;
  }
  /** Turn the whole figure about the hips: pitch forward (deg) and shift. */
  tumble(pitch, x = 0, y = 0, z = 0, roll = 0) { this.rootRot = { R: mm(Rx(pitch), Rz(roll)), p: V(0, 0.93, 0), t: V(x, y, z) }; return this; }
}

// ------------------------------------------------------------------ helpers for writing moves
const S = (t, ph = 0) => Math.sin(PI2 * (t + ph)), C = (t, ph = 0) => Math.cos(PI2 * (t + ph));
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
/** Piecewise curve through [time, value] pairs with eased segments. */
const key = (t, ...k) => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t <= k[i][0]) return mix(k[i - 1][1], k[i][1], ss(k[i - 1][0], k[i][0], t)); return k[k.length - 1][1]; };
/** A bump that rises and falls inside [a, b]. */
const bump = (t, a, b) => { const m = (a + b) / 2; return t < m ? ss(a, m, t) : 1 - ss(m, b, t); };

/**
 * Walking legs. The planted foot slides back at exactly ground speed, so a
 * person moved at `stride` metres per cycle has no sliding feet.
 */
function gait(p, t, { stride, duty = 0.62, lift = 0.075, heel = 34, strike = 16, width = 0, toes = 9, knee = 5 }) {
  for (const [k, ph] of [['L', 0], ['R', 0.5]]) {
    const u = (t + ph) % 1, half = (stride * duty) / 2;
    let z, y = 0, pitch;
    if (u < duty) { z = half - stride * u; pitch = u < 0.12 ? -strike * (1 - ss(0, 0.12, u)) : heel * ss(duty * 0.62, duty, u) ** 1.4; }
    else {
      const w = (u - duty) / (1 - duty), e = w * w * (3 - 2 * w);
      // Hermite blend so the foot leaves and lands at ground speed.
      const m = -stride * (1 - duty), w2 = w * w, w3 = w2 * w;
      z = -half * (2 * w3 - 3 * w2 + 1) + m * (w3 - 2 * w2 + w) + half * (-2 * w3 + 3 * w2) + m * (w3 - w2);
      y = lift * Math.sin(Math.PI * Math.min(1, w * 1.02)) ** 1.3 * (1 - 0.35 * e); pitch = mix(heel, -strike, ss(0, 0.85, w)) + 14 * bump(w, 0, 0.5);
    }
    p.foot(k, width, z, y, pitch, toes, knee);
  }
}

/** Hands together or loose while standing. */
const breathe = (t, n = 1) => S(t * n) * 0.8;

/**
 * All moves. dur in seconds, loop (default true), stride in metres per cycle for walks.
 * at = named moments (0..1) the behaviour code needs.
 */
export const CLIPS = {
  walk: { dur: 1.04, n: 26, stride: 1.34, f(p, t) {
    gait(p, t, { stride: 1.34 });
    p.hips(0.016 * C(t, -0.3), -0.026 - 0.015 * C(t * 2), 0, 2.5, -6 * C(t), 2.4 * C(t, -0.28)).spine(1.5, 3 * C(t), -2 * C(t, -0.28)).chest(1, 6 * C(t), -1).neck(4, -3 * C(t)).head(-6, -2 * C(t), 0);
    p.arm('L', 2 - 21 * C(t, -0.02), 8, 17 - 9 * C(t), 8).arm('R', 2 + 21 * C(t, -0.02), 8, 17 + 9 * C(t), 8);
  } },
  // Older or tired: short steps, stoop, one hand behind the back.
  stroll: { dur: 1.3, n: 26, stride: 1.02, f(p, t) {
    gait(p, t, { stride: 1.02, lift: 0.05, heel: 24, strike: 9, width: 0.012, toes: 15 });
    p.hips(0.02 * C(t, -0.3), -0.035 - 0.01 * C(t * 2), 0, 4, -4 * C(t), 2 * C(t, -0.28)).spine(6, 2 * C(t)).chest(8, 3 * C(t)).neck(8).head(-14, -2 * C(t));
    p.arm('L', -8 - 9 * C(t), 9, 16, 10).reach('R', 0.05, 1.02, -0.15, 1, -0.2, -1).hand('R', 20, 0, -60);
  } },
  // Women's walk: small even steps, one hand holding the cloth at the chest.
  glide: { dur: 0.98, n: 26, stride: 1.06, f(p, t) {
    gait(p, t, { stride: 1.06, lift: 0.05, heel: 27, strike: 10, width: -0.022, toes: 5 });
    p.hips(0.02 * C(t, -0.3), -0.022 - 0.011 * C(t * 2), 0, 1.5, -7 * C(t), 3.6 * C(t, -0.28)).spine(0, 4 * C(t), -2.6 * C(t, -0.28)).chest(1, 5 * C(t)).neck(5, -2 * C(t)).head(-3, -2 * C(t));
    p.arm('L', 1 - 15 * C(t), 7, 15, 12).reach('R', 0.05, 0.13 + 0.004 * S(t * 2), 0.17, 1, -1.3, -0.1, 'chest').hand('R', 25, 10, 20); p.veilR = V(-3 + 3 * C(t * 2), 0, 3 * C(t));
  } },
  run: { dur: 0.64, n: 20, stride: 2.35, f(p, t) {
    gait(p, t, { stride: 2.35, duty: 0.36, lift: 0.21, heel: 52, strike: 6, toes: 5 });
    p.hips(0.012 * C(t, -0.18), -0.05 + 0.032 * C(t * 2, -0.18 + 0.5), 0, 11, -9 * C(t), 2 * C(t, -0.18)).spine(5, 5 * C(t)).chest(4, 10 * C(t)).neck(-4, -5 * C(t)).head(-10, -4 * C(t));
    p.arm('L', 2 - 44 * C(t), 11, 82 - 14 * C(t), 18).arm('R', 2 + 44 * C(t), 11, 82 + 14 * C(t), 18).hand('L', 40).hand('R', 40); p.veilR = V(-26 + 6 * C(t * 2), 0, 4 * C(t));
  } },
  // Weight on one leg, a slow shift, a look around.
  idle: { dur: 6, n: 40, f(p, t) {
    const w = S(t), k = 0.028 * w;
    p.hips(k, -0.008 - 0.006 * Math.abs(w), 0, 0, 3 * w, 2.4 * w).spine(0.5 + breathe(t, 3) * 0.4, -2 * w, -2.2 * w).chest(1 + breathe(t, 3), 0, -0.8 * w).neck(4).head(-4 + 2 * S(t, 0.2), 16 * S(t, 0.1) * bump(t, 0.1, 0.9), 0);
    p.foot('L', 0.02, 0.02, 0, 0, 14).foot('R', 0.03, -0.03, 0, 0, 16); p.arm('L', 4 + w, 8, 12 + 2 * w, 10).arm('R', 3 - w, 9, 15 - 2 * w, 12);
  } },
  // Hands on hips, chest open: the man by the straw in the video.
  akimbo: { dur: 5, n: 34, f(p, t) {
    const w = S(t);
    p.hips(0.022 * w, -0.012, 0, -1, 0, 2 * w).spine(-2 + breathe(t, 3) * 0.4, 0, -1.6 * w).chest(-1 + breathe(t, 3), 3 * w).neck(5).head(-3 + 3 * S(t, 0.3), 14 * S(t, 0.15));
    p.foot('L', 0.05, 0.05, 0, 0, 20).foot('R', 0.05, -0.02, 0, 0, 18).reach('L', 0.165, 0.985, -0.01, 1, 0.1, -0.35).reach('R', 0.165, 0.985, -0.01, 1, 0.1, -0.35).hand('L', 62, 0, -30).hand('R', 62, 0, -30);
  } },
  // Arms folded, watching the road.
  folded: { dur: 5.5, n: 34, f(p, t) {
    const w = S(t);
    p.hips(0.02 * w, -0.01, 0, 0, 2 * w, 2 * w).spine(1, 0, -1.8 * w).chest(2 + breathe(t, 3)).neck(4).head(-3, 20 * S(t, 0.2));
    p.foot('L', 0.03, 0.03, 0, 0, 15).foot('R', 0.03, -0.03, 0, 0, 15);
    p.reach('L', -0.075, 0.03, 0.155, 1, -0.55, 0.2, 'chest').reach('R', -0.065, 0.005, 0.185, 1, -0.55, 0.25, 'chest').hand('L', 12, 0, 60).hand('R', 12, 0, 60);
  } },
  // Woman standing, holding the end of her scarf.
  poised: { dur: 5.5, n: 34, f(p, t) {
    const w = S(t);
    p.hips(0.024 * w, -0.008, 0, 0, 3 * w, 3 * w).spine(0, 0, -2.6 * w).chest(1 + breathe(t, 3) * 0.8).neck(5).head(-2 + 3 * S(t, 0.4), 15 * S(t, 0.1), 2 * w);
    p.foot('L', -0.005, 0.02, 0, 0, 10).foot('R', -0.005, -0.02, 0, 0, 10); p.arm('L', 3, 7, 14, 14).reach('R', 0.045, 0.1, 0.165, 1, -1.2, 0, 'chest').hand('R', 30, 8, 20);
  } },
  // Conversation with working hands.
  talk: { dur: 6.4, n: 64, f(p, t) {
    const w = S(t), a = 0.5 + 0.5 * S(t * 3, 0.1), b = 0.5 + 0.5 * S(t * 4, 0.35), g = bump(t, 0.05, 0.55), h = bump(t, 0.45, 0.98);
    p.hips(0.02 * w, -0.008, 0, 1, 4 * w, 2 * w).spine(2 + g * 2, 0, -2 * w).chest(2 + breathe(t, 3), 4 * w).neck(5 + 2 * S(t * 5)).head(-4 + 4 * S(t * 6) * g, 6 * S(t * 2), 3 * w);
    p.foot('L', 0.03, 0.04, 0, 0, 14).foot('R', 0.03, -0.03, 0, 0, 16);
    p.reach('R', mix(0.2, 0.13 + 0.09 * a, g), mix(0.93, 1.13 + 0.1 * b, g), mix(0.06, 0.27 + 0.05 * a, g), 1, -1, -0.5).hand('R', 10 + 22 * a * g, 6 * b, 40 * g);
    p.reach('L', mix(0.21, 0.14 + 0.08 * b, h), mix(0.92, 1.1 + 0.08 * a, h), mix(0.05, 0.27, h), 1, -1, -0.5).hand('L', 12 + 18 * b * h, 0, 45 * h);
  } },
  // Listening: nods, one hand at the chin for a while.
  listen: { dur: 7, n: 56, f(p, t) {
    const w = S(t), g = bump(t, 0.25, 0.85);
    p.hips(0.024 * w, -0.01, 0, 0, 2 * w, 2.4 * w).spine(1, 0, -2 * w).chest(2 + breathe(t, 3)).neck(5 + 3 * g).head(-3 + 5 * Math.max(0, S(t * 5)) * bump(t, 0, 0.4), 5 * w, 4 * g);
    p.foot('L', 0.03, -0.02, 0, 0, 16).foot('R', 0.02, 0.03, 0, 0, 12);
    p.reach('L', mix(0.21, -0.06, g), mix(0.92, 1.17, g), mix(0.04, 0.17, g), 1, -0.8, -0.3).hand('L', 12, 0, 40 * g);
    p.reach('R', mix(0.21, 0.02, g), mix(0.93, 1.42, g), mix(0.04, 0.13, g), 0.8, -1, 0.1).hand('R', 20 + 30 * g, 0, 10);
  } },
  // On a low bench, elbows on knees, a glass of tea now and then.
  sit: { dur: 8, n: 60, f(p, t) {
    const g = bump(t, 0.3, 0.62), w = S(t);
    p.hips(0, -0.475, -0.16, 6, 0, 0).spine(13 - 3 * g, 3 * w).chest(12 - 5 * g + breathe(t, 4), 3 * w).neck(3 - 4 * g).head(-14 - 7 * g, 14 * w * (1 - g));
    p.foot('L', 0.075, 0.2, 0, 0, 12, 16).foot('R', 0.06, 0.13, 0, 0, 14, 16);
    p.reach('L', 0.11, 0.6, 0.3, 1, -0.3, -0.3).hand('L', 28, 0, -10);
    p.reach('R', mix(0.13, 0.055, g), mix(0.62, 1.06, g), mix(0.29, 0.29, g), 1, -0.6, -0.2).hand('R', 30, 14 * g, 20 * g);
  } },
  // Cross-legged on the ground.
  floor: { dur: 7, n: 40, f(p, t) {
    const w = S(t);
    p.hips(0, -0.80, -0.1, 4, 0, 0).spine(10, 2 * w).chest(9 + breathe(t, 3)).neck(2).head(-9 + 3 * S(t * 2), 13 * w);
    p.foot('L', -0.2, 0.24, 0.0, 20, 62, 66).foot('R', -0.12, 0.13, 0.0, 20, 62, 66);
    p.reach('L', 0.22, 0.3, 0.2, 1, -0.4, -0.5).reach('R', 0.2, 0.31, 0.21, 1, -0.4, -0.5).hand('L', 24, 0, -30).hand('R', 24, 0, -30);
  } },
  // Squatting, flat-footed, arms resting on the knees. Seen everywhere.
  squat: { dur: 7, n: 40, f(p, t) {
    const w = S(t);
    p.hips(0.004 * w, -0.715, -0.135, 24, 0, 0).spine(16, 2 * w).chest(13 + breathe(t, 3)).neck(-6).head(-26 + 4 * S(t, 0.3), 16 * w);
    p.foot('L', 0.05, 0.05, 0, 0, 20, 17).foot('R', 0.05, 0.02, 0, 0, 20, 17);
    p.reach('L', 0.14, 0.4, 0.37, 1, 0.25, 0).reach('R', 0.15, 0.39, 0.37, 1, 0.25, 0).hand('L', 34, 0, -20).hand('R', 34, 0, -20);
  } },
  // Squatting at work: washing, sorting, cutting.
  chores: { dur: 1.9, n: 30, f(p, t) {
    const w = S(t), c = C(t);
    p.hips(0, -0.715, -0.13, 28, 2 * w, 0).spine(18, 3 * w).chest(15 + 3 * w).neck(4).head(-6 + 2 * w);
    p.foot('L', 0.06, 0.05, 0, 0, 20, 21).foot('R', 0.06, 0.03, 0, 0, 20, 21);
    p.reach('L', 0.09, 0.17 + 0.02 * c, 0.44, 1, 0.3, 0).reach('R', 0.08 + 0.02 * w, 0.17 + 0.05 * Math.max(0, w), 0.44 + 0.085 * c, 1, 0.3, 0).hand('L', 24, 0, -40).hand('R', 22 + 10 * c, 0, -40);
  } },
  // One arm up to steady a load on the head; the back stays straight.
  carry: { dur: 1.02, n: 26, stride: 1.2, f(p, t) {
    gait(p, t, { stride: 1.2, lift: 0.055, heel: 30, strike: 12 });
    p.hips(0.016 * C(t, -0.3), -0.03 - 0.008 * C(t * 2), 0, 0, -8 * C(t), 3 * C(t, -0.28)).spine(-1, 5 * C(t), -2.5 * C(t, -0.28)).chest(-1, 4 * C(t), -0.6 * C(t, -0.28)).neck(1, -0.6 * C(t)).head(-1);
    p.reach('R', 0.205, 1.765 - 0.03 - 0.008 * C(t * 2), -0.005, 1, 0.1, 0.25).hand('R', 12, 0, -10).arm('L', 2 - 20 * C(t), 9, 16, 10);
  } },
  carryStand: { dur: 5, n: 30, f(p, t) {
    const w = S(t);
    p.hips(0.02 * w, -0.012, 0, 0, 0, 2 * w).spine(-1, 0, -1.8 * w).chest(-1 + breathe(t, 3) * 0.6).neck(1).head(-1);
    p.foot('L', 0.02, 0.02, 0, 0, 12).foot('R', 0.02, -0.02, 0, 0, 12).reach('R', 0.205, 1.753, -0.005, 1, 0.1, 0.25).hand('R', 12, 0, -10).arm('L', 3, 9, 15, 10);
  } },
  // Pot on the hip, arm around its neck.
  pot: { dur: 1.02, n: 26, stride: 1.02, f(p, t) {
    gait(p, t, { stride: 1.02, lift: 0.05, heel: 27, strike: 10, width: -0.015 });
    p.hips(-0.03 + 0.016 * C(t, -0.3), -0.028 - 0.01 * C(t * 2), 0, 0, -6 * C(t), 1 + 2.6 * C(t, -0.28)).spine(0, 3 * C(t), 4 - 2 * C(t, -0.28)).chest(1, 4 * C(t), 3).neck(3).head(-3, 0, -4);
    p.reach('L', 0.27, 0.985, 0.13, 1, -0.1, -0.6).hand('L', 40, 0, -20).arm('R', 2 + 18 * C(t), 14, 16, 8); p.veilR = V(-2 + 3 * C(t * 2), 0, 3 * C(t));
  } },
  // Vendor: takes, weighs, hands over.
  sell: { dur: 7.2, n: 72, f(p, t) {
    const a = bump(t, 0.02, 0.3), b = bump(t, 0.32, 0.62), c = bump(t, 0.64, 0.98), w = S(t);
    p.hips(0.02 * w, -0.012, 0.01 * c, 3 + 8 * a, 14 * a - 10 * b, 1.5 * w).spine(4 + 13 * a + 4 * c, 10 * a - 5 * b).chest(3 + 6 * a + breathe(t, 3), 6 * a).neck(5 - 4 * c).head(-1 + 9 * a - 7 * c, 9 * a - 5 * b);
    p.foot('L', 0.03, 0.05, 0, 0, 12).foot('R', 0.03, -0.03, 0, 0, 14);
    p.reach('L', 0.16 + 0.1 * a, 0.98 - 0.05 * a + 0.14 * b, 0.2 + 0.2 * a + 0.08 * b, 1, -0.8, -0.5).hand('L', 24 * (1 - b), 0, 30 + 40 * b);
    p.reach('R', 0.15 - 0.03 * c, 0.97 + 0.02 * a + 0.2 * b + 0.16 * c, 0.18 + 0.2 * a + 0.1 * b + 0.28 * c, 1, -0.9, -0.5).hand('R', 20, 0, 70 * c + 20 * b);
  } },
  // Vendor calling people over.
  call: { dur: 3.2, n: 40, f(p, t) {
    const b = Math.max(0, S(t * 3)) * bump(t, 0.05, 0.95), w = S(t);
    p.hips(0.015 * w, -0.01, 0, 1, -6, 2 * w).spine(0, -5, -2).chest(-3 + breathe(t, 2), -8).neck(3).head(-9 + 3 * S(t * 3), -6 + 14 * w);
    p.foot('L', 0.03, -0.02, 0, 0, 14).foot('R', 0.03, 0.05, 0, 0, 14).reach('R', 0.27 - 0.05 * b, 1.4 + 0.13 * b, 0.33 - 0.12 * b, 1, -0.7, -0.2).hand('R', 6 + 46 * b, 0, 60).reach('L', 0.05, 1.03, 0.155, 1, -0.9, -0.4).hand('L', 25, 0, 20);
  } },
  // Bent at the waist, pulling straw with a long rake.
  rake: { dur: 2.5, n: 40, f(p, t) {
    const u = 0.5 - 0.5 * C(t), pull = u; // 0 = reached out, 1 = pulled in
    p.hips(0.01, -0.1 - 0.02 * pull, -0.06 - 0.06 * pull, 27 - 7 * pull, -8 + 6 * pull, 0).spine(16 - 8 * pull, -4).chest(12 - 5 * pull, -8 + 10 * pull).neck(-4).head(-10);
    p.foot('L', 0.05, 0.24, 0, 0, 8, 10).foot('R', 0.05, -0.16, 0, 6, 22, 14);
    const lift = 0.09 * Math.max(0, S(t, 0.5));
    p.reach('L', 0.09, 0.78 + lift * 0.5, 0.62 - 0.26 * pull, 1, -0.6, 0).reach('R', 0.12, 0.93 + lift * 0.3, 0.32 - 0.24 * pull, 1, -0.3, -0.4).hand('L', 34, 0, -20).hand('R', 34, 0, -20);
    p.toolAt = (P) => { const l = add(P[B.handL], V(-0.02, -0.05, 0.05)), r = add(P[B.handR], V(0.02, -0.04, 0.05)); return [l, sub(r, l)]; };
  } },
  // Bent double, gathering with both hands: rice planting, picking up straw.
  gather: { dur: 2.8, n: 40, f(p, t) {
    const u = 0.5 - 0.5 * C(t), a = bump(t, 0.05, 0.55), b = bump(t, 0.5, 1);
    p.hips(0, -0.12 + 0.03 * u, -0.13, 58 - 6 * u, 5 * S(t), 0).spine(22, 4 * S(t)).chest(16 - 5 * u, 6 * S(t)).neck(-16).head(-16);
    p.foot('L', 0.08, 0.12, 0, 0, 12, 12).foot('R', 0.08, -0.1, 0, 0, 14, 12);
    p.reach('L', 0.12 - 0.06 * a, 0.2 + 0.2 * a, 0.46 - 0.12 * a, 1, 0, -0.2).reach('R', 0.12 - 0.06 * b, 0.2 + 0.2 * b, 0.46 - 0.12 * b, 1, 0, -0.2).hand('L', 40, 0, -30).hand('R', 40, 0, -30);
  } },
  // Hailing a rickshaw: arm out, palm down, patting the air.
  hail: { dur: 1.7, n: 34, f(p, t) {
    const b = 0.5 + 0.5 * S(t * 2);
    p.hips(-0.015, -0.01, 0, 2, 4, -1.5).spine(2, 0, 2).chest(1, 4, 2).neck(3).head(-7, 0, -2);
    p.foot('L', 0.02, 0.06, 0, 0, 10).foot('R', 0.03, -0.04, 0, 0, 14).reach('R', 0.34, 1.32 + 0.1 * b, 0.36, 1, -0.6, -0.4).hand('R', 38 - 52 * b, 0, -70).arm('L', 5, 9, 18, 12);
  } },
  // Stepping up into the rickshaw (seen from its left side).
  board: { dur: 1.15, n: 30, loop: false, f(p, t) {
    const a = ss(0.05, 0.4, t), b = ss(0.4, 0.95, t);
    p.hips(-0.02, -0.06 * bump(t, 0.1, 0.6) + 0.2 * b, 0.1 * a + 0.4 * b, 14 * a + 14 * b, 0, 3).spine(10 * a + 8 * b).chest(6 * a).neck(6 * b).head(4 * b);
    p.foot('L', 0, 0.42 * a, 0.33 * ss(0, 0.32, t) + 0.0, 12 * bump(t, 0, 0.35), 5).foot('R', 0, mix(0, 0.52, b), 0.33 * ss(0.45, 0.8, t), 40 * bump(t, 0.3, 0.8), 5);
    p.reach('R', 0.2, 1.25 + 0.12 * b, 0.36 + 0.2 * b, 1, -0.5, 0).reach('L', 0.2, 1.2 + 0.12 * b, 0.34 + 0.2 * b, 1, -0.5, 0).hand('R', 40).hand('L', 40);
  } },
  // Running leap that lands on the feet and staggers on.
  leap: { dur: 0.95, n: 36, loop: false, f(p, t) {
    const c = bump(t, -0.12, 0.2), a = bump(t, 0.08, 0.62), l = bump(t, 0.52, 0.86), e = ss(0.75, 1, t);
    p.hips(0, -0.16 * c + 0.2 * a - 0.17 * l - 0.01, 0, 20 * c + 16 * a + 17 * l, 0, 0).spine(8 * a + 9 * l, 7 * a).chest(3, -6 * a).neck(-5 * a).head(-9 * (a + l), 0);
    p.foot('L', 0.02, mix(0, 0.5, ss(0.05, 0.4, t)) - 0.36 * ss(0.62, 0.95, t), 0.32 * a, 24 * bump(t, 0.02, 0.3) - 16 * bump(t, 0.35, 0.62), 6).foot('R', 0.02, mix(0, -0.5, ss(0.08, 0.38, t)) + 0.44 * ss(0.5, 0.85, t), 0.28 * a + 0.09 * bump(t, 0.5, 0.88), 58 * bump(t, 0.02, 0.86), 6);
    p.arm('L', mix(4, -48 + 96 * ss(0.4, 0.8, t), a + l > 1 ? 1 : a + l), 12 + 44 * (a + l * 0.8), 30 + 24 * a, 0).arm('R', mix(4, 92 - 58 * ss(0.4, 0.8, t), a + l > 1 ? 1 : a + l), 12 + 34 * (a + l * 0.8), 34 + 20 * a, 0).hand('L', 5).hand('R', 5);
    p.veilR = V(-50 * a - 10 * l, 0, 0); void e;
  } },
  // Full-length dive: hands first, a short slide, face down on straw or dust.
  dive: { dur: 1.0, n: 40, loop: false, f(p, t) {
    const c = bump(t, -0.12, 0.16), fly = ss(0.05, 0.3, t), land = ss(0.42, 0.68, t), a = bump(t, 0.06, 0.6);
    p.hips(0, -0.18 * c, 0, 22 * c, 0, 0).spine(mix(6, -9, land)).chest(mix(4, -7, land)).neck(-10 * fly).head(-24 * fly - 6 * land, 10 * land);
    p.foot('L', 0.02, -0.14 * fly, 0.06 * fly + 0.05 * bump(t, 0.4, 0.8), 40 * fly, 5, 5).foot('R', 0.02, -0.06 * fly, 0.13 * fly * (1 - land) + 0.02, 44 * fly, 5, 5);
    p.arm('L', mix(4, 148, fly), mix(9, 20, fly), mix(14, 34, land), 10 * land).arm('R', mix(4, 152, fly), mix(9, 18, fly), mix(14, 46, land), 14 * land).hand('L', -24 * land).hand('R', -24 * land);
    // Body swings from upright to flat about the hips; ends 13 cm off the ground.
    p.tumble(mix(0, 74, ss(0.06, 0.32, t)) + 14 * land, 0, 0.12 * a - 0.795 * ss(0.26, 0.66, t) - 0.0, 0, 5 * S(t) * a); p.veilR = V(-40 * a, 0, 0);
  } },
  // From flat on the front: push up, one knee, stand, dust off.
  rise: { dur: 2.1, n: 60, loop: false, f(p, t) {
    const a = ss(0.02, 0.3, t), b = ss(0.26, 0.56, t), c = ss(0.52, 0.78, t), d = bump(t, 0.76, 1.0);
    p.hips(0, mix(mix(-0.0, -0.5, a), -0.02, c), -0.1 * a * (1 - c), mix(0, mix(38, 0, c), b), 0, 0).spine(mix(-9, mix(20, 1, c), a) + 14 * d).chest(mix(-7, mix(12, 1, c), a) + 8 * d).neck(-10 * (1 - c) + 6 * d).head(mix(-30, mix(-22, -4, c), a) + 14 * d, 10 * (1 - a));
    p.foot('L', 0.02, mix(-0.14, mix(-0.25, 0.12, b), a) * (1 - c), 0.06 * (1 - a) + 0.1 * bump(t, 0.24, 0.5), mix(40, mix(48, 0, b), a), 6, 8).foot('R', 0.02, mix(-0.06, -0.38, a) * (1 - c), 0.02 * (1 - a) + 0.05 * bump(t, 0.6, 0.8), mix(44, 58, a) * (1 - c), 6, 8);
    p.arm('L', mix(mix(148, 74, a), 10, c) + 24 * d, mix(20, 9, a) + 8 * d, mix(34, mix(12, 14, c), a) + 20 * d, 8).arm('R', mix(mix(152, 78, a), 10, c) + 20 * d, mix(18, 9, a) + 8 * d, mix(46, mix(12, 14, c), a) + 30 * d * (0.6 + 0.4 * S(t * 9)), 10).hand('L', -24 * (1 - c)).hand('R', -24 * (1 - c));
    p.tumble(mix(88, 0, ss(0.08, 0.54, t)), 0, mix(-0.795, 0, ss(0.0, 0.44, t)), 0);
  } },
  // Hop backwards, arms thrown up, still facing the danger.
  recoil: { dur: 0.85, n: 32, loop: false, f(p, t) {
    const c = bump(t, -0.14, 0.18), a = bump(t, 0.06, 0.6), l = bump(t, 0.5, 0.95), u = Math.min(1, a + l * 0.8);
    p.hips(0, -0.13 * c + 0.11 * a - 0.1 * l - 0.01, 0, 10 * c + 9 * a - 6 * l, 0, 0).spine(12 * a - 5 * l).chest(6 * a - 3 * l).neck(6 * a).head(-7 * u);
    p.foot('L', 0.04, 0.24 * a - 0.12 * l, 0.17 * a, -20 * a, 10).foot('R', 0.05, 0.08 * a - 0.26 * l, 0.22 * a, 10 * a + 26 * l, 12);
    p.arm('L', mix(4, 62, u), mix(9, 56, u), mix(14, 74, u), -16 * u).arm('R', mix(4, 66, u), mix(9, 52, u), mix(14, 80, u), -16 * u).hand('L', -34 * u).hand('R', -34 * u); p.veilR = V(18 * a, 0, 0);
  } },
  // Quick sideways shuffle backwards when a horn sounds.
  backoff: { dur: 0.7, n: 24, stride: 0.75, f(p, t) {
    const u = 1 - t; gait(p, u, { stride: 0.75, lift: 0.07, heel: 26, strike: 6, width: 0.03 });
    p.hips(0.01 * C(u), -0.05 - 0.01 * C(u * 2), 0, -2, -4 * C(u), 2 * C(u)).spine(3).chest(2, 3 * C(u)).neck(4).head(-4);
    p.arm('L', 20, 20, 52 + 5 * C(u), 4).arm('R', 24, 22, 56 - 5 * C(u), 4).hand('L', -18).hand('R', -18);
  } },
  // Shaking a fist after the rickshaw.
  fist: { dur: 1.5, n: 40, f(p, t) {
    const k = S(t * 4), w = S(t);
    p.hips(0.01 * w, -0.012, 0.01, 5, 8, 1).spine(5, -4).chest(2, -10 + 2 * k).neck(2).head(-9 + 2 * k, 4);
    p.foot('L', 0.04, 0.13, 0, 0, 10).foot('R', 0.04, -0.1, 0, 3, 18).reach('R', 0.25, 1.62 + 0.045 * k, 0.2 + 0.05 * k, 1, -0.6, 0.15).hand('R', 74, 0, 10).reach('L', 0.16, 0.99, 0, 1, 0.1, -0.4).hand('L', 60, 0, -30);
  } },
  // Both arms up, bouncing: children when something exciting goes by.
  cheer: { dur: 0.9, n: 30, f(p, t) {
    const j = Math.abs(S(t)), k = S(t * 2);
    p.hips(0, -0.07 + 0.15 * j, 0, 3, 5 * S(t), 0).spine(-2).chest(-3, 4 * S(t)).neck(2).head(-12, 6 * S(t));
    p.foot('L', 0.03, 0.02, 0.1 * j, 30 * j, 10).foot('R', 0.03, -0.02, 0.1 * j, 30 * j, 10).reach('L', 0.25, 1.78 + 0.06 * k + 0.1 * j, 0.09, 1, 0, 0.1).reach('R', 0.25, 1.78 - 0.06 * k + 0.1 * j, 0.09, 1, 0, 0.1).hand('L', -10, 0, 60).hand('R', -10, 0, 60);
  } },
  // Look at that! Arm straight out.
  point: { dur: 2.6, n: 34, f(p, t) {
    const w = S(t), k = S(t * 3) * 0.02;
    p.hips(0.012 * w, -0.01, 0, 3, 8, 1).spine(2, -2).chest(1, -9).neck(2).head(-5, 3 * w);
    p.foot('L', 0.03, 0.08, 0, 0, 10).foot('R', 0.04, -0.05, 0, 0, 16).reach('R', 0.16, 1.42 + k, 0.5, 1, -1, 0).hand('R', 4, 0, -50).arm('L', 5, 10, 18, 12);
  } },
  // Waving at the rickshaw.
  greet: { dur: 1.2, n: 30, f(p, t) {
    const k = S(t * 2);
    p.hips(0.012, -0.01, 0, 0, 0, 1.6).spine(0, 0, -2).chest(-1).neck(2).head(-7, 0, 3);
    p.foot('L', 0.02, 0.02, 0, 0, 12).foot('R', 0.03, -0.03, 0, 0, 14).reach('R', 0.29 + 0.075 * k, 1.68, 0.16, 1, -0.5, 0.1).hand('R', -6, 24 * k, 70).arm('L', 4, 9, 14, 10);
  } },
};

/** Samples every clip. Returns { data, width, height, info: { name: { base, n, dur, loop, stride } } }. */
export function bakeClips() {
  const info = {}, p = new Poser();
  let rows = 0;
  for (const k in CLIPS) { const c = CLIPS[k]; info[k] = { base: rows, n: c.n, dur: c.dur, loop: c.loop !== false, stride: c.stride || 0 }; rows += c.n; }
  const data = new Float32Array(CLIP_WIDTH * rows * 4);
  for (const k in CLIPS) {
    const c = CLIPS[k], i = info[k];
    for (let r = 0; r < i.n; r++) { p.reset(); c.f(p, i.loop ? r / i.n : r / (i.n - 1)); p.solve(data, (i.base + r) * CLIP_WIDTH * 4); }
  }
  return { data, width: CLIP_WIDTH, height: rows, info };
}

export function clipTexture(baked) {
  const t = new THREE.DataTexture(baked.data, baked.width, baked.height, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

/** Points that mark out the body: [bone, x, y, z at rest, radius with clothes on]. */
export const BODY_POINTS = [['head', 0, 1.62, 0.01, 0.13], ['chest', 0, 1.28, 0, 0.17], ['hips', 0, 0.95, 0, 0.19]];
for (const s of [1, -1]) {
  const k = s > 0 ? 'L' : 'R', H = REST[`hand${k}`], E = REST[`farm${k}`];
  BODY_POINTS.push([`uarm${k}`, 0.17 * s, 1.36, -0.015, 0.075], [`farm${k}`, E[0], E[1], E[2], 0.06], [`hand${k}`, H[0] + ARM.dir[0] * s * 0.15, H[1] + ARM.dir[1] * 0.15, H[2], 0.045]);
  BODY_POINTS.push([`shin${k}`, 0.096 * s, 0.487, 0.02, 0.085], [`shin${k}`, 0.1 * s, 0.25, 0, 0.11], [`foot${k}`, 0.102 * s, 0.04, -0.06, 0.05], [`foot${k}`, 0.102 * s, 0.03, 0.17, 0.05]);
}
export const REACH_N = 16;
/** For every pose, how far the body sticks out from where it stands, in 16 directions (0 = ahead, turning left). */
export function bodyReach(baked) {
  const out = new Float32Array(baked.height * REACH_N), D = baked.data;
  for (let r = 0; r < baked.height; r++) for (const [bone, x, y, z, rad] of BODY_POINTS) {
    const o = (r * CLIP_WIDTH + B[bone] * 3) * 4, X = D[o] * x + D[o + 1] * y + D[o + 2] * z + D[o + 3], Z = D[o + 8] * x + D[o + 9] * y + D[o + 10] * z + D[o + 11];
    for (let k = 0; k < REACH_N; k++) { const a = (k / REACH_N) * Math.PI * 2, v = X * Math.sin(a) + Z * Math.cos(a) + rad; if (v > out[r * REACH_N + k]) out[r * REACH_N + k] = v; }
  }
  return out;
}
