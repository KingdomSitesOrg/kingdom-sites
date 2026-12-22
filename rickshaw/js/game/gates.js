// Race gates the way a village would put them up for a fair: bamboo towers
// wrapped in pleated cloth, a painted banner and strings of paper flags. The
// legs are only bamboo, so a bad line brings the gate down.

import * as THREE from 'three';
import { GeoBuilder } from '../render/geo.js';
import { makeRng, clamp } from '../core/util.js';

const CLOTH = ['#b3271c', '#e9e1cb', '#0f6a45', '#e0a21f'], FLAGS = ['#c4342a', '#e9b52c', '#1f7a4c', '#ece5d2', '#2c6d99', '#cf5b8a'];

/** One picture holding the three banners of a race: start, checkpoint, finish. */
function bannerTexture(race) {
  const W = 1024, H = 384, row = H / 3, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const rows = [['শুরু', `${race.bn}`, 'Start', '#0f5a3b', '#f3e6c2', '#e0a21f'], ['চেকপয়েন্ট', '', 'Checkpoint', '#e2a522', '#7c1510', '#0f5a3b'], ['শেষ', `${race.bn}`, 'Finish', '#a8231a', '#f7ecd0', '#e9b52c']];
  const font = (px, w = 800) => `${w} ${px}px "Baloo Da 2","Hind Siliguri","Noto Sans Bengali","Bangla Sangam MN","Nirmala UI",sans-serif`;
  rows.forEach(([bn, name, en, base, ink, edge], r) => {
    const y = r * row; g.fillStyle = base; g.fillRect(0, y, W, row);
    // Brush streaks and creases, then a painted border of petals.
    for (let i = 0; i < 90; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; g.fillRect(((i * 197) % W) - 40, y + ((i * 53) % row), 60 + ((i * 71) % 260), 1 + (i % 4)); }
    g.strokeStyle = edge; g.lineWidth = 5; g.strokeRect(12, y + 10, W - 24, row - 20); g.fillStyle = edge;
    for (let x = 24; x < W - 16; x += 22) for (const yy of [y + 10, y + row - 10]) { g.beginPath(); g.arc(x, yy, 6, 0, 7); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const say = (t, x, px, max) => { g.font = font(px); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 6; g.strokeText(t, x + 3, y + row / 2 + 7, max); g.fillStyle = ink; g.fillText(t, x, y + row / 2 + 3, max); };
    if (name) { say(bn, 130, 62, 190); say(name, 512, 74, 500); say(en, 890, 54, 200); } else { say(bn, 330, 74, 480); say(en, 740, 64, 420); }
    g.fillStyle = 'rgba(120,96,62,.16)'; g.fillRect(0, y + row * 0.72, W, row * 0.28); // dust along the hem
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function createGates(ctx, race, list) {
  const { terrain, phys } = ctx, root = new THREE.Group(), geos = new Map(), dead = [];
  root.name = 'race-gates'; ctx.scene.add(root);
  const tex = bannerTexture(race), uT = ctx.atm.uniforms.uTime;
  // Cloth that stirs in the wind: v of the uv says how free the edge is.
  const sway = (m, key) => {
    m.onBeforeCompile = (s) => {
      ctx.atm.patch(s); s.uniforms.uTime = uT;
      s.vertexShader = `uniform float uTime; attribute float free;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        { float p=dot(position.xy,vec2(1.7,2.3)); transformed.z+=free*(.10*sin(uTime*2.6+p)+.05*sin(uTime*6.1+p*2.7)); transformed.x+=free*.03*sin(uTime*3.7+p*1.9); }`);
    };
    m.customProgramCacheKey = () => key; return m;
  };
  const cloth = sway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }), 'race-cloth'), sign = sway(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }), 'race-sign'), bamboo = ctx.mats.get('bamboo');

  function build(half, kind) {
    const id = `${half}:${kind}`; if (geos.has(id)) return geos.get(id);
    const B = new GeoBuilder(), pos = [], nor = [], col = [], free = [], C = new THREE.Color(), r = makeRng(Math.round(half * 10) + 5);
    const tri = (a, b, c, color, fa, fb, fc) => { C.set(color); const u = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize(); for (const [p, f] of [[a, fa], [b, fb], [c, fc]]) { pos.push(...p); nor.push(u.x, u.y, u.z); col.push(C.r, C.g, C.b); free.push(f); } };
    const quad = (a, b, c, d, color, fa = 0, fb = 0, fc = 0, fd = 0) => { tri(a, b, c, color, fa, fb, fc); tri(a, c, d, color, fa, fc, fd); };
    const T = 0.27, top = 4.95, x0 = half + 0.75;
    for (const s of [-1, 1]) {
      const X = s * x0;
      for (const [dx, dz] of [[-T, -T], [T, -T], [T, T], [-T, T]]) B.bar(bamboo, [X + dx + r.range(-0.03, 0.03), -0.4, dz], [X + dx * 0.9 + r.range(-0.04, 0.04), top + r.range(0.05, 0.4), dz * 0.9], 0.045, 7, '#cdb877', 0.036);
      // Pleated skirts of alternating colours round the tower.
      const bands = 6, h0 = 0.12, h1 = 4.0;
      for (let k = 0; k < bands; k++) {
        const color = CLOTH[k % CLOTH.length], ya = h0 + ((h1 - h0) * k) / bands, yb = h0 + ((h1 - h0) * (k + 1)) / bands, R = T + 0.075;
        for (let side = 0; side < 4; side++) for (let p = 0; p < 8; p++) {
          const u0 = p / 8, u1 = (p + 1) / 8, d0 = p % 2 ? 0.035 : 0, d1 = p % 2 ? 0 : 0.035, at = (u, d, y) => { const l = (u * 2 - 1) * R, q = R + d; const [lx, lz] = [[l, -q], [q, l], [-l, q], [-q, -l]][side]; return [X + lx, y, lz]; };
          C.set(color).multiplyScalar(p % 2 ? 1 : 0.86); const cc = `#${C.getHexString()}`; quad(at(u0, d0, yb), at(u0, d0 * 1.3, ya), at(u1, d1 * 1.3, ya), at(u1, d1, yb), cc, 0, 0.12, 0.12, 0);
        }
      }
      // A flag on top.
      B.bar(bamboo, [X, top, 0], [X, top + 1.5, 0], 0.022, 5, '#c5b070', 0.016); const f = s < 0 ? '#c4342a' : '#0f6a45'; quad([X, top + 1.45, 0], [X, top + 0.95, 0], [X + 0.72, top + 0.98, 0], [X + 0.72, top + 1.42, 0], f, 0, 0, 1.6, 1.6);
      // Guy ropes with paper flags down to pegs at the roadside.
      string([X, top - 0.1, 0], [X + s * 2.1, 0.12, -1.3], 9, 0.25); string([X, top - 0.1, 0], [X + s * 2.1, 0.12, 1.3], 9, 0.25);
    }
    function string(a, b, n, sag) {
      let q = a; for (let i = 1; i <= n; i++) {
        const t = i / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t]; B.bar(bamboo, q, p, 0.007, 3, '#8d8466');
        const m = [(q[0] + p[0]) / 2, (q[1] + p[1]) / 2 - 0.26, (q[2] + p[2]) / 2], w = 0.34, k1 = [q[0] + (p[0] - q[0]) * w * 0.4, q[1] + (p[1] - q[1]) * w * 0.4, q[2] + (p[2] - q[2]) * w * 0.4], k2 = [p[0] - (p[0] - q[0]) * w * 0.4, p[1] - (p[1] - q[1]) * w * 0.4, p[2] - (p[2] - q[2]) * w * 0.4]; tri(k1, m, k2, FLAGS[(i + Math.round(a[2] * 3 + 9)) % FLAGS.length], 0, 1.3, 0); q = p;
      }
    }
    B.bar(bamboo, [-x0 - 0.5, 4.74, -0.05], [x0 + 0.5, 4.78, -0.05], 0.045, 7, '#c9b372', 0.036); B.bar(bamboo, [-x0 - 0.4, 3.78, -0.05], [x0 + 0.4, 3.75, -0.05], 0.04, 7, '#c9b372', 0.034);
    string([-x0, top + 0.95, 0], [0, top + 0.12, 0], Math.round(half * 2.2), 0.3); string([0, top + 0.12, 0], [x0, top + 0.95, 0], Math.round(half * 2.2), 0.3);
    // A scalloped frill under the banner.
    const n = Math.round(x0 * 4); for (let i = 0; i < n; i++) { const a = -x0 + 0.4 + ((x0 * 2 - 0.8) * i) / n, b = -x0 + 0.4 + ((x0 * 2 - 0.8) * (i + 1)) / n, cl = CLOTH[i % 2 ? 1 : 0]; quad([a, 3.8, -0.07], [a, 3.5, -0.07], [b, 3.5, -0.07], [b, 3.8, -0.07], cl, 0, 0.5, 0.5, 0); tri([a, 3.5, -0.07], [(a + b) / 2, 3.36, -0.07], [b, 3.5, -0.07], cl, 0.5, 1, 0.5); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); G.setAttribute('free', new THREE.Float32BufferAttribute(free, 1)); G.computeBoundingSphere();
    // The banner faces the drivers coming (-Z side) and reads the right way from the back too.
    const wide = x0 - 0.42, N = 14, sp = [], su = [], sf = [], sx = [], v1 = 1 - kind / 3, v0 = v1 - 1 / 3;
    for (const back of [0, 1]) for (let i = 0; i <= N; i++) for (const v of [0, 1]) { const x = -wide + (2 * wide * i) / N; sp.push(x, 3.82 + v * 0.9, back ? -0.06 : -0.1); su.push(back ? i / N : 1 - i / N, v0 + (v1 - v0) * (0.02 + v * 0.96)); sf.push(0.35 * (1 - Math.abs(i / N - 0.5)) * (v ? 0.2 : 0.7)); }
    for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) { const o = k * (N + 1) * 2 + i * 2; k ? sx.push(o, o + 2, o + 3, o, o + 3, o + 1) : sx.push(o, o + 3, o + 2, o, o + 1, o + 3); }
    const S = new THREE.BufferGeometry(); S.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); S.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); S.setAttribute('free', new THREE.Float32BufferAttribute(sf, 1)); S.setIndex(sx); S.computeVertexNormals(); S.computeBoundingSphere();
    const out = { poles: B.geometry(bamboo), cloth: G, sign: S }; geos.set(id, out); dead.push(out.poles, G, S);
    return out;
  }

  const gates = list.map((d, i) => {
    const half = clamp(Math.round(d.hw * 2) / 2, 3, 7.5), g = build(half, d.kind), o = new THREE.Group(), y = terrain.height(d.x, d.z);
    o.position.set(d.x, y, d.z); o.rotation.order = 'YXZ'; o.rotation.y = d.rot;
    for (const [geo, mat, cast] of [[g.poles, bamboo, true], [g.cloth, cloth, true], [g.sign, sign, true]]) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; o.add(m); }
    root.add(o);
    const gate = { ...d, i, obj: o, fall: 0, fv: 0, down: 0, ids: [] }, cs = Math.cos(d.rot), sn = Math.sin(d.rot);
    for (const s of [-1, 1]) {
      const lx = s * (half + 0.75), x = d.x + cs * lx, z = d.z - sn * lx, gy = terrain.height(x, z);
      gate.ids.push(phys.addStatic({ x, z, r: 0.36, y0: gy - 1, y1: gy + 4.2, mat: 'bamboo', breakable: 420, onBreak: (e) => {
        if (gate.down) return;
        gate.down = e.vel.x * sn + e.vel.z * cs >= 0 ? 1 : -1; for (const k of gate.ids) phys.removeStatic(k);
        ctx.fx?.debris?.({ pos: e.point, vel: e.vel, mat: 'bamboo', count: 16 }); ctx.fx?.debris?.({ pos: e.point, vel: e.vel, mat: 'cloth', count: 8 });
      } }));
    }
    return gate;
  });

  return {
    list: gates, root,
    update(dt) {
      for (const g of gates) {
        if (!g.down || g.fall >= 1.45) continue;
        g.fv += dt * (1.2 + g.fall * 6); g.fall = Math.min(1.45, g.fall + g.fv * dt); g.obj.rotation.x = g.fall * g.down;
        if (g.fall >= 1.45) { g.obj.position.y -= 0.05; ctx.fx?.dust?.(g.obj.position, null, 1.4); }
      }
    },
    dispose() { for (const g of gates) for (const id of g.ids) phys.removeStatic(id); root.removeFromParent(); for (const g of dead) g.dispose(); cloth.dispose(); sign.dispose(); tex.dispose(); },
  };
}
