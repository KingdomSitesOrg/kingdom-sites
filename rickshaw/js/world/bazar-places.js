// The places that are not ordinary shops: open-air haat stalls and ground
// vendors, the haat gate, the mosque, the rickshaw garage, the bus stand and
// the petrol pump.

import { dim } from './bazar-kit.js';
import { basketOf, plastic, wheel } from './bazar-goods.js';
import { TARPS, canopy, clothLine, glassCase, hangings, openSacks, plasticStack, posts, sackStack, shelves, shirt, tinAwning } from './bazar-parts.js';
import { FRUIT, GRAINS, VEG, stand, stove, teaFront } from './bazar-shops.js';

const spin = (list, k) => [...list.slice(k), ...list.slice(0, k)];

// ---------------------------------------------------------------- open-air stalls
const STALLS = { veg: 6, fruit: 3, fish: 2.4, spice: 1.8, poultry: 1.2, plastics: 1.6, pots: 1.3, cloth: 2, muri: 1.2, sweets: 1.4, cane: 1.2, flowers: 0.8, shoes: 1, sacks: 1.5 };
export function pickStall(rng, recent) { let t; for (let i = 0; i < 6; i++) { t = rng.weighted(STALLS); if (!recent.includes(t)) break; } recent.push(t); if (recent.length > 3) recent.shift(); return t; }

