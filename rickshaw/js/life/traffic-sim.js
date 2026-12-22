// How people drive: following, giving way, overtaking, stopping for passengers,
// and getting out of the way of a green three-wheeler doing 270 km/h.
// No drawing and no physics in here; traffic.js owns those.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sq = (v) => v * v;

/**
 * Kinds. w,l half width and half length; v cruising speed m/s; A pull-away;
 * lane 0 = keeps to the edge, 1 = drives near the centre; where = weight per road type.
 * mass kg; knock N·s that throws it off its wheels; light: riders jump clear.
 */
export const KINDS = {
  rickshaw: { w: 0.60, l: 1.27, h: 1.75, com: 0.62, v: 4.2, A: 0.9, lane: 0, mass: 260, knock: 420, wb: 1.66, light: true, where: { highway: 2, city: 10, cityst: 10, bazar: 8, bandh: 3, rural: 3, dirt: 1.5 } },
  van: { w: 0.60, l: 1.45, h: 1.35, com: 0.55, v: 4.6, A: 0.9, lane: 0, mass: 280, knock: 420, wb: 1.86, light: true, where: { highway: 3, city: 5, cityst: 6, bazar: 10, bandh: 8, rural: 7, dirt: 7 } },
  bicycle: { w: 0.32, l: 0.95, h: 1.55, com: 0.7, v: 4.4, A: 1.0, lane: 0, mass: 95, knock: 170, wb: 1.13, light: true, where: { highway: 4, city: 5, cityst: 6, bazar: 7, bandh: 7, rural: 8, dirt: 8 } },
  motorcycle: { w: 0.38, l: 1.02, h: 1.5, com: 0.6, v: 14, A: 2.8, lane: 0.6, mass: 260, knock: 480, wb: 1.28, light: true, where: { highway: 7, city: 8, cityst: 7, bazar: 5, bandh: 6, rural: 6, dirt: 5 } },
  easybike: { w: 0.60, l: 1.40, h: 1.75, com: 0.65, v: 8, A: 1.4, lane: 0.25, mass: 620, knock: 1500, wb: 1.88, light: true, where: { highway: 6, city: 10, cityst: 7, bazar: 6, bandh: 7, rural: 8, dirt: 4 } },
  cng: { w: 0.65, l: 1.32, h: 1.68, com: 0.6, v: 11, A: 1.9, lane: 0.4, mass: 560, knock: 1400, wb: 1.73, light: true, where: { highway: 5, city: 9, cityst: 6, bazar: 1.5, bandh: 1.5, rural: 3, dirt: 0 } },
  nosimon: { w: 0.78, l: 1.85, h: 1.7, com: 0.75, v: 7.5, A: 1.0, lane: 0.15, mass: 1000, knock: 2600, wb: 2.4, light: true, where: { highway: 3, city: 0.5, cityst: 0.4, bazar: 2.5, bandh: 3.5, rural: 4, dirt: 5 } },
  truck: { w: 1.22, l: 3.50, h: 2.6, com: 1.15, v: 14, A: 0.9, lane: 0.55, mass: 9500, knock: 15500, wb: 4.0, where: { highway: 8, city: 2.5, cityst: 0, bazar: 0, bandh: 0, rural: 0, dirt: 0 } },
  bus: { w: 1.24, l: 4.68, h: 2.95, com: 1.25, v: 18, A: 1.0, lane: 0.75, mass: 9000, knock: 15000, wb: 4.9, where: { highway: 9, city: 4.5, cityst: 0, bazar: 0, bandh: 0, rural: 0, dirt: 0 } },
  microbus: { w: 0.89, l: 2.40, h: 1.95, com: 0.8, v: 19, A: 2.0, lane: 0.8, mass: 1900, knock: 5200, wb: 2.94, where: { highway: 5, city: 4, cityst: 2, bazar: 0, bandh: 0.4, rural: 1, dirt: 0 } },
  car: { w: 0.89, l: 2.25, h: 1.43, com: 0.6, v: 20, A: 2.3, lane: 0.85, mass: 1250, knock: 3600, wb: 2.58, where: { highway: 5, city: 6, cityst: 3, bazar: 0, bandh: 0, rural: 0.5, dirt: 0 } },
  ambulance: { w: 0.89, l: 2.40, h: 2.05, com: 0.8, v: 22, A: 2.3, lane: 0.95, mass: 1950, knock: 5400, wb: 2.94, where: { highway: 0.8, city: 0.7, cityst: 0.2, bazar: 0, bandh: 0, rural: 0.2, dirt: 0 } },
  pickup: { w: 0.90, l: 2.42, h: 1.75, com: 0.75, v: 17, A: 1.9, lane: 0.6, mass: 1800, knock: 5000, wb: 2.9, where: { highway: 4, city: 3, cityst: 1.5, bazar: 0.6, bandh: 0.6, rural: 1.5, dirt: 0.4 } },
  tractor: { w: 0.88, l: 1.75, h: 2.1, com: 0.8, v: 5.6, A: 0.8, lane: 0.1, mass: 2400, knock: 6500, wb: 1.87, trailer: 2.05, where: { highway: 1.6, city: 0, cityst: 0, bazar: 0.3, bandh: 1.4, rural: 2, dirt: 3 } },
};
const PICKS_UP = { rickshaw: 1, van: 1, easybike: 1.6, cng: 1.2, bus: 1.8 };

