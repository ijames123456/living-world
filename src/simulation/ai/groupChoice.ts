/**
 * What one human decides about its group (V3_COMMUNITIES.md section 4, D-104). Pure functions over
 * the human's own memory and what the other side says aloud; the world is deliberately absent
 * (D-016). `social/groups.ts` applies a change only when both sides chose it.
 */
import { compareStrings } from '../../shared/utils/compare'
import type { TilePos } from '../../shared/utils/grid'
import type { CommunitiesConfig } from '../engine/config'
import type { HumanMemory } from '../memory/memory'
import type { GroupBelief } from '../memory/groupBelief'
import type { DecisionInput } from './decide'

/** Everything a group decision may use. Only called with `config.communities` set. */
export type GroupInput = Pick<DecisionInput, 'self' | 'memory' | 'config' | 'tick'>

/** A group as one member describes it aloud. */
export interface SpokenGroup {
  id: string
  home: TilePos
  /** Tick of confirmation of each member the speaker confirmed first-hand (1 hop, so no hearsay). */
  members: Record<string, number>
}

/** What one side of a conversation says aloud about its membership. */
export interface GroupTalk {
  speakerId: string
  /** In no group, or no longer content with its own. */
  open: boolean
  /** Its group is still under the size it is comfortable with. False without a group. */
  hasRoom: boolean
  /** Absent when it is in no group. */
  group?: SpokenGroup
}

/**
 * What one side chose: found a new group, break away together, join the other's group, take the
 * other into its own, or change nothing.
 */
export type GroupChoice = 'found' | 'split' | 'join' | 'welcome' | 'none'

/**
 * The affinity this human needs to want someone: lower for the more sociable.
 * @param self The human who decides.
 * @param communities The communities settings.
 * @returns The affinity threshold.
 */
function affinityThreshold(self: GroupInput['self'], communities: CommunitiesConfig): number {
  return communities.joinAffinity + (0.5 - self.personality.sociability) * communities.sociabilitySpread
}

/**
 * Whether this human wants to share a group with another: liked and familiar enough.
 * @param input What the human knows.
 * @param otherId The other human.
 * @returns True at or above both thresholds.
 */
export function wants({ self, memory, config }: GroupInput, otherId: string): boolean {
  const communities = config.communities!
  const known = memory.humans[otherId]
  if (!known) return false
  return known.affinity >= affinityThreshold(self, communities) && known.familiarity >= communities.joinFamiliarity
}

/**
 * How far the believed size of the group, this human included, is over the size it is comfortable with.
 * @param input What the human knows.
 * @param group Its own group.
 * @returns Positive when the group feels too big, negative when it has room.
 */
function sizeOverComfort({ self, config }: GroupInput, group: GroupBelief): number {
  const { comfortBase, comfortPerSociability } = config.communities!
  return Object.keys(group.members).length + 1 - (comfortBase + comfortPerSociability * self.personality.sociability)
}

/**
 * Whether this human has talked with the one remembered here.
 * @param known What it remembers of that human, if anything.
 * @returns True after an interaction that raised familiarity.
 */
function hasTalked(known: HumanMemory | undefined): boolean {
  // NOSONAR S6582: with `?.` an unknown human would pass, as `undefined !== null`.
  return known !== undefined && known.lastInteractionTick !== null && known.familiarity > 0
}

/**
 * Whether the group feels cold: mean affinity to the members this human has talked with is under
 * `leaveBelow`. Declining or being declined is an interaction without familiarity, so it does not
 * count as talking. A group with no such member is not cold.
 * @param input What the human knows.
 * @param group Its own group.
 * @returns True when the group feels cold.
 */
function feelsCold({ memory, config }: GroupInput, group: GroupBelief): boolean {
  // Sorted, so the sum does not depend on the order in which members were learned.
  const ids = Object.keys(group.members).sort(compareStrings)
  const talkedWith = ids
    .map((id) => memory.humans[id])
    .filter((known): known is HumanMemory => hasTalked(known))
  if (talkedWith.length === 0) return false
  const total = talkedWith.reduce((sum, known) => sum + known.affinity, 0)
  return total / talkedWith.length < config.communities!.leaveBelow
}

