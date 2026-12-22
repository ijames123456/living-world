/**
 * Who may rest in a shelter (docs/architecture/SHELTER_ACCESS.md R3, R4, 9.4). Derived from the
 * builder, the guest list and the life records, so nothing here is saved. Capacity is a separate
 * check by the caller. No random draw is made, and no answer depends on iteration order.
 */
import { hasShelterAccess } from '../engine/config'
import type { Structure, WorldState } from '../engine/types'
import { areKin, coParentIndex, hasLivingKin, type CoParentIndex } from '../human/kin'

type Owned = Pick<Structure, 'id' | 'builderId' | 'guestIds'>
type Hosted = Pick<Structure, 'id' | 'builderId'>

export interface ShelterAccess {
  /** R3 and R4: true when `humanId` may rest in `shelter`. */
  mayRest(humanId: string, shelter: Owned): boolean
  /** Builder alive, or a living kin of the builder (R5). Never a guest: guests do not grant. */
  mayGrant(humanId: string, shelter: Hosted): boolean
  /** Beds a human may fill in `shelter`: all of them for family, fewer when kin beds are reserved. */
  placesFor(humanId: string, shelter: Owned): number
  /** Living ids that may grant `shelter`, cached per shelter. Empty for an open shelter. */
  hostsOf(shelter: Hosted): ReadonlySet<string>
}

/** The kin tests the access rule needs, sharing one lazy co-parent index. */
interface KinTests {
  /** True when `a` and `b` are kin by the life records. */
  kin(a: string, b: string): boolean
  /** True when a kin of the (dead) builder is alive, cached per builder. */
  familyAlive(builderId: string): boolean
}

/**
 * The access rule for this tick, or null when `config.shelterAccess` is absent: callers then
 * behave exactly as before. Answers are cached per shelter and human, so build one per tick. A
 * grant written later in the tick is not seen by this object: build a new one to read it.
 *
 * @param world - The world to read builders, guests and life records from.
 * @returns The access rule, or null when shelter owners are off.
 */
export function createShelterAccess(world: WorldState): ShelterAccess | null {
  if (!hasShelterAccess(world.config)) return null
  const hosts = new Map<string, ReadonlySet<string>>()
  const tests = kinTests(world)
  const family = familyTest(world, tests)
  /**
   * Whether `humanId` is alive and is the builder or the builder's kin.
   * @param humanId The human asking to grant.
   * @param shelter The shelter, read for its builder.
   * @returns True when the human may grant.
   */
  const mayGrant = (humanId: string, { builderId }: Hosted): boolean => {
    if (builderId === null || !(humanId in world.humans)) return false
    return humanId === builderId || tests.kin(humanId, builderId)
  }
  return {
    ...bedRules(world, family),
    mayGrant,
    /**
     * The living ids that may grant `shelter`, cached by shelter id.
     * @param shelter The shelter asked about.
     * @returns The cached set itself.
     */
    hostsOf(shelter) {
      let set = hosts.get(shelter.id)
      if (set === undefined) {
        set = new Set(shelter.builderId === null ? [] : Object.keys(world.humans).filter((id) => mayGrant(id, shelter)))
        hosts.set(shelter.id, set)
      }
      return set
    },
  }
}

/**
 * Builds the two bed rules of the access rule: who may rest, and how many beds they may fill.
 *
 * @param world - The world whose config is read.
 * @param family - A test that is true when a human is not barred from a shelter.
 * @returns The `mayRest` and `placesFor` rules.
 */
function bedRules(
  world: WorldState,
  family: (shelter: Owned, humanId: string) => boolean,
): Pick<ShelterAccess, 'mayRest' | 'placesFor'> {
  const reserved = world.config.shelterAccess?.kinReservedPlaces
  return {
    // With kin beds reserved nobody is barred outright: strangers only get fewer beds.
    /**
     * Whether `humanId` may rest in `shelter` (R3, R4).
     * @param humanId The human asking to rest.
     * @param shelter The shelter asked about.
     * @returns True when the human is family, or beds are only reserved.
     */
    mayRest: (humanId, shelter) => reserved !== undefined || family(shelter, humanId),
    /**
     * The beds `humanId` may fill in `shelter`.
     * @param humanId The human asking to rest.
     * @param shelter The shelter asked about.
     * @returns The capacity, less the reserved kin beds for a stranger, never below 0.
     */
    placesFor(humanId, shelter) {
      const capacity = world.config.shelterCapacity
      if (reserved === undefined || family(shelter, humanId)) return capacity
      return Math.max(0, capacity - reserved)
    },
  }
}

