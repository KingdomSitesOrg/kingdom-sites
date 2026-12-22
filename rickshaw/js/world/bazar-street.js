// Everything between the shop fronts: poles with their tangle of cables, tarps
// and bunting stretched across the street, strings of bulbs, banners, carts,
// people selling from mats, parked vans and the litter on the ground.

import { hash, makeRng } from '../core/util.js';
import { dim } from './bazar-kit.js';
import { basketOf, plastic } from './bazar-goods.js';
import { TARPS, canopy, openSacks, sackStack, vanCart } from './bazar-parts.js';
import { matVendor, pickStall, stall } from './bazar-places.js';
import { VEG, FRUIT } from './bazar-shops.js';
import { CHUNK } from './chunks.js';
import { HALF } from './layout.js';

export const cellKey = (x, z) => Math.floor((x + HALF) / CHUNK) * 1000 + Math.floor((z + HALF) / CHUNK);

/**
 * Decides once, for the whole bazar, what stands where. Returns two maps from
 * chunk key to lists: `items` (built into the chunk) and `props` (loose things
 * that can be knocked about).
 */
export function planStreet(ctx) {
  const { layout: L, terrain: T, q } = ctx, items = new Map(), props = new Map(), o = {}, B = L.road.bazarSt;
  // Wheels and mats need level ground: nothing is set down on the side of an embankment.
  const level = (x, z) => { let lo = 1e9, hi = -1e9; for (const [a, b] of [[1.2, 1.2], [-1.2, 1.2], [1.2, -1.2], [-1.2, -1.2]]) { const y = T.height(x + a, z + b); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo < 0.17; };
  const put = (map, it) => { if ((it.type === 'cart' || it.type === 'mat' || it.type === 'pile') && !level(it.x, it.z)) return it; const k = cellKey(it.x, it.z); let a = map.get(k); if (!a) map.set(k, (a = [])); a.push(it); return it; };
  const P = (road, s, lat) => { const p = L.along(road, s, lat, o); return { x: p.x, z: p.z, y: T.height(p.x, p.z), rot: p.rot, tx: p.tx, tz: p.tz }; };
  const shops = (x, z, r) => L.lotsNear(x, z, r, (l) => l.zone === 'bazar');
  const loose = (rng, x, z) => {
    const id = rng.weighted({ crate: 5, caret: 3, basket: 5, stool: 3, jerry: 1.5, bucket: 2, chair: 1.2, sackPlain: 1.5, drum: 0.7, tyre: 0.5 }), n = id === 'crate' || id === 'caret' ? 1 + Math.floor(rng() * 2.4) : 1, rot = rng() * 6.283;
    for (let i = 0; i < n; i++) put(props, { id, x: x + (rng() - 0.5) * 0.04, z: z + (rng() - 0.5) * 0.04, y: T.height(x, z) + i * 0.302, rot: rot + rng() * 0.2, tint: id === 'crate' || id === 'tyre' ? null : id === 'basket' ? dim('#c9b48c', 0.8 + rng() * 0.3) : id === 'sackPlain' ? dim('#b89a6a', 0.8 + rng() * 0.3) : plastic(rng) });
  };

  // ---------------------------------------------------------------- both edges of every street with shops
  const L2 = (id) => L.road[id].length, streets = [['bazarSt', 12, B.length - 8], ['hwyMid', 12, 300], ['hwyWest', L2('hwyWest') - 240, L2('hwyWest') - 12], ['north2', L2('north2') - 130, L2('north2') - 12], ['bandh1', 9, 88], ['west1', 9, 108]];
  for (const [id, s0, s1] of streets) {
    const road = L.road[id], hwy = road.type === 'highway', main = id === 'bazarSt', lat0 = main ? 4.45 : hwy ? 8.0 : road.hw + 1.25;
    for (const side of [-1, 1]) {
      const rng = makeRng(road.index * 971 + side * 37 + 5);
      for (let s = s0 + rng() * 3; s < s1;) {
        const p = P(road, s, side * lat0), front = P(road, s, side * (road.hw + (hwy ? 6.5 : 3.6))), near = shops(front.x, front.z, 6.5), big = near.find((l) => l.kind !== 'shop' && l.kind !== 'shop2' && l.kind !== 'teastall');
        const face = p.rot + (side > 0 ? -Math.PI / 2 : Math.PI / 2); // towards the road
        if (!near.length || (big && Math.abs(big.s - s) < big.w / 2 && (big.kind !== 'mosque' || Math.abs(big.s - s) < 6))) { s += 5; continue; }
        const r = rng(), seed = Math.floor(rng() * 1e9);
        if (r < (main ? 0.30 : 0.22)) { put(items, { ...p, type: 'cart', rot: p.rot + (side < 0 ? 0 : Math.PI) + (rng() - 0.5) * 0.12, load: rng.pick(['sacks', 'veg', 'veg', 'bananas', 'pots', 'none']), seed }); s += 4.4; }
        else if (r < (main ? 0.56 : 0.40)) { put(items, { ...p, type: 'mat', kind: rng.pick(['fruit', 'veg', 'veg', 'greens', 'fish']), rot: face + (rng() - 0.5) * 0.15, seed }); s += 3.4; }
        else if (r < (main ? 0.78 : 0.66)) { put(items, { ...p, type: 'pile', rot: face, seed }); s += 3; }
        else if (r < 0.95 && rng() < 0.4 + q.clutter * 0.6) { const n = 1 + Math.floor(rng() * 3); for (let i = 0; i < n; i++) { const e = P(road, s + i * 0.75, side * (lat0 - 0.5 + rng() * 0.9)); loose(rng, e.x, e.z); } s += 2.6; }
        else s += 2.4;
        s += rng() * (main ? 1.3 : 4);
      }
      // Litter, oil and wheel marks.
      for (let s = s0; s < s1; s += 4.5 / Math.max(0.5, q.clutter)) put(items, { ...P(road, s + rng() * 3, side * (main ? 2.2 + rng() * 3.6 : lat0 - 1.6 + rng() * 2.6)), type: 'litter', seed: Math.floor(rng() * 1e9), main });
    }
  }

  // ---------------------------------------------------------------- hawkers and luggage at the bus stand
  { const l = L.lots.find((e) => e.kind === 'busstand'), rng = makeRng(515); if (l) { const c = Math.cos(l.rot), s = Math.sin(l.rot), at = (x, z) => { const X = l.x + x * c + z * s, Z = l.z - x * s + z * c; return { x: X, z: Z, y: T.height(X, Z), seed: Math.floor(rng() * 1e9) }; };
    for (const [x, z, type, o] of [[-19, 9.6, 'mat', { kind: 'fruit' }], [-15.8, 9.8, 'mat', { kind: 'veg' }], [-11.5, 9.9, 'stall', { of: 'muri' }], [-5.5, 9.8, 'cart', { load: 'bananas', turn: 1.6 }], [9, 9.8, 'stall', { of: 'cane' }], [14.5, 9.6, 'mat', { kind: 'fruit' }], [18.6, 5, 'cart', { load: 'none', turn: 0.2 }], [20.4, 4.6, 'cart', { load: 'sacks', turn: 0.1 }], [-20.8, 1, 'pile', {}], [0.6, -7.6, 'pile', {}], [1.0, -4.6, 'mat', { kind: 'veg' }], [19, -5, 'stall', { of: 'fruit', turn: -1.57 }]]) put(items, { ...at(x, z), ...o, type, rot: l.rot + (o.turn || 0) });
    for (let i = 0; i < 9; i++) { const e = at(-19 + rng() * 38, -3.6 + rng() * 2); loose(rng, e.x, e.z); } } }

  // ---------------------------------------------------------------- vendors on both sides of the way in, behind the arch
  { const l = L.lots.find((e) => e.kind === 'haatgate'), rng = makeRng(2207); if (l) { const c = Math.cos(l.rot), s = Math.sin(l.rot), at = (x, z) => { const X = l.x + x * c + z * s, Z = l.z - x * s + z * c; return { x: X, z: Z, y: T.height(X, Z), seed: Math.floor(rng() * 1e9) }; };
    for (const e of [-1, 1]) for (let z = 6.5; z > -20; z -= 3.3 + rng() * 0.9) { const k = rng(), x = e * (6 + rng() * 0.7), rot = l.rot - e * Math.PI / 2 + (rng() - 0.5) * 0.2; if (k < 0.5) put(items, { ...at(x, z), type: 'mat', kind: rng.pick(['veg', 'fruit', 'greens', 'veg', 'fish']), rot }); else if (k < 0.72) { put(items, { ...at(x + e * 1.2, z - 0.6), type: 'stall', rot }); z -= 1.6; } else if (k < 0.86) put(items, { ...at(x, z), type: 'pile', rot }); else { put(items, { ...at(x, z - 0.4), type: 'cart', load: rng.pick(['bananas', 'veg', 'pots']), rot: l.rot + (rng() - 0.5) * 0.2 }); z -= 0.8; } }
    for (const z of [3, -5, -13]) put(items, { ...at(0, z), type: z === -5 ? 'lights' : 'bunting', rot: l.rot, zig: (rng() - 0.5) * 5, posts: true });
    for (let i = 0; i < 14; i++) put(items, { ...at((rng() - 0.5) * 13, 8 - rng() * 28), type: 'litter', rot: rng() * 6, haat: true }); } }

  // ---------------------------------------------------------------- the haat: a second market on the ground between the stalls
  { const h = L.haat, rng = makeRng(4711), x0 = h.x - h.w / 2, z0 = h.z - h.d / 2, stalls = L.lotsNear(h.x, h.z, 80, (e) => e.haat), place = (x, z, o) => put(items, { x, z, y: T.height(x, z), seed: Math.floor(rng() * 1e9), ...o }), rows = [];
    for (let r = 0; r < 7; r++) rows.push(z0 + 8 + r * 13.2);
    const clear = (x, z) => !stalls.some((l) => Math.abs(l.x - x) < 3.6 && Math.abs(l.z - z) < 2.2);
    // An extra row of stalls down the wide middle.
    for (let c = 0; c < 8; c++) if (rng() < 0.9) place(x0 + 10 + c * 8.3 + rng(), rows[3] + (rng() - 0.5), { type: 'stall', rot: rng() < 0.5 ? 0 : Math.PI });
    // Two lines of mats in every aisle; the way between them stays six metres wide.
    for (let r = 0; r < 6; r++) for (const side of [1, -1]) {
      const z = side > 0 ? rows[r] + 3.05 : rows[r + 1] - 3.05;
      for (let x = x0 + 3 + rng() * 2; x < x0 + h.w - 2;) {
        const k = rng(); if (k < 0.12) { x += 1.2 + rng() * 1.6; continue; }
        const zz = z + (rng() - 0.5) * 0.4, rot = (side > 0 ? 0 : Math.PI) + (rng() - 0.5) * 0.24;
        if (k < 0.66) { place(x + 1.2, zz, { type: 'mat', kind: rng.pick(['veg', 'veg', 'fruit', 'greens', 'fish', 'veg']), rot }); x += 2.55 + rng() * 0.6; }
        else if (k < 0.86) { place(x + 1, zz, { type: 'pile', rot }); x += 2.3 + rng() * 0.8; }
        else if (k < 0.93 && q.clutter > 0.4) { loose(rng, x, zz); x += 1.4; }
        else { place(x + 1.7, zz, { type: 'cart', load: rng.pick(['sacks', 'veg', 'bananas', 'pots']), rot: (rng() < 0.5 ? 1 : -1) * Math.PI / 2 + (rng() - 0.5) * 0.2 }); x += 4; }
      }
    }
    // Tarps stretched over the aisles from stall to stall.
    for (let r = 0; r < 6; r++) for (let x = x0 + 5 + rng() * 6; x < x0 + h.w - 5;) { const l = 5 + rng() * 4; if (rng() < 0.55) place(x + l / 2, (rows[r] + rows[r + 1]) / 2 + (rng() - 0.5) * 0.4, { type: 'tarp', len: l, half: 4.25, rot: Math.PI / 2 }); x += l + 2 + rng() * 9; }
    // Sacks and crates fill the gaps between neighbouring stalls.
    for (const l of stalls) { const x = l.x + 4.1; if (rng() < 0.55 && x < x0 + h.w - 2 && clear(x, l.z)) place(x, l.z + (rng() - 0.5), { type: 'pile', rot: l.rot + rng() * 0.4 }); }
    for (let k = 0; k < 150 * Math.max(0.5, q.clutter); k++) place(x0 + rng() * h.w, z0 + rng() * h.d, { type: 'litter', rot: rng() * 6, haat: true });
    // Bunting and bulbs over the aisles, tied to bamboo.
    for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) { const x = x0 + 9 + c * 20 + rng() * 5, z = (rows[r] + rows[r + 1]) / 2; place(x, z, { type: rng() < 0.55 ? 'lights' : 'bunting', rot: Math.PI / 2, zig: (rng() - 0.5) * 9, posts: true }); } }

  // ---------------------------------------------------------------- poles of the bazar street, set between two shops
  const poles = [], row = { '-1': [], 1: [] };
  for (const l of L.lots) if (l.road === 'bazarSt' && l.zone === 'bazar') row[l.side].push(l);
  for (const k in row) row[k].sort((a, b) => a.s - b.s);
  const gapAt = (side, s) => { let best = s, bd = 9; const r = row[side]; for (let i = 0; i < r.length - 1; i++) { const g = (r[i].s + r[i].w / 2 + r[i + 1].s - r[i + 1].w / 2) / 2, e = Math.abs(g - s); if (e < bd) { bd = e; best = g; } } return best; };
  for (const [side, step, first] of [[1, 27, 16], [-1, 44, 34]]) { let prev = null, i = 0; for (let s = first; s < B.length - 4; s += step, i++) { const sg = gapAt(side, s), p = P('bazarSt', sg, side * 5.95), e = put(items, { ...p, type: 'pole', s: sg, side, i, seed: 900 + poles.length, wood: hash(i, side, 3) < 0.4, trans: side > 0 && (i === 0 || i === 5), next: null }); e.h = 8.3 + hash(i, side) * 0.8; if (prev) prev.next = e; prev = e; poles.push(e); } }
  // Wires that cross to the other side.
  for (const p of poles) if (p.side < 0) { let b = null, bd = 1e9; for (const r of poles) if (r.side > 0) { const d = Math.hypot(r.x - p.x, r.z - p.z); if (d < bd) { bd = d; b = r; } } p.cross = b; }

  // ---------------------------------------------------------------- overhead
  { const rng = makeRng(88), len = B.length; let s = 27;
    while (s < len - 18) { // tarps
      const l = 4.5 + rng() * 4.5, f = P('bazarSt', s + l / 2, 0); if (rng() < 0.62) put(items, { ...f, type: 'tarp', len: l, seed: Math.floor(rng() * 1e9), s: s + l / 2 }); s += l + 3 + rng() * 13;
    }
    for (s = 12; s < len - 10; s += 13 + rng() * 6) put(items, { ...P('bazarSt', s, 0), type: 'bunting', zig: 7 + rng() * 5, seed: Math.floor(rng() * 1e9) });
    for (s = 16; s < len - 12; s += 15) put(items, { ...P('bazarSt', s + rng() * 3, 0), type: 'lights', zig: (rng() - 0.5) * 12, seed: Math.floor(rng() * 1e9) });
    let turn = 0; for (const [rd, at] of [['bazarSt', 9], ['bazarSt', 96], ['bazarSt', 178], ['bazarSt', len - 24], ['hwyMid', 26], ['hwyMid', 190], ['hwyWest', L2('hwyWest') - 30]]) put(items, { ...P(rd, at, 0), type: 'banner', print: turn++, wide: rd === 'bazarSt' ? 6.4 : 10.4, seed: Math.floor(rng() * 1e9), high: rd === 'bazarSt' ? 5.3 : 6.1 }); }
  return { items, props, poles };
}

