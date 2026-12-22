// Physics written for this game: a rigid-body three-wheeler with suspension
// and tyre slip, static colliders, breakables, soft volumes (hay), and loose
// or knockable bodies (props and traffic).
//
// Vehicle space: +Z forward, +X LEFT, +Y up, origin on the ground at the centre.

import * as THREE from 'three';
import { clamp, clamp01, lerp, damp, smooth, SpatialHash } from '../core/util.js';

const G = 9.81;
const V = () => new THREE.Vector3();
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), tq = new THREE.Quaternion(), up = V(), fwd = V(), left = V();

// ------------------------------------------------------------------ 2D shape tests (x,z plane)
// A shape is a box { x, z, hx, hz, c, s } (c,s = cos,sin of rotation.y) or a circle { x, z, r }.
const hit = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };

/** Box A against circle. Normal points from the obstacle towards A. */
function boxCircle(A, x, z, r) {
  const dx = x - A.x, dz = z - A.z, lx = dx * A.c - dz * A.s, lz = dx * A.s + dz * A.c;
  const cx = clamp(lx, -A.hx, A.hx), cz = clamp(lz, -A.hz, A.hz);
  let nx = cx - lx, nz = cz - lz;
  const d2 = nx * nx + nz * nz;
  if (d2 > r * r) return false;
  let depth, px = cx, pz = cz;
  if (d2 > 1e-9) { const d = Math.sqrt(d2); nx /= d; nz /= d; depth = r - d; }
  else { // centre inside the box
    const ex = A.hx - Math.abs(lx), ez = A.hz - Math.abs(lz);
    if (ex < ez) { nx = -Math.sign(lx) || 1; nz = 0; depth = ex + r; px = Math.sign(lx) * A.hx; } else { nx = 0; nz = -Math.sign(lz) || 1; depth = ez + r; pz = Math.sign(lz) * A.hz; }
  }
  hit.nx = nx * A.c + nz * A.s; hit.nz = -nx * A.s + nz * A.c; hit.depth = depth;
  hit.px = A.x + px * A.c + pz * A.s; hit.pz = A.z - px * A.s + pz * A.c;
  return true;
}

/** Box against box by separating axes. Normal points from B towards A. */
function boxBox(A, B) {
  const dx = A.x - B.x, dz = A.z - B.z;
  let best = 1e9, nx = 0, nz = 0, ref = 0;
  // Local X axis of a box in world = (c, -s); local Z axis = (s, c).
  const axes = [A.c, -A.s, A.s, A.c, B.c, -B.s, B.s, B.c];
  for (let i = 0; i < 4; i++) {
    const ax = axes[i * 2], az = axes[i * 2 + 1];
    const ra = A.hx * Math.abs(A.c * ax - A.s * az) + A.hz * Math.abs(A.s * ax + A.c * az);
    const rb = B.hx * Math.abs(B.c * ax - B.s * az) + B.hz * Math.abs(B.s * ax + B.c * az);
    const d = dx * ax + dz * az, o = ra + rb - Math.abs(d);
    if (o <= 0) return false;
    if (o < best) { best = o; const sg = d < 0 ? -1 : 1; nx = ax * sg; nz = az * sg; ref = i; }
  }
  void ref;
  // Contact point: average of corners of each box that lie inside the other.
  let sx = 0, sz = 0, n = 0;
  const corners = (P, Q) => {
    for (let k = 0; k < 4; k++) {
      const lx = (k & 1 ? 1 : -1) * P.hx, lz = (k & 2 ? 1 : -1) * P.hz, wx = P.x + lx * P.c + lz * P.s, wz = P.z - lx * P.s + lz * P.c;
      const ex = wx - Q.x, ez = wz - Q.z;
      if (Math.abs(ex * Q.c - ez * Q.s) <= Q.hx + 0.02 && Math.abs(ex * Q.s + ez * Q.c) <= Q.hz + 0.02) { sx += wx; sz += wz; n++; }
    }
  };
  corners(A, B); corners(B, A);
  hit.nx = nx; hit.nz = nz; hit.depth = best;
  if (n) { hit.px = sx / n; hit.pz = sz / n; } else { hit.px = (A.x + B.x) / 2; hit.pz = (A.z + B.z) / 2; }
  return true;
}

