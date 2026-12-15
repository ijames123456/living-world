import { decide, type DecisionInput } from '../../ai/decide'
import { acceptInvitation, answerInvitation } from '../../ai/social'
import { remember } from '../../memory/memory'
import type { Percepts } from '../../perception/perceive'
import { listHumans } from '../../selectors'
import type { WorldState } from '../types'

export function decisionSystem(world: WorldState, percepts: Map<string, Percepts>): void {
  for (const human of listHumans(world)) {
    const { id, personality, needs, position, inventory, status, activity, memory } = human
    const input: DecisionInput = {
      self: { id, personality, needs, position, inventory, status, activity },
      percepts: percepts.get(id)!,
      memory,
      config: world.config,
      tick: world.tick,
      rng: world.rng,
    }
    const answer = answerInvitation(input)
    if (answer?.accept) {
      human.activity = acceptInvitation(input, answer.initiatorId)
      continue
    }
    if (answer) {
      // The initiator reads this in the action phase and reports the decline.
      const known = memory.humans[answer.initiatorId]
      if (known) known.lastInteractionTick = world.tick
      remember(
        memory,
        { tick: world.tick, type: 'declined', withId: answer.initiatorId },
        world.config.experienceCapacity,
      )
    }
    const next = decide(input)
    if (next) human.activity = next
  }
}
