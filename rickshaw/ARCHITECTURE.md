# Sonapur Rickshaw: how it fits together

A 3D open-world driving game made from three phone videos of a rickshaw ride in
rural Bangladesh. Everything is code: no image, model or sound files. Plain ES
modules, three.js r186 (vendored), no build step.

Run it: `node dev/serve.mjs 8080`, open http://localhost:8080.

## The look

Match the footage: a hazy winter morning. Milky pale sky, soft warm sun, distant
trees fading to blue-grey, pale dusty asphalt with sand creeping in, tan and
bright green fields with yellow mustard strips, silver and rust tin houses, dark
bamboo groves, straw drying on the road, white round concrete guide posts.
Nothing cartoonish, nothing neon, nothing clean or new-looking. Dust, wear,
stains, uneven spacing, slightly crooked things. People and animals never get
hurt: they always jump clear.

## Conventions

- Metres, seconds, kilograms. x east, z south, y up. World is 4096 m square, centred on 0,0.
- Traffic drives on the LEFT.
- Along a road: `s` = distance from its start, `lat` = sideways offset, positive = RIGHT of increasing s.
  So a vehicle travelling with increasing s keeps to `lat < 0`; the other way, `lat > 0`.
- Any vehicle, person or model faces local **+Z**, with +X on its LEFT, and has its origin on the ground.
  `rotation.y = rot` turns +Z to (sin rot, cos rot).
- Building lots: local +Z is the front, facing the road. `lot.rot` is rotation.y. Lot x,z is the centre, w along local X, d along local Z.
- World placement must be deterministic: use `chunk.rng`, `makeRng(lot.seed)` or `hash()`, never Math.random (fine for runtime effects).
- UVs are in metres. Library materials already repeat to match.
- All colours in GLSL are linear; `srgb(r,g,b)` converts from 0-255.

## ctx

Every module exports `async function create(ctx)` (or sync) and returns a system
`{ update?(dt, realDt), ...public api }`. It is then reachable as `ctx.<name>`.
Module load order: rickshaw, vegetation, rural, bazar, city, traffic, people, fx,
audio, game, ui. Modules may be missing (tests load a few at a time): always
write `ctx.audio?.play(...)`, and only touch other modules from update() or event handlers.

| ctx.* | what |
|---|---|
| THREE, renderer, scene, camera, canvas | the basics |
| q | live quality settings (core/quality.js): viewDist, propDist, treeDist, cropDist, people, traffic, particles, clutter, texScale, mobile … |
| events | on(type, fn), emit(type, data) |
| time | { t, dt, frame, scale, paused } |
| layout | the map: roads, lots, fields, pois, route() … read world/layout.js |
| terrain | height(x,z), gridHeight, normal, surface(x,z), waterLevel(x,z), SURF |
| chunks | add({ name, radius, build(chunk) }) streams 128 m chunks; build may be a generator that yields between ~2 ms pieces |
| mats | get('tin') and friends: read render/materials.js |
| baker | bake/image/bakeArray: GPU-baked textures from GLSL: read render/texbaker.js |
| atm | setTime(hour), night (0..1), sunDir, patch(shader) |
| lights | add({x,y,z,color,power}) night lamps with halos; use chunk.light() in chunks |
| phys | addStatic, addBody, queryStatic, blast: read vehicle/physics.js |
| player | the rickshaw's state: pos, quat, vel, forward, speed (m/s), kmh, wheels[], damage, boost, object (Group that follows it) … |
| input | throttle, brake, steer, hand, boost, horn, touch, device, tap(name) |
| rig | cameras: set(mode), state 'drive'/'orbit'/'free', inside (true in HUD or seat view), shake(a) |
| post | params { speed, hit, fade, exposure } |
| store | get(key, default), set(key, value): localStorage, safe |
| rng | seeded random |

Helpers: `core/util.js` (clamp, lerp, smooth, damp, hash, makeRng, noise2, fbm2, SpatialHash),
`render/geo.js` (GeoBuilder: box, cyl, bar, tube, gable, quad, tri, add, build; `xf()` for matrices).

### Materials and shaders

Fog and sky are injected into every material through
`THREE.Material.prototype.onBeforeCompile`. If a material sets its own
`onBeforeCompile`, call `ctx.atm.patch(shader)` first line, and give it a unique
`customProgramCacheKey`. In shaders with fog, `uTime`, `uNight`, `uSunDir`,
`uSunCol` exist in the fragment stage. A ShaderMaterial that should fade in the
haze needs `fog: true`, `UniformsUtils.merge([UniformsLib.fog, …])` and the
fog chunks. Additive effects: `#define FOG_ADDITIVE`. Output is linear HDR
(1.0 is about white); no tone mapping in materials.
Foliage and cloth cut-outs: `alphaTest` ~0.4 with `alphaToCoverage: ctx.q.msaa > 0`, never sorted transparency.
Transparent ground decals: `depthWrite: false`, `polygonOffset`, renderOrder -45..-10 (roads are -50, water -40).

