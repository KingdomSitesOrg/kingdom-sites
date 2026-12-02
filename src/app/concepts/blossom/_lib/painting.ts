/* The dusk painting behind the Blossom concept.

   Nothing here is a picture file. The scene is painted by this code, one
   brush mark at a time, on a canvas: a teal evening sky, a far town, a dark
   street covered in fallen petals, and a canopy of blossom overhead. The
   marks are placed with a steady random source, so it is the same painting
   on every visit and at every screen size.

   The painting is made in layers, each on its own canvas, so the page can
   move them apart: the sky and street stay still, and the two halves of the
   canopy sway and part as the page scrolls (see BlossomCanopy.tsx). */

import {
  clamp,
  clustered,
  colorAt,
  createRandom,
  createWander,
  dab,
  lerp,
  mix,
  paint,
  rgb,
  type ColorStop,
  type Rgb,
} from './brush'

/** A box in the painting, in CSS pixels from its top left. */
export type Box = { left: number; top: number; width: number; height: number }

export type Scene = {
  width: number
  height: number
  /** Where the street meets the sky, in CSS pixels from the top. */
  streetY: number
  /** The app screens standing on the street: petals gather at their feet. */
  screens: Box[]
  /** Where words are written, so loose petals stay off them. */
  quiet: Box[]
}

/** Which piece of the canopy a canvas carries: the two halves over the first screen, or the bough over the close. */
export type CanopyPart = 'left' | 'right' | 'closing'

type Point = { x: number; y: number }

const WHITE = rgb('#ffffff')
const NIGHT = rgb('#100f28')
const CANOPY_SHADE = rgb('#1f0d33')

/** Below this width the page stacks its words above its screens (the same number as the stylesheet's). */
const STACKED_BELOW = 960

/* The sky from the top of the painting (0) down to the street (1). */
const SKY: ColorStop[] = [
  { at: 0, color: rgb('#1b1950') },
  { at: 0.12, color: rgb('#22407c') },
  { at: 0.26, color: rgb('#2b86a8') },
  { at: 0.43, color: rgb('#4fbdc1') },
  { at: 0.66, color: rgb('#8cdbcb') },
  { at: 0.87, color: rgb('#c4ecd6') },
  { at: 0.965, color: rgb('#f3e0bf') },
  { at: 1, color: rgb('#f3bd9b') },
]

/* The street from where it meets the sky (0) down to the foot of the painting (1). */
const STREET: ColorStop[] = [
  { at: 0, color: rgb('#211f57') },
  { at: 0.25, color: rgb('#17153f') },
  { at: 1, color: NIGHT },
]

const PETAL_PINKS = [rgb('#f69cba'), rgb('#e56798'), rgb('#ffd4df'), rgb('#c23876')]

/* The blossom, from the shadow deep inside the canopy to the petals that catch the last light.
   `lift` moves a layer up (negative) or down (positive) inside its cluster: the pale petals
   sit low, where the evening sky lights them, and the shadow sits high. */
const BLOSSOM_LAYERS = [
  { color: rgb('#1f0d33'), marks: 22, size: 1.6, lift: -0.3, alpha: 0.96 },
  { color: rgb('#4a114b'), marks: 22, size: 1.35, lift: -0.2, alpha: 0.95 },
  { color: rgb('#7b185c'), marks: 22, size: 1.15, lift: -0.08, alpha: 0.95 },
  { color: rgb('#b22d70'), marks: 19, size: 1, lift: 0.06, alpha: 0.95 },
  { color: rgb('#da568b'), marks: 12, size: 0.88, lift: 0.17, alpha: 0.95 },
  { color: rgb('#f287ab'), marks: 6, size: 0.78, lift: 0.27, alpha: 0.95 },
  { color: rgb('#ffc9d8'), marks: 2, size: 0.62, lift: 0.35, alpha: 0.95 },
]

/** Branches go on after this many blossom layers, so they show through the gaps. */
const LAYERS_BEHIND_BRANCHES = 2

/* A bough of the canopy: a curve, how wide the blossom is at each end (in
   pixels on a 1440-wide screen), and how many clusters of blossom it carries. */
