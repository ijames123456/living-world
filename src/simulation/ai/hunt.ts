/** Deciding to hunt a deer in view (T-031d). Memory and percepts only. */
import { idle, type Activity } from '../human/activity'
import { manhattan } from '../../shared/utils/grid'
import type { DecisionInput } from './decide'
import { approachRoute } from './social'
import { begin, mapSize } from './targets'

/**
 * The deer in view with the shortest walk, ties to the first perceived, if food would fit.
 * @param input - What the human knows and perceives this tick.
 * @returns The deer's id and route, or null.
 */
export function huntTarget(input: DecisionInput): { id: string; path: NonNullable<ReturnType<typeof approachRoute>> } | null {
  if (input.self.inventory.food >= input.config.actions.inventoryCapacity) return null
  let best: ReturnType<typeof huntTarget> = null
  for (const { id, pos } of input.percepts.animals ?? []) {
    const path = approachRoute(input, pos)
    if (path && (!best || path.length < best.path.length)) best = { id, path }
  }
  return best
}

/**
 * The hunter on its way. Returns null to carry on, a new route, or idle to give up.
 * @param input - What the human knows and perceives this tick.
 * @returns The changed activity, idle, or null.
 */
export function continueHunt(input: DecisionInput): Activity | null {
  const { self, percepts, tick } = input
  const { activity } = self
  const seen = percepts.animals?.find((animal) => animal.id === activity.targetId)
  if (!seen) return idle(tick)
  if (manhattan(mapSize(input), self.position, seen.pos) <= 1) {
    return activity.path.length > 0 ? { ...activity, path: [], target: { ...self.position } } : null
  }
  if (activity.path.length > 0 && manhattan(mapSize(input), activity.target!, seen.pos) === 1) return null
  const path = approachRoute(input, seen.pos)
  if (!path) return idle(tick)
  return { ...begin(input, 'hunt', path, seen.id), startedTick: activity.startedTick, reason: activity.reason }
}
