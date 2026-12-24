import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { restoreWorld } from '../../src/app/restoreWorld'
import { SAVE_SCHEMA, saveFile } from '../../src/app/saveSchema'
import { COMMUNITIES_CONFIG, DEFAULT_CONFIG, validateConfig, type CommunitiesConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { WorldState } from '../../src/simulation/engine/types'
import type { GroupBelief } from '../../src/simulation/memory/groupBelief'
import type { HeardFact } from '../../src/simulation/memory/memory'

/** Data of V3 theme A step 5: nothing reads it yet, so only config, save and load are tested. */

function makeWorld(on: boolean): WorldState {
  const sim = toSimConfig(normalizeOptions({ seed: 5 }))
  if (on) sim.communities = structuredClone(COMMUNITIES_CONFIG)
  return createWorld({ seed: 5, sim })
}

const ids = Object.keys(makeWorld(false).humans)
const [SELF, OTHER, THIRD] = ids as [string, string, string]

const belief = (): GroupBelief => ({
  id: `${SELF}:40`,
  sinceTick: 40,
  home: { x: 3, y: 4 },
  members: { [OTHER]: { tick: 40 }, [THIRD]: { tick: 50, fromId: OTHER } },
})

const fact = (sourceId?: unknown): HeardFact =>
  ({ kind: 'food', pos: { x: 1, y: 1 }, placeId: 'bush-x', fromId: OTHER, heardTick: 0, seenTick: 0, confidence: 0.5, sourceId }) as HeardFact

/** Saves and loads through JSON, as the store does. */
const reload = (world: WorldState, schema = SAVE_SCHEMA) =>
  restoreWorld(JSON.parse(JSON.stringify({ ...saveFile(world), schema })))

describe('communities data', () => {
  it('is off by default and in New Game', () => {
    expect(DEFAULT_CONFIG.communities).toBeUndefined()
    expect(toSimConfig(normalizeOptions({ seed: 1 })).communities).toBeUndefined()
  })

  it('keeps a group belief and a second-hand fact through a save', () => {
    const world = makeWorld(true)
    world.humans[SELF]!.memory.group = belief()
    world.humans[SELF]!.memory.heard['food:bush-x'] = fact(THIRD)

    const loaded = reload(world)!

    expect(loaded.config.communities).toEqual(COMMUNITIES_CONFIG)
    expect(loaded.humans[SELF]!.memory.group).toEqual(belief())
    expect(loaded.humans[SELF]!.memory.heard['food:bush-x']!.sourceId).toBe(THIRD)
  })

  it('loads a schema 22 save with communities off, and it runs the same', () => {
    const world = makeWorld(false)

    const loaded = reload(world, 22)!

    expect(loaded.config.communities).toBeUndefined()
    for (let i = 0; i < 50; i++) expect(tick(loaded).events).toEqual(tick(world).events)
  })

  it.each([
    ['a group', (world: WorldState) => (world.humans[SELF]!.memory.group = belief())],
    ['a second-hand fact', (world: WorldState) => (world.humans[SELF]!.memory.heard['food:bush-x'] = fact(THIRD))],
  ])('drops a save that holds %s with communities off', (_, spoil) => {
    const world = makeWorld(false)
    spoil(world)

    expect(reload(world)).toBeNull()
  })

  it.each<[string, unknown]>([
    ['not an object', 'group'],
    ['an empty id', { ...belief(), id: '' }],
    ['a fractional tick', { ...belief(), sinceTick: 1.5 }],
    ['a home off the map', { ...belief(), home: { x: -1, y: 0 } }],
    ['no members', { ...belief(), members: undefined }],
    ['itself as a member', { ...belief(), members: { [SELF]: { tick: 1 } } }],
    ['a member without a tick', { ...belief(), members: { [OTHER]: {} } }],
    ['a member with a bad teller', { ...belief(), members: { [OTHER]: { tick: 1, fromId: 7 } } }],
  ])('drops a save whose group is %s', (_, group) => {
    const world = makeWorld(true)
    world.humans[SELF]!.memory.group = group as GroupBelief

    expect(reload(world)).toBeNull()
  })

  it('drops a save whose source id is not a string', () => {
    const world = makeWorld(true)
    world.humans[SELF]!.memory.heard['food:bush-x'] = fact(7)

    expect(reload(world)).toBeNull()
  })

  it.each<[keyof CommunitiesConfig, unknown]>([
    ['joinAffinity', 101],
    ['joinFamiliarity', -1],
    ['sociabilitySpread', -1],
    ['comfortBase', Number.NaN],
    ['comfortPerSociability', -1],
    ['leaveBelow', undefined],
    ['reviewEveryTicks', 0],
    ['forgetMemberTicks', 1.5],
    ['settle', 'yes'],
    ['relayFactor', 1],
    ['relayFactor', -0.1],
  ])('refuses a config whose %s is %s', (key, value) => {
    const config = { ...structuredClone(DEFAULT_CONFIG), communities: { ...COMMUNITIES_CONFIG, [key]: value } }

    expect(() => validateConfig(config)).toThrow(`communities.${key}`)
  })

  it('accepts no relaying and refuses a block that is not an object', () => {
    const config = structuredClone(DEFAULT_CONFIG)
    config.communities = { ...COMMUNITIES_CONFIG, relayFactor: 0 }
    expect(() => validateConfig(config)).not.toThrow()

    config.communities = null as unknown as CommunitiesConfig
    expect(() => validateConfig(config)).toThrow('communities must be an object')
  })
})
