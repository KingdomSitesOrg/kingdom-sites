// Photo mode: the world holds still and the camera goes where you like, within
// reach of the rickshaw.

import * as THREE from 'three';
import { clamp, damp } from '../core/util.js';

export function createPhoto(ctx) {
  const { camera, player: P, terrain, phys, post, rig } = ctx, look = new THREE.Vector3(), V = { yaw: 0, pitch: 0.12, dist: 6, fov: 45, dx: 0, dy: 0.9, dz: 0, roll: 0 }, now = { ...V };
  let on = false, saved = null;
  return {
    get on() { return on; }, view: V,
    enter() { saved = { state: rig.state, fov: camera.fov, exposure: post.params.exposure, hour: ctx.atm.hour, cycle: ctx.atm.cycle }; on = true; rig.state = 'free'; Object.assign(V, { yaw: P.heading + 2.5, pitch: 0.1, dist: 5.6 * (camera.aspect < 1 ? 1.6 : 1), fov: 42, dx: 0, dy: 0.85, dz: 0, roll: 0 }); Object.assign(now, V); post.noBlur = true; post.params.speed = 0; ctx.atm.cycle = 0; },
    leave() { if (!on) return; on = false; post.noBlur = false; post.params.exposure = saved.exposure; if (ctx.atm.hour !== saved.hour) ctx.atm.setTime(saved.hour); ctx.atm.cycle = saved.cycle; rig.state = saved.state; camera.up.set(0, 1, 0); rig.snap(); },
    turn(dx, dy) { V.yaw -= dx; V.pitch = clamp(V.pitch + dy, -0.35, 1.45); },
    zoom(k) { V.dist = clamp(V.dist * k, 1.7, 45); },
    /** Slides the point looked at, in screen directions. */
    pan(dx, dy) { const k = V.dist * 0.9; V.dx = clamp(V.dx + Math.cos(V.yaw) * dx * k, -30, 30); V.dz = clamp(V.dz - Math.sin(V.yaw) * dx * k, -30, 30); V.dy = clamp(V.dy + dy * k, 0.1, 14); },
    set(k, v) { V[k] = v; },
    update(real) {
      if (!on) return; for (const k in now) now[k] = damp(now[k], V[k], 9, real);
      look.set(P.pos.x + now.dx, P.pos.y + now.dy, P.pos.z + now.dz); const c = Math.cos(now.pitch); let d = now.dist;
      const x = (r) => look.x + Math.sin(now.yaw) * c * r, z = (r) => look.z + Math.cos(now.yaw) * c * r;
      for (let i = 0; i < 12 && d > 1.6 && phys.blocked(look.x, look.z, x(d), z(d), look.y + Math.sin(now.pitch) * d); i++) d *= 0.86;
      camera.position.set(x(d), Math.max(look.y + Math.sin(now.pitch) * d, terrain.height(x(d), z(d)) + 0.22), z(d)); camera.up.set(0, 1, 0); camera.lookAt(look); camera.rotateZ(now.roll);
      if (Math.abs(camera.fov - now.fov) > 0.02) { camera.fov = now.fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld();
    },
  };
}
