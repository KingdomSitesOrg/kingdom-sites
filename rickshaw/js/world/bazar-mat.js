// Materials of the bazar. Nineteen surfaces are baked into one texture array,
// so plaster, rusty tin, timber, cloth and fruit share a single shader and a
// whole block of shops is drawn in one go.
//
// Per-vertex data (see bazar-kit.js):
//   color  tint, a = gloss (lower is shinier)
//   fx     x = surface layer, y = openness to the sky (1 = outside), z = sway in the wind, w = own glow at night
//   lit    light from the stall's own lamps, worked out when the stall is built

import * as THREE from 'three';
import { LAYERS } from './bazar-kit.js';

// tile = size of one repeat in metres; metal/gloss: how the surface reflects.
const SURFACES = {
  plaster: { tile: 2.6, normal: 1.5, surf: `void surf(vec2 uv, inout Surf s){
    float n=tfbm(uv,4.,6,uSeed), f=tnoise(uv,80.,uSeed+1.), st=tfbm(uv,vec2(24.,2.),5,uSeed+3.), pe=tfbm(uv,6.,5,uSeed+12.), d=tfbm(uv,3.,4,uSeed+31.); float peel=ss(.695,.715,pe+.05*(f-.5)), cr=ss(.965,1.,tridge(uv,4.,5,uSeed+8.));
    vec3 a=vec3(.86)*(.84+.26*n)*(.95+.1*f); a=mix(a,vec3(.34,.30,.24),ss(.52,.86,st)*.62); a=mix(a,vec3(.60,.56,.48),ss(.5,.8,d)*.35); a=mix(a,mix(vec3(.60,.55,.46),vec3(.52,.36,.27),ss(.74,.78,pe))*(.75+.4*f),peel*.85); a*=1.-cr*.5;
    s.albedo=a; s.height=.6+.08*n+.03*f-peel*.14-cr*.25; s.rough=.9; s.ao=1.-cr*.3-peel*.12; }` },
  tin: { tile: 1.6, normal: 4.6, metal: .42, surf: `void surf(vec2 uv, inout Surf s){
    float w=sin(uv.x*20.*6.2831853), g=tfbm(uv,vec2(6.,3.),5,uSeed), st=tfbm(uv,vec2(40.,2.),4,uSeed+9.), sp=tnoise(uv,vec2(70.),uSeed+4.);
    s.height=.5+.42*w; float grime=ss(.40,.74,st*.6+g*.5); vec3 c=mix(vec3(.60,.62,.62),vec3(.39,.38,.35),grime); c*=.9+.2*sp; float rust=ss(.57,.70,g*.55+st*.5+.05*sp); c=mix(c,srgb(130.,82.,50.)*(.7+.6*sp),rust*.85);
    float seam=ss(.012,.0,abs(uv.y-.5))*.6; c*=1.-seam*.5; float nail=ss(.012,.006,length((fract(uv*vec2(5.,4.))-.5)/vec2(5.,4.))); c=mix(c,vec3(.12,.08,.06),nail);
    s.albedo=c*(.80+.20*(w*.5+.5)); s.rough=mix(.45,.85,max(grime*.7,rust)); s.ao=.68+.32*(w*.5+.5); }` },
  rusty: { tile: 1.6, normal: 4.8, metal: .12, surf: `void surf(vec2 uv, inout Surf s){
    float w=sin(uv.x*20.*6.2831853), g=tfbm(uv,vec2(5.,4.),6,uSeed), st=tfbm(uv,vec2(46.,2.),4,uSeed+9.), sp=tnoise(uv,vec2(90.),uSeed+4.);
    s.height=.5+.42*w+.05*g; float rust=ss(.34,.62,g*.6+st*.45); vec3 r=mix(srgb(96.,56.,36.),srgb(166.,108.,66.),tfbm(uv,vec2(18.),4,uSeed+20.)); vec3 c=mix(srgb(148.,144.,134.),r,rust); c*=.8+.35*sp;
    s.albedo=c*(.78+.22*(w*.5+.5)); s.rough=mix(.6,.95,rust); s.ao=.66+.34*(w*.5+.5); }` },
  tinpaint: { tile: 1.6, normal: 4.6, surf: `void surf(vec2 uv, inout Surf s){
    float w=sin(uv.x*20.*6.2831853), g=tfbm(uv,vec2(5.,3.),5,uSeed), st=tfbm(uv,vec2(36.,2.),4,uSeed+9.), ch=ss(.64,.68,tfbm(uv,9.,5,uSeed+14.)); s.height=.5+.42*w-ch*.05; float d=ss(.42,.8,st*.6+g*.45);
    vec3 a=mix(vec3(.88),vec3(.52,.46,.38),d*.75); a=mix(a,vec3(.44,.30,.21),ch*.8); s.albedo=a*(.82+.18*(w*.5+.5)); s.rough=mix(.5,.85,max(d,ch)); s.ao=.68+.32*(w*.5+.5); }` },
  concrete: { tile: 2.6, normal: 2.2, surf: `void surf(vec2 uv, inout Surf s){
    float n=tfbm(uv,5.,6,uSeed), f=tnoise(uv,110.,uSeed+1.), st=tfbm(uv,vec2(9.,4.),4,uSeed+3.), pits=tcell(uv,40.,1.,uSeed).x, c=ss(.975,1.,tridge(uv,4.,5,uSeed+8.));
    vec3 a=mix(srgb(150.,144.,132.),srgb(190.,183.,168.),n); a*=.88+.24*f; a=mix(a,srgb(104.,96.,80.),ss(.5,.85,st)*.5); a*=1.-c*.5; float p=ss(.16,.08,pits)*step(.6,rnd(floor(uv*40.),2.)); a*=1.-p*.35;
    s.albedo=a; s.height=.6+.2*n+.05*f-c*.3-p*.25; s.rough=.92; s.ao=1.-c*.4; }` },
  wood: { tile: 1.2, normal: 2.6, surf: `void surf(vec2 uv, inout Surf s){
    float b=floor(uv.x*6.), r=rnd(vec2(b,0.),uSeed), e=abs(fract(uv.x*6.)-.5)*2., g=tfbm(uv+vec2(0.,r),vec2(48.,2.),5,uSeed+r*9.), k=tnoise(uv,vec2(6.,3.),uSeed+4.); vec3 a=mix(vec3(.30),vec3(.80),g)*(.72+.5*r); a*=vec3(1.04,1.,.94); float gap=ss(.92,.985,e);
    vec2 q=vec2((fract(uv.x*6.)-.5)/6.,0.); float kr=rnd(vec2(b,7.),uSeed), nl=ss(.0052,.003,length(vec2(abs(q.x)-.045,(fract(uv.y*2.)-.12)*.5))), kn=step(.5,kr)*ss(.026,.008,length(vec2(q.x+(kr-.75)*.1,(fract(uv.y+kr*3.7)-.5)*.55))+.012*(g-.5)); s.albedo=mix(a,vec3(.15,.09,.06),max(nl*.7,kn*.6))*(1.-gap*.78)*(.84+.32*k); s.height=.6+.22*g-gap*.6; s.rough=.86; s.ao=1.-gap*.6; }` },
  bamboo: { tile: .6, tileY: 1.5, normal: 1.4, surf: `void surf(vec2 uv, inout Surf s){
    float f=fract(uv.y*4.), node=ss(.045,.0,min(f,1.-f)), g=tfbm(uv,vec2(30.,3.),4,uSeed), b=tnoise(uv,vec2(3.,4.),uSeed+2.); vec3 a=mix(srgb(168.,142.,92.),srgb(214.,192.,138.),g*.7+b*.4); a=mix(a,srgb(108.,86.,56.),node*.75+ss(.58,.9,b)*.45); s.albedo=a; s.height=.4+node*.5+.06*g; s.rough=.62; s.ao=1.-.3*ss(.09,.04,min(f,1.-f))*(1.-node); }` },
  brick: { tile: 1.28, normal: 4.4, surf: `void surf(vec2 uv, inout Surf s){
    vec2 g=vec2(5.,16.), p=uv*g; float row=floor(p.y); p.x+=mod(row,2.)*.5; vec2 id=vec2(mod(floor(p.x),g.x),row), f=fract(p); vec3 r=rnd3(id,uSeed);
    float n=tfbm(uv,20.,5,uSeed), e=min(min(f.x,1.-f.x)*2.9,min(f.y,1.-f.y)), m=ss(.07,.15,e+(.5-n)*.07); vec3 b=mix(srgb(156.,80.,56.),srgb(196.,116.,82.),r.x); b=mix(b,srgb(108.,56.,46.),step(.86,r.y)*.8); b*=.72+.56*n; vec3 mo=srgb(166.,154.,134.)*(.72+.5*tfbm(uv,32.,3,uSeed+2.));
    float d=ss(.5,.8,tfbm(uv,3.,4,uSeed+7.)); s.albedo=mix(mix(mo,b,m),vec3(.18,.13,.09),d*.3); s.height=mix(.28+.12*n,.62+.18*r.z+.16*n,m); s.rough=.93; s.ao=mix(.62,1.,m); }` },
  cloth: { tile: .7, normal: 1.3, surf: `void surf(vec2 uv, inout Surf s){ vec2 p=uv*80.; float a=sin(p.x*6.2831)*.5+.5,b=sin(p.y*6.2831)*.5+.5,w=mix(a,b,step(.5,fract((floor(p.x)+floor(p.y))*.5))),n=tfbm(uv,4.,5,uSeed); s.albedo=vec3(.88)*(.86+.14*w)*(.84+.28*n); s.height=.4+.12*w+.35*n; s.rough=.95; s.ao=.8+.2*w; }` },
  tarp: { tile: 2.2, normal: 2.6, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,3.,5,uSeed), r=tridge(uv,4.,4,uSeed+2.), st=ss(.5,.85,tfbm(uv,vec2(5.,9.),5,uSeed+6.)); vec2 p=uv*150.; float w=max(sin(p.x*6.2831),sin(p.y*6.2831))*.5+.5; vec3 a=vec3(.86)*(.80+.30*n)*(.95+.05*w); a=mix(a,vec3(.46,.40,.31),st*.5); a*=.86+.2*ss(.5,.95,r); s.albedo=a; s.height=.5*r+.016*w; s.rough=.62; }` },
  paint: { tile: 1.2, normal: .7, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,5.,6,uSeed), ch=ss(.655,.68,tfbm(uv,11.,5,uSeed+4.)), d=ss(.5,.85,tfbm(uv,vec2(7.,3.),5,uSeed+6.)); vec3 a=mix(vec3(.90),vec3(.50,.42,.32),d*.45); a=mix(a,vec3(.36,.24,.16),ch*.85); s.albedo=a*(.92+.14*n); s.height=.5+.05*n-ch*.2; s.rough=mix(.42,.75,max(d,ch)); }` },
  shutter: { tile: .8, normal: 3.4, metal: .16, surf: `void surf(vec2 uv, inout Surf s){ float y=fract(uv.y*10.), sl=ss(.0,.18,y)*ss(1.,.72,y), g=tfbm(uv,vec2(14.,2.),5,uSeed), n=tfbm(uv,4.,5,uSeed+3.), ru=ss(.62,.72,g*.55+n*.5); vec3 a=mix(vec3(.84),vec3(.50,.44,.36),ss(.4,.8,g)*.6); a=mix(a,srgb(128.,78.,46.),ru*.8); s.albedo=a*(.55+.45*sl); s.height=.2+.5*sl; s.rough=mix(.55,.88,ru); s.ao=.55+.45*sl; }` },
  weave: { tile: .5, normal: 3., surf: `void surf(vec2 uv, inout Surf s){ vec2 p=uv*vec2(12.,12.), c=floor(p), f=fract(p)-.5; float o=mod(c.x+c.y,2.); vec2 q=o>.5?f.yx:f; float r=1.-pow(abs(q.x)*2.,4.), ar=.55+.45*cos(q.y*3.1416), id=rnd(o>.5?vec2(c.y,1.):vec2(c.x,2.),uSeed), n=tnoise(uv,vec2(60.),uSeed); vec3 a=mix(srgb(150.,112.,62.),srgb(222.,186.,122.),id*.6+n*.4); s.albedo=a*(.38+.62*r*ar); s.height=r*ar; s.rough=.78; s.ao=.4+.6*r*ar; }` },
  // Packed round produce, white so the tint decides what it is.
  balls: { tile: .64, normal: 9., surf: `void surf(vec2 uv, inout Surf s){ vec3 c=tcell(uv,8.,.55,uSeed), c2=tcell(uv+vec2(.03,.05),8.,.7,uSeed+5.); float h=sqrt(max(0.,1.-min(c.x*c.x*2.6,1.))), h2=.45*sqrt(max(0.,1.-min(c2.x*c2.x*2.6,1.))); float id=c.z; if(h2>h){h=h2;id=c2.z;} s.albedo=vec3(.92)*(.70+.34*id)*(.16+.84*ss(.0,.75,h)); s.height=h; s.rough=.5; s.ao=.25+.75*ss(0.,.7,h); }` },
  grain: { tile: .4, normal: 2.2, surf: `void surf(vec2 uv, inout Surf s){ vec3 c=tcell(uv,60.,1.,uSeed), d=tcell(uv,34.,1.,uSeed+3.); float n=tfbm(uv,5.,4,uSeed+9.); s.albedo=vec3(.88)*(.68+.28*c.z+.1*d.z)*(.55+.45*ss(.9,.2,c.x))*(.86+.24*n); s.height=(1.-c.x)*.35+n*.5; s.rough=.95; s.ao=.6+.4*ss(.9,.3,c.x); }` },
  metal: { tile: .7, normal: .8, metal: .92, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,5.,5,uSeed), sc=ss(.96,1.,tridge(uv,12.,3,uSeed+4.)), b=tfbm(uv,vec2(3.,60.),3,uSeed+7.); s.albedo=vec3(.80,.80,.78)*(.78+.24*b)*(1.-.35*ss(.55,.8,n)); s.height=.5+.12*n+.06*b-sc*.1; s.rough=.36+.30*n+sc*.1; }` },
  leafy: { tile: .6, normal: 5., surf: `void surf(vec2 uv, inout Surf s){ float best=0.,id=0.,vn=0.; for(int i=0;i<4;i++){ float fi=float(i); vec2 q=uv+vec2(fi*.137,fi*.271); vec2 fr=vec2(5.+fi,7.+fi); vec3 c=tcell(q,fr,1.,uSeed+fi*3.); float h=(1.-c.x*1.15)*(.65+.35*c.z)+fi*.03; if(h>best){ best=h; id=c.z; vn=ss(.10,.0,abs(fract(c.x*6.)-.5)); } } float n=tfbm(uv,14.,4,uSeed+20.); s.albedo=vec3(.9)*(.35+.65*ss(.0,.5,best))*(.62+.5*id)*(.85+.3*n); s.albedo=mix(s.albedo,vec3(.95),vn*.10); s.height=best; s.rough=.55; s.ao=.3+.7*ss(0.,.5,best); }` },
  tiles: { tile: 1.2, normal: 1.6, surf: `void surf(vec2 uv, inout Surf s){ vec2 p=uv*6., f=fract(p), c=floor(p); float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y)), g=ss(.018,.04,e), n=tfbm(uv,5.,5,uSeed), r=rnd(c,uSeed); s.albedo=mix(vec3(.36,.33,.28),vec3(.90)*(.92+.08*r),g)*(.88+.2*n); s.height=g*.6; s.rough=mix(.9,.20+.12*n,g); s.ao=.7+.3*g; }` },
  flat: { tile: 1.5, normal: .5, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,5.,5,uSeed); s.albedo=vec3(.94)*(.84+.2*n); s.height=.5+.1*n; s.rough=.46+.18*n; }` },
};

