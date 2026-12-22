// Ordinary buildings of the town. planBuilding() decides everything about one
// (floors, bays, windows, balconies, shops, roof clutter) from the lot's seed;
// shell() draws the part that is always visible, detail() adds what you only
// notice from the street: grilles, washing, coolers, pipes, goods, wires.

import { makeRng, clamp } from '../core/util.js';
import { K, xf, col, shade, mixc } from './city-kit.js';
import { cutUV, CUT } from './city-facade.js';
import { SHOP_COUNT, shopType } from './city-signs.js';

const PAINT = ['#e3d3a8', '#dca79a', '#a9c7d6', '#b3d0b4', '#d4a650', '#dcd7c8', '#e0b48c', '#c98a86', '#c6cc96', '#86b0a8', '#b5b2aa', '#e6c65a', '#d9c4b0', '#9fb8c8'];
const TRIM = ['#7a2f2a', '#e4e0d4', '#6c6a66', '#4a6e92', '#4f7d5e', '#b98238', '#d8cdb4', '#8c4a36'];
const CLOTH = ['#b3262a', '#1f5a8c', '#e0c23a', '#2e7a4c', '#d8d2c4', '#7a2a6a', '#d8702a', '#3a3f4a', '#c84a7a', '#4a9aa8', '#e8e2d2', '#8a5a34'].map(col);
const CONC = col('#a09a8c'), DARK = col('#2a2826'), WHITE = col('#dcd9d0'), STEEL = col('#8b8f90'), RUST = col('#6e4028'), BAMB = col('#b3975c'), WOOD = col('#6b4a2e');

const RY = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

