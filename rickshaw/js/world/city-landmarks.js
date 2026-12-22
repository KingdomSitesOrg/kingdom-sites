// The town's special places: New Market, the college, the hospital, the old
// cinema, the big mosque, the motor workshop, and the water-lily monument in
// the middle of the roundabout.

import * as THREE from 'three';
import { makeRng, hash } from '../core/util.js';
import { K, xf, col, shade, mixc } from './city-kit.js';
import { cutUV, CUT, D } from './city-facade.js';
import { WIDE_ID } from './city-signs.js';
import { plant } from './city-buildings.js';
import { tree } from './city-street.js';

const CONC = col('#a09a8c'), STEEL = col('#8b8f90'), RUST = col('#6e4028'), WHITE = col('#dedbd0'), WOOD = col('#6b4a2e');
const RY = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const world = (lot, x, z) => { const c = Math.cos(lot.rot), s = Math.sin(lot.rot); return [lot.x + x * c + z * s, lot.z - x * s + z * c]; };

/**
 * A rectangular building block in the current frame. cell(side, floor, bay, bays)
 * returns { k, hw, hh, cy, st } for an opening or null for plain wall.
 */
function range(b, o) {
  const { x0, x1, z0, z1, floors, gh, fh, paint, trim, seed = 0.3 } = o, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, H = gh + (floors - 1) * fh, p = o.parapet ?? 0.9, y0 = o.y ?? 0;
  b.push(xf(cx, y0, cz));
  for (let side = 0; side < 4; side++) {
    if (o.skip?.includes(side)) continue;
    const w = side % 2 ? z1 - z0 : x1 - x0, z = (side % 2 ? x1 - x0 : z1 - z0) / 2, n = Math.max(1, o.bays[side % 2]), cw = w / n; b.push(xf(0, 0, 0, RY[side]));
    if (!y0) b.blank(-w / 2, -1.6, w / 2, 0, z, shade(paint, 0.8), seed, 1.6);
    for (let f = 0; f < floors; f++) {
      const a = f ? gh + (f - 1) * fh : 0, h = f ? fh : gh;
      for (let i = 0; i < n; i++) { const X = -w / 2 + i * cw, c = o.cell?.(side, f, i, n), sd = hash(i + side * 31, f, Math.round(seed * 1e4)); if (c) b.cell(c.k, X, a, X + cw, a + h, z, X + cw / 2, a + (c.cy ?? h * 0.53), c.hw ?? cw / 2 - 0.3, c.hh ?? 0.75, sd, c.st ?? 0, paint, a + h, 9 * side); else b.blank(X, a, X + cw, a + h, z, paint, seed, H, 9 * side); }
      if (f && !o.noBands) b.trim(() => b.fbx(K.PLAIN, -w / 2, a - 0.12, z, w / 2, a + 0.08, z + 0.1, trim, 'ZYy', 0.05, seed));
    }
    if (p) { b.fbx(K.PLAIN, -w / 2, H, z - 0.15, w / 2, H + p, z, paint, 'zZ', p, seed); b.fbx(K.CONCRETE, -w / 2 - 0.06, H + p, z - 0.2, w / 2 + 0.06, H + p + 0.09, z + 0.1, trim, 'zZYy', 0.1); }
    b.pop();
  }
  const hx = (x1 - x0) / 2, hz = (z1 - z0) / 2; b.fquad(K.ROOF, [-hx, H, hz], [hx, H, hz], [hx, H, -hz], [-hx, H, -hz], shade(CONC, 0.85));
  b.caster(() => b.fbx(K.PLAIN, -hx, -1, -hz, hx, H + p, hz, paint, 'xXzZY')); b.pop();
  return H + y0;
}
/** Wall bay with a pointed (or round) arch cut through it, and the thickness of the wall behind. */
function arch(b, x0, x1, y0, y1, z, aw, spring, rise, depth, paint, trim, round = false) {
  const m = (x0 + x1) / 2, n = 10, P = [], at = (t) => { const u = t * 2 - 1, v = round ? Math.sqrt(Math.max(0, 1 - u * u)) : Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 1.7)), 0.72); return [m + u * aw, spring + rise * v]; };
  for (let i = 0; i <= n; i++) P.push(at(i / n));
  b.fquad(K.PLAIN, [x0, y0, z], [m - aw, y0, z], [m - aw, y1, z], [x0, y1, z], paint, [x0, y0, m - aw, y1], 3); b.fquad(K.PLAIN, [m + aw, y0, z], [x1, y0, z], [x1, y1, z], [m + aw, y1, z], paint, [m + aw, y0, x1, y1], 3);
  for (let i = 0; i < n; i++) { const a = P[i], c = P[i + 1]; b.fquad(K.PLAIN, [a[0], a[1], z], [c[0], c[1], z], [c[0], y1, z], [a[0], y1, z], paint, [a[0], a[1], c[0], y1], 1.5); b.fquad(K.PLAIN, [a[0], a[1], z - depth], [c[0], c[1], z - depth], [c[0], c[1], z], [a[0], a[1], z], shade(paint, 0.85), null, 0.5);
    if (trim) { const g = (q) => [m + (q[0] - m) * 1.13, spring + (q[1] - spring) * 1.10 + 0.05]; b.trim(() => b.fquad(K.PLAIN, [a[0], a[1], z + 0.03], [c[0], c[1], z + 0.03], [...g(c), z + 0.03], [...g(a), z + 0.03], trim, null, 0.4)); } }
  for (const s of [-1, 1]) { const e = m + s * aw; if (s < 0) b.fquad(K.PLAIN, [e, y0, z], [e, y0, z - depth], [e, spring, z - depth], [e, spring, z], shade(paint, 0.85), null, 3); else b.fquad(K.PLAIN, [e, y0, z - depth], [e, y0, z], [e, spring, z], [e, spring, z - depth], shade(paint, 0.85), null, 3); }
}
const lathe = (pts, n) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), n);
function dome(b, x, y, z, r, paint, n = 22) { // slightly pointed, on a drum, with a brass finial
  b.fkind(K.PLAIN, (m) => { const pts = [[r * 0.98, 0], [r * 1.0, r * 0.12], [r * 1.045, r * 0.34], [r * 1.0, r * 0.58], [r * 0.86, r * 0.82], [r * 0.62, r * 1.03], [r * 0.34, r * 1.19], [r * 0.12, r * 1.3], [0.001, r * 1.4]]; b.cyl(m, r * 1.03, r * 1.0, r * 0.34, n, xf(x, y + r * 0.17, z), shade(paint, 0.95), false); b.add(m, lathe(pts, n), xf(x, y + r * 0.34, z), paint, [r * 6, r * 2]); b.cyl(m, r * 1.1, r * 1.1, 0.12, n, xf(x, y + r * 0.34, z), shade(paint, 0.85)); }, 2.5, 0.2);
  const g = col('#a8812c'), t = y + r * 1.72; b.fkind(K.CONCRETE, (m) => { b.cyl(m, 0.05 * r ** 0.5, 0.025, r * 0.42, 6, xf(x, t + r * 0.2, z), g); b.add(m, new THREE.SphereGeometry(0.06 * r + 0.03, 8, 6), xf(x, t + r * 0.12, z), g); b.add(m, new THREE.TorusGeometry(0.07 * r + 0.05, 0.02 * r ** 0.5, 5, 12, Math.PI * 1.5), xf(x, t + r * 0.5, z, 0, 0, Math.PI * 0.75 - Math.PI / 2), g); });
}
function minaret(b, x, z, H, r, paint, trim) {
  b.fkind(K.PLAIN, (m) => {
    b.cyl(m, r * 1.25, r * 1.2, 3.2, 8, xf(x, 1.2, z), paint, false); let y = 2.8;
    for (let i = 0; i < 3; i++) { const h = (H - 6) / 3, a = r * (1 - i * 0.13), c = a * 0.92; b.cyl(m, a, c, h, 8, xf(x, y + h / 2, z), i % 2 ? shade(paint, 0.96) : paint, false); y += h; b.cyl(m, c, c * 1.5, 0.45, 8, xf(x, y + 0.22, z), trim, false); b.cyl(m, c * 1.5, c * 1.5, 0.14, 8, xf(x, y + 0.5, z), trim); y += 0.5; for (let k = 0; k < 8; k++) { const t = (k / 8) * 6.2832; b.bx(m, -0.03, y, -0.03, 0.03, y + 0.75, 0.03, trim, 'xXzZ', xf(x + Math.cos(t) * c * 1.42, 0, z + Math.sin(t) * c * 1.42)); } b.cyl(m, c * 1.46, c * 1.46, 0.07, 8, xf(x, y + 0.78, z), trim); }
    for (let k = 0; k < 8; k++) { const t = ((k + 0.5) / 8) * 6.2832; b.bar(m, [x + Math.cos(t) * r * 0.62, y, z + Math.sin(t) * r * 0.62], [x + Math.cos(t) * r * 0.62, y + 1.9, z + Math.sin(t) * r * 0.62], 0.06, 5, paint); } b.cyl(m, r * 0.85, r * 0.8, 0.2, 8, xf(x, y + 2, z), trim);
  }, 5, 0.4);
  dome(b, x, H - 3.15 + 0.15, z, r * 0.72, paint, 12);
}
/** Paving laid over the ground of a forecourt, following its slope. */
function court(ctx, b, lot, y, x0, z0, x1, z1, kind, color, style = 0, step = 4) {
  const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step), p = (i, j) => { const x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz, [wx, wz] = world(lot, x, z); return [x, Math.max(ctx.terrain.height(wx, wz), ctx.terrain.gridHeight(wx, wz)) + 0.055 - y, z]; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = p(i, j + 1), c = p(i + 1, j + 1), d = p(i + 1, j), e = p(i, j); b.fquad(kind, a, c, d, e, color, [a[0], a[2], d[0], d[2]], 4, 0.37, style); }
}
/** Boundary wall along local X with pillars and iron spears. Each length can be knocked down. */
function fence(b, chunk, lot, y, x0, x1, z, paint, ext, { h = 0.85, side = false, top = 0.95 } = {}) {
  const n = Math.max(1, Math.round((x1 - x0) / 3.6)), w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * w, m = a + w / 2, P = (u, d, yy) => (side ? [z + d, yy, u] : [u, yy, z + d]), mk = b.mark();
    const bx = (kind, u0, yy0, d0, u1, yy1, d1, c) => (side ? b.fbx(kind, z + d0, yy0, u0, z + d1, yy1, u1, c, 'xXzZY', h) : b.fbx(kind, u0, yy0, z + d0, u1, yy1, z + d1, c, 'xXzZY', h));
    bx(K.PLAIN, a, -1.2, -0.1, a + w, h, 0.1, paint); bx(K.PLAIN, a - 0.18, -1.2, -0.18, a + 0.18, h + top + 0.12, 0.18, paint); bx(K.CONCRETE, a - 0.23, h + top + 0.12, -0.23, a + 0.23, h + top + 0.22, 0.23, CONC);
    if (top > 0.1) b.quad(b.M.cut, P(a + 0.18, 0, h), P(a + w - 0.18, 0, h), P(a + w - 0.18, 0, h + top), P(a + 0.18, 0, h + top), col('#3c3a38'), cutUV(CUT.SPEAR));
    const [wx, wz] = side ? world(lot, z, m) : world(lot, m, z), piece = { parts: b.since(mk), x: wx, y, z: wz, h: h + 1, mode: 'topple' }; ext.pieces.push(piece);
    chunk.collider({ x: wx, z: wz, hx: side ? 0.16 : w / 2, hz: side ? w / 2 : 0.16, rot: lot.rot, y0: y - 1.4, y1: y + h + 0.6, mat: 'brick', breakable: 6200, onBreak: (e) => ext.fall(piece, e, 'brick', 22) });
  }
}
const TAU = Math.PI * 2;
function flag(b, x, y, z, h, s = 1) { // national flag on a mast
  b.bar(b.M.paint, [x, y - 0.4, z], [x, y + h, z], 0.045, 7, WHITE, 0.03); const W = b.M.white, R = [W[0], W[1], W[0], W[1]], w = 2.5 * s, H = 1.5 * s, y1 = y + h - 0.1, x0 = x + 0.05;
  // One sheet: the green is cut around the disc, so the two can ripple together without crossing.
  const cx = x0 + w * 0.45, cy = y1 - H / 2, r = w * 0.2, ang = []; for (let i = 0; i < 16; i++) ang.push((i / 16) * TAU);
  for (const px of [x0, x0 + w]) for (const e of [1, -1]) ang.push((Math.atan2((e * H) / 2, px - cx) + TAU) % TAU); ang.sort((a, c) => a - c);
  const P = ang.map((a) => { const c = Math.cos(a), t = Math.sin(a), k = Math.min(Math.abs(t) > 1e-6 ? H / 2 / Math.abs(t) : 1e9, c > 1e-6 ? (x0 + w - cx) / c : c < -1e-6 ? (x0 - cx) / c : 1e9); return [r, (r + k) / 2, k].map((d) => [cx + c * d, cy + t * d, z]); });
  const put = (c, ...q) => b.sign(R, ...q, { color: c, wave: q.map((v) => (0.16 * (v[0] - x0)) / w) }), green = col('#0b6446'), red = col('#c81e2c'), n = P.length;
  for (let i = 0; i < n; i++) { const a = P[i], c = P[(i + 1) % n]; for (let k = 0; k < 2; k++) put(green, a[k], a[k + 1], c[k + 1], c[k]); if (i % 2 === 0) put(red, a[0], c[0], P[(i + 2) % n][0], [cx, cy, z]); }
}
const petalGeo = (L, W, cup, lift, nu = 6, nv = 9) => { // one lily petal, growing along +Z and curling up
  const p = [], ix = []; for (let j = 0; j <= nv; j++) { const v = j / nv, w = W * Math.pow(Math.sin(Math.PI * Math.min(1, 0.10 + 0.9 * v)), 0.8) * (1 - 0.22 * v); for (let i = 0; i <= nu; i++) { const u = (i / nu) * 2 - 1; p.push(u * w, lift * Math.pow(v, 1.45) * L + cup * u * u * w, L * (v - 0.22 * lift * v * v)); } }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; ix.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
};

