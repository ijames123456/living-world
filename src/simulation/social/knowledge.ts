/** Telling facts in a conversation (V2, D-053). Reads only the speaker's own memory. */
import { nextFloat } from '../../shared/rng/rng'
import { compareStrings } from '../../shared/utils/compare'
import { besideValue, distance, toPos, type GridSize, type TilePos } from '../../shared/utils/grid'
import type { KnowledgeConfig } from '../engine/config'
import type { Discovery, Human, SimEvent, ToldOutcome, WorldState } from '../engine/types'
import { confidenceFor, factKey, storeHeard, type StoreResult } from '../memory/heard'
import { homeShelter, remember, type HeardFact, type Memory } from '../memory/memory'

/** A fact a speaker could tell. */
export interface Candidate {
  key: string
  kind: Discovery
  pos: TilePos
  placeId?: string
  size?: number
  seenTick: number
}

/**
 * Remembered grass with remembered water directly beside it (across joined edges when the map
 * wraps): a drinking spot.
 * @param size The map size.
 * @param tiles The remembered tiles.
 * @returns Tile indexes of the spots, in ascending order.
 */
function drinkingSpots(size: GridSize, tiles: Memory['tiles']): number[] {
  const spots: number[] = []
  for (let index = 0; index < tiles.length; index++) {
    if (tiles[index] === 'grass' && besideValue(size, tiles, index, 'water')) spots.push(index)
  }
  return spots
}

/**
 * What the speaker may tell: one drinking spot (the one nearest its home shelter, see
 * `homeShelter`, or nearest itself with no shelter known), the freshest few bushes that held
 * food and are not too old, and every shelter. Sorted by key so the order never depends on insertion order.
 * @param memory The speaker's memory.
 * @param size The map size.
 * @param from Where the speaker stands.
 * @param tick The current tick.
 * @param config The knowledge config.
 * @returns The facts the speaker may tell, sorted by key.
 */
export function factCandidates(
  memory: Memory,
  size: GridSize,
  from: TilePos,
  tick: number,
  config: KnowledgeConfig,
): Candidate[] {
  const placeIds = Object.keys(memory.places).sort(compareStrings)
  const out = [...shelterCandidates(memory, placeIds), ...bushCandidates(memory, placeIds, tick, config)]
  const water = waterCandidate(memory, size, from, tick)
  if (water) out.push(water)
  return out.sort((a, b) => compareStrings(a.key, b.key))
}

/**
 * Every remembered shelter as a fact.
 * @param memory The speaker's memory.
 * @param placeIds The ids of its remembered places, sorted.
 * @returns One candidate per shelter, in the order of `placeIds`.
 */
function shelterCandidates(memory: Memory, placeIds: string[]): Candidate[] {
  return placeIds
    .filter((id) => memory.places[id]!.kind === 'shelter')
    .map((id): Candidate => {
      const place = memory.places[id]!
      return {
        key: factKey('shelter', place.pos, id),
        kind: 'shelter',
        pos: place.pos,
        placeId: id,
        size: place.size,
        seenTick: place.lastSeenTick,
      }
    })
}

/**
 * The freshest bushes that held food when last seen and are not older than `maxFactAgeTicks`,
 * at most `foodCandidates` of them; ties in freshness go to the smaller id.
 * @param memory The speaker's memory.
 * @param placeIds The ids of its remembered places, sorted.
 * @param tick The current tick.
 * @param config The knowledge config.
 * @returns One candidate per bush chosen, freshest first.
 */
function bushCandidates(memory: Memory, placeIds: string[], tick: number, config: KnowledgeConfig): Candidate[] {
  return placeIds
    .filter((id) => {
      const place = memory.places[id]!
      return (
        place.kind === 'food' &&
        (place.lastKnownAmount ?? 0) > 0 &&
        tick - place.lastSeenTick <= config.maxFactAgeTicks
      )
    })
    .sort((a, b) => memory.places[b]!.lastSeenTick - memory.places[a]!.lastSeenTick || (a < b ? -1 : 1))
    .slice(0, config.foodCandidates)
    .map((id): Candidate => {
      const place = memory.places[id]!
      return { key: factKey('food', place.pos, id), kind: 'food', pos: place.pos, placeId: id, seenTick: place.lastSeenTick }
    })
}

/**
 * The remembered drinking spot nearest the speaker's home shelter, or nearest the speaker when it
 * knows no shelter; the first spot in tile order on a tie.
 * @param memory The speaker's memory.
 * @param size The map size.
 * @param from Where the speaker stands.
 * @param tick The current tick, the time the spot counts as seen.
 * @returns The water fact, or null when no drinking spot is remembered.
 */
function waterCandidate(memory: Memory, size: GridSize, from: TilePos, tick: number): Candidate | null {
  const spots = drinkingSpots(size, memory.tiles)
  if (spots.length === 0) return null
  const home = homeShelter(memory, size, from)?.pos ?? from
  let best = spots[0]!
  let bestDistance = Infinity
  for (const index of spots) {
    const d = distance(size, home, toPos(size, index))
    if (d < bestDistance) {
      best = index
      bestDistance = d
    }
  }
  const pos = toPos(size, best)
  return { key: factKey('water', pos), kind: 'water', pos, seenTick: tick }
}

/**
 * Picks one candidate by weight: the kind's weight split evenly among the candidates of
 * that kind. Draws one random number, or none when there is nothing to tell. When every weight is
 * zero the last candidate is returned.
 * @param candidates The facts to choose from.
 * @param weights Weight of each kind of fact.
 * @param rng Stream, advanced in place.
 * @returns The chosen fact, or null when there are no candidates.
 */
