import { nextFloat, nextInt, type RngState } from '../../shared/rng/rng'
import {
  besideValue,
  distanceTo,
  toIndex,
  wrapAxis,
  type GridSize,
  type TilePos,
} from '../../shared/utils/grid'
import type { Tile, Traits } from '../engine/types'
import { homeArea, type Memory } from '../memory/memory'
import { pathTo, searchMatching, type Search } from './search'

const NOISE_STEPS = 3

/** A heard place that pulls Explore toward it (V2). It is never a route. */
export interface Lure {
  pos: TilePos
  /** Effective confidence, 0..1. */
  confidence: number
}
/** The least home pull while no water can be walked to: that of the most cautious human. */
const SEARCH_HOME_PULL = 1

/**
 * A remembered walkable tile next to one never seen.
 * @param size - The map's size.
 * @param memory - The human's memory of tiles.
 * @param pos - The tile checked.
 * @returns True if it is a frontier.
 */
export function isFrontier(size: GridSize, memory: Memory, pos: TilePos): boolean {
  return frontierAt(size, memory.tiles, toIndex(size, pos))
}

/**
 * How many never-seen tiles would come into view from tile `index`.
 * @param size - The map's size.
 * @param memory - The human's memory of tiles.
 * @param index - The tile index viewed from.
 * @param radius - The view radius.
 * @returns The number of never-seen tiles within the radius.
 */
function unseenAround(size: GridSize, memory: Memory, index: number, radius: number): number {
  const { width, height } = size
  const x = index % width
  const y = (index - x) / width
  // Only a view that reaches a joined edge needs folding; inside, both give the same count.
  const inside = x >= radius && y >= radius && x + radius < width && y + radius < height
  if (size.wrap && !inside) return unseenAroundWrapped(size, memory, index, radius)
  let unseen = 0
  for (let ny = Math.max(0, y - radius); ny <= Math.min(height - 1, y + radius); ny++) {
    const dy = ny - y
    for (let nx = Math.max(0, x - radius); nx <= Math.min(width - 1, x + radius); nx++) {
      const dx = nx - x
      if (dx * dx + dy * dy <= radius * radius && memory.tiles[ny * width + nx] === null) unseen++
    }
  }
  return unseen
}

/**
 * `unseenAround` where the view goes on across the joined edges (D-075).
 * @param size - The map's size.
 * @param memory - The human's memory of tiles.
 * @param index - The tile index viewed from.
 * @param radius - The view radius.
 * @returns The number of never-seen tiles within the radius.
 */
function unseenAroundWrapped(size: GridSize, memory: Memory, index: number, radius: number): number {
  const { width, height } = size
  const x = index % width
  const y = (index - x) / width
  let unseen = 0
  for (let dy = -radius; dy <= radius; dy++) {
    const row = wrapAxis(y + dy, height) * width
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= radius * radius && memory.tiles[row + wrapAxis(x + dx, width)] === null) unseen++
    }
  }
  return unseen
}

/**
 * `isFrontier` by tile index, without allocating.
 * @param size - The map's size.
 * @param tiles - The remembered tiles.
 * @param index - The tile index checked.
 * @returns True if it is a frontier.
 */
function frontierAt(size: GridSize, tiles: Memory['tiles'], index: number): boolean {
  return tiles[index] === 'grass' && besideValue(size, tiles, index, null)
}

/**
 * Whether tile `index` has a remembered `tile` directly beside it: water makes a drinking
 * spot (D-023), a tree a chopping spot (D-073).
 * @param size - The map's size.
 * @param tiles - The remembered tiles.
 * @param index - The tile index checked.
 * @param tile - The kind of neighbour looked for.
 * @returns True if such a neighbour is remembered.
 */
export function besideTile(size: GridSize, tiles: Memory['tiles'], index: number, tile: Tile): boolean {
  return besideValue(size, tiles, index, tile)
}

/**
 * Whether the search reached a remembered drinking spot.
 * @param size - The map's size.
 * @param tiles - The remembered tiles.
 * @param search - The search whose reached tiles are checked.
 * @returns True if any reached tile is beside water.
 */
