/** Turns remembered places into activities. Nothing here reads the world. */
import { isAlarmed } from '../../shared/utils/alarm'
import { compareStrings } from '../../shared/utils/compare'
import { distance, neighbors4, toIndex, toPos, type GridSize, type TilePos } from '../../shared/utils/grid'
import type { Activity } from '../human/activity'
import type { HeardFact, Memory, Place } from '../memory/memory'
import type { DecisionInput } from './decide'
import { effectiveConfidence } from '../memory/heard'
import { buildsWithoutReachableShelter, hasExclusiveSpots, hasSolidBushes, hasSolidShelters } from '../engine/config'
import { entryOf, ringFits } from '../world/shelters'
import { blockArea, buildSites } from '../world/structures'
import { besideTile, chooseExplorePath, isFrontier, type Lure } from './explore'
import { createSearchBuffers, findRoute, firstGoal, pathTo, searchMatching, type Search } from './search'

/**
 * The map's size as the human knows it: memory is indexed like the map, edges joined or not (D-075).
 * @param input - What the human knows and perceives this tick.
 * @returns The map's width, height and wrap setting.
 */
export const mapSize = ({ config }: DecisionInput): GridSize => ({
  width: config.mapSize,
  height: config.mapSize,
  wrap: config.wrap,
})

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
 * @param input - The decision input whose routes share a search.
 * @param decide - The decision to run.
 * @returns What `decide` returns.
 * @throws Error if called while another scope is running.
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

/**
 * The shared complete search for `input`, or null outside its decision. It is made on first use.
 * @param input - What the human knows and perceives this tick.
 * @returns The search over remembered grass, or null.
 */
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
function routeAvoiding(input: DecisionInput, isGoal: (index: number) => boolean): TilePos[] | null {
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
  return routeTo(input, (index) => index === goal)
}

/**
 * Creates a new utility activity that follows `path`, keeping the current move progress.
 * @param input - What the human knows and perceives this tick.
 * @param kind - The kind of activity.
 * @param path - The route, starting with the current tile; its last tile is the target.
 * @param targetId - The id of what is acted on, or null.
 * @param seeking - Whether the trip is after something, e.g. an explore toward a frontier.
 * @returns The activity, with the current tile dropped from its path.
 */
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

/**
 * A drinking spot is remembered grass next to remembered water (D-023).
 * @param input - What the human knows and perceives this tick.
 * @returns The route to a drinking spot, or null if none can be reached.
 */
export function waterRoute(input: DecisionInput): TilePos[] | null {
  const size = mapSize(input)
  return routeAvoiding(input, (index) => besideTile(size, input.memory.tiles, index, 'water'))
}

/**
 * Whether a place is a food place last seen with food, or seen empty at least
 * `ai.emptyBushRecheckTicks` ago.
 * @param place - The remembered place.
 * @param input - What the human knows and perceives this tick.
 * @returns True if it is worth walking to for food.
 */
export function believedToHaveFood(place: Place, { tick, config }: DecisionInput): boolean {
  if (place.kind !== 'food') return false
  return place.lastKnownAmount! > 0 || tick - place.lastSeenTick >= config.ai.emptyBushRecheckTicks
}

/**
 * The nearest reachable bush believed to have food: a route onto it, or with solid bushes
 * (D-082) to a tile beside it.
 * @param input - What the human knows and perceives this tick.
 * @returns The route and the bush's place id, or null.
 */
export function bushRoute(input: DecisionInput): { path: TilePos[]; id: string } | null {
  const size = mapSize(input)
  const bushes = new Map<number, string>()
  for (const [id, place] of Object.entries(input.memory.places)) {
    if (believedToHaveFood(place, input)) bushes.set(toIndex(size, place.pos), id)
  }
  if (bushes.size === 0) return null
  if (hasSolidBushes(input.config)) return besideBushRoute(input, bushes)
  const path = routeAvoiding(input, (index) => bushes.has(index))
  return path && { path, id: bushes.get(toIndex(size, path.at(-1)!))! }
}