/** A stall under its own roof, about w by d metres. */
export function stall(U, kind, w = 4.4, d = 3.4) {
  const { S, D, T, rng, G, signs } = U, hw = w / 2, hd = d / 2, col = rng.pick(TARPS), yb = rng.range(2.35, 2.7), yf = rng.range(2.2, 2.55), tin = rng() < 0.22;
  // Roof on four bamboo posts, tied down with ropes.
  posts(U, [-hw + 0.1, hw - 0.1], -hd + 0.1, yb, true, 0.042); posts(U, [-hw + 0.1, hw - 0.1], hd - 0.1, yf, true, 0.042);
  S.m('bamboo', '#e0d4b4'); S.bar(-hw - 0.25, yb, -hd + 0.1, hw + 0.25, yb, -hd + 0.1, 0.028, 5); S.bar(-hw - 0.25, yf, hd - 0.1, hw + 0.25, yf, hd - 0.1, 0.028, 5); D.m('bamboo', '#d8ccac'); for (const s of [-1, 1]) D.bar(s * (hw - 0.1), yb, -hd - 0.1, s * (hw - 0.1), yf, hd + 0.2, 0.025, 5);
  if (tin) U.at(0, 0, 0), tinAwning(U, w + 0.5, -hd - 0.15, hd + 0.35, yb + 0.12, yf + 0.06, 0.7), U.end();
  else canopy(U, [-hw - 0.2, yb + 0.03, -hd - 0.1], [hw + 0.2, yb + 0.03, -hd - 0.1], [hw + 0.25, yf + 0.03, hd + 0.3], [-hw - 0.25, yf + 0.03, hd + 0.3], { sag: 0.12 + rng() * 0.16, color: dim(col, 0.8 + rng() * 0.3), stripes: rng() < 0.18 ? { n: 8, a: rng.pick(['#b8402c', '#2f6f4a', '#2f5f96']), b: '#ddd4bc' } : null, nu: 7, nv: 5, valance: rng() < 0.3 ? 0.18 : 0 });
  D.m('cable', '#8a7a58'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) if (rng() < 0.6) D.bar(sx * hw, sz < 0 ? yb : yf, sz * hd, sx * (hw + 0.5), 0.02, sz * (hd + 0.45), 0.008, 3, 0.008, false);
  if (rng() < 0.35) { const c = dim(rng.pick(TARPS), 0.7); T.sway = 0.12; T.m('tarp', c); T.sheet(4, 3, (u, v, o) => { o[0] = -hw + u * w; o[1] = 0.25 + v * (yb - 0.25); o[2] = -hd + 0.08 + Math.sin(u * 9) * 0.04 * (1 - v); }, null, w, yb); T.sway = 0; }
  U.awn = { x0: -hw, x1: hw, z0: -hd, z1: hd + 0.3, y: 3.2 };
  U.lamp((rng() - 0.5) * 0.8, yf - 0.35, hd * 0.35, rng() < 0.75 ? 'bulb' : 'white', 1.15, { wire: 0.3 });
  const z0 = -hd + 0.9, add = (...k) => U.loose.push(...k);
  let mat = 'wood', br = 500 + rng() * 500;
  switch (kind) {
    case 'veg': stand(U, w * 0.92, z0 + 0.1, 3, spin(VEG, Math.floor(rng() * VEG.length)).slice(0, 7), 'cone'); for (let i = 0; i < 3; i++) basketOf(U, G, rng.pick(VEG), -hw + 0.7 + i * 1.4, 0, hd + 0.1, 0.3, 0.16); add('basket', 'basket', 'basket', 'crate'); break;
    case 'fruit': stand(U, w * 0.9, z0 + 0.1, 3, [...FRUIT, 'coconut', 'papaya'], 'pyramid'); for (let i = 0; i < 6; i++) S.stamp(G.bananas, -hw + 0.4 + i * 0.7, yf - 0.1, hd - 0.35 + rng() * 0.2, rng() * 6, 1); for (let i = 0; i < 2; i++) S.stamp(G.crate, hw - 0.5, i * 0.3, hd + 0.05, rng() * 0.2, 1); add('crate', 'crate', 'crate', 'basket'); break;
    case 'fish': {
      // Fish on wet blue plastic with crushed ice.
      S.m('wood', '#8a7452'); S.box(0, 0, 0.05, w * 0.86, 0.42, 1.5); for (let i = 0; i < 3; i++) { const x = -w * 0.29 + i * w * 0.29; S.m('flat', '#1d5fa8', 0.25); S.at(x, 0.43, 0.05, 0, 0.07).box(0, 0, 0, w * 0.285, 0.03, 1.56).end(); S.m('grain', '#dfe9ee', 0.4); S.at(x, 0.46, 0.05, 0, 0.07).heap(0, 0, 0, w * 0.12, 0.06, 9, 2, rng, 0.68).end(); U.at(x, 0.48, 0.05, 0, 0.07); U.heap(['rui', 'ilish', 'smallfish'][(i + Math.floor(rng() * 3)) % 3], 'tray', 0, 0, 0, w * 0.12, 0.05, 0.62); U.end(); }
      S.m('wood', '#6a4a30'); S.cyl(hw - 0.5, 0, hd - 0.2, 0.24, 0.22, 0.42, 9); D.m('metal', '#c8c8c4'); D.at(hw - 0.5, 0.42, hd - 0.2, 0.6).box(0, 0, 0, 0.03, 0.26, 0.3).end(); D.stamp(G.balance, -hw + 0.6, yf - 0.6, hd - 0.4, 0.2); S.stamp(G.bucket, -hw + 0.4, 0, hd, 0, 1.2, '#2f7fc0'); D.stamp(G.caret, hw - 0.5, 0, -hd + 0.5, 0.1, 1, '#1f57a8');
      U.decal('puddle', 0, hd + 0.3, 3.6, 2.4, rng() * 6, '#cfd8e0', 1, 1); U.decal('puddle', 0.9, hd + 1.1, 2, 1.4, rng() * 6, '#fff', 0.8, 1); add('caret', 'caret', 'bucket', 'basket'); mat = 'cloth'; break; }
    case 'spice': openSacks(U, [-1.5, -0.9, -0.3, 0.3, 0.9, 1.5], 0.1, ['#b5651d', '#a3231a', '#c9a02a', '#7a4a22', '#4a3220', '#c8b98a', '#6f7a34'], 0.92); openSacks(U, [-1.4, -0.7, 0, 0.7, 1.4], -0.6, GRAINS, 1); for (let i = 0; i < 6; i++) { const x = -hw + 0.55 + i * 0.64; S.stamp(G.tray, x, 0.22, 0.85, 0, 1); S.m('grain', ['#b5281a', '#d99a1c', '#a8762a', '#7a3a1c', '#c9b07a', '#5a6a2a'][i]); S.lathe(x, 0.23, 0.85, [0.23, 0, 0.12, 0.13, 0.001, 0.25], 10); S.m('wood', '#7a6040'); S.box(x, 0, 0.85, 0.4, 0.22, 0.4, 15); } add('sackOpen', 'sackPlain', 'tray', 'tray'); break;
    case 'poultry': for (let i = 0; i < 4; i++) for (let k = 0; k < (i % 2 ? 1 : 2); k++) { S.stamp(G.cage, -hw + 0.7 + i * 1.02, k * 0.55, 0.2 - (i % 2) * 0.1, (rng() - 0.5) * 0.12); for (let h = 0; h < 4; h++) (h % 2 ? D : S).stamp(G.hen, -hw + 0.4 + i * 1.02 + h * 0.18, 0.03 + k * 0.55, 0.05 + rng() * 0.3, rng() * 6, 0.95, rng.pick(['#e8e2d4', '#8a4a22', '#c9a06a', '#3a2a22', '#b8742c'])); } basketOf(U, G, 'egg', 0.6, 0, hd - 0.1, 0.3, 0.12); basketOf(U, G, 'egg', 1.3, 0, hd - 0.05, 0.28, 0.1); add('cage', 'cage', 'basket'); mat = 'bamboo'; break;
    case 'plastics': for (let i = 0; i < 8; i++) plasticStack(U, -hw + 0.4 + i * 0.5, -0.5, i % 3 ? 'bucket' : 'stool', 7); for (let i = 0; i < 4; i++) plasticStack(U, -hw + 0.6 + i * 1.05, 0.35, i % 2 ? 'chair' : 'bucket', 6); for (let i = 0; i < 16; i++) (i % 2 ? D : S).stamp(rng.pick([G.jug, G.mug, G.bucket, G.jerry]), -hw + 0.4 + (i % 8) * 0.52, i < 8 ? 0 : yf - 0.5, i < 8 ? 1.05 : hd - 0.5, rng() * 6, 1, plastic(rng)); add('bucket', 'bucket', 'chair', 'stool', 'stool', 'jerry'); mat = 'cloth'; break;
    case 'pots': for (let i = 0; i < 7; i++) { S.stamp(i % 2 ? G.potLid : G.kolshi, -hw + 0.5 + i * 0.58, 0.3, -0.35, 0, 1.15, dim(i % 3 === 0 ? '#e0a868' : '#fff', 0.8 + rng() * 0.2)); S.stamp(i % 2 ? G.pot : G.potLid, -hw + 0.5 + i * 0.58, 0, 0.35, 0, 1.0 + rng() * 0.2, dim('#fff', 0.75 + rng() * 0.25)); D.stamp(G.pot, -hw + 0.5 + i * 0.58, 0, 0.95, 0, 0.8, dim('#fff', 0.75 + rng() * 0.25)); if (i % 2) D.stamp(G.tray, -hw + 0.5 + i * 0.58, yf - 0.5, hd - 0.4, rng(), 0.8, '#eee', Math.PI / 2); } S.m('wood', '#8a7050'); S.box(0, 0, -0.35, w * 0.95, 0.3, 0.55); add('pot', 'potLid', 'kolshi', 'pot'); mat = 'metal'; break;
    case 'cloth': clothLine(U, -hw + 0.2, hw - 0.2, yb - 0.15, -hd + 0.35, 7, 'saree', 1.6); clothLine(U, -hw + 0.3, hw - 0.3, yf - 0.1, hd - 0.4, 5, rng() < 0.5 ? 'check' : 'saree', 0.9); S.m('wood', '#8a6c48'); S.box(0, 0, 0.1, w * 0.86, 0.5, 1.5); for (let i = 0; i < 24; i++) { S.m('sign', dim('#fff', 0.85 + rng() * 0.15)); S.at(-w * 0.38 + (i % 8) * w * 0.108, 0.5 + Math.floor(rng() * 3) * 0.05, -0.35 + Math.floor(i / 8) * 0.48, (rng() - 0.5) * 0.16).carton(0, 0, 0, 0.42, 0.10 + rng() * 0.1, 0.32, signs.strips[i % 3 === 0 ? 'saree' : 'check'].uv(i)).end(); } for (let i = 0; i < 5; i++) shirt(U, -hw + 0.6 + i * 0.8, yb - 0.2, 0.0, rng.pick(['#c23a3a', '#e8e2d0', '#2f6f8a', '#e0a83a', '#4a8a4a', '#7a4a8a']), 1); add('bundle', 'bundle', 'bundle', 'bundle'); mat = 'cloth'; break;
    case 'muri': for (let i = 0; i < 3; i++) { S.stamp(G.sackOpen, -1.3 + i * 0.8, 0, -0.2, rng() * 6, 1.45, '#e6e2d6'); S.m('grain', '#efe6cf'); S.heap(-1.3 + i * 0.8, 0.64, -0.2, 0.32, 0.2, 11, 3, rng); } S.m('wood', '#8a6c48'); S.cbox(0.2, 0, 0.75, w * 0.7, 0.62, 0.5); for (let i = 0; i < 9; i++) G.wrap(i % 2 ? D : S, -1.15 + i * 0.32, 0.62, 0.7, 0.1, 0.27, 8, signs.strips.jars.uv(i)); basketOf(U, G, 'laddu', 1.5, 0, 0.0, 0.3, 0.14); basketOf(U, G, 'garlic', 1.55, 0, -0.75, 0.3, 0.14); add('sackPlain', 'sackOpen', 'jar', 'jar', 'jar'); break;
    case 'sweets': glassCase(U, -0.6, 0, 0.5, 2.6, 1.15, 0.6, ['sweets', 'sweets'], '#a8462f'); stove(U, 1.45, 0.6, 'jilapi'); for (let i = 0; i < 4; i++) { S.stamp(G.tray, -1.6 + i * 0.62, 1.16, 0.5, 0, 0.85); U.heap(i % 2 ? 'sweet' : 'laddu', 'cone', -1.6 + i * 0.62, 1.17, 0.5, 0.18, 0.1); } D.stamp(G.bench, 0, 0, hd + 0.2, 0, 1); add('tray', 'tray', 'pot', 'stool'); break;
    case 'cane': canePress(U); for (let i = 0; i < 16; i++) { S.m('bamboo', ['#8fa84a', '#7a9440', '#a8a84e'][i % 3]); S.bar(-hw + 0.3 + rng() * 0.6, 0, -0.2 + rng() * 0.7, -hw + 0.2 + rng() * 0.3, 2.3 + rng() * 0.3, -hd + 0.2, 0.018, 5); } for (let i = 0; i < 10; i++) D.stamp(G.mug, 0.9 + (i % 5) * 0.14, 0.72, 0.9 + Math.floor(i / 5) * 0.14, 0, 0.8, '#e6f0ea'); S.m('wood', '#8a6c48'); S.cbox(1.2, 0, 0.95, 0.9, 0.7, 0.45); U.decal('straw', 0, hd, 3, 2.2, rng() * 6); add('stool', 'bucket', 'pole', 'pole'); break;
    case 'flowers': for (let i = 0; i < 26; i++) { const x = -hw + 0.3 + (i / 25) * (w - 0.6), l = 0.7 + rng() * 0.5, c = rng.pick(['#e08a18', '#e2a81c', '#f0ead8', '#b81f3a', '#d8641c']); (i % 2 ? D : S).m('balls', c); (i % 2 ? D : S).bar(x, yf - 0.05 - l, hd - 0.25 + (i % 3) * 0.05, x, yf - 0.05, hd - 0.25 + (i % 3) * 0.05, 0.032, 5); } S.m('wood', '#8a6c48'); S.box(0, 0, 0.2, w * 0.8, 0.5, 0.9); for (let i = 0; i < 5; i++) { S.stamp(G.basket, -1.4 + i * 0.7, 0.5, 0.2, 0, 0.95, '#c9b48c'); S.m('balls', ['#e08a18', '#b81f3a', '#f0ead8', '#d8b01c', '#c0307a'][i]); S.heap(-1.4 + i * 0.7, 0.65, 0.2, 0.3, 0.16, 10, 3, rng); } add('basket', 'basket', 'basket'); mat = 'cloth'; break;
    case 'shoes': S.m('wood', '#8a6c48'); S.at(0, 0, 0.2, 0, -0.3).box(0, 0.05, -0.02, w * 0.9, 1.4, 0.03).end(); U.at(0, 0, 0.2, 0, -0.3); for (let r = 0; r < 5; r++) for (let i = 0; i < 2; i++) { S.m('sign'); S.quad(-w * 0.44 + i * w * 0.44, 0.1 + r * 0.27, 0.02, -w * 0.44 + (i + 1) * w * 0.44, 0.1 + r * 0.27, 0.02, -w * 0.44 + (i + 1) * w * 0.44, 0.34 + r * 0.27, 0.02, -w * 0.44 + i * w * 0.44, 0.34 + r * 0.27, 0.02, ...signs.strips.shoes.all); } U.end(); for (let i = 0; i < 10; i++) { D.m('sign'); D.carton(-w * 0.4 + i * 0.4, 0, hd - 0.4 + (i % 2) * 0.2, 0.3, 0.13, 0.2, signs.strips.shoes.uv(i)); } add('shoebox', 'shoebox', 'shoebox', 'shoebox', 'stool'); break;
    default: sackStack(U, -0.9, -0.3, 0, 2, 5, 'sackRice'); sackStack(U, 1.1, -0.3, 0, 2, 4, 'sackFert'); openSacks(U, [-1.4, -0.7, 0, 0.7, 1.4], 0.75, ['potato', 'onion', '#d9cfb4', 'potato', 'garlic'], 1.05); D.stamp(G.scale, 0.2, 0, hd - 0.1, 0.1, 1.4); add('sackRice', 'sackFert', 'sackOpen', 'sackPlain'); br += 400; mat = 'cloth';
  }
  U.decal('shadeBox', 0, 0.1, w * 1.2, d * 1.3, 0, '#fff', 0.7); U.decal(rng.pick(['veg', 'paper', 'straw', 'mud', 'peel']), (rng() - 0.5) * 2, hd + 0.5, 2.4, 2, rng() * 6); U.decal('pool', 0, hd * 0.5, 7, 7, 0, '#ff9a4a', 1);
  U.solid(0, 0.05, hw - 0.15, hd - 0.15, 2.2, mat, { breakable: Math.round(br) });
  U.break = { hx: hw, hz: hd, z: 0, cloth: tin ? '#a8a49a' : col, clothW: w, clothD: d, y: yf, bamboo: 4, loose: U.loose };
}

