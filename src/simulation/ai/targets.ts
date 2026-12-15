/** Turns remembered places into activities. Nothing here reads the world. */
import { compareStrings } from '../../shared/utils/compare'
import { toIndex, type TilePos } from '../../shared/utils/grid'
import type { Activity } from '../human/activity'
import type { HeardFact, Place } from '../memory/memory'
import type { DecisionInput } from './decide'
import { effectiveConfidence } from '../memory/heard'
import { blockArea, buildSites } from '../world/structures'
import { besideWater, chooseExplorePath, isFrontier, type Lure } from './explore'
import { createSearchBuffers, findRoute, firstGoal, pathTo, searchMatching, type Search } from './search'

const mapSize = ({ config }: DecisionInput) => ({ width: config.mapSize, height: config.mapSize })

/**
 * While a decision runs, its routes over remembered grass share one complete search from
 * the human's tile instead of searching again for each goal. Memory and position do not
 * change during a decision, so the results are the same.
 */
let scope: { input: DecisionInput; search: Search | null } | null = null
// Its own arrays: other searches in the same decision must not overwrite it.
const scopeBuffers = createSearchBuffers()

/**
 * Runs `decide` with routes for `input` sharing one search. Not re-entrant: a nested scope
 * would overwrite the shared arrays of the outer one, so it throws.
 */
export function withSharedSearch<T>(input: DecisionInput, decide: () => T): T {
  if (scope) throw new Error('withSharedSearch is not re-entrant')
  scope = { input, search: null }
  try {
    return decide()
  } finally {
    scope = null
  }
}

/** The shared complete search for `input`, or null outside its decision. */
export function sharedSearch(input: DecisionInput): Search | null {
  if (scope?.input !== input) return null
  scope.search ??= searchMatching(
    mapSize(input),
    input.self.position,
    input.memory.tiles,
    'grass',
    scopeBuffers,
  )
  return scope.search
}

