import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { distance, toIndex } from '../../src/shared/utils/grid'
import { DEFAULT_CONFIG, POPULATION_CONFIG, REST_CONFIG, validateConfig, WOLF_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { wolfSystem } from '../../src/simulation/engine/systems/wolves'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { removeHuman } from '../../src/simulation/human/life'
import { listHumans, listStructures, listWolves } from '../../src/simulation/selectors'
import { stampShelter, entryOf } from '../../src/simulation/world/shelters'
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
    const sim = toSimConfig(normalizeOptions({ seed: 1 }))
    expect(sim.wolves).toEqual({ ...WOLF_CONFIG, rest: REST_CONFIG })
    delete sim.wolves
    const world = createWorld({ seed: 1, sim })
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

/**
 * A wolf world on an open field: every tile grass, no shelter, no wolf, and two humans away from
 * the action. Tests then put wolves and humans where they need them and call `wolfSystem`.
 */
function field(seed = 1): { world: WorldState; a: Human; b: Human } {
  const world = wolfWorld(seed)
  world.map.tiles.fill('grass')
  world.structures = {}
  world.wolves = {}
  world.animals = {}
  const [a, b, ...rest] = listHumans(world)
  for (const human of rest) delete world.humans[human.id]
  a!.position = { x: 100, y: 100 }
  b!.position = { x: 200, y: 200 }
  a!.activity = idle(0)
  b!.activity = idle(0)
  return { world, a: a!, b: b! }
}

function putWolf(world: WorldState, id: string, pos: { x: number; y: number }, satedUntil = 0): void {
  world.wolves![id] = { id, pos: { ...pos }, satedUntil }
}

/** A rest under way outdoors, the only rest a wolf bites. */
function restOutdoors(human: Human, at: { x: number; y: number }): void {
  human.position = { ...at }
  human.activity = { ...idle(0), kind: 'rest', workTicks: 3, reason: 'utility' }
}

/** One wolf move at `tick`, which must be even. */
function act(world: WorldState, at: number): SimEvent[] {
  world.tick = at
  const events: SimEvent[] = []
  wolfSystem(world, events)
  return events
}

describe('wolf moves (T-043 C4)', () => {
  it('acts only on ticks that are a multiple of moveEveryTicks', () => {
    const { world } = field()
    putWolf(world, 'wolf-1', { x: 10, y: 10 })
    const rng = [...world.wolfRng!]
    act(world, 101)
    expect(world.wolves!['wolf-1']!.pos).toEqual({ x: 10, y: 10 })
    expect(world.wolfRng).toEqual(rng)
    act(world, 102)
    expect(world.wolfRng).not.toEqual(rng)
  })

  it('chases a human resting outdoors 6 steps away without a draw, but not one 7 away', () => {
    const { world, a } = field()
    restOutdoors(a, { x: 100, y: 100 })
    putWolf(world, 'wolf-1', { x: 103, y: 103 })
    const rng = [...world.wolfRng!]
    act(world, 2)
    expect(world.wolves!['wolf-1']!.pos).toEqual({ x: 103, y: 102 })
    expect(world.wolfRng).toEqual(rng)
    world.wolves!['wolf-1']!.pos = { x: 104, y: 103 }
    act(world, 4)
    expect(world.wolfRng).not.toEqual(rng)
  })

  it('chases the nearest human, the smaller id on a tie', () => {
    const { world, a, b } = field()
    restOutdoors(a, { x: 100, y: 100 })
    restOutdoors(b, { x: 100, y: 104 })
    putWolf(world, 'wolf-1', { x: 100, y: 102 })
    act(world, 2)
    expect(world.wolves!['wolf-1']!.pos).toEqual({ x: 100, y: 101 })
  })

  it('chases across the joined edge', () => {
    const { world, a } = field()
    restOutdoors(a, { x: 255, y: 50 })
    putWolf(world, 'wolf-1', { x: 1, y: 50 })
    act(world, 2)
    expect(world.wolves!['wolf-1']!.pos).toEqual({ x: 0, y: 50 })
    const events = act(world, 4)
    expect(events.map((e) => e.type)).toEqual(['human.attacked'])
  })

  it('a wolf on the human\'s own tile steps off it, then bites', () => {
    const { world, a } = field()
    restOutdoors(a, { x: 100, y: 100 })
    putWolf(world, 'wolf-1', { x: 100, y: 100 })
    expect(act(world, 2)).toEqual([])
    expect(world.wolves!['wolf-1']!.pos).toEqual({ x: 100, y: 99 })
    expect(act(world, 4).map((e) => e.type)).toEqual(['human.attacked'])
  })

  it('a bite takes HP, ends the rest and is remembered; the wolf is sated', () => {
    const { world, a } = field()
    restOutdoors(a, { x: 100, y: 100 })
    putWolf(world, 'wolf-1', { x: 101, y: 100 })
    const hp = a.life!.hp
    const events = act(world, 50)
    expect(events).toEqual([{ tick: 50, type: 'human.attacked', actors: [a.id], data: { wolfId: 'wolf-1', hp: hp - 30 } }])
    expect(a.life!.hp).toBe(hp - 30)
    expect(a.life!.lastHarm).toBe('wolf')
    expect(a.life!.lastAttackedTick).toBe(50)
    expect(a.activity).toEqual(idle(50))
    expect(a.memory.experiences.at(-1)).toEqual({ tick: 50, type: 'attacked', withId: 'wolf-1' })
    expect(world.wolves!['wolf-1']!.satedUntil).toBe(50 + 720)
    expect(world.wolves!['wolf-1']!.pos).toEqual({ x: 101, y: 100 })
  })

  it('bites only a human resting outdoors', () => {
    const { world, a } = field()
    putWolf(world, 'wolf-1', { x: 101, y: 100 })
    a.position = { x: 100, y: 100 }
    // Idle, walking to a shelter to rest, and the first tick of a rest (it may still get in).
    const rests = [
      idle(0),
      { ...idle(0), kind: 'rest' as const, targetId: 'shelter-9', path: [{ x: 99, y: 100 }] },
      { ...idle(0), kind: 'rest' as const, workTicks: 0 },
      { ...idle(0), kind: 'gather' as const, workTicks: 3 },
    ]
    for (const activity of rests) {
      a.activity = activity
      expect(act(world, 2)).toEqual([])
      world.wolves!['wolf-1']!.pos = { x: 101, y: 100 }
    }
  })

  it('never bites a human inside a solid shelter, who stands on the entry tile', () => {
    const { world, a } = field()
    const shelter = { id: 'shelter-1', kind: 'shelter' as const, pos: { x: 100, y: 100 }, size: 3, builderId: null, level: 0 }
    world.structures['shelter-1'] = shelter
    stampShelter(world.map, shelter)
    const entry = entryOf(world.map, shelter)!
    a.position = { ...entry }
    a.activity = { ...idle(0), kind: 'rest', workTicks: 3, targetId: 'shelter-1' }
    putWolf(world, 'wolf-1', { x: entry.x, y: entry.y + 1 })
    for (let t = 2; t <= 400; t += 2) {
      expect(act(world, t)).toEqual([])
      const wolf = world.wolves!['wolf-1']!
      expect(world.map.tiles[toIndex(world.map, wolf.pos)]).toBe('grass')
      expect(contains(shelter, wolf.pos)).toBe(false)
    }
  })

  it('ignores a deer next to it', () => {
    const { world } = field()
    world.animals = { 'deer-1': { id: 'deer-1', kind: 'deer', pos: { x: 100, y: 100 } } }
    putWolf(world, 'wolf-1', { x: 101, y: 100 })
    expect(act(world, 2)).toEqual([])
    expect(world.animals['deer-1']!.pos).toEqual({ x: 100, y: 100 })
  })

  it('does not bite the same human again within 360 ticks', () => {
    const { world, a } = field()
    restOutdoors(a, { x: 100, y: 100 })
    a.life!.lastAttackedTick = 1000 - 359
    putWolf(world, 'wolf-1', { x: 101, y: 100 })
    expect(act(world, 1000)).toEqual([])
    world.wolves!['wolf-1']!.pos = { x: 101, y: 100 }
    a.life!.lastAttackedTick = 1000 - 360
    expect(act(world, 1000).map((e) => e.type)).toEqual(['human.attacked'])
  })

  it('a sated wolf walks at random until 720 ticks have passed', () => {
    const { world, a } = field()
    restOutdoors(a, { x: 100, y: 100 })
    putWolf(world, 'wolf-1', { x: 101, y: 100 }, 1720)
    const rng = [...world.wolfRng!]
    expect(act(world, 1718)).toEqual([])
    expect(world.wolfRng).not.toEqual(rng)
    world.wolves!['wolf-1']!.pos = { x: 101, y: 100 }
    expect(act(world, 1720).map((e) => e.type)).toEqual(['human.attacked'])
  })

  it('two wolves beside one human bite it once', () => {
    const { world, a } = field()
    restOutdoors(a, { x: 100, y: 100 })
    putWolf(world, 'wolf-1', { x: 101, y: 100 })
    putWolf(world, 'wolf-2', { x: 99, y: 100 })
    const events = act(world, 2)
    expect(events).toHaveLength(1)
    expect(events[0]!.data).toMatchObject({ wolfId: 'wolf-1' })
    expect(world.wolves!['wolf-2']!.satedUntil).toBe(0)
  })

  it('kills: cause wolf, record closed, extinct once for the last human', () => {
    const { world, a, b } = field()
    removeHuman(world, b.id, 'removed', [])
    restOutdoors(a, { x: 100, y: 100 })
    a.life!.hp = 30
    putWolf(world, 'wolf-1', { x: 101, y: 100 })
    const events = act(world, 2)
    expect(events.map((e) => e.type)).toEqual(['human.attacked', 'human.died', 'world.extinct'])
    expect(events[1]!.data).toMatchObject({ cause: 'wolf' })
    expect(world.humans[a.id]).toBeUndefined()
    expect(world.population!.records[a.id]).toMatchObject({ diedTick: 2, cause: 'wolf' })
    expect(act(world, 4).filter((e) => e.type === 'world.extinct')).toEqual([])
  })

  it('places none and still runs when there is no room', () => {
    const world = wolfWorld(1, (sim) => {
      sim.wolves!.minSpawnDistance = 129
    })
    for (let i = 0; i < 4; i++) expect(() => tick(world)).not.toThrow()
  })

  it('a human dying of thirst on the same tick is not bitten', () => {
    const { world, a } = field()
    restOutdoors(a, { x: 100, y: 100 })
    a.needs.thirst = 0
    a.life!.hp = 0.1
    putWolf(world, 'wolf-1', { x: 101, y: 100 })
    world.tick = 1
    const { events } = tick(world)
    expect(events.filter((e) => e.type === 'human.attacked')).toEqual([])
    expect(events.find((e) => e.type === 'human.died')?.data).toMatchObject({ cause: 'thirst' })
  })

  it('a human the Creator removes on the same tick is not bitten', () => {
    const { world, a } = field()
    restOutdoors(a, { x: 100, y: 100 })
    putWolf(world, 'wolf-1', { x: 101, y: 100 })
    world.tick = 1
    const { events } = tick(world, [{ type: 'remove_human', humanId: a.id }])
    expect(events.filter((e) => e.type === 'human.attacked')).toEqual([])
    expect(world.humans[a.id]).toBeUndefined()
  })

  it('wolves of an extinct world keep walking', () => {
    const { world, a, b } = field()
    putWolf(world, 'wolf-1', { x: 10, y: 10 })
    removeHuman(world, a.id, 'removed', [])
    removeHuman(world, b.id, 'removed', [])
    const rng = [...world.wolfRng!]
    for (let i = 0; i < 500; i++) tick(world)
    expect(world.wolfRng).not.toEqual(rng)
    expect(world.wolves!['wolf-1']!.pos).not.toEqual({ x: 10, y: 10 })
  })
})
