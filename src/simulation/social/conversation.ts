/** Invitations and conversations as they play out in the world (action phase). */
import type { SimConfig } from '../engine/config'
import type { Human, SimEvent, ToldOutcome, WorldState } from '../engine/types'
import { idle } from '../human/activity'
import { knowHuman, remember } from '../memory/memory'
import { affinityDelta, clampAffinity, compatibility } from './affinity'
import { shareKnowledge } from './knowledge'
import { manhattan } from '../../shared/utils/grid'
import { isInside } from '../world/shelters'
import { afterConversation } from './groups'
import { compareIds } from './pairs'
import { answerShelterRequest } from './shelterRequest'

/**
 * Length of the conversation between two humans that starts on `tick`: a whole number in
 * the configured range, from a hash of the pair and the tick. It draws nothing from the
 * seeded RNG, so other random outcomes of a seed do not move.
 * @param social Social settings, for the range of lengths.
 * @param idA One human id.
 * @param idB The other id; the order of the two does not matter.
 * @param tick Tick the conversation starts.
 * @returns The length in ticks.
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

/**
 * Planned length of the running conversation; older saves without one get the middle of the range.
 * @param human A human who is conversing.
 * @param social Social settings, for the range of lengths.
 * @returns The length in ticks.
 */
const plannedLength = (human: Human, social: SimConfig['social']) =>
  human.activity.conversationTicks ??
  Math.round((social.conversationTicksMin + social.conversationTicksMax) / 2)

/**
 * Tells whether a human is doing an activity of one kind aimed at one target.
 * @param human The human.
 * @param kind Activity kind to match.
 * @param id Target id to match.
 * @returns True when both match.
 */
const aimedAt = (human: Human, kind: Human['activity']['kind'], id: string) =>
  human.activity.kind === kind && human.activity.targetId === id

/**
 * Ends the initiator's Socialize without an answer and leaves the partner alone for a while.
 * @param world The world, for the tick.
 * @param human The initiator; it remembers the time of this attempt and goes idle.
 * @param partner The human it was aiming at; not changed.
 */
function giveUp(world: WorldState, human: Human, partner: Human): void {
  knowHuman(human.memory, partner.id, world.tick, partner.position).lastInteractionTick = world.tick
  human.activity = idle(world.tick)
}

/**
 * The same chase limit for a giver walking after a receiver (D-069).
 * @param world The world, for the tick and the chase limit.
 * @param human The giver, whose activity is `share_food`; goes idle when over the limit.
 * @returns True when the activity ended.
 */
function endLongShare(world: WorldState, human: Human): boolean {
  const { activity } = human
  if (world.tick - activity.startedTick <= world.config.social.maxChaseTicks) return false
  human.activity = idle(world.tick)
  return true
}

/**
 * Ends a Socialize whose initiator is still walking after `maxChaseTicks`, so that a
 * partner who keeps moving away is not chased forever. Ticks spent waiting next to the
 * partner for an answer (`workTicks`) do not count. A `share_food` activity ends on the same
 * limit, counted from its start. Returns whether it ended.
 * @param world The world.
 * @param human The human who may be chasing; goes idle when over the limit.
 * @returns True when a Socialize or `share_food` activity ended.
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
 * @param world The world.
 * @param human The initiator, whose activity is `socialize`.
 * @param events Receives the invitation, conversation and decline events.
 * @param partnerDeclined Whether the partner declined this tick.
 */
export function advanceSocialize(
  world: WorldState,
  human: Human,
  events: SimEvent[],
  partnerDeclined: boolean,
): void {
  const partner = world.humans[human.activity.targetId!]
  if (!partner) {
    human.activity = idle(world.tick)
    return
  }
  if (isInside(world, partner)) {
    // The partner went into a solid shelter (D-080): nobody answers through the wall, so the
    // initiator gives up quietly, as when no answer comes.
    giveUp(world, human, partner)
    return
  }
  const adjacent = manhattan(world.map, human.position, partner.position) === 1
  const accepted = aimedAt(partner, 'converse', human.id)
  const declined = !accepted && partnerDeclined
  if (!inviteOrWait(world, human, partner, events, adjacent || accepted || declined)) return

  if (accepted && adjacent) {
    startConversation(world, human, partner, events)
    return
  }
  if (declined) {
    recordDecline(world, human, partner, events)
    return
  }
  if (human.activity.workTicks > world.config.social.answerTimeoutTicks) {
    // No answer: give up quietly.
    giveUp(world, human, partner)
  }
}

/**
 * Invites the partner once, when the initiator is next to it or already has an answer, then
 * counts one more tick waited.
 * @param world The world, for the tick.
 * @param human The initiator.
 * @param partner The human invited.
 * @param events Receives `human.invited` on the first tick.
 * @param answerable Whether the two are side by side, or the partner has accepted or declined.
 * @returns False when the initiator has not invited yet and must keep walking or waiting.
 */
function inviteOrWait(world: WorldState, human: Human, partner: Human, events: SimEvent[], answerable: boolean): boolean {
  const { activity } = human
  if (activity.workTicks === 0) {
    // In a mutual invitation the lower id walks over and invites; the higher id waits.
    const waits = aimedAt(partner, 'socialize', human.id) && compareIds(partner.id, human.id) < 0
    if (waits || !answerable) return false
    events.push({ tick: world.tick, type: 'human.invited', actors: [human.id, partner.id], data: {} })
  }
  activity.workTicks += 1
  return true
}