type Bough = { from: Point; bend: Point; to: Point; startWidth: number; endWidth: number; clusters: number }

type Cluster = { x: number; y: number; reach: number }

function pointOnCurve(from: Point, bend: Point, to: Point, t: number): Point {
  const a = (1 - t) * (1 - t)
  const b = 2 * (1 - t) * t
  const c = t * t
  return { x: a * from.x + b * bend.x + c * to.x, y: a * from.y + b * bend.y + c * to.y }
}

/** True when a point falls inside one of the parts of the painting that hold words. */
function isQuiet(scene: Scene, x: number, y: number): boolean {
  const margin = 8
  return scene.quiet.some(
    (box) => x > box.left - margin && x < box.left + box.width + margin && y > box.top - margin && y < box.top + box.height + margin,
  )
}

/** How big to paint, so a phone gets finer marks than a desktop. */
function brushScale(width: number): number {
  return clamp(width / 1440, 0.5, 1.2)
}

/* ───────── Sky ───────── */

/** The sky's colour at a height, from the top of the painting (0) to the street (1). Where the
    page stacks, the words sit near the top, so the sky reaches its light teal sooner there. */
function skyColor(scene: Scene, position: number): Rgb {
  const stacked = scene.width < STACKED_BELOW
  return colorAt(SKY, stacked ? Math.pow(clamp(position, 0, 1), 0.5) : position)
}

function paintSky(ctx: CanvasRenderingContext2D, scene: Scene, scale: number): void {
  const random = createRandom(11)
  const { width, streetY } = scene

  for (let y = 0; y < streetY; y += 2) {
    ctx.fillStyle = paint(skyColor(scene, y / streetY))
    ctx.fillRect(0, y, width, 2)
  }

  // Long, level strokes a shade lighter or darker than the sky under them, so it reads as painted.
  const strokes = Math.round((width * streetY) / 620)
  for (let index = 0; index < strokes; index++) {
    const x = random() * width
    const y = random() * streetY
    const sky = skyColor(scene, clamp(y / streetY + (random() - 0.5) * 0.07, 0, 1))
    const lean = random()
    const tone = lean > 0.42 ? mix(sky, WHITE, (lean - 0.42) * 0.3) : mix(sky, NIGHT, (0.42 - lean) * 0.2)
    const length = lerp(34, 150, random()) * scale
    const thickness = lerp(1.6, 5.5, random()) * scale
    dab(ctx, x, y, length, thickness, (random() - 0.5) * 0.06, paint(tone, lerp(0.16, 0.42, random())))
  }
}

function paintClouds(ctx: CanvasRenderingContext2D, scene: Scene, scale: number): void {
  const random = createRandom(23)
  const { width, streetY } = scene
  const tints = [rgb('#c9f2e2'), rgb('#f8cdd6'), rgb('#dff6ea')]
  const banks = Math.max(4, Math.round(width / 260))

  for (let bank = 0; bank < banks; bank++) {
    const centerX = random() * width
    const centerY = lerp(0.46, 0.88, random()) * streetY
    const tint = tints[bank % tints.length]
    const reach = lerp(110, 250, random()) * scale
    for (let index = 0; index < 46; index++) {
      const x = centerX + clustered(random) * reach
      const y = centerY + clustered(random) * 13 * scale
      const length = lerp(22, 88, random()) * scale
      const thickness = lerp(1.4, 4.6, random()) * scale
      const tilt = (random() - 0.5) * 0.05
      dab(ctx, x, y, length, thickness, tilt, paint(tint, lerp(0.07, 0.2, random())))
    }
  }
}

/* ───────── The far town ───────── */

