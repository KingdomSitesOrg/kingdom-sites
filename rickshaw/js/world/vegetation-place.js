// Decides where every tree and bush stands. Same answer every time for the same
// chunk. Order: roadside planting, gardens round the houses, pond edges, groves,
// then field bunds; each keeps clear of roads, buildings, water and neighbours.

import { makeRng, hash, noise2, clamp, smooth, TAU } from '../core/util.js';
import { OCC } from './layout.js';
import { PLANT, PLANTS } from './vegetation-trees.js';

export const STRIDE = 12; // x y z scale | cos sin leanX leanZ | hue bright phase layer
const BLOCKED = OCC.ROAD | OCC.WATER | OCC.LOT | OCC.RESERVED | OCC.RAIL;

// gap = room it needs from neighbours, crown = keep houses out of this radius,
// body = colliders: r radius, h height, mat, brk breakable impulse, soft.
export const SPECIES = {
  bamboo: { gap: 2.3, crown: 2.2, size: [0.82, 1.15], hue: [0, 0.45], lean: 0.05 },
  mango: { gap: 3.6, crown: 4.0, size: [0.78, 1.15], hue: [0, 0.25], lean: 0.03 },
  mahogany: { gap: 2.0, crown: 2.6, size: [0.7, 1.12], hue: [0, 0.4], lean: 0.05 },
  koroi: { gap: 4.2, crown: 4.2, size: [0.75, 1.12], hue: [0, 0.35], lean: 0.04 },
  eucalyptus: { gap: 1.7, crown: 1.8, size: [0.7, 1.15], hue: [0, 0.35], lean: 0.04 },
  coconut: { gap: 1.8, crown: 1.4, size: [0.82, 1.15], hue: [0, 0.6], lean: 0.06 },
  areca: { gap: 0.9, crown: 0.9, size: [0.78, 1.18], hue: [0, 0.4], lean: 0.04 },
  date: { gap: 1.5, crown: 1.6, size: [0.7, 1.15], hue: [0, 0.3], lean: 0.08 },
  banana: { gap: 1.4, crown: 1.3, size: [0.75, 1.15], hue: [0, 0.6], lean: 0.05 },
  sapling: { gap: 0.8, crown: 0.7, size: [0.7, 1.4], hue: [0, 0.5], lean: 0.1 },
  shrub: { gap: 1.0, crown: 1.0, size: [0.65, 1.25], hue: [0, 0.6], lean: 0.05 },
};
const KIND = {
  bamboo: ['bamboo1', 'bamboo2'], arch: ['bambooArch'], mango: ['mango1', 'mango2', 'jackfruit'], mahogany: ['mahogany1', 'mahogany2'], koroi: ['koroi1', 'koroi2'], euc: ['euc1', 'euc2'],
  coconut: ['coconut1', 'coconut2'], areca: ['areca1', 'areca1', 'areca2'], date: ['date'], banana: ['banana1', 'banana2'], sapling: ['sapling'], shrub: ['shrub1', 'shrub2'], creeper: ['creeper', 'shrub1'],
};

// Grove character changes every fifty metres or so.
const GROVES = [
  { bamboo: 10, shrub: 1, areca: 0.6, mango: 0.7 },
  { mango: 5, koroi: 1, shrub: 1.6, banana: 0.8, mahogany: 1.2 },
  { areca: 5, coconut: 2.2, banana: 2.2, mango: 0.8, shrub: 1.2, date: 0.5 },
  { mahogany: 4, euc: 2, koroi: 1.6, shrub: 1.4, sapling: 1.4, date: 0.5, bamboo: 0.8 },
  { bamboo: 5, mango: 2, areca: 2, banana: 1.2, shrub: 1.2 },
];

/**
 * The open fields on the left of the embankment road in the footage: maize at the
 * foot of the bank, mustard behind it, no groves. Returns the distance from the
 * road inside that strip, minus the distance on the other, densely planted side
 * (houses under trees), or 0 elsewhere.
 */
