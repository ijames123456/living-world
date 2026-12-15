import { describe, expect, it } from 'vitest'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { factKey } from '../../src/simulation/memory/heard'
import type { HeardFact } from '../../src/simulation/memory/memory'
import { listHumans, listResources } from '../../src/simulation/selectors'

function setup(seed = 1): { world: WorldState; human: Human; other: Human } {
  const world = createWorld({ seed })
  const [human, other] = listHumans(world) as [Human, Human]
  return { world, human, other }
}

/** A bush the human is standing next to, so it sees it on the next tick. */
function nearbyBush(world: WorldState, human: Human) {
  const bush = listResources(world).find((r) => r.kind === 'food')!
  human.position = { x: bush.pos.x, y: bush.pos.y }
  return bush
}

function hear(human: Human, over: Partial<HeardFact>, tick = 0): string {
  const fact: HeardFact = {
    kind: 'food',
    pos: { x: 0, y: 0 },
    fromId: 'x',
    heardTick: tick,
    seenTick: tick,
    confidence: 0.8,
    ...over,
  }
  const key = factKey(fact.kind, fact.pos, fact.placeId)
  human.memory.heard[key] = fact
  return key
}

const types = (events: SimEvent[]) => events.map((e) => e.type)

describe('confirmed and forgotten hearsay', () => {
  it('confirms a told bush once the human sees it', () => {
    const { world, human, other } = setup()
    const bush = nearbyBush(world, human)
    const key = hear(human, { pos: bush.pos, placeId: bush.id, fromId: other.id })

    const { events } = tick(world)
    expect(human.memory.heard[key]).toBeUndefined()
    const confirmed = events.filter((e) => e.type === 'human.confirmed_knowledge')
    expect(confirmed).toEqual([
      { tick: world.tick, type: 'human.confirmed_knowledge', actors: [human.id, other.id], data: { what: 'food' } },
    ])
    expect(human.memory.experiences.some((e) => e.type === 'heard_confirmed' && e.fromId === other.id)).toBe(true)
    // What it saw itself, not what it was told, is in `places`.
    expect(human.memory.places[bush.id]?.kind).toBe('food')
  })

  it('keeps hearsay about a place that has not been seen', () => {
    const { world, human } = setup()
    const key = hear(human, { pos: { x: 250, y: 250 }, placeId: 'far-away' })
    const { events } = tick(world)
    expect(human.memory.heard[key]).toBeDefined()
    expect(types(events)).not.toContain('human.confirmed_knowledge')
  })

  it('refutes a told bush that is not there, with an experience and no event', () => {
    const { world, human } = setup()
    const bush = nearbyBush(world, human)
    const key = hear(human, { pos: bush.pos, placeId: 'no-such-bush' })
    const { events } = tick(world)
    expect(human.memory.heard[key]).toBeUndefined()
    expect(types(events)).not.toContain('human.confirmed_knowledge')
    expect(human.memory.experiences.some((e) => e.type === 'heard_wrong')).toBe(true)
  })

  it('forgets hearsay that has faded, silently', () => {
    const { world, human } = setup()
    const { forgetAfterTicks } = world.config.social.knowledge
    const key = hear(human, { pos: { x: 250, y: 250 }, placeId: 'far-away' })
    world.tick = forgetAfterTicks
    const { events } = tick(world)
    expect(human.memory.heard[key]).toBeUndefined()
    expect(types(events)).not.toContain('human.confirmed_knowledge')
    expect(human.memory.experiences.some((e) => e.type.startsWith('heard'))).toBe(false)
  })

  it('is deterministic', () => {
    const run = () => {
      const { world, human, other } = setup()
      const bush = nearbyBush(world, human)
      hear(human, { pos: bush.pos, placeId: bush.id, fromId: other.id })
      for (let i = 0; i < 50; i++) tick(world)
      return JSON.stringify(world)
    }
    expect(run()).toBe(run())
  })
})
