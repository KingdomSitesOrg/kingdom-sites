// The other drivers. Each follows the racing line with its own nerve and
// habits, moves over to pass, slows for bends and traffic, flies off ramps,
// and tumbles for real when hit hard before climbing back on the road.

import * as THREE from 'three';
import { GeoBuilder, xf } from '../render/geo.js';
import { clamp, damp, lerp, makeRng } from '../core/util.js';
import { RIVAL_NAMES, RIVAL_PAINT } from './data.js';

const HX = 0.57, HY = 0.9, HZ = 1.35, COM = 0.5, G = 9.81;

/** Plain stand-in used only when the rickshaw module is not loaded. */
function plainRival(ctx, paint) {
  const B = new GeoBuilder(), flat = ctx.mats.get('paint'), dark = ctx.mats.get('black'), steel = ctx.mats.get('chrome'), g = new THREE.Group();
  B.box(flat, 1.06, 0.42, 0.72, xf(0, 0.62, -0.86), paint.body); B.box(flat, 1.02, 0.08, 1.9, xf(0, 0.36, -0.3), paint.body); B.box(flat, 0.86, 0.5, 0.3, xf(0, 0.6, 0.86, 0, -0.18), paint.body); B.box(flat, 1.16, 0.06, 2.2, xf(0, 1.74, -0.2), paint.trim); B.box(flat, 1.12, 0.05, 2.16, xf(0, 1.785, -0.2), paint.body);
  B.box(dark, 0.94, 0.12, 0.42, xf(0, 0.6, -0.2), null); B.box(dark, 0.94, 0.5, 0.1, xf(0, 1.0, -1.18), null);
  for (const [x, z] of [[-0.5, 0.52], [0.5, 0.52], [-0.52, -1.2], [0.52, -1.2]]) B.bar(steel, [x, 0.4, z], [x, 1.74, z], 0.02, 6);
  B.build(g);
  const wheel = (xs) => { const W = new GeoBuilder(); for (const x of xs) W.cyl(dark, 0.27, 0.27, 0.09, 16, xf(x, 0, 0, 0, 0, Math.PI / 2)); const o = new THREE.Group(); W.build(o); return o; };
  const f = wheel([0]), r = wheel([-0.5, 0.5]); f.position.set(0, 0.27, 1.02); r.position.set(0, 0.27, -0.8); g.add(f, r); g.userData = { wheels: [f, r], dispose() { g.traverse((o) => o.geometry?.dispose()); g.removeFromParent(); } };
  return g;
}

