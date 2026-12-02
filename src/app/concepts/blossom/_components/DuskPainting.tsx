'use client'

import { useEffect, useRef } from 'react'
import { paintSkyAndStreet, paintStreetOnly, type Box, type Scene } from '../_lib/painting'

/* A canvas that paints the still part of the dusk around whatever stands in
   its parent. It finds the app screens there (marked data-dusk-screen) and
   paints the street under them, keeping loose petals off the words (marked
   data-dusk-quiet). It paints again whenever the parent changes size, so the
   street always sits under the screens. It is painted once and then left
   alone: nothing here runs while the page scrolls.

   `part="sky"` is the first screen's still layer: sky, far town, street and
   petals. `part="street"` is only the fallen petals, for the rows of screens
   further down the page. */

/** Screens sharper than this gain nothing visible and cost painting time. */
const SHARPEST = 2

/** Where an element sits, in CSS pixels from the canvas's top left. */
function boxWithin(element: HTMLElement, canvasBox: DOMRect): Box {
  const box = element.getBoundingClientRect()
  return { left: box.left - canvasBox.left, top: box.top - canvasBox.top, width: box.width, height: box.height }
}

/** Measures the canvas and what stands in its parent. */
function readScene(canvas: HTMLCanvasElement, place: HTMLElement): Scene {
  const canvasBox = canvas.getBoundingClientRect()

  const screens: Box[] = []
  place.querySelectorAll<HTMLElement>('[data-dusk-screen]').forEach((element) => {
    screens.push(boxWithin(element, canvasBox))
  })

  // The street starts a little above the foot of the screens, so they stand on it.
  const lowestFoot = screens.reduce((lowest, screen) => Math.max(lowest, screen.top + screen.height), 0)
  const streetY = lowestFoot > 0 ? lowestFoot - 12 : canvasBox.height * 0.76

  const quiet: Box[] = []
  place.querySelectorAll<HTMLElement>('[data-dusk-quiet]').forEach((element) => {
    quiet.push(boxWithin(element, canvasBox))
  })

  return { width: canvasBox.width, height: canvasBox.height, streetY, screens, quiet }
}

export default function DuskPainting({ part }: { part: 'sky' | 'street' }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const place = canvas?.parentElement
    const ctx = canvas?.getContext('2d')
    if (!canvas || !place || !ctx) return

    let waiting = 0

    const repaint = () => {
      waiting = 0
      const scene = readScene(canvas, place)
      if (scene.width === 0 || scene.height === 0) return
      const sharpness = Math.min(window.devicePixelRatio || 1, SHARPEST)
      // Setting the size also wipes the canvas clean.
      canvas.width = Math.round(scene.width * sharpness)
      canvas.height = Math.round(scene.height * sharpness)
      ctx.setTransform(sharpness, 0, 0, sharpness, 0, 0)
      if (part === 'street') {
        paintStreetOnly(ctx, scene)
      } else {
        paintSkyAndStreet(ctx, scene)
      }
      canvas.classList.add('is-painted')
    }

    const repaintSoon = () => {
      if (waiting) return
      waiting = window.requestAnimationFrame(repaint)
    }

    repaint()
    const sizeWatcher = new ResizeObserver(repaintSoon)
    sizeWatcher.observe(place)
    // The words move once their typeface arrives, and the screens move with them.
    document.fonts?.ready.then(repaintSoon)

    return () => {
      sizeWatcher.disconnect()
      if (waiting) window.cancelAnimationFrame(waiting)
    }
  }, [part])

  return <canvas ref={canvasRef} className={`bl-painting is-${part}`} aria-hidden="true" />
}
