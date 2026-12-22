import { toIndex, type TilePos } from '../../shared/utils/grid'
import type { Human, TileMap } from '../engine/types'
import { idle } from './activity'

/**
 * Walks along the current path by one tick's worth of movement. With `walls` (solid shelters,
 * D-080, or solid bushes, D-082) a step onto a tile that is not grass is not taken: the path was planned from memory
 * that is out of date, so the human stops and goes idle, with no event.
 * With `stopBefore` (one human per work tile, D-080) the last step is not taken when it says so:
 * someone already works on that tile. The human stops before it and goes idle, with no event.
 * @param human The walker; its position, path and move progress change, and its activity is replaced when a step is not taken.
 * @param tilesPerTick Base speed, scaled by the human's speed multiplier.
 * @param walls Map to check each step against, and the tick.
 * @param stopBefore Test for the last tile of the path, and the tick.
 */
export function move(
  human: Human,
  tilesPerTick: number,
  walls?: { map: TileMap; tick: number },
  stopBefore?: { blocked: (next: TilePos) => boolean; tick: number },
): void {
  const { activity, status } = human
  if (activity.path.length === 0) return
  activity.moveProgress += tilesPerTick * status.speedMultiplier
  while (activity.moveProgress >= 1 && activity.path.length > 0) {
    const next = activity.path[0]!
    if (walls && walls.map.tiles[toIndex(walls.map, next)] !== 'grass') {
      human.activity = idle(walls.tick)
      return
    }
    if (stopBefore && activity.path.length === 1 && stopBefore.blocked(next)) {
      human.activity = idle(stopBefore.tick)
      return
    }
    human.position = activity.path.shift()!
    activity.moveProgress -= 1
  }
}