const FLAG = ['#c8281e', '#1f6fae', '#e0a91c', '#1d8250', '#e8e4d8', '#c2407a', '#d8641c'];

/** Builds one planned item into the unit. */
export function buildItem(U, it) {
  const { S, D, T, rng, G, signs, ctx } = U;
  switch (it.type) {
    case 'cart': {
      vanCart(U, it.load);
      U.decal('shadeBox', 0, 0, 1.9, 3.6, 0, '#fff', 0.75);
      U.solid(0, 0.05, 0.58, 1.5, 1.35, 'wood', { breakable: 900 });
      U.break = { hx: 0.6, hz: 1.4, z: 0, cloth: null, y: 1, bamboo: 0, loose: ['cart', ...({ sacks: ['sackRice', 'sackRice', 'sackRice'], veg: ['basket', 'basket', 'basket'], pots: ['potLid', 'kolshi', 'pot', 'pot'], bananas: ['basket'] }[it.load] || [])] };
      break; }
    case 'mat': matVendor(U, it.kind); break;
    case 'pile': pileUp(U); break;
    case 'stall': stall(U, it.of || pickStall(rng, []), 4.4, 3.5); break;
    case 'litter': {
      const id = it.haat ? rng.pick(['straw', 'straw', 'veg', 'mud', 'veg', 'paper', 'peel', 'dust', 'leaves']) : it.main ? rng.pick(['paper', 'poly', 'peel', 'veg', 'straw', 'paan', 'mud', 'dust']) : rng.pick(['straw', 'leaves', 'mud', 'dust', 'veg', 'paper', 'poly']), z = 1.6 + rng() * (it.haat ? 3 : 2);
      U.decal(id, 0, 0, z, z * (0.7 + rng() * 0.5), rng() * 6, '#fff', 0.95); if (rng() < 0.3) U.decal('dust', (rng() - 0.5) * 2, (rng() - 0.5) * 2, 4 + rng() * 3, 3 + rng() * 2, rng() * 6); if (rng() < 0.16) U.decal(rng() < 0.6 ? 'oil' : 'puddle', (rng() - 0.5) * 3, (rng() - 0.5) * 3, 1.8, 1.5, rng() * 6, '#fff', 0.8, 1); if (it.main && rng() < 0.4) U.decal('tracks', rng() - 0.5, 0, 3.4, 6, it.rot * 0, '#fff', 0.6);
      break; }
    case 'pole': powerPole(U, it, ctx); break;
    case 'tarp': {
      const l = it.len, ho = it.half || 6.15, y0 = it.half ? 3.5 + rng() * 0.5 : 4.95 + rng() * 0.5, wl = ho - 0.4 - rng() * ho * 0.26, wr = ho - 0.4 - rng() * ho * 0.26, c = dim(rng.pick(TARPS), 0.85 + rng() * 0.3), st = rng() < 0.3 ? { n: 10, a: rng.pick(['#b8402c', '#2f6f4a', '#2f5f96', '#c98a2a']), b: '#e0d8c0' } : null, e = () => (rng() - 0.5) * 0.5, H = [y0 + e(), y0 + e(), y0 + e(), y0 + e()];
      // Seen along the street: x is across, z along.
      const a = [-wr, H[0], -l / 2 + e()], b = [wl, H[1], -l / 2 + e()], cc = [wl, H[2], l / 2 + e()], d = [-wr, H[3], l / 2 + e()];
      canopy(U, a, b, cc, d, { sag: 0.32 + rng() * 0.25, color: c, stripes: st, layer: st ? 'cloth' : 'tarp', nu: 10, nv: 6, sway: 0.4 });
      if (rng() < 0.4) { const p = 0.3 + rng() * 0.4, k = dim(rng.pick(TARPS), 0.9), q = (u, v) => { const g = (i) => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (d[i] * (1 - u) + cc[i] * u) * v; return [g(0), g(1) - 0.45, g(2)]; }; const [A, Bb, C, E] = [q(p, 0.05), q(Math.min(1, p + 0.35), 0.05), q(Math.min(1, p + 0.35), 0.6), q(p, 0.6)]; void E; canopy(U, A, Bb, C, q(p, 0.6), { sag: 0.05, color: k, nu: 3, nv: 3, sway: 0.4 }); }
      S.m('bamboo', '#ddd0b0'); for (const [p, s] of [[a, -1], [b, 1], [cc, 1], [d, -1]]) { S.bar(s * ho, -0.2, p[2], s * (ho - 0.12), p[1] + 0.45, p[2], 0.045, 6, 0.034); S.m('cable', '#b8a888'); S.wire(p[0], p[1], p[2], s * (ho - 0.12), p[1] + 0.2, p[2], 0.05, 0.009, 2); S.m('bamboo', '#ddd0b0'); } S.bar(-ho, H[0] + 0.24, a[2], ho, H[1] + 0.24, a[2], 0.036, 5); if (rng() < 0.6) S.bar(-ho, H[3] + 0.24, d[2], ho, H[2] + 0.24, d[2], 0.036, 5);
      // Knock one of the four posts away and the whole thing comes down.
      for (const [p, s] of [[a, -1], [b, 1], [cc, 1], [d, -1]]) U.solid(s * ho, p[2], 0.07, 0.07, 4, 'bamboo', { breakable: 330 });
      U.break = { hx: ho * 0.8, hz: l / 2, z: 0, cloth: c, wrecks: 3, y: y0 - 0.6, bamboo: 4, loose: [], still: true };
      if (rng() < 0.75) U.lamp((rng() - 0.5) * 3, y0 - 0.75, 0, rng() < 0.6 ? 'bulb' : 'white', 1.6, { wire: 0.35 });
      break; }
    case 'bunting': {
      const y = it.posts ? 3.9 + rng() * 0.5 : 5.5 + rng() * 1.0, n = 26, za = -it.zig / 2, zb = it.zig / 2, sag = it.posts ? 0.4 : 0.5 + rng() * 0.5, k = rng() < 0.4 ? 2 : FLAG.length, o = Math.floor(rng() * 7); S.m('cable', '#d8d0bc'); S.wire(-6.6, y, za, 6.6, y + 0.3, zb, sag, 0.006, 8); if (it.posts) stays(U, za, zb, y + 0.35);
      T.sway = 0.55; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = -6.6 + 13.2 * t, z = za + (zb - za) * t, yy = y + 0.3 * t - sag * 4 * t * (1 - t), w = 0.17, dx = w * 0.98, dz = (zb - za) / 13.2 * w; if (rng() < 0.06) continue; T.m('cloth', dim(FLAG[(i % k + o) % FLAG.length], 0.8 + rng() * 0.2)); T.tri(x - dx, yy, z - dz, x + (rng() - 0.5) * 0.06, yy - 0.36, z + 0.02, x + dx, yy, z + dz); } T.sway = 0;
      break; }
    case 'lights': {
      const y = it.posts ? 3.9 + rng() * 0.5 : 5.0 + rng() * 0.8, n = 18, za = -it.zig / 2, zb = it.zig / 2, sag = it.posts ? 0.5 : 0.7 + rng() * 0.4, cols = rng() < 0.5 ? [[1, 0.62, 0.25]] : [[1, 0.2, 0.12], [0.2, 0.9, 0.35], [1, 0.72, 0.2], [0.25, 0.5, 1]]; S.m('cable', '#1a1816'); S.wire(-6.3, y, za, 6.3, y, zb, sag, 0.007, 9); if (it.posts) stays(U, za, zb, y + 0.1);
      S.glow = 1; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, c = cols[i % cols.length], x = -6.3 + 12.6 * t, z = za + (zb - za) * t, yy = y - sag * 4 * t * (1 - t) - 0.06; S.m('flat', c); S.ball(x, yy, z, 0.036, 4, 2, 1, 1.3, 1); if (i % 3 === 1) { const p = U.world(x, yy, z); const halo = i === 1 || i === 10; U.lamps.push({ x: p[0], y: p[1], z: p[2], c, hex: `rgb(${c.map((v) => Math.round(Math.sqrt(v) * 255)).join(',')})`, p: 0.35, halo, small: true, inside: false }); } } S.glow = 0;
      break; }
    case 'banner': {
      const w = it.wide, h = w / 4, y = it.high, b = signs.boards.banner[it.print % signs.boards.banner.length], ho = it.wide > 8 ? 9 : 6.4; T.sway = 0.5; T.m('sign', dim('#fff', 0.88)); const f = (s) => (u, v, o) => { o[0] = s * (u - 0.5) * w; o[1] = y + v * h - 0.1 * Math.sin(u * Math.PI); o[2] = s * 0.02 + Math.sin(u * 8) * 0.05 * (1 - v) * s * 0; }; T.sheet(8, 2, f(1), b.uv); T.sheet(8, 2, f(-1), b.uv); T.sway = 0;
      S.m('bamboo', '#ddd0b0'); S.bar(-w / 2 - 0.1, y + h, 0, w / 2 + 0.1, y + h, 0, 0.026, 5); S.m('cable', '#b8a888'); for (const s of [-1, 1]) { S.wire(s * w / 2, y + h, 0, s * ho, y + h + 0.5, 0, 0.06, 0.009, 2); S.wire(s * w / 2, y, 0, s * ho, y + h * 0.4, 0, 0.05, 0.009, 2); }
      for (const s of [-1, 1]) { S.m('bamboo', '#d8caa6'); S.bar(s * ho, -0.3, 0, s * (ho - 0.05), y + h + 0.8, 0, 0.055, 6, 0.04); U.solid(s * ho, 0, 0.07, 0.07, 6, 'bamboo', { breakable: 400 }); } U.break = { hx: ho, hz: 0.3, z: 0, cloth: '#e0dcd0', clothW: 3, clothD: 1.4, y, bamboo: 2, loose: [], still: true };
      U.lamp(0, y + h + 0.25, 0.5, 'white', 1.4, {}); break; }
    default:
  }
}