/** Hand-turned press for sugar cane juice. */
function canePress(U) {
  const { S, D } = U; S.at(0.1, 0, 0.35, 0.15); S.m('paint', '#2f7a52'); for (const s of [-1, 1]) { S.box(s * 0.32, 0, 0, 0.09, 1.25, 0.4, 31); } S.box(0, 0.55, 0, 0.62, 0.06, 0.4); S.box(0, 1.2, 0, 0.75, 0.09, 0.42);
  S.m('metal', '#b8b4aa'); for (const [y, z] of [[0.74, 0.08], [0.74, -0.09], [0.91, 0]]) S.bar(-0.3, y, z, 0.3, y, z, 0.085, 9); S.end();
  S.at(0.52, 0.9, 0.4, Math.PI / 2 + 0.15); S.m('paint', '#b8382a'); wheel(S, 0.46, 0.028); S.end(); S.at(0.1, 0, 0.35, 0.15); S.m('metal', '#c8c8c4'); S.at(0, 0.5, 0.32, 0, 0.35).box(0, 0, 0, 0.5, 0.02, 0.3).end(); S.end(); S.stamp(U.G.bucket, 0.1, 0.15, 0.85, 0, 1, '#d8d4c8'); D.m('leafy', '#8fa84a'); D.heap(-0.5, 0, 0.9, 0.35, 0.18, 8, 2, U.rng);
}

/** Someone selling from a mat or sacks on the ground, under an umbrella or nothing at all. */
export function matVendor(U, kind) {
  const { S, T, D, rng, G, signs } = U, w = 2.2, d = 1.5;
  S.m(rng() < 0.5 ? 'weave' : 'tarp', rng.pick(['#fff', '#2f5f96', '#d8d2c0', '#c9702a'])); S.quad(-w / 2, 0.02, d / 2, w / 2, 0.02, d / 2, w / 2, 0.025, -d / 2, -w / 2, 0.025, -d / 2);
  if (kind === 'fish') { S.m('flat', '#1d5fa8', 0.2); S.box(0, 0.02, 0.05, 1.7, 0.03, 0.95); U.heap(rng.pick(['ilish', 'rui', 'smallfish']), 'tray', 0, 0.04, 0.05, 0.8, 0.04, 0.42); U.decal('puddle', 0, 0.9, 2.4, 1.6, 0, '#cfd8e0', 1, 1); }
  else if (kind === 'greens') { for (let i = 0; i < 9; i++) { S.m('leafy', dim(rng.pick(['#4f8a34', '#6a9a40', '#3f7a30']), 0.8 + rng() * 0.4)); S.at(-0.85 + (i % 5) * 0.42, 0.03, -0.35 + Math.floor(i / 5) * 0.55, rng() - 0.5).heap(0, 0, 0, 0.17, 0.16, 7, 2, rng, 0.27).end(); } U.heap('radish', 'cone', 0.75, 0.03, 0.2, 0.3, 0.16, 0.32); }
  else { const p = kind === 'fruit' ? FRUIT : VEG; for (let i = 0; i < 3; i++) (i === 1 ? U.heap(rng.pick(p), 'cone', -0.72 + i * 0.72, 0.03, -0.15, 0.34, 0.26, 0.42) : basketOf(U, G, rng.pick(p), -0.72 + i * 0.72, 0.02, 0.05, 0.33, 0.17)); if (rng() < 0.6) U.heap(rng.pick(p), 'cone', 0.1, 0.03, 0.5, 0.26, 0.12, 0.2); }
  D.stamp(G.balance, 0.4, 0.45, 0.45, rng() * 2); if (rng() < 0.5) D.stamp(G.scale, -0.8, 0.02, 0.55, 0.2, 0.9); D.stamp(G.stool, 0, 0, -0.95, 0, 0.7, plastic(rng));
  if (rng() < 0.55) { // big street umbrella
    const c = rng.pick(['#b8402c', '#2f5f96', '#2f7a52', '#c98a2a']), c2 = '#e2d8c0', n = 8, x = -0.9, z = -0.75, y = 2.15, R = 1.25; S.m('bamboo', '#d8ccac'); S.bar(x, 0, z, x + 0.12, y + 0.5, z + 0.1, 0.022, 5); T.sway = 0.1; for (let i = 0; i < n; i++) { T.m('cloth', i % 2 ? c : c2); const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; T.tri(x + 0.12 + Math.cos(b) * R, y + Math.sin(b) * 0.1, z + 0.1 + Math.sin(b) * R, x + 0.12 + Math.cos(a) * R, y + Math.sin(a) * 0.1, z + 0.1 + Math.sin(a) * R, x + 0.12, y + 0.5, z + 0.1); } T.sway = 0; U.awn = { x0: x - 1.2, x1: x + 1.4, z0: z - 1.2, z1: z + 1.4, y: 2.6 };
  }
  if (U.awn) U.lamp(-0.76, 1.95, -0.5, 'bulb', 0.7, {}); else { // a storm lantern on the mat
    D.m('metal', '#8a4a34'); D.cyl(0.35, 0.03, -0.45, 0.07, 0.05, 0.06, 7); D.cyl(0.35, 0.2, -0.45, 0.045, 0.02, 0.05, 7); D.m('cable', '#6a5a4c'); for (const e of [-1, 1]) D.bar(0.35 + e * 0.055, 0.08, -0.45, 0.35 + e * 0.045, 0.24, -0.45, 0.005, 3); U.lamp(0.35, 0.14, -0.45, 'bulb', 0.6, {}); }
 U.decal('veg', 0, 0.5, 2.8, 2.4, rng() * 6); U.decal('pool', 0, 0.3, 4.5, 4.5, 0, '#ff9a4a', 0.9);
  U.solid(0, 0, w / 2, d / 2 - 0.1, 0.8, 'fruit', { breakable: 320 }); U.break = { hx: w / 2, hz: d / 2, z: 0, cloth: null, y: 0.6, bamboo: 0, loose: ['basket', 'basket', 'stool'] };
  void signs;
}

