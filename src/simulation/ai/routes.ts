/** Routes over remembered grass, and the tiles no work may be planned on. */
import { toIndex, toPos, type TilePos } from '../../shared/utils/grid'
import type { DecisionInput } from './decide'
import { hasExclusiveSpots, hasSolidShelters } from '../engine/config'
import { entryOf } from '../world/shelters'
import { findRoute, firstGoal, pathTo } from './search'
import { mapSize, sharedSearch } from './sharedSearch'

/** Tiles a human must not plan to work on (D-080, T-042 P5). */
export interface Avoid {
  /** Entry tiles of remembered solid shelters: never worked on. */
  entries: ReadonlySet<number>
  /** The entries, and the tiles where someone in view works now (`SeenHuman.busy`). */
  all: ReadonlySet<number>
}

const NOTHING: Avoid = { entries: new Set(), all: new Set() }
const avoidCache = new WeakMap<DecisionInput, Avoid>()

/**
 * Where not to plan work, from percepts and memory only. Both sets are empty while
 * `exclusiveSpots` is off, so every route is as before. The result is cached per `input`.
 * @param input - What the human knows and perceives this tick.
 * @returns The tiles to avoid.
 */
export function avoidTiles(input: DecisionInput): Avoid {
  if (!hasExclusiveSpots(input.config)) return NOTHING
  const cached = avoidCache.get(input)
  if (cached) return cached
  const size = mapSize(input)
  const entries = new Set<number>()
  if (hasSolidShelters(input.config)) {
    for (const place of Object.values(input.memory.places)) {
      if (place.kind !== 'shelter') continue
      const entry = entryOf(size, { pos: place.pos, size: place.size! })
      if (entry) entries.add(toIndex(size, entry))
    }
  }
  const all = new Set(entries)
  for (const seen of input.percepts.humans) {
    if (seen.busy) all.add(toIndex(size, seen.pos))
  }
  const avoid = { entries, all }
  avoidCache.set(input, avoid)
  return avoid
}

/**
 * A route to a goal not in `avoid.all`; failing that, to one not in `avoid.entries`. A need such
 * as thirst then still walks to a spot someone uses and waits beside it until it is free.
 * @param input - What the human knows and perceives this tick.
 * @param isGoal - Whether a tile index is a goal.
 * @returns The route, or null if no allowed goal can be reached.
 */
export function routeAvoiding(input: DecisionInput, isGoal: (index: number) => boolean): TilePos[] | null {
  const { entries, all } = avoidTiles(input)
  if (all.size === 0) return routeTo(input, isGoal)
  const free = routeTo(input, (index) => !all.has(index) && isGoal(index))
  if (free || all.size === entries.size) return free
  return routeTo(input, (index) => !entries.has(index) && isGoal(index))
}

/**
 * Shortest route over remembered grass to a goal tile index, starting with the current tile.
 * Uses the shared search of the decision when there is one and `within` is not given.
 * @param input - What the human knows and perceives this tick.
 * @param isGoal - Whether a tile index is a goal.
 * @param within - Limits the tiles the search may visit.
 * @returns The route, or null if no goal can be reached.
 */
export function routeTo(
  input: DecisionInput,
  isGoal: (index: number) => boolean,
  within?: (index: number) => boolean,
): TilePos[] | null {
  const { tiles } = input.memory
  const search = within ? null : sharedSearch(input)
  if (search) {
    const goal = firstGoal(search, isGoal)
    return goal < 0 ? null : pathTo(mapSize(input), search, goal)
  }
  return findRoute(
    mapSize(input),
    input.self.position,
    isGoal,
    within ? (index) => tiles[index] === 'grass' && within(index) : (index) => tiles[index] === 'grass',
  )
}

/**
 * Shortest route over remembered grass, starting with the current tile.
 * `within` optionally limits the tiles the search may visit.
 * @param input - What the human knows and perceives this tick.
 * @param isGoal - Whether a tile is a goal.
 * @param within - Whether the search may visit a tile.
 * @returns The route, or null if no goal can be reached.
 */
export function route(
  input: DecisionInput,
  isGoal: (pos: TilePos) => boolean,
  within?: (pos: TilePos) => boolean,
): TilePos[] | null {
  const size = mapSize(input)
  /**
   * The position of a tile index.
   * @param index - The tile index.
   * @returns Its position.
   */
  const at = (index: number) => toPos(size, index)
  return routeTo(
    input,
    (index) => isGoal(at(index)),
    within && ((index) => within(at(index))),
  )
}

/**
 * Shortest route over remembered grass into a square area such as a shelter, starting with
 * the current tile. Same as `route` with `contains`, without a position per tile.
 * @param input - What the human knows and perceives this tick.
 * @param area - The square's top-left tile and side length.
 * @param avoid - Tile indexes that are not goals.
 * @returns The route, or null if the area cannot be reached.
 */
export function areaRoute(
  input: DecisionInput,
  { pos, size }: { pos: TilePos; size: number },
  avoid?: ReadonlySet<number>,
): TilePos[] | null {
  const { width } = mapSize(input)
  return routeTo(input, (index) => {
    if (avoid?.has(index)) return false
    const x = index % width
    const y = (index - x) / width
    return x >= pos.x && y >= pos.y && x < pos.x + size && y < pos.y + size
  })
}

/**
 * Shortest route over remembered grass into a shelter (or a build site): to the tile outside
 * its door when shelters are solid (D-080), otherwise onto any of its tiles. Null when the
 * entry tile is off a map with hard edges or cannot be reached. Tiles in `avoid` are not goals.
 * @param input - What the human knows and perceives this tick.
 * @param area - The shelter's top-left tile and side length.
 * @param avoid - Tile indexes that are not goals.
 * @returns The route, or null.
 */
export function enterRoute(
  input: DecisionInput,
  area: { pos: TilePos; size: number },
  avoid?: ReadonlySet<number>,
): TilePos[] | null {
  if (!hasSolidShelters(input.config)) return areaRoute(input, area, avoid)
  const size = mapSize(input)
  const entry = entryOf(size, area)
  if (!entry) return null
  const goal = toIndex(size, entry)
  if (avoid?.has(goal)) return null
  // One known tile needs no scan of the shared search.
  const search = sharedSearch(input)
  if (search) return search.steps[goal]! < 0 ? null : pathTo(size, search, goal)
  return routeTo(input, (index) => index === goal)
}
