// Showing off: near misses, drifts, jumps, smashes, speed and the wrong side
// of the road build a combo; keep it going and the multiplier climbs. Points
// fill the boost battery and, with a passenger aboard, the tip. Also watches
// for most of the one-off feats.

import { clamp, clamp01 } from '../core/util.js';

const HOLD = 3.2; // seconds before a combo is banked
const WORDS = { near: 'Near miss', gap: 'Narrow gap', drift: 'Drift', air: 'Air', smash: 'Smash', speed: 'Flat out', oncoming: 'Wrong side', soft: 'Straw!', knock: 'Bump', train: 'Beat the train' };

export function createThrill(ctx, game) {
  const { player: P, events, layout: L, phys } = ctx, H = L.haat, C = { score: 0, mult: 1, label: '', t: 0, count: 0, near: 0, smash: 0, kind: '' };
  let drift = 0, driftM = 0, fast = 0, against = 0, probe = 0, gapT = 0, sent = 0, dirty = false, shownScore = -1, jump = null, haat = null, cross = null, lastRamp = -1, softT = 0, blockedLeft = false, blockedRight = false, trainT = 0;
  const active = () => (game.state === 'free' || game.state === 'fare' || game.state === 'race') && !game.busy && !ctx.time.paused;

  /** kind: see WORDS. step = how much of a multiplier step it is worth (0 = only points). */
  function add(kind, points, step = 1, text) {
    if (!active()) return;
    C.count += step; C.mult = clamp(1 + Math.floor(C.count / 2), 1, 12); C.score += points * 1; C.t = HOLD; C.kind = kind; C.label = text || WORDS[kind]; dirty = true;
    if (step) { P.boost = clamp01(P.boost + points * 0.00055 * Math.sqrt(C.mult)); events.emit('thrill', { kind, points: points * Math.sqrt(C.mult), label: C.label }); game.countFeat('combo8', C.mult, true); }
  }
  function bank() {
    const total = Math.round(C.score * C.mult); if (total > 0) { game.score += total; const S = game.save.data; S.score += total; if (total > S.bestCombo) S.bestCombo = total; game.save.touch(); events.emit('combo:end', { total, mult: C.mult, lost: false }); if (total >= 1500) game.pay(Math.round(total / 400) * 5, 'combo'); }
    reset();
  }
  function reset(lost) { if (lost && C.score > 0) events.emit('combo:end', { total: Math.round(C.score * C.mult), mult: C.mult, lost: true }); C.score = C.count = C.t = C.near = C.smash = 0; C.mult = 1; C.label = ''; dirty = true; }

  events.on('nearmiss', (e) => { if (P.kmh < 25) return; C.near++; const d = clamp(e.dist || 0.8, 0.1, 2); add('near', 90 + 160 * (1 - d / 2) + (/bus|truck/.test(e.kind) ? 60 : 0), 1, d < 0.45 ? 'By a hair' : WORDS.near); game.countFeat('near5', C.near, true); });
  events.on('break', (e) => {
    if (!e.player || !active()) return;
    C.smash++; add('smash', 40 + Math.min(160, (e.impulse || 200) * 0.03), 0.5); game.save.data.count.smashed++; game.countFeat('smash10', C.smash, true);
  });
  events.on('soft', (e) => { if (!active() || e.speed < 6 || ctx.time.t - softT < 1.2 || !/hay|straw/.test(e.mat || '')) return; softT = ctx.time.t; add('soft', 50, 0.5); const c = game.save.data.count; c.hay++; game.save.touch(); game.countFeat('hay', c.hay); });
  events.on('rival:knock', (e) => { if (e.player) add('knock', 160, 1); });
  events.on('impact', (e) => { if (e.player && e.kind !== 'break' && e.kind !== 'ground' && e.speed > 5.5) reset(true); });
  events.on('land', (e) => {
    const j = jump; jump = null; if (e.air < 0.45) return;
    add('air', 120 * e.air + 60 * e.air * e.air, e.air > 1 ? 2 : 1, e.air > 1.6 ? 'Flying' : WORDS.air); if (e.air >= 2) game.feat('air2');
    if (j) { const far = Math.hypot(P.pos.x - j.x, P.pos.z - j.z), side = L.riverDist(P.pos.x, P.pos.z), a = Math.sign(j.x - riverX(j.z)), b = Math.sign(P.pos.x - riverX(P.pos.z)); if (far > 40 && a !== b && side > 30 && !P.inWater) game.feat('river'); if (j.ramp >= 0 && e.air > 0.5) game.foundRamp(j.ramp); }
  });
  const stop = () => { drift = driftM = fast = against = 0; jump = null; haat = null; };
  events.on('teleport', () => { stop(); cross = null; }); events.on('wrecked', () => { reset(true); stop(); });
  events.on('recover', () => { cross = null; });

  const riverX = (z) => { const S = L.river.samples; let i = 0; while (i < S.length - 2 && S[i + 1].z < z) i++; const a = S[i], b = S[i + 1]; return a.x + (b.x - a.x) * clamp01((z - a.z) / (b.z - a.z || 1)); };
  // Solid things within arm's reach on both sides at once.
  const feel = (c) => { if (c.soft || c.y1 < P.pos.y + 0.7 || c.y0 > P.pos.y + 1.4) return; const dx = c.x - P.pos.x, dz = c.z - P.pos.z, side = dx * P.left.x + dz * P.left.z, ahead = Math.abs(dx * P.forward.x + dz * P.forward.z), r = c.r ?? Math.min(c.hx, c.hz), reach = Math.abs(side) - r; if (c.r === undefined ? ahead > Math.max(c.hx, c.hz) + 1 : ahead > c.r + 1.2) return; if (reach < 1.75) { if (side > 0) blockedLeft = true; else blockedRight = true; } };

  return {
    combo: C, reset, bank,
    update(dt) {
      if (dt <= 0) return;
      const x = P.pos.x, z = P.pos.z, v = P.vel.length(), on = active();
      if (C.t > 0) { C.t -= drift > 0 ? 0 : dt; if (C.t <= 0) bank(); }
      if (on) {
        // Drifting: points by angle and speed for as long as it is held.
        if (P.drifting && v > 8) { drift += dt; driftM += v * dt; C.score += dt * v * (0.6 + Math.abs(P.driftAngle)) * 6; C.t = HOLD; if (drift > 0.45) { C.label = WORDS.drift; dirty = true; } if (driftM >= 60) game.feat('drift'); }
        else if (drift > 0) { if (drift > 0.6) add('drift', 60 + driftM * 3, 1); drift = driftM = 0; }
        // Flat out.
        const kmh = P.kmh; if (kmh > game.save.data.topKmh && P.grounded) { game.save.data.topKmh = kmh; if (kmh > 60) game.save.touch(); }
        if (kmh > 200) game.feat('kmh200'); if (kmh > 250) game.feat('kmh250'); if (kmh > 300) game.feat('kmh300');
        fast = kmh > 190 && P.grounded ? fast + dt : 0; if (fast > 2) { fast = 0; add('speed', 100 + (kmh - 190) * 2, 0.5); }
        // Wrong side of the road (traffic keeps left).
        const r = P.road, wrong = r && r.road.type !== 'dirt' && kmh > 80 && Math.abs(r.lat) > 0.7 && Math.abs(P.speed) > 5 && (r.tx * P.vel.x + r.tz * P.vel.z >= 0 ? r.lat > 0 : r.lat < 0);
        if (wrong) { const b = Math.floor(against / 3); against += dt; if (Math.floor(against / 3) > b) add('oncoming', 110, 0.5); game.countFeat('oncoming', Math.floor(against), true); } else against = Math.max(0, against - dt * 4);
        if ((probe -= dt) <= 0 && v > 13) { probe = 0.08; blockedLeft = blockedRight = false; phys.queryStatic(x, z, 2.6, feel); gapT -= 0.08; if (blockedLeft && blockedRight && gapT <= 0) { gapT = 1.4; add('gap', 130, 1); } }
      }
      // Where the wheels left the ground, for jump lengths and ramps.
      if (P.grounded) { jump = null; lastRamp = -1; for (let i = 0; i < L.ramps.length; i++) { const q = L.ramps[i]; if ((q.x - x) ** 2 + (q.z - z) ** 2 < (q.l / 2 + 2) ** 2) lastRamp = i; } } else if (!jump) { jump = jumpBox; jump.x = x; jump.z = z; jump.ramp = lastRamp; }
      // Right through the haat: in one side at speed, out of another.
      if (H) { const dx = x - H.x, dz = z - H.z, inside = Math.abs(dx) < H.w / 2 && Math.abs(dz) < H.d / 2; if (inside && !haat) haat = { x, z, t: ctx.time.t }; else if (!inside && haat) { if (Math.hypot(x - haat.x, z - haat.z) > 55 && ctx.time.t - haat.t < 30) game.feat('haat'); haat = null; } }
      // Edge to edge without help.
      if (Math.abs(x) > 1850) { const e = Math.sign(x); if (cross && cross !== e) game.feat('cross'); cross = e; }
      // Over the line with the train bearing down.
      const T = ctx.traffic?.train; trainT -= dt; if (T?.pos && T.active !== false && Math.abs(x - L.RAIL_X) < 3 && v > 5 && trainT <= 0) { const tv = typeof T.vel === 'number' ? T.vel : T.vel?.z || 0, len = (T.len || T.length || 0) / 2, nose = T.pos.z + Math.sign(tv) * len, ahead = (z - nose) * Math.sign(tv); if (Math.abs(tv) > 2 && ahead > 0 && ahead < 60) { trainT = 5; add('train', 500, 2); game.feat('train'); } }
      if (dirty && (sent -= dt) <= 0) { sent = 0.1; dirty = false; const s = Math.round(C.score); if (s !== shownScore || !s) { shownScore = s; events.emit('combo', { score: s, mult: C.mult, label: C.label, t: C.t / HOLD }); } }
    },
  };
}
const jumpBox = { x: 0, z: 0, ramp: -1 };
