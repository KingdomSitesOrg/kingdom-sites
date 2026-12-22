// Signal building blocks for every sound in the game. Pure functions on
// Float32Arrays: no WebAudio, no DOM, so they run in a worker, on the page or
// in node (tests).

import { makeRng } from '../core/util.js';

export const TAU = Math.PI * 2;
export const db = (d) => Math.pow(10, d / 20);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ------------------------------------------------------------------ noise
/** White noise, -1..1. */
export function white(n, seed = 1, out = new Float32Array(n)) {
  let s = (Math.imul(seed | 0, 2654435761) ^ 0x5bd1e995) >>> 0 || 7;
  for (let i = 0; i < n; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; out[i] = (s | 0) / 2147483648; }
  return out;
}

/** In-place radix-2 FFT (inverse when inv is true, unscaled). */
export function fft(re, im, inv = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, a = ((inv ? TAU : -TAU) / len), wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = i; k < i + h; k++) {
        const m = k + h, xr = re[m] * cr - im[m] * ci, xi = re[m] * ci + im[m] * cr;
        re[m] = re[k] - xr; im[m] = im[k] - xi; re[k] += xr; im[k] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

/** Amplitude curve from [[Hz, dB], ...], interpolated on a log frequency axis. */
export function curve(table) {
  const lf = table.map((p) => Math.log(p[0])), d = table.map((p) => p[1]), last = table.length - 1;
  let k = 0;
  return (f) => {
    const x = Math.log(Math.max(1, f));
    if (x <= lf[0]) return db(d[0] - (lf[0] - x) * 26); // roll off below the table: no sub-bass, no DC
    if (x >= lf[last]) return db(d[last] - (x - lf[last]) * 26);
    if (k > 0 && lf[k] > x) k = 0;
    while (k < last - 1 && lf[k + 1] < x) k++;
    return db(d[k] + ((d[k + 1] - d[k]) * (x - lf[k])) / (lf[k + 1] - lf[k]));
  };
}

/**
 * Noise with an exact spectrum that repeats perfectly after n samples (n must
 * be a power of two): the base of all tyre, wind and room-tone loops.
 */
export function shapedNoise(n, sr, amp, seed = 1) {
  const re = new Float32Array(n), im = new Float32Array(n), rng = makeRng(seed);
  const top = Math.min(n / 2, Math.floor((n * sr * 0.47) / sr));
  for (let k = 1; k < top; k++) {
    const a = amp((k * sr) / n), p = rng() * TAU;
    re[k] = re[n - k] = a * Math.cos(p); im[k] = a * Math.sin(p); im[n - k] = -im[k];
  }
  fft(re, im, true);
  return rms(re, 0.1);
}

/** Smooth random curve that also repeats after n samples, zero mean, unit deviation. `lo`..`hi` = cycles per loop. */
export function wander(n, lo, hi, seed) {
  const rng = makeRng(seed), out = new Float32Array(n);
  // Build at a low rate, then interpolate: cheap and smooth.
  const m = Math.min(n, 2048), low = new Float32Array(m);
  hi = Math.min(hi, m / 6);
  const count = Math.min(28, Math.floor(hi - lo) + 1);
  for (let c = 0; c < count; c++) {
    const k = Math.round(lo + ((hi - lo) * c) / Math.max(1, count - 1)), a = (0.5 + rng()) / Math.sqrt(1 + c * 0.25), p = rng() * TAU;
    for (let i = 0; i < m; i++) low[i] += a * Math.sin((TAU * k * i) / m + p);
  }
  let e = 0; for (let i = 0; i < m; i++) e += low[i] * low[i];
  e = 1 / Math.sqrt(e / m || 1);
  for (let i = 0; i < n; i++) { const x = (i * m) / n, j = x | 0, t = x - j; out[i] = e * (low[j] * (1 - t) + low[(j + 1) % m] * t); }
  return out;
}

// ------------------------------------------------------------------ filters
/** Runs a standard second-order filter in place. */
export function biquad(x, sr, type, f, q = 0.707, gain = 0) {
  f = clamp(f, 5, sr * 0.47);
  const w = (TAU * f) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = Math.pow(10, gain / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'peak') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
  else if (type === 'hishelf') { const r = 2 * Math.sqrt(A) * al; b0 = A * (A + 1 + (A - 1) * c + r); b1 = -2 * A * (A - 1 + (A + 1) * c); b2 = A * (A + 1 + (A - 1) * c - r); a0 = A + 1 - (A - 1) * c + r; a1 = 2 * (A - 1 - (A + 1) * c); a2 = A + 1 - (A - 1) * c - r; }
  else { const r = 2 * Math.sqrt(A) * al; b0 = A * (A + 1 - (A - 1) * c + r); b1 = 2 * A * (A - 1 - (A + 1) * c); b2 = A * (A + 1 - (A - 1) * c - r); a0 = A + 1 + (A - 1) * c + r; a1 = -2 * (A - 1 + (A + 1) * c); a2 = A + 1 + (A - 1) * c - r; } // low shelf
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = y < 1e-20 && y > -1e-20 ? 0 : y; x[i] = y;
  }
  return x;
}

