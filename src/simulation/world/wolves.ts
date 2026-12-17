import { createRng, deriveSeed, nextInt } from '../../shared/rng/rng'
import { indexAt, toPos, type GridSize, type TilePos } from '../../shared/utils/grid'
import type { WolfConfig } from '../engine/config'
import type { Wolf, WorldState } from '../engine/types'

/**
 * Marks every tile closer than `distance` (Chebyshev, across joined edges) to a spawn point:
 * a square of side `2 * distance - 1` round each one, folded onto the map. Off a map with hard
 * edges the square is cut.
 */
export function nearSpawns(size: GridSize, spawns: readonly TilePos[], distance: number): boolean[] {
  const near = new Array<boolean>(size.width * size.height).fill(false)
  const radius = distance - 1
  for (const { x, y } of spawns) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const index = indexAt(size, x + dx, y + dy)
        if (index >= 0) near[index] = true
      }
    }
  }
  return near
}

/**
 * Puts wolves (T-043 C4) on distinct grass tiles that `reached` marks and `blocked` does not hold,
 * at least `minSpawnDistance` from every spawn point. Their stream and ids are their own, so
 * `rng`, `animalRng`, `nextId` and the deer stay as they are in a world without wolves. With too
 * little room fewer wolves are placed, maybe none.
 */
export function placeWolves(world: WorldState, config: WolfConfig, reached: readonly boolean[], blocked: ReadonlySet<number>): void {
  const { map } = world
  const near = nearSpawns(map, world.spawnPoints, config.minSpawnDistance)
  const free: number[] = []
  map.tiles.forEach((tile, index) => {
    if (tile === 'grass' && reached[index] && !blocked.has(index) && !near[index]) free.push(index)
  })
  const rng = createRng(deriveSeed(world.seed, 'wolves'))
  const wolves: Record<string, Wolf> = {}
  for (let i = 1; i <= config.count && free.length > 0; i++) {
    const [index] = free.splice(nextInt(rng, 0, free.length - 1), 1)
    const id = `wolf-${i}`
    wolves[id] = { id, pos: toPos(map, index!), satedUntil: 0 }
  }
  world.wolves = wolves
  world.wolfRng = rng
}
