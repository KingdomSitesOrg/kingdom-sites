// The live mixer: takes a plain description of the moment (speed, surface,
// place, listener) and turns it into levels and pitches for pre-rendered
// loops, plus a small pool of positioned one-shots. It accepts any
// BaseAudioContext, so tests can render it offline.

import { MOTOR_REF, WHEEL_TURNS, WHEEL_LOOP } from './audio-bank.js';
import { room } from './audio-dsp.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const SOUND = 343; // m/s

/**
 * Order 1 of the motor tone in Hz for a road speed in km/h. Matches the
 * recording (708 Hz at 28 km/h), then climbs more slowly so that 270 km/h is a
 * scream near 2.9 kHz and not a whistle.
 */
export const motorHz = (kmh) => (30.1 * kmh) / (1 + kmh / 150);

/** One audio parameter with a memory, so unchanged values cost nothing. */
class Param {
  constructor(param, v) { this.p = param; this.v = v; param.value = v; }
  to(v, t, tc) { const d = v - this.v; if (d < 0 ? -d <= 0.0008 + Math.abs(this.v) * 0.004 : d <= 0.0008 + Math.abs(this.v) * 0.004) { if (v !== 0 || this.v === 0) return; } this.v = v; this.p.setTargetAtTime(v, t, tc); }
}

/** A looping bed that only runs while it can be heard. */
class Loop {
  constructor(eng, name, out, { v = 0, lp = 0, pan = 0, tc = 0.05 } = {}) {
    const ac = eng.ac;
    this.eng = eng; this.name = name; this.v = v; this.tc = tc; this.src = null; this.idle = 0; this.rateV = 1;
    this.node = ac.createGain(); this.gain = new Param(this.node.gain, 0);
    let last = this.node; this.head = this.node;
    if (lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.5; f.connect(this.node); this.head = f; this.lp = new Param(f.frequency, lp); }
    if (pan !== null && pan !== 0 && ac.createStereoPanner) { const p = ac.createStereoPanner(); last.connect(p); last = p; this.pan = new Param(p.pan, pan); }
    last.connect(out);
  }
  set(gain, rate, lp) {
    const t = this.eng.now;
    if (gain < 0.0012) gain = 0;
    if (gain === 0) {
      this.gain.to(0, t, this.tc);
      if (this.src && (this.idle += this.eng.dt) > 1.2) { this.src.stop(); this.src.disconnect(); this.src = null; }
      return;
    }
    this.idle = 0;
    if (!this.src) {
      const b = this.eng.bank[this.name]?.[this.v];
      if (!b) return;
      const s = (this.src = this.eng.ac.createBufferSource()); s.buffer = b; s.loop = true;
      this.rate = new Param(s.playbackRate, rate ?? 1); s.connect(this.head); s.start(t, Math.random() * b.duration * 0.98);
    }
    this.gain.to(gain, t, this.tc);
    if (rate !== undefined) this.rate.to(rate, t, this.tc);
    if (lp !== undefined && this.lp) this.lp.to(lp, t, this.tc);
  }
  /** Swap to another recording: let the old one fade, start the new one silent. */
  use(name) { if (name === this.name) return; if (this.src) { this.src.stop(this.eng.now + 0.05); this.src = null; } this.name = name; this.node.gain.cancelScheduledValues(this.eng.now); this.node.gain.setTargetAtTime(0, this.eng.now, 0.012); this.gain.v = 0; }
}

// Which loops each ground type plays: [loop, amount, ...].
const GROUND = {
  asphalt: { rollRoad: 1, asphalt: 1 }, paved: { rollRoad: 1, asphalt: 0.7, planks: 0.22 }, wood: { rollRoad: 0.45, planks: 1 },
  dirt: { rollDirt: 1, dirt: 1 }, sand: { rollDirt: 0.55, sand: 1 }, grass: { rollDirt: 0.7, grass: 1 }, field: { rollDirt: 1, dirt: 0.55, grass: 0.35 },
  crop: { rollDirt: 0.75, grass: 1, straw: 0.4 }, water: { sand: 0.5 },
};
const SURFACE_LOOPS = ['rollRoad', 'rollDirt', 'asphalt', 'dirt', 'sand', 'grass', 'straw', 'planks'];
const LOOSE = { dirt: 1, sand: 1, grass: 1, field: 1, crop: 1 };

/**
 * Background events per place: name, places it belongs to, seconds between
 * calls when that place is at full strength, loudness, distance range, and
 * whether it belongs to day (1), night (-1) or both (0).
 */
