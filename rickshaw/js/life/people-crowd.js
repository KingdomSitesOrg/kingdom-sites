// Draws the crowd: one instanced mesh per kind of figure and distance band,
// plus one light mesh for the far figures, one that only casts shadows, and
// soft contact patches under the feet. Knows nothing about behaviour.

import * as THREE from 'three';
import { bakeClips, clipTexture, bodyReach, REACH_N } from './people-rig.js';
import { buildKind, buildFar, KIND_NAMES } from './people-body.js';
import { bakeTextures, crowdMaterials, WHO_W, NOW_W } from './people-look.js';

const LEVEL = { low: { near: 9, mid: 26, maxNear: 7, maxMid: 26 }, medium: { near: 13, mid: 38, maxNear: 13, maxMid: 45 }, high: { near: 18, mid: 58, maxNear: 18, maxMid: 54 }, ultra: { near: 24, mid: 80, maxNear: 34, maxMid: 130 } };

export async function createCrowd(ctx, cap, breathe) {
  const { scene, q, camera } = ctx, lv = LEVEL[ctx.quality] || LEVEL.high;
  const clips = bakeClips();
  await breathe();
  const tex = bakeTextures(ctx);
  const dataTex = (w) => { const d = new Float32Array(w * cap * 4), t = new THREE.DataTexture(d, w, cap, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
  const who = dataTex(WHO_W), now = dataTex(NOW_W), W = who.image.data, N = now.image.data;
  const reach = bodyReach(clips);
  const uniforms = { tClip: { value: clipTexture(clips) }, tWho: { value: who }, tNow: { value: now }, uT: ctx.atm.uniforms.uTime };
  const mat = crowdMaterials(ctx, tex, uniforms);
  const root = new THREE.Group(); root.name = 'people'; root.matrixAutoUpdate = false; scene.add(root);

  const batch = (geo, material, depth, max, name) => {
    const g = new THREE.InstancedBufferGeometry(); // own copy of the attribute table, shared buffers
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(geo.index); g.boundingSphere = geo.boundingSphere; g.instanceCount = Infinity;
    const id = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aId', id);
    const m = new THREE.InstancedMesh(g, material, max);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.matrixAutoUpdate = false; m.count = 0; m.visible = false; m.name = name; m.receiveShadow = true;
    if (depth) m.customDepthMaterial = depth;
    m.userData = { id, max, n: 0 };
    root.add(m);
    return m;
  };
  const near = {}, mid = {}, all = [];
  for (const k of KIND_NAMES) {
    near[k] = batch(buildKind(k, 0), mat.near, null, Math.min(cap, lv.maxNear + 8), `people:${k}:near`);
    mid[k] = batch(buildKind(k, 1), mat.near, null, Math.min(cap, lv.maxMid + 10), `people:${k}:mid`);
    all.push(near[k], mid[k]);
    await breathe();
  }
  const farGeo = buildFar();
  const far = batch(farGeo, mat.far, null, cap, 'people:far');
  // All shadows come from the light figure, slightly shrunk; it is never drawn itself.
  const proxy = batch(farGeo, mat.far, mat.farDepth, cap, 'people:shadow');
  proxy.castShadow = true; proxy.receiveShadow = false;
  // The wide shadow map skips whoever stands well inside the sharp one: they come last in the list.
  let nWide = 0, nClose = 0; const close = new Array(cap);
  proxy.onBeforeShadow = (r, o, cam, sc) => { o.count = sc === ctx.atm.sun.shadow.getCamera(1) ? nWide : o.userData.n; }; proxy.onAfterShadow = (r, o) => { o.count = 0; };
  all.push(far, proxy);

  const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const blobMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, vertexShader: 'varying vec2 vQ; varying float vA; void main(){ vQ=uv*2.-1.; vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.); vA=smoothstep(42.,20.,-p.z); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec2 vQ; varying float vA; void main(){ float r=dot(vQ,vQ); float a=exp(-r*3.4)*smoothstep(1.,.6,r); gl_FragColor=vec4(.02,.016,.012,a*.62*vA); }' });
  const blob = new THREE.InstancedMesh(blobGeo, blobMat, 90);
  blob.instanceMatrix.setUsage(THREE.DynamicDrawUsage); blob.frustumCulled = false; blob.matrixAutoUpdate = false; blob.renderOrder = -12; blob.name = 'people:contact'; blob.visible = false; root.add(blob);

  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), sphere = new THREE.Sphere(new THREE.Vector3(), 1.6), cast = new THREE.Sphere(sphere.center, 3);
  let nearD = lv.near, midD = lv.mid, nBlob = 0, closeD = 0;
  const cx = { x: 0, y: 0, z: 0 };

  /** Writes a turn-and-scale matrix for instance n. */
  const place = (a, n, x, y, z, s, sn, cs, sy = s) => { const o = n * 16; a[o] = cs * s; a[o + 1] = 0; a[o + 2] = -sn * s; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = sn * s; a[o + 9] = 0; a[o + 10] = cs * s; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1; };
  const push = (m, p, sn, cs) => { const u = m.userData; if (u.n >= u.max) return false; place(m.instanceMatrix.array, u.n, p.x, p.y, p.z, p.scale, sn, cs); u.id.array[u.n++] = p.slot; return true; };

  /** How far a pose sticks out in local direction k (0..16), at t seconds into a clip. */
  const poseReach = (c, t, k) => { const f = (t / c.dur) * (c.loop ? c.n : c.n - 1), i = Math.floor(f), a = c.loop ? ((i % c.n) + c.n) % c.n : Math.min(c.n - 1, Math.max(0, i)), b = c.loop ? (a + 1) % c.n : Math.min(c.n - 1, a + 1), k0 = Math.floor(k) % REACH_N, k1 = (k0 + 1) % REACH_N, A = (c.base + a) * REACH_N, Bb = (c.base + b) * REACH_N; return Math.max(reach[A + k0], reach[A + k1], reach[Bb + k0], reach[Bb + k1]); };

  const crowd = {
    /** How far a person's body reaches from the spot they stand on, towards the world direction (ux, uz). */
    reach(p, ux, uz) { const k = ((((Math.atan2(ux, uz) - p.rot) / (Math.PI * 2)) % 1) + 1) % 1 * REACH_N, r = poseReach(p.a, p.ta, k); return (p.blend > 0 ? Math.max(r, poseReach(p.b, p.tb, k)) : r) * p.scale; },
    clips: clips.info, root, stats: { near: 0, mid: 0, far: 0 },
    /** Gives a slot its looks. */
    wear(slot, outfit) { W.set(outfit.rows, slot * WHO_W * 4); who.needsUpdate = true; },
    /** Shows or hides the optional parts of a person. */
    setMask(slot, mask) { const o = slot * WHO_W * 4 + 28; if (W[o] === mask) return; W[o] = mask; who.needsUpdate = true; },
    /** Is any of this in the picture (or, with `shade`, can its shadow be)? */
    visible(x, y, z, r, shade) { sphere.center.set(x, y, z); const R = sphere.radius; sphere.radius = shade ? Math.max(r, cast.radius) : r; const v = frustum.intersectsSphere(sphere); sphere.radius = R; return v; },
    /** Soft dark patch where something touches the ground. */
    blob(x, y, z, size, sn, cs) { const dx = x - cx.x, dz = z - cx.z; if (nBlob < 90 && dx * dx + dz * dz < 1764) place(blob.instanceMatrix.array, nBlob++, x, y + 0.015, z, size, sn, cs); },
    begin() {
      for (const m of all) m.userData.n = 0;
      nBlob = 0; nClose = 0;
      const S = crowd.stats;
      // Keep the detailed figures within budget however thick the crowd is.
      if (S.near > lv.maxNear) nearD = Math.max(5, nearD - 0.6); else if (S.near < lv.maxNear - 3 && nearD < lv.near) nearD += 0.25;
      if (S.mid > lv.maxMid) midD = Math.max(14, midD - 1); else if (S.mid < lv.maxMid - 8 && midD < lv.mid) midD += 0.5;
      S.near = S.mid = S.far = 0;
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      // Someone out of the picture still counts if their shadow can fall into it.
      const d = ctx.atm.sunDir, up = Math.max(0.14, Math.abs(d?.y ?? 0.5)); cast.radius = 1.6 + Math.min(11, (1.7 * Math.sqrt(1 - Math.min(0.99, up * up))) / up); closeD = Math.max(0, q.shadowFar * 0.19 - cast.radius * 0.5);
      const c = camera.position; cx.x = c.x; cx.y = c.y; cx.z = c.z;
    },
    /** Adds a person for this frame: { slot, kind, x, y, z, rot, scale, a, ta, b, tb, blend, hy, hp, wind, blink, fade }. a, b are clips; ta, tb seconds. */
    draw(p) {
      const dx = p.x - cx.x, dy = p.y + 0.9 - cx.y, dz = p.z - cx.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      sphere.center.set(p.x, p.y + 0.9, p.z);
      const seen = frustum.intersectsSphere(sphere);
      const casts = d < q.shadowFar * 0.8 && (seen || frustum.intersectsSphere(cast));
      if (!seen && !casts) return false;
      // --- which frames
      const o = p.slot * NOW_W * 4, A = p.a, Bc = p.b;
      let k = (p.ta / A.dur) * A.n, i = Math.floor(k);
      if (A.loop) { N[o] = A.base + (((i % A.n) + A.n) % A.n); N[o + 1] = A.base + ((((i + 1) % A.n) + A.n) % A.n); N[o + 4] = k - i; } else { k = Math.min(A.n - 1, Math.max(0, (p.ta / A.dur) * (A.n - 1))); i = Math.floor(k); N[o] = A.base + i; N[o + 1] = A.base + Math.min(A.n - 1, i + 1); N[o + 4] = k - i; }
      if (p.blend > 0.002) {
        k = (p.tb / Bc.dur) * Bc.n; i = Math.floor(k);
        if (Bc.loop) { N[o + 2] = Bc.base + (((i % Bc.n) + Bc.n) % Bc.n); N[o + 3] = Bc.base + ((((i + 1) % Bc.n) + Bc.n) % Bc.n); } else { k = Math.min(Bc.n - 1, Math.max(0, (p.tb / Bc.dur) * (Bc.n - 1))); i = Math.floor(k); N[o + 2] = Bc.base + i; N[o + 3] = Bc.base + Math.min(Bc.n - 1, i + 1); }
        N[o + 5] = k - i; N[o + 6] = p.blend;
      } else { N[o + 2] = N[o]; N[o + 3] = N[o + 1]; N[o + 5] = 0; N[o + 6] = 0; }
      N[o + 7] = p.fade; N[o + 8] = p.hy; N[o + 9] = p.hp; N[o + 10] = p.wind; N[o + 11] = p.blink;
      const sn = Math.sin(p.rot), cs = Math.cos(p.rot);
      if (seen) { if (d < nearD && push(near[p.kind], p, sn, cs)) crowd.stats.near++; else if (d < midD && push(mid[p.kind], p, sn, cs)) crowd.stats.mid++; else { push(far, p, sn, cs); crowd.stats.far++; } }
      if (casts) { if (d < closeD) close[nClose++] = p; else push(proxy, p, sn, cs); }
      if (d < 42 && seen && nBlob < 90 && !p.airborne) { place(blob.instanceMatrix.array, nBlob++, p.x, p.y + 0.015, p.z, p.wide ? 1.7 * p.scale : 1.05 * p.scale, sn, cs); }
      return seen;
    },
    end() {
      nWide = proxy.userData.n; for (let i = 0; i < nClose; i++) { const p = close[i]; push(proxy, p, Math.sin(p.rot), Math.cos(p.rot)); close[i] = null; }
      for (const m of all) {
        const u = m.userData, n = u.n;
        m.count = m === proxy ? 0 : n; m.visible = n > 0;
        if (!n) continue;
        m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true;
        u.id.clearUpdateRanges(); u.id.addUpdateRange(0, n); u.id.needsUpdate = true;
      }
      blob.count = nBlob; blob.visible = nBlob > 0;
      if (nBlob) { blob.instanceMatrix.clearUpdateRanges(); blob.instanceMatrix.addUpdateRange(0, nBlob * 16); blob.instanceMatrix.needsUpdate = true; }
      now.needsUpdate = true;
    },
  };
  return crowd;
}
