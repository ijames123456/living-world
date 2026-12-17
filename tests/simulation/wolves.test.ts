import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { distance, toIndex } from '../../src/shared/utils/grid'
import { DEFAULT_CONFIG, POPULATION_CONFIG, validateConfig, WOLF_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import type { WorldState } from '../../src/simulation/engine/types'
import { listStructures, listWolves } from '../../src/simulation/selectors'
import { contains } from '../../src/simulation/world/structures'
import { reachableFrom } from '../../src/simulation/world/validate'
import { nearSpawns } from '../../src/simulation/world/wolves'

// T-043 C4 PR 2: wolves.

/** The default config with population and wolves on. */
function wolfConfig(): SimConfig {
  const config = structuredClone(DEFAULT_CONFIG)
  config.population = structuredClone(POPULATION_CONFIG)
  config.wolves = structuredClone(WOLF_CONFIG)
  return config
}

describe('wolf config (T-043 C4)', () => {
  it('accepts the wolf block with population', () => {
    expect(() => validateConfig(wolfConfig())).not.toThrow()
  })

  it('rejects wolves without population', () => {
    const config = wolfConfig()
    delete config.population
    expect(() => validateConfig(config)).toThrow(/wolves need population/)
  })

  it.each(['count', 'moveEveryTicks', 'senseRadius', 'minSpawnDistance', 'humanCooldownTicks', 'satedTicks', 'alarmTicks', 'alarmShelterStepsFactor'] as const)(
    'rejects wolves.%s that is not an integer of at least 1',
    (key) => {
      for (const bad of [0, 1.5, Number.NaN, undefined]) {
        const config = wolfConfig()
        ;(config.wolves as unknown as Record<string, unknown>)[key] = bad
        expect(() => validateConfig(config)).toThrow(new RegExp(`wolves.${key}`))
      }
    },
  )

  it('is absent from the default config', () => {
    expect('wolves' in DEFAULT_CONFIG).toBe(false)
  })
})

/** A New Game config with wolves on, whether or not `toSimConfig` sets them. */
function newGameWolves(seed: number): SimConfig {
  const sim = toSimConfig(normalizeOptions({ seed }))
  sim.wolves = structuredClone(WOLF_CONFIG)
  return sim
}

/** A New Game world with wolves on. */
function wolfWorld(seed: number, edit?: (sim: SimConfig) => void): WorldState {
  const sim = newGameWolves(seed)
  edit?.(sim)
  return createWorld({ seed, sim })
}

/** The world as JSON with every trace of wolves taken out. */
function withoutWolves(world: WorldState): string {
  const copy = structuredClone(world)
  delete copy.wolves
  delete copy.wolfRng
  delete copy.config.wolves
  return JSON.stringify(copy)
}

describe('wolf placement (T-043 C4)', () => {
  it.each([1, 2, 7])('seed %i: six wolves on distinct reachable grass, far from every spawn', (seed) => {
    const world = wolfWorld(seed)
    const wolves = listWolves(world)
    expect(wolves.map((wolf) => wolf.id).sort()).toEqual(['wolf-1', 'wolf-2', 'wolf-3', 'wolf-4', 'wolf-5', 'wolf-6'])
    const reached = reachableFrom(world.map, world.spawnPoints[0]!)
    const tiles = wolves.map((wolf) => toIndex(world.map, wolf.pos))
    expect(new Set(tiles).size).toBe(6)
    for (const wolf of wolves) {
      const index = toIndex(world.map, wolf.pos)
      expect(world.map.tiles[index]).toBe('grass')
      expect(reached[index]).toBe(true)
      expect(wolf.satedUntil).toBe(0)
      expect(listStructures(world).some((s) => contains(s, wolf.pos))).toBe(false)
      for (const spawn of world.spawnPoints) expect(distance(world.map, wolf.pos, spawn)).toBeGreaterThanOrEqual(30)
    }
    expect(world.wolfRng).toHaveLength(4)
  })

  it('the same seed gives the same wolves', () => {
    expect(wolfWorld(4).wolves).toEqual(wolfWorld(4).wolves)
    expect(wolfWorld(4).wolves).not.toEqual(wolfWorld(5).wolves)
  })

  it('leaves rng, animalRng, nextId, deer and humans as in the same world without wolves', () => {
    const sim = newGameWolves(3)
    const on = createWorld({ seed: 3, sim })
    delete sim.wolves
    const off = createWorld({ seed: 3, sim })
    expect(withoutWolves(on)).toBe(JSON.stringify(off))
    expect(on.rng).toEqual(off.rng)
    expect(on.animalRng).toEqual(off.animalRng)
    expect(on.nextId).toBe(off.nextId)
  })

  it('off: no wolves and no wolf stream', () => {
    const world = createWorld({ seed: 1, sim: toSimConfig(normalizeOptions({ seed: 1 })) })
    expect('wolves' in world).toBe(false)
    expect('wolfRng' in world).toBe(false)
    expect('wolves' in createWorld({ seed: 1 })).toBe(false)
  })

  it('with too little room places fewer wolves, even none, without throwing', () => {
    const none = wolfWorld(1, (sim) => {
      sim.wolves!.minSpawnDistance = 129
    })
    expect(none.wolves).toEqual({})
    expect(none.wolfRng).toHaveLength(4)
    const many = wolfWorld(1, (sim) => {
      sim.wolves!.minSpawnDistance = 100
      sim.wolves!.count = 100_000
    })
    const placed = listWolves(many).length
    expect(placed).toBeGreaterThan(0)
    expect(placed).toBeLessThan(100_000)
  })

  it('the spawn mask is a square folded across joined edges and cut at hard ones', () => {
    const wrapped = nearSpawns({ width: 10, height: 10, wrap: true }, [{ x: 0, y: 0 }], 2)
    const marked = (cells: boolean[]) => cells.flatMap((near, index) => (near ? [index] : []))
    expect(marked(wrapped)).toEqual([0, 1, 9, 10, 11, 19, 90, 91, 99])
    const hard = nearSpawns({ width: 10, height: 10 }, [{ x: 0, y: 0 }], 2)
    expect(marked(hard)).toEqual([0, 1, 10, 11])
  })
})
