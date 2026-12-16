/** Telling facts in a conversation (V2, D-053). Reads only the speaker's own memory. */
import { nextFloat } from '../../shared/rng/rng'
import { compareStrings } from '../../shared/utils/compare'
import type { GridSize, TilePos } from '../../shared/utils/grid'
import type { KnowledgeConfig } from '../engine/config'
import type { Discovery, Human, SimEvent, ToldOutcome, WorldState } from '../engine/types'
import { confidenceFor, factKey, storeHeard } from '../memory/heard'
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

/** Remembered grass with remembered water directly beside it: a drinking spot. */
function drinkingSpots(size: GridSize, tiles: Memory['tiles']): number[] {
  const { width, height } = size
  const spots: number[] = []
  for (let index = 0; index < tiles.length; index++) {
    if (tiles[index] !== 'grass') continue
    const x = index % width
    if (
      (index >= width && tiles[index - width] === 'water') ||
      (x < width - 1 && tiles[index + 1] === 'water') ||
      (index < width * (height - 1) && tiles[index + width] === 'water') ||
      (x > 0 && tiles[index - 1] === 'water')
    ) {
      spots.push(index)
    }
  }
  return spots
}

/**
 * What the speaker may tell: one drinking spot (the one nearest its home shelter, see
 * `homeShelter`, or nearest itself with no shelter known), the freshest few bushes that held
 * food and are not too old, and every shelter. Sorted by key so the order never depends on insertion order.
 */
export function factCandidates(
  memory: Memory,
  size: GridSize,
  from: TilePos,
  tick: number,
  config: KnowledgeConfig,
): Candidate[] {
  const out: Candidate[] = []
  const placeIds = Object.keys(memory.places).sort(compareStrings)

  const shelters = placeIds.filter((id) => memory.places[id]!.kind === 'shelter')
  for (const id of shelters) {
    const place = memory.places[id]!
    out.push({
      key: factKey('shelter', place.pos, id),
      kind: 'shelter',
      pos: place.pos,
      placeId: id,
      size: place.size,
      seenTick: place.lastSeenTick,
    })
  }

  const bushes = placeIds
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
  for (const id of bushes) {
    const place = memory.places[id]!
    out.push({
      key: factKey('food', place.pos, id),
      kind: 'food',
      pos: place.pos,
      placeId: id,
      seenTick: place.lastSeenTick,
    })
  }

  const spots = drinkingSpots(size, memory.tiles)
  if (spots.length > 0) {
    const home = homeShelter(memory, from)?.pos ?? from
    let best = spots[0]!
    let bestDistance = Infinity
    for (const index of spots) {
      const dx = Math.abs((index % size.width) - home.x)
      const dy = Math.abs(Math.floor(index / size.width) - home.y)
      const d = Math.max(dx, dy)
      if (d < bestDistance) {
        best = index
        bestDistance = d
      }
    }
    const pos = { x: best % size.width, y: Math.floor(best / size.width) }
    out.push({ key: factKey('water', pos), kind: 'water', pos, seenTick: tick })
  }

  return out.sort((a, b) => compareStrings(a.key, b.key))
}

/**
 * Picks one candidate by weight: the kind's weight split evenly among the candidates of
 * that kind. Draws one random number, or none when there is nothing to tell.
 */
export function chooseFact(
  candidates: Candidate[],
  weights: KnowledgeConfig['kindWeights'],
  rng: WorldState['rng'],
): Candidate | null {
  if (candidates.length === 0) return null
  const perKind = { water: 0, food: 0, shelter: 0 }
  for (const c of candidates) perKind[c.kind]++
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
 */
export function shareKnowledge(
  world: WorldState,
  a: Human,
  b: Human,
  events: SimEvent[],
  outcomes?: ToldOutcome[],
): [number, number] {
  const { tick, map } = world
  const config = world.config.social.knowledge
  const counts: number[] = []
  const chosen = ([a, b] as const).map((speaker) => {
    const candidates = factCandidates(speaker.memory, map, speaker.position, tick, config)
    counts.push(candidates.length)
    const fact = chooseFact(candidates, config.kindWeights, world.rng)
    return fact && holdsBack(speaker, world.rng) ? null : fact
  })
  const bonus: [number, number] = [0, 0]
  const sides = [
    { speaker: a, listener: b, fact: chosen[0]!, listenerIndex: 1 },
    { speaker: b, listener: a, fact: chosen[1]!, listenerIndex: 0 },
  ]
  for (const [side, { speaker, listener, fact, listenerIndex }] of sides.entries()) {
    const outcome: ToldOutcome = { candidates: counts[side]!, kind: fact?.kind ?? null, result: null }
    outcomes?.push(outcome)
    if (!fact) continue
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
    outcome.result = storeHeard(listener.memory, map, heard, tick, config)
    if (outcome.result !== 'new') continue
    bonus[listenerIndex]! += config.affinityPerNewFact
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
  }
  return bonus
}
