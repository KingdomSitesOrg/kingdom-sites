// Light vehicles: cycle rickshaw, flatbed van, bicycle, motorcycle, battery
// auto-rickshaw, CNG three-wheeler and nosimon. Each function fills a VB with
// one level of detail (0 near, 1 middle, 2 far). Drivers, passengers and
// loads are separate pieces so they can be mixed and can leave the vehicle.

import { MAT, SLOT, CODE, PART, PEDAL, lerp3 } from './traffic-build.js';
import { ART } from './traffic-atlas.js';
import { person, sit, LADY } from './traffic-people.js';

const art = (name, mode = CODE.art) => ({ cell: name, code: mode + ART[name][0] });
const SEATS = '#8c1f22';

/** Curved mudguard over a wheel at x,y,z. a0..a1 in radians from straight up, positive towards the front. */
function guard(b, lod, x, y, z, r, w, a0, a1, drop = 0.35) {
  const f = (u, v) => { const a = a1 + (a0 - a1) * v, k = (u - 0.5) * 2, rr = r - Math.abs(k) ** 3 * w * drop; return [x + k * w / 2, y + Math.cos(a) * rr, z + Math.sin(a) * rr]; };
  b.grid(lod ? 2 : 4, lod ? 5 : 10, f, { two: true });
}
/** Reflector or lamp disc facing along z. */
const lamp = (b, x, y, z, r, dir, code, col, lod) => { b.use(MAT.lens, col, { code }); b.at(x, y, z, () => b.disc(r, 0, 1, lod ? 6 : 10, r * 0.35), dir > 0 ? -Math.PI / 2 : Math.PI / 2); };

/** Front half of a roadster: wheel, fork, bars, frame down to the crank at z0, saddle. Shared by everything pedalled. */
function cycleFront(b, lod, z0, { frame = '#1e2a24', long = false } = {}) {
  const hz = z0 + 0.66, sz = z0 + 0.53, P = PEDAL;
  b.wheel(0, 0.35, hz, 0.35, 0.042, 'cycle', lod, sz);
  if (lod === 2) { b.use(MAT.iron, frame); b.bar([0, 0.3, z0], [0, 0.85, sz - 0.05], 0.03, 3); b.bar([0, 0.85, sz - 0.05], [0, 0.88, z0 - 0.18], 0.025, 3); b.bar([-0.27, 1.02, z0 + 0.4], [0.27, 1.02, z0 + 0.4], 0.022, 3); b.bar([0, 0.35, hz], [0, 1.0, z0 + 0.45], 0.03, 3); return; }
  const n = lod ? 5 : 8;
  b.part(PART.steer, 0, 0, sz, 0, () => {
    b.use(MAT.paint, frame);
    for (const d of [1, -1]) b.pipe([[d * 0.045, 0.35, hz], [d * 0.05, 0.52, hz - 0.035], [d * 0.042, 0.70, sz - 0.005]], [0.011, 0.013, 0.016], n);
    b.use(MAT.chrome, '#cfd0cc'); b.bar([0, 0.69, sz], [0, 1.0, z0 + 0.43], 0.017, n); b.box(0.11, 0.03, 0.045, { x: 0, y: 0.705, z: sz, bevel: lod ? 0 : 0.008 });
    b.pipe([[-0.275, 1.035, z0 + 0.24], [-0.27, 1.04, z0 + 0.32], [-0.2, 1.035, z0 + 0.415], [0, 1.0, z0 + 0.435], [0.2, 1.035, z0 + 0.415], [0.27, 1.04, z0 + 0.32], [0.275, 1.035, z0 + 0.24]], 0.0115, n, lod ? 0 : 14);
    b.use(MAT.rubber, '#7a1f1c'); for (const d of [1, -1]) b.bar([d * 0.275, 1.035, z0 + 0.22], [d * 0.27, 1.04, z0 + 0.33], 0.018, n, 0.018, true);
    b.use(MAT.paint, frame); guard(b, lod, 0, 0.35, hz, 0.385, 0.062, -1.5, 0.75);
    if (!lod) {
      b.use(MAT.chrome, '#d8d8d2'); for (const d of [1, -1]) b.pipe([[d * 0.24, 1.0, z0 + 0.34], [d * 0.1, 0.94, z0 + 0.45], [d * 0.03, 0.72, sz + 0.03]], 0.005, 4, 6); b.ball(0.12, 1.055, z0 + 0.40, 0.028, 0.02, 0.028, 8, 4);
      b.use(MAT.steel, '#aaa89f'); for (const d of [1, -1]) b.bar([d * 0.05, 0.35, hz], [d * 0.034, 0.70, hz + 0.16], 0.004, 3);
      lamp(b, 0, 0.93, z0 + 0.515, 0.045, 1, CODE.head, '#e9e6da', 0); b.use(MAT.chrome, '#c9c9c4'); b.at(0, 0.93, z0 + 0.485, () => b.ball(0, 0, 0, 0.047, 0.047, 0.035, 8, 5));
      // Streamers and plastic flowers.
      for (const [x, c] of [[0.27, '#d3324f'], [-0.27, '#e0b030']]) { b.use(MAT.cloth, c); b.part(PART.flutter, x, 1.03, z0 + 0.22, 0.3, () => b.quad([x - 0.01, 0.86, z0 + 0.17], [x + 0.012, 0.86, z0 + 0.17], [x + 0.008, 1.03, z0 + 0.215], [x - 0.008, 1.03, z0 + 0.215], { two: true })); }
    }
  });
  b.use(MAT.paint, frame);
  const st = [0, P.hipY - 0.075, z0 + P.hipZ + 0.005], ht = [0, 0.86, sz - 0.075], hb = [0, 0.71, sz - 0.028], ck = [0, P.crankY, z0];
  b.bar(hb, ht, 0.021, n); b.bar(ht, [0, 0.80, z0 - 0.165], 0.0145, n); b.bar(hb, ck, 0.016, n); b.bar(ck, st, 0.0145, n); if (long) b.bar([0, 0.56, z0 - 0.09], [0, 0.80, sz - 0.06], 0.013, n);
  b.use(MAT.vinyl, '#241a14'); b.loft([[0, P.hipY - 0.055, z0 - 0.36], [0, P.hipY - 0.04, z0 - 0.30], [0, P.hipY - 0.045, z0 - 0.2], [0, P.hipY - 0.04, z0 - 0.06]], [0.05, 0.10, 0.055, 0.02], [0.02, 0.032, 0.028, 0.018], n, { L: [1, 0, 0], capA: true, capB: true });
  b.part(PART.crank, 0, P.crankY, z0, 0, () => { b.use(MAT.steel, '#a9a69b', { cell: 'alloy', code: CODE.cut }); b.at(-0.045, P.crankY, z0, () => { b.disc(0.095, 0, -1, 10); b.disc(0.095, 0.001, 1, 10); }); b.use(MAT.steel, '#b9b7af'); for (const d of [1, -1]) b.bar([d * 0.055, P.crankY, z0], [d * 0.065, P.crankY + d * P.r, z0], 0.011, 4); });
  for (const d of [1, -1]) b.part(d > 0 ? PART.pedalL : PART.pedalR, 0, P.crankY, z0, 0, () => { b.use(MAT.rubber, '#2a2622'); b.box(0.095, 0.024, 0.075, { x: d * 0.115, y: P.crankY + d * P.r, z: z0 }); });
}

export function pedaller(b, lod, hat, face, extra) {
  // Built round the crank at z = 0; vehicles place it at their own crank.
  const P = PEDAL;
  person(b, lod, { hip: [0, P.hipY, P.hipZ], pedal: true, lean: 0.30, handL: [0.255, 1.075, 0.29], handR: [-0.255, 1.075, 0.29], footL: [0, 0, 0], footR: [0, 0, 0], bottom: 'lungi', hat, face, look: 0.22, sleeve: 'long', headPitch: 0.02, ...extra });
}

