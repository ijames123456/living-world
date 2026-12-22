import { findPath, floodFill, neighbors4, toIndex, type TilePos } from '../../shared/utils/grid'
import type { TileMap } from '../engine/types'

/**
 * Whether a walker may stand on the tile at `pos`, which is true only for grass.
 *
 * @param map The tile map.
 * @param pos A position on the map.
 * @returns True for grass.
 */
export function isPassable(map: TileMap, pos: TilePos): boolean {
  return map.tiles[toIndex(map, pos)] === 'grass'
}

/**
 * Finds the grass reachable from `origin` by orthogonal steps.
 *
 * @param map The tile map.
 * @param origin A position on the map.
 * @returns A new list of flags by tile index; all false if `origin` is not grass.
 */
export function reachableFrom(map: TileMap, origin: TilePos): boolean[] {
  return floodFill(map, origin, (pos) => isPassable(map, pos))
}

/**
 * Carves a path through trees and rock to every target that cannot be reached
 * from `origin`. Water is never carved. Throws if a target stays cut off.
 *
 * @param map The tile map; carved tiles become grass.
 * @param origin The tile the targets must be reachable from.
 * @param targets Tiles to reach. None may be water, and no target or path may cross a
 *   structure or bush tile: carving turns every tile on the path that is not water into grass.
 * @throws Error when no route to a target can be carved. Paths carved for earlier targets remain.
 */
export function ensureReachable(map: TileMap, origin: TilePos, targets: TilePos[]): void {
  // Only carving changes the map, so the reach is extended from each carved path.
  const reached = reachableFrom(map, origin)
  for (const target of targets) {
    if (reached[toIndex(map, target)]) continue
    const path = findPath(
      map,
      target,
      (pos) => reached[toIndex(map, pos)] === true,
      (pos) => map.tiles[toIndex(map, pos)] !== 'water',
      // A diagonal carve would leave a gap that no walker may cross (D-042).
      false,
    )
    if (!path) throw new Error(`No route to tile ${target.x},${target.y}`)
    for (const pos of path) map.tiles[toIndex(map, pos)] = 'grass'
    extendReach(map, reached, path)
  }
}

/**
 * Marks everything newly reachable from `from`, which is now passable.
 *
 * @param map The tile map.
 * @param reached Flags by tile index, updated in place.
 * @param from Passable tiles that join the reached region.
 */
function extendReach(map: TileMap, reached: boolean[], from: TilePos[]): void {
  const queue = from.filter((pos) => !reached[toIndex(map, pos)])
  for (const pos of queue) reached[toIndex(map, pos)] = true
  for (const current of queue) {
    for (const next of neighbors4(map, current)) {
      const index = toIndex(map, next)
      if (reached[index] || !isPassable(map, next)) continue
      reached[index] = true
      queue.push(next)
    }
  }
}
