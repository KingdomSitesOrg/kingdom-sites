// Shop buildings: the solid shell with a deep room you can see into, and the
// separate, smashable display and awning in front of it.

import { dim, mixc } from './bazar-kit.js';
import { basketOf, plastic } from './bazar-goods.js';
import { DOORS, TARPS, WALLS, canopy, clothLine, glassCase, hangings, openSacks, plasticStack, posts, sackStack, shelves, shirt, tinAwning } from './bazar-parts.js';

const TRADES = { grocery: 5, pharmacy: 2.6, mobile: 3, cloth: 3.4, sweets: 2.6, hardware: 2.4, seeds: 2, tailor: 1.8, books: 1.5, rice: 2.4, hotel: 2.6, jewellery: 1.3, studio: 1.1, plastics: 2, pots: 1.8, shoes: 1.8, fruit: 3, cycle: 1.6, gas: 1.1, salon: 1.3, electric: 1.6, poultry: 1.2 };
const GRAINS = ['#d9cfb4', '#c98f3a', '#a4512a', '#8a7a3c', '#dcc894', '#6a3a22', '#c9b28a'];
const VEG = ['tomato', 'potato', 'onion', 'brinjal', 'cauli', 'cabbage', 'lime', 'chilli', 'bean', 'radish', 'carrot', 'cucumber', 'gourd', 'garlic'];
const FRUIT = ['orange', 'apple', 'greenapple', 'guava', 'papaya', 'lime'];

/** Trade of a shop, never the same as its two predecessors in the row. */
export function pickTrade(lot, rng, recent) {
  if (lot.kind === 'teastall') return 'tea';
  let t; for (let i = 0; i < 9; i++) { t = rng.weighted(TRADES); if (!recent.includes(t)) break; }
  recent.push(t); if (recent.length > 5) recent.shift();
  return t;
}