// ------------------------------------------------------------------ cycle rickshaw
export const RICK_Z = 0.245;
export function rickshaw(b, lod) {
  const z0 = RICK_Z, az = z0 - 1.0, wx = 0.505;
  cycleFront(b, lod, z0, { frame: '#20372c', long: true });
  for (const d of [1, -1]) b.wheel(d * wx, 0.35, az, 0.35, 0.044, 'cycle', lod);
  // Hood: painted cloth over bamboo bows, hinged at the seat ends.
  const py = 0.98, pz = az + 0.06, bow = (ph, R, k = 1) => (u) => { const t = Math.PI * u, c = Math.cos(t), rho = R * Math.sin(t) ** 0.55; return [Math.sign(c) * Math.abs(c) ** 0.42 * 0.475 * k, py + Math.cos(ph) * rho, pz - Math.sin(ph) * rho]; };
  const Rv = (v) => 0.93 - 0.24 * v, PH = (v) => -0.42 + 1.95 * v;
  b.use(MAT.vinyl, '#ffffff', { ...art('hood'), dust: 0.5 });
  const nu = lod === 2 ? 5 : lod ? 8 : 14, nv = lod === 2 ? 3 : lod ? 5 : 10;
  b.grid(nu, nv, (u, v) => { const sag = lod ? 0 : 0.012 * Math.sin(v * Math.PI * 5) ** 2; return bow(PH(v), Rv(v) - sag)(1 - u); }, {});
  b.use(MAT.cloth, '#3b2320'); b.grid(nu, nv, (u, v) => bow(PH(v), Rv(v) - 0.012, 0.98)(1 - u), { flip: true });
  // Seat box, seat, and the painted tin board on the back.
  b.use(MAT.paint, '#ffffff', { slot: SLOT.paint });
  if (lod === 2) { b.box(0.92, 0.42, 0.5, { x: 0, y: 0.66, z: az - 0.1 }); b.use(MAT.vinyl, SEATS); b.box(0.9, 0.5, 0.1, { x: 0, y: 1.05, z: az - 0.3 }); b.use(MAT.paint, '#fff', art('rickback')); b.quad([0.46, 0.46, az - 0.36], [-0.46, 0.46, az - 0.36], [-0.46, 0.9, az - 0.4], [0.46, 0.9, az - 0.4]); return; }
  b.box(0.92, 0.36, 0.46, { x: 0, y: 0.62, z: az - 0.06, skip: 'yY', bevel: lod ? 0 : 0.015 });
  b.use(MAT.vinyl, SEATS); b.box(0.90, 0.10, 0.46, { x: 0, y: 0.85, z: az - 0.02, bevel: 0.035 });
  b.at(0, 1.10, az - 0.27, () => b.box(0.90, 0.46, 0.085, { bevel: 0.03 }), 0, -0.16);
  b.use(MAT.vinyl, '#d8b23a'); b.at(0, 1.30, az - 0.30, () => b.box(0.91, 0.05, 0.092, { bevel: 0.015 }), 0, -0.16);
  b.use(MAT.paint, '#ffffff', art('rickback')); b.quad([0.475, 0.44, az - 0.33], [-0.475, 0.44, az - 0.33], [-0.475, 0.93, az - 0.42], [0.475, 0.93, az - 0.42]);
  b.use(MAT.chrome, '#c9c6bb'); b.pipe([[0.485, 0.43, az - 0.325], [-0.485, 0.43, az - 0.325], [-0.485, 0.94, az - 0.42], [0.485, 0.94, az - 0.42], [0.485, 0.43, az - 0.325]], 0.012, 5);
  b.both(() => { // tin side arms with a curl, foot board edge, mudguards
    b.use(MAT.chrome, '#d3d0c4', { r: 0.28 });
    b.grid(lod ? 4 : 8, 2, (u, v) => { const z = az + 0.26 - u * 0.62, top = 1.02 + 0.07 * Math.sin(u * Math.PI * 1.1), bot = 0.60; return [0.468 + 0.012 * v, bot + (top - bot) * v, z]; }, { two: true });
    b.use(MAT.paint, '#ffffff', { ...art('names') }); b.quad([0.486, 0.70, az + 0.20], [0.486, 0.70, az - 0.30], [0.492, 0.93, az - 0.30], [0.492, 0.93, az + 0.20]);
    b.use(MAT.chrome, '#d3d0c4', { r: 0.28 });
    b.pipe([[0.475, 1.02, az + 0.27], [0.48, 1.07, az + 0.18], [0.48, 1.085, az - 0.05], [0.478, 1.03, az - 0.34]], 0.014, 6, lod ? 0 : 8);
    b.use(MAT.paint, '#ffffff', { slot: SLOT.trim }); guard(b, lod, wx, 0.35, az, 0.395, 0.10, -1.45, 1.15);
    b.use(MAT.steel, '#a5a39b'); b.bar([wx - 0.05, 0.35, az], [0.30, 0.35, az], 0.017, 5);
  });
  // Foot board and chassis.
  b.use(MAT.steel, '#b7b2a4'); b.box(0.80, 0.018, 0.42, { x: 0, y: 0.43, z: az + 0.43 }); b.use(MAT.paint, '#ffffff', { slot: SLOT.trim }); b.box(0.82, 0.075, 0.02, { x: 0, y: 0.46, z: az + 0.645 });
  b.use(MAT.iron, '#24332c'); for (const d of [1, -1]) { b.bar([d * 0.03, 0.31, z0 - 0.02], [d * 0.30, 0.41, az + 0.55], 0.015, 5); b.bar([d * 0.30, 0.41, az + 0.6], [d * 0.30, 0.42, az - 0.33], 0.016, 5); b.bar([d * 0.30, 0.35, az], [d * 0.30, 0.46, az], 0.03, 5); }
  b.bar([0, 0.80, z0 - 0.165], [0, 0.55, az + 0.32], 0.015, 5); b.bar([0, 0.31, z0], [0, 0.35, az], 0.008, 4);
  if (!lod) {
    b.use(MAT.wood, '#6d4f34'); for (const v of [0, 0.35, 0.68, 1]) b.pipe(Array.from({ length: 11 }, (_, i) => bow(PH(v), Rv(v) - 0.022, 0.965)(i / 10)), 0.0095, 5);
    // Tassels round the front of the hood, a garland across the back board.
    for (let i = 1; i < 12; i++) { const p = bow(PH(0) - 0.02, Rv(0))(i / 12); b.use(MAT.cloth, ['#d8b23a', '#c22f3e', '#efe9da'][i % 3]); b.part(PART.flutter, p[0], p[1], p[2], 0.2, () => b.quad([p[0] - 0.014, p[1] - 0.07, p[2] + 0.012], [p[0] + 0.014, p[1] - 0.07, p[2] + 0.012], [p[0] + 0.014, p[1], p[2] + 0.012], [p[0] - 0.014, p[1], p[2] + 0.012], { two: true })); }
    for (const [x, y, c] of [[0.40, 0.985, '#d33a5c'], [-0.40, 0.985, '#d33a5c'], [0, 1.0, '#e6b93a']]) { b.use(MAT.plastic, c); b.ball(x, y, az - 0.43, 0.034, 0.034, 0.022, 7, 4); }
    for (const d of [1, -1]) lamp(b, d * 0.40, 0.40, az - 0.335, 0.028, -1, CODE.tail, '#a31d18', 0);
    b.use(MAT.iron, '#3a3b36'); b.pipe([[0.0, 0.42, az - 0.05], [0, 0.40, az - 0.28], [0, 0.36, az - 0.34]], 0.02, 5, 6);
  }
}
export function rickPassengers(b, lod, kind) {
  const az = RICK_Z - 1.0, s = 0.90, elbow = [0.16, -0.7, -0.45]; // elbows kept in: the hood is narrow
  if (kind === 0) sit(b, lod, 0.06, s, az - 0.06, 0.44, { elbow, shirt: SLOT.shirt2, lower: SLOT.lower2, skin: SLOT.skin2, bottom: 'pants', face: 0, look: 0.5, sleeve: 'long', headYaw: 0.3 });
  else if (kind === 1) { sit(b, lod, 0.215, s, az - 0.05, 0.44, { elbow, ...LADY, skin: SLOT.skin2, look: 0.45 }); sit(b, lod, -0.215, s, az - 0.05, 0.44, { elbow, shirt: SLOT.shirt2, lower: SLOT.lower2, skin: SLOT.skin3, bottom: 'pants', face: 1, look: 0.4, headYaw: 0.35 }); }
  else { sit(b, lod, 0.21, s, az - 0.05, 0.44, { elbow, ...LADY, skin: SLOT.skin2, look: 0.45, headYaw: -0.3 }); sit(b, lod, -0.21, s, az - 0.05, 0.44, { elbow, ...LADY, shirt: SLOT.shirt2, scarfSlot: SLOT.shirt2, bottom: 'sari', skin: SLOT.skin3, look: 0.45, headYaw: 0.35 }); if (lod < 2) { b.use(MAT.cloth, '#ffffff', { cell: 'print', slot: SLOT.shirt3 }); b.ball(0, 1.10, az + 0.32, 0.16, 0.13, 0.12, 8, 5); } }
}

