// What people look like: the crowd shader (skinning, faces, cloth), its few
// baked textures, and the wardrobe that dresses each person from a seed.
//
// Every person owns one row in two small data textures: `who` (colours,
// clothes, hair, build: written once) and `now` (which move, how far through
// it, where they look: written every frame).

import * as THREE from 'three';
import { REST, B } from './people-rig.js';
import { PART as P, OPT, HEAD_GLSL, HEAD_C } from './people-body.js';

export const WHO_W = 10, NOW_W = 3;
const f = (v) => { const s = String(v); return /[.e]/.test(s) ? s : `${s}.`; };

// ------------------------------------------------------------------ textures
const FACE_MAP = /* glsl */`
const float FA=${Math.atan(1.6 * Math.PI).toFixed(6)};
vec3 faceDir(vec2 uv){ float th=tan((uv.x*2.-1.)*FA)/1.6, ph=(uv.y-.5)*3.14159265; return vec3(sin(th)*cos(ph),sin(ph),cos(th)*cos(ph)); }
`;
export function bakeTextures(ctx) {
  const { baker } = ctx;
  const hit = /* glsl */`${FACE_MAP}\n${HEAD_GLSL}
    vec3 headHit(vec3 d){ vec3 o=vec3(0.,-.004,0.); float t=.045, a=headField(o+d*t); for(int i=0;i<12;i++){ float n=t+.009; float b=headField(o+d*n); if(b>=0.){ float lo=t,hi=n; for(int k=0;k<7;k++){ float m=(lo+hi)*.5; if(headField(o+d*m)<0.) lo=m; else hi=m; } return o+d*(lo+hi)*.5; } t=n; a=b; } return o+d*t; }`;
  // Object-space normal of the sculpted head, and how sheltered each point is.
  const faceN = baker.image({ width: 512, height: 512, srgb: false, clamp: false, pixel: `${hit}
    float H(vec3 p){ float w=(tnoise(p.xy*4.+p.z*3.,vec2(64.),3.)-.5)*.00022; return headField(p)+w; }
    vec4 pixel(vec2 uv){ vec3 p=headHit(faceDir(uv)); const vec2 e=vec2(.0011,0.); vec3 n=normalize(vec3(H(p+e.xyy)-H(p-e.xyy),H(p+e.yxy)-H(p-e.yxy),H(p+e.yyx)-H(p-e.yyx)));
      float ao=1.; ao-=clamp((.004-headField(p+n*.004))/.004,0.,1.)*.55; ao-=clamp((.012-headField(p+n*.012))/.012,0.,1.)*.75; ao-=clamp((.03-headField(p+n*.03))/.03,0.,1.)*.5;
      float x=abs(p.x); float mouth=smoothstep(.0016,.0002,abs(p.y+.0646+.0012*smoothstep(.008,.024,x)))*smoothstep(.0245,.021,x)*step(.05,p.z); ao*=1.-mouth*.75;
      return vec4(n*.5+.5,clamp(ao,.12,1.)); }` });
  // Paint masks: r = brows and lashes, g = lips, b = open eye, a = iris and pupil.
  const faceM = baker.image({ width: 512, height: 512, srgb: false, clamp: false, pixel: `${hit}
    vec4 pixel(vec2 uv){ vec3 p=headHit(faceDir(uv)); if(p.z<.02) return vec4(0.); float x=abs(p.x), ex=x-.0313, ey=p.y-.0022;
      float up=.0047*(1.-pow(abs(ex+.0014)/.0152,2.2)), lo=-.0034*(1.-pow(abs(ex-.001)/.0150,2.)); float in_=step(abs(ex),.0152);
      float open=smoothstep(-.0004,.0006,min(up-ey,ey-lo))*in_;
      float d=length(vec2(ex*.98,ey-.0009)); float ir=smoothstep(.0066,.0058,d)*.55+smoothstep(.0031,.0024,d)*.45;
      float lash=smoothstep(.0017,.0003,abs(ey-up-.0004))*smoothstep(.0172,.0145,abs(ex)); lash=max(lash,.45*smoothstep(.0012,.0002,abs(ey-lo))*in_);
      float q=clamp((x-.0105)/.0370,0.,1.), by=.0215+.0046*sin(3.1416*q*.92)-.0030*q*q, th=mix(.0050,.0021,q*q); float hair=.72+.5*tnoise(vec2(p.x*9.+p.y*22.,p.y*8.),vec2(64.,32.),5.);
      float brow=clamp(1.-abs(p.y-by)/th,0.,1.)*smoothstep(.0085,.0135,x)*smoothstep(.0500,.0440,x)*hair;
      float u2=.0078*(1.-pow(x/.0238,2.))*(1.-.24*exp(-pow(x/.0048,2.))), l2=.0098*(1.-pow(x/.0215,2.)); float yy=p.y+.0646; float lips=step(x,.0238)*smoothstep(-.0009,.0009,yy>0.?u2-yy:l2+yy);
      return vec4(clamp(max(lash,brow),0.,1.),lips,open,ir); }` });
  // Creases: soft diagonal folds with sharper ridges. rg = normal, b = hollows, a = weave.
  const folds = baker.image({ width: 512, height: 512, srgb: false, clamp: false, pixel: /* glsl */`
    float fh(vec2 uv){ vec2 w=vec2(tnoise(uv,vec2(3.),1.),tnoise(uv,vec2(3.),2.))-.5; vec2 q=uv+w*.10; float a=tfbm(q,vec2(6.,3.),2,4.); vec2 r=vec2(uv.x+uv.y,uv.y); float b=1.-abs(2.*tnoise(r+w*.22,vec2(3.,2.),8.)-1.); vec2 s2=vec2(uv.x-uv.y,uv.y); float c=1.-abs(2.*tnoise(s2+w*.22,vec2(4.,2.),12.)-1.); return a*.62+pow(b,3.)*.40+pow(c,3.5)*.32+tfbm(uv,vec2(14.,10.),2,20.)*.10; }
    vec4 pixel(vec2 uv){ float e=1./340.; float h=fh(uv), hx=fh(uv+vec2(e,0.))-fh(uv-vec2(e,0.)), hy=fh(uv+vec2(0.,e))-fh(uv-vec2(0.,e)); vec3 n=normalize(vec3(-hx*7.,-hy*7.,1.)); return vec4(n.xy*.5+.5,h,tnoise(uv,vec2(130.),9.)); }` });
  return { faceN, faceM, folds };
}

