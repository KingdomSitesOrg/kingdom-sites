// Living traffic: puts vehicles on the roads around the player, gives each a
// solid body, draws them through the fleet, and deals with what happens when a
// race-fast rickshaw meets them. The railway lives in world/rail.js and is
// started from here because trains, barriers and traffic belong together.

import * as THREE from 'three';
import { clamp, makeRng, wrapAngle } from '../core/util.js';
import { createFleet } from './vehicles.js';
import { createNet } from './traffic-net.js';
import { createSim, KINDS } from './traffic-sim.js';
import { createRail } from '../world/rail.js';
import { RICK_Z, VAN_Z, BIKE_Z } from './traffic-light.js';

const GREENS = ['#1f7a45', '#19683c', '#2a8a4c', '#176048', '#237a58'];
const PAINTS = {
  rickshaw: ['#8a2a22', '#1f5f7a', '#2a6b3c', '#b5762a', '#5a2f6a', '#23367a'], easybike: [...GREENS, '#1f5f9a', '#a82a24'], cng: ['#1e6b3a', '#1a5f36', '#256f42'], motorcycle: ['#9a1f1c', '#17181a', '#1d3f8a', '#5a5d60', '#b04a18'],
  nosimon: ['#2b5f8a', '#a5342a', '#2f6b3f', '#c08a22'], truck: ['#d9a21e', '#d08f18', '#c9b03a', '#b5441f', '#2d6f8a'], bus: ['#b5503a', '#c9c2ae', '#2f6a8f', '#3a7a4c', '#c59a2f', '#8a3a4a'], car: ['#cfcec8', '#d0cfc9', '#b9bab8', '#8f9596', '#22262b', '#7d1f20', '#d1cec2'],
  microbus: ['#cecdc6', '#b9bbb8', '#8f9391', '#c9c5b6', '#4a5a66'], ambulance: ['#d2d1ca'], pickup: ['#2b4d7a', '#cac9c1', '#8f9596', '#a52a22', '#2f5a44'], tractor: ['#b3261e', '#1f5f9a', '#a82f1a'], van: ['#7c2420'], bicycle: ['#1c1f22'],
};
const TRIMS = ['#23487a', '#1d5a86', '#2a6b4a', '#a83228', '#c9a23a', '#1f6a6f', '#d9d2bd', '#6a2f5a'];
const PEDAL_AT = { rickshaw: RICK_Z, van: VAN_Z, bicycle: BIKE_Z };
const SMOKES = new Set(['truck', 'bus', 'tractor', 'nosimon', 'car', 'microbus', 'pickup', 'ambulance', 'cng', 'motorcycle']);
const TRAILER = { w: 1.03, l: 1.72, h: 1.6, hitch: 2.35, back: 1.35 };