// ------------------------------------------------------------------ flatbed van
export const VAN_Z = 0.455, DECK = 0.775;
export function van(b, lod) {
  const z0 = VAN_Z, az = z0 - 1.2, zf = z0 - 0.42, zr = z0 - 1.94, zc = (zf + zr) / 2, L = zf - zr, W = 1.12;
  cycleFront(b, lod, z0, { frame: '#7c2420', long: true });
  for (const d of [1, -1]) b.wheel(d * 0.52, 0.36, az, 0.36, 0.046, 'cycle', lod);
  // Plank deck, a little higher at the front, with blue edge boards.
  b.at(0, DECK, zc, () => {
    b.use(MAT.wood, '#c9bda8', { cell: 'planks', dust: 0.9 }); b.quad([-W / 2, 0, L / 2], [W / 2, 0, L / 2], [W / 2, 0, -L / 2], [-W / 2, 0, -L / 2]);
    b.use(MAT.wood, '#5a4835'); b.quad([W / 2, -0.03, L / 2], [-W / 2, -0.03, L / 2], [-W / 2, -0.03, -L / 2], [W / 2, -0.03, -L / 2]);
    b.use(MAT.oldpaint, '#ffffff', { slot: SLOT.trim, dust: 0.85 });
    const h = 0.085, y = -h / 2 + 0.006;
    b.box(W + 0.03, h, 0.024, { x: 0, y, z: -L / 2 - 0.008, bevel: lod ? 0 : 0.006 }); b.box(W + 0.03, h * 0.8, 0.024, { x: 0, y, z: L / 2 + 0.008 });
    for (const d of [1, -1]) b.box(0.024, h * 0.85, L, { x: d * (W / 2 + 0.004), y, z: 0, bevel: lod ? 0 : 0.006 });
    if (lod === 0) { // chipped paint, corner blocks and a dab of the painter's flowers
      b.use(MAT.paint, '#ffffff', { ...art('names') }); b.quad([0.42, y - 0.034, -L / 2 - 0.022], [-0.42, y - 0.034, -L / 2 - 0.022], [-0.42, y + 0.036, -L / 2 - 0.022], [0.42, y + 0.036, -L / 2 - 0.022]);
      b.use(MAT.steel, '#77736a'); for (const d of [1, -1]) for (const e of [1, -1]) b.box(0.05, 0.05, 0.05, { x: d * (W / 2 - 0.03), y: -0.055, z: e * (L / 2 - 0.05) });
      b.use(MAT.wood, '#8d7a5c'); for (let i = 0; i < 4; i++) b.box(W - 0.02, 0.045, 0.06, { x: 0, y: -0.055, z: -L / 2 + 0.15 + i * 0.4 });
    }
  }, 0, -0.022);
  if (lod === 2) { b.use(MAT.iron, '#4d2a24'); b.bar([-0.5, 0.36, az], [0.5, 0.36, az], 0.03, 3); b.bar([0, 0.3, z0], [0, 0.45, az], 0.03, 3); return; }
  const n = lod ? 4 : 7;
  b.use(MAT.iron, '#5a2b25'); b.bar([-0.5, 0.36, az], [0.5, 0.36, az], 0.02, n);
  b.use(MAT.iron, '#3b3a34'); b.box(0.92, 0.035, 0.05, { x: 0, y: 0.52, z: az - 0.38 }); b.box(0.92, 0.035, 0.05, { x: 0, y: 0.50, z: az + 0.34 });
  for (const d of [1, -1]) {
    b.use(MAT.iron, '#4a3a30'); b.pipe([[d * 0.36, 0.585, az + 0.42], [d * 0.36, 0.45, az + 0.2], [d * 0.36, 0.40, az], [d * 0.36, 0.45, az - 0.2], [d * 0.36, 0.585, az - 0.42]], 0.017, n, lod ? 0 : 8);
    b.pipe([[d * 0.36, 0.60, az + 0.45], [d * 0.36, 0.435, az + 0.1], [d * 0.36, 0.435, az - 0.1], [d * 0.36, 0.60, az - 0.45]], 0.011, n);
    b.bar([d * 0.36, 0.69, az + 0.42], [d * 0.36, 0.585, az + 0.42], 0.014, n); b.bar([d * 0.36, 0.69, az - 0.42], [d * 0.36, 0.585, az - 0.42], 0.014, n);
    b.use(MAT.paint, '#7c2420'); b.bar([d * 0.03, 0.31, z0 - 0.02], [d * 0.34, 0.66, zf + 0.02], 0.014, n); b.bar([d * 0.34, 0.68, zf], [d * 0.42, 0.68, zr + 0.06], 0.018, n);
  }
  b.use(MAT.paint, '#7c2420'); b.bar([0, 0.80, z0 - 0.165], [0, 0.69, zf - 0.05], 0.015, n); b.bar([0, 0.31, z0], [0, 0.37, az], 0.007, 4);
  // Battery box and reflectors under the tail.
  b.use(MAT.plastic, '#d9d4c6'); b.box(0.40, 0.17, 0.22, { x: 0.12, y: 0.60, z: az - 0.30, bevel: 0.012 }); b.use(MAT.oldpaint, '#5c241f'); b.box(0.94, 0.05, 0.03, { x: 0, y: 0.50, z: zr + 0.10 });
  for (const d of [1, -1]) { b.use(MAT.dark, '#2b2622'); b.at(d * 0.36, 0.50, zr + 0.08, () => b.disc(0.045, 0, 1, 10), Math.PI / 2); lamp(b, d * 0.36, 0.50, zr + 0.077, 0.034, -1, CODE.tail, '#a8211b', lod); }
}
const sack = (b, lod, x, y, z, ry, s = 1, tint = '#efeadf') => b.at(x, y, z, () => { // plump woven sack lying flat, tied at one end
  b.use(MAT.cloth, tint, { cell: 'sack' });
  b.grid(lod ? 6 : 10, lod ? 3 : 6, (u, v) => { const a = u * Math.PI * 2, q = (v - 0.5) * 2, e = (1 - Math.abs(q) ** 3.2) ** 0.55, wob = 1 + 0.05 * Math.sin(a * 3 + x * 9) * e; return [Math.sin(a) * 0.23 * e * wob, 0.115 + Math.cos(a) * 0.115 * (0.25 + 0.75 * e) * wob, q * 0.40]; }, { closed: true });
}, ry, 0, 0, s);
export function vanLoad(b, lod, kind) {
  const z = VAN_Z - 1.18, y = DECK;
  if (kind === 'sacks') { const n = lod === 2 ? 4 : 11; for (let i = 0; i < n; i++) { const r = lod === 2 ? i % 2 : Math.floor(i / 4), k = i % 4; sack(b, lod || (i > 7 ? 0 : 0), (k % 2 ? 0.26 : -0.26) + r * 0.03, y + r * 0.20, z + (k < 2 ? 0.36 : -0.36) * (1 - r * 0.12), (k % 2 ? 0.1 : -0.12) + (r === 1 ? Math.PI / 2 : 0) * 0 + r * 0.25, 1.02, i % 5 ? '#efeadf' : '#dfe6df'); } } else if (kind === 'bananas') {
    // Whole stems of green bananas laid head to tail on leaves.
    b.use(MAT.wood, '#7c8a45', { r: 0.8 }); b.box(1.0, 0.03, 1.36, { x: 0, y: y + 0.02, z });
    const nb = lod === 2 ? 3 : 7;
    for (let i = 0; i < nb; i++) b.at(-0.36 + (i % 3) * 0.36, y + 0.17 + Math.floor(i / 3) * 0.24, z + (i % 2 ? 0.28 : -0.26), () => {
      b.use(MAT.wood, '#8c9a5a'); b.bar([0, 0, -0.42], [0, 0.02, 0.44], 0.026, lod ? 4 : 6);
      const c = ['#7f9a3a', '#93a441', '#b0a53e'][i % 3];
      if (lod) { b.use(MAT.plastic, c, { r: 0.6 }); b.ball(0, 0, 0, 0.15, 0.15, 0.36, lod === 2 ? 5 : 8, 4); return; }
      for (let h = 0; h < 6; h++) for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2 + h * 0.35, zz = -0.32 + h * 0.125, r0 = 0.045, r1 = 0.155 - h * 0.006; b.use(MAT.plastic, k % 4 ? c : '#a9ac4c', { r: 0.6 }); b.loft([[Math.cos(a) * r0, Math.sin(a) * r0, zz], [Math.cos(a) * r1, Math.sin(a) * r1, zz + 0.03], [Math.cos(a) * r1 * 1.02, Math.sin(a) * r1 * 1.02, zz + 0.13]], [0.013, 0.021, 0.009], undefined, 4); }
    }, 0.1 * (i - 3), 0.03);
  } else if (kind === 'furniture') {
    // A new wooden almirah on its back, a bed end and a chair on top, roped down.
    b.use(MAT.wood, '#8a4a26', { r: 0.42, cell: 'planks' }); b.box(0.86, 0.42, 1.36, { x: 0.05, y: y + 0.22, z, bevel: lod ? 0 : 0.012 });
    if (lod < 2) {
      b.use(MAT.wood, '#6c3519', { r: 0.4 }); for (const d of [1, -1]) b.box(0.36, 0.012, 1.18, { x: 0.05 + d * 0.205, y: y + 0.436, z, bevel: 0.004 });
      b.use(MAT.wood, '#9a5a30', { r: 0.45 }); const cx = 0.02, cy = y + 0.44, cz = z - 0.1; b.box(0.42, 0.03, 0.42, { x: cx, y: cy + 0.44, z: cz }); for (const d of [1, -1]) for (const e of [1, -1]) b.bar([cx + d * 0.19, cy, cz + e * 0.19], [cx + d * 0.18, cy + 0.44, cz + e * 0.18], 0.018, 5); for (const d of [1, -1]) b.bar([cx + d * 0.18, cy + 0.44, cz - 0.19], [cx + d * 0.18, cy + 0.92, cz - 0.24], 0.017, 5); for (let i = 0; i < 4; i++) b.box(0.38, 0.045, 0.014, { x: cx, y: cy + 0.55 + i * 0.105, z: cz - 0.205 - i * 0.01 });
      b.use(MAT.cloth, '#b99c62'); for (const e of [0.42, -0.45]) b.pipe([[-0.56, y - 0.02, z + e], [-0.40, y + 0.44, z + e], [0.5, y + 0.445, z + e], [0.57, y - 0.02, z + e]], 0.011, 4);
    }
  } else if (kind === 'jute') {
    b.use(MAT.cloth, '#e2d2ab', { cell: 'jute' }); const nb = lod === 2 ? 3 : 6; for (let i = 0; i < nb; i++) { const r = Math.floor(i / 3), k = i % 3; b.at((k - 1) * 0.37 + r * 0.05, y + 0.17 + r * 0.30, z, () => b.loft([[0, 0, -0.86], [0, 0.02, -0.5], [0, 0.01, 0], [0, 0.02, 0.5], [0, -0.02, 0.84]], [0.12, 0.185, 0.165, 0.185, 0.10], [0.11, 0.165, 0.15, 0.165, 0.09], lod ? 6 : 9, { capA: true, capB: true })); }
  } else if (kind === 'people1') {
    // Two on the edges, legs hanging, as in the footage; a third behind.
    sit(b, lod, 0.34, y - 0.02, z + 0.30, 0.2, { yaw: Math.PI / 2, reach: 0.36, shirt: SLOT.shirt2, lower: SLOT.lower2, skin: SLOT.skin2, face: 0, look: 0.6, headYaw: -0.4, sleeve: 'long' });
    sit(b, lod, -0.34, y - 0.02, z - 0.05, 0.2, { yaw: -Math.PI / 2, reach: 0.36, shirt: SLOT.shirt3, skin: SLOT.skin3, face: 2, hat: 'cap', look: 0.5, headYaw: 0.5 });
    sit(b, lod, 0.1, y - 0.02, z - 0.52, 0.2, { yaw: Math.PI, reach: 0.36, ...LADY, skin: SLOT.skin2, look: 0.4 });
  } else {
    sit(b, lod, 0.34, y - 0.02, z + 0.34, 0.2, { yaw: Math.PI / 2, reach: 0.36, ...LADY, skin: SLOT.skin2, look: 0.5, headYaw: -0.3 });
    sit(b, lod, 0.34, y - 0.02, z - 0.24, 0.2, { yaw: Math.PI / 2, reach: 0.36, shirt: SLOT.shirt2, lower: SLOT.lower2, skin: SLOT.skin3, face: 1, look: 0.5, hat: 'gamcha' });
    sit(b, lod, -0.34, y - 0.02, z + 0.24, 0.2, { yaw: -Math.PI / 2, reach: 0.36, shirt: SLOT.shirt3, skin: SLOT.skin2, face: 0, bottom: 'pants', look: 0.6 });
    sit(b, lod, -0.34, y - 0.02, z - 0.36, 0.2, { yaw: -Math.PI / 2, reach: 0.36, shirt: SLOT.shirt2, skin: SLOT.skin3, face: 2, look: 0.4 });
    if (lod < 2) sack(b, 1, 0, y, z - 0.05, 0.2, 0.9);
  }
}

