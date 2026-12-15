/** Whole-world figures for the World Status panel. Read-only (D-013). */
import type { WorldState } from './engine/types'
import { listResources } from './selectors'

export interface WorldSummary {
  population: number
  bushes: number
  /** Sum of `FoodNode.amount`. */
  foodUnits: number
  /** Sum of `FoodNode.capacity`. */
  foodCapacity: number
  /** Bushes with `amount === 0`. */
  emptyBushes: number
}

/** Stub from C0: the food figures are filled in by C3. */
export function summarizeWorld(world: WorldState): WorldSummary {
  const bushes = listResources(world).filter((resource) => resource.kind === 'food')
  return {
    population: Object.keys(world.humans).length,
    bushes: bushes.length,
    foodUnits: 0,
    foodCapacity: 0,
    emptyBushes: 0,
  }
}
