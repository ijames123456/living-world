import { listHumans } from '../../selectors'
import type { Human, NeedKind, SimEvent, WorldState } from '../types'

const NEEDS: NeedKind[] = ['hunger', 'thirst', 'energy', 'social']

/**
 * Recomputes `status` from the needs and reports each newly critical one.
 *
 * @param world - The world, read for the tick and need settings.
 * @param human - The human; its `status` is changed.
 * @param events - Receives `human.need_critical` for each need not critical before.
 */
export function refreshStatus(world: WorldState, human: Human, events: SimEvent[]): void {
  const { criticalBelow, starvingSpeed } = world.config.needs
  const { needs, status } = human
  const critical = NEEDS.filter((need) => needs[need] < criticalBelow)
  for (const need of critical) {
    if (status.critical.includes(need)) continue
    events.push({
      tick: world.tick,
      type: 'human.need_critical',
      actors: [human.id],
      data: { need },
    })
  }
  status.critical = critical
  status.speedMultiplier =
    critical.includes('hunger') || critical.includes('thirst') ? starvingSpeed : 1
}

/**
 * Drains the needs of every human by one tick, not below 0, then refreshes its status. Energy
 * drains faster when hunger or thirst was already critical before this drain.
 *
 * @param world - The world; needs and status of its humans are changed.
 * @param events - Receives the newly critical needs.
 */
export function needsSystem(world: WorldState, events: SimEvent[]): void {
  const { drainPerTick, criticalBelow, starvingEnergyDrain } = world.config.needs
  for (const human of listHumans(world)) {
    const { needs } = human
    const starving = needs.hunger < criticalBelow || needs.thirst < criticalBelow
    for (const need of NEEDS) {
      const factor = need === 'energy' && starving ? starvingEnergyDrain : 1
      needs[need] = Math.max(0, needs[need] - drainPerTick[need] * factor)
    }
    refreshStatus(world, human, events)
  }
}
