import { nextInt, type RngState } from '../../shared/rng/rng'
import { distance, toIndex, wrapPos, type TilePos } from '../../shared/utils/grid'
import type { SimConfig } from '../engine/config'
import type { TileMap } from '../engine/types'
import { bushCanClear, clearRound } from './bushes'
import { sampleTile } from './sampleTile'
import { blockArea } from './sites'

/**
 * Clears food groves and returns the bush positions of each. The first
 * `nearCount` lie within reach of the shelter (or the map centre without one, T-030c); the
 * others are spread over the map. With `keepClear` (solid bushes, D-082) a bush goes only where
 * `bushCanClear`, never beside another bush and never on a tile in `keepClear`, and the trees
 * and rock round it are cleared; a grove may then hold fewer bushes than were drawn for it.
 *
 * @param rng Random stream, advanced by the centres, bush counts and bush tiles.
 * @param map The tile map; grove squares are cleared to grass, bush tiles are not stamped.
 * @param config The sim config, read for `groves` and `lake.radius`.
 * @param shelter The tile the distances are measured from.
 * @param lakes Lake centres.
 * @param keepClear Map indexes that take no bush; the set is copied, not changed.
 * @returns One list of bush positions per grove, in placement order.
 */
export function placeGroves(
  rng: RngState,
  map: TileMap,
  config: SimConfig,
  shelter: TilePos,
  lakes: TilePos[],
  keepClear?: ReadonlySet<number>,
): TilePos[][] {
  const { count, nearCount, radius, minBushes, maxBushes } = config.groves
  const centres: TilePos[] = []
  const groves: TilePos[][] = []
  const closed = keepClear && new Set(keepClear)
  for (let i = 0; i < count; i++) {
    const centre = groveCentre(rng, map, config, { shelter, lakes, centres, near: i < nearCount })
    centres.push(centre)

    const free = clearGrove(map, centre, radius)
    const bushes: TilePos[] = []
    const wanted = nextInt(rng, minBushes, maxBushes)
    if (closed) pickApart(rng, map, free, wanted, closed, bushes)
    else drawBushes(rng, free, wanted, bushes)
    groves.push(bushes)
  }
  return groves
}

/** What a new grove centre must keep its distance from. */
interface GroveSite {
  /** The shelter tile, or the map centre without one. */
  shelter: TilePos
  /** Lake centres. */
  lakes: TilePos[]
  /** Centres of the groves placed so far. */
  centres: TilePos[]
  /** True for a grove that must lie within reach of `shelter`. */
  near: boolean
}

/**
 * Draws the centre of the next grove: far enough from the shelter, the lakes and the other
 * groves, and for a near grove within `maxNearDistance` of the shelter.
 *
 * @param rng - The world random stream.
 * @param map - The tile map.
 * @param config - The sim config, read for `groves` and `lake.radius`.
 * @param site - What the centre must keep its distance from.
 * @returns The chosen centre tile.
 */
function groveCentre(rng: RngState, map: TileMap, config: SimConfig, site: GroveSite): TilePos {
  const { maxNearDistance, radius, minShelterDistance, minSpacing } = config.groves
  const { shelter, lakes, centres, near } = site
  const minLakeDistance = config.lake.radius + radius + 2
  return sampleTile(
    rng,
    map,
    radius + 1,
    (pos) => {
      const d = distance(map, pos, shelter)
      return Math.min(
        d - minShelterDistance,
        near ? maxNearDistance - d : Infinity,
        ...lakes.map((lake) => distance(map, pos, lake) - minLakeDistance),
        ...centres.map((other) => distance(map, pos, other) - minSpacing),
      )
    },
    near ? { centre: shelter, range: maxNearDistance } : undefined,
  )
}

/**
 * Turns every non-water tile in the square of half-width `radius` round `centre` to grass. Returns those tiles.
 *
 * @param map The tile map, on which the square of half-width `radius` is cleared.
 * @param centre Middle of the grove.
 * @param radius Tiles from the centre to each side of the square.
 * @returns The cleared tiles, row by row.
 */
function clearGrove(map: TileMap, centre: TilePos, radius: number): TilePos[] {
  const free: TilePos[] = []
  for (let y = centre.y - radius; y <= centre.y + radius; y++) {
    for (let x = centre.x - radius; x <= centre.x + radius; x++) {
      // Never null: on a map with edges a grove keeps `radius + 1` tiles from them.
      const tile = wrapPos(map, { x, y })!
      const index = toIndex(map, tile)
      if (map.tiles[index] === 'water') continue
      map.tiles[index] = 'grass'
      free.push(tile)
    }
  }
  return free
}

/**
 * Moves up to `wanted` tiles drawn from `free` into `bushes`.
 *
 * @param rng Random stream, advanced by one draw per bush.
 * @param free Candidate tiles; each drawn tile is removed from it.
 * @param wanted Length `bushes` should reach.
 * @param bushes List the drawn tiles are appended to.
 */
function drawBushes(rng: RngState, free: TilePos[], wanted: number, bushes: TilePos[]): void {
  while (bushes.length < wanted && free.length > 0) {
    bushes.push(...free.splice(nextInt(rng, 0, free.length - 1), 1))
  }
}

/**
 * Draws up to `wanted` solid bushes from `free` into `bushes` (D-082). Each closes its own tile
 * and the eight round it in `closed`, for this grove and the later ones.
 *
 * @param rng Random stream, advanced by one draw per bush.
 * @param map The tile map; the ring round each drawn bush is turned to grass.
 * @param free Candidate tiles, not changed.
 * @param wanted Length `bushes` should reach.
 * @param closed Map indexes that take no bush, added to here.
 * @param bushes List the drawn tiles are appended to.
 */
function pickApart(
  rng: RngState,
  map: TileMap,
  free: readonly TilePos[],
  wanted: number,
  closed: Set<number>,
  bushes: TilePos[],
): void {
  /**
   * Whether `pos` is not closed and a solid bush can be cleared there.
   * @param pos Candidate tile.
   * @returns True when a bush may go there.
   */
  const open = (pos: TilePos) => !closed.has(toIndex(map, pos)) && bushCanClear(map, pos)
  let left = free.filter(open)
  while (bushes.length < wanted && left.length > 0) {
    const bush = left[nextInt(rng, 0, left.length - 1)]!
    bushes.push(bush)
    clearRound(map, bush)
    blockArea(closed, map, { pos: bush, size: 1 }, 1)
    left = left.filter(open)
  }
}
