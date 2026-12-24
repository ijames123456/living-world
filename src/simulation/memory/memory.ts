import { compareStrings } from '../../shared/utils/compare'
import { distance, toIndex, toPos, type GridSize, type TilePos } from '../../shared/utils/grid'
import type { Discovery, Tile } from '../engine/types'
import type { Percepts } from '../perception/perceive'
import type { GroupBelief } from './groupBelief'
import { writeTile } from './tileStats'

/**
 * A remembered place. Trees are not places: they are `tree` tiles in `tiles` (D-073).
 */
export interface Place {
  kind: 'food' | 'shelter'
  pos: TilePos
  size?: number
  lastSeenTick: number
  lastKnownAmount?: number
  /**
   * Shelter: the last tick this human was turned away because it was full (T-030b). Seeing the
   * shelter does not clear it: who rests inside cannot be seen from outside.
   */
  fullSeenTick?: number
  /**
   * Shelter: the last tick the family refused this human's request to use it (SHELTER_ACCESS.md
   * 9.2). Decides when it may ask again.
   */
  refusedTick?: number
}

/** What one human knows about another. */
export interface HumanMemory {
  lastSeenTick: number
  lastSeenPos: TilePos
  /** -100..100, 0 is neutral. Changed by conversation and by sharing food (D-069). */
  affinity: number
  /** 0..100. */
  familiarity: number
  /** The last conversation or decline between the two, if any. */
  lastInteractionTick: number | null
  /** The last time food passed between the two, either way (D-069). Kept apart so talking goes on. */
  lastSharedTick?: number
}

/**
 * A place another human told about (V2, D-053). Kept apart from `tiles` and `places`:
 * hearsay never overwrites what the human saw itself.
 */
export interface HeardFact {
  kind: Discovery
  /** Drinking spot, bush tile, or shelter top-left. */
  pos: TilePos
  /** Food and shelter. */
  placeId?: string
  /** Shelter. */
  size?: number
  /** Provenance: heard from this human. */
  fromId: string
  /** Present means second-hand (D-103): the human who saw the place. */
  sourceId?: string
  heardTick: number
  /** The speaker's last-seen tick for the fact (water: the tick of the conversation). */
  seenTick: number
  /** 0..1 at the time it was heard. */
  confidence: number
}

export interface Memory {
  /** Same indexing as the map; null means never seen. */
  tiles: (Tile | null)[]
  places: Record<string, Place>
  humans: Record<string, HumanMemory>
  /** Keyed by `factKey`. */
  heard: Record<string, HeardFact>
  experiences: Experience[]
  /** Tick of the last build that failed; building waits `ai.buildRetryTicks` (T-030b review). Absent in old saves. */
  buildFailedTick?: number
  /** Sites where a build failed, oldest first, never planned again. Absent in old saves. */
  blockedSites?: TilePos[]
  /**
   * Where the human was born, in a world with no starting shelter (D-066): it counts as home
   * until a shelter is known. Absent with a starting shelter and in old saves.
   */
  origin?: TilePos
  /** Absent means in no group, as always without `config.communities` and in old saves. */
  group?: GroupBelief
}

/** Most failed sites remembered. */
const MAX_BLOCKED_SITES = 20

/**
 * Remembers that building on `site` failed, so the human neither retries soon nor picks it again.
 * Only the latest `MAX_BLOCKED_SITES` distinct sites are kept, so an older one can be picked again.
 * @param memory The builder's memory, changed in place.
 * @param site Site where the build failed.
 * @param tick Current simulation tick.
 */
export function rememberBuildFailure(memory: Memory, site: TilePos, tick: number): void {
  memory.buildFailedTick = tick
  const sites = (memory.blockedSites ??= [])
  if (!sites.some((s) => s.x === site.x && s.y === site.y)) sites.push({ ...site })
  sites.splice(0, sites.length - MAX_BLOCKED_SITES)
}

export type Experience = { tick: number } & (
  | { type: 'discovered'; what: Discovery }
  | { type: 'ate' | 'drank' | 'found_empty'; placeId?: string }
  | { type: 'conversed'; withId: string; affinityChange: number }
  | { type: 'declined' | 'was_declined'; withId: string }
  | { type: 'gave_food' | 'received_food'; withId: string }
  /** A shelter request answered (SHELTER_ACCESS.md 9.2): story and Inspector only. */
  | { type: 'granted_shelter' | 'was_granted_shelter' | 'refused_shelter' | 'was_refused_shelter'; withId: string; placeId: string }
  | { type: 'hunted' }
  /** A parent's memory of a child born to it (v2.2, D-081). */
  | { type: 'child_born'; withId: string }
  /**
   * A wolf bit the human (T-043 C4); `withId` is the wolf. For the story and the Inspector only:
   * decisions read `life.lastAttackedTick`, which the experience cap cannot push out.
   */
  | { type: 'attacked'; withId: string }
  | { type: 'heard' | 'heard_confirmed' | 'heard_wrong'; fromId: string; what: Discovery }
)

