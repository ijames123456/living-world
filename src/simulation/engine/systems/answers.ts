import type { WorldState } from '../types'

/**
 * Declines given in this tick's decision phase, for the action phase of the same tick.
 * The decision phase only expresses the answer; the action phase records it once the
 * initiator is confirmed to be still inviting. Held outside the world state, so it is
 * never saved: a record from another tick is ignored.
 */
const declines = new WeakMap<WorldState, { tick: number; pairs: Set<string> }>()

/** Starts a tick's decision phase with no declines on record. */
export function clearDeclines(world: WorldState): void {
  declines.delete(world)
}

const key = (initiatorId: string, partnerId: string) => `${initiatorId}>${partnerId}`

export function noteDecline(world: WorldState, initiatorId: string, partnerId: string): void {
  let record = declines.get(world)
  if (!record || record.tick !== world.tick) {
    record = { tick: world.tick, pairs: new Set() }
    declines.set(world, record)
  }
  record.pairs.add(key(initiatorId, partnerId))
}

/** Whether `partnerId` declined `initiatorId`'s invitation in this tick's decision phase. */
export function wasDeclined(world: WorldState, initiatorId: string, partnerId: string): boolean {
  const record = declines.get(world)
  return record?.tick === world.tick && record.pairs.has(key(initiatorId, partnerId))
}
