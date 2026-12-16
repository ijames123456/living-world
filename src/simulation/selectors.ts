/** Read-only access for rendering and UI (D-013). */
import { toIndex } from '../shared/utils/grid'
import { effectiveConfidence } from './memory/heard'
import type { Animal, Discovery, Human, ResourceNode,Structure, Tile, TileMap, WorldState } from './engine/types'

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

export function listAnimals(world: WorldState): Animal[] {
  return Object.values(world.animals ?? {}).sort(byId)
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
  /** Wood trees remembered (T-030a). */
  trees: number
}

export function getKnowledge({ memory }: Human): Knowledge {
  const places = Object.values(memory.places)
  return {
    explored: memory.tiles.filter((tile) => tile !== null).length / memory.tiles.length,
    water: memory.tiles.includes('water'),
    shelter: places.some((place) => place.kind === 'shelter'),
    shelters: places.filter((place) => place.kind === 'shelter').length,
    food: places.filter((place) => place.kind === 'food').length,
    trees: places.filter((place) => place.kind === 'tree').length,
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
      fromName: world.humans[fact.fromId]?.identity.name ?? fact.fromId,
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
      name: world.humans[humanId]?.identity.name ?? humanId,
      affinity: known.affinity,
      familiarity: known.familiarity,
      lastInteractionTick: known.lastInteractionTick,
      lastSeenTick: known.lastSeenTick,
    }))
}
