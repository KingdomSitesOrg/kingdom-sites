// Three radio stations, composed and played by code. Every piece is original:
// melodies grow from seeded motifs over five-note scales, and the arrangement
// moves through sections, so a station never comes round to the same bars.
//
// composeBlock() renders one block (4 or 8 bars) as a generator that yields
// often, so it can also run on the page when workers are not available.

import { makeRng } from '../core/util.js';
import { TAU, white, biquad, resonate, shape, burst, thump, pluck, peak, edges } from './audio-dsp.js';

export const STATIONS = [
  { id: 'off', name: 'Radio off', bn: 'রেডিও বন্ধ' },
  { id: 'baul', name: 'Nodi Betar', bn: 'নদী বেতার', about: 'Dotara, ektara and flute' },
  { id: 'race', name: 'Tufan Remix', bn: 'তুফান রিমিক্স', about: 'Dhol, tabla and bass' },
  { id: 'evening', name: 'Godhuli', bn: 'গোধূলি', about: 'Evening flute and harmonium' },
];

const SCALES = { bright: [0, 2, 4, 7, 9], open: [0, 2, 5, 7, 9], earthy: [0, 3, 5, 7, 10], rain: [0, 2, 5, 7, 10] };
const pitch = (base, scale, deg) => { const n = scale.length, o = Math.floor(deg / n); return base * Math.pow(2, (scale[deg - o * n] + 12 * o) / 12); };

// ------------------------------------------------------------------ drums (rendered once per tuning)
const kits = new Map();
function drumKit(sr, sa) {
  const key = `${sr}|${Math.round(sa)}`;
  if (kits.has(key)) return kits.get(key);
  const rng = makeRng(17), hitE = (d, w = 0.0006) => { const e = new Float32Array(Math.floor(sr * d)), n = Math.max(2, Math.floor(w * sr)); for (let i = 0; i < n * 3; i++) e[i] = (rng() * 2 - 1 + (i < n ? 1 : 0)) * Math.exp(-i / n); return e; };
  let f = sa; while (f < 270) f *= 2; while (f > 540) f /= 2; // the right-hand drum is tuned to the home note
  let lowF = sa; while (lowF > 132) lowF /= 2; if (lowF < 88) lowF *= 1.5; // the left hand settles on the home note or its fifth
  const m = (d, modes, w) => edges(peak(resonate(hitE(d, w), sr, modes), 0.9), sr, 0.0004, 0.02);
  const put = (a, b, g, t = 0) => { const o = Math.floor(t * sr); for (let i = 0; i < b.length && i + o < a.length; i++) a[i + o] += b[i] * g; return a; };
  // Left-hand skin pressed after the stroke: the pitch bends up.
  const bend = (f0, f1, d, tau) => { const n = Math.floor(sr * d), o = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += (TAU * (f0 + (f1 - f0) * Math.min(1, t / 0.13) ** 1.5)) / sr; o[i] = (Math.sin(p) + 0.25 * Math.sin(2 * p + 0.4) + 0.08 * Math.sin(3 * p)) * Math.exp(-t / tau) * Math.min(1, i / (sr * 0.0015)); } return o; };
  const slap = (fr, d, tau) => peak(burst(sr, d, fr, 0.7, tau, rng.int(1, 1e6)), 0.9);
  const kit = {
    na: m(0.42, [[f, 0.12, 0.35], [f * 2, 0.36, 1], [f * 3.01, 0.30, 0.8], [f * 4.03, 0.18, 0.4], [f * 5.1, 0.1, 0.25]]),
    tin: m(0.75, [[f, 0.75, 1], [f * 2, 0.45, 0.45], [f * 3.01, 0.22, 0.2]], 0.0012),
    te: put(m(0.12, [[f * 1.4, 0.03, 0.6], [f * 2.9, 0.025, 0.7]]), slap(1900, 0.06, 0.007), 0.5),
    ghe: put(peak(bend(lowF * 0.66, lowF, 0.45, 0.11), 0.9), slap(500, 0.04, 0.006), 0.35),
    ke: put(peak(thump(sr, 0.1, 150, 95, 0.01, 0.018), 0.5), slap(900, 0.05, 0.008), 0.6),
    dholBass: put(put(peak(thump(sr, 0.5, 128, 64, 0.03, 0.13), 0.9), peak(thump(sr, 0.2, 260, 150, 0.015, 0.03), 0.4), 1), slap(1200, 0.04, 0.005), 0.4),
    dholTreble: put(m(0.22, [[f * 1.2, 0.09, 0.8], [f * 1.93, 0.08, 1], [f * 2.75, 0.06, 0.8], [f * 3.9, 0.045, 0.6], [f * 6.1, 0.03, 0.4]], 0.0004), slap(3300, 0.05, 0.007), 0.65),
    dholRim: put(m(0.1, [[f * 3.1, 0.04, 1], [f * 5.3, 0.03, 0.8]], 0.0003), slap(4200, 0.03, 0.004), 0.6),
    khol: put(peak(bend(lowF * 0.78, lowF * 1.25, 0.34, 0.08), 0.9), slap(700, 0.04, 0.005), 0.45),
    bell: m(0.8, [[3130, 0.7, 1], [3163, 0.65, 0.8], [4720, 0.5, 0.6], [6910, 0.35, 0.4], [8850, 0.2, 0.2]], 0.0003),
    bellShut: m(0.09, [[3130, 0.05, 1], [4720, 0.045, 0.7], [6910, 0.035, 0.6]], 0.0003),
    shaker: (() => { const x = biquad(white(Math.floor(sr * 0.09), 91), sr, 'hp', 5200); return peak(shape(x, sr, [[0, 0], [0.018, 1], [0.09, 0]], 1.4), 0.7); })(),
    clap: (() => { const o = new Float32Array(Math.floor(sr * 0.26)); [0, 0.011, 0.023].forEach((t, i) => put(o, slap(1500 + i * 200, 0.2, i === 2 ? 0.045 : 0.006), 0.8, t)); return peak(biquad(o, sr, 'hp', 600), 0.9); })(),
    kick: put(peak(thump(sr, 0.34, 175, 47, 0.026, 0.10), 0.95), slap(2600, 0.02, 0.0025), 0.35),
    ektaraTap: slap(420, 0.06, 0.01),
  };
  kits.set(key, kit);
  if (kits.size > 6) kits.delete(kits.keys().next().value);
  return kit;
}
/** Plucks are costly, so notes are rendered once per pitch and flavour. */
const strings = new Map();
function string(sr, f, kind) {
  const key = `${sr}|${kind}|${Math.round(f * 4)}`;
  let s = strings.get(key);
  if (s) return s;
  const seed = Math.round(f * 7) + kind.length;
  if (kind === 'dotara') { s = pluck(sr, 1.0, f, { bright: 0.62, t60: 0.75, pos: 0.13, buzz: 0.4, seed }); biquad(s, sr, 'peak', 850, 1.1, 5); biquad(s, sr, 'peak', 2400, 1.2, 4); } // small wooden body, skin top
  else if (kind === 'ektara') { s = pluck(sr, 1.2, f, { bright: 0.75, t60: 0.95, pos: 0.4, buzz: 0.9, seed, bend: 0.14 }); biquad(s, sr, 'peak', 520, 1.4, 6); }
  else if (kind === 'tanpura') { s = pluck(sr, 3.6, f, { bright: 0.85, t60: 4.2, pos: 0.5, buzz: 1, seed }); biquad(s, sr, 'peak', 1500, 0.8, 5); shape(s, sr, [[0, 0.3], [0.12, 1], [3.6, 0.5]]); }
  else s = pluck(sr, 0.8, f, { bright: 0.8, t60: 0.5, pos: 0.1, buzz: 0.3, seed }); // 'lead': tight and bright for the remix
  edges(peak(s, 0.8), sr, 0.0006, 0.06); strings.set(key, s);
  if (strings.size > 90) strings.delete(strings.keys().next().value);
  return s;
}

