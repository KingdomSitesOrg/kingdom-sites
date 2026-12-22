// Cows, goats, dogs, hens, ducks, crows, egrets and the odd kite overhead.
// Like people they belong to places, live only near the player and always get
// out of the way: herds trot aside, hens scatter, crows go up in a cloud.

import * as THREE from 'three';
import { makeRng, clamp, wrapAngle, hash } from '../core/util.js';
import { OCC } from '../world/layout.js';
import { createBeasts, BEAST, BIRD } from './people-beasts.js';
import { probeWall } from './people-threats.js';

const CELL = 128, PI = Math.PI, TAU = PI * 2;
const col = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const COATS = {
  cow: ['#a39079', '#6f4732', '#84573a', '#c9c0ae', '#3a302a', '#a58661', '#5f3b2a', '#d2cbbc'].map(col), calf: ['#84573a', '#a58661', '#6f4732', '#54392a'].map(col),
  goat: ['#1c1917', '#221c18', '#4a3326', '#8f7d66', '#cfc8ba', '#2a201b'].map(col), dog: ['#a07a50', '#ad8c62', '#7a5236', '#2b2522', '#c4b69c', '#8e6540'].map(col),
  hen: ['#6e3d24', '#85522f', '#3a2a22', '#cfc5b0', '#553122', '#a8854f'].map(col), rooster: ['#66301d', '#7f4222'].map(col), duck: ['#cfcabd', '#7c6a53', '#665645', '#a59880'].map(col), crow: [col('#111114')], egret: [col('#d8d8d2')], kite: [col('#5a3a22')],
};
// speed: trotting away; walk; body: [half length ahead, behind, half width]; leg length and stride size for the feet.
const Q = {
  cow: { size: 0.98, walk: 0.75, trot: 3.6, body: [1.15, 0.6, 0.36], leg: 0.9, amp: 0.30, lead: 2.0, graze: 1.3, blob: 2.1 }, calf: { size: 0.66, walk: 0.8, trot: 4.4, body: [0.8, 0.42, 0.26], leg: 0.6, amp: 0.34, lead: 1.7, graze: 1.3, blob: 1.4 },
  goat: { size: 1, walk: 0.8, trot: 4.6, body: [0.55, 0.34, 0.2], leg: 0.46, amp: 0.4, lead: 1.5, graze: 1.0, blob: 1.0 }, dog: { size: 1, walk: 1.1, trot: 5.6, body: [0.52, 0.34, 0.18], leg: 0.46, amp: 0.46, lead: 1.4, graze: 0.75, blob: 0.95 },
};
const F = { hen: { size: 1, cruise: 4.2, near: 5.5, r: 0.16, walk: 0.35 }, rooster: { size: 1, cruise: 4.4, near: 5.5, r: 0.18, walk: 0.35 }, duck: { size: 1.05, cruise: 2.2, near: 7, r: 0.2, walk: 0.3 }, crow: { size: 1.12, cruise: 9.5, near: 9, r: 0.2, walk: 0.35 }, egret: { size: 1, cruise: 8.5, near: 15, r: 0.2, walk: 0.22 }, kite: { size: 1.25, cruise: 9 } };

