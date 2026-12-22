import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig, type NewGameOptions } from '../../src/app/newGameOptions'
import { DEFAULT_CONFIG, POPULATION_CONFIG, WOLF_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { memorySystem } from '../../src/simulation/engine/systems/memory'
import { perceptionSystem } from '../../src/simulation/engine/systems/perception'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { factKey } from '../../src/simulation/memory/heard'
import type { HeardFact } from '../../src/simulation/memory/memory'
import { listHumans, listResources } from '../../src/simulation/selectors'

/*
 * T-046 R2-5: `createWorld` and `memorySystem` were split into helpers without a change in
 * behaviour. Every hash here was taken on main (ab655c5) before the split. `JSON.stringify` keeps
 * the insertion order of keys, so a hash also pins the order in which ids are given out.
 * D-089 (letter names) retook the hashes: with number names put back, the old ones still pass.
 */

/** FNV-1a, enough to notice any change in a run. */
function hash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16)
}

function withDefaults(change: (config: SimConfig) => void): SimConfig {
  const config = structuredClone(DEFAULT_CONFIG)
  change(config)
  return config
}

const newGame = (options: Partial<NewGameOptions> = {}) => toSimConfig(normalizeOptions(options))

/** One feature at a time, so a failing row names the helper that changed. */
const CONFIGS: Record<string, () => SimConfig | undefined> = {
  default: () => undefined,
  'no starting shelter': () => withDefaults((c) => (c.startingShelter = false)),
  'solid shelters': () => withDefaults((c) => (c.solidShelters = true)),
  'solid bushes round a starting shelter': () => withDefaults((c) => (c.solidBushes = true)),
  'solid bushes without a shelter': () =>
    withDefaults((c) => {
      c.solidBushes = true
      c.startingShelter = false
    }),
  population: () => withDefaults((c) => (c.population = structuredClone(POPULATION_CONFIG))),
  animals: () => withDefaults((c) => (c.animals.enabled = true)),
  'wolves without deer': () =>
    withDefaults((c) => {
      c.population = structuredClone(POPULATION_CONFIG)
      c.wolves = structuredClone(WOLF_CONFIG)
    }),
  'everything with a starting shelter': () => {
    const config = newGame()
    config.startingShelter = true
    return config
  },
  'New Game': () => newGame(),
  'New Game, most humans, few lakes': () => newGame({ humanCount: 30, lakeCount: 4, groveCount: 64 }),
}

describe('createWorld gives the same world after the split', () => {
  it.each([
    ['default', '6bbc3c49 92c0f048 43950ffa'],
    ['no starting shelter', '5e37d407 c0951dd1 addcaa7c'],
    ['solid shelters', 'f9583125 7e9bf6a0 2266d066'],
    ['solid bushes round a starting shelter', '495c426e f82a31ed f8c3007b'],
    ['solid bushes without a shelter', '1f23e540 9f9adaa8 eeaf8ccf'],
    ['population', 'c1564323 ac80fe00 58a26cf8'],
    ['animals', '6f416b56 ed2e027a 33975ce3'],
    ['wolves without deer', 'c9394bfd 7df1b1d2 2dbf11b2'],
    ['everything with a starting shelter', '2400182 e4f28669 2c4f36f8'],
    ['New Game', '941d6d98 f084a57f e8c30852'],
    ['New Game, most humans, few lakes', 'c517d5e5 3c7e58e4 88d20cf2'],
  ])('%s, seeds 1, 2 and 7', (name, expected) => {
    const hashes = [1, 2, 7].map((seed) => hash(JSON.stringify(createWorld({ seed, sim: CONFIGS[name]!() }))))
    expect(hashes.join(' ')).toBe(expected)
  })

  it('does not write to the config it is given', () => {
    const sim = newGame()
    const before = JSON.stringify(sim)
    createWorld({ seed: 3, sim })
    expect(JSON.stringify(sim)).toBe(before)
  })
})

/** A 24 x 24 map with one lake and one grove, too small for `humanCount` people. */
function crowded(startingShelter: boolean): SimConfig {
  return withDefaults((c) => {
    c.mapSize = 24
    c.lake.count = 1
    c.groves.count = 1
    c.humanCount = 600
    c.startingShelter = startingShelter
  })
}

describe('createWorld throws the same errors after the split', () => {
  it.each([
    ['too few spawn tiles round the shelter', () => crowded(true), 'Only 351 spawn tiles for 600 humans'],
    ['too few spawn tiles without a shelter', () => crowded(false), 'Only 65 spawn tiles for 600 humans'],
    ['a config that cannot run', () => withDefaults((c) => (c.woodPerTree = 0)), 'woodPerTree must be an integer of at least 1, got 0'],
  ])('%s', (_name, sim, message) => {
    let thrown = ''
    try {
      createWorld({ seed: 1, sim: sim() })
    } catch (error) {
      thrown = (error as Error).message
    }
    expect(thrown).toBe(message)
  })
})