/** Builds the shell into U. Returns the measurements the front display needs. */
export function shopShell(U, lot, trade) {
  const { S, D, T, rng, G, signs } = U, w = lot.w, d = lot.d, hw = w / 2, F = d / 2, B = -d / 2, two = lot.kind === 'shop2';
  const style = two ? (rng() < 0.8 ? 'plaster' : 'brick') : rng.weighted({ tin: 3, plaster: 4, timber: 1.8, brick: 1.1 });
  const ph = rng.range(0.26, 0.46), H = rng.range(2.65, 3.0), y1 = ph + H, oh = rng.range(2.1, 2.3), pw = style === 'tin' || style === 'timber' ? 0.1 : 0.2, t = 0.1;
  const paint = dim(rng.pick(WALLS), 0.82 + rng() * 0.2), inner = dim(rng.pick(['#8fb0b2', '#c9c2a4', '#b9c6a4', '#c9a99a', '#a9b7c2']), 0.85 + rng() * 0.15), closed = trade !== 'tea' && rng() < 0.05;
  const wallL = style === 'tin' ? (rng() < 0.5 ? 'tin' : 'rusty') : style === 'timber' ? 'wood' : style === 'brick' ? 'brick' : 'plaster', wallC = style === 'timber' ? dim(rng.pick(['#8a6e4a', '#6f7f6a', '#5f7f86']), 0.9) : style === 'plaster' ? paint : '#ffffff';
  const Bi = Math.max(B + t, F - rng.range(3.4, 4.6)), open = !closed;

  // Plinth with a worn lip and steps.
  S.m(rng() < 0.35 ? 'brick' : 'concrete', dim('#fff', 0.85 + rng() * 0.15));
  S.wall(-hw, F, hw, F, -1.7, ph, 3, 1); S.wall(hw, F, hw, B, -1.7, ph, 1, 1); S.wall(-hw, B, -hw, F, -1.7, ph, 1, 1); S.wall(hw, B, -hw, B, -1.7, ph, 1, 1);
  U.both((K, far) => { K.m('concrete', dim('#fff', 0.9)); if (far) K.box(0, ph - 0.08, F + 0.02, w, 0.085, 0.2, 17); else K.cbox(0, ph - 0.08, F + 0.02, w, 0.085, 0.2, 0.02); });
  const sx = (rng() - 0.5) * w * 0.3; if (ph > 0.3) { S.m(rng() < 0.5 ? 'brick' : 'concrete'); S.box(sx, -0.1, F + 0.24, 1.1 + rng() * 0.7, ph * 0.52 + 0.1, 0.32, 29); }
  // Outer walls.
  S.m(wallL, wallC); const nv = 1; S.wall(hw, F, hw, B, ph, y1, 2, nv); S.wall(-hw, B, -hw, F, ph, y1, 2, nv); S.wall(hw, B, -hw, B, ph, y1, 2, nv);
  // The room.
  U.room = { z1: F, fade: Math.min(4.4, F - Bi), y0: ph, y1 }; U.inside(true);
  if (open) {
    const roofL = style === 'tin' ? 'tin' : 'plaster', roofC = style === 'tin' ? '#9a958a' : dim('#d8d2c4', 0.8);
    const il = style === 'tin' ? 'tin' : style === 'timber' ? 'wood' : 'plaster', ic = style === 'timber' ? '#8f7a5a' : style === 'tin' ? '#c0bbb0' : inner;
    U.both((K, far) => {
      const a = far ? 2 : 4, b = far ? 1 : 3; K.m('concrete', dim('#d8cfc0', 0.8)); K.slab(-hw + t, Bi, hw - t, F, ph + 0.006, far ? 1 : 3, a); K.m(roofL, roofC); K.slab(-hw + t, Bi, hw - t, F, y1 - 0.04, 1, far ? 1 : 3, false);
      K.m(il, ic); K.wall(hw - t, Bi, hw - t, F, ph, y1, a, b); K.wall(-hw + t, F, -hw + t, Bi, ph, y1, a, b); K.wall(-hw + t, Bi, hw - t, Bi, ph, y1, far ? 1 : 4, b);
    });
    interior(U, trade, w - t * 2, F, Bi, ph, y1);
  }
  U.inside(false);

  // Front: posts or pillars, lintel.
  S.m(wallL === 'tin' || wallL === 'rusty' ? 'wood' : wallL, style === 'plaster' ? dim(paint, 0.94) : style === 'tin' ? '#8f7550' : wallC);
  for (const s of [-1, 1]) S.box(s * (hw - pw / 2), ph, F - 0.09, pw, H, 0.2, 13);
  S.m(wallL, wallC); S.quad(-hw + pw, ph + oh, F, hw - pw, ph + oh, F, hw - pw, y1, F, -hw + pw, y1, F); S.box(0, ph + oh, F - 0.1, w - pw * 2, 0.03, 0.2, 32); S.quad(hw - pw, ph + oh, F - 0.2, -hw + pw, ph + oh, F - 0.2, -hw + pw, y1, F - 0.2, hw - pw, y1, F - 0.2);

  // Doors: rolling shutter, folded timber leaves or tin flaps.
  const ow = w - pw * 2, dc = dim(rng.pick(DOORS), 0.75 + rng() * 0.35);
  if (style === 'plaster' || style === 'brick') {
    const drop = closed ? oh : rng() < 0.6 ? 0.12 + rng() * 0.2 : oh * (0.2 + rng() * 0.18);
    S.m('shutter', dim(rng.pick(['#9aa6a8', '#5f8a86', '#7a8fa8', '#8f9a7a', '#a8a298']), 0.85 + rng() * 0.2)); S.quad(-ow / 2, ph + oh - drop, F - 0.13, ow / 2, ph + oh - drop, F - 0.13, ow / 2, ph + oh, F - 0.13, -ow / 2, ph + oh, F - 0.13);
    if (!closed) S.quad(ow / 2, ph + oh - drop, F - 0.15, -ow / 2, ph + oh - drop, F - 0.15, -ow / 2, ph + oh, F - 0.15, ow / 2, ph + oh, F - 0.15);
    S.m('metal', '#6a665e'); S.box(0, ph + oh - drop - 0.03, F - 0.14, ow, 0.05, 0.04); D.m('metal', '#8a857a'); D.at(0, ph + oh + 0.02, F + 0.1, 0, 0, Math.PI / 2).cyl(0, -ow / 2, 0, 0.12, 0.12, ow, 8).end();
    for (const s of [-1, 1]) { D.m('metal', '#77736a'); D.box(s * (ow / 2 - 0.02), ph, F - 0.12, 0.04, oh, 0.06, 13); }
  } else if (open) {
    const n = style === 'timber' ? 3 : 2, lw = Math.min(0.42, ow / 2 / n * 0.55);
    for (const s of [-1, 1]) { let x = s * (ow / 2), z = F + 0.02; for (let i = 0; i < n; i++) { const a = (i % 2 ? -1 : 1) * (1.15 + rng() * 0.2), ex = x - s * Math.cos(a) * lw, ez = z + Math.abs(Math.sin(a)) * lw * (i % 2 ? -1 : 1); S.m(style === 'timber' ? 'paint' : 'tinpaint', dc); const [ax, az, bx, bz] = s > 0 ? [ex, ez, x, z] : [x, z, ex, ez]; S.quad(ax, ph + 0.02, az, bx, ph + 0.02, bz, bx, ph + oh, bz, ax, ph + oh, az); S.quad(bx, ph + 0.02, bz - 0.03, ax, ph + 0.02, az - 0.03, ax, ph + oh, az - 0.03, bx, ph + oh, bz - 0.03); if (style === 'timber') { D.m('wood', dim(dc, 0.8)); for (const y of [0.25, 1.05, 1.85]) D.quad(ax, ph + y, az + 0.012, bx, ph + y, bz + 0.012, bx, ph + y + 0.09, bz + 0.012, ax, ph + y + 0.09, az + 0.012); } x = ex; z = ez; } }
  } else { S.m('paint', dc); S.quad(-ow / 2, ph, F - 0.06, ow / 2, ph, F - 0.06, ow / 2, ph + oh, F - 0.06, -ow / 2, ph + oh, F - 0.06); D.m('wood', dim(dc, 0.7)); for (let i = 0; i <= 4; i++) D.box(-ow / 2 + (i / 4) * ow, ph, F - 0.05, 0.05, oh, 0.05, 13); }

  // Upper floor.
  let top = y1;
  if (two) top = upperFloor(U, w, d, y1, paint, wallL, wallC, rng);
  // Roof.
  if (style === 'tin' || style === 'timber') {
    const rl = rng() < 0.55 ? 'rusty' : 'tin', over = 0.4, rise = rng.range(0.55, 0.9), z0 = B - 0.3, z1 = F + over, tint = dim('#fff', 0.82 + rng() * 0.18);
    if (rng() < 0.45) { // lean-to, falling to the back
      const yf = y1 + rise, yb = y1 + 0.05; S.m(rl, tint); S.quad(-hw - 0.1, yf, z1, hw + 0.1, yf, z1, hw + 0.1, yb, z0, -hw - 0.1, yb, z0); S.quad(hw + 0.1, yf - 0.03, z1, -hw - 0.1, yf - 0.03, z1, -hw - 0.1, yb - 0.03, z0, hw + 0.1, yb - 0.03, z0);
      S.m(wallL, wallC); S.quad(-hw, y1, F, hw, y1, F, hw, yf - 0.08, F, -hw, yf - 0.08, F); for (const s of [1, -1]) s > 0 ? S.tri(hw, y1, F, hw, y1, B, hw, yf - 0.06, F) : S.tri(-hw, y1, B, -hw, y1, F, -hw, yf - 0.06, F);
    } else { // ridge along the street
      const r = rise + 0.2, zm = 0; S.m(rl, tint); S.quad(-hw - 0.08, y1 - 0.02, z1, hw + 0.08, y1 - 0.02, z1, hw + 0.08, y1 + r, zm, -hw - 0.08, y1 + r, zm); S.quad(hw + 0.08, y1 - 0.02, z0, -hw - 0.08, y1 - 0.02, z0, -hw - 0.08, y1 + r, zm, hw + 0.08, y1 + r, zm); S.quad(hw + 0.08, y1 - 0.05, z1, -hw - 0.08, y1 - 0.05, z1, -hw - 0.08, y1 + r - 0.03, zm, hw + 0.08, y1 + r - 0.03, zm);
      S.m(wallL, wallC); S.tri(hw, y1, F, hw, y1, B, hw, y1 + r - 0.06, zm); S.tri(-hw, y1, B, -hw, y1, F, -hw, y1 + r - 0.06, zm); S.m('tin', '#cfcac0'); S.at(0, y1 + r - 0.01, zm).quad(-hw - 0.1, -0.05, 0.14, hw + 0.1, -0.05, 0.14, hw + 0.1, 0.03, 0, -hw - 0.1, 0.03, 0).quad(hw + 0.1, -0.05, -0.14, -hw - 0.1, -0.05, -0.14, -hw - 0.1, 0.03, 0, hw + 0.1, 0.03, 0).end();
    }
    // Bricks, a tyre or old bamboo keep the sheets down.
    D.m('brick', '#fff'); for (let i = 0; i < 4; i++) D.box((rng() - 0.5) * w * 0.9, y1 + 0.18, F * 0.72 + rng() * 0.3, 0.25, 0.08, 0.12);
  } else flatRoof(U, w, d, top, wallL, wallC, two, rng);

  // Signboard over the opening.
  const list = signs.boards[trade] || signs.boards.grocery, bd = rng.pick(list), sw = Math.min(w * (two ? 0.9 : 0.96), two ? 4.0 : 4.7), sh = sw / 4 * (0.92 + rng() * 0.16), tilt = 0.05 + rng() * 0.09;
  // With a floor above, the board hangs on the front of the balcony; otherwise over the door.
  const sy = two ? y1 - 0.24 : ph + oh + 0.12, sf = two ? F + 1.03 : style === 'plaster' || style === 'brick' ? F + 0.44 : F + 0.13; // clear of the eaves
  U.at((w - sw) * (rng() - 0.5) * 0.4, sy, sf, 0, tilt, (rng() - 0.5) * 0.018);
  S.m('wood', '#6f5a40'); S.box(0, -0.03, -0.03, sw + 0.07, sh + 0.06, 0.05, 31); const lit = rng() < 0.66; S.m('sign', dim('#fff', 0.86 + rng() * 0.14)); S.glow = lit ? 0.045 + rng() * 0.05 : 0; S.pic(0, 0, 0, sw, sh, bd.uv); S.glow = 0; U.end();
  // Two owners in three light their board.
  if (lit) { const ly = sy + sh + 0.16; U.lamp(0, ly, sf + 0.5, rng() < 0.6 ? 'white' : rng() < 0.5 ? 'tube' : 'warm', 1.25, { tube: 0.9, halo: rng() < 0.5 }); S.m('metal', '#6a665e'); for (const s of [-1, 1]) S.bar(s * 0.35, ly + 0.03, sf + 0.5, s * 0.35, ly - 0.02, sf - 0.02, 0.012, 3, 0.012, false); }
  if (rng() < 0.42) { // blade sign standing out into the street
    const bh = 0.52, bw = bh * 2, by = sy + sh * 0.3 + (two ? 0.1 : 0.2), side = rng() < 0.5 ? -1 : 1, b2 = rng.pick(list); U.at(side * (hw - 0.08), by, sf + 0.5 + (two ? 0.1 : 0), side > 0 ? -Math.PI / 2 : Math.PI / 2);
    S.m('sign', dim('#fff', 0.9)); S.glow = rng() < 0.6 ? 0.12 : 0; const cu = [b2.uv[0], b2.uv[1], b2.uv[2], b2.uv[3]]; S.quad(-bw / 2, 0, 0.02, bw / 2, 0, 0.02, bw / 2, bh, 0.02, -bw / 2, bh, 0.02, ...cu); S.quad(bw / 2, 0, -0.02, -bw / 2, 0, -0.02, -bw / 2, bh, -0.02, bw / 2, bh, -0.02, ...cu); S.glow = 0; S.m('flat', '#3a332a'); S.box(0, bh, 0, bw + 0.1, 0.03, 0.045); S.box(0, -0.03, 0, bw + 0.04, 0.03, 0.045); U.end();
  }
  // A gable that faces open ground is painted with advertisements.
  for (const s of [-1, 1]) if (lot.open?.(s) && style !== 'timber') {
    const ads = ['mobile', 'pharmacy', 'cloth', 'seeds', 'electric', 'grocery', 'hardware', 'hotel', 'sweets', 'banner'], k0 = Math.floor(rng() * ads.length), aw = Math.min(d * 0.8, 5.6), ah = aw / 4 * 1.15, zc = (rng() - 0.5) * (d - aw) * 0.6;
    for (let f = 0; f < (two ? 2 : 1); f++) { S.m('sign', dim('#fff', 0.7 + rng() * 0.12)); S.at(s * hw, ph + 0.75 + f * (H + 0.3), zc, s * Math.PI / 2).pic(0, 0, 0.02, aw, ah, rng.pick(signs.boards[ads[(k0 + f * 3 + s + 1) % ads.length]]).uv).end(); }
    for (let i = 0; i < 6; i++) { const p = signs.posters[(i + lot.seed) % signs.posters.length]; D.m('sign', dim('#fff', 0.78)); D.at(s * hw, ph + 0.12 + rng() * 0.08, zc - 1.6 + i * 0.52, s * Math.PI / 2, 0, (rng() - 0.5) * 0.08).pic(0, 0, 0.018, 0.3, 0.6, p).end(); }
  }
  // Posters and torn bills on the pillars and side wall.
  if (rng() < 0.7) for (let i = 0; i < 3; i++) { const p = rng.pick(signs.posters), s = rng() < 0.5 ? -1 : 1; D.m('sign', dim('#fff', 0.8)); D.at(s * hw, ph + 0.5 + rng() * 0.9, F - 0.5 - rng() * 1.2, s * Math.PI / 2, 0, (rng() - 0.5) * 0.1).pic(0, 0, 0.012, 0.42, 0.8, p).end(); }

  U.solid(0, 0, hw, F, top + 0.2, style === 'tin' ? 'tin' : style === 'timber' ? 'wood' : 'brick');
  return { ph, H, y1, oh, F, w, style, two, closed, sy, sh, paint };
}

