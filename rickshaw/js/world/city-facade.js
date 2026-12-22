// Materials for the town. One facade shader draws every wall: painted plaster
// with rain streaks, windows with real depth, grilles, curtains and rooms
// behind the glass, open shops with stocked shelves, roller shutters, curtain
// walls, pavement and kerbs. All of it is worked out per pixel from a few
// numbers per wall cell, so it is sharp at arm's length and calm far away.

import * as THREE from 'three';

const FAC_GLSL = /* glsl */`
uniform sampler2D tNz;
varying vec3 vWP, vWN; varying vec4 vLoc, vCel; varying vec2 vFuv;
float fh(float n){ return fract(sin(n*91.3458)*4753.5453); }
float fh(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
// Share of a repeating bar (duty d) covered by a pixel w wide: thin bars fade to an even tone far away.
float pulse(float x, float w, float d){ w=max(w,1e-4); float a=x-w*.5,b=x+w*.5; return ((floor(b)*d+min(fract(b),d))-(floor(a)*d+min(fract(a),d)))/w; }
float aa(float x, float w){ return clamp(x/w+.5,0.,1.); }
vec3 hue(float h){ return .5+.5*cos(6.2832*(h+vec3(0.,.33,.67))); }
// Where a ray entering at p with slope sl lands inside a box room. Returns x, y, depth, face (0 back, 1 side, 2 ceiling, 3 floor).
vec4 room(vec2 p, vec2 sl, float rw, float y0, float y1, float rd){
  float tx=abs(sl.x)<1e-4?1e3:((sl.x>0.?rw:-rw)-p.x)/sl.x, ty=abs(sl.y)<1e-4?1e3:((sl.y>0.?y1:y0)-p.y)/sl.y, t=max(min(rd,min(tx,ty)),0.); // never behind the pane: the light falls off with exp(-t)
  return vec4(p+sl*t,t,t>=rd?0.:t>=tx-1e-4?1.:sl.y>0.?2.:3.);
}
// What a pane mirrors: the sky, and the dark line of buildings across the street.
vec3 mirror(vec3 R){ vec3 s=atmSky(normalize(vec3(R.x,max(R.y,.02),R.z))); float a=atan(R.x,R.z)*5.; float hz=.16+.30*fh(vec2(floor(a),3.))*step(.2,fract(a)); float b=1.-smoothstep(hz-.05,hz+.05,R.y); return mix(s,uHorizon*vec3(.34,.31,.27)*(.75+.5*fh(vec2(floor(a),7.))),b*.92); }
// Goods on a shelf: kraft, white and dull print colours, not a paint box.
vec3 goods(float h){ vec3 c=hue(h*7.3)*vec3(.62,.50,.42)+.05; c=mix(vec3(dot(c,vec3(.34))),c,.85); float t=fract(h*13.7); c=t<.24?vec3(.60,.56,.46):t<.40?vec3(.27,.17,.095):t<.5?vec3(.07,.065,.06):c; return c*(.45+.75*fract(h*29.3)); }
vec3 facPaint(vec3 paint, vec3 pl, vec4 nz, float run, float run2, float topD, float y, float care){
  pl=mix(vec3(dot(pl,vec3(.34)))*.35+vec3(.52,.51,.485),pl,.5); vec3 c=paint*pl*1.2; float l=dot(c,vec3(.3,.5,.2)); c=mix(c,l*vec3(1.05,1.,.92),.10+.30*nz.r);
  float s=smoothstep(.52,.86,run*.56+run2*.26+.36*exp(-topD*1.15)+(nz.r-.5)*1.05)*care;
  c=mix(c,vec3(.060,.056,.048)+c*.10,s*(.24+.54*exp(-topD*.42)));
  float damp=smoothstep(.30,.95,exp(-max(y,0.)*.95)*(.55+.9*nz.r)); c=mix(c,vec3(.235,.190,.135)*(.6+.8*run2),damp*.62*(.35+.65*care));
  return c;
}
`;

