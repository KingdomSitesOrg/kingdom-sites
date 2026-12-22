// Every sound effect as a recipe. Each entry renders to one or more variants;
// the engine picks one at random and never the same twice in a row. Numbers
// marked "measured" come from the sound track of the three ride videos.

import { makeRng } from '../core/util.js';
import {
  TAU, db, white, fft, curve, shapedNoise, wander, biquad, sweep, resonate, randomModes, shape, decay, mix, peak, rms, gain, drive, edges, loopify, level, tame,
  grains, burst, thump, glide, pluck, voice, babble, at,
} from './audio-dsp.js';

const HI = 44100, SR = 32000, LO = 24000;
const buf = (sr, s) => new Float32Array(Math.floor(sr * s));

// ------------------------------------------------------------------ shared pieces
/**
 * A steady machine tone as a perfect loop. parts: [[Hz, dB, wobble Hz], ...].
 * Each part gets a skirt of neighbouring lines, so it breathes like a real
 * gear or motor instead of sounding like an oscillator.
 */
function machine(bits, sr, parts, seed, side = 0) {
  const n = 1 << bits, re = new Float32Array(n), im = new Float32Array(n), rng = makeRng(seed), bin = sr / n;
  const put = (f, a) => { const k = Math.round(f / bin); if (k < 2 || k > n * 0.46) return; const p = rng() * TAU, x = a * Math.cos(p), y = a * Math.sin(p); re[k] += x; re[n - k] += x; im[k] += y; im[n - k] -= y; };
  for (const [f, d, wob] of parts) {
    const a = db(d), w = Math.max(1, Math.round(wob / bin));
    put(f, a);
    for (let j = 1; j <= w * 2; j++) { const s = a * 0.42 * Math.exp(-((j / w) ** 2)) * (0.4 + rng()); put(f + j * bin, s); put(f - j * bin, s); }
    // Once-per-turn eccentricity of the wheel and gear.
    if (side) for (let h = 1; h <= 2; h++) { put(f + side * h, a * 0.2 / h); put(f - side * h, a * 0.2 / h); }
  }
  fft(re, im, true);
  return rms(re, 0.1);
}

/** Impact skeleton: click, body thump and a scatter of late contacts, used as excitation for a resonator. */
function contacts(sr, dur, rng, hits, sharp = 0.0008) {
  const e = buf(sr, dur);
  for (const [t, g] of hits) { const n = Math.max(3, Math.floor(sharp * sr * (0.7 + rng() * 0.8))); const o = Math.floor(t * sr); for (let i = 0; i < n * 3 && o + i < e.length; i++) e[o + i] += g * (rng() * 2 - 1) * Math.exp(-i / n); }
  return e;
}
const bounce = (rng, n, t0, spread, fall) => { const h = [[0.001, 1]]; let t = t0; for (let i = 0; i < n; i++) { t += spread * (0.5 + rng()) * Math.pow(0.9, i); h.push([t, Math.pow(fall, i + 1) * (0.5 + rng() * 0.7)]); } return h; };

/** Bell or horn partials that beat against each other. */
const bell = (sr, dur, f, t60, seed, parts = [[1, 1], [2.76, 0.55], [5.4, 0.3], [8.9, 0.12]]) => {
  const rng = makeRng(seed), e = contacts(sr, dur, rng, [[0.0005, 1]], 0.0003), m = [];
  for (const [r, g] of parts) { m.push([f * r, t60 / Math.sqrt(r), g], [f * r * (1 + 0.0015 + rng() * 0.002), t60 * 0.9 / Math.sqrt(r), g * 0.6]); }
  return resonate(e, sr, m);
};

// ------------------------------------------------------------------ vehicle horns
/** The real horn, measured: fundamental 450.3 Hz, strongest at partials 6 to 10 (2.7 to 4.5 kHz) and again at 17 to 19. */
const HORN_F0 = 450.3;
const HORN = [-23.7, -21.3, -36.7, -35.5, -16.1, 0, -2.2, -12, -5.8, -13.5, -26.7, -32.9, -28.6, -25.8, -34.4, -35.8, -16.9, -22.1, -17.7, -24.9, -40.2, -34.7];
function hornReal(sr) {
  // Loop holds a whole number of cycles; tiny jitter lines give the electronic buzz its grain.
  const cycles = 360, n = Math.round((cycles * sr) / HORN_F0), o = new Float32Array(n), rng = makeRng(45);
  HORN.forEach((d, i) => {
    const h = i + 1, a = db(d);
    for (const [off, g] of [[0, 1], [3, 0.05], [-3, 0.05], [7, 0.035], [-7, 0.035]]) {
      const w = (TAU * (h * cycles + off)) / n, p = rng() * TAU, c1 = 2 * Math.cos(w); let y1 = Math.sin(p - w), y2 = Math.sin(p - 2 * w);
      for (let k = 0; k < n; k++) { const y = c1 * y1 - y2; y2 = y1; y1 = y; o[k] += y * a * g; }
    }
  });
  // The recording also shows a weaker line pair near 2965 Hz: the case resonance.
  const w = (TAU * Math.round((2965 * n) / sr)) / n; for (let k = 0; k < n; k++) o[k] += db(-21) * Math.sin(w * k);
  return rms(o, 0.16);
}

/** Trumpet-style air horn tones, looped. */
function hornAir(sr, notes, seed, hiss = 0.03) {
  const n = 1 << 16, T = n / sr, o = new Float32Array(n), rng = makeRng(seed);
  notes.forEach((f0, q) => {
    const k0 = Math.round(f0 * T), ph = rng() * TAU, x = new Float32Array(n), wob = wander(n, 2, 14, seed + q);
    for (let h = 1; h <= 26; h++) {
      const f = (k0 * h) / T; if (f > sr * 0.44) break;
      // Brass-like: energy rises to about 1.4 kHz then falls.
      const a = Math.exp(-(((Math.log2(f / 1300)) / 1.35) ** 2)) / Math.sqrt(h) * (0.8 + rng() * 0.4), w = (TAU * k0 * h) / n, c1 = 2 * Math.cos(w), p = ph * h + rng() * 0.5;
      let y1 = Math.sin(p - w), y2 = Math.sin(p - 2 * w);
      for (let i = 0; i < n; i++) { const y = c1 * y1 - y2; y2 = y1; y1 = y; x[i] += a * y; }
    }
    for (let i = 0; i < n; i++) x[i] *= 1 + 0.045 * wob[i];
    rms(x, 0.1); mix(o, sr, x, 0, 1);
  });
  drive(rms(o, 0.22), 2.2);
  mix(o, sr, shapedNoise(n, sr, curve([[300, -30], [1500, 0], [5000, -4], [12000, -20]]), seed + 9), 0, hiss * 10);
  return rms(level(o), 0.16);
}
/** One-shot version of a horn loop with the valve opening: pitch scoops up over the first 40 ms. */
function toot(sr, loop, dur, { scoop = 0.05, att = 0.018, rel = 0.05 } = {}) {
  const o = buf(sr, dur); let x = 0;
  for (let i = 0; i < o.length; i++) { const t = i / sr, j = x | 0, u = x - j, n = loop.length; o[i] = loop[j % n] * (1 - u) + loop[(j + 1) % n] * u; x += 1 - scoop * Math.exp(-t / 0.022); }
  return edges(shape(o, sr, [[0, 0], [att, 1], [dur - rel, 0.95], [dur, 0]]), sr, 0.001, 0.01);
}
/** Original little horn tunes (scale steps in semitones over a base pitch). */
const TUNES = {
  truck: [[[0, 1], [4, 1], [7, 1], [12, 1], [9, 1], [12, 2]], [[7, 1], [12, 1], [7, 1], [4, 1], [9, 1], [0, 2]], [[12, 1], [9, 1], [12, 1], [16, 1], [14, 1], [7, 2]]],
  player: [[0, 1], [7, 1], [4, 1], [9, 2], [7, 1], [12, 1], [9, 1], [4, 2], [2, 1], [7, 1], [0, 2]],
};
function hornTune(sr, tune, base, step, seed, loop = false) {
  let len = 0; for (const [, d] of tune) len += d * step;
  const o = buf(sr, len + (loop ? 0 : 0.12)); let t = 0;
  tune.forEach(([semi, d], i) => {
    const f = base * Math.pow(2, semi / 12), dd = d * step * 0.94, n = Math.floor(dd * sr), x = new Float32Array(n);
    for (const [r, g, q] of [[1, 1, 0], [1.5, 0.35, 1], [1.004, 0.5, 2]]) for (let h = 1; h <= 14; h++) {
      const ff = f * r * h; if (ff > sr * 0.44) break;
      const w = (TAU * ff) / sr, a = g * Math.exp(-(((Math.log2(ff / 1700)) / 1.5) ** 2)) / Math.pow(h, 0.35), c1 = 2 * Math.cos(w), p = (seed + q * 3 + h * h) % 7; let y1 = Math.sin(p - w), y2 = Math.sin(p - 2 * w);
      for (let k = 0; k < n; k++) { const y = c1 * y1 - y2; y2 = y1; y1 = y; x[k] += a * y; }
    }
    shape(x, sr, [[0, 0], [0.012, 1], [dd - 0.03, 0.85], [dd, 0]]); mix(o, sr, x, t); t += d * step;
  });
  return rms(level(drive(rms(o, 0.2), 1.6)), 0.15);
}

// ------------------------------------------------------------------ engines
/**
 * Piston engine loop: each firing is a pressure pulse into an exhaust pipe,
 * with uneven strength from cylinder to cylinder, plus valve clatter.
 */
function engine(sr, seed, { hz, cyl = 1, fires = 16, uneven = 0.2, pipe = [[95, 0.10, 1], [180, 0.07, 0.8], [420, 0.03, 0.4]], bark = 0.5, clatter = 0.15, clat = [1800, 4200], lp = 3000, sat = 1.5, whine = 0, noise = 0.05 }) {
  const period = 1 / hz, T = period * fires, n = Math.round(T * sr), rng = makeRng(seed), ex = new Float32Array(n * 2), cl = new Float32Array(n);
  const str = []; for (let c = 0; c < cyl; c++) str.push(1 - uneven * rng());
  const off = []; for (let c = 0; c < cyl; c++) off.push((rng() - 0.5) * uneven * 0.15);
  const pulse = Math.floor(sr * Math.min(0.007, period * 0.35));
  for (let i = 0; i < fires; i++) {
    const g = str[i % cyl] * (1 - uneven * 0.3 * rng()), t = (i + off[i % cyl]) * period;
    for (const pass of [0, 1]) { const o0 = Math.round(t * sr) + pass * n; for (let j = 0; j < pulse; j++) { const k = (o0 + j + n * 2) % (n * 2), u = j / pulse; ex[k] += g * (Math.sin(Math.PI * Math.sqrt(u)) * (1 - u) + bark * (rng() * 2 - 1) * Math.exp(-u * 6)); } }
  }
  // Two laps through the pipe so the loop point is already ringing.
  const y = resonate(ex, sr, pipe.map(([f, d, g]) => [f, d * 3, g * Math.pow(f / pipe[0][0], 0.95)])); biquad(y, sr, 'lowshelf', 170, 0.7, -5); biquad(y, sr, 'hishelf', 380, 0.7, 9); biquad(y, sr, 'lp', lp);
  const o = y.slice(n); rms(o, 0.2); drive(o, sat);
  if (clatter) { grains(cl, sr, rng, fires * 3, { when: (r, i) => ((i / 3 + (r() - 0.5) * 0.12) * period + T) % T, f: clat, d: [0.008, 0.03], a: 1, noisy: 0.8, wrap: true }); mix(o, sr, rms(cl, 0.1), 0, clatter); }
  if (noise) { const nn = biquad(white(n, seed + 5), sr, 'bp', 900, 0.4); for (let i = 0; i < n; i++) nn[i] *= 0.4 + Math.min(1, Math.abs(o[i]) * 3); mix(o, sr, rms(nn, 0.1), 0, noise); }
  if (whine) for (let i = 0; i < n; i++) o[i] += whine * Math.sin((TAU * i * Math.round(fires * 21)) / n) * (0.8 + 0.2 * Math.sin((TAU * i * 3) / n));
  return rms(level(tame(o, 4.2)), 0.13);
}

