import { listResources } from '../../selectors'
import type { WorldState } from '../types'

/** Bushes below capacity regrow one unit at a fixed interval. Water never runs out (D-010). */
export function resourceSystem(world: WorldState): void {
  for (const resource of listResources(world)) {
    if (resource.kind !== 'food') continue
    if (resource.amount >= resource.capacity) {
      resource.regrowProgress = 0
      continue
    }
    resource.regrowProgress += 1
    if (resource.regrowProgress >= world.config.foodRegrowTicks) {
      resource.amount += 1
      resource.regrowProgress = 0
    }
  }
}