// ------------------------------------------------------------------ sustained players
/**
 * Bamboo flute playing a whole phrase in one breath line: slides between
 * notes, grace notes from above, vibrato that opens up on long notes, breath
 * noise that follows the pitch. notes: [{ t, d, f, g, grace }] in seconds.
 */
function flute(sr, dur, notes, seed, { air = 0.10, slide = 0.045, vib = 0.007 } = {}) {
  const n = Math.floor(dur * sr), o = new Float32Array(n), rng = makeRng(seed);
  if (!notes.length) return o;
  let p = 0, f = notes[0].f, a = 0, k = 0, on = -1, ns1 = 0, ns2 = 0, wob = 0, wobT = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    while (k < notes.length && notes[k].t <= t) { on = k; k++; }
    const nt = on >= 0 ? notes[on] : null, since = nt ? t - nt.t : 9, live = nt && since < nt.d;
    let target = nt ? nt.f : f;
    if (nt && nt.grace && since < 0.055) target = nt.grace;
    f += (target - f) * (1 - Math.exp(-1 / ((nt && nt.grace && since < 0.12 ? 0.012 : slide) * sr)) );
    if ((i & 1023) === 0) wobT = (rng() - 0.5) * 0.004;
    wob += (wobT - wob) * 0.0006;
    const vd = vib * Math.min(1, Math.max(0, since - 0.22) * 2.6), fr = f * (1 + vd * Math.sin(TAU * 5.3 * t) + wob);
    p += (TAU * fr) / sr; if (p > TAU * 512) p -= TAU * 512;
    // Tongued notes dip; slurred ones run on.
    const want = live ? nt.g * (since < 0.03 && !nt.slur ? 0.45 : 1) * (1 - 0.18 * Math.min(1, since / Math.max(0.3, nt.d))) : 0;
    a += (want - a) * (1 - Math.exp(-1 / ((want > a ? 0.022 : 0.05) * sr)));
    const w = rng() * 2 - 1, c = 2 * Math.sin((Math.PI * Math.min(fr * 2, sr * 0.22)) / sr); ns1 += c * ns2; const hp = w - ns1 - 0.7 * ns2; ns2 += c * hp;
    const trem = 1 + 0.05 * Math.sin(TAU * 5.3 * t + 1) * (vd / vib);
    o[i] = a * trem * (Math.sin(p) + (0.16 + 0.22 * a) * Math.sin(2 * p + 0.3) + 0.09 * a * Math.sin(3 * p + 1.1) + 0.03 * Math.sin(4 * p) + ns2 * air * (since < 0.05 ? 3 : 1));
  }
  return o;
}
/** Harmonium: two free reeds a hair apart, bellows swelling under them. */
let reedTable = null;
function reed(sr, dur, f, seed, bright = 0.5) {
  if (!reedTable) { const T = 2048; reedTable = [0.35, 0.75].map((b) => { const w = new Float32Array(T + 1); for (let h = 1; h <= 22; h++) { const a = Math.pow(h, -1.15 + b * 0.6) * (h % 2 ? 1 : 0.75) * Math.exp(-h * (0.16 - b * 0.12)); for (let i = 0; i <= T; i++) w[i] += a * Math.sin((TAU * h * i) / T + h * h * 0.4); } return peak(w, 1); }); }
  const n = Math.floor(sr * dur), o = new Float32Array(n), r = makeRng(seed), det = 1.0022 + r() * 0.001, w0 = reedTable[0], w1 = reedTable[1]; let a = r(), b = r();
  for (let i = 0; i < n; i++) { const t = i / sr; a += f / sr; if (a >= 1) a -= 1; b += (f * det) / sr; if (b >= 1) b -= 1; const br = Math.min(1, bright * (0.8 + 0.4 * Math.sin(TAU * 0.23 * t + seed))), x = a * 2048, y = b * 2048, i0 = x | 0, i1 = y | 0; o[i] = w0[i0] * (1 - br) + w1[i0] * br + 0.7 * (w0[i1] * (1 - br) + w1[i1] * br); }
  return biquad(shape(o, sr, [[0, 0], [0.09, 0.85], [dur * 0.5, 1], [Math.max(0.1, dur - 0.16), 0.8], [dur, 0]]), sr, 'lp', 2800, 0.6);
}
/** Driving bass: a saw and a square an octave down through a snapping filter. */
function bass(sr, dur, f, cut = 900) {
  const n = Math.floor(sr * dur), o = new Float32Array(n); let a = 0, b = 0, y = 0, z = 0; const dt = f / sr, blep = (p) => (p < dt ? ((p /= dt), p + p - p * p - 1) : p > 1 - dt ? ((p = (p - 1) / dt), p * p + p + p + 1) : 0);
  for (let i = 0; i < n; i++) { const t = i / sr; a += dt; if (a >= 1) a -= 1; b += dt / 2; if (b >= 1) b -= 1; const x = 2 * a - 1 - blep(a) + (b < 0.5 ? 0.7 : -0.7), g = 1 - Math.exp((-TAU * (140 + cut * Math.exp(-t * 11))) / sr); y += g * (x - y); z += g * (y - z); o[i] = Math.tanh(z * 1.6) * Math.min(1, t / 0.004) * Math.min(1, (dur - t) / 0.02); }
  return o;
}

