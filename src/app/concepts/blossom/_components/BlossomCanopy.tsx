'use client'

import { useEffect, useRef } from 'react'
import { everyFrame, motionAllowed } from '../_lib/frames'
import { paintCanopy, type CanopyPart } from '../_lib/painting'

/* One piece of the blossom canopy, painted on its own canvas so it can move.

   Over the first screen there are two pieces, left and right, that meet in
   the middle. They stay overhead while the page begins to scroll, and draw
   apart like curtains as it does, so the sky opens between them and the page
   passes under. The third piece hangs over the closing section and lowers
   into place as that section scrolls into view. Every piece also sways a
   little all the time (the stylesheet does that).

   Only `transform` ever changes, so the browser moves the finished painting
   and never repaints it. Nothing runs while a piece is off screen. A visitor
   who has asked for less motion gets the painting, still, scrolling with the
   page like any picture. */

/** Screens sharper than this gain nothing visible and cost painting time. */
const SHARPEST = 2

/** Each piece reaches this far past the edges it hangs from, so swaying never shows a gap there. */
const PAST_EDGE = 40

/** Below this width the page stacks its words above its screens (the same number as the stylesheet's). */
const STACKED_BELOW = 960

/* The two pieces over the first screen. By the time `partedBy` of that screen has
   scrolled away, each has slid `across` (a share of its own width) toward its own
   side and turned by `turn` degrees. All the while it rises by `lift` pixels for
   every pixel scrolled: slower than the page, so the page passes under it. */
const OVERHEAD = { partedBy: 0.85, across: 0.75, turn: 8, lift: 0.38 }

/* The piece over the closing section, before that section arrives: pulled back
   toward its corner by these shares of its own width and height, and turned. */
const CLOSING_AWAY = { across: 0.1, up: 0.1, turn: 7 }

/** How quickly a piece catches up with the scroll: higher is quicker, lower is calmer. */
const CATCH_UP = 7

/** Where a piece is moved to: pixels across (right is positive), pixels up, and degrees turned. */
type Pose = { across: number; up: number; turn: number }

/** The share of its place a piece covers, measured from the side it hangs from. */
function shareOfPlace(part: CanopyPart, placeWidth: number): { wide: number; tall: number } {
  if (part === 'left') return { wide: 0.72, tall: 0.42 }
  if (part === 'right') return { wide: 0.72, tall: 0.7 }
  return placeWidth < STACKED_BELOW ? { wide: 1, tall: 0.5 } : { wide: 0.72, tall: 1 }
}

/** Starts quickly and eases into 1. */
function easeOut(amount: number): number {
  return amount * (2 - amount)
}

/** Starts gently, moves, and eases into 1. */
function easeInOut(amount: number): number {
  return amount * amount * (3 - 2 * amount)
}