/** Everything about one building, in its own frame: +Z is the street front, y = 0 the ground floor. */
export function planBuilding(ctx, lot, baseY) {
  const { layout: L } = ctx, r = makeRng(lot.seed ^ 0x51ed), W = lot.w - 0.05, D = lot.d, hx = W / 2, hz = D / 2, c = Math.cos(lot.rot), s = Math.sin(lot.rot);
  const at = (lx, lz) => [lot.x + lx * c + lz * s, lot.z - lx * s + lz * c];
  const inner = lot.kind === 'inner', major = L.road[lot.road]?.type === 'city';
  // Which sides are exposed? Neighbours stand 0.2 to 2 m away, so most side walls are blind.
  const open = [true, false, true, false], street = [true, false, false, false];
  for (const side of [1, 3]) {
    const sg = side === 1 ? 1 : -1; let hit = 0;
    for (const f of [-0.35, 0, 0.4]) { const [x, z] = at(sg * (hx + 2.6), f * D); if (L.occAt(x, z) & L.OCC.LOT) hit++; }
    open[side] = hit < 2;
    const [x, z] = at(sg * (hx + 3.2), hz * 0.5), ro = L.roadAt(x, z);
    street[side] = !inner && open[side] && !!ro && ro.edge < 5;
  }
  const kind = inner ? 'low' : lot.kind;
  const style = r.weighted(kind === 'tower' ? { glass: 3.2, ribbon: 2.6, apart: 4.4, bare: 0.7 } : kind === 'mid' ? { apart: 5.5, ribbon: 1.6, old: 1.4, bare: 1.8, glass: 0.4 } : inner ? { apart: 3, bare: 1.6, plain: 4 } : { old: 3.6, apart: 3.4, bare: 2.4, plain: 1 });
  const floors = kind === 'tower' ? r.int(major ? 5 : 4, major ? 8 : 6) : kind === 'mid' ? r.int(3, 5) : inner ? r.int(1, 3) : r.int(1, 3);
  const gh = inner ? 3 : r.range(3.45, 3.75), fh = r.range(2.95, 3.15), H = gh + (floors - 1) * fh;
  const paint = shade(col(r.pick(PAINT)), r.range(0.82, 1.05)), trim = shade(col(r.pick(TRIM)), r.range(0.8, 1.05));
  const S = {
    lot, r, W, D, hx, hz, at, base: baseY, floors, gh, fh, H, style, kind, inner, major, open, street, paint, trim, cells: [], balconies: [], shades: [], shops: [], signs: [], pil: [], band: false,
    tone: r(), bare: 0,
  };
  const tint = r.weighted({ 0: 4, 1: 2.4, 2: 2.6, 3: 1 }) | 0, grille = r.weighted({ 0: 1.4, 1: 3, 2: 3, 3: 1.6 }) | 0, frame = r.weighted({ 0: 3, 16: 2, 32: 2 }) | 0;
  const wst = tint | (grille << 2) | frame | (r.chance(0.3) ? 64 : 0) | (r.chance(0.25) ? 128 : 0);
  S.wst = wst;
  if (style === 'bare') S.bare = floors > 1 ? r.int(1, Math.min(2, floors - 1)) : 0; // top floors still being built
  const push = (side, kind_, x0, y0, x1, y1, cx, cy, hw, hh, st, ledge) => S.cells.push({ side, kind: kind_, x0, y0, x1, y1, cx, cy, hw, hh, seed: r(), st, ledge });

  for (let side = 0; side < 4; side++) {
    const ww = side % 2 ? D : W, nb = Math.max(1, Math.round(ww / (style === 'old' ? 2.9 : 3.35))), cw = ww / nb, X = (i) => -ww / 2 + i * cw;
    if (!open[side]) { S.cells.push({ side, blank: true, x0: -ww / 2, y0: -1.4, x1: ww / 2, y1: H, seed: r(), ledge: H }); continue; }
    // ---- ground floor
    S.cells.push({ side, blank: true, x0: -ww / 2, y0: -1.4, x1: ww / 2, y1: 0, seed: r(), ledge: 1.5 });
    const shopfront = street[side] && !(style === 'plain');
    if (shopfront) {
      const gateAt = side === 0 ? (r.chance(0.5) ? 0 : r.chance(0.5) ? nb - 1 : Math.floor(nb / 2)) : -1;
      for (let i = 0; i < nb; i++) {
        const x0 = X(i), x1 = x0 + cw, m = (x0 + x1) / 2;
        if (i === gateAt && nb > 1) { push(side, K.GATE, x0, 0, x1, gh, m, 1.2, Math.min(1.05, cw / 2 - 0.25), 1.2, 0, gh); S.gate = { x: m, side }; continue; }
        const idx = Math.floor(r() * 34), openShop = r.chance(0.74), hw = cw / 2 - 0.17;
        push(side, openShop ? K.SHOP : K.SHUTTER, x0, 0, x1, gh, m, 1.36, hw, 1.27, openShop ? shopType(idx) : 0, gh);
        S.shops.push({ side, x0, x1, idx, open: openShop, type: shopType(idx), glow: r.chance(0.6) ? r.range(0.9, 1.9) : 0.25, flick: r.chance(0.04) ? 0.95 : 0, tilt: r.chance(0.1) ? r.range(-0.03, 0.03) : 0, awning: r.chance(0.26), goods: r.chance(0.62), tube: r.chance(0.5), seed: r() });
      }
    } else {
      for (let i = 0; i < nb; i++) {
        const x0 = X(i), x1 = x0 + cw, m = (x0 + x1) / 2;
        if (side === 0 && i === Math.floor(nb / 2)) push(side, K.GATE, x0, 0, x1, gh, m, 1.1, 0.8, 1.1, 0, gh);
        else if (r.chance(side === 2 ? 0.4 : 0.55)) push(side, K.WINDOW, x0, 0, x1, gh, m, 1.65, 0.62, 0.66, wst, gh);
        else S.cells.push({ side, blank: true, x0, y0: 0, x1, y1: gh, seed: r(), ledge: gh });
      }
    }
    // ---- upper floors: decide each bay once, so columns of windows line up
    const bays = [];
    for (let i = 0; i < nb; i++) {
      const j = Math.min(i, nb - 1 - i), k = side === 0 ? 'f' + j : 'x' + i; // mirrored front
      const prev = bays.find((q) => q.k === k);
      if (prev) { bays.push({ ...prev, i }); continue; }
      let t;
      if (side === 0 || street[side]) t = style === 'glass' ? 'G' : style === 'ribbon' ? 'R' : style === 'old' ? 'L' : r.weighted({ W: 4, B: style === 'plain' ? 0 : 4.4, V: 0.8 });
      else t = r.weighted({ W: 2, V: 1.5, N: side === 2 ? 1.2 : 2.6 });
      bays.push({ k, i, t, hw: t === 'R' ? cw / 2 - 0.24 : r.pick([0.62, 0.78, 0.92, 1.05]), hh: t === 'R' ? 0.78 : r.pick([0.62, 0.68, 0.74]), off: r.range(-0.12, 0.12) });
    }
    for (let f = 1; f < floors; f++) {
      const y0 = gh + (f - 1) * fh, y1 = y0 + fh, raw = f >= floors - S.bare;
      for (const q of bays) {
        const x0 = X(q.i), x1 = x0 + cw, m = (x0 + x1) / 2;
        if (raw) { // still under construction: concrete frame, brick infill, holes for windows
          const infill = r() < (f === floors - 1 ? 0.62 : 0.92);
          if (infill) { S.cells.push({ side, brick: true, x0: x0 + 0.13, y0: y0 + 0.02, x1: x1 - 0.13, y1: y1 - 0.32, seed: r() }); if (r.chance(0.62)) S.cells.push({ side, hole: true, kind: K.OPENING, x0: m - 0.7, y0: y0 + 0.95, x1: m + 0.7, y1: y0 + 2.2, seed: r() }); }
          else S.cells.push({ side, hole: true, kind: K.OPENING, x0: x0 + 0.13, y0: y0 + 0.02, x1: x1 - 0.13, y1: y1 - 0.32, seed: r(), big: true });
          continue;
        }
        const cy = y0 + 1.62, hw = Math.min(q.hw, cw / 2 - 0.2);
        if (q.t === 'G') push(side, K.GLASS, x0, y0, x1, y1, m, y0 + fh / 2 + 0.05, cw / 2 - 0.09, fh / 2 - 0.2, Math.max(1, tint), y1);
        else if (q.t === 'R') push(side, K.WINDOW, x0, y0, x1, y1, m, cy, hw, q.hh, wst & ~12, y1);
        else if (q.t === 'L') { const n = cw > 3 ? 2 : 1, w2 = cw / n; for (let u = 0; u < n; u++) push(side, K.LOUVER, x0 + u * w2, y0, x0 + (u + 1) * w2, y1, x0 + (u + 0.5) * w2, y0 + 1.45, 0.48, 0.86, wst, y1); if (!S.shadeBand) S.shades.push({ side, x: m, y: y0 + 2.45, w: Math.min(cw - 0.3, 2.3) }); }
        else if (q.t === 'W') { push(side, K.WINDOW, x0, y0, x1, y1, m + q.off, cy, hw, q.hh, wst, y1); S.shades.push({ side, x: m + q.off, y: cy + q.hh + 0.1, w: hw * 2 + 0.36, win: true, hw, wy: cy - q.hh }); }
        else if (q.t === 'V') { push(side, K.VENT, x0, y0, x1, y1, m + q.off, y0 + 1.95, 0.3, 0.3, wst & ~12, y1); }
        else if (q.t === 'B') { // balcony: a door and a window behind it
          const mid = x0 + cw * 0.36; push(side, K.DOOR, x0, y0, mid, y1, x0 + cw * 0.2, y0 + 1.06, 0.42, 1.06, 0, y1); push(side, K.WINDOW, mid, y0, x1, y1, mid + (x1 - mid) / 2, cy, Math.min(0.8, (x1 - mid) / 2 - 0.16), 0.66, wst, y1);
          S.balconies.push({ side, x0: x0 + 0.1, x1: x1 - 0.1, y: y0, z: 0, d: S.balcD ||= r.range(0.95, 1.25), f, seed: r() });
        } else S.cells.push({ side, blank: true, x0, y0, x1, y1, seed: r(), ledge: y1 });
      }
    }
    S.pil.push({ side, nb, cw, ww });
  }
  S.band = style === 'ribbon' || (style !== 'glass' && r.chance(0.5)); // continuous sun-shade slab over each floor's windows
  S.fins = style === 'ribbon' ? r.chance(0.6) : style === 'glass' ? true : r.chance(0.3);
  S.rail = r.weighted({ cage: 4, bars: 3, solid: 2.4 }); S.pattern = r.pick([CUT.BARS, CUT.DIAMOND, CUT.FAN, CUT.BARS2, CUT.MESH]);
  S.railCol = col(r.pick(['#2f2c2a', '#dcd9ce', '#2e5a48', '#6a3a28', '#4a6a88']));
  // ---- roof
  const roofY = H; S.roof = { y: roofY, parapet: S.bare ? 0 : r.range(0.75, 1.05), stubs: S.bare > 0 || r.chance(0.42), tanks: [], cells: [] };
  if (floors > 1 || r.chance(0.4)) {
    const w = r.range(2.6, 3.6), d = r.range(3.2, 4.6), sx = r.chance(0.5) ? 1 : -1, x = sx * Math.max(0, hx - w / 2 - r.range(0, 1.4)), z = r.range(-hz + d / 2, Math.max(-hz + d / 2, hz * 0.2 - d / 2));
    S.roof.stair = { x, z, w: Math.min(w, W * 0.6), d: Math.min(d, D * 0.5), h: 2.5, sx };
    const n = r.int(1, floors > 3 ? 3 : 2);
    for (let i = 0; i < n; i++) S.roof.tanks.push({ x: x + (i - (n - 1) / 2) * 1.5, z: z + r.range(-0.5, 0.5), y: roofY + 2.5, kind: r.chance(0.72) ? 'plastic' : 'steel', s: r.range(0.85, 1.15) });
  } else S.roof.tanks.push({ x: r.range(-hx * 0.5, hx * 0.5), z: -hz * 0.4, y: roofY, kind: 'plastic', s: 1 });
  if (!inner && major && W > 13 && floors >= 4 && r.chance(0.6)) S.roof.board = { art: r.int(0, 5), w: Math.min(W - 1.5, 12), x: 0 };
  else if (!inner && !major && floors >= 3 && r.chance(0.10)) S.roof.board = { art: r.int(0, 5), w: Math.min(W - 1, 9), x: 0 };
  if (floors >= 5 && !S.roof.board && r.chance(0.22)) S.roof.mast = { x: -hx * 0.45, z: 0, h: r.range(11, 16) };
  // ---- bigger signs on the front
  if (style === 'glass' && W > 12) S.signs.push({ wide: r.int(0, 2), x: 0, y: gh + 0.10, w: Math.min(W * 0.72, 11), glow: 1.7 });
  const free = floors - 1 - S.bare;
  if (!inner && style !== 'plain') {
    const n = Math.min(free, r.int(0, major ? 3 : 2));
    for (let i = 0; i < n; i++) { const w = r.range(2.8, Math.min(4.6, W * 0.45)), f = 1 + Math.floor(r() * free); S.signs.push({ shop: r.chance(0.7) ? r.int(34, SHOP_COUNT - 1) : r.int(0, SHOP_COUNT - 1), x: r.range(-hx + w / 2 + 0.2, hx - w / 2 - 0.2), y: gh + (f - 1) * fh + r.range(-0.12, 0.12), w, glow: r.chance(0.35) ? 1.3 : 0.15, out: S.balconies.some((q) => q.side === 0) ? S.balcD + 0.06 : 0.12 }); }
    if (free > 0) for (let i = 0; i < (major ? 1 : 2); i++) if (r.chance(major ? 0.75 : 0.6 - i * 0.25)) S.signs.push({ blade: r.int(0, 6), x: (r.chance(0.5) ? 1 : -1) * (i ? r.range(0, hx * 0.5) : hx - 0.35), y: gh + r.range(0.2, 0.6), h: r.range(1.8, 2.9), glow: r.chance(0.5) ? 1.8 : 0.2 });
  }
  if (S.bare && !inner && r.chance(0.75)) S.scaffold = true;
  return S;
}