// ------------------------------------------------------------------ bicycle
export const BIKE_Z = -0.095;
export function bicycle(b, lod) {
  const z0 = BIKE_Z, rz = z0 - 0.47, n = lod ? 4 : 7;
  cycleFront(b, lod, z0, { frame: '#1c1f22' });
  b.wheel(0, 0.35, rz, 0.35, 0.042, 'cycle', lod);
  b.use(MAT.paint, '#1c1f22');
  if (lod === 2) { b.bar([0, 0.35, rz], [0, 0.8, z0 - 0.16], 0.02, 3); return; }
  for (const d of [1, -1]) { b.bar([d * 0.055, 0.35, rz], [d * 0.018, 0.80, z0 - 0.165], 0.0095, n); b.bar([d * 0.055, 0.35, rz], [d * 0.03, 0.30, z0 - 0.03], 0.01, n); }
  guard(b, lod, 0, 0.35, rz, 0.385, 0.062, -2.0, 0.7);
  b.use(MAT.steel, '#8f8d86'); for (const d of [1, -1]) { b.bar([d * 0.075, 0.755, rz + 0.16], [d * 0.075, 0.755, rz - 0.24], 0.007, 4); b.bar([d * 0.075, 0.755, rz - 0.14], [d * 0.055, 0.35, rz], 0.006, 4); }
  for (let i = 0; i < 4; i++) b.bar([-0.075, 0.755, rz + 0.12 - i * 0.11], [0.075, 0.755, rz + 0.12 - i * 0.11], 0.006, 4);
  if (!lod) { b.use(MAT.iron, '#2a2c2c'); b.box(0.022, 0.09, 0.42, { x: -0.052, y: 0.33, z: z0 - 0.22, bevel: 0.01 }); lamp(b, 0, 0.60, rz - 0.375, 0.026, -1, CODE.tail, '#a8211b', 0); b.use(MAT.steel, '#a3a19a'); b.bar([0.07, 0.34, rz + 0.02], [0.14, 0.02, rz + 0.05], 0.008, 5); }
}
export function bicycleLoad(b, lod, kind) {
  const rz = BIKE_Z - 0.47;
  if (kind === 'milk') { for (const d of [1, -1]) { b.use(MAT.steel, '#b5b7b6', { r: 0.35 }); b.loft([[d * 0.19, 0.38, rz], [d * 0.19, 0.42, rz], [d * 0.19, 0.68, rz], [d * 0.19, 0.76, rz], [d * 0.19, 0.80, rz], [d * 0.19, 0.83, rz]], [0.115, 0.125, 0.125, 0.07, 0.065, 0.075], undefined, lod === 2 ? 5 : lod ? 8 : 12, { L: [1, 0, 0], capA: true, capB: true }); } } else if (kind === 'sack') { sack(b, lod, 0, 0.77, rz - 0.03, Math.PI / 2, 0.9, '#d9d2bf'); } else sit(b, lod, 0.02, 0.77, rz - 0.02, 0.2, { yaw: Math.PI / 2, reach: 0.3, ...LADY, bottom: 'sari', skin: SLOT.skin2, look: 0.4, headYaw: -0.6 });
}

// ------------------------------------------------------------------ 125 cc motorcycle
export function motorcycle(b, lod) {
  const fz = 0.66, rz = -0.62, r = 0.305, n = lod === 2 ? 4 : lod ? 6 : 9;
  b.wheel(0, r, fz, r, 0.085, 'moto', lod, 0.5); b.wheel(0, r, rz, r, 0.10, 'moto', lod);
  b.part(PART.steer, 0, 0, 0.5, 0, () => {
    b.use(MAT.steel, '#9a9a98'); for (const d of [1, -1]) { b.bar([d * 0.085, r, fz], [d * 0.085, 0.62, fz - 0.10], 0.022, n); b.bar([d * 0.085, 0.60, fz - 0.095], [d * 0.085, 0.93, fz - 0.215], 0.017, n); }
    if (lod < 2) { b.use(MAT.iron, '#1a1a1b'); b.pipe([[-0.36, 1.03, 0.28], [-0.27, 1.06, 0.36], [-0.12, 1.02, 0.42], [0.12, 1.02, 0.42], [0.27, 1.06, 0.36], [0.36, 1.03, 0.28]], 0.012, n, lod ? 0 : 12); b.use(MAT.rubber, '#151515'); for (const d of [1, -1]) b.bar([d * 0.25, 1.06, 0.365], [d * 0.36, 1.03, 0.28], 0.019, n, 0.019, true); }
    b.use(MAT.paint, '#ffffff', { slot: SLOT.paint }); guard(b, lod, 0, r, fz, 0.345, 0.115, -1.2, 0.8, 0.5);
    b.use(MAT.plastic, '#1c1c1d'); b.ball(0, 0.90, 0.50, 0.105, 0.105, 0.085, lod ? 7 : 12, lod ? 4 : 7); lamp(b, 0, 0.90, 0.572, 0.082, 1, CODE.head, '#eceae0', lod);
    if (!lod) { b.use(MAT.plastic, '#232324'); b.box(0.2, 0.05, 0.07, { x: 0, y: 1.02, z: 0.47, bevel: 0.015 }); for (const d of [1, -1]) { lamp(b, d * 0.17, 0.89, 0.52, 0.03, 1, d > 0 ? CODE.left : CODE.right, '#d98a2a', 0); b.use(MAT.iron, '#1a1a1b'); b.bar([d * 0.22, 1.05, 0.38], [d * 0.30, 1.24, 0.35], 0.006, 4); b.use(MAT.chrome, '#8f9698'); b.at(d * 0.32, 1.26, 0.34, () => b.ball(0, 0, 0, 0.055, 0.036, 0.012, 8, 4)); } b.use(MAT.paint, '#ffffff', art('plate')); b.quad([-0.09, 0.70, fz + 0.09], [0.09, 0.70, fz + 0.09], [0.09, 0.745, fz + 0.075], [-0.09, 0.745, fz + 0.075]); }
  });
  b.use(MAT.paint, '#ffffff', { slot: SLOT.paint, r: 0.25 }); // tank and side panels
  b.loft([[0, 0.82, 0.36], [0, 0.835, 0.30], [0, 0.845, 0.12], [0, 0.80, -0.08], [0, 0.77, -0.13]], [0.045, 0.115, 0.135, 0.095, 0.05], [0.05, 0.10, 0.115, 0.075, 0.03], lod === 2 ? 5 : lod ? 7 : 12, { L: [1, 0, 0], capA: true, capB: true });
  if (lod < 2) { b.both(() => b.grid(4, 3, (u, v) => [0.115 - 0.02 * Math.abs(v - 0.5) - u * 0.02, 0.50 + v * 0.20 + u * 0.05, -0.02 - u * 0.36], { two: true })); }
  b.use(MAT.vinyl, '#191818'); b.loft([[0, 0.80, -0.06], [0, 0.80, -0.16], [0, 0.79, -0.42], [0, 0.835, -0.62], [0, 0.835, -0.78]], [0.08, 0.125, 0.135, 0.125, 0.08], [0.025, 0.045, 0.045, 0.045, 0.02], lod ? 6 : 10, { L: [1, 0, 0], capA: true, capB: true });
  b.use(MAT.paint, '#ffffff', { slot: SLOT.paint }); b.loft([[0, 0.76, -0.45], [0, 0.78, -0.78], [0, 0.80, -0.90]], [0.09, 0.075, 0.03], [0.05, 0.045, 0.02], lod ? 5 : 8, { L: [1, 0, 0], capB: true });
  b.use(MAT.iron, '#7e7d79', { r: 0.5 }); b.box(0.26, 0.24, 0.36, { x: 0, y: 0.36, z: 0.02, bevel: lod ? 0 : 0.05 });
  if (lod < 2) {
    b.use(MAT.iron, '#8b8a85', { r: 0.45 }); const f = lod ? 3 : 7; for (let i = 0; i < f; i++) b.at(0, 0.47 + i * (0.19 / f), 0.14 + i * 0.008, () => b.box(0.19, lod ? 0.04 : 0.013, 0.19), 0, -0.25);
    b.use(MAT.iron, '#19191a'); b.bar([0, 0.86, 0.40], [0, 0.40, 0.24], 0.022, n); b.bar([0, 0.82, 0.38], [0, 0.72, -0.2], 0.018, n); for (const d of [1, -1]) { b.bar([d * 0.10, 0.36, -0.08], [d * 0.09, r, rz], 0.021, n); b.bar([d * 0.09, 0.72, -0.30], [d * 0.10, 0.33, rz + 0.03], 0.016, n); b.use(MAT.iron, '#a4a29b'); b.pipe([[d * 0.105, 0.42, rz + 0.05], [d * 0.10, 0.62, rz + 0.17]], 0.03, n); b.use(MAT.iron, '#19191a'); }
    b.use(MAT.chrome, '#bdbab2'); b.pipe([[-0.05, 0.52, 0.24], [-0.09, 0.42, 0.31], [-0.13, 0.26, 0.22], [-0.145, 0.24, -0.1], [-0.15, 0.27, -0.28], [-0.155, 0.33, -0.78]], [0.018, 0.018, 0.018, 0.018, 0.019, 0.02, 0.03, 0.04, 0.042, 0.042, 0.038], n, 10);
    b.use(MAT.dark, '#1b1a19'); guard(b, lod, 0, r, rz, 0.35, 0.13, -1.5, 0.35, 0.5); b.use(MAT.iron, '#1f1f20'); b.box(0.40, 0.02, 0.03, { x: 0, y: 0.30, z: -0.06 }); b.box(0.40, 0.02, 0.03, { x: 0, y: 0.36, z: -0.38 });
    lamp(b, 0, 0.76, -0.905, 0.045, -1, CODE.tail, '#a91d17', lod); b.use(MAT.paint, '#ffffff', art('plate')); b.quad([0.10, 0.52, -0.93], [-0.10, 0.52, -0.93], [-0.10, 0.60, -0.92], [0.10, 0.60, -0.92]);
    if (!lod) { for (const d of [1, -1]) lamp(b, d * 0.13, 0.74, -0.86, 0.026, -1, d > 0 ? CODE.left : CODE.right, '#d98a2a', 0); b.use(MAT.chrome, '#c2c0b8'); b.pipe([[0.11, 0.80, -0.62], [0.13, 0.86, -0.86], [0, 0.88, -0.93], [-0.13, 0.86, -0.86], [-0.11, 0.80, -0.62]], 0.011, 6, 10); }
  }
}
export function motoRiders(b, lod, n) {
  const at = (z, y, i) => ({ hip: [0, y, z], footL: [0.17, 0.38, z + (i ? 0.02 : 0.10)], footR: [-0.17, 0.38, z + (i ? 0.02 : 0.10)], bottom: 'pants', knee: [0, 0.25, 1], sleeve: 'long' });
  person(b, lod, { ...at(-0.17, 0.915, 0), lean: 0.12, handL: [0.30, 1.07, 0.30], handR: [-0.30, 1.07, 0.30], hat: 'helmet', look: 0.25, face: 1 });
  if (n > 1) person(b, lod, { ...at(-0.46, 0.92, 1), lean: 0.10, handL: [0.17, 1.10, -0.10], handR: [-0.17, 1.12, -0.12], shirt: SLOT.shirt2, lower: SLOT.lower2, skin: SLOT.skin2, look: 0.5, face: 0, headYaw: 0.3 });
  if (n > 2) person(b, lod, { ...at(-0.74, 0.94, 2), lean: 0.05, handL: [0.18, 1.14, -0.40], handR: [-0.18, 1.12, -0.42], shirt: SLOT.shirt3, lower: SLOT.lower, skin: SLOT.skin3, look: 0.5, face: 0, hat: 'cap', headYaw: -0.4 });
}

