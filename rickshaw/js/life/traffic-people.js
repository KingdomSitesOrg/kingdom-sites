// Posed people for vehicles: drivers, riders, passengers, roof travellers.
// A pose is given by where the hips, hands and feet are; elbows and knees are
// solved. Everything is lofted, so silhouettes stay soft at a few metres.

import { MAT, SLOT, PART, CODE, PEDAL, ik, lerp3 } from './traffic-build.js';
import { ART } from './traffic-atlas.js';

const HAIR = ['#14100d', '#1a1410', '#0f0d0c', '#6e6a64'];

function head(b, lod, n, o) {
  // n = base of the neck. Local origin at the head's centre.
  const s = 0.93, cx = n[0], cy = n[1] + 0.152, cz = n[2] + 0.022, sk = o.skin ?? SLOT.skin, hair = HAIR[o.hairTone ?? 0];
  b.part(PART.head, n[0], n[1], n[2], o.look ?? 0.25, () => b.at(cx, cy, cz, () => {
    if (lod === 2) {
      b.use(MAT.skin, '#ffffff', { slot: sk }); b.ball(0, 0, 0.004, 0.068, 0.115, 0.082, 5, 4);
      b.use(o.hat === 'scarf' ? MAT.cloth : MAT.hair, o.hat === 'cap' ? '#e9e6dc' : o.hat === 'helmet' ? '#a02a22' : hair, o.hat === 'scarf' ? { slot: SLOT.sari } : undefined); b.ball(0, 0.036, -0.022, 0.078, 0.092, 0.09, 5, 4);
      return;
    }
    // Rings from chin to crown: y, half width, depth to the front, depth to the back.
    const R = [[-0.13, 0.046, 0.030, 0.052], [-0.118, 0.040, 0.074, 0.05], [-0.09, 0.056, 0.085, 0.062], [-0.05, 0.067, 0.088, 0.078], [-0.012, 0.073, 0.088, 0.09], [0.03, 0.076, 0.087, 0.098], [0.075, 0.072, 0.078, 0.094], [0.108, 0.054, 0.055, 0.072], [0.128, 0.006, 0.006, 0.01]];
    const nu = lod ? 8 : 14, nv = lod ? 5 : 8, L = R.length - 1;
    const at = (v) => { const f = v * L, i = Math.min(L - 1, Math.floor(f)), t = f - i; return R[i].map((q, k) => q + (R[i + 1][k] - q) * t); };
    const pt = (a, v, g = 0) => { const [y, w, fr, bk] = at(v), c = Math.cos(a), si = Math.sin(a); let z = c > 0 ? c * (fr + g) : c * (bk + g); if (g === 0.0012 && y > -0.075 && y < 0.012) z += Math.abs(a) < 0.1 ? (y < -0.03 ? 0.022 : 0.012) : Math.abs(a) < 0.32 && y < -0.03 ? 0.004 : 0; return [si * (w + g), y + (v > 0.95 ? g : 0), z]; };
    // Skull and face patch are two sheets: shade both as one smooth form, or the join shows.
    const vert = b.vert; let relief = 0;
    b.vert = (x, y, z, nx, ny, nz, ...uv) => { const k = relief * Math.max(0, 1 - Math.abs(x) / 0.055) * Math.max(0, 1 - Math.abs(y + 0.03) / 0.075); let ex = x / 0.0056, ey = y / 0.0165, ez = z / 0.0081; const l = Math.hypot(ex, ey, ez) || 1; ex = ex / l + (nx - ex / l) * k; ey = ey / l + (ny - ey / l) * k; ez = ez / l + (nz - ez / l) * k; const q = Math.hypot(ex, ey, ez) || 1; return vert.call(b, x, y, z, ex / q, ey / q, ez / q, ...uv); };
    b.use(MAT.skin, '#ffffff', { slot: sk });
    b.grid(nu, nv, (u, v) => { const a = (u - 0.5) * Math.PI * 2; return pt(a, v, Math.abs(a) < 1.0 && v > 0.17 && v < 0.78 ? -0.012 : 0); }, { closed: true }); // sunk where the face goes
    // Face painted on a patch that hugs the front.
    b.use(MAT.skin, '#ffffff', { slot: sk, cell: `face${o.face ?? 0}` });
    relief = 0.8; b.grid(lod ? 4 : 8, lod ? 3 : 7, (u, v) => { const p = pt((u - 0.5) * 2.3, 0.10 + v * 0.74, 0.0012); return p; });
    delete b.vert;
    if (!lod) for (const d of [-1, 1]) { b.use(MAT.skin, '#ffffff', { slot: sk }); b.ball(d * 0.077, -0.012, -0.008, 0.011, 0.028, 0.018, 5, 4); }
    const hat = o.hat;
    if (hat === 'scarf') {
      b.use(MAT.cloth, '#ffffff', { slot: o.scarfSlot ?? SLOT.sari, cell: 'print' });
      b.grid(lod ? 7 : 12, lod ? 4 : 7, (u, v) => { const a = Math.PI + (u - 0.5) * 4.5, y = -0.27 + v * 0.415, k = Math.min(1, (0.145 - y) / 0.10), r = Math.sqrt(Math.max(0, 1 - (1 - k) ** 2)), fl = Math.max(0, (-0.06 - y) / 0.21); return [Math.sin(a) * (0.09 * r + fl * 0.085), y, Math.cos(a) * (0.108 * r + fl * 0.05) - 0.004]; }, { two: true });
      return;
    }
    if (hat === 'helmet') {
      b.use(MAT.paint, o.helmetCol ?? '#8f231d', { dust: 0.4 }); b.grid(lod ? 8 : 12, lod ? 4 : 6, (u, v) => { const a = (u - 0.5) * Math.PI * 2, front = Math.cos(a) > 0.55, lo = front ? 0.035 : -0.105, y = lo + v * (0.16 - lo), r = Math.sqrt(Math.max(0, 1 - Math.max(0, y / 0.16) ** 2.4)); return [Math.sin(a) * 0.108 * r, y, Math.cos(a) * 0.128 * r - 0.006]; }, { closed: true, two: true });
      b.use(MAT.glass, '#20262a'); b.grid(6, 2, (u, v) => { const a = (u - 0.5) * 1.9; return [Math.sin(a) * 0.112, -0.05 + v * 0.1, Math.cos(a) * 0.134 - 0.004]; }, { two: true });
      return;
    }
    // Hair cap: low at the nape, high over the brow.
    b.use(MAT.hair, hair);
    b.grid(lod ? 8 : 14, lod ? 3 : 5, (u, v) => { const a = (u - 0.5) * Math.PI * 2, c = Math.cos(a), lo = c > 0.45 ? 0.83 : c > -0.2 ? 0.62 : 0.34; return pt(a, lo + (1 - lo) * v, 0.009 + 0.006 * v); }, { closed: true });
    if (hat === 'cap') { b.use(MAT.cloth, '#ece8dc'); b.loft([[0, 0.052, -0.006], [0, 0.112, -0.008], [0, 0.146, -0.008], [0, 0.15, -0.008]], [0.086, 0.082, 0.062, 0.004], [0.103, 0.097, 0.072, 0.004], lod ? 7 : 12, { L: [1, 0, 0] }); }
    if (hat === 'gamcha') { b.use(MAT.cloth, '#ffffff', { cell: 'gamcha' }); b.loft([[0, 0.028, -0.004], [0, 0.07, -0.006], [0, 0.11, -0.01], [0, 0.135, -0.012]], [0.087, 0.096, 0.084, 0.05], [0.105, 0.112, 0.098, 0.06], lod ? 7 : 11, { L: [1, 0, 0], capB: true }); }
    if (hat === 'bun') b.ball(0, -0.01, -0.115, 0.04, 0.04, 0.032, 6, 5);
  }, o.headYaw ?? 0, o.headPitch ?? 0, 0, s));
}

