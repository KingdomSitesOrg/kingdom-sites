// Passengers: who waits where, getting in, the ride, what they think of it,
// and what they pay.

import { clamp, clamp01, makeRng, damp } from '../core/util.js';
import { EXTRA_PLACES, NAMES, TEMPER, LINES } from './data.js';

const BOARD = 7, SLOW = 8 / 3.6, NEAR = 70, FAR = 430, GONE = 560;

export function createFares(ctx, game) {
  const { layout: L, player: P, events, phys } = ctx, waiting = [], spot = {}, last = {};
  const places = [...L.pois, ...EXTRA_PLACES.map((p) => { const road = L.road[p.road], s = clamp(p.s < 0 ? road.length + p.s : p.s, 5, road.length - 5), a = L.along(road, s); return { ...p, s, x: a.x, y: a.y, z: a.z, rot: a.rot, extra: true }; })];
  const stops = places.filter((p) => !p.garage), here = {};
  let F = null, rider = null, wait = 0, serial = Math.floor(ctx.headless ? 7 : Math.random() * 9999), sayT = 0;

  const pick = (list, r = Math.random) => list[Math.floor(r() * list.length)];
  function say(kind, force) {
    if (!rider || (sayT > 0 && !force)) return;
    let line = pick(LINES[kind]); if (line === last[kind]) line = pick(LINES[kind]); last[kind] = line; sayT = 3.4; rider.line = line; events.emit('fare:say', { text: line, name: rider.name[0] });
  }

  /** A sensible place to stand: beside a road, clear of walls, posts, water, junctions and bridges. */
  function findSpot(rng) {
    for (let t = 0; t < 26; t++) {
      const a = rng() * Math.PI * 2, d = NEAR + Math.sqrt(rng()) * (FAR - NEAR), x = P.pos.x + Math.sin(a) * d, z = P.pos.z + Math.cos(a) * d, r = L.roadAt(x, z, spot);
      const near = r || L.nearestRoad(x, z); if (!near || (near.dist > 90 && !r)) continue;
      const road = near.road, s = near.s; if (s < 26 || s > road.length - 26 || L.bridgeAt(road, s) || road.type === 'highway' && rng() < 0.4) continue;
      const side = rng() < 0.5 ? -1 : 1, lat = side * (road.hw + (road.type.startsWith('city') ? 1.1 : 0.75)), p = L.along(road, s, lat, {});
      if (Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < NEAR || L.riverDist(p.x, p.z) < 60 || Math.abs(p.x - L.RAIL_X) < 14 || L.pois.some((g) => g.garage && Math.hypot(g.x - p.x, g.z - p.z) < 24) || waiting.some((w) => Math.hypot(w.x - p.x, w.z - p.z) < 70)) continue;
      let hit = false; phys.queryStatic(p.x, p.z, 0.7, (c) => { if (!c.soft) hit = true; }); if (hit || L.ramps.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 14) || L.mounds.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + 1)) continue;
      return { x: p.x, z: p.z, road, s, rot: Math.atan2(-side * -p.tz, -side * p.tx) };
    }
    return null;
  }

  function spawn() {
    const seed = ++serial, rng = makeRng(seed * 7717 + 3), at = findSpot(rng); if (!at) return false;
    // Somewhere worth going: 400 to 2500 m by road.
    const from = { road: at.road, s: at.s }; let to = null, len = 0;
    for (let t = 0; t < 14 && !to; t++) { const p = pick(stops, rng), flat = Math.hypot(p.x - at.x, p.z - at.z); if (flat < 260 || flat > 2300) continue; const d = L.route(from.road, from.s, p.road, p.s).length; if (d >= 400 && d <= 2500) { to = p; len = d; } }
    if (!to) return false;
    const person = ctx.people?.spawnFare?.({ x: at.x, z: at.z, rot: at.rot, seed }) || null, female = person?.female ?? rng() < 0.5, kinds = Object.keys(TEMPER);
    const f = { ...at, seed, person, female, name: pick(NAMES[female ? 'female' : 'male'], rng), temper: rng() < 0.3 ? 'easy' : pick(kinds, rng), to, len, budget: 0, base: 0, boarding: 0, still: 0, marker: null, hailed: false };
    f.budget = Math.round(16 + len / (16 + Math.min(5, game.save.data.count.fares * 0.18)) + (len > 1500 ? 6 : 0)); f.base = Math.round((38 + len * 0.115) / 5) * 5;
    person?.wave?.(true); f.marker = ctx.fx?.beacon?.({ x: at.x, z: at.z, color: '#f2a71b', radius: 1.5, height: 5 }) || null; waiting.push(f);
    return true;
  }
  const drop = (f, keep) => { f.marker?.remove(); f.marker = null; if (!keep) f.person?.remove?.(); const i = waiting.indexOf(f); if (i >= 0) waiting.splice(i, 1); };
  function clear() { while (waiting.length) drop(waiting[0]); }

  /** In the seat: the fare begins. */
  function aboard(f) {
    clearOthers(f); drop(f, true); rider = { name: f.name, female: f.female, seed: f.seed, temper: f.temper, person: f.person, line: '', leaving: false }; ctx.rickshaw?.setPassenger?.({ seed: f.seed, female: f.female });
    F = { type: 'fare', fare: f, name: f.name, to: f.to, temper: f.temper, note: TEMPER[f.temper].note, total: f.budget, time: f.budget, length: f.len, base: f.base, mood: 0.72, thrill: 0, knocks: 0, clean: true, hint: '', stop: 4, slowT: 0, warned: false };
    game.mission = F; game.setTarget({ x: f.to.x, z: f.to.z, road: f.to.road, s: f.to.s, label: f.to.en, bn: f.to.bn, id: f.to.id }, '#d5382b', 4.2);
    sayT = 0; say(f.temper === 'easy' ? 'hello' : `hello${f.temper[0].toUpperCase()}${f.temper.slice(1)}`, true);
    game.setState('fare'); events.emit('fare:pickup', { name: f.name[0], to: f.to, time: f.budget, base: f.base });
  }
  function clearOthers(f) { for (const o of [...waiting]) if (o !== f) drop(o); }

  /** Payment, worked out in the open so the card can show each line. */
  function bill() {
    const T = TEMPER[F.temper], left = clamp01(F.time / F.total), speed = Math.round((F.base * 0.6 * left * T.speed) / 5) * 5, thrill = Math.round((Math.min(F.base * 1.6, F.thrill * T.tip)) / 5) * 5, knocks = -Math.round((Math.min(F.base * 0.6, F.knocks * F.base * 0.1 * T.crash)) / 5) * 5;
    return { base: F.base, speed, thrill, knocks, total: Math.max(20, F.base + speed + thrill + knocks) };
  }

  function arrive() {
    const b = bill(), f = F.fare, happy = F.mood > 0.62, S = game.save.data; say(happy ? 'happy' : 'fine', true);
    game.pay(b.total, 'fare'); S.count.fares++; game.save.touch();
    events.emit('fare:dropoff', { ...b, name: F.name[0], to: F.to, line: rider.line, happy, left: F.time });
    game.feat('fare1'); game.countFeat('fare10', S.count.fares); game.countFeat('fare40', S.count.fares); if (F.clean && f.len >= 1000) game.feat('smooth'); if (ctx.atm.night > 0.7) game.feat('nightfare');
    F = null; game.mission = null; game.setTarget(null); letOut(); wait = 2.5; game.setState('free');
  }
  /** Climbs out on the roadside. */
  function letOut() {
    if (!rider) return; const r = L.roadAt(P.pos.x, P.pos.z, here); let x = P.pos.x + P.left.x * 4, z = P.pos.z + P.left.z * 4;
    if (r) { const side = (P.left.x * -r.tz + P.left.z * r.tx) >= 0 ? 1 : -1, a = L.along(r.road, r.s, side * (r.road.hw + 0.9), {}); x = a.x; z = a.z; }
    rider.person?.alight?.(x, z); ctx.rickshaw?.setPassenger?.(null); rider = null;
  }
  function fail(why) {
    if (!F) return; const name = F.name[0], to = F.to; say(why === 'wreck' ? 'wreck' : 'angry', true); events.emit('fare:fail', { why, name, to, line: rider?.line }); F = null; game.mission = null; game.setTarget(null); wait = 4;
    if (rider) rider.leaving = true; if (game.state === 'fare') game.setState('free');
  }

  function update(dt) {
    if (dt <= 0) return; sayT -= dt;
    const still = P.vel.lengthSq() < SLOW * SLOW;
    if (rider?.leaving && still) letOut();
    if (F) return ride(dt, still);
    if (game.state !== 'free' || rider) return;
    // Keep a handful of people waiting around the player.
    if ((wait -= dt) <= 0) {
      wait = 0.35; for (const f of [...waiting]) if (Math.hypot(f.x - P.pos.x, f.z - P.pos.z) > GONE) drop(f);
      if (waiting.length < (ctx.q.mobile ? 4 : ctx.people ? 4 : 6)) { if (!spawn()) wait = 0.8; }
    }
    let nearest = null, nd = 1e9;
    for (const f of waiting) {
      const p = f.person?.pos || f, d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z); if (d < nd) { nd = d; nearest = f; }
      if (d < 34 && !f.hailed) { f.hailed = true; events.emit('fare:start', { name: f.name[0], to: f.to }); }
      if (d > 60) f.hailed = false;
      if (f.boarding) { // walking over and climbing in; people take a few seconds, the fallback does not
        if (d > 13 || P.vel.lengthSq() > 36) { f.boarding = 0; continue; }
        f.boarding += still ? dt : 0; if (!f.person ? f.boarding > 1.1 : f.boarding > 7) { if (f.person && f.person.mode !== 'riding') { f.person.remove(); f.person = null; } aboard(f); return; }
      } else if (d < BOARD && still) { f.boarding = 0.01; f.person?.board?.(() => { if (waiting.includes(f) && !F && game.state === 'free') aboard(f); else f.person?.alight?.(f.x, f.z); }); events.emit('fare:boarding', { name: f.name[0] }); }
    }
    fares.near = nearest && nd < 45 ? nearest : null; fares.nearD = nd;
  }

  function ride(dt, still) {
    const T = TEMPER[F.temper]; F.time -= dt;
    const calmDown = 0.68; F.mood = damp(F.mood, calmDown, 0.05, dt);
    if (P.kmh > 175 && Math.random() < dt * 0.25) { say('fast'); F.mood = clamp01(F.mood + (F.temper === 'calm' ? -0.05 : 0.05)); }
    F.slowT = P.kmh < 22 && F.time < F.total - 6 && Math.hypot(F.to.x - P.pos.x, F.to.z - P.pos.z) > 40 ? F.slowT + dt : 0; if (F.slowT > 4) { F.slowT = -9; say('slow', true); F.mood = clamp01(F.mood - 0.1 * T.speed); }
    if (F.time < 12 && !F.warned) { F.warned = true; say('late', true); F.mood = clamp01(F.mood - 0.12); }
    const d = Math.hypot(F.to.x - P.pos.x, F.to.z - P.pos.z); F.close = d < 26;
    if (d < 10 && still) return arrive();
    if (F.time <= 0) { F.time = 0; fail('late'); }
  }

  // What the passenger makes of it all.
  const cheer = (kind, up) => { if (!F) return; const like = { thrill: 1.3, easy: 1, hurry: 0.8, calm: -0.9 }[F.temper]; F.mood = clamp01(F.mood + up * like); say(kind); };
  events.on('thrill', (e) => { if (!F) return; F.thrill += e.points * 0.035; if (e.kind === 'air') cheer('air', 0.10); else if (e.kind === 'near' || e.kind === 'gap') cheer('near', 0.05); else if (e.kind === 'drift') cheer('drift', 0.04); else if (e.kind === 'smash') cheer('smash', 0.04); });
  events.on('impact', (e) => { if (!e.player || !F) return; if (e.speed > 1.2 && e.kind !== 'break' && e.kind !== 'ground') F.clean = false; if (e.speed > 4.5 && e.kind !== 'ground' || e.speed > 9) { F.knocks++; F.clean = false; F.mood = clamp01(F.mood - clamp(e.speed * 0.02, 0.06, 0.3) * TEMPER[F.temper].crash); say('crash', true); } });

  const fares = {
    waiting, places, near: null, nearD: 1e9, clear, fail, update, bill: () => (F ? bill() : null),
    get rider() { return rider; }, get current() { return F; },
    /** Puts the rider down at once (races, menus). */
    empty() { if (F) fail('left'); if (rider) { rider.person?.remove?.(); ctx.rickshaw?.setPassenger?.(null); rider = null; } },
    /** For tests: the nearest person waiting, spawning if there is nobody. */
    nearest() { for (let i = 0; i < 20 && !waiting.length; i++) spawn(); return waiting.slice().sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z))[0] || null; },
  };
  return fares;
}