// ---------------------------------------------------------------- helpers for masonry
/** Row of arched openings in a wall facing +z, with the inside of the arches. Returns nothing. */
function arcade(K, x0, x1, y0, y1, z, t, n, ow, spring, point, layer, color, trim) {
  const bw = (x1 - x0) / n, seg = ow > 3 ? 14 : 8;
  for (let i = 0; i < n; i++) {
    const c = x0 + (i + 0.5) * bw, h = ow / 2; K.m(layer, color);
    // Piers left and right, front and back.
    for (const [a, b] of [[c - bw / 2, c - h], [c + h, c + bw / 2]]) { K.quad(a, y0, z, b, y0, z, b, y1, z, a, y1, z); K.quad(b, y0, z - t, a, y0, z - t, a, y1, z - t, b, y1, z - t); }
    let px = c - h, py = y0 + spring; K.quad(px, y0, z, px, y0, z - t, px, py, z - t, px, py, z); K.quad(c + h, y0, z - t, c + h, y0, z, c + h, py, z, c + h, py, z - t);
    for (let k = 1; k <= seg; k++) {
      const u = k / seg * 2 - 1, q = Math.sqrt(Math.max(0, 1 - u * u)), x = c + u * h, y = y0 + spring + h * (q * 0.92 + point * (1 - Math.abs(u))) * 1.0;
      K.quad(px, py, z, x, y, z, x, y1, z, px, y1, z); K.quad(x, y, z - t, px, py, z - t, px, y1, z - t, x, y1, z - t); K.quad(px, py, z - t, x, y, z - t, x, y, z, px, py, z);
      if (trim) { K.m('paint', trim); K.bar(px, py, z + 0.01, x, y, z + 0.01, 0.045, 4, 0.045, false); K.m(layer, color); }
      px = x; py = y;
    }
  }
}
function dome(K, x, y, z, r, h, color, tip) { K.m('plaster', color); K.lathe(x, y, z, [r * 0.93, 0, r * 0.93, h * 0.08, r, h * 0.12, r * 1.04, h * 0.32, r * 0.98, h * 0.5, r * 0.8, h * 0.7, r * 0.5, h * 0.87, r * 0.2, h * 0.97, r * 0.07, h * 1.05, 0.001, h * 1.12], 20); K.m('metal', tip); K.lathe(x, y + h * 1.05, z, [r * 0.05, 0, r * 0.11, h * 0.07, r * 0.03, h * 0.13, r * 0.08, h * 0.19, r * 0.02, h * 0.25, 0.001, h * 0.42], 8); }
/** Paved surface that follows the ground. */
function apron(U, x0, z0, x1, z1, layer, color, lift = 0.07, step = 3) {
  const S = U.S, t = U.ctx.terrain, nu = Math.max(1, Math.round((x1 - x0) / step)), nv = Math.max(1, Math.round((z1 - z0) / step)); S.m(layer, color);
  S.sheet(nu, nv, (u, v, o) => { const x = x0 + (x1 - x0) * u, z = z1 + (z0 - z1) * v, p = U.world(x, 0, z); o[0] = x; o[1] = t.height(p[0], p[2]) - U.y + lift; o[2] = z; }, null, x1 - x0, z1 - z0);
}
/** Boundary wall with a coping and pillars. */
function boundary(U, x0, z0, x1, z1, h, layer, color, trim) {
  const { S } = U, L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0), n = Math.max(1, Math.round(L / 3.2));
  S.at((x0 + x1) / 2, 0, (z0 + z1) / 2, a); S.m(layer, color); S.box(0, -0.8, 0, L, h + 0.8, 0.16, 31); S.m(layer, trim); S.box(0, h, 0, L + 0.05, 0.09, 0.26, 63); for (let i = 0; i <= n; i++) { S.box(-L / 2 + (i / n) * L, -0.8, 0, 0.3, h + 1.02, 0.3, 31); } S.end();
  U.solid((x0 + x1) / 2, (z0 + z1) / 2, L / 2, 0.14, h, 'brick', { rot: a });
}

// ---------------------------------------------------------------- haat gate
export function haatGate(U, lot) {
  const { S, D, T, rng, G, signs } = U, F = lot.d / 2, z = F - 2.2, W = 6.2, paint = '#d8b46a', trim = '#a83a2c';
  for (const s of [-1, 1]) { const x = s * (W / 2 + 0.55); S.m('plaster', paint); S.box(x, -0.8, z, 1.05, 5.4, 1.05, 31); S.m('paint', trim); S.box(x, 0, z, 1.17, 0.45, 1.17, 31); S.box(x, 4.4, z, 1.22, 0.16, 1.22, 63); S.box(x, 2.2, z, 1.1, 0.1, 1.1, 63); S.m('plaster', '#e2d6b4'); S.lathe(x, 4.6, z, [0.5, 0, 0.42, 0.2, 0.44, 0.35, 0.3, 0.62, 0.08, 0.78, 0.001, 0.9], 10); U.solid(x, z, 0.55, 0.55, 5, 'concrete'); D.m('sign'); D.pic(x, 0.7, z + 0.535, 0.62, 1.24, rng.pick(signs.posters)); }
  // Arch and name.
  const n = 14; S.m('plaster', paint); for (let i = 0; i < n; i++) { const a = Math.PI * i / n, b = Math.PI * (i + 1) / n, r0 = W / 2 + 0.05, r1 = r0 + 0.55, Y = 4.0, k = 0.42; const p = (q, r) => [Math.cos(q) * r, Y + Math.sin(q) * r * k + (r - r0) * 0.6]; const [ax, ay] = p(a, r0), [bx, by] = p(b, r0), [cx, cy] = p(b, r1), [dx, dy] = p(a, r1), e = 0.32; S.m('plaster', i % 2 ? paint : dim(paint, 0.93)); S.quad(bx, by, z + e, ax, ay, z + e, dx, dy, z + e, cx, cy, z + e); S.quad(ax, ay, z - e, bx, by, z - e, cx, cy, z - e, dx, dy, z - e); S.m('paint', trim); S.quad(ax, ay, z + e, bx, by, z + e, bx, by, z - e, ax, ay, z - e); S.quad(bx, by, 0, bx, by, 0, bx, by, 0, bx, by, 0); S.quad(dx, dy, z - e, cx, cy, z - e, cx, cy, z + e, dx, dy, z + e); }
  const b = signs.boards.gate[0], sw = 5.6, sh = sw / 4; for (const s of [1, -1]) { S.at(0, 4.35, z + s * 0.45, s > 0 ? 0 : Math.PI); S.m('wood', '#5a4632'); S.box(0, -0.04, -0.05, sw + 0.1, sh + 0.08, 0.06, 31); S.m('sign'); S.glow = 0.05; S.pic(0, 0, 0, sw, sh, b.uv); S.glow = 0; S.end(); }
  U.awn = null;
  for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; U.lamp(Math.cos(a) * 3.5, 4.15 + Math.sin(a) * 1.75, z + 0.5, i % 3 === 0 ? 'red' : 'warm', 0.5, { halo: i % 2 === 0 }); }
  U.lamp(0, 4.1, z + 1.0, 'white', 1.8, { wire: 0 });
  // Low walls either side and the trodden way through.
  boundary(U, -lot.w / 2, z, -W / 2 - 1.1, z, 1.3, 'plaster', '#c9b48a', trim); boundary(U, W / 2 + 1.1, z, lot.w / 2, z, 1.3, 'plaster', '#c9b48a', trim);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { D.m('sign'); D.pic(s * (5.4 + i * 1.6), 0.15, z + 0.085, 0.55, 1.05, signs.posters[(i * 3 + (s > 0 ? 1 : 0)) % signs.posters.length]); }
  for (let i = 0; i < 5; i++) { U.decal('tracks', (i % 2 ? 0.7 : -0.7), F - 3 - i * 4.6, 5, 5.5, 0, '#fff', 0.9); U.decal(['straw', 'veg', 'paper', 'mud', 'leaves'][i], (rng() - 0.5) * 7, F - 4 - i * 4.4, 3.2, 3.2, rng() * 6); }
}

