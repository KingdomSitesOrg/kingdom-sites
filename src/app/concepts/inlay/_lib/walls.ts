/* The Inlay concept's tiled wall, as plain numbers.

   The first screen is a wall of square tiles with three app screens set into
   it. Everything on the wall is placed by tile: a screen starts at a column
   and a row and covers so many tiles. The wall is drawn at three widths (a
   phone, a tablet, a desktop), each with its own count of columns, so a tile
   is always a comfortable size on screen. */

export type AppKey = 'tap' | 'jam' | 'ruta'

export type WallName = 'narrow' | 'middle' | 'wide'

/** One coloured tile, loose in the wall beside an app screen. */
export type StrayTile = { column: number; row: number; color: string }

export type Wall = {
  name: WallName
  columns: number
  rows: number
  /** Extra columns drawn past each side, so a very wide screen still shows tiles to its edges. */
  bleed: number
  /** How many tiles each app screen covers. */
  screenColumns: number
  screenRows: number
  /** The top left tile of each app screen (columns and rows count from 1). */
  screens: Record<AppKey, { column: number; row: number }>
  strays: StrayTile[]
}

/* Each app's own colours, taken from its screens: a few of them spill into the wall beside it. */
const TAP_BLUE = '#0A84FF'
const TAP_GREEN = '#34C759'
const TAP_AMBER = '#FF9F0A'
const JAM_GOLD = '#EAB824'
const JAM_NAVY = '#1B2547'
const JAM_SKY = '#6CA6D9'
const RUTA_GREEN = '#16A34A'
const RUTA_DARK = '#0F2A14'
const RUTA_BLUE = '#3B82F6'

export const WALLS: Record<WallName, Wall> = {
  narrow: {
    name: 'narrow',
    columns: 14,
    rows: 33,
    bleed: 0,
    screenColumns: 5,
    screenRows: 11,
    screens: {
      tap: { column: 2, row: 3 },
      jam: { column: 9, row: 6 },
      ruta: { column: 2, row: 19 },
    },
    strays: [
      { column: 7, row: 4, color: TAP_BLUE },
      { column: 7, row: 5, color: TAP_GREEN },
      { column: 8, row: 4, color: TAP_AMBER },
      { column: 1, row: 11, color: TAP_BLUE },
      { column: 14, row: 8, color: JAM_GOLD },
      { column: 14, row: 9, color: JAM_NAVY },
      { column: 10, row: 5, color: JAM_GOLD },
      { column: 8, row: 15, color: JAM_SKY },
      { column: 7, row: 21, color: RUTA_GREEN },
      { column: 7, row: 22, color: RUTA_DARK },
      { column: 8, row: 22, color: RUTA_GREEN },
      { column: 1, row: 27, color: RUTA_BLUE },
    ],
  },
  middle: {
    name: 'middle',
    columns: 22,
    rows: 20,
    bleed: 0,
    screenColumns: 5,
    screenRows: 11,
    screens: {
      tap: { column: 2, row: 4 },
      jam: { column: 9, row: 3 },
      ruta: { column: 16, row: 5 },
    },
    strays: [
      { column: 7, row: 6, color: TAP_BLUE },
      { column: 7, row: 7, color: TAP_GREEN },
      { column: 1, row: 12, color: TAP_AMBER },
      { column: 3, row: 3, color: TAP_BLUE },
      { column: 8, row: 11, color: JAM_GOLD },
      { column: 14, row: 5, color: JAM_NAVY },
      { column: 14, row: 6, color: JAM_GOLD },
      { column: 11, row: 2, color: JAM_SKY },
      { column: 15, row: 13, color: RUTA_GREEN },
      { column: 21, row: 7, color: RUTA_GREEN },
      { column: 21, row: 8, color: RUTA_DARK },
      { column: 22, row: 8, color: RUTA_BLUE },
    ],
  },
  wide: {
    name: 'wide',
    columns: 40,
    rows: 23,
    bleed: 14,
    screenColumns: 6,
    screenRows: 13,
    screens: {
      tap: { column: 19, row: 7 },
      jam: { column: 26, row: 3 },
      ruta: { column: 33, row: 5 },
    },
    strays: [
      { column: 18, row: 9, color: TAP_BLUE },
      { column: 18, row: 10, color: TAP_GREEN },
      { column: 17, row: 10, color: TAP_BLUE },
      { column: 21, row: 6, color: TAP_AMBER },
      { column: 25, row: 5, color: JAM_GOLD },
      { column: 25, row: 6, color: JAM_NAVY },
      { column: 28, row: 2, color: JAM_GOLD },
      { column: 29, row: 2, color: JAM_SKY },
      { column: 32, row: 13, color: JAM_GOLD },
      { column: 32, row: 14, color: JAM_NAVY },
      { column: 39, row: 8, color: RUTA_GREEN },
      { column: 39, row: 9, color: RUTA_DARK },
      { column: 40, row: 9, color: RUTA_GREEN },
      { column: 35, row: 4, color: RUTA_BLUE },
    ],
  },
}