function upperFloor(U, w, d, y0, paint, wallL, wallC, rng) {
  const { S, D, T, signs } = U, hw = w / 2, F = d / 2, B = -d / 2, H = 2.75, y1 = y0 + 0.14 + H, bal = 0.95, fz = F - 0.35, rail = rng.pick(['#2f6f5a', '#8a3a2a', '#3a5f8a', '#b8b0a0', '#6a4a2a']);
  S.m('concrete', dim('#fff', 0.9)); S.box(0, y0, bal / 2, w, 0.14, d + bal); // floor slab carries the balcony
  S.m(wallL, wallC); const Y = y0 + 0.14; S.wall(hw, fz, hw, B, Y, y1, 2, 2); S.wall(-hw, B, -hw, fz, Y, y1, 2, 2); S.wall(hw, B, -hw, B, Y, y1, 2, 2); S.wall(-hw, fz, hw, fz, Y, y1, 4, 3);
  for (const s of [-1, 1]) S.box(s * (hw - 0.1), Y, F + bal - 0.14, 0.18, H, 0.18, 15);
  // Door and shuttered windows.
  const dx = (rng() - 0.5) * w * 0.3, dc = dim(rng.pick(DOORS), 0.9); S.m('paint', dc); S.box(dx, Y, fz + 0.02, 0.85, 2.05, 0.06, 13); for (const s of [-1, 1]) { const x = dx + s * Math.min(w * 0.32, 1.35); if (Math.abs(x) > hw - 0.4) continue; const op = rng() < 0.5; S.m('flat', '#0d0c0c'); S.quad(x - 0.36, Y + 0.85, fz + 0.012, x + 0.36, Y + 0.85, fz + 0.012, x + 0.36, Y + 1.95, fz + 0.012, x - 0.36, Y + 1.95, fz + 0.012); S.m('paint', dc); for (const q of [-1, 1]) if (op) S.at(x + q * 0.36, Y + 0.85, fz + 0.02, q * 1.9 + (q > 0 ? Math.PI : 0)).box(-q * 0.0 + 0.18, 0, 0, 0.36, 1.1, 0.025).end(); else S.box(x + q * 0.182, Y + 0.85, fz + 0.03, 0.35, 1.1, 0.025, 13); D.m('flat', '#2a2724'); for (let i = 0; i < 5; i++) D.bar(x - 0.3 + i * 0.15, Y + 0.85, fz + 0.022, x - 0.3 + i * 0.15, Y + 1.95, fz + 0.022, 0.007, 3); }
  // Balcony railing: welded bars, some with a floral band or a sheet of cloth hung over.
  const rz = F + bal - 0.06; S.m('paint', rail); for (const y of [0.95, 0.12]) { S.bar(-hw + 0.1, Y + y, rz, hw - 0.1, Y + y, rz, 0.022, 5); for (const s of [-1, 1]) S.bar(s * (hw - 0.06), Y + y, rz, s * (hw - 0.06), Y + y, fz, 0.018, 4); } S.m('cable', rail); const n = Math.round(w / 0.16); D.m('cable', rail); for (let i = 1; i < n; i++) { const x = -hw + 0.1 + (i / n) * (w - 0.2); if (i % 2) D.bar(x, Y + 0.12, rz, x, Y + 0.95, rz, 0.009, 3, 0.009, false); else S.box(x, Y + 0.12, rz, 0.02, 0.83, 0.02, 3); } if (rng() < 0.5) { D.m('paint', rail); for (let i = 0; i < n; i += 4) { const x = -hw + 0.3 + (i / n) * (w - 0.5); D.box(x, Y + 0.45, rz, 0.16, 0.16, 0.012); } }
  if (rng() < 0.7) { const c = 1 + Math.floor(rng() * 3), st = signs.strips[rng() < 0.5 ? 'saree' : 'check']; T.sway = 0.3; for (let i = 0; i < c; i++) { const x = (rng() - 0.5) * (w - 1.2), ww = 0.5 + rng() * 0.4, l = 0.7 + rng() * 0.6, k = Math.floor(rng() * 8), sd = rng() * 9; T.m('sign', dim('#fff', 0.85)); T.sheet(3, 3, (u, v, o) => { o[0] = x + (u - 0.5) * ww; o[1] = Y + 0.98 - l * (1 - v); o[2] = rz + 0.05 + Math.sin(u * 8 + sd) * 0.03 * (1.2 - v); }, st.uv(k)); } T.sway = 0; }
  // Things on the balcony.
  if (rng() < 0.5) D.stamp(U.G.chair, (rng() - 0.5) * w * 0.6, Y, F + 0.2, rng() * 6, 1, plastic(rng)); if (rng() < 0.5) { D.m('concrete', '#b86a48'); D.lathe(hw - 0.4, Y, F + 0.55, [0.09, 0, 0.14, 0.2, 0.12, 0.2], 7); D.m('leafy', '#4f8a3a'); D.ball(hw - 0.4, Y + 0.38, F + 0.55, 0.2, 7, 5, 1, 1.1, 1); }
  return y1;
}

function flatRoof(U, w, d, y, wallL, wallC, two, rng) {
  const { S, D } = U, hw = w / 2, F = d / 2, B = -d / 2, front = two ? F + 0.95 : F + 0.35;
  S.m('concrete', dim('#fff', 0.88 + rng() * 0.12)); S.box(0, y, (front + B - 0.15) / 2, w + 0.06, 0.13, front - B + 0.15); const Y = y + 0.13;
  if (rng() < 0.7) { const ph = 0.35 + rng() * 0.45; S.m(rng() < 0.4 ? 'brick' : wallL, rng() < 0.4 ? '#fff' : wallC); const z1 = two ? F + 0.8 : F + 0.2; S.box(0, Y, z1, w, ph, 0.13, 31); for (const s of [-1, 1]) S.box(s * (hw - 0.06), Y, (z1 + B) / 2, 0.12, ph, z1 - B, 31); S.box(0, Y, B + 0.06, w, ph, 0.12, 31); }
  if (rng() < (two ? 0.75 : 0.5)) { // starter bars for a floor that was never built
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (hw - 0.16), z = sz > 0 ? F - 0.2 : B + 0.25, h = 0.35 + rng() * 0.5; S.m('concrete', '#e8e2d6'); S.box(x, Y, z, 0.22, h, 0.22, 31); const tips = [0, 1, 2, 3].map(() => [(rng() - 0.5) * 0.12, 0.55 + rng() * 0.45, (rng() - 0.5) * 0.12]); U.both((K, far) => { K.m('cable', '#6f4028'); for (let i = 0; i < 4; i += far ? 3 : 1) { const a = i & 1 ? 1 : -1, b = i & 2 ? 1 : -1, t = tips[i]; K.bar(x + a * 0.07, Y + h, z + b * 0.07, x + a * 0.07 + t[0], Y + h + t[1], z + b * 0.07 + t[2], 0.009, 3, 0.009, false); } }); }
  }
  if (rng() < (two ? 0.62 : 0.2)) { const x = (rng() - 0.5) * (w - 1.6), z = B * 0.35 + rng() * 1.2, c = rng() < 0.6 ? '#1c1c1e' : '#2f5f9a'; S.m('brick'); S.box(x, Y, z, 1.0, 0.55, 1.0, 31); U.both((K, far) => { K.m('flat', c, 0.9); K.lathe(x, Y + 0.55, z, far ? [0.49, 0, 0.49, 0.92, 0.22, 1.1, 0.001, 1.19] : [0.47, 0, 0.5, 0.05, 0.48, 0.3, 0.5, 0.34, 0.48, 0.6, 0.5, 0.64, 0.48, 0.92, 0.32, 1.08, 0.2, 1.1, 0.2, 1.18, 0.001, 1.19], far ? 18 : 12); }); S.m('flat', '#c8c4b8'); S.bar(x + 0.5, Y, z, x + 0.5, Y + 0.7, z, 0.02, 4); }
  if (rng() < 0.4) { const x = (rng() - 0.5) * w * 0.8, z = F * 0.5; S.m('cable', '#8a8478'); S.bar(x, Y, z, x + 0.05, Y + 2.1, z, 0.018, 4); for (let i = 0; i < 5; i += 2) S.bar(x - 0.35 + i * 0.03, Y + 1.7 + i * 0.09, z - 0.28 + i * 0.13, x + 0.35 - i * 0.03, Y + 1.7 + i * 0.09, z - 0.28 + i * 0.13, 0.008, 3, 0.008, false); }
  D.m('brick'); for (let i = 0; i < 5; i++) D.box((rng() - 0.5) * w * 0.8, Y, (rng() - 0.5) * d * 0.7, 0.25, 0.08, 0.12);
}

