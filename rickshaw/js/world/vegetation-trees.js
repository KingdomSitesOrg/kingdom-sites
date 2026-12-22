// Tree and shrub meshes. Each species is grown from a handful of rules: trunk,
// limbs, then leaf cards hung on the crown the way the plant carries them.
// Every plant exists twice, a full mesh for up close and a lean one for the
// middle distance; the far impostors are photographed from the full mesh.
//
// Vertex data: position, normal (leaves point away from the crown centre so the
// whole crown shades as one soft volume), uv, and four bytes: texture layer,
// sway in the wind (255 = 1 m), shade (255 = open air), leaf flag.

import * as THREE from 'three';
import { makeRng, lerp, clamp, smooth, TAU } from '../core/util.js';
import { T } from './vegetation-cards.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), DOWN = V(0, -1, 0);
const b8 = (v) => Math.round(clamp(v, 0, 1) * 255);

export class PlantGeo {
  constructor() { this.p = []; this.n = []; this.u = []; this.a = []; this.i = []; this.count = 0; this.seed = 7; }
  v(p, n, u, v, layer, flex, ao, leaf) {
    this.p.push(p.x, p.y, p.z);
    const l = Math.hypot(n.x, n.y, n.z) || 1;
    this.n.push(Math.round((n.x / l) * 127), Math.round((n.y / l) * 127), Math.round((n.z / l) * 127), 0);
    this.u.push(u, v); this.a.push(layer, b8(flex), b8(ao), leaf);
    return this.count++;
  }
  /** Tapered round limb through path points { p, r, f: sway, ao }. vPer = texture tiles per metre. */
  tube(path, sides, layer, uRep = 1, vPer = 1, close = false) {
    const t = V(), u = V(), w = V(), p = V(), n = V();
    let len = 0;
    const row = sides + 1, base = this.count;
    for (let k = 0; k < path.length; k++) {
      const q = path[k];
      t.subVectors(path[Math.min(path.length - 1, k + 1)].p, path[Math.max(0, k - 1)].p).normalize();
      if (k === 0) u.crossVectors(t, Math.abs(t.z) > 0.9 ? V(1, 0, 0) : V(0, 0, 1)).normalize(); else { u.addScaledVector(t, -u.dot(t)).normalize(); len += q.p.distanceTo(path[k - 1].p); }
      w.crossVectors(t, u);
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * TAU, c = Math.cos(a), d = Math.sin(a);
        n.set(0, 0, 0).addScaledVector(u, c).addScaledVector(w, d); p.copy(q.p).addScaledVector(n, q.r);
        this.v(p, n, (s / sides) * uRep, len * vPer, layer, q.f ?? 0, q.ao ?? 1, 0);
      }
      if (k > 0) for (let s = 0; s < sides; s++) { const o = base + (k - 1) * row + s; this.i.push(o, o + 1, o + row, o + 1, o + row + 1, o + row); }
    }
    if (close) { const q = path[path.length - 1], c = this.v(q.p, t, 0, len * vPer, layer, q.f ?? 0, q.ao ?? 1, 0), o = base + (path.length - 1) * row; for (let s = 0; s < sides; s++) this.i.push(o + s, o + s + 1, c); }
  }
  /**
   * A leaf card. o = base point, g = growth direction, face = which way it roughly looks.
   * shade(p) -> 0..1, normal(p, out) = outward direction there, soft = how much the outward direction wins.
   */
  card(o, g, face, w, h, layer, { rows = 1, cols = 1, droop = 0, fold = 0, f0 = 0.1, f1 = 0.2, shade, normal, soft = 0.72, uv = null } = {}) {
    const side = V().crossVectors(g, face); if (side.lengthSq() < 1e-4) side.crossVectors(g, V(0.3, 0.2, 0.9)); side.normalize();
    const fn = V().crossVectors(side, g).normalize(), p = V(), n = V(), out = V(), c = V().copy(o), dir = V().copy(g), base = this.count, row = cols + 1;
    const [u0, v0, u1, v1] = uv || [0, 0, 1, 1];
    // Every spray catches the light a little differently, or a crown looks moulded.
    this.seed = (this.seed * 16807) % 2147483647; const vary = 0.72 + 0.42 * (this.seed / 2147483647);
    for (let k = 0; k <= rows; k++) {
      const t = k / rows;
      if (k > 0) { c.addScaledVector(dir, h / rows); dir.addScaledVector(DOWN, droop / rows).normalize(); }
      for (let s = 0; s <= cols; s++) {
        const q = s / cols - 0.5;
        p.copy(c).addScaledVector(side, q * w).addScaledVector(fn, cols > 1 ? (Math.abs(q) * 2 - 0.5) * -fold * w : 0);
        normal ? normal(p, out) : out.copy(fn);
        n.copy(fn).addScaledVector(side, cols > 1 ? q * fold * 3 : 0).multiplyScalar(n.dot(out) < 0 ? -1 : 1).multiplyScalar(1 - soft).addScaledVector(out, soft);
        this.v(p, n, lerp(u0, u1, s / cols), lerp(v0, v1, t), layer, lerp(f0, f1, t), (shade ? shade(p) : 1) * vary, 1);
      }
      if (k > 0) for (let s = 0; s < cols; s++) { const a = base + (k - 1) * row + s; this.i.push(a, a + 1, a + row, a + 1, a + row + 1, a + row); }
    }
  }
  /**
   * Palm frond or banana leaf: a strip folded along its stalk that bows under its weight.
   * az = compass direction, el = starting elevation, sag = radians it turns down by the tip.
   */
  frond(o, az, el, len, w, layer, { sag = 1.4, fold = 0.5, seg = 6, f0 = 0, f1 = 0.4, ao0 = 0.6, ao1 = 1, twist = 0, foldTip = fold, pw = 1.3, v0 = 0 } = {}) {
    const c = V().copy(o), h = V(Math.cos(az), 0, Math.sin(az)), s0 = V(-h.z, 0, h.x), d = V(), nn = V(), s = V(), p = V(), n = V(), base = this.count;
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, e = el - sag * Math.pow(t, pw), fo = lerp(fold, foldTip, t), tw = twist * t;
      d.copy(h).multiplyScalar(Math.cos(e)).addScaledVector(UP, Math.sin(e)); nn.copy(h).multiplyScalar(-Math.sin(e)).addScaledVector(UP, Math.cos(e));
      s.copy(s0).multiplyScalar(Math.cos(tw)).addScaledVector(nn, Math.sin(tw)); nn.crossVectors(d, s).multiplyScalar(-1); if (nn.y < 0 && Math.abs(e) < 1.4) nn.multiplyScalar(-1);
      const f = lerp(f0, f1, t * t), ao = lerp(ao0, ao1, Math.min(1, t * 1.8));
      for (let q = -1; q <= 1; q++) {
        p.copy(c).addScaledVector(s, q * w * 0.5 * Math.cos(fo)).addScaledVector(nn, -Math.abs(q) * w * 0.5 * Math.sin(fo));
        n.copy(nn).multiplyScalar(Math.cos(fo * 0.7)).addScaledVector(s, q * Math.sin(fo) * 0.8).addScaledVector(UP, 0.35);
        this.v(p, n, q * 0.5 + 0.5, lerp(v0, 1, t), layer, f, ao, 1);
      }
      if (k > 0) { const a = this.count - 6; this.i.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4); }
      c.addScaledVector(d, len / seg);
    }
  }
  /** Small rounded fruit (coconuts). */
  ball(o, r, layer, u, ao) {
    const g = new THREE.IcosahedronGeometry(r, 0), P = g.attributes.position, p = V(), n = V(), base = this.count;
    for (let k = 0; k < P.count; k++) { n.fromBufferAttribute(P, k).normalize(); p.copy(n).multiplyScalar(r).add(o); this.v(p, n, u + n.x * 0.04, 0.3 + n.y * 0.05, layer, 0.02, ao, 0); }
    for (let k = 0; k < P.count; k++) this.i.push(base + k);
    g.dispose();
  }
  get triangles() { return this.i.length / 3; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n), 4, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aux', new THREE.BufferAttribute(new Uint8Array(this.a), 4, false));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    let r = 0, h0 = 1e9, h1 = -1e9;
    for (let k = 0; k < this.p.length; k += 3) { r = Math.max(r, Math.hypot(this.p[k], this.p[k + 2])); h0 = Math.min(h0, this.p[k + 1]); h1 = Math.max(h1, this.p[k + 1]); }
    g.userData = { shared: true, radius: r, y0: Math.min(0, h0), y1: h1, triangles: this.triangles };
    return g;
  }
}