export async function create(ctx) {
  const { layout: L, q, phys, events, terrain, atm } = ctx, rng = makeRng(20260), cam = ctx.camera;
  const net = createNet(L), sim = createSim(L, net, rng), fleet = createFleet(ctx);
  const vehicles = sim.list, wrecks = [], jumpers = [], P = sim.player, want = q.traffic;
  const FAR = Math.min(q.viewDist * 0.8, 430), NEAR = Math.min(105, FAR * 0.4);
  const m = new THREE.Matrix4(), m2 = new THREE.Matrix4(), qt = new THREE.Quaternion(), qa = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color(), col2 = new THREE.Color();
  const fwd = new THREE.Vector3(), loc = {}, loc2 = {}, ra = {};

  // Every place a vehicle can appear: a point each 26 m of road.
  const spots = [];
  for (const road of L.roads) for (let s = 13; s < road.length - 8; s += 26) { const p = L.along(road, s, 0, loc); spots.push({ road, s, x: p.x, z: p.z, w: { highway: 1.5, city: 2.4, cityst: 1.0, bazar: 2.6, bandh: 0.9, rural: 0.9, dirt: 0.7 }[road.type] }); }

  // ------------------------------------------------------------------ making and unmaking
  const pick = (a) => a[Math.floor(rng() * a.length)];
  function recipe(kind) {
    const r = rng(), P3 = pick(['pedal.a', 'pedal.b', 'pedal.c', 'pedal.a']);
    switch (kind) {
      case 'rickshaw': return [kind, P3, r < 0.75 ? `rickshaw.${Math.floor(r * 4)}` : null];
      case 'van': return [kind, P3, r < 0.78 ? `van.${pick(['sacks', 'bananas', 'furniture', 'jute', 'people1', 'people1', 'people2', 'people2'])}` : null];
      case 'bicycle': return [kind, P3, r < 0.42 ? `bicycle.${pick(['milk', 'sack', 'lady'])}` : null];
      case 'motorcycle': return [kind, `motorcycle.${r < 0.45 ? 1 : r < 0.82 ? 2 : 3}`];
      case 'easybike': return [kind, 'easybike.driver', r < 0.85 ? `easybike.${r < 0.2 ? 0 : r < 0.5 ? 1 : 2}` : null];
      case 'cng': return [kind, 'cng.driver', r < 0.8 ? `cng.${r < 0.35 ? 0 : 1}` : null];
      case 'nosimon': return [kind, 'nosimon.driver', r < 0.85 ? `nosimon.${r < 0.42 ? 'sacks' : 'people'}` : null];
      case 'truck': return [kind, 'truck.crew', `truck.${pick(['sand', 'bricks', 'bamboo', 'jute'])}`];
      case 'bus': return [kind, `bus.${r < 0.4 ? 0 : 1}`, r > 0.3 ? 'bus.roof' : null];
      case 'car': return [kind, 'car.people'];
      case 'microbus': case 'ambulance': return [kind, 'microbus.people'];
      case 'pickup': return [kind, 'pickup.driver', r < 0.8 ? `pickup.${r < 0.45 ? 'crates' : 'men'}` : null];
      default: return [kind, 'tractor.driver'];
    }
  }
  function body(v, w, h, l, com, mass, knock, x, y, z, hitBy) {
    const b = phys.addBody({ x, y, z, hx: w, hy: h / 2, hz: l, com, mass, knock, kinematic: true, tag: 'traffic', mat: 'metal', friction: 0.55, bounce: 0.16, angDrag: 0.9, data: v, onKnock: hitBy, onHit: (e) => bumped(v, e) });
    return b;
  }
  function make(kind, spot, dir) {
    const v = sim.make(kind, spot.road, dir, spot.s), k = v.k;
    if ((v.next.s0 - v.s) * v.dir < 3) return null;
    if (fleet.freeCount < 14) return null;
    v.pieces = []; v.seed = rng(); v.roll = rng() * 9; v.steer = 0; v.rot = Math.atan2(v.tx, v.tz); v.pitch = 0; v.lean = 0; v.bob = rng() * 9; v.fade = 0; v.dmg = 0; v.hot = 0; v.age = 0; v.miss = 99; v.missed = false; v.touched = 0; v.gone = false; v.lit = rng() < 0.93; v.lat = 0;
    v.pos = new THREE.Vector3(v.x, v.y, v.z); v.vel = new THREE.Vector3(); v.len = k.l * 2;
    col.set(pick(PAINTS[kind])); const j = 0.88 + rng() * 0.2; col.multiplyScalar(j); col2.set(kind === 'van' ? pick(['#23487a', '#1d5a86', '#23487a', '#2a6b4a', '#6d3a2a']) : kind === 'cng' ? pick(['#23302a', '#2c2f2c', '#1f2a24']) : pick(TRIMS));
    const dust = 0.55 + rng() * 0.45 - (kind === 'car' || kind === 'ambulance' ? 0.3 : 0);
    v.paint = col.getHex(); v.trimc = col2.getHex();
    for (const name of recipe(kind)) { if (!name) continue; const h = fleet.add(name); if (!h) continue; fleet.paint(h, col, col2, v.seed, dust); h.off = name.startsWith('pedal') ? PEDAL_AT[kind] : 0; h.rider = name.startsWith('pedal') || /driver|crew|people|lady|^motorcycle\.|^rickshaw\.|^easybike\.|^cng\./.test(name); v.pieces.push(h); }
    v.body = body(v, k.w, k.h, k.l, k.com, k.mass, k.knock, v.x, v.y, v.z, (e) => knocked(v, e));
    v.trailer = null; v.trail = 0;
    if (k.trailer && rng() < 0.8) {
      const T = { tow: v, k: null, pieces: [], x: 0, y: 0, z: 0, rot: v.rot, pitch: 0, fx: 0, fz: 1, v: 0, vx: 0, vz: 0, hx: TRAILER.w, hz: TRAILER.l, road: v.road, s: v.s, lat: 0, loose: false, isPlayer: false, roll: rng() * 9, dmg: 0 };
      const a = Math.sin(v.rot), c = Math.cos(v.rot), d = TRAILER.back + TRAILER.hitch; T.x = v.x - a * d; T.z = v.z - c * d; T.y = v.y;
      for (const name of ['trailer', pick(['trailer.paddy', 'trailer.bricks'])]) { const h = fleet.add(name); if (h) { fleet.paint(h, col, col2, v.seed, dust); h.off = 0; h.rider = false; T.pieces.push(h); } }
      T.body = body(v, TRAILER.w, TRAILER.h, TRAILER.l, 0.8, 2200, 5200, T.x, T.y, T.z, (e) => knocked(v, e)); v.trailer = T; v.trail = TRAILER.back + TRAILER.hitch + TRAILER.l - v.k.l; v.len += v.trail; sim.obs.push(T);
    }
    vehicles.push(v); sim.obs.push(v);
    return v;
  }
  const drop = (a, x) => { const i = a.indexOf(x); if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); } };
  function kill(v) {
    v.gone = true; sim.remove(v); drop(sim.obs, v); drop(wrecks, v);
    for (const h of v.pieces) fleet.remove(h); v.pieces.length = 0; phys.removeBody(v.body);
    if (v.trailer) { for (const h of v.trailer.pieces) fleet.remove(h); drop(sim.obs, v.trailer); phys.removeBody(v.trailer.body); v.trailer = null; }
    for (let i = jumpers.length - 1; i >= 0; i--) if (jumpers[i].v === v) { fleet.remove(jumpers[i].h); jumpers[i] = jumpers[jumpers.length - 1]; jumpers.pop(); }
  }
  const visible = (x, z, y = 1) => { v2.set(x - cam.position.x, 0, z - cam.position.z); const d = v2.length(); return d < 6 || v2.dot(fwd) / d > 0.5; };

  /** Tries to put one more vehicle somewhere sensible. first: filling the world before anyone looks. */
  let cursor = 0;
  function spawn(first) {
    const n = spots.length, px = P.x, pz = P.z, sp = Math.hypot(P.vx, P.vz), slow = clamp(1 - sp / 24, 0, 1), rMin = first ? 24 : NEAR * (1 - slow * 0.35), rMax = first ? FAR * (0.9 - slow * 0.25) : FAR; let best = null, bw = 0;
    for (let i = 0; i < 46; i++) { // look at a different handful each time
      cursor = (cursor + 1 + Math.floor(rng() * 37)) % n; const c = spots[cursor], dx = c.x - px, dz = c.z - pz, d = Math.hypot(dx, dz); if (d < rMin || d > rMax) continue;
      if (!first && d < FAR * 0.72 && visible(c.x, c.z) && (d > 220 || !phys.blocked(cam.position.x, cam.position.z, c.x, c.z, P.y + 2.4))) continue; // never in plain view
      const ahead = sp > 3 ? (dx * P.vx + dz * P.vz) / (d * sp) : 0; let w = c.w * (0.3 + rng()) * (1 + ahead * Math.min(1, sp / 22) * 0.95) * (first ? 1.5 - slow * d / FAR : slow > 0.4 ? 1.7 - d / FAR : 0.6 + d / FAR);
      if (P.road === c.road) w *= 1 + Math.min(1.2, sp / 25); if (w > bw) { bw = w; best = c; }
    }
    if (!best) return null;
    let total = 0, kind = 'van'; const where = best.road.type; for (const k in KINDS) { const w = KINDS[k].where[where]; total += w; if (rng() * total < w) kind = k; }
    let dir = rng() < 0.5 ? 1 : -1; if (sp > 14 && best.road === P.road && rng() < 0.35) { const t = L.along(best.road, best.s, 0, loc); dir = t.tx * P.vx + t.tz * P.vz > 0 ? -1 : 1; } // rather more oncoming
    const room = 7 + KINDS[kind].l * 1.6;
    for (const u of sim.obs) { const d2 = (u.x - best.x) ** 2 + (u.z - best.z) ** 2; if (d2 < (room + u.hz) ** 2) return null; }
    for (const c of sim.crossings) if (c.road === best.road && Math.abs(c.s - best.s) < 14) return null;
    if (rail.near(best.x, best.z, 8)) return null;
    const v = make(kind, best, dir); if (!v) return null;
    if (KINDS[kind].light && where !== 'highway' && where !== 'city' && rng() < (where === 'bazar' ? 0.3 : 0.1) && !L.bridgeAt(best.road, best.s) && (v.next.s0 - v.s) * v.dir > 20) { v.parked = true; v.v = 0; v.o = v.oT = Math.min(best.road.hw + best.road.sh * 0.5, sim.edgeRoom(v)); }
    if (first) v.fade = 1;
    pose(v, 0.016, true); return v;
  }

  // ------------------------------------------------------------------ crashes
  const localHit = (v, b, point, out) => { b.place(v1, qt); return out.copy(point).sub(v1).applyQuaternion(qt.conjugate()); };
  function dent(v, e, k) {
    const add = clamp(e.impulse / (v.k.mass * k + 500), 0, 1); v.dmg = Math.min(1, v.dmg + add); if (add < 0.02) return;
    localHit(v, v.body, e.point, v2); v2.x = clamp(v2.x, -v.k.w, v.k.w); v2.y = clamp(v2.y, 0.3, v.k.h * 0.7); v2.z = clamp(v2.z, -v.k.l, v.k.l); for (const h of v.pieces) if (!h.rider) fleet.dent(h, v2.x, v2.y, v2.z);
  }
  function bumped(v, e) {
    if (e.player) v.touched = 1.5; dent(v, e, 9);
    if (!v.loose && v.shock < 1 && e.speed > 0.4) { v.shock = 1.6 + rng() * 2; honk(v, 'angry'); }
  }
  function knocked(v, e) {
    if (v.loose) return; if (e.player) v.touched = 3;
    v.loose = true; v.loose_t = 0; v.conn = v.conn || null; sim.release(v); v.conn = null; v.pass = null; wrecks.push(v); v.hot = SMOKES.has(v.kind) && e.impulse > v.k.knock * 1.6 ? 1 : 0; dent(v, e, 5);
    v.body.ang.y += (rng() - 0.5) * 0.8;
    if (v.trailer) { const t = v.trailer.body; if (t.kinematic) { t.kinematic = false; t.asleep = false; t.vel.set(v.vx, 0, v.vz); phys.awake.add(t); } v.trailer.loose = true; if (v.body.kinematic) { v.body.kinematic = false; v.body.asleep = false; v.body.vel.set(v.vx, 0, v.vz); } }
    if (v.k.light || v.kind === 'tractor') bail(v, e);
    if (e.impulse > 700) ctx.fx?.debris?.({ pos: e.point, vel: v.body.vel, mat: v.k.mass > 400 ? 'metal' : 'wood', count: Math.min(14, 4 + e.impulse / 900) });
  }
  const groundAt = (x, z) => { const r = L.roadAt(x, z, ra); return r && r.edge < 0.2 ? Math.max(r.y + 0.03, terrain.height(x, z)) : terrain.height(x, z); };
  /** Riders leap off sideways, land on their feet or hands, get up and shake a fist. */
  function bail(v, e) {
    let n = 0; const by = e.by?.vel || v.body.vel, sp = Math.hypot(by.x, by.z) || 1, sx = by.z / sp, sz = -by.x / sp;
    for (const h of v.pieces) {
      if (!h.rider) continue; fleet.show(h, false); if (n >= 3 || jumpers.length > 11) continue;
      const count = /people|\.[12]$|\.3$/.test(h.piece.name) && !h.piece.name.startsWith('pedal') ? 2 : 1;
      for (let i = 0; i < count && n < 3; i++, n++) {
        const j = fleet.add('jump.0'); if (!j) return; let side = (n % 2 ? -1 : 1) * (((v.x - (e.by?.pos.x ?? v.x)) * sx + (v.z - (e.by?.pos.z ?? v.z)) * sz) >= 0 ? 1 : -1);
        const ax = v.x, az = v.z, d = 3.2 + rng() * 1.8; let ok = false; for (let t = 0; t < 2 && !ok; t++) { const tx = ax + sx * side * d, tz = az + sz * side * d; ok = !phys.blocked(ax, az, tx, tz, v.y + 1) && terrain.waterLevel(tx, tz) < terrain.height(tx, tz) + 0.05; if (!ok) side = -side; }
        const f = 2.6 + rng() * 1.3; col.setHex(v.paint); col2.setHex(v.trimc); fleet.paint(j, col, col2, (v.seed + n * 0.137) % 1, 0);
        jumpers.push({ v, h: j, x: ax - v.fx * n * 0.75, y: v.y + 0.35, z: az - v.fz * n * 0.75, vx: sx * side * f * (ok ? 1 : 0.3) + v.vx * 0.22 - v.fx * n * 0.9, vy: 3.6 + rng() * 0.8, vz: sz * side * f * (ok ? 1 : 0.3) + v.vz * 0.22 - v.fz * n * 0.9, t: 0, pose: 0, rot: Math.atan2(sx * side, sz * side), ground: 0 });
      }
    }
  }
  function moveJumper(j, dt) {
    j.t += dt;
    if (j.pose === 0) {
      j.vy -= 9.8 * dt; j.x += j.vx * dt; j.z += j.vz * dt; j.y += j.vy * dt; const g = groundAt(j.x, j.z);
      if (j.y <= g && j.vy < 0) { j.y = g; j.pose = 1; j.t = 0; fleet.swap(j.h, 'jump.1'); ctx.fx?.dust?.(v1.set(j.x, g, j.z), v2.set(0, 0.6, 0), 0.5); }
    } else if (j.pose === 1) {
      const k = Math.exp(-6 * dt); j.vx *= k; j.vz *= k; j.x += j.vx * dt; j.z += j.vz * dt; j.y = groundAt(j.x, j.z);
      if (j.t > 0.9) { j.pose = 2; j.t = 0; fleet.swap(j.h, 'jump.2'); }
    } else { // turn to whoever did this
      j.rot += clamp(wrapAngle(Math.atan2(P.x - j.x, P.z - j.z) - j.rot), -3 * dt, 3 * dt);
      if (j.pose === 2 && j.t > 9) { j.pose = 3; fleet.swap(j.h, 'stand'); }
    }
    m.makeRotationY(j.rot); m.setPosition(j.x, j.y, j.z); fleet.write(j.h, 0, 0, 0, 1, 0); fleet.place(j.h, m);
  }

  // ------------------------------------------------------------------ sounds and near misses
  let hush = 0; const honkMsg = { pos: null, kind: '', why: '' };
  function honk(v, why) { if (hush > 0 || v.gone || (v.x - P.x) ** 2 + (v.z - P.z) ** 2 > 170 * 170) return; hush = 0.28; honkMsg.pos = v.pos; honkMsg.kind = v.kind; honkMsg.why = why; events.emit('honk', honkMsg); }
  sim.honk = honk;
  function nearMiss(v, dt) {
    v.touched -= dt; const dx = P.x - v.x, dz = P.z - v.z, f = dx * v.fx + dz * v.fz, l = Math.abs(dx * v.fz - dz * v.fx), hl = v.k.l + P.hz;
    if (Math.abs(f) < hl && P.speed > 16.7) { if (v.touched > 0) v.missed = true; v.miss = Math.min(v.miss, Math.max(0, l - v.k.w - P.hx)); } else if (v.miss < 99) {
      if (v.miss < 1.1 && !v.missed && v.touched <= 0) events.emit('nearmiss', { pos: v.pos.clone(), dist: v.miss, kind: v.kind, speed: P.speed });
      v.miss = 99; v.missed = false;
    }
  }

  // ------------------------------------------------------------------ placing a vehicle for this frame
  function pose(v, dt, snap) {
    const k = v.k, half = k.wb / 2;
    sim.locate(v, 0, v); sim.locate(v, half, loc); const yf = loc.y; sim.locate(v, -half, loc2);
    if (v.conn && v.cs < half) loc2.y = v.y; const slope = Math.atan2(yf - (v.conn ? v.y * 2 - yf : loc2.y), k.wb);
    const sp = Math.max(3, v.v), yaw = Math.atan2(v.tx, v.tz) + Math.atan2(v.ov, sp), old = v.rot;
    v.rot = snap ? yaw : v.rot + wrapAngle(yaw - v.rot) * Math.min(1, dt * 14); v.fx = Math.sin(v.rot); v.fz = Math.cos(v.rot);
    const w = dt > 0 ? wrapAngle(v.rot - old) / dt : 0, st = snap ? 0 : clamp(Math.atan2(w * k.wb, Math.max(1.5, v.v)), -0.6, 0.6); v.steer += (st - v.steer) * Math.min(1, dt * 6); v.roll += v.v * dt; v.bob += v.v * dt;
    // Rough roads shake things; braking dips the nose; bends lean the body (inwards on two wheels).
    const type = v.road.type, rough = (type === 'dirt' ? 1 : type === 'bandh' || type === 'rural' ? 0.45 : 0.16) * Math.min(1, v.v / 5) * (k.mass > 5000 ? 0.45 : 1), two = k.w < 0.5;
    v.pitch = slope + rough * 0.011 * Math.sin(v.bob * 1.9 + v.seed * 9) + clamp(-v.a * 0.0042, -0.02, 0.03); const lean = two ? Math.atan(-w * v.v / 9.8) * -1 : w * v.v * 0.012; v.lean += (clamp(lean, -0.5, 0.5) - v.lean) * Math.min(1, dt * 5);
    v.y += 0.03 + rough * 0.012 * Math.sin(v.bob * 2.7 + v.seed * 20);
    v.vx = v.fx * v.v; v.vz = v.fz * v.v; v.vel.set(v.vx, slope * v.v, v.vz); v.pos.set(v.x, v.y, v.z);
    eu.set(-v.pitch, v.rot, two ? -v.lean : v.lean + rough * 0.012 * Math.sin(v.bob * 1.3 + v.seed * 5)); qt.setFromEuler(eu);
    const b = v.body; b.quat.copy(qt); b.pos.set(0, b.com, 0).applyQuaternion(qt).add(v.pos); b.vel.copy(v.vel); b.ang.set(0, w, 0);
    m.compose(v.pos, qt, one); draw(v, dt, m);
    if (v.trailer) tow(v, dt);
  }
  function tow(v, dt) { // the axle follows the hitch
    const T = v.trailer, hx = v.x - v.fx * TRAILER.back, hz = v.z - v.fz * TRAILER.back, dx = hx - T.x, dz = hz - T.z, l = Math.hypot(dx, dz) || 1; T.fx = dx / l; T.fz = dz / l; T.rot = Math.atan2(T.fx, T.fz);
    T.x = hx - T.fx * TRAILER.hitch; T.z = hz - T.fz * TRAILER.hitch; const r = L.roadAt(T.x, T.z, ra); T.y = (r ? r.y : v.y - 0.03) + 0.03; if (r) { T.road = r.road; T.s = r.s; T.lat = r.lat; }
    T.v = v.v; T.vx = T.fx * v.v; T.vz = T.fz * v.v; T.roll += v.v * dt; v1.set(T.x, T.y, T.z); eu.set(-Math.atan2(v.y - T.y, 3.7), T.rot, 0.008 * Math.sin(v.bob * 1.7)); qt.setFromEuler(eu);
    const b = T.body; b.quat.copy(qt); b.pos.set(0, b.com, 0).applyQuaternion(qt).add(v1); b.vel.set(T.vx, 0, T.vz); m.compose(v1, qt, one);
    for (const h of T.pieces) { fleet.write(h, T.roll, 0, T.dmg, v.fade, (atm.night > 0.3 ? 1 : 0) | (v.a < -1.1 ? 2 : 0)); fleet.place(h, m); } fleet.ground(m, TRAILER.w, TRAILER.l, false, v.fade);
  }
  function draw(v, dt, mat) {
    const dark = atm.night > 0.3 && v.lit && !(v.parked && !v.loose), li = v.loose ? 0 : (dark ? 1 : 0) | (v.a < -1.1 || v.v < 0.2 ? 2 : 0) | (v.blink === 4 ? 4 : v.blink === 8 ? 8 : 0) | (v.kind === 'ambulance' ? 16 : 0);
    for (const h of v.pieces) { fleet.write(h, v.parked ? 1.1 : v.roll, v.steer, h.rider ? 0 : v.dmg, v.fade, li); if (h.off) { m2.makeTranslation(0, 0, h.off).premultiply(mat); fleet.place(h, m2); } else fleet.place(h, mat); }
    fleet.ground(mat, v.k.w, v.k.l, dark && v.kind !== 'bicycle' && !v.loose && v.fade > 0.5, v.fade);
  }
  function wreck(v, dt) {
    v.loose_t += dt; const b = v.body; b.place(v.pos, qt); v.x = v.pos.x; v.y = v.pos.y; v.z = v.pos.z; v.vel.copy(b.vel); v.vx = b.vel.x; v.vz = b.vel.z; v.v = 0; fwd2.set(0, 0, 1).applyQuaternion(qt); const l = Math.hypot(fwd2.x, fwd2.z) || 1; v.fx = fwd2.x / l; v.fz = fwd2.z / l;
    v.roll += (v.vx * v.fx + v.vz * v.fz) * dt; m.compose(v.pos, qt, one); up.set(0, 1, 0).applyQuaternion(qt); draw(v, dt, m);
    if ((++v.think & 15) === 0) { const r = L.roadAt(v.x, v.z, ra); v.road = r && r.edge < 1.5 ? r.road : null; if (r) { v.s = r.s; v.lat = r.lat; } }
    if (v.trailer) { const T = v.trailer; T.body.place(v1, qt); T.x = v1.x; T.y = v1.y; T.z = v1.z; T.v = 0; T.vx = T.body.vel.x; T.vz = T.body.vel.z; T.road = v.road; m.compose(v1, qt, one); for (const h of T.pieces) { fleet.write(h, T.roll, 0, v.dmg * 0.5, 1, 0); fleet.place(h, m); } }
    if (v.hot > 0 && (v.puff = (v.puff || 0) - dt) < 0) { v.puff = 0.16; v.hot = Math.max(0, v.hot - 0.0045); v1.set(0, v.k.h * 0.45, v.k.l * 0.72).applyQuaternion(qt).add(v.pos); ctx.fx?.smoke?.(v1, 0.35 + v.hot * 0.7, 0.75); }
  }
  const fwd2 = new THREE.Vector3(), up = new THREE.Vector3();

  // ------------------------------------------------------------------ the frame
  const api = { vehicles, train: null, fleet, sim, wrecks, jumpers, kinds: KINDS, fill(n = want) { for (let i = 0, t = 0; vehicles.length < n && t < n * 14; t++, i++) spawn(true); }, make: (kind, road, s, dir = 1) => { const r = typeof road === 'string' ? L.road[road] : road, v = make(kind, { road: r, s }, dir); if (v) { v.fade = 1; pose(v, 0.016, true); } return v; }, clear() { while (vehicles.length) kill(vehicles[vehicles.length - 1]); } };
  /** Something unstoppable (the train) has caught a vehicle. */
  api.sweep = (v, vel) => { const b = v.body; b.kinematic = false; b.asleep = false; phys.awake.add(b); b.vel.set((v.x < L.RAIL_X ? -1 : 1) * (2 + rng() * 3), 2.4, vel.z * 0.7); b.ang.set(rng() - 0.5, (rng() - 0.5) * 4, (rng() - 0.5) * 3); knocked(v, { impulse: v.k.knock * 2, point: v.pos.clone().setY(v.y + 0.8), by: { vel, pos: v.pos }, player: false }); };
  const rail = createRail(ctx, fleet, sim, api); sim.obs.push(P); api.rail = rail; api.crossings = rail.crossings;
  let timer = 0, lastX = 1e9, lastZ = 1e9, ready = false;

  function readPlayer() {
    const p = ctx.player; if (!p) return; const cx = ctx.rig?.state === 'free' && ctx.focus ? ctx.focus : p.pos;
    P.x = p.pos.x; P.y = p.pos.y; P.z = p.pos.z; P.vx = p.vel.x; P.vz = p.vel.z; P.speed = P.v = Math.hypot(P.vx, P.vz); P.fx = p.forward?.x ?? 0; P.fz = p.forward?.z ?? 1; P.hx = p.body.hx; P.hz = p.body.hz; P.horn = !!ctx.input?.horn;
    const r = p.road; if (r) { P.road = r.road; P.s = r.s; P.lat = r.lat; } else P.road = null; void cx;
  }
  api.update = (dt) => {
    readPlayer(); cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); hush -= dt; fleet.begin();
    if ((P.x - lastX) ** 2 + (P.z - lastZ) ** 2 > 150 * 150) { // arrived somewhere new: refill out of thin air
      for (let i = vehicles.length - 1; i >= 0; i--) { const v = vehicles[i]; if ((v.x - P.x) ** 2 + (v.z - P.z) ** 2 > FAR * FAR || (v.x - P.x) ** 2 + (v.z - P.z) ** 2 < 144) kill(v); }
      if (!ready || dt > 0) { ready = true; api.fill(); }
    }
    lastX = P.x; lastZ = P.z;
    rail.update(dt);
    if (dt > 0) sim.update(dt);
    for (let i = vehicles.length - 1; i >= 0; i--) {
      const v = vehicles[i]; v.age += dt; if (v.fade < 1) v.fade = Math.min(1, v.fade + dt * 0.8);
      if (v.loose) wreck(v, dt); else pose(v, dt, false);
      nearMiss(v, dt);
      const d2 = (v.x - P.x) ** 2 + (v.z - P.z) ** 2, far = FAR + 70;
      if (d2 > far * far || (d2 > (FAR * 0.55) ** 2 && v.age > 4 && !visible(v.x, v.z) && (P.speed > 12 ? (v.x - P.x) * P.vx + (v.z - P.z) * P.vz < 0 : v.stuck > 14)) || (v.loose && v.loose_t > 16 && d2 > 55 * 55 && !visible(v.x, v.z)) || (v.loose && v.y < -20)) kill(v);
    }
    for (let i = 0; i < jumpers.length; i++) moveJumper(jumpers[i], dt);
    if (dt > 0 && (timer -= dt) < 0) { timer = P.speed > 25 ? 0.07 : 0.2; const n = Math.round(want * (1 - atm.night * 0.4) * (ctx.game?.state === 'race' ? 0.4 : 1)); if (vehicles.length - wrecks.length * 0.5 < n) spawn(false); }
    fleet.end();
  };
  readPlayer();
  return api;
}