const FAC_MAIN = /* glsl */`
  int kd=int(vCel.x+.5); float sd=vCel.y, topD=vCel.z; int st=int(vCel.w+.5); float care=(st&256)!=0?.32:1.;
  vec3 N0=normalize(vWN), V=vWP-cameraPosition; float vd=length(V); vec3 paint=vColor.rgb, pl=diffuseColor.rgb;
  vec2 q0=abs(N0.y)>.6?vWP.xz:vFuv;
  vec4 nz=texture2D(tNz,q0*vec2(.093,.081)+sd*.37); bool up=abs(N0.y)>.6; float run=up?nz.r:texture2D(tNz,vec2(q0.x*.31+sd*.7,q0.y*.022+sd)).g, run2=up?texture2D(tNz,q0*.31+sd).r:texture2D(tNz,vec2(q0.x*1.13+.3,q0.y*.083+sd)).g, fine=texture2D(tNz,q0*.83).b;
  vec2 fw=max(fwidth(vLoc.xy),vec2(1e-4)), fu=max(fwidth(vFuv),vec2(1e-4)); float fm=max(fw.x,fw.y);
  vec3 E=vec3(0.), nAdd=vec3(0.); float rough=.93, flat_=0., spec=1.; vec3 c;
  vec3 sky=(uHorizon*.7+uZenith*.3);
  if(kd==9){ // bare concrete
    c=paint*(.70+.62*nz.r)*(.86+.28*fine); c*=1.-.35*smoothstep(.52,.80,run*.7+run2*.3+.3*exp(-topD*1.4)); c*=1.-.18*pulse(vFuv.y/1.22,fu.y/1.22,.012); rough=.95;
  } else if(kd==8){ // bare brick infill, thin mortar
    vec2 g=vec2(vFuv.x/.25,vFuv.y/.078); float rw=floor(g.y); g.x+=mod(rw,2.)*.5; vec2 id=vec2(floor(g.x),rw); float far=smoothstep(.03,.10,fu.y); float h=mix(fh(id+floor(sd*61.)),.5,far); float mo=max(pulse(g.x,fu.x/.25,.05),pulse(g.y,fu.y/.078,.15));
    c=paint*(.62+.62*h)*(.75+.5*fine); c=mix(c,vec3(.36,.33,.28)*(.7+.5*fine),mo*.8); c=mix(c,vec3(.33,.30,.25),smoothstep(.55,.85,nz.r*.6+run2*.4)*.45); nAdd=vec3((fh(id+2.)-.5)*.12,(fract(g.y)<.15?.5:0.)*(1.-far),0.); rough=.95;
  } else if(kd==10){ // flat roof: grey, blotched, moss in the wet corners
    float w=smoothstep(.45,.70,nz.r); c=paint*(.62+.6*texture2D(tNz,vWP.xz*.037).r)*(.85+.3*fine); c=mix(c,vec3(.075,.078,.062),w*.55); c=mix(c,vec3(.10,.12,.05),smoothstep(.62,.8,texture2D(tNz,vWP.zx*.05+.4).r)*.5); rough=.96;
  } else if(kd==14){ // pavement tiles
    vec2 t=vFuv/.30, id=floor(t); float far=smoothstep(.05,.2,fu.x); float j=max(pulse(t.x,fu.x/.3,.055),pulse(t.y,fu.y/.3,.055));
    float h=fh(id+floor(sd*97.)); vec3 a=paint; float pat=mod(id.x+id.y,2.); int tp=st&3; if(tp==1) a=mix(paint,vec3(.40,.17,.11),pat*.75); if(tp==2) a=mix(paint,vec3(.50,.36,.10),step(abs(t.y-5.5),1.)*.8); if(tp==3) a=mix(paint,vec3(.33,.16,.11),step(.5,fh(vec2(floor(t.x/4.),floor(t.y/4.))))*.6);
    a*=.74+.42*mix(h,.5,far); float gone=(1.-far)*step(h,.035+.10*smoothstep(.55,.75,nz.r)); vec3 dust=vec3(.43,.36,.26)*(.7+.5*fine);
    c=mix(a,dust*.55,j*.75); c=mix(c,dust*(.72+.4*fine),gone); float d=smoothstep(.40,.72,nz.r*.75+run2*.25+.12*fine)*.8+.16; c=mix(c,dust,d*.72); c*=1.-.45*smoothstep(.62,.80,texture2D(tNz,vWP.xz*.21+.17).r);
    c*=.82+.36*fine; nAdd=vec3((fh(id+3.)-.5)*.05,(fh(id+5.)-.5)*.05,0.)*(1.-far); rough=.92; if(N0.y<.6) c=vec3(.30,.27,.22)*(.7+.6*fine);
  } else if(kd==15){ // kerb stones, some still showing their black and white paint
    float s=fract(vFuv.x*.5+sd); float stone=pulse(vFuv.x/.9,fu.x/.9,.022); c=vec3(.42,.40,.36)*(.7+.6*nz.r)*(.8+.4*fine);
    if((st&3)>0){ float bw=pulse(vFuv.x/1.2+sd,fu.x/1.2,.5); vec3 pc=(st&3)==2?mix(vec3(.50,.36,.05),vec3(.05),bw):mix(vec3(.66,.65,.60),vec3(.05),bw); c=mix(c,pc*(.75+.4*fine),smoothstep(.62,.40,nz.r*.6+run2*.3+fine*.2)*.85); }
    c=mix(c,vec3(.40,.34,.25),smoothstep(.45,.8,nz.r+.2*fine)*.5); c*=1.-stone*.6; c*=.92+.1*s; rough=.9;
  } else {
    c=facPaint(paint,pl,nz,run,run2,topD,vFuv.y,care);
    if(kd!=0){
      vec3 U=vec3(N0.z,0.,-N0.x); float vn=max(-dot(V,N0),.035*vd); vec2 sl=clamp(vec2(dot(V,U),V.y)/vn,-14.,14.);
      vec2 p=vLoc.xy, hs=vLoc.zw; float mask=min(aa(hs.x-abs(p.x),fw.x),aa(hs.y-abs(p.y),fw.y)); float far=smoothstep(.09,.26,fm);
      // Dirt runs from the sill corners and soot over the lintel.
      float below=-hs.y-p.y; if(below>0.&&kd!=5&&kd!=6&&kd!=13){ float xs=exp(-abs(abs(p.x)-hs.x)*7.)+.30*step(abs(p.x),hs.x); c*=1.-.62*xs*exp(-below*1.5)*smoothstep(.34,.62,run2*.7+run*.3); }
      float rim=max(abs(p.x)-hs.x,abs(p.y)-hs.y); if((st&64)!=0&&kd!=5&&kd!=6) c=mix(c,mix(c,vec3(.70,.69,.64)*pl*1.1,.75),aa(.11-rim,fm)); // painted surround
      if(mask>0.){
        vec3 w=vec3(.05), we=vec3(0.); float wr=.9; int tint=st&3, gr=(st>>2)&3; vec3 frameC=(st&16)!=0?vec3(.060,.045,.035):(st&32)!=0?vec3(.62,.62,.60):vec3(.40,.41,.42);
        vec3 lamp=fract(sd*13.7)<.74?vec3(.80,.93,1.):vec3(1.,.66,.34); float lit=step(.50,fract(sd*37.71))*uNight;
        if(kd==1||kd==3||kd==4){
          bool wall=kd==4; float dep=wall?.02:.12; vec2 g=p+sl*dep; vec2 e=hs-abs(g); bool rev=min(e.x,e.y)<0.;
          if(rev&&far<.95){ w=paint*pl*(e.y<e.x?(g.y>0.?.30:.98):.62)*.95; }
          else {
            float n=wall?max(1.,floor(hs.x*2./1.25+.5)):hs.x>1.2?3.:hs.x>.45?2.:1.; float pw=2.*hs.x/n, px=g.x+hs.x, k=clamp(floor(px/pw),0.,n-1.), fx=px-k*pw; float rows=wall?2.:hs.y>.72?1.:0.; float yy=wall?fract((g.y+hs.y)/(hs.y))*hs.y:g.y;
            float fr=wall?.032:.042; float ed=min(min(fx,pw-fx),wall?min(yy,hs.y-yy):min(e.y,rows>.5?abs(g.y-hs.y*.46)+fr*.4:9.)); float fm1=1.-aa(ed-fr,fm);
            float pid=k+(wall?floor((g.y+hs.y)/hs.y)*7.:0.); float hp=fh(sd*57.+pid*3.1);
            vec3 tc=tint==0?vec3(.66,.72,.70):tint==1?vec3(.26,.50,.42):tint==2?vec3(.24,.42,.62):vec3(.32,.26,.20);
            // Room, seen through the pane.
            vec3 ic=vec3(.05); vec3 ie=vec3(0.);
            float amb=dot(sky,vec3(.33));
            { vec4 H=room(g,sl,wall?hs.x*2.2:hs.x+.8,wall?-hs.y+.1:-hs.y-.95,wall?hs.y-.25:hs.y+.42,wall?5.5:3.3); vec3 rc=mix(vec3(.62,.55,.42),vec3(.36,.50,.44),step(.5,fract(sd*7.3))); if(fract(sd*3.3)<.3) rc=vec3(.55,.40,.38);
              rc*=H.w<.5?.85:H.w<1.5?.62:H.w<2.5?1.1:.30; if(H.w<.5&&!wall){ float cb=step(abs(H.x-(fract(sd*21.)-.5)*hs.x*1.4),.5)*step(H.y,-hs.y+.75); rc=mix(rc,vec3(.13,.075,.045),cb*.85); }
              ic=rc*amb*.16*exp(-H.z*.5); ie=rc*lamp*lit*1.15/(1.+H.z*.18); if(H.w>1.5&&H.w<2.5) ie+=lamp*lit*step(abs(H.z-1.4),.08)*step(abs(H.x),.6)*3.;
              if(wall){ float rl=step(.55,fh(vec2(floor(sd*97.)+floor(p.x/3.),floor(vFuv.y/3.05))))*uNight; ie=rc*vec3(.82,.93,1.)*rl*.8/(1.+H.z*.2)+(H.w>1.5&&H.w<2.5?vec3(.9,.97,1.)*rl*pulse(H.z/1.4,.02,.14)*step(.05,H.z)*1.6:vec3(0.)); } }
            if(!wall){ vec2 gc=g+sl*.09; float a=fract(sd*3.71); float cv=a<.28?0.:hs.x*(.18+.95*fract(sd*5.3)); float one=step(.62,fract(sd*9.1)); float ed2=one>.5?(gc.x+hs.x)-cv*1.3:cv-(hs.x-abs(gc.x)); float cu=one>.5?1.-aa(ed2,fm*2.):aa(ed2,fm*2.); cu*=step(.28,a)*(kd==3?0.:1.);
              vec3 cc=mix(vec3(.62,.56,.42),hue(fract(sd*17.3))*vec3(.62,.52,.46),.62); cc*=.70+.30*sin(gc.x*46.+sin(gc.x*8.+sd*40.)*2.)*(1.-far); if(fract(sd*29.)<.35) cc*=.75+.5*step(.55,texture2D(tNz,gc*1.9+sd).b);
              ic=mix(ic,cc*amb*.30,cu); ie=mix(ie,cc*lamp*lit*.55,cu); }
            vec3 Nw=normalize(N0+U*(hp-.5)*(wall?.05:.035)+vec3(0.,(fract(hp*7.)-.5)*(wall?.05:.03),0.)); vec3 R=reflect(V/vd,Nw); float fr0=wall?(tint==0?.20:.30):tint==0?.08:.17; float F=fr0+(1.-fr0)*pow(1.-clamp(dot(-V/vd,Nw),0.,1.),5.);
            vec3 mir=mirror(R)*mix(vec3(1.),tc*1.9,wall?.75:.45); we=(ic+ie)*tc*1.25*(1.-F)+mir*F; w=vec3(.012); wr=.10;
            float dirt=smoothstep(.35,.75,nz.r*.6+fine*.35)*.30; w=mix(w,vec3(.30,.27,.22),dirt); we*=1.-dirt; wr=mix(wr,.7,dirt);
            w=mix(w,frameC*(.8+.4*fine),fm1); we*=1.-fm1; wr=mix(wr,.45,fm1); if(!wall&&min(e.x,e.y)<.05) { w*=.8; }
            flat_=1.;
          }
          if(kd==1&&gr>0){ vec2 b=p+sl*.03; float gv; vec2 f2=fw; if(gr==1) gv=max(pulse(b.x/.105,f2.x/.105,.13),pulse(b.y/.42+.3,f2.y/.42,.055)); else if(gr==2) gv=max(pulse(b.x/.26,f2.x/.26,.07),pulse(b.y/.13,f2.y/.13,.13)); else { vec2 r=vec2(b.x+b.y,b.x-b.y); gv=max(max(pulse(r.x/.27,f2.x/.24,.075),pulse(r.y/.27,f2.x/.24,.075)),pulse(b.x/.54,f2.x/.54,.04)); }
            if(max(abs(b.x)-hs.x,abs(b.y)-hs.y)<0.){ vec3 gc=(st&128)!=0?vec3(.10,.24,.17):(st&32)!=0?vec3(.55,.55,.52):vec3(.075,.068,.06); w=mix(w,gc*(.7+.5*fine),gv); we*=1.-gv; wr=mix(wr,.6,gv); } }
        } else if(kd==2){ // timber door
          vec2 g=p+sl*.10, e=hs-abs(g); if(min(e.x,e.y)<0.) w=paint*.55; else { float pn=max(step(min(e.x,e.y),.07),max(1.-smoothstep(.02,.03,abs(g.x)),1.-smoothstep(.03,.045,abs(g.y+.1)))); vec3 dc=fract(sd*5.)<.5?vec3(.16,.085,.045):fract(sd*5.)<.75?vec3(.10,.20,.17):vec3(.30,.29,.26); w=dc*(.65+.6*run2)*(1.-.28*pn); wr=.6; }
        } else if(kd==7){ // old louvred shutters
          vec2 g=p+sl*.03, e=hs-abs(g); float ax=abs(g.x); float open=step(.72,fract(sd*19.)); if(min(e.x,e.y)<0.) w=paint*.5;
          else { float stile=max(1.-aa(min(min(e.x,e.y),ax)-.055,fm),1.-aa(abs(g.y)-.045,fm)); float s=fract(g.y/.052); float lf=1.-smoothstep(.02,.06,fw.y); vec3 lc=(st&128)!=0?vec3(.085,.19,.145):(st&16)!=0?vec3(.18,.10,.055):vec3(.15,.24,.29); w=lc*(.55+.75*run2)*mix(.8,.42+.75*s,lf*(1.-stile)); w=mix(w,vec3(.36,.33,.28),smoothstep(.60,.72,nz.r*.5+fine*.5)*.5); nAdd=vec3(0.,(s-.4)*.8*lf*(1.-stile),0.); if(open>.5&&g.x>0.&&stile<.5){ w=vec3(.02); we=vec3(.5,.42,.3)*lamp*lit*.6; } wr=.75; }
        } else if(kd==6){ // roller shutter
          vec2 g=p+sl*.10, e=hs-abs(g); if(min(e.x,e.y)<0.) w=paint*pl*(e.y<e.x?.25:.5); else {
            float rib=.082, f=g.y/rib, lf=1.-smoothstep(.015,.05,fw.y), h=cos(f*6.2832); float t=fract(sd*7.77); vec3 sc=t<.42?vec3(.40,.41,.41):t<.60?vec3(.12,.24,.36):t<.75?vec3(.13,.30,.22):t<.88?vec3(.34,.13,.10):vec3(.44,.38,.24);
            w=sc*(.72+.24*h*lf)*(.72+.5*run2); float ru=smoothstep(.52,.74,run2*.55+nz.r*.3+.22*exp(-(g.y+hs.y)*2.2)); w=mix(w,vec3(.17,.088,.045)*(.6+.8*fine),ru*.75); w*=1.-.55*step(g.y+hs.y,.07); w=mix(w,vec3(.09),step(abs(g.x),.09)*step(abs(g.y+hs.y-.13),.05)); nAdd=vec3(0.,sin(f*6.2832)*.55*lf,0.); wr=.55; flat_=.7; }
        } else if(kd==13){ // collapsible steel gate with the stair behind it
          vec2 g=p+sl*.12; vec4 H=room(p+sl*.14,sl,hs.x+.2,-hs.y,hs.y+.1,3.); vec3 rc=vec3(.46,.42,.34)*(H.w<.5?(.6+.4*step(.5,fract((H.y+hs.y)/.34))):H.w>2.5?.4:.8); we=rc*(dot(sky,vec3(.33))*.17*exp(-H.z*.6)+vec3(1.,.78,.5)*uNight*.55/(1.+H.z*.6)); w=vec3(.01);
          float gv=max(pulse(g.x/.115,fw.x/.115,.24),max(pulse((g.x+g.y*.55)/.23,fm/.2,.12),pulse((g.x-g.y*.55)/.23,fm/.2,.12))); float t=fract(sd*3.9); vec3 gc=t<.4?vec3(.17,.055,.04):t<.7?vec3(.07,.13,.19):vec3(.22,.22,.21); if(max(abs(g.x)-hs.x,abs(g.y)-hs.y)>0.){ w=paint*.4; we=vec3(0.); } else { w=mix(w,gc*(.7+.6*fine),gv); we*=1.-gv; } wr=.6;
        } else if(kd==12){ // unfinished opening: a dark concrete room
          vec4 H=room(p,sl,hs.x+.7,-hs.y-.8,hs.y+.5,4.); vec3 rc=vec3(.42,.38,.32)*(H.w<.5?.8:H.w<1.5?.6:H.w<2.5?.7:.5); float rv=step(max(abs(p.x+sl.x*.14)-hs.x,abs(p.y+sl.y*.14)-hs.y),0.); we=rc*dot(sky,vec3(.33))*.22*exp(-H.z*.45)*rv; w=mix(vec3(.24,.12,.085)*(.7+.5*fine),vec3(.012),rv);
        } else if(kd==5){ // open shop
          float rd=3.1; vec4 H=room(p,sl,hs.x+.06,-hs.y,hs.y+.12,rd); int ty=st&7; float by=H.y+hs.y, bx=H.w<1.5&&H.w>.5?H.z:H.x+hs.x; vec3 g=vec3(.30,.27,.22);
          float ff=max(fm*(1.+H.z*.35),1e-3);
          if(H.w<1.5){
            float rh=ty==1?.24:ty==4?.52:.34, iw=ty==1?.38:ty==2?.075:ty==4?.27:ty==5?.19:.105; vec2 id=vec2(floor(bx/iw),floor(by/rh)); float h1=fh(id+sd*31.), h2=fh(id.yx+sd*17.+4.); vec2 f=vec2(fract(bx/iw),fract(by/rh)); f.x=(f.x-.5)*(1.+.5*fract(h2*5.7))+.5;
            vec3 ic=goods(h1)*(.78+.34*step(.38,f.y)); if(ty==2) ic=mix(vec3(.62,.63,.60),ic,.36); if(ty==3) ic=mix(vec3(.55,.52,.44),vec3(.25,.42,.40),step(.9,f.y)); if(ty==4) ic=mix(vec3(.22,.21,.20),ic,.35); if(ty==1) ic=mix(ic,goods(h2),.5+.5*sin(by*110.*step(ff,.02)));
            float item=step(.06,f.x)*step(f.x,.94)*step(.08,f.y)*step(f.y,.42+.5*h2); vec3 sh=vec3(.13,.10,.075); vec3 wl=mix(sh*.8,ic,ty==3?1.:item); wl=mix(wl,vec3(.23,.17,.11),1.-step(.07,f.y)); float hi=step(by,2.35); g=mix(vec3(.46,.45,.38),wl,hi); g=mix(g,mix(sh,ic,.5)*.8+.05,smoothstep(.25,.9,ff/iw)*hi);
            if(ty==3) g=mix(vec3(.50,.52,.44),vec3(.16,.32,.31),step(by,1.35))*(.86+.14*step(.05,fract(bx/.2))*step(.05,fract(by/.2)));
          } else if(H.w>2.5) g=vec3(.26,.22,.18)*(.8+.3*step(.5,fract(H.x/.6)));
          else g=vec3(.50,.49,.45);
          // Counter with a glass front across most of the opening.
          float tc=.85; vec2 cp=p+sl*tc; float ch=ty==3?.80:.92, side=step(.5,fract(sd*7.))*2.-1.; if(tc<H.z&&cp.y+hs.y<ch&&cp.x*side>-hs.x*.45){ vec2 id=floor(vec2(cp.x/.14,(cp.y+hs.y)/.27)); vec3 ic=goods(fh(id+sd*9.)); g=mix(vec3(.17,.10,.06),ic*.8,step(.18,cp.y+hs.y)*step(cp.y+hs.y,ch-.12)*step(.1,fract(cp.x/.14))*(ty==4?.2:1.)); g=mix(g,vec3(.50,.46,.38),step(ch-.05,cp.y+hs.y)); H.z=tc; }
          float amb=dot(sky,vec3(.33)); vec3 lamp2=fract(sd*3.1)<.75?vec3(.84,.95,1.):vec3(1.,.74,.45);
          we=g*(amb*(.40*exp(-H.z*.95)+.045)+lamp2*(.13+uNight*.80)*(.30+.70*exp(-abs(H.z-1.3)*1.1)));
          if(H.w>1.5&&H.w<2.5) we+=lamp2*step(abs(H.z-1.25),.03)*step(abs(H.x),.62)*(1.6+uNight*5.); w=vec3(.01); wr=.9;
        }
        c=mix(c,w,mask); E=we*mask; rough=mix(rough,wr,mask); flat_*=mask; nAdd*=mask; spec=mix(1.,kd==1||kd==4||kd==3?0.:1.,mask);
      }
    }
  }
  // After dark the street lamps and shopfronts spill up the lower walls.
  E+=c*vec3(1.,.66,.36)*uNight*(kd==10?.0:(kd==14||kd==15)?.035:.12*exp(-max(vFuv.y,0.)*.23)*(.35+1.1*nz.r));
  diffuseColor.rgb=max(c,0.);
`;