// ------------------------------------------------------------------ melody
const RHYTHM = [[3, 1, 2, 2], [2, 2, 2, 2], [4, 2, 2], [3, 3, 2], [2, 1, 1, 4], [1, 1, 2, 1, 1, 2], [6, 2], [2, 2, 1, 1, 2], [4, 3, 1], [1, 2, 1, 2, 2]];
/** One bar of steps (eighths) wandering through the scale. */
function motif(rng, start, calm = 0.5) {
  const r = rng.pick(calm > 0.7 ? [RHYTHM[2], RHYTHM[6], RHYTHM[4], RHYTHM[8]] : RHYTHM), out = []; let t = 0, d = start, dir = rng() < 0.5 ? 1 : -1;
  for (const len of r) { out.push({ t, len, deg: d }); t += len; if (rng() < 0.3) dir = -dir; d += dir * (rng() < 0.78 ? 1 : 2); if (d > start + 5) dir = -1; if (d < start - 4) dir = 1; }
  return out;
}
/** Four-bar tune: a, b, a moved, and a close on the home note (or on the fifth as an open question). */
function theme(rng, start, close, calm) {
  const a = motif(rng, start, calm), b = motif(rng, start + rng.int(-1, 2), calm), move = rng.pick([1, -1, 2]), n = [];
  a.forEach((x) => n.push({ ...x })); b.forEach((x) => n.push({ ...x, t: x.t + 8 })); a.forEach((x, i) => n.push({ ...x, t: x.t + 16, deg: x.deg + (i ? move : 0) }));
  const last = n[n.length - 1].deg, path = [last > close ? close + 2 : close - 2, last > close ? close + 1 : close - 1, close];
  [[24, 2], [26, 2], [28, 4]].forEach(([t, len], i) => n.push({ t, len, deg: path[i], end: i === 2 }));
  return n;
}
/** The same tune the way a player would do it the next time: ornaments, split notes, small detours. */
function vary(rng, tune, amount) {
  const out = [];
  for (const x of tune) {
    if (x.len >= 2 && !x.end && rng() < amount * 0.45) { const h = x.len / 2, up = rng() < 0.5 ? 1 : -1; out.push({ ...x, len: h }, { ...x, t: x.t + h, len: h, deg: x.deg + up, slur: rng() < 0.6 }); } else if (x.len >= 3 && rng() < amount * 0.3) { out.push({ ...x, len: 1 }, { ...x, t: x.t + 1, len: 1, deg: x.deg + 1, slur: true }, { ...x, t: x.t + 2, len: x.len - 2, slur: true }); } else out.push({ ...x, grace: x.len >= 2 && rng() < amount * 0.5 });
  }
  return out;
}
/** Free playing: held notes broken by quick runs. */
function improvise(rng, bars, low, high, calm) {
  const out = []; let t = rng.int(0, 2), d = rng.int(low + 2, high - 2); const end = bars * 8;
  while (t < end - 2) {
    if (rng() < 0.16) { t += rng.int(1, 3); continue; }
    if (rng() > calm) { const c = rng.int(3, 6), dir = d > (low + high) / 2 ? -1 : 1; for (let i = 0; i < c && t < end - 1; i++) { out.push({ t, len: 0.5, deg: d, slur: i > 0 }); t += 0.5; d += dir; } } else { const len = rng.pick([2, 3, 4, 4, 6]); out.push({ t, len: Math.min(len, end - t), deg: d, grace: rng() < 0.5 }); t += len; }
    d = Math.max(low, Math.min(high, d + rng.pick([-2, -1, -1, 1, 1, 2])));
  }
  return out;
}