function paintTown(ctx: CanvasRenderingContext2D, scene: Scene, scale: number): void {
  const random = createRandom(37)
  const { width, streetY } = scene
  const wander = createWander(random)
  const farHills = rgb('#3d7ea6')
  const nearTrees = rgb('#1b1a4c')

  // A hazy ridge far away, then a darker line of trees in front of it.
  const ridges = [
    { color: farHills, tall: 42, rough: 0.0042, alpha: 0.8, offset: 0 },
    { color: nearTrees, tall: 28, rough: 0.0085, alpha: 0.97, offset: 19 },
  ]
  for (const ridge of ridges) {
    for (let x = -10; x < width + 10; x += 4 * scale) {
      const profile = wander(x * ridge.rough + ridge.offset) * 0.65 + wander(x * ridge.rough * 3.1 + ridge.offset) * 0.35
      const top = streetY - (8 + profile * ridge.tall) * scale
      for (let y = top; y < streetY + 4 * scale; y += 4.5 * scale) {
        const size = lerp(3.5, 7.5, random()) * scale
        const markX = x + clustered(random) * 4 * scale
        const markY = y + random() * 3 * scale
        dab(ctx, markX, markY, size, size * 0.8, random() * Math.PI, paint(ridge.color, ridge.alpha))
      }
    }
  }

  // Houses among the trees, dark against the last of the sky: a wall and a roof each.
  const houses = Math.round(width / (92 * scale))
  for (let index = 0; index < houses; index++) {
    const houseWidth = lerp(26, 58, random()) * scale
    const wallHeight = lerp(12, 30, random()) * scale
    const roofHeight = lerp(8, 17, random()) * scale
    const left = (index + random() * 0.8) * (width / houses)
    const base = streetY + 2 * scale
    const wobble = () => (random() - 0.5) * 2.4 * scale
    const wall = mix(nearTrees, NIGHT, random() * 0.5)

    ctx.fillStyle = paint(wall)
    ctx.beginPath()
    ctx.moveTo(left + wobble(), base)
    ctx.lineTo(left + wobble(), base - wallHeight + wobble())
    ctx.lineTo(left - 5 * scale, base - wallHeight + wobble())
    ctx.lineTo(left + houseWidth * lerp(0.3, 0.7, random()), base - wallHeight - roofHeight + wobble())
    ctx.lineTo(left + houseWidth + 5 * scale, base - wallHeight + wobble())
    ctx.lineTo(left + houseWidth + wobble(), base - wallHeight + wobble())
    ctx.lineTo(left + houseWidth + wobble(), base)
    ctx.closePath()
    ctx.fill()
  }
}

/* ───────── The street ───────── */

function paintStreet(ctx: CanvasRenderingContext2D, scene: Scene, scale: number): void {
  const random = createRandom(41)
  const { width, height, streetY } = scene
  const depth = height - streetY
  if (depth <= 0) return

  for (let y = streetY; y < height; y += 2) {
    ctx.fillStyle = paint(colorAt(STREET, (y - streetY) / depth))
    ctx.fillRect(0, y, width, 2)
  }

  const tones = [rgb('#2d2a74'), rgb('#121030'), rgb('#3b2a6f'), rgb('#1d2a66')]
  const strokes = Math.round((width * depth) / 520)
  for (let index = 0; index < strokes; index++) {
    const y = streetY + random() * depth
    const tone = tones[Math.floor(random() * tones.length)]
    const length = lerp(30, 140, random()) * scale
    const thickness = lerp(1.4, 4.4, random()) * scale
    dab(ctx, random() * width, y, length, thickness, 0, paint(tone, lerp(0.14, 0.36, random())))
  }
}

/** Petals lying on the street. `gathered` draws them toward the middle, for a strip of street with no hard ends. */
function paintFallenPetals(ctx: CanvasRenderingContext2D, scene: Scene, scale: number, gathered: boolean): void {
  const random = createRandom(67)
  const { width, height, streetY } = scene
  const depth = height - streetY
  if (depth <= 0) return
  const petals = Math.round((width * depth) / 520)

  for (let index = 0; index < petals; index++) {
    // Near the horizon the petals are small and close together; nearer the viewer, bigger and fewer.
    const near = Math.pow(random(), 1.7)
    const y = streetY + 6 * scale + near * (depth - 8 * scale)
    const size = lerp(1.4, 5.2, near) * scale
    const tone = PETAL_PINKS[Math.floor(random() * PETAL_PINKS.length)]
    const x = gathered ? width / 2 + clustered(random) * width * 0.62 : random() * width
    const alpha = lerp(0.35, 0.85, random())
    if (isQuiet(scene, x, y)) continue
    dab(ctx, x, y, size, size * 0.42, (random() - 0.5) * 0.9, paint(tone, alpha))
  }
}