export function createAnimals(ctx, { ground }) {
  const { layout: L, terrain, phys, events, q } = ctx, { beasts, flock } = createBeasts(ctx), HALF = L.HALF, group = new THREE.Group(), rnd = Math.random, tmp = {}, tmp2 = {};
  group.name = 'animals'; group.matrixAutoUpdate = false; group.add(beasts.mesh, flock.mesh); ctx.scene.add(group);
  const low = q.mobile, RQ = Math.min(130, q.peopleDist), RB = Math.min(150, q.peopleDist * 1.1), maxQ = low ? 14 : 28, maxB = low ? 44 : 104;

  // ------------------------------------------------------------------ which animals belong where
  const cells = new Map(), key = (cx, cz) => cx * 4096 + cz, roadsIn = new Map(), pondsIn = new Map(), polesIn = new Map(); let poles = false;
  const cellOf = (p) => key(Math.floor((p.x + HALF) / CELL), Math.floor((p.z + HALF) / CELL)), into = (m, k, v) => { let a = m.get(k); if (!a) m.set(k, (a = [])); a.push(v); };
  for (const road of L.roads) for (const p of road.samples) { const k = cellOf(p); let m = roadsIn.get(k); if (!m) roadsIn.set(k, (m = new Map())); const e = m.get(road); if (!e) m.set(road, [p.s, p.s]); else { e[0] = Math.min(e[0], p.s); e[1] = Math.max(e[1], p.s); } }
  for (const p of L.ponds) into(pondsIn, cellOf(p), p);

  function plan(cx, cz) {
    const x0 = cx * CELL - HALF, z0 = cz * CELL - HALF, r = makeRng((cx * 51713) ^ (cz * 90001) ^ 0x77b), out = [], open = (x, z) => !(L.occAt(x, z) & (OCC.WATER | OCC.RAIL | OCC.LOT));
    const add = (o) => { o.seed = Math.floor(r() * 1e9); o.live = null; out.push(o); return o; };
    const quad = (kind, x, z, mode, o = {}) => (open(x, z) ? add({ quad: true, kind, x, z, rot: r() * TAU, mode, ...o }) : null), birds = (kind, x, z, n, R, o = {}) => add({ quad: false, kind, x, z, n, R, ...o });
    for (const lot of L.lotsIn(x0, z0, x0 + CELL, z0 + CELL)) {
      const c = Math.cos(lot.rot), s = Math.sin(lot.rot), W = lot.w / 2, D = lot.d / 2, at = (a, b) => [lot.x + a * c + b * s, lot.z - a * s + b * c], sd = r() < 0.5 ? -1 : 1;
      if (/house|shed/.test(lot.kind)) {
        if (r() < 0.34) { const [x, z] = at(sd * (W + r.range(2, 4)), r.range(-D, D * 0.6)), k = quad('cow', x, z, r() < 0.3 ? 'lie' : 'graze', { tether: true }); if (k && r() < 0.35) quad('calf', x + 1.6, z + 1.1, 'graze'); }
        if (r() < 0.36) { const [x, z] = at(-sd * (W + r.range(1.2, 3)), r.range(-D, D)); for (let i = 0, n = r.int(1, 3); i < n; i++) quad('goat', x + i * 1.1, z + r.range(-1, 1), r() < 0.25 ? 'lie' : 'graze', { tether: i === 0 && r() < 0.6 }); }
        if (r() < 0.75) { const [x, z] = at(r.range(-W, W), D + r.range(1.6, 4)); birds('hen', x, z, r.int(3, 7), 2.2); }
        if (r() < 0.16) { const [x, z] = at(r.range(-W, W), D + r.range(1, 2)); quad('dog', x, z, r() < 0.6 ? 'lie' : 'wander'); }
        if (r() < 0.14 && !low) birds('crow', lot.x + (r() - 0.5) * W * c, lot.z - (r() - 0.5) * W * s, r.int(1, 3), W * 0.6, { roof: lot });
      } else if (lot.zone === 'bazar') {
        if (r() < 0.05) { const [x, z] = at(r.range(-W, W), D + 2.6); quad('dog', x, z, r() < 0.5 ? 'lie' : 'wander'); } if (r() < 0.02) { const [x, z] = at(0, D + 2.8); quad('goat', x, z, 'wander'); } if (r() < 0.05) { const [x, z] = at(0, D + 3.4); birds('crow', x, z, r.int(3, 6), 1.8); }
      } else if (lot.zone === 'city' && r() < 0.05) { const [x, z] = at(r.range(-W, W), D + 1.4); quad('dog', x, z, r() < 0.6 ? 'lie' : 'wander'); }
    }
    for (const [road, [s0, s1]] of roadsIn.get(key(cx, cz)) || []) {
      if (/city|highway|bazar/.test(road.type)) continue; const n = Math.max(1, Math.round((s1 - s0) / 64)), verge = road.hw + road.sh;
      for (let i = 0; i < n; i++) {
        const s = s0 + (i + r()) * ((s1 - s0) / n), sd = r() < 0.5 ? -1 : 1, put = (lat, turn) => { L.along(road, s, sd * lat, tmp); return { x: tmp.x, z: tmp.z, rot: tmp.rot + turn }; }, on = !L.bridgeAt(road, s) && s > 8 && s < road.length - 8; if (!on) continue; const k = r();
        if (k < 0.24) { const p = put(verge + r.range(0.6, 2.6), r() * TAU); quad('cow', p.x, p.z, 'graze', { rot: p.rot, tether: true }); } else if (k < 0.34) { const p = put(road.hw + 0.95, r.range(-0.4, 0.4) + (r() < 0.5 ? PI : 0)); quad('cow', p.x, p.z, 'lie', { rot: p.rot }); }
        else if (k < 0.40) { const p = put(road.hw - 1.1, 0); quad(r() < 0.75 ? 'cow' : 'goat', p.x, p.z, 'amble', { rot: p.rot, road, s, lat: sd * (road.hw - 1.0), dir: r() < 0.5 ? 1 : -1 }); } else if (k < 0.54) { const p = put(verge + r.range(0, 1.4), 0); for (let g = 0, m = r.int(1, 3); g < m; g++) quad('goat', p.x + g * 1.2, p.z + r.range(-1, 1), 'graze', { tether: g === 0 }); }
        else if (k < 0.60) { const p = put(road.hw + 0.7, 0); quad('dog', p.x, p.z, r() < 0.5 ? 'lie' : 'wander', { rot: p.rot }); }
        if (r() < 0.2) { const p = put(road.hw - r.range(0.2, 1.4), 0); birds('crow', p.x, p.z, r.int(4, 8), 2.4); }
      }
    }
    for (const p of pondsIn.get(key(cx, cz)) || []) { if (r() < 0.75) birds('duck', p.x, p.z, r.int(3, 7), Math.min(p.rx, p.rz) * 0.55, { pond: p }); if (r() < 0.5) { const a = r() * TAU; for (let k = 0.9; k < 1.3; k += 0.04) { const x = p.x + Math.cos(a) * p.rx * k, z = p.z + Math.sin(a) * p.rz * k; if (terrain.height(x, z) > (p.y ?? L.WATER_Y) - 0.12) { birds('egret', x, z, r.int(1, 2), 1.2); break; } } } }
    for (let i = 0; i < 7; i++) {
      const x = x0 + r() * CELL, z = z0 + r() * CELL; if (L.occAt(x, z) || L.zoneAt(x, z) !== 'field') continue; const f = L.fieldAt(x, z, tmp2), k = r();
      if (/paddy|ploughed|fallow/.test(f.crop) && k < 0.42) birds('egret', x, z, r.int(2, 6), 5); else if (/stubble|fallow/.test(f.crop) && k < 0.7) { for (let j = 0, n = r.int(1, 3); j < n; j++) quad('cow', x + j * 5 + r.range(-1, 1), z + r.range(-4, 4), 'graze', { tether: true }); if (r() < 0.6) birds('egret', x + 2, z + 1, r.int(1, 3), 3); } else if (k > 0.88) birds('crow', x, z, r.int(3, 7), 3);
    }
    if (!poles && ctx.city?.lines?.poles) { poles = true; for (const p of ctx.city.lines.poles) into(polesIn, cellOf(p), p); }
    for (const p of polesIn.get(key(cx, cz)) || []) if (hash(p.id, 91) < 0.3) birds('crow', p.x, p.z, 1 + Math.floor(hash(p.id, 92) * 5), 0, { pole: p });
    return out;
  }

  // ------------------------------------------------------------------ coming alive near the player
  const herd = [], flocks = [], kites = []; let nQ = 0, nB = 0, sel = 0, tick = 0, ray = null;
  /** Height of whatever roof stands at a point, or null. Looked up once, when a bird needs a perch there. */
  function roofAt(x, z) {
    const y = terrain.height(x, z), R = ray || (ray = new THREE.Raycaster()); R.ray.origin.set(x, y + 9, z); R.ray.direction.set(0, -1, 0); R.far = 8; let best = null;
    const name = `ruralFar:${Math.floor((x + HALF) / CELL)},${Math.floor((z + HALF) / CELL)}`; for (const g of ctx.chunks.root.children) if (g.name === name) for (const h of R.intersectObjects(g.children, false)) if (!best || h.point.y > best) best = h.point.y; return best;
  }
  const perches = (sp, n, r) => { // poles and the first few metres of their wires; roofs along the ridge
    if (sp.pole) { const p = sp.pole, c = Math.cos(p.rot), s = Math.sin(p.rot), H = { conc: [[-0.72, 8.35], [0, 8.86], [0.72, 8.35]], wood: [[-0.6, 7.45], [0.6, 7.45], [0, 7.95]] }[p.type]; if (!H) return null; const nx = p.next, out = []; for (let i = 0; i < n; i++) { const [hx, hy] = H[i % 3], a = [p.x + hx * c + p.lean * hy * c, p.y + hy, p.z - hx * s - p.lean * hy * s]; if (nx && nx.type === p.type) { const c2 = Math.cos(nx.rot), s2 = Math.sin(nx.rot), b = [nx.x + hx * c2 + nx.lean * hy * c2, nx.y + hy, nx.z - hx * s2 - nx.lean * hy * s2], d = Math.hypot(a[0] - b[0], a[2] - b[2]), t = (0.35 + i * 0.42 + r() * 0.2) / d; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - d * d * 0.00056 * 4 * t * (1 - t) + 0.012, a[2] + (b[2] - a[2]) * t]); } else if (i < 3) out.push([a[0], a[1] + 0.05, a[2]]); } return out; }
    const l = sp.roof, c = Math.cos(l.rot), s = Math.sin(l.rot), out = []; for (let i = 0; i < n; i++) { const a = (r() - 0.5) * l.w * 0.7, x = l.x + a * c, z = l.z - a * s, y = roofAt(x, z); if (y !== null && y > terrain.height(x, z) + 1.6) out.push([x, y, z]); } return out.length ? out : null;
  };
  function wake(sp) {
    const r = makeRng(sp.seed);
    if (sp.quad) {
      const k = Q[sp.kind]; if (nQ >= maxQ) return; if (probeWall(phys, terrain, sp.x, sp.z, k.body[2] + 0.25) || probeWall(phys, terrain, sp.x + Math.sin(sp.rot) * k.body[0], sp.z + Math.cos(sp.rot) * k.body[0], 0.2)) { sp.dead = true; return; }
      const coat = [...r.pick(COATS[sp.kind]), r()], a = { sp, k, kind: sp.kind, id: BEAST[sp.kind], x: sp.x, z: sp.z, y: ground(sp.x, sp.z), rot: sp.rot, s: k.size * r.range(0.9, 1.08), coat, seed: r(), ph: r(), amp: 0, head: 0, lie: sp.mode === 'lie' ? 1 : 0, mode: sp.mode, st: 0, t: r() * 5, sx: 0, sz: 0, mx: 0, mz: 0, mt: 1, sg: 1, T: null, face: sp.rot, hold: 0, rs: sp.s || 0, gx: sp.x, gz: sp.z, py: 0, tether: !!sp.tether, v: 0 };
      for (let i = 0; i < 3; i++) coat[i] *= r.range(0.75, 1.1); herd.push(a); sp.live = a; nQ++;
    } else {
      if (nB + sp.n > maxB) return; let P = null; if (sp.pole || sp.roof) { P = perches(sp, sp.n, r); if (!P) { sp.dead = true; return; } }
      const g = { sp, kind: sp.kind, k: F[sp.kind], birds: [], up: 0, x: sp.x, z: sp.z, t: 0, spook: 0 }, n = P ? P.length : sp.n;
      for (let i = 0; i < n; i++) {
        let kind = sp.kind, s = g.k.size * r.range(0.9, 1.1); if (kind === 'hen') { if (i === 0 && n > 3) kind = 'rooster'; else if (i > 3) s *= 0.42; } const a = r() * TAU, d = sp.R * Math.sqrt(r()), x = P ? P[i][0] : sp.x + Math.sin(a) * d, z = P ? P[i][2] : sp.z + Math.cos(a) * d, c = [...r.pick(COATS[kind]), r()];
        g.birds.push({ kind, id: BIRD[kind], x, z, y: P ? P[i][1] : sp.pond ? 0 : ground(x, z), hx: x, hz: z, hy: P ? P[i][1] : null, vx: 0, vy: 0, vz: 0, rot: r() * TAU, s, coat: c, seed: r(), ph: r(), fl: r(), fold: 1, peck: 0, amp: 0, st: 0, t: r() * 4, a: r() * TAU, rr: r.range(5, 11), hh: r.range(6, 13), bank: 0, pitch: 0, walk: 0 });
      }
      flocks.push(g); sp.live = g; nB += n;
    }
  }
  function select() {
    const f = ctx.focus || ctx.player.pos, R = Math.max(RQ, RB); let budget = tick < 3 ? 99 : 1;
    for (let cx = Math.floor((f.x - R + HALF) / CELL); cx <= Math.floor((f.x + R + HALF) / CELL); cx++) for (let cz = Math.floor((f.z - R + HALF) / CELL); cz <= Math.floor((f.z + R + HALF) / CELL); cz++) {
      const k = key(cx, cz); let c = cells.get(k); if (!c) { if (budget-- <= 0) continue; cells.set(k, (c = plan(cx, cz))); }
      for (const sp of c) if (!sp.live && !sp.dead) { const d = Math.hypot(sp.x - f.x, sp.z - f.z); if (d < (sp.quad ? RQ : RB)) { if (sp.roof && budget <= -2) continue; if (sp.roof) budget -= 2; wake(sp); } }
    }
    for (let i = herd.length - 1; i >= 0; i--) { const a = herd[i]; if (Math.hypot(a.x - f.x, a.z - f.z) > RQ + 14) { a.sp.live = null; herd[i] = herd[herd.length - 1]; herd.pop(); nQ--; } }
    for (let i = flocks.length - 1; i >= 0; i--) { const g = flocks[i]; if (Math.hypot(g.x - f.x, g.z - f.z) > RB + 18) { g.sp.live = null; nB -= g.birds.length; flocks[i] = flocks[flocks.length - 1]; flocks.pop(); } }
    // Kites wheel high over settlements by day.
    kites.length = 0; const S = 420, h = ctx.atm.hour; if (h > 6 && h < 18) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const gx = Math.floor(f.x / S) + i, gz = Math.floor(f.z / S) + j, u = hash(gx, gz, 71); if (u < 0.55) kites.push({ x: (gx + hash(gx, gz, 72)) * S, z: (gz + hash(gx, gz, 73)) * S, r: 18 + hash(gx, gz, 74) * 26, h: 24 + hash(gx, gz, 75) * 26, w: 0.24 + u * 0.12, o: u * 20, d: hash(gx, gz, 76) < 0.5 ? 1 : -1 }); }
    if (cells.size > 90) for (const [k, c] of cells) if (!c.some((s) => s.live) && Math.hypot((Math.floor(k / 4096) + 0.5) * CELL - HALF - f.x, ((k % 4096) + 0.5) * CELL - HALF - f.z) > 500) cells.delete(k);
  }

  // ------------------------------------------------------------------ four legs
  function flee(a, T, la, ttc) {
    let sg = la > 0 ? 1 : -1; const need = T.side + a.k.body[2] + 0.45, blocked = (g) => probeWall(phys, terrain, a.x + T.px * g * 2.2, a.z + T.pz * g * 2.2, 0.4); if (Math.abs(la) < 0.8 && blocked(sg) && !blocked(-sg)) sg = -sg;
    // The whole animal has to be clear, not just its middle.
    const D = Math.max(0.6, need + a.k.body[0] * 0.75 - la * sg) + 0.4, time = Math.max(0.2, Math.min(ttc - 0.15, D / a.k.trot)); a.st = 1; a.t = 0; a.sg = sg; a.T = T; a.sx = a.x; a.sz = a.z; a.mx = T.px * sg * D; a.mz = T.pz * sg * D; a.mt = Math.max(time, 0.3); a.face = Math.atan2(T.px * sg + T.dx * 0.25, T.pz * sg + T.dz * 0.25); a.hold = 2.5 + rnd() * 3;
    events.emit('animal', { kind: a.kind, pos: { x: a.x, y: a.y, z: a.z } });
  }
  function watchBeast(a, T) {
    const rx = a.x - T.x, rz = a.z - T.z, al = rx * T.dx + rz * T.dz, B = a.k.body; if (al < -T.back - B[0] || al > T.look + 6) return; const la = rx * T.px + rz * T.pz, off = Math.abs(la), ttc = Math.max(0, al - T.front - B[0]) / T.v;
    if (off < T.side + B[2] + 0.35 + Math.abs(Math.sin(a.rot) * T.px + Math.cos(a.rot) * T.pz) * B[0] * 0.8 && ttc < a.k.lead && a.st !== 1) flee(a, T, la, ttc);
  }
  function clearBeast(a, T) {
    const rx = a.x - T.x, rz = a.z - T.z; if (rx * rx + rz * rz > T.near + 6 || Math.abs(a.y - T.y) > 2.2) return; const sF = Math.sin(a.rot), cF = Math.cos(a.rot), B = a.k.body, sg = a.st === 1 && a.T === T ? a.sg : rx * T.px + rz * T.pz > 0 ? 1 : -1, w = B[2] + 0.05; let push = 0;
    for (let i = 0; i < 4; i++) { const o = -B[1] + (B[0] + B[1]) * (i / 3), x = rx + sF * o, z = rz + cF * o, al = x * T.dx + z * T.dz; if (al > -T.back - w && al < T.front + w) push = Math.max(push, T.side + w + 0.12 - (x * T.px + z * T.pz) * sg); }
    if (push > 0) { a.x += T.px * sg * push; a.z += T.pz * sg * push; a.sx += T.px * sg * push; a.sz += T.pz * sg * push; if (a.st !== 1 && T.v > 3) flee(a, T, rx * T.px + rz * T.pz, 0.2); }
  }
  function stepBeast(a, dt, T0) {
    const px = a.x, pz = a.z, k = a.k; a.t += dt; let head = 0, lie = 0, want = 0;
    if (a.st === 1) { const e = Math.min(1, a.t / a.mt), g = 1 - (1 - e) ** 1.6; a.x = a.sx + a.mx * g; a.z = a.sz + a.mz * g; a.rot += wrapAngle(a.face - a.rot) * Math.min(1, dt * 7); if (a.t > a.mt + a.hold) { a.st = a.mode === 'amble' ? 0 : 2; a.t = 0; } }
    else if (a.st === 2) { const dx = a.sp.x - a.x, dz = a.sp.z - a.z, d = Math.hypot(dx, dz); if (d < 0.3 || a.t > 20) { a.st = 0; a.t = 0; } else { a.rot += wrapAngle(Math.atan2(dx, dz) - a.rot) * Math.min(1, dt * 2.5); a.x += Math.sin(a.rot) * k.walk * dt; a.z += Math.cos(a.rot) * k.walk * dt; } }
    else if (a.mode === 'amble') { a.rs += a.sp.dir * k.walk * 0.8 * dt * a.s; if (a.rs < 6 || a.rs > a.sp.road.length - 6) a.sp.dir *= -1; L.along(a.sp.road, a.rs + a.sp.dir * 1.6, a.sp.lat, tmp); a.rot += wrapAngle(Math.atan2(tmp.x - a.x, tmp.z - a.z) - a.rot) * Math.min(1, dt * 1.8); a.x += Math.sin(a.rot) * k.walk * 0.8 * dt; a.z += Math.cos(a.rot) * k.walk * 0.8 * dt; }
    else if (a.mode === 'wander') { const d = Math.hypot(a.gx - a.x, a.gz - a.z); if (d > 0.35 && a.t < 12) { a.rot += wrapAngle(Math.atan2(a.gx - a.x, a.gz - a.z) - a.rot) * Math.min(1, dt * 3); a.x += Math.sin(a.rot) * k.walk * dt; a.z += Math.cos(a.rot) * k.walk * dt; want = 0.15; } else if (a.t > 4 + a.seed * 9) { a.t = 0; const an = rnd() * TAU, x = a.sp.x + Math.sin(an) * 5, z = a.sp.z + Math.cos(an) * 5; if (!probeWall(phys, terrain, x, z, 0.4) && !probeWall(phys, terrain, (x + a.x) / 2, (z + a.z) / 2, 0.4) && !(L.occAt(x, z) & OCC.WATER)) { a.gx = x; a.gz = z; } } else want = Math.sin(a.t * 0.7) > 0 ? k.graze * 0.75 : 0; }
    else if (a.mode === 'lie') lie = 1; else { const c = (a.t * 0.07 + a.seed * 3) % 1; want = c < 0.72 ? k.graze : 0.05; }
    const near = Math.hypot(a.x - T0.x, a.z - T0.z); if (a.st === 0 && near < 9 && T0.v > 3) { want *= 0.1; } head = a.st === 1 ? -0.12 : want; const v = Math.hypot(a.x - px, a.z - pz) / Math.max(dt, 1e-4), sp = v / a.s; a.v += (Math.min(sp, 14) - a.v) * Math.min(1, dt * 12);
    const amp = clamp(a.v / k.walk, 0, 1) * k.amp * (a.v > k.walk * 1.6 ? 1.6 : 1); a.amp += (amp - a.amp) * Math.min(1, dt * 9); a.ph = (a.ph + Math.min((sp * dt) / (4 * k.leg * Math.sin(Math.max(0.12, a.amp))), dt * 4)) % 1; a.head += (head - a.head) * Math.min(1, dt * (a.st === 1 ? 8 : 1.6)); a.lie += (lie - a.lie) * Math.min(1, dt * (lie ? 1.2 : 9)); if (px !== a.x || pz !== a.z) { const gy = ground(a.x, a.z); a.y += (gy - a.y) * Math.min(1, dt * 16); a.py = clamp((ground(a.x + Math.sin(a.rot) * 0.4, a.z + Math.cos(a.rot) * 0.4) - gy) * -2.2, -0.35, 0.35) * 0.7 + a.py * 0.3; }
  }

  // ------------------------------------------------------------------ wings
  function scatter(g, x, z, T) {
    if (g.up <= 0) { events.emit('animal', { kind: g.kind, pos: { x: g.x, y: g.birds[0].y, z: g.z } }); if ((g.kind === 'hen' || g.kind === 'duck') && Math.hypot(g.x - ctx.player.pos.x, g.z - ctx.player.pos.z) < 40) ctx.fx?.feathers?.({ x: g.x, y: g.birds[0].y + 0.4, z: g.z }); } const air = g.kind === 'crow' || g.kind === 'egret'; g.up = air ? 7 + rnd() * 6 : 2.2 + rnd() * 2;
    for (const b of g.birds) if (b.st === 0) { const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz) || 1; let ux = dx / d, uz = dz / d; if (T) { const s = dx * T.px + dz * T.pz > 0 ? 1 : -1; ux = ux * 0.4 + T.px * s + T.dx * 0.25; uz = uz * 0.4 + T.pz * s + T.dz * 0.25; } const a = Math.atan2(ux, uz) + (rnd() - 0.5) * 0.9, v = g.k.cruise * (0.75 + rnd() * 0.5); b.st = 1; b.t = 0; b.wait = air ? rnd() * 0.22 : 0; b.vx = Math.sin(a) * v; b.vz = Math.cos(a) * v; b.vy = air ? 3.4 + rnd() * 2 : g.kind === 'duck' ? 0.6 : 2.6 + rnd() * 1.2; b.rot = a; }
  }
  function stepFlock(g, dt, T0) {
    const k = g.k, water = g.sp.pond, wy = water ? water.y ?? L.WATER_Y : 0, air = g.kind === 'crow' || g.kind === 'egret'; if (g.up > 0) g.up -= dt; if (g.spook > 0) g.spook -= dt;
    const dx = g.x - T0.x, dz = g.z - T0.z, d = Math.hypot(dx, dz), high = g.birds[0].hy !== null && !g.sp.roof ? 5 : 0; const reach = k.near + g.sp.R + T0.v * (air ? 0.75 : 0.5); if (T0.v > 1.5 && d < reach && g.spook <= 0 && (high === 0 || d < 16) && (d < k.near + g.sp.R || dx * T0.dx + dz * T0.dz > 0) && Math.abs(dx * T0.px + dz * T0.pz) < k.near + g.sp.R + 2) { scatter(g, T0.x, T0.z, T0); g.spook = 0.8; }
    for (const b of g.birds) {
      b.t += dt; const s = b.s;
      if (b.st === 0) { // feeding, or swimming about
        b.fold += (1 - b.fold) * Math.min(1, dt * 9); b.amp *= 1 - Math.min(1, dt * 6); b.pitch *= 1 - Math.min(1, dt * 8); b.bank = 0;
        if (b.hy !== null) { b.y = b.hy; if (b.t > 3) { b.t = -rnd() * 4; b.rot += (rnd() - 0.5) * 1.2; } b.peck = Math.max(0, Math.sin(b.t * 0.9 + b.seed * 9) - 0.8) * 2; continue; }
        if (b.walk > 0) { b.walk -= dt; const v = k.walk * (water ? 1 : 1 + b.seed) * (water ? 0.8 : 1); b.x += Math.sin(b.rot) * v * dt; b.z += Math.cos(b.rot) * v * dt; b.ph = (b.ph + dt * 2.6) % 1; b.peck *= 0.9; const ex = b.x - g.sp.x, ez = b.z - g.sp.z; if (ex * ex + ez * ez > (g.sp.R + 0.8) ** 2) b.rot += wrapAngle(Math.atan2(-ex, -ez) - b.rot) * Math.min(1, dt * 3); if (!water) b.y = ground(b.x, b.z); }
        else { if (b.t > 0.8 + b.seed * 3) { b.t = 0; if (rnd() < (water ? 0.85 : 0.4)) { b.walk = 0.6 + rnd() * (water ? 5 : 1.2); b.rot += (rnd() - 0.5) * 2.2; } } const p = (b.t * (1.4 + b.seed)) % 1; b.peck += ((water ? (b.seed > 0.8 ? 1.2 : 0) : p < 0.55 ? (g.kind === 'egret' ? 0.9 : 1.35) : 0) - b.peck) * Math.min(1, dt * 13); }
        if (water) b.y = wy - 0.05 * s + Math.sin(ctx.time.t * 1.6 + b.seed * 20) * 0.008;
      } else if (b.st === 1) {
        if (b.wait > 0) { b.wait -= dt; b.fold = Math.max(0, b.fold - dt * 6); continue; } b.fold += ((air ? 0 : 0.12) - b.fold) * Math.min(1, dt * 14); b.peck *= 1 - Math.min(1, dt * 10); b.amp += ((air ? 0.85 : 0.95) - b.amp) * Math.min(1, dt * 12); const ov = b.rot;
        if (!air) { // flutter: a hop or two, then a run
          const gy = water ? wy - 0.05 * s : ground(b.x, b.z); b.vy -= 7.5 * dt; b.y += b.vy * dt; if (b.y < gy) { b.y = gy; b.vy = b.t < 0.9 && !water ? 1.6 + b.seed : 0; } const dr = Math.exp(-dt * (b.t > 0.7 ? 1.6 : 0.3)); b.vx *= dr; b.vz *= dr; b.x += b.vx * dt; b.z += b.vz * dt; b.ph = (b.ph + dt * 5) % 1; b.fl = (b.fl + dt * 9) % 1; b.pitch = b.y > gy + 0.05 ? -0.35 : 0; if (b.t > 1) b.fold += (1 - b.fold) * Math.min(1, dt * 12); if (b.t > 2.2) { b.st = 0; b.t = 0; b.walk = 1.5; }
          if (water) { const ex = (b.x - water.x) / water.rx, ez = (b.z - water.z) / water.rz; if (ex * ex + ez * ez > 0.55) { b.vx -= ex * 9 * dt; b.vz -= ez * 9 * dt; } }
        } else {
          // Out and round in a loose cloud, then back down when it is quiet.
          const home = g.up <= 0 && (Math.hypot(g.sp.x - T0.x, g.sp.z - T0.z) > 26 || T0.v < 1), a = b.a + b.t * (k.cruise / (b.rr + 9)) * (b.seed < 0.5 ? 1 : -1); let tx = g.sp.x + Math.sin(a) * (b.rr + 9), tz = g.sp.z + Math.cos(a) * (b.rr + 9), ty = (b.hy ?? ground(g.sp.x, g.sp.z)) + b.hh; const land = home; const hy = b.hy ?? ground(b.hx, b.hz); if (land) { tx = b.hx; tz = b.hz; ty = hy; }
          let ex = tx - b.x, ey = ty - b.y, ez = tz - b.z; const dd = Math.hypot(ex, ey, ez) || 1, v = land ? Math.min(k.cruise, 1.2 + dd * 1.1) : k.cruise; if (land && Math.hypot(ex, ez) > 5) ey = Math.max(ey, -Math.hypot(ex, ez) * 0.4 + ey * 0.1); const w = Math.min(1, dt * (land ? 3.2 : b.t < 1 ? 0.7 : 1.7)); b.vx += ((ex / dd) * v - b.vx) * w; b.vy += ((ey / dd) * v - b.vy) * w; b.vz += ((ez / dd) * v - b.vz) * w; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const gy = terrain.height(b.x, b.z); if (b.y < gy) { b.y = gy; b.vy = Math.max(0, b.vy); }
          const hv = Math.hypot(b.vx, b.vz); if (hv > 0.4) b.rot = Math.atan2(b.vx, b.vz); b.pitch = clamp(-Math.atan2(b.vy, Math.max(hv, 1.5)), -0.7, 0.45); b.bank += (clamp(wrapAngle(b.rot - ov) / Math.max(dt, 1e-3) * -0.35, -0.8, 0.8) - b.bank) * Math.min(1, dt * 5); const beat = b.vy > 0.3 || land ? 1 : 0.65; b.amp += ((g.kind === 'egret' ? 0.55 : 0.8) * beat - b.amp) * Math.min(1, dt * 3); b.fl = (b.fl + dt * (g.kind === 'egret' ? 2.6 : 4.4) * (0.8 + 0.3 * beat)) % 1;
          if (land && dd < 0.28) { b.st = 0; b.t = 0; b.x = b.hx; b.y = hy; b.z = b.hz; b.bank = 0; }
        }
      }
    }
  }
  /** Birds on the ground inside the strip about to be driven over hop out of it. */
  function clearBird(b, r, T) { if (b.y > T.y + 1.95) return; const rx = b.x - T.x, rz = b.z - T.z, al = rx * T.dx + rz * T.dz; if (al < -T.back - r || al > T.front + r) return; const la = rx * T.px + rz * T.pz, need = T.side + r + 0.08; if (Math.abs(la) >= need) return; const s = la > 0 ? 1 : -1; b.x += T.px * (s * need - la); b.z += T.pz * (s * need - la); if (b.st === 0) { b.st = 1; b.t = 0; b.wait = 0; } b.vx = T.px * s * 4; b.vz = T.pz * s * 4; b.vy = Math.max(b.vy, 2.5); }

  const V = ctx.camera.position, api = {
    herd, flocks, kites, beasts, flock,
    scare(pos, radius = 14) { for (const g of flocks) if (Math.hypot(g.x - pos.x, g.z - pos.z) < radius + 14) scatter(g, pos.x, pos.z, null); for (const a of herd) { const dx = a.x - pos.x, dz = a.z - pos.z, d = Math.hypot(dx, dz) || 1; if (d < radius && a.st !== 1) { a.st = 1; a.t = 0; a.T = null; a.sg = 1; a.sx = a.x; a.sz = a.z; a.mx = (dx / d) * 3; a.mz = (dz / d) * 3; a.mt = 3 / a.k.trot; a.face = Math.atan2(dx, dz); a.hold = 2; } } },
    update(dt, threats, crowd) {
      const T = threats.list, T0 = T[0]; if ((sel -= dt) <= 0) { sel = 0.3; tick++; select(); }
      if (ctx.input.horn && T0.live !== undefined && dt > 0) for (const g of flocks) if (g.spook <= 0 && Math.hypot(g.x - T0.x, g.z - T0.z) < 22) { g.spook = 1.5; scatter(g, T0.x, T0.z, null); }
      beasts.begin(); flock.begin();
      for (const a of herd) {
        if (dt > 0) { for (let i = 0; i < T.length; i++) if (T[i].live) watchBeast(a, T[i]); stepBeast(a, dt, T0); for (let i = 0; i < T.length; i++) if (T[i].solid) clearBeast(a, T[i]); }
        if (crowd && !crowd.visible(a.x, a.y + 0.6, a.z, 1.6, true)) continue;
        beasts.add(a.x, a.y, a.z, a.s, a.rot, a.py * (1 - a.lie), 0, a.ph, a.amp, a.head * (1 - a.lie * 0.75), a.lie, a.id, a.tether && a.st === 0 ? 1 : 0, a.kind === 'dog' ? 0.5 : 1, a.seed, a.coat); crowd?.blob(a.x, a.y, a.z, a.k.blob * a.s * (1 + a.lie * 0.15), Math.sin(a.rot), Math.cos(a.rot));
      }
      for (const g of flocks) { if (dt > 0) { stepFlock(g, dt, T0); if (!g.sp.pond) for (const b of g.birds) if (Math.abs(b.x - T0.x) < 12 && Math.abs(b.z - T0.z) < 12) clearBird(b, g.k.r, T0); } for (const b of g.birds) if (!crowd || crowd.visible(b.x, b.y, b.z, 0.8)) flock.add(b.x, b.y, b.z, b.s, b.rot, b.pitch, b.bank, b.ph, b.fold, b.peck, b.fl, b.id, b.amp, b.walk > 0 || b.st ? 1 : 0, b.seed, b.coat); }
      for (const k of kites) { const t = ctx.time.t * k.w * k.d + k.o, x = k.x + Math.cos(t) * k.r, z = k.z + Math.sin(t) * k.r, fl = (ctx.time.t * 0.11 + k.o) % 1 < 0.14 ? 0.4 : 0.04; if (Math.hypot(x - V.x, z - V.z) < 420) flock.add(x, terrain.height(k.x, k.z) + k.h + Math.sin(ctx.time.t * 0.2 + k.o) * 3, z, F.kite.size, Math.atan2(-Math.sin(t) * k.d, Math.cos(t) * k.d), 0, -0.38 * k.d, 0, 0, 0, (ctx.time.t * 1.7) % 1, BIRD.kite, fl, 0, 0.5, COATS.kite[0].length > 3 ? COATS.kite[0] : (COATS.kite[0].push(0), COATS.kite[0])); }
      beasts.end(); flock.end();
    },
  };
  return api;
}