/** Bamboo at both ends of a line that has no shop to hang from. */
function stays(U, za, zb, y) {
  const { S } = U; U.solid(-6.35, za, 0.06, 0.06, 3, 'bamboo', { breakable: 260 }); U.solid(6.35, zb, 0.06, 0.06, 3, 'bamboo', { breakable: 260 }); U.break = { hx: 6.4, hz: Math.max(0.2, Math.abs(za)), z: 0, cloth: null, y: 2, bamboo: 2, loose: [], still: true };
  S.m('bamboo', '#ddd0b0'); S.bar(-6.35, -0.2, za, -6.6, y, za, 0.036, 5, 0.026); S.bar(6.35, -0.2, zb, 6.6, y, zb, 0.036, 5, 0.026); }

function pileUp(U) {
  const { S, D, G, rng } = U, k = rng();
  U.decal('shadeBox', 0, 0, 2.2, 1.7, 0, '#fff', 0.6);
  let loose = ['crate', 'basket'], mat = 'wood', br = 420;
  if (k < 0.3) { for (let i = 0; i < 6; i++) (i % 2 ? D : S).stamp(G.crate, -0.55 + (i % 3) * 0.55, Math.floor(i / 3) * 0.3, (rng() - 0.5) * 0.1, (rng() - 0.5) * 0.16, 1, dim('#fff', 0.8 + rng() * 0.2)); U.heap(rng.pick(['tomato', 'orange', 'apple', 'brinjal']), 'tray', -0.55, 0.5, 0, 0.22, 0.12, 0.15); U.heap(rng.pick(['tomato', 'orange', 'guava']), 'tray', 0.55, 0.5, 0, 0.22, 0.12, 0.15); loose = ['crate', 'crate', 'crate', 'crate']; }
  else if (k < 0.55) { for (let i = 0; i < 3; i++) basketOf(U, G, rng.pick(rng() < 0.7 ? VEG : FRUIT), -0.62 + i * 0.62, 0, (rng() - 0.5) * 0.3, 0.3, 0.17); basketOf(U, G, rng.pick(VEG), 0.1, 0, 0.6, 0.27, 0.15); loose = ['basket', 'basket', 'basket']; }
  else if (k < 0.78) { sackStack(U, 0, 0, 0, 2, 2 + Math.floor(rng() * 3), rng.pick(['sackRice', 'sackRice', 'sackFert', 'sackPlain'])); loose = ['sackRice', 'sackRice', 'sackPlain']; br = 900; mat = 'cloth'; }
  else { openSacks(U, [-0.55, 0, 0.55], 0, ['potato', 'onion', '#d9cfb4', 'garlic', '#c98f3a'].slice(Math.floor(rng() * 3)), 1); S.stamp(G.sackShut, 0.2, 0, -0.55, rng() * 6, 1, dim('#a8875a', 0.9)); loose = ['sackOpen', 'sackOpen', 'sackPlain']; br = 700; mat = 'cloth'; }
  U.solid(0, 0, 0.85, 0.42, 0.9, mat, { breakable: br }); U.break = { hx: 0.85, hz: 0.45, z: 0, cloth: null, y: 0.7, bamboo: 0, loose };
}

