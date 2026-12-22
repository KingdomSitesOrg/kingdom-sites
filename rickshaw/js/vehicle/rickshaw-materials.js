// Shaders for the rickshaw. One "hull" material draws paint, chrome, rubber,
// plastic and vinyl (each vertex says how rough and metallic it is), so whole
// assemblies are a single draw call. Polished parts do not use the blurry sky
// probe: they trace a tiny stand-in world of sky, tree line, road, canopy,
// driver and red seats, which is what gives real chrome its banding.

import * as THREE from 'three';

const NAMES = ['headL', 'headR', 'tail', 'brake', 'turnL', 'turnR', 'pod', 'fog'];
export const LAMP = Object.fromEntries(NAMES.map((n, i) => [n, i]));

export function createMaterials(ctx, art) {
  const { atm, q } = ctx, rich = !q.mobile;
  const wear = ctx.baker.image({
    width: 512, srgb: false, clamp: false, seed: 7,
    // r: blotches, g: fine speckle, b: scratches, a: vertical runs
    pixel: `vec4 pixel(vec2 uv){ float n=tfbm(uv,4.,6,uSeed), f=tnoise(uv,96.,uSeed+1.); vec2 w=uv+vec2(tnoise(uv,6.,3.),tnoise(uv,6.,4.))*.045; float sc=0.; for(int i=0;i<3;i++){ float fi=float(i); vec2 fr=i==0?vec2(5.,60.):i==1?vec2(70.,4.):vec2(9.,44.); float l=1.-abs(2.*tnoise(w,fr,uSeed+20.+fi)-1.); sc=max(sc,ss(.955,.995,l)*ss(.45,.62,tnoise(uv,vec2(9.),uSeed+31.+fi))); } return vec4(n,f,sc,tfbm(uv,vec2(34.,2.),4,uSeed+9.)); }`,
  });

  /** Shared by every part of the player's rickshaw. */
  const U = {
    uW2V: { value: new THREE.Matrix4() }, uV2W: { value: new THREE.Matrix4() }, uWear: { value: wear },
    uRoadV: { value: new THREE.Vector4(1.7, 2.8, 0, 1) }, // road centre to the left of us, half width, sine of our angle to it, how much road there is
    uLitG: { value: new THREE.Color(1, 1, 1) }, uDirt: { value: new THREE.Vector4(0.42, 0.05, 0, 0) }, // dust, mud, wet
    uBodyCol: { value: new THREE.Color(0x0f6b48) }, uTear: { value: 0 }, uFlap: { value: new THREE.Vector4() },
    uGlowA: { value: new THREE.Color(0, 0, 0) }, uGlowB: { value: new THREE.Color(0, 0, 0) }, // light from the display and from the little lamp under the roof
    uLamp: { value: NAMES.map(() => new THREE.Vector2(0, 0)) }, // brightness, broken
  };

  const STUDIO = /* glsl */`
    ${atm.glsl}
    uniform sampler2D uWear; uniform vec4 uRoadV; uniform vec3 uLitG, uBodyCol; varying vec3 vPv; varying vec3 vNv;
    float ell(vec3 p, vec3 r, vec3 c, vec3 R, float s){ vec3 o=(p-c)/R, d=r/R; float a=dot(d,d), b=dot(o,d), k=dot(o,o); if(k<1.25||b>0.) return 0.; float m=k-b*b/a; return smoothstep(1.+s,1.-s,m); }
    vec3 studio(vec3 p, vec3 r, vec3 rw, float ro){
      float s=.02+ro*.5, hl=length(r.xz)+1e-4, e=r.y/hl;
      float n=textureLod(uWear,vec2(atan(rw.z,rw.x)*.636+cameraPosition.x*.0016,.37+cameraPosition.z*.0016),1.5+ro*8.).r, th=.02+.55*n*n;
      vec3 tree=mix(vec3(.05,.066,.04)*uLitG,uHorizon,.34);
      vec3 c=mix(atmSky(normalize(vec3(rw.x,max(rw.y,.01),rw.z))),tree,smoothstep(th+s*.5,th-s*.5,e));
      if(r.y<0.){
        float t=max(p.y,.03)/max(-r.y,.008), d=hl*t; vec2 g=p.xz+r.xz*t; float lat=abs(g.x-g.y*uRoadV.z-uRoadV.x)-uRoadV.y, w=.12+d*s*.6;
        float v=textureLod(uWear,g*.31,min(6.,d*.7+ro*6.)).r;
        vec3 gc=mix(vec3(.275,.265,.245),vec3(.40,.325,.215),mix(1.,smoothstep(-w,w,lat),uRoadV.w)); gc=mix(gc,vec3(.15,.18,.075),smoothstep(1.5,5.,lat)*uRoadV.w)*(.55+.9*v);
        vec2 bx=abs(g)-vec2(.56,1.25); float sh=smoothstep(-.06-s*.4,.30+s,max(bx.x,bx.y));
        gc*=uLitG*mix(.07,1.,sh); c=mix(gc,tree,1.-exp(-d*.03));
      }
      #ifdef RICH
      vec3 amb=(uHorizon+uZenith)*.5;
      if(r.y>.001&&p.y<1.63){ vec2 g=p.xz+r.xz*((1.66-p.y)/r.y); g.y+=.22; g=abs(g)-vec2(.57,1.10); c=mix(c,amb*vec3(.13,.12,.085),smoothstep(.03+s,-.03-s,max(g.x,g.y))); }
      c=mix(c,amb*uBodyCol*.55,ell(p,r,vec3(0.,.56,.92),vec3(.52,.27,.30),s*2.));
      c=mix(c,amb*vec3(.17,.019,.015)*.75,ell(p,r,vec3(0.,.80,-1.0),vec3(.58,.42,.26),s*2.));
      c=mix(c,amb*vec3(.13,.014,.012)*.75,ell(p,r,vec3(0.,.84,-.15),vec3(.44,.50,.26),s*2.));
      #endif
      return c;
    }`;

  /** Adds vehicle-space position, the traced reflection and ambient light to a standard material. */
  function dress(shader, { local = false, extraVert = '', extraFrag = '', surface, uniforms = U, vertexMove = '', afterNormal = '' }) {
    atm.patch(shader); Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aSurf; varying vec4 vSurf; varying vec2 vWv; varying vec3 vPv; varying vec3 vNv; uniform mat4 uW2V; ${extraVert}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vSurf=aSurf; vWv=uv; ${vertexMove}`)
      .replace('#include <project_vertex>', local ? '#include <project_vertex>\n vPv=transformed; vNv=objectNormal;' : '#include <project_vertex>\n { mat4 L=uW2V*modelMatrix; vPv=(L*vec4(transformed,1.)).xyz; vNv=mat3(L)*objectNormal; }');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>', `${STUDIO}\nuniform vec3 uGlowA, uGlowB;\n${local ? 'uniform mat4 modelMatrix;' : 'uniform mat4 uW2V;'}\n${THREE.ShaderChunk.envmap_physical_pars_fragment.replace('return envMapColor.rgb * envMapIntensity;', `vec3 rad=envMapColor.rgb*envMapIntensity; float sk=1.-smoothstep(.20,.55,roughness); if(sk>.01) rad=mix(rad,studio(vPv,${local ? 'reflectVec*mat3(modelMatrix)' : 'mat3(uW2V)*reflectVec'},reflectVec,roughness),sk); return rad;`)}\nvarying vec4 vSurf; varying vec2 vWv; ${extraFrag}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n float sRough=vSurf.x, sMetal=vSurf.y, sAO=vSurf.w; ${surface}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${afterNormal}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(sRough,.05,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=clamp(sMetal,0.,1.);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { vec3 gn=normalize(vNv), ga=vec3(0.,1.17,.53)-vPv, gb=vec3(0.,1.66,-.62)-vPv; float da=dot(ga,ga), db=dot(gb,gb); totalEmissiveRadiance+=diffuseColor.rgb*(1.-.7*sMetal)*sAO*(uGlowA*(.25+.75*max(0.,dot(gn,ga/sqrt(da))))/(.03+da)+uGlowB*(.2+.8*max(0.,dot(gn,gb/sqrt(db))))/(.05+db)); }')
      .replace('#include <aomap_fragment>', '{ reflectedLight.indirectDiffuse*=sAO; float so=mix(.35+.65*sAO,sAO,smoothstep(.2,.55,roughnessFactor)); reflectedLight.indirectSpecular*=so; }');
  }

  // Dust settles on ledges, low panels and in grooves; mud splashes up from the wheels; crashes scrape to bare steel.
  const HULL = /* glsl */`
    vec4 w1=texture2D(uWear,vWv*1.1+vPv.yz*.13), w2=texture2D(uWear,vWv*4.7+.37); float up=normalize(vNv).y, hgt=vPv.y;
    float cav=clamp((texture2D(normalMap,vNormalMapUv).a-.5)*2.2,-1.,1.);
    float chrome=step(.6,sMetal)*step(sRough,.3), paint=1.-step(.3,sMetal);
    #ifdef TORN
      if(!gl_FrontFacing&&vSurf.z<.5) diffuseColor.rgb=vec3(.105,.112,.085)*(.75+.5*w1.r); // plain rexine on the inside
      float tr=vDmg.x*uTear; if(tr>.02&&w1.r*.6+w2.r*.4<tr*.86) discard; sRough=mix(sRough,.9,step(.02,tr)*.5);
    #endif
    diffuseColor.rgb*=1.-.10*(w1.r-.5)-.28*max(cav,0.); diffuseColor.rgb*=1.+.14*max(-cav,0.);
    sRough+=w2.b*.16*(1.-sRough)+(w1.r-.5)*.10*step(.12,sRough);
    float pit=smoothstep(.70,.80,w2.r)*chrome; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.10,.06),pit*.55); sRough+=pit*.3+chrome*smoothstep(.45,.8,w1.a)*.10;
    float dust=uDirt.x*(.16+.62*clamp(up,0.,1.)+.50*smoothstep(.85,.25,hgt))*(.25+1.25*w1.r)*(.6+.7*w1.a)+uDirt.x*max(cav,0.)*.85; dust=clamp(dust*mix(1.,.38,chrome),0.,1.);
    float mud=uDirt.y*smoothstep(1.05,.22,hgt); mud=smoothstep(.0,.10,mud*1.15-(1.-(w1.r*.62+w2.r*.38)))*step(.001,uDirt.y);
    float sc=smoothstep(.36,.62,vDmg.x*(.62+.85*w2.r)+vDmg.x*w2.b*.6), rim=smoothstep(.20,.36,vDmg.x*(.62+.85*w2.r))*(1.-sc);
    #ifdef TORN
      sc=0.; rim=0.;
    #endif
    vec3 steel=vec3(.40,.39,.375)*(.6+.6*w1.a); diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*.45,vec3(.16,.075,.035),.55),rim*.8*paint); diffuseColor.rgb=mix(diffuseColor.rgb,steel,sc*max(paint,.35)); sRough=mix(sRough,.40+.25*w2.g,sc); sMetal=mix(sMetal,.85,sc*paint);
    diffuseColor.rgb*=1.-.8*vDmg.y*(.6+.6*w1.r); sRough=mix(sRough,.95,vDmg.y*.8);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.335,.225)*(.8+.4*w2.g),dust*.62); sRough=mix(sRough,.88,min(1.,dust*1.35)); sMetal*=1.-dust*.75;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.175,.122,.074)*(.7+.6*w2.r),mud); sRough=mix(sRough,mix(.95,.30,uDirt.z),mud); sMetal*=1.-mud;
    diffuseColor.rgb*=1.-.25*uDirt.z*(1.-chrome); sRough=mix(sRough,sRough*.55,uDirt.z*.6);`;

  // Crumpled sheet metal: fine creases where the paint has been hit.
  const CREASE = 'if(vDmg.x>.03&&sMetal<1.5){ float cr=(abs(texture2D(uWear,vWv*1.9+.13).r-.5)*1.3+texture2D(uWear,vWv*5.1).r*.25)*.030*min(vDmg.x*1.6,1.); vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1); normal=normalize(abs(dt)*normal-sign(dt)*(dFdx(cr)*r1+dFdy(cr)*r2)); }';
  const hullOf = (name, { torn = false, side = THREE.FrontSide } = {}) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: art.map, normalMap: art.normalMap, normalScale: new THREE.Vector2(1, 1), side });
    m.defines = { ...m.defines, ...(rich ? { RICH: 1 } : {}), ...(torn ? { TORN: 1 } : {}) };
    m.onBeforeCompile = (s) => dress(s, {
      extraVert: `attribute vec2 aDmg; varying vec2 vDmg; ${torn ? 'uniform vec4 uFlap; uniform float uTime;' : ''}`, extraFrag: `varying vec2 vDmg; uniform vec4 uDirt; ${torn ? 'uniform float uTear;' : ''}`, surface: HULL, afterNormal: CREASE,
      vertexMove: `vDmg=aDmg; ${torn ? /* glsl */`{ // cloth ripples with speed; aSurf.z says how loose this spot is
        float f=aSurf.z, w=uFlap.x; transformed+=normal*f*(sin(position.z*9.+uTime*(9.+w*22.))*.5+sin(position.x*13.-uTime*(7.+w*31.)+position.z*4.)*.5)*(.0035+.020*w); transformed.z-=f*f*w*.018; transformed.xy+=uFlap.yz*f; }` : ''}`,
    });
    m.customProgramCacheKey = () => `rk-hull-${name}-${rich}`; m.name = `rickshaw ${name}`;
    return m;
  };

  /** Cheap relative for the opponents: same looks, own space, no dents. */
  function rivalMaterial(map) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, map });
    m.defines = { ...m.defines, ...(rich ? { RICH: 1 } : {}) };
    const own = { ...U, uBodyCol: { value: new THREE.Color(0.1, 0.1, 0.1) }, uGlowA: { value: new THREE.Color(0, 0, 0) }, uGlowB: { value: new THREE.Color(0, 0, 0) } };
    m.onBeforeCompile = (s) => dress(s, { local: true, uniforms: own, surface: `vec4 w1=texture2D(uWear,vWv*1.1+vPv.yz*.13); float up=normalize(vNv).y; float dust=clamp((.14+.35*clamp(up,0.,1.)+.35*smoothstep(.8,.2,vPv.y))*(.3+1.1*w1.r),0.,1.)*step(sRough,.8); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.335,.225),dust*.4); sRough=mix(sRough,.85,dust);` });
    m.customProgramCacheKey = () => `rk-rival-${rich}`; m.name = 'rickshaw rival';
    return m;
  }

  // Lamps: pressed glass over a reflector. aSurf.x = lamp number; uv = place on the lens, -1..1.
  const lamps = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0 });
  lamps.onBeforeCompile = (s) => dress(s, {
    extraVert: 'flat varying int vCh;', extraFrag: 'flat varying int vCh; uniform vec2 uLamp[8]; uniform vec4 uDirt;', vertexMove: 'vCh=int(aSurf.x+.5);',
    surface: /* glsl */`vec2 lp=vWv; float lr=length(lp); vec2 st=uLamp[vCh]; vec4 w1=texture2D(uWear,lp*.23+.31);
      float flute=.5+.5*sin(lp.x*34.), bowl=smoothstep(1.05,.2,lr), hot=exp(-lr*lr*9.); vec3 tint=diffuseColor.rgb; float clear=smoothstep(.35,.7,min(tint.r,min(tint.g,tint.b)));
      diffuseColor.rgb=tint*(.16+.42*flute*bowl+.5*hot)*(1.-.35*lr); sRough=.07+.05*w1.r; sMetal=.25; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.81,.79)*(.72+.28*flute)*(1.-.45*smoothstep(.75,1.,lr)),clear); sMetal=mix(sMetal,.82,clear); sRough=mix(sRough,.16,clear); sAO=max(vSurf.w,.6*clear);
      float ck=st.y*step(.5,st.y); if(ck>0.){ float cr=smoothstep(.93,.99,texture2D(uWear,lp*.6).b+texture2D(uWear,lp*.35+.5).b); diffuseColor.rgb*=.25; diffuseColor.rgb+=cr*.4; sRough=.5; if(w1.r>.52) diffuseColor.rgb=vec3(.012); }
      float dust=uDirt.x*(.3+w1.r)*.35; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.335,.225),dust); sRough=mix(sRough,.6,dust);`,
  });
  lamps.onBeforeCompile = ((base) => (s) => { base(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec3 q1=dFdx(vViewPosition), q2=dFdy(vViewPosition); vec2 u1=dFdx(vWv), u2=dFdy(vWv); float dt=u1.x*u2.y-u1.y*u2.x; vec3 T=(q1*u2.y-q2*u1.y)*(dt<0.?-1.:1.); float l=length(T); if(l>1e-9) normal=normalize(normal+T/l*(cos(lp.x*34.)*.20*clear*bowl+lp.x*.5*clear)); }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=tint*tint*st.x*(1.-ck)*(exp(-lr*lr*7.)*9.+1.6*bowl*(.6+.4*flute)+.25);'); })(lamps.onBeforeCompile);
  lamps.customProgramCacheKey = () => `rk-lamp-${rich}`; lamps.defines = { ...lamps.defines, ...(rich ? { RICH: 1 } : {}) }; lamps.name = 'rickshaw lamps';

  // Cloth, skin and hair. aSurf.y = pattern, aSurf.z = second colour choice.
  function humanMaterial(c2 = '#d8d2c2', c3 = '#7c3b3b') {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true });
    const own = { ...U, uC2: { value: new THREE.Color(c2) }, uC3: { value: new THREE.Color(c3) } };
    m.onBeforeCompile = (s) => dress(s, {
      uniforms: own, extraFrag: 'uniform vec3 uC2, uC3;', surface: /* glsl */`
      vec2 k=vWv; int pt=int(vSurf.y+.5); vec4 w1=texture2D(uWear,k*2.3), w2=texture2D(uWear,k*11.); sMetal=0.; float aa=fwidth(k.x)*24.;
      if(pt==1){ vec2 f=abs(fract(k*22.)-.5); float a=smoothstep(.13+aa,.09,f.x)*.55+smoothstep(.13+aa,.09,f.y)*.55; vec2 g=abs(fract(k*22.+.27)-.5); a=max(a,(smoothstep(.05+aa,.02,g.x)+smoothstep(.05+aa,.02,g.y))*.35); diffuseColor.rgb=mix(diffuseColor.rgb,uC2,clamp(a,0.,1.)*.75/(1.+aa*2.)); diffuseColor.rgb*=.8+.35*w1.r; }
      else if(pt==2){ vec2 f=fract(k*vec2(7.,7.)); float a=step(.62,f.x)*.6+step(.62,f.y)*.6; diffuseColor.rgb=mix(diffuseColor.rgb,uC2,min(a,1.)*.7); float l=smoothstep(.05+aa*.3,.02,abs(f.x-.3))+smoothstep(.05+aa*.3,.02,abs(f.y-.3)); diffuseColor.rgb=mix(diffuseColor.rgb,uC3,min(l,1.)*.8); diffuseColor.rgb*=.78+.4*w1.r; }
      else if(pt==3){ diffuseColor.rgb*=.80+.36*w1.r; diffuseColor.rgb*=.94+.12*w2.g; }
      else if(pt==4){ vec2 f=fract(k*26.); float a=step(.5,f.x)*.5+step(.5,f.y)*.5; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.56,.46),mix(a,.5,min(1.,aa*1.4))*.85); diffuseColor.rgb*=.8+.35*w1.r; }
      else if(pt==5){ vec2 f=fract(k*9.)-.5; float b=smoothstep(.17,.13,abs(length(f)-.18))*.6+smoothstep(.09,.06,length(f)); diffuseColor.rgb=mix(diffuseColor.rgb,uC2,clamp(b,0.,1.)*.75); float bd=smoothstep(.02,.04,vSurf.z); diffuseColor.rgb=mix(diffuseColor.rgb,uC3,bd*(.75+.25*step(.5,fract(k.x*30.)))); diffuseColor.rgb*=.82+.33*w1.r; }
      else if(pt==6){ float h=texture2D(uWear,vec2(k.x*9.,k.y*1.2)).a; diffuseColor.rgb*=.45+1.1*h; sRough=.42+.3*h; }
      else { diffuseColor.rgb*=.90+.2*w1.r; diffuseColor.rgb*=mix(vec3(1.),vec3(1.06,.95,.90),w2.r*.5); }`,
    });
    m.defines = { ...m.defines };
    m.customProgramCacheKey = () => 'rk-human'; m.name = 'rickshaw people';
    return m;
  }

  // Dusty windscreen: light scattered in the dirt, a faint reflection, cracks from a canvas.
  const dirtTex = ctx.baker.image({
    width: 1024, height: 768, srgb: false, seed: 5,
    // r: haze, g: streaks and smears, b: chips and dried drops, a: slow large variation
    pixel: `vec4 pixel(vec2 uv){ vec2 p=uv*vec2(1.33,1.); float n=tfbm(uv,3.,6,uSeed), big=tfbm(uv,2.,3,uSeed+3.);
      vec2 w=uv+vec2(n-.5,tnoise(uv,5.,9.)-.5)*.10; float sm=0.; for(int i=0;i<4;i++){ float fi=float(i); vec2 c=vec2(.2+.25*fi,.25+.4*rnd(vec2(fi,2.),4.)); vec2 d=p-c; float r=length(d*vec2(1.,1.3)); sm+=ss(.0,1.,tnoise(vec2(r*1.2,.3+fi*.1),vec2(46.,7.),uSeed+fi))*exp(-r*r*7.)*.4; }
      float run=ss(.50,.86,tfbm(w,vec2(46.,3.),4,uSeed+7.))*ss(.1,.9,uv.y), diag=ss(.60,.9,tfbm(vec2(w.x+w.y*.45,w.y),vec2(60.,4.),3,uSeed+13.));
      float edge=ss(.22,.0,min(min(uv.x,1.-uv.x)*1.33,uv.y))*.55; vec3 c=tcell(uv,vec2(64.,48.),1.,uSeed), c2=tcell(uv,vec2(22.,16.),1.,uSeed+5.); float dots=ss(.16,.08,c.x)*step(.86,c.z), ringd=ss(.05,.0,abs(c2.x-.16))*step(.80,c2.z)*.7, chip=ss(.05,.02,c2.x)*step(.93,c2.z);
      return vec4(sat(.10+.75*ss(.30,.75,n)*(.45+big)+edge),sat(sm+run*.55+diag*.5),sat(dots*.6+ringd*.22+chip*1.6),big); }`,
  });
  const crackCanvas = document.createElement('canvas'); crackCanvas.width = 768; crackCanvas.height = 576;
  const crackTex = new THREE.CanvasTexture(crackCanvas); crackTex.anisotropy = 4;
  /** Dusty glass. A factory, because the windscreen, the rear window and the opponents differ in dust and cracks but share the pictures. */
  const glassMaterial = (dust) => new THREE.ShaderMaterial({
    name: 'rickshaw glass',
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { tDirt: { value: dirtTex }, tCrack: { value: crackTex }, uDust: { value: dust }, uCrackOn: { value: 0 }, uGone: { value: 0 }, uLit: U.uLitG },
    vertexShader: 'varying vec2 vU; varying vec3 vW, vN; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */`${atm.glsl} uniform sampler2D tDirt,tCrack; uniform float uDust,uCrackOn,uGone; uniform vec3 uLit; varying vec2 vU; varying vec3 vW,vN;
      void main(){ vec3 V=normalize(vW-cameraPosition), N=normalize(vN); bool inside=dot(V,N)>0.; if(inside) N=-N; float nv=clamp(-dot(V,N),0.,1.), mu=max(dot(V,uSunDir),0.);
        vec4 d=texture2D(tDirt,vU); vec4 k=vec4(0.); float kd=0.; if(uCrackOn>.5){ k=texture2D(tCrack,vU); kd=texture2D(tCrack,vU+vec2(.0022,-.0026)).r; }
        if(uGone>.5&&k.b<.5) discard;
        float film=(d.r*.50+d.g*.62+d.b*.55)*uDust, a=film*.34/(.35+.65*nv);
        vec3 lit=(uHorizon*.62+uZenith*.18)+uSunCol*(1.-uNight)*(.35+1.1*pow(mu,3.)+5.*pow(mu,24.));
        vec3 c=lit*vec3(1.,.985,.95)*a*.62; float al=a*.55;
        float F=.035+.7*pow(1.-nv,5.); if(!inside){ vec3 R=reflect(V,N); vec3 sk=atmSky(normalize(vec3(R.x,max(R.y,.02),R.z))); sk=mix(vec3(.10,.115,.08)*uLit,sk,smoothstep(.02,.2,R.y)); c+=sk*F; al+=F*.8; } else { c+=vec3(.02)*F*uHorizon; }
        c+=lit*(max(k.r-kd*.5,0.)*.85+k.g*.26); al=min(1.,al+max(k.r*.55,kd*.72)+k.g*.42);
        c+=vec3(.05,.10,.075)*.18*uHorizon*(1.-nv)*.2; gl_FragColor=vec4(c,al); }`,
  });
  const glass = glassMaterial(1);

  // Blue-white boost flame from the twin pipes. uv.y runs along the flame.
  const flame = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 } },
    vertexShader: 'uniform float uK; varying vec2 vU; void main(){ vU=uv; vec3 p=position; p.z=mix(-1.385,p.z,.25+.9*uK); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
    fragmentShader: `${atm.glsl} uniform float uK; varying vec2 vU; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float x=abs(vU.x-.5)*2., y=vU.y, t=uTime*14.; float w=(1.-y)*.85*(.7+.6*n(vec2(vU.x*3.,y*5.-t))); float core=smoothstep(w,w*.15,x)*smoothstep(1.,.1,y); float inner=smoothstep(w*.5,0.,x)*smoothstep(.55,.0,y); float dia=.6+.4*sin(y*34.-t*.5);
        vec3 c=mix(vec3(.9,.32,.06),vec3(.22,.45,1.3),smoothstep(.75,.1,y))*core*1.7+vec3(.9,1.,1.4)*inner*2.2*dia; gl_FragColor=vec4(c*uK*(.45+.55*uNight+.25),1.); }`,
  });

  // Soft darkness on the ground under the body, for presets without ambient occlusion and for low light.
  const under = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { uK: { value: 0.75 } },
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; vec4 p=modelViewMatrix*vec4(position,1.); p.xyz*=1.-.06/max(length(p.xyz),.3); gl_Position=projectionMatrix*p; }', // a little nearer to the eye, so bumps in the road do not cut it
    fragmentShader: 'uniform float uK; varying vec2 vP; void main(){ vec2 q=abs(vP)-vec2(.36,1.05); float d=length(max(q,0.))+min(max(q.x,q.y),0.); float a=smoothstep(.42,-.18,d); vec2 w=vec2(abs(vP.x)-.5,vP.y+.8); float wh=exp(-dot(w,w)*46.)+exp(-dot(vP-vec2(0.,1.02),vP-vec2(0.,1.02))*46.); gl_FragColor=vec4(vec3(0.),clamp(a*.72+wh*.5,0.,.86)*uK); }',
  });

  return {
    U, hull: hullOf('hull'), cloth: hullOf('cloth', { torn: true, side: THREE.DoubleSide }), rivalMaterial, lamps, humanMaterial, glass, glassMaterial, flame, under, crackCanvas, crackTex,
    dispose() { crackTex.dispose(); },
  };
}
