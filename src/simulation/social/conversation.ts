/** Invitations and conversations as they play out in the world (action phase). */
import type { SimConfig } from '../engine/config'
import type { Human, SimEvent, ToldOutcome, WorldState } from '../engine/types'
import { idle } from '../human/activity'
import { knowHuman, remember } from '../memory/memory'
import { affinityDelta, clampAffinity, compatibility } from './affinity'
import { shareKnowledge } from './knowledge'
import { manhattan } from '../../shared/utils/grid'
import { isInside } from '../world/shelters'
import { compareIds } from './pairs'
import { answerShelterRequest } from './shelterRequest'

/**
 * Length of the conversation between two humans that starts on `tick`: a whole number in
 * the configured range, from a hash of the pair and the tick. It draws nothing from the
 * seeded RNG, so other random outcomes of a seed do not move.
 */
export function conversationLength(
  { conversationTicksMin: min, conversationTicksMax: max }: SimConfig['social'],
  idA: string,
  idB: string,
  tick: number,
): number {
  const [first, second] = compareIds(idA, idB) < 0 ? [idA, idB] : [idB, idA]
  let h = 2166136261
  for (const char of `${first}|${second}|${tick}`) {
    h = Math.imul(h ^ char.codePointAt(0)!, 16777619)
  }
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  const unit = ((h ^ (h >>> 16)) >>> 0) / 4294967296
  return min + Math.floor(unit * (max - min + 1))
}

/** Planned length of the running conversation; older saves without one get the middle of the range. */
const plannedLength = (human: Human, social: SimConfig['social']) =>
  human.activity.conversationTicks ??
  Math.round((social.conversationTicksMin + social.conversationTicksMax) / 2)

const aimedAt = (human: Human, kind: Human['activity']['kind'], id: string) =>
  human.activity.kind === kind && human.activity.targetId === id

/** Ends the initiator's Socialize without an answer and leaves the partner alone for a while. */
function giveUp(world: WorldState, human: Human, partner: Human): void {
  knowHuman(human.memory, partner.id, world.tick, partner.position).lastInteractionTick = world.tick
  human.activity = idle(world.tick)
}

/** The same chase limit for a giver walking after a receiver (D-069). */
function endLongShare(world: WorldState, human: Human): boolean {
  const { activity } = human
  if (world.tick - activity.startedTick <= world.config.social.maxChaseTicks) return false
  human.activity = idle(world.tick)
  return true
}

/**
 * Ends a Socialize whose initiator is still walking after `maxChaseTicks`, so that a
 * partner who keeps moving away is not chased forever. Ticks spent waiting next to the
 * partner for an answer (`workTicks`) do not count. Returns whether it ended.
 */
export function endLongChase(world: WorldState, human: Human): boolean {
  const { activity } = human
  if (activity.kind === 'share_food') return endLongShare(world, human)
  if (activity.kind !== 'socialize' || activity.path.length === 0) return false
  const chasing = world.tick - activity.startedTick - activity.workTicks
  if (chasing <= world.config.social.maxChaseTicks) return false
  const partner = world.humans[activity.targetId!]
  if (partner) giveUp(world, human, partner)
  else human.activity = idle(world.tick)
  return true
}

/**
 * The initiator has stopped next to the partner: invite once, then wait for the answer.
 * The partner answers on its own decision; this only reads the outcome. `partnerDeclined`
 * is the partner's answer from this tick's decision phase, which is recorded here, on
 * both sides, only because the initiator is confirmed to be still inviting.
 */
