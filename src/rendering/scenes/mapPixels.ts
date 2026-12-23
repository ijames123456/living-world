import type { Human, WorldState } from '../../simulation/engine/types'
import { wrapAxis } from '../../shared/utils/grid'
import { TILE_PIXELS, type WorldView } from './worldView'
import { interpolate } from './wrapView'

/**
 * `value` folded into -1 tile (included) to `length` less 1 tile (excluded).
 *
 * @param value - A pixel coordinate.
 * @param length - The length of the map in pixels along that axis.
 * @returns The folded coordinate.
 */
const foldBefore = (value: number, length: number) => wrapAxis(value + TILE_PIXELS, length) - TILE_PIXELS

/**
 * Finds the middle of a tile.
 *
 * @param tile - The tile coordinate.
 * @returns The middle in world pixels.
 */
export const centre = (tile: number) => (tile + 0.5) * TILE_PIXELS

/**
 * The map's size in pixels.
 *
 * @param map - The map.
 * @returns The width and height in world pixels.
 */
export function worldPixels(map: WorldState['map']): { width: number; height: number } {
  return { width: map.width * TILE_PIXELS, height: map.height * TILE_PIXELS }
}

/**
 * A sprite's pixel position folded back onto a joined map; unchanged with hard edges. It is
 * folded into one tile before the start to one tile before the end, so that no sprite reaches
 * past the far edge: the copy cameras only add world lengths, and a sprite hanging over the
 * near edge is drawn by the copy beside it.
 *
 * @param x - The x position in world pixels.
 * @param y - The y position in world pixels.
 * @param map - The map.
 * @returns The folded position.
 */
export function fold(x: number, y: number, map: WorldState['map']): { x: number; y: number } {
  if (!map.wrap) return { x, y }
  const world = worldPixels(map)
  return { x: foldBefore(x, world.width), y: foldBefore(y, world.height) }
}

/**
 * The pixel position part of the way from one tile to another. On a joined map it moves the
 * short way across the seam and is folded back onto the map.
 *
 * @param from - The tile left.
 * @param to - The tile gone to.
 * @param alpha - How far along, from 0 to 1.
 * @param map - The map.
 * @returns The centre to draw at, in world pixels.
 */
export function between(
  from: { x: number; y: number },
  to: { x: number; y: number },
  alpha: number,
  map: WorldState['map'],
): { x: number; y: number } {
  return fold(
    centre(interpolate(from.x, to.x, alpha, map.width, map.wrap)),
    centre(interpolate(from.y, to.y, alpha, map.height, map.wrap)),
    map,
  )
}

/**
 * Where a human is drawn: interpolated between the last two ticks.
 *
 * @param view - Gives the previous position, the progress of the tick and the map.
 * @param human - The human.
 * @returns The centre to draw at, in world pixels.
 */
export function drawnPosition(view: WorldView, { id, position }: Human): { x: number; y: number } {
  return between(view.previousPosition(id) ?? position, position, view.alpha(), view.world.map)
}
