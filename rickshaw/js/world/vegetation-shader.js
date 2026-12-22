// Plant materials: one shader family for full trees, reduced trees, crops and
// far impostors. Adds what a standard material lacks for foliage: sway in the
// wind, sunlight glowing through leaves, soft crown shading, dithered swaps
// between detail levels, and crops that lie down where the rickshaw has been.

import * as THREE from 'three';

const DITHER = 'float plIgn(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }';

// Sway shared by every vertex shader, the shadow pass included. p is a world position.
const WIND = /* glsl */`
uniform float uTime; uniform vec3 uCam; uniform vec4 uBand; uniform vec4 uPl;
vec3 plWind(vec3 p, float flex, float leaf, vec2 org, float ph){
  float t=uTime, g=.62+.38*sin(t*.31+org.x*.013+org.y*.017)+.22*sin(t*.83+org.x*.05);
  float s=sin(t*1.05+ph)*.55+sin(t*2.3+ph*1.7+p.y*.25)*.25+.40;
  p.xz+=vec2(.86,.51)*(s*flex*g*1.25); p.y-=abs(s)*flex*g*.2;
  // The draught of a passing rickshaw shakes whatever hangs close to the road.
  float w=uPl.z*smoothstep(8.,1.5,distance(p.xz,uPl.xy)), a=leaf*((.012+flex*.05)*g+w*.07);
  p+=a*vec3(sin(t*5.1+p.x*2.3+p.y*1.9+w*t*9.),sin(t*4.3+p.z*2.7+w*t*11.)*.7,cos(t*5.7+p.y*2.1+p.z*1.7+w*t*8.));
  return p;
}`;

const TREE_VS = /* glsl */`
attribute vec4 aux, iA, iB, iC;
varying vec3 vPlT; varying vec4 vPlP; varying vec2 vPlF;
${WIND}
vec3 plTurn(vec3 p){
  p=vec3(iB.x*p.x+iB.y*p.z,p.y,-iB.y*p.x+iB.x*p.z);
  float a=length(iB.zw);
  if(a>.002){ vec3 k=vec3(iB.w,0.,-iB.z)/a; float c=cos(a),s=sin(a); p=p*c+cross(k,p)*s+k*dot(k,p)*(1.-c); }
  return p;
}
void plVertex(out vec3 p, out vec3 n){
  float d=distance(iA.xyz+vec3(0.,3.*iA.w,0.),uCam);
  // The next level arrives in full before this one starts to leave, so the sky never shows through a swap.
  vPlF=vec2(1.-smoothstep(uBand.x,.5*(uBand.x+uBand.y),d),1.-smoothstep(.5*(uBand.z+uBand.w),uBand.w,d));
  #ifdef PL_SHADOW
    vPlF=vec2(step(d,.5*(uBand.x+uBand.y)),step(d,.5*(uBand.z+uBand.w)));
  #endif
  vPlT=vec3(uv,aux.x); vPlP=vec4(aux.z/255.,aux.w,iC.x,iC.y);
  n=plTurn(normal);
  if(vPlF.y<=0.||vPlF.x>=1.){ p=iA.xyz; return; }
  p=iA.xyz+plTurn(position)*iA.w;
  p=plWind(p,aux.y/255.*iA.w,aux.w,iA.xz,iC.z*6.283);
}`;

