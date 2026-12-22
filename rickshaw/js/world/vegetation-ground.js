// Everything low: winter crops by field, roadside grass and weeds, reeds and
// water hyacinth. The ground is divided into 2 m patches lined up with the
// field pattern. Each patch is one instance; what it looks like depends on
// distance: real leaves at your wheels, row cards further out, coarse cards
// until the ground's own crop colour takes over.

import * as THREE from 'three';
import { makeRng, hash, noise2, smooth, clamp, lerp, TAU } from '../core/util.js';
import { OCC, RIVER_HW } from './layout.js';
import { PlantGeo, PLANTS } from './vegetation-trees.js';
import { C } from './vegetation-cards.js';
import { openStrip } from './vegetation-place.js';

export const CROP = { maize: 0, mustard: 1, paddy: 2, wheat: 3, potato: 4, stubble: 5, grass: 6, dry: 7, weed: 8, reed: 9, hyacinth: 10, litter: 11 };
const N = 12, PATCH = 2, BLOCK = 16;
export const GROUND_STRIDE = 8;

// Row-card layer, height, footprint, reach (fraction of cropDist or grassDist) | canopy layer, its height, sway, yellowing.
const LOOK = [
  { row: C.MAIZE, h: 1.0, w: 1.04, top: C.HYACINTH_TOP, topH: 0, flex: 0.5, dry: 0.05, debris: 'leaf', color: 0x6f8f3a },
  { row: C.MUSTARD, h: 0.86, w: 1.06, top: C.MUSTARD_TOP, topH: 0.74, flex: 0.5, dry: 0, debris: 'leaf', color: 0xd9bd2a },
  { row: C.PADDY, h: 0.30, w: 1.02, top: C.PADDY, topH: 0, flex: 0.4, dry: 0.05, debris: 'leaf', color: 0x7ea046 },
  { row: C.WHEAT, h: 0.50, w: 1.06, top: C.WHEAT, topH: 0, flex: 0.5, dry: 0.12, debris: 'straw', color: 0x8fa052 },
  { row: C.POTATO, h: 0.40, w: 1.02, top: C.POTATO, topH: 0, flex: 0.15, dry: 0.05, debris: 'leaf', color: 0x5f7a38 },
  { row: C.STUBBLE, h: 0.17, w: 1.0, top: C.STUBBLE, topH: 0, flex: 0.05, dry: 0, debris: 'straw', color: 0xc2a86a },
  { row: C.GRASS, h: 0.27, w: 1.05, top: C.GRASS, topH: 0, flex: 0.4, dry: 0.25, grass: true, debris: 'leaf', color: 0x7f8f4c },
  { row: C.DRY, h: 0.31, w: 1.05, top: C.DRY, topH: 0, flex: 0.4, dry: 0.3, grass: true, debris: 'straw', color: 0xb39a62 },
  { row: C.WEED, h: 0.52, w: 1.05, top: C.WEED, topH: 0, flex: 0.35, dry: 0.12, grass: true, debris: 'leaf', color: 0x6d8040 },
  { row: C.REED, h: 2.1, w: 1.05, top: C.REED, topH: 0, flex: 0.8, dry: 0.2, debris: 'straw', color: 0xa39a62 },
  { row: C.HYACINTH, h: 0.40, w: 1.04, top: C.HYACINTH_TOP, topH: 0.25, flex: 0.1, dry: 0, debris: 'leaf', color: 0x5f8a34 },
  { row: C.LITTER, h: 0, w: 1.0, top: C.LITTER, topH: 0.05, flex: 0, dry: 0, debris: 'leaf', color: 0x9a7c4c },
];

// ------------------------------------------------------------------ patch meshes

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

