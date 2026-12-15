import { findPath, floodFill, neighbors4, toIndex, type TilePos } from '../../shared/utils/grid'
import type { TileMap } from '../engine/types'

export function isPassable(map: TileMap, pos: TilePos): boolean {
  return map.tiles[toIndex(map, pos)] === 'grass'
}

export function reachableFrom(map: TileMap, origin: TilePos): boolean[] {
  return floodFill(map, origin, (pos) => isPassable(map, pos))
}

/**
 * Carves a path through trees and rock to every target that cannot be reached
 * from `origin`. Water is never carved. Throws if a target stays cut off.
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

/** Marks everything newly reachable from `from`, which is now passable. */
function extendReach(map: TileMap, reached: boolean[], from: TilePos[]): void {
  const queue = from.filter((pos) => !reached[toIndex(map, pos)])
  for (const pos of queue) reached[toIndex(map, pos)] = true
  for (let head = 0; head < queue.length; head++) {
    for (const next of neighbors4(map, queue[head]!)) {
      const index = toIndex(map, next)
      if (reached[index] || !isPassable(map, next)) continue
      reached[index] = true
      queue.push(next)
    }
  }
}
