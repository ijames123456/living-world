import { describe, expect, it } from 'vitest'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { listHumans } from '../../src/simulation/selectors'

describe('human creation', () => {
  it('is reproducible from the seed', () => {
    expect(listHumans(createWorld({ seed: 9 }))).toEqual(listHumans(createWorld({ seed: 9 })))
    expect(listHumans(createWorld({ seed: 9 }))).not.toEqual(
      listHumans(createWorld({ seed: 10 })),
    )
  })

  it('creates one of each archetype with distinct numbered names and colours', () => {
    for (let seed = 0; seed < 50; seed++) {
      const humans = listHumans(createWorld({ seed }))
      expect(humans.map((h) => h.identity.archetype)).toEqual(['explorer', 'settler', 'social'])
      expect(new Set(humans.map((h) => h.identity.name)).size).toBe(3)
      expect(new Set(humans.map((h) => h.identity.appearance.colour)).size).toBe(3)
      for (const human of humans) {
        for (const trait of Object.values(human.personality)) {
          expect(trait).toBeGreaterThanOrEqual(0)
          expect(trait).toBeLessThanOrEqual(1)
        }
      }
    }
  })
})
