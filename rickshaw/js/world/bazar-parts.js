// Pieces shared by shops, stalls and the street: shelves, counters, awnings,
// lamps on wires, sacks, carts.

import { dim, mixc } from './bazar-kit.js';
import { plastic, wheel, basketOf } from './bazar-goods.js';

export const TARPS = ['#2a5f96', '#c9702a', '#3b7a4e', '#b98a2c', '#8f9aa0', '#a5402e', '#2f7f86', '#c8b48a'];
export const WALLS = ['#cdb98c', '#86ab9c', '#c78a62', '#d8cfae', '#98ae80', '#c6a04a', '#86a2b2', '#d6b29c', '#ded6c0', '#7f9f8a', '#c9a9a0'];
export const DOORS = ['#2f6b52', '#3b6480', '#7a4a2c', '#9a3a2c', '#5a7a6a', '#8a6a3c'];

/**
 * Shelves against a wall. The frame's +z points into the room, x runs along the
 * wall. S gets one picture per shelf, D the boards and single packets.
 */
export function shelves(U, w, y0, rows, rowH, depth, ids) {
  const { S, D, rng, signs } = U;
  for (let r = 0; r < rows; r++) {
    const y = y0 + r * rowH, id = ids[(r + Math.floor(rng() * ids.length)) % ids.length], st = signs.strips[id];
    S.m('sign', dim('#fff', 0.62)); const u = st.all, rep = Math.max(1, Math.round(w / 1.9));
    for (let i = 0; i < rep; i++) S.quad(-w / 2 + (i / rep) * w, y + 0.02, 0.03, -w / 2 + ((i + 1) / rep) * w, y + 0.02, 0.03, -w / 2 + ((i + 1) / rep) * w, y + rowH * 0.8, 0.03, -w / 2 + (i / rep) * w, y + rowH * 0.8, 0.03, ...u);
    D.m('wood', '#8d6f4a'); D.box(0, y - 0.018, depth / 2, w, 0.022, depth, 49);
    let x = -w / 2 + 0.02, k = Math.floor(rng() * 16);
    while (x < w / 2 - 0.08) {
      const run = 1 + Math.floor(rng() * 5), iw = id === 'folded' || id === 'saree' || id === 'check' ? 0.26 : id === 'shoes' ? 0.26 : id === 'books' ? 0.2 : 0.085 + rng() * 0.08, ih = rowH * (0.55 + rng() * 0.3), d = depth * (0.55 + rng() * 0.3);
      D.m('sign', dim('#fff', 0.8 + rng() * 0.2));
      for (let i = 0; i < run && x + iw < w / 2; i++) { D.carton(x + iw / 2, y + 0.004, d / 2 + 0.035 + rng() * 0.03, iw * 0.96, ih, d, st.uv(k)); x += iw; }
      k += 1 + Math.floor(rng() * 3); if (rng() < 0.16) x += 0.08 + rng() * 0.14;
    }
  }
  D.m('wood', '#7c6040'); const H = rows * rowH; for (let i = 0; i <= Math.max(1, Math.round(w / 1.1)); i++) D.box(-w / 2 + (i / Math.max(1, Math.round(w / 1.1))) * w, y0 - 0.02, depth / 2, 0.03, H, depth, 13);
}

