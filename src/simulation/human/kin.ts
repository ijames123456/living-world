/**
 * Kinship from the life records (SHELTER_ACCESS.md 8.1). Records outlive the dead, so a dead
 * relative still counts. Nothing here draws a random number or depends on iteration order.
 */
import type { LifeRecord, WorldState } from '../engine/types'

type Records = Readonly<Record<string, LifeRecord | undefined>>

function parentIds(record: LifeRecord | undefined): string[] {
  if (record === undefined) return []
  return [record.motherId, record.fatherId].filter((id): id is string => id !== null)
}

/** Parents, and their parents. A missing record has no parents. */
function ancestorsOf(records: Records, id: string): Set<string> {
  const ancestors = new Set(parentIds(records[id]))
  for (const parent of [...ancestors]) {
    for (const grandparent of parentIds(records[parent])) ancestors.add(grandparent)
  }
  return ancestors
}

function shareParent(records: Records, a: string, b: string): boolean {
  const parentsOfB = new Set(parentIds(records[b]))
  return parentIds(records[a]).some((id) => parentsOfB.has(id))
}

function areCoParents(records: Records, a: string, b: string): boolean {
  return Object.values(records).some((record) => {
    if (record === undefined) return false
    const { motherId, fatherId } = record
    return (motherId === a && fatherId === b) || (motherId === b && fatherId === a)
  })
}

/**
 * Kin: parent and child, grandparent and grandchild, full or half siblings, and two humans who
 * share a child. False for the same id, so a caller handles "self" on its own.
 */
export function areKin(records: Records, a: string, b: string): boolean {
  if (a === b) return false
  if (ancestorsOf(records, a).has(b) || ancestorsOf(records, b).has(a)) return true
  return shareParent(records, a, b) || areCoParents(records, a, b)
}

/** True when a living human, not `id` itself, is kin to `id`. False without a population. */
export function hasLivingKin(world: Pick<WorldState, 'humans' | 'population'>, id: string): boolean {
  const records = world.population?.records
  if (records === undefined) return false
  return Object.values(world.humans).some((human) => human.id !== id && areKin(records, human.id, id))
}