// ------------------------------------------------------------------ birds and animals
/** Bird phrase from notes [[start, length, f0, f1, f2, loudness], ...]: each note bends through three pitches. */
function whistle(sr, dur, notes, harm = [1, 0.08, 0.02], vib = 0) {
  const o = buf(sr, dur);
  for (const [t, d, a, b, c, g] of notes) mix(o, sr, glide(sr, d, [[0, a], [d * 0.45, b], [d, c]], [[0, 0], [d * 0.18, 1], [d * 0.7, 0.8], [d, 0]], harm, vib, 28), t, g);
  return o;
}
const cawForm = [[0, 780, 1450, 2700], [0.12, 1050, 1750, 2900], [0.3, 820, 1500, 2700]];

// ------------------------------------------------------------------ the bank
/** name -> { n variants, sr, loop, level: rms or peak target, gen(sr, rng, variant) } in load order: driving first. */
export const BANK = {};
const add = (name, def) => { BANK[name] = { n: 1, sr: SR, ...def }; };

// ---- player: motor. Orders of the motor tone and their levels are measured (order 1 = 708 Hz at about 28 km/h).
export const MOTOR_REF = { lo: 700, hi: 2300 };
/** Wheel turns recorded in the 'drag' and 'wobble' loops, which last WHEEL_LOOP seconds. */
export const WHEEL_TURNS = 14, WHEEL_LOOP = 65536 / 32000;
const ORDERS = [[0.3725, -7, 5], [0.5, -9, 5], [0.75, -17, 6], [1, 0, 2.2], [1.32, -13, 5], [1.5, -13, 4], [1.75, -20, 7], [2, -8, 3], [2.31, -19, 7], [2.5, -23, 8], [3, -11, 4], [3.5, -29, 8], [4, -20, 6], [4.5, -29, 8], [5, -23, 7], [6, -30, 9]];
add('motorLo', { sr: HI, loop: true, gen: (sr) => machine(16, sr, ORDERS.map(([o, d, w]) => [o * MOTOR_REF.lo, d, w]), 11, 4.4) });
add('growlLo', { sr: HI, loop: true, gen: (sr) => {
  // Under load the motor hums at its slot frequency with a rough lower voice.
  const o = machine(16, sr, [[0.125, -6, 3], [0.25, -2, 4], [0.3725, 0, 4], [0.5, -2, 4], [0.625, -9, 5], [0.75, -8, 6], [1, -4, 3], [1.25, -14, 6], [1.5, -11, 6], [2, -15, 5], [3, -20, 7]].map(([a, d, w]) => [a * MOTOR_REF.lo, d, w]), 12, 8.8), m = wander(o.length, 30, 90, 8);
  for (let i = 0; i < o.length; i++) o[i] *= 1 + 0.22 * m[i];
  return rms(level(drive(rms(o, 0.2), 2.4)), 0.1);
} });
add('motorHi', { sr: HI, loop: true, gen: (sr) => machine(16, sr, [[0.125, -13, 5], [0.25, -8, 5], [0.3725, -5, 6], [0.5, -4, 5], [0.75, -12, 8], [1, 0, 4], [1.32, -13, 9], [1.5, -11, 8], [2, -10, 7], [2.5, -21, 14], [3, -17, 10], [4, -26, 14]].map(([a, d, w]) => [a * MOTOR_REF.hi, d, w]), 13, 14) });
add('growlHi', { sr: HI, loop: true, gen: (sr) => {
  // The race scream: a tight stack of quarter orders pushed into saturation, with a vocal peak near 1 to 2 kHz.
  const p = []; for (let k = 1; k <= 16; k++) p.push([k * 0.25 * MOTOR_REF.hi * 0.5, -1.2 * k + (k % 4 === 0 ? 5 : k % 2 === 0 ? 2 : -3), 6 + k * 0.6]);
  const o = machine(16, sr, p, 14, 17), m = wander(o.length, 40, 160, 9);
  for (let i = 0; i < o.length; i++) o[i] *= 1 + 0.18 * m[i];
  drive(rms(o, 0.25), 3); return rms(level(o), 0.1);
} });

