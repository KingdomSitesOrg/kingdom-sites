// Village homes: corrugated tin on timber frames, half-plastered brick, mud
// walls under thatch. One recipe with many switches, so no two look alike.
// Local frame: +Z is the front, y = 0 is the floor, the ground is below it.

import { lerp, noise2, makeRng } from '../core/util.js';
import { LAYER as T, CUT as K, tint } from './rural-kit.js';
import { TIMBER, DOORS, card } from './rural-props.js';

const DARK = '#1d1915';

/** Four corners with their own UVs (roof slopes that taper). */
export function quadUV(B, L, p, uv, col, sh = null) {
  const a = p[0], b = p[1], c = p[2], d = p[3], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], t = tint(col);
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const i = B.vert(L, a[0], a[1], a[2], nx, ny, nz, uv[0][0], uv[0][1], t, sh ? sh[0] : 1); B.vert(L, b[0], b[1], b[2], nx, ny, nz, uv[1][0], uv[1][1], t, sh ? sh[1] : 1); B.vert(L, c[0], c[1], c[2], nx, ny, nz, uv[2][0], uv[2][1], t, sh ? sh[2] : 1);
  if (d) { B.vert(L, d[0], d[1], d[2], nx, ny, nz, uv[3][0], uv[3][1], t, sh ? sh[3] : 1); B.face(i, i + 1, i + 2, i + 3); } else B.tri(i, i + 1, i + 2);
}

/**
 * Wall in the plane z = 0 facing +z, from x0 to x1 and y0 to h, with openings
 * [{ a, b, y0, y1 }]. pick(i) gives [layer, colour] for each vertical strip.
 */
export function wall(B, x0, x1, y0, h, ops, cuts, pick) {
  const xs = [x0, x1, ...cuts.filter((c) => c > x0 + 0.05 && c < x1 - 0.05)];
  for (const o of ops) xs.push(o.a, o.b);
  xs.sort((a, b) => a - b);
  const ou = B._uk() * 3 || 0; let strip = -1, L, col, last = -1;
  const sorted = cuts.slice().sort((a, b) => a - b);
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1]; if (b - a < 1e-3) continue;
    const m = (a + b) / 2; strip = sorted.filter((c) => c < m).length;
    if (strip !== last) { [L, col] = pick(strip); last = strip; }
    const o = ops.find((q) => m > q.a && m < q.b), put = (p, q) => { if (q - p > 0.01) B.quad(L, [a, p, 0], [b, p, 0], [b, q, 0], [a, q, 0], col, [a + ou, p, b + ou, q], [1, 1, q > h - 0.02 ? 0.72 : 1, q > h - 0.02 ? 0.72 : 1]); };
    if (o) { put(y0, o.y0); put(o.y1, h); } else put(y0, h);
  }
}
/** Sides of an opening, so doors and windows sit back in the wall. */
function reveal(B, L, o, d, col) {
  B.quad(L, [o.a, o.y0, 0], [o.a, o.y0, -d], [o.a, o.y1, -d], [o.a, o.y1, 0], col); B.quad(L, [o.b, o.y0, -d], [o.b, o.y0, 0], [o.b, o.y1, 0], [o.b, o.y1, -d], col);
  B.quad(L, [o.a, o.y1, -d], [o.b, o.y1, -d], [o.b, o.y1, 0], [o.a, o.y1, 0], tint(col, 0.6)); B.quad(L, [o.a, o.y0, 0], [o.b, o.y0, 0], [o.b, o.y0, -d], [o.a, o.y0, -d], col);
}
/** Plank door in one or two leaves, sometimes standing open on a dark room. */
export function door(E, o, d, col, r, wallL, wallCol) {
  const { F, N } = E, w = o.b - o.a, h = o.y1 - o.y0, open = o.open ?? r() < 0.4, m = (o.a + o.b) / 2;
  reveal(F, wallL, o, d, wallCol);
  F.quad(T.smooth, [o.a, o.y0, -d], [o.b, o.y0, -d], [o.b, o.y1, -d], [o.a, o.y1, -d], open ? DARK : tint(col, 0.9));
  const leaf = (x, dir, ang) => {
    N.push(x, o.y0, -d + 0.03, dir > 0 ? -ang : ang); const lw = (w / 2 - 0.01) * dir, c = tint(col, r.range(0.85, 1.1));
    N.box(T.paint, lw / 2, h / 2, 0, w / 2 - 0.01, h, 0.035, c, 'xXZz'); for (const y of [0.16, 0.5, 0.86]) N.box(T.paint, lw / 2, h * y, 0.028, w / 2 - 0.05, 0.1, 0.022, tint(col, 0.8), 'YyZ', true); N.box(T.paint, lw * 0.5, h / 2, 0.026, 0.05, h - 0.05, 0.016, tint(col, 0.75), 'xXZ');
    if (dir > 0) { N.box(T.metal, lw * 0.9, h * 0.52, 0.035, 0.03, 0.16, 0.02, '#b8b0a2', 'xXYZ'); } N.pop();
  };
  leaf(o.a, 1, open ? r.range(1.1, 1.9) : 0); leaf(o.b, -1, open && r() < 0.7 ? r.range(1, 1.8) : 0);
  for (const x of [o.a - 0.035, o.b + 0.035]) N.box(T.beam, x, (o.y0 + o.y1) / 2, 0.015, 0.07, h, 0.06, '#a08c70', 'xXZ'); N.box(T.beam, m, o.y1 + 0.035, 0.015, w + 0.14, 0.07, 0.06, '#a08c70', 'YyZ', true); N.box(T.beam, m, o.y0 + 0.01, 0.0, w, 0.05, 0.1, '#8c7a62', 'YZ', true);
}
/** Window with an iron grille and wooden or tin shutters. */
export function windowIn(E, o, d, col, r, wallL, wallCol, { glass = false, lit = false, shade = false } = {}) {
  const { F, N } = E, w = o.b - o.a, h = o.y1 - o.y0, m = (o.a + o.b) / 2, cy = (o.y0 + o.y1) / 2;
  reveal(F, wallL, o, d, wallCol);
  const back = [[o.a, o.y0, -d], [o.b, o.y0, -d], [o.b, o.y1, -d], [o.a, o.y1, -d]];
  if (lit) F.quad(T.glow, ...back, '#8a5a24'); else F.quad(T.smooth, ...back, glass ? '#26364a' : DARK);
  if (glass) { for (const x of [o.a + 0.03, m, o.b - 0.03]) N.box(T.metal, x, cy, -d + 0.03, 0.045, h, 0.04, '#dcdcd8', 'xXZ'); for (const y of [o.y0 + 0.03, o.y1 - 0.03]) N.box(T.metal, m, y, -d + 0.03, w, 0.045, 0.04, '#dcdcd8', 'yYZ'); N.quad(T.smooth, [o.a, o.y0, -d + 0.012], [m, o.y0, -d + 0.012], [m, o.y1, -d + 0.012], [o.a, o.y1, -d + 0.012], '#38506a'); }
  const n = Math.max(3, Math.round(w / 0.13)); for (let i = 1; i < n; i++) N.bar(T.rust, [o.a + (w * i) / n, o.y0, -0.03], [o.a + (w * i) / n, o.y1, -0.03], 0.008, 3, glass ? '#c9c2b4' : '#8c6a54'); for (const y of [0.33, 0.66]) N.box(T.rust, m, o.y0 + h * y, -0.03, w, 0.02, 0.008, '#8c6a54', 'YyZ');
  if (!glass) for (const s of [-1, 1]) { // shutters folded back against the wall or half open
    const x = s < 0 ? o.a : o.b, a = r.range(1.75, 3.0) * (r() < 0.12 ? 0 : 1); N.push(x, o.y0, 0.02, s < 0 ? -a : a); const lw = (w / 2) * -s, c = tint(col, r.range(0.85, 1.1)); N.box(T.paint, lw / 2, h / 2, 0, w / 2, h, 0.03, c, 'xXYyZz'); for (const y of [0.12, 0.88]) N.box(T.paint, lw / 2, h * y, 0, w / 2 - 0.02, 0.07, 0.055, tint(col, 0.8), 'YyZz', true); N.pop(); }
  for (const x of [o.a - 0.03, o.b + 0.03]) N.box(T.beam, x, cy, 0.012, 0.06, h + 0.12, 0.05, '#a08c70', 'xXYZ'); for (const y of [o.y0 - 0.03, o.y1 + 0.03]) N.box(T.beam, m, y, 0.012, w, 0.06, 0.05, '#a08c70', 'YyZ', true);
  if (shade) F.box(T.concrete, m, o.y1 + 0.16, 0.26, w + 0.5, 0.07, 0.52, '#d8d2c4', 'xXYyZ');
}