// ------------------------------------------------------------------ rigid body
export class Body {
  /**
   * def: { x, y, z, rot | quat, hx, hy, hz (half extents), mass, com (height of the
   * centre above the underside, default hy), friction, bounce, kinematic, knock (impulse
   * that turns a kinematic body loose), onSync(body), onHit(info), onKnock(info), tag, data }
   * x,y,z is the centre of the UNDERSIDE of the box.
   */
  constructor(def) {
    this.hx = def.hx; this.hy = def.hy; this.hz = def.hz;
    this.mass = def.mass ?? 20; this.invMass = 1 / this.mass;
    this.com = def.com ?? def.hy;
    this.pos = V().set(def.x, def.y + this.com, def.z); // centre of mass
    this.quat = new THREE.Quaternion();
    if (def.quat) this.quat.copy(def.quat); else this.quat.setFromAxisAngle(t1.set(0, 1, 0), def.rot || 0);
    this.vel = V(); this.ang = V();
    const { hx, hy, hz } = this, k = this.mass / 3;
    this.invI = V().set(1 / (k * (hy * hy + hz * hz)), 1 / (k * (hx * hx + hz * hz)), 1 / (k * (hx * hx + hy * hy)));
    this.friction = def.friction ?? 0.6; this.bounce = def.bounce ?? 0.18; this.drag = def.drag ?? 0.05; this.angDrag = def.angDrag ?? 0.6;
    this.kinematic = !!def.kinematic; this.knock = def.knock ?? 0; this.noPlayer = !!def.noPlayer;
    this.onSync = def.onSync; this.onHit = def.onHit; this.onKnock = def.onKnock; this.tag = def.tag || 'prop'; this.data = def.data; this.mat = def.mat || 'wood';
    this.asleep = !this.kinematic; this.still = 0; this.radius = Math.hypot(hx, hz); this.shape = { x: 0, z: 0, hx, hz, c: 1, s: 0 }; this.grounded = false;
    this.updateShape();
  }
  updateShape() {
    fwd.set(0, 0, 1).applyQuaternion(this.quat);
    const l = Math.hypot(fwd.x, fwd.z) || 1, S = this.shape;
    S.x = this.pos.x; S.z = this.pos.z; S.s = fwd.x / l; S.c = fwd.z / l;
    this.y0 = this.pos.y - this.com; this.y1 = this.y0 + this.hy * 2;
  }
  /** World position of the underside centre and rotation, for placing a mesh whose origin is on the ground. */
  place(position, quaternion) {
    position.set(0, -this.com, 0).applyQuaternion(this.quat).add(this.pos);
    quaternion?.copy(this.quat);
  }
  invInertia(v, out) { // world inverse inertia times v
    tq.copy(this.quat).conjugate();
    out.copy(v).applyQuaternion(tq);
    out.x *= this.invI.x; out.y *= this.invI.y; out.z *= this.invI.z;
    return out.applyQuaternion(this.quat);
  }
  /** Impulse (N·s) at a world point. resting = ordinary ground support, which must not keep a body awake. */
  impulse(j, p, resting = false) {
    this.vel.addScaledVector(j, this.invMass);
    t3.subVectors(p, this.pos).cross(j);
    this.ang.add(this.invInertia(t3, t4));
    if (!resting) { this.asleep = false; this.still = 0; }
  }
  velocityAt(p, out) { return out.subVectors(p, this.pos).cross(t4.copy(this.ang).negate()).add(this.vel); }
  effMass(p, n) { // inverse effective mass along n at p
    t1.subVectors(p, this.pos).cross(n);
    this.invInertia(t1, t2);
    t1.subVectors(p, this.pos);
    return this.invMass + t2.cross(t1).dot(n);
  }
  integrate(dt) {
    this.pos.addScaledVector(this.vel, dt);
    const w = this.ang, a = w.length();
    if (a > 1e-6) { if (a > 40) w.multiplyScalar(40 / a); tq.setFromAxisAngle(t1.copy(w).divideScalar(a), Math.min(a, 40) * dt); this.quat.premultiply(tq).normalize(); }
  }
}

