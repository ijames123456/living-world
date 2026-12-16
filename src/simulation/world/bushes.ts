/** Where a solid food bush may stand (D-081). */
import { toIndex, type GridSize, type TilePos } from '../../shared/utils/grid'
import type { Tile, TileMap } from '../engine/types'
import { ringOf } from './shelters'

/**
 * True when `pos` and all eight tiles round it are on the map and `grass` in `tiles`. A bush put
 * there leaves a whole ring of grass, so it can be walked round and cuts no path.
 */
export function bushFits(grid: GridSize, tiles: readonly (Tile | null)[], pos: TilePos): boolean {
  const grass = (tile: TilePos | null) => tile !== null && tiles[toIndex(grid, tile)] === 'grass'
  return grass(pos) && ringOf(grid, { pos, size: 1 }).every(grass)
}

/**
 * The same rule while the map is being made: trees and rock round the bush do not count, as
 * `clearRound` turns them into grass. Water is never filled and the map edge never crossed.
 */
export function bushCanClear(map: TileMap, pos: TilePos): boolean {
  const dry = (tile: TilePos | null) => tile !== null && map.tiles[toIndex(map, tile)] !== 'water'
  return map.tiles[toIndex(map, pos)] === 'grass' && ringOf(map, { pos, size: 1 }).every(dry)
}

/** Turns the eight tiles round a bush that `bushCanClear` into grass. */
export function clearRound(map: TileMap, pos: TilePos): void {
  for (const tile of ringOf(map, { pos, size: 1 })) map.tiles[toIndex(map, tile!)] = 'grass'
}

/** Makes the bush's tile `bush` on the map, so nobody walks over it. */
export function stampBush(map: TileMap, pos: TilePos): void {
  map.tiles[toIndex(map, pos)] = 'bush'
}