// ------------------------------------------------------------------ shader pieces
const SKIN = /* glsl */`
attribute vec4 aBone, aWeight, aInfo; attribute float aId;
uniform highp sampler2D tClip, tWho, tNow; uniform float uT;
vec4 who(int c){ return texelFetch(tWho,ivec2(c,int(aId+.5)),0); }
vec4 now(int c){ return texelFetch(tNow,ivec2(c,int(aId+.5)),0); }
vec4 cl(int x,int y){ return texelFetch(tClip,ivec2(x,y),0); }
mat3 crHead;
void crowd(inout vec3 p, inout vec3 n){
  crHead=mat3(1.);
  int part=int(aInfo.x+.5), opt=int(aInfo.y+.5); vec4 w7=who(7), w8=who(8);
  if(opt>0 && ((int(w7.x+.5)>>opt)&1)==0){ p=vec3(0.); return; }
  float al=aInfo.w; vec3 o=p;
  float headness=0.; for(int i=0;i<4;i++) if(int(aBone[i]+.5)==${B.head}) headness+=aWeight[i];
  bool worn=part==${P.VEIL}||part==${P.CAP}||part==${P.WRAP}||part==${P.BUN};
  if(part==${P.ARM}){ float sl=who(4).a; p+=n*(step(al,sl)*(.0070*smoothstep(-.05,.25,al)+.012*smoothstep(sl-.22,sl,al)*step(sl,.8)+.006*step(.8,sl)*smoothstep(.2,.9,al))+w8.z*.05-.013*smoothstep(.13,.0,al)); }
#ifdef FARLOD
  float code=who(9).a; if(part==${P.LEG}&&code>.5){ float sd=sign(o.x); float k=code>1.5?1.:smoothstep(.02,.0,al-.80); p.x=sd*.09+(p.x-sd*.095)*1.75; p.x=sd*max(p.x*sd,0.); p.z*=2.05; if(code<1.5) p.xz=mix(o.xz,p.xz,k); }
  if(part==${P.HEAD}&&who(9).a>2.5) p+=n*.03;
#else
  else if(part==${P.LEG}){ float hm=who(5).a; if(w8.y<.5&&hm<.9&&al>hm) p-=n*.017; p+=n*w8.z*.05; if(w8.y<.5) p-=n*.017*smoothstep(.40,.12,al); }
  else if(part==${P.SKIRT}){ float up=1.-who(5).a; p.y=1.-(1.-p.y)*who(5).a; if(w8.y<.5) p-=n*(.005+.055*up)*smoothstep(.62,.05,al); }
#endif
  bool over=part==${P.SCARF}||part==${P.VEIL}||part==${P.PALLU}||part==${P.SACK}||part==${P.BAG};
  if(part==${P.TORSO}||part==${P.SKIRT}||part==${P.COLLAR}||over){ p.xz*=1.+w8.z*(1.-headness); if(part==${P.TORSO}||over) p.z+=max(w8.z,0.)*.55*exp(-pow((o.y-1.03)/.13,2.))*step(0.,o.z); }
  if(part==${P.HEAD}){ p+=n*al*who(6).a; float hy=o.y-${f(HEAD_C[1])}; if(w8.y>.5){ p.x*=1.-.085*smoothstep(-.015,-.095,hy); p.z-=.004*smoothstep(-.02,.02,o.z)*smoothstep(.02,-.05,hy); } float bd=max(w7.y-1.,0.); if(bd>0.){ float k=smoothstep(-.045,-.095,hy)*smoothstep(-.02,.04,o.z); p+=vec3(0.,-.055,.010)*k*bd; p.x*=1.-.18*k*bd; } }
  float hs=w7.z; if((headness>0.||worn||part==${P.COLLAR})&&hs!=1.){ vec3 pv=vec3(0.,1.455,-.006); p=mix(p,pv+(p-pv)*hs,max(headness,part==${P.COLLAR}?.4:0.)); }
  else if(part==${P.BASKET}||part==${P.GOODS}) p.y+=(hs-1.)*.25;
  // blend of two moves, each between two neighbouring frames
  vec4 a=now(0), b=now(1), r0=vec4(0.), r1=vec4(0.), r2=vec4(0.);
  int A0=int(a.x+.5),A1=int(a.y+.5),B0=int(a.z+.5),B1=int(a.w+.5); float kb=b.z;
  for(int i=0;i<4;i++){ float w=aWeight[i]; if(w<.003) continue; int x=int(aBone[i]+.5)*3;
    float u=w*(1.-kb)*(1.-b.x), v=w*(1.-kb)*b.x;
    r0+=cl(x,A0)*u+cl(x,A1)*v; r1+=cl(x+1,A0)*u+cl(x+1,A1)*v; r2+=cl(x+2,A0)*u+cl(x+2,A1)*v;
    if(kb>.002){ u=w*kb*(1.-b.y); v=w*kb*b.y; r0+=cl(x,B0)*u+cl(x,B1)*v; r1+=cl(x+1,B0)*u+cl(x+1,B1)*v; r2+=cl(x+2,B0)*u+cl(x+2,B1)*v; }
  }
  vec4 q=vec4(p,1.); p=vec3(dot(r0,q),dot(r1,q),dot(r2,q)); n=normalize(vec3(dot(r0.xyz,n),dot(r1.xyz,n),dot(r2.xyz,n))+1e-6);
  crHead=transpose(mat3(r0.xyz,r1.xyz,r2.xyz));
#ifndef FARLOD
  vec4 c=now(2);
  if(headness>.01&&abs(c.x)+abs(c.y)>.004){ // look somewhere
    int x=${B.neck * 3}; vec4 h=vec4(${REST.head.map(f).join(',')},1.); h.y-=.03; vec3 pv=mix(vec3(dot(cl(x,A0),h),dot(cl(x+1,A0),h),dot(cl(x+2,A0),h)),vec3(dot(cl(x,B0),h),dot(cl(x+1,B0),h),dot(cl(x+2,B0),h)),kb);
    float ya=c.x*headness, pi=c.y*headness; float cy=cos(ya),sy=sin(ya),cx=cos(pi),sx=sin(pi); mat3 R=mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy)*mat3(1.,0.,0., 0.,cx,sx, 0.,-sx,cx);
    p=pv+R*(p-pv); n=R*n; crHead=R*crHead;
  }
  if(part==${P.VEIL}||part==${P.PALLU}||part==${P.SKIRT}||part==${P.SCARF}){ float sw=al*al*(.012+.05*c.z); float t=uT*2.1+aId*1.7; p.x+=sin(t+o.y*5.)*sw; p.z+=cos(t*.83+o.x*7.+o.y*4.)*sw*(part==${P.SKIRT}?.7:1.); }
#endif
}`;

const FRAG_PARS = /* glsl */`
flat varying float vPart; flat varying float vWho; varying vec3 vRest; varying vec4 vBits; varying vec3 vHX, vHY;
uniform highp sampler2D tWho, tNow; uniform sampler2D tFaceN, tFaceM, tFolds;
vec4 who(int c){ return texelFetch(tWho,ivec2(c,int(vWho+.5)),0); }
vec4 now(int c){ return texelFetch(tNow,ivec2(c,int(vWho+.5)),0); }
float crRough=.92, crMetal=0., crFold=0., crSkin=0.; vec3 crN; float crHasN=0., crAO=1.;
float h1(float x){ return fract(sin(x*91.345)*47453.5); }
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
// Anti-aliased stripe of a given width, fading to its average in the distance.
float ln(float x,float per,float w,float fw){ float d=abs(fract(x/per+.5)-.5)*per; float s=smoothstep(w*.5+fw,w*.5-fw,d); return mix(s,w/per,smoothstep(per*.25,per*.6,fw)); }
// Printed, woven and checked cotton. c = ground, d = second colour, uv in metres.
vec3 cloth(int pat, vec3 c, vec3 d, vec2 uv, float sd, float fw){
  if(pat==1){ float a=max(ln(uv.x,.030,.0032,fw),ln(uv.x+.006,.030,.0016,fw)), b=max(ln(uv.y,.030,.0032,fw),ln(uv.y+.006,.030,.0016,fw)); return mix(c,d,clamp(a*.72+b*.72,0.,.9)); }
  if(pat==2){ float a=ln(uv.x,.092,.034,fw), b=ln(uv.y,.092,.034,fw); vec3 r=mix(c,d,(a+b)*.42); float t=max(ln(uv.x+.046,.092,.005,fw),ln(uv.y+.046,.092,.005,fw)); r=mix(r,vec3(.72,.68,.55),t*.55); float t2=max(ln(uv.x+.020,.092,.003,fw),ln(uv.y+.020,.092,.003,fw)); return mix(r,c*.35,t2*.6); }
  if(pat==3){ return mix(c,d,ln(uv.x,.024+.02*h1(sd),.008,fw)*.8); }
  if(pat==4){ // lungi with bright woven bands, as in the video
    float y=uv.y; vec3 r=mix(c,d,ln(uv.x,.045,.005,fw)*.35+ln(y,.045,.005,fw)*.35); float k=0.; k=ln(y+.03,.30,.050,fw); r=mix(r,d,k*.9); k=ln(y-.03,.30,.022,fw); r=mix(r,vec3(.55,.36,.05),k*.85); k=ln(y-.075,.30,.030,fw); r=mix(r,vec3(.03,.22,.30),k*.85); k=ln(y+.085,.30,.014,fw); return mix(r,vec3(.45,.07,.06),k*.8); }
  if(pat==5||pat==6){ float s=pat==5?.050:.105; vec2 g=uv/s; float row=floor(g.y); g.x+=mod(row,2.)*.5; vec2 id=floor(g), q=fract(g)-.5; float an=atan(q.y,q.x), r=length(q), pet=.20+.075*cos(an*(pat==5?5.:7.)+h2(id)*6.28); float fl=smoothstep(pet+fw/s,pet-fw/s,r); float ey=smoothstep(.07+fw/s,.07-fw/s,r); float lf=smoothstep(.06,.0,abs(q.x*.7+q.y*.7-.36+.0))*smoothstep(.2,.1,abs(q.x-q.y)); float fd=smoothstep(s*.9,s*.3,fw); vec3 x=mix(c,d,max(fl,lf*.6)*fd+(1.-fd)*.16); return mix(x,vec3(.80,.62,.25),ey*fd*.8); }
  if(pat==7){ float a=ln(uv.x,.052,.026,fw), b=ln(uv.y,.052,.026,fw); return mix(c,d,(a+b)*.5); }
  if(pat==8){ vec2 g=uv/.016; vec2 q=fract(g)-.5; float s=smoothstep(.22+fw/.016,.22-fw/.016,length(q)); return mix(c,d,mix(s,.15,smoothstep(.3,.9,fw/.016))); }
  return c;
}
`;