// ------------------------------------------------------------------ mixing desk
class Desk {
  constructor(sr, seconds, tail) { this.sr = sr; this.n = Math.floor((seconds + tail) * sr); this.L = new Float32Array(this.n); this.R = new Float32Array(this.n); this.V = new Float32Array(this.n); }
  put(x, t, g = 1, pan = 0, rev = 0.15, rate = 1) {
    const o = Math.max(0, Math.floor(t * this.sr)), l = g * Math.cos((pan + 1) * Math.PI / 4) * 1.414, r = g * Math.sin((pan + 1) * Math.PI / 4) * 1.414, v = g * rev, { L, R, V } = this;
    if (rate === 1) { const n = Math.min(x.length, this.n - o); for (let i = 0; i < n; i++) { const s = x[i]; L[o + i] += s * l; R[o + i] += s * r; V[o + i] += s * v; } } else { const n = Math.min(Math.floor((x.length - 2) / rate), this.n - o); for (let i = 0; i < n; i++) { const y = i * rate, j = y | 0, s = x[j] + (x[j + 1] - x[j]) * (y - j); L[o + i] += s * l; R[o + i] += s * r; V[o + i] += s * v; } }
  }
  /** Dips everything recorded so far each time the kick lands. */
  pump(times, depth) { const d = Math.floor(this.sr * 0.2); for (const t of times) { const o = Math.floor(t * this.sr); for (let i = 0; i < d && o + i < this.n; i++) { const g = 1 - depth * Math.exp(-i / (d * 0.33)) * Math.min(1, i / 60); this.L[o + i] *= g; this.R[o + i] *= g; } } }
  /** Small hall: parallel combs into all-passes, a different set for each ear. */
  * hall(size, t60, g) {
    const sr = this.sr, combs = [[0.0297, 0.0371, 0.0411, 0.0437], [0.0313, 0.0359, 0.0423, 0.0447]], ap = [0.005, 0.0017];
    biquad(this.V, sr, 'hp', 220);
    for (let c = 0; c < 2; c++) {
      const w = new Float32Array(this.n), dst = c ? this.R : this.L;
      for (const d of combs[c]) { const len = Math.floor(d * size * sr), line = new Float32Array(len), fb = Math.pow(0.001, (d * size) / t60); let p = 0, lp = 0; for (let i = 0; i < this.n; i++) { const y = line[p]; lp += (y - lp) * 0.45; line[p] = this.V[i] + lp * fb; if (++p === len) p = 0; w[i] += y; } yield; }
      for (const d of ap) { const len = Math.floor(d * (1 + c * 0.07) * sr), line = new Float32Array(len); let p = 0; for (let i = 0; i < this.n; i++) { const y = line[p], x = w[i] + y * -0.6; line[p] = x; if (++p === len) p = 0; w[i] = y + x * 0.6; } }
      for (let i = 0; i < this.n; i++) dst[i] += w[i] * g * 0.5; yield;
    }
  }
  finish(gain, air = 4) { for (const x of [this.L, this.R]) { biquad(x, this.sr, 'hp', 34); biquad(x, this.sr, 'peak', 1700, 0.6, air); biquad(x, this.sr, 'hishelf', 4200, 0.7, air); for (let i = 0; i < x.length; i++) { const v = x[i] * gain; x[i] = Math.abs(v) < 0.6 ? v : Math.sign(v) * (0.6 + 0.3 * Math.tanh((Math.abs(v) - 0.6) / 0.3)); } edges(x, this.sr, 0, 0.4); } return [this.L, this.R]; }
}