// ---------------------------------------------------------------- mosque
export function mosque(U, lot) {
  const { S, D, rng, signs } = U, w = lot.w, d = lot.d, F = d / 2, white = '#e6e4da', green = '#2f7a5a', H = 4.7, hx = 7.4, z1 = 2.6, z0 = -10.4, ph = 0.75;
  apron(U, -w / 2 + 0.3, -d / 2 + 0.3, w / 2 - 0.3, F - 0.2, 'tiles', dim('#cfc6b4', 0.85), 0.08, 5);
  // Plinth and steps.
  S.m('concrete', '#e2dccc'); S.box(0, -0.8, (z0 + z1) / 2, hx * 2 + 1.2, ph + 0.8, z1 - z0 + 1.2, 31); S.m('tiles', '#d8d2c2'); S.slab(-hx - 0.6, z0 - 0.6, hx + 0.6, z1 + 0.6, ph + 0.005, 4, 4); for (let i = 0; i < 3; i++) { S.m('concrete', '#d8d0be'); S.cbox(0, 0, z1 + 0.8 + i * 0.32, 6.4, ph - (i + 1) * 0.19, 0.34); }
  // Verandah arcade in front of the hall.
  const y = ph; S.m('plaster', white); arcade(S, -hx, hx, y, y + H, z1, 0.4, 5, 2.0, 2.15, 0.28, 'plaster', white, green);
  U.room = { z1: z1 - 0.4, fade: 9, y0: y, y1: y + H }; U.inside(true);
  S.m('tiles', '#a8c4b0'); S.wall(-hx, z1 - 2.6, hx, z1 - 2.6, y, y + 1.5, 6, 2); S.m('plaster', '#d9ddd0'); S.wall(-hx, z1 - 2.6, hx, z1 - 2.6, y + 1.5, y + H, 6, 2); S.wall(hx, z1 - 2.6, hx, z1 - 0.4, y, y + H, 2, 2); S.wall(-hx, z1 - 0.4, -hx, z1 - 2.6, y, y + H, 2, 2); S.slab(-hx, z1 - 2.6, hx, z1 - 0.4, y + H - 0.05, 4, 2, false);
  for (let i = -1; i <= 1; i++) { S.m('paint', green); S.box(i * 4.4, y, z1 - 2.58, 1.6, 2.6, 0.05, 13); S.m('wood', '#8a5a34'); S.box(i * 4.4, y, z1 - 2.56, 1.3, 2.4, 0.05, 13); }
  U.lamp(-3.6, y + 3.6, z1 - 1.4, 'white', 2.2, { tube: 1.2 }); U.lamp(3.6, y + 3.6, z1 - 1.4, 'white', 2.2, { tube: 1.2 }); U.inside(false); U.room = { ...U.room, z1: z1 - 0.38 };
  // Hall: side walls with tall green windows.
  S.m('plaster', white); S.wall(hx, z1, hx, z0, y, y + H, 5, 2); S.wall(-hx, z0, -hx, z1, y, y + H, 5, 2); S.wall(hx, z0, -hx, z0, y, y + H, 5, 2); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const z = z1 - 4.4 - i * 3; S.at(s * (hx + 0.02), y + 1.1, z, s * Math.PI / 2); S.m('paint', green); S.box(0, -0.1, 0, 1.3, 2.5, 0.05, 31); S.m('flat', '#1a2220', 0.3); S.box(0, 0, 0.02, 1.0, 2.2, 0.05, 1); D.m('paint', '#d8d4c4'); for (let k = -1; k <= 1; k++) D.at(s * (hx + 0.02), y + 1.1, z, s * Math.PI / 2).box(k * 0.28, 0, 0.06, 0.03, 2.2, 0.02).end(); S.end(); }
  // Cornices, parapet with small merlons, a green band.
  const Y = y + H; S.m('concrete', '#e9e6dc'); S.box(0, Y, (z0 + z1) / 2, hx * 2 + 0.7, 0.18, z1 - z0 + 0.7, 63); S.m('paint', green); S.box(0, Y - 0.32, (z0 + z1) / 2, hx * 2 + 0.08, 0.2, z1 - z0 + 0.08, 15); S.m('plaster', white); S.box(0, Y + 0.18, z1 - 0.05, hx * 2 + 0.2, 0.65, 0.2, 31); for (const s of [-1, 1]) S.box(s * (hx + 0.0), Y + 0.18, (z0 + z1) / 2, 0.2, 0.65, z1 - z0, 31); S.box(0, Y + 0.18, z0, hx * 2 + 0.2, 0.65, 0.2, 31);
  for (let i = 0; i <= 14; i++) { S.m('plaster', white); S.lathe(-hx + (i / 14) * hx * 2, Y + 0.83, z1 - 0.05, [0.13, 0, 0.17, 0.1, 0.1, 0.26, 0.001, 0.4], 6); }
  // Domes on drums.
  const dz = -4.4; for (const [x, r, h] of [[0, 2.5, 3.1], [-4.9, 1.55, 2.0], [4.9, 1.55, 2.0]]) { S.m('plaster', white); S.cyl(x, Y + 0.18, dz, r * 1.02, r * 0.98, 0.95, 20, 0); S.m('paint', green); S.cyl(x, Y + 0.95, dz, r * 1.06, r * 1.06, 0.16, 20, 1); dome(S, x, Y + 1.1, dz, r, h, white, '#d8b868'); }
  for (const [x, z] of [[-hx, z1], [hx, z0], [-hx, z0]]) { S.m('plaster', white); S.cyl(x, Y - 0.1, z, 0.42, 0.42, 1.9, 8, 0); S.m('paint', green); S.cyl(x, Y + 1.75, z, 0.52, 0.52, 0.14, 8); dome(S, x, Y + 1.89, z, 0.44, 0.75, white, '#d8b868'); }
  // Minaret at the front corner.
  { const x = hx + 1.9, z = z1 - 0.4; S.m('plaster', white); S.box(x, -0.8, z, 2.0, 5.1, 2.0, 31); S.m('paint', green); S.box(x, 4.25, z, 2.2, 0.18, 2.2, 63); S.m('plaster', white); S.cyl(x, 4.4, z, 0.86, 0.76, 5.2, 8, 0); S.m('paint', green); S.cyl(x, 7.0, z, 0.9, 0.9, 0.14, 8); for (const [yy, r] of [[9.5, 1.35], [12.7, 1.1]]) { S.m('concrete', '#e2dfd4'); S.cyl(x, yy, z, r * 0.7, r, 0.3, 12, 1); S.m('paint', green); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, b = (i + 1) / 12 * 6.2832; S.bar(x + Math.cos(a) * r * 0.94, yy + 0.3, z + Math.sin(a) * r * 0.94, x + Math.cos(a) * r * 0.94, yy + 0.95, z + Math.sin(a) * r * 0.94, 0.02, 4, 0.02, false); S.bar(x + Math.cos(a) * r * 0.94, yy + 0.95, z + Math.sin(a) * r * 0.94, x + Math.cos(b) * r * 0.94, yy + 0.95, z + Math.sin(b) * r * 0.94, 0.028, 4, 0.028, false); } } S.m('plaster', white); S.cyl(x, 9.8, z, 0.68, 0.6, 2.95, 8, 0); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; S.bar(x + Math.cos(a) * 0.55, 13.0, z + Math.sin(a) * 0.55, x + Math.cos(a) * 0.55, 14.7, z + Math.sin(a) * 0.55, 0.07, 5); } S.m('concrete', '#e2dfd4'); S.cyl(x, 14.7, z, 0.78, 0.78, 0.16, 12); dome(S, x, 14.86, z, 0.66, 1.1, green, '#d8b868'); U.solid(x, z, 1.05, 1.05, 12, 'brick'); U.lamp(x, 13.6, z, 'tube', 1.6, {}); }
  // Boundary, gate and the washing place.
  const zf = F - 0.6, gw = 2.6, bw = w / 2 - 0.4; boundary(U, -bw, zf, -gw - 0.55, zf, 1.35, 'plaster', white, green); boundary(U, gw + 0.55, zf, bw, zf, 1.35, 'plaster', white, green); boundary(U, -bw, -d / 2 + 0.6, -bw, zf, 1.35, 'plaster', white, green); boundary(U, bw, -d / 2 + 0.6, bw, zf, 1.35, 'plaster', white, green);
  for (const s of [-1, 1]) { S.m('plaster', white); S.box(s * (gw + 0.28), -0.8, zf, 0.7, 4.3, 0.8, 31); S.m('paint', green); S.box(s * (gw + 0.28), 3.4, zf, 0.86, 0.14, 0.96, 63); dome(S, s * (gw + 0.28), 3.54, zf, 0.34, 0.6, white, '#d8b868'); U.solid(s * (gw + 0.28), zf, 0.36, 0.42, 3.5, 'brick'); }
  S.at(0, 0, zf); arcade(S, -gw, gw, 0, 4.1, 0.2, 0.4, 1, 4.6, 1.55, 0.06, 'plaster', white, green); S.end(); const b = signs.boards.mosque[0]; S.m('sign'); S.glow = 0.05; S.pic(0, 4.1, zf + 0.22, 3.6, 0.9, b.uv); S.glow = 0; S.m('paint', green); S.box(0, 5.0, zf + 0.1, 3.9, 0.1, 0.4); S.box(0, 4.0, zf + 0.1, 3.9, 0.1, 0.4); S.m('plaster', white); S.box(0, 4.1, zf + 0.05, 3.8, 0.9, 0.24, 63);
  { const x = -bw + 1.5; S.m('tiles', '#bcd0c4'); S.box(x, 0, 6.2, 0.7, 0.55, 5, 31); S.m('tin', '#fff'); S.at(x + 0.2, 2.5, 6.2, 0, 0, -0.12).box(0, 0, 0, 2.6, 0.04, 5.8, 63).end(); for (const z of [3.6, 8.8]) { S.m('concrete', '#e2dccc'); S.box(x + 1.2, 0, z, 0.2, 2.4, 0.2, 15); } D.m('metal', '#c8c4b8'); for (let i = 0; i < 6; i++) { D.bar(x + 0.34, 0.75, 4.2 + i * 0.8, x + 0.55, 0.72, 4.2 + i * 0.8, 0.018, 5); D.m('tiles', '#d8d2c2'); D.box(x + 0.95, 0, 4.2 + i * 0.8, 0.32, 0.25, 0.32); D.m('metal', '#c8c4b8'); } S.m('tiles', '#c4d6ca'); S.box(x, 0.55, 6.2, 0.14, 0.5, 5, 31); U.solid(x, 6.2, 0.5, 2.6, 1, 'concrete'); }
  U.lamp(0, 5.3, zf + 0.7, 'white', 1.0, { tube: 1.2, halo: false }); S.m('metal', '#8a8a84'); for (const s of [-1, 1]) S.bar(s * 0.5, 5.33, zf + 0.7, s * 0.5, 5.1, zf + 0.1, 0.014, 4, 0.014, false); U.solid(0, (z0 + z1) / 2, hx + 0.5, (z1 - z0) / 2 + 0.5, 9, 'brick');
  for (let i = 0; i < 5; i++) U.decal('leaves', (rng() - 0.5) * 18, 4 + rng() * 8, 3, 3, rng() * 6);
}