export function advanceSocialize(
  world: WorldState,
  human: Human,
  events: SimEvent[],
  partnerDeclined: boolean,
): void {
  const { activity } = human
  const { tick } = world
  const partner = world.humans[activity.targetId!]
  if (!partner) {
    human.activity = idle(tick)
    return
  }
  if (isInside(world, partner)) {
    // The partner went into a solid shelter (D-080): nobody answers through the wall, so the
    // initiator gives up quietly, as when no answer comes.
    giveUp(world, human, partner)
    return
  }
  const actors = [human.id, partner.id]
  const adjacent = manhattan(world.map, human.position, partner.position) === 1
  const accepted = aimedAt(partner, 'converse', human.id)
  const declined = !accepted && partnerDeclined

  if (activity.workTicks === 0) {
    // In a mutual invitation the lower id walks over and invites; the higher id waits.
    const waits = aimedAt(partner, 'socialize', human.id) && compareIds(partner.id, human.id) < 0
    if (waits || !(adjacent || accepted || declined)) return
    events.push({ tick, type: 'human.invited', actors, data: {} })
  }
  activity.workTicks += 1

  if (accepted && adjacent) {
    const length = conversationLength(world.config.social, human.id, partner.id, tick)
    human.activity = {
      ...activity,
      kind: 'converse',
      target: { ...human.position },
      path: [],
      seeking: true,
      workTicks: 0,
      startedTick: tick,
      conversationTicks: length,
    }
    partner.activity.conversationTicks = length
    events.push({ tick, type: 'human.conversation_started', actors, data: {} })
    // The first conversation tick is this one, so a started conversation always has ticks.
    advanceConversation(world, human, events)
    return
  }
  if (declined) {
    knowHuman(partner.memory, human.id, tick, human.position).lastInteractionTick = tick
    remember(
      partner.memory,
      { tick, type: 'declined', withId: human.id },
      world.config.experienceCapacity,
    )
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
    // No answer: give up quietly.
    giveUp(world, human, partner)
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
      aimedAt(partner, 'converse', human.id) && manhattan(world.map, human.position, partner.position) === 1
    if (!together) {
      endConversation(world, human, partner, activity.workTicks, plannedLength(human, social), false, events)
      return
    }
    for (const side of [human, partner]) {
      side.needs.social = Math.min(100, side.needs.social + social.gainPerTick)
    }
    activity.workTicks += 1
    partner.activity.workTicks = activity.workTicks
    if (activity.workTicks >= plannedLength(human, social)) {
      endConversation(world, human, partner, activity.workTicks, plannedLength(human, social), true, events)
    }
    return
  }

  // The partner who accepted. The initiator is still arriving or runs the conversation.
  const initiatorOn =
    aimedAt(partner, 'socialize', human.id) ||
    (aimedAt(partner, 'converse', human.id) && partner.activity.seeking)
  if (initiatorOn) return
  if (activity.workTicks > 0) {
    endConversation(world, partner, human, activity.workTicks, plannedLength(human, social), false, events)
  } else {
    human.activity = idle(world.tick)
  }
}

/**
 * Ends the conversation `human` is in, as interrupted (`move_human`, D-078). Does nothing
 * when the two are not conversing with each other.
 */
export function interruptConversation(world: WorldState, human: Human, events: SimEvent[]): void {
  const { kind, targetId, seeking } = human.activity
  if (kind !== 'converse') return
  const partner = world.humans[targetId!]
  if (!partner || !aimedAt(partner, 'converse', human.id)) return
  const [initiator, other] = seeking ? [human, partner] : [partner, human]
  const length = plannedLength(initiator, world.config.social)
  endConversation(world, initiator, other, initiator.activity.workTicks, length, false, events)
}

/** Applies the outcome to both memories, emits `human.conversed` and frees both humans. */
function endConversation(
  world: WorldState,
  initiator: Human,
  partner: Human,
  ticks: number,
  length: number,
  completed: boolean,
  events: SimEvent[],
): void {
  const { tick, config } = world
  const { social } = config
  const compat = compatibility(initiator.personality, partner.personality)
  const fraction = Math.min(1, ticks / length)
  const pairs: [Human, Human][] = [
    [initiator, partner],
    [partner, initiator],
  ]
  // Affinity first: its random draws come before the ones that choose facts (D-053).
  const affinityChange = pairs.map(([self, other]) => {
    const known = knowHuman(self.memory, other.id, tick, other.position)
    const before = known.affinity
    known.affinity = clampAffinity(before + affinityDelta(compat, ticks, length, social, world.rng))
    known.familiarity = Math.min(100, known.familiarity + social.familiarityPerConversation * fraction)
    known.lastInteractionTick = tick
    return known.affinity - before
  }) as [number, number]

  const knowledge = social.knowledge
  const told = knowledge.enabled && fraction >= knowledge.minConversationFraction
  const outcomes: ToldOutcome[] = []
  const bonus: [number, number] = told ? shareKnowledge(world, initiator, partner, events, outcomes) : [0, 0]
  pairs.forEach(([self, other], side) => {
    const known = knowHuman(self.memory, other.id, tick, other.position)
    const before = known.affinity
    known.affinity = clampAffinity(before + bonus[side]!)
    affinityChange[side]! += known.affinity - before
    remember(
      self.memory,
      { tick, type: 'conversed', withId: other.id, affinityChange: affinityChange[side]! },
      config.experienceCapacity,
    )
  })

  events.push({
    tick,
    type: 'human.conversed',
    actors: [initiator.id, partner.id],
    data: { ticks, completed, affinityChange, ...(told ? { told: outcomes as [ToldOutcome, ToldOutcome] } : {}) },
  })
  // The request is read before the humans go idle, which clears it (SHELTER_ACCESS.md 9.3).
  if (completed) answerShelterRequest(world, initiator, partner, events)
  for (const [self, other] of pairs) {
    if (aimedAt(self, 'converse', other.id)) self.activity = idle(tick)
  }
}