// ---------------------------------------------------------------- what is inside
function interior(U, trade, w, F, Bi, y0, y1) {
  const { S, D, rng, G, signs } = U, hw = w / 2, depth = F - Bi, lampY = y1 - 0.75, lz = F - Math.min(1.5, depth * 0.42);
  const back = (rows, ids, h = 0.36, dp = 0.3) => { U.at(0, 0, Bi + 0.01); shelves(U, w - 0.1, y0 + 0.35, rows, h, dp, ids); U.end(); };
  const sides = (rows, ids, h = 0.36, dp = 0.26) => { const l = depth - 0.75; for (const s of [-1, 1]) { U.at(s * (hw - 0.01), 0, Bi + 0.32 + l / 2, -s * Math.PI / 2); shelves(U, l, y0 + 0.35, rows, h, dp, ids); U.end(); } };
  const cz = F - 0.55 - rng() * 0.3, wood = rng.pick(['#8a6440', '#6f4d30', '#5f7a72', '#9a7a52']);
  const desk = (cw = w * 0.6, x = 0) => { S.m('wood', wood); S.cbox(x, y0, cz, cw, 0.85, 0.48, 0.02); S.m('paint', dim(rng.pick(DOORS), 1.1)); S.box(x, y0 + 0.1, cz + 0.245, cw * 0.94, 0.6, 0.012, 1); D.m('wood', dim(wood, 1.2)); D.box(x, y0 + 0.85, cz, cw + 0.06, 0.03, 0.54); };
  const cal = () => { const r = signs.strips.calendar.uv(Math.floor(rng() * 8)); D.m('sign'); D.at(-hw + 0.02, y0 + 1.6, F - 0.6, Math.PI / 2).pic(0, 0, 0.01, 0.4, 0.55, r).end(); };
  const fan = () => { if (depth > 3 && rng() < 0.6) D.stamp(G.fan, 0, y1 - 0.05, F - depth * 0.55, rng() * 6); };
  const bulb = (p = 1.1) => U.lamp((rng() - 0.5) * 0.6, lampY, lz, 'bulb', p, { wire: y1 - lampY - 0.08 }), tube = (k = 'tube', p = 1.5) => U.lamp(0, y1 - 0.35, F - depth * 0.45, k, p, { tube: 1.15 });
  cal();
  switch (trade) {
    case 'pharmacy': back(5, ['pills', 'pills2', 'pills'], 0.33); sides(5, ['pills2', 'pills', 'bottles'], 0.33); glassCase(U, 0, y0, cz, w * 0.72, 1.0, 0.45, ['pills', 'pills2'], '#d8d8d0'); tube(); fan(); break;
    case 'mobile': back(5, ['gadgets', 'boxes'], 0.33); sides(4, ['gadgets', 'gadgets', 'boxes']); glassCase(U, 0, y0, cz, w * 0.8, 1.0, 0.5, ['gadgets', 'boxes'], '#c8ccd0'); tube('white', 1.6); hangings(U, -hw + 0.2, hw - 0.2, y0 + 2.05, F - 0.35, 12, 0.35); break;
    case 'cloth': back(5, ['folded', 'saree', 'folded'], 0.36, 0.34); sides(5, ['folded', 'saree', 'check'], 0.36, 0.32); S.m('cloth', '#f0ece0'); S.cbox(0, y0, F - 1.35, w - 0.75, 0.32, 1.7, 0.03); for (let i = 0; i < 7; i++) { D.m('sign'); D.at((rng() - 0.5) * (w - 1.6), y0 + 0.32, F - 1.2 + (rng() - 0.5) * 0.9, rng() * 1.2 - 0.6).carton(0, 0, 0, 0.62, 0.09 + rng() * 0.1, 0.28, signs.strips[rng() < 0.6 ? 'saree' : 'check'].uv(Math.floor(rng() * 8))).end(); } tube('white', 1.4); bulb(0.8); break;
    case 'sweets': S.m('tiles', '#e6ddc8'); S.quad(-hw + 0.01, y0, Bi + 0.02, hw - 0.01, y0, Bi + 0.02, hw - 0.01, y0 + 1.5, Bi + 0.02, -hw + 0.01, y0 + 1.5, Bi + 0.02); sides(3, ['boxes', 'jars'], 0.4); for (let i = 0; i < 3; i++) { S.stamp(G.potLid, -hw + 0.6 + i * 0.62, y0, Bi + 0.5, 0, 1.05, '#d6d2c8'); } S.stamp(G.table, 0, y0, F - depth * 0.62, 0, 1); tube('white', 1.5); bulb(0.9); fan(); break;
    case 'hardware': back(5, ['cans', 'boxes', 'cans'], 0.38); sides(4, ['boxes', 'cans']); desk(); bulb(1.2); for (let i = 0; i < 4; i++) D.stamp(G.coil, -hw + 0.35 + i * 0.5, y1 - 0.75 - rng() * 0.2, F - 0.5, 0, 0.9, plastic(rng), Math.PI / 2); break;
    case 'seeds': back(4, ['sachets', 'packets', 'boxes']); sides(3, ['packets', 'sachets', 'bottles']); sackStack(U, -hw + 0.75, Bi + 1.1, y0, 2, 5, 'sackFert', true); desk(w * 0.45, w * 0.18); bulb(1.1); break;
    case 'tailor': back(3, ['folded', 'check']); D.stamp(G.sewing, -w * 0.2, y0, cz, 0, 1); D.stamp(G.stool, -w * 0.2, y0, cz - 0.55, 0, 1, plastic(rng)); S.m('wood', wood); S.cbox(w * 0.22, y0, F - 1.6, w * 0.42, 0.85, 1.2, 0.02); D.m('cloth', '#c9b38a'); D.box(w * 0.22, y0 + 0.86, F - 1.6, w * 0.3, 0.05, 0.6); for (let i = 0; i < 6; i++) shirt(U, -hw + 0.45 + i * (w - 0.8) / 5, y0 + 2.1, F - 0.75 - (i % 2) * 0.2, rng.pick(['#d8dde2', '#6f93b8', '#b84a4a', '#e8e2cc', '#3f5f4a', '#8a6fa0'])); tube(); break;
    case 'books': back(5, ['books', 'books', 'boxes'], 0.34, 0.24); sides(5, ['books', 'news'], 0.34, 0.22); desk(w * 0.7); for (let i = 0; i < 6; i++) { D.m('sign'); D.carton(-w * 0.28 + i * w * 0.11, y0 + 0.88, cz, 0.2, 0.05 + rng() * 0.2, 0.28, signs.strips.books.uv(i * 3)); } tube(); break;
    case 'rice': sackStack(U, -hw + 0.8, Bi + 0.6, y0, Math.floor((w - 0.8) / 0.62), 6, 'sackRice'); sackStack(U, -hw + 0.45, F - 1.5, y0, 1, 5, 'sackRice'); sackStack(U, hw - 0.45, F - 1.8, y0, 1, 4, 'sackPlain'); D.stamp(G.scale, 0, y0, F - 0.9, 0, 1.2); bulb(1.2); break;
    case 'hotel': { S.m('tiles', '#cfe0d8'); for (const s of [-1, 1]) S.at(s * (hw - 0.015), y0, F - depth / 2, -s * Math.PI / 2).pic(0, 0, 0, 0.01, 0.01, [0, 0, 0.001, 0.001]).end(); const n = Math.floor((depth - 0.8) / 1.25); for (let i = 0; i < n; i++) for (const s of [-1, 1]) { if (w < 4.2 && s > 0 && i === 0) continue; const x = s * w * 0.26, z = F - 1.35 - i * 1.25; S.stamp(G.table, x, y0, z, 0, 0.92); D.stamp(G.bench, x, y0, z + 0.5, 0, 0.72); D.stamp(G.bench, x, y0, z - 0.5, 0, 0.72); D.stamp(G.jug, x - 0.2, y0 + 0.69, z, rng() * 6, 1, plastic(rng)); for (let k = 0; k < 3; k++) D.stamp(G.cup, x + rng() * 0.4, y0 + 0.69, z + (rng() - 0.5) * 0.3, 0, 1); } D.m('sign'); D.pic(0, y0 + 1.35, Bi + 0.02, 0.9, 0.45, signs.strips.prices.uv(0)); D.pic(1.1, y0 + 1.3, Bi + 0.02, 0.45, 0.9, rng.pick(signs.posters)); tube('tube', 1.3); bulb(0.8); fan(); break; }
    case 'jewellery': back(4, ['bangles', 'photos'], 0.4); sides(4, ['bangles', 'bangles'], 0.4); S.m('cloth', '#8a1530'); S.box(0, y0 + 0.35, cz, w * 0.8, 0.02, 0.5); glassCase(U, 0, y0, cz, w * 0.82, 0.95, 0.5, ['bangles', 'bangles'], '#7a1a2a'); U.lamp(-w * 0.25, lampY + 0.2, lz, 'warm', 1.4); U.lamp(w * 0.25, lampY + 0.2, lz, 'warm', 1.4); break;
    case 'studio': back(4, ['photos', 'photos'], 0.44, 0.06); sides(4, ['photos', 'photos'], 0.42, 0.05); desk(w * 0.6); tube('white', 1.5); break;
    case 'plastics': back(4, ['boxes', 'cans'], 0.4); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) plasticStack(U, s * (hw - 0.3), F - 0.5 - i * 0.42, 'bucket', 6, y0 + (i % 2) * 0.0); for (let i = 0; i < 9; i++) (i % 2 ? D : S).stamp(rng() < 0.5 ? G.jug : G.mug, -hw + 0.3 + i * (w - 0.6) / 8, y0 + 1.75 + rng() * 0.25, F - 0.35 - rng() * 0.2, rng() * 6, 1.1, plastic(rng)); bulb(1.3); break;
    case 'pots': back(2, ['jars', 'boxes'], 0.42); for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) (r + i) % 2 ? D.stamp(rng() < 0.6 ? G.pot : G.kolshi, -hw + 0.35 + i * (w - 0.7) / 5, y0 + 0.02 + r * 0.42, Bi + 0.5 + (2 - r) * 0.36, 0, 1.1, dim('#fff', 0.8 + rng() * 0.2)) : S.stamp(G.potLid, -hw + 0.35 + i * (w - 0.7) / 5, y0 + 0.02 + r * 0.42, Bi + 0.5 + (2 - r) * 0.36, 0, 0.8, dim('#fff', 0.8 + rng() * 0.2)); bulb(1.3); break;
    case 'shoes': back(5, ['shoes', 'boxes', 'shoes'], 0.34, 0.28); sides(5, ['shoes', 'shoes', 'boxes'], 0.34, 0.26); D.stamp(G.bench, 0, y0, F - 1.6, 0, 0.8); tube('white', 1.4); break;
    case 'fruit': back(3, ['boxes', 'bottles', 'jars']); for (let i = 0; i < 3; i++) S.stamp(G.crate, -hw + 0.5 + i * 0.7, y0, F - 1.6, rng() * 0.3, 1.1); desk(w * 0.35, w * 0.25); bulb(1.3); break;
    case 'cycle': back(4, ['boxes', 'cans']); for (let i = 0; i < 9; i++) (i % 2 ? D : S).stamp(i % 3 ? G.bikeTyre : G.tyre, (i % 2 ? -1 : 1) * (hw - 0.08 - (i >> 1) * 0.02), y0 + 1.2 + (i % 3) * 0.35, F - 0.5 - i * 0.24, Math.PI / 2, 1); D.stamp(G.bicycle, -0.35, y0, F - 1.8, 0.5, 1, plastic(rng)); bulb(1.1); break;
    case 'gas': for (let r = 0; r < 2; r++) for (let i = 0; i < Math.floor(w / 0.4); i++) for (let k = 0; k < 2; k++) (k ? D : S).stamp(G.gas, -hw + 0.3 + i * 0.38, y0 + k * 0.6, Bi + 0.4 + r * 0.42, rng() * 6, 1, rng() < 0.7 ? '#b8281e' : '#2f6fa8'); desk(w * 0.4, -w * 0.2); bulb(1.0); break;
    case 'salon': for (const s of [-1, 1]) { U.at(s * (hw - 0.02), y0 + 0.95, F - depth * 0.5, -s * Math.PI / 2); S.m('metal', '#b8c4c8', 0.4); S.quad(-1, 0, 0.02, 1, 0, 0.02, 1, 0.9, 0.02, -1, 0.9, 0.02); S.m('wood', wood); S.box(0, -0.12, 0.14, 2.1, 0.04, 0.28); D.m('sign'); for (let i = 0; i < 7; i++) D.carton(-0.8 + i * 0.26, -0.08, 0.14, 0.08, 0.2, 0.07, signs.strips.bottles.uv(i)); U.end(); } for (let i = 0; i < 2; i++) { S.m('flat', '#6a1a1a', 0.8); S.cbox(-w * 0.18, y0 + 0.4, F - 1.1 - i * 1.2, 0.55, 0.14, 0.5, 0.03); S.cbox(-w * 0.18 + 0.24, y0 + 0.5, F - 1.1 - i * 1.2, 0.1, 0.55, 0.46, 0.03); S.m('metal', '#a8a8a4'); S.cyl(-w * 0.18, y0, F - 1.1 - i * 1.2, 0.2, 0.05, 0.4, 8, 0); } D.m('sign'); D.pic(0, y0 + 1.2, Bi + 0.02, 0.6, 1.1, rng.pick(signs.posters)); tube('white', 1.5); fan(); break;
    case 'electric': back(5, ['boxes', 'gadgets', 'cans'], 0.34); sides(4, ['boxes', 'gadgets']); desk(w * 0.7); for (let i = 0; i < 3; i++) D.stamp(G.fan, -w * 0.3 + i * w * 0.3, y1 - 0.05, F - 0.9 - (i % 2) * 0.6, i, 0.8); U.lamp(-w * 0.3, lampY, F - 0.5, 'warm', 0.8); U.lamp(0, lampY + 0.1, F - 0.5, 'white', 0.9); U.lamp(w * 0.3, lampY, F - 0.5, 'warm', 0.8); break;
    case 'poultry': for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) { S.stamp(G.cage, -hw + 0.6 + i * 1.05, y0 + k * 0.55, Bi + 0.7, 0, 1); for (let h = 0; h < 4; h++) D.stamp(G.hen, -hw + 0.3 + i * 1.05 + h * 0.2, y0 + 0.03 + k * 0.55, Bi + 0.6 + rng() * 0.25, rng() * 6, 0.9, rng.pick(['#e8e2d4', '#8a4a22', '#c9a06a', '#3a2a22'])); } desk(w * 0.4, w * 0.24); bulb(1.0); break;
    case 'tea': back(3, ['jars', 'packets', 'boxes']); sides(2, ['packets', 'bottles']); bulb(1.0); break;
    default: back(5, ['packets', 'boxes', 'jars', 'bottles'], 0.35); sides(5, ['bottles', 'packets', 'boxes'], 0.35); desk(w * 0.55); D.stamp(G.scale, w * 0.12, y0 + 0.88, cz, 0, 0.9); for (let i = 0; i < 4; i++) G.wrap(D, -w * 0.2 + i * 0.17, y0 + 0.88, cz, 0.07, 0.2, 8, signs.strips.jars.uv(i)); hangings(U, -hw + 0.15, hw - 0.15, y0 + 2.1, F - 0.3, Math.round(w * 5), 0.6); bulb(1.2);
  }
}