const randDir = (r, out = V()) => { const y = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - y * y); return out.set(Math.cos(a) * q, y, Math.sin(a) * q); };

/** Path from a to b with a bow and a little wobble. */
function limb(r, a, b, r0, r1, seg, { bow = 0, f0 = 0, f1 = 0.1, ao0 = 0.75, ao1 = 0.75, wob = 0.04 } = {}) {
  const L = a.distanceTo(b), path = [];
  for (let k = 0; k <= seg; k++) {
    const t = k / seg, p = V().lerpVectors(a, b, t); p.y += Math.sin(t * Math.PI) * bow * L;
    if (k > 0 && k < seg) p.add(randDir(r).multiplyScalar(L * wob));
    path.push({ p, r: lerp(r0, r1, Math.pow(t, 0.85)), f: lerp(f0, f1, t * t), ao: lerp(ao0, ao1, t) });
  }
  return path;
}

// ------------------------------------------------------------------ bamboo

/** Clump of culms fanning out and bowing over at the tips. arch > 0 throws it towards local +Z (over the road). */
function bamboo(seed, lod, o) {
  const r = makeRng(seed), g = new PlantGeo(), H0 = o.H, n = lod ? 9 : o.n, mid = V(0, H0 * 0.55, o.arch * 1.3);
  const normal = (p, out) => out.set((p.x - mid.x) / 3.4, (p.y - mid.y) / (H0 * 0.42) + 0.25, (p.z - mid.z) / 3.4).normalize();
  const shade = (p) => { const e = Math.hypot((p.x - mid.x) / 3.6, (p.y - mid.y) / (H0 * 0.5), (p.z - mid.z) / 3.6); return (0.30 + 0.70 * smooth(0.18, 0.95, e)) * (0.62 + 0.38 * smooth(0.5, H0 * 0.6, p.y)); };
  const q = V(), gd = V(), fc = V();
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + r() * 0.7, rad = Math.sqrt((i + 0.5) / n) * 0.85, age = r.range(0.62, 1), H = H0 * r.range(0.66, 1.02), bend = r.range(0.22, 1) * o.spread;
    const dir = V(Math.cos(a) * (0.55 + rad), 0, Math.sin(a) * (0.55 + rad) + o.arch * r.range(0.4, 1.5)).normalize(), bx = Math.cos(a) * rad, bz = Math.sin(a) * rad, seg = lod ? 5 : 7, r0 = r.range(0.028, 0.046) * (lod ? 1.5 : 1);
    const at = (t, out) => { const s = bend * H * 0.44 * Math.pow(t, 2.2) + 0.1 * t; return out.set(bx + dir.x * s, H * (t - bend * 0.32 * Math.pow(t, 3.6)), bz + dir.z * s); };
    const path = [];
    for (let k = 0; k <= seg; k++) { const t = k / seg, p = at(t, V()); path.push({ p, r: r0 * (1 - 0.86 * Math.pow(t, 1.4)), f: 0.55 * t * t, ao: (0.40 + 0.45 * smooth(0, 0.7, t)) * age }); }
    g.tube(path, lod ? 3 : 4, T.CULM, 1, 0.55 + 0.2 * (age - 0.8));
    const m = lod ? 11 : 20;
    for (let k = 0; k < m; k++) {
      const t = lerp(0.2, 0.99, Math.pow((k + r() * 0.8) / m, 0.8)), az = r() * TAU; at(t, q);
      const tipish = smooth(0.7, 1, t), s = (lod ? 2.3 : r.range(1.15, 1.75)) * (1 - tipish * 0.15);
      // Side shoots leave the joint upwards and outwards, then hang under their own weight.
      gd.set(Math.cos(az), r.range(0.1, 1.3) - tipish * 0.9, Math.sin(az)).addScaledVector(dir, 0.4 + tipish * 1.4).normalize();
      randDir(r, fc); fc.y *= 0.4;
      g.card(q, gd, fc, s * 0.86, s, r() < 0.5 ? T.BAMBOO_A : T.BAMBOO_B, { rows: lod ? 1 : 2, droop: lod ? 0.9 : r.range(1.2, 2.6), f0: 0.55 * t * t, f1: 0.55 * t * t + 0.16, shade, normal, soft: 0.6 });
    }
  }
  // Leafy shoots low down, hiding the feet of the clump on most sides.
  const sk = lod ? Math.round(o.skirt * 0.35) : o.skirt;
  for (let i = 0; i < sk; i++) {
    const a = r() * TAU, y = r.range(0.2, 3.6), rad = r.range(0.5, 1.1); q.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
    gd.set(Math.cos(a + r.range(-0.6, 0.6)), r.range(0.1, 0.8), Math.sin(a + r.range(-0.6, 0.6))).normalize(); randDir(r, fc); fc.y *= 0.5;
    const s = (lod ? 1.9 : r.range(1.1, 1.7));
    g.card(q, gd, fc, s * 0.86, s, T.BAMBOO_B, { rows: lod ? 1 : 2, droop: r.range(0.6, 1.3), f0: 0.05, f1: 0.14, shade: (p) => 0.4 + 0.5 * smooth(0.4, 2.2, Math.hypot(p.x, p.z)), normal, soft: 0.6 });
  }
  return g;
}