// ------------------------------------------------------------------ the world
export function createPhysics(ctx) {
  const { terrain, events, layout: L } = ctx;
  const statics = new SpatialHash(8), sleeping = new SpatialHash(8), awake = new Set(), all = new Set();
  let nextId = 1;
  const ids = new Map();
  const PT = V(), NN = V(), JJ = V(), VV = V(), TT = V();

  /** Push a body out of an obstacle and apply the collision impulse. Returns the normal impulse. */
  function resolve(b, nx, nz, depth, px, py, pz, bounce, fric, other) {
    NN.set(nx, 0, nz); PT.set(px, py, pz);
    const o = other && !other.kinematic ? other : null;
    const share = o ? o.mass / (o.mass + b.mass) : 1;
    b.pos.x += nx * depth * share; b.pos.z += nz * depth * share;
    if (o) { o.pos.x -= nx * depth * (1 - share); o.pos.z -= nz * depth * (1 - share); }
    b.velocityAt(PT, VV);
    if (other) VV.sub(other.velocityAt(PT, TT));
    const vn = VV.dot(NN);
    if (vn >= 0) return 0;
    let k = b.effMass(PT, NN);
    if (o) k += o.effMass(PT, NN);
    const jn = (-(1 + bounce) * vn) / k;
    JJ.copy(NN).multiplyScalar(jn);
    TT.copy(VV).addScaledVector(NN, -vn); TT.y *= 0.3;
    const vt = TT.length();
    if (vt > 0.05) { TT.divideScalar(vt); JJ.addScaledVector(TT, -Math.min(fric * jn, vt / (k * 1.4))); }
    b.impulse(JJ, PT);
    if (o) o.impulse(JJ.negate(), PT);
    return jn;
  }

  const emitImpact = (b, jn, kind, mat, other) => events.emit('impact', { body: b, player: b === phys.player?.body, impulse: jn, speed: jn * b.invMass, point: PT.clone(), normal: NN.clone(), kind, mat, other });

  /** Body corners against the ground. */
  function groundContacts(b, dt, corners) {
    let any = false;
    const hx = b.hx, hz = b.hz, lo = -b.com, hi = b.hy * 2 - b.com;
    for (let k = 0; k < 8; k++) {
      PT.set(k & 1 ? hx : -hx, k & 4 ? hi : lo, k & 2 ? hz : -hz);
      if (corners && k < 4) PT.y += 0.16; // the player's chassis floor sits above its wheels
      PT.applyQuaternion(b.quat).add(b.pos);
      const g = terrain.height(PT.x, PT.z), pen = g - PT.y;
      if (pen <= 0) continue;
      any = true;
      if (pen > 0.6) { b.pos.y += pen * 0.5; } else b.pos.y += pen * 0.28;
      terrain.normal(PT.x, PT.z, NN, 0.4);
      b.velocityAt(PT, VV);
      const vn = VV.dot(NN);
      if (vn >= 0) continue;
      const m = b.effMass(PT, NN), jn = (-(1 + (vn < -1.5 ? b.bounce : 0)) * vn) / m / 1.6;
      JJ.copy(NN).multiplyScalar(jn);
      TT.copy(VV).addScaledVector(NN, -vn);
      const vt = TT.length();
      if (vt > 0.02) { TT.divideScalar(vt); JJ.addScaledVector(TT, -Math.min(b.friction * jn, vt / m / 2)); }
      b.impulse(JJ, PT, jn * b.invMass < 0.5);
      if (jn * b.invMass > 1.6) emitImpact(b, jn, 'ground', terrain.surface(PT.x, PT.z).type, null);
      else if (corners && vt > 3) events.emit('scrape', { body: b, player: true, point: PT.clone(), speed: vt });
    }
    void dt;
    return any;
  }

  /** Body against static colliders. */
  function staticContacts(b, dt) {
    const S = b.shape, r = b.radius + 0.4;
    statics.query(S.x - r, S.z - r, S.x + r, S.z + r, (c) => {
      if (c.dead || b.y0 + 0.12 > c.y1 || b.y1 < c.y0) return;
      const ok = c.r !== undefined ? boxCircle(S, c.x, c.z, c.r) : boxBox(S, c);
      if (!ok) return;
      if (c.soft) { // hay and heaps: slow down inside, never a hard stop
        const sp = Math.hypot(b.vel.x, b.vel.z), k = Math.min(1, hit.depth / 0.8);
        const f = Math.exp(-dt * k * (c.soft === true ? 5 : c.soft));
        b.vel.x *= f; b.vel.z *= f; b.vel.y += dt * k * Math.min(sp, 30) * 0.5; b.ang.multiplyScalar(Math.exp(-dt * k * 2));
        if (c.onHit || b === phys.player?.body) { PT.set(hit.px, b.pos.y, hit.pz); NN.set(hit.nx, 0, hit.nz); const info = { body: b, player: b === phys.player?.body, speed: sp, point: PT.clone(), normal: NN.clone(), kind: 'soft', mat: c.mat, collider: c }; c.onHit?.(info); if (info.player) events.emit('soft', info); }
        return;
      }
      const py = clamp(b.pos.y - 0.05, c.y0, c.y1);
      if (c.breakable) {
        const vn = b.vel.x * hit.nx + b.vel.z * hit.nz;
        if (-vn * b.mass > c.breakable) {
          PT.set(hit.px, py, hit.pz); NN.set(hit.nx, 0, hit.nz);
          JJ.copy(NN).multiplyScalar(Math.min(c.breakable, -vn * b.mass * 0.6)); b.impulse(JJ, PT);
          c.dead = true; phys.removeStatic(c.id);
          const info = { body: b, player: b === phys.player?.body, impulse: c.breakable, speed: -vn, vel: b.vel.clone(), point: PT.clone(), normal: NN.clone(), kind: 'break', mat: c.mat, collider: c };
          c.onBreak?.(info); events.emit('break', info);
          if (info.player) events.emit('impact', { ...info, kind: 'break' });
          return;
        }
      }
      const jn = resolve(b, hit.nx, hit.nz, Math.min(hit.depth, 0.5), hit.px, py, hit.pz, c.bounce ?? b.bounce, c.friction ?? 0.45);
      b.updateShape();
      if (jn * b.invMass > 0.7) { emitImpact(b, jn, 'static', c.mat || 'concrete', c); c.onHit?.({ body: b, player: b === phys.player?.body, impulse: jn, speed: jn * b.invMass, point: PT.clone(), normal: NN.clone(), collider: c }); }
      else if (b === phys.player?.body && b.vel.lengthSq() > 9) { PT.set(hit.px, py, hit.pz); events.emit('scrape', { body: b, player: true, point: PT.clone(), speed: b.vel.length(), mat: c.mat }); }
    });
  }

  function pair(a, b) { // a = the more important body
    const r = a.radius + b.radius;
    if ((a.pos.x - b.pos.x) ** 2 + (a.pos.z - b.pos.z) ** 2 > r * r || a.y0 > b.y1 || a.y1 < b.y0) return;
    if (!boxBox(a.shape, b.shape)) return;
    const py = clamp(Math.min(a.pos.y, (Math.max(a.y0, b.y0) + Math.min(a.y1, b.y1)) / 2), a.y0, a.y1);
    const { nx, nz, depth, px, pz } = hit;
    if (b.kinematic && b.knock) {
      const vn = (a.vel.x - b.vel.x) * nx + (a.vel.z - b.vel.z) * nz;
      const j = -vn / (a.invMass + b.invMass);
      if (j > b.knock) { b.kinematic = false; b.asleep = false; awake.add(b); PT.set(px, py, pz); b.onKnock?.({ by: a, impulse: j, point: PT.clone(), player: a === phys.player?.body }); }
    }
    if (b.asleep) phys.wake(b);
    const jn = resolve(a, nx, nz, Math.min(depth, 0.35), px, py, pz, 0.2, 0.35, b);
    a.updateShape(); b.updateShape();
    if (jn > 0) {
      const info = { body: a, other: b, impulse: jn, speed: jn * a.invMass, point: PT.clone(), normal: NN.set(nx, 0, nz).clone(), player: a === phys.player?.body, kind: 'body', mat: b.mat };
      // A little lift makes light things fly instead of ploughing.
      if (!b.kinematic && b.mass < 90) { b.vel.y += Math.min(6, jn * b.invMass * 0.22); b.ang.x += (Math.random() - 0.5) * jn * b.invMass * 0.5; b.ang.z += (Math.random() - 0.5) * jn * b.invMass * 0.5; }
      b.onHit?.(info);
      if (jn * a.invMass > 0.25) events.emit('impact', info);
    }
  }

  const phys = {
    player: null, bodies: all, awake,
    /**
     * Fixed obstacle. Box: { x, z, hx, hz, rot, y0, y1 }. Post: { x, z, r, y0, y1 }.
     * y0,y1 = world heights (default: ground to ground+3). mat: 'brick'|'concrete'|'tin'|'wood'|'tree'|'metal'|'hay'|'cloth'|…
     * soft: true (or a strength ~5) for hay you plough through.
     * breakable: impulse in N·s that smashes it (bamboo post 250, tin wall 1500, small tree 4000);
     * then onBreak(info) runs and the collider is gone. Returns an id.
     */
    addStatic(def) {
      const c = { ...def, id: nextId++ };
      if (c.y0 === undefined) { const g = terrain.height(c.x, c.z); c.y0 = g - 1; c.y1 = c.y1 ?? g + 3; }
      let e;
      if (c.r === undefined) { c.c = Math.cos(c.rot || 0); c.s = Math.sin(c.rot || 0); e = Math.hypot(c.hx, c.hz); } else e = c.r;
      statics.insert(c, c.x - e, c.z - e, c.x + e, c.z + e);
      ids.set(c.id, c);
      return c.id;
    },
    removeStatic(id) { const c = ids.get(id); if (c) { statics.remove(c); ids.delete(id); } },
    getStatic: (id) => ids.get(id),
    queryStatic: (x, z, r, fn) => statics.query(x - r, z - r, x + r, z + r, fn),
    /** True if a segment on the ground plane is blocked by something taller than y. */
    blocked(x0, z0, x1, z1, y) {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.6));
      let res = false;
      for (let i = 0; i <= n && !res; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); statics.query(x, z, x, z, (c) => { if (res || c.soft || c.y1 < y || c.y0 > y || c.r < 0.25) return; if (c.r !== undefined) res ||= Math.hypot(x - c.x, z - c.z) < c.r + 0.1; else { const dx = x - c.x, dz = z - c.z; res ||= Math.abs(dx * c.c - dz * c.s) < c.hx + 0.1 && Math.abs(dx * c.s + dz * c.c) < c.hz + 0.1; } }); }
      return res;
    },
    /** Loose or traffic body, see Body. Loose bodies sleep until something hits them. */
    addBody(def) { const b = new Body(def); all.add(b); if (b.kinematic) awake.add(b); else phys._sleep(b); return b; },
    removeBody(b) { all.delete(b); awake.delete(b); sleeping.remove(b); b.removed = true; },
    _sleep(b) { b.asleep = true; b.vel.set(0, 0, 0); b.ang.set(0, 0, 0); awake.delete(b); if (!b._keys) sleeping.insert(b, b.pos.x - b.radius, b.pos.z - b.radius, b.pos.x + b.radius, b.pos.z + b.radius); },
    wake(b) { if (!b.asleep && awake.has(b)) return; b.asleep = false; b.still = 0; sleeping.remove(b); awake.add(b); },
    /** Radial shove for loose bodies near a point. */
    blast(p, radius, strength) { const list = []; sleeping.query(p.x - radius, p.z - radius, p.x + radius, p.z + radius, (b) => list.push(b)); for (const b of awake) if (!b.kinematic && b !== phys.player?.body) list.push(b); for (const b of list) { const d = b.pos.distanceTo(p); if (d < radius) { phys.wake(b); const k = strength * (1 - d / radius); b.vel.add(t1.subVectors(b.pos, p).normalize().multiplyScalar(k)); b.vel.y += k * 0.6; } } },
    step(dt) {
      const pb = phys.player?.body;
      if (pb) {
        phys.player._step(dt);
        pb.updateShape();
        staticContacts(pb, dt);
        phys.player.touching = groundContacts(pb, dt, true);
        const r = pb.radius + 3, list = [];
        sleeping.query(pb.pos.x - r, pb.pos.z - r, pb.pos.x + r, pb.pos.z + r, (b) => list.push(b));
        for (const b of list) pair(pb, b);
        for (const b of awake) if (b !== pb && !b.noPlayer) pair(pb, b);
        pb.updateShape();
      }
      for (const b of awake) {
        if (b === pb) continue;
        if (b.kinematic) { b.updateShape(); continue; }
        b.vel.y -= G * dt;
        b.vel.multiplyScalar(Math.exp(-b.drag * dt)); b.ang.multiplyScalar(Math.exp(-b.angDrag * dt));
        b.integrate(dt); b.updateShape();
        b.grounded = groundContacts(b, dt);
        if (b.vel.lengthSq() > 1) staticContacts(b, dt);
        const wl = terrain.waterLevel(b.pos.x, b.pos.z);
        if (b.pos.y < wl) { b.vel.multiplyScalar(Math.exp(-2.2 * dt)); b.vel.y += (G + 2 * (wl - b.pos.y)) * dt; }
        if (b.vel.lengthSq() + b.ang.lengthSq() * 0.2 < 0.09 && b.grounded) { b.still += dt; if (b.still > 0.5) phys._sleep(b); } else b.still = 0;
      }
      // Loose bodies against each other and traffic.
      const A = [...awake];
      for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const a = A[i], b = A[j]; if (a === pb || b === pb || (a.kinematic && b.kinematic)) continue; if (a.kinematic) pair(b, a); else pair(a, b); }
    },
    update(dt) {
      const n = clamp(Math.ceil(dt / (1 / 120)), 1, 8), h = Math.min(dt, 0.07) / n;
      for (let i = 0; i < n; i++) phys.step(h);
      for (const b of awake) b.onSync?.(b);
      phys.player?._after(dt);
    },
  };
  // The backs and sides of the stunt ramps are solid: without this, driving into
  // the tall end would climb it as if it were a step.
  for (const r of L.ramps) {
    const n = Math.ceil(r.l / 1.4), sn = Math.sin(r.rot), cs = Math.cos(r.rot), step = r.l / n;
    for (let i = 0; i < n; i++) {
      const lz = -r.l / 2 + step * (i + 0.5), x = r.x + sn * lz, z = r.z + cs * lz, top = terrain.height(x - sn * step * 0.45, z - cs * step * 0.45) - 0.55;
      if ((r.h * i) / n > 0.7) phys.addStatic({ x, z, hx: r.w / 2 - 0.05, hz: step / 2, rot: r.rot, y0: top - r.h - 2, y1: top, mat: 'wood' });
    }
  }
  void damp;
  return phys;
}