const FRAG_NEAR = /* glsl */`
{
  int part=int(vPart+.5); vec4 w0=who(0), w7=who(7), w8=who(8); vec3 skin=w0.rgb; float sd=w0.a; vec3 R=vRest; vec2 uv=vBits.xy; float al=vBits.w; crAO=vBits.z;
  float fw=max(fwidth(uv.x),fwidth(uv.y))*.75; float fem=min(w8.y,1.), age=w8.x; bool sari=w8.y>1.5; vec3 col=skin; float dust=0.; int collar=int(w8.w+.5); int mask=int(w7.x+.5);
  vec4 cA=who(1), cB=who(2), cC=who(3), cA2=who(4), cB2=who(5);
  #define SK(c) col=c; crSkin=1.; crRough=.56; crFold=0.;
  if(part==${P.HEAD}){
    vec3 h=R-vec3(0.,${f(HEAD_C[1])},0.), d=normalize(h+vec3(0.,.004,0.)); float th=atan(d.x,d.z), ph=asin(clamp(d.y,-1.,1.)); vec2 fu=vec2(.5+.5*atan(th*1.6)/1.373,ph/3.14159265+.5);
    float px=length(fwidth(R)); float lod=clamp(log2(max(px,1e-5)/.00033),0.,7.); vec4 fn=textureLod(tFaceN,fu,lod), fm=textureLod(tFaceM,fu,max(lod-.9,0.));
    crN=fn.xyz*2.-1.; crHasN=1.; crAO=mix(1.,fn.a,.95);
    float blot=n2(h.xy*90.+sd*50.)*.5+n2(h.yz*38.+sd*9.)*.5; SK(skin*(.90+.20*blot))
    // Warmer cheeks and nose, darker eye sockets and jaw edge.
    float ch=exp(-pow(length(vec2(abs(h.x)-.040,h.y+.022))/.022,2.))+.7*exp(-pow(length(vec2(h.x,h.y+.033))/.012,2.)); col*=mix(vec3(1.),vec3(1.10,.94,.90),ch*step(0.,h.z)*.8);
    float so=exp(-pow(length(vec2((abs(h.x)-.0313)*.75,h.y-.0005))/.0135,2.))*step(.03,h.z); col*=1.-so*(.20+.16*age);
    // A few steps away the painted eyes shrink below a pixel; keep them readable, as they are in a photograph.
    float aw=smoothstep(.0007,.0030,px)*step(.02,h.z), eg=.0052+px*.5; vec2 e1=vec2((abs(h.x)-.0313)/(.0150+px*.4),(h.y-.0012)/eg), e2=vec2((abs(h.x)-.0300)/(.0190+px*.3),(h.y-.0245)/(.0042+px*.5)), e3=vec2(h.x/.0200,(h.y+.0646)/(.0036+px*.5)); float se=exp(-dot(e1,e1)), sb=exp(-dot(e2,e2)), sm=exp(-dot(e3,e3)); float eyes=aw*(se*.78+sb*.42*(1.-fem*.35)+sm*.30);
    // Wrinkles that come with age.
    if(age>.35){ float k=(age-.35)*1.4; float fo=smoothstep(.030,.045,h.y)*smoothstep(.066,.055,h.y)*smoothstep(.05,.02,abs(h.x)); col*=1.-k*fo*.30*(.5+.5*sin(h.y*1300.+sin(h.x*90.)*1.2)); float nl=smoothstep(.0035,.0008,abs(abs(h.x)-(.0205+.34*max(0.,-.036-h.y))))*smoothstep(-.074,-.062,h.y)*smoothstep(-.034,-.040,h.y)*step(.03,h.z); col*=1.-k*nl*.45; }
    // Lips.
    vec3 lip=mix(skin*vec3(.86,.60,.56),vec3(.30,.075,.070),fem*(.25+.35*h1(sd+3.))); col=mix(col,lip,fm.g*.8); crRough=mix(.56,.40,fm.g);
    // Eyes: off-white, dark brown iris, catch light, blink.
    float bl=now(2).w; float open=fm.b*(1.-bl); vec3 eye=mix(vec3(.40,.365,.32),vec3(.040,.017,.008),smoothstep(.12,.5,fm.a)); eye=mix(eye,vec3(.004),smoothstep(.62,.95,fm.a)); vec2 gl=vec2(h.x-sign(h.x)*.0313+.0022,h.y-.0040); eye+=vec3(1.3)*smoothstep(.0014,.0006,length(gl)); eye*=mix(.45,1.,smoothstep(.0070,.0025,h.y));
    col=mix(col,eye,open); crRough=mix(crRough,.18,open);
    if(bl>.5&&h.y<.012) fm.r*=.5;
    float bw=h.y>.012?smoothstep(mix(.06,.42,fem),mix(.5,.85,fem),fm.r):fm.r*mix(.6,1.,fem); col=mix(col,mix(who(6).rgb*.55,vec3(.014,.010,.008),.5),bw*.9);
    col=mix(col,vec3(.045,.024,.016),clamp(eyes,0.,.85));
    // Beard and moustache.
    float ax=abs(h.x); float jaw=smoothstep(.006,-.010,h.y+mix(.044,.012,smoothstep(.030,.066,ax))-.004*n2(h.xy*260.))*smoothstep(-.125,-.10,h.y); float mou=smoothstep(.0305,.0255,ax)*smoothstep(-.0610,-.0575,h.y)*smoothstep(-.0440,-.0485,h.y); jaw*=1.-smoothstep(.0245,.020,ax)*smoothstep(-.0800,-.0745,h.y)*step(h.y,-.050)*(1.-mou); float bd=w7.y; float gr=.55+.45*n2(h.xy*vec2(700.,240.)+sd*9.);
    float bk=max(jaw*step(.001,bd),mou*step(.001,max(bd,w7.w-floor(w7.w))))*step(.01,h.z+.03); float dens=bd>1.?.95:max(bd,mou*(w7.w-floor(w7.w))*2.); vec3 bc=mix(who(6).rgb,vec3(.5),bd>1.?age*.3:0.); col=mix(col,bc*(.7+.6*gr),clamp(bk*dens*gr*1.25,0.,1.)); crRough=mix(crRough,.85,bk*dens);
    // Hair.
    float aa=abs(th)*57.2958; float ly=mix(.058,.056,smoothstep(0.,28.,aa)); ly=mix(ly,.047,smoothstep(28.,46.,aa)); ly=mix(ly,.036,smoothstep(46.,60.,aa)); ly=mix(ly,.012,smoothstep(60.,72.,aa)); ly=mix(ly,-.016,smoothstep(72.,82.,aa)); ly=mix(ly,-.006,smoothstep(82.,90.,aa)); ly=mix(ly,.016,smoothstep(90.,104.,aa)); ly=mix(ly,-.012,smoothstep(104.,118.,aa)); ly=mix(ly,-.046,smoothstep(118.,140.,aa)); ly=mix(ly,-.062,smoothstep(140.,180.,aa));
    float bald=smoothstep(.55,1.,age)*step(fem,.5)*step(.45,h1(sd+7.)); ly+=bald*mix(.04,.018,smoothstep(20.,110.,aa));
    float strand=n2(vec2(th*46.+h.y*30.+sd*30.,h.y*46.+length(h.xz)*70.)); float edge=h.y-ly+(n2(vec2(th*9.+sd*30.,3.))-.5)*.012*(1.-.75*fem)+(strand-.5)*.0055*(1.-.6*fem); float hk=smoothstep(-.0055,.0065,edge);
    float part_=fem*smoothstep(.0035,.0008,abs(h.x))*step(0.,h.z+.02)*step(.05,h.y); vec3 hc=who(6).rgb*(.55+.9*strand); hc=mix(hc,skin*.8,part_*.7);
    float ear=smoothstep(.071,.077,ax)*smoothstep(-.035,-.03,h.y)*smoothstep(.034,.028,h.y); hk*=1.-ear*(1.-fem*.6);
    float fade=mix(1.,.62,(1.-fem)*smoothstep(.03,-.02,h.y)*(1.-smoothstep(150.,175.,aa)*.5)); col=mix(col,hc,hk*fade); crRough=mix(crRough,.74,hk); crSkin*=1.-hk; crHasN*=1.-hk*.35; if(hk>.5) crAO=mix(crAO,1.,.4);
    if(collar==9&&h.y<-.004-.012*smoothstep(.02,.06,ax)){ col=cC.rgb*(.8+.3*n2(h.xy*60.)); crSkin=0.; crRough=.93; crHasN=0.; crAO=.95; } // face veil
  } else if(part==${P.NECK}){ SK(skin*.93) }
  else if(part==${P.HAND}){ float w=uv.x, t=uv.y; float dk=0.; if(w<2.){ float g=min(min(abs(w+.42),abs(w-.02)),abs(w-.46)); dk=smoothstep(.10,.02,g)*smoothstep(.47,.60,t); } SK(skin*mix(1.,.42,dk)) col=mix(col*.95,col*vec3(1.12,1.07,1.03)+vec3(.012,.005,.003),smoothstep(.55,.85,al)); if(w<2.&&al<.45) col*=1.-.22*exp(-pow((t-.62)/.045,2.)); }
  else if(part==${P.ARM}){
    float sl=cA2.a; if(al<sl){ col=(collar==4||collar==9)?cC.rgb*.9:cloth(int(cA.a+.5),cA.rgb,cA2.rgb,uv,sd,fw); crFold=.75; float hm=smoothstep(sl-.045,sl-.04,al); col*=1.-.16*hm*smoothstep(fw*2.,0.,abs(al-sl+.042)); if(collar==4){ col=mix(col,vec3(.42,.27,.06),hm*.5); } if(collar==9) col=cA.rgb; col*=mix(.72,1.,smoothstep(sl,sl-.02,al)); }
    else { SK(skin) if(fem>.5&&al>.90&&al<.955&&collar!=9){ float bg=ln(al,.012,.007,fwidth(al)); col=mix(col,mix(cC.rgb*1.3,vec3(.65,.42,.10),step(.5,h1(floor(al/.012)+sd*40.))),bg); crRough=.35; crSkin=.3; } }
  } else if(part==${P.TORSO}){
    float x=R.x,y=R.y; bool front=R.z>0.; vec2 q=uv; col=cloth(int(cA.a+.5),cA.rgb,cA2.rgb,q,sd,fw); crFold=.85; float fx=fwidth(x)+fwidth(y);
    if(collar==0||collar==3||collar==7){ if(front){ float v=smoothstep(-fx,fx,(y-(collar==3?1.392:1.372))*.62-abs(x)); if(v>.5){ SK(skin*.92) } else {
        float bot=collar==3?1.20:.0; float pl=step(bot,y)*smoothstep(fx,0.,abs(x-.017)-.0008)+step(bot,y)*smoothstep(fx,0.,abs(x+.017)-.0006)*.5; col*=1.-.32*pl; float by=abs(fract((y-1.345)/.082+.5)-.5)*.082; float bt=smoothstep(.0062+fx,.0062-fx*.5,length(vec2(x,by)))*step(bot,y); col=mix(col,vec3(.62,.60,.55),bt*.85);
        if(collar!=3&&x>.045&&x<.112&&y>1.195&&y<1.292){ float e=min(min(x-.045,.112-x),min(y-1.195,1.292-y)); col*=1.-.30*smoothstep(fx*1.5,0.,abs(e-.002)); col*=.965; }
        if(collar==3){ float em=smoothstep(.034,.030,abs(x))*step(1.20,y); col=mix(col,cA2.rgb,em*.35*step(.5,fract(y*60.+abs(x)*60.))); } } } }
    else if(collar==1){ if(y>1.412-(front?.022*smoothstep(.07,.0,abs(x)):0.)){ SK(skin*.92) } else if(y>1.396-(front?.024*smoothstep(.075,.0,abs(x)):0.)) col*=.82; float gp=smoothstep(.055+fx,.055-fx,abs(length(vec2(x*.8,y-1.235))-.0)); if(front&&h1(sd+5.)>.45) col=mix(col,cA2.rgb,gp*(.55+.45*step(.4,n2(vec2(x,y)*90.)))); }
    else if(collar==2){ float sc=1.335+x*x*8.; if(y>(front?sc:sc+.035)||(abs(x)>.112+.02*smoothstep(1.32,1.25,y)&&y>1.255)){ SK(skin) } else { crFold=.6; col*=.95+.05*sin(x*2200.); } }
    else if(collar==4){ // sari: blouse, with the drape running from the right hip up to the left shoulder
      float e=x-mix(-.175,.035,clamp((y-1.06)/.34,0.,1.)); if(!front) e=x-mix(-.185,.055,clamp((y-1.02)/.36,0.,1.));
      if(e>0.||y<1.06){ col=cloth(int(cB.a+.5),cB.rgb,cB2.rgb,vec2(uv.x+uv.y*.6,uv.y-uv.x*.6),sd,fw); float bo=(y>1.06)?smoothstep(.040+fx,.040-fx,e):0.; col=mix(col,who(9).rgb,bo); float go=smoothstep(.0035+fx,.0035-fx,abs(e-.034))+smoothstep(.0022+fx,.0022-fx,abs(e-.024)); if(y>1.06) col=mix(col,vec3(.50,.32,.07),clamp(go,0.,1.)*.8); col*=mix(.62,1.,smoothstep(0.,.008,e+step(y,1.06))); }
      else { col=cC.rgb*.9; crFold=.35; if(y>(front?1.365:1.33)+x*x*3.){ SK(skin*.93) } else if(y<1.115){ SK(skin*.95) } } }
    else if(collar==5){ float ny=1.385-(front?.03*smoothstep(.08,.0,abs(x)):0.); if(y>ny){ SK(skin*.92) } else { float em=smoothstep(.035,.031,ny-y); if(front) em=max(em,smoothstep(.026,.023,abs(x))*smoothstep(1.17,1.18,y)); col=mix(col,cA2.rgb*(.7+.5*step(.5,fract((x+y)*110.))),em*.75); } float hm=smoothstep(.545,.535,y); col=mix(col,cA2.rgb,hm*.7); }
    if(((mask>>${OPT.BAG})&1)==1&&front){ float st=smoothstep(.019+fx,.019-fx,abs(abs(x)-.098-.02*(1.38-y)))*step(1.12,y); if(crSkin<.5) col=mix(col,vec3(.035,.05,.09),st); }
    if(y<.7) dust=.16*smoothstep(.62,.45,y);
    crAO*=mix(1.,.86,smoothstep(.05,.0,abs(abs(x)-.16))*smoothstep(1.2,1.3,y));
  } else if(part==${P.COLLAR}){ col=cloth(int(cA.a+.5),cA.rgb,cA2.rgb,uv,sd,fw)*(gl_FrontFacing?1.:.7); crFold=.25; }
  else if(part==${P.SKIRT}){
    if(fem>.5){ col=cloth(int(cB.a+.5),cB.rgb,cB2.rgb,uv,sd,fw); float b0=smoothstep(.915-fwidth(al),.915+fwidth(al),al); float gl=ln(al-.918,.03,.005,fwidth(al))*b0; col=mix(col,who(9).rgb,b0); col=mix(col,vec3(.50,.32,.07),gl*.75); crFold=.9; dust=.36*smoothstep(.88,1.,al); }
    else { col=cloth(int(cB.a+.5),cB.rgb,cB2.rgb,uv,sd,fw); crFold=1.0; float hm=smoothstep(.985,.99,al); col*=1.-.2*hm; dust=.34*smoothstep(.62,1.,al); }
  } else if(part==${P.LEG}){
    float hm=cB2.a; if(vBits.w>0.&&(w8.y>.5||hm>=.9||al<hm)&&int(who(9).a+.5)!=1&&collar!=4&&collar!=9){ col=cloth(int(cB.a+.5),cB.rgb,cB2.rgb,uv,sd,fw); crFold=.8; dust=.36*smoothstep(.80,1.,al)*step(.9,hm); if(cB.a<.5&&fem<.5) col*=.94+.10*n2(uv*vec2(180.,220.)); }
    else if(vBits.w<=0.&&int(who(9).a+.5)!=1){ col=cB.rgb; crFold=.5; }
    else { SK(skin*.97) dust=.38*smoothstep(.62,.98,al); }
  } else if(part==${P.FOOT}){ float t=uv.y, w=uv.x; float ft=floor(w7.w); SK(skin*.92) dust=.42; if(ft>1.5){ col=mix(vec3(.022,.018,.015),vec3(.16,.09,.05),step(.6,h1(sd+11.))); crSkin=0.; crRough=.5; dust=.30; if(t<-.02&&h1(sd+2.)>.5) dust=.2; }
      else { float toe=smoothstep(.09,.115,t); float g=min(min(abs(w+.55),abs(w+.22)),min(abs(w-.12),abs(w-.48))); col*=1.-.45*toe*smoothstep(.10,.03,g); if(ft>.5){ float st=abs(t-(.098-.085*abs(w))); float s=smoothstep(.0105,.0085,st)*step(abs(w),.985)*step(.024,R.y); col=mix(col,mix(vec3(.05,.03,.022),cB.rgb*.5,step(.6,h1(sd+4.))),s); crSkin*=1.-s; } } }
  else if(part==${P.SOLE}){ if(floor(w7.w)<.5) discard; col=mix(vec3(.12,.07,.045),vec3(.05,.10,.25),step(.72,h1(sd+4.)))*.8; dust=.35; crRough=.9; }
  else if(part==${P.VEIL}||part==${P.PALLU}){
    if(part==${P.PALLU}||sari){ col=cloth(int(cB.a+.5),cB.rgb,cB2.rgb,uv,sd,fw); float e=part==${P.PALLU}?abs(uv.x)/.12:0.; float bo=part==${P.PALLU}?max(smoothstep(.70,.73,e),smoothstep(1.48,1.50,uv.y)):max(smoothstep(.945,.955,al),smoothstep(.365,.372,abs(uv.x))*step(1.3,uv.y)); if(part==${P.VEIL}&&uv.y>1.3) bo=smoothstep(.372,.380,abs(uv.x)); col=mix(col,who(9).rgb,bo); }
    else { col=cloth(int(cC.a+.5),cC.rgb,cA2.rgb,uv,sd,fw); float bo=smoothstep(.955,.965,al); col=mix(col,cA2.rgb,bo*.6); }
    crFold=.95; if(!gl_FrontFacing) col*=.75; }
  else if(part==${P.BASKET}){ int ld=mask>>14; if(ld>0){ col=ld==1?vec3(.58,.040,.018):vec3(.02,.12,.42); crRough=.42; } else { float a=ln(uv.x,.03,.017,fw), b=ln(uv.y+.01*step(.5,fract(uv.x/.06)),.02,.013,fw); col=mix(vec3(.17,.10,.045),vec3(.46,.32,.15),clamp(a*.4+b*.7,0.,1.)); crRough=.85; } if(!gl_FrontFacing) col*=.5; }
  else if(part==${P.GOODS}){ int ld=mask>>14; if(ld>0){ vec2 g=vec2(uv.x*26.+al*3.,uv.y*22.); vec2 id=floor(g), q=fract(g); vec3 r=vec3(h2(id),h2(id+7.3),h2(id+13.1)); vec3 pk=r.x<.22?vec3(.02,.35,.12):r.x<.4?vec3(.55,.03,.10):r.x<.55?vec3(.02,.05,.10):r.x<.7?vec3(.60,.60,.62):r.x<.85?vec3(.10,.22,.55):vec3(.62,.40,.05); float e=min(min(q.x,1.-q.x),min(q.y,1.-q.y)); col=pk*(.45+.75*r.y)*smoothstep(.0,.14,e); col=mix(col,vec3(.9),smoothstep(.62,.7,q.y+.3*r.z)*step(.5,r.z)*.35); crRough=.28; crN=normalize(vNormal); crFold=1.6; }
      else { vec2 g=uv*vec2(30.,30.); vec2 id=floor(g), q=fract(g)-.5; float b=h1(sd+31.); vec3 v=b<.3?vec3(.10,.22,.035):b<.55?vec3(.52,.30,.13):b<.8?vec3(.45,.10,.03):vec3(.62,.58,.42); col=v*(.55+.7*h2(id))*(1.-1.1*dot(q,q)); crRough=.7; crFold=1.; } }
  else if(part==${P.SACK}){ col=vec3(.014,.014,.017)*(.9+.5*n2(uv*30.)); crRough=.42; crFold=1.7; if(R.y>1.36) crRough=.7; }
  else if(part==${P.BAG}){ vec3 b=h1(sd+8.)<.4?vec3(.03,.05,.13):h1(sd+8.)<.7?vec3(.20,.02,.03):vec3(.02,.02,.025); col=b*(.85+.3*n2(uv*vec2(20.,60.))); float a=abs(abs(uv.x)-3.14159); float pk=smoothstep(.008,.0,abs(al-.56))+smoothstep(.01,.0,abs(al-.86)); col*=1.-.45*pk; col=mix(col,vec3(.35),smoothstep(.010,.004,abs(al-.86))*.5); crFold=.8; crRough=.75; dust=.12; }
  else if(part==${P.SCARF}||part==${P.WRAP}){ col=cloth(7,cC.rgb,cA2.rgb,uv*vec2(1.,part==${P.WRAP}?1.6:1.),sd,fw); if(part==${P.SCARF}) col=mix(col,vec3(.62,.58,.5),smoothstep(.94,.97,al)*.7); crFold=1.1; }
  else if(part==${P.CAP}){ col=vec3(.50,.49,.46)*(h1(sd+6.)>.8?vec3(.25,.24,.24):vec3(1.)); float hl=ln(uv.x,.012,.004,fw)*ln(uv.y,.012,.004,fw); col*=1.-.5*hl; col*=1.-.12*smoothstep(.02,.0,abs(al-.8)); crRough=.95; }
  else if(part==${P.BUN}){ float s=n2(vec2(uv.x*300.,uv.y*900.+uv.x*500.)); col=who(6).rgb*(.6+.8*s); crRough=.42; }
  else if(part==${P.STOOL}){ float g=n2(vec2(uv.x*14.,uv.y*90.)+sd*9.); col=mix(vec3(.13,.085,.05),vec3(.30,.21,.13),g); dust=.2; }
  else if(part==${P.POT}){ float m=step(.5,h1(sd+17.)); col=mix(vec3(.30,.13,.07)*(.8+.4*n2(uv*30.)),vec3(.62,.62,.60),m); crRough=mix(.85,.32,m); crMetal=m*.85; col*=1.-.25*smoothstep(.012,.0,abs(al-.62)); }
  else if(part==${P.TOOL}){ col=vec3(.42,.32,.18)*(.75+.5*n2(vec2(uv.x*20.,R.y*14.))); crRough=.8; }
  if(!gl_FrontFacing&&part!=${P.VEIL}&&part!=${P.PALLU}) { col*=.5; crHasN=0.; }
  // Dust of the road on hems and feet, sun-faded cloth, a little grime.
  if(dust>0.) col=mix(col,vec3(.40,.32,.22),dust*(.40+.8*n2(uv*23.+sd*7.)));
  if(crSkin<.5&&crRough>.85) col*=.88+.24*n2(uv*9.+sd*31.);
  diffuseColor.rgb=col;
}`;