const CROP_VS = /* glsl */`
attribute vec4 aux, iA, iB;
varying vec3 vPlT; varying vec4 vPlP; varying vec2 vPlF;
uniform sampler2D tCrush; uniform vec4 uCrush; uniform vec4 uCA[PL_CROPS]; uniform vec4 uCB[PL_CROPS];
${WIND}
void plVertex(out vec3 p, out vec3 n){
  int id=int(floor(iA.w)); float rnd=fract(iA.w)*1.02; vec4 ca=uCA[id], cb=uCB[id];
  float d=distance(iA.xyz,uCam), cut=ca.w*(.60+.40*rnd), grow=1.-smoothstep(cut*.84,cut,d);
  // Levels swap by growing up inside the one before and sinking into the one after.
  float swap=smoothstep(uBand.x,mix(uBand.x,uBand.y,.5),d)*(1.-smoothstep(mix(uBand.z,uBand.w,.5),uBand.w,d)); grow*=swap;
  vPlF=vec2(0.,1.);
  float layer=aux.x; vec3 q=position;
  #ifdef PL_GENERIC
    if(aux.x<.5){ q.y*=ca.y; layer=ca.x; q.xz*=ca.y>0.?1.:0.; } else { q.y=cb.y; layer=cb.x; q.xz*=cb.y>0.?1.:0.; }
  #endif
  float cy=cos(iB.z), sy=sin(iB.z), tall=fract(iB.w*7.31); tall=id>5&&id<9?mix(.42,1.4,tall*tall):mix(.82,1.18,tall);
  q.xz*=ca.z; q.xz=vec2(cy*q.x+sy*q.z,-sy*q.x+cy*q.z); n=vec3(cy*normal.x+sy*normal.z,normal.y,-sy*normal.x+cy*normal.z);
  vPlT=vec3(uv,layer); vPlP=vec4(aux.z/255.,1.,cb.w+iB.w*.5,fract(iB.w*3.77));
  if(grow<=0.||vPlF.y<=0.||vPlF.x>=1.){ p=iA.xyz; return; }
  float h=q.y*grow*tall;
  p=vec3(iA.x+q.x,iA.y+dot(iB.xy,q.xz)+h,iA.z+q.z);
  vec2 cd=abs(p.xz-uCrush.xy); float lie=0.;
  if(max(cd.x,cd.y)<uCrush.w){ vec4 cr=texture2D(tCrush,p.xz*uCrush.z); lie=cr.z; p.y-=h*lie*.88; p.xz+=(cr.xy*2.-1.)*h*lie*.95; }
  vec2 dv=p.xz-uPl.xy; float dd=length(dv), k=uPl.z*smoothstep(3.4,.7,dd)*max(h,0.)*(1.-lie);
  p.xz+=dv/max(dd,.1)*k*.55; p.y-=k*.25;
  p=plWind(p,aux.y/255.*cb.z*(1.-lie),step(.01,h)*.7,p.xz*.35,iB.w*6.283);
}`;

const FAR_VS = /* glsl */`
attribute vec4 iA, iB, iC;
varying vec3 vPlT; varying vec4 vPlP; varying vec2 vPlF; varying vec3 vPlR, vPlU, vPlN;
uniform vec4 uImpA[PL_IMP]; uniform vec4 uImpB[PL_IMP];
${WIND}
void plVertex(out vec3 p, out vec3 n){
  int id=int(iC.w+.5); vec4 A=uImpA[id], B=uImpB[id]; vec3 to=uCam-iA.xyz; float d=length(to+vec3(0.,-3.*iA.w,0.));
  vPlF=vec2(1.-smoothstep(B.x,.5*(B.x+B.y),d),1.-smoothstep(B.z*.86,B.z,d));
  vec2 f=normalize(to.xz+vec2(1e-3,0.)); vec3 F=vec3(f.x,0.,f.y), R=vec3(f.y,0.,-f.x), D=normalize(to-vec3(0.,4.,0.));
  vec3 U=normalize(vec3(0.,1.,0.)-D*D.y*.55); F=cross(R,U);
  float a=atan(iB.x*f.x-iB.y*f.y,iB.y*f.x+iB.x*f.y); int k=int(mod(floor(a/1.5707963+.5),4.));
  vec2 c=vec2(position.x*.5+.5,position.y);
  // Four views of one tree in a square, or two wide views of a grove stacked up.
  if(A.w<.5) vPlT=vec3((vec2(float(k&1),float(k>>1))+mix(vec2(.006),vec2(.994),c))*.5,iC.w); else vPlT=vec3(c.x,(float(k&1)+mix(.006,.994,c.y))*.5,iC.w);
  vPlP=vec4(1.,1.,iC.x,iC.y); vPlR=R; vPlU=U; vPlN=F; n=F;
  if(vPlF.y<=0.||vPlF.x>=1.||length(iB.zw)>.5){ p=iA.xyz; return; }
  float h=(A.z+position.y*A.y)*iA.w;
  p=iA.xyz+R*(position.x*A.x*iA.w)+U*h+vec3(iB.z,0.,iB.w)*h; p.xz+=vec2(.86,.51)*sin(uTime*1.05+iC.z*6.283)*position.y*position.y*.10;
}`;

const FRAG_PARS = /* glsl */`
varying vec3 vPlT; varying vec4 vPlP; varying vec2 vPlF; uniform highp sampler2DArray tPlC, tPlN; uniform float uPlSize;
#ifdef PL_FAR
varying vec3 vPlR, vPlU, vPlN;
#endif
${DITHER}
float plLeaf, plAO; vec3 plGlow; vec4 plNm;`;

