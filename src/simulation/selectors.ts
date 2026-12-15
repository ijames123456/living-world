/** Read-only access for rendering and UI (D-013). */
import { toIndex } from '../shared/utils/grid'
import type { Human, ResourceNode, Structure, Tile, TileMap, WorldState } from './engine/types'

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

export function listHumans(world: WorldState): Human[] {
  return Object.values(world.humans).sort(byId)
}

export interface Knowledge {
  /** Share of the map this human has seen, 0..1. */
  explored: number
  water: boolean
  shelter: boolean
  food: number
}

export function getKnowledge({ memory }: Human): Knowledge {
  const places = Object.values(memory.places)
  return {
    explored: memory.tiles.filter((tile) => tile !== null).length / memory.tiles.length,
    water: memory.tiles.includes('water'),
    shelter: places.some((place) => place.kind === 'shelter'),
    food: places.filter((place) => place.kind === 'food').length,
  }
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
