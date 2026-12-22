// Sonapur town: ordinary buildings, landmarks, streets, street furniture,
// and the electricity lines of the whole map. Built in two layers per chunk:
// the shell (walls, big signs, roofs, pavements), visible as far as the haze,
// and the street detail, only near the player.

import * as THREE from 'three';
import { makeRng, hash, clamp } from '../core/util.js';
import { CityBuilder, createToppler, xf, col, shade } from './city-kit.js';
import { createCityMaterials, bakeCutouts, D } from './city-facade.js';
import { drawAtlases } from './city-signs.js';
import { planBuilding, shell, detail, laundry } from './city-buildings.js';
import { createTown, tree, paving, medianBase, junctions, townPoles, townWires, clutter, decals, furniture, footbridge, BUS, SKIPS, BRIDGES } from './city-street.js';
import { createLines, WireBuilder } from './city-lines.js';
import { createProps } from './city-props.js';
import { createLandmarks } from './city-landmarks.js';
import { HALF } from './layout.js';
import { CHUNK } from './chunks.js';

const PLAIN = new Set(['tower', 'mid', 'low', 'inner']);

export async function create(ctx) {
  const { layout: L, terrain, q } = ctx;
  const M = createCityMaterials(ctx, { ...drawAtlases(q), cut: bakeCutouts(ctx) });
  const town = createTown(ctx), toppler = createToppler(ctx), clutterK = clamp(q.clutter, 0.3, 1);

  // ---- what stands where, sorted by chunk
  const byChunk = new Map(), key = (x, z) => Math.floor((x + HALF) / CHUNK) * 1000 + Math.floor((z + HALF) / CHUNK);
  const slot = (x, z) => { const k = key(x, z); let a = byChunk.get(k); if (!a) byChunk.set(k, (a = { plans: [], marks: [] })); return a; };
  const lots = L.lots.filter((l) => l.zone === 'city');
  const marks = createLandmarks(ctx, M, town);
  const plan = (lot) => {
    const S0 = { at: null }, c = Math.cos(lot.rot), s = Math.sin(lot.rot), hx = lot.w / 2, hz = lot.d / 2;
    S0.at = (x, z) => town.top(lot.x + x * c + z * s, lot.z - x * s + z * c);
    // Doorsteps clear the highest bit of pavement along the front; lower ends get steps.
    let base = -1e9; for (const f of [-1, 0, 1]) base = Math.max(base, S0.at(f * hx, hz + 0.6)); if (lot.kind === 'inner') base = terrain.height(lot.x, lot.z) + 0.25;
    return planBuilding(ctx, lot, base + 0.08);
  };
  for (const lot of lots) { if (PLAIN.has(lot.kind)) slot(lot.x, lot.z).plans.push(plan(lot)); else slot(lot.x, lot.z).marks.push(lot); }

  // The middles of the blocks fill up with smaller houses reached by alleys.
  const { X, Z } = town;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const r = makeRng(hash(i, j, 77) * 1e9);
    for (let n = 0; n < 120; n++) {
      const w = r.range(7.5, 12), d = r.range(7, 11), x = r.range(X[i] + 14, X[i + 1] - 14), z = r.range(Z[j] + 14, Z[j + 1] - 14), rot = r.int(0, 3) * Math.PI / 2;
      if (!L.isFree(x, z, w + 1.6, d + 1.6, rot)) continue;
      L.reserve(x, z, w + 0.6, d + 0.6, rot); slot(x, z).plans.push(plan({ x, z, w, d, rot, kind: 'inner', zone: 'city', seed: Math.floor(r() * 1e9) }));
    }
  }

  // Places the pavement clutter must leave clear.
  town.keep = [];
  const keep = (id, s, sd, r) => { const rd = L.road[id], p = L.along(rd, s, sd * (rd.hw + 1)); town.keep.push({ x: p.x, z: p.z, r }); };
  for (const [id, s, sd] of BUS) keep(id, s, sd, 4.2); for (const [id, s, sd] of SKIPS) keep(id, s, sd, 4);
  for (const [id, s] of BRIDGES) { for (const o of [0, 3.4, 6.8]) { keep(id, s + o, 1, 2.4); keep(id, s - o, -1, 2.4); } }
  marks.keep(town.keep);

  const lines = createLines(ctx, M, toppler), props = createProps(ctx, M);
  const drop = (S, side, x) => { const a = [0, Math.PI / 2, Math.PI, -Math.PI / 2][side], z = (side % 2 ? S.hx : S.hz) + 0.35, lx = x * Math.cos(a) + z * Math.sin(a), lz = -x * Math.sin(a) + z * Math.cos(a), [wx, wz] = S.at(lx, lz); return S.base - town.top(wx, wz); };
  const inTown = (c, m) => c.x1 > X[0] - m && c.x0 < X[4] + m && c.z1 > Z[0] - m && c.z0 < Z[4] + m;

  /** Lets landmark parts fall when hit. */
  const at = new THREE.Vector3(), extra = (pieces) => ({ pieces, fall(piece, i, mat, count) { toppler.start(piece, i.vel); ctx.fx?.debris?.({ pos: at.set(piece.x, piece.y + 0.6, piece.z).clone(), vel: i.vel, mat, count }); } });

  // ---- always visible
  ctx.chunks.add({
    name: 'city', radius: q.viewDist,
    *build(chunk) {
      if (!inTown(chunk, 14)) return;
      const b = new CityBuilder(M), pieces = [], ext = extra(pieces), here = byChunk.get(chunk.cx * 1000 + chunk.cz);
      paving(b, town, chunk); medianBase(b, town, chunk, L); yield;
      townPoles(b, town, chunk, pieces, lines); b.solid(() => footbridge(ctx, b, town, chunk)); yield;
      if (here) {
        for (const S of here.plans) { shell(b, S); chunk.collider({ x: S.lot.x, z: S.lot.z, hx: S.hx, hz: S.hz, rot: S.lot.rot, y0: S.base - 1.5, y1: S.base + S.H + 0.8, mat: 'concrete' }); yield; }
        for (const lot of here.marks) { marks.shell(b, chunk, lot, 1, props, ext); yield; }
      }
      marks.shapla(b, chunk, 0);
      const meshes = b.finish(chunk.group, pieces, { trimDist: q.mobile ? 55 : 90 });
      for (const m of meshes) { m.name = 'cityShell'; if (m.material === M.sign) m.castShadow = false; }
      chunk.onDispose(() => toppler.drop(pieces));
    },
  });

  /** The backs of the blocks: shade trees, washing between poles, heaps, and light from the shops in front. */
  const yard = (b, plans, chunk) => {
    for (const S of plans) {
      const r = makeRng(S.lot.seed ^ 0x3c3c);
      for (const q of S.shops) if (q.open && q.side === 0) { const [x, z] = S.at((q.x0 + q.x1) / 2, S.hz + 1.7); b.decal(D.POOL, x, z, (q.x1 - q.x0) * 0.75, 2.6, S.lot.rot, (a, c) => town.top(a, c) + 0.03, { color: col(q.seed < 0.7 ? '#dcecff' : '#ffd9a0'), power: 0.11, step: 3 }); }
      if (S.inner && r() > clutterK) continue;
      const sx = r.chance(0.5) ? 1 : -1, [x, z] = S.at(sx * S.hx * r.range(0.2, 0.9), -S.hz - r.range(2.2, 4)); if (L.occAt(x, z) & (L.OCC.ROAD | L.OCC.LOT | L.OCC.RESERVED) || !L.isFree(x, z, 2.4, 2.4)) continue;
      const y = terrain.height(x, z), k = r();
      if (k < 0.55) { tree(b, x, y, z, r, r.range(1.7, 2.7), 0); chunk.collider({ x, z, r: 0.16, y0: y - 1, y1: y + 4, mat: 'tree' }); }
      else if (k < 0.8) { b.push(xf(x, y, z, S.lot.rot + r.range(-0.4, 0.4))); for (const e of [-1.6, 1.6]) b.bar(M.paint, [e, -0.3, 0], [e, 2.2, 0], 0.035, 5, col('#b3975c')); laundry(b, -1.6, 1.6, 2.1, 0, r); b.pop(); }
      else { b.push(xf(x, y, z, S.lot.rot)); for (let i = 0; i < 7; i++) b.box(M.paint, r.range(0.4, 1.4), r.range(0.1, 0.4), r.range(0.3, 0.8), xf(r.range(-0.8, 0.8), 0.12 + i * 0.07, r.range(-0.7, 0.7), r() * 3, r.range(-0.2, 0.2), r.range(-0.2, 0.2)), shade(col(r.pick(['#8a5a40', '#7a7464', '#6b4a2e', '#8f9290', '#a4583e'])), r.range(0.6, 1)), 'xXzZY'); b.pop(); }
    }
  };

  // ---- street detail
  const nearR = clamp(q.propDist * 0.62, 70, 150), segs = q.mobile ? 5 : 8;
  ctx.chunks.add({
    name: 'cityNear', radius: nearR,
    *build(chunk) {
      if (!inTown(chunk, 14)) return;
      const b = new CityBuilder(M), pieces = [], ext = extra(pieces), here = byChunk.get(chunk.cx * 1000 + chunk.cz);
      junctions(ctx, town, chunk); decals(ctx, b, town, chunk, clutterK); yield;
      clutter(ctx, b, town, chunk, pieces, toppler, props, clutterK); yield;
      furniture(ctx, b, town, chunk, pieces, toppler); yield;
      if (here) {
        yard(b, here.plans, chunk);
        for (const S of here.plans) { detail(b, S, S.inner ? clutterK * 0.4 : clutterK, drop); yield; }
        for (const lot of here.marks) { marks.detail(b, chunk, lot, clutterK, props, ext); yield; }
      }
      marks.shapla(b, chunk, 1);
      const meshes = b.finish(chunk.group, pieces, { trimDist: q.mobile ? 22 : 45, castDist: q.mobile ? 12 : 30 }); for (const m of meshes) m.name = 'cityNear';
      const w = new WireBuilder(), wm = { m: null }; townWires(w, wm, town, chunk, here ? here.plans : [], segs); wm.m = w.finish(lines.wireMat, chunk.group);
      chunk.onDispose(() => { toppler.drop(pieces); wm.m = null; });
    },
  });

  const f = new THREE.Vector3(), bare = terrain.height; // kept, in case height() is later extended with groundY()
  return {
    /** How far the footway, median or traffic island stands above the bare ground at a point; 0 elsewhere. */
    groundY: (x, z) => { const y = town.groundY(x, z); return y === null ? 0 : Math.max(0, y - bare.call(terrain, x, z)); },
    materials: M, town, lines,
    /** Number of buildings, for tests. */
    get buildings() { let n = 0; for (const a of byChunk.values()) n += a.plans.length + a.marks.length; return n; },
    update(dt) {
      toppler.update(dt);
      lines.wireMat.uniforms.uH.value = ctx.post.target?.height || 720;
      ctx.camera.getWorldDirection(f); const l = Math.hypot(f.x, f.z) || 1;
      props.update(ctx.camera.position, f.x / l, f.z / l);
    },
  };
}