const sideFrame = (b, S, side) => b.push(xf(0, 0, 0, RY[side]));
const face = (S, side) => (side % 2 ? S.hx : S.hz);
const width = (S, side) => (side % 2 ? S.D : S.W);

/** Walls, ledges, balconies' concrete, main signs, roof line. */
export function shell(b, S) {
  const { lot, paint, trim, H, gh, fh, hx, hz } = S;
  b.push(xf(lot.x, S.base, lot.z, lot.rot));
  const raw = shade(CONC, 0.95), u0 = S.tone * 40;
  for (let side = 0; side < 4; side++) {
    sideFrame(b, S, side);
    const z = face(S, side), ww = width(S, side);
    for (const c of S.cells) {
      if (c.side !== side) continue;
      if (c.brick) b.fquad(K.BRICK, [c.x0, c.y0, z - 0.06], [c.x1, c.y0, z - 0.06], [c.x1, c.y1, z - 0.06], [c.x0, c.y1, z - 0.06], col('#94604a'), [c.x0, c.y0, c.x1, c.y1], 1, c.seed);
      else if (c.hole) b.cell(K.OPENING, c.x0, c.y0, c.x1, c.y1, z - (c.big ? 0.10 : 0.045), (c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.x1 - c.x0) / 2, (c.y1 - c.y0) / 2, c.seed, 0, raw);
      else if (c.blank) b.blank(c.x0, c.y0, c.x1, c.y1, z, paint, S.tone, c.ledge, u0 + side * 17);
      else b.cell(c.kind, c.x0, c.y0, c.x1, c.y1, z, c.cx, c.cy, c.hw, c.hh, c.seed, c.st, S.style === 'glass' && c.kind === K.GLASS ? mixc(trim, '#c4c8c8', 0.55) : paint, c.ledge, u0 + side * 17);
    }
    if (S.open[side]) {
      // Concrete frame of the unfinished floors.
      if (S.bare) {
        const y0 = H - S.bare * fh, p = S.pil.find((q) => q.side === side);
        for (let f = 0; f < S.bare; f++) b.fbx(K.CONCRETE, -ww / 2, y0 + (f + 1) * fh - 0.32, z - 0.28, ww / 2, y0 + (f + 1) * fh, z, raw, 'Zy', 0.3);
        if (p) for (let i = 0; i <= p.nb; i++) { const x = clamp(-ww / 2 + i * p.cw, -ww / 2 + 0.13, ww / 2 - 0.13); b.fbx(K.CONCRETE, x - 0.13, y0, z - 0.28, x + 0.13, H - 0.3, z, raw, 'xXZ', 1); }
      }
      const top = S.floors - S.bare;
      const front = side === 0 || S.street[side];
      b.trim(() => { for (let f = 1; f < top; f++) { // floor lines, or a continuous sun-shade
        const y = gh + (f - 1) * fh;
        if (front) b.fbx(K.PLAIN, -ww / 2, y - 0.09, z, ww / 2, y + 0.09, z + 0.09, trim, 'ZYy', 0.05, S.tone);
        if (S.band && front) { const sy = y + 2.40; b.fbx(K.CONCRETE, -ww / 2, sy, z, ww / 2, sy + 0.08, z + 0.52, mixc(paint, CONC, 0.4), 'xXZYy', 0.2, S.tone); }
      } });
      if (front && S.fins) b.trim(() => { const p = S.pil.find((q) => q.side === side); for (let i = 0; i <= p.nb; i++) { const x = clamp(-ww / 2 + i * p.cw, -ww / 2 + 0.14, ww / 2 - 0.14); b.fbx(K.PLAIN, x - 0.14, i === 0 || i === p.nb ? 0 : gh, z, x + 0.14, gh + (top - 1) * fh, z + (S.style === 'ribbon' ? 0.5 : 0.16), S.style === 'glass' ? shade(trim, 0.9) : trim, 'xXZ', 1.5, S.tone); } });
    }
    b.pop();
  }
  // Balconies: slab, low solid wall. The ironwork comes with the street detail.
  for (const q of S.balconies) {
    sideFrame(b, S, q.side); const z = face(S, q.side), h = S.rail === 'solid' ? 0.92 : S.rail === 'cage' ? 0.42 : 0.16;
    b.fbx(K.CONCRETE, q.x0, q.y - 0.12, z, q.x1, q.y, z + q.d, mixc(paint, CONC, 0.5), 'y', 0.2); b.trim(() => b.fbx(K.CONCRETE, q.x0, q.y - 0.12, z, q.x1, q.y, z + q.d, mixc(paint, CONC, 0.5), 'xXY', 0.2));
    b.fbx(K.PLAIN, q.x0, q.y - 0.12, z + q.d - 0.09, q.x1, q.y + h, z + q.d, S.rail === 'solid' ? paint : trim, 'Z', h, S.tone); b.trim(() => b.fbx(K.PLAIN, q.x0, q.y - 0.12, z + q.d - 0.09, q.x1, q.y + h, z + q.d, S.rail === 'solid' ? paint : trim, 'zY', h, S.tone));
    b.trim(() => { b.fbx(K.PLAIN, q.x0, q.y - 0.02, z, q.x0 + 0.08, q.y + h, z + q.d - 0.09, paint, 'xXY', h, S.tone); b.fbx(K.PLAIN, q.x1 - 0.08, q.y - 0.02, z, q.x1, q.y + h, z + q.d - 0.09, paint, 'xXY', h, S.tone); });
    b.pop();
  }
  // Shop signboards.
  for (const q of S.shops) {
    sideFrame(b, S, q.side); const z = face(S, q.side), y0 = 2.72, y1 = S.gh - 0.10, zo = 0.24, m = (q.x0 + q.x1) / 2, w = (q.x1 - q.x0) / 2 - 0.05, t = q.tilt * w;
    b.trim(() => b.fbx(K.CONCRETE, m - w, y0 - 0.02, z, m + w, y1 + 0.02, z + zo - 0.012, shade(CONC, 0.55), 'xXyY', 1));
    b.sign(b.M.atlases.shop(q.idx), [m - w, y0 - t, z + zo], [m + w, y0 + t, z + zo], [m + w, y1 + t, z + zo], [m - w, y1 - t, z + zo], { glow: q.glow, seed: q.flick });
    b.pop();
  }
  for (const q of S.signs) {
    if (q.blade !== undefined) {
      const w = q.h * 0.25, z0 = hz + 0.12 + (S.balconies.length ? S.balcD * 0.55 : 0), z1 = z0 + w, rect = b.M.atlases.vert(q.blade), o = { glow: q.glow, turn: 1 };
      b.sign(rect, [q.x + 0.05, q.y, z1], [q.x + 0.05, q.y, z0], [q.x + 0.05, q.y + q.h, z0], [q.x + 0.05, q.y + q.h, z1], o); b.sign(rect, [q.x - 0.05, q.y, z0], [q.x - 0.05, q.y, z1], [q.x - 0.05, q.y + q.h, z1], [q.x - 0.05, q.y + q.h, z0], o);
      b.fbx(K.CONCRETE, q.x - 0.049, q.y - 0.02, z0, q.x + 0.049, q.y + q.h + 0.02, z1 + 0.02, shade(CONC, 0.5), 'ZyY', 1);
    } else {
      const wide = q.wide !== undefined, h = q.w / (wide ? 8 : 4), z = hz + (wide ? 0.42 : q.out), y = q.y - h / 2 + (wide ? 0.2 : 0);
      b.fbx(K.CONCRETE, q.x - q.w / 2, y, hz, q.x + q.w / 2, y + h, z - 0.012, shade(CONC, 0.55), 'xXyY', 1);
      b.sign(wide ? b.M.atlases.wide(q.wide) : b.M.atlases.shop(q.shop), [q.x - q.w / 2, y, z], [q.x + q.w / 2, y, z], [q.x + q.w / 2, y + h, z], [q.x - q.w / 2, y + h, z], { glow: q.glow });
    }
  }
  roof(b, S);
  // The shadow comes from a few plain boxes.
  b.caster(() => {
    b.fbx(K.PLAIN, -hx, -1.4, -hz, hx, H + S.roof.parapet, hz, paint, 'xXzZY');
    for (const q of S.balconies) { sideFrame(b, S, q.side); const z = face(S, q.side); b.fbx(K.PLAIN, q.x0, q.y - 0.12, z, q.x1, q.y + (S.rail === 'solid' ? 0.92 : 0.1), z + q.d, paint, 'xXZYy'); b.pop(); }
    if (S.band) for (let f = 1; f < S.floors - S.bare; f++) { const y = gh + (f - 1) * fh + 2.4; b.fbx(K.PLAIN, -hx, y, hz, hx, y + 0.08, hz + 0.52, paint, 'xXZYy'); }
    const st = S.roof.stair; if (st) b.fbx(K.PLAIN, st.x - st.w / 2 - 0.2, H, st.z - st.d / 2 - 0.2, st.x + st.w / 2 + 0.2, H + st.h + 0.14, st.z + st.d / 2 + 0.2, paint, 'xXzZY');
    for (const t of S.roof.tanks) b.fbx(K.PLAIN, t.x - 0.55, t.y, t.z - 0.55, t.x + 0.55, t.y + 1.7, t.z + 0.55, paint, 'xXzZY');
  });
  b.pop();
}

