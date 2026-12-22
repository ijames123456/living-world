/** Where a solid food bush may stand (D-082). */
import { toIndex, type GridSize, type TilePos } from '../../shared/utils/grid'
import type { Tile, TileMap } from '../engine/types'
import { ringOf } from './shelters'

/**
 * True when `pos` and all eight tiles round it are on the map and `grass` in `tiles`. A bush put
 * there leaves a whole ring of grass, so it can be walked round and cuts no path.
 *
 * @param grid Map dimensions and whether its edges join.
 * @param tiles One terrain value per tile, indexed like the map; null is unknown.
 * @param pos A position on the map.
 * @returns True when the tile and its whole ring are grass.
 */
export function bushFits(grid: GridSize, tiles: readonly (Tile | null)[], pos: TilePos): boolean {
  /**
   * Whether `tile` is on the map and `grass` in `tiles`.
   * @param tile Position to test, or null when off the map.
   * @returns True for a grass tile.
   */
  const grass = (tile: TilePos | null) => tile !== null && tiles[toIndex(grid, tile)] === 'grass'
  return grass(pos) && ringOf(grid, { pos, size: 1 }).every(grass)
}

/**
 * The same rule while the map is being made: trees and rock round the bush do not count, as
 * `clearRound` turns them into grass. Water is never filled. The ring wraps across the seam of a
 * joined map; on other maps it must lie inside the edges.
 *
 * @param map The tile map, not changed.
 * @param pos A position on the map.
 * @returns True when `pos` is grass and its ring is on the map with no water.
 */
export function bushCanClear(map: TileMap, pos: TilePos): boolean {
  /**
   * Whether `tile` is on the map and not water.
   * @param tile Position to test, or null when off the map.
   * @returns True when the tile can hold grass.
   */
  const dry = (tile: TilePos | null) => tile !== null && map.tiles[toIndex(map, tile)] !== 'water'
  return map.tiles[toIndex(map, pos)] === 'grass' && ringOf(map, { pos, size: 1 }).every(dry)
}

/**
 * Turns the eight tiles round a bush that `bushCanClear` into grass.
 *
 * @param map The tile map, whose tiles are overwritten.
 * @param pos A position that `bushCanClear` accepts, so that no ring tile is off the map.
 */
export function clearRound(map: TileMap, pos: TilePos): void {
  for (const tile of ringOf(map, { pos, size: 1 })) map.tiles[toIndex(map, tile!)] = 'grass'
}

/**
 * Makes the bush's tile `bush` on the map, so nobody walks over it.
 *
 * @param map The tile map, whose tile at `pos` is overwritten.
 * @param pos A position on the map.
 */
export function stampBush(map: TileMap, pos: TilePos): void {
  map.tiles[toIndex(map, pos)] = 'bush'
}