/** Two-slope tin roof with the ridge along X, laid in slightly mismatched sheets. */
export function gableRoof(E, w, d, y, rise, { L = T.tin, col = '#fff', over = 0.45, litter = 0, r, sheets = true, lip = true, cx = 0, cz = 0, trim = '#c2ad8e' }) {
  const { F, N, C } = E, Z = d / 2 + over, sl = rise / (d / 2), eY = y - over * sl, rY = y + rise, len = Math.hypot(Z, rY - eY), n = sheets ? Math.max(2, Math.round(w / 2.4)) : 1;
  F.push(cx, 0, cz); N.push(cx, 0, cz); C.push(cx, 0, cz);
  for (const s of [1, -1]) {
    for (let i = 0; i < n; i++) {
      const a = (-w / 2 + (i * w) / n) * s, b = (-w / 2 + ((i + 1) * w) / n + (i < n - 1 ? 0.06 : 0)) * s, j = (r() - 0.5) * 0.05, t = tint(col, r.range(0.84, 1.1)), l = sheets && r() < 0.14 ? T.tinRust : L; F.par = litter * r.range(0.6, 1.2);
      F.quad(l, [a, eY + 0.012 * (i % 2) - j * 0.3, (Z + j) * s], [b, eY + 0.012 * (i % 2) - j * 0.3, (Z + j) * s], [b, rY + 0.012 * (i % 2), 0], [a, rY + 0.012 * (i % 2), 0], t, [Math.abs(a), 0, Math.abs(a) + w / n, len]);
    }
    F.par = 0; F.quad(T.tin, [(w / 2) * s, eY - 0.03, Z * s], [(-w / 2) * s, eY - 0.03, Z * s], [(-w / 2) * s, rY - 0.03, 0], [(w / 2) * s, rY - 0.03, 0], '#4c463d');
    if (lip) C.quad(K.wave, [(-w / 2) * s, eY - 0.034, Z * s], [(w / 2) * s, eY - 0.034, Z * s], [(w / 2) * s, eY + 0.012, Z * s], [(-w / 2) * s, eY + 0.012, Z * s], tint(col, 0.8), [0, 0, w, 1]);
    // Ridge cap and the timber you see under the eaves.
    const q = 0.17 / (d / 2); F.quad(L === T.tinRust ? T.tinRust : T.tin, [(-w / 2) * s, rY + 0.02 - rise * q, 0.17 * s], [(w / 2) * s, rY + 0.02 - rise * q, 0.17 * s], [(w / 2) * s, rY + 0.035, 0], [(-w / 2) * s, rY + 0.035, 0], tint(col, 0.9), [0.02, 0.3, 0.02, 0.5]);
    const k = Math.round(w / 1.25); for (let i = 0; i <= k; i++) { const x = -w / 2 + 0.08 + (i * (w - 0.16)) / k; N.beam(T.beam, [x, eY - 0.075, (Z - 0.05) * s], [x, eY - 0.075 + sl * (over + 0.35), (Z - over - 0.4) * s], 0.05, 0.075, trim, [0, 1, 0], true); }
    N.beam(T.beam, [-w / 2, eY - 0.05, (Z - 0.12) * s], [w / 2, eY - 0.05, (Z - 0.12) * s], 0.05, 0.035, trim);
    for (const e of [-1, 1]) N.beam(T.beam, [(w / 2 - 0.02) * e, eY - 0.06, Z * s], [(w / 2 - 0.02) * e, rY - 0.07, 0], 0.03, 0.12, tint(trim, 0.9));
  }
  F.pop(); N.pop(); C.pop();
}
/** Four-slope tin roof. rl = ridge length. */
export function hipRoof(E, w, d, y, rise, { L = T.tin, col = '#fff', over = 0.45, litter = 0, r, rl = Math.max(0.1, w - d * 0.9), cx = 0, cz = 0, trim = '#c2ad8e', open = 0 }) {
  const { F, N, C } = E, X = w / 2 + over, Z = d / 2 + over, sl = rise / (d / 2), eY = y - over * sl, rY = y + rise, R = rl / 2, lz = Math.hypot(Z, rY - eY), lx = Math.hypot(X - R, rY - eY);
  F.push(cx, 0, cz); N.push(cx, 0, cz); C.push(cx, 0, cz);
  for (const s of [1, -1]) {
    F.par = litter * r.range(0.6, 1.1); quadUV(F, L, [[-X * s, eY, Z * s], [X * s, eY, Z * s], [R * s, rY, 0], [-R * s, rY, 0]], [[-X, 0], [X, 0], [R, lz], [-R, lz]], tint(col, r.range(0.9, 1.08)));
    F.par = litter * r.range(0.6, 1.1); quadUV(F, L, [[X * s, eY, Z * s], [X * s, eY, -Z * s], [R * s, rY, 0]], [[-Z, 0], [Z, 0], [0, lx]], tint(col, r.range(0.86, 1.05))); F.par = 0;
    if (open < 1) { quadUV(F, T.tin, [[X * s, eY - 0.03, Z * s], [-X * s, eY - 0.03, Z * s], [-R * s, rY - 0.03, 0], [R * s, rY - 0.03, 0]], [[-X, 0], [X, 0], [R, lz], [-R, lz]], '#4c463d'); quadUV(F, T.tin, [[X * s, eY - 0.03, -Z * s], [X * s, eY - 0.03, Z * s], [R * s, rY - 0.03, 0]], [[-Z, 0], [Z, 0], [0, lx]], '#4c463d'); }
    C.quad(K.wave, [-X * s, eY - 0.034, Z * s], [X * s, eY - 0.034, Z * s], [X * s, eY + 0.012, Z * s], [-X * s, eY + 0.012, Z * s], tint(col, 0.8), [0, 0, X * 2, 1]); C.quad(K.wave, [X * s, eY - 0.034, Z * s], [X * s, eY - 0.034, -Z * s], [X * s, eY + 0.012, -Z * s], [X * s, eY + 0.012, Z * s], tint(col, 0.8), [0, 0, Z * 2, 1]);
    for (const e of [-1, 1]) F.beam(L, [X * e, eY + 0.03, Z * s], [R * e, rY + 0.03, 0], 0.24, 0.02, tint(col, 0.82), [0, 1, 0], false); // hip caps
    const k = Math.round((X * 2) / 1.25); for (let i = 1; i < k; i++) { const x = -X + (i * X * 2) / k; N.beam(T.beam, [x, eY - 0.075, (Z - 0.05) * s], [x, eY - 0.075 + sl * (over + 0.25), (Z - over - 0.3) * s], 0.05, 0.075, trim); }
    N.beam(T.beam, [-X, eY - 0.05, (Z - 0.08) * s], [X, eY - 0.05, (Z - 0.08) * s], 0.04, 0.06, trim); N.beam(T.beam, [(X - 0.08) * s, eY - 0.05, -Z], [(X - 0.08) * s, eY - 0.05, Z], 0.04, 0.06, trim);
  }
  F.beam(L, [-R - 0.05, rY + 0.03, 0], [R + 0.05, rY + 0.03, 0], 0.3, 0.02, tint(col, 0.85), [0, 1, 0], false);
  F.pop(); N.pop(); C.pop();
}
/** Single slope: from height ya at za (front) to yb at zb (back). */
export function monoRoof(E, w, za, ya, zb, yb, { L = T.tin, col = '#fff', litter = 0, r, cx = 0, trim = '#c2ad8e', rafters = true }) {
  const { F, N, C } = E, len = Math.hypot(za - zb, ya - yb), n = Math.max(2, Math.round(w / 2.2));
  F.push(cx, 0, 0); N.push(cx, 0, 0); C.push(cx, 0, 0);
  for (let i = 0; i < n; i++) { const a = -w / 2 + (i * w) / n, b = a + w / n + (i < n - 1 ? 0.06 : 0), j = 0.012 * (i % 2); F.par = litter * r.range(0.6, 1.2); F.quad(r() < 0.15 ? T.tinRust : L, [a, ya + j, za], [b, ya + j, za], [b, yb + j, zb], [a, yb + j, zb], tint(col, r.range(0.84, 1.1)), [a, 0, b, len]); }
  F.par = 0; F.quad(T.tin, [w / 2, ya - 0.03, za], [-w / 2, ya - 0.03, za], [-w / 2, yb - 0.03, zb], [w / 2, yb - 0.03, zb], '#4c463d');
  C.quad(K.wave, [-w / 2, ya - 0.034, za], [w / 2, ya - 0.034, za], [w / 2, ya + 0.012, za], [-w / 2, ya + 0.012, za], tint(col, 0.8), [0, 0, w, 1]);
  if (rafters) { const k = Math.round(w / 1.4); for (let i = 0; i <= k; i++) { const x = -w / 2 + 0.06 + (i * (w - 0.12)) / k; N.beam(T.beam, [x, ya - 0.075, za - 0.04], [x, yb - 0.075, zb], 0.05, 0.075, trim); } for (const t of [0.12, 0.5]) N.beam(T.beam, [-w / 2, lerp(ya, yb, t) - 0.12, lerp(za, zb, t)], [w / 2, lerp(ya, yb, t) - 0.12, lerp(za, zb, t)], 0.05, 0.04, trim); }
  F.pop(); N.pop(); C.pop();
}
/** Thick thatch with the gently bowed ridge of old Bengal houses. */
export function thatchRoof(E, w, d, y, rise, { r, over = 0.55, col = '#c2a478' }) {
  const { G, C, F } = E, X = w / 2 + over, Z = d / 2 + over, R = w * 0.28, seed = r() * 50, bow = (x) => -0.32 * Math.pow(Math.abs(x) / X, 2), th = 0.2, c = tint(col);
  let eY = y - (over * rise) / (d / 2) + 0.05, rY = y + rise + 0.1;
  // The drooping corners must still clear the tops of the walls.
  const v0 = over / Z, v1 = over / (X - R), low = Math.min(lerp(eY, rY, Math.pow(v0, 0.92)) + bow(w / 2) * (1 - v0 * 0.5), lerp(eY, rY, Math.pow(v1, 0.92)) + lerp(bow(X), bow(R) * 0.5, v1)) - th - 0.07, up = Math.max(0, y - low); eY += up; rY += up;
  for (const s of [1, -1]) {
    const f = (u, v, dn = 0) => { const x = lerp((u - 0.5) * 2 * X, (u - 0.5) * 2 * R, v) * s, n = (noise2(x * 1.7 + seed, v * 5 + s * 9, 4) - 0.5) * 0.09; return [x, lerp(eY, rY, Math.pow(v, 0.92)) + bow(x) * (1 - v * 0.5) + n - dn, lerp(Z, 0, v) * s]; };
    G.sheet(K.straw, 10, 5, (u, v) => f(u, v), c, { uv: (u, v) => [v * 2.1, u * X * 1.35], sh: (u, v) => 0.75 + 0.25 * v }); G.sheet(K.straw, 8, 1, (u, v) => f(u, 0, th * (1 - v)), '#8f7450', { uv: (u, v) => [u * X * 1.3, v * 0.2] }); F.sheet(T.beam, 6, 2, (u, v) => f(u, v * 0.98, th + 0.02), '#4a3f33', { uv: (u, v) => [u * 4, v * 2], flip: true });
    const g = (u, v, dn = 0) => { const z = lerp((0.5 - u) * 2 * Z, 0, v), xx = lerp(X, R, v), n = (noise2(z * 1.7 + seed, v * 5 + s * 9 + 30, 4) - 0.5) * 0.09; return [xx * s, lerp(eY, rY, Math.pow(v, 0.92)) + lerp(bow(X), bow(R) * 0.5, v) + n - dn, z * s]; };
    G.sheet(K.straw, 7, 5, (u, v) => g(u, v), tint(col, 0.94), { uv: (u, v) => [v * 2.1, u * Z * 1.35] }); G.sheet(K.straw, 6, 1, (u, v) => g(u, 0, th * (1 - v)), '#8f7450', { uv: (u, v) => [u * Z * 1.3, v * 0.2] }); F.sheet(T.beam, 4, 2, (u, v) => g(u, v * 0.98, th + 0.02), '#4a3f33', { uv: (u, v) => [u * 4, v * 2], flip: true });
    for (let i = 0; i < 34; i++) { const side = i % 3 === 2, u = r(), p = side ? g(u, 0, 0.05) : f(u, 0, 0.05), q = side ? [s * 0.3, -0.18, 0] : [0, -0.18, s * 0.3], hw = side ? [0, 0, 0.17] : [0.17, 0, 0]; card(C, [p[0] - q[0], p[1] + 0.16, p[2] - q[2]], [p[0] + q[0] * 0.6, p[1] - r.range(0.1, 0.24), p[2] + q[2] * 0.6], hw, r, tint(col, r.range(0.7, 1.05)), side ? [s, 0.6, 0] : [0, 0.6, s]); }
  }
  // Split-bamboo ties holding the ridge down.
  for (const s of [-1, 1]) { const P = []; for (let i = 0; i <= 4; i++) { const x = lerp(-R * 0.92, R * 0.92, i / 4), v = 0.93; P.push([x, lerp(eY, rY, Math.pow(v, 0.92)) + bow(x) * (1 - v * 0.5) + 0.06, s * Z * (1 - v)]); } E.N.pipe(T.bamboo, P, 0.02, 5, '#cbbd98'); }
}

