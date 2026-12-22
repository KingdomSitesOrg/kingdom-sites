// Leaf and bark textures. Every leaf is modelled as a small curved blade with
// a midrib and veins, arranged the way the real plant grows, then photographed
// from straight on into one layer of a texture array: colour with coverage in
// one, normal, shade and translucency in the other. One array per draw call
// family means a whole forest shares a single material.

import * as THREE from 'three';
import { makeRng, lerp, clamp, TAU } from '../core/util.js';
import { NOISE_GLSL } from '../render/texbaker.js';

// Layer numbers used by the mesh builders.
export const T = {
  BAMBOO_A: 0, BAMBOO_B: 1, MANGO: 2, PINNATE: 3, FINE: 4, EUC: 5, COCONUT: 6, ARECA: 7, DATE: 8, BANANA: 9, CREEPER: 10, SHRUB: 11,
  BARK: 12, PALE: 13, PALM: 14, CULM: 15, STEM: 16, SCAR: 17,
};
export const C = {
  MAIZE_LEAF: 0, MAIZE: 1, MUSTARD: 2, MUSTARD_TOP: 3, PADDY: 4, WHEAT: 5, POTATO: 6, STUBBLE: 7, GRASS: 8, DRY: 9, WEED: 10, REED: 11, HYACINTH: 12, HYACINTH_TOP: 13, LITTER: 14,
};

const rgb = (r, g, b) => [Math.pow(r / 255, 2.2), Math.pow(g / 255, 2.2), Math.pow(b / 255, 2.2)];
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// How wide a blade is along its length (0 = stalk, 1 = tip).
const SHAPES = {
  lance: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t * 0.985 + 0.012, 0.52)), 0.85),
  oval: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t * 0.98 + 0.015, 0.82)), 0.72),
  drop: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t * 0.98 + 0.015, 0.66)), 0.7),
  strap: (t) => (t < 0.12 ? 0.55 + t * 3.7 : Math.pow(1 - Math.pow((t - 0.12) / 0.88, 2.4), 0.8)),
  grass: (t) => 1 - Math.pow(t, 1.7),
  heart: (t) => (t < 0.16 ? 0.55 + 2.4 * t : 0.94 * Math.pow(1 - Math.pow((t - 0.16) / 0.84, 1.55), 0.85)),
  round: (t) => Math.sqrt(Math.max(0, 1 - Math.pow(t * 2 - 1, 2) * 0.98)),
};
const VEIN = { parallel: 0, feather: 1, pad: 2, palm: 3, petal: 4, stem: 9, back: 8 };

/** Collects blades and stalks for one card. Units are metres, origin bottom left. */
class Card {
  constructor(w, h, back) {
    this.w = w; this.h = h;
    this.p = []; this.n = []; this.c = []; this.l = []; this.i = []; this.count = 0;
    // Empty areas carry the average leaf colour with zero coverage, so edges never fringe.
    const b = back;
    for (const [x, y] of [[0, 0], [w, 0], [w, h], [0, h]]) this._v(x, y, -0.02, 0, 0, 1, b, 0, 0, 8, 0);
    this.i.push(0, 1, 2, 0, 2, 3);
  }
  _v(x, y, z, nx, ny, nz, c, side, t, vein, rnd) {
    this.p.push((x / this.w) * 2 - 1, (y / this.h) * 2 - 1, z);
    const l = Math.hypot(nx, ny, nz) || 1;
    this.n.push(nx / l, ny / l, nz / l); this.c.push(c[0], c[1], c[2]); this.l.push(side, t, vein, rnd);
    return this.count++;
  }
  /**
   * One blade. a = direction (0 up, positive to the right), bend = extra turn by the tip,
   * roll = twist about its own axis, pitch = towards or away from the viewer, z = 0 back … 1 front.
   */
  leaf({ x, y, a, len, wid, bend = 0, roll = 0, pitch = 0, z = 0.5, shape = 'lance', col, tip = col, fold = 0.4, seg = 5, vein = 'parallel', rnd = 0.5 }) {
    const f = SHAPES[shape], v = VEIN[vein];
    let px = x, py = y;
    const step = (len / seg) * Math.cos(pitch);
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, ang = a + bend * t, dx = Math.sin(ang), dy = Math.cos(ang), rx = dy, ry = -dx;
      const hw = wid * 0.5 * f(t) * Math.max(0.25, Math.abs(Math.cos(roll))), c = mix3(col, tip, t);
      const sr = Math.sin(roll), cr = Math.cos(roll), sp = Math.sin(pitch + (bend ? 0.25 * t : 0));
      for (let s = -1; s <= 1; s++) {
        const k2 = sr + s * fold;
        this._v(px + rx * hw * s, py + ry * hw * s, z, rx * k2 - dx * sp, ry * k2 - dy * sp, cr, c, s, t, v, rnd);
      }
      if (k > 0) { const o = this.count - 6; this.i.push(o, o + 1, o + 4, o, o + 4, o + 3, o + 1, o + 2, o + 5, o + 1, o + 5, o + 4); }
      px += dx * step; py += dy * step;
    }
  }
  /** A stalk through a list of [x, y] points. */
  stem(pts, w0, w1, col, z = 0.5) {
    for (let k = 0; k < pts.length; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, rx = dy / l, ry = -dx / l, t = k / (pts.length - 1), w = lerp(w0, w1, t) / 2;
      this._v(pts[k][0] - rx * w, pts[k][1] - ry * w, z, -rx, -ry, 0.6, col, -1, t, 9, 0.5);
      this._v(pts[k][0] + rx * w, pts[k][1] + ry * w, z, rx, ry, 0.6, col, 1, t, 9, 0.5);
      if (k > 0) { const o = this.count - 4; this.i.push(o, o + 1, o + 3, o, o + 3, o + 2); }
    }
  }
  /** Free quad with a flat colour (torn banana strips). */
  quad(pts, n, col, luv, vein, rnd, z) {
    const o = this.count;
    pts.forEach((p, k) => this._v(p[0], p[1], z, n[0], n[1], n[2], Array.isArray(col[0]) ? col[k] : col, luv[k][0], luv[k][1], VEIN[vein], rnd));
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('luv', new THREE.Float32BufferAttribute(this.l, 4));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    return g;
  }
}

/** A gently wandering line of points. */
function wander(r, x, y, a, len, bend, n = 7) {
  const pts = [[x, y]];
  let ang = a;
  for (let i = 1; i <= n; i++) { ang += bend / n + (r() - 0.5) * 0.12; x += (Math.sin(ang) * len) / n; y += (Math.cos(ang) * len) / n; pts.push([x, y]); }
  pts.end = ang;
  return pts;
}
const along = (pts, t) => { const f = clamp(t, 0, 0.9999) * (pts.length - 1), i = Math.floor(f), k = f - i, a = pts[i], b = pts[i + 1]; return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), Math.atan2(b[0] - a[0], b[1] - a[1])]; };