// ---- player: road and air. The two rumbles use the measured rolling-noise spectra (asphalt, then the dirt stretch).
const ROLL_ROAD = [[31.5, -66], [40, -60], [50, -56], [63, -53], [80, -52], [100, -51.5], [125, -50], [160, -52], [200, -54], [250, -52.5], [315, -55.5], [400, -60.5], [500, -64], [630, -58.5], [800, -63], [1000, -66.5], [1250, -68.5], [1600, -73], [2000, -74.5], [2500, -78], [3150, -81], [4000, -82], [5000, -85], [6300, -90], [8000, -92], [10000, -98]];
const ROLL_DIRT = [[31.5, -59], [40, -51.5], [50, -48], [63, -44], [80, -44], [100, -42.5], [125, -41.5], [160, -44], [200, -49], [250, -48], [315, -48], [400, -53], [500, -58.5], [630, -58], [800, -61], [1000, -64], [1250, -66.5], [1600, -68.5], [2000, -72.5], [2500, -72.5], [3150, -75], [4000, -78], [5000, -80], [6300, -81.5], [8000, -83], [10000, -87]];
const breathe = (o, lo, hi, depth, seed, pow = 1) => { const m = wander(o.length, lo, hi, seed); for (let i = 0; i < o.length; i++) o[i] *= Math.max(0.05, 1 + depth * (pow === 1 ? m[i] : Math.sign(m[i]) * Math.pow(Math.abs(m[i]), pow))); return rms(level(o), 0.1); };
add('rollRoad', { sr: LO, loop: true, gen: (sr) => breathe(shapedNoise(1 << 17, sr, curve(ROLL_ROAD), 21), 1, 40, 0.16, 22) });
add('rollDirt', { sr: LO, loop: true, gen: (sr) => {
  const o = breathe(shapedNoise(1 << 17, sr, curve(ROLL_DIRT), 23), 12, 60, 0.42, 24), rng = makeRng(25), T = o.length / sr;
  // Jolts: single wheel hits that make the whole body drum.
  for (let k = 0; k < 16; k++) { const g = 0.12 + rng() * 0.3; mix(o, sr, thump(sr, 0.16, 120 + rng() * 60, 62, 0.02, 0.035, g), rng() * T, 1, true); }
  return rms(level(o), 0.1);
} });
add('asphalt', { loop: true, gen: (sr) => breathe(shapedNoise(1 << 16, sr, curve([[80, -34], [300, -20], [700, -6], [1000, 0], [1500, -4], [2500, -10], [5000, -19], [9000, -30], [14000, -42]]), 31), 2, 30, 0.09, 32) });
add('dirt', { loop: true, gen: (sr) => {
  const o = breathe(shapedNoise(1 << 16, sr, curve([[100, -20], [250, -8], [500, -3], [1200, 0], [2500, -7], [5000, -14], [10000, -26]]), 33), 6, 50, 0.3, 34), rng = makeRng(35), T = o.length / sr, g = new Float32Array(o.length);
  grains(g, sr, rng, 900, { when: (r) => r() * T, f: [900, 6500], d: [0.004, 0.02], a: 3, noisy: 1, wrap: true });
  grains(g, sr, rng, 90, { when: (r) => r() * T, f: [260, 900], d: [0.01, 0.04], a: 2, gain: 2, noisy: 0.6, wrap: true });
  mix(o, sr, rms(g, 0.1), 0, 0.9); return rms(o, 0.1);
} });
add('sand', { loop: true, gen: (sr) => breathe(shapedNoise(1 << 16, sr, curve([[100, -26], [300, -12], [900, -4], [2200, 0], [4500, -3], [9000, -12], [14000, -24]]), 36), 4, 40, 0.22, 37) });
add('grass', { loop: true, gen: (sr) => {
  const n = 1 << 16, o = shapedNoise(n, sr, curve([[150, -26], [600, -14], [1800, -5], [4000, 0], [8000, -5], [14000, -16]]), 38), m = wander(n, 16, 70, 39);
  for (let i = 0; i < n; i++) o[i] *= 0.25 + Math.max(0, m[i]) ** 1.4; // stems whipping past one after another
  const rng = makeRng(40), T = n / sr, g = new Float32Array(n); grains(g, sr, rng, 260, { when: (r) => r() * T, f: [1500, 6000], d: [0.004, 0.018], a: 2, noisy: 1, wrap: true }); mix(o, sr, rms(g, 0.06), 0);
  return rms(level(o), 0.1);
} });
add('straw', { loop: true, gen: (sr) => {
  const n = 1 << 16, rng = makeRng(41), T = n / sr, g = new Float32Array(n), o = shapedNoise(n, sr, curve([[200, -26], [900, -12], [2600, -2], [5000, 0], [9000, -6], [14000, -18]]), 42);
  grains(g, sr, rng, 1500, { when: (r) => r() * T, f: [1800, 8500], d: [0.002, 0.012], a: 2.5, noisy: 1, wrap: true });
  breathe(o, 6, 60, 0.45, 43); mix(o, sr, rms(g, 0.1), 0, 1.1); return rms(level(o), 0.1);
} });
add('planks', { loop: true, gen: (sr) => {
  // Bridge deck and loose bricks: a run of hollow knocks, evenly spaced but never quite equal.
  const n = 1 << 16, T = n / sr, rng = makeRng(44), e = new Float32Array(n), knocks = 22;
  for (let k = 0; k < knocks; k++) { const t = ((k + (rng() - 0.5) * 0.18) * T) / knocks, x = resonate(contacts(sr, 0.12, rng, [[0, 1], [0.012 + rng() * 0.01, 0.5]], 0.0012), sr, [[140 + rng() * 40, 0.10, 1.2], [310 + rng() * 90, 0.07, 0.8], [720 + rng() * 240, 0.04, 0.35], [1500 + rng() * 600, 0.02, 0.2]]); mix(e, sr, x, t, 0.6 + rng() * 0.6, true); }
  rms(e, 0.1); mix(e, sr, shapedNoise(n, sr, curve([[80, -10], [200, 0], [600, -8], [2000, -22], [8000, -44]]), 45), 0, 0.5); return rms(level(e), 0.1);
} });
add('wind', { sr: LO, loop: true, stereo: true, gen: (sr) => [0, 1].map((c) => {
  const n = 1 << 17, o = shapedNoise(n, sr, curve([[25, -18], [45, -5], [90, 0], [250, -5], [700, -12], [2000, -21], [6000, -33], [11000, -48]]), 51 + c), m = wander(n, 3, 40, 53 + c * 2), h = wander(n, 60, 200, 54 + c * 2);
  for (let i = 0; i < n; i++) o[i] *= Math.max(0.12, 1 + 0.30 * m[i] + 0.16 * h[i]); // gusts plus buffeting
  return rms(level(o), 0.1);
}) });
add('hiss', { loop: true, stereo: true, gen: (sr) => [0, 1].map((c) => breathe(shapedNoise(1 << 16, sr, curve([[300, -30], [900, -14], [2200, -3], [4500, 0], [9000, -7], [15000, -20]]), 56 + c), 4, 60, 0.25, 58 + c)) });
add('canopy', { sr: LO, loop: true, gen: (sr) => {
  // Hood cloth and side curtain fluttering at 11 to 19 Hz.
  const n = 1 << 16, o = shapedNoise(n, sr, curve([[40, -14], [90, 0], [220, -3], [600, -12], [1500, -20], [5000, -36]]), 61), T = n / sr, rng = makeRng(62), e = new Float32Array(n);
  let t = 0; while (t < T) { const g = 0.4 + rng(), s = Math.floor(t * sr), d = Math.floor(sr * 0.035); for (let i = 0; i < d * 4; i++) e[(s + i) % n] += g * Math.exp(-i / d) * Math.min(1, i / 40); t += 0.052 + rng() * 0.04; }
  for (let i = 0; i < n; i++) o[i] *= 0.12 + e[i]; return rms(level(o), 0.1);
} });
add('rattle', { sr: LO, loop: true, gen: (sr) => {
  // Loose number plate, tool box lid, chrome rail: tiny metallic ticks in clusters.
  const n = 1 << 17, rng = makeRng(63), T = n / sr, o = new Float32Array(n);
  for (let k = 0; k < 58; k++) { const t0 = rng() * T, m = rng.int(2, 7), f = [[620, 1500], [1500, 2600], [2600, 5200]][Math.floor(rng() ** 1.6 * 3)]; grains(o, sr, rng, m, { when: (r, i) => t0 + i * (0.014 + r() * 0.012), f, d: [0.015, 0.07], a: 1.2, gain: 0.5 + rng(), noisy: 0.5, wrap: true }); }
  grains(o, sr, rng, 150, { when: (r) => r() * T, f: [180, 480], d: [0.02, 0.05], a: 2, gain: 1.6, noisy: 0.4, wrap: true });
  return rms(level(o), 0.06);
} });
add('squeal', { loop: true, gen: (sr) => {
  // Rubber on tar: a few unstable tones close together, always wavering, over a tearing noise.
  const n = 1 << 16, o = new Float32Array(n);
  [[830, 1, 71], [1090, 0.7, 73], [1660, 0.34, 75], [2260, 0.16, 77]].forEach(([f, g, s]) => { const w = wander(n, 4, 40, s), a = wander(n, 6, 60, s + 1), base = Math.round((f * n) / sr) / n; let p = 0, drift = 0; for (let i = 0; i < n; i++) drift += w[i]; drift /= n; for (let i = 0; i < n; i++) { p += TAU * (base + ((w[i] - drift) * f * 0.018) / sr); o[i] += g * Math.max(0.1, 1 + 0.45 * a[i]) * (Math.sin(p) + 0.25 * Math.sin(2 * p)); } });
  rms(o, 0.1); mix(o, sr, breathe(shapedNoise(n, sr, curve([[300, -18], [900, 0], [2000, -3], [5000, -12], [11000, -26]]), 78), 10, 70, 0.35, 79), 0, 0.55); return rms(level(o), 0.1);
} });
add('scrub', { loop: true, gen: (sr) => {
  const o = breathe(shapedNoise(1 << 16, sr, curve([[90, -14], [260, -2], [700, 0], [1800, -4], [4500, -9], [10000, -22]]), 81), 14, 90, 0.45, 82), g = new Float32Array(o.length), T = o.length / sr;
  grains(g, sr, makeRng(83), 700, { when: (r) => r() * T, f: [700, 5000], d: [0.003, 0.02], a: 2.5, noisy: 1, wrap: true }); mix(o, sr, rms(g, 0.1), 0, 0.7); return rms(level(o), 0.1);
} });
add('brake', { loop: true, gen: (sr) => {
  const n = 1 << 16, o = machine(16, sr, [[1210, -4, 3], [2420, 0, 4], [2467, -8, 5], [3630, -9, 6], [4840, -15, 8], [6050, -22, 9]], 85), m = wander(n, 3, 24, 86); for (let i = 0; i < n; i++) o[i] *= Math.max(0, 0.8 + 0.5 * m[i]); return rms(level(o), 0.08);
} });
add('boost', { sr: HI, loop: true, gen: (sr) => {
  const n = 1 << 16, o = shapedNoise(n, sr, curve([[40, -8], [80, 0], [160, -3], [420, -6], [900, -8], [1800, -12], [3600, -14], [7000, -21], [14000, -36]]), 91), m = wander(n, 30, 140, 92), g = wander(n, 3, 14, 93);
  for (let i = 0; i < n; i++) o[i] *= Math.max(0.2, 1 + 0.32 * m[i] + 0.12 * g[i]);
  drive(rms(o, 0.3), 2.6); rms(o, 0.1); mix(o, sr, machine(16, sr, [[620, -4, 9], [930, -7, 12], [1395, -9, 16], [2790, -14, 26]], 94), 0, 0.32); return rms(level(o), 0.1);
} });
add('boostOn', { n: 2, gen: (sr, rng) => {
  const o = buf(sr, 0.9), h = biquad(white(o.length, rng.int(1, 1e6)), sr, 'hp', 200); sweep(h, sr, 'lp', (t) => 400 + 6500 * Math.min(1, t / 0.13) * Math.exp(-t * 2.2), 1.1); shape(h, sr, [[0, 0], [0.05, 0.5], [0.13, 1], [0.35, 0.45], [0.9, 0]], 1.6);
  mix(o, sr, peak(h, 0.7)); mix(o, sr, thump(sr, 0.5, 120, 44, 0.06, 0.16, 0.8), 0.05); mix(o, sr, glide(sr, 0.55, [[0, 420], [0.4, 1700], [0.55, 1900]], [[0, 0], [0.2, 0.10], [0.55, 0]], [1, 0.5, 0.2]), 0.02);
  return edges(peak(drive(o, 1.6), 0.9), sr, 0.002, 0.08);
} });
add('boostOff', { n: 2, gen: (sr, rng) => {
  const o = buf(sr, 1.1), h = white(o.length, rng.int(1, 1e6)); sweep(h, sr, 'bp', (t) => 700 + 4200 * Math.exp(-t * 5), 0.8); shape(h, sr, [[0, 0], [0.012, 1], [0.18, 0.4], [0.7, 0]], 1.5); mix(o, sr, peak(h, 0.55));
  for (let k = 0, t = 0.06; k < 5; k++, t += 0.05 + rng() * 0.12) { const p = burst(sr, 0.08, 500 + rng() * 700, 0.6, 0.012, rng.int(1, 1e6), 'lp'); peak(p, 1); mix(o, sr, p, t, 0.55 * Math.pow(0.75, k)); mix(o, sr, thump(sr, 0.09, 190, 80, 0.012, 0.02, 0.5), t, Math.pow(0.75, k)); }
  return edges(peak(o, 0.85), sr, 0.001, 0.15);
} });
// ---- suspension and body noises, triggered by wheel movement
add('creak', { n: 4, gen: (sr, rng) => {
  // Leaf spring: stick-slip ticks that speed up and slow down through a woody metal body.
  const d = 0.22 + rng() * 0.16, e = buf(sr, d + 0.1), f = 1 + rng() * 0.6; let t = 0.005;
  while (t < d) { const u = t / d; e[Math.floor(t * sr)] += (0.5 + rng() * 0.5) * Math.sin(Math.PI * u); t += 1 / (180 + 260 * Math.sin(Math.PI * u) * f); }
  const o = resonate(e, sr, [[640 * f, 0.03, 1], [1180 * f, 0.03, 0.9], [1930 * f, 0.02, 0.7], [3100, 0.015, 0.35]]); return edges(peak(o, 0.7), sr, 0.004, 0.05);
} });
add('clunk', { n: 5, gen: (sr, rng) => {
  const d = 0.34, o = buf(sr, d); lay(o, sr, resonate(contacts(sr, d, rng, bounce(rng, 3, 0.012, 0.028, 0.5), 0.0006), sr, [[205 + rng() * 60, 0.10, 1.1], ...randomModes(rng, 14, 340, 3800, 0.13, 0.04, 0.1)]), 0.75); lay(o, sr, thump(sr, 0.2, 140, 62, 0.018, 0.04), 0.5); return edges(o, sr, 0.0005, 0.06);
} });
add('jingle', { n: 4, gen: (sr, rng) => {
  const d = 0.5, e = contacts(sr, d, rng, bounce(rng, 9, 0.004, 0.03, 0.8), 0.0005); return edges(peak(resonate(e, sr, randomModes(rng, 14, 900, 6200, 0.22, 0.08, 0.2)), 0.7), sr, 0.0005, 0.08);
} });
add('land', { n: 3, gen: (sr, rng) => {
  const d = 0.95, o = buf(sr, d); lay(o, sr, resonate(contacts(sr, d, rng, bounce(rng, 9, 0.03, 0.045, 0.76), 0.0006), sr, [[150, 0.14, 1.1], ...randomModes(rng, 26, 260, 4600, 0.3, 0.08, 0.05)]), 0.6);
  lay(o, sr, thump(sr, 0.4, 125, 46, 0.032, 0.075), 0.75); lay(o, sr, burst(sr, 0.2, 700, 0.5, 0.03, seed(rng), 'lp'), 0.6); return edges(drive(o, 1.3), sr, 0.0008, 0.15);
} });
add('sputter', { loop: true, gen: (sr) => {
  // Arcing controller: crackle in ragged groups.
  const n = 1 << 16, rng = makeRng(101), T = n / sr, o = new Float32Array(n);
  for (let k = 0; k < 18; k++) { const t0 = rng() * T, m = rng.int(4, 26); grains(o, sr, rng, m, { when: (r) => t0 + r() * r() * 0.12, f: [1400, 9000], d: [0.0015, 0.006], a: 1.2, noisy: 1, wrap: true }); mix(o, sr, thump(sr, 0.05, 240, 110, 0.01, 0.012, 0.22), t0, 1, true); }
  return rms(level(o), 0.05);
} });
add('drag', { loop: true, gen: (sr) => {
  // Bent mudguard on the tyre: a rasp that comes round once per turn (WHEEL_TURNS turns per loop).
  const n = 1 << 16, o = resonate(breathe(shapedNoise(n, sr, curve([[200, -16], [800, 0], [3000, -3], [9000, -16]]), 103), 20, 140, 0.5, 104), sr, randomModes(makeRng(105), 16, 420, 5200, 0.05, 0.015, 0.3)), T = n / sr;
  for (let i = 0; i < n; i++) { const u = ((i / sr) / T * WHEEL_TURNS) % 1; o[i] *= 0.16 + 0.84 * Math.pow(Math.max(0, Math.sin(Math.PI * u)), 3); } return rms(level(o), 0.08);
} });
add('wobble', { loop: true, gen: (sr) => {
  const n = 1 << 16, T = n / sr, rng = makeRng(107), o = new Float32Array(n); // flat tyre slap
  for (let k = 0; k < WHEEL_TURNS; k++) { const t = (k * T) / WHEEL_TURNS; mix(o, sr, thump(sr, 0.12, 130, 58, 0.018, 0.028), t, 1, true); mix(o, sr, burst(sr, 0.08, 720, 0.6, 0.014, 108 + k), t + 0.006, 1.3 + rng() * 0.6, true); }
  return rms(level(o), 0.1);
} });

// ---- horns for the player (held) and for traffic (single toots)
add('hornReal', { sr: HI, loop: true, gen: (sr) => hornReal(sr) });
add('hornBulb', { n: 2, gen: (sr, rng, v) => {
  // Brass reed squeezed by hand: pitch and loudness follow the squeeze.
  const f = 318 + v * 14, d = 0.42, o = voice(sr, d, { pitch: [[0, f * 0.86], [0.05, f * 1.04], [0.24, f], [d, f * 0.8]], amp: [[0, 0], [0.018, 1], [0.2, 0.85], [0.34, 0.3], [d, 0]], formants: [[0, 620, 1350, 2500], [0.06, 980, 1750, 3100], [d, 640, 1300, 2600]], effort: 1, rough: 0.05, breath: 0.1, seed: 5 + v, bw: 1.6 });
  return edges(peak(drive(o, 1.6), 0.85), sr, 0.001, 0.03);
} });
add('hornBulbUp', { gen: (sr) => { // air drawn back in
  const d = 0.2, o = voice(sr, d, { pitch: [[0, 250], [0.1, 285], [d, 260]], amp: [[0, 0], [0.05, 0.7], [d, 0]], formants: [[0, 480, 1200, 2400], [d, 420, 1100, 2300]], effort: 0.3, breath: 0.8, seed: 8, bw: 2 }); return edges(peak(o, 0.35), sr, 0.004, 0.03);
} });
add('hornAir', { sr: HI, loop: true, gen: (sr) => hornAir(sr, [293, 369], 111) });
add('hornTune', { sr: HI, loop: true, gen: (sr) => hornTune(sr, TUNES.player, 466, 0.125, 3, true) });

