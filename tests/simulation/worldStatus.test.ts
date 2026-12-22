import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { WOLF_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import type { FoodNode } from '../../src/simulation/engine/types'
import { listResources } from '../../src/simulation/selectors'
import { summarizeWorld } from '../../src/simulation/worldStatus'

const bushesOf = (world: ReturnType<typeof createWorld>) =>
  listResources(world).filter((resource): resource is FoodNode => resource.kind === 'food')

describe('summarizeWorld', () => {
  it('reports a new world as full', () => {
    const world = createWorld({ seed: 1 })
    const bushes = bushesOf(world)
    const capacity = bushes.length * world.config.foodCapacity
    expect(summarizeWorld(world)).toEqual({
      population: Object.keys(world.humans).length,
      everLived: 0,
      deaths: {},
      highestGeneration: 0,
      extinct: false,
      bushes: bushes.length,
      foodUnits: capacity,
      foodCapacity: capacity,
      emptyBushes: 0,
      shelters: Object.values(world.structures).map(({ id, pos, size, builderId }) => ({
        id,
        pos,
        size,
        builderId,
        inside: 0,
        capacity: world.config.shelterCapacity,
      })),
    })
  })

  it('sums the remaining food and counts empty bushes without changing the world', () => {
    const world = createWorld({ seed: 1 })
    const [first, second] = bushesOf(world)
    const full = summarizeWorld(world)
    first!.amount = 0
    second!.amount -= 1
    const before = JSON.stringify(world)

    expect(summarizeWorld(world)).toEqual({
      ...full,
      foodUnits: full.foodCapacity - first!.capacity - 1,
      emptyBushes: 1,
    })
    expect(JSON.stringify(world)).toBe(before)
  })
})

describe('summarizeWorld wolves (T-043 C4)', () => {
  it('counts wolves only when the world has them', () => {
    expect(summarizeWorld(createWorld({ seed: 1 }))).not.toHaveProperty('wolves')
    const sim = toSimConfig(normalizeOptions({ seed: 1 }))
    sim.wolves = structuredClone(WOLF_CONFIG)
    const world = createWorld({ seed: 1, sim })
    expect(summarizeWorld(world).wolves).toBe(Object.keys(world.wolves!).length)
    expect(summarizeWorld(world).wolves).toBeGreaterThan(0)
  })
})