// ------------------------------------------------------------------ battery auto-rickshaw (easy bike)
export function easybike(b, lod) {
  const fl = 0.36, W = 0.53, P = { slot: SLOT.paint }, n = lod ? 5 : 8, C = lod === 2;
  b.wheel(0, 0.25, 1.02, 0.25, 0.10, 'moto', lod, 0.96); for (const d of [1, -1]) b.wheel(d * 0.47, 0.25, -0.86, 0.25, 0.11, 'moto', lod);
  // Nose: one curved sheet from the floor to the windscreen.
  b.use(MAT.paint, '#ffffff', P);
  const nose = (x, y) => 1.31 - 0.16 * (x / 0.5) ** 2 - 0.05 * Math.abs((y - 0.68) / 0.32) ** 2;
  b.grid(C ? 4 : lod ? 6 : 12, C ? 2 : lod ? 4 : 8, (u, v) => { const x = (u - 0.5) * 2 * (0.46 + 0.07 * v), y = 0.44 + v * 0.55; return [x, y, nose(x, y)]; }, { two: !C });
  b.both(() => { // nose sides and rear quarter with wheel arch
    b.quad([0.53, 0.99, nose(0.53, 0.99)], [0.53, 0.99, 0.86], [0.46, 0.44, 0.94], [0.46, 0.44, nose(0.46, 0.44)].map((q) => q), { two: true });
    const zs = C ? [-0.10, -1.33] : [-0.10, -0.40, -0.56, -0.58, -0.66, -0.76, -0.86, -0.96, -1.06, -1.14, -1.16, -1.33];
    b.grid(zs.length - 1, C ? 1 : 3, (u, v) => { const z = zs[Math.round(u * (zs.length - 1))], q = Math.abs(z + 0.86) < 0.3 ? 0.25 + Math.sqrt(Math.max(0, 0.3 ** 2 - (z + 0.86) ** 2)) : fl - 0.04, bot = Math.max(fl - 0.04, q), top = 0.80; return [W + 0.02 * Math.sin(v * Math.PI), bot + (top - bot) * v, z]; }, { two: !lod });
    b.box(0.05, 0.06, 1.05, { x: W - 0.03, y: fl - 0.02, z: 0.40 });
  });
  b.use(MAT.oldpaint, '#2a2f2b'); b.box(W * 2 - 0.03, 0.05, 2.25, { x: 0, y: fl - 0.03, z: -0.18 });
  // Tail panel with the owner's painted name.
  b.use(MAT.paint, '#ffffff', P); b.quad([W, fl - 0.05, -1.34], [-W, fl - 0.05, -1.34], [-W, 0.98, -1.37], [W, 0.98, -1.37], { two: true });
  b.use(MAT.paint, '#ffffff', art('names')); b.quad([0.45, 0.72, -1.366], [-0.45, 0.72, -1.366], [-0.45, 0.90, -1.374], [0.45, 0.90, -1.374]); b.quad([-0.38, 1.64, 0.86], [0.38, 1.64, 0.86], [0.38, 1.735, 0.83], [-0.38, 1.735, 0.83]);
  // Roof: vinyl over a frame, dark piping, small fringe.
  const roof = (u, v, d = 0) => { const x = (u - 0.5) * 2, k = 1 - Math.abs(x) ** 3.4; return [x * 0.575, 1.68 + 0.085 * k - 0.05 * Math.max(0, v - 0.86) / 0.14 - 0.03 * Math.max(0, 0.1 - v) / 0.1 - d, 0.86 - v * 2.25]; };
  b.use(MAT.vinyl, '#ffffff', { slot: SLOT.trim, dust: 0.8 }); b.grid(C ? 4 : lod ? 6 : 12, C ? 1 : lod ? 4 : 9, (u, v) => roof(u, v), {});
  b.use(MAT.cloth, '#9a8a6a'); b.grid(C ? 2 : 6, 1, (u, v) => roof(u, v, 0.02), { flip: true });
  b.use(MAT.paint, '#fff', { slot: SLOT.paint }); b.quad([0.54, 0.98, -1.37], [-0.54, 0.98, -1.37], [-0.56, 1.63, -1.38], [0.56, 1.63, -1.38], { two: true, rect: [0, 0, 1, 1] });
  b.use(MAT.glass, '#59656a', { dust: 0.6 }); b.quad([0.36, 1.10, -1.386], [-0.36, 1.10, -1.386], [-0.36, 1.50, -1.392], [0.36, 1.50, -1.392]);
  // Windscreen, dusty glass seen edge-on.
  const ws = (x, y) => 1.20 - 0.14 * (x / 0.5) ** 2 - (y - 0.99) * 0.42;
  if (C) { b.use(MAT.glass, '#4c5a5c'); b.quad([-0.5, 0.99, 1.10], [0.5, 0.99, 1.10], [0.52, 1.64, 0.86], [-0.52, 1.64, 0.86]); b.use(MAT.vinyl, SEATS); b.box(0.98, 0.42, 0.9, { x: 0, y: 0.6, z: -0.7 }); b.use(MAT.dark, '#1a1a18'); for (const d of [1, -1]) for (const z of [0.86, 0.05, -1.3]) b.bar([d * 0.53, 0.5, z], [d * 0.54, 1.66, z], 0.022, 3); return; }
  b.use(MAT.dark, '#1a1b1a', { r: 0.5 }); b.pipe([[-0.50, 0.99, ws(0.5, 0.99)], [-0.53, 1.64, ws(0.5, 1.64)], [0, 1.67, ws(0, 1.67)], [0.53, 1.64, ws(0.5, 1.64)], [0.50, 0.99, ws(0.5, 0.99)], [0, 0.99, ws(0, 0.99)], [-0.50, 0.99, ws(0.5, 0.99)]], 0.019, 5);
  b.use(MAT.glass, '#9aa5a4', { code: CODE.pane }); b.grid(6, 1, (u, v) => { const x = (u - 0.5) * (1.0 + 0.06 * v), y = 0.99 + v * 0.65; return [x, y, ws(x, y)]; }, { two: true });
  b.use(MAT.chrome, '#cdccc6'); // pipes: pillars, side rails, front loop
  b.both(() => {
    b.pipe([[0.53, fl, 0.84], [0.535, 0.99, 0.86], [0.54, 1.67, 0.80]], 0.019, n); b.pipe([[0.53, fl, 0.06], [0.54, 1.68, 0.05]], 0.017, n); b.pipe([[0.53, 0.8, -0.12], [0.545, 1.68, -0.14]], 0.017, n); b.pipe([[0.53, 0.8, -1.32], [0.55, 1.65, -1.34]], 0.017, n);
    b.pipe([[0.535, 1.02, -0.12], [0.565, 1.02, -0.4], [0.565, 1.02, -1.05], [0.535, 1.02, -1.33]], 0.014, n, lod ? 0 : 8);
    if (!lod) { b.pipe([[0.54, 0.62, 0.84], [0.60, 0.60, 0.70], [0.60, 0.60, 0.22], [0.54, 0.62, 0.06]], 0.013, 6, 10); for (let i = 1; i < 6; i++) { b.part(PART.none, 0, 0, 0, 0, () => b.ball(0.5375, 0.99 + i * 0.105, 0.862 - i * 0.0095, 0.025, 0.018, 0.025, 7, 4)); } }
  });
  b.pipe([[-0.50, 0.56, 1.18], [-0.40, 0.55, 1.33], [0, 0.54, 1.42], [0.40, 0.55, 1.33], [0.50, 0.56, 1.18]], 0.018, n, lod ? 0 : 12); b.pipe([[-0.34, 0.55, 1.36], [-0.20, 0.72, 1.385], [0, 0.86, 1.39], [0.20, 0.72, 1.385], [0.34, 0.55, 1.36]], 0.012, n, lod ? 0 : 12);
  // Lamps.
  b.use(MAT.chrome, '#d6d5cf'); b.at(0, 0.80, 1.28, () => b.ball(0, 0, 0, 0.105, 0.105, 0.06, lod ? 8 : 14, 6)); lamp(b, 0, 0.80, 1.335, 0.085, 1, CODE.head, '#f0eee4', lod);
  for (const d of [1, -1]) { lamp(b, d * 0.33, 0.80, nose(0.33, 0.8) + 0.008, 0.045, 1, d > 0 ? CODE.left : CODE.right, '#d98a2a', lod); lamp(b, d * 0.42, 0.55, -1.352, 0.05, -1, CODE.tail, '#a91d17', lod); lamp(b, d * 0.28, 0.55, -1.352, 0.036, -1, d > 0 ? CODE.left : CODE.right, '#d98a2a', lod); }
  // Benches: driver, then two facing rows.
  b.use(MAT.vinyl, SEATS); b.box(0.92, 0.09, 0.36, { x: 0, y: 0.71, z: 0.24, bevel: 0.03 }); b.at(0, 0.98, 0.02, () => b.box(0.92, 0.42, 0.06, { bevel: 0.025 }), 0, -0.1); b.box(0.96, 0.09, 0.36, { x: 0, y: 0.66, z: -1.10, bevel: 0.03 }); b.box(0.96, 0.44, 0.06, { x: 0, y: 0.94, z: -1.31, bevel: 0.025 }); b.box(0.96, 0.09, 0.30, { x: 0, y: 0.66, z: -0.24, bevel: 0.03 });
  b.use(MAT.paint, '#ffffff', P); b.box(0.92, 0.28, 0.30, { x: 0, y: 0.52, z: 0.24, skip: 'Yy' }); b.box(0.96, 0.24, 0.30, { x: 0, y: 0.50, z: -1.12, skip: 'Yy' });
  b.part(PART.steer, 0, 0, 0.96, 0, () => { b.use(MAT.iron, '#1b1b1c'); b.bar([0, 0.4, 1.0], [0, 1.02, 0.78], 0.024, n); b.pipe([[-0.33, 1.06, 0.56], [-0.24, 1.08, 0.64], [0, 1.05, 0.74], [0.24, 1.08, 0.64], [0.33, 1.06, 0.56]], 0.013, n, lod ? 0 : 10); if (!lod) { b.use(MAT.plastic, '#17181a'); b.box(0.17, 0.08, 0.09, { x: 0, y: 1.10, z: 0.74, bevel: 0.02 }); b.use(MAT.paint, '#b52a24'); b.bar([0, 0.42, 1.0], [0, 0.66, 0.92], 0.036, 8); } guard(b, lod, 0, 0.25, 1.02, 0.30, 0.13, -1.1, 0.9, 0.5); });
  if (!lod) {
    b.use(MAT.cloth, '#ffffff', { slot: SLOT.trim }); // fringe and mirror pair, coloured LED string
    for (let i = 0; i < 16; i++) for (const d of [1, -1]) { const z = 0.8 - i * 0.135; b.part(PART.flutter, d * 0.572, 1.66, z, 0.15, () => b.quad([d * 0.574, 1.60, z + 0.035 * d], [d * 0.574, 1.60, z - 0.035 * d], [d * 0.574, 1.675, z - 0.06 * d], [d * 0.574, 1.675, z + 0.06 * d], { two: true })); }
    for (const d of [1, -1]) { b.use(MAT.iron, '#1a1a1a'); b.pipe([[d * 0.53, 1.16, 1.02], [d * 0.64, 1.22, 1.05]], 0.007, 4); b.use(MAT.chrome, '#9aa2a4'); b.ball(d * 0.66, 1.25, 1.05, 0.05, 0.075, 0.012, 8, 5); }
    for (let i = 0; i < 9; i++) { b.use(MAT.plastic, ['#c62f2f', '#2f8f4a', '#3a5fc2', '#d9b13a'][i % 4], { code: CODE.fairy }); b.ball(-0.4 + i * 0.1, 1.615, 0.885, 0.013, 0.013, 0.01, 5, 3); }
    b.use(MAT.plastic, '#15151a'); b.box(0.18, 0.07, 0.16, { x: 0, y: 0.44, z: -0.62 }); b.use(MAT.paint, '#fff', { cell: 'sticker' }); b.quad([-0.07, 0.60, nose(0, 0.6) + 0.006], [0.07, 0.60, nose(0, 0.6) + 0.006], [0.07, 0.70, nose(0, 0.7) + 0.006], [-0.07, 0.70, nose(0, 0.7) + 0.006]);
  }
}
export const easyDriver = (b, lod) => person(b, lod, { hip: [-0.10, 0.85, 0.22], footL: [0.06, 0.44, 0.74], footR: [-0.24, 0.44, 0.72], handL: [0.22, 1.10, 0.60], handR: [-0.29, 1.09, 0.58], lean: 0.10, bottom: 'pants', sleeve: 'long', face: 1, look: 0.3 });
export function easyPassengers(b, lod, kind) {
  const s = 0.70, f = 0.36, a = { shirt: SLOT.shirt2, lower: SLOT.lower2, skin: SLOT.skin2, look: 0.45 }, c = { shirt: SLOT.shirt3, skin: SLOT.skin3, look: 0.5 };
  sit(b, lod, 0.28, s, -1.10, f, { ...a, face: 0, bottom: 'pants', headYaw: 0.4 }); if (kind) sit(b, lod, -0.26, s, -1.10, f, { ...LADY, skin: SLOT.skin3, look: 0.4, headYaw: -0.3 });
  if (kind > 1) { sit(b, lod, 0.26, s, -0.24, f, { ...c, yaw: Math.PI, face: 2, hat: 'cap', headYaw: 0.4 }); sit(b, lod, -0.26, s, -0.24, f, { ...a, yaw: Math.PI, face: 0, sleeve: 'long' }); sit(b, lod, 0.30, 0.75, 0.24, f, { ...c, face: 0, reach: 0.4 }); }
}

