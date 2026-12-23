import { nextInt, type RngState } from '../../shared/rng/rng'
import { distance, distanceSquared, toIndex, wrapPos, type TilePos } from '../../shared/utils/grid'
import type { SimConfig } from '../engine/config'
import type { TileMap } from '../engine/types'

/**
 * Grass tiles within `reach` of the shelter centre that are outside the shelter, on the map and
 * free of bushes. Water, trees, rocks and bushes are skipped so a grown ring never spawns there.
 *
 * @param map The tile map, not changed.
 * @param shelter Centre of the shelter.
 * @param inner Chebyshev distance from the centre that is left out.
 * @param reach Tiles from the centre to each side of the square searched.
 * @param bushes Map indexes of bushes.
 * @returns The tiles, row by row.
 */
function spawnTiles(
  map: TileMap,
  shelter: TilePos,
  inner: number,
  reach: number,
  bushes: ReadonlySet<number>,
): TilePos[] {
  const tiles: TilePos[] = []
  // A ring wider than a joined map (D-075) meets itself; each tile counts once.
  const seen = new Set<number>()
  for (let y = shelter.y - reach; y <= shelter.y + reach; y++) {
    for (let x = shelter.x - reach; x <= shelter.x + reach; x++) {
      const tile = wrapPos(map, { x, y })
      if (!tile || distance(map, tile, shelter) <= inner) continue
      const index = toIndex(map, tile)
      if (map.tiles[index] !== 'grass' || bushes.has(index) || seen.has(index)) continue
      seen.add(index)
      tiles.push(tile)
    }
  }
  return tiles
}

/**
 * Picks `count` distinct spawn tiles together at a random place on the map (D-065): grass that
 * `reached` marks (the one region that holds the water and food, see `ensureReachable`) and
 * that is not in `blocked`. The first tile is drawn from the whole map; the others lie within
 * `radius` of it, and the circle grows only while it holds too few tiles. Candidates are taken
 * in map order and drawn from `rng`, so the same seed always gives the same tiles in the same
 * order. Returns fewer if too few fit on the map.
 *
 * @param rng Random stream, advanced by one draw per spawn returned.
 * @param map The tile map, not changed.
 * @param reached Flags by tile index of the region the spawns must lie in.
 * @param blocked Map indexes that take no spawn.
 * @param count Number of spawns wanted.
 * @param radius First circle tried round the first spawn.
 * @returns The spawn tiles.
 */
export function placeSpawnCluster(
  rng: RngState,
  map: TileMap,
  reached: readonly boolean[],
  blocked: ReadonlySet<number>,
  { count, radius }: { count: number; radius: number },
): TilePos[] {
  const free: TilePos[] = []
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const index = toIndex(map, { x, y })
      if (reached[index] && map.tiles[index] === 'grass' && !blocked.has(index)) free.push({ x, y })
    }
  }
  if (count <= 0 || free.length === 0) return []
  const [first] = free.splice(nextInt(rng, 0, free.length - 1), 1)
  const spawns = [first!]
  const wanted = Math.min(count - 1, free.length)
  // A circle, as vision is in `perceive`.
  /**
   * The free tiles no farther than `reach` from the first spawn, in a straight line.
   * @param reach Radius of the circle.
   * @returns A new list of those tiles.
   */
  const within = (reach: number) => free.filter((pos) => distanceSquared(map, pos, first!) <= reach * reach)
  let reach = radius
  let near = within(reach)
  while (near.length < wanted) {
    reach++
    near = within(reach)
  }
  while (spawns.length < count && near.length > 0) {
    spawns.push(...near.splice(nextInt(rng, 0, near.length - 1), 1))
  }
  return spawns
}

/**
 * Picks distinct spawn tiles in the cleared ring just outside the shelter.
 *
 * @param rng Random stream, advanced by one draw per spawn returned.
 * @param config The sim config, read for `shelterSize`, `humanCount` and `mapSize`.
 * @param map The tile map, not changed.
 * @param shelter Centre of the shelter.
 * @param bushPositions Bush tiles, which take no spawn.
 * @returns Up to `humanCount` tiles; fewer if the widest ring tried holds fewer.
 */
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
  let free = spawnTiles(map, shelter, inner, reach, bushes)
  while (free.length < config.humanCount && reach < config.mapSize) {
    reach++
    free = spawnTiles(map, shelter, inner, reach, bushes)
  }
  const spawns: TilePos[] = []
  while (spawns.length < config.humanCount && free.length > 0) {
    spawns.push(...free.splice(nextInt(rng, 0, free.length - 1), 1))
  }
  return spawns
}
