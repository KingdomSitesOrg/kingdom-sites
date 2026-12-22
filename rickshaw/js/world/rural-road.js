// The roadside: straw drying on the carriageway, haystacks, concrete guide
// posts, kerbs, sand heaps, timber ramps, signs. planRoadside() decides once
// where everything goes for the whole map; the recipes below build it.

import { lerp, clamp, smooth, noise2, hash, makeRng, SpatialHash, TAU } from '../core/util.js';
import { OCC } from './layout.js';
import { LAYER as T, CUT as K, tint } from './rural-kit.js';
import { tuft } from './rural-props.js';

// Where farmers use the road as a drying floor: [from, to, how much].
const STRAW = {
  bandh2: [[28, 100, 0.4], [100, 512, 1], [618, 724, 0.5]], village1: [[0, 438, 0.62]], village2: [[0, 436, 0.6]], south1: [[0, 546, 0.62]], south2: [[0, 462, 0.8], [566, 890, 0.72]],
  south3: [[0, 312, 0.45]], bandh1: [[92, 450, 0.42]], east2: [[0, 710, 0.4]], west1: [[110, 950, 0.2]], west2: [[0, 420, 0.32]], west3: [[60, 590, 0.18]], link: [[0, 1000, 0.24]], cityS: [[110, 1060, 0.18]], north1: [[850, 1140, 0.45]], north2: [[0, 960, 0.26]],
};

