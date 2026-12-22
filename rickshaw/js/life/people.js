// Everyone on foot: who is out, what they do, and how they get out of the way.
// Nobody is ever hit. Three things make sure of that: people look ahead and
// jump early, anyone near the path steps back, and at the end of every frame
// whoever would still be inside the swept box of a vehicle is thrown clear.

import * as THREE from 'three';
import { makeRng, clamp, wrapAngle } from '../core/util.js';
import { createCrowd } from './people-crowd.js';
import { createPlaces, standing, CELL } from './people-places.js';
import { createThreats, probeWall } from './people-threats.js';
import { dress } from './people-look.js';
import { OPT } from './people-body.js';
import { createAnimals } from './animals.js';

const PI = Math.PI, FARES = 6;
const AMBIENT = 0, STEP = 1, DODGE = 2, DOWN = 3, RISE = 4, REACT = 5, RETURN = 6, FARE = 7;
// Things only shown while the matching move plays.
const ONLY = { STOOL: /^sit$/, LOAD: /^carry/, POT: /^pot$/, TOOL: /^rake$/ };
const LOW = /^(sit|floor|squat|chores)$/;

export async function create(ctx) {
  const { q, layout: L, terrain, phys, events } = ctx, cap = q.people, slots = cap + FARES, R = q.peopleDist, half = L.HALF;
  const breathe = () => new Promise((r) => setTimeout(r, 0));
  const crowd = await createCrowd(ctx, slots, breathe), clips = crowd.clips, places = createPlaces(ctx), threats = createThreats(ctx);
  const rnd = Math.random, road = {}, way = {};
  const make = (slot) => ({
    slot, on: false, kind: 'lungi', type: 'man', child: false, female: false, spot: null, x: 0, y: 0, z: 0, rot: 0, scale: 1, st: AMBIENT, t: 0,
    a: clips.idle, b: clips.idle, an: 'idle', ta: 0, tb: 0, ra: 1, blend: 0, bs: 5, hy: 0, hp: 0, wind: 0, blink: 0, fade: 0, want: 1, wide: false, airborne: false,
    mask: 0, dropped: false, acts: null, act: 0, actT: 0, s: 0, lat: 0, shift: 0, dir: 1, gait: 'walk', pace: 1, phase: 0, gx: 0, gz: 0, home: 0, hx: 0, hz: 0, hr: 0, hy0: 0,
    sx: 0, sz: 0, mx: 0, mz: 0, mt: 1, sg: 1, face: 0, lead: 1.2, calm: 0, angry: 0, rnd: 0, danger: 0, id: slot, fare: null, yT: 0, waved: 0,
  });
  const folk = Array.from({ length: slots }, (_, i) => make(i)), free = [];
  for (let i = cap - 1; i >= 0; i--) free.push(folk[i]);
  let alive = 0, posed = null;

  // ------------------------------------------------------------------ small helpers
  const ground = (x, z) => terrain.height(x, z); // includes pavements and bridge walkways
  function show(p) { // which of the things they carry are out right now
    let m = p.mask; for (const k in ONLY) if (m & (1 << OPT[k]) && (!ONLY[k].test(p.an) || (p.dropped && k !== 'STOOL'))) m &= ~(1 << OPT[k]);
    crowd.setMask(p.slot, m);
  }
  function play(p, name, fade = 0.28, rate = 1, at = 0) {
    if (p.an === name && clips[name].loop) { p.ra = rate; return; }
    p.b = p.a; p.tb = p.ta; p.blend = fade > 0 ? 1 : 0; p.bs = 1 / Math.max(fade, 0.01); p.a = clips[name]; p.an = name; p.ta = at; p.ra = rate; show(p);
  }
  const strideSpeed = (p, name) => (clips[name].stride / clips[name].dur) * p.scale;
  /** Walks towards a point; returns the distance left. */
  function steer(p, x, z, speed, clip, dt, fade = 0.3) {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 1e-3) return 0;
    const want = Math.atan2(dx, dz), turn = wrapAngle(want - p.rot), k = Math.min(1, dt * 6); p.rot += turn * k;
    const v = speed * clamp(1.15 - Math.abs(turn) * 0.6, 0.15, 1); if (p.an !== clip) play(p, clip, fade, v / strideSpeed(p, clip)); else p.ra = v / strideSpeed(p, clip);
    const m = Math.min(d, v * dt); p.x += Math.sin(p.rot) * m; p.z += Math.cos(p.rot) * m; p.moved = true; return d - m;
  }
  const facing = (p, rot, dt, rate = 5) => { p.rot += wrapAngle(rot - p.rot) * Math.min(1, dt * rate); };
  const walkOf = (p) => (p.gait === 'carry' || p.gait === 'pot' ? (p.dropped ? (p.female ? 'glide' : 'walk') : p.gait) : p.gait);

  // ------------------------------------------------------------------ arriving and leaving
  function wear(p, outfit) { crowd.wear(p.slot, outfit); p.kind = outfit.kind; p.type = outfit.type; p.scale = outfit.scale; p.child = outfit.child; p.female = outfit.female; p.mask = outfit.rows[28]; p.dropped = false; }
  function reset(p, seed) { const r = makeRng(seed); p.on = true; p.st = AMBIENT; p.t = 0; p.shift = 0; p.phase = 0; p.calm = 0; p.angry = 0; p.danger = 0; p.rnd = r(); p.lead = r.range(0.95, 1.4); p.hy = p.hp = 0; p.blend = 0; p.an = ''; p.fare = null; p.airborne = false; p.waved = 0; return r; }
  function arrive(spot, instant) {
    // Never inside a wall, a heap or another person.
    let x = spot.x, z = spot.z;
    if (!spot.inside) {
      let ok = !probeWall(phys, terrain, x, z, 0.3) && !crowded(x, z, spot.wide);
      for (let i = 0; i < 16 && !ok; i++) { const a = spot.rot + i * 2.399, d = 0.35 + i * 0.1; x = spot.x + Math.sin(a) * d; z = spot.z + Math.cos(a) * d; ok = !probeWall(phys, terrain, x, z, 0.3) && !crowded(x, z, spot.wide); }
      if (!ok) { spot.dead = true; return; }
    }
    const p = free.pop(), r = reset(p, spot.seed);
    wear(p, dress(r, { type: spot.type, extras: spot.extras, city: L.zoneAt(x, z) === 'city' }));
    p.spot = spot; spot.owner = p; p.hx = p.x = x; p.hz = p.z = z; p.hr = p.rot = spot.rot; p.hy0 = spot.y || 0; p.y = p.yT = ground(x, z) + p.hy0; p.fade = instant ? 1 : 0; p.want = 1; p.wide = !!spot.wide;
    p.gait = spot.gait || (p.female ? 'glide' : p.type === 'oldman' ? 'stroll' : p.child ? 'walk' : r() < 0.35 ? 'stroll' : 'walk'); p.pace = (spot.pace ? makeRng(spot.pace)() : r()) * 0.3 + 0.86; if (p.type === 'oldman' || p.type === 'oldwoman') p.pace *= 0.8;
    p.acts = spot.acts || standing(r, p.type); p.act = 0; p.actT = r.range(3, 11); p.dir = spot.dir || 1; p.s = spot.s || 0; p.lat = spot.lat || 0;
    if (spot.do === 'walk' || spot.do === 'path') play(p, walkOf(p), 0, p.pace, r() * 2); else if (spot.do === 'play') { p.gx = x; p.gz = z; p.actT = r() * 2; play(p, 'idle', 0, 1, r() * 5); } else play(p, p.acts[0], 0, r.range(0.9, 1.1), r() * 8);
    if (spot.do === 'cross') { p.phase = 0; p.actT = r.range(1, 9); }
    alive++;
  }
  function leave(p) { if (p.spot) { p.spot.owner = null; p.spot = null; } p.on = false; alive--; if (p.slot < cap) free.push(p); }
  const crowded = (x, z, wide) => { for (let i = 0; i < slots; i++) { const o = folk[i]; if (o.on && (o.x - x) ** 2 + (o.z - z) ** 2 < (wide && o.wide ? 1.1 : wide || o.wide ? 0.75 : 0.24)) return true; } return false; };

  // Chooses the nearest spots to fill, so the crowd is thickest around you whatever the limit.
  const bins = new Int32Array(64), cand = []; let cut = R, sel = 0, fx = 1e9, fz = 1e9, first = true;
  /** Distance as the crowd sees it: at speed, places behind you count as further away and places ahead as nearer. In town other streets count as further. */
  let hx = 0, hz = 0, lean = 0, here = null;
  const weigh = (x, z, s) => { const dx = x - fx, dz = z - fz, d = Math.hypot(dx, dz); return d * s.prio * (d > 12 ? 1 - (lean * (dx * hx + dz * hz)) / d : 1) * (here && s.rid !== here && d > 45 ? 1.7 : 1); };
  function select(dt) {
    const f = ctx.focus || ctx.player.pos, jump = Math.hypot(f.x - fx, f.z - fz) > 45; sel -= dt; if (sel > 0 && !jump) return; sel = 0.2; fx = f.x; fz = f.z;
    const T0 = threats.list[0]; hx = T0.dx; hz = T0.dz; lean = clamp((T0.v - 3) / 45, 0, 0.42);
    here = L.zoneAt(fx, fz) === 'city' ? L.roadAt(fx, fz, road)?.road.id || here : null; // in town the next street is hidden by houses
    const all = jump || first; first = false; let budget = all ? 1e9 : 2; bins.fill(0); cand.length = 0;
    const c0 = Math.floor((fx - R + half) / CELL), c1 = Math.floor((fx + R + half) / CELL), d0 = Math.floor((fz - R + half) / CELL), d1 = Math.floor((fz + R + half) / CELL);
    for (let i = c0; i <= c1; i++) for (let j = d0; j <= d1; j++) {
      const had = places.cells.size, c = places.cell(i, j, budget > 0); if (places.cells.size > had) budget--; if (!c) continue;
      for (const s of c.spots) { if (s.dead) continue; const o = s.owner, x = o ? o.x : s.x, z = o ? o.z : s.z, d = weigh(x, z, s); if (d > R || (x - fx) ** 2 + (z - fz) ** 2 > R * R) continue; s.d = d; bins[Math.min(63, Math.floor((d / R) * 64))]++; if (!o) cand.push(s); }
    }
    places.prune();
    // Fewer people are out late at night.
    const h = ctx.atm.hour, late = h > 22.5 || h < 4.5 ? 0.25 : h > 20 ? 0.6 : h < 6 ? 0.5 : 1; let room = Math.floor(cap * late * 0.93), k = 0; // a few places stay free for the changeover
    while (k < 64 && room - bins[k] >= 0) room -= bins[k++]; cut = (k / 64) * R;
    for (let i = 0; i < cap; i++) { const p = folk[i]; if (!p.on || !p.spot) continue; const d = weigh(p.x, p.z, p.spot); if (d > cut * 1.12 + 6) { if (all || d > R + 30 || (lean > 0.1 && (p.x - fx) * hx + (p.z - fz) * hz < -12)) leave(p); else p.want = 0; } else p.want = 1; }
    cand.sort((a, b) => a.d - b.d); for (const s of cand) { if (!free.length) break; if (s.d <= cut) arrive(s, all); }
  }

  /** Streets are built after people start turning up; whoever then finds a stall where they stood moves over. */
  let turn = 0;
  function tidy(P) {
    for (let n = 0; n < 5; n++) {
      const p = folk[(turn = (turn + 1) % cap)]; if (!p.on || !p.spot || p.st !== AMBIENT || p.spot.inside || p.fade < 0.02 || !probeWall(phys, terrain, p.x, p.z, 0.16)) continue; const s = p.spot; if (s.do === 'walk') { detour(p, p.slot); continue; }
      let x = 0, z = 0, ok = false; for (let i = 0; i < 26 && !ok; i++) { const a = s.rot + i * 2.399, d = 0.4 + i * 0.09; x = p.x + Math.sin(a) * d; z = p.z + Math.cos(a) * d; ok = !probeWall(phys, terrain, x, z, 0.3) && !crowded(x, z, s.wide); }
      if (!ok) { s.dead = true; leave(p); continue; }
      p.hx = x; p.hz = z; if (s.do === 'stay' || s.do === 'play') { s.x = x; s.z = z; }
      if (Math.hypot(p.x - P.x, p.z - P.z) < 32) { p.st = RETURN; p.t = 0; } else { p.x = x; p.z = z; p.moved = true; p.y = p.yT = ground(x, z) + p.hy0; }
    }
  }

  // ------------------------------------------------------------------ getting out of the way
  function dodge(p, T, ttc, la) {
    let sg = la > 0 ? 1 : -1; const need = T.side + 0.5;
    if (Math.abs(la) < need * 0.75) { // in the middle of it: prefer the open side
      const a = L.roadAt(p.x, p.z, road); if (a && Math.abs(la) < 0.3) { const k = (-a.tz * T.px + a.tx * T.pz) * a.lat; if (Math.abs(k) > 0.05) sg = k > 0 ? 1 : -1; }
      const blocked = (g) => probeWall(phys, terrain, p.x + T.px * g * 1.6, p.z + T.pz * g * 1.6, 0.35) || probeWall(phys, terrain, p.x + T.px * g * 2.8, p.z + T.pz * g * 2.8, 0.35);
      if (blocked(sg) && (need + Math.abs(la)) / Math.max(0.15, ttc - 0.1) < 9 && !blocked(-sg)) sg = -sg;
    }
    const D = Math.max(0.5, need + 0.35 - la * sg), time = Math.max(0.12, ttc - 0.1), dive = D / time > 3.4 || (T.v > 10 && p.rnd < 0.55 && !/old/.test(p.type)); let far = D + (dive ? 1.05 : 0.3);
    while (far > D + 0.1 && probeWall(phys, terrain, p.x + T.px * sg * far, p.z + T.pz * sg * far, 0.3)) far -= 0.3; // land beside the stall, not in it
    p.st = DODGE; p.t = 0; p.sg = sg; p.T = T; p.sx = p.x; p.sz = p.z; p.mx = T.px * sg * far; p.mz = T.pz * sg * far; p.mt = clamp(time, 0.16, dive ? 0.62 : 0.55); p.face = Math.atan2(T.px * sg, T.pz * sg); p.danger = dive ? 1 : 0; p.wide = false;
    play(p, dive ? 'dive' : 'leap', 0.09); spill(p, T);
    events.emit('dodge', { pos: { x: p.x, y: p.y, z: p.z }, dive, child: p.child, female: p.female });
  }
  function spill(p, T) { // whatever was on the head goes flying, the person does not
    if (p.dropped || !(p.mask & ((1 << OPT.LOAD) | (1 << OPT.POT)))) return; p.dropped = true; show(p);
    ctx.fx?.debris({ pos: { x: p.x, y: p.y + 1.7 * p.scale, z: p.z }, vel: { x: T.dx * 2, y: 2.5, z: T.dz * 2 }, mat: p.mask >> 14 ? 'paper' : 'leaf', count: 16, spread: 1 });
  }
  function stepBack(p, T, sg, dist) {
    p.st = STEP; p.t = 0; p.sg = sg; p.T = T; p.sx = p.x; p.sz = p.z; p.mx = T.px * sg * dist; p.mz = T.pz * sg * dist; p.mt = 0.3 + dist * 0.42; p.face = Math.atan2(-T.px * sg - T.dx * 0.6, -T.pz * sg - T.dz * 0.6); p.calm = 1.6 + p.rnd; p.wide = false; play(p, dist > 0.5 ? 'backoff' : 'recoil', 0.12, (dist / p.mt) / strideSpeed(p, 'backoff'));
  }
  /** Checks one person against one vehicle. */
  function watch(p, T) {
    const rx = p.x - T.x, rz = p.z - T.z, al = rx * T.dx + rz * T.dz; if (al < -T.back - 0.6 || al > T.look) return;
    if (p.y > T.y + 2.4 || p.y < T.y - 9) return;
    const la = rx * T.px + rz * T.pz, a = Math.abs(la), ttc = Math.max(0, al - T.front - 0.35) / T.v, need = T.side + 0.5; if (a > need + 3) return;
    const busy = p.st === DODGE || p.st === FARE;
    if (a < need + 0.1 + Math.min(0.5, ttc * 0.35) && ttc < p.lead * (T.player ? 1 : 0.8)) { if (!busy || (p.st === FARE && p.fare.mode !== 'board' && p.fare.mode !== 'go')) { if (T.v < 3.2) { if (p.calm <= 0.4) stepBack(p, T, la > 0 ? 1 : -1, need + 0.35 - a); } else dodge(p, T, ttc, la); } return; }
    if (!busy && p.st !== DOWN && p.st !== RISE && p.calm <= 0 && T.v > 6 && ttc < 0.95 && a < need + 0.4 + 1.3 * ttc) stepBack(p, T, la > 0 ? 1 : -1, 0.5 + 0.5 * p.rnd);
  }
  /** Last word: nobody ends the frame inside, or just in front of, a vehicle. Works from the real outline of the pose. */
  function keepClear(p, T) {
    const rx = p.x - T.x, rz = p.z - T.z; if (rx * rx + rz * rz > T.near || p.y - T.y > 1.9 || T.y - p.y > 2.1) return;
    const al = rx * T.dx + rz * T.dz; if (al - crowd.reach(p, -T.dx, -T.dz) > T.front + 0.1 || al + crowd.reach(p, T.dx, T.dz) < -T.back - 0.1) return;
    const la = rx * T.px + rz * T.pz, sg = p.st === DODGE && p.T === T ? p.sg : la > 0 ? 1 : -1, need = () => T.side + 0.12 + crowd.reach(p, -T.px * sg, -T.pz * sg) - ((p.x - T.x) * T.px + (p.z - T.z) * T.pz) * sg; let push = need(); if (push <= 0) return;
    const f = p.st === FARE && p.fare; if (f && T.player && (f.mode === 'board' || f.mode === 'go' || f.mode === 'off')) { if (T.v < 2.8) return; if (f.mode !== 'off') f.mode = 'wait'; }
    const move = (d) => { p.x += T.px * sg * d; p.z += T.pz * sg * d; p.sx += T.px * sg * d; p.sz += T.pz * sg * d; p.moved = true; }; move(push);
    if (T.v > 3 && p.st !== DODGE) {
      const calm = p.st !== DOWN && p.st !== RISE; p.sg = sg; p.T = T; p.st = DODGE; p.t = 0.2; p.sx = p.x; p.sz = p.z; p.mx = T.px * sg * 1.6; p.mz = T.pz * sg * 1.6; p.mt = 0.5; p.face = Math.atan2(T.px * sg, T.pz * sg); p.danger = 1; p.wide = false; play(p, 'dive', 0.05, 1, 0.12); spill(p, T);
      if ((push = need()) > 0) move(push); // the new pose may stick out further
      if (calm) events.emit('dodge', { pos: { x: p.x, y: p.y, z: p.z }, dive: true, child: p.child, female: p.female });
    }
  }

  // ------------------------------------------------------------------ what each person does
  /** Where across the road somebody walks, `shift` metres nearer the middle than usual. */
  const laneOf = (p, shift) => { const r = p.spot.road, base = L.bridgeAt(r, p.s) ? Math.sign(p.lat) * Math.min(Math.abs(p.lat), r.hw - 0.55) : p.lat; return base - Math.sign(base) * shift; };
  const openAt = (p, shift) => { L.along(p.spot.road, p.s + p.dir * 1.35, laneOf(p, shift), way); return !probeWall(phys, terrain, way.x, way.z, 0.3); }, ROUND = [0.6, -0.6, 1.1, -1.1, 1.6, 2.2, 2.9, 3.6];
  /** Round lamp posts, stalls and people coming the other way, then back to the usual line once it is clear. */
  function detour(p, i) {
    const met = meet(p, i); if (!met && openAt(p, p.shift)) { if (p.shift) { const n = Math.abs(p.shift) < 0.15 ? 0 : p.shift - Math.sign(p.shift) * 0.14; if (openAt(p, n)) p.shift = n; } return; }
    if (met) { if (p.shift < 1.2 && openAt(p, p.shift + 0.5)) p.shift += 0.5; return; } for (const o of ROUND) if (openAt(p, o)) { p.shift = o; return; }
  }
  function ambient(p, dt) {
    const s = p.spot; if (!s) return;
    if (s.do === 'walk') {
      const v = strideSpeed(p, walkOf(p)) * p.pace, lat = laneOf(p, p.shift);
      L.along(s.road, p.s + p.dir * 1.8, lat, way); const h = Math.atan2(way.x - p.x, way.z - p.z), al = Math.cos(wrapAngle(h - (way.rot + (p.dir > 0 ? 0 : PI)))); p.s += p.dir * v * dt * Math.max(0, al);
      const gap = Math.hypot(way.x - p.x, way.z - p.z); steer(p, way.x, way.z, gap > 4 ? v * 1.5 : v, walkOf(p), dt); if (gap > 9) { const a = L.roadAt(p.x, p.z, road); if (a && a.road === s.road) p.s = a.s; }
      if (p.s < 2.5 || p.s > s.road.length - 2.5) { p.dir = p.s < 2.5 ? 1 : -1; p.lat = -p.lat; p.shift = 0; } // round the corner and back along the other side
    } else if (s.do === 'path') {
      if (p.actT > 0 && p.phase === 2) { p.actT -= dt; facing(p, p.home, dt); if (p.actT <= 0) p.phase = p.sg > 0 ? 1 : 0; return; }
      const to = p.phase === 1, d = steer(p, to ? s.x : s.x2, to ? s.z : s.z2, strideSpeed(p, walkOf(p)) * p.pace, walkOf(p), dt); if (d < 0.4) { p.sg = to ? -1 : 1; p.phase = 2; p.actT = 1.5 + rnd() * 6; p.home = p.rot + (rnd() < 0.5 ? 1.57 : -1.57); play(p, /^carry/.test(walkOf(p)) ? 'carryStand' : p.female ? 'poised' : 'idle'); }
    } else if (s.do === 'cross') cross(p, s, dt);
    else if (s.do === 'play') {
      if (p.phase === 1) { if (steer(p, p.gx, p.gz, strideSpeed(p, 'run') * (0.72 + p.rnd * 0.2), 'run', dt, 0.18) < 0.35) { p.phase = 0; p.actT = rnd() < 0.55 ? 0.05 : 1 + rnd() * 3; if (p.actT > 0.5) play(p, rnd() < 0.4 ? 'cheer' : rnd() < 0.5 ? 'point' : 'akimbo', 0.2); } } else if ((p.actT -= dt) < 0) {
        const a = rnd() * 6.283, d = s.R * Math.sqrt(rnd()), x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d, o = L.roadAt(x, z, road); if (!(o && o.edge < 0.4) && !probeWall(phys, terrain, x, z, 0.35) && !probeWall(phys, terrain, (x + p.x) / 2, (z + p.z) / 2, 0.35)) { p.gx = x; p.gz = z; p.phase = 1; } else p.actT = 0.1; }
    } else if (p.acts.length > 1 && (p.actT -= dt) < 0) { p.actT = 4 + rnd() * 9; p.act = (p.act + 1) % p.acts.length; play(p, p.acts[p.act], 0.5, 0.9 + rnd() * 0.2); }
  }
  /** Waits for a gap, looks, walks over, comes back later. */
  function cross(p, s, dt) {
    if (p.phase % 2 === 0) {
      const sd = p.phase === 0 ? 1 : -1; L.along(s.road, s.s, s.lat * sd, way); facing(p, Math.atan2(-Math.sign(s.lat) * sd * -way.tz, -Math.sign(s.lat) * sd * way.tx), dt, 3); if ((p.actT -= dt) > 0) return;
      if (threats.clear(p.x, p.z, s.road.hw * 2 + 2, 5.5)) p.phase++; else p.actT = 0.4;
    } else { const sd = p.phase === 1 ? -1 : 1; L.along(s.road, s.s, s.lat * sd, way); if (steer(p, way.x, way.z, strideSpeed(p, walkOf(p)) * Math.max(1, p.pace) * 1.1, walkOf(p), dt) < 0.3) { p.phase = (p.phase + 1) % 4; p.actT = 5 + rnd() * 16; play(p, p.acts[0], 0.35); } }
  }
  const mood = (p) => (p.child ? (rnd() < 0.7 ? 'cheer' : 'point') : p.female ? (rnd() < 0.5 ? 'fist' : 'talk') : rnd() < 0.72 ? 'fist' : 'talk');
  function live(p, dt, P) {
    p.t += dt; if (p.calm > 0) p.calm -= dt;
    switch (p.st) {
      case AMBIENT: ambient(p, dt); break;
      case STEP: { const k = Math.min(1, p.t / p.mt); p.x = p.sx + p.mx * k; p.z = p.sz + p.mz * k; p.moved = true; facing(p, p.face, dt, 8); if (k >= 1 && p.an === 'backoff') play(p, p.female ? 'poised' : 'idle', 0.2); if (p.t > p.mt + 0.9 + p.rnd * 1.4) settle(p); break; }
      case DODGE: {
        const k = Math.min(1, p.t / p.mt), e = 1 - (1 - k) * (1 - k); p.x = p.sx + p.mx * e; p.z = p.sz + p.mz * e; p.moved = k < 1; facing(p, p.face, dt, 16); p.airborne = k > 0.15 && k < 0.95;
        if (p.t > Math.max(p.mt, p.a.dur)) { p.airborne = false; if (p.danger) { p.st = DOWN; p.t = 0; p.actT = 0.25 + p.rnd * 1.3; p.wide = true; } else { p.st = REACT; p.t = 0; p.actT = 1.2 + p.rnd * 2; play(p, rnd() < 0.55 ? mood(p) : p.female ? 'poised' : 'akimbo', 0.3); } }
        break; }
      case DOWN: if (p.t > p.actT) { p.st = RISE; p.t = 0; play(p, 'rise', 0.12); } break;
      case RISE: if (p.t > clips.rise.dur) { p.wide = false; p.st = REACT; p.t = 0; p.actT = 2 + p.rnd * 2.4; play(p, rnd() < 0.8 ? mood(p) : 'akimbo', 0.3); } break;
      case REACT: facing(p, Math.atan2(P.x - p.x, P.z - p.z), dt, 6); if (p.t > p.actT) settle(p); break;
      case RETURN: { const g = p.child ? 'walk' : p.gait === 'carry' || p.gait === 'pot' ? (p.female ? 'glide' : 'walk') : p.gait; if (p.hx === undefined || p.t > 14 || steer(p, p.hx, p.hz, strideSpeed(p, g) * 1.05, g, dt) < 0.25) { if (Math.abs(wrapAngle(p.hr - p.rot)) > 0.15 && p.t < 14) { if (/walk|glide|stroll/.test(p.an)) play(p, 'idle', 0.25); facing(p, p.hr, dt, 5); } else { p.st = AMBIENT; p.yT = ground(p.x, p.z) + p.hy0; p.act = 0; p.actT = 4 + rnd() * 6; p.wide = !!p.spot?.wide; play(p, p.acts[0], 0.45); } } break; }
      case FARE: fareLive(p, dt, P); break;
      default:
    }
  }
  function settle(p) {
    p.t = 0; if (p.fare) { p.st = FARE; play(p, p.fare.wave ? 'hail' : 'idle', 0.3); return; }
    const d = p.spot?.do; if (d === 'walk' || d === 'path') { p.st = AMBIENT; if (p.phase === 2) p.phase = p.sg > 0 ? 1 : 0; } else if (d === 'play') { p.st = AMBIENT; p.phase = 0; p.actT = 0.5; } else if (d === 'cross') { p.st = AMBIENT; if (p.phase % 2 === 0) { p.hx = p.x; p.actT = 3; } } else p.st = RETURN;
    if (d === 'cross') p.phase = p.phase % 2 ? p.phase : p.phase + (Math.sign(((L.roadAt(p.x, p.z, road)?.lat ?? p.spot.lat)) * p.spot.lat) === (p.phase === 0 ? 1 : -1) ? 0 : 1);
  }
  /** Heads turn after a fast rickshaw; children wave at it. */
  function look(p, dt, P, v) {
    let hy = 0, hp = 0; const dx = P.x - p.x, dz = P.z - p.z, d = Math.hypot(dx, dz);
    if (d < 30 && p.st !== DOWN && p.st !== DODGE && p.st !== RISE && (v > 2 || p.rnd > 0.6 || p.fare)) { const a = wrapAngle(Math.atan2(dx, dz) - p.rot); if (Math.abs(a) < 2.1) hy = clamp(a, -1.15, 1.15); hp = clamp((p.y + 1.45 * p.scale - P.y - 0.9) / Math.max(1.5, d), -0.3, 0.35); if (LOW.test(p.an)) hp = -0.12; if (p.an === 'gather' || p.an === 'rake' || p.an === 'chores') { hy *= 0.45; hp = -0.25; }
      if (p.child && p.st === AMBIENT && d < 24 && d > 5 && p.waved <= 0 && (v > 3 || p.rnd < 0.3)) { p.waved = 9 + rnd() * 12; if (rnd() < 0.6) { p.st = REACT; p.t = 0; p.actT = 1.6 + rnd() * 1.6; play(p, rnd() < 0.5 ? 'greet' : 'cheer', 0.22); } } }
    if (p.waved > 0) p.waved -= dt; const k = Math.min(1, dt * 5); p.hy += (hy - p.hy) * k; p.hp += (hp - p.hp) * k; p.wind += ((d < 9 && v > 9 ? Math.min(1, v / 30) : 0) - p.wind) * Math.min(1, dt * 4);
  }
  function horn(P, T) { // people on and beside the road ahead make room
    for (let i = 0; i < slots; i++) {
      const p = folk[i]; if (!p.on || p.calm > 0.6 || p.st === DODGE || p.st === DOWN || p.st === RISE || p.st === FARE || p.spot?.inside) continue;
      const rx = p.x - P.x, rz = p.z - P.z, d = Math.hypot(rx, rz); if (d > 38) continue; const al = rx * T.dx + rz * T.dz, la = rx * T.px + rz * T.pz, off = Math.abs(la), lane = T.side + 1.7 + al * 0.03;
      if (al < -1 || (d > 14 && T.v < 1.2)) continue; const sg = la > 0 ? 1 : -1;
      if (off < lane) { if (rnd() < 0.6) stepBack(p, T, sg, Math.min(2.6, lane + 0.2 - off)); } else if (off < lane + 1.6 + al * 0.04 && !LOW.test(p.an) && rnd() < 0.3) stepBack(p, T, sg, 0.35 + rnd() * 0.5); // those already at the edge only edge back
    }
  }

  // ------------------------------------------------------------------ passengers
  function fareLive(p, dt, P) {
    const f = p.fare, pl = ctx.player;
    if (f.mode === 'wait') { facing(p, f.wave ? Math.atan2(P.x - p.x, P.z - p.z) : f.rot, dt, 4); if (p.an !== (f.wave ? 'hail' : p.acts[p.act])) play(p, f.wave ? 'hail' : p.acts[p.act], 0.3); if (f.done && pl.vel.length() < 1.6) f.mode = 'go'; }
    else if (f.mode === 'go') { // round to the left of the rickshaw, never through it
      if (pl.vel.length() > 2.8) { f.mode = 'wait'; return; }
      const fw = pl.forward, lf = pl.left, l = Math.hypot(fw.x, fw.z) || 1, ax = fw.x / l, az = fw.z / l, bx = lf.x, bz = lf.z, lz = (p.x - P.x) * ax + (p.z - P.z) * az, lx = (p.x - P.x) * bx + (p.z - P.z) * bz;
      let gx = 1.0, gz = -0.35; if (lx < 0.75) { const e = lz > -0.2 ? 2.05 : -2.05; if (Math.abs(lz) < 1.7) { gx = lx < -0.9 ? lx : -1.15; gz = e; } else { gx = 1.2; gz = e; } }
      const d = steer(p, P.x + bx * gx + ax * gz, P.z + bz * gx + az * gz, strideSpeed(p, p.female ? 'glide' : 'walk') * 1.35, p.female ? 'glide' : 'walk', dt); if (gx === 1.0 && d < 0.18) { f.mode = 'board'; p.t = 0; play(p, 'board', 0.15); }
    } else if (f.mode === 'board') {
      const lf = pl.left; if (pl.vel.length() > 3) { f.mode = 'wait'; return; } facing(p, Math.atan2(-lf.x, -lf.z), dt, 10); const k = clamp((p.t - 0.35) / 0.7, 0, 1), fw = pl.forward; p.x += (P.x + lf.x * (1.0 - 0.75 * k) + fw.x * -0.45 - p.x) * Math.min(1, dt * 9); p.z += (P.z + lf.z * (1.0 - 0.75 * k) + fw.z * -0.45 - p.z) * Math.min(1, dt * 9); p.moved = true;
      if (p.t > clips.board.dur) { f.mode = 'riding'; p.fade = p.want = 0; const d = f.done; f.done = null; d?.(); }
    } else if (f.mode === 'off') { p.ta = Math.max(0, clips.board.dur - p.t); p.ra = 0; const lf = pl.left, k = clamp(p.t / 0.8, 0, 1); p.x = f.sx + lf.x * 0.85 * k; p.z = f.sz + lf.z * 0.85 * k; p.moved = true; if (p.t > clips.board.dur) { f.mode = 'away'; p.t = 0; p.ra = 1; } }
    else if (f.mode === 'away') { const g = p.female ? 'glide' : 'walk'; if (steer(p, f.gx, f.gz, strideSpeed(p, g), g, dt) < 0.3) { const a = L.roadAt(p.x, p.z, road); if (a && f.legs++ < 40) { L.along(a.road, a.s + (f.legs === 1 ? 5 : 8) * f.way, Math.sign(a.lat || 1) * (a.road.hw + 0.7), way); f.gx = way.x; f.gz = way.z; } else f.end = 1; } if (p.t > 6 && (Math.hypot(P.x - p.x, P.z - p.z) > 55 || p.t > 60 || f.end)) { p.want = 0; if (p.fade <= 0.01) gone(p); } }
    f.pos.set(p.x, p.y, p.z);
  }
  const gone = (p) => { if (!p.on) return; p.fare.dead = true; p.fare = null; p.on = false; alive--; };
  const FARE_TYPES = ['clerk', 'girlwoman', 'woman', 'man', 'elder', 'clerk', 'schoolgirl', 'veiled', 'oldman', 'woman'];
  function spawnFare({ x, z, rot = 0, seed = 1 }) {
    let p = null; for (let i = cap; i < slots; i++) if (!folk[i].on) { p = folk[i]; break; }
    if (!p) { for (let i = cap; i < slots; i++) if (folk[i].fare.mode === 'away' && (!p || folk[i].t > p.t)) p = folk[i]; if (!p) p = folk[cap]; gone(p); }
    const r = reset(p, seed * 7919 + 13), type = FARE_TYPES[Math.floor(r() * FARE_TYPES.length)]; wear(p, dress(r, { type, city: true, extras: type === 'clerk' && r() < 0.4 ? ['BAG'] : undefined }));
    p.st = FARE; p.x = x; p.z = z; p.rot = rot; p.hy0 = 0; p.y = p.yT = ground(x, z); p.fade = 0; p.want = 1; p.wide = false; p.acts = standing(r, type); p.act = 0; p.gait = p.female ? 'glide' : 'walk'; alive++;
    const f = (p.fare = { mode: 'wait', wave: true, rot, done: null, pos: new THREE.Vector3(x, p.y, z), sx: 0, sz: 0, gx: 0, gz: 0, legs: 0, way: r() < 0.5 ? 1 : -1, end: 0, dead: false }); play(p, 'hail', 0);
    return {
      pos: f.pos, seed, type, female: p.female, get mode() { return f.dead ? 'gone' : f.mode; },
      /** Arm out for a rickshaw, or just standing there. */
      wave(on) { f.wave = !!on; },
      /** Walks to the left side of the rickshaw once it stops and climbs in; then done(). */
      board(done) { f.done = done || (() => {}); },
      /** Climbs out on the left, walks to (x, z) and on along the road, then is gone. */
      alight(gx, gz) { if (f.dead) return; const P = ctx.player.pos, lf = ctx.player.left, fw = ctx.player.forward; f.mode = 'off'; p.t = 0; f.sx = P.x + lf.x * 0.3 - fw.x * 0.45; f.sz = P.z + lf.z * 0.3 - fw.z * 0.45; p.x = f.sx; p.z = f.sz; p.rot = Math.atan2(lf.x, lf.z) + PI; p.st = FARE; p.fade = p.want = 1; f.gx = gx ?? P.x + lf.x * 4; f.gz = gz ?? P.z + lf.z * 4; f.legs = 0; play(p, 'board', 0, 0, clips.board.dur); },
      remove() { if (f.dead) return; f.mode = 'away'; f.end = 1; p.t = 10; p.want = 0; p.st = FARE; },
    };
  }

  // ------------------------------------------------------------------ frame
  let hornT = 0, frame = 0; const animals = createAnimals(ctx, { ground });
  function update(dt) {
    const pl = ctx.player, P = pl.pos; frame++;
    if (posed) { crowd.begin(); for (const p of posed) { p.ta += dt; crowd.draw(p); } crowd.end(); return; }
    threats.update(dt); select(dt); const T = threats.list, T0 = T[0], v = T0.v;
    hornT -= dt; if (ctx.input.horn && hornT <= 0 && dt > 0) { hornT = 0.22; horn(P, T0); }
    crowd.begin();
    for (let i = 0; i < slots; i++) {
      const p = folk[i]; if (!p.on) continue; const px = p.x, pz = p.z;
      if (dt > 0 && !(p.fare && p.fare.mode === 'riding')) {
        p.moved = false; const inside = p.spot?.inside;
        if (T0.live) watch(p, T0); for (let k = 1 + ((frame + i) & 1); k < T.length; k += 2) if (T[k].live) watch(p, T[k]);
        live(p, dt, P); if (!p.on) continue;
        // Walls and heaps in the way.
        if (p.moved && p.st === AMBIENT && ((frame + i) & 7) === 0 && !inside) {
          const what = p.spot?.do; if (what === 'walk') detour(p, i); else if (probeWall(phys, terrain, p.x + Math.sin(p.rot) * 0.95, p.z + Math.cos(p.rot) * 0.95, 0.28) || meet(p, i)) { if (what === 'play') p.phase = 0; else if (what === 'path') { p.x += Math.cos(p.rot) * 0.16; p.z -= Math.sin(p.rot) * 0.16; } }
        }
        look(p, dt, P, v);
        p.ta += dt * p.ra; if (p.blend > 0) { p.tb += dt; p.blend = Math.max(0, p.blend - dt * p.bs); }
        // The player's vehicle comes last: nothing may push anybody back into it.
        for (let k = T.length - 1; k >= 0; k--) if (T[k].solid) keepClear(p, T[k]);
        if (p.fade !== p.want) p.fade = p.fade < p.want ? Math.min(p.want, p.fade + dt * 1.8) : Math.max(p.want, p.fade - dt * 1.8);
        if (p.want === 0 && p.fade === 0 && !p.fare) { leave(p); continue; }
        if ((px !== p.x || pz !== p.z) && (((frame + i) & 3) === 0 || p.st === DODGE)) { const off = p.st === AMBIENT || p.spot?.inside ? p.hy0 : 0; p.yT = ground(p.x, p.z) + off; } p.y += (p.yT - p.y) * Math.min(1, dt * 14);
        p.blink = (ctx.time.t * 0.31 + p.rnd * 7) % 1 < 0.035 ? 1 : 0;
      }
      if (p.fade > 0) crowd.draw(p);
    }
    if (dt > 0) tidy(P); animals.update(dt, threats, crowd); crowd.end();
  }
  function meet(p, i) { // someone coming the other way
    for (let j = 0; j < slots; j++) { const o = folk[j]; if (j === i || !o.on) continue; const dx = o.x - p.x, dz = o.z - p.z; if (dx * dx + dz * dz < 0.8 && dx * Math.sin(p.rot) + dz * Math.cos(p.rot) > 0.15) return true; } return false;
  }
  events.on('teleport', () => { sel = 0; threats.reset(); });

  return {
    crowd, folk, places, animals,
    get alive() { return alive; },
    update, spawnFare,
    /** Everyone within `radius` of a crash or bang flinches; the close ones run. */
    scare(pos, radius = 14) {
      for (let i = 0; i < slots; i++) { const p = folk[i]; if (!p.on || p.st === DODGE || p.st === DOWN || p.st === RISE || p.st === FARE) continue; const dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz) || 1; if (d > radius) continue; if (p.spot?.inside) { if (p.st === AMBIENT) { p.st = REACT; p.t = 0; p.actT = 1 + p.rnd; play(p, 'recoil', 0.12); } continue; } const T = threats.make(-dz / d, dx / d, dx / d, dz / d); if (d < radius * 0.5) { p.st = STEP; p.t = 0; p.sx = p.x; p.sz = p.z; const run = 2 + p.rnd * 2.5; p.mx = (dx / d) * run; p.mz = (dz / d) * run; p.mt = run / (strideSpeed(p, 'run') * 0.9); p.face = Math.atan2(dx, dz); p.T = T; p.calm = 2; p.wide = false; play(p, 'run', 0.12, 0.9); } else stepBack(p, T, 1, 0.45); }
      animals.scare(pos, radius);
    },
    /** Shows exactly these people and nobody else, for close-ups: [{ type, clip, t, x, z, rot, seed, extras }]. Null brings the street back. */
    pose(specs) {
      if (!specs) { posed = null; for (const p of folk) if (p.spot) crowd.wear(p.slot, dress(makeRng(p.spot.seed), {})); for (const p of folk) if (p.on) leave(p); first = true; sel = 0; return null; }
      posed = specs.slice(0, slots).map((s, i) => { const o = dress(makeRng(s.seed ?? i + 1), s), c = clips[s.clip || 'idle'], p = { ...make(i), kind: o.kind, scale: o.scale, x: s.x, z: s.z, y: s.y ?? ground(s.x, s.z), rot: s.rot || 0, a: c, an: s.clip || 'idle', ta: (s.t ?? 0) * c.dur, hy: s.hy || 0, fade: 1, mask: o.rows[28] }; crowd.wear(i, o); return p; }); return posed;
    },
  };
}