/** Filter whose cutoff moves: freq is a function of time in seconds (sampled every 32 samples). */
export function sweep(x, sr, type, freq, q = 0.707) {
  let ic1 = 0, ic2 = 0, g = 0, a1 = 0, a2 = 0, a3 = 0;
  const k = 1 / q;
  for (let i = 0; i < x.length; i++) {
    if ((i & 31) === 0) { g = Math.tan((Math.PI * clamp(freq(i / sr), 10, sr * 0.45)) / sr); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }
    const v3 = x[i] - ic2, v1 = a1 * ic1 + a2 * v3, v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2;
    x[i] = type === 'lp' ? v2 : type === 'bp' ? v1 * k : x[i] - k * v1 - v2;
  }
  return x;
}

/**
 * Struck-object model: a set of ringing modes driven by an excitation signal,
 * so several hits on one object ring together as they would on a real one.
 * modes: [[Hz, decay seconds to -60 dB, gain], ...]
 */
export function resonate(exc, sr, modes, out = new Float32Array(exc.length)) {
  const n = exc.length;
  for (const [f, t60, g] of modes) {
    if (f > sr * 0.46) continue;
    const r = Math.pow(0.001, 1 / (t60 * sr)), w = (TAU * f) / sr, c1 = 2 * r * Math.cos(w), c2 = -r * r, a = g * Math.sin(w);
    let y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) { let y = a * exc[i] + c1 * y1 + c2 * y2; if (y < 1e-15 && y > -1e-15) y = 0; y2 = y1; y1 = y; out[i] += y; }
  }
  return out;
}

/** Random dense modes for sheets, panels and pots. Lower modes ring longer. */
export function randomModes(rng, count, f0, f1, d0, d1, tilt = 0.5) {
  const m = [];
  for (let i = 0; i < count; i++) {
    const u = (i + rng()) / count, f = f0 * Math.pow(f1 / f0, u);
    m.push([f, (d0 + (d1 - d0) * u) * (0.6 + 0.8 * rng()), (0.35 + rng()) * Math.pow(f0 / f, tilt)]);
  }
  return m;
}

// ------------------------------------------------------------------ envelopes and mixing
/** Multiplies by a breakpoint envelope [[time, value], ...] in seconds. curved > 1 bends the segments. */
export function shape(x, sr, pts, bend = 1) {
  let k = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / sr;
    while (k < pts.length - 2 && pts[k + 1][0] <= t) k++;
    const a = pts[k], b = pts[k + 1];
    let u = clamp((t - a[0]) / (b[0] - a[0] || 1e-6), 0, 1);
    if (bend !== 1) u = b[1] < a[1] ? 1 - Math.pow(1 - u, bend) : Math.pow(u, bend);
    x[i] *= a[1] + (b[1] - a[1]) * u;
  }
  return x;
}

/** Value of a breakpoint curve at time t. */
export function at(pts, t) {
  if (typeof pts === 'number') return pts;
  let k = 0;
  if (t <= pts[0][0]) return pts[0][1];
  while (k < pts.length - 2 && pts[k + 1][0] <= t) k++;
  const a = pts[k], b = pts[k + 1], u = clamp((t - a[0]) / (b[0] - a[0] || 1e-6), 0, 1);
  return a[1] + (b[1] - a[1]) * u * u * (3 - 2 * u);
}

