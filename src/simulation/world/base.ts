import type { TilePos } from '../../shared/utils/grid'
import { hasStartingShelter } from '../engine/config'
import type { TileMap, WorldState } from '../engine/types'
import { listStructures } from '../selectors'
import { worldAnchor } from './structures'
import { reachableFrom } from './validate'

/**
 * The tile the world is built around: the map centre in a world without a starting shelter,
 * otherwise the starting shelter's centre. That shelter is `shelter-1`, the first structure in
 * id order (built ones get larger ids from `nextId`). Null when a world that should have one
 * has none.
 */
export function worldBase(world: WorldState): TilePos | null {
  if (!hasStartingShelter(world.config)) return worldAnchor(world.map)
  const shelter = listStructures(world)[0]
  if (!shelter) return null
  const half = Math.floor(shelter.size / 2)
  return { x: shelter.pos.x + half, y: shelter.pos.y + half }
}

/**
 * After generation the map is written only when a tree is felled (D-073), which drops the
 * cached region: a stale one would make a loaded world answer differently from the live one.
 */
const regions = new WeakMap<TileMap, boolean[]>()

export function invalidateBaseRegion(map: TileMap): void {
  regions.delete(map)
}

/**
 * The grass reachable from the base, by tile index (D-074). Generation puts every bush, a
 * shore of every lake, all spawns and all deer in it. Empty when there is no base.
 */
export function baseRegion(world: WorldState): readonly boolean[] {
  const cached = regions.get(world.map)
  if (cached) return cached
  const base = worldBase(world)
  if (!base) return []
  const region = reachableFrom(world.map, base)
  regions.set(world.map, region)
  return region
}