// ------------------------------------------------------------------ CNG three-wheeler
export function cng(b, lod) {
  const P = { slot: SLOT.paint }, C = lod === 2, n = lod ? 5 : 8, fl = 0.30;
  b.wheel(0, 0.205, 0.99, 0.205, 0.10, 'moto', lod, 0.92); for (const d of [1, -1]) b.wheel(d * 0.535, 0.22, -0.74, 0.22, 0.12, 'moto', lod);
  b.use(MAT.paint, '#ffffff', P);
  // Rounded nose, narrow at the bumper and full width at the screen.
  const nose = (u, v) => { const x = (u - 0.5) * 2, w = 0.36 + 0.24 * v ** 0.8, y = 0.34 + v * 0.62, bow = 1 - Math.abs(x) ** 2.6; return [x * w, y, 0.72 + bow * (0.55 - 0.16 * v) - 0.02 * v]; };
  b.grid(C ? 5 : lod ? 8 : 14, C ? 2 : lod ? 4 : 8, nose, { two: !C });
  // Sides: sill, quarter panel with arch, sloping engine lid.
  b.both(() => {
    const zs = C ? [0.70, -0.30, -1.24] : [0.70, 0.40, 0.05, -0.30, -0.46, -0.50, -0.58, -0.66, -0.74, -0.82, -0.90, -0.98, -1.02, -1.12, -1.24];
    b.grid(zs.length - 1, C ? 1 : 3, (u, v) => { const z = zs[Math.round(u * (zs.length - 1))], ar = Math.abs(z + 0.74) < 0.265 ? 0.215 + Math.sqrt(Math.max(0, 0.265 ** 2 - (z + 0.74) ** 2)) * 0.92 : fl - 0.05, bot = Math.max(fl - 0.05, ar), top = z > -0.28 ? 0.50 + 0.10 * Math.min(1, Math.max(0, (z + 0.28) / 0.9)) : 0.88, w = 0.605 + 0.03 * Math.sin(v * 2.6) - Math.max(0, -z - 1.0) * 0.25; return [w, bot + (Math.max(top, bot + 0.02) - bot) * v, z]; }, { two: !lod });
  });
  b.grid(C ? 2 : lod ? 5 : 10, C ? 1 : 4, (u, v) => { const x = (0.5 - u) * 2; return [x * 0.56, 0.27 + v * 0.62, -1.24 - 0.07 * (1 - x ** 4) + 0.06 * v]; }, {});
  // Cloth roof with a soft crown, wrapping down over the rear.
  const RF = (u, v, d = 0) => { const x = (u - 0.5) * 2, k = (1 - Math.abs(x) ** 4) ** 0.5; return [x * (0.622 - d), 1.50 + 0.16 * k - 0.10 * (1 - k) - 0.07 * v ** 5 - d, 0.64 - v * 1.80 - 0.05 * k * v]; };
  const BK = (u, v, d = 0) => { const x = (u - 0.5) * 2, t = RF(u, 1), b0 = [x * 0.585, 0.86, -1.235 - 0.05 * (1 - x ** 4)], m = v; return [t[0] + (b0[0] - t[0]) * m, t[1] + (b0[1] - t[1]) * m, t[2] + (b0[2] - t[2]) * m - 0.05 * Math.sin(m * 2.4) + d]; };
  b.use(MAT.vinyl, '#ffffff', { slot: SLOT.trim, r: 0.7, dust: 0.9 }); b.grid(C ? 5 : lod ? 7 : 14, C ? 3 : lod ? 6 : 14, (u, v) => { const p = RF(u, v); if (!lod) p[1] -= 0.012 * Math.sin(v * Math.PI * 5) ** 2; return p; }, {});
  b.grid(C ? 4 : lod ? 6 : 12, C ? 1 : lod ? 2 : 6, (u, v) => BK(u, v), {});
  b.both(() => b.quad([0.612, 0.88, -0.62], [0.590, 0.87, -1.23], [0.612, 1.33, -1.155], [0.619, 1.41, -0.62], { two: true }));
  b.use(MAT.glass, '#2c3335', { dust: 0.7 }); b.grid(C ? 1 : 4, 1, (u, v) => BK(0.28 + u * 0.44, 0.18 + v * 0.36, -0.012), {});
  b.use(MAT.cloth, '#2c2a25'); b.grid(C ? 3 : 7, C ? 2 : 6, (u, v) => RF(u, v, 0.02), { flip: true }); b.grid(4, 2, (u, v) => BK(u, v, 0.02), { flip: true });
  if (C) { b.use(MAT.glass, '#46545a'); b.quad([-0.56, 0.95, 0.90], [0.56, 0.95, 0.90], [0.56, 1.50, 0.66], [-0.56, 1.50, 0.66]); b.use(MAT.dark, '#22261f'); b.box(1.1, 0.62, 1.3, { x: 0, y: 1.02, z: -0.5, skip: 'yY' }); return; }
  // Windscreen frame and wiper; the pane itself is only hinted at so the driver shows.
  const ws = (x, y) => 1.075 - 0.28 * (x / 0.6) ** 2 - (y - 0.95) * 0.46;
  b.use(MAT.dark, '#141513', { r: 0.5 }); b.pipe([[-0.59, 0.95, ws(0.57, 0.95)], [-0.585, 1.48, ws(0.57, 1.48)], [-0.3, 1.54, ws(0.3, 1.54)], [0, 1.555, ws(0, 1.555)], [0.3, 1.54, ws(0.3, 1.54)], [0.585, 1.48, ws(0.57, 1.48)], [0.59, 0.95, ws(0.57, 0.95)], [0.3, 0.955, ws(0.3, 0.955)], [0, 0.96, ws(0, 0.96)], [-0.3, 0.955, ws(0.3, 0.955)], [-0.59, 0.95, ws(0.57, 0.95)]], 0.021, 5);
  b.use(MAT.glass, '#9aa5a4', { code: CODE.pane }); b.grid(6, 1, (u, v) => { const x = (u - 0.5) * 1.16, y = 0.96 + v * 0.53; return [x, y, ws(x, y)]; }, { two: true }); b.use(MAT.dark, '#141513');
  if (!lod) b.pipe([[0.06, 1.50, ws(0.06, 1.5) + 0.02], [-0.12, 1.12, ws(0.12, 1.12) + 0.02]], 0.007, 4);
  // Cages: the welded grilles every CNG wears.
  b.use(MAT.steel, '#cfd0c8', { cell: 'mesh', code: CODE.cut, r: 0.5 });
  b.both(() => { b.quad([0.612, 0.60, 0.62], [0.612, 0.60, 0.02], [0.612, 1.40, 0.02], [0.612, 1.40, 0.56], { two: true, rect: [0, 0, 0.9, 1] }); b.quad([0.612, 0.60, -0.02], [0.612, 0.88, -0.62], [0.612, 1.40, -0.62], [0.612, 1.40, -0.02], { two: true }); });
  b.quad([0.55, 0.92, -0.06], [-0.55, 0.92, -0.06], [-0.55, 1.46, -0.06], [0.55, 1.46, -0.06], { two: true });
  b.use(MAT.paint, '#ffffff', P);
  b.both(() => { b.pipe([[0.60, 0.95, 0.76], [0.605, 1.46, 0.55]], 0.021, n); b.bar([0.612, 0.55, 0.0], [0.612, 1.48, 0.0], 0.019, n); b.bar([0.612, 0.86, -0.64], [0.612, 1.46, -0.64], 0.02, n); b.bar([0.612, 1.41, 0.58], [0.612, 1.41, -0.64], 0.016, n); b.bar([0.612, 0.60, 0.68], [0.612, 0.60, 0.0], 0.014, n); b.bar([0.612, 1.0, 0.66], [0.612, 1.0, -0.62], 0.013, n); if (!lod) for (const z of [0.42, 0.21, -0.2, -0.4]) b.bar([0.614, 0.62, z], [0.614, 1.4, z], 0.007, 4); });
  b.use(MAT.oldpaint, '#23302a'); b.box(1.14, 0.05, 1.95, { x: 0, y: fl - 0.02, z: -0.22 });
  b.use(MAT.vinyl, '#3a2d27'); b.box(0.66, 0.10, 0.36, { x: 0, y: 0.66, z: 0.18, bevel: 0.03 }); b.box(1.08, 0.11, 0.42, { x: 0, y: 0.62, z: -0.78, bevel: 0.035 }); b.at(0, 0.96, -1.0, () => b.box(1.08, 0.52, 0.09, { bevel: 0.035 }), 0, -0.12);
  b.use(MAT.paint, '#ffffff', P); b.box(0.62, 0.32, 0.30, { x: 0, y: 0.45, z: 0.18, skip: 'yY' }); b.box(1.06, 0.30, 0.34, { x: 0, y: 0.42, z: -0.80, skip: 'yY' });
  lamp(b, 0, 0.60, 1.225, 0.085, 1, CODE.head, '#efece0', lod); b.use(MAT.chrome, '#c9c8c0'); b.at(0, 0.60, 1.19, () => b.ball(0, 0, 0, 0.098, 0.098, 0.045, lod ? 8 : 14, 5));
  for (const d of [1, -1]) { lamp(b, d * 0.30, 0.68, 1.052, 0.034, 1, d > 0 ? CODE.left : CODE.right, '#d98a2a', lod); lamp(b, d * 0.44, 0.50, -1.285, 0.05, -1, CODE.tail, '#a91d17', lod); lamp(b, d * 0.44, 0.62, -1.28, 0.036, -1, d > 0 ? CODE.left : CODE.right, '#d98a2a', lod); }
  b.use(MAT.iron, '#1c1d1b'); b.pipe([[-0.36, 0.36, 1.10], [-0.2, 0.36, 1.27], [0.2, 0.36, 1.27], [0.36, 0.36, 1.10]], 0.018, n); b.box(1.06, 0.07, 0.05, { x: 0, y: 0.27, z: -1.32, bevel: 0.015 });
  b.use(MAT.paint, '#ffffff', art('plate')); b.quad([0.17, 0.38, -1.318], [-0.17, 0.38, -1.318], [-0.17, 0.46, -1.31], [0.17, 0.46, -1.31]); b.use(MAT.paint, '#ffffff', art('names')); b.quad([-0.40, 1.555, 0.655], [0.40, 1.555, 0.655], [0.40, 1.64, 0.62], [-0.40, 1.64, 0.62]);
  b.part(PART.steer, 0, 0, 0.92, 0, () => { b.use(MAT.iron, '#1b1b1c'); b.bar([0, 0.4, 0.95], [0, 0.98, 0.66], 0.022, n); b.pipe([[-0.28, 1.0, 0.50], [-0.16, 1.03, 0.58], [0, 1.0, 0.64], [0.16, 1.03, 0.58], [0.28, 1.0, 0.50]], 0.013, n, lod ? 0 : 10); b.use(MAT.paint, '#fff', P); guard(b, lod, 0, 0.205, 0.99, 0.255, 0.13, -1.2, 1.2, 0.5); });
  if (!lod) for (const d of [1, -1]) { b.use(MAT.iron, '#1a1a1a'); b.pipe([[d * 0.60, 1.0, 0.74], [d * 0.71, 1.05, 0.80]], 0.007, 4); b.use(MAT.chrome, '#939b9d'); b.ball(d * 0.725, 1.09, 0.80, 0.045, 0.07, 0.012, 8, 5); }
}
export const cngDriver = (b, lod) => person(b, lod, { hip: [0, 0.80, 0.16], footL: [0.17, 0.38, 0.60], footR: [-0.17, 0.38, 0.62], handL: [0.25, 1.03, 0.52], handR: [-0.25, 1.03, 0.52], lean: 0.08, bottom: 'pants', face: 1, look: 0.35, hat: 'cap' });
export function cngPassengers(b, lod, kind) { sit(b, lod, 0.27, 0.675, -0.82, 0.31, { shirt: SLOT.shirt2, lower: SLOT.lower2, skin: SLOT.skin2, bottom: 'pants', face: 0, headYaw: 0.5, look: 0.4 }); if (kind) sit(b, lod, -0.25, 0.675, -0.82, 0.31, { ...LADY, skin: SLOT.skin3, headYaw: -0.4, look: 0.4 }); }

