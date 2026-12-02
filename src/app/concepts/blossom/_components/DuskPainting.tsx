'use client'

import { useEffect, useRef } from 'react'
import { paintDusk, paintStreetOnly, type LitWindow, type QuietBox, type Scene } from '../_lib/painting'

/* A canvas that paints the dusk around whatever stands in its parent. It finds
   the app screens there (marked data-dusk-window) and paints around them,
   keeping loose petals off the words (data-dusk-quiet). It paints again
   whenever the parent changes size, so the street always sits under the
   screens.

   `part="whole"` is the first screen's painting: sky, town, street, canopy and
   lights. `part="street"` is only the light under the screens and the fallen
   petals, for the rows of screens further down the page. */

/** Screens sharper than this gain nothing visible and cost painting time. */
const SHARPEST = 2

/** Measures the canvas and what stands in its parent, in CSS pixels from the canvas's top left. */
function readScene(canvas: HTMLCanvasElement, place: HTMLElement): Scene {
  const canvasBox = canvas.getBoundingClientRect()

  const windows: LitWindow[] = []
  place.querySelectorAll<HTMLElement>('[data-dusk-window]').forEach((element) => {
    const box = element.getBoundingClientRect()
    windows.push({
      left: box.left - canvasBox.left,
      top: box.top - canvasBox.top,
      width: box.width,
      height: box.height,
      tint: element.dataset.duskWindow || '#ffe2b0',
    })
  })

  // The street starts a little above the foot of the screens, so they stand on it.
  const lowestFoot = windows.reduce((lowest, lit) => Math.max(lowest, lit.top + lit.height), 0)
  const streetY = lowestFoot > 0 ? lowestFoot - 12 : canvasBox.height * 0.76

  // Where the words are, so the painting keeps loose petals off them.
  const quiet: QuietBox[] = []
  place.querySelectorAll<HTMLElement>('[data-dusk-quiet]').forEach((element) => {
    const box = element.getBoundingClientRect()
    quiet.push({ left: box.left - canvasBox.left, top: box.top - canvasBox.top, width: box.width, height: box.height })
  })

  return { width: canvasBox.width, height: canvasBox.height, streetY, windows, quiet }
}

export default function DuskPainting({ part = 'whole' }: { part?: 'whole' | 'street' }) {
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
      canvas.width = Math.round(scene.width * sharpness)
      canvas.height = Math.round(scene.height * sharpness)
      ctx.setTransform(sharpness, 0, 0, sharpness, 0, 0)
      if (part === 'street') {
        paintStreetOnly(ctx, scene)
      } else {
        paintDusk(ctx, scene)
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

  return <canvas ref={canvasRef} className="bl-painting" aria-hidden="true" />
}