// ------------------------------------------------------------------ broadleaf trees, grown lobe by lobe

/**
 * o: { trunk: [{ p, r }…], bark, uRep, vPer, lobes: [{ c, r: V }], layers, cards, size, droop, limbR, soft, twigs }
 * A lobe is one leafy mass at the end of a limb; together they make the silhouette.
 */
function broadleaf(seed, lod, o) {
  const r = makeRng(seed), g = new PlantGeo();
  g.tube(o.trunk.map((q, k) => ({ p: q.p, r: q.r, f: 0.10 * Math.pow(k / (o.trunk.length - 1), 2) * (o.bendy || 1), ao: q.ao ?? 0.8 })), lod ? 5 : o.sides || 8, o.bark, o.uRep || 1, o.vPer || 0.7);
  // Whole-crown ellipsoid for soft shading.
  const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9);
  for (const l of o.lobes) { lo.min(V().subVectors(l.c, l.r)); hi.max(V().addVectors(l.c, l.r)); }
  const cc = V().addVectors(lo, hi).multiplyScalar(0.5), cr = V().subVectors(hi, lo).multiplyScalar(0.5), total = o.lobes.reduce((s, l) => s + l.r.x * l.r.y + l.r.x * l.r.z, 0);
  const q = V(), d = V(), gd = V(), fc = V(), nn = V(), onTrunk = (from) => { const tk = clamp(from, 0, 1) * (o.trunk.length - 1), ti = Math.min(o.trunk.length - 2, Math.floor(tk)); return [V().lerpVectors(o.trunk[ti].p, o.trunk[ti + 1].p, tk - ti), lerp(o.trunk[ti].r, o.trunk[ti + 1].r, tk - ti)]; };
  // Main forks: a few heavy limbs that the lesser ones branch from.
  for (const f of o.forks || []) { const [a, rr] = onTrunk(f.from); f.path = limb(r, a, f.p, Math.min(rr * 0.92, f.r), f.r * 0.5, lod ? 3 : 5, { bow: f.bow ?? 0.08, f1: 0.06, ao0: 0.62, ao1: 0.6, wob: 0.03 }); g.tube(f.path, lod ? 4 : 7, o.bark, o.uRep || 1, o.vPer || 0.7); }
  o.lobes.forEach((l, li) => {
    // Limb from the trunk out to the lobe.
    let [a, rr] = onTrunk(l.from ?? 1);
    if (l.fork !== undefined) { const fp = o.forks[l.fork].path, k = Math.max(1, Math.round((l.at ?? 1) * (fp.length - 1))); a = fp[k].p; rr = fp[k].r; }
    const fl = 0.10 + 0.05 * l.c.y / 6;
    if (a.distanceTo(l.c) > 0.3) g.tube(limb(r, a, l.c, Math.min(rr * 0.7, o.limbR), o.limbR * 0.3, lod ? 2 : 4, { bow: o.bow ?? 0.06, f0: 0.02, f1: fl * 0.6, ao0: 0.7, ao1: 0.5 }), lod ? 3 : 5, o.bark, 1, o.vPer || 0.7);
    if (!lod) for (let k = 0; k < (o.twigs ?? 3); k++) { randDir(r, d); d.y = Math.abs(d.y) * 0.7 - 0.1; g.tube(limb(r, l.c, V().copy(l.c).add(q.copy(d).multiply(l.r).multiplyScalar(0.8)), o.limbR * 0.3, o.limbR * 0.08, 2, { f0: fl * 0.6, f1: fl, ao0: 0.5, ao1: 0.75 }), 3, o.bark, 1, 1); }
    const share = (l.r.x * l.r.y + l.r.x * l.r.z) / total, n = Math.max(3, Math.round(o.cards * (lod ? 0.60 : 1.95) * share));
    const shade = (p) => {
      const e = Math.hypot((p.x - l.c.x) / l.r.x, (p.y - l.c.y) / l.r.y, (p.z - l.c.z) / l.r.z), w = Math.hypot((p.x - cc.x) / cr.x, (p.y - cc.y) / cr.y, (p.z - cc.z) / cr.z);
      return clamp((0.28 + 0.44 * smooth(0.25, 1.05, e) + 0.34 * smooth(0.35, 1, w)) * (0.70 + 0.30 * smooth(-0.8, 0.5, (p.y - l.c.y) / l.r.y)), 0.18, 1);
    };
    const normal = (p, out) => { out.set((p.x - cc.x) / cr.x, (p.y - cc.y) / cr.y + 0.15, (p.z - cc.z) / cr.z).normalize(); nn.set((p.x - l.c.x) / l.r.x, (p.y - l.c.y) / l.r.y + 0.1, (p.z - l.c.z) / l.r.z).normalize(); return out.addScaledVector(nn, 0.9).normalize(); };
    for (let k = 0; k < n; k++) {
      // Even spread over the lobe, thin underneath, some cards deeper in to close the gaps.
      const y = 1 - ((k + 0.5) / n) * 1.72, az = k * 2.39996 + li * 1.7 + r() * 0.5, s = Math.sqrt(Math.max(0, 1 - y * y)), deep = r() < 0.24 ? r.range(0.35, 0.7) : r.range(0.80, 1.06);
      d.set(Math.cos(az) * s, y, Math.sin(az) * s); q.copy(d).multiply(l.r).multiplyScalar(deep).add(l.c);
      let hidden = false;
      for (const m of o.lobes) if (m !== l && Math.hypot((q.x - m.c.x) / m.r.x, (q.y - m.c.y) / m.r.y, (q.z - m.c.z) / m.r.z) < 0.62) { hidden = true; break; }
      if (hidden && r() < 0.8) continue;
      const size = r.range(o.size[0], o.size[1]) * (lod ? 1.3 : 0.74);
      gd.copy(d).multiplyScalar(0.55).addScaledVector(randDir(r, nn), 0.55).addScaledVector(DOWN, o.droop).normalize();
      fc.copy(d).addScaledVector(UP, 0.35).addScaledVector(randDir(r, nn), o.scatter ?? 1.15);
      q.addScaledVector(gd, -size * 0.45);
      g.card(q, gd, fc, size, size, r.pick(o.layers), { f0: fl, f1: fl + 0.05, shade, normal, soft: o.soft ?? 0.62 });
    }
  });
  return g;
}

