import type { GridSize, TilePos } from '../../shared/utils/grid'
import { compareStrings } from '../../shared/utils/compare'
import { toIndex } from '../../shared/utils/grid'
import type { KnowledgeConfig } from '../engine/config'
import type { Discovery } from '../engine/types'
import type { HeardFact, Memory } from './memory'

/**
 * Pure functions on a human's hearsay (V2, D-053). No world access, no randomness.
 * Iteration is always over sorted keys, so results do not depend on insertion order.
 */

/** Water is keyed by its drinking spot; food and shelter by place id. */
export function factKey(kind: Discovery, pos: TilePos, placeId?: string): string {
  return kind === 'water' ? `water:${pos.x},${pos.y}` : `${kind}:${placeId ?? ''}`
}

/** Confidence left at `tick`: it falls in a straight line to 0 over `forgetAfterTicks`. */
export function effectiveConfidence(
  fact: HeardFact,
  tick: number,
  { forgetAfterTicks }: Pick<KnowledgeConfig, 'forgetAfterTicks'>,
): number {
  return fact.confidence * (1 - (tick - fact.heardTick) / forgetAfterTicks)
}

/** Confidence at the moment of hearing, from the listener's affinity toward the speaker. */
export function confidenceFor(
  affinity: number,
  { baseConfidence, trustPerAffinity }: Pick<KnowledgeConfig, 'baseConfidence' | 'trustPerAffinity'>,
): number {
  return Math.min(0.95, Math.max(0.05, baseConfidence + trustPerAffinity * affinity))
}

function besideRemembered(size: GridSize, tiles: Memory['tiles'], pos: TilePos): boolean {
  const { width, height } = size
  const { x, y } = pos
  return (
    (y > 0 && tiles[toIndex(size, { x, y: y - 1 })] === 'water') ||
    (x < width - 1 && tiles[toIndex(size, { x: x + 1, y })] === 'water') ||
    (y < height - 1 && tiles[toIndex(size, { x, y: y + 1 })] === 'water') ||
    (x > 0 && tiles[toIndex(size, { x: x - 1, y })] === 'water')
  )
}

/** Whether the human already knows this fact from its own eyes. */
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
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= size.width || ny >= size.height) continue
      if (memory.tiles[ny * size.width + nx] === 'water') return true
    }
  }
  return false
}

export type StoreResult = 'new' | 'unchanged' | 'redundant'

/**
 * Keeps a heard fact. `redundant`: already known first-hand, nothing stored.
 * `unchanged`: the same fact is held already; the one with more confidence stays (the
 * newer one on a tie). Only `new` should raise affinity and write events.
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