const N = LAYERS.length;
const list = (fn) => LAYERS.map((n) => fn(SURFACES[n]).toFixed(3)).join(',');

const VERT_PARS = /* glsl */`
attribute vec4 fx; attribute vec4 lit; varying vec4 vFx; varying vec3 vLit; varying vec2 vBuv; varying vec3 vBP; uniform float uTime;
#ifdef USE_INSTANCING
attribute vec4 iLit;
#endif`;

// fx.x picks the layer; loose wires keep at least a pixel of width.
const VERT_MAIN = /* glsl */`
vFx=fx; vLit=lit.rgb; vBuv=uv; vBP=position;
#ifdef USE_INSTANCING
 vLit=iLit.rgb; vFx.x=iLit.a*255.; vBP=(instanceMatrix*vec4(position,1.)).xyz;
#endif
{ float sw=fx.z/255.;
  if(sw>.004){ float ph=position.x*.55+position.z*.63; float g=.6+.4*sin(uTime*.37+ph*.2); transformed+=vec3(sin(uTime*1.9+ph*2.1),.8*sin(uTime*2.6+ph*2.9+1.7),cos(uTime*1.6+ph*1.8))*sw*.15*g; }
  if(fx.x>29.5&&fx.x<30.5){ float d=distance(position,cameraPosition); transformed+=objectNormal*max(0.,d*.00062-.010); } }`;

