// Who is where. The map is split into 64 m cells; each cell lists its "spots":
// a vendor behind a stall, women at a pond, someone walking the shoulder.
// A cell's spots depend only on the place, so the same shopkeeper is there
// every time you come back. people.js fills the nearest spots with real people.

import { makeRng, hash } from '../core/util.js';
import { OCC } from '../world/layout.js';

export const CELL = 64;
const PI = Math.PI;

const FOLK = {
  bazar: { man: 5, clerk: 4, elder: 1.6, woman: 1.8, girlwoman: 1.8, veiled: 1.8, oldman: 1.1, boy: 0.8, labourer: 1 },
  city: { clerk: 6, girlwoman: 3, woman: 2, veiled: 1.8, elder: 1, man: 1.6, oldman: 0.5, schoolboy: 0.6, schoolgirl: 0.6 },
  village: { man: 4, labourer: 1.8, woman: 3, oldman: 1.1, oldwoman: 0.7, elder: 0.8, boy: 1.2, girl: 1.2, girlwoman: 1.1, veiled: 0.6 },
  road: { man: 3.4, labourer: 1.8, woman: 2, clerk: 1.6, elder: 0.8, girlwoman: 1, veiled: 0.7, schoolboy: 1, schoolgirl: 1, boy: 0.8, oldman: 0.6 },
};
FOLK.kiln = { labourer: 5, man: 2, woman: 1 }; FOLK.field = FOLK.road;
const MEN = { man: 4, clerk: 2.4, elder: 1.4, oldman: 1.4, labourer: 0.8 }, VENDOR = { man: 4, clerk: 2.4, elder: 1, oldman: 0.8, labourer: 0.6 };
const isWoman = (t) => /woman|girl|veiled/.test(t);
/** How a type of person passes the time standing about. */
export const standing = (r, t) => (isWoman(t) ? r.pick([['poised', 'idle'], ['idle', 'poised', 'listen'], ['poised', 'listen']]) : /boy|school/.test(t) ? ['idle', 'akimbo', 'listen'] : r.pick([['idle', 'akimbo'], ['folded', 'idle'], ['akimbo', 'talk'], ['listen', 'idle', 'folded'], ['idle', 'listen']]));

