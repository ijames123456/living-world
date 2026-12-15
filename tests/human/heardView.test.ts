import { describe, expect, it } from 'vitest'
import { createWorld } from '../../src/simulation/engine/createWorld'
import type { Human } from '../../src/simulation/engine/types'
import type { HeardFact } from '../../src/simulation/memory/memory'
import { getHeard, listHumans } from '../../src/simulation/selectors'

function fact(over: Partial<HeardFact>): HeardFact {
  return {
    kind: 'food',
    pos: { x: 0, y: 0 },
    fromId: 'x',
    heardTick: 0,
    seenTick: 0,
    confidence: 0.5,
    ...over,
  }
}

describe('getHeard', () => {
  it('is empty when nothing was heard', () => {
    const world = createWorld({ seed: 1 })
    expect(getHeard(world, listHumans(world)[0]!)).toEqual([])
  })

  it('names the speaker, sorts by confidence then key, and fades with age', () => {
    const world = createWorld({ seed: 1 })
    const [human, other] = listHumans(world) as [Human, Human]
    human.memory.heard['food:b'] = fact({ fromId: other.id, confidence: 0.5 })
    human.memory.heard['food:a'] = fact({ fromId: other.id, confidence: 0.5 })
    human.memory.heard['water:1,1'] = fact({ kind: 'water', confidence: 0.9 })

    const view = getHeard(world, human)
    expect(view.map((v) => v.key)).toEqual(['water:1,1', 'food:a', 'food:b'])
    expect(view[1]!.fromName).toBe(other.identity.name)
    expect(view[0]!.fromName).toBe('x')

    const { forgetAfterTicks } = world.config.social.knowledge
    world.tick = forgetAfterTicks / 2
    expect(getHeard(world, human)[1]!.confidence).toBeCloseTo(0.25)
    world.tick = forgetAfterTicks * 2
    expect(getHeard(world, human).every((v) => v.confidence === 0)).toBe(true)
  })
})