const trunkPath = (r, H, r0, r1, n, { lean = 0.05, wob = 0.02, flare = 1.35 } = {}) => {
  const a = r() * TAU, out = [];
  let ox = 0, oz = 0;
  for (let k = 0; k <= n; k++) { const t = k / n; if (k) { ox += (r() - 0.5) * wob * H; oz += (r() - 0.5) * wob * H; } out.push({ p: V(Math.cos(a) * lean * H * t * t + ox, k ? H * t : -0.4, Math.sin(a) * lean * H * t * t + oz), r: lerp(r0, r1, Math.pow(t, 0.9)) * (k === 0 ? flare : 1), ao: 0.62 + 0.25 * t }); }
  return out;
};

function mango(seed, lod, k = 1) {
  const r = makeRng(seed), trunk = trunkPath(r, 2.5 * k, 0.27, 0.2, 3, { lean: 0.06, flare: 1.5 }), t = trunk[3].p, lobes = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + r() * 0.5, d = r.range(1.7, 2.3) * k; lobes.push({ c: V(t.x + Math.cos(a) * d, r.range(3.5, 4.5) * k, t.z + Math.sin(a) * d), r: V(r.range(1.5, 1.95), r.range(1.35, 1.8), r.range(1.5, 1.95)).multiplyScalar(k) }); }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + r(), d = r.range(0.5, 1.2) * k; lobes.push({ c: V(t.x + Math.cos(a) * d, r.range(5.3, 6.4) * k, t.z + Math.sin(a) * d), r: V(1.75, 1.5, 1.75).multiplyScalar(k * r.range(0.9, 1.1)) }); }
  return broadleaf(seed + 1, lod, { trunk, bark: T.BARK, uRep: 2, vPer: 0.6, lobes, layers: [T.MANGO], cards: 340, size: [1.15, 1.65], droop: 0.35, limbR: 0.13, soft: 0.6, twigs: 2 });
}
function jackfruit(seed, lod) {
  const r = makeRng(seed), trunk = trunkPath(r, 3.4, 0.25, 0.15, 4, { lean: 0.03, flare: 1.4 }), t = trunk[4].p, lobes = [];
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + r() * 0.6; lobes.push({ c: V(t.x + Math.cos(a) * 1.25, r.range(3.4, 4.6), t.z + Math.sin(a) * 1.25), r: V(1.4, 1.5, 1.4).multiplyScalar(r.range(0.9, 1.1)), from: 0.75 }); }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + r(); lobes.push({ c: V(t.x + Math.cos(a) * 0.65, r.range(5.6, 7.2), t.z + Math.sin(a) * 0.65), r: V(1.35, 1.45, 1.35).multiplyScalar(r.range(0.85, 1.05)) }); }
  return broadleaf(seed + 1, lod, { trunk, bark: T.BARK, uRep: 2, vPer: 0.6, lobes, layers: [T.MANGO, T.SHRUB], cards: 300, size: [1.0, 1.45], droop: 0.15, limbR: 0.1, soft: 0.6, twigs: 2 });
}
function mahogany(seed, lod, k = 1) {
  const r = makeRng(seed), H = 8.2 * k, trunk = trunkPath(r, H, 0.17, 0.05, 7, { lean: 0.03, wob: 0.022 }), lobes = [], n = 11;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), a = i * 2.39996 + r() * 0.5, y = lerp(3.3, 9.3, f) * k, reach = Math.sin(Math.PI * lerp(0.30, 0.98, f)) * 2.1 * k * r.range(0.75, 1.15), s = lerp(1.15, 0.85, f) * r.range(0.8, 1.2) * k;
    lobes.push({ c: V(trunk[4].p.x + Math.cos(a) * reach, y, trunk[4].p.z + Math.sin(a) * reach), r: V(s * 1.15, s * 0.82, s * 1.15), from: clamp((y - 1.3) / H, 0.3, 1) });
  }
  return broadleaf(seed + 1, lod, { trunk, bark: T.PALE, uRep: 1, vPer: 0.55, lobes, layers: [T.PINNATE], cards: 250, size: [1.0, 1.45], droop: 0.3, limbR: 0.055, soft: 0.66, twigs: 3, bow: -0.05, bendy: 1.6 });
}
function koroi(seed, lod, k = 1) {
  const r = makeRng(seed), trunk = trunkPath(r, 3.1 * k, 0.3, 0.2, 4, { lean: 0.1, flare: 1.55, wob: 0.035 }), t = trunk[4].p, forks = [], lobes = [], n = 4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + r.range(-0.4, 0.4), d = r.range(1.5, 2.4) * k, y = r.range(5.6, 6.7) * k;
    forks.push({ p: V(t.x + Math.cos(a) * d, y, t.z + Math.sin(a) * d), r: r.range(0.11, 0.16) * k, from: r.range(0.72, 0.98), bow: 0.05 });
    // Each fork carries a flat fan of foliage, layered like plates.
    for (let j = 0; j < 3; j++) { const b = a + (j - 1) * 0.55 + r.range(-0.15, 0.15), e = d + r.range(0.9, 2.3) * k * (j === 1 ? 1.1 : 0.85); lobes.push({ c: V(t.x + Math.cos(b) * e, y + r.range(0.7, 2.0) * k - e * 0.12, t.z + Math.sin(b) * e), r: V(r.range(1.15, 1.75), r.range(0.62, 0.9), r.range(1.15, 1.75)).multiplyScalar(k), fork: i, at: j === 1 ? 1 : 0.8 }); }
  }
  for (let i = 0; i < 2; i++) lobes.push({ c: V(t.x + r.range(-0.8, 0.8) * k, r.range(8.4, 9.0) * k, t.z + r.range(-0.8, 0.8) * k), r: V(1.7, 0.85, 1.7).multiplyScalar(k), fork: i * 2 });
  return broadleaf(seed + 1, lod, { trunk, forks, bark: T.BARK, uRep: 2, vPer: 0.55, lobes, layers: [T.FINE], cards: 290, size: [1.2, 1.75], droop: 0.12, limbR: 0.065, soft: 0.6, twigs: 3, bow: 0.10, scatter: 0.8 });
}
function eucalyptus(seed, lod, k = 1) {
  const r = makeRng(seed), H = 16 * k, trunk = trunkPath(r, H, 0.19, 0.045, 9, { lean: 0.035, wob: 0.016 }), lobes = [], n = 13;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), a = i * 2.39996 + r() * 0.8, y = lerp(6.2, 17.2, f) * k, tk = clamp(y / H, 0, 1) * 9, base = trunk[Math.min(9, Math.floor(tk))].p, reach = (i > n - 3 ? 0.25 : r.range(0.9, 1.9)) * k, s = r.range(0.85, 1.35) * k * lerp(1.05, 0.8, f);
    lobes.push({ c: V(base.x + Math.cos(a) * reach, y, base.z + Math.sin(a) * reach), r: V(s * 0.95, s * 1.12, s * 0.95), from: clamp((y - 1.6) / H, 0.2, 1) });
  }
  return broadleaf(seed + 1, lod, { trunk, bark: T.PALE, uRep: 1, vPer: 0.45, lobes, layers: [T.EUC], cards: 230, size: [1.35, 1.9], droop: 0.85, limbR: 0.05, soft: 0.62, twigs: 2, bow: -0.03, bendy: 3 });
}
/** Slim young tree or pole-like roadside planting. */
function sapling(seed, lod) {
  const r = makeRng(seed), trunk = trunkPath(r, 2.7, 0.026, 0.01, 4, { lean: 0.06, wob: 0.03 }), lobes = [];
  for (let i = 0; i < 5; i++) { const a = i * 2.4 + r(), y = 1.1 + i * 0.45; lobes.push({ c: V(trunk[3].p.x + Math.cos(a) * 0.35, y, trunk[3].p.z + Math.sin(a) * 0.35), r: V(0.5, 0.42, 0.5).multiplyScalar(r.range(0.8, 1.2)), from: clamp(y / 3.2, 0.2, 1) }); }
  return broadleaf(seed + 1, lod, { trunk, sides: 5, bark: T.PALE, uRep: 1, vPer: 1, lobes, layers: [T.PINNATE], cards: 30, size: [0.7, 1.0], droop: 0.35, limbR: 0.012, soft: 0.6, twigs: 0 });
}