export function openStrip(L, c) {
  const road = L.roads.find((r) => r.id === 'bandh2'), near = [];
  if (road) for (const p of road.samples) if (p.s > 106 && p.s < 446 && Math.hypot(p.x - c.x, p.z - c.z) < 260) near.push(p);
  if (!near.length) return () => 0;
  return (x, z) => {
    let best = 1e9, q = null;
    for (const p of near) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; q = p; } }
    const lat = (x - q.x) * -q.tz + (z - q.z) * q.tx, ds = Math.abs((x - q.x) * q.tx + (z - q.z) * q.tz);
    return lat < 64 && lat > -170 && ds < 7 ? -lat : 0;
  };
}

export function* placeTrees(ctx, c, out) {
  const { layout: L, terrain } = ctx, strip = openStrip(L, c), r = makeRng((c.cx * 73856093) ^ (c.cz * 19349663) ^ 0x5eed), rows = [], grid = new Map(), ro = {}, fo = {};
  const cell = (x, z) => Math.floor(x / 5) * 4096 + Math.floor(z / 5);
  const crowded = (x, z, gap) => {
    const cx = Math.floor(x / 5), cz = Math.floor(z / 5);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = grid.get((cx + i) * 4096 + cz + j); if (a) for (const p of a) { const d = (p.gap + gap) * 0.5; if ((p.x - x) ** 2 + (p.z - z) ** 2 < d * d) return true; } }
    return false;
  };
  const inside = (x, z) => x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1;
  /** Puts one plant down if there is room. rot: rotation.y or undefined for random. */
  const put = (kind, x, z, { scale = 1, rot, lean, loose = false } = {}) => {
    if (!inside(x, z)) return false;
    const id = r.pick(KIND[kind]), sp = PLANTS[PLANT[id]].sp, S = SPECIES[sp], s = scale * r.range(S.size[0], S.size[1]);
    if (L.occAt(x, z) & BLOCKED || L.occAt(x + 1.1, z) & BLOCKED || L.occAt(x - 1.1, z) & BLOCKED || L.occAt(x, z + 1.1) & BLOCKED || L.occAt(x, z - 1.1) & BLOCKED) return false;
    const R = S.crown * s * 0.85;
    if (R > 1.2) for (let k = 0; k < 6; k++) if (L.occAt(x + Math.cos(k * 1.047) * R, z + Math.sin(k * 1.047) * R) & OCC.LOT) return false;
    const gap = S.gap * s * (loose ? 0.55 : 1);
    if (crowded(x, z, gap)) return false;
    // Trunks stay a clear step off the road edge whatever asked for them.
    const e = L.roadAt(x, z, ro); if (e && e.edge < Math.max(2.4, e.road.sh + 0.7)) return false;
    const a = rot ?? r() * TAU, la = r() * TAU, lm = lean ?? S.lean * r(), y = terrain.gridHeight(x, z);
    const slope = Math.max(Math.abs(terrain.gridHeight(x + 1, z) - y), Math.abs(terrain.gridHeight(x, z + 1) - y));
    rows.push({ v: PLANT[id], d: [x, y - 0.06 - Math.min(0.35, slope * 0.35), z, s, Math.cos(a), Math.sin(a), Math.cos(la) * lm, Math.sin(la) * lm, r.range(S.hue[0], S.hue[1]), r(), r(), PLANT[id]] });
    const k = cell(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push({ x, z, gap });
    return true;
  };
  const nearRoads = [];
  for (const road of L.roads) { if (road.type.startsWith('city')) continue; for (let i = 0; i < road.samples.length; i++) { const p = road.samples[i]; if (p.x > c.x0 - 22 && p.x < c.x1 + 22 && p.z > c.z0 - 22 && p.z < c.z1 + 22) nearRoads.push(road, i); } }

  // ---------------------------------------------------------------- along the roads
  for (let q = 0; q < nearRoads.length; q += 2) {
    const road = nearRoads[q], i = nearRoads[q + 1], p = road.samples[i];
    if (L.bridgeAt(road, p.s) || (road.bridges.length && road.bridges.some((b) => p.s > b.s0 - 14 && p.s < b.s1 + 14))) continue;
    for (const side of [-1, 1]) {
      const h = (k) => hash(road.index * 977 + i, side, k), at = (off, ds = 0) => { const lat = side * (road.hw + off), t = p.s + ds; return L.along(road, clamp(t, 0, road.length), lat); };
      const face = Math.atan2(p.tz * side, -p.tx * side), base = Math.max(3.0, road.sh + 1.1), z0 = L.padAt(p.x, p.z), D = L.treeDensity(p.x - p.tz * side * 12, p.z + p.tx * side * 12), run = noise2(p.s / 58 + road.index * 7.3, side * 3.1, 71), ds = (h(1) - 0.5) * 3.4;
      const go = (kind, off, o) => { const a = at(off, ds); return put(kind, a.x, a.z, o); };
      if (z0.k > 0.4 && (z0.zone === 'bazar' || z0.zone === 'city' || z0.zone === 'kiln')) { if (h(2) < 0.05) go(h(3) < 0.5 ? 'mahogany' : 'koroi', base + 0.6, { scale: 0.75 }); continue; }
      if (road.id === 'bandh2' && p.s < 440) {
        if (side > 0) { // houses under trees, just as filmed
          if (h(2) < 0.62) go(h(3) < 0.24 ? 'arch' : h(3) < 0.44 ? 'mahogany' : h(3) < 0.56 ? 'coconut' : h(3) < 0.68 ? 'areca' : h(3) < 0.80 ? 'mango' : h(3) < 0.9 ? 'banana' : 'euc', base + 0.3 + h(4) * 2.6, h(3) < 0.24 ? { rot: face } : { scale: 0.92 });
          if (h(5) < 0.42) go('creeper', base + 0.2 + h(6) * 2.5, { rot: face + Math.PI / 2 });
          if (h(11) < 0.3) go('shrub', base + 1 + h(12) * 5);
          if (h(13) < 0.7) go(h(14) < 0.3 ? 'bamboo' : h(14) < 0.6 ? 'mango' : h(14) < 0.8 ? 'areca' : 'koroi', base + 18 + h(15) * 12);
          if (h(7) < 0.75) go(h(8) < 0.36 ? 'mango' : h(8) < 0.62 ? 'bamboo' : h(8) < 0.8 ? 'mahogany' : 'coconut', base + 9 + h(9) * 8);
        } else if (p.s < 104) { // lichen-grey trunks, bamboo and creeper on the bank
          if (h(2) < 0.46) go(h(3) < 0.55 ? 'mahogany' : h(3) < 0.85 ? 'arch' : 'mango', base + h(4) * 1.1, h(3) >= 0.55 && h(3) < 0.85 ? { rot: face, scale: 0.86 } : { scale: 0.9 });
          if (h(5) < 0.55) go('creeper', base + h(6) * 2.8, { rot: face + Math.PI / 2 });
        } else if (h(2) < 0.022) go(h(3) < 0.5 ? 'mahogany' : 'koroi', base + 1 + h(4) * 1.5, { scale: 0.75 });
        continue;
      }
      const wooded = D > 0.42 || (z0.k > 0.4 && z0.zone === 'village');
      if (wooded) {
        // Lanes through villages: bamboo bowing over the road, palms, big dark mango behind.
        const patch = noise2(p.s / 26 + road.index * 3.1, side * 2.7, 72);
        if (patch > 0.52 ? h(2) < 0.62 : h(2) < 0.16) go('arch', base + 0.1 + h(4) * 1.5, { rot: face + (h(3) - 0.5) * 0.7 });
        else if (h(2) < 0.46) { const k = h(3); go(k < 0.2 ? 'coconut' : k < 0.42 ? 'areca' : k < 0.6 ? 'banana' : k < 0.78 ? 'mahogany' : k < 0.9 ? 'mango' : 'date', base + 0.4 + h(4) * 2.4, { scale: 0.95 }); }
        if (h(5) < 0.34) go(h(6) < 0.6 ? 'creeper' : 'shrub', base + h(7) * 2.4, { rot: face + Math.PI / 2 });
        if (h(8) < 0.5) go(h(9) < 0.42 ? 'bamboo' : h(9) < 0.72 ? 'mango' : 'areca', base + 5 + h(10) * 6);
        continue;
      }
      // Open country: stretches of avenue, stretches of nothing.
      const big = road.type === 'highway' ? 3.2 : 0.4;
      if (run > 0.60) { if (h(2) < 0.42) go(road.type === 'highway' ? (h(3) < 0.6 ? 'koroi' : 'mahogany') : run > 0.72 ? 'euc' : h(3) < 0.6 ? 'mahogany' : 'koroi', base + big + h(4) * 1.4, { scale: road.type === 'highway' ? 1.1 : 0.95 }); }
      else if (run < 0.22) { if (h(2) < 0.32) go(h(3) < 0.55 ? 'arch' : 'bamboo', base + 0.6 + h(4) * 1.4, { rot: face }); }
      else if (h(2) < 0.05) { const k = h(3); go(k < 0.3 ? 'date' : k < 0.55 ? 'mahogany' : k < 0.8 ? 'koroi' : 'coconut', base + 0.8 + h(4) * 3); }
      if (h(5) < (run > 0.6 || run < 0.22 ? 0.30 : 0.10)) go(h(6) < 0.5 ? 'creeper' : 'shrub', base + 0.4 + h(7) * 4, { rot: face + Math.PI / 2, scale: 0.85 });
    }
    if ((q & 31) === 0) yield;
  }

  // ---------------------------------------------------------------- gardens
  for (const lot of L.lotsIn(c.x0 - 10, c.z0 - 10, c.x1 + 10, c.z1 + 10, (l) => l.zone === 'village')) {
    const s = Math.cos(lot.rot), t = Math.sin(lot.rot), h = (k) => hash(lot.id, k, 91), spot = (lx, lz, kind, o) => put(kind, lot.x + lx * s + lz * t, lot.z - lx * t + lz * s, o);
    const w = lot.w / 2, d = lot.d / 2;
    if (h(1) < 0.55) { const sx = h(2) < 0.5 ? -1 : 1; for (let k = 0; k < 2 + h(3) * 3; k++) spot(sx * (w + 1.6 + h(4 + k) * 1.2), -d + k * 1.9 * h(9) - 0.5, 'banana', { loose: true }); }
    if (h(10) < 0.6) for (let k = 0; k < 2 + h(11) * 4; k++) spot((h(12 + k) - 0.5) * 2 * w, -d - 1.6 - h(20 + k) * 2.2, 'areca', { loose: true });
    if (h(30) < 0.5) spot((h(31) < 0.5 ? -1 : 1) * (w + 2.0), d - h(32) * 2, 'coconut');
    if (h(33) < 0.5) spot((h(34) - 0.5) * w * 2, -d - 5.5 - h(35) * 3, h(36) < 0.55 ? 'mango' : 'bamboo');
    if (h(37) < 0.5) for (let k = 0; k < 3; k++) spot((h(38 + k) < 0.5 ? -1 : 1) * (w + 1.3), (h(41 + k) - 0.5) * 2 * d, h(44 + k) < 0.6 ? 'shrub' : 'sapling', { scale: 0.75 });
  }
  yield;

  // ---------------------------------------------------------------- pond edges
  for (const p of L.ponds) {
    if (Math.abs(p.x - c.x) > 130 || Math.abs(p.z - c.z) > 130) continue;
    for (let k = 0; k < 40; k++) { const a = (k / 40) * TAU + hash(k, p.x, 3) * 0.1, R = Math.max(p.rx, p.rz) + 5 + hash(k, p.z, 4) * 4, x = p.x + Math.cos(a) * R, z = p.z + Math.sin(a) * R, w = hash(k, p.x, 5); if (w < 0.62) put(w < 0.2 ? 'coconut' : w < 0.34 ? 'areca' : w < 0.44 ? 'date' : w < 0.52 ? 'bamboo' : 'shrub', x, z, {}); }
  }
  yield;

  // ---------------------------------------------------------------- groves
  const step = 5.4, n = Math.floor(128 / step);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = c.x0 + (i + r()) * step, z = c.z0 + (j + r()) * step, a = r(), open = strip(x, z), D = open < 0 ? 0.8 : L.treeDensity(x, z);
      if (D < 0.3 || (open > 0 && open < 150) || a > smooth(0.3, 0.95, D) * 0.62) continue;
      const g = noise2(x / 46 + 9, z / 46 + 3, 73), set = GROVES[clamp(Math.floor((g - 0.18) / 0.64 * GROVES.length), 0, GROVES.length - 1)], kind = r.weighted(set);
      if (kind === 'areca') { const m = 2 + Math.floor(r() * 4); for (let k = 0; k < m; k++) put('areca', x + (r() - 0.5) * 4, z + (r() - 0.5) * 4, { loose: true }); }
      else if (kind === 'banana') { const m = 1 + Math.floor(r() * 3); for (let k = 0; k < m; k++) put('banana', x + (r() - 0.5) * 3.6, z + (r() - 0.5) * 3.6, { loose: true }); }
      else put(kind, x, z, kind === 'sapling' || kind === 'shrub' ? { loose: true } : undefined);
    }
    if ((j & 1) === 0) yield;
  }

  // ---------------------------------------------------------------- field bunds
  for (let k = 0; k < 420; k++) {
    const x = c.x0 + r() * 128, z = c.z0 + r() * 128, a = r(), b = r();
    if (L.fieldAt(x, z, fo).edge > 1.1) continue;
    if (strip(x, z) > 0 && a > 0.012) continue;
    const lined = hash(fo.id & 0xffff, 17);
    if (lined < 0.10 ? a < 0.72 : a < 0.045) {
      if (L.treeDensity(x, z) > 0.3 || L.padAt(x, z).k > 0.35) continue;
      put(lined < 0.04 ? 'euc' : lined < 0.075 ? 'mahogany' : lined < 0.10 ? 'date' : b < 0.22 ? 'koroi' : b < 0.4 ? 'date' : b < 0.55 ? 'mango' : b < 0.72 ? 'mahogany' : b < 0.86 ? 'shrub' : 'coconut', x, z, {});
    }
  }
  out.count = rows.length;
  rows.sort((p, q) => p.v - q.v);
  out.data = new Float32Array(rows.length * STRIDE); out.variant = new Uint8Array(rows.length);
  rows.forEach((p, i) => { out.data.set(p.d, i * STRIDE); out.variant[i] = p.v; });
}