/**
 * Solid bushes (D-082): a route to the nearest tile directly beside a bush in `bushes` (tile index
 * to place id), never onto a bush. One gatherer per bush (D-080): a bush that a human in view is
 * gathering is a goal only when no free one can be reached, so a hungry human still walks to it
 * and waits beside it until it is free.
 * @param input - What the human knows and perceives this tick.
 * @param bushes - Place ids of the bushes by tile index.
 * @returns The route and the bush's place id, or null.
 */
function besideBushRoute(
  input: DecisionInput,
  bushes: ReadonlyMap<number, string>,
): { path: TilePos[]; id: string } | null {
  const taken = takenBushes(input)
  const free = besideBushes(input, bushes, (id) => !taken.has(id))
  const path = routeAvoiding(input, (index) => free.has(index))
  if (path || taken.size === 0) return path && { path, id: free.get(toIndex(mapSize(input), path.at(-1)!))! }
  const any = besideBushes(input, bushes, () => true)
  const wait = routeAvoiding(input, (index) => any.has(index))
  return wait && { path: wait, id: any.get(toIndex(mapSize(input), wait.at(-1)!))! }
}

/**
 * Tiles beside a bush in `bushes` whose id passes `keep`, mapped to that bush. A tile beside two
 * bushes goes to the smaller id. A tile remembered as a bush's own tile is never a goal, even
 * when memory there still shows grass.
 * @param input - What the human knows and perceives this tick.
 * @param bushes - Place ids of the bushes by tile index.
 * @param keep - Whether a bush id is included.
 * @returns Bush ids by the index of the tile beside them.
 */
function besideBushes(
  input: DecisionInput,
  bushes: ReadonlyMap<number, string>,
  keep: (id: string) => boolean,
): Map<number, string> {
  const size = mapSize(input)
  const beside = new Map<number, string>()
  for (const [index, id] of bushes) {
    if (!keep(id)) continue
    for (const next of neighbors4(size, toPos(size, index))) {
      const at = toIndex(size, next)
      const known = beside.get(at)
      if (!bushes.has(at) && (known === undefined || compareStrings(id, known) < 0)) beside.set(at, id)
    }
  }
  return beside
}

/**
 * Ids of bushes that a human in view is gathering now (`SeenHuman.busy`); empty unless `exclusiveSpots`.
 * @param input - What the human knows and perceives this tick.
 * @returns The taken bush ids.
 */
function takenBushes({ config, percepts }: DecisionInput): Set<string> {
  const taken = new Set<string>()
  if (!hasExclusiveSpots(config)) return taken
  for (const seen of percepts.humans) {
    if (seen.busy && seen.activity === 'gather' && seen.targetId !== null) taken.add(seen.targetId)
  }
  return taken
}

/**
 * A chopping spot is remembered grass next to a remembered `tree` tile (D-073). A tree that was
 * felled out of sight is still remembered as a tree until the human sees the grass.
 * @param input - What the human knows and perceives this tick.
 * @returns The route to a chopping spot not in use, or null.
 */
export function treeRoute(input: DecisionInput): TilePos[] | null {
  const size = mapSize(input)
  const { all } = avoidTiles(input)
  return routeTo(input, (index) => !all.has(index) && besideTile(size, input.memory.tiles, index, 'tree'))
}

/**
 * Walks to the nearest chopping spot to gather wood, or null if no tree is known or the human
 * already carries all it can. Only building asks for it (T-030b, `buildPlan`). There is no
 * target id: the tree chopped is picked on arrival (D-073).
 * @param input - What the human knows and perceives this tick.
 * @returns The gather wood activity, or null.
 */
export function gatherWoodPlan(input: DecisionInput): Activity | null {
  if (input.self.inventory.wood >= input.config.actions.woodInventoryCapacity) return null
  const path = treeRoute(input)
  return path && begin(input, 'gather_wood', path)
}