// ---- impacts by material
/** Adds a layer at a chosen peak level, so balances are set by ear-like numbers and not by accident. */
const lay = (o, sr, x, pk, t = 0) => mix(o, sr, peak(x, pk), t);
const seed = (rng) => rng.int(1, 1e6);
add('hitMetal', { n: 5, gen: (sr, rng, v) => {
  // Sheet body crumpling: one blow, then folds popping while the metal gives way.
  const d = 0.95, hits = [[0.001, 1.3]]; let t = 0.004; while (t < 0.36) { t += 0.002 + rng() * 0.014 * (1 + t * 5); hits.push([t, (0.3 + rng() * 0.8) * Math.exp(-t * 6)]); }
  const o = buf(sr, d), m = resonate(contacts(sr, d, rng, hits, 0.0005), sr, [...randomModes(rng, 40, 210, 6200, 0.34, 0.07, 0.08), [118 + v * 9, 0.14, 1.1]]);
  drive(peak(m, 1), 2.6); lay(o, sr, m, 0.8); lay(o, sr, thump(sr, 0.35, 160, 52, 0.028, 0.07), 0.55); lay(o, sr, burst(sr, 0.25, 2100, 0.3, 0.03, seed(rng)), 0.5);
  grains(o, sr, rng, 70, { when: (r) => 0.05 + r() * 0.7, f: [900, 6500], d: [0.01, 0.05], a: 2, gain: 0.3, fall: 0.3, noisy: 0.3 }); // bits falling on the road
  return edges(o, sr, 0.0003, 0.15);
} });
add('hitTin', { n: 4, gen: (sr, rng) => {
  // Corrugated sheet: very dense long modes, struck again and again as it flaps against its frame.
  const d = 1.6, o = resonate(contacts(sr, d, rng, bounce(rng, 12, 0.018, 0.065, 0.84), 0.0006), sr, randomModes(rng, 58, 190, 8200, 1.15, 0.3, -0.05));
  const w = wander(o.length, 6, 14, seed(rng)); for (let i = 0; i < o.length; i++) o[i] *= 1 + 0.2 * w[i];
  drive(peak(o, 1), 1.7); peak(o, 0.85); lay(o, sr, thump(sr, 0.25, 170, 80, 0.02, 0.045), 0.3); return edges(o, sr, 0.0003, 0.3);
} });
add('hitConcrete', { n: 4, gen: (sr, rng) => {
  const d = 0.8, o = buf(sr, d); lay(o, sr, thump(sr, 0.4, 150, 48, 0.02, 0.06), 0.7); lay(o, sr, burst(sr, 0.18, 1900, 0.3, 0.014, seed(rng), 'lp'), 0.75); lay(o, sr, resonate(contacts(sr, 0.2, rng, [[0, 1]], 0.0004), sr, [[320, 0.05, 1], [760, 0.035, 1], [1850, 0.025, 1], [3100, 0.016, 0.7]]), 0.5);
  grains(o, sr, rng, 170, { when: (r) => 0.015 + r() ** 1.6 * 0.6, f: [1300, 7500], d: [0.004, 0.02], a: 2.5, gain: 0.42, fall: 0.2, noisy: 0.9 }); return edges(drive(o, 1.3), sr, 0.0003, 0.12);
} });
add('hitBrick', { n: 4, gen: (sr, rng) => {
  const d = 1.2, o = buf(sr, d); lay(o, sr, thump(sr, 0.3, 165, 58, 0.018, 0.05), 0.6); lay(o, sr, burst(sr, 0.2, 2100, 0.3, 0.018, seed(rng), 'lp'), 0.7);
  // Bricks knocking on bricks: short, clinky, no ring, each tumble weaker than the last.
  for (let k = 0; k < 20; k++) { const t = 0.012 + rng() ** 1.6 * 0.9; lay(o, sr, resonate(contacts(sr, 0.08, rng, [[0, 1]], 0.0004), sr, [[900 + rng() * 700, 0.032, 1], [2100 + rng() * 1200, 0.024, 0.8], [360 + rng() * 120, 0.035, 0.6]]), 0.5 * Math.exp(-t / 0.36) * (0.4 + rng() * 0.6), t); }
  grains(o, sr, rng, 260, { when: (r) => 0.02 + r() ** 1.3 * 1.0, f: [1500, 8000], d: [0.003, 0.014], a: 2.5, gain: 0.4, fall: 0.35, noisy: 0.9 }); return edges(drive(o, 1.2), sr, 0.0003, 0.12);
} });
add('hitWood', { n: 4, gen: (sr, rng) => {
  const d = 0.8, o = buf(sr, d), hits = [[0.001, 1.2]]; for (let k = 0; k < 7; k++) hits.push([0.01 + rng() * 0.12, 0.35 + rng() * 0.6]);
  lay(o, sr, resonate(contacts(sr, d, rng, hits, 0.0004), sr, [[175 + rng() * 40, 0.09, 1.2], [390 + rng() * 90, 0.08, 1.3], [820 + rng() * 200, 0.055, 1.2], [1600 + rng() * 400, 0.04, 1], [2900 + rng() * 700, 0.025, 0.8]]), 0.85);
  const c = biquad(white(Math.floor(sr * 0.18), seed(rng)), sr, 'hp', 1300); let on = 0; for (let i = 0; i < c.length; i++) { if (rng() < 0.0016) on = 1; on *= 0.985; c[i] *= on; } c[0] = 0; lay(o, sr, decay(c, sr, 0.09), 0.6, 0.003);
  grains(o, sr, rng, 90, { when: (r) => 0.03 + r() ** 1.4 * 0.6, f: [800, 4200], d: [0.006, 0.028], a: 2.2, gain: 0.4, fall: 0.22, noisy: 0.6 }); return edges(o, sr, 0.0003, 0.1);
} });
add('hitBamboo', { n: 5, gen: (sr, rng, v) => {
  // Hollow stem: a clear "tok", then the split running along the fibres.
  const d = 0.6, o = buf(sr, d), f = 430 + v * 70 + rng() * 40;
  lay(o, sr, resonate(contacts(sr, d, rng, [[0.0005, 1], [0.018 + rng() * 0.01, 0.8], [0.05 + rng() * 0.03, 0.5]], 0.0004), sr, [[f, 0.095, 1.4], [f * 2.32, 0.055, 1], [f * 4.1, 0.03, 0.7], [f * 0.52, 0.06, 0.6]]), 0.85);
  grains(o, sr, rng, 170, { when: (r) => 0.002 + r() ** 1.8 * 0.3, f: [1700, 8000], d: [0.002, 0.009], a: 1.8, gain: 0.55, fall: 0.11, noisy: 1 }); return edges(o, sr, 0.0002, 0.08);
} });
add('hitGlass', { n: 3, gen: (sr, rng) => {
  const d = 1.3, o = buf(sr, d); lay(o, sr, biquad(burst(sr, 0.12, 3800, 0.3, 0.018, seed(rng)), sr, 'hp', 900), 0.7);
  for (let k = 0; k < 40; k++) { const t = rng() ** 2 * 0.9, f = 2100 * Math.pow(4.4, rng()); lay(o, sr, resonate(contacts(sr, 0.22, rng, [[0, 1]], 0.0002), sr, [[f, 0.05 + rng() * 0.13, 1], [f * 1.47, 0.04 + rng() * 0.06, 0.6], [f * 2.09, 0.03, 0.4]]), 0.4 * (0.25 + rng() * 0.75) * Math.exp(-t / 0.4), t); }
  grains(o, sr, rng, 420, { when: (r) => r() ** 1.6 * 1.1, f: [3200, 12000], d: [0.004, 0.03], a: 2.5, gain: 0.32, fall: 0.35, noisy: 0.25 }); return edges(o, sr, 0.0002, 0.2);
} });
add('hitClay', { n: 4, gen: (sr, rng) => {
  const d = 0.95, o = buf(sr, d), f = 330 + rng() * 260; lay(o, sr, resonate(contacts(sr, 0.3, rng, [[0.0005, 1]], 0.0005), sr, [[f, 0.06, 1.3], [f * 1.9, 0.05, 1], [f * 3.2, 0.035, 0.9], [f * 5.1, 0.02, 0.6]]), 0.8); lay(o, sr, burst(sr, 0.09, 2300, 0.4, 0.01, seed(rng)), 0.5);
  for (let k = 0; k < 24; k++) { const t = 0.004 + rng() ** 1.7 * 0.65; lay(o, sr, resonate(contacts(sr, 0.09, rng, [[0, 1]], 0.0003), sr, [[1100 + rng() * 2000, 0.05, 1], [2700 + rng() * 2200, 0.035, 0.8]]), 0.5 * Math.exp(-t / 0.22) * (0.35 + rng() * 0.65), t); }
  grains(o, sr, rng, 110, { when: (r) => r() ** 1.5 * 0.7, f: [1500, 7000], d: [0.004, 0.02], a: 2.5, gain: 0.3, fall: 0.25, noisy: 0.6 }); return edges(o, sr, 0.0002, 0.1);
} });
add('hitFruit', { n: 4, gen: (sr, rng) => {
  const d = 0.65, o = buf(sr, d);
  for (let k = 0, t = 0; k < 6; k++, t += 0.03 + rng() * 0.06) { const s = white(Math.floor(sr * 0.13), seed(rng)), f0 = 380 + rng() * 350, up = 700 + rng() * 1100; sweep(s, sr, 'bp', (x) => f0 + up * Math.sin(Math.min(1, x / 0.09) * Math.PI * 0.5), 2.2); shape(s, sr, [[0, 0], [0.008, 1], [0.05, 0.5], [0.13, 0]]); lay(o, sr, s, 0.6 * Math.pow(0.8, k), t); lay(o, sr, thump(sr, 0.12, 230, 95, 0.013, 0.025), 0.5 * Math.pow(0.78, k), t); }
  grains(o, sr, rng, 60, { when: (r) => 0.03 + r() * 0.45, f: [600, 2600], d: [0.006, 0.02], a: 2, gain: 0.3, fall: 0.2, noisy: 0.4 }); return edges(o, sr, 0.001, 0.08);
} });
add('hitCloth', { n: 3, gen: (sr, rng) => {
  const d = 0.65, o = buf(sr, d); for (let k = 0; k < 4; k++) { const s = biquad(white(Math.floor(sr * 0.16), rng.int(1, 1e6)), sr, 'bp', 480 + rng() * 700, 0.5); shape(s, sr, [[0, 0], [0.012, 1], [0.05, 0.35], [0.16, 0]], 1.4); mix(o, sr, peak(s, 0.7), k * (0.07 + rng() * 0.05), 1 - k * 0.22); }
  mix(o, sr, thump(sr, 0.12, 140, 70, 0.02, 0.03, 0.4)); return edges(peak(o, 0.75), sr, 0.002, 0.1);
} });
add('hitHay', { n: 4, gen: (sr, rng) => {
  const d = 0.8, o = biquad(white(Math.floor(sr * d), seed(rng)), sr, 'bp', 1900, 0.35); shape(o, sr, [[0, 0], [0.02, 1], [0.12, 0.5], [d, 0]], 1.6); peak(o, 0.4); lay(o, sr, thump(sr, 0.25, 130, 65, 0.03, 0.05), 0.4);
  grains(o, sr, rng, 700, { when: (r) => r() ** 1.5 * 0.7, f: [1800, 9000], d: [0.002, 0.009], a: 2, gain: 0.4, fall: 0.3, noisy: 1 }); return edges(o, sr, 0.001, 0.12);
} });
add('hitTree', { n: 3, gen: (sr, rng) => {
  const d = 1.4, o = buf(sr, d); lay(o, sr, thump(sr, 0.4, 135, 52, 0.022, 0.07), 0.65); lay(o, sr, resonate(contacts(sr, 0.3, rng, [[0, 1.2], [0.02, 0.6], [0.06, 0.5]], 0.0005), sr, [[210, 0.08, 1.1], [480, 0.055, 1.1], [1100, 0.035, 0.9], [2300, 0.02, 0.6]]), 0.75);
  const l = biquad(white(o.length, seed(rng)), sr, 'bp', 3600, 0.5), m = wander(o.length, 8, 40, seed(rng)); for (let i = 0; i < l.length; i++) l[i] *= Math.max(0.1, 1 + 0.6 * m[i]); shape(l, sr, [[0, 0], [0.09, 1], [0.4, 0.5], [d, 0]], 1.3); lay(o, sr, l, 0.45);
  grains(o, sr, rng, 260, { when: (r) => 0.02 + r() * 1.0, f: [1500, 7000], d: [0.003, 0.012], a: 2.5, gain: 0.4, fall: 0.45, noisy: 1 }); return edges(o, sr, 0.0004, 0.25);
} });
add('hitDirt', { n: 3, gen: (sr, rng) => { const d = 0.55, o = buf(sr, d); lay(o, sr, thump(sr, 0.35, 135, 50, 0.022, 0.06), 0.75); lay(o, sr, burst(sr, 0.2, 1300, 0.4, 0.028, seed(rng), 'lp'), 0.65); grains(o, sr, rng, 240, { when: (r) => 0.005 + r() ** 1.5 * 0.45, f: [600, 4500], d: [0.003, 0.012], a: 2.5, gain: 0.4, fall: 0.18, noisy: 1 }); return edges(o, sr, 0.0006, 0.1); } });
add('sub', { gen: (sr) => edges(peak(drive(thump(sr, 0.7, 96, 34, 0.05, 0.17, 1), 1.8), 0.9), sr, 0.002, 0.12) }); // weight under the biggest crashes
add('splash', { n: 2, gen: (sr, rng) => {
  const d = 1.7, o = white(Math.floor(sr * d), rng.int(1, 1e6)); sweep(o, sr, 'lp', (t) => 700 + 5200 * Math.exp(-t * 2.6), 0.6); shape(o, sr, [[0, 0], [0.03, 1], [0.25, 0.45], [d, 0]], 1.5); peak(o, 0.6); mix(o, sr, thump(sr, 0.4, 110, 50, 0.04, 0.09, 0.9));
  for (let k = 0; k < 60; k++) { const t = 0.05 + rng() ** 1.3 * 1.4, f = 350 * Math.pow(6, rng()), l = 0.02 + rng() * 0.05; mix(o, sr, glide(sr, l, [[0, f], [l, f * 1.5]], [[0, 0], [l * 0.2, 1], [l, 0]]), t, 0.10 * (1 - t * 0.5)); } return edges(peak(o, 0.88), sr, 0.001, 0.3);
} });

