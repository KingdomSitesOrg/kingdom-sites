// The railway: a single broad-gauge line up the whole map at x = RAIL_X, its
// telegraph line, three level crossings with barriers and keepers, and a long
// diesel train that comes through every couple of minutes.

import * as THREE from 'three';
import { HALF, RAIL_X } from './layout.js';
import { hash } from '../core/util.js';

const SPEED = 20.8, CARS = 10, LOCO = 18.2, COACH = 20.9, TOP = 0.06, SEG = 32; // 75 km/h
const STAND = 6.2; // barrier posts, metres from the middle of the track measured along the road

const BALLAST = /* glsl */`void surf(vec2 uv, inout Surf s){
  vec2 w=uv+.004*vec2(tnoise(uv,60.,uSeed+20.),tnoise(uv,60.,uSeed+21.)); // break up the straight edges
  vec3 a=tcell(w,40.,.95,uSeed), b=tcell(w,66.,1.,uSeed+4.); float ea=ss(.03,.34,a.y-a.x), eb=ss(.03,.34,b.y-b.x), top=step(.38,a.z), id=mix(b.z,a.z,top), e=mix(eb,ea,top);
  float facet=tnoise(uv,vec2(97.,89.),uSeed+7.), n=tfbm(uv,3.,4,uSeed+9.), f=tnoise(uv,210.,uSeed+11.);
  float r1=fract(id*17.3), r2=fract(id*53.7); vec3 c=mix(srgb(116.,110.,103.),srgb(164.,155.,142.),r1); c=mix(c,srgb(92.,84.,80.),step(.78,r2)*.8); c=mix(c,srgb(146.,122.,104.),step(r2,.18)*.7);
  c*=(.62+.62*facet)*(.88+.24*f); c*=mix(.26,1.,e); c=mix(c,srgb(158.,140.,112.),ss(.42,.75,n)*.42*(1.-.5*e*r1));
  s.albedo=c; s.height=e*(.45+.35*r1+.3*facet)+.05*f-(1.-top)*.12; s.rough=.95; s.ao=mix(.35,1.,e); }`;