const FRAG_FAR = /* glsl */`
{
  int part=int(vPart+.5); vec4 w7=who(7), w8=who(8); vec3 skin=who(0).rgb, A=who(1).rgb, Bc=who(2).rgb, C=who(3).rgb, col=skin; float al=vBits.w; crAO=vBits.z; float code=who(9).a; vec3 R=vRest; int pa=int(who(1).a+.5), pb=int(who(2).a+.5);
  vec3 Am=pa==0?A:mix(A,who(4).rgb,.22), Bm=pb==0?Bc:mix(Bc,who(5).rgb,pb==4?.4:.3);
  if(part==${P.HEAD}){ if(code>2.5&&(al>.05||R.z<.05)) col=fract(code)>.25?Bm:C; else { col=skin*.95; float k=smoothstep(.02,.03,(R.y-1.59)-mix(.045,-.055,smoothstep(.06,-.06,R.z))+.02); col=mix(col,who(6).rgb,k); if(((int(w7.x+.5)>>${OPT.CAP})&1)==1&&R.y>1.64) col=vec3(.7); if(((int(w7.x+.5)>>${OPT.WRAP})&1)==1&&R.y>1.625) col=C; } }
  else if(part==${P.ARM}) col=al<who(4).a?Am:skin;
  else if(part==${P.TORSO}) col=int(w8.w+.5)==4?(R.x>-.05?Bm:C):Am;
  else if(part==${P.LEG}){ if(code>.5) col=code<1.5?(al<.80?Bm:skin):(code<2.5||fract(code)<.25)?(al<.46?Am:Bm):Bm; else col=(who(5).a<.9&&al>who(5).a)?skin:Bm; if(code>2.9&&int(w8.w+.5)==9) col=Am; col=mix(col,vec3(.40,.32,.22),.35*smoothstep(.6,1.,al)); }
  else if(part==${P.FOOT}) col=mix(skin,vec3(.3,.23,.16),.5);
  else if(part==${P.BASKET}) col=al>.6?vec3(.25,.27,.2):vec3(.42,.12,.05);
  diffuseColor.rgb=col*.96;
}`;