/**
 * Builds the kin tests over the life records of `world`.
 *
 * @param world - The world whose records and living humans are read.
 * @returns The kin test and the cached living-kin test.
 */
function kinTests(world: WorldState): KinTests {
  const livingKin = new Map<string, boolean>()
  // One scan of the records, and only when a kin test needs it (9.11 item 1).
  let coParents: CoParentIndex | undefined
  /**
   * The co-parent index, built on first use.
   * @returns The shared index.
   */
  const index = (): CoParentIndex => (coParents ??= coParentIndex(world.population?.records ?? {}))
  return {
    /**
     * Whether `a` and `b` are kin by the life records; false without records.
     * @param a First human id.
     * @param b Second human id.
     * @returns True for kin.
     */
    kin(a, b) {
      const records = world.population?.records
      return records !== undefined && areKin(records, a, b, index())
    },
    // One scan of the living per dead builder, not one per human and shelter.
    /**
     * Whether a kin of `builderId` is alive, cached per builder.
     * @param builderId The builder's id.
     * @returns True when living kin exist.
     */
    familyAlive(builderId) {
      let alive = livingKin.get(builderId)
      if (alive === undefined) {
        alive = hasLivingKin(world, builderId, index())
        livingKin.set(builderId, alive)
      }
      return alive
    },
  }
}

/**
 * Builds the family test, cached per shelter and human.
 *
 * @param world - The world whose living humans are read.
 * @param tests - The kin tests to use.
 * @returns A test that is true when `humanId` is not barred from `shelter`.
 */
function familyTest(world: WorldState, tests: KinTests): (shelter: Owned, humanId: string) => boolean {
  const cache = new Map<string, boolean>()
  return (shelter, humanId) => {
    const { id, builderId } = shelter
    if (builderId === null || humanId === builderId) return true
    const key = `${id}|${humanId}`
    let barred = cache.get(key)
    if (barred === undefined) {
      barred = isBarred(world, tests, shelter, humanId, builderId)
      cache.set(key, barred)
    }
    return !barred
  }
}

/**
 * The builder, a kin of the builder, a guest, or anyone once the builder is dead and no kin of
 * the builder is alive. Access only widens: a human let in never loses it, so nobody resting
 * inside has to be sent out (SHELTER_ACCESS.md 8.5). A guest keeps it after the builder dies.
 *
 * @param world - The world whose living humans are read.
 * @param tests - The kin tests to use.
 * @param shelter - The shelter, read for its guest list.
 * @param humanId - The human asking to rest.
 * @param builderId - The shelter's builder.
 * @returns True when `humanId` may not rest in `shelter`.
 */
function isBarred(world: WorldState, tests: KinTests, { guestIds }: Owned, humanId: string, builderId: string): boolean {
  if (tests.kin(humanId, builderId)) return false
  if (guestIds?.includes(humanId) === true) return false
  if (builderId in world.humans) return true
  return tests.familyAlive(builderId)
}

/**
 * The ids of every shelter `humanId` may not rest in, for the AI (`DecisionInput.barredShelters`).
 * Empty when the feature is off.
 *
 * @param world The world whose structures are checked.
 * @param access The access rule, or null when the feature is off.
 * @param humanId The human asked about.
 * @returns A new set of shelter ids.
 */
export function barredShelterIds(world: WorldState, access: ShelterAccess | null, humanId: string): Set<string> {
  const barred = new Set<string>()
  if (access === null) return barred
  for (const structure of Object.values(world.structures)) {
    if (!access.mayRest(humanId, structure)) barred.add(structure.id)
  }
  return barred
}