/** Works out every roadside and yard item. Returns { byChunk, strips }. */
export function planRoadside(ctx, planLot) {
  const { layout: L, terrain } = ctx, items = new Map(), busy = new SpatialHash(16), strips = {};
  let nextId = 1;
  const key = (x, z) => Math.floor((x + L.HALF) / 128) * 1000 + Math.floor((z + L.HALF) / 128);
  const add = (it) => { it.id = nextId++; it.seed ??= Math.floor(hash(it.id, 4111) * 1e9); const k = key(it.x, it.z); if (!items.has(k)) items.set(k, []); items.get(k).push(it); return it; };
  /** Distance from a point to the nearest building lot (0 inside). */
  const lotGap = (x, z, r) => { let best = 99; for (const l of L.lotsNear(x, z, r + 34)) { const c = Math.cos(l.rot), s = Math.sin(l.rot), dx = x - l.x, dz = z - l.z, a = Math.abs(dx * c - dz * s) - l.w / 2, b = Math.abs(dx * s + dz * c) - l.d / 2; best = Math.min(best, Math.hypot(Math.max(0, a), Math.max(0, b))); } return best; };
  const clash = (x, z, r) => { let hit = false; busy.query(x - r, z - r, x + r, z + r, (b) => { if ((b.x - x) ** 2 + (b.z - z) ** 2 < (b.r + r) ** 2) hit = true; }); return hit; };
  const block = (x, z, r) => busy.insert({ x, z, r }, x - r, z - r, x + r, z + r);
  const tmp = {};
  /** Can something of radius r stand here? edge = least distance to a road's surface. */
  const open = (x, z, r, edge = 0.3, lots = 0.3) => {
    const a = L.roadAt(x, z, tmp); if (a && a.edge < edge + r) return false;
    if (L.occAt(x, z) & (OCC.WATER | OCC.RAIL)) return false;
    return !clash(x, z, r) && lotGap(x, z, r) > r + lots;
  };
  const P = { L, terrain, add, open, clash, block, lotGap, at: (road, s, lat) => L.along(road, s, lat, {}) };
  const facing = (p, side) => Math.atan2(p.tz * side, -p.tx * side); // front towards the road, as for lots
  const onBridge = (road, s, pad) => road.bridges.some((b) => s > b.s0 - pad && s < b.s1 + pad);
  const onMound = (road, a, b, side) => { for (let s = a - 1; s < b + 2; s += 1.5) for (const lat of [1, road.hw, road.hw + 1.2]) { const p = P.at(road, s, side * lat); for (const m of [...L.mounds, ...L.ramps]) if (Math.hypot(m.x - p.x, m.z - p.z) < (m.r || Math.max(m.w, m.l) / 2) + 0.6) return true; } return false; };
  /** True where another road joins within reach of this spot. */
  const joined = (road, x, z, d) => { const a = L.roadAt(x, z, tmp); return a && a.road !== road && a.edge < d; };

  for (const m of L.mounds) block(m.x, m.z, m.r * 0.9);
  for (const q of L.ramps) block(q.x, q.z, Math.hypot(q.w, q.l) / 2);

  for (const road of L.roads) {
    if (road.type === 'city' || road.type === 'cityst' || road.type === 'bazar') continue;
    const r = makeRng(9001 + road.index * 131), hw = road.hw, sh = road.sh, hwy = road.type === 'highway';
    const list = (strips[road.id] = []);
    // ---- straw mats, with haystacks on the verge beside them
    for (const [a, b, dens] of STRAW[road.id] || []) {
      let s = a + r.range(2, 10);
      while (s < b - 6) {
        const len = r.range(9, 30) * (0.7 + 0.5 * dens), s1 = Math.min(b, s + len), side = r() < 0.76 ? -1 : 1;
        if (r() < dens && s1 - s > 6 && !onBridge(road, s, 1) && !onBridge(road, s1, 1) && !onMound(road, s, s1, side)) {
          // Never more than about half the carriageway, so there is always a lane.
          const reach = r.range(1.5, 3.1), mid = P.at(road, (s + s1) / 2, 0);
          const it = add({ k: 'strip', x: mid.x, z: mid.z, road: road.id, s0: s, s1, side, l0: hw + r.range(0.5, 1.1), l1: hw - reach, thick: r.range(0.09, 0.24), tone: r.pick([0, 0, 1, 2]), turn: r.range(0.9, 1.9) });
          list.push(it);
          if (r() < 0.32) { const o = -side, l = r.range(5, 11), q = r.range(s, Math.max(s, s1 - l)), w2 = Math.min(1.5, 2 * hw - reach - 3.5); if (w2 > 0.5) { const m2 = P.at(road, q + l / 2, 0); list.push(add({ k: 'strip', x: m2.x, z: m2.z, road: road.id, s0: q, s1: q + l, side: o, l0: hw + 0.9, l1: hw - w2, thick: 0.08, tone: 1, turn: r.range(0.9, 1.9) })); } }
          for (let q = s + 2; q < s1; q += r.range(5, 12)) if (r() < 0.62 * dens + 0.1) {
            const R = r.range(1.35, 2.15), long = r() < 0.3 ? r.range(1.5, 2.2) : r.range(0.95, 1.15), sd = r() < 0.8 ? side : -side, p = P.at(road, q, sd * (hw + 0.55 + R));
            if (open(p.x, p.z, R * Math.max(1, long * 0.75), 0.35, 0.15)) { add({ k: 'haystack', x: p.x, z: p.z, r: R, h: R * r.range(1.12, 1.5) + 0.35, long, rot: p.rot + r.range(-0.15, 0.15) }); block(p.x, p.z, R * Math.max(1, long)); L.reserve(p.x, p.z, R * 2.4, R * 2.4 * long, p.rot); }
          }
        }
        s = s1 + r.range(2, 16) / (0.4 + dens);
      }
    }
    // ---- leaning tin, tarps, heaps, washing, sheets of grain, parked vans
    const density = hwy ? 0.35 : road.type === 'bandh' || road.type === 'dirt' ? 1 : 0.6;
    for (let s = 14; s < road.length - 14; s += r.range(7, 17)) {
      if (r() > density || onBridge(road, s, 6)) continue;
      const side = r() < 0.5 ? -1 : 1, kind = r.weighted({ heap: 3, tarp: 1.6, wash: 2.2, grain: 1.7, van: 0.9, log: 1, pole: 2.4, leaning: 0.55, bricks: 1.4, bamboo: 0.6, sacks: 0.6 });
      const put = (rad, off, extra, edge = 0.25) => { const p = P.at(road, s, side * (hw + off)); if (!open(p.x, p.z, rad, edge, 0.25)) return null; block(p.x, p.z, rad); if (rad > 0.7) L.reserve(p.x, p.z, rad * 2, rad * 2, p.rot); return add({ x: p.x, z: p.z, rot: facing(p, side) + r.range(-0.12, 0.12), ...extra }); };
      if (kind === 'heap') { const R = r.range(0.9, 1.8); put(R, 0.35 + R, { k: 'heap', r: R, h: R * r.range(0.42, 0.6), mat: r.pick(['chips', 'chips', 'sand', 'soil']) }); }
      else if (kind === 'tarp') put(1.7, 2.2, { k: 'tarpHeap' });
      else if (kind === 'wash') put(1.6, sh + 0.7, { k: 'clothesline', w: r.range(3.4, 5.4) }, 0.5);
      else if (kind === 'grain') { const p = P.at(road, s, side * (hw - 0.55)); if (!clash(p.x, p.z, 1) && !joined(road, p.x, p.z, 3)) { block(p.x, p.z, 1.2); add({ k: 'grainSheet', x: p.x, z: p.z, rot: p.rot + Math.PI / 2 + r.range(-0.08, 0.08), w: r.range(1.3, 1.8), d: r.range(2, 3.2) }); } }
      else if (kind === 'van') put(1.2, 1.25, { k: 'cart' }) && 0;
      else if (kind === 'log') put(0.8, sh + 0.3, { k: 'log' });
      else if (kind === 'pole') put(0.2, sh * 0.8, { k: 'tallpole' });
      else if (kind === 'leaning') put(2.6, 2.9, { k: 'leaningTin' }, 0);
      else if (kind === 'bricks') put(1.2, 1.7, { k: 'brickStack', w: r.range(1.5, 2.8), tone: r() });
      else if (kind === 'bamboo') put(1.2, 2.2, { k: 'bambooRack' });
      else put(0.9, 1.4, { k: 'sackPile' });
    }
    // The big leaning sheet from the first video stands on the way out of the bazar.
    if (road.id === 'bandh1' || road.id === 'bandh2') for (const s of road.id === 'bandh1' ? [118, 236, 402] : [46]) { const p = P.at(road, s, -(hw + 2.7)); if (lotGap(p.x, p.z, 3) > 2.6) { add({ k: 'leaningTin', x: p.x, z: p.z, rot: facing(p, -1), w: 7.4, h: 2.8 }); block(p.x, p.z, 3.6); L.reserve(p.x, p.z, 8, 3, facing(p, -1)); } }

    // ---- guide posts, kerbs, dung strips
    if (!hwy) for (const side of [-1, 1]) {
      const chance = road.type === 'bandh' ? 0.26 : road.type === 'dirt' ? 0.5 : 0.56, runs = {};
      for (let s = 6; s < road.length - 5; s += r.range(4.15, 4.85)) {
        const p = P.at(road, s, side * (hw + sh * 0.74)), near = onBridge(road, s, 60);
        if (onBridge(road, s, 1.2) || (noise2(s / 85, road.index * 7 + side * 3, 77) < chance && !near) || r() < 0.045) continue;
        if (joined(road, p.x, p.z, 1.4) || clash(p.x, p.z, 0.25) || lotGap(p.x, p.z, 0.5) < 3.2 && !near || onMound(road, s, s, side)) continue;
        const far = P.at(road, s, side * (hw + sh + 4)); if (!near && road.type !== 'bandh' && p.y - terrain.gridHeight(far.x, far.z) < 0.7) continue;
        const k = key(p.x, p.z); if (!runs[k]) runs[k] = add({ k: 'posts', x: p.x, z: p.z, list: [] });
        runs[k].list.push({ x: p.x, z: p.z, seed: Math.floor(r() * 1e9), state: near ? 0 : r() < 0.05 ? 2 : r() < 0.04 ? 1 : 0 });
      }
      for (let s = 10; s < road.length - 24;) {
        const len = r.range(12, 34), m = P.at(road, s + len / 2, side * (hw + 5)), village = lotGap(m.x, m.z, 2) < 6, near = onBridge(road, s, 70) || onBridge(road, s + len, 70);
        if ((village ? r() < 0.4 : near || r() < 0.10) && !onBridge(road, s, 1) && !onBridge(road, s + len, 1) && road.type !== 'dirt' && !onMound(road, s, s + len, side)) { const e = P.at(road, s + len / 2, side * (hw + 1)); if (!joined(road, e.x, e.z, 3) && !joined(road, P.at(road, s, side * (hw + 1)).x, P.at(road, s, side * (hw + 1)).z, 3) && !joined(road, P.at(road, s + len, side * (hw + 1)).x, P.at(road, s + len, side * (hw + 1)).z, 3)) add({ k: 'kerb', x: e.x, z: e.z, road: road.id, s0: s, s1: s + len, lat: side * (hw + sh * 0.6) }); } else if (!village && r() < (road.type === 'bandh' ? 0.5 : 0.18) && !onBridge(road, s, 1) && !onBridge(road, s + len, 1)) {
          const a = s, b = s + r.range(6, len), e = P.at(road, (a + b) / 2, 0), mixed = list.some((q) => q.side === side && q.s0 < b && q.s1 > a); if (!mixed && !joined(road, e.x, e.z, 4)) add({ k: 'dungStrip', x: e.x, z: e.z, road: road.id, s0: a, s1: b, l0: side * (hw + 0.28), l1: side * (hw + sh * 0.95), cakes: r() < 0.4, mat: r() < 0.25 ? 'chaff' : 'dung' }); }
        s += len + r.range(0, 14);
      }
    }
    // ---- milestones
    for (let s = 230 + r.range(0, 60); s < road.length - 80; s += r.range(420, 560)) { const p = P.at(road, s, -(hw + sh * 0.7)); if (open(p.x, p.z, 0.3, 0.2)) { add({ k: 'milestone', x: p.x, z: p.z, rot: p.rot + Math.PI, face: `mile${r.int(0, 2)}` }); block(p.x, p.z, 0.4); } }
    // Warning boards ahead of speed breakers and bridges, on the left of whoever is coming.
    const board = (s, dir, id) => { if (s < 4 || s > road.length - 4) return; const p = P.at(road, s, -dir * (hw + sh * 0.85 + 0.3)); if (!clash(p.x, p.z, 0.5) && lotGap(p.x, p.z, 1) > 0.7 && !joined(road, p.x, p.z, 1)) { add({ k: 'sign', x: p.x, z: p.z, rot: p.rot + (dir > 0 ? Math.PI : 0), board: id }); block(p.x, p.z, 0.8); } };
    for (const b of road.bumps) { board(b.s - 16, 1, 'warn:bump'); board(b.s + 16, -1, 'warn:slow'); }
    for (const b of road.bridges) { board(b.s0 - 62, 1, 'warn:bridge'); board(b.s1 + 62, -1, 'warn:bridge'); }
    if (road.id === 'bandh1') { board(296, 1, 'warn:school'); board(366, -1, 'warn:school'); }
  }
  // Place names where settlements begin.
  for (const p of L.pois) {
    if (p.garage || ['shapla', 'newmarket', 'college', 'hospital', 'busstand'].includes(p.id)) continue;
    const road = L.road[p.road], d = Math.min(p.s, road.length - 5);
    for (const [s, dir] of [[Math.max(9, d - 46), 1], [Math.min(road.length - 9, d + 52), -1]]) { const q = P.at(road, s, -dir * (road.hw + road.sh * 0.85 + 0.5)); if (onBridge(road, s, 2) || clash(q.x, q.z, 0.6) || lotGap(q.x, q.z, 1) < 0.8 || joined(road, q.x, q.z, 1)) continue; add({ k: 'sign', x: q.x, z: q.z, rot: q.rot + (dir > 0 ? Math.PI : 0), board: `place:${p.id}`, big: true }); block(q.x, q.z, 1); }
  }
  { const p = P.at('hwyMid', 480, -(L.road.hwyMid.hw + 2.2)); add({ k: 'sign', x: p.x, z: p.z, rot: p.rot + Math.PI, board: 'place:city', big: true }); }
  L.mounds.forEach((m) => add({ k: 'mound', x: m.x, z: m.z, m }));
  L.ramps.forEach((q) => add({ k: 'ramp', x: q.x, z: q.z, q }));
  for (const lot of L.lots) if (lot.zone === 'village' || lot.zone === 'kiln') planLot(P, lot);
  return { items, strips, P };
}

