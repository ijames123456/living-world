import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import {
  DEFAULT_CONFIG,
  hasShelterAccess,
  POPULATION_CONFIG,
  SHELTER_ACCESS_CONFIG,
  validateConfig,
  type SimConfig,
} from '../../src/simulation/engine/config'
import type { Human, LifeRecord, WorldState } from '../../src/simulation/engine/types'
import { barredShelterIds, createShelterAccess } from '../../src/simulation/world/shelterAccess'

describe('config.shelterAccess (SHELTER_ACCESS.md R8)', () => {
  const withPopulation = (): SimConfig => ({ ...structuredClone(DEFAULT_CONFIG), population: structuredClone(POPULATION_CONFIG) })

  it('is absent from DEFAULT_CONFIG, so the feature is off', () => {
    expect(DEFAULT_CONFIG.shelterAccess).toBeUndefined()
    expect(hasShelterAccess(DEFAULT_CONFIG)).toBe(false)
  })

  it('accepts an empty block with population', () => {
    const config = { ...withPopulation(), shelterAccess: structuredClone(SHELTER_ACCESS_CONFIG) }
    expect(() => validateConfig(config)).not.toThrow()
    expect(hasShelterAccess(config)).toBe(true)
  })

  it('needs population', () => {
    const config = { ...structuredClone(DEFAULT_CONFIG), shelterAccess: structuredClone(SHELTER_ACCESS_CONFIG) }
    expect(() => validateConfig(config)).toThrow('shelterAccess needs population')
  })

  it('must be an object', () => {
    for (const bad of [true, 3, 'on', null, []]) {
      const config = { ...withPopulation(), shelterAccess: bad as never }
      expect(() => validateConfig(config)).toThrow(TypeError)
    }
  })

  it('is not set by New Game before PR 3', () => {
    expect(toSimConfig(normalizeOptions({ seed: 1 })).shelterAccess).toBeUndefined()
  })
})

function record(id: string, motherId: string | null = null, fatherId: string | null = null): LifeRecord {
  return { id, name: id, sex: 'female', colour: 0, archetype: 'settler', generation: 1, motherId, fatherId, bornTick: 0, diedTick: null, cause: null }
}

/**
 * `builder` has a child `kid` with `mate`, and a sibling `sis`. `far` is nobody's kin. Only the
 * ids in `living` are in `humans`; the dead keep their records.
 */
function worldWith(living: string[], feature = true): WorldState {
  const list = [record('gm'), record('builder', 'gm'), record('sis', 'gm'), record('mate'), record('kid', 'mate', 'builder'), record('far')]
  const records = Object.fromEntries(list.map((entry) => [entry.id, entry]))
  const humans = Object.fromEntries(living.map((id) => [id, { id } as Human]))
  const config = feature ? { shelterAccess: {} } : {}
  return { config, humans, population: { records }, structures: {} } as unknown as WorldState
}

const owned = { id: 'shelter-1', builderId: 'builder' }
const open = { id: 'shelter-0', builderId: null }
const ALL = ['builder', 'sis', 'mate', 'kid', 'far']

describe('createShelterAccess (SHELTER_ACCESS.md 8.4)', () => {
  it('is null with the feature off, so callers behave as before', () => {
    expect(createShelterAccess(worldWith(ALL, false))).toBeNull()
  })

  it('opens a shelter with no builder to everyone', () => {
    const access = createShelterAccess(worldWith(ALL))!
    for (const id of ALL) expect(access.mayRest(id, open)).toBe(true)
  })

  it('lets the builder and kin in, including a mate and a sibling, and bars a stranger', () => {
    const access = createShelterAccess(worldWith(ALL))!
    for (const id of ['builder', 'sis', 'mate', 'kid']) expect(access.mayRest(id, owned)).toBe(true)
    expect(access.mayRest('far', owned)).toBe(false)
  })

  it('bars a stranger while the builder is dead but a kin is alive, and lets the kin in', () => {
    const access = createShelterAccess(worldWith(['sis', 'far']))!
    expect(access.mayRest('sis', owned)).toBe(true)
    expect(access.mayRest('far', owned)).toBe(false)
  })

  it('opens the shelter to anyone once the builder and every kin are dead', () => {
    const access = createShelterAccess(worldWith(['far']))!
    expect(access.mayRest('far', owned)).toBe(true)
  })

  it('only widens as the family dies', () => {
    const stages = [ALL, ['builder', 'far'], ['sis', 'far'], ['far']]
    const answers = stages.map((living) => createShelterAccess(worldWith(living))!.mayRest('far', owned))
    expect(answers).toEqual([false, false, false, true])
    for (const id of ['builder', 'sis', 'mate', 'kid']) {
      for (const living of stages.filter((stage) => stage.includes(id))) {
        expect(createShelterAccess(worldWith(living))!.mayRest(id, owned)).toBe(true)
      }
    }
  })

  it('lists the barred shelters of a human, and none with the feature off', () => {
    const world = worldWith(ALL)
    world.structures = { 'shelter-0': { ...open, kind: 'shelter', pos: { x: 0, y: 0 }, size: 3, level: 0 }, 'shelter-1': { ...owned, kind: 'shelter', pos: { x: 9, y: 9 }, size: 3, level: 0 } }
    const access = createShelterAccess(world)
    expect([...barredShelterIds(world, access, 'far')]).toEqual(['shelter-1'])
    expect(barredShelterIds(world, access, 'kid').size).toBe(0)
    expect(barredShelterIds(world, null, 'far').size).toBe(0)
  })
})
