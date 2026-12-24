/** Read-only access for rendering and UI (D-013). */
import { toIndex } from '../shared/utils/grid'
import { isNotableShift } from './engine/config'
import { nearestArchetype } from './human/createHumans'
import { effectiveConfidence } from './memory/heard'
import { tileStats } from './memory/tileStats'
import { occupantsOf } from './world/shelters'
import type { Animal, Archetype, Traits, Discovery, Human, ResourceNode,Structure, Tile, TileMap, Wolf, WorldState } from './engine/types'
import { isWolfAsleep } from './engine/systems/wolves'
import { isResting } from './world/rest'

/**
 * Reads one tile of the map.
 *
 * @param map - The tile map.
 * @param x - Column of the tile.
 * @param y - Row of the tile.
 * @returns The tile at that position.
 */
export function getTile(map: TileMap, x: number, y: number): Tile {
  return map.tiles[toIndex(map, { x, y })]!
}

/**
 * Orders two things by id, compared as text; used on distinct ids.
 *
 * @param a - First thing.
 * @param b - Second thing.
 * @returns -1 when `a` comes first, otherwise 1.
 */
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1)

/**
 * The archetype a human has come to behave like (D-091). Birth traits vary, so it must differ
 * both from the label and from what the birth traits were nearest to, after a notable shift.
 *
 * @param human - A human, or its view.
 * @returns The other archetype, or null when there is nothing to say.
 */
export function actsLike(human: Readonly<Pick<Human, 'identity' | 'personality' | 'innate'>>): Archetype | null {
  const { identity, personality, innate } = human
  if (!innate) return null
  const shifted = (Object.keys(innate) as (keyof Traits)[]).some((trait) => isNotableShift(personality[trait] - innate[trait]))
  if (!shifted) return null
  const now = nearestArchetype(personality)
  return now === identity.archetype || now === nearestArchetype(innate) ? null : now
}

/**
 * Lists all resources.
 *
 * @param world - The world to read.
 * @returns A new array sorted by id as text.
 */
export function listResources(world: WorldState): ResourceNode[] {
  return Object.values(world.resources).sort(byId)
}

/**
 * Lists all structures.
 *
 * @param world - The world to read.
 * @returns A new array sorted by id as text.
 */
export function listStructures(world: WorldState): Structure[] {
  return Object.values(world.structures).sort(byId)
}

export { isInside } from './world/shelters'

export interface Occupancy {
  inside: number
  capacity: number
}

/**
 * True occupancy of every shelter, by id (D-080). For the Creator's view only.
 *
 * @param world - The world to read.
 * @returns Humans resting inside and the capacity, for each structure id.
 */
export function shelterOccupancy(world: WorldState): Record<string, Occupancy> {
  const capacity = world.config.shelterCapacity
  return Object.fromEntries(
    listStructures(world).map(({ id }) => [id, { inside: occupantsOf(world, id), capacity }]),
  )
}

/**
 * A human's name: alive, else from the record of the dead, else the id.
 *
 * @param world - The living humans and, if any, the life records.
 * @param id - The human id.
 * @returns The name, or `id` when neither knows it.
 */
export function nameOf(world: Pick<WorldState, 'humans' | 'population'>, id: string): string {
  return world.humans[id]?.identity.name ?? world.population?.records[id]?.name ?? id
}

/**
 * Lists all deer.
 *
 * @param world - The world to read.
 * @returns A new array sorted by id as text; empty when the world has no animals.
 */
export function listAnimals(world: WorldState): Animal[] {
  return Object.values(world.animals ?? {}).sort(byId)
}

/**
 * Wolves in id order (T-043 C4); none while wolves are off.
 *
 * @param world - The world to read.
 * @returns A new array of wolves.
 */
export function listWolves(world: WorldState): Wolf[] {
  return Object.values(world.wolves ?? {}).sort(byId)
}

/**
 * A human of a population world that has not reached `adultAgeTicks` (v2.2, D-081).
 *
 * @param world - The current tick and config.
 * @param human - The human, read for its birth tick.
 * @returns False also without a population config or without `life`.
 */
