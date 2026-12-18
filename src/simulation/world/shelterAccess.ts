/**
 * Who may rest in a shelter (docs/architecture/SHELTER_ACCESS.md R3, R4). Derived from the builder
 * and the life records, so nothing here is saved. Capacity is a separate check by the caller.
 * No random draw is made, and no answer depends on iteration order.
 */
import { hasShelterAccess } from '../engine/config'
import type { Structure, WorldState } from '../engine/types'
import { areKin, hasLivingKin } from '../human/kin'

type Owned = Pick<Structure, 'id' | 'builderId'>

export interface ShelterAccess {
  /** R3 and R4: true when `humanId` may rest in `shelter`. */
  mayRest(humanId: string, shelter: Owned): boolean
}

/**
 * Open (no builder), the builder, a kin of the builder, or anyone once the builder is dead and
 * no kin of the builder is alive. Access only widens: a human let in by the first three never
 * loses it, so nobody resting inside has to be sent out (SHELTER_ACCESS.md 8.5).
 */
function isBarred(world: WorldState, humanId: string, builderId: string, familyAlive: () => boolean): boolean {
  const records = world.population?.records
  if (records !== undefined && areKin(records, humanId, builderId)) return false
  if (builderId in world.humans) return true
  return familyAlive()
}

/**
 * The access rule for this tick, or null when `config.shelterAccess` is absent: callers then
 * behave exactly as before. Answers are cached per shelter and human, so build one per tick.
 */
export function createShelterAccess(world: WorldState): ShelterAccess | null {
  if (!hasShelterAccess(world.config)) return null
  const cache = new Map<string, boolean>()
  const livingKin = new Map<string, boolean>()
  // One scan of the living per dead builder, not one per human and shelter.
  const familyAliveOf = (builderId: string) => () => {
    let alive = livingKin.get(builderId)
    if (alive === undefined) {
      alive = hasLivingKin(world, builderId)
      livingKin.set(builderId, alive)
    }
    return alive
  }
  return {
    mayRest(humanId, { id, builderId }) {
      if (builderId === null || humanId === builderId) return true
      const key = `${id}|${humanId}`
      let barred = cache.get(key)
      if (barred === undefined) {
        barred = isBarred(world, humanId, builderId, familyAliveOf(builderId))
        cache.set(key, barred)
      }
      return !barred
    },
  }
}

/**
 * The ids of every shelter `humanId` may not rest in, for the AI (`DecisionInput.barredShelters`).
 * Empty when the feature is off.
 */
export function barredShelterIds(world: WorldState, access: ShelterAccess | null, humanId: string): Set<string> {
  const barred = new Set<string>()
  if (access === null) return barred
  for (const structure of Object.values(world.structures)) {
    if (!access.mayRest(humanId, structure)) barred.add(structure.id)
  }
  return barred
}
