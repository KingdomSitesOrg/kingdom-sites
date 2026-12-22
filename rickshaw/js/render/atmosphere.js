// Sky, sun, haze and time of day. The look is taken from the footage: a pale,
// milky winter sky, a soft warm sun and distant trees fading to blue-grey.
//
// The same sky function colours both the sky dome and the fog on every
// material, so the horizon never shows a seam. It is applied to all materials
// through THREE.Material.prototype.onBeforeCompile; a material that needs its
// own onBeforeCompile must call atm.patch(shader) first.

import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { clamp, lerp } from '../core/util.js';

export const ATM = {
  uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.3).normalize() },
  uSunCol: { value: new THREE.Color(1, 0.9, 0.75) },
  uHorizon: { value: new THREE.Color(1, 1, 1) },
  uZenith: { value: new THREE.Color(0.5, 0.65, 0.9) },
  uFog: { value: new THREE.Vector4(0.0022, 26, 0, 0) }, // density, height falloff, base height, glow
  uNight: { value: 0 },
  uTime: { value: 0 },
};

const ATM_PARS = /* glsl */`
#ifndef ATM_PARS
#define ATM_PARS
uniform vec3 uSunDir, uSunCol, uHorizon, uZenith; uniform vec4 uFog; uniform float uNight, uTime;
vec3 atmSky(vec3 d){
  float y=max(d.y,0.), mu=max(dot(d,uSunDir),0.);
  vec3 c=mix(uHorizon,uZenith,1.-exp(-y*2.9));
  float low=exp(-y*2.2);
  c+=uSunCol*uFog.w*(.10*pow(mu,2.5)+.20*pow(mu,9.)*(.4+.6*low)+.30*pow(mu,48.));
  return c;
}
float atmFog(vec3 v, float dist, float camY){
  float H=uFog.y, k=v.y/H, a=exp(-max(camY-uFog.z,-20.)/H);
  float od=abs(k*dist)<1e-3 ? dist : (1.-exp(-clamp(k*dist,-30.,30.)))/k;
  return 1.-exp(-uFog.x*(a*max(od,0.)*.8+dist*.2));
}
#endif
`;

THREE.ShaderChunk.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying vec3 vFogRay;
#endif`;
THREE.ShaderChunk.fog_vertex = /* glsl */`
#ifdef USE_FOG
  vFogRay = mvPosition.xyz * mat3(viewMatrix);
#endif`;
THREE.ShaderChunk.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor; varying vec3 vFogRay;
  ${ATM_PARS}
#endif`;
THREE.ShaderChunk.fog_fragment = /* glsl */`
#ifdef USE_FOG
  { float fd=length(vFogRay); vec3 fv=vFogRay/max(fd,1e-4); float ff=atmFog(fv,fd,cameraPosition.y);
    vec3 fc=atmSky(normalize(vec3(fv.x,max(fv.y,.015),fv.z)));
    #ifdef FOG_ADDITIVE
      gl_FragColor.rgb*=1.-ff;
    #else
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fc,ff);
    #endif
  }
#endif`;

export const patchAtmosphere = (shader) => { for (const k in ATM) shader.uniforms[k] = ATM[k]; };
THREE.Material.prototype.onBeforeCompile = function onBeforeCompile(shader) { patchAtmosphere(shader); };

// Time-of-day keyframes. Colours are linear light. hour, sun elevation is computed.
const C = (r, g, b) => new THREE.Color(r, g, b);
const KEYS = [
  { h: 0,    hor: C(.0085, .0105, .0165), zen: C(.0022, .0036, .0085), sun: C(.35, .45, .75), si: .10, env: .85, fog: .0021, glow: .02, exp: 2.1, night: 1 },
  { h: 5,    hor: C(.020, .025, .042), zen: C(.006, .011, .028), sun: C(.35, .45, .75), si: .10, env: .85, fog: .0030, glow: .02, exp: 2.4, night: 1 },
  { h: 6.2,  hor: C(.62, .44, .34),    zen: C(.16, .21, .34),    sun: C(1, .50, .24),   si: 1.5, env: .9,  fog: .0038, glow: 1.3, exp: 1.45, night: .45 },
  { h: 7.5,  hor: C(.93, .86, .78),    zen: C(.40, .50, .68),    sun: C(1, .77, .52),   si: 4.0, env: .9,  fog: .0032, glow: .9, exp: 1.32, night: 0 },
  { h: 9.5,  hor: C(.95, .985, 1.03),  zen: C(.43, .56, .76),    sun: C(1, .88, .70),   si: 5.4, env: .9,  fog: .0021, glow: .55, exp: 1.30, night: 0 },
  { h: 12.5, hor: C(.90, .98, 1.06),   zen: C(.30, .47, .76),    sun: C(1, .95, .86),   si: 6.2, env: .9,  fog: .0013, glow: .35, exp: 1.20, night: 0 },
  { h: 15.5, hor: C(.98, .93, .86),    zen: C(.34, .47, .70),    sun: C(1, .85, .64),   si: 5.4, env: .9,  fog: .0017, glow: .6, exp: 1.28, night: 0 },
  { h: 17,   hor: C(1.02, .74, .50),   zen: C(.30, .36, .52),    sun: C(1, .62, .32),   si: 4.2, env: .95, fog: .0025, glow: 1.25, exp: 1.3, night: .12 },
  { h: 18,   hor: C(.50, .31, .27),    zen: C(.10, .13, .24),    sun: C(1, .42, .22),   si: .9,  env: 1,   fog: .0028, glow: 1.2, exp: 1.6, night: .75 },
  { h: 19,   hor: C(.026, .027, .040), zen: C(.010, .016, .036), sun: C(.35, .45, .75), si: .12, env: .9,  fog: .0024, glow: .05, exp: 2.1, night: 1 },
  { h: 24,   hor: C(.0085, .0105, .0165), zen: C(.0022, .0036, .0085), sun: C(.35, .45, .75), si: .10, env: .85, fog: .0021, glow: .02, exp: 2.1, night: 1 },
];
export const TIMES = { morning: 9.3, noon: 12.5, golden: 16.7, dusk: 17.9, night: 21 };

