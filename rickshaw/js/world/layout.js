// The map. Pure data and queries, no rendering: roads, river, settlements,
// building lots, fields and points of interest. Every other system reads this.
//
// Units are metres. x is east, z is south, y is up. Bangladesh drives on the
// LEFT. Along a road, `s` is distance from its start and `lat` is the sideways
// offset, positive to the RIGHT of the direction of increasing s.

import { clamp, clamp01, lerp, smooth, hash, makeRng, noise2, fbm2, SpatialHash, TAU } from '../core/util.js';

export const WORLD = 4096;           // side of the square map
export const HALF = WORLD / 2;
export const CELL = 2;               // height grid spacing
export const GRID = WORLD / CELL + 1;
export const WATER_Y = -1.5;         // river surface

// Road types. hw = half width of the driving surface, sh = shoulder width.
export const ROAD = {
  highway: { hw: 5.6, sh: 2.2, raise: 1.7, surface: 'asphalt', speed: 22, priority: 6 },
  city:    { hw: 7.0, sh: 0.4, raise: 1.7, surface: 'asphalt', speed: 11, priority: 7 },
  cityst:  { hw: 4.6, sh: 0.4, raise: 1.7, surface: 'asphalt', speed: 9, priority: 5 },
  bazar:   { hw: 4.6, sh: 1.4, raise: 1.7, surface: 'asphalt', speed: 5, priority: 5 },
  bandh:   { hw: 3.6, sh: 1.7, raise: 1.7, surface: 'asphalt', speed: 13, priority: 4 },
  rural:   { hw: 3.5, sh: 1.6, raise: 1.7, surface: 'asphalt', speed: 14, priority: 4 },
  dirt:    { hw: 3.3, sh: 1.5, raise: 1.7, surface: 'dirt', speed: 8, priority: 2 },
};

const NODES = {
  westEdge: [-2010, -620], bazar: [-450, -760], bazarS: [-400, -480], bandhJ: [-230, -40],
  bridgeE: [470, 60], bashbagan: [820, 300], southE: [1050, 640], southM: [640, 960],
  ghat: [-250, 950], southW: [-560, 900], west: [-1150, 60], kiln: [-1060, 600],
  north: [200, -1500], eastJ: [1600, -900], eastEdge: [2010, -960], eastV: [1500, 150],
};
const CX = [880, 990, 1100, 1210, 1320], CZ = [-1120, -1010, -900, -790, -680];
for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) NODES[`c${i}${j}`] = [CX[i], CZ[j]];

const ROADS = [
  ['hwyWest', 'highway', 'westEdge', 'bazar', [[-1400, -560], [-900, -640]]],
  ['hwyMid', 'highway', 'bazar', 'c02', [[0, -800], [420, -772], [640, -840]]],
  ['hwyEast', 'highway', 'c42', 'eastJ', [[1460, -896]]],
  ['hwyEdge', 'highway', 'eastJ', 'eastEdge', [[1800, -920]]],
  ['bazarSt', 'bazar', 'bazar', 'bazarS', [[-434, -620]]],
  ['bandh1', 'bandh', 'bazarS', 'bandhJ', [[-370, -320], [-310, -170]]],
  ['bandh2', 'bandh', 'bandhJ', 'bridgeE', [[-90, 50], [120, 72], [305, 62]]],
  ['village1', 'dirt', 'bridgeE', 'bashbagan', [[600, 90], [720, 190]]],
  ['village2', 'dirt', 'bashbagan', 'southE', [[1000, 440]]],
  ['south1', 'bandh', 'southE', 'southM', [[900, 860]]],
  ['south2', 'bandh', 'southM', 'ghat', [[300, 980], [127, 968], [-60, 965]]],
  ['south3', 'bandh', 'ghat', 'southW', [[-420, 930]]],
  ['cityS', 'rural', 'c24', 'bashbagan', [[1120, -400], [1090, -100], [960, 140]]],
  ['west1', 'rural', 'bazarS', 'west', [[-560, -430], [-760, -360], [-1000, -160]]],
  ['west2', 'dirt', 'west', 'kiln', [[-1200, 300]]],
  ['west3', 'dirt', 'kiln', 'southW', [[-850, 780]]],
  ['link', 'dirt', 'bandhJ', 'southW', [[-330, 180], [-480, 480], [-520, 700]]],
  ['north1', 'rural', 'c20', 'north', [[1040, -1350], [760, -1540], [556, -1545]]],
  ['north2', 'rural', 'north', 'bazar', [[-150, -1440], [-380, -1180], [-470, -960]]],
  ['east1', 'highway', 'eastJ', 'eastV', [[1690, -600], [1620, -200]]],
  ['east2', 'bandh', 'eastV', 'southE', [[1400, 400], [1240, 580]]],
];
for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
  if (i < 4) ROADS.push([`x${i}${j}`, j === 2 ? 'city' : 'cityst', `c${i}${j}`, `c${i + 1}${j}`, []]);
  if (j < 4) ROADS.push([`z${i}${j}`, i === 2 ? 'city' : 'cityst', `c${i}${j}`, `c${i}${j + 1}`, []]);
}

const RIVER = [[600, -2100], [556, -1545], [520, -1200], [480, -775], [400, -300], [305, 62], [240, 420], [127, 968], [20, 1500], [-60, 2100]];
export const RIVER_HW = 34;
export const RAIL_X = -640;

const PONDS = [
  { x: 745, z: 330, rx: 30, rz: 20, rot: 0.3 }, { x: 905, z: 470, rx: 26, rz: 17, rot: -0.4 },
  { x: -120, z: 128, rx: 25, rz: 16, rot: 0.2 }, { x: -1235, z: 80, rx: 28, rz: 20, rot: 1.1 },
  { x: 215, z: -1420, rx: 34, rz: 22, rot: 0.1 }, { x: 660, z: 1040, rx: 30, rz: 20, rot: -0.2 },
  { x: -300, z: 1030, rx: 28, rz: 18, rot: 0.5 }, { x: 1590, z: 240, rx: 30, rz: 22, rot: 0.8 },
  { x: -260, z: -530, rx: 34, rz: 24, rot: 0.1 }, { x: -760, z: 1000, rx: 30, rz: 20, rot: 0 },
];