// ---------------------------------------------------------------- rickshaw garage
export function garage(U, lot) {
  const { S, D, rng, G, signs } = U, w = lot.w - 0.4, d = 8, hw = w / 2, F = lot.d / 2 - 1.6, B = F - d, H = 3.6;
  S.m('concrete', dim('#c9c2b2', 0.8)); S.box(0, -0.8, (F + B) / 2, w, 0.94, d, 31); const y = 0.14;
  apron(U, -hw, F, hw, lot.d / 2 + 0.8, 'concrete', '#c9bfac', 0.06, 2.5);
  S.m('brick'); S.wall(hw, F, hw, B, y, H, 3, 2); S.wall(-hw, B, -hw, F, y, H, 3, 2); S.wall(hw, B, -hw, B, y, H, 3, 2);
  U.room = { z1: F, fade: d, y0: y, y1: H + 0.8 }; U.inside(true);
  S.m('concrete', dim('#8a8070', 0.8)); S.slab(-hw + 0.15, B + 0.15, hw - 0.15, F, y + 0.01, 4, 4); S.m('plaster', '#a9b8a8'); S.wall(-hw + 0.15, B + 0.15, hw - 0.15, B + 0.15, y, H, 5, 3); S.wall(hw - 0.15, B + 0.15, hw - 0.15, F, y, H, 4, 3); S.wall(-hw + 0.15, F, -hw + 0.15, B + 0.15, y, H, 4, 3); S.m('tin', '#a8a49a'); S.quad(-hw, H - 0.05, B, hw, H - 0.05, B, hw, H + 0.75, F, -hw, H + 0.75, F);
  U.at(0, 0, B + 0.2); shelves(U, w * 0.55, y + 0.6, 4, 0.42, 0.32, ['boxes', 'cans', 'boxes']); U.end();
  // Tool board and bench on the right, frames and wheels on the left.
  S.m('wood', '#7a6040'); S.cbox(-hw + 0.75, y, B + 3.4, 0.75, 0.85, 3.4); S.at(-hw + 0.18, y + 1.25, B + 3.4, Math.PI / 2); S.m('paint', '#2f5f6a'); S.box(0, 0, 0, 2.8, 1.25, 0.04, 31); D.at(-hw + 0.18, y + 1.25, B + 3.4, Math.PI / 2); for (let i = 0; i < 13; i++) { D.m('metal', dim('#b8b4aa', 0.8 + rng() * 0.3)); const x = -1.25 + i * 0.21, l = 0.25 + rng() * 0.35; D.box(x, 0.95 - l, 0.03, 0.03, l, 0.02); D.box(x, 0.95 - l * 0.1, 0.03, 0.08, 0.06, 0.025); } D.end(); S.end();
  for (let i = 0; i < 6; i++) { D.m('metal', '#8a857a'); D.box(-hw + 0.65 + rng() * 0.3, y + 0.86, B + 2.1 + i * 0.5, 0.12 + rng() * 0.2, 0.08 + rng() * 0.1, 0.1 + rng() * 0.15); }
  for (let i = 0; i < 7; i++) { S.at(hw - 0.2 - i * 0.045, y + 0.34 + (i % 2) * 0.02, B + 1.6 + i * 0.36, Math.PI / 2, 0, 0.08); wheel(S, 0.33); S.end(); } for (let i = 0; i < 10; i++) S.stamp(i % 3 ? G.bikeTyre : G.tyre, hw - 0.25 - (i % 2) * 0.12, 2.2 + (i % 3) * 0.35, B + 0.9 + i * 0.62, Math.PI / 2, 1);
  // Painted back panels waiting to be fitted.
  signs.panels.forEach((r, i) => { S.at(-1.0 + i * 1.7, y, B + 1.5 + i * 0.25, (i - 0.5) * 0.3, -0.2); S.m('sign'); S.pic(0, 0.05, 0.02, 1.35, 0.95, r); S.m('metal', '#b8b4aa'); S.box(0, 0, 0, 1.42, 1.02, 0.03, 63); S.end(); });
  // A stripped rickshaw frame up on blocks, wheels off.
  U.at(0.9, y, F - 2.6, 0.5); S.m('brick'); S.box(-0.5, 0, -0.6, 0.25, 0.32, 0.25); S.box(0.5, 0, -0.6, 0.25, 0.32, 0.25); S.m('paint', '#b8382a'); const b3 = (a, c, r = 0.022) => S.bar(...a, ...c, r, 5); b3([-0.55, 0.36, -0.6], [0.55, 0.36, -0.6], 0.025); for (const s of [-1, 1]) { b3([s * 0.42, 0.4, -1.0], [s * 0.42, 0.4, 0.2]); b3([s * 0.42, 0.4, 0.2], [0, 0.42, 0.75]); b3([s * 0.42, 0.4, -1.0], [s * 0.42, 1.0, -1.05]); b3([s * 0.42, 0.75, -0.95], [s * 0.42, 0.75, -0.35]); } b3([-0.42, 1.0, -1.05], [0.42, 1.0, -1.05]); b3([0, 0.42, 0.75], [0, 0.95, 0.55]); b3([0, 0.42, 0.75], [0, 0.9, 1.35]); b3([0, 0.9, 1.35], [0, 0.35, 1.55]); S.m('metal', '#b8b4aa'); b3([-0.28, 1.1, 1.25], [0.28, 1.1, 1.25], 0.013); b3([0, 0.9, 1.35], [0, 1.1, 1.28], 0.015); S.m('wood', '#8a6c48'); S.box(0, 0.42, -0.4, 0.9, 0.03, 1.1); U.end();
  U.lamp(-1.6, H - 0.7, F - 2.2, 'white', 2.0, { tube: 1.2 }); U.lamp(1.8, H - 0.9, F - 4.6, 'bulb', 1.6, { wire: 1.0 }); U.inside(false);
  // Front: posts, beam, sign, roof.
  for (const x of [-hw + 0.15, 0, hw - 0.15]) { S.m('concrete', '#c9b9a0'); S.box(x, y - 0.4, F - 0.12, 0.26, H + 0.9, 0.26, 15); } S.m('tinpaint', '#4f8a78'); S.box(0, H - 0.15, F + 0.02, w, 0.95, 0.06, 3); const bd = signs.boards.garage[0], sw = Math.min(6.4, w * 0.62); S.at(0, H - 0.35, F + 0.14, 0, 0.08); S.m('wood', '#5a4632'); S.box(0, -0.04, -0.05, sw + 0.1, sw / 4 + 0.08, 0.05, 31); S.m('sign'); S.glow = 0.04; S.pic(0, 0, 0, sw, sw / 4, bd.uv); S.glow = 0; S.end(); U.lamp(-sw * 0.3, H + 1.45, F + 0.7, 'warm', 1.2, {}); U.lamp(sw * 0.3, H + 1.45, F + 0.7, 'warm', 1.2, {});
  S.m('rusty', dim('#fff', 0.95)); S.quad(-hw - 0.3, H + 0.86, F + 0.5, hw + 0.3, H + 0.86, F + 0.5, hw + 0.3, H, B - 0.3, -hw - 0.3, H, B - 0.3); S.quad(hw + 0.3, H + 0.83, F + 0.5, -hw - 0.3, H + 0.83, F + 0.5, -hw - 0.3, H - 0.03, B - 0.3, hw + 0.3, H - 0.03, B - 0.3); S.m('brick'); for (const s of [1, -1]) s > 0 ? S.tri(hw, H, F, hw, H, B, hw, H + 0.82, F) : S.tri(-hw, H, B, -hw, H, F, -hw, H + 0.82, F);
  // Outside: a stack of tyres, a bench, an air pump, oil on the ground.
  for (let i = 0; i < 5; i++) S.stamp(G.tyre, hw - 0.6, 0.12 + i * 0.15, F + 0.75, 0, 1, null, Math.PI / 2); S.stamp(G.bicycle, -hw + 1.1, 0.05, F + 1.0, Math.PI / 2 + 0.3, 1, '#2f5f96'); S.stamp(G.bench, 1.8, 0.05, F + 1.1, 0, 1); S.m('paint', '#2f6fa8'); S.at(-hw + 2.6, 0.35, F + 0.6, Math.PI / 2 + 0.2, 0, Math.PI / 2).cyl(0, -0.45, 0, 0.2, 0.2, 0.9, 10).end();
  U.decal('oil', 0.6, F + 1.4, 3.2, 2.6, 1); U.decal('oil', -2, F + 1.8, 2, 2, 3); U.decal('pool', 0, F + 1.6, 12, 8, 0, '#ffe0b0', 1);
  U.solid(0, B + 0.1, hw, 0.15, H, 'brick'); for (const s of [-1, 1]) U.solid(s * (hw - 0.08), (F + B) / 2, 0.12, d / 2, H, 'brick'); U.solid(-hw + 0.75, B + 3.4, 0.4, 1.7, 1, 'wood'); U.solid(0, F - 0.12, 0.16, 0.16, H, 'concrete');
}

