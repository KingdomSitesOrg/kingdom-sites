import { nameBits, STOP_FAMILY } from '../../mural/_lib/name'

/* The studio's name, KINGDOM SITES, in tiles: the same letters the mural lays
   across its whole first screen. Here it is small, a signature in the corner
   of the wall and a quiet line across the footer.

   `lines="one"` sets the name on one line; `lines="two"` stacks it for a narrow space. */

export default function TileName({
  lines,
  tileColor,
  stopColor,
  className,
}: {
  lines: 'one' | 'two'
  tileColor: string
  /** The closing tile after the name, the mural's full stop. */
  stopColor: string
  className?: string
}) {
  const name = nameBits(lines === 'one')

  return (
    <svg
      className={className}
      viewBox={`0 0 ${name.unitsWide} ${name.unitsTall}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="Kingdom Sites"
    >
      {name.bits.map((bit) => (
        <rect
          key={`${bit.x}-${bit.y}`}
          x={bit.x + 0.04}
          y={bit.y + 0.04}
          width="0.92"
          height="0.92"
          fill={bit.family === STOP_FAMILY ? stopColor : tileColor}
        />
      ))}
    </svg>
  )
}