// ------------------------------------------------------------------ straw on the road
const TONES = [['#ffffff', '#f8eed6', '#e8dabc', '#fffdf2'], ['#f2e6ca', '#dccba6', '#fff8e4', '#cbb892'], ['#e0d0ae', '#c8b48e', '#f0e2c4', '#fff4dc']];
/** Where the mat ends towards the middle of the road at a distance s, in metres from the centre line. */
function inner(it, s) {
  const e = Math.min(s - it.s0, it.s1 - s), end = Math.sqrt(clamp(e / 2.6, 0, 1)), w = (it.l0 - it.l1) * (0.72 + 0.62 * (noise2(s * 0.42 + it.seed % 991, it.side * 5, 12) - 0.12) + 0.26 * (noise2(s * 1.5, it.seed % 77, 13) - 0.5)) * end;
  return it.l0 - Math.min(w, it.l0 - it.l1 + 0.35);
}
export function strip(E, it, r) {
  const { M: G, C } = E, len = it.s1 - it.s0, n = Math.max(4, Math.round(len / (E.q.mobile ? 1.1 : 0.75))), nv = 7, sd = it.side, tones = TONES[it.tone], ca = Math.cos(it.turn), sa = Math.sin(it.turn), p = {};
  const lump = (s, lat) => 0.35 + 0.95 * noise2(s * 0.9 + it.seed % 313, lat * 1.4, 21) + 0.35 * noise2(s * 2.6, lat * 3.2 + it.seed % 101, 22);
  const at = (u, v) => { const s = it.s0 + u * len, lat = lerp(it.l0, inner(it, s), v), e = Math.min(1, v * 5) * smooth(1, 0.55, v), end = smooth(0, 1.6, Math.min(s - it.s0, it.s1 - s)); E.along(it.road, s, sd * lat, p); return [p.x, E.h(p.x, p.z) + 0.046 + it.thick * lump(s, lat) * e * end, p.z]; };
  G.sheet(K.straw, n, nv, at, (u, v) => { const k = noise2(u * len * 0.8 + it.seed % 57, v * 3, 31); return tint(tones[k < 0.36 ? 1 : k < 0.62 ? 0 : k < 0.8 ? 2 : 3], 0.86 + 0.3 * noise2(u * len * 2.1, v * 7, 32)); }, {
    flip: sd < 0, up: 0.25,
    uv: (u, v) => { const s = u * len, l = lerp(it.l0, inner(it, it.s0 + s), v), a = s + (noise2(s * 0.5, l * 0.5, 41) - 0.5) * 0.9, b = l + (noise2(s * 0.5 + 9, l * 0.5, 42) - 0.5) * 0.9; return [(a * ca - b * sa) / 1.5, (a * sa + b * ca) / 1.5]; },
    par: (u, v) => { const s = it.s0 + u * len, e = Math.min(s - it.s0, it.s1 - s); return Math.max(smooth(0.58, 1, v) * 1.12, smooth(0.16, 0, v) * 1.05, smooth(1.6, 0.05, e) * 1.12); },
  });
  if (!E.near) return;
  // Shaggy tufts over the mat, then single stalks thinning out across the road.
  const area = len * (it.l0 - it.l1) * 0.8, dens = E.q.mobile ? 2.6 : 6.5, q = {}, tan = (s) => E.along(it.road, s, 0, q).rot;
  for (let i = 0; i < area * dens; i++) { const s = it.s0 + 0.3 + r() * (len - 0.6), v = Math.pow(r(), 0.85), lat = lerp(it.l0, inner(it, s), v * 1.03); E.along(it.road, s, sd * lat, p); const w = noise2(s * 0.8, lat, 51); tuft(E, p.x, p.z, r, tones[w < 0.35 ? 1 : w < 0.6 ? 0 : w < 0.82 ? 3 : 2], it.thick * lump(s, lat) * Math.min(1, v * 5) * smooth(1, 0.55, v), v > 0.86, tan(s) - sd * (Math.PI / 2 - it.turn) + (w - 0.5) * 2.2); }
  const loose = len * (E.q.mobile ? 1.6 : 4.5);
  for (let i = 0; i < loose; i++) { const s = it.s0 - 1.5 + r() * (len + 3), lat = inner(it, clamp(s, it.s0 + 0.4, it.s1 - 0.4)) - Math.pow(r(), 1.8) * 2.3 + 0.1; E.along(it.road, s, sd * lat, p); tuft(E, p.x, p.z, r, r.pick(tones), 0, true); }
  // Trampled chaff around it.
  for (let i = 0; i < len / 2.2; i++) { const s = it.s0 + r() * len, lat = inner(it, s) - r.range(-0.6, 0.9); E.along(it.road, s, sd * lat, p); chaff(E, p.x, p.z, r.range(0.7, 1.4), r, '#fff4dc'); }
}

