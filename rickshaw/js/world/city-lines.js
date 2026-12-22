// Electricity: poles, sagging wires and transformers, along every country road
// and through the town, plus road signs, hoardings and culvert walls beside the
// highways. A pole that is hit hard falls and drags its wires down with it.

import * as THREE from 'three';
import { makeRng, hash } from '../core/util.js';
import { CityBuilder, K, xf, col, shade, swing } from './city-kit.js';
import { CHUNK } from './chunks.js';
import { HALF } from './layout.js';

const CONC = col('#a29d90'), STEEL = col('#7f8587'), RUST = col('#6e4028'), PORC = col('#5a2c1c'), WOOD = col('#6f5a44'), BLACK = [0.012, 0.012, 0.013];

// ------------------------------------------------------------------ wires
/** Thin strips that always face the camera and never get thinner than a pixel: they fade instead. */
export function createWireMaterial(ctx) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uH: { value: 720 } }]),
    vertexShader: /* glsl */`
      attribute vec3 dir, color; attribute vec2 par; varying vec3 vC, vV; varying float vA, vS; uniform float uH;
      #include <fog_pars_vertex>
      void main(){
        vec4 mvPosition=viewMatrix*vec4(position,1.); vec3 d=normalize((viewMatrix*vec4(dir,0.)).xyz), n=cross(d,normalize(mvPosition.xyz)); n/=max(length(n),1e-3);
        float px=2.*max(-mvPosition.z,.05)/(projectionMatrix[1][1]*uH), w=max(par.y*.5,px*.8), k=par.y*.5/w;
        vA=sqrt(k)*smoothstep(520.,240.,-mvPosition.z); vS=par.x; vC=color; mvPosition.xyz+=n*par.x*w*1.35; vV=mvPosition.xyz;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vC, vV; varying float vA, vS;
      #include <fog_pars_fragment>
      // A fallen cable right in front of the camera fades out instead of barring the view.
      void main(){ float e=(1.-smoothstep(.55,1.,abs(vS)))*smoothstep(1.4,5.2,length(vV)); float top=.65+.35*vS; gl_FragColor=vec4(vC*(uHorizon*1.1+uSunCol*.35*top),vA*e);
        #include <fog_fragment>
      }`,
  });
  m.name = 'cityWire';
  m.userData.noCast = true;
  return m;
}

export class WireBuilder {
  constructor() { this.pos = []; this.dir = []; this.par = []; this.col = []; this.idx = []; this.n = 0; }
  /** Hanging wire from a to b ([x,y,z]). Returns a record that can be moved later. */
  add(a, b, sag, width = 0.014, color = BLACK, segs = 8) {
    const s = { v0: this.n, segs, a: [...a], b: [...b], sag };
    for (let i = 0; i <= segs; i++) for (const k of [-1, 1]) { this.pos.push(0, 0, 0); this.dir.push(0, 0, 0); this.par.push(k, width); this.col.push(color[0], color[1], color[2]); }
    for (let i = 0; i < segs; i++) { const o = s.v0 + i * 2; this.idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    this.n += (segs + 1) * 2;
    layWire(s, this.pos, this.dir);
    return s;
  }
  finish(material, group) {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('dir', new THREE.Float32BufferAttribute(this.dir, 3)); g.setAttribute('par', new THREE.Float32BufferAttribute(this.par, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1)); g.computeBoundingSphere(); g.boundingSphere.radius += 6;
    const mesh = new THREE.Mesh(g, material); mesh.matrixAutoUpdate = false; mesh.renderOrder = 4; mesh.name = 'wires'; group.add(mesh);
    return mesh;
  }
}
function layWire(s, pos, dir) {
  const { a, b, sag, segs, v0 } = s, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, y = a[1] + dy * t - sag * 4 * t * (1 - t), o = (v0 + i * 2) * 3;
    for (let k = 0; k < 6; k += 3) { pos[o + k] = a[0] + dx * t; pos[o + k + 1] = y; pos[o + k + 2] = a[2] + dz * t; dir[o + k] = dx; dir[o + k + 1] = dy - sag * 4 * (1 - 2 * t); dir[o + k + 2] = dz; }
  }
}
const tmp = new THREE.Vector3();
/** Re-hangs a wire after one of its ends has moved. */
export function moveWire(mesh, s) {
  const g = mesh.geometry.attributes, n = (s.segs + 1) * 6;
  layWire(s, g.position.array, g.dir.array);
  for (const k of ['position', 'dir']) { g[k].addUpdateRange(s.v0 * 3, n); g[k].needsUpdate = true; }
}

