import { nextInt, type RngState } from '../../shared/rng/rng'
import type { GridSize, TilePos } from '../../shared/utils/grid'
import type { SimConfig } from '../engine/config'
import type { TileMap } from '../engine/types'
import { clearArea } from './terrain'

export { placeGroves } from './groves'
export { placeLakes, shoreOf, type Lake } from './lakes'
export { blockArea, buildSites, contains, siteFits, type SiteSearch } from './sites'
export { placeSpawnCluster, placeSpawns } from './spawns'

/**
 * Places the shelter near the middle and clears room around it. Returns its centre.
 *
 * @param rng Random stream, advanced by two draws.
 * @param map The tile map; a square round the centre is turned to grass.
 * @param config The sim config, read for `shelterSize`.
 * @returns The shelter's centre tile.
 */
export function placeShelter(rng: RngState, map: TileMap, config: SimConfig): TilePos {
  const half = Math.floor(map.width / 2)
  const centre = { x: half + nextInt(rng, -6, 6), y: half + nextInt(rng, -6, 6) }
  clearArea(map, centre, Math.floor(config.shelterSize / 2) + 2)
  return centre
}

/**
 * The map centre: the base for lakes, groves and reachability in a world with no
 * starting shelter (T-030c, D-063). It draws no random number.
 *
 * @param grid Map dimensions.
 * @returns The middle tile.
 */
export function worldAnchor(grid: GridSize): TilePos {
  return { x: Math.floor(grid.width / 2), y: Math.floor(grid.height / 2) }
}
