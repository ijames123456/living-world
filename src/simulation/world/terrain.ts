import { deriveSeed } from '../../shared/rng/rng'
import { inBounds, toIndex, type TilePos } from '../../shared/utils/grid'
import { valueNoise } from '../../shared/utils/noise'
import type { SimConfig } from '../engine/config'
import type { TileMap } from '../engine/types'

export function generateTerrain(seed: number, config: SimConfig): TileMap {
  const { mapSize, forest, rock } = config
  const forestSeed = deriveSeed(seed, 'forest')
  const rockSeed = deriveSeed(seed, 'rock')
  const map: TileMap = { width: mapSize, height: mapSize, tiles: [] }
  for (let y = 0; y < mapSize; y++) {
    for (let x = 0; x < mapSize; x++) {
      if (valueNoise(rockSeed, x, y, rock.scale) > rock.threshold) map.tiles.push('rock')
      else if (valueNoise(forestSeed, x, y, forest.scale) > forest.threshold) map.tiles.push('tree')
      else map.tiles.push('grass')
    }
  }
  return map
}

/** Turns a square area into grass. `margin` is in tiles around the centre. */
export function clearArea(map: TileMap, centre: TilePos, margin: number): void {
  for (let y = centre.y - margin; y <= centre.y + margin; y++) {
    for (let x = centre.x - margin; x <= centre.x + margin; x++) {
      if (inBounds(map, { x, y })) map.tiles[toIndex(map, { x, y })] = 'grass'
    }
  }
}