// Raised ground under settlements.
const PADS = [
  { x: 1100, z: -900, rx: 285, rz: 285, box: true, zone: 'city' },
  { x: -440, z: -640, rx: 175, rz: 215, box: true, zone: 'bazar' },
  { x: 800, z: 300, rx: 190, rz: 170, zone: 'village' },
  { x: 990, z: 470, rx: 120, rz: 120, zone: 'village' },
  { x: 1050, z: 660, rx: 110, rz: 90, zone: 'village' },
  { x: 640, z: 985, rx: 150, rz: 110, zone: 'village' },
  { x: -270, z: 965, rx: 160, rz: 110, zone: 'village' },
  { x: -590, z: 910, rx: 90, rz: 80, zone: 'village' },
  { x: -1170, z: 80, rx: 170, rz: 150, zone: 'village' },
  { x: -1060, z: 640, rx: 130, rz: 110, zone: 'kiln' },
  { x: 180, z: -1480, rx: 200, rz: 110, zone: 'village' },
  { x: 1520, z: 180, rx: 150, rz: 130, zone: 'village' },
  { x: 540, z: 80, rx: 110, rz: 70, zone: 'village' },
];

/** Points of interest: mission stops, map labels and loading text. */
const POIS = [
  { id: 'bandhpara', en: 'Bandhpara', bn: 'বাঁধপাড়া', road: 'bandh2', s: 60 },
  { id: 'bazar', en: 'Sonapur Bazar', bn: 'সোনাপুর বাজার', road: 'bazarSt', s: 150 },
  { id: 'busstand', en: 'Bus stand', bn: 'বাস স্ট্যান্ড', road: 'hwyMid', s: 90 },
  { id: 'setu', en: 'Lal Setu (red bridge)', bn: 'লাল সেতু', road: 'bandh2', s: 420 },
  { id: 'bashbagan', en: 'Bashbagan', bn: 'বাঁশবাগান', road: 'village2', s: 20 },
  { id: 'shapla', en: 'Shapla Chattar', bn: 'শাপলা চত্বর', road: 'x12', s: 70 },
  { id: 'newmarket', en: 'New Market', bn: 'নিউ মার্কেট', road: 'x23', s: 55 },
  { id: 'college', en: 'College Road', bn: 'কলেজ রোড', road: 'z30', s: 55 },
  { id: 'hospital', en: 'Hospital', bn: 'হাসপাতাল', road: 'x31', s: 55 },
  { id: 'kiln', en: 'Brickfield', bn: 'ইটভাটা', road: 'west2', s: 480 },
  { id: 'ghat', en: 'River ghat', bn: 'খেয়া ঘাট', road: 'south2', s: 720 },
  { id: 'southpara', en: 'Dakshinpara', bn: 'দক্ষিণপাড়া', road: 'south2', s: 40 },
  { id: 'uttarpara', en: 'Uttarpara', bn: 'উত্তরপাড়া', road: 'north2', s: 40 },
  { id: 'poshchim', en: 'Poshchimpara', bn: 'পশ্চিমপাড়া', road: 'west2', s: 40 },
  { id: 'purbo', en: 'Purbopara', bn: 'পূর্বপাড়া', road: 'east2', s: 50 },
  { id: 'garageBazar', en: 'Garage, bazar', bn: 'গ্যারেজ', road: 'bazarSt', s: 255, garage: true },
  { id: 'garageCity', en: 'Garage, city', bn: 'গ্যারেজ', road: 'x33', s: 40, garage: true },
  { id: 'garageVillage', en: 'Garage, village', bn: 'গ্যারেজ', road: 'village1', s: 260, garage: true },
];

export const OCC = { ROAD: 1, WATER: 2, LOT: 4, RESERVED: 8, RAIL: 16, PAD: 32 };

function catmull(points, step) {
  // Centripetal Catmull-Rom, resampled at an even spacing.
  const p = points.map(([x, z]) => ({ x, z }));
  const first = { x: 2 * p[0].x - p[1].x, z: 2 * p[0].z - p[1].z };
  const n = p.length;
  const last = { x: 2 * p[n - 1].x - p[n - 2].x, z: 2 * p[n - 1].z - p[n - 2].z };
  const q = [first, ...p, last];
  const dense = [];
  for (let i = 1; i < q.length - 2; i++) {
    const [a, b, c, d] = [q[i - 1], q[i], q[i + 1], q[i + 2]];
    const t0 = 0, t1 = t0 + Math.sqrt(Math.hypot(b.x - a.x, b.z - a.z)) || 1;
    const t2 = t1 + Math.sqrt(Math.hypot(c.x - b.x, c.z - b.z)), t3 = t2 + Math.sqrt(Math.hypot(d.x - c.x, d.z - c.z)) || t2 + 1;
    const segs = Math.max(4, Math.ceil(Math.hypot(c.x - b.x, c.z - b.z) / 1.5));
    for (let k = 0; k < segs; k++) {
      const t = lerp(t1, t2, k / segs);
      const f = (u, v, ta, tb) => (tb === ta ? u : ((tb - t) * u + (t - ta) * v) / (tb - ta));
      const g = (key) => {
        const A1 = f(a[key], b[key], t0, t1), A2 = f(b[key], c[key], t1, t2), A3 = f(c[key], d[key], t2, t3);
        return f(f(A1, A2, t0, t2), f(A2, A3, t1, t3), t1, t2);
      };
      dense.push({ x: g('x'), z: g('z') });
    }
  }
  dense.push(p[n - 1]);
  let len = 0;
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push((len += Math.hypot(dense[i].x - dense[i - 1].x, dense[i].z - dense[i - 1].z)));
  const count = Math.max(2, Math.round(len / step)) + 1, out = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const s = (len * i) / (count - 1);
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const t = cum[j + 1] > cum[j] ? (s - cum[j]) / (cum[j + 1] - cum[j]) : 0;
    out.push({ s, x: lerp(dense[j].x, dense[j + 1].x, t), z: lerp(dense[j].z, dense[j + 1].z, t) });
  }
  return { samples: out, length: len };
}