/** Parapet, stair head, tanks, column stubs, hoardings and masts: the skyline. */
function roof(b, S) {
  const { hx, hz, paint, trim, r: _r } = S, R = S.roof, y = R.y, p = R.parapet, t = 0.13, W = S.W, raw = shade(CONC, 0.9);
  void _r;
  b.fquad(K.ROOF, [-hx, y, hz], [hx, y, hz], [hx, y, -hz], [-hx, y, -hz], shade(CONC, 0.85));
  if (p) for (let side = 0; side < 4; side++) {
    sideFrame(b, S, side); const z = face(S, side), w = width(S, side) / 2;
    b.fbx(K.PLAIN, -w, y, z - t, w, y + p, z, paint, 'Z', p, S.tone); b.trim(() => b.fbx(K.PLAIN, -w, y, z - t, w, y + p, z, paint, 'z', p, S.tone)); b.fbx(K.CONCRETE, -w, y + p, z - t - 0.04, w, y + p + 0.07, z + 0.06, mixc(trim, CONC, 0.5), S.open[side] ? 'ZY' : 'Y', 0.1);
    b.pop();
  }
  if (R.stubs) b.trim(() => { const n = Math.max(1, Math.round(W / 4)); for (let i = 0; i <= n; i++) for (const z of [hz - 0.2, -hz + 0.2]) { const x = clamp(-hx + (i * W) / n, -hx + 0.18, hx - 0.18), h = p + (S.bare ? 0.9 : 0.55); b.fbx(K.CONCRETE, x - 0.15, y, z - 0.15, x + 0.15, y + h, z + 0.15, raw, 'xXzZY', 0.6); } });
  const st = R.stair;
  if (st) {
    const wall = S.bare ? raw : paint;
    b.push(xf(st.x, y, st.z));
    for (let k = 0; k < 4; k++) { b.push(xf(0, 0, 0, RY[k])); const w = (k % 2 ? st.d : st.w) / 2, z = (k % 2 ? st.w : st.d) / 2; if (k === 0) b.cell(K.DOOR, -w, 0, w, st.h, z, 0, 1.03, 0.45, 1.03, S.tone, 0, wall); else b.blank(-w, 0, w, st.h, z, wall, S.tone, st.h); b.pop(); }
    b.fbx(K.ROOF, -st.w / 2 - 0.25, st.h, -st.d / 2 - 0.25, st.w / 2 + 0.25, st.h + 0.14, st.d / 2 + 0.25, raw, 'xXzZYy', 0.1);
    b.pop();
  }
  for (const q of R.tanks) {
    const s = q.s, c = q.kind === 'plastic' ? col('#26282a') : col('#b4b9bb'), Y = q.y + 0.42; b.fkind(K.CONCRETE, (m) => b.cyl(m, 0.58 * s, 0.58 * s, 1.05 * s, 8, xf(q.x, Y + 0.525 * s, q.z), c, false));
    b.trim(() => { b.fbx(K.CONCRETE, q.x - 0.6 * s, q.y, q.z - 0.6 * s, q.x + 0.6 * s, q.y + 0.42, q.z + 0.6 * s, raw, 'xXzZ', 0.4); b.fkind(K.CONCRETE, (m) => b.cyl(m, 0.58 * s, 0.1 * s, 0.28 * s, 8, xf(q.x, Y + 1.19 * s, q.z), c, false)); });
  }
  if (R.board) {
    const w = R.board.w, h = w * 0.39, z = hz - 0.5, y0 = y + p + 0.9, rect = b.M.atlases.board(R.board.art);
    b.sign(rect, [-w / 2, y0, z + 0.06], [w / 2, y0, z + 0.06], [w / 2, y0 + h, z + 0.06], [-w / 2, y0 + h, z + 0.06], { layer: 1, glow: 0.55 });
    b.fbx(K.CONCRETE, -w / 2, y0, z, w / 2, y0 + h, z + 0.05, col('#4a4844'), 'xXzyY', 1);
    const n = Math.round(w / 2.4); for (let i = 0; i <= n; i++) { const x = -w / 2 + 0.1 + (i * (w - 0.2)) / n; b.fbx(K.CONCRETE, x - 0.05, y, z - 0.1, x + 0.05, y0 + h, z, RUST, 'xXz', 2); b.fkind(K.CONCRETE, (m) => { b.bar(m, [x, y + 0.05, z - 2.1], [x, y0 + h * 0.8, z - 0.08], 0.04, 4, RUST); }); }
  }
  if (R.mast) {
    const { x, z, h } = R.mast, Y = y; const legs = [[0, 0.7], [0.61, -0.35], [-0.61, -0.35]];
    b.fkind(K.CONCRETE, (m) => {
      const N = Math.round(h / 1.6);
      for (let i = 0; i < N; i++) { const y0 = Y + (i * h) / N, y1 = Y + ((i + 1) * h) / N, k0 = 1 - (i / N) * 0.62, k1 = 1 - ((i + 1) / N) * 0.62, c = i % 2 ? col('#cfcabd') : col('#a8281e'); for (let j = 0; j < 3; j++) { const a = legs[j], n = legs[(j + 1) % 3]; b.bar(m, [x + a[0] * k0, y0, z + a[1] * k0], [x + a[0] * k1, y1, z + a[1] * k1], 0.055, 4, c); b.bar(m, [x + a[0] * k0, y0, z + a[1] * k0], [x + n[0] * k1, y1, z + n[1] * k1], 0.03, 3, c); } }
      for (const a of [0, 2.1, 4.2]) b.box(m, 0.28, 1.5, 0.14, xf(x + Math.sin(a) * 0.62, Y + h - 1.1, z + Math.cos(a) * 0.62, a), col('#d6d4cc')); b.cyl(m, 0.34, 0.34, 0.2, 10, xf(x + 0.5, Y + h - 3, z + 0.3, 0, Math.PI / 2), col('#d6d4cc'));
    });
    b.lit(9, (m) => b.box(m, 0.16, 0.2, 0.16, xf(x, Y + h + 0.1, z), col('#ff2a1a')), { seed: 3.3 });
  }
}

