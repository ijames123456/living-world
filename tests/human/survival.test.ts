import { describe, expect, it } from 'vitest'
import { HEAVY_TEST_TIMEOUT } from '../heavyTimeout'
import { distance, toIndex } from '../../src/shared/utils/grid'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { resourceSystem } from '../../src/simulation/engine/systems/resources'
import { tick } from '../../src/simulation/engine/tick'
import type { FoodNode, Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { listHumans, listResources } from '../../src/simulation/selectors'

const bushes = (world: WorldState) =>
  listResources(world).filter((r): r is FoodNode => r.kind === 'food')

/** A world with one human who has already seen the whole map. */
function informedWorld(seed = 1): { world: WorldState; human: Human } {
  const world = createWorld({ seed })
  const [human, ...others] = listHumans(world)
  for (const other of others) delete world.humans[other.id]
  human!.memory.tiles = [...world.map.tiles]
  for (const bush of bushes(world)) {
    human!.memory.places[bush.id] = {
      kind: 'food',
      pos: bush.pos,
      lastSeenTick: 0,
      lastKnownAmount: bush.amount,
    }
  }
  human!.needs = { hunger: 80, thirst: 80, energy: 80, social: 80 }
  return { world, human: human! }
}

function run(world: WorldState, ticks: number, until: () => boolean = () => false): SimEvent[] {
  const events: SimEvent[] = []
  for (let i = 0; i < ticks && !until(); i++) events.push(...tick(world).events)
  return events
}

describe('priority rules', () => {
  it('drinks when thirst is critical and water is known', () => {
    const { world, human } = informedWorld()
    human.needs.thirst = 15
    run(world, 1)
    expect(human.activity).toMatchObject({ kind: 'drink', reason: 'priority' })
    const events = run(world, 200, () => human.needs.thirst >= 98)
    expect(events.map((e) => e.type)).toContain('human.drank')
    expect(human.memory.experiences.at(-1)?.type).toBe('drank')
  })

  it('explores when thirst is critical and no water is known', () => {
    const world = createWorld({ seed: 1 })
    const human = listHumans(world)[0]!
    human.needs.thirst = 15
    run(world, 1)
    expect(human.memory.tiles).not.toContain('water')
    expect(human.activity).toMatchObject({ kind: 'explore', reason: 'priority' })
  })

  it('eats from the inventory when hungry', () => {
    const { world, human } = informedWorld()
    human.needs.hunger = 15
    human.inventory.food = 4
    const events = run(world, 6)
    expect(events.filter((e) => e.type === 'human.ate')).toHaveLength(3)
    expect(human.inventory.food).toBe(1)
    expect(human.needs.hunger).toBeGreaterThan(90)
  })

  it('rests until recovered when exhausted', () => {
    const { world, human } = informedWorld()
    human.needs.energy = 15
    const events = run(world, 1200, () => human.needs.energy >= 95)
    expect(events.map((e) => e.type)).toContain('human.rested')
  })
})

describe('gathering', () => {
  it('gathers one unit per three ticks until the inventory is full', () => {
    const { world, human } = informedWorld()
    const bush = bushes(world)[0]!
    human.position = { ...bush.pos }
    human.needs.hunger = 15
    run(world, 15)
    expect(human.inventory.food).toBe(5)
    expect(bush.amount).toBe(0)
  })

  it('learns that a bush was emptied out of sight and picks another', () => {
    const { world, human } = informedWorld()
    human.needs.hunger = 15
    run(world, 1)
    const targetId = human.activity.targetId!
    expect(human.activity.kind).toBe('gather')
    const bush = world.resources[targetId] as FoodNode
    bush.amount = 0

    const events = run(world, 200, () => human.memory.places[targetId]!.lastKnownAmount === 0)
    events.push(...run(world, 2))
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'human.found_empty', data: { placeId: targetId } }),
    )
    expect(human.activity.targetId).not.toBe(targetId)
  })
})