/** Shop counter with a glass front. x,z = centre, front towards +z. */
export function glassCase(U, x, y, z, w, h, d, ids, wood = '#8a6440') {
  const { S, D, rng, signs } = U, b = h * 0.34;
  S.m('wood', wood); S.box(x, y, z, w, b, d, 31);
  S.m('sign', dim('#fff', 0.7)); S.pic(x, y + b, z - d * 0.1, w * 0.97, h - b - 0.05, signs.strips[ids[0]].all);
  D.m('metal', '#b9b6ac'); for (const a of [-1, 1]) for (const e of [-1, 1]) D.box(x + a * (w / 2 - 0.012), y + b, z + e * (d / 2 - 0.012), 0.022, h - b, 0.022, 15);
  D.box(x, y + h - 0.02, z + d / 2 - 0.01, w, 0.025, 0.025); D.box(x, y + h - 0.02, z - d / 2 + 0.01, w, 0.025, 0.025); D.m('wood', dim(wood, 1.1)); D.box(x, y + b - 0.01, z, w + 0.02, 0.025, d + 0.02);
  const rows = 2; for (let r = 0; r < rows; r++) { const yy = y + b + 0.02 + r * (h - b) * 0.47, st = signs.strips[ids[r % ids.length]]; let xx = x - w / 2 + 0.05, k = Math.floor(rng() * 8); if (r) { D.m('metal', '#c8d0d0'); D.box(x, yy - 0.012, z, w * 0.97, 0.008, d * 0.9, 17); } while (xx < x + w / 2 - 0.12) { const iw = 0.10 + rng() * 0.05; D.m('sign', '#fff'); D.carton(xx + iw / 2, yy, z + d * 0.12 + rng() * 0.05, iw * 0.94, (h - b) * 0.34, d * 0.5, st.uv(k++)); xx += iw; } }
  U.pane(x - w / 2, y + b, z + d / 2, x + w / 2, y + b, z + d / 2, x + w / 2, y + h, z + d / 2, x - w / 2, y + h, z + d / 2);
  U.pane(x - w / 2, y + h, z + d / 2, x + w / 2, y + h, z + d / 2, x + w / 2, y + h, z - d / 2, x - w / 2, y + h, z - d / 2);
}

/** Sagging cloth or tarpaulin over four corners, each [x, y, z]: back-left, back-right, front-right, front-left seen from the street. */
export function canopy(U, a, b, c, d, { sag = 0.25, color = '#2a5f96', stripes = null, layer = 'tarp', nu = 6, nv = 4, sway = 0.22, holes = true, valance = 0 } = {}) {
  const { T, rng } = U, s0 = rng() * 9, W = Math.hypot(b[0] - a[0], b[2] - a[2]), H = Math.hypot(d[0] - a[0], d[2] - a[2]);
  const f = (u, v, o) => { const e = 4 * u * (1 - u), g = 4 * v * (1 - v), p = 1 - v, q = 1 - u; for (let i = 0; i < 3; i++) o[i] = (a[i] * q + b[i] * u) * p + (d[i] * q + c[i] * u) * v; o[1] -= sag * (0.55 * e + 0.45 * e * g) + 0.035 * Math.sin(u * 21 + s0) * (0.4 + v) + 0.02 * Math.sin(v * 17 + s0 * 2 + u * 5); };
  // Sheets are laid with u to the right and v backwards so the outside faces up.
  T.sway = sway; T.glow = holes ? 1 : 0;
  const n = stripes ? stripes.n : 1, cols = Math.max(1, Math.round(nu / n));
  for (let i = 0; i < n; i++) { T.m(layer, stripes ? (i % 2 ? stripes.b : stripes.a) : color); T.uo = (i / n) * W; T.sheet(cols, nv, (u, v, o) => f((i + u) / n, 1 - v, o), null, W / n, H); }
  if (valance) for (let i = 0; i < Math.max(nu, n); i++) { const m = Math.max(nu, n), u0 = i / m, u1 = (i + 1) / m, p = [0, 0, 0], q = [0, 0, 0]; f(u0, 1, p); f(u1, 1, q); T.m(layer, stripes ? (i % 2 ? stripes.b : stripes.a) : dim(color, 0.9)); T.quad(p[0], p[1] - valance * 0.75, p[2], q[0], q[1] - valance * 0.75, q[2], q[0], q[1], q[2], p[0], p[1], p[2]); const mx = (p[0] + q[0]) / 2, my = Math.min(p[1], q[1]) - valance * 0.75, mz = (p[2] + q[2]) / 2; T.tri(p[0], p[1] - valance * 0.74, p[2], mx, my - valance * 0.3, mz, q[0], q[1] - valance * 0.74, q[2]); }
  T.sway = 0; T.glow = 0;
}