/**
 * Appends an experience and drops the oldest ones beyond `capacity`.
 * @param memory Memory, changed in place.
 * @param experience What happened.
 * @param capacity Most experiences kept.
 */
export function remember(memory: Memory, experience: Experience, capacity: number): void {
  memory.experiences.push(experience)
  memory.experiences.splice(0, memory.experiences.length - capacity)
}

/**
 * Creates the memory of a human that has seen nothing yet.
 * @param tileCount Number of tiles on the map.
 * @returns Empty memory with every tile never seen.
 */
export function createMemory(tileCount: number): Memory {
  return {
    tiles: new Array<Tile | null>(tileCount).fill(null),
    places: {},
    humans: {},
    heard: {},
    experiences: [],
  }
}

/**
 * Centre tile of a remembered shelter.
 * @param pos Top-left tile of the shelter.
 * @param size Side length in tiles, 1 if absent.
 * @returns The centre position.
 */
export function shelterCentre({ pos, size }: Pick<Place, 'pos' | 'size'>): TilePos {
  const half = Math.floor((size ?? 1) / 2)
  return { x: pos.x + half, y: pos.y + half }
}

/**
 * The human's home: the remembered shelter whose centre is nearest to `from`, ties to the
 * smaller id, or null if no shelter is known. The choice does not depend on the order in which
 * shelters were learned (T-030c). With one shelter known it is that shelter, as before.
 * @param memory The human's memory.
 * @param size Map dimensions and whether its edges join.
 * @param from Position distances are measured from.
 * @returns The home shelter's remembered place, or null.
 */
export function homeShelter(memory: Memory, size: GridSize, from: TilePos): Place | null {
  let best: { id: string; place: Place; d: number } | null = null
  for (const [id, place] of Object.entries(memory.places)) {
    if (place.kind !== 'shelter') continue
    const d = distance(size, from, shelterCentre(place))
    if (!best || d < best.d || (d === best.d && compareStrings(id, best.id) < 0)) best = { id, place, d }
  }
  return best?.place ?? null
}

/**
 * The area a human calls home: the home shelter, or the place it was born while it knows no
 * shelter (D-066). Null with neither. A birthplace remembered under a solid shelter (D-080) is
 * replaced by the nearest remembered grass tile.
 * @param memory The human's memory.
 * @param grid Map dimensions and whether its edges join.
 * @param from Position used to choose the home shelter.
 * @returns The top-left tile and size of the home area, or null.
 */
export function homeArea(memory: Memory, grid: GridSize, from: TilePos): { pos: TilePos; size: number } | null {
  const shelter = homeShelter(memory, grid, from)
  if (shelter) return { pos: shelter.pos, size: shelter.size ?? 1 }
  if (!memory.origin) return null
  if (memory.tiles[toIndex(grid, memory.origin)] !== 'structure') return { pos: memory.origin, size: 1 }
  const near = nearestGrass(memory, grid, memory.origin)
  return near ? { pos: near, size: 1 } : null
}

/**
 * The remembered grass tile nearest to `pos`; ties go to the first in map order.
 * @param memory The human's memory.
 * @param grid Map dimensions and whether its edges join.
 * @param pos Position distances are measured from.
 * @returns The nearest remembered grass tile, or null if none is remembered.
 */
function nearestGrass(memory: Memory, grid: GridSize, pos: TilePos): TilePos | null {
  let best: TilePos | null = null
  let bestDistance = Infinity
  for (let index = 0; index < memory.tiles.length; index++) {
    if (memory.tiles[index] !== 'grass') continue
    const at = toPos(grid, index)
    const d = distance(grid, pos, at)
    if (d < bestDistance) {
      best = at
      bestDistance = d
    }
  }
  return best
}

/**
 * Remembers every tile of a solid shelter as `structure` (D-080), the ones out of view too.
 * A shelter never straddles the seam of a joined map (D-075).
 * @param memory Memory, changed in place.
 * @param grid Map dimensions. Only the width is used, so `pos` and `size` must lie inside the map.
 * @param pos Top-left tile of the shelter.
 * @param size Side length of the shelter in tiles.
 */
export function rememberShelterTiles(memory: Memory, grid: GridSize, { pos, size }: { pos: TilePos; size: number }): void {
  for (let y = pos.y; y < pos.y + size; y++) {
    for (let x = pos.x; x < pos.x + size; x++) writeTile(memory.tiles, toIndex(grid, { x, y }), 'structure')
  }
}