// ---------------------------------------------------------------- bus stand
export function busStand(U, lot) {
  const { S, D, T, rng, G, signs } = U, w = lot.w, d = lot.d, F = d / 2, B = -d / 2;
  apron(U, -w / 2 + 0.5, B + 0.5, w / 2 - 0.5, F + 1.5, 'concrete', '#ded3bd', 0.05, 4);
  for (let i = 0; i < 6; i++) apron(U, -19.5 + i * 6.4, -2.2, -19.36 + i * 6.4, F - 3.5, 'paint', '#d8d2c0', 0.065, 4); // painted bays
  // Painted back wall: wall advertisements in the old style.
  boundary(U, -w / 2 + 0.6, B + 0.7, w / 2 - 0.6, B + 0.7, 2.6, 'plaster', '#d9d0b4', '#a83a2c'); const ads = signs.boards.banner.concat(signs.boards.busstand); for (let i = 0; i < 6; i++) { S.m('sign', dim('#fff', 0.82)); const x = -w / 2 + 5 + i * 7.1; S.pic(x, 0.55, B + 0.8, 6.2, 1.55, ads[i % ads.length].uv); }
  boundary(U, w / 2 - 0.6, B + 0.7, w / 2 - 0.6, 2, 1.5, 'brick', '#fff', '#b8aa90'); boundary(U, -w / 2 + 0.6, B + 0.7, -w / 2 + 0.6, 2, 1.5, 'brick', '#fff', '#b8aa90');
  // Passenger shelter: long tin roof on steel posts, slatted benches.
  { const x0 = -20, x1 = -1.5, z = B + 5.2, L = x1 - x0, cx = (x0 + x1) / 2; S.m('concrete', '#c9bfa8'); S.box(cx, -0.6, z, L, 0.82, 4.4, 31); const y = 0.22; for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { S.m('paint', '#2f6f5a'); S.bar(x0 + 0.5 + i * (L - 1) / 5, y, z + s * 1.75, x0 + 0.5 + i * (L - 1) / 5, y + (s > 0 ? 3.1 : 2.8), z + s * 1.75, 0.06, 8); if (s > 0) U.solid(x0 + 0.5 + i * (L - 1) / 5, z + 1.75, 0.09, 0.09, 3, 'metal', { breakable: 5200 }); }
    S.m('tinpaint', '#5f8f9a'); S.quad(x0 - 0.4, y + 3.15, z + 2.7, x1 + 0.4, y + 3.15, z + 2.7, x1 + 0.4, y + 2.7, z - 2.4, x0 - 0.4, y + 2.7, z - 2.4); S.quad(x1 + 0.4, y + 3.12, z + 2.7, x0 - 0.4, y + 3.12, z + 2.7, x0 - 0.4, y + 2.67, z - 2.4, x1 + 0.4, y + 2.67, z - 2.4); S.m('paint', '#a83a2c'); S.box(cx, y + 3.02, z + 2.7, L + 0.8, 0.34, 0.05); const b = signs.boards.busstand[0]; S.at(cx, y + 3.3, z + 2.68, 0, 0.04); S.m('wood', '#5a4632'); S.box(0, -0.03, -0.05, 7.3, 1.86, 0.05, 31); S.m('sign'); S.glow = 0.08; S.pic(0, 0, 0, 7.2, 1.8, b.uv); S.glow = 0; S.end();
    U.awn = { x0, x1, z0: z - 2.4, z1: z + 2.7, y: 3.4 }; for (let i = 0; i < 4; i++) { S.m('concrete', '#c9bfa8'); const x = x0 + 2.6 + i * 4.5; S.cbox(x, y, z - 1.0, 3.4, 0.42, 0.5); S.m('wood', '#8a6c48'); S.box(x, y + 0.42, z - 1.0, 3.3, 0.04, 0.48); U.lamp(x, y + 2.6, z, i % 2 ? 'white' : 'tube', 1.6, { tube: 1.1 }); } sackStack(U, x0 + 1.6, z + 0.6, y, 2, 2, 'sackPlain'); for (let i = 0; i < 4; i++) S.stamp(rng.pick([G.crate, G.basket, G.sackShut]), x0 + 5 + i * 3.2, y, z + 0.5 + rng(), rng() * 6, 1, '#c9b48c'); U.solid(cx, z - 1.2, L / 2, 0.55, 0.9, 'concrete'); }
  // Ticket counters: a row of booths with barred windows.
  { const x0 = 3, n = 4, bw = 3.6, z = B + 3.4, dd = 4.2, h = 3.0; S.m('concrete', '#c4b89e'); S.box(x0 + n * bw / 2, -0.6, z, n * bw + 0.5, 0.8, dd + 0.5, 31); const y = 0.2, zf = z + dd / 2; S.m('plaster', '#c9b06a'); S.wall(x0 + n * bw, zf, x0 + n * bw, z - dd / 2, y, y + h, 3, 2); S.wall(x0, z - dd / 2, x0, zf, y, y + h, 3, 2); S.wall(x0 + n * bw, z - dd / 2, x0, z - dd / 2, y, y + h, 4, 2); S.m('concrete', '#c9c0ac'); S.box(x0 + n * bw / 2, y + h, z + 0.4, n * bw + 0.3, 0.14, dd + 1.1);
    for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * bw, c = ['#4f8f86', '#b8604a', '#7a9a5a', '#5f7fa8'][i]; S.m('plaster', c); S.quad(x - bw / 2, y, zf, x + bw / 2, y, zf, x + bw / 2, y + 0.95, zf, x - bw / 2, y + 0.95, zf); S.quad(x - bw / 2, y + 1.95, zf, x + bw / 2, y + 1.95, zf, x + bw / 2, y + h, zf, x - bw / 2, y + h, zf); for (const s of [-1, 1]) S.box(x + s * (bw / 2 - 0.35), y + 0.95, zf - 0.1, 0.7, 1.0, 0.2, 13); S.m('concrete', '#ddd4c0'); S.box(x, y + 0.9, zf + 0.1, 2.5, 0.06, 0.4); S.m('cable', '#2f3f3a'); for (let k = -5; k <= 5; k++) S.bar(x + k * 0.19, y + 0.95, zf - 0.03, x + k * 0.19, y + 1.95, zf - 0.03, 0.012, 3, 0.012, false); const bd = signs.boards.ticket[i % signs.boards.ticket.length]; S.m('sign'); S.at(x, y + 2.05, zf + 0.08, 0, 0.1).pic(0, 0, 0, bw * 0.92, bw * 0.23, bd.uv).end(); D.m('sign'); D.pic(x + 1.35, y + 0.2, zf + 0.015, 0.36, 0.72, rng.pick(signs.posters)); }
    U.room = { z1: zf, fade: 3, y0: y, y1: y + h }; U.inside(true); S.m('plaster', '#b9c0a8'); S.wall(x0 + 0.1, z - 0.6, x0 + n * bw - 0.1, z - 0.6, y, y + h, 8, 2); for (let i = 0; i < n; i++) U.lamp(x0 + (i + 0.5) * bw, y + 2.3, z + 0.9, 'white', 1.2, { tube: 0.8 }); U.inside(false); U.solid(x0 + n * bw / 2, z, n * bw / 2 + 0.1, dd / 2 + 0.1, 3.4, 'brick'); }
  // Name board on posts by the road, drums, oil where the buses stand.
  { const x = w / 2 - 3.2, z = F - 1.5; for (const s of [-1, 1]) { S.m('metal', '#8a8a84'); S.bar(x + s * 2.1, -0.4, z, x + s * 2.1, 4.8, z, 0.06, 8); U.solid(x + s * 2.1, z, 0.1, 0.1, 4, 'metal', { breakable: 4200 }); } S.glow = 0.05; for (const s of [1, -1]) { S.m('sign'); S.at(x, 3.4, z + s * 0.08, s > 0 ? 0 : Math.PI).pic(0, 0, 0, 4.8, 1.2, signs.boards.busstand[0].uv).end(); } S.glow = 0; S.m('wood', '#5a4632'); S.box(x, 3.36, z, 4.9, 1.28, 0.1); U.lamp(x, 4.9, z + 0.6, 'white', 2.0, {}); }
  for (let i = 0; i < 9; i++) { U.decal(i % 3 ? 'oil' : 'mud', -w / 2 + 4 + rng() * (w - 8), 1 + rng() * 9, 3 + rng() * 2.4, 2.6 + rng() * 2, rng() * 6); U.decal(['paper', 'poly', 'peel', 'paan'][i % 4], -w / 2 + 4 + rng() * (w - 8), B + 7 + rng() * 14, 3, 3, rng() * 6); } for (let i = 0; i < 5; i++) U.decal('tracks', -16 + i * 8, 5, 6, 12, 0, '#fff', 0.7); U.decal('pool', -11, B + 8, 26, 12, 0, '#d8ecff', 0.8); U.decal('pool', 10, B + 7.5, 20, 9, 0, '#d8ecff', 0.8);
}

