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

  it('rejects each request key out of range (9.6)', () => {
    const cases: [string, unknown][] = [
      ['grantMinAffinity', 101],
      ['grantMinAffinity', Number.NaN],
      ['grantMinFamiliarity', -1],
      ['grantMinFamiliarity', 101],
      ['askMinAffinity', -101],
      ['refusalCooldownTicks', 0],
      ['refusalCooldownTicks', 1.5],
    ]
    for (const [key, value] of cases) {
      const config = { ...withPopulation(), shelterAccess: { ...SHELTER_ACCESS_CONFIG, [key]: value } }
      expect(() => validateConfig(config), `${key} ${String(value)}`).toThrow(`shelterAccess.${key}`)
    }
    const missing = { ...withPopulation(), shelterAccess: {} as never }
    expect(() => validateConfig(missing)).toThrow('shelterAccess.grantMinAffinity')
  })

  it('has the start values from SHELTER_ACCESS.md 9.6', () => {
    expect(SHELTER_ACCESS_CONFIG).toEqual({ grantMinAffinity: 10, grantMinFamiliarity: 10, refusalCooldownTicks: 1440, askMinAffinity: 0 })
  })

  it('rejects a kinReservedPlaces that is negative or not a whole number', () => {
    for (const bad of [-1, 0.5, Number.NaN]) {
      const config = { ...withPopulation(), shelterAccess: { ...SHELTER_ACCESS_CONFIG, kinReservedPlaces: bad } }
      expect(() => validateConfig(config)).toThrow('shelterAccess.kinReservedPlaces')
    }
    const ok = { ...withPopulation(), shelterAccess: { ...SHELTER_ACCESS_CONFIG, kinReservedPlaces: 1 } }
    expect(() => validateConfig(ok)).not.toThrow()
  })

  it('is set by New Game with one bed kept for family (D-085)', () => {
    expect(toSimConfig(normalizeOptions({ seed: 1 })).shelterAccess).toEqual({ ...SHELTER_ACCESS_CONFIG, kinReservedPlaces: 1 })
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
  const config = feature ? { shelterAccess: structuredClone(SHELTER_ACCESS_CONFIG) } : {}
  return { config, humans, population: { records }, structures: {} } as unknown as WorldState
}

const owned: { id: string; builderId: string; guestIds?: string[] } = { id: 'shelter-1', builderId: 'builder' }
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

describe('guests and hosts (SHELTER_ACCESS.md 9.4)', () => {
  const guestOf = { ...owned, guestIds: ['far'] }

  it('lets a guest rest, and bars a stranger who is not on the list', () => {
    // One access object per tick: a grant is read through a new one, as `enterShelter` does.
    expect(createShelterAccess(worldWith(ALL))!.mayRest('far', guestOf)).toBe(true)
    expect(createShelterAccess(worldWith(ALL))!.mayRest('far', owned)).toBe(false)
  })

  it('keeps a guest in after the builder dies, while a kin is alive', () => {
    const access = createShelterAccess(worldWith(['sis', 'far']))!
    expect(access.mayRest('far', guestOf)).toBe(true)
  })

  it('opens a shelter to a guest and to anyone else when the family has died out', () => {
    const access = createShelterAccess(worldWith(['far', 'x']))!
    expect(access.mayRest('far', guestOf)).toBe(true)
    expect(access.mayRest('x', guestOf)).toBe(true)
  })

  it('mayGrant: the builder and living kin yes, also while the builder lives', () => {
    const access = createShelterAccess(worldWith(ALL))!
    for (const id of ['builder', 'sis', 'mate', 'kid']) expect(access.mayGrant(id, owned)).toBe(true)
  })

  it('mayGrant: a guest, a stranger and the dead no', () => {
    const access = createShelterAccess(worldWith(['sis', 'far']))!
    expect(access.mayGrant('far', guestOf)).toBe(false)
    expect(access.mayGrant('far', owned)).toBe(false)
    expect(access.mayGrant('builder', owned)).toBe(false)
    expect(access.mayGrant('kid', owned)).toBe(false)
  })

  it('mayGrant is false for a shelter with no builder', () => {
    const access = createShelterAccess(worldWith(ALL))!
    expect(access.mayGrant('builder', open)).toBe(false)
  })

  it('hostsOf lists the living family, is empty for an open shelter, and is the same object each time', () => {
    const access = createShelterAccess(worldWith(['sis', 'mate', 'far']))!
    expect([...access.hostsOf(owned)].sort()).toEqual(['mate', 'sis'])
    expect(access.hostsOf(open).size).toBe(0)
    expect(access.hostsOf(owned)).toBe(access.hostsOf(owned))
  })
})

describe('placesFor (D-085)', () => {
  const reservedWorld = (living: string[], reserved?: number): WorldState => {
    const world = worldWith(living)
    world.config.shelterCapacity = 3
    if (reserved !== undefined) world.config.shelterAccess!.kinReservedPlaces = reserved
    return world
  }

  it('gives everyone every bed without kinReservedPlaces, as in PR 1', () => {
    const access = createShelterAccess(reservedWorld(ALL))!
    expect(access.placesFor('far', owned)).toBe(3)
    expect(access.placesFor('kid', owned)).toBe(3)
  })

  it('keeps the reserved beds for the builder, kin and guests only', () => {
    const access = createShelterAccess(reservedWorld(ALL, 1))!
    for (const id of ['builder', 'sis', 'mate', 'kid']) expect(access.placesFor(id, owned)).toBe(3)
    expect(access.placesFor('far', owned)).toBe(2)
    expect(createShelterAccess(reservedWorld(ALL, 1))!.placesFor('far', { ...owned, guestIds: ['far'] })).toBe(3)
  })

  it('gives a stranger no bed when every bed is reserved, and never a negative number', () => {
    const access = createShelterAccess(reservedWorld(ALL, 5))!
    expect(access.placesFor('far', owned)).toBe(0)
  })

  it('lifts the reservation once the builder and every kin are dead, and for a shelter with no builder', () => {
    const access = createShelterAccess(reservedWorld(['far'], 1))!
    expect(access.placesFor('far', owned)).toBe(3)
    expect(createShelterAccess(reservedWorld(ALL, 1))!.placesFor('far', open)).toBe(3)
  })
})