const LIFE = [
  ['bulbul', { field: 0.8, trees: 1, village: 0.6 }, 4.6, 0.34, 14, 60, 1], ['doel', { trees: 1, village: 0.7, field: 0.5 }, 7.5, 0.30, 16, 70, 1], ['dove', { trees: 1, field: 0.5, village: 0.6 }, 9, 0.34, 25, 80, 1],
  ['shalik', { village: 1, field: 0.7, bazar: 0.4 }, 9, 0.26, 12, 50, 1], ['sparrow', { village: 1, bazar: 0.7, city: 0.35 }, 5.5, 0.18, 8, 30, 1], ['crow', { bazar: 1, city: 0.9, village: 0.7, field: 0.45 }, 9, 0.42, 25, 90, 1],
  ['bamboo', { trees: 1, village: 0.5 }, 9, 0.30, 8, 30, 0], ['cow', { village: 0.7, field: 0.5 }, 38, 0.5, 30, 90, 0], ['goat', { village: 1, bazar: 0.3 }, 15, 0.42, 15, 60, 1], ['chicken', { village: 1, bazar: 0.35 }, 8, 0.38, 10, 40, 1], ['duck', { village: 0.7, river: 0.5 }, 24, 0.34, 18, 50, 1],
  ['handpump', { village: 1 }, 22, 0.34, 18, 45, 1], ['kids', { village: 1, bazar: 0.35, city: 0.25 }, 13, 0.34, 35, 80, 1], ['dog', { village: 0.7, city: 0.4, bazar: 0.4, field: 0.25 }, 26, 0.5, 60, 170, -0.6],
  ['hawker', { bazar: 1, city: 0.25 }, 3.4, 0.46, 9, 38, 0.8], ['clank', { bazar: 1, city: 0.3 }, 2.2, 0.32, 7, 30, 0.8], ['honkBell', { bazar: 1, city: 0.6, village: 0.25 }, 3.6, 0.30, 10, 40, 0.6], ['honkVan', { bazar: 0.7, city: 0.5 }, 13, 0.28, 15, 50, 0.6], ['hammer', { bazar: 0.8, city: 0.9, kiln: 0.5 }, 13, 0.36, 25, 80, 1],
  ['honkCar', { city: 1, highway: 0.2 }, 4.2, 0.36, 40, 130, 0.5], ['honkCng', { city: 1, bazar: 0.5 }, 3.8, 0.32, 25, 100, 0.5], ['honkMoto', { city: 1, bazar: 0.6 }, 5, 0.32, 25, 90, 0.5], ['honkBus', { city: 1, highway: 0.35 }, 9, 0.42, 60, 170, 0.4], ['saw', { city: 0.8, bazar: 0.25 }, 24, 0.22, 40, 100, 1],
  ['frog', { field: 0.8, river: 1, village: 0.5 }, 2.4, 0.30, 10, 50, -1], ['owlet', { trees: 1, village: 0.7 }, 20, 0.30, 25, 80, -1],
];

/** Birds that sing most at dawn and again before dusk. */
const CHORUS = { bulbul: 1, doel: 1, dove: 1, shalik: 1 };

const HORNS = [
  { id: 'beeper', name: 'Beeper', bn: 'বিপ হর্ন', loop: 'hornReal', gain: 0.62 },
  { id: 'bulb', name: 'Bulb honk', bn: 'ভেঁপু', shot: 'hornBulb', up: 'hornBulbUp', gain: 0.5, every: 0.52 },
  { id: 'air', name: 'Bus air horn', bn: 'বাসের হর্ন', loop: 'hornAir', gain: 0.8, scoop: 0.9 },
  { id: 'musical', name: 'Musical', bn: 'মিউজিক হর্ন', loop: 'hornTune', gain: 0.72, start: true },
];

// loop, idle pitch, extra pitch per m/s, loudness, reference distance, how much of it is heard at a standstill
const ENGINES = {
  bus: ['engDiesel', 0.42, 0.040, 1.15, 7, 0.5], truck: ['engDiesel', 0.38, 0.038, 1.25, 7, 0.5], minibus: ['engDiesel', 0.55, 0.045, 0.9, 6, 0.45], tractor: ['engTok', 0.9, 0.09, 1.1, 7, 0.7], car: ['engCar', 0.32, 0.045, 0.6, 5, 0.3],
  cng: ['engCng', 0.5, 0.06, 0.8, 5, 0.45], moto: ['engMoto', 0.45, 0.065, 0.8, 5, 0.4], easy: ['motorLo', 0.04, 0.13, 0.42, 4, 0], cycle: ['engCycle', 0.4, 0.14, 0.4, 3, 0], boat: ['engTok', 0.95, 0.04, 1, 14, 1],
};
/** Whatever the traffic module calls a vehicle, find the closest engine for it. */
export function engineFor(kind = '') {
  const k = String(kind).toLowerCase();
  if (ENGINES[k]) return ENGINES[k];
  if (/mini|micro|leguna|laguna|human|pickup|ambul/.test(k)) return ENGINES.minibus;
  if (/bus|coach/.test(k)) return ENGINES.bus;
  if (/truck|lorry|dump|tanker/.test(k)) return ENGINES.truck;
  if (/tractor|nosimon|nasiman|tiller|troll/.test(k)) return ENGINES.tractor;
  if (/moto|scoot/.test(k)) return ENGINES.moto;
  if (/cng|babytaxi/.test(k)) return ENGINES.cng;
  if (/easy|electric|^e-?rick|battery|^auto/.test(k)) return ENGINES.easy;
  if (/cycle|rickshaw|van|cart|pedal|^bike/.test(k)) return ENGINES.cycle;
  if (/boat|trawler|launch/.test(k)) return ENGINES.boat;
  return ENGINES.car;
}

export class SoundEngine {
  constructor(ac, { mobile = false, bank = {} } = {}) {
    this.ac = ac; this.bank = bank; this.mobile = mobile; this.now = ac.currentTime; this.dt = 1 / 60; this.maxShots = mobile ? 11 : 14;
    const G = (v, ...to) => { const g = ac.createGain(); g.gain.value = v; for (const n of to) g.connect(n); return g; };
    const F = (type, f, q, to, gain) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (gain !== undefined) b.gain.value = gain; b.connect(to); return b; };