export function createRivals(ctx) {
  const { terrain, phys, scene } = ctx, garage = [], live = [], A = {}, pr = {}, e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), v3 = new THREE.Vector3();
  let course = null, V = null, race = null;

  /** Builds (once) the vehicles a race needs. Yields to the page between them: they take a moment each. */
  async function prepare(n, breathe) {
    while (garage.length < n) {
      const i = garage.length, paint = RIVAL_PAINT[i % RIVAL_PAINT.length]; let obj = null;
      try { obj = ctx.rickshaw?.buildRival?.(ctx, { paint, seed: 11 + i * 7 }); } catch (err) { console.warn('rival', err); }
      obj ||= plainRival(ctx, paint); garage.push({ obj, paint }); await breathe();
    }
  }

  function clear() { for (const r of live) { phys.removeBody(r.body); r.obj.removeFromParent(); } live.length = 0; course = null; }

  /** slots: [{ s, lat }] on the course, first is pole. */
  function place(def, c, slots) {
    clear(); course = c; race = def; const rng = makeRng(def.id.length * 131 + def.id.charCodeAt(1));
    V = c.speeds({ side: 13.5, brake: 8.5, top: def.top, bazar: 21, dirt: 0.78 });
    slots.forEach((slot, i) => {
      const g = garage[i], at = c.at(slot.s, slot.lat, A), y = terrain.height(at.x, at.z);
      const body = phys.addBody({ x: at.x, y, z: at.z, rot: at.rot, hx: HX, hy: HY, hz: HZ, mass: 430, com: COM, kinematic: true, knock: 1250, friction: 0.5, bounce: 0.2, tag: 'rival', mat: 'metal' });
      const r = {
        i, name: RIVAL_NAMES[(i + def.id.length) % RIVAL_NAMES.length], paint: g.paint, obj: g.obj, body, kind: 'rickshaw', len: HZ * 2, pos: new THREE.Vector3(at.x, y, at.z), vel: body.vel,
        s: slot.s, lap: 0, progress: slot.s, v: 0, lat: slot.lat, side: 0, y, vy: 0, ground: y, pitch: 0, roll: 0, yaw: at.rot, air: false, steer: 0, loose: 0, back: 0, done: 0, scare: rng() * 1.5,
        skill: def.skill * lerp(1.07, 0.93, i / Math.max(1, slots.length - 1)) + rng.range(-0.015, 0.015), habit: rng.range(-1.1, 1.1), react: rng.range(0.05, 0.45), nerve: rng.range(0.85, 1.15), wob: rng() * 9,
      };
      body.onKnock = (k) => { r.loose = 0.001; body.vel.y += 1.4; ctx.fx?.dust?.(k.point, body.vel, 1.2); ctx.events.emit('rival:knock', { rival: r, player: k.player, impulse: k.impulse }); };
      body.onHit = (h) => { if (h.player && !r.loose) r.side += clamp((h.normal.x * -A.tz + h.normal.z * A.tx) * -0.8, -1, 1); };
      scene.add(g.obj); g.obj.position.copy(r.pos); g.obj.quaternion.copy(body.quat); live.push(r);
    });
    return live;
  }

  function update(dt, going, player) {
    if (!course) return;
    for (const r of live) { r.loose ? tumble(r, dt) : drive(r, dt, going, player); wheels(r, dt); }
  }

  function tumble(r, dt) {
    r.loose += dt; r.body.place(r.pos, r.obj.quaternion); r.obj.position.copy(r.pos); r.v = 0;
    if (r.loose < 2.2 || (r.body.vel.lengthSq() > 2 && r.loose < 5)) return;
    // Back on its wheels and onto the line, over half a second.
    const p = course.project(r.pos.x, r.pos.z, r.s, 120, pr); r.s = p.s; r.lat = clamp(p.lat, -3, 3); r.loose = 0; r.back = 0.6; r.y = r.pos.y; r.vy = 0; r.react = 0.3;
    phys.wake(r.body); r.body.kinematic = true; r.body.vel.set(0, 0, 0); r.body.ang.set(0, 0, 0); r.from = r.from || new THREE.Vector3(); r.from.copy(r.pos); r.fromQ = r.fromQ || new THREE.Quaternion(); r.fromQ.copy(r.obj.quaternion);
  }

  function drive(r, dt, going, player) {
    const at = course.at(r.s, r.lat, A), fx = at.tx, fz = at.tz;
    // ---- how fast
    let want = 0;
    if (going && (r.react -= dt) <= 0) {
      want = V[at.i] * r.skill;
      if (V[at.i] >= race.top * 0.98) want = race.top * lerp(1, r.skill, 0.5);
      // Mild elastic: leaders ease off when far ahead, stragglers find a little more.
      const gap = r.progress - player.progress; want *= 1 - clamp((gap - 25) / 260, 0, 0.13) + clamp((-gap - 20) / 260, 0, 0.09);
    }
    if (r.done) want = Math.min(want, Math.max(0, 16 - r.done * 5)), r.done += dt;
    // ---- which side: the line, a personal habit, and room round whoever is ahead
    let lat = r.habit * 0.55 + Math.sin(r.s * 0.013 + r.wob) * 0.35, lead = 1e9;
    const see = (x, z, v, wide) => {
      const dx = x - at.x, dz = z - at.z, f = dx * fx + dz * fz; if (f < 0.4 || f > 8 + Math.max(4, (r.v - v) * 2.2)) return;
      const o = dx * -fz + dz * fx; if (Math.abs(o) > wide + 0.35) return;
      const room = wide + 0.55, L_ = o + r.lat - room, R_ = o + r.lat + room, goL = L_ > -at.left + 0.8, goR = R_ < at.right - 0.8;
      if (goL && (!goR || o > 0)) lat = L_; else if (goR) lat = R_; else lead = Math.min(lead, f - 3 < 1 ? Math.max(0, v - 2) : v + (f - 3) * 0.8);
      if (f < 4.2 && Math.abs(o) < wide * 0.8) lead = Math.min(lead, v);
    };
    for (const o of live) if (o !== r) see(o.pos.x, o.pos.z, o.v, 1.25);
    see(player.x, player.z, player.v, 1.3);
    const cars = ctx.traffic?.vehicles; if (cars) for (const c of cars) if (c.pos && Math.abs(c.pos.x - at.x) + Math.abs(c.pos.z - at.z) < 70) see(c.pos.x, c.pos.z, c.vel ? c.vel.x * fx + c.vel.z * fz : 0, /bus|truck/.test(c.kind) ? 1.9 : 1.4);
    want = Math.min(want, lead);
    // ---- pull, brake, move over
    const pull = Math.min(7.6, 330 / Math.max(r.v, 5)) * r.nerve; if (!r.air) r.v = want > r.v ? Math.min(want, r.v + pull * dt) : Math.max(want, r.v - 9.5 * dt);
    lat = clamp(lat, -at.left + 0.85, at.right - 0.85); const slide = clamp((lat - r.lat) * 1.6, -1, 1) * Math.min(3.4, r.v * 0.22); r.side = damp(r.side, r.air ? 0 : slide, 5, dt); r.lat += r.side * dt;
    r.s += r.v * dt; if (course.loop && r.s >= course.length) { r.s -= course.length; r.lap++; } else if (!course.loop) r.s = Math.min(r.s, course.length - 1);
    r.progress = r.lap * course.length + r.s;
    // ---- on the ground or off it
    const p = course.at(r.s, r.lat, A), x = p.x, z = p.z, g = terrain.height(x, z), front = terrain.height(x + p.tx * 1.1, z + p.tz * 1.1), rear = terrain.height(x - p.tx * 1.1, z - p.tz * 1.1);
    r.vy -= G * dt; r.y += r.vy * dt;
    if (r.y <= g + 0.01) { if (r.air && r.vy < -5) ctx.fx?.dust?.(r.pos, r.body.vel, 0.8); r.vy = clamp((g - r.ground) / Math.max(dt, 1e-3), -12, 18); if (Math.abs(r.vy) < 1.2) r.vy = Math.min(0, r.vy); r.y = g; r.air = false; } else r.air = r.y > g + 0.12;
    r.ground = g;
    const slope = r.air ? clamp(r.pitch + dt * 0.25, -0.6, 0.35) : Math.atan2(rear - front, 2.2); r.pitch = damp(r.pitch, slope, r.air ? 3 : 14, dt);
    const lean = clamp(-course.K[p.i] * r.v * r.v * 0.006, -0.12, 0.12); r.roll = damp(r.roll, lean, 5, dt); r.steer = r.v > 1 ? Math.atan(r.side / r.v) : 0;
    r.yaw = p.rot - r.steer; e.set(r.pitch, r.yaw, r.roll + (r.air ? 0 : Math.sin(r.s * 1.9 + r.wob) * 0.004 * Math.min(1, r.v / 15))); q.setFromEuler(e); r.pos.set(x, r.y, z);
    if (r.back > 0) { r.back -= dt; const k = clamp(1 - r.back / 0.6, 0, 1), k2 = k * k * (3 - 2 * k); r.pos.lerpVectors(r.from, r.pos, k2); r.pos.y += Math.sin(k * Math.PI) * 0.5; q.slerpQuaternions(r.fromQ, q, k2); r.y = Math.max(r.y, g); }
    r.obj.position.copy(r.pos); r.obj.quaternion.copy(q);
    // The solid body follows the picture; its speed is what other things feel in a crash.
    const b = r.body; b.quat.copy(q); b.pos.copy(v3.set(0, COM, 0).applyQuaternion(q)).add(r.pos); b.vel.set(p.tx * r.v - p.tz * r.side, r.air ? r.vy : 0, p.tz * r.v + p.tx * r.side); b.ang.set(0, 0, 0);
    // People jump clear of the pack.
    if ((r.scare -= dt) < 0 && r.v > 6) { r.scare = 1; const n = course.at(r.s + r.v * 0.9, r.lat, A); if (Math.abs(n.x - player.x) + Math.abs(n.z - player.z) < 130) ctx.people?.scare?.(v3.set(n.x, r.y, n.z), 3.4); }
  }

  function wheels(r, dt) { const w = r.obj.userData.wheels; if (w) for (const o of w) o.rotation.x += (r.v * dt) / 0.27; if (w?.[0]) { w[0].rotation.order = 'YXZ'; w[0].rotation.y = r.steer * -1.4; } }

  return { list: live, prepare, place, clear, update, dispose() { clear(); for (const g of garage) g.obj.userData.dispose?.(); garage.length = 0; } };
}