// ------------------------------------------------------------------ street-level detail
const tile = (b, id, x0, y0, x1, y1, z, color, step) => { const n = Math.max(1, Math.round((x1 - x0) / step)), w = (x1 - x0) / n, uv = cutUV(id); for (let i = 0; i < n; i++) b.quad(b.M.cut, [x0 + i * w, y0, z], [x0 + (i + 1) * w, y0, z], [x0 + (i + 1) * w, y1, z], [x0 + i * w, y1, z], color, uv); };

/** Washing on a line from (x0,y,z) to (x1,y,z). */
export function laundry(b, x0, x1, y, z, r) {
  let x = x0 + 0.12;
  b.lit(0, (m) => b.bar(m, [x0, y, z], [x1, y, z], 0.008, 3, WHITE));
  while (x < x1 - 0.3) {
    const c = shade(r.pick(CLOTH), r.range(0.75, 1.1)), k = r(), w = k < 0.35 ? r.range(0.7, 1.1) : r.range(0.4, 0.55); if (x + w > x1) break;
    const h = k < 0.35 ? r.range(0.9, 1.5) : k < 0.7 ? 0.68 : r.range(0.4, 0.6), wv = r.range(0.05, 0.12);
    const o = { color: c, wave: [wv, wv * 1.1, 0, 0] }, W = b.M.white, rect = [W[0], W[1], W[0], W[1]];
    if (k >= 0.35 && k < 0.7) { b.sign(rect, [x + 0.1, y - h, z], [x + w - 0.1, y - h, z], [x + w - 0.1, y, z], [x + 0.1, y, z], o); b.sign(rect, [x - 0.05, y - 0.34, z], [x + 0.1, y - 0.26, z], [x + 0.1, y, z], [x + 0.04, y - 0.04, z], o); b.sign(rect, [x + w - 0.1, y - 0.26, z], [x + w + 0.05, y - 0.34, z], [x + w - 0.04, y - 0.04, z], [x + w - 0.1, y, z], o); }
    else { b.sign(rect, [x, y - h, z], [x + w, y - h, z], [x + w, y, z], [x, y, z], o); if (r.chance(0.5)) b.sign(rect, [x, y - h, z + 0.006], [x + w, y - h, z + 0.006], [x + w, y - h + 0.14, z + 0.006], [x, y - h + 0.14, z + 0.006], { color: r.pick(CLOTH), wave: [wv, wv * 1.1, wv, wv] }); }
    x += w + r.range(0.04, 0.3);
  }
}

export function plant(b, x, y, z, s, r, pot = true) {
  if (pot) b.cyl(b.M.paint, 0.11 * s, 0.15 * s, 0.24 * s, 8, xf(x, y + 0.12 * s, z), col(r.chance(0.6) ? '#9a5638' : '#8a8a84'));
  const id = r.pick([CUT.GRASS, CUT.LEAF2, CUT.FLOWER, CUT.BROAD]), uv = cutUV(id), h = 0.62 * s, w = 0.34 * s, y0 = y + (pot ? 0.2 * s : 0), a = r() * 3, c = shade([1, 1, 1], r.range(0.75, 1.05));
  for (let k = 0; k < 2; k++) { const dx = Math.cos(a + k * 1.57) * w, dz = Math.sin(a + k * 1.57) * w; b.quad(b.M.cut, [x - dx, y0, z - dz], [x + dx, y0, z + dz], [x + dx, y0 + h, z + dz], [x - dx, y0 + h, z - dz], c, uv); }
}

function cooler(b, x, y, z, r) {
  const c = shade(WHITE, r.range(0.72, 0.95)), w = 0.42, h = 0.29;
  b.bx(b.M.paint, x - w, y - h, z + 0.12, x + w, y + h, z + 0.44, c, 'xXYyZ');
  b.quad(b.M.cut, [x - w * 0.95, y - h * 0.94, z + 0.446], [x + w * 0.35, y - h * 0.94, z + 0.446], [x + w * 0.35, y + h * 0.94, z + 0.446], [x - w * 0.95, y + h * 0.94, z + 0.446], c, cutUV(CUT.ACFAN));
  b.trim(() => { for (const s of [-1, 1]) b.bx(b.M.paint, x + s * 0.3 - 0.02, y - h - 0.04, z, x + s * 0.3 + 0.02, y - h, z + 0.46, RUST, 'xXyZ'); });
  b.bar(b.M.paint, [x + w * 0.8, y - h, z + 0.16], [x + w * 0.95, y - h - r.range(0.5, 1.6), z + 0.04], 0.012, 3, col('#c8c4b8'));
}

