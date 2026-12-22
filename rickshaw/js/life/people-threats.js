// Moving vehicles as people and animals see them: where each one is heading,
// how wide a strip it will sweep, and how far ahead is worth worrying about.

/** True if something solid and more than knee high stands within r of a point. */
export function probeWall(phys, terrain, x, z, r) {
  let hit = false, g;
  phys.queryStatic(x, z, r, (c) => {
    if (hit || (c.r !== undefined && c.r < 0.05)) return;
    const dx = x - c.x, dz = z - c.z;
    if (c.r !== undefined) { if (dx * dx + dz * dz > (c.r + r) * (c.r + r)) return; } else { const lx = Math.max(0, Math.abs(dx * c.c - dz * c.s) - c.hx), lz = Math.max(0, Math.abs(dx * c.s + dz * c.c) - c.hz); if (lx * lx + lz * lz > r * r) return; }
    g ??= terrain.height(x, z); if (c.y1 > g + 0.35 && c.y0 < g + 1.6) hit = true;
  });
  return hit;
}

const MAX = 20;
export function createThreats(ctx) {
  const blank = () => ({ player: false, live: false, solid: false, x: 0, y: 0, z: 0, dx: 0, dz: 1, px: -1, pz: 0, v: 0, front: 1.4, back: 1.4, side: 0.6, look: 0, near: 0, ox: 0, oz: 0, was: null });
  const pool = Array.from({ length: MAX + 1 }, blank), list = [pool[0]]; pool[0].player = true; let pick = 0; const chosen = [];
  /** fx, fz = heading; hx, hz = half width and length. */
  function fill(T, x, y, z, vx, vz, fx, fz, hx, hz, dt, who) {
    const v = Math.hypot(vx, vz), l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; let dx = fx, dz = fz; if (v > 1.2) { dx = vx / v; dz = vz / v; }
    const c = Math.abs(dx * fx + dz * fz), s = Math.abs(dx * fz - dz * fx); T.v = Math.max(v, 0.6); T.dx = dx; T.dz = dz; T.px = -dz; T.pz = dx; T.side = hx * c + hz * s;
    // The strip covered this frame and the next: a fast rickshaw moves over a metre between pictures.
    const moved = T.was === who && who !== null ? Math.hypot(x - T.ox, z - T.oz) : 0, half = hz * c + hx * s; T.back = half + (moved < 12 ? moved : 0); T.front = half + v * Math.max(dt, 1 / 60) * 1.3; T.x = x; T.y = y; T.z = z; T.ox = x; T.oz = z; T.was = who; T.look = T.front + Math.max(5, v * 1.7); T.near = (Math.max(T.back, T.front) + T.side + 2) ** 2; T.solid = true; T.live = v > 0.9;
  }
  return {
    list, probeWall,
    reset() { for (const T of pool) T.was = null; },
    /** A made-up threat: something coming from (dx, dz) that people move away from along (px, pz). */
    make(dx, dz, px, pz) { const T = blank(); T.dx = dx; T.dz = dz; T.px = px; T.pz = pz; return T; },
    /** Nothing will pass this point within `time` seconds (for people about to cross). */
    clear(x, z, wide, time) { for (const T of list) { if (!T.solid) continue; const rx = x - T.x, rz = z - T.z, al = rx * T.dx + rz * T.dz, la = Math.abs(rx * T.px + rz * T.pz); if (la < wide && al > -3 && (al - T.front) / T.v < time && al < 90) return false; } return true; },
    update(dt) {
      const p = ctx.player, S = p.SPEC || p.spec; fill(pool[0], p.pos.x, p.pos.y, p.pos.z, p.vel.x, p.vel.z, p.forward.x, p.forward.z, (S?.width ?? 1.14) / 2, (S?.length ?? 2.75) / 2, dt, p);
      if ((pick -= dt) <= 0) { // the nearest few of the traffic and of rival riders
        pick = 0.25; const f = ctx.focus || p.pos, far = (c) => Math.hypot(c.pos.x - f.x, c.pos.z - f.z); chosen.length = 0;
        for (const c of ctx.traffic?.vehicles || []) if (c.pos && far(c) < 75) chosen.push(c);
        for (const b of ctx.phys.awake || []) if (b.tag === 'rival' && far(b) < 75) chosen.push(b);
        chosen.sort((a, b) => far(a) - far(b)); if (chosen.length > MAX) chosen.length = MAX;
      }
      list.length = 1;
      for (let i = 0; i < chosen.length; i++) { const c = chosen[i], b = c.body || c; if (!c.pos || b.removed) continue; const T = pool[i + 1]; let fx = 0, fz = 1; const Q = b.quat; if (Q) { fx = 2 * (Q.x * Q.z + Q.w * Q.y); fz = 1 - 2 * (Q.x * Q.x + Q.y * Q.y); } else if (c.vel) { fx = c.vel.x; fz = c.vel.z || 1e-6; } fill(T, c.pos.x, c.pos.y, c.pos.z, c.vel?.x || 0, c.vel?.z || 0, fx, fz, b.hx || (c.len || 3) * 0.22, b.hz || (c.len || 3) / 2, dt, c); list.push(T); }
    },
  };
}
