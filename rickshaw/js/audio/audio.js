// Sound for the whole game: listens to events, describes the moment to the
// sound engine every frame, and runs the radio. Nothing is loaded: all sounds
// are rendered by code in a worker while the world is being built.

import { clamp, clamp01, damp, smooth, makeRng } from '../core/util.js';
import { SoundEngine, engineFor } from './audio-engine.js';
import { jobs, render, SHOUTERS } from './audio-bank.js';
import { STATIONS, composeBlock } from './audio-music.js';

/** Friendly names other modules may use for play(). */
const ALIAS = {
  beep: 'count', countdown: 'count', start: 'go', click: 'tick', ui: 'tick', hover: 'tick', confirm: 'select', open: 'select', close: 'switch', back: 'switch', toggle: 'switch', coin: 'money', coins: 'money', cash: 'money', buy: 'money',
  error: 'fail', lose: 'fail', win: 'dropoff', success: 'dropoff', finish: 'dropoff', checkpoint: 'pickup', crash: 'hitMetal', impact: 'hitMetal', smash: 'hitGlass', thud: 'hitDirt', boost: 'boostOn', nearmiss: 'whoosh', bell: 'honkBell', whistle: 'trainHorn', shout: 'dodge', ey: 'dodge',
};
/** One-shots that belong to the menus and score display: played dry and still heard while paused. */
const DRY = { count: 1, go: 1, tick: 1, select: 1, switch: 1, money: 1, pickup: 1, dropoff: 1, fail: 1, combo: 1, tuneIn: 1 };
const ANIMALS = { chicken: ['chicken', 0.75], hen: ['chicken', 0.75], rooster: ['chicken', 0.8], goat: ['goat', 0.7], kid: ['goat', 0.6], cow: ['cow', 0.9], calf: ['cow', 0.8], buffalo: ['cow', 0.95], dog: ['dog', 0.8], crow: ['crow', 0.7], duck: ['duck', 0.6], goose: ['duck', 0.7], pigeon: ['flutter', 0.6], bird: ['flutter', 0.5], birds: ['flutter', 0.6], sparrow: ['flutter', 0.4], egret: ['flutter', 0.55], kite: ['flutter', 0.5] };
const HONKS = [[/train/, 'trainHorn', 1.2, 60], [/mini|micro|car(?!t)|pickup|ambul|leguna/, 'honkCar', 0.8, 16], [/bus|coach/, 'honkBus', 1.0, 24], [/truck|lorry|dump|tractor|nosimon/, 'honkTruck', 0.95, 24], [/moto|scoot/, 'honkMoto', 0.7, 14], [/cng|baby/, 'honkCng', 0.7, 14], [/easy|electric|battery|^auto/, 'honkEasy', 0.6, 13], [/van|cart/, 'honkVan', 0.55, 11], [/cycle|rickshaw|bell|^bike/, 'honkBell', 0.6, 10]];