export function createRail(ctx, fleet, sim, traffic) {
  const { layout: L, phys, terrain, events, scene, baker, q } = ctx, Y = (z) => L.railY(z), P = sim.player;
  const m = new THREE.Matrix4(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), qt = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), white = new THREE.Color('#ffffff'), tmp = {};
  const paint = (h, seed, dust = 0.8) => { fleet.paint(h, white, white, seed, dust); fleet.write(h, 0, 0, 0, 1, 0); };

  // ------------------------------------------------------------------ ballast: long strips that follow the ground
  const set = baker.bake({ size: q.mobile ? 512 : 1024, surf: BALLAST, normal: 5, seed: 12, tile: 2 });
  const bed = new THREE.MeshStandardMaterial({ map: set.map, normalMap: set.normalMap, roughness: 1, vertexColors: true }); bed.name = 'ballast';
  const prof = [[-3.3, -0.36, 0.95], [-2.2, -0.15, 1.05], [-1.7, -0.10, 0.92], [-0.5, -0.11, 0.62], [0.5, -0.11, 0.62], [1.7, -0.10, 0.92], [2.2, -0.15, 1.05], [3.3, -0.36, 0.95]];
  for (let k = 0; k < 8; k++) {
    const n = 128, pos = [], uv = [], col = [], idx = [], z0 = -HALF + k * 512;
    for (let i = 0; i <= n; i++) { const z = z0 + i * 4, y = Y(z); prof.forEach(([x, dy, c], j) => { const e = j < 2 || j > 5 ? 1 : 0, r = hash(z | 0, j) - 0.5; x += e * r * 0.5; dy += e * (hash(z | 0, j + 20) - 0.5) * 0.09; pos.push(RAIL_X + x, y + dy, z); uv.push(x / 2, z / 2); col.push(c, c * 0.97, c * 0.92); }); }
    for (let i = 0; i < n; i++) for (let j = 0; j < 7; j++) { const a = i * 8 + j; idx.push(a, a + 8, a + 1, a + 1, a + 8, a + 9); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, bed); mesh.name = 'ballast'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; scene.add(mesh);
  }

  // ------------------------------------------------------------------ where the roads cross
  const crossings = sim.crossings;
  for (const road of L.roads) for (let i = 1; i < road.samples.length; i++) {
    const a = road.samples[i - 1], b = road.samples[i]; if ((a.x - RAIL_X) * (b.x - RAIL_X) > 0 || a.x === b.x) continue;
    const t = (RAIL_X - a.x) / (b.x - a.x), s = a.s + (b.s - a.s) * t, p = L.along(road, s, 0, {}), slant = 1 / Math.max(0.5, Math.abs(p.tx)); // skewed roads need more room
    crossings.push({ road, s, x: p.x, y: p.y, z: p.z, rot: p.rot, closed: false, down: 0, stop: STAND * slant + 1.2, off: STAND * slant, pieces: null, arms: [], broken: false });
  }

  // ------------------------------------------------------------------ telegraph line on the east side
  const poles = [];
  for (let z = -HALF + 20; z < HALF - 20; z += 40) {
    let at = null; for (const dz of [0, 5, -5, 10, -10]) { const o = L.occAt(RAIL_X + 7.6, z + dz); if (!(o & (L.OCC.ROAD | L.OCC.LOT | L.OCC.WATER | L.OCC.RESERVED))) { at = z + dz; break; } }
    if (at !== null) { L.reserve?.(RAIL_X + 7.6, at, 0.8, 0.8); poles.push({ x: RAIL_X + 7.6, z: at, y: terrain.height(RAIL_X + 7.6, at), fall: 0, fv: 0, dir: 0, h: null, w: null, id: 0 }); }
  }
  for (const p of poles) p.id = phys.addStatic({ x: p.x, z: p.z, r: 0.14, y0: p.y - 1, y1: p.y + 7, mat: 'wood', breakable: 5200, onBreak: (e) => { p.fv = 0.4; p.dir = Math.atan2(e?.normal ? -e.normal.x : 1, e?.normal ? -e.normal.z : 0); } });

  // Static pieces are taken from the pool only while they can be seen.
  const RANGE = Math.min(q.viewDist, 620), segs = [];
  for (let z = -HALF + SEG / 2; z < HALF; z += SEG) segs.push({ z, h: null });
  const setAt = (x, y, z, rot) => { m.makeRotationY(rot); m.setPosition(x, y, z); return m; };
  let scan = 0;
  function stream() {
    const px = ctx.camera.position.x, pz = ctx.camera.position.z, dx = Math.abs(px - RAIL_X), reach = dx < RANGE ? Math.sqrt(RANGE * RANGE - dx * dx) : -1, lineReach = reach * 0.8;
    for (const s of segs) {
      const near = Math.abs(s.z - pz) < reach + SEG / 2;
      if (near) { if (!s.h) { s.h = fleet.add('track'); if (s.h) paint(s.h, hash(s.z | 0, 3), 0); } if (s.h) { const y0 = Y(s.z - SEG / 2), y1 = Y(s.z + SEG / 2); eu.set(-Math.atan2(y1 - y0, SEG), (s.z | 0) % 64 ? 0 : Math.PI, 0); if (eu.y) eu.x = -eu.x; m.compose(v.set(RAIL_X, (y0 + y1) / 2, s.z), qt.setFromEuler(eu), one); fleet.place(s.h, m); } } else if (s.h) { fleet.remove(s.h); s.h = null; }
    }
    for (let i = 0; i < poles.length; i++) {
      const p = poles[i], near = Math.abs(p.z - pz) < lineReach, n = poles[i + 1];
      if (!near) { if (p.h) { fleet.remove(p.h); p.h = null; } if (p.w) { fleet.remove(p.w); p.w = null; } continue; }
      if (!p.h) { p.h = fleet.add('pole'); if (p.h) paint(p.h, hash(i, 9), 0.6); } if (p.h) placePole(p);
      if (n && n.z - p.z < 62 && !p.fv && !n.fv) { if (!p.w) { p.w = fleet.add('wires'); if (p.w) paint(p.w, 0.5, 0); } if (p.w) { const k = (n.z - p.z) / 40; m.identity(); m.elements[10] = k; m.elements[9] = (n.y - p.y) / 40; m.setPosition(p.x, p.y, p.z); fleet.place(p.w, m); } } else if (p.w) { fleet.remove(p.w); p.w = null; }
    }
    for (const c of crossings) furnish(c, (c.x - px) ** 2 + (c.z - pz) ** 2 < RANGE * RANGE);
  }
  function placePole(p) { v.set(Math.cos(p.dir), 0, -Math.sin(p.dir)); qt.setFromAxisAngle(v, p.fall); m.compose(v.set(p.x, p.y, p.z), qt, one); fleet.place(p.h, m); }

  // ------------------------------------------------------------------ crossing furniture
  const put = (c, name, s, lat, rot, dy = 0) => { const p = L.along(c.road, c.s + s, lat, tmp), h = fleet.add(name); if (!h) return null; paint(h, hash(c.s | 0, s * 7 | 0, lat * 7 | 0)); h.m = new THREE.Matrix4().makeRotationY(p.rot + rot); h.m.setPosition(p.x, Math.abs(lat) > c.road.hw + 0.4 ? terrain.height(p.x, p.z) + dy : p.y + dy, p.z); c.pieces.push(h); return h; };
  const hutSpot = (c) => { for (const [e, f] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) { const x = c.x + e * 6.4, z = c.z + f * (c.road.hw + 5.2); if (!(L.occAt(x, z) & (L.OCC.ROAD | L.OCC.LOT | L.OCC.WATER))) return { x, z, e }; } return null; };
  for (const c of crossings) {
    const hs = hutSpot(c); if (hs) { c.hut = hs; hs.y = terrain.height(hs.x, hs.z); L.reserve?.(hs.x, hs.z, 5, 5); phys.addStatic({ x: hs.x, z: hs.z, hx: 1.22, hz: 1.12, rot: 0, y0: hs.y - 1, y1: hs.y + 2.6, mat: 'brick' }); hs.lamp = ctx.lights.add({ x: hs.x + hs.e * -1.5, y: hs.y + 2.2, z: hs.z, color: '#ffd59a', power: 0.7, halo: 0.6 }); }
    for (const e of [1, -1]) for (const f of [1, -1]) { const p = L.along(c.road, c.s + e * c.off, f * (c.road.hw + 0.75), {}); phys.addStatic({ x: p.x, z: p.z, r: 0.28, y0: p.y - 1, y1: p.y + 1.1, mat: 'metal' }); }
  }
  function furnish(c, near) {
    if (!near) { if (c.pieces) { for (const h of c.pieces) fleet.remove(h); for (const a of c.arms) drop(a); c.pieces = null; c.arms.length = 0; } return; }
    if (c.pieces) { for (const h of c.pieces) fleet.place(h, h.m); return; }
    c.pieces = []; c.arms.length = 0; const w = c.road.hw + 0.75;
    for (const e of [1, -1]) {
      for (const f of [1, -1]) { put(c, 'barrier', e * c.off, f * w, f > 0 ? Math.PI / 2 : -Math.PI / 2, -0.05); const p = L.along(c.road, c.s + e * c.off, f * w, {}), h = fleet.add('arm'); if (h) { paint(h, 0.4, 0.6); c.arms.push({ h, x: p.x, y: p.y + 0.95, z: p.z, rot: p.rot + (f > 0 ? Math.PI / 2 : -Math.PI / 2), len: w - 0.12, id: 0, broken: false }); } }
      const left = e > 0 ? 1 : -1; // sign on the left of those arriving at this side
      put(c, 'crossSign', e * (c.off + 1.3), left * (w + 0.5), e > 0 ? 0 : Math.PI); put(c, 'warnSign', e * (c.off + 62), left * (c.road.hw + c.road.sh + 0.9), e > 0 ? 0 : Math.PI);
    }
    const dk = fleet.add('deck'); if (dk) { paint(dk, 0.3, 0.9); const w2 = 2 * (c.road.hw + 0.35) / Math.max(0.5, Math.abs(Math.sin(c.rot))); dk.m = new THREE.Matrix4().makeScale(1, 1, w2); dk.m.setPosition(RAIL_X, c.y + 0.05, c.z); c.pieces.push(dk); }
    if (c.hut) { const h = fleet.add('hut'); if (h) { paint(h, 0.6); h.m = new THREE.Matrix4().makeRotationY(c.hut.e > 0 ? Math.PI : 0); h.m.setPosition(c.hut.x, c.hut.y, c.hut.z); c.pieces.push(h); } const k = fleet.add('keeper'); if (k) { paint(k, hash(c.s | 0, 5), 0); const kx = c.hut.x - c.hut.e * 2.6, kz = c.hut.z + (c.z > c.hut.z ? 1.6 : -1.6); k.m = new THREE.Matrix4().makeRotationY(Math.atan2(c.x - kx, c.z - kz)); k.m.setPosition(kx, terrain.height(kx, kz), kz); c.pieces.push(k); } }
    for (const h of c.pieces) fleet.place(h, h.m);
  }
  const drop = (a) => { fleet.remove(a.h); if (a.id) { phys.removeStatic(a.id); a.id = 0; } };
  function moveArms(c, dt) {
    const target = c.closed ? 1 : 0; c.down += Math.max(-dt * 0.42, Math.min(dt * 0.5, target - c.down)); if (!c.pieces) return;
    const lights = c.closed || c.down > 0.05 ? 16 : 0, ease = c.down * c.down * (3 - 2 * c.down), ang = (1 - ease) * 1.36;
    for (const h of c.pieces) if (h.piece.name === 'crossSign') fleet.write(h, 0, 0, 0, 1, lights);
    for (const a of c.arms) {
      if (a.broken) continue;
      fleet.write(a.h, 0, 0, 0, 1, lights); const bounce = c.down > 0.96 && c.closed ? 0.006 * Math.sin(ctx.time.t * 9) : 0; eu.set(-ang - bounce, a.rot, 0); qt.setFromEuler(eu); v.set(1, 1, a.len / 6); m.compose(tmpV.set(a.x, a.y, a.z), qt, v); fleet.place(a.h, m);
      if (c.down > 0.85 && !a.id) a.id = phys.addStatic({ x: a.x + Math.sin(a.rot) * a.len / 2, z: a.z + Math.cos(a.rot) * a.len / 2, hx: 0.06, hz: a.len / 2, rot: a.rot, y0: a.y - 0.6, y1: a.y + 0.1, mat: 'wood', breakable: 420, onBreak: (e) => { a.id = 0; a.broken = true; fleet.show(a.h, false); ctx.fx?.debris?.({ pos: e?.point || tmpV.set(a.x, a.y, a.z), vel: ctx.player?.vel, mat: 'wood', count: 14, color: '#c4483c' }); } });
      else if (c.down < 0.7 && a.id) { phys.removeStatic(a.id); a.id = 0; }
    }
  }
  const tmpV = new THREE.Vector3();

  // ------------------------------------------------------------------ the train (state.pos is its middle)
  const cars = [], state = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), active: false, length: LOCO + 1 + (CARS - 1) * COACH, dir: 1 };
  let wait = 14, head = 0, dir = 1, roll = 0, puff = 0;
  function start() {
    dir = -dir; const away = Math.max(700, q.viewDist + 150); head = P.z - dir * away; if (dir > 0) head = Math.max(-HALF - 10, head); else head = Math.min(HALF + 10, head);
    let at = 0; state.active = true; state.dir = dir; state.vel.set(0, 0, SPEED * dir); roll = 0;
    for (let i = 0; i < CARS; i++) {
      const len = i ? COACH : LOCO + 1, c = { back: at + len / 2, len, pieces: [], x: RAIL_X, z: 0, body: null, lights: 0 }; at += len; cars.push(c);
      c.body = phys.addBody({ x: RAIL_X, y: Y(0) + TOP + 0.2, z: head - dir * c.back, hx: 1.5, hy: 1.75, hz: len / 2 - 0.3, mass: i ? 42000 : 90000, knock: 0, kinematic: true, tag: 'train', mat: 'metal', bounce: 0.05, friction: 0.3, data: state });
      for (const n of i ? ['coach', i % 3 ? `coach.${i % 2}` : null] : ['loco']) if (n) { const h = fleet.add(n); if (h) { paint(h, hash(i, 77), 0.75); c.pieces.push(h); } }
    }
    place(0); traffic.train = state;
  }
  function stop() { for (const c of cars) { for (const h of c.pieces) fleet.remove(h); phys.removeBody(c.body); } cars.length = 0; state.active = false; traffic.train = null; wait = 45 + hash(ctx.time.frame, 4) * 35; }
  function place(dt) {
    const mid = head - dir * state.length / 2; state.pos.set(RAIL_X, Y(mid) + TOP + 1.8, mid);
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i], z = head - dir * c.back, h2 = c.len * 0.35, ya = Y(z + dir * h2), yb = Y(z - dir * h2), t = ctx.time.t; c.z = z;
      eu.set(-Math.atan2(ya - yb, h2 * 2), dir > 0 ? 0 : Math.PI, 0.006 * Math.sin(t * 2.3 + i * 1.7)); qt.setFromEuler(eu); v.set(RAIL_X, (ya + yb) / 2 + TOP + 0.008 * Math.sin(t * 5 + i), z); m.compose(v, qt, one);
      const b = c.body; b.quat.copy(qt); b.pos.set(0, b.com + 0.2, 0).applyQuaternion(qt).add(v); b.vel.copy(state.vel);
      const li = (ctx.atm.night > 0.3 ? 1 : 0) | (i === cars.length - 1 ? 2 : 0); for (const h of c.pieces) { fleet.write(h, roll, 0, 0, 1, li); fleet.place(h, m); }
    }
    if (dt > 0 && (puff -= dt) < 0 && Math.abs(head - P.z) < 260 && Math.abs(P.x - RAIL_X) < 260) { puff = 0.12; ctx.fx?.smoke?.(v.set(RAIL_X, Y(head) + TOP + 4.0, head - dir * 10.4), 0.5, 0.75); }
  }
  function update(dt) {
    if (dt > 0) {
      if (!state.active) { if ((wait -= dt) < 0 && (Math.abs(P.x - RAIL_X) < 900 || wait < -60)) start(); } else {
        head += dir * SPEED * dt; roll += SPEED * dt; place(dt);
        const tail = head - dir * state.length; if ((tail - P.z) * dir > 760 || (tail * dir > HALF + 20)) stop();
        // Anything left standing on the line is swept aside.
        for (let i = traffic.vehicles.length - 1; i >= 0; i--) { const u = traffic.vehicles[i]; if (!u.loose && Math.abs(u.x - RAIL_X) < 1.5 + u.k.w && (u.z - head) * dir < u.k.l && (u.z - tail) * dir > 0) traffic.sweep?.(u, state.vel); }
      }
      for (const c of crossings) {
        let shut = false; if (state.active) { const d = (c.z - head) * dir, tail = d + state.length; shut = d < SPEED * 14 && tail > -8; }
        if (shut !== c.closed) { c.closed = shut; events.emit('crossing', { pos: new THREE.Vector3(c.x, c.y + 3, c.z), closed: shut }); if (shut) for (const a of c.arms) if (a.broken && (P.x - c.x) ** 2 + (P.z - c.z) ** 2 > 150 * 150) { a.broken = false; fleet.show(a.h, true); } }
        moveArms(c, dt);
      }
      for (const p of poles) if (p.fv && p.fall < 1.5) { p.fv += Math.sin(p.fall + 0.05) * 2.4 * dt; p.fall = Math.min(1.5, p.fall + p.fv * dt); if (p.h) placePole(p); }
    }
    if (--scan < 0) { scan = 20; stream(); }
  }
  return {
    crossings, train: state, cars, poles, update,
    near: (x, z, r) => Math.abs(x - RAIL_X) < r + 3,
    /** Sends the next train off now (tests, missions). */
    call() { if (!state.active) { start(); } return state; },
    /** Puts the engine at z (tests). */
    jump(z) { head = z; place(0); },
  };
}