/** Materials for the crowd. shared = { tClip, tWho, tNow, uT, … } uniforms. */
export function crowdMaterials(ctx, tex, uniforms) {
  const U = { ...uniforms, tFaceN: { value: tex.faceN }, tFaceM: { value: tex.faceM }, tFolds: { value: tex.folds } };
  const make = (far) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: far ? THREE.FrontSide : THREE.DoubleSide, envMapIntensity: 1 });
    m.name = far ? 'crowdFar' : 'crowd';
    if (far) m.defines = { ...m.defines, FARLOD: 1 };
    m.onBeforeCompile = (s) => {
      ctx.atm.patch(s);
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SKIN}\nflat varying float vPart; flat varying float vWho; varying vec3 vRest; varying vec4 vBits; varying vec3 vHX, vHY;`)
        .replace('#include <beginnormal_vertex>', 'vec3 cP=position, objectNormal=normal; crowd(cP,objectNormal); vPart=aInfo.x; vWho=aId; vRest=position; vBits=vec4(uv,aInfo.zw); { mat3 M=normalMatrix*mat3(instanceMatrix)*crHead; vHX=normalize(M[0]); vHY=normalize(M[1]); }')
        .replace('#include <begin_vertex>', 'vec3 transformed=cP;')
        // Hips count as a little further from the eye than they are, so a long stride never pokes through the shirt over them.
        .replace('#include <project_vertex>', `#include <project_vertex>\n{ float hk=int(aInfo.x+.5)==${P.LEG}?.05*smoothstep(.36,.2,aInfo.w):0.; if(hk>0.){ vec4 hq=projectionMatrix*vec4(mvPosition.xy,mvPosition.z-hk,1.); gl_Position.z=hq.z/hq.w*gl_Position.w; } }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
        .replace('#include <map_fragment>', `${'{ float fa=now(1).w; if(fa<.99){ float dz=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); if(dz>fa) discard; } }'}\n${far ? FRAG_FAR : FRAG_NEAR}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=crRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=crMetal;')
        .replace('#include <normal_fragment_maps>', far ? '' : /* glsl */`
          if(crHasN>.01){ vec3 hz=cross(vHX,vHY); vec3 hn=normalize(vHX*crN.x+vHY*crN.y+hz*crN.z); normal=normalize(mix(normal,hn,crHasN)); }
          else if(crFold>0.){ int pp=int(vPart+.5); vec2 fu=vBits.xy*((pp==${P.SKIRT}||pp==${P.VEIL}||pp==${P.PALLU}||(pp==${P.TORSO}&&vRest.y<.95))?vec2(2.6,.42):vec2(1.9,1.35))+who(0).a*7.; vec4 ft=texture2D(tFolds,fu); vec2 nx=(ft.xy*2.-1.)*crFold; vec3 up=vec3(viewMatrix[1].x,viewMatrix[1].y,viewMatrix[1].z); vec3 T=normalize(cross(up,normal)+vec3(1e-4)), Bt=cross(normal,T); normal=normalize(normal+T*nx.x+Bt*nx.y); crAO*=mix(1.,.62+.62*ft.b,min(crFold,1.)*.8); }`)
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=mix(vec3(crAO),pow(vec3(crAO),vec3(.80,.97,1.05)),crSkin); reflectedLight.indirectSpecular*=crAO; reflectedLight.directDiffuse*=mix(1.,crAO,.45); reflectedLight.directSpecular*=crAO;');
    };
    m.customProgramCacheKey = () => m.name;
    return m;
  };
  const depth = () => {
    const m = new THREE.MeshDepthMaterial();
    m.name = 'crowdFarDepth';
    m.defines = { ...m.defines, FARLOD: 1 };
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SKIN}`).replace('#include <begin_vertex>', 'vec3 transformed=position, cN=normal; crowd(transformed,cN); transformed-=cN*.018*smoothstep(.12,.5,position.y);'); };
    m.customProgramCacheKey = () => m.name;
    return m;
  };
  return { near: make(false), far: make(true), farDepth: depth() };
}

