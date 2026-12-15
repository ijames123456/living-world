import { decide } from '../../ai/decide'
import type { Percepts } from '../../perception/perceive'
import { listHumans } from '../../selectors'
import type { WorldState } from '../types'

export function decisionSystem(world: WorldState, percepts: Map<string, Percepts>): void {
  for (const human of listHumans(world)) {
    const { id, personality, needs, position, inventory, status, activity, memory } = human
    const next = decide({
      self: { id, personality, needs, position, inventory, status, activity },
      percepts: percepts.get(id)!,
      memory,
      config: world.config,
      tick: world.tick,
      rng: world.rng,
    })
    if (next) human.activity = next
  }
}
