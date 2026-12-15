/** Invitations and conversations as they play out in the world (action phase). */
import type { TilePos } from '../../shared/utils/grid'
import type { Human, SimEvent, WorldState } from '../engine/types'
import { idle } from '../human/activity'
import { knowHuman, remember } from '../memory/memory'
import { affinityDelta, clampAffinity, compatibility } from './affinity'

/** Orders ids like `human-2` before `human-10`. */
export function compareIds(a: string, b: string): number {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)
}

export const manhattan = (a: TilePos, b: TilePos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)

const aimedAt = (human: Human, kind: Human['activity']['kind'], id: string) =>
  human.activity.kind === kind && human.activity.targetId === id

/**
 * The initiator has stopped next to the partner: invite once, then wait for the answer.
 * The partner answers on its own decision; this only reads the outcome.
 */
export function advanceSocialize(world: WorldState, human: Human, events: SimEvent[]): void {
  const { activity } = human
  const { tick } = world
  const partner = world.humans[activity.targetId!]
  if (!partner) {
    human.activity = idle(tick)
    return
  }
  const actors = [human.id, partner.id]
  const adjacent = manhattan(human.position, partner.position) === 1
  const accepted = aimedAt(partner, 'converse', human.id)
  const declined =
    !accepted && partner.memory.humans[human.id]?.lastInteractionTick === tick

  if (activity.workTicks === 0) {
    // In a mutual invitation the lower id walks over and invites; the higher id waits.
    const waits = aimedAt(partner, 'socialize', human.id) && compareIds(partner.id, human.id) < 0
    if (waits || !(adjacent || accepted || declined)) return
    events.push({ tick, type: 'human.invited', actors, data: {} })
  }
  activity.workTicks += 1

  if (accepted && adjacent) {
    human.activity = {
      ...activity,
      kind: 'converse',
      target: { ...human.position },
      path: [],
      seeking: true,
      workTicks: 0,
      startedTick: tick,
    }
    events.push({ tick, type: 'human.conversation_started', actors, data: {} })
    // The first conversation tick is this one, so a started conversation always has ticks.
    advanceConversation(world, human, events)
    return
  }
  if (declined) {
    knowHuman(human.memory, partner.id, tick, partner.position).lastInteractionTick = tick
    remember(
      human.memory,
      { tick, type: 'was_declined', withId: partner.id },
      world.config.experienceCapacity,
    )
    events.push({ tick, type: 'human.declined', actors: [partner.id, human.id], data: {} })
    human.activity = idle(tick)
    return
  }
  if (activity.workTicks > world.config.social.answerTimeoutTicks) {
    // No answer: give up quietly and leave the partner alone for a while.
    knowHuman(human.memory, partner.id, tick, partner.position).lastInteractionTick = tick
    human.activity = idle(tick)
  }
}

/**
 * One conversation tick. The initiator runs it while both are conversing with each
 * other side by side. The partner only steps in to end it when the initiator has left.
 */
export function advanceConversation(world: WorldState, human: Human, events: SimEvent[]): void {
  const { activity } = human
  const { social } = world.config
  const partner = world.humans[activity.targetId!]
  if (!partner) {
    human.activity = idle(world.tick)
    return
  }

  if (activity.seeking) {
    const together =
      aimedAt(partner, 'converse', human.id) && manhattan(human.position, partner.position) === 1
    if (!together) {
      endConversation(world, human, partner, activity.workTicks, false, events)
      return
    }
    for (const side of [human, partner]) {
      side.needs.social = Math.min(100, side.needs.social + social.gainPerTick)
    }
    activity.workTicks += 1
    partner.activity.workTicks = activity.workTicks
    if (activity.workTicks >= social.conversationTicks) {
      endConversation(world, human, partner, activity.workTicks, true, events)
    }
    return
  }

  // The partner who accepted. The initiator is still arriving or runs the conversation.
  const initiatorOn =
    aimedAt(partner, 'socialize', human.id) ||
    (aimedAt(partner, 'converse', human.id) && partner.activity.seeking)
  if (initiatorOn) return
  if (activity.workTicks > 0) {
    endConversation(world, partner, human, activity.workTicks, false, events)
  } else {
    human.activity = idle(world.tick)
  }
}

/** Applies the outcome to both memories, emits `human.conversed` and frees both humans. */
function endConversation(
  world: WorldState,
  initiator: Human,
  partner: Human,
  ticks: number,
  completed: boolean,
  events: SimEvent[],
): void {
  const { tick, config } = world
  const { social } = config
  const compat = compatibility(initiator.personality, partner.personality)
  const fraction = Math.min(1, ticks / social.conversationTicks)
  const pairs: [Human, Human][] = [
    [initiator, partner],
    [partner, initiator],
  ]
  const affinityChange = pairs.map(([self, other]) => {
    const known = knowHuman(self.memory, other.id, tick, other.position)
    const before = known.affinity
    known.affinity = clampAffinity(before + affinityDelta(compat, ticks, social, world.rng))
    known.familiarity = Math.min(100, known.familiarity + social.familiarityPerConversation * fraction)
    known.lastInteractionTick = tick
    const change = known.affinity - before
    remember(
      self.memory,
      { tick, type: 'conversed', withId: other.id, affinityChange: change },
      config.experienceCapacity,
    )
    return change
  }) as [number, number]

  events.push({
    tick,
    type: 'human.conversed',
    actors: [initiator.id, partner.id],
    data: { ticks, completed, affinityChange },
  })
  for (const [self, other] of pairs) {
    if (aimedAt(self, 'converse', other.id)) self.activity = idle(tick)
  }
}
