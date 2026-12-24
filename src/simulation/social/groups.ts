/**
 * Groups as they change in the world (V3_COMMUNITIES.md section 4, D-104). A group exists only as
 * `Memory.group` of each member; nothing here keeps or reads a list of groups. The choices are in
 * `ai/groupChoice.ts`. No random draw is made.
 */
import {
  believableMembers,
  chooseGroup,
  lapsedMembers,
  reasonToLeave,
  reviewDue,
  talkOfGroup,
  type GroupInput,
  type GroupTalk,
} from '../ai/groupChoice'
import type { Human, SimEvent, WorldState } from '../engine/types'
import type { GroupLeaveReason } from '../memory/groupBelief'

/**
 * What a human may use to decide about its group: its own state and memory, not the world.
 * @param world The world, for the tick and the config.
 * @param human The human who decides.
 * @returns The input of the functions in `ai/groupChoice.ts`.
 */
function inputOf(world: WorldState, human: Human): GroupInput {
  return { self: human, memory: human.memory, config: world.config, tick: world.tick }
}

/**
 * Lets both sides of a completed conversation decide about their groups, then pass on who belongs.
 * Both speak and choose on what they believed before hearing the other. Does nothing with
 * communities off.
 * @param world The world; only the two memories change.
 * @param initiator The human who invited.
 * @param partner The human who accepted.
 * @param events Receives the group events.
 */
export function afterConversation(world: WorldState, initiator: Human, partner: Human, events: SimEvent[]): void {
  if (!world.config.communities) return
  const said = { initiator: talkOfGroup(inputOf(world, initiator)), partner: talkOfGroup(inputOf(world, partner)) }
  const first = chooseGroup(inputOf(world, initiator), said.partner)
  const second = chooseGroup(inputOf(world, partner), said.initiator)

  if (first === 'found' && second === 'found') found(world, initiator, partner, events)
  else if (first === 'split' && second === 'split') split(world, initiator, partner, events)
  else if (first === 'join' && second === 'welcome') join(world, initiator, partner, said.partner, events)
  else if (first === 'welcome' && second === 'join') join(world, partner, initiator, said.initiator, events)
  else {
    hear(world, initiator, said.partner)
    hear(world, partner, said.initiator)
  }
}

/**
 * Makes a human forget its group and reports it. Does nothing without one.
 * @param world The world, for the tick.
 * @param human The human who leaves; its memory changes.
 * @param reason Why it leaves.
 * @param events Receives `human.left_group`.
 */
function leave(world: WorldState, human: Human, reason: GroupLeaveReason, events: SimEvent[]): void {
  const { group } = human.memory
  if (!group) return
  delete human.memory.group
  events.push({ tick: world.tick, type: 'human.left_group', actors: [human.id], data: { groupId: group.id, reason } })
}

/**
 * Gives both humans the belief in a new group of the two, in place of any old one. The name is
 * unique: an initiator completes at most one conversation per tick, on its own turn.
 * @param world The world, for the tick.
 * @param initiator The human who invited; its tile becomes the group's home.
 * @param partner The other founder.
 * @returns The id of the new group.
 */
function startGroup({ tick }: WorldState, initiator: Human, partner: Human): string {
  const id = `${initiator.id}:${tick}`
  const pairs = [[initiator, partner], [partner, initiator]] as const
  for (const [self, other] of pairs) {
    self.memory.group = { id, sinceTick: tick, home: { ...initiator.position }, members: { [other.id]: { tick } } }
  }
  return id
}

/**
 * Two open humans found a new group; each first leaves any old one.
 * @param world The world, for the tick.
 * @param initiator The human who invited.
 * @param partner The human who accepted.
 * @param events Receives `human.left_group` for each old group, then `human.founded_group`.
 */
function found(world: WorldState, initiator: Human, partner: Human, events: SimEvent[]): void {
  leave(world, initiator, 'moved', events)
  leave(world, partner, 'moved', events)
  const groupId = startGroup(world, initiator, partner)
  events.push({ tick: world.tick, type: 'human.founded_group', actors: [initiator.id, partner.id], data: { groupId } })
}

/**
 * Two open members of the same group break away together. No leave event is reported.
 * @param world The world, for the tick.
 * @param initiator The human who invited, in a group.
 * @param partner The human who accepted, in the same group.
 * @param events Receives `human.split_group`.
 */
function split(world: WorldState, initiator: Human, partner: Human, events: SimEvent[]): void {
  const fromGroupId = initiator.memory.group!.id
  const groupId = startGroup(world, initiator, partner)
  events.push({ tick: world.tick, type: 'human.split_group', actors: [initiator.id, partner.id], data: { groupId, fromGroupId } })
}

/**
 * An open human joins the group of a settled one, first leaving any old one. It learns the group's
 * name, home and members from what the member said.
 * @param world The world, for the tick.
 * @param newcomer The human who joins.
 * @param member The settled member who takes it in.
 * @param said What the member said, with its group.
 * @param events Receives `human.left_group` for an old group, then `human.joined_group`.
 */
function join(world: WorldState, newcomer: Human, member: Human, said: GroupTalk, events: SimEvent[]): void {
  const { tick } = world
  const { id, home } = said.group!
  leave(world, newcomer, 'moved', events)
  newcomer.memory.group = { id, sinceTick: tick, home: { ...home }, members: {} }
  confirm(world, newcomer, said)
  member.memory.group!.members[newcomer.id] = { tick }
  events.push({ tick, type: 'human.joined_group', actors: [newcomer.id, member.id], data: { groupId: id } })
}

/**
 * What a listener takes from the other side when neither changes group: in the same group it
 * confirms the speaker and learns of members, otherwise it stops counting the speaker as one.
 * @param world The world, for the tick.
 * @param listener The human who hears; its memory changes. Without a group nothing happens.
 * @param said What the other side said.
 */
function hear(world: WorldState, listener: Human, said: GroupTalk): void {
  const { group } = listener.memory
  if (!group) return
  if (group.id === said.group?.id) confirm(world, listener, said)
  else delete group.members[said.speakerId]
}

/**
 * Writes the speaker as a member confirmed now, and the members it named as hearsay from it.
 * @param world The world, for the tick.
 * @param listener The human who hears, in the group spoken of; its memory changes.
 * @param said What the speaker said, with its group.
 */
function confirm(world: WorldState, listener: Human, said: GroupTalk): void {
  const { members } = listener.memory.group!
  const named = believableMembers(inputOf(world, listener), said)
  members[said.speakerId] = { tick: world.tick }
  for (const id of named) members[id] = { tick: said.group!.members[id]!, fromId: said.speakerId }
}

/**
 * One human's daily look at its group: members not seen or confirmed for long lapse, then it
 * leaves a group that has no one left or feels cold.
 * @param world The world, for the tick and the config, communities on.
 * @param human The human; its memory changes.
 * @param events Receives `human.left_group`.
 */
export function reviewGroup(world: WorldState, human: Human, events: SimEvent[]): void {
  const input = inputOf(world, human)
  if (!reviewDue(input)) return
  for (const id of lapsedMembers(input)) delete human.memory.group!.members[id]
  const reason = reasonToLeave(input)
  if (reason !== null) leave(world, human, reason, events)
}