// ---------------------------------------------------------------- display and awning in front: one smashable unit
/** dep = how far it may reach into the street. m = result of shopShell. */
export function shopFront(U, trade, m, dep) {
  const { S, D, T, rng, G, signs } = U, { w, ph, oh, F } = m, hw = w / 2;
  U.at(0, 0, F);
  // Awning.
  const kind = m.two && rng() < 0.35 ? 'none' : m.style === 'tin' || m.style === 'timber' ? (rng() < 0.6 ? 'tin' : 'tarp') : rng.weighted({ tarp: 5, stripe: 3, tin: 2.4, none: 1 }), reach = Math.min(dep, rng.range(1.5, 2.3)), y0 = ph + oh + 0.06, yf = Math.max(2.05, y0 - rng.range(0.25, 0.55)), col = rng.pick(TARPS);
  U.cloth = kind === 'none' ? null : kind === 'tin' ? '#a8a49a' : col;
  if (kind === 'tin') { tinAwning(U, w * 0.99, 0.04, reach, y0, yf, 0.6); posts(U, [-hw + 0.12, hw - 0.12], reach - 0.12, yf - 0.02, rng() < 0.5); }
  else if (kind !== 'none') {
    const st = kind === 'stripe' ? { n: 8, a: rng.pick(['#b8402c', '#2f6f4a', '#2f5f96', '#c98a2a']), b: '#e4dcc4' } : null;
    canopy(U, [-hw + 0.05, y0, 0.04], [hw - 0.05, y0, 0.04], [hw - 0.02, yf, reach], [-hw + 0.02, yf + (rng() - 0.5) * 0.14, reach], { sag: 0.10 + rng() * 0.12, color: dim(col, 0.8 + rng() * 0.25), stripes: st, layer: st ? 'cloth' : 'tarp', nu: st ? 8 : 6, valance: rng() < 0.6 ? 0.2 : 0 });
    S.m('bamboo', '#e0d4b4'); S.bar(-hw - 0.12, yf + 0.0, reach, hw + 0.12, yf - 0.01, reach, 0.026, 5); posts(U, [-hw + 0.08, hw - 0.08], reach, yf, true, 0.032); D.m('bamboo', '#d8ccac'); for (const s of [-1, 1]) D.bar(s * (hw - 0.08), yf, reach, s * (hw - 0.08), y0, 0.05, 0.02, 5);
  }
  if (kind !== 'none') { U.awn = { x0: -hw - 0.1, x1: hw + 0.1, z0: F - 0.05, z1: F + reach + 0.1, y: yf + 0.4 }; if (trade !== 'tailor' && rng() < 0.85) U.lamp((rng() - 0.5) * w * 0.4, yf - 0.2, reach * 0.62, rng() < 0.72 ? 'bulb' : 'white', 0.95, { wire: 0.25 }); }
  else U.lamp(0, y0 + 0.02, 0.35, 'white', 0.9, { tube: 0.7 });
  if (!m.closed) {
    display(U, trade, w, dep, ph, yf);
    if (rng() < 0.4) hangings(U, -hw + 0.2, hw - 0.2, yf - 0.1, reach * 0.8, Math.round(w * 3), 0.45);
  }
  // Litter and the stained ground underneath.
  U.decal('shadeBox', 0, dep * 0.45, w * 1.05, dep * 1.3, 0, '#fff', 0.55); U.decal(rng.pick(['paper', 'veg', 'poly', 'straw', 'mud', 'peel']), (rng() - 0.5) * w * 0.5, dep * 0.9, 1.6, 1.6, rng() * 6); if (rng() < 0.4) U.decal('puddle', (rng() - 0.5) * w * 0.5, dep + 0.2, 1.5 + rng(), 1.1, rng() * 6, '#fff', 0.8, 1); U.decal('pool', 0, dep * 0.6, w * 1.5, 5.2, 0, '#ff9a4a', 1);
  U.end();
  const zc = F + dep / 2;
  U.solid(0, zc, hw * 0.94, dep / 2 - 0.05, 1.5, trade === 'pots' || trade === 'gas' ? 'metal' : 'wood', { breakable: 700 + Math.floor(rng() * 600) });
  U.break = { hx: hw * 0.94, hz: dep / 2, z: zc, cloth: U.cloth, clothW: w, clothD: reach, y: yf, bamboo: 2, loose: U.loose.length ? U.loose : ['crate', 'basket', 'stool'] };
}