// ------------------------------------------------------------------ tree cards

function bamboo(seed, dense) {
  const r = makeRng(seed), W = 0.98, H = 1.3, card = new Card(W, H, rgb(96, 112, 46));
  const tones = [rgb(94, 116, 46), rgb(116, 134, 58), rgb(76, 98, 40), rgb(140, 148, 76), rgb(62, 84, 36)];
  const main = wander(r, W / 2, -0.01, (r() - 0.5) * 0.1, H * 0.86, (r() - 0.5) * 0.25, 9);
  card.stem(main, 0.012, 0.004, rgb(138, 132, 74), 0.35);
  const fan = (pts, n, z, spread) => {
    for (let i = 0; i < n; i++) {
      const t = 0.18 + (0.82 * (i + 0.4 * r())) / (n - 0.4), [x, y, a] = along(pts, t), side = i % 2 ? 1 : -1, last = i >= n - 1;
      const old = r() < 0.07, col = old ? rgb(168, 148, 82) : mul(r.pick(tones), 0.8 + 0.45 * r());
      card.leaf({ x, y, a: a + (last ? (r() - 0.5) * 0.2 : side * r.range(0.35, spread)), len: r.range(0.13, 0.23) * (0.75 + 0.35 * Math.sin(Math.PI * t)), wid: r.range(0.019, 0.030), bend: side * r.range(-0.1, 0.5), roll: r.range(-0.9, 0.9), pitch: r.range(-0.5, 0.5), z: clamp(z + (r() - 0.5) * 0.25, 0.02, 0.98), col: mul(col, 0.55 + 0.5 * z), tip: mul(col, 0.62 + 0.55 * z), shape: 'lance', seg: 5, rnd: r() });
    }
  };
  const twigs = dense ? 16 : 12;
  for (let i = 0; i < twigs; i++) {
    const t = 0.05 + (0.88 * i) / twigs, [x, y, a] = along(main, t), side = i % 2 ? 1 : -1, z = 0.15 + 0.8 * r();
    const tw = wander(r, x, y, a + side * r.range(0.55, 1.15), r.range(0.26, 0.44) * (1.1 - t * 0.5), -side * r.range(0.1, 0.55), 5);
    card.stem(tw, 0.006, 0.003, rgb(132, 128, 70), z - 0.02);
    fan(tw, dense ? 11 : 9, z, 0.95);
  }
  fan(main, dense ? 14 : 10, 0.85, 0.9);
  return card;
}

function mango() {
  const r = makeRng(31), W = 1.2, card = new Card(W, W, rgb(52, 68, 32));
  const tones = [rgb(58, 82, 36), rgb(74, 98, 42), rgb(46, 68, 32), rgb(94, 112, 50), rgb(110, 116, 56)];
  const whorl = (x, y, a, n, z, s) => {
    const young = r() < 0.06;
    for (let i = 0; i < n; i++) {
      const ang = a + ((i + r() * 0.6) / n - 0.5) * 5.0, front = Math.cos(ang - a), col = young ? mix3(rgb(140, 140, 66), rgb(128, 104, 58), r()) : mul(r.pick(tones), 0.8 + 0.5 * r());
      card.leaf({ x, y, a: ang, len: r.range(0.15, 0.235) * s * (0.8 + 0.2 * front), wid: r.range(0.044, 0.062) * s, bend: r.range(-0.35, 0.35), roll: r.range(-0.75, 0.75), pitch: r.range(-0.65, 0.65), z: clamp(z + (r() - 0.5) * 0.2, 0.02, 0.98), col: mul(col, 0.34 + 0.8 * z), shape: 'oval', vein: 'feather', fold: 0.32, seg: 6, rnd: r() });
    }
  };
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 1.9 + (r() - 0.5) * 0.2, tw = wander(r, W / 2, 0, a * 0.8, r.range(0.42, 1.0) * (1 - Math.abs(a) * 0.16), a * 0.4, 6), z = 0.12 + 0.82 * r();
    card.stem(tw, 0.016, 0.007, rgb(98, 88, 62), z - 0.12);
    for (let k = 1; k <= 3; k++) { const [x, y, d] = along(tw, 0.32 + k * 0.226); whorl(x, y, d + (r() - 0.5) * 0.8, 8, clamp(z + (k - 2) * 0.12, 0.05, 0.95), 1); }
  }
  for (let i = 0; i < 5; i++) whorl(W * r.range(0.25, 0.75), W * r.range(0.14, 0.7), r() * TAU, 8, 0.08 + 0.2 * r(), 0.95);
  return card;
}

/** Feathered leaves on one stalk: mahogany, neem, koroi. */
function pinnate(seed, o) {
  const r = makeRng(seed), W = o.w, card = new Card(W, W, mul(o.tones[0], 0.9));
  const frond = (x, y, a, len, z) => {
    const rib = wander(r, x, y, a, len, (r() - 0.5) * 0.9 + Math.sin(a) * 0.35, 6), n = o.pairs;
    card.stem(rib, 0.006, 0.003, rgb(128, 124, 70), z - 0.01);
    const base = mul(r.pick(o.tones), 0.78 + 0.5 * r());
    for (let k = 0; k <= n; k++) for (const s of k === n ? [0] : [-1, 1]) {
      const [px, py, d] = along(rib, 0.16 + (0.84 * k) / n);
      card.leaf({ x: px, y: py, a: d + s * r.range(0.75, 1.15), len: o.leaf * r.range(0.8, 1.15) * (0.75 + 0.35 * Math.sin((Math.PI * (k + 0.8)) / (n + 1))), wid: o.wide * r.range(0.85, 1.15), bend: -s * r.range(0, 0.45), roll: r.range(-0.8, 0.8), pitch: r.range(-0.5, 0.5), z: clamp(z + (r() - 0.5) * 0.08, 0.02, 0.98), col: mul(base, (0.5 + 0.6 * z) * (0.88 + 0.24 * r())), shape: 'oval', vein: 'feather', fold: 0.25, seg: o.seg, rnd: r() });
    }
  };
  for (let i = 0; i < o.twigs; i++) {
    const a = (i / Math.max(1, o.twigs - 1) - 0.5) * o.spread, tw = wander(r, W / 2, 0, a * 0.62, W * r.range(0.40, 0.80) * (1 - Math.abs(a) * 0.22), a * 0.3, 7), z = 0.2 + 0.7 * r();
    card.stem(tw, 0.012, 0.004, rgb(112, 100, 72), z - 0.1);
    for (let k = 0; k < o.per; k++) { const [x, y, d] = along(tw, 0.24 + (0.76 * (k + r() * 0.5)) / o.per); frond(x, y, d + (k % 2 ? 1 : -1) * r.range(0.35, 1.1) * (k === o.per - 1 ? 0.2 : 1), o.len * r.range(0.8, 1.15), clamp(z + (r() - 0.5) * 0.4, 0.05, 0.95)); }
  }
  return card;
}