// Leaf edge test. Close up the edge is sharpened to one pixel. Further away a
// texel holds many leaves and its alpha is really "how much of this is leaf", so
// it is handed to the multisample mask as it is, with noise so that cards behind
// one another do not all fill the same samples. That keeps crowns feathery.
const CUTOUT = (cut, boost) => /* glsl */`
  #ifdef ALPHA_TO_COVERAGE
    diffuseColor.a=plFade;
  #endif
  vec2 plS=vPlT.xy*uPlSize, plX=dFdx(plS), plY=dFdy(plS); float plM=max(0.,.5*log2(max(dot(plX,plX),dot(plY,plY))+1e-6)), plA=plC.a*(1.+plM*${boost}), plW=fwidth(plA);
  if(vPlP.y>.5){
    #ifdef ALPHA_TO_COVERAGE
      float plHard=clamp((plA-${cut})/max(plW,.02)+.5,0.,1.), plSoft=clamp(plA+(plIgn(gl_FragCoord.xy+vPlT.z*7.+floor(vPlP.w*61.))-.5)*.34,0.,1.);
      plA=mix(plHard,plSoft,smoothstep(1.2,3.2,plM)); if(plA<=.06) discard; diffuseColor.a=plA*plFade;
    #else
      if(plA<${cut}+(plIgn(gl_FragCoord.xy+floor(vPlP.w*61.))-.5)*.2*smoothstep(1.,3.,plM)) discard;
    #endif
  }`;

const LIGHT = /* glsl */`
void RE_Direct_Plant(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight){
  float nl=dot(geometryNormal,directLight.direction), w=.30*plLeaf, lit=clamp((nl+w)/((1.+w)*(1.+w)),0.,1.);
  reflectedLight.directDiffuse+=lit*directLight.color*BRDF_Lambert(material.diffuseContribution);
  reflectedLight.directSpecular+=clamp(nl,0.,1.)*directLight.color*BRDF_GGX(directLight.direction,geometryViewDir,geometryNormal,material)*mix(1.,.30,plLeaf);
  // Sun coming through the leaf from behind: strongest looking towards the sun.
  float through=pow(clamp(dot(geometryViewDir,-directLight.direction)*.5+.5,0.,1.),5.);
  reflectedLight.directDiffuse+=directLight.color*plGlow*(clamp(.35-nl*.55,0.,1.)*.30+through*.75);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Plant`;

const NORMAL_MESH = /* glsl */`
  float faceDirection=1.; vec3 normal=normalize(vNormal);
  #ifdef PL_NMAP
  { vec2 nxy=(plNm.xy*2.-1.); vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition); vec2 s0=dFdx(vPlT.xy), s1=dFdy(vPlT.xy);
    vec3 a=cross(q1,normal), b=cross(normal,q0), T=a*s0.x+b*s1.x, B=a*s0.y+b*s1.y; float dt=max(dot(T,T),dot(B,B)); float k=dt<=1e-20?0.:inversesqrt(dt);
    normal=normalize(normal+(T*nxy.x+B*nxy.y)*k*PL_NMAP); }
  #endif
  vec3 nonPerturbedNormal=normal;`;
const NORMAL_FAR = /* glsl */`
  float faceDirection=1.; vec2 plN2=plNm.xy*2.-1.; vec3 plN3=vec3(plN2,sqrt(max(0.,1.-dot(plN2,plN2))));
  vec3 normal=normalize((viewMatrix*vec4(vPlR*plN3.x+vPlU*plN3.y+vPlN*plN3.z,0.)).xyz); vec3 nonPerturbedNormal=normal;`;

