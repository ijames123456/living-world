import { compareStrings } from '../../shared/utils/compare'
import { besideValue, indexAt, toIndex, type GridSize, type TilePos } from '../../shared/utils/grid'
import type { KnowledgeConfig } from '../engine/config'
import type { Discovery } from '../engine/types'
import type { HeardFact, Memory } from './memory'

/**
 * Pure functions on a human's hearsay (V2, D-053). No world access, no randomness.
 * Iteration is always over sorted keys, so results do not depend on insertion order.
 */

/**
 * Water is keyed by its drinking spot; food and shelter by place id.
 * @param kind What the fact is about.
 * @param pos Position of the fact, used for water only.
 * @param placeId Place id, used for food and shelter.
 * @returns The key in `Memory.heard`.
 */
export function factKey(kind: Discovery, pos: TilePos, placeId?: string): string {
  return kind === 'water' ? `water:${pos.x},${pos.y}` : `${kind}:${placeId ?? ''}`
}

/**
 * Confidence left at `tick`: it falls in a straight line to 0 over `forgetAfterTicks`.
 * @param fact The heard fact.
 * @param tick Current simulation tick.
 * @param forgetAfterTicks Ticks after hearing at which confidence reaches 0.
 * @returns The remaining confidence; 0 or less once it has run out.
 */
export function effectiveConfidence(
  fact: HeardFact,
  tick: number,
  { forgetAfterTicks }: Pick<KnowledgeConfig, 'forgetAfterTicks'>,
): number {
  return fact.confidence * (1 - (tick - fact.heardTick) / forgetAfterTicks)
}

/**
 * Confidence at the moment of hearing, from the listener's affinity toward the speaker.
 * @param affinity Listener's affinity toward the speaker, -100..100.
 * @param baseConfidence Confidence at neutral affinity.
 * @param trustPerAffinity Confidence added per affinity point.
 * @returns The confidence, limited to 0.05..0.95.
 */
export function confidenceFor(
  affinity: number,
  { baseConfidence, trustPerAffinity }: Pick<KnowledgeConfig, 'baseConfidence' | 'trustPerAffinity'>,
): number {
  return Math.min(0.95, Math.max(0.05, baseConfidence + trustPerAffinity * affinity))
}

/**
 * Whether remembered water lies directly beside `pos`: it is a drinking spot (D-023).
 * @param size Map dimensions and whether its edges join.
 * @param tiles Remembered tiles.
 * @param pos Position to check.
 * @returns True if an orthogonal neighbour is remembered as water.
 */
function besideRemembered(size: GridSize, tiles: Memory['tiles'], pos: TilePos): boolean {
  return besideValue(size, tiles, toIndex(size, pos), 'water')
}

/**
 * Whether the human already knows this fact from its own eyes.
 * @param memory The human's memory.
 * @param size Map dimensions and whether its edges join.
 * @param fact Kind, position and place id of the fact.
 * @param sameWaterRadius Square radius in which remembered water counts as the same water.
 * @returns True if the human's own memory already covers the fact.
 */
export function knownFirstHand(
  memory: Memory,
  size: GridSize,
  fact: Pick<HeardFact, 'kind' | 'pos' | 'placeId'>,
  { sameWaterRadius }: Pick<KnowledgeConfig, 'sameWaterRadius'>,
): boolean {
  if (fact.kind !== 'water') return fact.placeId !== undefined && memory.places[fact.placeId] !== undefined
  const { x, y } = fact.pos
  if (memory.tiles[toIndex(size, fact.pos)] === 'grass' && besideRemembered(size, memory.tiles, fact.pos)) {
    return true
  }
  for (let dy = -sameWaterRadius; dy <= sameWaterRadius; dy++) {
    for (let dx = -sameWaterRadius; dx <= sameWaterRadius; dx++) {
      const index = indexAt(size, x + dx, y + dy)
      if (index >= 0 && memory.tiles[index] === 'water') return true
    }
  }
  return false
}

export type StoreResult = 'new' | 'unchanged' | 'redundant'

/**
 * Keeps a heard fact. `redundant`: already known first-hand, nothing stored.
 * `unchanged`: the same fact is held already; the one with more confidence stays (the
 * newer one on a tie). Only `new` should raise affinity and write events.
 * A `new` fact can push a different, weaker one out when `heardCapacity` is reached.
 * @param memory Listener's memory, changed in place.
 * @param size Map dimensions and whether its edges join.
 * @param fact The fact just heard, stored by reference.
 * @param tick Current simulation tick.
 * @param config Knowledge settings.
 * @returns `new` when stored, `unchanged` when already held, `redundant` when known first-hand or evicted at once as the weakest.
 */
export function storeHeard(
  memory: Memory,
  size: GridSize,
  fact: HeardFact,
  tick: number,
  config: KnowledgeConfig,
): StoreResult {
  if (knownFirstHand(memory, size, fact, config)) return 'redundant'
  const key = factKey(fact.kind, fact.pos, fact.placeId)
  const held = memory.heard[key]
  if (held) {
    if (fact.confidence > held.confidence || (fact.confidence === held.confidence && fact.heardTick > held.heardTick)) {
      memory.heard[key] = fact
    }
    return 'unchanged'
  }
  memory.heard[key] = fact
  const keys = Object.keys(memory.heard).sort(compareStrings)
  if (keys.length > config.heardCapacity) {
    // Evict the weakest; ties go to the older fact, then to the smaller key.
    const weakest = keys.reduce((a, b) => {
      const ea = effectiveConfidence(memory.heard[a]!, tick, config)
      const eb = effectiveConfidence(memory.heard[b]!, tick, config)
      if (ea !== eb) return ea < eb ? a : b
      const ha = memory.heard[a]!.heardTick
      const hb = memory.heard[b]!.heardTick
      if (ha !== hb) return ha < hb ? a : b
      return a < b ? a : b
    }, keys[0]!)
    delete memory.heard[weakest]
    if (weakest === key) return 'redundant'
  }
  return 'new'
}

export interface ResolvedHeard {
  confirmed: HeardFact[]
  refuted: HeardFact[]
}

/**
 * Settles hearsay against what the human has seen since. A fact whose tile is now
 * remembered is confirmed (it holds) or refuted (it does not) and removed; one whose
 * confidence ran out is removed silently. The caller writes the events.
 * @param memory Memory; settled and expired facts are removed from it.
 * @param size Map dimensions and whether its edges join.
 * @param tick Current simulation tick.
 * @param config Forgetting time.
 * @returns The facts confirmed and refuted by this call, in key order.
 */
export function resolveHeard(
  memory: Memory,
  size: GridSize,
  tick: number,
  config: Pick<KnowledgeConfig, 'forgetAfterTicks'>,
): ResolvedHeard {
  const result: ResolvedHeard = { confirmed: [], refuted: [] }
  for (const key of Object.keys(memory.heard).sort(compareStrings)) {
    const fact = memory.heard[key]!
    if (memory.tiles[toIndex(size, fact.pos)] !== null) {
      const holds =
        fact.kind === 'water'
          ? besideRemembered(size, memory.tiles, fact.pos)
          : fact.placeId !== undefined && memory.places[fact.placeId] !== undefined
      delete memory.heard[key]
      ;(holds ? result.confirmed : result.refuted).push(fact)
    } else if (effectiveConfidence(fact, tick, config) <= 0) {
      delete memory.heard[key]
    }
  }
  return result
}