function reachesWater(size: GridSize, tiles: Memory['tiles'], { order, reached }: Search): boolean {
  for (let i = 0; i < reached; i++) {
    if (besideTile(size, tiles, order[i]!, 'water')) return true
  }
  return false
}

/**
 * How many tiles a full view of `radius` covers.
 * @param radius - The view radius.
 * @returns The number of tiles within the radius.
 */
function viewArea(radius: number): number {
  let fullView = 0
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= radius * radius) fullView++
    }
  }
  return fullView
}

/**
 * The extra cost a `lure` adds to the frontier at (`x`, `y`); 0 without one.
 * @param size - The map's size.
 * @param lure - The heard place pulled toward, or null.
 * @param lurePerStep - The cost per unit of distance at full confidence.
 * @param x - The frontier's column.
 * @param y - The frontier's row.
 * @returns The added cost.
 */
function lurePull(size: GridSize, lure: Lure | null, lurePerStep: number, x: number, y: number): number {
  return lure ? lurePerStep * lure.confidence * distanceTo(size, lure.pos, x, y) : 0
}

/**
 * The cost per step away from home, and the farthest a frontier may be from home.
 * @param personality - The human's traits.
 * @param knowsWater - Whether a remembered drinking spot can be walked to.
 * @param roamRadius - The base home range.
 * @param homeRangePerCuriosity - How much the range grows with curiosity.
 * @returns The home pull, and the home range, infinite while no water is known.
 */
function homeLimits(
  personality: Traits,
  knowsWater: boolean,
  roamRadius: number,
  homeRangePerCuriosity: number,
): { homePull: number; homeRange: number } {
  const homePull = knowsWater
    ? personality.caution - personality.curiosity
    : Math.max(personality.caution - personality.curiosity, SEARCH_HOME_PULL)
  // The search for water is not limited, so the range applies only once water is known (D-047).
  const homeRange = knowsWater
    ? roamRadius + homeRangePerCuriosity * personality.curiosity ** 2 * (0.5 + personality.courage)
    : Infinity
  return { homePull, homeRange }
}

/**
 * The position of `homeArea`, or `from` with no home at all.
 * @param size - The map's size.
 * @param memory - The human's memory.
 * @param from - The human's tile.
 * @returns The position treated as home.
 */
function homeOf(size: GridSize, memory: Memory, from: TilePos): TilePos {
  return homeArea(memory, size, from)?.pos ?? from
}

/**
 * A random tile among `reachable` to roam to, or -1 if there is none.
 * @param rng - The random stream; one value is drawn unless `reachable` is empty.
 * @param reachable - The candidate tile indexes.
 * @returns The chosen tile index, or -1.
 */
function roamTarget(rng: RngState, reachable: number[]): number {
  return reachable.length > 0 ? reachable[nextInt(rng, 0, reachable.length - 1)]! : -1
}

/** The config values `chooseExplorePath` reads. */
interface ExploreConfig {
  visionRadius: number
  exploreGain: number
  ai: { roamRadius: number; homeRangePerCuriosity: number }
  social: { knowledge: { lurePerStep: number } }
}

/** Optional inputs to `chooseExplorePath`. */
export interface ExploreOptions {
  /** A heard place to lean toward. */
  lure?: Lure | null
  /** A complete search over remembered grass from `from`, if one was already made. */
  search?: Search | null
}

/**
 * Picks where to explore next, using only remembered tiles. Frontiers that are
 * close and would reveal much are preferred. Curious humans lean away from home and cautious ones stay near it. With nothing left to discover,
 * returns a random known tile near home to roam to. Once water is known, frontiers beyond
 * the human's home range are ignored: the range grows with curiosity (D-049).
 * A `lure` adds `lurePerStep * confidence * distance` to each frontier's cost, so frontiers
 * near the heard place win. The home range and the noise draws are unchanged.
 * @param size - The map's size as the human knows it.
 * @param memory - The human's memory of tiles and places.
 * @param from - The human's tile.
 * @param personality - The human's traits.
 * @param rng - The random stream the noise is drawn from.
 * @param config - The vision, explore and home range values used.
 * @param options - A lure to lean toward and a search already made from `from`.
 * @returns The path to the chosen tile, or null if no tile can be walked to.
 */
