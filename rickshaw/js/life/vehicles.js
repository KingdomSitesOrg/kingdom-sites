// The fleet: every vehicle, rider, load and railway carriage is a piece of
// geometry in one BatchedMesh with one material, so all traffic costs a single
// draw call. Wheels, pedals, legs, handlebars and dents are animated in the
// vertex shader from a small per-instance data texture.

import * as THREE from 'three';
import { VB, PEDAL } from './traffic-build.js';
import { createAtlas, ART_GLSL } from './traffic-atlas.js';
import { PIECES } from './traffic-models.js';

const MAX = 420; // pieces on screen and off

const VERT_PARS = /* glsl */`
attribute vec4 aCol, aMat, aPart; uniform highp sampler2D tInst; uniform float uTime, uNight;
varying vec3 vTint, vLoc, vLN, vEm; varying vec4 vSurf; varying vec2 vTUv; varying vec3 vMode;
${ART_GLSL}
float th(float n){ return fract(sin(n*12.9898+4.1)*43758.5453); }
#define SR(r,g,b) pow(vec3(r,g,b)/255.,vec3(2.2))
vec3 tSkin(float h){ return mix(SR(108.,70.,46.),SR(178.,130.,96.),h); }
vec3 tShirt(float h){ int i=int(h*12.); return i==0?SR(214.,210.,198.):i==1?SR(134.,160.,188.):i==2?SR(146.,148.,150.):i==3?SR(52.,68.,110.):i==4?SR(118.,42.,44.):i==5?SR(74.,110.,82.):i==6?SR(158.,132.,98.):i==7?SR(120.,84.,130.):i==8?SR(48.,46.,50.):i==9?SR(208.,190.,146.):i==10?SR(168.,44.,38.):SR(172.,176.,172.); }
vec3 tLower(float h){ int i=int(h*7.); return i==0?SR(48.,50.,56.):i==1?SR(40.,48.,74.):i==2?SR(138.,120.,92.):i==3?SR(32.,31.,33.):i==4?SR(92.,72.,54.):i==5?SR(74.,92.,122.):SR(112.,110.,104.); }
vec3 tSari(float h){ int i=int(h*9.); return i==0?SR(190.,42.,88.):i==1?SR(178.,34.,36.):i==2?SR(26.,122.,118.):i==3?SR(214.,154.,48.):i==4?SR(44.,120.,66.):i==5?SR(110.,54.,142.):i==6?SR(92.,142.,190.):i==7?SR(206.,96.,40.):SR(206.,120.,140.); }
vec3 slotTint(float slot, float seed, vec3 paint, vec3 trim){
  int s=int(slot+.5); float h=th(seed*71.+slot*3.7);
  if(s==0) return vec3(1.); if(s==1) return paint; if(s==2) return trim;
  if(s==3||s==8||s==11) return tSkin(h); if(s==4||s==6||s==9) return tShirt(h); if(s==5||s==7) return tLower(h); return tSari(h);
}
void rx(inout vec3 p, inout vec3 n, vec2 c, float a){ float C=cos(a), S=sin(a); vec2 q=p.yz-c; p.yz=c+vec2(q.x*C-q.y*S,q.x*S+q.y*C); n.yz=vec2(n.y*C-n.z*S,n.y*S+n.z*C); }
void ry(inout vec3 p, inout vec3 n, vec2 c, float a){ float C=cos(a), S=sin(a); vec2 q=p.xz-c; p.xz=c+vec2(q.x*C+q.y*S,q.y*C-q.x*S); n.xz=vec2(n.x*C+n.z*S,n.z*C-n.x*S); }
// Knee position in the rider's side plane (y, z) for a pedal angle.
vec2 knee(vec2 h, vec2 a){ vec2 d=a-h; float L=min(length(d),${(PEDAL.thigh + PEDAL.shin - 0.001).toFixed(4)}); vec2 u=normalize(d); float k=(${(PEDAL.thigh ** 2 - PEDAL.shin ** 2).toFixed(6)}+L*L)/(2.*L), q=sqrt(max(0.,${(PEDAL.thigh ** 2).toFixed(6)}-k*k)); return h+u*k+vec2(u.y,-u.x)*q; }
void poseVertex(inout vec3 p, inout vec3 n, vec4 K, vec4 D, float seed){
  int k=int(K.w); float r=fract(K.w), t=uTime;
  if(k==0) return;
  if(k==1||k==2||k==15) rx(p,n,K.yz,D.x/max(r,.05));
  if(k==2||k==3) ry(p,n,K.xz,D.y);
  else if(k==15) ry(p,n,vec2(0.,K.x),D.y);
  else if(k==4) rx(p,n,K.yz,D.x*1.34);
  else if(k==5||k==6){ float a0=k==5?0.:3.14159265, a=a0+D.x*1.34; p.yz+=${PEDAL.r.toFixed(3)}*vec2(cos(a)-cos(a0),sin(a)-sin(a0)); }
  else if(k>=7&&k<=12){
    float a0=k<10?0.:3.14159265, a=a0+D.x*1.34; int j=k<10?k-7:k-10;
    vec2 H=vec2(${PEDAL.hipY},${PEDAL.hipZ}), C=vec2(${PEDAL.crankY.toFixed(3)}+.075,${PEDAL.crankZ.toFixed(3)}-.04), A0=C+${PEDAL.r.toFixed(3)}*vec2(cos(a0),sin(a0)), A1=C+${PEDAL.r.toFixed(3)}*vec2(cos(a),sin(a)), K0=knee(H,A0), K1=knee(H,A1);
    if(j==0){ vec2 u=K0-H, v=K1-H; rx(p,n,H,atan(v.y,v.x)-atan(u.y,u.x)); }
    else if(j==1){ vec2 u=A0-K0, v=A1-K1; rx(p,n,K0,atan(v.y,v.x)-atan(u.y,u.x)); p.yz+=K1-K0; }
    else p.yz+=A1-A0;
  }
  else if(k==13) rx(p,n,K.yz,sin(t*13.)*r);
  else if(k==14){ float d=length(p-K.xyz), f=seed*50.+K.x*9.+K.z*4.; p.x+=sin(t*7.+f)*d*r; p.z+=(cos(t*8.7+f)-.6)*d*r; }
  else if(k==16) p+=vec3(sin(t*61.),sin(t*83.+1.),0.)*r*.016;
  else if(k==17) rx(p,n,K.yz,t*17.);
  else if(k==18){ float f=seed*37.+K.x*7.+K.z*5.; ry(p,n,K.xz,r*(sin(t*.63+f)*.9+sin(t*1.7+f*2.3)*.5)); p.z+=(p.y-K.y)*r*.10*sin(t*1.1+f*3.); }
}
void crumple(inout vec3 p, inout vec3 n, vec4 D, vec3 hit, float seed){
  float d=D.z; vec3 q=p-hit; float w=exp(-dot(q,q)*1.5)*d; vec3 c=sin(p.yzx*8.3+seed*20.)*cos(p.zxy*6.1+seed*9.);
  p+=normalize(vec3(0.,.75,0.)-hit+vec3(1e-3))*w*.42+c*(w*.16+d*.035); n=normalize(n+c.zxy*(w*1.5+d*.35));
}`;