// ------------------------------------------------------------------ stations
// Eight-count hand-drum patterns (sixteenths): each letter is a stroke, '.' a rest.
const STROKES = { D: ['ghe', 'na'], G: ['ghe'], N: ['na'], T: ['tin'], t: ['te'], k: ['ke'], H: ['ghe', 'tin'] };
const KAHARBA = ['D..GN.t.N.k.H.N.', 'D.G.N.tkN.k.H.Nt', 'D..GNtt.N.G.H.N.', 'DtG.N.t.NtktH.Nk'];
const DADRA = ['D...H...N...', 'D...T.t.N...', 'D..kT...D.H.N...'.slice(0, 12), 'D.tkT...D..tN...'.slice(0, 12)];
const FILL = ['DtktDtktD.D.D.tk', 'NtktNtktGtktDtDt', 'D.tkD.tkDtktDtDt', 'NNktNNktDGNtDGNt'];
const DHOL = ['B..rT.rrB.B.T.r.', 'B.rrT..rB.rBT.rr', 'B..BT.r.B.B.T.rT', 'BrrrT.r.BrBrT.rr'];
const swing = (step, amt) => (step % 2 ? amt : 0);

function* drums(desk, kit, pattern, t0, step, rng, g, { sw = 0, pan = 0.12, rev = 0.18 } = {}) {
  for (let i = 0; i < pattern.length; i++) { const s = STROKES[pattern[i]]; if (!s) continue; for (const k of s) desk.put(kit[k], t0 + (i + swing(i, sw)) * step + (rng() - 0.5) * 0.007, g * (i % 4 === 0 ? 1 : 0.72) * (0.85 + rng() * 0.3) * (k === 'ghe' ? 0.78 : 0.92), k === 'ghe' || k === 'ke' ? -pan : pan, rev, 0.985 + rng() * 0.03); }
  yield;
}
const toNotes = (tune, base, scale, unit, g, rng) => tune.map((x) => ({ t: x.t * unit + (rng() - 0.5) * 0.012, d: x.len * unit * (x.slur ? 1.02 : 0.93), f: pitch(base, scale, x.deg), g: g * (0.85 + rng() * 0.25), grace: x.grace ? pitch(base, scale, x.deg + 1) : 0, slur: x.slur }));