/** Stepped fruit or vegetable stand facing the street. */
export function stand(U, w, z0, tiers, types, shape) {
  const { S, D, rng, G } = U, td = 0.44;
  for (let t = 0; t < tiers; t++) {
    const y = 0.2 + (tiers - 1 - t) * 0.24, z = z0 + t * td, n = Math.max(2, Math.round(w / 0.56));
    S.m('wood', dim('#9a7c56', 0.9)); S.at(0, y - 0.04, z + td / 2, 0, 0.16).box(0, 0, 0, w, 0.04, td + 0.03).end(); S.m('cloth', rng.pick(['#2f6f4a', '#a83a2c', '#2f5f96', '#c9a43a'])); S.quad(-w / 2, y - 0.24, z + td + 0.01, w / 2, y - 0.24, z + td + 0.01, w / 2, y - 0.03, z + td + 0.01, -w / 2, y - 0.03, z + td + 0.01);
    for (let i = 0; i < n; i++) { const ty = types[(i + t * 3) % types.length], x = -w / 2 + (i + 0.5) * (w / n), big = ['cauli', 'cabbage', 'pumpkin', 'coconut', 'papaya', 'gourd'].includes(ty), sh = shape === 'pyramid' && ['orange', 'apple', 'greenapple', 'guava', 'tomato'].includes(ty) ? 'pyramid' : 'cone'; if (sh === 'pyramid') U.heap(ty, 'pyramid', x, y - 0.02, z + td / 2, w / n * 0.44, 0, 0.19); else U.heap(ty, 'cone', x, y - 0.02, z + td / 2, w / n * 0.48, big ? 0.24 : 0.15 + rng() * 0.05, 0.21); }
  }
  S.m('wood', '#7a6040'); S.box(0, 0, z0 + 0.03, w, 0.2 + (tiers - 1) * 0.24, 0.03, 3); for (const s of [-1, 1]) S.quad(...(s > 0 ? [w / 2, 0, z0 + tiers * td, w / 2, 0, z0, w / 2, 0.2 + (tiers - 1) * 0.24, z0, w / 2, 0.18, z0 + tiers * td] : [-w / 2, 0, z0, -w / 2, 0, z0 + tiers * td, -w / 2, 0.18, z0 + tiers * td, -w / 2, 0.2 + (tiers - 1) * 0.24, z0]));
}

