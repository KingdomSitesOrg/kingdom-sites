// All plants: trees, groves, crops, grass and water weeds.
//
// Chunks only hold lists of numbers. A few shared instance pools are filled
// from those lists whenever the camera has moved or turned enough: full trees,
// reduced trees, far impostors, and crop patches at three levels of detail.
// Fades between levels happen in the shader from the true distance, so the
// pools can lag a few metres behind without anything popping.

import * as THREE from 'three';
import { clamp, clamp01, hash, smooth, makeRng } from '../core/util.js';
import { HALF } from './layout.js';
import { bakeCards } from './vegetation-cards.js';
import { PLANTS } from './vegetation-trees.js';
import { placeTrees, plantColliders, STRIDE } from './vegetation-place.js';
import { plantMaterials } from './vegetation-shader.js';
import { bakeFar, GROVE_W } from './vegetation-far.js';
import { buildPatches, cropUniforms, cropLook, groundCells, CROP, GROUND_STRIDE, BLOCK } from './vegetation-ground.js';

/** One draw call: a shared plant mesh and a buffer of instances refilled on refresh. */
class Pool {
  constructor(name, geo, mats, cap, stride, parent, { cast = false, receive = true, reach = 0 } = {}) {
    this.cap = cap; this.stride = stride; this.n = 0; this.reach = reach;
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * stride), stride, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    this.arr = this.buf.array;
    const g = new THREE.InstancedBufferGeometry();
    g.index = geo.index;
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    if (stride > 8) g.setAttribute('iC', new THREE.InterleavedBufferAttribute(this.buf, 4, 8));
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere();
    const m = (this.mesh = new THREE.Mesh(g, mats.material));
    m.name = name; m.matrixAutoUpdate = false; m.visible = false; m.castShadow = cast && !!mats.depth; m.receiveShadow = receive;
    if (mats.depth) m.customDepthMaterial = mats.depth;
    parent.add(m);
  }
  begin() { this.n = 0; this.x0 = this.z0 = this.y0 = 1e9; this.x1 = this.z1 = this.y1 = -1e9; }
  _grow(x, y, z) { if (x < this.x0) this.x0 = x; if (x > this.x1) this.x1 = x; if (y < this.y0) this.y0 = y; if (y > this.y1) this.y1 = y; if (z < this.z0) this.z0 = z; if (z > this.z1) this.z1 = z; }
  one(src, o) {
    if (this.n >= this.cap) return;
    const a = this.arr, S = this.stride, w = this.n++ * S;
    for (let k = 0; k < S; k++) a[w + k] = src[o + k];
    this._grow(src[o], src[o + 1], src[o + 2]);
  }
  /** Copies a run of `count` instances whose centres lie within the given box. */
  run(src, first, count, x0, z0, x1, z1, y) {
    count = Math.min(count, this.cap - this.n);
    if (count <= 0) return;
    this.arr.set(src.subarray(first * this.stride, (first + count) * this.stride), this.n * this.stride);
    this.n += count; this._grow(x0, y, z0); this._grow(x1, y, z1);
  }
  end() {
    const g = this.mesh.geometry, s = g.boundingSphere;
    g.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (!this.n) return;
    s.center.set((this.x0 + this.x1) / 2, (this.y0 + this.y1) / 2 + this.reach * 0.5, (this.z0 + this.z1) / 2);
    s.radius = Math.hypot(this.x1 - this.x0, this.y1 - this.y0, this.z1 - this.z0) / 2 + this.reach;
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * this.stride); this.buf.needsUpdate = true;
  }
}