/** Folk groove around 100 bpm: dotara keeps the wheel turning, flute and voice-like ektara answer each other. */
function* folk(sr, part, r, R) {
  const bpm = r.range(94, 106), beat = 60 / bpm, bars = 4, len = bars * 4 * beat, desk = new Desk(sr, len, 2.4), sa = 146.8 * Math.pow(2, r.int(-2, 3) / 12), scale = SCALES[r.pick(['bright', 'open', 'bright', 'rain', 'earthy'])], kit = drumKit(sr, sa), st = beat / 4, e8 = beat / 2;
  const A = theme(r, 5, 5, 0.45), B = theme(r, 7, r.pick([5, 8]), 0.4), groove = r.int(0, KAHARBA.length - 1), pick = [[0, 5, 2, 5, 3, 5, 2, 5], [0, 5, 3, 2, 0, 5, 4, 3], [0, 2, 5, 2, 3, 2, 5, 3]][r.int(0, 2)];
  const plan = ['intro', 'enter', 'A', 'A2', 'dotara', 'B', 'A3', 'drums', 'jam', 'B2', 'A4', 'out'][part], thin = plan === 'intro' || plan === 'out';
  // Dotara: thumb on the open strings, answering picks above; on its own turn it takes the tune.
  const lead = plan === 'dotara', tune = lead ? vary(R, A, 0.8) : null;
  for (let bar = 0; bar < bars; bar++) {
    for (let i = 0; i < 16; i++) {
      const strong = i % 4 === 0; if (!strong && R() < (thin ? 0.4 : 0.14)) continue;
      const deg = i % 8 === 0 ? 0 : i % 8 === 4 ? (R() < 0.7 ? 3 : 0) : pick[(i + bar) % 8] - (R() < 0.12 ? 1 : 0), low = i % 4 === 0;
      desk.put(string(sr, pitch(sa, scale, deg), 'dotara'), bar * 4 * beat + (i + swing(i, 0.22)) * st + (R() - 0.5) * 0.008, (lead ? 0.17 : 0.3) * (low ? 1 : 0.7) * (0.8 + R() * 0.4), -0.28, 0.12);
    }
    yield;
  }
  if (tune) for (const x of tune) { const f = pitch(sa * 2, scale, x.deg - 5); desk.put(string(sr, f, 'dotara'), x.t * e8, 0.5, 0.18, 0.2); if (x.len >= 2) for (let k = 1; k < x.len * 2; k++) if (R() < 0.75) desk.put(string(sr, f, 'dotara'), x.t * e8 + k * st, 0.26 + (k % 2 ? 0 : 0.07), 0.18, 0.2); } // tremolo on long notes
  yield;
  // Ektara: one string, bent on the beat.
  for (let b = 0; b < bars * 4; b++) if (b % 2 === 0 || R() < 0.45) desk.put(string(sr, sa * (R() < 0.8 ? 1 : 1.5), 'ektara'), b * beat + (b % 2 ? e8 * 0.02 : 0), 0.26 * (thin ? 0.8 : 1), 0.42, 0.18);
  yield;
  // Hand drum and small cymbals.
  if (!thin) for (let bar = 0; bar < bars; bar++) { const last = bar === bars - 1, p = plan === 'drums' ? FILL[(bar + part + groove) % FILL.length] : last && R() < 0.75 ? FILL[R.int(0, 3)] : KAHARBA[(groove + (R() < 0.3 ? 1 : 0)) % KAHARBA.length]; yield* drums(desk, kit, p, bar * 4 * beat, st, R, plan === 'drums' ? 0.42 : 0.31, { sw: 0.2 }); if (plan === 'drums' || part > 4) for (let b = 0; b < 4; b++) desk.put(kit.khol, (bar * 4 + b) * beat + (b === 3 ? st * 2 : 0), 0.22 * (b % 2 ? 0.6 : 1), -0.2, 0.15); }
  if (part > 1) for (let b = 0; b < bars * 4; b++) { desk.put(kit.bellShut, b * beat, 0.045, 0.5, 0.2); desk.put(kit.bell, (b + 0.5) * beat + 0.1 * st, 0.05 * (0.7 + R() * 0.6), 0.5, 0.25); }
  yield;
  const fl = { A: [A, 0.15], A2: [A, 0.6], B: [B, 0.3], A3: [A, 0.85], B2: [B, 0.75], A4: [A, 0.5] }[plan], base = sa * 2;
  let notes = null; if (fl) notes = toNotes(vary(R, fl[0], fl[1]).map((x) => ({ ...x, deg: x.deg - 2 })), base, scale, e8, 0.5, R); else if (plan === 'jam' || plan === 'intro' || plan === 'out') notes = toNotes(improvise(R, bars, 0, 8, plan === 'jam' ? 0.45 : 0.85), base, scale, e8, plan === 'jam' ? 0.5 : 0.4, R);
  if (notes) desk.put(flute(sr, len + 0.6, notes, R.int(1, 1e6)), 0, 0.30, 0.1, 0.45);
  yield;
  yield* desk.hall(1, 1.5, 0.30);
  return { ch: desk.finish(1.12, 4), seconds: len };
}