export function chooseFact(
  candidates: Candidate[],
  weights: KnowledgeConfig['kindWeights'],
  rng: WorldState['rng'],
): Candidate | null {
  if (candidates.length === 0) return null
  const perKind = { water: 0, food: 0, shelter: 0 }
  for (const c of candidates) perKind[c.kind]++
  /**
   * Weight of one candidate: its kind's weight shared among the candidates of that kind.
   * @param c The candidate.
   * @returns The weight.
   */
  const weightOf = (c: Candidate) => weights[c.kind] / perKind[c.kind]
  const total = candidates.reduce((sum, c) => sum + weightOf(c), 0)
  let roll = nextFloat(rng) * total
  for (const c of candidates) {
    roll -= weightOf(c)
    if (roll < 0) return c
  }
  return candidates.at(-1)!
}

/**
 * A speaker below neutral generosity sometimes holds its fact back (D-064). Draws a random
 * number only then, so neutral speakers leave the stream as it was.
 * @param speaker The human who speaks; only its personality is read.
 * @param rng Stream, advanced in place when a number is drawn.
 * @returns True when the speaker keeps the fact to itself.
 */
function holdsBack({ personality }: Human, rng: WorldState['rng']): boolean {
  return personality.generosity < 0.5 && nextFloat(rng) >= 2 * personality.generosity
}

/**
 * Both sides tell one fact. Both are chosen before either is stored, so a fact heard here
 * is not told back and the order of the two speakers does not matter. Returns the
 * affinity each side gains for new facts, in the order `[a, b]`; the caller adds it
 * to the conversation's affinity change. `outcomes`, when given, receives what each
 * speaker did (diagnostic only; it draws no random numbers).
 * @param world The world, for the tick, the map, the config and the random stream.
 * @param a One side of the conversation.
 * @param b The other side.
 * @param events Receives `human.shared_knowledge` for each new fact heard.
 * @param outcomes Receives what each speaker did, `a` first, when given.
 * @returns The affinity each side gains for new facts heard, in the order `[a, b]`.
 */
export function shareKnowledge(
  world: WorldState,
  a: Human,
  b: Human,
  events: SimEvent[],
  outcomes?: ToldOutcome[],
): [number, number] {
  const config = world.config.social.knowledge
  // Both facts are chosen, a's draws first, before either is stored.
  const chosen = ([a, b] as const).map((speaker) => pickFact(world, speaker))
  const bonus: [number, number] = [0, 0]
  const sides = [
    { speaker: a, listener: b, pick: chosen[0]!, listenerIndex: 1 },
    { speaker: b, listener: a, pick: chosen[1]!, listenerIndex: 0 },
  ]
  for (const { speaker, listener, pick, listenerIndex } of sides) {
    const { fact } = pick
    const outcome: ToldOutcome = { candidates: pick.candidates, kind: fact?.kind ?? null, result: null }
    outcomes?.push(outcome)
    if (!fact) continue
    outcome.result = tellFact(world, speaker, listener, fact, events)
    if (outcome.result === 'new') bonus[listenerIndex]! += config.affinityPerNewFact
  }
  return bonus
}

/**
 * Chooses the fact a speaker tells: one random draw when it has something to tell, and one more
 * when a speaker below neutral generosity may hold it back (D-064).
 * @param world The world, for the tick, the map, the config and the random stream.
 * @param speaker The human who speaks.
 * @returns How many facts it could tell, and the one it tells or null.
 */
function pickFact(world: WorldState, speaker: Human): { candidates: number; fact: Candidate | null } {
  const config = world.config.social.knowledge
  const candidates = factCandidates(speaker.memory, world.map, speaker.position, world.tick, config)
  const fact = chooseFact(candidates, config.kindWeights, world.rng)
  return { candidates: candidates.length, fact: fact && holdsBack(speaker, world.rng) ? null : fact }
}

/**
 * The listener stores what the speaker told, trusted by its affinity for the speaker. A new fact
 * is also written to the listener's experiences and emitted as `human.shared_knowledge`.
 * @param world The world, for the tick, the map and the config.
 * @param speaker The human who tells.
 * @param listener The human who hears.
 * @param fact The fact told.
 * @param events Receives `human.shared_knowledge` for a new fact.
 * @returns How the listener's memory took the fact.
 */
function tellFact(world: WorldState, speaker: Human, listener: Human, fact: Candidate, events: SimEvent[]): StoreResult {
  const { tick, map } = world
  const config = world.config.social.knowledge
  const affinity = listener.memory.humans[speaker.id]?.affinity ?? 0
  const heard: HeardFact = {
    kind: fact.kind,
    pos: fact.pos,
    placeId: fact.placeId,
    size: fact.size,
    fromId: speaker.id,
    heardTick: tick,
    seenTick: fact.seenTick,
    confidence: confidenceFor(affinity, config),
  }
  const result = storeHeard(listener.memory, map, heard, tick, config)
  if (result !== 'new') return result
  remember(
    listener.memory,
    { tick, type: 'heard', fromId: speaker.id, what: fact.kind },
    world.config.experienceCapacity,
  )
  events.push({
    tick,
    type: 'human.shared_knowledge',
    actors: [speaker.id, listener.id],
    data: { what: fact.kind },
  })
  return result
}