/**
 * Whether the human remembers any shelter, barred or not.
 * @param input - What the human knows and perceives this tick.
 * @returns True if a shelter is remembered.
 */
export function knowsShelter({ memory }: DecisionInput): boolean {
  return Object.values(memory.places).some((place) => place.kind === 'shelter')
}

/**
 * The shelter's owner and kin bar this human (`config.shelterAccess`); false when the feature is off.
 * @param input - What the human knows and perceives this tick.
 * @param shelterId - The shelter's id.
 * @returns True if the human may not rest in it.
 */
export function isBarred(input: DecisionInput, shelterId: string): boolean {
  return input.barredShelters?.has(shelterId) === true
}

/**
 * Knows a shelter it may rest in. The same as `knowsShelter` when nothing is barred.
 * @param input - What the human knows and perceives this tick.
 * @returns True if such a shelter is remembered.
 */
export function knowsUsableShelter(input: DecisionInput): boolean {
  return knownShelters(input).some(([id]) => !isBarred(input, id))
}

/**
 * Remembered shelters in id order.
 * @param input - What the human knows and perceives this tick.
 * @returns Pairs of id and place.
 */
export function knownShelters({ memory }: DecisionInput): [string, Place][] {
  return Object.entries(memory.places)
    .filter(([, place]) => place.kind === 'shelter')
    .sort(([a], [b]) => compareStrings(a, b))
}

/**
 * The human was turned away from this shelter not long ago, so it counts as full (T-030b).
 * @param place - The remembered shelter.
 * @param input - What the human knows and perceives this tick.
 * @returns True while it is still believed full.
 */
export function believedFull(place: Place, { tick, config }: DecisionInput): boolean {
  return place.fullSeenTick !== undefined && tick - place.fullSeenTick < config.ai.fullShelterRecheckTicks
}

/**
 * Whether a wolf bit the human less than `wolves.alarmTicks` ago (T-043 C4). An alarmed human
 * walks further to a shelter and builds one when none is in reach. Read from
 * `life.lastAttackedTick`, which the cap on experiences cannot push out.
 * @param input - What the human knows and perceives this tick.
 * @returns True while alarmed.
 */
export function alarmed({ attackedTick, tick, config }: DecisionInput): boolean {
  return isAlarmed(attackedTick, tick, config.wolves?.alarmTicks)
}

/**
 * `steps`, times `alarmShelterStepsFactor` when the human is alarmed.
 * @param input - What the human knows and perceives this tick.
 * @param steps - The walk limit when calm.
 * @returns The walk limit that applies now.
 */
function alarmedSteps(input: DecisionInput, steps: number): number {
  return alarmed(input) ? steps * input.config.wolves!.alarmShelterStepsFactor : steps
}

/**
 * Most steps the human walks to a shelter it wants to build beside or ask: `maxShelterSteps`, wider when alarmed.
 * @param input - What the human knows and perceives this tick.
 * @returns The step limit.
 */
function shelterSteps(input: DecisionInput): number {
  return alarmedSteps(input, input.config.ai.maxShelterSteps)
}

/**
 * Most steps the human walks to rest in a shelter: `restShelterSteps` when set, else `maxShelterSteps`,
 * wider when alarmed.
 * @param input - What the human knows and perceives this tick.
 * @returns The step limit.
 */
function restSteps(input: DecisionInput): number {
  return alarmedSteps(input, input.config.ai.restShelterSteps ?? input.config.ai.maxShelterSteps)
}

/**
 * Route into a remembered shelter, or null if it is unreachable or too far to walk tired. `steps`
 * is the longest walk allowed, `maxShelterSteps` (wider when alarmed) when not given.
 * @param input - What the human knows and perceives this tick.
 * @param place - The remembered shelter.
 * @param steps - The longest walk allowed.
 * @returns The route, or null.
 */
