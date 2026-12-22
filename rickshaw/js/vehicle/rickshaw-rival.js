// Opponents: the same kind of rickshaw in a light version. Paint, chrome, seats
// and driver are one mesh coloured per vertex; the pictures come from one small
// atlas that all rivals share. Four draw calls each: body, front wheel, rear
// wheels, windscreen.

import * as THREE from 'three';
import { clamp, lerp, makeRng, smooth, TAU } from '../core/util.js';
import { xf } from '../render/geo.js';
import { Parts, surf, bakeAO } from './rickshaw-parts.js';
import { FORM, roofY, screenAt, noseZ, AXIS } from './rickshaw-body.js';
import { buildFigure } from './rickshaw-people.js';

const PAINTS = [['#a3271d', '#e2b13c'], ['#1c4f95', '#e8c65a'], ['#c58a14', '#8f1d18'], ['#5a2a78', '#e2b13c'], ['#0f7f86', '#e9dfc0'], ['#b5532a', '#214f3a'], ['#d8d2c0', '#a3271d'], ['#22262b', '#d8a531']];
const SHIRTS = ['#8b9aa3', '#b0a58c', '#6f8f7a', '#a86f5c', '#53627e', '#c4b9a0', '#7c5a6a'], LUNGIS = ['#3d4f7a', '#5a3f36', '#2f5a4a', '#6a3a4a', '#4a4a50'], SKINS = ['#6b4128', '#5b3722', '#7a4c30'];