export function createPlaces(ctx) {
  const { layout: L, terrain } = ctx, cells = new Map(), HALF = L.HALF, tmp = {}, tmp2 = {};
  const key = (cx, cz) => cx * 4096 + cz;
  // Which stretches of road cross each cell.
  const roadsIn = new Map();
  for (const road of L.roads) for (const p of road.samples) { const k = key(Math.floor((p.x + HALF) / CELL), Math.floor((p.z + HALF) / CELL)); let m = roadsIn.get(k); if (!m) roadsIn.set(k, (m = new Map())); const e = m.get(road); if (!e) m.set(road, [p.s, p.s]); else { e[0] = Math.min(e[0], p.s); e[1] = Math.max(e[1], p.s); } }
  const pondsIn = new Map();
  for (const p of L.ponds) { const k = key(Math.floor((p.x + HALF) / CELL), Math.floor((p.z + HALF) / CELL)); if (!pondsIn.has(k)) pondsIn.set(k, []); pondsIn.get(k).push(p); }

  function build(cx, cz) {
    const x0 = cx * CELL - HALF, z0 = cz * CELL - HALF, r = makeRng((cx * 92821) ^ (cz * 68917) ^ 0x3c1), out = [];
    let rid = null; const add = (o) => { o.rid = rid; o.seed = Math.floor(r() * 1e9); o.prio ??= 1; o.owner = null; o.rot ??= 0; out.push(o); return o; };
    /** From a lot's own axes (front = +z) to the world. */
    const at = (o, lx, lz) => { const c = Math.cos(o.rot), s = Math.sin(o.rot); return { x: o.x + lx * c + lz * s, z: o.z - lx * s + lz * c }; };
    const dry = (x, z, extra = 0) => !(L.occAt(x, z) & (OCC.WATER | OCC.RAIL | OCC.LOT | extra));
    const put = (o, lx, lz, face, spec) => { const p = at(o, lx, lz); if (!spec.inside && !dry(p.x, p.z)) return null; return add({ x: p.x, z: p.z, rot: o.rot + face, do: 'stay', ...spec }); };
    const folk = (zone) => r.weighted(FOLK[zone] || FOLK.road);
    const chat = (o, lx, lz, zone, n = 2, spec = {}) => { // a few people facing one another
      const a0 = r() * 6.28, R = 0.42 + n * 0.12; for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283, t = typeof zone === 'string' ? folk(zone) : r.weighted(zone); put(o, lx + Math.sin(a) * R, lz + Math.cos(a) * R, a + PI + r.range(-0.3, 0.3), { type: t, acts: isWoman(t) ? ['listen', 'poised'] : i ? ['listen', 'talk', 'folded'] : ['talk', 'listen', 'akimbo'], ...spec }); }
    };
    const sit = (o, lx, lz, face, t, spec = {}) => put(o, lx, lz, face, { type: t, acts: ['sit'], extras: ['STOOL'], wide: true, ...spec });

    // ---------------------------------------------------------------- buildings
    for (const lot of L.lotsIn(x0, z0, x0 + CELL, z0 + CELL)) {
      const F = lot.d / 2, W = lot.w / 2, k = lot.kind; rid = lot.road?.id || lot.road || null;
      if (k === 'stall') {
        const low = r() < 0.22; put(lot, r.range(-0.7, 0.7), -F + 0.45, r.range(-0.2, 0.2), { type: r.weighted(VENDOR), acts: low ? ['floor'] : r() < 0.3 ? ['call', 'sell'] : ['sell', 'call', 'folded'], inside: true, prio: 0.7, y: low ? 0.3 : 0, extras: r() < 0.3 ? ['WRAP'] : undefined });
        const n = r.pick([0, 1, 1, 1, 2, 2, 3]);
        for (let i = 0; i < n; i++) { const lx = r.range(-1.8, 1.8), t = folk('bazar'); put(lot, lx, F + r.range(0.45, 1.1), PI + r.range(-0.4, 0.4), { type: t, acts: r() < 0.25 && !isWoman(t) ? ['squat'] : standing(r, t), prio: 0.85 }); }
      } else if (k === 'shop' || k === 'shop2') {
        if (r() < 0.86) put(lot, r.range(-0.25, 0.25) * lot.w, F - 0.35, r.range(-0.25, 0.25), { type: r.weighted(VENDOR), acts: ['sell', 'folded', 'idle', 'call'], inside: true, y: 0.36, prio: 0.8 });
        const n = r.pick([0, 0, 1, 1, 1, 2, 2]);
        for (let i = 0; i < n; i++) { const t = folk('bazar'); put(lot, r.range(-0.42, 0.42) * lot.w, F + r.range(1.75, 2.5), PI + r.range(-0.5, 0.5), { type: t, acts: standing(r, t), prio: 0.9 }); }
        if (r() < 0.26) chat(lot, r.range(-1, 1), F + 2.8, 'bazar', r.pick([2, 2, 3]));
        if (r() < 0.10) put(lot, r.range(-1, 1), F + 2.1, r.range(-0.5, 0.5), { type: 'redman', acts: ['carryStand'], prio: 0.8 });
      } else if (k === 'teastall') {
        const vil = lot.zone === 'village', f = vil ? 0.6 : 0; put(lot, -0.08 * lot.w, F - 0.3 + f * 0.2, 0, { type: r.weighted(VENDOR), acts: ['sell'], inside: true, y: 0.34, prio: 0.75 });
        const n = r.int(2, vil ? 5 : 4); for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; sit(lot, s * r.range(0.5, W * 0.9), F + r.range(1.9, 2.5) + f, s > 0 ? -PI / 2 + r.range(-0.5, 0.7) : PI / 2 + r.range(-0.7, 0.5), r.weighted(MEN), { prio: 0.85 }); }
        if (r() < 0.7) chat(lot, r.range(-1, 1), F + 3.3 + f, MEN, r.pick([1, 2, 2]));
      } else if (k === 'busstand') {
        for (let i = 0; i < 9; i++) { const t = folk(r() < 0.5 ? 'city' : 'bazar'); put(lot, -W * 0.55 + i * 1.0 + r.range(-0.2, 0.2), F + 1.6 + r.range(-0.35, 0.35), r.range(-0.6, 0.6), { type: t, acts: standing(r, t), extras: r() < 0.25 && !isWoman(t) ? ['BAG'] : undefined }); }
        for (let i = 0; i < 4; i++) chat(lot, r.range(-W, W) * 0.8, F + r.range(1.4, 3.4), 'bazar', r.pick([2, 3])); put(lot, W * 0.4, F + 2.4, 0.3, { type: 'clerk', acts: ['call', 'hail'], prio: 0.8 });
      } else if (k === 'garage') { put(lot, 1.2, F + 1.3, 0.4, { type: 'labourer', acts: ['chores'] }); put(lot, -1.2, F + 1.6, -0.5, { type: 'man', acts: ['akimbo', 'talk'] }); sit(lot, 2.4, F + 1.9, -0.7, 'oldman');
      } else if (k === 'mosque') { for (let i = 0; i < 2; i++) chat(lot, r.range(-W, W) * 0.7, F + r.range(1.2, 2.2), { elder: 5, oldman: 2, man: 1 }, r.pick([2, 3]));
      } else if (k === 'school' || k === 'college') {
        const kid = k === 'school' ? { schoolboy: 1, schoolgirl: 1 } : { clerk: 2, girlwoman: 2, schoolgirl: 1, schoolboy: 1 };
        for (let i = 0; i < 5; i++) chat(lot, r.range(-W, W) * 0.85, F + r.range(1.2, 3), kid, r.pick([2, 3, 3])); if (k === 'school') for (let i = 0; i < 5; i++) { const p = at(lot, r.range(-W, W) * 0.7, F + r.range(1, 3)); if (dry(p.x, p.z)) add({ x: p.x, z: p.z, do: 'play', R: 5, type: r() < 0.5 ? 'schoolboy' : 'schoolgirl' }); }
      } else if (k === 'kiln') { for (let i = 0; i < 9; i++) { const p = at(lot, r.range(-W, W), F + r.range(1, 7)); if (dry(p.x, p.z)) add({ x: p.x, z: p.z, rot: r() * 6.28, do: 'stay', type: 'labourer', acts: r() < 0.5 ? ['gather'] : r() < 0.6 ? ['carryStand'] : ['akimbo', 'idle'] }); }
      } else if (k === 'market' || k === 'hospital' || k === 'cinema' || k === 'haatgate' || k === 'pump') {
        for (let i = 0; i < 4; i++) chat(lot, r.range(-W, W) * 0.85, F + r.range(1, 2.6), k === 'haatgate' || k === 'pump' ? 'bazar' : 'city', r.pick([1, 2, 2, 3])); if (k !== 'pump') put(lot, r.range(-W, W) * 0.6, F + 1.6, 0, { type: 'man', acts: ['call', 'sell'], extras: ['STOOL'] });
      } else if (k === 'tower' || k === 'mid' || k === 'low') {
        const y = 0; if (r() < 0.55) { const t = folk('city'); put(lot, r.range(-W, W) * 0.8, F + r.range(0.6, 1.2), r.range(-0.7, 0.7), { type: t, acts: standing(r, t), y }); } if (r() < 0.3) chat(lot, r.range(-W, W) * 0.7, F + r.range(1.1, 1.8), 'city', r.pick([2, 2, 3])); if (r() < 0.12) sit(lot, r.range(-W, W) * 0.7, F + 0.8, 0, 'man');
      } else { // homes
        const yard = (a, b) => [r.range(-W - 0.5, W + 0.5), F + r.range(a, b)];
        if (r() < 0.78) { const [a, b] = yard(1.2, 3), t = r() < 0.75 ? 'woman' : 'oldwoman'; put(lot, a, b, r.range(-1.6, 1.6), { type: t, acts: r() < 0.62 ? ['chores'] : ['poised', 'idle'], wide: true }); }
        if (r() < 0.3) { const [a, b] = yard(0.8, 1.4); put(lot, a, b, r.range(-0.6, 0.6), { type: r() < 0.6 ? 'oldman' : 'oldwoman', acts: ['floor'], wide: true }); }
        if (r() < 0.3) { const [a, b] = yard(1.5, 3); sit(lot, a, b, r.range(-0.8, 0.8), r.weighted(MEN)); }
        if (r() < 0.48) { const [a, b] = yard(2, 4); chat(lot, a, b, 'village', r.pick([2, 2, 3])); }
        if (r() < 0.55) { const p = at(lot, r.range(-W, W), F + r.range(2, 4)), n = r.int(2, 4); for (let i = 0; i < n; i++) if (dry(p.x + i, p.z)) add({ x: p.x + i, z: p.z, do: 'play', R: r.range(3, 5.5), type: r() < 0.55 ? 'boy' : 'girl' }); }
      }
    }

    // ---------------------------------------------------------------- roads: walkers, crossers, people at the edge
    for (const [road, [s0, s1]] of roadsIn.get(key(cx, cz)) || []) {
      const mid = (s0 + s1) / 2; rid = road.id; L.along(road, mid, 0, tmp); const zone = L.zoneAt(tmp.x, tmp.z), hw = road.hw, town = road.type === 'city' || road.type === 'cityst', baz = road.type === 'bazar', side = () => (r() < 0.5 ? -1 : 1);
      const bridge = (s) => L.bridgeAt(road, s), busy = baz ? 2.5 : town ? (road.type === 'city' ? 4.6 : 5.5) : zone === 'bazar' ? 9 : zone === 'village' ? 22 : road.type === 'highway' ? 90 : 44;
      const verge = () => (baz ? hw + (r() < 0.6 ? r.range(-0.9, 0.45) : r.range(-1.7, -0.7)) : town ? hw + r.range(0.7, 2.1) : hw + r.range(0.15, Math.max(0.5, road.sh - 0.5)));
      const span = Math.max(1, s1 - s0 + road.length / Math.max(1, road.samples.length - 1));
      for (let i = 0, n = Math.floor((span / busy) * 2 + r()); i < n; i++) {
        const s = s0 + r() * span; if (s < 3 || s > road.length - 3) continue;
        const sd = side(), dir = side(), lat = sd * verge(), kind = r(); let t = folk(baz || zone === 'bazar' ? 'bazar' : town ? 'city' : 'road'), gait, extras;
        if (!town && kind < 0.10) { t = r() < 0.4 ? 'redman' : r() < 0.6 ? 'labourer' : 'man'; gait = 'carry'; extras = ['LOAD']; } else if (!town && !baz && kind < 0.16) { t = 'woman'; gait = 'pot'; extras = ['POT']; }
        L.along(road, s, lat, tmp); const o = add({ x: tmp.x, z: tmp.z, rot: tmp.rot + (dir > 0 ? 0 : PI), do: 'walk', road, s, lat, dir, type: t, gait, extras });
        // Company: someone alongside, schoolchildren in bunches.
        const mates = /school/.test(t) ? r.int(1, 3) : r() < 0.3 && !gait ? 1 : 0;
        for (let m = 0; m < mates; m++) { const l2 = lat + sd * -0.62 * (m % 2 ? 0 : 1) * (m + 1) * 0.8, s2 = s + (m % 2 ? 0.9 : 0.15); L.along(road, s2, l2, tmp); add({ x: tmp.x, z: tmp.z, rot: o.rot, do: 'walk', road, s: s2, lat: l2, dir, pace: o.seed, type: /school/.test(t) ? t : isWoman(t) ? (r() < 0.5 ? 'girlwoman' : 'girl') : folk(town ? 'city' : 'road').replace(/^(school|boy|girl$).*/, 'man') }); }
      }
      // People who cross.
      for (let i = 0, n = Math.floor(span * (baz ? 0.08 : town ? 0.045 : zone === 'village' ? 0.02 : 0.004) + r()); i < n; i++) { const s = s0 + r() * span, sd = side(); if (s < 6 || s > road.length - 6 || bridge(s)) continue; const t = folk(town ? 'city' : baz ? 'bazar' : 'village'); L.along(road, s, sd * (hw + 0.7), tmp); add({ x: tmp.x, z: tmp.z, rot: tmp.rot - sd * PI / 2, do: 'cross', road, s, lat: sd * (hw + 0.7), type: t }); }
      // Somebody waiting or watching the road.
      if (!town) for (let i = 0, n = Math.floor(span * (zone === 'village' ? 0.03 : baz ? 0.02 : 0.006) + r()); i < n; i++) { const s = s0 + r() * span, sd = side(); L.along(road, s, sd * (hw + r.range(0.6, 1.2)), tmp); if (!dry(tmp.x, tmp.z) || bridge(s)) continue; const t = folk('village'); add({ x: tmp.x, z: tmp.z, rot: tmp.rot - sd * PI / 2 + r.range(-0.6, 0.6), do: 'stay', type: t, acts: standing(r, t) }); }
      // The straw on the embankment always has someone working it.
      for (const m of ctx.rural?.plan?.strips?.[road.id] || []) {
        const c = (m.s0 + m.s1) / 2; if (c < s0 || c >= s0 + span) continue;
        const h = hash(Math.floor(m.s0 * 7), road.index, 5); if (h > 0.62) continue;
        for (let i = 0, n = h < 0.2 ? 2 : 1; i < n; i++) { const s = m.s0 + (0.25 + 0.5 * r()) * (m.s1 - m.s0), lat = m.side * (hw + r.range(-0.7, 0.2)); L.along(road, s, lat, tmp); const act = r() < 0.55 ? 'gather' : 'rake'; add({ x: tmp.x, z: tmp.z, rot: tmp.rot + r.range(-0.6, 0.6) + (r() < 0.5 ? PI : 0), do: 'stay', type: 'labourer', acts: [act], extras: act === 'rake' ? ['TOOL', 'WRAP'] : r() < 0.4 ? ['WRAP'] : undefined, prio: 0.75, y: 0.05 }); }
      }
    }

    // ---------------------------------------------------------------- things in the yards that need hands
    rid = null;
    const items = ctx.rural?.plan?.items; const seen = items && (items.get(Math.floor((x0 + HALF + 1) / 128) * 1000 + Math.floor((z0 + HALF + 1) / 128)) || []);
    for (const it of seen || []) {
      if (it.x < x0 || it.x >= x0 + CELL || it.z < z0 || it.z >= z0 + CELL) continue; const o = { x: it.x, z: it.z, rot: it.rot || 0 };
      if (it.k === 'stove' && r() < 0.7) put(o, 0.1, 0.95, PI, { type: 'woman', acts: ['chores'], wide: true }); else if (it.k === 'tubewell' && r() < 0.6) put(o, 0.9, 0.4, -PI / 2, { type: r() < 0.6 ? 'woman' : 'girlwoman', acts: ['chores'], wide: true });
      else if (it.k === 'clothesline' && r() < 0.3) put(o, r.range(-1, 1), 0.7, PI, { type: 'woman', acts: ['poised'] }); else if (it.k === 'strawPatch' && r() < 0.6) put(o, 0, 0.8, PI, { type: 'labourer', acts: [r() < 0.5 ? 'gather' : 'rake'], extras: ['TOOL', 'WRAP'].slice(r() < 0.5 ? 0 : 1) });
      else if (it.k === 'haystack' && r() < 0.16) put(o, 0, (it.r || 1.5) * (it.long || 1) + 0.9, PI, { type: 'labourer', acts: ['gather'], extras: ['WRAP'] }); else if (it.k === 'grainSheet' && r() < 0.5) put(o, 0, 1.3, PI, { type: 'oldwoman', acts: ['chores'], wide: true });
    }
    for (const p of pondsIn.get(key(cx, cz)) || []) for (let i = 0, n = r.int(1, 3); i < n; i++) { // washing at the water's edge
      const a = r() * 6.283, c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0), y = (p.y ?? L.WATER_Y);
      for (let q = 0.85; q < 1.4; q += 0.03) { const ex = Math.cos(a) * p.rx * q, ez = Math.sin(a) * p.rz * q, x = p.x + ex * c + ez * s, z = p.z - ex * s + ez * c; if (terrain.height(x, z) > y + 0.12) { if (!(L.occAt(x, z) & (OCC.ROAD | OCC.LOT)) && terrain.height(x, z) < y + 1.4) add({ x, z, rot: Math.atan2(p.x - x, p.z - z), do: 'stay', type: r() < 0.7 ? 'woman' : 'girlwoman', acts: ['chores'], wide: true }); break; } }
    }
    for (let i = 0; i < 3; i++) { // work in the fields
      const x = x0 + r() * CELL, z = z0 + r() * CELL; if (r() > 0.34 || L.occAt(x, z) || L.zoneAt(x, z) !== 'field') continue; const f = L.fieldAt(x, z, tmp2);
      if (!/potato|ploughed|stubble|paddy|fallow/.test(f.crop)) continue; for (let j = 0, n = r.int(1, 3); j < n; j++) add({ x: x + j * 2.4 + r() * 0.5, z: z + r() * 2, rot: f.rot + r.range(-0.3, 0.3), do: 'stay', type: r() < 0.75 ? 'labourer' : 'woman', acts: ['gather'], extras: r() < 0.6 ? ['WRAP'] : undefined, prio: 1.25 });
    }

    // ---------------------------------------------------------------- the haat: people drifting along the aisles
    const H = L.haat; if (x0 < H.x + H.w / 2 && x0 + CELL > H.x - H.w / 2 && z0 < H.z + H.d / 2 && z0 + CELL > H.z - H.d / 2) for (let row = 0; row < 8; row++) {
      const z = H.z - H.d / 2 + 1.5 + row * 13.2, wide = row === 3 || row === 4;
      for (let i = 0; i < 7; i++) { const a = H.x - H.w / 2 + 3 + r() * (H.w - 6), zz = z + r.range(-1, 1) * (wide ? 4 : 1.6), span2 = r.range(8, 26), b = Math.min(H.x + H.w / 2 - 2, Math.max(H.x - H.w / 2 + 2, a + (r() < 0.5 ? -span2 : span2))), car = r() < 0.14, t = car ? 'man' : folk('bazar'); if (a < x0 || a >= x0 + CELL || zz < z0 || zz >= z0 + CELL) continue; add({ x: a, z: zz, x2: b, z2: zz + r.range(-0.6, 0.6), rot: b > a ? PI / 2 : -PI / 2, do: 'path', type: t, gait: car ? 'carry' : undefined, extras: car ? ['LOAD'] : undefined }); }
    }

    // ---------------------------------------------------------------- the faces from the ride that started all this
    const cast = (s, lat, o) => { L.along('bandh2', s, lat, tmp); if (tmp.x < x0 || tmp.x >= x0 + CELL || tmp.z < z0 || tmp.z >= z0 + CELL) return; const spec = { x: tmp.x, z: tmp.z, rot: tmp.rot + (o.turn ?? 0), prio: 0.4, ...o }; if (o.do === 'walk') Object.assign(spec, { road: L.road.bandh2, s, lat, rot: tmp.rot + (o.dir > 0 ? 0 : PI) }); add(spec); };
    cast(108, 3.5, { do: 'walk', dir: -1, type: 'redman', gait: 'carry' }); cast(97, -3.9, { do: 'walk', dir: -1, type: 'pinkwoman' }); cast(134, 2.9, { do: 'walk', dir: -1, type: 'maroonboy' });
    cast(90, 4.4, { do: 'stay', type: 'man', acts: ['akimbo', 'folded'], turn: PI * 0.8 }); cast(118, -3.4, { do: 'stay', type: 'labourer', acts: ['gather'], turn: 1.2, extras: ['WRAP'] }); cast(123, -4.1, { do: 'stay', type: 'labourer', acts: ['rake'], extras: ['TOOL', 'WRAP'], turn: 2.2 });
    return out;
  }

  let used = 0;
  return {
    cells,
    /** Spots of a cell, or null if it has not been worked out and `may` is false. */
    cell(cx, cz, may) { const k = key(cx, cz); let c = cells.get(k); if (!c) { if (!may) return null; c = { spots: build(cx, cz), used: 0, cx, cz }; cells.set(k, c); } c.used = used; return c; },
    /** Forgets cells left behind (never while someone from there is about). */
    prune() { used++; if (cells.size < 160) return; for (const [k, c] of cells) if (used - c.used > 60 && !c.spots.some((s) => s.owner)) cells.delete(k); },
  };
}