export function isChild(world: Pick<WorldState, 'tick' | 'config'>, human: Pick<Human, 'life'>): boolean {
  const adultAge = world.config.population?.adultAgeTicks
  return adultAge !== undefined && human.life !== undefined && world.tick - human.life.bornTick < adultAge
}

/**
 * Lists all living humans.
 *
 * @param world - The world to read.
 * @returns A new array sorted by id as text.
 */
export function listHumans(world: WorldState): Human[] {
  return Object.values(world.humans).sort(byId)
}

export interface Knowledge {
  /** Share of the map this human has seen, 0..1. */
  explored: number
  water: boolean
  shelter: boolean
  /** Shelters remembered (T-030b). */
  shelters: number
  food: number
}

/**
 * Summarizes what one human remembers of the world.
 *
 * @param human - The human, read for its memory.
 * @returns The explored share and which water, shelters and food places it remembers.
 */
export function getKnowledge({ memory }: Human): Knowledge {
  const places = Object.values(memory.places)
  const { known, water } = tileStats(memory.tiles)
  return {
    explored: known / memory.tiles.length,
    water: water > 0,
    shelter: places.some((place) => place.kind === 'shelter'),
    shelters: places.filter((place) => place.kind === 'shelter').length,
    food: places.filter((place) => place.kind === 'food').length,
  }
}

/** One hearsay entry for the Inspector (V2). */
export interface HeardView {
  key: string
  kind: Discovery
  fromId: string
  fromName: string
  /** Second-hand only: who saw the place. */
  sourceName?: string
  heardTick: number
  /** Effective confidence now, 0..1 (fades with age). */
  confidence: number
}

/**
 * Hearsay a human holds, most confident first, then by key.
 *
 * @param world - The world, read for the tick, names and how fast hearsay fades.
 * @param human - The human whose hearsay is listed.
 * @returns New entries; faded confidence is shown as 0, not dropped.
 */
export function getHeard(world: WorldState, human: Human): HeardView[] {
  return Object.entries(human.memory.heard)
    .map(([key, fact]) => ({
      key,
      kind: fact.kind,
      fromId: fact.fromId,
      fromName: nameOf(world, fact.fromId),
      ...(fact.sourceId !== undefined && { sourceName: nameOf(world, fact.sourceId) }),
      heardTick: fact.heardTick,
      confidence: Math.max(0, effectiveConfidence(fact, world.tick, world.config.social.knowledge)),
    }))
    .sort((a, b) => b.confidence - a.confidence || (a.key < b.key ? -1 : 1))
}

/** How one human sees another it has met. */
export interface Relationship {
  humanId: string
  name: string
  affinity: number
  familiarity: number
  lastInteractionTick: number | null
  lastSeenTick: number
}

/**
 * Everyone this human remembers, sorted by id.
 *
 * @param world - The world, read for names.
 * @param human - The human whose memory is listed.
 * @returns One new entry per remembered human, living or dead.
 */
export function getRelationships(world: WorldState, human: Human): Relationship[] {
  return Object.entries(human.memory.humans)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([humanId, known]) => ({
      humanId,
      name: nameOf(world, humanId),
      affinity: known.affinity,
      familiarity: known.familiarity,
      lastInteractionTick: known.lastInteractionTick,
      lastSeenTick: known.lastSeenTick,
    }))
}

/**
 * Tells whether an animal lies asleep in this tick (D-113), for drawing it.
 *
 * @param world - The world.
 * @param kind - Which animal.
 * @param id - The animal.
 * @returns A deer: while resting. A wolf: while resting and not hunting. False for an unknown wolf.
 */
export function isAsleep(world: WorldState, kind: 'deer' | 'wolf', id: string): boolean {
  if (kind === 'deer') return isResting(world, id, world.config.animals.rest)
  const wolf = world.wolves?.[id]
  return wolf !== undefined && isWolfAsleep(world, wolf)
}