/** The petals the wind has pushed up against the foot of each app screen: a small drift under every one. */
function paintPetalDrifts(ctx: CanvasRenderingContext2D, scene: Scene, scale: number): void {
  const random = createRandom(53)

  for (const screen of scene.screens) {
    const centerX = screen.left + screen.width / 2
    const foot = screen.top + screen.height
    const room = Math.max(12, Math.min(34 * scale, scene.height - foot - 4))
    for (let index = 0; index < 46; index++) {
      // Thick against the screen, thinning out below it.
      const away = Math.pow(random(), 1.8)
      const x = centerX + clustered(random) * screen.width * 0.72
      const y = foot + 3 + away * room
      const size = lerp(2.2, 4.6, random()) * Math.max(scale, 0.7)
      const tone = PETAL_PINKS[Math.floor(random() * PETAL_PINKS.length)]
      const alpha = lerp(0.55, 0.95, random())
      if (isQuiet(scene, x, y)) continue
      dab(ctx, x, y, size, size * 0.45, (random() - 0.5) * 0.9, paint(tone, alpha))
    }
  }
}

function paintLoosePetals(ctx: CanvasRenderingContext2D, scene: Scene, scale: number): void {
  const random = createRandom(101)
  const pinks = [rgb('#ffd4df'), rgb('#f69cba'), rgb('#e56798')]
  const petals = Math.round(scene.width / 26)
  for (let index = 0; index < petals; index++) {
    const x = random() * scene.width
    const y = lerp(0.08, 0.97, random()) * scene.streetY
    const size = lerp(2.2, 4.8, random()) * scale
    const turn = random() * Math.PI
    const tone = pinks[Math.floor(random() * pinks.length)]
    const alpha = lerp(0.55, 0.95, random())
    if (isQuiet(scene, x, y)) continue
    dab(ctx, x, y, size, size * 0.55, turn, paint(tone, alpha))
  }
}

/* ───────── The canopy ───────── */

/* Where each piece of the canopy grows, as fractions of the place it hangs over.
   Over the first screen the canopy is two halves that meet in the middle of the
   top edge, so that when they move apart the sky opens between them. */