// ---- scraping, held while sparks fly
add('grindMetal', { loop: true, gen: (sr) => {
  const n = 1 << 16, ex = breathe(shapedNoise(n, sr, curve([[200, -12], [900, 0], [3500, -2], [9000, -12]]), 121), 30, 260, 0.6, 122), two = new Float32Array(n * 2); two.set(ex); two.set(ex, n);
  const o = resonate(two, sr, randomModes(makeRng(123), 26, 520, 6800, 0.10, 0.03, 0.15)).slice(n); rms(o, 0.2); drive(o, 1.8); return rms(level(o), 0.1);
} });
add('grindHard', { loop: true, gen: (sr) => { const o = breathe(shapedNoise(1 << 16, sr, curve([[120, -6], [400, 0], [1200, -3], [3500, -8], [9000, -22]]), 125), 24, 200, 0.55, 126), g = new Float32Array(o.length), T = o.length / sr; grains(g, sr, makeRng(127), 420, { when: (r) => r() * T, f: [600, 5000], d: [0.004, 0.02], a: 2, noisy: 1, wrap: true }); mix(o, sr, rms(g, 0.07), 0); return rms(level(o), 0.1); } });

// ---- big moments
add('wreck', { n: 2, gen: (sr, rng, v) => {
  const d = 2.6, o = buf(sr, d), g = (name, seed) => BANK[name].gen(sr, makeRng(seed), v);
  mix(o, sr, g('hitMetal', 500 + v), 0, 1); mix(o, sr, g('hitMetal', 510 + v), 0.13, 0.8); mix(o, sr, g('hitGlass', 520 + v), 0.06, 0.55); mix(o, sr, g('hitTin', 530 + v), 0.3, 0.4); mix(o, sr, g('clunk', 540 + v), 0.62, 0.6); mix(o, sr, g('jingle', 550 + v), 0.95, 0.35); mix(o, sr, g('clunk', 560 + v), 1.2, 0.3);
  mix(o, sr, thump(sr, 0.9, 100, 32, 0.07, 0.22, 1)); mix(o, sr, glide(sr, 1.9, [[0, 1500], [0.5, 640], [1.9, 60]], [[0, 0], [0.15, 0.1], [1.2, 0.07], [1.9, 0]], [1, 0.5, 0.35, 0.2]), 0.25); // motor running down
  return edges(peak(drive(o, 1.4), 0.93), sr, 0.0005, 0.4);
} });
add('repair', { gen: (sr) => {
  const o = buf(sr, 2.5), rng = makeRng(601);
  for (const t0 of [0.02, 0.5, 0.95]) for (let k = 0; k < 9; k++) mix(o, sr, resonate(contacts(sr, 0.05, rng, [[0, 1], [0.004, 0.5]], 0.0003), sr, [[2300 + rng() * 80, 0.02, 1], [4100, 0.015, 0.8], [1250, 0.02, 0.5]]), t0 + k * (0.034 + 0.001 * k), 0.32 + 0.1 * rng());
  [1.36, 1.64, 1.92].forEach((t, i) => { const h = resonate(contacts(sr, 0.5, rng, [[0, 1]], 0.0004), sr, [[1240 + i * 12, 0.34, 1], [2710, 0.24, 0.8], [3560, 0.18, 0.55], [5230, 0.12, 0.35], [390, 0.07, 1.2]]); mix(o, sr, peak(h, 0.8), t, 0.9 - i * 0.1); });
  return edges(peak(o, 0.8), sr, 0.0005, 0.2);
} });
add('whoosh', { n: 3, gen: (sr, rng) => {
  // Something big going by a hand's width away: swell, Doppler drop, wake.
  const d = 0.8, o = white(Math.floor(sr * d), rng.int(1, 1e6)); sweep(o, sr, 'bp', (t) => 380 + 1500 / (1 + Math.exp((t - 0.27) * 26)) * (0.6 + t * 1.2), 0.7); shape(o, sr, [[0, 0], [0.16, 0.35], [0.27, 1], [0.4, 0.45], [d, 0]], 1.4); peak(o, 0.7); mix(o, sr, thump(sr, 0.5, 90, 45, 0.1, 0.13, 0.4), 0.2); return edges(peak(o, 0.8), sr, 0.02, 0.2);
} });

// ---- traffic horns and bells
add('honkBus', { n: 3, gen: (sr, rng, v) => toot(sr, hornAir(sr, [[277, 349], [262, 330], [311, 392]][v], 130 + v), [0.95, 0.5, 1.5][v], { scoop: 0.09, att: 0.03, rel: 0.09 }) });
add('honkTruck', { n: 3, gen: (sr, rng, v) => edges(hornTune(sr, TUNES.truck[v], [392, 370, 349][v], 0.135, 7 + v), sr, 0.002, 0.05) });
add('honkCng', { n: 3, gen: (sr, rng, v) => { // thin reed beep, double or single
  const l = hornAir(sr, [[515], [548], [488]][v], 140 + v, 0.01); biquad(l, sr, 'hp', 500); const o = buf(sr, 0.62); if (v === 1) mix(o, sr, toot(sr, l, 0.5, { scoop: 0.03, att: 0.008 })); else { mix(o, sr, toot(sr, l, 0.17, { scoop: 0.03, att: 0.008, rel: 0.02 })); mix(o, sr, toot(sr, l, 0.26, { scoop: 0.03, att: 0.008, rel: 0.02 }), 0.26); } return peak(o, 0.6); } });
add('honkMoto', { n: 3, gen: (sr, rng, v) => { const l = hornAir(sr, [[402], [430, 507], [388]][v], 150 + v, 0.01); return peak(toot(sr, l, [0.22, 0.45, 0.32][v], { scoop: 0.02, att: 0.006, rel: 0.02 }), 0.6); } });
add('honkCar', { n: 3, gen: (sr, rng, v) => { const l = hornAir(sr, [[415, 498], [350, 440], [440, 554]][v], 160 + v, 0.01), o = buf(sr, 0.9); mix(o, sr, toot(sr, l, 0.3, { scoop: 0.015, att: 0.008, rel: 0.03 })); if (v) mix(o, sr, toot(sr, l, 0.42, { scoop: 0.015, att: 0.008, rel: 0.03 }), 0.4); return peak(o, 0.62); } });
add('honkEasy', { n: 3, sr: HI, gen: (sr, rng, v) => { // the same beeper as the player's, in the measured burst rhythm
  const l = hornReal(sr), o = buf(sr, 1.15), r = [1, 0.955, 1.04][v]; [[0.02, 0.4], [0.54, 0.58]].slice(0, v === 1 ? 1 : 2).forEach(([t, d]) => { const b = buf(sr, d * 1.1); for (let i = 0; i < b.length; i++) { const x = i * r, j = x | 0, u = x - j; b[i] = l[j % l.length] * (1 - u) + l[(j + 1) % l.length] * u; } mix(o, sr, shape(b.slice(0, Math.floor(d * sr)), sr, [[0, 0], [0.006, 1], [d - 0.008, 1], [d, 0]]), t); }); return peak(o, 0.6); } });
add('honkBell', { n: 4, sr: HI, gen: (sr, rng, v) => {
  // Rickshaw and bicycle bell: a spinning striker, two or three thumb strokes.
  const o = buf(sr, 1.3), f = [2350, 2620, 2090, 2840][v], h = bell(sr, 0.7, f, 0.75, 170 + v, [[1, 1], [1.51, 0.5], [2.62, 0.5], [3.9, 0.22]]); peak(h, 1); const st = v === 2 ? [0, 0.24, 0.46] : [0, 0.27];
  for (const t0 of st) for (let k = 0; k < 6; k++) mix(o, sr, h, t0 + k * (0.029 + k * 0.0016), 0.5 * Math.pow(0.8, k) * (0.8 + rng() * 0.4)); return edges(peak(o, 0.6), sr, 0.0003, 0.3);
} });
add('honkVan', { n: 2, gen: (sr, rng, v) => { const o = BANK.hornBulb.gen(sr, rng, v), p = buf(sr, 0.9); mix(p, sr, o); mix(p, sr, o, 0.36, 0.85); return edges(peak(p, 0.6), sr); } });

