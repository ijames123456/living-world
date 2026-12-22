import type { WorldState } from '../types'

/**
 * Declines given in this tick's decision phase, for the action phase of the same tick.
 * The decision phase only expresses the answer; the action phase records it once the
 * initiator is confirmed to be still inviting. Held outside the world state, so it is
 * never saved: a record from another tick is ignored.
 */
const declines = new WeakMap<WorldState, { tick: number; pairs: Set<string> }>()

/**
 * Starts a tick's decision phase with no declines on record.
 *
 * @param world - The world whose record is dropped.
 */
export function clearDeclines(world: WorldState): void {
  declines.delete(world)
}

/**
 * Builds the record key of one declined invitation.
 *
 * @param initiatorId - Who invited.
 * @param partnerId - Who declined.
 * @returns The key.
 */
const key = (initiatorId: string, partnerId: string) => `${initiatorId}>${partnerId}`

/**
 * Records a decline for this tick; a record from another tick is replaced.
 *
 * @param world - The world the record belongs to; it is not changed.
 * @param initiatorId - Who invited.
 * @param partnerId - Who declined.
 */
export function noteDecline(world: WorldState, initiatorId: string, partnerId: string): void {
  let record = declines.get(world)
  if (record?.tick !== world.tick) {
    record = { tick: world.tick, pairs: new Set() }
    declines.set(world, record)
  }
  record.pairs.add(key(initiatorId, partnerId))
}

/**
 * Whether `partnerId` declined `initiatorId`'s invitation in this tick's decision phase.
 *
 * @param world - The world, read for its tick.
 * @param initiatorId - Who invited.
 * @param partnerId - Who was invited.
 * @returns True when a decline is on record for this tick.
 */
export function wasDeclined(world: WorldState, initiatorId: string, partnerId: string): boolean {
  const record = declines.get(world)
  return record?.tick === world.tick && record.pairs.has(key(initiatorId, partnerId))
}