export function makeRivals(ctx, mats, art) {
  let kit = null;
  /** Atlas: white in the corner for plain parts, then sign, side pictures and rear pictures copied from the painted originals. */
  function shared() {
    if (kit) return kit;
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
    const rects = {}, src = art.map.image, take = (name, from, [u0, v0, u1, v1], x, y, w, h) => { const R = art.region(from), a = R.uv(u0, v1), b = R.uv(u1, v0), Z = art.size; g.drawImage(src, a[0] * Z, (1 - a[1]) * Z, (b[0] - a[0]) * Z, (a[1] - b[1]) * Z, x, y, w, h); rects[name] = [x + 1, y + 1, w - 2, h - 2]; };
    take('sign', 'brow', [0, 0, 1, 1], 4, 40, 300, 46); take('village', 'rear', [0.187, 0.36, 0.813, 0.90], 4, 92, 256, 116); take('bird', 'tubL', [0.09, 0.54, 0.91, 0.91], 4, 214, 256, 88); take('birdR', 'tubR', [0.09, 0.54, 0.91, 0.91], 4, 308, 256, 88); take('words', 'hood', [0.13, 0.15, 0.87, 0.38], 4, 402, 256, 58); take('scallop', 'valance', [0, 0, 1, 1], 270, 92, 200, 38); take('plate', 'plate', [0, 0, 1, 1], 270, 140, 150, 48);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.channel = 1;
    const white = [16 / S, 1 - 16 / S], atlas = { solid: () => white, region: (n) => { const [x, y, w, h] = rects[n]; return { uv: (u, v) => [(x + clamp(u, 0, 1) * w) / S, 1 - (y + (1 - clamp(v, 0, 1)) * h) / S], w: 1, h: 1 }; } };
    const glass = mats.glassMaterial(1.3);
    const W = wheels(atlas); kit = { atlas, map, mat: mats.rivalMaterial(map), glass, screen: windscreen(), front: W.front, rear: W.rear };
    return kit;
  }
  const paintS = surf(0.24, 0), chrome = surf(0.14, 1), black = surf(0.6, 0), rubber = surf(0.88, 0), seat = surf(0.42, 0), cloth = surf(0.86, 0), steel = surf(0.42, 0.8);
  function windscreen() { const G = new Parts(null); G.patch(paintS, (s, t) => { const h = lerp(0.07, 0.79, t), w = 0.425 - 0.20 * smooth(0.55, 0.79, h) ** 2; return screenAt((2 * s - 1) * w, h); }, 6, 5); const g = G.merged(), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) + 0.45) / 0.9, (p.getY(i) - 0.88) / 0.74); return g; }
  function wheels(atlas) {
    const one = (P, x, d) => { P.push(xf(x, 0, 0, 0, 0, Math.PI / 2)); P.lathe(rubber, [[0.168, -0.040], [0.205, -0.050], [0.250, -0.045], [0.268, -0.022], [0.268, 0.022], [0.250, 0.045], [0.205, 0.050], [0.168, 0.040]], 16, '#2a2624'); P.lathe(steel, d > 0 ? [[0.172, 0.040], [0.150, 0.018], [0.10, 0.006], [0.045, 0.026], [0, 0.045]] : [[0, -0.045], [0.045, -0.026], [0.10, -0.006], [0.150, -0.018], [0.172, -0.040]], 12, '#a4a5a1'); P.lathe(steel, d > 0 ? [[0, -0.01], [0.17, -0.030]] : [[0.17, 0.030], [0, 0.01]], 10, '#55534f'); P.pop(); };
    const F = new Parts(atlas), R = new Parts(atlas); one(F, 0, 1); one(R, 0.5, -1); one(R, -0.5, 1); return { front: F.merged(), rear: R.merged() };
  }
  const boxes = [[-0.57, 0.57, 1.66, 1.78, -1.28, 0.9, 0], [-0.46, 0.46, 0.38, 0.59, -0.35, -0.01, 0], [-0.44, 0.44, 0.38, 0.62, -1.16, -0.75, 0], [-0.5, 0.5, 0.31, 0.355, -1.25, 0.62, 0], [-0.5, 0.5, 0.4, 1.6, -1.292, -1.27, 0.1]];

  /** An opponent: { paint: colour or { body, trim }, seed }. Group with +Z forward on the ground; turn userData.wheels about X. */
  return function buildRival(_ctx, { paint, seed = 1 } = {}) {
    const k = shared(), rnd = makeRng(seed * 97 + 13), pick = (a) => a[Math.floor(rnd() * a.length) % a.length], base = pick(PAINTS), body = (typeof paint === 'string' ? paint : paint?.body) || base[0], trim = paint?.trim || base[1], P = new Parts(k.atlas), A = (n) => k.atlas.region(n);
    const roofC = new THREE.Color(rnd() < 0.5 ? body : trim).multiplyScalar(0.75).getStyle(), vinyl = pick(['#7c1717', '#23304a', '#5b3a1c', '#1f4434']);
    // Nose, dash, floor.
    P.patch(paintS, (s, t) => { const a = FORM.plan(s), x0 = 0.54 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / 3.3), z0 = 0.42 + 0.75 * Math.max(0, Math.sin(a)) ** (2 / 3.3), y = lerp(FORM.notch(x0), FORM.top(z0), t), [x, z] = FORM.nose(s, y); return [x, y, z]; }, 26, 5, { color: body, tint: (s, t) => (t > 0.5 && t < 0.66 ? [1.15, 1.1, 1] : [1, 1, 1]), back: { t: 0.02, step: 2, edges: 'tlr', color: body } });
    P.patch(paintS, (s, t) => { const q = 0.1 + 0.8 * s, a = FORM.plan(q), z0 = 0.42 + 0.75 * Math.max(0, Math.sin(a)) ** (2 / 3.3), y0 = FORM.top(z0), [x, z] = FORM.nose(q, y0); return [x * lerp(1, 0.9, t), y0 - 0.04 * t, lerp(z, Math.min(z - 0.02, 0.93), t)]; }, 12, 1, { color: body });
    P.patch(paintS, (s, t) => [0.485 - 0.97 * s, lerp(0.36, 0.80, t), 0.93], 1, 1, { color: body });
    P.box(black, 1.0, 0.03, 1.9, xf(0, 0.347, -0.30), '#4a463f', 'yYzZ'); P.box(paintS, 0.40, 0.29, 0.48, xf(0.29, 0.51, 0.69), body, 'xYz');
    P.both(() => { P.box(paintS, 0.06, 0.098, 0.92, xf(0.522, 0.334, -0.02), body); P.pipe(chrome, [[0.54, 0.318, -0.36], [0.615, 0.304, -0.33], [0.615, 0.304, -0.05], [0.54, 0.318, -0.02]], 0.011, 5, { color: '#d5d7d6', seg: 6 }); });
    // Windscreen frame.
    const fr = []; for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU - Math.PI / 2, e = (v, p) => Math.sign(v) * Math.abs(v) ** p, up = Math.sin(a) > 0; fr.push(screenAt(0.468 * e(Math.cos(a), up ? 0.55 : 0.28), 0.43 + 0.402 * e(Math.sin(a), up ? 0.62 : 0.28))); }
    P.pipe(paintS, fr, 0.028, 5, { color: body, closed: true, seg: 30 });
    // Seats, tub, hood.
    const pad = (w, h, d, m) => P.box(seat, w, h, d, m, vinyl); P.box(paintS, 0.94, 0.17, 0.37, xf(0, 0.445, -0.18), body, 'xXzZ'); pad(0.98, 0.09, 0.40, xf(0, 0.575, -0.18)); pad(0.44, 0.05, 0.15, xf(0, 0.80, -0.40, 0, Math.PI / 2)); P.box(paintS, 0.88, 0.19, 0.02, xf(0, 0.455, -0.74), body, 'z'); pad(0.9, 0.1, 0.44, xf(0, 0.6, -0.95)); pad(0.96, 0.06, 0.46, xf(0, 0.87, -1.19, 0, Math.PI / 2 - 0.1));
    for (const s of [1, -1]) {
      const zy = (u, t) => { const f = s > 0 ? u : 1 - u, z = lerp(-0.462, -1.21, f), dz = z + 0.8, lo = Math.abs(dz) < 0.32 ? Math.max(0.36, 0.27 + Math.sqrt(Math.max(0, 0.105 - dz * dz))) : 0.36; return [s * 0.562, lerp(lo, 0.735 + 0.165 * smooth(-0.455, -0.66, z), t), z]; };
      P.patch(paintS, zy, 14, 2, { color: body, back: { t: 0.01, step: 2, edges: 'bt', color: body } }); P.patch(paintS, (u, t) => [s * 0.5645, lerp(0.655, 0.855, t), s > 0 ? lerp(-0.60, -1.10, u) : lerp(-1.10, -0.60, u)], 1, 1, { art: A(s > 0 ? 'bird' : 'birdR') });
    }
    const rear = [[0.562, -1.21], [0.53, -1.275], [0.46, -1.30], [-0.46, -1.30], [-0.53, -1.275], [-0.562, -1.21]], seg = (s) => { const f = s * 5, i = Math.min(4, Math.floor(f)), q = f - i; return [lerp(rear[i][0], rear[i + 1][0], q), lerp(rear[i][1], rear[i + 1][1], q)]; };
    P.patch(paintS, (s, t) => { const [x, z] = seg(s); return [x, lerp(0.36, 0.90, t), z]; }, 5, 1, { color: body, back: { t: 0.02, edges: 't', color: body } }); P.patch(paintS, (s, t) => [0.33 - 0.66 * s, lerp(0.52, 0.86, t), -1.303], 1, 1, { art: A(rnd() < 0.6 ? 'village' : 'bird') }); P.patch(paintS, (s, t) => [0.17 - 0.34 * s, lerp(0.37, 0.475, t), -1.325], 1, 1, { art: A('plate') });
    P.patch(cloth, (s, t) => [0.555 - 1.11 * s, lerp(0.915, roofY(0.555 * (1 - 2 * s), -1.285), t), -1.288 - 0.012 * Math.sin(t * Math.PI)], 8, 3, { color: roofC, back: { t: 0.008, edges: '', color: '#3a3b33' } }); P.patch(cloth, (s, t) => [0.40 - 0.80 * s, lerp(0.97, 1.13, t), -1.306], 1, 1, { art: A('words') }); P.patch(surf(0.12, 0), (s, t) => [0.27 - 0.54 * s, lerp(1.27, 1.51, t), -1.306], 1, 1, { color: '#2a2f30' });
    // Roof, lining, scallops, sign.
    const nar = (z) => 1 - 0.075 * smooth(0.55, 0.93, z), rf = (s, t, o) => { const z = lerp(0.925, -1.285, t), a = 2 * s - 1, x = 0.6 * (1.13 * a - 0.13 * a ** 5) * nar(z); return [x, roofY(x / nar(z), z) - o, z]; };
    P.patch(cloth, (s, t) => rf(s, t, 0), 10, 10, { color: roofC, tint: (s) => { const e = Math.abs(2 * s - 1); return e > 0.75 ? [0.8, 0.8, 0.8] : [1.05, 1.05, 1.02]; } }); P.patch(cloth, (s, t) => rf(1 - s, t, 0.012), 6, 5, { color: '#8a8169' });
    const scal = (fn, n) => { for (let i = 0; i < n; i++) P.patch(cloth, (s, t) => { const [x, y, z] = fn((i + s) / n), d = (1 - t) * (0.036 + 0.036 * Math.abs(Math.sin(s * 4 * Math.PI))); return [x, y - d + 0.004, z]; }, 8, 1, { art: A('scallop'), artAt: (s, t) => [s, 1 - ((1 - t) * (0.036 + 0.036 * Math.abs(Math.sin(s * 4 * Math.PI)))) / 0.075] }); };
    for (const s of [-1, 1]) scal((u) => { const z = s < 0 ? lerp(-1.285, 0.925, u) : lerp(0.925, -1.285, u); return [s * 0.602 * nar(z), roofY(0.6, z), z]; }, 4); scal((u) => { const x = lerp(0.58, -0.58, u); return [x, roofY(x, -1.285), -1.295]; }, 2);
    P.patch(paintS, (s, t) => { const x = lerp(-0.50, 0.50, s); return [x, roofY(x / nar(0.925), 0.925) + 0.004 - (1 - t) * lerp(0.118, 0.06, smooth(0.6, 1, Math.abs(x) / 0.5)), 0.935]; }, 10, 1, { art: A('sign'), back: { t: 0.01, edges: 'b', color: roofC } });
    // Poles with a few turned rings, chrome guard, rails.
    const pole = (x, y0, z) => { const y1 = roofY(x, z) - 0.015, pr = [], n = y1 - y0 > 1 ? 9 : 6; for (let i = 0; i <= n; i++) { const y = lerp(0, y1 - y0, i / n), m = i % 2 ? 1.12 : 0.92; pr.push([0.02 * m, y]); } P.push(xf(x, y0, z)); P.lathe(chrome, pr, 6, '#d5d7d6', { tint: (t) => (Math.round(t * n) % 2 ? [1, 1, 1] : [0.55, 0.50, 0.48]) }); P.pop(); };
    P.both(() => { pole(0.46, 0.385, 0.36); pole(0.50, 0.38, -0.425); pole(0.485, 0.905, -1.2); });
    const gz = (x) => 1.342 - 0.30 * (Math.abs(x) / 0.60) ** 3.2, bar = (pts, sg, r = 0.0135) => P.pipe(chrome, pts, r, 5, { color: '#c8cac9', seg: sg, caps: false }), loop = (y0) => [[0.60, y0 + 0.03, 0.985], [0.575, y0, 1.035], [0.36, y0, gz(0.36)], [0, y0, gz(0)], [-0.36, y0, gz(0.36)], [-0.575, y0, 1.035], [-0.60, y0 + 0.03, 0.985]];
    bar(loop(0.735), 14); bar(loop(0.42), 14); P.both(() => { bar([[0.602, 0.75, 0.985], [0.602, 0.43, 0.985]], 1); bar([[0.44, 0.735, gz(0.44)], [0.44, 0.95, gz(0.44)], [0.38, 0.985, gz(0.38)], [0.20, 0.985, gz(0.2)]], 7); bar([[0.20, 0.735, gz(0.2)], [0.20, 0.985, gz(0.2)]], 1); bar([[0.2, 0.98, gz(0.2)], [0.166, 1.045, gz(0.166)], [0.088, 1.094, gz(0.088)], [0.004, 1.188, gz(0)]], 6); bar([[0.27, 0.42, gz(0.27)], [0.27, 0.735, gz(0.27)]], 1); });
    bar([[0.53, 0.40, -1.22], [0.53, 0.40, -1.372], [-0.53, 0.40, -1.372], [-0.53, 0.40, -1.22]], 9, 0.0155); bar([[0.552, 0.75, -0.47], [0.552, 0.92, -0.68], [0.552, 0.92, -1.2]], 6, 0.0115); bar([[-0.552, 0.75, -0.47], [-0.552, 0.92, -0.68], [-0.552, 0.92, -1.2]], 6, 0.0115); bar([[-0.455, 0.72, 0.35], [-0.51, 0.72, -0.05], [-0.505, 0.72, -0.415]], 4, 0.0095);
    // Lamps.
    const facing = (p, n) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...n).normalize()), new THREE.Vector3(1, 1, 1)), lamp = (p, n, r, col) => { P.push(facing(p, n)); P.lathe(chrome, [[r * 1.02, -0.03], [r * 1.18, 0], [r, r * 0.1]], 8, '#d5d7d6'); P.lathe(surf(0.12, 0.2), [[r, r * 0.05], [r * 0.6, r * 0.24], [0, r * 0.3]], 8, col); P.pop(); };
    for (const s of [1, -1]) { lamp([s * 0.335, 0.60, noseZ(0.335, 0.60) + 0.018], [s * 0.18, 0, 1], 0.072, '#cfd2cc'); lamp([s * 0.468, 0.70, -1.305], [s * 0.1, 0, -1], 0.036, '#a3150f'); lamp([s * 0.468, 0.60, -1.305], [s * 0.1, 0, -1], 0.036, '#c0660f'); }
    // Fork, bars, pod.
    const on = (t, x) => [x, AXIS.p.y + AXIS.d.y * t, AXIS.p.z + AXIS.d.z * t]; for (const x of [0.088, -0.088]) { P.rod(steel, on(0, x), on(0.46, x), 0.024, 6, '#8a8c89'); P.rod(paintS, on(0.46, x), on(0.76, x), 0.041, 8, '#a3150f'); }
    bar([[-0.30, 1.069, 0.442], [-0.10, 1.062, 0.580], [0, 1.0, 0.615], [0.10, 1.062, 0.580], [0.30, 1.069, 0.442]], 10, 0.012); P.rbox(black, 0.20, 0.13, 0.12, 0.02, xf(0, 1.10, 0.67, 0, 0.5), '#1c1d1f'); P.ball(black, 0.105, 0.105, 0.09, xf(0, 0.945, 0.77), '#141516', 10, 6);
    P.patch(chrome, (s, t) => { const a = lerp(0.1, Math.PI * 0.95, t), w = lerp(-0.068, 0.068, s); return [-w, 0.27 + Math.sin(a) * 0.31, 1.02 + Math.cos(a) * 0.31]; }, 1, 8, { color: '#cfd1d0', back: { t: 0.003, edges: '', color: '#6a6660' } });
    // Driver.
    const fig = buildFigure({ pose: 'drive', seed: seed + 5, det: 0.27, skin: pick(SKINS), shirt: pick(SHIRTS), cloth: pick(LUNGIS), gamcha: false, boxes: [] }); fig.geometry.deleteAttribute('skinIndex'); fig.geometry.deleteAttribute('skinWeight'); P.add(cloth, fig.geometry); fig.geometry.dispose();

    const geo = P.merged(); bakeAO([geo], boxes, 22);
    const g = new THREE.Group(); g.name = 'rival'; const mesh = (ge, m, y, z, cast = true) => { const o = new THREE.Mesh(ge, m); o.position.set(0, y, z); o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; };
    mesh(geo, k.mat, 0, 0); const wf = mesh(k.front, k.mat, 0.27, 1.02), wr = mesh(k.rear, k.mat, 0.27, -0.8), gl = mesh(k.screen, k.glass, 0, 0, false); gl.renderOrder = 10; gl.receiveShadow = false;
    g.userData = { wheels: [wf, wr], body, dispose() { geo.dispose(); g.removeFromParent(); } };
    return g;
  };
}
