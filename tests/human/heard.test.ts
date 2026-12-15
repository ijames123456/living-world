import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import {
  confidenceFor,
  effectiveConfidence,
  factKey,
  knownFirstHand,
  resolveHeard,
  storeHeard,
} from '../../src/simulation/memory/heard'
import { createMemory, type HeardFact, type Memory } from '../../src/simulation/memory/memory'

const size = { width: 20, height: 20 }
const config = DEFAULT_CONFIG.social.knowledge

function memory(): Memory {
  return createMemory(size.width * size.height)
}

function fact(over: Partial<HeardFact> = {}): HeardFact {
  return {
    kind: 'food',
    pos: { x: 10, y: 10 },
    placeId: 'food-1',
    fromId: 'a',
    heardTick: 0,
    seenTick: 0,
    confidence: 0.5,
    ...over,
  }
}

describe('heard facts', () => {
  it('keys water by drinking spot and the rest by place id', () => {
    expect(factKey('water', { x: 3, y: 4 })).toBe('water:3,4')
    expect(factKey('food', { x: 3, y: 4 }, 'food-9')).toBe('food:food-9')
    expect(factKey('shelter', { x: 0, y: 0 }, 'shelter-1')).toBe('shelter:shelter-1')
  })

  it('maps affinity to confidence, kept inside 0.05 and 0.95', () => {
    expect(confidenceFor(0, config)).toBeCloseTo(0.5)
    expect(confidenceFor(100, config)).toBeCloseTo(0.9)
    expect(confidenceFor(-100, config)).toBeCloseTo(0.1)
    expect(confidenceFor(1000, config)).toBe(0.95)
    expect(confidenceFor(-1000, config)).toBe(0.05)
  })

  it('fades in a straight line to 0 over forgetAfterTicks', () => {
    const f = fact({ heardTick: 100, confidence: 0.8 })
    expect(effectiveConfidence(f, 100, config)).toBeCloseTo(0.8)
    expect(effectiveConfidence(f, 100 + config.forgetAfterTicks / 2, config)).toBeCloseTo(0.4)
    expect(effectiveConfidence(f, 100 + config.forgetAfterTicks, config)).toBeCloseTo(0)
  })

  it('stores a new fact and does not change first-hand memory', () => {
    const m = memory()
    expect(storeHeard(m, size, fact(), 0, config)).toBe('new')
    expect(Object.keys(m.heard)).toEqual(['food:food-1'])
    expect(m.places).toEqual({})
    expect(m.tiles.every((t) => t === null)).toBe(true)
  })

  it('treats a bush or shelter it has seen as redundant', () => {
    const m = memory()
    m.places['food-1'] = { kind: 'food', pos: { x: 10, y: 10 }, lastSeenTick: 0, lastKnownAmount: 3 }
    expect(storeHeard(m, size, fact(), 0, config)).toBe('redundant')
    expect(m.heard).toEqual({})
  })

  it('treats water as known when a drinking spot or water nearby is remembered', () => {
    const water = fact({ kind: 'water', pos: { x: 5, y: 5 }, placeId: undefined })
    const near = memory()
    near.tiles[5 * size.width + 8] = 'water'
    expect(knownFirstHand(near, size, water, config)).toBe(true)

    const far = memory()
    far.tiles[5 * size.width + 15] = 'water'
    expect(knownFirstHand(far, size, water, config)).toBe(false)
    expect(storeHeard(far, size, water, 0, config)).toBe('new')
  })

  it('keeps the stronger of two copies, the newer on a tie, and reports unchanged', () => {
    const m = memory()
    storeHeard(m, size, fact({ confidence: 0.4, fromId: 'a' }), 0, config)
    expect(storeHeard(m, size, fact({ confidence: 0.7, fromId: 'b' }), 1, config)).toBe('unchanged')
    expect(m.heard['food:food-1']!.fromId).toBe('b')
    storeHeard(m, size, fact({ confidence: 0.3, fromId: 'c' }), 2, config)
    expect(m.heard['food:food-1']!.fromId).toBe('b')
    storeHeard(m, size, fact({ confidence: 0.7, fromId: 'd', heardTick: 9 }), 9, config)
    expect(m.heard['food:food-1']!.fromId).toBe('d')
  })

  it('evicts the weakest fact when over capacity, in a way that ignores insertion order', () => {
    const small = { ...config, heardCapacity: 2 }
    const make = (id: string, confidence: number) =>
      fact({ placeId: id, pos: { x: 1, y: 1 }, confidence })
    const orders = [
      ['a', 'b', 'c'],
      ['c', 'b', 'a'],
    ]
    const results = orders.map((order) => {
      const m = memory()
      const conf: Record<string, number> = { a: 0.5, b: 0.3, c: 0.9 }
      for (const id of order) storeHeard(m, size, make(id, conf[id]!), 0, small)
      return Object.keys(m.heard).sort()
    })
    expect(results[0]).toEqual(['food:a', 'food:c'])
    expect(results[1]).toEqual(results[0])
  })

  it('confirms a fact once its place is seen, and removes it', () => {
    const m = memory()
    storeHeard(m, size, fact(), 0, config)
    m.tiles[10 * size.width + 10] = 'grass'
    m.places['food-1'] = { kind: 'food', pos: { x: 10, y: 10 }, lastSeenTick: 5, lastKnownAmount: 2 }
    const result = resolveHeard(m, size, 5, config)
    expect(result.confirmed.map((f) => f.placeId)).toEqual(['food-1'])
    expect(result.refuted).toEqual([])
    expect(m.heard).toEqual({})
  })

  it('refutes a fact whose tile is seen but holds nothing', () => {
    const m = memory()
    storeHeard(m, size, fact(), 0, config)
    m.tiles[10 * size.width + 10] = 'grass'
    const result = resolveHeard(m, size, 5, config)
    expect(result.refuted).toHaveLength(1)
    expect(m.heard).toEqual({})
  })

  it('confirms water when its drinking spot is seen beside water', () => {
    const m = memory()
    const water = fact({ kind: 'water', pos: { x: 5, y: 5 }, placeId: undefined })
    storeHeard(m, size, water, 0, config)
    m.tiles[5 * size.width + 5] = 'grass'
    m.tiles[5 * size.width + 6] = 'water'
    expect(resolveHeard(m, size, 3, config).confirmed).toHaveLength(1)
  })

  it('forgets a faded fact silently and keeps the rest', () => {
    const m = memory()
    storeHeard(m, size, fact({ placeId: 'old', heardTick: 0 }), 0, config)
    storeHeard(m, size, fact({ placeId: 'new', heardTick: 2000 }), 2000, config)
    const result = resolveHeard(m, size, config.forgetAfterTicks, config)
    expect(result).toEqual({ confirmed: [], refuted: [] })
    expect(Object.keys(m.heard)).toEqual(['food:new'])
  })
})
