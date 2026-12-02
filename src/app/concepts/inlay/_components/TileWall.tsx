import { hash, noise } from '../../mural/_lib/tiles'
import type { Wall } from '../_lib/walls'

/* The tiled wall itself, drawn as one picture: every tile a square, in the
   mural's off-white tones, with thin grout between them and a few coloured
   tiles loose beside the app screens. One unit of the picture is one tile, so
   it lines up exactly with the grid the page lays the screens on. The same
   wall on every visit. */

const PAGE = '#EFEDE6'
const GROUT = '#D3D1CA'

/** A tile's tone: soft patches of lighter and darker wall, with a little tile-to-tile change. */
function wallTone(column: number, row: number): string | null {
  const patch = noise(column / 4.5, row / 4.5, 5)
  const own = hash(column, row, 7)
  const brightness = 0.5 + (patch - 0.5) * 0.9 + (own - 0.5) * 0.45
  if (brightness < 0.24) return '#E4E2DB'
  if (brightness < 0.4) return '#EAE8E1'
  if (brightness < 0.64) return null // the wall's own tone, already painted behind every tile
  if (brightness < 0.8) return '#F3F1EB'
  return '#F7F5F0'
}

export default function TileWall({ wall }: { wall: Wall }) {
  const firstColumn = -wall.bleed
  const lastColumn = wall.columns + wall.bleed
  const drawnColumns = wall.columns + wall.bleed * 2

  const tiles = []
  for (let row = 0; row < wall.rows; row++) {
    for (let column = firstColumn; column < lastColumn; column++) {
      const tone = wallTone(column, row)
      if (tone) {
        tiles.push(<rect key={`${column}-${row}`} x={column} y={row} width="1" height="1" fill={tone} />)
      }
    }
  }

  // The grout: one thin line down every column edge and across every row edge.
  let grout = ''
  for (let column = firstColumn; column <= lastColumn; column++) {
    grout += `M${column} 0V${wall.rows}`
  }
  for (let row = 0; row <= wall.rows; row++) {
    grout += `M${firstColumn} ${row}H${lastColumn}`
  }

  return (
    <svg
      className={`in-tiles is-${wall.name}`}
      viewBox={`${firstColumn} 0 ${drawnColumns} ${wall.rows}`}
      // Wider than the wall by the bleed on each side, and pulled left by one bleed, so column 0 sits at the wall's left edge.
      style={{ width: `${(drawnColumns / wall.columns) * 100}%`, marginLeft: `${(firstColumn / wall.columns) * 100}%` }}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x={firstColumn} y="0" width={drawnColumns} height={wall.rows} fill={PAGE} />
      {tiles}
      {/* Always one screen pixel wide, however big the tiles are drawn. */}
      <path d={grout} fill="none" stroke={GROUT} strokeWidth="1" vectorEffect="non-scaling-stroke" />
      {wall.strays.map((stray) => (
        // Columns and rows count from 1 on the page; the picture counts from 0.
        <rect
          key={`${stray.column}-${stray.row}`}
          x={stray.column - 1 + 0.03}
          y={stray.row - 1 + 0.03}
          width="0.94"
          height="0.94"
          fill={stray.color}
        />
      ))}
    </svg>
  )
}