/**
 * o: hip, handL, handR, footL, footR (ankles) in model space, yaw (facing, 0 = +Z),
 * lean (forward), side, twist, face 0-3, hat: null|cap|gamcha|helmet|scarf|bun,
 * top: 'shirt'|'tee'|'sari', bottom: 'pants'|'lungi'|'sari', slots skin/shirt/lower,
 * pedal (legs animated round the crank), wave (right arm shakes), gamchaNeck,
 * bust (only what shows above a window sill).
 */
export function person(b, lod, o) {
  const yaw = o.yaw ?? 0, H = o.hip, cs = Math.cos(yaw), sn = Math.sin(yaw), sk = o.skin ?? SLOT.skin, sh = o.shirt ?? SLOT.shirt, lo = o.lower ?? SLOT.lower;
  const loc = (p) => { const x = p[0] - H[0], z = p[2] - H[2]; return [x * cs - z * sn, p[1] - H[1], x * sn + z * cs]; };
  b.at(H[0], H[1], H[2], () => {
    // Spine as a gentle curve.
    const f = o.lean ?? 0.06, sp = [[0, 0, 0]], n = 6, seg = 0.5 / n;
    for (let i = 1; i <= n; i++) { const a = f * (0.45 + 0.9 * (i / n)), q = sp[i - 1]; sp.push([q[0] + (o.side ?? 0) * seg, q[1] + Math.cos(a) * seg, q[2] + Math.sin(a) * seg]); }
    const N = sp[n], lat = [Math.cos(o.twist ?? 0), 0, -Math.sin(o.twist ?? 0)], fat = o.fat ?? 1, sari = o.top === 'sari', B = sp[5];
    const SL = [B[0] + lat[0] * 0.158, B[1] + 0.014, B[2] + lat[2] * 0.158], SR = [B[0] - lat[0] * 0.158, B[1] + 0.014, B[2] - lat[2] * 0.158];
    const cloth = { slot: sh, cell: sari ? 'print' : 'check', code: sari ? 0 : CODE.pattern };
    const HL = loc(o.handL), HR = loc(o.handR), FL = loc(o.footL), FR = loc(o.footR), eh = o.elbow ?? [0.55, -0.7, -0.35];
    const EL = ik(SL, HL, 0.275, 0.25, eh), ER = ik(SR, HR, 0.275, 0.25, [-eh[0], eh[1], eh[2]]);
    const JL = [0.082, -0.015, 0.02], JR = [-0.082, -0.015, 0.02], kh = o.knee ?? [0, 0.5, 1], KL = o.pedal ? null : ik(JL, FL, 0.435, 0.415, [0.12, kh[1], kh[2]]), KR = o.pedal ? null : ik(JR, FR, 0.435, 0.415, [-0.12, kh[1], kh[2]]);
    if (lod === 2) {
      b.use(MAT.cloth, '#ffffff', { slot: sh }); b.loft([[0, -0.08, 0], sp[3], sp[5], [N[0], N[1] + 0.03, N[2]]], [0.16, 0.155, 0.185, 0.05], [0.12, 0.11, 0.10, 0.05], 5, { L: lat, capB: true });
      for (const [s, e, h] of [[SL, EL, HL], [SR, ER, HR]]) { b.use(MAT.cloth, '#ffffff', { slot: sh }); b.bar(s, e, 0.05, 3, 0.042); if (o.bust) continue; b.use(MAT.skin, '#ffffff', { slot: sk }); b.bar(e, h, 0.036, 3, 0.03); }
      if (o.bust) { head(b, 2, N, o); return; }
      const kl = KL ?? [0.09, -0.12, 0.42], kr = KR ?? [-0.09, -0.12, 0.42]; b.use(MAT.cloth, '#ffffff', { slot: lo });
      for (const [j, k, t] of [[JL, kl, FL], [JR, kr, FR]]) { b.bar(j, k, 0.085, 4, 0.066); b.bar(k, t, 0.056, 4, 0.04); }
      head(b, 2, N, o); return;
    }
    const sd = lod ? 8 : 12;
    // Torso: shirt from hem to collar.
    b.use(MAT.cloth, '#ffffff', cloth);
    const hem = o.bottom === 'pants' || o.pedal ? -0.10 : -0.05;
    const cen = [[0, hem, 0.0], [0, 0.0, 0], sp[1], sp[2], sp[3], sp[4], sp[5], [N[0], N[1] - 0.012, N[2]], [N[0], N[1] + 0.022, N[2] + 0.004]], rx = [o.bottom === 'pants' ? 0.202 : 0.192, o.bottom === 'pants' ? 0.190 : 0.178, 0.160, 0.154, 0.166, 0.182, 0.176, 0.092, 0.064].map((r, i) => r * (i < 5 ? fat : 1)), ry = [o.bottom === 'pants' ? 0.168 : 0.156, o.bottom === 'pants' ? 0.156 : 0.140, 0.124, 0.116, 0.122, 0.122, 0.098, 0.074, 0.060].map((r, i) => r * (i < 5 ? fat * (o.belly ?? 1) : 1));
    const T = lod ? [0, 2, 4, 5, 6, 7] : cen.map((_, i) => i);
    b.loft(T.map((i) => cen[i]), T.map((i) => rx[i]), T.map((i) => ry[i]), sd, { L: lat, sq: 0.86, capB: true, tile: sd / 4, vstep: 0.25 * (lod ? 1.6 : 1) });
    b.use(MAT.skin, '#ffffff', { slot: sk }); b.bar([N[0], N[1] - 0.03, N[2]], [N[0], N[1] + 0.1, N[2] + 0.02], 0.051, lod ? 5 : 8, 0.046);
    if (o.gamchaNeck && !lod) { b.use(MAT.cloth, '#ffffff', { cell: 'gamcha' }); b.pipe([[0.05, N[1] - 0.24, N[2] + 0.13], [0.075, N[1] - 0.06, N[2] + 0.085], [0.05, N[1] + 0.035, N[2] - 0.035], [-0.05, N[1] + 0.035, N[2] - 0.035], [-0.075, N[1] - 0.06, N[2] + 0.085], [-0.06, N[1] - 0.2, N[2] + 0.13]], [0.03, 0.03, 0.032, 0.032, 0.032, 0.032, 0.032, 0.032, 0.032, 0.03, 0.03], 5, 10); }
    // Arms.
    const arm = (S, E, W, wave) => {
      const go = () => {
        const long = o.sleeve === 'long';
        b.use(MAT.cloth, '#ffffff', cloth);
        const S0 = [S[0] * 0.66, S[1] - 0.012, S[2] * 0.66 + B[2] * 0.34], S1 = lerp3(S0, S, 0.75); S1[1] += 0.012;
        if (long) b.loft([S0, S1, lerp3(S, E, 0.14), lerp3(S, E, 0.55), E, lerp3(E, W, 0.5), lerp3(E, W, 0.92)], [0.050, 0.068, 0.066, 0.056, 0.05, 0.044, 0.040], undefined, lod ? 5 : 8, { vstep: 0.3 });
        else b.loft([S0, S1, lerp3(S, E, 0.14), lerp3(S, E, 0.45), lerp3(S, E, 0.74)], [0.050, 0.068, 0.067, 0.063, 0.064], undefined, lod ? 5 : 8, { capB: true, vstep: 0.3 });
        b.use(MAT.skin, '#ffffff', { slot: sk });
        if (!long) b.loft([lerp3(S, E, 0.55), E, lerp3(E, W, 0.3), W], [0.042, 0.038, 0.038, 0.026], undefined, lod ? 5 : 7);
        if (o.bust) return;
        if (lod) { b.bar(lerp3(E, W, 0.85), lerp3(E, W, 1.2), 0.032, 4, 0.03, true); return; }
        const d = lerp3(E, W, 1.18); b.loft([lerp3(E, W, 0.95), lerp3(E, W, 1.08), d, lerp3(E, W, 1.3)], [0.026, 0.037, 0.040, 0.022], [0.022, 0.026, 0.028, 0.016], 6, { capB: true });
      };
      if (wave) b.part(PART.wave, S[0], S[1], S[2], 0.3, go); else go();
    };
    arm(SL, EL, HL); arm(SR, ER, HR, o.wave);
    if (o.bust) { head(b, lod, N, o); return; }
    // Legs.
    const foot = (A) => { b.use(MAT.skin, '#ffffff', { slot: sk }); if (lod) { b.box(0.075, 0.06, 0.2, { x: A[0], y: A[1] - 0.03, z: A[2] + 0.055 }); return; } b.loft([[A[0], A[1] - 0.012, A[2] - 0.055], [A[0], A[1] - 0.022, A[2]], [A[0], A[1] - 0.035, A[2] + 0.08], [A[0], A[1] - 0.045, A[2] + 0.17]], [0.026, 0.038, 0.045, 0.028], [0.028, 0.036, 0.024, 0.012], 6, { capA: true, capB: true }); b.use(MAT.rubber, o.shoe ?? '#3a2c22'); b.box(0.092, 0.018, 0.25, { x: A[0], y: A[1] - 0.064, z: A[2] + 0.055 }); };
    if (o.pedal) {
      // Legs run round the crank in the shader; built here with the left pedal at the top.
      const P = PEDAL, hp = [0, P.hipY - H[1], P.hipZ - H[2]], ck = [0, P.crankY - H[1], P.crankZ - H[2]], lungi = o.bottom !== 'pants';
      b.use(MAT.cloth, '#ffffff', { slot: lo, cell: lungi ? 'white' : 'white' }); b.ball(0, hp[1] - 0.02, hp[2] + 0.02, 0.165, 0.115, 0.15, lod ? 6 : 9, 5);
      for (const d of [1, -1]) {
        const an = [d * 0.098, ck[1] + d * P.r, ck[2]], j = [d * 0.08, hp[1], hp[2]], a = [an[0], an[1] + 0.075, an[2] - 0.04], dy = j[1] - a[1], dz = a[2] - j[2], L = Math.hypot(dy, dz);
        // Solve in the flat plane so the shader sees the same bone lengths.
        const D = Math.min(L, (P.thigh + P.shin) * 0.999), ka = (P.thigh * P.thigh - P.shin * P.shin + D * D) / (2 * D), kh2 = Math.sqrt(Math.max(0, P.thigh ** 2 - ka ** 2)), uy = -dy / L, uz = dz / L, k = [d * 0.105, j[1] + uy * ka + uz * kh2, j[2] + uz * ka - uy * kh2];
        const [tk, skp, fk] = d > 0 ? [PART.thighL, PART.shinL, PART.footL] : [PART.thighR, PART.shinR, PART.footR];
        b.part(tk, 0, 0, 0, 0, () => { b.use(MAT.cloth, '#ffffff', { slot: lo, cell: lungi ? 'check' : 'white', code: lungi ? CODE.pattern : 0 }); b.loft([j, lerp3(j, k, 0.5), lerp3(j, k, 0.95), lerp3(j, k, 1.06)], lungi ? [0.098, 0.092, 0.084, 0.07] : [0.092, 0.078, 0.062, 0.05], undefined, lod ? 6 : 8, { capB: true, tile: 2, vstep: 0.5 }); });
        b.part(skp, 0, 0, 0, 0, () => { if (lungi) b.use(MAT.skin, '#ffffff', { slot: sk }); b.loft([lerp3(k, a, -0.04), lerp3(k, a, 0.3), lerp3(k, a, 0.98)], lungi ? [0.052, 0.055, 0.034] : [0.062, 0.058, 0.055], undefined, lod ? 5 : 7); });
        b.part(fk, 0, 0, 0, 0, () => foot(a));
      }
    } else if (o.bottom === 'pants') {
      for (const [j, k, a] of [[JL, KL, FL], [JR, KR, FR]]) { b.use(MAT.cloth, '#ffffff', { slot: lo }); b.loft([[j[0], j[1] + 0.05, j[2] - 0.03], lerp3(j, k, 0.5), lerp3(j, k, 0.94), lerp3(k, a, 0.1), lerp3(k, a, 0.5), lerp3(k, a, 0.94)], [0.098, 0.082, 0.066, 0.064, 0.058, 0.062], undefined, lod ? 6 : 9); foot(a); }
      b.use(MAT.cloth, '#ffffff', { slot: lo }); b.ball(0, -0.03, 0, 0.16, 0.10, 0.125, lod ? 6 : 9, 4);
    } else {
      // One cloth round both legs: lungi to the shin, sari or long skirt to the ankle.
      const skirt = o.bottom === 'sari', km = lerp3(KL, KR, 0.5), am = lerp3(FL, FR, 0.5), w1 = Math.abs(KL[0] - KR[0]) / 2 + 0.078, w2 = Math.abs(FL[0] - FR[0]) / 2 + (skirt ? 0.11 : 0.085), end = skirt ? 0.95 : o.hem ?? 0.62;
      b.use(MAT.cloth, '#ffffff', skirt ? { cell: 'sari', code: CODE.art + ART.sari[0] } : o.plain ? { slot: lo, cell: 'check', code: CODE.pattern } : { cell: 'lungi', code: CODE.art + ART.lungi[0] });
      const P = [[0, 0.07, -0.005], [0, -0.03, 0.02], lerp3([0, -0.02, 0.02], km, 0.5), lerp3([0, -0.02, 0.02], km, 0.9), [km[0], km[1] - 0.015, km[2] + 0.015], lerp3(km, am, 0.25), lerp3(km, am, end)];
      b.loft(P, [0.150, 0.164, w1 + 0.05, w1 + 0.01, w1, w1, (w1 + w2) / 2], [0.110, 0.122, 0.108, 0.094, 0.088, 0.085, 0.10], lod ? 8 : 12, { L: [1, 0, 0], sq: 0.86, two: !lod, tile: lod ? 2 : 3, vstep: skirt ? 0 : lod ? 0.4 : 0.36 });
      b.use(MAT.skin, '#ffffff', { slot: sk }); for (const [k, a] of [[KL, FL], [KR, FR]]) { b.bar(lerp3(k, a, 0.45), a, 0.05, lod ? 5 : 7, 0.034); foot(a); }
    }
    if (sari && !lod) { // end of the sari over the left shoulder and across the front
      b.use(MAT.cloth, '#ffffff', { cell: 'sari', code: CODE.art + ART.sari[0] });
      b.loft([[-0.03, 0.02, 0.02], sp[2], [sp[4][0] + 0.02, sp[4][1], sp[4][2]], [SL[0] - 0.07, SL[1] + 0.03, SL[2]]], [0.186, 0.172, 0.17, 0.075], [0.146, 0.134, 0.136, 0.082], 10, { L: lat });
    }
    head(b, lod, N, o);
  }, yaw);
}