// ------------------------------------------------------------------ palms and banana

function coconut(seed, lod, o) {
  const r = makeRng(seed), g = new PlantGeo(), H = o.H, a = r() * TAU, path = [], n = lod ? 4 : 9;
  for (let k = 0; k <= n; k++) { const t = k / n, b = o.lean * H * (t * t * 1.25 - 0.25 * t); path.push({ p: V(Math.cos(a) * b, k ? H * t : -0.4, Math.sin(a) * b), r: lerp(0.155, 0.10, t) + 0.13 * Math.pow(1 - t, 7), f: 0.16 * t * t, ao: 0.72 + 0.2 * t }); }
  g.tube(path, lod ? 4 : 9, T.PALM, 1, 0.8);
  const c = path[n].p.clone(), m = lod ? 15 : 23;
  for (let k = 0; k < m; k++) {
    const age = k / (m - 1), az = k * 2.39996 + r() * 0.3, el = lerp(1.35, -0.55, Math.pow(age, 0.85)) + r.range(-0.12, 0.12), L = lerp(2.9, 4.1, Math.sin(Math.PI * Math.min(1, 0.25 + age * 0.75))) * r.range(0.9, 1.05);
    g.frond(c, az, el, L, 1.42, T.COCONUT, { sag: lerp(0.7, 1.55, Math.sin(Math.PI * Math.min(1, 0.15 + age * 0.7))) * r.range(0.85, 1.15), fold: 0.28, foldTip: 0.75, seg: lod ? 3 : 7, f0: 0.16, f1: 0.5, ao0: 0.45, ao1: lerp(1, 0.78, age), twist: r.range(-0.5, 0.5) });
  }
  if (!lod) {
    // Brown sheath at the crown and a bunch of green nuts.
    g.tube([{ p: c.clone().add(V(0, -0.5, 0)), r: 0.13, f: 0.16, ao: 0.6 }, { p: c.clone().add(V(0, 0.1, 0)), r: 0.2, f: 0.16, ao: 0.6 }, { p: c.clone().add(V(0, 0.6, 0)), r: 0.06, f: 0.16, ao: 0.7 }], 6, T.BARK, 1, 1);
    for (let k = 0; k < 7; k++) { const q = r() * TAU; g.ball(V(c.x + Math.cos(q) * r.range(0.2, 0.34), c.y - r.range(0.12, 0.5), c.z + Math.sin(q) * r.range(0.2, 0.34)), r.range(0.10, 0.135), T.STEM, 0.62 + 0.1 * r(), 0.7); }
  }
  return g;
}
function areca(seed, lod, H) {
  const r = makeRng(seed), g = new PlantGeo(), a = r() * TAU, path = [], n = lod ? 3 : 7;
  for (let k = 0; k <= n; k++) { const t = k / n, b = 0.035 * H * t * t; path.push({ p: V(Math.cos(a) * b, k ? H * t : -0.4, Math.sin(a) * b), r: lerp(0.075, 0.052, t) * (k ? 1 : 1.25), f: 0.32 * t * t, ao: 0.75 + 0.2 * t }); }
  g.tube(path, lod ? 3 : 6, T.PALM, 1, 1.1);
  const c = path[n].p.clone(), top = c.clone().add(V(0, 0.8, 0));
  g.tube([{ p: c.clone().add(V(0, -0.1, 0)), r: 0.055, f: 0.32, ao: 0.8 }, { p: c.clone().add(V(0, 0.25, 0)), r: 0.078, f: 0.33, ao: 0.9 }, { p: top, r: 0.035, f: 0.34, ao: 0.8 }], lod ? 3 : 6, T.STEM, 1, 0.7);
  const m = lod ? 7 : 9;
  for (let k = 0; k < m; k++) { const age = k / (m - 1), az = k * 2.39996 + r() * 0.4; g.frond(top, az, lerp(1.35, -0.1, age), r.range(1.55, 1.95), 1.0, T.ARECA, { sag: r.range(1.1, 1.7) * (0.6 + 0.4 * age), fold: 0.45, foldTip: 0.9, seg: lod ? 3 : 6, f0: 0.34, f1: 0.52, ao0: 0.55, ao1: 1, twist: r.range(-0.7, 0.7) }); }
  if (!lod) g.frond(top.clone().add(V(0, -0.5, 0)), r() * TAU, -0.7, 1.5, 0.8, T.ARECA, { sag: 0.8, fold: 1.1, seg: 4, f0: 0.32, f1: 0.45, ao0: 0.6, ao1: 0.7 });
  return g;
}
function datePalm(seed, lod, H = 5.2) {
  const r = makeRng(seed), g = new PlantGeo(), n = lod ? 3 : 8, a = r() * TAU, path = [];
  // Trunks are scalloped by years of sap tapping, so the radius wavers.
  for (let k = 0; k <= n; k++) { const t = k / n; path.push({ p: V(Math.cos(a) * 0.05 * H * t * t + (k % 2 ? 0.035 : -0.035), k ? H * t : -0.4, Math.sin(a) * 0.05 * H * t * t), r: lerp(0.2, 0.17, t) * (k === 0 ? 1.4 : r.range(0.9, 1.12)), f: 0.08 * t * t, ao: 0.7 + 0.2 * t }); }
  g.tube(path, lod ? 5 : 9, T.SCAR, 1, 0.7);
  const c = path[n].p.clone().add(V(0, 0.15, 0)), m = lod ? 20 : 36;
  for (let k = 0; k < m; k++) { const age = k / (m - 1), az = k * 2.39996 + r() * 0.3; g.frond(c, az, lerp(1.45, -0.85, Math.pow(age, 0.9)) + r.range(-0.1, 0.1), r.range(2.0, 2.55), 0.82, T.DATE, { sag: r.range(0.35, 0.8), fold: 0.6, foldTip: 0.5, seg: lod ? 2 : 4, f0: 0.08, f1: 0.22, ao0: 0.4, ao1: lerp(1, 0.75, age), twist: r.range(-0.5, 0.5) }); }
  return g;
}
function banana(seed, lod, stems) {
  const r = makeRng(seed), g = new PlantGeo();
  for (let s = 0; s < stems; s++) {
    const a = (s / stems) * TAU + r(), d = s ? r.range(0.35, 0.7) : 0, H = (s ? r.range(1.1, 2.1) : 2.5) * r.range(0.9, 1.1), lx = Math.cos(a) * 0.12, lz = Math.sin(a) * 0.12, b = V(Math.cos(a) * d, 0, Math.sin(a) * d), top = V(b.x + lx * H, H, b.z + lz * H);
    g.tube([{ p: V(b.x, -0.3, b.z), r: 0.15, f: 0, ao: 0.6 }, { p: V(b.x + lx * H * 0.4, H * 0.45, b.z + lz * H * 0.4), r: 0.11, f: 0.03, ao: 0.7 }, { p: top, r: 0.055, f: 0.09, ao: 0.7 }], lod ? 4 : 8, T.STEM, 1, 0.45);
    const m = lod ? 5 : 8;
    for (let k = 0; k < m; k++) { const age = k / (m - 1), az = k * 2.39996 + s; g.frond(top, az, lerp(1.4, 0.35, age) + r.range(-0.1, 0.1), r.range(1.7, 2.35) * (H / 2.5) ** 0.4, 0.66, T.BANANA, { sag: lerp(0.9, 1.9, age) * r.range(0.85, 1.15), fold: 0.42, foldTip: 0.2, seg: lod ? 3 : 7, f0: 0.1, f1: 0.38, ao0: 0.55, ao1: 1, twist: r.range(-0.6, 0.6) }); }
    if (!lod) for (let k = 0; k < 2; k++) g.frond(V(top.x, H * 0.86, top.z), r() * TAU, -0.75, r.range(1.1, 1.5), 0.42, T.BANANA, { sag: 0.75, fold: 1.25, seg: 3, f0: 0.08, f1: 0.14, ao0: 0.25, ao1: 0.34, twist: r.range(-1, 1) });
  }
  return g;
}

