// The shared material library. Builders ask for a material by name:
//   ctx.mats.get('tin')
// All take vertex-colour tint (GeoBuilder colours) and expect UVs in metres.

import * as THREE from 'three';

const DEFS = {
  // Corrugated iron: vertical ribs (ribs run along V), dull galvanised with streaks.
  tin: { tile: 1.6, size: 1024, normal: 5, surf: `void surf(vec2 uv, inout Surf s){
    float x=uv.x*20.; float w=sin(x*6.2831853); float g=tfbm(uv,vec2(6.,3.),5,uSeed), st=tfbm(uv,vec2(40.,2.),4,uSeed+9.), sp=tnoise(uv,vec2(70.,70.),uSeed+4.);
    s.height=.5+.42*w+.02*g; float grime=ss(.42,.75,st*.6+g*.5); vec3 c=mix(vec3(.56,.58,.59),vec3(.40,.41,.41),grime); c*=.9+.2*sp;
    float rust=ss(.60,.74,g*.55+st*.5+.05*sp); c=mix(c,srgb(126.,78.,48.)*(0.7+.6*sp),rust*.8);
    float seam=ss(.012,.0,abs(uv.y-.5))*.5; c*=1.-seam*.4; s.albedo=c*(.82+.18*(w*.5+.5)); s.rough=mix(.42,.85,max(grime*.7,rust)); s.metal=mix(.55,.05,max(rust,grime*.5)); s.ao=.7+.3*(w*.5+.5); }` },
  tinRusty: { tile: 1.6, size: 1024, normal: 5, surf: `void surf(vec2 uv, inout Surf s){
    float x=uv.x*20.; float w=sin(x*6.2831853); float g=tfbm(uv,vec2(5.,4.),6,uSeed), st=tfbm(uv,vec2(46.,2.),4,uSeed+9.), sp=tnoise(uv,vec2(90.,90.),uSeed+4.);
    s.height=.5+.42*w+.05*g; float rust=ss(.36,.62,g*.6+st*.45); vec3 r=mix(srgb(98.,58.,38.),srgb(158.,104.,66.),tfbm(uv,vec2(18.),4,uSeed+20.)); vec3 c=mix(srgb(138.,136.,130.),r,rust); c*=.8+.35*sp;
    s.albedo=c*(.8+.2*(w*.5+.5)); s.rough=mix(.6,.95,rust); s.metal=mix(.35,.0,rust); s.ao=.68+.32*(w*.5+.5); }` },
  // Painted corrugated sheet: near-white, tint it (green and blue roofs).
  tinPaint: { tile: 1.6, size: 512, normal: 5, surf: `void surf(vec2 uv, inout Surf s){
    float w=sin(uv.x*20.*6.2831853); float g=tfbm(uv,vec2(5.,3.),5,uSeed), st=tfbm(uv,vec2(36.,2.),4,uSeed+9.); s.height=.5+.42*w; float d=ss(.45,.8,st*.6+g*.45);
    s.albedo=mix(vec3(.86),vec3(.55,.50,.44),d*.7)*(.84+.16*(w*.5+.5)); s.rough=mix(.45,.8,d); s.metal=0.; s.ao=.7+.3*(w*.5+.5); }` },
  brick: { tile: 1.28, size: 1024, normal: 5, surf: `void surf(vec2 uv, inout Surf s){
    vec2 g=vec2(5.,16.); vec2 p=uv*g; float row=floor(p.y); p.x+=mod(row,2.)*.5; vec2 id=vec2(mod(floor(p.x),g.x),row), f=fract(p); vec3 r=rnd3(id,uSeed);
    float n=tfbm(uv,24.,5,uSeed), e=min(min(f.x,1.-f.x)*g.y/g.x*1.0*.9,min(f.y,1.-f.y)); float m=ss(.07,.15,e+(.5-n)*.07);
    vec3 b=mix(srgb(150.,74.,52.),srgb(186.,104.,74.),r.x); b=mix(b,srgb(112.,56.,46.),step(.86,r.y)*.8); b*=.72+.56*n; vec3 mo=srgb(158.,148.,132.)*(.72+.5*tfbm(uv,40.,3,uSeed+2.));
    float dirt=ss(.5,.8,tfbm(uv,3.,4,uSeed+7.)); s.albedo=mix(mix(mo,b,m),srgb(120.,104.,84.)*.8,dirt*.28); s.height=mix(.28+.12*n,.62+.18*r.z+.16*n,m); s.rough=.93; s.ao=mix(.62,1.,m); }` },
  concrete: { tile: 3, size: 1024, normal: 2.2, surf: `void surf(vec2 uv, inout Surf s){
    float n=tfbm(uv,5.,7,uSeed), f=tnoise(uv,120.,uSeed+1.), st=tfbm(uv,vec2(22.,2.),4,uSeed+3.), pits=tcell(uv,46.,1.,uSeed).x; float c=ss(.985,1.,tridge(uv,4.,5,uSeed+8.));
    vec3 a=mix(srgb(150.,146.,137.),srgb(182.,177.,166.),n); a*=.9+.2*f; a=mix(a,srgb(96.,92.,84.),ss(.55,.8,st)*.55); a*=1.-c*.5; float p=ss(.16,.08,pits)*step(.6,rnd(floor(uv*46.),2.)); a*=1.-p*.35;
    s.albedo=a; s.height=.6+.2*n+.05*f-c*.3-p*.25; s.rough=.9-.1*n; s.ao=1.-c*.4; }` },
  // Lime-washed plaster: near-white so the tint sets the paint colour.
  plaster: { tile: 3.2, size: 1024, normal: 1.6, surf: `void surf(vec2 uv, inout Surf s){
    float n=tfbm(uv,4.,7,uSeed), f=tnoise(uv,90.,uSeed+1.), st=tfbm(uv,vec2(26.,2.),5,uSeed+3.), pe=tfbm(uv,7.,5,uSeed+12.); float peel=ss(.655,.68,pe); float cr=ss(.975,1.,tridge(uv,5.,5,uSeed+8.));
    vec3 a=vec3(.80)*(.86+.24*n)*(.95+.1*f); a=mix(a,vec3(.36,.33,.28),ss(.56,.86,st)*.62); a=mix(a,vec3(.44,.40,.34)*(.7+.5*f),peel*.85); a*=1.-cr*.45; s.albedo=a; s.height=.6+.08*n+.03*f-peel*.12-cr*.25; s.rough=.9; s.ao=1.-cr*.3-peel*.1; }` },
  mud: { tile: 2.4, size: 512, normal: 3.4, surf: `void surf(vec2 uv, inout Surf s){
    float n=tfbm(uv,5.,6,uSeed), sm=tfbm(uv,vec2(5.,22.),4,uSeed+2.), c=ss(.95,1.,tridge(uv,6.,4,uSeed+8.)); vec3 a=mix(srgb(140.,112.,80.),srgb(176.,146.,108.),n*.6+sm*.4); a*=1.-c*.5; s.albedo=a; s.height=.5+.25*n+.2*sm-c*.4; s.rough=.97; s.ao=1.-c*.5; }` },
  wood: { tile: 1.2, size: 512, normal: 2.6, surf: `void surf(vec2 uv, inout Surf s){
    float b=floor(uv.x*6.); float r=rnd(vec2(b,0.),uSeed); float e=abs(fract(uv.x*6.)-.5)*2.; float g=tfbm(uv+vec2(0.,r),vec2(48.,2.),5,uSeed+r*9.), k=tnoise(uv,vec2(6.,3.),uSeed+4.); vec3 a=mix(srgb(98.,72.,50.),srgb(158.,124.,90.),g)*(.75+.5*r); a=mix(a,vec3(dot(a,vec3(.33)))*1.05,.35); float gap=ss(.93,.985,e);
    s.albedo=a*(1.-gap*.75)*(.86+.28*k); s.height=.6+.22*g-gap*.6; s.rough=.86; s.ao=1.-gap*.6; }` },
  // Bamboo culm: along V, with nodes.
  bamboo: { tile: 0.5, tileY: 1.4, size: 512, normal: 1.6, surf: `void surf(vec2 uv, inout Surf s){
    float y=uv.y*4., f=fract(y); float node=ss(.05,.0,min(f,1.-f)); float g=tfbm(uv,vec2(30.,3.),4,uSeed), b=tnoise(uv,vec2(3.,4.),uSeed+2.); vec3 a=mix(srgb(150.,128.,82.),srgb(196.,176.,122.),g*.7+b*.4); a=mix(a,srgb(112.,92.,62.),node*.7+ss(.6,.9,b)*.35); s.albedo=a; s.height=.4+node*.5+.06*g; s.rough=.62; s.ao=1.-.3*ss(.09,.04,min(f,1.-f))*(1.-node); }` },
  // Straw: fine strands, mostly along U.
  straw: { tile: 1.5, size: 1024, normal: 4.2, surf: `
    float strand(vec2 uv, vec2 fr, float s, out float id){ vec2 p=uv*fr; float r=floor(p.y); float h=rnd(vec2(mod(r,fr.y),0.),s); p.x+=h*fr.x; float c=floor(p.x); id=rnd(vec2(mod(c,fr.x),mod(r,fr.y)),s+1.); float f=fract(p.y)+(.35*(id-.5))*sin(p.x*3.14159*2.); return (1.-abs(f*2.-1.))*ss(0.,.05,fract(p.x))*ss(1.,.95,fract(p.x)); }
    void surf(vec2 uv, inout Surf s){ float best=0.,bid=0.; for(int i=0;i<6;i++){ float fi=float(i); vec2 q=uv; if(i%3==1) q=vec2(uv.x+uv.y,uv.y); if(i%3==2) q=vec2(uv.x-uv.y,uv.y); if(i==5) q=uv.yx; float id; float st=strand(q,vec2(3.+fi,52.+fi*9.),uSeed+fi*3.,id); float h=st*(.55+.45*id)+fi*.03; if(st>.15&&h>best){ best=h; bid=id; } }
      float n=tfbm(uv,5.,4,uSeed+50.); vec3 a=mix(srgb(150.,116.,62.),srgb(226.,196.,128.),bid); a=mix(a,srgb(188.,168.,110.),ss(.8,1.,rnd(vec2(bid*99.,1.),3.))*.6); a*=.35+.85*sat(best*1.15); a*=.85+.3*n; s.albedo=a; s.height=best*.9; s.rough=.82; s.ao=.45+.55*sat(best*1.4); }` },
  // Woven cloth or jute, near-white for tinting.
  cloth: { tile: 0.6, size: 512, normal: 1.4, surf: `void surf(vec2 uv, inout Surf s){ vec2 p=uv*90.; float a=sin(p.x*6.2831)*.5+.5,b=sin(p.y*6.2831)*.5+.5; float w=mix(a,b,step(.5,fract((floor(p.x)+floor(p.y))*.5))); float n=tfbm(uv,5.,5,uSeed); s.albedo=vec3(.84)*(.8+.2*w)*(.86+.26*n); s.height=.4+.3*w+.25*n; s.rough=.95; }` },
  tarp: { tile: 2, size: 512, normal: 2.6, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,4.,5,uSeed), r=tridge(uv,5.,4,uSeed+2.); vec2 p=uv*110.; float w=max(sin(p.x*6.2831),sin(p.y*6.2831))*.5+.5; s.albedo=vec3(.80)*(.84+.24*n)*(.94+.06*w); s.albedo=mix(s.albedo,vec3(.5,.45,.38),ss(.6,.85,n)*.3); s.height=.5*r+.06*w; s.rough=.55; }` },
  // Near-white paint for vehicles and doors; tint it.
  paint: { tile: 1.4, size: 512, normal: 0.5, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,5.,6,uSeed), sc=ss(.985,1.,tridge(uv,9.,3,uSeed+4.)), d=ss(.55,.85,tfbm(uv,vec2(7.,3.),5,uSeed+6.)); s.albedo=mix(vec3(.88),vec3(.50,.43,.34),d*.38); s.albedo*=1.-sc*.25; s.height=.5+.04*n-sc*.2; s.rough=mix(.30,.68,d)+sc*.2+n*.08; }` },
  rust: { tile: 1, size: 512, normal: 2.4, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,6.,6,uSeed), f=tnoise(uv,80.,uSeed+1.); s.albedo=mix(srgb(74.,48.,38.),srgb(148.,90.,54.),n)*(.75+.5*f); s.height=n*.6+f*.2; s.rough=.95; s.metal=.1; }` },
  bark: { tile: 1, size: 512, normal: 5, surf: `void surf(vec2 uv, inout Surf s){ float r=tridge(uv+vec2(tnoise(uv,5.,uSeed)*.05,0.),6.,5,uSeed), v=tfbm(uv,vec2(18.,3.),5,uSeed+3.), l=ss(.55,.75,tfbm(uv,4.,5,uSeed+9.)); vec3 a=mix(srgb(74.,62.,50.),srgb(138.,122.,102.),v*.6+r*.3); a=mix(a,srgb(168.,166.,152.),l*.55); s.albedo=a*(.5+.6*v); s.height=v*.7+r*.3; s.rough=.96; s.ao=.6+.4*v; }` },
};

export function createMaterials(ctx) {
  const { baker, q } = ctx;
  const sets = {}, mats = {};
  const lib = {
    /** Baked maps by library name (for materials with their own shader). */
    set(name) {
      if (!sets[name]) { const d = DEFS[name]; sets[name] = baker.bake({ seed: 3, ...d }); }
      return sets[name];
    },
    /**
     * A shared material by name. Textured: tin, tinRusty, tinPaint, brick,
     * concrete, plaster, mud, wood, bamboo, straw, cloth, tarp, paint, rust,
     * bark. Plain: chrome, steel, black, rubber, plastic, glass, flat, emissive.
     * Suffix '2' for double-sided, e.g. 'cloth2'. Never edit a shared material.
     */
    get(name) {
      if (mats[name]) return mats[name];
      const two = name.endsWith('2') && !DEFS[name] ? 2 : 0, base = two ? name.slice(0, -1) : name;
      let m;
      const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
      if (DEFS[base]) m = std(baker.props(lib.set(base)));
      else if (base === 'chrome') m = std({ color: 0xdadde0, metalness: 1, roughness: 0.13, envMapIntensity: 1.25 });
      else if (base === 'steel') m = std({ color: 0xa8abad, metalness: 0.85, roughness: 0.42 });
      else if (base === 'black') m = std({ color: 0x17181a, metalness: 0, roughness: 0.55 });
      else if (base === 'rubber') m = std({ color: 0x1c1b1a, metalness: 0, roughness: 0.92 });
      else if (base === 'plastic') m = std({ color: 0xffffff, metalness: 0, roughness: 0.38 });
      else if (base === 'glass') m = std({ color: 0x223036, metalness: 0.1, roughness: 0.08, envMapIntensity: 1.4 });
      else if (base === 'emissive') {
        // Tint = lamp colour. Dark by day, glows at night.
        m = std({ color: 0x555555, roughness: 0.6 });
        m.onBeforeCompile = (s) => { ctx.atm.patch(s); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * (0.12 + uNight * 5.0);'); };
      } else m = std({ color: 0xffffff, roughness: 0.85, metalness: 0 }); // 'flat': plain tinted matte
      if (two) m.side = THREE.DoubleSide;
      m.name = name;
      mats[name] = m;
      return m;
    },
    names: Object.keys(DEFS),
  };
  void q;
  return lib;
}
