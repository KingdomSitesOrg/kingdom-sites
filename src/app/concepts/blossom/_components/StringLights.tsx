/* A strand of string lights, drawn as a picture: a wire that sags from one side
   of the page to the other, with a warm bulb every so often. It hangs over the
   closing section, the same lights the painting hangs over the app screens. */

const WIDE = 1200
const TALL = 96
const HANG_FROM = 10
const LOWEST = 62
const BULB_COUNT = 17

/** A point on the sagging wire, from its left end (0) to its right end (1). */
function wirePoint(along: number): { x: number; y: number } {
  // A curve through three points; the middle one is placed so the wire's lowest point is LOWEST.
  const bendY = 2 * LOWEST - HANG_FROM
  const y = (1 - along) * (1 - along) * HANG_FROM + 2 * (1 - along) * along * bendY + along * along * HANG_FROM
  return { x: along * WIDE, y }
}

export default function StringLights() {
  const bulbs = Array.from({ length: BULB_COUNT }, (_, index) => wirePoint((index + 0.5) / BULB_COUNT))
  const bendY = 2 * LOWEST - HANG_FROM

  return (
    <svg className="bl-strand" viewBox={`0 0 ${WIDE} ${TALL}`} preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <defs>
        <radialGradient id="bl-bulb-glow">
          <stop offset="0" stopColor="#ffb45c" stopOpacity="0.5" />
          <stop offset="0.45" stopColor="#ffb45c" stopOpacity="0.15" />
          <stop offset="1" stopColor="#ffb45c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d={`M0 ${HANG_FROM} Q${WIDE / 2} ${bendY} ${WIDE} ${HANG_FROM}`} fill="none" stroke="#2a2356" strokeWidth="1.2" />
      {bulbs.map((bulb) => (
        <g key={bulb.x} transform={`translate(${bulb.x.toFixed(1)} ${(bulb.y + 6).toFixed(1)})`}>
          <circle r="21" fill="url(#bl-bulb-glow)" />
          <ellipse rx="3.6" ry="4.6" fill="#ffb45c" />
          <ellipse cx="-0.6" cy="-0.8" rx="1.8" ry="2.5" fill="#fff3cf" />
        </g>
      ))}
    </svg>
  )
}