export function createAtmosphere(ctx) {
  const { scene, renderer, q } = ctx;
  scene.fog = new THREE.FogExp2(0xffffff, 0.001); // switches USE_FOG on; our shader ignores its values

  const sun = new SunLight(0xffffff, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
  sun.shadow.camera.far = q.shadowFar;
  sun.shadow.camera.near = 1;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.045;
  sun.shadow.radius = 1.6;
  scene.add(sun);

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, uniforms: { uDisc: { value: 1 }, uGround: { value: new THREE.Color(0.3, 0.27, 0.2) } },
    vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: /* glsl */`varying vec3 vD; uniform float uDisc; uniform vec3 uGround; ${ATM_PARS}
      float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 d=normalize(vD); vec3 c=atmSky(d);
        if(uDisc>.5){
          float mu=dot(d,uSunDir); float haze=mix(.6,1.,smoothstep(0.,.25,d.y));
          c+=uSunCol*(smoothstep(.99955,.99985,mu)*14.*haze+pow(max(mu,0.),900.)*1.6)*(uNight>.8?.16:1.);
          // thin high haze streaks, barely there
          vec2 p=d.xz/(d.y+.18)*1.4; float cl=vn(p*1.3)*.5+vn(p*3.1+7.)*.3+vn(p*7.+3.)*.2;
          c=mix(c,c*1.1+uSunCol*.03*(1.-uNight),smoothstep(.45,.85,cl)*smoothstep(.02,.35,d.y)*.55);
          if(uNight>.4){ vec2 g=floor(d.xz/(abs(d.y)+.3)*220.); float s=h21(g); c+=vec3(.8,.9,1.)*step(.9975,s)*h21(g+3.)*(uNight-.4)*.55*smoothstep(.12,.5,d.y); }
        } else if(d.y<0.){ c=mix(uHorizon*.55,uGround*(uHorizon+uSunCol*.6),smoothstep(0.,-.25,d.y)); }
        gl_FragColor=vec4(c,1.); }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), skyMat);
  dome.frustumCulled = false; dome.renderOrder = -1000; dome.name = 'sky';
  scene.add(dome);

  // Image-based light: the sky and a tan ground, prefiltered.
  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), skyMat.clone());
  envDome.material.uniforms.uDisc.value = 0;
  envDome.material.uniforms.uGround.value.setRGB(0.30, 0.25, 0.17);
  envScene.add(envDome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;

  const atm = {
    sun, dome, uniforms: ATM, patch: patchAtmosphere, hour: 9.3, night: 0, exposure: 1, sunDir: ATM.uSunDir.value, glsl: ATM_PARS, cycle: 0,
    /** Sets the time of day, 0..24. */
    setTime(hour, updateEnv = true) {
      hour = ((hour % 24) + 24) % 24;
      atm.hour = hour;
      let i = 0;
      while (i < KEYS.length - 2 && KEYS[i + 1].h <= hour) i++;
      const a = KEYS[i], b = KEYS[i + 1], t = clamp((hour - a.h) / (b.h - a.h), 0, 1);
      ATM.uHorizon.value.lerpColors(a.hor, b.hor, t);
      ATM.uZenith.value.lerpColors(a.zen, b.zen, t);
      ATM.uSunCol.value.lerpColors(a.sun, b.sun, t);
      ATM.uFog.value.set(lerp(a.fog, b.fog, t), 30, 0, lerp(a.glow, b.glow, t));
      ATM.uNight.value = atm.night = lerp(a.night, b.night, t);
      atm.exposure = lerp(a.exp, b.exp, t);
      // Winter sun: rises south-east, peaks about 45 degrees, sets south-west. At night it stands in for the moon.
      const day = hour > 5.6 && hour < 18.6, k = day ? (hour - 6) / 12 : 0.62;
      const el = day ? Math.max(0.03, Math.sin(Math.PI * clamp(k, 0.015, 0.985)) * 0.80) : 0.9, az = lerp(-1.15, 1.15, k);
      ATM.uSunDir.value.set(-Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
      sun.position.copy(ATM.uSunDir.value).multiplyScalar(100);
      sun.updateMatrixWorld();
      sun.color.copy(ATM.uSunCol.value);
      sun.intensity = lerp(a.si, b.si, t);
      scene.environmentIntensity = lerp(a.env, b.env, t);
      if (updateEnv) {
        const next = pmrem.fromScene(envScene, 0.02, 0.1, 50);
        scene.environment = next.texture;
        envRT?.dispose();
        envRT = next;
        atm.envHour = hour;
      }
      ctx.events.emit('timeofday', { hour, night: atm.night });
    },
    update(dt) {
      ATM.uTime.value += dt;
      if (atm.cycle) {
        const h = atm.hour + dt * atm.cycle;
        atm.setTime(h, Math.abs(h - (atm.envHour ?? -9)) > 0.12);
      }
    },
  };
  // The user sets hours in local time; sun must come from behind-left at the start, as in the footage.
  atm.setTime(TIMES.morning);
  return atm;
}