function display(U, trade, w, dep, ph, yf) {
  const { S, D, T, rng, G, signs } = U, hw = w / 2, add = (...k) => U.loose.push(...k), xr = () => (rng() - 0.5) * (w - 0.8);
  switch (trade) {
    case 'fruit': stand(U, w * 0.88, 0.12, dep > 1.6 ? 3 : 2, rng() < 0.7 ? FRUIT : ['orange', 'apple', 'coconut', 'papaya', 'guava'], 'pyramid'); for (let i = 0; i < Math.round(w * 1.3); i++) S.stamp(G.bananas, -hw + 0.4 + i * 0.72 + rng() * 0.1, yf - 0.1 - rng() * 0.12, 0.5 + rng() * 0.5, rng() * 6, 0.95 + rng() * 0.2); D.stamp(G.balance, hw * 0.4, yf - 0.55, dep * 0.8, 0.3); add('crate', 'crate', 'basket'); break;
    case 'grocery': openSacks(U, Array.from({ length: Math.floor(w / 0.6) }, (_, i) => -hw + 0.5 + i * 0.6), 0.75, rng() < 0.5 ? GRAINS : [...GRAINS, 'onion', 'potato', 'garlic'], 0.95); if (dep > 1.5) for (let i = 0; i < 3; i++) basketOf(U, G, rng.pick(['egg', 'onion', 'potato', 'garlic', 'redchilli']), -hw + 0.7 + i * 1.1, 0, 1.4, 0.28, 0.13); S.stamp(G.drum, hw - 0.4, 0, 0.42, 0, 0.8, '#2f5f96'); add('sackOpen', 'basket', 'jerry', 'drum'); break;
    case 'rice': sackStack(U, -hw + 0.75, 0.55, 0, Math.max(1, Math.floor(w / 1.6)), 4, 'sackRice'); openSacks(U, [hw - 0.4, hw - 1.0, hw - 1.6].filter((x) => x > -0.2), 0.7, ['#ddd2b4', '#e6dec4', '#cdb47e'], 1); if (dep > 1.6) { D.stamp(G.scale, hw - 0.8, 0, 1.35, 0.1, 1.3); D.m('metal', '#8a7a60'); D.box(hw - 0.8, 0.16, 1.35, 0.5, 0.02, 0.4); } U.decal('flour', 0, 1.3, 2.4, 1.8); add('sackRice', 'sackRice', 'sackPlain', 'sackOpen'); break;
    case 'seeds': sackStack(U, -hw + 0.7, 0.55, 0, 1, 4, 'sackFert'); openSacks(U, [0, 0.6, 1.2].filter((x) => x < hw - 0.3), 0.75, ['#c9a24a', '#8a6a3a', '#d8c48a', '#5a4a2a'], 0.85); for (let i = 0; i < 2; i++) S.stamp(G.jerry, hw - 0.5, 0, 1.2 + i * 0.3, 0.3, 1, i ? '#d8b02c' : '#e8e4da'); add('sackFert', 'jerry', 'jerry'); break;
    case 'cloth': clothLine(U, -hw + 0.2, hw - 0.2, yf - 0.12, dep * 0.45, Math.round(w / 0.62), rng() < 0.6 ? 'saree' : 'check', 1.35); for (let i = 0; i < 8; i++) { const c = rng.pick(['#b3214a', '#1c7f86', '#5a2c86', '#c98a1c', '#2f8a4a', '#1d4a94', '#a83a2c']); D.m('cloth', dim(c, 0.7 + rng() * 0.4)); D.at(-hw + 0.45 + i * (w - 0.9) / 7, 0, 0.3, rng() * 0.3, -0.12).lathe(0, 0, 0, [0.06, 0, 0.075, 0.02, 0.075, 0.95, 0.05, 0.98, 0.001, 0.98], 7).end(); } S.m('wood', '#8a6c48'); S.cbox(0, 0, dep * 0.7, w * 0.62, 0.55, 0.55); for (let i = 0; i < 9; i++) { S.m('sign'); S.carton(-w * 0.27 + (i % 5) * w * 0.135, 0.55 + Math.floor(i / 5) * 0.13, dep * 0.7, w * 0.125, 0.12, 0.42, signs.strips[i % 3 ? 'check' : 'saree'].uv(i)); } add('bundle', 'bundle', 'bundle', 'stool'); break;
    case 'sweets': glassCase(U, -w * 0.12, 0, 0.6, w * 0.62, 1.1, 0.55, ['sweets', 'sweets'], '#2f6f86'); for (let i = 0; i < 5; i++) { const st = signs.strips.sweets, x = -w * 0.12 - w * 0.25 + i * w * 0.125; S.m('sign'); S.quad(x - 0.13, 1.115, 0.8, x + 0.13, 1.115, 0.8, x + 0.13, 1.115, 0.4, x - 0.13, 1.115, 0.4, ...st.uv(i + 1)); D.stamp(G.tray, x, 1.1, 0.6, 0, 0.5); } stove(U, hw - 0.55, dep * 0.72, 'jilapi'); add('pot', 'potLid', 'stool'); break;
    case 'hotel': stove(U, -hw + 0.55, dep * 0.6, 'paratha'); S.m('wood', '#7a5a3a'); S.cbox(w * 0.12, 0, 0.55, w * 0.5, 0.7, 0.55); for (let i = 0; i < 4; i++) S.stamp(G.potLid, -w * 0.06 + i * w * 0.13, 0.7, 0.55, 0, 0.72, dim('#fff', 0.72 + rng() * 0.25)); D.stamp(G.kettle, hw - 0.35, 0.72, 0.5, 2, 1.2); D.m('sign'); D.at(hw - 0.25, 0.9, dep * 0.85, -0.3).pic(0, 0, 0, 0.7, 0.36, signs.strips.prices.uv(0)).end(); D.stamp(G.bench, w * 0.1, 0, dep * 0.9, 0.05, 0.85); add('pot', 'potLid', 'stool', 'bench'); break;
    case 'tea': teaFront(U, w, dep, yf); add('stool', 'stool', 'kettle', 'crate'); break;
    case 'hardware': for (let i = 0; i < 3; i++) plasticStack(U, -hw + 0.35 + i * 0.4, 0.4, 'bucket', 6); for (let i = 0; i < 5; i++) { S.m('metal', '#a8a49c'); S.at(hw - 0.3 - i * 0.1, 0, 0.3, 0, -0.16).bar(0, 0, 0, 0, 2.0, 0, 0.022, 6).end(); } S.m('tin', '#fff'); S.at(0.1, 0, 0.45, 0, -0.2).quad(-0.4, 0, 0, 0.4, 0, 0, 0.4, 1.8, 0, -0.4, 1.8, 0).quad(0.4, 0, -0.03, -0.4, 0, -0.03, -0.4, 1.8, -0.03, 0.4, 1.8, -0.03).end(); for (let i = 0; i < 4; i++) S.stamp(G.coil, -hw + 0.5 + i * 0.5, 0, 1.05, rng() * 6, 1.1, plastic(rng)); for (let i = 0; i < 6; i++) G.wrap(D, 0.3 + (i % 3) * 0.24, Math.floor(i / 3) * 0.26, 1.1, 0.11, 0.26, 9, signs.strips.cans.uv(i)); add('bucket', 'bucket', 'can', 'can'); break;
    case 'plastics': for (let i = 0; i < Math.floor(w / 0.45); i++) plasticStack(U, -hw + 0.35 + i * 0.43, 0.35, i % 3 === 2 ? 'stool' : 'bucket', 6); plasticStack(U, -hw + 0.4, 1.0, 'chair', 7); plasticStack(U, hw - 0.45, 1.0, 'chair', 6); plasticStack(U, 0.1, 1.0, 'stool', 9); for (let i = 0; i < Math.round(w * 2.4); i++) (i % 2 ? D : S).stamp(rng.pick([G.jug, G.mug, G.bucket]), -hw + 0.3 + i * 0.4, yf - 0.35 - rng() * 0.2, 0.9 + rng() * 0.4, rng() * 6, 1, plastic(rng)); add('bucket', 'bucket', 'stool', 'chair', 'jerry', 'bucket'); break;
    case 'pots': for (let i = 0; i < Math.floor(w / 0.5); i++) { S.stamp(rng() < 0.6 ? G.potLid : G.pot, -hw + 0.4 + i * 0.5, 0, 0.42, 0, 1.0 + rng() * 0.25, dim('#fff', 0.78 + rng() * 0.22)); (i % 2 ? D : S).stamp(rng() < 0.5 ? G.kolshi : G.pot, -hw + 0.5 + i * 0.5, 0, 1.0, 0, 1 + rng() * 0.2, dim(rng() < 0.25 ? '#e0a868' : '#fff', 0.78 + rng() * 0.22)); if (i % 2) D.stamp(G.pot, -hw + 0.4 + i * 0.5, 0.42, 0.42, 0, 0.9, '#e8e4da'); } for (let i = 0; i < Math.round(w * 2); i++) D.stamp(G.tray, -hw + 0.3 + i * 0.5, yf - 0.45, 0.6, rng(), 0.8, '#eee', Math.PI / 2); add('pot', 'potLid', 'pot', 'kolshi', 'kolshi'); break;
    case 'shoes': U.at(0, 0, 0.55, 0, -0.35); S.m('wood', '#8a6c48'); S.box(0, 0.25, -0.02, w * 0.85, 1.1, 0.03); for (let r = 0; r < 4; r++) { S.m('sign', dim('#fff', 0.92)); for (let i = 0; i < 2; i++) S.quad(-w * 0.42 + i * w * 0.42, 0.28 + r * 0.27, 0.02, -w * 0.42 + (i + 1) * w * 0.42, 0.28 + r * 0.27, 0.02, -w * 0.42 + (i + 1) * w * 0.42, 0.53 + r * 0.27, 0.02, -w * 0.42 + i * w * 0.42, 0.53 + r * 0.27, 0.02, ...signs.strips.shoes.all); D.m('wood', '#a5835a'); D.box(0, 0.26 + r * 0.27, 0.05, w * 0.85, 0.02, 0.08); } U.end(); D.stamp(G.stool, hw - 0.5, 0, 1.25, 0, 1, plastic(rng)); add('shoebox', 'shoebox', 'shoebox', 'stool'); break;
    case 'cycle': for (let i = 0; i < Math.min(3, Math.floor(w / 1.1)); i++) S.stamp(G.bicycle, -hw + 0.7 + i * 0.85, 0, 0.95, 0.35, 1, plastic(rng)); for (let i = 0; i < 5; i++) S.stamp(i % 2 ? G.tyre : G.bikeTyre, -hw + 0.35 + i * 0.6, yf - 0.4, 0.5, rng() * 0.6, 1); for (let i = 0; i < 4; i++) D.stamp(G.tyre, hw - 0.4, 0.08 + i * 0.15, 0.45, 0, 1, null, Math.PI / 2); add('tyre', 'tyre', 'tyre', 'bikeTyre'); break;
    case 'gas': for (let i = 0; i < Math.floor(w / 0.36); i++) for (let k = 0; k < 2; k++) (k ? D : S).stamp(G.gas, -hw + 0.35 + i * 0.36, k * 0.6 * (i % 3 === 1 ? 0 : 1) , 0.4 + (k && i % 3 === 1 ? 0.4 : 0), rng() * 6, 1, rng() < 0.7 ? '#b8281e' : '#2f6fa8'); add('gas', 'gas', 'gas', 'gas'); break;
    case 'poultry': for (let i = 0; i < Math.floor(w / 1.05); i++) { S.stamp(G.cage, -hw + 0.6 + i * 1.02, 0, 0.6, (rng() - 0.5) * 0.1, 1); for (let h = 0; h < 5; h++) S.stamp(G.hen, -hw + 0.28 + i * 1.02 + h * 0.16, 0.03, 0.45 + rng() * 0.3, rng() * 6, 0.95, rng.pick(['#e8e2d4', '#8a4a22', '#c9a06a', '#3a2a22', '#b8742c'])); } basketOf(U, G, 'egg', hw - 0.45, 0, 1.35, 0.27, 0.1); add('cage', 'cage', 'basket'); break;
    case 'books': S.m('wood', '#8a6c48'); S.cbox(0, 0, 0.6, w * 0.7, 0.6, 0.6); for (let i = 0; i < 10; i++) { S.m('sign'); S.at(-w * 0.31 + (i % 5) * w * 0.155, 0.6, 0.45 + Math.floor(i / 5) * 0.32, (rng() - 0.5) * 0.2).carton(0, 0, 0, w * 0.13, 0.05 + rng() * 0.16, 0.26, signs.strips[i % 2 ? 'books' : 'news'].uv(i)).end(); } for (let i = 0; i < 6; i++) { D.m('sign'); D.pic(-hw + 0.5 + i * (w - 1) / 5, yf - 0.5, 0.7, 0.3, 0.38, signs.strips.news.uv(i)); D.at(-hw + 0.5 + i * (w - 1) / 5, yf - 0.5, 0.695, Math.PI).pic(0, 0, 0, 0.3, 0.38, signs.strips.news.uv(i)).end(); } add('crate', 'stool'); break;
    case 'mobile': case 'studio': case 'jewellery': case 'electric': case 'pharmacy': S.m('sign', dim('#fff', 0.9)); S.at(-hw + 0.45, 0, 0.5, 0.25, -0.12).pic(0, 0.02, 0, 0.7, 1.3, rng.pick(signs.posters)).end(); D.stamp(G.bench, w * 0.1, 0, 0.75, (rng() - 0.5) * 0.1, 0.9); D.stamp(G.stool, hw - 0.5, 0, 1.05, rng(), 1, plastic(rng)); if (rng() < 0.6) { S.stamp(G.bicycle, hw * 0.2, 0, Math.min(dep - 0.35, 1.5), Math.PI / 2 + (rng() - 0.5) * 0.3, 1, plastic(rng)); } add('stool', 'stool', 'bench'); break;
    case 'tailor': clothLine(U, -hw + 0.2, hw - 0.2, yf - 0.1, dep * 0.4, Math.round(w / 0.7), 'check', 1.0); D.stamp(G.sewing, 0, 0, 0.8, 0.1, 1); D.stamp(G.stool, 0, 0, 1.3, 0, 1, plastic(rng)); U.lamp(0, yf - 0.2, dep * 0.6, 'white', 0.9, { wire: 0.2 }); add('stool', 'bundle', 'bundle'); break;
    case 'salon': D.stamp(G.bench, 0, 0, 0.7, 0, 1); S.m('sign'); S.pic(hw - 0.5, 0.3, 0.05, 0.6, 1.1, rng.pick(signs.posters)); add('stool', 'stool'); break;
    default: add('crate', 'basket');
  }
  if (rng() < 0.45) { const c = rng.pick(['crate', 'caret', 'basket', 'jerry', 'stool']); for (let i = 0; i < 2 + rng() * 2; i++) (i ? D : S).stamp(G[c], hw - 0.35, i * (c === 'basket' ? 0.1 : c === 'stool' ? 0.075 : 0.3), dep - 0.4, rng() * 0.3, 1, c === 'caret' || c === 'stool' || c === 'jerry' ? plastic(rng) : c === 'basket' ? '#c9b48c' : null); }
}