/** Race remix at 140 bpm: four on the floor under a dhol, tabla fills, a stubborn bass and a plucked riff. */
function* race(sr, part, r, R) {
  const bpm = 140, beat = 60 / bpm, bars = 8, len = bars * 4 * beat, desk = new Desk(sr, len, 1.6), sa = 146.8 * Math.pow(2, r.int(-1, 4) / 12), scale = SCALES[r.pick(['earthy', 'rain', 'earthy'])], kit = drumKit(sr, sa), st = beat / 4, e8 = beat / 2;
  const plan = ['build', 'drop', 'drop2', 'break', 'rise', 'drop3', 'tabla', 'drop4'][part], full = /drop/.test(plan);
  const roots = r.pick([[0, 0, 4, 3], [0, 3, 4, 0], [0, 4, 0, 3], [0, 0, 2, 4]]), dh = r.int(0, 3), hook = theme(r, 5, 5, 0.2), hook2 = theme(r, 6, 8, 0.25), kicks = [];
  const riff = []; { let d = r.int(5, 7); for (let i = 0; i < 16; i++) { riff.push(r() < 0.72 ? d : null); d += r.pick([-1, 1, -2, 2, 0]); d = Math.max(3, Math.min(9, d)); } }
  // Bass and riff first, so the kick can push them down.
  if (plan !== 'break') for (let bar = 0; bar < bars; bar++) { const root = roots[Math.floor(bar / 2) % 4]; for (let i = 0; i < 8; i++) { if (plan === 'rise' && bar > 5) break; const oct = i % 2 ? 2 : 1, f = pitch(sa / 4, scale, root) * oct; if (i === 7 && R() < 0.35) continue; desk.put(bass(sr, e8 * 0.86, f, plan === 'build' ? 250 + bar * 90 : full ? 1100 : 600), (bar * 4 + i * 0.5) * beat, 0.19, 0, 0.02); } yield; }
  if (plan !== 'tabla') for (let bar = 0; bar < bars; bar++) { const root = roots[Math.floor(bar / 2) % 4]; for (let i = 0; i < 16; i++) { const d = riff[(i + (bar % 4 === 3 ? 4 : 0)) % 16]; if (d === null || (plan === 'break' && i % 2)) continue; desk.put(string(sr, pitch(sa, scale, d + (i % 8 === 0 ? root : 0) - (d > 8 ? 5 : 0)), 'lead'), (bar * 4) * beat + i * st, (i % 4 === 0 ? 0.44 : 0.32) * (plan === 'build' ? 0.35 + bar * 0.08 : 1), i % 2 ? 0.4 : -0.4, 0.2); } yield; }
  if (full || plan === 'build' || (plan === 'rise')) for (let b = 0; b < bars * 4; b++) if (full || plan === 'rise' || b >= 16) kicks.push(b * beat);
  if (plan === 'tabla') for (let b = 0; b < bars * 4; b += 2) kicks.push(b * beat);
  desk.pump(kicks, 0.5);
  for (const t of kicks) desk.put(kit.kick, t, plan === 'rise' ? 0.4 : 0.62, 0, 0.03);
  yield;
  // Dhol on top, busier as the piece goes on.
  if (plan !== 'break') for (let bar = 0; bar < bars; bar++) {
    const fill = bar % 4 === 3, p = plan === 'tabla' ? null : fill && R() < 0.7 ? 'BrTrBrTrBBTrTTTT' : DHOL[(dh + (bar % 2) + (part > 4 ? 1 : 0)) % 4];
    if (p) for (let i = 0; i < 16; i++) { const c = p[i]; if (c === '.') continue; const k = c === 'B' ? 'dholBass' : c === 'T' ? 'dholTreble' : 'dholRim'; desk.put(kit[k], bar * 4 * beat + i * st + (R() - 0.5) * 0.005, (c === 'r' ? 0.24 : c === 'B' ? 0.32 : 0.46) * (0.85 + R() * 0.3) * (plan === 'build' ? 0.5 + bar * 0.06 : 1), c === 'B' ? -0.15 : 0.22, 0.14, 0.98 + R() * 0.04); }
    if (plan === 'tabla' || (fill && full)) yield* drums(desk, kit, FILL[(bar + dh) % 4], bar * 4 * beat, st, R, plan === 'tabla' ? 0.42 : 0.26, { pan: 0.4 });
    if (full || plan === 'tabla') { desk.put(kit.clap, (bar * 4 + 1) * beat, 0.34, 0.05, 0.3); desk.put(kit.clap, (bar * 4 + 3) * beat, 0.34, -0.05, 0.3); }
    if (part > 0) for (let i = 0; i < 16; i++) desk.put(kit.shaker, bar * 4 * beat + i * st, 0.11 * (i % 4 === 2 ? 1.5 : 0.8) * (0.8 + R() * 0.4), 0.55, 0.05);
    if (full) for (let b = 0; b < 4; b++) desk.put(kit.bell, (bar * 4 + b + 0.5) * beat, 0.05, -0.5, 0.2);
    yield;
  }
  if (plan === 'rise') { // rolling snare-like dhol that doubles up into the drop
    let t = 0; while (t < len - 0.02) { const u = t / len; desk.put(kit.dholTreble, t, 0.10 + 0.24 * u, (R() - 0.5) * 0.5, 0.2, 0.9 + 0.35 * u); t += u < 0.5 ? beat : u < 0.75 ? e8 : st; }
    const n = Math.floor(len * sr), w = white(n, R.int(1, 1e6)); for (let i = 0; i < n; i++) w[i] *= (i / n) ** 2 * 0.5; let y = 0, z = 0; for (let i = 0; i < n; i++) { const g = 0.02 + 0.5 * (i / n) ** 2; y += g * (w[i] - y); z += 0.02 * (y - z); w[i] = y - z; } desk.put(w, 0, 0.5, 0, 0.2); yield;
  }
  const tn = plan === 'drop2' || plan === 'drop4' ? hook2 : hook;
  if (plan !== 'drop' && plan !== 'tabla' && plan !== 'build') { const ns = [...toNotes(vary(R, tn, 0.35), sa * 2, scale, e8, 0.55, R)]; for (const x of toNotes(vary(R, tn, 0.7), sa * 2, scale, e8, 0.55, R)) ns.push({ ...x, t: x.t + 16 * beat }); desk.put(flute(sr, len + 0.4, ns, R.int(1, 1e6), { air: 0.14, slide: 0.02 }), 0, plan === 'break' ? 0.34 : 0.3, 0, 0.4); }
  if (plan === 'break') for (let bar = 0; bar < bars; bar += 2) { desk.put(reed(sr, 8 * beat, pitch(sa, scale, roots[(bar / 2) % 4]), 5 + bar, 0.4), bar * 4 * beat, 0.075, -0.3, 0.4); desk.put(reed(sr, 8 * beat, pitch(sa, scale, roots[(bar / 2) % 4] + 3), 7 + bar, 0.4), bar * 4 * beat, 0.055, 0.3, 0.4); yield; }
  if (part > 0 && plan !== 'rise') desk.put(kit.dholBass, 0, 0.5, 0, 0.6, 0.72);
  yield;
  yield* desk.hall(0.8, 1.0, 0.24);
  return { ch: desk.finish(0.92, 5), seconds: len };
}

