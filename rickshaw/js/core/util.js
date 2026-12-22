// Small shared helpers: seeded randomness, noise, math, events.

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp01((v - a) / (b - a));
export const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Frame-rate independent approach: moves a towards b with the given rate (1/s). */
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const wrapAngle = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

/** Integer hash of up to three numbers, returned as a float in [0, 1). */
export function hash(x, y = 0, z = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 - 1640531);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/**
 * Seeded random generator. Every placement in the world uses one of these, so
 * the same map comes out every time.
 */
export function makeRng(seed) {
  let s = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (a, b) => a + (b - a) * next();
  next.int = (a, b) => Math.floor(a + (b - a + 1) * next()); // inclusive
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  next.chance = (p) => next() < p;
  next.gauss = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(TAU * next());
  next.fork = (k = 0) => makeRng(next() * 4294967296 + k * 7919);
  /** Pick a key from { key: weight }. */
  next.weighted = (table) => {
    let sum = 0;
    for (const k in table) sum += table[k];
    let r = next() * sum;
    for (const k in table) { r -= table[k]; if (r <= 0) return k; }
    return Object.keys(table)[0];
  };
  return next;
}

/** Smooth 2D value noise in [0, 1]. */
export function noise2(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function fbm2(x, y, octaves = 4, seed = 0) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x, y, seed + i * 17);
    norm += amp;
    x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; amp *= 0.5;
  }
  return sum / norm;
}

/** Tiny event bus. on() returns an unsubscribe function. */
export class Events {
  constructor() { this.map = new Map(); }
  on(type, fn) {
    if (!this.map.has(type)) this.map.set(type, new Set());
    this.map.get(type).add(fn);
    return () => this.map.get(type)?.delete(fn);
  }
  emit(type, data) {
    const set = this.map.get(type);
    if (!set) return;
    for (const fn of set) {
      try { fn(data); } catch (err) { console.error(`[event ${type}]`, err); }
    }
  }
}

/** Object that hashes 2D positions to buckets, for near-neighbour lookups. */
export class SpatialHash {
  constructor(cell = 8) { this.cell = cell; this.map = new Map(); }
  key(cx, cz) { return (cx + 32768) * 65536 + (cz + 32768); }
  insert(item, minX, minZ, maxX, maxZ) {
    const c = this.cell, keys = [];
    for (let x = Math.floor(minX / c); x <= Math.floor(maxX / c); x++) {
      for (let z = Math.floor(minZ / c); z <= Math.floor(maxZ / c); z++) {
        const k = this.key(x, z);
        let arr = this.map.get(k);
        if (!arr) this.map.set(k, (arr = []));
        arr.push(item);
        keys.push(k);
      }
    }
    item._keys = keys;
  }
  remove(item) {
    if (!item._keys) return;
    for (const k of item._keys) {
      const arr = this.map.get(k);
      if (!arr) continue;
      const i = arr.indexOf(item);
      if (i >= 0) { arr[i] = arr[arr.length - 1]; arr.pop(); }
      if (!arr.length) this.map.delete(k);
    }
    item._keys = null;
  }
  /** Calls fn(item) once per item whose cells overlap the query box. */
  query(minX, minZ, maxX, maxZ, fn) {
    const c = this.cell;
    const stamp = (this.stamp = (this.stamp || 0) + 1);
    for (let x = Math.floor(minX / c); x <= Math.floor(maxX / c); x++) {
      for (let z = Math.floor(minZ / c); z <= Math.floor(maxZ / c); z++) {
        const arr = this.map.get(this.key(x, z));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const it = arr[i];
          if (it._stamp === stamp) continue;
          it._stamp = stamp;
          fn(it);
        }
      }
    }
  }
}
