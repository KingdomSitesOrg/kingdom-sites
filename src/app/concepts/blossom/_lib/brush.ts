/* The small tools the dusk painting is made with: a steady random number
   source (so the painting is the same painting on every visit), colour
   mixing, and the one brush mark everything is painted from. */

export type Rgb = [red: number, green: number, blue: number]

export type ColorStop = { at: number; color: Rgb }

/** A random number source that gives the same numbers for the same seed. */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = state
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/** Roughly bell-shaped, from -1 to 1, mostly near 0: how a hand clusters its marks. */
export function clustered(random: () => number): number {
  return (random() + random() + random() - 1.5) / 1.5
}

export function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value))
}

export function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount
}

export function rgb(hex: string): Rgb {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

export function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  return [lerp(from[0], to[0], amount), lerp(from[1], to[1], amount), lerp(from[2], to[2], amount)]
}

export function paint(color: Rgb, alpha = 1): string {
  return `rgba(${Math.round(color[0])}, ${Math.round(color[1])}, ${Math.round(color[2])}, ${alpha})`
}

/** The colour at a position (0 to 1) along a list of colour stops. */
export function colorAt(stops: ColorStop[], position: number): Rgb {
  const first = stops[0]
  const last = stops[stops.length - 1]
  if (position <= first.at) return first.color
  if (position >= last.at) return last.color
  for (let index = 1; index < stops.length; index++) {
    const before = stops[index - 1]
    const after = stops[index]
    if (position <= after.at) {
      return mix(before.color, after.color, (position - before.at) / (after.at - before.at))
    }
  }
  return last.color
}

/** A smooth wandering line from 0 to 1, for a ridge of trees or an uneven edge. */
export function createWander(random: () => number): (position: number) => number {
  const heights = Array.from({ length: 64 }, () => random())
  return (position: number) => {
    const wrapped = ((position % 64) + 64) % 64
    const index = Math.floor(wrapped)
    const next = (index + 1) % 64
    const step = wrapped - index
    const eased = step * step * (3 - 2 * step)
    return lerp(heights[index], heights[next], eased)
  }
}

/** One brush mark: a soft-ended dab, turned to any angle. */
export function dab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  length: number,
  thickness: number,
  angle: number,
  fill: string,
): void {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.ellipse(x, y, Math.max(0.3, length), Math.max(0.3, thickness), angle, 0, Math.PI * 2)
  ctx.fill()
}