// ------------------------------------------------------------------ the rickshaw
export const SPEC = {
  // Shared by the model, the cameras and the physics. Vehicle space, metres.
  length: 2.75, width: 1.14, height: 1.82, com: 0.46, mass: 430,
  wheelR: 0.27, wheels: [[0, 0.27, 1.02], [0.5, 0.27, -0.8], [-0.5, 0.27, -0.8]], // front, rear left, rear right
  driverEye: [0, 1.34, 0.02], seatEye: [0.56, 1.3, -0.2],
};

export function createPlayer(ctx) {
  const { phys, terrain, layout: L, events, input } = ctx;
  const start = L.along(L.spawn.road, L.spawn.s, L.spawn.lat);
  const body = new Body({ x: start.x, y: start.y, z: start.z, rot: start.rot, hx: SPEC.width / 2, hy: SPEC.height / 2, hz: SPEC.length / 2 - 0.05, mass: SPEC.mass, com: SPEC.com, bounce: 0.22, friction: 0.45, angDrag: 0.25 });
  // Inertia of the real shape rather than a solid block: quick to turn, calm in pitch and roll.
  body.invI.set(1 / 330, 1 / 260, 1 / 190);
  body.asleep = false; body.tag = 'player'; body.mat = 'metal';
  phys.bodies.add(body); phys.awake.add(body);

  const wheels = SPEC.wheels.map((p, i) => ({ i, local: V().set(...p), front: i === 0, contact: false, comp: 0.07, vy: 0, steer: 0, spin: 0, omega: 0, slip: 0, slipLong: 0, slipLat: 0, load: 0, surface: terrain.SURF.asphalt, point: V(), normal: V().set(0, 1, 0), y: 0 }));
  const REST = 0.17, KS = 23000, CB = 1500, CR = 2500, STOP = 0.17;
  const P = V(), N = V(), F = V(), S = V(), VC = V(), J = V();

  const p = {
    body, wheels, spec: SPEC, object: new THREE.Group(),
    pos: V(), quat: new THREE.Quaternion(), vel: body.vel, forward: V().set(0, 0, 1), left: V().set(1, 0, 0), up: V().set(0, 1, 0),
    speed: 0, kmh: 0, throttle: 0, brake: 0, steer: 0, hand: false, boosting: false, boost: 0.6, reverse: false,
    grounded: true, air: 0, airMax: 0, driftAngle: 0, drifting: false, flipped: 0, inWater: false, submerged: 0, touching: false, surface: terrain.SURF.asphalt, road: null,
    /** 0 = perfect, 1 = destroyed. Zones drive the visuals; motor, steering and wheels change how it drives. */
    damage: { total: 0, front: 0, rear: 0, left: 0, right: 0, roof: 0, motor: 0, steering: 0, pull: 0, wheels: [0, 0, 0] },
    wrecked: false,
    /** Upgrades set by the garage, each 1 = stock. */
    tune: { power: 1, grip: 1, armour: 1, boost: 1, top: 1, brake: 1 },
    locked: false, // true = ignore the controls (menus, cutscenes)
    get heading() { return Math.atan2(p.forward.x, p.forward.z); },

    /** Put the rickshaw on a road, upright and stopped. */
    placeOnRoad(road, s, lat = 0, flip = false) {
      const a = L.along(road, s, lat);
      p.teleport(a.x, a.z, a.rot + (flip ? Math.PI : 0));
    },
    teleport(x, z, rot, y = terrain.height(x, z)) {
      if (!Number.isFinite(x + z + rot + y)) { console.error('teleport: bad position'); return; }
      body.pos.set(x, y + SPEC.com + 0.04, z); body.quat.setFromAxisAngle(t1.set(0, 1, 0), rot); body.vel.set(0, 0, 0); body.ang.set(0, 0, 0);
      p.flipped = 0; p.submerged = 0; p.air = 0; body.updateShape(); p._after(0); events.emit('teleport', { x, z });
    },
    /** Back onto the nearest road, facing the way it was going. */
    recover() {
      const r = L.nearestRoad(p.pos.x, p.pos.z);
      if (!r) return;
      const a = L.along(r.road, clamp(r.s, 4, r.road.length - 4)), same = a.tx * p.forward.x + a.tz * p.forward.z >= 0;
      p.placeOnRoad(r.road, r.s, same ? -r.road.hw * 0.45 : r.road.hw * 0.45, !same);
      events.emit('recover', {});
    },
    repair(amount = 1) {
      const d = p.damage, k = 1 - amount;
      for (const z in d) if (z === 'wheels') d.wheels = d.wheels.map((w) => w * k); else d[z] *= k;
      if (d.total < 0.02) { p.wrecked = false; }
      events.emit('repair', { amount });
    },

    _step(dt) {
      const d = p.damage, tn = p.tune, c = p.locked ? { throttle: 0, brake: 0, steer: 0, hand: false, boost: false } : input;
      up.set(0, 1, 0).applyQuaternion(body.quat); fwd.set(0, 0, 1).applyQuaternion(body.quat); left.set(1, 0, 0).applyQuaternion(body.quat);
      const vF = body.vel.dot(fwd), sp = body.vel.length(), v = Math.abs(vF);

      // --- controls
      let thr = p.wrecked ? 0 : c.throttle, brk = c.brake;
      if (brk > 0.05 && vF < 1.2 && thr < 0.05) p.reverse = true;
      if (thr > 0.05 || vF > 1.6) p.reverse = false;
      if (p.reverse) { thr = p.wrecked ? 0 : -brk * 0.55; brk = 0; if (vF < -9) thr = 0; }
      else if (thr > 0.05 && vF < -0.8) { brk = Math.max(brk, thr); }
      p.throttle = damp(p.throttle, thr, 9, dt); p.brake = damp(p.brake, brk, 14, dt); p.hand = c.hand;
      p.boosting = !!c.boost && p.boost > 0.01 && thr > 0 && !p.wrecked;
      if (p.boosting) p.boost = Math.max(0, p.boost - dt * 0.17 / tn.boost);
      p.boost = clamp01(p.boost + dt * 0.012);

      // Steering narrows with speed so full lock is always near the grip limit, plus a counter-steer nudge in slides.
      const wb = 1.82, aLat = 15 * tn.grip, dMax = Math.min(0.62, Math.atan((wb * aLat) / Math.max(v * v, 1)) + 0.085);
      const vL = body.vel.dot(left), beta = v > 4 ? Math.atan2(vL, v) : 0;
      p.driftAngle = beta;
      const want = clamp(c.steer * dMax + (vF > 0 ? beta * 0.5 : 0) + d.pull * d.steering * 0.05, -0.75, 0.75);
      p.steer = damp(p.steer, want, 16 - 9 * d.steering, dt);

      // --- forces that act on the whole body
      body.vel.y -= G * dt;
      const drag = 0.29 / (tn.top * tn.top);
      body.vel.addScaledVector(body.vel, (-drag * sp * dt) / SPEC.mass);
      let ground = 0;
      const power = 168000 * tn.power * (1 - 0.55 * d.motor) * (p.boosting ? 1.85 : 1);
      const maxF = 6100 * Math.sqrt(tn.power) * (p.boosting ? 1.4 : 1);

      // --- wheels
      let gripSum = 0;
      for (const w of wheels) {
        const flat = d.wheels[w.i];
        P.copy(w.local); P.y += REST - SPEC.com; P.applyQuaternion(body.quat).add(body.pos); // top mount
        const gx = P.x - up.x * REST, gz = P.z - up.z * REST;
        const gh = terrain.height(gx, gz), R = SPEC.wheelR * (1 - flat * 0.12);
        // Length left between mount and hub when the tyre rests on the ground.
        const len = up.y > 0.25 ? (P.y - gh - R) / up.y : 9;
        const comp = REST + 0.07 - len; // 0.07 is about the static sag
        w.surface = terrain.surface(gx, gz);
        if (comp <= 0) {
          w.contact = false; w.comp = damp(w.comp, 0, 10, dt); w.load = 0; w.slip = damp(w.slip, 0, 8, dt);
          w.omega = damp(w.omega, w.front ? vF / R : (p.throttle * 120 + vF / R * 0.4), 3, dt); w.spin += w.omega * dt;
          continue;
        }
        const rate = clamp((comp - w.comp) / dt, -6, 6);
        w.comp = Math.min(comp, STOP + 0.08); w.contact = true; ground++;
        terrain.normal(gx, gz, N, 0.45); w.normal.copy(N);
        w.point.set(gx, gh, gz);
        let load = KS * comp + (rate > 0 ? CB : CR) * rate;
        if (comp > STOP) load += (comp - STOP) * 160000 + Math.max(0, rate) * 2600;
        load = clamp(load, 0, 30000);
        w.load = load;
        body.impulse(J.copy(N).multiplyScalar(load * dt), w.point);

        // Tyre axes on the ground.
        const st = w.front ? p.steer : 0;
        F.copy(fwd).multiplyScalar(Math.cos(st)).addScaledVector(left, Math.sin(st)); F.addScaledVector(N, -F.dot(N)).normalize();
        S.crossVectors(N, F); // points left
        body.velocityAt(w.point, VC);
        const vf = VC.dot(F), vs = VC.dot(S);
        const sf = w.surface, wobble = flat > 0.5 ? 1 - flat * 0.35 : 1;
        // Loading a tyre beyond its share helps less and less.
        const aero = 1 + Math.min(1, (sp / 75) ** 2) * 0.35;
        const mu = 1.32 * tn.grip * sf.grip * wobble * aero * (w.front ? 1 : 1.09), cap = mu * Math.min(load, 5200);
        const alpha = Math.atan2(vs, Math.abs(vf) + 0.7);
        const handLock = p.hand && !w.front;
        const B = sf.grip > 0.9 ? 10 : 7;
        let fy = -cap * Math.sin(1.45 * Math.atan(B * alpha)) * (handLock ? 0.45 : 1);
        // Never push the wheel past zero sideways speed in one step.
        const eff = 1 / body.effMass(w.point, S), stop = (Math.abs(vs) * eff) / dt * 0.55;
        fy = clamp(fy, -stop, stop);
        let fx = 0;
        if (!w.front) fx += Math.sign(p.throttle) * Math.min(maxF * Math.abs(p.throttle), power * Math.abs(p.throttle) / Math.max(v, 4)) / 2;
        const effF = 1 / body.effMass(w.point, F), stopF = (Math.abs(vf) * effF) / dt * 0.5;
        const bf = (p.brake * (w.front ? 0.62 : 0.5) * tn.brake * 9200 / 1.6) + (handLock ? cap * 0.75 : 0) + sf.roll * load * (1 + flat * 4) + (Math.abs(p.throttle) < 0.02 ? 60 : 0);
        fx -= Math.sign(vf) * Math.min(bf, stopF);
        // Friction circle: too much of one leaves less of the other.
        const tot = Math.hypot(fx, fy), over = tot / Math.max(cap, 1);
        if (over > 1) { const kx = handLock ? 0.9 : 1; fx *= (1 / over) * kx; fy *= 1 / over; }
        w.slipLat = vs; w.slipLong = !w.front && Math.abs(p.throttle) > 0.4 && over > 1 ? (over - 1) : handLock ? 1 : 0;
        w.slip = damp(w.slip, clamp01((Math.abs(vs) - 1.2) / 6 + clamp01(w.slipLong) * 0.8 + (p.brake > 0.7 && v > 6 && over > 1 ? 0.6 : 0)), 14, dt);
        w.omega = handLock && v > 1 ? damp(w.omega, 0, 20, dt) : vf / R + (w.slipLong > 0 && !handLock ? Math.min(60, w.slipLong * 45) * Math.sign(p.throttle) : 0);
        w.spin += w.omega * dt;
        // Side force acts part-way up to the centre of mass: it leans, lifts a wheel when pushed, but does not trip over itself.
        J.copy(F).multiplyScalar(fx * dt); P.copy(w.point).addScaledVector(up, SPEC.com * 0.45); body.impulse(J, P);
        J.copy(S).multiplyScalar(fy * dt); P.copy(w.point).addScaledVector(up, SPEC.com * (0.80 - 0.1 * clamp01(sp / 60))); body.impulse(J, P);
        gripSum += sf.grip;
        // Rough ground shakes the wheels.
        if (sf.rough > 0.2 && v > 2) { const k = sf.rough * Math.min(v, 34) * 0.52; J.copy(N).multiplyScalar((Math.random() - 0.5) * k * 520 * Math.sqrt(dt) * 0.105); body.impulse(J, w.point); }
        if (flat > 0.4 && v > 3) { J.copy(N).multiplyScalar(Math.sin(w.spin) * flat * 34 * Math.min(1, v / 20)); body.impulse(J, w.point); }
      }
      void gripSum;

      // --- stability
      if (ground >= 2) {
        // Yaw damping and roll/pitch damping relative to the ground.
        const wy = body.ang.dot(up); body.ang.addScaledVector(up, -wy * (1 - Math.exp(-(p.hand ? 0.5 : 1.7) * dt)));
        const wr = body.ang.dot(fwd); body.ang.addScaledVector(fwd, -wr * (1 - Math.exp(-3.4 * dt)));
        const wp = body.ang.dot(left); body.ang.addScaledVector(left, -wp * (1 - Math.exp(-2.2 * dt)));
        t1.crossVectors(up, wheels[1].normal); body.ang.addScaledVector(t1, 5.2 * dt);
        body.vel.addScaledVector(up, -Math.min(9, sp * sp * 0.0016) * dt);
      } else if (ground === 0) {
        // In the air: gentle self-levelling plus player trim.
        t1.crossVectors(up, t2.set(0, 1, 0)); body.ang.addScaledVector(t1, 2.4 * dt);
        body.ang.addScaledVector(left, (c.throttle - c.brake) * -0.9 * dt); body.ang.addScaledVector(up, c.steer * 1.6 * dt); body.ang.multiplyScalar(Math.exp(-0.7 * dt));
      }

      // --- water
      const wl = terrain.waterLevel(body.pos.x, body.pos.z), depth = wl - (body.pos.y - SPEC.com);
      if (depth > 0.1) {
        if (!p.inWater) { p.inWater = true; events.emit('splash', { point: body.pos.clone(), speed: sp }); }
        const k = clamp01(depth / 1.2); body.vel.multiplyScalar(Math.exp(-k * 2.6 * dt)); body.ang.multiplyScalar(Math.exp(-k * 2 * dt)); body.vel.y += G * k * 0.72 * dt;
        p.submerged = depth > 0.9 ? p.submerged + dt : 0;
      } else { p.inWater = false; p.submerged = 0; }

      // Map edge: a firm but soft wall.
      const E = 2030; if (Math.abs(body.pos.x) > E) body.vel.x -= Math.sign(body.pos.x) * (Math.abs(body.pos.x) - E) * 8 * dt; if (Math.abs(body.pos.z) > E) body.vel.z -= Math.sign(body.pos.z) * (Math.abs(body.pos.z) - E) * 8 * dt;

      if (!Number.isFinite(body.pos.x + body.vel.x + body.ang.x + body.quat.x)) { console.error('physics: bad state, recovering'); body.vel.set(0, 0, 0); body.ang.set(0, 0, 0); p.placeOnRoad(L.spawn.road, L.spawn.s, L.spawn.lat); }
      body.integrate(dt);

      // --- air time and landing
      if (ground === 0 && !p.touching) { p.air += dt; p.airMax = Math.max(p.airMax, p.air); }
      else if (p.air > 0) { if (p.air > 0.35) events.emit('land', { air: p.air, vy: body.vel.y, wheels: ground }); p.air = 0; }
      p.grounded = ground > 0;
    },

    _after(dt) {
      body.place(p.pos, p.quat);
      p.object.position.copy(p.pos); p.object.quaternion.copy(p.quat);
      p.forward.set(0, 0, 1).applyQuaternion(p.quat); p.left.set(1, 0, 0).applyQuaternion(p.quat); p.up.set(0, 1, 0).applyQuaternion(p.quat);
      p.speed = body.vel.dot(p.forward); p.kmh = body.vel.length() * 3.6;
      p.drifting = p.grounded && Math.abs(p.driftAngle) > 0.19 && Math.abs(p.speed) > 7;
      p.flipped = p.up.y < 0.35 && body.vel.length() < 3 ? p.flipped + dt : 0;
      for (const w of wheels) w.y = w.comp - 0.07; // how far the hub sits above its resting place
      const r = L.roadAt(p.pos.x, p.pos.z);
      p.road = r && r.edge < 1 ? r : null; p.surface = wheels[1].surface;
    },
  };

  // --- damage from impacts
  const local = V();
  events.on('impact', (e) => {
    if (!e.player || ctx.godMode) return;
    const v = e.speed; // speed change in m/s
    const free = e.kind === 'ground' ? 5.5 : 1.6;
    if (v < free) return;
    const soft = e.kind === 'break' ? 0.35 : e.kind === 'body' ? 0.85 : 1;
    const amt = (Math.pow(v - free, 1.25) * 0.0062 * soft) / p.tune.armour, d = p.damage;
    local.copy(e.point).sub(p.pos).applyQuaternion(tq.copy(p.quat).conjugate());
    const zone = local.y > 1.35 ? 'roof' : Math.abs(local.x) / 0.57 > Math.abs(local.z) / 1.37 ? (local.x > 0 ? 'left' : 'right') : local.z > 0 ? 'front' : 'rear';
    d[zone] = clamp01(d[zone] + amt * 1.9); d.total = clamp01(d.total + amt);
    if (zone === 'front') { d.steering = clamp01(d.steering + amt * 0.9); d.wheels[0] = clamp01(d.wheels[0] + amt * 0.8); if (!d.pull) d.pull = Math.random() < 0.5 ? -1 : 1; }
    if (zone === 'rear') d.motor = clamp01(d.motor + amt * 1.1);
    if (zone === 'left') d.wheels[1] = clamp01(d.wheels[1] + amt * 0.8);
    if (zone === 'right') d.wheels[2] = clamp01(d.wheels[2] + amt * 0.8);
    if (e.kind === 'ground' && local.y < 0.4) { d.motor = clamp01(d.motor + amt * 0.4); }
    events.emit('damage', { zone, amount: amt, local: local.clone(), impulse: e.impulse, speed: v, normal: e.normal, point: e.point, kind: e.kind });
    if (d.total >= 1 && !p.wrecked) { p.wrecked = true; events.emit('wrecked', {}); }
  });
  void smooth;
  phys.player = p;
  p._after(0);
  return p;
}
