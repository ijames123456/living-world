/**
 * Taking in a told fact, and passing hearsay on inside a group (V3, D-103, D-105). Reads only
 * the two speakers' own memory. No randomness.
 */
import { compareStrings } from '../../shared/utils/compare'
import type { Human, SimEvent, WorldState } from '../engine/types'
import { confidenceFor, effectiveConfidence, storeHeard, type StoreResult } from '../memory/heard'
import { remember, type HeardFact } from '../memory/memory'

/** One side of a conversation, as far as relaying needs to know it. */
export interface RelaySide {
  human: Human
  /** It kept its own fact to itself this time (D-064). */
  heldBack: boolean
}

/**
 * The listener stores what it was told. A new fact is also written to its experiences and
 * emitted as `human.shared_knowledge`, marked `secondHand` when the teller did not see it.
 * @param world The world, for the tick, the map and the config.
 * @param listener The human who hears.
 * @param heard The fact as the listener would keep it.
 * @param events Receives `human.shared_knowledge` for a new fact.
 * @returns How the listener's memory took the fact.
 */
export function hearFact(world: WorldState, listener: Human, heard: HeardFact, events: SimEvent[]): StoreResult {
  const { tick, map } = world
  const result = storeHeard(listener.memory, map, heard, tick, world.config.social.knowledge)
  if (result !== 'new') return result
  const { fromId, kind: what } = heard
  remember(listener.memory, { tick, type: 'heard', fromId, what }, world.config.experienceCapacity)
  events.push({
    tick,
    type: 'human.shared_knowledge',
    actors: [fromId, listener.id],
    data: heard.sourceId === undefined ? { what } : { what, secondHand: true },
  })
  return result
}

/**
 * Whether the two hold the same group id, so hearsay may pass between them.
 * @param a One side.
 * @param b The other side.
 * @returns True when both believe they are in the same group.
 */
function sameGroup(a: Human, b: Human): boolean {
  const id = a.memory.group?.id
  return id !== undefined && id === b.memory.group?.id
}

/**
 * The fact the speaker would pass on: the one it trusts most among those it was told directly and
 * did not get from the listener; the smaller key on a tie.
 * @param world The world, for the tick and the config.
 * @param speaker The human who speaks.
 * @param listener The human who hears.
 * @returns The fact and the speaker's confidence in it now, or null when there is nothing to pass on.
 */
function bestToRelay(world: WorldState, speaker: Human, listener: Human): { fact: HeardFact; trust: number } | null {
  let best: { fact: HeardFact; trust: number } | null = null
  for (const key of Object.keys(speaker.memory.heard).sort(compareStrings)) {
    const fact = speaker.memory.heard[key]!
    if (fact.sourceId !== undefined || fact.fromId === listener.id) continue
    const trust = effectiveConfidence(fact, world.tick, world.config.social.knowledge)
    if (trust > (best?.trust ?? 0)) best = { fact, trust }
  }
  return best
}

/**
 * What the listener would keep if the speaker passed a fact on: trusted less than the speaker
 * trusts it, and marked with the human who saw the place.
 * @param world The world, for the tick and the config, communities on.
 * @param speaker The human who speaks.
 * @param listener The human who hears.
 * @returns The second-hand fact, or null when the speaker has nothing to pass on.
 */
function relayedFact(world: WorldState, speaker: Human, listener: Human): HeardFact | null {
  const picked = bestToRelay(world, speaker, listener)
  if (!picked) return null
  const affinity = listener.memory.humans[speaker.id]?.affinity ?? 0
  const trust = Math.min(picked.trust, confidenceFor(affinity, world.config.social.knowledge))
  return {
    ...picked.fact,
    fromId: speaker.id,
    sourceId: picked.fact.fromId,
    heardTick: world.tick,
    confidence: trust * world.config.communities!.relayFactor,
  }
}

/**
 * The hearsay each of two group members passes to the other. Call it before anything told in this
 * conversation is stored, so a fact heard here is not passed on at once.
 * @param world The world, for the tick and the config.
 * @param a One side of the conversation.
 * @param b The other side.
 * @returns The listener and the fact for each side that passes one on, `a` speaking first; empty
 * when communities are off, the relay factor is 0 or they are not in the same group.
 */
export function chooseRelays(world: WorldState, a: RelaySide, b: RelaySide): [Human, HeardFact][] {
  if (!world.config.communities?.relayFactor || !sameGroup(a.human, b.human)) return []
  const relays: [Human, HeardFact][] = []
  for (const [speaker, listener] of [[a, b.human], [b, a.human]] as const) {
    if (speaker.heldBack) continue
    const fact = relayedFact(world, speaker.human, listener)
    if (fact) relays.push([listener, fact])
  }
  return relays
}
