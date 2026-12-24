/**
 * Which terrain picture each map tile needs, and the sheet of those pictures. Pure: nothing here
 * draws on a canvas, and nothing affects the simulation.
 */
import { indexAt, type TilePos } from '../../shared/utils/grid'
import type { Tile, TileMap } from '../../simulation/engine/types'
import { overlay, type PixelGrid } from './pixelGrid'
import { ALL_WATER, shoreGrid, waterGrid, type WaterMask } from './shorePixels'
import { bushGrid, grassGrid, pineGrid, rockGrid, type GrassKind } from './terrainPixels'

/** Frames of the two bush pictures, at the start of the sheet. */
export const BUSH_FRAMES = { empty: 0, full: 1 } as const

/** What stands on the ground of a tile. */
type Standing = 'none' | 'rock' | 'tree'

const STANDING: Readonly<Record<Tile, Standing>> = {
  grass: 'none',
  water: 'none',
  rock: 'rock',
  tree: 'tree',
  structure: 'none',
  bush: 'none',
}

const DRAW_STANDING: Readonly<Record<Standing, (() => PixelGrid) | null>> = {
  none: null,
  rock: rockGrid,
  tree: pineGrid,
}

/** Everything that makes the picture of one tile. */
export interface TerrainLook {
  readonly mask: WaterMask
  readonly grass: GrassKind
  readonly standing: Standing
}

/**
 * Picks the grass of a tile by position only, so it never flickers.
 *
 * @param x - The tile column.
 * @param y - The tile row.
 * @returns The kind of grass.
 */
export function grassKind(x: number, y: number): GrassKind {
  const roll = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0
  if (roll % 29 === 0) return 'flower'
  return roll % 7 === 0 ? 'tuft' : 'plain'
}

/**
 * Finds which of a tile and its neighbours are water. Past a hard edge the map is taken to go on
 * as its last tile; a joined map wraps round.
 *
 * @param map - The map.
 * @param at - The tile.
 * @returns The mask.
 */
export function waterMask(map: TileMap, { x, y }: TilePos): WaterMask {
  let mask = 0
  for (let bit = 0; bit < 9; bit++) {
    let column = x + (bit % 3) - 1
    let row = y + Math.floor(bit / 3) - 1
    if (!map.wrap) {
      column = Math.max(0, Math.min(map.width - 1, column))
      row = Math.max(0, Math.min(map.height - 1, row))
    }
    if (map.tiles[indexAt(map, column, row)] === 'water') mask |= 1 << bit
  }
  return mask
}

/**
 * The look of a map tile. A `structure` tile (solid shelter, D-080) shows grass: the shelter is
 * drawn over it. Grass under rock or a tree is plain.
 *
 * @param map - The map.
 * @param x - The tile column.
 * @param y - The tile row.
 * @returns The look.
 */
export function terrainLook(map: TileMap, x: number, y: number): TerrainLook {
  const tile = map.tiles[y * map.width + x]!
  const mask = waterMask(map, { x, y })
  const standing = STANDING[tile]
  const bare = tile !== 'grass' || mask === ALL_WATER
  return { mask, grass: bare ? 'plain' : grassKind(x, y), standing }
}

/**
 * Draws the picture of a look: the ground, the water's edge over it, then what stands there.
 *
 * @param look - The look.
 * @returns The picture, with no transparent pixel.
 */
export function lookGrid({ mask, grass, standing }: TerrainLook): PixelGrid {
  let ground: PixelGrid
  if (mask === 0) ground = grassGrid(grass)
  else if (mask === ALL_WATER) ground = waterGrid()
  else ground = shoreGrid(mask, grassGrid(grass))
  const top = DRAW_STANDING[standing]?.()
  if (!top) return ground
  const patch = Object.fromEntries(top.map((row, y) => [y, row.replaceAll('.', ' ')]))
  return overlay(ground, patch)
}

/** The pictures of a terrain sheet, one per look met, each at a fixed frame. */
export class TerrainSheet {
  private readonly frames = new Map<string, number>()
  private readonly grids: PixelGrid[] = [bushGrid(false), bushGrid(true)]

  /**
   * Finds the frame of a look, drawing it the first time.
   *
   * @param look - The look.
   * @returns The frame on the sheet.
   */
  frameOf(look: TerrainLook): number {
    const key = `${look.mask}-${look.grass}-${look.standing}`
    let frame = this.frames.get(key)
    if (frame === undefined) {
      frame = this.grids.length
      this.grids.push(lookGrid(look))
      this.frames.set(key, frame)
    }
    return frame
  }

  /**
   * Gives the pictures drawn so far.
   *
   * @returns The pictures in frame order.
   */
  pictures(): readonly PixelGrid[] {
    return this.grids
  }
}