    // --- master: gentle glue, then a limiter, then a curve that cannot pass -1 dBFS.
    this.out = G(1, ac.destination);
    const clip = ac.createWaveShaper(), N = 4097, c = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = ((i / (N - 1)) * 2 - 1) * 2, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.62 ? a : 0.62 + 0.255 * Math.tanh((a - 0.62) / 0.255)); }
    clip.curve = c; clip.connect(this.out);
    const post = G(0.5 * 0.80, clip); // 0.5 = the curve covers +-2; the rest takes back the limiter's own make-up gain
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12; lim.connect(post);
    const glue = ac.createDynamicsCompressor(); glue.threshold.value = -20; glue.knee.value = 14; glue.ratio.value = 2.4; glue.attack.value = 0.02; glue.release.value = 0.28;
    this.trim = G(0.62, lim); glue.connect(this.trim);
    const hp = F('highpass', 30, 0.7, glue);
    this.gate = G(1, hp); this.gateP = new Param(this.gate.gain, 1); // pause ducking; menu clicks bypass it
    this.uiBus = G(1, hp); this.uiVol = new Param(this.uiBus.gain, 1);
    this.sfx = G(1, this.gate); this.sfxVol = new Param(this.sfx.gain, 1);
    this.music = G(1, this.gate); this.musicVol = new Param(this.music.gain, 1);
    this.musicDuck = G(1, this.music); this.duckP = new Param(this.musicDuck.gain, 1); this.duck = 0;
    this.masterP = new Param(this.out.gain, 1);

    // --- places: three small rooms, mixed by surroundings.
    this.send = G(1);
    this.rooms = [];
    const IR = [
      { taps: [[34, 0.10, 0.6], [61, 0.07, -0.7], [118, 0.05, 0.3]], tail: 0.10, t60: 0.7, lp: 2600, lpEnd: 700, pre: 0.03, seed: 31, d: 0.75 }, // open fields: a faint smear
      { taps: [[17, 0.55, -0.9], [23, 0.5, 0.9], [38, 0.36, 0.7], [47, 0.32, -0.6], [71, 0.22, -0.3], [88, 0.18, 0.5]], tail: 0.34, t60: 1.25, lp: 5200, lpEnd: 1300, pre: 0.02, seed: 32, d: 1.25 }, // between buildings
      { taps: [[12, 0.2, 0.4], [21, 0.16, -0.6]], tail: 0.42, t60: 0.62, lp: 3400, lpEnd: 900, pre: 0.008, seed: 33, d: 0.6 }, // under trees
    ];
    for (const r of IR) {
      if (mobile && r.seed === 33) { this.rooms.push(null); continue; } // two convolvers are enough on a phone
      const sr = ac.sampleRate, ch = room(sr, mobile ? r.d * 0.7 : r.d, r), b = ac.createBuffer(2, ch[0].length, sr);
      b.copyToChannel(ch[0], 0); b.copyToChannel(ch[1], 1);
      const cv = ac.createConvolver(); cv.normalize = false; cv.buffer = b;
      const g = G(0, cv); this.send.connect(g); cv.connect(this.sfx); this.rooms.push(new Param(g.gain, 0));
    }

    // --- buses. "Outside" gets a little duller when the camera sits inside the rickshaw.
    this.outside = F('lowpass', 19000, 0.5, this.sfx); this.outLp = new Param(this.outside.frequency, 19000);
    this.near = G(1, this.sfx); this.nearSend = G(0.10, this.send); this.near.connect(this.nearSend);
    this.mid = F('lowpass', 7000, 0.4, this.outside); this.mid.connect(G(0.30, this.send));
    this.far = F('lowpass', 2100, 0.4, this.outside); this.far.connect(G(0.75, this.send));
    this.close = G(1, this.outside); this.close.connect(G(0.14, this.send));
    this.ambBus = G(1, this.outside); this.ambP = new Param(this.ambBus.gain, 1);
    this.motor = F('lowpass', 9000, 0.6, this.sfx); this.motorLp = new Param(this.motor.frequency, 9000); this.motorSend = G(0.05, this.send); this.motor.connect(this.motorSend);
    this.motorCut = G(1, this.motor); this.cutP = new Param(this.motorCut.gain, 1);
    this.road = G(1, this.sfx); this.air = G(1, this.sfx);

    // --- loops
    const L = (this.L = {}), add = (n, out, o) => { L[(o && o.as) || n] = new Loop(this, n, out, o); };
    for (const n of ['motorLo', 'growlLo', 'motorHi', 'growlHi', 'boost', 'sputter']) add(n, this.motorCut, { tc: 0.035 });
    for (const n of SURFACE_LOOPS) add(n, this.road, { tc: 0.06 });
    for (const n of ['squeal', 'scrub', 'brake', 'drag', 'wobble', 'rattle', 'grindMetal', 'grindHard']) add(n, this.road, { tc: 0.03 });
    add('wind', this.air, { lp: 900, tc: 0.12 }); add('hiss', this.air, { tc: 0.12 }); add('canopy', this.air, { tc: 0.12 });
    for (const n of ['breeze', 'insects', 'crickets', 'cityWash', 'river', 'sizzle']) add(n, this.ambBus, { tc: 0.6 });
    add('walla', this.ambBus, { as: 'wallaL', v: 0, pan: -0.65, tc: 0.5 }); add('walla', this.ambBus, { as: 'wallaR', v: 1, pan: 0.65, tc: 0.5 });
    this.pump = this.spot('engTok', this.far); this.boat = this.spot('engTok', this.far);
    this.train = this.spot('train', this.outside, 6000); this.bell = this.spot('crossing', this.outside, 6000);
    this.cars = []; for (let i = 0; i < (mobile ? 4 : 6); i++) this.cars.push(Object.assign(this.spot('engCar', this.outside, 6000), { who: null }));

    // --- running state
    this.shots = []; this.last = {}; this.lastV = {}; this.life = LIFE.map((l) => ({ l, t: Math.random() * l[2] }));
    this.load = 0; this.boostAmt = 0; this.wasBoost = false; this.whine = 0; this.strawAmt = 0; this.comp = [0, 0, 0]; this.creakT = 0; this.clunkT = 0; this.settle = 0.5; this.cutT = 0; this.scr = { level: 0, speed: 0, hard: 0, t: -9 };
    this.horn = null; this.hornKind = 0; this.hornT = 0; this.gust = 0; this.shotT = 0; this.spatT = 0;
    this._sp = { gain: 0, pan: 0, d: 0, dop: 1 }; this.S = null; this.surf = {}; for (const n of SURFACE_LOOPS) this.surf[n] = 0;
    this.tracks = []; this.musicNext = 0;
  }

  /** A loop with a place in the world. */
  spot(name, out, lp = 0) { return new Loop(this, name, out, { lp, pan: 0.0001, tc: 0.07 }); }

  /** Distance loss, left-right position and Doppler for a point, as heard by the listener. Result is reused. */
  place(x, y, z, ref, vx = 0, vz = 0) {
    const S = this.S, o = this._sp;
    if (!S) { o.gain = 1; o.pan = 0; o.d = 0; o.dop = 1; return o; }
    const dx = x - S.lx, dy = y - S.ly, dz = z - S.lz, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.01;
    o.d = d; o.gain = ref / (ref + Math.max(0, d - ref * 0.5));
    o.gain *= 1 - smooth(260, 620, d);
    o.pan = clamp(((dx * S.rx + dz * S.rz) / d) * 0.92 * smooth(0.3, 4, d), -1, 1);
    const vr = ((vx - S.lvx) * dx + (vz - S.lvz) * dz) / d; // > 0 when moving apart
    o.dop = clamp(SOUND / (SOUND + clamp(vr, -120, 160)), 0.66, 1.5);
    return o;
  }

  /**
   * Plays a one-shot. opts: gain, rate, pos {x,y,z}, vel, ref (metres at full
   * loudness), pan, bus ('ui' | 'near' | world by distance), delay, gap (minimum
   * seconds between two of the same), prio, v (variant).
   */
  shot(name, o = {}) {
    const set = this.bank[name];
    if (!set) return null;
    const ac = this.ac, t = ac.currentTime, gap = o.gap ?? 0.045;
    if (t - (this.last[name] ?? -9) < gap) return null;
    let count = 0; for (const b of set) if (b) count++;
    if (!count) return null;
    let gain = o.gain ?? 1, pan = o.pan ?? 0, bus = o.bus === 'ui' ? this.uiBus : this.near, rate = o.rate ?? 1;
    if (o.pos) {
      const p = this.place(o.pos.x, o.pos.y ?? (this.S ? this.S.ly : 0), o.pos.z, o.ref ?? 9, o.vel?.x, o.vel?.z);
      gain *= p.gain; pan = p.pan; rate *= p.dop; bus = o.bus === 'near' ? this.near : p.d < 28 ? this.close : p.d < 95 ? this.mid : this.far;
    }
    if (gain < 0.006) return null;
    // Full house: the quietest, least important voice gives way.
    const prio = (o.prio ?? 0) + gain;
    if (this.shots.length >= this.maxShots) { let w = null, wp = 0; for (const s of this.shots) { const p = s.prio - (t - s.t0) * 2.5; if (!w || p < wp) { w = s; wp = p; } } if (wp > prio) return null; this.stop(w, 0.012); }
    let v = o.v ?? Math.floor(Math.random() * set.length); if (o.v === undefined && set.length > 1 && v === this.lastV[name]) v = (v + 1) % set.length;
    while (!set[v]) v = (v + 1) % set.length;
    this.lastV[name] = v; this.last[name] = t;
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = set[v]; s.playbackRate.value = clamp(rate, 0.2, 4); g.gain.value = gain; s.connect(g);
    let p = null; if ((pan !== 0 || o.pos) && ac.createStereoPanner) { p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(bus); } else g.connect(bus);
    const voice = { s, g, p, prio, t0: t, base: o.gain ?? 1, rate: o.rate ?? 1, ref: o.ref ?? 9, x: 0, y: 0, z: 0, vx: o.vel?.x || 0, vz: o.vel?.z || 0, world: !!o.pos && set[v].duration > 0.45, gv: gain, pv: pan };
    if (o.pos) { voice.x = o.pos.x; voice.y = o.pos.y ?? 0; voice.z = o.pos.z; }
    s.onended = () => { const i = this.shots.indexOf(voice); if (i >= 0) this.shots.splice(i, 1); g.disconnect(); p?.disconnect(); };
    s.start(t + (o.delay || 0)); this.shots.push(voice);
    return voice;
  }
  stop(v, fade = 0.03) { const t = this.ac.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, fade / 3); try { v.s.stop(t + fade * 1.6); } catch { /* already over */ } const i = this.shots.indexOf(v); if (i >= 0) this.shots.splice(i, 1); }

  // ---------------------------------------------------------------- horn
  static HORNS = HORNS;
  hornOn() {
    const h = HORNS[this.hornKind], t = this.ac.currentTime;
    this.hornT = 0;
    if (h.shot) { this.shot(h.shot, { gain: h.gain, prio: 5, gap: 0.12, rate: 0.98 + Math.random() * 0.04 }); this.horn = { h, next: h.every }; return; }
    const b = this.bank[h.loop]?.[0]; if (!b) { this.horn = { h }; return; }
    const s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.near);
    if (h.scoop) { s.playbackRate.setValueAtTime(h.scoop, t); s.playbackRate.setTargetAtTime(1, t, 0.022); }
    g.gain.setTargetAtTime(h.gain, t, h.scoop ? 0.012 : 0.003); s.start(t);
    this.horn = { h, s, g, on: true };
  }
  hornOff() {
    const n = this.horn, t = this.ac.currentTime; this.horn = null;
    if (!n) return;
    if (n.h.up) this.shot(n.h.up, { gain: 0.35, prio: 4 });
    if (n.s) { n.g.gain.cancelScheduledValues(t); n.g.gain.setTargetAtTime(0, t, n.h.scoop ? 0.03 : 0.006); n.s.stop(t + 0.25); n.s.onended = () => n.g.disconnect(); }
  }
  hornHold(dt) {
    const n = this.horn; this.hornT += dt;
    if (n.h.shot && this.hornT > n.next) { n.next += n.h.every; this.shot(n.h.shot, { gain: n.h.gain, prio: 5, gap: 0.12, rate: 0.97 + Math.random() * 0.05 }); }
    if (n.h.id === 'beeper' && n.g) { // leaning on the button gives the burst rhythm of the real driver: 0.56 s on, 0.12 s off
      const u = this.hornT < 0.62 ? 0 : ((this.hornT - 0.62) % 0.68), on = this.hornT < 0.62 || u > 0.12;
      if (on !== n.on) { n.on = on; n.g.gain.setTargetAtTime(on ? n.h.gain : 0, this.now, 0.004); }
    }
  }

  // ---------------------------------------------------------------- events from the world
  /** Something solid hit something. strength 0..1, by material. */
  impact(mat, strength, pos, player, broke) {
    const s = clamp01(strength), g = 0.16 + 0.84 * Math.pow(s, 0.65), rate = 1.12 - 0.24 * s + (Math.random() - 0.5) * 0.12;
    const own = player ? { bus: 'near', prio: 3 + s } : { prio: s };
    const at = (name, k, r = 1, extra) => this.shot(name, { ...own, ...(player ? { pan: clamp(this.side(pos) * 0.5, -0.5, 0.5) } : { pos }), gain: g * k, rate: rate * r, ref: 12, ...extra });
    switch (mat) {
      case 'tin': at('hitTin', 0.95); break;
      case 'brick': at('hitBrick', 0.95); break;
      case 'concrete': case 'paved': case 'asphalt': at('hitConcrete', 0.9); break;
      case 'wood': case 'planks': at('hitWood', 0.95); break;
      case 'bamboo': at('hitBamboo', 0.9); break;
      case 'glass': at('hitGlass', 0.85); break;
      case 'clay': case 'pot': at('hitClay', 0.85); break;
      case 'fruit': case 'veg': at('hitFruit', 0.8); break;
      case 'cloth': case 'plastic': case 'sack': at('hitCloth', 0.8); break;
      case 'hay': case 'straw': case 'crop': at('hitHay', 0.8); break;
      case 'tree': case 'leaves': case 'banana': at('hitTree', 0.95); break;
      case 'dirt': case 'sand': case 'grass': case 'field': at('hitDirt', 0.8); break;
      case 'water': at('splash', 0.7); break;
      default: at('hitMetal', 0.95);
    }
    if (!player) return;
    // The rickshaw's own body answers every knock, more so the harder it is.
    if (mat !== 'metal' && s > 0.10) at('hitMetal', broke ? 0.35 : 0.3 + 0.6 * s, 0.95, { delay: 0.004, prio: 1.5 + s });
    if (s > 0.2) at('jingle', 0.4 + s * 0.4, 1, { delay: 0.05, prio: 0.6 });
    if (s > 0.55) { at('sub', 0.8 * s, 1, { prio: 1.5 }); at('hitGlass', 0.35 * s, 1, { delay: 0.03, prio: 1 }); }
    if (s > 0.15) this.duck = Math.max(this.duck, s);
  }
  side(pos) { const S = this.S; if (!S || !pos) return 0; const dx = pos.x - S.px, dz = pos.z - S.pz, d = Math.hypot(dx, dz) || 1; return (dx * S.rx + dz * S.rz) / d; }
  scrape(speed, mat) { const s = this.scr; s.level = clamp01(0.25 + speed / 26); s.speed = speed; s.hard = /brick|concrete|wood|tree|bamboo|dirt|asphalt|paved|undefined/.test(String(mat)) ? 1 : 0; s.t = this.now; }
  rustle(speed) { this.strawAmt = Math.max(this.strawAmt, clamp01(speed / 14)); this.strawT = this.now; if (speed > 5) this.shot('hitHay', { gain: 0.35 + clamp01(speed / 25) * 0.5, prio: 1, gap: 0.5 }); }

  // ---------------------------------------------------------------- every frame
  /** S is the snapshot audio.js fills in each frame: speeds, ground, damage, listener, surroundings. */
  update(S, dt) {
    this.S = S; this.dt = dt; this.now = this.ac.currentTime;
    const t = this.now, L = this.L, inside = S.inside ? 1 : 0;
    const v = S.kmh, sp = clamp01(v / 270), roll = Math.abs(S.wheelKmh);

    // Motor. Load follows the pedal with a little lag; lifting off leaves a thin overrun whine.
    this.load = damp(this.load, S.wrecked ? 0 : Math.abs(S.throttle), S.throttle > this.load ? 9 : 5, dt);
    this.boostAmt = damp(this.boostAmt, S.boosting ? 1 : 0, S.boosting ? 7 : 4, dt);
    this.whine = damp(this.whine, motorHz(roll) * (1 + 0.05 * this.boostAmt + 0.012 * this.load), 14, dt);
    const f = this.whine, ld = this.load, hi = smooth(950, 1750, f), lo = 1 - hi, moving = smooth(1.5, 22, roll), start = ld * (1 - smooth(4, 40, roll));
    L.motorLo.set((0.12 + 0.24 * ld + 0.07 * moving) * moving * lo * (0.8 + 0.5 * smooth(20, 70, roll)), clamp(f / MOTOR_REF.lo, 0.06, 3));
    L.growlLo.set((0.05 + 0.36 * ld) * Math.max(moving, start * 0.8) * lo, clamp(Math.max(f, 55 + 90 * ld) / MOTOR_REF.lo, 0.1, 3));
    L.motorHi.set((0.14 + 0.34 * ld) * hi * (0.75 + 0.55 * sp) * (1 + 0.25 * this.boostAmt), clamp(f / MOTOR_REF.hi, 0.3, 2.2));
    L.growlHi.set((0.03 + 0.54 * ld) * hi * (0.35 + 0.95 * smooth(70, 260, v)) * (1 + 0.4 * this.boostAmt), clamp(f / MOTOR_REF.hi, 0.3, 2.2));
    this.motorLp.to((inside ? 4200 : 3200) + 9000 * ld + 5000 * sp, t, 0.08);
    L.boost.set(0.75 * this.boostAmt, 0.72 + 0.5 * sp + 0.1 * this.boostAmt);
    if (S.boosting !== this.wasBoost) { this.wasBoost = S.boosting; this.shot(S.boosting ? 'boostOn' : 'boostOff', { gain: S.boosting ? 0.75 : 0.6, prio: 3, gap: 0.25 }); }
    // A hurt controller cuts out in stutters and crackles.
    const sick = S.dMotor; L.sputter.set(sick > 0.15 ? 0.8 * smooth(0.15, 0.9, sick) * (0.25 + 0.75 * ld) * Math.max(moving, ld) : 0, 0.8 + 0.6 * sp);
    this.cutT -= dt; if (this.cutT <= 0) { const cut = sick > 0.3 && ld > 0.2 && Math.random() < sick * 0.55; this.cutP.to(cut ? 0.12 : 1, t, 0.008); this.cutT = cut ? 0.03 + Math.random() * 0.09 : 0.06 + Math.random() * 0.4 * (1.2 - sick); }

    // Tyres and road.
    const ground = GROUND[S.surface] || GROUND.asphalt, gr = S.grounded ? 1 : 0, low = Math.pow(clamp01(v / 120), 0.62), top = Math.pow(clamp01(v / 260), 1.15);
    this.strawAmt = t - (this.strawT ?? -9) < 0.12 ? this.strawAmt : damp(this.strawAmt, 0, 7, dt);
    for (const n of SURFACE_LOOPS) {
      let k = (ground[n] || 0) * gr; if (n === 'straw') k = Math.max(k, this.strawAmt * 1.2); if (n === 'planks') k = Math.max(k, S.deck * gr * 0.8);
      this.surf[n] = damp(this.surf[n], k, 12, dt);
      const rumble = n === 'rollRoad' ? 1.0 : n === 'rollDirt' ? 1.9 : 0;
      const g = rumble ? rumble * (0.62 * low + 0.2 * top) : n === 'asphalt' ? 0.05 * low + 0.36 * top : n === 'planks' ? 0.8 * low : (n === 'dirt' ? 0.2 : 0.4) * low + 0.38 * top;
      L[n].set(this.surf[n] * g * (inside ? (rumble ? 1.25 : 0.7) : 1), rumble ? 0.86 + 0.34 * sp : n === 'planks' ? clamp(v / 42, 0.15, 3.2) : 0.72 + 0.62 * Math.pow(sp, 0.7));
    }
    const loose = LOOSE[S.surface] ? 1 : 0, sl = S.grounded ? S.slip * smooth(4, 26, v) : 0;
    L.squeal.set(loose ? 0 : 0.62 * smooth(0.12, 0.75, sl), 0.82 + 0.22 * sl + 0.26 * sp);
    L.scrub.set((loose ? 0.75 : 0.16) * smooth(0.08, 0.7, sl), 0.8 + 0.35 * sp + 0.1 * sl);
    L.brake.set(S.brake > 0.25 && gr ? 0.16 * smooth(0.25, 0.9, S.brake) * smooth(1.5, 6, v) * (1 - smooth(16, 44, v)) : 0, 0.94 + clamp01(v / 40) * 0.12);

    // Air: loudness goes with the square of speed, and brightens as it rises.
    this.gust += dt; const wv = v * (S.grounded ? 1 : 1.12), w2 = Math.pow(clamp01(wv / 270), 1.75);
    L.wind.set((0.015 + 0.9 * w2) * (inside ? 0.8 : 1) * (wv > 8 ? 1 : 0), 0.78 + 0.55 * sp, 260 + 3600 * Math.pow(sp, 1.2));
    L.hiss.set(0.30 * Math.pow(sp, 2.3) * (inside ? 0.55 : 1), 0.75 + 0.5 * sp);
    L.canopy.set((inside ? 0.5 : 0.16) * smooth(45, 210, v), 0.7 + 0.8 * sp);

    // Body: rattle from rough ground, knocks from the springs, sounds of damage.
    const buzz = clamp01(S.rough * 1.1) * smooth(3, 55, v) * gr;
    L.rattle.set((inside ? 1.5 : 0.7) * (0.06 * smooth(6, 60, v) + 0.36 * buzz) * (1 + 1.6 * S.dTotal) + 0.25 * S.dTotal * smooth(5, 50, v), 0.85 + 0.45 * sp + 0.1 * buzz);
    const rev = (v / 3.6) / 1.696, wr = clamp((rev * WHEEL_LOOP) / WHEEL_TURNS, 0.08, 2.6);
    L.drag.set(gr * 0.85 * smooth(0.3, 0.9, S.dFront) * smooth(2, 18, v) * (1 - 0.6 * smooth(120, 240, v)), wr);
    L.wobble.set(gr * 0.95 * smooth(0.35, 0.9, S.dWheel) * smooth(3, 25, v) * (1 - 0.7 * smooth(90, 200, v)), wr);
    this.creakT -= dt; this.clunkT -= dt;
    if (this.settle > 0) { this.settle -= dt; this.clunkT = this.creakT = 0.05; } // just put down on the road: the springs finding their length is not a bump
    if (dt > 0) for (let i = 0; i < 3; i++) {
      const cv = Math.abs(S.comp[i] - this.comp[i]) / dt; // m/s: smooth asphalt stays below 0.1, tracks reach 0.5, kerbs 2
      this.comp[i] = S.comp[i];
      if (cv > 0.42 && this.clunkT <= 0 && v > 4) { const k = clamp01((cv - 0.42) / 2.6); this.clunkT = 0.09 + Math.random() * 0.12; this.shot('clunk', { gain: (0.12 + 0.5 * k) * (inside ? 1.25 : 0.9), rate: 0.9 + Math.random() * 0.25, pan: i ? (i === 1 ? -0.3 : 0.3) : 0, prio: 0.6 }); if (k > 0.2) this.shot('jingle', { gain: 0.14 + 0.25 * k, rate: 0.9 + Math.random() * 0.3, delay: 0.015, prio: 0.3 }); }
      else if (cv > 0.045 && this.creakT <= 0 && v < 60) { this.creakT = 0.7 + Math.random() * 2.2; this.shot('creak', { gain: (inside ? 0.2 : 0.11) * (0.5 + Math.random() * 0.5 + clamp01(cv / 0.4) * 0.5), rate: 0.75 + Math.random() * 0.5, pan: i ? (i === 1 ? -0.3 : 0.3) : 0 }); }
    }
    const sc = this.scr, on = t - sc.t < 0.11 ? 1 : 0; sc.level = on ? sc.level : damp(sc.level, 0, 18, dt); const gl = sc.level > 0.01 ? sc.level : 0;
    L.grindMetal.set(gl * (sc.hard ? 0.4 : 0.85), 0.72 + 0.5 * clamp01(sc.speed / 45)); L.grindHard.set(gl * (sc.hard ? 0.8 : 0.25), 0.75 + 0.5 * clamp01(sc.speed / 45));

    // Horn button.
    if (S.horn && !this.horn) this.hornOn(); else if (!S.horn && this.horn) this.hornOff(); else if (this.horn) this.hornHold(dt);

    // Camera inside the cabin: the world a little further away.
    this.outLp.to(inside ? 7200 : 19000, t, 0.15);
    // Crashes push the music down for a moment.
    this.duck = damp(this.duck, 0, 1.5, dt); this.duckP.to(1 - 0.72 * clamp01(this.duck * 1.3), t, this.duck > 0.5 ? 0.02 : 0.2);

    this.place3(S, dt);
  }

  /** Surroundings: beds, random life, rooms, traffic, trains. Runs its slow parts a few times a second. */
  place3(S, dt) {
    const t = this.now, L = this.L, A = S.amb, day = 1 - A.night, hush = 1 - 0.62 * smooth(50, 220, S.kmh);
    this.spatT -= dt; const slow = this.spatT <= 0; if (slow) this.spatT = 0.1;
    if (slow) {
      const busy = A.late;
      L.breeze.set((0.035 + 0.10 * A.trees + 0.05 * A.field) * hush, 0.9);
      L.insects.set((0.016 * A.field + 0.02 * A.trees) * day * A.warm * hush);
      L.crickets.set(A.night * (0.15 * A.field + 0.16 * A.trees + 0.08 * A.village) * hush);
      const crowd = (A.bazar * 0.85 + A.city * 0.22 + A.village * 0.05) * busy;
      L.wallaL.set(crowd * 0.42 * hush, 0.97); L.wallaR.set(crowd * 0.42 * hush, 1.02);
      L.cityWash.set((A.city * 0.5 + A.bazar * 0.18 + A.highway * 0.14) * (0.45 + 0.55 * busy) * hush);
      L.river.set(A.river * 0.42 * hush); L.sizzle.set(A.bazar * 0.05 * busy * hush);
      const st = clamp01(A.street), tr = A.trees * (1 - st), R = this.rooms;
      R[1].to(0.95 * st, t, 0.3); if (R[2]) R[2].to(0.6 * tr, t, 0.3); R[0].to(0.75 * (1 - st) * (R[2] ? 1 - 0.7 * tr : 1), t, 0.3);
      this.motorSend.gain.setTargetAtTime(0.03 + 0.22 * st + 0.06 * tr, t, 0.3);
      // Moving or passed one-shots keep their place in the world.
      for (const s of this.shots) { if (!s.world) continue; const p = this.place(s.x += s.vx * 0.1, s.y, s.z += s.vz * 0.1, s.ref, s.vx, s.vz), g = s.base * p.gain; if (Math.abs(g - s.gv) > 0.004) { s.gv = g; s.g.gain.setTargetAtTime(g, t, 0.05); } if (s.p && Math.abs(p.pan - s.pv) > 0.02) { s.pv = p.pan; s.p.pan.setTargetAtTime(p.pan, t, 0.05); } s.s.playbackRate.setTargetAtTime(clamp(s.rate * p.dop, 0.2, 4), t, 0.05); }
    }
    // Birds, animals, market calls: scattered in a ring around the listener, fixed to the ground.
    for (const e of this.life) {
      const l = e.l, w = l[1]; let k = 0; for (const z in w) k = Math.max(k, w[z] * (A[z] || 0));
      const dn = l[6]; k *= dn > 0 ? 1 - dn * A.night : dn < 0 ? (dn === -1 ? A.night : 1 + 0.6 * A.night) : 1; if (CHORUS[l[0]]) k *= A.chorus;
      if (k < 0.04) continue;
      e.t -= dt * k * (this.mobile ? 0.8 : 1);
      if (e.t > 0) continue;
      e.t = l[2] * (0.35 + Math.random() * 1.3);
      const a = Math.random() * Math.PI * 2, d = l[4] + (l[5] - l[4]) * Math.random(), pt = this._pt || (this._pt = { x: 0, y: 0, z: 0 });
      // Drivers hear what is ahead: bias the ring forwards when moving fast.
      const lead = Math.min(60, S.kmh * 0.22); pt.x = S.lx + Math.sin(a) * d + S.fx * lead; pt.z = S.lz + Math.cos(a) * d + S.fz * lead; pt.y = S.ly + 1.5;
      this.shot(l[0], { pos: pt, gain: l[3] * (0.7 + Math.random() * 0.5) * hush * 1.6, rate: 0.94 + Math.random() * 0.12, ref: l[4] * 0.8 + 3, prio: -0.4 });
    }
    // Far engines that belong to the land: an irrigation pump, a trawler on the river.
    this.move(this.pump, S.pump, 0.9 * day, 0.93, 22); this.move(this.boat, S.boat, 1.0, 0.72, 26);
    // Train: rumble from the nearest part of the train, and the crossing bell.
    this.move(this.train, S.train, 1.5, S.train.on ? clamp(0.55 + S.train.speed / 34, 0.5, 1.6) : 1, 16, 1); this.move(this.bell, S.bell, 0.75, 1, 14);
    for (const c of this.cars) {
      const w = c.who; if (!w || !w.on) { c.set(0); continue; }
      c.use(w.eng[0]); const e = w.eng, p = this.place(w.x, w.y, w.z, e[4], w.vx, w.vz), spd = Math.sqrt(w.vx * w.vx + w.vz * w.vz);
      c.set(e[3] * p.gain * (e[5] + (0.85 - e[5]) * clamp01(spd / (e[5] ? 14 : 4))) * w.fade, clamp((e[1] + e[2] * spd) * p.dop, 0.05, 2.4), clamp(9000 / (1 + p.d / 45), 700, 9000)); c.pan?.to(p.pan, t, 0.06);
    }
    // Music blocks are laid end to end.
    if (this.onMusic) this.onMusic(t);
  }
  move(loop, o, gain, rate, ref) { if (!o || !o.on) { loop.set(0); return; } const p = this.place(o.x, o.y, o.z, ref, o.vx || 0, o.vz || 0); loop.set(gain * p.gain, rate * p.dop, clamp(12000 / (1 + p.d / 55), 500, 9000)); loop.pan?.to(p.pan, this.now, 0.08); }

  // ---------------------------------------------------------------- music
  /** Queues a rendered block; blocks overlap by their own ring-out. Returns the time the next one is due. */
  playBlock(buffer, seconds) {
    const t = this.ac.currentTime, at = Math.max(this.musicNext, t + 0.06), s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = buffer; s.connect(g); g.connect(this.musicDuck); s.start(at);
    const tr = { s, g }; this.tracks.push(tr); s.onended = () => { const i = this.tracks.indexOf(tr); if (i >= 0) this.tracks.splice(i, 1); g.disconnect(); };
    this.musicNext = at + seconds; return this.musicNext;
  }
  stopMusic(fade = 0.35) { const t = this.ac.currentTime; for (const tr of this.tracks) { tr.g.gain.setTargetAtTime(0, t, fade / 3); try { tr.s.stop(t + fade * 2); } catch { /* not started */ } } this.musicNext = 0; }

  setVolume(master, sfx, music) { const t = this.ac.currentTime, sq = (x) => x * x; this.masterP.to(sq(master), t, 0.03); this.sfxVol.to(sq(sfx), t, 0.03); this.uiVol.to(sq(sfx), t, 0.03); this.musicVol.to(sq(music), t, 0.03); }
  /** Near silence while the game is paused; menu clicks still sound. */
  setPaused(p) { this.gateP.to(p ? 0.045 : 1, this.ac.currentTime, p ? 0.07 : 0.16); }
}
