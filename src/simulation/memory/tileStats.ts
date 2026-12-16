import type { Memory } from '../engine/types'

/**
 * Running counts over a human's remembered tiles, so a reader does not scan the whole map each
 * time. Derived data: kept beside the array, never serialized, and never read by the simulation.
 */
export interface TileStats {
  known: number
  water: number
}

type Tiles = Memory['tiles']
type Remembered = Tiles[number]

const cache = new WeakMap<Tiles, TileStats>()

/** Scans the array on the first call only. */
export function tileStats(tiles: Tiles): TileStats {
  let stats = cache.get(tiles)
  if (!stats) {
    stats = { known: 0, water: 0 }
    for (const tile of tiles) count(stats, tile, 1)
    cache.set(tiles, stats)
  }
  return stats
}

/** Every write to remembered tiles goes through here, or the counts go stale. */
export function writeTile(tiles: Tiles, index: number, tile: Remembered): void {
  const stats = cache.get(tiles)
  if (stats) {
    count(stats, tiles[index]!, -1)
    count(stats, tile, 1)
  }
  tiles[index] = tile
}

function count(stats: TileStats, tile: Remembered, by: 1 | -1): void {
  if (tile === null) return
  stats.known += by
  if (tile === 'water') stats.water += by
}
