import type { TilePos } from '../../shared/utils/grid'
import type { Discovery, Tile } from '../engine/types'
import type { Percepts } from '../perception/perceive'

export interface Place {
  kind: 'food' | 'shelter'
  pos: TilePos
  size?: number
  lastSeenTick: number
  lastKnownAmount?: number
}

/** What one human knows about another. */
export interface HumanMemory {
  lastSeenTick: number
  lastSeenPos: TilePos
  /** -100..100, 0 is neutral. Changed only by conversation. */
  affinity: number
  /** 0..100. */
  familiarity: number
  /** The last conversation or decline between the two, if any. */
  lastInteractionTick: number | null
}

export interface Memory {
  /** Same indexing as the map; null means never seen. */
  tiles: (Tile | null)[]
  places: Record<string, Place>
  humans: Record<string, HumanMemory>
  experiences: Experience[]
}

export type Experience = { tick: number } & (
  | { type: 'discovered'; what: Discovery }
  | { type: 'ate' | 'drank' | 'found_empty'; placeId?: string }
  | { type: 'conversed'; withId: string; affinityChange: number }
  | { type: 'declined' | 'was_declined'; withId: string }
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
    experiences: [],
  }
}

/** Writes what was seen into memory and returns what is new to this human. */
export function observe(
  memory: Memory,
  percepts: Percepts,
  tick: number,
  experienceCapacity: number,
): Discovery[] {
  const discoveries: Discovery[] = []
  const knewWater = memory.tiles.includes('water')
  for (const { index, tile } of percepts.tiles) memory.tiles[index] = tile
  if (!knewWater && percepts.tiles.some(({ tile }) => tile === 'water')) discoveries.push('water')

  for (const { id, pos, size } of percepts.shelters) {
    if (!memory.places[id]) discoveries.push('shelter')
    memory.places[id] = { kind: 'shelter', pos, size, lastSeenTick: tick }
  }
  for (const { id, pos, amount } of percepts.food) {
    if (!memory.places[id]) discoveries.push('food')
    memory.places[id] = { kind: 'food', pos, lastSeenTick: tick, lastKnownAmount: amount }
  }
  for (const { id, pos } of percepts.humans) {
    const known = memory.humans[id]
    if (known) {
      known.lastSeenTick = tick
      known.lastSeenPos = pos
    } else {
      memory.humans[id] = {
        lastSeenTick: tick,
        lastSeenPos: pos,
        affinity: 0,
        familiarity: 0,
        lastInteractionTick: null,
      }
    }
  }

  for (const what of discoveries) {
    remember(memory, { tick, type: 'discovered', what }, experienceCapacity)
  }
  return discoveries
}
