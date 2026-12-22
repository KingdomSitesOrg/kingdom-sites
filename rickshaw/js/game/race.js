// One race: the grid, the 3-2-1, gates in order, laps, positions, the clock,
// the missed-gate and wrong-way hints, and the medal at the end.

import { clamp } from '../core/util.js';
import { RACES } from './data.js';
import { joinWaypoints, makeCourse, lapTime, lumps } from './course.js';
import { createGates } from './gates.js';
import { createRivals } from './rivals.js';

export function createRaces(ctx, game) {
  const { player: P, events, layout: L } = ctx, rivals = createRivals(ctx), me = { x: 0, z: 0, v: 0, progress: 0 }, pr = {}, B = {}, board = [], built = new Map();
  let R = null; // the race in progress

  const def = (id) => RACES.find((r) => r.id === id);
  /** The course of a race (kept once built), with the line, gates and par times. */
  function courseOf(id) {
    if (built.has(id)) return built.get(id);
    const d = def(id), way = typeof d.way === 'function' ? d.way(L) : d.way, loop = !!d.loop, laps = d.laps || 1, c = makeCourse(joinWaypoints(L, way, loop), { loop, line: !d.stunt, margin: 1.35, avoid: d.stunt ? [] : lumps(L) });
    const gates = [], start = loop ? 0 : 30, finish = loop ? c.length : c.length - 42, marked = way.filter((w) => w.gate);
    if (marked.length) for (const w of marked) { const p = c.project(w.x, w.z); gates.push({ s: p.s, hw: w.hw, kind: 1 }); }
    else { const n = Math.max(2, Math.round((finish - start) / 270)); for (let k = 1; k < n; k++) gates.push({ s: c.straight(start + ((finish - start) * k) / n), hw: 0, kind: 1 }); }
    gates.push({ s: finish, hw: d.stunt ? 7 : 0, kind: 2 });
    for (const g of [...gates, { s: start, hw: d.stunt ? 6 : 0, kind: 0, start: true }]) {
      // The gate stands square across the road, not across the racing line.
      const p = c.at(g.s, 0, {}), r = !d.stunt && L.roadAt(p.x, p.z, {}); g.x = p.x; g.z = p.z; g.rot = p.rot; g.tx = p.tx; g.tz = p.tz;
      if (r) { const same = r.tx * p.tx + r.tz * p.tz >= 0 ? 1 : -1; const q = L.along(r.road, r.s, 0, {}); g.x = q.x; g.z = q.z; g.tx = r.tx * same; g.tz = r.tz * same; g.rot = Math.atan2(g.tx, g.tz); g.hw = r.road.hw; }
      g.hw ||= 5; if (g.start) { gates.start = g; }
    }
    // Par times come from driving the line on paper at three levels of nerve.
    const T = (side, pull) => (lapTime(c, c.speeds({ side, brake: 8, top: d.top * 1.12, bazar: 24, dirt: 0.78 }), pull) * (finish - start) / c.length) * laps, base = T(12, 7.5);
    const out = { course: c, gates, start, finish, laps, length: (finish - start) * laps, par: [base * (d.par?.[0] ?? 1.1), base * (d.par?.[1] ?? 1.3), base * (d.par?.[2] ?? 1.65)].map((t) => Math.round(t * 2) / 2) };
    built.set(id, out);
    return out;
  }

  /** Everything is set up behind a faded screen; the countdown starts when it lifts. */
  async function begin(id, breathe) {
    stop(); const d = def(id), c = courseOf(id), grid = [], n = d.rivals;
    await rivals.prepare(n, breathe);
    // Two by two behind the line, the player at the back on the left.
    for (let i = 0; i <= n; i++) { const row = Math.floor(i / 2), s = c.start - 4 - row * 5.2 - (i % 2) * 1.6; grid.push({ s: d.loop ? (s + c.course.length) % c.course.length : Math.max(1.5, s), lat: (i % 2 ? 1 : -1) * Math.min(1.55, c.gates.start.hw - 1.4) }); }
    const mine = grid.pop();
    if (n) rivals.place(d, c.course, grid);
    for (const r of rivals.list) if (d.loop && r.s > c.course.length / 2) { r.lap = -1; r.progress = r.s - c.course.length; }
    const q = c.course.at(mine.s, n ? mine.lat : 0, {}); P.teleport(q.x, q.z, q.rot);
    const gates = createGates(ctx, d, [...c.gates, c.gates.start]);
    R = { id, def: d, ...c, props: gates, t: -3.6, count: 4, go: false, gate: 0, lap: 0, s: mine.s, progress: d.loop && mine.s > c.course.length / 2 ? mine.s - c.course.length : mine.s, place: n + 1, wrong: 0, missed: false, over: null, last: 0, px: q.x, pz: q.z, splits: [], safe: null };
    me.progress = R.progress; mark(); place();
    return R;
  }

  /** Points the target, the map and the beacon at the next gate. */
  function mark() {
    const g = R.gates[R.gate]; R.next = g; const last = R.gate === R.gates.length - 1 && R.lap === R.laps - 1;
    game.setTarget({ x: g.x, z: g.z, label: last ? 'Finish' : g.kind === 2 ? 'Lap line' : `Gate ${R.gate + 1}`, bn: last ? 'শেষ' : 'চেকপয়েন্ট', race: true }, last ? '#d5382b' : '#f2a71b', g.hw);
  }

  function place() {
    board.length = 0; board.push({ me: true, name: 'You', bn: 'আপনি', p: R.over ? 1e9 - R.over.time : R.progress }); for (const r of rivals.list) board.push({ me: false, name: r.name[0], bn: r.name[1], p: r.finish ? 1e9 - r.finish : r.progress, color: r.paint.body, r });
    board.sort((a, b) => b.p - a.p); R.place = board.findIndex((b) => b.me) + 1; R.field = board.length;
  }

  let sortT = 0;
  function update(dt, real) {
    if (!R) return;
    R.props.update(dt);
    if (R.count > 0) {
      R.t += real; const c = Math.max(0, Math.ceil(-R.t)); if (c < R.count) { R.count = c; if (c > 0 && c <= 3) { events.emit('race:count', { n: c }); ctx.audio?.play?.('count', { gain: 0.7 }); } if (c === 0) { R.go = true; R.t = 0; game.hold = false; events.emit('race:count', { n: 0 }); ctx.audio?.play?.('go', { gain: 0.8 }); } }
      rivals.update(dt, false, me); return;
    }
    if (!R.over) R.t += dt;
    const c = R.course, x = P.pos.x, z = P.pos.z, g = R.next;
    me.x = x; me.z = z; me.v = Math.max(0, P.vel.x * Math.sin(P.heading) + P.vel.z * Math.cos(P.heading));
    if (!R.over) {
      const h = c.project(x, z, R.s, 70, pr);
      if (h.d < 60) { R.s = h.s; const loops = R.lap * c.length, raw = loops + h.s, cap = loops + g.s; R.progress = R.gate === 0 && c.loop && h.s > c.length * 0.75 && g.s < c.length * 0.6 ? raw - c.length : Math.min(raw, cap + 12); me.progress = R.progress; R.missed = raw > cap + 16 && !(c.loop && R.gate === 0 && h.s > c.length * 0.7); }
      // Through the gate? The path since the last frame has to cross it between the legs.
      const a = (R.px - g.x) * g.tx + (R.pz - g.z) * g.tz, b = (x - g.x) * g.tx + (z - g.z) * g.tz, lat = Math.abs((x - g.x) * -g.tz + (z - g.z) * g.tx);
      if (a < 0.5 && b >= 0 && b < 25 && lat < g.hw + 3.2) pass(g);
      // Facing back down the course for a moment: say so.
      const at = c.at(R.s, 0, B), along = P.vel.x * at.tx + P.vel.z * at.tz; R.wrong = P.kmh > 14 && along < -3 && !R.missed ? R.wrong + dt : Math.max(0, R.wrong - dt * 3);
    }
    R.px = x; R.pz = z;
    rivals.update(dt, true, me);
    for (const r of rivals.list) if (!r.finish && r.progress >= (R.laps - 1) * c.length + R.finish) { r.finish = R.t; r.done = 0.01; }
    if ((sortT -= dt) <= 0) { sortT = 0.15; place(); }
  }

  function pass(g) {
    R.splits.push(R.t); R.safe = { s: g.s, x: g.x, z: g.z }; ctx.audio?.play?.('checkpoint', { gain: 0.5 });
    P.boost = clamp(P.boost + 0.12, 0, 1);
    const end = R.gate === R.gates.length - 1;
    if (end && R.lap === R.laps - 1) return finish();
    if (end) { R.lap++; R.gate = 0; events.emit('race:lap', { lap: R.lap + 1, laps: R.laps, time: R.t }); } else R.gate++;
    events.emit('race:gate', { gate: R.gate, time: R.t }); mark();
  }

  function finish() {
    place(); const d = R.def, place_ = rivals.list.filter((r) => r.finish && r.finish < R.t).length + 1, time = R.t, S = game.save.data, [g, s, b] = R.par;
    // Gold, silver, bronze: by finishing place, or by beating the clock.
    const byTime = time <= g ? 1 : time <= s ? 2 : time <= b ? 3 : 0, byPlace = d.rivals && place_ <= 3 ? place_ : 0, medal = Math.min(byTime || 9, byPlace || 9) % 9, before = S.medal[d.id] || 0, best = S.best[d.id];
    const prize = medal ? d.prize[medal - 1] : 40, again = before && before <= medal ? 0.4 : 1, pay = Math.round((prize * again) / 10) * 10, i = RACES.indexOf(d), next = RACES[i + 1], wasOpen = next && open(next.id);
    if (!best || time < best) S.best[d.id] = time; if (medal && (!before || medal < before)) S.medal[d.id] = medal; S.count.races++; if (place_ === 1 && d.rivals) S.count.wins++;
    game.save.touch(); game.pay(pay, 'race');
    R.over = { time, place: place_, field: rivals.list.length + 1, medal, pay, best: Math.min(time, best || 1e9), record: !best || time < best, unlocked: next && !wasOpen && open(next.id) ? next.id : null, par: R.par, id: d.id };
    for (const q of rivals.list) if (!q.finish) q.finish = 0;
    place(); game.feat(place_ === 1 && d.rivals ? 'win' : null); game.countFeat('gold', Object.values(S.medal).filter((m) => m === 1).length);
    game.setTarget(null); events.emit('race:finish', R.over);
  }

  /** The first three are open; each later one opens when the one before it has a medal. */
  function open(id) { const i = RACES.findIndex((r) => r.id === id); return RACES[i].open || !!game.save.data.medal[RACES[i - 1].id]; }
  function stop() { if (!R) return; R.props.dispose(); rivals.clear(); R = null; game.setTarget(null); }
  // The stunt race runs across open ground: keep trees, bamboo and crops off
  // its track. Nothing is planted until every module has been created.
  for (const d of RACES) if (d.stunt) { const c = courseOf(d.id).course, q = {}; for (let u = 4; u < c.length; u += 6) { c.at(u, 0, q); if (L.riverDist(q.x, q.z) > 40) L.reserve(q.x, q.z, 10, 9, q.rot); } }

  return {
    begin, update, stop, open, courseOf, rivals, board,
    get current() { return R; },
    /** Back to the last gate passed, pointing the right way (after a wreck or R). */
    respawn() {
      if (!R) return false;
      // Ahead of a ramp, far enough back to reach the speed the jump needs.
      let s = !R.safe ? R.gates.start.s + 1 : R.safe.s + 3;
      if (R.safe && R.def.stunt) for (let d = 10; d <= 190; d += 10) { const q = R.course.at(R.safe.s - d, 0, {}); if (R.safe.s - d < R.gates.start.s || L.riverDist(q.x, q.z) < 62) break; s = R.safe.s - d; }
      const p = R.course.at(s, 0, {}); P.teleport(p.x, p.z, p.rot);
      if (R.def.stunt) P.boost = Math.max(P.boost, 0.7);
      R.px = p.x; R.pz = p.z; R.s = p.i !== undefined ? R.course.S[p.i] : s; return true;
    },
  };
}