function eucalyptus() {
  const r = makeRng(77), W = 1.4, card = new Card(W, W, rgb(88, 104, 66));
  const tones = [rgb(96, 114, 70), rgb(116, 130, 84), rgb(78, 96, 60), rgb(134, 142, 98)];
  for (let i = 0; i < 8; i++) {
    const a = (i / 7 - 0.5) * 1.7, tw = wander(r, W / 2, 0, a * 0.62, W * r.range(0.56, 0.84) * (1 - Math.abs(a) * 0.2), a * 0.3, 7), z = 0.2 + 0.7 * r();
    card.stem(tw, 0.012, 0.004, rgb(146, 118, 88), z - 0.05);
    for (let k = 0; k < 17; k++) {
      const [x, y, d] = along(tw, 0.12 + (0.88 * (k + r())) / 17), s = k % 2 ? 1 : -1, col = mul(r.pick(tones), (0.55 + 0.55 * z) * (0.85 + 0.35 * r()));
      card.leaf({ x, y, a: d + s * r.range(0.3, 1.0), len: r.range(0.12, 0.21), wid: r.range(0.02, 0.031), bend: s * r.range(0.2, 0.9), roll: r.range(-1, 1), pitch: r.range(-0.5, 0.5), z: clamp(z + (r() - 0.5) * 0.2, 0.02, 0.98), col, shape: 'lance', vein: 'feather', fold: 0.2, seg: 5, rnd: r() });
    }
  }
  return card;
}

/** A whole palm frond laid flat, stalk at the bottom. */
function frond(seed, o) {
  const r = makeRng(seed), { w, h } = o, card = new Card(w, h, mul(o.tones[0], 0.9));
  card.stem([[w / 2, 0], [w / 2, h * 0.3], [w / 2, h * 0.7], [w / 2, h * 0.985]], o.rib, 0.008, o.ribCol, 0.6);
  for (let k = 0; k < o.n; k++) for (const s of [-1, 1]) {
    const t = o.start + (1 - o.start) * ((k + 0.5 + (r() - 0.5) * 0.5) / o.n), y = t * h * 0.97;
    const L = o.len * Math.pow(Math.sin(Math.PI * clamp(0.10 + t * 0.80, 0, 1)), 0.55) * r.range(0.9, 1.06), a = s * lerp(o.a0, o.a1, t) + (r() - 0.5) * 0.12;
    const dry = r() < o.dry, base = dry ? rgb(170, 146, 92) : mul(r.pick(o.tones), 0.8 + 0.42 * r());
    if (r() < o.gap) continue; // a missing leaflet here and there
    const room = Math.min(w / 2 / Math.max(0.2, Math.abs(Math.sin(a))) - 0.01, (h * 0.995 - y) / Math.max(0.2, Math.cos(a)));
    card.leaf({ x: w / 2 + s * o.rib * 0.3, y, a, len: Math.min(L, room), wid: o.wide * r.range(0.85, 1.15), bend: s * r.range(-0.25, 0.12), roll: s * r.range(0.1, 0.8), pitch: r.range(-0.25, 0.25), z: 0.2 + 0.35 * r(), col: base, tip: mix3(base, r() < 0.4 ? rgb(170, 148, 96) : base, 0.6), shape: o.shape || 'lance', vein: 'parallel', fold: 0.55, seg: 4, rnd: r() });
  }
  return card;
}

/** Banana leaf: a paddle torn into strips by the wind. */
function banana() {
  const r = makeRng(404), w = 0.74, h = 2.4, card = new Card(w, h, rgb(110, 136, 54));
  const A = rgb(104, 136, 52), B = rgb(140, 164, 70), D = rgb(150, 126, 74);
  card.stem([[w / 2, 0], [w / 2, h * 0.5], [w / 2, h * 0.985]], 0.05, 0.012, rgb(172, 178, 112), 0.8);
  for (const s of [-1, 1]) {
    let t = 0.115;
    while (t < 0.985) {
      const dt = r.range(0.018, 0.075), t1 = Math.min(0.99, t + dt), tilt = r.range(0.02, 0.09), sag = r.range(-0.5, 0.5), dark = r.range(0.72, 1.12), gap = r() < 0.75 ? r.range(0.001, 0.007) : 0;
      const wd = (q) => (w / 2 - 0.012) * Math.pow(Math.sin(Math.PI * clamp(0.06 + q * 0.90, 0, 1)), 0.42) * (q > 0.9 ? 1 - (q - 0.9) * 3 : 1);
      const y0 = t * h, y1 = t1 * h - gap * h * 0.5, w0 = wd(t), w1 = wd(t1), up = tilt * h, trim = r() < 0.2 ? r.range(0.7, 0.95) : 1, x = (d) => w / 2 + s * d;
      const n = [s * sag * 0.7, (r() - 0.5) * 0.8, 1], c0 = mul(A, dark), c1 = mul(B, dark), ce = r() < 0.55 ? mix3(c1, D, r.range(0.4, 1)) : c1;
      const steps = 3;
      for (let k = 0; k < steps; k++) {
        const a = k / steps, b = (k + 1) / steps, pick = (q) => (q < 0.7 ? mix3(c0, c1, q / 0.7) : mix3(c1, ce, (q - 0.7) / 0.3));
        card.quad([[x(w0 * a * trim), y0 + up * a], [x(w0 * b * trim), y0 + up * b], [x(w1 * b * trim), y1 + up * b], [x(w1 * a * trim), y1 + up * a]], n, [pick(a), pick(b), pick(b), pick(a)], [[a, t], [b, t], [b, t1], [a, t1]], 'palm', r(), 0.4 + 0.1 * r());
      }
      t = t1;
    }
  }
  return card;
}

/** Overlapping broad leaves: creepers and hedge plants. */
function creeper(seed, o) {
  const r = makeRng(seed), W = 1.2, card = new Card(W, W, mul(o.tones[0], 0.7));
  for (let i = 0; i < 12; i++) card.stem(wander(r, W * r(), W * r() * 0.8, r() * TAU, r.range(0.4, 0.9), r.range(-1.4, 1.4), 9), 0.007, 0.004, rgb(120, 112, 70), 0.3 + 0.3 * r());
  for (let i = 0; i < o.n; i++) {
    const z = i / o.n, rad = Math.sqrt(r()) * 0.47 * W, th = r() * TAU, x = W / 2 + Math.cos(th) * rad, y = W / 2 + Math.sin(th) * rad, size = r.range(o.size[0], o.size[1]);
    const a = r.range(-2.4, 2.4) + (r() < 0.5 ? Math.PI : 0), col = mul(r() < 0.05 ? rgb(172, 150, 72) : r.pick(o.tones), (0.38 + 0.72 * z) * (0.82 + 0.36 * r()));
    const roll = r.range(-0.8, 0.8), pitch = r.range(-0.6, 0.6);
    card.leaf({ x, y, a, len: size, wid: size * o.ratio, bend: r.range(-0.3, 0.3), roll, pitch, z, col, shape: o.shape, vein: 'feather', fold: 0.3, seg: 7, rnd: r() });
    if (o.lobes) for (const s of [-1, 1]) card.leaf({ x, y, a: a + s * 0.85, len: size * 0.72, wid: size * o.ratio * 0.62, bend: 0, roll, pitch, z: z - 0.004, col, shape: 'oval', vein: 'feather', fold: 0.3, seg: 5, rnd: r() });
  }
  return card;
}