// ------------------------------------------------------------------ pole models
/** Where wires hold on, in the pole's frame (x along the cross-arm). */
export const HOLD = { conc: [[-0.72, 8.35, 0], [0, 8.86, 0], [0.72, 8.35, 0], [0, 7.35, 0.13]], wood: [[-0.6, 7.45, 0], [0.6, 7.45, 0], [0, 7.95, 0], [0.12, 6.7, 0]], town: [[-0.78, 8.95, 0], [0, 9.4, 0], [0.78, 8.95, 0], [0.2, 7.6, 0]] };

export function pole(b, type, r, { lamp = 0, transformer = false, mat = null } = {}) {
  const P = mat || b.M.paint;
  if (type === 'wood') { b.cyl(P, 0.135, 0.085, 8.4, 7, xf(0, 3.7, 0), shade(WOOD, r.range(0.75, 1.1)), true); b.bx(P, -0.72, 7.24, -0.05, 0.72, 7.35, 0.05, shade(WOOD, 0.8)); }
  else {
    const H = type === 'town' ? 9.3 : 8.7, c = shade(CONC, r.range(0.82, 1.08)), k = type === 'town' ? 0.19 : 0.16;
    b.cyl(P, k, 0.095, H + 0.6, 7, xf(0, H / 2 - 0.3, 0), c, true); b.cyl(P, k + 0.012, k + 0.006, 0.34, 8, xf(0, 1.7, 0), shade(c, 0.55), false);
    const y = type === 'town' ? 8.78 : 8.18; b.bx(P, -0.86, y - 0.05, -0.05, 0.86, y + 0.05, 0.05, STEEL, 'xXYyZz'); b.bar(P, [-0.5, y, 0.02], [0, y - 0.55, 0.1], 0.02, 4, STEEL); b.bar(P, [0.5, y, 0.02], [0, y - 0.55, 0.1], 0.02, 4, STEEL);
  }
  for (const [x, y, z] of HOLD[type]) b.cyl(P, 0.05, 0.028, 0.16, 5, xf(x, y - 0.06, z), PORC, false);
  if (transformer) { // steel tank with cooling fins on a platform
    b.bx(P, -0.75, 4.55, 0.1, 0.75, 4.68, 0.95, RUST); b.bx(P, -0.42, 4.68, 0.2, 0.42, 5.75, 0.82, col('#7d8688')); for (let i = 0; i < 6; i++) b.bx(P, -0.34 + i * 0.125, 4.8, 0.82, -0.31 + i * 0.125, 5.6, 0.96, col('#6e7779'), 'xXZYy'); for (const x of [-0.26, 0, 0.26]) { b.cyl(P, 0.045, 0.03, 0.34, 6, xf(x, 5.92, 0.5), PORC); b.bar(P, [x, 6.08, 0.5], [x * 2.6, HOLD[type][0][1] - 0.2, 0.05], 0.008, 3, BLACK); } b.bx(P, 0.28, 1.5, 0.12, 0.72, 2.2, 0.42, col('#5f6b62')); b.bar(P, [0.5, 2.2, 0.2], [0.42, 4.6, 0.3], 0.03, 5, BLACK);
  }
  if (lamp) { b.bar(P, [0, 6.4, 0], [lamp * 1.5, 7.05, 0], 0.032, 6, STEEL); const x = lamp * 1.6; b.bx(P, x - 0.3, 7.02, -0.12, x + 0.3, 7.13, 0.12, col('#8d9294')); b.lit(7, (m) => b.bx(m, x - 0.24, 7.0, -0.09, x + 0.24, 7.02, 0.09, col('#ffd9a0'), 'y')); }
}

