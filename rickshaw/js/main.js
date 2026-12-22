// Boot and main loop. Every system hangs off one `ctx` object.

import * as THREE from 'three';
import { Events, makeRng, clamp, damp, smooth } from './core/util.js';
import { PRESETS, detectPreset } from './core/quality.js';
import { createInput } from './core/input.js';
import { createAtmosphere } from './render/atmosphere.js';
import { TexBaker } from './render/texbaker.js';
import { createMaterials } from './render/materials.js';
import { createPost } from './render/post.js';
import { createLights } from './render/lights.js';
import { createLayout, RAIL_X } from './world/layout.js';
import { createChunks } from './world/chunks.js';
import { createTerrain } from './world/terrain.js';
import { createRoads } from './world/roads.js';
import { createPhysics, createPlayer } from './vehicle/physics.js';
import { createCameraRig } from './vehicle/camera.js';

// Loaded in this order; each exports create(ctx) and returns { update?(dt), ... }.
const MODULES = [
  ['rickshaw', './vehicle/rickshaw.js', 'Polishing the chrome'],
  ['vegetation', './world/vegetation.js', 'Growing bamboo and mustard'],
  ['rural', './world/rural.js', 'Drying straw on the road'],
  ['bazar', './world/bazar.js', 'Opening the bazar'],
  ['city', './world/city.js', 'Wiring up the city'],
  ['traffic', './life/traffic.js', 'Letting the buses out'],
  ['people', './life/people.js', 'Waking the neighbours'],
  ['fx', './fx/fx.js', 'Kicking up dust'],
  ['audio', './audio/audio.js', 'Tuning the horn'],
  ['game', './game/game.js', 'Finding passengers'],
  ['ui', './ui/ui.js', 'Painting the signs'],
];

const params = new URLSearchParams(location.search);
const num = (k) => (params.has(k) ? Number(params.get(k)) : undefined);

const store = {
  get(k, d) { try { const v = localStorage.getItem(`rickshaw.${k}`); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`rickshaw.${k}`, JSON.stringify(v)); } catch { /* private mode */ } },
};

const bar = document.getElementById('load-bar'), label = document.getElementById('load-text');
const progress = (p, text) => { if (bar) { bar.style.transform = `scaleX(${clamp(p, 0, 1)})`; bar.closest('#loading')?.style.setProperty('--p', clamp(p, 0, 1).toFixed(3)); } if (text && label) label.textContent = text; };
const breathe = () => new Promise((r) => setTimeout(r, 0));