// ------------------------------------------------------------------ crop and grass cards (2 m wide rows)

function maizeLeaf() {
  const r = makeRng(5), w = 0.12, h = 0.9, card = new Card(w, h, rgb(98, 132, 52));
  card.leaf({ x: w / 2, y: 0, a: 0, len: h * 0.99, wid: w * 0.96, col: rgb(92, 128, 50), tip: rgb(128, 152, 66), shape: 'strap', fold: 0.55, seg: 24, rnd: r() });
  return card;
}
function maizeRow() {
  const r = makeRng(6), W = 2, H = 1, card = new Card(W, H, rgb(80, 112, 44)), N = 11;
  for (let i = 0; i < N * 2; i++) {
    const x = ((i % N) + 0.5 + (r() - 0.5) * 0.5) * (W / N), ht = r.range(0.44, 0.62), front = i >= N ? 1 : 0.62, lean = (r() - 0.5) * 0.12;
    const pts = wander(r, x, -0.02, lean, ht, (r() - 0.5) * 0.2, 5);
    card.stem(pts, 0.024, 0.01, mul(rgb(120, 144, 70), front), 0.3 + front * 0.2);
    for (let k = 0; k < 9; k++) {
      const [px, py, d] = along(pts, 0.12 + 0.88 * (k / 8)), s = k % 2 ? 1 : -1, col = mul(mix3(rgb(74, 110, 40), rgb(134, 162, 70), r()), front * (0.62 + 0.5 * (k / 8)));
      card.leaf({ x: px, y: py, a: d + s * r.range(0.25, 0.6), len: r.range(0.32, 0.52), wid: r.range(0.03, 0.045), bend: s * r.range(0.8, 2.0), roll: r.range(-0.7, 0.7), pitch: r.range(-0.4, 0.4), z: 0.25 + 0.5 * front * r() + 0.2 * front, col, tip: mul(col, 1.2), shape: 'strap', fold: 0.5, seg: 9, rnd: r() });
    }
  }
  return card;
}
function mustardFlowers(card, r, x, y, n, rad, z, small = 1) {
  const Y = [rgb(228, 212, 36), rgb(216, 196, 30), rgb(240, 228, 78), rgb(198, 184, 34)];
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * rad, fx = x + Math.cos(a) * d, fy = y + Math.sin(a) * d * 0.8, col = mul(r.pick(Y), 0.75 + 0.4 * r()), s = r.range(0.011, 0.016) * small, a0 = r() * TAU;
    for (let k = 0; k < 4; k++) card.leaf({ x: fx, y: fy, a: a0 + (k * TAU) / 4, len: s, wid: s * 1.15, z: clamp(z + r() * 0.1, 0, 0.99), col, shape: 'round', vein: 'petal', fold: 0.1, seg: 3, rnd: r() });
  }
}
function mustard() {
  const r = makeRng(8), W = 2, H = 1, card = new Card(W, H, rgb(150, 146, 34)), N = 17;
  for (let i = 0; i < N * 2; i++) {
    const front = i >= N ? 1 : 0.7, x = ((i % N) + 0.5 + (r() - 0.5) * 0.7) * (W / N), ht = r.range(0.62, 0.88), st = wander(r, x, -0.02, (r() - 0.5) * 0.14, ht, (r() - 0.5) * 0.25, 7), z = 0.2 + 0.6 * front * r() + 0.1 * front;
    card.stem(st, 0.012, 0.004, mul(rgb(128, 146, 74), front), z);
    for (let k = 0; k < 5; k++) { const [px, py, d] = along(st, 0.05 + 0.1 * k), s = k % 2 ? 1 : -1; card.leaf({ x: px, y: py, a: d + s * r.range(0.5, 1.2), len: r.range(0.10, 0.2) * (1 - k * 0.09), wid: r.range(0.04, 0.07), bend: s * r.range(0.3, 1.1), roll: r.range(-0.7, 0.7), z, col: mul(mix3(rgb(70, 98, 48), rgb(118, 140, 66), r()), front * 0.9), shape: 'oval', vein: 'feather', seg: 6, rnd: r() }); }
    for (let k = 0; k < 7; k++) {
      const [px, py, d] = along(st, 0.48 + 0.08 * k), s = k % 2 ? 1 : -1, br = k === 6 ? null : wander(r, px, py, d + s * r.range(0.35, 0.7), r.range(0.09, 0.2), -s * 0.4, 4);
      if (br) card.stem(br, 0.006, 0.003, mul(rgb(140, 156, 72), front), z);
      const e = br ? br[br.length - 1] : [px, py];
      // seed pods below the flower head
      if (br) for (let q = 0; q < 4; q++) { const [ax, ay, ad] = along(br, 0.2 + q * 0.2); card.leaf({ x: ax, y: ay, a: ad + (q % 2 ? 0.8 : -0.8), len: 0.035, wid: 0.005, z, col: mul(rgb(150, 164, 82), front), seg: 2, rnd: 0.2 }); }
      mustardFlowers(card, r, e[0], Math.min(e[1], H - 0.04), 17, 0.036, z, front);
    }
  }
  return card;
}
function mustardTop() { // the yellow canopy from above
  const r = makeRng(9), W = 1, card = new Card(W, W, rgb(168, 156, 28));
  for (let i = 0; i < 70; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.46, x = 0.5 + Math.cos(a) * d, y = 0.5 + Math.sin(a) * d; card.leaf({ x, y, a: r() * TAU, len: r.range(0.08, 0.15), wid: 0.045, bend: r.range(-0.8, 0.8), roll: r.range(-0.7, 0.7), z: 0.1 + 0.2 * r(), col: mul(rgb(96, 118, 50), 0.6 + 0.6 * r()), shape: 'oval', vein: 'feather', seg: 5, rnd: r() }); }
  for (let i = 0; i < 62; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.44; mustardFlowers(card, r, 0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d, 15, 0.034, 0.5 + 0.4 * r()); }
  return card;
}
/** Tufts of narrow blades in a row: paddy, wheat, grass, stubble, reeds. */
function bladeRow(seed, o) {
  const r = makeRng(seed), W = 2, H = o.h, card = new Card(W, H, mul(o.tones[0], 0.85));
  for (let i = 0; i < o.tufts; i++) {
    const cx = ((i + 0.5 + (r() - 0.5) * o.jit) / o.tufts) * W, big = r.range(0.7, 1.05);
    for (let k = 0; k < o.blades; k++) {
      const a = (r() - 0.5) * o.spread, dry = r() < o.dry, base = dry ? r.pick(o.dead) : r.pick(o.tones), z = r(), col = mul(base, (0.55 + 0.55 * z) * (0.8 + 0.4 * r()) * (o.lift || 1));
      const len = H * 0.96 * big * r.range(o.min, 1);
      card.leaf({ x: clamp(cx + (r() - 0.5) * o.foot, 0.02, W - 0.02), y: -0.01, a, len: Math.min(len, (H * 0.97) / Math.max(0.35, Math.cos(a * 0.6))), wid: o.wid * r.range(0.7, 1.3), bend: a * r.range(0.2, o.bend) + (r() - 0.5) * 0.3, roll: r.range(-0.9, 0.9), pitch: r.range(-0.3, 0.3), z, col: mul(col, 0.62), tip: mul(dry ? col : mix3(col, r.pick(o.dead), o.tipDry * r()), 1.12), shape: o.shape || 'grass', fold: 0.4, seg: 6, rnd: r() });
    }
    if (o.plume && r() < o.plume) { // feathery flower head on a tall stalk
      const st = wander(r, cx, 0, (r() - 0.5) * 0.2, H * r.range(0.7, 0.8), (r() - 0.5) * 0.35, 6), e = st[st.length - 1];
      card.stem(st, 0.012, 0.006, rgb(168, 152, 98), 0.9);
      for (let k = 0; k < 40; k++) card.leaf({ x: e[0] + (r() - 0.5) * 0.012, y: e[1] + k * 0.0036 * H, a: st.end + (r() - 0.5) * 0.9, len: r.range(0.04, 0.09) * H * 0.5, wid: 0.006, z: 0.92 + 0.05 * r(), col: mul(rgb(206, 194, 164), 0.8 + 0.3 * r()), seg: 2, rnd: 0.1 });
    }
  }
  return card;
}
function potato() {
  const r = makeRng(12), W = 2, H = 0.5, card = new Card(W, H, rgb(76, 98, 46)), tones = [rgb(82, 108, 50), rgb(104, 128, 60), rgb(66, 90, 42), rgb(122, 138, 72)];
  for (let i = 0; i < 4; i++) for (let k = 0; k < 34; k++) {
    const cx = (i + 0.5) * (W / 4), a = r.range(-1.3, 1.3), z = r(), st = wander(r, cx + (r() - 0.5) * 0.06, 0, a, r.range(0.12, 0.36) * (1 - 0.42 * Math.abs(a) / 1.3), a * 0.2, 5);
    card.stem(st, 0.007, 0.004, rgb(112, 130, 66), z);
    for (let q = 0; q < 7; q++) { const [x, y, d] = along(st, 0.35 + 0.65 * (q / 6)); card.leaf({ x, y, a: d + (q === 6 ? 0 : (q % 2 ? 1 : -1) * r.range(0.6, 1.1)), len: r.range(0.05, 0.085), wid: 0.042, roll: r.range(-0.8, 0.8), pitch: r.range(-0.5, 0.5), z: clamp(z + 0.02, 0, 0.99), col: mul(r.pick(tones), (0.5 + 0.6 * z) * (0.8 + 0.4 * r())), shape: 'oval', vein: 'feather', seg: 4, rnd: r() }); }
  }
  return card;
}
/** Four separate roadside weeds side by side, each within its own quarter of the card. */
function weed() {
  const r = makeRng(14), W = 2, H = 0.66, card = new Card(W, H, rgb(80, 98, 46)), tones = [rgb(88, 112, 50), rgb(112, 128, 62), rgb(68, 90, 42), rgb(134, 132, 74)];
  for (let i = 0; i < 4; i++) {
    const cx = (i + 0.5) * (W / 4), broad = i !== 1, stems = [9, 13, 7, 11][i], tall = [0.40, 0.56, 0.30, 0.48][i];
    const leafy = (st, n, z, s0) => { for (let q = 0; q < n; q++) { const [px, py, d] = along(st, 0.12 + 0.88 * (q / (n - 1))), s = q % 2 ? 1 : -1; if (Math.abs(px - cx) > 0.2) continue; card.leaf({ x: px, y: py, a: d + s * r.range(0.45, 1.15), len: r.range(0.045, 0.085) * s0, wid: broad ? r.range(0.028, 0.045) * s0 : 0.014, bend: s * r.range(0, 0.7), roll: r.range(-0.9, 0.9), pitch: r.range(-0.6, 0.6), z: clamp(z + (r() - 0.5) * 0.08, 0, 0.99), col: mul(r() < 0.07 ? rgb(162, 136, 74) : r.pick(tones), (0.45 + 0.6 * z) * (0.8 + 0.4 * r())), shape: broad ? 'drop' : 'lance', vein: 'feather', seg: 4, rnd: r() }); } };
    for (let k = 0; k < stems; k++) {
      const z = r(), a = ((k + 0.5) / stems - 0.5) * 1.5, st = wander(r, cx + a * 0.03, -0.01, a, tall * r.range(0.7, 1.05), -a * 0.35, 6);
      card.stem(st, 0.007, 0.003, mul(rgb(124, 112, 70), 0.6 + 0.4 * z), z);
      leafy(st, 9, z, 1.05);
      for (let q = 0; q < 2; q++) { const [x, y, d] = along(st, r.range(0.25, 0.7)), tw = wander(r, x, y, d + (q ? 0.7 : -0.7), r.range(0.08, 0.15), q ? -0.4 : 0.4, 4); card.stem(tw, 0.004, 0.002, mul(rgb(124, 112, 70), 0.6 + 0.4 * z), z); leafy(tw, 6, z, 0.85); }
    }
  }
  return card;
}
function hyacinth() {
  const r = makeRng(15), W = 2, H = 0.62, card = new Card(W, H, rgb(72, 106, 42)), tones = [rgb(78, 118, 44), rgb(102, 142, 54), rgb(62, 98, 38), rgb(130, 158, 72)];
  for (let i = 0; i < 74; i++) {
    const x = r.range(0.05, W - 0.05), z = r(), h = r.range(0.12, 0.36), a = (r() - 0.5) * 0.9, st = wander(r, x, -0.01, a, h, a * 0.3, 4), e = st[st.length - 1], s = r.range(0.085, 0.135), col = mul(r() < 0.05 ? rgb(150, 122, 60) : r.pick(tones), (0.5 + 0.6 * z) * (0.82 + 0.36 * r()));
    card.stem(st, 0.017, 0.010, mul(rgb(132, 156, 84), 0.6 + 0.4 * z), z);
    card.leaf({ x: e[0], y: e[1], a: a * 1.4, len: s, wid: s * 1.12, roll: r.range(-0.9, 0.9), pitch: r.range(-0.3, 0.7), z: clamp(z + 0.01, 0, 0.99), col, shape: 'round', vein: 'pad', fold: 0.45, seg: 7, rnd: r() });
  }
  for (let i = 0; i < 5; i++) { // lilac flower spikes
    const x = (i + 0.5) * (W / 5) + (r() - 0.5) * 0.12, st = wander(r, x, 0, (r() - 0.5) * 0.2, r.range(0.34, 0.44), 0, 4), e = st[st.length - 1];
    card.stem(st, 0.011, 0.007, rgb(128, 150, 84), 0.96);
    for (let k = 0; k < 9; k++) for (let q = 0; q < 6; q++) { const fx = e[0] + (r() - 0.5) * 0.05, fy = e[1] + (k - 3) * 0.014, col = mul(mix3(rgb(166, 140, 206), rgb(206, 190, 232), r()), 0.9 + 0.2 * r()); card.leaf({ x: fx, y: fy, a: (q * TAU) / 6 + r(), len: 0.026, wid: 0.016, z: 0.965 + 0.03 * r(), col, shape: 'oval', vein: 'petal', seg: 3, fold: 0.2, rnd: 0.1 }); }
  }
  return card;
}
function hyacinthTop() {
  const r = makeRng(16), W = 1.3, card = new Card(W, W, rgb(66, 96, 40)), tones = [rgb(80, 118, 46), rgb(104, 142, 56), rgb(62, 96, 38), rgb(132, 158, 74)];
  for (let i = 0; i < 210; i++) {
    const z = i / 210, a = r() * TAU, d = Math.sqrt(r()) * 0.44 * W, x = W / 2 + Math.cos(a) * d, y = W / 2 + Math.sin(a) * d, s = r.range(0.08, 0.13);
    card.leaf({ x, y, a: a + r.range(-0.9, 0.9), len: s, wid: s * 1.1, roll: r.range(-0.7, 0.7), pitch: r.range(-0.7, 0.7), z, col: mul(r() < 0.04 ? rgb(160, 130, 66) : r.pick(tones), (0.34 + 0.76 * z) * (0.82 + 0.36 * r())), shape: 'round', vein: 'pad', fold: 0.4, seg: 7, rnd: r() });
  }
  return card;
}