/** Evening: slow flute over tanpura and harmonium, tabla barely touched. */
function* evening(sr, part, r, R) {
  const six = r() < 0.5, bpm = r.range(66, 76), beat = 60 / bpm, per = six ? 6 : 8, bars = six ? 4 : 2, len = bars * per * beat, desk = new Desk(sr, len, 3.4), sa = 138.6 * Math.pow(2, r.int(-2, 2) / 12), scale = SCALES[r.pick(['open', 'bright', 'rain'])], kit = drumKit(sr, sa), eighths = bars * per * 2;
  const A = theme(r, 5, 5, 0.9), B = theme(r, 7, 5, 0.8), plan = ['alap', 'alap2', 'A', 'A2', 'reed', 'B', 'A3', 'jam', 'B2', 'fade'][part], calm = part < 2 || plan === 'fade';
  for (let k = 0, t = 0; t < len; k++, t += beat * 1.5) { desk.put(string(sr, [sa * 0.75, sa, sa, sa * 0.5][k % 4], 'tanpura'), t + (R() - 0.5) * 0.03, 0.2, k % 2 ? 0.3 : -0.3, 0.3); if (k % 4 === 3) yield; }
  // Harmonium pads move once a bar between notes of the scale; on its own turn it sings the tune.
  const pads = r.pick([[0, 3, 2, 0], [0, 2, 3, 3], [0, 4, 3, 0]]), pd = len / 4;
  if (!calm || part === 1) for (let k = 0; k < 4; k++) { desk.put(reed(sr, pd * 1.04, pitch(sa, scale, pads[k]), 3 + k, 0.25), k * pd, 0.045, -0.25, 0.35); desk.put(reed(sr, pd * 1.04, pitch(sa, scale, pads[k] + 3), 9 + k, 0.2), k * pd, 0.034, 0.25, 0.35); yield; }
  const u = len / 32, sing = plan === 'reed' ? vary(R, A, 0.4) : null; // tunes are 32 steps long, stretched to the block
  if (sing) for (const x of sing) { desk.put(reed(sr, x.len * u * 1.05, pitch(sa * 2, scale, x.deg - 5), 21, 0.55), x.t * u, 0.17, 0.05, 0.35); }
  yield;
  if (!calm) { const pat = (six ? DADRA : KAHARBA)[r.int(0, 3)], cells = Math.round(eighths / pat.length); const sp = len / (cells * pat.length); for (let c = 0; c < cells; c++) yield* drums(desk, kit, c === cells - 1 && R() < 0.5 ? (six ? 'D.tkT.tkD.Nt' : FILL[2]) : pat, c * pat.length * sp, sp, R, 0.2, { rev: 0.3 }); for (let b = 0; b < bars * per; b += 2) desk.put(kit.bell, b * beat, 0.022, 0.4, 0.4); }
  const tune = { A: [A, 0.3], A2: [A, 0.7], B: [B, 0.4], A3: [A, 0.9], B2: [B, 0.8] }[plan];
  const notes = tune ? toNotes(vary(R, tune[0], tune[1]).map((x) => ({ ...x, deg: x.deg - 3 })), sa * 2, scale, u, 0.5, R) : plan === 'reed' ? null : toNotes(improvise(R, 4, -1, 8, 0.86), sa * 2, scale, u, 0.44, R);
  if (notes) desk.put(flute(sr, len + 1, notes, R.int(1, 1e6), { air: 0.12, slide: 0.07, vib: 0.009 }), 0, 0.34, 0, 0.6);
  yield;
  yield* desk.hall(1.35, 2.6, 0.36);
  return { ch: desk.finish(1.25, 5), seconds: len };
}

const PARTS = { baul: 12, race: 8, evening: 10 }, PLAYERS = { baul: folk, race, evening };
/** Renders block number `block` of a station. Returns { ch: [left, right], seconds } where seconds excludes the ring-out. */
export function* composeBlock(station, block, seed = 1, sr = 44100) {
  const parts = PARTS[station], song = Math.floor(block / parts), part = block % parts, k = (seed + 1) * 7919 + station.length * 104729 + song * 1299709;
  return yield* PLAYERS[station](sr, part, makeRng(k), makeRng(k + (part + 1) * 15485863));
}