/** Awning of old corrugated sheets on battens, from the wall at y0 down to y1. */
export function tinAwning(U, w, z0, z1, y0, y1, rusty) {
  const { S, D, rng } = U, n = Math.max(3, Math.round(w / 0.8)), L = Math.hypot(z1 - z0, y1 - y0), ang = Math.atan2(y0 - y1, z1 - z0);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * (w / n), ow = w / n + 0.07, dy = (rng() - 0.5) * 0.03 + (i % 2) * 0.012, ex = rng() * 0.12, tw = (rng() - 0.5) * 0.03;
    S.m(rng() < rusty ? 'rusty' : 'tin', dim('#fff', 0.8 + rng() * 0.2)); S.at(x, y0 + dy, z0, tw, ang);
    S.quad(-ow / 2, 0, L + ex, ow / 2, 0, L + ex, ow / 2, 0, 0, -ow / 2, 0, 0); S.quad(ow / 2, -0.012, L + ex, -ow / 2, -0.012, L + ex, -ow / 2, -0.012, 0, ow / 2, -0.012, 0); S.end();
  }
  D.m('wood', '#7d6547'); for (const t of [0.08, 0.5, 0.94]) D.at(0, y0 + (y1 - y0) * t - 0.05, z0 + (z1 - z0) * t, 0, ang).box(0, 0, 0, w, 0.045, 0.05).end();
}

export function posts(U, xs, z, y1, bambooish, r = 0.045) {
  const { S, rng } = U;
  for (const x of xs) { const lx = (rng() - 0.5) * 0.08, lz = (rng() - 0.5) * 0.06; if (bambooish) { S.m('bamboo', dim('#fff', 0.72 + rng() * 0.3)); S.bar(x + lx, -0.15, z + lz, x, y1 + rng() * 0.18, z, r, 6, r * 0.82); } else { S.m('wood', dim('#8c7352', 0.8 + rng() * 0.4)); S.at(x, 0, z, rng() * 0.2, lz * 0.3, lx * 0.3).box(0, -0.15, 0, r * 1.9, y1 + 0.15, r * 1.9, 15).end(); } }
}

/** Strips of sachets and packets hanging from a line. */
export function hangings(U, x0, x1, y, z, n, long = 0.6) {
  const { D, rng, signs } = U;
  D.m('cable', '#2a2420'); D.bar(x0, y, z, x1, y, z, 0.004, 3, 0.004, false);
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) / n * (x1 - x0) + (rng() - 0.5) * 0.03, l = long * (0.55 + rng() * 0.45), w = 0.055 + rng() * 0.05, st = signs.strips[rng() < 0.7 ? 'sachets' : rng() < 0.5 ? 'packets' : 'gadgets'], uv = st.uv(Math.floor(rng() * 16)), a = (rng() - 0.5) * 0.9, c = Math.cos(a) * w / 2, s = Math.sin(a) * w / 2;
    D.m('sign', dim('#fff', 0.85 + rng() * 0.15)); D.quad(x - c, y - l, z + s, x + c, y - l, z - s, x + c, y, z - s, x - c, y, z + s, ...uv); D.quad(x + c, y - l, z - s, x - c, y - l, z + s, x - c, y, z + s, x + c, y, z - s, ...uv);
  }
}

/** Hanging garments, sarees or towels on a line; patterns come from the cloth strips. */
export function clothLine(U, x0, x1, y, z, n, id = 'saree', drop = 1.1) {
  const { T, D, rng, signs } = U; D.m('bamboo', '#b69c6c'); D.bar(x0, y, z, x1, y, z, 0.016, 5);
  const st = signs.strips[id]; T.sway = 0.35;
  for (let i = 0; i < n; i++) { const w = (x1 - x0) / n, x = x0 + (i + 0.5) * w, l = drop * (0.75 + rng() * 0.3), k = Math.floor(rng() * st.n), s = rng() * 9, ww = w * (0.8 + rng() * 0.16); T.m('sign', dim('#fff', 0.8 + rng() * 0.2)); T.sheet(3, 3, (u, v, o) => { o[0] = x + (u - 0.5) * ww; o[1] = y - l * (1 - v); o[2] = z + 0.02 + Math.sin(u * 7 + s) * 0.03 * (1.3 - v); }, st.uv(k)); }
  T.sway = 0;
}

