/* One clock for everything on the page that moves with the flowers.

   The falling petals and the parting canopy each ask to be called once per
   frame. They share a single loop, which runs only while something is
   listening and the page is the one being looked at: in a background tab it
   stops, and it starts again when the tab comes back. */

/** Called once per frame with the seconds since the last one (never more than a twentieth, so a
    long pause does not turn into one big jump). */
export type FrameListener = (seconds: number) => void

const listeners = new Set<FrameListener>()
let frame = 0
let lastTime = 0
let watchingTab = false

function tick(now: number): void {
  const seconds = Math.min(0.05, (now - lastTime) / 1000)
  lastTime = now
  listeners.forEach((listener) => listener(seconds))
  frame = window.requestAnimationFrame(tick)
}

function start(): void {
  if (frame || listeners.size === 0 || document.hidden) return
  lastTime = performance.now()
  frame = window.requestAnimationFrame(tick)
}

function stop(): void {
  if (frame) window.cancelAnimationFrame(frame)
  frame = 0
}

function onTabChange(): void {
  if (document.hidden) {
    stop()
  } else {
    start()
  }
}

/** Calls `listener` every frame until the function it returns is called. */
export function everyFrame(listener: FrameListener): () => void {
  if (!watchingTab) {
    document.addEventListener('visibilitychange', onTabChange)
    watchingTab = true
  }
  listeners.add(listener)
  start()

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) stop()
  }
}

/** False for a visitor who has asked their device for less motion: for them the page stays still. */
export function motionAllowed(): boolean {
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