/** Fallen leaves on trodden earth, seen from above: thick in the middle, thinning out to nothing. */
function litter() {
  const r = makeRng(18), W = 1.3, card = new Card(W, W, rgb(116, 98, 66)), tones = [rgb(138, 116, 76), rgb(166, 142, 96), rgb(108, 88, 58), rgb(186, 164, 116), rgb(92, 80, 52), rgb(118, 122, 64)];
  for (let i = 0; i < 620; i++) {
    const z = i / 620, a = r() * TAU, d = Math.pow(r(), 0.62) * 0.485 * W, thin = r() < 0.55, len = thin ? r.range(0.07, 0.15) : r.range(0.05, 0.095);
    card.leaf({ x: W / 2 + Math.cos(a) * d, y: W / 2 + Math.sin(a) * d, a: r() * TAU, len, wid: thin ? 0.016 : len * 0.42, bend: r.range(-0.9, 0.9), roll: r.range(-0.8, 0.8), pitch: r.range(-0.5, 0.5), z, col: mul(r.pick(tones), (0.42 + 0.6 * z) * (0.8 + 0.4 * r())), shape: thin ? 'lance' : 'oval', vein: 'feather', fold: 0.5, seg: 4, rnd: r() });
  }
  return card;
}

// ------------------------------------------------------------------ bark, drawn with the noise library (tiles both ways)

