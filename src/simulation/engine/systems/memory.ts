import { observe } from '../../memory/memory'
import type { Percepts } from '../../perception/perceive'
import { listHumans } from '../../selectors'
import type { SimEvent, WorldState } from '../types'

export function memorySystem(
  world: WorldState,
  percepts: Map<string, Percepts>,
  events: SimEvent[],
): void {
  for (const human of listHumans(world)) {
    const { discoveries, met } = observe(
      human.memory,
      percepts.get(human.id)!,
      world.tick,
      world.config.experienceCapacity,
    )
    for (const what of discoveries) {
      events.push({ tick: world.tick, type: 'human.discovered', actors: [human.id], data: { what } })
    }
    for (const other of met) {
      events.push({ tick: world.tick, type: 'human.met', actors: [human.id, other], data: {} })
    }
  }
}
