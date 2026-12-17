import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, POPULATION_CONFIG, validateConfig, WOLF_CONFIG, type SimConfig } from '../../src/simulation/engine/config'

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
