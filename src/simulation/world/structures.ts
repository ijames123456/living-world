import { nextFloat, nextInt, type RngState } from '../../shared/rng/rng'
import { distance, inBounds, neighbors4, toIndex, type TilePos } from '../../shared/utils/grid'
import type { SimConfig } from '../engine/config'
import type { Structure, TileMap } from '../engine/types'
import { clearArea } from './terrain'

const ATTEMPTS = 500

export function contains({ pos, size }: Pick<Structure, 'pos' | 'size'>, tile: TilePos): boolean {
  return tile.x >= pos.x && tile.y >= pos.y && tile.x < pos.x + size && tile.y < pos.y + size
}

/** Where `sampleTile` draws from: a square of half-width `range` around `centre`. */
interface Area {
  centre: TilePos
  range: number
}

/**
 * Picks a random tile at least `edge` tiles from the border, inside `area` if
 * given. Returns the first candidate with a non-negative score, otherwise the
 * best one seen.
 */
function sampleTile(
  rng: RngState,
  map: TileMap,
  edge: number,
  score: (pos: TilePos) => number,
  area?: Area,
): TilePos {
  const low = (c: number) => Math.max(edge, area ? c - area.range : edge)
  const high = (c: number, size: number) =>
    Math.min(size - 1 - edge, area ? c + area.range : size - 1 - edge)
  const x0 = low(area?.centre.x ?? 0)
  const x1 = high(area?.centre.x ?? 0, map.width)
  const y0 = low(area?.centre.y ?? 0)
  const y1 = high(area?.centre.y ?? 0, map.height)
  let best: TilePos = { x: x0, y: y0 }
  let bestScore = -Infinity
  for (let i = 0; i < ATTEMPTS; i++) {
    const pos = { x: nextInt(rng, x0, x1), y: nextInt(rng, y0, y1) }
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

export interface Lake {
  centre: TilePos
  water: TilePos[]
}

/**
 * Digs irregular lakes with a walkable shore. The first `nearCount` lie within
 * reach of the shelter so that humans can find water in time (D-031); the
 * others are spread over the map.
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
        const d = distance(pos, shelter)
        return Math.min(
          d - minShelterDistance,
          near ? maxShelterDistance - d : Infinity,
          ...lakes.map((other) => distance(pos, other.centre) - minSpacing),
        )
      },
      near ? { centre: shelter, range: maxShelterDistance } : undefined,
    )
    lakes.push({ centre, water: digLake(rng, map, centre, radius) })
  }
  return lakes
}

/** Digs one irregular lake round `centre` and lays a walkable shore. Returns its water tiles. */
function digLake(rng: RngState, map: TileMap, centre: TilePos, radius: number): TilePos[] {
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
  return water
}

/** Walkable tiles next to the lake, in map order. */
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

/**
 * Clears food groves and returns the bush positions of each. The first
 * `nearCount` lie within reach of the shelter; the others are spread over the map.
 */
export function placeGroves(
  rng: RngState,
  map: TileMap,
  config: SimConfig,
  shelter: TilePos,
  lakes: TilePos[],
): TilePos[][] {
  const { count, nearCount, maxNearDistance, radius, minBushes, maxBushes } = config.groves
  const { minShelterDistance, minSpacing } = config.groves
  const minLakeDistance = config.lake.radius + radius + 2
  const centres: TilePos[] = []
  const groves: TilePos[][] = []
  for (let i = 0; i < count; i++) {
    const near = i < nearCount
    const centre = sampleTile(
      rng,
      map,
      radius + 1,
      (pos) => {
        const d = distance(pos, shelter)
        return Math.min(
          d - minShelterDistance,
          near ? maxNearDistance - d : Infinity,
          ...lakes.map((lake) => distance(pos, lake) - minLakeDistance),
          ...centres.map((other) => distance(pos, other) - minSpacing),
        )
      },
      near ? { centre: shelter, range: maxNearDistance } : undefined,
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

/**
 * Grass tiles within `reach` of the shelter centre that are outside the shelter, on the map and
 * free of bushes. Water, trees, rocks and bushes are skipped so a grown ring never spawns there.
 */
function spawnTiles(
  config: SimConfig,
  map: TileMap,
  shelter: TilePos,
  inner: number,
  reach: number,
  bushes: ReadonlySet<number>,
): TilePos[] {
  const tiles: TilePos[] = []
  for (let y = shelter.y - reach; y <= shelter.y + reach; y++) {
    for (let x = shelter.x - reach; x <= shelter.x + reach; x++) {
      if (x < 0 || y < 0 || x >= config.mapSize || y >= config.mapSize) continue
      if (distance({ x, y }, shelter) <= inner) continue
      const index = toIndex(map, { x, y })
      if (map.tiles[index] === 'grass' && !bushes.has(index)) tiles.push({ x, y })
    }
  }
  return tiles
}

/** Picks distinct spawn tiles in the cleared ring just outside the shelter. */
export function placeSpawns(
  rng: RngState,
  config: SimConfig,
  map: TileMap,
  shelter: TilePos,
  bushPositions: TilePos[],
): TilePos[] {
  const inner = Math.floor(config.shelterSize / 2)
  const bushes = new Set(bushPositions.map((pos) => toIndex(map, pos)))
  // The ring grows only when it holds too few tiles, so small groups spawn as before.
  let reach = inner + 2
  let free = spawnTiles(config, map, shelter, inner, reach, bushes)
  while (free.length < config.humanCount && reach < config.mapSize) {
    reach++
    free = spawnTiles(config, map, shelter, inner, reach, bushes)
  }
  const spawns: TilePos[] = []
  while (spawns.length < config.humanCount && free.length > 0) {
    spawns.push(...free.splice(nextInt(rng, 0, free.length - 1), 1))
  }
  return spawns
}