/** Old posters pasted on a wall face, in the current frame just above z = 0. */
export function posters(E, x0, x1, y, r, n) { for (let i = 0; i < n; i++) { const R = E.r(`post${r.int(0, 5)}`), s = r.range(0.85, 1.25), w = 0.36 * s, h = 0.51 * s, x = lerp(x0 + w, x1 - w, r()), yy = y + r.range(-0.25, 0.35), a = (r() - 0.5) * 0.12, c = Math.cos(a), q = Math.sin(a), p = (u, v) => [x + u * w * c - v * h * q, yy + u * w * q + v * h * c, 0.022 + i * 0.001]; E.C.par = 0; E.C.quad(K.atlas, p(-0.5, -0.5), p(0.5, -0.5), p(0.5, 0.5), p(-0.5, 0.5), tint('#efe8da', r.range(0.75, 1.05)), R); } }

/** Outside timber frame on a tin wall, as in the video: rails, studs, the odd diagonal. */
function frame(N, x0, x1, h, ops, r, col, bamboo) {
  const L = bamboo ? T.bamboo : T.beam, free = (x, y) => !ops.some((o) => x > o.a - 0.05 && x < o.b + 0.05 && y > o.y0 - 0.05 && y < o.y1 + 0.05);
  for (const y of [0.12, h * 0.36, h * 0.70, h - 0.05]) { let a = x0; const seg = [...ops.filter((o) => y > o.y0 && y < o.y1)].sort((p, q) => p.a - q.a); for (const o of [...seg, { a: x1, b: x1 }]) { if (o.a - a > 0.1) N.box(L, (a + o.a) / 2, y + (r() - 0.5) * 0.03, 0.028, o.a - a, 0.055, 0.04, tint(col, r.range(0.8, 1.08)), 'YyZ', true); a = o.b; } }
  const n = Math.max(2, Math.round((x1 - x0) / 1.15)); for (let i = 0; i <= n; i++) { const x = lerp(x0 + 0.03, x1 - 0.03, i / n); if (free(x, h * 0.5)) N.box(L, x, h / 2, 0.036, 0.06, h, 0.05, tint(col, r.range(0.8, 1.08)), 'xXZ'); }
}

