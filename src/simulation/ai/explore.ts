import { nextFloat, nextInt, type RngState } from '../../shared/rng/rng'
import { compareStrings } from '../../shared/utils/compare'
import { distance, neighbors4, toIndex, type GridSize, type TilePos } from '../../shared/utils/grid'
import type { Traits } from '../engine/types'
import type { Memory, Place } from '../memory/memory'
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

/** A remembered walkable tile next to one never seen. */
export function isFrontier(size: GridSize, memory: Memory, pos: TilePos): boolean {
  return (
    memory.tiles[toIndex(size, pos)] === 'grass' &&
    neighbors4(size, pos).some((next) => memory.tiles[toIndex(size, next)] === null)
  )
}

/** How many never-seen tiles would come into view from tile `index`. */
function unseenAround(size: GridSize, memory: Memory, index: number, radius: number): number {
  const { width, height } = size
  const x = index % width
  const y = (index - x) / width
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

/** `isFrontier` by tile index, without allocating. */
function frontierAt({ width, height }: GridSize, tiles: Memory['tiles'], index: number): boolean {
  if (tiles[index] !== 'grass') return false
  const x = index % width
  return (
    (index >= width && tiles[index - width] === null) ||
    (x < width - 1 && tiles[index + 1] === null) ||
    (index < width * (height - 1) && tiles[index + width] === null) ||
    (x > 0 && tiles[index - 1] === null)
  )
}

/** Whether tile `index` has remembered water directly beside it: a drinking spot (D-023). */
export function besideWater({ width, height }: GridSize, tiles: Memory['tiles'], index: number) {
  const x = index % width
  return (
    (index >= width && tiles[index - width] === 'water') ||
    (x < width - 1 && tiles[index + 1] === 'water') ||
    (index < width * (height - 1) && tiles[index + width] === 'water') ||
    (x > 0 && tiles[index - 1] === 'water')
  )
}

/** Whether the search reached a remembered drinking spot. */
function reachesWater(size: GridSize, tiles: Memory['tiles'], { order, reached }: Search): boolean {
  for (let i = 0; i < reached; i++) {
    if (besideWater(size, tiles, order[i]!)) return true
  }
  return false
}

/** How many tiles a full view of `radius` covers. */
function viewArea(radius: number): number {
  let fullView = 0
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= radius * radius) fullView++
    }
  }
  return fullView
}

/** The extra cost a `lure` adds to the frontier at (`x`, `y`); 0 without one. */
function lurePull(lure: Lure | null, lurePerStep: number, x: number, y: number): number {
  return lure
    ? lurePerStep * lure.confidence * Math.max(Math.abs(lure.pos.x - x), Math.abs(lure.pos.y - y))
    : 0
}

/** The cost per step away from home, and the farthest a frontier may be from home. */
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
    ? roamRadius + homeRangePerCuriosity * personality.curiosity ** 2
    : Infinity
  return { homePull, homeRange }
}

/** Centre tile of a remembered shelter. */
export function shelterCentre({ pos, size }: Place): TilePos {
  const half = Math.floor((size ?? 1) / 2)
  return { x: pos.x + half, y: pos.y + half }
}

/**
 * The human's home: the remembered shelter whose centre is nearest to `from`, ties to the
 * smaller id, or null if no shelter is known. The choice does not depend on the order in which
 * shelters were learned (T-030c). With one shelter known it is that shelter, as before.
 */
export function homeShelter(memory: Memory, from: TilePos): Place | null {
  let best: { id: string; place: Place; d: number } | null = null
  for (const [id, place] of Object.entries(memory.places)) {
    if (place.kind !== 'shelter') continue
    const d = distance(from, shelterCentre(place))
    if (!best || d < best.d || (d === best.d && compareStrings(id, best.id) < 0)) best = { id, place, d }
  }
  return best?.place ?? null
}

/** The home shelter's position, or `from` if no shelter is known (the start state without one). */
function homeOf(memory: Memory, from: TilePos): TilePos {
  return homeShelter(memory, from)?.pos ?? from
}

/** A random tile among `reachable` to roam to, or -1 if there is none. */
function roamTarget(rng: RngState, reachable: number[]): number {
  return reachable.length > 0 ? reachable[nextInt(rng, 0, reachable.length - 1)]! : -1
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
 */
export function chooseExplorePath(
  size: GridSize,
  memory: Memory,
  from: TilePos,
  personality: Traits,
  rng: RngState,
  {
    visionRadius,
    exploreGain,
    ai: { roamRadius, homeRangePerCuriosity },
    social: {
      knowledge: { lurePerStep },
    },
  }: {
    visionRadius: number
    exploreGain: number
    ai: { roamRadius: number; homeRangePerCuriosity: number }
    social: { knowledge: { lurePerStep: number } }
  },
  { lure = null, search: given = null }: ExploreOptions = {},
): TilePos[] | null {
  const { tiles } = memory
  const search = given ?? searchMatching(size, from, tiles, 'grass')
  const { steps } = search
  const home = homeOf(memory, from)
  // Until water can be walked to, everyone searches near home first: on a large map a
  // human who heads straight out can miss the nearby lakes and run dry far from any (D-031).
  const knowsWater = reachesWater(size, tiles, search)
  const { homePull, homeRange } = homeLimits(
    personality,
    knowsWater,
    roamRadius,
    homeRangePerCuriosity,
  )

  const fullView = viewArea(visionRadius)

  // Tiles are visited in map order, so the noise is drawn in a fixed order.
  let target = -1
  let best = Infinity
  const reachable: number[] = []
  for (let index = 0; index < steps.length; index++) {
    const walked = steps[index]!
    if (walked <= 0) continue
    const x = index % size.width
    const away = Math.max(Math.abs(home.x - x), Math.abs(home.y - (index - x) / size.width))
    if (away <= roamRadius) reachable.push(index)
    if (away > homeRange || !frontierAt(size, tiles, index)) continue
    const y = (index - x) / size.width
    const pull = lurePull(lure, lurePerStep, x, y)
    const known = walked + homePull * away + pull + nextFloat(rng) * NOISE_STEPS
    // Counting unseen tiles is the slow part: skip it if even a full view could not win.
    if (known - exploreGain * fullView >= best) continue
    const cost = known - exploreGain * unseenAround(size, memory, index, visionRadius)
    if (cost < best) {
      best = cost
      target = index
    }
  }
  if (target < 0) target = roamTarget(rng, reachable)
  return target < 0 ? null : pathTo(size, search, target)
}
