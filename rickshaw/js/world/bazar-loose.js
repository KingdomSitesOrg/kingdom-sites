// Loose things: one pool of knockable props for the whole bazar, and the
// single oranges and chillies: thousands lie on the heaps near the player, and
// a few hundred can be in the air at once.

import * as THREE from 'three';
import { Kit, rgb } from './bazar-kit.js';
import { PRODUCE, produceShapes } from './bazar-goods.js';
import { vanCart } from './bazar-parts.js';
import { makeRng } from '../core/util.js';

// id: [half x, half y, half z, kg, crash sound, drag]. Sizes are the solid box, a little inside the model.
const PROPS = {
  crate: [0.25, 0.15, 0.17, 7, 'wood'], caret: [0.26, 0.14, 0.18, 3, 'cloth'], basket: [0.29, 0.10, 0.29, 3, 'bamboo'], bucket: [0.14, 0.135, 0.14, 1.4, 'cloth'], stool: [0.15, 0.21, 0.15, 2, 'cloth'], chair: [0.23, 0.38, 0.23, 3.2, 'cloth'],
  jerry: [0.12, 0.2, 0.085, 3, 'cloth'], drum: [0.28, 0.43, 0.28, 19, 'metal'], pot: [0.21, 0.11, 0.21, 2.5, 'metal'], potLid: [0.27, 0.17, 0.27, 5, 'metal'], kolshi: [0.17, 0.165, 0.17, 3, 'metal'], sackRice: [0.38, 0.12, 0.24, 34, 'cloth'], sackFert: [0.38, 0.12, 0.24, 34, 'cloth'],
  sackPlain: [0.36, 0.12, 0.22, 30, 'cloth'], sackOpen: [0.23, 0.24, 0.23, 28, 'cloth'], pole: [0.05, 0.05, 1.35, 5, 'bamboo'], post: [0.16, 0.16, 4.0, 160, 'wood'], gas: [0.15, 0.27, 0.15, 15, 'metal'], tyre: [0.33, 0.33, 0.08, 9, 'cloth'], bikeTyre: [0.32, 0.32, 0.03, 1.5, 'cloth'], jar: [0.1, 0.13, 0.1, 1.5, 'clay'], can: [0.11, 0.13, 0.11, 4, 'metal'],
  bundle: [0.24, 0.09, 0.17, 3, 'cloth'], wreck: [1.0, 0.09, 0.75, 7, 'cloth', 0.6], cage: [0.46, 0.25, 0.29, 7, 'bamboo'], tray: [0.26, 0.02, 0.26, 1.2, 'metal', 0.3], bench: [0.72, 0.22, 0.13, 13, 'wood'], kettle: [0.13, 0.1, 0.13, 1.6, 'metal'], shoebox: [0.15, 0.06, 0.1, 0.8, 'cloth'], cart: [0.56, 0.4, 1.3, 62, 'wood'],
};

