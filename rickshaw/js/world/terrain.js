// The ground: a 2 m height grid shaped by roads, settlements, river and ponds,
// drawn in chunks with a splatted material. Also the single source of truth
// for "how high is the ground here and what is it made of".

import * as THREE from 'three';
import { clamp, clamp01, lerp, smooth, noise2, fbm2, hash } from '../core/util.js';
import { HALF, WORLD, CELL, GRID, WATER_Y, OCC, RAIL_X, RIVER_HW } from './layout.js';
import { CHUNK } from './chunks.js';

// Ground texture layers. Index order matters to the shaders below and in roads.js.
export const GROUND_LAYERS = [
  { name: 'dirt', normal: 0.9, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,4.,7,uSeed), f=tnoise(uv,120.,uSeed+1.), g=tfbm(uv,26.,4,uSeed+14.); vec3 p=tcell(uv,58.,1.,uSeed+2.), p2=tcell(uv,120.,1.,uSeed+21.); float k=ss(.42,.62,tnoise(uv,5.,uSeed+11.));
      float pb=ss(.34,.16,p.x)*step(.90,p.z)*k, pc=ss(.36,.18,p2.x)*step(.86,p2.z)*(.35+.65*k); vec3 a=mix(srgb(162.,143.,114.),srgb(206.,190.,160.),n); a*=.80+.22*f+.20*g; a=mix(a,srgb(188.,176.,156.)*(.72+.45*fract(p.z*17.)),pb*.75); a=mix(a,srgb(172.,152.,122.)*(.7+.5*fract(p2.z*13.)),pc*.6);
      float tw=ss(.93,1.,tridge(uv,9.,3,uSeed+6.)); a=mix(a,srgb(150.,122.,78.),tw*.4); s.albedo=a; s.height=.4+.32*n+.05*f+.10*g+.07*pb+.03*pc; s.rough=.96; s.ao=.88+.12*n; }` },
  { name: 'grass', normal: 1.5, surf: `
      // Blades scattered at every angle, three layers deep: bright tips over dark gaps.
      vec3 bl(vec2 uv, float fr, float s0, float len){ vec2 p=uv*fr, i=floor(p), f=p-i; vec3 r=vec3(0.);
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y); vec3 h=rnd3(wrapc(i+o,vec2(fr)),s0), h2=rnd3(wrapc(i+o,vec2(fr)),s0+7.); vec2 d=f-o-h.xy; float an=h.z*6.2831853; vec2 dir=vec2(cos(an),sin(an)); float t=dot(d,dir)/len; float w=abs(dot(d,vec2(-dir.y,dir.x))+.10*t*t*(h2.x-.5)); float m=step(0.,t)*step(t,1.)*ss(.085*(1.-t*.75),.02,w); float hh=(.35+.65*t)*(.6+.4*h2.y); if(m*hh>r.x) r=vec3(m*hh,h2.z,t); } return r; }
      void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,5.,6,uSeed+30.), n2=tfbm(uv,13.,4,uSeed+37.); vec3 b=vec3(0.); for(int l=0;l<4;l++){ float fl=float(l); vec3 c=bl(uv+fl*.137,34.+fl*13.,uSeed+fl*9.,.95); c.x*=.62+.13*fl; if(c.x>b.x) b=c; }
        vec3 a=mix(srgb(92.,114.,48.),srgb(150.,168.,80.),b.y); a=mix(a,srgb(196.,182.,122.),step(.80,b.y)*.75); a=mix(a,srgb(178.,164.,108.),ss(.52,.78,n)*.6); a*=.66+.62*b.x; a=mix(srgb(112.,104.,62.)*(.7+.5*n2),a,ss(.02,.22,b.x+.12*n)); s.albedo=a; s.height=.44+.42*b.x+.12*n2; s.rough=.92; s.ao=.55+.45*sat(b.x*1.5+.15); }` },
  { name: 'soil', normal: 1.0, surf: `void surf(vec2 uv, inout Surf s){ vec2 w=vec2(tfbm(uv,7.,4,uSeed+4.),tfbm(uv,7.,4,uSeed+8.))-.5; float n=tfbm(uv,6.,7,uSeed), g=tfbm(uv+w*.05,30.,4,uSeed+15.); vec3 c=tcell(uv+w*.11,13.,1.,uSeed+2.), d=tcell(uv+w*.06,31.,1.,uSeed+5.), e=tcell(uv,70.,1.,uSeed+6.);
      float cl=ss(.75,.15,c.x)*step(.35,c.z)*(.5+.5*c.z), cm=ss(.7,.12,d.x)*step(.3,d.z)*(.4+.6*d.z), cs=ss(.6,.1,e.x)*step(.4,e.z); float rows=.5+.5*sin((uv.y+w.x*.03)*6.2831853*7.); float h=max(max(cl*.62,cm*.46),cs*.18)+.5*g+.18*n; vec3 a=mix(srgb(116.,95.,70.),srgb(170.,146.,113.),sat(n*.5+h*.45)); a*=.62+.46*sat(h)+.14*(e.z-.5)*cs;
      float st=ss(.955,1.,tridge(uv+w*.04,13.,3,uSeed+9.)); a=mix(a,srgb(202.,178.,122.),st*.6); s.albedo=a; s.height=.15+.5*h+.18*rows+.06*st; s.rough=.97; s.ao=.62+.38*sat(h*1.3+.1); }` },
  { name: 'paving', normal: 2.4, surf: `void surf(vec2 uv, inout Surf s){ vec2 g=vec2(12.,24.); vec2 p=uv*g; p.x+=mod(floor(p.y),2.)*.5; vec2 id=vec2(mod(floor(p.x),g.x),floor(p.y)),f=fract(p); vec3 r=rnd3(id,uSeed); float n=tfbm(uv,8.,6,uSeed); float e=min(min(f.x,1.-f.x)*2.,min(f.y,1.-f.y)); float m=ss(.03,.14,e); vec3 a=mix(srgb(142.,96.,76.),srgb(172.,130.,104.),r.x)*(.7+.5*n); vec3 mo=srgb(172.,152.,120.)*(.7+.45*n); float d=ss(.38,.66,tfbm(uv,3.,5,uSeed+5.)); a=mix(mix(mo,a,m),mo,d*.8); s.albedo=a; s.height=.3+.35*m*(1.-d*.6)+.16*r.y+.1*n; s.rough=.93; s.ao=.75+.25*m; }` },
  { name: 'asphalt', normal: 0.24, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,5.,7,uSeed), g=tfbm(uv,60.,4,uSeed+12.); vec3 c=tcell(uv,190.,1.,uSeed+1.), c2=tcell(uv,88.,1.,uSeed+5.); float ag=ss(.62,.2,c.x), big=ss(.5,.2,c2.x)*step(.72,c2.z); vec3 a=mix(srgb(142.,141.,138.),srgb(176.,174.,168.),n); a*=.78+.26*g+.20*ag*(c.z-.35); a=mix(a,mix(srgb(120.,118.,116.),srgb(204.,200.,190.),fract(c2.z*9.)),big*.38); a=mix(a,srgb(212.,207.,196.),step(.92,c.z)*ag*.4);
      float cr=ss(.980,1.,tridge(uv,3.,6,uSeed+8.))*ss(.45,.6,tnoise(uv,3.,uSeed+3.)); vec2 aw=vec2(tfbm(uv,22.,5,uSeed+16.),tfbm(uv,22.,5,uSeed+17.))-.5; vec3 al=tcell(uv+aw*.055,12.,1.,uSeed+18.); float ali=ss(.032,.004,al.y-al.x)*ss(.58,.74,tnoise(uv,4.,uSeed+19.)); a*=1.-max(cr,ali*.8)*.42; s.albedo=a; s.height=.5+.16*ag*c.z+.14*big+.12*g+.1*n-max(cr,ali)*.28; s.rough=.90-.06*n; s.ao=1.-max(cr,ali)*.4; }` },
  { name: 'sand', normal: 0.7, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,5.,7,uSeed), f=tnoise(uv,130.,uSeed+1.), r=.5+.5*sin((uv.y+.16*tfbm(uv,3.,5,uSeed+3.))*6.2831853*9.); float pr=tcell(uv,11.,1.,uSeed+6.).x; vec3 st=tcell(uv,60.,1.,uSeed+9.); vec3 a=mix(srgb(186.,172.,144.),srgb(222.,210.,184.),n); a*=.88+.2*f; a=mix(a,srgb(140.,122.,92.),ss(.94,1.,tridge(uv,12.,3,uSeed+12.))*.5); a=mix(a,srgb(150.,140.,122.),step(.9,st.z)*ss(.4,.2,st.x)*.3); s.albedo=a; s.height=.35+.28*n+.05*r+.05*f+.10*ss(.0,.5,pr)+.04*step(.9,st.z)*ss(.45,.1,st.x); s.rough=.97; s.ao=1.; }` },
];

export const GROUND_GLSL = /* glsl */`
uniform highp sampler2DArray tGA, tGD; uniform sampler2D tSplA, tSplB;
struct Gnd { vec3 c; float h; vec2 n; float r; float ao; };
Gnd gnd(float layer, vec2 wp, float tile, vec2 dx, vec2 dy){ vec3 uv=vec3(wp/tile,layer); vec4 a=textureGrad(tGA,uv,dx/tile,dy/tile), d=textureGrad(tGD,uv,dx/tile,dy/tile); Gnd g; g.c=a.rgb*a.rgb; g.h=a.a; g.n=d.rg*2.-1.; g.r=d.b; g.ao=d.a; return g; }
Gnd gmix(Gnd a, Gnd b, float w){ float e=.22, ha=a.h+(1.-w)*1.1, hb=b.h+w*1.1; float m=max(ha,hb)-e; float wa=max(ha-m,0.), wb=max(hb-m,0.); float t=w<=0.?0.:w>=1.?1.:wb/(wa+wb); Gnd g; g.c=mix(a.c,b.c,t); g.h=mix(a.h,b.h,t); g.n=mix(a.n,b.n,t); g.r=mix(a.r,b.r,t); g.ao=mix(a.ao,b.ao,t); return g; }
float gHash(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float gNoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gHash(i),gHash(i+vec2(1,0)),f.x),mix(gHash(i+vec2(0,1)),gHash(i+vec2(1,1)),f.x),f.y); }
float gFbm(vec2 p){ return gNoise(p)*.53+gNoise(p*2.1+5.)*.27+gNoise(p*4.3+9.)*.2; }
`;

// Colours crops show from a distance (sRGB 0-255) and how fully they cover the soil.
const CROP_TINT = {
  mustard: [214, 186, 30, 0.92], maize: [92, 124, 48, 0.9], paddy: [112, 146, 62, 0.85], wheat: [120, 142, 70, 0.8],
  potato: [86, 108, 54, 0.7], fallow: [168, 148, 112, 0.25], stubble: [186, 164, 112, 0.5], ploughed: [128, 106, 78, 0.35],
};

export async function createTerrain(ctx, progress) {
  const { layout: L, q } = ctx;
  const N = GRID, H = new Float32Array(N * N), splA = new Uint8Array((N - 1) * (N - 1) * 4), splB = new Uint8Array((N - 1) * (N - 1) * 4);
  const breathe = () => new Promise((r) => setTimeout(r, 0));

  // --- heights
  for (let j = 0; j < N; j++) {
    const z = j * CELL - HALF;
    for (let i = 0; i < N; i++) {
      const x = i * CELL - HALF;
      H[j * N + i] = L.lowland(x, z) + (noise2(x * 0.045, z * 0.045, 3) - 0.5) * 0.4 + (noise2(x * 0.19, z * 0.19, 4) - 0.5) * 0.12;
    }
    if (j % 256 === 0) { progress?.(0.25 * j / N); await breathe(); }
  }
  const gi = (v) => (v + HALF) / CELL;
  const region = (x0, z0, x1, z1, fn) => {
    const i0 = Math.max(0, Math.floor(gi(x0))), i1 = Math.min(N - 1, Math.ceil(gi(x1))), j0 = Math.max(0, Math.floor(gi(z0))), j1 = Math.min(N - 1, Math.ceil(gi(z1)));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * N + i, i * CELL - HALF, j * CELL - HALF);
  };
  for (const p of L.pads) region(p.x - p.rx * 1.12, p.z - p.rz * 1.12, p.x + p.rx * 1.12, p.z + p.rz * 1.12, (k, x, z) => {
    const dx = (x - p.x) / p.rx, dz = (z - p.z) / p.rz, d = p.box ? Math.max(Math.abs(dx), Math.abs(dz)) : Math.hypot(dx, dz);
    const t = 1 - smooth(0.9, 1.1, d);
    if (t > 0) H[k] = Math.max(H[k], lerp(H[k], L.lowland(x, z) + (p.box ? 1.6 : 1.5) + (p.box ? 0 : (noise2(x * 0.1, z * 0.1, 8) - 0.5) * 0.22), t));
  });
  L.railY = (z) => L.lowland(RAIL_X, z) + 1.7;
  region(RAIL_X - 12, -HALF, RAIL_X + 12, HALF, (k, x, z) => { const d = Math.abs(x - RAIL_X); H[k] = lerp(L.railY(z) - 0.16, H[k], smooth(2.6, 9, d)); });
  await breathe();
  // Roads: flat bed, then a slope down to the fields.
  const ro = {};
  const seen = new Uint8Array(N * N);
  for (const road of L.roads) for (const p of road.samples) {
    const R = road.hw + road.sh + 11;
    region(p.x - R, p.z - R, p.x + R, p.z + R, (k, x, z) => {
      if (seen[k]) return;
      seen[k] = 1;
      const r = L.roadAt(x, z, ro);
      if (!r) return;
      const e = r.edge - r.road.sh - 0.9, base = H[k];
      let t = 1 - smooth(0, Math.max(3.2, Math.min(10.5, Math.abs(r.y - base) * 2.1)), e);
      const b = r.road.bridges.length ? r.road.bridges.find((q2) => r.s > q2.s0 - 2 && r.s < q2.s1 + 2) : null;
      if (b) t *= 1 - smooth(0, 7, Math.min(r.s - b.s0 + 2, b.s1 + 2 - r.s));
      H[k] = lerp(base, r.y - 0.07, t);
    });
  }
  await breathe();
  // River bed and banks.
  region(-HALF, -HALF, HALF, HALF, () => {}); // (keeps the helper honest at the edges)
  for (const p of L.river.samples) region(p.x - 60, p.z - 5, p.x + 60, p.z + 5, (k, x, z) => {
    const d = L.riverDist(x, z);
    if (d > RIVER_HW + 16) return;
    const wob = (noise2(x * 0.06, z * 0.06, 14) - 0.5) * 7, e = d + wob;
    const bed = WATER_Y - 3.2 * (1 - smooth(8, RIVER_HW, e)) - 0.05;
    H[k] = Math.min(H[k], e < RIVER_HW ? bed : lerp(WATER_Y - 0.05, H[k], smooth(RIVER_HW, RIVER_HW + 13, e)));
  });
  for (const p of L.ponds) {
    const c = Math.cos(p.rot), s = Math.sin(p.rot), R = Math.max(p.rx, p.rz) * 1.4;
    p.y = L.lowland(p.x, p.z) + (L.padAt(p.x, p.z).k > 0.4 ? 0.55 : -0.55);
    region(p.x - R, p.z - R, p.x + R, p.z + R, (k, x, z) => {
      const dx = x - p.x, dz = z - p.z, u = (dx * c - dz * s) / p.rx, v = (dx * s + dz * c) / p.rz;
      const e = Math.sqrt(u * u + v * v) + (noise2(x * 0.12, z * 0.12, 15) - 0.5) * 0.18;
      if (e < 1.3) H[k] = Math.min(H[k], e < 1 ? p.y - 1.8 * (1 - e * e) - 0.04 : lerp(p.y - 0.04, H[k], smooth(1, 1.26, e)));
    });
  }
  progress?.(0.45); await breathe();

  // --- splat maps
  const M = N - 1, fo = {}, enc = (v) => Math.round(clamp01(v) * 255);
  for (let j = 0; j < M; j++) {
    const z = (j + 0.5) * CELL - HALF;
    for (let i = 0; i < M; i++) {
      const x = (i + 0.5) * CELL - HALF, k = (j * M + i) * 4, o = L.occ[j * N + i];
      let dirt = 0, grass = 0, soil = 0, pave = 0, tr = 120, tg = 110, tb = 80, cov = 0;
      const n = noise2(x * 0.06, z * 0.06, 41), n2 = hash(i, j, 3);
      if (o & (OCC.WATER | OCC.ROAD | OCC.RAIL)) { dirt = 0.85; grass = 0.25 + 0.35 * n; if (o & OCC.WATER) { grass = 0.45 * n; soil = 0.3; } }
      else {
        const pad = L.padAt(x, z);
        if (pad.k > 0.4) {
          if (pad.zone === 'city') { pave = 0.62 + 0.3 * n; dirt = 0.55 - 0.3 * n; }
          else if (pad.zone === 'bazar') { dirt = 0.75; pave = smooth(0.4, 0.7, n) * 0.8; tr = 150; tg = 130; tb = 100; }
          else if (pad.zone === 'kiln') { dirt = 0.9; tr = 158; tg = 92; tb = 62; cov = 0.5; }
          else { dirt = 0.7; grass = smooth(0.42, 0.72, n) * 0.95; }
        } else {
          L.fieldAt(x, z, fo);
          const t = CROP_TINT[fo.crop], bund = 1 - smooth(0.7, 2.2, fo.edge);
          soil = 0.9; dirt = fo.crop === 'fallow' ? 0.62 : fo.crop === 'stubble' ? 0.4 : 0.15; grass = fo.crop === 'fallow' ? 0.35 * n : 0.05;
          const v = 0.86 + 0.24 * fo.h + 0.12 * (n2 - 0.5) + 0.2 * (n - 0.5);
          tr = t[0] * v; tg = t[1] * v; tb = t[2] * v; cov = t[3] * (0.85 + 0.3 * n);
          if (bund > 0) { grass = lerp(grass, 0.95, bund); soil *= 1 - bund; dirt = lerp(dirt, 0.5, bund); cov *= 1 - bund; }
          const td = L.treeDensity(x, z);
          if (td > 0.35) { const g = smooth(0.35, 0.6, td); grass = lerp(grass, 0.55 + 0.4 * n, g); dirt = lerp(dirt, 0.6, g); soil *= 1 - g; cov *= 1 - g; }
        }
      }
      splA[k] = enc(dirt); splA[k + 1] = enc(grass); splA[k + 2] = enc(soil); splA[k + 3] = enc(pave);
      splB[k] = clamp(tr, 0, 255); splB[k + 1] = clamp(tg, 0, 255); splB[k + 2] = clamp(tb, 0, 255); splB[k + 3] = enc(cov);
    }
    if (j % 160 === 0) { progress?.(0.45 + 0.4 * j / M); await breathe(); }
  }
  const splTex = (data) => {
    const t = new THREE.DataTexture(data, M, M, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  };
  const arrays = ctx.baker.bakeArray({ size: 1024, layers: GROUND_LAYERS });
  const uniforms = {
    tGA: { value: arrays.albedo }, tGD: { value: arrays.detail }, tSplA: { value: splTex(splA) }, tSplB: { value: splTex(splB) },
    uCropFade: { value: new THREE.Vector2(q.cropDist * 0.45, q.cropDist * 1.05) }, uFarCut: { value: q.viewDist - 60 },
  };
  progress?.(0.9); await breathe();

  // --- material
  const makeMat = (far) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    m.name = far ? 'terrainFar' : 'terrain';
    m.onBeforeCompile = (s) => {
      ctx.atm.patch(s);
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float wet; varying float vWet; varying vec3 vWP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP=position; vWet=wet;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying float vWet; uniform vec2 uCropFade; uniform float uFarCut;\n${GROUND_GLSL}\nGnd G;`)
        .replace('#include <map_fragment>', /* glsl */`
          vec2 wp=vWP.xz; float vd=distance(vWP,cameraPosition);
          ${far ? 'if(distance(vWP.xz,cameraPosition.xz)<uFarCut) discard;' : ''}
          vec2 dx=dFdx(wp), dy=dFdy(wp);
          vec2 suv=(wp+${HALF.toFixed(1)}+(vec2(gNoise(wp*.55),gNoise(wp*.55+31.))-.5)*2.4)/${WORLD.toFixed(1)};
          vec4 A=texture2D(tSplA,suv), B=texture2D(tSplB,suv); vec3 tint=pow(B.rgb,vec3(2.2));
          float mac=gFbm(wp*.021);
          G=gnd(0.,wp,3.4,dx,dy);
          ${far ? '' : `if(vd<70.){ Gnd g2=gnd(0.,wp.yx*.23+7.,3.4,dx*.23,dy*.23); G.c=mix(G.c,g2.c,.35); }`}
          if(A.b>.02) G=gmix(G,gnd(2.,wp*mat2(.978,.208,-.208,.978),3.8,dx,dy),A.b);
          if(A.a>.02) G=gmix(G,gnd(3.,wp,3.,dx,dy),A.a);
          if(A.g>.02){ Gnd gr=gnd(1.,wp,2.6,dx,dy); float dry=gFbm(wp*.13+60.), fine=gFbm(wp*.9+17.); gr.c*=mix(vec3(.86,1.,.80),vec3(1.42,1.20,.92),smoothstep(.36,.68,dry*.7+fine*.3)); gr.h+=(fine-.5)*.35; G=gmix(G,gr,A.g*(.72+.56*mac)); }
          G.c*=.78+.44*mac;
          float lum=dot(G.c,vec3(.33)); float cf=B.a*mix(.42,1.,smoothstep(uCropFade.x,uCropFade.y,vd));
          G.c=mix(G.c,tint*(.55+1.6*lum),cf);
          G.c*=mix(1.,.42,vWet); G.r=mix(G.r,.35,vWet*.8);
          diffuseColor.rgb*=G.c;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=G.r;')
        .replace('#include <normal_fragment_maps>', /* glsl */`{ vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz); float k=1.-smoothstep(60.,170.,vd)*.8; wn=normalize(wn+vec3(G.n.x,0.,G.n.y)*k); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`)
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=G.ao;');
    };
    m.customProgramCacheKey = () => m.name;
    return m;
  };
  const material = makeMat(false), farMaterial = makeMat(true);

  // --- queries
  const gridH = (x, z) => {
    const u = clamp(gi(x), 0, N - 1.001), v = clamp(gi(z), 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j, k = j * N + i;
    return (H[k] * (1 - fx) + H[k + 1] * fx) * (1 - fz) + (H[k + N] * (1 - fx) + H[k + N + 1] * fx) * fz;
  };
  const q1 = {};
  const bumpAt = (r) => {
    let y = 0;
    const B = r.road.bumps;
    for (let i = 0; i < B.length; i++) { const d = Math.abs(r.s - B[i].s) / (B[i].len / 2); if (d < 1) y += B[i].h * (0.5 + 0.5 * Math.cos(d * Math.PI)); }
    return y;
  };
  const SURF = {
    asphalt: { type: 'asphalt', grip: 1.0, roll: 0.012, rough: 0.12, dust: 0.12 }, bazar: { type: 'asphalt', grip: 0.94, roll: 0.016, rough: 0.35, dust: 0.3 },
    dirt: { type: 'dirt', grip: 0.78, roll: 0.03, rough: 0.6, dust: 1 }, sand: { type: 'sand', grip: 0.7, roll: 0.05, rough: 0.4, dust: 1 },
    grass: { type: 'grass', grip: 0.68, roll: 0.05, rough: 0.7, dust: 0.25 }, field: { type: 'field', grip: 0.62, roll: 0.075, rough: 1, dust: 0.6 },
    crop: { type: 'crop', grip: 0.58, roll: 0.10, rough: 1, dust: 0.2 }, paved: { type: 'paved', grip: 0.95, roll: 0.015, rough: 0.3, dust: 0.2 },
    water: { type: 'water', grip: 0.3, roll: 0.5, rough: 0.2, dust: 0 }, wood: { type: 'wood', grip: 0.95, roll: 0.012, rough: 0.25, dust: 0.05 },
  };
  const terrain = {
    H, N, uniforms, material, SURF,
    /** Ground height including roads, bridges, speed breakers, mounds and ramps. */
    height(x, z) {
      const r = L.roadAt(x, z, q1);
      let y;
      if (r && r.edge < r.road.sh + 1.5) {
        const e = r.edge - r.road.sh, g = r.y + (r.edge < 0.2 ? bumpAt(r) : 0);
        if (e < 0.5) y = g;
        else y = lerp(g, r.road.bridges.length && L.bridgeAt(r.road, r.s) ? g : gridH(x, z), smooth(0.5, 1.5, e));
      } else y = gridH(x, z);
      // The raised walkway along bridge parapets.
      if (r && r.edge > -0.24 && r.road.bridges.length && L.bridgeAt(r.road, r.s)) y += 0.14 * smooth(-0.24, -0.1, r.edge);
      const e = L.extraHeight(x, z);
      return e > 0 ? y + e : y;
    },
    /** Bare terrain grid, without the road surface (for placing things beside bridges). */
    gridHeight: gridH,
    normal(x, z, out = new THREE.Vector3(), d = 0.5) {
      return out.set(terrain.height(x - d, z) - terrain.height(x + d, z), 2 * d, terrain.height(x, z - d) - terrain.height(x, z + d)).normalize();
    },
    /** River or pond surface height here, or -Infinity when there is no water. */
    waterLevel(x, z) {
      if (!(L.occAt(x, z) & OCC.WATER)) return -Infinity;
      if (L.riverDist(x, z) < RIVER_HW + 12) return WATER_Y;
      for (const p of L.ponds) if (Math.abs(x - p.x) < 45 && Math.abs(z - p.z) < 45) return p.y;
      return -Infinity;
    },
    /** What the ground is made of: { type, grip, roll, rough, dust }. */
    surface(x, z) {
      const r = L.roadAt(x, z, q1);
      if (r && r.edge < 0) return r.road.type === 'dirt' ? SURF.dirt : r.road.type === 'bazar' ? SURF.bazar : SURF.asphalt;
      if (r && r.edge < r.road.sh + 0.8) return r.road.type.startsWith('city') ? SURF.paved : SURF.sand;
      const i = clamp(Math.floor(gi(x)), 0, M - 1), j = clamp(Math.floor(gi(z)), 0, M - 1), k = (j * M + i) * 4;
      const d = splA[k], g = splA[k + 1], s = splA[k + 2], p = splA[k + 3];
      if (p > 120 && p > g) return SURF.paved;
      if (splB[k + 3] > 150 && s > 100) return SURF.crop;
      if (s >= d && s >= g) return SURF.field;
      return g > d ? SURF.grass : SURF.dirt;
    },
    update() {
      const p = ctx.focus || ctx.camera.position;
      for (const c of layer.live.values()) {
        const m = c.meshes;
        if (!m) continue;
        const d = Math.hypot(Math.max(0, Math.abs(c.x - p.x) - 64), Math.max(0, Math.abs(c.z - p.z) - 64));
        const want = d < q.viewDist * 0.16 ? 0 : d < q.viewDist * 0.42 ? 1 : 2;
        if (want !== c.lod) { if (!m[want]) { m[want] = buildMesh(c, want); c.group.add(m[want]); } c.lod = want; m.forEach((x, i) => { if (x) x.visible = i === want; }); }
      }
      farMesh.position.set(0, 0, 0);
    },
  };

  // --- chunk meshes
  const idxCache = {};
  const indexFor = (n) => {
    if (idxCache[n]) return idxCache[n];
    const w = n + 3, a = new Uint16Array((n + 2) * (n + 2) * 6);
    let o = 0;
    for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) { const k = j * w + i; a[o++] = k; a[o++] = k + w; a[o++] = k + 1; a[o++] = k + 1; a[o++] = k + w; a[o++] = k + w + 1; }
    return (idxCache[n] = new THREE.BufferAttribute(a, 1));
  };
  const hAt = (i, j) => H[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
  function buildMesh(c, lod) {
    const step = [1, 2, 4][lod], n = CHUNK / CELL / step, w = n + 3, pos = new Float32Array(w * w * 3), nor = new Float32Array(w * w * 3), wet = new Float32Array(w * w);
    const i0 = Math.round(gi(c.x0)), j0 = Math.round(gi(c.z0));
    const watery = !!(L.riverDist(c.x, c.z) < 150 || L.ponds.some((p) => Math.abs(p.x - c.x) < 110 && Math.abs(p.z - c.z) < 110));
    let k = 0;
    for (let b = -1; b <= n + 1; b++) for (let a = -1; a <= n + 1; a++, k++) {
      // The outer ring folds down as a skirt to hide cracks between detail levels.
      const skirt = a < 0 || b < 0 || a > n || b > n, i = i0 + clamp(a, 0, n) * step, j = j0 + clamp(b, 0, n) * step;
      const x = i * CELL - HALF, z = j * CELL - HALF, y = hAt(i, j);
      pos[k * 3] = x; pos[k * 3 + 1] = y - (skirt ? 1 + step * 0.4 : 0); pos[k * 3 + 2] = z;
      const nx = hAt(i - step, j) - hAt(i + step, j), nz = hAt(i, j - step) - hAt(i, j + step), ny = 2 * CELL * step, l = Math.hypot(nx, ny, nz);
      nor[k * 3] = nx / l; nor[k * 3 + 1] = ny / l; nor[k * 3 + 2] = nz / l;
      if (watery) { const wl = terrain.waterLevel(x, z); wet[k] = wl > -100 ? 1 - smooth(0.05, 0.75, y - wl) : 0; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('wet', new THREE.BufferAttribute(wet, 1));
    g.setIndex(indexFor(n));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.renderOrder = 5; // after solids, so hidden ground costs nothing
    return mesh;
  }
  const layer = ctx.chunks.add({
    name: 'terrain', radius: q.viewDist,
    build(c) { c.meshes = [null, null, null]; c.lod = 2; c.meshes[2] = buildMesh(c, 2); c.group.add(c.meshes[2]); },
  });

  // Whole-map backdrop for everything beyond the detailed chunks, running on past the edge.
  const FS = 32, FN = Math.round((WORLD + 3200) / FS), fp = new Float32Array((FN + 1) ** 2 * 3), fw = new Float32Array((FN + 1) ** 2), fi = new Uint32Array(FN * FN * 6);
  for (let j = 0, k = 0; j <= FN; j++) for (let i = 0; i <= FN; i++, k++) { const x = i * FS - WORLD / 2 - 1600, z = j * FS - WORLD / 2 - 1600; fp[k * 3] = x; fp[k * 3 + 1] = gridH(x, z) - 0.25; fp[k * 3 + 2] = z; }
  for (let j = 0, o = 0; j < FN; j++) for (let i = 0; i < FN; i++) { const k = j * (FN + 1) + i; fi[o++] = k; fi[o++] = k + FN + 1; fi[o++] = k + 1; fi[o++] = k + 1; fi[o++] = k + FN + 1; fi[o++] = k + FN + 2; }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('wet', new THREE.BufferAttribute(fw, 1)); fg.setIndex(new THREE.BufferAttribute(fi, 1)); fg.computeVertexNormals();
  const farMesh = new THREE.Mesh(fg, farMaterial);
  farMesh.frustumCulled = false; farMesh.renderOrder = 6; farMesh.name = 'farTerrain';
  ctx.scene.add(farMesh);
  void fbm2;
  progress?.(1);
  return terrain;
}