/** exp decay from sample i0 with time constant tau (s), silence before it. */
export function decay(x, sr, tau, t0 = 0, attack = 0.0006) {
  const i0 = Math.floor(t0 * sr), at_ = Math.max(1, attack * sr), k = Math.exp(-1 / (tau * sr));
  let e = 1;
  for (let i = 0; i < x.length; i++) { if (i < i0) { x[i] = 0; continue; } const j = i - i0; x[i] *= e * Math.min(1, j / at_); e *= k; }
  return x;
}

/** Adds src into out at a time in seconds. wrap = treat out as a loop. */
export function mix(out, sr, src, time = 0, gain = 1, wrap = false) {
  let o = Math.floor(time * sr);
  const n = out.length;
  if (wrap) { o = ((o % n) + n) % n; for (let i = 0; i < src.length; i++) { out[o] += src[i] * gain; if (++o >= n) o = 0; } } else for (let i = 0; i < src.length && o + i < n; i++) if (o + i >= 0) out[o + i] += src[i] * gain;
  return out;
}

/** Adds src at another speed (linear interpolation). */
export function mixAt(out, sr, src, time, gain, rate) {
  const o = Math.floor(time * sr), len = Math.floor((src.length - 2) / rate);
  for (let i = 0; i < len && o + i < out.length; i++) { if (o + i < 0) continue; const x = i * rate, j = x | 0, t = x - j; out[o + i] += gain * (src[j] * (1 - t) + src[j + 1] * t); }
  return out;
}

export function peak(x, to) { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } if (to === undefined) return p; const g = p > 1e-9 ? to / p : 0; for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
export function rms(x, to) { let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i]; e = Math.sqrt(e / x.length); if (to === undefined) return e; const g = e > 1e-9 ? to / e : 0; for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
export function gain(x, g) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
export function drive(x, k) { const g = 1 / Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) * g; return x; }

/** Raised-cosine edges so nothing starts or stops with a click. */
export function edges(x, sr, a = 0.001, b = 0.01) {
  const na = Math.min(x.length >> 1, Math.floor(a * sr)), nb = Math.min(x.length >> 1, Math.floor(b * sr));
  for (let i = 0; i < na; i++) x[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / na);
  for (let i = 0; i < nb; i++) x[x.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / nb);
  return x;
}

/** Turns n + fade samples into a loop of n by crossfading the overhang into the start. */
export function loopify(x, fade, coherent = false) {
  const n = x.length - fade, o = x.slice(0, n);
  for (let i = 0; i < fade; i++) { const t = i / fade, a = coherent ? t : Math.sin(t * Math.PI * 0.5), b = coherent ? 1 - t : Math.cos(t * Math.PI * 0.5); o[i] = x[i] * a + x[n + i] * b; }
  return o;
}

/** Rounds off rare tall peaks in a loop (crest above `c` times its rms) so it can be mixed at a sane level. */
export function tame(x, c = 4) { const r = rms(x) * c; for (let i = 0; i < x.length; i++) { const v = x[i] / r, a = Math.abs(v); if (a > 0.6) x[i] = Math.sign(v) * r * (0.6 + 0.4 * Math.tanh((a - 0.6) / 0.4)); } return x; }

/** Removes DC and sub-audible wobble from a loop without breaking the seam. */
export function level(x) { let m = 0; for (let i = 0; i < x.length; i++) m += x[i]; m /= x.length; for (let i = 0; i < x.length; i++) x[i] -= m; return x; }

// ------------------------------------------------------------------ textures
/**
 * Scatters many tiny struck grains over a buffer: gravel, straw, glass,
 * splinters, coins. `when(rng, i)` gives the time, `f` the pitch range, `d` the
 * decay range, `a` the loudness exponent (bigger = rarer loud ones), `fall`
 * the time constant over which later grains get quieter.
 */
