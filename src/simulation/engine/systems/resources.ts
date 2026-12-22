import { listResources } from '../../selectors'
import type { WorldState } from '../types'

/**
 * Bushes below capacity regrow one unit at a fixed interval. Water never runs out (D-010).
 * Felled trees do not grow back (D-073).
 *
 * @param world - The world; bush amounts and regrowth progress change.
 */
export function resourceSystem(world: WorldState): void {
  const { foodRegrowTicks } = world.config
  for (const resource of listResources(world)) {
    if (resource.kind === 'water') continue
    if (resource.amount >= resource.capacity) {
      resource.regrowProgress = 0
      continue
    }
    resource.regrowProgress += 1
    if (resource.regrowProgress >= foodRegrowTicks) {
      resource.amount += 1
      resource.regrowProgress = 0
    }
  }
}
