import { describe, expect, it } from 'vitest'
import { restoreWorld } from '../../src/app/saveGame'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import { listHumans } from '../../src/simulation/selectors'

const worldOf = (humanCount: number, seed: number) =>
  createWorld({ seed, sim: { ...structuredClone(DEFAULT_CONFIG), humanCount } })

describe('extra traits and archetypes (D-064)', () => {
  it('gives six humans one of each archetype', () => {
    expect(listHumans(worldOf(6, 1)).map((h) => h.identity.archetype)).toEqual([
      'explorer',
      'settler',
      'social',
      'hunter',
      'caretaker',
      'loner',
    ])
  })

  it('keeps the first three neutral in the new traits', () => {
    for (const { personality } of listHumans(worldOf(3, 5))) {
      expect(personality).toMatchObject({ courage: 0.5, generosity: 0.5, patience: 0.5 })
    }
  })

  it('leaves the older traits and needs of the first three as they were with six humans', () => {
    const three = listHumans(worldOf(3, 7))
    const six = listHumans(worldOf(6, 7)).slice(0, 3)
    expect(six.map((h) => [h.personality, h.needs])).toEqual(three.map((h) => [h.personality, h.needs]))
  })

  it('gives a schema 6 save the neutral values', () => {
    const world = worldOf(3, 2)
    for (const human of Object.values(world.humans)) {
      const traits: Partial<typeof human.personality> = human.personality
      delete traits.courage
      delete traits.generosity
      delete traits.patience
    }
    const loaded = restoreWorld({ schema: 6, world })!
    for (const { personality } of listHumans(loaded)) {
      expect(personality).toMatchObject({ courage: 0.5, generosity: 0.5, patience: 0.5 })
    }
  })
})
