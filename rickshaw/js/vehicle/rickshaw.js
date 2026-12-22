// The hero: puts the rickshaw together, moves its parts, lights its lamps, runs
// the little display on the handlebar and seats the driver and the passenger.

import * as THREE from 'three';
import { clamp, clamp01, damp, lerp, makeRng } from '../core/util.js';
import { createArt } from './rickshaw-art.js';
import { createMaterials, LAMP } from './rickshaw-materials.js';
import { buildBody, AXIS } from './rickshaw-body.js';
import { buildFigure, Rider, BONE } from './rickshaw-people.js';
import { createDamage } from './damage.js';
import { makeRivals } from './rickshaw-rival.js';

const FIRST = { body: '#127652', trim: '#d8a531', art: 'river' };

export async function create(ctx) {
  const { player, atm, rig, events, q } = ctx, breathe = () => new Promise((r) => setTimeout(r, 0));
  const style = { ...FIRST }, art = createArt(ctx, style), mats = createMaterials(ctx, art), { U } = mats;
  U.uBodyCol.value.set(style.body);
  await breathe();
  const shape = buildBody(ctx, art);
  await breathe();

  const group = new THREE.Group(); group.name = 'rickshaw'; group.matrixAutoUpdate = false; player.object.add(group);
  const part = {}, add = (name, geo, mat, cast = true, order = 0) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.matrixAutoUpdate = false; m.castShadow = cast; m.receiveShadow = true; m.renderOrder = order; if (geo.boundingSphere) geo.boundingSphere.radius += 0.12; group.add(m); part[name] = m; return m; };
  const small = !q.mobile;
  add('body', shape.body, mats.hull); add('panelL', shape.panelL, mats.hull); add('panelR', shape.panelR, mats.hull); add('canopy', shape.canopy, mats.cloth); add('guard', shape.guard, mats.hull, small); add('bumper', shape.bumper, mats.hull, small);
  add('mirrorL', shape.mirrorL, mats.hull, small); add('mirrorR', shape.mirrorR, mats.hull, small); add('steer', shape.steer, mats.hull, small); add('fork', shape.fork, mats.hull, small); add('boot', shape.boot, mats.hull, false);
  add('wheelF', shape.wheelF, mats.hull); add('wheelL', shape.wheelL, mats.hull); add('wheelR', shape.wheelR, mats.hull); add('axle', shape.axle, mats.hull, false);
  add('lamps', shape.lamps, mats.lamps, false); add('podLamp', shape.podLamp, mats.lamps, false);
  add('glass', shape.glass, mats.glass, false, 12);
  add('window', shape.window, mats.glassMaterial(1.15), false, 11);

  // The flame: crossed sheets behind each pipe.
  { const pos = [], uv = [], ix = []; for (const x of [0.228, 0.296]) for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI, c = Math.cos(a) * 0.052, s = Math.sin(a) * 0.052, b = pos.length / 3, y = 0.295; pos.push(x - c, y - s, -1.40, x + c, y + s, -1.40, x + c, y + s + 0.05, -2.15, x - c, y - s + 0.05, -2.15); uv.push(0, 0, 1, 0, 1, 1, 0, 1); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); add('flame', g, mats.flame, false, 30).visible = false; part.flame.receiveShadow = false; }
  { const g = new THREE.PlaneGeometry(1.9, 3.5).rotateX(-Math.PI / 2); add('under', g, mats.under, false, 3).receiveShadow = false; }

  // ---------------------------------------------------------------- the display
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 240; const g2 = cv.getContext('2d'), dispTex = new THREE.CanvasTexture(cv); dispTex.colorSpace = THREE.SRGBColorSpace; dispTex.anisotropy = q.aniso || 4;
  const dispMat = new THREE.MeshBasicMaterial({ map: dispTex }); add('screen', shape.screen, dispMat, false);
  let shown = '', battery = 0.86;
  function drawDisplay(lights) {
    const v = Math.round(player.kmh), bo = Math.round(player.boost * 20), dm = Math.round((player.damage?.total || 0) * 10), key = `${v}|${bo}|${Math.round(battery * 40)}|${lights}|${dm}|${player.reverse}|${player.boosting}`;
    if (key === shown) return; shown = key;
    const c = g2, W = cv.width, H = cv.height; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#050a0c'; c.fillRect(0, 0, W, H);
    const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0c1f24'); gr.addColorStop(1, '#061013'); c.fillStyle = gr; c.fillRect(6, 6, W - 12, H - 12);
    // Speed arc in segments.
    for (let i = 0; i < 36; i++) { const a = Math.PI * (0.86 + (i / 35) * 1.28), on = v >= (i + 1) * 8; c.strokeStyle = on ? (i > 28 ? '#ff4f38' : i > 20 ? '#ffc23c' : '#5ff0d0') : '#17343a'; c.lineWidth = 11; c.beginPath(); c.arc(W * 0.42, H * 0.60, 104, a, a + 0.085); c.stroke(); }
    c.fillStyle = '#eafffb'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'italic 800 104px "Arial Narrow",Arial,"Liberation Sans",FreeSans,sans-serif'; c.fillText(player.reverse && v > 0 ? `-${v}` : String(v), W * 0.42, H * 0.60);
    c.font = '700 21px Arial,"Liberation Sans",sans-serif'; c.fillStyle = '#86c9c2'; c.fillText('km/h', W * 0.42, H * 0.86);
    // Battery on the right, boost bottle under it.
    const bx = W * 0.80, col = (x, y, w, h, k, a, b, label) => { c.strokeStyle = '#3c6f73'; c.lineWidth = 3; c.strokeRect(x, y, w, h); c.fillStyle = '#3c6f73'; c.fillRect(x + w * 0.3, y - 6, w * 0.4, 5); const n = 6; for (let i = 0; i < n; i++) if (k > i / n) { c.fillStyle = k < 0.2 ? '#ff4f38' : lerp(0, 1, i / n) > 0.6 ? b : a; c.fillRect(x + 4, y + h - 4 - ((i + 1) * (h - 6)) / n + 2, w - 8, (h - 6) / n - 3); } c.fillStyle = '#9fded6'; c.font = '700 17px Arial,sans-serif'; c.fillText(label, x + w / 2, y + h + 14); };
    col(bx, 30, 26, 74, battery, '#5ff0d0', '#5ff0d0', '72V'); col(bx + 36, 30, 26, 74, player.boost, '#46a8ff', '#9fd4ff', player.boosting ? 'GO' : 'গ্যাস');
    c.font = '700 26px Arial,sans-serif'; c.fillStyle = dm > 5 ? '#ff4f38' : dm > 2 ? '#ffc23c' : '#1d4044'; c.fillText('⚠', bx + 14, 152); c.fillStyle = lights ? '#5fb4ff' : '#1d4044'; c.beginPath(); c.arc(bx + 50, 152, 9, Math.PI / 2, -Math.PI / 2, true); c.fill(); c.fillRect(bx + 32, 144, 12, 3); c.fillRect(bx + 32, 151, 12, 3); c.fillRect(bx + 32, 158, 12, 3);
    c.fillStyle = '#86c9c2'; c.font = '700 22px FreeSans,"Noto Sans Bengali",sans-serif'; c.fillText(player.reverse ? 'পিছনে' : v > 0 ? 'চলছে' : 'তৈরি', bx + 30, 200);
    dispTex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- people
  const cabin = [[-0.57, 0.57, 1.66, 1.78, -1.28, 0.9, 0], [-0.46, 0.46, 0.38, 0.59, -0.35, -0.01, 0], [-0.5, 0.5, 0.31, 0.355, -1.25, 0.62, 0], [-0.5, 0.5, 0.36, 0.82, 0.97, 1.08, 0], [-0.14, 0.14, 0.7, 1.12, -0.24, -0.10, 0.25], [-0.5, 0.5, 0.4, 0.88, -1.292, -1.27, 0]];
  const manMat = mats.humanMaterial('#2c3742', '#b9b6a8'), man = (det) => buildFigure({ pose: 'drive', seed: 3, det, boxes: cabin }), driver = new Rider(man(q.mobile ? 0.56 : ctx.quality === 'ultra' ? 0.85 : 0.6), manMat, man(q.mobile ? 0.36 : 0.42));
  driver.mesh.name = 'driver'; group.add(driver.mesh);
  let rider = null, riderKey = '';
  const SARI = [['#8e2346', '#e0b44a', '#c89a2e'], ['#1f5c58', '#e7d9b0', '#b4372c'], ['#c4761d', '#f0e2b8', '#7c1f3a'], ['#3a3f86', '#e9c86a', '#a62f3a']], SHIRT = [['#8fa9bd', '#2c4a66'], ['#d2c9b1', '#7a5a3a'], ['#7f9c7a', '#28402b'], ['#b98f86', '#5b2a2a']], SKIN = ['#7a4c30', '#5f3a24', '#8a5a3a', '#6d4229'];
  /** Puts a passenger on the back bench ({ seed, female }) or takes him off (null). */
  function setPassenger(p) {
    const key = p ? `${p.seed || 1}|${!!p.female}` : ''; if (key === riderKey) return; riderKey = key;
    if (rider) { rider.dispose(); rider.mesh.material.dispose(); rider = null; }
    if (!p) return;
    const r = makeRng((p.seed || 1) * 31 + 7), pick = (a) => a[Math.floor(r() * a.length) % a.length], fe = !!p.female, c = pick(fe ? SARI : SHIRT);
    const from = [r() < 0.5 ? -0.17 : 0.17, 0.008, -0.775], skin = pick(SKIN), cloth = fe ? c[0] : pick(['#3b3f46', '#5b4630', '#2f4437']), fig = (det) => buildFigure({ pose: 'ride', female: fe, seed: (p.seed || 1) + 11, at: from, skin, shirt: fe ? c[2] : c[0], cloth, gamcha: false, det, boxes: cabin });
    rider = new Rider(fig(q.mobile ? 0.38 : 0.46), mats.humanMaterial(c[1], fe ? c[1] : '#c9c3ae'), fig(0.30)); rider.detail(wasNear); rider.mesh.name = 'passenger'; group.add(rider.mesh);
  }

  // ---------------------------------------------------------------- lights
  const spot = new THREE.SpotLight('#ffe9c4', 0, 75, 0.52, 0.75, 1.35); spot.position.set(0, 0.72, 1.15); spot.target.position.set(0, -0.35, 9); spot.castShadow = false; group.add(spot, spot.target);
  const halos = [ctx.lights.add({ x: 0, y: -50, z: 0, color: '#ffe4b8', power: 2.2, halo: 0.55, dynamic: true, noReal: true, off: true }), ctx.lights.add({ x: 0, y: -50, z: 0, color: '#ffe4b8', power: 2.2, halo: 0.55, dynamic: true, noReal: true, off: true }), ctx.lights.add({ x: 0, y: -50, z: 0, color: '#ff2a14', power: 0.8, halo: 0.22, dynamic: true, noReal: true, off: true }), ctx.lights.add({ x: 0, y: -50, z: 0, color: '#ff2a14', power: 0.8, halo: 0.22, dynamic: true, noReal: true, off: true })];
  const HP = [[0.335, 0.60, 1.24], [-0.335, 0.60, 1.24], [0.468, 0.70, -1.34], [-0.468, 0.70, -1.34]];
  let manual = null, wasNight = false;
  const api = {
    group, parts: part, materials: mats, lightsOn: false,
    /** body and trim are colours; art is river, peacock, flowers or plain. */
    setPaint(p) { Object.assign(style, p); art.paint(style); U.uBodyCol.value.set(style.body); },
    setLights(on) { manual = on; api.lightsOn = !!on; },
    setPassenger, buildRival: null, update,
  };
  events.on('action:lights', () => api.setLights(!api.lightsOn));

  const damage = createDamage(ctx, { group, part, mats, shape, api });
  api.damage = damage; api.buildRival = makeRivals(ctx, mats, art);

  // ---------------------------------------------------------------- per frame
  const M = new THREE.Matrix4(), N = new THREE.Matrix4(), QS = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), qi = new THREE.Quaternion(), eu = new THREE.Euler();
  const about = (out, p, quat) => { out.makeRotationFromQuaternion(quat); v2.copy(p).applyQuaternion(quat); return out.setPosition(p.x - v2.x, p.y - v2.y, p.z - v2.z); };
  let steer = 0, sway = 0, swayV = 0, nod = 0, nodV = 0, pv = 0, py = 0, dispT = 0, look = 0, slide = 0, flapY = 0, brakeL = 0, turnT = 0, roll = 0, idle = 0, lift = 0, wasNear = true;
  const Y0 = new THREE.Vector3(0, 0.27, -0.8);

  function dirt(dt) {
    const D = U.uDirt.value, s = player.surface, v = Math.abs(player.speed);
    if (player.inWater) { D.w = 0; D.z = damp(D.z, 1, 3, dt); D.x = damp(D.x, 0.10, 0.5, dt); D.y = damp(D.y, 0.0, 0.35, dt); return; }
    D.z = damp(D.z, 0, 0.05, dt);
    const go = Math.min(v, 40) * dt * 0.0012; // about a kilometre of dirt road to get properly dusty
    if (s && player.grounded) { D.x = Math.min(0.95, D.x + go * (s.dust ?? 0.2) * (1 - D.z)); if (s.type === 'field' || s.type === 'crop' || s.type === 'grass') D.y = Math.min(0.85, D.y + go * (s.type === 'grass' ? 0.5 : 1.8) * (1 + 3 * D.z)); else D.y = Math.max(0.03, D.y - go * 0.12); }
  }

  function update(dt) {
    const t = ctx.time.t, k = clamp01(player.kmh / 220), rough = player.grounded ? (player.surface?.rough || 0.2) * clamp01(player.kmh / 60) : 0, dm = damage.state;
    player.object.updateMatrixWorld?.(false); U.uV2W.value.copy(player.object.matrixWorld); U.uW2V.value.copy(U.uV2W.value).invert();

    // Bolts, cables and other small things only when seen from close by.
    const cp = ctx.camera.position, near = rig.inside || (cp.x - player.pos.x) ** 2 + (cp.y - player.pos.y - 0.9) ** 2 + (cp.z - player.pos.z) ** 2 < 10.5;
    if (near !== wasNear) { wasNear = near; for (const n in part) { const g = part[n].geometry; if (g.userData.coarse) g.setDrawRange(0, near ? Infinity : g.userData.coarse); } driver.detail(near); rider?.detail(near); }

    // Ground and road for the reflections.
    const el = Math.max(0, atm.sunDir.y), I = atm.sun.intensity * el / Math.PI, H = atm.uniforms.uHorizon.value, Z = atm.uniforms.uZenith.value, S = atm.sun.color; U.uLitG.value.setRGB(S.r * I + (H.r + Z.r) * 0.42, S.g * I + (H.g + Z.g) * 0.42, S.b * I + (H.b + Z.b) * 0.42);
    const r = player.road, R = U.uRoadV.value; if (r && r.road) { const nl = -r.tz * player.left.x + r.tx * player.left.z, tl = r.tx * player.left.x + r.tz * player.left.z, tf = r.tx * player.forward.x + r.tz * player.forward.z; R.set(damp(R.x, -r.lat * nl, 6, dt), r.road.hw, clamp(tl / (Math.abs(tf) < 0.2 ? 0.2 * Math.sign(tf || 1) : tf), -3, 3), damp(R.w, r.edge < 6 ? 1 : 0, 4, dt)); } else R.w = damp(R.w, 0, 4, dt);

    // Body: a loose shell on a stiff frame rattles; hits loosen it further.
    const rat = (rough * 0.0011 + k * k * 0.0009) * (1 + dm.loose * 4), vib = Math.sin(t * 71) * 0.6 + Math.sin(t * 113 + 1) * 0.4, vib2 = Math.sin(t * 83 + 2) * 0.6 + Math.sin(t * 131) * 0.4;
    group.matrix.makeRotationFromEuler(eu.set(vib2 * rat * 0.9, 0, vib * rat * 0.9)); // The drawn road lies a little above the physics ground (more so where roads cross); stand on what is drawn.
    lift = damp(lift, r?.road && r.edge < 0.3 && player.grounded ? 0.006 + r.road.priority * 0.006 : 0, 14, dt); group.matrix.setPosition(0, lift + vib * rat * 0.6, 0);

    // Steering, fork, shock.
    steer = damp(steer, player.steer, 14, dt); const ang = steer * lerp(0.52, 0.16, k) + dm.bent[0] * 0.10 * (player.damage.pull || 0) + Math.sin(t * 39) * (rough * 0.006 + dm.bent[0] * 0.05 * clamp01(player.kmh / 40));
    QS.setFromAxisAngle(AXIS.d, ang); about(M, AXIS.p, QS); part.steer.matrix.copy(M); part.screen.matrix.copy(M); part.podLamp.matrix.copy(M);
    const w = player.wheels, yF = clamp(w[0].y, -0.09, 0.09); slide = yF / AXIS.d.y; v1.copy(AXIS.d).multiplyScalar(slide); N.makeTranslation(v1.x, v1.y, v1.z).premultiply(M); part.fork.matrix.copy(N);
    { // Boot: bottom rides with the slider, top stays under the red cover.
      const L0 = 0.226, s = clamp((L0 - slide) / L0, 0.55, 1.45), B = shape.bootBase, a = AXIS.d; v2.set(B[0], B[1], B[2]);
      const e = part.boot.matrix.elements, q1 = s - 1; // I + (s-1) d dT about the base, then slide
      e[0] = 1 + q1 * a.x * a.x; e[1] = q1 * a.y * a.x; e[2] = q1 * a.z * a.x; e[3] = 0; e[4] = q1 * a.x * a.y; e[5] = 1 + q1 * a.y * a.y; e[6] = q1 * a.z * a.y; e[7] = 0; e[8] = q1 * a.x * a.z; e[9] = q1 * a.y * a.z; e[10] = 1 + q1 * a.z * a.z; e[11] = 0; e[15] = 1;
      const bd = v2.dot(a) * -q1; e[12] = a.x * (bd + slide); e[13] = a.y * (bd + slide); e[14] = a.z * (bd + slide); part.boot.matrix.premultiply(M); }
    const spinM = (m, x, y, z, i, side) => { const bent = dm.bent[i], a = w[i].spin; m.makeRotationX(a); if (bent > 0.01) { N.makeRotationFromEuler(eu.set(0, Math.cos(a) * bent * 0.13, Math.sin(a) * bent * 0.13)); m.premultiply(N); N.makeRotationZ(side * bent * 0.20); m.premultiply(N); } m.setPosition(x, y + Math.sin(a * 1) * bent * 0.012 - bent * 0.02, z); };
    spinM(part.wheelF.matrix, 0, 0.27 + yF, 1.02 + AXIS.d.z * slide, 0, player.damage.pull || 1); part.wheelF.matrix.premultiply(M);
    const yl = clamp(w[1].y, -0.10, 0.075), yr = clamp(w[2].y, -0.10, 0.075), tilt = Math.atan2(yl - yr, 1); spinM(part.wheelL.matrix, 0.5, 0.27 + yl, -0.8, 1, -1); spinM(part.wheelR.matrix, -0.5, 0.27 + yr, -0.8, 2, 1);
    part.axle.matrix.makeRotationZ(tilt); v1.copy(Y0); part.axle.matrix.setPosition(Math.sin(tilt) * 0.27, 0.27 + (yl + yr) / 2 - Math.cos(tilt) * 0.27, 0);

    // Canopy cloth and what hangs from it.
    const F = U.uFlap.value, wind = clamp01(player.kmh / 170); F.x = damp(F.x, 0.05 + wind + dm.tear * 0.5 * clamp01(player.kmh / 40), 4, dt); F.y = clamp(-sway * 0.10, -0.03, 0.03); flapY = damp(flapY, clamp(-nod * 0.02, -0.02, 0.02), 8, dt); F.z = flapY;

    // Lamps.
    const night = atm.night > 0.25; if (night !== wasNight) { wasNight = night; if (manual === null || manual !== night) { manual = null; } }
    api.lightsOn = manual === null ? night : manual; const on = api.lightsOn ? 1 : 0, L = U.uLamp.value, ex = 1.5 / Math.max(0.3, atm.exposure), flick = dm.flicker;
    brakeL = damp(brakeL, player.brake > 0.05 && !player.reverse ? 1 : 0, 22, dt); turnT += dt; const blink = (turnT * 1.5) % 1 < 0.5 ? 1 : 0, tl = steer > 0.55 && player.kmh < 45 ? blink : 0, tr = steer < -0.55 && player.kmh < 45 ? blink : 0, haz = player.wrecked ? blink : 0;
    L[LAMP.headL].x = on * ex * 1.6 * flick; L[LAMP.headR].x = on * ex * 1.6; L[LAMP.pod].x = on * ex * 1.2 * flick; L[LAMP.fog].x = on * ex; L[LAMP.tail].x = (on * 0.55) * ex; L[LAMP.brake].x = (brakeL * 2.2 + on * 0.15) * ex; L[LAMP.turnL].x = Math.max(tl, haz) * ex * 2; L[LAMP.turnR].x = Math.max(tr, haz) * ex * 2;
    const live = (1 - L[LAMP.headL].y) * 0.42 * flick + (1 - L[LAMP.headR].y) * 0.42 + (1 - L[LAMP.pod].y) * 0.16 * flick; spot.intensity = on * 150 * live * (0.12 + 0.88 * atm.night); spot.position.x = ((L[LAMP.headR].y - L[LAMP.headL].y) * 0.3) || 0;
    const M4 = player.object.matrixWorld; for (let i = 0; i < 4; i++) { const h = halos[i], P = HP[i]; h.off = !on || (i === 0 && L[LAMP.headL].y > 0.5) || (i === 1 && L[LAMP.headR].y > 0.5) || (i > 1 && L[LAMP.tail].y > 0.5) || rig.inside; if (h.off) continue; v1.set(P[0], P[1], P[2]).applyMatrix4(M4); h.x = v1.x; h.y = v1.y; h.z = v1.z; const c = ctx.camera.position; const face = ((c.x - v1.x) * player.forward.x + (c.z - v1.z) * player.forward.z) / Math.max(0.5, Math.hypot(c.x - v1.x, c.z - v1.z)); if ((i < 2 ? face : -face) < 0.05) h.off = true; }

    { const n = Math.max(0, atm.night - 0.1) * ex, a = 0.030 * n * (0.8 + 0.2 * flick), b = on * 0.16 * n; U.uGlowA.value.setRGB(a * 0.55, a * 1.0, a * 0.95); U.uGlowB.value.setRGB(b * 1.0, b * 0.72, b * 0.40); }

    // Boost flame.
    const fk = mats.flame.uniforms.uK; fk.value = damp(fk.value, player.boosting ? 1 : 0, player.boosting ? 14 : 9, dt); part.flame.visible = fk.value > 0.02;
    mats.under.uniforms.uK.value = player.grounded ? 0.85 : clamp01(0.85 - player.air * 2); part.under.matrix.makeTranslation(0, 0.016, 0);

    // Display about twelve times a second.
    dispT -= dt; if (dispT <= 0) { dispT = 1 / 12; battery = clamp(battery - Math.abs(player.speed) * 2.2e-7 + (player.kmh < 1 ? 1e-5 : 0), 0.12, 1); drawDisplay(on); const e = lerp(1.15, 0.42, atm.night) * (H.r + H.g + H.b) / 3 * lerp(1, 4, atm.night); dispMat.color.setScalar(clamp(e, 0.18, 3) * (dm.flicker < 0.5 ? 0.25 : 1)); }

    // Driver and passenger: springs for the upper body, a glance into the bend.
    const acc = clamp((player.speed - pv) / Math.max(dt, 1e-3), -30, 30), ay = clamp((player.vel.y - py) / Math.max(dt, 1e-3), -40, 40), lat = clamp(player.body.ang.dot(player.up) * player.speed, -16, 16); pv = player.speed; py = player.vel.y; idle += dt;
    const h = Math.min(dt, 0.033); swayV += (-lat * 1.1 - sway * 60 - swayV * 9) * h; sway += swayV * h; nodV += (-acc * 0.9 - ay * 0.7 - nod * 110 - nodV * 12) * h; nod += nodV * h; roll = damp(roll, clamp(steer, -1, 1), 7, dt); look = damp(look, clamp(steer * 0.55 + (ctx.input.lookBack ? 0.6 : 0), -0.75, 0.75), 5, dt);
    const Bo = driver.bones, J = driver.fig.joints, lean = -roll * 0.10 * (0.4 + k) + clamp(sway * 0.35, -0.08, 0.08), breath = Math.sin(idle * 1.7) * 0.006;
    Bo[BONE.root].matrix.makeTranslation(0, clamp(nod * 0.06, -0.02, 0.02), 0); driver.turn(BONE.spine, BONE.root, J.waist, clamp(-nod * 0.12, -0.10, 0.10) + k * 0.07, -steer * 0.05, lean * 0.5); driver.turn(BONE.chest, BONE.spine, J.chest, breath + k * 0.05, -steer * 0.05, lean * 0.6);
    driver.turn(BONE.head, BONE.chest, J.neck, clamp(nod * 0.14, -0.12, 0.12) - k * 0.09 + Math.sin(idle * 0.7) * 0.015, look + Math.sin(idle * 0.43) * 0.05 * (1 - k), -lean * 0.9);
    for (const s of ['L', 'R']) { v1.copy(driver.fig.arms[s].W).applyMatrix4(M); driver.arm(s, v1, QS); }
    driver.hideTop = rig.inside && rig.mode === 'hud';
    if (rider) {
      const J2 = rider.fig.joints; rider.bones[BONE.root].matrix.makeTranslation(0, clamp(nod * 0.09, -0.03, 0.035), 0); rider.turn(BONE.spine, BONE.root, J2.waist, clamp(-nod * 0.20, -0.16, 0.16), 0, clamp(sway * 0.5, -0.14, 0.14)); rider.turn(BONE.chest, BONE.spine, J2.chest, breath, 0, clamp(sway * 0.5, -0.14, 0.14));
      rider.turn(BONE.head, BONE.chest, J2.neck, clamp(nod * 0.25, -0.2, 0.2), Math.sin(idle * 0.31) * 0.35 + look * 0.3, clamp(-sway * 0.7, -0.18, 0.18)); qi.identity(); for (const s of ['L', 'R']) { v1.copy(rider.fig.arms[s].W).applyMatrix4(rider.bones[BONE.root].matrix); rider.arm(s, v1, qi); }
    }
    dirt(dt); damage.update(dt, sway, acc, vib);
  }
  update(1 / 60);
  return api;
}
