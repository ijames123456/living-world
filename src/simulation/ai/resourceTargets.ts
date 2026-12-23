/** Where to drink, gather food and chop wood, from memory and percepts. */
import { compareStrings } from '../../shared/utils/compare'
import { neighbors4, toIndex, toPos, type TilePos } from '../../shared/utils/grid'
import type { Activity } from '../human/activity'
import type { Place } from '../memory/memory'
import { tileIndex } from '../memory/tileIndex'
import { tileStats } from '../memory/tileStats'
import type { DecisionInput } from './decide'
import { hasExclusiveSpots, hasSolidBushes } from '../engine/config'
import { begin } from './begin'
import { besideTile } from './explore'
import { avoidTiles, routeAvoiding, routeTo, routeToOneOf } from './routes'
import { mapSize, sharedWaterRoute } from './sharedSearch'

/**
 * A drinking spot is remembered grass next to remembered water (D-023).
 * @param input - What the human knows and perceives this tick.
 * @returns The route to a drinking spot, or null if none can be reached.
 */
export function waterRoute(input: DecisionInput): TilePos[] | null {
  const { tiles } = input.memory
  if (tileStats(tiles).water === 0) return null
  const { nearWater } = tileIndex(mapSize(input), tiles)
  return sharedWaterRoute(input, () => routeAvoiding(input, (index) => nearWater[index] === 1))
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
  const path = routeToOneOf(input, bushes)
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
  const path = routeToOneOf(input, free)
  if (path || taken.size === 0) return path && { path, id: free.get(toIndex(mapSize(input), path.at(-1)!))! }
  const any = besideBushes(input, bushes, () => true)
  const wait = routeToOneOf(input, any)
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