function patch(ctx, s, uniforms, vs) {
  ctx.atm.patch(s);
  Object.assign(s.uniforms, uniforms);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vs}`);
}

/**
 * kind: 'tree' | 'crop' | 'far'. uniforms must hold uCam, uBand, uPl, the two
 * texture arrays (tPlC, tPlN) and uPlSize, plus the kind's own.
 * castBand: other fade distances for the shadow pass, so lean meshes can cast for
 * the full ones too. Returns { material, depth }.
 */
export function plantMaterials(ctx, kind, uniforms, { generic = false, crops = 1, imps = 1, detail = 0.8, castBand = null, name }) {
  const { q } = ctx, vs = kind === 'tree' ? TREE_VS : kind === 'crop' ? CROP_VS : FAR_VS;
  const defines = { PL_CROPS: crops, PL_IMP: imps };
  if (generic) defines.PL_GENERIC = 1;
  if (kind === 'far') defines.PL_FAR = 1;
  if (detail > 0 && kind !== 'far') defines.PL_NMAP = detail.toFixed(2);
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: q.msaa > 0, envMapIntensity: 0.95 });
  m.name = name; m.defines = { ...m.defines, ...defines };
  m.onBeforeCompile = (s) => {
    patch(ctx, s, uniforms, vs);
    s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal; vec3 plPos; plVertex(plPos,objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed=plPos;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LIGHT}`)
      .replace('#include <map_fragment>', /* glsl */`
        float plFade=1.;
        if(vPlF.x>0.||vPlF.y<1.){ float n=plIgn(gl_FragCoord.xy);
          #ifdef ALPHA_TO_COVERAGE
            plFade=smoothstep(0.,1.,min(1.-vPlF.x,vPlF.y)*1.3-.15+(n-.5)*.3); if(plFade<=.04) discard;
          #else
            if(n<vPlF.x||n>=vPlF.y) discard;
          #endif
        }
        vec4 plC=texture(tPlC,vPlT,${q.mobile ? '0.' : '-.75'}); plNm=texture(tPlN,vPlT);
        ${CUTOUT(kind === 'crop' ? '.36' : '.40', kind === 'far' ? '.10' : '.09')}
        ${kind === 'far' ? 'plLeaf=plNm.a; plAO=plNm.b;' : 'plLeaf=step(.5,vPlP.y); plAO=vPlP.x*mix(plNm.b,1.,plLeaf);'}
        vec3 plB=plC.rgb;
        ${q.mobile || kind === 'far' ? '' : `// Mip levels average leaves and gaps into flat paint; push the differences back apart.
        { vec3 mean=textureLod(tPlC,vPlT,8.).rgb; plB=max(mean*.22,mean+(plB-mean)*${kind === 'crop' ? 'mix(1.,1.25,smoothstep(1.,3.,plM))' : 'mix(1.05,1.75,smoothstep(1.,4.,plM))'}); }`}
        plB=mix(plB,vec3(dot(plB,vec3(.3,.6,.1))),${kind === 'crop' ? '.05' : '.14'}*plLeaf); plB=mix(plB,dot(plB,vec3(.3,.6,.1))*vec3(1.28,1.12,.58),vPlP.z*.55*plLeaf); plB*=mix(.80,1.20,vPlP.w);
        // Winter dust: upper leaf surfaces are never clean.
        plB=mix(plB,vec3(.34,.31,.24),.10*plLeaf);
        plGlow=plB*vec3(1.12,1.14,.66)*(plLeaf*${kind === 'far' ? '.5' : 'plNm.a'}*plAO)*RECIPROCAL_PI*.95;
        diffuseColor.rgb=plB*mix(.26,1.,plAO)*mix(1.,.90,plLeaf);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.93,.56,plLeaf);')
      .replace('#include <normal_fragment_begin>', kind === 'far' ? NORMAL_FAR : NORMAL_MESH)
      .replace('#include <normal_fragment_maps>', '')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=mix(.48,1.,plAO); reflectedLight.indirectSpecular*=plAO*plAO*mix(1.,.45,plLeaf);');
  };
  m.customProgramCacheKey = () => `plant-${kind}-${generic}-${detail > 0}-${q.mobile}`;
  let depth = null;
  if (kind !== 'far') {
    depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    depth.defines = { ...defines, PL_SHADOW: 1 };
    depth.onBeforeCompile = (s) => {
      patch(ctx, s, castBand ? { ...uniforms, uBand: castBand } : uniforms, vs);
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed, plNo; plVertex(transformed,plNo);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vPlT; varying vec4 vPlP; varying vec2 vPlF; uniform highp sampler2DArray tPlC; uniform float uPlSize;`)
        .replace('#include <map_fragment>', /* glsl */`if(vPlP.y>.5){ float a=texture(tPlC,vPlT).a; vec2 S=vPlT.xy*uPlSize, X=dFdx(S), Y=dFdy(S); a*=1.+max(0.,.5*log2(max(dot(X,X),dot(Y,Y))+1e-6))*.12; if(a<.40) discard; }`);
    };
    depth.customProgramCacheKey = () => `plantdepth-${kind}-${generic}`;
  }
  return { material: m, depth };
}
