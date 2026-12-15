import { compareStrings } from '../../shared/utils/compare'
import { distance, type TilePos } from '../../shared/utils/grid'
import type { Discovery, Tile } from '../engine/types'
import type { Percepts } from '../perception/perceive'

/**
 * A remembered place. `tree` (T-030a) is stored but is not a `Discovery`: seeing one adds no
 * experience or event, and it is never told in conversation. Telling trees is deferred
 * (T-030b): it would add events and random draws. Finding a tree empty (`giveUp`) does store a
 * `found_empty` experience and event, as it does for a bush.
 */
export interface Place {
  kind: 'food' | 'shelter' | 'tree'
  pos: TilePos
  size?: number
  lastSeenTick: number
  lastKnownAmount?: number
  /**
   * Shelter: the last tick this human was turned away because it was full (T-030b). Seeing the
   * shelter does not clear it: who rests inside cannot be seen from outside.
   */
  fullSeenTick?: number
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
}

/** Most failed sites remembered. */
const MAX_BLOCKED_SITES = 20

/** Remembers that building on `site` failed, so the human neither retries soon nor picks it again. */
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
  | { type: 'hunted' }
  | { type: 'heard' | 'heard_confirmed' | 'heard_wrong'; fromId: string; what: Discovery }
)

export function remember(memory: Memory, experience: Experience, capacity: number): void {
  memory.experiences.push(experience)
  memory.experiences.splice(0, memory.experiences.length - capacity)
}

export function createMemory(tileCount: number): Memory {
  return {
    tiles: new Array<Tile | null>(tileCount).fill(null),
    places: {},
    humans: {},
    heard: {},
    experiences: [],
  }
}

/** Centre tile of a remembered shelter. */
export function shelterCentre({ pos, size }: Pick<Place, 'pos' | 'size'>): TilePos {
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

/**
 * The area a human calls home: the home shelter, or the place it was born while it knows no
 * shelter (D-066). Null with neither.
 */
export function homeArea(memory: Memory, from: TilePos): { pos: TilePos; size: number } | null {
  const shelter = homeShelter(memory, from)
  if (shelter) return { pos: shelter.pos, size: shelter.size ?? 1 }
  return memory.origin ? { pos: memory.origin, size: 1 } : null
}

/** The memory of another human, created neutral and unfamiliar if it is new. */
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

/** Writes the tiles in view. Returns true when this is the first water the human sees. */
function observeTiles(memory: Memory, tiles: Percepts['tiles']): boolean {
  // Checked before the tiles are written; the whole memory is scanned only if water is in view.
  const seesWater = tiles.some(({ tile }) => tile === 'water')
  const knewWater = seesWater && memory.tiles.includes('water')
  for (const { index, tile } of tiles) memory.tiles[index] = tile
  return seesWater && !knewWater
}

/** Writes the shelters in view. Returns one discovery for each new one. */
function observeShelters(memory: Memory, shelters: Percepts['shelters'], tick: number): Discovery[] {
  const discoveries: Discovery[] = []
  for (const { id, pos, size } of shelters) {
    const known = memory.places[id]
    if (!known) discoveries.push('shelter')
    memory.places[id] = { kind: 'shelter', pos, size, lastSeenTick: tick }
    if (known?.fullSeenTick !== undefined) memory.places[id].fullSeenTick = known.fullSeenTick
  }
  return discoveries
}

/** Writes the food in view. Returns one discovery for each new one. */
function observeFood(memory: Memory, food: Percepts['food'], tick: number): Discovery[] {
  const discoveries: Discovery[] = []
  for (const { id, pos, amount } of food) {
    if (!memory.places[id]) discoveries.push('food')
    memory.places[id] = { kind: 'food', pos, lastSeenTick: tick, lastKnownAmount: amount }
  }
  return discoveries
}

/** Writes the humans in view. Returns the ids seen for the first time. */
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
 * discoveries, and the ids of humans seen for the first time.
 */
export function observe(
  memory: Memory,
  percepts: Percepts,
  tick: number,
  experienceCapacity: number,
): { discoveries: Discovery[]; met: string[] } {
  const discoveries: Discovery[] = []
  if (observeTiles(memory, percepts.tiles)) discoveries.push('water')
  discoveries.push(
    ...observeShelters(memory, percepts.shelters, tick),
    ...observeFood(memory, percepts.food, tick),
  )
  for (const { id, pos, amount } of percepts.trees) {
    memory.places[id] = { kind: 'tree', pos, lastSeenTick: tick, lastKnownAmount: amount }
  }
  const met = observeHumans(memory, percepts.humans, tick)

  for (const what of discoveries) {
    remember(memory, { tick, type: 'discovered', what }, experienceCapacity)
  }
  return { discoveries, met }
}
