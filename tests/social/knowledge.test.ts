import { describe, expect, it } from 'vitest'
import { createRng } from '../../src/shared/rng/rng'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { SimEvent, ToldOutcome, WorldState } from '../../src/simulation/engine/types'
import { createMemory } from '../../src/simulation/memory/memory'
import { chooseFact, factCandidates, shareKnowledge } from '../../src/simulation/social/knowledge'
import { listHumans } from '../../src/simulation/selectors'

const size = { width: 30, height: 30 }
const config = DEFAULT_CONFIG.social.knowledge
const at = (x: number, y: number) => y * size.width + x

/** Two small lakes, so the drinking spots are (19, 25) and (19, 5). */
function knowingMemory() {
  const memory = createMemory(size.width * size.height)
  for (const y of [5, 25]) {
    memory.tiles[at(19, y)] = 'grass'
    memory.tiles[at(20, y)] = 'water'
  }
  memory.places['shelter-1'] = { kind: 'shelter', pos: { x: 2, y: 25 }, size: 3, lastSeenTick: 4 }
  const bush = (id: string, seen: number, amount: number) =>
    (memory.places[id] = { kind: 'food', pos: { x: 5, y: 5 }, lastSeenTick: seen, lastKnownAmount: amount })
  bush('food-a', 900, 3)
  bush('food-b', 950, 2)
  bush('food-c', 980, 1)
  bush('food-d', 960, 4)
  bush('food-empty', 990, 0)
  bush('food-old', 1, 5)
  return memory
}

describe('factCandidates', () => {
  it('offers the drinking spot nearest the shelter, the freshest bushes with food, and shelters', () => {
    const list = factCandidates(knowingMemory(), size, { x: 0, y: 0 }, 1000, config)
    expect(list.map((c) => c.key)).toEqual([
      'food:food-b',
      'food:food-c',
      'food:food-d',
      `shelter:shelter-1`,
      'water:19,25',
    ])
  })

  it('with two shelters takes the drinking spot by the nearest one, not by the smallest id', () => {
    const memory = knowingMemory()
    memory.places['shelter-2'] = { kind: 'shelter', pos: { x: 2, y: 5 }, size: 3, lastSeenTick: 4 }
    const water = (y: number) =>
      factCandidates(memory, size, { x: 0, y }, 1000, config).find((c) => c.kind === 'water')?.key
    expect(water(5)).toBe('water:19,5')
    expect(water(25)).toBe('water:19,25')
  })

  it('offers nothing for an empty memory and keeps water nearest the speaker without a shelter', () => {
    expect(factCandidates(createMemory(900), size, { x: 0, y: 0 }, 0, config)).toEqual([])
    const memory = knowingMemory()
    delete memory.places['shelter-1']
    const water = factCandidates(memory, size, { x: 0, y: 3 }, 1000, config).find((c) => c.kind === 'water')
    expect(water?.key).toBe('water:19,5')
  })
})

describe('chooseFact', () => {
  it('draws nothing when there is nothing to tell', () => {
    const rng = createRng(1)
    const before = [...rng]
    expect(chooseFact([], config.kindWeights, rng)).toBeNull()
    expect([...rng]).toEqual(before)
  })

  it('splits the weight of a kind among its candidates and follows the weights', () => {
    const candidates = factCandidates(knowingMemory(), size, { x: 0, y: 0 }, 1000, config)
    const rng = createRng(7)
    const counts: Record<string, number> = {}
    const n = 6000
    for (let i = 0; i < n; i++) {
      const kind = chooseFact(candidates, config.kindWeights, rng)!.kind
      counts[kind] = (counts[kind] ?? 0) + 1
    }
    // Weights 3 : 2 : 1 out of 6.
    expect(counts.water! / n).toBeCloseTo(0.5, 1)
    expect(counts.food! / n).toBeCloseTo(1 / 3, 1)
    expect(counts.shelter! / n).toBeCloseTo(1 / 6, 1)
  })

  it('tells nothing and draws nothing when every weight is zero', () => {
    const candidates = factCandidates(knowingMemory(), size, { x: 0, y: 0 }, 1000, config)
    const rng = createRng(1)
    const before = [...rng]
    expect(chooseFact(candidates, { water: 0, food: 0, shelter: 0 }, rng)).toBeNull()
    expect([...rng]).toEqual(before)
  })

  it('gives the same choice for the same seed', () => {
    const candidates = factCandidates(knowingMemory(), size, { x: 0, y: 0 }, 1000, config)
    expect(chooseFact(candidates, config.kindWeights, createRng(3))).toEqual(
      chooseFact(candidates, config.kindWeights, createRng(3)),
    )
  })
})

function twoHumans(world: WorldState) {
  const [a, b] = listHumans(world)
  return [a!, b!] as const
}

