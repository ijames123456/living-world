import { listResources } from '../../selectors'
import type { WorldState } from '../types'

/**
 * Bushes and trees below capacity regrow one unit at a fixed interval, each kind at its
 * own rate. Water never runs out (D-010).
 */
export function resourceSystem(world: WorldState): void {
  const { foodRegrowTicks, woodRegrowTicks } = world.config
  for (const resource of listResources(world)) {
    if (resource.kind === 'water') continue
    if (resource.amount >= resource.capacity) {
      resource.regrowProgress = 0
      continue
    }
    resource.regrowProgress += 1
    const interval = resource.kind === 'food' ? foodRegrowTicks : woodRegrowTicks
    if (resource.regrowProgress >= interval) {
      resource.amount += 1
      resource.regrowProgress = 0
    }
  }
}