/** Trodden chaff: a flat patch that thins out all round. */
export function chaff(E, x, z, R, r, col, y = null) {
  const C = E.C, o = r() * 3, a = r() * TAU, c = Math.cos(a), s = Math.sin(a), k = r.range(0.7, 1.15); if (!E.near) return;
  C.sheet(K.crumbs, 8, 2, (u, v) => { const t = u * TAU, q = R * v * (1 + 0.25 * Math.sin(t * 3 + o)), px = x + Math.cos(t) * q, pz = z + Math.sin(t) * q; return [px, y ?? E.h(px, pz) + 0.043, pz]; }, tint(col, k), { up: 1, uv: (u, v, p) => { const dx = p[0] - x, dz = p[2] - z; return [o + (dx * c - dz * s) * 0.75, o + (dx * s + dz * c) * 0.75]; }, par: (u, v) => 0.05 + 0.95 * v * v });
}

// ------------------------------------------------------------------ guide posts
export function posts(E, it) {
  const { N, X } = E;
  it.list.forEach((q, i) => {
    const r = makeRng(q.seed), y = E.h(q.x, q.z), lx = r.gauss() * 0.035, lz = r.gauss() * 0.035, h = r.range(0.84, 0.95), c = tint(r.pick(['#fff', '#f2ede0', '#e6e0d2', '#f7f3ea']), r.range(0.85, 1.05)), ry = r() * 6;
    N.push(q.x, y, q.z, ry, lx, lz); X.push(q.x, y, q.z, ry, lx, lz); N.gy = X.gy = y - 0.45;
    const body = q.state === 2 ? 0 : 1;
    if (body) {
      const m = N.mark(), mx = X.mark();
      if (q.state === 1) { N.lathe(T.concrete, 0, -0.3, 0, [[0.078, 0], [0.076, 0.6], [0.05, 0.66], [0, 0.64]], 9, c); N.push(0.01, 0.4, 0, 0, 0.05, -0.07); N.lathe(T.concrete, 0, 0, 0, [[0, 0.05], [0.055, 0.02], [0.075, 0.07], [0.075, h - 0.45], [0.066, h - 0.41], [0, h - 0.4]], 9, c); N.pop(); for (const a of [0, 1.6, 3.1, 4.7]) N.bar(T.rust, [Math.cos(a) * 0.04, 0.28, Math.sin(a) * 0.04], [Math.cos(a) * 0.045, 0.52, Math.sin(a) * 0.045], 0.006, 4, '#b98a68'); } else N.lathe(T.concrete, 0, -0.3, 0, [[0.077, 0], [0.075, h + 0.275], [0.064, h + 0.3], [0, h + 0.303]], E.q.mobile ? 6 : 8, c);
      X.bar(T.concrete, [0, -0.3, 0], [0, h, 0], 0.076, 5, c, 0.075, true);
      const a = N.since(m), b = X.since(mx);
      E.brk({ x: q.x, z: q.z, r: 0.085, y0: y - 0.5, y1: y + h, mat: 'concrete', breakable: 900 }, it, [a, E.farRange(it, b, i)], (info) => E.toss('post', q.x, y + 0.22, q.z, info, 34, true), i, { name: 'stump', x: q.x, y, z: q.z, rot: ry });
    } else { E.remains({ name: 'stump', x: q.x, y, z: q.z, rot: ry }); E.loose('post', q.x + 0.35, E.h(q.x + 0.35, q.z + 0.2) + 0.03, q.z + 0.2, 0, { hx: 0.075, hy: 0.31, hz: 0.075, mass: 30, mat: 'concrete', lying: r() * 6 }); }
    N.pop(); X.pop();
  });
}

