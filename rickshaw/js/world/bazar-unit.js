// A unit is one thing in the bazar that can be shown, hidden or smashed on its
// own: a shop shell, the display in front of it, a haat stall, a pole.
// It has up to five layers:
//   S  solid shell, always drawn        D  solid detail, drawn when near
//   F  plain stand-ins, drawn when far  T  cloth and thin things
//   X  see-through: glass, litter, lamp pools

import { Kit, kitGeometry, rgb } from './bazar-kit.js';
import { DECAL, decalUV } from './bazar-mat.js';
import { heap } from './bazar-goods.js';
import { clamp01, makeRng, smooth } from '../core/util.js';

export const LAMP = { bulb: [1, 0.60, 0.26], warm: [1, 0.72, 0.42], tube: [0.78, 0.96, 1], white: [0.95, 0.97, 1], red: [1, 0.25, 0.15] };
const HEX = { bulb: '#ffc078', warm: '#ffd8a0', tube: '#dcf4ff', white: '#f6f8ff', red: '#ff8060' };

export class Unit {
  constructor(ctx, G, signs) {
    this.ctx = ctx; this.G = G; this.signs = signs;
    this.S = new Kit(16384); this.D = new Kit(16384); this.T = new Kit(4096); this.X = new Kit(1024);
    this.F = new Kit(8192); this.F.lod = 0.45;
    this.kits = [this.S, this.D, this.F, this.T, this.X];
    // Ready-made models go to the near layer, their plain twins to the far one.
    const { S, D, F } = this;
    S.stamp = (T, x, y, z, ry = 0, s = 1, tint = null, rx = 0, rz = 0) => { D.borrow(S, () => D.stamp(T, x, y, z, ry, s, tint, rx, rz)); if (T.far && (S.ao > 0.5 || T.far.ni < 100)) F.borrow(S, () => F.stamp(T.far, x, y, z, ry, s, tint, rx, rz)); return S; };
  }
  start(x, y, z, rot, seed, near = 1) {
    this.x = x; this.y = y; this.z = z; this.rot = rot; this.near = near; this.rng = makeRng(seed);
    this.piles = []; this.lamps = []; this.colliders = []; this.bodies = []; this.break = null; this.room = null; this.awn = null; this.loose = []; this.thrown = [];
    for (const k of this.kits) { k.reset(); k.at(x, y, z, rot); }
    return this;
  }
  at(...a) { for (const k of this.kits) k.at(...a); return this; }
  end() { for (const k of this.kits) k.end(); return this; }
  /** Draws something twice in the current frame: full for the near layer, plain for the far one. fn(kit, far). */
  both(fn) { const { S, D, F } = this; D.uo = F.uo = S.uo; D.vo = F.vo = S.vo; D.borrow(S, () => fn(D, false)); F.borrow(S, () => fn(F, true)); return this; }
  /** Between inside(true) and inside(false) shapes are shaded as part of the room. */
  inside(on) { this.S.ao = this.D.ao = this.F.ao = this.T.ao = on ? 0.004 : 1; return this; }
  /** Local point in the current frame -> world. */
  world(x, y, z) { const m = this.S.M; return [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]]; }
  pile(shape, type, mats, cols, x, y, z) { if (!mats.length) return; const p = this.world(x, y, z); this.piles.push({ shape, type, mats, cols, x: p[0], y: p[1], z: p[2], inside: this.S.ao < 0.5 }); if (!this.thrown.includes(type)) this.thrown.push(type); }
  heap(type, shape, x, y, z, r, h, rz) { heap(this, type, shape, x, y, z, r, h, rz); return this; }
  /** A lamp: lights the unit after dark, shows a glowing bulb and gets a halo. Position in the current frame. */
  lamp(x, y, z, kind = 'bulb', power = 1, { halo = true, wire = 0, tube = 0 } = {}) {
    const p = this.world(x, y, z), S = this.S, g = S.glow, inside = S.ao < 0.5;
    this.lamps.push({ x: p[0], y: p[1], z: p[2], c: LAMP[kind], hex: HEX[kind], p: power, halo, inside });
    if (wire) { this.D.m('cable', '#1a1816'); this.D.bar(x, y + 0.06, z, x, y + wire, z, 0.006, 3, 0.006, false); }
    S.m('flat', '#fff'); const c = LAMP[kind]; S.m('flat', [c[0], c[1], c[2]]); S.glow = 1;
    if (tube) S.box(x, y, z, tube, 0.028, 0.028); else { S.ball(x, y, z, 0.034, 6, 4, 1, 1.25, 1); }
    S.glow = g;
    if (!tube) { this.D.m('flat', '#2a2420'); this.D.cyl(x, y + 0.035, z, 0.016, 0.02, 0.045, 5); }
    return this;
  }
  /** Flat picture on the ground (litter, stains), following the slope. Local position in the root frame. */
  decal(id, x, z, w, d, rot = 0, tint = '#fff', alpha = 1, wet = 0) {
    const { X } = this, uv = decalUV(DECAL[id]), c = Math.cos(rot), s = Math.sin(rot), t = this.ctx.terrain;
    const P = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]].map(([a, b]) => { const p = this.world(x + a * c + b * s, 0, z - a * s + b * c); return [p[0], t.height(p[0], p[2]) + 0.055, p[2]]; });
    X.stack.push(X.M.slice()); X.identity();
    const v = rgb(tint); X.m('flat', v); X.c3 = Math.round(alpha * 255); X.L = id === 'pool' ? 3 : wet ? 1 : 0;
    X.quad(...P[0], ...P[1], ...P[2], ...P[3], ...uv);
    X.end();
    return this;
  }
  /** Pane of glass facing +z in the current frame. */
  pane(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) { const X = this.X; X.m('flat', '#e8f2f4'); X.L = 2; X.quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, 0.5, 0.5, 0.51, 0.51); return this; }
  /** Solid obstacle in the unit's root frame. */
  solid(x, z, hx, hz, y1, mat, extra = {}) { this.colliders.push({ x, z, hx, hz, y1, mat, ...extra }); return this; }

  /** Works out shading and lamp light, then hands over compact arrays. near = the detail layer, otherwise everything else. */
  finish(near) {
    const lamps = this.lamps, room = this.room, awn = this.awn, c = Math.cos(this.rot), s = Math.sin(this.rot);
    for (const k of near ? [this.D] : [this.S, this.F, this.T]) {
      const { pos, nor, fx, lit } = k;
      for (let i = 0, n = k.n; i < n; i++) {
        const X = pos[i * 3], Y = pos[i * 3 + 1], Z = pos[i * 3 + 2], dx = X - this.x, dz = Z - this.z, x = dx * c - dz * s, z = dx * s + dz * c, y = Y - this.y, i4 = i * 4;
        const nx = nor[i4] / 127, ny = nor[i4 + 1] / 127, nz = nor[i4 + 2] / 127, ins = fx[i4 + 1] < 60; let o;
        if (ins && room) {
          const t = clamp01((room.z1 - z) / room.fade), up = clamp01((y - room.y0) / (room.y1 - room.y0)), nzl = nx * s + nz * c;
          o = 0.80 - 0.70 * Math.pow(t, 0.75); o *= 1 - 0.5 * up * up * up; if (nzl < -0.3) o *= 0.55; if (ny < -0.5) o *= 0.6;
        } else {
          o = fx[i4 + 1] / 255;
          if (awn && x > awn.x0 && x < awn.x1 && z > awn.z0 && z < awn.z1 && y < awn.y) o *= 1 - 0.5 * Math.pow(clamp01((awn.z1 - z) / (awn.z1 - awn.z0)), 0.6);
          if (ny < -0.5) o *= 0.55;
          o *= 0.70 + 0.30 * smooth(0, 0.4, y);
        }
        fx[i4 + 1] = Math.max(4, o * 255);
        let r = 0, g = 0, b = 0;
        for (let l = 0; l < lamps.length; l++) {
          const L = lamps[l], ex = L.x - X, ey = L.y - Y, ez = L.z - Z, d2 = ex * ex + ey * ey + ez * ez, d = Math.sqrt(d2) || 1;
          let e = (ex * nx + ey * ny + ez * nz) / d; if (k === this.T) e = 0.35 + 0.65 * Math.abs(e); e = (e + 0.18) / 1.18; if (e <= 0) continue;
          let q = L.p * e / (0.35 + d2);
          if (room && ins !== L.inside) q *= L.inside ? (z > room.z1 - 0.05 ? 0.55 : 0) : clamp01((z - room.z1 + 2.2) / 2.2) * 0.6;
          r += L.c[0] * q; g += L.c[1] * q; b += L.c[2] * q;
        }
        if (lamps.length) { const m = Math.max(r, g, b), sc = 1 / (1 + 0.8 * m); // things right under a bulb do not burn out
          lit[i4] = r * sc * 255; lit[i4 + 1] = g * sc * 255; lit[i4 + 2] = b * sc * 255; }
      }
    }
    if (near) for (const p of this.piles) { let r = 0, g = 0, b = 0; for (const L of lamps) { const d2 = (L.x - p.x) ** 2 + (L.y - p.y) ** 2 + (L.z - p.z) ** 2, q = L.p * 0.6 / (0.35 + d2); r += L.c[0] * q; g += L.c[1] * q; b += L.c[2] * q; } const sc = 1 / (1 + 0.8 * Math.max(r, g, b)); p.lit = [r * sc, g * sc, b * sc]; }
    const pack = (k) => (k.n ? { geo: kitGeometry(k.n, k.ni, k), n: k.n, ni: k.ni } : null);
    return { kind: this.kind, x: this.x, y: this.y, z: this.z, rot: this.rot, near: this.near, S: near ? null : pack(this.S), D: near ? pack(this.D) : null, F: near ? null : pack(this.F), T: near ? null : pack(this.T), X: near ? null : pack(this.X), piles: this.piles, lamps, colliders: this.colliders, bodies: this.bodies, break: this.break, loose: this.loose, thrown: this.thrown };
  }
}