/** Goods stood out on the pavement in front of an open shop. type as in shopType(). */
function goods(b, type, x0, x1, z, y, r) {
  const P = b.M.paint, w = x1 - x0;
  if (type === 0) { // crates of fruit and vegetables, packets on strings
    const n = Math.min(3, Math.floor(w / 0.75)); for (let i = 0; i < n; i++) { const x = x0 + 0.4 + i * 0.78, c = col(r.pick(['#c9541c', '#d9a21c', '#6f9a2c', '#a8281e', '#8a9a3a', '#d8b86a'])); b.bx(P, x - 0.34, y, z + 0.1, x + 0.34, y + 0.42, z + 0.62, shade(WOOD, r.range(0.8, 1.2)), 'xXZY'); for (let j = 0; j < 10; j++) b.box(P, 0.13, 0.12, 0.13, xf(x - 0.26 + (j % 5) * 0.13, y + 0.47 + (j % 3 === 0 ? 0.05 : 0), z + 0.22 + Math.floor(j / 5) * 0.2, j, 0.6, j * 0.7), shade(c, r.range(0.7, 1.15)), 'xXzZY'); }
    for (let i = 0; i < 5; i++) { const x = x0 + 0.2 + (i * (w - 0.4)) / 4; for (let k = 0; k < 4; k++) b.bx(P, x - 0.06, 2.42 - k * 0.19, z + 0.16, x + 0.06, 2.58 - k * 0.19, z + 0.19, shade(r.pick(CLOTH), 1.1), 'Zz'); }
  } else if (type === 1) { // clothes on hangers along the lintel
    const n = Math.floor(w / 0.34); for (let i = 0; i < n; i++) { if (r.chance(0.18)) continue; const x = x0 + 0.17 + i * 0.34, W = b.M.white, h = r.range(0.8, 1.35), c = shade(r.pick(CLOTH), r.range(0.8, 1.15)), wv = 0.035; b.sign([W[0], W[1], W[0], W[1]], [x - 0.17, 2.55 - h, z + 0.18], [x + 0.17, 2.55 - h, z + 0.22], [x + 0.13, 2.55, z + 0.2], [x - 0.13, 2.55, z + 0.18], { color: c, wave: [wv, wv, 0, 0] }); }
    b.bx(P, x0 + 0.2, y, z + 0.15, x0 + 0.62, y + 0.8, z + 0.55, shade(WOOD, 1.1), 'xXZY');
  } else if (type === 3) { // eating house: clay stove, pots, glass case of sweets
    const x = x0 + 0.5; b.bx(P, x - 0.45, y, z + 0.1, x + 0.55, y + 0.72, z + 0.75, col('#8a5a40'), 'xXZY'); for (const [dx, s] of [[-0.18, 0.22], [0.28, 0.17]]) { b.cyl(P, s * 0.85, s, s * 1.2, 10, xf(x + dx, y + 0.72 + s * 0.6, z + 0.4), col('#6c6a66')); b.cyl(P, s * 1.04, s * 0.4, 0.05, 10, xf(x + dx, y + 0.75 + s * 1.2, z + 0.4), col('#9a9a96')); }
    if (w > 2) { const q = x1 - 0.55; b.bx(P, q - 0.45, y, z + 0.1, q + 0.45, y + 0.75, z + 0.55, col('#7a2a22'), 'xXZ'); b.bx(P, q - 0.45, y + 0.75, z + 0.1, q + 0.45, y + 1.2, z + 0.55, col('#c8cfc8'), 'xXZY'); for (let i = 0; i < 6; i++) b.box(P, 0.12, 0.06, 0.12, xf(q - 0.34 + i * 0.135, y + 0.98, z + 0.56), r.pick([col('#e8d8b0'), col('#c87a2c'), col('#efe8d8')]), 'ZY'); }
  } else if (type === 4) { // hardware: tyres, buckets, drums, rods
    const n = r.int(2, 4); for (let i = 0; i < n; i++) b.cyl(P, 0.30, 0.30, 0.13, 12, xf(x0 + 0.42, y + 0.07 + i * 0.135, z + 0.45, i), col('#1d1c1b')); for (let i = 0; i < r.int(2, 5); i++) b.cyl(P, 0.13, 0.17, 0.3, 9, xf(x0 + 1.0 + i * 0.1, y + 0.16 + i * 0.09, z + 0.4), shade(r.pick(CLOTH), 1.1)); if (w > 1.9) { const c = shade(r.pick(CLOTH), 0.9); b.cyl(P, 0.29, 0.29, 0.86, 12, xf(x1 - 0.4, y + 0.43, z + 0.45), c); b.cyl(P, 0.305, 0.305, 0.04, 12, xf(x1 - 0.4, y + 0.3, z + 0.45), c); b.cyl(P, 0.305, 0.305, 0.04, 12, xf(x1 - 0.4, y + 0.6, z + 0.45), c); }
  } else if (type === 5) { // stacks of plastic chairs, boxes, toys
    for (let i = 0; i < 5; i++) b.box(P, r.range(0.3, 0.5), 0.26, r.range(0.28, 0.4), xf(x0 + 0.35 + r() * 0.12, y + 0.13 + i * 0.262, z + 0.4, r.range(-0.2, 0.2)), mixc('#a67c4e', r.pick(CLOTH), r.chance(0.4) ? 0.6 : 0), 'xXzZY'); if (w > 1.8) for (let i = 0; i < 4; i++) b.cyl(P, 0.16, 0.13, 0.3, 8, xf(x1 - 0.4, y + 0.2 + i * 0.1, z + 0.4), shade(r.pick(CLOTH), 1.1), true);
  } else { b.bx(P, x0 + 0.2, y, z + 0.12, x0 + 0.95, y + 0.85, z + 0.5, col('#8f9698'), 'xXZY'); b.bx(P, x0 + 0.24, y + 0.3, z + 0.505, x0 + 0.91, y + 0.8, z + 0.51, col('#31414a'), 'Z'); }
}