/** Low cast kerb in short lengths, some of them sunk or missing. */
export function kerb(E, it, r) {
  const n = Math.max(1, Math.round((it.s1 - it.s0) / 3.1)), step = (it.s1 - it.s0) / n, p = {}, F = E.S;
  for (let i = 0; i < n; i++) {
    if (r() < 0.06) continue;
    const a = it.s0 + i * step + 0.03, b = a + step - 0.06, dy = (r() - 0.5) * 0.05, dl = (r() - 0.5) * 0.05, fr = [];
    for (let k = 0; k <= 2; k++) { const s = lerp(a, b, k / 2), rd = E.along(it.road, s, it.lat + dl, p); fr.push({ x: rd.x, y: E.h(rd.x, rd.z) + dy, z: rd.z, rx: -rd.tz, rz: rd.tx }); }
    F.gy = fr[0].y; F.sweep(T.concrete, fr, [[-0.12, -0.2], [-0.11, 0.13], [-0.085, 0.16], [0.085, 0.16], [0.11, 0.13], [0.12, -0.2]], tint(r.pick(['#fff', '#f2ecdc', '#e8e2d2']), r.range(0.85, 1.05)));
  }
}

// ------------------------------------------------------------------ mounds and ramps you can launch from
export function mound(E, it) {
  const { m } = it, F = E.F, L = { sand: T.sand, soil: T.mud, clay: T.mud }[m.kind], col = { sand: '#fff', soil: '#c8a480', clay: '#d8b89c' }[m.kind], rings = 15, seg = E.q.mobile ? 26 : 40, ex = E.ctx.layout.extraHeight;
  // Same height function as the physics, so the wheels touch what you see. Heaps that run into each other simply cross.
  const own = (d) => m.h * (d < 0.25 ? 1 - d * d * 1.6 : 1.2 * (1 - d) * (1 - 0.12 * (1 - d))), D = (v) => (v < 0.2 ? v * 1.25 : 0.25 + ((v - 0.2) / 0.8) * 0.75);
  F.gy = -1e4;
  F.sheet(L, seg, rings, (u, v) => { const a = u * TAU, d = Math.min(1, D(v)), x = m.x + Math.cos(a) * d * m.r, z = m.z + Math.sin(a) * d * m.r; return [x, E.h(x, z) - ex(x, z) + own(d) + 0.02 - (v > 0.995 ? 0.07 : 0), z]; }, (u, v) => tint(col, 0.86 + 0.22 * noise2(Math.cos(u * TAU) * v * 4, Math.sin(u * TAU) * v * 4, 61)), { uv: (u, v) => [u * 15, D(v) * m.r] });
  // Spilt sand and trodden bits round the foot.
  const r = makeRng(it.seed);
  for (let i = 0; i < 26; i++) { const a = r() * TAU, q = m.r * r.range(0.82, 1.2), x = m.x + Math.cos(a) * q, z = m.z + Math.sin(a) * q; chaff(E, x, z, r.range(0.6, 1.2), r, m.kind === 'sand' ? '#fbf6ea' : '#c8a078'); }
}