// ------------------------------------------------------------------ wardrobe
const lin = (() => { const c = new THREE.Color(); return (hex) => { c.set(hex); return [c.r, c.g, c.b]; }; })();
const SKINS = ['#a97a56', '#b5865f', '#c2946c', '#9a6b4a', '#8a5d42', '#cfa27b', '#ad7d59', '#7a5039'].map(lin);
const SHIRTS = ['#9c9a86', '#c9c3b0', '#6d7f93', '#8c2f33', '#7a3b45', '#4d6a57', '#b9a37c', '#3c4a63', '#a8a9a4', '#d8d3c4', '#5a4a72', '#93703f', '#2f3b3a', '#b55b46', '#7fa0b5', '#c7b34d', '#5b6b3a'];
const DARKS = ['#5b5c57', '#3d4756', '#4a3a34', '#2b3440', '#6d4a3a', '#33473a'];
const LUNGIS = [['#3c5a86', '#a8bcc9'], ['#2f5b50', '#c1c9a0'], ['#7b3440', '#d3b3a0'], ['#5b4a78', '#d0a95a'], ['#46505c', '#b5b2a4'], ['#8a5a36', '#d8c49a'], ['#2e6a7a', '#c9d2c4'], ['#6a2f58', '#5fa0a8'], ['#27394f', '#7ea0b8'], ['#8c7a55', '#40546a']];
const PANTS = ['#23262b', '#2d3645', '#3c3a36', '#4b5563', '#5c5140', '#1c2a3f', '#6b6656'];
const SARIS = [['#a8324a', '#e0b45a', '#5a1a30'], ['#2f7a5c', '#dcc56a', '#8c2438'], ['#c8762c', '#7a2430', '#7a2430'], ['#3a5a9a', '#d8c9a0', '#b03a4a'], ['#8a3a7a', '#e6c98a', '#3c2a6a'], ['#d4b04a', '#a03a2a', '#7a2a24'], ['#5c8a94', '#e4dcc4', '#a8485a'], ['#b85a6a', '#f0dcc0', '#6a2440'], ['#6a7a3a', '#e0d09a', '#7a3020'], ['#d8d2c2', '#8a2a34', '#8a2a34'], ['#7a2a2a', '#d8a860', '#2a4a3a']];
const KAMEEZ = [['#c86a74', '#d9824e', '#e8b04a'], ['#4a8a8a', '#e0dcc8', '#d8748a'], ['#7a4a90', '#e8c0d0', '#c8a0d0'], ['#c8a038', '#7a3a3a', '#a03a3a'], ['#3a6a9a', '#e8e0d0', '#e0e0e0'], ['#a83a4a', '#e8d0a0', '#2a2a2a'], ['#6a8a4a', '#f0e8c8', '#e8c860'], ['#d88a9a', '#8a3a5a', '#8a3a5a'], ['#e0d8c8', '#4a7a6a', '#4a8a7a']];
const BURQAS = ['#17181c', '#1b2030', '#2a1f28', '#22302e', '#38302a', '#2f3440'];
const HAIR = lin('#0c0908'), GREY = lin('#8d8a84');