// ------------------------------------------------------------------ the country network
export function createLines(ctx, M, toppler) {
  const { layout: L, terrain, q } = ctx, lines = [], buckets = new Map(), key = (x, z) => Math.floor((x + HALF) / CHUNK) * 1000 + Math.floor((z + HALF) / CHUNK), o = {}, ra = {};
  const at = (x, z) => { const k = key(x, z); let a = buckets.get(k); if (!a) buckets.set(k, (a = { poles: [], props: [] })); return a; };
  const okay = (road, x, z) => {
    const f = L.occAt(x, z); if (f & (L.OCC.WATER | L.OCC.LOT | L.OCC.RAIL | L.OCC.RESERVED)) return false;
    const n = L.roadAt(x, z, ra); return !n || n.road === road || n.edge > n.road.sh + 1;
  };
  for (const road of L.roads) {
    if (road.type !== 'highway' && road.type !== 'bandh' && road.type !== 'rural') continue;
    const side = hash(road.index, 5) < 0.5 ? -1 : 1, lat = side * (road.hw + road.sh + 1.6), type = road.type === 'highway' ? 'conc' : hash(road.index, 9) < 0.45 ? 'wood' : 'conc';
    let prev = null;
    for (let s = 24; s < road.length - 20; s += 38) {
      let hit = null;
      for (const d of [0, 4, -4, 8, -8, 12, -12]) {
        const p = L.along(road, s + d, lat, o); if (road.bridges.some((b) => p.s > b.s0 - 9 && p.s < b.s1 + 9)) continue;
        if (okay(road, p.x, p.z)) { hit = { x: p.x, z: p.z, y: Math.min(terrain.height(p.x, p.z), terrain.gridHeight(p.x, p.z)), rot: p.rot, s: p.s }; break; }
      }
      if (!hit) { continue; }
      const id = lines.length, P = { id, road, type: hash(id, 3) < 0.08 ? (type === 'wood' ? 'conc' : 'wood') : type, ...hit, lean: (hash(id, 4) - 0.5) * 0.07, tr: hash(id, 6) < 0.035, next: null, prev: null };
      if (prev && Math.hypot(prev.x - P.x, prev.z - P.z) < 92) { prev.next = P; P.prev = prev; }
      lines.push(P); at(P.x, P.z).poles.push(P); L.reserve(P.x, P.z, 1.6, 1.6); prev = P;
    }
  }

  // --- signs and hoardings along the highways
  const prop = (kind, roadId, s, side, d) => {
    const road = L.road[roadId]; for (const e of [0, 6, -6, 12, -12]) { const p = L.along(road, s + e, side * (road.hw + road.sh + d), o); if (!okay(road, p.x, p.z) || road.bridges.some((b) => p.s > b.s0 - 12 && p.s < b.s1 + 12)) continue; const it = { kind, x: p.x, z: p.z, y: terrain.height(p.x, p.z), rot: p.rot + (side < 0 ? 0 : Math.PI), seed: Math.floor(hash(at(p.x, p.z).props.length + s, road.index) * 1e9) }; L.reserve(p.x, p.z, kind.startsWith('board') ? 8 : 2, 3, p.rot); at(p.x, p.z).props.push(it); return it; } return null;
  };
  // Boards face the traffic that keeps to their side of the road.
  const W = L.road.hwyWest.length, Mi = L.road.hwyMid.length;
  prop('road1', 'hwyWest', W - 520, -1, 0.9); prop('slow', 'hwyWest', W - 300, -1, 0.9); prop('warn1', 'hwyWest', W - 180, -1, 0.7); prop('warn2', 'hwyWest', 900, 1, 0.7);
  prop('road0', 'hwyMid', 360, -1, 0.9); prop('warn0', 'hwyMid', 520, -1, 0.7); prop('road3', 'hwyMid', Mi - 90, -1, 0.9); prop('warn2', 'hwyMid', Mi - 220, -1, 0.7); prop('road1', 'hwyMid', 760, 1, 0.9); prop('slow', 'hwyMid', 420, 1, 0.9); prop('warn0', 'hwyWest', 320, -1, 0.7);
  prop('road2', 'cityS', 240, -1, 0.9); prop('warn1', 'cityS', 760, 1, 0.7); prop('road3', 'hwyEast', 46, 1, 0.9); prop('road0', 'north1', 420, 1, 0.9); prop('warn0', 'east1', 300, -1, 0.7); prop('warn2', 'east1', 620, 1, 0.7);
  prop('board0', 'hwyMid', Mi - 330, -1, 5); prop('board3', 'hwyMid', 470, 1, 5); prop('board2', 'hwyMid', 700, -1, 5.5); prop('board5', 'hwyWest', W - 420, 1, 5); prop('board1', 'hwyWest', 700, -1, 5); prop('board4', 'hwyEast', 130, -1, 5); prop('board3', 'hwyWest', 1000, 1, 5.5); prop('board1', 'hwyMid', Mi - 180, 1, 5);
  for (const [r, s] of [['hwyWest', 420], ['hwyWest', 1120], ['hwyMid', 560], ['hwyMid', 1060], ['hwyEast', 160], ['cityS', 330], ['cityS', 820], ['north1', 300], ['west1', 420], ['east1', 420], ['east1', 800]]) for (const side of [-1, 1]) prop('culvert', r, s, side, 0.15);

  const wireMat = createWireMaterial(ctx), segs = q.mobile ? 6 : 9;
  const debris = (p, i, mat, n, up = 1) => ctx.fx?.debris?.({ pos: new THREE.Vector3(p.x, p.y + up, p.z), vel: i.vel, mat, count: n });

  /** Colliders and falling for one pole. spans: [{ mesh(), wire, end: 'a'|'b' }]. */
  const fell = (chunk, b, pieces, P, mk, spans, holds, light) => {
    const piece = { parts: b.since(mk), x: P.x, y: P.y, z: P.z, h: 8, mode: 'topple' };
    pieces.push(piece);
    piece.onMove = (qq, x, y, z) => { for (const s of spans) { const h = holds[s.i]; swing(qq, x, y, z, piece, h[0], h[1], h[2], tmp); const e = s.wire[s.end]; e[0] = tmp.x; e[1] = Math.max(tmp.y, P.y + 0.1); e[2] = tmp.z; if (s.mesh.m) moveWire(s.mesh.m, s.wire); } };
    chunk.collider({ x: P.x, z: P.z, r: 0.17, y0: P.y - 1, y1: P.y + 8, mat: P.type === 'wood' ? 'wood' : 'concrete', breakable: 6000, onBreak: (i) => { toppler.start(piece, i.vel); if (light) light.off = true; debris(P, i, P.type === 'wood' ? 'wood' : 'concrete', 12); ctx.fx?.sparks?.(new THREE.Vector3(P.x, P.y + 7.6, P.z), new THREE.Vector3(0, 1, 0), 26); } });
    return piece;
  };

  ctx.chunks.add({
    name: 'lines', radius: Math.min(q.viewDist * 0.72, 470),
    *build(chunk) {
      const list = buckets.get(chunk.cx * 1000 + chunk.cz); if (!list) return;
      const b = new CityBuilder(M), w = new WireBuilder(), wm = { m: null }, pieces = [];
      const holdsOf = (P) => { const c = Math.cos(P.rot), s = Math.sin(P.rot); return HOLD[P.type].map(([x, y, z]) => [P.x + x * c + z * s + P.lean * y * c, P.y + y, P.z - x * s + z * c - P.lean * y * s]); };
      let n = 0;
      for (const P of list.poles) {
        const r = makeRng(P.id * 977 + 13), mk = b.mark(), spans = [], H = holdsOf(P);
        b.push(xf(P.x, P.y, P.z, P.rot, 0, -P.lean)); pole(b, P.type, r, { transformer: P.tr && P.type === 'conc' }); b.pop();
        // The chunk that owns a pole also owns the wires on to the next one.
        if (P.next) { const T = holdsOf(P.next), d = Math.hypot(P.x - P.next.x, P.z - P.next.z); for (let i = 0; i < 4; i++) { const wr = w.add(H[i], T[i], d * d * 0.00052 * r.range(0.8, 1.35), i === 3 ? 0.02 : 0.013, BLACK, segs); spans.push({ i, wire: wr, end: 'a', mesh: wm }); (P.next.held ||= new Map()).set(i, { i, wire: wr, end: 'b', mesh: wm }); } }
        fell(chunk, b, pieces, P, mk, { *[Symbol.iterator]() { yield* spans; if (P.held) yield* P.held.values(); } }, H);
        if (++n % 5 === 0) yield;
      }
      for (const p of list.props) { roadside(b, chunk, pieces, p); yield; }
      b.finish(chunk.group, pieces, { cast: true }); wm.m = w.finish(wireMat, chunk.group);
      chunk.onDispose(() => { toppler.drop(pieces); wm.m = null; });
    },
  });

  function roadside(b, chunk, pieces, p) {
    const r = makeRng(p.seed), P = M.paint, A = M.atlases, mk = b.mark(); b.push(xf(p.x, p.y, p.z, p.rot, 0, r.range(-0.03, 0.03)));
    const back = (x0, y0, x1, y1, c = '#8f9290') => b.bx(P, x0, y0, -0.05, x1, y1, -0.025, col(c), 'ZxXyY');
    const face = (rect, x0, y0, x1, y1, z) => b.sign(rect, [x1, y0, -z], [x0, y0, -z], [x0, y1, -z], [x1, y1, -z], { layer: 1, glow: 0.18 });
    const brk = (h, impulse, rr, mode, mat = 'metal') => { b.pop(); const piece = { parts: b.since(mk), x: p.x, y: p.y, z: p.z, h, mode }; pieces.push(piece); chunk.collider({ x: p.x, z: p.z, r: rr, y0: p.y - 1, y1: p.y + h, mat, breakable: impulse, onBreak: (i) => { toppler.start(piece, i.vel); debris(p, i, mat, 6); } }); };
    if (p.kind.startsWith('road')) { for (const x of [-1.05, 1.05]) b.bar(P, [x, -0.8, 0], [x, 3.4, 0], 0.045, 6, STEEL); back(-1.4, 1.75, 1.4, 2.67); face(A.road(+p.kind[4]), -1.4, 1.75, 1.4, 2.67, 0.056); brk(3, 1300, 0.9, 'topple'); }
    else if (p.kind.startsWith('warn')) { b.bar(P, [0, -0.6, 0], [0, 2.75, 0], 0.036, 6, r.chance(0.5) ? STEEL : col('#c9c4b4')); back(-0.42, 1.95, 0.42, 2.79); face(A.warn(+p.kind[4]), -0.42, 1.95, 0.42, 2.79, 0.054); brk(2.7, 420, 0.1, 'fling'); }
    else if (p.kind === 'slow') { for (const x of [-1.2, 1.2]) b.bar(P, [x, -0.8, 0], [x, 2.3, 0], 0.05, 6, STEEL); back(-1.5, 1.2, 1.5, 2.17); face(A.slow, -1.5, 1.2, 1.5, 2.17, 0.056); brk(2.4, 1300, 1, 'topple'); }
    else if (p.kind === 'culvert') { // low brick parapet, plastered, chipped at the ends
      b.fbx(K.BRICK, -0.14, -1.4, -2.6, 0.14, 0.52, 2.6, col('#8a5a48'), 'xXzZ', 0.4, 0.3); b.fbx(K.CONCRETE, -0.2, 0.52, -2.7, 0.2, 0.62, 2.7, shade(CONC, 0.9), 'xXzZYy', 0.1); for (const z of [-2.6, 2.6]) b.fbx(K.PLAIN, -0.2, -1.4, z - 0.2, 0.2, 0.74, z + 0.2, r.chance(0.5) ? col('#d9d4c4') : col('#c2492f'), 'xXzZY', 0.3); b.pop();
      const piece = { parts: b.since(mk), x: p.x, y: p.y, z: p.z, h: 1, mode: 'topple' }; pieces.push(piece);
      chunk.collider({ x: p.x, z: p.z, hx: 0.2, hz: 2.8, rot: p.rot, y0: p.y - 1, y1: p.y + 0.7, mat: 'brick', breakable: 9000, onBreak: (i) => { toppler.start(piece, i.vel); debris(p, i, 'brick', 22, 0.4); } });
    } else { // hoarding on a steel frame
      const w = 9, h = 3.5, y0 = 2.6; for (const x of [-3.6, -1.2, 1.2, 3.6]) { b.bar(P, [x, -1, 0.05], [x, y0 + h, 0.05], 0.06, 6, RUST); b.bar(P, [x, -0.8, 1.9], [x, y0 + h * 0.7, 0.1], 0.045, 5, RUST); } for (const y of [y0 + 0.1, y0 + h * 0.5, y0 + h - 0.1]) b.bar(P, [-w / 2, y, 0.02], [w / 2, y, 0.02], 0.035, 4, RUST); back(-w / 2, y0, w / 2, y0 + h, '#6a625a'); face(A.board(+p.kind[5]), -w / 2, y0, w / 2, y0 + h, 0.055); b.pop();
      const c = Math.cos(p.rot), s = Math.sin(p.rot); for (const x of [-3.6, -1.2, 1.2, 3.6]) chunk.collider({ x: p.x + x * c, z: p.z - x * s, r: 0.09, y0: p.y - 1, y1: p.y + 5, mat: 'metal' });
      chunk.light({ x: p.x - s * 1.4, y: p.y + y0 + h + 0.3, z: p.z - c * 1.4, color: '#fff0d8', power: 1.4, halo: 0.7 });
    }
  }
  return { poles: lines, wireMat, fell };
}