// ------------------------------------------------------------------ low cover

/** Bush of several stems, each with its own ragged head. o: { R, H, n, layers, cards, size, long: stretch along x } */
function bush(seed, lod, o) {
  const r = makeRng(seed), trunk = [{ p: V(0, -0.2, 0), r: 0.05 }, { p: V(0.02, 0.04, 0), r: 0.045 }, { p: V(0, 0.12, 0.02), r: 0.03 }], lobes = [];
  for (let i = 0; i < o.n; i++) {
    const a = i * 2.39996 + r(), d = o.R * Math.sqrt((i + 0.3) / o.n) * r.range(0.8, 1.1), y = o.H * (1 - 0.55 * (d / o.R) ** 1.5) * r.range(0.55, 1), s = r.range(0.34, 0.62) * o.R;
    lobes.push({ c: V(Math.cos(a) * d * (o.long || 1), y * 0.78, Math.sin(a) * d), r: V(s * (o.long ? 1.35 : 1), s * r.range(0.8, 1.25) * (o.flat || 1), s) });
  }
  return broadleaf(seed + 1, lod, { trunk, sides: 4, bark: T.BARK, lobes, layers: o.layers, cards: o.cards, size: o.size, droop: o.droop ?? -0.25, limbR: 0.018, soft: 0.5, twigs: 2, scatter: 1.3 });
}