// ---------------------------------------------------------------- petrol pump
export function pump(U, lot) {
  const { S, D, rng, G, signs } = U, w = lot.w, d = lot.d, F = d / 2, B = -d / 2, z = 1.4, H = 4.9, cw = 13, cd = 7.5;
  apron(U, -w / 2 + 0.4, B + 0.4, w / 2 - 0.4, F + 4.5, 'concrete', '#d9d2c2', 0.06, 4);
  // Canopy.
  for (const s of [-1, 1]) for (const q of [-1, 1]) { S.m('paint', '#d8d4c8'); S.box(s * 3.6, -0.4, z + q * 0.0 + q * 0.18, 0.32, H + 0.4, 0.32, 15); } S.m('paint', '#e6e3d8'); S.box(0, H, z, cw, 0.75, cd, 15); S.m('tin', '#c8c4b8'); S.box(0, H + 0.7, z, cw - 0.3, 0.04, cd - 0.3, 16); S.m('flat', '#d8d6cc'); S.slab(-cw / 2, z - cd / 2, cw / 2, z + cd / 2, H, 4, 3, false); S.m('paint', '#1f6b45'); S.box(0, H + 0.08, z, cw + 0.05, 0.22, cd + 0.05, 15); S.m('paint', '#c23a2a'); S.box(0, H + 0.3, z, cw + 0.05, 0.09, cd + 0.05, 15);
  const bd = signs.boards.pump[0]; S.glow = 0.12; for (const s of [1, -1]) S.m('sign').at(0, H + 0.72, z + s * (cd / 2 + 0.03), s > 0 ? 0 : Math.PI).pic(0, 0, 0, 5.6, 1.4, bd.uv).end(); S.glow = 0; S.m('wood', '#444'); S.box(0, H + 0.7, z + cd / 2 - 0.03, 5.7, 1.45, 0.08); S.box(0, H + 0.7, z - cd / 2 + 0.03, 5.7, 1.45, 0.08);
  U.awn = { x0: -cw / 2, x1: cw / 2, z0: z - cd / 2, z1: z + cd / 2, y: 5 }; for (const x of [-4.4, 0, 4.4]) for (const q of [-1, 1]) U.lamp(x, H - 0.05, z + q * 1.9, 'white', 2.6, { tube: 1.2 });
  // Two islands with two pumps each.
  for (const s of [-1, 1]) { S.m('concrete', '#d8d0bc'); S.cbox(s * 3.6, 0, z, 1.15, 0.24, 4.4, 0.04); S.m('paint', '#e0b81c'); for (let i = 0; i < 6; i++) S.box(s * 3.6, 0.03, z - 1.95 + i * 0.78, 1.17, 0.14, 0.36, 12); for (const q of [-1, 1]) { const pz = z + q * 1.35, c = s > 0 ? '#c23a2a' : '#2f6fa8'; S.m('paint', c, 0.7); S.cbox(s * 3.6, 0.24, pz, 0.72, 1.55, 0.5, 0.04); S.m('paint', '#e8e4d8'); S.box(s * 3.6, 0.24, pz, 0.74, 0.35, 0.52, 15); S.m('flat', '#10181a', 0.3); for (const e of [-1, 1]) S.at(s * 3.6 + e * 0.365, 1.15, pz, e * Math.PI / 2).box(0, 0, 0, 0.36, 0.34, 0.01, 1).end(); D.m('flat', '#b8f0c0'); D.glow = 0.35; for (const e of [-1, 1]) D.at(s * 3.6 + e * 0.375, 1.28, pz, e * Math.PI / 2).box(0, 0, 0, 0.26, 0.07, 0.006, 1).end(); D.glow = 0; D.m('flat', '#151515'); for (const e of [-1, 1]) { D.bar(s * 3.6 + e * 0.38, 0.95, pz + 0.18, s * 3.6 + e * 0.5, 0.45, pz + 0.22, 0.018, 5); D.bar(s * 3.6 + e * 0.5, 0.45, pz + 0.22, s * 3.6 + e * 0.4, 1.1, pz - 0.2, 0.018, 5); D.box(s * 3.6 + e * 0.4, 1.0, pz - 0.2, 0.07, 0.2, 0.05); } } U.solid(s * 3.6, z, 0.6, 2.2, 5, 'concrete'); S.stamp(G.bucket, s * 3.6, 0.24, z, 0, 1, '#c23a2a'); }
  // Office with a verandah, price board, drums.
  { const ox = 0, oz = B + 4.2, ow = 11, od = 5, y = 0.25, h = 3.1, zf = oz + od / 2; S.m('concrete', '#c9c0ac'); S.box(ox, -0.6, oz, ow + 0.6, 0.85, od + 1.6, 31); S.m('plaster', '#d8d2b8'); S.wall(ow / 2, zf, ow / 2, oz - od / 2, y, y + h, 3, 2); S.wall(-ow / 2, oz - od / 2, -ow / 2, zf, y, y + h, 3, 2); S.wall(ow / 2, oz - od / 2, -ow / 2, oz - od / 2, y, y + h, 3, 2); S.wall(-ow / 2, zf, ow / 2, zf, y, y + h, 6, 2); S.m('concrete', '#d8d2c4'); S.box(ox, y + h, oz + 0.4, ow + 0.6, 0.16, od + 1.4); S.m('paint', '#1f6b45'); S.box(ox, y + h - 0.02, zf + 0.72, ow + 0.6, 0.2, 0.05);
    for (const [x, dw, dh, yy] of [[-3.4, 2.2, 1.3, 0.9], [3.4, 2.2, 1.3, 0.9]]) { S.m('paint', '#e6e2d4'); S.box(x, y + yy - 0.06, zf + 0.02, dw + 0.12, dh + 0.12, 0.05, 31); S.m('flat', '#20303a', 0.15); S.box(x, y + yy, zf + 0.04, dw, dh, 0.03, 1); D.m('paint', '#5a5a52'); for (let i = 1; i < 8; i++) D.box(x - dw / 2 + i * dw / 8, y + yy, zf + 0.09, 0.018, dh, 0.018); } S.m('wood', '#7a5a3a'); S.box(0, y, zf + 0.03, 1.1, 2.15, 0.05, 13); S.m('sign'); S.pic(0, y + 2.3, zf + 0.06, 2.4, 0.6, signs.boards.pump[0].uv); U.lamp(0, y + 2.9, zf + 0.5, 'white', 1.6, { tube: 1.0 }); U.solid(ox, oz, ow / 2 + 0.1, od / 2 + 0.1, 3.4, 'brick'); }
  { const x = w / 2 - 2, zz = F - 1.2; S.m('metal', '#9a9a94'); S.box(x, -0.4, zz, 0.28, 6.4, 0.28, 15); S.m('paint', '#1f6b45'); S.box(x, 3.4, zz, 2.6, 2.5, 0.3, 63); for (const s of [1, -1]) { S.at(x, 3.4, zz + s * 0.16, s > 0 ? 0 : Math.PI); S.m('sign'); S.glow = 0.16; S.pic(0, 1.75, 0, 2.5, 0.62, signs.boards.pump[0].uv); S.pic(0, 0.1, 0, 2.3, 1.5, signs.strips.prices.uv(1)); S.glow = 0; S.end(); } U.solid(x, zz, 0.2, 0.2, 6, 'metal'); U.lamp(x, 3.2, zz + 0.4, 'white', 1.4, {}); }
  for (let i = 0; i < 7; i++) S.stamp(G.drum, -w / 2 + 2 + (i % 4) * 0.62, 0.05, B + 3 + Math.floor(i / 4) * 0.64, rng() * 6, 1, rng.pick(['#2f5f96', '#a8382a', '#3a6a4a'])); U.solid(-w / 2 + 2.9, B + 3.3, 1.25, 0.65, 0.9, 'metal'); for (let i = 0; i < 3; i++) S.stamp(G.tyre, w / 2 - 3, 0.12 + i * 0.15, B + 3, 0, 1.15, null, Math.PI / 2);
  for (let i = 0; i < 7; i++) U.decal('oil', -7 + rng() * 14, -2 + rng() * 8, 2.4 + rng() * 2, 2.2, rng() * 6); U.decal('pool', 0, z, 22, 15, 0, '#e8f2ff', 1); U.decal('shadeBox', 0, z, cw + 1, cd + 1, 0, '#fff', 0.5);
}
export { teaFront, hangings };
