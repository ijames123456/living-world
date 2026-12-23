import type { Memory } from '../engine/types'
import { updateTileIndex } from './tileIndex'

/**
 * Running counts over a human's remembered tiles, so a reader does not scan the whole map each
 * time. Derived data: kept beside the array and never serialized.
 */
export interface TileStats {
  known: number
  water: number
}

type Tiles = Memory['tiles']
type Remembered = Tiles[number]

const cache = new WeakMap<Tiles, TileStats>()

/**
 * Scans the array on the first call only.
 * @param tiles Remembered tiles of one human.
 * @returns The cached counts for this array, kept current by `writeTile`. Do not change them.
 */
export function tileStats(tiles: Tiles): TileStats {
  let stats = cache.get(tiles)
  if (!stats) {
    stats = { known: 0, water: 0 }
    for (const tile of tiles) count(stats, tile, 1)
    cache.set(tiles, stats)
  }
  return stats
}

/**
 * Every write to remembered tiles goes through here, or the counts and the tile index go stale.
 * @param tiles Remembered tiles, changed in place.
 * @param index Map index of the tile, inside `tiles`.
 * @param tile What is now remembered there.
 */
export function writeTile(tiles: Tiles, index: number, tile: Remembered): void {
  const stats = cache.get(tiles)
  if (stats) {
    count(stats, tiles[index]!, -1)
    count(stats, tile, 1)
  }
  tiles[index] = tile
  updateTileIndex(tiles, index)
}

/**
 * Adds or removes one remembered tile from the counts; never-seen tiles count for nothing.
 * @param stats Counts, changed in place.
 * @param tile The remembered tile.
 * @param by 1 to add it, -1 to remove it.
 */
function count(stats: TileStats, tile: Remembered, by: 1 | -1): void {
  if (tile === null) return
  stats.known += by
  if (tile === 'water') stats.water += by
}
