'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import { createRandom, lerp } from '../_lib/brush'
import { motionAllowed } from '../_lib/frames'

/* A few petals resting along the line at the top of a section.

   They are there from the start. With motion allowed, the ones further down
   the page wait just above their line, unseen, and float down onto it as
   their section scrolls into view, one after another. It happens once.
   The stylesheet does the moving (transform and opacity only); this only
   tells it when. */

const TONES = ['#f69cba', '#ffd4df', '#e56798', '#ffe6ec']

type RestingPetal = {
  /** Where along the line it lies, from 0 to 100. */
  across: number
  width: number
  /** The angle it lies at, in degrees. */
  lie: number
  /** How far to the side it starts its fall, in pixels, and how long it waits first, in milliseconds. */
  driftFrom: number
  wait: number
  tone: string
}

/** The same petals for the same seed, on the server and in every browser. */
function makeRestingPetals(seed: number, count: number): RestingPetal[] {
  const random = createRandom(seed)
  // Most lie together in a small drift somewhere along the line; the rest are scattered.
  const driftCenter = lerp(12, 88, random())
  const petals: RestingPetal[] = []
  for (let index = 0; index < count; index++) {
    const inDrift = random() < 0.6
    const across = inDrift ? driftCenter + (random() - 0.5) * 16 : random() * 100
    petals.push({
      across: Number(Math.min(99, Math.max(1, across)).toFixed(1)),
      width: Math.round(lerp(6, 11, random())),
      lie: Math.round((random() - 0.5) * 70),
      driftFrom: Math.round((random() - 0.5) * 60),
      wait: Math.round(random() * 700),
      tone: TONES[index % TONES.length],
    })
  }
  return petals
}

export default function PetalRest({ seed, count = 9 }: { seed: number; count?: number }) {
  const lineRef = useRef<HTMLSpanElement>(null)
  const petals = makeRestingPetals(seed, count)

  useEffect(() => {
    const line = lineRef.current
    if (!line || !motionAllowed()) return
    // Already on screen when the page opens: leave the petals where they lie.
    if (line.getBoundingClientRect().top < window.innerHeight) return

    line.classList.add('is-waiting')
    const sightWatcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        line.classList.remove('is-waiting')
        sightWatcher.disconnect()
      },
      // A little way up the screen, so the fall is seen and not missed at the very edge.
      { rootMargin: '0px 0px -12% 0px' },
    )
    sightWatcher.observe(line)

    return () => sightWatcher.disconnect()
  }, [])

  return (
    <span ref={lineRef} className="bl-rest" aria-hidden="true">
      {petals.map((petal, index) => (
        <i
          key={index}
          style={
            {
              '--across': `${petal.across}%`,
              '--width': `${petal.width}px`,
              '--lie': `${petal.lie}deg`,
              '--drift-from': `${petal.driftFrom}px`,
              '--wait': `${petal.wait}ms`,
              background: petal.tone,
            } as CSSProperties
          }
        />
      ))}
    </span>
  )
}
