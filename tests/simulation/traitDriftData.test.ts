import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { restoreWorld, SAVE_SCHEMA } from '../../src/app/saveGame'
import {
  DEFAULT_CONFIG,
  POPULATION_CONFIG,
  TRAIT_DRIFT_CONFIG,
  validateConfig,
  type SimConfig,
  type TraitDriftConfig,
} from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import type { Human, WorldState } from '../../src/simulation/engine/types'
import { birthSystem } from '../../src/simulation/human/birth'
import { addAdult } from '../../src/simulation/human/population'
import { listHumans } from '../../src/simulation/selectors'

function newWorld(drift: boolean): WorldState {
  const sim = toSimConfig(normalizeOptions({ seed: 4, humanCount: 6 }))
  sim.population = { ...POPULATION_CONFIG, adultAgeTicks: 100, birthCooldownTicks: 50 }
  delete sim.wolves
  if (drift) sim.traitDrift = { ...TRAIT_DRIFT_CONFIG }
  return createWorld({ seed: 4, sim })
}

/** Makes one woman and one man ready for a child, everyone else far away, and returns the child. */
function bearChild(world: WorldState, prepare: (mother: Human, father: Human) => void = () => {}): Human {
  world.tick = 500
  const humans = listHumans(world)
  const mother = humans.find((h) => h.life!.sex === 'female')!
  const father = humans.find((h) => h.life!.sex === 'male')!
  for (const other of humans) other.position = { x: 100, y: 100 }
  mother.position = { x: 20, y: 20 }
  father.position = { x: 21, y: 20 }
  for (const [a, b] of [[mother, father], [father, mother]] as const) {
    a.memory.humans[b.id] = { lastSeenTick: 500, lastSeenPos: { ...b.position }, affinity: 15, familiarity: 0, lastInteractionTick: null }
  }
  prepare(mother, father)
  const before = new Set(Object.keys(world.humans))
  birthSystem(world, [])
  return listHumans(world).find((h) => !before.has(h.id))!
}

const add = (world: WorldState) =>
  addAdult(world, world.config.population!, { pos: { x: 1, y: 1 }, sex: 'female', archetype: 'hunter' })

describe('trait drift data (D-091 step 1)', () => {
  it('gives founders, added adults and children an innate copy of their birth traits', () => {
    const world = newWorld(true)
    const humans = [...listHumans(world), add(world), bearChild(world)]
    for (const human of humans) {
      expect(human.innate).toEqual(human.personality)
      expect(human.innate).not.toBe(human.personality)
    }
  })

  it('adds no innate key when off', () => {
    const world = newWorld(false)
    const humans = [...listHumans(world), add(world), bearChild(world)]
    for (const human of humans) expect('innate' in human).toBe(false)
  })

  it('leaves the traits of a world unchanged', () => {
    const traits = (world: WorldState) => listHumans(world).map((h) => h.personality)
    const on = newWorld(true)
    const off = newWorld(false)
    expect(traits(on)).toEqual(traits(off))
    expect(bearChild(on).personality).toEqual(bearChild(off).personality)
  })

  it('has a child inherit from the innate traits, not the current ones', () => {
    const plain = bearChild(newWorld(true))
    const shifted = bearChild(newWorld(true), (mother, father) => {
      mother.personality.courage = 0
      father.personality.courage = 0
    })
    expect(shifted.personality).toEqual(plain.personality)
  })

  it('is off by default', () => {
    expect('traitDrift' in DEFAULT_CONFIG).toBe(false)
  })

  it.each([
    null,
    [],
    {},
    { ...TRAIT_DRIFT_CONFIG, maxShift: 0 },
    { ...TRAIT_DRIFT_CONFIG, maxShift: 1.1 },
    { ...TRAIT_DRIFT_CONFIG, dailyReturn: -0.1 },
    { ...TRAIT_DRIFT_CONFIG, dailyReturn: 1.1 },
    { ...TRAIT_DRIFT_CONFIG, gain: -1 },
    { ...TRAIT_DRIFT_CONFIG, gain: Number.NaN },
  ])('rejects the config block %j', (traitDrift) => {
    const config: SimConfig = { ...structuredClone(DEFAULT_CONFIG), traitDrift: traitDrift as TraitDriftConfig }
    expect(() => validateConfig(config)).toThrow(/traitDrift/)
  })
})

describe('trait drift saves (schema 22)', () => {
  const load = (world: WorldState, damage: (bad: WorldState) => void = () => {}, schema = SAVE_SCHEMA) => {
    const copy = structuredClone(world)
    damage(copy)
    return restoreWorld({ schema, world: copy })
  }
  const first = (world: WorldState) => listHumans(world)[0]!

  it('keeps innate through a save', () => {
    const world = newWorld(true)
    first(world).personality.courage = 1
    const loaded = load(world)!
    expect(first(loaded).innate).toEqual(first(world).innate)
    expect(first(loaded).personality).toEqual(first(world).personality)
  })

  it('loads an older save as drift free', () => {
    const loaded = load(newWorld(false), undefined, 21)!
    expect(loaded.config.traitDrift).toBeUndefined()
    expect('innate' in first(loaded)).toBe(false)
  })

  it.each<[string, (human: Human) => void]>([
    ['no innate', (h) => delete h.innate],
    ['a missing innate trait', (h) => delete (h.innate as Partial<Human['personality']>).patience],
    ['an innate trait above 1', (h) => (h.innate!.courage = 1.1)],
    ['a personality trait below 0', (h) => (h.personality.courage = -0.1)],
    ['a trait that is not a number', (h) => (h.personality.courage = Number.NaN)],
  ])('refuses a drift save with %s', (_, damage) => {
    expect(load(newWorld(true), (bad) => damage(first(bad)))).toBeNull()
  })

  it('refuses innate in a world without drift', () => {
    expect(load(newWorld(false), (bad) => (first(bad).innate = { ...first(bad).personality }))).toBeNull()
  })
})