export function ramp(E, it, r) {
  const { q } = it, { F, N, C, X } = E, c = Math.cos(q.rot), s = Math.sin(q.rot), W = q.w / 2, H = q.l / 2, big = q.h > 4;
  const wp = (lx, lz) => [q.x + lx * c + lz * s, q.z - lx * s + lz * c];
  // Exactly the height the wheels feel, sampled just inside the edges.
  const top = (lx, lz) => { const [x, z] = wp(clamp(lx, -W + 0.02, W - 0.02), clamp(lz, -H + 0.02, H - 0.02)); return E.h(x, z); };
  const base = (lx, lz) => { const [x, z] = wp(lx, lz); return E.h(x, z) - E.ctx.layout.extraHeight(x, z); };
  const pt = (lx, lz, y) => { const [x, z] = wp(lx, lz); return [x, y, z]; }, n = Math.round(q.l / 0.235);
  F.gy = N.gy = -1e4;
  X.quad(T.plank, pt(-W, -H, top(-W, -H)), pt(-W, H, top(-W, H)), pt(W, H, top(W, H)), pt(W, -H, top(W, -H)), '#e0d4c0', [0, 0, q.l, q.w]); // stand-in from afar
  for (let i = 0; i < n; i++) {
    const a = -H + (i * q.l) / n + 0.006, b = -H + ((i + 1) * q.l) / n - 0.006, o = (r() - 0.5) * 0.16, l = -W - 0.05 + o * 0.5, rr = W + 0.05 + o * 0.5, col = tint(r.pick(['#d8c8ac', '#c2ad8c', '#e2d4bc', '#a89478', '#b8a488']), r.range(0.8, 1.08)), y = (x, z) => top(x, z) + 0.004;
    const P = [pt(l, b, y(l, b)), pt(rr, b, y(rr, b)), pt(rr, a, y(rr, a)), pt(l, a, y(l, a))], dn = (p) => [p[0], p[1] - 0.05, p[2]], u = r() * 2, uv = [u, u, u + 0.23, u + q.w];
    N.quad(T.beam, P[1], P[2], P[3], P[0], col, uv); N.quad(T.beam, dn(P[0]), dn(P[1]), P[1], P[0], col); N.quad(T.beam, dn(P[2]), dn(P[3]), P[3], P[2], col); N.quad(T.beam, dn(P[1]), dn(P[2]), P[2], P[1], col); N.quad(T.beam, dn(P[3]), dn(P[0]), P[0], P[3], col);
  }
  // Stringers, posts and cross-bracing.
  const rows = big ? 7 : 4, cols = big ? 4 : 3, wood = ['#a8947a', '#b8a488', '#947f64'];
  for (let j = 0; j < cols; j++) { const x = lerp(-W + 0.15, W - 0.15, j / (cols - 1)); for (let i = 0; i < 4; i++) { const a = lerp(-H + 0.1, H - 0.1, i / 4), b = lerp(-H + 0.1, H - 0.1, (i + 1) / 4); F.beam(T.beam, pt(x, a, top(x, a) - 0.13), pt(x, b, top(x, b) - 0.13), 0.09, 0.16, wood[j % 3], [0, 1, 0], false); } }
  for (let i = 1; i <= rows; i++) {
    const z = lerp(-H, H - 0.12, i / rows), ps = [];
    for (let j = 0; j < cols; j++) { const x = lerp(-W + 0.15, W - 0.15, j / (cols - 1)), g = base(x, z), t = top(x, z) - 0.2; ps.push([x, g, t]); if (t - g > 0.12) F.bar(j % 2 ? T.bamboo : T.beam, pt(x, z, g - 0.4), pt(x, z, t), 0.07, 6, wood[(i + j) % 3]); }
    const a = ps[0], b = ps[cols - 1], hgt = a[2] - a[1]; if (hgt > 0.7) { N.beam(T.beam, pt(a[0], z, a[1] + 0.15), pt(b[0], z, b[2] - 0.05), 0.09, 0.035, wood[0], [s, 0, c]); N.beam(T.beam, pt(b[0], z + 0.05, b[1] + 0.15), pt(a[0], z + 0.05, a[2] - 0.05), 0.09, 0.035, wood[1], [s, 0, c]); if (hgt > 2.4) F.beam(T.beam, pt(a[0], z, a[1] + hgt * 0.5), pt(b[0], z, b[1] + hgt * 0.5), 0.1, 0.05, wood[2], [s, 0, c]); }
    if (i > 1) for (const x of [-W + 0.1, W - 0.1]) { const z0 = lerp(-H, H - 0.12, (i - 1) / rows), t = top(x, z) - 0.25, g = base(x, z0) + 0.1; if (t - g > 0.5) N.beam(T.beam, pt(x, z0, g), pt(x, z, t), 0.035, 0.09, wood[i % 3]); }
  }
  // Painted arrows and a striped board at the lip.
  const R = E.r('arrow'), k = big ? 3 : 2; for (let i = 0; i < k; i++) { const z = lerp(-H + 1.6, H - 1.6, k > 1 ? i / (k - 1) : 0.5), a = 1.05, w = q.w * 0.24, y = (x, zz) => top(x, zz) + 0.022; C.par = 1; C.quad(K.atlas, pt(w, z - a, y(w, z - a)), pt(-w, z - a, y(-w, z - a)), pt(-w, z + a, y(-w, z + a)), pt(w, z + a, y(w, z + a)), '#e8e0c8', R); C.par = 0; }
  const z = H + 0.03, t0 = top(-W, H), t1 = top(W, H), hz = E.r('hazard'); F.quad(T.atlas, pt(-W, z, t0 - 0.4), pt(W, z, t1 - 0.4), pt(W, z, t1 - 0.02), pt(-W, z, t0 - 0.02), '#fff', hz);
  F.quad(T.beam, pt(W, z - 0.05, t1 - 0.4), pt(-W, z - 0.05, t0 - 0.4), pt(-W, z - 0.05, t0 - 0.02), pt(W, z - 0.05, t1 - 0.02), '#8c7a62');
  for (const e of [-1, 1]) { const x = e * (W + 0.12), y = base(x, -H); N.bar(T.bamboo, pt(x, -H, y - 0.2), pt(x, -H, y + 1.9), 0.035, 6, '#fff', 0.03, true); N.sheet(T.cloth, 3, 2, (u, v) => pt(x + u * 0.5 * e, -H, y + 1.45 + v * 0.4 - u * 0.08), e > 0 ? '#c23a2c' : '#e0b83a', { uv: (u, v) => [u * 0.5, v * 0.4], two: true, sway: (u) => u * 0.8 }); }
  // (The solid core that stops you at the back and sides comes from the physics.)
}

