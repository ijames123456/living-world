import { describe, expect, it } from 'vitest'
import { restoreWorld, SAVE_SCHEMA } from '../../src/app/saveGame'
import { distance, toIndex } from '../../src/shared/utils/grid'
import { DEFAULT_CONFIG, validateConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { WorldState } from '../../src/simulation/engine/types'
import { listAnimals } from '../../src/simulation/selectors'
import { contains } from '../../src/simulation/world/structures'
import { reachableFrom } from '../../src/simulation/world/validate'

/** A world with animals on (T-031c). */
function animalWorld(seed: number): WorldState {
  const sim = structuredClone(DEFAULT_CONFIG)
  sim.animals.enabled = true
  return createWorld({ seed, sim })
}

function run(world: WorldState, ticks: number): WorldState {
  for (let i = 0; i < ticks; i++) tick(world)
  return world
}

describe('animals (T-031c)', () => {
  it('are off by default and leave no trace in the world', () => {
    const world = run(createWorld({ seed: 1 }), 10)
    expect('animals' in world).toBe(false)
    expect('animalRng' in world).toBe(false)
    expect(listAnimals(world)).toEqual([])
  })

  it('start on distinct reachable grass, the same for the same seed', () => {
    const world = animalWorld(3)
    const reached = reachableFrom(world.map, world.spawnPoints[0]!)
    const tiles = listAnimals(world).map((animal) => toIndex(world.map, animal.pos))
    expect(tiles).toHaveLength(world.config.animals.count)
    expect(new Set(tiles).size).toBe(tiles.length)
    for (const index of tiles) {
      expect(world.map.tiles[index]).toBe('grass')
      expect(reached[index]).toBe(true)
    }
    expect(listAnimals(animalWorld(3))).toEqual(listAnimals(world))
  })

  it('change nothing else in a run', () => {
    const withAnimals = run(animalWorld(2), 500)
    const without = run(createWorld({ seed: 2 }), 500)
    const { animals, animalRng, config, ...rest } = withAnimals
    expect(animals).toBeDefined()
    expect(animalRng).toBeDefined()
    expect({ ...rest, config: { ...config, animals: without.config.animals } }).toEqual(without)
  })

  it('wander one tile at a time, on grass and outside shelters', () => {
    const world = animalWorld(4)
    const start = listAnimals(world).map((animal) => ({ ...animal.pos }))
    let before = start
    for (let i = 0; i < 400; i++) {
      tick(world)
      const now = listAnimals(world).map((animal) => ({ ...animal.pos }))
      now.forEach((pos, n) => {
        expect(distance(pos, before[n]!)).toBeLessThanOrEqual(1)
        expect(world.map.tiles[toIndex(world.map, pos)]).toBe('grass')
        for (const structure of Object.values(world.structures)) expect(contains(structure, pos)).toBe(false)
      })
      before = now
    }
    expect(before).not.toEqual(start)
  })

  it('survive a save, and a schema 8 save loads without any', () => {
    const world = run(animalWorld(5), 20)
    const loaded = restoreWorld(JSON.parse(JSON.stringify({ schema: SAVE_SCHEMA, world })))!
    expect(loaded).toEqual(world)
    expect(listAnimals(run(loaded, 100))).toEqual(listAnimals(run(world, 100)))

    const old = createWorld({ seed: 5 })
    delete (old.config as { animals?: unknown }).animals
    const upgraded = restoreWorld({ schema: 8, world: old })!
    expect(upgraded.config.animals.enabled).toBe(false)
    expect(upgraded.animals).toBeUndefined()
  })

  it('rejects an animal config the simulation cannot run', () => {
    for (const [key, value] of [['moveEveryTicks', 0], ['moveEveryTicks', 1.5], ['count', -1], ['count', 2.5]] as const) {
      const config = structuredClone(DEFAULT_CONFIG)
      config.animals[key] = value
      expect(() => validateConfig(config), `${key} ${value}`).toThrow(new RegExp(`animals.${key}`))
    }
  })
})
