// The countryside people built: village houses and their yards, straw and
// haystacks on the road, guide posts, bridges, river boats, the brick kiln,
// the school and the small mosques. Everything streams in 128 m chunks as two
// layers: `far` (shells, straw, bridges, solid colliders) out to the haze, and
// `near` (doors, frames, washing, loose things, breakables) close to the player.

import * as THREE from 'three';
import { makeRng, clamp, lerp, TAU } from '../core/util.js';
import { paintAtlas } from './rural-atlas.js';
import { createRuralMaterials, Builder, joinBuilders, NullBuilder, PropPool, hide, warp, LAYER as T } from './rural-kit.js';
import * as props from './rural-props.js';
import * as road from './rural-road.js';
import { house } from './rural-houses.js';
import { bridge, planBridges } from './rural-bridges.js';
import { places, planPlaces, createWaterLife, createKilnSmoke } from './rural-places.js';

// Size and weight of the pieces that fly off when something breaks.
const PIECES = {
  brick: { hx: 0.058, hy: 0.035, hz: 0.12, mass: 2.6, mat: 'brick' }, pole: { hx: 0.035, hy: 0.035, hz: 1.6, mass: 8, mat: 'bamboo' },
  post: { hx: 0.075, hy: 0.31, hz: 0.075, mass: 34, mat: 'concrete' }, crate: { hx: 0.3, hy: 0.16, hz: 0.2, mass: 7, mat: 'wood' }, stool: { hx: 0.17, hy: 0.2, hz: 0.14, mass: 4, mat: 'wood' },
};
const RECIPES = { ...pick(props, ['haystack', 'strawPatch', 'tarpHeap', 'grainSheet', 'brickStack', 'sackPile', 'firewood', 'bambooRack', 'heap', 'tubewell', 'stove', 'pots', 'henBaskets', 'cart', 'bicycle', 'clothesline', 'trellis', 'cowshed', 'latrine', 'fence', 'leaningTin', 'log', 'dungStrip']), ...pick(road, ['strip', 'posts', 'kerb', 'mound', 'ramp', 'sign', 'milestone', 'tallpole']), ...places, bridge, house: (E, it) => house(E, it.lot) };
function pick(o, names) { return Object.fromEntries(names.map((n) => { if (!o[n]) throw new Error(`rural: no recipe ${n}`); return [n, o[n]]; })); }