// ------------------------------------------------------------------ signs
export function sign(E, it, r) {
  const { x, z, rot } = it, g = E.h(x, z), w = it.big ? 1.5 : 0.75, h = it.big ? 0.6 : 0.5, y = it.big ? 1.75 : 1.65, { F, N, X } = E, lean = r.gauss() * 0.03, tilt = r.gauss() * 0.02;
  for (const B of [F, N, X]) { B.push(x, g, z, rot, lean, tilt); B.gy = g; } const mf = F.mark(), mn = N.mark();
  F.quad(T.atlas, [-w / 2, y, 0.03], [w / 2, y, 0.03], [w / 2, y + h, 0.03], [-w / 2, y + h, 0.03], '#fff', E.r(it.board)); F.quad(T.metal, [w / 2, y, 0.015], [-w / 2, y, 0.015], [-w / 2, y + h, 0.015], [w / 2, y + h, 0.015], '#a8a49a');
  for (const s of it.big ? [-0.36, 0.36] : [0]) N.box(T.metal, s * w, (y + h) / 2 - 0.2, 0, 0.05, y + h + 0.4, 0.035, '#c8c2b4', 'xXZz');
  const a = F.since(mf), b = N.since(mn); for (const B of [F, N, X]) B.pop();
  E.brk({ x, z, hx: it.big ? 0.6 : 0.06, hz: 0.06, rot, y0: g - 0.5, y1: g + y + h, mat: 'metal', breakable: 700 }, it, [b, E.farRange(it, a)], (info) => E.ctx.fx?.debris({ pos: info.point, vel: info.vel, mat: 'metal', count: 12 }));
}
export function milestone(E, it) {
  const { x, z, rot } = it, g = E.h(x, z), N = E.N; N.push(x, g, z, rot, 0.03); N.gy = g; const m = N.mark();
  N.box(T.concrete, 0, 0.18, 0, 0.36, 0.7, 0.16, '#efe9da', 'xXz'); N.quad(T.atlas, [-0.18, -0.17, 0.08], [0.18, -0.17, 0.08], [0.18, 0.53, 0.08], [-0.18, 0.53, 0.08], '#fff', E.r(it.face));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI, b = ((i + 1) / 6) * Math.PI, p = (t, zz) => [Math.cos(t) * 0.18, 0.53 + Math.sin(t) * 0.14, zz]; N.quad(T.concrete, p(a, 0.08), p(a, -0.08), p(b, -0.08), p(b, 0.08), '#d9b83a'); N.tri3(T.concrete, [0, 0.53, 0.08], p(a, 0.08), p(b, 0.08), '#d9b83a'); }
  const rg = N.since(m); N.pop(); E.brk({ x, z, hx: 0.18, hz: 0.08, rot, y0: g - 0.4, y1: g + 0.66, mat: 'concrete', breakable: 1500 }, it, [rg]);
}
/** Single tall bamboo with a few stubs of twig, like the ones along the video's road. */
export function tallpole(E, it, r) { const { x, z } = it, g = E.h(x, z), h = r.range(4.5, 7.5), lx = r.gauss() * 0.3, lz = r.gauss() * 0.3, N = E.N, m = N.mark(); N.gy = g; const p = (t) => [x + lx * t * t, g - 0.3 + h * t, z + lz * t * t]; for (let i = 0; i < 4; i++) N.bar(T.bamboo, p(i / 4), p((i + 1) / 4), lerp(0.034, 0.014, i / 4), 6, '#e6dcc0', lerp(0.034, 0.014, (i + 1) / 4)); for (let i = 0; i < 7; i++) { const q = p(r.range(0.35, 0.95)), a = r() * TAU; N.bar(T.bamboo, q, [q[0] + Math.cos(a) * 0.16, q[1] + 0.12, q[2] + Math.sin(a) * 0.16], 0.006, 3, '#c8b890'); } E.brk({ x, z, r: 0.06, y0: g - 0.3, y1: g + 2, mat: 'bamboo', breakable: 250 }, it, [N.since(m)], (info) => E.toss('pole', x, g + 1.2, z, info, 9)); }
