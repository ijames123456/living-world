import { describe, expect, it } from 'vitest'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { needsSystem } from '../../src/simulation/engine/systems/needs'
import { tick } from '../../src/simulation/engine/tick'
import type { SimEvent, WorldState } from '../../src/simulation/engine/types'
import { listHumans } from '../../src/simulation/selectors'

function run(world: WorldState, ticks: number): SimEvent[] {
  const events: SimEvent[] = []
  for (let i = 0; i < ticks; i++) events.push(...tick(world).events)
  return events
}

/** Needs only, so that nobody acts to satisfy them. */
function drain(world: WorldState, ticks: number): void {
  for (let i = 0; i < ticks; i++) needsSystem(world, [])
}

const firstHuman = (world: WorldState) => listHumans(world)[0]!

describe('tick', () => {
  it('is deterministic over 2000 ticks, including after serialization', () => {
    const a = createWorld({ seed: 11 })
    const b = createWorld({ seed: 11 })
    run(a, 1000)
    run(b, 1000)
    const restored: WorldState = JSON.parse(JSON.stringify(b))
    run(a, 1000)
    run(restored, 1000)
    expect(JSON.stringify(restored)).toBe(JSON.stringify(a))
    expect(a.tick).toBe(2000)
  })

  it('drains needs at the configured rate and never below zero', () => {
    const world = createWorld({ seed: 1 })
    const before = firstHuman(world).needs.thirst
    drain(world, 96)
    expect(firstHuman(world).needs.thirst).toBeCloseTo(before - 10)
    drain(world, 5000)
    expect(Object.values(firstHuman(world).needs)).toEqual([0, 0, 0, 0])
  })

  it('reports each critical need once and slows a starving human', () => {
    const world = createWorld({ seed: 1 })
    const human = firstHuman(world)
    human.needs.thirst = 20.05
    const events = run(world, 3).filter(
      (e) => e.actors[0] === human.id && e.type === 'human.need_critical',
    )
    expect(events).toEqual([
      { tick: 1, type: 'human.need_critical', actors: [human.id], data: { need: 'thirst' } },
    ])
    expect(human.status).toEqual({ critical: ['thirst'], speedMultiplier: 0.5 })
  })

  it('drains energy faster while starving', () => {
    const world = createWorld({ seed: 1 })
    const human = firstHuman(world)
    human.needs.hunger = 5
    human.needs.energy = 80
    run(world, 1)
    expect(human.needs.energy).toBeCloseTo(80 - (100 / 1200) * 1.5)
  })
})