const FRAG_PARS = /* glsl */`
uniform highp sampler2DArray tBA, tBD; uniform sampler2D tSign;
varying vec4 vFx; varying vec3 vLit; varying vec2 vBuv; varying vec3 vBP;
const float B_TX[${N}]=float[${N}](${list((d) => d.tile)});
const float B_TY[${N}]=float[${N}](${list((d) => d.tileY || d.tile)});
const float B_ME[${N}]=float[${N}](${list((d) => d.metal || 0)});
vec4 bzD; float bzAO, bzNight; int bzL;
mat3 bzFrame(vec3 p, vec3 n, vec2 uv){ vec3 q0=dFdx(p),q1=dFdy(p); vec2 s0=dFdx(uv),s1=dFdy(uv); vec3 a=cross(q1,n),b=cross(n,q0); vec3 T=a*s0.x+b*s1.x,B=a*s0.y+b*s1.y; float d=max(dot(T,T),dot(B,B)); float k=d==0.?0.:inversesqrt(d); return mat3(T*k,B*k,n); }
`;

const FRAG_COLOR = /* glsl */`#include <color_fragment>
bzL=int(vFx.x+.5); vec3 bzC;
if(bzL==31){ vec4 t=texture2D(tSign,vBuv); bzC=t.rgb; bzD=vec4(.5,.5,.62,1.); }
else if(bzL==30){ bzC=vec3(1.); bzD=vec4(.5,.5,.7,1.); }
else { vec3 q=vec3(vBuv/vec2(B_TX[bzL],B_TY[bzL]),float(bzL)); vec4 t=texture(tBA,q); bzC=t.rgb*t.rgb; bzD=texture(tBD,q); }
#ifdef BZ_FINE
 { vec3 g=texture(tBA,vec3(vBP.xz*.045+vBP.y*vec2(.031,.052),4.)).rgb; float k=dot(g,vec3(.333)); bzC*=mix(vec3(1.),mix(vec3(.74,.69,.61),vec3(1.10),smoothstep(.62,.86,k)),bzL==31?.30:.62); }
#endif
diffuseColor.rgb*=bzC; diffuseColor.a=1.;
bzAO=vFx.y/255.; bzNight=smoothstep(.22,.62,uNight);
#ifdef BZ_THIN
 // Worn cloth: a few round and torn holes that let the sun through.
 if((bzL==9||bzL==8)&&vFx.w>200.){ vec2 h=vBuv*1.15, c=floor(h), f=fract(h)-.5; float r=fract(sin(dot(c,vec2(12.98,78.23)))*43758.5); vec2 o=vec2(fract(r*7.3),fract(r*13.1))*.6-.3; float d=length((f-o)*vec2(1.,.6+r))+.02*sin(atan(f.y-o.y,f.x-o.x)*5.+r*20.); if(r>.80&&d<.03+.09*fract(r*31.)) discard; }
#endif`;

