/** Food changing hands in the action phase (D-069). World truth decides whether it happens. */
import type { Human, SimEvent, WorldState } from '../engine/types'
import { idle } from '../human/activity'
import { knowHuman, remember } from '../memory/memory'
import { clampAffinity } from './affinity'
import { manhattan } from '../../shared/utils/grid'
import { isInside } from '../world/shelters'

/**
 * A giver standing where its walk ended. Not beside the receiver yet: it waits for the next
 * decision to follow. A receiver that is no longer hungry or already carries food gets nothing.
 * Nor does one inside a solid shelter (D-080): the giver stops with nothing given or recorded.
 * The giver also goes idle when the receiver is gone, it has less than `sharing.minFood` food, or
 * after any attempt made beside the receiver.
 * @param world The world.
 * @param human The giver, whose activity is `share_food`.
 * @param events Receives `human.shared_food` when food changes hands.
 */
export function advanceShare(world: WorldState, human: Human, events: SimEvent[]): void {
  const { tick } = world
  const { sharing } = world.config.social
  const other = world.humans[human.activity.targetId!]
  if (!other || isInside(world, other) || human.inventory.food < sharing.minFood) {
    human.activity = idle(tick)
    return
  }
  if (manhattan(world.map, human.position, other.position) !== 1) return
  if (other.needs.hunger < sharing.hungryBelow && other.inventory.food === 0) give(world, human, other, events)
  human.activity = idle(tick)
}

/**
 * Moves one food from giver to receiver, raises affinity and familiarity on both sides and records it in both memories. A receiver that is gathering, hunting or exploring goes idle.
 * @param world The world, for the tick and the config.
 * @param giver The human who gives.
 * @param receiver The human who receives.
 * @param events Receives `human.shared_food`.
 */
function give(world: WorldState, giver: Human, receiver: Human, events: SimEvent[]): void {
  const { tick, config } = world
  const { sharing } = config.social
  giver.inventory.food -= 1
  receiver.inventory.food += 1
  // It has food now, so a walk to find some is pointless; its next decision eats.
  if (['gather', 'hunt', 'explore'].includes(receiver.activity.kind)) receiver.activity = idle(tick)

  const sides = [
    { self: giver, other: receiver, affinity: sharing.giverAffinity, type: 'gave_food' },
    { self: receiver, other: giver, affinity: sharing.receiverAffinity, type: 'received_food' },
  ] as const
  for (const side of sides) {
    const known = knowHuman(side.self.memory, side.other.id, tick, side.other.position)
    known.affinity = clampAffinity(known.affinity + side.affinity)
    known.familiarity = Math.min(100, known.familiarity + sharing.familiarity)
    known.lastSharedTick = tick
    remember(side.self.memory, { tick, type: side.type, withId: side.other.id }, config.experienceCapacity)
  }
  events.push({ tick, type: 'human.shared_food', actors: [giver.id, receiver.id], data: {} })
}
