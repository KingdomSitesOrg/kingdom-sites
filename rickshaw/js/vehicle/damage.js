// Crash damage you can see. Every hit bends one shared field that all parts in
// vehicle space follow together, so paint, chrome, rubber, lamps and glass stay
// joined while they crumple. On top of that: scraped paint, a windscreen that
// cracks in stages, dead lamps, panels that swing loose, and parts that fall
// off and tumble down the road as real bodies. Repair eases everything back.

import * as THREE from 'three';
import { clamp, clamp01, damp, lerp, smooth, makeRng, TAU } from '../core/util.js';
import { LAMP } from './rickshaw-materials.js';

// What can come off: mass, the zones that work it loose, when it hangs, when it goes.
const DROP = {
  guard: { mass: 16, mat: 'metal', hang: 0.26, go: 0.52, zone: (d) => d.front },
  bumper: { mass: 8, mat: 'metal', hang: 0.24, go: 0.46, zone: (d) => d.rear },
  mirrorL: { mass: 1.2, mat: 'metal', hang: 0.10, go: 0.24, zone: (d) => Math.max(d.left, d.front * 0.45, d.roof) },
  mirrorR: { mass: 1.2, mat: 'metal', hang: 0.10, go: 0.24, zone: (d) => Math.max(d.right, d.front * 0.45, d.roof) },
  panelL: { mass: 7, mat: 'tin', hang: 0.26, go: 0.62, zone: (d) => Math.max(d.left, d.rear * 0.55) },
  panelR: { mass: 7, mat: 'tin', hang: 0.26, go: 0.62, zone: (d) => Math.max(d.right, d.rear * 0.55) },
  canopy: { mass: 14, mat: 'cloth', hang: 0.22, go: 0.86, zone: (d) => d.roof },
};
const BENDS = ['body', 'panelL', 'panelR', 'canopy', 'guard', 'bumper', 'lamps', 'glass', 'window', 'mirrorL', 'mirrorR'];