export function createLoose(ctx, mats, G, signs, Unit) {
  const { q, phys, terrain, scene } = ctx, N = Math.round(q.mobile ? 220 : 300 + 180 * q.clutter), k = new Kit(4096), R = makeRng(991);
  // ---------------------------------------------------------------- models
  const shapes = {}, geos = {};
  let nv = 0, ni = 0;
  for (const id in PROPS) {
    k.reset(); k.ao = 0.9;
    const [, hy, hz] = PROPS[id];
    if (id === 'cart') { const U = new Unit(ctx, G, signs).start(0, 0, 0, 0, 5); vanCart(U, 'none'); k.stamp(U.S.template(), 0, 0, 0); k.stamp(U.D.template(), 0, 0, 0); geos[id] = k.geometry(); }
    else {
      if (id === 'pole') { k.m('bamboo', '#ffffff'); k.bar(0, 0.05, -hz, 0, 0.05, hz, 0.045, 6, 0.034); }
      else if (id === 'post') { k.m('wood', '#7a6450'); k.bar(0, 0.16, -hz, 0, 0.16, hz, 0.15, 8, 0.1); k.m('metal', '#6a5a4c'); k.box(0, 0.14, hz - 0.5, 1.8, 0.08, 0.08); }
      else if (id === 'wreck') { const s = 3.1; k.m('tarp', '#ffffff'); for (const f of [1, -1]) k.sheet(7, 6, (u, v, o) => { if (f < 0) u = 1 - u; o[0] = (u - 0.5) * 2.3 + Math.sin(v * 9 + s) * 0.08; o[1] = 0.09 + 0.075 * Math.sin(u * 13 + v * 4) * Math.cos(v * 11 + s) + 0.05 * Math.sin(v * 7 + u * 3) - (f < 0 ? 0.012 : 0); o[2] = (v - 0.5) * 1.7 + Math.sin(u * 7) * 0.09; }, null, 2.3, 1.7); k.m('bamboo', '#d8ccac'); k.bar(-1.15, 0.12, -0.75, 1.15, 0.1, -0.7, 0.03, 5); }
      else if (id === 'jar') G.wrap(k, 0, 0, 0, 0.1, 0.26, 9, signs.strips.jars.uv(2)), k.m('flat', '#b8281e'), k.cyl(0, 0.25, 0, 0.085, 0.085, 0.045, 9);
      else if (id === 'can') G.wrap(k, 0, 0, 0, 0.11, 0.25, 9, signs.strips.cans.uv(1)), k.m('metal', '#b8b4aa'), k.disc(0, 0.25, 0, 0.108, 9);
      else if (id === 'bundle') { for (let i = 0; i < 2; i++) { k.m('sign'); k.carton(0.01 * i, i * 0.09, 0, 0.46, 0.09, 0.33, signs.strips[i ? 'saree' : 'check'].uv(3 + i)); } k.m('cloth', '#ffffff'); k.box(0, 0, -0.1, 0.48, 0.185, 0.05, 31); }
      else if (id === 'shoebox') { k.m('sign'); k.carton(0, 0, 0, 0.31, 0.12, 0.2, signs.strips.shoes.uv(1)); }
      else if (id === 'tyre' || id === 'bikeTyre') k.stamp(G[id], 0, hy, 0, 0, 1);
      else k.stamp(G[id], 0, 0, 0, 0, 1, null);
      geos[id] = k.geometry();
    }
    const L = geos[id].attributes.lit.array; for (let i = 0; i < L.length; i += 4) { L[i] = 46; L[i + 1] = 34; L[i + 2] = 22; } // lamps are never far away here
    nv += geos[id].attributes.position.count; ni += geos[id].index.count;
  }
  const mesh = new THREE.BatchedMesh(N, nv, ni, mats.loose);
  mesh.name = 'bazar-loose'; mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = mats.depth; mesh.frustumCulled = false; mesh.sortObjects = false; mesh.matrixAutoUpdate = false;
  for (const id in geos) { shapes[id] = mesh.addGeometry(geos[id]); geos[id].dispose(); }
  scene.add(mesh);
  const M = new THREE.Matrix4(), PV = new THREE.Vector3(), PQ = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), C = new THREE.Color(), white = [1, 1, 1];
  const slots = [], free = [];
  for (let i = 0; i < N; i++) { const s = mesh.addInstance(shapes.crate); mesh.setColorAt(s, C.setRGB(1, 1, 1)); mesh.setVisibleAt(s, false); slots.push({ inst: s, body: null, id: '', temp: false, born: 0, calm: 0 }); free.push(N - 1 - i); }
  const sync = (b) => {
    const s = b.data; b.place(PV, PQ); mesh.setMatrixAt(s.inst, M.compose(PV, PQ, ONE));
    // Contact with the ground keeps nudging a body that has come to rest, so the pool puts it to sleep itself.
    if (b.asleep) return;
    if (!b.grounded || b.vel.lengthSq() + b.ang.lengthSq() * 0.2 > 0.4) s.calm = ctx.time.t; else if (ctx.time.t - s.calm > 0.45) phys._sleep(b);
  };

  // ---------------------------------------------------------------- flying produce
  const FLY = Math.round(q.mobile ? 90 : 240 * Math.min(1.2, q.clutter)), CAP = { ball: Math.round(q.mobile ? 560 : 980 * q.clutter), sliver: Math.round(q.mobile ? 240 : 560 * q.clutter), fish: Math.round(q.mobile ? 80 : 220 * q.clutter) };
  const geom = produceShapes(), pools = {};
  for (const g in CAP) {
    const cap = CAP[g] + FLY, im = new THREE.InstancedMesh(geom[g], mats.inst, cap);
    im.name = `bazar-${g}`; im.frustumCulled = false; im.receiveShadow = true; im.castShadow = false; im.matrixAutoUpdate = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Uint8Array(cap * 4), 4, true).setUsage(THREE.DynamicDrawUsage);
    geom[g].setAttribute('iLit', new THREE.InstancedBufferAttribute(new Uint8Array(cap * 4), 4, true).setUsage(THREE.DynamicDrawUsage));
    im.count = 0; scene.add(im); pools[g] = { im, cap: CAP[g], n: 0, fly: 0, mat: im.instanceMatrix.array, col: im.instanceColor.array, lit: geom[g].attributes.iLit.array, attr: [[im.instanceMatrix, 16], [im.instanceColor, 4], [geom[g].attributes.iLit, 4]] };
  }
  const F = { p: new Float32Array(FLY * 3), v: new Float32Array(FLY * 3), r: new Float32Array(FLY * 4), s: new Float32Array(FLY * 3), c: new Uint8Array(FLY * 4), t: new Float32Array(FLY), g: new Uint8Array(FLY), live: new Uint8Array(FLY) }, KIND = ['ball', 'sliver', 'fish'];
  let flyHead = 0, flying = 0;

  const loose = {
    mesh, pools, slots, PROPS,
    /** Puts a prop into the world. Asleep unless vel is given. temp = may be recycled when the pool runs dry. */
    spawn(id, x, y, z, rot = 0, { tint = null, vel = null, ang = null, temp = false, quat = null } = {}) {
      const P = PROPS[id]; if (!P) return null;
      let i = free.pop();
      if (i === undefined) { let old = -1, t = Infinity; for (let j = 0; j < N; j++) if (slots[j].temp && slots[j].born < t) { t = slots[j].born; old = j; } if (old < 0) return null; loose.remove(slots[old]); i = free.pop(); }
      const s = slots[i]; s.id = id; s.temp = temp; s.born = s.calm = ctx.time.t; s.i = i;
      mesh.setGeometryIdAt(s.inst, shapes[id]); const c = tint ? rgb(tint) : white; mesh.setColorAt(s.inst, C.setRGB(c[0], c[1], c[2])); mesh.setVisibleAt(s.inst, true);
      s.body = phys.addBody({ x, y, z, rot, quat, hx: P[0], hy: P[1], hz: P[2], mass: P[3], mat: P[4], angDrag: P[5] ? 2.2 : 0.7, drag: P[5] || 0.05, friction: 0.62, bounce: P[4] === 'metal' ? 0.3 : 0.16, tag: 'prop', data: s, onSync: sync });
      if (vel) { phys.wake(s.body); s.body.vel.copy(vel); if (ang) s.body.ang.copy(ang); }
      sync(s.body); return s;
    },
    remove(s) { if (!s.body) return; phys.removeBody(s.body); s.body = null; mesh.setVisibleAt(s.inst, false); free.push(s.i); },
    /** Throws n pieces of produce from around (x, y, z). */
    burst(type, x, y, z, vel, n, spread) {
      const P = PRODUCE[type]; if (!P) return;
      for (let k = 0; k < n; k++) {
        const i = flyHead; flyHead = (flyHead + 1) % FLY; if (!F.live[i]) flying++; F.live[i] = 1; F.t[i] = 14 + R() * 10; F.g[i] = KIND.indexOf(P.g);
        const a = R() * 6.283, u = R(), f = 0.35 + R() * 0.85, up = 1.6 + R() * 3.6 + Math.hypot(vel.x, vel.z) * 0.10;
        F.p[i * 3] = x + (R() - 0.5) * spread; F.p[i * 3 + 1] = y + R() * 0.7; F.p[i * 3 + 2] = z + (R() - 0.5) * spread;
        F.v[i * 3] = vel.x * f + Math.cos(a) * u * 3.4; F.v[i * 3 + 1] = up; F.v[i * 3 + 2] = vel.z * f + Math.sin(a) * u * 3.4;
        F.r[i * 4] = R() * 6; F.r[i * 4 + 1] = R() * 6; F.r[i * 4 + 2] = (R() - 0.5) * 16; F.r[i * 4 + 3] = (R() - 0.5) * 16;
        const kk = P.r * (0.86 + R() * 0.26); F.s[i * 3] = kk * P.s[0]; F.s[i * 3 + 1] = kk * P.s[1]; F.s[i * 3 + 2] = kk * P.s[2];
        const c = rgb(P.c[Math.floor(R() * P.c.length)]), d = (0.82 + R() * 0.28) * 255; F.c[i * 4] = Math.min(255, c[0] * d); F.c[i * 4 + 1] = Math.min(255, c[1] * d); F.c[i * 4 + 2] = Math.min(255, c[2] * d); F.c[i * 4 + 3] = P.l === 'leafy' ? 16 : P.l === 'balls' ? 13 : 18;
      }
    },
    /** Rolling and bouncing; writes the airborne pieces behind the ones lying on heaps. Call after fill(). */
    update(dt) {
      if (!flying && !pools.ball.fly && !pools.sliver.fly && !pools.fish.fly) return;
      pools.ball.fly = pools.sliver.fly = pools.fish.fly = 0;
      const pl = ctx.player, px = pl.pos.x, pz = pl.pos.z, pv = Math.min(12, Math.abs(pl.speed)), fx = pl.vel.x, fz = pl.vel.z, step = Math.min(dt, 0.04);
      for (let i = 0; i < FLY; i++) {
        if (!F.live[i]) continue;
        const a = i * 3, r = Math.min(F.s[a], F.s[a + 1], F.s[a + 2]), e = i * 4;
        if (dt > 0) {
          F.t[i] -= step; if (F.t[i] <= 0) { F.live[i] = 0; flying--; continue; }
          F.v[a + 1] -= 9.81 * step; F.p[a] += F.v[a] * step; F.p[a + 1] += F.v[a + 1] * step; F.p[a + 2] += F.v[a + 2] * step;
          const g = terrain.height(F.p[a], F.p[a + 2]) + r;
          if (F.p[a + 1] < g) { F.p[a + 1] = g; if (F.v[a + 1] < -0.7) { F.v[a + 1] *= -0.34; F.v[a] *= 0.76; F.v[a + 2] *= 0.76; } else { F.v[a + 1] = 0; const d = Math.exp(-step * 1.7); F.v[a] *= d; F.v[a + 2] *= d; } const sp = Math.hypot(F.v[a], F.v[a + 2]) / Math.max(r, 0.02); F.r[e + 2] = Math.min(24, sp); F.r[e + 3] = 0; if (sp > 1) F.r[e] = Math.atan2(F.v[a], F.v[a + 2]); }
          F.r[e + 1] += F.r[e + 2] * step; F.r[e] += F.r[e + 3] * step;
          // Wheels send them rolling again.
          if (pv > 0.6) { const dx = F.p[a] - px, dz = F.p[a + 2] - pz; if (dx * dx + dz * dz < 1.1 && F.p[a + 1] - g < 0.4) { F.v[a] = fx * (0.5 + R() * 0.5) + dx * 2; F.v[a + 2] = fz * (0.5 + R() * 0.5) + dz * 2; F.v[a + 1] = 0.8 + R() * 2; } }
        }
        const P = pools[KIND[F.g[i]]], o = P.n + P.fly++, m = o * 16, sh = Math.min(1, F.t[i] * 1.5), cy = Math.cos(F.r[e]), sy = Math.sin(F.r[e]), cx = Math.cos(F.r[e + 1]), sx = Math.sin(F.r[e + 1]), A = P.mat, s0 = F.s[a] * sh, s1 = F.s[a + 1] * sh, s2 = F.s[a + 2] * sh;
        A[m] = cy * s0; A[m + 1] = 0; A[m + 2] = -sy * s0; A[m + 3] = 0; A[m + 4] = sy * sx * s1; A[m + 5] = cx * s1; A[m + 6] = cy * sx * s1; A[m + 7] = 0; A[m + 8] = sy * cx * s2; A[m + 9] = -sx * s2; A[m + 10] = cy * cx * s2; A[m + 11] = 0; A[m + 12] = F.p[a]; A[m + 13] = F.p[a + 1]; A[m + 14] = F.p[a + 2]; A[m + 15] = 1;
        const c = o * 4; P.col[c] = F.c[e]; P.col[c + 1] = F.c[e + 1]; P.col[c + 2] = F.c[e + 2]; P.lit[c] = 60; P.lit[c + 1] = 44; P.lit[c + 2] = 26; P.lit[c + 3] = F.c[e + 3];
      }
      for (const g in pools) loose.flush(pools[g], pools[g].n, pools[g].fly);
    },
    /** Lays the pieces of the nearest heaps into the pools. `piles` is sorted, nearest first. */
    fill(piles, count) {
      for (const g in pools) pools[g].n = 0;
      for (let i = 0; i < count; i++) {
        const p = piles[i], P = pools[p.shape], n = Math.min(p.n, P.cap - P.n); if (n <= 0) continue;
        const o = P.n; P.mat.set(n === p.n ? p.mats : p.mats.subarray(0, n * 16), o * 16); P.col.set(n === p.n ? p.cols : p.cols.subarray(0, n * 4), o * 4); P.lit.set(n === p.n ? p.lits : p.lits.subarray(0, n * 4), o * 4); P.n += n;
      }
      for (const g in pools) loose.flush(pools[g], 0, pools[g].n);
    },
    /** Sends part of a pool to the graphics card. */
    flush(P, from, n) {
      P.im.count = P.n + P.fly; P.im.visible = P.im.count > 0;
      if (n > 0) for (const [a, k] of P.attr) { if (a.updateRanges.length > 6) { a.clearUpdateRanges(); a.addUpdateRange(0, P.im.count * k); } else a.addUpdateRange(from * k, n * k); a.needsUpdate = true; }
    },
    get flying() { return flying; },
    get used() { return N - free.length; },
  };
  return loose;
}
