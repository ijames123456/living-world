/**
 * The water's edge: a smooth line through the tile centres, so stairs become slopes and curves
 * (D-109). Art only: which tiles are water stays as the simulation has it.
 */
import type { PixelGrid } from './pixelGrid'
import { Picture } from './shapes'
import { scatter, TERRAIN_SIZE } from './terrainPixels'

/** Which of a tile and its eight neighbours are water: bit `(dy + 1) * 3 + dx + 1`. */
export type WaterMask = number

/** Every one of the nine tiles is water. */
export const ALL_WATER: WaterMask = 511

/** How far beyond the tile the shape is worked out: the widest band of the shore. */
const MARGIN = 6

/** One turn over the width of a tile, so that the wobble of the edge joins between tiles. */
const TURN = (Math.PI * 2) / TERRAIN_SIZE

/**
 * Eases a blend so that the edge has no kink at a tile centre.
 *
 * @param t - From 0 to 1.
 * @returns The eased value.
 */
const ease = (t: number): number => t * t * (3 - 2 * t)

/**
 * Tells whether a pixel is water, blending the four tile centres around it.
 *
 * @param mask - Which of the nine tiles are water.
 * @param x - The column inside the middle tile; may lie a margin outside it.
 * @param y - The row inside the middle tile; may lie a margin outside it.
 * @returns True for water.
 */
function wet(mask: WaterMask, x: number, y: number): boolean {
  const u = (x + 0.5) / TERRAIN_SIZE - 0.5
  const v = (y + 0.5) / TERRAIN_SIZE - 0.5
  const left = Math.floor(u)
  const top = Math.floor(v)
  const fx = ease(u - left)
  const fy = ease(v - top)
  /**
   * Reads one of the nine tiles.
   *
   * @param i - Its column from the middle tile.
   * @param j - Its row from the middle tile.
   * @returns 1 for water, 0 for land.
   */
  const w = (i: number, j: number) => (mask >> ((j + 1) * 3 + i + 1)) & 1
  const above = w(left, top) * (1 - fx) + w(left + 1, top) * fx
  const below = w(left, top + 1) * (1 - fx) + w(left + 1, top + 1) * fx
  const wobble = 0.035 * Math.sin(TURN * (x + y)) + 0.03 * Math.sin(TURN * (2 * y - x))
  return above * (1 - fy) + below * fy + wobble > 0.46
}

/**
 * Lists the offsets within a distance.
 *
 * @param radius - The distance in pixels.
 * @returns The offsets.
 */
function disc(radius: number): (readonly [number, number])[] {
  const found: (readonly [number, number])[] = []
  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) if (x * x + y * y <= radius * radius) found.push([x, y])
  }
  return found
}

/** The bands of the shore, the outermost first so that a nearer one paints over it. */
const FOAM = disc(2)
const SHALLOW = disc(5)
const SAND = disc(MARGIN)

/** Reads whether a pixel is water. */
type Water = (x: number, y: number) => boolean

/**
 * Picks the colour of a water pixel: foam at the edge, then shallow, then open water.
 *
 * @param water - The shape of the water.
 * @param x - The column.
 * @param y - The row.
 * @param open - The colour of open water here.
 * @returns A palette key.
 */
function waterKey(water: Water, x: number, y: number, open: string): string {
  /**
   * Looks for land around the pixel.
   *
   * @param offsets - Where to look.
   * @returns True when any of them is land.
   */
  const landWithin = (offsets: readonly (readonly [number, number])[]) =>
    offsets.some(([dx, dy]) => !water(x + dx, y + dy))
  if (landWithin(FOAM)) return 'F'
  return landWithin(SHALLOW) ? 'i' : open
}

/**
 * Picks the colour of a land pixel: a wet line at the edge, then sand, then the ground.
 *
 * @param water - The shape of the water.
 * @param x - The column.
 * @param y - The row.
 * @param ground - The colour of the ground here.
 * @returns A palette key.
 */
function landKey(water: Water, x: number, y: number, ground: string): string {
  /**
   * Looks for water around the pixel.
   *
   * @param offsets - Where to look.
   * @returns True when any of them is water.
   */
  const waterWithin = (offsets: readonly (readonly [number, number])[]) =>
    offsets.some(([dx, dy]) => water(x + dx, y + dy))
  if (waterWithin(FOAM)) return 'x'
  if (!waterWithin(SAND)) return ground
  return scatter(x, y, 4) % 7 === 0 ? 'N' : 'n'
}

/**
 * Draws open water with a few waves.
 *
 * @returns The picture.
 */
export function waterGrid(): PixelGrid {
  const picture = new Picture(TERRAIN_SIZE)
  picture.part((p) => {
    p.rect('w', [0, 0], [TERRAIN_SIZE - 1, TERRAIN_SIZE - 1])
    for (const [x, y, n] of [[3, 6, 8], [19, 13, 9], [7, 22, 7], [22, 28, 6]] as const) {
      for (let i = 0; i < n; i++) p.dots('l', [x + i, y - (i > 1 && i < n - 2 ? 1 : 0)])
      for (let i = 1; i < n - 1; i++) p.dots('W', [x + i, y + 1])
    }
    p.dots('W', [14, 3], [15, 3], [27, 20], [28, 20], [2, 15], [3, 15], [15, 30], [16, 30])
  }, { outline: false })
  return picture.grid()
}

/**
 * Draws a tile at the water's edge, seen from the middle of nine tiles.
 *
 * @param mask - Which of the nine tiles are water.
 * @param ground - The picture of the land, for the pixels that stay dry.
 * @returns The picture.
 */
export function shoreGrid(mask: WaterMask, ground: PixelGrid): PixelGrid {
  const side = TERRAIN_SIZE + MARGIN * 2
  const shape = Array.from({ length: side * side }, (_, i) =>
    wet(mask, (i % side) - MARGIN, Math.floor(i / side) - MARGIN),
  )
  /**
   * Reads the shape worked out above.
   *
   * @param x - The column.
   * @param y - The row.
   * @returns True for water.
   */
  const water: Water = (x, y) => shape[(y + MARGIN) * side + x + MARGIN]!
  const open = waterGrid()
  return ground.map((row, y) =>
    Array.from(row, (key, x) => (water(x, y) ? waterKey(water, x, y, open[y]![x]!) : landKey(water, x, y, key))).join(''),
  )
}