// ---- voices: startled people jumping clear. Surprise, never pain.
const shout = (sr, seed, kind, f, v) => {
  const forms = [
    { d: 0.34, m: [[0, 'e'], [0.12, 'e'], [0.34, 'i']], p: [[0, 1], [0.1, 1.35], [0.34, 0.95]] }, // ey!
    { d: 0.52, m: [[0, 'a'], [0.15, 'a'], [0.2, 'E'], [0.24, 'e'], [0.52, 'e']], p: [[0, 1], [0.13, 1.18], [0.2, 0.92], [0.32, 1.3], [0.52, 0.85]], dip: 0.2 }, // are!
    { d: 0.36, m: [[0, 'o'], [0.16, 'O'], [0.36, 'i']], p: [[0, 0.95], [0.14, 1.32], [0.36, 1]] }, // oi!
    { d: 0.6, m: [[0, '@'], [0.1, 'a'], [0.6, 'a']], p: [[0, 1.05], [0.12, 1.4], [0.6, 0.82]] }, // aah, falling
    { d: 0.66, m: [[0, 'o'], [0.2, 'o'], [0.26, 'E'], [0.32, 'e'], [0.66, 'e']], p: [[0, 0.95], [0.16, 1.1], [0.26, 0.92], [0.42, 1.36], [0.66, 0.9]], dip: 0.26 }, // o re!
  ][v % 5];
  const amp = [[0, 0], [0.025, 1], [forms.d * 0.6, 0.85], [forms.d, 0]];
  if (forms.dip) amp.splice(2, 0, [forms.dip - 0.03, 0.9], [forms.dip, 0.3], [forms.dip + 0.035, 1]); // tapped r
  const o = voice(sr, forms.d, { pitch: forms.p.map(([t, r]) => [t, r * f]), amp, mouth: forms.m, kind, effort: 0.95, rough: 0.1, breath: 0.1, seed });
  return edges(peak(drive(peak(o, 0.8), 1.3), 0.8), sr, 0.002, 0.04);
};
/** Who shouts in each variant of 'dodge', so a call can match the person seen. */
export const SHOUTERS = ['man', 'man', 'woman', 'man', 'child', 'man', 'woman', 'man', 'man', 'child', 'woman', 'man', 'man', 'woman'];
add('dodge', { n: SHOUTERS.length, gen: (sr, rng, v) => { const k = SHOUTERS[v], f = { man: 175, woman: 290, child: 345 }[k] * (0.88 + rng() * 0.3); return shout(sr, 700 + v, k, f, v); } });
add('kids', { n: 6, gen: (sr, rng, v) => { // children playing far off: calls and laughter
  const o = buf(sr, 2.2); for (let k = 0; k < 4; k++) { const t = k * 0.42 + rng() * 0.3, f = 340 + rng() * 130;
    if (rng() < 0.4) { for (let j = 0; j < 5; j++) mix(o, sr, voice(sr, 0.11, { pitch: [[0, f * (1.2 - j * 0.05)], [0.11, f * (1.02 - j * 0.05)]], amp: [[0, 0], [0.02, 1], [0.11, 0]], mouth: [[0, 'a'], [0.11, '@']], kind: 'child', breath: 0.35, effort: 0.6, seed: 800 + v * 40 + k * 7 + j }), t + j * 0.15, 0.7); } else mix(o, sr, shout(sr, 830 + v * 9 + k, 'child', f, rng.int(0, 4)), t, 0.5 + rng() * 0.5); } return edges(peak(o, 0.6), sr, 0.005, 0.1);
} });
add('hawker', { n: 7, gen: (sr, rng, v) => {
  // Market calls as sung syllables on two or three notes, no words in them.
  const kind = v % 3 === 2 ? 'woman' : 'man', f = (kind === 'man' ? 165 : 270) * (0.9 + rng() * 0.25), sing = [[1, 1.122, 1.26], [1, 1.335], [1, 1.26, 1.5], [1, 0.89, 1.19]][v % 4], o = babble(sr, 2.4 + rng() * 0.8, rng, { kind, f0: f, sing, effort: 0.85, gaps: 0.06, rough: 0.12 });
  return edges(peak(drive(peak(o, 0.7), 1.4), 0.7), sr, 0.005, 0.1);
} });
add('walla', { n: 2, sr: LO, loop: true, gen: (sr, rng, v) => {
  // Two separate crowds of voices, one for each ear, with different loop lengths so the mix never repeats.
  const T = 8.2 + v * 1.7, fade = Math.floor(sr * 0.5), n = Math.floor(T * sr) + fade, o = new Float32Array(n);
  for (let k = 0; k < 14; k++) { const kind = ['man', 'man', 'woman', 'man', 'child'][k % 5], b = babble(sr, n / sr, rng, { kind, f0: { man: 105 + rng() * 60, woman: 195 + rng() * 60, child: 270 + rng() * 60 }[kind], rate: 4 + rng() * 2.4, effort: 0.25 + rng() * 0.5, gaps: 0.10 + rng() * 0.16 }); rms(b, 0.1); biquad(b, sr, 'lp', 1400 + rng() * 3600); mix(o, sr, b, 0, Math.pow(rng(), 1.2) * 0.8 + 0.25); }
  return rms(level(loopify(biquad(o, sr, 'hp', 170), fade)), 0.1);
} });

// ---- animals
add('chicken', { n: 4, gen: (sr, rng, v) => {
  const o = buf(sr, 1.25), wing = (t, c) => { for (let k = 0; k < c; k++) { const b = biquad(white(Math.floor(sr * 0.05), rng.int(1, 1e6)), sr, 'bp', 900 + rng() * 500, 0.5); shape(b, sr, [[0, 0], [0.012, 1], [0.05, 0]]); mix(o, sr, peak(b, 0.45), t + k * (0.062 + rng() * 0.008), 1 - k * 0.06); } };
  if (v !== 3) wing(0, 9);
  let t = v === 3 ? 0 : 0.05; for (let k = 0; k < 6; k++) { const last = k === 5, d = last ? 0.34 : 0.075, f = 420 + rng() * 60; mix(o, sr, voice(sr, d, { pitch: last ? [[0, f], [0.08, f * 2.1], [0.26, f * 1.9], [d, f * 1.2]] : [[0, f * 1.15], [d, f * 0.85]], amp: [[0, 0], [0.01, 1], [d * 0.6, 0.7], [d, 0]], formants: [[0, 900, 1900, 3300], [d * 0.4, last ? 1350 : 1000, 2400, 3800], [d, 900, 1900, 3300]], effort: 0.9, rough: 0.28, breath: 0.15, seed: 900 + v * 11 + k, bw: 1.5 }), t, last ? 0.9 : 0.6); t += 0.10 + rng() * 0.05; } return edges(peak(o, 0.75), sr, 0.002, 0.08);
} });
add('flutter', { n: 3, gen: (sr, rng) => { // pigeons and crows taking off
  const o = buf(sr, 1.1), c = rng.int(9, 14); for (let k = 0; k < c; k++) { const b = biquad(white(Math.floor(sr * 0.045), rng.int(1, 1e6)), sr, 'bp', 1100 + rng() * 900, 0.6); shape(b, sr, [[0, 0], [0.01, 1], [0.045, 0]]); mix(o, sr, peak(b, 0.6), k * (0.055 + k * 0.0012), Math.exp(-k * 0.16)); } return edges(o, sr, 0.001, 0.05);
} });
add('goat', { n: 3, gen: (sr, rng, v) => {
  const d = 0.75 + v * 0.14, f = 330 + v * 45, o = voice(sr, d, { pitch: [[0, f * 0.95], [0.1, f * 1.12], [d, f * 0.9]], amp: [[0, 0], [0.05, 1], [d * 0.75, 0.8], [d, 0]], formants: [[0, 420, 1500, 2600], [0.1, 780, 1780, 2850], [d, 640, 1700, 2700]], effort: 0.85, rough: 0.16, breath: 0.1, seed: 930 + v });
  for (let i = 0; i < o.length; i++) { const t = i / sr; o[i] *= 0.55 + 0.45 * Math.sin(TAU * (8.6 + v * 0.6) * t + Math.sin(t * 9)); } return edges(peak(o, 0.7), sr, 0.004, 0.05);
} });
add('cow', { n: 2, gen: (sr, rng, v) => { const d = 1.7 + v * 0.4, f = 98 + v * 16, o = voice(sr, d, { pitch: [[0, f], [d * 0.35, f * 1.34], [d * 0.75, f * 1.28], [d, f * 0.92]], amp: [[0, 0], [0.12, 0.5], [d * 0.4, 1], [d * 0.8, 0.8], [d, 0]], formants: [[0, 240, 780, 2000], [d * 0.3, 380, 820, 2100], [d * 0.55, 560, 980, 2250], [d, 320, 780, 2000]], effort: 0.75, rough: 0.12, breath: 0.07, seed: 940 + v }); return edges(peak(drive(peak(o, 0.8), 1.5), 0.75), sr, 0.01, 0.1); } });
add('dog', { n: 4, gen: (sr, rng, v) => {
  const o = buf(sr, 1.2), c = [2, 3, 1, 2][v]; for (let k = 0; k < c; k++) { const d = 0.17, f = 330 + v * 40 + rng() * 30; mix(o, sr, voice(sr, d, { pitch: [[0, f * 0.8], [0.04, f * 1.6], [d, f * 0.7]], amp: [[0, 0], [0.012, 1], [0.08, 0.8], [d, 0]], formants: [[0, 500, 1250, 2500], [0.05, 860, 1550, 2800], [d, 520, 1150, 2450]], effort: 1, rough: 0.45, breath: 0.4, seed: 950 + v * 5 + k, bw: 1.4 }), k * (0.31 + rng() * 0.08), 1 - k * 0.1); } return edges(peak(drive(peak(o, 0.9), 1.6), 0.8), sr, 0.002, 0.08);
} });
add('crow', { n: 4, gen: (sr, rng, v) => { // house crow: nasal, hoarse, in twos and threes
  const c = [3, 2, 3, 1][v], o = buf(sr, 0.44 * c + 0.1); for (let k = 0; k < c; k++) { const d = 0.27 + rng() * 0.05, f = 520 + v * 35; mix(o, sr, voice(sr, d, { pitch: [[0, f * 1.02], [0.08, f * 1.12], [d, f * 0.88]], amp: [[0, 0], [0.03, 1], [d * 0.7, 0.9], [d, 0]], formants: cawForm, effort: 1, rough: 0.75, breath: 0.55, sub: 0.45, seed: 960 + v * 5 + k }), k * (0.40 + rng() * 0.04), 1 - k * 0.08); } return edges(peak(o, 0.7), sr, 0.004, 0.05);
} });
add('duck', { n: 2, gen: (sr, rng, v) => { const o = buf(sr, 1.1); for (let k = 0; k < 5; k++) mix(o, sr, voice(sr, 0.13, { pitch: [[0, 270 + v * 30], [0.13, 215 + v * 25]], amp: [[0, 0], [0.015, 1], [0.13, 0]], formants: [[0, 950, 1700, 2700], [0.13, 760, 1500, 2600]], effort: 1, rough: 0.4, seed: 980 + v * 6 + k }), k * 0.2, 1 - k * 0.14); return edges(peak(o, 0.6), sr, 0.003, 0.05); } });
// Birds. Pitches and rhythms follow the species, phrases are varied.
add('bulbul', { n: 4, gen: (sr, rng, v) => { const k = 0.94 + rng() * 0.14, P = [[[0, 0.09, 1900, 2350, 2100, 0.8], [0.13, 0.08, 2300, 2700, 2450, 1], [0.25, 0.13, 2100, 1800, 2050, 0.9], [0.42, 0.1, 2500, 2250, 1950, 0.8]], [[0, 0.07, 2200, 2500, 2300, 0.8], [0.11, 0.12, 1850, 2250, 2150, 1], [0.27, 0.07, 2600, 2400, 2300, 0.7]], [[0, 0.1, 2050, 2450, 2000, 1], [0.16, 0.1, 2050, 2450, 2000, 0.9], [0.32, 0.16, 2300, 1900, 2150, 1], [0.54, 0.08, 2600, 2450, 2300, 0.7]], [[0, 0.05, 2700, 2300, 2100, 0.8], [0.08, 0.05, 2700, 2300, 2100, 0.9], [0.17, 0.14, 1950, 2350, 2250, 1]]][v]; return edges(peak(whistle(sr, 0.8, P.map(([t, d, a, b, c, g]) => [t, d, a * k, b * k, c * k, g]), [1, 0.16, 0.05]), 0.6), sr, 0.002, 0.05); } });
add('doel', { n: 5, gen: (sr, rng) => { const N = []; let t = 0; const c = rng.int(5, 9); for (let i = 0; i < c; i++) { const d = 0.05 + rng() * 0.16, f = 2400 + rng() * 2600, up = rng() < 0.5 ? 1.22 : 0.82; N.push([t, d, f, f * (rng() < 0.4 ? 1.3 : up), f * up, 0.5 + rng() * 0.5]); if (rng() < 0.3) N.push([t + d + 0.02, d * 0.8, f, f * up, f * 0.95, 0.6]); t += d + 0.03 + rng() * 0.12; } return edges(peak(whistle(sr, t + 0.25, N, [1, 0.05], 0.004), 0.5), sr, 0.002, 0.05); } });
add('dove', { n: 3, sr: LO, gen: (sr, rng, v) => { const f = 560 + v * 26, N = [[0, 0.2, f, f * 1.06, f, 0.7], [0.28, 0.2, f, f * 1.06, f, 0.8], [0.62, 0.34, f * 1.02, f * 1.12, f * 0.98, 1], [1.02, 0.18, f, f * 1.04, f * 0.97, 0.7], [1.26, 0.18, f, f * 1.03, f * 0.95, 0.6]]; return edges(peak(whistle(sr, 1.6, v === 1 ? N.slice(0, 3) : N, [1, 0.12, 0.03], 0.022), 0.5), sr, 0.01, 0.08); } });
add('sparrow', { n: 4, gen: (sr, rng) => { const N = []; let t = 0; for (let i = 0; i < 7; i++) { const f = 3300 + rng() * 1300; N.push([t, 0.045 + rng() * 0.03, f, f * 1.3, f * 0.85, 0.5 + rng() * 0.5]); t += 0.12 + rng() * 0.16; } return edges(peak(whistle(sr, t + 0.1, N, [1, 0.35, 0.12]), 0.45), sr, 0.001, 0.05); } });
add('shalik', { n: 4, gen: (sr, rng, v) => { const o = buf(sr, 1.6); let t = 0; for (let i = 0; i < 7; i++) { const f = 1500 + rng() * 1500, d = 0.06 + rng() * 0.09; if (rng() < 0.4) { const r = burst(sr, d, f * 1.2, 3, d * 0.5, rng.int(1, 1e6)); for (let j = 0; j < r.length; j++) r[j] *= 0.5 + 0.5 * Math.sin((TAU * 90 * j) / sr); mix(o, sr, peak(r, 0.5), t); } else mix(o, sr, whistle(sr, d, [[0, d, f, f * (0.8 + rng() * 0.6), f, 1]], [1, 0.3, 0.15]), t, 0.6); t += d + 0.05 + rng() * 0.1; } void v; return edges(peak(o, 0.5), sr, 0.002, 0.05); } });
add('owlet', { n: 2, gen: (sr, rng, v) => { const o = buf(sr, 1.4); for (let i = 0; i < 5; i++) mix(o, sr, voice(sr, 0.17, { pitch: [[0, 760], [0.07, 1080 + v * 90], [0.17, 820]], amp: [[0, 0], [0.03, 1], [0.17, 0]], formants: [[0, 1100, 2300, 3600], [0.17, 1000, 2100, 3400]], effort: 0.9, rough: 0.35, breath: 0.2, seed: 990 + i }), i * (0.2 + rng() * 0.05), 0.6 + i * 0.1); return edges(peak(o, 0.5), sr, 0.004, 0.08); } });

