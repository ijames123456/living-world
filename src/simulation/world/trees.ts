import type { WorldState } from '../engine/types'
import { invalidateBaseRegion } from './base'

/**
 * Wood left in the `tree` terrain tile at `index` (D-073): `woodPerTree` until it is first
 * chopped, then what `treeWood` records. 0 for any tile that is not a tree.
 *
 * @param world The world, not changed.
 * @param index Tile index on the map.
 * @returns The wood left.
 */
export function woodLeft(world: WorldState, index: number): number {
  if (world.map.tiles[index] !== 'tree') return 0
  return world.treeWood?.[String(index)] ?? world.config.woodPerTree
}

/**
 * Takes one wood from the tree tile at `index` (D-073). A tree with wood left keeps it in the
 * sparse `treeWood` map, created on first use; the last wood fells it: the tile becomes grass
 * for good (no regrowth) and its entry is deleted. Returns true when the tree was felled.
 * The caller must make sure the tile is a tree.
 *
 * @param world The world; `treeWood`, the map and the cached base region may change.
 * @param index Index of a tree tile.
 * @returns True when the tree was felled.
 */
export function chopTree(world: WorldState, index: number): boolean {
  const left = woodLeft(world, index) - 1
  const key = String(index)
  if (left > 0) {
    world.treeWood ??= {}
    world.treeWood[key] = left
    return false
  }
  if (world.treeWood) delete world.treeWood[key]
  world.map.tiles[index] = 'grass'
  invalidateBaseRegion(world.map)
  return true
}