// ------------------------------------------------------------------ catalogue

/**
 * All plants. h = height used for culling, keep = distance beyond which it is
 * not worth drawing (metres, before the preset's treeDist), collider spec in
 * vegetation-place.js.
 */
export const PLANTS = [
  { id: 'bamboo1', sp: 'bamboo', make: (l) => bamboo(101, l, { H: 11.5, n: 27, spread: 0.8, arch: 0, skirt: 34 }) },
  { id: 'bamboo2', sp: 'bamboo', make: (l) => bamboo(107, l, { H: 9.6, n: 23, spread: 0.95, arch: 0.35, skirt: 46 }) },
  { id: 'bambooArch', sp: 'bamboo', make: (l) => bamboo(113, l, { H: 12.8, n: 27, spread: 1.22, arch: 1.7, skirt: 26 }) },
  { id: 'mango1', sp: 'mango', make: (l) => mango(121, l, 1) },
  { id: 'mango2', sp: 'mango', make: (l) => mango(127, l, 0.86) },
  { id: 'jackfruit', sp: 'mango', make: (l) => jackfruit(131, l) },
  { id: 'mahogany1', sp: 'mahogany', make: (l) => mahogany(139, l, 1) },
  { id: 'mahogany2', sp: 'mahogany', make: (l) => mahogany(149, l, 0.82) },
  { id: 'koroi1', sp: 'koroi', make: (l) => koroi(151, l, 1) },
  { id: 'koroi2', sp: 'koroi', make: (l) => koroi(157, l, 0.84) },
  { id: 'euc1', sp: 'eucalyptus', make: (l) => eucalyptus(163, l, 1) },
  { id: 'euc2', sp: 'eucalyptus', make: (l) => eucalyptus(167, l, 0.8) },
  { id: 'coconut1', sp: 'coconut', make: (l) => coconut(173, l, { H: 9, lean: 0.12 }) },
  { id: 'coconut2', sp: 'coconut', make: (l) => coconut(179, l, { H: 6.2, lean: 0.2 }) },
  { id: 'areca1', sp: 'areca', make: (l) => areca(181, l, 10.5) },
  { id: 'areca2', sp: 'areca', make: (l) => areca(191, l, 7.6) },
  { id: 'date', sp: 'date', make: (l) => datePalm(193, l) },
  { id: 'banana1', sp: 'banana', make: (l) => banana(197, l, 4), keep: 420 },
  { id: 'banana2', sp: 'banana', make: (l) => banana(199, l, 2), keep: 360 },
  { id: 'sapling', sp: 'sapling', make: (l) => sapling(211, l), keep: 260 },
  { id: 'shrub1', sp: 'shrub', make: (l) => bush(223, l, { R: 1.15, H: 1.35, n: 8, layers: [T.SHRUB, T.SHRUB, T.PINNATE], cards: 92, size: [0.6, 0.95] }), keep: 260 },
  { id: 'shrub2', sp: 'shrub', make: (l) => bush(227, l, { R: 1.0, H: 2.5, n: 7, layers: [T.PINNATE, T.PINNATE, T.SHRUB], cards: 96, size: [0.7, 1.1], droop: 0 }), keep: 300 },
  { id: 'creeper', sp: 'shrub', make: (l) => bush(229, l, { R: 1.25, H: 1.35, n: 9, long: 1.8, flat: 0.8, layers: [T.CREEPER, T.CREEPER, T.CREEPER, T.SHRUB], cards: 112, size: [0.75, 1.15], droop: 0.25 }), keep: 260 },
];
export const PLANT = Object.fromEntries(PLANTS.map((p, i) => [p.id, i]));