/**
 * The partner accepted and stands beside the initiator: both start conversing, and the first
 * conversation tick runs now.
 * @param world The world.
 * @param human The initiator.
 * @param partner The partner who accepted.
 * @param events Receives `human.conversation_started` and what the first tick emits.
 */
function startConversation(world: WorldState, human: Human, partner: Human, events: SimEvent[]): void {
  const { tick } = world
  const length = conversationLength(world.config.social, human.id, partner.id, tick)
  human.activity = {
    ...human.activity,
    kind: 'converse',
    target: { ...human.position },
    path: [],
    seeking: true,
    workTicks: 0,
    startedTick: tick,
    conversationTicks: length,
  }
  partner.activity.conversationTicks = length
  events.push({ tick, type: 'human.conversation_started', actors: [human.id, partner.id], data: {} })
  // The first conversation tick is this one, so a started conversation always has ticks.
  advanceConversation(world, human, events)
}

/**
 * Records the partner's refusal in both memories, emits `human.declined` and frees the initiator.
 * @param world The world.
 * @param human The initiator.
 * @param partner The partner who declined.
 * @param events Receives `human.declined`.
 */
function recordDecline(world: WorldState, human: Human, partner: Human, events: SimEvent[]): void {
  const { tick } = world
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
}

/**
 * One conversation tick. The initiator runs it while both are conversing with each
 * other side by side. The partner only steps in to end it when the initiator has left.
 * @param world The world; needs, memories and activities of both may change, and ending draws from `world.rng`.
 * @param human Either side, whose activity is `converse`.
 * @param events Receives what ending the conversation emits.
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
 * @param world The world; ending draws from `world.rng`.
 * @param human Either side of the conversation.
 * @param events Receives what ending the conversation emits.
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

/**
 * Applies the outcome to both memories, emits `human.conversed` and frees both humans.
 * @param world The world.
 * @param initiator The human who invited.
 * @param partner The human who accepted.
 * @param ticks Ticks the conversation ran.
 * @param length Its planned length in ticks.
 * @param completed Whether it ran to its planned length.
 * @param events Receives `human.shared_knowledge`, `human.conversed` and a shelter answer or group change.
 */
function endConversation(
  world: WorldState,
  initiator: Human,
  partner: Human,
  ticks: number,
  length: number,
  completed: boolean,
  events: SimEvent[],
): void {
  const { tick } = world
  const pairs: [Human, Human][] = [
    [initiator, partner],
    [partner, initiator],
  ]
  // Affinity first: its random draws come before the ones that choose facts (D-053).
  const affinityChange = changeAffinity(world, pairs, ticks, length)

  const knowledge = world.config.social.knowledge
  const told = knowledge.enabled && Math.min(1, ticks / length) >= knowledge.minConversationFraction
  const outcomes: ToldOutcome[] = []
  const bonus: [number, number] = told ? shareKnowledge(world, initiator, partner, events, outcomes) : [0, 0]
  rememberConversation(world, pairs, bonus, affinityChange)

  events.push({
    tick,
    type: 'human.conversed',
    actors: [initiator.id, partner.id],
    data: { ticks, completed, affinityChange, ...(told ? { told: outcomes as [ToldOutcome, ToldOutcome] } : {}) },
  })
  // The request is read before the humans go idle, which clears it (SHELTER_ACCESS.md 9.3).
  if (completed) {
    answerShelterRequest(world, initiator, partner, events)
    afterConversation(world, initiator, partner, events)
  }
  for (const [self, other] of pairs) {
    if (aimedAt(self, 'converse', other.id)) self.activity = idle(tick)
  }
}

/**
 * Applies the conversation to how each side knows the other: affinity (one random draw per
 * side, initiator first), familiarity in proportion to the part of the planned length talked,
 * and the time of the last interaction.
 * @param world The world, for the tick, the social config and the random stream.
 * @param pairs `[self, other]` for the initiator, then for the partner.
 * @param ticks Ticks the conversation ran.
 * @param length Its planned length in ticks.
 * @returns The affinity change of each side, in the order of `pairs`.
 */
function changeAffinity(world: WorldState, pairs: [Human, Human][], ticks: number, length: number): [number, number] {
  const { tick } = world
  const { social } = world.config
  const [initiator, partner] = pairs[0]!
  const compat = compatibility(initiator.personality, partner.personality)
  const fraction = Math.min(1, ticks / length)
  return pairs.map(([self, other]) => {
    const known = knowHuman(self.memory, other.id, tick, other.position)
    const before = known.affinity
    known.affinity = clampAffinity(before + affinityDelta(compat, ticks, length, social, world.rng))
    known.familiarity = Math.min(100, known.familiarity + social.familiarityPerConversation * fraction)
    known.lastInteractionTick = tick
    return known.affinity - before
  }) as [number, number]
}

/**
 * Adds the affinity each side gained for new facts and writes a `conversed` experience to both
 * memories.
 * @param world The world, for the tick and the experience capacity.
 * @param pairs `[self, other]` for the initiator, then for the partner.
 * @param bonus Affinity each side gains for new facts heard, in the order of `pairs`.
 * @param affinityChange The affinity change of each side so far; the bonus actually applied is added to it.
 */
function rememberConversation(
  world: WorldState,
  pairs: [Human, Human][],
  bonus: [number, number],
  affinityChange: [number, number],
): void {
  const { tick, config } = world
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
}