### Budgets (high preset, whole frame: 450 main-view draw calls, 1.6 M triangles; medium/low scale down through ctx.q)

| module | draw calls | triangles |
|---|---|---|
| ground, roads, water | 90 | 250 k |
| rickshaw | 35 | 60 k |
| vegetation | 60 | 550 k |
| rural | 60 | 200 k |
| bazar | 60 | 220 k |
| city | 60 | 220 k |
| traffic | 45 | 160 k |
| people | 20 | 150 k |
| fx | 8 | 20 k |

Per frame each module gets about 0.6 ms of JavaScript. Merge per chunk with
GeoBuilder, or use InstancedMesh; share materials; no per-object meshes for
small things. Bake at most ~8 textures per module, 512 by default, 1024 only for
things seen up close. No allocations in per-frame code paths.
Set castShadow only on things that matter.

### Physics hooks

- `chunk.collider({ x, z, hx, hz, rot, y0, y1, mat })` or `{ x, z, r, … }`: solid. `mat` picks the crash sound and debris: brick, concrete, tin, wood, bamboo, tree, metal, hay, cloth, clay, fruit.
- `breakable: impulse` (N·s; the rickshaw weighs 430 kg, so 250 = snapped at ~2 km/h, 2000 = ~17 km/h, 6000 = ~50 km/h) with `onBreak(info)`: swap or hide the visual and throw debris with `ctx.fx?.debris(...)`. Be generous: smashing through things is the fun.
- `soft: 5` for hay you plough through.
- `ctx.phys.addBody({...})`: loose things (baskets, crates, stools, drums) that sleep until hit. Update their instance matrix in `onSync(body)` with `body.place(pos, quat)`. Remove with `ctx.phys.removeBody(b)` in `chunk.onDispose`. Keep to ~40 per chunk.
- A body with `kinematic: true, knock: impulse` is a moving vehicle that turns into a tumbling one when hit hard enough.

### Events

Physics: `impact {player, body, other, impulse, speed, point, normal, kind: static|ground|body|break, mat}`, `break`, `scrape {point, speed, mat}`, `soft {point, speed, mat, collider}`, `land {air, vy}`, `splash {point, speed}`, `damage {zone, amount, local, impulse, speed, normal}`, `wrecked`, `repair`, `recover`, `teleport`.
Input: `action` (name) and `action:<name>`: camera, recover, pause, map, lights, action, time, radio, garage, photo.
World: `timeofday {hour, night}`, `camera {mode}`, `resize`, `ready`.
People: `dodge {pos}`, `animal {kind, pos}`.
Traffic: `honk {pos, kind}`, `nearmiss {pos, dist, kind}`.
Game: `game:state {state}`, `fare:start|pickup|dropoff|fail`, `money {amount, total, reason}`, `toast {text, kind}`, `combo {score, mult, label}`.

### Public API each module provides

- `ctx.rickshaw`: `group`, `setPaint({ body, trim, art })`, `setLights(on)`, `lightsOn`, `setPassenger(null | { seed, female })`
- `ctx.vegetation`, `ctx.rural`, `ctx.bazar`, `ctx.city`: nothing required
- `ctx.traffic`: `vehicles` (array of { body, kind, pos, vel, len }), `train` (null or { pos, vel, active })
- `ctx.people`: `scare(pos, radius)`, `spawnFare({ x, z, rot, seed })` -> `{ pos, wave(on), board(done), alight(x, z), remove() }`
- `ctx.fx`: `debris({ pos, vel, mat, count, color })`, `dust(pos, vel, amount)`, `sparks(pos, normal, count)`, `smoke(pos, amount, dark)`, `splash(pos, size)`, `feathers(pos)`, `beacon({ x, z, color }) -> { move(x,z), remove() }`
- `ctx.audio`: `play(name, { pos, gain, rate })`, `volume({ master, sfx, music })`, `resume()`, `radio(step)`
- `ctx.game`: `state`, `money`, `score`, `mission`, `start(mode)`, `quit()`, `target` (null or { x, z, label })
- `ctx.ui`: `toast(text)`, `openGarage()`, `loading`

## Testing without a GPU

`node dev/shot.mjs out.png "<query>" [--size 960x540] [--eval "js"] [--run file.js] [--more out2.png "js" …]`

Query options: `q=low|medium|high|ultra`; any quality key overrides (`viewDist=300`);
`only=rural,vegetation` or `skip=people` (always limit modules while working: faster);
`at=bandh2,70` (road, s, lat) or `at=x,z,rot`; `cam=chase|far|hud|seat|bumper`;
`t=17` time of day; `view=x,z,h,lx,lz,lh,fov` a fixed camera (heights above ground).
In --eval, `G` is ctx and `D` is `{ advance(seconds), update(dt), frame() }`; `return` a value to print it.
A load takes 15 to 30 s, a frame 1 to 4 s: take several shots per load with `--more`,
and after moving far run `await G.chunks.flush()`. Print `G.stats` for draw calls.
Drive in tests with `G.input.override = { throttle: 1, steer: 0.2 }`.