export function createSim(L, net, rng) {
  const list = [], obs = [], nodes = new Map(), P = [], K = 12;
  for (let i = 0; i <= K; i++) P.push({ x: 0, y: 0, z: 0, tx: 0, tz: 0, d: 0 });
  const A = {}, player = { isPlayer: true, x: 1e6, z: 1e6, vx: 0, vz: 0, hx: 0.6, hz: 1.35, fx: 0, fz: 1, road: null, s: 0, lat: 0, speed: 0, v: 0, horn: false };
  const nodeState = (n) => { let s = nodes.get(n); if (!s) nodes.set(n, (s = [])); return s; };
  // Room to drive in, metres left of the centre line: bazar stalls reach into the
  // road, and the avenues have a fenced strip down the middle that nobody can cross.
  const LEFT = (road) => (road.type === 'bazar' ? 3.45 : road.hw), RIGHT = (road) => (road.type === 'city' ? 0.85 : 0.1 - road.hw);
  const edgeRoom = (v) => v.road.type === 'bazar' ? 3.5 - v.k.w : v.road.hw + (L.bridgeAt(v.road, v.s) ? -0.25 : v.road.sh * 0.72) - v.k.w; // furthest left one can go
  const laneOf = (v, road) => { const room = LEFT(road), slow = room - v.k.w - 0.35, fast = Math.min(slow, Math.max(v.k.w + 0.35 + Math.max(0, RIGHT(road)), room * 0.42)); return slow + (fast - slow) * v.k.lane + v.wander * Math.min(0.3, slow - fast + 0.12); };

  /** How far left of the centre line somebody is, seen in v's direction; null while crossing a junction. */
  const offAt = (v, u) => (u.loose || u.tow || u.isPlayer ? -v.dir * u.lat : u.conn ? null : u.o);
  let count = 0;
  const sim = {
    list, obs, player, crossings: [], time: 0, honk: null,
    make(kind, road, dir, s) {
      const k = KINDS[kind], v = {
        k, kind, id: ++count, road, dir, s, o: 0, ov: 0, oT: 0, conn: null, cs: 0, next: null, grant: false, v: 0, a: 0, cruise: k.v * (0.84 + rng() * 0.32), wander: rng() - 0.5,
        gap: 1e3, lead: null, leadV: 0, pass: null, passR: true, passO: 0, passT: 0, pullT: 0, dodgeT: 0, dodgeO: 0, oMin: -99, oMax: 99, blocked: 0, squeeze: false, stopT: 0, parked: false, shock: 0, wait: 0, stuck: 0, honkT: rng() * 5, think: Math.floor(rng() * 3),
        x: 0, y: 0, z: 0, tx: 0, tz: 1, vx: 0, vz: 0, hx: k.w, hz: k.l, fx: 0, fz: 1, loose: false, blink: 0, nextStop: 20 + rng() * 90,
      };
      v.o = v.oT = laneOf(v, road); v.v = Math.min(v.cruise, road.speed, net.limit(road, dir, s)) * 0.9; sim.choose(v); sim.locate(v, 0, v); return v;
    },
    laneOf, edgeRoom,
    /** Picks the way to go at the end of the road one is on. */
    choose(v) {
      const node = L.nodes[v.dir > 0 ? v.road.to : v.road.from]; let best = null, total = 0;
      for (const r of node.roads) {
        if (r === v.road && node.roads.length > 1) continue;
        const dir = r.from === node.id ? 1 : -1, tdir = r === v.road ? -v.dir : dir, c = net.connector(v.road, v.dir, r, tdir);
        let w = (v.k.where[r.type] ?? 1) + 0.02; if (c.straight > 0.8) w *= v.road.type === 'highway' ? 5 : 1.8; if (r.type === v.road.type) w *= 1.5; if (c.straight < -0.5 && !c.round && r !== v.road) w *= 0.15;
        total += w; if (rng() * total < w) best = c;
      }
      v.next = best; v.grant = false;
    },
    /** Position d metres further along the way, keeping the present offset. */
    locate(v, d, out) {
      let c = v.conn, s = v.cs + d;
      if (!c) {
        const left = v.next ? (v.next.s0 - v.s) * v.dir : 1e9;
        if (d <= left) { L.along(v.road, v.s + v.dir * d, -v.dir * v.o, A); out.x = A.x; out.y = A.y; out.z = A.z; out.tx = A.tx * v.dir; out.tz = A.tz * v.dir; return out; }
        c = v.next; s = d - left;
      }
      if (s <= c.len) { const t = s / c.len, nom = c.nf + (c.nt - c.nf) * t; let e = clamp(v.o - nom, -2.9, 2.9); if (c.turn < 0 && e > 0) e *= 1 - 0.75 * Math.sin(Math.PI * t); return net.onConn(c, s, e, out); } // no cutting the corner
      L.along(c.to, c.s1 + c.tdir * (s - c.len), -c.tdir * Math.min(v.o, LEFT(c.to) - v.k.w), A); out.x = A.x; out.y = A.y; out.z = A.z; out.tx = A.tx * c.tdir; out.tz = A.tz * c.tdir; return out;
    },
    /** Anything already within r metres? */
    near(x, z, r, but) { for (const u of obs) if (u !== but && sq(u.x - x) + sq(u.z - z) < sq(r + u.hz)) return u; return null; },
    release(v) { const c = v.conn || v.next; if (c) { const g = nodeState(c.node), i = g.indexOf(v); if (i >= 0) g.splice(i, 1); } v.grant = false; },
    remove(v) { sim.release(v); const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); },
  };

  const say = (v, kind) => { if (v.honkT <= 0) { v.honkT = 1.6 + rng() * 2.5; sim.honk?.(v, kind); } };

  function mayEnter(v, c, left) {
    const g = nodeState(c.node);
    // Only whoever is first in the queue may claim the junction.
    for (const u of list) if (u !== v && !u.loose && !u.conn && !u.grant && !u.parked && u.road === v.road && u.dir === v.dir) { const d = (u.s - v.s) * v.dir; if (d > 0 && d < left + 1 && Math.abs(u.o - v.o) < u.k.w + v.k.w + 0.3) return false; }
    // Never drive into a junction one cannot leave.
    for (const u of list) if (u !== v && !u.conn && u.road === c.to && u.dir === c.tdir && u.v < 1.2 && !u.parked && u.stopT <= 0) { const d = (u.s - c.s1) * c.tdir; if (d > -u.k.l && d < v.k.l * 2 + u.k.l + 1 && Math.abs(u.o - c.nt) < 2) return false; }
    if (c.round) {
      for (const u of g) {
        if (!u.conn || u === v) continue;
        const R = u.conn.round, phi = Math.atan2(u.z - L.roundabout.z, u.x - L.roundabout.x), two = Math.PI * 2, d = (((c.round.a0 - phi) % two) + two) % two, rest = u.conn.len - u.cs;
        if (d < 1.05 + (u.k.l + v.k.l) / R.r && rest > d * R.r - 5) return false; // coming round from the right
        if (d > two - 0.2 - (u.k.l + v.k.l) / R.r && u.v < 3.5) return false; // only just gone past
      }
      return true;
    }
    for (const u of g) {
      if (u === v) continue; const uc = u.conn || u.next; if (net.clash(c, uc)) return false;
      if (uc.from === c.from && uc.fdir === c.fdir) { const lead = left + (u.conn ? u.cs : -(u.next.s0 - u.s) * u.dir) - u.k.l - v.k.l; if (lead < 0.4) return false; } // not two abreast
    }
    for (const u of list) if (u !== v && !u.loose && !u.grant && !u.conn && u.next?.node === c.node && u.wait > v.wait + 6 && net.clash(c, u.next)) return false; // first come, first served
    // Side roads wait for the main road, though not for ever.
    if (v.wait < 7) for (const u of list) {
      if (u === v || u.loose || u.conn || u.grant || !u.next || u.next.node !== c.node || u.road.priority <= v.road.priority || u.v < 1) continue;
      const d = (u.next.s0 - u.s) * u.dir; if (d > 0 && d / u.v < 3.2 && net.clash(c, u.next)) return false;
    }
    const pd = Math.hypot(player.x - c.node.x, player.z - c.node.z); // and for a player who is clearly not going to stop
    if (left > 1 && pd < 60 && player.speed > 9 && (player.vx * (c.node.x - player.x) + player.vz * (c.node.z - player.z)) / (pd * player.speed + 0.1) > 0.9 && pd / player.speed < 2.2 && player.road !== v.road) return false;
    return true;
  }

  /** Looks along the way ahead: who is in front, how far, how fast. */
  function look(v) {
    const range = clamp(v.v * 3.2 + 9, 12, 75), step = range / K;
    for (let i = 0; i <= K; i++) { sim.locate(v, i * step, P[i]); P[i].d = i * step; }
    v.gap = 1e3; v.lead = null; v.leadV = 0; v.oMin = -99; v.oMax = 99;
    for (const u of obs) {
      if (u === v || u.tow === v) continue;
      const mine = v.stuck > 1.5 && u.lead === v && v.id < u.id; if (mine && v.stuck > 6) continue; // each waiting for the other: the elder goes first
      const dx = u.x - v.x, dz = u.z - v.z, R = range + u.hz + 2; if (dx * dx + dz * dz > R * R) continue;
      // Whoever is alongside limits how far one may drift that way.
      const df = dx * v.tx + dz * v.tz, dl = dx * v.tz - dz * v.tx;
      const closing = (v.vx - u.vx) * v.tx + (v.vz - u.vz) * v.tz; if (Math.abs(df) < v.k.l + u.hz + 0.6 + clamp(df > 0 ? closing : -closing, 0, 9) * 0.7 && Math.abs(dl) < 5) { const cs = Math.abs(u.fx * v.tx + u.fz * v.tz), room = v.k.w + u.hx * cs + u.hz * (1 - cs) + 0.2 + (v.k.l + u.hz) * 0.025; if (dl > 0) v.oMax = Math.min(v.oMax, v.o + dl - room); else v.oMin = Math.max(v.oMin, v.o + dl + room); }
      for (let i = 0; i < K; i++) {
        const a = P[i], b = P[i + 1], ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez; if (l2 < 1e-4) continue;
        const t = ((u.x - a.x) * ex + (u.z - a.z) * ez) / l2; if (t < 0 && i > 0 || t > 1 && i < K - 1 || t < -0.4) continue;
        const l = Math.sqrt(l2), nx = ex / l, nz = ez / l, lat = Math.abs((u.x - a.x) * nz - (u.z - a.z) * nx), cs = Math.abs(u.fx * nx + u.fz * nz), sn = Math.sqrt(Math.max(0, 1 - cs * cs));
        const reach = v.k.w + u.hx * cs + u.hz * sn + (mine ? 0.02 : v.conn ? (v.conn.round ? 1.5 : 0.55) : u.loose ? 0.25 : 0.12), len = u.hz * cs + u.hx * sn;
        if (lat > reach) continue;
        const g = a.d + clamp(t, 0, 1.6) * l - v.k.l - len, uv = u.vx * nx + u.vz * nz;
        if (g < -(v.k.l + len) * 0.6 && uv >= 0) continue; // alongside or behind
        // Someone behind me who overlaps is their problem, not mine.
        if (!u.isPlayer && !u.loose && dx * v.tx + dz * v.tz < 0.2) continue;
        if (g < v.gap) { v.gap = g; v.lead = u; v.leadV = uv; }
        break;
      }
    }
  }

  /** Is the strip at offset o free for the next dist metres of this road? */
  function clear(v, o, dist, speed, but) {
    for (const u of obs) {
      if (u === v || u === but || u.tow === v || (but && u.tow === but)) continue;
      const ur = u.isPlayer || u.loose || u.tow ? u.road : u.conn ? null : u.road; if (ur !== v.road) continue;
      const uo = u.isPlayer || u.loose || u.tow ? -v.dir * u.lat : u.dir === v.dir ? u.o : -u.o, d = (u.s - v.s) * v.dir; if (Math.abs(uo - o) > v.k.w + u.hx + 0.35 && !(u.pass && u.dir === v.dir && Math.abs(u.passO - o) < v.k.w + u.hx + 0.35)) continue;
      const uv = (u.vx * v.tx + u.vz * v.tz); // along my way
      const T = dist / Math.max(4, speed); if (d > -v.k.l - u.hz - 1.5 && d < dist + 4 && uv < speed * 0.9) { if (uv >= -0.5 || d < dist - uv * T + 12) return false; }
      if (d > 0 && uv < -0.5 && d < dist - uv * T + 12) return false;
      if (d <= 0 && d > -30 && uv > speed + 1.5 && -d < (uv - speed) * 3.5) return false; // someone faster is coming up
    }
    return true;
  }

  function think(v) {
    const R = v.road, k = v.k; look(v);
    v.blink = 0;
    if (v.conn) { v.oT = laneOf(v, v.cs > v.conn.len * 0.5 ? v.conn.to : R); if (v.conn.turn) v.blink = v.conn.turn < 0 ? 4 : 8; v.pass = null;
      v.squeeze = v.lead === player && player.speed < 1.5 && v.stuck > 1.2 && player.road === v.conn.to; // player parked at the exit: edge out round
      if (v.squeeze) v.oT = Math.max(RIGHT(v.conn.to) + k.w, -v.conn.tdir * player.lat - player.hx - k.w - 0.5); return; }
    let target = laneOf(v, R); const left = (v.next.s0 - v.s) * v.dir;
    if (left < 32 && v.next.turn) v.blink = v.next.turn < 0 ? 4 : 8;

    // ---- overtaking
    if (v.pass) {
      const u = v.pass, d = u.road === R ? (u.s - v.s) * v.dir : -99, done = d < -(k.l + u.hz + 2.2 + (u.trail || 0));
      if (done || u.gone || v.passT > 14 || left < 6) v.pass = null; else {
        if (v.passR && d > -k.l) { const uo = offAt(v, u) ?? v.passO + 9; v.passO = clamp(uo - (u.loose ? Math.max(u.hx, u.hz * 0.8) : u.hx) - k.w - 0.45, v.passO - 0.5, v.passO); }
        target = v.passO; v.blink = 8;
        const l = v.lead; if (l && l !== u && v.gap < 26 && v.leadV < -0.5 && d > k.l + u.hz + 0.4) { v.pass = null; if (d > 0) v.blocked = 1.6; say(v, 'pass'); } // someone is coming: tuck back in
      }
    } else if (v.lead && (v.lead !== player || (player.speed < 1.5 && v.stuck > 1.2)) && v.leadV > -0.8 && !v.parked && v.stopT <= 0 && v.blocked <= 0 && v.gap < 7 + v.v * 1.6 && left > 22) {
      const u = v.lead, uo = offAt(v, u) ?? 0, want = Math.min(v.cruise, R.speed * 1.05, net.limit(R, v.dir, v.s) + 1);
      if (u.road === R && !u.conn && want > v.leadV + 0.9) {
        const lat = u.loose ? Math.max(u.hx, u.hz * 0.8) : u.hx, o = uo - lat - k.w - (u.loose ? 0.6 : 0.5), sp = Math.max(want, v.leadV + 1.5), T = (v.gap + 2 * u.hz + 2 * k.l + (u.trail || 0) + 5) / Math.max(1, sp - v.leadV), need = sp * T;
        if (o - k.w > RIGHT(R) && T < 14 && need < left - 22 && clear(v, o, need, sp, u)) { v.pass = u; v.passR = true; v.passO = o; v.passT = 0; target = o; if (rng() < 0.5) say(v, 'pass'); }
        else if (u.v < 0.3 && uo < 0.8) { const o2 = uo + lat + k.w + 0.45; if (o2 < edgeRoom(v) && clear(v, o2, need, sp, u)) { v.pass = u; v.passR = false; v.passO = o2; v.passT = 0; target = o2; } }
      }
    }

    // ---- stopping for a passenger, and moving off again
    if (v.stopT > 0 || v.parked) target = Math.max(target, Math.min(edgeRoom(v), LEFT(R) + 0.1)); 
    // ---- making room for the player: pushed by the horn or by common sense
    if (v.pullT > 0) target = Math.max(target, edgeRoom(v) * 0.94);
    if (v.dodgeT > 0) target = v.dodgeO;
    const jam = v.stuck > 4 && v.lead && !v.lead.isPlayer && v.gap < 4; if (jam) target = v.lead.dir === -v.dir || v.lead.loose ? edgeRoom(v) : target; v.squeeze = jam || (!!v.pass && v.v < 0.5) || (left < 6 && v.o < v.next.nf - 2.7); // nose to nose, pulling out from a standstill, or at the junction on the wrong side after overtaking: edge over
    v.oT = clamp(target, RIGHT(R) + k.w, edgeRoom(v));

    if (player.road === R && !v.parked) {
      const po = -v.dir * player.lat, d = (player.s - v.s) * v.dir, pv = player.vx * v.tx + player.vz * v.tz, over = Math.abs(po - v.o) < k.w + player.hx + 0.55;
      if (d < 0 && d > -70) { const close = pv - v.v; if ((player.horn && d > -48 && pv > 1 && po < R.hw + 1.5) || (over && close > 5 && -d < close * 1.7)) { if (v.pullT <= 0) v.pullT = 2.6 + rng(); } } else if (d > 0 && pv < -1.5) {
        const ttc = (d - k.l - player.hz) / (v.v - pv);
        if (over && ttc < 2.1 && v.dodgeT <= 0) { const room = edgeRoom(v); v.dodgeT = 1.3; const leftO = po + k.w + player.hx + 0.7, rightO = po - k.w - player.hx - 0.7; v.dodgeO = leftO < room ? leftO : rightO > RIGHT(R) + k.w && po > v.o ? rightO : room; say(v, 'warn'); }
      }
    }
  }

  function step(v, dt) {
    const k = v.k, c0 = v.conn; let R = v.road;
    v.honkT -= dt; v.pullT -= dt; v.dodgeT -= dt; v.blocked -= dt; v.passT += dt; v.shock -= dt;
    if (++v.think % 3 === 0) think(v); else v.gap -= Math.max(-2, v.v - v.leadV) * dt;

    // Speed one would like here.
    let want = Math.min(v.cruise, R.speed * (k.v > 10 ? 1.05 : 1)), B = 2.4; const left = c0 ? c0.len - v.cs : (v.next.s0 - v.s) * v.dir;
    if (c0) want = Math.min(want, c0.vmax); else {
      want = Math.min(want, net.limit(R, v.dir, v.s) * (k.w < 0.5 ? 1.2 : 1));
      want = Math.min(want, Math.sqrt(sq(v.next.vmax) + 2 * 1.5 * Math.max(0, left)));
    }
    if (v.pass) want = Math.max(want, Math.min(want * 1.12, v.pass.v + 5)); if (v.pullT > 0) want *= 0.82; if (v.dodgeT > 0) want *= 0.35;
    let gap = v.gap, lv = v.leadV;
    if (v.pass && v.lead === v.pass) { // pulling out: no need to brake when one will be past its corner in time
      const need = Math.abs(v.passO - v.o), side = Math.min(1.3, Math.max(0.2, v.v * 0.24 * Math.min(1, 2.4 / k.l))); if (gap > 0 && need / side < (gap / Math.max(0.5, v.v - lv)) * 0.8) gap = 1e3;
    }

    // A claim on the junction that cannot be used, because somebody is in the way, is given up at once: it would hold up everyone else.
    if (!c0 && v.grant && v.v < 0.3 && (left > 9 || v.stuck > 5)) { sim.release(v); v.stuck = Math.min(v.stuck, 1); }
    // Stop line, closed barrier, passenger at the kerb.
    if (!c0 && v.next && left < sq(v.v) / 3 + 9) {
      if (!v.grant && (v.think % 3 === 0 || left < 1.2) && v.o > v.next.nf - 2.8 && mayEnter(v, v.next, left)) { v.grant = true; nodeState(v.next.node).push(v); }
      if (!v.grant) { if (left < gap) { gap = left; lv = 0; } if (v.v < 0.5) v.wait += dt; } else v.wait = 0;
    }
    for (const g of sim.crossings) if (g.closed && g.road === R && !c0) { const d = (g.s - v.s) * v.dir - g.stop - k.l; if (d > -1.2 && d < 60 && d < gap) { gap = Math.max(0.05, d); lv = 0; } }
    if (v.stopT > 0) { v.stopT -= dt; v.blink = 4; if (Math.abs(v.o - v.oT) < 0.6 || v.v < 1.5) want = 0; else want = Math.min(want, 3); if (v.stopT <= 0) v.nextStop = 25 + rng() * 80; } else if (PICKS_UP[v.kind] && !c0 && !v.parked && (v.nextStop -= dt * PICKS_UP[v.kind]) < 0) {
      if (left > 45 && !v.pass && !L.bridgeAt(R, v.s) && R.type !== 'city' && !sim.crossings.some((g) => g.road === R && Math.abs(g.s - v.s) < 30) && (v.dir > 0 ? v.s : R.length - v.s) > 30) v.stopT = 7 + rng() * 9; else v.nextStop = 6;
    }
    if (v.parked || v.shock > 0) want = 0;
    if (want < 0.1) want = 0.001;

    // Intelligent-driver rule, plus a hard brake when it gets close.
    const g = Math.max(0.15, gap - 0.9), sS = Math.max(0, 0.6 + v.v * 0.85 + (v.v * (v.v - lv)) / (2 * Math.sqrt(k.A * B)));
    let a = k.A * (1 - Math.pow(v.v / want, 4) - sq(sS / (g + 0.6))); if (gap < 0.9 && lv < v.v) a = Math.min(a, -5); if (v.dodgeT > 0 || v.shock > 0) a = Math.min(a, -5.5);
    a = clamp(a, gap < 12 || v.shock > 0 ? -7.5 : -4.5, k.A); v.a += (a - v.a) * Math.min(1, dt * 9); v.v = Math.max(0, v.v + v.a * dt); if (v.v < 0.05 && a <= 0) v.v = 0;

    // Sideways, never faster than the wheels allow.
    const quick = v.dodgeT > 0 ? 3.4 : v.pullT > 0 ? 2.2 : 1.3, long = Math.min(1, 2.4 / k.l), max = Math.max(v.squeeze ? 0.3 * long : 0, Math.min(quick, v.v * (v.dodgeT > 0 ? 0.55 : 0.24) * long)), oT = v.oMin > v.oMax ? v.o : clamp(v.oT, v.oMin, v.oMax), ov = clamp((oT - v.o) * (v.dodgeT > 0 ? 5 : 1.5), -max, max); v.ov += (ov - v.ov) * Math.min(1, dt * (v.dodgeT > 0 ? 9 : 4)); 
    const o0 = v.o; v.o += v.ov * dt; // and never into whoever is alongside
    if (v.ov > 0 && v.o > v.oMax) { v.o = Math.max(o0, v.oMax); v.ov = 0; } else if (v.ov < 0 && v.o < v.oMin) { v.o = Math.min(o0, v.oMin); v.ov = 0; }

    // Along the way.
    const ds = v.v * dt;
    if (v.conn) { v.cs += ds; if (v.cs >= v.conn.len) { const c = v.conn, over = v.cs - c.len; sim.release(v); v.conn = null; v.road = c.to; v.dir = c.tdir; v.s = c.s1 + c.tdir * over; sim.choose(v); v.wait = 0; } } else {
      v.s += v.dir * ds; const rest = (v.next.s0 - v.s) * v.dir;
      if (rest <= 0) { if (v.grant) { v.conn = v.next; v.cs = -rest; v.pass = null; if (v.conn.round || v.conn.turn) v.stopT = 0; } else { v.s = v.next.s0 - v.dir * 0.01; v.v = 0; } }
    }
    // Being held up makes people impatient.
    if (v.v < 0.3 && !v.parked && v.stopT <= 0 && v.shock <= 0) { v.stuck += dt; if (v.stuck > 4 && rng() < dt * 0.25 && k.v > 5) say(v, 'jam'); } else v.stuck = Math.max(0, v.stuck - dt * 3);
  }

  sim.update = (dt) => { sim.time += dt; for (const v of list) if (!v.loose) step(v, dt); };
  return sim;
}
