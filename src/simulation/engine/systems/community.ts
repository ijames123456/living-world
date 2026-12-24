import { listHumans } from '../../selectors'
import { reviewGroup } from '../../social/groups'
import type { SimEvent, WorldState } from '../types'

/**
 * Runs the daily group review of every human that is due, in id order (V3_COMMUNITIES.md section
 * 4). Directly after `memorySystem`, so whoever is in view now counts as seen. Does nothing when
 * `config.communities` is absent.
 *
 * @param world - The world; only the humans' memories change.
 * @param events - The events of this tick; new ones are added at the end.
 */
export function communitySystem(world: WorldState, events: SimEvent[]): void {
  if (!world.config.communities) return
  for (const human of listHumans(world)) reviewGroup(world, human, events)
}
