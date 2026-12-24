import { toIndex, type TilePos } from '../../shared/utils/grid'
import { hasStartingShelter } from '../engine/config'
import type { TileMap, WorldState } from '../engine/types'
import { listStructures } from '../selectors'
import { entryOf } from './shelters'
import { contains, worldAnchor } from './structures'
import { reachableFrom } from './validate'

/**
 * The tile the base region is grown from: the birthplace, or, when a solid shelter (D-080) stands
 * on it, that shelter's entry tile, whose grass ring joins the same region. Null without a base.
 *
 * @param world The world, not changed.
 * @returns The tile, or null.
 */
export function worldBase(world: WorldState): TilePos | null {
  const origin = birthplace(world)
  if (!origin || world.map.tiles[toIndex(world.map, origin)] !== 'structure') return origin
  const covering = listStructures(world).find((structure) => contains(structure, origin))
  return covering ? entryOf(world.map, covering) : null
}

/**
 * The tile the world is built around: the map centre in a world without a starting shelter,
 * otherwise the starting shelter's centre. That shelter is `shelter-1`, the first structure in
 * id order (built ones get larger ids from `nextId`). Null when a world that should have one
 * has none.
 *
 * @param world The world, not changed.
 * @returns The birthplace tile, or null.
 */
function birthplace(world: WorldState): TilePos | null {
  if (!hasStartingShelter(world.config)) return worldAnchor(world.map)
  const shelter = listStructures(world)[0]
  if (!shelter) return null
  const half = Math.floor(shelter.size / 2)
  return { x: shelter.pos.x + half, y: shelter.pos.y + half }
}

/**
 * After generation the map is written when a tree is felled (D-073), a solid shelter's walls
 * are raised (D-080) or a Creator command changes a tile. Each drops the cached region: a stale
 * one would make a loaded world answer differently from the live one.
 */
const regions = new WeakMap<TileMap, boolean[]>()

/**
 * Drops the cached base region of `map`, so the next `baseRegion` call computes it again.
 *
 * @param map The tile map that was written.
 */
export function invalidateBaseRegion(map: TileMap): void {
  regions.delete(map)
}

/**
 * The grass reachable from the base, by tile index (D-078). Generation puts every bush, a
 * shore of every lake, all spawns and all deer in it. Solid bushes (D-082) are not grass, so their
 * own tiles are not flagged. Empty when there is no base.
 *
 * @param world The world whose map and structures are read.
 * @returns Flags by tile index. This is the cached list itself, so do not change it.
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
