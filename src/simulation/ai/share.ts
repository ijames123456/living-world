/** Deciding to give food to a hungry human (D-069). Memory and percepts only. */
import { idle, type Activity } from '../human/activity'
import { manhattan } from '../../shared/utils/grid'
import type { DecisionInput } from './decide'
import { approachRoute } from './social'
import { begin, mapSize } from './targets'

/**
 * Whether this human gave food to another less than `social.sharing.cooldownTicks` ago.
 * @param input - What the human knows and perceives this tick.
 * @param id - The other human's id.
 * @returns True while the cooldown lasts.
 */
export function sharedLately({ memory, tick, config }: DecisionInput, id: string): boolean {
  const last = memory.humans[id]?.lastSharedTick
  return last !== undefined && tick - last < config.social.sharing.cooldownTicks
}

/**
 * Hungry humans in view this one has food for and can reach, ordered as perceived (by id).
 * @param input - What the human knows and perceives this tick.
 * @returns Each one's id, route and affinity; empty when sharing is off or food is too low.
 */
export function shareTargets(input: DecisionInput): { id: string; path: ReturnType<typeof approachRoute>; affinity: number }[] {
  const { sharing } = input.config.social
  if (!sharing.enabled || input.self.inventory.food < sharing.minFood) return []
  return input.percepts.humans
    .filter((other) => other.hungry && !sharedLately(input, other.id))
    .map((other) => ({
      id: other.id,
      path: approachRoute(input, other.pos),
      affinity: input.memory.humans[other.id]?.affinity ?? 0,
    }))
    .filter((target) => target.path !== null)
}

/**
 * The giver on its way. Returns null to carry on, a new route, or idle to give up.
 * @param input - What the human knows and perceives this tick.
 * @returns The changed activity, idle, or null.
 */
export function continueShare(input: DecisionInput): Activity | null {
  const { self, percepts, tick, config } = input
  const { activity } = self
  const seen = percepts.humans.find((h) => h.id === activity.targetId)
  if (!seen?.hungry || self.inventory.food < config.social.sharing.minFood) return idle(tick)
  if (manhattan(mapSize(input), self.position, seen.pos) === 1) {
    return activity.path.length > 0 ? { ...activity, path: [], target: { ...self.position } } : null
  }
  if (activity.path.length > 0 && manhattan(mapSize(input), activity.target!, seen.pos) === 1) return null
  const path = approachRoute(input, seen.pos)
  if (!path) return idle(tick)
  return { ...begin(input, 'share_food', path, seen.id), startedTick: activity.startedTick }
}