export function createLandmarks(ctx, M, town) {
  const { layout: L, terrain, atm } = ctx, A = M.atlases, base = new Map();
  const baseOf = (lot) => { if (!base.has(lot)) { let y = -1e9; for (const x of [-0.5, 0, 0.5]) for (const z of [-0.5, 0, 0.5]) { const [wx, wz] = world(lot, x * lot.w, z * lot.d); y = Math.max(y, terrain.height(wx, wz)); } base.set(lot, y + 0.12); } return base.get(lot); };
  const solid = (chunk, lot, y, x0, z0, x1, z1, h, mat = 'concrete') => { const [x, z] = world(lot, (x0 + x1) / 2, (z0 + z1) / 2); chunk.collider({ x, z, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, rot: lot.rot, y0: y - 2, y1: y + h, mat }); };
  const post = (chunk, lot, y, x, z, r, h) => { const [wx, wz] = world(lot, x, z); chunk.collider({ x: wx, z: wz, r, y0: y - 1.5, y1: y + h, mat: 'concrete' }); };
  const wideSign = (b, id, x, y, z, w, glow = 1.4) => { const h = w / 8; b.fbx(K.CONCRETE, x - w / 2 - 0.08, y - 0.08, z - 0.22, x + w / 2 + 0.08, y + h + 0.08, z - 0.01, shade(CONC, 0.6), 'xXyYZz', 1); b.sign(A.wide(id), [x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], { glow }); };
  const cols = (b, chunk, lot, y, xs, z, y0, y1, r, c, round = true) => { for (const x of xs) { if (round) b.fkind(K.PLAIN, (m) => { b.cyl(m, r, r * 0.92, y1 - y0, 10, xf(x, (y0 + y1) / 2, z), c, false); }, 2); else b.fbx(K.PLAIN, x - r, y0, z - r, x + r, y1, z + r, c, 'xXzZ', 2); b.fbx(K.PLAIN, x - r * 1.3, y0 - 0.02, z - r * 1.3, x + r * 1.3, y0 + 0.24, z + r * 1.3, shade(c, 0.9), 'xXzZY', 2); if (y0 < 1) post(chunk, lot, y, x, z, r, y1); } };
  const spread = (a, c, n) => Array.from({ length: n + 1 }, (_, i) => a + ((c - a) * i) / n);
  const win = (hw, hh, st) => ({ k: K.WINDOW, hw, hh, st });

  const kinds = {
    market: {
      shell(b, chunk, lot, y, hx, hz, ext) {
        const paint = col('#dccb9c'), trim = col('#8a3a2c'), r = makeRng(lot.seed), zf = hz - 3.2, zb = hz - 13.5, g = 3.4;
        const shop = (side, f, i) => (side === 0 ? { k: hash(i, f, 11 + lot.seed) < (f ? 0.5 : 0.84) ? K.SHOP : K.SHUTTER, cy: 1.36, hh: 1.27, st: Math.floor(hash(i, f, 5) * 6) } : side === 2 ? win(0.7, 0.6, 5) : null);
        for (const s of [-1, 1]) { const x0 = s < 0 ? -hx : g, x1 = s < 0 ? -g : hx; range(b, { x0, x1, z0: zb, z1: zf, floors: 2, gh: 3.6, fh: 3.3, paint, trim, bays: [8, 3], cell: shop, seed: 0.2 + s * 0.1, parapet: 1.1 }); solid(chunk, lot, y, x0, zb, x1, zf, 7.5); }
        // Gate tower with the name over it.
        b.fbx(K.PLAIN, -g - 0.4, 4.3, zb, g + 0.4, 9.6, hz + 0.5, paint, 'xXzZYy', 3); b.fbx(K.PLAIN, -g - 0.7, 9.6, zb - 0.2, g + 0.7, 9.95, hz + 0.8, trim, 'xXzZYy', 0.2); for (const s of [-1, 1]) { b.fbx(K.PLAIN, s * g - 0.55, -1.2, hz - 0.6, s * g + 0.55, 10.4, hz + 0.55, trim, 'xXzZY', 5); post(chunk, lot, y, s * g, hz, 0.6, 9); b.fkind(K.PLAIN, (m) => b.cyl(m, 0.55, 0.02, 0.9, 4, xf(s * g, 10.85, hz, Math.PI / 4), trim)); }
        for (let i = 0; i < 5; i++) b.trim(() => b.fbx(K.PLAIN, -g + 0.9 + i * 1.25, 7.55, hz + 0.5, -g + 1.35 + i * 1.25, 9.2, hz + 0.62, trim, 'xXZYy', 1));
        wideSign(b, WIDE_ID.newmarket, 0, 4.85, hz + 0.78, 15.2, 1.7);
        // Arcade in front, open gallery above it.
        for (const s of [-1, 1]) {
          const x0 = s < 0 ? -hx : g + 0.55, x1 = s < 0 ? -g - 0.55 : hx, xs = spread(x0 + 0.3, x1 - 0.3, 6); b.fbx(K.CONCRETE, x0, -1.4, zf, x1, 0, hz, shade(CONC, 0.95), 'xXZY', 1); b.fbx(K.CONCRETE, x0, 3.28, zf, x1, 3.6, hz, paint, 'xXZYy', 0.3); b.fbx(K.CONCRETE, x0, 6.75, zf, x1, 7.0, hz + 0.5, mixc(paint, CONC, 0.4), 'xXZYy', 0.3); cols(b, chunk, lot, y, xs, hz - 0.35, 0, 3.3, 0.2, trim, false); cols(b, chunk, lot, y, xs, hz - 0.35, 3.6, 6.75, 0.15, paint, false);
          for (let i = 0; i < xs.length - 1; i++) { b.quad(M.cut, [xs[i], 3.6, hz - 0.2], [xs[i + 1], 3.6, hz - 0.2], [xs[i + 1], 4.55, hz - 0.2], [xs[i], 4.55, hz - 0.2], col('#3a5a50'), cutUV(CUT.BARS)); const w = Math.min(xs[i + 1] - xs[i] - 0.5, 3.6), m = (xs[i] + xs[i + 1]) / 2, id = r.int(0, 33); b.sign(A.shop(id), [m - w / 2, 3.42 - w / 8, hz + 0.02], [m + w / 2, 3.42 - w / 8, hz + 0.02], [m + w / 2, 3.42 + w / 8, hz + 0.02], [m - w / 2, 3.42 + w / 8, hz + 0.02], { glow: r.chance(0.6) ? 1.3 : 0.2 }); }
          if (s < 0) b.sign(A.board(2), [x0 + 2, 7.6, hz - 0.5], [x0 + 12, 7.6, hz - 0.5], [x0 + 12, 11.5, hz - 0.5], [x0 + 2, 11.5, hz - 0.5], { layer: 1, glow: 0.5 }); else b.sign(A.board(0), [x1 - 12, 7.6, hz - 0.5], [x1 - 2, 7.6, hz - 0.5], [x1 - 2, 11.5, hz - 0.5], [x1 - 12, 11.5, hz - 0.5], { layer: 1, glow: 0.5 });
          const bx0 = s < 0 ? x0 + 2 : x1 - 12; b.fbx(K.CONCRETE, bx0, 7.6, hz - 0.62, bx0 + 10, 11.5, hz - 0.52, col('#4a4844'), 'xXzyY'); for (let i = 0; i < 5; i++) b.fkind(K.CONCRETE, (m) => { b.bar(m, [bx0 + 0.3 + i * 2.35, 7, hz - 0.7], [bx0 + 0.3 + i * 2.35, 11.4, hz - 0.7], 0.05, 4, RUST); b.bar(m, [bx0 + 0.3 + i * 2.35, 7, hz - 2.6], [bx0 + 0.3 + i * 2.35, 10.4, hz - 0.7], 0.04, 4, RUST); });
        }
        // Rows of tin-roofed stalls in the yard behind.
        for (let k = 0; k < 2; k++) { const z = -hz + 5 + k * 8.4, w = hx * 2 - 6; b.gable(M.tinRusty, w, 6.4, 1.3, xf(0, 3.0, z), shade([1, 1, 1], 0.95)); for (const s of [-1, 1]) for (let i = 0; i <= 10; i++) b.bar(M.paint, [-w / 2 + 0.3 + (i * (w - 0.6)) / 10, -0.6, z + s * 2.7], [-w / 2 + 0.3 + (i * (w - 0.6)) / 10, 3.1, z + s * 2.7], 0.05, 5, WOOD); solid(chunk, lot, y, -w / 2, z - 1.6, w / 2, z + 1.6, 2.2, 'wood'); b.fbx(K.PLAIN, -w / 2, -1, z - 1.6, w / 2, 1.1, z + 1.6, shade(paint, 0.7), 'xXzZY', 1); }
        void ext;
      },
      detail(b, chunk, lot, y, hx, hz, k, props) { const r = makeRng(lot.seed + 4); for (let i = 0; i < 14 * k; i++) { const x = (r.chance(0.5) ? -1 : 1) * r.range(5, hx - 1), [wx, wz] = world(lot, x, hz - 1.6); props.place(chunk, r.pick(['crate', 'stool', 'drum', 'crate']), wx, y + 0.0, wz, r() * 3, r); } for (let i = 0; i < 46 * k; i++) { const s = r.chance(0.5) ? -1 : 1, x = s * r.range(4.6, hx - 0.8), z = hz - 3.0, W = M.white, h = r.range(0.7, 1.2), c = shade(col(r.pick(['#b3262a', '#1f5a8c', '#d8a83a', '#2e7a4c', '#c84a7a', '#e0dac8', '#4a4a5a'])), r.range(0.7, 1)); b.sign([W[0], W[1], W[0], W[1]], [x - 0.2, 2.6 - h, z], [x + 0.2, 2.6 - h, z], [x + 0.16, 2.6, z], [x - 0.16, 2.6, z], { color: c, wave: [0.03, 0.03, 0, 0] }); } for (let i = 0; i < 10; i++) { const x = -hx + 3 + i * ((hx * 2 - 6) / 9); if (Math.abs(x) < 4) continue; b.lit(6, (m) => b.box(m, 1.2, 0.04, 0.04, xf(x, 3.2, hz - 1.6), col('#e6f4ff'))); } },
    },
    college: {
      shell(b, chunk, lot, y, hx, hz) {
        const paint = col('#d9b27a'), trim = col('#e6e0d0'), red = col('#8f3a2a'), z0 = -hz + 0.5, z1 = z0 + 8, zc = z1 + 3;
        const H = range(b, { x0: -hx + 1, x1: hx - 1, z0, z1, floors: 2, gh: 3.9, fh: 3.7, paint, trim, bays: [15, 2], cell: (side, f, i) => (side === 0 ? (i % 3 === 1 ? { k: K.DOOR, hw: 0.6, hh: 1.15, cy: 1.15 } : win(0.85, 0.8, 4 + 128)) : side === 2 ? win(0.9, 0.7, 5) : null), seed: 0.44 }); solid(chunk, lot, y, -hx + 1, z0, hx - 1, z1, H);
        const xs = spread(-hx + 1.2, hx - 1.2, 16); b.fbx(K.CONCRETE, -hx + 1, -1.4, z1, hx - 1, 0, zc + 0.3, CONC, 'xXZY', 1); b.fbx(K.PLAIN, -hx + 0.8, H - 0.28, z1, hx - 0.8, H, zc + 0.6, trim, 'xXZYy', 0.2); b.fbx(K.PLAIN, -hx + 1, 3.6, z1, hx - 1, 3.9, zc + 0.2, trim, 'xXZYy', 0.2);
        for (let i = 0; i < 16; i++) { arch(b, xs[i], xs[i + 1], 0, 3.6, zc, (xs[i + 1] - xs[i]) / 2 - 0.28, 2.1, 1.15, 0.32, paint, trim, true); b.quad(M.cut, [xs[i], 3.9, zc], [xs[i + 1], 3.9, zc], [xs[i + 1], 4.85, zc], [xs[i], 4.85, zc], col('#5a3a2c'), cutUV(CUT.BARS)); } cols(b, chunk, lot, y, xs, zc - 0.05, 3.9, H - 0.28, 0.17, trim); for (const x of xs) post(chunk, lot, y, x, zc, 0.25, 3.6);
        // Projecting porch with a stepped gable, year stone and name board.
        b.fbx(K.PLAIN, -5, 3.6, zc, 5, H + 1.6, zc + 3.4, paint, 'xXZYy', 3); b.fbx(K.PLAIN, -3, H + 1.6, zc + 1, 3, H + 2.7, zc + 3.4, paint, 'xXzZY', 1); b.fbx(K.PLAIN, -5.25, H + 1.5, zc, 5.25, H + 1.75, zc + 3.6, trim, 'xXZYy', 0.1); b.fbx(K.PLAIN, -3.2, H + 2.7, zc + 0.9, 3.2, H + 2.9, zc + 3.6, trim, 'xXzZYy', 0.1); cols(b, chunk, lot, y, [-4.6, -1.7, 1.7, 4.6], zc + 3, 0, 3.6, 0.26, trim); b.fbx(K.CONCRETE, -5.2, -1.4, zc, 5.2, -0.02, zc + 3.6, CONC, 'xXZY', 1); for (let i = 0; i < 3; i++) b.cell(K.WINDOW, -4.6 + i * 3.07, 4.2, -4.6 + (i + 1) * 3.07, 6.2, zc + 3.41, -4.6 + (i + 0.5) * 3.07, 5.15, 0.8, 0.72, 0.2 + i * 0.3, 4 + 32, paint, 6.4);
        wideSign(b, WIDE_ID.college, 0, 6.45, zc + 3.72, 9.6, 0.7); b.fkind(K.PLAIN, (m) => { b.cyl(m, 0.62, 0.62, 0.12, 20, xf(0, H + 2.15, zc + 3.44, 0, Math.PI / 2), WHITE); b.box(m, 0.05, 0.42, 0.03, xf(0.02, H + 2.3, zc + 3.53, 0, 0, -0.5), [0.02, 0.02, 0.02]); b.box(m, 0.05, 0.3, 0.03, xf(0.1, H + 2.12, zc + 3.53, 0, 0, -1.7), [0.02, 0.02, 0.02]); });
        b.caster(() => { b.fbx(K.PLAIN, -5, 3.6, zc, 5, H + 2, zc + 3.4, paint, 'xXZYy'); b.fbx(K.PLAIN, -hx + 1, H - 0.28, z1, hx - 1, H, zc + 0.6, paint, 'xXZYy'); b.fbx(K.PLAIN, -hx + 1, 3.6, z1, hx - 1, 3.9, zc + 0.2, paint, 'xXZYy'); }); void red;
      },
      detail(b, chunk, lot, y, hx, hz, k, props, ext) {
        const wall = col('#c98f5c'); fence(b, chunk, lot, y, -hx, -3.4, hz - 0.3, wall, ext); fence(b, chunk, lot, y, 3.4, hx, hz - 0.3, wall, ext);
        for (const s of [-1, 1]) { b.fbx(K.PLAIN, s * 3 - 0.45, -1.2, hz - 0.75, s * 3 + 0.45, 4.1, hz + 0.1, wall, 'xXzZY', 2); post(chunk, lot, y, s * 3, hz - 0.3, 0.5, 4); b.quad(M.cut, [s * 2.55, 0, hz - 0.35], [s * 2.55 - s * 0.6, 0, hz - 2.5], [s * 2.55 - s * 0.6, 2.2, hz - 2.5], [s * 2.55, 2.2, hz - 0.35], col('#2f4a70'), cutUV(CUT.BARS2)); } b.fbx(K.PLAIN, -3.7, 4.1, hz - 0.8, 3.7, 4.35, hz + 0.15, WHITE, 'xXzZYy', 0.2); wideSign(b, WIDE_ID.college, 0, 4.42, hz + 0.05, 7.4, 0.8);
        const [mx, mz] = [-hx * 0.55, 3]; // Shaheed Minar: five white frames before a red disc, on steps, with flowers
        for (let i = 0; i < 3; i++) b.fbx(K.CONCRETE, mx - 5 + i * 0.4, i * 0.16 - 0.4, mz - 2 + i * 0.35, mx + 5 - i * 0.4, 0.16 + i * 0.16, mz + 2.6 - i * 0.4, i % 2 ? CONC : col('#8f3a2a'), 'xXzZY', 1); for (const [i, h, w] of [[-2, 3.0, 0.8], [-1, 3.6, 0.9], [0, 4.6, 1.5], [1, 3.6, 0.9], [2, 3.0, 0.8]]) { const x = mx + i * 1.55; for (const e of [-1, 1]) b.fbx(K.PLAIN, x + e * w / 2 - 0.09, 0.4, mz - 0.75, x + e * w / 2 + 0.09, h, mz - 0.5, WHITE, 'xXzZY', 2); b.push(xf(x, h, mz - 0.62, 0, i ? 0 : 0.45)); b.fbx(K.PLAIN, -w / 2 - 0.09, -0.05, -0.12, w / 2 + 0.09, i ? 0.15 : 1.1, 0.12, WHITE, 'xXzZYy', 0.5); b.pop(); for (let e = 0; e < 3; e++) b.fbx(K.PLAIN, x - w / 2 + ((e + 1) * w) / 4 - 0.025, 0.4, mz - 0.65, x - w / 2 + ((e + 1) * w) / 4 + 0.025, h, mz - 0.6, WHITE, 'xXzZ', 2); } b.fkind(K.PLAIN, (m) => b.cyl(m, 1.5, 1.5, 0.08, 28, xf(mx, 2.6, mz - 1.0, 0, Math.PI / 2), col('#b3201f')));
        solid(chunk, lot, y, mx - 4.6, mz - 1.6, mx + 4.6, mz + 1.4, 3); flag(b, hx * 0.42, 0, 5, 8.6); post(chunk, lot, y, hx * 0.42, 5, 0.06, 6); const r = makeRng(9); for (let i = 0; i < 7; i++) { const x = -hx + 3 + i * ((hx * 2 - 6) / 6); if (Math.abs(x) < 6) continue; const [wx, wz] = world(lot, x, hz - 3); tree(b, x, 0, hz - 3, r, r.range(1.3, 1.9), i % 2); post(chunk, lot, y, x, hz - 3, 0.12, 3); void wx; void wz; } for (let i = 0; i < 16 * k; i++) plant(b, mx + r.range(-4.5, 4.5), 0.1, mz + 2.9 + r.range(0, 0.5), r.range(0.6, 1), r, false);
      },
    },
    hospital: {
      shell(b, chunk, lot, y, hx, hz) {
        const paint = col('#dfe2dc'), trim = col('#7fa6a0'), z1 = hz - 11, z0 = -hz + 1;
        const H = range(b, { x0: -hx + 1, x1: hx - 1, z0, z1, floors: 4, gh: 3.8, fh: 3.2, paint, trim, bays: [16, 5], cell: (side, f, i, n) => (side === 0 && f === 0 && (i === 7 || i === 8) ? { k: K.GLASS, hw: 1.6, hh: 1.4, cy: 1.45, st: 1 } : side % 2 && i % 2 ? null : win(1.05, 0.78, 1 + 4 + 32)), seed: 0.62, parapet: 1.1 }); solid(chunk, lot, y, -hx + 1, z0, hx - 1, z1, H);
        for (let f = 0; f < 4; f++) { const yy = (f ? 3.8 + (f - 1) * 3.2 : 0) + 2.75; b.trim(() => { b.fbx(K.CONCRETE, -hx + 1, yy, z1, hx - 1, yy + 0.08, z1 + 0.6, mixc(paint, CONC, 0.3), 'xXZYy', 0.2); }); }
        b.fbx(K.PLAIN, -3.6, 0, z1 - 0.5, 3.6, H + 4, z1 + 0.35, paint, 'xXZYz', 6); b.fbx(K.PLAIN, -3.8, H + 4, z1 - 0.7, 3.8, H + 4.25, z1 + 0.55, trim, 'xXzZYy', 0.2); b.cell(K.GLASS, -2.6, 4.2, 2.6, H - 0.4, z1 + 0.36, 0, (H + 3.8) / 2, 2.4, (H - 4.8) / 2, 0.31, 1, paint, H);
        { // Emblem: a red crescent on a white disc.
          const cy = H + 2.0, z = z1 + 0.37; b.lit(0.9, (m) => b.cyl(m, 1.45, 1.45, 0.06, 28, xf(0, cy, z, 0, Math.PI / 2), col('#f0efe8'))); const n = 18, W = M.white, R = [W[0], W[1], W[0], W[1]]; for (let i = 0; i < n; i++) { const q = (t) => { const a = 0.62 + (t / n) * (Math.PI * 2 - 1.24), o = [Math.cos(a) * 1.05, Math.sin(a) * 1.05], c = 0.36, ri = 0.84, a2 = Math.atan2(Math.sin(a) * 1.05, Math.cos(a) * 1.05 - c); return [o, [c + Math.cos(a2) * ri, Math.sin(a2) * ri]]; }, [o0, i0] = q(i), [o1, i1] = q(i + 1); b.sign(R, [o0[0], cy + o0[1], z + 0.05], [o1[0], cy + o1[1], z + 0.05], [i1[0], cy + i1[1], z + 0.05], [i0[0], cy + i0[1], z + 0.05], { color: col('#c81c24'), glow: 0.9 }); }
        }
        const zp = z1 + 6; b.fbx(K.PLAIN, -6, 3.5, z1, 6, 4.1, zp, paint, 'xXZYy', 0.5); b.fbx(K.PLAIN, -6.1, 3.42, z1, 6.1, 3.6, zp + 0.1, trim, 'xXZYy', 0.1); cols(b, chunk, lot, y, [-5.5, 5.5], zp - 0.5, 0, 3.5, 0.28, paint); wideSign(b, WIDE_ID.hospital, 0, 4.25, zp - 0.1, 11.4, 1.6); b.fbx(K.CONCRETE, -5.6, -1.2, z1, 5.6, 0, zp - 1.5, CONC, 'xXZY', 1);
        b.caster(() => { b.fbx(K.PLAIN, -6, 3.5, z1, 6, 4.1, zp, paint, 'xXZYy'); b.fbx(K.PLAIN, -3.6, H, z1 - 0.5, 3.6, H + 4, z1 + 0.35, paint, 'xXzZY'); });
        const r = makeRng(3); for (let i = 0; i < 5; i++) { const x = -hx + 5 + i * 11; b.fbx(K.CONCRETE, x - 1, H, z0 + 2, x + 1, H + 1.4, z0 + 4, CONC, 'xXzZY', 1); b.fkind(K.CONCRETE, (m) => b.cyl(m, 0.8, 0.8, 1.4, 10, xf(x, H + 2.1, z0 + 3), r.chance(0.5) ? col('#26282a') : STEEL)); }
        court(ctx, b, lot, y, -hx, z1, hx, hz, K.CONCRETE, shade(CONC, 0.92));
      },
      detail(b, chunk, lot, y, hx, hz, k, props, ext) {
        const wall = col('#c9cfc8'); fence(b, chunk, lot, y, -hx, -hx + 16, hz - 0.3, wall, ext); fence(b, chunk, lot, y, -8, 8, hz - 0.3, wall, ext, { h: 0.6 }); fence(b, chunk, lot, y, hx - 16, hx, hz - 0.3, wall, ext); const r = makeRng(5);
        for (let i = 0; i < 3; i++) { const x = hx - 13 + i * 4.2, z = hz - 6.4, [wx, wz] = world(lot, x, z); if (i < 2) props.place(chunk, 'ambulance', wx, terrain.height(wx, wz) + 0.06, wz, lot.rot + (i ? 0 : Math.PI), r, '#ffffff'); } for (let i = 0; i < 9; i++) { const [wx, wz] = world(lot, -hx + 4 + i * 0.85, hz - 7); props.place(chunk, 'bike', wx, terrain.height(wx, wz) + 0.06, wz, lot.rot + Math.PI + r.range(-0.1, 0.1), r); }
        for (const x of [-6.5, 6.5]) for (let i = 0; i < 4 * k; i++) plant(b, x + r.range(-0.5, 0.5), 0.05, hz - 9 + i * 0.7, r.range(0.9, 1.3), r); for (const x of [-hx + 2.4, -11, 11]) { tree(b, x, 0, hz - 2.4, r, 1.6, 0); post(chunk, lot, y, x, hz - 2.4, 0.12, 3); } for (const x of [-8.6, 8.6]) { b.lit(7, (m) => b.box(m, 0.3, 0.3, 0.3, xf(x, 2.6, hz - 0.3), col('#fff2d8'))); b.bar(M.paint, [x, 0, hz - 0.3], [x, 2.45, hz - 0.3], 0.05, 6, STEEL); const [wx, wz] = world(lot, x, hz - 0.3); chunk.light({ x: wx, y: y + 2.6, z: wz, color: '#fff0d8', power: 1.4 }); }
      },
    },
    cinema: {
      shell(b, chunk, lot, y, hx, hz) {
        const paint = col('#c9a45c'), trim = col('#93302a'), pale = col('#e2d6b4'), zf = hz - 6;
        const H = range(b, { x0: -hx + 0.6, x1: hx - 0.6, z0: -hz + 0.6, z1: zf - 5, floors: 1, gh: 11.6, fh: 1, paint: shade(paint, 0.85), trim, bays: [6, 5], cell: (side, f, i) => (side % 2 && i % 2 ? { k: K.VENT, hw: 0.7, hh: 0.4, cy: 9.4 } : null), seed: 0.71, parapet: 0.5 }); solid(chunk, lot, y, -hx + 0.6, -hz + 0.6, hx - 0.6, zf, H);
        b.gable(M.tinRusty, hx * 2 - 0.6, hz * 2 - 11.4, 2.6, xf(0, H + 0.4, -5.2), [1, 1, 1]);
        range(b, { x0: -hx + 0.6, x1: hx - 0.6, z0: zf - 5, z1: zf, floors: 1, gh: 13.4, fh: 1, paint, trim, bays: [1, 1], cell: () => null, seed: 0.55, parapet: 0.8, skip: [2] });
        // Stepped fins and rounded name tower in the style of the sixties.
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.fbx(K.PLAIN, s * (6.2 + i * 0.95) - 0.22, 4.2, zf, s * (6.2 + i * 0.95) + 0.22, 17 - i * 1.5, zf + 1.1 - i * 0.25, i % 2 ? pale : trim, 'xXzZY', 4); b.fbx(K.PLAIN, -5.9, 11.8, zf, 5.9, 16.4, zf + 0.5, pale, 'xXzZY', 2); wideSign(b, WIDE_ID.cinema, 0, 13.4, zf + 0.92, 11.6, 2.2);
        const film = (i, x, w, y0) => { const h = w * 1.252; b.fbx(K.CONCRETE, x - w / 2 - 0.15, y0 - 0.15, zf, x + w / 2 + 0.15, y0 + h + 0.15, zf + 0.16, WOOD, 'xXZyY', 1); b.sign(A.film(i), [x - w / 2, y0, zf + 0.18], [x + w / 2, y0, zf + 0.18], [x + w / 2, y0 + h, zf + 0.18], [x - w / 2, y0 + h, zf + 0.18], { layer: 1, glow: 0.75 }); }; film(0, 0, 5.4, 4.7); film(1, -hx + 5, 6.3, 4.6); film(2, -hx + 11.6, 5.2, 5.2); film(3, hx - 5, 6.3, 4.6); film(4, hx - 11.6, 5.2, 5.2);
        b.fbx(K.PLAIN, -hx + 2, 3.7, zf, hx - 2, 4.15, hz - 1.5, trim, 'xXZYy', 0.4); b.fbx(K.PLAIN, -hx + 2, 3.62, hz - 1.6, hx - 2, 4.3, hz - 1.4, pale, 'xXzZYy', 0.2); cols(b, chunk, lot, y, spread(-hx + 3.4, hx - 3.4, 6), hz - 2.3, 0, 3.7, 0.24, pale); b.fbx(K.CONCRETE, -hx + 1, -1.4, zf, hx - 1, 0, hz - 1.2, CONC, 'xXZY', 1);
        const cw = (hx * 2 - 5) / 9; for (let i = 0; i < 9; i++) { const x = -hx + 2.5 + i * cw, m = x + cw / 2, k = i === 4 || i === 3 || i === 5 ? K.GATE : i % 2 ? K.VENT : 0; if (k === K.VENT) b.cell(k, x, 0, x + cw, 3.65, zf + 0.02, m, 1.5, 0.45, 0.35, i * 0.1, 4, pale, 3.7); else if (k) b.cell(k, x, 0, x + cw, 3.65, zf + 0.02, m, 1.4, cw / 2 - 0.35, 1.4, i * 0.13, 0, pale, 3.7); else { b.blank(x, 0, x + cw, 3.65, zf + 0.02, pale, 0.2, 3.7); for (const e of [-0.95, 0.95]) { const f = A.film((i * 2 + (e > 0 ? 1 : 0)) % 5); b.trim(() => b.fbx(K.CONCRETE, m + e - 0.84, 0.72, zf + 0.02, m + e + 0.84, 2.83, zf + 0.09, WOOD, 'xXZYy')); b.sign(f, [m + e - 0.76, 0.8, zf + 0.10], [m + e + 0.76, 0.8, zf + 0.10], [m + e + 0.76, 2.72, zf + 0.10], [m + e - 0.76, 2.72, zf + 0.10], { layer: 1, glow: 0.9 }); } } }
        for (let i = 0; i < 26; i++) b.lit(8, (m) => b.box(m, 0.1, 0.1, 0.1, xf(-hx + 2.6 + i * ((hx * 2 - 5.2) / 25), 3.96, hz - 1.36), col(i % 2 ? '#ffd27a' : '#ff8a5a'), 'xXyYZ'));
        b.caster(() => { b.fbx(K.PLAIN, -hx + 2, 3.7, zf, hx - 2, 4.15, hz - 1.5, trim, 'xXZYy'); b.fbx(K.PLAIN, -5.9, 11.8, zf, 5.9, 16.4, zf + 0.5, pale, 'xXzZY'); });
      },
      detail(b, chunk, lot, y, hx, hz, k, props) { const r = makeRng(lot.seed + 2); for (let i = 0; i < 6; i++) { const [wx, wz] = world(lot, -hx + 4 + i * 0.9, hz - 0.4); props.place(chunk, 'bike', wx, terrain.height(wx, wz) + 0.05, wz, lot.rot + Math.PI + r.range(-0.1, 0.1), r); } const [tx, tz] = world(lot, hx - 6, hz - 0.2); props.place(chunk, 'tea', tx, terrain.height(tx, tz) + 0.05, tz, lot.rot + 1.6, r); for (let i = 0; i < 9 * k; i++) { const x = r.range(-hx + 3, hx - 3); b.lit(5, (m) => b.box(m, 0.9, 0.04, 0.04, xf(x, 3.55, hz - 3), col('#ffe2b0'))); } },
    },
    mosque: {
      shell(b, chunk, lot, y, hx, hz) {
        const paint = col('#dfe3d8'), trim = col('#4f8a76'), band = col('#c9d6c8'), X = 15, z1 = hz - 12, z0 = -hz + 1.2, H = 7.6;
        const top = range(b, { x0: -X, x1: X, z0, z1: z1 - 3.4, floors: 2, gh: 4.4, fh: 3.2, paint, trim: band, bays: [9, 5], cell: (side, f, i) => (side === 0 && !f ? { k: K.LOUVER, hw: 0.72, hh: 1.25, cy: 1.3, st: 128 } : side === 2 && !f ? null : { k: K.WINDOW, hw: 0.62, hh: 0.95, cy: f ? 1.55 : 2.1, st: 1 + 8 + 64 }), seed: 0.12, parapet: 1.0 }); solid(chunk, lot, y, -X, z0, X, z1 - 3.4, top); void H;
        // Verandah of pointed arches, the middle one taller.
        const xs = spread(-X, X, 7); b.fbx(K.CONCRETE, -X - 0.4, -1.5, z1 - 3.4, X + 0.4, 0, z1 + 0.5, mixc(CONC, '#ffffff', 0.25), 'xXZY', 1); b.fbx(K.CONCRETE, -X - 0.8, -1.5, z1 + 0.5, X + 0.8, -0.14, z1 + 1.0, CONC, 'xXZY', 1);
        for (let i = 0; i < 7; i++) { const mid = i === 3; arch(b, xs[i], xs[i + 1], 0, mid ? 6.6 : 5.0, z1, mid ? 1.55 : 1.35, mid ? 3.0 : 2.3, mid ? 2.0 : 1.55, 0.5, paint, trim); if (mid) { for (const e of [0, 1]) b.fbx(K.PLAIN, xs[i + e] - 0.22, 0, z1 - 0.3, xs[i + e] + 0.22, 7.4, z1 + 0.22, band, 'xXzZY', 3); b.fbx(K.PLAIN, xs[i], 6.6, z1 - 0.5, xs[i + 1], 7.2, z1, paint, 'xXzZY', 0.6); } } b.fbx(K.PLAIN, -X, 5.0, z1 - 0.3, X, 5.75, z1, paint, 'xXzZY', 0.8); b.trim(() => b.fbx(K.PLAIN, -X - 0.1, 4.75, z1 - 0.05, X + 0.1, 4.98, z1 + 0.14, trim, 'xXZYy', 0.1)); b.fbx(K.ROOF, -X, 4.75, z1 - 3.4, X, 5.0, z1 - 0.5, CONC, 'xXYy'); for (const x of xs) post(chunk, lot, y, x, z1 - 0.25, 0.42, 5); for (const x of [-X, X]) b.fbx(K.PLAIN, x - 0.15, 0, z1 - 3.4, x + 0.15, 5, z1, paint, 'xXzZ', 3);
        for (let i = 0; i <= 26; i++) b.trim(() => b.fbx(K.PLAIN, -X + (i * 2 * X) / 26 - 0.16, 5.75, z1 - 0.28, -X + (i * 2 * X) / 26 + 0.16, 6.15, z1 - 0.02, band, 'xXzZY', 0.3));
        const zc = (z0 + z1 - 3.4) / 2; dome(b, 0, top + 0.1, zc, 4.7, paint, 30); for (const s of [-1, 1]) dome(b, s * 9.6, top, zc, 2.7, paint, 22); for (const s of [-1, 1]) { minaret(b, s * (X + 1.1), z1 - 0.9, 25, 1.05, paint, trim); post(chunk, lot, y, s * (X + 1.1), z1 - 0.9, 1.3, 20); }
        b.caster(() => { b.fbx(K.PLAIN, -X, 4.7, z1 - 3.4, X, 5.75, z1, paint, 'xXzZYy'); for (const [x, r] of [[0, 4.6], [-9.6, 2.6], [9.6, 2.6]]) b.fkind(K.PLAIN, (m) => b.add(m, new THREE.SphereGeometry(r, 10, 5, 0, 6.3, 0, 1.6), xf(x, top + r * 0.4, zc), paint)); for (const s of [-1, 1]) b.fkind(K.PLAIN, (m) => b.cyl(m, 1, 0.8, 25, 6, xf(s * (X + 1.1), 12.5, z1 - 0.9), paint)); });
        court(ctx, b, lot, y, -hx + 0.3, z1 + 0.6, hx - 0.3, hz - 0.3, K.PAVE, col('#a9a496'), 1);
      },
      detail(b, chunk, lot, y, hx, hz, k, props, ext) {
        const paint = col('#d6ddd0'), trim = col('#4f8a76'); fence(b, chunk, lot, y, -hx, -4.2, hz - 0.3, paint, ext); fence(b, chunk, lot, y, 4.2, hx, hz - 0.3, paint, ext); for (const s of [-1, 1]) fence(b, chunk, lot, y, -hz + 1, hz - 1, s * (hx - 0.3), paint, ext, { side: true, h: 1.7, top: 0 });
        arch(b, -4.0, 4.0, 0, 6.2, hz + 0.15, 2.1, 3.0, 1.9, 0.9, paint, trim); b.fquad(K.PLAIN, [4, 0, hz - 0.75], [-4, 0, hz - 0.75], [-4, 0.01, hz - 0.75], [4, 0.01, hz - 0.75], paint); b.push(xf(0, 0, hz - 0.3, Math.PI)); arch(b, -4.0, 4.0, 0, 6.2, 0.45, 2.1, 3.0, 1.9, 0.1, paint, null); b.pop(); for (const s of [-1, 1]) { b.fbx(K.PLAIN, s * 4 - 0.4, -1.2, hz - 0.95, s * 4 + 0.4, 6.9, hz + 0.35, paint, 'xXzZY', 3); dome(b, s * 4, 6.85, hz - 0.3, 0.45, paint, 10); post(chunk, lot, y, s * 3.1, hz - 0.3, 1.0, 6); } b.fbx(K.PLAIN, -4, 6.2, hz - 0.8, 4, 6.45, hz + 0.3, trim, 'xXzZYy', 0.2); wideSign(b, WIDE_ID.mosque, 0, 5.12, hz + 0.42, 7.2, 0.9);
        const r = makeRng(12), tx = -hx + 6; // washing place: low tiled trough with taps and stools under a tin roof
        b.fbx(K.PLAIN, tx - 3.4, -0.6, hz - 7.4, tx + 3.4, 0.7, hz - 6.6, col('#8fb7ae'), 'xXzZY', 1); for (let i = 0; i < 8; i++) { const x = tx - 3 + i * 0.86; b.bar(M.paint, [x, 0.55, hz - 6.6], [x, 0.5, hz - 6.42], 0.02, 5, STEEL); b.fbx(K.CONCRETE, x - 0.17, -0.3, hz - 6.0, x + 0.17, 0.3, hz - 5.7, CONC, 'xXzZY', 1); } b.gable(M.tin, 7.4, 3.2, 0.5, xf(tx, 2.5, hz - 6.6), [1, 1, 1]); for (const e of [-1, 1]) for (const f of [-1, 1]) b.bar(M.paint, [tx + e * 3.4, -0.3, hz - 6.6 + f * 1.4], [tx + e * 3.4, 2.5, hz - 6.6 + f * 1.4], 0.045, 6, STEEL); solid(chunk, lot, y, tx - 3.4, hz - 7.6, tx + 3.4, hz - 6.4, 0.8);
        for (const x of [hx - 4, hx - 10]) { tree(b, x, 0, hz - 4.5, r, 1.9, 0); post(chunk, lot, y, x, hz - 4.5, 0.14, 3); } for (let i = 0; i < 10 * k; i++) plant(b, hx - 2 - i * 1.1, 0.02, hz - 1.2, r.range(0.7, 1.1), r); for (const x of [-9, 0, 9]) { b.lit(6, (m) => b.box(m, 0.22, 0.3, 0.22, xf(x, 3.9, hz - 13.6), col('#ffe6bc'))); const [wx, wz] = world(lot, x, hz - 13); chunk.light({ x: wx, y: y + 3.8, z: wz, color: '#ffe0b0', power: 1.4 }); } void props;
      },
    },
    garage: {
      shell(b, chunk, lot, y, hx, hz) {
        const paint = col('#7f8f97'), z1 = hz - 4; range(b, { x0: -hx + 0.3, x1: hx - 0.3, z0: -hz + 0.5, z1, floors: 1, gh: 4.6, fh: 1, paint, trim: CONC, bays: [2, 3], cell: (side, f, i) => (side === 0 ? { k: K.SHOP, hw: 2.4, hh: 1.75, cy: 1.8, st: 4 } : side === 2 ? null : i === 1 ? { k: K.WINDOW, hw: 0.8, hh: 0.5, cy: 3, st: 4 } : null), seed: 0.8, parapet: 0.4 }); solid(chunk, lot, y, -hx + 0.3, -hz + 0.5, hx - 0.3, z1, 4.6);
        b.sign(A.shop(18), [-4, 3.75, z1 + 0.12], [4, 3.75, z1 + 0.12], [4, 5.75, z1 + 0.12], [-4, 5.75, z1 + 0.12], { glow: 0.9 }); b.fbx(K.CONCRETE, -4.05, 3.7, z1, 4.05, 5.8, z1 + 0.1, shade(CONC, 0.5), 'xXyYz', 1);
        b.push(xf(0, 3.55, z1 + 1.7, 0, 0.12)); b.quad(M.tinRusty, [-hx + 0.4, 0, 1.7], [hx - 0.4, 0, 1.7], [hx - 0.4, 0, -1.7], [-hx + 0.4, 0, -1.7], [1, 1, 1]); b.quad(M.tinRusty, [-hx + 0.4, -0.02, -1.7], [hx - 0.4, -0.02, -1.7], [hx - 0.4, -0.02, 1.7], [-hx + 0.4, -0.02, 1.7], [0.7, 0.7, 0.7]); b.pop(); for (const x of [-hx + 0.7, 0, hx - 0.7]) { b.bar(M.paint, [x, -0.6, hz - 0.8], [x, 3.4, hz - 0.8], 0.05, 6, RUST); post(chunk, lot, y, x, hz - 0.8, 0.07, 3); } court(ctx, b, lot, y, -hx, z1, hx, hz, K.CONCRETE, shade(CONC, 0.55), 0, 3);
      },
      detail(b, chunk, lot, y, hx, hz, k, props) {
        const r = makeRng(lot.seed), P = M.paint, z1 = hz - 4; for (let c = 0; c < 3; c++) for (let i = 0; i < r.int(3, 6); i++) b.add(P, TYRE, xf(-hx + 1.1 + c * 0.75, 0.1 + i * 0.19, z1 + 0.6, r() * 3, Math.PI / 2), col('#1c1b1a')); for (let i = 0; i < 4; i++) b.add(P, TYRE, xf(hx - 0.9, 0.36, z1 + 0.5 + i * 0.24, Math.PI / 2 - 0.15), col('#1c1b1a')); b.bx(P, -0.6, 0, z1 + 0.05, 1.6, 0.85, z1 + 0.65, shade(WOOD, 0.7)); b.bx(P, 0.9, 0.85, z1 + 0.15, 1.25, 1.1, z1 + 0.45, col('#2c4a6a')); for (let i = 0; i < 8; i++) b.box(P, r.range(0.05, 0.3), 0.06, 0.08, xf(-0.4 + r() * 1.2, 0.89, z1 + 0.2 + r() * 0.35, r() * 3), STEEL);
        b.bx(P, 1.9, 0, z1 + 0.1, 2.4, 1.1, z1 + 0.6, col('#9a2c22')); b.cyl(P, 0.2, 0.2, 0.9, 12, xf(2.8, 0.55, z1 + 0.4, 0, 0, Math.PI / 2), col('#9a2c22')); // compressor
        for (const [id, x, z, a] of [['bike', -2, hz - 1.6, 0.5], ['bike', 2.6, hz - 1.4, -0.7], ['rickshaw', 0.4, hz - 1.5, 1.2], ['drum', hx - 1.2, z1 + 1.9, 0], ['drum', hx - 1.9, z1 + 1.9, 0], ['drum', hx - 1.5, z1 + 2.6, 0]]) { const [wx, wz] = world(lot, x, z); props.place(chunk, id, wx, terrain.height(wx, wz) + 0.06, wz, lot.rot + a, r); }
        const [wx, wz] = world(lot, 0, hz - 1.8); for (let i = 0; i < 6; i++) b.decal(D.STAIN, wx + r.range(-4, 4), wz + r.range(-1.6, 1.6), r.range(0.5, 1.3), r.range(0.4, 1), r() * 3, (x, z) => terrain.height(x, z) + 0.075, { color: [0.02, 0.018, 0.015], seed: r(), power: 0.85, step: 0.7 }); b.lit(6, (m) => b.box(m, 1.2, 0.04, 0.04, xf(0, 3.3, z1 + 0.5), col('#e6f4ff'))); void k;
      },
    },
  };
  const TYRE = new THREE.TorusGeometry(0.24, 0.095, 6, 14);

  // ------------------------------------------------------------ Shapla Chattar
  const R = L.roundabout, chunkHas = (c) => R.x >= c.x0 && R.x < c.x1 && R.z >= c.z0 && R.z < c.z1, ry = town.level(R.x, R.z);
  const water = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.018, 0.05, 0.048), roughness: 0.09, metalness: 0 }); water.name = 'cityPool'; water.userData.noCast = true;
  water.onBeforeCompile = (s) => { atm.patch(s); s.uniforms.tNz = { value: M.noise }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform sampler2D tNz;').replace('#include <normal_fragment_maps>', 'vec2 rp=vWP.xz*.23; float r1=texture2D(tNz,rp+uTime*.031).b,r2=texture2D(tNz,rp*1.7-uTime*.043).b,r3=texture2D(tNz,rp.yx*1.3+uTime*.037).b; normal=normalize(normal+(viewMatrix*vec4(r1-r2,0.,r2-r3,0.)).xyz*.35);'); };
  water.customProgramCacheKey = () => 'cityPool';
  const jets = new THREE.ShaderMaterial({ // droplets thrown up by the fountain, worked out on the graphics card
    transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uH: { value: 720 } }]),
    vertexShader: 'attribute vec4 jet; varying float vA; uniform float uT, uH;\n#include <fog_pars_vertex>\nvoid main(){ float t=fract(uT*.72+jet.x)*1.45; vec3 d=vec3(cos(jet.y),0.,sin(jet.y)); vec3 p=position+d*jet.z*t+vec3(0.,jet.w*t-4.9*t*t,0.); vec4 mvPosition=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mvPosition; float s=.035+.05*t; gl_PointSize=clamp(s*uH*projectionMatrix[1][1]/max(-mvPosition.z,.3),1.,26.); vA=(p.y<position.y-.1?0.:1.)*(.65-.28*t)*smoothstep(110.,60.,-mvPosition.z);\n#include <fog_vertex>\n}',
    fragmentShader: 'varying float vA;\n#include <fog_pars_fragment>\nvoid main(){ float r=length(gl_PointCoord-.5)*2.; if(vA<.01) discard; gl_FragColor=vec4((uHorizon*.95+uSunCol*.10+vec3(.10,.11,.12)*uNight),vA*smoothstep(1.,.1,r)*.62);\n#include <fog_fragment>\n}',
  });
  function shapla(b, chunk, near) {
    if (!chunkHas(chunk)) return;
    b.push(xf(R.x, ry, R.z)); b.care = 256;
    if (!near) {
      const stone = col('#c9c4b4'), n = 40; const ring = (r0, y0, r1, y1, kind, c, uv = 0.5) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.28318, e = ((i + 1) / n) * 6.28318, p = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r]; b.fquad(kind, p(e, r0, y0), p(a, r0, y0), p(a, r1, y1), p(e, r1, y1), c, [e * r0, uv, a * r0, uv + 0.3], 0.5, 0.4, kind === K.KERB ? 1 : 0); } };
      ring(8.1, -0.3, 8.06, 0.26, K.KERB, [1, 1, 1], 0); ring(8.06, 0.26, 7.2, 0.28, K.PAVE, col('#a79f8c')); ring(6.6, 0.28, 6.55, 0.98, K.PLAIN, stone); ring(6.62, 0.98, 6.62, 1.06, K.PLAIN, WHITE); ring(6.62, 1.06, 6.15, 1.06, K.PLAIN, WHITE); ring(7.2, 0.28, 6.58, 0.28, K.PAVE, col('#a79f8c')); for (let i = 0; i < n; i++) { const a = (i / n) * 6.28318, e = ((i + 1) / n) * 6.28318, p = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r]; b.fquad(K.PLAIN, p(a, 6.15, 0.4), p(e, 6.15, 0.4), p(e, 6.15, 1.06), p(a, 6.15, 1.06), col('#7fb0a8'), null, 0.6); }
      b.push(xf(0, 0.78, 0)); b.add(water, new THREE.RingGeometry(0.05, 6.16, 40, 1), xf(0, 0, 0, 0, -Math.PI / 2), [1, 1, 1]); b.pop();
      // The flower: leaves on the water, a stalk, sepals, then four rings of petals and the yellow heart.
      const leaf = new THREE.CircleGeometry(1, 20, 0.22, Math.PI * 2 - 0.44); for (let i = 0; i < 7; i++) { const a = i * 0.8976 + 0.3, r = 3.9 + (i % 2) * 0.7; b.fkind(K.CONCRETE, (m) => b.add(m, leaf, new THREE.Matrix4().multiplyMatrices(xf(Math.cos(a) * r, 0.86, Math.sin(a) * r, -a, 0, 0), xf(0, 0, 0, 0, -Math.PI / 2, 0, 1.25)), shade(col('#4f7f4a'), 0.8 + (i % 3) * 0.12)), 4); }
      b.fkind(K.PLAIN, (m) => { b.cyl(m, 1.5, 0.95, 1.3, 16, xf(0, 1.3, 0), stone, false); b.cyl(m, 0.8, 0.55, 1.6, 14, xf(0, 2.6, 0), col('#6f9a62'), false); }, 1);
      const petals = (count, off, L_, W, cup, lift, y, pitch, c, glow = 0.42) => { const g = petalGeo(L_, W, cup, lift); b.lit(glow, (m) => { for (let i = 0; i < count; i++) { const a = off + (i / count) * 6.28318; b.add(m, g, new THREE.Matrix4().multiplyMatrices(xf(0, y, 0, a), xf(0, 0, 0.3, 0, pitch)), shade(c, 0.94 + 0.06 * ((i * 7) % 3))); } }); };
      const W = col('#e9e7de'); petals(4, 0.4, 3.3, 0.72, 0.3, 0.32, 3.2, -0.18, col('#6f9560')); petals(10, 0, 4.1, 0.86, 0.34, 0.42, 3.3, -0.30, W); petals(10, 0.314, 3.8, 0.82, 0.38, 0.62, 3.4, -0.55, shade(W, 0.99)); petals(8, 0.1, 3.3, 0.74, 0.42, 0.8, 3.45, -0.82, W); petals(7, 0.5, 2.6, 0.62, 0.5, 0.9, 3.5, -1.08, shade(W, 0.97)); b.lit(0.6, (m) => { b.cyl(m, 0.5, 0.75, 0.9, 14, xf(0, 3.9, 0), col('#d9a62c')); for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 0.2 + (i / 22) * 0.6; b.bar(m, [Math.cos(a) * r, 4.2, Math.sin(a) * r], [Math.cos(a) * r * 1.5, 5.1 - r * 0.3, Math.sin(a) * r * 1.5], 0.045, 4, col('#e0b23a')); } });
      b.solid(() => b.fkind(K.CONCRETE, (m) => { const pr = 7.35; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28318 + 0.1; b.bar(m, [Math.cos(a) * pr, 0.2, Math.sin(a) * pr], [Math.cos(a) * pr, 5.4, Math.sin(a) * pr], 0.032, 5, WHITE); } }));
      b.caster(() => { b.fkind(K.PLAIN, (m) => { b.cyl(m, 1, 3.4, 1.6, 12, xf(0, 4.2, 0), stone); b.cyl(m, 1, 0.7, 2.6, 8, xf(0, 2, 0), stone); }); });
      chunk.collider({ x: R.x, z: R.z, r: R.r, y0: ry - 1, y1: ry + 5, mat: 'concrete' });
      const N = ctx.q.mobile ? 700 : 1500, pos = new Float32Array(N * 3), jet = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const k = i % 14, a = (k / 14) * 6.28318, inw = k % 2; pos[i * 3] = R.x + Math.cos(a) * 5.4; pos[i * 3 + 1] = ry + 0.85; pos[i * 3 + 2] = R.z + Math.sin(a) * 5.4; jet[i * 4] = hash(i, 1); jet[i * 4 + 1] = a + Math.PI + (hash(i, 2) - 0.5) * 0.12; jet[i * 4 + 2] = (inw ? 1.5 : 0.35) * (0.92 + 0.16 * hash(i, 3)); jet[i * 4 + 3] = (inw ? 5.6 : 6.6) * (0.94 + 0.1 * hash(i, 4)); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('jet', new THREE.BufferAttribute(jet, 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(R.x, ry + 2, R.z), 9); const p = new THREE.Points(g, jets); p.name = 'cityFountain'; p.renderOrder = 6; p.matrixAutoUpdate = false; p.onBeforeRender = () => { jets.uniforms.uT.value = ctx.time.t; jets.uniforms.uH.value = ctx.post.target?.height || 720; }; chunk.group.add(p);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.28318 + 0.78; chunk.light({ x: R.x + Math.cos(a) * 5.6, y: ry + 1.3, z: R.z + Math.sin(a) * 5.6, color: '#dfeaff', power: 2.4, halo: 0.55, range: 15 }); }
    } else {
      const n = 26, r = 7.75, c = col('#2f5f52'); for (let i = 0; i < n; i++) { const a = (i / n) * 6.28318, e = ((i + 1) / n) * 6.28318; b.quad(M.cut, [Math.cos(a) * r, 0.27, Math.sin(a) * r], [Math.cos(e) * r, 0.27, Math.sin(e) * r], [Math.cos(e) * r, 1.2, Math.sin(e) * r], [Math.cos(a) * r, 1.2, Math.sin(a) * r], c, cutUV(CUT.SPEAR)); b.bar(M.paint, [Math.cos(a) * r, 0.2, Math.sin(a) * r], [Math.cos(a) * r, 1.28, Math.sin(a) * r], 0.032, 5, c); }
      const fl = ['#0b6446', '#c81e2c', '#e0b23a', '#1f5a9c', '#e6e2d6', '#d8702a'].map(col), W = M.white, Q = [W[0], W[1], W[0], W[1]]; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28318 + 0.1, x = Math.cos(a) * 7.35, z = Math.sin(a) * 7.35, k = fl[i % 6]; for (let j = 0; j < 3; j++) b.sign(Q, [x + j * 0.42, 4.5 + j * 0.06, z], [x + (j + 1) * 0.42, 4.5 + (j + 1) * 0.06, z], [x + (j + 1) * 0.42, 5.32 - (j + 1) * 0.06, z], [x + j * 0.42, 5.32 - j * 0.06, z], { color: k, wave: [0.05 * j, 0.05 * (j + 1), 0.05 * (j + 1), 0.05 * j] }); }
      const rr = makeRng(71); for (let i = 0; i < 46; i++) { const a = rr() * 6.28318, d = rr.range(6.75, 7.1); plant(b, Math.cos(a) * d, 0.24, Math.sin(a) * d, rr.range(0.45, 0.8), rr, false); }
    }
    b.pop(); b.care = 0;
  }

  const run = (part) => (b, chunk, lot, k, props, ext) => { const d = kinds[lot.kind]; if (!d) return; const y = baseOf(lot); b.care = lot.kind === 'mosque' || lot.kind === 'hospital' ? 256 : 0; b.push(xf(lot.x, y, lot.z, lot.rot)); if (part === 'shell') d.shell(b, chunk, lot, y, lot.w / 2, lot.d / 2, ext); else d.detail(b, chunk, lot, y, lot.w / 2, lot.d / 2, k, props, ext); b.pop(); b.care = 0; };
  return {
    keep(list) { for (const lot of L.lots) if (lot.zone === 'city' && kinds[lot.kind]) for (const x of [-0.42, -0.2, 0, 0.2, 0.42]) { const near = lot.kind === 'cinema' || lot.kind === 'garage'; const [wx, wz] = world(lot, x * lot.w, lot.d / 2 + 2); if (near || Math.abs(x) < 0.1) list.push({ x: wx, z: wz, r: 4.5 }); } },
    shell: run('shell'), detail: run('detail'), shapla, baseOf,
  };
}