/** Colliders for one plant: calls add(def) for each. dead(info) runs when a breakable one snaps. */
export function plantColliders(d, o, variant, add, snap) {
  const sp = PLANTS[variant].sp, x = d[o], y = d[o + 1], z = d[o + 2], s = d[o + 3], top = y + 3.4 * s;
  const post = (r, mat, extra) => add({ x, z, r, y0: y - 1, y1: top, mat, ...extra });
  switch (sp) {
    case 'bamboo': add({ x, z, r: 1.45 * s, y0: y - 1, y1: top, mat: 'bamboo', soft: 4 }); post(0.55 * s, 'bamboo', { bounce: 0.25 }); break;
    case 'mango': case 'koroi': post(0.34 * s, 'tree'); break;
    case 'mahogany': s < 0.85 ? post(0.17, 'tree', { breakable: 5000, onBreak: snap }) : post(0.2 * s, 'tree'); break;
    case 'eucalyptus': s < 0.82 ? post(0.16, 'tree', { breakable: 4600, onBreak: snap }) : post(0.22 * s, 'tree'); break;
    case 'coconut': post(0.2 * s, 'tree'); break;
    case 'date': post(0.24 * s, 'tree'); break;
    case 'areca': post(0.11, 'tree', { breakable: 2600, onBreak: snap }); break;
    case 'banana': add({ x, z, r: 0.42 * s, y0: y - 1, y1: y + 2 * s, mat: 'hay', breakable: 400, onBreak: snap }); break;
    case 'sapling': add({ x, z, r: 0.12, y0: y - 1, y1: y + 2 * s, mat: 'wood', breakable: 260, onBreak: snap }); break;
    default: add({ x, z, r: (variant === PLANT.creeper ? 1.5 : 1.0) * s, y0: y - 1, y1: y + 1.1 * s, mat: 'hay', soft: 2.6 });
  }
}
