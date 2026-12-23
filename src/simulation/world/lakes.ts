import { nextFloat, type RngState } from '../../shared/rng/rng'
import { distance, neighbors4, toIndex, wrapPos, type TilePos } from '../../shared/utils/grid'
import type { SimConfig } from '../engine/config'
import type { TileMap } from '../engine/types'
import { sampleTile } from './sampleTile'

export interface Lake {
  centre: TilePos
  water: TilePos[]
}

/**
 * Digs irregular lakes with a walkable shore. The first `nearCount` lie within
 * reach of the shelter so that humans can find water in time (D-031); the
 * others are spread over the map. `shelter` is the starting shelter's centre, or the map
 * centre in a world without one (`worldAnchor`, T-030c).
 *
 * @param rng Random stream, advanced by the centre draws and the shore shape of every lake.
 * @param map The tile map, on which water and shore are written.
 * @param config The sim config, read for `lake`.
 * @param shelter The tile the distances are measured from.
 * @returns The lakes in the order they were dug.
 */
export function placeLakes(
  rng: RngState,
  map: TileMap,
  config: SimConfig,
  shelter: TilePos,
): Lake[] {
  const { count, nearCount, radius, minShelterDistance, maxShelterDistance, minSpacing } =
    config.lake
  const lakes: Lake[] = []
  for (let i = 0; i < count; i++) {
    const near = i < nearCount
    const centre = sampleTile(
      rng,
      map,
      radius + 2,
      (pos) => {
        const d = distance(map, pos, shelter)
        return Math.min(
          d - minShelterDistance,
          near ? maxShelterDistance - d : Infinity,
          ...lakes.map((other) => distance(map, pos, other.centre) - minSpacing),
        )
      },
      near ? { centre: shelter, range: maxShelterDistance } : undefined,
    )
    lakes.push({ centre, water: digLake(rng, map, centre, radius) })
  }
  return lakes
}

/**
 * Digs one irregular lake round `centre` and lays a walkable shore. Returns its water tiles.
 *
 * @param rng Random stream, advanced by one draw per tile of the square of half-width `radius`.
 * @param map The tile map; the lake becomes water and its other orthogonal neighbours grass.
 * @param centre Middle of the lake.
 * @param radius Largest distance of a water tile from the centre.
 * @returns The water tiles.
 */
function digLake(rng: RngState, map: TileMap, centre: TilePos, radius: number): TilePos[] {
  const water: TilePos[] = []
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const limit = radius - nextFloat(rng) * 1.5
      const pos = wrapPos(map, { x: centre.x + dx, y: centre.y + dy })
      if (dx * dx + dy * dy <= limit * limit && pos) water.push(pos)
    }
  }
  for (const pos of water) map.tiles[toIndex(map, pos)] = 'water'
  for (const pos of water) {
    for (const next of neighbors4(map, pos)) {
      const index = toIndex(map, next)
      if (map.tiles[index] !== 'water') map.tiles[index] = 'grass'
    }
  }
  return water
}

/**
 * Walkable tiles next to the lake, in map order.
 *
 * @param map The tile map, not changed.
 * @param lake The lake whose water tiles are walked round.
 * @returns The grass tiles orthogonally next to the water, each listed once.
 */
export function shoreOf(map: TileMap, lake: Lake): TilePos[] {
  const shore = new Map<number, TilePos>()
  for (const pos of lake.water) {
    for (const next of neighbors4(map, pos)) {
      const index = toIndex(map, next)
      if (map.tiles[index] === 'grass') shore.set(index, next)
    }
  }
  return [...shore.entries()].sort(([a], [b]) => a - b).map(([, pos]) => pos)
}
