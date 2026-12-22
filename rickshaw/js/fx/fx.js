// Dust, smoke, sparks, flames, water, flying debris, tyre marks, drifting motes
// and the markers for passengers and destinations.
//
// Particles and debris live on the GPU: the CPU writes a particle once when it
// is born (into a ring buffer) and the vertex shader works out where it is from
// its age. A thousand of them cost nothing per frame.

import * as THREE from 'three';
import { clamp, clamp01, lerp, makeRng, TAU } from '../core/util.js';
import { ATM } from '../render/atmosphere.js';

const STRIDE = 20, GRAV = 9.81;

// ------------------------------------------------------------------ ring buffer of instances
class Ring {
  constructor(count, base) {
    this.count = count; this.next = 0; this.alive = 0; this.lo = Infinity; this.hi = -1;
    this.data = new Float32Array(count * STRIDE).fill(-1e5);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1).setUsage(THREE.DynamicDrawUsage);
    this.geo = new THREE.InstancedBufferGeometry();
    if (base.index) this.geo.setIndex(base.index);
    for (const k in base.attributes) this.geo.setAttribute(k, base.attributes[k]);
    for (let i = 0; i < 5; i++) this.geo.setAttribute(`a${i}`, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4));
    this.geo.instanceCount = count;
  }
  /** Returns the offset to write the next instance to. `until` = when it is gone. */
  take(until) {
    const i = this.next;
    this.next = (i + 1) % this.count;
    if (i < this.lo) this.lo = i;
    if (i > this.hi) this.hi = i;
    if (until > this.alive) this.alive = until;
    return i * STRIDE;
  }
  flush() {
    if (this.hi < 0) return;
    // Ranges pile up until the renderer has uploaded them (it clears the list itself).
    this.buf.addUpdateRange(this.lo * STRIDE, (this.hi - this.lo + 1) * STRIDE);
    this.buf.needsUpdate = true;
    this.lo = Infinity; this.hi = -1;
  }
}

// What flies off each material. shape: which mesh; light pieces flutter down, heavy ones bounce.
const srgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const DEBRIS = {
  brick: { parts: [['chunk', 1, 0.035, 0.11, ['#a4553b', '#8f4a35', '#b56a4b', '#7d4333']]], n: 14, dust: [0.62, 0.36, 0.26] },
  concrete: { parts: [['chunk', 1, 0.03, 0.11, ['#a9a59b', '#8d897f', '#c2beb2']]], n: 14, dust: [0.55, 0.53, 0.48] },
  clay: { parts: [['chunk', 1, 0.03, 0.08, ['#a65a38', '#8b4a2f', '#b86f47']]], n: 12, dust: [0.55, 0.36, 0.25] },
  mud: { parts: [['chunk', 1, 0.03, 0.10, ['#7b6448', '#6a553c', '#8d7455']]], n: 14, dust: [0.42, 0.33, 0.23] },
  tin: { parts: [['plate', 0.8, 0.06, 0.24, ['#9aa0a2', '#8b5a3c', '#7a7d7e', '#6d4a35'], 0.45, 0.7], ['stick', 0.2, 0.08, 0.2, ['#8a6b48']]], n: 9, dust: [0.34, 0.26, 0.2], sparks: 1 },
  metal: { parts: [['plate', 0.7, 0.03, 0.12, ['#55585a', '#1f5a3c', '#8d9092', '#2b2d2f'], 0.4, 0.8], ['chunk', 0.3, 0.015, 0.04, ['#2c2d2e', '#6b6e70'], 0.5, 0.8]], n: 9, dust: null, sparks: 1 },
  glass: { parts: [['plate', 1, 0.012, 0.05, ['#cfe0dc', '#b7cfcb', '#e6f0ee'], 0.08, 0]], n: 26, dust: null },
  wood: { parts: [['stick', 0.75, 0.10, 0.42, ['#8f6b45', '#a47d53', '#6f5236', '#b8946a']], ['plate', 0.25, 0.08, 0.2, ['#8f6b45', '#a47d53']]], n: 14, dust: [0.42, 0.32, 0.22] },
  bamboo: { parts: [['stick', 1, 0.14, 0.6, ['#b7a566', '#9d8c52', '#cbbb80', '#8a8f4c']]], n: 12, dust: [0.44, 0.38, 0.25] },
  tree: { parts: [['stick', 0.35, 0.08, 0.3, ['#6a5540', '#54432f']], ['plate', 0.65, 0.05, 0.11, ['#4d6a2a', '#6b8537', '#8b8a3c', '#3d5a26'], 0.8, 0, 1.4]], n: 20, dust: [0.36, 0.30, 0.2] },
  leaf: { parts: [['plate', 1, 0.05, 0.12, ['#4d6a2a', '#6b8537', '#a59a45', '#8a7436'], 0.8, 0, 1.2]], n: 10, dust: null },
  hay: { parts: [['stick', 1, 0.10, 0.34, ['#cfae5f', '#e0c47c', '#b8954a', '#d8bb70'], 0.8, 0, 1.7]], n: 24, dust: [0.66, 0.54, 0.32] },
  cloth: { parts: [['plate', 1, 0.10, 0.26, ['#c4452f', '#2d6ea8', '#e0a52c', '#e9e2cf', '#2f8054'], 0.9, 0, 1.5]], n: 7, dust: null },
  paper: { parts: [['plate', 1, 0.06, 0.15, ['#e9e2cf', '#d8cfb8', '#c9bd9c'], 0.9, 0, 1.1]], n: 8, dust: null },
  fruit: { parts: [['ball', 1, 0.030, 0.046, ['#e2761b', '#d9281e', '#e89a20', '#7fa32f', '#c73a22']]], n: 14, dust: null },
  plastic: { parts: [['plate', 0.8, 0.04, 0.14, ['#2c66b0', '#c8362b', '#e6b321', '#1f8a52', '#e4e4de'], 0.35, 0]], n: 9, dust: null },
  feather: { parts: [['plate', 1, 0.03, 0.07, ['#f2ece0', '#b9743a', '#8c4f28', '#efe6d2'], 0.9, 0, 0.55]], n: 12, dust: null },
  dirt: { parts: [['chunk', 1, 0.012, 0.045, ['#8a7253', '#776145', '#9c8463']]], n: 10, dust: [0.52, 0.42, 0.30] },
};
DEBRIS.thatch = DEBRIS.hay; DEBRIS.straw = DEBRIS.hay; DEBRIS.crop = { parts: [['plate', 0.6, 0.05, 0.16, ['#6d8a32', '#88a040', '#55742a'], 0.8, 0, 1.6], ['stick', 0.4, 0.08, 0.2, ['#8a9a45', '#a39a52'], 0.8, 0, 1.8]], n: 12, dust: null };
for (const k in DEBRIS) for (const p of DEBRIS[k].parts) p[4] = p[4].map(srgb);