function closePatch(id) {
  const r = makeRng(900 + id), g = new PlantGeo(), o = V(), d = V(), f = V();
  // Lighting on low plants is mostly the light on the field, so normals lean up.
  const normal = (p, out) => out.set((r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5).normalize();
  const card = (x, z, yaw, w, h, layer, u0, u1, { lean = 0, y = 0, soft = 0.7, fl = 0.5, ao = 0.4 } = {}) => {
    o.set(x, y, z); d.set(Math.sin(yaw) * lean, 1, Math.cos(yaw) * lean).normalize(); f.set(Math.sin(yaw), 0.0, Math.cos(yaw));
    g.card(o, d, f, w, h, layer, { uv: [u0, 0, u1, 1], f0: 0, f1: fl, normal, soft, shade: (p) => lerp(ao, 1, clamp((p.y - y) / (h * 0.75), 0, 1)) });
  };
  const flat = (x, y, z, s, layer, tilt = 0.25) => { const a = r() * TAU; o.set(x - Math.cos(a) * s / 2, y, z - Math.sin(a) * s / 2); d.set(Math.cos(a), (r() - 0.5) * tilt, Math.sin(a)).normalize(); f.set((r() - 0.5) * tilt * 2, 1, (r() - 0.5) * tilt * 2); g.card(o, d, f, s, s, layer, { normal, soft: 0.6, f0: 0.3, f1: 0.3 }); };
  const j = (k) => (r() - 0.5) * k;
  if (id === CROP.maize) {
    for (let a = 0; a < 3; a++) for (let b = 0; b < 7; b++) {
      const x = -0.86 + b * 0.286 + j(0.1), z = -0.67 + a * 0.67 + j(0.08), H = r.range(0.46, 0.72), y0 = r() * TAU;
      g.tube([{ p: V(x, -0.05, z), r: 0.013, f: 0, ao: 0.4 }, { p: V(x + j(0.05), H, z + j(0.05)), r: 0.006, f: 0.2, ao: 0.9 }], 3, C.MAIZE_LEAF, 0.4, 0.5);
      for (let k = 0; k < 6; k++) {
        const t = 0.12 + 0.88 * (k / 5), az = y0 + k * 2.6 + j(0.7), L = r.range(0.46, 0.74) * (0.75 + 0.35 * Math.sin(Math.PI * t));
        o.set(x, H * t, z); d.set(Math.cos(az) * 0.55, 1, Math.sin(az) * 0.55).normalize(); f.set(-Math.cos(az), 0.6, -Math.sin(az));
        g.card(o, d, f, r.range(0.062, 0.088), L, C.MAIZE_LEAF, { rows: 2, droop: r.range(1.2, 2.3), f0: 0.2 * t, f1: 0.45, normal: (p, out) => out.set(Math.cos(az) * 0.4, 1, Math.sin(az) * 0.4).normalize(), soft: 0.45, shade: (p) => lerp(0.38, 1, clamp(p.y / 0.6, 0, 1)) });
      }
    }
  } else if (id === CROP.mustard) {
    for (let k = 0; k < 30; k++) { const u = (k % 4) * 0.25; card(-0.9 + (k % 6) * 0.36 + j(0.25), -0.84 + Math.floor(k / 6) * 0.42 + j(0.22), r() * TAU, 0.5, r.range(0.74, 0.98), C.MUSTARD, u, u + 0.25, { lean: 0.12 }); }
    for (let k = 0; k < 9; k++) flat(-0.66 + (k % 3) * 0.66 + j(0.2), r.range(0.62, 0.78), -0.66 + Math.floor(k / 3) * 0.66 + j(0.2), 0.8, C.MUSTARD_TOP, 0.35);
  } else if (id === CROP.paddy) {
    for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { const u = Math.floor(r() * 9) / 9; card(-0.875 + b * 0.25 + j(0.05), -0.875 + a * 0.25 + j(0.05), r() * TAU, 0.24, r.range(0.24, 0.34), C.PADDY, u, u + 1 / 9, { lean: 0.15, fl: 0.4 }); }
  } else if (id === CROP.wheat) {
    for (let k = 0; k < 44; k++) { const u = r() * 0.7; card(-0.9 + (k % 7) * 0.3 + j(0.2), -0.88 + Math.floor(k / 7) * 0.29 + j(0.16), r() * TAU, 0.62, r.range(0.40, 0.56), C.WHEAT, u, u + 0.3, { lean: 0.2 }); }
  } else if (id === CROP.potato) {
    for (let a = 0; a < 3; a++) for (let b = 0; b < 5; b++) { const x = -0.8 + b * 0.4 + j(0.1), z = -0.67 + a * 0.67 + j(0.07), y0 = r() * TAU; for (let k = 0; k < 3; k++) { const u = Math.floor(r() * 4) / 4; card(x + j(0.08), z + j(0.08), y0 + k * 1.05, 0.54, r.range(0.34, 0.46), C.POTATO, u, u + 1 / 4, { lean: 0.35, fl: 0.15 }); } }
  } else if (id === CROP.stubble) {
    for (let a = 0; a < 8; a++) for (let b = 0; b < 6; b++) { const u = Math.floor(r() * 10) / 13; card(-0.85 + b * 0.34 + j(0.08), -0.875 + a * 0.25 + j(0.05), j(1.4), 0.36, r.range(0.12, 0.2), C.STUBBLE, u, u + 3 / 13, { lean: 0.25, fl: 0.05 }); }
  } else if (id === CROP.reed) {
    for (let k = 0; k < 12; k++) { const u = (k % 3) * 0.3; card(j(1.7), j(1.7), r() * TAU, 0.9, r.range(1.5, 2.4), C.REED, u, u + 0.36, { lean: 0.15, fl: 0.8 }); }
  } else if (id === CROP.hyacinth) {
    for (let k = 0; k < 22; k++) { const u = (k % 3) * 0.33; card(-0.8 + (k % 5) * 0.4 + j(0.3), -0.85 + Math.floor(k / 5) * 0.4 + j(0.2), r() * TAU, 0.66, r.range(0.32, 0.50), C.HYACINTH, u, u + 0.33, { lean: 0.35, y: -0.06, fl: 0.1, ao: 0.3 }); }
    for (let k = 0; k < 7; k++) flat(k ? Math.cos(k * 1.05) * 0.62 : 0, r.range(0.13, 0.26), k ? Math.sin(k * 1.05) * 0.62 : 0, 1.15, C.HYACINTH_TOP, 0.3);
  } else if (id === CROP.litter) {
    // Leaves lie flat with a few curled up; slightly domed so the edge meets the ground.
    for (let k = 0; k < 6; k++) { const a = k * 1.26 + 0.4, x = k ? Math.cos(a) * 0.72 : 0, z = k ? Math.sin(a) * 0.72 : 0, s = r.range(1.25, 1.5), q = r() * TAU; o.set(x - Math.cos(q) * s / 2, 0.012 + k * 0.007, z - Math.sin(q) * s / 2); d.set(Math.cos(q), 0, Math.sin(q)); g.card(o, d, UP, s, s, C.LITTER, { normal, soft: 0.9, f0: 0, f1: 0 }); }
  } else { // grass, dry grass, weeds: loose tufts
    const layer = LOOK[id].row, H = LOOK[id].h, tufts = id === CROP.weed ? 14 : 34, wide = id === CROP.weed ? 0.25 : 0.2;
    for (let k = 0; k < tufts; k++) { const x = j(2.1), z = j(2.1), y0 = r() * TAU, s = r() < 0.4 ? r.range(0.8, 1.2) : r.range(0.45, 0.8); for (let q = 0; q < (s > 0.8 ? 2 : 1); q++) { const u = Math.floor(r() * (1 / wide)) * wide; card(x, z, y0 + q * 1.5, wide * 2 * s, H * s * 1.05, layer, u, u + wide, { lean: 0.15 * q, fl: 0.4, ao: 0.62, soft: 0.85 }); } }
  }
  return g.geometry();
}

/** Shared mid and far patches: rows of full-width cards; layer and height come from the crop id. */
function genericPatch(alongX, alongZ, tops) {
  const r = makeRng(777), g = new PlantGeo(), normal = (p, out) => out.set((r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3).normalize();
  // Slightly crooked on purpose: a lone patch must not look like a crate from above.
  const row = (k, n, base) => { const yaw = base + (r() - 0.5) * (base ? 0.9 : 0.16), t = ((k + 0.5) / n) * 2 - 1, c = Math.cos(base), s = Math.sin(base), cy = Math.cos(yaw), sy = Math.sin(yaw), flip = k % 2; g.card(V(s * t, 0, c * t), UP, V(sy, 0, cy), 2, 1, 0, { uv: flip ? [1, 0, 0, 1] : [0, 0, 1, 1], f1: 0.4, normal, soft: 0.75, shade: (p) => lerp(0.36, 1, clamp(p.y * 1.3, 0, 1)) }); };
  for (let k = 0; k < alongX; k++) row(k, alongX, 0);
  for (let k = 0; k < alongZ; k++) row(k, alongZ, Math.PI / 2);
  for (let k = 0; k < tops; k++) { const s = tops > 1 ? 1.25 : 2.1, q = tops > 1 ? 0.45 : 0, a = (k / tops) * TAU; g.card(V(Math.cos(a) * q - s / 2, 0.5, Math.sin(a) * q), V(1, 0, 0), UP, s, s, 1, { normal, soft: 0.8, f0: 0.3, f1: 0.3 }); }
  return g.geometry();
}

/** Middle-distance grass and weeds: scattered tufts, because rows read as a net when seen from a bank. */
function tuftPatch() {
  const r = makeRng(778), g = new PlantGeo(), normal = (p, out) => out.set((r() - 0.5) * 0.4, 1, (r() - 0.5) * 0.4).normalize();
  for (let k = 0; k < 13; k++) { const a = r() * TAU, s = r.range(0.7, 1.15), u = Math.floor(r() * 2) * 0.5, q = k * 2.4, d = Math.sqrt((k + 0.5) / 13) * 0.95; g.card(V(Math.cos(q) * d, 0, Math.sin(q) * d), V(Math.sin(a) * 0.12, 1, Math.cos(a) * 0.12).normalize(), V(Math.sin(a), 0, Math.cos(a)), 0.95 * s, s, 0, { uv: [u, 0, u + 0.5, 1], f1: 0.4, normal, soft: 0.8, shade: (p) => lerp(0.5, 1, clamp(p.y * 1.3, 0, 1)) }); }
  return g.geometry();
}

export function buildPatches() {
  const near = [];
  for (let id = 0; id < N; id++) near.push(closePatch(id));
  return { near, tufts: tuftPatch(), mid: genericPatch(5, 4, 4), far: genericPatch(3, 2, 1), count: N };
}

export function cropUniforms(q) {
  const a = [], b = [];
  for (const l of LOOK) { a.push(new THREE.Vector4(l.row, l.h, l.w, l.grass ? Math.max(1, q.grassDist) : q.cropDist)); b.push(new THREE.Vector4(l.top, l.topH, l.flex, l.dry)); }
  return { uCA: { value: a }, uCB: { value: b } };
}
export const cropLook = (id) => LOOK[id];

// ------------------------------------------------------------------ what grows where

/**
 * Fills out.data (GROUND_STRIDE floats per patch, grouped by 16 m block and
 * crop, each group in random order so any prefix is an even thinning) and
 * out.runs[block] = [crop, first, count, …]. Yields between rows.
 */
export function* groundCells(ctx, c, out, trees) {
  const { layout: L, terrain, q } = ctx, H = terrain.gridHeight, strip = openStrip(L, c), fr = 0.21, fc = Math.cos(fr), fs = Math.sin(fr);
  const nb = (c.x1 - c.x0) / BLOCK, lists = new Map(), fo = {}, ro = {}, rnd = makeRng((c.cx * 92821) ^ (c.cz * 68917) ^ 5);
  // Slow map questions are asked on an 8 m grid and reused.
  const G = 17, td = new Float32Array(G * G), pk = new Float32Array(G * G), pz = new Array(G * G);
  for (let j = 0; j < G; j++) { for (let i = 0; i < G; i++) { const x = c.x0 + i * 8, z = c.z0 + j * 8, p = L.padAt(x, z); td[j * G + i] = L.treeDensity(x, z); pk[j * G + i] = p.k; pz[j * G + i] = p.zone; } yield; }
  const add = (id, x, y, z, sx, sz, tint, yaw = fr) => {
    const bi = clamp(Math.floor((z - c.z0) / BLOCK), 0, nb - 1) * nb + clamp(Math.floor((x - c.x0) / BLOCK), 0, nb - 1), key = bi * 16 + id;
    let l = lists.get(key); if (!l) lists.set(key, (l = []));
    l.push([rnd(), x, y, z, sx, sz, yaw, tint]);
  };
  const grassy = q.grassDist > 0, us = [c.x0 * fc - c.z0 * fs, c.x1 * fc - c.z0 * fs, c.x0 * fc - c.z1 * fs, c.x1 * fc - c.z1 * fs], vs = [c.x0 * fs + c.z0 * fc, c.x1 * fs + c.z0 * fc, c.x0 * fs + c.z1 * fc, c.x1 * fs + c.z1 * fc];
  const crops = [];
  const iu0 = Math.floor(Math.min(...us) / PATCH), iu1 = Math.ceil(Math.max(...us) / PATCH), iv0 = Math.floor(Math.min(...vs) / PATCH), iv1 = Math.ceil(Math.max(...vs) / PATCH);
  const nearRoad = L.roads.some((r) => r.samples.some((p) => p.x > c.x0 - 24 && p.x < c.x1 + 24 && p.z > c.z0 - 24 && p.z < c.z1 + 24));
  for (let iv = iv0; iv <= iv1; iv++) {
    for (let iu = iu0; iu <= iu1; iu++) {
      const u = (iu + 0.5) * PATCH, v = (iv + 0.5) * PATCH, x = u * fc + v * fs, z = -u * fs + v * fc;
      if (x < c.x0 || x >= c.x1 || z < c.z0 || z >= c.z1) continue;
      const o = L.occAt(x, z), h0 = hash(iu, iv, 7), n1 = noise2(x * 0.09, z * 0.09, 51), n2 = noise2(x * 0.024, z * 0.024, 52), jx = (hash(iu, iv, 8) - 0.5) * 0.9, jz = (hash(iu, iv, 9) - 0.5) * 0.9, yaw = h0 * TAU;
      if (o & (OCC.LOT | OCC.RESERVED)) continue;
      const loose = (id) => { const px = x + jx, pz2 = z + jz; if (L.occAt(px, pz2) & (OCC.LOT | OCC.RESERVED)) return; add(id, px, H(px, pz2) - 0.02, pz2, (H(px + 0.9, pz2) - H(px - 0.9, pz2)) / 1.8, (H(px, pz2 + 0.9) - H(px, pz2 - 0.9)) / 1.8, hash(iu, iv, 10), yaw); };
      const tuft = (green) => (h0 * 7.13 % 1 < 0.17 ? CROP.weed : h0 * 3.7 % 1 < green ? CROP.grass : CROP.dry);
      if (o & OCC.WATER) {
        const wl = terrain.waterLevel(x, z), dep = wl - H(x, z), river = L.riverDist(x, z) < RIVER_HW + 12;
        if (dep > 0.04) {
          const thr = river ? 0.60 : 0.42;
          if (river && dep > 1.6) continue;
          if (n2 * 0.7 + n1 * 0.3 > thr - (dep < 0.5 ? 0.10 : 0)) add(CROP.hyacinth, x + jx * 0.4, wl + 0.02, z + jz * 0.4, 0, 0, hash(iu, iv, 10), yaw);
          else if (dep < 0.6 && h0 < 0.42 * smooth(0.25, 0.6, n1)) loose(CROP.reed);
        } else if (dep > -0.9 && L.isFree(x, z, 1.5, 1.5, 0, OCC.ROAD | OCC.LOT)) { if (h0 < 0.3 && n1 > 0.42) loose(CROP.reed); else if (grassy && dep < -0.22 && h0 < 0.62) loose(tuft(0.7)); }
        continue;
      }
      const gi = Math.min(G - 1, Math.round((z - c.z0) / 8)) * G + Math.min(G - 1, Math.round((x - c.x0) / 8)), K = pk[gi], open = strip(x, z), D = open > 0 ? 0 : open < 0 ? 0.8 : td[gi], zone = pz[gi];
      const r = nearRoad ? L.roadAt(x, z, ro) : null;
      if (o & (OCC.ROAD | OCC.RAIL)) {
        // Verge: thin tufts where the shoulder ends, never on the driving surface.
        if (!grassy || (o & OCC.RAIL) || !r || r.road.type.startsWith('city') || r.road.type === 'bazar' || r.edge < r.road.sh * 0.95 + 0.7 || L.bridgeAt(r.road, r.s)) continue;
        if (h0 < 0.5 + 0.5 * n1) loose(tuft(0.45));
        continue;
      }
      const hx = (H(x + 1, z) - H(x - 1, z)) / 2, hz = (H(x, z + 1) - H(x, z - 1)) / 2, slope = Math.hypot(hx, hz);
      if (r && r.edge < r.road.sh + 1.1) continue;
      const bank = r && !L.bridgeAt(r.road, r.s) && r.edge < r.road.sh + 9.5 && slope > 0.10;
      if (K > 0.4) {
        if (!grassy) continue;
        if (zone === 'village' ? h0 < smooth(0.42, 0.72, noise2(x * 0.06, z * 0.06, 41)) * 0.85 + (bank ? 0.4 : 0.04) : zone === 'bazar' ? h0 < 0.06 : zone === 'kiln' ? h0 < 0.05 : h0 < 0.05) loose(tuft(0.6));
        continue;
      }
      if (r && r.edge > r.road.sh + 4.5 && r.edge < r.road.sh + 11.5 && r.road.type !== 'highway' && slope < 0.34) {
        // Weed-choked ditch at the foot of the embankment where the first video starts.
        const side = r.lat > 0 ? 1 : -1, ditch = noise2(r.s * 0.011 + r.road.index * 13.7, side * 5.5, 57);
        if (r.road.id === 'bandh2' && side < 0 && r.s < 104 && ditch > 0.2) { add(CROP.hyacinth, x + jx * 0.3, H(x, z) + 0.01, z + jz * 0.3, hx, hz, hash(iu, iv, 10), yaw); continue; }
      }
      if (bank) { if (grassy && h0 < 0.97) loose(tuft(0.38)); continue; }
      if (D > 0.35) { if (grassy && h0 < 0.52 + 0.5 * n1) loose(tuft(0.62)); continue; }
      L.fieldAt(x, z, fo);
      if (fo.edge < 1.15) { if (grassy && h0 < 0.88) loose(tuft(0.6)); continue; }
      if (open > 0 && (td[gi] > 0.35 || fo.crop === 'fallow' || fo.crop === 'ploughed' || (open < 46 && fo.crop !== 'mustard'))) fo.crop = open < 48 ? 'maize' : open < 82 ? 'mustard' : fo.h < 0.5 ? 'paddy' : 'maize';
      const id = CROP[fo.crop];
      if (id === undefined) { if (grassy && fo.crop === 'fallow' && h0 < 0.16 + 0.2 * n1) loose(h0 * 5.3 % 1 < 0.6 ? CROP.dry : CROP.grass); continue; }
      // Bald and weedy places so no field is a perfect carpet.
      if (n1 + (h0 - 0.5) * 0.14 < 0.08 || h0 > 0.985) continue;
      const rowTurn = fo.id & 1 ? Math.PI / 2 : 0;
      crops.push([iu, iv, id, x, H(x, z) - 0.03, z, hx, hz, clamp(fo.h * 0.5 + n1 * 0.35 + hash(iu, iv, 10) * 0.25, 0, 0.999), fr + rowTurn + (hash(iu, iv, 11) < 0.5 ? Math.PI : 0)]);
    }
    if ((iv & 1) === 0) yield;
  }
  // A field is never just a scrap: patches with hardly any neighbours of their kind are left out.
  {
    const W = iu1 - iu0 + 3, map = new Uint8Array(W * (iv1 - iv0 + 3)), at = (u, v) => (v - iv0 + 1) * W + u - iu0 + 1;
    for (const p of crops) map[at(p[0], p[1])] = p[2] + 1;
    for (const p of crops) {
      let n = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if (map[at(p[0] + u, p[1] + v)] === p[2] + 1) n++;
      const rim = Math.min(p[3] - c.x0, c.x1 - p[3], p[5] - c.z0, c.z1 - p[5]) < 4;
      if (n > 5 || rim) add(p[2], p[3], p[4], p[5], p[6], p[7], p[8], p[9]);
    }
    yield;
  }
  // Fallen leaves and rank weeds round the feet of bamboo and the big trees.
  if (trees && grassy) for (let i = 0; i < trees.count; i++) {
    const x = trees.data[i * 12], z = trees.data[i * 12 + 2], s = trees.data[i * 12 + 3], sp = PLANTS[trees.variant[i]].sp, bam = sp === 'bamboo', big = sp === 'mango' || sp === 'koroi' || sp === 'mahogany';
    if (!bam && !big && sp !== 'banana') continue;
    const n = bam ? 9 : big ? 6 : 2, R = bam ? 2.0 * s : 1.9;
    for (let k = 0; k < n; k++) {
      const a = k * 2.4 + hash(i, k, 21) * 1.2, d = k ? R * (0.45 + 0.6 * hash(i, k, 22)) : 0, px = x + Math.cos(a) * d, pz2 = z + Math.sin(a) * d;
      if (px < c.x0 || px >= c.x1 || pz2 < c.z0 || pz2 >= c.z1 || !L.isFree(px, pz2, 1.6, 1.6, 0, OCC.LOT | OCC.WATER)) continue;
      const e = nearRoad ? L.roadAt(px, pz2, ro) : null; if (e && e.edge < 0.9) continue;
      const sx = (H(px + 0.9, pz2) - H(px - 0.9, pz2)) / 1.8, sz = (H(px, pz2 + 0.9) - H(px, pz2 - 0.9)) / 1.8;
      add(CROP.litter, px, H(px, pz2) + 0.005 + k * 0.004, pz2, sx, sz, hash(i, k, 23), a);
      if (k && hash(i, k, 24) < (bam ? 0.45 : 0.3) && !(e && e.edge < e.road.sh + 0.5)) add(hash(i, k, 25) < 0.5 ? CROP.weed : CROP.grass, px, H(px, pz2) - 0.02, pz2, sx, sz, hash(i, k, 26), a);
    }
    if ((i & 31) === 31) yield;
  }
  let total = 0;
  for (const l of lists.values()) total += l.length;
  const data = new Float32Array(total * GROUND_STRIDE), runs = Array.from({ length: nb * nb }, () => []);
  yield;
  let k = 0, done = 0;
  for (const key of [...lists.keys()].sort((a, b) => a - b)) {
    const l = lists.get(key).sort((a, b) => a[0] - b[0]), id = key % 16, first = k;
    for (const p of l) { const w = k * GROUND_STRIDE; data[w] = p[1]; data[w + 1] = p[2]; data[w + 2] = p[3]; data[w + 3] = id + (k - first + 0.5) / l.length * 0.98; data[w + 4] = p[4]; data[w + 5] = p[5]; data[w + 6] = p[6]; data[w + 7] = p[7]; k++; }
    runs[(key - id) / 16].push(id, first, l.length);
    if ((done += l.length) > 400) { done = 0; yield; }
  }
  out.data = data; out.runs = runs; out.blocks = nb;
}
export { BLOCK };
