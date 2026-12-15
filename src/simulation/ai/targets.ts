/** Turns remembered places into activities. Nothing here reads the world. */
import { findPath, neighbors4, toIndex, type TilePos } from '../../shared/utils/grid'
import type { Activity } from '../human/activity'
import type { Place } from '../memory/memory'
import { contains } from '../world/structures'
import type { DecisionInput } from './decide'
import { chooseExplorePath, isFrontier } from './explore'

const mapSize = ({ config }: DecisionInput) => ({ width: config.mapSize, height: config.mapSize })

/**
 * Shortest route over remembered grass, starting with the current tile.
 * `within` optionally limits the tiles the search may visit.
 */
export function route(
  input: DecisionInput,
  isGoal: (pos: TilePos) => boolean,
  within: (pos: TilePos) => boolean = () => true,
): TilePos[] | null {
  const size = mapSize(input)
  return findPath(
    size,
    input.self.position,
    isGoal,
    (pos) => input.memory.tiles[toIndex(size, pos)] === 'grass' && within(pos),
  )
}

export function begin(
  { self, tick }: DecisionInput,
  kind: Activity['kind'],
  path: TilePos[],
  targetId: string | null = null,
  seeking = false,
): Activity {
  return {
    kind,
    target: path[path.length - 1]!,
    targetId,
    seeking,
    path: path.slice(1),
    moveProgress: self.activity.moveProgress,
    workTicks: 0,
    reason: 'utility',
    startedTick: tick,
  }
}

/** A drinking spot is remembered grass next to remembered water (D-023). */
export function waterRoute(input: DecisionInput): TilePos[] | null {
  const size = mapSize(input)
  return route(input, (pos) =>
    neighbors4(size, pos).some((p) => input.memory.tiles[toIndex(size, p)] === 'water'),
  )
}

export function believedToHaveFood(place: Place, { tick, config }: DecisionInput): boolean {
  if (place.kind !== 'food') return false
  return place.lastKnownAmount! > 0 || tick - place.lastSeenTick >= config.ai.emptyBushRecheckTicks
}

/** The nearest reachable bush believed to have food. */
export function bushRoute(input: DecisionInput): { path: TilePos[]; id: string } | null {
  const size = mapSize(input)
  const bushes = new Map<number, string>()
  for (const [id, place] of Object.entries(input.memory.places)) {
    if (believedToHaveFood(place, input)) bushes.set(toIndex(size, place.pos), id)
  }
  if (bushes.size === 0) return null
  const path = route(input, (pos) => bushes.has(toIndex(size, pos)))
  return path && { path, id: bushes.get(toIndex(size, path[path.length - 1]!))! }
}

export function knowsShelter({ memory }: DecisionInput): boolean {
  return Object.values(memory.places).some((place) => place.kind === 'shelter')
}

/** Into the shelter if it is near enough, otherwise on the spot. */
export function restPlan(input: DecisionInput): { path: TilePos[]; id: string | null } {
  for (const [id, place] of Object.entries(input.memory.places)) {
    if (place.kind !== 'shelter') continue
    const shelter = { pos: place.pos, size: place.size! }
    const path = route(input, (pos) => contains(shelter, pos))
    if (path && path.length - 1 <= input.config.ai.maxShelterSteps) return { path, id }
  }
  return { path: [input.self.position], id: null }
}

/** True while the current explore trip is still worth finishing. */
export function stillExploring(input: DecisionInput): boolean {
  const { activity } = input.self
  // No time limit: re-picking a far target every so often makes humans dither.
  return (
    activity.kind === 'explore' &&
    activity.path.length > 0 &&
    // A roam has no frontier to lose; a frontier trip ends once it is seen.
    (isFrontier(mapSize(input), input.memory, activity.target!) || !activity.seeking)
  )
}

export function explorePlan(input: DecisionInput): Activity | null {
  const { self, memory, config, rng } = input
  const size = mapSize(input)
  const path = chooseExplorePath(size, memory, self.position, self.personality, rng, config)
  if (!path) return null
  const seeking = isFrontier(size, memory, path[path.length - 1]!)
  return begin(input, 'explore', path, null, seeking)
}