/** Shortest route over remembered grass to a goal tile index, starting with the current tile. */
function routeTo(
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
 */
export function route(
  input: DecisionInput,
  isGoal: (pos: TilePos) => boolean,
  within?: (pos: TilePos) => boolean,
): TilePos[] | null {
  const { width } = mapSize(input)
  const at = (index: number) => ({ x: index % width, y: Math.floor(index / width) })
  return routeTo(
    input,
    (index) => isGoal(at(index)),
    within && ((index) => within(at(index))),
  )
}

/**
 * Shortest route over remembered grass into a square area such as a shelter, starting with
 * the current tile. Same as `route` with `contains`, without a position per tile.
 */
export function areaRoute(
  input: DecisionInput,
  { pos, size }: { pos: TilePos; size: number },
): TilePos[] | null {
  const { width } = mapSize(input)
  return routeTo(input, (index) => {
    const x = index % width
    const y = (index - x) / width
    return x >= pos.x && y >= pos.y && x < pos.x + size && y < pos.y + size
  })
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
    target: path.at(-1)!,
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
  return routeTo(input, (index) => besideWater(size, input.memory.tiles, index))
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
  const path = routeTo(input, (index) => bushes.has(index))
  return path && { path, id: bushes.get(toIndex(size, path.at(-1)!))! }
}

export function believedToHaveWood(place: Place, { tick, config }: DecisionInput): boolean {
  if (place.kind !== 'tree') return false
  return place.lastKnownAmount! > 0 || tick - place.lastSeenTick >= config.woodRegrowTicks
}

/** The nearest reachable tree believed to have wood (T-030a). */
export function treeRoute(input: DecisionInput): { path: TilePos[]; id: string } | null {
  const size = mapSize(input)
  const trees = new Map<number, string>()
  for (const [id, place] of Object.entries(input.memory.places)) {
    if (believedToHaveWood(place, input)) trees.set(toIndex(size, place.pos), id)
  }
  if (trees.size === 0) return null
  const path = routeTo(input, (index) => trees.has(index))
  return path && { path, id: trees.get(toIndex(size, path.at(-1)!))! }
}

/**
 * Walks to the nearest known tree to gather wood, or null if none is known or the human
 * already carries all it can. Only building asks for it (T-030b, `buildPlan`).
 */
export function gatherWoodPlan(input: DecisionInput): Activity | null {
  if (input.self.inventory.wood >= input.config.actions.woodInventoryCapacity) return null
  const tree = treeRoute(input)
  return tree && begin(input, 'gather_wood', tree.path, tree.id)
}

export function knowsShelter({ memory }: DecisionInput): boolean {
  return Object.values(memory.places).some((place) => place.kind === 'shelter')
}

/** Remembered shelters in id order. */
function knownShelters({ memory }: DecisionInput): [string, Place][] {
  return Object.entries(memory.places)
    .filter(([, place]) => place.kind === 'shelter')
    .sort(([a], [b]) => compareStrings(a, b))
}

/** The human was turned away from this shelter not long ago, so it counts as full (T-030b). */
export function believedFull(place: Place, { tick, config }: DecisionInput): boolean {
  return place.fullSeenTick !== undefined && tick - place.fullSeenTick < config.ai.fullShelterRecheckTicks
}

/** Route into a remembered shelter, or null if it is unreachable or too far to walk tired. */
function shelterRoute(input: DecisionInput, place: Place): TilePos[] | null {
  const path = areaRoute(input, { pos: place.pos, size: place.size! })
  return path && path.length - 1 <= input.config.ai.maxShelterSteps ? path : null
}

/**
 * Into the nearest shelter near enough that is not believed full, otherwise on the spot.
 * Ties go to the smaller id.
 */
export function restPlan(input: DecisionInput): { path: TilePos[]; id: string | null } {
  let best: { path: TilePos[]; id: string } | null = null
  for (const [id, place] of knownShelters(input)) {
    if (believedFull(place, input)) continue
    const path = shelterRoute(input, place)
    if (path && (!best || path.length < best.path.length)) best = { path, id }
  }
  return best ?? { path: [input.self.position], id: null }
}

const centreOf = ({ pos, size }: Place): TilePos => {
  const half = Math.floor(size! / 2)
  return { x: pos.x + half, y: pos.y + half }
}

/**
 * The tiles to build beside, or null when the human does not want to build (T-030b): it is
 * tired and either knows no shelter at all (T-030c: it builds beside its birthplace, D-066) or knows
 * fewer than `maxShelters` shelters and every remembered shelter near enough to rest in turned
 * it away recently (it builds beside those). Only memory is read: the human cannot know how
 * full a shelter is until it tries to get in, nor whether a shelter exists that it never saw.
 */
export function buildAnchors(input: DecisionInput): TilePos[] | null {
  const { self, config } = input
  if (self.needs.energy >= config.ai.buildBelowEnergy) return null
  // A build failed not long ago: the human cannot tell why, so it waits before trying again.
  const failed = input.memory.buildFailedTick
  if (failed !== undefined && input.tick - failed < config.ai.buildRetryTicks) return null
  const shelters = knownShelters(input)
  // No shelter known (the start state without a starting shelter): the site is near the
  // birthplace, so the shelters of those born together end up together (D-066).
  if (shelters.length === 0) return [{ ...(input.memory.origin ?? self.position) }]
  // Cheap check first: with no shelter believed full there is always room or nothing near.
  if (shelters.length >= config.maxShelters || !shelters.some(([, place]) => believedFull(place, input))) {
    return null
  }
  const anchors: TilePos[] = []
  for (const [, place] of shelters) {
    if (!shelterRoute(input, place)) continue
    if (!believedFull(place, input)) return null
    anchors.push(centreOf(place))
  }
  return anchors.length > 0 ? anchors : null
}

/**
 * Gathers wood first if the human carries less than a shelter costs, otherwise walks to the
 * nearest free remembered site beside `anchors` and builds there. Null when neither works.
 */
export function buildPlan(input: DecisionInput, anchors: readonly TilePos[]): Activity | null {
  const { self, memory, config } = input
  if (self.inventory.wood < config.actions.buildWoodCost) return gatherWoodPlan(input)
  const size = mapSize(input)
  const blocked = new Set<number>()
  for (const place of Object.values(memory.places)) {
    if (place.kind === 'shelter') blockArea(blocked, size, { pos: place.pos, size: place.size! }, 1)
    else blocked.add(toIndex(size, place.pos))
  }
  const failed = memory.blockedSites ?? []
  // One complete search knows every reachable tile, so a site that cannot be reached is
  // skipped by a lookup. No cap on candidates: a cap would let unreachable sites hide
  // reachable ones. Inside a decision this is the shared search (T-030c).
  const search = sharedSearch(input) ?? searchMatching(size, self.position, memory.tiles, 'grass')
  const siteNear = (near: readonly TilePos[]) =>
    buildSites(size, {
      tiles: memory.tiles,
      blocked,
      anchors: near,
      size: config.shelterSize,
      radius: config.ai.buildSiteRadius,
    }).find(
      (pos) =>
        !failed.some((f) => f.x === pos.x && f.y === pos.y) &&
        areaReached(size.width, search, { pos, size: config.shelterSize }),
    )
  // A human that knows no shelter is anchored at its birthplace; with no site there that it
  // can use, it builds where it stands (D-066).
  const fromBirthplace = memory.origin !== undefined && !knowsShelter(input)
  const site = siteNear(anchors) ?? (fromBirthplace ? siteNear([self.position]) : undefined)
  if (!site) return null
  const path = areaRoute(input, { pos: site, size: config.shelterSize })
  return path && { ...begin(input, 'build', path), target: site }
}

/** Whether a complete search reached any tile of the square `area`. Same answer as a route to it. */
function areaReached(width: number, { steps }: Search, { pos, size }: { pos: TilePos; size: number }): boolean {
  for (let y = pos.y; y < pos.y + size; y++) {
    for (let x = pos.x; x < pos.x + size; x++) {
      if (steps[y * width + x]! >= 0) return true
    }
  }
  return false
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

/** The best heard fact of `kind` above `minConfidence`: most confident, then nearest, then key. */
function bestHeard(input: DecisionInput, kind: HeardFact['kind']): Lure | null {
  const { memory, tick, self, config } = input
  const knowledge = config.social.knowledge
  let best: Lure | null = null
  let bestDistance = 0
  for (const key of Object.keys(memory.heard).sort(compareStrings)) {
    const fact = memory.heard[key]!
    if (fact.kind !== kind) continue
    const confidence = effectiveConfidence(fact, tick, knowledge)
    if (confidence <= knowledge.minConfidence) continue
    const distance = Math.max(Math.abs(fact.pos.x - self.position.x), Math.abs(fact.pos.y - self.position.y))
    // Keys are sorted, so a tie keeps the smaller key.
    if (!best || confidence > best.confidence || (confidence === best.confidence && distance < bestDistance)) {
      best = { pos: fact.pos, confidence }
      bestDistance = distance
    }
  }
  return best
}

/**
 * At most one heard place that fills a need with no known source: water first, then food,
 * then shelter (V2). Hearsay only pulls Explore; the human must see the place itself.
 */
function lureFor(input: DecisionInput): Lure | null {
  if (!input.config.social.knowledge.enabled || Object.keys(input.memory.heard).length === 0) return null
  return (
    (waterRoute(input) ? null : bestHeard(input, 'water')) ??
    (bushRoute(input) ? null : bestHeard(input, 'food')) ??
    (knowsShelter(input) ? null : bestHeard(input, 'shelter'))
  )
}

export function explorePlan(input: DecisionInput): Activity | null {
  const { self, memory, config, rng } = input
  const size = mapSize(input)
  const path = chooseExplorePath(size, memory, self.position, self.personality, rng, config, {
    lure: lureFor(input),
    search: sharedSearch(input),
  })
  if (!path) return null
  const seeking = isFrontier(size, memory, path.at(-1)!)
  return begin(input, 'explore', path, null, seeking)
}