export function create(ctx) {
  const { events, store, layout: Lay, player: P, camera, input, atm } = ctx;
  const mobile = !!(ctx.mobile || ctx.q.mobile), bank = {};
  let ac = null, eng = null, worker = null, local = false, started = false, hidden = false, touched = false;

  // ------------------------------------------------------------ volumes and choices that survive a reload
  const vol = { master: 0.85, sfx: 0.9, music: 0.6, ...store.get('volume', null) };
  for (const k in vol) if (!(vol[k] >= 0 && vol[k] <= 1)) vol[k] = 0.8;
  let horn = Math.max(0, SoundEngine.HORNS.findIndex((h) => h.id === store.get('horn', 'beeper')));

  // ------------------------------------------------------------ rendering, off the page when possible
  const keep = ({ name, v, sr, ch }) => {
    const b = new AudioBuffer({ length: ch[0].length, numberOfChannels: ch.length, sampleRate: sr });
    for (let c = 0; c < ch.length; c++) b.copyToChannel(ch[c], c);
    (bank[name] ||= [])[v] = b;
  };
  function renderHere() { // no worker allowed: a sound at a time between frames
    if (local) return;
    local = true; worker = null;
    const list = jobs(mobile).filter(([n, v]) => !bank[n]?.[v]); let i = 0;
    const step = () => { if (i >= list.length) return; const [n, v] = list[i++]; keep({ name: n, v, ...render(n, v) }); setTimeout(step, 24); };
    step();
  }
  function begin() {
    if (started) return;
    started = true;
    try {
      worker = new Worker(new URL('./audio-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => { if (data.name) keep(data); else if (data.music) gotMusic(data); };
      worker.onerror = (e) => { e.preventDefault?.(); worker?.terminate(); renderHere(); radio.wait = 0; };
      worker.postMessage({ cmd: 'bank', mobile });
    } catch { renderHere(); }
  }

  // ------------------------------------------------------------ context life cycle
  /** Safe to call at any time, any number of times. The context is only made once the browser allows sound. */
  function resume() {
    const ua = navigator.userActivation;
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || !(ua ? ua.hasBeenActive : touched)) return;
      begin();
      try { ac = new AC({ latencyHint: mobile ? 'balanced' : 'interactive' }); } catch { return; }
      eng = new SoundEngine(ac, { mobile, bank }); eng.hornKind = horn; eng.setVolume(vol.master, vol.sfx, vol.music); eng.onMusic = feed;
      eng.masterP.p.setValueAtTime(0, ac.currentTime); eng.masterP.v = 0; eng.masterP.to(vol.master ** 2, ac.currentTime, 0.4); // fade in, never a bang
    }
    if (!hidden && ac.state !== 'running' && ac.state !== 'closed') ac.resume?.().catch(() => { /* asked again on the next touch */ });
  }
  const touch = (e) => { if (e.type === 'pointerdown' && e.pointerType === 'touch') return; touched = true; resume(); }; // a finger only counts when it lifts
  for (const t of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(t, touch, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden;
    if (!ac) return;
    if (hidden) { eng.setPaused(true); setTimeout(() => { if (hidden && ac.state === 'running') ac.suspend().catch(() => {}); }, 220); } else resume();
  });
  if (!ctx.headless) begin(); // tests without sound should not pay for it

  // ------------------------------------------------------------ radio
  const radio = { i: clamp(Math.round(store.get('radio', 1)) || 0, 0, STATIONS.length - 1), before: -1, block: 0, seed: 1 + Math.floor(Math.random() * 9999), wait: 0, ticket: 1 };
  function tune(i, quiet) {
    radio.i = (i + STATIONS.length) % STATIONS.length; radio.block = 0; radio.seed = 1 + Math.floor(Math.random() * 9999); radio.ticket++; radio.wait = 0;
    if (eng) { eng.stopMusic(quiet ? 0.6 : 0.2); if (!quiet) eng.shot('tuneIn', { gain: 0.3 * vol.music, bus: 'ui' }); }
  }
  /** Called by the engine each frame: keeps one block rendered ahead. */
  function feed(t) {
    const st = STATIONS[radio.i];
    if (st.id === 'off' || hidden || vol.music === 0 || (radio.wait && t < radio.wait) || eng.musicNext - t > 6) return;
    radio.wait = t + 25; // asked for; try again if nothing comes back
    const job = { cmd: 'music', station: st.id, block: radio.block++, seed: radio.seed, sr: mobile ? 32000 : 44100, ticket: radio.ticket };
    if (worker) worker.postMessage(job); else composeHere(job);
  }
  function composeHere(job) {
    const it = composeBlock(job.station, job.block, job.seed, 32000);
    const step = () => { const t0 = performance.now(); let r; do { r = it.next(); } while (!r.done && performance.now() - t0 < 5); if (r.done) gotMusic({ music: job.ticket, sr: 32000, ...r.value }); else setTimeout(step, 12); };
    step();
  }
  function gotMusic(d) {
    if (d.music !== radio.ticket || !eng) return; // tuned away meanwhile
    const b = new AudioBuffer({ length: d.ch[0].length, numberOfChannels: 2, sampleRate: d.sr }); b.copyToChannel(d.ch[0], 0); b.copyToChannel(d.ch[1], 1);
    radio.wait = 0; eng.playBlock(b, d.seconds);
  }

  // ------------------------------------------------------------ places
  // Where the railway meets a road, for the bell and the driver's whistle.
  const crossings = [];
  for (const r of Lay.roads) for (let i = 1; i < r.samples.length; i++) { const a = r.samples[i - 1], b = r.samples[i]; if ((a.x - Lay.RAIL_X) * (b.x - Lay.RAIL_X) <= 0 && a.x !== b.x) { crossings.push({ x: Lay.RAIL_X, y: a.y + 3, z: a.z + ((b.z - a.z) * (Lay.RAIL_X - a.x)) / (b.x - a.x) }); break; } }
  // Irrigation pumps stand beside ponds and out in the fields.
  const pumps = Lay.ponds.map((p) => ({ x: p.x + p.rx + 6, y: p.y || 0, z: p.z }));
  { const g = makeRng(4242); for (let i = 0; i < 400 && pumps.length < 30; i++) { const x = g.range(-1900, 1900), z = g.range(-1900, 1900); if (Lay.padAt(x, z).k < 0.05 && !(Lay.occAt(x, z) & 31) && pumps.every((p) => Math.hypot(p.x - x, p.z - z) > 420)) pumps.push({ x, y: Lay.lowland(x, z), z }); } }

  const S = {
    kmh: 0, wheelKmh: 0, throttle: 0, brake: 0, boosting: false, grounded: true, slip: 0, surface: 'asphalt', deck: 0, rough: 0, comp: [0, 0, 0], dMotor: 0, dTotal: 0, dFront: 0, dWheel: 0, inside: false, wrecked: false, horn: false,
    px: 0, pz: 0, lx: 0, ly: 0, lz: 0, rx: 1, rz: 0, fx: 0, fz: 1, lvx: 0, lvz: 0,
    amb: { field: 1, trees: 0, village: 0, bazar: 0, city: 0, kiln: 0, river: 0, highway: 0, street: 0, night: 0, late: 1, warm: 1, chorus: 1 },
    pump: { on: false, x: 0, y: 0, z: 0 }, boat: { on: false, x: 0, y: 0, z: 0, vx: 0, vz: 0 }, train: { on: false, x: 0, y: 0, z: 0, vx: 0, vz: 0, speed: 0 }, bell: { on: false, x: 0, y: 0, z: 0 },
  };
  const REACH = { city: 260, bazar: 170, village: 110, kiln: 120 }, want = { village: 0, bazar: 0, city: 0, kiln: 0 };
  let slow = 0, tooted = null, tootT = 0;

  /** Two or three times a second: what sort of place is this? */
  function survey(dt) {
    const x = S.lx, z = S.lz, A = S.amb, k = 1 - Math.exp(-dt * 1.6), night = atm.night, h = atm.hour;
    want.village = want.bazar = want.city = want.kiln = 0;
    for (const p of Lay.pads) {
      const ax = Math.abs(x - p.x), az = Math.abs(z - p.z), d = p.box ? Math.max(ax - p.rx, az - p.rz, 0) : Math.max(0, (Math.hypot(ax / p.rx, az / p.rz) - 1) * Math.min(p.rx, p.rz)), w = 1 - smooth(0, REACH[p.zone] || 100, d);
      if (w > want[p.zone]) want[p.zone] = w;
    }
    const road = P.road?.road?.type || '', go = (key, v) => { A[key] += (v - A[key]) * k; }, rd = Lay.riverDist(x, z);
    for (const key in want) go(key, want[key]);
    go('field', 1 - Math.max(want.village * 0.6, want.bazar, want.city)); go('trees', Lay.treeDensity(x, z) * (1 - 0.8 * want.city)); go('river', 1 - smooth(32, 130, rd));
    go('highway', road === 'highway' ? 1 : 0); go('street', road.startsWith('city') ? 1 : road === 'bazar' ? 0.6 : 0.35 * want.city);
    A.night = night; A.late = h < 5 ? 0.12 : h < 7 ? 0.12 + 0.44 * (h - 5) : h < 20 ? 1 : h < 23 ? 1 - 0.27 * (h - 20) : 0.19;
    A.warm = 0.35 + 0.65 * smooth(8.5, 12, h) * (1 - smooth(16.5, 18.5, h)); A.chorus = h < 5 ? 0.3 : h < 9.6 ? 1.45 : h < 15.5 ? 0.85 : h < 18.3 ? 1.15 : 0.3;
    // Nearest working pump.
    let best = 380 * 380, hit = null; if (h > 6.8 && h < 17.4) for (const p of pumps) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; hit = p; } }
    S.pump.on = !!hit; if (hit) { S.pump.x = hit.x; S.pump.y = hit.y; S.pump.z = hit.z; }
    // Two trawlers work up and down the river.
    const B = S.boat; B.on = rd < 420 && h > 5.5 && h < 19.5; if (B.on) { const R = Lay.river.samples, len = R.length - 1; let near = 1e9; for (let b = 0; b < 2; b++) { const u = ((ctx.time.t * 2.6) / 4300 + b * 0.5 + 0.41) % 2, f = (u < 1 ? u : 2 - u) * len, i = Math.min(len - 1, f | 0), q = R[i], n = R[i + 1], d = Math.abs(q.z - z) + Math.abs(q.x - x); if (d < near) { near = d; const L2 = Math.hypot(n.x - q.x, n.z - q.z) || 1, s = u < 1 ? 2.6 : -2.6; B.x = q.x + (n.x - q.x) * (f - i); B.z = q.z + (n.z - q.z) * (f - i); B.y = -1; B.vx = (s * (n.x - q.x)) / L2; B.vz = (s * (n.z - q.z)) / L2; } } }
    pickCars();
  }

  // Engines of the nearest traffic. Slots stick to their vehicle until it is clearly out of the running.
  const slots = []; for (let i = 0; i < (mobile ? 4 : 6); i++) slots.push({ on: false, ref: null, x: 0, y: 0, z: 0, vx: 0, vz: 0, eng: engineFor('car'), fade: 0, d: 0, mark: false });
  function pickCars() {
    const V = ctx.traffic?.vehicles; if (!V) return;
    for (const s of slots) s.mark = false;
    for (let n = 0; n < slots.length; n++) {
      let best = null, bd = 135 * 135;
      for (const v of V) { if (!v || !v.pos || v.kind === 'train') continue; const d = ((v.pos.x - S.lx) ** 2 + (v.pos.z - S.lz) ** 2) * (slots.some((s) => s.ref === v && !s.mark) ? 0.72 : 1); if (d < bd && !slots.some((s) => s.mark && s.ref === v)) { bd = d; best = v; } }
      if (!best) break;
      let s = slots.find((q) => q.ref === best) || null;
      if (!s) { for (const q of slots) if (!q.mark && (!s || !q.ref || q.d > s.d)) { s = q; if (!q.ref) break; } if (!s) break; s.ref = best; s.eng = engineFor(best.kind); s.fade = 0; }
      s.mark = true; s.d = bd;
    }
    for (const s of slots) if (!s.mark) { s.ref = null; s.on = false; }
  }
  function followCars(dt) {
    for (const s of slots) {
      const v = s.ref; if (!v) continue;
      const vel = v.vel || v.body?.vel, dead = v.body && v.body.kinematic === false; // knocked over: the engine dies
      s.fade = damp(s.fade, dead || v.body?.removed ? 0 : 1, 4, dt); s.on = s.fade > 0.02;
      s.x = v.pos.x; s.y = v.pos.y; s.z = v.pos.z; s.vx = vel ? vel.x : 0; s.vz = vel ? vel.z : 0;
    }
  }
  function followTrain(dt) {
    const t = ctx.traffic?.train, T = S.train, on = !!(t && t.active !== false && t.pos); T.on = on; S.bell.on = false; tootT -= dt;
    if (!on) { tooted = null; return; }
    const vz = t.vel ? (typeof t.vel === 'number' ? t.vel : t.vel.z) : 0, half = (t.len || t.length || 0) / 2;
    T.x = t.pos.x; T.y = t.pos.y || 0; T.z = clamp(S.lz, t.pos.z - half, t.pos.z + half); T.vx = 0; T.vz = Math.abs(S.lz - T.z) < 1 ? 0 : vz; T.speed = Math.abs(vz);
    const nose = t.pos.z + Math.sign(vz) * half; let near = 260 * 260;
    for (const c of crossings) {
      const ahead = (c.z - nose) * Math.sign(vz || 1), passing = ahead < 380 && ahead > -(half * 2 + 25);
      if (passing) { const d = (c.x - S.lx) ** 2 + (c.z - S.lz) ** 2; if (d < near) { near = d; S.bell.on = true; S.bell.x = c.x; S.bell.y = c.y; S.bell.z = c.z; } }
      if (ahead > 60 && ahead < 300 && tooted !== c && tootT <= 0) { tooted = c; tootT = 9; TOOT.x = t.pos.x; TOOT.y = 4; TOOT.z = nose; eng.shot('trainHorn', { pos: TOOT, vel: { x: 0, z: vz }, gain: 1.1, ref: 60, prio: 4, v: bank.trainHorn?.[1] ? 1 : 0 }); }
    }
  }
  const TOOT = { x: 0, y: 0, z: 0 };

  // ------------------------------------------------------------ events
  const on = (type, fn) => events.on(type, (d) => { if (eng && ac.state === 'running') fn(d || {}); });
  on('impact', (e) => {
    const own = e.player, v = e.speed || 0, mat = e.mat || (e.kind === 'ground' ? 'dirt' : 'concrete');
    if (own) { if (e.kind === 'ground' && v < 2.2) return; eng.impact(mat, e.kind === 'break' ? 0.25 + clamp01((e.impulse || 0) / 7000) * 0.4 + clamp01(v / 60) * 0.35 : Math.pow(v / 15, 0.75), e.point, true, e.kind === 'break'); } else {
      const o = e.body?.mat || mat; eng.impact(e.kind === 'ground' ? o : mat, clamp01(Math.sqrt((e.impulse || 0) / 4200)) * 0.8, e.point, false);
    }
  });
  on('break', (e) => { if (!e.player) eng.impact(e.mat || 'wood', 0.4, e.point, false); });
  on('scrape', (e) => eng.scrape(e.speed || 0, e.mat));
  on('soft', (e) => { const m = e.mat; if (m === 'cloth' || m === 'plastic') { if (e.speed > 3) eng.shot('hitCloth', { gain: 0.5, gap: 0.4 }); } else eng.rustle(e.speed || 0); });
  on('land', (e) => { const k = clamp01((e.air || 0) / 1.6) * 0.6 + clamp01(Math.abs(e.vy || 0) / 9) * 0.4; eng.shot('land', { gain: 0.35 + 0.65 * k, rate: 1.08 - 0.2 * k, prio: 3, gap: 0.2 }); if (k > 0.5) { eng.shot('sub', { gain: 0.7 * k, prio: 2, gap: 0.3 }); eng.duck = Math.max(eng.duck, 0.4 * k); } });
  on('splash', (e) => eng.shot('splash', { gain: 0.45 + 0.5 * clamp01((e.speed || 0) / 20), rate: 1.15 - 0.3 * clamp01((e.speed || 0) / 25), prio: 4, gap: 0.4 }));
  on('wrecked', () => { eng.shot('wreck', { gain: 1, prio: 9, gap: 1 }); eng.shot('sub', { gain: 1, prio: 8, gap: 0 }); eng.duck = 1.6; });
  on('teleport', () => { eng.settle = 0.5; });
  on('repair', () => eng.shot('repair', { gain: 0.6, prio: 3, gap: 2.4 }));
  on('honk', (e) => { const k = String(e.kind || 'car').toLowerCase(), h = HONKS.find((q) => q[0].test(k)) || HONKS[1]; eng.shot(h[1], { pos: e.pos, vel: e.vel, gain: h[2], ref: h[3], prio: 1, gap: 0.12, rate: 0.96 + Math.random() * 0.08 }); });
  on('nearmiss', (e) => { const near = 1 - clamp01((e.dist || 1) / 3), big = /bus|truck|train/.test(String(e.kind)); eng.shot('whoosh', { gain: (0.45 + 0.45 * near) * (big ? 1.15 : 0.9), rate: (big ? 0.82 : 1.05) * (0.85 + 0.4 * clamp01(P.kmh / 220)), pan: clamp(eng.side(e.pos) * 0.9, -0.9, 0.9), prio: 2, gap: 0.18 }); });
  let lastShout = -1;
  on('dodge', (e) => {
    const who = e.child ? 'child' : e.female ? 'woman' : 'man', set = bank.dodge; let v, n = 0; // one of the voices that fits, not the one just heard
    if (set) for (let i = 0; i < set.length; i++) if (set[i] && SHOUTERS[i] === who && i !== lastShout && Math.random() * ++n < 1) v = i;
    if (eng.shot('dodge', { pos: e.pos, gain: 0.85, ref: 8, prio: 1, gap: 0.17, rate: 0.94 + Math.random() * 0.14, v })) lastShout = v ?? -1;
  });
  on('animal', (e) => { const a = ANIMALS[String(e.kind).toLowerCase()]; if (!a) return; eng.shot(a[0], { pos: e.pos, gain: a[1], ref: 8, prio: 0.8, gap: 0.22, rate: 0.93 + Math.random() * 0.14 }); if (e.kind === 'crow') eng.shot('flutter', { pos: e.pos, gain: 0.45, ref: 7, gap: 0.2 }); });
  const dry = (name, gain, extra) => eng.shot(name, { gain, bus: 'ui', prio: 6, ...extra });
  on('money', (e) => { if (e.amount > 0) dry('money', 0.5, { gap: 0.15 }); else if (e.amount < 0) dry('switch', 0.5); });
  on('fare:start', () => dry('select', 0.55)); on('fare:pickup', () => dry('pickup', 0.6)); on('fare:dropoff', () => dry('dropoff', 0.65)); on('fare:fail', () => dry('fail', 0.55));
  let lastMult = 1; on('combo', (e) => { const m = Math.floor(e.mult || 1); if (m > lastMult) dry('combo', 0.4, { v: Math.min(m - 2, (bank.combo?.length || 1) - 1), gap: 0.1 }); lastMult = m; });
  on('action', (a) => { if (a === 'lights') dry('switch', 0.55); else if (a === 'pause' || a === 'map' || a === 'garage' || a === 'camera') dry('tick', 0.5); });
  events.on('action:radio', () => api.radio(1));
  // Racing brings its own music; the driver's station comes back afterwards.
  events.on('game:state', (d) => {
    const text = `${d?.state ?? ''} ${d?.mode ?? ''} ${ctx.game?.mission?.type ?? ctx.game?.mission?.kind ?? ''}`.toLowerCase(), racing = /rac(e|ing)|sprint|time.?trial|rush/.test(text) && !/menu|idle|result|finish|over|done|lobby|garage/.test(text), i = STATIONS.findIndex((s) => s.id === 'race');
    if (/pause/.test(text)) return;
    if (racing && radio.before < 0) { radio.before = radio.i; if (radio.i !== i && vol.music > 0) tune(i, true); } else if (!racing && radio.before >= 0) { const b = radio.before; radio.before = -1; if (radio.i === i && b !== i) tune(b, true); }
  });

  // ------------------------------------------------------------ every frame
  const api = {
    /** Plays a named sound. opts: pos (Vector3-like), gain, rate, vel, ref. Unknown names are ignored. */
    play(name, opts) { if (!eng || ac.state !== 'running') return; const n = bank[name] ? name : ALIAS[name] || name; eng.shot(n, { gain: 0.6, gap: 0.03, ...(DRY[n] && !opts?.pos ? { bus: 'ui', prio: 6 } : { prio: 1 }), ...opts }); },
    /** Sets any of { master, sfx, music }, each 0..1, and remembers them. */
    volume(v = {}) { for (const k of ['master', 'sfx', 'music']) if (Number.isFinite(v[k])) vol[k] = clamp01(v[k]); store.set('volume', vol); eng?.setVolume(vol.master, vol.sfx, vol.music); return { ...vol }; },
    getVolume: () => ({ ...vol }),
    resume,
    /** Moves the dial by step (1 = next, -1 = previous, 0 = just ask). Returns the station name. */
    radio(step = 1) {
      if (step) { tune(radio.i + step); if (radio.before < 0) store.set('radio', radio.i); events.emit('toast', { text: radio.i ? `Radio: ${STATIONS[radio.i].name}` : STATIONS[0].name, kind: 'radio' }); }
      return STATIONS[radio.i].name;
    },
    get station() { return STATIONS[radio.i]; }, stations: STATIONS,
    horns: SoundEngine.HORNS.map(({ id, name, bn }) => ({ id, name, bn })),
    get horn() { return SoundEngine.HORNS[horn].id; },
    setHorn(id) { const i = SoundEngine.HORNS.findIndex((h) => h.id === id); if (i < 0) return; horn = i; store.set('horn', id); if (eng) { if (eng.horn) eng.hornOff(); eng.hornKind = i; } },
    /** For tests and the performance overlay. */
    get debug() { return { state: ac ? ac.state : 'none', voices: eng ? eng.shots.length : 0, sounds: Object.keys(bank).length, time: ac ? ac.currentTime : 0, worker: !!worker, S, eng, radio }; },

    update(dt, realDt) {
      if (!eng || ac.state !== 'running') return;
      const paused = ctx.time.paused || hidden; eng.setPaused(paused);
      const step = Math.min(realDt || dt || 0.016, 0.1), d = P.damage, w = P.wheels, e = camera.matrixWorld.elements;
      if (!Number.isFinite(P.kmh + w[1].omega + w[2].omega + w[0].comp + w[1].comp + w[2].comp + e[0] + e[12] + e[13] + e[14])) return; // one bad physics frame must not stick in the smoothing
      S.lx = e[12]; S.ly = e[13]; S.lz = e[14];
      let l = Math.hypot(e[0], e[2]) || 1; S.rx = e[0] / l; S.rz = e[2] / l; l = Math.hypot(e[8], e[10]) || 1; S.fx = -e[8] / l; S.fz = -e[10] / l;
      const drive = ctx.rig.state === 'drive'; S.lvx = drive && !paused ? P.vel.x : 0; S.lvz = drive && !paused ? P.vel.z : 0;
      S.px = P.pos.x; S.pz = P.pos.z;
      S.kmh = paused ? 0 : P.kmh; S.wheelKmh = paused ? 0 : Math.min(370, Math.abs(w[1].omega + w[2].omega) * 0.5 * P.spec.wheelR * 3.6);
      S.throttle = paused || P.locked ? 0 : P.throttle; S.brake = P.brake; S.boosting = P.boosting && !paused; S.grounded = P.grounded; S.wrecked = P.wrecked;
      S.slip = Math.max(w[0].slip, w[1].slip, w[2].slip); const surf = P.surface; S.surface = P.inWater ? 'water' : surf.type; S.rough = surf.rough;
      S.deck = P.road && Lay.bridgeAt(P.road.road, P.road.s) ? 1 : 0;
      S.comp[0] = w[0].comp; S.comp[1] = w[1].comp; S.comp[2] = w[2].comp;
      S.dTotal = d.total; S.dMotor = d.motor; S.dFront = Math.max(d.front, d.left * 0.8, d.right * 0.8); S.dWheel = Math.max(d.wheels[0], d.wheels[1], d.wheels[2]);
      S.inside = ctx.rig.inside; S.horn = input.horn && !paused && !P.locked;
      if ((slow -= step) <= 0) { slow = 0.3; survey(0.3); }
      followCars(step); followTrain(step);
      for (let i = 0; i < slots.length; i++) eng.cars[i].who = slots[i];
      eng.update(S, step);
    },
  };
  return api;
}
