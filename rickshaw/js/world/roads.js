// Road surfaces and water. Roads are ribbons laid on the graded terrain; one
// shader draws worn asphalt, sand creeping in from the verge, dirt ruts, lane
// paint and patches depending on the road type.

import * as THREE from 'three';
import { lerp } from '../core/util.js';
import { HALF, WATER_Y, RIVER_HW } from './layout.js';
import { CHUNK } from './chunks.js';
import { GROUND_GLSL } from './terrain.js';

const TYPE = { highway: 0, bandh: 1, rural: 1, dirt: 2, bazar: 3, city: 4, cityst: 5 };

/** How far the drawn surface floats above the bed the wheels roll on. */
export const roadLift = (road) => 0.004 + road.priority * 0.002;

export function createRoads(ctx) {
  const { layout: L, terrain, q } = ctx;
  // Painted in order of priority without writing depth, so crossing ribbons never flicker against each other.
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, transparent: true, depthWrite: false });
  mat.name = 'road';
  mat.onBeforeCompile = (s) => {
    ctx.atm.patch(s);
    Object.assign(s.uniforms, terrain.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 road; varying vec4 vRoad; varying vec3 vWP; attribute float ends; varying float vEnds;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP=position; vRoad=road; vEnds=ends;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec4 vRoad; varying float vEnds;\n${GROUND_GLSL}\nGnd G;`)
      .replace('#include <map_fragment>', /* glsl */`
        vec2 wp=vWP.xz; float vd=distance(vWP,cameraPosition); vec2 dx=dFdx(wp), dy=dFdy(wp);
        float lat=vRoad.x, along=vRoad.y, hw=vRoad.z; int ty=int(vRoad.w+.5); float al=abs(lat), e=al-hw;
        float n1=gFbm(wp*.35), n2=gFbm(wp*1.7+40.), n3=gFbm(vec2(along*.03,lat*.25)+9.), big=gFbm(wp*.045+3.);
        float alpha;
        Gnd dirt=gnd(0.,wp,3.1,dx,dy);
        if(ty==2){
          G=dirt; G.c*=mix(vec3(.95,.91,.84),vec3(1.06,1.05,1.03),big);
          float rut=exp(-pow((al-.95)/.34,2.))+.6*exp(-pow((al-2.1)/.3,2.)); float ln=gFbm(vec2(along*.12,lat*4.)); G.c*=1.-rut*.17*(.5+ln); G.h-=rut*.1; G.n.x+=(ln-.5)*.5*rut;
          G=gmix(G,gnd(5.,wp,2.6,dx,dy),clamp((n1-.52)*3.+.25*rut,0.,.85));
          G.c=mix(G.c,G.c*vec3(.56,.46,.36),smoothstep(.62,.78,n2*.5+big*.5)*.5);
          alpha=1.-smoothstep(-.3,1.1,e-.9+(n2-.5)*2.4);
        } else {
          G=gnd(4.,wp,3.,dx,dy); { Gnd g2=gnd(4.,wp.yx*.31+3.,3.,dx.yx*.31,dy.yx*.31); G.c=mix(G.c,g2.c,.4); }
          float tone=ty==0?.62:ty==4?.52:ty==5?.58:ty==3?.62:1.02; vec3 warm=ty==1?vec3(1.02,1.,.965):vec3(1.);
          G.c*=tone*warm*(.80+.42*n3);
          // wheel-polished tracks and older patches
          float tr=0.; float lane=ty==1||ty==3||ty==5?hw*.5:hw*.5; tr=exp(-pow((abs(al-lane)-.72)/.32,2.)); G.c*=1.+tr*.07; G.r-=tr*.06;
          vec2 pc=floor(vec2(along/7.,(lat+20.)/2.3)); float ph=gHash(pc+floor(vRoad.z*10.+.5)), pe=step(.90,ph); vec2 pf=fract(vec2(along/7.,(lat+20.)/2.3)); float pb=pe*smoothstep(.03,.08,min(min(pf.x,1.-pf.x),min(pf.y,1.-pf.y)*.5)+(n2-.5)*.05); G.c*=1.-pb*.24;
          if(ty==0||ty==4){ float ln=smoothstep(.075,.055,al)*step(fract(along/9.),.42); float ed=smoothstep(.07,.05,abs(al-hw+.32)); float wear=smoothstep(.30,.62,n2*.6+n1*.4); G.c=mix(G.c,vec3(.66,.65,.60),(ln+ed*.75)*wear*.8); }
          // sand and dust drifting in from the edge
          float creep=ty==1?.8:ty==3?1.3:ty==0?.5:.3; float n4=gFbm(vec2(along*.22,lat*1.1)+20.); float sd=smoothstep(-creep*1.7,.35,e+(n4-.5)*2.6*creep+(n2-.5)*1.1); sd=sd*sd*(.55+.45*smoothstep(.35,.6,n2))+smoothstep(.0,.5,e+.1+(n2-.5)*.3)*(1.-sd*sd);sd=clamp(sd,0.,1.);
          float dust=ty==3?.34:ty==1?.13:.05; sd=max(sd,dust*smoothstep(.45,.8,big+n2*.25));
          Gnd sand=gnd(5.,wp,2.7,dx,dy); sand.c=mix(sand.c,dirt.c,ty==3?.72:.36); G=gmix(G,sand,sd);
          if(ty==3){ float w=smoothstep(.60,.70,n1*.55+big*.45)*(1.-sd); G.c*=1.-w*.55; G.r=mix(G.r,.16,w); G.n*=1.-w; }
          alpha=ty>=4?1.:1.-smoothstep(-.25,.9,e-1.35+(n2-.5)*1.7);
        }
        alpha*=smoothstep(0.,.35,vEnds+(n2-.5)*.25);
        G.c*=mix(1.,.93+.14*n1,.8);
        diffuseColor.rgb*=G.c; diffuseColor.a=clamp(alpha,0.,1.); if(diffuseColor.a<.01) discard;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(G.r,.05,1.);')
      .replace('#include <normal_fragment_maps>', `{ vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz); float k=1.-smoothstep(50.,140.,vd)*.85; wn=normalize(wn+vec3(G.n.x,0.,G.n.y)*k); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=G.ao;');
  };
  mat.customProgramCacheKey = () => 'road';

  ctx.chunks.add({
    name: 'roads', radius: q.viewDist,
    build(c) {
      const pos = [], nor = [], road = [], ends = [], idx = [];
      let base = 0;
      const list = L.roads.filter((r) => r.samples.some((p) => p.x >= c.x0 - 4 && p.x < c.x1 + 4 && p.z >= c.z0 - 4 && p.z < c.z1 + 4)).sort((a, b) => a.priority - b.priority);
      for (const r of list) {
        const out = r.hw + r.sh + 1, S = r.samples, lats = [-out, -r.hw - r.sh * 0.4, -r.hw, -r.hw * 0.5, 0, r.hw * 0.5, r.hw, r.hw + r.sh * 0.4, out], w = lats.length, lift = roadLift(r);
        const inside = (p) => p.x >= c.x0 && p.x < c.x1 && p.z >= c.z0 && p.z < c.z1;
        for (let i = 0; i < S.length - 1; i++) {
          const a = S[i], b = S[i + 1];
          if (!inside({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 })) continue;
          const bridge = r.bridges.some((bb) => a.s > bb.s0 - 3 && b.s < bb.s1 + 3);
          // Extra rows across speed breakers so they show.
          const rows = [0];
          for (const bm of r.bumps) if (bm.s + bm.len / 2 > a.s && bm.s - bm.len / 2 < b.s) for (let k = -4; k <= 4; k++) { const t = (bm.s + (k * bm.len) / 8 - a.s) / (b.s - a.s); if (t > 0.01 && t < 0.99) rows.push(t); }
          rows.push(1);
          for (let k = 0; k < rows.length; k++) {
            const t = rows[k], x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t), y = lerp(a.y, b.y, t), tx = lerp(a.tx, b.tx, t), tz = lerp(a.tz, b.tz, t), s = lerp(a.s, b.s, t), l = Math.hypot(tx, tz);
            let up = 0, dn = 0;
            for (const bm of r.bumps) { const d = (s - bm.s) / (bm.len / 2); if (Math.abs(d) < 1) { up = bm.h * (0.5 + 0.5 * Math.cos(d * Math.PI)); dn = (bm.h * Math.PI / bm.len) * Math.sin(d * Math.PI); } }
            const sl = (b.y - a.y) / (b.s - a.s) - dn, nl = Math.hypot(1, sl);
            for (let j = 0; j < w; j++) {
              let lat = lats[j];
              if (bridge) lat = Math.max(-r.hw - 0.35, Math.min(r.hw + 0.35, lat));
              const edge = Math.abs(lat) > r.hw + r.sh * 0.7 && !bridge;
              pos.push(x - (tz / l) * lat, y + lift + (Math.abs(lat) <= r.hw + 0.1 ? up : 0) - (edge ? 0.08 : 0), z + (tx / l) * lat);
              nor.push((-sl * tx) / l / nl, 1 / nl, (-sl * tz) / l / nl);
              road.push(lat, s, r.hw, TYPE[r.type]);
              const nodeEnd = r.from.endsWith('Edge') || r.to.endsWith('Edge') ? 9 : 9;
              ends.push(nodeEnd);
            }
            if (k > 0) for (let j = 0; j < w - 1; j++) { const p = base + (k - 1) * w + j; idx.push(p, p + 1, p + w, p + 1, p + w + 1, p + w); }
          }
          base += rows.length * w;
        }
      }
      if (!idx.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('road', new THREE.Float32BufferAttribute(road, 4)); g.setAttribute('ends', new THREE.Float32BufferAttribute(ends, 1));
      g.setIndex(base > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = -50;
      c.group.add(m);
    },
  });

  // ---------------------------------------------------------------- water
  const wn = ctx.baker.bake({ size: 512, seed: 5, tile: 1, normal: 1.6, surf: 'void surf(vec2 uv, inout Surf s){ s.height=tfbm(uv,6.,5,uSeed)*.7+.3*tridge(uv,9.,3,uSeed+4.); s.albedo=vec3(1.); s.rough=.1; }' }).normalMap;
  wn.repeat.set(1, 1);
  const water = new THREE.MeshStandardMaterial({ color: 0x4b5138, roughness: 0.07, metalness: 0, transparent: true, envMapIntensity: 1.1 });
  water.name = 'water';
  water.onBeforeCompile = (s) => {
    ctx.atm.patch(s);
    s.uniforms.tWN = { value: wn };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 flow; varying vec3 vFlow; varying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP=position; vFlow=flow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vFlow; uniform sampler2D tWN;')
      .replace('#include <map_fragment>', `float wd=distance(vWP,cameraPosition); float dep=vFlow.z; diffuseColor.rgb*=mix(vec3(1.7,1.5,1.15),vec3(.62,.72,.62),smoothstep(0.,1.6,dep)); diffuseColor.a=smoothstep(0.,.10,dep)*mix(.80,.97,smoothstep(0.,1.2,dep));`)
      .replace('#include <normal_fragment_maps>', `{ vec2 f=vFlow.xy; vec3 a=texture2D(tWN,vWP.xz*.11-f*uTime*.09).xyz*2.-1., b=texture2D(tWN,vWP.zx*.27+vec2(.02,.03)*uTime-f.yx*uTime*.13).xyz*2.-1., c=texture2D(tWN,vWP.xz*.021-f*uTime*.02).xyz*2.-1.; float k=mix(.30,.05,smoothstep(20.,260.,wd)); vec3 w=normalize(vec3((a.xy+b.xy*.7+c.xy*.8)*k,1.)); normal=normalize((viewMatrix*vec4(w.x,w.z,w.y,0.)).xyz); }`);
  };
  water.customProgramCacheKey = () => 'water';
  const gridH = terrain.gridHeight;
  ctx.chunks.add({
    name: 'water', radius: q.viewDist + 80,
    build(c) {
      const near = L.riverDist(c.x, c.z) < CHUNK * 0.75 + RIVER_HW + 14, ponds = L.ponds.filter((p) => p.x >= c.x0 && p.x < c.x1 && p.z >= c.z0 && p.z < c.z1);
      if (!near && !ponds.length) return;
      const pos = [], nor = [], flow = [], idx = [];
      const patch = (x0, z0, x1, z1, n, y, f, keep) => {
        const base = pos.length / 3, w = n + 1;
        for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, j / n); pos.push(x, y, z); nor.push(0, 1, 0); flow.push(f[0], f[1], y - gridH(x, z)); }
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = base + j * w + i; if (keep && !keep(lerp(x0, x1, (i + 0.5) / n), lerp(z0, z1, (j + 0.5) / n))) continue; idx.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
      };
      if (near) patch(c.x0, c.z0, c.x1, c.z1, 32, WATER_Y, [0, 1], (x, z) => L.riverDist(x, z) < RIVER_HW + 12);
      for (const p of ponds) { const r = Math.max(p.rx, p.rz) * 1.25; patch(p.x - r, p.z - r, p.x + r, p.z + r, 20, p.y, [0.12, 0.08], (x, z) => Math.hypot(x - p.x, z - p.z) < r); }
      if (!idx.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 3)); g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, water); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = -60; // before the roads, which cross it on bridges
      c.group.add(m);
    },
  });
  void HALF;
  return { material: mat, water };
}