export function createDamage(ctx, { group, part, mats }) {
  const { player, events, phys, scene } = ctx, { U } = mats, rnd = makeRng(77), rng = (a, b) => a + (b - a) * rnd();
  const state = { loose: 0, bent: [0, 0, 0], tear: 0, flicker: 1 };
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), eu = new THREE.Euler();

  // ---------------------------------------------------------------- bending
  let store = null; // pristine shapes, kept from the first hit on
  function keep() {
    if (store) return;
    store = BENDS.filter((n) => part[n]).map((n) => { const g = part[n].geometry, P = g.attributes.position, N = g.attributes.normal; return { name: n, g, P: P.array, N: N.array, P0: P.array.slice(), N0: N.array.slice(), dP: new Float32Array(P.array.length), dN: new Float32Array(P.array.length), S: g.attributes.aSurf?.array, D: g.attributes.aDmg?.array, n: P.count }; });
  }
  const field = { cx: 0, cy: 0, cz: 0, dx: 0, dy: 0, dz: 1, A: 0, R: 0.5, L: 0.3, a: 0, b: 0, c: 0 };
  /** How far a point moves inwards: full at the contact face, dying away sideways and with depth, with folds. */
  function push(x, y, z) {
    const F = field, ox = x - F.cx, oy = y - F.cy, oz = z - F.cz, dep = ox * F.dx + oy * F.dy + oz * F.dz, s2 = Math.max(0, ox * ox + oy * oy + oz * oz - dep * dep) / (F.R * F.R);
    if (s2 >= 1 || dep > F.L * 3.2) return 0;
    const w = (1 - s2) * (1 - s2) * Math.exp(-Math.max(0, dep) / F.L);
    const fold = 0.62 + 0.38 * Math.sin(dep * 34 + F.a + 2 * Math.sin(x * 7 + y * 5 + F.b)) + 0.34 * Math.sin(x * 21 + F.a) * Math.sin(y * 18 + F.b) * Math.sin(z * 19 + F.c);
    return F.A * w * fold;
  }
  /** Bends everything around a point (vehicle space) towards dir. */
  function dent(p, dir, amount, radius, scrape) {
    keep();
    const F = field; F.cx = p.x; F.cy = p.y; F.cz = p.z; F.dx = dir.x; F.dy = dir.y; F.dz = dir.z; F.A = amount; F.R = radius; F.L = clamp(0.10 + amount * 1.1, 0.1, 0.42); F.a = rnd() * 9; F.b = rnd() * 9; F.c = rnd() * 9;
    const e = 0.012, reach = radius + 0.05;
    for (const s of store) {
      if (off[s.name]) continue;
      const { P, N, P0, N0, dP, dN, S, D } = s; let hit = false;
      for (let i = 0; i < s.n; i++) {
        const k = i * 3, x = P0[k], y = P0[k + 1], z = P0[k + 2], ox = x - p.x, oy = y - p.y, oz = z - p.z;
        if (ox > reach || ox < -reach || oy > reach || oy < -reach || oz > reach || oz < -reach) { if (Math.abs(ox * F.dx + oy * F.dy + oz * F.dz) < reach * 0.2) continue; }
        const f = push(x, y, z);
        if (D && scrape > 0) { const d2 = ox * ox + oy * oy + oz * oz, w = 1 - d2 / (radius * radius * 0.75); if (w > 0) { D[i * 2] = Math.min(1, D[i * 2] + scrape * (s.name === 'canopy' ? 2.2 : 1) * w * (0.55 + 0.45 * Math.sin(x * 31 + F.a) * Math.sin(y * 37 + F.b))); hit = true; } }
        if (f <= 1e-5) continue;
        hit = true;
        const soft = S && s.name !== 'glass' ? 1 - 0.3 * S[i * 4 + 2] : 1, g = f * soft, lim = 0.34, len = Math.hypot(dP[k], dP[k + 1], dP[k + 2]), room = clamp01((lim - len) / lim + 0.15);
        dP[k] += F.dx * g * room; dP[k + 1] += F.dy * g * room; dP[k + 2] += F.dz * g * room;
        // Tilt the normal by the slope of the field.
        const gx = ((push(x + e, y, z) - f) / e) * soft * room, gy = ((push(x, y + e, z) - f) / e) * soft * room, gz = ((push(x, y, z + e) - f) / e) * soft * room;
        const dn = F.dx * N[k] + F.dy * N[k + 1] + F.dz * N[k + 2], den = Math.max(0.35, 1 + F.dx * gx + F.dy * gy + F.dz * gz), q = dn / den;
        let nx = N[k] - gx * q, ny = N[k + 1] - gy * q, nz = N[k + 2] - gz * q; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        P[k] = x + dP[k]; P[k + 1] = y + dP[k + 1]; P[k + 2] = z + dP[k + 2]; N[k] = nx; N[k + 1] = ny; N[k + 2] = nz; dN[k] = nx - N0[k]; dN[k + 1] = ny - N0[k + 1]; dN[k + 2] = nz - N0[k + 2];
      }
      if (hit) { s.g.attributes.position.needsUpdate = true; s.g.attributes.normal.needsUpdate = true; if (D) s.g.attributes.aDmg.needsUpdate = true; }
    }
  }
  /** Fire leaves soot on everything near the motor. */
  function soot(k) { keep(); for (const s of store) { if (!s.D) continue; for (let i = 0; i < s.n; i++) { const z = s.P0[i * 3 + 2], y = s.P0[i * 3 + 1], w = smooth(0.1, -1.1, z) * smooth(0.1, 0.7, y); if (w > 0) s.D[i * 2 + 1] = Math.max(s.D[i * 2 + 1], w * k * (0.7 + 0.3 * Math.sin(z * 17 + y * 23))); } s.g.attributes.aDmg.needsUpdate = true; } }
  /** Eases all dents back to `left` of what they are (0 = like new). */
  let heal = null;
  function applyHeal(h) {
    for (const s of store) {
      const { P, N, P0, N0, dP, dN, D } = s;
      for (let i = 0; i < P.length; i++) P[i] = P0[i] + dP[i] * h;
      for (let i = 0; i < N.length; i += 3) { const x = N0[i] + dN[i] * h, y = N0[i + 1] + dN[i + 1] * h, z = N0[i + 2] + dN[i + 2] * h, l = Math.hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; }
      if (D) { const k = heal.last > 1e-4 ? h / heal.last : 0; for (let i = 0; i < D.length; i++) D[i] *= k; s.g.attributes.aDmg.needsUpdate = true; }
      s.g.attributes.position.needsUpdate = true; s.g.attributes.normal.needsUpdate = true;
    }
    heal.last = h;
  }
  function settle(h) { for (const s of store) { for (let i = 0; i < s.dP.length; i++) { s.dP[i] *= h; s.dN[i] = s.N[i] - s.N0[i]; } } }

  // ---------------------------------------------------------------- windscreen
  const cv = mats.crackCanvas, cg = cv.getContext('2d'), CW = cv.width, CH = cv.height; let glassHurt = 0, gone = false, stars = 0;
  function cleanGlass() { cg.globalCompositeOperation = 'source-over'; cg.fillStyle = '#0000ff'; cg.fillRect(0, 0, CW, CH); mats.crackTex.needsUpdate = true; mats.glass.uniforms.uCrackOn.value = 0; mats.glass.uniforms.uGone.value = 0; part.glass.visible = true; glassHurt = 0; gone = false; stars = 0; }
  cleanGlass();
  /** A star of cracks at a place on the glass (pixels), reaching about R. */
  function star(x, y, R, dense) {
    cg.globalCompositeOperation = 'lighter'; cg.lineCap = 'round';
    const jag = Array.from({ length: 64 }, () => rng(-1, 1)), n = Math.round(lerp(9, 22, dense) + rnd() * 4), ang = [], reach = [];
    for (let i = 0; i < n; i++) { ang.push(((i + rng(-0.32, 0.32)) / n) * TAU); reach.push(R * rng(0.45, 1.25)); }
    const at = (i, r) => { const a = ang[i % n] + Math.sin(r * 0.021 + i * 3) * 0.012; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; };
    for (let i = 0; i < n; i++) for (const [w, al] of [[3.4, 40], [1.3, 215]]) { cg.strokeStyle = `rgb(${al},0,0)`; cg.lineWidth = w; cg.beginPath(); cg.moveTo(x, y); for (let r = 9; r < reach[i]; r += 34) { const [a, b] = at(i, r); cg.lineTo(a + jag[(i * 7 + Math.round(r)) % 64] * 5, b + jag[(i * 11 + Math.round(r) * 3) % 64] * 5); } cg.stroke(); }
    let r = 9; const rings = Math.round(lerp(2, 9, dense));
    for (let k = 0; k < rings; k++, r *= 1.42) for (let i = 0; i < n; i++) { if (r > reach[i] || r > reach[(i + 1) % n] || rnd() < 0.24) continue; const [a, b] = at(i, r * rng(0.94, 1.06)), [c, d] = at(i + 1, r * rng(0.94, 1.06)); cg.strokeStyle = `rgb(${Math.round(rng(90, 190))},0,0)`; cg.lineWidth = rng(0.8, 1.8); cg.beginPath(); cg.moveTo(a, b); cg.lineTo(c, d); cg.stroke(); if (rnd() < 0.30) { const [p, q] = at(i, r / 1.42), [u, v] = at(i + 1, r / 1.42); cg.fillStyle = `rgb(0,${Math.round(rng(18, 80))},0)`; cg.beginPath(); cg.moveTo(a, b); cg.lineTo(c, d); cg.lineTo(u, v); cg.lineTo(p, q); cg.fill(); } }
    const hz = cg.createRadialGradient(x, y, 1, x, y, 10 + R * 0.12); hz.addColorStop(0, 'rgb(200,190,0)'); hz.addColorStop(0.4, 'rgb(60,130,0)'); hz.addColorStop(1, 'rgb(0,0,0)'); cg.fillStyle = hz; cg.beginPath(); cg.arc(x, y, 10 + R * 0.12, 0, TAU); cg.fill();
    mats.crackTex.needsUpdate = true; mats.glass.uniforms.uCrackOn.value = 1;
  }
  function shatter() {
    gone = true;
    // Jagged teeth stay in the rubber all round, some with old cracks on them.
    cg.globalCompositeOperation = 'source-over'; cg.fillStyle = '#000'; cg.fillRect(0, 0, CW, CH); cg.fillStyle = '#0000ff';
    const teeth = (n, f, deep) => { for (let i = 0; i < n; i++) { if (rnd() < 0.18) continue; const a = f((i - 0.15) / n), b = f((i + 1.15) / n), d = deep * rnd() * rnd() * 1.6 + 10, t = f((i + rnd()) / n); cg.beginPath(); cg.moveTo(a[0], a[1]); cg.lineTo(b[0], b[1]); cg.lineTo(t[0] + t[2] * d, t[1] + t[3] * d); cg.fill(); } };
    teeth(15, (t) => [t * CW, CH, rng(-0.4, 0.4), -1], 120); teeth(13, (t) => [t * CW, 0, rng(-0.4, 0.4), 1], 70); teeth(10, (t) => [CW * 0.02, t * CH, 1, rng(-0.4, 0.4)], 90); teeth(10, (t) => [CW * 0.98, t * CH, -1, rng(-0.4, 0.4)], 90);
    cg.globalCompositeOperation = 'lighter'; cg.strokeStyle = 'rgb(120,20,0)'; cg.lineWidth = 1.2; for (let i = 0; i < 40; i++) { const x = rnd() * CW, y = rnd() < 0.6 ? CH - rnd() * 90 : rnd() * 70; cg.beginPath(); cg.moveTo(x, y); cg.lineTo(x + rng(-50, 50), y + rng(-40, 40)); cg.stroke(); }
    mats.crackTex.needsUpdate = true; mats.glass.uniforms.uCrackOn.value = 1; mats.glass.uniforms.uGone.value = 1;
    for (let i = 0; i < 3; i++) { v1.set(rng(-0.3, 0.3), rng(1.05, 1.45), 0.92).applyMatrix4(player.object.matrixWorld); ctx.fx?.debris?.({ pos: v1, vel: player.vel, mat: 'glass', count: 18, spread: 1.3 }); }
  }
  function hurtGlass(p, amount) {
    if (gone) return; glassHurt += amount; if (glassHurt < 0.035) return;
    if (glassHurt > 0.40) { shatter(); return; }
    if (stars > 5 && amount < 0.05) return;
    const x = clamp((p.x + 0.45) / 0.9, 0.12, 0.88) * CW, y = clamp(1 - (p.y - 0.88) / 0.74, 0.10, 0.92) * CH; stars++;
    star(clamp(x + rng(-60, 60), 40, CW - 40), clamp(y + rng(-60, 60), 40, CH - 40), lerp(80, 460, clamp01(glassHurt / 0.34)), clamp01(glassHurt / 0.3));
  }

  // ---------------------------------------------------------------- parts that hang and fall
  const off = {}, hang = {}; for (const n in DROP) { off[n] = null; hang[n] = { on: false, a: 0, v: 0, k: 0 }; }
  /** Lets a part go: it leaves the rickshaw and becomes a tumbling body. */
  function drop(name) {
    const m = part[name], D = DROP[name]; if (!m || off[name]) return;
    const g = m.geometry; g.computeBoundingBox(); const B = g.boundingBox, c = new THREE.Vector3((B.min.x + B.max.x) / 2, B.min.y, (B.min.z + B.max.z) / 2), hx = Math.max(0.03, (B.max.x - B.min.x) / 2 * 0.92), hy = Math.max(0.03, (B.max.y - B.min.y) / 2 * 0.92), hz = Math.max(0.03, (B.max.z - B.min.z) / 2 * 0.92);
    v1.copy(c).applyMatrix4(player.object.matrixWorld);
    const S = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), back = new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z);
    const place = (b) => { b.place(pos, quat); m.matrix.compose(pos, quat, S).multiply(back); m.matrixWorldNeedsUpdate = true; };
    const body = phys.addBody({ x: v1.x, y: v1.y, z: v1.z, quat: player.object.quaternion, hx, hy, hz, mass: D.mass, friction: 0.5, bounce: 0.25, mat: D.mat, tag: 'part', noPlayer: true, onSync: place });
    body.vel.copy(player.vel).multiplyScalar(rng(0.55, 0.8)); v2.set(c.x > 0.1 ? 1 : c.x < -0.1 ? -1 : rng(-1, 1), 0, 0).applyQuaternion(player.object.quaternion); body.vel.addScaledVector(v2, rng(0.8, 2.4)); body.vel.y += rng(1.2, 2.8); body.ang.set(rng(-6, 6), rng(-5, 5), rng(-6, 6)); body.asleep = false;
    m.removeFromParent(); scene.add(m); m.matrixWorldAutoUpdate = true; off[name] = { body, age: 0 }; place(body);
    if (name === 'canopy') part.window.visible = false;
    v1.set(c.x, c.y + hy, c.z).applyMatrix4(player.object.matrixWorld); ctx.fx?.sparks?.(v1, null, 10, player.vel); ctx.audio?.play?.('metal', { pos: v1, gain: 0.7 });
  }
  function attach(name) {
    const o = off[name], m = part[name]; hang[name].on = false; hang[name].a = hang[name].v = 0; m.matrix.identity(); if (!o) return;
    if (o.body) phys.removeBody(o.body); off[name] = null; m.visible = true; m.removeFromParent(); group.add(m); if (name === 'canopy') part.window.visible = true;
  }

  // ---------------------------------------------------------------- lamps
  const L = U.uLamp.value, popLamp = (i, p) => { if (L[i].y > 0.5) return; L[i].y = 1; v1.set(p[0], p[1], p[2]).applyMatrix4(player.object.matrixWorld); ctx.fx?.debris?.({ pos: v1, vel: player.vel, mat: 'glass', count: 8, spread: 0.6 }); };
  function lampCheck(d, side) {
    if (d.front > 0.14 && side !== 0) popLamp(side > 0 ? LAMP.headL : LAMP.headR, [side * 0.335, 0.6, 1.25]);
    if (d.front > 0.42) { popLamp(LAMP.headL, [0.335, 0.6, 1.25]); popLamp(LAMP.headR, [-0.335, 0.6, 1.25]); }
    if (d.front > 0.30 && side) popLamp(side > 0 ? LAMP.turnL : LAMP.turnR, [side * 0.48, 0.73, 1.0]);
    if (d.front > 0.85) popLamp(LAMP.pod, [0, 0.95, 0.85]);
    if (d.rear > 0.30) popLamp(LAMP.tail, [0.468, 0.7, -1.32]); if (d.rear > 0.55) popLamp(LAMP.brake, [-0.468, 0.6, -1.32]); if (d.roof > 0.3) popLamp(LAMP.fog, [0.5, 1.66, 0.93]);
  }

  // ---------------------------------------------------------------- hits
  const local = new THREE.Vector3(), dir = new THREE.Vector3(), Q = new THREE.Quaternion(); let gate = 0;
  events.on('damage', (e) => {
    const d = player.damage; if (heal) { settle(heal.last); heal = null; }
    local.copy(e.local); Q.copy(player.quat).conjugate();
    // Put the contact on the skin of the body.
    local.x = clamp(local.x, -0.6, 0.6); local.z = clamp(local.z, -1.36, 1.34); local.y = clamp(local.y, 0.25, 1.8);
    if (e.zone === 'front') local.set(local.x * 0.8, clamp(local.y, 0.5, 0.8), 1.30); else if (e.zone === 'rear') local.set(local.x * 0.8, clamp(local.y, 0.5, 0.75), -1.34); else if (e.zone === 'left' || e.zone === 'right') local.set((e.zone === 'left' ? 1 : -1) * 0.585, clamp(local.y, 0.5, 0.8), local.z); else local.y = 1.76;
    dir.set(-local.x * 0.25, (0.62 - local.y) * 0.25, -local.z * 0.2); if (e.zone === 'front') dir.z = -1; else if (e.zone === 'rear') dir.z = 1; else if (e.zone === 'roof') dir.set(-local.x * 0.3, -1, -local.z * 0.1); else dir.x = e.zone === 'left' ? -1 : 1;
    if (e.normal) { v1.copy(e.normal).applyQuaternion(Q); if (v1.dot(dir) < 0) v1.negate(); dir.addScaledVector(v1, 0.6); } dir.normalize();
    if (gate <= 0 || e.amount > 0.03) {
      gate = 0.07;
      const a = clamp(0.018 + e.amount * 0.95, 0.015, 0.30), R = clamp(0.24 + e.amount * 2.6, 0.24, e.zone === 'roof' ? 1.1 : 0.85);
      dent(local, dir, a, R, clamp(0.22 + e.amount * 2.4, 0.2, 0.62));
      if (e.amount > 0.09) for (let i = 0; i < 2; i++) { v3.copy(local); v3.x = clamp(v3.x + rng(-0.45, 0.45), -0.58, 0.58); v3.y = clamp(v3.y + rng(-0.12, 0.35), 0.4, 1.7); dent(v3, dir, a * 0.45, R * 0.5, 0.3); }
    }
    hurtGlass(local, e.amount * (e.zone === 'front' ? 1.25 : e.zone === 'roof' ? 1.1 : 0.45));
    lampCheck(d, Math.abs(local.x) > 0.12 ? Math.sign(local.x) : 0);
    for (const n in DROP) { const D = DROP[n], z = D.zone(d); if (z > D.go && e.amount > 0.02) drop(n); else if (z > D.hang && !hang[n].on) { hang[n].on = true; hang[n].v = 2; } }
  });
  events.on('wrecked', () => soot(0.85));
  events.on('repair', ({ amount = 1 } = {}) => {
    const d = player.damage, like = d.total < 0.03;
    for (const n in DROP) if (like || DROP[n].zone(d) < DROP[n].hang * 0.9) attach(n);
    if (like || amount > 0.6) { cleanGlass(); for (const l of L) l.y = 0; const D = U.uDirt.value; D.x = Math.min(D.x, 0.22); D.y = 0.0; }
    if (store) { if (heal) settle(heal.last); heal = { t: 0, to: like ? 0 : 1 - amount, last: 1 }; }
  });

  let smokeT = 0, fireT = 0, flick = 0, sooty = false;
  function update(dt, sway, acc, vib) {
    const d = player.damage, sp = Math.abs(player.speed), kmh = player.kmh; gate -= dt;
    state.loose = damp(state.loose, d.total, 5, dt); for (let i = 0; i < 3; i++) state.bent[i] = damp(state.bent[i], d.wheels[i] > 0.15 ? d.wheels[i] : 0, 6, dt);
    state.tear = damp(state.tear, smooth(0.18, 0.8, d.roof), 4, dt); U.uTear.value = state.tear;
    flick -= dt; if (flick <= 0) { const bad = d.front > 0.35; flick = rng(0.05, bad ? 0.9 : 1); state.flicker = bad && rnd() < 0.4 ? 0.12 : 1; }
    if (heal) { heal.t += dt / 0.9; const h = lerp(1, heal.to, smooth(0, 1, heal.t)); applyHeal(h); if (heal.t >= 1) { settle(h); heal = null; } }

    // Hanging parts swing about whatever still holds them.
    for (const n in hang) {
      const h = hang[n], m = part[n], o = off[n];
      if (o) { o.age += dt; if (o.age > 1.2 && o.body?.noPlayer) o.body.noPlayer = false; if (o.body && o.age > 3 && (o.body.pos.x - player.pos.x) ** 2 + (o.body.pos.z - player.pos.z) ** 2 > 22500) { phys.removeBody(o.body); o.body = null; m.visible = false; } continue; }
      if (!h.on) continue;
      const step = Math.min(dt, 0.033);
      if (n === 'panelL' || n === 'panelR') { // hinged at the front edge
        const s = n === 'panelL' ? 1 : -1; h.v += (sway * s * 240 + (0.30 - h.a) * (6 + sp * 0.8) + vib * sp * 1.3 - acc * 0.12 - h.v * 1.6) * step; h.a += h.v * step; if (h.a < 0.03) { h.a = 0.03; h.v = Math.abs(h.v) * 0.45; } if (h.a > 1.9) { h.a = 1.9; h.v *= -0.4; }
        pivot(m.matrix, s * 0.56, 0.42, -0.47, 0, -s * h.a, s * 0.05);
      } else if (n === 'guard') { h.a = damp(h.a, 0.075, 8, dt); pivot(m.matrix, 0.3, 0.62, 1.0, h.a + vib * clamp01(sp / 12) * 0.018, 0.02, 0.05); }
      else if (n === 'bumper') { h.a = damp(h.a, 0.16, 6, dt); pivot(m.matrix, 0.36, 0.40, -1.27, 0, 0, h.a + vib * clamp01(sp / 12) * 0.02); }
      else if (n === 'canopy') { h.a = damp(h.a, 0.045 + 0.05 * state.tear, 4, dt); pivot(m.matrix, 0.5, 1.7, -1.1, -h.a * 0.35 + vib * clamp01(sp / 30) * 0.008, 0, h.a); part.window.matrix.copy(m.matrix); }
      else { const s = n === 'mirrorL' ? 1 : -1; h.v += ((0.8 - h.a) * 60 + acc * 0.9 + vib * sp * 2 - h.v * 4) * step; h.a += h.v * step; pivot(m.matrix, s * 0.46, 1.36, 0.80, 0, 0, -s * h.a); }
    }

    // Smoke, then fire, from the motor under the bench.
    if (d.total > 0.55 || d.motor > 0.7) {
      const k = Math.max(d.total, d.motor * 0.9); smokeT -= dt;
      if (smokeT <= 0) { smokeT = lerp(0.20, 0.07, clamp01((k - 0.55) / 0.4)); v1.set(rng(-0.2, 0.2), 0.62, -1.0).applyMatrix4(player.object.matrixWorld); smokeOpt.vel = player.vel; ctx.fx?.smoke?.(v1, 1, clamp01((k - 0.45) * 1.9), smokeOpt); }
      if (k > 0.9) { fireT -= dt; if (!sooty) { sooty = true; soot(0.6); } if (fireT <= 0) { fireT = 0.07; v1.set(rng(-0.25, 0.25), 0.52, rng(-1.25, -0.85)).applyMatrix4(player.object.matrixWorld); ctx.fx?.fire?.(v1, 1.2, player.vel); } }
    } else sooty = false;
    void kmh;
  }
  const smokeOpt = { size: 1, life: 2.4, rise: 1.4, spread: 0.3, vel: null };
  function pivot(out, x, y, z, rx, ry, rz) { q1.setFromEuler(eu.set(rx, ry, rz)); m1.makeRotationFromQuaternion(q1).setPosition(x, y, z); m2.makeTranslation(-x, -y, -z); out.multiplyMatrices(m1, m2); }

  return { state, update, dent, drop, attach, star, shatter, off, hang };
}
