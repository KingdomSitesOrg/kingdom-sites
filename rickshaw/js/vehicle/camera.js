// Cameras: chase (near, far), the driver's HUD view, your seat from the video,
// and a slow cinematic orbit for menus and photo mode.

import * as THREE from 'three';
import { clamp, clamp01, damp, lerp, smooth, TAU } from '../core/util.js';
import { SPEC } from './physics.js';

export const CAMERAS = [
  { id: 'chase', label: 'Chase' }, { id: 'far', label: 'Chase far' }, { id: 'hud', label: 'Driver HUD' }, { id: 'seat', label: 'Your seat' }, { id: 'bumper', label: 'Bumper' },
];

export function createCameraRig(ctx) {
  const { camera, player: p, terrain, phys, input, events, post } = ctx;
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), t = new THREE.Vector3(), t2 = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  let yaw = 0, shake = 0, fov = 64, bob = 0, sway = 0, bobV = 0, lift = 0, orbit = 0, lookX = 0, lookY = 0, prevVy = 0, snap = true, dist = 5;
  const rig = {
    mode: 'chase', list: CAMERAS,
    /** 'drive' follows the mode; 'orbit' circles the rickshaw (menus); 'free' leaves the camera to someone else. */
    state: 'drive', orbitRadius: 5.4, orbitHeight: 1.5, orbitSpeed: 0.12, orbitTarget: 0.85,
    get inside() { return rig.state === 'drive' && (rig.mode === 'hud' || rig.mode === 'seat'); },
    set(mode) { if (CAMERAS.some((c) => c.id === mode)) { rig.mode = mode; snap = true; post.cut(); events.emit('camera', { mode }); } },
    next() { const i = CAMERAS.findIndex((c) => c.id === rig.mode); rig.set(CAMERAS[(i + 1) % CAMERAS.length].id); },
    shake(a) { shake = Math.min(1.4, shake + a); },
    snap() { snap = true; post.cut(); },
    update(dt) {
      const sp = Math.max(0, p.speed), k = clamp01(p.kmh / 260), time = ctx.time.t;
      lookX = damp(lookX, input.lookX, 8, dt); lookY = damp(lookY, input.lookY, 8, dt);
      shake = damp(shake, 0, 4.5, dt);
      const rough = p.grounded ? p.surface.rough * clamp01(p.kmh / 90) * 0.35 : 0;
      const sh = (shake + rough * 0.25 + k * k * 0.10 + (p.boosting ? 0.12 : 0));
      const n = (s) => Math.sin(time * 31 * s + s * 9) * 0.6 + Math.sin(time * 47 * s + s * 3) * 0.4;
      let targetFov = 60;
      if (rig.state === 'free') return;
      if (rig.state === 'orbit') {
        orbit += dt * rig.orbitSpeed;
        const r = rig.orbitRadius;
        pos.set(p.pos.x + Math.sin(orbit) * r, 0, p.pos.z + Math.cos(orbit) * r);
        pos.y = Math.max(p.pos.y + rig.orbitHeight + Math.sin(orbit * 0.7) * 0.25, terrain.height(pos.x, pos.z) + 0.5);
        look.copy(p.pos); look.y += rig.orbitTarget;
        camera.position.copy(pos); camera.up.set(0, 1, 0); camera.lookAt(look); targetFov = 42; post.params.mbStart = 60;
      } else if (rig.inside || rig.mode === 'bumper') {
        // Rigid to the body, with the head lagging a little behind the bumps.
        const eye = rig.mode === 'hud' ? SPEC.driverEye : rig.mode === 'seat' ? SPEC.seatEye : [0, 0.62, 1.5];
        const vy = p.vel.y, ay = clamp((vy - prevVy) / Math.max(dt, 1e-3), -40, 40); prevVy = vy;
        bobV += (-ay * 0.012 - bob * 90 - bobV * 9) * dt; bob = clamp(bob + bobV * dt, -0.05, 0.05);
        const latA = clamp((p.body.ang.dot(p.up) * sp) / 14, -1, 1); sway = damp(sway, latA, 5, dt);
        t.set(eye[0] + sway * 0.05, eye[1] + bob, eye[2]).applyQuaternion(p.quat); pos.copy(p.pos).add(t);
        const back = input.lookBack ? Math.PI : 0;
        const baseYaw = rig.mode === 'seat' ? 0.10 : 0, basePitch = rig.mode === 'bumper' ? 0 : -0.07;
        e.set(-(basePitch - lookY * 0.8) + n(1.3) * sh * 0.006, Math.PI + baseYaw - lookX * 1.9 + back + p.steer * 0.28 * (1 - k * 0.5) + n(1.1) * sh * 0.005, -sway * 0.035 + n(0.8) * sh * 0.006, 'YXZ');
        // Camera looks down its own -Z; vehicle forward is +Z, hence the half turn.
        e.x = basePitch - lookY * 0.8 + n(1.3) * sh * 0.006; q.setFromEuler(e);
        camera.quaternion.copy(p.quat).multiply(q); camera.position.copy(pos);
        targetFov = (rig.mode === 'seat' ? 54 : 70) + k * 14 + (p.boosting ? 5 : 0); post.params.mbStart = rig.mode === 'bumper' ? 1.2 : 2.4;
      } else {
        const far = rig.mode === 'far', head = Math.atan2(p.vel.x, p.vel.z), face = p.heading;
        // Follow the direction of travel more than the nose, so slides look like slides.
        const mix = sp > 5 && p.up.y > 0.3 ? 0.62 : 0;
        let want = face + wrap(head - face) * mix; if (p.speed < -2 && Math.abs(p.speed) < 14) want = face;
        want += lookX * 2.6 + (input.lookBack ? Math.PI : 0);
        if (snap) { yaw = want; lift = 0; }
        yaw += wrap(want - yaw) * (1 - Math.exp(-(input.lookBack ? 30 : 5.4 + k * 3) * dt));
        const tall = clamp01((1.15 - camera.aspect) / 0.6); // upright phones see less to the sides: stand further back
        const D = (far ? 6.6 : 4.4) * (1 + tall * 0.34) + k * 1.5 + (p.boosting ? 0.5 : 0), Hh = (far ? 2.5 : 1.66) * (1 + tall * 0.22) + lookY * 1.6;
        dist = snap ? D : damp(dist, D, 4, dt);
        pos.set(p.pos.x - Math.sin(yaw) * dist, 0, p.pos.z - Math.cos(yaw) * dist);
        const baseY = snap ? p.pos.y : damp(camera.position.y - Hh - lift, p.pos.y, 12, dt);
        pos.y = clamp(baseY, p.pos.y - 1.2, p.pos.y + 0.9) + Hh;
        // Stay out of the ground and out of walls.
        const g = Math.max(terrain.height(pos.x, pos.z), terrain.height(lerp(pos.x, p.pos.x, 0.4), lerp(pos.z, p.pos.z, 0.4)));
        let need = Math.max(0, g + 0.55 - pos.y);
        if (phys.blocked(p.pos.x, p.pos.z, pos.x, pos.z, p.pos.y + 1.7)) { let f = 1; while (f > 0.35 && phys.blocked(p.pos.x, p.pos.z, lerp(p.pos.x, pos.x, f), lerp(p.pos.z, pos.z, f), p.pos.y + 1.7)) f -= 0.1; pos.x = lerp(p.pos.x, pos.x, f); pos.z = lerp(p.pos.z, pos.z, f); need += (1 - f) * 1.1; }
        lift = snap ? need : damp(lift, need, need > lift ? 14 : 3, dt); pos.y += need > 0 ? Math.max(0, need - lift) + 0 : 0;
        pos.y += Math.max(0, lift - Math.max(0, need - lift));
        pos.x += n(1) * sh * 0.05; pos.y += n(1.4) * sh * 0.045;
        look.set(p.pos.x + Math.sin(yaw) * (3 + k * 5), p.pos.y + (far ? 0.95 : 1.02) - k * 0.15, p.pos.z + Math.cos(yaw) * (3 + k * 5));
        camera.position.copy(pos); camera.up.set(0, 1, 0); camera.lookAt(look);
        camera.rotateZ(clamp(p.body.ang.dot(p.up) * sp * 0.0016, -0.06, 0.06) + n(0.9) * sh * 0.006);
        targetFov = 58 + smooth(0.1, 1, k) * 22 + (p.boosting ? 7 : 0); post.params.mbStart = dist + 1.6;
      }
      if (camera.aspect < 1) targetFov = Math.min(100, targetFov * (1 + (1 - camera.aspect) * 0.55)); // portrait phones
      fov = snap ? targetFov : damp(fov, targetFov, 5, dt);
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      camera.near = rig.inside ? 0.06 : 0.15;
      post.params.speed = rig.state === 'orbit' ? 0 : clamp01((p.kmh - 60) / 230) * (p.boosting ? 1.2 : 0.85);
      snap = false;
      camera.updateMatrixWorld();
    },
  };
  const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  events.on('impact', (i) => { if (i.player && i.speed > 0.8) rig.shake(clamp(i.speed * 0.11, 0, 1.2)); });
  events.on('land', (l) => rig.shake(clamp(l.air * 0.35, 0, 0.7)));
  events.on('teleport', () => rig.snap());
  events.on('action:camera', () => { if (rig.state === 'drive') rig.next(); });
  void t2;
  return rig;
}