const VERT_POSE = /* glsl */`
int iid=int(getIndirectIndex(gl_DrawID)); vec4 I0=texelFetch(tInst,ivec2(0,iid),0), I1=texelFetch(tInst,ivec2(1,iid),0), I2=texelFetch(tInst,ivec2(2,iid),0), I3=texelFetch(tInst,ivec2(3,iid),0);
vec3 vp=position, vn=normal; poseVertex(vp,vn,aPart,I1,I0.w); if(I1.z>0.&&aCol.w>.12) crumple(vp,vn,I1,I2.xyz,I0.w);`;

const VERT_SURF = /* glsl */`
float slot=floor(aMat.z*255.+.5), code=floor(aMat.w*255.+.5);
vTint=aCol.rgb*aCol.rgb*slotTint(slot,I0.w,I0.rgb,I3.rgb); vLoc=vp; vLN=vn; vTUv=uv;
float wd=I1.z*exp(-dot(vp-I2.xyz,vp-I2.xyz)*1.2); vSurf=vec4(aMat.x,aMat.y,aCol.w*I3.w,aCol.w>.12?wd:0.);
vMode=vec3(0.,I1.w,I0.w); vEm=vec3(0.);
if(code>=16.){ float g=mod(code,16.); vec2 a=ART[int(g)]; vTUv.y-=floor(th(I0.w*31.+g*5.3)*a.x)*a.y; vMode.x=code<32.?1.:code<48.?2.:0.; }
else if(code>.5){
  float L=I2.w; bool on=mod(L,2.)>.5, br=mod(floor(L/2.),2.)>.5, li=mod(floor(L/4.),2.)>.5, ri=mod(floor(L/8.),2.)>.5, sp=mod(floor(L/16.),2.)>.5; float bl=step(.5,fract(uTime*1.6+I0.w)); int c=int(code);
  if(c==1) vEm=vec3(1.,.92,.76)*(on?.5+4.5*uNight:0.); else if(c==2) vEm=vec3(1.,.045,.03)*((on?1.1*uNight:0.)+(br?2.6:0.)); else if(c==3) vEm=vec3(1.,.42,.04)*(li?2.8*bl:0.); else if(c==4) vEm=vec3(1.,.42,.04)*(ri?2.8*bl:0.);
  else if(c==5) vEm=vec3(1.,.70,.38)*uNight*(.16+.7*vTint.g); else if(c==6) vEm=vec3(1.,.05,.03)*(sp?4.*step(.5,fract(uTime*2.3)):0.); else if(c==7) vEm=vec3(.1,.25,1.)*(sp?4.*step(.5,fract(uTime*2.3+.5)):0.);
  else if(c==8) vEm=vec3(1.,.04,.02)*(sp?4.*step(.5,fract(uTime*1.1)):0.); else if(c==9) vEm=vec3(1.,.04,.02)*(sp?4.*step(.5,fract(uTime*1.1+.5)):0.); else if(c==10) vEm=vec3(1.,.93,.78)*6.; else if(c==12) vMode.x=3.+step(th(I0.w*17.3+slot*1.9),.5); else if(c==13) vMode.x=5.; else if(c==11) vEm=vTint*uNight*(1.6+1.4*sin(uTime*3.+position.x*40.));
}`;