/**
 * The memory of another human, created neutral and unfamiliar if it is new.
 * @param memory Memory, changed in place when the human is new.
 * @param id Id of the other human.
 * @param tick Current simulation tick.
 * @param pos Where the other human is, copied for a new record.
 * @returns The stored record; an existing one is not updated.
 */
export function knowHuman(memory: Memory, id: string, tick: number, pos: TilePos): HumanMemory {
  memory.humans[id] ??= {
    lastSeenTick: tick,
    lastSeenPos: { ...pos },
    affinity: 0,
    familiarity: 0,
    lastInteractionTick: null,
  }
  return memory.humans[id]
}

/**
 * Writes the tiles in view. Returns true when this is the first water the human sees.
 * @param memory Memory, changed in place.
 * @param tiles Tiles in view.
 * @returns True when water is in view and none was remembered before.
 */
function observeTiles(memory: Memory, tiles: Percepts['tiles']): boolean {
  // Checked before the tiles are written; the whole memory is scanned only if water is in view.
  const seesWater = tiles.some(({ tile }) => tile === 'water')
  const knewWater = seesWater && memory.tiles.includes('water')
  for (const { index, tile } of tiles) writeTile(memory.tiles, index, tile)
  return seesWater && !knewWater
}

/**
 * Writes the shelters in view. Returns one discovery for each new one. With `solid` (D-080)
 * every tile of each shelter is remembered as `structure`.
 * @param memory Memory, changed in place; a known shelter keeps its `fullSeenTick` and `refusedTick`.
 * @param shelters Shelters in view.
 * @param tick Current simulation tick.
 * @param solid Map size when shelters are solid, otherwise undefined.
 * @returns A `shelter` entry for each shelter not known before.
 */
function observeShelters(
  memory: Memory,
  shelters: Percepts['shelters'],
  tick: number,
  solid: GridSize | undefined,
): Discovery[] {
  const discoveries: Discovery[] = []
  for (const { id, pos, size } of shelters) {
    if (solid) rememberShelterTiles(memory, solid, { pos, size })
    const known = memory.places[id]
    if (!known) discoveries.push('shelter')
    memory.places[id] = { kind: 'shelter', pos, size, lastSeenTick: tick }
    if (known?.fullSeenTick !== undefined) memory.places[id].fullSeenTick = known.fullSeenTick
    if (known?.refusedTick !== undefined) memory.places[id].refusedTick = known.refusedTick
  }
  return discoveries
}

/**
 * Writes the food in view. Returns one discovery for each new one.
 * @param memory Memory, changed in place.
 * @param food Food bushes in view.
 * @param tick Current simulation tick.
 * @returns A `food` entry for each bush not known before.
 */
function observeFood(memory: Memory, food: Percepts['food'], tick: number): Discovery[] {
  const discoveries: Discovery[] = []
  for (const { id, pos, amount } of food) {
    if (!memory.places[id]) discoveries.push('food')
    memory.places[id] = { kind: 'food', pos, lastSeenTick: tick, lastKnownAmount: amount }
  }
  return discoveries
}

/**
 * Writes the humans in view. Returns the ids seen for the first time.
 * @param memory Memory, changed in place.
 * @param humans Humans in view.
 * @param tick Current simulation tick.
 * @returns Ids of the humans not known before.
 */
function observeHumans(memory: Memory, humans: Percepts['humans'], tick: number): string[] {
  const met: string[] = []
  for (const { id, pos } of humans) {
    if (!memory.humans[id]) met.push(id)
    const known = knowHuman(memory, id, tick, pos)
    known.lastSeenTick = tick
    known.lastSeenPos = pos
  }
  return met
}

/**
 * Writes what was seen into memory and returns what is new to this human:
 * discoveries, and the ids of humans seen for the first time. `solid` is the map's size when
 * shelters are solid (D-080), so that their unseen tiles are remembered too.
 * @param memory Memory, changed in place; each discovery is also added to its experiences.
 * @param percepts What the human sees this tick.
 * @param tick Current simulation tick.
 * @param experienceCapacity Most experiences kept.
 * @param solid Map size when shelters are solid.
 * @returns The new discoveries and the ids of humans met for the first time.
 */
export function observe(
  memory: Memory,
  percepts: Percepts,
  tick: number,
  experienceCapacity: number,
  solid?: GridSize,
): { discoveries: Discovery[]; met: string[] } {
  const discoveries: Discovery[] = []
  if (observeTiles(memory, percepts.tiles)) discoveries.push('water')
  discoveries.push(
    ...observeShelters(memory, percepts.shelters, tick, solid),
    ...observeFood(memory, percepts.food, tick),
  )
  const met = observeHumans(memory, percepts.humans, tick)

  for (const what of discoveries) {
    remember(memory, { tick, type: 'discovered', what }, experienceCapacity)
  }
  return { discoveries, met }
}