// ---- places
add('breeze', { sr: LO, loop: true, stereo: true, gen: (sr) => [0, 1].map((c) => { const n = 1 << 18, o = shapedNoise(n, sr, curve([[80, -22], [200, -10], [500, -4], [1400, -3], [3000, 0], [5500, -5], [10000, -18]]), 201 + c), m = wander(n, 1, 9, 203), h = wander(n, 20, 90, 205 + c); for (let i = 0; i < n; i++) o[i] *= Math.max(0.12, 1 + 0.5 * m[i] + 0.12 * h[i]); return rms(level(o), 0.1); }) });
add('bamboo', { n: 4, gen: (sr, rng) => { // culms knocking and creaking in the breeze
  const o = buf(sr, 1.4); for (let k = 0; k < rng.int(1, 3); k++) { const f = 210 + rng() * 260; mix(o, sr, resonate(contacts(sr, 0.25, rng, [[0, 1]], 0.001), sr, [[f, 0.12, 1.3], [f * 2.4, 0.06, 0.6], [f * 4.3, 0.03, 0.3]]), rng() * 0.8, 0.5 + rng() * 0.5); } mix(o, sr, BANK.creak.gen(sr, rng), 0.2 + rng() * 0.5, 0.35); return edges(peak(biquad(o, sr, 'lp', 3500), 0.5), sr, 0.002, 0.1); } });
add('insects', { loop: true, gen: (sr) => { const n = 1 << 17, o = shapedNoise(n, sr, curve([[1500, -60], [3000, -24], [4600, -4], [5200, 0], [6400, -8], [9000, -14], [12000, -30]]), 211), a = wander(n, 1, 7, 212); for (let i = 0; i < n; i++) o[i] *= Math.max(0.5, 1 + 0.16 * a[i]) * (0.65 + 0.35 * Math.sin((TAU * 172 * i) / n)); return rms(o, 0.1); } });
add('crickets', { loop: true, stereo: true, gen: (sr) => { const n = 1 << 17, T = n / sr, L = new Float32Array(n), R = new Float32Array(n), rng = makeRng(214);
  for (let c = 0; c < 9; c++) { const f = 3900 + rng() * 1500, rate = 1.1 + rng() * 1.6, count = Math.round(T * rate), pulses = rng.int(3, 5), pan = rng(), g = 0.15 + rng() ** 2; const p = glide(sr, 0.018, [[0, f * 1.01], [0.018, f * 0.985]], [[0, 0], [0.006, 1], [0.018, 0]], [1, 0.06]); for (let k = 0; k < count; k++) for (let j = 0; j < pulses; j++) { const t = ((k + rng() * 0.06) * T) / count + j * 0.034; mix(L, sr, p, t, g * (1 - pan), true); mix(R, sr, p, t, g * pan, true); } }
  // The steady shimmer of the far ones.
  mix(L, sr, shapedNoise(n, sr, curve([[2500, -40], [4200, 0], [5000, -3], [7000, -30]]), 215), 0, 0.12); mix(R, sr, shapedNoise(n, sr, curve([[2500, -40], [4200, 0], [5000, -3], [7000, -30]]), 216), 0, 0.12); return [rms(L, 0.1), rms(R, 0.1)]; } });
add('frog', { n: 4, sr: LO, gen: (sr, rng, v) => { const o = buf(sr, 1.3), f = 420 + v * 190, c = rng.int(2, 5); for (let k = 0; k < c; k++) { const e = buf(sr, 0.2), pr = 70 + v * 22; for (let j = 0; j < 13; j++) { const i = Math.floor((j / pr) * sr); if (i < e.length) e[i] = Math.sin((Math.PI * (j + 0.5)) / 13); } mix(o, sr, resonate(e, sr, [[f, 0.025, 1], [f * 2.1, 0.02, 0.7], [f * 3.4, 0.012, 0.3]]), k * (0.24 + rng() * 0.02), 0.8); } return edges(peak(o, 0.6), sr, 0.002, 0.08); } });
add('river', { sr: LO, loop: true, stereo: true, gen: (sr) => [0, 1].map((c) => { const n = 1 << 17, T = n / sr, o = breathe(shapedNoise(n, sr, curve([[80, -10], [200, -2], [450, 0], [1100, -8], [3000, -18], [8000, -34]]), 221 + c), 2, 12, 0.45, 223 + c), rng = makeRng(225 + c); for (let k = 0; k < 70; k++) { const f = 260 * Math.pow(5, rng()), l = 0.03 + rng() * 0.07; mix(o, sr, glide(sr, l, [[0, f], [l, f * (1.2 + rng() * 0.5)]], [[0, 0], [l * 0.25, 1], [l, 0]]), rng() * T, 0.05 + rng() * 0.12, true); } return rms(level(o), 0.1); }) });
add('cityWash', { sr: LO, loop: true, stereo: true, gen: (sr) => [0, 1].map((c) => { const n = 1 << 18, o = shapedNoise(n, sr, curve([[40, -8], [80, 0], [160, -3], [400, -9], [900, -12], [1800, -18], [4000, -28], [9000, -44]]), 231 + c), m = wander(n, 1, 14, 233 + c); for (let i = 0; i < n; i++) o[i] *= Math.max(0.3, 1 + 0.32 * m[i]); return rms(level(o), 0.1); }) });
add('sizzle', { loop: true, gen: (sr) => { const n = 1 << 16, T = n / sr, o = breathe(shapedNoise(n, sr, curve([[600, -26], [1800, -10], [4500, 0], [9000, -3], [14000, -12]]), 241), 8, 60, 0.3, 242), g = new Float32Array(n); grains(g, sr, makeRng(243), 700, { when: (r) => r() * T, f: [2000, 10000], d: [0.001, 0.005], a: 3, noisy: 1, wrap: true }); mix(o, sr, rms(g, 0.1), 0); return rms(o, 0.08); } });
add('clank', { n: 5, gen: (sr, rng) => { const o = buf(sr, 1); for (let k = 0; k < rng.int(1, 3); k++) mix(o, sr, resonate(contacts(sr, 0.6, rng, bounce(rng, 2, 0.02, 0.05, 0.4), 0.0004), sr, randomModes(rng, 9, 700, 5600, 0.35, 0.12, 0.2)), k * (0.12 + rng() * 0.16), 0.6 + rng() * 0.4); return edges(peak(o, 0.6), sr, 0.0005, 0.12); } });
add('handpump', { n: 2, gen: (sr, rng, v) => { // tube well: squeal down, clack, water into a bucket
  const o = buf(sr, 3), c = 3; for (let k = 0; k < c; k++) { const t = k * 0.95, f = 720 + v * 90 + rng() * 60; mix(o, sr, voice(sr, 0.34, { pitch: [[0, f], [0.2, f * 1.32], [0.34, f * 1.1]], amp: [[0, 0], [0.06, 0.6], [0.28, 0.5], [0.34, 0]], formants: [[0, 1500, 2700, 3900], [0.34, 1800, 3000, 4200]], effort: 0.9, rough: 0.25, seed: 1010 + k, bw: 2 }), t, 0.4); mix(o, sr, BANK.clunk.gen(sr, rng), t + 0.36, 0.45);
    const w = biquad(white(Math.floor(sr * 0.5), rng.int(1, 1e6)), sr, 'bp', 1300, 0.7); shape(w, sr, [[0, 0], [0.1, 1], [0.25, 0.7], [0.5, 0]]); mix(o, sr, peak(w, 0.3), t + 0.4); } return edges(peak(o, 0.6), sr, 0.005, 0.1); } });
add('hammer', { n: 3, gen: (sr, rng) => { const o = buf(sr, 1.9), c = rng.int(3, 5), m = randomModes(rng, 7, 900, 5200, 0.3, 0.1, 0.1); for (let k = 0; k < c; k++) mix(o, sr, resonate(contacts(sr, 0.5, rng, [[0, 1]], 0.0004), sr, m), k * (0.34 + rng() * 0.04), 0.7 + rng() * 0.3); return edges(peak(o, 0.55), sr, 0.0005, 0.15); } });
add('saw', { n: 2, gen: (sr, rng, v) => { // disc cutter across the street
  const d = 2.4, o = machine(16, sr, [[196, -10, 5], [392, -6, 7], [1180, 0, 14], [2360, -4, 20], [3540, -8, 24], [4720, -14, 30]], 1030 + v), x = buf(sr, d); for (let i = 0; i < x.length; i++) x[i] = o[i % o.length]; mix(x, sr, breathe(shapedNoise(1 << 16, sr, curve([[600, -20], [2500, 0], [6000, -2], [12000, -14]]), 1032 + v), 6, 40, 0.3, 1034), 0, 0.8); return edges(peak(shape(x, sr, [[0, 0], [0.25, 0.6], [0.6, 1], [1.8, 0.9], [d, 0]]), 0.5), sr, 0.01, 0.2); } });