// Dust colour by ground type (linear).
const GROUND = { asphalt: [0.50, 0.46, 0.40], dirt: [0.60, 0.48, 0.34], sand: [0.66, 0.56, 0.42], grass: [0.46, 0.40, 0.27], field: [0.52, 0.42, 0.30], crop: [0.44, 0.40, 0.26], paved: [0.50, 0.47, 0.42], wood: [0.45, 0.38, 0.28], water: [0.6, 0.62, 0.6] };

export function create(ctx) {
  const { scene, events, terrain, q, player, camera, layout: L } = ctx, rng = makeRng(90210), R = Math.random;
  const now = () => ATM.uTime.value, scale = clamp(q.particles / 2200, 0.25, 1.5);

  // ================================================================ soft particles
  // One sheet of four puffs: r = density, gb = normal for lighting, a = wisps to dissolve with.
  const puffTex = ctx.baker.image({ width: 512, srgb: false, pixel: /* glsl */`
    float den(vec2 p, float id){ float r=length(p); vec2 u=p*.5+.5; vec2 w=vec2(tfbm(u,vec2(4.),4,id*7.+1.),tfbm(u,vec2(4.),4,id*7.+3.))-.5; float n=tfbm(u+w*.22,vec2(5.),5,id*7.+5.);
      float body=1.-smoothstep(.15,.92,r+(n-.5)*.85); return body*(.55+.65*n); }
    vec4 pixel(vec2 uv){ vec2 c=floor(uv*2.), p=fract(uv*2.)*2.-1.; float id=c.x+c.y*2.; float d=den(p,id), e=.03;
      vec2 g=vec2(den(p-vec2(e,0.),id)-den(p+vec2(e,0.),id),den(p-vec2(0.,e),id)-den(p+vec2(0.,e),id))*3.2+p*.62;
      d*=1.-smoothstep(.82,.98,length(p)); vec3 n=normalize(vec3(g,.75)); vec2 u=p*.5+.5; float wsp=tridge(u,4.,4,id*5.+2.); return vec4(d,n.xy*.5+.5,wsp); }` });

  const quad = new THREE.BufferGeometry();
  quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const soft = new Ring(Math.max(300, q.particles | 0), quad);
  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { tPuff: { value: null }, uSunI: { value: 5 }, uWind: { value: new THREE.Vector2(0.55, 0.25) }, uNear: { value: new THREE.Vector2(0.6, 2) }, uHeadP: { value: new THREE.Vector4() }, uHeadD: { value: new THREE.Vector3(0, 0, 1) } }]),
    // a0 = position, birth · a1 = velocity, life · a2 = start size, end size, turn, kind · a3 = colour, opacity · a4 = drag, gravity, ground height, stretch
    // kinds: 0 puff, 1 flame, 2 spark (glows), 3 droplet, 4 ripple lying on water, 5 smoke from a fire
    vertexShader: /* glsl */`
      #include <fog_pars_vertex>
      attribute vec4 a0,a1,a2,a3,a4; uniform float uTime; uniform vec2 uWind, uNear; uniform vec4 uHeadP; uniform vec3 uHeadD;
      varying vec2 vP; varying vec4 vC; varying vec4 vI; varying vec4 vR; varying float vHead;
      void main(){
        float t=uTime-a0.w, life=a1.w; vP=position.xy; vC=a3; vHead=0.; vI=vec4(0.); vR=vec4(0.);
        if(t<0.||t>=life){ gl_Position=vec4(0.,0.,-5.,1.); return; }
        float age=t/life, k=max(a4.x,.02), f=(1.-exp(-k*t))/k, kind=a2.w, seed=fract(a0.w*7.13+a2.z*3.7);
        vec3 p=a0.xyz+a1.xyz*f; p.y+=a4.y*(t-f)/k;
        float drift=(kind<.5||kind>4.5)?1.:kind<1.5?.3:0.;
        p.xz+=uWind*drift*max(0.,t-.15)*(.6+.8*seed);
        p+=drift*.16*min(t,3.)*vec3(sin(t*1.3+seed*40.),.4*sin(t*1.7+seed*70.),cos(t*1.1+seed*55.));
        float s=mix(a2.x,a2.y,kind>3.5&&kind<4.5?age:1.-pow(1.-age,2.2));
        if(kind<.5) p.y=max(p.y,a4.z+s*.32);
        float fade=1.; if((kind>1.5&&kind<3.5)) fade=step(a4.z-.02,p.y);
        vec4 mv=viewMatrix*vec4(p,1.); vec2 c=position.xy; float turn=a2.z+(seed-.5)*t*(kind<.5?.5:1.2);
        if(kind>3.5&&kind<4.5){ mv=viewMatrix*vec4(p+vec3(c.x,0.,c.y)*s,1.); }
        else if(a4.w>0.){ // streaks: stretched along the way they fly
          vec3 v=a1.xyz*exp(-k*t); v.y+=a4.y*f; vec3 vv=(viewMatrix*vec4(v,0.)).xyz; float l=length(vv.xy); vec2 d=l>1e-3?vv.xy/l:vec2(0.,1.); mv.xy+=vec2(-d.y,d.x)*c.x*s+d*c.y*(s+l*a4.w);
        } else { float cs=cos(turn), sn=sin(turn); mv.xy+=vec2(c.x*cs-c.y*sn,c.x*sn+c.y*cs)*s; }
        vec4 mvPosition=mv; gl_Position=projectionMatrix*mv;
        #include <fog_vertex>
        float dist=-mv.z; vC.a*=fade*smoothstep(uNear.x,uNear.y,dist);
        vI=vec4(age,kind,seed,t); vec3 wp=(vec4(mv.xyz,0.)*viewMatrix).xyz+cameraPosition; vR=vec4(cos(turn),sin(turn),wp.y-a4.z,s);
        if(uHeadP.w>0.){ vec3 h=p-uHeadP.xyz; float hd=length(h); vHead=uHeadP.w*smoothstep(.80,.97,dot(h/hd,uHeadD))*22./(6.+hd*hd); }
      }`,
    fragmentShader: /* glsl */`
      #include <fog_pars_fragment>
      uniform sampler2D tPuff; uniform float uSunI; varying vec2 vP; varying vec4 vC; varying vec4 vI; varying vec4 vR; varying float vHead;
      void main(){
        float age=vI.x, kind=vI.y; vec3 col=vC.rgb; float a=vC.a, glow=0.;
        if(a<.002) discard;
        vec3 ray=normalize(vFogRay);
        if(kind<1.5||kind>4.5){
          vec2 cell=vec2(mod(floor(vI.z*4.),2.),floor(vI.z*2.)); vec4 px=texture2D(tPuff,(cell+vP*.49+.5)*.5);
          float d=px.r;
          if(kind>.5&&kind<1.5){ // flame: hot core, ragged edge, cooling to a dull red
            float heat=clamp(d*1.5-age*1.15+(px.a-.5)*.7,0.,1.); a*=smoothstep(.02,.3,heat); col=mix(vec3(1.,.13,.015),vec3(1.,.62,.20),smoothstep(.25,.95,heat))*(1.6+7.5*heat*heat); glow=1.;
          } else {
            float wear=smoothstep(.05,1.,age); d=smoothstep(wear*.42*px.a,wear*.42*px.a+.55,d); a*=d*smoothstep(0.,.07,age)*(1.-smoothstep(.35,1.,age));
            a*=smoothstep(0.,.12+vR.w*.45,vR.z);
            vec2 n2=px.gb*2.-1.; n2=vec2(n2.x*vR.x-n2.y*vR.y,n2.x*vR.y+n2.y*vR.x); vec3 n=vec3(n2,sqrt(max(0.,1.-dot(n2,n2))));
            vec3 sv=(viewMatrix*vec4(uSunDir,0.)).xyz; float wrap=clamp(dot(n,sv)*.5+.5,0.,1.), fwd=pow(max(dot(ray,uSunDir),0.),5.);
            vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); float sky=.62+.38*dot(n,up);
            vec3 light=uHorizon*1.05*sky+uSunCol*uSunI*.3183*(.28+wrap*.82+fwd*(1.-d*.6)*1.2)+vec3(1.,.86,.62)*vHead;
            if(kind>4.5&&age<.22) light+=vec3(6.,1.6,.25)*(1.-age/.22)*d*step(.8,vC.a);
            col*=light;
          }
        } else if(kind<2.5){ float r=length(vec2(vP.x,vP.y)); float c=max(0.,1.-r); a*=c*(1.-age*.6); col*=(3.+22.*c*c)*(1.-age*age); glow=1.; }
        else if(kind<3.5){ float r=length(vP); a*=smoothstep(1.,.35,r)*(1.-smoothstep(.7,1.,age)); vec3 nn=vec3(vP,1.-r); col*=uHorizon*.85+uSunCol*uSunI*.12+uSunCol*uSunI*.8*pow(max(dot(ray,uSunDir),0.),6.); col+=smoothstep(.45,.1,length(vP-vec2(-.25,.35)))*uSunCol*uSunI*.16; }
        else { float r=length(vP); float w=sin(r*22.-vI.w*7.)*.5+.5; a*=smoothstep(1.,.82,r)*smoothstep(.35,.8,r)*(.35+.65*w)*(1.-age); col*=uHorizon; }
        float fd=length(vFogRay), ff=atmFog(ray,fd,cameraPosition.y);
        if(glow>.5) gl_FragColor=vec4(col*a*(1.-ff),a*.25*(1.-ff)); else gl_FragColor=vec4(mix(col,atmSky(normalize(vec3(ray.x,max(ray.y,.015),ray.z))),ff)*a,a);
      }`,
  });
  pMat.uniforms.tPuff.value = puffTex;
  const pMesh = new THREE.Mesh(soft.geo, pMat);
  pMesh.frustumCulled = false; pMesh.renderOrder = 20; pMesh.name = 'fx-soft'; scene.add(pMesh);

  /** The one function that writes a soft particle. */
  function put(x, y, z, vx, vy, vz, life, s0, s1, kind, r, g, b, a, drag, grav, ground, stretch) {
    const t = now(), o = soft.take(t + life), d = soft.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life;
    d[o + 8] = s0; d[o + 9] = s1; d[o + 10] = R() * TAU; d[o + 11] = kind; d[o + 12] = r; d[o + 13] = g; d[o + 14] = b; d[o + 15] = a;
    d[o + 16] = drag; d[o + 17] = grav; d[o + 18] = ground; d[o + 19] = stretch;
  }

  // ================================================================ solid debris
  const shapes = {};
  {
    const chunk = new THREE.IcosahedronGeometry(0.5, 0), cp = chunk.attributes.position;
    // Push corners about so it looks like broken brick, not a die. Equal corners must move equally.
    for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i), k = 0.72 + 0.5 * Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7)); cp.setXYZ(i, x * k, y * k * 0.8, z * k); }
    chunk.computeVertexNormals(); chunk.deleteAttribute('uv'); shapes.chunk = chunk;
    const plate = new THREE.PlaneGeometry(1, 1, 3, 2).toNonIndexed(), pp = plate.attributes.position;
    for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), y = pp.getY(i); pp.setXYZ(i, x * (1 - 0.35 * Math.abs(y * 2) ** 2) + 0.12 * Math.sin(y * 9), Math.sin(x * 4 + y * 3) * 0.16, y * (1 - 0.25 * Math.abs(x * 2) ** 3)); }
    plate.computeVertexNormals(); plate.deleteAttribute('uv'); shapes.plate = plate;
    const stick = new THREE.CylinderGeometry(0.5, 0.35, 1, 4, 2).toNonIndexed(), sp = stick.attributes.position;
    for (let i = 0; i < sp.count; i++) { const y = sp.getY(i); sp.setXYZ(i, sp.getX(i) + Math.sin(y * 2.6) * 0.5, sp.getZ(i), y); }
    stick.computeVertexNormals(); stick.deleteAttribute('uv'); shapes.stick = stick;
    const ball = new THREE.IcosahedronGeometry(0.5, 1); ball.deleteAttribute('uv'); shapes.ball = ball;
  }
  const dMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide });
  // a0 = position, birth · a1 = velocity, life · a2 = ground height, landing time (light) or -1 (heavy), spin, yaw · a3 = colour, roughness + 2 if metal · a4 = size xyz, drag or bounce
  dMat.onBeforeCompile = (s) => {
    ctx.atm.patch(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */`#include <common>
      attribute vec4 a0,a1,a2,a3,a4; uniform float uTime; varying vec4 vDC; vec3 fxP; vec4 fxQ;
      vec3 qrot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
      vec4 qaxis(vec3 a,float r){ return vec4(a*sin(r*.5),cos(r*.5)); }
      void fxPlace(){
        float t=uTime-a0.w, life=a1.w; vec3 p=a0.xyz, v=a1.xyz; float rest=0., spun;
        if(t<0.||t>life){ fxP=vec3(0.,-1e4,0.); fxQ=vec4(0.,0.,0.,1.); return; }
        if(a2.y>=0.){ // light: flutters down at its own pace
          float T=a2.y, k=a4.w, tt=min(t,T), f=(1.-exp(-k*tt))/k, fl=1.-exp(-tt*1.5); p+=v*f; p.y-=9.81*(tt-f)/k; p.xz+=fl*.22*vec2(sin(tt*4.+a2.w),cos(tt*3.3+a2.w*2.))*step(.6,T); rest=smoothstep(T-.12,T,t); spun=tt*a2.z*.5; p.y=max(p.y,a2.x+.012);
        } else { // heavy: bounces, each time lower, then lies still
          float h=max(p.y-a2.x,0.), g=9.81, vy=v.y, tl=t; vec2 vh=v.xz, xz=p.xz; float y=h; spun=0.; rest=1.; float sp=a2.z;
          for(int i=0;i<4;i++){ float T=(vy+sqrt(max(vy*vy+2.*g*h,0.)))/g; if(tl<T){ y=h+vy*tl-.5*g*tl*tl; xz+=vh*tl; spun+=sp*tl; rest=0.; tl=0.; break; } xz+=vh*T; spun+=sp*T; tl-=T; vy=sqrt(max(vy*vy+2.*g*h,0.))*a4.w; h=0.; y=0.; vh*=.62; sp*=.6; }
          if(rest>.5){ float sl=(1.-exp(-4.*tl))/4.; xz+=vh*sl; spun+=sp*.3*sl; rest=smoothstep(0.,.25,tl); }
          p=vec3(xz.x,a2.x+max(y,0.)+a4.y*.42,xz.y);
        }
        vec3 ax=normalize(vec3(sin(a2.w*5.1),.35,cos(a2.w*7.7))); vec4 q=qaxis(ax,a2.w+spun), r=qaxis(vec3(0.,1.,0.),a2.w*3.); if(dot(q,r)<0.) r=-r; fxQ=normalize(mix(q,r,rest)); fxP=p;
      }`).replace('#include <beginnormal_vertex>', `fxPlace(); vec3 fxS=a4.xyz*smoothstep(a1.w,a1.w-1.2,uTime-a0.w); vec3 objectNormal=qrot(fxQ,normal/max(a4.xyz,vec3(1e-3))); objectNormal=normalize(objectNormal); vDC=a3;`)
      .replace('#include <begin_vertex>', 'vec3 transformed=fxP+qrot(fxQ,position*fxS);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vDC;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=vDC.rgb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mod(vDC.a,2.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=step(1.99,vDC.a)*.85;');
  };
  dMat.customProgramCacheKey = () => 'fx-debris';
  const pools = {};
  for (const [k, n] of [['chunk', 260], ['plate', 280], ['stick', 420], ['ball', 110]]) {
    const ring = new Ring(Math.max(40, Math.round(n * scale)), shapes[k]), mesh = new THREE.Mesh(ring.geo, dMat);
    mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.visible = false; mesh.name = `fx-${k}`; scene.add(mesh);
    pools[k] = { ring, mesh };
  }
  /** One solid piece. fall = terminal speed in m/s for light things, 0 for heavy ones. */
  function piece(shape, x, y, z, vx, vy, vz, sx, sy, sz, col, rough, metal, fall, life) {
    const ring = pools[shape].ring, t = now(), T0 = fall ? 0.8 : (vy + Math.sqrt(Math.max(0, vy * vy + 2 * GRAV * 0.8))) / GRAV;
    let g = terrain.height(x + vx * T0 * 0.8, z + vz * T0 * 0.8), land = -1, k = 0.18 + R() * 0.22;
    const wl = terrain.waterLevel(x, z); if (wl > g) g = wl - 0.02;
    if (y < g) y = g + 0.03;
    if (fall) { // time to reach the ground with drag, by bisection
      k = GRAV / fall; let a = 0, b = 30;
      for (let i = 0; i < 14; i++) { const m = (a + b) / 2, f = (1 - Math.exp(-k * m)) / k, h = y + vy * f - fall * (m - f); if (h > g) a = m; else b = m; }
      land = b; const f = (1 - Math.exp(-k * b)) / k; g = Math.max(g, terrain.height(x + vx * f, z + vz * f)); life = Math.max(life, land + 3);
    }
    const o = ring.take(t + life), d = ring.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life;
    d[o + 8] = g; d[o + 9] = land; d[o + 10] = (R() < 0.5 ? -1 : 1) * (4 + R() * 14); d[o + 11] = R() * TAU; d[o + 12] = col[0]; d[o + 13] = col[1]; d[o + 14] = col[2]; d[o + 15] = Math.min(rough, 0.98) + (metal ? 2 : 0);
    d[o + 16] = sx; d[o + 17] = sy; d[o + 18] = sz; d[o + 19] = k;
  }

  // ================================================================ tyre marks
  const SEG = Math.round(clamp(700 * scale, 180, 900)), mPos = new Float32Array(SEG * 12), mUv = new Float32Array(SEG * 8), mInf = new Float32Array(SEG * 12).fill(-1e5), mIdx = new Uint16Array(SEG * 6);
  for (let i = 0; i < SEG; i++) mIdx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  const mGeo = new THREE.BufferGeometry(), mA = [new THREE.BufferAttribute(mPos, 3), new THREE.BufferAttribute(mUv, 2), new THREE.BufferAttribute(mInf, 3)];
  mA.forEach((a) => a.setUsage(THREE.DynamicDrawUsage)); mGeo.setAttribute('position', mA[0]); mGeo.setAttribute('uv', mA[1]); mGeo.setAttribute('info', mA[2]); mGeo.setIndex(new THREE.BufferAttribute(mIdx, 1));
  const mMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -10, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: `#include <fog_pars_vertex>\nattribute vec3 info; varying vec2 vUv; varying vec3 vI; void main(){ vUv=uv; vI=info; vec4 mvPosition=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
    // info = birth, strength, soft ground (1) or hard (0). Multiplies what is below, so it needs no lighting.
    fragmentShader: `#include <fog_pars_fragment>\nvarying vec2 vUv; varying vec3 vI; float h1(float p){ return fract(sin(p*127.1)*43758.5); }
      void main(){ float t=uTime-vI.x; if(t<0.||t>70.) discard; float e=smoothstep(0.,.14,vUv.x)*smoothstep(1.,.86,vUv.x); float a; vec3 tint;
        if(vI.z>.5){ float tr=step(.42,fract(vUv.y*9.+abs(vUv.x-.5)*1.6)); a=e*vI.y*(.55+.45*tr); tint=vec3(.60,.56,.50); }
        else { float st=.55+.45*h1(floor(vUv.x*11.)); st*=.8+.2*sin(vUv.y*31.+vUv.x*9.); a=e*vI.y*st; tint=vec3(.30,.30,.32); }
        a*=1.-smoothstep(35.,70.,t); vec3 r=normalize(vFogRay); a*=1.-atmFog(r,length(vFogRay),cameraPosition.y); gl_FragColor=vec4(mix(vec3(1.),tint,a),1.); }`,
  });
  const mMesh = new THREE.Mesh(mGeo, mMat); mMesh.frustumCulled = false; mMesh.renderOrder = -9; mMesh.name = 'fx-tracks'; scene.add(mMesh);
  let mNext = 0, mLo = Infinity, mHi = -1, mAlive = 0;
  const track = player.wheels.map(() => ({ on: false, x: 0, z: 0, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, v: 0, s: 0 }));
  function layTrack(w, tr) {
    const x = w.point.x, z = w.point.z, sf = w.surface, soft_ = sf.dust > 0.5 || sf.type === 'grass' || sf.type === 'crop';
    const str = !w.contact || sf.type === 'water' ? 0 : soft_ ? 0.42 + 0.5 * w.slip : clamp01((w.slip - 0.16) * 1.5) * 0.9;
    if (str < 0.04) { tr.on = false; return; }
    const dx = x - tr.x, dz = z - tr.z, d = Math.hypot(dx, dz), step = clamp(Math.abs(player.speed) * 0.022, 0.3, 1.3);
    if (tr.on && d < step) return;
    if (d > 4) tr.on = false;
    // Across the direction of travel, not across the wheel: a sideways slide leaves a wide smear.
    const nx = tr.on ? dz / d : player.left.x, nz = tr.on ? -dx / d : player.left.z, hw = 0.05 + 0.07 * w.slip, up = 0.012;
    const ax = x + nx * hw, az = z + nz * hw, bx = x - nx * hw, bz = z - nz * hw, ay = terrain.height(ax, az) + up, by = terrain.height(bx, bz) + up;
    if (tr.on) {
      const i = mNext, p = i * 12, u = i * 8; mNext = (i + 1) % SEG; mLo = Math.min(mLo, i); mHi = Math.max(mHi, i);
      mPos[p] = tr.ax; mPos[p + 1] = tr.ay; mPos[p + 2] = tr.az; mPos[p + 3] = tr.bx; mPos[p + 4] = tr.by; mPos[p + 5] = tr.bz; mPos[p + 6] = ax; mPos[p + 7] = ay; mPos[p + 8] = az; mPos[p + 9] = bx; mPos[p + 10] = by; mPos[p + 11] = bz;
      const v1 = tr.v + d; mUv[u] = 0; mUv[u + 1] = tr.v; mUv[u + 2] = 1; mUv[u + 3] = tr.v; mUv[u + 4] = 0; mUv[u + 5] = v1; mUv[u + 6] = 1; mUv[u + 7] = v1; tr.v = v1 % 1000;
      const t = now(), k = soft_ ? 1 : 0; for (let j = 0; j < 4; j++) { mInf[p + j * 3] = t; mInf[p + j * 3 + 1] = j < 2 ? tr.s : str; mInf[p + j * 3 + 2] = k; } mAlive = t + 70;
    }
    tr.on = true; tr.x = x; tr.z = z; tr.ax = ax; tr.ay = ay; tr.az = az; tr.bx = bx; tr.by = by; tr.bz = bz; tr.s = str;
  }

  // ================================================================ motes: specks that light up against the sun
  let motes = null;
  if (!q.mobile) {
    const n = Math.round(420 * scale), p = new Float32Array(n * 3), g = new THREE.BufferGeometry();
    for (let i = 0; i < n * 3; i++) p[i] = rng();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    motes = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH: { value: 700 }, uSunI: { value: 5 } },
      vertexShader: `uniform float uTime,uH; varying float vA; varying vec3 vRay; void main(){ vec3 B=vec3(26.,9.,26.); vec3 o=position*B+vec3(uTime*.45,sin(uTime*.3+position.x*40.)*.5,uTime*.2); vec3 w=cameraPosition+mod(o-cameraPosition,B)-B*.5; vec4 mv=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mv; float d=-mv.z; vA=smoothstep(.4,1.4,d)*smoothstep(13.,6.,d); vRay=normalize(w-cameraPosition); gl_PointSize=clamp((.010+.012*position.y)*uH/max(d,.3),1.,7.); }`,
      fragmentShader: `${ctx.atm.glsl}\nuniform float uSunI; varying float vA; varying vec3 vRay; void main(){ float r=length(gl_PointCoord-.5)*2.; float s=.04+pow(max(dot(vRay,uSunDir),0.),4.)*.9; gl_FragColor=vec4(uSunCol*uSunI*.12*vA*s*smoothstep(1.,.2,r)*(1.-uNight),1.); }`,
    }));
    motes.frustumCulled = false; motes.renderOrder = 19; motes.name = 'fx-motes'; scene.add(motes);
  }

  // ================================================================ markers
  const BEACONS = 24, bCol = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true);
  const bRing = new THREE.RingGeometry(0.72, 1, 40, 1).rotateX(-Math.PI / 2);
  const bGeo = new THREE.InstancedBufferGeometry();
  {
    // Column and ground ring in one mesh; `part` tells them apart.
    const cp = bCol.attributes.position, cu = bCol.attributes.uv, rp = bRing.attributes.position, n = cp.count + rp.count, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), part = new Float32Array(n), idx = [...bCol.index.array, ...Array.from(bRing.index.array, (i) => i + cp.count)];
    for (let i = 0; i < cp.count; i++) { pos.set([cp.getX(i), cp.getY(i) + 0.5, cp.getZ(i)], i * 3); uv.set([cu.getX(i), cu.getY(i)], i * 2); }
    for (let i = 0; i < rp.count; i++) { const k = i + cp.count, x = rp.getX(i), z = rp.getZ(i); pos.set([x, 0, z], k * 3); uv.set([Math.atan2(x, z) / TAU + 0.5, (Math.hypot(x, z) - 0.72) / 0.28], k * 2); part[k] = 1; }
    bGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); bGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); bGeo.setAttribute('part', new THREE.BufferAttribute(part, 1)); bGeo.setIndex(idx);
    bGeo.instanceCount = 0;
  }
  const bA = new THREE.InstancedBufferAttribute(new Float32Array(BEACONS * 4), 4), bC = new THREE.InstancedBufferAttribute(new Float32Array(BEACONS * 4), 4); // xyz, radius · colour, height
  bGeo.setAttribute('b0', bA); bGeo.setAttribute('b1', bC);
  const beaconMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -20,
    vertexShader: `attribute vec4 b0,b1; attribute float part; uniform float uTime; varying vec2 vUv; varying vec4 vC; varying float vPart,vD,vE; void main(){ float far=distance(cameraPosition.xz,b0.xz); float w=b0.w*(part>.5?1.+.04*sin(uTime*2.4):max(.14,min(.22,far*.0022))); vec3 p=vec3(position.x*w,position.y*(part>.5?1.:b1.w+far*.02),position.z*w); vUv=uv; vC=vec4(b1.rgb,1.); vPart=part; vD=far; vec2 tc=normalize(cameraPosition.xz-b0.xz); vE=abs(dot(normalize(position.xz+1e-4),tc)); gl_Position=projectionMatrix*viewMatrix*vec4(b0.xyz+p,1.); }`,
    fragmentShader: `${ctx.atm.glsl}\nvarying vec2 vUv; varying vec4 vC; varying float vPart,vD,vE; void main(){ float L=mix(1.,.16,uNight); float a; if(vPart>.5){ float dash=smoothstep(.05,.12,abs(fract(vUv.x*12.+uTime*.12)-.5)); a=.85*dash*smoothstep(0.,.15,vUv.y)*smoothstep(1.,.85,vUv.y); a*=1.-smoothstep(60.,140.,vD); } else { float y=vUv.y; a=.34*pow(1.-y,1.5)*smoothstep(3.,14.,vD)*vE*vE*(.85+.15*sin(y*26.-uTime*3.)); } if(a<.004) discard; vec3 c=vC.rgb*mix(2.1,1.5,step(.5,vPart))*L; gl_FragColor=vec4(c*a,a*.8); }`,
  });
  const bMesh = new THREE.Mesh(bGeo, beaconMat); bMesh.frustumCulled = false; bMesh.renderOrder = 18; bMesh.visible = false; bMesh.name = 'fx-beacons'; scene.add(bMesh);
  const beacons = [];
  function syncBeacons() {
    const n = Math.min(beacons.length, BEACONS);
    for (let i = 0; i < n; i++) { const b = beacons[i]; bA.setXYZW(i, b.x, b.y + 0.04, b.z, b.r); bC.setXYZW(i, b.c.r, b.c.g, b.c.b, b.h); }
    bGeo.instanceCount = n; bA.needsUpdate = bC.needsUpdate = true; bMesh.visible = n > 0;
  }

  // ================================================================ public effects
  const V = new THREE.Vector3(), W = new THREE.Vector3();
  const near = (p, d) => { const f = camera.position; return (p.x - f.x) ** 2 + (p.z - f.z) ** 2 < d * d; };
  const count = (n) => { const k = n * Math.min(1, scale + 0.15); return Math.floor(k) + (R() < k % 1 ? 1 : 0); };

  const fx = {
    /** Dust cloud. amount 1 = a good kick; vel = what it is thrown along with. color = linear rgb array. */
    dust(pos, vel, amount = 1, color) {
      if (!near(pos, 170)) return;
      const g = terrain.height(pos.x, pos.z), c = color || GROUND[terrain.surface(pos.x, pos.z).type] || GROUND.dirt, n = clamp(count(2 + amount * 5), 1, 26), vx = (vel?.x || 0) * 0.25, vy = Math.max(0, (vel?.y || 0) * 0.3), vz = (vel?.z || 0) * 0.25;
      for (let i = 0; i < n; i++) {
        const a = R() * TAU, s = (0.4 + R() * 1.6) * Math.sqrt(amount), v = 0.88 + R() * 0.24;
        put(pos.x + Math.cos(a) * 0.2, Math.max(pos.y, g + 0.08), pos.z + Math.sin(a) * 0.2, vx + Math.cos(a) * s, vy + 0.3 + R() * 0.9 * Math.sqrt(amount), vz + Math.sin(a) * s, 1.4 + R() * 2.2 * Math.min(1.4, amount + 0.4), 0.16 + 0.12 * amount, (0.8 + R() * 1.1) * Math.min(2, 0.6 + amount * 0.6), 0, c[0] * v, c[1] * v, c[2] * v, 0.42, 1.7, 0.10, g, 0);
      }
    },
    /** Bright streaks from metal on stone. */
    sparks(pos, normal, n = 12, vel) {
      if (!near(pos, 120)) return;
      const g = terrain.height(pos.x, pos.z), nx = normal?.x || 0, ny = normal?.y || 0, nz = normal?.z || 0;
      for (let i = count(n); i > 0; i--) {
        const s = 2 + R() * 6; W.set(nx + (R() - 0.5) * 1.7, ny + R() * 0.9, nz + (R() - 0.5) * 1.7).normalize().multiplyScalar(s); if (vel) W.addScaledVector(vel, 0.35 + R() * 0.3);
        put(pos.x, pos.y, pos.z, W.x, W.y, W.z, 0.18 + R() * 0.5, 0.006 + R() * 0.007, 0.003, 2, 1, 0.55 + R() * 0.2, 0.18 + R() * 0.15, 1, 1.4, -GRAV, g, 0.012 + R() * 0.012);
      }
    },
    /** A puff of smoke. dark 0 = steam or white smoke, 1 = black oil smoke. opts: { size, life, rise, spread, vel, hot } */
    smoke(pos, amount = 1, dark = 0.5, opts) {
      if (!near(pos, opts?.size > 3 ? 900 : 190)) return;
      const n = clamp(count(amount * 1.6), 1, 14), c = lerp(0.62, 0.035, clamp01(dark)), size = opts?.size || 1, life = opts?.life || 2.6, rise = opts?.rise ?? 1.5, sp = opts?.spread ?? 0.22, g = terrain.height(pos.x, pos.z);
      for (let i = 0; i < n; i++) put(pos.x + (R() - 0.5) * sp, pos.y + (R() - 0.5) * sp * 0.6, pos.z + (R() - 0.5) * sp, (opts?.vel?.x || 0) * 0.5 + (R() - 0.5) * 0.7, rise * (0.6 + R() * 0.6), (opts?.vel?.z || 0) * 0.5 + (R() - 0.5) * 0.7, life * (0.7 + R() * 0.6), 0.13 * size, (0.7 + R() * 0.8) * size, opts?.hot ? 5 : 0, c, c * 0.985, c * 0.96, opts?.hot ? 0.92 : lerp(0.36, 0.78, dark), 0.8, 0.45, g, 0);
    },
    /** Licks of flame. */
    fire(pos, amount = 1, vel) {
      if (!near(pos, 190)) return;
      for (let i = count(amount * 2); i > 0; i--) put(pos.x + (R() - 0.5) * 0.35, pos.y + R() * 0.1, pos.z + (R() - 0.5) * 0.35, (vel?.x || 0) * 0.8 + (R() - 0.5) * 0.6, 0.9 + R() * 1.4, (vel?.z || 0) * 0.8 + (R() - 0.5) * 0.6, 0.4 + R() * 0.5, 0.20 + R() * 0.16, 0.07, 1, 1, 1, 1, 0.85, 1.4, 2.4, -50, 0.10);
    },
    /** Water thrown up. size 1 = a rickshaw going in at speed. */
    splash(pos, size = 1) {
      if (!near(pos, 170)) return;
      const wl = terrain.waterLevel(pos.x, pos.z), y = wl > -100 ? wl : terrain.height(pos.x, pos.z);
      for (let i = count(46 * size); i > 0; i--) { const a = R() * TAU, s = (1 + R() * 3.2) * Math.sqrt(size), r = 0.3 + R() * 0.5; put(pos.x + Math.cos(a) * r, y + 0.05, pos.z + Math.sin(a) * r, Math.cos(a) * s, (2 + R() * 5.5) * Math.sqrt(size), Math.sin(a) * s, 0.7 + R() * 0.9, 0.022 + R() * 0.045, 0.014, 3, 0.80, 0.84, 0.82, 0.85, 0.35, -GRAV, y - 0.05, 0.022); }
      for (let i = count(9 * size); i > 0; i--) { const a = R() * TAU; put(pos.x + Math.cos(a) * 0.5, y + 0.2, pos.z + Math.sin(a) * 0.5, Math.cos(a) * 1.3, 1.6 + R() * 2.4 * size, Math.sin(a) * 1.3, 0.8 + R() * 0.7, 0.25, 1.0 * Math.sqrt(size), 0, 0.62, 0.66, 0.64, 0.24, 1.4, -4.6, y, 0); }
      fx.ripple(pos.x, y, pos.z, 2.6 * size); fx.ripple(pos.x, y, pos.z, 4.4 * size);
    },
    ripple(x, y, z, r = 2) { if (near(V.set(x, y, z), 120)) put(x, y + 0.03, z, 0, 0, 0, 1.4 + r * 0.35, 0.2, r, 4, 0.55, 0.6, 0.58, 0.4, 1, 0, y, 0); },
    feathers(pos) { fx.debris({ pos, mat: 'feather', count: 12, spread: 1.4 }); },
    /**
     * Solid bits flying off something. mat: see DEBRIS above. vel = what hit it (pieces are carried along).
     * color (css or array) overrides the palette. spread = how hard they scatter, size scales them.
     */
    debris({ pos, vel, mat = 'wood', count: n, color, spread = 1, size = 1 }) {
      if (!near(pos, 150)) return;
      const def = DEBRIS[mat] || DEBRIS.wood, own = color ? (Array.isArray(color) ? color : srgb(color)) : null, total = clamp(count(n ?? def.n), 1, 70);
      const vx = vel?.x || 0, vy = vel?.y || 0, vz = vel?.z || 0, sp = Math.hypot(vx, vz);
      for (let i = 0; i < total; i++) {
        let r = R(), part = def.parts[0];
        for (const p of def.parts) { if (r < p[1]) { part = p; break; } r -= p[1]; part = p; }
        const [shape, , lo, hi, cols, rough = 0.85, metal = 0, fall = 0] = part, L_ = lerp(lo, hi, R() * R()) * size, col = own || cols[(R() * cols.length) | 0], v = 0.8 + R() * 0.4;
        const carry = 0.15 + R() * 0.55, a = R() * TAU, sc = (0.6 + R() * (1.6 + sp * 0.12)) * spread, up = (0.8 + R() * (2.2 + sp * 0.09)) * spread;
        let sx = L_, sy = L_, sz = L_;
        if (shape === 'stick') { const th = mat === 'hay' || mat === 'straw' ? 0.005 + R() * 0.004 : 0.012 + R() * 0.02; sx = th; sy = th; } else if (shape === 'plate') { sx = L_; sz = L_ * (0.4 + R() * 0.7); sy = L_ * (0.3 + R() * 0.5); } else if (shape === 'chunk') { sx *= 0.7 + R() * 0.8; sy *= 0.6 + R() * 0.6; }
        piece(shape, pos.x + (R() - 0.5) * 0.5 * spread, pos.y + (R() - 0.3) * 0.5 * spread, pos.z + (R() - 0.5) * 0.5 * spread, vx * carry + Math.cos(a) * sc, vy * 0.3 + up, vz * carry + Math.sin(a) * sc, sx, sy, sz, [col[0] * v, col[1] * v, col[2] * v], rough, metal, fall ? fall * (0.75 + R() * 0.5) : 0, 9 + R() * 8);
      }
      if (def.dust && total > 5) fx.dust(pos, vel, Math.min(1.6, total * 0.05), def.dust);
    },
    /** A marker people can see from afar: ring on the ground, thin column of light. Returns { move(x,z), color(c), remove() }. */
    beacon({ x, z, color = '#f2a71b', radius = 2.6, height = 9 }) {
      const b = { x, z, y: terrain.height(x, z), r: radius, h: height, c: new THREE.Color(color) };
      beacons.push(b); syncBeacons();
      return {
        move(nx, nz) { b.x = nx; b.z = nz; b.y = terrain.height(nx, nz); syncBeacons(); },
        color(c) { b.c.set(c); syncBeacons(); },
        remove() { const i = beacons.indexOf(b); if (i >= 0) { beacons.splice(i, 1); syncBeacons(); } },
      };
    },
    stats() { return { soft: soft.next, softAlive: soft.alive > now(), beacons: beacons.length }; },
  };

  // ================================================================ what happens by itself
  const SOLID = new Set(['brick', 'concrete', 'clay', 'mud']);
  events.on('impact', (e) => {
    if (e.kind === 'break') return; // handled by 'break'
    const v = e.speed; if (v < 1.2) return;
    const hard = clamp01(v / 14), vel = e.body?.vel;
    if (e.kind === 'ground') { if (e.player) fx.dust(e.point, vel, 0.4 + hard * 1.4); return; }
    const mat = e.mat || 'concrete';
    if (e.player || v > 3) {
      if (mat === 'metal' || mat === 'tin' || SOLID.has(mat)) fx.sparks(e.point, e.normal, 5 + hard * 34, vel);
      fx.debris({ pos: e.point, vel, mat: mat === 'hay' ? 'hay' : mat, count: 2 + hard * 14, spread: 0.6 + hard });
      if (e.player && v > 2.4) fx.debris({ pos: e.point, vel, mat: 'metal', count: 1 + hard * 9, color: R() < 0.6 ? '#1d5a3b' : undefined, spread: 0.7 + hard });
      if (e.player && v > 5) fx.debris({ pos: e.point, vel, mat: 'glass', count: hard * 22 });
      if (mat === 'tree') for (let i = count(4 + hard * 12); i > 0; i--) fall(e.point.x + (R() - 0.5) * 3, e.point.y + 2.5 + R() * 3, e.point.z + (R() - 0.5) * 3);
    }
  });
  events.on('break', (e) => { const v = e.body?.vel; fx.debris({ pos: e.point, vel: v, mat: e.mat || 'wood', spread: 1 }); });
  let scrapeT = 0;
  events.on('scrape', (e) => { if (scrapeT > 0) return; scrapeT = 0.03; const sf = e.mat || terrain.surface(e.point.x, e.point.z).type; if (sf === 'asphalt' || sf === 'paved' || sf === 'metal' || sf === 'tin' || SOLID.has(sf)) fx.sparks(e.point, e.normal, 2 + Math.min(9, e.speed * 0.4), e.body?.vel); else fx.dust(e.point, e.body?.vel, 0.4); });
  let softT = 0;
  events.on('soft', (e) => { if (softT > 0) return; softT = 0.05; const v = e.body?.vel; fx.debris({ pos: e.point, vel: v, mat: e.mat && DEBRIS[e.mat] ? e.mat : 'hay', count: 5 + Math.min(16, e.speed * 0.7), spread: 0.9 + e.speed * 0.03 }); });
  events.on('land', (e) => { for (const w of player.wheels) fx.dust(w.point, player.vel, clamp(0.4 + e.air * 0.8, 0, 1.6)); });
  events.on('splash', (e) => fx.splash(e.point, clamp(e.speed / 14, 0.35, 1.8)));
  events.on('dodge', (e) => fx.dust(e.pos, null, 0.25));

  /** One leaf coming down. */
  const LEAF = ['#8a8a3a', '#a08a3c', '#6f7a30', '#96703a'].map(srgb);
  function fall(x, y, z) { const s = 0.05 + R() * 0.06; piece('plate', x, y, z, (R() - 0.5) * 0.8, -0.2, (R() - 0.5) * 0.8, s * 0.55, s * 0.4, s * 1.3, LEAF[(R() * 4) | 0], 0.8, 0, 0.8 + R() * 0.5, 9); }

  let acc = 0, dist = 0, leafT = 0, rippleT = 0, vi = 0, smokeT = 0;
  fx.update = (dt) => {
    if (dt <= 0) return;
    scrapeT -= dt; softT -= dt; leafT -= dt; rippleT -= dt; smokeT -= dt;
    const t = now(), sp = Math.abs(player.speed), v = player.vel, inside = ctx.rig.inside;

    // --- wheels: dust by distance travelled, tyre smoke by slip
    dist += player.body.vel.length() * dt;
    for (let i = 0; i < 3; i++) layTrack(player.wheels[i], track[i]);
    const step = clamp(0.55 + sp * 0.012, 0.55, 1.5) / Math.min(1, scale + 0.2);
    if (dist > step) {
      const n = Math.min(4, Math.floor(dist / step)); dist = 0;
      for (const w of player.wheels) {
        if (!w.contact || (w.front && sp < 14)) continue;
        const sf = w.surface, c = GROUND[sf.type] || GROUND.dirt, lift = clamp01((sp - 2) / 26), a = sf.dust * lift + (sf.dust > 0.2 ? w.slip * 0.5 : 0);
        if (a > 0.03) for (let k = 0; k < n; k++) {
          if (R() > 0.25 + a) continue;
          const side = (R() - 0.5) * 0.5, tone = 0.9 + R() * 0.2;
          put(w.point.x - v.x * dt * R(), w.point.y + 0.08, w.point.z - v.z * dt * R(), v.x * 0.16 + side * player.left.x * 3 + (R() - 0.5), 0.35 + R() * (0.5 + lift * 1.7), v.z * 0.16 + side * player.left.z * 3 + (R() - 0.5), 1.3 + R() * 2.4 + a * 1.2, 0.16, (0.8 + R() * 1.5) * (0.6 + lift * 1.2), 0, c[0] * tone, c[1] * tone, c[2] * tone, 0.2 + 0.4 * Math.min(1, a), 1.5, 0.08, w.point.y, 0);
        }
        // Stones and clods off the back wheels on loose ground.
        if (!w.front && sf.dust > 0.5 && (w.slip > 0.35 || sp > 22) && R() < 0.35) piece('chunk', w.point.x, w.point.y + 0.1, w.point.z, v.x * 0.45 + (R() - 0.5) * 3, 1.4 + R() * 3.2, v.z * 0.45 + (R() - 0.5) * 3, 0.012 + R() * 0.03, 0.012 + R() * 0.02, 0.012 + R() * 0.03, [c[0] * 0.5, c[1] * 0.48, c[2] * 0.45], 0.95, 0, 0, 3 + R() * 3);
        if (sf.dust < 0.35 && w.slip > 0.45 && w.contact) put(w.point.x, w.point.y + 0.1, w.point.z, v.x * 0.25 + (R() - 0.5), 0.5 + R() * 0.8, v.z * 0.25 + (R() - 0.5), 0.9 + R() * 1.3, 0.2, 1.2 + R() * 1.1, 0, 0.62, 0.62, 0.63, 0.26 * w.slip, 1.6, 0.25, w.point.y, 0);
      }
    }
    // Leaves and straw sucked up behind at speed under trees.
    if (leafT <= 0) {
      const den = L.treeDensity ? L.treeDensity(player.pos.x, player.pos.z) : 0; leafT = den > 0.25 ? 0.35 + R() * 0.7 : 1.5;
      if (den > 0.25) { const a = R() * TAU, r = 3 + R() * 11, x = player.pos.x + v.x * 0.9 + Math.sin(a) * r, z = player.pos.z + v.z * 0.9 + Math.cos(a) * r; fall(x, terrain.height(x, z) + 4 + R() * 3, z); if (sp > 14) for (let i = count(3); i > 0; i--) piece('plate', player.pos.x + (R() - 0.5) * 2, player.pos.y + 0.1, player.pos.z + (R() - 0.5) * 2, v.x * 0.35, 1.2 + R() * 1.6, v.z * 0.35, 0.03, 0.02, 0.08, LEAF[(R() * 4) | 0], 0.8, 0, 0.9, 7); }
    }
    if (player.inWater && rippleT <= 0) { rippleT = 0.28; const y = terrain.waterLevel(player.pos.x, player.pos.z); fx.ripple(player.pos.x, y, player.pos.z, 1.6 + sp * 0.2); if (sp > 3) fx.splash(player.pos, 0.22); }

    // --- other vehicles raise dust too: look at a few each frame
    const vs = ctx.traffic?.vehicles;
    if (vs?.length) for (let k = 0; k < 3; k++) {
      const c = vs[vi++ % vs.length], s = c?.vel ? Math.hypot(c.vel.x, c.vel.z) : 0;
      if (s < 5 || !near(c.pos, 110) || R() > 0.5) continue;
      const sf = terrain.surface(c.pos.x, c.pos.z), g = GROUND[sf.type] || GROUND.dirt, back = (c.len || 3) * 0.5 / s;
      if (R() < sf.dust + 0.06) put(c.pos.x - c.vel.x * back + (R() - 0.5), terrain.height(c.pos.x, c.pos.z) + 0.15, c.pos.z - c.vel.z * back + (R() - 0.5), c.vel.x * 0.15, 0.4 + R() * 0.8, c.vel.z * 0.15, 1.6 + R() * 1.8, 0.25, 1.1 + (c.len || 3) * 0.16, 0, g[0], g[1], g[2], 0.22 + 0.2 * sf.dust, 1.4, 0.1, terrain.height(c.pos.x, c.pos.z), 0);
    }
    acc += dt;

    // --- uniforms and uploads
    const on = !!ctx.rickshaw?.lightsOn;
    const h = pMat.uniforms.uHeadP.value; V.copy(player.forward); h.set(player.pos.x + V.x * 1.3, player.pos.y + 0.85, player.pos.z + V.z * 1.3, on ? 0.35 + ctx.atm.night : 0); pMat.uniforms.uHeadD.value.copy(V);
    pMat.uniforms.uSunI.value = ctx.atm.sun.intensity; pMat.uniforms.uNear.value.set(inside ? 1.4 : 0.6, inside ? 3.2 : 2);
    pMat.uniforms.uWind.value.set(0.55 + 0.25 * Math.sin(t * 0.13), 0.25 + 0.2 * Math.sin(t * 0.09 + 1));
    if (motes) { motes.visible = ctx.atm.night < 0.8; motes.material.uniforms.uH.value = ctx.post.target?.height || 700; motes.material.uniforms.uSunI.value = ctx.atm.sun.intensity; }
    soft.flush(); pMesh.visible = soft.alive > t;
    for (const k in pools) { const p = pools[k]; p.ring.flush(); p.mesh.visible = p.ring.alive > t; }
    if (mHi >= 0) { for (const a of mA) { a.addUpdateRange(mLo * 4 * a.itemSize, (mHi - mLo + 1) * 4 * a.itemSize); a.needsUpdate = true; } mLo = Infinity; mHi = -1; }
    mMesh.visible = mAlive > t;
  };
  return fx;
}
