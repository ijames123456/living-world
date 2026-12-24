import { describe, expect, it } from 'vitest'
import {
  DEFAULT_OPTIONS,
  MAX_SEED,
  OPTION_RANGES,
  PRESETS,
  matchingPreset,
  normalizeOptions,
  randomSeed,
  toSimConfig,
  type PresetId,
} from '../../src/app/newGameOptions'
import { COMMUNITIES_CONFIG, DEFAULT_CONFIG, NEW_GAME_POPULATION, NEW_GAME_SHELTER_ACCESS, POPULATION_CONFIG, WOLF_CONFIG, TRAIT_DRIFT_CONFIG, REST_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import { listHumans } from '../../src/simulation/selectors'

describe('newGameOptions', () => {
  it('default options give the default config with no starting shelter (D-063)', () => {
    const expected = { ...structuredClone(DEFAULT_CONFIG), humanCount: 6, startingShelter: false }
    expected.social.sharing.enabled = true
    expected.animals.enabled = true
    expected.animals.rest = REST_CONFIG
    expected.wrap = true
    expected.solidShelters = true
    expected.solidBushes = true
    expected.exclusiveSpots = true
    expected.population = NEW_GAME_POPULATION
    expected.wolves = { ...WOLF_CONFIG, rest: REST_CONFIG }
    expected.shelterAccess = NEW_GAME_SHELTER_ACCESS
    expected.traitDrift = TRAIT_DRIFT_CONFIG
    expected.communities = COMMUNITIES_CONFIG
    expect(toSimConfig(DEFAULT_OPTIONS)).toEqual(expected)
    expect(toSimConfig(DEFAULT_OPTIONS)).not.toBe(DEFAULT_CONFIG)
  })

  it('turns trait drift on for New Game, not for the default config (D-091)', () => {
    const born = Object.values(createWorld({ seed: 4, sim: toSimConfig(DEFAULT_OPTIONS) }).humans)
    expect(born.every((h) => h.innate !== undefined)).toBe(true)
    expect(Object.values(createWorld({ seed: 4 }).humans).some((h) => 'innate' in h)).toBe(false)
  })

  it('a New Game world has no shelter at the start', () => {
    const world = createWorld({ seed: 4, sim: toSimConfig(DEFAULT_OPTIONS) })
    expect(Object.keys(world.structures)).toEqual([])
  })

  it('caps a New Game world at 50 and the default population block at 30 (D-111)', () => {
    expect(toSimConfig(DEFAULT_OPTIONS).population!.maxPopulation).toBe(50)
    expect(POPULATION_CONFIG.maxPopulation).toBe(30)
    expect(OPTION_RANGES.humanCount.max).toBe(50)
  })

  it('clamps values to their range and snaps them to the step', () => {
    const low = normalizeOptions({ seed: -5, humanCount: 0, lakeCount: 1, groveCount: 1, foodRegrowTicks: 1 })
    expect(low).toEqual({
      seed: 1,
      humanCount: OPTION_RANGES.humanCount.min,
      lakeCount: OPTION_RANGES.lakeCount.min,
      groveCount: OPTION_RANGES.groveCount.min,
      foodRegrowTicks: OPTION_RANGES.foodRegrowTicks.min,
    })
    const high = normalizeOptions({ seed: 1e12, humanCount: 999, lakeCount: 99, groveCount: 999, foodRegrowTicks: 99999 })
    expect(high.seed).toBe(MAX_SEED)
    expect(high.humanCount).toBe(OPTION_RANGES.humanCount.max)
    expect(high.foodRegrowTicks).toBe(OPTION_RANGES.foodRegrowTicks.max)
    expect(normalizeOptions({ foodRegrowTicks: 400 }).foodRegrowTicks).toBe(420)
    expect(normalizeOptions({ humanCount: 4.4 }).humanCount).toBe(4)
  })

  it('falls back to the defaults for missing and invalid values', () => {
    expect(normalizeOptions({})).toEqual(DEFAULT_OPTIONS)
    expect(normalizeOptions({ seed: NaN, humanCount: 'many', lakeCount: null, groveCount: Infinity })).toEqual(
      DEFAULT_OPTIONS,
    )
  })

  it('recognises presets and hand-tuned values', () => {
    for (const id of Object.keys(PRESETS) as PresetId[]) {
      expect(matchingPreset({ ...DEFAULT_OPTIONS, ...PRESETS[id] })).toBe(id)
    }
    expect(matchingPreset({ ...DEFAULT_OPTIONS, lakeCount: 7 })).toBeNull()
  })

  it('picks seeds inside the allowed range', () => {
    expect(randomSeed(() => 0)).toBe(1)
    expect(randomSeed(() => 0.999999999)).toBe(MAX_SEED)
  })
})

describe('worlds from options', () => {
  it.each(Object.keys(PRESETS) as PresetId[])('the %s preset makes a world that runs', (id) => {
    for (const seed of [1, 2, 3]) {
      const options = normalizeOptions({ ...DEFAULT_OPTIONS, ...PRESETS[id], seed })
      const world = createWorld({ seed, sim: toSimConfig(options) })
      expect(Object.values(world.resources).filter((r) => r.kind === 'water')).toHaveLength(options.lakeCount)
      for (let i = 0; i < 50; i++) tick(world)
    }
  })

  it.each([1, 5, 30, 50])('makes %i humans at distinct spawn tiles with distinct names and colours', (count) => {
    for (const seed of [1, 2, 3]) {
      const world = createWorld({ seed, sim: toSimConfig(normalizeOptions({ seed, humanCount: count })) })
      const humans = listHumans(world)
      expect(humans).toHaveLength(count)
      expect(new Set(humans.map((h) => h.identity.name)).size).toBe(count)
      expect(new Set(humans.map((h) => h.identity.appearance.colour)).size).toBe(count)
      expect(new Set(humans.map((h) => `${h.position.x},${h.position.y}`)).size).toBe(count)
      for (let i = 0; i < 30; i++) tick(world)
    }
  })

  it('is reproducible from the same options', () => {
    const options = normalizeOptions({ seed: 4, humanCount: 8, lakeCount: 6, groveCount: 24, foodRegrowTicks: 720 })
    const a = createWorld({ seed: 4, sim: toSimConfig(options) })
    const b = createWorld({ seed: 4, sim: toSimConfig(options) })
    for (let i = 0; i < 100; i++) {
      tick(a)
      tick(b)
    }
    expect(a).toEqual(b)
  })
})