function canopyBoughs(width: number, height: number, part: CanopyPart): Bough[] {
  const at = (x: number, y: number): Point => ({ x: x * width, y: y * height })
  const stacked = width < STACKED_BELOW

  // The closing bough reaches in from the right-hand edge of the page, above and beside the words.
  if (part === 'closing') {
    if (stacked) {
      return [
        { from: at(1.12, 0.2), bend: at(0.6, 0.06), to: at(0.14, 0.13), startWidth: 140, endWidth: 36, clusters: 84 },
        { from: at(1.12, 0.1), bend: at(0.99, 0.18), to: at(0.93, 0.25), startWidth: 130, endWidth: 36, clusters: 36 },
      ]
    }
    return [
      { from: at(1.06, 0.36), bend: at(0.84, 0.16), to: at(0.68, 0.2), startWidth: 130, endWidth: 34, clusters: 100 },
      { from: at(1.05, 0.42), bend: at(0.97, 0.62), to: at(0.93, 0.8), startWidth: 105, endWidth: 34, clusters: 44 },
      // A twig off the main bough.
      { from: at(0.86, 0.22), bend: at(0.74, 0.1), to: at(0.6, 0.1), startWidth: 70, endWidth: 20, clusters: 34 },
    ]
  }

  // Where the page stacks, the canopy stays along the top, clear of the words.
  if (stacked) {
    if (part === 'left') {
      return [
        { from: at(-0.1, 0), bend: at(0.22, 0.03), to: at(0.57, 0.036), startWidth: 150, endWidth: 130, clusters: 66 },
        { from: at(-0.1, -0.02), bend: at(0.02, 0.05), to: at(0.03, 0.125), startWidth: 150, endWidth: 40, clusters: 40 },
      ]
    }
    return [
      { from: at(1.1, 0), bend: at(0.78, 0.03), to: at(0.43, 0.036), startWidth: 150, endWidth: 130, clusters: 66 },
      { from: at(1.1, -0.02), bend: at(0.96, 0.07), to: at(0.93, 0.17), startWidth: 170, endWidth: 46, clusters: 50 },
    ]
  }

  if (part === 'left') {
    return [
      // The left half of the band along the top, behind the header.
      { from: at(-0.05, -0.03), bend: at(0.26, -0.008), to: at(0.57, -0.015), startWidth: 118, endWidth: 104, clusters: 84 },
      // A short bough in the top left corner.
      { from: at(-0.05, -0.04), bend: at(0.03, 0.1), to: at(0.012, 0.3), startWidth: 150, endWidth: 26, clusters: 60 },
    ]
  }
  return [
    // The right half of the band along the top.
    { from: at(1.05, -0.03), bend: at(0.74, -0.008), to: at(0.43, -0.015), startWidth: 118, endWidth: 104, clusters: 84 },
    // The big bough on the right, behind the app screens.
    { from: at(1.06, -0.04), bend: at(0.9, 0.2), to: at(0.83, 0.5), startWidth: 235, endWidth: 70, clusters: 130 },
    { from: at(1.04, 0.1), bend: at(0.98, 0.34), to: at(0.97, 0.58), startWidth: 120, endWidth: 46, clusters: 46 },
    // A sprig that hangs down between the words and the screens.
    { from: at(0.4, -0.04), bend: at(0.455, 0.06), to: at(0.47, 0.165), startWidth: 105, endWidth: 26, clusters: 46 },
  ]
}

function clustersAlong(bough: Bough, random: () => number, scale: number): Cluster[] {
  const clusters: Cluster[] = []
  for (let index = 0; index < bough.clusters; index++) {
    const t = Math.pow(random(), 0.85)
    const spine = pointOnCurve(bough.from, bough.bend, bough.to, t)
    const reach = lerp(bough.startWidth, bough.endWidth, t) * scale
    clusters.push({
      x: spine.x + clustered(random) * reach * 0.8,
      y: spine.y + clustered(random) * reach * 0.6,
      reach: reach * lerp(0.2, 0.42, random()),
    })
  }
  return clusters
}

function paintBranch(ctx: CanvasRenderingContext2D, bough: Bough, random: () => number, scale: number): void {
  const bark = paint(rgb('#170d2b'), 0.92)
  const steps = 60
  for (let step = 0; step <= steps; step++) {
    const t = step / steps
    const spine = pointOnCurve(bough.from, bough.bend, bough.to, t)
    const thickness = lerp(6.5, 1.3, t) * scale
    const x = spine.x + clustered(random) * 1.5 * scale
    const y = spine.y + clustered(random) * 1.5 * scale
    dab(ctx, x, y, thickness * 1.7, thickness, random() * Math.PI, bark)
  }
  // A few twigs off the branch.
  const twigs = Math.round(bough.clusters / 14)
  for (let twig = 0; twig < twigs; twig++) {
    const start = pointOnCurve(bough.from, bough.bend, bough.to, lerp(0.15, 0.95, random()))
    const direction = random() * Math.PI * 2
    const length = lerp(24, 70, random()) * scale
    for (let step = 0; step <= 14; step++) {
      const along = (step / 14) * length
      const thickness = lerp(2.2, 0.7, step / 14) * scale
      const x = start.x + Math.cos(direction) * along
      const y = start.y + Math.sin(direction) * along * 0.7
      dab(ctx, x, y, thickness * 1.6, thickness, direction, bark)
    }
  }
}

/** One small five-petalled blossom, for the edge of the canopy where a closer look finds them. */
function paintFloret(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, turn: number, petal: Rgb): void {
  for (let index = 0; index < 5; index++) {
    const angle = turn + (index / 5) * Math.PI * 2
    const petalX = x + Math.cos(angle) * size * 0.62
    const petalY = y + Math.sin(angle) * size * 0.62
    dab(ctx, petalX, petalY, size * 0.56, size * 0.4, angle, paint(petal, 0.96))
  }
  dab(ctx, x, y, size * 0.26, size * 0.26, 0, paint(rgb('#a8245f'), 0.95))
}