/** Clay stove with a pan and something frying. */
export function stove(U, x, z, what) {
  const { S, D, rng, G } = U; S.stamp(G.stove, x, 0, z, 0, 1.2); S.stamp(G.kadai, x, 0.4, z, 0, 1.15);
  D.m('flat', '#6a3a10', 0.25); D.disc(x, 0.47, z, 0.26, 12);
  if (what === 'jilapi') { S.m('sign'); S.quad(x - 0.2, 0.495, z + 0.2, x + 0.2, 0.495, z + 0.2, x + 0.2, 0.495, z - 0.2, x - 0.2, 0.495, z - 0.2, ...U.signs.strips.sweets.uv(2)); U.D.stamp(G.tray, x - 0.55, 0.62, z - 0.05, 0, 0.8); U.S.m('wood', '#8a6c48'); U.S.box(x - 0.55, 0, z - 0.05, 0.5, 0.62, 0.4); for (let i = 0; i < 3; i++) { S.m('sign'); S.at(x - 0.55, 0.65 + i * 0.035, z - 0.05, i).quad(-0.17 + i * 0.03, 0, 0.17 - i * 0.03, 0.17 - i * 0.03, 0, 0.17 - i * 0.03, 0.17 - i * 0.03, 0, -0.17 + i * 0.03, -0.17 + i * 0.03, 0, -0.17 + i * 0.03, ...U.signs.strips.sweets.uv(2)).end(); } }
  else for (let i = 0; i < 4; i++) { D.m('grain', '#c98f4a'); D.cyl(x + 0.42, 0.66 + i * 0.014, z, 0.13, 0.13, 0.012, 9, 1); }
  D.m('flat', '#ff7a20'); D.glow = 0.5; D.ball(x, 0.14, z + 0.05, 0.1, 6, 3, 1.2, 0.4, 1); D.glow = 0;
  U.decal('oil', x, z + 0.4, 1.5, 1.3, rng() * 6);
}

export function teaFront(U, w, dep, yf) {
  const { S, D, rng, G, signs } = U, hw = w / 2;
  S.m('wood', '#7f6546'); S.cbox(-w * 0.08, 0, 0.55, w * 0.72, 0.78, 0.6, 0.02); S.m('sign', dim('#fff', 0.9)); S.pic(-w * 0.08, 0.12, 0.856, w * 0.66, 0.5, signs.strips.floral.all); D.m('metal', '#8a8a86'); D.box(-w * 0.08, 0.785, 0.55, w * 0.74, 0.012, 0.62);
  S.stamp(G.stove, hw - 0.5, 0, 0.6, 0, 1.15); S.stamp(G.kettle, hw - 0.5, 0.42, 0.6, 0.6, 1.5); D.m('flat', '#ff7a20'); D.glow = 0.6; D.ball(hw - 0.5, 0.15, 0.65, 0.1, 6, 3, 1.2, 0.4, 1); D.glow = 0; S.stamp(G.kettle, hw - 1.0, 0.8, 0.5, 2.6, 1.05);
  for (let i = 0; i < 6; i++) G.wrap(i % 2 ? D : S, -w * 0.4 + i * 0.21, 0.79, 0.42, 0.085, 0.24, 8, signs.strips.jars.uv(i)); for (let i = 0; i < 9; i++) D.stamp(G.cup, -w * 0.3 + rng() * w * 0.4, 0.8, 0.72 + rng() * 0.1, 0, 1.05);
  for (let i = 0; i < 4; i++) { D.m('sign'); D.carton(-w * 0.35 + i * 0.13, 1.04, 0.42, 0.11, 0.16, 0.1, signs.strips.packets.uv(i * 3)); }
  for (let i = 0; i < 4; i++) S.stamp(G.bananas, -hw + 0.4 + i * 0.6, yf - 0.12, 0.75 + rng() * 0.2, rng() * 6, 0.85); hangings(U, -hw + 0.2, hw - 0.3, yf - 0.05, 0.4, Math.round(w * 4), 0.5);
  if (dep > 1.5) { S.stamp(G.bench, -w * 0.12, 0, 1.25, (rng() - 0.5) * 0.06, 1); D.stamp(G.bench, hw - 0.35, 0, 1.6, Math.PI / 2, 0.75); }
  U.decal('puddle', hw - 0.4, 1.3, 1.6, 1.2, 1, '#fff', 0.85, 1); U.decal('paan', 0, 1.7, 1.4, 1.4, 2);
}
export { VEG, FRUIT, GRAINS, mixc };