const FRAG_PARS = /* glsl */`
varying vec3 vTint, vLoc, vLN, vEm; varying vec4 vSurf; varying vec2 vTUv; varying vec3 vMode; uniform sampler2D tAtlas, tGrime; vec4 vGr; float vDu;`;

const FRAG_MAP = /* glsl */`
{ if(vMode.y<.999){ float h=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); if(h>vMode.y) discard; } // fades in and out by dither
  vec4 tx=texture2D(tAtlas,vTUv); vec3 an=abs(vLN); vec2 gu=an.x>max(an.y,an.z)?vLoc.zy:an.y>an.z?vLoc.xz:vLoc.xy; vGr=texture2D(tGrime,gu*.42+vMode.z*7.);
  vec3 c=vTint; float al=1.;
  if(vMode.x<.5) c*=tx.rgb; else if(vMode.x<1.5) c=mix(c,tx.rgb,tx.a); else if(vMode.x<2.5){ c*=tx.rgb; al=tx.a; } else if(vMode.x<4.5) c*=mix(vec3(.9),tx.rgb,vMode.x-3.);
  // Road dust: thick low down and on ledges, streaked elsewhere.
  float low=1.-smoothstep(.12,1.25,vLoc.y), up=smoothstep(.5,.95,vLN.y);
  vDu=clamp(vSurf.z*(low*.85+up*.45+.16)*(vGr.r*2.1-.45),0.,.92)*step(.05,vSurf.z);
  float chip=smoothstep(.80,.88,vGr.g)*step(.6,vSurf.z)*(1.-vSurf.y);
  c=mix(c,vec3(.115,.075,.05),chip*.7); c=mix(c,vec3(.10,.085,.075),clamp(vSurf.w*(vGr.g*2.4-.3),0.,.85)); c=mix(c,vec3(.44,.35,.235),vDu*.82);
  diffuseColor=vec4(c,al); }`;

