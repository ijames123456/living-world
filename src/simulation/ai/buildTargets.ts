/** Whether to build a shelter, and where. */
import { toIndex, type GridSize, type TilePos } from '../../shared/utils/grid'
import type { Activity } from '../human/activity'
import { settledHome, type Memory, type Place } from '../memory/memory'
import type { DecisionInput } from './decide'
import { buildsWithoutReachableShelter, hasSolidShelters } from '../engine/config'
import { entryOf, ringFits } from '../world/shelters'
import { blockArea, buildSites } from '../world/structures'
import { begin } from './begin'
import { gatherWoodPlan } from './resourceTargets'
import { avoidTiles, enterRoute } from './routes'
import { searchMatching, type Search } from './search'
import { mapSize, sharedSearch } from './sharedSearch'
import { alarmed, believedFull, isBarred, knownShelters, knowsUsableShelter, shelterRoute } from './shelterTargets'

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
 * The tile a human builds beside when no known shelter anchors it: the group home it settles
 * around (V3), before its birthplace (D-066).
 * @param input - What the human knows and perceives this tick.
 * @returns The tile, or undefined with neither.
 */
function buildHome(input: DecisionInput): TilePos | undefined {
  return settledHome(input.memory, mapSize(input), input.config)?.pos ?? input.memory.origin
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
   * The build anchor at the group home or birthplace, or where the human stands with neither.
   * @returns A list with a copy of that tile.
   */
  const birthplace = (): TilePos[] => [{ ...(buildHome(input) ?? self.position) }]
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
  return withoutReachable ? birthplace() : null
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
  // A human that knows no shelter is anchored at its group home or birthplace; with no site there
  // that it can use, it builds where it stands (D-066).
  const fromBirthplace = buildHome(input) !== undefined && !knowsUsableShelter(input)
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
 * otherwise any of its tiles. Tiles in `avoid` do not count, so the answer is that of `enterRoute`.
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
  if (!solid) return areaReached(grid, search, area, avoid)
  const entry = entryOf(grid, area)
  if (entry === null) return false
  const index = toIndex(grid, entry)
  return !avoid.has(index) && search.steps[index]! >= 0
}

/**
 * Whether a complete search reached a tile of the square `area` that is not in `avoid`. Same answer
 * as a route to it.
 * @param grid - The map's size.
 * @param search - A complete search.
 * @param area - The square's top-left tile and side length.
 * @param avoid - Tile indexes that do not count.
 * @returns True if such a tile was reached.
 */
function areaReached(
  grid: GridSize,
  { steps }: Search,
  { pos, size }: { pos: TilePos; size: number },
  avoid: ReadonlySet<number>,
): boolean {
  for (let y = pos.y; y < pos.y + size; y++) {
    for (let x = pos.x; x < pos.x + size; x++) {
      const index = toIndex(grid, { x, y })
      if (!avoid.has(index) && steps[index]! >= 0) return true
    }
  }
  return false
}