export function grains(out, sr, rng, count, { when, f, d, a = 3, gain: g = 1, noisy = 0.5, wrap = false, fall = 0 }) {
  const n = out.length;
  for (let i = 0; i < count; i++) {
    const t = when(rng, i), fr = Math.min(f[0] * Math.pow(f[1] / f[0], rng()), sr * 0.45), t60 = d[0] * Math.pow(d[1] / d[0], rng());
    const r = Math.pow(0.001, 1 / (t60 * sr)), w = (TAU * fr) / sr, c1 = 2 * r * Math.cos(w), c2 = -r * r;
    // Struck for under half a cycle, so every pitch gets the same push.
    const kick = Math.max(1, Math.floor((0.35 * sr) / fr)), len = Math.min(n, Math.floor(t60 * sr) + kick);
    const amp = (g * (0.04 + Math.pow(rng(), a)) * (fall ? Math.exp(-t / fall) : 1) * Math.sin(w) * 0.5) / kick * (rng() < 0.5 ? -1 : 1);
    let o = Math.floor(t * sr), y1 = 0, y2 = 0, e0 = 0, ex = 1;
    const tail = noisy * 0.6 * amp * kick, kEx = Math.exp(-5 / len);
    for (let j = 0; j < len; j++) {
      const e = (j < kick ? amp : 0) + tail * (rng() - 0.5) * ex; ex *= kEx;
      const y = e + c1 * y1 + c2 * y2; y2 = y1; y1 = y;
      const v = y - e0; e0 = y2; // difference over two samples: no low-frequency thud from the grain itself
      let k = o + j;
      if (k >= n) { if (!wrap) break; k -= n * Math.floor(k / n); }
      if (k >= 0) out[k] += v / Math.max(0.12, Math.sin(w));
    }
  }
  return out;
}

/** Noise burst through a band: the "hit" part of impacts. */
export function burst(sr, dur, f, q, tau, seed, type = 'bp') { return decay(biquad(white(Math.floor(dur * sr), seed), sr, type, f, q), sr, tau); }

/** Sine that falls in pitch: body of thumps and drums. */
export function thump(sr, dur, f0, f1, glide, tau, g = 1) {
  const n = Math.floor(dur * sr), o = new Float32Array(n);
  let p = 0;
  for (let i = 0; i < n; i++) { const t = i / sr, f = f1 + (f0 - f1) * Math.exp(-t / glide); p += (TAU * f) / sr; o[i] = g * Math.sin(p) * Math.exp(-t / tau) * Math.min(1, i / (sr * 0.0012)); }
  return o;
}

/** A tone that follows a pitch curve, with harmonics [1, h2, h3, ...] and an amplitude curve. Birds, whistles, chimes. */
export function glide(sr, dur, pitch, amp, harm = [1], vib = 0, vibHz = 6) {
  const n = Math.floor(dur * sr), o = new Float32Array(n);
  let p = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, f = at(pitch, t) * (1 + vib * Math.sin(TAU * vibHz * t));
    p += (TAU * f) / sr;
    if (p > TAU * 1024) p -= TAU * 1024;
    let v = 0; for (let h = 0; h < harm.length; h++) if (harm[h] && f * (h + 1) < sr * 0.46) v += harm[h] * Math.sin(p * (h + 1));
    o[i] = v * at(amp, t);
  }
  return o;
}

/** Karplus-Strong plucked string with fractional tuning. bright 0..1, damp = T60 seconds, buzz = rattling bridge. */
export function pluck(sr, dur, freq, { bright = 0.6, t60 = 1.5, pos = 0.18, buzz = 0, seed = 1, bend = 0 } = {}) {
  const n = Math.floor(dur * sr), o = new Float32Array(n), size = Math.ceil(sr / freq) + 8, line = new Float32Array(size), ex = white(size, seed);
  const period = sr / freq, lp = 1 - bright * 0.92, fb = Math.pow(0.001, 1 / (t60 * freq));
  let s = 0;
  for (let i = 0; i < size; i++) { s += (ex[i] - s) * (0.12 + bright * 0.85); line[i] = s; }
  // Picking away from the end notches harmonics, as on a real string.
  const cp = Math.max(1, Math.floor(period * pos)), tmp = line.slice();
  for (let i = 0; i < size; i++) line[i] = tmp[i] - 0.9 * tmp[(i - cp + size) % size];
  let w = 0, prev = 0, ap = 0, apx = 0;
  const lpDelay = lp / (1 + 1e-9) * 0.5;
  for (let i = 0; i < n; i++) {
    const t = i / sr, per = period / (1 + bend * Math.exp(-t * 14)) - lpDelay, L = Math.floor(per - 0.5), fr = per - L, c = (1 - fr) / (1 + fr);
    let r = w - L; r = ((r % size) + size) % size;
    const x = line[r], y0 = c * x + apx - c * ap; apx = x; ap = y0;
    let y = (1 - lp * 0.5) * y0 + lp * 0.5 * prev; prev = y0;
    if (buzz && y > 0.12) y = 0.12 + (y - 0.12) * (1 - buzz * 0.5);
    line[w] = y * fb; w = (w + 1) % size; o[i] = y;
  }
  return o;
}