export function shirt(U, x, y, z, color, s = 1) { // front of a shirt on a hanger
  const { T } = U; T.sway = 0.25; T.m('cloth', color); T.quad(x - 0.2 * s, y - 0.62 * s, z, x + 0.2 * s, y - 0.62 * s, z, x + 0.19 * s, y, z + 0.02, x - 0.19 * s, y, z + 0.02); T.m('cloth', dim(color, 0.85)); for (const e of [-1, 1]) T.quad(x + e * 0.19 * s, y, z + 0.015, x + e * 0.17 * s, y - 0.17 * s, z, x + e * 0.32 * s, y - 0.3 * s, z, x + e * 0.36 * s, y - 0.18 * s, z); T.sway = 0;
}

/** Pile of printed sacks; layers alternate direction, as in the footage. */
export function sackStack(U, x, z, y, cols, layers, id, near = false) {
  const { S, D, G, rng } = U;
  for (let l = 0; l < layers; l++) for (let i = 0; i < cols; i++) { if (l === layers - 1 && rng() < 0.4) continue; const K = near && i % 2 ? D : S; K.stamp(G[id], x + (i - (cols - 1) / 2) * 0.56 + (rng() - 0.5) * 0.08 + (l % 2) * 0.1, y + l * 0.215, z + (rng() - 0.5) * 0.08, (l % 2 ? 0.12 : -0.1) + (rng() - 0.5) * 0.25 + (rng() < 0.5 ? Math.PI : 0) + (cols === 1 ? 0 : Math.PI / 2 * (rng() < 0.12 ? 1 : 0)), 0.94 + rng() * 0.1, dim('#fff', 0.82 + rng() * 0.18), 0, (rng() - 0.5) * 0.08); }
}

/** Row of open jute sacks filled with grain or vegetables. */
export function openSacks(U, xs, z, fills, s = 1) {
  const { S, G, rng } = U;
  xs.forEach((x, i) => { const f = fills[i % fills.length], k = s * (0.86 + rng() * 0.2), jute = rng() < 0.6; S.stamp(G.sackOpen, x, 0, z + (rng() - 0.5) * 0.1, rng() * 6, k, jute ? dim('#a8875a', 0.8 + rng() * 0.3) : dim('#e0dccf', 0.8 + rng() * 0.2)); if (f[0] === '#') { S.m('grain', f); S.heap(x, 0.44 * k, z, 0.215 * k, 0.09 + rng() * 0.05, 10, 2, rng); } else U.heap(f, 'cone', x, 0.44 * k, z, 0.22 * k, 0.12); });
}