/**
 * Whether this human is open to a new group: it has none, or its own feels too big or cold.
 * @param input What the human knows.
 * @returns True when open.
 */
function isOpen(input: GroupInput): boolean {
  const { group } = input.memory
  return group === undefined || sizeOverComfort(input, group) > 0 || feelsCold(input, group)
}

/**
 * What this human says aloud about its group at the end of a conversation. The result is a copy,
 * so later changes to the memory do not reach it.
 * @param input What the human knows.
 * @returns Its openness and, if it has one, its group with the members it confirmed itself.
 */
export function talkOfGroup(input: GroupInput): GroupTalk {
  const { self, memory } = input
  const { group } = memory
  if (!group) return { speakerId: self.id, open: true, hasRoom: false }
  const members: Record<string, number> = {}
  for (const id of Object.keys(group.members).sort(compareStrings)) {
    const { tick, fromId } = group.members[id]!
    if (fromId === undefined) members[id] = tick
  }
  return {
    speakerId: self.id,
    open: isOpen(input),
    hasRoom: sizeOverComfort(input, group) < 0,
    group: { id: group.id, home: { ...group.home }, members },
  }
}

/**
 * What this human wants after a completed conversation: one row of the table in section 4.
 * @param input What the human knows, with affinity already updated by the conversation.
 * @param other What the other side said.
 * @returns Its choice; `none` when it does not want the other.
 */
export function chooseGroup(input: GroupInput, other: GroupTalk): GroupChoice {
  if (!wants(input, other.speakerId)) return 'none'
  const { group } = input.memory
  // Not `group?.id`: two humans without a group would compare equal.
  const same = group !== undefined && group.id === other.group?.id // NOSONAR S6582
  const open = isOpen(input)
  if (open && other.open) return same ? 'split' : 'found'
  if (same) return 'none'
  if (open) return other.hasRoom ? 'join' : 'none'
  return other.open && sizeOverComfort(input, group!) < 0 ? 'welcome' : 'none'
}

/**
 * The members another human named that this one takes over: not itself or the speaker, not older
 * than its own last interaction with that person (someone it knows has left does not come back),
 * and newer than what it already holds.
 * @param input What the human knows, already in the group spoken of.
 * @param other What the other side said.
 * @returns Ids of the members to write, sorted.
 */
export function believableMembers({ self, memory }: GroupInput, other: GroupTalk): string[] {
  const claims = other.group?.members ?? {}
  const ids = Object.keys(claims).filter((id) => {
    if (id === self.id || id === other.speakerId) return false
    const tick = claims[id]!
    const held = memory.group?.members[id]?.tick ?? -Infinity
    return tick > held && tick >= (memory.humans[id]?.lastInteractionTick ?? -Infinity)
  })
  return ids.sort(compareStrings)
}

/**
 * The members this human stops counting: neither seen nor confirmed for `forgetMemberTicks`. It
 * cannot tell why, so a dead member lapses the same way.
 * @param input What the human knows.
 * @returns Ids of the lapsed members, sorted.
 */
export function lapsedMembers({ memory, config, tick }: GroupInput): string[] {
  const members = memory.group?.members ?? {}
  const { forgetMemberTicks } = config.communities!
  const ids = Object.keys(members).filter((id) => {
    const latest = Math.max(members[id]!.tick, memory.humans[id]?.lastSeenTick ?? -Infinity)
    return tick - latest >= forgetMemberTicks
  })
  return ids.sort(compareStrings)
}

/**
 * Whether the daily review falls on this tick, counted from when the human founded or joined.
 * @param input What the human knows.
 * @returns True on a review tick; false without a group.
 */
export function reviewDue({ memory, config, tick }: GroupInput): boolean {
  if (!memory.group) return false
  const age = tick - memory.group.sinceTick
  return age > 0 && age % config.communities!.reviewEveryTicks === 0
}

/**
 * Why this human leaves its group at the daily review, after lapsed members are gone.
 * @param input What the human knows.
 * @returns `lost` with no member left, `cold` when the group feels cold, or null to stay.
 */
export function reasonToLeave(input: GroupInput): 'lost' | 'cold' | null {
  const { group } = input.memory
  if (!group) return null
  if (Object.keys(group.members).length === 0) return 'lost'
  return feelsCold(input, group) ? 'cold' : null
}