async function boot() {
  const canvas = document.getElementById('view');
  let presetName = PRESETS[params.get('q')] ? params.get('q') : PRESETS[store.get('quality')] ? store.get('quality') : detectPreset();
  // If the last visit never got past loading (a phone that ran out of memory reloads the page), step down once.
  const steps = ['low', 'medium', 'high', 'ultra'], died = store.get('booting', null);
  if (died && !params.has('q') && !params.has('headless')) { presetName = steps[Math.max(0, steps.indexOf(died) - 1)]; store.set('quality', presetName); }
  if (!params.has('headless')) store.set('booting', presetName);
  const q = { ...PRESETS[presetName] };
  for (const k in q) if (params.has(k)) q[k] = typeof q[k] === 'boolean' ? params.get(k) !== '0' : typeof q[k] === 'number' ? Number(params.get(k)) : params.get(k);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;

  const ctx = {
    THREE, canvas, renderer, params, store, q, quality: presetName, scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(60, 16 / 9, 0.15, 2600), events: new Events(), rng: makeRng(1971),
    time: { t: 0, dt: 0, frame: 0, scale: 1, paused: false }, systems: [], focus: null, headless: params.has('headless'), godMode: false, progress,
    /** Reloads with another quality preset. */
    setQuality(name) { store.set('quality', name); const u = new URL(location.href); u.searchParams.delete('q'); location.replace(u); },
  };
  window.__game = ctx;
  ctx.mobile = matchMedia('(pointer: coarse)').matches;

  progress(0.03, 'Mixing the haze');
  await breathe();
  ctx.atm = createAtmosphere(ctx);
  ctx.post = createPost(ctx);
  ctx.baker = new TexBaker(renderer, q);
  ctx.mats = createMaterials(ctx);
  progress(0.06, 'Drawing the map');
  await breathe();
  ctx.layout = createLayout();
  ctx.lights = createLights(ctx);
  ctx.chunks = createChunks(ctx);
  ctx.terrain = await createTerrain(ctx, (p) => progress(0.06 + p * 0.3, 'Raising the embankment'));
  ctx.phys = createPhysics(ctx);
  ctx.roads = createRoads(ctx);
  ctx.input = createInput(ctx);
  ctx.player = createPlayer(ctx);
  ctx.scene.add(ctx.player.object);
  ctx.rig = createCameraRig(ctx);
  ctx.focus = ctx.player.pos;

  const resize = () => {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    ctx.camera.aspect = w / h; ctx.camera.updateProjectionMatrix();
    ctx.post.setSize(w, h);
    ctx.events.emit('resize', { w, h });
  };
  addEventListener('resize', resize);
  resize();

  const only = params.get('only')?.split(',').filter(Boolean), skip = params.get('skip')?.split(',') || [];
  const list = MODULES.filter(([n]) => (!only || only.includes(n)) && !skip.includes(n));
  for (let i = 0; i < list.length; i++) {
    const [name, path, text] = list[i];
    progress(0.38 + 0.3 * (i / list.length), text);
    await breathe();
    try {
      const mod = await import(path);
      const sys = (await mod.create(ctx)) || {};
      sys.name = name;
      ctx[name] = sys;
      ctx.systems.push(sys);
    } catch (err) { console.error(`[module ${name}]`, err); }
  }

  // What the town and the railway add to the ground: raised pavements, medians, the timber deck at crossings.
  const extra = ctx.city?.groundY, rails = ctx.traffic?.crossings;
  if (extra || rails) {
    const bare = ctx.terrain.height;
    ctx.terrain.height = (x, z) => {
      let y = bare(x, z);
      if (extra) y += extra(x, z);
      if (rails && Math.abs(x - RAIL_X) < 2.4 && ctx.layout.roadAt(x, z)?.edge < 0) y += 0.05 * smooth(2.4, 1.7, Math.abs(x - RAIL_X));
      return y;
    };
  }

  const at = params.get('at');
  if (at) {
    const a = at.split(',');
    if (ctx.layout.road[a[0]]) ctx.player.placeOnRoad(a[0], Number(a[1]) || 0, Number(a[2] ?? -1.6), a[3] === 'back');
    else ctx.player.teleport(Number(a[0]), Number(a[1]), Number(a[2]) || 0);
  }
  if (params.has('t')) ctx.atm.setTime(num('t'));
  if (params.has('cam')) ctx.rig.set(params.get('cam'));
  if (params.has('view')) { // x,z,height above ground, look x,z,height, fov: a fixed camera for screenshots
    const [x, z, h, lx, lz, lh, fov] = params.get('view').split(',').map(Number);
    ctx.rig.state = 'free'; ctx.focus = new THREE.Vector3(x, 0, z);
    ctx.camera.position.set(x, ctx.terrain.height(x, z) + h, z); ctx.camera.lookAt(lx, ctx.terrain.height(lx, lz) + lh, lz);
    if (fov) { ctx.camera.fov = fov; ctx.camera.updateProjectionMatrix(); }
    ctx.camera.updateMatrixWorld(); ctx.post.noBlur = true;
  }
  ctx.rig.snap(); ctx.rig.update(1 / 60);

  progress(0.7, 'Laying out the villages');
  await breathe();
  await ctx.chunks.flush((p) => progress(0.7 + p * 0.24, 'Laying out the villages'), ctx.headless ? Infinity : q.viewDist * 0.6);

  // ------------------------------------------------------------ loop
  const update = (dtReal) => {
    const T = ctx.time, dt = T.paused ? 0 : dtReal * T.scale;
    T.dt = dt; T.t += dt; T.frame++;
    ctx.input.update(dtReal);
    if (dt > 0) ctx.phys.update(dt);
    ctx.rig.update(dt > 0 ? dt : dtReal * (ctx.rig.state === 'orbit' ? 1 : 0.0001));
    ctx.atm.update(dt);
    for (const s of ctx.systems) if (s.update) { try { s.update(dt, dtReal); } catch (err) { if (!s._err) { s._err = true; console.error(`[update ${s.name}]`, err); } } }
    ctx.chunks.update(dtReal);
    ctx.terrain.update();
    ctx.lights.update(dt);
  };
  const frame = () => {
    renderer.info.reset();
    ctx.stats = ctx.post.render(ctx.scene, ctx.camera);
    ctx.stats.totalCalls = renderer.info.render.calls;
  };
  ctx.debug = {
    /** Simulates `seconds` without drawing. */
    advance(seconds, step = 1 / 60) { for (let t = 0; t < seconds; t += step) update(step); },
    frame, update,
  };

  progress(0.95, 'Starting the motor');
  await breathe();
  update(1 / 60);
  try { if (!ctx.headless) await renderer.compileAsync(ctx.scene, ctx.camera); } catch (err) { console.warn('compile', err); }
  frame();
  progress(1, 'Ready');
  document.body.classList.add('ready');
  ctx.ready = true;
  ctx.events.emit('ready', {});
  if (ctx.headless) return;
  setTimeout(() => store.set('booting', null), 6000); // survived the first seconds

  // Keep the frame rate up by trading resolution within the preset's range.
  let last = performance.now(), avg = 16, since = 0;
  const loop = (now) => {
    requestAnimationFrame(loop);
    const raw = now - last;
    last = now;
    if (document.hidden) return;
    const dt = clamp(raw / 1000, 0.001, 0.066);
    update(dt);
    frame();
    if (raw < 200) avg = damp(avg, raw, 1.2, dt);
    ctx.fps = 1000 / avg;
    since += dt;
    if (since > 1.5 && !ctx.time.paused && store.get('autoScale', true)) {
      const s = ctx.post.scale;
      if (avg > 24 && s > q.minScale) { ctx.post.scale = Math.max(q.minScale, s - 0.1); resize(); since = 0; }
      else if (avg < 14.5 && s < 1) { ctx.post.scale = Math.min(1, s + 0.05); resize(); since = -4; }
    }
  };
  requestAnimationFrame(loop);
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById('load-text');
  if (el) el.textContent = /webgl/i.test(String(err)) ? 'This browser has WebGL 2 switched off, so the game cannot draw. Try Chrome, Safari 16+ or Firefox.' : `Could not start: ${err.message}`;
});