export function shelterRoute(input: DecisionInput, place: Place, steps: number = shelterSteps(input)): TilePos[] | null {
  const path = enterRoute(input, { pos: place.pos, size: place.size! })
  return path && path.length - 1 <= steps ? path : null
}

/**
 * Into the nearest shelter near enough that is not believed full or barred, otherwise on the spot.
 * Ties go to the smaller id.
 * @param input - What the human knows and perceives this tick.
 * @returns The route and shelter id; the current tile and a null id to rest on the spot.
 */
export function restPlan(input: DecisionInput): { path: TilePos[]; id: string | null } {
  let best: { path: TilePos[]; id: string } | null = null
  for (const [id, place] of knownShelters(input)) {
    if (isBarred(input, id) || believedFull(place, input)) continue
    const path = shelterRoute(input, place, restSteps(input))
    if (path && (!best || path.length < best.path.length)) best = { path, id }
  }
  return best ?? { path: [input.self.position], id: null }
}

/**
 * The centre tile of a remembered square place.
 * @param place - A place with a size.
 * @returns The tile half the size, rounded down, from its top-left.
 */
const centreOf = ({ pos, size }: Place): TilePos => {
  const half = Math.floor(size! / 2)
  return { x: pos.x + half, y: pos.y + half }
}

/**
 * The tiles to build beside, or null when the human does not want to build (T-030b): it is
 * tired and either knows no shelter at all (T-030c: it builds beside its birthplace, D-066) or knows
 * fewer than `maxShelters` shelters and every remembered shelter near enough to rest in turned
 * it away recently (it builds beside those). A human with
 * fewer than `maxShelters` known shelters that all bar it (`shelterAccess`) builds beside its birthplace.
 * With `ai.buildWithoutReachableShelter` on (T-043
 * C4a, A7), a human with fewer than `maxShelters` known shelters, none of them near enough, also
 * wants to build: beside its birthplace, else where it stands (D-066), so the shelters of those
 * born together stay together. Off, such a human rests outdoors for ever, unless a wolf bit it
 * less than `wolves.alarmTicks` ago (T-043 C4): then it builds as if the flag were on, and its
 * reach to a shelter is `maxShelterSteps` times `alarmShelterStepsFactor`.
 * Only memory is read: the human cannot know how full a shelter is until it tries to get in,
 * nor whether a shelter exists that it never saw.
 * @param input - What the human knows and perceives this tick.
 * @returns The anchor tiles, or null.
 */
export function buildAnchors(input: DecisionInput): TilePos[] | null {
  const { self, config } = input
  if (self.needs.energy >= config.ai.buildBelowEnergy) return null
  // A build failed not long ago: the human cannot tell why, so it waits before trying again.
  const failed = input.memory.buildFailedTick
  if (failed !== undefined && input.tick - failed < config.ai.buildRetryTicks) return null
  const known = knownShelters(input)
  /**
   * The build anchor at the birthplace, or where the human stands if none is remembered.
   * @returns A list with a copy of that tile.
   */
  const birthplace = (): TilePos[] => [{ ...(input.memory.origin ?? self.position) }]
  // No shelter known (the start state without a starting shelter): the site is near the
  // birthplace, so the shelters of those born together end up together (D-066).
  if (known.length === 0) return birthplace()
  // The cap counts every known shelter, whoever may use it.
  if (known.length >= config.maxShelters) return null
  // Every shelter it knows bars it (`config.shelterAccess`): it builds its own, as if it knew none.
  // Without the feature nothing is barred, so `shelters` is `known`.
  const shelters = known.filter(([id]) => !isBarred(input, id))
  if (shelters.length === 0) return birthplace()
  // An alarmed human (T-043 C4) builds when no shelter is in reach, even with the flag off.
  const withoutReachable = buildsWithoutReachableShelter(config) || alarmed(input)
  // Cheap check first: with no shelter believed full there is always room or nothing near.
  // With the flag on, "nothing near" is a reason to build, so the routes below are needed.
  if (!withoutReachable && !shelters.some(([, place]) => believedFull(place, input))) return null
  const anchors: TilePos[] = []
  for (const [, place] of shelters) {
    if (!shelterRoute(input, place)) continue
    if (!believedFull(place, input)) return null
    anchors.push(centreOf(place))
  }
  if (anchors.length > 0) return anchors
  // No known shelter is near enough: with the flag on the site is near the birthplace (D-066).
  return withoutReachable ? [{ ...(input.memory.origin ?? self.position) }] : null
}