/** Paints one piece of the canopy. `width` and `height` are the size of the place it hangs over,
    and the canvas must already be shifted so that place's top left is at 0, 0. */
export function paintCanopy(ctx: CanvasRenderingContext2D, width: number, height: number, part: CanopyPart): void {
  const seeds: Record<CanopyPart, number> = { left: 79, right: 83, closing: 89 }
  const random = createRandom(seeds[part])
  const scale = brushScale(width)
  const boughs = canopyBoughs(width, height, part)
  const clusterLists = boughs.map((bough) => clustersAlong(bough, random, scale))

  BLOSSOM_LAYERS.forEach((layer, layerIndex) => {
    if (layerIndex === LAYERS_BEHIND_BRANCHES) {
      boughs.forEach((bough) => paintBranch(ctx, bough, random, scale))
    }
    for (const clusters of clusterLists) {
      for (const cluster of clusters) {
        for (let mark = 0; mark < layer.marks; mark++) {
          const x = cluster.x + clustered(random) * cluster.reach * 1.5
          const y = cluster.y + clustered(random) * cluster.reach * 1.15 + layer.lift * cluster.reach
          const length = lerp(3.2, 7.4, random()) * scale * layer.size
          dab(ctx, x, y, length, length * lerp(0.5, 0.82, random()), random() * Math.PI, paint(layer.color, layer.alpha))
        }
      }
    }
  })

  // Whole little blossoms along the lower fringe.
  const petalTones = [rgb('#ffd4df'), rgb('#f9b3c8'), rgb('#ffe6ec')]
  for (const clusters of clusterLists) {
    for (const cluster of clusters) {
      if (random() > 0.24) continue
      const x = cluster.x + clustered(random) * cluster.reach * 1.4
      const y = cluster.y + cluster.reach * lerp(0.2, 1.1, random())
      const size = lerp(3.4, 5.6, random()) * scale
      const turn = random() * Math.PI
      const tone = petalTones[Math.floor(random() * petalTones.length)]
      paintFloret(ctx, x, y, size, turn, tone)
    }
  }

  // Over the first screen the top of the canopy is in shade against the night, which is also what the
  // header's words sit on. The shade goes only where blossom is already painted, not on the clear sky.
  if (part !== 'closing') {
    const shadeDepth = 140 * scale
    const shade = ctx.createLinearGradient(0, 0, 0, shadeDepth)
    shade.addColorStop(0, paint(CANOPY_SHADE, 0.84))
    shade.addColorStop(0.45, paint(CANOPY_SHADE, 0.42))
    shade.addColorStop(1, paint(CANOPY_SHADE, 0))
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = shade
    // From well above the top edge, so the blossom that hangs past the edge is shaded too.
    ctx.fillRect(-width, -shadeDepth, width * 3, shadeDepth * 2)
    ctx.globalCompositeOperation = 'source-over'
  }
}

/* ───────── The layers that stay still ───────── */

/** Paints only what lies on the street, on a clear ground: the fallen petals, and the drift at the foot
    of each app screen. For the rows of screens further down the page, which stand on the page's own dark. */
export function paintStreetOnly(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const scale = clamp(scene.width / 720, 0.55, 1)
  paintFallenPetals(ctx, scene, scale, true)
  paintPetalDrifts(ctx, scene, scale)
}

/** Paints the first screen's still layer: sky, far town, street and petals. The canopy goes on its own canvases. */
export function paintSkyAndStreet(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const scale = brushScale(scene.width)
  paintSky(ctx, scene, scale)
  paintClouds(ctx, scene, scale)
  paintTown(ctx, scene, scale)
  paintStreet(ctx, scene, scale)
  paintFallenPetals(ctx, scene, scale, false)
  paintPetalDrifts(ctx, scene, scale)
  paintLoosePetals(ctx, scene, scale)
}