// ------------------------------------------------------------------ voices
// Formant frequencies of an adult man; women and children scale up.
const VOWELS = {
  a: [760, 1180, 2520], A: [640, 1050, 2450], e: [480, 1880, 2550], E: [620, 1720, 2480], i: [300, 2250, 3000], o: [500, 860, 2450], O: [610, 940, 2480], u: [330, 830, 2300], '@': [500, 1450, 2480], m: [260, 1050, 2150], n: [270, 1500, 2350],
};
const SIZE = { man: 1, woman: 1.16, child: 1.34 };

/**
 * Source-filter voice: a glottal pulse train plus breath through five moving
 * formants. All curves are [[seconds, value], ...].
 *   pitch Hz, amp 0..1, mouth [[t, 'a'], ...], breath 0..1, rough 0..1 (growl),
 *   effort 0..1 (soft to shouting), formants: explicit [[t, f1, f2, f3], ...].
 */
export function voice(sr, dur, { pitch, amp, mouth, formants, kind = 'man', breath = 0.08, rough = 0.05, effort = 0.5, seed = 1, scale = 1, bw = 1, sub = 0 }) {
  const n = Math.floor(dur * sr), o = new Float32Array(n), rng = makeRng(seed), k = SIZE[kind] * scale;
  const track = formants ? formants.map((p) => [p[0], p[1] * k, p[2] * k, p[3] * k]) : mouth.map(([t, v]) => { const f = VOWELS[v]; return [t, f[0] * k * (1 + effort * 0.10), f[1] * k, f[2] * k]; });
  const F = new Float64Array(5), Y1 = new Float64Array(5), Y2 = new Float64Array(5), A = new Float64Array(5), B = new Float64Array(5), C = new Float64Array(5);
  const BW = [80, 100, 140, 220, 300];
  F[3] = 3500 * k; F[4] = 4600 * k;
  let ph = 0, jit = 1, shim = 1, seg = 0, nz = 0, odd = 0, ps = 0, am = 0, f0 = 100;
  const oq = 0.72 - effort * 0.22, tp = oq * 0.68, tn = oq - tp, tilt = 0.55 - effort * 0.5;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if ((i & 31) === 0) {
      while (seg < track.length - 2 && track[seg + 1][0] <= t) seg++;
      const a = track[seg], b = track[Math.min(track.length - 1, seg + 1)];
      let u = clamp((t - a[0]) / (b[0] - a[0] || 1e-6), 0, 1); u = u * u * (3 - 2 * u);
      for (let q = 0; q < 3; q++) F[q] = a[q + 1] + (b[q + 1] - a[q + 1]) * u;
      for (let q = 0; q < 5; q++) { const f = Math.min(F[q], sr * 0.44), r = Math.exp((-Math.PI * BW[q] * bw * (0.85 + k * 0.15)) / sr); C[q] = -r * r; B[q] = 2 * r * Math.cos((TAU * f) / sr); A[q] = 1 - B[q] - C[q]; }
      f0 = at(pitch, t); am = at(amp, t);
    }
    ph += (f0 * jit) / sr;
    if (ph >= 1) { ph -= 1; odd ^= 1; jit = 1 + (rng() - 0.5) * (0.012 + rough * 0.16); shim = (1 - rough * 0.55 * rng()) * (odd ? 1 - sub : 1); }
    // Derivative of the airflow through the vocal folds.
    let g = ph < tp ? 0.5 * Math.sin((Math.PI * ph) / tp) * (tn / tp) : ph < oq ? -Math.sin((Math.PI * 0.5 * (ph - tp)) / tn) : 0;
    g *= shim;
    ps += (g - ps) * (1 - tilt); g = ps;
    nz = rng() * 2 - 1;
    const x = (g + nz * breath * (ph < oq ? 1 : 0.35)) * am;
    let y = x;
    for (let q = 0; q < 5; q++) { const v = A[q] * y + B[q] * Y1[q] + C[q] * Y2[q]; Y2[q] = Y1[q]; Y1[q] = v; y = v; }
    o[i] = y;
  }
  biquad(o, sr, 'hishelf', 1500, 0.7, 3 + effort * 7); // raised voices carry in the presence range
  return biquad(o, sr, 'hp', 90);
}

