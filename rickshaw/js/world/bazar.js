// Sonapur Bazar: shops, the haat, the street between them and everything on
// sale. Each shop front, stall, cart and pole is a unit that can be hidden,
// shown in detail or smashed on its own, yet a whole 128 m chunk is drawn with
// about three draw calls (THREE.BatchedMesh).

import * as THREE from 'three';
import { makeRng } from '../core/util.js';
import { Unit } from './bazar-unit.js';
import { createBazarMaterials } from './bazar-mat.js';
import { createSigns } from './bazar-signs.js';
import { createGoods } from './bazar-goods.js';
import { pickTrade, shopFront, shopShell } from './bazar-shops.js';
import { busStand, garage, haatGate, mosque, pickStall, pump, stall } from './bazar-places.js';
import { buildItem, cellKey, planStreet } from './bazar-street.js';
import { createLoose } from './bazar-loose.js';

const PLACES = { haatgate: haatGate, mosque, garage, busstand: busStand, pump };

export async function create(ctx) {
  const { q, layout: L, terrain, phys, chunks, events } = ctx;
  const signs = createSigns(ctx), mats = createBazarMaterials(ctx, signs.texture), G = createGoods(signs);
  await new Promise((r) => setTimeout(r, 0));
  const loose = createLoose(ctx, mats, G, signs, Unit), plan = planStreet(ctx), U = new Unit(ctx, G, signs);
  const live = new Set(); // every unit in the world right now
  const NEAR = q.mobile ? 24 : 20 + 13 * q.clutter, FAR = q.mobile ? 76 : 48 + 44 * q.clutter, PILE = q.mobile ? 11 : 9 + 9 * q.clutter;

  // Trades are dealt along each row so neighbours differ, independent of the order chunks load in.
  const trades = new Map();
  { const rows = new Map(); for (const l of L.lots) { if (l.zone !== 'bazar') continue; const k = l.haat ? `haat${Math.round(l.z)}` : `${l.road}${l.side}`; if (!rows.has(k)) rows.set(k, []); rows.get(k).push(l); }
    for (const [k, r] of rows) { const recent = [], rng = makeRng(k.length * 131 + r.length); r.sort((a, b) => (a.haat ? a.x - b.x : a.s - b.s)); for (const l of r) trades.set(l.id, l.kind === 'stall' ? pickStall(rng, recent) : pickTrade(l, rng, recent)); } }

  // Does the gable on side s (-1 left, 1 right) look out on open ground?
  const openSide = (l) => (s) => { const lx = s * (l.w / 2 + 1.6), x = l.x + lx * Math.cos(l.rot), z = l.z - lx * Math.sin(l.rot); return !L.lotsNear(x, z, 14, (e) => e !== l && !e.haat).some((e) => { const dx = x - e.x, dz = z - e.z, c = Math.cos(e.rot), n = Math.sin(e.rot); return Math.abs(dx * c - dz * n) < e.w / 2 + 1 && Math.abs(dx * n + dz * c) < e.d / 2; }); };

  let timer = 0;

  // ---------------------------------------------------------------- breaking and mending
  const V = new THREE.Vector3(), W = new THREE.Vector3(), A = new THREE.Vector3(), X1 = new THREE.Vector3(1, 0, 0);
  const vis = (batch, id, on) => { if (batch && id >= 0) batch.setVisibleAt(id, on); };
  /** Near units show their full models, those further off plain stand-ins, and beyond that only what is big enough to see. */
  const tier = (u) => { const on = !u.broken, full = on && u.nearNow && u.dId >= 0; vis(u.fine, u.dId, full); vis(u.solid, u.show.F, on && !full && !u.farNow); };
  const show = (u, on) => { vis(u.solid, u.show.S, on); vis(u.thin, u.show.T, on); vis(u.deco, u.show.X, on); tier(u); for (const h of u.lights) h.off = !on; };
  const colliders = (u) => { u.ids.length = 0; for (const c of u.colliders) u.ids.push(phys.addStatic(c)); };
  function smash(u, info) {
    if (u.broken || u.gone) return;
    u.broken = true; u.brokenAt = ctx.time.t; show(u, false);
    for (const id of u.ids) phys.removeStatic(id); u.ids.length = 0;
    const b = u.break, c = Math.cos(u.rot), s = Math.sin(u.rot), v = info?.vel || W.set(0, 0, 0), sp = Math.hypot(v.x, v.z), R = Math.random;
    const at = (x, z, y) => V.set(u.x + x * c + z * s, u.y + y, u.z - x * s + z * c);
    if (b.fell) { // a pole goes over away from the hit
      const a = sp > 0.5 ? Math.atan2(v.x, v.z) : R() * 6, quat = new THREE.Quaternion().setFromAxisAngle(A.set(0, 1, 0), a).multiply(new THREE.Quaternion().setFromAxisAngle(X1, -1.25));
      const o = loose.spawn('post', u.x + Math.sin(a) * 1.4, u.y + 3.6, u.z + Math.cos(a) * 1.4, 0, { quat, vel: W.set(v.x * 0.15, 0.6, v.z * 0.15), ang: A.set(Math.cos(a) * 1.4, 0, -Math.sin(a) * 1.4), temp: true }); if (o) u.spawned.push(o);
      return;
    }
    const kick = (o) => { if (o) u.spawned.push(o); };
    const throwOut = (id, x, z, y, up, tint, side = 2.2) => { const f = 0.45 + R() * 0.75; at(x, z, y); kick(loose.spawn(id, V.x, V.y, V.z, R() * 6.28, { tint, temp: true, vel: W.set(v.x * f + (R() - 0.5) * side, up + R() * 2.6 + sp * 0.10, v.z * f + (R() - 0.5) * side), ang: A.set((R() - 0.5) * 9, (R() - 0.5) * 9, (R() - 0.5) * 9) })); };
    const vel = info?.vel || new THREE.Vector3(), n = b.loose.length;
    for (let i = 0; i < n; i++) throwOut(b.loose[i], (R() - 0.5) * b.hx * 1.5, b.z + (R() - 0.5) * b.hz * 1.4, 0.35 + R() * 0.7, b.still ? 0 : 1.4, looseTint(b.loose[i], R));
    if (b.cloth) for (let i = 0; i < (b.wrecks || 1); i++) { at((R() - 0.5) * b.hx * (b.wrecks ? 1.4 : 0.2), b.z + (R() - 0.5) * b.hz * (b.wrecks ? 1.2 : 0.2), b.y); kick(loose.spawn('wreck', V.x, V.y - 0.1, V.z, u.rot + (R() - 0.5) * 0.7, { tint: b.cloth, temp: true, vel: W.set(vel.x * 0.4, 1.2 + sp * 0.12, vel.z * 0.4), ang: A.set((R() - 0.5) * 4, R() - 0.5, (R() - 0.5) * 4) })); }
    for (let i = 0; i < b.bamboo; i++) throwOut('pole', (i % 2 ? 1 : -1) * b.hx * 0.8, b.z + (i > 1 ? -1 : 1) * b.hz * 0.6, 0.9, 0.8, null, 1.6);
    // The goods themselves.
    if (u.thrown.length) { const each = Math.ceil((q.mobile ? 42 : 110) / u.thrown.length); for (const t of u.thrown) loose.burst(t, u.x + b.z * s, u.y + 0.7, u.z + b.z * c, vel, t === 'pumpkin' || t === 'cauli' || t === 'cabbage' || t === 'coconut' || t === 'papaya' ? Math.ceil(each / 3) : each, Math.min(b.hx, 1.4) * 1.6); }
    at(0, b.z, 0.8); const p = V.clone();
    if (ctx.fx?.debris) { ctx.fx.debris({ pos: p, vel, mat: 'wood', count: 14 }); if (b.cloth) ctx.fx.debris({ pos: p, vel, mat: 'cloth', count: 12, color: typeof b.cloth === 'string' ? b.cloth : undefined }); if (u.thrown.length) ctx.fx.debris({ pos: p, vel, mat: 'fruit', count: 16 }); }
    if (info?.player) ctx.people?.scare?.(p, 9);
  }
  const TINTS = ['#c8281e', '#1f57a8', '#e0a91c', '#1d8250', '#d9d4c6', '#d4622a'];
  const looseTint = (id, R) => (id === 'basket' ? '#c9b48c' : id === 'sackPlain' || id === 'sackOpen' || id === 'sackShut' ? '#a8875a' : id === 'gas' ? '#b8281e' : id === 'bundle' || ['bucket', 'stool', 'chair', 'caret', 'jerry', 'drum'].includes(id) ? TINTS[Math.floor(R() * TINTS.length)] : null);
  const mend = (u) => { for (const s of u.spawned) if (s.body) loose.remove(s); u.spawned.length = 0; u.broken = false; show(u, true); colliders(u); };

  // ---------------------------------------------------------------- building a chunk
  const EDGE = { bazarSt: 5.62, hwyMid: 8.75, hwyWest: 8.75 }; // how close to the middle of the road a display may come
  /** Makes every unit of a chunk, always in the same order, yielding between them. */
  function* units(chunk, near, out) {
    const lots = L.lotsIn(chunk.x0, chunk.z0, chunk.x1, chunk.z1, (l) => l.zone === 'bazar'), items = plan.items.get(chunk.cx * 1000 + chunk.cz) || [];
    const done = (kind) => { const u = U.finish(near); u.kind = kind; out.push(u); };
    for (const l of lots) {
      const F = l.d / 2, s = Math.sin(l.rot), c = Math.cos(l.rot), fx = l.x + (F + 0.7) * s, fz = l.z + (F + 0.7) * c;
      if (PLACES[l.kind]) { const f = l.kind === 'haatgate' ? F - 2.2 : 0; U.start(l.x, terrain.height(l.x + f * s, l.z + f * c), l.z, l.rot, l.seed, 1.5); PLACES[l.kind](U, l); done(l.kind); yield; continue; }
      const trade = trades.get(l.id);
      if (l.kind === 'stall') { U.start(l.x, terrain.height(l.x, l.z), l.z, l.rot + (makeRng(l.seed)() - 0.5) * 0.09, l.seed); stall(U, trade, l.w - 0.2, l.d - 0.5); done(`stall-${trade}`); yield; continue; }
      const y = terrain.height(fx, fz), road = L.roadAt(fx, fz), dep = road ? Math.max(1.1, Math.min(2.4, road.dist - 0.7 + 1.4 - (EDGE[l.road] ?? road.road.hw + 2.0))) : 1.6;
      U.start(l.x, y, l.z, l.rot, l.seed, 0.52); const m = shopShell(U, l.open ? l : { ...l, open: openSide(l) }, trade); done(`shell-${trade}`); yield;
      U.start(l.x, y, l.z, l.rot, l.seed + 7); shopFront(U, trade, m, dep); done(`front-${trade}`); yield;
    }
    for (let i = 0; i < items.length; i++) { const it = items[i]; U.start(it.x, it.y, it.z, it.type === 'pole' ? 0 : it.rot, it.seed); buildItem(U, it); done(it.type); if (i % 3 === 0 || it.type === 'pole' || it.type === 'cart') yield; }
  }
  /** One draw call for a list of [unit, layer] parts of the same material. */
  function batch(list, parts, mat, name, opts) {
    let n = 0, v = 0, ix = 0; for (const u of list) for (const k of parts) if (u[k]) { n++; v += u[k].n; ix += u[k].ni; }
    if (!n) return null;
    const b = new THREE.BatchedMesh(n, v, ix, mat); b.name = `bazar-${name}`; b.sortObjects = false; b.matrixAutoUpdate = false; b.frustumCulled = false; b.receiveShadow = true; return Object.assign(b, opts);
  }
  const put = (b, part) => (part ? b.addInstance(b.addGeometry(part.geo)) : -1);
  const built = new Map(); // chunk key -> its units, shared by the two layers below

  chunks.add({ name: 'bazar', radius: Math.min(560, q.viewDist * 0.72), *build(chunk) {
    const list = [], key = chunk.cx * 1000 + chunk.cz; yield* units(chunk, false, list);
    if (!list.length || chunk.dead) return;
    const solid = batch(list, ['S', 'F'], mats.solid, 'solid', { castShadow: true, customDepthMaterial: mats.depth }), thin = batch(list, ['T'], mats.thin, 'thin', { castShadow: true, customDepthMaterial: mats.thinDepth }), deco = batch(list, ['X'], mats.deco, 'deco', { renderOrder: -30 });
    let count = 0;
    for (const u of list) {
      u.show = { S: put(solid, u.S), F: put(solid, u.F), T: put(thin, u.T), X: put(deco, u.X) }; u.S = u.F = u.T = u.X = null;
      Object.assign(u, { solid, thin, deco, fine: null, dId: -1, nearNow: false, farNow: false, broken: false, gone: false, spawned: [], ids: [], lights: [], piles: [] });
      const c = Math.cos(u.rot), s = Math.sin(u.rot);
      u.colliders = u.colliders.map((k) => ({ x: u.x + k.x * c + k.z * s, z: u.z - k.x * s + k.z * c, hx: k.hx, hz: k.hz, rot: u.rot + (k.rot || 0), y0: u.y - 1, y1: u.y + k.y1, mat: k.mat, breakable: k.breakable || undefined, onBreak: k.breakable && u.break ? (info) => smash(u, info) : undefined }));
      let indoor = 0; for (const l of u.lamps) if (l.halo) u.lights.push(chunk.light({ x: l.x, y: l.y, z: l.z, color: l.hex, power: l.p * (l.small ? 0.5 : 1.0), halo: l.small ? 0.28 : 0.55 + l.p * 0.2, range: 9 + l.p * 2, noReal: !!l.small || (l.inside && indoor++ > 0) }));
      colliders(u); live.add(u);
      if (++count % 6 === 0) yield;
    }
    built.set(key, list);
    for (const b of [solid, thin, deco]) if (b) chunk.group.add(b);
    chunk.onDispose(() => { built.delete(key); for (const u of list) { u.gone = true; live.delete(u); for (const id of u.ids) phys.removeStatic(id); for (const s of u.spawned) if (s.body) loose.remove(s); u.spawned.length = 0; } for (const b of [solid, thin, deco]) b?.dispose(); });
  } });

  // Full models and single pieces of fruit: only for the chunks around the player.
  chunks.add({ name: 'bazar-fine', radius: NEAR * 1.5 + 8, *build(chunk) {
    const mine = built.get(chunk.cx * 1000 + chunk.cz); if (!mine) return;
    const list = []; yield* units(chunk, true, list); if (chunk.dead) return;
    // What is inside the shops throws no shadow: the walls already do.
    const isIn = (u) => u.kind.startsWith('shell'), fine = batch(list.filter((u) => !isIn(u)), ['D'], mats.solid, 'fine', { castShadow: true, customDepthMaterial: mats.depth }), rooms = batch(list.filter(isIn), ['D'], mats.solid, 'rooms', {}); let count = 0;
    for (let i = 0; i < list.length; i++) {
      const u = mine[i], n = list[i], b = isIn(u) ? rooms : fine; u.dId = put(b, n.D); n.D = null; if (u.dId >= 0) b.setVisibleAt(u.dId, false);
      for (const p of n.piles) { const m = p.mats.length / 16, col = new Uint8Array(m * 4), lit = new Uint8Array(m * 4); for (let j = 0; j < m; j++) { for (let k = 0; k < 3; k++) { col[j * 4 + k] = Math.min(255, p.cols[j * 4 + k] * 255); lit[j * 4 + k] = p.lit[k] * 255; } lit[j * 4 + 3] = p.cols[j * 4 + 3]; } p.n = m; p.mats = new Float32Array(p.mats); p.cols = col; p.lits = lit; p.d = 0; }
      n.uPiles = n.piles; if (++count % 6 === 0) yield;
    }
    if (chunk.dead) { fine?.dispose(); rooms?.dispose(); return; }
    for (let i = 0; i < list.length; i++) { const u = mine[i]; u.fine = isIn(u) ? rooms : fine; u.piles = list[i].uPiles; tier(u); }
    for (const b of [fine, rooms]) if (b) chunk.group.add(b);
    timer = 0;
    chunk.onDispose(() => { for (const u of mine) { u.fine = null; u.dId = -1; u.piles = []; if (!u.gone) tier(u); } fine?.dispose(); rooms?.dispose(); });
  } });

  // Loose crates and baskets only exist close by.
  chunks.add({ name: 'bazar-props', radius: Math.min(150, q.propDist), build(chunk) {
    const list = plan.props.get(chunk.cx * 1000 + chunk.cz); if (!list) return;
    const mine = [], max = q.mobile ? 16 : Math.round(38 * Math.min(1, q.clutter)); for (let i = 0; i < list.length && mine.length < max; i++) { const p = list[i], s = loose.spawn(p.id, p.x, p.y, p.z, p.rot, { tint: p.tint }); if (s) mine.push(s); }
    chunk.onDispose(() => { for (const s of mine) if (s.body) loose.remove(s); });
  } });

  // ---------------------------------------------------------------- per frame
  const piles = [], last = new THREE.Vector3(1e9, 0, 0), byD = (a, b) => a.d - b.d;
  function refresh(p) {
    let n = 0; const near2 = NEAR * NEAR, pile2 = PILE * PILE;
    for (const u of live) {
      const d = (u.x - p.x) ** 2 + (u.z - p.z) ** 2;
      if (u.broken) { if (d > 220 * 220 && ctx.time.t - u.brokenAt > 20) mend(u); continue; }
      const lim = near2 * u.near * u.near, on = d < (u.nearNow ? lim * 1.15 : lim); // a little slack so nothing flickers on the line
      const off = d > (u.farNow ? FAR * FAR * 0.93 : FAR * FAR); if (on !== u.nearNow || off !== u.farNow) { u.nearNow = on; u.farNow = off; tier(u); }
      if (d < pile2 * 1.7) for (const h of u.piles) { h.d = (h.x - p.x) ** 2 + (h.y - p.y) ** 2 + (h.z - p.z) ** 2; if (h.d < pile2) piles[n++] = h; }
    }
    for (let i = n; i < piles.length; i++) piles[i] = null; piles.length = n;
    piles.sort(byD); loose.fill(piles, n);
  }
  events.on('teleport', () => { timer = 0; });

  return {
    signs, loose, plan, live, cellKey, smash,
    update(dt, real) {
      timer -= real; const p = ctx.camera.position;
      if (timer <= 0 || last.distanceToSquared(p) > 16) { timer = 0.3; last.copy(p); refresh(p); }
      loose.update(dt);
    },
  };
}
