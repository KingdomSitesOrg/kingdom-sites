// A simple driver for playtests: follows the race line, the route to the
// target, or just the road it is on, and works the same controls a player has
// (input.override). ctx.game.autopilot(true, { speed, lat }).

import { clamp, wrapAngle } from '../core/util.js';
import { makeCourse, lanes, lumps } from './course.js';

export function createAutopilot(ctx, game) {
  const L = ctx.layout, P = ctx.player, A = {}, B = {}, pr = {}, near = {}, controls = { throttle: 0, brake: 0, steer: 0, hand: false, boost: false, horn: false };
  let on = false, opts = {}, course = null, V = null, key = '', s = 0, astray = 0, stuck = 0, reverse = 0, tries = 0, shift = 0, recheck = 0, missed = 0;

  /** From here along the road and on through junctions, taking the straightest way each time. */
  function roam(length = 1500) {
    const r = L.roadAt(P.pos.x, P.pos.z, near) || L.nearestRoad(P.pos.x, P.pos.z); if (!r) return null;
    let road = r.road, from = r.s, a = L.along(road, from), up = a.tx * P.forward.x + a.tz * P.forward.z >= 0, got = 0; const pts = [];
    for (let guard = 0; guard < 12 && got < length; guard++) {
      const end = up ? road.length : 0, n = Math.max(1, Math.round(Math.abs(end - from) / 6));
      for (let k = 0; k <= n; k++) { const p = L.along(road, from + ((end - from) * k) / n); pts.push({ x: p.x, z: p.z, road }); }
      got += Math.abs(end - from);
      const node = L.nodes[up ? road.to : road.from], tail = L.along(road, end), dx = up ? tail.tx : -tail.tx, dz = up ? tail.tz : -tail.tz; let best = null, bd = -2;
      for (const q of node.roads) { if (q === road) continue; const f = q.from === node.id, e = L.along(q, f ? 0 : q.length), d = (f ? 1 : -1) * (e.tx * dx + e.tz * dz); if (d > bd) { bd = d; best = q; } }
      if (!best) break;
      road = best; up = best.from === node.id; from = up ? 0 : best.length;
    }
    return pts.length > 2 ? pts : null;
  }

  function plan() {
    const m = game.mission, race = m?.type === 'race' && m.course, t = game.target, want = race ? `race:${m.id}` : t && game.gps.points.length > 2 ? `gps:${game.gps.version}` : 'road';
    if (want === key && course) return;
    if (race) course = m.course;
    else { const pts = want === 'road' ? roam() : game.gps.points; if (!pts || pts.length < 2) { course = null; return; } course = makeCourse(lanes(pts), { line: false, avoid: lumps(L) }); }
    key = want; const g = P.tune.grip;
    V = course.speeds({ side: (race ? 8.4 : 7) * g, brake: 6, top: opts.speed ?? (race ? (ctx.traffic && !game.race.current?.def.stunt ? 42 : 60) : ctx.traffic ? 24 : 32), bazar: race ? 22 : 13, dirt: 0.7 });
    s = course.project(P.pos.x, P.pos.z, null, 0, pr).s;
  }

  /**
   * Everything moving on the road ahead, in course terms, and the sideways
   * place that keeps clearest of it. jam = { gap, v } when nothing does.
   */
  const things = Array.from({ length: 16 }, () => ({ ds: 0, lat: 0, v: 0, w: 0 })), jam = { gap: 1e9, v: 0 }, q1 = {}; let found = 0;
  function note(x, z, vx, vz, w, len) {
    const dx = x - P.pos.x, dz = z - P.pos.z; if (found >= things.length || dx * dx + dz * dz > 16900 || dx * P.forward.x + dz * P.forward.z < -1) return;
    const h = course.project(x, z, s + Math.hypot(dx, dz) * 0.5, 60, q1); if (h.d > 9) return; let ds = h.s - s; if (course.loop && ds < -course.length / 2) ds += course.length; if (ds < 0.5) return;
    const o = things[found++]; o.ds = Math.max(0.5, ds - len / 2 - 1.5); o.lat = h.lat; o.v = vx * course.TX[h.i] + vz * course.TZ[h.i]; o.w = w;
  }
  function choose(base, left, right, v) {
    found = 0; for (const c of ctx.traffic?.vehicles || []) if (c.pos) note(c.pos.x, c.pos.z, c.vel?.x || 0, c.vel?.z || 0, (c.body?.hx || 0.8) + 1.05, c.len || 3); for (const r of game.rivals) note(r.pos.x, r.pos.z, r.vel.x, r.vel.z, 1.75, 3);
    jam.gap = 1e9; if (!found) return base;
    let best = base, low = 1e9, hit = null; const lo = -Math.max(0, left - 1.15), hi = Math.max(0, right - 1.15);
    for (let k = 0; k <= 10; k++) {
      const c = k === 10 ? clamp(base, lo, hi) : lo + ((hi - lo) * k) / 9; let cost = Math.abs(c - base) * 0.12 + Math.abs(c - shift) * 0.1, near = null;
      for (let i = 0; i < found; i++) { const o = things[i], gone = v - o.v; if (gone < 0.5 && o.ds > 4) continue; const t = o.ds / Math.max(0.5, gone); if (t > 3.2) continue; const over = o.w - Math.abs(c - o.lat); if (over > 0) { cost += (4 + over * 4) / (t + 0.35); if (!near || o.ds < near.ds) near = o; } }
      if (cost < low) { low = cost; best = c; hit = near; }
    }
    if (hit) { jam.gap = hit.v < 0 ? (hit.ds * v) / (v - hit.v) : hit.ds; jam.v = Math.max(0, hit.v); } // oncoming: the road is shared by both
    return best;
  }

  // Put somewhere else: find the way again from there.
  ctx.events.on('teleport', () => { key = ''; course = null; recheck = 0; });

  return {
    get on() { return on; },
    set(v, o = {}) { on = !!v; opts = o; key = ''; course = null; stuck = reverse = tries = 0; if (!on && ctx.input.override === controls) ctx.input.override = null; },
    update(dt) {
      if (!on || dt <= 0) return;
      const c = controls; c.throttle = c.brake = c.steer = 0; c.hand = c.boost = c.horn = false; ctx.input.override = c;
      if (game.busy) return;
      if ((recheck -= dt) <= 0) { recheck = 0.5; plan(); }
      if (!course) return;
      // Slid past a gate: go back to the last one, as a player would with R.
      missed = game.race.current?.missed && !game.race.current.over ? missed + dt : 0; if (missed > 1.2) { missed = 0; key = ''; game.recover(); return; }
      const v = Math.max(0, P.speed), hit = course.project(P.pos.x, P.pos.z, s, 70, pr); s = hit.s;
      // Lost in somebody's yard behind a wall: ask for the tow rope.
      astray = hit.d > 9 ? astray + dt : 0; if (astray > 5) { astray = 0; key = ''; game.recover(); return; }
      if (key === 'road' && course.length - s < 200) { key = ''; course = null; return; }
      const reach = clamp(4.5 + v * 0.42, 6, 34), at = course.at(s + reach, 0, A);
      // Which side to keep to: the race line itself, or the left lane.
      const race = key.startsWith('race'), base = opts.lat ?? (race ? 0 : -Math.min(1.7, (at.left + at.right) * 0.2)); let slow = 1e9; const want = choose(base, at.left, at.right, v);
      // Vehicles about: no faster than there is time to weave.
      if (found && v > 24) for (let i = 0; i < found; i++) if (things[i].ds < (v - things[i].v) * 2.4) { slow = opts.speed ?? (at.left + at.right < 9.5 ? 24 : 30); break; }
      if (jam.gap < 1e9) { slow = Math.min(slow, Math.sqrt(jam.v * jam.v + 2 * 5 * Math.max(0, jam.gap - 3))); c.horn = jam.gap < 25; }
      shift += clamp(want - shift, -6 * dt, 6 * dt);
      const tx = at.x - at.tz * shift, tz = at.z + at.tx * shift, err = wrapAngle(Math.atan2(tx - P.pos.x, tz - P.pos.z) - P.heading);
      const bend = Math.atan((2 * 1.82 * Math.sin(err)) / reach), lock = Math.min(0.62, Math.atan((1.82 * 15 * P.tune.grip) / Math.max(v * v, 1)) + 0.085);
      c.steer = clamp(bend / lock - P.body.ang.dot(P.up) * 0.03, -1, 1);
      // On loose ground full lock only spins it round.
      const loose = P.surface.grip < 0.8; if (loose) c.steer = clamp(c.steer * 0.8, -0.5, 0.5);
      // Speed: what the road ahead allows, less when pointing the wrong way or far off the line.
      let top = 1e9; for (let d = 0; d <= v * 0.5 + 4; d += 3) top = Math.min(top, V[course.at(s + d, 0, B).i]);
      const waiting = jam.gap < 1e9 && slow < top; let open = top; top = Math.min(top, slow);
      if (Math.abs(err) > 0.5) top = Math.min(top, 9); if (hit.d > 9) top = Math.min(top, 14);
      const t = game.target; if (t && !race) { const left = Math.hypot(t.x - P.pos.x, t.z - P.pos.z); if (left < 90) top = Math.min(top, Math.sqrt(2 * 5 * Math.max(0, left - (game.mission?.stop ?? 4)))); if (left < 6) top = open = 0; }
      const e = top - v; if (e > 0) c.throttle = clamp(e * 0.6, 0.15, loose ? 1 - Math.abs(c.steer) : 1); else if (v > 1.5) c.brake = clamp(-e * 0.35, 0, 1);
      if (top < 0.5 && v < 1.5) { c.brake = 0; c.hand = true; }
      if (opts.boost && e > 12) c.boost = true;
      // Wedged against something: back out, and if that fails ask for the tow rope.
      if (open > 3 && v < 1.2) stuck += waiting ? dt * 0.4 : dt; else if (v > 4) { stuck = 0; tries = 0; }
      if (reverse > 0) { reverse -= dt; c.throttle = 0; c.brake = 1; c.steer = -c.steer; if (reverse <= 0) stuck = 0; } else if (stuck > 1.6) { if (tries++ < 2) { reverse = 1.5; shift = tries % 2 ? 2 : -2; } else { tries = 0; stuck = 0; game.recover(); } }
    },
  };
}