/** Flat timber cargo rickshaw from the video: painted plank bed, big spoked wheels, bicycle front. Faces +z. */
export function vanCart(U, load) {
  const { S, D, F, G, rng } = U, edge = rng.pick(['#a33a2a', '#2f6f4a', '#2f5f8a', '#b8862a']);
  S.m('wood', dim('#a08a68', 0.9)); S.box(0, 0.74, -0.45, 1.12, 0.05, 1.75); S.m('paint', edge); for (const s of [-1, 1]) S.box(s * 0.57, 0.68, -0.45, 0.035, 0.12, 1.78); S.box(0, 0.68, -1.33, 1.16, 0.12, 0.035); S.m('sign', '#fff'); S.quad(0.55, 0.685, -1.351, -0.55, 0.685, -1.351, -0.55, 0.795, -1.351, 0.55, 0.795, -1.351, ...U.signs.strips.floral.all);
  for (const K of [D, F]) {
    const b = (x0, y0, z0, x1, y1, z1, r = 0.016) => K.bar(x0, y0, z0, x1, y1, z1, r, 5, r, false);
    K.m('paint', dim(edge, 0.7)); for (const s of [-1, 1]) K.box(s * 0.36, 0.52, -0.5, 0.04, 0.17, 1.5, 12); b(-0.55, 0.36, -0.78, 0.55, 0.36, -0.78, 0.022); b(0, 0.62, 0.25, 0, 0.4, 0.95, 0.022);
    for (const s of [-1, 1]) { K.at(s * 0.56, 0.36, -0.78, Math.PI / 2); wheel(K, 0.36, 0.022); K.end(); if (K === D) { K.m('metal', '#8a8a84'); b(s * 0.36, 0.36, -0.78, s * 0.36, 0.6, -0.6, 0.012); } }
    K.at(0, 0.34, 1.22, Math.PI / 2); wheel(K, 0.34, 0.02); K.end(); K.m('paint', edge); b(0, 0.34, 0.45, 0, 0.88, 0.32); b(0, 0.82, 0.34, 0, 0.86, 0.95); b(0, 0.36, 0.45, 0, 0.68, 1.02); for (const s of [-1, 1]) b(s * 0.045, 0.34, 1.22, s * 0.03, 0.74, 1.02, 0.012); b(0, 0.7, 1.03, 0, 1.0, 0.92); K.m('metal', '#bdbab2'); b(-0.28, 1.0, 0.84, 0.28, 1.0, 0.84, 0.012); K.m('flat', '#17130f'); K.box(0, 0.88, 0.3, 0.15, 0.07, 0.26, 31); if (K === D) { b(-0.29, 1, 0.84, -0.27, 0.99, 0.72, 0.017); b(0.29, 1, 0.84, 0.27, 0.99, 0.72, 0.017); }
  }
  U.at(0, 0.79, -0.45);
  if (load === 'sacks') sackStack(U, 0, 0, 0, 2, 3, 'sackRice'); else if (load === 'veg') { for (let i = 0; i < 4; i++) basketOf(U, G, rng.pick(['cauli', 'cabbage', 'brinjal', 'tomato', 'radish', 'potato']), (i % 2 ? 1 : -1) * 0.27, 0, (i > 1 ? 1 : -1) * 0.42, 0.27, 0.15); } else if (load === 'bananas') { for (let i = 0; i < 7; i++) S.stamp(G.bananas, (rng() - 0.5) * 0.7, 0.12 + rng() * 0.1, (rng() - 0.5) * 1.3, rng() * 6, 0.9, null, Math.PI / 2 - 0.2); } else if (load === 'pots') { for (let i = 0; i < 6; i++) S.stamp(rng() < 0.5 ? G.potLid : G.kolshi, (i % 2 ? 1 : -1) * 0.27, 0, -0.55 + (i >> 1) * 0.5, rng() * 6, 0.9, dim('#fff', 0.8 + rng() * 0.2)); }
  U.end();
}

/** Stack of plastic ware of random colours. */
export function plasticStack(U, x, z, kind, n, y = 0) {
  const { S, D, G, rng } = U;
  if (kind === 'stool' || kind === 'chair') { const dy = kind === 'stool' ? 0.075 : 0.095, c = plastic(rng); S.stamp(G[kind], x, y, z, rng() * 0.6 - 0.3, 1, c); for (let i = 1; i < n; i++) (i === n - 1 ? S : D).stamp(G[kind], x, y + i * dy, z, 0, 1, rng() < 0.3 ? plastic(rng) : c); } else S.stamp(G.bucketStack, x, y, z, rng() * 6, 0.9 + rng() * 0.3, plastic(rng));
}

/** Wire tied between two places; hangs in a natural curve. */
export function wire(U, a, b, sag, near = false, r = 0.012) { const K = near ? U.D : U.S; K.m('cable', '#191715'); K.wire(a[0], a[1], a[2], b[0], b[1], b[2], sag, r, near ? 5 : 7); }

export { mixc };
