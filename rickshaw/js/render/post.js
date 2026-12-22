// The camera and film side of the image: HDR render, ambient occlusion, bloom,
// sun shafts, motion blur, tone mapping and grade. Written as one small chain
// so a phone can switch most of it off.

import * as THREE from 'three';
import { ATM } from './atmosphere.js';

const VS = /* glsl */`in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const HEAD = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o;\n`;

export function createPost(ctx) {
  const { renderer, q } = ctx;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(geo);
  quad.frustumCulled = false;
  const qScene = new THREE.Scene();
  qScene.add(quad);
  const mat = (fs, uniforms, extra = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: HEAD + fs, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...extra });
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qScene, cam); };
  const U = (v) => ({ value: v });

  const depthFns = /* glsl */`uniform highp sampler2D tDepth; uniform mat4 uProjInv; uniform vec2 uNF;
    float rawDepth(vec2 uv){ return texture(tDepth,uv).r; }
    float linDepth(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
    vec3 viewPos(vec2 uv,float d){ vec4 p=uProjInv*vec4(vec3(uv,d)*2.-1.,1.); return p.xyz/p.w; }`;

  const aoMat = mat(/* glsl */`${depthFns} uniform vec2 uRes; uniform float uScale;
    float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
    void main(){
      float d=rawDepth(vUv); if(d>=1.){ o=vec4(1.); return; }
      vec3 P=viewPos(vUv,d); if(-P.z>90.){ o=vec4(1.); return; }
      vec2 px=1./uRes;
      vec3 r=viewPos(vUv+vec2(px.x,0.),rawDepth(vUv+vec2(px.x,0.)))-P, l=P-viewPos(vUv-vec2(px.x,0.),rawDepth(vUv-vec2(px.x,0.)));
      vec3 u=viewPos(vUv+vec2(0.,px.y),rawDepth(vUv+vec2(0.,px.y)))-P, b=P-viewPos(vUv-vec2(0.,px.y),rawDepth(vUv-vec2(0.,px.y)));
      vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(b.z)?u:b));
      float R=1.1, rad=clamp(R*uScale/-P.z,3./uRes.y,.16), occ=0., phi=ign(gl_FragCoord.xy)*6.2831853;
      const int K=12;
      for(int i=0;i<K;i++){
        float t=(float(i)+.5)/float(K), a=float(i)*2.39996+phi; vec2 off=vec2(cos(a),sin(a))*rad*sqrt(t)*vec2(uRes.y/uRes.x,1.);
        vec2 q=vUv+off; float dq=rawDepth(q); vec3 v=viewPos(q,dq)-P; float vv=dot(v,v), vn=dot(v,N)-.02-.0012*-P.z;
        occ+=max(0.,vn)/(vv+.06)*smoothstep(1.,0.,vv/(R*R*1.6));
      }
      float ao=clamp(1.-occ*2.1/float(K)*1.35,0.,1.);
      o=vec4(mix(ao,1.,smoothstep(45.,90.,-P.z)),-P.z/200.,0.,1.);
    }`, { tDepth: U(null), uProjInv: U(new THREE.Matrix4()), uNF: U(new THREE.Vector2()), uRes: U(new THREE.Vector2()), uScale: U(1) });
  const aoBlur = mat(/* glsl */`uniform sampler2D tA; uniform vec2 uD; void main(){ vec2 c=texture(tA,vUv).rg; float s=c.r,w=1.; for(int i=-3;i<=3;i++){ if(i==0)continue; vec2 t=texture(tA,vUv+uD*float(i)).rg; float k=exp(-abs(t.g-c.g)*260.)*(1.-abs(float(i))*.18); s+=t.r*k; w+=k; } o=vec4(s/w,c.g,0.,1.); }`, { tA: U(null), uD: U(new THREE.Vector2()) });

  const down = mat(/* glsl */`uniform sampler2D tA; uniform vec2 uT; uniform float uFirst; uniform float uExp;
    vec3 s(vec2 d){ return min(texture(tA,vUv+uT*d).rgb,vec3(60.)); }
    void main(){ vec3 a=s(vec2(-1,-1)),b=s(vec2(1,-1)),c=s(vec2(-1,1)),d=s(vec2(1,1)),e=s(vec2(0)); vec3 r=e*.25+(a+b+c+d)*.1875;
      if(uFirst>.5){ r*=uExp; float l=max(r.r,max(r.g,r.b)); r*=smoothstep(.95,2.6,l); r/=1.+l*.06; } o=vec4(r,1.); }`, { tA: U(null), uT: U(new THREE.Vector2()), uFirst: U(0), uExp: U(1) });
  const up = mat(/* glsl */`uniform sampler2D tA; uniform vec2 uT; void main(){ vec3 r=vec3(0.); r+=texture(tA,vUv+uT*vec2(-1,-1)).rgb+texture(tA,vUv+uT*vec2(1,-1)).rgb+texture(tA,vUv+uT*vec2(-1,1)).rgb+texture(tA,vUv+uT*vec2(1,1)).rgb;
      r+=2.*(texture(tA,vUv+uT*vec2(-1,0)).rgb+texture(tA,vUv+uT*vec2(1,0)).rgb+texture(tA,vUv+uT*vec2(0,-1)).rgb+texture(tA,vUv+uT*vec2(0,1)).rgb); r+=4.*texture(tA,vUv).rgb; o=vec4(r/16.,1.); }`,
    { tA: U(null), uT: U(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending });

  const shaft = mat(/* glsl */`uniform sampler2D tA; ${depthFns} uniform vec2 uSun; uniform vec3 uCol;
    void main(){ vec2 d=(uSun-vUv)*.055; vec2 p=vUv; float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); p+=d*j; float s=0.,w=1.;
      for(int i=0;i<16;i++){ float dd=rawDepth(clamp(p,0.,1.)); s+=step(1.,dd)*w; w*=.92; p+=d; } float fall=1.-smoothstep(.0,.9,length((uSun-vUv)*vec2(1.6,1.))); o=vec4(uCol*s/9.*fall,1.); }`,
    { tA: U(null), tDepth: U(null), uProjInv: U(new THREE.Matrix4()), uNF: U(new THREE.Vector2()), uSun: U(new THREE.Vector2()), uCol: U(new THREE.Color()) });

  const final = mat(/* glsl */`uniform sampler2D tScene,tAO,tBloom,tShaft; ${depthFns}
    uniform mat4 uReproj; uniform vec2 uRes; uniform vec4 uOn; /* ao, bloom, mblur, shaft */ uniform float uExp,uSpeed,uTime,uNightF,uMBStart,uHit,uSharp,uFade; uniform vec3 uLift,uGain; uniform float uSat,uCon;
    float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
    vec3 agx(vec3 v){
      const mat3 a=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
      const mat3 b=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
      v=a*v; v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.); vec3 x2=v*v,x4=x2*x2;
      v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
      float l=dot(v,vec3(.2126,.7152,.0722)); v=pow(max(v*uGain+uLift,0.),vec3(uCon)); v=l+(v-l)*uSat; return clamp(b*v,0.,1.);
    }
    vec3 hdr(vec2 uv){ return texture(tScene,uv).rgb; }
    void main(){
      vec2 uv=vUv; vec2 c=uv-.5; float r2=dot(c,c);
      vec3 col; float d=0.;
      if(uOn.z>.5){
        d=rawDepth(uv); vec4 h=uReproj*vec4(vec3(uv,d)*2.-1.,1.); vec2 prev=h.xy/h.w*.5+.5; vec2 vel=(uv-prev)*.5; float ld=linDepth(d);
        vel*=smoothstep(uMBStart,uMBStart+5.,ld); float m=length(vel); vel*=min(1.,.035/max(m,1e-5));
        col=hdr(uv);
        if(m>.0006){ float j=ign(gl_FragCoord.xy+fract(uTime)*61.)-.5; float w=1.; for(int i=-3;i<=3;i++){ if(i==0)continue; vec2 p=uv+vel*(float(i)+j)/3.; float ok=smoothstep(uMBStart*.8,uMBStart+2.,linDepth(rawDepth(p))); col+=hdr(p)*ok; w+=ok; } col/=w; }
      } else col=hdr(uv);
      float ca=uSpeed*.0035*r2*4.; if(ca>.00015){ col.r=mix(col.r,hdr(uv-c*ca).r,.8); col.b=mix(col.b,hdr(uv+c*ca).b,.8); }
      if(uSharp>0.){ vec2 t=1./uRes; vec3 n=hdr(uv+vec2(t.x,0.))+hdr(uv-vec2(t.x,0.))+hdr(uv+vec2(0.,t.y))+hdr(uv-vec2(0.,t.y)); vec3 s=col+(col-n*.25)*uSharp; col=clamp(s,min(col,n*.25)*.6,max(col,n*.25)*1.5); }
      if(uOn.x>.5) col*=mix(1.,texture(tAO,uv).r,.88);
      col*=uExp;
      if(uOn.w>.5) col+=texture(tShaft,uv).rgb;
      if(uOn.y>.5) col+=texture(tBloom,uv).rgb*.30;
      col*=1.-r2*(.26+uSpeed*.35);
      col+=vec3(.55,.03,.0)*uHit*smoothstep(.12,.6,r2)*.5;
      col=agx(col);
      col=pow(col,vec3(2.2));
      float l=dot(col,vec3(.3,.59,.11));
      col=mix(col*vec3(.985,1.,1.03),col*vec3(1.03,1.,.955),smoothstep(.05,.7,l)); // cool shade, warm light
      col=mix(col*12.92,1.055*pow(max(col,0.),vec3(1./2.4))-.055,step(.0031308,col));
      float g=ign(gl_FragCoord.xy+vec2(fract(uTime*7.1)*517.,fract(uTime*3.7)*331.))-.5; col+=g*(.018+.02*uNightF)*(1.-l*.6);
      o=vec4(col*uFade,1.);
    }`, {
    tScene: U(null), tAO: U(null), tBloom: U(null), tShaft: U(null), tDepth: U(null), uProjInv: U(new THREE.Matrix4()), uNF: U(new THREE.Vector2()), uReproj: U(new THREE.Matrix4()), uRes: U(new THREE.Vector2()),
    uOn: U(new THREE.Vector4()), uExp: U(1), uSpeed: U(0), uTime: U(0), uNightF: U(0), uMBStart: U(7), uHit: U(0), uSharp: U(0), uFade: U(1), uLift: U(new THREE.Vector3(0.004, 0.004, 0.006)), uGain: U(new THREE.Vector3(1.03, 1.02, 1.0)), uSat: U(1.22), uCon: U(1.16),
  });

  const fxaa = mat(/* glsl */`uniform sampler2D tA; uniform vec2 uT; float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
    void main(){ vec3 m=texture(tA,vUv).rgb; float nw=L(texture(tA,vUv+vec2(-1,-1)*uT).rgb),ne=L(texture(tA,vUv+vec2(1,-1)*uT).rgb),sw=L(texture(tA,vUv+vec2(-1,1)*uT).rgb),se=L(texture(tA,vUv+vec2(1,1)*uT).rgb),l=L(m);
      float mn=min(l,min(min(nw,ne),min(sw,se))),mx=max(l,max(max(nw,ne),max(sw,se))); if(mx-mn<max(.03,mx*.1)){ o=vec4(m,1.); return; }
      vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); float rd=max((nw+ne+sw+se)*.03125,.0078); float k=1./(min(abs(d.x),abs(d.y))+rd); d=clamp(d*k,-8.,8.)*uT;
      vec3 a=.5*(texture(tA,vUv+d*(1./3.-.5)).rgb+texture(tA,vUv+d*(2./3.-.5)).rgb), b=a*.5+.25*(texture(tA,vUv-d*.5).rgb+texture(tA,vUv+d*.5).rgb); float lb=L(b); o=vec4(lb<mn||lb>mx?a:b,1.); }`, { tA: U(null), uT: U(new THREE.Vector2()) });

  const HF = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  let rt = null, aoA = null, aoB = null, bloom = [], shaftRT = null, ldr = null, W = 0, H = 0;
  const prevVP = new THREE.Matrix4(), vp = new THREE.Matrix4(), tmpM = new THREE.Matrix4(), sunV = new THREE.Vector3();
  let first = true;

  const post = {
    /** Effects other systems may drive: speed 0..1, hit 0..1 (red edge), fade 0..1 (black). mbStart = metres in front of the camera left sharp. */
    params: { speed: 0, hit: 0, fade: 1, mbStart: 7, exposure: 1 },
    scale: 1,
    get target() { return rt; },
    setSize(cssW, cssH) {
      const dpr = Math.min(window.devicePixelRatio || 1, q.dpr);
      renderer.setPixelRatio(dpr);
      renderer.setSize(cssW, cssH, false);
      const w = Math.max(16, Math.round(cssW * dpr * post.scale)), h = Math.max(16, Math.round(cssH * dpr * post.scale));
      if (w === W && h === H) return;
      W = w; H = h;
      [rt, aoA, aoB, shaftRT, ldr, ...bloom].forEach((t) => { t?.depthTexture?.dispose(); t?.dispose(); });
      const needDepth = q.ao || q.motionBlur || q.shafts !== false;
      rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: q.msaa, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      if (needDepth) rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
      aoA = aoB = null;
      if (q.ao) { aoA = new THREE.WebGLRenderTarget(hw, hh, { ...HF, type: THREE.HalfFloatType }); aoB = aoA.clone(); }
      shaftRT = q.mobile ? null : new THREE.WebGLRenderTarget(Math.ceil(w / 4), Math.ceil(h / 4), HF);
      bloom = [];
      if (q.bloom) for (let i = 0, bw = hw, bh = hh; i < 5 && Math.min(bw, bh) > 6; i++, bw = Math.ceil(bw / 2), bh = Math.ceil(bh / 2)) bloom.push(new THREE.WebGLRenderTarget(bw, bh, HF));
      ldr = q.fxaa ? new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }) : null;
      first = true;
    },
    render(scene, camera) {
      const autoClear = renderer.autoClear;
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.autoClear = false;
      const sceneInfo = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const common = [aoMat, final, shaft];
      for (const m of common) { m.uniforms.tDepth.value = rt.depthTexture; m.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse); m.uniforms.uNF.value.set(camera.near, camera.far); }
      if (aoA) {
        aoMat.uniforms.uRes.value.set(aoA.width, aoA.height); aoMat.uniforms.uScale.value = camera.projectionMatrix.elements[5] * 0.5;
        pass(aoMat, aoA);
        aoBlur.uniforms.tA.value = aoA.texture; aoBlur.uniforms.uD.value.set(1.3 / aoA.width, 0); pass(aoBlur, aoB);
        aoBlur.uniforms.tA.value = aoB.texture; aoBlur.uniforms.uD.value.set(0, 1.3 / aoA.height); pass(aoBlur, aoA);
      }
      const exposure = ctx.atm.exposure * post.params.exposure;
      if (bloom.length) {
        let src = rt;
        down.uniforms.uExp.value = exposure;
        bloom.forEach((b, i) => { down.uniforms.tA.value = src.texture; down.uniforms.uT.value.set(1 / src.width, 1 / src.height); down.uniforms.uFirst.value = i ? 0 : 1; pass(down, b); src = b; });
        for (let i = bloom.length - 1; i > 0; i--) { up.uniforms.tA.value = bloom[i].texture; up.uniforms.uT.value.set(1 / bloom[i].width, 1 / bloom[i].height); pass(up, bloom[i - 1]); }
      }
      sunV.copy(ATM.uSunDir.value).transformDirection(camera.matrixWorldInverse);
      const shaftOn = shaftRT && rt.depthTexture && sunV.z < -0.15 && ctx.atm.night < 0.7;
      if (shaftOn) {
        const p = sunV.applyMatrix4(camera.projectionMatrix);
        shaft.uniforms.uSun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
        shaft.uniforms.uCol.value.copy(ATM.uSunCol.value).multiplyScalar(0.05 + 0.13 * ATM.uFog.value.w);
        pass(shaft, shaftRT);
      }
      const u = final.uniforms;
      u.tScene.value = rt.texture; u.tAO.value = aoA?.texture ?? null; u.tBloom.value = bloom[0]?.texture ?? null; u.tShaft.value = shaftRT?.texture ?? null;
      if (first) { prevVP.copy(vp); first = false; }
      u.uReproj.value.multiplyMatrices(prevVP, tmpM.copy(vp).invert());
      prevVP.copy(vp);
      u.uRes.value.set(rt.width, rt.height);
      u.uOn.value.set(aoA ? 1 : 0, bloom.length ? 1 : 0, q.motionBlur && rt.depthTexture && !post.noBlur ? 1 : 0, shaftOn ? 1 : 0);
      u.uExp.value = exposure; u.uSpeed.value = post.params.speed; u.uHit.value = post.params.hit; u.uFade.value = post.params.fade; u.uMBStart.value = post.params.mbStart;
      u.uTime.value = ATM.uTime.value % 100; u.uNightF.value = ctx.atm.night; u.uSharp.value = post.scale < 0.98 ? 0.3 : 0.12;
      if (ldr) { pass(final, ldr); fxaa.uniforms.tA.value = ldr.texture; fxaa.uniforms.uT.value.set(1 / ldr.width, 1 / ldr.height); pass(fxaa, null); } else pass(final, null);
      renderer.setRenderTarget(null);
      renderer.autoClear = autoClear;
      return sceneInfo;
    },
    /** Call after teleporting the camera so one frame of motion blur is skipped. */
    cut() { first = true; },
  };
  return post;
}
