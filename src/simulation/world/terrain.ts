import { deriveSeed } from '../../shared/rng/rng'
import { wrapPos, toIndex, type TilePos } from '../../shared/utils/grid'
import { periodicCells, periodicNoise, valueNoise } from '../../shared/utils/noise'
import type { SimConfig } from '../engine/config'
import type { TileMap } from '../engine/types'

type Noise = (seed: number, x: number, y: number, scale: number) => number

/**
 * The noise for a feature `scale` tiles wide. On a joined map (D-075) it repeats every
 * `mapSize` tiles, so forest and rock run on across the seam with no hard line; its feature
 * size is then the nearest that fits a whole number of times.
 *
 * @param config The sim config, read for `mapSize` and `wrap`.
 * @returns The noise function for this map.
 */
function noiseFor({ mapSize, wrap }: SimConfig): Noise {
  if (!wrap) return valueNoise
  return (seed, x, y, scale) => periodicNoise(seed, x, y, mapSize, periodicCells(mapSize, scale))
}

/**
 * Generates the terrain: rock where the rock noise passes its threshold, else tree where the forest noise does, else grass.
 *
 * @param seed Seed from which the forest and rock noise seeds are derived; no random stream is drawn from.
 * @param config The sim config, read for `mapSize`, `forest`, `rock` and `wrap`.
 * @returns A new tile map.
 */
export function generateTerrain(seed: number, config: SimConfig): TileMap {
  const { mapSize, forest, rock, wrap } = config
  const forestSeed = deriveSeed(seed, 'forest')
  const rockSeed = deriveSeed(seed, 'rock')
  const noise = noiseFor(config)
  const map: TileMap = { width: mapSize, height: mapSize, tiles: [], wrap }
  for (let y = 0; y < mapSize; y++) {
    for (let x = 0; x < mapSize; x++) {
      if (noise(rockSeed, x, y, rock.scale) > rock.threshold) map.tiles.push('rock')
      else if (noise(forestSeed, x, y, forest.scale) > forest.threshold) map.tiles.push('tree')
      else map.tiles.push('grass')
    }
  }
  return map
}

/**
 * Turns a square area into grass. `margin` is in tiles around the centre.
 *
 * @param map The tile map, whose tiles are overwritten.
 * @param centre Middle of the square.
 * @param margin Tiles from the centre to each side. Parts off a map with hard edges are skipped.
 */
export function clearArea(map: TileMap, centre: TilePos, margin: number): void {
  for (let y = centre.y - margin; y <= centre.y + margin; y++) {
    for (let x = centre.x - margin; x <= centre.x + margin; x++) {
      const tile = wrapPos(map, { x, y })
      if (tile) map.tiles[toIndex(map, tile)] = 'grass'
    }
  }
}
