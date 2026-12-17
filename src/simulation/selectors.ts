/** Read-only access for rendering and UI (D-013). */
import { toIndex } from '../shared/utils/grid'
import { effectiveConfidence } from './memory/heard'
import { tileStats } from './memory/tileStats'
import { occupantsOf } from './world/shelters'
import type { Animal, Discovery, Human, ResourceNode,Structure, Tile, TileMap, Wolf, WorldState } from './engine/types'

export function getTile(map: TileMap, x: number, y: number): Tile {
  return map.tiles[toIndex(map, { x, y })]!
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1)

export function listResources(world: WorldState): ResourceNode[] {
  return Object.values(world.resources).sort(byId)
}

export function listStructures(world: WorldState): Structure[] {
  return Object.values(world.structures).sort(byId)
}

export { isInside } from './world/shelters'

export interface Occupancy {
  inside: number
  capacity: number
}

/** True occupancy of every shelter, by id (D-080). For the Creator's view only. */
export function shelterOccupancy(world: WorldState): Record<string, Occupancy> {
  const capacity = world.config.shelterCapacity
  return Object.fromEntries(
    listStructures(world).map(({ id }) => [id, { inside: occupantsOf(world, id), capacity }]),
  )
}

/** A human's name: alive, else from the record of the dead, else the id. */
export function nameOf(world: Pick<WorldState, 'humans' | 'population'>, id: string): string {
  return world.humans[id]?.identity.name ?? world.population?.records[id]?.name ?? id
}

export function listAnimals(world: WorldState): Animal[] {
  return Object.values(world.animals ?? {}).sort(byId)
}

/** Wolves in id order (T-043 C4); none while wolves are off. */
export function listWolves(world: WorldState): Wolf[] {
  return Object.values(world.wolves ?? {}).sort(byId)
}

/** A human of a population world that has not reached `adultAgeTicks` (v2.2, D-081). */
export function isChild(world: Pick<WorldState, 'tick' | 'config'>, human: Pick<Human, 'life'>): boolean {
  const adultAge = world.config.population?.adultAgeTicks
  return adultAge !== undefined && human.life !== undefined && world.tick - human.life.bornTick < adultAge
}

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
  heardTick: number
  /** Effective confidence now, 0..1 (fades with age). */
  confidence: number
}

/** Hearsay a human holds, most confident first, then by key. */
export function getHeard(world: WorldState, human: Human): HeardView[] {
  return Object.entries(human.memory.heard)
    .map(([key, fact]) => ({
      key,
      kind: fact.kind,
      fromId: fact.fromId,
      fromName: nameOf(world, fact.fromId),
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

/** Everyone this human remembers, sorted by id. */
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
