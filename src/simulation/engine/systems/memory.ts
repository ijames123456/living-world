import { resolveHeard } from '../../memory/heard'
import { observe, remember } from '../../memory/memory'
import type { Percepts } from '../../perception/perceive'
import { listHumans } from '../../selectors'
import { hasSolidShelters } from '../config'
import type { SimEvent, WorldState } from '../types'

export function memorySystem(
  world: WorldState,
  percepts: Map<string, Percepts>,
  events: SimEvent[],
): void {
  const solid = hasSolidShelters(world.config) ? world.map : undefined
  for (const human of listHumans(world)) {
    const { discoveries, met } = observe(
      human.memory,
      percepts.get(human.id)!,
      world.tick,
      world.config.experienceCapacity,
      solid,
    )
    for (const what of discoveries) {
      events.push({ tick: world.tick, type: 'human.discovered', actors: [human.id], data: { what } })
    }
    for (const other of met) {
      events.push({ tick: world.tick, type: 'human.met', actors: [human.id, other], data: {} })
    }

    // Hearsay is settled against what was just seen (V2, D-053).
    const { confirmed, refuted } = resolveHeard(
      human.memory,
      world.map,
      world.tick,
      world.config.social.knowledge,
    )
    for (const fact of confirmed) {
      remember(
        human.memory,
        { tick: world.tick, type: 'heard_confirmed', fromId: fact.fromId, what: fact.kind },
        world.config.experienceCapacity,
      )
      events.push({
        tick: world.tick,
        type: 'human.confirmed_knowledge',
        actors: [human.id, fact.fromId],
        data: { what: fact.kind },
      })
    }
    for (const fact of refuted) {
      remember(
        human.memory,
        { tick: world.tick, type: 'heard_wrong', fromId: fact.fromId, what: fact.kind },
        world.config.experienceCapacity,
      )
    }
  }
}
