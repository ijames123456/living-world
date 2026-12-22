/** Whole-world figures for the World Status panel. Read-only (D-013). */
import type { DeathCause, FoodNode, Shelter, WorldState } from './engine/types'
import { listResources, listWolves, shelterOccupancy, type Occupancy } from './selectors'

export interface WorldSummary {
  population: number
  bushes: number
  /** Sum of `FoodNode.amount`. */
  foodUnits: number
  /** Sum of `FoodNode.capacity`. */
  foodCapacity: number
  /** Bushes with `amount === 0`. */
  emptyBushes: number
  /** Everyone ever born or created, living or dead. 0 without a population. */
  everLived: number
  /** Deaths by cause. */
  deaths: Partial<Record<DeathCause, number>>
  /** Highest generation reached. 0 without a population. */
  highestGeneration: number
  /** True when a population world has no human left. */
  extinct: boolean
  /** Wolves alive; absent when the world has no wolves (T-043 C4). */
  wolves?: number
  /** Every shelter with who rests inside, in id order (D-080). */
  shelters: (Occupancy & Pick<Shelter, 'id' | 'pos' | 'size' | 'builderId'>)[]
}

/**
 * Counts the whole-world figures.
 *
 * @param world - The world to read.
 * @returns A new summary; `wolves` is set only when wolves are configured.
 */
export function summarizeWorld(world: WorldState): WorldSummary {
  const bushes = listResources(world).filter(
    (resource): resource is FoodNode => resource.kind === 'food',
  )
  const records = Object.values(world.population?.records ?? {})
  const deaths: Partial<Record<DeathCause, number>> = {}
  for (const { cause } of records) if (cause) deaths[cause] = (deaths[cause] ?? 0) + 1
  const summary: WorldSummary = {
    everLived: records.length,
    deaths,
    highestGeneration: records.reduce((best, record) => Math.max(best, record.generation), 0),
    extinct: world.population !== undefined && Object.keys(world.humans).length === 0,
    population: Object.keys(world.humans).length,
    bushes: bushes.length,
    foodUnits: bushes.reduce((sum, bush) => sum + bush.amount, 0),
    foodCapacity: bushes.reduce((sum, bush) => sum + bush.capacity, 0),
    emptyBushes: bushes.filter((bush) => bush.amount === 0).length,
    shelters: Object.entries(shelterOccupancy(world)).map(([id, occupancy]) => {
      const { pos, size, builderId } = world.structures[id]!
      return { id, pos: { ...pos }, size, builderId, ...occupancy }
    }),
  }
  if (world.config.wolves) summary.wolves = listWolves(world).length
  return summary
}