/** Puts a fact told by `from` into the memory of `human`. */
function hear(human: Human, from: Human, fact: Pick<HeardFact, 'kind' | 'pos' | 'placeId'>): void {
  const { kind, pos, placeId } = fact
  human.memory.heard[factKey(kind, pos, placeId)] = {
    ...fact,
    fromId: from.id,
    heardTick: 0,
    seenTick: 0,
    confidence: 0.8,
  }
}

interface Run {
  /** Hash of the final world and of every event of the run, in order. */
  hash: string
  confirmed: number
  refuted: number
}

/** Runs a world and counts how often hearsay was confirmed and refuted. */
function run(world: WorldState, ticks: number): Run {
  const all: SimEvent[] = []
  let refuted = 0
  for (let i = 0; i < ticks; i++) {
    all.push(...tick(world).events)
    for (const { memory } of listHumans(world)) {
      refuted += memory.experiences.filter((e) => e.type === 'heard_wrong' && e.tick === world.tick).length
    }
  }
  const confirmed = all.filter((e) => e.type === 'human.confirmed_knowledge').length
  return { hash: hash(JSON.stringify([world, all])), confirmed, refuted }
}

/**
 * Six humans on a 64 x 64 map, each told of three real bushes and of one false place beside each.
 * Hearsay is rarely settled in a natural run, so telling them at the start keeps the test short.
 */
function rumours(seed: number): WorldState {
  const sim = withDefaults((c) => {
    c.mapSize = 64
    c.visionRadius = 4
    c.humanCount = 6
    c.lake.count = 2
    c.lake.radius = 3
    c.lake.minSpacing = 16
    c.groves.count = 8
  })
  const world = createWorld({ seed, sim })
  const humans = listHumans(world)
  const bushes = listResources(world).filter((r) => r.kind === 'food')
  for (const [i, human] of humans.entries()) {
    const from = humans[(i + 1) % humans.length]!
    for (const n of [0, 1, 2]) {
      const bush = bushes[(i + n * 5) % bushes.length]!
      hear(human, from, { kind: 'food', pos: bush.pos, placeId: bush.id })
      hear(human, from, { kind: 'food', pos: bush.pos, placeId: `false-${n}` })
    }
  }
  return world
}

describe('a run gives the same world and events after the split', () => {
  it.each([
    [1, { hash: '278e2eaf', confirmed: 18, refuted: 18 }],
    [2, { hash: 'bee7d92b', confirmed: 17, refuted: 17 }],
  ])('knowledge on, facts confirmed and refuted, seed %i', (seed, expected) => {
    expect(run(rumours(seed), 400)).toEqual(expected)
  })

  it('New Game', () => {
    const world = createWorld({ seed: 2, sim: newGame({ seed: 2 }) })
    expect(run(world, 100)).toEqual({ hash: 'b77da2c0', confirmed: 0, refuted: 0 })
  })
})

/** Each of the three humans stands on a bush, told of that bush (true) and of two false places. */
function toldWorld(sim?: SimConfig): WorldState {
  const world = createWorld({ seed: 1, sim })
  const humans = listHumans(world)
  const bush = listResources(world).find((r) => r.kind === 'food')!
  for (const [i, human] of humans.entries()) {
    const from = humans[(i + 1) % humans.length]!
    human.position = { ...bush.pos }
    hear(human, from, { kind: 'food', pos: bush.pos, placeId: bush.id })
    hear(human, from, { kind: 'food', pos: bush.pos, placeId: 'no-such-bush' })
    hear(human, from, { kind: 'shelter', pos: bush.pos, placeId: 'no-such-shelter' })
  }
  return world
}

/** The kind of place an event is about, or nothing. */
const whatOf = ({ data }: SimEvent) => ('what' in data ? data.what : '')

describe('memorySystem after the split', () => {
  it.each([
    ['open shelters', undefined, 'cbadd68b'],
    ['solid shelters', () => newGame({ humanCount: 3 }), '9f5e4cf3'],
  ])('settles two refuted facts and one confirmed fact per human in order, %s', (_name, sim, expected) => {
    const world = toldWorld(sim?.())
    const events: SimEvent[] = []
    memorySystem(world, perceptionSystem(world), events)

    const ids = listHumans(world).map((h) => h.id)
    for (const [i, id] of ids.entries()) {
      const own = events.filter((e) => e.actors[0] === id)
      const found = own.filter((e) => e.type === 'human.discovered').map(whatOf)
      expect(found.length).toBeGreaterThan(0)
      const others = ids.filter((other) => other !== id)
      // One human's events are together, in id order: discovered, met, then confirmed.
      expect(events.indexOf(own[0]!)).toBe(i * own.length)
      expect(own.map((e) => [e.type, whatOf(e), ...e.actors.slice(1)].join(' ').trim())).toEqual([
        ...found.map((what) => `human.discovered ${what}`),
        ...others.map((other) => `human.met  ${other}`),
        `human.confirmed_knowledge food ${ids[(i + 1) % ids.length]}`,
      ])
      expect(world.humans[id]!.memory.experiences.map((e) => e.type)).toEqual([
        ...found.map(() => 'discovered'),
        'heard_confirmed',
        'heard_wrong',
        'heard_wrong',
      ])
    }
    expect(hash(JSON.stringify([world, events]))).toBe(expected)
  })
})