// ------------------------------------------------------------------ nosimon: a pump engine on three wheels
export function nosimon(b, lod) {
  const n = lod === 2 ? 3 : lod ? 5 : 8, by = 0.80;
  b.wheel(0, 0.31, 1.46, 0.31, 0.12, 'moto', lod, 1.36); for (const d of [1, -1]) b.wheel(d * 0.63, 0.34, -0.92, 0.34, 0.17, 'truck', lod);
  b.use(MAT.iron, '#27455f'); for (const d of [1, -1]) { b.box(0.06, 0.09, 3.0, { x: d * 0.30, y: 0.60, z: -0.30 }); b.bar([d * 0.30, 0.60, 1.2], [d * 0.05, 0.80, 1.34], 0.03, n); } b.box(1.1, 0.08, 0.10, { x: 0, y: 0.36, z: -0.92 }); b.box(0.66, 0.07, 0.09, { x: 0, y: 0.60, z: 0.35 });
  // Engine: green-grey block, water hopper, two flywheels, fuel tank, upright exhaust.
  b.part(PART.shake, 0, 0.6, 0.85, 0.35, () => {
    b.use(MAT.iron, '#4c6b58', { r: 0.6 }); b.box(0.30, 0.34, 0.56, { x: 0, y: 0.80, z: 0.84, bevel: lod ? 0 : 0.03 }); b.box(0.26, 0.17, 0.20, { x: 0, y: 1.03, z: 0.84, bevel: lod ? 0 : 0.02 });
    if (lod < 2) { b.use(MAT.paint, '#a5301f'); b.at(0, 1.05, 0.60, () => b.loft([[-0.15, 0, 0], [0.15, 0, 0]], 0.085, 0.085, lod ? 7 : 12, { capA: true, capB: true })); b.use(MAT.iron, '#5a3c2c'); b.pipe([[-0.10, 0.92, 1.12], [-0.12, 1.0, 1.2], [-0.13, 1.42, 1.18], [-0.13, 1.50, 1.12]], [0.022, 0.022, 0.04, 0.026], n); b.use(MAT.steel, '#99958a'); b.bar([0, 0.80, 1.12], [0, 0.80, 1.24], 0.06, n, 0.05, true); }
  });
  for (const d of [1, -1]) b.part(PART.fly, d * 0.21, 0.78, 0.92, 0.23, () => { b.use(MAT.iron, d > 0 ? '#38393a' : '#7b3326'); b.at(d * 0.21, 0.78, 0.92, () => { b.lathe([[-0.03, 0.18], [-0.03, 0.235], [0.03, 0.235], [0.03, 0.18]], lod === 2 ? 7 : lod ? 10 : 18); b.use(MAT.iron, '#6b6d6a', { cell: 'hubtruck', dust: 0.4 }); b.disc(0.19, 0.015 * d, d, lod ? 8 : 14); }); });
  if (lod < 2) { b.use(MAT.rubber, '#1c1a18'); for (const y of [0.225, -0.225]) b.bar([0.25, 0.78 + y, 0.92], [0.25, 0.45 + y * 0.45, -0.10], 0.018, 4); b.use(MAT.iron, '#5b5d5a'); b.at(0.25, 0.45, -0.1, () => b.lathe([[-0.03, 0.0], [-0.03, 0.10], [0.03, 0.10], [0.03, 0]], 12)); }
  // Driver's perch and the long tiller bars.
  b.use(MAT.vinyl, '#6a4327'); b.box(0.54, 0.07, 0.30, { x: 0, y: 0.94, z: 0.22, bevel: lod ? 0 : 0.02 }); b.use(MAT.iron, '#27455f'); b.box(0.46, 0.28, 0.22, { x: 0, y: 0.77, z: 0.22 });
  b.part(PART.steer, 0, 0, 1.36, 0, () => { b.use(MAT.iron, '#23231f'); for (const d of [1, -1]) { b.bar([d * 0.08, 0.31, 1.46], [d * 0.08, 0.86, 1.33], 0.022, n); b.pipe([[d * 0.06, 0.95, 1.32], [d * 0.30, 1.12, 1.10], [d * 0.33, 1.16, 0.62]], 0.015, n); } b.box(0.24, 0.05, 0.09, { x: 0, y: 0.88, z: 1.33 }); lamp(b, 0, 0.98, 1.43, 0.075, 1, CODE.head, '#eae7da', lod); b.use(MAT.iron, '#2a2a28'); b.at(0, 0.98, 1.40, () => b.ball(0, 0, 0, 0.085, 0.085, 0.05, 8, 4)); });
  // Timber bed with painted slatted sides.
  b.use(MAT.wood, '#c4b69c', { cell: 'planks' }); b.quad([-0.70, by, 0.02], [0.70, by, 0.02], [0.70, by, -1.86], [-0.70, by, -1.86]); b.use(MAT.wood, '#4d3d2c'); b.quad([0.70, by - 0.05, 0.02], [-0.70, by - 0.05, 0.02], [-0.70, by - 0.05, -1.86], [0.70, by - 0.05, -1.86]);
  const rails = lod === 2 ? 1 : 3;
  for (let i = 0; i < rails; i++) { const y = by + (rails === 1 ? 0.2 : 0.06 + i * 0.16), h = rails === 1 ? 0.40 : 0.115; b.use(MAT.oldpaint, '#ffffff', { slot: i % 2 ? SLOT.trim : SLOT.paint }); for (const d of [1, -1]) b.box(0.028, h, 1.90, { x: d * 0.71, y, z: -0.92, bevel: lod ? 0 : 0.006 }); b.box(1.44, h, 0.028, { x: 0, y, z: -1.87, bevel: lod ? 0 : 0.006 }); b.box(1.44, h, 0.028, { x: 0, y, z: 0.03 }); }
  if (lod < 2) { b.use(MAT.wood, '#6e5336'); for (const d of [1, -1]) for (const z of [-0.02, -0.65, -1.25, -1.82]) b.box(0.05, 0.48, 0.05, { x: d * 0.745, y: by + 0.18, z }); b.use(MAT.paint, '#ffffff', art('names')); b.quad([0.5, by + 0.17, -1.889], [-0.5, by + 0.17, -1.889], [-0.5, by + 0.275, -1.889], [0.5, by + 0.275, -1.889]); for (const d of [1, -1]) { b.use(MAT.iron, '#23231f'); b.box(0.10, 0.11, 0.02, { x: d * 0.60, y: by - 0.09, z: -1.865 }); lamp(b, d * 0.60, by - 0.09, -1.88, 0.035, -1, CODE.tail, '#a91d17', lod); } }
}
export const nosimonDriver = (b, lod) => person(b, lod, { hip: [0, 1.08, 0.20], footL: [0.27, 0.70, 0.62], footR: [-0.27, 0.70, 0.62], handL: [0.33, 1.20, 0.62], handR: [-0.33, 1.20, 0.62], lean: 0.14, bottom: 'lungi', face: 1, hat: 'gamcha', look: 0.3 });
export function nosimonLoad(b, lod, kind) {
  const y = 0.80;
  if (kind === 'sacks') { const n = lod === 2 ? 5 : 13; for (let i = 0; i < n; i++) { const r = lod === 2 ? 0 : Math.floor(i / 5), k = i % 5; sack(b, lod, ((k % 2) - 0.5) * 0.62 + r * 0.04, y + 0.01 + r * 0.21, -0.40 - k * 0.27 - r * 0.05, Math.PI / 2 + (k % 3) * 0.12, 1.15, i % 4 ? '#e9e3d3' : '#d3d9cf'); } } else {
    const o = [[0.42, -0.35, 0], [-0.42, -0.5, 1], [0.42, -0.95, 2], [-0.42, -1.15, 0], [0.1, -1.55, 1]];
    for (const [x, z, k] of o) sit(b, lod, x, y + 0.18, z, y, { yaw: x > 0.2 ? -Math.PI / 2 : x < -0.2 ? Math.PI / 2 : 0, reach: 0.34, shirt: [SLOT.shirt, SLOT.shirt2, SLOT.shirt3][k], skin: [SLOT.skin2, SLOT.skin3, SLOT.skin2][k], lower: SLOT.lower2, face: k, hat: [null, 'gamcha', 'cap'][k], look: 0.5, bottom: k ? 'lungi' : 'pants' });
    if (lod < 2) { b.use(MAT.wood, '#8b7355'); for (const d of [1, -1]) b.box(0.22, 0.05, 1.5, { x: d * 0.50, y: y + 0.20, z: -0.85 }); }
  }
}
void lerp3;
