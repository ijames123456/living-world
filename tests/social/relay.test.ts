import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { COMMUNITIES_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { memorySystem } from '../../src/simulation/engine/systems/memory'
import type { Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { factKey, storeHeard } from '../../src/simulation/memory/heard'
import { knowHuman, type HeardFact } from '../../src/simulation/memory/memory'
import { perceive } from '../../src/simulation/perception/perceive'
import { listHumans } from '../../src/simulation/selectors'
import { shareKnowledge } from '../../src/simulation/social/knowledge'

// V3_COMMUNITIES.md section 6. relayFactor 0.8, baseConfidence and trust from the default config.

const NOW = 10_000

interface Scene {
  world: WorldState
  a: Human
  b: Human
  seer: Human
}

/** `a` and `b` are in one group and remember nothing first-hand, so relaying is all that happens. */
function scene(): Scene {
  const sim = toSimConfig(normalizeOptions({ seed: 5 }))
  sim.communities = structuredClone(COMMUNITIES_CONFIG)
  const world = createWorld({ seed: 5, sim })
  world.tick = NOW
  const [a, b, seer] = listHumans(world) as [Human, Human, Human]
  for (const human of [a, b]) {
    human.memory.tiles.fill(null)
    human.memory.places = {}
    human.memory.heard = {}
    human.memory.group = { id: 'g', sinceTick: 0, home: { x: 1, y: 1 }, members: {} }
  }
  return { world, a, b, seer }
}

/** A food fact about place `id`, as told directly by `from`. */
function food(id: string, from: Human, confidence = 0.6, extra: Partial<HeardFact> = {}): HeardFact {
  return { kind: 'food', pos: { x: 2, y: 2 }, placeId: id, fromId: from.id, heardTick: NOW, seenTick: NOW - 50, confidence, ...extra }
}

function holds(human: Human, ...facts: HeardFact[]): void {
  for (const fact of facts) human.memory.heard[factKey(fact.kind, fact.pos, fact.placeId)] = fact
}

function talk({ world, a, b }: Scene): { events: SimEvent[]; bonus: [number, number] } {
  const events: SimEvent[] = []
  const bonus = shareKnowledge(world, a, b, events)
  return { events, bonus }
}

describe('relaying inside a group', () => {
  it('passes on the most trusted directly told fact, less trusted, with its origin', () => {
    const s = scene()
    holds(s.a, food('low', s.seer, 0.3), food('high', s.seer, 0.7))
    const rng = structuredClone(s.world.rng)
    const { events, bonus } = talk(s)
    expect(Object.keys(s.b.memory.heard)).toEqual(['food:high'])
    const got = s.b.memory.heard['food:high']!
    expect(got).toMatchObject({ fromId: s.a.id, sourceId: s.seer.id, seenTick: NOW - 50, heardTick: NOW })
    expect(got.confidence).toBeCloseTo(s.world.config.social.knowledge.baseConfidence * 0.8)
    expect(events).toEqual([
      { tick: NOW, type: 'human.shared_knowledge', actors: [s.a.id, s.b.id], data: { what: 'food', secondHand: true } },
    ])
    expect(bonus).toEqual([0, 0])
    expect(s.world.rng).toEqual(rng)
  })

  it('stays under the speaker when the speaker trusts it less than the listener would', () => {
    const s = scene()
    holds(s.a, food('f', s.seer, 0.2))
    knowHuman(s.b.memory, s.a.id, NOW, s.a.position).affinity = 100
    talk(s)
    expect(s.b.memory.heard['food:f']!.confidence).toBeCloseTo(0.2 * 0.8)
  })

  it('goes one hop only', () => {
    const s = scene()
    holds(s.a, food('f', s.seer, 0.9, { sourceId: s.seer.id }))
    expect(talk(s).events).toEqual([])
    expect(s.b.memory.heard).toEqual({})
  })

  it.each<[string, (s: Scene) => void]>([
    ['they are in different groups', ({ b }) => (b.memory.group!.id = 'other')],
    ['neither is in a group', ({ a, b }) => (delete a.memory.group, delete b.memory.group)],
    ['the relay factor is 0', ({ world }) => (world.config.communities!.relayFactor = 0)],
    ['communities are off', ({ world }) => delete world.config.communities],
    ['the fact came from the listener', ({ a, b }) => holds(a, food('f', b))],
    ['the fact has faded out', ({ a, seer }) => holds(a, food('f', seer, 0.6, { heardTick: -1_000_000 }))],
  ])('tells nothing when %s', (_, spoil) => {
    const s = scene()
    holds(s.a, food('f', s.seer))
    spoil(s)
    expect(talk(s).events).toEqual([])
    expect(s.b.memory.heard).toEqual({})
  })

  it('a speaker that held back its own fact passes nothing on', () => {
    const s = scene()
    holds(s.a, food('f', s.seer))
    s.a.memory.places['own'] = { kind: 'food', pos: { x: 5, y: 5 }, lastSeenTick: NOW, lastKnownAmount: 3 }
    s.a.personality.generosity = 0
    expect(talk(s).events).toEqual([])
    expect(s.b.memory.heard).toEqual({})
  })

  it('chooses what to pass on before anything told here is stored', () => {
    const s = scene()
    s.world.config.social.knowledge.heardCapacity = 1
    s.a.memory.places['own'] = { kind: 'food', pos: { x: 5, y: 5 }, lastSeenTick: NOW, lastKnownAmount: 3 }
    s.a.personality.generosity = 1
    // What `a` tells pushes this out of `b`'s memory, after `b` has already chosen to pass it on.
    holds(s.b, food('old', s.seer, 0.1))
    talk(s)
    expect(Object.keys(s.b.memory.heard)).toEqual(['food:own'])
    expect(s.a.memory.heard['food:old']).toMatchObject({ fromId: s.b.id, sourceId: s.seer.id })
  })
})

describe('direct before second-hand', () => {
  const store = ({ world, b }: Scene, fact: HeardFact) =>
    storeHeard(b.memory, world.map, fact, NOW, world.config.social.knowledge)

  it('a direct fact replaces a second-hand one and is never replaced by one', () => {
    const s = scene()
    const second = food('f', s.a, 0.7, { sourceId: s.seer.id })
    const direct = food('f', s.seer, 0.1)
    holds(s.b, second)
    expect(store(s, direct)).toBe('unchanged')
    expect(s.b.memory.heard['food:f']).toBe(direct)
    expect(store(s, second)).toBe('unchanged')
    expect(s.b.memory.heard['food:f']).toBe(direct)
  })

  it('a full memory drops second-hand facts first', () => {
    const s = scene()
    const capacity = s.world.config.social.knowledge.heardCapacity
    for (let i = 1; i < capacity; i++) holds(s.b, food(`d${i}`, s.seer, 0.1))
    holds(s.b, food('second', s.a, 0.76, { sourceId: s.seer.id }))
    expect(store(s, food('new', s.seer, 0.05))).toBe('new')
    expect(s.b.memory.heard['food:second']).toBeUndefined()
    expect(store(s, food('other', s.a, 0.76, { sourceId: s.seer.id }))).toBe('redundant')
    expect(Object.keys(s.b.memory.heard)).toHaveLength(capacity)
  })
})

describe('confirming', () => {
  it.each<[string, string | undefined, object]>([
    ['second-hand', 'human-99', { what: 'food', secondHand: true }],
    ['direct', undefined, { what: 'food' }],
  ])('marks a %s fact found to be true', (_, sourceId, data) => {
    const s = scene()
    const pos = { ...s.b.position }
    holds(s.b, food('f', s.a, 0.6, { pos, ...(sourceId && { sourceId }) }))
    s.b.memory.tiles[pos.y * s.world.map.width + pos.x] = 'grass'
    s.b.memory.places['f'] = { kind: 'food', pos, lastSeenTick: NOW, lastKnownAmount: 1 }
    const events: SimEvent[] = []
    memorySystem(s.world, new Map(listHumans(s.world).map((h) => [h.id, perceive(s.world, h)])), events)
    expect(events.filter((e) => e.type === 'human.confirmed_knowledge')).toEqual([
      { tick: NOW, type: 'human.confirmed_knowledge', actors: [s.b.id, s.a.id], data },
    ])
  })
})