describe('regrowth', () => {
  it('adds one unit every 360 ticks and stops at capacity', () => {
    const world = createWorld({ seed: 1 })
    const bush = bushes(world)[0]!
    bush.amount = 3
    const advance = (ticks: number) => {
      for (let i = 0; i < ticks; i++) resourceSystem(world)
    }
    advance(359)
    expect(bush.amount).toBe(3)
    advance(1)
    expect(bush.amount).toBe(4)
    advance(2000)
    expect(bush.amount).toBe(bush.capacity)
  })
})

describe('knowledge boundary', () => {
  it('never targets a tile or place missing from memory', () => {
    const violations: string[] = []
    // Ticks on a 256 x 256 map cost about 1 ms, so this uses fewer seeds than on 64 x 64.
    for (let seed = 0; seed < 5; seed++) {
      const world = createWorld({ seed })
      for (let t = 0; t < 3000; t++) {
        tick(world)
        for (const human of listHumans(world)) {
          const { kind, target, targetId } = human.activity
          const unknownTile = target && human.memory.tiles[toIndex(world.map, target)] === null
          // Socialize and converse aim at a remembered human, everything else at a place.
          const aimsAtHuman = kind === 'socialize' || kind === 'converse'
          const known = aimsAtHuman ? human.memory.humans : human.memory.places
          const unknownTarget = targetId && !known[targetId]
          if (unknownTile || unknownTarget) violations.push(`seed ${seed} tick ${t} ${human.id}`)
        }
      }
    }
    expect(violations).toEqual([])
  }, HEAVY_TEST_TIMEOUT)
})

describe('long run', () => {
  it('keeps everyone fed, watered and rested for 10 000 ticks', () => {
    // 5 seeds keep this near a minute on a 256 x 256 map. A longer check of 40 seeds
    // is run by hand when the AI or the balance changes.
    const SEEDS = 5
    const TICKS = 10_000
    const stats = new Map<string, { away: number; food: number }>()
    const worst = { water: 0, energy: 0 }
    const failures: string[] = []

    for (let seed = 0; seed < SEEDS; seed++) {
      const world = createWorld({ seed })
      const home = Object.values(world.structures)[0]!
      const centre = { x: home.pos.x + 1, y: home.pos.y + 1 }
      const critical = new Map<string, { water: number; energy: number }>()
      for (let t = 0; t < TICKS; t++) {
        tick(world)
        for (const { id, identity, needs, status, position, inventory } of listHumans(world)) {
          const count = critical.get(id) ?? { water: 0, energy: 0 }
          critical.set(id, count)
          if (status.critical.includes('hunger') || status.critical.includes('thirst')) count.water++
          if (status.critical.includes('energy')) count.energy++
          const total = stats.get(identity.archetype) ?? { away: 0, food: 0 }
          stats.set(identity.archetype, total)
          total.away += distance(position, centre)
          total.food += inventory.food
          const inRange = Object.values(needs).every((v) => v >= 0 && v <= 100)
          if (!inRange || needs.hunger === 0 || needs.thirst === 0) {
            failures.push(`seed ${seed} tick ${t} ${id}`)
          }
        }
      }
      for (const count of critical.values()) {
        worst.water = Math.max(worst.water, count.water / TICKS)
        worst.energy = Math.max(worst.energy, count.energy / TICKS)
      }
    }

    const perTick = (archetype: string) => {
      const { away, food } = stats.get(archetype)!
      return { away: away / (SEEDS * TICKS), food: food / (SEEDS * TICKS) }
    }
    console.log({ worst, explorer: perTick('explorer'), settler: perTick('settler') })
    expect(failures.slice(0, 5)).toEqual([])
    expect(worst.water).toBeLessThan(0.05)
    expect(worst.energy).toBeLessThan(0.1)
    // Once water is known, the home range grows with curiosity (D-049), so explorers
    // range far from home and settlers stay near it.
    expect(perTick('explorer').away).toBeGreaterThanOrEqual(3 * perTick('settler').away)
    expect(perTick('settler').food).toBeGreaterThan(perTick('explorer').food)
  }, 600_000)
})