export async function create(ctx) {
  const { layout: L, terrain, phys, scene, q, chunks } = ctx;
  const atlas = paintAtlas(ctx, makeRng(505)), mats = createRuralMaterials(ctx, atlas, makeRng(907));
  const pool = new PropPool(scene, mats.hard, q.mobile ? 520 : 1100);
  props.definePool(pool, atlas); pool.finish();

  const plan = road.planRoadside(ctx, planLot);
  planBridges(ctx, plan.P); planPlaces(ctx, plan.P);

  // What the player has done to the place. Kept while the page is open, so a
  // smashed fence is still smashed when you come back.
  const broken = new Set(), moved = new Map(), slumped = new Map();
  const farRanges = new Map(), farMesh = new Map(), nearLive = new Set(), slumps = new Map(), sinking = [], temps = [];
  const keyOf = (it) => (it.zone ? 'L' : 'I') + it.id, none = new NullBuilder(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), XX = new THREE.Vector3(1, 0, 0);

  /** Everything a recipe needs, for one pass over one chunk. */
  function context(chunk, near) {
    const after = [], F = near ? none : new Builder(4000), X = near ? none : new Builder(800), S = near ? none : new Builder(600), G = near ? none : new Builder(1500), M = near ? none : new Builder(1500), N = near ? new Builder(6000) : none, C = near ? new Builder(2500) : none;
    let loose = 0; const maxLoose = q.mobile ? 18 : 40, ck = `${chunk.cx},${chunk.cz}`;
    const E = {
      ctx, q, r: atlas.r, near, F, X, S, G, M, N, C, after, chunk, h: terrain.height, along: L.along, garment: (...a) => props.garment(E, ...a),
      off: (x, z, rot, lx, lz) => { const c = Math.cos(rot), s = Math.sin(rot); return { x: x + lx * c + lz * s, z: z - lx * s + lz * c }; },
      at: (o, lx, lz, y) => { const p = E.off(o.x, o.z, o.rot, lx, lz); return [p.x, y, p.z]; },
      /** Lowest ground under a thing of half-size r, so no corner hangs in the air. */
      low(x, z, r) { let g = terrain.height(x, z); for (let i = 0; i < 4; i++) g = Math.min(g, terrain.height(x + (i & 1 ? r : -r) * 0.7, z + (i & 2 ? r : -r) * 0.7)); return g; },
      solid(def) { return near ? 0 : chunk.collider(def); },
      brk(def, it, ranges, then, sub = 0, rest = null) {
        if (!near) return;
        const k = `${keyOf(it)}:${sub}`, drop = () => { for (const a of ranges || []) hide(typeof a === 'function' ? a() : a); };
        if (broken.has(k)) { after.push(drop); E.remains(rest); return; }
        chunk.collider({ ...def, onBreak(info) { broken.add(k); drop(); then?.(info); E.remains(rest); } });
      },
      /** Leaves the stump or rubble of something broken. */
      remains(o) { if (!near || !o) return; const id = pool.add(o.name, o.x, o.y, o.z, o.rot); chunk.onDispose(() => pool.remove(id)); },
      /** Remembers a piece of the far mesh so the near half can hide it when it breaks. */
      farRange(it, range, sub = 0) {
        const k = `${keyOf(it)}:${sub}`;
        if (near) return () => farRanges.get(k);
        farRanges.set(k, range); chunk.onDispose(() => farRanges.delete(k)); if (broken.has(k)) after.push(() => hide(range));
        return null;
      },
      loose(name, x, y, z, rot, o = {}) {
        const k = `${ck}/${loose++}`;
        if (!near || loose > maxLoose) return;
        const was = moved.get(k), def = { hx: 0.17, hy: 0.17, hz: 0.17, mass: 5, ...o, x, y, z, rot };
        if (o.lying !== undefined) { def.quat = new THREE.Quaternion().setFromAxisAngle(UP, o.lying).multiply(Q.setFromAxisAngle(XX, Math.PI / 2)); def.y = y + def.hx - (def.com ?? def.hy); }
        const id = pool.add(name, x, y, z, rot); if (id < 0) return;
        const b = phys.addBody({ ...def, tag: `rural:${name}`, onSync(body) { body.moved = true; pool.sync(id, body); } });
        if (was) { phys.wake(b); b.pos.copy(was.p); b.quat.copy(was.q); b.updateShape(); b.moved = true; phys._sleep(b); }
        if (was || def.quat) pool.sync(id, b);
        chunk.onDispose(() => { if (b.moved) moved.set(k, { p: b.pos.clone(), q: b.quat.clone() }); phys.removeBody(b); pool.remove(id); });
      },
      /** A piece thrown when something breaks; cleared away after a while. */
      toss(name, x, y, z, info, mass, standing = false) {
        if (temps.length >= (q.mobile ? 24 : 60)) dropTemp(0);
        const p = PIECES[name], id = pool.add(name, x, y, z, 0); if (id < 0) return;
        const quat = new THREE.Quaternion().setFromAxisAngle(UP, Math.random() * TAU); if (!standing) quat.multiply(Q.setFromAxisAngle(XX, (Math.random() - 0.5) * 1.6));
        const b = phys.addBody({ ...p, mass: mass || p.mass, x, y, z, quat, tag: 'rural:piece', onSync: (body) => pool.sync(id, body) }); pool.sync(id, b); phys.wake(b);
        const k = standing ? 0.6 : 0.35 + Math.random() * 0.45; b.vel.copy(info.vel || V.set(0, 0, 0)).multiplyScalar(k); b.vel.x += (Math.random() - 0.5) * 2.4; b.vel.z += (Math.random() - 0.5) * 2.4; b.vel.y += 1 + Math.random() * 2.6;
        b.ang.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9); if (standing && info.vel) b.ang.set(info.vel.z * 0.5, 0, -info.vel.x * 0.5);
        temps.push({ b, id, t: standing ? 60 : 16 });
      },
      light: (def) => (near ? null : chunk.light(def)),
      onSoft(c, it, range, g) {
        const col = phys.getStatic(c), k = keyOf(it); if (!col) return;
        const s = { it, g, far: range, near: [], k: slumped.get(k) || 0, now: 0, col, top: col.y1 }; slumps.set(k, s); chunk.onDispose(() => slumps.delete(k));
        after.push(() => settle(s, s.k));
        col.onHit = (info) => { if (info.speed < 3.5) return; const want = clamp(0.25 + info.speed / 16, 0, 1); if (want <= s.k) return; s.k = want; slumped.set(k, want); if (!sinking.includes(s)) sinking.push(s); };
      },
      slumpNear(it, range) { const k = keyOf(it); after.push(() => { const s = slumps.get(k); if (!s) return; s.near.push(range); press(range, s, 0, s.now); }); chunk.onDispose(() => { const s = slumps.get(k); if (s) s.near.length = 0; }); },
      dish([x, y, z], r) { N.push(x, y, z, r.range(-0.5, 0.5)); N.bar(T.rust, [0, -0.3, 0], [0, 0.5, 0], 0.022, 6, '#b8b0a4'); N.push(0, 0.6, 0.02, 0, -0.75); N.sheet(T.smooth, 14, 4, (u, v) => [Math.cos(u * TAU) * v * 0.36, Math.sin(u * TAU) * v * 0.36, v * v * 0.09], '#c9ccc8', { two: true, uv: (u, v) => [u * 2, v] }); N.bar(T.rust, [0, -0.34, 0.09], [0, 0, 0.36], 0.009, 4, '#8c8478'); N.box(T.smooth, 0, 0, 0.38, 0.05, 0.05, 0.09, '#e6e2d8', 'xXYyzZ'); N.pop().pop(); },
      roofLine(x0, y, z, w, r) { for (const x of [x0, x0 + w]) N.bar(T.bamboo, [x, y, z], [x, y + 1.7, z], 0.03, 6, '#fff'); N.bar(T.smooth, [x0, y + 1.6, z], [x0 + w, y + 1.58, z], 0.006, 3, '#b9b39c'); for (let t = 0.12; t < 0.85; t += r.range(0.2, 0.32)) props.garment(E, N, x0 + w * t, y + 1.58, z, 0, r.pick(['sari', 'lungi', 'shirt', 'gamcha']), r); },
    };
    return E;
  }

  // ---- haystacks sagging after you drive through them
  const FLAT = q.mobile ? 110 : 190; // beyond this, straw mats and kerbs are a pixel high and are left out
  const shrink = (k) => [1 - 0.62 * k, 1 + 0.34 * k];
  function press(range, s, from, to) { const [y0, w0] = shrink(from), [y1, w1] = shrink(to), ky = y1 / y0, kw = w1 / w0, { x, z } = s.it, g = s.g - 0.12; warp(range, (p) => { p[0] = x + (p[0] - x) * kw; p[2] = z + (p[2] - z) * kw; p[1] = g + (p[1] - g) * ky; }); }
  function settle(s, to) { if (Math.abs(to - s.now) < 1e-4) return; press(s.far, s, s.now, to); for (const n of s.near) press(n, s, s.now, to); s.now = to; s.col.y1 = lerp(s.top, s.g + 0.7, to); s.col.soft = lerp(5, 1.4, to); }
  function dropTemp(i) { const t = temps[i]; phys.removeBody(t.b); pool.remove(t.id); temps.splice(i, 1); }

  const mesh = (chunk, geometry, material, cast) => { if (!geometry) return null; const m = new THREE.Mesh(geometry, material); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; chunk.group.add(m); return m; };
  const itemsOf = (c) => plan.items.get(c.cx * 1000 + c.cz);
  function* build(chunk, near) {
    const list = itemsOf(chunk); if (!list) return;
    const E = context(chunk, near); let t = performance.now();
    for (const it of list) { if (near && it.farOnly) continue; RECIPES[it.k](E, it, makeRng(it.seed)); if (performance.now() - t > 2) { yield; t = performance.now(); } }
    const key = chunk.cx * 1000 + chunk.cz;
    if (near) {
      mesh(chunk, E.N.geometry(), mats.hard, !q.mobile); yield; mesh(chunk, E.C.geometry(), mats.cut, false);
      nearLive.add(key); farMesh.get(key)?.pick(); chunk.onDispose(() => { nearLive.delete(key); farMesh.get(key)?.pick(); });
    } else {
      // Order matters: small flat things first and stand-ins last, so either end can be left out with a draw range.
      const g = joinBuilders([E.S, E.F, E.X]); mesh(chunk, g, mats.hard, true); yield; const c = joinBuilders([E.G, E.M]), cut = mesh(chunk, c, mats.cut, true), s = (g || c)?.boundingSphere;
      if (s) {
        const o = { distant: false, s, pick() { const a = o.distant ? E.F.from : 0; g?.setDrawRange(a, (nearLive.has(key) ? E.F.to : E.X.to) - a); if (c) { const n = o.distant ? E.G.to : E.M.to; c.setDrawRange(0, n); cut.visible = n > 0; } } };
        o.look = () => { const p = ctx.camera.position, d = Math.hypot(s.center.x - p.x, s.center.z - p.z) - s.radius > FLAT; if (d !== o.distant) { o.distant = d; o.pick(); } }; o.pick(); farMesh.set(key, o); chunk.onDispose(() => farMesh.delete(key));
      }
    }
    for (const fn of E.after) fn();
  }
  chunks.add({ name: 'ruralFar', radius: q.viewDist, build: (c) => build(c, false) });
  chunks.add({ name: 'ruralNear', radius: q.propDist * 0.48, build: (c) => build(c, true) });

  const water = createWaterLife(ctx, pool, plan.P.moorings), smoke = createKilnSmoke(ctx);

  // Straw kicked up while driving over the mats.
  const strips = plan.strips, at = {}, kick = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), mat: 'hay', count: 3, spread: 0.8, size: 0.8 };
  let ticks = 0, looks = 0;
  function rustle(dt) {
    const p = ctx.player; ticks -= dt; if (!p || ticks > 0 || p.speed < 5) return;
    ticks = 0.09; if (!p.wheels?.some((w) => w.contact ?? w.grounded ?? true)) return;
    const a = L.roadAt(p.pos.x, p.pos.z, at); if (!a) return;
    for (const s of strips[a.road.id] || []) if (a.s > s.s0 && a.s < s.s1 && a.lat * s.side > s.l1 - 0.5 && a.lat * s.side < s.l0 + 0.8) {
      kick.pos.copy(p.pos).addScaledVector(p.forward, -0.7); kick.pos.y += 0.12; kick.pos.x += (Math.random() - 0.5) * 1.1; kick.pos.z += (Math.random() - 0.5) * 1.1;
      kick.vel.copy(p.vel).multiplyScalar(0.28); kick.vel.y = 1 + p.speed * 0.06; kick.count = p.speed > 14 ? 4 : 2; ctx.fx?.debris(kick); return;
    }
  }

  return {
    plan, pool, mats, atlas, broken,
    update(dt) {
      for (let i = sinking.length - 1; i >= 0; i--) { const s = sinking[i]; if (!slumps.has(keyOf(s.it))) { sinking.splice(i, 1); continue; } settle(s, s.now + (s.k - s.now) * (1 - Math.exp(-9 * dt))); if (s.k - s.now < 0.01) sinking.splice(i, 1); }
      for (let i = temps.length - 1; i >= 0; i--) { temps[i].t -= dt; if (temps[i].t < 0) dropTemp(i); }
      if ((looks -= dt) < 0) { looks = 0.4; for (const o of farMesh.values()) o.look(); }
      rustle(dt); water.update(dt); smoke.update(dt);
    },
  };

  // ------------------------------------------------------------------ yards
  /** A house and the life around it: chosen once, from the lot's own seed. */
  function planLot(P, lot) {
    const r = makeRng(lot.seed ^ 0x5a17), kind = lot.kind, homes = { tinhouse: 1, tinshed: 1, brickhouse: 1, mudhouse: 1 };
    P.add({ k: homes[kind] ? 'house' : kind, x: lot.x, z: lot.z, rot: lot.rot, lot });
    if (!homes[kind]) return;
    const c = Math.cos(lot.rot), s = Math.sin(lot.rot), W = lot.w / 2, D = lot.d / 2;
    const flat = (x, z, R) => { const g = terrain.height(x, z); for (let i = 0; i < 4; i++) if (Math.abs(terrain.height(x + (i & 1 ? R : -R), z + (i & 2 ? R : -R)) - g) > 0.22 + R * 0.12) return false; return true; };
    /** Tries a few spots in a region of the yard. Regions: front, side, back. */
    const put = (k, R, where, extra = {}, tries = 7, rotTo = 0) => {
      for (let i = 0; i < tries; i++) {
        const w = Array.isArray(where) ? r.pick(where) : where, sd = r() < 0.5 ? -1 : 1;
        const lx = w === 'side' ? sd * (W + R + r.range(0.3, 2.6)) : r.range(-W - 1.2, W + 1.2), lz = w === 'front' ? D + R + r.range(0.4, 4.2) : w === 'back' ? -(D + R + r.range(0.4, 5)) : r.range(-D, D + 1);
        const x = lot.x + lx * c + lz * s, z = lot.z - lx * s + lz * c;
        if (!P.open(x, z, R, 0.5, 0.1) || !flat(x, z, R)) continue;
        P.block(x, z, R); if (R > 0.8) L.reserve(x, z, R * 2, R * 2, lot.rot);
        return P.add({ k, x, z, rot: lot.rot + rotTo + r.gauss() * 0.12, ...extra });
      }
      return null;
    };
    const wall = (k, lx, extra) => P.add({ k, x: lot.x + lx * c + (D + 0.55) * s, z: lot.z - lx * s + (D + 0.55) * c, rot: lot.rot, ...extra });
    if (kind === 'tinshed') {
      if (r() < 0.6) wall('brickStack', r.range(-1, 1) * W * 0.6, { w: r.range(1.6, 2.6), rows: r.int(10, 18), tone: r() * 0.4 }); if (r() < 0.6) put('sackPile', 0.9, 'front'); if (r() < 0.6) put('cart', 1.3, ['front', 'side'], {}, 6, r() * 3);
      if (r() < 0.35) put('bambooRack', 1.3, ['side', 'back']); if (r() < 0.4) put('leaningTin', 1.7, 'side', { w: 3.2, h: 2.3 }); if (r() < 0.35) put('heap', 1.2, ['front', 'side'], { r: r.range(0.9, 1.3), h: 0.6, mat: r.pick(['chips', 'sand']) });
      return;
    }
    if (r() < 0.55) put('tubewell', 1.1, ['side', 'front', 'back']);
    if (r() < 0.5) put('stove', 1.1, ['side', 'back', 'front']);
    if (r() < 0.6) put('clothesline', 1.7, ['front', 'side'], { w: r.range(3, 4.6) }, 8, r() < 0.4 ? Math.PI / 2 : 0);
    if (r() < 0.38) put('trellis', 1.8, ['side', 'back', 'front'], { w: r.range(2.6, 3.6), d: r.range(1.8, 2.4) });
    if (r() < 0.3) put('cowshed', 2.2, ['back', 'side'], {}, 8);
    if (r() < 0.45) { const R = r.range(1.2, 1.8); put('haystack', R, ['back', 'side', 'front'], { r: R, h: R * r.range(1.2, 1.5) + 0.3 }, 8); }
    if (r() < 0.4) put('strawPatch', 1.3, 'front', { r: r.range(1.2, 1.9), h: 0.09 });
    if (r() < 0.4) put('firewood', 0.8, ['side', 'back', 'front']);
    if (r() < 0.5) put('pots', 0.8, ['front', 'side']);
    if (r() < 0.5) put('henBaskets', 0.9, ['front', 'side']);
    if (r() < 0.3) put('grainSheet', 1.4, 'front', { w: 2.4, d: 1.7 });
    if (r() < 0.24) put('cart', 1.3, ['front', 'side'], {}, 6, r() * 3); if (r() < 0.28) put('bicycle', 0.7, 'front', {}, 5, 1.2);
    if (r() < 0.26) put('brickStack', 1.3, ['side', 'front'], { tone: r() }); if (r() < 0.2) put('bambooRack', 1.3, ['side', 'back']);
    if (r() < 0.4) put('latrine', 1, 'back', {}, 8, Math.PI * r.pick([0, 0.5, 1]));
    // Fences along the front and sides, with a gap to walk through.
    if (r() < 0.5) for (const [a, b] of [[-W - 1.6, -1.1], [1.1, W + 1.6]]) { const m = (a + b) / 2, lz = D + r.range(1.7, 2.6), x = lot.x + m * c + lz * s, z = lot.z - m * s + lz * c, w = b - a; let ok = true; for (let i = -2; i <= 2 && ok; i++) { const o = (i / 4) * w, px = x + o * c, pz = z - o * s; ok = P.open(px, pz, 0.15, 0.6, 0.1); } if (ok) { P.add({ k: 'fence', x, z, rot: lot.rot, w }); for (let i = -2; i <= 2; i++) P.block(x + (i / 4) * w * c, z - (i / 4) * w * s, w / 8); } }
  }
}