/**
 * Gathers wood first if the human carries less than a shelter costs, otherwise walks to the
 * nearest free remembered site beside `anchors` and builds there. Null when neither works.
 * @param input - What the human knows and perceives this tick.
 * @param anchors - The tiles to build beside, from `buildAnchors`.
 * @returns The gather wood or build activity, or null.
 */
export function buildPlan(input: DecisionInput, anchors: readonly TilePos[]): Activity | null {
  const { self, memory, config } = input
  if (self.inventory.wood < config.actions.buildWoodCost) return gatherWoodPlan(input)
  const size = mapSize(input)
  const { blocked, bushes } = rememberedBlocks(size, memory.places)
  const solid = hasSolidShelters(config)
  // Nobody builds where someone else works or at a door (D-080); empty unless `exclusiveSpots`.
  const avoid = avoidTiles(input).all
  const failed = memory.blockedSites ?? []
  // One complete search knows every reachable tile, so a site that cannot be reached is
  // skipped by a lookup. No cap on candidates: a cap would let unreachable sites hide
  // reachable ones. Inside a decision this is the shared search (T-030c).
  const search = sharedSearch(input) ?? searchMatching(size, self.position, memory.tiles, 'grass')
  const sites: SiteSearch = { input, size, blocked, bushes, solid, avoid, failed, search }
  // A human that knows no shelter is anchored at its birthplace; with no site there that it
  // can use, it builds where it stands (D-066).
  const fromBirthplace = memory.origin !== undefined && !knowsUsableShelter(input)
  const site = siteNear(sites, anchors) ?? (fromBirthplace ? siteNear(sites, [self.position]) : undefined)
  if (!site) return null
  const path = enterRoute(input, { pos: site, size: config.shelterSize }, avoid)
  return path && { ...begin(input, 'build', path), target: site }
}

/**
 * The tiles no shelter may cover: remembered shelters with a ring around them, and bushes.
 * @param size - The map's size as the human knows it.
 * @param places - The remembered places.
 * @returns Every blocked tile index, and the bush tile indexes among them.
 */
function rememberedBlocks(size: GridSize, places: Memory['places']): { blocked: Set<number>; bushes: Set<number> } {
  const blocked = new Set<number>()
  const bushes = new Set<number>()
  for (const place of Object.values(places)) {
    if (place.kind === 'shelter') blockArea(blocked, size, { pos: place.pos, size: place.size! }, 1)
    else {
      blocked.add(toIndex(size, place.pos))
      bushes.add(toIndex(size, place.pos))
    }
  }
  return { blocked, bushes }
}

/** What `siteNear` reads to find a build site. */
interface SiteSearch {
  input: DecisionInput
  size: GridSize
  blocked: ReadonlySet<number>
  bushes: ReadonlySet<number>
  /** Whether shelters are solid (D-080). */
  solid: boolean
  /** Tiles no human builds at. */
  avoid: ReadonlySet<number>
  /** Sites where a build failed. */
  failed: readonly TilePos[]
  /** A complete search over remembered grass from the human's tile. */
  search: Search
}

/**
 * The first free remembered site beside `near` that has not failed and can be reached.
 * @param sites - The blocked tiles, the search and the rules a site must meet.
 * @param near - The tiles to build beside.
 * @returns The site's top-left tile, or undefined if there is none.
 */
