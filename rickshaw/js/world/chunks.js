// Streams the world in around the camera. Builders register a layer; each
// layer is asked to fill 128 m chunks as they come into range, a little work
// per frame, nearest first.

import * as THREE from 'three';
import { makeRng } from '../core/util.js';
import { HALF, WORLD } from './layout.js';

export const CHUNK = 128;

export function createChunks(ctx) {
  const layers = [], N = WORLD / CHUNK;
  const root = new THREE.Group(); root.name = 'chunks'; root.matrixAutoUpdate = false;
  ctx.scene.add(root);
  let queue = [], timer = 0, active = null;

  const disposeChunk = (layer, key) => {
    const c = layer.live.get(key);
    if (!c) return;
    layer.live.delete(key);
    c.dead = true;
    for (const fn of c.cleanup) fn();
    root.remove(c.group);
    c.group.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
  };

  const chunks = {
    root, layers, CHUNK,
    /**
     * layer: { name, radius (metres), build(chunk) } where build may be a
     * generator function that yields between pieces of work.
     * chunk: { cx, cz, x0, z0, x1, z1, x, z, group, rng, collider(def), onDispose(fn) }.
     * Geometry goes in chunk.group in WORLD coordinates (the group sits at the origin).
     */
    add(layer) { layer.live = new Map(); layers.push(layer); timer = 0; return layer; },
    _make(layer, cx, cz) {
      const x0 = cx * CHUNK - HALF, z0 = cz * CHUNK - HALF;
      const c = {
        layer, cx, cz, x0, z0, x1: x0 + CHUNK, z1: z0 + CHUNK, x: x0 + CHUNK / 2, z: z0 + CHUNK / 2, cleanup: [], dead: false,
        group: new THREE.Group(), rng: makeRng((cx * 73856093) ^ (cz * 19349663) ^ (layer.name.length * 83492791 + layer.name.charCodeAt(0) * 7919)),
        onDispose(fn) { c.cleanup.push(fn); },
        /** Static collider that goes away with the chunk. See physics addStatic. */
        collider(def) { const id = ctx.phys?.addStatic(def); if (id) c.cleanup.push(() => ctx.phys.removeStatic(id)); return id; },
        /** Night light that goes away with the chunk. See render/lights.js. */
        light(def) { const h = ctx.lights.add(def); c.cleanup.push(() => ctx.lights.remove(h)); return h; },
      };
      c.group.name = `${layer.name}:${cx},${cz}`;
      c.group.matrixAutoUpdate = false;
      return c;
    },
    _scan(px, pz) {
      queue = [];
      for (const layer of layers) {
        const R = layer.radius, r = Math.ceil(R / CHUNK) + 1, ccx = Math.floor((px + HALF) / CHUNK), ccz = Math.floor((pz + HALF) / CHUNK);
        for (const [key, c] of layer.live) {
          const d = Math.hypot(Math.max(0, Math.abs(c.x - px) - CHUNK / 2), Math.max(0, Math.abs(c.z - pz) - CHUNK / 2));
          if (d > R + 48) disposeChunk(layer, key);
        }
        for (let cx = ccx - r; cx <= ccx + r; cx++) for (let cz = ccz - r; cz <= ccz + r; cz++) {
          if (cx < 0 || cz < 0 || cx >= N || cz >= N) continue;
          const key = cx * 1000 + cz;
          if (layer.live.has(key)) continue;
          const x = (cx + 0.5) * CHUNK - HALF, z = (cz + 0.5) * CHUNK - HALF;
          const d = Math.hypot(Math.max(0, Math.abs(x - px) - CHUNK / 2), Math.max(0, Math.abs(z - pz) - CHUNK / 2));
          if (d <= R) queue.push({ layer, cx, cz, key, d });
        }
      }
      queue.sort((a, b) => a.d - b.d);
    },
    /** Works through the queue for up to `budget` ms. */
    _work(budget) {
      const t0 = performance.now();
      do {
        if (!active) {
          const job = queue.shift();
          if (!job) return false;
          if (job.layer.live.has(job.key)) continue;
          const c = chunks._make(job.layer, job.cx, job.cz);
          job.layer.live.set(job.key, c);
          let it = null;
          try { it = job.layer.build(c); } catch (err) { console.error(`[chunk ${c.group.name}]`, err); }
          active = { c, it: it && typeof it.next === 'function' ? it : null };
        }
        if (active.it && !active.c.dead) {
          let r;
          try { r = active.it.next(); } catch (err) { console.error(`[chunk ${active.c.group.name}]`, err); r = { done: true }; }
          if (!r.done) continue;
        }
        if (!active.c.dead) { active.c.group.updateMatrixWorld(true); root.add(active.c.group); }
        active = null;
      } while (performance.now() - t0 < budget);
      return true;
    },
    update(dt) {
      timer -= dt;
      const p = ctx.focus || ctx.camera.position;
      if (timer <= 0) { timer = 0.25; chunks._scan(p.x, p.z); }
      const near = queue.length && queue[0].d < 60;
      chunks._work(near ? 7 : 3.5);
    },
    /** Builds everything in range now (loading screen, screenshots). onProgress(0..1). */
    async flush(onProgress, radius = Infinity) {
      const p = ctx.focus || ctx.camera.position;
      chunks._scan(p.x, p.z);
      queue = queue.filter((j) => j.d <= radius);
      const total = Math.max(1, queue.length);
      while (queue.length || active) {
        chunks._work(24);
        onProgress?.(1 - queue.length / total);
        await new Promise((r) => setTimeout(r, 0));
      }
      timer = 0;
    },
    get pending() { return queue.length + (active ? 1 : 0); },
  };
  return chunks;
}
