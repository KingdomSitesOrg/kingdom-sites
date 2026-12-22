// The rules: what state the game is in, money and progress, fares, races,
// wrecks, the garage and photo mode. The interface (ui.js) shows all of it and
// calls the functions here; nothing here needs the interface to run.

import { clamp, lerp } from '../core/util.js';
import { UPGRADES, LEVELS, upgradePrice, PAINTS, TRIMS, ARTS, PAINT_PRICE, ART_PRICE, HORN_PRICE, FEATS, RACES, SETTLEMENTS, RAMP_NAMES, TIMES } from './data.js';
import { createSave } from './save.js';
import { createGps } from './gps.js';
import { createFares } from './fares.js';
import { createRaces } from './race.js';
import { createThrill } from './thrill.js';
import { createAutopilot } from './autopilot.js';
import { createPhoto } from './photo.js';

const PLAY = { free: 1, fare: 1, race: 1 };

export function create(ctx) {
  const { player: P, events, input, rig, post, layout: L, atm, store, params } = ctx, save = createSave(ctx);
  const settings = { time: 'morning', camera: 'chase', steer: 1, autoThrottle: false, fps: false, ...store.get('settings', null) };
  const breathe = () => new Promise((r) => setTimeout(r, 0));
  let state = 'menu', before = 'menu', target = null, beacon = null, hold = true, busy = false, fade = 1, fadeTo = 1, raw = 0, hornT = 0, wreckT = 0, wreck = null, armed = true, nearGarage = null, recoverT = 0, slow = 0, inside = null, lastSeen = {}, odo = 0, poiI = 0, lastX = 0, lastZ = 0;

  // ------------------------------------------------------------------ the object everyone sees
  const game = {
    get state() { return state; }, get money() { return save.data.money; }, score: 0, mission: null, save, settings, races: RACES, upgrades: UPGRADES, feats: FEATS,
    /** null, or { x, z, label, bn } plus road, s when it is a stop. */
    get target() { return target; }, get route() { return gps.points; },
    get busy() { return busy; }, get hold() { return hold; }, set hold(v) { hold = v; }, get wreck() { return wreck; }, get nearGarage() { return nearGarage; },
    get playing() { return !!PLAY[state]; },

    setState(s) { if (s === state) return; const prev = state; state = s; tune(); events.emit('game:state', { state: s, prev, mode: game.mission?.type || null }); },
    setTarget(t, color = '#d5382b', radius = 3) {
      target = t; beacon?.remove(); beacon = null; gps.set(t && !t.race ? t : null);
      if (t) beacon = ctx.fx?.beacon?.({ x: t.x, z: t.z, color, radius, height: t.race ? 7 : 12 }) || null;
      events.emit('target', { target: t });
    },
    /** A place picked on the map by the player. null clears it. */
    setWaypoint(p) { if (state !== 'free' && state !== 'menu') return false; game.setTarget(p ? { x: p.x, z: p.z, road: p.road ? (typeof p.road === 'string' ? L.road[p.road] : p.road) : undefined, s: p.s, label: p.en || 'Marked place', bn: p.bn || 'চিহ্নিত জায়গা', id: p.id, waypoint: true } : null, '#1c7fa6', 3); return true; },

    // ---------------------------------------------------------------- coming and going
    /** From the title or anywhere else into free driving. start('free') is the only mode besides startRace(). */
    async start(mode = 'free') {
      if (RACES.some((r) => r.id === mode)) return game.startRace(mode);
      ctx.audio?.resume?.(); if (state === 'photo') photo.leave(); if (P.wrecked || P.up.y < 0.4) { P.repair(1); P.recover(); }
      hold = false; ctx.time.paused = false; rig.state = 'drive'; rig.snap(); game.setState('free'); armed = !atGarage(30);
    },
    /** Back to the title. */
    quit() { leave(); if (P.wrecked || P.up.y < 0.4 || P.inWater) { P.repair(1); P.recover(); } ctx.time.paused = false; ctx.time.scale = 1; hold = true; rig.state = 'orbit'; post.cut(); game.setState('menu'); save.write(); },
    pause(on = !ctx.time.paused) { if (!game.playing && on) return; ctx.time.paused = on; events.emit('pause', { on }); if (on) save.write(); },
    async startRace(id) {
      if (busy || !RACES.some((r) => r.id === id) || !races.open(id)) return false;
      ctx.audio?.resume?.(); leave(); ctx.time.paused = false; await dip(async () => { P.repair(1); P.boost = 0.6; game.mission = { type: 'race', id }; rig.state = 'drive'; hold = true; const R = await races.begin(id, breathe); game.mission.course = R.course; await nearby(); rig.snap(); game.setState('race'); });
      events.emit('race:ready', { id }); return true;
    },
    restartRace() { return game.startRace(races.current?.id || game.mission?.id); },
    /** Out of a race (finished or not) and back to driving about. */
    leaveRace() { races.stop(); game.mission = null; hold = false; rig.state = 'drive'; ctx.time.paused = false; game.setState('free'); },
    recover() { if (recoverT > 0 || busy) return; recoverT = 0.8; if (state === 'race' && races.current && !races.current.over) races.respawn(); else P.recover(); events.emit('thrill:reset', {}); },

    // ---------------------------------------------------------------- money
    pay(amount, reason) { amount = Math.round(amount); if (!amount) return; const S = save.data; S.money = Math.max(0, S.money + amount); save.touch(); events.emit('money', { amount, total: S.money, reason }); },
    afford: (n) => save.data.money >= n,

    // ---------------------------------------------------------------- garage
    openGarage(poi = atGarage(40)) { if (state === 'garage' || busy) return; if (state !== 'free' && state !== 'menu') return; before = state; game.garage = poi; hold = true; ctx.time.paused = false; armed = false; rig.state = 'orbit'; post.cut(); game.setState('garage'); },
    closeGarage() { if (state !== 'garage') return; paint(save.data.paint); hold = before === 'menu'; if (before !== 'menu') { rig.state = 'drive'; rig.snap(); } game.setState(before === 'menu' ? 'menu' : 'free'); },
    garage: null,
    /** Full repair. Half price at a real garage. */
    repairCost(at = game.garage) { const d = P.damage.total; return d < 0.02 ? 0 : Math.max(10, Math.round((420 * d * (at ? 0.5 : 1)) / 10) * 10); },
    repair() { const c = game.repairCost(); if (!c || !game.afford(c)) return false; game.pay(-c, 'repair'); P.repair(1); return true; },
    upgradePrice(id) { const u = UPGRADES.find((q) => q.id === id), n = save.data.up[id] + 1; return n > LEVELS ? 0 : upgradePrice(u, n); },
    buyUpgrade(id) { const c = game.upgradePrice(id); if (!c || !game.afford(c)) return false; const n = ++save.data.up[id]; game.pay(-c, 'upgrade'); tune(); game.countFeat('maxed', n); events.emit('upgrade', { id, level: n }); return true; },
    /** Shows a paint job without buying it. */
    tryPaint: (p) => paint({ ...save.data.paint, ...p }),
    /** What a look would cost given what is already owned. */
    paintCost(p) { const S = save.data, a = PAINTS.find((q) => q.hex === p.body), b = ARTS.find((q) => q.id === p.art); return (a && !S.owned.paint.includes(a.id) ? PAINT_PRICE : 0) + (b && !S.owned.art.includes(b.id) ? ART_PRICE : 0); },
    buyPaint(p) { const look = { ...save.data.paint, ...p }, c = game.paintCost(look), S = save.data; if (!game.afford(c)) return false; const a = PAINTS.find((q) => q.hex === look.body), b = ARTS.find((q) => q.id === look.art); if (a && !S.owned.paint.includes(a.id)) S.owned.paint.push(a.id); if (b && !S.owned.art.includes(b.id)) S.owned.art.push(b.id); if (c) game.pay(-c, 'paint'); S.paint = look; save.touch(); paint(look); return true; },
    hornCost: (id) => (save.data.owned.horn.includes(id) ? 0 : HORN_PRICE),
    buyHorn(id) { const c = game.hornCost(id); if (!game.afford(c)) return false; if (c) { save.data.owned.horn.push(id); game.pay(-c, 'horn'); } save.touch(); ctx.audio?.setHorn?.(id); game.honk(); return true; },
    honk(t = 0.55) { hornT = t; },
    /** Paint choices for the interface. */
    paints: PAINTS, trims: TRIMS, arts: ARTS,

    // ---------------------------------------------------------------- after a wreck
    async tow() { if (!wreck?.ready) return; const w = wreck; wreck = null; await dip(async () => { const g = w.garage, a = L.along(g.road, g.s, -1.6); game.pay(-Math.min(w.bill, save.data.money), 'tow'); P.repair(1); P.teleport(a.x, a.z, a.rot); await nearby(); }); events.emit('wreck:done', {}); armed = false; hold = false; game.setState('free'); },
    async patch() { if (!wreck?.ready) return; wreck = null; await dip(async () => { P.repair(0.62); P.wrecked = false; if (races.current) races.respawn(); else P.recover(); }); events.emit('wreck:done', {}); hold = false; game.setState(races.current ? 'race' : 'free'); },

    // ---------------------------------------------------------------- feats and places
    goal: (f) => (f.id === 'places' ? fares.places.length : f.goal || 1),
    feat(id) { if (!id) return; const f = FEATS.find((q) => q.id === id), S = save.data; if (!f || S.feats[id] === true) return; S.feats[id] = true; save.touch(); game.pay(f.pay, 'feat'); events.emit('feat', { feat: f, done: Object.values(S.feats).filter((v) => v === true).length, of: FEATS.length }); },
    /** live = a best-so-far rather than a running total. */
    countFeat(id, n) { const S = save.data; if (S.feats[id] === true) return; const f = FEATS.find((q) => q.id === id); if (n >= game.goal(f)) return game.feat(id); if (n > (S.feats[id] || 0)) { S.feats[id] = n; save.touch(); } },
    foundRamp(i) { const S = save.data; if (S.ramps.includes(i)) return; S.ramps.push(i); save.touch(); game.pay(40, 'ramp'); events.emit('place:found', { ramp: i, en: RAMP_NAMES[i]?.[0] || 'Ramp', bn: RAMP_NAMES[i]?.[1] || 'তক্তা', n: S.ramps.length, of: L.ramps.length, kind: 'ramp' }); game.countFeat('ramps', S.ramps.length); },
    ramps: RAMP_NAMES,
    get places() { return fares.places; }, get waiting() { return fares.waiting; },
    /** Other racers, shaped like ctx.traffic.vehicles: { body, kind, pos, vel, len }. */
    get rivals() { return races.rivals.list; },

    // ---------------------------------------------------------------- photo mode, settings
    enterPhoto() { if (!game.playing && state !== 'menu') return; before = state; photo.enter(); if (before !== 'menu') ctx.time.paused = true; game.setState('photo'); },
    exitPhoto() { if (state !== 'photo') return; photo.leave(); ctx.time.paused = false; if (before === 'menu') rig.state = 'orbit'; game.setState(before); },
    set(key, value) { settings[key] = value; store.set('settings', settings); if (key === 'time') applyTime(); if (key === 'camera') rig.set(value); events.emit('setting', { key, value }); },
    times: TIMES,
    resetProgress() { leave(); save.reset(); P.repair(1); tune(); paint(save.data.paint); ctx.audio?.setHorn?.('beeper'); game.score = 0; events.emit('money', { amount: 0, total: save.data.money, reason: 'reset' }); events.emit('progress:reset', {}); },
  };

  // ------------------------------------------------------------------ parts
  const gps = createGps(ctx); game.gps = gps;
  const fares = createFares(ctx, game); game.fares = fares;
  const races = createRaces(ctx, game); game.race = races;
  const thrill = createThrill(ctx, game); game.combo = thrill.combo; game.thrill = thrill;
  const photo = createPhoto(ctx); game.photo = photo;
  const pilot = createAutopilot(ctx, game);
  /** For playtests: follows the race line, the target or the road. { speed (m/s), lat (metres right of centre), boost } */
  game.autopilot = (on, opts) => pilot.set(on, opts);

  /** Upgrades, plus a sturdier frame in races, where everyone leans on everyone. */
  const tune = () => { for (const u of UPGRADES) P.tune[u.tune] = 1 + u.step * save.data.up[u.id]; P.tune.armour *= state === 'race' ? 2.4 : 1.3; };
  const paint = (p) => ctx.rickshaw?.setPaint?.({ body: p.body, trim: p.trim, art: p.art });
  const applyTime = () => { const t = TIMES.find((q) => q.id === settings.time) || TIMES[0]; atm.cycle = 0; if (t.hour === null) atm.cycle = 24 / 1500; else atm.setTime(t.hour); };
  const atGarage = (r) => { for (const p of L.pois) if (p.garage && Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < r) return p; return null; };
  /** Ends whatever is going on, without judging it. */
  function leave() { if (state === 'photo') photo.leave(); if (state === 'garage') paint(save.data.paint); races.stop(); fares.empty(); fares.clear(); game.mission = null; game.setTarget(null); wreck = null; ctx.time.scale = 1; thrill.reset(); }

  // Fade to black, do something, fade back. Tests do not wait for the fades.
  async function dip(work) {
    busy = true; const wait = (ms) => (ctx.headless ? breathe() : new Promise((r) => setTimeout(r, ms)));
    fadeTo = 0; await wait(260); try { await work(); } finally { fadeTo = 1; if (ctx.headless) fade = post.params.fade = 1; busy = false; }
  }
  /** Builds the surroundings of a new place, nearest first, for as long as a player can be asked to wait. */
  async function nearby() { const C = ctx.chunks, end = performance.now() + (ctx.headless ? 20000 : 2600); C._scan(P.pos.x, P.pos.z); while (C.pending && performance.now() < end) { C._work(24); await breathe(); } }

  // ------------------------------------------------------------------ controls: shaped, held or helped
  const readControls = input.update;
  input.update = (dt) => {
    input.steer = raw; readControls(dt); raw = input.steer;
    if (!input.override) {
      const k = settings.steer, a = Math.abs(raw); if (k !== 1 && a > 0) input.steer = Math.sign(raw) * Math.pow(a, 1 / k) * Math.min(1, 0.55 + 0.45 * k);
      if (settings.autoThrottle && input.touch && game.playing && !hold) { if (input.brake < 0.05 && !input.hand) input.throttle = 1; else if (Math.abs(P.speed) < 1.6) { input.brake = 0; input.throttle = 0; input.hand = true; } }
    }
    if (state === 'race' && races.current?.over && !input.override) pullUp();
    if (hold) { input.throttle = input.brake = input.steer = 0; input.boost = input.horn = false; input.hand = true; }
    if (hornT > 0) { hornT -= dt; input.horn = true; }
  };

  /** Over the line: slow down and keep to the road while the result is read out. */
  function pullUp() {
    input.throttle = 0; input.boost = false; const v = P.vel.length(); input.brake = v > 4 ? 0.75 : 0; input.hand = v <= 4; input.steer = 0; const r = P.road; if (!r || v < 3) return;
    const d = r.tx * P.forward.x + r.tz * P.forward.z >= 0 ? 1 : -1, want = Math.atan2(r.tx * d, r.tz * d) + clamp((r.lat + 1.7 * d) * d * 0.035, -0.25, 0.25), e = Math.atan2(Math.sin(want - P.heading), Math.cos(want - P.heading)); input.steer = clamp(e * 2.4, -1, 1);
  }

  // ------------------------------------------------------------------ events
  events.on('action:recover', () => { if (game.playing && !ctx.time.paused && !hold) game.recover(); });
  events.on('action:time', () => { if (!game.playing || ctx.time.paused) return; const i = TIMES.findIndex((t) => t.id === settings.time), t = TIMES[(i + 1) % TIMES.length]; game.set('time', t.id); events.emit('toast', { text: `${t.en}`, bn: t.bn, kind: 'time' }); });
  events.on('action:garage', () => { if (ctx.time.paused || state !== 'free') return; const g = atGarage(40); if (g) return game.openGarage(g); let best = null, bd = 1e9; for (const p of L.pois) if (p.garage) { const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z); if (d < bd) { bd = d; best = p; } } game.setWaypoint(best); events.emit('toast', { text: 'Nearest garage marked on the map', bn: 'গ্যারেজ', kind: 'map' }); });
  events.on('action:action', () => { if (state === 'free' && !ctx.time.paused && nearGarage) game.openGarage(nearGarage); });
  events.on('action:photo', () => { if (busy) return; if (state === 'photo') game.exitPhoto(); else if (!ctx.time.paused) game.enterPhoto(); });
  events.on('camera', (e) => { if (state !== 'menu' && settings.camera !== e.mode) { settings.camera = e.mode; store.set('settings', settings); } });
  events.on('wrecked', () => {
    if (!game.playing) return; const inRace = !!(races.current && !races.current.over); if (state === 'fare') fares.fail('wreck'); save.data.count.wrecks++; save.touch();
    let g = null, bd = 1e9; for (const p of L.pois) if (p.garage) { const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z); if (d < bd) { bd = d; g = p; } }
    wreck = { ready: false, race: inRace, garage: g, bill: 60 + Math.round(24 + bd / 100) * 10, dist: bd }; wreckT = 0; ctx.time.scale = 0.2; game.setState('wrecked');
  });

  // ------------------------------------------------------------------ every frame
  function update(dt, real) {
    if (fade !== fadeTo) { fade = fadeTo > fade ? Math.min(fadeTo, fade + real * 2.6) : Math.max(fadeTo, fade - real * 4.5); post.params.fade = fade; }
    recoverT -= real; save.update(real);
    if (state === 'photo') return photo.update(real);
    if (state === 'wrecked' && wreck) {
      wreckT += real; if (wreckT > 1.6) ctx.time.scale = Math.min(1, lerp(0.2, 1, (wreckT - 1.6) / 1.2));
      if (wreckT > 2.6 && !wreck.ready) { wreck.ready = true; ctx.time.scale = 1; events.emit('wreck:choice', wreck); }
      if (wreckT > (ctx.headless ? 4 : 25) && wreck.ready) game.patch();
      return;
    }
    if (dt <= 0 || busy) return;
    if (state === 'race') races.update(dt, dt); fares.update(dt); gps.update(dt); thrill.update(dt); pilot.update(dt);
    if (!game.playing) return;

    // ---- trouble
    if (P.submerged > 2.2) { events.emit('toast', { text: 'Fished out of the water', bn: 'পানি থেকে তোলা হলো', kind: 'recover' }); game.recover(); } else if (P.flipped > 2.5) game.recover();
    const v = P.vel.length(); if (!hold && !P.inWater) { const d = Math.hypot(P.pos.x - lastX, P.pos.z - lastZ); if (d < 20) odo += d; if (odo > 500) { save.data.km += odo / 1000; odo = 0; save.touch(); } } lastX = P.pos.x; lastZ = P.pos.z;

    // ---- where are we? One place a frame, settlements a few times a second.
    const all = fares.places, p = all[poiI = (poiI + 1) % all.length];
    if ((p.x - P.pos.x) ** 2 + (p.z - P.pos.z) ** 2 < 42 * 42 && !save.data.places.includes(p.id)) { save.data.places.push(p.id); save.touch(); if (state !== 'race') { game.pay(20, 'place'); events.emit('place:found', { id: p.id, en: p.en, bn: p.bn, n: save.data.places.length, of: all.length, kind: 'place' }); } game.countFeat('places', save.data.places.length); }
    if ((slow -= dt) > 0) return; slow = 0.3;
    let s = null; for (const q of SETTLEMENTS) { const dx = Math.abs(q.x - P.pos.x), dz = Math.abs(q.z - P.pos.z), d = q.box ? Math.max(dx, dz) : Math.hypot(dx, dz); if (d < q.r + (inside === q.id ? 25 : 0) && (!s || q.r < s.r)) s = q; }
    if ((s?.id || null) !== inside) { inside = s?.id || null; if (s && state !== 'race' && ctx.time.t - (lastSeen[s.id] ?? -99) > 45) { lastSeen[s.id] = ctx.time.t; events.emit('settlement', { id: s.id, en: s.en, bn: s.bn }); } }
    const g = atGarage(40); if (g !== nearGarage) { nearGarage = g; events.emit('garage:near', { poi: g }); }
    if (!g) armed = true; if (state === 'free' && g && armed && !pilot.on && v < 3.4 && atGarage(9)) game.openGarage(g);
    if (target?.waypoint && Math.hypot(target.x - P.pos.x, target.z - P.pos.z) < 14) { const t = target; game.setTarget(null); events.emit('toast', { text: `You have reached ${t.label}`, bn: t.bn, kind: 'map' }); }
  }

  // ------------------------------------------------------------------ driving it from tests
  const step = (max, until) => { let t = 0; while (t < max && !until()) { ctx.debug.update(1 / 60); t += 1 / 60; } return t; };
  game.test = {
    /** Runs the game without drawing until the condition holds. Returns the seconds it took. */
    until: (fn, max = 60) => step(max, fn),
    /** Drives to the nearest passenger, picks them up and delivers them. */
    async fare(speed = 24) {
      while (busy) await breathe();
      if (state !== 'free') await game.start('free'); const f = fares.nearest(); if (!f) return { ok: false, why: 'nobody waiting' };
      const log = { from: [Math.round(f.x), Math.round(f.z)], to: f.to.en, len: Math.round(f.len) }; let paid = null, failed = null; const off = [events.on('fare:dropoff', (e) => { paid = e; }), events.on('fare:fail', (e) => { failed = e; })];
      game.setTarget({ x: f.x, z: f.z, road: f.road, s: f.s, label: f.name[0] }); game.autopilot(true, { speed }); log.reach = step(150, () => state === 'fare'); log.ride = step(300, () => paid || failed); game.autopilot(false); off.forEach((o) => o());
      return { ok: !!paid, ...log, paid, failed, money: save.data.money };
    },
    /** Runs a whole race on the autopilot. */
    async race(id, opts = {}) { while (busy) await breathe(); await game.startRace(id); game.autopilot(true, opts); const t = step(opts.max || 420, () => races.current?.over || state === 'wrecked'); game.autopilot(false); return { t, over: races.current?.over || null, state, gate: races.current?.gate, damage: +P.damage.total.toFixed(2), board: races.board.map((b) => `${b.name} ${b.r ? b.r.finish?.toFixed?.(1) ?? Math.round(b.p) : ''}`) }; },
    /** Puts the rickshaw beside a passenger, stopped. */
    beside() { const f = fares.nearest(); if (f) { const a = L.along(f.road, f.s); P.teleport(f.x + (a.x - f.x) * 0.55, f.z + (a.z - f.z) * 0.55, a.rot); } return f; },
    step,
  };
  game.update = update;

  // ------------------------------------------------------------------ first moments
  tune(); paint(save.data.paint); if (!params.has('t')) applyTime();
  if (!params.has('cam') && settings.camera !== rig.mode) rig.set(settings.camera);
  // Tests that ask for a place or a camera go straight to the road; so does ?play. ?menu keeps the title.
  const direct = (params.get('menu') ?? '0') === '0' && (params.has('play') || params.has('at') || params.has('view') || params.has('cam') || ctx.headless);
  if (!direct) { rig.state = 'orbit'; rig.orbitRadius = 5.6; }
  events.on('ready', () => { if (direct && state === 'menu') { hold = false; game.setState('free'); } else if (state === 'menu') game.setState('menu'); });
  return game;
}