/**
 * Wordless speech: syllables with random vowels and soft consonants. Used in
 * crowds and hawkers, where it must sound like talk without saying anything.
 */
export function babble(sr, dur, rng, { kind = 'man', f0 = 130, range = 0.22, rate = 5, effort = 0.45, sing = null, gaps = 0.18, rough = 0.06 } = {}) {
  const V = ['a', 'a', 'A', 'e', 'E', 'i', 'o', 'O', 'u', '@'], pitch = [], amp = [[0, 0]], mouth = [], hiss = [];
  let t = 0.02, base = 1;
  while (t < dur - 0.12) {
    if (rng() < gaps) { const g = 0.12 + rng() * 0.5; amp.push([t, 0], [Math.min(dur - 0.02, t + g), 0]); t += g; base = 1.12 + rng() * 0.12; continue; }
    const len = (sing ? 0.22 + rng() * 0.4 : (0.65 + rng() * 0.8) / rate), c = rng(), on = c < 0.35 ? 0.045 : 0.025;
    const f = f0 * (sing ? sing[Math.floor(rng() * sing.length)] : base * (1 + (rng() - 0.5) * range * 2));
    base += (0.9 - base) * 0.22;
    pitch.push([t, f * 0.96], [t + len * 0.45, f * (sing ? 1 : 1 + (rng() - 0.4) * range)]);
    if (c < 0.3) mouth.push([t, rng() < 0.5 ? 'm' : 'n']);
    mouth.push([t + on, V[Math.floor(rng() * V.length)]]);
    if (rng() < 0.3) mouth.push([t + len * 0.7, V[Math.floor(rng() * V.length)]]);
    const g = 0.6 + rng() * 0.4;
    amp.push([t, 0.04], [t + on, c < 0.3 ? g * 0.6 : g], [t + len * 0.75, g * 0.8], [t + len, 0.05]);
    if (c > 0.72) hiss.push([t - 0.03, 0.03 + rng() * 0.05, c > 0.86 ? 4800 : 2600, g]);
    t += len;
  }
  amp.push([dur, 0]);
  if (!pitch.length) { pitch.push([0, f0]); mouth.push([0, 'a']); }
  const o = voice(sr, dur, { pitch, amp, mouth, kind, effort, rough, breath: 0.07, seed: rng.int(1, 1e6) });
  for (const [ht, hd, hf, hg] of hiss) { const h = biquad(white(Math.floor(hd * sr), rng.int(1, 1e6)), sr, 'bp', hf, 1.2); shape(h, sr, [[0, 0], [hd * 0.3, 1], [hd, 0]]); mix(o, sr, h, ht, hg * 0.10); }
  return o;
}

// ------------------------------------------------------------------ rooms
/** Impulse response: early echoes [[ms, gain, pan], ...] then a diffuse tail. Returns [left, right]. */
export function room(sr, dur, { taps = [], tail = 0.3, t60 = 0.8, lp = 5000, lpEnd = 1500, pre = 0.01, seed = 3 }) {
  const n = Math.floor(dur * sr), out = [];
  for (let c = 0; c < 2; c++) {
    const x = white(n, seed + c * 101), k = Math.log(1000) / t60;
    for (let i = 0; i < n; i++) { const t = i / sr - pre; x[i] *= t < 0 ? 0 : tail * Math.exp(-k * t) * Math.min(1, t / 0.012); }
    sweep(x, sr, 'lp', (t) => lpEnd + (lp - lpEnd) * Math.exp(-t * 5), 0.6);
    for (const [ms, g, p] of taps) {
      const b = burst(sr, 0.006, lp * 0.6, 0.5, 0.0012, seed + Math.floor(ms * 10), 'lp');
      mix(x, sr, b, (ms + (c ? 1 : -1) * p * 0.4) / 1000, g * (1 + (c ? p : -p) * 0.6) * 2);
    }
    biquad(x, sr, 'hp', 160);
    out.push(edges(x, sr, 0, 0.05));
  }
  // Same loudness whatever the shape: unit energy per channel.
  let e = 0; for (const x of out) for (let i = 0; i < x.length; i++) e += x[i] * x[i];
  const g = 1 / Math.sqrt(e / 2 || 1); for (const x of out) gain(x, g);
  return out;
}
