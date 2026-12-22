// Night lights. Builders register any number of lamps; every lamp gets a soft
// halo after dark, and the few nearest the player borrow a real point light.

import * as THREE from 'three';

export function createLights(ctx) {
  const { scene, q } = ctx, MAX = 700, list = new Set(), REAL = { low: 0, medium: 2, high: 4, ultra: 6 }[ctx.quality] ?? 4;
  const pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3), size = new Float32Array(MAX);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH: { value: 720 } },
    vertexShader: 'attribute vec3 color; attribute float size; varying vec3 vC; uniform float uH; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); float d=-p.z; vC=color*exp(-d*.0032)*smoothstep(0.,1.5,d); p.xyz*=1.-min(.4/max(d,.4),.5); gl_Position=projectionMatrix*p; gl_PointSize=clamp(size*uH*projectionMatrix[1][1]*.5/max(d,.1),0.,260.); }',
    fragmentShader: 'varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=max(0.,1.-r); gl_FragColor=vec4(vC*(a*a*a*.55+smoothstep(.16,.0,r)*1.6),1.); }',
  });
  const halo = new THREE.Points(g, m);
  halo.frustumCulled = false; halo.visible = false; halo.renderOrder = 40; halo.name = 'halos';
  scene.add(halo);
  const real = [];
  for (let i = 0; i < REAL; i++) { const l = new THREE.PointLight(0xffffff, 0, 16, 1.8); l.visible = false; l.castShadow = false; scene.add(l); real.push(l); }
  const c = new THREE.Color();
  let timer = 0, on = false;
  const lights = {
    /**
     * def: { x, y, z, color, power (1 = household bulb, 3 = street lamp), halo (metres, default .9), range (default 14), dynamic (moves: keep updating x,y,z), day (shines by day too) }
     * Returns the def as a handle. Set handle.off = true to switch it off.
     */
    add(def) { c.set(def.color ?? '#ffd9a0'); def._c = [c.r, c.g, c.b]; def.power ??= 1; def.halo ??= 0.9; def.range ??= 14; list.add(def); return def; },
    remove(def) { list.delete(def); },
    update(dt) {
      timer -= dt;
      const want = ctx.atm.night > 0.3;
      if (want !== on) { on = want; halo.visible = on; real.forEach((l) => { l.visible = on; }); timer = 0; }
      if (!on) return;
      m.uniforms.uH.value = ctx.post.target?.height || 720;
      const f = ctx.camera.position, near = timer <= 0;
      let n = 0;
      if (near) { timer = 0.2; lights._near = []; }
      for (const l of list) {
        if (l.off) continue;
        const d = (l.x - f.x) ** 2 + (l.z - f.z) ** 2;
        if (d > 420 * 420) continue;
        if (n < MAX) { const k = ctx.atm.night * (0.6 + 0.4 * Math.min(l.power, 3)); pos[n * 3] = l.x; pos[n * 3 + 1] = l.y; pos[n * 3 + 2] = l.z; col[n * 3] = l._c[0] * k; col[n * 3 + 1] = l._c[1] * k; col[n * 3 + 2] = l._c[2] * k; size[n] = l.halo * 2; n++; }
        if (near && d < 60 * 60 && !l.noReal) lights._near.push([d / l.power, l]);
      }
      if (near) { lights._near.sort((a, b) => a[0] - b[0]); }
      real.forEach((r, i) => { const l = lights._near?.[i]?.[1]; if (!l || l.off) { r.intensity = 0; return; } r.position.set(l.x, l.y - 0.15, l.z); r.color.setRGB(...l._c); r.distance = l.range; r.intensity = l.power * 9 * ctx.atm.night; });
      g.setDrawRange(0, n);
      for (const k of ['position', 'color', 'size']) { g.attributes[k].clearUpdateRanges(); g.attributes[k].addUpdateRange(0, n * g.attributes[k].itemSize); g.attributes[k].needsUpdate = true; }
    },
  };
  void q;
  return lights;
}
