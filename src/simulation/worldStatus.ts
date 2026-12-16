/** Whole-world figures for the World Status panel. Read-only (D-013). */
import type { FoodNode, WorldState } from './engine/types'
import { listResources, shelterOccupancy, type Occupancy } from './selectors'

export interface WorldSummary {
  population: number
  bushes: number
  /** Sum of `FoodNode.amount`. */
  foodUnits: number
  /** Sum of `FoodNode.capacity`. */
  foodCapacity: number
  /** Bushes with `amount === 0`. */
  emptyBushes: number
  /** Every shelter with who rests inside, in id order (D-077). */
  shelters: (Occupancy & { id: string })[]
}

export function summarizeWorld(world: WorldState): WorldSummary {
  const bushes = listResources(world).filter(
    (resource): resource is FoodNode => resource.kind === 'food',
  )
  return {
    population: Object.keys(world.humans).length,
    bushes: bushes.length,
    foodUnits: bushes.reduce((sum, bush) => sum + bush.amount, 0),
    foodCapacity: bushes.reduce((sum, bush) => sum + bush.capacity, 0),
    emptyBushes: bushes.filter((bush) => bush.amount === 0).length,
    shelters: Object.entries(shelterOccupancy(world)).map(([id, occupancy]) => ({ id, ...occupancy })),
  }
}
