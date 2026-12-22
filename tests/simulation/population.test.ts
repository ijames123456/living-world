import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { POPULATION_CONFIG, validateConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, WorldState } from '../../src/simulation/engine/types'

function newGame(seed: number, humanCount = 6): WorldState {
  const sim = toSimConfig(normalizeOptions({ seed, humanCount }))
  // Not about wolves (T-043 C4).
  delete sim.wolves
  return createWorld({ seed, sim })
}

function founders(world: WorldState): Human[] {
  return Object.values(world.humans)
}

const count = (world: WorldState, sex: 'male' | 'female') => founders(world).filter((h) => h.life!.sex === sex).length

describe('population: sex and age (T-043 C1)', () => {
  it('splits the founders between the sexes, the odd one drawn', () => {
    const extra = new Set<string>()
    for (let seed = 1; seed <= 12; seed++) {
      const even = newGame(seed)
      expect([count(even, 'female'), count(even, 'male')]).toEqual([3, 3])
      const odd = newGame(seed, 5)
      expect(Math.abs(count(odd, 'female') - count(odd, 'male'))).toBe(1)
      extra.add(count(odd, 'female') > count(odd, 'male') ? 'female' : 'male')
    }
    expect(extra.size).toBe(2)
  })

  it('does not tie sex to the archetype', () => {
    const explorers = new Set<string>()
    for (let seed = 1; seed <= 12; seed++) explorers.add(founders(newGame(seed))[0]!.life!.sex)
    expect(explorers.size).toBe(2)
  })

  it('gives founders an adult age and a lifespan inside the configured ranges', () => {
    const { adultAgeTicks, founderExtraAgeTicks, lifespanTicks, lifespanSpreadTicks } = POPULATION_CONFIG
    for (const human of founders(newGame(3, 30))) {
      const age = -human.life!.bornTick
      expect(age).toBeGreaterThanOrEqual(adultAgeTicks)
      expect(age).toBeLessThanOrEqual(adultAgeTicks + founderExtraAgeTicks)
      expect(Math.abs(human.life!.lifespan - lifespanTicks)).toBeLessThanOrEqual(lifespanSpreadTicks)
      expect(human.life).toMatchObject({ hp: 100, generation: 1, motherId: null, fatherId: null, lastBirthTick: null })
    }
  })

  it('records every founder', () => {
    const world = newGame(2)
    expect(world.population!.nextNumber).toBe(7)
    for (const human of founders(world)) {
      expect(world.population!.records[human.id]).toMatchObject({
        name: human.identity.name,
        sex: human.life!.sex,
        bornTick: human.life!.bornTick,
        diedTick: null,
        cause: null,
      })
    }
  })

  it('gives the same seed the same sexes and ages', () => {
    expect(newGame(7)).toEqual(newGame(7))
  })

  it('changes nothing else in a run', { timeout: 60_000 }, () => {
    const sim = toSimConfig(normalizeOptions({ seed: 4 }))
    delete sim.wolves
    delete sim.shelterAccess
    const on = createWorld({ seed: 4, sim })
    delete sim.population
    const off = createWorld({ seed: 4, sim })
    for (let i = 0; i < 1500; i++) expect(tick(on).events).toEqual(tick(off).events)
    const rest = (world: WorldState) =>
      JSON.stringify(world, (key, value: unknown) => (key === 'life' || key === 'population' ? undefined : value))
    expect(rest(on)).toBe(rest(off))
    expect(off.population).toBeUndefined()
    expect(founders(off).some((human) => 'life' in human)).toBe(false)
  })

  it('rejects a population block with a missing or impossible value', () => {
    const sim = toSimConfig(normalizeOptions({ seed: 1 }))
    const missing = structuredClone(sim)
    delete (missing.population as unknown as Record<string, unknown>).birthAffinity
    expect(() => validateConfig(missing)).toThrow('population.birthAffinity')
    sim.population!.lifespanTicks = sim.population!.adultAgeTicks
    expect(() => validateConfig(sim)).toThrow('population.lifespanTicks')
  })
})
