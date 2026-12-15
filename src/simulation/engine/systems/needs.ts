import { listHumans } from '../../selectors'
import type { NeedKind, SimEvent, WorldState } from '../types'

const NEEDS: NeedKind[] = ['hunger', 'thirst', 'energy', 'social']

export function needsSystem(world: WorldState, events: SimEvent[]): void {
  const { drainPerTick, criticalBelow, starvingEnergyDrain, starvingSpeed } = world.config.needs
  for (const human of listHumans(world)) {
    const { needs, status } = human
    const starving = needs.hunger < criticalBelow || needs.thirst < criticalBelow
    for (const need of NEEDS) {
      const factor = need === 'energy' && starving ? starvingEnergyDrain : 1
      needs[need] = Math.max(0, needs[need] - drainPerTick[need] * factor)
    }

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
}
