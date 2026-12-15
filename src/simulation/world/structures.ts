import { nextFloat, nextInt, type RngState } from '../../shared/rng/rng'
import { distance, inBounds, neighbors4, toIndex, type TilePos } from '../../shared/utils/grid'
import type { SimConfig } from '../engine/config'
import type { Structure, TileMap } from '../engine/types'
import { clearArea } from './terrain'

const ATTEMPTS = 500

export function contains({ pos, size }: Pick<Structure, 'pos' | 'size'>, tile: TilePos): boolean {
  return tile.x >= pos.x && tile.y >= pos.y && tile.x < pos.x + size && tile.y < pos.y + size
}

/**
 * Picks a random tile at least `edge` tiles from the border. Returns the first
 * candidate with a non-negative score, otherwise the best one seen.
 */
function sampleTile(
  rng: RngState,
  map: TileMap,
  edge: number,
  score: (pos: TilePos) => number,
): TilePos {
  let best: TilePos = { x: edge, y: edge }
  let bestScore = -Infinity
  for (let i = 0; i < ATTEMPTS; i++) {
    const pos = {
      x: nextInt(rng, edge, map.width - 1 - edge),
      y: nextInt(rng, edge, map.height - 1 - edge),
    }
    const value = score(pos)
    if (value >= 0) return pos
    if (value > bestScore) {
      best = pos
      bestScore = value
    }
  }
  return best
}

/** Places the shelter near the middle and clears room around it. Returns its centre. */
export function placeShelter(rng: RngState, map: TileMap, config: SimConfig): TilePos {
  const half = Math.floor(map.width / 2)
  const centre = { x: half + nextInt(rng, -6, 6), y: half + nextInt(rng, -6, 6) }
  clearArea(map, centre, Math.floor(config.shelterSize / 2) + 2)
  return centre
}

/** Digs an irregular lake with a walkable shore. Returns its centre. */
export function placeLake(
  rng: RngState,
  map: TileMap,
  config: SimConfig,
  shelter: TilePos,
): TilePos {
  const { radius, minShelterDistance, maxShelterDistance } = config.lake
  const centre = sampleTile(rng, map, radius + 2, (pos) => {
    const d = distance(pos, shelter)
    return Math.min(d - minShelterDistance, maxShelterDistance - d)
  })

  const water: TilePos[] = []
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const limit = radius - nextFloat(rng) * 1.5
      const pos = { x: centre.x + dx, y: centre.y + dy }
      if (dx * dx + dy * dy <= limit * limit && inBounds(map, pos)) water.push(pos)
    }
  }
  for (const pos of water) map.tiles[toIndex(map, pos)] = 'water'
  for (const pos of water) {
    for (const next of neighbors4(map, pos)) {
      const index = toIndex(map, next)
      if (map.tiles[index] !== 'water') map.tiles[index] = 'grass'
    }
  }
  return centre
}

/** Clears food groves and returns the bush positions of each. */
export function placeGroves(
  rng: RngState,
  map: TileMap,
  config: SimConfig,
  shelter: TilePos,
  lake: TilePos,
): TilePos[][] {
  const { count, radius, minBushes, maxBushes, minShelterDistance, minSpacing } = config.groves
  const minLakeDistance = config.lake.radius + radius + 2
  const centres: TilePos[] = []
  const groves: TilePos[][] = []
  for (let i = 0; i < count; i++) {
    const centre = sampleTile(rng, map, radius + 1, (pos) =>
      Math.min(
        distance(pos, shelter) - minShelterDistance,
        distance(pos, lake) - minLakeDistance,
        ...centres.map((other) => distance(pos, other) - minSpacing),
      ),
    )
    centres.push(centre)

    const free: TilePos[] = []
    for (let y = centre.y - radius; y <= centre.y + radius; y++) {
      for (let x = centre.x - radius; x <= centre.x + radius; x++) {
        const index = toIndex(map, { x, y })
        if (map.tiles[index] === 'water') continue
        map.tiles[index] = 'grass'
        free.push({ x, y })
      }
    }
    const bushes: TilePos[] = []
    const wanted = nextInt(rng, minBushes, maxBushes)
    while (bushes.length < wanted && free.length > 0) {
      bushes.push(...free.splice(nextInt(rng, 0, free.length - 1), 1))
    }
    groves.push(bushes)
  }
  return groves
}

/** Picks distinct tiles in the cleared ring just outside the shelter. */
export function placeSpawns(rng: RngState, config: SimConfig, shelter: TilePos): TilePos[] {
  const inner = Math.floor(config.shelterSize / 2)
  const free: TilePos[] = []
  for (let y = shelter.y - inner - 2; y <= shelter.y + inner + 2; y++) {
    for (let x = shelter.x - inner - 2; x <= shelter.x + inner + 2; x++) {
      if (distance({ x, y }, shelter) > inner) free.push({ x, y })
    }
  }
  const spawns: TilePos[] = []
  while (spawns.length < config.humanCount && free.length > 0) {
    spawns.push(...free.splice(nextInt(rng, 0, free.length - 1), 1))
  }
  return spawns
}