const BARKS = {
  bark: `void surf(vec2 uv, inout Surf s){ float r=tridge(uv+vec2(tnoise(uv,5.,uSeed)*.05,0.),6.,5,uSeed), v=tfbm(uv,vec2(16.,3.),5,uSeed+3.), l=ss(.52,.72,tfbm(uv,4.,5,uSeed+9.)); vec3 a=mix(srgb(70.,60.,48.),srgb(136.,122.,102.),v*.6+r*.35); a=mix(a,srgb(150.,152.,130.),l*.5); s.albedo=a*(.45+.7*v); s.height=v*.75+r*.3; s.ao=.55+.45*v; }`,
  // Smooth grey trunk blotched with pale lichen, as on the roadside trees in the footage.
  pale: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,5.,6,uSeed), l=ss(.47,.56,tfbm(uv,vec2(5.,3.),6,uSeed+4.)), l2=ss(.58,.64,tfbm(uv,vec2(9.,7.),5,uSeed+14.)), st=tfbm(uv,vec2(34.,2.),4,uSeed+7.), ring=ss(.80,.95,tnoise(uv,vec2(5.,46.),uSeed+2.)); vec3 a=mix(srgb(124.,112.,96.),srgb(168.,158.,140.),n*.7+st*.4); a=mix(a,srgb(208.,206.,194.),l*.72); a=mix(a,srgb(112.,122.,92.),l2*.5); a*=1.-ring*.22; a*=.82+.3*st; s.albedo=a; s.height=.5*st+.3*n+l*.08-ring*.15; s.ao=.75+.25*st; }`,
  // Palm trunk: close rings of old leaf scars.
  palm: `void surf(vec2 uv, inout Surf s){ float w=tnoise(uv,vec2(4.,3.),uSeed)*.35; float y=uv.y*11.+w; float f=fract(y); float ring=ss(.0,.10,f)*ss(1.,.72,f); float st=tfbm(uv,vec2(30.,4.),4,uSeed+3.), n=tfbm(uv,5.,5,uSeed+6.); vec3 a=mix(srgb(116.,104.,88.),srgb(176.,166.,148.),st*.6+n*.5); a*=.55+.5*ring; a=mix(a,srgb(196.,194.,180.),ss(.56,.68,n)*.4); float cr=ss(.9,1.,tridge(uv,vec2(7.).x,3,uSeed+8.)); a*=1.-cr*.35; s.albedo=a; s.height=.5*ring+.3*st-cr*.2; s.ao=.6+.4*ring; }`,
  // Bamboo culm: green going to yellow, white bloom under each joint.
  culm: `void surf(vec2 uv, inout Surf s){ float y=uv.y*4.+.02*tnoise(uv,vec2(3.,4.),uSeed+5.); float f=fract(y); float node=ss(.045,.0,min(f,1.-f)), bloom=ss(.16,.0,1.-f)*step(.5,f); float g=tfbm(uv,vec2(26.,3.),4,uSeed), b=tnoise(uv,vec2(2.,4.),uSeed+2.); vec3 a=mix(srgb(84.,100.,52.),srgb(148.,146.,88.),g*.5+b*.6); a=mix(a,srgb(176.,174.,146.),bloom*.5); a=mix(a,srgb(108.,94.,62.),node*.8); a*=.78+.35*g; s.albedo=a; s.height=.4+node*.5+.05*g; s.ao=1.-.35*ss(.09,.04,min(f,1.-f))*(1.-node); }`,
  // Banana stem and palm crownshaft: overlapping sheaths, green with dry brown.
  stem: `void surf(vec2 uv, inout Surf s){ float st=tfbm(uv,vec2(22.,2.),5,uSeed), n=tfbm(uv,vec2(5.,2.),5,uSeed+3.); float d=ss(.5,.68,n+.15*st); vec3 a=mix(srgb(118.,138.,70.),srgb(164.,172.,104.),st); a=mix(a,mix(srgb(104.,76.,52.),srgb(166.,136.,92.),st),d*.85); s.albedo=a*(.75+.4*st); s.height=st*.8+d*.1; s.ao=.7+.3*st; }`,
  // Date palm: diamond pattern of cut leaf bases.
  scar: `void surf(vec2 uv, inout Surf s){ vec2 p=uv*vec2(8.,12.); p.x+=mod(floor(p.y),2.)*.5; vec2 f=fract(p)-.5; vec2 id=vec2(mod(floor(p.x),8.),floor(p.y)); float d=1.-smoothstep(.18,.62,abs(f.x)*1.0+abs(f.y+.12)*.8); float r=rnd(id,uSeed), n=tfbm(uv,20.,4,uSeed+2.); vec3 a=mix(srgb(74.,60.,46.),srgb(146.,122.,92.),d*(.6+.5*r)*(.6+.7*n)); s.albedo=a; s.height=d*(.7+.3*r)+.12*n; s.ao=.35+.65*d; }`,
};

const CARD_VS = /* glsl */`in vec3 position; in vec3 normal; in vec3 color; in vec4 luv; out vec3 vN, vC; out vec4 vL; out vec2 vP;
  void main(){ vN=normal; vC=color; vL=luv; vP=position.xy; gl_Position=vec4(position.xy, .98-position.z*.9, 1.); }`;
const CARD_FS = /* glsl */`precision highp float; precision highp int; in vec3 vN, vC; in vec4 vL; in vec2 vP; out vec4 o; uniform int uPass; uniform float uSeed;
  ${NOISE_GLSL}
  void main(){
    int k=int(vL.z+.5);
    if(k==8){ o=uPass==0?vec4(vC,0.):vec4(.5,.5,.8,1.); return; }
    float s=abs(vL.x), t=vL.y, r=vL.w; vec3 c=vC, n=normalize(vN); float trans=1.;
    float speck=tnoise(vP*.5+.5,vec2(60.),2.);
    if(k==0){ // long parallel veins
      float mid=ss(.16,.05,s), p=sin(vL.x*21.)*.5+.5; c*=.88+.18*p; c=mix(c,c*1.45+vec3(.012,.018,.0),mid*.6); trans=1.-mid*.5;
    } else if(k==1){ // midrib with side veins
      float mid=ss(.11,.03,s), v=abs(fract(t*8.-s*1.5)-.5)*2., vv=ss(.78,1.,v); c*=.9+.2*(1.-vv)*ss(0.,.5,s); c=mix(c,c*1.5+.012,max(mid*.75,vv*.28)); n.xy+=vec2(0.,(v-.5)*.22); trans=1.-mid*.6;
    } else if(k==2){ // glossy water-hyacinth pad
      float v=sin(vL.x*16.+t*3.)*.5+.5; c*=.92+.12*v; c=mix(c,c*1.35+.01,ss(.8,1.,max(s,abs(t*2.-1.)))*.5);
    } else if(k==3){ // banana: fine ribs running out from the stalk
      float v=sin(t*620.)*.5+.5; c*=.9+.16*v; trans=1.;
    } else if(k==4){ c*=.85+.3*(1.-t); trans=.7; }
    else { c*=.7+.45*(1.-s); trans=.05; }
    if(k<3){ // dry tips and nibbled brown edges on some
      float dry=ss(.80+.18*r,1.02,t+speck*.10)*step(.45,r); c=mix(c,vec3(.27,.17,.07),dry*.8);
      float sp=step(.93,r)*ss(.6,.75,speck); c=mix(c,vec3(.22,.15,.06),sp*.7);
    }
    c*=.86+.28*speck;
    if(uPass==0) o=vec4(c,1.); else { n=normalize(n); o=vec4(n.xy*.5+.5, 1., trans); }
  }`;
const FS_VS = 'in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const BARK_FS = (body) => `precision highp float; precision highp int; in vec2 vUv; out vec4 o; uniform int uPass; uniform float uSeed,uTexel,uTall;\n${NOISE_GLSL}\n${body}
  Surf S(vec2 uv){ Surf s; s.albedo=vec3(.5); s.height=.5; s.rough=.9; s.metal=0.; s.ao=1.; s.alpha=1.; surf(uv,s); return s; }
  void main(){ if(uPass==0){ o=vec4(S(vUv).albedo,1.); return; } float e=uTexel; float hx=S(vUv+vec2(e,0.)).height-S(vUv-vec2(e,0.)).height, hy=S(vUv+vec2(0.,e)).height-S(vUv-vec2(0.,e)).height; vec3 n=normalize(vec3(-hx*3.,-hy*3.,e*64.)); o=vec4(n.xy*.5+.5,S(vUv).ao,0.); }`;

export function makeArray(n, depth, srgb, wrap, aniso) {
  const rt = new THREE.WebGLArrayRenderTarget(n, n, depth, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace });
  const w = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  Object.assign(rt.texture, { generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: w, wrapT: w, anisotropy: aniso });
  return rt;
}

/** Renders `scene` items into one layer of an array through a multisampled scratch target. */
export class LayerBaker {
  constructor(ctx, n, srgb) {
    this.r = ctx.renderer; this.n = n;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scratch = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true, samples: 4, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.copy = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FS_VS, fragmentShader: 'precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tA; void main(){ o=texture(tA,vUv); }', uniforms: { tA: { value: this.scratch.texture } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.quad = new THREE.Mesh(g, this.copy); this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
  }
  /** Draws a mesh (or list) into the scratch target, then copies it to `layer`. */
  shoot(scene, camera, target, layer, last) {
    const r = this.r, prev = r.getRenderTarget(), auto = r.autoClear;
    r.autoClear = true;
    r.setRenderTarget(this.scratch); r.render(scene, camera);
    this.full(this.copy, target, layer, last);
    r.setRenderTarget(prev); r.autoClear = auto;
  }
  full(material, target, layer, last) {
    const r = this.r, prev = r.getRenderTarget(), auto = r.autoClear;
    r.autoClear = false;
    if (last) target.texture.generateMipmaps = true;
    this.quad.material = material;
    r.setRenderTarget(target, layer); r.render(this.scene, this.cam);
    r.setRenderTarget(prev); r.autoClear = auto;
  }
  dispose() { this.scratch.dispose(); this.copy.dispose(); this.quad.geometry.dispose(); }
}

/** Bakes both arrays. Returns { trees: { map, normal, size }, crops: { … } }. */
export function bakeCards(ctx) {
  const { q } = ctx, n = Math.round(768 * q.texScale), out = {};
  const g1 = [rgb(76, 98, 44), rgb(98, 120, 54), rgb(62, 84, 40), rgb(120, 136, 68)], g2 = [rgb(92, 112, 52), rgb(118, 134, 66), rgb(74, 96, 44), rgb(138, 146, 82)];
  const green = [rgb(118, 142, 62), rgb(142, 160, 76), rgb(100, 124, 54), rgb(162, 166, 92)], straw = [rgb(186, 164, 108), rgb(206, 186, 132), rgb(160, 136, 88)];
  const sets = {
    trees: [
      () => bamboo(11, false), () => bamboo(23, true), mango,
      () => pinnate(41, { w: 1.4, tones: g1, pairs: 6, leaf: 0.115, wide: 0.04, twigs: 6, per: 6, len: 0.36, spread: 1.9, seg: 5 }),
      () => pinnate(43, { w: 1.5, tones: g2, pairs: 10, leaf: 0.05, wide: 0.02, twigs: 8, per: 9, len: 0.30, spread: 2.0, seg: 3 }),
      eucalyptus,
      () => frond(51, { w: 1.36, h: 4, n: 54, start: 0.13, len: 0.80, wide: 0.031, a0: 1.05, a1: 0.42, rib: 0.05, ribCol: rgb(172, 164, 92), tones: [rgb(92, 114, 46), rgb(116, 134, 56), rgb(74, 98, 40), rgb(140, 146, 66)], dry: 0.05, gap: 0.05 }),
      () => frond(53, { w: 1.0, h: 2, n: 23, start: 0.16, len: 0.56, wide: 0.043, a0: 0.95, a1: 0.35, rib: 0.03, ribCol: rgb(162, 166, 88), tones: [rgb(84, 112, 44), rgb(108, 134, 54), rgb(70, 96, 38)], dry: 0.03, gap: 0.03 }),
      () => frond(57, { w: 0.8, h: 2.6, n: 58, start: 0.14, len: 0.46, wide: 0.021, a0: 0.85, a1: 0.35, rib: 0.04, ribCol: rgb(158, 150, 96), tones: [rgb(100, 114, 72), rgb(120, 130, 86), rgb(80, 98, 60)], dry: 0.05, gap: 0.04 }),
      banana,
      () => creeper(61, { n: 150, size: [0.085, 0.15], ratio: 0.92, shape: 'heart', lobes: true, tones: [rgb(92, 116, 52), rgb(124, 142, 70), rgb(72, 96, 44), rgb(146, 156, 88)] }),
      () => creeper(67, { n: 330, size: [0.055, 0.10], ratio: 0.5, shape: 'oval', lobes: false, tones: [rgb(80, 102, 46), rgb(106, 124, 58), rgb(62, 84, 38), rgb(130, 136, 72)] }),
      'bark', 'pale', 'palm', 'culm', 'stem', 'scar',
    ],
    crops: [
      maizeLeaf, maizeRow, mustard, mustardTop,
      () => bladeRow(71, { h: 0.34, tufts: 9, blades: 15, jit: 0.25, spread: 0.9, foot: 0.05, wid: 0.009, bend: 1.2, min: 0.55, dry: 0.04, tipDry: 0.3, tones: [rgb(116, 152, 58), rgb(140, 172, 74), rgb(96, 134, 50)], dead: straw }),
      () => bladeRow(73, { h: 0.62, tufts: 30, blades: 14, jit: 0.9, spread: 0.55, foot: 0.09, wid: 0.012, bend: 2.0, min: 0.55, dry: 0.04, tipDry: 0.35, tones: [rgb(104, 134, 56), rgb(126, 152, 70), rgb(88, 118, 50)], dead: straw }),
      potato,
      () => bladeRow(79, { h: 0.24, tufts: 13, blades: 16, jit: 0.3, spread: 0.7, foot: 0.07, wid: 0.008, bend: 0.4, min: 0.4, dry: 0.95, tipDry: 0, shape: 'strap', tones: [rgb(150, 148, 82)], dead: straw }),
      () => bladeRow(83, { lift: 1.4, h: 0.55, tufts: 5, blades: 96, jit: 0.3, spread: 1.15, foot: 0.24, wid: 0.0068, bend: 1.9, min: 0.22, dry: 0.16, tipDry: 0.7, tones: green, dead: straw }),
      () => bladeRow(89, { lift: 1.3, h: 0.6, tufts: 5, blades: 88, jit: 0.3, spread: 1.1, foot: 0.22, wid: 0.0064, bend: 2.0, min: 0.25, dry: 0.72, tipDry: 0.9, tones: green, dead: straw }),
      weed,
      () => bladeRow(97, { h: 2.2, tufts: 7, blades: 30, jit: 0.5, spread: 0.8, foot: 0.18, wid: 0.028, bend: 1.7, min: 0.5, dry: 0.28, tipDry: 0.8, plume: 0.75, tones: [rgb(112, 130, 66), rgb(134, 146, 80), rgb(94, 112, 56)], dead: straw }),
      hyacinth, hyacinthTop, litter,
    ],
  };
  const cardMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: CARD_VS, fragmentShader: CARD_FS, uniforms: { uPass: { value: 0 }, uSeed: { value: 1 } }, side: THREE.DoubleSide, blending: THREE.NoBlending });
  const bark = (name, seed) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FS_VS, fragmentShader: BARK_FS(BARKS[name]), depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { uPass: { value: 0 }, uSeed: { value: seed }, uTexel: { value: 1 / n }, uTall: { value: 1 } } });
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(new THREE.BufferGeometry(), cardMat), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  mesh.frustumCulled = false; scene.add(mesh);
  const nN = Math.round(n / 2), bC = new LayerBaker(ctx, n, true), bN = new LayerBaker(ctx, nN, false);
  for (const key in sets) {
    const list = sets[key], col = makeArray(n, list.length, true, key === 'trees', q.aniso), nor = makeArray(nN, list.length, false, key === 'trees', Math.min(4, q.aniso));
    list.forEach((item, i) => {
      const last = i === list.length - 1;
      if (typeof item === 'string') {
        const m = bark(item, 3 + i);
        bC.full(m, col, i, last); m.uniforms.uPass.value = 1; bN.full(m, nor, i, last);
        m.dispose();
      } else {
        mesh.geometry.dispose(); mesh.geometry = item().geometry();
        cardMat.uniforms.uPass.value = 0; bC.shoot(scene, cam, col, i, last);
        cardMat.uniforms.uPass.value = 1; bN.shoot(scene, cam, nor, i, last);
      }
    });
    ctx.baker.bytes += (n * n + nN * nN) * list.length * 5.33;
    out[key] = { map: col.texture, normal: nor.texture, size: n };
  }
  mesh.geometry.dispose(); cardMat.dispose(); bC.dispose(); bN.dispose();
  return out;
}