const FRAG_AO = /* glsl */`
{ float o=bzAO*mix(.55,1.,bzD.a), d=smoothstep(.02,.45,bzAO); reflectedLight.indirectDiffuse*=o; reflectedLight.indirectSpecular*=o*o; reflectedLight.directDiffuse*=d; reflectedLight.directSpecular*=d;
  float gl=bzL==31||bzL>29?1.:mix(.5,1.,bzD.a); totalEmissiveRadiance+=diffuseColor.rgb*vLit*2.*gl*mix(.16,1.,bzNight);
  #ifndef BZ_THIN
  totalEmissiveRadiance+=diffuseColor.rgb*(vFx.w/255.)*(.25+bzNight*7.);
  #endif
}`;

export function createBazarMaterials(ctx, signTexture) {
  const arr = ctx.baker.bakeArray({ size: 512, layers: LAYERS.map((n, i) => ({ surf: SURFACES[n].surf, normal: SURFACES[n].normal, seed: i + 3 })) });
  const uni = { tBA: { value: arr.albedo }, tBD: { value: arr.detail }, tSign: { value: signTexture } };
  const fine = ctx.q.mobile ? '' : '#define BZ_FINE\n';

  const make = (name, thin, opts = {}) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, ...opts });
    m.name = `bazar-${name}`;
    m.onBeforeCompile = (s) => {
      ctx.atm.patch(s);
      Object.assign(s.uniforms, uni);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${VERT_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>${VERT_MAIN}`);
      s.fragmentShader = `${fine}${thin ? '#define BZ_THIN\n' : ''}${s.fragmentShader}`
        .replace('#include <common>', `#include <common>${FRAG_PARS}`)
        .replace('#include <color_fragment>', FRAG_COLOR)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(bzD.b*vColor.a,.06,1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=bzL<30?B_ME[bzL]*(bzL==15?1.:smoothstep(.95,.6,bzD.b)):0.;')
        .replace('#include <normal_fragment_maps>', '{ vec2 nx=bzD.rg*2.-1.; float k=1.-smoothstep(30.,110.,length(vViewPosition))*.8; if(dot(nx,nx)>1e-4){ vec3 mn=vec3(nx*k,sqrt(max(.05,1.-dot(nx,nx)))); normal=normalize(bzFrame(-vViewPosition,normal,vBuv)*mn); } }')
        .replace('#include <aomap_fragment>', FRAG_AO);
      // The tint is multiplied in by color_fragment, its fourth channel is gloss rather than opacity.
    };
    m.customProgramCacheKey = () => `bazar-${thin ? 1 : 0}${fine ? 1 : 0}`;
    return m;
  };

  const solid = make('solid', false);
  const thin = make('thin', true, { side: THREE.DoubleSide });
  const inst = make('inst', false);  // instanced produce
  const loose = make('loose', false); // knocked-about props, tinted per item

  // Shadows of the thin layer keep the holes, so spots of sun fall on the street.
  const thinDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  thinDepth.name = 'bazar-thin-depth';
  thinDepth.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fx; varying vec4 vFx; varying vec2 vBuv;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFx=fx; vBuv=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFx; varying vec2 vBuv;')
      .replace('#include <map_fragment>', 'int L=int(vFx.x+.5); if((L==9||L==8)&&vFx.w>200.){ vec2 h=vBuv*1.15, c=floor(h), f=fract(h)-.5; float r=fract(sin(dot(c,vec2(12.98,78.23)))*43758.5); vec2 o=vec2(fract(r*7.3),fract(r*13.1))*.6-.3; float d=length((f-o)*vec2(1.,.6+r))+.02*sin(atan(f.y-o.y,f.x-o.x)*5.+r*20.); if(r>.80&&d<.03+.09*fract(r*31.)) discard; }');
  };
  thinDepth.customProgramCacheKey = () => 'bazar-thin-depth';
  const depth = new THREE.MeshDepthMaterial();
  depth.name = 'bazar-depth';
  // Wires high overhead cast no shadow one could see; in the shadow map they would only make rows of dots.
  depth.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fx;').replace('#include <project_vertex>', '#include <project_vertex>\n if(fx.x>29.5) gl_Position=vec4(2.,2.,2.,1.);'); };
  depth.customProgramCacheKey = () => 'bazar-depth';

  // Ground litter, stains, panes of glass and pools of lamp light: one
  // see-through layer. Premultiplied, so the same draw can darken and add light.
  const deco = new THREE.MeshStandardMaterial({
    map: decalTexture(ctx), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.92, metalness: 0, premultipliedAlpha: true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  deco.name = 'bazar-deco';
  deco.onBeforeCompile = (s) => {
    ctx.atm.patch(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fx; attribute vec4 lit; varying vec4 vFx; varying vec3 vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFx=fx; vLit=lit.rgb;');
    // fx.x: 0 litter, 1 wet, 2 glass, 3 lamp pool.
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFx; varying vec3 vLit; vec3 bzGlow; ')
      .replace('#include <color_fragment>', `float nk=smoothstep(.22,.62,uNight); int K=int(vFx.x+.5); bzGlow=vec3(0.); vec4 vc=vColor;
        if(K==3){ float a=diffuseColor.a; bzGlow=vc.rgb*a*a*nk*.30; diffuseColor=vec4(0.); if(nk<.01) discard; }
        else if(K==2){ diffuseColor=vec4(vc.rgb*.5,.10); }
        else { diffuseColor.rgb*=vc.rgb; diffuseColor.a*=vc.a; if(diffuseColor.a<.012) discard; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=K==1?.10:K==2?.05:.92;')
      .replace('#include <aomap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vLit*2.*mix(.1,1.,nk); if(K==2){ reflectedLight.directSpecular*=6.; reflectedLight.indirectSpecular*=5.; }')
      .replace('#include <premultiplied_alpha_fragment>', '#include <premultiplied_alpha_fragment>\n gl_FragColor.rgb+=bzGlow*exp(-length(vFogRay)*.006);');
  };
  deco.customProgramCacheKey = () => 'bazar-deco';

  return { solid, thin, inst, loose, deco, depth, thinDepth, uniforms: uni };
}

/** Cells of the litter picture, 4 x 4: [column, row]. */
export const DECAL = { leaves: [0, 0], straw: [1, 0], paper: [2, 0], poly: [3, 0], puddle: [0, 1], oil: [1, 1], mud: [2, 1], paan: [3, 1], veg: [0, 2], flour: [1, 2], shade: [2, 2], pool: [3, 2], tracks: [0, 3], peel: [1, 3], dust: [2, 3], shadeBox: [3, 3] };
export function decalUV([c, r]) { const e = 0.004; return [c / 4 + e, 1 - (r + 1) / 4 + e, (c + 1) / 4 - e, 1 - r / 4 - e]; }

function decalTexture(ctx) {
  const S = ctx.q.texScale < 1 ? 128 : 256, W = S * 4;
  const cv = document.createElement('canvas'); cv.width = cv.height = W;
  const g = cv.getContext('2d');
  let s = 7; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const cell = (id, fn) => { const [c, r] = DECAL[id]; g.save(); g.beginPath(); g.rect(c * S, r * S, S, S); g.clip(); g.translate(c * S, r * S); g.scale(S / 256, S / 256); fn(); g.restore(); };
  // A point that thins out towards the edge, so no cell shows its square.
  const spot = (sp = 0.5) => { const a = R() * 6.283, q = Math.pow(R(), sp) * 112; return [128 + Math.cos(a) * q, 128 + Math.sin(a) * q]; };
  const leaf = (x, y, l, w, a, col) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -w, l, 0); g.quadraticCurveTo(0, w, -l, 0); g.fill(); g.strokeStyle = 'rgba(40,40,10,.35)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); };
  const scrap = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); const n = 4 + Math.floor(R() * 3), a0 = R() * 6; for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283, q = r * (0.6 + R() * 0.6); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q * 0.8); } g.closePath(); g.fill(); };
  const blot = (n, r0, r1, col) => { for (let i = 0; i < n; i++) { const [x, y] = spot(0.7), r = r0 + R() * (r1 - r0), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } };
  cell('leaves', () => { for (let i = 0; i < 46; i++) { const [x, y] = spot(); leaf(x, y, 5 + R() * 6, 3 + R() * 3, R() * 6, ['#8a6a3a', '#a5834a', '#6f5a2e', '#7c7a35', '#5e6b2c'][Math.floor(R() * 5)]); } });
  cell('straw', () => { for (let i = 0; i < 170; i++) { const [x, y] = spot(), a = R() * 6.283, l = 8 + R() * 26; g.strokeStyle = ['#cdb06c', '#b7954f', '#e0c98c', '#9a7c42'][Math.floor(R() * 4)]; g.lineWidth = 0.8 + R() * 1.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + R() * 5, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } });
  cell('paper', () => { for (let i = 0; i < 20; i++) { const [x, y] = spot(); scrap(x, y, 3 + R() * 7, ['#e8e4d8', '#d9d2bd', '#cfd6da', '#c9b48c', '#b9473a', '#e4c64a'][Math.floor(R() * 6)]); } });
  cell('poly', () => { for (let i = 0; i < 15; i++) { const [x, y] = spot(); g.globalAlpha = 0.85; scrap(x, y, 4 + R() * 8, ['#2f63b5', '#c7302c', '#e9e9ee', '#1d8a54', '#17181a', '#e2a81c'][Math.floor(R() * 6)]); g.globalAlpha = 0.5; scrap(x + 2, y - 2, 3 + R() * 3, '#ffffff'); g.globalAlpha = 1; } });
  cell('puddle', () => { blot(26, 26, 50, 'rgba(36,30,22,0.42)'); });
  cell('oil', () => { blot(18, 12, 44, 'rgba(22,19,16,0.34)'); });
  cell('mud', () => { blot(34, 16, 44, 'rgba(110,86,56,0.30)'); for (let i = 0; i < 60; i++) { const [x, y] = spot(); scrap(x, y, 1 + R() * 3, 'rgba(84,64,42,.8)'); } });
  cell('paan', () => { for (let i = 0; i < 9; i++) { const [x, y] = spot(); g.fillStyle = 'rgba(128,34,22,.75)'; for (let k = 0; k < 10; k++) { g.beginPath(); g.arc(x + (R() - 0.5) * 20, y + (R() - 0.5) * 20, 1 + R() * 3.4, 0, 7); g.fill(); } } });
  cell('veg', () => { for (let i = 0; i < 40; i++) { const [x, y] = spot(); leaf(x, y, 5 + R() * 9, 3 + R() * 6, R() * 6, ['#5f8a34', '#7ba342', '#3f6d2a', '#a3a84a', '#c9c98a'][Math.floor(R() * 5)]); } for (let i = 0; i < 14; i++) { const [x, y] = spot(); g.fillStyle = ['#c23a24', '#d8772b', '#5b2c56', '#e6dcc0'][Math.floor(R() * 4)]; g.beginPath(); g.ellipse(x, y, 2 + R() * 4, 2 + R() * 2.5, R() * 3, 0, 7); g.fill(); } });
  cell('flour', () => { blot(20, 10, 40, 'rgba(226,214,190,0.22)'); for (let i = 0; i < 120; i++) { const [x, y] = spot(); g.fillStyle = 'rgba(236,226,204,.8)'; g.fillRect(x, y, 1.6, 1.2); } });
  cell('shade', () => { const gr = g.createRadialGradient(128, 128, 20, 128, 128, 126); gr.addColorStop(0, 'rgba(20,15,10,.62)'); gr.addColorStop(0.6, 'rgba(20,15,10,.34)'); gr.addColorStop(1, 'rgba(20,15,10,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); });
  cell('shadeBox', () => { g.filter = 'none'; for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(20,15,10,.032)'; const k = 6 + i * 2.6; g.fillRect(k, k, 256 - k * 2, 256 - k * 2); } });
  cell('pool', () => { const gr = g.createRadialGradient(128, 128, 0, 128, 128, 127); for (let i = 0; i <= 10; i++) { const t = i / 10; gr.addColorStop(t, `rgba(255,255,255,${((1 - t * t) ** 1.5).toFixed(3)})`); } g.fillStyle = gr; g.fillRect(0, 0, 256, 256); });
  cell('tracks', () => { g.strokeStyle = 'rgba(92,72,48,.30)'; for (let k = 0; k < 5; k++) { g.lineWidth = 5 + R() * 5; const x = 40 + R() * 170; g.beginPath(); for (let y = 24; y <= 232; y += 16) g.lineTo(x + Math.sin(y * 0.02 + k) * 12, y); g.stroke(); } g.globalCompositeOperation = 'destination-in'; const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.25, '#000'); gr.addColorStop(0.75, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); });
  cell('peel', () => { // bits of orange peel and banana skin
    for (let i = 0; i < 22; i++) { const [x, y] = spot(), a = R() * 6.3, l = 2.5 + R() * 4, b = i % 3 ? 1 : 1.8; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = ['#d98324', '#cf9b34', '#a8924a', '#7d5228', '#c9722a'][Math.floor(R() * 5)]; g.beginPath(); g.moveTo(-l * b, 0); g.quadraticCurveTo(0, -l * (0.7 + R() * 0.6), l * b, R() * 2); g.quadraticCurveTo(0, l * 0.25, -l * b, 0); g.fill(); g.restore(); } });
  cell('dust', () => { blot(24, 18, 50, 'rgba(196,170,126,0.24)'); });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ctx.q.aniso;
  return t;
}