/** Someone sitting on a bench, feet on the floor. seat = top of the seat, floor = height of the floor. */
export function sit(b, lod, x, seat, z, floor, o = {}) {
  const y = seat + 0.10, yaw = o.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c], r = o.reach ?? 0.42;
  person(b, lod, { hip: [x, y, z], footL: P(0.11, Math.max(floor + 0.07, y - 0.52), r + 0.05), footR: P(-0.11, Math.max(floor + 0.07, y - 0.52), r + 0.02), handL: P(0.14, y + 0.09, 0.30), handR: P(-0.14, y + 0.09, 0.33), lean: 0.05, bottom: 'lungi', elbow: [0.8, -0.5, -0.4], ...o });
}
/** A woman in a sari or salwar with her head covered. */
export const LADY = { top: 'sari', bottom: 'sari', shirt: SLOT.sari, face: 3, hat: 'scarf', sleeve: 'short', fat: 0.94 };

/** The person who jumped clear: 0 leaping, 1 crouched after landing, 2 standing, shaking a fist. */
export function jumper(b, lod, pose) {
  const base = { bottom: 'lungi', face: 1, look: 0.1, sleeve: 'short', hem: 0.45 };
  if (pose === 0) person(b, lod, { ...base, hip: [0, 0.92, 0], lean: 0.55, footL: [0.17, 0.30, -0.42], footR: [-0.15, 0.42, 0.28], handL: [0.42, 1.52, 0.38], handR: [-0.46, 1.44, 0.30], elbow: [0.6, 0.2, -0.6] });
  else if (pose === 1) person(b, lod, { ...base, hip: [0, 0.42, -0.08], lean: 0.85, footL: [0.15, 0.07, 0.02], footR: [-0.15, 0.07, -0.12], handL: [0.3, 0.12, 0.42], handR: [-0.28, 0.32, 0.36] });
  else person(b, lod, { ...base, hip: [0, 0.90, 0], lean: 0.02, footL: [0.12, 0.07, 0.03], footR: [-0.12, 0.07, -0.05], handL: [0.27, 0.98, 0.10], handR: [-0.44, 1.82, 0.24], elbow: [0.9, -0.25, 0.1], wave: true, headPitch: -0.1 });
}
/** Standing, both feet flat. */
export function stand(b, lod, x, floor, z, o = {}) {
  const yaw = o.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, ly, lz) => [x + lx * c + lz * s, floor + ly, z - lx * s + lz * c];
  person(b, lod, { hip: P(0, 0.90, 0), footL: P(0.10, 0.07, 0.04), footR: P(-0.10, 0.07, -0.04), handL: P(0.24, 0.80, 0.08), handR: P(-0.24, 0.80, 0.06), lean: 0.03, bottom: 'lungi', ...o });
}