export function house(E, lot) {
  const r = makeRng(lot.seed), { F, N, C, G } = E, kind = lot.kind;
  const tin = kind === 'tinhouse' || kind === 'tinshed', shed = kind === 'tinshed', brick = kind === 'brickhouse', mud = kind === 'mudhouse';
  const ver = shed ? 0 : r() < (brick ? 0.55 : 0.8) ? r.range(1.2, 1.75) : 0, w = Math.min(lot.w * 0.92, shed ? 8 : 12), d = Math.min(lot.d - ver - 0.5, mud ? 4.6 : 5.6), flip = r() < 0.5 ? -1 : 1;
  const cor = [[-w / 2, lot.d / 2], [w / 2, lot.d / 2], [-w / 2, -lot.d / 2], [w / 2, -lot.d / 2], [0, 0]].map(([a, b]) => { const p = E.off(lot.x, lot.z, lot.rot, a, b); return E.h(p.x, p.z); }), gMax = Math.max(...cor), gMin = Math.min(...cor), g = (gMax + gMin) / 2;
  const pl = shed ? 0.12 : brick ? r.range(0.4, 0.6) : r.range(0.28, 0.5), fy = gMax + pl, gy = g - fy, bz = -lot.d / 2 + d / 2 + 0.25, h = shed ? r.range(2.2, 2.6) : brick ? r.range(2.75, 3.05) : mud ? r.range(2.05, 2.3) : r.range(2.35, 2.75), fz = bz + d / 2;
  for (const B of [F, N, C, G]) { B.push(lot.x, fy, lot.z, lot.rot); B.gy = g; }

  // ---- plinth
  const pd = d + ver + 0.55, pz = bz + ver / 2, pL = brick ? T.brick : r() < 0.75 ? T.mud : T.concrete, deep = pl + (gMax - gMin) + 0.5;
  if (!shed) { F.slab(pL, 0, -deep, pz, w + 0.5, deep, pd, 0.05, pL === T.mud ? '#fff' : '#e6ddd0'); const sx = (r() - 0.5) * 2; N.slab(pL === T.mud ? T.mud : T.concrete, sx, gy - 0.2, pz + pd / 2 + 0.17, 1.2, -gy * 0.5 + 0.2, 0.36, 0.03, '#e6ddd0'); }
  E.solid({ ...E.off(lot.x, lot.z, lot.rot, 0, pz), hx: w / 2 + 0.25, hz: pd / 2, rot: lot.rot, y0: gMin - 1, y1: fy - 0.03, mat: brick ? 'brick' : 'clay' });

  // ---- walls
  const seed = Math.floor(r() * 1e6), doorCol = r.pick(DOORS), winCol = r.pick(['#2f6a9c', '#3a7ca8', '#2f7a5f', doorCol]), dm = flip * (shed ? 0 : r.range(-0.5, 0.5)), dw = shed ? r.range(1.3, 2) : 0.95, dh = shed ? h * 0.82 : 1.92;
  const front = [{ a: dm - dw / 2, b: dm + dw / 2, y0: 0, y1: dh, door: true }];
  if (!shed) { for (const s of [-1, 1]) { const x = dm + s * r.range(w * 0.24, w * 0.31); if (Math.abs(x) < w / 2 - 0.7) front.push({ a: x - 0.45, b: x + 0.45, y0: 0.85, y1: 1.85 }); } if (w > 9) { const x = dm + flip * w * 0.42; if (Math.abs(x) < w / 2 - 0.7) front.push({ a: x - 0.42, b: x + 0.42, y0: 0, y1: 1.9, door: true }); } }
  const side = () => (r() < 0.6 && !shed ? [{ a: -0.4 + (r() - 0.5), b: 0.4 + (r() - 0.5) * 0.01, y0: 0.95, y1: 1.75 }] : []).map((o) => ({ ...o, b: o.a + 0.8 }));
  let pick, thick = 0.1, plasterCol = null;
  if (tin) {
    const rusty = r(), base = r.pick(['#fff', '#efe4d0', '#d8c6a4', '#e6e6e2', '#c9b594', '#a89a86']), paint = r() < 0.16 ? r.pick(['#6f9a8a', '#7a98b0', '#8aa078']) : null;
    pick = () => { const q = r(); return paint ? [T.tinPaint, tint(paint, r.range(0.85, 1.1))] : q < 0.10 + rusty * 0.38 ? [T.tinRust, tint('#fff', r.range(0.75, 1.1))] : [T.tin, tint(base, r.range(0.72, 1.06))]; }; thick = 0.07;
  } else if (brick) {
    plasterCol = r.pick(['#efe3c4', '#e6d6b0', '#c9d8c4', '#e2bfae', '#bcd0dc', '#eee6d4']); const bare = r() < 0.4; const coat = r() < 0.5 ? T.plaster : T.wash; pick = (i, f) => (f === 0 && !bare ? [coat, plasterCol] : [T.brick, tint('#fff', r.range(0.9, 1.05))]); thick = 0.16;
  } else { const beda = r() < 0.35; pick = () => (beda ? [T.beda, tint('#e6d8b8', r.range(0.85, 1.05))] : [T.mud, tint(r.pick(['#fff', '#f0dcc4', '#e2ccb0']), 1)]); thick = beda ? 0.05 : 0.22; }
  const faces = [[0, w, d / 2, front], [Math.PI, w, d / 2, r() < 0.5 && !shed ? [{ a: -w * 0.3 - 0.4, b: -w * 0.3 + 0.4, y0: 0.95, y1: 1.75 }] : []], [Math.PI / 2, d, w / 2, side()], [-Math.PI / 2, d, w / 2, side()]];
  const batten = tin || (mud && thick < 0.1), bcol = r.pick(TIMBER), bam = r() < 0.4;
  let lights = 0;
  faces.forEach(([a, len, off, ops], f) => {
    for (const B of [F, N, C]) { B.push(0, 0, bz, a); B.push(0, 0, off); }
    const cuts = []; if (tin) for (let x = -len / 2 + 0.8 * r.int(1, 2); x < len / 2 - 0.3; x += 0.8 * r.int(1, 3)) cuts.push(x);
    const cell = {}; const pk = (i) => (cell[i] ||= pick(i, f));
    wall(F, -len / 2, len / 2, shed ? -pl - 0.3 : -0.04, h, ops, cuts, pk);
    const [wl, wc] = pk(0);
    for (const o of ops) if (o.door) door(E, o, thick, doorCol, r, wl, wc); else { const lit = r() < 0.45 && lights++ < 3; windowIn(E, o, thick, winCol, r, wl, wc, { glass: brick && r() < 0.55, lit, shade: brick }); }
    if (batten) frame(N, -len / 2, len / 2, h, ops, r, bcol, bam || !tin);
    if (tin && f !== 1 && r() < 0.42) posters(E, -len / 2, len / 2, 1.45, r, r.int(1, 4));
    if (brick && (wl === T.plaster || wl === T.wash)) { F.quad(T.brick, [-len / 2, -0.04, 0.012], [len / 2, -0.04, 0.012], [len / 2, 0.28, 0.012], [-len / 2, 0.28, 0.012], '#cfc4b4'); }
    for (const B of [F, N, C]) { B.pop(); B.pop(); }
  });
  // Corner posts.
  if (tin) for (const sx of [-1, 1]) for (const sz of [-1, 1]) N.box(T.beam, sx * (w / 2 + 0.01), h / 2, bz + sz * (d / 2 + 0.01), 0.1, h, 0.1, tint(bcol, 0.95), 'xXzZ');

  // ---- roof
  const rust = r(), green = r() < 0.17, roofL = green ? T.tinPaint : rust < 0.3 ? T.tinRust : T.tin, roofC = green ? r.pick(['#3f8f70', '#4a9a7c', '#3a7f8a']) : r.pick(['#fff', '#f0ebe0', '#e0d8c8', '#f4f4f2']), litter = green ? r() * 0.3 : r() < 0.55 ? r.range(0.3, 0.95) : 0.12;
  const flat = brick && r() < 0.5, thatch = mud && r() < 0.65;
  const ends = (rise) => { const [l, c] = [tin ? T.tin : brick ? T.brick : T.mud, tin ? '#cfc4b0' : '#fff']; for (const s of [1, -1]) { F.push(s * (w / 2), 0, bz, (s * Math.PI) / 2); quadUV(F, l, [[-d / 2, h, 0], [d / 2, h, 0], [0, h + rise, 0]], [[0, 0], [d, 0], [d / 2, rise]], tint(c, 0.8)); F.pop(); } };
  if (flat) {
    const o = 0.35, t = 0.13; F.box(T.concrete, 0, h + t / 2, bz + ver * 0.45, w + o * 2, t, d + o * 2 + ver * 0.9, '#cfc8b8', 'xXYyzZ'); const pc = plasterCol && r() < 0.6 ? [T.plaster, plasterCol] : [T.brick, '#f0e6da'], ph = r() < 0.55 ? 0.55 : 0.12;
    for (const [px, pz2, pw, pp] of [[0, d / 2, w, 0.12], [0, -d / 2, w, 0.12], [w / 2, 0, 0.12, d], [-w / 2, 0, 0.12, d]]) F.box(pc[0], px, h + t + ph / 2, bz + pz2, pw + 0.02, ph, pp, pc[1], 'xXYzZ');
    // Pillars waiting for a second floor that may come one day.
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) { const ch = r.range(0.7, 1.5), px = sx * (w / 2 - 0.12), pzz = bz + sz * (d / 2 - 0.12); F.box(T.concrete, px, h + t + ch / 2, pzz, 0.25, ch, 0.25, '#d2cbbb', 'xXYzZ'); for (const [ax, az] of [[-0.08, -0.08], [0.08, -0.08], [0.08, 0.08], [-0.08, 0.08]]) N.bar(T.rust, [px + ax, h + t + ch - 0.05, pzz + az], [px + ax * 1.6 + (r() - 0.5) * 0.14, h + t + ch + r.range(0.4, 0.8), pzz + az * 1.6 + (r() - 0.5) * 0.14], 0.009, 4, '#b07a58'); }
    if (r() < 0.6) E.roofLine(-w * 0.35, h + t, bz, w * 0.7, r);
    if (r() < 0.45) { N.lathe(T.smooth, w * 0.28, h + t, bz - d * 0.2, [[0.52, 0], [0.55, 0.1], [0.55, 0.8], [0.48, 0.95], [0.2, 1.02], [0.2, 1.08], [0, 1.09]], 14, '#26282a'); }
  } else if (thatch) { const rise = r.range(1.4, 1.8); thatchRoof(E, w, d, h, rise, { r, col: r.pick(['#c4b496', '#a4947a', '#b09e80', '#cebd9a']) }); } else {
    const hip = shed ? r() < 0.4 : r() < 0.38, rise = d * r.range(0.2, 0.3), opt = { L: roofL, col: roofC, litter, r, trim: tint(bcol, 0.85) }; opt.over = r.range(0.35, 0.6);
    if (hip) hipRoof(E, w, d, h, rise, { ...opt, cz: bz }); else if (brick && r() < 0.4) { monoRoof(E, w + 0.7, fz + 0.45, h + 0.75, bz - d / 2 - 0.4, h - 0.05, { ...opt }); F.quad(plasterCol ? T.plaster : T.brick, [-w / 2, h, fz], [w / 2, h, fz], [w / 2, h + 0.62, fz], [-w / 2, h + 0.62, fz], plasterCol || '#fff'); for (const s of [1, -1]) { F.push((s * w) / 2, 0, bz, (s * Math.PI) / 2); quadUV(F, T.brick, s > 0 ? [[-d / 2, h, 0], [d / 2, h, 0], [-d / 2, h + 0.62, 0]] : [[-d / 2, h, 0], [d / 2, h, 0], [d / 2, h + 0.62, 0]], [[0, 0], [d, 0], [s > 0 ? 0 : d, 0.62]], '#fff'); F.pop(); } } else { gableRoof(E, w + r.range(0.5, 1), d, h, rise, { ...opt, cz: bz }); ends(rise); }
    if (r() < 0.3 && !hip) E.dish([w * r.range(-0.3, 0.3), h + rise * 0.55, bz + d * 0.24], r);
    if (r() < 0.34) { // small solar panel on the front slope
      const px = w * r.range(-0.3, 0.3), t = Math.atan2(rise, d / 2); N.push(px, h + rise * 0.5 + 0.08, bz + d * 0.26, 0, t); const R = E.r('solar'); N.box(T.metal, 0, 0, 0, 1.0, 0.035, 0.68, '#c9ccd0', 'xXzZ'); N.quad(T.atlas, [-0.5, 0.02, 0.34], [0.5, 0.02, 0.34], [0.5, 0.02, -0.34], [-0.5, 0.02, -0.34], '#fff', R); N.pop(); }
  }

  // ---- veranda
  if (ver && !flat) {
    const vh = Math.min(h - 0.28, 2.35), yy = vh - 0.36, vw = w * (r() < 0.75 ? 1 : 0.62), vL = r() < 0.6 ? roofL : T.tinRust, zz = fz + ver;
    if (thatch) { G.sheet(K.straw, 8, 3, (u, v) => [(u - 0.5) * (vw + 0.6), lerp(yy - 0.1, vh + 0.1, v) + 0.04 * noise2(u * 9, v * 4, 3), lerp(zz + 0.35, fz - 0.02, v)], '#b89a70', { uv: (u, v) => [v * 1.2, u * vw * 0.7], par: (u, v) => (v < 0.02 ? 0.5 : 0) }); F.quad(T.beam, [vw / 2, yy - 0.2, zz + 0.3], [-vw / 2, yy - 0.2, zz + 0.3], [-vw / 2, vh, fz], [vw / 2, vh, fz], '#4a3f33'); } else monoRoof(E, vw + 0.4, zz + 0.32, yy, fz, vh, { L: vL, col: roofC, litter: litter * 0.8, r, trim: tint(bcol, 0.85) });
    const n = Math.max(2, Math.round(vw / 2)), conc = brick || r() < 0.3; for (let i = 0; i <= n; i++) { const x = -vw / 2 + 0.1 + (i * (vw - 0.2)) / n, m = N.mark(); if (conc) N.box(T.concrete, x, yy / 2, zz, 0.12, yy, 0.12, '#e0dacb', 'xXzZ'); else N.bar(r() < 0.5 ? T.bamboo : T.beam, [x, -0.03, zz], [x, yy + 0.05, zz], 0.045, 7, tint(bcol, 1), 0.04); E.brk({ ...E.off(lot.x, lot.z, lot.rot, x, zz), r: 0.07, y0: fy - 0.6, y1: fy + yy, mat: conc ? 'concrete' : 'bamboo', breakable: conc ? 1500 : 260 }, lot, [N.since(m)], null, `v${i}`); }
    if (r() < 0.3) for (let i = 0; i < 9; i++) { const x = -vw / 2 + (i * vw) / 9; if (Math.abs(x + vw / 18 - dm) > 0.8) N.box(T.beda, x + vw / 18, 0.4, zz, vw / 9 - 0.02, 0.7, 0.02, '#d8c8a4', 'xXYzZ'); }
    if (r() < 0.55) E.loose(r.pick(['bench', 'stool', 'stool']), ...E.at(lot, r.range(-0.4, 0.4) * w, fz + ver * 0.45, fy), lot.rot, { hx: 0.4, hy: 0.22, hz: 0.14, mass: 9, mat: 'wood' });
    if (r() < 0.5) for (let i = 0; i < 2; i++) E.loose(r.pick(['pot', 'jug', 'bucket', 'basket', 'sackG']), ...E.at(lot, flip * (w / 2 - 0.5 - i * 0.5), fz + 0.45, fy), r() * 6, { hx: 0.17, hy: 0.17, hz: 0.17, mass: 5, mat: 'clay' });
    if (r() < 0.35) { const x = -flip * w * 0.3; N.pipe(T.smooth, [[x - 0.9, yy - 0.25, zz - 0.2], [x, yy - 0.33, zz - 0.2], [x + 0.9, yy - 0.25, zz - 0.2]], 0.006, 3, '#b9b39c'); E.garment(N, x - 0.45, yy - 0.29, zz - 0.2, 0, r.pick(['lungi', 'gamcha', 'sari']), r); E.garment(N, x + 0.45, yy - 0.29, zz - 0.2, 0, r.pick(['gamcha', 'lungi']), r); }
  } else if (r() < 0.5) { const x = flip * w * 0.36; for (let i = 0; i < 5; i++) N.bar(T.bamboo, [x + i * 0.13 * flip, gy, fz + 0.95 + r() * 0.2], [x + i * 0.1 * flip + (r() - 0.5) * 0.4, h * r.range(0.9, 1.35), fz + 0.08 + (h > 3 ? 0 : 0.0)], 0.032, 5, tint(r.pick(['#fff', '#d8d4a8', '#d8c8a0'])), 0.02, true); }

  if (r() < 0.5) { const p = E.at(lot, dm + 0.75, fz + (ver ? ver - 0.15 : 0.2), fy + (ver && !flat ? 1.85 : 2.1)); E.light({ x: p[0], y: p[1], z: p[2], color: r.pick(['#ffd59a', '#ffe2b8', '#e8f0ff']), power: 0.9, halo: 0.6, range: 9 }); N.push(dm + 0.75, (ver && !flat ? 1.85 : 2.1), fz + (ver ? ver - 0.15 : 0.12)); N.lathe(T.glow, 0, -0.05, 0, [[0, 0], [0.03, 0.02], [0.035, 0.05], [0.015, 0.1]], 7, '#fff0d0'); N.pop(); }
  for (const B of [F, N, C, G]) B.pop();
  E.solid({ ...E.off(lot.x, lot.z, lot.rot, 0, bz), hx: w / 2, hz: d / 2, rot: lot.rot, y0: gMin - 1, y1: fy + h + 0.5, mat: tin ? 'tin' : brick ? 'brick' : 'clay' });
}