const bit = (...names) => names.reduce((m, n) => m | (1 << OPT[n]), 0);
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const vary = (c, r, k = 0.16) => { const m = 1 - k + 2 * k * r(), w = (r() - 0.5) * 0.06; return [Math.min(0.8, c[0] * m * (1 + w)), Math.min(0.8, c[1] * m), Math.min(0.8, c[2] * m * (1 - w))]; };

/**
 * Dresses a person. want = { type?, extras?: ['LOAD', …], uniform?, red? }.
 * type: man | oldman | labourer | clerk | elder (white panjabi) | woman | oldwoman | girlwoman (salwar) | veiled | boy | girl | schoolboy | schoolgirl | redman | maroonboy | pinkwoman.
 * Returns { kind, scale, female, child, rows: Float32Array(WHO_W * 4) }.
 */
export function dress(rng, want = {}) {
  const t = want.type || 'man', r = new Float32Array(WHO_W * 4), row = (i, a, w) => { r[i * 4] = a[0]; r[i * 4 + 1] = a[1]; r[i * 4 + 2] = a[2]; r[i * 4 + 3] = w; };
  const child = /^(boy|girl|school|maroon)/.test(t) && t !== 'girlwoman', female = /woman|girl|veiled/.test(t);
  let kind, scale, age = 0.12 + 0.35 * rng(), A = lin(rng.pick(SHIRTS)), A2 = lin(rng.pick(DARKS)), Bq = lin(rng.pick(PANTS)), B2 = Bq, C = lin(rng.pick(['#b8483a', '#3a6a4a', '#c9a040', '#4a5a8a', '#c8c0a8'])), C2 = C;
  let pA = 0, pB = 0, pC = 0, sleeve = 0.367, hem = 1, collar = 0, mask = 0, beard = 0, moust = 0, foot = 1, headScale = 1.035, hairT = 0.013 + 0.012 * rng(), fat = rng.range(-0.07, 0.05), code = 0;
  if (t === 'oldman' || t === 'oldwoman') age = rng.range(0.72, 1); else if (t === 'elder') age = rng.range(0.4, 0.95);
  if (!female && !child) { moust = rng() < 0.42 ? 0.45 : 0; beard = rng() < 0.3 ? rng.range(0.35, 0.7) : rng() < 0.6 ? 0.16 : 0; }
  const pattern = () => { const q = rng(); return q < 0.4 ? 0 : q < 0.72 ? 1 : q < 0.9 ? 3 : 7; };
  const lungi = () => { const l = rng.pick(LUNGIS); Bq = lin(l[0]); B2 = lin(l[1]); pB = rng() < 0.62 ? 2 : rng() < 0.6 ? 4 : 7; code = 1; };

  if (t === 'redman') { // the hawker from the video: red shirt, banded lungi, red tub on his head, black sack
    kind = 'lungi'; scale = 0.98; age = 0.62; A = lin('#a3161c'); A2 = lin('#7a1014'); Bq = lin('#6a3038'); B2 = lin('#2a8088'); pB = 4; code = 1; sleeve = 0.945; mask = bit('COLLAR', 'LOAD', 'SACK') | (1 << 14); hem = 0.98; fat = -0.02; beard = 0.16; foot = 1;
  } else if (t === 'maroonboy') { kind = 'trousers'; scale = 0.875; headScale = 1.07; age = 0; A = lin('#7c3b49'); A2 = lin('#5a2734'); pA = 3; Bq = lin('#17181b'); B2 = lin('#b8b8b4'); sleeve = 0.945; mask = bit('COLLAR'); fat = -0.09; hairT = 0.016;
  } else if (t === 'pinkwoman') { kind = 'salwar'; scale = 0.925; age = 0.3; A = lin('#c06a72'); A2 = lin('#a04a58'); Bq = lin('#a85a66'); C = lin('#d9824e'); mask = bit('VEIL'); collar = 5; sleeve = 0.945; code = 3.1; fat = 0;
  } else if (t === 'man' || t === 'oldman' || t === 'labourer') {
    kind = 'lungi'; scale = rng.range(0.94, 1.03); lungi(); hem = t === 'labourer' ? rng.range(0.62, 0.86) : rng.range(0.9, 1.06); pA = pattern();
    const v = rng(); if (t === 'labourer' ? v < 0.5 : v < 0.2) { collar = 2; sleeve = 0; A = lin('#c9c5b6'); A2 = A; pA = 0; } else if (v < (t === 'labourer' ? 0.85 : 0.5)) { collar = 1; pA = rng() < 0.3 ? 3 : 0; } else { collar = 0; mask |= bit('COLLAR'); sleeve = rng() < 0.4 ? 0.945 : rng() < 0.5 ? 0.62 : 0.367; }
    if (t === 'oldman') { hairT = 0.006; if (rng() < 0.4) { beard = 1 + rng.range(0.2, 0.8); mask |= rng() < 0.7 ? bit('CAP') : 0; } } if (t === 'labourer') fat = rng.range(-0.1, 0); else if (rng() < 0.3 && t !== 'oldman') mask |= bit('SCARF');
    foot = rng() < (t === 'labourer' ? 0.55 : 0.14) ? 0 : 1;
  } else if (t === 'clerk') {
    kind = 'trousers'; scale = rng.range(0.95, 1.05); pA = pattern(); Bq = vary(Bq, rng); B2 = Bq; hem = 1; foot = rng() < 0.5 ? 2 : 1; fat = rng.range(-0.07, 0.11);
    if (rng() < 0.33) { collar = 1; pA = rng() < 0.3 ? 3 : 0; } else { mask = bit('COLLAR'); sleeve = rng() < 0.62 ? 0.945 : 0.367; }
  } else if (t === 'elder') { kind = 'panjabi'; scale = rng.range(0.95, 1.02); A = lin(rng.pick(['#e2dfd4', '#dcd6c6', '#e6e4dc', '#c9d2d4', '#cfc6ae', '#8f9f9a'])); A2 = mixc(A, [0.3, 0.27, 0.22], 0.4); Bq = lin(rng.pick(['#dad6c8', '#e0ddd2'])); B2 = Bq; mask = bit('COLLAR') | (rng() < 0.85 ? bit('CAP') : 0); collar = 3; sleeve = 0.945; code = 2; beard = rng() < 0.72 ? 1 + rng.range(0.1, 1) : 0.3; hairT = 0.007; fat = rng.range(-0.04, 0.12); foot = rng() < 0.3 ? 2 : 1;
  } else if (t === 'woman' || t === 'oldwoman') {
    kind = 'sari'; scale = rng.range(0.89, 0.955); const s = rng.pick(SARIS); Bq = vary(lin(s[0]), rng); B2 = lin(s[1]); C2 = lin(s[2]); C = lin(rng.pick(['#7a2430', '#2a3a5a', '#3a5a3a', '#c8b48a', '#5a2a4a', '#1c1c20'])); pB = [0, 0, 5, 6, 8, 5][Math.floor(rng() * 6)]; collar = 4; hem = 1; if (t === 'oldwoman') { Bq = mixc(Bq, [0.6, 0.57, 0.5], 0.62); B2 = mixc(B2, [0.5, 0.45, 0.4], 0.4); pB = 0; }
    const veil = rng() < (want.city ? 0.4 : 0.74); mask = veil ? bit('VEIL') : bit('PALLU', 'BUN'); code = veil ? 3.6 : 2.6; hairT = veil ? 0.002 : 0.008; foot = rng() < 0.2 ? 0 : 1; fat = rng.range(-0.05, 0.1);
  } else if (t === 'girlwoman') { kind = 'salwar'; scale = rng.range(0.89, 0.96); const k = rng.pick(KAMEEZ); A = vary(lin(k[0]), rng); A2 = lin(k[1]); C = lin(k[2]); Bq = rng() < 0.5 ? mixc(A, [0.1, 0.1, 0.1], 0.35) : lin(k[1]); B2 = Bq; pA = [0, 5, 6, 8, 5][Math.floor(rng() * 5)]; pC = rng() < 0.3 ? 8 : 0; collar = 5; sleeve = rng() < 0.6 ? 0.945 : 0.62; mask = rng() < 0.68 ? bit('VEIL') : bit('BUN'); code = mask & bit('VEIL') ? 3.1 : 2; hairT = code > 3 ? 0.002 : 0.010; if (want.city && rng() < 0.3) mask |= bit('BAG');
  } else if (t === 'veiled') { kind = 'burqa'; scale = rng.range(0.89, 0.95); A = lin(rng.pick(BURQAS)); A2 = mixc(A, [0.3, 0.25, 0.2], 0.25); C = rng() < 0.7 ? A : lin(rng.pick(['#4a3a4a', '#6a5a4a', '#3a4a5a'])); Bq = A; B2 = A; collar = rng() < 0.45 ? 9 : 6; sleeve = 0.99; code = 3.1; hairT = 0.001;
  } else if (t === 'boy') { kind = 'trousers'; scale = rng.range(0.6, 0.84); headScale = 1 + (0.98 - scale) * 0.55; age = 0; collar = rng() < 0.6 ? 1 : 0; if (!collar) mask = bit('COLLAR'); pA = rng() < 0.3 ? 3 : 0; A = lin(rng.pick(['#c8a03a', '#3a6a9a', '#a83a34', '#4a8a5a', '#d0ccc0', '#7a4a8a', '#c86a3a', '#2f4a5a'])); Bq = lin(rng.pick(PANTS)); B2 = Bq; hem = rng() < 0.62 ? 0.47 : 1; fat = rng.range(-0.1, -0.02); foot = rng() < 0.5 ? 0 : 1; hairT = 0.012;
  } else if (t === 'girl') { kind = 'salwar'; scale = rng.range(0.6, 0.82); headScale = 1 + (0.98 - scale) * 0.55; age = 0; const k = rng.pick(KAMEEZ); A = lin(k[0]); A2 = lin(k[1]); C = lin(k[2]); Bq = lin(k[1]); B2 = Bq; pA = [0, 5, 6, 5][Math.floor(rng() * 4)]; collar = 5; mask = bit('BUN'); code = 2; hairT = 0.012; fat = -0.07; foot = rng() < 0.4 ? 0 : 1;
  } else if (t === 'schoolboy') { kind = 'trousers'; scale = rng.range(0.74, 0.93); headScale = 1 + (0.98 - scale) * 0.5; age = 0; A = lin('#dcdcd6'); A2 = lin('#22304a'); Bq = lin('#1f2c47'); B2 = Bq; collar = 7; mask = bit('COLLAR', 'BAG'); foot = 2; fat = -0.07; hairT = 0.012;
  } else { kind = 'salwar'; scale = rng.range(0.74, 0.92); headScale = 1 + (0.98 - scale) * 0.5; age = 0; A = lin(rng.pick(['#2f5a8a', '#2f5a8a', '#2a6a5a'])); A2 = lin('#e0e0dc'); Bq = lin('#dcdcd6'); B2 = Bq; C = lin('#e4e4de'); collar = 5; sleeve = 0.62; mask = (rng() < 0.6 ? bit('VEIL') : bit('BUN')) | bit('BAG'); code = mask & bit('VEIL') ? 3.1 : 2; foot = 2; fat = -0.06; hairT = 0.008; }

  if (want.extras) for (const e of want.extras) mask |= 1 << OPT[e];
  if ((mask & bit('LOAD')) && !(mask >> 14)) mask |= rng.pick([0, 0, 0, 1, 2]) << 14; // basket of produce, red tub or blue tub
  if (mask & bit('LOAD', 'WRAP')) { mask &= ~bit('CAP'); hairT = Math.min(hairT, 0.004); }
  if (mask & bit('CAP')) hairT = Math.min(hairT, 0.004);
  const skin = vary(rng.pick(SKINS), rng, 0.1), hair = mixc(HAIR, GREY, age > 0.55 ? Math.min(1, (age - 0.5) * 1.9) * rng.range(0.6, 1) : 0);
  if (!/^(red|maroon|pink|school|elder|veiled)/.test(t)) { A = vary(A, rng); C = vary(C, rng); }
  // Washed, sun-faded cotton is duller than the dye chart: pull brights down and in.
  const worn = (c) => { const g = 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2]; return c.map((v) => { const u = v + (g - v) * 0.16; return (u * 0.92) / (1 + 0.62 * u); }); };
  A = worn(A); A2 = worn(A2); Bq = worn(Bq); B2 = worn(B2); C = worn(C); C2 = worn(C2);
  row(0, skin, rng()); row(1, A, pA); row(2, Bq, pB); row(3, C, pC); row(4, A2, sleeve); row(5, B2, hem); row(6, hair, hairT);
  row(7, [mask, beard, headScale], foot + moust); row(8, [age, female ? (kind === 'sari' ? 2 : 1) : 0, fat], collar); row(9, C2, code);
  return { kind, scale, female, child, type: t, rows: r, tall: 1.7 * scale };
}