/** Everything else on one building. near: 0..1 share of the optional clutter to include. */
export function detail(b, S, near, drop) {
  const { lot, hx, hz, gh, fh, H, paint, trim } = S, r = makeRng(lot.seed ^ 0x7a11), M = b.M, P = M.paint;
  b.push(xf(lot.x, S.base, lot.z, lot.rot));
  for (const q of S.shades) {
    if (S.band && (q.side === 0 || S.street[q.side])) { if (q.win && r.chance(0.16 * near)) { sideFrame(b, S, q.side); cooler(b, q.x + r.range(-0.2, 0.2), q.wy - 0.42, face(S, q.side), r); b.pop(); } continue; }
    sideFrame(b, S, q.side); const z = face(S, q.side), c = mixc(paint, CONC, 0.45);
    b.fbx(K.CONCRETE, q.x - q.w / 2, q.y, z, q.x + q.w / 2, q.y + 0.07, z + 0.46, c, 'xXYyZ', 0.1, S.tone);
    if (q.win) {
      if (r.chance(0.2 * near)) cooler(b, q.x + (r.chance(0.5) ? 0 : q.w * 0.3), q.wy - 0.42, z, r);
      else if (r.chance(0.14 * near)) laundry(b, q.x - q.w / 2, q.x + q.w / 2, q.wy + 0.1, z + 0.14, r);
    }
    b.pop();
  }
  for (const q of S.balconies) {
    sideFrame(b, S, q.side); const z = face(S, q.side), zo = z + q.d - 0.045, y = q.y, c = S.railCol;
    if (S.rail === 'cage') {
      const y0 = y + 0.42, y1 = y + fh - 0.42; tile(b, S.pattern, q.x0, y0, q.x1, y1, zo, c, 1.1);
      for (const x of [q.x0 + 0.04, q.x1 - 0.04]) b.quad(M.cut, [x, y0, z], [x, y0, zo], [x, y1, zo], [x, y1, z], c, cutUV(S.pattern));
      b.fbx(K.PLAIN, q.x0, y1, z, q.x1, y + fh - 0.12, z + q.d, paint, 'ZxXy', 0.2, S.tone);
    } else if (S.rail === 'bars') { tile(b, S.pattern === CUT.FAN ? CUT.FAN : CUT.BARS, q.x0, y + 0.16, q.x1, y + 1.02, zo, c, 0.9); for (const x of [q.x0 + 0.04, q.x1 - 0.04]) b.quad(M.cut, [x, y + 0.16, z], [x, y + 0.16, zo], [x, y + 1.02, zo], [x, y + 1.02, z], c, cutUV(CUT.BARS)); b.bar(P, [q.x0, y + 1.03, zo], [q.x1, y + 1.03, zo], 0.028, 5, c); }
    else b.bar(P, [q.x0, y + 1.02, zo], [q.x1, y + 1.02, zo], 0.022, 5, STEEL);
    const e = makeRng(q.seed * 1e6);
    if (e.chance(0.52 * near)) laundry(b, q.x0 + 0.1, q.x1 - 0.1, y + (S.rail === 'cage' ? 1.95 : 2.0), zo - (S.rail === 'cage' ? 0.14 : -0.05), e);
    else if (e.chance(0.3 * near) && S.rail !== 'cage') { const W = M.white, w = e.range(0.8, 1.6), x = e.range(q.x0 + 0.1, q.x1 - w - 0.1), cl = shade(e.pick(CLOTH), 1), ty = y + (S.rail === 'solid' ? 0.94 : 1.06); b.sign([W[0], W[1], W[0], W[1]], [x, ty - e.range(0.7, 1.1), zo + 0.07], [x + w, ty - e.range(0.7, 1.1), zo + 0.07], [x + w, ty, zo + 0.05], [x, ty, zo + 0.05], { color: cl, wave: [0.07, 0.07, 0, 0] }); }
    if (e.chance(0.42 * near)) for (let i = 0; i < e.int(1, 4); i++) plant(b, e.range(q.x0 + 0.2, q.x1 - 0.2), S.rail === 'solid' ? y + 0.92 : y, zo - (S.rail === 'solid' ? 0 : 0.2), S.rail === 'solid' ? 0.7 : 1, e);
    if (e.chance(0.12 * near)) cooler(b, q.x1 - 0.55, y + 2.1, z, e);
    b.pop();
  }
  // Rain and soil pipes, never quite straight.
  for (let i = 0; i < 1 + S.floors / 3; i++) {
    const side = r.pick(S.open[1] ? [0, 1, 2] : S.open[3] ? [0, 2, 3] : [0, 2]), ww = width(S, side) / 2, x = side === 0 ? (r.chance(0.5) ? 1 : -1) * (ww - r.range(0.05, 0.16)) : r.range(-ww + 0.4, ww - 0.4), z = face(S, side) + (side === 0 && S.fins ? 0.24 : 0.08), c = r.pick([col('#a9aba6'), col('#cfcbbd'), col('#7d5a44'), col('#5f6468')]);
    if (side === 0 && S.balconies.length) continue;
    sideFrame(b, S, side); const k = r.range(1.5, 3); b.bar(P, [x, k, z], [x + r.range(-0.03, 0.03), H - S.bare * fh - 0.2, z], 0.052, 5, c); b.bar(P, [x, k, z], [x + r.range(-0.18, 0.18), -0.2, z + 0.02], 0.052, 5, c); b.trim(() => b.bar(P, [x, k - 0.06, z], [x, k + 0.06, z], 0.07, 5, shade(c, 0.8))); b.pop();
  }
  // Shop fronts.
  for (const q of S.shops) {
    sideFrame(b, S, q.side); const z = face(S, q.side), e = makeRng(q.seed * 1e6), yG = -drop(S, q.side, (q.x0 + q.x1) / 2);
    b.fbx(K.CONCRETE, q.x0 + 0.05, yG - 0.4, z, q.x1 - 0.05, -0.02, z + 0.34, shade(CONC, 0.8), 'xXZY', 0.2); // step
    if (yG < -0.24) b.fbx(K.CONCRETE, q.x0 + 0.4, yG - 0.4, z + 0.34, q.x1 - 0.4, yG * 0.5, z + 0.66, shade(CONC, 0.75), 'xXZY', 0.2);
    if (q.tube) { const m = (q.x0 + q.x1) / 2; b.lit(6, (k) => b.box(k, 1.15, 0.035, 0.035, xf(m, 2.66, z + 0.22), col('#e6f4ff'))); b.bx(P, m - 0.62, 2.68, z + 0.19, m + 0.62, 2.715, z + 0.25, WHITE, 'xXZy'); }
    if (q.awning) {
      const c = shade(e.pick([col('#2a5a96'), col('#2c7a4a'), col('#c8622a'), col('#8a8f92'), col('#b8942e')]), e.range(0.75, 1)), W = M.white, rect = [W[0], W[1], W[0], W[1]], d = e.range(1.0, 1.45), y0 = 2.68, y1 = 2.68 - e.range(0.25, 0.42), m = (q.x0 + q.x1) / 2, sg = 0.09;
      b.sign(rect, [q.x0, y1, z + d], [m, y1 - sg, z + d], [m, y0 - sg * 0.5, z + 0.25], [q.x0, y0, z + 0.25], { color: c, wave: [0.03, 0.05, 0, 0] }); b.sign(rect, [m, y1 - sg, z + d], [q.x1, y1, z + d], [q.x1, y0, z + 0.25], [m, y0 - sg * 0.5, z + 0.25], { color: c, wave: [0.05, 0.03, 0, 0] }); b.sign(rect, [q.x0, y1 - 0.18, z + d], [q.x1, y1 - 0.2, z + d], [q.x1, y1, z + d], [q.x0, y1, z + d], { color: shade(c, 0.85), wave: [0.06, 0.06, 0.03, 0.03] });
      for (const x of [q.x0 + 0.06, q.x1 - 0.06]) b.bar(P, [x, y0 - 0.55, z + 0.02], [x, y1 - 0.02, z + d], 0.02, 5, BAMB); b.bar(P, [q.x0, y1 - 0.02, z + d], [q.x1, y1 - 0.02, z + d], 0.024, 5, BAMB);
    }
    if (q.open && q.goods && near > 0.3) b.trim(() => goods(b, q.type, q.x0 + 0.15, q.x1 - 0.15, z + 0.30, yG, e));
    if (!q.open || e.chance(0.3)) { const n = e.int(1, 5); for (let i = 0; i < n; i++) { const side2 = e.chance(0.5), x = q.open ? (side2 ? q.x1 - 0.12 : q.x0 + 0.12) : e.range(q.x0 + 0.4, q.x1 - 0.4), y = e.range(0.8, 1.9), w = q.open ? 0.11 : 0.17, zz = z + (q.open ? 0.01 : -0.085), a = e.range(-0.03, 0.03); b.sign(M.atlases.poster(e.int(0, 7)), [x - w, y - w * 1.3 - a, zz], [x + w, y - w * 1.3 + a, zz], [x + w, y + w * 1.3 + a, zz], [x - w, y + w * 1.3 - a, zz], { layer: 1 }); } }
    b.pop();
  }
  // Posters over the blind side walls that face a lane.
  for (const side of [1, 3]) if (S.open[side] && !S.street[side] && r.chance(0.6 * near)) { sideFrame(b, S, side); const z = face(S, side) + 0.012, n = r.int(4, 12), xs = r.range(-S.D / 2 + 1, 0), pid = r.int(0, 7), same = r.chance(0.6); for (let i = 0; i < n; i++) { const x = xs + (i % 6) * 0.44, y = 1.0 + Math.floor(i / 6) * 0.62 + r.range(-0.05, 0.05), a = r.range(-0.03, 0.03); if (r.chance(0.12)) continue; b.sign(M.atlases.poster(same ? pid : r.int(0, 7)), [x - 0.2, y - 0.27 - a, z], [x + 0.2, y - 0.27 + a, z], [x + 0.2, y + 0.27 + a, z], [x - 0.2, y + 0.27 - a, z], { layer: 1 }); } b.pop(); }
  if (S.gate) { const m = S.gate.x; b.fbx(K.CONCRETE, m - 1.1, -0.9, hz, m + 1.1, -0.02, hz + 0.4, shade(CONC, 0.8), 'xXZY', 0.2); b.lit(5, (k) => b.box(k, 0.12, 0.16, 0.12, xf(m, 2.68, hz + 0.12), col('#ffd9a0'))); b.trim(() => { for (let i = 0; i < 4; i++) b.bx(P, m + 1.2 + i * 0.17, 1.3, hz, m + 1.34 + i * 0.17, 1.55, hz + 0.09, col('#8e9294'), 'xXZY'); }); }
  // Roof clutter that shows from below.
  const y = H, p = S.roof.parapet;
  if (S.roof.stubs) b.trim(() => { const n = Math.max(1, Math.round(S.W / 4)); for (let i = 0; i <= n; i++) { const x = clamp(-hx + (i * S.W) / n, -hx + 0.18, hx - 0.18), h = p + (S.bare ? 0.9 : 0.55); for (const [a, c] of [[-0.09, -0.09], [0.09, -0.09], [-0.09, 0.09], [0.09, 0.09]]) b.bar(P, [x + a, y + h - 0.05, hz - 0.2 + c], [x + a * r.range(0.6, 2.4), y + h + r.range(0.5, 1.1), hz - 0.2 + c * r.range(0.6, 2.2)], 0.012, 3, RUST); } });
  if (r.chance(0.5 * near) && !S.bare) { const x = r.range(-hx + 0.8, hx - 0.8), a = r.range(2.2, 3.4); b.bar(P, [x, y + p, hz - 0.3], [x, y + p + 0.7, hz - 0.3], 0.03, 5, STEEL); b.cyl(P, 0.42, 0.06, 0.16, 12, xf(x, y + p + 0.85, hz - 0.3, a, 0.95), WHITE, true); b.bar(P, [x, y + p + 0.85, hz - 0.3], [x + Math.sin(a) * 0.4, y + p + 1.15, hz - 0.3 + Math.cos(a) * 0.4], 0.012, 3, STEEL); }
  if (r.chance(0.5 * near) && S.W > 5) { const x0 = r.range(-hx + 0.4, -0.6), x1 = x0 + r.range(2.5, Math.min(5, S.W - 1)), zz = hz - r.range(0.8, 1.8); for (const x of [x0, x1]) b.bar(P, [x, y, zz], [x, y + p + 1.25, zz], 0.028, 5, BAMB); laundry(b, x0, Math.min(x1, hx - 0.2), y + p + 1.15, zz, r); }
  if (r.chance(0.6 * near) && p) for (let i = 0; i < r.int(2, 6); i++) plant(b, r.range(-hx + 0.3, hx - 0.3), y + p + 0.06, hz - 0.08, r.range(0.7, 1.3), r);
  if (S.scaffold) { // bamboo poles lashed to the front of the unfinished floors
    const z0 = hz + 0.35, z1 = hz + 1.15, n = Math.max(2, Math.round(S.W / 1.7)), top = H + 1.6;
    for (let i = 0; i <= n; i++) for (const z of [z0, z1]) { const x = -hx + (i * S.W) / n + r.range(-0.08, 0.08); b.bar(P, [x, gh - 0.1, z], [x + r.range(-0.12, 0.12), top + r.range(-0.4, 0.7), z + r.range(-0.06, 0.06)], 0.042, 5, shade(BAMB, r.range(0.75, 1.1)), 0.03); }
    for (let yy = gh + 1.3; yy < top; yy += 1.75) { for (const z of [z0 - 0.05, z1 + 0.05]) b.bar(P, [-hx - 0.4, yy + r.range(-0.06, 0.06), z], [hx + 0.4, yy + r.range(-0.06, 0.06), z], 0.036, 5, shade(BAMB, r.range(0.7, 1.05))); if (r.chance(0.65)) { const x = r.range(-hx, 0); b.bx(P, x, yy + 0.04, z0, x + r.range(2, 4), yy + 0.08, z1, shade(WOOD, 1.2), 'xXzZYy'); } }
    for (let i = 0; i < 3; i++) { const x = r.range(-hx, hx - 2.5); b.bar(P, [x, gh, z1 + 0.08], [x + 2.6, top - 0.6, z1 + 0.08], 0.036, 5, BAMB); }
    const W = M.white, x = r.range(-hx, hx * 0.2); b.sign([W[0], W[1], W[0], W[1]], [x, H - fh * 0.9, z1 + 0.12], [x + 3.6, H - fh * 0.95, z1 + 0.12], [x + 3.6, H + 0.9, z1 + 0.1], [x, H + 0.8, z1 + 0.1], { color: shade(col('#3a7a5a'), 0.8), wave: [0.12, 0.12, 0.03, 0.03] });
  }
  void trim; void DARK;
  b.pop();
}