function siteNear(sites: SiteSearch, near: readonly TilePos[]): TilePos | undefined {
  const { input, size, blocked, bushes, solid, avoid, failed, search } = sites
  const { memory, config } = input
  return buildSites(size, {
    tiles: memory.tiles,
    blocked,
    anchors: near,
    size: config.shelterSize,
    radius: config.ai.buildSiteRadius,
    // A solid shelter needs a ring of remembered grass and a door free of bushes (D-080).
    ...(solid ? { fits: (area) => ringFits(size, memory.tiles, bushes, area) } : {}),
  }).find(
    (pos) =>
      !failed.some((f) => f.x === pos.x && f.y === pos.y) &&
      siteReached(size, search, { pos, size: config.shelterSize }, solid, avoid),
  )
}

/**
 * Whether a complete search reached the site: its entry tile when shelters are solid (D-080),
 * otherwise any of its tiles. For solid shelters this is the same answer as `enterRoute`, and an
 * entry tile in `avoid` is not reached; otherwise `avoid` is ignored here.
 * @param grid - The map's size.
 * @param search - A complete search from the human's tile.
 * @param area - The site's top-left tile and side length.
 * @param solid - Whether shelters are solid.
 * @param avoid - Tile indexes no human builds at.
 * @returns True if the site can be reached.
 */
function siteReached(
  grid: GridSize,
  search: Search,
  area: { pos: TilePos; size: number },
  solid: boolean,
  avoid: ReadonlySet<number>,
): boolean {
  if (!solid) return areaReached(grid, search, area)
  const entry = entryOf(grid, area)
  if (entry === null) return false
  const index = toIndex(grid, entry)
  return !avoid.has(index) && search.steps[index]! >= 0
}

/**
 * Whether a complete search reached any tile of the square `area`. Same answer as a route to it.
 * @param grid - The map's size.
 * @param search - A complete search.
 * @param area - The square's top-left tile and side length.
 * @returns True if any of its tiles was reached.
 */
function areaReached(grid: GridSize, { steps }: Search, { pos, size }: { pos: TilePos; size: number }): boolean {
  for (let y = pos.y; y < pos.y + size; y++) {
    for (let x = pos.x; x < pos.x + size; x++) {
      if (steps[toIndex(grid, { x, y })]! >= 0) return true
    }
  }
  return false
}

/**
 * True while the current explore trip is still worth finishing.
 * @param input - What the human knows and perceives this tick.
 * @returns True if exploring with path left, and roaming or its target is still a frontier.
 */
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

/**
 * The best heard fact of `kind` above `minConfidence`: most confident, then nearest, then key.
 * @param input - What the human knows and perceives this tick.
 * @param kind - The kind of heard fact.
 * @returns The place as a lure, or null if none qualifies.
 */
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
    const away = distance(mapSize(input), fact.pos, self.position)
    // Keys are sorted, so a tie keeps the smaller key.
    if (!best || confidence > best.confidence || (confidence === best.confidence && away < bestDistance)) {
      best = { pos: fact.pos, confidence }
      bestDistance = away
    }
  }
  return best
}

/**
 * At most one heard place that fills a need with no known source: water first, then food,
 * then shelter (V2). Hearsay only pulls Explore; the human must see the place itself.
 * @param input - What the human knows and perceives this tick.
 * @returns The lure, or null; always null with `social.knowledge` off.
 */
function lureFor(input: DecisionInput): Lure | null {
  if (!input.config.social.knowledge.enabled || Object.keys(input.memory.heard).length === 0) return null
  return (
    (waterRoute(input) ? null : bestHeard(input, 'water')) ??
    (bushRoute(input) ? null : bestHeard(input, 'food')) ??
    (knowsShelter(input) ? null : bestHeard(input, 'shelter'))
  )
}

/**
 * Plans an explore or roam trip, leaning toward a heard place when one applies. Draws from `input.rng`.
 * @param input - What the human knows and perceives this tick.
 * @returns The explore activity, seeking if it ends on a frontier, or null if nowhere can be walked to.
 */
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