// ---- engines, as loops around a reference speed
add('engDiesel', { sr: LO, loop: true, gen: (sr) => engine(sr, 301, { hz: 34, cyl: 6, fires: 48, uneven: 0.34, pipe: [[72, 0.12, 1.2], [138, 0.08, 1], [260, 0.05, 0.7], [610, 0.025, 0.4], [1250, 0.015, 0.2]], bark: 0.7, clatter: 0.32, clat: [1300, 3600], lp: 2600, sat: 2.2, whine: 0.012 }) });
add('engCar', { sr: LO, loop: true, gen: (sr) => engine(sr, 303, { hz: 62, cyl: 4, fires: 64, uneven: 0.14, pipe: [[95, 0.07, 1], [190, 0.05, 0.8], [430, 0.03, 0.4], [900, 0.015, 0.2]], bark: 0.35, clatter: 0.12, lp: 2200, sat: 1.4, noise: 0.12 }) });
add('engCng', { sr: LO, loop: true, gen: (sr) => engine(sr, 305, { hz: 44, cyl: 1, fires: 44, uneven: 0.3, pipe: [[165, 0.05, 1], [340, 0.045, 1.1], [760, 0.03, 0.8], [1500, 0.02, 0.5], [2700, 0.012, 0.25]], bark: 1.1, clatter: 0.22, clat: [2200, 5200], lp: 4200, sat: 2.6 }) });
add('engMoto', { sr: LO, loop: true, gen: (sr) => engine(sr, 307, { hz: 38, cyl: 1, fires: 40, uneven: 0.24, pipe: [[118, 0.07, 1.2], [245, 0.05, 0.9], [540, 0.03, 0.6], [1200, 0.018, 0.35]], bark: 0.8, clatter: 0.2, clat: [2000, 4800], lp: 3400, sat: 2 }) });
add('engTok', { sr: LO, loop: true, gen: (sr) => engine(sr, 309, { hz: 9.4, cyl: 1, fires: 20, uneven: 0.3, pipe: [[86, 0.09, 1.3], [172, 0.06, 1], [390, 0.035, 0.7], [820, 0.02, 0.4]], bark: 1, clatter: 0.10, clat: [1100, 3000], lp: 2400, sat: 2.4, noise: 0.03 }) }); // irrigation pump, trawler, power tiller
add('engCycle', { loop: true, gen: (sr) => { // chain, freewheel and a loose carrier
  const n = 1 << 16, T = n / sr, o = new Float32Array(n), rng = makeRng(311); grains(o, sr, rng, 46, { when: (r, i) => ((i + r() * 0.2) * T) / 46, f: [2600, 5200], d: [0.004, 0.012], a: 0.6, gain: 0.6, noisy: 0.6, wrap: true }); grains(o, sr, rng, 26, { when: (r) => r() * T, f: [600, 1900], d: [0.01, 0.04], a: 2, gain: 1.4, noisy: 0.6, wrap: true }); mix(o, sr, breathe(shapedNoise(n, sr, curve([[150, -8], [500, 0], [2000, -10], [7000, -26]]), 312), 4, 30, 0.3, 313), 0, 0.12); return rms(level(o), 0.07); } });

// ---- railway
add('train', { sr: LO, loop: true, gen: (sr) => { const n = 1 << 17, T = n / sr, o = breathe(shapedNoise(n, sr, curve([[28, -10], [50, 0], [90, -1], [180, -6], [450, -12], [1200, -19], [3500, -28], [8000, -42]]), 321), 6, 40, 0.3, 322), rng = makeRng(323); // bogies over joints: da-dum, da-dum
  const cars = 5; for (let c = 0; c < cars; c++) for (const dt of [0, 0.105, 0.42, 0.525]) { const t = (c * T) / cars + dt; mix(o, sr, thump(sr, 0.2, 150, 58, 0.02, 0.045, 0.34 + rng() * 0.1), t, 1, true); mix(o, sr, resonate(contacts(sr, 0.25, rng, [[0, 1]], 0.0008), sr, [[730, 0.10, 0.6], [1480, 0.12, 0.5], [2600, 0.08, 0.3]]), t, 0.16, true); } return rms(level(o), 0.12); } });
add('trainHorn', { n: 2, sr: LO, gen: (sr, rng, v) => { const l = hornAir(sr, [311, 370, 466], 331, 0.05), o = buf(sr, v ? 4.6 : 2.3); if (v) { mix(o, sr, toot(sr, l, 1.5, { scoop: 0.12, att: 0.09, rel: 0.25 })); mix(o, sr, toot(sr, l, 0.5, { scoop: 0.12, att: 0.06, rel: 0.12 }), 1.85); mix(o, sr, toot(sr, l, 1.9, { scoop: 0.12, att: 0.09, rel: 0.4 }), 2.6); } else mix(o, sr, toot(sr, l, 2.1, { scoop: 0.12, att: 0.1, rel: 0.4 })); return edges(peak(o, 0.7), sr, 0.005, 0.1); } });
add('crossing', { loop: true, gen: (sr) => { const T = 2, n = Math.floor(sr * T), o = new Float32Array(n), b = bell(sr, 1.4, 1046, 1.2, 341, [[1, 1], [2.02, 0.6], [2.98, 0.45], [4.2, 0.3], [0.5, 0.3]]); peak(b, 1); for (let k = 0; k < 5; k++) mix(o, sr, b, k * 0.4, 0.8 + (k % 2) * 0.12, true); return rms(level(o), 0.08); } });

// ---- game feedback, played dry. Warm struck sounds rather than arcade bleeps.
const PENTA = [1, 1.125, 1.25, 1.5, 1.6875, 2, 2.25, 2.5, 3];
const strum = (sr, dur, notes, base, step, seed, ring = 1.2) => { const o = buf(sr, dur); notes.forEach((k, i) => { const f = base * PENTA[k]; mix(o, sr, pluck(sr, ring, f, { bright: 0.55, t60: ring, seed: seed + i, buzz: 0.3 }), i * step, 0.8); mix(o, sr, peak(bell(sr, ring, f * 2, 0.6, seed + 40 + i, [[1, 1], [2.76, 0.2]]), 0.16), i * step); }); return edges(peak(o, 0.6), sr, 0.001, 0.2); };
add('money', { n: 3, sr: HI, gen: (sr, rng, v) => { const o = buf(sr, 0.9); for (let k = 0; k < 7; k++) mix(o, sr, resonate(contacts(sr, 0.3, rng, [[0, 1]], 0.0002), sr, [[3900 + rng() * 1900, 0.16, 1], [6900 + rng() * 2400, 0.12, 0.7]]), k * 0.035 * (0.6 + rng()), 0.10 + rng() * 0.08); mix(o, sr, peak(bell(sr, 0.8, [1319, 1480, 1174][v], 0.7, 351 + v, [[1, 1], [2, 0.35], [2.76, 0.18]]), 0.42), 0.05); mix(o, sr, peak(bell(sr, 0.75, [1976, 2217, 1760][v], 0.7, 355 + v, [[1, 1], [2, 0.3], [2.76, 0.15]]), 0.42), 0.14); return edges(peak(o, 0.55), sr, 0.0005, 0.2); } });
add('pickup', { sr: HI, gen: (sr) => strum(sr, 1.7, [0, 2, 3, 5], 392, 0.1, 361) });
add('dropoff', { sr: HI, gen: (sr) => strum(sr, 2.3, [3, 5, 4, 6, 7, 8], 392, 0.105, 371, 1.5) });
add('fail', { sr: HI, gen: (sr) => { const o = buf(sr, 1.6); [[294, 0], [262, 0.2], [220, 0.42]].forEach(([f, t], i) => mix(o, sr, pluck(sr, 1.2, f, { bright: 0.3, t60: 0.9, seed: 381 + i, buzz: 0.5, bend: -0.02 }), t, 0.8)); return edges(peak(o, 0.55), sr, 0.001, 0.2); } });
add('count', { sr: HI, gen: (sr) => { const o = glide(sr, 0.26, [[0, 660], [0.26, 660]], [[0, 0], [0.004, 1], [0.12, 0.6], [0.26, 0]], [1, 0.35, 0.2, 0.08]); mix(o, sr, burst(sr, 0.05, 1500, 2, 0.006, 391), 0, 1); return edges(peak(o, 0.5), sr); } });
add('go', { sr: HI, gen: (sr) => { const o = buf(sr, 0.8); for (const [f, g] of [[990, 1], [1320, 0.6], [1485, 0.4]]) mix(o, sr, glide(sr, 0.75, [[0, f], [0.75, f]], [[0, 0], [0.005, 1], [0.35, 0.7], [0.75, 0]], [1, 0.35, 0.2, 0.08]), 0, g); return edges(peak(o, 0.55), sr); } });
add('tick', { n: 2, gen: (sr, rng, v) => edges(peak(resonate(contacts(sr, 0.06, rng, [[0, 1]], 0.0003), sr, [[1700 + v * 160, 0.018, 1], [3300, 0.01, 0.5]]), 0.35), sr, 0.0003, 0.01) });
add('select', { gen: (sr) => { const o = buf(sr, 0.3); mix(o, sr, pluck(sr, 0.28, 784, { bright: 0.4, t60: 0.3, seed: 401 }), 0, 0.7); mix(o, sr, pluck(sr, 0.22, 1176, { bright: 0.4, t60: 0.3, seed: 402 }), 0.05, 0.6); return edges(peak(o, 0.4), sr, 0.001, 0.04); } });
add('combo', { n: 6, sr: HI, gen: (sr, rng, v) => { const f = 523 * PENTA[v + 1]; const o = pluck(sr, 0.5, f, { bright: 0.6, t60: 0.5, seed: 411 + v }); mix(o, sr, peak(bell(sr, 0.45, f * 2, 0.4, 417 + v, [[1, 1], [2.76, 0.2]]), 0.3)); return edges(peak(o, 0.45), sr, 0.001, 0.1); } });
add('switch', { gen: (sr) => edges(peak(resonate(contacts(sr, 0.08, makeRng(421), [[0, 1], [0.022, 0.6]], 0.0004), sr, [[950, 0.02, 1], [2600, 0.012, 0.8]]), 0.4), sr, 0.0003, 0.02) });
add('tuneIn', { gen: (sr) => { const o = shapedNoise(1 << 14, sr, curve([[300, -14], [1200, 0], [3500, -4], [8000, -20]]), 431), g = glide(sr, o.length / sr, [[0, 2600], [0.2, 700], [0.35, 1500], [0.5, 400]], [[0, 0.6], [0.5, 0.2]], [1, 0.4]); mix(o, sr, g, 0, 0.08); return edges(shape(peak(o, 0.4), sr, [[0, 0], [0.03, 1], [0.3, 0.7], [0.5, 0]]), sr, 0.005, 0.03); } });

/** Renders one variant: { sr, ch: [Float32Array, ...] }. */
export function render(name, v = 0) {
  const d = BANK[name], rng = makeRng(hashName(name) + v * 131);
  const out = d.gen(d.sr, rng, v), ch = Array.isArray(out) ? out : [out];
  if (d.loop) for (const c of ch) level(tame(c, 4.4));
  else for (const c of ch) { biquad(c, d.sr, 'hp', 32); edges(c, d.sr, 0.0002, 0.008); if (peak(c) > 0.95) peak(c, 0.95); } // no DC steps, no overs
  return { sr: d.sr, ch };
}
function hashName(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return Math.abs(h); }
/** Everything to render, in the order it is needed. Phones get fewer variants. */
export function jobs(mobile) { const l = []; for (const name in BANK) { const n = mobile ? Math.max(1, Math.ceil(BANK[name].n * 0.6)) : BANK[name].n; for (let v = 0; v < (BANK[name].loop ? BANK[name].n : n); v++) l.push([name, v]); } return l; }