export function createLayout() {
  const L = { WORLD, HALF, CELL, GRID, WATER_Y, ROAD, OCC, RAIL_X, ponds: PONDS, pads: PADS, seed: 1971 };

  // ---------------------------------------------------------------- river
  const river = catmull(RIVER, 8).samples;
  L.river = { samples: river, hw: RIVER_HW };
  const riverHash = new Map();
  river.forEach((p) => {
    const k = Math.floor(p.z / 32);
    if (!riverHash.has(k)) riverHash.set(k, []);
    riverHash.get(k).push(p);
  });
  /** Distance from the river's centre line (large when far away). */
  L.riverDist = (x, z) => {
    const k = Math.floor(z / 32);
    let best = 1e9;
    for (let d = -3; d <= 3; d++) {
      const arr = riverHash.get(k + d);
      if (arr) for (const p of arr) { const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < best) best = q; }
    }
    if (best < 1e9) return Math.sqrt(best);
    return 1e9;
  };

  // The gentle large-scale lie of the land, flat beside the river.
  const lowW = 129, low = new Float32Array(lowW * lowW);
  for (let j = 0; j < lowW; j++) for (let i = 0; i < lowW; i++) {
    const x = -HALF + (i * WORLD) / (lowW - 1), z = -HALF + (j * WORLD) / (lowW - 1);
    const rx = riverXAt(z);
    low[j * lowW + i] = (fbm2(x / 620 + 9, z / 620 + 4, 2, 5) - 0.5) * 7.5 * smooth(70, 420, Math.abs(x - rx));
  }
  function riverXAt(z) {
    let i = 0;
    while (i < river.length - 2 && river[i + 1].z < z) i++;
    const a = river[i], b = river[i + 1];
    return lerp(a.x, b.x, clamp01((z - a.z) / (b.z - a.z || 1)));
  }
  /** Large-scale ground level that roads and settlements are measured from. */
  L.lowland = (x, z) => {
    const u = clamp(((x + HALF) / WORLD) * (lowW - 1), 0, lowW - 1.001), v = clamp(((z + HALF) / WORLD) * (lowW - 1), 0, lowW - 1.001);
    const i = Math.floor(u), j = Math.floor(v);
    let fx = u - i, fz = v - j;
    fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
    const o = j * lowW + i;
    return lerp(lerp(low[o], low[o + 1], fx), lerp(low[o + lowW], low[o + lowW + 1], fx), fz);
  };

  // ---------------------------------------------------------------- roads
  const nodes = {};
  for (const id in NODES) nodes[id] = { id, x: NODES[id][0], z: NODES[id][1], roads: [] };
  const roads = [], byId = {};
  for (const [id, type, from, to, mid] of ROADS) {
    const { samples, length } = catmull([NODES[from], ...mid, NODES[to]], 4);
    const def = ROAD[type];
    const road = { id, type, from, to, samples, length, hw: def.hw, sh: def.sh, surface: def.surface, speed: def.speed, priority: def.priority, bridges: [], bumps: [], index: roads.length };
    for (let i = 0; i < samples.length; i++) {
      const a = samples[Math.max(0, i - 1)], b = samples[Math.min(samples.length - 1, i + 1)];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      samples[i].tx = (b.x - a.x) / l; samples[i].tz = (b.z - a.z) / l;
      samples[i].y = L.lowland(samples[i].x, samples[i].z) + def.raise;
    }
    // Bridges wherever a road crosses the river.
    let run = null;
    const cross = [];
    samples.forEach((p) => {
      const wet = L.riverDist(p.x, p.z) < RIVER_HW + 14;
      if (wet && !run) run = { s0: p.s, s1: p.s };
      else if (wet) run.s1 = p.s;
      else if (run) { cross.push(run); run = null; }
    });
    for (const c of cross) {
      const bridge = { road: id, s0: c.s0, s1: c.s1, rise: type === 'highway' ? 5 : 4.6, style: type === 'highway' ? 'girder' : 'redrail' };
      road.bridges.push(bridge);
      const mid = (c.s0 + c.s1) / 2, half = (c.s1 - c.s0) / 2, app = 95;
      for (const p of samples) {
        const d = Math.abs(p.s - mid);
        let k = 0;
        if (d < half) k = 1 - 0.16 * (d / half) ** 2;
        else if (d < half + app) k = 0.84 * (1 - smooth(half - 25, half + app, d)) / (1 - smooth(half - 25, half + app, half));
        p.y += bridge.rise * k;
      }
    }
    roads.push(road); byId[id] = road;
    nodes[from].roads.push(road); nodes[to].roads.push(road);
  }
  L.roads = roads; L.road = byId; L.nodes = nodes;
  L.bridges = roads.flatMap((r) => r.bridges);
  L.roundabout = { x: 1100, z: -900, r: 8, R: 19 };

  // Speed breakers at settlement entries.
  const bump = (road, s, h = 0.11, len = 2.2) => byId[road].bumps.push({ s, h, len });
  bump('bandh2', 24); bump('bandh1', byId.bandh1.length - 26); bump('bazarSt', 18, 0.09); bump('bazarSt', byId.bazarSt.length - 14, 0.09);
  bump('hwyMid', 60); bump('hwyWest', byId.hwyWest.length - 70); bump('cityS', 120); bump('west1', byId.west1.length - 60);
  bump('north1', byId.north1.length - 80); bump('north2', 90); bump('south2', 60); bump('south3', 40); bump('east2', 70); bump('hwyEast', 40);

  // Road lookup grid.
  const RC = 16, RW = WORLD / RC;
  const roadCells = new Array(RW * RW);
  for (const road of roads) {
    const reach = road.hw + road.sh + 12;
    road.samples.forEach((p, i) => {
      for (let cx = Math.floor((p.x - reach + HALF) / RC); cx <= Math.floor((p.x + reach + HALF) / RC); cx++)
        for (let cz = Math.floor((p.z - reach + HALF) / RC); cz <= Math.floor((p.z + reach + HALF) / RC); cz++) {
          if (cx < 0 || cz < 0 || cx >= RW || cz >= RW) continue;
          const k = cz * RW + cx;
          (roadCells[k] ||= []).push(road, i);
        }
    });
  }
  const project = (road, i, x, z, out) => {
    // Nearest point on the two segments that touch sample i.
    let best = 1e9;
    const S = road.samples;
    for (let k = i - 1; k <= i; k++) {
      if (k < 0 || k >= S.length - 1) continue;
      const a = S[k], b = S[k + 1], dx = b.x - a.x, dz = b.z - a.z;
      const t = clamp01(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz));
      const px = a.x + dx * t, pz = a.z + dz * t, d = (x - px) ** 2 + (z - pz) ** 2;
      if (d < best) {
        best = d;
        const l = Math.hypot(dx, dz);
        out.s = lerp(a.s, b.s, t); out.y = lerp(a.y, b.y, t);
        out.tx = dx / l; out.tz = dz / l;
        out.lat = (x - px) * -out.tz + (z - pz) * out.tx;
        out.dist = Math.sqrt(d); out.px = px; out.pz = pz;
      }
    }
    return best;
  };
  const tmp = {};
  /**
   * The road at or beside a point, or null when none is within a few metres.
   * Returns { road, s, lat, y, tx, tz, dist, edge } where edge < 0 is on the
   * driving surface. Pass `out` to avoid allocating.
   */
  L.roadAt = (x, z, out = {}) => {
    const cx = Math.floor((x + HALF) / RC), cz = Math.floor((z + HALF) / RC);
    if (cx < 0 || cz < 0 || cx >= RW || cz >= RW) return null;
    const cell = roadCells[cz * RW + cx];
    if (!cell) return null;
    let found = false, bestEdge = 1e9;
    for (let k = 0; k < cell.length; k += 2) {
      const road = cell[k], i = cell[k + 1], S = road.samples[i];
      if ((S.x - x) ** 2 + (S.z - z) ** 2 > 625) continue;
      project(road, i, x, z, tmp);
      const edge = tmp.dist - road.hw - road.priority * 0.01;
      if (edge < bestEdge) {
        bestEdge = edge; found = true;
        out.road = road; out.s = tmp.s; out.lat = tmp.lat; out.y = tmp.y; out.tx = tmp.tx; out.tz = tmp.tz; out.dist = tmp.dist; out.edge = tmp.dist - road.hw;
      }
    }
    return found ? out : null;
  };
  /** Nearest road at any distance (slow: UI and missions only). */
  L.nearestRoad = (x, z, filter) => {
    let best = null, bd = 1e18;
    for (const road of roads) {
      if (filter && !filter(road)) continue;
      for (const p of road.samples) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = { road, s: p.s, x: p.x, z: p.z, dist: 0 }; } }
    }
    if (best) best.dist = Math.sqrt(bd);
    return best;
  };
  /**
   * Position on a road: { x, y, z, tx, tz, rot } at distance s, offset sideways
   * by lat. rot is the rotation.y that turns local +Z to face along the road.
   */
  L.along = (roadId, s, lat = 0, out = {}) => {
    const road = typeof roadId === 'string' ? byId[roadId] : roadId, S = road.samples;
    s = clamp(s, 0, road.length);
    const f = (s / road.length) * (S.length - 1), i = Math.min(S.length - 2, Math.floor(f)), t = f - i, a = S[i], b = S[i + 1];
    let tx = lerp(a.tx, b.tx, t), tz = lerp(a.tz, b.tz, t);
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    out.x = lerp(a.x, b.x, t) - tz * lat; out.z = lerp(a.z, b.z, t) + tx * lat; out.y = lerp(a.y, b.y, t);
    out.tx = tx; out.tz = tz; out.rot = Math.atan2(tx, tz); out.road = road; out.s = s;
    return out;
  };
  L.bridgeAt = (road, s) => { for (const b of road.bridges) if (s >= b.s0 && s <= b.s1) return b; return null; };

  // Shortest way between two road positions, for GPS and traffic.
  L.route = (fromRoad, fromS, toRoad, toS) => {
    const A = typeof fromRoad === 'string' ? byId[fromRoad] : fromRoad, B = typeof toRoad === 'string' ? byId[toRoad] : toRoad;
    const seg = (road, s0, s1) => {
      const n = Math.max(1, Math.round(Math.abs(s1 - s0) / 8)), o = [];
      for (let i = 0; i <= n; i++) { const p = L.along(road, lerp(s0, s1, i / n)); o.push({ x: p.x, y: p.y, z: p.z, road, s: p.s }); }
      return o;
    };
    if (A === B) return { points: seg(A, fromS, toS), length: Math.abs(toS - fromS) };
    const dist = {}, prev = {}, open = new Set();
    dist[A.from] = fromS; dist[A.to] = A.length - fromS; open.add(A.from); open.add(A.to);
    while (open.size) {
      let u = null;
      for (const n of open) if (u === null || dist[n] < dist[u]) u = n;
      open.delete(u);
      for (const r of nodes[u].roads) {
        const v = r.from === u ? r.to : r.from, d = dist[u] + r.length;
        if (dist[v] === undefined || d < dist[v]) { dist[v] = d; prev[v] = { node: u, road: r }; open.add(v); }
      }
    }
    const viaFrom = dist[B.from] + toS, viaTo = dist[B.to] + B.length - toS;
    let n = viaFrom < viaTo ? B.from : B.to;
    const parts = [seg(B, viaFrom < viaTo ? 0 : B.length, toS)];
    let guard = 0;
    while (prev[n] && guard++ < 100) {
      const { node, road } = prev[n];
      parts.unshift(road.from === node ? seg(road, 0, road.length) : seg(road, road.length, 0));
      n = node;
    }
    parts.unshift(seg(A, fromS, n === A.from ? 0 : A.length));
    return { points: parts.flat(), length: Math.min(viaFrom, viaTo) };
  };

  // ---------------------------------------------------------------- occupancy
  const occ = new Uint8Array(GRID * GRID);
  L.occ = occ;
  const gi = (v) => Math.round((v + HALF) / CELL);
  const stampDisc = (x, z, r, flag) => {
    const i0 = Math.max(0, gi(x - r)), i1 = Math.min(GRID - 1, gi(x + r)), j0 = Math.max(0, gi(z - r)), j1 = Math.min(GRID - 1, gi(z + r));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = i * CELL - HALF - x, dz = j * CELL - HALF - z;
      if (dx * dx + dz * dz <= r * r) occ[j * GRID + i] |= flag;
    }
  };
  const stampBox = (x, z, w, d, rot, flag, test) => {
    const c = Math.cos(rot), s = Math.sin(rot), r = Math.hypot(w, d) / 2;
    const i0 = Math.max(0, gi(x - r)), i1 = Math.min(GRID - 1, gi(x + r)), j0 = Math.max(0, gi(z - r)), j1 = Math.min(GRID - 1, gi(z + r));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = i * CELL - HALF - x, dz = j * CELL - HALF - z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) <= w / 2 && Math.abs(lz) <= d / 2) {
        if (test) { if (occ[j * GRID + i] & test) return false; } else occ[j * GRID + i] |= flag;
      }
    }
    return true;
  };
  for (const r of roads) for (const p of r.samples) stampDisc(p.x, p.z, r.hw + r.sh + 0.6, OCC.ROAD);
  for (const p of river) stampDisc(p.x, p.z, RIVER_HW + 12, OCC.WATER);
  for (const p of PONDS) stampDisc(p.x, p.z, Math.max(p.rx, p.rz) + 3, OCC.WATER);
  for (let z = -HALF; z <= HALF; z += 3) stampDisc(RAIL_X, z, 5, OCC.RAIL);
  /** Marks ground as used so vegetation and later props keep off it. */
  L.reserve = (x, z, w, d, rot = 0) => stampBox(x, z, w, d, rot, OCC.RESERVED);
  /** True when the box is clear of everything in `mask` (default: anything). */
  L.isFree = (x, z, w, d = w, rot = 0, mask = 31) => stampBox(x, z, w, d, rot, 0, mask);
  L.occAt = (x, z) => { const i = gi(x), j = gi(z); return i < 0 || j < 0 || i >= GRID || j >= GRID ? OCC.WATER : occ[j * GRID + i]; };

  // ---------------------------------------------------------------- lots
  const lots = [];
  const lotHash = new SpatialHash(64);
  const addLot = (o) => {
    const lot = { id: lots.length, seed: Math.floor(hash(lots.length, 77) * 1e9), ...o };
    lots.push(lot);
    stampBox(lot.x, lot.z, lot.w, lot.d, lot.rot, OCC.LOT);
    const r = Math.hypot(lot.w, lot.d) / 2;
    lotHash.insert(lot, lot.x - r, lot.z - r, lot.x + r, lot.z + r);
    return lot;
  };
  /** A lot beside a road. gap = space between road edge and the lot's front. */
  const sideLot = (roadId, s, side, w, d, gap, o) => {
    const road = byId[roadId], lat = side * (road.hw + gap + d / 2), p = L.along(road, s, lat);
    // Local +Z (the front) faces the road.
    const rot = Math.atan2(p.tz * side, -p.tx * side);
    if (!stampBox(p.x, p.z, w + 0.4, d + 0.4, rot, 0, 31)) return null;
    return addLot({ x: p.x, z: p.z, w, d, rot, road: roadId, s, side, ...o });
  };
  const rng = makeRng(L.seed);

  // Landmarks first, so ordinary buildings fill in around them.
  sideLot('bazarSt', 118, 1, 24, 26, 5, { zone: 'bazar', kind: 'haatgate' });
  const haat = { x: -520, z: -600, w: 78, d: 96, rot: 0 };
  L.haat = haat;
  L.reserve(haat.x, haat.z, haat.w, haat.d, 0);
  for (let r = 0; r < 7; r++) for (let c = 0; c < 9; c++) {
    if (r === 3) continue; // wide middle aisle
    const x = haat.x - haat.w / 2 + 6 + c * 8.2 + (c > 4 ? 0.6 : 0), z = haat.z - haat.d / 2 + 8 + r * 13.2;
    if (rng() < 0.08) continue;
    const lot = { id: lots.length, seed: Math.floor(rng() * 1e9), x, z, w: 4.6, d: 4, rot: r % 2 ? 0 : Math.PI, zone: 'bazar', kind: 'stall', haat: true };
    lots.push(lot);
    lotHash.insert(lot, x - 3, z - 3, x + 3, z + 3);
  }
  sideLot('bazarSt', 210, -1, 26, 30, 4, { zone: 'bazar', kind: 'mosque' });
  sideLot('bazarSt', 255, 1, 12, 11, 4, { zone: 'bazar', kind: 'garage' });
  sideLot('hwyMid', 92, -1, 46, 26, 6, { zone: 'bazar', kind: 'busstand' });
  sideLot('hwyMid', 330, 1, 34, 24, 7, { zone: 'bazar', kind: 'pump' });
  sideLot('x33', 40, 1, 12, 14, 3, { zone: 'city', kind: 'garage' });
  sideLot('x23', 55, -1, 62, 34, 4, { zone: 'city', kind: 'market' });
  sideLot('z30', 55, 1, 60, 32, 5, { zone: 'city', kind: 'college' });
  sideLot('x31', 55, 1, 56, 30, 5, { zone: 'city', kind: 'hospital' });
  sideLot('x02', 55, -1, 40, 32, 4, { zone: 'city', kind: 'mosque' });
  sideLot('z23', 60, -1, 44, 30, 4, { zone: 'city', kind: 'cinema' });
  sideLot('village1', 262, 1, 11, 9, 3.5, { zone: 'village', kind: 'garage' });
  sideLot('west2', 485, -1, 64, 40, 14, { zone: 'kiln', kind: 'kiln' });
  sideLot('bandh1', 330, 1, 44, 20, 9, { zone: 'village', kind: 'school' });
  sideLot('village2', 90, 1, 20, 22, 6, { zone: 'village', kind: 'mosque' });
  sideLot('south2', 60, 1, 18, 20, 6, { zone: 'village', kind: 'mosque' });
  sideLot('north2', 60, -1, 20, 22, 6, { zone: 'village', kind: 'mosque' });

  // Rows of shops and buildings that front a street.
  const frontage = (roadId, s0, s1, side, o) => {
    let s = s0;
    while (s < s1) {
      const w = rng.range(o.w[0], o.w[1]);
      if (s + w > s1) break;
      if (rng() < (o.skip || 0)) { s += rng.range(3, 9); continue; }
      const d = rng.range(o.d[0], o.d[1]);
      sideLot(roadId, s + w / 2, side, w, d, o.gap + rng() * (o.jitter || 0), { zone: o.zone, kind: typeof o.kind === 'string' ? o.kind : rng.weighted(o.kind) });
      s += w + rng.range(o.space[0], o.space[1]);
    }
  };
  const shopRow = { w: [3.6, 5.6], d: [6, 8.5], space: [0.1, 0.35], gap: 2.6, jitter: 0.5, zone: 'bazar', kind: { shop: 7, teastall: 1.3, shop2: 3 }, skip: 0.03 };
  frontage('bazarSt', 14, byId.bazarSt.length - 6, 1, shopRow);
  frontage('bazarSt', 14, byId.bazarSt.length - 6, -1, shopRow);
  const hwyRow = { ...shopRow, gap: 5.2, jitter: 1.2, skip: 0.1 };
  frontage('hwyMid', 14, 300, 1, hwyRow); frontage('hwyMid', 14, 300, -1, hwyRow);
  frontage('hwyWest', byId.hwyWest.length - 240, byId.hwyWest.length - 14, 1, hwyRow);
  frontage('hwyWest', byId.hwyWest.length - 240, byId.hwyWest.length - 14, -1, hwyRow);
  frontage('north2', byId.north2.length - 130, byId.north2.length - 14, 1, hwyRow);
  frontage('north2', byId.north2.length - 130, byId.north2.length - 14, -1, hwyRow);
  frontage('bandh1', 8, 90, 1, { ...hwyRow, skip: 0.3 }); frontage('bandh1', 8, 90, -1, { ...hwyRow, skip: 0.35 });
  frontage('west1', 8, 110, 1, { ...hwyRow, skip: 0.3 }); frontage('west1', 8, 110, -1, { ...hwyRow, skip: 0.4 });

  for (const r of roads) {
    if (r.type !== 'city' && r.type !== 'cityst') continue;
    const major = r.type === 'city', m = 12;
    for (const side of [-1, 1]) frontage(r.id, m, r.length - m, side, { w: major ? [13, 24] : [9, 17], d: major ? [17, 26] : [13, 20], space: [0.2, 1.8], gap: major ? 3.6 : 2.4, zone: 'city', kind: major ? { tower: 5, mid: 4 } : { mid: 5, low: 4, tower: 0.8 }, skip: 0.03 });
  }

  // Homesteads strung along the country roads, thicker inside villages.
  const homes = { tinhouse: 6, tinshed: 2.2, brickhouse: 2, mudhouse: 1.1, teastall: 0.8 };
  const strip = (roadId, s0, s1, side, density, kinds = homes) => {
    let s = s0;
    while (s < s1) {
      if (rng() < density) {
        const w = rng.range(8, 14), d = rng.range(6, 9);
        sideLot(roadId, s + w / 2, side, w, d, rng.range(3.4, 9), { zone: 'village', kind: rng.weighted(kinds) });
        s += w + rng.range(2, 9);
      } else s += rng.range(8, 20);
    }
  };
  strip('bandh1', 100, 520, -1, 0.35); strip('bandh1', 100, 520, 1, 0.3);
  strip('bandh2', 10, 330, 1, 0.75); strip('bandh2', 40, 180, -1, 0.35);
  strip('village1', 10, 420, 1, 0.7); strip('village1', 10, 420, -1, 0.65);
  strip('village2', 10, 420, 1, 0.8); strip('village2', 10, 420, -1, 0.75);
  strip('south1', 0, 90, 1, 0.8); strip('south1', 0, 90, -1, 0.7); strip('south1', 420, 520, 1, 0.8);
  strip('south2', 0, 170, 1, 0.8); strip('south2', 0, 170, -1, 0.7); strip('south2', 700, 890, 1, 0.7); strip('south2', 700, 890, -1, 0.7);
  strip('south3', 0, 320, 1, 0.55); strip('south3', 0, 320, -1, 0.5);
  strip('cityS', 90, 1000, 1, 0.22); strip('cityS', 90, 1000, -1, 0.22); strip('cityS', 860, 1040, 1, 0.8);
  strip('west1', 120, 900, 1, 0.25); strip('west1', 120, 900, -1, 0.25);
  strip('west2', 0, 180, 1, 0.8); strip('west2', 0, 180, -1, 0.8); strip('west3', 40, 560, 1, 0.2);
  strip('link', 0, 130, 1, 0.6); strip('link', 0, 130, -1, 0.6); strip('link', 300, 980, 1, 0.18); strip('link', 820, 980, -1, 0.6);
  strip('north1', byId.north1.length - 240, byId.north1.length - 10, 1, 0.75); strip('north1', byId.north1.length - 240, byId.north1.length - 10, -1, 0.7);
  strip('north2', 10, 260, 1, 0.75); strip('north2', 10, 260, -1, 0.75); strip('north2', 300, 700, 1, 0.2);
  strip('east1', byId.east1.length - 180, byId.east1.length - 10, 1, 0.7); strip('east1', 60, 800, -1, 0.15);
  strip('east2', 10, 200, 1, 0.8); strip('east2', 10, 200, -1, 0.75); strip('hwyMid', 420, 900, -1, 0.15); strip('hwyWest', 200, 1200, 1, 0.12);

  // Houses set back from the road inside villages, facing shared yards.
  for (const pad of PADS) {
    if (pad.zone !== 'village') continue;
    const n = Math.round((pad.rx * pad.rz) / 900);
    for (let k = 0; k < n; k++) {
      const a = rng() * TAU, q = Math.sqrt(rng()) * 0.86, x = pad.x + Math.cos(a) * q * pad.rx, z = pad.z + Math.sin(a) * q * pad.rz;
      const w = rng.range(7, 12), d = rng.range(5.5, 8), rot = Math.round(rng() * 4) * (Math.PI / 2) + rng.range(-0.2, 0.2);
      if (L.isFree(x, z, w + 5, d + 5, rot)) addLot({ x, z, w, d, rot, zone: 'village', kind: rng.weighted({ tinhouse: 6, mudhouse: 2, tinshed: 2, brickhouse: 1 }) });
    }
  }
  L.lots = lots;
  /** Lots whose centre falls inside a chunk. filter(lot) optional. */
  L.lotsIn = (x0, z0, x1, z1, filter) => {
    const out = [];
    lotHash.query(x0, z0, x1, z1, (l) => { if (l.x >= x0 && l.x < x1 && l.z >= z0 && l.z < z1 && (!filter || filter(l))) out.push(l); });
    return out.sort((a, b) => a.id - b.id);
  };
  L.lotsNear = (x, z, r, filter) => {
    const out = [];
    lotHash.query(x - r, z - r, x + r, z + r, (l) => { if ((l.x - x) ** 2 + (l.z - z) ** 2 < r * r && (!filter || filter(l))) out.push(l); });
    return out;
  };

  // ---------------------------------------------------------------- driveable set pieces
  // Mounds and ramps are part of the ground height, so you can launch off them.
  const mounds = [], ramps = [];
  const mound = (road, s, lat, r, h, kind) => { const p = L.along(road, s, lat); mounds.push({ x: p.x, z: p.z, r, h, kind, rot: p.rot }); L.reserve(p.x, p.z, r * 1.6, r * 1.6); };
  const B = byId.bandh2.bridges[0];
  mound('bandh2', B.s1 + 26, -5.2, 6.2, 2.3, 'sand'); mound('bandh2', B.s1 + 34, -6.4, 5, 1.8, 'sand');
  mound('village1', 60, 6, 4.5, 1.6, 'soil'); mound('village1', 210, -6.4, 5, 1.9, 'sand');
  mound('link', 420, 5.4, 5.5, 2.1, 'soil'); mound('south2', 300, 6, 5, 1.8, 'sand'); mound('west2', 430, 7, 6.5, 2.8, 'clay');
  mound('west3', 60, -7, 6.5, 3, 'clay'); mound('north2', 420, -6, 5, 1.8, 'sand'); mound('cityS', 420, 6.2, 5.5, 2, 'sand');
  const ramp = (x, z, rot, w, l, h) => { ramps.push({ x, z, rot, w, l, h }); L.reserve(x, z, w + 2, l + 2, rot); };
  { // Timber stunt ramps: rot is the direction of travel up the ramp.
    const at = (road, s, lat, w, l, h, flip) => { const p = L.along(road, s, lat); ramp(p.x, p.z, p.rot + (flip ? Math.PI : 0), w, l, h); };
    at('link', 620, 9, 4.6, 9, 2.1); at('west3', 300, 10, 4.6, 9, 2.2); at('south1', 260, 9, 4.6, 9, 2.1); at('hwyMid', 620, 12, 5, 11, 2.6); at('hwyWest', 700, 12, 5, 11, 2.6);
    const zr = 210, rx = riverXAt(zr);
    ramp(rx - RIVER_HW - 26, zr, Math.PI / 2, 7, 17, 5.2);   // leap the river, eastbound
    ramp(rx + RIVER_HW + 26, zr + 26, -Math.PI / 2, 7, 17, 5.2);
  }
  L.mounds = mounds; L.ramps = ramps;
  const bumpsHash = new SpatialHash(16);
  mounds.forEach((m) => bumpsHash.insert({ m }, m.x - m.r, m.z - m.r, m.x + m.r, m.z + m.r));
  ramps.forEach((r) => { const q = Math.hypot(r.w, r.l) / 2; bumpsHash.insert({ r }, r.x - q, r.z - q, r.x + q, r.z + q); });
  /** Extra ground height from mounds and ramps at a point. */
  L.extraHeight = (x, z) => {
    let e = 0;
    bumpsHash.query(x, z, x, z, ({ m, r }) => {
      if (m) {
        const d = Math.hypot(x - m.x, z - m.z) / m.r;
        if (d < 1) e = Math.max(e, m.h * (d < 0.25 ? 1 - d * d * 1.6 : 1.2 * (1 - d) * (1 - 0.12 * (1 - d))));
      } else {
        const c = Math.cos(r.rot), s = Math.sin(r.rot), dx = x - r.x, dz = z - r.z;
        const lx = dx * c - dz * s, lz = dx * s + dz * c;
        if (Math.abs(lx) < r.w / 2 && Math.abs(lz) < r.l / 2) e = Math.max(e, r.h * (lz / r.l + 0.5));
      }
    });
    return e;
  };

  // ---------------------------------------------------------------- fields
  const FR = 0.21, fc = Math.cos(FR), fs = Math.sin(FR);
  const CROPS = ['mustard', 'maize', 'paddy', 'wheat', 'potato', 'fallow', 'stubble', 'ploughed'];
  L.CROPS = CROPS;
  /**
   * The field at a point: { id, crop, u, v, edge, rot } with edge = distance to
   * the nearest bund (raised earth divider). Winter crops, as in the video:
   * bright mustard strips, young maize and paddy, and plenty of bare tan soil.
   */
  L.fieldAt = (x, z, out = {}) => {
    const u = x * fc - z * fs, v = x * fs + z * fc;
    const rowH = 46, row = Math.floor(v / rowH), wob = (hash(row, 3) - 0.5) * 60;
    const colW = 52 + hash(row, 9) * 38, col = Math.floor((u + wob) / colW);
    const fu = (u + wob) / colW - col, fv = v / rowH - row, split = hash(col, row, 5);
    let sub = 0, eu = Math.min(fu, 1 - fu) * colW, ev = Math.min(fv, 1 - fv) * rowH;
    if (split < 0.45) { sub = fv > 0.5 ? 1 : 0; ev = Math.min(ev, Math.abs(fv - 0.5) * rowH); }
    else if (split < 0.7) { sub = fu > 0.5 ? 1 : 0; eu = Math.min(eu, Math.abs(fu - 0.5) * colW); }
    const h = hash(col * 2 + sub, row, 11), region = noise2(col * 0.21 + 3, row * 0.17, 21);
    let crop;
    if (region > 0.56) crop = h < 0.42 ? 'mustard' : h < 0.6 ? 'maize' : h < 0.72 ? 'fallow' : h < 0.86 ? 'potato' : 'stubble';
    else if (region > 0.4) crop = h < 0.34 ? 'maize' : h < 0.55 ? 'wheat' : h < 0.68 ? 'mustard' : h < 0.84 ? 'stubble' : 'ploughed';
    else crop = h < 0.4 ? 'paddy' : h < 0.52 ? 'wheat' : h < 0.72 ? 'fallow' : h < 0.88 ? 'ploughed' : 'mustard';
    const strip = L.openStrip(x, z);
    if (strip) crop = strip < 46 ? (h < 0.8 ? 'maize' : 'potato') : h < 0.66 ? 'mustard' : 'maize';
    out.id = Math.floor(hash(col * 2 + sub, row, 31) * 1e9); out.crop = crop; out.u = u; out.v = v; out.edge = Math.min(eu, ev); out.rot = -FR; out.h = h;
    return out;
  };

  // ---------------------------------------------------------------- zones and trees
  /** 0..1 strength of the settlement pad at a point, and which zone it is. */
  L.padAt = (x, z) => {
    let k = 0, zone = null;
    for (const p of PADS) {
      const dx = (x - p.x) / p.rx, dz = (z - p.z) / p.rz;
      const d = p.box ? Math.max(Math.abs(dx), Math.abs(dz)) : Math.sqrt(dx * dx + dz * dz);
      const v = 1 - smooth(0.88, 1.08, d);
      if (v > k) { k = v; zone = p.zone; }
    }
    return { k, zone };
  };
  L.zoneAt = (x, z) => {
    const o = L.occAt(x, z);
    if (o & OCC.WATER) return 'water';
    const p = L.padAt(x, z);
    return p.k > 0.3 ? p.zone : 'field';
  };
  /**
   * How wooded a place is, 0..1. Villages sit in groves (dense bamboo, mango,
   * palms), field country is open with odd single trees and distant clumps.
   */
  // As filmed: the fields left of the embankment road stay open, maize at the foot of the bank, mustard behind.
  const open = byId.bandh2.samples.filter((p) => p.s > 106 && p.s < 446), ob = open.reduce((b, p) => [Math.min(b[0], p.x), Math.max(b[1], p.x), Math.min(b[2], p.z), Math.max(b[3], p.z)], [1e9, -1e9, 1e9, -1e9]);
  /** Distance into that strip from the road, or 0 outside it. */
  L.openStrip = (x, z) => {
    if (x < ob[0] - 175 || x > ob[1] + 175 || z < ob[2] - 175 || z > ob[3] + 175) return 0;
    let best = 1e9, q = null;
    for (const p of open) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; q = p; } }
    const lat = -(x - q.x) * q.tz + (z - q.z) * q.tx, ds = Math.abs((x - q.x) * q.tx + (z - q.z) * q.tz);
    return lat < -8 && lat > -170 && ds < 9 ? -lat : 0;
  };
  L.treeDensity = (x, z) => {
    if (L.openStrip(x, z)) return 0.02;
    let d = 0;
    for (const p of PADS) {
      const q = Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz);
      if (p.zone === 'village') d = Math.max(d, 1 - smooth(0.75, 1.35, q));
      else if (p.zone === 'bazar') d = Math.max(d, 0.35 * (1 - smooth(0.9, 1.5, q)));
      else if (p.zone === 'kiln') d = Math.max(d, 0.12 * (1 - smooth(0.9, 1.4, q)));
      else d = Math.max(d, q < 1.05 ? 0.06 : 0.3 * (1 - smooth(1.05, 1.5, q)));
    }
    const clump = noise2(x / 165 + 40, z / 165, 61) * 0.65 + noise2(x / 60, z / 60, 62) * 0.35;
    return clamp01(Math.max(d, smooth(0.66, 0.76, clump) * 0.8, 0.02));
  };

  // ---------------------------------------------------------------- places
  L.pois = POIS.map((p) => { const a = L.along(p.road, Math.min(p.s, byId[p.road].length - 5)); return { ...p, x: a.x, y: a.y, z: a.z, rot: a.rot }; });
  L.poi = Object.fromEntries(L.pois.map((p) => [p.id, p]));
  /** Where the game starts: the embankment road from the video, bridge ahead. */
  L.spawn = { road: 'bandh2', s: 70, lat: -1.7 };
  return L;
}
