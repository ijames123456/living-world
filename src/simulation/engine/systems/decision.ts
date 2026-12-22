import { decide, type DecisionInput } from '../../ai/decide'
import { acceptInvitation, answerInvitation } from '../../ai/social'
import type { Percepts } from '../../perception/perceive'
import { listHumans } from '../../selectors'
import { barredShelterIds, createShelterAccess, type ShelterAccess } from '../../world/shelterAccess'
import { isInside } from '../../world/shelters'
import type { Human, WorldState } from '../types'
import { clearDeclines, noteDecline } from './answers'

/**
 * Lets every human, in id order, answer an invitation or choose its next activity. Declines are
 * noted for the action phase.
 *
 * @param world - The world; activities change, and deciding may draw from `world.rng`.
 * @param percepts - What each human perceives this tick, by human id.
 */
export function decisionSystem(world: WorldState, percepts: Map<string, Percepts>): void {
  clearDeclines(world)
  // Null with `config.shelterAccess` off: nothing is barred and nothing is computed.
  const access = createShelterAccess(world)
  // The same for every human: who may let anyone in, per owned shelter (SHELTER_ACCESS.md 9.4).
  const shelterHosts = hostsByShelter(world, access)
  for (const human of listHumans(world)) {
    const input = decisionInput(world, human, percepts.get(human.id)!, access, shelterHosts)
    // Nobody can invite a human inside a solid shelter (D-080), so it has nothing to answer.
    const answer = isInside(world, human) ? null : answerInvitation(input)
    if (answer?.accept) {
      human.activity = acceptInvitation(input, answer.initiatorId)
      continue
    }
    // Only expressed here. The percepts are from the start of the tick and the initiator
    // may still turn to something else, so the action phase records the decline once
    // the initiator is confirmed to be still inviting.
    if (answer) noteDecline(world, answer.initiatorId, human.id)
    const next = decide(answer ? { ...input, declinedId: answer.initiatorId } : input)
    if (next && !mustCloseConversation(world, human)) human.activity = next
  }
}

/** Who may let anyone in, per owned shelter id. */
type HostsByShelter = Map<string, ReadonlySet<string>>

/**
 * What `decide` reads about one human; the shelter fields are set only with `shelterAccess` on.
 *
 * @param world - The world to read.
 * @param human - The human deciding.
 * @param percepts - What it perceives.
 * @param access - The access rule, or null when shelter owners are off.
 * @param shelterHosts - Hosts per owned shelter, or undefined when off.
 * @returns The decision input; it shares objects with the world, including `rng`.
 */
function decisionInput(
  world: WorldState,
  human: Human,
  percepts: Percepts,
  access: ShelterAccess | null,
  shelterHosts: HostsByShelter | undefined,
): DecisionInput {
  const { id, personality, needs, position, inventory, status, activity, memory } = human
  const input: DecisionInput = {
    self: { id, personality, needs, position, inventory, status, activity },
    percepts,
    memory,
    config: world.config,
    tick: world.tick,
    rng: world.rng,
  }
  const attackedTick = human.life?.lastAttackedTick
  if (attackedTick !== undefined) input.attackedTick = attackedTick
  if (access !== null) input.barredShelters = barredShelterIds(world, access, id)
  if (shelterHosts !== undefined) input.shelterHosts = shelterHosts
  return input
}

/**
 * Undefined with `access` null: nothing is barred and no host set is built.
 *
 * @param world - The world whose structures are read.
 * @param access - The access rule, or null.
 * @returns The hosts of each shelter that has a builder, or undefined.
 */
function hostsByShelter(world: WorldState, access: ShelterAccess | null): HostsByShelter | undefined {
  if (access === null) return undefined
  const hosts: HostsByShelter = new Map()
  for (const structure of Object.values(world.structures)) {
    if (structure.builderId !== null) hosts.set(structure.id, access.hostsOf(structure))
  }
  return hosts
}

/**
 * A human leaving a conversation whose partner has already left this tick stays one more
 * tick, so that its action ends the conversation once. Otherwise nobody would end it.
 *
 * @param world - The world to read.
 * @param human - The human about to change activity.
 * @returns True when it must keep its conversation for now.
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
