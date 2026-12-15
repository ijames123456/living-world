import { decide, type DecisionInput } from '../../ai/decide'
import { acceptInvitation, answerInvitation } from '../../ai/social'
import { remember } from '../../memory/memory'
import type { Percepts } from '../../perception/perceive'
import { listHumans } from '../../selectors'
import type { Human, WorldState } from '../types'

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
    const answer = stillInviting(world, answerInvitation(input), id)
    if (answer?.accept) {
      human.activity = acceptInvitation(input, answer.initiatorId)
      continue
    }
    if (answer) {
      // The initiator reads the 'declined' experience in the action phase and reports it.
      const known = memory.humans[answer.initiatorId]
      if (known) known.lastInteractionTick = world.tick
      remember(
        memory,
        { tick: world.tick, type: 'declined', withId: answer.initiatorId },
        world.config.experienceCapacity,
      )
    }
    const next = decide(input)
    if (next && !mustCloseConversation(world, human)) human.activity = next
  }
}

/**
 * The answer, unless its initiator has turned to something else earlier in this decision
 * loop: the percepts are from the start of the tick, so such an invitation is stale.
 */
function stillInviting<T extends { initiatorId: string }>(
  world: WorldState,
  answer: T | null,
  selfId: string,
): T | null {
  if (!answer) return null
  const initiator = world.humans[answer.initiatorId]
  const inviting =
    initiator?.activity.kind === 'socialize' && initiator.activity.targetId === selfId
  return inviting ? answer : null
}

/**
 * A human leaving a conversation whose partner has already left this tick stays one more
 * tick, so that its action ends the conversation once. Otherwise nobody would end it.
 */
function mustCloseConversation(world: WorldState, human: Human): boolean {
  const { kind, targetId, seeking, workTicks } = human.activity
  if (kind !== 'converse' || (!seeking && workTicks === 0)) return false
  const partner = world.humans[targetId!]
  if (!partner) return false
  const stillTalking =
    partner.activity.kind === 'converse' && partner.activity.targetId === human.id
  return !stillTalking
}
