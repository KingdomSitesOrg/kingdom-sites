// Far impostors: each plant is photographed from four sides (colour, normal and
// shade) into one array layer, and whole groves into wide layers for the
// horizon. One quad per tree, all in a single draw call.

import * as THREE from 'three';
import { makeRng } from '../core/util.js';
import { makeArray, LayerBaker } from './vegetation-cards.js';
import { PLANT, PLANTS } from './vegetation-trees.js';

const VS = /* glsl */`in vec3 position; in vec3 normal; in vec2 uv; in vec4 aux; out vec3 vT, vN; out vec2 vA; uniform vec3 uFrame; uniform vec2 uDir, uYaw; uniform vec4 uOff, uCell;
  void main(){ vec3 p=position*uOff.w, n=normal; p.xz=vec2(uYaw.x*p.x+uYaw.y*p.z,-uYaw.y*p.x+uYaw.x*p.z); n.xz=vec2(uYaw.x*n.x+uYaw.y*n.z,-uYaw.y*n.x+uYaw.x*n.z); p+=uOff.xyz;
    vec3 F=vec3(uDir.x,0.,uDir.y), R=vec3(uDir.y,0.,-uDir.x);
    vT=vec3(uv,aux.x); vA=vec2(aux.z/255.,aux.w); vN=vec3(dot(n,R),n.y,dot(n,F));
    gl_Position=vec4(vec2(dot(p,R)/uFrame.x,(p.y-uFrame.z)/uFrame.y*2.-1.)*uCell.xy+uCell.zw,-dot(p,F)/60.,1.); }`;
const FS = /* glsl */`precision highp float; precision highp sampler2DArray; in vec3 vT, vN; in vec2 vA; out vec4 o; uniform sampler2DArray tC, tN; uniform int uPass; uniform vec4 uCell;
  void main(){ vec4 c=texture(tC,vT), m=texture(tN,vT); bool leaf=vA.y>.5; if(leaf&&c.a<.42) discard;
    if(uPass==0) o=vec4(c.rgb,1.); else { vec3 n=normalize(vN); n.xy+=(m.xy*2.-1.)*.55*(leaf?1.:.4); n.z=max(n.z,.12); n=normalize(n); o=vec4(n.xy*.5+.5,vA.x*(leaf?1.:m.z),leaf?m.a:0.); } }`;

export const GROVE_W = 46;
const GROVE_MIX = [
  { bamboo1: 3, bamboo2: 3, mango1: 3, coconut1: 1, areca1: 2, mahogany1: 1, shrub2: 3 },
  { mango1: 3, jackfruit: 2, koroi1: 2, mahogany1: 2, euc1: 1, coconut2: 1, shrub2: 3 },
  { bamboo1: 5, bamboo2: 2, areca1: 2, mahogany2: 2, coconut1: 1, shrub2: 3 },
];

/** Returns { map, normal, size, A, B, first: layer of the first grove }. */
export function bakeFar(ctx, geos, cards, dist) {
  const { q } = ctx, n = q.texScale < 1 ? 384 : 512, count = PLANTS.length + GROVE_MIX.length;
  const col = makeArray(n, count, true, false, 2), nor = makeArray(n / 2, count, false, false, 2);
  const bC = new LayerBaker(ctx, n * 2, true), bN = new LayerBaker(ctx, n, false);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), A = [], B = [], mats = [];
  const bgMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'in vec3 position; void main(){ gl_Position=vec4(position.xy,.999,1.); }', fragmentShader: 'precision highp float; uniform vec4 uBg; out vec4 o; void main(){ o=uBg; }', uniforms: { uBg: { value: new THREE.Vector4() } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const bgGeo = new THREE.BufferGeometry(); bgGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const make = () => { const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, blending: THREE.NoBlending, uniforms: { tC: { value: cards.map }, tN: { value: cards.normal }, uPass: { value: 0 }, uFrame: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector2(0, 1) }, uYaw: { value: new THREE.Vector2(1, 0) }, uOff: { value: new THREE.Vector4(0, 0, 0, 1) }, uCell: { value: new THREE.Vector4(1, 1, 0, 0) } } }); mats.push(m); return m; };
  const shoot = (scene, layer) => {
    const last = layer === count - 1;
    bgMat.uniforms.uBg.value.set(0.062, 0.088, 0.030, 0); for (const m of mats) m.uniforms.uPass.value = 0; bC.shoot(scene, cam, col, layer, last);
    bgMat.uniforms.uBg.value.set(0.5, 0.55, 0.75, 0.7); for (const m of mats) m.uniforms.uPass.value = 1; bN.shoot(scene, cam, nor, layer, last);
  };
  const stage = () => { const s = new THREE.Scene(), bg = new THREE.Mesh(bgGeo, bgMat); bg.frustumCulled = false; bg.renderOrder = -1; s.add(bg); return s; };
  const add = (scene, geo, m) => { const x = new THREE.Mesh(geo, m); x.frustumCulled = false; scene.add(x); return m.uniforms; };

  const four = [0, 1, 2, 3].map(make);
  PLANTS.forEach((p, i) => {
    const g = geos[i], d = g.userData, scene = stage(), W = d.radius * 1.01, y0 = d.y0, H = (d.y1 - y0) * 1.01;
    four.forEach((m, k) => { const u = add(scene, g, m); u.uFrame.value.set(W, H, y0); u.uDir.value.set(Math.round(Math.sin(k * Math.PI / 2)), Math.round(Math.cos(k * Math.PI / 2))); u.uCell.value.set(0.494, 0.494, (k & 1) - 0.5, (k >> 1) - 0.5); });
    shoot(scene, i);
    A.push(new THREE.Vector4(W, H, y0, 0)); B.push(new THREE.Vector4(dist.in0, dist.in1, Math.min(dist.out, p.keep || 1e5), 0));
  });
  GROVE_MIX.forEach((mix, gi) => {
    const r = makeRng(3100 + gi), scene = stage(), H = 18.5;
    for (let cell = 0; cell < 2; cell++) for (const id in mix) for (let k = 0; k < mix[id]; k++) {
      const g = geos[PLANT[id]], u = add(scene, g, make()), a = r() * Math.PI * 2, s = r.range(0.75, 1.1), room = GROVE_W / 2 - g.userData.radius * s * 0.95;
      u.uFrame.value.set(GROVE_W / 2, H, -0.2); u.uYaw.value.set(Math.cos(a), Math.sin(a)); u.uOff.value.set((r() + r() - 1) * room, 0, (r() - 0.5) * 14, s); u.uCell.value.set(0.99, 0.494, 0, cell - 0.5);
    }
    shoot(scene, PLANTS.length + gi);
    A.push(new THREE.Vector4(GROVE_W / 2, H, -0.2, 1)); B.push(new THREE.Vector4(dist.out * 0.80, dist.out * 0.97, 2600, 0));
  });
  mats.forEach((m) => m.dispose()); bgMat.dispose(); bgGeo.dispose(); bC.dispose(); bN.dispose();
  ctx.baker.bytes += n * n * 1.25 * count * 5.33;
  return { map: col.texture, normal: nor.texture, size: n, A, B, first: PLANTS.length, groves: GROVE_MIX.length, count };
}