export function chooseExplorePath(
  size: GridSize,
  memory: Memory,
  from: TilePos,
  personality: Traits,
  rng: RngState,
  config: ExploreConfig,
  { lure = null, search: given = null }: ExploreOptions = {},
): TilePos[] | null {
  const { visionRadius, exploreGain } = config
  const { roamRadius, homeRangePerCuriosity } = config.ai
  const { tiles } = memory
  const search = given ?? searchMatching(size, from, tiles, 'grass')
  const { steps } = search
  const home = homeOf(size, memory, from)
  // Until water can be walked to, everyone searches near home first: on a large map a
  // human who heads straight out can miss the nearby lakes and run dry far from any (D-031).
  const knowsWater = reachesWater(size, tiles, search)
  const { homePull, homeRange } = homeLimits(personality, knowsWater, roamRadius, homeRangePerCuriosity)
  const { target: frontier, reachable } = bestFrontier({
    size,
    memory,
    steps,
    home,
    rng,
    homePull,
    homeRange,
    roamRadius,
    lure,
    lurePerStep: config.social.knowledge.lurePerStep,
    exploreGain,
    visionRadius,
  })
  const target = frontier < 0 ? roamTarget(rng, reachable) : frontier
  return target < 0 ? null : pathTo(size, search, target)
}

/** What `bestFrontier` reads: the remembered map, home, the human's limits and the lure. */
interface FrontierScan {
  size: GridSize
  memory: Memory
  /** Steps from the human over remembered grass, as in a complete search. */
  steps: Search['steps']
  home: TilePos
  rng: RngState
  homePull: number
  homeRange: number
  roamRadius: number
  lure: Lure | null
  lurePerStep: number
  exploreGain: number
  visionRadius: number
}

/**
 * The cheapest frontier within the home range, or -1 if there is none, and then every walked tile
 * within `roamRadius` of home. Tiles are visited in map order, so the noise is drawn in a fixed order.
 * @param scan - The remembered map, home, limits and lure to weigh frontiers with.
 * @returns The frontier tile index or -1, and the tiles to roam to.
 */
function bestFrontier(scan: FrontierScan): { target: number; reachable: number[] } {
  const { size, memory, steps, home, rng, homePull, homeRange, roamRadius } = scan
  const { lure, lurePerStep, exploreGain, visionRadius } = scan
  const { tiles } = memory
  const fullView = viewArea(visionRadius)
  let target = -1
  let best = Infinity
  for (let index = 0; index < steps.length; index++) {
    const walked = steps[index]!
    if (walked <= 0) continue
    if (!frontierAt(size, tiles, index)) continue
    const x = index % size.width
    const y = (index - x) / size.width
    const away = distanceTo(size, home, x, y)
    if (away > homeRange) continue
    const pull = lurePull(size, lure, lurePerStep, x, y)
    const known = walked + homePull * away + pull + nextFloat(rng) * NOISE_STEPS
    // Counting unseen tiles is the slow part: skip it if even a full view could not win.
    if (known - exploreGain * fullView >= best) continue
    const cost = known - exploreGain * unseenAround(size, memory, index, visionRadius)
    if (cost < best) {
      best = cost
      target = index
    }
  }
  // The roam list is read only without a frontier, so it is built only then.
  const reachable = target < 0 ? roamCandidates(size, steps, home, roamRadius) : []
  return { target, reachable }
}

/**
 * Every walked tile within `roamRadius` of home, in map order.
 * @param size - The map's size.
 * @param steps - Steps from the human, as in a complete search.
 * @param home - The position treated as home.
 * @param roamRadius - The farthest a tile may be from home.
 * @returns The tile indexes.
 */
function roamCandidates(size: GridSize, steps: Search['steps'], home: TilePos, roamRadius: number): number[] {
  const reachable: number[] = []
  for (let index = 0; index < steps.length; index++) {
    if (steps[index]! <= 0) continue
    const x = index % size.width
    if (distanceTo(size, home, x, (index - x) / size.width) <= roamRadius) reachable.push(index)
  }
  return reachable
}