/** Decals: zebra, stop lines, manholes, stains, patches, litter and night lamp pools. */
export const D = { ZEBRA: 0, STOP: 1, MANHOLE: 2, STAIN: 3, PATCH: 4, LITTER: 5, POOL: 6, WET: 7, SHADOW: 8 };

const SIGN_PARS = /* glsl */`varying vec4 vFx; varying vec3 vWP; uniform sampler2D tArt, tNz;`;

export function createCityMaterials(ctx, atlases) {
  const { baker, mats, q, atm } = ctx;
  const noise = baker.image({
    width: 512, srgb: false, seed: 4, clamp: false, exact: true, pixel: `vec4 pixel(vec2 uv){
      float r=tfbm(uv,4.,6,uSeed), g=tfbm(uv,vec2(28.,2.),5,uSeed+9.), b=tnoise(uv,64.,uSeed+3.)*.6+tnoise(uv,128.,uSeed+5.)*.4, a=tcell(uv,9.,1.,uSeed+7.).x;
      return vec4(sat((r-.5)*1.7+.5),sat((g-.5)*1.8+.5),b,a); }`,
  });
  const nz = { value: noise };

  // ---------------------------------------------------------------- facade
  const fac = new THREE.MeshStandardMaterial({ vertexColors: true, ...baker.props(mats.set('plaster')) });
  fac.name = 'cityFacade'; fac.userData.city = 'facade';
  fac.onBeforeCompile = (s) => {
    atm.patch(s); s.uniforms.tNz = nz;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 loc, cel; varying vec3 vWP, vWN; varying vec4 vLoc, vCel; varying vec2 vFuv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP=position; vWN=normal; vLoc=loc; vCel=cel; vFuv=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${FAC_GLSL}`)
      .replace('#include <color_fragment>', FAC_MAIN)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=0.;')
      .replace('#include <normal_fragment_maps>', `vec3 nFlat=normal;\n#include <normal_fragment_maps>\nnormal=mix(normal,nFlat,max(flat_,smoothstep(40.,120.,vd)));
        { vec3 uu=abs(N0.y)>.6?vec3(1.,0.,0.):vec3(N0.z,0.,-N0.x), vv=abs(N0.y)>.6?vec3(0.,0.,1.):vec3(0.,1.,0.); normal=normalize(normal+(viewMatrix*vec4(uu*nAdd.x+vv*nAdd.y,0.)).xyz); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=E;')
      .replace('#include <aomap_fragment>', 'float ambientOcclusion=1.; reflectedLight.indirectSpecular*=spec;');
  };
  fac.customProgramCacheKey = () => 'cityFacade';

  // ---------------------------------------------------------------- signs, cloth, lamps
  const sign = new THREE.MeshStandardMaterial({ vertexColors: true, map: atlases.signs, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
  sign.name = 'citySign'; sign.userData.city = 'sign';
  sign.onBeforeCompile = (s) => {
    atm.patch(s); s.uniforms.tArt = { value: atlases.art }; s.uniforms.tNz = nz; s.uniforms.uWind = atm.uniforms.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fx; varying vec4 vFx; varying vec3 vWP; uniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if(fx.y>0.){ float a=uWind*2.6+position.x*1.7+position.z*2.1; transformed+=normal*(sin(a)*.5+sin(a*1.9+position.y*3.)*.35+.25)*fx.y; transformed.y+=abs(sin(a*.7))*fx.y*.25; }
        vFx=fx; vWP=position;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SIGN_PARS}`)
      .replace('#include <map_fragment>', `vec4 sg=vFx.z>.5?texture2D(tArt,vMapUv):texture2D(map,vMapUv); diffuseColor*=sg;
        { vec3 w=vWP; vec2 uv=vec2(w.x+w.z,w.y); float d=texture2D(tNz,uv*.31).r, r=texture2D(tNz,vec2(uv.x*.9,uv.y*.06)).g; float g=smoothstep(.45,.85,d*.55+r*.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.17,.13),g*.38); diffuseColor.rgb*=.90+.16*d; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if(vFx.x>0.){ float g=vFx.x, on=1.; if(vFx.w>1.5){ float ph=fract(uTime*.045+fract(vFx.w)); int k=int(vFx.w); on=k==2?step(ph,.5):k==3?step(.5,ph)*step(ph,.58):step(.58,ph); totalEmissiveRadiance+=vColor.rgb*on*3.2; diffuseColor.rgb*=.25; }
          else { float fl=vFx.w>.9?step(.12,fract(sin(floor(uTime*9.)*12.9+vFx.w*77.)*437.5)):1.; totalEmissiveRadiance+=diffuseColor.rgb*g*fl*(g>4.?.10+uNight:uNight); } }`);
  };
  sign.customProgramCacheKey = () => 'citySign';

  // ---------------------------------------------------------------- leaves and ironwork cut-outs
  const cut = new THREE.MeshStandardMaterial({ vertexColors: true, map: atlases.cut, alphaTest: 0.4, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: q.msaa > 0 });
  cut.name = 'cityCut';

  // ---------------------------------------------------------------- decals
  const decal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, transparent: true, premultipliedAlpha: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  decal.name = 'cityDecal'; decal.userData.city = 'decal'; decal.userData.noCast = true;
  decal.onBeforeCompile = (s) => {
    atm.patch(s); s.uniforms.tNz = nz;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 loc, cel; varying vec4 vLoc, vCel; varying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vLoc=loc; vCel=cel; vWP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vLoc, vCel; varying vec3 vWP; uniform sampler2D tNz;
      float pulse(float x, float w, float d){ w=max(w,1e-4); float a=x-w*.5,b=x+w*.5; return ((floor(b)*d+min(fract(b),d))-(floor(a)*d+min(fract(a),d)))/w; }
      float dh(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        int kd=int(vCel.x+.5); vec2 p=vLoc.xy, h=vLoc.zw, fw=max(fwidth(p),vec2(1e-4)); vec4 n1=texture2D(tNz,vWP.xz*.13+vCel.y), n2=texture2D(tNz,vWP.xz*.71+vCel.y*3.); float al=0., rg=.9; vec3 dc=vColor.rgb, pool=vec3(0.);
        vec2 e2=clamp((h-abs(p))/fw+.5,0.,1.); float ed=min(e2.x,e2.y); float wear=smoothstep(.34,.62,n1.r*.45+n2.r*.35+n2.b*.25);
        if(kd==0){ al=pulse(p.x/.92+.25,fw.x/.92,.52)*ed*(.90-.75*wear); dc=vec3(.66,.65,.60); }
        else if(kd==1){ al=ed*(.86-.75*wear); dc=vec3(.66,.65,.60); }
        else if(kd==2){ float r=length(p)/h.x; al=smoothstep(1.,.97,r); float g=max(pulse(p.x/.09,fw.x/.09,.4),pulse(p.y/.09,fw.y/.09,.4)); dc=mix(vec3(.10,.09,.08),vec3(.20,.17,.14),g)*(.7+.6*n2.b); dc=mix(dc,vec3(.30,.29,.27),smoothstep(.86,.9,r)); rg=.6; }
        else if(kd==3||kd==7){ float r=length(p/h); float m=smoothstep(.95,.35,r+(n1.r-.5)*.9+(n2.r-.5)*.35); al=m*vCel.z; if(kd==7){ rg=.12; dc=vec3(.035,.034,.03); } }
        else if(kd==4){ float r=max(abs(p.x)/h.x,abs(p.y)/h.y); al=smoothstep(1.,.93,r+(n2.r-.5)*.10)*vCel.z; dc*=.8+.4*n2.b; }
        else if(kd==5){ vec2 g=vWP.xz/.17, id=floor(g), f=fract(g)-.5; float k=dh(id+vCel.y*50.); float a=k*40.; vec2 r=mat2(cos(a),-sin(a),sin(a),cos(a))*f; float s=step(1.-vCel.z*.34,k)*step(abs(r.x),.12+.22*fract(k*17.))*step(abs(r.y),.06+.16*fract(k*31.)); float far=smoothstep(.05,.16,fw.x); al=mix(s,vCel.z*.05,far)*smoothstep(1.,.6,length(p/h)); float t=fract(k*77.); dc=t<.35?vec3(.62,.60,.55):t<.6?vec3(.30,.21,.12):.5+.5*cos(6.28*(fract(k*53.)+vec3(0.,.33,.67))); dc*=.75; }
        else if(kd==6){ float r=length(p/h); float a=max(0.,1.-r); pool=vColor.rgb*a*a*(3.-2.*a)*vCel.z*uNight*(.75+.5*n2.r); al=0.; }
        else if(kd==8){ float r=length(p/h); al=smoothstep(1.,.2,r)*vCel.z; dc=vec3(.02); }
        diffuseColor=vec4(dc,al*diffuseColor.a); if(al<.004&&kd!=6) discard;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rg;')
      .replace('#include <premultiplied_alpha_fragment>', '#include <premultiplied_alpha_fragment>\n gl_FragColor.rgb+=pool*exp(-length(vViewPosition)*uFog.x);');
  };
  decal.customProgramCacheKey = () => 'cityDecal';

  return { fac, sign, cut, decal, noise, paint: mats.get('paint'), brick: mats.get('brick'), bamboo: mats.get('bamboo'), tin: mats.get('tin'), tinRusty: mats.get('tinRusty'), white: atlases.white, atlases };
}

/** Leaves, grilles, railings and mesh, baked from GLSL into a 4 x 4 cut-out atlas. */
export function bakeCutouts(ctx) {
  const tex = ctx.baker.image({
    width: 1024, seed: 6, pixel: /* glsl */`
    float line(float d, float w){ return smoothstep(w+.006,w-.006,abs(d)); }
    float ring(vec2 p, float r, float w){ return line(length(p)-r,w); }
    float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
    // Scatter of leaves: many small pointed ellipses, nearer ones lighter.
    vec4 leaves(vec2 p, float size, float n, float s, vec3 lo, vec3 hi, float fall){
      vec4 o=vec4(lo,0.); for(int i=0;i<150;i++){ float fi=float(i); if(fi>=n) break; vec3 r=rnd3(vec2(fi,1.),s), r2=rnd3(vec2(fi,2.),s); float rad=sqrt(r.x)*.43; float a=r.y*6.2832; vec2 c=vec2(cos(a),sin(a))*rad*vec2(1.,.92); float th=a+(r2.x-.5)*2.4-fall; vec2 d=p-c; d=mat2(cos(th),-sin(th),sin(th),cos(th))*d; float L=size*(.7+.6*r.z), w=L*.34; float x=d.x/L; float e=abs(d.y)/(w*max(1e-3,(1.-x*x)))+step(1.,abs(x))*9.; if(e<1.){ float lum=fi/n; vec3 k=mix(lo,hi,lum*.75+.35*r2.y)*(d.y>0.?1.1:.82); k*=1.-.25*line(d.y,.002); o=vec4(k,1.); } }
      return o; }
    vec4 pixel(vec2 uv){
      vec2 g=uv*4.; int cx=int(floor(g.x)), cy=int(floor(g.y)); int id=cy*4+cx; vec2 f=fract(g), p=f-.5; float a=0.; vec3 c=vec3(1.); float rs=tfbm(uv,24.,4,uSeed);
      if(id==0){ float x=fract(f.x*7.)-.5; a=line(x/7.,.011); a=max(a,max(line(f.y-.06,.018),line(f.y-.94,.018))); a=max(a,ring(vec2(x/7.,f.y-.62),.045,.008)); a=max(a,line(f.y-.30,.010)); }
      else if(id==1){ vec2 q=vec2(f.x+f.y,f.x-f.y)*3.; a=max(line(fract(q.x)-.5,.05),line(fract(q.y)-.5,.05)); a=max(a,max(max(line(f.y-.03,.022),line(f.y-.97,.022)),max(line(f.x-.02,.016),line(f.x-.98,.016)))); vec2 r=vec2(fract(q.x)-.5,fract(q.y)-.5); a=max(a,smoothstep(.13,.10,length(r))); }
      else if(id==2){ vec2 r=f-vec2(.5,.05); float an=atan(r.y,r.x); float L=length(r); a=line(fract(an*13./3.1416)-.5,.055/max(L*2.,.2))*step(.14,L)*step(L,.62); a=max(a,max(line(L-.14,.014),line(L-.62,.016))); a=max(a,max(line(f.y-.04,.02),line(f.y-.96,.02))); a=max(a,max(line(f.x-.02,.016),line(f.x-.98,.016))); a=max(a,line(fract(f.x*4.)-.5,.03)*step(.66,L)); }
      else if(id==3){ a=max(max(line(f.y-.94,.030),line(f.y-.62,.018)),line(f.y-.32,.018)); a=max(a,line(fract(f.x*2.)-.5,.028)); }
      else if(id==4){ return leaves(p,.085,150.,uSeed,srgb(38.,54.,24.),srgb(112.,134.,58.),0.); }
      else if(id==5){ return leaves(p,.060,150.,uSeed+5.,srgb(44.,60.,30.),srgb(128.,146.,74.),1.2); }
      else if(id==6){ vec4 o=vec4(srgb(60.,82.,34.),0.); for(int i=0;i<34;i++){ vec3 r=rnd3(vec2(float(i),7.),uSeed); float x0=.5+(r.x-.5)*.28, x1=.5+(r.x-.5)*1.05+(r.y-.5)*.2, h=.45+.5*r.z; float t=f.y/h; if(t<1.){ float x=mix(x0,x1,t*t); float w=.020*(1.-t)+.003; if(abs(f.x-x)<w){ o=vec4(mix(srgb(50.,72.,28.),srgb(140.,158.,78.),r.y*.6+t*.4),1.); } } } return o; }
      else if(id==7){ vec4 o=leaves(p,.055,120.,uSeed+9.,srgb(46.,66.,32.),srgb(108.,130.,60.),0.); vec3 k=tcell(uv*1.,64.,1.,uSeed); if(o.a>.5&&k.x<.36&&k.z>.55) o.rgb=mix(srgb(188.,40.,96.),srgb(226.,92.,140.),k.z); return o; }
      else if(id==8){ vec2 q=vec2(f.x+f.y,f.x-f.y)*9.; a=max(line(fract(q.x)-.5,.075),line(fract(q.y)-.5,.075)); }
      else if(id==9){ float x=fract(f.x*4.)-.5; a=line(x/4.,.016); a=max(a,line(f.y-.12,.022)); a=max(a,line(f.y-.80,.022)); float tip=abs(x)/4.+max(0.,f.y-.86)*.32; a=max(a*step(f.y,.90),step(tip,.034)*step(.86,f.y)); }
      else if(id==10){ float r=length(p); a=1.; c=vec3(.10); float an=atan(p.y,p.x); c=mix(c,vec3(.50),max(line(fract(r*13.)-.5,.12),line(fract(an*12./6.2832)-.5,.05/max(r,.05)*.2))*step(r,.46)); c=mix(vec3(.72,.71,.67),c,step(r,.46)); c=mix(c,vec3(.6),step(r,.07)); }
      else if(id==11){ vec3 w=vec3(.50,.47,.40); float n=0.; a=0.; for(int i=0;i<9;i++){ float fi=float(i); vec3 r=rnd3(vec2(fi,3.),uSeed+2.); float x=.08+fi*.105+(r.x-.5)*.05; x+=(f.y-.5)*(r.y-.5)*.12; a=max(a,line(f.x-x,.0085)*step(f.y,.55+.45*r.z)); } c=srgb(92.,62.,44.); }
      else if(id==12){ return leaves(p*vec2(1.,.8),.12,46.,uSeed+15.,srgb(46.,70.,30.),srgb(118.,146.,66.),0.); }
      else if(id==13){ a=max(line(fract(f.x*10.)-.5,.10),max(line(f.y-.04,.03),line(f.y-.96,.03))); a=max(a,line(f.y-.5,.02)); }
      else if(id==14){ vec2 q=f*vec2(6.,6.); a=max(line(fract(q.x)-.5,.07),line(fract(q.y)-.5,.07)); a=max(a,max(max(line(f.y-.02,.018),line(f.y-.98,.018)),max(line(f.x-.02,.018),line(f.x-.98,.018)))); }
      else { vec4 o=leaves(p,.05,150.,uSeed+21.,srgb(52.,56.,30.),srgb(132.,132.,74.),.6); return o; }
      return vec4(c*(.62+.5*rs),a);
    }`,
  });
  return tex;
}
/** UV rectangle of one cut-out cell, slightly inset against bleeding. */
export const cutUV = (id, w = 1, h = 1) => { const x = (id % 4) / 4, y = Math.floor(id / 4) / 4, i = 0.002; return [x + i, y + i, x + 0.25 * w - i, y + 0.25 * h - i]; };
export const CUT = { BARS: 0, DIAMOND: 1, FAN: 2, RAIL: 3, LEAF: 4, LEAF2: 5, GRASS: 6, FLOWER: 7, CHAIN: 8, SPEAR: 9, ACFAN: 10, REBAR: 11, BROAD: 12, BARS2: 13, MESH: 14, DRY: 15 };