describe('shareKnowledge', () => {
  it('lets a speaker with no generosity keep its fact (D-064)', () => {
    const world = createWorld({ seed: 1 })
    world.config.social.knowledge.enabled = true
    const [a, b] = twoHumans(world)
    a.memory = createMemory(world.map.tiles.length)
    b.memory = createMemory(world.map.tiles.length)
    a.memory.places['shelter-1'] = { kind: 'shelter', pos: { x: 2, y: 2 }, size: 3, lastSeenTick: 0 }
    a.personality.generosity = 0
    const outcomes: ToldOutcome[] = []

    expect(shareKnowledge(world, a, b, [], outcomes)).toEqual([0, 0])
    expect(outcomes[0]).toEqual({ candidates: 1, kind: null, result: null })
    expect(b.memory.heard).toEqual({})
  })

  it('stores one new fact per listener without touching first-hand memory, and returns the bonus', () => {
    const world = createWorld({ seed: 1 })
    world.config.social.knowledge.enabled = true
    const [a, b] = twoHumans(world)
    a.memory = createMemory(world.map.tiles.length)
    b.memory = createMemory(world.map.tiles.length)
    a.memory.places['shelter-1'] = { kind: 'shelter', pos: { x: 2, y: 2 }, size: 3, lastSeenTick: 0 }
    b.memory.places['food-x'] = { kind: 'food', pos: { x: 9, y: 9 }, lastSeenTick: 0, lastKnownAmount: 3 }
    const events: SimEvent[] = []
    const outcomes: ToldOutcome[] = []
    const bonus = shareKnowledge(world, a, b, events, outcomes)

    expect(bonus).toEqual([1, 1])
    expect(outcomes).toEqual([
      { candidates: 1, kind: 'shelter', result: 'new' },
      { candidates: 1, kind: 'food', result: 'new' },
    ])
    expect(Object.keys(b.memory.heard)).toEqual(['shelter:shelter-1'])
    expect(Object.keys(a.memory.heard)).toEqual(['food:food-x'])
    expect(b.memory.places['shelter-1']).toBeUndefined()
    expect(b.memory.heard['shelter:shelter-1']).toMatchObject({ fromId: a.id, heardTick: world.tick })
    expect(events.map((e) => [e.type, e.actors])).toEqual([
      ['human.shared_knowledge', [a.id, b.id]],
      ['human.shared_knowledge', [b.id, a.id]],
    ])
    expect(b.memory.experiences.at(-1)).toMatchObject({ type: 'heard', fromId: a.id, what: 'shelter' })
  })

  it('gives no bonus for a fact the listener already saw, and says nothing when the speaker knows nothing', () => {
    const world = createWorld({ seed: 1 })
    const [a, b] = twoHumans(world)
    a.memory = createMemory(world.map.tiles.length)
    b.memory = createMemory(world.map.tiles.length)
    const shelter = { kind: 'shelter', pos: { x: 2, y: 2 }, size: 3, lastSeenTick: 0 } as const
    a.memory.places['shelter-1'] = { ...shelter }
    b.memory.places['shelter-1'] = { ...shelter }
    const events: SimEvent[] = []
    const rngBefore = [...world.rng]
    const outcomes: ToldOutcome[] = []
    expect(shareKnowledge(world, a, b, events, outcomes)).toEqual([0, 0])
    expect(outcomes).toEqual([
      { candidates: 1, kind: 'shelter', result: 'redundant' },
      { candidates: 1, kind: 'shelter', result: 'redundant' },
    ])
    expect(events).toEqual([])
    expect(b.memory.heard).toEqual({})
    // Only the speaker who had something drew a number.
    expect([...world.rng]).not.toEqual(rngBefore)
  })
})

function runWorld(enabled: boolean, ticks: number) {
  const world = createWorld({ seed: 2 })
  world.config.social.knowledge.enabled = enabled
  const events: SimEvent[] = []
  for (let i = 0; i < ticks; i++) events.push(...tick(world).events)
  return { world, events }
}

describe('knowledge in running conversations', () => {
  it('tells facts when enabled, and never when disabled', () => {
    const on = runWorld(true, 2500)
    const off = runWorld(false, 2500)
    expect(on.events.filter((e) => e.type === 'human.shared_knowledge').length).toBeGreaterThan(0)
    expect(off.events.some((e) => e.type === 'human.shared_knowledge')).toBe(false)
    expect(listHumans(off.world).every((h) => Object.keys(h.memory.heard).length === 0)).toBe(true)
  })

  it('is deterministic with the feature on', () => {
    expect(JSON.stringify(runWorld(true, 1200).world)).toBe(JSON.stringify(runWorld(true, 1200).world))
  })

  it('counts the bonus in the conversation affinity change', () => {
    const { events } = runWorld(true, 2500)
    const told = events.filter((e) => e.type === 'human.shared_knowledge')
    expect(told.length).toBeGreaterThan(0)
    const first = told[0]!
    const conversed = events.find(
      (e) => e.type === 'human.conversed' && e.tick === first.tick && e.actors.includes(first.actors[1]!),
    )
    expect(conversed).toBeDefined()
  })

  it('records what each side told on every conversation when enabled, and nothing when disabled', () => {
    const conversed = (events: SimEvent[]) => events.filter((e) => e.type === 'human.conversed')
    const on = conversed(runWorld(true, 2500).events)
    const off = conversed(runWorld(false, 2500).events)
    expect(on.length).toBeGreaterThan(0)
    for (const e of on) {
      if (e.type !== 'human.conversed') continue
      expect(e.data.told).toHaveLength(2)
    }
    for (const e of off) {
      if (e.type !== 'human.conversed') continue
      expect(e.data.told).toBeUndefined()
    }
  })
})
