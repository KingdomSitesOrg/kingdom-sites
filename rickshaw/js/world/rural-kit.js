// The workshop for everything built in the countryside: one geometry builder,
// two materials (solid things, and things with cut-out edges such as straw,
// leaves and torn posters) and a pool that draws every loose prop at once.
//
// A village uses about thirty different surfaces. Instead of a material each,
// all of them live in one texture array and every vertex says which layer it
// wants, so a whole 128 m chunk is one or two draw calls.

import * as THREE from 'three';
import { TAU } from '../core/util.js';

// ------------------------------------------------------------------ surfaces
// tile = metres per repeat, metal = metalness where the surface is clean.
const SURFACES = {
  // Corrugated iron, ribs along V, 8 cm pitch. Dull zinc with rain streaks and nail rows.
  tin: { tile: 1.6, metal: 0.14, normal: 0.42, surf: `void surf(vec2 uv, inout Surf s){
    float w=sin(uv.x*125.6637), g=tfbm(uv,vec2(5.,3.),5,uSeed), st=tfbm(uv,vec2(34.,2.),5,uSeed+9.), sp=tnoise(uv,vec2(80.,60.),uSeed+4.);
    vec3 c=mix(srgb(214.,212.,204.),srgb(172.,168.,156.),ss(.35,.72,st*.65+g*.4)); c=mix(c,srgb(190.,172.,138.),ss(.50,.80,st*.5+g*.55)*.75); c*=.92+.16*sp;
    float ru=ss(.63,.74,g*.55+st*.5+.06*sp); c=mix(c,srgb(132.,88.,56.)*(.75+.5*sp),ru*.75);
    float sm=ss(.010,.0,abs(fract(uv.x*2.)-.5)*.5); float lp=ss(.006,.0,abs(uv.y-.5)); c*=1.-.45*max(sm,lp);
    vec2 nl=vec2(fract(uv.x*10.)-.5,(fract(uv.y*2.+.5)-.5)*8.); float nh=ss(.10,.05,length(nl)); c=mix(c,srgb(96.,72.,54.),nh*.8);
    s.albedo=c*(.80+.20*(w*.5+.5)); s.height=.5+.42*w+nh*.3; s.rough=mix(.60,.90,max(ru,ss(.4,.8,st)*.55)); s.ao=.62+.38*(w*.5+.5); }` },
  tinRust: { tile: 1.6, metal: 0.06, normal: 0.42, surf: `void surf(vec2 uv, inout Surf s){
    float w=sin(uv.x*125.6637), g=tfbm(uv,vec2(5.,4.),6,uSeed), st=tfbm(uv,vec2(46.,2.),5,uSeed+9.), sp=tnoise(uv,vec2(90.,90.),uSeed+4.);
    float ru=ss(.34,.60,g*.6+st*.45); vec3 r=mix(srgb(92.,58.,42.),srgb(160.,108.,72.),tfbm(uv,vec2(18.,9.),4,uSeed+20.)); vec3 c=mix(srgb(178.,170.,154.),r,ru); c*=.80+.40*sp;
    float sm=ss(.010,.0,abs(fract(uv.x*2.)-.5)*.5); c*=1.-.5*sm; s.albedo=c*(.78+.22*(w*.5+.5)); s.height=.5+.42*w+.05*g; s.rough=mix(.62,.95,ru); s.ao=.6+.4*(w*.5+.5); }` },
  // Painted sheet, near white: the tint gives the green and blue roofs.
  tinPaint: { tile: 1.6, metal: 0, normal: 0.42, surf: `void surf(vec2 uv, inout Surf s){
    float w=sin(uv.x*125.6637), g=tfbm(uv,vec2(5.,3.),5,uSeed), st=tfbm(uv,vec2(36.,2.),4,uSeed+9.); float d=ss(.42,.8,st*.6+g*.45);
    float sm=ss(.010,.0,abs(fract(uv.x*2.)-.5)*.5); s.albedo=mix(vec3(.88),vec3(.52,.46,.38),d*.62)*(.80+.20*(w*.5+.5))*(1.-.4*sm); s.height=.5+.42*w; s.rough=mix(.56,.85,d); s.ao=.62+.38*(w*.5+.5); }` },
  // Woven split-bamboo wall panels.
  beda: { tile: 1.2, metal: 0, normal: 0.34, surf: `void surf(vec2 uv, inout Surf s){
    vec2 p=uv*44., c=floor(p), f=fract(p); float k=step(mod(c.x+c.y,4.),1.5); float a=k>.5?f.y:f.x, id=rnd(vec2(k>.5?c.y:c.x,k*7.),uSeed), l=k>.5?mod(c.x+c.y,4.)+f.x:mod(c.x+c.y,4.)-2.+f.y;
    float pr=1.-pow(abs(a*2.-1.),4.), arch=sin(clamp(l*.5,0.,1.)*3.14159); float g=tfbm(uv,5.,5,uSeed), gr=tnoise(uv,k>.5?vec2(20.,320.):vec2(320.,20.),uSeed+3.);
    vec3 b=mix(srgb(142.,116.,74.),srgb(204.,180.,128.),id*.7+gr*.3); b=mix(b,srgb(104.,86.,62.),ss(.45,.8,g)*.7); s.albedo=b*(.42+.58*pr)*(.7+.3*arch); s.height=.25+.45*pr*(.55+.45*arch); s.rough=.8; s.ao=.5+.5*pr*(.6+.4*arch); }` },
  brick: { tile: 1.28, metal: 0, normal: 0.42, surf: `void surf(vec2 uv, inout Surf s){
    vec2 g=vec2(5.,16.), p=uv*g; float row=floor(p.y); p.x+=mod(row,2.)*.5; vec2 id=vec2(mod(floor(p.x),g.x),row), f=fract(p); vec3 r=rnd3(id,uSeed);
    float n=tfbm(uv,24.,5,uSeed), e=min(min(f.x,1.-f.x)*2.9,min(f.y,1.-f.y)), m=ss(.06,.15,e+(.5-n)*.09);
    vec3 b=mix(srgb(154.,92.,72.),srgb(194.,132.,104.),r.x); b=mix(b,srgb(112.,74.,62.),step(.86,r.y)*.8); b=mix(b,srgb(196.,150.,118.),step(.88,r.z)*.55); b*=.70+.6*n; vec3 mo=srgb(156.,146.,130.)*(.70+.55*tfbm(uv,40.,3,uSeed+2.));
    float di=ss(.45,.8,tfbm(uv,3.,5,uSeed+7.)); s.albedo=mix(mix(mo,b,m),srgb(168.,150.,124.)*.8,di*.42); s.height=mix(.28+.12*n,.62+.16*r.z+.14*n,m); s.rough=.94; s.ao=mix(.55,1.,m); }` },
  // Old cast concrete: rain streaks, black algae, chips and hairline cracks.
  concrete: { tile: 3, metal: 0, normal: 0.9, surf: `void surf(vec2 uv, inout Surf s){
    float n=tfbm(uv,5.,7,uSeed), f=tnoise(uv,150.,uSeed+1.), st=tfbm(uv,vec2(26.,2.),5,uSeed+3.), bl=tfbm(uv,9.,6,uSeed+13.), c=ss(.985,1.,tridge(uv,4.,5,uSeed+8.)); vec3 q=tcell(uv,130.,1.,uSeed); float pt=ss(.24,.08,q.x)*step(.94,q.z);
    vec3 a=mix(srgb(164.,160.,150.),srgb(206.,201.,188.),n); a*=.88+.24*f; a=mix(a,srgb(100.,96.,86.),ss(.52,.78,st)*.5); a=mix(a,srgb(70.,68.,58.),ss(.60,.72,bl)*.5); a=mix(a,srgb(200.,186.,154.),ss(.60,.78,tfbm(uv,7.,4,uSeed+21.))*.35); a*=1.-c*.5; a*=1.-pt*.22;
    s.albedo=a; s.height=.6+.16*n+.05*f-c*.3-pt*.12; s.rough=.93-.08*n; s.ao=1.-c*.4-pt*.2; }` },
  // Lime-washed plaster, near white so the tint is the paint colour. Peels to grey render.
  plaster: { tile: 3.2, metal: 0, normal: 0.8, surf: `void surf(vec2 uv, inout Surf s){
    float n=tfbm(uv,4.,7,uSeed), f=tnoise(uv,110.,uSeed+1.), st=tfbm(uv,vec2(30.,2.),5,uSeed+3.), pe=tfbm(uv,6.,7,uSeed+12.), peel=ss(.60,.615,pe*.62+tfbm(uv,2.,3,uSeed+31.)*.40), cr=ss(.978,1.,tridge(uv,5.,5,uSeed+8.));
    vec3 a=vec3(.82)*(.84+.26*n)*(.95+.1*f); a=mix(a,vec3(.34,.31,.26),ss(.54,.84,st)*.60); a=mix(a,vec3(.42,.38,.32)*(.7+.5*f),peel*.9); a*=1.-cr*.45; s.albedo=a; s.height=.6+.08*n+.03*f-peel*.14-cr*.25; s.rough=.92; s.ao=1.-cr*.3-peel*.12; }` },
  // Lime wash that somebody repaints every year: soft streaks and brush marks only.
  wash: { tile: 3.6, metal: 0, normal: 0.6, surf: `void surf(vec2 uv, inout Surf s){
    float n=tfbm(uv,3.,6,uSeed), f=tnoise(uv,120.,uSeed+1.), st=tfbm(uv,vec2(26.,2.),5,uSeed+3.), br=tfbm(uv,vec2(9.,60.),3,uSeed+6.), cr=ss(.988,1.,tridge(uv,4.,5,uSeed+8.));
    vec3 a=vec3(.86)*(.90+.14*n)*(.96+.06*f)*(.95+.08*br); a=mix(a,vec3(.44,.43,.36),ss(.58,.88,st)*.38); a*=1.-cr*.25; s.albedo=a; s.height=.6+.07*n+.05*br+.03*f-cr*.15; s.rough=.9; s.ao=1.-cr*.2; }` },
  mud: { tile: 2.4, metal: 0, normal: 0.7, surf: `void surf(vec2 uv, inout Surf s){
    float n=tfbm(uv,5.,6,uSeed), sm=tfbm(uv,vec2(5.,24.),4,uSeed+2.), f=tnoise(uv,120.,uSeed+5.), c=ss(.955,1.,tridge(uv,6.,4,uSeed+8.)); vec3 a=mix(srgb(146.,124.,98.),srgb(192.,170.,138.),n*.55+sm*.45); a*=.9+.2*f; a*=1.-c*.45; s.albedo=a; s.height=.5+.22*n+.2*sm-c*.4; s.rough=.97; s.ao=1.-c*.45; }` },
  // Sawn timber, grain along V.
  beam: { tile: 1.2, metal: 0, normal: 0.7, surf: `void surf(vec2 uv, inout Surf s){
    float g=tfbm(uv,vec2(46.,2.),5,uSeed), k=tnoise(uv,vec2(5.,3.),uSeed+4.), cr=ss(.94,1.,tridge(vec2(uv.x,uv.y),24.,2,uSeed+7.))*ss(.5,.6,k); vec3 a=mix(srgb(138.,112.,84.),srgb(206.,180.,144.),g); a=mix(a,vec3(dot(a,vec3(.33)))*1.08,.30); a*=.80+.40*k; a*=1.-cr*.5; s.albedo=a; s.height=.6+.25*g-cr*.3; s.rough=.87; s.ao=1.-cr*.4; }` },
  plank: { tile: 1.2, metal: 0, normal: 0.42, surf: `void surf(vec2 uv, inout Surf s){
    float b=floor(uv.x*7.), r=rnd(vec2(b,0.),uSeed), r2=rnd(vec2(b,3.),uSeed), e=abs(fract(uv.x*7.)-.5)*2., g=tfbm(uv+vec2(0.,r),vec2(48.,2.),5,uSeed+floor(r*9.)), k=tnoise(uv,vec2(6.,3.),uSeed+4.); vec3 a=mix(srgb(96.,74.,54.),srgb(162.,132.,98.),g)*(.72+.55*r2); a=mix(a,vec3(dot(a,vec3(.33)))*1.05,.38); float gap=ss(.92,.985,e);
    vec2 nl=vec2((fract(uv.x*7.)-.5)*1.5,(fract(uv.y*2.)-.5)*6.); a=mix(a,srgb(70.,54.,44.),ss(.12,.07,length(nl))*.8); s.albedo=a*(1.-gap*.8)*(.86+.28*k); s.height=.6+.2*g-gap*.6; s.rough=.87; s.ao=1.-gap*.6; }` },
  // Bamboo culm along V, a node every 35 cm.
  bamboo: { tile: 0.5, tileY: 1.4, metal: 0, normal: 0.6, surf: `void surf(vec2 uv, inout Surf s){
    float y=uv.y*4., f=fract(y), node=ss(.045,.0,min(f,1.-f)), g=tfbm(uv,vec2(30.,3.),4,uSeed), b=tnoise(uv,vec2(3.,4.),uSeed+2.); vec3 a=mix(srgb(150.,130.,86.),srgb(202.,182.,130.),g*.7+b*.4); a=mix(a,srgb(108.,90.,62.),node*.75+ss(.6,.9,b)*.4); a=mix(a,srgb(142.,144.,92.),ss(.55,.8,tnoise(uv,vec2(2.,3.),uSeed+8.))*.35); s.albedo=a; s.height=.4+node*.5+.06*g; s.rough=.6; s.ao=1.-.3*ss(.09,.04,min(f,1.-f))*(1.-node); }` },
  // Woven cloth, near white for tinting, with soft creases.
  cloth: { tile: 1.1, metal: 0, normal: 0.8, surf: `void surf(vec2 uv, inout Surf s){ float a=sin(uv.x*1005.)*.5+.5, n=tfbm(uv,vec2(7.,3.),5,uSeed), r=tridge(uv,4.,3,uSeed+2.); s.albedo=vec3(.86)*(.90+.10*a)*(.84+.30*n); s.height=.4+.35*n+.2*r; s.rough=.96; s.ao=.8+.2*r; }` },
  // Plastic sheet and woven fertiliser sacks, near white.
  tarp: { tile: 2, metal: 0, normal: 0.9, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,4.,5,uSeed), r=tridge(uv,5.,4,uSeed+2.), d=ss(.52,.8,tfbm(uv,6.,5,uSeed+9.)); float w=max(sin(uv.x*1256.6),sin(uv.y*1256.6))*.5+.5; s.albedo=vec3(.84)*(.80+.28*n)*(.93+.07*w)*(.82+.24*r); s.albedo=mix(s.albedo,vec3(.46,.39,.29),d*.38); s.height=.55*r+.04*w; s.rough=.50+.3*d; s.ao=.7+.3*r; }` },
  // Old gloss paint on wood or steel, near white: chips, scratches, grime.
  paint: { tile: 1.4, metal: 0, normal: 0.35, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,5.,6,uSeed), ch=tfbm(uv,16.,5,uSeed+14.), sc=ss(.986,1.,tridge(uv,9.,3,uSeed+4.)), d=ss(.45,.8,tfbm(uv,vec2(9.,3.),5,uSeed+6.)), c=ss(.665,.69,ch*.75+n*.25); s.albedo=mix(vec3(.88)*(.9+.2*n),vec3(.46,.39,.30),d*.42); s.albedo=mix(s.albedo,vec3(.26,.17,.12),c*.85); s.albedo*=1.-sc*.25; s.height=.5+.05*n-sc*.2-c*.25; s.rough=mix(.36,.72,d)+sc*.2+c*.2; s.ao=1.-c*.15; }` },
  rust: { tile: 1, metal: 0.15, normal: 0.8, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,6.,6,uSeed), f=tnoise(uv,90.,uSeed+1.); s.albedo=mix(srgb(78.,52.,42.),srgb(150.,96.,60.),n)*(.75+.5*f); s.height=n*.6+f*.2; s.rough=.93; }` },
  // Plain matte or slightly glossy things: plastic, clay, rubber, paint far away.
  smooth: { tile: 1, metal: 0, normal: 0.15, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,5.,5,uSeed), f=tnoise(uv,70.,uSeed+1.); s.albedo=vec3(.90)*(.86+.2*n)*(.96+.08*f); s.height=.5+.1*n; s.rough=.58+.2*n; }` },
  metal: { tile: 0.8, metal: 0.85, normal: 0.2, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,6.,5,uSeed), sc=tfbm(uv,vec2(3.,80.),3,uSeed+2.), d=ss(.58,.8,tfbm(uv,7.,5,uSeed+4.)); s.albedo=mix(vec3(.55,.56,.57)*(.85+.3*sc),srgb(128.,96.,66.),d*.6); s.height=.5+.1*sc; s.rough=mix(.34+.18*n,.9,d); }` },
  // Dried cow dung and compost spread to dry: dark crumbs.
  dung: { tile: 1.6, metal: 0, normal: 0.8, surf: `void surf(vec2 uv, inout Surf s){ vec3 a=tcell(uv,26.,1.,uSeed), b=tcell(uv,58.,1.,uSeed+3.); float n=tfbm(uv,6.,5,uSeed+6.), h=max((1.-a.x*1.25)*(.5+.5*a.z),(1.-b.x*1.3)*.62*(.5+.5*b.z)); vec3 c=mix(srgb(70.,48.,32.),srgb(140.,104.,70.),a.z*.6+n*.5); c=mix(c,srgb(168.,138.,92.),step(.93,b.z)*.7); s.albedo=c*(.32+.95*sat(h)); s.height=sat(h); s.rough=.98; s.ao=.35+.65*sat(h*1.4); }` },
  // River sand heap: V runs down the slope, so rain has cut runnels along it.
  sand: { tile: 3, metal: 0, normal: 1.0, surf: `void surf(vec2 uv, inout Surf s){ float n=tfbm(uv,5.,6,uSeed), f=tnoise(uv,130.,uSeed+1.), ru=tfbm(uv+vec2(tnoise(uv,vec2(9.,7.),uSeed+30.)*.03,0.),vec2(34.,3.),4,uSeed+3.), r2=tfbm(uv,vec2(70.,6.),3,uSeed+7.), cut=ss(.48,.74,ru*.62+r2*.28+n*.14), sl=ss(.60,.75,tfbm(uv,vec2(12.,5.),5,uSeed+9.)); vec3 c=mix(srgb(156.,149.,137.),srgb(188.,181.,167.),n); c*=.88+.24*f; c=mix(c,srgb(122.,113.,101.),cut*.42); c=mix(c,srgb(194.,186.,170.),sl*.35); s.albedo=c; s.height=.55+.2*n+.05*f-cut*.26; s.rough=.98; s.ao=1.-cut*.28; }` },
  // Broken brick (khoa) heaps.
  chips: { tile: 0.95, metal: 0, normal: 0.55, surf: `void surf(vec2 uv, inout Surf s){ vec3 a=tcell(uv,13.,1.,uSeed), b=tcell(uv,27.,1.,uSeed+3.); float ea=ss(.0,.16,a.y-a.x), eb=ss(.0,.2,b.y-b.x), n=tfbm(uv,20.,4,uSeed+6.); float big=step(.3,a.z); vec3 r=rnd3(vec2(floor((big>.5?a.z:b.z)*997.),2.),uSeed); vec3 c=mix(srgb(168.,112.,92.),srgb(212.,170.,148.),r.x); c=mix(c,srgb(132.,88.,76.),step(.8,r.y)*.6); c=mix(c,srgb(206.,190.,170.),ss(.4,.8,n)*.35); float e=big>.5?ea:eb; s.albedo=c*(.6+.6*n)*(.25+.75*e); s.height=(big>.5?.5+.4*a.z-.3*a.x:.2+.35*b.z)*e+.08*n; s.rough=.96; s.ao=.35+.65*e; }` },
  // Neat stack of bricks seen from the side: ends and long faces, open joints.
  stack: { tile: 1.25, metal: 0, normal: 0.5, surf: `void surf(vec2 uv, inout Surf s){ vec2 g=vec2(10.,16.), p=uv*g; p.x=mod(p.x+(rnd3(vec2(floor(p.y),3.),uSeed).x-.5)*.34+10.,10.); vec2 id=floor(p), f=fract(p); vec3 r=rnd3(id,uSeed); f+=(r.xy-.5)*vec2(.10,.13); float n=tfbm(uv,22.,5,uSeed), e=min(min(f.x,1.-f.x)*1.55,min(f.y,1.-f.y)), m=ss(.005,.085,e+(.5-n)*.05); vec3 b=mix(srgb(206.,170.,142.),srgb(228.,204.,182.),r.x); b=mix(b,srgb(182.,122.,96.),step(.86,r.z)*.7); b*=.70+.55*n; s.albedo=b*(.86+.28*r.y)*mix(.26,1.,m); s.height=m*(.45+.5*r.y)+.1*n; s.rough=.95; s.ao=mix(.35,1.,m); }` },
  grain: { tile: 0.9, metal: 0, normal: 0.5, surf: `void surf(vec2 uv, inout Surf s){ vec3 a=tcell(uv,vec2(90.,60.),1.,uSeed); float n=tfbm(uv,4.,4,uSeed+2.), rk=sin(uv.x*37.7+n*11.+tnoise(uv,vec2(6.,9.),uSeed+8.)*4.)*.5+.5; vec3 c=mix(srgb(176.,136.,72.),srgb(226.,190.,120.),a.z); s.albedo=c*(.55+.55*sat(1.-a.x))*(.9+.12*rk); s.height=.3*sat(1.-a.x)+.28*rk; s.rough=.9; s.ao=.7+.3*rk; }` },
  // Fallen bamboo leaves on roofs and yards. Height is used as the mask.
  litter: { tile: 1.6, metal: 0, normal: 0.5, surf: `void surf(vec2 uv, inout Surf s){ float h=0.; vec3 c=srgb(120.,98.,66.); for(int i=0;i<4;i++){ float fi=float(i); vec2 q=i%2==0?uv:uv.yx; vec3 a=tcell(q+vec2(0.,tnoise(q,5.,fi)*.02),vec2(16.+fi*3.,58.+fi*9.),1.,uSeed+fi*5.); float l=ss(.42,.18,a.x)*(.45+.55*a.z); if(l>h){ h=l; c=mix(srgb(122.,96.,62.),srgb(196.,166.,118.),fract(a.z*7.)); } } s.albedo=c*(.45+.6*h); s.height=h; s.rough=.95; s.ao=.6+.4*h; }` },
  // Concrete slope blocks on river banks and bridge abutments.
  blocks: { tile: 2.4, metal: 0, normal: 0.6, surf: `void surf(vec2 uv, inout Surf s){ vec2 p=uv*6., id=floor(p), f=fract(p); vec3 r=rnd3(id,uSeed); float n=tfbm(uv,8.,6,uSeed), e=min(min(f.x,1.-f.x),min(f.y,1.-f.y)), m=ss(.02,.06,e+(.5-n)*.03); vec3 c=mix(srgb(150.,146.,134.),srgb(186.,180.,164.),r.x)*(.75+.45*n); c=mix(c,srgb(96.,102.,66.),ss(.55,.75,tfbm(uv,5.,5,uSeed+4.))*.6); s.albedo=mix(srgb(74.,70.,46.)*(.6+.6*n),c,m); s.height=m*(.7+.2*r.y)+.1*n; s.rough=.95; s.ao=mix(.4,1.,m); }` },
};
export const LAYER = {}; // name -> index into the array
Object.keys(SURFACES).forEach((k, i) => { LAYER[k] = i; });
// Special layers: the painted atlas, and lamps/lit windows.
LAYER.atlas = 40; LAYER.glow = 41;
// Layers of the cut-out array.
export const CUT = { straw: 0, card: 1, leaf: 2, crumbs: 3, atlas: 40, wave: 42, cloth: 43 };

// ------------------------------------------------------------------ straw and leaves
// Straw is painted strand by strand: thousands of real strokes with their own
// shadow and shine look far more like straw than any noise does.

function strands(rng, size, count, { len, wid, angle, spread, bend, tones, wrap = true, area = null, shade = true }) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const x = area ? area.x + (rng() - 0.5) * area.w : rng() * size, y = area ? area.y + (rng() - 0.5) * area.h : rng() * size;
    const a = angle + rng.gauss() * spread, l = size * rng.range(len[0], len[1]), k = rng.gauss() * bend * l;
    list.push({ x, y, dx: Math.cos(a) * l * 0.5, dy: Math.sin(a) * l * 0.5, k, a, w: size * rng.range(wid[0], wid[1]), tone: rng.pick(tones), v: rng.range(0.78, 1.12), wrap, shade });
  }
  return list;
}
function strokeAt(g, s, ox, oy) {
  const nx = -Math.sin(s.a) * s.k, ny = Math.cos(s.a) * s.k;
  g.beginPath(); g.moveTo(s.x - s.dx + ox, s.y - s.dy + oy); g.quadraticCurveTo(s.x + nx + ox, s.y + ny + oy, s.x + s.dx + ox, s.y + s.dy + oy); g.stroke();
}
function eachWrap(s, size, fn) {
  if (!s.wrap) { fn(0, 0); return; }
  const rx = Math.abs(s.dx) + Math.abs(s.k) + s.w * 2, ry = Math.abs(s.dy) + Math.abs(s.k) + s.w * 2;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const cx = s.x + i * size, cy = s.y + j * size;
    if (cx + rx > 0 && cx - rx < size && cy + ry > 0 && cy - ry < size) fn(i * size, j * size);
  }
}
const shadeCss = (c, k) => `rgb(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0})`;

/** Paints strands on a colour canvas and a height canvas together. */
function paintStrands(C, Hh, list) {
  const g = C.getContext('2d'), h = Hh.getContext('2d'), size = C.width, n = list.length;
  g.lineCap = h.lineCap = 'butt';
  list.forEach((s, i) => {
    const up = 0.25 + 0.7 * (i / n), t = s.tone, k = s.v * (0.72 + 0.34 * (i / n));
    eachWrap(s, size, (ox, oy) => {
      g.globalAlpha = 1; if (s.shade) { g.globalAlpha = 0.5; g.strokeStyle = '#2b1c0c'; g.lineWidth = s.w * 1.9; strokeAt(g, s, ox + s.w * 0.45, oy + s.w * 0.6); g.globalAlpha = 1; }
      if (s.fade) g.globalAlpha = s.fade;
      g.strokeStyle = shadeCss(t, k * 0.72); g.lineWidth = s.w; strokeAt(g, s, ox, oy);
      g.strokeStyle = shadeCss(t, k * 1.06); g.lineWidth = s.w * 0.52; strokeAt(g, s, ox - s.w * 0.12, oy - s.w * 0.14);
      const lv = (up * 255) | 0;
      h.strokeStyle = `rgb(${lv * 0.62 | 0},0,0)`; h.lineWidth = s.w; strokeAt(h, s, ox, oy);
      h.strokeStyle = `rgb(${lv},0,0)`; h.lineWidth = s.w * 0.45; strokeAt(h, s, ox, oy);
    });
  });
}

const STRAW = [[232, 212, 164], [220, 196, 144], [204, 176, 122], [242, 228, 190], [186, 154, 106], [162, 130, 88], [212, 204, 150]];

/** Builds the cut-out texture array: straw mat, straw cards, leaves, crumbs. */
function paintCutArray(ctx, rngBase) {
  const S = Math.max(256, Math.round(1024 * ctx.q.texScale)), layers = 4, n = S * S;
  const A = new Uint8Array(n * 4 * layers), D = new Uint8Array(n * 4 * layers);
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d', { willReadFrequently: true }); return c; };
  const C = mk(), Hh = mk();
  const clear = (bg) => { const g = C.getContext('2d'), h = Hh.getContext('2d'); g.globalAlpha = 1; g.clearRect(0, 0, S, S); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, S, S); } h.fillStyle = '#000'; h.fillRect(0, 0, S, S); };
  const store = (layer, { useAlpha, bump, rough, bleed }) => {
    const c = C.getContext('2d').getImageData(0, 0, S, S).data, h = Hh.getContext('2d').getImageData(0, 0, S, S).data, o = layer * n * 4;
    if (!useAlpha) { // spread the heights evenly, so a cut threshold of 0.7 leaves 30 % of the straw
      const hist = new Uint32Array(256), map = new Uint8Array(256); for (let i = 0; i < n * 4; i += 4) hist[h[i]]++;
      let sum = 0; for (let i = 0; i < 256; i++) { map[i] = (sum + hist[i] * 0.5) / n * 255; sum += hist[i]; }
      for (let i = 0; i < n * 4; i += 4) h[i] = map[h[i]];
    }
    // Average colour, used behind transparent pixels so edges never go dark when blurred.
    let ar = 0, ag = 0, ab = 0, m = 0;
    for (let i = 0; i < n * 4; i += 64) if (c[i + 3] > 200) { ar += c[i]; ag += c[i + 1]; ab += c[i + 2]; m++; }
    if (m) { ar /= m; ag /= m; ab /= m; }
    for (let y = 0; y < S; y++) {
      const yu = ((y + 1) % S) * S, yd = ((y - 1 + S) % S) * S;
      for (let x = 0; x < S; x++) {
        const i = y * S + x, p = i * 4, q = o + p, a = c[p + 3];
        if (bleed && a < 250) { const k = a / 255; A[q] = c[p] * k + ar * (1 - k); A[q + 1] = c[p + 1] * k + ag * (1 - k); A[q + 2] = c[p + 2] * k + ab * (1 - k); } else { A[q] = c[p]; A[q + 1] = c[p + 1]; A[q + 2] = c[p + 2]; }
        A[q + 3] = useAlpha ? a : h[p];
        const xr = (x + 1) % S, xl = (x - 1 + S) % S, hx = (h[(y * S + xr) * 4] - h[(y * S + xl) * 4]) / 255, hy = (h[(yu + x) * 4] - h[(yd + x) * 4]) / 255;
        const nx = -hx * bump, ny = -hy * bump, l = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        D[q] = (nx * l * 0.5 + 0.5) * 255; D[q + 1] = (ny * l * 0.5 + 0.5) * 255; D[q + 2] = rough * 255; D[q + 3] = 125 + h[p] * 0.5;
      }
    }
  };
  const rng = rngBase, px = 1 / 1024;
  // 0: dense mat. Strands run along U, combed but tangled.
  clear('#56401f');
  paintStrands(C, Hh, [
    ...strands(rng, S, 900, { len: [0.2, 0.45], wid: [3 * px, 5.5 * px], angle: 0, spread: 0.5, bend: 0.08, tones: STRAW.slice(3).concat([[120, 90, 52]]) }),
    ...strands(rng, S, 1500, { len: [0.25, 0.55], wid: [2.6 * px, 5 * px], angle: 0, spread: 0.24, bend: 0.06, tones: STRAW }),
    ...strands(rng, S, 420, { len: [0.2, 0.4], wid: [2.4 * px, 4.4 * px], angle: 0, spread: 0.6, bend: 0.1, tones: STRAW.slice(0, 4) }),
  ]);
  store(0, { useAlpha: false, bump: 1.5, rough: 0.82 });
  // 1: a card of straw with see-through edges. Four different tufts, one per quarter.
  clear(null);
  for (let k = 0; k < 4; k++) {
    const q = S / 2, cx = (k % 2) * q + q / 2, cy = (k >> 1) * q + q / 2, thin = k === 3;
    const list = [
      ...strands(rng, S, thin ? 5 : 26, { len: [0.26, 0.4], wid: [2.6 * px, 4.6 * px], angle: 0, spread: 0.16, bend: 0.06, tones: STRAW, wrap: false, area: { x: cx, y: cy, w: q * 0.18, h: q * (thin ? 0.7 : 0.62) }, shade: false }),
      ...strands(rng, S, thin ? 5 : 16, { len: [0.12, 0.26], wid: [2.4 * px, 4.2 * px], angle: 0, spread: thin ? 0.9 : 0.55, bend: 0.1, tones: STRAW, wrap: false, area: { x: cx, y: cy, w: q * 0.4, h: q * 0.6 }, shade: false }),
    ];
    paintStrands(C, Hh, list.filter((s) => Math.abs(s.x - cx) + Math.abs(s.dx) < q * 0.49 && Math.abs(s.y - cy) + Math.abs(s.dy) + Math.abs(s.k) < q * 0.49));
  }
  store(1, { useAlpha: true, bump: 1.2, rough: 0.82, bleed: true });
  // 2: climbing bean and gourd leaves.
  clear(null);
  {
    const g = C.getContext('2d'), h = Hh.getContext('2d');
    const leaf = (c, x, y, r, a, fill, vein) => {
      c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, r * 0.35);
      c.bezierCurveTo(r * 0.9, r * 0.75, r * 1.1, -r * 0.2, r * 0.42, -r * 0.5); c.quadraticCurveTo(r * 0.2, -r * 0.7, 0, -r); c.quadraticCurveTo(-r * 0.2, -r * 0.7, -r * 0.42, -r * 0.5); c.bezierCurveTo(-r * 1.1, -r * 0.2, -r * 0.9, r * 0.75, 0, r * 0.35);
      c.fillStyle = fill; c.fill(); if (vein) { c.strokeStyle = vein; c.lineWidth = Math.max(1, r * 0.045); c.beginPath(); c.moveTo(0, r * 0.35); c.lineTo(0, -r * 0.9); for (const k of [-1, 1]) { c.moveTo(0, r * 0.2); c.quadraticCurveTo(k * r * 0.4, 0, k * r * 0.62, -r * 0.25); c.moveTo(0, r * 0.1); c.quadraticCurveTo(k * r * 0.3, -r * 0.25, k * r * 0.36, -r * 0.5); } c.stroke(); }
      c.restore();
    };
    const N = 300;
    for (let i = 0; i < N; i++) {
      const t = i / N, a = rng() * TAU, d = Math.sqrt(rng()) * (0.43 - 0.05 * t) * S, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, r = S * rng.range(0.032, 0.058), ro = rng() * TAU, b = 0.42 + 0.62 * t, y1 = rng() < 0.12 ? 1.35 : 1;
      leaf(g, x + r * 0.12, y + r * 0.18, r * 1.04, ro, 'rgba(18,28,10,.55)');
      leaf(g, x, y, r, ro, `rgb(${(92 * b * y1) | 0},${(128 * b) | 0},${(50 * b) | 0})`, `rgba(${(168 * b) | 0},${(190 * b) | 0},${(110 * b) | 0},.75)`);
      const lv = (70 + 180 * t) | 0; leaf(h, x, y, r, ro, `rgb(${lv},0,0)`);
    }
  }
  store(2, { useAlpha: true, bump: 1.0, rough: 0.6, bleed: true });
  // 3: trampled chaff: short broken bits lying on sand and concrete.
  clear(null);
  { const bits = strands(rng, S, 1700, { len: [0.01, 0.06], wid: [1.8 * px, 3.6 * px], angle: 0, spread: 0.9, bend: 0.05, tones: [[214, 188, 138], [192, 160, 110], [232, 212, 168], [168, 134, 92], [146, 112, 76]], shade: false }); bits.forEach((s) => { s.fade = 0.25 + 0.75 * rng(); }); paintStrands(C, Hh, bits.sort((a, b) => a.fade - b.fade)); }
  store(3, { useAlpha: true, bump: 0.8, rough: 0.9, bleed: true });
  C.width = Hh.width = 1;
  const tex = (data) => { const t = new THREE.DataArrayTexture(data, S, S, layers); Object.assign(t, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: ctx.q.aniso, needsUpdate: true }); return t; };
  ctx.baker.bytes += n * 5.33 * 2 * layers;
  return { albedo: tex(A), detail: tex(D) };
}

// ------------------------------------------------------------------ materials
const NOISE = /* glsl */`
float rH(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*37.); }
float rN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(rH(i),rH(i+vec2(1.,0.)),f.x),mix(rH(i+vec2(0.,1.)),rH(i+vec2(1.,1.)),f.x),f.y); }
`;
const glf = (v) => (Number.isInteger(v) ? `${v}.` : String(v));

export function createRuralMaterials(ctx, atlas, rng) {
  const names = Object.keys(SURFACES), q = ctx.q;
  const hardTex = ctx.baker.bakeArray({ size: 512, layers: names.map((k, i) => ({ surf: SURFACES[k].surf, normal: SURFACES[k].normal, seed: i * 5 + 3 })) });
  const cutTex = paintCutArray(ctx, rng);
  const pars = `
    uniform highp sampler2DArray tA, tD; uniform sampler2D tAtlas; flat varying float vLay; varying vec4 vPar; varying vec3 vTint; varying vec2 vRuv; varying vec3 vWP; ${NOISE}
    vec3 rNrm=vec3(0.,0.,1.); float rRough=.8, rAo=1., rMet=0., rGlow=0.;`;
  const vert = (s) => {
    ctx.atm.patch(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aC; attribute vec4 aD; flat varying float vLay; varying vec4 vPar; varying vec3 vTint; varying vec2 vRuv; varying vec3 vWP; uniform float uTime;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLay=aD.x; vPar=vec4(aD.y/255.,aD.w*.02,aC.a,0.); vTint=aC.rgb*aC.rgb; vRuv=uv; vWP=position;
      if(aD.z>0.){ float ph=position.x*.7+position.z*.9, g=.55+.45*sin(uTime*.37+ph*.08); transformed+=vec3(sin(uTime*1.9+ph)+.5*sin(uTime*4.3+ph*2.1), .25*sin(uTime*3.1+ph*1.7), cos(uTime*1.6+ph*1.2)+.4*sin(uTime*5.1+ph*2.7))*(aD.z/255.)*.17*g; }`);
  };
  const lit = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rRough,.06,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=rMet;')
      .replace('#include <normal_fragment_maps>', `{ vec3 p0=dFdx(-vViewPosition), p1=dFdy(-vViewPosition); vec2 s0=dFdx(vRuv), s1=dFdy(vRuv); vec3 N=normal, a=cross(p1,N), b=cross(N,p0); vec3 T=a*s0.x+b*s1.x, B=a*s0.y+b*s1.y; float dd=max(dot(T,T),dot(B,B)); if(dd>0.) { float k=inversesqrt(dd); normal=normalize(T*k*rNrm.x+B*k*rNrm.y+N*rNrm.z); } }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=rAo*vPar.z; reflectedLight.indirectSpecular*=rAo*vPar.z; reflectedLight.directDiffuse*=mix(1.,rAo*vPar.z,.55);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vTint*rGlow;');
  };

  const hard = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  hard.name = 'rural';
  const LIT = LAYER.litter;
  hard.onBeforeCompile = (s) => {
    vert(s); lit(s);
    s.uniforms.tA = { value: hardTex.albedo }; s.uniforms.tD = { value: hardTex.detail }; s.uniforms.tAtlas = { value: atlas.texture };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${pars}
      const vec2 REP[${names.length}]=vec2[${names.length}](${names.map((k) => `vec2(${glf(+(1 / SURFACES[k].tile).toFixed(5))},${glf(+(1 / (SURFACES[k].tileY || SURFACES[k].tile)).toFixed(5))})`).join(',')});
      const float MET[${names.length}]=float[${names.length}](${names.map((k) => glf(SURFACES[k].metal)).join(',')});`)
      .replace('#include <map_fragment>', `
      int L=int(vLay+.5); vec3 rc; float mac=rN(vec2(vWP.x*.31+vWP.y*.23,vWP.z*.31-vWP.y*.19)), mic=rN(vec2(vWP.x*2.1+vWP.y*1.7,vWP.z*2.1-vWP.y*1.3));
      if(L==${LAYER.atlas}){ vec4 t=texture2D(tAtlas,vRuv); rc=t.rgb; rRough=.70; }
      else if(L==${LAYER.glow}){ rc=vec3(.35); rGlow=.03+uNight*3.4; rRough=.5; }
      else { vec3 u=vec3(vRuv*REP[L],float(L)); vec4 A=texture(tA,u), D=texture(tD,u); rc=A.rgb*A.rgb; rNrm.xy=D.rg*2.-1.; rNrm.z=sqrt(max(.05,1.-dot(rNrm.xy,rNrm.xy))); rRough=D.b; rAo=D.a; rMet=MET[L]*(1.-smoothstep(.55,.85,rRough)); }
      rc*=vTint;
      if(vPar.x>.01){ vec4 T=texture(tA,vec3(vRuv.yx*.55,float(${LIT}))); float k=smoothstep(.0,.10,T.a*.34+mac*.72+mic*.14-1.06+vPar.x*.62); rc=mix(rc,T.rgb*T.rgb*1.15,k); rNrm=normalize(mix(rNrm,vec3(0.,0.,1.),k)); rRough=mix(rRough,.95,k); rMet*=1.-k; rAo=mix(rAo,.6+.4*T.a,k); }
      float gh=vPar.y; if(gh<2.){ float sp=smoothstep(.85,.0,gh+(mic-.5)*.55+(mac-.5)*.5); rc=mix(rc,rc*.45+vec3(.190,.142,.086)*(.7+.5*mic),sp*.62); rRough=mix(rRough,.95,sp); rMet*=1.-sp; }
      rc*=.80+.36*mac; diffuseColor.rgb*=rc;`);
  };
  hard.customProgramCacheKey = () => 'ruralHard';

  // Cut-outs. aD.y holds the threshold: straw height above it survives, so a
  // threshold rising towards the edge of a mat leaves single stalks sticking out.
  const a2c = q.msaa > 0;
  const cut = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: a2c });
  cut.name = 'ruralCut';
  cut.onBeforeCompile = (s) => {
    vert(s); lit(s);
    s.uniforms.tA = { value: cutTex.albedo }; s.uniforms.tD = { value: cutTex.detail }; s.uniforms.tAtlas = { value: atlas.texture };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${pars}\nfloat rBack=0.;`)
      .replace('#include <map_fragment>', `
      int L=int(vLay+.5); vec3 rc; float cov=1., mac=rN(vWP.xz*.37+vWP.y*.2), mic=rN(vWP.xz*2.3+vWP.y);
      vec2 gx=dFdx(vRuv), gy=dFdy(vRuv); float lod=clamp(.5*log2(max(dot(gx,gx),dot(gy,gy))*1048576.+1e-9)/4.5,0.,1.);
      if(L==${CUT.atlas}){ vec4 t=texture2D(tAtlas,vRuv); rc=t.rgb; cov=(vPar.x>.9&&!gl_FrontFacing)?0.:t.a; rRough=.8; cov=${a2c ? 'clamp((cov-.45)/max(fwidth(cov),.02)+.5,0.,1.)' : 'step(.45,cov)'}; }
      else if(L==${CUT.wave}){ rc=vec3(.42,.41,.39)*(.6+.4*sin(vRuv.x*78.54)); float e=vRuv.y-(.5+.42*sin(vRuv.x*78.54)); cov=mix(${a2c ? 'clamp(e/max(fwidth(e),.02)+.5,0.,1.)' : 'step(0.,e)'},.75,lod); rRough=.7; }
      else { vec3 u=vec3(vRuv,float(L)); vec4 A=texture(tA,u), D=texture(tD,u); rc=A.rgb*A.rgb; rNrm.xy=(D.rg*2.-1.); rNrm.z=sqrt(max(.05,1.-dot(rNrm.xy,rNrm.xy))); rRough=D.b; rAo=D.a; float th=vPar.x; if(L!=${CUT.leaf}) rc=mix(vec3(dot(rc,vec3(.38,.46,.16))),rc,L==${CUT.straw}?.74:.62)*(L==${CUT.straw}?1.4:1.75); if(L==${CUT.leaf}) th*=mix(1.,.55,lod); float e;
        if(L==${CUT.straw}) { th*=mix(1.,.62,smoothstep(.3,1.,lod)); float cl=rN(vWP.xz*2.7+vWP.y)*.55+rN(vWP.xz*6.9-vWP.y*2.)*.45, fr=rN(vRuv*vec2(1.9,24.))*.6+rN(vRuv*vec2(3.1,61.))*.4; rc*=.62+.76*cl; rAo*=.72+.5*cl; e=th>.995?-1.:A.a-th+(fr-.5)*.8*smoothstep(.004,.35,vPar.x)*(1.-th*.7); }
        else e=A.a-th; cov=th<.004?1.:${a2c ? 'clamp(e/max(fwidth(e),.04)+.5,0.,1.)' : 'step(0.,e)'}; rBack=L==${CUT.leaf}?.55:.22; }
      if(cov<.02) discard;
      diffuseColor.a=cov; rc*=vTint*(.78+.42*mac); diffuseColor.rgb*=rc;`)
      // Straw and leaves are lit the same from both sides, and glow a little against the sun.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if(L<=3){ normal*=faceDirection; }')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n if(rBack>0.){ float b=max(0.,dot(normalize((viewMatrix*vec4(uSunDir,0.)).xyz),-normalize(vViewPosition))); reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*rBack*(.18+.5*b*b)*(1.-uNight*.9); }');
    if (a2c) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a=diffuseColor.a;');
  };
  cut.customProgramCacheKey = () => 'ruralCut';
  return { hard, cut };
}

// ------------------------------------------------------------------ colours
const _c = new THREE.Color(), cssCache = new Map();
/** Tint for a builder call: css colour (optionally brightened by k) as square-root linear bytes. */
export function tint(css, k = 1) {
  if (typeof css !== 'string') return css;
  let t = cssCache.get(css);
  if (!t) { _c.set(css); t = [Math.sqrt(_c.r) * 255, Math.sqrt(_c.g) * 255, Math.sqrt(_c.b) * 255]; cssCache.set(css, t); }
  if (k === 1) return t;
  const s = Math.sqrt(k);
  return [Math.min(255, t[0] * s), Math.min(255, t[1] * s), Math.min(255, t[2] * s)];
}
const WHITE = [255, 255, 255];

// ------------------------------------------------------------------ builder
/**
 * Collects shapes into one geometry. Positions are given in the current frame
 * (push/pop). UVs are metres except on the atlas layer. State that applies to
 * the following shapes: gy (ground height, for mud splashes), sh (baked
 * shade), par (litter on solids, cut threshold on cut-outs), sway (wind).
 */
export class Builder {
  constructor(cap = 1500) {
    this.cap = cap; this.n = 0; this.icap = cap * 2; this.ni = 0;
    this.P = new Float32Array(cap * 3); this.N = new Int8Array(cap * 4); this.U = new Float32Array(cap * 2); this.C = new Uint8Array(cap * 4); this.D = new Uint8Array(cap * 4); this.I = new Uint32Array(this.icap);
    this.m = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; // three column vectors, then the origin
    this.stack = []; this.gy = -1e4; this.sh = 1; this.par = 0; this.sway = 0; this.uk = 0; this.geo = null; this.base = 0;
  }
  _grow() {
    const g = (a, k) => { const b = new a.constructor(this.cap * k); b.set(a); return b; };
    this.cap *= 2; this.P = g(this.P, 3); this.N = g(this.N, 4); this.U = g(this.U, 2); this.C = g(this.C, 4); this.D = g(this.D, 4);
  }
  _growI() { this.icap *= 2; const b = new Uint32Array(this.icap); b.set(this.I); this.I = b; }
  /** Enter a local frame: position, then rotation (Y, then X, then Z). */
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    const m = this.m, cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz);
    // R = Ry * Rx * Rz, columns.
    const a0 = cy * cz + sy * sx * sz, a1 = cx * sz, a2 = -sy * cz + cy * sx * sz, b0 = -cy * sz + sy * sx * cz, b1 = cx * cz, b2 = sy * sz + cy * sx * cz, c0 = sy * cx, c1 = -sx, c2 = cy * cx;
    const f = (u, v, w, k) => (m[k] * u + m[3 + k] * v + m[6 + k] * w) * s;
    this.stack.push(m);
    this.m = [f(a0, a1, a2, 0), f(a0, a1, a2, 1), f(a0, a1, a2, 2), f(b0, b1, b2, 0), f(b0, b1, b2, 1), f(b0, b1, b2, 2), f(c0, c1, c2, 0), f(c0, c1, c2, 1), f(c0, c1, c2, 2),
      m[0] * x + m[3] * y + m[6] * z + m[9], m[1] * x + m[4] * y + m[7] * z + m[10], m[2] * x + m[5] * y + m[8] * z + m[11]];
    return this;
  }
  pop() { this.m = this.stack.pop(); return this; }
  /** World position of a local point. */
  world(x, y, z) { const m = this.m; return [m[0] * x + m[3] * y + m[6] * z + m[9], m[1] * x + m[4] * y + m[7] * z + m[10], m[2] * x + m[5] * y + m[8] * z + m[11]]; }
  vert(L, x, y, z, nx, ny, nz, u, v, c, sh = 1) {
    if (this.n >= this.cap) this._grow();
    const m = this.m, i = this.n++, i3 = i * 3, i4 = i * 4;
    this.P[i3] = m[0] * x + m[3] * y + m[6] * z + m[9]; const wy = m[1] * x + m[4] * y + m[7] * z + m[10]; this.P[i3 + 1] = wy; this.P[i3 + 2] = m[2] * x + m[5] * y + m[8] * z + m[11];
    const a = m[0] * nx + m[3] * ny + m[6] * nz, b = m[1] * nx + m[4] * ny + m[7] * nz, d = m[2] * nx + m[5] * ny + m[8] * nz, l = 127 / (Math.sqrt(a * a + b * b + d * d) || 1);
    this.N[i4] = a * l; this.N[i4 + 1] = b * l; this.N[i4 + 2] = d * l;
    this.U[i * 2] = u; this.U[i * 2 + 1] = v;
    this.C[i4] = c[0]; this.C[i4 + 1] = c[1]; this.C[i4 + 2] = c[2]; const s = sh * this.sh * 255; this.C[i4 + 3] = s > 255 ? 255 : s;
    const g = (wy - this.gy) * 50;
    this.D[i4] = L; this.D[i4 + 1] = this.par >= 1 ? 255 : this.par <= 0 ? 0 : this.par * 255; this.D[i4 + 2] = this.sway * 255; this.D[i4 + 3] = g < 0 ? 0 : g > 255 ? 255 : g;
    return i;
  }
  tri(a, b, c) { if (this.ni + 3 > this.icap) this._growI(); const I = this.I; I[this.ni++] = a; I[this.ni++] = b; I[this.ni++] = c; }
  face(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  _uk() { this.uk = (this.uk * 1.618 + 0.377) % 1; return this.uk; }
  /** Flat four-sided face, corners counter-clockwise from the front. uv: [u0,v0,u1,v1]. sh: shade of the four corners. */
  quad(L, a, b, c, d, col = WHITE, uv = null, sh = null) {
    let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]; const w = Math.sqrt(ux * ux + uy * uy + uz * uz);
    let vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; const hh = Math.sqrt(vx * vx + vy * vy + vz * vz);
    if (w < 1e-6) { ux = c[0] - b[0]; uy = c[1] - b[1]; uz = c[2] - b[2]; }
    if (hh < 1e-6) { vx = c[0] - b[0]; vy = c[1] - b[1]; vz = c[2] - b[2]; }
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    col = tint(col);
    let u0, v0, u1, v1;
    if (uv) [u0, v0, u1, v1] = uv; else { u0 = this._uk() * 3; v0 = this._uk() * 3; u1 = u0 + w; v1 = v0 + hh; }
    const s = sh || ONES;
    const i = this.vert(L, a[0], a[1], a[2], nx, ny, nz, u0, v0, col, s[0]); this.vert(L, b[0], b[1], b[2], nx, ny, nz, u1, v0, col, s[1]);
    this.vert(L, c[0], c[1], c[2], nx, ny, nz, u1, v1, col, s[2]); this.vert(L, d[0], d[1], d[2], nx, ny, nz, u0, v1, col, s[3]);
    this.face(i, i + 1, i + 2, i + 3);
    return this;
  }
  /** Same face seen from behind too. */
  quad2(L, a, b, c, d, col, uv, sh) { this.quad(L, a, b, c, d, col, uv, sh); return this.quad(L, b, a, d, c, col, uv ? [uv[2], uv[1], uv[0], uv[3]] : null, sh); }
  tri3(L, a, b, c, col = WHITE) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], w = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, u = (vx * ux + vy * uy + vz * uz) / w, v = Math.sqrt(nx * nx + ny * ny + nz * nz) / w; col = tint(col);
    const i = this.vert(L, a[0], a[1], a[2], nx, ny, nz, 0, 0, col); this.vert(L, b[0], b[1], b[2], nx, ny, nz, w, 0, col); this.vert(L, c[0], c[1], c[2], nx, ny, nz, u, v, col); this.tri(i, i + 1, i + 2);
    return this;
  }
  /** Box centred on x,y,z. faces: any of xXyYzZ (small letter = negative side). */
  box(L, x, y, z, w, h, d, col = WHITE, faces = 'xXYzZ', swap = false) {
    const X = w / 2, Y = h / 2, Z = d / 2, c = tint(col), uv = (a, b) => { const o = this._uk() * 3, p = this._uk() * 3; return swap ? [o, p, o + b, p + a] : [o, p, o + a, p + b]; };
    const q = (a, b, e, f, r) => { if (swap) this.quad(L, b, e, f, a, c, uv(r[0], r[1])); else this.quad(L, a, b, e, f, c, uv(r[0], r[1])); };
    if (faces.includes('Z')) q([x - X, y - Y, z + Z], [x + X, y - Y, z + Z], [x + X, y + Y, z + Z], [x - X, y + Y, z + Z], [w, h]);
    if (faces.includes('z')) q([x + X, y - Y, z - Z], [x - X, y - Y, z - Z], [x - X, y + Y, z - Z], [x + X, y + Y, z - Z], [w, h]);
    if (faces.includes('X')) q([x + X, y - Y, z + Z], [x + X, y - Y, z - Z], [x + X, y + Y, z - Z], [x + X, y + Y, z + Z], [d, h]);
    if (faces.includes('x')) q([x - X, y - Y, z - Z], [x - X, y - Y, z + Z], [x - X, y + Y, z + Z], [x - X, y + Y, z - Z], [d, h]);
    if (faces.includes('Y')) q([x - X, y + Y, z + Z], [x + X, y + Y, z + Z], [x + X, y + Y, z - Z], [x - X, y + Y, z - Z], [w, d]);
    if (faces.includes('y')) q([x - X, y - Y, z - Z], [x + X, y - Y, z - Z], [x + X, y - Y, z + Z], [x - X, y - Y, z + Z], [w, d]);
    return this;
  }
  /** Box with chamfered top edges, standing on y. For kerbs, plinths and blocks seen up close. */
  slab(L, x, y, z, w, h, d, b = 0.03, col = WHITE) {
    const X = w / 2, Z = d / 2, t = y + h, s = t - b, c = tint(col);
    this.box(L, x, y + (h - b) / 2, z, w, h - b, d, c, 'xXzZ');
    this.quad(L, [x - X + b, t, z + Z - b], [x + X - b, t, z + Z - b], [x + X - b, t, z - Z + b], [x - X + b, t, z - Z + b], c);
    this.quad(L, [x - X, s, z + Z], [x + X, s, z + Z], [x + X - b, t, z + Z - b], [x - X + b, t, z + Z - b], c);
    this.quad(L, [x + X, s, z - Z], [x - X, s, z - Z], [x - X + b, t, z - Z + b], [x + X - b, t, z - Z + b], c);
    this.quad(L, [x + X, s, z + Z], [x + X, s, z - Z], [x + X - b, t, z - Z + b], [x + X - b, t, z + Z - b], c);
    this.quad(L, [x - X, s, z - Z], [x - X, s, z + Z], [x - X + b, t, z + Z - b], [x - X + b, t, z - Z + b], c);
    return this;
  }
  /** Squared timber between two points: w across, t thick, up = which way the thickness points. Grain along the length. */
  beam(L, a, b, w, t, col = WHITE, up = UPV, ends = true) {
    const d = nrm(sub(b, a)), s = nrm(cross(d, up)), u = cross(s, d), c = tint(col), len = dist(a, b), hw = w / 2, ht = t / 2;
    const p = (o, i, j) => [o[0] + s[0] * i + u[0] * j, o[1] + s[1] * i + u[1] * j, o[2] + s[2] * i + u[2] * j];
    const f = (i0, j0, i1, j1, ww) => { const o = this._uk() * 3, q = this._uk() * 3; this.quad(L, p(a, i0, j0), p(a, i1, j1), p(b, i1, j1), p(b, i0, j0), c, [o, q, o + ww, q + len]); };
    f(-hw, ht, hw, ht, w); f(hw, ht, hw, -ht, t); f(hw, -ht, -hw, -ht, w); f(-hw, -ht, -hw, ht, t);
    if (ends) { this.quad(L, p(a, -hw, -ht), p(a, hw, -ht), p(a, hw, ht), p(a, -hw, ht), c); this.quad(L, p(b, hw, -ht), p(b, -hw, -ht), p(b, -hw, ht), p(b, hw, ht), c); }
    return this;
  }
  /** Round pole between two points. V runs along it. */
  bar(L, a, b, r = 0.03, sides = 6, col = WHITE, r1 = r, caps = false) {
    const d = nrm(sub(b, a)), s = nrm(cross(d, Math.abs(d[1]) > 0.9 ? XV : UPV)), u = cross(s, d), c = tint(col), len = dist(a, b), o = this._uk() * 3, base = this.n;
    for (let i = 0; i <= sides; i++) {
      const k = (i / sides) * TAU, x = Math.cos(k), y = Math.sin(k), nx = s[0] * x + u[0] * y, ny = s[1] * x + u[1] * y, nz = s[2] * x + u[2] * y, uu = (i / sides) * TAU * r;
      this.vert(L, a[0] + nx * r, a[1] + ny * r, a[2] + nz * r, nx, ny, nz, uu, o, c); this.vert(L, b[0] + nx * r1, b[1] + ny * r1, b[2] + nz * r1, nx, ny, nz, uu, o + len, c);
    }
    for (let i = 0; i < sides; i++) { const k = base + i * 2; this.face(k, k + 1, k + 3, k + 2); }
    if (caps) for (const [e, rr, sg] of [[a, r, -1], [b, r1, 1]]) {
      const cb = this.n;
      for (let i = 0; i < sides; i++) { const k = (i / sides) * TAU, x = Math.cos(k) * rr, y = Math.sin(k) * rr; this.vert(L, e[0] + s[0] * x + u[0] * y, e[1] + s[1] * x + u[1] * y, e[2] + s[2] * x + u[2] * y, d[0] * sg, d[1] * sg, d[2] * sg, x, y, c); }
      for (let i = 1; i < sides - 1; i++) sg > 0 ? this.tri(cb, cb + i + 1, cb + i) : this.tri(cb, cb + i, cb + i + 1);
    }
    return this;
  }
  /** Pole or cable through several points. */
  pipe(L, pts, r = 0.02, sides = 5, col = WHITE) { for (let i = 0; i < pts.length - 1; i++) this.bar(L, pts[i], pts[i + 1], r, sides, col); return this; }
  /** Turned shape: profile is [[radius, y], ...] from bottom to top. */
  lathe(L, x, y, z, prof, sides = 10, col = WHITE, { sx = 1, sz = 1, two = false, wob = null } = {}) {
    const c = tint(col), base = this.n, m = prof.length, o = this._uk() * 2;
    let v = 0;
    for (let j = 0; j < m; j++) {
      const [r, h] = prof[j], a = prof[Math.max(0, j - 1)], b = prof[Math.min(m - 1, j + 1)], dr = b[0] - a[0], dh = b[1] - a[1], l = Math.hypot(dr, dh) || 1;
      if (j) v += Math.hypot(r - prof[j - 1][0], h - prof[j - 1][1]);
      for (let i = 0; i <= sides; i++) { const k = (i / sides) * TAU, cx = Math.cos(k), sy = Math.sin(k), rr = r * (wob ? wob(i % sides, j) : 1); this.vert(L, x + cx * rr * sx, y + h, z + sy * rr * sz, (cx * dh) / l / sx, -dr / l, (sy * dh) / l / sz, o + (i / sides) * TAU * (prof[1]?.[0] || r || 0.1), v, c); }
    }
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < sides; i++) { const k = base + j * (sides + 1) + i; this.face(k, k + sides + 1, k + sides + 2, k + 1); if (two) this.face(k, k + 1, k + sides + 2, k + sides + 1); }
    return this;
  }
  /** Curved sheet: fn(u,v) -> [x,y,z], u and v in 0..1, smooth normals. opt: uv(u,v), col(u,v), par(u,v), sway(u,v), sh(u,v), two, flip, up (0..1 pulls normals upwards). */
  sheet(L, nu, nv, fn, col = WHITE, opt = {}) {
    const base = this.n, w = nu + 1, c0 = typeof col === 'function' ? null : tint(col), e = 1e-3, par = this.par, sway = this.sway;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = fn(u, v), a = fn(Math.min(1, u + e), v), b = fn(Math.max(0, u - e), v), c = fn(u, Math.min(1, v + e)), d = fn(u, Math.max(0, v - e));
      let q = cross(sub(a, b), sub(c, d));
      if (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] < 1e-14) { const w2 = v < 0.5 ? v + 0.04 : v - 0.04; q = cross(sub(fn(Math.min(1, u + e), w2), fn(Math.max(0, u - e), w2)), sub(fn(u, w2 + e), fn(u, w2 - e))); } // the tip of a heap has no slope of its own
      let n = nrm(q); if (opt.flip) n = [-n[0], -n[1], -n[2]];
      if (opt.up) n = nrm([n[0] * (1 - opt.up), n[1] * (1 - opt.up) + opt.up, n[2] * (1 - opt.up)]);
      if (opt.par) this.par = opt.par(u, v); if (opt.sway) this.sway = opt.sway(u, v);
      const t = opt.uv ? opt.uv(u, v, p) : [u, v];
      this.vert(L, p[0], p[1], p[2], n[0], n[1], n[2], t[0], t[1], c0 || tint(col(u, v)), opt.sh ? opt.sh(u, v) : 1);
    }
    this.par = par; this.sway = sway;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = base + j * w + i; if (opt.keep && !opt.keep((i + 0.5) / nu, (j + 0.5) / nv)) continue; opt.flip ? this.face(k, k + w, k + w + 1, k + 1) : this.face(k, k + 1, k + w + 1, k + w); }
    if (opt.two) { // back side with its own normals, so cloth and tin are lit properly from behind
      const b2 = this.n, cnt = this.n - base;
      for (let k = 0; k < cnt; k++) this._mirror(base + k);
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = b2 + j * w + i; opt.flip ? this.face(k, k + 1, k + w + 1, k + w) : this.face(k, k + w, k + w + 1, k + 1); }
    }
    return this;
  }
  _mirror(k) {
    if (this.n >= this.cap) this._grow();
    const i = this.n++;
    for (let a = 0; a < 3; a++) this.P[i * 3 + a] = this.P[k * 3 + a];
    for (let a = 0; a < 4; a++) { this.N[i * 4 + a] = -this.N[k * 4 + a]; this.C[i * 4 + a] = this.C[k * 4 + a]; this.D[i * 4 + a] = this.D[k * 4 + a]; }
    this.U[i * 2] = this.U[k * 2]; this.U[i * 2 + 1] = this.U[k * 2 + 1];
  }
  /**
   * Sweeps a cross-section along a path. frames: [{ x, y, z, rx, rz }] with
   * (rx, rz) pointing to the right of travel; profile: [[right, up], ...]
   * going over the top from left to right. Each side of the profile is flat.
   */
  sweep(L, frames, profile, col = WHITE, { caps = true, along = 'u', wob = null } = {}) {
    const c = tint(col), n = frames.length;
    let len = 0; const S = [0];
    for (let i = 1; i < n; i++) { len += Math.hypot(frames[i].x - frames[i - 1].x, frames[i].z - frames[i - 1].z); S.push(len); }
    const at = (i, p) => { const f = frames[i], k = wob ? wob(i, p) : 0; return [f.x + f.rx * p[0], f.y + p[1] + k, f.z + f.rz * p[0]]; };
    let v = this._uk() * 2;
    for (let k = 0; k < profile.length - 1; k++) {
      const a = profile[k], b = profile[k + 1], dl = b[0] - a[0], dy = b[1] - a[1], w = Math.hypot(dl, dy); if (w < 1e-6) continue;
      const base = this.n;
      for (let i = 0; i < n; i++) {
        const f = frames[i], A = at(i, a), B = at(i, b), nx = (f.rx * -dy) / w, ny = dl / w, nz = (f.rz * -dy) / w;
        if (along === 'u') { this.vert(L, A[0], A[1], A[2], nx, ny, nz, S[i], v, c); this.vert(L, B[0], B[1], B[2], nx, ny, nz, S[i], v + w, c); } else { this.vert(L, A[0], A[1], A[2], nx, ny, nz, v, S[i], c); this.vert(L, B[0], B[1], B[2], nx, ny, nz, v + w, S[i], c); }
      }
      for (let i = 0; i < n - 1; i++) { const o = base + i * 2; this.face(o, o + 1, o + 3, o + 2); }
      v += w;
    }
    if (caps && profile.length > 2) for (const [i, s] of [[0, -1], [n - 1, 1]]) {
      const f = frames[i], g = frames[i === 0 ? 1 : n - 2]; let tx = (f.x - g.x), tz = (f.z - g.z); const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const base = this.n; for (const p of profile) { const q = at(i, p); this.vert(L, q[0], q[1], q[2], tx, 0, tz, p[0], p[1], c); }
      for (let k = 1; k < profile.length - 1; k++) s > 0 ? this.tri(base, base + k, base + k + 1) : this.tri(base, base + k + 1, base + k);
    }
    return this;
  }
  mark() { return this.n; }
  /** Vertices added since a mark, as something hide() and warp() understand. */
  since(m) { return { b: this, start: m, count: this.n - m }; }
  get triangles() { return this.ni / 3; }
  geometry() { return joinBuilders([this]); }
}

/** One geometry out of several builders, in order. Each remembers where its indices start (from) and end (to). */
export function joinBuilders(list) {
  let n = 0, ni = 0; for (const b of list) { b.base = n; b.from = ni; n += b.n; ni += b.ni; b.to = ni; }
  if (!ni) return null;
  const g = new THREE.BufferGeometry(), attr = (name, key, k, norm) => { const a = new list[0][key].constructor(n * k); for (const b of list) a.set(b[key].subarray(0, b.n * k), b.base * k); g.setAttribute(name, new THREE.BufferAttribute(a, k, norm)); };
  attr('position', 'P', 3); attr('normal', 'N', 4, true); attr('uv', 'U', 2); attr('aC', 'C', 4, true); attr('aD', 'D', 4);
  const I = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  for (const b of list) for (let i = 0; i < b.ni; i++) I[b.from + i] = b.I[i] + b.base;
  g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
  // The scratch arrays are no longer needed; keep only what hide() and warp() use.
  for (const b of list) { b.geo = g; b.P = b.N = b.U = b.C = b.D = b.I = null; }
  return g;
}
const UPV = [0, 1, 0], XV = [1, 0, 0], ONES = [1, 1, 1, 1];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const nrm = (a) => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Stand-in that swallows every call, so one recipe can build only its near or far half. */
export class NullBuilder extends Builder {
  constructor() { super(4); }
}
for (const k of Object.getOwnPropertyNames(Builder.prototype)) {
  if (k === 'constructor' || k === 'triangles') continue;
  NullBuilder.prototype[k] = k === 'mark' ? () => 0 : k === 'since' ? () => null : k === 'world' ? () => [0, 0, 0] : function nothing() { return this; };
}

/** Collapses a range of a finished mesh so it disappears (broken things). */
export function hide(range) {
  if (!range || !range.count || !range.b.geo) return;
  const a = range.b.geo.attributes.position, s = (range.start + range.b.base) * 3;
  // All corners at one spot: nothing is drawn. Use a point inside the mesh so bounds stay true.
  const c = range.b.geo.boundingSphere.center;
  for (let i = s; i < s + range.count * 3; i += 3) { a.array[i] = c.x; a.array[i + 1] = c.y - 60; a.array[i + 2] = c.z; }
  a.addUpdateRange(s, range.count * 3); a.needsUpdate = true;
}
/** Moves the vertices of a range: fn(p) edits p = [x, y, z] in place. */
export function warp(range, fn) {
  if (!range || !range.count || !range.b.geo) return;
  const a = range.b.geo.attributes.position, s = (range.start + range.b.base) * 3, p = [0, 0, 0];
  for (let i = s; i < s + range.count * 3; i += 3) { p[0] = a.array[i]; p[1] = a.array[i + 1]; p[2] = a.array[i + 2]; fn(p); a.array[i] = p[0]; a.array[i + 1] = p[1]; a.array[i + 2] = p[2]; }
  a.addUpdateRange(s, range.count * 3); a.needsUpdate = true;
}

// ------------------------------------------------------------------ loose props
/**
 * Draws all knock-about props (pots, crates, bicycles, toppled posts, boats)
 * in one call. define() the shapes first, then add() instances.
 */
export class PropPool {
  constructor(scene, material, max = 900) {
    this.scene = scene; this.material = material; this.max = max; this.defs = new Map(); this.mesh = null; this.used = 0;
    this._m = new THREE.Matrix4(); this._p = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(1, 1, 1);
  }
  /** build(b) fills a Builder with the shape, origin on the ground. */
  define(name, build) { const b = new Builder(400); build(b); this.defs.set(name, { geometry: b.geometry() }); }
  finish() {
    let v = 0, i = 0;
    for (const d of this.defs.values()) { v += d.geometry.attributes.position.count; i += d.geometry.index.count; }
    this.mesh = new THREE.BatchedMesh(this.max, v, i, this.material);
    this.mesh.name = 'ruralProps'; this.mesh.sortObjects = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    for (const d of this.defs.values()) { d.id = this.mesh.addGeometry(d.geometry); d.geometry.dispose(); d.geometry = null; }
    this.scene.add(this.mesh);
  }
  add(name, x, y, z, rot = 0) {
    if (this.used >= this.max) return -1;
    const id = this.mesh.addInstance(this.defs.get(name).id);
    this.used++;
    this._p.set(x, y, z); this._q.setFromAxisAngle(_up, rot); this.mesh.setMatrixAt(id, this._m.compose(this._p, this._q, this._s));
    return id;
  }
  set(id, pos, quat) { if (id >= 0) this.mesh.setMatrixAt(id, this._m.compose(pos, quat, this._s)); }
  /** Copies a physics body's place onto its instance. */
  sync(id, body) { body.place(this._p, this._q); this.set(id, this._p, this._q); }
  remove(id) { if (id >= 0) { this.mesh.deleteInstance(id); this.used--; } }
}
const _up = new THREE.Vector3(0, 1, 0);
