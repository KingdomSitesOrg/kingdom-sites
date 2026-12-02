'use client'

import { useEffect, useRef } from 'react'
import { createRandom, lerp } from '../_lib/brush'
import { everyFrame, motionAllowed } from '../_lib/frames'

/* A few petals falling down the whole page, behind the words and the app
   screens (never over them).

   They always drift down slowly. Scrolling is what stirs them: each petal
   follows part of the page's scroll, the nearer ones more than the far ones,
   and a quick scroll lifts a gust that makes them all fall faster for a
   moment before they settle again.

   A handful of small elements, moved with `transform` only, on one shared
   frame clock that stops in a background tab. A visitor who has asked for
   less motion gets none of these: the painted petals are their still version. */

const PETAL_COUNT = 14
/** On a phone, only this many of them are used. */
const PETAL_COUNT_ON_A_PHONE = 8
const PHONE_WIDTH = '(max-width: 639px)'

/** Petals leave and come back this far outside the screen, so none pops into view. */
const OFF_SCREEN = 30

/* Mid pinks only, never the palest: a petal passing behind a line of words must not wash the words out. */
const TONES = ['#e56798', '#da568b', '#c23876', '#e56798']

type Petal = {
  /** Where it starts, as a share of the screen's width and height. */
  startAcross: number
  startDown: number
  /** How much of the page's scroll it follows: a far petal follows little, a near one more. */
  depth: number
  /** Pixels a second, when the page is still. */
  fallSpeed: number
  /** How far it swings side to side, in pixels, and where in the swing it starts. */
  swing: number
  swingStart: number
  /** Degrees it turns for each pixel it travels, and the angle it starts at. */
  spin: number
  turnStart: number
  width: number
  tone: string
  opacity: number
}

/** The same petals on the server and in every browser, so the page it sends matches the page it draws. */
function makePetals(): Petal[] {
  const random = createRandom(2027)
  const petals: Petal[] = []
  for (let index = 0; index < PETAL_COUNT; index++) {
    // 0 is a far petal (small, faint, slow), 1 a near one.
    const nearness = random()
    petals.push({
      startAcross: (index + random()) / PETAL_COUNT,
      startDown: random(),
      depth: lerp(0.18, 0.6, nearness),
      fallSpeed: lerp(9, 24, nearness),
      swing: lerp(10, 30, random()),
      swingStart: random() * Math.PI * 2,
      spin: lerp(0.22, 0.55, random()) * (random() < 0.5 ? -1 : 1),
      turnStart: random() * 360,
      width: Math.round(lerp(6, 11, nearness)),
      tone: TONES[index % TONES.length],
      opacity: Number(lerp(0.5, 0.85, nearness).toFixed(2)),
    })
  }
  return petals
}

const PETALS = makePetals()

/** Keeps a distance inside 0 to `span`, coming back in at the other end. */
function wrap(distance: number, span: number): number {
  return ((distance % span) + span) % span
}

export default function FallingPetals() {
  const layerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const layer = layerRef.current
    if (!layer || !motionAllowed()) return

    const count = window.matchMedia(PHONE_WIDTH).matches ? PETAL_COUNT_ON_A_PHONE : PETAL_COUNT
    const elements = Array.from(layer.children).slice(0, count) as HTMLElement[]

    let screenWidth = window.innerWidth
    let screenHeight = window.innerHeight
    const measureScreen = () => {
      screenWidth = window.innerWidth
      screenHeight = window.innerHeight
    }
    window.addEventListener('resize', measureScreen)

    // How far each petal has fallen by itself, in pixels.
    const fallen = elements.map(() => 0)
    let lastScrollY = window.scrollY
    // How stirred up the air is by scrolling, from 0 (still) to 1.
    let gust = 0

    const movePetals = (seconds: number) => {
      const scrollY = window.scrollY
      const scrollSpeed = seconds > 0 ? Math.abs(scrollY - lastScrollY) / seconds : 0
      lastScrollY = scrollY

      // The gust rises quickly with a fast scroll and dies away slowly.
      const stirred = Math.min(1, scrollSpeed / 1600)
      const quickness = stirred > gust ? 7 : 1.4
      gust += (stirred - gust) * (1 - Math.exp(-seconds * quickness))

      const span = screenHeight + OFF_SCREEN * 2
      elements.forEach((element, index) => {
        const petal = PETALS[index]
        fallen[index] += petal.fallSpeed * (1 + gust * 2.2) * seconds
        // Scrolling down moves the page up, and takes each petal up with it by its own share.
        const travelled = petal.startDown * span + fallen[index] - scrollY * petal.depth
        const down = wrap(travelled, span) - OFF_SCREEN
        const across = petal.startAcross * screenWidth + Math.sin(petal.swingStart + travelled * 0.008) * petal.swing
        const turn = petal.turnStart + travelled * petal.spin
        const place = `translate3d(${across.toFixed(1)}px, ${down.toFixed(1)}px, 0)`
        element.style.transform = `${place} rotate(${turn.toFixed(1)}deg)`
      })
    }

    movePetals(0)
    layer.classList.add('is-live')
    const stopMoving = everyFrame(movePetals)

    return () => {
      stopMoving()
      window.removeEventListener('resize', measureScreen)
      layer.classList.remove('is-live')
    }
  }, [])

  return (
    <div ref={layerRef} className="bl-petal-fall" aria-hidden="true">
      {PETALS.map((petal, index) => (
        <i
          key={index}
          style={{
            width: petal.width,
            height: Math.round(petal.width * 0.62),
            background: petal.tone,
            opacity: petal.opacity,
          }}
        />
      ))}
    </div>
  )
}
