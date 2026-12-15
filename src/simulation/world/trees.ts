import { createRng, deriveSeed, nextInt, type RngState } from '../../shared/rng/rng'
import { distance, neighbors4, toIndex, type TilePos } from '../../shared/utils/grid'
import type { TileMap } from '../engine/types'

export interface TreePlacement {
  /** Trees in all. */
  count: number
  /** How many of them lie within `nearDistance` of `home`, if there is room. */
  nearCount: number
  nearDistance: number
  /** The starting shelter's centre, or the map centre without one (T-030c). */
  home: TilePos
}

/** Forest-edge grass and other grass, each in map order. */
interface Pools {
  edge: TilePos[]
  open: TilePos[]
}

/**
 * Picks tiles for wood trees (T-030a). Only grass that `reached` marks is used, and no tile
 * in `blocked` (shelter, spawn points, bushes). The first `nearCount` lie near home, the
 * rest anywhere; in both, forest-edge grass is taken before other grass. The map is not
 * changed.
 *
 * Trees use their own random stream, derived from the seed, so placing them draws nothing
 * from the layout or simulation streams and older seeds keep their worlds (T-030a).
 */
export function placeTrees(
  seed: number,
  map: TileMap,
  reached: readonly boolean[],
  blocked: ReadonlySet<number>,
  placement: TreePlacement,
): TilePos[] {
  const near: Pools = { edge: [], open: [] }
  const far: Pools = { edge: [], open: [] }
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const pos = { x, y }
      const index = toIndex(map, pos)
      if (!reached[index] || blocked.has(index) || map.tiles[index] !== 'grass') continue
      const pools = distance(pos, placement.home) <= placement.nearDistance ? near : far
      const atEdge = neighbors4(map, pos).some((next) => map.tiles[toIndex(map, next)] === 'tree')
      if (atEdge) pools.edge.push(pos)
      else pools.open.push(pos)
    }
  }
  const rng = createRng(deriveSeed(seed, 'trees'))
  const trees: TilePos[] = []
  take(rng, trees, Math.min(placement.nearCount, placement.count), [near.edge, near.open])
  take(rng, trees, placement.count, [[...near.edge, ...far.edge], [...near.open, ...far.open]])
  return trees
}

/** Moves random tiles from the pools, in order, into `out` until it holds `upTo`. */
function take(rng: RngState, out: TilePos[], upTo: number, pools: TilePos[][]): void {
  for (const pool of pools) {
    while (out.length < upTo && pool.length > 0) {
      out.push(...pool.splice(nextInt(rng, 0, pool.length - 1), 1))
    }
  }
}