function clampToUnit(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export default function BlossomCanopy({ part }: { part: CanopyPart }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const box = boxRef.current
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    // The section this piece hangs over.
    const place = box?.parentElement
    if (!box || !canvas || !ctx || !place) return

    // Sizes and positions are worked out here, when painting, and only read while scrolling:
    // where the place starts on the page, how tall it is, and how big this piece is.
    let placeTop = 0
    let placeHeight = 1
    let pieceWidth = 0
    let pieceHeight = 0
    let waiting = 0

    const repaint = () => {
      waiting = 0
      const placeWidth = place.offsetWidth
      placeHeight = place.offsetHeight
      if (placeWidth === 0 || placeHeight === 0) return
      placeTop = place.getBoundingClientRect().top + window.scrollY

      // The piece's box, in pixels from the place's top left.
      const share = shareOfPlace(part, placeWidth)
      pieceWidth = Math.round(share.wide * placeWidth + PAST_EDGE)
      pieceHeight = Math.round(share.tall * placeHeight + PAST_EDGE)
      const pieceLeft = part === 'left' ? -PAST_EDGE : placeWidth + PAST_EDGE - pieceWidth
      const pieceTop = -PAST_EDGE
      box.style.left = `${pieceLeft}px`
      box.style.top = `${pieceTop}px`
      box.style.width = `${pieceWidth}px`
      box.style.height = `${pieceHeight}px`

      const sharpness = Math.min(window.devicePixelRatio || 1, SHARPEST)
      // Setting the size also wipes the canvas clean.
      canvas.width = Math.round(pieceWidth * sharpness)
      canvas.height = Math.round(pieceHeight * sharpness)
      // The painting is laid out for the whole place; this canvas shows only its own corner of it.
      ctx.setTransform(sharpness, 0, 0, sharpness, -pieceLeft * sharpness, -pieceTop * sharpness)
      paintCanopy(ctx, placeWidth, placeHeight, part)
      box.classList.add('is-painted')
    }

    const repaintSoon = () => {
      if (waiting) return
      waiting = window.requestAnimationFrame(repaint)
    }

    repaint()
    const sizeWatcher = new ResizeObserver(repaintSoon)
    sizeWatcher.observe(place)

    const stopPainting = () => {
      sizeWatcher.disconnect()
      if (waiting) window.cancelAnimationFrame(waiting)
    }

    if (!motionAllowed()) return stopPainting

    /* ── Moving with the scroll ── */

    // Over the first screen the pieces stay overhead (fixed to the screen) while they part.
    const staysOverhead = part !== 'closing'
    if (staysOverhead) box.classList.add('is-overhead')

    /** Where the piece belongs for a given scroll position. */
    const poseFor = (scrollY: number): Pose => {
      if (part === 'closing') {
        // Starts pulled back, and lowers into place while the closing section climbs the screen.
        const climbed = clampToUnit((scrollY + window.innerHeight - placeTop) / (window.innerHeight * 0.8))
        const away = 1 - easeOut(climbed)
        return {
          across: CLOSING_AWAY.across * away * pieceWidth,
          up: CLOSING_AWAY.up * away * pieceHeight,
          turn: CLOSING_AWAY.turn * away,
        }
      }
      // Starts as painted, and draws aside as the first screen scrolls away.
      const range = placeHeight * OVERHEAD.partedBy
      const scrolled = Math.min(Math.max(scrollY - placeTop, 0), range)
      const parted = easeInOut(scrolled / range)
      const towardOwnSide = part === 'left' ? -1 : 1
      return {
        across: towardOwnSide * OVERHEAD.across * parted * pieceWidth,
        up: scrolled * OVERHEAD.lift,
        turn: towardOwnSide * OVERHEAD.turn * parted,
      }
    }

    // The scroll position the piece has caught up with. It trails the real one by a moment,
    // so a jerky scroll still moves the canopy smoothly. Unset until the first frame.
    let followed: number | null = null
    let shown: number | null = null

    const move = (seconds: number) => {
      const scrollY = window.scrollY
      followed = followed === null ? scrollY : followed + (scrollY - followed) * (1 - Math.exp(-seconds * CATCH_UP))
      // Nothing to do while the page is still.
      if (shown !== null && Math.abs(followed - shown) < 0.2) return
      shown = followed
      const pose = poseFor(followed)
      const slide = `translate3d(${pose.across.toFixed(1)}px, ${(-pose.up).toFixed(1)}px, 0)`
      box.style.transform = `${slide} rotate(${pose.turn.toFixed(2)}deg)`
    }

    let stopMoving: (() => void) | null = null

    const sightWatcher = new IntersectionObserver((entries) => {
      const inSight = entries.some((entry) => entry.isIntersecting)
      // Off screen the piece is put away: hidden, its sway paused, the scroll not followed.
      box.classList.toggle('is-resting', !inSight)
      if (inSight && !stopMoving) {
        stopMoving = everyFrame(move)
      }
      if (!inSight && stopMoving) {
        stopMoving()
        stopMoving = null
      }
    })
    sightWatcher.observe(place)

    return () => {
      stopPainting()
      sightWatcher.disconnect()
      stopMoving?.()
      box.classList.remove('is-overhead', 'is-resting')
      box.style.transform = ''
    }
  }, [part])

  return (
    <div ref={boxRef} className={`bl-canopy is-${part}`} aria-hidden="true">
      <div className="bl-canopy-sway">
        <canvas ref={canvasRef} />
      </div>
    </div>
  )
}