/** Pole, cross-arms, transformer and every cable that starts here. Local frame is unrotated: x east, z south. */
function powerPole(U, it, ctx) {
  const { S, D, rng, signs } = U, h = it.h, near = ctx.q.clutter;
  if (it.wood) { S.m('wood', dim('#7a6450', 0.8)); S.bar(0, -0.6, 0, 0.06, h, 0.03, 0.15, 8, 0.1); } else { S.m('concrete', dim('#cfc8b8', 0.95)); S.at(0, 0, 0, it.rot); const a = 0.15, b = 0.095; for (const [x0, z0, x1, z1] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) S.quad(x0 * a, -0.6, z0 * a, x1 * a, -0.6, z1 * a, x1 * b, h, z1 * b, x0 * b, h, z0 * b); S.box(0, h, 0, b * 2, 0.02, b * 2, 16); S.end(); }
  // (ax, az) points to the right of the road, (tx, tz) along it.
  const ax = Math.cos(it.rot) * -1, az = Math.sin(it.rot), tx = Math.sin(it.rot), tz = Math.cos(it.rot), arm = (lat, y, p, f = 0.12) => [p.x + ax * lat + tx * f - U.x, p.y + y - U.y, p.z + az * lat + tz * f - U.z];
  const holds = [[-0.75, 0.42], [-0.25, 0.42], [0.25, 0.42], [0.75, 0.42], [-0.55, 1.15], [0.55, 1.15]];
  S.at(0, 0, 0, it.rot); S.m('metal', '#6a5a4c'); S.box(0, h - 0.5, 0.12, 1.8, 0.08, 0.08); S.box(0, h - 1.25, 0.12, 1.35, 0.08, 0.08); for (const [x, dy] of holds) { S.m('paint', '#8a3a24'); S.cyl(-x, h - dy, 0.12, 0.05, 0.03, 0.14, 6); } D.m('metal', '#6a5a4c'); D.bar(-0.7, h - 0.5, 0.12, 0, h - 0.95, 0.1, 0.015, 4); D.bar(0.7, h - 0.5, 0.12, 0, h - 0.95, 0.1, 0.015, 4);
  if (it.trans) { S.m('metal', '#7f8a86'); S.box(0, h - 2.9, 0.0, 1.9, 0.1, 0.1); S.box(0, h - 2.9, 0.42, 1.9, 0.1, 0.1); S.m('paint', '#8f9a94'); S.cbox(0, h - 2.8, 0.24, 0.85, 1.05, 0.62, 0.05); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) S.box(-0.33 + i * 0.11, h - 2.7, 0.24 + s * 0.36, 0.03, 0.8, 0.12); for (let i = -1; i <= 1; i++) { S.m('paint', '#8a3a24'); S.cyl(i * 0.25, h - 1.75, 0.24, 0.05, 0.03, 0.22, 7); } S.m('cable', '#1a1816'); for (let i = -1; i <= 1; i++) S.bar(i * 0.25, h - 1.53, 0.24, i * 0.5, h - 0.4, 0.12, 0.012, 4); D.m('sign'); D.pic(0, 1.6, 0.17, 0.3, 0.6, signs.posters[1]); }
  // Loops of spare cable, a meter box, posters wrapped round.
  S.m('cable', '#17150f'); D.m('cable', '#17150f'); for (let k = 0; k < 3; k++) { const y = 4.7 + k * 0.42 + rng() * 0.2, R = 0.16 + rng() * 0.12, zc = 0.2 + rng() * 0.05; let p = null; for (let i = 0; i <= 7; i++) { const a = i / 7 * 6.283, q = [Math.cos(a) * R + (rng() - 0.5) * 0.05, y + Math.sin(a) * R * 1.25, zc + (rng() - 0.5) * 0.04]; if (p) for (const e of [0, 0.03]) (e ? D : S).bar(p[0] + e, p[1] + e, p[2], q[0] + e, q[1] + e, q[2], 0.014, 3, 0.014, false); p = q; } } S.m('paint', '#9aa29c'); S.box(0.02, 3.3, 0.2, 0.34, 0.45, 0.16); S.m('flat', '#22201c'); S.box(0.26, 4.4, 0.16, 0.22, 0.28, 0.12);
  if (!it.wood) { D.m('sign', dim('#fff', 0.85)); D.pic(0, 1.2 + rng(), 0.152, 0.26, 0.52, rng.pick(signs.posters)); } S.end();
  // Street lamp on every other pole.
  if (it.i % 2 === 0 || it.side < 0) { const e = it.side * 1.5; S.m('metal', '#8a8a84'); const q = arm(-e, 5.9, it, 0); S.bar(0.05, 5.5, 0, q[0], q[1], q[2], 0.025, 5); U.lamp(q[0], q[1] - 0.08, q[2], rng() < 0.6 ? 'white' : 'tube', 2.6, { tube: 0.5 }); U.decal('pool', q[0], q[2], 11, 11, 0, '#dcecff', 0.9); }
  // Cables on to the next pole.
  const cab = (a, b, sag, r = 0.013, n = 4) => { S.m('cable', '#171512'); S.wire(a[0], a[1], a[2], b[0], b[1], b[2], sag, r, n); };
  const n = it.next; if (n) { holds.forEach(([x, dy], i) => cab(arm(x, h - dy + 0.14, it), arm(x, n.h - dy + 0.14, n), 0.42 + rng() * 0.5 + (i > 3 ? 0.2 : 0), 0.011, 5)); const m = Math.round(5 + near * 3); for (let i = 0; i < m; i++) cab(arm((rng() - 0.5) * 0.3, 4.9 + rng() * 1.7, it), arm((rng() - 0.5) * 0.3, 4.9 + rng() * 1.7, n), 0.35 + rng() * 1.0, 0.011 + rng() * 0.011); }
  if (it.cross) { const c = it.cross; for (let i = 0; i < 4; i++) cab(arm(0, 5.6 + i * 0.5 + rng() * 0.3, it), arm(0, 5.8 + i * 0.45 + rng() * 0.3, c), 0.3 + rng() * 0.6, 0.012); }
  // Service drops to the shops around it, on both sides of the street.
  const lots = ctx.layout.lotsNear(it.x, it.z, 17, (l) => l.zone === 'bazar' && !l.haat); let k = 0;
  for (const l of lots) { if (k >= 9) break; if (rng() < 0.25) continue; k++; const F = l.d / 2 + (l.kind === 'shop2' ? 0.8 : 0.1), lx = (rng() - 0.5) * l.w * 0.8, c = Math.cos(l.rot), s = Math.sin(l.rot), x = l.x + lx * c + F * s, z = l.z - lx * s + F * c, y = ctx.terrain.height(x, z) + (l.kind === 'shop2' ? 5.6 : 3.15) + rng() * 0.3; for (let i = 0; i < 1 + (rng() < 0.4 ? 1 : 0); i++) cab([0, 4.9 + rng() * 1.6, 0], [x - U.x, y - U.y + i * 0.1, z - U.z], 0.15 + rng() * 0.6, 0.010, 3); }
  U.solid(0, 0, 0.17, 0.17, h, it.wood ? 'wood' : 'concrete', { breakable: it.trans ? 0 : 5200 }); if (!it.trans) U.break = { fell: true, hx: 0.2, hz: 0.2, z: 0, cloth: null, y: 1, bamboo: 0, loose: ['post'] };
}