export async function create(ctx) {
  const { layout: L, terrain, q, scene, camera, events } = ctx, player = ctx.player;
  const breathe = () => new Promise((r) => setTimeout(r, 0));
  const root = new THREE.Group(); root.name = 'vegetation'; root.matrixAutoUpdate = false; scene.add(root);

  // ---------------------------------------------------------------- textures, meshes, materials
  const cards = bakeCards(ctx);
  await breathe();
  const nearGeo = [], midGeo = [];
  for (let i = 0; i < PLANTS.length; i++) { nearGeo.push(PLANTS[i].make(0).geometry()); midGeo.push(PLANTS[i].make(1).geometry()); if (i % 6 === 5) await breathe(); }
  const castOwn = Math.min(26, q.treeNear * 0.5), near0 = q.treeNear * 0.45, near1 = near0 + Math.max(7, q.treeNear * 0.15), mid0 = q.treeNear * 1.5, mid1 = mid0 + Math.max(12, q.treeNear * 0.22), farOut = q.treeDist * 0.98;
  const far = bakeFar(ctx, nearGeo, cards.trees, { in0: mid0, in1: mid1, out: farOut });
  await breathe();

  const uCam = { value: new THREE.Vector3() }, uPl = { value: new THREE.Vector4(0, 0, 0, 0) }, U = (v) => ({ value: v });
  const treeU = { uCam, uPl, tPlC: U(cards.trees.map), tPlN: U(cards.trees.normal), uPlSize: U(cards.trees.size) };
  const nearMat = plantMaterials(ctx, 'tree', { ...treeU, uBand: U(new THREE.Vector4(-2, -1, near0, near1)) }, { name: 'treeNear', detail: q.mobile ? 0 : 0.85, castBand: U(new THREE.Vector4(-2, -1, castOwn, castOwn)) });
  const midBand = U(new THREE.Vector4(near0, near1, mid0, mid1));
  const midMat = plantMaterials(ctx, 'tree', { ...treeU, uBand: midBand }, { name: 'treeMid', detail: 0, castBand: U(new THREE.Vector4(castOwn, castOwn, mid0, mid1)) });
  // Shadows of nearby trees come from the reduced meshes too: same crown, a quarter of the work.
  // Bamboo and banana cast their own up close, because their stems stand elsewhere in the reduced version.
  const midAll = { material: midMat.material, depth: plantMaterials(ctx, 'tree', { ...treeU, uBand: midBand }, { name: 'treeMidCast', detail: 0, castBand: U(new THREE.Vector4(-2, -1, mid0, mid1)) }).depth };
  const ownShadow = (i) => PLANTS[i].sp === 'bamboo' || PLANTS[i].sp === 'banana';
  const farMat = plantMaterials(ctx, 'far', { uCam, uPl, uBand: U(new THREE.Vector4()), tPlC: U(far.map), tPlN: U(far.normal), uPlSize: U(far.size), uImpA: U(far.A), uImpB: U(far.B) }, { name: 'treeFar', imps: far.count });

  const nearPools = [], midPools = [];
  for (let i = 0; i < PLANTS.length; i++) {
    const h = nearGeo[i].userData.y1 * 1.2, cap = PLANTS[i].sp === 'areca' ? 260 : 170;
    nearPools.push(new Pool(`near:${PLANTS[i].id}`, nearGeo[i], nearMat, cap, STRIDE, root, { cast: ownShadow(i), reach: h }));
    midPools.push(new Pool(`mid:${PLANTS[i].id}`, midGeo[i], ownShadow(i) ? midMat : midAll, 900, STRIDE, root, { cast: true, reach: h }));
  }
  const quad = new THREE.BufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const farPool = new Pool('far', quad, farMat, 26000, STRIDE, root, { receive: false, reach: 30 });

  // Groves on the horizon: fixed, one quad for every wooded 64 m square, running on past the map edge.
  {
    const rows = [], rg = makeRng(4242), E = HALF + 900, S = 58;
    for (let z = -E; z < E; z += S) for (let x = -E; x < E; x += S) {
      const px = x + rg() * S, pz = z + rg() * S, a = rg(), b = rg(), c = rg(), out = Math.abs(px) > HALF - 20 || Math.abs(pz) > HALF - 20;
      if (out ? hash(Math.floor(px / 230), Math.floor(pz / 230), 8) < 0.45 || a > 0.8 : L.treeDensity(px, pz) < 0.40 || L.padAt(px, pz).zone === 'city' || a > 0.88 || L.riverDist(px, pz) < 60) continue;
      rows.push(px, terrain.gridHeight(px, pz) - 0.4, pz, 0.8 + 0.4 * b, 1, 0, 0, 0, c * 0.2, 0.3 + 0.5 * b, a, far.first + Math.floor(c * far.groves));
    }
    const src = new Float32Array(rows), n = rows.length / STRIDE, p = new Pool('groves', quad, farMat, n, STRIDE, root, { receive: false, reach: GROVE_W });
    p.begin(); for (let k = 0; k < n; k++) p.one(src, k * STRIDE); p.end();
  }

  // ---------------------------------------------------------------- crops and grass
  const patches = buildPatches(), CN = 192, CM = 0.45, crushData = new Uint8Array(CN * CN * 4), crushTex = new THREE.DataTexture(crushData, CN, CN, THREE.RGBAFormat);
  crushTex.wrapS = crushTex.wrapT = THREE.RepeatWrapping; crushTex.magFilter = crushTex.minFilter = THREE.LinearFilter; crushTex.needsUpdate = true;
  const uCrush = U(new THREE.Vector4(0, 0, 1 / (CN * CM), (CN * CM) / 2 - 3));
  const cropU = { uCam, uPl, uCrush, tCrush: U(crushTex), tPlC: U(cards.crops.map), tPlN: U(cards.crops.normal), uPlSize: U(cards.crops.size), ...cropUniforms(q) };
  const g0 = clamp(q.cropDist * 0.12, 6.5, 17), g1 = g0 + 4, g2 = q.cropDist * 0.40, g3 = g2 + 8;
  const crop0 = plantMaterials(ctx, 'crop', { ...cropU, uBand: U(new THREE.Vector4(-2, -1, g0, g1)) }, { name: 'cropNear', crops: patches.count, detail: q.mobile ? 0 : 0.7 });
  const crop1 = plantMaterials(ctx, 'crop', { ...cropU, uBand: U(new THREE.Vector4(g0, g1, g2, g3)) }, { name: 'cropMid', crops: patches.count, generic: true, detail: 0 });
  const crop2 = plantMaterials(ctx, 'crop', { ...cropU, uBand: U(new THREE.Vector4(g2, g3, 9e3, 9.1e3)) }, { name: 'cropFar', crops: patches.count, generic: true, detail: 0 });
  const close = patches.near.map((g, i) => new Pool(`crop:${i}`, g, crop0, 700, GROUND_STRIDE, root, { cast: !q.mobile && (i === CROP.maize || i === CROP.reed || q.shadowFar > 180), reach: 3 }));
  const tufts = new Pool('crop:tufts', patches.tufts, crop1, 3000, GROUND_STRIDE, root, { reach: 3 }), mids = new Pool('crop:mid', patches.mid, crop1, 6000, GROUND_STRIDE, root, { reach: 3 }), fars = new Pool('crop:far', patches.far, crop2, 14000, GROUND_STRIDE, root, { reach: 3 });
  const thin = Math.min(1, q.cropDensity);

  // ---------------------------------------------------------------- streamed lists
  const treeChunks = new Map(), groundChunks = new Map(), felled = new Map(); // felled: chunk key -> Map(index -> [leanX, leanZ])
  let treesDirty = true, farDirty = true, groundDirty = true;
  const keyOf = (c) => c.cx * 1000 + c.cz;
  const finishTrees = (c, out) => {
    out.gone = new Uint8Array(out.count); out.x = c.x; out.z = c.z; out.key = keyOf(c);
    const f = felled.get(out.key); if (f) for (const [i, l] of f) { out.data[i * STRIDE + 6] = l[0]; out.data[i * STRIDE + 7] = l[1]; }
    let y0 = 1e9, y1 = -1e9; for (let i = 0; i < out.count; i++) { const y = out.data[i * STRIDE + 1]; y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return out;
  };
  ctx.chunks.add({
    name: 'trees', radius: farOut,
    *build(c) {
      const out = {};
      yield* placeTrees(ctx, c, out);
      if (c.dead) return;
      treeChunks.set(keyOf(c), finishTrees(c, out)); treesDirty = farDirty = true;
      c.onDispose(() => { treeChunks.delete(keyOf(c)); treesDirty = farDirty = true; });
    },
  });
  ctx.chunks.add({
    name: 'treeHits', radius: 84,
    *build(c) {
      let t = treeChunks.get(keyOf(c));
      if (!t) { t = {}; yield* placeTrees(ctx, c, t); finishTrees(c, t); } // lists not in yet: work it out here
      const f = felled.get(keyOf(c));
      for (let i = 0; i < t.count; i++) {
        if (f?.has(i)) continue;
        plantColliders(t.data, i * STRIDE, t.variant[i], c.collider, (info) => fell(keyOf(c), i, info));
        if (i % 40 === 39) yield;
      }
    },
  });
  ctx.chunks.add({
    name: 'groundcover', radius: q.cropDist + 10,
    *build(c) {
      const out = { x0: c.x0, z0: c.z0, x: c.x, z: c.z, y: terrain.gridHeight(c.x, c.z) };
      let t = treeChunks.get(keyOf(c));
      if (!t) { t = {}; yield* placeTrees(ctx, c, t); }
      yield* groundCells(ctx, c, out, t);
      if (c.dead) return;
      groundChunks.set(keyOf(c), out); groundDirty = true;
      c.onDispose(() => { groundChunks.delete(keyOf(c)); groundDirty = true; });
    },
  });

  // ---------------------------------------------------------------- filling the pools
  const fwd = new THREE.Vector3(), cam = new THREE.Vector3(), corner = new THREE.Vector3();
  const cone = { nx1: 0, nz1: 0, nx2: 0, nz2: 0, all: false };
  /** Horizontal view wedge with a margin, so quick turns stay covered until the next refresh. */
  function aim() {
    const e = camera.matrixWorld.elements, P = camera.projectionMatrixInverse;
    fwd.set(-e[8], -e[9], -e[10]);
    const l = Math.hypot(fwd.x, fwd.z);
    cone.all = l < 0.55;
    if (cone.all) return;
    const fx = fwd.x / l, fz = fwd.z / l;
    let A = 0;
    for (let k = 0; k < 4; k++) { corner.set(k & 1 ? 1 : -1, k & 2 ? 1 : -1, 0.5).applyMatrix4(P).transformDirection(camera.matrixWorld); const c = corner.x * fx + corner.z * fz, s = corner.x * fz - corner.z * fx; A = Math.max(A, Math.abs(Math.atan2(s, c))); }
    A += 0.24;
    if (A > 1.5) { cone.all = true; return; }
    const S = Math.sin(A), C = Math.cos(A);
    cone.nx1 = fx * S - fz * C; cone.nz1 = fz * S + fx * C; cone.nx2 = fx * S + fz * C; cone.nz2 = fz * S - fx * C;
  }
  const seen = (x, z, r) => cone.all || ((x - cam.x) * cone.nx1 + (z - cam.z) * cone.nz1 > -r && (x - cam.x) * cone.nx2 + (z - cam.z) * cone.nz2 > -r);

  const NEAR_R = near1 + 9, MID_IN = Math.max(0, castOwn - 9), lean = PLANTS.map((p, i) => ownShadow(i)), MID_R = mid1 + 9, order = [];
  function fillTrees() {
    for (const p of nearPools) p.begin(); for (const p of midPools) p.begin();
    order.length = 0;
    for (const t of treeChunks.values()) { const dx = Math.max(0, Math.abs(t.x - cam.x) - 70), dz = Math.max(0, Math.abs(t.z - cam.z) - 70); t.d = dx * dx + dz * dz; if (t.d < MID_R * MID_R) order.push(t); }
    order.sort((a, b) => a.d - b.d);
    for (const t of order) {
      const D = t.data;
      for (let i = 0, o = 0; i < t.count; i++, o += STRIDE) {
        const x = D[o], z = D[o + 2], dx = x - cam.x, dz = z - cam.z, dy = D[o + 1] + 3 * D[o + 3] - cam.y, d2 = dx * dx + dz * dz + dy * dy;
        if (d2 > MID_R * MID_R || t.gone[i]) continue;
        // Trees just out of sight still throw shadows into the picture.
        if (!seen(x, z, d2 < q.shadowFar * q.shadowFar ? 19 : 8)) continue;
        if (d2 < NEAR_R * NEAR_R) nearPools[t.variant[i]].one(D, o);
        if (d2 > MID_IN * MID_IN || !lean[t.variant[i]]) midPools[t.variant[i]].one(D, o);
      }
    }
    for (const p of nearPools) p.end(); for (const p of midPools) p.end();
  }
  const FAR_IN = Math.max(0, mid0 - 26);
  function fillFar() {
    farPool.begin();
    const keep = PLANTS.map((p) => (Math.min(p.keep || 1e5, farOut) + 24) ** 2);
    for (const t of treeChunks.values()) {
      const D = t.data;
      for (let i = 0, o = 0; i < t.count; i++, o += STRIDE) {
        const dx = D[o] - cam.x, dz = D[o + 2] - cam.z, d2 = dx * dx + dz * dz;
        if (d2 > FAR_IN * FAR_IN - 400 && d2 < keep[t.variant[i]] && !t.gone[i]) farPool.one(D, o);
      }
    }
    farPool.end();
  }
  const G0 = g1 + 3.5, G1a = Math.max(0, g0 - 3.5), G1b = g3 + 3.5, G2a = g2 - 3.5, half = BLOCK / 2;
  const reachOf = cropU.uCA.value.map((v) => v.w + 4);
  function fillGround() {
    for (const p of close) p.begin(); mids.begin(); tufts.begin(); fars.begin();
    const R = q.cropDist + 4;
    for (const t of groundChunks.values()) {
      if (Math.abs(t.x - cam.x) > R + 64 || Math.abs(t.z - cam.z) > R + 64) continue;
      const nb = t.blocks, dy = Math.max(0, Math.abs(cam.y - t.y) - 6);
      for (let b = 0; b < nb * nb; b++) {
        const run = t.runs[b]; if (!run.length) continue;
        const x = t.x0 + ((b % nb) + 0.5) * BLOCK, z = t.z0 + (Math.floor(b / nb) + 0.5) * BLOCK, ax = Math.abs(x - cam.x), az = Math.abs(z - cam.z);
        const dn = Math.hypot(Math.max(0, ax - half), Math.max(0, az - half), dy), df = Math.hypot(ax + half, az + half, dy + 6);
        if (dn > R || !seen(x, z, 13)) continue;
        for (let k = 0; k < run.length; k += 3) {
          const id = run[k]; if (dn > reachOf[id]) continue;
          const n = Math.ceil(run[k + 2] * thin), x0 = x - half, z0 = z - half, x1 = x + half, z1 = z + half;
          if (dn < G0) close[id].run(t.data, run[k + 1], n, x0, z0, x1, z1, t.y);
          if (df > G1a && dn < G1b) (id >= CROP.grass && id <= CROP.weed ? tufts : mids).run(t.data, run[k + 1], n, x0, z0, x1, z1, t.y);
          if (df > G2a) fars.run(t.data, run[k + 1], n, x0, z0, x1, z1, t.y);
        }
      }
    }
    for (const p of close) p.end(); mids.end(); tufts.end(); fars.end();
  }

  // ---------------------------------------------------------------- broken trees
  const falling = [], solos = new Map();
  function fell(key, i, info) {
    const t = treeChunks.get(key); if (!t) return;
    const o = i * STRIDE, v = t.variant[i], sp = PLANTS[v].sp, vx = info.vel?.x ?? -info.normal.x, vz = info.vel?.z ?? -info.normal.z, l = Math.hypot(vx, vz) || 1;
    if (!felled.has(key)) felled.set(key, new Map());
    const rec = [0, 0]; felled.get(key).set(i, rec);
    t.gone[i] = 1; treesDirty = farDirty = true;
    // A single-instance pool with the same mesh plays the fall, then the tree goes back in the list lying down.
    let list = solos.get(v); if (!list) solos.set(v, (list = []));
    let pool = list.find((p) => !p.busy); if (!pool) list.push((pool = new Pool('falling', nearGeo[v], nearMat, 1, STRIDE, root, { cast: true, reach: 16 })));
    pool.busy = true;
    const d = new Float32Array(STRIDE); for (let k = 0; k < STRIDE; k++) d[k] = t.data[o + k];
    const push = clamp(info.speed ?? l, 2, 30);
    falling.push({ t, i, o, rec, pool, d, dx: vx / l, dz: vz / l, a: Math.hypot(d[6], d[7]) * 0.5 + 0.04, w: sp === 'banana' || sp === 'sapling' ? 1.4 + push * 0.16 : 0.35 + push * 0.035, H: Math.max(2, nearGeo[v].userData.y1 * d[3] * 0.6), hits: 0, sp });
    const pos = info.point, green = sp === 'banana' ? 0x8fa84a : 0x6c8038;
    ctx.fx?.debris?.({ pos, vel: info.vel, mat: 'leaf', count: sp === 'banana' ? 16 : 22, color: green });
    if (sp !== 'banana') ctx.fx?.debris?.({ pos, vel: info.vel, mat: 'wood', count: 7, color: 0x8a7458 });
  }
  const hitPos = new THREE.Vector3();
  function stepFalls(dt) {
    for (let k = falling.length - 1; k >= 0; k--) {
      const f = falling[k];
      f.w += (9.81 / f.H) * 1.25 * Math.sin(Math.max(f.a, 0.05)) * dt; f.a += f.w * dt;
      const tipX = f.d[0] + f.dx * f.H, tipZ = f.d[2] + f.dz * f.H, rest = Math.PI / 2 - 0.07 - clamp(Math.atan2(terrain.height(tipX, tipZ) - f.d[1], f.H), -0.35, 0.5);
      if (f.a > rest) {
        f.a = rest; f.hits++;
        if (f.hits === 1) { hitPos.set(tipX, terrain.height(tipX, tipZ) + 0.3, tipZ); ctx.fx?.debris?.({ pos: hitPos.clone(), vel: new THREE.Vector3(f.dx * 2, 2.5, f.dz * 2), mat: 'leaf', count: 18, color: 0x76883c }); ctx.fx?.dust?.(hitPos.clone(), new THREE.Vector3(f.dx, 0.6, f.dz), 0.8); }
        f.w *= -0.22;
      }
      f.d[6] = f.dx * f.a; f.d[7] = f.dz * f.a;
      f.pool.begin(); f.pool.one(f.d, 0);
      if (f.hits > 0 && Math.abs(f.w) < 0.12) {
        f.rec[0] = f.t.data[f.o + 6] = f.d[6]; f.rec[1] = f.t.data[f.o + 7] = f.d[7]; f.t.gone[f.i] = 0; treesDirty = true;
        f.pool.begin(); f.pool.busy = false; falling.splice(k, 1);
      }
      f.pool.end();
    }
  }

  // ---------------------------------------------------------------- crushed crops
  // A small wrap-around map centred on the rickshaw records which way plants were pushed over.
  let cx0 = 1e9, cz0 = 1e9, lastX = 1e9, lastZ = 1e9, crushAge = 0, crushDirty = false, tossed = 0;
  const wrap = (v) => ((v % CN) + CN) % CN;
  function clearLine(col, k) { const w = wrap(k); for (let j = 0; j < CN; j++) crushData[(col ? j * CN + w : w * CN + j) * 4 + 2] = 0; crushDirty = true; }
  function stamp(x, z, dx, dz) {
    const R = 0.98, i0 = Math.floor((x - R) / CM), i1 = Math.floor((x + R) / CM), j0 = Math.floor((z - R) / CM), j1 = Math.floor((z + R) / CM), r8 = Math.round((dx * 0.5 + 0.5) * 255), g8 = Math.round((dz * 0.5 + 0.5) * 255);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot((i + 0.5) * CM - x, (j + 0.5) * CM - z), a = Math.round(255 * (1 - smooth(0.62, R, d))), o = (wrap(j) * CN + wrap(i)) * 4;
      if (a > crushData[o + 2]) { crushData[o] = r8; crushData[o + 1] = g8; crushData[o + 2] = a; crushDirty = true; }
    }
  }
  function crush(dt) {
    const p = player.pos, sp = player.speed, a = Math.abs(sp);
    uPl.value.set(p.x, p.z, clamp01(a / 26), player.heading ?? 0);
    uCrush.value.x = p.x; uCrush.value.y = p.z;
    const ix = Math.floor(p.x / CM) - CN / 2, iz = Math.floor(p.z / CM) - CN / 2;
    if (Math.abs(ix - cx0) >= CN || Math.abs(iz - cz0) >= CN) { crushData.fill(0); crushDirty = true; cx0 = ix; cz0 = iz; lastX = p.x; lastZ = p.z; }
    while (cx0 < ix) clearLine(true, cx0++ + CN); while (cx0 > ix) clearLine(true, --cx0);
    while (cz0 < iz) clearLine(false, cz0++ + CN); while (cz0 > iz) clearLine(false, --cz0);
    const dx = p.x - lastX, dz = p.z - lastZ, d = Math.hypot(dx, dz);
    if (d > 0.22) {
      const type = player.surface?.type, soft = type === 'crop' || type === 'field' || type === 'grass' || type === 'dirt';
      if (player.grounded && soft && d < 12) {
        const n = Math.ceil(d / 0.4); for (let k = 1; k <= n; k++) stamp(lastX + (dx * k) / n, lastZ + (dz * k) / n, dx / d, dz / d);
        tossed += d;
        if (type === 'crop' && a > 4 && tossed > 1.1 && ctx.fx?.debris) {
          tossed = 0;
          const look = cropLook(CROP[L.fieldAt(p.x, p.z, field).crop] ?? CROP.grass);
          tossPos.set(p.x + (Math.random() - 0.5) * 1.2, p.y + 0.35, p.z + (Math.random() - 0.5) * 1.2); tossVel.set(player.vel.x * 0.45, 1.6 + a * 0.09, player.vel.z * 0.45);
          ctx.fx.debris({ pos: tossPos, vel: tossVel, mat: look.debris, count: Math.round(2 + a * 0.16), color: look.color });
        }
      }
      lastX = p.x; lastZ = p.z;
    }
    crushAge += dt;
    if (crushDirty && crushAge > 0.024) { crushDirty = false; crushAge = 0; crushTex.needsUpdate = true; }
  }
  const field = {}, tossPos = new THREE.Vector3(), tossVel = new THREE.Vector3();

  // ---------------------------------------------------------------- frame
  const at = { tx: 1e9, tz: 1e9, ty: 0, yaw: 9, gx: 1e9, gz: 1e9, gyaw: 9, fx: 1e9, fz: 1e9, farWait: 0, fov: 0 };
  events.on('teleport', () => { treesDirty = farDirty = groundDirty = true; at.farWait = 0; });
  const turned = (a, b) => { const d = Math.abs(a - b) % (Math.PI * 2); return Math.min(d, Math.PI * 2 - d) > 0.13; };
  return {
    /** Lists and pools, for tests. */
    pools: { near: nearPools, mid: midPools, far: farPool, crops: [...close, mids, tufts, fars] }, treeChunks, groundChunks,
    update(dt) {
      cam.setFromMatrixPosition(camera.matrixWorld); uCam.value.copy(cam);
      if (player) crush(dt);
      if (falling.length) stepFalls(dt);
      aim();
      const yaw = Math.atan2(fwd.x, fwd.z), tilt = fwd.y, turn = turned(yaw, at.yaw) || Math.abs(camera.fov - at.fov) > 6 || Math.abs(tilt - (at.tilt ?? 9)) > 0.12;
      if (treesDirty || turn || Math.hypot(cam.x - at.tx, cam.z - at.tz) > 5.5 || Math.abs(cam.y - at.ty) > 6) { treesDirty = false; at.tx = cam.x; at.tz = cam.z; at.ty = cam.y; at.yaw = yaw; at.tilt = tilt; at.fov = camera.fov; fillTrees(); groundDirty = groundDirty || turn; }
      if (groundDirty || Math.hypot(cam.x - at.gx, cam.z - at.gz) > 2.6) { groundDirty = false; at.gx = cam.x; at.gz = cam.z; fillGround(); }
      at.farWait -= dt;
      if ((farDirty && at.farWait <= 0) || Math.hypot(cam.x - at.fx, cam.z - at.fz) > 18) { farDirty = false; at.farWait = 0.4; at.fx = cam.x; at.fz = cam.z; fillFar(); }
    },
  };
}
