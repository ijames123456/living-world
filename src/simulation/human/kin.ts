/**
 * Kinship from the life records (SHELTER_ACCESS.md 8.1). Records outlive the dead, so a dead
 * relative still counts. Nothing here draws a random number or depends on iteration order.
 */
import type { LifeRecord, WorldState } from '../engine/types'

type Records = Readonly<Record<string, LifeRecord | undefined>>

/**
 * Lists the parents named in a life record, mother first.
 * @param record The record, if there is one.
 * @returns The parent ids; empty without a record or parents.
 */
function parentIds(record: LifeRecord | undefined): string[] {
  if (record === undefined) return []
  return [record.motherId, record.fatherId].filter((id): id is string => id !== null)
}

/**
 * Parents, and their parents. A missing record has no parents.
 * @param records The life records.
 * @param id Whose ancestors.
 * @returns A new set of parent and grandparent ids.
 */
function ancestorsOf(records: Records, id: string): Set<string> {
  const parents = parentIds(records[id])
  const ancestors = new Set(parents)
  // Loop over the array, not the set: the set grows in the loop and the new ids must not be visited.
  for (const parent of parents) {
    for (const grandparent of parentIds(records[parent])) ancestors.add(grandparent)
  }
  return ancestors
}

/**
 * Tells whether two humans have at least one parent in common.
 * @param records The life records.
 * @param a One human id.
 * @param b The other id.
 * @returns True for full or half siblings, and for a human with parents compared with itself.
 */
function shareParent(records: Records, a: string, b: string): boolean {
  const parentsOfB = new Set(parentIds(records[b]))
  return parentIds(records[a]).some((id) => parentsOfB.has(id))
}

/** Each human with every other human it shares a child with (SHELTER_ACCESS.md 9.11 item 1). */
export type CoParentIndex = ReadonlyMap<string, ReadonlySet<string>>

/**
 * One scan of the records. Build it once and pass it to `areKin`, which then never scans.
 * @param records The life records.
 * @returns A new index; records added later are not in it.
 */
export function coParentIndex(records: Records): CoParentIndex {
  const index = new Map<string, Set<string>>()
  /**
   * Adds one direction of a co-parent pair to the index being built.
   * @param from Id that gets the entry.
   * @param to Id of its co-parent.
   */
  const link = (from: string, to: string) => {
    const set = index.get(from) ?? new Set<string>()
    set.add(to)
    index.set(from, set)
  }
  for (const record of Object.values(records)) {
    if (record === undefined || record.motherId === null || record.fatherId === null) continue
    link(record.motherId, record.fatherId)
    link(record.fatherId, record.motherId)
  }
  return index
}

/**
 * Tells whether a record names the two humans as the mother and father of a child.
 * @param records The life records.
 * @param a One human id.
 * @param b The other id.
 * @param index Co-parent index of the records; without it every record is scanned.
 * @returns True when they share a child.
 */
function areCoParents(records: Records, a: string, b: string, index?: CoParentIndex): boolean {
  if (index !== undefined) return index.get(a)?.has(b) === true
  return Object.values(records).some((record) => {
    if (record === undefined) return false
    const { motherId, fatherId } = record
    return (motherId === a && fatherId === b) || (motherId === b && fatherId === a)
  })
}

/**
 * Kin: parent and child, grandparent and grandchild, full or half siblings, and two humans who
 * share a child. False for the same id, so a caller handles "self" on its own. Without `index` the
 * co-parent test scans every record; a caller that asks often passes `coParentIndex(records)`.
 * @param records The life records.
 * @param a One human id.
 * @param b The other id.
 * @param index Co-parent index of `records`, if the caller has one.
 * @returns True when the two are kin.
 */
export function areKin(records: Records, a: string, b: string, index?: CoParentIndex): boolean {
  if (a === b) return false
  if (ancestorsOf(records, a).has(b) || ancestorsOf(records, b).has(a)) return true
  return shareParent(records, a, b) || areCoParents(records, a, b, index)
}

/**
 * True when a living human, not `id` itself, is kin to `id`. False without a population.
 * @param world The living humans and the life records.
 * @param id Whose kin to look for; it may be dead.
 * @param index Co-parent index of the records, if the caller has one.
 * @returns True when at least one living human is kin.
 */
export function hasLivingKin(world: Pick<WorldState, 'humans' | 'population'>, id: string, index?: CoParentIndex): boolean {
  const records = world.population?.records
  if (records === undefined) return false
  return Object.values(world.humans).some((human) => human.id !== id && areKin(records, human.id, id, index))
}