export function createFleet(ctx) {
  const { scene, q, baker, atm } = ctx, atlas = createAtlas(q);
  // r: blotchy grime, g: fine speckle for chips, b,a: slow waviness of old sheet metal.
  const grime = baker.image({ width: 512, srgb: false, clamp: false, seed: 9, pixel: 'vec4 pixel(vec2 uv){ float a=tfbm(uv,vec2(5.,4.),6,uSeed), s=tfbm(uv,vec2(22.,3.),4,uSeed+3.), f=tfbm(uv,34.,4,uSeed+7.); return vec4(a*.62+s*.38, f*.75+a*.35, tfbm(uv,4.,3,uSeed+11.), tfbm(uv,4.,3,uSeed+19.)); }' });
  const inst = new Float32Array(MAX * 16), instTex = new THREE.DataTexture(inst, 4, MAX, THREE.RGBAFormat, THREE.FloatType);
  instTex.needsUpdate = true;
  const uniforms = { tInst: { value: instTex }, tAtlas: { value: atlas.tex }, tGrime: { value: grime } };

  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, alphaTest: 0.38 });
  mat.alphaToCoverage = q.msaa > 0; mat.name = 'traffic'; mat.envMapIntensity = 1;
  mat.onBeforeCompile = (s) => {
    atm.patch(s); Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <batching_pars_vertex>', `#include <batching_pars_vertex>\n${VERT_PARS}`)
      .replace('#include <beginnormal_vertex>', `${VERT_POSE}\nvec3 objectNormal=vn;`).replace('#include <begin_vertex>', `vec3 transformed=vp;\n${VERT_SURF}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`).replace('#include <map_fragment>', FRAG_MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mix(vSurf.x+(vGr.r-.5)*.16,.96,vDu*.9)+vSurf.w*.3,.05,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vSurf.y*(1.-vDu*.95);')
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n${q.msaa > 0 ? 'if(vMode.x>4.5) diffuseColor.a=.26+.4*vDu+.42*(1.-smoothstep(.02,.22,vTint.g));' : 'if(vMode.x>4.5) discard;'}`)
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+vec3(vGr.b-.5,vGr.a-.5,0.)*step(.3,vSurf.z)*.22);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vEm;')
      .replace('#include <aomap_fragment>', '{ float ao=mix(1.,.42+.58*smoothstep(0.,.7,vLoc.y),step(.05,vSurf.z))*(1.-.45*max(0.,-vLN.y)); reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=ao; }');
  };
  mat.customProgramCacheKey = () => 'traffic';
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (s) => {
    atm.patch(s); Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <batching_pars_vertex>', `#include <batching_pars_vertex>\n${VERT_PARS}`).replace('#include <begin_vertex>', `${VERT_POSE}\nvec3 transformed=vp; vTUv=uv; vMode=vec3(floor(aMat.w*255.+.5),I1.w,0.);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTUv; varying vec3 vMode; uniform sampler2D tAtlas;').replace('#include <map_fragment>', // Light passes through glass, and wire mesh is judged by its average: it is far finer than a shadow texel.
      'if(vMode.x>31.5&&vMode.x<47.5&&textureLod(tAtlas,vTUv,3.).a<.4) discard; if(abs(vMode.x-13.)<.5||vMode.y<.5) discard;');
  };
  depth.customProgramCacheKey = () => 'trafficDepth';

  // ------------------------------------------------------------------ geometry
  const pieces = {};
  let nv = 0, ni = 0;
  for (const name in PIECES) {
    const lods = [0, 1, 2].map((l) => { const b = new VB(atlas.cells); PIECES[name](b, l); nv += b.n; ni += b.idx.length; const g = b.geometry(); g.computeBoundingBox(); g.computeBoundingSphere(); return g; });
    pieces[name] = { name, lods, tris: lods.map((g) => g.index.count / 3), r: lods[0].boundingSphere.radius, ids: null };
  }
  const batch = new THREE.BatchedMesh(MAX, nv, ni, mat);
  batch.name = 'traffic'; batch.customDepthMaterial = depth; batch.castShadow = batch.receiveShadow = true; batch.frustumCulled = false; batch.sortObjects = false; batch.matrixAutoUpdate = false;
  for (const p of Object.values(pieces)) { p.ids = p.lods.map((g) => { const id = batch.addGeometry(g); g.dispose(); return id; }); p.lods = null; }
  scene.add(batch);
  const free = [], first = Object.values(pieces)[0].ids[0];
  for (let i = MAX - 1; i >= 0; i--) free.push(batch.addInstance(first));
  free.reverse(); for (const id of free) batch.setVisibleAt(id, false);

  // ------------------------------------------------------------------ soft shadow underneath, and light thrown on the road at night
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), NS = 64;
  const blobTex = baker.image({ width: 128, srgb: false, seed: 1, pixel: 'vec4 pixel(vec2 uv){ vec2 p=abs(uv-.5)*2.; float d=length(max(p-vec2(.45),0.))/.55; float a=1.-smoothstep(0.,1.,d); return vec4(0.,0.,0.,a*a*.72); }' });
  const blob = new THREE.InstancedMesh(flat, new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), NS);
  const beamTex = baker.image({ width: 128, height: 256, srgb: true, seed: 1, pixel: 'vec4 pixel(vec2 uv){ float z=1.-uv.y, x=(uv.x-.5)*2.; float w=.22+z*.75; float a=exp(-pow(x/w,2.)*3.)*smoothstep(0.,.14,z)*pow(max(0.,1.-z),1.5); a*=smoothstep(1.,.8,abs(x)); return vec4(vec3(1.,.88,.66)*a,1.); }' });
  const beam = new THREE.InstancedMesh(flat, new THREE.MeshBasicMaterial({ map: beamTex, color: 0x6b6256, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), NS);
  for (const [m, o, n] of [[blob, -12, 'trafficShade'], [beam, -10, 'trafficBeams']]) { m.name = n; m.frustumCulled = false; m.renderOrder = o; m.count = 0; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }

  beam.material.defines = { FOG_ADDITIVE: '' };
  const m4 = new THREE.Matrix4(), cam = ctx.camera.position, D0 = q.mobile ? 13 : 20 + q.treeNear * 0.14, D1 = q.mobile ? 42 : 40 + q.treeNear * 0.55;
  let nb = 0, nl = 0;
  // What throws a shadow: not wires or track (too thin or flat: they only make
  // dots on the road), and not the outlines of people far away.
  const FLAT = new Set(['wires', 'track', 'deck']), casts = new Uint8Array(MAX);
  batch.onBeforeShadow = (r, o, c, shadowCam, geo, depth) => {
    batch.onBeforeRender(r, null, shadowCam, geo, depth);
    const n = batch._multiDrawCount, ix = batch._indirectTexture.image.data, st = batch._multiDrawStarts, ct = batch._multiDrawCounts; let k = 0;
    for (let i = 0; i < n; i++) if (casts[ix[i]]) { st[k] = st[i]; ct[k] = ct[i]; ix[k] = ix[i]; k++; }
    batch._multiDrawCount = k;
  };
  const castOf = (h) => (FLAT.has(h.piece.name) || (h.lod === 2 && h.piece.name.startsWith('coach.')) ? 0 : 1);
  const fleet = {
    pieces, batch, material: mat, atlas,
    has: (name) => !!pieces[name],
    /** Takes a piece from the pool, or null when all are in use. Its data block is h.d (16 floats, see write). */
    add(name) {
      const id = free.pop(); if (id === undefined || !pieces[name]) { if (id !== undefined) free.push(id); return null; }
      const h = { id, piece: pieces[name], lod: 2, o: id * 16, shown: true }; casts[id] = castOf(h);
      batch.setGeometryIdAt(id, h.piece.ids[2]); batch.setVisibleAt(id, true); inst.fill(0, h.o, h.o + 16); inst[h.o + 7] = 1; inst[h.o + 15] = 0.8;
      return h;
    },
    remove(h) { if (!h || h.id < 0) return; batch.setVisibleAt(h.id, false); free.push(h.id); h.id = -1; },
    swap(h, name) { h.piece = pieces[name]; h.lod = -1; },
    show(h, on) { if (h.shown !== on) { h.shown = on; batch.setVisibleAt(h.id, on); } },
    /** Colours and seed: fixed for the life of a piece. dust 0..1. */
    paint(h, paint, trim, seed, dust = 0.8) { const o = h.o; inst[o] = paint.r; inst[o + 1] = paint.g; inst[o + 2] = paint.b; inst[o + 3] = seed; inst[o + 12] = trim.r; inst[o + 13] = trim.g; inst[o + 14] = trim.b; inst[o + 15] = dust; },
    /** Motion for this frame. lights: 1 head/tail, 2 brake, 4 left, 8 right, 16 beacon. */
    write(h, roll, steer, damage, fade, lights) { const o = h.o; inst[o + 4] = roll; inst[o + 5] = steer; inst[o + 6] = damage; inst[o + 7] = fade; inst[o + 11] = lights; },
    dent(h, x, y, z) { const o = h.o; inst[o + 8] = x; inst[o + 9] = y; inst[o + 10] = z; },
    /** World matrix; picks the level of detail from the camera distance. */
    place(h, matrix) {
      const e = matrix.elements, d = Math.hypot(e[12] - cam.x, e[13] - cam.y, e[14] - cam.z) / (0.75 + Math.min(6, h.piece.r) * 0.16), k = h.lod === 0 ? 1.08 : 1, want = d < D0 * k ? 0 : d < D1 * (h.lod === 1 ? 1.06 : 1) ? 1 : 2;
      if (want !== h.lod) { h.lod = want; batch.setGeometryIdAt(h.id, h.piece.ids[want]); casts[h.id] = castOf(h); }
      batch.setMatrixAt(h.id, matrix);
    },
    begin() { nb = nl = 0; },
    /** Soft contact shadow and headlight pool for a vehicle whose origin matrix is given. */
    ground(matrix, hx, hz, light, alpha = 1) {
      if (nb < NS && alpha > 0.5) { m4.makeScale(hx * 2.5, 1, hz * 2.25); m4.elements[13] = 0.03; blob.setMatrixAt(nb++, m4.premultiply(matrix)); }
      if (light && nl < NS) { m4.makeScale(5.4, 1, 12); m4.elements[13] = 0.05; m4.elements[14] = hz + 5.6; beam.setMatrixAt(nl++, m4.premultiply(matrix)); }
    },
    end() {
      blob.count = nb; blob.visible = nb > 0; if (nb) { blob.instanceMatrix.clearUpdateRanges(); blob.instanceMatrix.addUpdateRange(0, nb * 16); blob.instanceMatrix.needsUpdate = true; }
      const lit = atm.night > 0.2 && nl > 0; beam.count = nl; beam.visible = lit;
      if (lit) { beam.material.color.setRGB(0.5, 0.45, 0.36).multiplyScalar(atm.night); beam.instanceMatrix.clearUpdateRanges(); beam.instanceMatrix.addUpdateRange(0, nl * 16); beam.instanceMatrix.needsUpdate = true; }
      instTex.needsUpdate = true;
    },
    get freeCount() { return free.length; },
  };
  return fleet;
}
